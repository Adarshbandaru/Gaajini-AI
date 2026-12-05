const { spawn } = require('child_process');
const path = require('path');
const electron = require('electron');

// Ensure ELECTRON_RUN_AS_NODE is stripped so Electron launches in GUI main-process mode
const cleanEnv = { ...process.env };
delete cleanEnv.ELECTRON_RUN_AS_NODE;

const appRoot = path.join(__dirname, '..');
const child = spawn(electron, [appRoot, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: cleanEnv
});

child.on('close', (code) => {
  process.exit(code || 0);
});
