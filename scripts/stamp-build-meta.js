const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const distDir = path.join(root, 'dist');
fs.mkdirSync(distDir, { recursive: true });

let commitSha = null;
let committedAt = new Date().toISOString();
let commitMessage = '';

try {
  commitSha = execSync('git rev-parse HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  committedAt = execSync('git show -s --format=%cI HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  commitMessage = execSync('git show -s --format=%s HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
} catch (e) {
  // Ignore when built outside a Git checkout
}

const meta = {
  version: pkg.version || '1.0.0',
  commitSha,
  committedAt,
  commitMessage,
  builtAt: new Date().toISOString()
};

fs.writeFileSync(path.join(distDir, 'build-meta.json'), JSON.stringify(meta, null, 2));
console.log(`Stamped dist/build-meta.json: v${meta.version} (${commitSha ? commitSha.slice(0, 7) : 'no-git'})`);
