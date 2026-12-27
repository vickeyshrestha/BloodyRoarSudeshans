// The panels every story shares (assets/story/shared): the letter goes out, the last door, the principal, the register.
import { A, C, S, book } from './scenes.mjs';
const NEON = { lo: '#080a18', hi: '#ffe6c4', sat: 0.8, tone: 0.24, con: 1.28, gain: 0.98, r: 3, ink: 0.7 };
const WARM = { lo: '#120a08', hi: '#f6dcae', sat: 0.75, tone: 0.32, con: 1.15, r: 3 };
const COLD = { lo: '#070d1a', hi: '#dfe6ea', sat: 0.65, tone: 0.32, con: 1.1, gain: 1.2, r: 3 };
const RED = { lo: '#12050a', hi: '#ffcfa8', sat: 0.85, tone: 0.28, con: 1.2, r: 3 };
export const PANELS = {
  op8: [...C[1], { ...COLD, hi: '#f2dcb4' }, async (k) => { await k.pic('src/p13.png', { cut: [0.12, 0, 0.8, 0.94] }); k.rain(130, 0.3, 50); }],
  door1: [...C[0], { ...COLD, hi: '#f6d8a8', sat: 0.8 }, async (k) => { await k.pic('src/p19.png', { cut: [0.02, 0.02, 0.96, 0.96] }); }],
  door3: [...C[2], { ...COLD, sat: 0.9, tone: 0.18, r: 4, gain: 1.3 }, async (k) => { await k.pic('src/p130.png', { cut: [0, 0.04, 1, 0.5] }); k.light(k.W * 0.47, k.H * 0.32, 520, '#8a50ff', 0.3); }],
  att1: [...A[0], { ...COLD, gain: 1.15 }, async (k) => {
    const c = k.c, W = k.W, H = k.H; k.grad([[0, '#060a14'], [0.7, '#142034'], [1, '#05070c']]); k.light(W * 0.55, H * 0.35, W * 0.42, '#6f8fc0', 0.55); k.cone(W * 0.95, -20, -W * 0.45, 60, 260, H * 1.1, '#a8c4f0', 0.4);
    c.save(); c.translate(W * 0.56, H * 0.08); c.rotate(0.2); c.fillStyle = '#2a1a10'; c.fillRect(-14, -90, 28, 120); const g = c.createLinearGradient(-150, 0, 160, 0); g.addColorStop(0, '#3a2208'); g.addColorStop(0.3, '#ffdf8a'); g.addColorStop(0.5, '#c0812a'); g.addColorStop(0.8, '#6a3f10'); g.addColorStop(1, '#e0a850'); c.fillStyle = g;
    c.beginPath(); c.moveTo(-44, 24); c.bezierCurveTo(-92, 60, -84, 220, -160, 300); c.quadraticCurveTo(0, 340, 160, 300); c.bezierCurveTo(84, 220, 92, 60, 44, 24); c.quadraticCurveTo(0, 0, -44, 24); c.fill(); c.strokeStyle = '#4a2c0a'; c.lineWidth = 7; for (const y of [250, 272]) { c.beginPath(); c.moveTo(-128, y); c.quadraticCurveTo(0, y + 34, 128, y); c.stroke(); } c.fillStyle = '#1c1208'; c.beginPath(); c.ellipse(0, 306, 156, 24, 0, 0, 7); c.fill(); c.fillStyle = '#a87830'; c.beginPath(); c.arc(-52, 330, 30, 0, 7); c.fill(); c.restore();
    for (const r of [280, 360, 450]) { c.save(); c.strokeStyle = '#cfe0ff'; c.globalAlpha = 0.16; c.lineWidth = 6; c.filter = 'blur(2px)'; for (const [a, b] of [[-0.5, 0.7], [2.5, 3.7]]) { c.beginPath(); c.arc(W * 0.54, H * 0.5, r, a, b); c.stroke(); } c.restore(); } k.smoke(8, H * 0.8, H, '#5a7090', 0.3); }],
  att2: [...A[1], { ...RED, gain: 1.15 }, async (k) => {
    const c = k.c, W = k.W, H = k.H; k.grad([[0, '#10060a'], [0.5, '#4a1018'], [1, '#080204']]); // a corridor
    const vx = W * 0.52, vy = H * 0.42; for (let i = 0; i < 6; i++) { const t = Math.pow(0.62, i), x0 = vx - W * 0.62 * t, x1 = vx + W * 0.62 * t, y0 = vy - H * 0.52 * t, y1 = vy + H * 0.62 * t; c.strokeStyle = `rgba(16,4,6,${0.95 - i * 0.1})`; c.lineWidth = 46 * t; c.strokeRect(x0, y0, x1 - x0, y1 - y0); }
    k.light(vx, vy, W * 0.6, '#ff4038', 0.7); k.light(vx, vy, W * 0.22, '#ffd0a0', 0.8);
await k.fig('assets/sprites/laxman_human_walk01.webp', W * 0.53, H * 0.82, H * 0.56, { shade: 0.86, tint: '#0a0204', rim: [['#ff7a5c', 1]], rimw: 9 });
    k.poly([[W * 0.38, H * 0.78], [W * 0.68, H * 0.78], [W * 1.05, H], [W * 0.02, H]], '#000', 0.8, 18); k.smoke(9, H * 0.72, H, '#7a1a1c', 0.35); }],
  att3: [...A[2], { ...RED, sat: 0.95, gain: 1.2 }, async (k) => { k.fill('#1a0408'); await k.pic('assets/Laxman.jpg', { cut: [0.12, 0.02, 0.62, 0.36], box: [k.W * 0.18, -k.H * 0.12, k.W * 0.62, k.H * 1.3] }); k.grad([[0, '#0a0204'], [0.22, 'rgba(10,2,4,.6)'], [0.4, 'rgba(0,0,0,0)'], [0.62, 'rgba(0,0,0,0)'], [0.82, '#0a0204']], 1, 'source-over', 0, 0, k.W, 0); k.light(k.W * 0.9, k.H * 0.5, 460, '#ff1c28', 0.3); }],
  end2: [...A[1], { ...RED, gain: 1.3 }, async (k) => { const W = k.W, H = k.H; k.grad([[0, '#0a0405'], [0.5, '#2c1412'], [1, '#080304']]); k.cone(W * 0.5, -30, 0, 60, W * 0.6, H * 0.7, '#ffc890', 0.5); k.light(W * 0.5, H * 0.42, W * 0.8, '#c05030', 0.6); book(k, W * 0.5, H * 0.4, W * 0.88); k.splat(60, '#a00c14', W * 0.6, H * 0.62, 260); }],
  end3: [...A[2], COLD, async (k) => { await k.pic('src/p125.5.png', { cut: [0.2, 0.1, 0.7, 0.44], filter: 'brightness(1.25)' }); }],
  end7: [...S[0], { ...RED, gain: 1.2 }, async (k) => { const W = k.W, H = k.H; k.grad([[0, '#070203'], [1, '#1c0608']]); k.light(W * 0.5, H * 0.4, W * 0.5, '#8a2018', 0.8); k.cone(W * 0.85, -30, -W * 0.3, 50, 420, H, '#a8b8e0', 0.35); book(k, W * 0.52, H * 0.45, W * 0.62); k.smoke(9, H * 0.75, H, '#501014', 0.4); }]
};
