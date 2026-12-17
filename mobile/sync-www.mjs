// Copies the game into mobile/www for the Android app (read-only on the game: nothing outside mobile/ is
// written). Same file set as the desktop package (desktop/package.json extraResources), minus what a
// phone never loads:
//  - *_hd.glb models that have an *_md.glb sibling (phones always pick the _md tier: IS_MOBILE)
//  - web-only copies (sprite bundles, aria_web.glb, *_web.mp4): the app is BR_NATIVE, like the desktop app
//  - sprite source scans (raw_jpg)
import { cpSync, rmSync, mkdirSync, readdirSync, existsSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname, basename, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const out = join(here, 'www');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const rootFiles = readdirSync(root).filter((f) => f === 'index.html' || f === 'style.css' || (f.endsWith('.js') && statSync(join(root, f)).isFile()));
for (const f of rootFiles) cpSync(join(root, f), join(out, f));

const skip = (src) => {
  const rel = relative(root, src).split(sep).join('/');
  if (rel.startsWith('assets/sprites/raw_jpg') || rel.startsWith('assets/sprites/packs')) return true;
  if (rel === 'assets/npc3d/aria_web.glb') return true;
  if (/^assets\/[^/]*_web\.mp4$/.test(rel)) return true;
  if (rel.endsWith('_hd.glb') && existsSync(src.replace(/_hd\.glb$/, '_md.glb'))) return true;
  return false;
};
let bytes = 0, files = 0;
for (const dir of ['lib', 'assets']) {
  cpSync(join(root, dir), join(out, dir), {
    recursive: true,
    filter: (src) => {
      if (skip(src)) return false;
      const st = statSync(src);
      if (st.isFile()) { bytes += st.size; files++; }
      return true;
    }
  });
}
// The Android glue (mobile/android.js) goes into the APK's copy only, first thing in <head>
cpSync(join(here, 'android.js'), join(out, 'android.js'));
const idx = join(out, 'index.html');
const html = readFileSync(idx, 'utf8');
if (!html.includes('<head>')) throw new Error('index.html: no <head>');
writeFileSync(idx, html.replace('<head>', '<head>\n  <script src="android.js"></script>'));

console.log(`www: ${rootFiles.length} root files + ${files} assets, ${(bytes / 1048576).toFixed(0)} MB`);
