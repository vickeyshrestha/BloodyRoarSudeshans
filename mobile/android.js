// Android app glue. Only the APK loads this file: mobile/sync-www.mjs copies it into mobile/www and adds
// its <script> tag to the APK's copy of index.html. The game files the website and the desktop app use
// never reference it.
//  - EXIT GAME (main menu, pause menu) closes the app, like on desktop (engine.js calls DesktopBridge.exitApp)
//  - the app is always fullscreen and landscape (MainActivity): the FULLSCREEN toggles are hidden
//  - the Android back button / gesture acts as Escape (pause, close menus) instead of leaving the app
//  - on launch, asks GitHub for the newest release; when it is newer, offers to download the new APK
(function () {
  const Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;
  const AppPlugin = Cap.Plugins && Cap.Plugins.App;
  const REPO = 'vickeyshrestha/BloodyRoarSudeshans';

  window.DesktopBridge = {
    isDesktop: false,
    isAndroid: true,
    exitApp() { if (AppPlugin) AppPlugin.exitApp(); else window.close(); },
    toggleFullscreen() {}
  };

  const css = document.createElement('style');
  css.textContent = [
    'body.android-app .desktop-only { display: inline-block !important; }',
    'body.android-app .mm-btn.desktop-only { display: flex !important; }',
    'body.android-app #btn-fullscreen, body.android-app #btn-opt-fullscreen,',
    'body.android-app label[for="btn-opt-fullscreen"] { display: none !important; }',
    '#android-update { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 99999;',
    '  display: flex; gap: 10px; align-items: center; padding: 8px 12px; border-radius: 10px;',
    '  background: rgba(10,10,14,0.94); border: 1px solid #c8a24a; color: #f4e6c0;',
    '  font: 600 13px/1.2 system-ui, sans-serif; box-shadow: 0 6px 20px rgba(0,0,0,0.6); }',
    '#android-update button { font: 700 12px system-ui, sans-serif; border-radius: 7px; padding: 7px 11px;',
    '  border: 1px solid #c8a24a; background: #c8a24a; color: #1a1205; }',
    '#android-update button.later { background: transparent; color: #f4e6c0; }'
  ].join('\n');
  document.head.appendChild(css);

  function onReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }
  onReady(() => document.body.classList.add('android-app'));

  // Back button -> Escape (the game's own keyboard handler does pause / back)
  if (AppPlugin) {
    AppPlugin.addListener('backButton', () => {
      const opts = { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true };
      window.dispatchEvent(new KeyboardEvent('keydown', opts));
      setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', opts)), 60);
    });
  }

  // Update check
  const newer = (a, b) => {
    const p = (v) => String(v).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const x = p(a), y = p(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    }
    return false;
  };
  async function checkUpdate() {
    if (!AppPlugin || !navigator.onLine) return;
    try {
      const info = await AppPlugin.getInfo();
      const ctl = new AbortController();
      setTimeout(() => ctl.abort(), 8000);
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { signal: ctl.signal });
      if (!res.ok) return;
      const rel = await res.json();
      const latest = String(rel.tag_name || '').replace(/^v/i, '');
      if (!latest || !newer(latest, info.version)) return;
      const apk = (rel.assets || []).find((a) => /-Android\.apk$/i.test(a.name));
      if (!apk) return;   // this release's APK is still building
      showUpdate(latest, apk.browser_download_url);
    } catch (e) { /* offline / rate limited: play on */ }
  }
  function showUpdate(version, url) {
    if (document.getElementById('android-update')) return;
    const box = document.createElement('div');
    box.id = 'android-update';
    box.innerHTML = `<span>Version ${version} is available</span>` +
      '<button type="button" class="get">UPDATE</button><button type="button" class="later">LATER</button>';
    // a link outside the app opens in the phone's browser (Capacitor), which downloads the APK
    box.querySelector('.get').addEventListener('click', () => { box.remove(); window.location.href = url; });
    box.querySelector('.later').addEventListener('click', () => box.remove());
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 25000);
  }
  onReady(() => setTimeout(checkUpdate, 4000));
})();
