const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('DesktopBridge', {
  isDesktop: true,
  exitApp: () => ipcRenderer.send('app-exit'),
  toggleFullscreen: () => ipcRenderer.send('app-toggle-fullscreen')
});
