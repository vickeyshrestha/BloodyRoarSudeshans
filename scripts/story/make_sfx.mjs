// The story sounds made from nothing (no samples): the school bell, the paper rip, the seal crack, the unlock boom,
// the bone-heavy page slam.   node make_sfx.mjs <out dir>   (macOS afconvert)
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const out = process.argv[2], SR = 32000, TAU = Math.PI * 2, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sfx-'));
let seed = 11; const nz = () => ((seed = (seed * 48271) % 2147483647) / 2147483647) * 2 - 1;
function make(name, len, f, peak = 0.85) {
  const n = Math.round(len * SR), x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = f(i / SR);
  for (const [d, g] of [[0.061, 0.25], [0.127, 0.2], [0.233, 0.15], [0.407, 0.1]]) { const k = Math.round(d * SR); for (let i = n - 1; i >= k; i--) x[i] += x[i - k] * g; }
  let m = 0; for (const v of x) m = Math.max(m, Math.abs(v));
  const b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(x[i] / m * peak * Math.min(1, (n - i) / 800) * 32767 | 0, 44 + i * 2);
  const w = path.join(tmp, name + '.wav'); fs.writeFileSync(w, b);
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '64000', w, path.join(out, name + '.m4a')]);
}
make('bell', 5.5, (t) => { let v = 0; for (const at of [0, 0.9, 1.8]) { const s = t - at; if (s < 0) continue; for (const [h, g, d] of [[1, 1, 1.1], [2.01, 0.7, 1.6], [2.76, 0.6, 2.2], [5.4, 0.35, 4], [8.9, 0.2, 8]]) v += Math.sin(TAU * 523 * h * s) * g * Math.exp(-s * d); } return v; }, 0.7);
{ let s = 0; make('rip', 1.1, (t) => { const v = nz(); s += (v - s) * 0.35; const e = t < 0.62 ? 0.35 + 0.65 * Math.abs(Math.sin(t * 61) * Math.sin(t * 23)) : Math.exp(-(t - 0.62) * 16); return (v - s) * e * Math.min(1, t * 40); }); }
{ let s = 0; make('crack', 0.7, (t) => { let v = 0; for (const at of [0, 0.05, 0.11, 0.2]) if (t >= at) v += nz() * Math.exp(-(t - at) * 90); s += (v - s) * 0.6; return s + Math.sin(TAU * 95 * t) * Math.exp(-t * 22) * 0.6; }); }
{ let s = 0; make('boom', 4, (t) => { s += (nz() - s) * 0.03; return Math.sin(TAU * (34 * t + 26 * (1 - Math.exp(-t * 9)) / 9 * 2)) * Math.exp(-t * 1.5) + s * 3 * Math.exp(-t * 2.4) + nz() * 0.25 * Math.exp(-t * 26); }, 0.95); }
fs.rmSync(tmp, { recursive: true });
