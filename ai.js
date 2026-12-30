// =============================================================================
// Tactical CPU AI: a readable state-machine opponent.
//
//   NEUTRAL_SPACING  footsies at the edge of the player's kick range: step in/out, bait, circle
//   APPROACH         close the gap (walk, mid-range S poke, or a jump-in)
//   PRESSURE_COMBO   one 2-3 hit string with a mix-up (low A / high A / S ender), then a real gap
//   DEFEND_BLOCK     guard on reaction, then punish when the attacker's string ends
//   WHIFF_PUNISH     the player whiffed (an S kick, a jump landing): step in and counter
//   RETREAT_RESET    back off / back-jump / sidestep after a string or after eating hits
//   BEAST_AGGRESSION in Beast Mode: rushdown, longer strings, shorter gaps (still never a loop)
//
// The AI only produces the same inputs a player has (left/right/up/down/punch/kick/transform/
// sidestep): sprite frame timings, pushboxes and hurtboxes are untouched.
// =============================================================================
(function () {
  'use strict';

  // ---- Tuning: one row per Options difficulty --------------------------------------------
  // reactionTimeMs     how long after an attack starts before the CPU can respond to it
  // aggressionWeight   0..1 bias toward APPROACH / PRESSURE over NEUTRAL_SPACING
  // blockChance        chance to guard a swing it has reacted to
  // whiffPunishChance  chance to counter a whiffed attack / a careless jump landing
  // comboLengthMax     longest string (hits) before it must reset
  // sidestepChance     chance to sidestep a reacted-to swing instead of blocking
  // attackGapMs        minimum pause between the end of one string and the next attack
  // adapt              how strongly it learns the player's habits (mashing / turtling)
  // beastIQ            how readily it spends Beast gauge on a good moment (scales every Beast urge)
  const AI_TUNING = {
    easy:   { reactionTimeMs: 300, aggressionWeight: 0.32, blockChance: 0.22, whiffPunishChance: 0.18, comboLengthMax: 2, sidestepChance: 0.06, attackGapMs: 600, adapt: 0.25, beastIQ: 0.5 },
    medium: { reactionTimeMs: 240, aggressionWeight: 0.45, blockChance: 0.42, whiffPunishChance: 0.42, comboLengthMax: 2, sidestepChance: 0.12, attackGapMs: 420, adapt: 0.55, beastIQ: 0.8 },
    hard:   { reactionTimeMs: 190, aggressionWeight: 0.56, blockChance: 0.6,  whiffPunishChance: 0.66, comboLengthMax: 3, sidestepChance: 0.18, attackGapMs: 330, adapt: 0.85, beastIQ: 1.0 },
    brutal: { reactionTimeMs: 150, aggressionWeight: 0.66, blockChance: 0.74, whiffPunishChance: 0.85, comboLengthMax: 3, sidestepChance: 0.24, attackGapMs: 260, adapt: 1.0, beastIQ: 1.2 }
  };
  // Arcade ramp: each stage after Stage 1 gets a little sharper (the Stage 10 boss is fixed at Hard)
  // Incoming projectiles - any finisher marked `projectile: true` (today Dinesh's Ground Surge wave and
  // Adheesh's Sovereign Blaze fireball; new ones are handled the same way). One roll per projectile,
  // made when the wind-up is seen: the chance it simply eats it shrinks with the distance between the
  // fighters (near = point blank, barely time to react; far = across the screen, all the time in the
  // world). Otherwise it guards, jumps over (only a projectile low enough to clear) or sidesteps.
  const AI_PROJ = {
    easy:   { near: 0.55, far: 0.18 },
    medium: { near: 0.38, far: 0.06 },
    hard:   { near: 0.28, far: 0.03 },
    brutal: { near: 0.18, far: 0.01 }
  };
  const PROJ_NEAR = 200, PROJ_FAR = 650;   // px between the fighters when the wind-up starts
  const PROJ_DODGE = { low: { block: 0.4, jump: 0.4, side: 0.2 }, high: { block: 0.6, jump: 0, side: 0.4 } };
  const PROJ_JUMP_CLEAR = 130;             // a projectile whose top is at most this high can be jumped
  const projCfg = (kind) => (typeof BEAST_FINISHERS !== 'undefined' && BEAST_FINISHERS[kind]) || null;
  const isProjKind = (kind) => !!(kind && projCfg(kind) && projCfg(kind).projectile);
  // low (jumpable) or high, from the config before it exists: a ball-type projectile flies at ballY
  const projLowCfg = (kind) => { const c = projCfg(kind); if (c && c.aiLow != null) return !!c.aiLow; return !(c && c.boxH) || (c.ballY || c.boxH / 2) + c.boxH / 2 <= PROJ_JUMP_CLEAR; };
  const AI_STAGE_RAMP = { reactionTimeMs: -12, aggressionWeight: 0.03, blockChance: 0.03, whiffPunishChance: 0.04, attackGapMs: -25 };
  const SIM_HZ = 80; // fallback; the engine publishes window.GAME_SIM_HZ

  const S = {
    NEUTRAL: 'NEUTRAL_SPACING', APPROACH: 'APPROACH', PRESSURE: 'PRESSURE_COMBO', DEFEND: 'DEFEND_BLOCK',
    PUNISH: 'WHIFF_PUNISH', RETREAT: 'RETREAT_RESET', BEAST: 'BEAST_AGGRESSION'
  };
  const isAttack = (s) => s === 'punch' || s === 'kick' || s === 'low_punch' || s === 'low_kick' || s === 'drill_dive' || s === 'finisher';
  const frames = (ms) => Math.max(1, Math.round((ms * (window.GAME_SIM_HZ || SIM_HZ)) / 1000));
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));

  function tuningFor(env) {
    let diff = env.difficulty || 'medium';
    // the Final Boss (Vickey, Stage 10) always fights on Hard, whatever difficulty was picked
    if (env.isBoss) return Object.assign({}, AI_TUNING.hard);
    const base = AI_TUNING[diff] || AI_TUNING.medium;
    // arcade ramp spread over the 10-stage ladder (Stage 9 is as sharp as the old Stage 5)
    const k = Math.max(0, (env.arcadeStage || 1) - 1) * 4 / 8;
    const T = {};
    for (const key in base) T[key] = base[key] + (AI_STAGE_RAMP[key] || 0) * k;
    T.aggressionWeight = Math.min(0.85, T.aggressionWeight);
    T.blockChance = Math.min(0.9, T.blockChance);
    T.whiffPunishChance = Math.min(0.95, T.whiffPunishChance);
    T.reactionTimeMs = Math.max(120, T.reactionTimeMs);
    T.attackGapMs = Math.max(220, T.attackGapMs);
    return T;
  }

  function newMind() {
    return {
      state: S.NEUTRAL, t: 0, dur: 40,
      holdDir: 0, holdT: 0,
      string: [], stringHits: 0, nextT: 0,   // current PRESSURE string
      recover: 30,                           // frames before any new attack is allowed
      swing: 0, lastPS: null, lastPF: 0,     // player swing tracking
      react: null,                           // { swing, t } pending reaction to a swing
      perceived: -1,                         // last swing the CPU has "seen"
      guardUntil: 0,
      punishedSwing: -1,
      wasAir: false, landT: 0,
      wasStun: false, streak: 0, streakT: 0,
      beastWanted: false,
      airKick: false,                        // a jump-in in flight: kick on the way down
      habit: { attacks: 0, blocks: 0, jumps: 0, lows: 0 }
    };
  }

  // env: { getAttackSpec, STAGE, difficulty, arcadeStage, isBoss }
  function compute(cpu, player, env) {
    const out = { left: false, right: false, up: false, down: false, punch: false, kick: false, transform: false, superMove: false, sideIn: false, sideOut: false };
    if (!cpu.aiMind) cpu.aiMind = newMind();
    const m = cpu.aiMind;
    const T = tuningFor(env);
    const STAGE = env.STAGE;
    const spec = env.getAttackSpec;

    const dx = player.x - cpu.x;
    const dist = Math.abs(dx);
    const toward = dx >= 0 ? 1 : -1;
    const walk = (dir) => { if (dir > 0) { out.right = toward > 0; out.left = toward < 0; } else if (dir < 0) { out.left = toward > 0; out.right = toward < 0; } };
    const side = (n, dir) => { cpu.aiSideFrames = n; cpu.aiSideDir = dir || (Math.random() < 0.5 ? -1 : 1); };
    // Decision ranges (a little generous) vs true reach (where a swing actually connects)
    const punchR = spec(cpu, 'punch').range + 30;
    const kickR = spec(cpu, 'kick').range + 34;
    const punchHit = spec(cpu, 'punch').range + 4;
    const kickHit = spec(cpu, 'kick').range + 6;
    const theirKickR = spec(player, 'kick').range + 34;
    const grounded = cpu.y >= STAGE.groundY - 1;
    const playerAir = player.y < STAGE.groundY - 1;
    // Showcase fighter (Vickey, whose chains branch into four finishers): plays his full arsenal
    const showcase = !!(cpu.data && (cpu.data.humanChain || cpu.data.beastChain));
    const busy = isAttack(cpu.state) || cpu.state === 'hitstun' || cpu.state === 'knockdown' || cpu.state === 'transform';
    const wallBehind = (toward > 0 && cpu.x - STAGE.leftBound < 140) || (toward < 0 && STAGE.rightBound - cpu.x < 140);
    const hpFrac = cpu.health / Math.max(1, cpu.maxHealth || 100);
    const playerBeast = !!player.isBeast && !cpu.isBeast;
    const gap = frames(T.attackGapMs) * (cpu.isBeast ? 0.6 : 1);
    const footsieR = Math.max(theirKickR + 22, 150) + (playerBeast ? 60 : 0);
    const go = (state, dur) => { m.state = state; m.t = 0; m.dur = dur; m.holdT = 0; };
    // jump (forward = 1, straight up = 0) and kick on the descent
    const jumpKick = (fwd) => { out.up = true; if (fwd) walk(1); m.airKick = true; m.string.length = 0; m.recover = Math.max(m.recover, 10); };

    // ---- habits (slow decay) ----
    const h = m.habit;
    for (const k in h) h[k] *= 0.9985;
    if (isAttack(player.state) && player.stateFrame === 1) h.attacks += 1;
    if (player.state === 'block') h.blocks += 0.05;
    const pGround = player.y >= STAGE.groundY - 1;
    const pCrouch = pGround && (player.state === 'crouch' || player.state === 'low_punch' || player.state === 'low_kick');
    if ((player.state === 'low_punch' || player.state === 'low_kick') && player.stateFrame === 1) h.lows += 1;
    if (player.state === 'crouch') h.lows += 0.02;
    const spammy = Math.min(1, h.attacks / 12) * T.adapt;
    // Crouch-turtle / crouch-kick spam: the jump kick is the counter (crouch = rock, jump kick = paper)
    const lowy = Math.min(1, h.lows / 5) * (0.5 + 0.5 * T.adapt);
    const turtly = Math.min(1, h.blocks / 6) * T.adapt;

    // ---- player swing tracking (one id per swing) ----
    const pAtk = isAttack(player.state);
    if (pAtk && (player.state !== m.lastPS || player.stateFrame < m.lastPF)) {
      m.swing++;
      if (dist < spec(player, player.state).range + 80) m.react = { swing: m.swing, t: frames(T.reactionTimeMs * rand(0.85, 1.2)) };
    }
    m.lastPS = player.state; m.lastPF = player.stateFrame;
    if (m.react && --m.react.t <= 0) { m.perceived = m.react.swing; m.react.ready = true; }

    // ---- consecutive hits taken ----
    const stunned = cpu.state === 'hitstun' || cpu.state === 'knockdown';
    if (stunned && !m.wasStun) { m.streak++; m.streakT = 90; }
    if (!stunned && --m.streakT <= 0) m.streak = 0;
    const leftStun = m.wasStun && !stunned;
    m.wasStun = stunned;
    if (stunned || cpu.state === 'ko') { m.string.length = 0; return out; }   // no mashing out of hitstun
    if (leftStun && m.streak >= 2) {
      // Ate a combo: reset neutral instead of swinging back
      m.recover = Math.max(m.recover, gap);
      if (Math.random() < T.blockChance + 0.2) go(S.DEFEND, randi(24, 40)); else go(S.RETREAT, randi(18, 30));
      if (cpu.beastGauge >= 50 && !cpu.isBeast) m.beastWanted = true;   // Beast to break momentum
    }

    // ---- an ongoing sidestep ----
    if (cpu.aiSideFrames > 0) {
      cpu.aiSideFrames--;
      out.sideIn = cpu.aiSideDir < 0; out.sideOut = cpu.aiSideDir > 0;
      return out;
    }
    if (m.recover > 0) m.recover--;
    m.t++;

    // ---- incoming projectile: guard it, jump it, sidestep it, or (sometimes) just eat it ----
    // One roll per projectile, made as soon as the wind-up is seen, from the distance between the two
    // fighters then: the further apart, the more time to react, the smaller the chance it eats it.
    const rollProj = (kind, d) => {
      const C = env.isBoss ? AI_PROJ.hard : AI_PROJ[env.difficulty] || AI_PROJ.medium;
      const W = PROJ_DODGE[projLowCfg(kind) ? 'low' : 'high'];
      const k = Math.min(1, Math.max(0, (d - PROJ_NEAR) / (PROJ_FAR - PROJ_NEAR)));
      if (Math.random() < C.near + (C.far - C.near) * k) return 'none';
      const r = Math.random();
      return r < W.block ? 'block' : r < W.block + W.jump ? 'jump' : 'side';
    };
    const pKind = player.state === 'finisher' && isProjKind(player.finKind) ? player.finKind : null;
    if (pKind && !player.pwActive) {
      // wind-up: roll now; if it means to deal with it, stop walking into it and wait
      if (!m.projPre || m.projPre.kind !== pKind || player.stateFrame < m.projPre.f) m.projPre = { kind: pKind, mode: rollProj(pKind, dist) };
      m.projPre.f = player.stateFrame;
      if (m.projPre.mode !== 'none' && !busy && grounded) return out;
    }
    if (player.pwActive && player.pwPhase !== 1 && player.pwKind && Math.sign(cpu.x - player.pwX) === player.pwDir) {
      let P = m.proj;
      if (!P || player.pwT < P.lastT || P.kind !== player.pwKind) {
        const pre = m.projPre && m.projPre.kind === player.pwKind ? m.projPre.mode : null;
        m.projPre = null;
        const mode = pre || rollProj(player.pwKind, Math.abs(cpu.x - player.pwX) + 80);
        P = m.proj = { kind: player.pwKind, mode, lastT: player.pwT, lastX: player.pwX, v: 0, done: false };
      }
      P.v = Math.max(P.v * 0.5, Math.abs(player.pwX - P.lastX));
      P.lastT = player.pwT; P.lastX = player.pwX;
      // timing from the real boxes: gap = projectile front to body front, pass = ticks to sweep through
      const box = env.projBox ? env.projBox(player) : { x: player.pwX - 58, y: STAGE.groundY - 105, w: 116, h: 105 };
      const hb = env.hurtBox ? env.hurtBox(cpu) : { x: cpu.x - 40, w: 80 };
      const gap = player.pwDir > 0 ? hb.x - (box.x + box.w) : box.x - (hb.x + hb.w);
      const v = Math.max(2, P.v), eta = gap / v;
      const low = box.y >= STAGE.groundY - PROJ_JUMP_CLEAR;
      if (P.mode === 'jump' && !low) P.mode = 'side';          // too high to clear: step round it
      if (!busy && grounded && !P.done) {
        if (P.mode === 'block' && eta < 26) { walk(-1); if (low) out.down = true; return out; }   // back (+ down for a low one)
        if (P.mode === 'jump' && eta <= 11 && eta >= 5) { P.done = true; out.up = true; return out; }
        // the sidestep's evade window is short (16 ticks): start it just before contact so it covers the pass
        // (the step is pressed this very tick, not from the next one, so the evade is already up)
        if (P.mode === 'side' && eta <= 2.2) {
          P.done = true; side(randi(24, 30)); cpu.aiSideFrames--;
          out.sideIn = cpu.aiSideDir < 0; out.sideOut = cpu.aiSideDir > 0; return out;
        }
      }
    } else if (m.proj && !player.pwActive) m.proj = null;
    if (!pKind && !player.pwActive) m.projPre = null;

    // ---- the player sidestepped in range: answer with the tracking low sweep (one roll per sidestep) ----
    if (player.sideEvade > 0 && !busy && grounded) {
      if (!m.stepSeen) {
        m.stepSeen = true;
        const C = { easy: 0.15, medium: 0.3, hard: 0.45, brutal: 0.6 }[env.difficulty] || 0.3;
        if (dist <= spec(cpu, 'low_kick').range + 10 && Math.random() < C) { out.kick = true; out.down = true; return out; }
      }
    } else if (player.sideEvade <= 0) m.stepSeen = false;

    // ---- Beast Mode: save the gauge for a strategic moment ----
    // Urges are per second and add up; transforming point-blank launches the opponent across
    // the arena, so it doubles as a combo breaker when the player is pressing in close.
    // ---- no beast form (Kedraj): the gauge buys the Crimson Bite (close) or the Mist Step ----
    if (cpu.data.noBeast && grounded && !busy && typeof BEAST_FINISHERS !== 'undefined') {
      const B = BEAST_FINISHERS.bite, M = BEAST_FINISHERS.mist;
      const pressed = isAttack(player.state) || cpu.state === 'block' || m.streak >= 1;
      const biteable = player.state !== 'knockdown' && player.state !== 'ko' && player.y >= STAGE.groundY - 2;
      let urge = 0, act = null;
      if (cpu.beastGauge >= B.cost && dist < B.reach && biteable) {
        urge = 0.8 + (pressed ? 1.6 : 0) + (hpFrac < 0.5 ? 0.8 : 0); act = 'bite';
      } else if (cpu.beastGauge >= M.cost) {
        if (player.pwActive) urge = 3.0;                       // vanish through a projectile
        else if (dist < 140 && pressed && hpFrac < 0.6) urge = 1.2;
        else if (dist > 320) urge = 0.25;                       // close the gap from behind
        act = 'mist';
      }
      if (act && Math.random() < (urge * T.beastIQ) / (window.GAME_SIM_HZ || SIM_HZ)) { out.transform = true; return out; }
    }
    // ---- SUPER (Munna's Tiger Ascent): half a gauge (a double at full) up close, best into a stunned / swinging player ----
    if (cpu.data.superMove && !cpu.isBeast && cpu.beastGauge >= 50 && grounded && !busy) {
      const hittable = player.state !== 'knockdown' && player.state !== 'ko' && player.y >= STAGE.groundY - 40;
      let urge = 0;
      if (dist < 150 && hittable) urge = 1.6 + (player.state === 'hitstun' ? 4 : 0) + (isAttack(player.state) ? 1.2 : 0);
      if (urge && Math.random() < (urge * T.beastIQ) / (window.GAME_SIM_HZ || SIM_HZ)) { out.superMove = true; return out; }
    }
    if (!cpu.data.noBeast && !cpu.isBeast && cpu.beastGauge >= 50 && grounded && !busy) {
      const pHp = player.health / Math.max(1, player.maxHealth || 100);
      const close = dist < 160;
      const pressed = isAttack(player.state) || cpu.state === 'block' || m.streak >= 1;
      let urge = 0.35;                                        // it will get round to it soon
      if (cpu.beastGauge >= 99) urge += 0.9;                  // full gauge: don't sit on it
      if (player.isBeast) urge += 1.8;                        // answer a Beast with a Beast
      if (hpFrac < 0.6) urge += 0.7;
      if (hpFrac < pHp - 0.15) urge += 0.6;                   // losing: swing momentum back
      if (player.state === 'knockdown') urge += 2.5;          // free, safe transform
      if (close && pressed) urge += 2.4;                      // burst: launch them off
      else if (close) urge += 0.5 + 0.5 * T.beastIQ;          // fish for the point-blank launch
      if (m.beastWanted) urge += 2.0;
      // a fighter with a SUPER mostly saves the gauge for it (unless a Beast must be answered)
      if (cpu.data.superMove && !player.isBeast) urge *= cpu.beastGauge >= 99 ? 0.25 : 0.4;
      if (showcase) urge += 1.6;                              // Vickey shows off his Black Panther early
      if (Math.random() < (urge * T.beastIQ) / (window.GAME_SIM_HZ || SIM_HZ)) { m.beastWanted = false; out.transform = true; return out; }
    }

    // ---- reactive defence: respond to a swing only once it has been "seen" ----
    if (pAtk && !busy && grounded) {
      const ps = spec(player, player.state);
      const live = player.stateFrame < ps.startup + ps.active;
      if (live && m.react && m.react.ready && m.react.swing === m.swing && !m.react.done) {
        m.react.done = true;
        const r = Math.random();
        const sideC = T.sidestepChance + spammy * 0.15;
        const blockC = T.blockChance + spammy * 0.12 + (playerBeast ? 0.22 : 0) + (m.state === S.DEFEND ? 0.25 : 0);
        if (/^low_/.test(player.state) && (dist <= kickHit || (dist >= 230 && dist <= 330)) && Math.random() < 0.35 + 0.5 * lowy) { jumpKick(dist <= kickHit ? 0 : 1); return out; }
        // the low sweep tracks a sidestep: never try to step round it
        if (r < sideC && player.state !== 'low_kick') { side(randi(12, 18)); return out; }
        if (r < sideC + blockC) { go(S.DEFEND, randi(20, 34)); m.guardUntil = m.swing; }
      }
      if (m.state === S.DEFEND && m.guardUntil === m.swing && live) { walk(-1); return out; }   // holding back = guard
      // Whiff punish: the swing missed and is stuck in recovery
      if (!live && !player.hasHitThisAttack && m.perceived === m.swing && m.punishedSwing !== m.swing) {
        m.punishedSwing = m.swing;
        const heavy = player.state === 'kick' || player.state === 'low_kick';
        if (Math.random() < T.whiffPunishChance + (heavy ? 0.2 : 0) - (dist > kickR + 40 ? 0.5 : 0)) go(S.PUNISH, 30);
      }
    }
    // Careless jump: punish the landing
    if (playerAir) m.wasAir = true;
    else if (m.wasAir) { m.wasAir = false; if (dist < kickR + 30 && Math.random() < T.whiffPunishChance * 0.8 && !busy) go(S.PUNISH, 24); }

    // Hit-confirm is read while our attack is out (hitstun may have ended by the next decision)
    if (isAttack(cpu.state)) {
      if (player.state === 'hitstun' || player.state === 'knockdown') m.confirm = true;
      else if (player.state === 'block') m.blocked = true;
    }
    // ---- jump kick in flight: strike on the way down so the heel lands on a crouching head ----
    if (!grounded && m.airKick && cpu.state === 'jump') {
      // fire low on the descent (feet ~185 px up): the active frames sweep down through a crouching head
      if (cpu.vy > 0.5 && cpu.y >= STAGE.groundY - 185 && dist < kickHit + 46) { m.airKick = false; m.airKickOut = true; out.kick = true; return out; }
      return out;
    }
    if (grounded) m.airKick = false;
    // landed a jump kick: press the advantage with a follow-up string
    if (grounded && m.airKickOut && !isAttack(cpu.state)) {
      m.airKickOut = false;
      if (player.state === 'hitstun') { m.recover = 0; go(S.PUNISH, 30); }
    }
    if (busy) return out;

    // ---- counter the crouch: jump kick from landing range, or a straight-up jump kick point-blank ----
    if (pCrouch && grounded && player.state !== 'knockdown') {
      const urge = (0.025 + 0.07 * lowy + 0.03 * T.aggressionWeight) * (cpu.isBeast ? 1.3 : 1);
      // a forward jump travels ~290 px: from 230-330 px it comes down right on top of them;
      // inside kick reach jump straight up; in between, walk into a jump-kick range first
      if (dist >= 230 && dist <= 330 && Math.random() < urge * 1.6) { jumpKick(1); return out; }
      if (dist <= kickHit && Math.random() < urge * 2.5) { jumpKick(0); return out; }
      // inside their low-kick reach: stand and guard the sweep (standing guard stops lows), then jump on it
      if (dist <= spec(player, 'low_kick').range + 24 && (pAtk || lowy > 0.3) && Math.random() < 0.55 + 0.4 * lowy) { walk(-1); return out; }
      if (dist > kickHit && dist < 230 && Math.random() < 0.5 * lowy) { walk(-1); return out; }   // make room for the jump-in
    }

    // ---- the state machine ----
    const canAttack = m.recover <= 0;
    const pickNext = () => {
      // Choose what follows NEUTRAL / RETREAT, weighted by personality, health and the player's habits
      let ag = T.aggressionWeight * (cpu.isBeast ? 1.6 : 1) * (playerBeast ? 0.45 : 1);
      if (cpu.health < player.health - 25) ag *= 1.25;
      if (turtly > 0.4) ag *= 1.15;
      if (spammy > 0.4) ag *= 0.8;          // the player mashes: wait for their whiffs
      if (cpu.isBeast) return go(S.BEAST, randi(80, 140));
      if (Math.random() < ag + 0.12) go(S.APPROACH, randi(60, 110));
      else go(S.NEUTRAL, randi(24, 60));
    };
    const startString = (beast) => {
      if (showcase) {
        // Vickey: always the full 3-hit branching chain - the 3rd press picks the finisher
        // (human: kick = Hurricane Kick, punch = Rising Dragon; panther: punch = Tornado Claw, kick = Soaring Kick)
        const opener = () => (Math.random() < 0.5 ? 'punch' : 'kick');
        // signature finishers the CPU leans on (the 3rd press is a punch 9 times in 10):
        // Beemal's human Blaze, Suwas's beast Screw, Sarin's beast Volley
        const id = cpu.data.id;
        const fav = (!cpu.isBeast && id === 'beemal') || (cpu.isBeast && (id === 'suwas' || id === 'sarin'));
        const third = fav ? (Math.random() < 0.9 ? 'punch' : 'kick') : (Math.random() < 0.5 ? 'punch' : 'kick');
        m.string = [opener(), opener(), third];
        m.stringHits = 0; m.nextT = 0;
        go(beast ? S.BEAST : S.PRESSURE, 160);
        return;
      }
      // A 2-3 hit string with a mix-up; the ender is the S kick (heavy knockback) only on hit-confirm
      const max = Math.max(1, T.comboLengthMax + (beast ? 1 : 0));
      const n = Math.max(1, Math.min(max, randi(2, max)));
      const s = [];
      for (let i = 0; i < n; i++) {
        if (i === n - 1 && n > 1) s.push(Math.random() < 0.3 ? 'low_kick' : 'kick');
        else s.push(Math.random() < 0.3 ? 'low_punch' : 'punch');
      }
      if (n === 1) s[0] = dist > punchR ? 'kick' : (Math.random() < 0.35 ? 'low_punch' : 'punch');
      m.string = s; m.stringHits = 0; m.nextT = 0;
      go(beast ? S.BEAST : S.PRESSURE, 140);
    };
    const press = (move) => {
      if (pCrouch && grounded && (move === 'punch' || move === 'kick')) move = move === 'kick' ? 'low_kick' : 'low_punch';
      if (move === 'low_punch' || move === 'low_kick') out.down = true;
      if (move === 'punch' || move === 'low_punch') out.punch = true; else out.kick = true;
      m.recover = Math.max(m.recover, 6);
      m.confirm = false; m.blocked = false;
    };
    const endString = () => {
      m.string.length = 0;
      m.recover = gap + randi(0, Math.round(gap * 0.6));
      const r = Math.random();
      if (r < 0.2 && grounded) side(randi(12, 20));
      else go(S.RETREAT, randi(10, 22));
    };

    switch (m.state) {
      case S.NEUTRAL: {
        // Footsies: hover just outside the player's kick, step in to bait, step out to make them whiff
        if (m.holdT-- <= 0) {
          m.holdDir = dist > footsieR + 50 ? 1 : dist < footsieR - 25 ? -1 : (Math.random() < 0.45 ? 1 : Math.random() < 0.6 ? -1 : 0);
          m.holdT = randi(8, 26);
          if (grounded && Math.random() < 0.07) { side(randi(18, 36)); return out; }   // circle
        }
        walk(m.holdDir);
        if (canAttack && dist < kickHit && dist > punchHit && Math.random() < 0.05) { press('kick'); m.recover = gap; }  // S poke controls space
        if (wallBehind && dist < footsieR && grounded && Math.random() < 0.03) side(randi(16, 24));
        if (m.t > m.dur) pickNext();
        break;
      }
      case S.APPROACH: {
        if (player.state === 'knockdown') { if (dist > punchR + 10) walk(1); break; }   // meaty: wait at their feet
        if (dist > punchHit) {
          walk(1);
          // Jump-in from just outside kick range, or a mid-range S poke
          if (grounded && canAttack && dist > kickR && dist < kickR + 150 && Math.random() < 0.02 + (turtly > 0.4 ? 0.02 : 0)) { out.up = true; m.airKick = true; go(S.PRESSURE, 90); }
          else if (canAttack && dist < kickHit && dist > punchHit + 10 && Math.random() < 0.06) { press('kick'); m.recover = Math.round(gap * 0.8); }
        } else if (canAttack) startString(false);
        if (m.t > m.dur) go(S.NEUTRAL, randi(30, 60));
        break;
      }
      case S.BEAST: {
        // Rushdown: keep stepping in; strings are longer and gaps shorter, but still end
        if (!cpu.isBeast) { go(S.NEUTRAL, 40); break; }
        if (m.string.length) { runString(); break; }
        if (dist > punchHit) {
          walk(1);
          if (grounded && canAttack && dist > kickR && dist < kickR + 140 && Math.random() < 0.04) { out.up = true; m.airKick = true; }
        } else if (canAttack) startString(true);
        break;
      }
      case S.PRESSURE: {
        runString();
        break;
      }
      case S.DEFEND: {
        // Guard on reaction (handled above); between swings keep a safe distance, then punish the gap
        if (!pAtk && m.t > 6 && dist < punchHit && canAttack && Math.random() < T.whiffPunishChance * 0.8) {
          press(Math.random() < 0.3 ? 'low_punch' : 'punch'); m.string = ['kick']; m.nextT = 10; m.state = S.PRESSURE; m.t = 0; m.dur = 60;
          break;
        }
        if (dist < theirKickR) walk(-1);
        if (m.t > m.dur) go(S.NEUTRAL, randi(30, 60));
        break;
      }
      case S.PUNISH: {
        if (dist > punchHit && dist < kickHit && m.t > 2) { press('kick'); m.recover = gap; go(S.RETREAT, randi(14, 24)); break; }
        if (dist <= punchHit) { press('punch'); m.string = Math.random() < 0.7 ? ['kick'] : []; m.nextT = 9; m.state = S.PRESSURE; m.t = 0; m.dur = 60; break; }
        walk(1);
        if (m.t > m.dur) go(S.NEUTRAL, 40);
        break;
      }
      case S.RETREAT: {
        // Back off to reset neutral (back-jump sometimes, sidestep when cornered)
        if (wallBehind && grounded) { side(randi(16, 26)); go(S.NEUTRAL, randi(30, 60)); break; }
        walk(-1);
        if (m.t === 1 && grounded && Math.random() < 0.18) out.up = true;   // committed back-jump arc
        if (m.t > m.dur) pickNext();
        break;
      }
      default: go(S.NEUTRAL, 40);
    }
    return out;

    // Issue the next hit of the current string once the previous attack has fully finished
    function runString() {
      if (!m.string.length) { endString(); return; }
      if (m.nextT > 0) { m.nextT--; if (dist > punchHit) walk(1); return; }
      if (m.stringHits > 0) {
        // Hit-confirm: continue only if the last hit landed; a blocked hit means stop or mix low once
        if (!m.confirm && !(showcase && m.blocked)) {
          if (m.blocked && m.string.length && Math.random() < 0.35) m.string = ['low_punch'];
          else { endString(); return; }
        }
      }
      const nxt = m.string[0];
      const reach = (nxt === 'kick' || nxt === 'low_kick') ? kickHit : punchHit;
      if (dist > reach) { if (m.t > 40) { endString(); return; } walk(1); return; }
      m.string.shift();
      m.stringHits++;
      press(nxt);
      m.nextT = showcase ? randi(2, 5) : randi(4, 9);   // a visible gap between hits, never frame-perfect mashing
    }
  }

  // Opt-in tracing for tuning: CpuAI.trace = true, then inspect CpuAI.stats in the console
  const stats = { states: {}, presses: {}, maxRun: 0, run: 0, lastPressFrame: -999, frame: 0, minGap: 999 };
  function computeTraced(cpu, player, env) {
    const out = compute(cpu, player, env);
    if (api.trace) {
      stats.frame++;
      const st = cpu.aiMind.state;
      stats.states[st] = (stats.states[st] || 0) + 1;
      const p = out.punch ? (out.down ? 'low_punch' : 'punch') : out.kick ? (out.down ? 'low_kick' : 'kick') : out.transform ? 'beast' : out.up ? 'jump' : null;
      if (p) {
        stats.presses[p] = (stats.presses[p] || 0) + 1;
        if (p !== 'jump' && p !== 'beast') {
          const g = stats.frame - stats.lastPressFrame;
          stats.run = g < 40 ? stats.run + 1 : 1;
          stats.maxRun = Math.max(stats.maxRun, stats.run);
          stats.minGap = Math.min(stats.minGap, g);
          stats.lastPressFrame = stats.frame;
        }
      }
    }
    return out;
  }
  const api = { AI_TUNING, AI_STAGE_RAMP, STATES: S, compute: computeTraced, stats, trace: false };
  window.CpuAI = api;
})();
