// Self-healing Electron runner guard:
// If launched while ELECTRON_RUN_AS_NODE is set in environment (e.g. from IDE terminal),
// electron.exe runs as plain Node.js instead of Electron GUI.
// We detect this, clean the environment, and re-spawn into real Electron.
const electronModule = require('electron');
if (typeof electronModule === 'string' || process.env.ELECTRON_RUN_AS_NODE !== undefined) {
  const { spawn } = require('child_process');
  const electronExe = typeof electronModule === 'string' ? electronModule : require('electron');
  const cleanEnv = { ...process.env };
  delete cleanEnv.ELECTRON_RUN_AS_NODE;
  const child = spawn(electronExe, [__dirname + '/../../', ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: cleanEnv
  });
  child.on('close', (code) => process.exit(code || 0));
  return;
}

const { app, BrowserWindow, ipcMain, globalShortcut, screen, desktopCapturer, shell, clipboard } = electronModule;
const { execSync, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const https = require('https');
const crypto = require('crypto');

if (app.isPackaged) {
  const suspiciousFlags = [...process.execArgv, ...process.argv].some((a) =>
    /--inspect|--remote-debugging-port/i.test(String(a || ''))
  );
  if (suspiciousFlags || (process.env.NODE_OPTIONS && /--inspect/i.test(process.env.NODE_OPTIONS))) {
    app.exit(1);
  }
}

const LICENSE_SHEET_ID = '1ofFWSl6cYyFZBhTg2PaYm7sRcu7HXD85Gm2DJYbIYmA';
const OWNER_PASS_DIGEST = 'f88524636111ba255af0c9ac81c9e083f6295a7525e03766e37711c51c0427f3';
const KEY_MASK = [0x5a, 0xa5, 0x3c, 0xc3, 0x69, 0x96, 0x0f, 0xf0];
const MASKED_ROOT = [
  223, 101, 187, 59, 135, 88, 218, 210,
  28, 203, 191, 185, 104, 203, 114, 115,
  85, 113, 133, 66, 31, 205, 21, 56,
  131, 8, 27, 15, 50, 9, 243, 34
];

function getRootSecretBuffer() {
  return Buffer.from(MASKED_ROOT.map((b, i) => b ^ KEY_MASK[i % KEY_MASK.length]));
}

const GITHUB_REPO = 'Adarshbandaru/Gaajini-AI';
const GITHUB_BRANCH = 'main';
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const GITHUB_COMMITS_URL = `https://github.com/${GITHUB_REPO}/commits/${GITHUB_BRANCH}`;

if (process.platform === 'win32') {
  if (app.isPackaged) {
    app.setAppUserModelId('com.gaajini.ai');
  }
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
}

let mainWindow = null;
let topOrderInterval = null;
let updateBootTimer = null;
let updatePollInterval = null;
let latestUpdateStatus = null;
let isStealthActive = true;
let isClickThrough = false;
let currentOpacity = 0.96;
let isCameraAnchor = false;
let currentWindowWidth = 660;
let currentScreenIndex = -1;

function applyStealthWindowProtection(win) {
  if (!win || win.isDestroyed()) return;
  win.setSkipTaskbar(true);
  win.setContentProtection(isStealthActive);
  win.setAlwaysOnTop(true, 'screen-saver', 1);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
}

function getCenteredCameraBounds(winWidth, winHeight) {
  const displays = screen.getAllDisplays();
  const display =
    (currentScreenIndex >= 0 && displays[currentScreenIndex]) ||
    (mainWindow && !mainWindow.isDestroyed() ? screen.getDisplayMatching(mainWindow.getBounds()) : null) ||
    screen.getPrimaryDisplay();
  const bounds = display.bounds;
  const workArea = display.workArea;
  const w = Math.max(480, Math.min(Math.round(winWidth), Math.round(workArea.width * 0.9)));
  const maxH = Math.max(260, Math.min(Math.round(workArea.height * 0.86), 840));
  const h = Math.max(56, Math.min(Math.round(winHeight), maxH));
  return {
    x: bounds.x + Math.round((bounds.width - w) / 2),
    y: workArea.y + 4,
    width: w,
    height: h
  };
}

function toggleCameraAnchor() {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  currentWindowWidth = currentWindowWidth >= 800 ? 660 : 820;
  const cur = mainWindow.getBounds();
  mainWindow.setBounds(getCenteredCameraBounds(currentWindowWidth, cur.height));
  applyStealthWindowProtection(mainWindow);
  mainWindow.moveTop();
  const isWide = currentWindowWidth >= 800;
  mainWindow.webContents.send('status-update', { isWide });
  return isWide;
}

// Native Audio Loopback capture (WASAPI on Windows)
let nativeAddon = null;
let activeLoopback = null;

try {
  const rawNativePath = path.join(__dirname, 'native/gaajini-audio-loopback.node');
  const unpackedNativePath = rawNativePath.replace('app.asar', 'app.asar.unpacked');
  const nativePath = fs.existsSync(unpackedNativePath) ? unpackedNativePath : rawNativePath;
  if (fs.existsSync(nativePath)) {
    nativeAddon = require(nativePath);
    console.log('✅ Native WASAPI audio loopback module loaded successfully');
  }
} catch (e) {
  console.warn('Native loopback module not available on this platform:', e.message);
}

function createStealthOverlay() {
  const initialBounds = getCenteredCameraBounds(currentWindowWidth, 430);

  mainWindow = new BrowserWindow({
    width: initialBounds.width,
    height: initialBounds.height,
    x: initialBounds.x,
    y: initialBounds.y,
    minWidth: 480,
    frame: false,
    transparent: true,
    roundedCorners: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hiddenInMissionControl: true,
    resizable: false,
    focusable: false,
    show: false,
    type: process.platform === 'win32' ? 'toolbar' : 'panel',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      devTools: !app.isPackaged,
      backgroundThrottling: false
    }
  });

  if (app.isPackaged) {
    mainWindow.webContents.on('devtools-opened', () => {
      mainWindow.webContents.closeDevTools();
    });
  }

  mainWindow.webContents.setBackgroundThrottling(false);

  // Apply WDA_EXCLUDEFROMCAPTURE + WS_EX_TOOLWINDOW before mapping any visible frame
  applyStealthWindowProtection(mainWindow);

  // Log renderer console messages to terminal for instant diagnostics
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error(`❌ Renderer failed to load (${errorCode}): ${errorDescription} at ${validatedURL}`);
  });

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[Renderer] ${message}`);
  });

  mainWindow.once('ready-to-show', () => {
    applyStealthWindowProtection(mainWindow);
    mainWindow.showInactive();
    applyStealthWindowProtection(mainWindow);
  });

  mainWindow.on('show', () => {
    applyStealthWindowProtection(mainWindow);
  });

  if (process.platform === 'win32') {
    if (topOrderInterval) clearInterval(topOrderInterval);
    topOrderInterval = setInterval(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setAlwaysOnTop(true, 'screen-saver', 1);
        mainWindow.setContentProtection(isStealthActive);
      } else if (topOrderInterval) {
        clearInterval(topOrderInterval);
        topOrderInterval = null;
      }
    }, 1000);
  }

  const distIndexPath = path.join(__dirname, '../../dist/renderer/index.html');
  if (process.env.ELECTRON_START_URL) {
    mainWindow.loadURL(process.env.ELECTRON_START_URL);
  } else if (fs.existsSync(distIndexPath)) {
    mainWindow.loadFile(distIndexPath);
  } else {
    mainWindow.loadURL('http://localhost:5173');
  }

  mainWindow.on('closed', () => {
    if (topOrderInterval) {
      clearInterval(topOrderInterval);
      topOrderInterval = null;
    }
    stopLoopbackCapture();
    mainWindow = null;
  });

  setupHotkeys();
}

function setupHotkeys() {
  // Camera Anchor Mode: Teleprompter directly under webcam for zero eye-movement (Ctrl+Shift+T or Ctrl+Shift+H)
  try {
    globalShortcut.register('CommandOrControl+Shift+T', () => {
      if (!isLicenseActivated()) return;
      toggleCameraAnchor();
    });
  } catch (e) {
    console.error('Failed to register Ctrl+Shift+T:', e);
  }

  try {
    globalShortcut.register('CommandOrControl+Shift+H', () => {
      if (!isLicenseActivated()) return;
      toggleCameraAnchor();
    });
  } catch (e) {
    console.error('Failed to register Ctrl+Shift+H:', e);
  }

  // DevTools Toggle for diagnostics in dev builds only
  if (!app.isPackaged) {
    globalShortcut.register('CommandOrControl+Shift+I', () => {
      if (!mainWindow) return;
      if (mainWindow.webContents.isDevToolsOpened()) {
        mainWindow.webContents.closeDevTools();
      } else {
        mainWindow.webContents.openDevTools({ mode: 'detach' });
      }
    });
  }

  // Panic Key: Instantly toggle show/hide without stealing browser focus (Ctrl+Shift+X)
  globalShortcut.register('CommandOrControl+Shift+X', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.showInactive();
    }
  });

  // Click-Through Toggle: Pass all clicks & hover cursors to windows underneath (Ctrl+Shift+M)
  globalShortcut.register('CommandOrControl+Shift+M', () => {
    if (!mainWindow) return;
    isClickThrough = !isClickThrough;
    mainWindow.setIgnoreMouseEvents(isClickThrough);
    mainWindow.webContents.send('status-update', { isClickThrough });
  });

  // Opacity Controls: Ghost Mode (Ctrl+Shift+Down / Ctrl+Shift+Up)
  globalShortcut.register('CommandOrControl+Shift+Down', () => {
    if (!mainWindow) return;
    currentOpacity = Math.max(0.15, currentOpacity - 0.1);
    mainWindow.setOpacity(currentOpacity);
    mainWindow.webContents.send('status-update', { opacity: currentOpacity });
  });

  globalShortcut.register('CommandOrControl+Shift+Up', () => {
    if (!mainWindow) return;
    currentOpacity = Math.min(1.0, currentOpacity + 0.1);
    mainWindow.setOpacity(currentOpacity);
    mainWindow.webContents.send('status-update', { opacity: currentOpacity });
  });

  // Screenshot / Vision Solve Hotkey: Snap current screen region for AI (Ctrl+Shift+S)
  globalShortcut.register('CommandOrControl+Shift+S', async () => {
    if (!mainWindow || !isLicenseActivated()) return;
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 1920, height: 1080 }
      });
      if (sources && sources.length > 0) {
        const jpegBuf = sources[0].thumbnail.toJPEG(80);
        const screenshotDataUrl = `data:image/jpeg;base64,${jpegBuf.toString('base64')}`;
        mainWindow.webContents.send('screen-captured', screenshotDataUrl);
      }
    } catch (err) {
      console.error('Failed to capture screen:', err);
    }
  });

  // Hands-free Ask Now & Copy Answer Hotkeys (work even in Click-Through mode)
  globalShortcut.register('CommandOrControl+Shift+Space', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send('shortcut-action', 'ask-now');
  });
  globalShortcut.register('CommandOrControl+Shift+C', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send('shortcut-action', 'copy-answer');
  });

  // Multi-Monitor Camera-Center Switch (Ctrl+Shift+Left / Ctrl+Shift+Right)
  const moveDisplayBy = (delta) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const displays = screen.getAllDisplays();
    if (displays.length <= 1) return;
    const curDisplay = screen.getDisplayMatching(mainWindow.getBounds());
    const idx = Math.max(0, displays.findIndex((d) => d.id === curDisplay.id));
    currentScreenIndex = (idx + delta + displays.length) % displays.length;
    const cur = mainWindow.getBounds();
    mainWindow.setBounds(getCenteredCameraBounds(currentWindowWidth, cur.height));
    applyStealthWindowProtection(mainWindow);
  };
  globalShortcut.register('CommandOrControl+Shift+Left', () => moveDisplayBy(-1));
  globalShortcut.register('CommandOrControl+Shift+Right', () => moveDisplayBy(1));
}

function stopLoopbackCapture() {
  if (activeLoopback) {
    try {
      activeLoopback.stop();
    } catch (e) { }
    activeLoopback = null;
  }
}

// IPC Handlers
ipcMain.handle('toggle-camera-anchor', () => {
  return toggleCameraAnchor();
});

ipcMain.handle('set-stealth', (event, enabled) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    isStealthActive = !!enabled;
    mainWindow.setContentProtection(isStealthActive);
    return isStealthActive;
  }
  return false;
});

ipcMain.handle('set-click-through', (event, enabled) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    isClickThrough = !!enabled;
    mainWindow.setIgnoreMouseEvents(isClickThrough);
    return isClickThrough;
  }
  return false;
});

ipcMain.handle('set-focusable', (event, enabled) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    const f = !!enabled;
    mainWindow.setFocusable(f);
    mainWindow.setSkipTaskbar(true);
    if (f) {
      mainWindow.focus();
    } else {
      mainWindow.blur();
    }
    return f;
  }
  return false;
});

ipcMain.handle('set-opacity', (event, opacity) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    currentOpacity = Math.min(1.0, Math.max(0.1, Number(opacity)));
    mainWindow.setOpacity(currentOpacity);
    return currentOpacity;
  }
  return 1.0;
});

ipcMain.on('resize-window-bounds', (_event, payload) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const cur = mainWindow.getBounds();
  const desiredWidth = payload && typeof payload === 'object' ? Number(payload.width) : currentWindowWidth;
  const desiredHeight = payload && typeof payload === 'object' ? Number(payload.height) : Number(payload);
  if (desiredWidth && !Number.isNaN(desiredWidth)) {
    currentWindowWidth = desiredWidth;
  }
  const next = getCenteredCameraBounds(currentWindowWidth, Number(desiredHeight) || cur.height);
  if (
    Math.abs(cur.height - next.height) >= 4 ||
    Math.abs(cur.width - next.width) >= 6 ||
    Math.abs(cur.x - next.x) >= 2 ||
    Math.abs(cur.y - next.y) >= 2
  ) {
    mainWindow.setBounds(next);
    applyStealthWindowProtection(mainWindow);
  }
});

ipcMain.handle('minimize-window', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.handle('close-window', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.handle('clipboard-write', (_event, text) => {
  try {
    clipboard.writeText(String(text || ''));
    return true;
  } catch (e) {
    return false;
  }
});

// Audio Loopback Handlers
ipcMain.handle('list-audio-devices', () => {
  if (!isLicenseActivated()) return [];
  if (nativeAddon && nativeAddon.listOutputDevices) {
    try {
      return nativeAddon.listOutputDevices();
    } catch (e) {
      console.error('Error listing output devices:', e);
    }
  }
  return [];
});

ipcMain.handle('start-system-loopback', (event, deviceId) => {
  if (!isLicenseActivated()) {
    return { ok: false, error: 'Device verification required.' };
  }
  if (!nativeAddon || !nativeAddon.OutputLoopbackCapture) {
    return { ok: false, error: 'Native loopback addon not supported on this platform' };
  }

  stopLoopbackCapture();

  try {
    const devices = nativeAddon.listOutputDevices ? nativeAddon.listOutputDevices() : [];
    const targetDevice =
      (deviceId && devices.find((d) => d.id === deviceId)) ||
      devices.find((d) => d.isDefault) ||
      devices[0];
    const targetId = targetDevice ? targetDevice.id : deviceId;
    if (!targetId) {
      return { ok: false, error: 'No Windows audio output device found.' };
    }

    const capture = new nativeAddon.OutputLoopbackCapture();
    // OutputLoopbackCapture emits 16kHz mono Float32Array(160) frames (~10ms).
    // Batch 4 frames (640 samples = 40ms) and convert Float32 -> Int16 linear16 for Deepgram.
    const batch = new Float32Array(640);
    let batchOffset = 0;
    let maxAbs = 0;
    let loggedFirstSignal = false;

    capture.start(
      targetId,
      (err, floatChunk) => {
        if (err) {
          console.error('[WASAPI] Capture callback error:', err);
          return;
        }
        if (!floatChunk || typeof floatChunk.length !== 'number') return;

        for (let i = 0; i < floatChunk.length; i++) {
          const v = floatChunk[i];
          const av = v < 0 ? -v : v;
          if (av > maxAbs) maxAbs = av;
          batch[batchOffset++] = v;

          if (batchOffset === batch.length) {
            if (maxAbs > 0.002 && mainWindow && !mainWindow.isDestroyed()) {
              if (!loggedFirstSignal) {
                loggedFirstSignal = true;
                console.log(`[WASAPI] System audio detected (peak=${maxAbs.toFixed(3)}) -> streaming to STT`);
              }
              const pcm16 = new Int16Array(batch.length);
              for (let j = 0; j < batch.length; j++) {
                const s = Math.max(-1, Math.min(1, batch[j]));
                pcm16[j] = s < 0 ? s * 0x8000 : s * 0x7fff;
              }
              mainWindow.webContents.send('loopback-audio-chunk', Buffer.from(pcm16.buffer));
            }
            batchOffset = 0;
            maxAbs = 0;
          }
        }
      },
      (cbErr) => {
        console.error('[WASAPI] Loopback error:', cbErr);
      }
    );

    activeLoopback = capture;
    console.log(`🎧 [WASAPI] Loopback active on: ${targetDevice ? targetDevice.name : targetId}`);
    return { ok: true, deviceName: targetDevice?.name };
  } catch (err) {
    console.error('Failed to start WASAPI loopback:', err);
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('stop-system-loopback', () => {
  stopLoopbackCapture();
  return { ok: true };
});

// Web Portal Sync & Local Receiver (127.0.0.1:3847)
let syncServer = null;
function getProfileFilePath() {
  return path.join(app.getPath('userData'), 'gaajini-profile.json');
}

function startProfileSyncServer() {
  if (syncServer) return;
  syncServer = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, app: 'gaajini-ai' }));
      return;
    }

    if (req.method === 'POST' && req.url === '/sync') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 2 * 1024 * 1024) req.destroy();
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          fs.writeFileSync(getProfileFilePath(), JSON.stringify(parsed, null, 2), 'utf-8');
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('profile-synced', parsed);
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end();
  });

  syncServer.on('error', (err) => {
    console.warn('Profile sync server unavailable:', err.message);
  });
  syncServer.listen(3847, '127.0.0.1', () => {
    console.log('🌐 Gaajini Profile Sync listener ready on http://127.0.0.1:3847');
  });
}

ipcMain.handle('get-saved-profile', () => {
  if (!isLicenseActivated()) return null;
  try {
    const p = getProfileFilePath();
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf-8'));
    }
  } catch (e) { }
  return null;
});

ipcMain.handle('save-profile', (_event, profileData) => {
  if (!isLicenseActivated()) return { ok: false, error: 'Device verification required.' };
  try {
    if (!profileData || typeof profileData !== 'object') return { ok: false };
    const p = getProfileFilePath();
    const existing = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf-8')) : {};
    const merged = { ...existing, ...profileData, updatedAt: new Date().toISOString() };
    fs.writeFileSync(p, JSON.stringify(merged, null, 2), 'utf-8');
    return { ok: true };
  } catch (e) {
    console.error('Failed to persist profile:', e.message);
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('open-web-portal', () => {
  const rawPortalPath = path.join(__dirname, '../../web-portal/index.html');
  const unpackedPortalPath = rawPortalPath.replace('app.asar', 'app.asar.unpacked');
  const portalFilePath = fs.existsSync(unpackedPortalPath) ? unpackedPortalPath : rawPortalPath;
  const portalUrl = process.env.GAAJINI_PORTAL_URL || `file://${portalFilePath.replace(/\\/g, '/')}`;
  shell.openExternal(portalUrl);
  return true;
});

function getMachineIdentity() {
  let rawId = '';
  if (process.platform === 'win32') {
    try {
      const out = execSync(
        'reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid',
        { encoding: 'utf-8', windowsHide: true, timeout: 3000 }
      );
      const match = out.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
      if (match && match[1]) rawId = match[1].trim();
    } catch (_) { }
  }
  if (!rawId) {
    rawId = `${os.hostname()}|${os.platform()}|${os.arch()}|${os.userInfo().username}`;
  }
  const hash = crypto
    .createHash('sha256')
    .update(`gaajini-device:${rawId}`)
    .digest('hex')
    .toUpperCase();
  const code = `GJN-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}`;
  return { code, rawId };
}

function getLicenseFilePath() {
  return path.join(app.getPath('userData'), 'gaajini-license.json');
}

let cachedActivated = false;

function signLifelongLicense(code, rawId) {
  return crypto
    .createHmac('sha256', getRootSecretBuffer())
    .update(`${code}|${rawId}|LIFELONG`)
    .digest('hex');
}

function writeLifelongLicense(code, rawId, method = 'sheet') {
  const payloadObj = {
    code,
    rawHash: crypto.createHash('sha256').update(rawId).digest('hex'),
    activatedAt: new Date().toISOString(),
    method
  };
  const key = crypto
    .createHash('sha256')
    .update(Buffer.concat([getRootSecretBuffer(), Buffer.from(`:${rawId}`)]))
    .digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payloadObj), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const stored = {
    v: 2,
    code,
    activatedAt: payloadObj.activatedAt,
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    enc: encrypted.toString('hex'),
    sig: signLifelongLicense(code, rawId)
  };
  fs.writeFileSync(getLicenseFilePath(), JSON.stringify(stored, null, 2), 'utf-8');
  cachedActivated = true;
  return payloadObj.activatedAt;
}

function readValidLocalLicense() {
  const { code, rawId } = getMachineIdentity();
  try {
    const filePath = getLicenseFilePath();
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      const expectedSig = signLifelongLicense(code, rawId);
      if (
        data &&
        data.v === 2 &&
        data.code === code &&
        typeof data.sig === 'string' &&
        data.sig.length === expectedSig.length &&
        crypto.timingSafeEqual(Buffer.from(data.sig), Buffer.from(expectedSig)) &&
        typeof data.iv === 'string' &&
        typeof data.tag === 'string' &&
        typeof data.enc === 'string'
      ) {
        const key = crypto
          .createHash('sha256')
          .update(Buffer.concat([getRootSecretBuffer(), Buffer.from(`:${rawId}`)]))
          .digest();
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(data.iv, 'hex'));
        decipher.setAuthTag(Buffer.from(data.tag, 'hex'));
        const dec = JSON.parse(
          Buffer.concat([decipher.update(Buffer.from(data.enc, 'hex')), decipher.final()]).toString('utf8')
        );
        if (dec && dec.code === code) {
          cachedActivated = true;
          return {
            activated: true,
            code,
            activatedAt: dec.activatedAt || data.activatedAt || null
          };
        }
      }
    }
  } catch (_) { }
  cachedActivated = false;
  return { activated: false, code };
}

function isLicenseActivated() {
  if (cachedActivated) return true;
  return readValidLocalLicense().activated;
}

function fetchHttpsText(targetUrl, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      targetUrl,
      {
        headers: {
          'User-Agent': 'Gaajini-AI-License-Check/1.0',
          'Cache-Control': 'no-cache'
        },
        timeout: 10000
      },
      (res) => {
        if (
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location &&
          redirectsLeft > 0
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, targetUrl).toString();
          resolve(fetchHttpsText(nextUrl, redirectsLeft - 1));
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`Google Sheet returned HTTP ${res.statusCode}`));
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => resolve(body));
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Google Sheet request timed out'));
    });
    req.on('error', reject);
  });
}

function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const text = (csvText || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      continue;
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
  }
  return rows;
}

async function checkSheetAndActivate() {
  const local = readValidLocalLicense();
  if (local.activated) {
    return { ok: true, ...local };
  }

  const { code, rawId } = getMachineIdentity();
  let csvText = '';
  const urls = [
    `https://docs.google.com/spreadsheets/d/${LICENSE_SHEET_ID}/export?format=csv&t=${Date.now()}`,
    `https://docs.google.com/spreadsheets/d/${LICENSE_SHEET_ID}/gviz/tq?tqx=out:csv&t=${Date.now()}`
  ];

  let lastErr = null;
  for (const u of urls) {
    try {
      csvText = await fetchHttpsText(u);
      if (csvText) break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!csvText) {
    return {
      ok: false,
      activated: false,
      code,
      message: `Unable to reach verification sheet (${lastErr?.message || 'network error'}). Check internet & sheet sharing.`
    };
  }

  const rows = parseCsvRows(csvText);
  const target = code.toUpperCase();
  const matchedRow = rows.find((r) => (r[0] || '').trim().toUpperCase() === target);

  if (!matchedRow) {
    return {
      ok: true,
      activated: false,
      code,
      status: 'pending',
      message: 'Code not found in sheet yet. Send this Verification Code to the admin.'
    };
  }

  const decision = (matchedRow[1] || '').trim().toLowerCase();
  const approvedValues = new Set(['yes', 'y', 'true', '1', 'active', 'approved', 'allow']);
  if (!approvedValues.has(decision)) {
    return {
      ok: true,
      activated: false,
      code,
      status: 'denied',
      message: 'Waiting for admin approval (set Column B to "yes" in the Google Sheet).'
    };
  }

  try {
    const activatedAt = writeLifelongLicense(code, rawId, 'sheet');
    return {
      ok: true,
      activated: true,
      code,
      activatedAt,
      justActivated: true
    };
  } catch (err) {
    return {
      ok: false,
      activated: false,
      code,
      message: `Approved, but failed to save local license: ${err.message}`
    };
  }
}

ipcMain.handle('get-license-status', () => readValidLocalLicense());
ipcMain.handle('verify-license', () => checkSheetAndActivate());
ipcMain.handle('verify-owner-passkey', (_event, passkey) => {
  const { code, rawId } = getMachineIdentity();
  try {
    const candidate = crypto
      .createHash('sha256')
      .update(`gaajini-owner-pass:${String(passkey || '').trim()}:AdarshBandaru`)
      .digest('hex');
    if (
      candidate.length === OWNER_PASS_DIGEST.length &&
      crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(OWNER_PASS_DIGEST))
    ) {
      const activatedAt = writeLifelongLicense(code, rawId, 'owner-passkey');
      return { ok: true, activated: true, code, activatedAt, justActivated: true };
    }
  } catch (_) { }
  return { ok: false, activated: false, code, message: 'Invalid admin passkey.' };
});

function getLocalBuildMeta() {
  const rootDir = path.join(__dirname, '../..');
  const buildMetaPath = path.join(__dirname, '../../dist/build-meta.json');
  let version = app.getVersion ? app.getVersion() : '1.0.0';
  let commitSha = null;
  let committedAt = null;
  let commitMessage = '';

  // When running from source repo (npm start), read live git HEAD first
  if (!app.isPackaged && fs.existsSync(path.join(rootDir, '.git'))) {
    try {
      commitSha = execSync('git rev-parse HEAD', { cwd: rootDir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
      committedAt = execSync('git show -s --format=%cI HEAD', { cwd: rootDir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
      commitMessage = execSync('git show -s --format=%s HEAD', { cwd: rootDir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch (e) { }
  }

  if (!commitSha && fs.existsSync(buildMetaPath)) {
    try {
      const stamped = JSON.parse(fs.readFileSync(buildMetaPath, 'utf-8'));
      version = stamped.version || version;
      commitSha = stamped.commitSha || null;
      committedAt = stamped.committedAt || stamped.builtAt || null;
      commitMessage = stamped.commitMessage || '';
    } catch (e) { }
  }

  return {
    version,
    commitSha,
    shortSha: commitSha ? commitSha.slice(0, 7) : 'unknown',
    committedAt,
    commitMessage
  };
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseGitHubCommitAtom(xml) {
  const entries = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;
  while ((match = entryRegex.exec(xml)) !== null) {
    const block = match[1];
    const shaMatch = block.match(/Grit::Commit\/([0-9a-f]{40})/i);
    const linkMatch = block.match(/<link[^>]+href="([^"]+)"/i);
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const updatedMatch = block.match(/<updated>([^<]+)<\/updated>/i);
    const preMatch = block.match(/&lt;pre[^&]*&gt;([\s\S]*?)&lt;\/pre&gt;/i);
    if (shaMatch) {
      const rawTitle = preMatch ? decodeXmlEntities(preMatch[1]) : titleMatch ? titleMatch[1] : '';
      entries.push({
        sha: shaMatch[1],
        url: linkMatch ? linkMatch[1] : GITHUB_COMMITS_URL,
        updated: updatedMatch ? updatedMatch[1].trim() : null,
        message: decodeXmlEntities(rawTitle).replace(/\s+/g, ' ').trim().split('\n')[0]
      });
    }
  }
  return entries;
}

async function fetchTextWithTimeout(url, headers = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Gaajini-AI-Updater', ...headers },
      signal: ctrl.signal
    });
    if (!resp.ok) return { ok: false, status: resp.status };
    return { ok: true, text: await resp.text() };
  } catch (e) {
    return { ok: false, status: 0, error: e.message };
  } finally {
    clearTimeout(timer);
  }
}

async function checkForGitHubUpdates() {
  const local = getLocalBuildMeta();
  const feedRes = await fetchTextWithTimeout(
    `https://github.com/${GITHUB_REPO}/commits/${GITHUB_BRANCH}.atom`,
    { Accept: 'application/atom+xml,application/xml,text/xml' }
  );

  const entries = feedRes.ok ? parseGitHubCommitAtom(feedRes.text) : [];
  if (entries.length === 0) {
    const fallback = {
      ok: false,
      hasUpdate: false,
      local,
      error: feedRes.status === 404 ? 'No commits pushed to main yet' : (feedRes.error || `GitHub HTTP ${feedRes.status}`),
      checkedAt: new Date().toISOString()
    };
    latestUpdateStatus = fallback;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-status', fallback);
    }
    return fallback;
  }

  const latest = entries[0];
  const remoteSha = latest.sha;
  const shortSha = remoteSha.slice(0, 7);
  const remoteDate = latest.updated;
  const commitMessage = latest.message || 'New commit on main';
  const commitUrl = latest.url || GITHUB_COMMITS_URL;

  let aheadBy = 0;
  let hasUpdate = false;

  if (local.commitSha) {
    const idx = entries.findIndex((e) => e.sha === local.commitSha);
    if (idx === 0) {
      hasUpdate = false;
    } else if (idx > 0) {
      hasUpdate = true;
      aheadBy = idx;
    } else if (remoteDate && local.committedAt) {
      hasUpdate = Date.parse(remoteDate) > Date.parse(local.committedAt) + 2000;
      if (hasUpdate) aheadBy = entries.length;
    }
  } else if (remoteDate && local.committedAt) {
    hasUpdate = Date.parse(remoteDate) > Date.parse(local.committedAt) + 2000;
    if (hasUpdate) aheadBy = 1;
  }

  // Also check Releases Atom feed (unthrottled) to link directly to latest Release if published
  let downloadUrl = GITHUB_RELEASES_URL;
  let releaseTag = null;
  const relFeed = await fetchTextWithTimeout(`https://github.com/${GITHUB_REPO}/releases.atom`);
  if (relFeed.ok && /<entry>/i.test(relFeed.text)) {
    const relLink = relFeed.text.match(/<entry>[\s\S]*?<link[^>]+href="([^"]+)"/i);
    const relTitle = relFeed.text.match(/<entry>[\s\S]*?<title>([\s\S]*?)<\/title>/i);
    releaseTag = relTitle ? decodeXmlEntities(relTitle[1]).trim() : 'latest';
    downloadUrl = relLink ? relLink[1] : `${GITHUB_RELEASES_URL}/latest`;
  }

  const status = {
    ok: true,
    hasUpdate,
    aheadBy,
    local,
    remoteSha,
    shortSha,
    remoteDate,
    commitMessage,
    commitUrl,
    releaseTag,
    downloadUrl,
    targetUrl: downloadUrl !== GITHUB_RELEASES_URL ? downloadUrl : commitUrl,
    checkedAt: new Date().toISOString()
  };

  latestUpdateStatus = status;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', status);
  }
  return status;
}

ipcMain.handle('check-for-updates', () => checkForGitHubUpdates());
ipcMain.handle('get-update-status', () => latestUpdateStatus || { ok: false, hasUpdate: false, local: getLocalBuildMeta() });

async function resolveLatestReleaseExeUrl() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const resp = await fetch(`https://github.com/${GITHUB_REPO}/releases/latest`, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Gaajini-AI-Updater' },
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!resp.ok || !resp.url.includes('/releases/tag/')) return null;
    const tag = resp.url.split('/releases/tag/')[1].split(/[?#]/)[0];
    if (!tag) return null;
    const assetsRes = await fetchTextWithTimeout(
      `https://github.com/${GITHUB_REPO}/releases/expanded_assets/${encodeURIComponent(tag)}`
    );
    if (!assetsRes.ok) return null;
    const exeMatch = assetsRes.text.match(
      new RegExp(`href="(/${GITHUB_REPO}/releases/download/[^"]+\\.exe)"`, 'i')
    );
    return exeMatch ? `https://github.com${exeMatch[1]}` : null;
  } catch (e) {
    return null;
  }
}

ipcMain.handle('install-github-update', async () => {
  const sendProgress = (payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-install-progress', payload);
    }
  };

  // Source / terminal mode: git pull + rebuild renderer + relaunch
  if (!app.isPackaged) {
    try {
      const rootDir = path.join(__dirname, '../..');
      sendProgress({ stage: 'pulling', message: 'Pulling latest commits from GitHub...' });
      execSync('git pull --ff-only origin main', { cwd: rootDir, stdio: 'pipe' });
      sendProgress({ stage: 'building', message: 'Rebuilding app...' });
      execSync('npm run build:renderer', { cwd: rootDir, stdio: 'pipe' });
      sendProgress({ stage: 'restarting', message: 'Restarting Gaajini AI...' });
      setTimeout(() => {
        app.relaunch();
        app.exit(0);
      }, 450);
      return { ok: true, mode: 'source' };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  // Packaged portable .exe: download latest Release .exe, swap on exit, and relaunch
  try {
    sendProgress({ stage: 'checking', message: 'Finding latest release binary...' });
    const exeUrl = await resolveLatestReleaseExeUrl();
    if (!exeUrl) {
      return {
        ok: false,
        needsManualRelease: true,
        fallbackUrl: latestUpdateStatus?.commitUrl || GITHUB_COMMITS_URL,
        error: 'Release .exe is still building on GitHub Actions (wait ~2 min after push) or no Release binary published yet.'
      };
    }

    const tmpExe = path.join(os.tmpdir(), `Gaajini-AI-Update-${Date.now()}.exe`);
    sendProgress({ stage: 'downloading', percent: 0, message: 'Downloading update...' });

    const resp = await fetch(exeUrl, { redirect: 'follow', headers: { 'User-Agent': 'Gaajini-AI-Updater' } });
    if (!resp.ok || !resp.body) {
      return { ok: false, error: `Download failed (HTTP ${resp.status})` };
    }

    const totalBytes = Number(resp.headers.get('content-length')) || 0;
    let receivedBytes = 0;
    const writeStream = fs.createWriteStream(tmpExe);
    const reader = resp.body.getReader();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      writeStream.write(Buffer.from(value));
      receivedBytes += value.byteLength;
      if (totalBytes > 0) {
        const percent = Math.min(99, Math.round((receivedBytes / totalBytes) * 100));
        sendProgress({ stage: 'downloading', percent, message: `Downloading update (${percent}%)...` });
      }
    }
    await new Promise((resolve, reject) => {
      writeStream.on('finish', resolve);
      writeStream.on('error', reject);
      writeStream.end();
    });

    const stat = fs.statSync(tmpExe);
    if (stat.size < 10 * 1024 * 1024) {
      try { fs.unlinkSync(tmpExe); } catch (e) { }
      return { ok: false, error: 'Downloaded update file was incomplete.' };
    }

    const currentExe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    const ps1Path = path.join(os.tmpdir(), `gaajini-self-update-${Date.now()}.ps1`);
    const logPath = path.join(os.tmpdir(), 'gaajini-update.log');
    const dstDir = path.dirname(currentExe);
    const dstBaseName = path.basename(currentExe, '.exe');
    const psScript = `
$ErrorActionPreference = 'Continue'
$pidToWait = ${process.pid}
$dstName = '${dstBaseName.replace(/'/g, "''")}'
$src = '${tmpExe.replace(/'/g, "''")}'
$dst = '${currentExe.replace(/'/g, "''")}'
$dstDir = '${dstDir.replace(/'/g, "''")}'
$log = '${logPath.replace(/'/g, "''")}'
"Starting self-update at $(Get-Date)" | Out-File -FilePath $log -Encoding utf8
for ($i = 0; $i -lt 50; $i++) {
  $p1 = Get-Process -Id $pidToWait -ErrorAction SilentlyContinue
  $p2 = Get-Process -Name $dstName -ErrorAction SilentlyContinue
  if (-not $p1 -and -not $p2) { break }
  Start-Sleep -Milliseconds 300
}
Start-Sleep -Milliseconds 600
$copied = $false
for ($i = 0; $i -lt 25; $i++) {
  try {
    Copy-Item -Path $src -Destination $dst -Force -ErrorAction Stop
    Remove-Item -Path $src -Force -ErrorAction SilentlyContinue
    $copied = $true
    "Replaced $dst cleanly on attempt $i" | Out-File -FilePath $log -Append -Encoding utf8
    break
  } catch {
    Start-Sleep -Milliseconds 400
  }
}
$toLaunch = if ($copied) { $dst } else { $src }
$launchDir = Split-Path -Parent $toLaunch
"Launching $toLaunch" | Out-File -FilePath $log -Append -Encoding utf8
try {
  Start-Process -FilePath $toLaunch -WorkingDirectory $launchDir
} catch {
  cmd.exe /c start "" "$toLaunch"
}
Remove-Item -Path $PSCommandPath -Force -ErrorAction SilentlyContinue
`;
    fs.writeFileSync(ps1Path, psScript, 'utf8');
    sendProgress({ stage: 'restarting', percent: 100, message: 'Installing & restarting...' });

    const updater = spawn(
      'cmd.exe',
      ['/c', 'start', '""', '/min', 'powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ps1Path],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      }
    );
    updater.unref();

    setTimeout(() => {
      app.exit(0);
    }, 350);

    return { ok: true, mode: 'portable' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('open-update-url', (_event, url) => {
  const safeFallback = GITHUB_COMMITS_URL;
  const target =
    typeof url === 'string' &&
      (url.startsWith(`https://github.com/${GITHUB_REPO}`) ||
        url.startsWith(`https://objects.githubusercontent.com/`) ||
        url.startsWith(`https://release-assets.githubusercontent.com/`))
      ? url
      : safeFallback;
  shell.openExternal(target);
  return true;
});

// High-reliability Main-Process AI Streamer (bypasses Chromium CORS/file:// TLS quirks)
async function readLineBufferedStream(body, parseLine) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) parseLine(line);
  }
  if (buffer.trim()) parseLine(buffer);
}

const discoveredFlashCache = new Map();
const lastWorkingModelCache = new Map();
const activeStreamControllers = new Map();

async function discoverGeminiFlashModels(apiKey) {
  if (discoveredFlashCache.has(apiKey)) {
    return discoveredFlashCache.get(apiKey);
  }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`, {
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!resp.ok) {
      console.warn(`[AI-Main] /v1beta/models returned HTTP ${resp.status}`);
      return [];
    }
    const data = await resp.json();
    const models = (data.models || [])
      .filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent') &&
          /gemini/i.test(m.name)
      )
      .map((m) => m.name.replace(/^models\//, ''))
      .filter((name) => !/tts|image|audio|embedding|live|robotics|computer-use|transcribe|banana/i.test(name));

    // For real-time interview responses, low-latency flash-lite / flash models MUST come first
    // (heavy reasoning models spend 10-25s thinking before emitting first token).
    models.sort((a, b) => {
      const score = (n) => {
        if (n === 'gemini-3.1-flash-lite') return 20600;
        if (n === 'gemini-3.5-flash-lite') return 20500;
        if (n === 'gemini-2.5-flash-lite') return 20300;
        if (n === 'gemini-flash-lite-latest') return 20200;
        if (n === 'gemini-flash-latest') return 18000;
        const isFlash = /flash/i.test(n) ? 10000 : 0;
        const isLite = /lite/i.test(n) ? 5000 : 0;
        const m = n.match(/gemini-(\d+)(?:\.(\d+))?/);
        const ver = m ? Number(m[1]) * 100 + Number(m[2] || 0) : 0;
        const previewPenalty = /preview|exp/i.test(n) ? -20 : 0;
        return isFlash + isLite + ver + previewPenalty;
      };
      return score(b) - score(a);
    });

    if (models.length > 0) {
      console.log(`[AI-Main] Discovered active Gemini models (${models.length}): ${models.join(', ')}`);
      discoveredFlashCache.set(apiKey, models);
    }
    return models;
  } catch (e) {
    console.warn(`[AI-Main] Model discovery error: ${e.message}`);
    return [];
  }
}

const isRetryableGeminiStatus = (status) => [404, 429, 500, 502, 503, 504].includes(status);

async function tryGeminiSSE({ requestId, candidateModel, apiKey, bodyJson, onChunk, parentSignal }) {
  const sseUrl = `https://generativelanguage.googleapis.com/v1beta/models/${candidateModel}:streamGenerateContent?alt=sse&key=${apiKey}`;
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) throw new Error('Request cancelled');
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  let gotFirstToken = false;
  // Fast 4.5s first-token deadline so overloaded models are skipped quickly
  const firstTokenWatchdog = setTimeout(() => {
    if (!gotFirstToken) controller.abort();
  }, 4500);
  const totalTimeout = setTimeout(() => controller.abort(), 30000);

  try {
    console.log(`[AI-Main #${requestId}] Trying Gemini SSE (${candidateModel})...`);
    const t0 = Date.now();
    const resp = await fetch(sseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bodyJson,
      signal: controller.signal
    });
    console.log(`[AI-Main #${requestId}] SSE HTTP ${resp.status} (${Date.now() - t0}ms)`);

    if (!resp.ok) {
      const errText = await resp.text();
      if (isRetryableGeminiStatus(resp.status)) {
        return { retryable: true, error: new Error(`Gemini ${resp.status} (${candidateModel}): ${errText}`) };
      }
      throw new Error(`Gemini API error (${resp.status}): ${errText}`);
    }

    let accumulated = '';
    await readLineBufferedStream(resp.body, (rawLine) => {
      const line = rawLine.trim();
      if (!line.startsWith('data: ')) return;
      const payloadStr = line.slice(6).trim();
      if (!payloadStr || payloadStr === '[DONE]') return;
      try {
        const data = JSON.parse(payloadStr);
        const parts = data.candidates?.[0]?.content?.parts || [];
        for (const part of parts) {
          if (part.text) {
            if (!gotFirstToken) {
              gotFirstToken = true;
              clearTimeout(firstTokenWatchdog);
              console.log(`[AI-Main #${requestId}] First chunk from ${candidateModel} in ${Date.now() - t0}ms`);
            }
            accumulated += part.text;
            onChunk(part.text, accumulated);
          }
        }
      } catch (e) { }
    });

    if (accumulated.trim().length > 0) {
      console.log(`[AI-Main #${requestId}] Completed SSE (${candidateModel}, ${accumulated.length} chars)`);
      return { ok: true, text: accumulated };
    }
    return { retryable: true, error: new Error(`SSE returned 0 chars for ${candidateModel}`) };
  } catch (err) {
    if (parentSignal?.aborted) throw new Error('Request cancelled');
    if (err.name === 'AbortError') {
      return { retryable: true, error: new Error(`SSE timed out after 4.5s on ${candidateModel}`) };
    }
    if (/Gemini (404|429|500|502|503|504)/.test(String(err.message))) {
      return { retryable: true, error: err };
    }
    throw err;
  } finally {
    clearTimeout(firstTokenWatchdog);
    clearTimeout(totalTimeout);
    if (parentSignal) parentSignal.removeEventListener('abort', onParentAbort);
  }
}

async function tryGeminiDirect({ requestId, candidateModel, apiKey, bodyJson, onChunk, parentSignal }) {
  const directUrl = `https://generativelanguage.googleapis.com/v1beta/models/${candidateModel}:generateContent?key=${apiKey}`;
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) throw new Error('Request cancelled');
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    console.log(`[AI-Main #${requestId}] Trying Gemini direct (${candidateModel})...`);
    const t0 = Date.now();
    const resp = await fetch(directUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bodyJson,
      signal: controller.signal
    });
    console.log(`[AI-Main #${requestId}] Direct HTTP ${resp.status} (${Date.now() - t0}ms)`);
    if (!resp.ok) {
      const errText = await resp.text();
      if (isRetryableGeminiStatus(resp.status)) {
        return { retryable: true, error: new Error(`Gemini ${resp.status} (${candidateModel}): ${errText}`) };
      }
      throw new Error(`Gemini API error (${resp.status}): ${errText}`);
    }
    const data = await resp.json();
    const text = (data.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || '')
      .join('')
      .trim();
    if (text) {
      onChunk(text, text);
      console.log(`[AI-Main #${requestId}] Completed direct (${candidateModel}, ${text.length} chars)`);
      return { ok: true, text };
    }
    return { retryable: true, error: new Error(`Direct returned empty text for ${candidateModel}`) };
  } catch (err) {
    if (parentSignal?.aborted) throw new Error('Request cancelled');
    if (err.name === 'AbortError') {
      return { retryable: true, error: new Error(`Direct timed out on ${candidateModel}`) };
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (parentSignal) parentSignal.removeEventListener('abort', onParentAbort);
  }
}

function parseImageDataUrl(imageDataUrl) {
  if (!imageDataUrl || typeof imageDataUrl !== 'string') return null;
  const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

async function fetchGeminiWithFallback({ requestId, model, apiKey, fullPrompt, imageDataUrl, maxOutputTokens, onChunk, parentSignal }) {
  const discovered = await discoverGeminiFlashModels(apiKey);
  const baseFastFallbacks = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3.6-flash', 'gemini-3.8-flash'];
  const pinned = lastWorkingModelCache.get(apiKey);
  const candidates = [...new Set([...(pinned ? [pinned] : []), ...discovered, ...baseFastFallbacks])];
  const parsedImg = parseImageDataUrl(imageDataUrl);
  const parts = [{ text: fullPrompt }];
  if (parsedImg) {
    parts.push({ inlineData: { mimeType: parsedImg.mimeType, data: parsedImg.base64 } });
  }
  const bodyJson = JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.4, maxOutputTokens: Number(maxOutputTokens) || 580 }
  });

  let lastError = null;

  // Pass 1: Fast SSE across top 6 fast candidates (each stops in <=4.5s if overloaded/stalled)
  for (const candidateModel of candidates.slice(0, 6)) {
    const res = await tryGeminiSSE({ requestId, candidateModel, apiKey, bodyJson, onChunk, parentSignal });
    if (res.ok) {
      lastWorkingModelCache.set(apiKey, candidateModel);
      return res.text;
    }
    lastError = res.error;
    if (pinned === candidateModel) lastWorkingModelCache.delete(apiKey);
    console.warn(`[AI-Main #${requestId}] Skipping ${candidateModel}: ${res.error.message}`);
  }

  // Pass 2: Direct :generateContent fallback on top 3 candidates
  for (const candidateModel of candidates.slice(0, 3)) {
    const res = await tryGeminiDirect({ requestId, candidateModel, apiKey, bodyJson, onChunk, parentSignal });
    if (res.ok) {
      lastWorkingModelCache.set(apiKey, candidateModel);
      return res.text;
    }
    lastError = res.error;
    console.warn(`[AI-Main #${requestId}] Direct failed on ${candidateModel}: ${res.error.message}`);
  }

  throw lastError || new Error('Gemini returned no content from any model.');
}

ipcMain.on('ai-stream-cancel', (_event, requestId) => {
  const ctrl = activeStreamControllers.get(requestId);
  if (ctrl) {
    ctrl.abort();
    activeStreamControllers.delete(requestId);
  }
});

ipcMain.on('ai-stream-start', async (event, req) => {
  const { requestId, provider, model, apiKey, ollamaUrl, ollamaModel, systemPrompt, question, imageDataUrl, maxOutputTokens } = req || {};
  const parentCtrl = new AbortController();
  if (requestId) activeStreamControllers.set(requestId, parentCtrl);
  const send = (channel, payload) => {
    if (event.sender && !event.sender.isDestroyed()) {
      event.sender.send(channel, { requestId, ...payload });
    }
  };

  try {
    if (!isLicenseActivated()) {
      throw new Error('Device verification required before using Gaajini AI.');
    }
    if (provider !== 'ollama' && !apiKey) {
      throw new Error('Please set your AI API Key in Settings (⚙️), or switch provider to Local Ollama.');
    }

    let finalText = '';
    const onChunk = (delta, accumulated) => send('ai-stream-chunk', { delta, accumulated });

    if (provider === 'gemini' || (provider && provider.startsWith('gemini-'))) {
      finalText = await fetchGeminiWithFallback({
        requestId,
        model: model || provider,
        apiKey,
        fullPrompt: `${systemPrompt}\n\nQUESTION:\n${question}`,
        imageDataUrl,
        maxOutputTokens,
        onChunk,
        parentSignal: parentCtrl.signal
      });
    } else if (provider === 'openai') {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30000);
      const userContent = imageDataUrl
        ? [
          { type: 'text', text: question },
          { type: 'image_url', image_url: { url: imageDataUrl } }
        ]
        : question;
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: 'gpt-4o',
          stream: true,
          max_tokens: Number(maxOutputTokens) || 580,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userContent }
          ],
          temperature: 0.3
        }),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (!resp.ok) throw new Error(`OpenAI error (${resp.status}): ${await resp.text()}`);
      await readLineBufferedStream(resp.body, (rawLine) => {
        const line = rawLine.trim();
        if (!line.startsWith('data: ') || line === 'data: [DONE]') return;
        try {
          const data = JSON.parse(line.slice(6));
          const delta = data.choices?.[0]?.delta?.content;
          if (delta) {
            finalText += delta;
            onChunk(delta, finalText);
          }
        } catch (e) { }
      });
    } else if (provider === 'claude') {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30000);
      const parsedImg = parseImageDataUrl(imageDataUrl);
      const claudeContent = parsedImg
        ? [
          { type: 'image', source: { type: 'base64', media_type: parsedImg.mimeType, data: parsedImg.base64 } },
          { type: 'text', text: question }
        ]
        : question;
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 2048,
          stream: true,
          system: systemPrompt,
          messages: [{ role: 'user', content: claudeContent }]
        }),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (!resp.ok) throw new Error(`Claude error (${resp.status}): ${await resp.text()}`);
      await readLineBufferedStream(resp.body, (rawLine) => {
        const line = rawLine.trim();
        if (!line.startsWith('data: ')) return;
        try {
          const data = JSON.parse(line.slice(6));
          if (data.type === 'content_block_delta' && data.delta?.text) {
            finalText += data.delta.text;
            onChunk(data.delta.text, finalText);
          }
        } catch (e) { }
      });
    } else if (provider === 'ollama') {
      const base = (ollamaUrl || 'http://localhost:11434').replace(/\/+$/, '');
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 45000);
      const resp = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ollamaModel || 'llama3.2',
          stream: true,
          keep_alive: '30m',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: question }
          ],
          options: { temperature: 0.3 }
        }),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (!resp.ok) throw new Error(`Ollama error (${resp.status}): ${await resp.text()}`);
      await readLineBufferedStream(resp.body, (rawLine) => {
        const line = rawLine.trim();
        if (!line) return;
        try {
          const data = JSON.parse(line);
          const delta = data.message?.content;
          if (delta) {
            finalText += delta;
            onChunk(delta, finalText);
          }
        } catch (e) { }
      });
    } else {
      throw new Error(`Unsupported AI provider: "${provider}"`);
    }

    if (!finalText.trim()) {
      throw new Error('AI returned an empty response. Check your API key or model.');
    }
    send('ai-stream-done', { text: finalText });
  } catch (err) {
    if (parentCtrl.signal.aborted) {
      console.warn(`[AI-Main #${requestId}] Cancelled after renderer timeout.`);
      return;
    }
    console.error(`[AI-Main #${requestId}] Error: ${err.message}`);
    send('ai-stream-error', { message: err.name === 'AbortError' ? 'AI request timed out. Check network or switch to Ollama.' : err.message });
  } finally {
    if (requestId) activeStreamControllers.delete(requestId);
  }
});

app.whenReady().then(() => {
  startProfileSyncServer();
  createStealthOverlay();
  updateBootTimer = setTimeout(() => {
    checkForGitHubUpdates();
  }, 3500);
  updatePollInterval = setInterval(() => {
    checkForGitHubUpdates();
  }, 30 * 60 * 1000);
});

app.on('window-all-closed', () => {
  if (updateBootTimer) clearTimeout(updateBootTimer);
  if (updatePollInterval) clearInterval(updatePollInterval);
  stopLoopbackCapture();
  globalShortcut.unregisterAll();
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  if (updateBootTimer) clearTimeout(updateBootTimer);
  if (updatePollInterval) clearInterval(updatePollInterval);
  if (syncServer) {
    try { syncServer.close(); } catch (e) { }
  }
  stopLoopbackCapture();
  globalShortcut.unregisterAll();
});
