// Deploys the web build to Cloudflare Pages: https://sudeshans-roar.pages.dev
//   node cloudflare/deploy-pages.mjs
// Builds .cfpages/ from the repo root (hard links, so it is instant and takes no space), skipping
// everything listed in .assetsignore (same cuts as .vercelignore), adds the video Range Worker
// (_worker.js, limited to *.mp4 by _routes.json so every other file is a free static request),
// then uploads it with wrangler.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, linkSync, copyFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, '.cfpages');
const pats = readFileSync(join(root, '.assetsignore'), 'utf8').split(/\r?\n/)
  .map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.replace(/^\/|\/$/g, ''));
const skip = (rel) => pats.some((p) => p.includes('/') ? rel === p || rel.startsWith(p + '/') : rel.split('/').includes(p));

rmSync(out, { recursive: true, force: true });
const sizes = {}; let n = 0, big = [];
(function walk(rel) {
  for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (r === '.cfpages' || skip(r)) continue;
    if (e.isDirectory()) { walk(r); continue; }
    const src = join(root, r), dst = join(out, r), size = statSync(src).size;
    if (size > 25 * 1024 * 1024) big.push(r);
    mkdirSync(dirname(dst), { recursive: true });
    try { linkSync(src, dst); } catch { copyFileSync(src, dst); }
    if (r.endsWith('.mp4')) sizes['/' + r] = size;
    n++;
  }
})('');
if (big.length) throw new Error('Over the 25 MiB Cloudflare file limit (make a web copy or add to .assetsignore): ' + big.join(', '));

const worker = readFileSync(join(root, 'cloudflare/worker.js'), 'utf8')
  .replace(/^import SIZES from .*$/m, 'const SIZES = ' + JSON.stringify(sizes) + ';');
writeFileSync(join(out, '_worker.js'), worker);
// without a 404.html Pages answers every missing path with index.html (200): the game expects real 404s
writeFileSync(join(out, '404.html'), '<!DOCTYPE html><title>Not found</title><p>Not found. <a href="/">Play Sudeshans Roar</a></p>');
writeFileSync(join(out, '_routes.json'), JSON.stringify({ version: 1, include: ['/*.mp4', '/', '/index.html'], exclude: [] }));
console.log(`.cfpages: ${n} files, ${Object.keys(sizes).length} videos`);

// --build-only: just build .cfpages/ (e.g. to test with `wrangler pages dev .cfpages`)
if (!process.argv.includes('--build-only')) execSync('npx wrangler pages deploy . --project-name sudeshans-roar --branch main --commit-dirty=true', { cwd: out, stdio: 'inherit' });
