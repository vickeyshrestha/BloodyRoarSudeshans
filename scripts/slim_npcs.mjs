// Slims the 3D characters around the arenas: fewer triangles, same textures, skeleton and animations.
// The scans came in at ~300,000 triangles each, for figures that are 50-400 pixels tall on screen; a few of them side by
// side cost more than the whole arena and no picture setting could win that back.
//   npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer   (any folder)
//   node slim_npcs.mjs <tools folder> <in dir> <out dir> [name ...]
// Run it on the full scans (git show faa4248:assets/npc3d/<file>), not on its own output.
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
import fs from 'fs';
import path from 'path';
const [,, tools, inDir, outDir, ...only] = process.argv;
const need = createRequire(path.resolve(tools, 'x.js')), load = (n) => import(pathToFileURL(need.resolve(n)).href);
const { NodeIO } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await load('@gltf-transform/extensions');
const { simplifyPrimitive, weldPrimitive, prune, dedup } = await load('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = await load('meshoptimizer');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
// thousands of triangles: [desktop _hd, phone _md]
const T = {
  fisherman: [40, 18], cyberpunk: [40, 18], mrsclaus: [40, 18], elfgirl: [40, 18], tourist: [40, 18], lxh: [120, 100], labrador: [30, 15], alpaca: [110, 50],
  mummy: [70, 30], vampire: [70, 30], spacemarine: [60, 28], golem: [80, 35], samurai: [70, 30], kunoichi: [60, 28], dragonkin: [60, 28], bear: [150, 110],
  knight: [100, 45], witch: [90, 40], carno: [50, 24], trex_scan: [170, 75], xmastree: [120, 50]
};
// layered fur, feathers and thin cloth tear when they are thinned hard: a much smaller allowed deviation
const FINE = new Set(['alpaca', 'bear', 'lxh']);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const tris = (p) => (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3;
for (const [name, goal] of Object.entries(T)) {
  if (only.length && !only.includes(name)) continue;
  for (const [i, q] of ['hd', 'md'].entries()) {
    const f = `${name}_${q}.glb`; if (!fs.existsSync(path.join(inDir, f))) continue;
    const doc = await io.read(path.join(inDir, f)); doc.setLogger({ debug() {}, info() {}, warn() {}, error: console.error });
    const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
    prims.forEach((p) => weldPrimitive(p));   // (also turns strips into plain triangles, so the counts are real)
    const before = prims.reduce((a, p) => a + tris(p), 0), ratio = goal[i] * 1000 / before;
    if (ratio < 1) for (const p of prims) { if (tris(p) > 400) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error: FINE.has(name) ? 0.004 : 0.02, lockBorder: false }); }
    const after = prims.reduce((a, p) => a + tris(p), 0);
    await doc.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }));
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    await io.write(path.join(outDir, f), doc);
    const kb = (d) => Math.round(fs.statSync(path.join(d, f)).size / 1024);
    console.log(f.padEnd(20), Math.round(before / 1000) + 'k ->', Math.round(after / 1000) + 'k triangles,', kb(inDir), '->', kb(outDir), 'KB');
  }
}
