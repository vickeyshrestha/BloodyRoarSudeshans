// Launch-time auto update for the desktop app (Windows installer / portable exe, macOS dmg).
//
// Before the game opens, the window shows a splash, asks GitHub which release is the newest and, when it
// is newer than this copy, downloads it, installs it and relaunches the new version. Offline, slow
// (timeouts), a release whose files are still being built (404), or any other error: the installed
// version simply launches. Releases come from .github/workflows/desktop.yml (push a v* tag).
//
// The newest version is read from the github.com "releases/latest" redirect, not the REST API, so the
// 60-requests-an-hour limit for anonymous API calls never blocks updates. Asset names follow the
// artifactName patterns in package.json.
const { app } = require('electron');
const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const REPO = 'vickeyshrestha/BloodyRoarSudeshans';
const UA = { 'User-Agent': 'BloodyRoarSudeshans-Updater' };
const PORTABLE = process.env.PORTABLE_EXECUTABLE_FILE || '';   // set by electron-builder's portable exe

function assetName(v) {
  if (process.platform === 'darwin') return `BloodyRoarSudeshans-${v}-macOS.dmg`;
  if (process.platform === 'win32') return `BloodyRoarSudeshans-${v}-Windows-${PORTABLE ? 'Portable' : 'Setup'}.exe`;
  return null;
}

function newer(a, b) {
  const p = (v) => String(v).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  }
  return false;
}

// GET without following redirects: resolves { status, location }
function head(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: 'HEAD', headers: UA }, (res) => {
      res.resume();
      resolve({ status: res.statusCode, location: res.headers.location || '' });
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error('timeout')));
    req.end();
  });
}

// newest release version ('1.0.8'), or null
async function latestVersion(timeoutMs) {
  const r = await head(`https://github.com/${REPO}/releases/latest`, timeoutMs);
  const m = /\/releases\/tag\/v?([0-9][0-9A-Za-z.\-]*)$/.exec(r.location);
  return m ? m[1] : null;
}

// follows redirects (GitHub -> its download CDN); onProgress(0..100); rejects { status: 404 } when missing
function download(url, dest, onProgress, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: UA }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        download(new URL(res.headers.location, url).toString(), dest, onProgress, timeoutMs).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(Object.assign(new Error('HTTP ' + res.statusCode), { status: res.statusCode }));
        return;
      }
      const total = parseInt(res.headers['content-length'] || '0', 10);
      let got = 0, last = -1;
      const tmp = dest + '.part';
      const out = fs.createWriteStream(tmp);
      res.on('data', (c) => {
        got += c.length;
        const pct = total ? Math.floor((got / total) * 100) : 0;
        if (pct !== last) { last = pct; onProgress(pct); }
      });
      res.pipe(out);
      out.on('finish', () => out.close(() => {
        if (total && got !== total) { fs.rmSync(tmp, { force: true }); reject(new Error('incomplete download')); return; }
        fs.renameSync(tmp, dest);
        resolve(dest);
      }));
      const fail = (e) => { fs.rmSync(tmp, { force: true }); reject(e); };
      out.on('error', fail);
      res.on('error', fail);
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error('download timed out')));
  });
}

// old installers / disk images left in the temp folder by earlier updates
function cleanTemp() {
  try {
    for (const f of fs.readdirSync(os.tmpdir())) {
      if (/^BloodyRoarSudeshans-.*-(Windows-Setup\.exe|macOS\.dmg)(\.part)?$/.test(f)) fs.rmSync(path.join(os.tmpdir(), f), { force: true });
    }
  } catch { /* not important */ }
}

function splashHtml(gameRoot) {
  let art = '';
  try { art = 'data:image/webp;base64,' + fs.readFileSync(path.join(gameRoot, 'assets', 'title_art.webp')).toString('base64'); } catch { /* plain background */ }
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
html,body{margin:0;height:100%;background:#07080c;color:#f3e7c9;font-family:Georgia,'Times New Roman',serif;overflow:hidden}
.bg{position:fixed;inset:0;background:#07080c ${art ? `url('${art}') center/cover no-repeat` : ''};filter:brightness(.55)}
.w{position:relative;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:9vh;box-sizing:border-box}
.p{background:rgba(8,6,6,.78);border:2px solid #b8892e;border-radius:6px;padding:16px 26px;display:flex;flex-direction:column;align-items:center;gap:12px;box-shadow:0 0 30px rgba(184,30,30,.35)}
#s{font-size:17px;font-weight:bold;letter-spacing:2px;text-shadow:0 2px 4px #000}
.b{width:440px;max-width:78vw;height:14px;border:2px solid #b8892e;border-radius:4px;overflow:hidden;background:#1a1010}
#f{width:0;height:100%;background:linear-gradient(90deg,#7a0f12,#d4301f,#f2b33d);transition:width .15s}
</style></head><body><div class="bg"></div><div class="w"><div class="p"><div id="s">CHECKING FOR UPDATES...</div><div class="b"><div id="f"></div></div></div></div>
<script>window.__set=function(t,p){document.getElementById('s').textContent=t;if(p!=null)document.getElementById('f').style.width=p+'%';};</script>
</body></html>`;
}

// Windows: the old copy has to exit before the silent installer can replace it, which would leave a few
// seconds with nothing on screen. This stand-alone splash (PowerShell, not part of the app, so the
// installer never closes it) shows the title art until the new version's window is up (or 90 s pass).
function windowsInstallSplash(gameRoot, version) {
  try {
    const img = path.join(os.tmpdir(), 'brs-update-splash.png');
    const src = path.join(gameRoot, 'assets', 'title_art.webp');
    // WinForms can't read WebP: hand it a PNG rendered from the art by Electron
    const { nativeImage } = require('electron');
    const ni = nativeImage.createFromPath(src);
    if (!ni.isEmpty()) fs.writeFileSync(img, ni.toPNG());
    const exe = path.basename(process.execPath, '.exe').replace(/'/g, "''");
    const ps1 = path.join(os.tmpdir(), 'brs-update-splash.ps1');
    fs.writeFileSync(ps1, [
      'Add-Type -AssemblyName System.Windows.Forms',
      'Add-Type -AssemblyName System.Drawing',
      '$f = New-Object System.Windows.Forms.Form',
      "$f.FormBorderStyle = 'None'; $f.WindowState = 'Maximized'; $f.TopMost = $true",
      '$f.BackColor = [System.Drawing.Color]::FromArgb(7, 8, 12)',
      `if (Test-Path '${img.replace(/'/g, "''")}') { $pb = New-Object System.Windows.Forms.PictureBox; $pb.Dock = 'Fill'; $pb.SizeMode = 'Zoom'; $pb.Image = [System.Drawing.Image]::FromFile('${img.replace(/'/g, "''")}'); $f.Controls.Add($pb) }`,
      '$l = New-Object System.Windows.Forms.Label',
      "$l.Dock = 'Bottom'; $l.Height = 70; $l.TextAlign = 'MiddleCenter'",
      "$l.Font = New-Object System.Drawing.Font('Georgia', 18, [System.Drawing.FontStyle]::Bold)",
      '$l.ForeColor = [System.Drawing.Color]::FromArgb(242, 179, 61); $l.BackColor = [System.Drawing.Color]::FromArgb(7, 8, 12)',
      `$base = 'INSTALLING v${String(version).replace(/'/g, '')} - THE GAME WILL START IN A MOMENT'`,
      '$l.Text = $base; $f.Controls.Add($l)',
      '$start = Get-Date; $n = 0',
      '$t = New-Object System.Windows.Forms.Timer; $t.Interval = 400',
      '$t.Add_Tick({',
      "  $script:n = ($script:n + 1) % 4; $l.Text = $base + ('.' * $script:n)",
      `  $up = $false; try { $up = [bool](Get-Process -Name '${exe}' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 -and $_.StartTime -gt $start }) } catch {}`,
      '  if ($up -or ((Get-Date) - $start).TotalSeconds -gt 90) { $t.Stop(); $f.Close() }',
      '})',
      '$t.Start(); [System.Windows.Forms.Application]::Run($f)'
    ].join('\r\n'), 'utf8');
    spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ps1], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } catch { /* cosmetic only */ }
}

// hand over to the downloaded version; the caller quits this copy right after
function install(file, version, gameRoot) {
  if (process.platform === 'win32' && PORTABLE) {
    // a running portable exe can't overwrite itself: start the new one (saved next to it)
    spawn(file, [], { detached: true, stdio: 'ignore' }).unref();
    return 600;
  }
  if (process.platform === 'win32') {
    // NSIS: --updated = update in place (same install folder), /S = silent, --force-run = start the game after
    const args = ['--updated', '/S', '--force-run'];
    windowsInstallSplash(gameRoot, version);
    const elevated = () => {
      // installed for all users (Program Files): ShellExecute asks for admin rights
      const ps = `Start-Process -FilePath '${file.replace(/'/g, "''")}' -ArgumentList '${args.join("','")}' -Verb RunAs`;
      try { spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch { /* old version keeps working */ }
    };
    try {
      const c = spawn(file, args, { detached: true, stdio: 'ignore', windowsHide: true });
      c.on('error', elevated);
      c.unref();
    } catch { elevated(); }
    return 600;
  }
  if (process.platform === 'darwin') {
    // swap the .app bundle for the one in the new disk image, then open it
    let appPath = path.resolve(process.execPath, '..', '..', '..');
    const i = process.execPath.indexOf('.app/');
    if (!appPath.endsWith('.app') && i !== -1) appPath = process.execPath.slice(0, i + 4);
    const work = `/tmp/brs-update-${Date.now()}`;
    const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
    const script = [
      'exec >/tmp/brs-update.log 2>&1',
      `PID=${process.pid}`,
      `mkdir -p ${q(work)}`,
      `hdiutil attach -nobrowse -noverify -noautoopen -mountpoint ${q(work + '/x')} ${q(file)}`,
      `SRC=$(find ${q(work + '/x')} -maxdepth 2 -name '*.app' -print -quit)`,
      `if [ -n "$SRC" ] && rm -rf ${q(appPath)} && ditto "$SRC" ${q(appPath)}; then`,
      `  xattr -dr com.apple.quarantine ${q(appPath)} 2>/dev/null || true`,
      '  OK=1',
      'else',
      '  OK=0',
      'fi',
      `hdiutil detach ${q(work + '/x')} -quiet || true`,
      `rm -rf ${q(work)}`,
      'kill $PID 2>/dev/null || true',
      'for i in $(seq 1 50); do kill -0 $PID 2>/dev/null || break; sleep 0.1; done',
      'kill -9 $PID 2>/dev/null || true',
      'if [ "$OK" = 1 ]; then',
      `  rm -f ${q(file)}`,
      `  open ${q(appPath)}`,
      'else',
      // no write access to the app folder: open the disk image for a manual install
      `  open ${q(file)}`,
      'fi'
    ].join('\n');
    spawn('/bin/sh', ['-c', script], { detached: true, stdio: 'ignore' }).unref();
    return 120000;   // safety net: the script closes this copy once the new one is in place
  }
  return 0;
}

// The launch gate. `win` shows the splash; resolves true when an update is being installed (the caller
// must not load the game: this copy is about to quit), false to launch the game as usual.
async function runLaunchUpdate(win, gameRoot, quit) {
  if (!app.isPackaged || !assetName('0')) return false;
  cleanTemp();
  const set = (text, pct) => {
    if (!win || win.isDestroyed()) return;
    win.webContents.executeJavaScript(`window.__set && window.__set(${JSON.stringify(text)}, ${pct == null ? 'null' : Number(pct)})`).catch(() => {});
  };
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(splashHtml(gameRoot)));
    win.show();
    const v = await latestVersion(6000);
    if (!v || !newer(v, app.getVersion())) { set('UP TO DATE - LAUNCHING...', 100); return false; }
    const name = assetName(v);
    const dir = PORTABLE ? (process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(PORTABLE)) : os.tmpdir();
    let dest = path.join(dir, name);
    set(`NEW VERSION v${v} FOUND - DOWNLOADING...`, 0);
    if (!(PORTABLE && fs.existsSync(dest))) {   // portable: a copy of the new exe may already be there
      const url = `https://github.com/${REPO}/releases/download/v${v}/${name}`;
      try {
        await download(url, dest, (p) => set(`DOWNLOADING v${v} - ${p}%`, p));
      } catch (e) {
        if (e && e.status === 404) { set('LAUNCHING...', 100); return false; }   // release still being built
        if (!PORTABLE) throw e;
        dest = path.join(os.tmpdir(), name);   // portable folder not writable: use the temp folder
        await download(url, dest, (p) => set(`DOWNLOADING v${v} - ${p}%`, p));
      }
    }
    set(`INSTALLING v${v} - THE GAME WILL RESTART`, 100);
    const wait = install(dest, v, gameRoot);
    if (!wait) return false;
    setTimeout(quit, wait);
    return true;
  } catch {
    set('OFFLINE - LAUNCHING INSTALLED VERSION...', 100);
    return false;
  }
}

module.exports = { runLaunchUpdate };
