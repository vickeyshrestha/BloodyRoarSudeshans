// Native controller support (PC only): Xbox + PlayStation pads through the browser Gamepad API.
// - Each pad keeps its own held / just-pressed sets of the same codes the keyboard uses
//   (ArrowLeft.., KeyA punch, KeyS kick, KeyX beast, KeyD sidestep), so the engine can merge
//   them per player (1P: everything drives P1; 2P: each player owns one device).
// - Menu presses are reported as keyboard-style codes (A/Cross = Enter, B/Circle = Escape) with
//   auto-repeat on held directions.
// - While a pad is connected every on-screen <kbd> prompt is swapped for that pad's real glyphs.
const GamepadInput = (() => {
  const TOUCH_PRIMARY = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const enabled = !TOUCH_PRIMARY && typeof navigator.getGamepads === 'function';

  // Standard mapping: 0 A/Cross, 1 B/Circle, 2 X/Square, 3 Y/Triangle, 4 LB/L1, 5 RB/R1,
  // 6 LT/L2, 7 RT/R2, 8 View/Share, 9 Menu/Options, 12-15 D-pad up/down/left/right
  const FIGHT_MAP = { 0: 'KeyA', 1: 'KeyS', 2: 'KeyX', 3: 'KeyD', 4: 'KeyX', 5: 'KeyD', 6: 'KeyA', 7: 'KeyS' };
  const MENU_MAP = { 0: 'Enter', 1: 'Escape', 2: 'KeyR', 8: 'Escape' };
  const DIRS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const DPAD = { 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
  const STICK_DEAD = 0.5;
  const REPEAT_DELAY = 380;
  const REPEAT_RATE = 140;

  const pads = new Map(); // gamepad.index -> state
  const listeners = [];
  let lastSignature = '';

  function typeOf(id) {
    const s = id || '';
    if (/xbox|xinput|045e/i.test(s)) return 'xbox';
    // Sony vendor id 054c; DS4 reports itself as plain "Wireless Controller" on Windows/macOS
    return /054c|playstation|dualshock|dualsense|^wireless controller|ps[345]/i.test(s) ? 'ps' : 'xbox';
  }

  function stateFor(gp) {
    let s = pads.get(gp.index);
    if (!s || s.id !== gp.id) {
      s = {
        index: gp.index,
        id: gp.id,
        type: typeOf(gp.id),
        held: new Set(),
        just: new Set(),
        prevButtons: [],
        dirHeldSince: {},
        dirLastRepeat: {}
      };
      pads.set(gp.index, s);
    }
    return s;
  }

  function pressed(b) {
    return !!b && (b.pressed || b.value > 0.5);
  }

  // Called once per animation frame by the engine
  function poll(onMenu, onStart) {
    if (!enabled) return;
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    const seen = new Set();
    const now = performance.now();
    for (const gp of list) {
      if (!gp || !gp.connected) continue;
      seen.add(gp.index);
      const s = stateFor(gp);
      const btn = gp.buttons || [];
      const ax = gp.axes || [];
      const next = new Set();
      for (const k in FIGHT_MAP) if (pressed(btn[k])) next.add(FIGHT_MAP[k]);
      const dirs = new Set();
      for (const k in DPAD) if (pressed(btn[k])) dirs.add(DPAD[k]);
      const lx = ax[0] || 0, ly = ax[1] || 0;
      if (lx < -STICK_DEAD) dirs.add('ArrowLeft');
      if (lx > STICK_DEAD) dirs.add('ArrowRight');
      if (ly < -STICK_DEAD) dirs.add('ArrowUp');
      if (ly > STICK_DEAD) dirs.add('ArrowDown');
      dirs.forEach((d) => next.add(d));

      // fight codes: just-pressed accumulates until the engine's next simulation step consumes it
      next.forEach((c) => { if (!s.held.has(c)) s.just.add(c); });
      s.held = next;

      // menu presses (edge-triggered buttons, repeating directions)
      for (let i = 0; i < 16; i++) {
        const isDown = pressed(btn[i]);
        const was = !!s.prevButtons[i];
        s.prevButtons[i] = isDown;
        if (!isDown || was) continue;
        if (i === 9) { if (onStart) onStart(s.index); continue; }
        if (MENU_MAP[i] && onMenu) onMenu(MENU_MAP[i], s.index);
      }
      for (const d of DIRS) {
        if (dirs.has(d)) {
          if (!s.dirHeldSince[d]) {
            s.dirHeldSince[d] = now;
            s.dirLastRepeat[d] = now;
            if (onMenu) onMenu(d, s.index);
          } else if (now - s.dirHeldSince[d] > REPEAT_DELAY && now - s.dirLastRepeat[d] > REPEAT_RATE) {
            s.dirLastRepeat[d] = now;
            if (onMenu) onMenu(d, s.index, true);
          }
        } else {
          s.dirHeldSince[d] = 0;
        }
      }
    }
    for (const idx of [...pads.keys()]) if (!seen.has(idx)) pads.delete(idx);
    checkChanged();
  }

  function clearJust() {
    pads.forEach((s) => s.just.clear());
  }

  function list() {
    return [...pads.values()].sort((a, b) => a.index - b.index);
  }

  function count() {
    return pads.size;
  }

  function primaryType() {
    const l = list();
    return l.length ? l[0].type : null;
  }

  function checkChanged() {
    const sig = list().map((p) => `${p.index}:${p.type}`).join(',');
    if (sig === lastSignature) return;
    lastSignature = sig;
    refreshPrompts();
    listeners.forEach((fn) => { try { fn(list()); } catch (e) { console.error(e); } });
  }

  function onChange(fn) {
    listeners.push(fn);
  }

  // ---- On-screen prompts ----
  const XBOX = {
    KeyA: ['pg-xa', 'A'], KeyS: ['pg-xb', 'B'], KeyX: ['pg-xx', 'X'], KeyD: ['pg-xy', 'Y'],
    Enter: ['pg-xa', 'A'], Escape: ['pg-xb', 'B'], Start: ['pg-pill', '&#9776;']
  };
  const PS = {
    KeyA: ['pg-pcross', '&#10005;'], KeyS: ['pg-pcircle', '&#9675;'], KeyX: ['pg-psquare', '&#9633;'],
    KeyD: ['pg-ptri', '&#9651;'], Enter: ['pg-pcross', '&#10005;'], Escape: ['pg-pcircle', '&#9675;'],
    Start: ['pg-pill', 'OPTIONS']
  };
  const ARROWS = { ArrowUp: '&uarr;', ArrowDown: '&darr;', ArrowLeft: '&larr;', ArrowRight: '&rarr;' };
  const TEXT_TO_CODE = {
    A: 'KeyA', S: 'KeyS', X: 'KeyX', D: 'KeyD', Enter: 'Enter', P: 'Start', Esc: 'Escape',
    '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight'
  };

  function glyph(code, type) {
    const t = type || primaryType() || 'xbox';
    if (ARROWS[code]) return `<span class="pg pg-dpad">${ARROWS[code]}</span>`;
    const g = (t === 'ps' ? PS : XBOX)[code];
    if (!g) return code;
    return `<span class="pg ${t === 'ps' ? 'pg-ps' : 'pg-xbox'} ${g[0]}">${g[1]}</span>`;
  }

  function refreshPrompts(root) {
    const type = enabled ? primaryType() : null;
    document.body.classList.toggle('pad-active', !!type);
    document.body.classList.toggle('pad-ps', type === 'ps');
    document.body.classList.toggle('pad-xbox', type === 'xbox');
    (root || document).querySelectorAll('kbd').forEach((el) => {
      if (el.dataset.orig === undefined) el.dataset.orig = el.innerHTML;
      if (el.dataset.origText === undefined) el.dataset.origText = el.textContent.trim();
      const code = el.dataset.k || TEXT_TO_CODE[el.dataset.origText];
      if (!code) return;
      if (type) {
        el.innerHTML = glyph(code, type);
        el.classList.add('pad-kbd');
      } else {
        el.innerHTML = el.dataset.orig;
        el.classList.remove('pad-kbd');
      }
    });
    const start = document.getElementById('btn-press-start');
    if (start) {
      const t = start.querySelector('.ps-main') || start;   // (the chrome lettering; the slash stays)
      if (t.dataset.orig === undefined) t.dataset.orig = t.innerHTML;
      t.innerHTML = type ? `PRESS ${glyph('Start', type)} START` : t.dataset.orig;
    }
  }

  // ---- Rumble (dual-motor: strong = low-frequency heavy motor, weak = high-frequency buzz) ----
  // A weaker effect never cuts short a stronger one that is still playing on the same pad.
  const rumbleUntil = new Map(); // pad index -> { t, power }
  function rumble(padIndex, strong, weak, ms) {
    if (!enabled) return;
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = list[padIndex];
    const act = gp && gp.vibrationActuator;
    if (!act || typeof act.playEffect !== 'function') return;
    const now = performance.now(), power = Math.max(strong, weak), cur = rumbleUntil.get(padIndex);
    if (cur && cur.t > now && cur.power > power) return;
    rumbleUntil.set(padIndex, { t: now + ms, power });
    try {
      const pr = act.playEffect(act.type || 'dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak });
      if (pr && pr.catch) pr.catch(() => {});
    } catch (e) { /* pad without rumble */ }
  }

  if (enabled) {
    window.addEventListener('gamepadconnected', () => poll());
    window.addEventListener('gamepaddisconnected', () => poll());
  }

  return { enabled, poll, clearJust, list, count, primaryType, onChange, refreshPrompts, glyph, rumble };
})();
window.GamepadInput = GamepadInput;
