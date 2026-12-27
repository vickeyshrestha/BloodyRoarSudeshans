// Reads the lines of story-data.js aloud with Kokoro-82M (open voice model, Apache 2.0, runs on this computer)
// into assets/story/<fighter>/<part>_<nn>.m4a.
//   node speak_story.mjs <fighter> [part]   (run a copy where kokoro-js is installed, BR_ROOT = the repo; macOS afconvert)
import { KokoroTTS } from 'kokoro-js';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const root = process.env.BR_ROOT, [, , who, only] = process.argv;
await import(`file://${encodeURI(root)}/story-data.js`);
const story = globalThis.BR_STORIES.STORIES[who];
// [voice, speed, deep]: deep = how far the voice is lowered, as if the tape ran slower
const CAST = {
  sumit: ['am_puck', 0.93, 0.94], vickey: ['am_michael', 0.86, 0.9], kedraj: ['bm_george', 0.74, 0.8], munna: ['am_fenrir', 0.9, 0.9],
  nirbhaya: ['am_onyx', 0.88, 0.92], dinesh: ['bm_fable', 0.84, 0.86], adheesh: ['am_onyx', 0.8, 0.82], krishna: ['bm_lewis', 0.94, 0.95],
  sunil: ['bm_daniel', 0.84, 0.9], beemal: ['am_echo', 0.82, 0.9], suwas: ['am_liam', 0.95, 0.96], sunmaya: ['af_heart', 0.88, 0.94],
  ibu: ['am_eric', 0.88, 0.84], sarin: ['am_adam', 0.86, 0.88], anita: ['af_nova', 0.92, 0.95], ayasha: ['af_bella', 0.9, 0.96]
};
CAST.laxman = CAST.kedraj;
// names and words the voice would mispronounce
const SAY = { Sumit: 'Soomit', Vickey: 'Vicky', Kedraj: 'Kade-raj', Kathmandu: 'Kat-man-doo', samosa: 'sa-mosa', Munna: 'Moonna', Nirbhaya: 'Neer-bye-ah', Dinesh: 'Dee-naysh', Adheesh: 'Ah-deesh', Sunil: 'Soo-neel', Billaa: 'Billah', Beemal: 'Bee-mull', Saadhu: 'Sah-doo', Suwas: 'Soo-wahs', Sunmaya: 'Soon-mya', Ibu: 'Ee-boo', Sarin: 'Sah-rin', Ayasha: 'Eye-ah-sha', Schwerin: 'Shvay-reen', Chitwan: 'Chit-wahn', momos: 'moh-mohs' };
const say = (t) => t.replace(/[\u201C\u201D]/g, '').replace(new RegExp(`\\b(${Object.keys(SAY).join('|')})`, 'g'), (w) => SAY[w]);
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
const out = `${root}/assets/story/${who}`; fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'speak-'));
function wav(file, x, rate) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-1, Math.min(1, x[i])) * 32767 | 0, 44 + i * 2);
  fs.writeFileSync(file, b);
}
async function speak(text, cast, name) {
  const [voice, speed, deep] = cast, r = await tts.generate(text, { voice, speed }), sr = r.sampling_rate;
  let x = Float32Array.from(r.audio), a = 0, b = x.length - 1;
  while (a < b && Math.abs(x[a]) < 0.012) a++;
  while (b > a && Math.abs(x[b]) < 0.008) b--;
  x = x.slice(Math.max(0, a - 600), b + 1800);
  // close to the microphone: more chest, a small dark room around it
  const y = new Float32Array(x.length + Math.round(sr * 0.35)); let low = 0, dc = 0;
  for (let k = 0; k < y.length; k++) {
    const v = x[k] ?? 0; dc += (v - dc) * 0.012; low += (v - dc - low) * 0.045;
    let s = v - dc + low * 0.75;
    for (const [d, g] of [[0.013, 0.12], [0.023, 0.09], [0.037, 0.07], [0.061, 0.05], [0.097, 0.03]]) s += (x[k - Math.round(d * sr)] ?? 0) * g;
    y[k] = s;
  }
  let e = 0, m = 0; for (const v of y) if (Math.abs(v) > 0.02) { e += v * v; m++; }
  const g = 0.17 / Math.sqrt(e / m); for (let k = 0; k < y.length; k++) y[k] = Math.tanh(y[k] * g * 1.15) * 0.92;
  const w = path.join(tmp, name + '.wav'); wav(w, y, Math.round(sr * deep));
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac@24000', '-b', '40000', w, path.join(out, name + '.m4a')]);
  console.log(name, (y.length / sr / deep).toFixed(1) + ' s');
}
for (const part of ['opening', 'door', 'attendance', 'ending']) {
  if (only && only !== part) continue;
  let n = 0;
  for (const pg of story[part].pages) for (const q of pg.panels) for (const l of q.lines) {
    const name = `${part}_${String(++n).padStart(2, '0')}`, cast = CAST[l.who || who];
    if (l.by) for (const k of Object.keys(l.by)) await speak(say(l.by[k]), cast, `${name}_${k}`);
    else await speak(l.say || say(l.text), cast, name);
  }
}
fs.rmSync(tmp, { recursive: true });
