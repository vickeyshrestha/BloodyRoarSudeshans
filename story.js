// The fighters' stories (story-data.js): a noir graphic novel player and the artwork unlock.
//  Story.play(id, part, { outcome, canLeave, onDone, carry })  painted panels appear one after the other, captions are read
//     aloud. Pages turn by themselves while the voice reads; NEXT (tap / Enter / Space / A / S / pad A, B, Start) goes
//     to the next caption at once, Left goes a page back. There is no way to skip a whole story (canLeave: Esc
//     closes it, only for the Gallery). The last caption waits for a press. Muted, or without a voice file,
//     every line stays long enough to be read.
//  Story.reveal(id, { quick, canLeave, onDone })  the gold-sealed letter is torn open and the artwork bursts through
//  Music: one track under the opening, the last door and the roll call, another under the ending and the artwork that follows it (MUSIC); it steps
//     back while a line is read.
//  Story.unlock(id, outcome) / Story.unlocked(id)  the ending and the artwork, kept on this device
(function () {
  'use strict';
  const root = document.getElementById('story-novel');
  const DATA = window.BR_STORIES;
  if (!root || !DATA) return;
  const V = '?v=20261226b', DIR = 'assets/story/', SAVE = 'br_stories';
  const LEVEL = { voice: 1.1, bed: 0.3, sfx: 0.65 };
  // the music of a part: [file, loudness while a line is read, loudness between the lines]
  const START = ['music_start', 0.11, 0.19];
  const MUSIC = { opening: START, door: START, attendance: START, ending: ['music_end', 0.085, 0.15] };
  const FX_FOR = { rain: 'rain', embers: 'embers', dust: 'dust' };
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const readingTime = (t) => Math.max(2.2, 1.1 + t.length * 0.058);
  const musicOff = () => { try { return SoundFX.isMuted() || !SoundFX.isMusicOn(); } catch { return false; } };
  const muted = () => { try { return SoundFX.isMuted(); } catch { return false; } };

  // ---- what is unlocked ----
  function saved() { try { return JSON.parse(localStorage.getItem(SAVE) || '{}') || {}; } catch { return {}; } }
  const RANK = { wet: 0, lost: 1, won: 2 };
  function unlock(id, outcome) {
    const s = saved(), had = s[id];
    if (!had || (RANK[outcome] || 0) > (RANK[had] || 0)) { s[id] = outcome; try { localStorage.setItem(SAVE, JSON.stringify(s)); } catch {} }
  }
  const unlocked = (id) => !!saved()[id] || !!(window.BRDev && window.BRDev.unlockAll);
  const outcomeOf = (id) => saved()[id] || 'wet';
  const has = (id, part) => !!(DATA.STORIES[id] && (!part || DATA.STORIES[id][part]));

  // ---- sound: its own small mixer, following the game's SFX switch ----
  let ctx = null;
  function audio() {
    if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; try { ctx = A ? new A() : null; } catch { ctx = null; } }
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  }
  const grab = (url) => fetch(DIR + url + V).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(url))));
  // the itch.io build keeps each fighter's voice lines in one file (scripts/build_itch.py): 4 bytes with the length of
  // the index, the index { name: [offset, length] }, then the lines
  const packs = new Map();
  function bytes(url) {
    const [id, name] = url.split('/');
    if (!window.BR_VOICE_PACKS || id === 'sfx') return grab(url);
    if (!packs.has(id)) packs.set(id, grab(id + '/voices.bin').catch((e) => { packs.delete(id); throw e; }));
    return packs.get(id).then((a) => {
      const n = new DataView(a).getUint32(0, true), at = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 4, n)))[name];
      if (!at) throw new Error(url);
      return a.slice(4 + n + at[0], 4 + n + at[0] + at[1]);
    });
  }
  function mixer() {
    const c = audio(), out = c && c.createGain(), files = new Map();
    if (out) { out.gain.value = muted() ? 0 : 1; out.connect(c.destination); }
    const m = {
      load(url) {
        if (!c) return Promise.resolve(null);
        if (!files.has(url)) files.set(url, bytes(url).then((a) => new Promise((ok, no) => c.decodeAudioData(a, ok, no))).catch(() => null));
        return files.get(url);
      },
      start(buf, gain, loop, fade) {
        if (!c || !buf) return null;
        const s = c.createBufferSource(), g = c.createGain();
        s.buffer = buf; s.loop = !!loop;
        g.gain.setValueAtTime(fade ? 0.0001 : gain, c.currentTime);
        if (fade) g.gain.linearRampToValueAtTime(gain, c.currentTime + fade);
        s.connect(g); g.connect(out); s.start();
        return s;
      },
      sfx(name, gain) { m.load(`sfx/${name}.m4a`).then((b) => !m.over && m.start(b, gain || LEVEL.sfx)); },
      close() {
        m.over = true;
        if (!out) return;
        out.gain.cancelScheduledValues(c.currentTime);
        out.gain.setValueAtTime(out.gain.value, c.currentTime);
        out.gain.linearRampToValueAtTime(0.0001, c.currentTime + 0.5);
        setTimeout(() => out.disconnect(), 700);
        files.clear();
      },
      sync() { if (out && !m.over) out.gain.value = muted() ? 0 : 1; }
    };
    return m;
  }
  // the music outlives a page: the ending hands it on to the artwork
  let song = null;
  function songOn(m, ready) {
    if (song && song.name === m[0]) return;
    songOff();
    const c = audio(); if (!c) return;
    const duck = c.createGain(), out = c.createGain(), me = song = { name: m[0], src: null, duck, out };
    duck.gain.value = m[2]; out.gain.value = 0.0001; duck.connect(out); out.connect(c.destination);
    const level = () => (musicOff() ? 0.0001 : 1);
    // (the pictures come first on a slow connection)
    Promise.resolve(ready).then(() => (song === me ? fetch(`${DIR}sfx/${m[0]}.m4a${V}`) : Promise.reject(new Error('over')))).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(m[0])))).then((a) => new Promise((ok, no) => c.decodeAudioData(a, ok, no))).then((b) => {
      if (song !== me) return;
      const s = me.src = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(duck); s.start();
      out.gain.setTargetAtTime(level(), c.currentTime, 0.7);
    }).catch(() => {});
    let was = level();
    me.watch = setInterval(() => { const v = level(); if (v !== was) { was = v; out.gain.setTargetAtTime(v, c.currentTime, 0.05); } }, 250);
    // quieter for the next `len` seconds
    me.under = (len) => { const g = duck.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(m[1], t, 0.12); g.setTargetAtTime(m[2], t + len, 0.45); };
    me.rise = () => { const g = duck.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(m[2], t, 0.45); };
  }
  function songOff() {
    const me = song; song = null;
    if (!me) return;
    clearInterval(me.watch);
    const g = me.out.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(0.0001, t, 0.3);
    setTimeout(() => { try { if (me.src) me.src.stop(); } catch {} me.out.disconnect(); }, 1700);
  }
  document.addEventListener('visibilitychange', () => { if (ctx && cur) { if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); } });

  // ---- weather and sparks over the page ----
  function weather(cv, kind, accent) {
    const g = cv.getContext('2d'); let W = 0, H = 0, raf = 0, last = 0; const ps = [];
    const R = (a, b) => a + Math.random() * (b - a);
    const size = () => { W = cv.width = Math.max(1, Math.round(cv.clientWidth * 0.75)); H = cv.height = Math.max(1, Math.round(cv.clientHeight * 0.75)); };
    const born = (p, fresh) => {
      p.x = R(-20, W + 20); p.t = R(0, 6);
      if (kind === 'rain') { p.y = fresh ? R(-H, H) : R(-80, -10); p.v = R(700, 1150); p.l = R(14, 34); p.a = R(0.08, 0.3); }
      else if (kind === 'dust') { p.y = R(0, H); p.v = R(-9, 9); p.r = R(0.7, 2.1); p.a = R(0.08, 0.35); }
      else { p.y = fresh ? R(0, H) : H + R(0, 40); p.v = -R(24, 95); p.r = R(0.8, 2.4); p.a = R(0.25, 0.9); }
      return p;
    };
    size(); window.addEventListener('resize', size);
    for (let i = 0, n = calm ? 0 : kind === 'rain' ? 90 : 46; i < n; i++) ps.push(born({}, true));
    const sparks = [];
    const draw = (now) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
      g.clearRect(0, 0, W, H);
      if (kind === 'rain') g.strokeStyle = '#cfe0f2'; else g.fillStyle = kind === 'dust' ? '#d8e0ee' : accent;
      for (const p of ps) {
        p.t += dt; g.globalAlpha = p.a;
        if (kind === 'rain') { p.y += p.v * dt; p.x -= p.v * dt * 0.18; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.l * 0.18, p.y + p.l); g.stroke(); if (p.y > H) born(p); }
        else { p.y += p.v * dt; p.x += Math.sin(p.t * 1.3) * 16 * dt; g.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(p.t * 5)); g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); if (p.y < -10 || p.y > H + 60) born(p); }
      }
      for (let i = sparks.length; i--;) {
        const s = sparks[i]; s.life -= dt; if (s.life <= 0) { sparks.splice(i, 1); continue; }
        s.vx *= 0.985; s.vy += 260 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
        g.globalAlpha = Math.min(1, s.life * 1.6); g.strokeStyle = s.c; g.lineWidth = s.w; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035); g.stroke();
      }
      g.lineWidth = 1; g.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return {
      burst(n) { if (calm) return; for (let i = 0; i < n; i++) { const a = R(0, 6.28), v = R(180, 1100); sparks.push({ x: W / 2, y: H / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, life: R(0.5, 1.7), w: R(1, 3.2), c: Math.random() < 0.35 ? '#fff4d0' : accent }); } },
      stop() { cancelAnimationFrame(raf); window.removeEventListener('resize', size); }
    };
  }

  const CLAWS = '<svg class="gn-claws" viewBox="0 0 400 225" preserveAspectRatio="none" aria-hidden="true"><path d="M70 -8 C96 60 74 140 22 236 C100 150 118 60 84 -8Z"/><path d="M168 -8 C192 64 168 146 112 238 C196 156 216 62 182 -8Z"/><path d="M266 -8 C290 64 264 146 208 238 C292 156 314 62 280 -8Z"/><path d="M362 -8 C384 60 360 140 306 234 C386 150 408 58 376 -8Z"/></svg>';

  // ---- pictures: a dropped download is asked for again, and a panel waits for its picture ----
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  function arrive(im, alive) {
    const src = im.getAttribute('src');
    return new Promise((ok) => {
      let tries = 0;
      const good = () => { im.closest('.gn-pic').classList.remove('gn-wait-pic'); ok(true); };
      const again = () => {
        if (!alive() || ++tries > 8) { ok(false); return; }
        setTimeout(() => { if (alive()) im.src = `${src}&r=${tries}`; }, Math.min(4000, 400 * tries));
      };
      im.addEventListener('load', good); im.addEventListener('error', again);
      if (im.complete) { if (im.naturalWidth) good(); else again(); }
    });
  }
  const early = new Set();
  // fetch a part's pictures ahead of time
  function preload(id, part) {
    const T = DATA.STORIES[id] && DATA.STORIES[id][part];
    if (!T || !T.pages || early.has(id + part)) return;
    early.add(id + part);
    T.pages.forEach((pg) => pg.panels.forEach((q) => { new Image().src = `${DIR}${q.img.includes('/') ? q.img : id + '/' + q.img}.webp${V}`; }));
  }

  // ---- one thing on the screen at a time ----
  let cur = null;   // { press(code), leave(), stop() }
  function openRoot(cls, accent, html) {
    if (cur) cur.stop();
    root.className = 'gn-root ' + cls;
    root.style.setProperty('--gn-accent', accent || '#ff9a2e');
    root.innerHTML = html;
    try { if (document.activeElement) document.activeElement.blur(); } catch {}
  }
  function closeRoot() {
    const el = root;
    cur = null;
    el.classList.add('gn-out');
    swallow();
    setTimeout(() => { if (!cur) { el.className = 'gn-root hidden'; el.innerHTML = ''; } }, 380);
  }
  // a key still held down from the last press must not fall through to the screen behind
  let guardUntil = 0;
  function swallow() { guardUntil = performance.now() + 700; }

  function play(id, part, o) {
    o = o || {};
    const S = DATA.STORIES[id], T = S && S[part];
    if (!T) { if (o.onDone) o.onDone(); return; }
    const mix = mixer();
    const outcome = o.outcome || 'wet';
    const steps = [];
    let n = 0;
    const pages = T.pages.map((pg, i) => `<div class="gn-page" data-page="${i}">` + pg.panels.map((q, j) => {
      const [x, y, w, h] = DATA.LAYOUTS[pg.layout][j];
      const splash = q.lines.some((l) => l.splash);
      const lines = q.lines.map((l) => {
        const k = n++, text = l.by ? l.by[outcome] || l.by.wet : l.text;
        steps.push({ page: i, panel: j, line: l, text, voice: `${id}/${part}_${String(k + 1).padStart(2, '0')}${l.by ? '_' + (l.by[outcome] ? outcome : 'wet') : ''}.m4a` });
        return `<div class="gn-line gn-${l.kind || 'think'} gn-${l.at}" data-n="${k}" style="--lw:${l.w}%">${esc(text)}</div>`;
      }).join('');
      return `<div class="gn-panel${h > w ? ' gn-high' : ''}${splash ? ' gn-splash' : ''}" data-p="${i}-${j}" style="--x:${x / 16}%;--y:${y / 9}%;--w:${w / 16}%;--h:${h / 9}%;--ar:${w / h}"><div class="gn-pic gn-wait-pic"><img src="${DIR}${q.img.includes('/') ? q.img : id + '/' + q.img}.webp${V}" alt="" draggable="false" decoding="async" style="--fx:${((DATA.FOCUS[id] || {})[q.img] ?? 50)}%"></div>${splash ? CLAWS : ''}${lines}</div>`;
    }).join('') + '</div>').join('');
    openRoot('gn-story', S.accent, `<div class="gn-shaker"><div class="gn-book">${pages}</div></div>
      <canvas class="gn-fx" aria-hidden="true"></canvas><div class="gn-flash" aria-hidden="true"></div>
      <div class="gn-title"><span>${esc(T.part)}</span><b>${esc(T.title)}</b><i></i></div>
      <div class="gn-bar">
        <div class="gn-pips" aria-hidden="true">${T.pages.length > 1 ? T.pages.map(() => '<i></i>').join('') : ''}</div>
        ${T.pages.length > 1 ? '<div class="gn-plate gn-prev" role="button" aria-label="Previous page"><span>&#9664;</span></div>' : ''}
        <div class="gn-plate gn-next" role="button" aria-label="Next"><span class="gn-next-t">NEXT</span><em>&#9654;</em></div>
        ${o.canLeave ? '<div class="gn-plate gn-leave" role="button" aria-label="Close"><span>CLOSE</span></div>' : ''}
      </div>`);
    const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
    const fx = weather($('.gn-fx'), FX_FOR[T.fx] || 'dust', S.accent);
    const pageEls = $$('.gn-page'), panels = $$('.gn-panel'), lineEls = $$('.gn-line'), pips = $$('.gn-pips i');
    const prev = $('.gn-prev'), nextT = $('.gn-next-t'), next = $('.gn-next'), shaker = $('.gn-shaker');
    const timers = new Set();
    let at = -1, token = 0, voice = null, over = false, splashed = new Set();
    const after = (s, f) => {
      const go = () => { timers.delete(h); if (document.hidden) { h = setTimeout(go, 400); timers.add(h); } else f(); };
      let h = setTimeout(go, s * 1000); timers.add(h);
    };
    const quiet = () => {
      token++;
      timers.forEach(clearTimeout); timers.clear();
      if (voice) { try { voice.stop(); } catch {} voice = null; }
    };
    const watch = setInterval(mix.sync, 250);
    const pics = panels.map((el) => arrive(el.querySelector('img'), () => !over)), waited = new Set();
    mix.load(`sfx/${T.bed}.m4a`).then((b) => !over && mix.start(b, MUSIC[part] ? LEVEL.bed * 0.6 : LEVEL.bed, true, 2.5));
    if (MUSIC[part]) songOn(MUSIC[part], Promise.race([Promise.all(pics), nap(12000)])); else songOff();

    function show(i) {
      quiet();
      // the caption is read over its picture, never over an empty frame (8 s at most)
      const pn = panels.findIndex((el) => el.dataset.p === `${steps[i].page}-${steps[i].panel}`);
      if (!waited.has(pn) && panels[pn].querySelector('.gn-wait-pic')) {
        const mine = token;
        root.classList.add('gn-loading');
        Promise.race([pics[pn], nap(8000)]).then(() => { waited.add(pn); if (!over && mine === token) show(i); });
        return;
      }
      root.classList.remove('gn-loading');
      const st = steps[i], mine = token, turned = at < 0 || steps[at].page !== st.page;
      at = i;
      $('.gn-title').classList.toggle('gn-gone', i > 0);
      pageEls.forEach((el, k) => el.classList.toggle('on', k === st.page));
      panels.forEach((el) => {
        const [pg, pn] = el.dataset.p.split('-').map(Number);
        el.classList.toggle('on', pg === st.page && pn <= st.panel);
        el.classList.toggle('now', pg === st.page && pn === st.panel);
      });
      lineEls.forEach((el, k) => { el.classList.toggle('on', k <= i); el.classList.toggle('now', k === i); });
      pips.forEach((el, k) => { el.classList.toggle('on', k <= st.page); });
      if (prev) prev.classList.toggle('off', st.page === 0);
      const last = i === steps.length - 1;
      nextT.textContent = last ? T.last || 'CONTINUE' : 'NEXT';
      next.classList.toggle('gn-wait', last);
      if (turned) splashed = new Set();
      if (st.line.splash && !splashed.has(i)) {
        splashed.add(i);
        shaker.classList.remove('gn-shake'); void shaker.offsetWidth; shaker.classList.add('gn-shake');
        const f = $('.gn-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
        fx.burst(70);
      }
      if (steps[i + 1]) mix.load(steps[i + 1].voice);
      const go = (gap) => { if (!last && mine === token) after(gap + (steps[i + 1].page !== st.page ? 0.9 : 0), () => show(i + 1)); };
      if (!ctx || ctx.state !== 'running' && i > 0 || muted()) { go(readingTime(st.text)); return; }
      const wait = st.line.sfx ? (st.line.wait || 0.4) : i === 0 ? 1.7 : 0.15;
      if (st.line.sfx) mix.load(`sfx/${st.line.sfx}.m4a`).then((b) => b && mine === token && mix.start(b, LEVEL.sfx));
      // a voice that takes too long to arrive is replaced by reading time
      const file = Promise.race([mix.load(st.voice), new Promise((r) => setTimeout(() => r(null), 5000))]);
      after(wait, () => file.then((b) => {
        if (mine !== token) return;
        voice = b && mix.start(b, LEVEL.voice);
        if (song) { if (voice) song.under(b.duration); else song.rise(); }
        go(voice ? b.duration + 0.55 : readingTime(st.text));   // by the clock: a sleeping sound system never 'ends'
      }));
    }
    function stop() {
      if (over) return;
      over = true;
      quiet(); clearInterval(watch); fx.stop(); mix.close();
      if (!o.carry) songOff();
    }
    function finish(left) { if (over) return; stop(); closeRoot(); if (o.onDone) o.onDone(!!left); if (o.carry && !cur) songOff(); }
    cur = {
      stop,
      press(code) {
        if (over) return;
        if (code === 'back') { const pg = steps[Math.max(0, at)].page; if (pg > 0) show(steps.findIndex((s) => s.page === pg - 1)); return; }
        if (code === 'leave') { if (o.canLeave) finish(true); return; }
        if (at < 0) return;
        if (at >= steps.length - 1) finish(); else show(at + 1);
      }
    };
    // the first page is painted before the lights come on (or after 5 s, whatever has arrived)
    const first = $$('.gn-page[data-page="0"] img').map((im) => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()));
    Promise.race([Promise.all(first), new Promise((r) => setTimeout(r, 5000))]).then(() => { if (!over) show(0); });
  }

  // ---- the artwork unlock ----
  function reveal(id, o) {
    o = o || {};
    const S = DATA.STORIES[id];
    if (!S || !S.art) { if (o.onDone) o.onDone(); return; }
    songOn(MUSIC.ending);
    const mix = mixer(), art = `${DIR}${id}/${S.art.img}.webp${V}`;
    const side = (c) => `<div class="ul-half ul-${c}"><div class="ul-paper"><div class="ul-flap"></div><div class="ul-to">${esc(S.art.sub.split(' ')[0])}</div></div><div class="ul-seal"><b>R</b></div></div>`;
    openRoot('ul-root', S.accent, `<div class="gn-shaker"><div class="ul-art"><div class="ul-back" style="background-image:url(${art})"></div><img src="${art}" alt="${esc(S.art.title)}" draggable="false"></div><div class="ul-rays"></div>
      <div class="ul-letter">${side('a')}${side('b')}</div>${CLAWS}</div>
      <canvas class="gn-fx" aria-hidden="true"></canvas><div class="gn-flash" aria-hidden="true"></div>
      <div class="ul-name"><span>${esc(S.art.sub)}</span><b>${esc(S.art.title)}</b></div>
      ${o.quick ? '' : '<div class="ul-stamp">ENDING UNLOCKED<small>GALLERY &bull; STORIES</small></div>'}
      <div class="gn-bar"><div class="gn-plate gn-next gn-wait" role="button"><span class="gn-next-t">${o.quick ? 'CLOSE' : 'CONTINUE'}</span><em>&#9654;</em></div></div>`);
    const fx = weather(root.querySelector('.gn-fx'), 'embers', S.accent), tilt = root.querySelector('.ul-art');
    const timers = []; let step = 0, over = false;
    const to = (n) => {
      if (over || n <= step) return;
      step = n; root.classList.add('ul-s' + n);
      if (n === 1) mix.sfx('hit', 0.7);
      if (n === 2) mix.sfx('crack', 0.8);
      if (n === 3) { if (!o.quick) mix.sfx('rip', 0.8); mix.sfx('boom', 0.9); fx.burst(o.quick ? 60 : 190); root.querySelector('.gn-flash').classList.add('go'); root.querySelector('.gn-shaker').classList.add('gn-shake'); }
      if (n === 4) mix.sfx('hit', 0.6);
      if (n === 5 && !o.quick) mix.sfx('hit', 0.8);
    };
    const run = () => { if (over) return; (o.quick ? [[3, 60], [4, 500], [5, 700]] : [[1, 150], [2, 1500], [3, 2350], [4, 3300], [5, 4100]]).forEach(([n, ms]) => timers.push(setTimeout(() => to(n), ms))); };
    const im = tilt.querySelector('img');
    Promise.race([im.decode ? im.decode().catch(() => {}) : Promise.resolve(), new Promise((r) => setTimeout(r, 4000))]).then(run);
    const move = (e) => { tilt.style.setProperty('--tx', ((e.clientX / innerWidth - 0.5) * -2).toFixed(3)); tilt.style.setProperty('--ty', ((e.clientY / innerHeight - 0.5) * -2).toFixed(3)); };
    if (!calm) root.addEventListener('pointermove', move);
    const watch = setInterval(mix.sync, 250);
    function stop() { if (over) return; over = true; timers.forEach(clearTimeout); clearInterval(watch); root.removeEventListener('pointermove', move); fx.stop(); mix.close(); songOff(); }
    cur = {
      stop,
      press(code) {
        if (over || code === 'back') return;
        if (step < 5 && code !== 'leave') { timers.forEach(clearTimeout); [3, 4, 5].forEach(to); return; }   // hurry it along
        if (step < 5 && !o.canLeave) return;
        stop(); closeRoot(); if (o.onDone) o.onDone();
      }
    };
  }

  // ---- input: keyboard here, controllers through Story.key (engine) ----
  const ACT = { Enter: 'next', NumpadEnter: 'next', Space: 'next', KeyA: 'next', KeyS: 'next', KeyX: 'next', ArrowRight: 'next', ArrowLeft: 'back', Escape: 'leave' };
  function key(code) { if (cur && ACT[code]) cur.press(ACT[code]); }
  window.addEventListener('keydown', (e) => {
    if (!cur && !(e.repeat && performance.now() < guardUntil)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!cur) guardUntil = performance.now() + 700;
    e.preventDefault(); e.stopImmediatePropagation();
    if (cur && !e.repeat) key(e.code || e.key);
  }, true);
  // (the game restarts its music on any tap: not from these)
  ['pointerdown', 'touchstart', 'mousedown'].forEach((t) => root.addEventListener(t, (e) => { e.stopPropagation(); if (cur) audio(); }, { passive: true }));
  root.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!cur) return;
    cur.press(e.target.closest('.gn-prev') ? 'back' : e.target.closest('.gn-leave') ? 'leave' : 'next');
  });

  window.Story = { has, play, reveal, preload, unlock, unlocked, outcomeOf, key, data: (id) => DATA.STORIES[id], get active() { return !!cur; } };
})();
