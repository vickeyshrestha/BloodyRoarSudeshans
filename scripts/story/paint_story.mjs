// Paints a fighter's panels (panels_<fighter>.mjs) into assets/story/<fighter>/<panel>.webp: brush strokes, ink,
// two-colour grading and grain over the game's own art and movie stills. Compositions and props: scenes.mjs.
//   BR_ROOT=<repo> BR_SRC=<folder holding src/pNN.png> node paint_story.mjs <fighter> [panel ...]
// (run a copy where puppeteer-core and sharp are installed; needs Chrome)
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import fs from 'fs';
import http from 'http';
const root = process.env.BR_ROOT, srcDir = process.env.BR_SRC, [, , who, ...only] = process.argv;
const { PANELS, ART } = await import(`file://${encodeURI(root)}/scripts/story/panels_${who}.mjs`);
const code = ['scenes', `panels_${who}`].map((f) => fs.readFileSync(`${root}/scripts/story/${f}.mjs`, 'utf8').replace(/^import .*$/gm, '').replace(/export const/g, 'var').replace(/^const /gm, 'var ')).join('\n');
const out = `${root}/assets/story/${who}`; fs.mkdirSync(out, { recursive: true });
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.slice(1)); if (!u) return r.setHeader('content-type', 'text/html'), r.end('<body>'); const f = u.startsWith('src/') ? `${srcDir}/${u}` : `${root}/${u}`; if (fs.existsSync(f)) return r.end(fs.readFileSync(f)); r.statusCode = 404; r.end(); }).listen(0);
await new Promise((r) => srv.on('listening', r));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const names = Object.keys(PANELS).filter((n) => !only.length || only.includes(n));
const work = async () => {
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  await p.addScriptTag({ content: fs.readFileSync(`${root}/scripts/story/paint_page.js`, 'utf8') });
  await p.addScriptTag({ content: code });
  for (let n; (n = names.shift()); ) try {
    const seed = [...n].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 99991;
    const url = await p.evaluate((n, seed) => { const [W, H, g, d] = PANELS[n]; return paintPanel(W, H, g, d, seed); }, n, seed);
    const r = await sharp(Buffer.from(url.split(',')[1], 'base64')).webp({ quality: n === 'unlock' ? 88 : 84, effort: 6 }).toFile(`${out}/${n}.webp`);
    console.log(n, Math.round(r.size / 1024) + ' KB');
  } catch (e) { console.log('FAILED', n, e.message.slice(0, 300)); }
};
await Promise.all([work(), work(), work(), work()]);
for (const [n, [f, w]] of Object.entries(ART || {})) if (!only.length || only.includes(n)) {
  await sharp(`${srcDir}/src/${f}`).resize({ width: w, kernel: 'lanczos3' }).sharpen({ sigma: 1.4 }).modulate({ saturation: 1.12 }).linear(1.08, -6).webp({ quality: 86, effort: 6 }).toFile(`${out}/${n}.webp`);
}
await b.close(); srv.close();
