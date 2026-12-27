// What is on every panel of Sumit's story: [width, height, colour grading, drawing] (sizes = the page layouts in
// story-data.js x 1.25). 'src/pNN.png' = the prologue movie at NN seconds (grab_frames.swift).
const Z = 1.25, z = (l) => l.map(([w, h]) => [Math.round(w * Z), Math.round(h * Z)]);
const A = z([[980, 450], [510, 828], [980, 348]]), B = z([[520, 828], [970, 400], [970, 398]]), C = z([[740, 420], [750, 420], [1520, 378]]), S = z([[1200, 600]]);
const NEON = { lo: '#080a18', hi: '#ffe6c4', sat: 0.8, tone: 0.24, con: 1.28, gain: 0.98, r: 3, ink: 0.7 };
const WARM = { lo: '#120a08', hi: '#f6dcae', sat: 0.75, tone: 0.32, con: 1.15, r: 3 };
const COLD = { lo: '#070d1a', hi: '#dfe6ea', sat: 0.65, tone: 0.32, con: 1.1, gain: 1.2, r: 3 };
const RED = { lo: '#12050a', hi: '#ffcfa8', sat: 0.85, tone: 0.28, con: 1.2, r: 3 };
// a samosa: a fat crimped triangle of pastry, x middle, y bottom, s = width
const samosa = (k, x, y, s) => {
  const c = k.c, h = s * 0.8; c.save(); c.translate(x, y);
  c.save(); c.filter = 'blur(14px)'; c.globalAlpha = 0.75; c.fillStyle = '#000'; c.beginPath(); c.ellipse(s * 0.06, 0, s * 0.62, s * 0.09, 0, 0, 7); c.fill(); c.restore();
  const body = () => { c.beginPath(); c.moveTo(-s * 0.5, -s * 0.03); c.quadraticCurveTo(-s * 0.36, -h * 0.55, -s * 0.03, -h); c.quadraticCurveTo(s * 0.07, -h * 1.03, s * 0.13, -h * 0.9); c.quadraticCurveTo(s * 0.42, -h * 0.5, s * 0.53, -s * 0.06); c.quadraticCurveTo(s * 0.1, s * 0.09, -s * 0.5, -s * 0.03); c.closePath(); };
  const g = c.createLinearGradient(-s / 2, -h, s / 2, 0); g.addColorStop(0, '#ffd98a'); g.addColorStop(0.35, '#dd9238'); g.addColorStop(0.7, '#a9581c'); g.addColorStop(1, '#4a200a'); c.fillStyle = g; body(); c.fill();
  c.save(); body(); c.clip();
  c.fillStyle = 'rgba(70,26,6,.55)'; c.beginPath(); c.moveTo(s * 0.13, -h); c.quadraticCurveTo(s * 0.1, -h * 0.4, s * 0.24, s * 0.1); c.lineTo(s * 0.7, s * 0.1); c.lineTo(s * 0.6, -h); c.fill();
  for (let i = 0; i < 46; i++) { c.fillStyle = i % 3 ? 'rgba(80,32,8,.4)' : 'rgba(255,226,150,.5)'; c.beginPath(); c.ellipse(k.rr(-s * 0.5, s * 0.5), k.rr(-h, 0), k.rr(2, s * 0.032), k.rr(2, s * 0.02), k.rr(0, 3), 0, 7); c.fill(); }
  c.restore();
  c.strokeStyle = '#ffe2a0'; c.lineWidth = s * 0.018; c.globalAlpha = 0.7; c.beginPath(); c.moveTo(-s * 0.46, -s * 0.07); c.quadraticCurveTo(-s * 0.33, -h * 0.55, -s * 0.03, -h * 0.97); c.stroke();
  c.globalAlpha = 0.8; for (let i = 0; i < 13; i++) { const t = i / 12, X = -s * 0.46 + t * s * 0.94, Y = -s * 0.025 + Math.sin(t * Math.PI) * s * 0.03; c.strokeStyle = '#5a280c'; c.lineWidth = s * 0.012; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + s * 0.02, Y - s * 0.07); c.stroke(); }
  c.restore();
};
const steam = (k, x, y, n = 7) => { const c = k.c; c.save(); c.filter = 'blur(9px)'; c.strokeStyle = '#fff2dc'; for (let i = 0; i < n; i++) { const X = x + k.rr(-60, 60); c.globalAlpha = k.rr(0.08, 0.24); c.lineWidth = k.rr(8, 20); c.beginPath(); c.moveTo(X, y); c.bezierCurveTo(X + 50, y - 90, X - 60, y - 170, X + k.rr(-30, 50), y - k.rr(230, 330)); c.stroke(); } c.restore(); };
// the register: an open book in perspective, red lines of handwriting that run
const book = (k, x, y, w, drip = 1) => {
  const c = k.c, h = w * 0.62; c.save(); c.translate(x, y); c.rotate(-0.07);
  c.shadowColor = '#000'; c.shadowBlur = 50; c.shadowOffsetY = 26; c.fillStyle = '#4c0d10'; c.fillRect(-w / 2 - 16, -h / 2 - 12, w + 32, h + 26); c.shadowColor = 'transparent';
  for (const s of [-1, 1]) { const g = c.createLinearGradient(0, 0, s * w / 2, 0); g.addColorStop(0, '#7d6747'); g.addColorStop(0.16, '#d9c6a0'); g.addColorStop(1, '#bda67c'); c.fillStyle = g; c.beginPath(); c.moveTo(0, -h / 2 + 10); c.quadraticCurveTo(s * w * 0.2, -h / 2 - 12, s * w / 2, -h / 2); c.lineTo(s * w / 2, h / 2); c.quadraticCurveTo(s * w * 0.2, h / 2 - 12, 0, h / 2 + 8); c.fill(); }
  // the class, by nickname
  const names = ['Tiger', 'Ant', 'Mole', 'Mouse', 'Cat', 'Elephant', 'Rooster', 'Billaa', 'Saadhu', 'Monkey', 'Bee', 'Hippo', 'Rooster II', 'Kangaroo', 'Falcon'];
  c.textBaseline = 'alphabetic'; c.lineCap = 'round';
  names.forEach((n, i) => {
    const left = i < 8, Y = -h * 0.36 + (left ? i : i - 8) * h * 0.107, X = left ? -w * 0.44 : w * 0.06;
    c.font = `italic 700 ${h * 0.088}px "Snell Roundhand", "Bradley Hand", cursive`; c.fillStyle = '#a00a14'; c.save(); c.translate(X, Y); c.rotate(k.rr(-0.02, 0.02)); c.fillText(n, 0, 0); const tw = c.measureText(n).width; c.restore();
    if (drip && i % 2) { const dx = X + tw * k.rr(0.3, 0.9), D = h * k.rr(0.05, 0.13); c.strokeStyle = '#a00a14'; c.lineWidth = w * 0.005; c.beginPath(); c.moveTo(dx, Y); c.lineTo(dx, Y + D); c.stroke(); c.beginPath(); c.arc(dx, Y + D, w * 0.0055, 0, 7); c.fill(); }
  });
  c.restore();
};
export const PANELS = {
  op1: [...A[0], NEON, async (k) => { await k.pic('src/p53.png', { cut: [0, 0.04, 1, 0.86] }); k.rain(260, 0.4, 60); }],
  op2: [...A[1], NEON, async (k) => { await k.pic('src/p56.png', { cut: [0.2, 0, 0.46, 1], filter: 'brightness(1.08)' }); k.smoke(8, k.H * 0.7, k.H, '#c8b8c8', 0.18); k.rain(200, 0.4, 64); k.grad([[0.62, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.75)']]); }],
  op3: [...A[2], { ...NEON, con: 1.2, gain: 1.05 }, async (k) => { await k.pic('src/p59.png', { cut: [0.3, 0.03, 0.62, 0.36] }); k.blinds(0.3, 90, -0.1, 0.3); k.grad([[0, 'rgba(0,0,0,.45)'], [0.25, 'rgba(0,0,0,0)'], [0.6, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.8)']], 1, 'source-over', 0, 0, k.W, 0); }],
  op4: [...B[0], { ...WARM, gain: 1.25 }, async (k) => {
    k.grad([[0, '#0c0705'], [0.55, '#2c170c'], [0.68, '#3a2010'], [0.69, '#5c3417'], [1, '#1c0d06']]); const c = k.c, W = k.W, H = k.H;
    for (let i = 0; i < 7; i++) { c.fillStyle = `rgba(0,0,0,${k.rr(0.15, 0.4)})`; c.fillRect(0, H * 0.7 + i * H * 0.045, W, 3); }
    k.cone(W * 0.5, -30, 0, 44, W * 0.5, H * 0.86, '#ffd890', 0.75); k.light(W * 0.5, H * 0.78, W * 0.62, '#ffb860', 0.75, 'screen', 0.34);
    c.fillStyle = '#e8dcc0'; c.save(); c.shadowColor = '#000'; c.shadowBlur = 26; c.beginPath(); c.ellipse(W * 0.5, H * 0.79, W * 0.38, H * 0.05, 0, 0, 7); c.fill(); c.restore(); c.fillStyle = '#c4b48e'; c.beginPath(); c.ellipse(W * 0.5, H * 0.788, W * 0.29, H * 0.035, 0, 0, 7); c.fill();
    samosa(k, W * 0.5, H * 0.795, W * 0.46); steam(k, W * 0.5, H * 0.58); }],
  op5: [...B[1], { ...WARM, con: 1.3, gain: 1.3 }, async (k) => {
    const c = k.c, W = k.W, H = k.H; k.grad([[0, '#1a1410'], [1, '#080504']]); c.fillStyle = '#5a3a1c'; c.fillRect(W * 0.1, H * 0.03, W * 0.8, H * 0.66); c.fillStyle = '#1d3a30'; c.fillRect(W * 0.115, H * 0.055, W * 0.77, H * 0.61); k.light(W * 0.55, H * 0.3, W * 0.42, '#7aa890', 0.6);
    c.save(); c.strokeStyle = '#f4f1e2'; c.lineWidth = 7; c.lineCap = c.lineJoin = 'round'; c.globalAlpha = 0.92; c.translate(W * 0.6, H * 0.42); const s = H / 500; c.scale(s, s);
    for (let j = 0; j < 2; j++) { c.beginPath(); c.ellipse(k.rr(-2, 2), 0, 120, 74, 0, 0, 7); c.moveTo(-54, -66); c.arc(-66, -98, 36, 1.2, 6.9); c.moveTo(6, -76); c.arc(12, -108, 34, 1.9, 7.4); c.moveTo(118, 4); c.bezierCurveTo(210, -10, 180, 70, 262, 34); for (const d of [-14, 2, 18]) { c.moveTo(-108, 8); c.lineTo(-178, d); } c.stroke(); }
    c.fillStyle = '#f4f1e2'; c.beginPath(); c.arc(-72, -14, 8, 0, 7); c.arc(-122, 8, 10, 0, 7); c.fill(); c.restore();
    k.crowd(H * 0.74, H * 1.02, '#1c100a', '#050302', 40); k.light(W * 0.1, H * 0.2, 420, '#ffb45a', 0.4); }],
  op6: [...B[2], { ...NEON, gain: 1.12 }, async (k) => { await k.pic('src/p52.2.png', { cut: [0.14, 0.1, 0.86, 0.72], filter: 'brightness(1.1)' }); k.rain(180, 0.35, 56); }],
  op7: [...C[0], { ...WARM, gain: 1.35 }, async (k) => { await k.pic('src/p21.5.png', { cut: [0.24, 0.5, 0.5, 0.39] }); k.light(k.W * 0.46, k.H * 0.4, 300, '#ffc060', 0.35); }],
  op8: [...C[1], { ...COLD, hi: '#f2dcb4' }, async (k) => { await k.pic('src/p13.png', { cut: [0.12, 0, 0.8, 0.94] }); k.rain(130, 0.3, 50); }],
  op9: [...C[2], { ...NEON, r: 4, con: 1.1 }, async (k) => { await k.pic('src/p61.1.png', { cut: [0, 0.02, 1, 0.5] }); k.light(k.W * 0.485, k.H * 0.48, 420, '#ffb030', 0.35); k.splat(60, '#ffb040', k.W * 0.5, k.H * 0.5, 700); k.rain(160, 0.3, 60); }],
  door1: [...C[0], { ...COLD, hi: '#f6d8a8', sat: 0.8 }, async (k) => { await k.pic('src/p19.png', { cut: [0.02, 0.02, 0.96, 0.96] }); }],
  door2: [...C[1], { ...RED, gain: 1.05 }, async (k) => { await k.pic('src/p33.png', { cut: [0, 0.06, 0.58, 0.6] }); k.fill('#c05a30', 0.3, 'multiply'); k.grad([[0.6, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.6)']]); }],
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
  end1: [...A[0], { ...WARM, gain: 1.05 }, async (k) => { await k.pic('src/p30.png', { cut: [0.05, 0.12, 0.92, 0.75] }); k.fill('#e09050', 0.25, 'multiply'); }],
  end2: [...A[1], { ...RED, gain: 1.3 }, async (k) => { const W = k.W, H = k.H; k.grad([[0, '#0a0405'], [0.5, '#2c1412'], [1, '#080304']]); k.cone(W * 0.5, -30, 0, 60, W * 0.6, H * 0.7, '#ffc890', 0.5); k.light(W * 0.5, H * 0.42, W * 0.8, '#c05030', 0.6); book(k, W * 0.5, H * 0.4, W * 0.88); k.splat(60, '#a00c14', W * 0.6, H * 0.62, 260); }],
  end3: [...A[2], COLD, async (k) => { await k.pic('src/p125.5.png', { cut: [0.2, 0.1, 0.7, 0.44], filter: 'brightness(1.25)' }); }],
  end4: [...C[0], { ...NEON, hi: '#ffe0b0' }, async (k) => { await k.pic('src/p57.2.png', { cut: [0.12, 0, 0.72, 0.8] }); k.rain(150, 0.35, 56); }],
  end5: [...C[1], { ...WARM, gain: 1.45, con: 1 }, async (k) => {
    const c = k.c, W = k.W, H = k.H; k.grad([[0, '#7a4a20'], [0.6, '#c8873c'], [0.66, '#5a3214'], [0.67, '#8a5426'], [1, '#3a1c0a']]); k.light(W * 0.95, H * 0.1, W * 0.8, '#fff0c0', 0.85);
    for (let i = 0; i < 4; i++) k.poly([[W * (0.98 - i * 0.12), -10], [W * (1.04 - i * 0.12), -10], [W * (0.6 - i * 0.14), H], [W * (0.48 - i * 0.14), H]], '#ffe8b0', 0.13, 12);
    c.fillStyle = '#f2ead4'; c.save(); c.shadowColor = '#200c04'; c.shadowBlur = 24; c.beginPath(); c.ellipse(W * 0.6, H * 0.85, W * 0.24, H * 0.065, 0, 0, 7); c.fill(); c.restore(); samosa(k, W * 0.6, H * 0.86, W * 0.29); steam(k, W * 0.6, H * 0.55, 5); }],
  end6: [...C[2], { ...RED, r: 4, sat: 0.75, gain: 1.2 }, async (k) => {
    const W = k.W, H = k.H; await k.pic('src/p19.png', { cut: [0.05, 0.25, 0.95, 0.42], filter: 'blur(3px)' }); k.fill('#e07838', 0.5, 'multiply'); k.light(W * 0.52, H * 0.55, W * 0.4, '#ffb45a', 0.75);
    await k.fig('assets/sprites/sumit_beast.webp', W * 0.6, H * 1.62, H * 1.6, { sil: '#2a0c08', a: 0.8, filter: 'blur(4px)' });
    await k.fig('assets/sprites/sumit_human.webp', W * 0.44, H * 1.5, H * 1.4, { shade: 0.12, tint: '#1a0806', rim: [['#ffd08a', -1]], rimw: 7 }); k.splat(50, '#ffc060', W * 0.5, H * 0.5, 800); }],
  end7: [...S[0], { ...RED, gain: 1.2 }, async (k) => { const W = k.W, H = k.H; k.grad([[0, '#070203'], [1, '#1c0608']]); k.light(W * 0.5, H * 0.4, W * 0.5, '#8a2018', 0.8); k.cone(W * 0.85, -30, -W * 0.3, 50, 420, H, '#a8b8e0', 0.35); book(k, W * 0.52, H * 0.45, W * 0.62); k.smoke(9, H * 0.75, H, '#501014', 0.4); }]
};
// the artwork that unlocks: not painted, only sharpened, lit and enlarged  [frame, width]
export const ART = { unlock: ['p32.2.png', 1920] };
