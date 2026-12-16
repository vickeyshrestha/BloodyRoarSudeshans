// Run by wrangler before every deploy (build.command): records the byte size of every video so the
// Worker can answer Range requests (static-asset responses carry no Content-Length).
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const sizes = {};
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.mp4')) sizes['/' + relative(root, p).split('\\').join('/')] = statSync(p).size;
  }
})(join(root, 'assets'));
writeFileSync(new URL('./sizes.json', import.meta.url), JSON.stringify(sizes, null, 1));
console.log('video sizes:', Object.keys(sizes).length);
