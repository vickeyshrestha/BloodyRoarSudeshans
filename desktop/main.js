// Desktop (Windows / macOS) shell: serves the game folder from a private localhost server and opens it
// in a native window. A real http origin (not file://) is needed for ES modules, fetch() of the 3D
// stages and media range requests; a fixed port keeps localStorage (options, name) between launches.
const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const { runLaunchUpdate } = require('./updater');

// The app was called "Bloody Roar Sudeshans" up to 1.0.21: its saves (options, name) live in a folder of
// that name. Keep using it where it exists so the rename never loses them; new installs get the new name.
try {
  const legacy = path.join(app.getPath('appData'), 'Bloody Roar Sudeshans');
  if (fs.existsSync(legacy)) app.setPath('userData', legacy);
} catch { /* default folder */ }

const PREFERRED_PORT = 47321;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.ktx2': 'image/ktx2',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

function gameRoot() {
  return app.isPackaged ? path.join(process.resourcesPath, 'game') : path.resolve(__dirname, '..');
}

function serve(root) {
  return http.createServer((req, res) => {
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(root, rel));
    if (!file.startsWith(root + path.sep) && file !== root) {
      res.writeHead(403).end();
      return;
    }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404).end();
        return;
      }
      const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
      const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
      const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
      if (range) {
        let start = range[1] ? parseInt(range[1], 10) : 0;
        let end = range[2] ? parseInt(range[2], 10) : st.size - 1;
        if (!range[1] && range[2]) { start = Math.max(0, st.size - parseInt(range[2], 10)); end = st.size - 1; }
        if (start >= st.size || end < start) {
          res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end();
          return;
        }
        end = Math.min(end, st.size - 1);
        res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
        if (req.method === 'HEAD') return res.end();
        fs.createReadStream(file, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, { ...headers, 'Content-Length': st.size });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    });
  });
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server.address().port));
  });
}

async function startServer() {
  const root = gameRoot();
  try {
    return await listen(serve(root), PREFERRED_PORT);
  } catch {
    return listen(serve(root), 0); // preferred port busy: any free port
  }
}

let win = null;

async function createWindow() {
  const port = await startServer();
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#07080c',
    title: 'Sudeshans Roar',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    fullscreen: true,          // starts full screen (F11 / Alt+Enter or the in-game button toggle a window)
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false
    }
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11' || (input.key === 'Enter' && input.alt)) {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
  });
  // launch gate: a newer release on GitHub is downloaded and installed first (it relaunches itself)
  if (await runLaunchUpdate(win, gameRoot(), hardQuit)) return;
  win.loadURL(`http://127.0.0.1:${port}/index.html`);
}

// exit for real (the update hand-over must not be vetoed by a closing window)
function hardQuit() {
  for (const w of BrowserWindow.getAllWindows()) { try { w.removeAllListeners(); w.destroy(); } catch { /* gone */ } }
  app.exit(0);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    if (process.platform === 'darwin') {
      Menu.setApplicationMenu(Menu.buildFromTemplate([
        { role: 'appMenu' },
        { role: 'viewMenu' },
        { role: 'windowMenu' }
      ]));
    } else {
      Menu.setApplicationMenu(null);
    }
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on('window-all-closed', () => app.quit());
  ipcMain.on('app-exit', () => {
    if (win && !win.isDestroyed()) win.close();
    app.quit();
  });
  ipcMain.on('app-toggle-fullscreen', () => {
    if (win && !win.isDestroyed()) win.setFullScreen(!win.isFullScreen());
  });
}
