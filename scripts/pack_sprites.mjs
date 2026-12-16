// Sprite bundles for the WEB build (Vercel). Run after adding / changing any file in assets/sprites:
//
//   node scripts/pack_sprites.mjs
//
// Joins the single sprite files (assets/sprites/*.webp, byte-for-byte, nothing re-encoded) into a few
// bundles in assets/sprites/packs/ and writes index.json (file name -> bundle, offset, length). The web
// game fetches index.json plus about 20 bundles instead of ~680 single files; each bundle URL carries a
// hash of its contents, so browsers keep it until that bundle actually changes.
//   core.bin   every fighter's idle pose (human + beast): loaded first, so select-screen portraits show early
//   <id>.bin   everything else of one fighter (vickey.bin, suwas.bin, ...)
//   fx / npc / prop.bin   shared effect, 2D onlooker and prop sprites
// The native downloads (desktop .exe / .dmg, a packaged .apk) don't use the bundles: they read the
// single files from disk (desktop/package.json leaves assets/sprites/packs out of the app).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'assets', 'sprites');
const out = path.join(dir, 'packs');

const files = fs.readdirSync(dir).filter((f) => f.endsWith('.webp')).sort();
const groups = new Map();
for (const f of files) {
  const g = /^[a-z]+_(human|beast)\.webp$/.test(f) ? 'core' : f.slice(0, f.indexOf('_'));
  if (!groups.has(g)) groups.set(g, []);
  groups.get(g).push(f);
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const index = { v: 1, packs: {}, keys: {} };
let total = 0;
for (const [g, list] of groups) {
  const bufs = [];
  let off = 0;
  for (const f of list) {
    const b = fs.readFileSync(path.join(dir, f));
    index.keys[f] = [g, off, b.length];
    bufs.push(b);
    off += b.length;
  }
  const data = Buffer.concat(bufs);
  fs.writeFileSync(path.join(out, g + '.bin'), data);
  index.packs[g] = { h: crypto.createHash('sha1').update(data).digest('hex').slice(0, 10), n: data.length };
  total += data.length;
}
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index));
console.log(`${files.length} sprites -> ${groups.size} bundles, ${(total / 1e6).toFixed(1)} MB`);
