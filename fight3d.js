// 3D FIGHT (BETA): fully 3D one-on-one fights in the 3D arenas.
// Stylized fighters built in code (rigid parts on a bone hierarchy) with photo faces, keyframed
// poses, juggles, throws, sidesteps and Beast transformations; vs-CPU with a spacing / punishing AI.
import * as THREE from 'three';

const STEP = 1 / 60;
const RING_R = 8.5;
const GRAV = 15;

// ---------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------
const CHARS = {
  vickey: {
    id: 'vickey', name: 'VICKEY', full: 'Vickey Shrestha', photo: 'assets/Vickey.jpg', face: [152, 62, 150, 176],
    skin: '#b98a66', hair: '#17141a', top: '#6d7079', topDark: '#3c3e45', pants: '#20232e', shoes: '#d9d9d9',
    sleeves: 'long', hood: true, hairStyle: 'short', speed: 1.06, power: 0.96, height: 1.0,
    beast: { kind: 'cat', name: 'CAT', fur: '#3d332c', furDark: '#1f1915', furLight: '#7a5434', eye: '#ffd84a', claw: '#f2eee4' }
  },
  beemal: {
    id: 'beemal', name: 'BEEMAL', full: 'Beemal K.C.', photo: 'assets/Beemal.jpg', face: [44, 84, 118, 150],
    skin: '#b07b58', hair: '#141318', top: '#3d7fc6', topDark: '#24508a', pants: '#1a263b', shoes: '#2a2a2a',
    sleeves: 'short', hood: false, hairStyle: 'spiky', speed: 0.96, power: 1.07, height: 1.02,
    beast: { kind: 'monk', name: 'SAADHU THE MONK', robe: '#d9691a', robeDark: '#8a3c0b', aura: '#ffb347', beads: '#5b2a10', eye: '#fff2b0' }
  }
};

// ---------------------------------------------------------------------------
// Moves (frames @60Hz). reach = metres from the body centre.
// ---------------------------------------------------------------------------
const MOVES = {
  jab:       { anim: 'jab', s: 5, a: 3, r: 9, dmg: 5, reach: 1.0, lunge: 1.6, h: 'high', stun: 14, push: 0.9, chains: { P: 'straight', K: 'roundhouse' } },
  straight:  { anim: 'straight', s: 6, a: 3, r: 12, dmg: 7, reach: 1.05, lunge: 1.8, h: 'high', stun: 16, push: 1.1, chains: { P: 'uppercut', K: 'roundhouse' } },
  uppercut:  { anim: 'uppercut', s: 9, a: 4, r: 20, dmg: 10, reach: 0.9, h: 'mid', stun: 22, push: 0.6, launch: 6.2 },
  elbow:     { anim: 'elbow', s: 11, a: 4, r: 16, dmg: 12, reach: 1.05, h: 'mid', stun: 20, push: 2.4, lunge: 2.6, chains: { P: 'uppercut' } },
  midkick:   { anim: 'midkick', s: 9, a: 4, r: 15, dmg: 10, reach: 1.3, lunge: 1.4, h: 'mid', stun: 18, push: 1.6, chains: { K: 'roundhouse' } },
  roundhouse:{ anim: 'roundhouse', s: 11, a: 5, r: 22, dmg: 14, reach: 1.3, lunge: 1.2, h: 'high', stun: 24, push: 3.2, knock: true },
  lowpunch:  { anim: 'lowpunch', s: 5, a: 3, r: 10, dmg: 4, reach: 0.9, h: 'low', stun: 12, push: 0.6, crouch: true },
  sweep:     { anim: 'sweep', s: 10, a: 4, r: 22, dmg: 10, reach: 1.25, h: 'low', stun: 20, push: 1.0, crouch: true, knock: true },
  airkick:   { anim: 'airkick', s: 5, a: 8, r: 6, dmg: 11, reach: 1.15, h: 'mid', stun: 20, push: 2.2, air: true },
  airpunch:  { anim: 'airpunch', s: 4, a: 6, r: 6, dmg: 8, reach: 1.0, h: 'mid', stun: 16, push: 1.4, air: true },
  throw:     { anim: 'throw', s: 6, a: 2, r: 26, dmg: 16, reach: 0.85, h: 'throw', stun: 0, push: 0 },
  // Beast specials
  clawrush:  { anim: 'clawrush', s: 8, a: 10, r: 18, dmg: 7, hits: 2, reach: 1.15, h: 'mid', stun: 18, push: 1.0, lunge: 6.5, beast: true, knock: true },
  palmblast: { anim: 'palmblast', s: 14, a: 6, r: 20, dmg: 17, reach: 1.9, h: 'mid', stun: 26, push: 4.2, beast: true, knock: true, aura: true }
};

// ---------------------------------------------------------------------------
// Poses: Euler [x, y, z] per bone; y = hip height offset, lean = whole-body pitch
// ---------------------------------------------------------------------------
const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'shR', 'elR', 'hipL', 'knL', 'ftL', 'hipR', 'knR', 'ftR'];
const P = (o) => o;
const STANCE = P({
  y: -0.07, hips: [0, 0.45, 0], spine: [0.06, -0.15, 0], chest: [0.05, -0.2, 0], neck: [0, 0.15, 0], head: [-0.05, 0.12, 0],
  shL: [-1.05, 0, -0.25], elL: [-1.95, 0, 0], shR: [-0.75, 0, 0.35], elR: [-2.15, 0, 0],
  hipL: [-0.55, 0, -0.08], knL: [0.75, 0, 0], ftL: [-0.2, 0, 0], hipR: [0.15, 0, 0.12], knR: [0.55, 0, 0], ftR: [-0.25, 0, 0]
});
const POSES = {
  stance: STANCE,
  crouch: { ...STANCE, y: -0.38, spine: [0.35, -0.15, 0], hipL: [-1.35, 0, -0.1], knL: [2.0, 0, 0], ftL: [-0.6, 0, 0], hipR: [-0.55, 0, 0.15], knR: [2.05, 0, 0], ftR: [-0.75, 0, 0] },
  walkA: { ...STANCE, hipL: [-0.8, 0, -0.08], knL: [0.5, 0, 0], hipR: [0.35, 0, 0.12], knR: [0.9, 0, 0] },
  walkB: { ...STANCE, hipL: [-0.3, 0, -0.08], knL: [1.0, 0, 0], hipR: [-0.1, 0, 0.12], knR: [0.35, 0, 0] },
  sideA: { ...STANCE, hips: [0, 0.2, 0.08], hipL: [-0.4, 0, -0.45], hipR: [0.05, 0, 0.3] },
  jump: { ...STANCE, y: 0.05, hipL: [-1.3, 0, -0.1], knL: [1.9, 0, 0], hipR: [-0.6, 0, 0.1], knR: [1.6, 0, 0], ftR: [0.2, 0, 0] },
  block: { ...STANCE, y: -0.09, spine: [0.15, -0.05, 0], shL: [-1.35, 0, -0.1], elL: [-2.45, 0, 0], shR: [-1.25, 0, 0.1], elR: [-2.5, 0, 0], head: [0.15, 0, 0] },
  cblock: { ...STANCE, y: -0.38, spine: [0.4, -0.05, 0], shL: [-1.3, 0, -0.1], elL: [-2.4, 0, 0], shR: [-1.2, 0, 0.1], elR: [-2.45, 0, 0], hipL: [-1.35, 0, -0.1], knL: [2.0, 0, 0], ftL: [-0.6, 0, 0], hipR: [-0.55, 0, 0.15], knR: [2.05, 0, 0], ftR: [-0.75, 0, 0] },
  hit: { ...STANCE, y: -0.05, spine: [-0.35, 0.1, 0], chest: [-0.2, 0, 0], head: [-0.45, 0.2, 0], shL: [-0.3, 0, -0.5], elL: [-1.0, 0, 0], shR: [-0.2, 0, 0.6], elR: [-0.9, 0, 0] },
  hitLow: { ...STANCE, y: -0.12, spine: [0.45, 0, 0], head: [0.3, 0, 0], hipL: [-0.2, 0, -0.1], knL: [1.2, 0, 0] },
  air: { ...STANCE, y: 0, spine: [-0.6, 0, 0], chest: [-0.3, 0, 0], head: [-0.4, 0, 0], shL: [-2.6, 0, -0.4], elL: [-0.3, 0, 0], shR: [-2.4, 0, 0.4], elR: [-0.3, 0, 0], hipL: [-0.4, 0, 0], knL: [0.6, 0, 0], hipR: [0.2, 0, 0], knR: [0.9, 0, 0] },
  down: { y: -0.86, lean: -1.5, hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0.2, 0.3, 0], shL: [-0.3, 0, -1.2], elL: [-0.4, 0, 0], shR: [-0.2, 0, 1.1], elR: [-0.5, 0, 0], hipL: [0.1, 0, -0.15], knL: [0.3, 0, 0], ftL: [0.4, 0, 0], hipR: [-0.2, 0, 0.15], knR: [0.6, 0, 0], ftR: [0.4, 0, 0] },
  getup: { ...STANCE, y: -0.5, spine: [0.6, 0, 0], hipL: [-1.6, 0, -0.1], knL: [2.1, 0, 0], hipR: [-0.2, 0, 0.2], knR: [1.6, 0, 0], shL: [-0.4, 0, -0.3], shR: [-0.4, 0, 0.3] },
  win: { ...STANCE, y: 0, hips: [0, 0, 0], spine: [-0.1, 0, 0], chest: [-0.1, 0, 0], head: [-0.15, 0, 0], shL: [-2.9, 0, -0.35], elL: [-0.4, 0, 0], shR: [0.1, 0, 0.25], elR: [-0.2, 0, 0], hipL: [-0.1, 0, -0.12], knL: [0.1, 0, 0], hipR: [0.05, 0, 0.12], knR: [0.1, 0, 0] },
  taunt: { ...STANCE, y: -0.02, shL: [-1.2, 0.6, -0.6], elL: [-1.4, 0, 0], shR: [-1.6, -0.5, 0.6], elR: [-1.2, 0, 0], head: [-0.1, 0.3, 0] },
  transform: { ...STANCE, y: -0.2, spine: [-0.5, 0, 0], chest: [-0.35, 0, 0], head: [-0.6, 0, 0], shL: [-0.4, 0, -1.4], elL: [-0.9, 0, 0], shR: [-0.4, 0, 1.4], elR: [-0.9, 0, 0], hipL: [-0.5, 0, -0.35], knL: [0.9, 0, 0], hipR: [-0.5, 0, 0.35], knR: [0.9, 0, 0] }
};
// Attack keyframes: [frame, pose] (pose = partial over stance). Last frame = total length.
const A = (o) => ({ ...STANCE, ...o });
const ANIMS = {
  jab: [[0, STANCE], [3, A({ shL: [-1.35, 0.05, -0.2], elL: [-2.3, 0, 0] })], [6, A({ hips: [0, 0.75, 0], shL: [-1.62, 0.12, 0], elL: [-0.05, 0, 0], chest: [0.05, 0.15, 0] })], [17, STANCE]],
  straight: [[0, A({ hips: [0, 0.75, 0], shL: [-1.4, 0, -0.2], elL: [-1.2, 0, 0] })], [5, A({ hips: [0, 0.2, 0], chest: [0.1, -0.5, 0] })], [8, A({ hips: [0, -0.15, 0], chest: [0.1, -0.35, 0], shR: [-1.62, -0.1, 0], elR: [-0.05, 0, 0], hipR: [-0.1, 0, 0.12], ftR: [0, 0, 0] })], [21, STANCE]],
  uppercut: [[0, STANCE], [7, A({ y: -0.22, spine: [0.35, 0, 0], shR: [-0.4, 0, 0.3], elR: [-2.2, 0, 0], hipL: [-0.9, 0, -0.08], knL: [1.4, 0, 0], knR: [1.1, 0, 0] })], [11, A({ y: 0.03, spine: [-0.25, -0.3, 0], chest: [-0.15, -0.3, 0], shR: [-2.75, 0, 0.1], elR: [-0.9, 0, 0], head: [-0.25, 0, 0] })], [33, STANCE]],
  elbow: [[0, STANCE], [8, A({ y: -0.12, hips: [0, 0.9, 0], shR: [-0.6, 0, 0.6], elR: [-2.6, 0, 0] })], [13, A({ y: -0.18, hips: [0, -0.3, 0], chest: [0.15, -0.4, 0], shR: [-1.5, 0.5, 0.2], elR: [-2.6, 0, 0], hipL: [-0.95, 0, -0.08], knL: [0.9, 0, 0], hipR: [0.45, 0, 0.12] })], [31, STANCE]],
  midkick: [[0, STANCE], [6, A({ y: -0.02, hipR: [-1.3, 0, 0.1], knR: [2.0, 0, 0], spine: [-0.1, 0, 0] })], [10, A({ y: 0.01, hips: [0, 0.2, 0], spine: [-0.25, 0, 0], hipR: [-1.6, 0, 0.1], knR: [0.05, 0, 0], ftR: [0.4, 0, 0], shR: [-0.5, 0, 0.5], elR: [-1.6, 0, 0] })], [28, STANCE]],
  roundhouse: [[0, STANCE], [7, A({ hips: [0, -0.6, 0], hipR: [-1.0, 0, 0.6], knR: [2.1, 0, 0], spine: [0, 0.4, 0.2] })], [12, A({ y: 0.02, hips: [0, -1.5, 0], spine: [0.0, 0.1, 0.45], chest: [0, 0, 0.1], hipR: [-1.55, 0.1, 1.25], knR: [0.1, 0, 0], ftR: [0.3, 0, 0], shL: [-0.5, 0, -0.9], shR: [-0.3, 0, 0.9] })], [16, A({ y: 0.02, hips: [0, -1.9, 0], spine: [0, 0.1, 0.4], hipR: [-1.5, 0.2, 1.2], knR: [0.3, 0, 0] })], [38, STANCE]],
  lowpunch: [[0, POSES.crouch], [3, { ...POSES.crouch, shL: [-1.0, 0, -0.2], elL: [-2.0, 0, 0] }], [6, { ...POSES.crouch, hips: [0, 0.7, 0], shL: [-1.2, 0.15, 0], elL: [-0.1, 0, 0] }], [18, POSES.crouch]],
  sweep: [[0, POSES.crouch], [7, { ...POSES.crouch, hips: [0, -0.4, 0] }], [12, { ...POSES.crouch, hips: [0, -2.2, 0], spine: [0.5, 0, 0], hipR: [-1.4, 0, 1.3], knR: [0.15, 0, 0], ftR: [0.3, 0, 0] }], [16, { ...POSES.crouch, hips: [0, -2.9, 0], hipR: [-1.3, 0, 1.2], knR: [0.2, 0, 0] }], [36, POSES.crouch]],
  airkick: [[0, POSES.jump], [5, { ...POSES.jump, spine: [-0.3, 0, 0], hipR: [-1.5, 0, 0.1], knR: [0.05, 0, 0], ftR: [0.5, 0, 0], hipL: [-0.4, 0, 0], knL: [1.6, 0, 0] }], [19, { ...POSES.jump, spine: [-0.3, 0, 0], hipR: [-1.4, 0, 0.1], knR: [0.15, 0, 0], hipL: [-0.4, 0, 0], knL: [1.6, 0, 0] }]],
  airpunch: [[0, POSES.jump], [4, { ...POSES.jump, shR: [-1.9, 0, 0.1], elR: [-0.1, 0, 0], spine: [0.25, 0, 0] }], [16, { ...POSES.jump, shR: [-1.7, 0, 0.1], elR: [-0.2, 0, 0] }]],
  throw: [[0, STANCE], [5, A({ shL: [-1.55, 0, 0.25], elL: [-0.4, 0, 0], shR: [-1.55, 0, -0.25], elR: [-0.4, 0, 0], spine: [0.2, 0, 0] })], [14, A({ y: -0.15, shL: [-1.2, 0, 0.2], elL: [-1.2, 0, 0], shR: [-1.2, 0, -0.2], elR: [-1.2, 0, 0], spine: [0.35, 0, 0] })], [24, A({ y: -0.1, hips: [0, -1.8, 0], spine: [0.1, 0.4, 0], shL: [-2.4, 0, -0.3], elL: [-0.2, 0, 0], shR: [-2.0, 0, 0.6], elR: [-0.2, 0, 0] })], [34, STANCE]],
  clawrush: [[0, STANCE], [6, A({ y: -0.2, spine: [0.55, 0, 0], shL: [-0.5, 0, -0.9], shR: [-0.5, 0, 0.9], elL: [-1.2, 0, 0], elR: [-1.2, 0, 0], hipL: [-1.0, 0, -0.1], knL: [1.2, 0, 0], hipR: [0.5, 0, 0.1] })], [10, A({ y: -0.15, spine: [0.45, 0.4, 0], shR: [-2.2, -0.6, 0.2], elR: [-0.2, 0, 0], shL: [-0.6, 0, -0.6] })], [15, A({ y: -0.15, spine: [0.45, -0.4, 0], shL: [-2.2, 0.6, -0.2], elL: [-0.2, 0, 0], shR: [-0.6, 0, 0.6] })], [36, STANCE]],
  palmblast: [[0, STANCE], [10, A({ y: -0.2, hips: [0, 1.0, 0], spine: [-0.15, 0, 0], shL: [-0.3, 0, -0.4], elL: [-2.2, 0, 0], shR: [-0.3, 0, 0.4], elR: [-2.2, 0, 0], hipL: [-0.8, 0, -0.3], knL: [1.1, 0, 0], hipR: [-0.1, 0, 0.35], knR: [1.0, 0, 0] })], [16, A({ y: -0.22, hips: [0, -0.1, 0], chest: [0.1, 0, 0], shL: [-1.57, 0, 0.12], elL: [-0.05, 0, 0], shR: [-1.57, 0, -0.12], elR: [-0.05, 0, 0], hipL: [-1.0, 0, -0.3], knL: [0.9, 0, 0], hipR: [0.5, 0, 0.35], knR: [0.2, 0, 0] })], [40, STANCE]]
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
function lerpPose(a, b, t) {
  const o = { y: (a.y || 0) + ((b.y || 0) - (a.y || 0)) * t, lean: (a.lean || 0) + ((b.lean || 0) - (a.lean || 0)) * t };
  for (const k of BONES) {
    const p = a[k] || STANCE[k] || [0, 0, 0];
    const q = b[k] || STANCE[k] || [0, 0, 0];
    o[k] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  }
  return o;
}
function sampleAnim(keys, f) {
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (f <= keys[i][0]) {
      const [f0, p0] = keys[i - 1];
      const [f1, p1] = keys[i];
      return lerpPose(p0, p1, ease((f - f0) / Math.max(1, f1 - f0)));
    }
  }
  return keys[keys.length - 1][1];
}
const animLen = (name) => { const k = ANIMS[name]; return k[k.length - 1][0]; };

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.75, metalness: opts.metal ?? 0, emissive: opts.emissive || '#000000', emissiveIntensity: opts.ei ?? 1, map: opts.map || null });
}
function limb(r, len, m, taper = 1) {
  const g = new THREE.CapsuleGeometry(r, len, 4, 10);
  g.translate(0, -len / 2, 0);
  if (taper !== 1) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = clamp(-pos.getY(i) / len, 0, 1);
      const s = 1 + (taper - 1) * t;
      pos.setX(i, pos.getX(i) * s);
      pos.setZ(i, pos.getZ(i) * s);
    }
    g.computeVertexNormals();
  }
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true;
  return mesh;
}
function loadImage(src) {
  return new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
}
// Head texture: equirect canvas, skin base, photo face feathered onto the front (u = 0.25 faces +z)
function faceTexture(img, ch) {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = ch.skin;
  g.fillRect(0, 0, W, H);
  if (img) {
    const [sx, sy, sw, sh] = ch.face;
    const fw = W * 0.29, fh = H * 0.64;
    const t = document.createElement('canvas');
    t.width = fw; t.height = fh;
    const tg = t.getContext('2d');
    tg.drawImage(img, sx, sy, sw, sh, 0, 0, fw, fh);
    // feather the edges into the skin
    tg.globalCompositeOperation = 'destination-in';
    const grd = tg.createRadialGradient(fw / 2, fh * 0.52, Math.min(fw, fh) * 0.3, fw / 2, fh * 0.52, Math.max(fw, fh) * 0.56);
    grd.addColorStop(0, 'rgba(0,0,0,1)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    tg.fillStyle = grd;
    tg.fillRect(0, 0, fw, fh);
    g.drawImage(t, W * 0.25 - fw / 2, H * 0.53 - fh / 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function glowTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
let GLOW = null;

// ---------------------------------------------------------------------------
// Fighter model
// ---------------------------------------------------------------------------
async function buildModel(ch) {
  const img = await loadImage(ch.photo);
  const M = {
    skin: mat(ch.skin, { rough: 0.6 }), top: mat(ch.top, { rough: 0.9 }), topDark: mat(ch.topDark, { rough: 0.9 }),
    pants: mat(ch.pants, { rough: 0.85 }), shoes: mat(ch.shoes, { rough: 0.5 }), hair: mat(ch.hair, { rough: 0.95 }),
    face: mat('#ffffff', { rough: 0.6, map: faceTexture(img, ch) })
  };
  const root = new THREE.Group();
  const body = new THREE.Group(); // lean pivot at hips
  root.add(body);
  const B = {};
  const bone = (name, parent, x, y, z) => { const b = new THREE.Group(); b.position.set(x, y, z); parent.add(b); B[name] = b; return b; };
  const hipsY = 0.98;
  bone('hips', body, 0, hipsY, 0);
  bone('spine', B.hips, 0, 0.1, 0);
  bone('chest', B.spine, 0, 0.13, 0);
  bone('neck', B.chest, 0, 0.29, 0);
  bone('head', B.neck, 0, 0.07, 0);
  bone('shL', B.chest, 0.2, 0.25, 0);
  bone('shR', B.chest, -0.2, 0.25, 0);
  bone('hipL', B.hips, 0.1, -0.04, 0);
  bone('hipR', B.hips, -0.1, -0.04, 0);

  // pelvis + torso
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.08, 4, 12), M.pants);
  pelvis.scale.set(1.15, 1, 0.8); pelvis.position.y = 0.0; pelvis.castShadow = true;
  B.hips.add(pelvis);
  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.1, 4, 12), M.top);
  belly.scale.set(1.12, 1, 0.78); belly.position.y = 0.04; belly.castShadow = true;
  B.spine.add(belly);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.14, 4, 14), M.top);
  torso.scale.set(1.22, 1, 0.74); torso.position.y = 0.15; torso.castShadow = true;
  B.chest.add(torso);
  if (ch.hood) {
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.045, 8, 16), M.topDark);
    hood.rotation.x = Math.PI / 2 - 0.3; hood.position.set(0, 0.29, -0.04); hood.castShadow = true;
    B.chest.add(hood);
  } else {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 6, 14), M.topDark);
    collar.rotation.x = Math.PI / 2; collar.position.set(0, 0.29, 0);
    B.chest.add(collar);
  }
  const neck = limb(0.05, 0.05, M.skin); neck.position.y = 0.07; B.neck.add(neck);

  // head
  const headG = new THREE.Group();
  headG.position.y = 0.1;
  B.head.add(headG);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 32, 24), M.face);
  skull.scale.set(0.9, 1.1, 1.0); skull.castShadow = true;
  headG.add(skull);
  const hairGroup = new THREE.Group();
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.113, 24, 12, 0, Math.PI * 2, 0, 1.15), M.hair);
  cap.scale.set(0.93, 1.1, 1.03); cap.rotation.x = -0.45; cap.position.set(0, 0.01, -0.01); cap.castShadow = true;
  hairGroup.add(cap);
  if (ch.hairStyle === 'spiky') {
    for (let i = 0; i < 9; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.08, 6), M.hair);
      const a = (i / 9) * Math.PI * 2;
      sp.position.set(Math.cos(a) * 0.045, 0.105, Math.sin(a) * 0.045 + 0.01);
      sp.rotation.set(Math.sin(a) * 0.5 + 0.35, 0, -Math.cos(a) * 0.5);
      hairGroup.add(sp);
    }
  }
  headG.add(hairGroup);
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), M.skin); earL.scale.set(0.6, 1, 1); earL.position.set(0.094, 0, -0.005); headG.add(earL);
  const earR = earL.clone(); earR.position.x = -0.094; headG.add(earR);

  // arms (sleeve materials)
  const upperMat = M.top;
  const foreMat = ch.sleeves === 'long' ? M.top : M.skin;
  for (const side of ['L', 'R']) {
    const sh = B['sh' + side];
    const ua = limb(0.056, 0.25, upperMat, 0.85); sh.add(ua);
    const el = bone('el' + side, sh, 0, -0.29, 0);
    const fa = limb(0.046, 0.23, foreMat, 0.85); el.add(fa);
    if (ch.sleeves === 'long') { const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.03, 10), M.topDark); cuff.position.y = -0.24; el.add(cuff); }
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), M.skin);
    fist.scale.set(0.9, 1.05, 1.15); fist.position.y = -0.3; fist.castShadow = true;
    el.add(fist);
    B['fist' + side] = fist;
    // legs
    const hp = B['hip' + side];
    const th = limb(0.078, 0.41, M.pants, 0.74); hp.add(th);
    const kn = bone('kn' + side, hp, 0, -0.45, 0);
    const sn = limb(0.058, 0.4, M.pants, 0.78); kn.add(sn);
    const ft = bone('ft' + side, kn, 0, -0.45, 0);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.25), M.shoes);
    shoe.position.set(0, -0.02, 0.055); shoe.castShadow = true;
    ft.add(shoe);
    B['shoe' + side] = shoe;
  }

  // ---- Beast parts (hidden until transform) ----
  const beast = new THREE.Group();
  beast.visible = false;
  const bd = ch.beast;
  const BM = {};
  if (bd.kind === 'cat') {
    BM.fur = mat(bd.fur, { rough: 0.95 }); BM.dark = mat(bd.furDark, { rough: 0.95 }); BM.light = mat(bd.furLight, { rough: 0.9 });
    BM.eye = new THREE.MeshBasicMaterial({ color: bd.eye }); BM.claw = mat(bd.claw, { rough: 0.3 });
    const catHead = new THREE.Group();
    const cs = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 18), BM.fur); cs.scale.set(1, 0.95, 1.05); cs.castShadow = true; catHead.add(cs);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), BM.light); muzzle.scale.set(1.1, 0.75, 1); muzzle.position.set(0, -0.035, 0.09); catHead.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), BM.dark); nose.position.set(0, -0.015, 0.145); catHead.add(nose);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 4), BM.fur); ear.position.set(0.07 * s, 0.11, -0.01); ear.rotation.z = -0.35 * s; catHead.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), BM.eye); eye.scale.set(1.3, 0.7, 0.6); eye.position.set(0.045 * s, 0.025, 0.1); catHead.add(eye);
      for (let k = 0; k < 3; k++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.12, 3), BM.claw); w.rotation.z = Math.PI / 2 + (k - 1) * 0.15 * s; w.position.set(0.09 * s, -0.035 + k * 0.012, 0.1); catHead.add(w); }
    }
    catHead.position.y = 0.1;
    B.head.add(catHead);
    beast.userData.head = catHead;
    // tail
    const tail = new THREE.Group(); tail.position.set(0, -0.02, -0.12); B.hips.add(tail);
    let prev = tail; const segs = [];
    for (let i = 0; i < 7; i++) { const s = new THREE.Group(); s.position.set(0, 0, i ? -0.1 : 0); prev.add(s); const m = limb(0.028 - i * 0.002, 0.07, BM.fur); m.rotation.x = Math.PI / 2; m.position.z = 0; s.add(m); segs.push(s); prev = s; }
    beast.userData.tail = segs; beast.userData.tailRoot = tail;
    // claws
    const claws = [];
    for (const side of ['L', 'R']) for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.06, 5), BM.claw); c.position.set((k - 1) * 0.022, -0.34, 0.03); c.rotation.x = 0.4; B['el' + side].add(c); claws.push(c); }
    beast.userData.extra = [tail, ...claws];
  } else {
    BM.robe = mat(bd.robe, { rough: 0.85 }); BM.robeDark = mat(bd.robeDark, { rough: 0.85 }); BM.beads = mat(bd.beads, { rough: 0.4 });
    BM.eye = new THREE.MeshBasicMaterial({ color: bd.eye });
    // bead necklace
    const beads = new THREE.Group();
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), BM.beads); b.position.set(Math.cos(a) * 0.12, 0.26 - Math.max(0, Math.sin(a)) * 0.12, Math.sin(a) * 0.09 + 0.02); beads.add(b); }
    B.chest.add(beads);
    // sash across the chest
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 20, Math.PI), BM.robeDark); sash.rotation.set(0, Math.PI / 2, 0.7); sash.position.set(0, 0.12, 0); B.chest.add(sash);
    // glowing third eye
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), BM.eye); eye.position.set(0, 0.16, 0.095); B.head.add(eye);
    // aura
    if (!GLOW) GLOW = glowTex();
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: bd.aura, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    aura.scale.set(1.6, 2.3, 1); aura.position.y = 1.0;
    root.add(aura);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.015, 6, 40), new THREE.MeshBasicMaterial({ color: bd.aura, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.05;
    root.add(ring);
    beast.userData.aura = aura; beast.userData.ring = ring;
    beast.userData.extra = [beads, sash, eye, aura, ring];
  }
  (beast.userData.extra || []).forEach((o) => { o.visible = false; });
  if (beast.userData.head) beast.userData.head.visible = false;

  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root, body, B, M, BM, beast, headG, hairGroup, ch };
}

function setBeastLook(model, on) {
  const { M, BM, beast, headG, hairGroup, ch } = model;
  const kind = ch.beast.kind;
  (beast.userData.extra || []).forEach((o) => { o.visible = on; });
  if (kind === 'cat') {
    beast.userData.head.visible = on;
    headG.visible = !on;
    swapMats(model, on ? { top: BM.fur, topDark: BM.dark, pants: BM.dark, skin: BM.fur, shoes: BM.dark } : null);
    model.root.scale.setScalar(on ? 1.06 : 1);
  } else {
    hairGroup.visible = !on;
    swapMats(model, on ? { top: BM.robe, topDark: BM.robeDark, pants: BM.robeDark } : null);
    model.root.scale.setScalar(on ? 1.04 : 1);
  }
}
function swapMats(model, map) {
  const base = model.M;
  if (!model.orig) {
    model.orig = new Map();
    model.root.traverse((o) => { if (o.isMesh) model.orig.set(o, o.material); });
  }
  model.root.traverse((o) => {
    if (!o.isMesh || !model.orig.has(o)) return;
    const om = model.orig.get(o);
    if (!map) { o.material = om; return; }
    const key = Object.keys(base).find((k) => base[k] === om);
    o.material = key && map[key] ? map[key] : om;
  });
}

function applyPose(model, pose, extra) {
  const { B, body } = model;
  for (const k of BONES) {
    const v = pose[k];
    if (v && B[k]) B[k].rotation.set(v[0], v[1], v[2]);
  }
  B.hips.position.y = 0.98 + (pose.y || 0) + (extra.bob || 0);
  body.rotation.x = (pose.lean || 0) + (extra.lean || 0);
  body.rotation.z = extra.roll || 0;
}

// ---------------------------------------------------------------------------
// Fight state
// ---------------------------------------------------------------------------
let S3 = null, scene = null, active = false, rafId = 0, lastT = 0, acc = 0;
let ui = null, fighters = [], frame = 0, hitstop = 0, slowmo = 0;
let phase = 'intro', phaseT = 0, round = 1, timer = 60, timerTick = 0, onExit = null, cfg = null;
const cam = { pos: new THREE.Vector3(0, 2, 6), target: new THREE.Vector3(0, 1, 0), side: 1 };
const keysDown = new Set();
const keysPressed = new Set();
let inputSource = null;
let debugCamFix = null;
const fx = [];

function makeFighter(model, ch, idx, cpu) {
  return {
    model, ch, idx, cpu, name: ch.name,
    pos: new THREE.Vector3(idx === 0 ? -1.6 : 1.6, 0, 0), vel: new THREE.Vector3(), vy: 0, y: 0,
    yaw: 0, hp: 100, red: 100, gauge: 30, beast: false, wins: 0,
    state: 'idle', t: 0, move: null, moveT: 0, hitThis: 0, chainQ: null, facing: new THREE.Vector3(1, 0, 0),
    sideT: 0, sideDir: 0, sideHold: 0, dashT: 0, dashDir: 0, invul: 0, combo: 0, comboShow: 0,
    pose: STANCE, poseFrom: STANCE, blend: 1, walkPh: 0, lastTap: {}, prev: {}, ai: { cd: 30, plan: 'space', planT: 0, react: 0, seen: 0 },
    stun: 0, juggle: 0, transformT: 0
  };
}

function opp(f) { return fighters[1 - f.idx]; }
function toOpp(f) { const d = opp(f).pos.clone().sub(f.pos); d.y = 0; const l = d.length() || 1; return d.multiplyScalar(1 / l); }
function dist(f) { const d = opp(f).pos.clone().sub(f.pos); d.y = 0; return d.length(); }
function grounded(f) { return f.y <= 0.0001 && f.vy <= 0; }

// Screen-relative input: "right" means toward screen-right
function readInput(f) {
  if (f.cpu) return aiInput(f);
  const k = keysDown, p = keysPressed;
  const camRight = new THREE.Vector3().subVectors(cam.target, cam.pos).cross(new THREE.Vector3(0, 1, 0)).normalize();
  const fwdSign = Math.sign(toOpp(f).dot(camRight)) || 1; // +1 if opponent is to screen-right
  const right = k.has('ArrowRight'), left = k.has('ArrowLeft');
  const fwd = (right && !left ? 1 : left && !right ? -1 : 0) * fwdSign;
  return {
    fwd, up: k.has('ArrowUp'), down: k.has('ArrowDown'),
    tapUp: p.has('ArrowUp'), tapDown: p.has('ArrowDown'),
    tapFwd: p.has(fwdSign > 0 ? 'ArrowRight' : 'ArrowLeft'), tapBack: p.has(fwdSign > 0 ? 'ArrowLeft' : 'ArrowRight'),
    P: p.has('KeyA'), K: p.has('KeyS'), X: p.has('KeyX')
  };
}

// ---------------------------------------------------------------------------
// CPU: spacing, whiff/ block punishes, sidestep reads, throws, juggles, beast timing
// ---------------------------------------------------------------------------
let cpuOff = false;
function aiInput(f) {
  if (cpuOff) return { fwd: 0 };
  const o = opp(f), ai = f.ai, d = dist(f);
  const inp = { fwd: 0, up: false, down: false, tapUp: false, tapDown: false, tapFwd: false, tapBack: false, P: false, K: false, X: false };
  const diff = (window.gameOptions && window.gameOptions.difficulty) || 'medium';
  const L = { easy: 0.35, medium: 0.6, hard: 0.8, brutal: 0.95 }[diff] || 0.6;
  if (ai.cd > 0) ai.cd--;
  const oAtk = o.state === 'attack' && o.move && o.moveT < o.move.s + o.move.a;
  // Defence: read the swing once
  if (oAtk && o.moveT === 2 && d < o.move.reach + 0.8) {
    const r = Math.random();
    if (r < 0.22 * L) ai.def = 'side';
    else if (r < 0.22 * L + 0.55 * L) ai.def = o.move.h === 'low' ? 'cblock' : 'block';
    else ai.def = null;
    ai.react = Math.round((1 - L) * 8);
  }
  if (oAtk && ai.def) {
    if (ai.react > 0) { ai.react--; }
    else if (ai.def === 'side') { inp.tapUp = Math.random() < 0.5; inp.tapDown = !inp.tapUp; ai.forceSide = inp.tapUp ? -1 : 1; ai.def = null; return inp; }
    else { inp.fwd = -1; inp.down = ai.def === 'cblock'; return inp; }
  }
  if (!oAtk) ai.def = null;
  // Juggle a launched opponent
  if (o.state === 'air' && d < 1.4 && ai.cd <= 0 && Math.random() < L) { inp.P = Math.random() < 0.6; inp.K = !inp.P; ai.cd = 8; return inp; }
  // Punish a whiffed / blocked big move
  if (o.state === 'attack' && o.move && o.moveT > o.move.s + o.move.a && !o.hitThis && d < 1.5 && ai.cd <= 0 && Math.random() < L * 0.9) {
    if (d > 1.1) inp.fwd = 1;
    if (Math.random() < 0.5) inp.P = true; else inp.K = true;
    ai.cd = 14;
    return inp;
  }
  // Beast
  if (!f.beast && f.gauge >= 100 && Math.random() < 0.03) { inp.X = true; return inp; }
  if (f.beast && d < 1.8 && ai.cd <= 0 && Math.random() < 0.025 * L) { inp.X = true; ai.cd = 40; return inp; }
  // Plans
  if (--ai.planT <= 0) {
    const r = Math.random();
    ai.plan = r < 0.38 ? 'rush' : r < 0.68 ? 'space' : r < 0.8 ? 'circle' : r < 0.9 ? 'bait' : 'wait';
    if (f.hp < o.hp - 20 && Math.random() < 0.4) ai.plan = 'rush';
    ai.planT = 40 + Math.floor(Math.random() * 80);
    ai.walk = 0;
  }
  const close = d < 1.05, mid = d < 1.45;
  switch (ai.plan) {
    case 'rush':
      if (!close) { inp.fwd = 1; if (d > 2.6 && Math.random() < 0.04) inp.tapFwd = true; }
      else if (ai.cd <= 0) {
        const r = Math.random();
        if (r < 0.12 && o.state !== 'air') { inp.P = true; inp.K = true; }
        else if (r < 0.45) { inp.P = true; ai.queue = Math.random() < 0.6 ? ['P', Math.random() < 0.5 ? 'P' : 'K'] : ['P']; }
        else if (r < 0.65) { inp.K = true; ai.queue = Math.random() < 0.5 ? ['K'] : []; }
        else if (r < 0.8) { inp.down = true; inp.K = Math.random() < 0.5; inp.P = !inp.K; }
        else { inp.fwd = 1; inp.P = true; }
        ai.cd = 22 + Math.floor((1 - L) * 40);
      }
      break;
    case 'space': {
      const want = 1.55;
      if (--ai.walk <= 0) { ai.walkDir = d > want + 0.3 ? 1 : d < want - 0.25 ? -1 : (Math.random() < 0.5 ? 1 : -1); ai.walk = 10 + Math.floor(Math.random() * 20); }
      inp.fwd = ai.walkDir;
      if (mid && ai.cd <= 0 && Math.random() < 0.05) { inp.K = true; ai.cd = 30; }
      break;
    }
    case 'circle':
      if (ai.planT % 25 === 0) { if (Math.random() < 0.5) inp.tapUp = true; else inp.tapDown = true; }
      inp.up = ai.circleDir === -1; inp.down = false;
      break;
    case 'bait':
      inp.fwd = d > 1.7 ? 1 : -1;
      break;
    default: break;
  }
  if (ai.queue && ai.queue.length && f.state === 'attack' && f.moveT > f.move.s) {
    const q = ai.queue.shift(); inp[q] = true;
  }
  return inp;
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------
function startMove(f, name) {
  const m = MOVES[name];
  f.state = 'attack'; f.move = m; f.moveName = name; f.moveT = 0; f.hitThis = 0; f.chainQ = null;
  f.facing.copy(toOpp(f));
  f.anim = m.anim;
  f.lungeV = m.lunge && (m.beast || dist(f) > m.reach * 0.75) ? m.lunge : 0;
  const SFX = window.SoundFX;
  if (SFX) { if (name.includes('kick') || name === 'roundhouse' || name === 'sweep') SFX.playKick(); else SFX.playPunch(); if (Math.random() < 0.5) SFX.playAttackVoice(f.ch.id, f.beast, m.dmg > 11); }
}

function updateFighter(f, inp) {
  const o = opp(f);
  f.t++;
  if (f.comboShow > 0) f.comboShow--;
  if (f.invul > 0) f.invul--;
  const g = grounded(f);
  const spd = (f.beast ? 1.15 : 1) * f.ch.speed;

  // Beast upkeep
  if (f.beast) {
    f.gauge = Math.max(0, f.gauge - 0.045);
    if (f.red > f.hp) f.hp = Math.min(f.red, f.hp + 0.03);
    if (f.gauge <= 0) { f.beast = false; setBeastLook(f.model, false); flashFx(f.pos, '#aaaaaa', 0.6); }
  }

  const free = f.state === 'idle' || f.state === 'walk' || f.state === 'crouch' || f.state === 'side' || f.state === 'block';
  // Face the opponent when free
  if (free || f.state === 'jump') { const d = toOpp(f); f.facing.lerp(d, 0.35).normalize(); }

  if (phase !== 'fight') { inp = { fwd: 0 }; }

  // ---- state handling ----
  switch (f.state) {
    case 'attack': {
      f.moveT++;
      const m = f.move;
      if (f.moveT <= 3) f.facing.lerp(toOpp(f), 0.25).normalize(); // a little tracking at startup
      if (f.lungeV && f.moveT < m.s + m.a) { f.pos.addScaledVector(f.facing, f.lungeV * STEP); f.lungeV *= 0.9; }
      // chain buffer
      if (m.chains && (inp.P || inp.K)) { const nx = m.chains[inp.P ? 'P' : 'K']; if (nx && f.moveT > m.s) f.chainQ = nx; }
      if (f.moveT >= m.s && f.moveT < m.s + m.a) checkHit(f, o);
      const total = animLen(m.anim);
      if (f.chainQ && f.moveT >= m.s + m.a + 1 && (f.hitThis || f.moveT >= m.s + m.a + 4)) { startMove(f, f.chainQ); break; }
      if (m.air) { if (g && f.moveT > 2) { f.state = 'idle'; f.move = null; } }
      else if (f.moveT >= total) { f.state = m.crouch ? 'crouch' : 'idle'; f.move = null; }
      break;
    }
    case 'hit': case 'blockstun':
      if (--f.stun <= 0) f.state = 'idle';
      break;
    case 'air':
      if (g && f.t > 3) { f.state = 'down'; f.t = 0; f.juggle = 0; S3 && S3.shake(0.12); dust(f.pos); }
      break;
    case 'down':
      if (f.hp <= 0) break;
      if (f.t > 46 || (f.t > 18 && !f.cpu && (inp.P || inp.K || inp.up))) { f.state = 'getup'; f.t = 0; f.invul = 22; }
      break;
    case 'getup':
      if (f.t > 20) f.state = 'idle';
      break;
    case 'thrown':
      if (f.t > 30) { f.state = 'down'; f.t = 0; S3 && S3.shake(0.2); dust(f.pos); }
      break;
    case 'transform':
      if (f.t === 24) { f.beast = true; setBeastLook(f.model, true); flashFx(f.pos, f.ch.beast.kind === 'cat' ? '#ffd84a' : '#ffb347', 1.4); S3 && S3.shake(0.25); const d = dist(f); if (d < 2.2 && o.state !== 'down') knockBack(o, f, 4.5, true); }
      if (f.t > 44) f.state = 'idle';
      break;
    case 'ko': case 'win':
      break;
    default: break;
  }

  // ---- control when free ----
  if ((free || f.state === 'jump') && phase === 'fight') {
    // double-tap detection
    const now = frame;
    const tapped = (key) => { const was = f.lastTap[key] || -99; f.lastTap[key] = now; return now - was <= 14; };
    let dblUp = false, dblDown = false, dblFwd = false, dblBack = false;
    if (inp.tapUp) dblUp = tapped('u');
    if (inp.tapDown) dblDown = tapped('d');
    if (inp.tapFwd) dblFwd = tapped('f');
    if (inp.tapBack) dblBack = tapped('b');
    if (f.cpu && f.ai.forceSide) { if (f.ai.forceSide < 0) dblUp = true; else dblDown = true; f.ai.forceSide = 0; }

    if (g && (inp.P && inp.K) && dist(f) < 1.0 && o.state !== 'air' && o.state !== 'down' && o.y < 0.1) { startMove(f, 'throw'); }
    else if (inp.X && g) {
      if (!f.beast && f.gauge >= 100) { f.state = 'transform'; f.t = 0; f.invul = 44; window.SoundFX && window.SoundFX.playTransform(f.ch.id); }
      else if (f.beast) startMove(f, f.ch.beast.kind === 'cat' ? 'clawrush' : 'palmblast');
    } else if (inp.P || inp.K) {
      if (!g) startMove(f, inp.K ? 'airkick' : 'airpunch');
      else if (inp.down) startMove(f, inp.K ? 'sweep' : 'lowpunch');
      else if (inp.fwd > 0 && inp.P) startMove(f, 'elbow');
      else startMove(f, inp.K ? 'midkick' : 'jab');
    } else if (g) {
      // sidestep / dash
      if (dblUp || dblDown) { f.state = 'side'; f.sideDir = dblUp ? 1 : -1; f.sideT = 16; f.invulSide = 12; dust(f.pos); }
      else if (dblFwd) { f.dashT = 12; f.dashDir = 1; }
      else if (dblBack) { f.dashT = 12; f.dashDir = -1; }
      else if (inp.tapUp && !f.cpu) { f.jumpQ = 8; }

      if (f.jumpQ > 0) { f.jumpQ--; if (f.jumpQ === 0 && f.state !== 'side') jump(f, inp); else if (inp.up && f.jumpQ <= 4 && f.state !== 'side') { f.jumpQ = 0; jump(f, inp); } }

      if (f.state === 'side') {
        // circle around the opponent
        const t = toOpp(f);
        const lat = new THREE.Vector3(-t.z, 0, t.x).multiplyScalar(f.sideDir);
        const sp = f.sideT > 0 ? 3.4 : 1.7;
        f.pos.addScaledVector(lat, sp * STEP * spd);
        if (f.sideT > 0) f.sideT--;
        if (f.invulSide > 0) f.invulSide--;
        const holding = f.cpu ? f.ai.plan === 'circle' && f.sideT > 0 : (f.sideDir > 0 ? inp.up : inp.down);
        if (f.sideT <= 0 && !holding) f.state = 'idle';
      } else if (f.state !== 'jump') {
        const blocking = inp.fwd < 0 && isThreat(o, f);
        if (blocking) { f.state = 'block'; f.crouchBlock = !!inp.down; }
        else if (inp.down && !inp.up) f.state = 'crouch';
        else if (f.dashT > 0) {
          f.dashT--; f.state = 'walk';
          f.pos.addScaledVector(toOpp(f), f.dashDir * (f.dashDir > 0 ? 6.2 : 5.0) * STEP * spd);
        } else if (inp.fwd) {
          f.state = 'walk';
          f.pos.addScaledVector(toOpp(f), inp.fwd * (inp.fwd > 0 ? 2.3 : 1.9) * STEP * spd);
          f.walkPh += 0.2 * inp.fwd;
        } else f.state = 'idle';
      }
    }
  }

  // ---- physics ----
  if (!g || f.vy > 0) {
    f.vy -= GRAV * STEP * (f.state === 'air' ? 0.8 : 1);
    f.y = Math.max(0, f.y + f.vy * STEP);
    f.pos.x += f.vel.x * STEP; f.pos.z += f.vel.z * STEP;
    if (f.y <= 0 && f.vy < 0) { f.vy = 0; if (f.state === 'jump') { f.state = 'idle'; dust(f.pos); } }
  } else {
    f.pos.x += f.vel.x * STEP; f.pos.z += f.vel.z * STEP;
    f.vel.multiplyScalar(0.86);
  }
  // invisible ring wall
  const r = Math.hypot(f.pos.x, f.pos.z);
  if (r > RING_R) { f.pos.x *= RING_R / r; f.pos.z *= RING_R / r; }
}

function jump(f, inp) {
  f.state = 'jump'; f.vy = 5.4; f.y = 0.001;
  const t = toOpp(f);
  f.vel.set(t.x * inp.fwd * 2.4, 0, t.z * inp.fwd * 2.4);
  window.SoundFX && window.SoundFX.playJump(f.beast, f.ch.id);
}

function isThreat(o, f) {
  return o.state === 'attack' && o.move && o.moveT < o.move.s + o.move.a + 2 && dist(f) < o.move.reach + 0.9;
}

function knockBack(def, att, power, knock) {
  const t = toOpp(att);
  def.vel.set(t.x * power, 0, t.z * power);
  if (knock) { def.state = 'air'; def.vy = 3.2; def.y = 0.01; def.t = 0; }
}

function checkHit(att, def) {
  const m = att.move;
  const maxHits = m.hits || 1;
  if (att.hitThis >= maxHits) return;
  if (m.hits && att.hitThis > 0 && att.moveT % 5 !== 0) return;
  if (def.invul > 0 || def.state === 'down' || def.state === 'getup' || def.state === 'ko' || def.state === 'thrown') return;
  const d = def.pos.clone().sub(att.pos); d.y = 0;
  const along = d.dot(att.facing);
  const lateral = Math.abs(d.x * att.facing.z - d.z * att.facing.x);
  const reach = m.reach * (att.beast ? 1.08 : 1) + 0.18;
  if (along < 0 || along > reach || lateral > (m.aura ? 0.75 : 0.42)) return;
  if (def.invulSide > 0 && lateral > 0.18) return; // sidestepped
  const defCrouch = def.state === 'crouch' || (def.state === 'block' && def.crouchBlock) || (def.state === 'attack' && def.move && def.move.crouch);
  if (m.h === 'high' && defCrouch) return;
  if (m.h === 'low' && def.y > 0.25) return;
  if (m.h === 'throw') {
    if (def.y > 0.05 || def.state === 'air' || def.state === 'attack' && def.moveT < 4) return;
    att.hitThis = 1;
    def.state = 'thrown'; def.t = 0;
    damage(def, att, m.dmg * att.ch.power * (att.beast ? 1.3 : 1));
    const t = toOpp(att);
    def.vel.set(t.x * 3.5, 0, t.z * 3.5); def.vy = 3.6; def.y = 0.01;
    spark(def, '#ffffff', 1.4); hitstop = 8; S3 && S3.shake(0.18);
    return;
  }
  // block?
  const canBlock = def.state === 'block' && g0(def) && ((m.h === 'low' && def.crouchBlock) || (m.h !== 'low' && !def.crouchBlock));
  att.hitThis++;
  if (canBlock) {
    def.state = 'blockstun'; def.stun = Math.round(m.stun * 0.6);
    const t = toOpp(att); def.vel.set(t.x * m.push * 0.8, 0, t.z * m.push * 0.8);
    def.hp = Math.max(1, def.hp - m.dmg * 0.12); def.red = Math.max(def.hp, def.red);
    spark(def, '#9fd6ff', 0.7); hitstop = 4;
    def.gauge = Math.min(100, def.gauge + 2);
    window.SoundFX && window.SoundFX.playBlock();
    return;
  }
  const mult = att.ch.power * (att.beast ? 1.35 : 1) * (def.state === 'air' ? Math.max(0.4, 1 - def.juggle * 0.18) : 1);
  damage(def, att, m.dmg * mult);
  const heavy = m.dmg >= 10;
  spark(def, att.beast ? (att.ch.beast.kind === 'cat' ? '#ffd84a' : '#ffb347') : (heavy ? '#ffcf6a' : '#ffffff'), heavy ? 1.3 : 0.9);
  hitstop = heavy ? 7 : 4;
  S3 && S3.shake(heavy ? 0.14 : 0.06);
  S3 && S3.cheer(heavy ? 0.8 : 0.5);
  window.SoundFX && (window.SoundFX.playHit(heavy), Math.random() < 0.4 && window.SoundFX.playHitVoice(def.ch.id, def.beast));
  // combo
  if (def.state === 'hit' || def.state === 'air' || def.state === 'blockstun') att.combo++; else att.combo = 1;
  att.comboShow = att.combo >= 2 ? 70 : 0;
  const t = toOpp(att);
  if (def.state === 'air' || def.y > 0.05) {
    def.juggle++;
    def.vy = Math.max(def.vy, 3.6 - def.juggle * 0.35);
    def.vel.set(t.x * 1.3, 0, t.z * 1.3);
    def.state = 'air';
  } else if (m.launch) {
    def.state = 'air'; def.vy = m.launch; def.y = 0.01; def.t = 0; def.juggle = 0;
    def.vel.set(t.x * 0.9, 0, t.z * 0.9);
  } else if (m.knock) {
    knockBack(def, att, m.push + 1.5, true);
  } else {
    def.state = 'hit'; def.stun = m.stun; def.hitLow = m.h === 'low';
    def.vel.set(t.x * m.push, 0, t.z * m.push);
  }
  def.move = null;
  if (m.aura) ringFx(att, att.ch.beast.aura);
}
function g0(f) { return f.y < 0.05; }

function damage(def, att, amt) {
  def.hp = Math.max(0, def.hp - amt);
  // recoverable (red) part for Beast regeneration
  def.red = Math.max(def.hp, def.red - amt * 0.45);
  att.gauge = Math.min(100, att.gauge + amt * (att.beast ? 0.3 : 1.25));
  if (def.beast) def.gauge = Math.max(0, def.gauge - amt * 1.4);
  else def.gauge = Math.min(100, def.gauge + amt * 0.6);
}

function pushApart() {
  const [a, b] = fighters;
  const d = b.pos.clone().sub(a.pos); d.y = 0;
  const l = d.length();
  const min = 0.52 * Math.max(a.model.root.scale.x, b.model.root.scale.x);
  if (l < min && Math.abs(a.y - b.y) < 0.9) {
    const n = l > 1e-4 ? d.multiplyScalar(1 / l) : new THREE.Vector3(1, 0, 0);
    const push = (min - l) / 2;
    a.pos.addScaledVector(n, -push); b.pos.addScaledVector(n, push);
  }
}

// ---------------------------------------------------------------------------
// Visual update (pose + transforms)
// ---------------------------------------------------------------------------
function poseFor(f) {
  const t = frame;
  switch (f.state) {
    case 'attack': return sampleAnim(ANIMS[f.move.anim], f.moveT);
    case 'walk': { const k = (Math.sin(f.walkPh) + 1) / 2; return lerpPose(POSES.walkA, POSES.walkB, k); }
    case 'side': return lerpPose(STANCE, POSES.sideA, 0.5 + 0.5 * Math.sin(t * 0.5));
    case 'crouch': return POSES.crouch;
    case 'block': return f.crouchBlock ? POSES.cblock : POSES.block;
    case 'blockstun': return f.crouchBlock ? POSES.cblock : POSES.block;
    case 'jump': return POSES.jump;
    case 'hit': return f.hitLow ? POSES.hitLow : POSES.hit;
    case 'air': case 'thrown': return POSES.air;
    case 'down': case 'ko': return POSES.down;
    case 'getup': return lerpPose(POSES.down, POSES.getup, Math.min(1, f.t / 12));
    case 'transform': return POSES.transform;
    case 'win': return f.t % 120 < 60 ? POSES.win : lerpPose(POSES.win, POSES.taunt, 0.6);
    default: {
      // breathing guard
      const b = Math.sin(t * 0.08 + f.idx) * 0.5 + 0.5;
      return lerpPose(STANCE, { ...STANCE, y: -0.09, shL: [-1.1, 0, -0.25], shR: [-0.8, 0, 0.35] }, b);
    }
  }
}

function renderFighter(f) {
  const target = poseFor(f);
  // smooth state transitions
  if (f.state !== f.lastState) { f.poseFrom = f.pose; f.blend = 0; f.lastState = f.state; }
  f.blend = Math.min(1, f.blend + (f.state === 'attack' ? 0.5 : 0.22));
  f.pose = f.blend < 1 ? lerpPose(f.poseFrom, target, ease(f.blend)) : target;
  const extra = { lean: 0, roll: 0 };
  if (f.state === 'air' || f.state === 'thrown') extra.lean = -0.6 - Math.min(1, f.t / 30) * 0.6;
  applyPose(f.model, f.pose, extra);
  const root = f.model.root;
  root.position.set(f.pos.x, f.y, f.pos.z);
  f.yaw = Math.atan2(f.facing.x, f.facing.z);
  root.rotation.y = f.yaw;
  // beast extras
  const bu = f.model.beast.userData;
  if (f.beast && bu.tail) bu.tail.forEach((s, i) => { s.rotation.x = 0.25 + Math.sin(frame * 0.12 - i * 0.6) * 0.12; s.rotation.y = Math.sin(frame * 0.07 - i * 0.5) * 0.25; });
  if (f.beast && bu.aura) { bu.aura.material.opacity = 0.32 + Math.sin(frame * 0.15) * 0.12; bu.ring.rotation.z += 0.03; bu.ring.scale.setScalar(1 + Math.sin(frame * 0.1) * 0.08); }
  // transform glow
  const glow = f.state === 'transform' ? Math.sin(Math.min(1, f.t / 44) * Math.PI) : (f.hitFlash || 0);
  if (glow !== f.lastGlow) {
    root.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) { o.material.emissive.set(f.state === 'transform' ? '#ffcc55' : '#ff3322'); o.material.emissiveIntensity = glow * 0.9; } });
    f.lastGlow = glow;
  }
}

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------
function spark(def, color, size) {
  if (!GLOW) GLOW = glowTex();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.position.set(def.pos.x, def.y + 1.25, def.pos.z);
  s.scale.setScalar(0.3 * size);
  scene.add(s);
  fx.push({ o: s, t: 0, life: 14, grow: 1.1 * size });
  def.hitFlash = 0.8;
}
function flashFx(pos, color, size) {
  if (!GLOW) GLOW = glowTex();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.position.set(pos.x, 1.0, pos.z);
  s.scale.setScalar(1);
  scene.add(s);
  fx.push({ o: s, t: 0, life: 26, grow: 3.5 * size });
}
function ringFx(att, color) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 32), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set(att.pos.x + att.facing.x * 0.8, 1.15, att.pos.z + att.facing.z * 0.8);
  m.lookAt(m.position.clone().add(att.facing));
  scene.add(m);
  fx.push({ o: m, t: 0, life: 20, grow: 4 });
}
function dust(pos) {
  if (!GLOW) GLOW = glowTex();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: '#c8b89a', transparent: true, opacity: 0.5, depthWrite: false }));
  s.position.set(pos.x, 0.15, pos.z);
  s.scale.set(0.6, 0.3, 1);
  scene.add(s);
  fx.push({ o: s, t: 0, life: 22, grow: 1.6, op: 0.5 });
}
function updateFx() {
  for (let i = fx.length - 1; i >= 0; i--) {
    const e = fx[i];
    e.t++;
    const k = e.t / e.life;
    const s = 1 + e.grow * k;
    if (!e.base) e.base = e.o.scale.clone();
    e.o.scale.set(e.base.x * s, e.base.y * s, e.base.z * s);
    e.o.material.opacity = (1 - k) * (e.op ?? 1);
    if (e.t >= e.life) { scene.remove(e.o); e.o.material.dispose(); if (e.o.geometry && !e.o.isSprite) e.o.geometry.dispose(); fx.splice(i, 1); }
  }
  for (const f of fighters) if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - 0.08);
}

// ---------------------------------------------------------------------------
// Camera: side-on to the fight axis, keeps both in frame, follows circling
// ---------------------------------------------------------------------------
function updateCamera(dt, instant) {
  const [a, b] = fighters;
  const mid = a.pos.clone().add(b.pos).multiplyScalar(0.5);
  const axis = b.pos.clone().sub(a.pos); axis.y = 0;
  const sep = axis.length();
  axis.normalize();
  let n = new THREE.Vector3(-axis.z, 0, axis.x);
  // stay on the same side as before (no flipping when they circle)
  const cur = cam.pos.clone().sub(mid); cur.y = 0;
  if (n.dot(cur) < 0) n.negate();
  let distC = clamp(3.1 + sep * 0.85, 4.1, 8.5);
  let h = 1.4 + sep * 0.08;
  let tgt = mid.clone(); tgt.y = 1.0 + Math.max(a.y, b.y) * 0.4;
  const pos = mid.clone().addScaledVector(n, distC); pos.y = h;
  if (phase === 'intro') {
    // showcase each fighter's face, then sweep to the fight
    const who = phaseT < 90 ? a : phaseT < 180 ? b : null;
    if (who) {
      const fw = who.facing;
      const side = new THREE.Vector3(-fw.z, 0, fw.x);
      const k = (phaseT % 90) / 90;
      pos.copy(who.pos).addScaledVector(fw, 1.25 - k * 0.2).addScaledVector(side, 0.55 - k * 0.9); pos.y = 1.6;
      tgt.copy(who.pos); tgt.y = 1.55;
      instant = phaseT % 90 === 0;
    }
  } else if (phase === 'ko' || phase === 'matchEnd') {
    const w = fighters.find((f) => f.state === 'win') || a;
    const ang = phaseT * 0.006;
    pos.copy(w.pos).add(new THREE.Vector3(Math.sin(ang) * 2.6, 1.5, Math.cos(ang) * 2.6));
    tgt.copy(w.pos); tgt.y = 1.2;
  }
  const k = instant ? 1 : Math.min(1, dt * 5);
  cam.pos.lerp(pos, k);
  cam.target.lerp(tgt, k);
  if (debugCamFix) { cam.pos.set(...debugCamFix[0]); cam.target.set(...debugCamFix[1]); }
  if (S3) S3.setCameraOverride([cam.pos.x, cam.pos.y, cam.pos.z], [cam.target.x, cam.target.y, cam.target.z], [mid.x, mid.z]);
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
function buildUI(host) {
  const el = document.createElement('div');
  el.id = 'f3d-hud';
  el.innerHTML = `
    <div class="f3d-top">
      <div class="f3d-side l"><div class="f3d-name" id="f3d-n0"></div><div class="f3d-bar"><div class="f3d-red" id="f3d-r0"></div><div class="f3d-hp" id="f3d-h0"></div></div><div class="f3d-gauge"><div id="f3d-g0"></div></div><div class="f3d-pips" id="f3d-p0"></div></div>
      <div class="f3d-timer" id="f3d-timer">60</div>
      <div class="f3d-side r"><div class="f3d-name" id="f3d-n1"></div><div class="f3d-bar"><div class="f3d-red" id="f3d-r1"></div><div class="f3d-hp" id="f3d-h1"></div></div><div class="f3d-gauge"><div id="f3d-g1"></div></div><div class="f3d-pips" id="f3d-p1"></div></div>
    </div>
    <div class="f3d-combo l" id="f3d-c0"></div><div class="f3d-combo r" id="f3d-c1"></div>
    <div class="f3d-banner" id="f3d-banner"></div>
    <div class="f3d-help" id="f3d-help">A Punch &bull; S Kick &bull; A+S Throw &bull; X Beast (full gauge) / Beast attack &bull; &uarr; Jump &bull; &darr; Crouch &bull; &uarr;&uarr;/&darr;&darr; Sidestep &bull; &rarr;&rarr;/&larr;&larr; Dash &bull; hold &larr; Block &bull; &darr;+A/S Low &bull; &rarr;+A Elbow</div>
    <div class="f3d-menu hidden" id="f3d-menu">
      <div class="f3d-menu-title" id="f3d-menu-title"></div>
      <button class="arcade-btn primary" id="f3d-rematch">REMATCH</button>
      <button class="arcade-btn secondary" id="f3d-swap">SWAP FIGHTERS</button>
      <button class="arcade-btn secondary" id="f3d-quit">MAIN MENU</button>
    </div>
    <button class="f3d-exit" id="f3d-exit">EXIT</button>`;
  host.appendChild(el);
  const $ = (id) => el.querySelector('#' + id);
  $('f3d-exit').addEventListener('click', () => stop(true));
  $('f3d-quit').addEventListener('click', () => stop(true));
  $('f3d-rematch').addEventListener('click', () => restart(false));
  $('f3d-swap').addEventListener('click', () => restart(true));
  return { el, $ };
}
function updateUI() {
  const $ = ui.$;
  fighters.forEach((f, i) => {
    $('f3d-n' + i).textContent = f.beast ? f.ch.beast.name : f.ch.name + (f.cpu ? ' (CPU)' : '');
    $('f3d-h' + i).style.width = f.hp + '%';
    $('f3d-r' + i).style.width = f.red + '%';
    const g = $('f3d-g' + i);
    g.style.width = f.gauge + '%';
    g.className = f.beast ? 'beast' : f.gauge >= 100 ? 'full' : '';
    $('f3d-p' + i).innerHTML = '<span class="' + (f.wins > 0 ? 'on' : '') + '"></span><span class="' + (f.wins > 1 ? 'on' : '') + '"></span>';
    const c = $('f3d-c' + i);
    c.textContent = f.comboShow > 0 ? f.combo + ' HITS' : '';
  });
  $('f3d-timer').textContent = Math.ceil(timer);
}
function banner(text, cls = '') {
  const b = ui.$('f3d-banner');
  b.textContent = text;
  b.className = 'f3d-banner show ' + cls;
}
function hideBanner() { ui.$('f3d-banner').className = 'f3d-banner'; }

// ---------------------------------------------------------------------------
// Round flow
// ---------------------------------------------------------------------------
function resetRound() {
  fighters.forEach((f, i) => {
    f.pos.set(i === 0 ? -1.6 : 1.6, 0, 0);
    f.vel.set(0, 0, 0); f.vy = 0; f.y = 0;
    f.hp = 100; f.red = 100; f.state = 'idle'; f.move = null; f.combo = 0; f.comboShow = 0; f.invul = 0; f.invulSide = 0;
    if (f.beast) { f.beast = false; setBeastLook(f.model, false); }
    f.gauge = Math.max(f.gauge, 30);
    f.facing.copy(toOpp(f));
  });
  timer = 60; timerTick = 0;
}
function setPhase(p) { phase = p; phaseT = 0; }

function stepPhase() {
  phaseT++;
  const SFX = window.SoundFX;
  if (phase === 'intro') {
    if (phaseT === 1) banner(fighters[0].ch.full.toUpperCase(), 'name');
    if (phaseT === 90) banner(fighters[1].ch.full.toUpperCase(), 'name');
    if (phaseT >= 180) { setPhase('ready'); }
  } else if (phase === 'ready') {
    if (phaseT === 1) { banner('ROUND ' + round); SFX && SFX.playRoundAnnounce(round); }
    if (phaseT === 70) { banner('FIGHT!', 'fight'); SFX && SFX.playRoundStart(); }
    if (phaseT === 110) { hideBanner(); setPhase('fight'); }
  } else if (phase === 'fight') {
    if (++timerTick >= 60) { timerTick = 0; timer = Math.max(0, timer - 1); }
    const ko = fighters.find((f) => f.hp <= 0);
    if (ko || timer <= 0) {
      const loser = ko || (fighters[0].hp < fighters[1].hp ? fighters[0] : fighters[1].hp < fighters[0].hp ? fighters[1] : null);
      const winner = loser ? opp(loser) : null;
      if (loser) { loser.state = loser.y > 0.05 ? 'air' : 'ko'; if (loser.state === 'air') loser.koAfter = true; }
      if (winner) winner.wins++;
      banner(ko ? 'K.O.' : 'TIME', 'ko');
      SFX && (ko ? SFX.playKO() : null);
      slowmo = ko ? 50 : 0;
      setPhase('ko');
      roundWinner = winner;
    }
  } else if (phase === 'ko') {
    fighters.forEach((f) => { if (f.koAfter && f.state === 'down') { f.state = 'ko'; f.koAfter = false; } if (f.hp <= 0 && f.state === 'down') f.state = 'ko'; });
    if (phaseT === 80 && roundWinner) { roundWinner.state = 'win'; roundWinner.t = 0; banner(roundWinner.ch.full.toUpperCase() + ' WINS', 'name'); SFX && SFX.playWin(); }
    if (phaseT >= 200) {
      const champ = fighters.find((f) => f.wins >= 2);
      if (champ) { setPhase('matchEnd'); }
      else { round++; resetRound(); setPhase('ready'); }
    }
  } else if (phase === 'matchEnd') {
    if (phaseT === 1) {
      const champ = fighters.find((f) => f.wins >= 2);
      const you = !champ.cpu;
      ui.$('f3d-menu-title').textContent = you ? 'YOU WIN!' : 'YOU LOSE';
      ui.$('f3d-menu').classList.remove('hidden');
      hideBanner();
      SFX && (you ? SFX.playWin() : SFX.playLose && SFX.playLose());
    }
  }
}
let roundWinner = null;

let frozen = false;
function simStep() {
  if (frozen) return;
  if (hitstop > 0) { hitstop--; return; }
  if (slowmo > 0) { slowmo--; if (slowmo % 3) return; }
  frame++;
  stepPhase();
  const inputs = fighters.map((f) => (phase === 'fight' ? readInput(f) : { fwd: 0 }));
  fighters.forEach((f, i) => updateFighter(f, inputs[i]));
  pushApart();
  keysPressed.clear();
}

function tick(now) {
  if (!active) return;
  rafId = requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - lastT) / 1000 || 0.016);
  lastT = now;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 4) { simStep(); acc -= STEP; n++; }
  fighters.forEach(renderFighter);
  updateFx();
  updateCamera(dt, false);
  updateUI();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyS', 'KeyX', 'Space'];
function onKeyDown(e) {
  if (!active) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  if (e.code === 'Escape') { stop(true); e.preventDefault(); return; }
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
  if (!keysDown.has(e.code)) keysPressed.add(e.code);
  keysDown.add(e.code);
}
function onKeyUp(e) { keysDown.delete(e.code); }
// Touch controls feed the engine's key set; mirror it so the D-pad and buttons work here too
function pollShared() {
  if (!inputSource) return;
  for (const c of GAME_KEYS) {
    const held = inputSource.has(c);
    const was = pollShared.prev.has(c);
    if (held && !was) { keysPressed.add(c); keysDown.add(c); }
    if (!held && was) keysDown.delete(c);
  }
  pollShared.prev = new Set([...inputSource].filter((c) => GAME_KEYS.includes(c)));
}
pollShared.prev = new Set();

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
async function start(options = {}) {
  S3 = window.Stage3D;
  if (!S3 || !S3.scene) throw new Error('3D stage not ready');
  cfg = { p1: options.p1 || 'vickey', p2: options.p2 || 'beemal', stage: options.stage ?? 0 };
  onExit = options.onExit || null;
  inputSource = options.keys || null;
  scene = S3.scene;
  if (S3.currentIndex !== cfg.stage) await S3.load(cfg.stage);
  S3.setMode('fight');
  S3.setFighters && S3.setFighters(null);
  const host = options.host || document.getElementById('arcade-frame');
  if (!ui) ui = buildUI(host);
  ui.el.classList.remove('hidden');
  ui.$('f3d-menu').classList.add('hidden');
  const [m1, m2] = await Promise.all([buildModel(CHARS[cfg.p1]), buildModel(CHARS[cfg.p2])]);
  fighters = [makeFighter(m1, CHARS[cfg.p1], 0, false), makeFighter(m2, CHARS[cfg.p2], 1, true)];
  fighters.forEach((f) => scene.add(f.model.root));
  round = 1;
  resetRound();
  cam.pos.set(0, 1.6, 6); cam.target.set(0, 1, 0);
  active = true;
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  lastT = performance.now(); acc = 0;
  setPhase('intro');
  window.SoundFX && window.SoundFX.startBattleBGM && window.SoundFX.startBattleBGM();
  rafId = requestAnimationFrame(tick);
  pollTimer = setInterval(pollShared, 8);
}
let pollTimer = 0;

function cleanupFighters() {
  fighters.forEach((f) => {
    scene.remove(f.model.root);
    f.model.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } });
  });
  fighters = [];
  fx.splice(0).forEach((e) => scene.remove(e.o));
}

function restart(swap) {
  const c = { ...cfg, onExit, keys: inputSource };
  if (swap) { const t = c.p1; c.p1 = c.p2; c.p2 = t; }
  active = false;
  cancelAnimationFrame(rafId);
  clearInterval(pollTimer);
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
  cleanupFighters();
  start(c);
}

function stop(toMenu) {
  if (!active && !fighters.length) return;
  active = false;
  cancelAnimationFrame(rafId);
  clearInterval(pollTimer);
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
  keysDown.clear(); keysPressed.clear();
  cleanupFighters();
  if (ui) ui.el.classList.add('hidden');
  if (S3) S3.setCameraOverride(null);
  if (toMenu && onExit) onExit();
}

window.Fight3D = {
  start, stop, get active() { return active; },
  characters: Object.keys(CHARS).map((k) => ({ id: k, name: CHARS[k].full })),
  debugState() { return { phase, frame, fighters: fighters.map((f) => ({ state: f.state, hp: Math.round(f.hp), x: +f.pos.x.toFixed(2), z: +f.pos.z.toFixed(2), beast: f.beast, gauge: Math.round(f.gauge) })) }; },
  debugCam(pos, target) { debugCamFix = pos ? [pos, target] : null; },
  debugPose(i, state) { const f = fighters[i]; if (f) { f.state = state; f.t = 0; } },
  debugBeast(i) { const f = fighters[i]; if (f) { f.beast = true; f.gauge = 100; setBeastLook(f.model, true); } },
  debugFreeze(on) { frozen = on; },
  debugCpu(on) { cpuOff = !on; },
  debugPlace(d) { fighters[0].pos.set(-d / 2, 0, 0); fighters[1].pos.set(d / 2, 0, 0); },
  debugReset() { resetRound(); fighters.forEach((f) => { f.facing.copy(toOpp(f)); renderFighter(f); }); },
  debugSkip() { if (phase === 'intro' || phase === 'ready') { hideBanner(); setPhase('fight'); } }
};
