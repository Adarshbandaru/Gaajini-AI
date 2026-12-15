const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const esbuild = require('esbuild');

const ROOT = path.join(__dirname, '..');
const STAGE = path.join(ROOT, 'dist', 'asar-stage');

// Obfuscated root secret reconstruction (matches main.js XOR table)
const MASK = [0x5a, 0xa5, 0x3c, 0xc3, 0x69, 0x96, 0x0f, 0xf0];
const MASKED_ROOT = [
  223, 101, 187, 59, 135, 88, 218, 210,
  28, 203, 191, 185, 104, 203, 114, 115,
  85, 113, 133, 66, 31, 205, 21, 56,
  131, 8, 27, 15, 50, 9, 243, 34
];

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function removeStageSafe() {
  if (!fs.existsSync(STAGE)) return;
  const nmLink = path.join(STAGE, 'node_modules');
  if (fs.existsSync(nmLink)) {
    try {
      const stat = fs.lstatSync(nmLink);
      if (stat.isSymbolicLink()) {
        fs.unlinkSync(nmLink);
      }
    } catch (_) { }
  }
  fs.rmSync(STAGE, { recursive: true, force: true });
}

removeStageSafe();
fs.mkdirSync(path.join(STAGE, 'src', 'main', 'native'), { recursive: true });
fs.mkdirSync(path.join(STAGE, 'scripts'), { recursive: true });
fs.mkdirSync(path.join(STAGE, 'dist'), { recursive: true });

// 1. Copy compiled renderer, build-meta, web-portal, native addons, and fuse hook
copyDirSync(path.join(ROOT, 'dist', 'renderer'), path.join(STAGE, 'dist', 'renderer'));
fs.copyFileSync(path.join(ROOT, 'dist', 'build-meta.json'), path.join(STAGE, 'dist', 'build-meta.json'));
copyDirSync(path.join(ROOT, 'web-portal'), path.join(STAGE, 'web-portal'));
copyDirSync(path.join(ROOT, 'src', 'main', 'native'), path.join(STAGE, 'src', 'main', 'native'));
fs.copyFileSync(path.join(ROOT, 'scripts', 'after-pack-fuses.js'), path.join(STAGE, 'scripts', 'after-pack-fuses.js'));

// 2. Minify & strip comments from preload.js (keep sandbox compatibility)
const preloadRaw = fs.readFileSync(path.join(ROOT, 'src', 'main', 'preload.js'), 'utf-8');
const preloadMin = esbuild.transformSync(preloadRaw, {
  minify: true,
  legalComments: 'none',
  target: 'chrome130'
}).code;
fs.writeFileSync(path.join(STAGE, 'src', 'main', 'preload.js'), preloadMin, 'utf-8');

// 3. Compile src/main/main.js -> Electron GUI V8 Bytecode -> AES-256-GCM encrypted main.enc
// Note: Must run under Electron's GUI V8 flags (NOT ELECTRON_RUN_AS_NODE=1) so cachedDataRejected === false at runtime!
const electronExe = require('electron');
const compilerDir = path.join(STAGE, '_bc_compiler');
fs.mkdirSync(compilerDir, { recursive: true });
const mainSrcPath = path.join(ROOT, 'src', 'main', 'main.js');
const mainEncOutPath = path.join(STAGE, 'src', 'main', 'main.enc');

const rootBytes = Buffer.from(MASKED_ROOT.map((b, i) => b ^ MASK[i % MASK.length]));
const bcAesKeyHex = crypto.createHash('sha256').update(Buffer.concat([Buffer.from('gaajini-bc:'), rootBytes])).digest('hex');

const compileHelperCode = `
const { app } = require('electron');
const fs = require('fs');
const vm = require('vm');
const v8 = require('v8');
const crypto = require('crypto');
const Module = require('module');
try {
  v8.setFlagsFromString('--no-lazy');
  v8.setFlagsFromString('--no-flush-bytecode');
  const src = fs.readFileSync(${JSON.stringify(mainSrcPath)}, 'utf-8');
  const wrapped = Module.wrap(src);
  const script = new vm.Script(wrapped, { produceCachedData: true });
  if (!script.cachedData || !script.cachedData.length) {
    throw new Error('Failed to generate V8 cachedData for main.js');
  }
  const key = Buffer.from(${JSON.stringify(bcAesKeyHex)}, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(script.cachedData), cipher.final()]);
  const tag = cipher.getAuthTag();
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32LE(wrapped.length, 0);
  const out = Buffer.concat([lenBuf, iv, tag, enc]);
  fs.writeFileSync(${JSON.stringify(mainEncOutPath)}, out);
  app.exit(0);
} catch (err) {
  console.error(err);
  app.exit(1);
}
`;

fs.writeFileSync(path.join(compilerDir, 'package.json'), JSON.stringify({ name: 'bc-compiler', version: '1.0.0', main: 'index.js' }), 'utf-8');
fs.writeFileSync(path.join(compilerDir, 'index.js'), compileHelperCode, 'utf-8');
const cleanEnv = { ...process.env };
delete cleanEnv.ELECTRON_RUN_AS_NODE;
execFileSync(electronExe, [compilerDir], {
  env: cleanEnv,
  stdio: 'inherit'
});
fs.rmSync(compilerDir, { recursive: true, force: true });

// 4. Write minimal obfuscated V8-bytecode loader for STAGE/src/main/main.js
const loaderRaw = `
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const v8 = require('v8');
const crypto = require('crypto');
v8.setFlagsFromString('--no-lazy');
v8.setFlagsFromString('--no-flush-bytecode');
const M = ${JSON.stringify(MASK)};
const R = ${JSON.stringify(MASKED_ROOT)};
const k = crypto.createHash('sha256').update(Buffer.concat([Buffer.from('gaajini-bc:'), Buffer.from(R.map((b, i) => b ^ M[i % M.length]))])).digest();
const buf = fs.readFileSync(path.join(__dirname, 'main.enc'));
const srcLen = buf.readUInt32LE(0);
const iv = buf.subarray(4, 16);
const tag = buf.subarray(16, 32);
const enc = buf.subarray(32);
const d = crypto.createDecipheriv('aes-256-gcm', k, iv);
d.setAuthTag(tag);
const bc = Buffer.concat([d.update(enc), d.final()]);
const s = new vm.Script(' '.repeat(srcLen), { cachedData: bc });
if (s.cachedDataRejected) { process.exit(1); }
const fn = s.runInThisContext();
fn(exports, require, module, __filename, __dirname);
`;
const loaderMin = esbuild.transformSync(loaderRaw, {
  minify: true,
  legalComments: 'none',
  target: 'node20'
}).code;
fs.writeFileSync(path.join(STAGE, 'src', 'main', 'main.js'), loaderMin, 'utf-8');

// 5. Write staged package.json (removes src/services/**/* raw sources & wires afterPack fuses)
const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
const stagedPkg = {
  ...rootPkg,
  build: {
    ...rootPkg.build,
    electronDist: path.join(ROOT, 'node_modules', 'electron', 'dist'),
    directories: {
      output: path.join(ROOT, 'release')
    },
    afterPack: path.join(STAGE, 'scripts', 'after-pack-fuses.js'),
    files: [
      'src/main/main.js',
      'src/main/main.enc',
      'src/main/preload.js',
      'src/main/native/*.node',
      'dist/renderer/**/*',
      'dist/build-meta.json',
      'web-portal/**/*',
      'package.json'
    ]
  }
};
fs.writeFileSync(path.join(STAGE, 'package.json'), JSON.stringify(stagedPkg, null, 2), 'utf-8');

// 6. Link node_modules into STAGE
fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(STAGE, 'node_modules'), 'junction');

console.log('✅ Protected ASAR staging complete (V8 bytecode + AES-256-GCM + stripped services) at dist/asar-stage');
