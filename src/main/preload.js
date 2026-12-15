const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gaajini', {
  setStealth: (enabled) => ipcRenderer.invoke('set-stealth', enabled),
  setClickThrough: (enabled) => ipcRenderer.invoke('set-click-through', enabled),
  setFocusable: (enabled) => ipcRenderer.invoke('set-focusable', enabled),
  setOpacity: (opacity) => ipcRenderer.invoke('set-opacity', opacity),
  toggleCameraAnchor: () => ipcRenderer.invoke('toggle-camera-anchor'),
  resizeWindowBounds: (bounds) => ipcRenderer.send('resize-window-bounds', bounds),
  minimizeWindow: () => ipcRenderer.invoke('minimize-window'),
  closeWindow: () => ipcRenderer.invoke('close-window'),
  copyText: (text) => ipcRenderer.invoke('clipboard-write', text),
  
  // Audio loopback (Interviewer voice capture)
  listAudioDevices: () => ipcRenderer.invoke('list-audio-devices'),
  startSystemLoopback: (deviceId) => ipcRenderer.invoke('start-system-loopback', deviceId),
  stopSystemLoopback: () => ipcRenderer.invoke('stop-system-loopback'),
  onLoopbackAudioChunk: (callback) => {
    const handler = (_event, buffer) => callback(buffer);
    ipcRenderer.on('loopback-audio-chunk', handler);
    return () => ipcRenderer.removeListener('loopback-audio-chunk', handler);
  },

  onStatusUpdate: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('status-update', handler);
    return () => ipcRenderer.removeListener('status-update', handler);
  },
  onScreenCaptured: (callback) => {
    const handler = (_event, dataUrl) => callback(dataUrl);
    ipcRenderer.on('screen-captured', handler);
    return () => ipcRenderer.removeListener('screen-captured', handler);
  },
  onShortcutAction: (callback) => {
    const handler = (_event, action) => callback(action);
    ipcRenderer.on('shortcut-action', handler);
    return () => ipcRenderer.removeListener('shortcut-action', handler);
  },

  // Device Verification & Lifelong License Gate
  getLicenseStatus: () => ipcRenderer.invoke('get-license-status'),
  verifyLicense: () => ipcRenderer.invoke('verify-license'),
  verifyOwnerPasskey: (passkey) => ipcRenderer.invoke('verify-owner-passkey', passkey),

  // Web Portal & Persistent Profile Storage
  openWebPortal: () => ipcRenderer.invoke('open-web-portal'),
  getSavedProfile: () => ipcRenderer.invoke('get-saved-profile'),
  saveProfile: (profile) => ipcRenderer.invoke('save-profile', profile),
  onProfileSynced: (callback) => {
    const handler = (_event, profile) => callback(profile);
    ipcRenderer.on('profile-synced', handler);
    return () => ipcRenderer.removeListener('profile-synced', handler);
  },

  // GitHub Commit Update Checker & 1-Click Self-Updater
  checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
  getUpdateStatus: () => ipcRenderer.invoke('get-update-status'),
  installUpdate: () => ipcRenderer.invoke('install-github-update'),
  openUpdateUrl: (url) => ipcRenderer.invoke('open-update-url', url),
  onUpdateStatus: (callback) => {
    const handler = (_event, status) => callback(status);
    ipcRenderer.on('update-status', handler);
    return () => ipcRenderer.removeListener('update-status', handler);
  },
  onUpdateInstallProgress: (callback) => {
    const handler = (_event, progress) => callback(progress);
    ipcRenderer.on('update-install-progress', handler);
    return () => ipcRenderer.removeListener('update-install-progress', handler);
  },

  // Main-process AI Streaming (reliable Node HTTP/TLS + automatic fallbacks)
  startAIStream: (payload) => ipcRenderer.send('ai-stream-start', payload),
  cancelAIStream: (requestId) => ipcRenderer.send('ai-stream-cancel', requestId),
  onAIStreamChunk: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('ai-stream-chunk', handler);
    return () => ipcRenderer.removeListener('ai-stream-chunk', handler);
  },
  onAIStreamDone: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('ai-stream-done', handler);
    return () => ipcRenderer.removeListener('ai-stream-done', handler);
  },
  onAIStreamError: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('ai-stream-error', handler);
    return () => ipcRenderer.removeListener('ai-stream-error', handler);
  }
});
