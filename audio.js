// Lightweight Web Audio API Synthesizer for Sudeshans Roar
// Includes Human martial-arts vocalizations and distinct Beast animal calls

const SoundFX = (() => {
  let ctx = null;
  let muted = false;
  const rainAmb = { on: false, src: null, g: null };   // rain storm hiss (setRainAmbience)
  const RAIN_VOL = 0.22, THUNDER_VOL = 1.1;
  // Music-only switch (Options > MUSIC): silences the BGM while every other sound keeps playing
  let musicOff = false;
  try { musicOff = localStorage.getItem('br_music_off') === '1'; } catch {}
  // Music: see MusicPlayer below
  let winVoice = null;
  let loseVoice = null;
  let chooseFighterVoice = null;
  let vsBloodyBathVoice = null;
  const beastTransformVoices = {};
  const beastPainVoices = {};

  // ---- Music player -------------------------------------------------------------------------------
  // One track per screen / stage (assets/music/<key>.mp3, leading/trailing silence trimmed). Every track
  // loops forever; near the end the next pass starts on a second element and the two CROSSFADE, so the
  // loop point is never a gap or a hard cut. A small pool of reusable <audio> elements is unlocked on the
  // first tap / key (iOS only lets an element play programmatically once it has played from a gesture).
  // Where .volume is read-only (iOS) fades can't run: those loop natively (loop = true) and switch cleanly.
  const MUSIC_V = '20261219a';
  const MUSIC_VOL = 0.42;
  const LOOP_XFADE = 3.2;      // s of overlap where the end of a pass melts into the next
  const SWITCH_OUT = 0.9;      // s fade-out of the old track on a screen / stage change
  const SWITCH_IN = 0.7;
  const musicUrl = (key) => `assets/music/${key}.mp3?v=${MUSIC_V}`;
  const volumeWorks = (() => { try { const t = new Audio(); t.volume = 0.5; return Math.abs(t.volume - 0.5) < 0.01; } catch { return false; } })();
  const pool = [];
  const fades = new Map();     // element -> { from, to, t0, dur, stop }
  let cur = null;              // { key, el }
  let wantKey = 'title';       // what should be playing (also while muted / before the first gesture)
  let stageKey = null;
  let inBattle = false;
  let ticker = 0;

  function poolEls() {
    if (!pool.length) for (let i = 0; i < 4; i++) { const a = new Audio(); a.preload = 'auto'; pool.push(a); }
    return pool;
  }
  function claimEl(url) {
    const busy = new Set([cur && cur.el].filter(Boolean));
    const free = poolEls().filter((a) => !busy.has(a) && !fades.has(a));
    // prefer an idle element that already holds this track (no re-fetch), else any idle one, else the
    // quietest one still fading out
    let el = free.find((a) => a.__src === url) || free[0];
    if (!el) {
      el = [...fades.keys()].filter((a) => a !== (cur && cur.el)).sort((x, y) => x.volume - y.volume)[0] || pool[0];
      fades.delete(el);
      el.pause();
    }
    el.__priming = false;
    if (el.__src !== url) { el.__src = url; el.src = url; }
    el.muted = muted || musicOff;
    return el;
  }
  function setVol(el, v) { if (volumeWorks) el.volume = Math.max(0, Math.min(1, v)); }
  function fadeTo(el, to, dur, stop) {
    if (!volumeWorks) { if (stop) { el.pause(); fades.delete(el); } return; }
    fades.set(el, { from: el.volume, to, t0: performance.now(), dur: dur * 1000, stop });
    startTicker();
  }
  function playEl(el) {
    if (muted || musicOff) return;
    const p = el.play();
    if (p && p.catch) p.catch(() => {});   // blocked until the first gesture: resumeCurrentBGM retries
  }
  function startTicker() {
    if (!ticker) ticker = setInterval(tick, 50);
  }
  function tick() {
    const now = performance.now();
    for (const [el, f] of fades) {
      const k = Math.min(1, (now - f.t0) / f.dur);
      setVol(el, f.from + (f.to - f.from) * k);
      if (k >= 1) {
        fades.delete(el);
        if (f.stop) el.pause();
      }
    }
    // seamless loop: start the next pass early and crossfade into it
    if (volumeWorks && cur && !cur.el.paused) {
      const el = cur.el, d = el.duration;
      if (d > LOOP_XFADE * 3 && d - el.currentTime <= LOOP_XFADE) {
        const nx = claimEl(el.__src);
        if (nx !== el) {
          nx.currentTime = 0;
          setVol(nx, 0);
          playEl(nx);
          fadeTo(nx, MUSIC_VOL, LOOP_XFADE * 0.8);
          fadeTo(el, 0, LOOP_XFADE, true);
          cur = { key: cur.key, el: nx };
        }
      }
    }
    if (!fades.size && !cur) { clearInterval(ticker); ticker = 0; }
  }
  function setMusic(key) {
    wantKey = key;
    if (cur && cur.key === key) {
      if (!muted && !musicOff && cur.el.paused) playEl(cur.el);
      return;
    }
    if (cur) fadeTo(cur.el, 0, SWITCH_OUT, true);
    const el = claimEl(musicUrl(key));
    el.loop = !volumeWorks;
    try { el.currentTime = 0; } catch {}
    setVol(el, 0);
    fades.delete(el);
    cur = { key, el };
    playEl(el);
    fadeTo(el, MUSIC_VOL, SWITCH_IN);
    if (!volumeWorks) el.volume = 1;
    startTicker();
  }
  // First gesture: unlock the idle pool elements (play muted, pause straight away)
  let poolUnlocked = false;
  function unlockPool() {
    if (poolUnlocked) return;
    poolUnlocked = true;
    poolEls().forEach((el) => {
      if ((cur && cur.el === el) || fades.has(el)) return;
      try {
        if (!el.__src) { el.__src = musicUrl(wantKey); el.src = el.__src; }
        el.__priming = true;
        el.muted = true;
        const done = () => {
          if (!el.__priming) return;           // claimed meanwhile: leave it alone
          el.__priming = false;
          el.pause();
          el.muted = muted || musicOff;
        };
        const p = el.play();
        if (p && p.then) p.then(done, done); else done();
      } catch {}
    });
  }

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    Object.keys(SAMPLE_SRC).forEach(decodeSample);
    return ctx;
  }

  // ---- Recorded one-shots (fight call, punch/kick impacts, block) via Web Audio buffers:
  // zero-latency, overlap freely, and the clips' leading silence is skipped automatically ----
  const SAMPLE_SRC = {
    fight: 'assets/sfx/fight_voice.mp3',
    round1: 'assets/sfx/round1_voice.mp3',
    round2: 'assets/sfx/round2_voice.mp3',
    round3: 'assets/sfx/final_round_voice.mp3',
    ko: 'assets/sfx/ko_voice.mp3',
    death: 'assets/sfx/ko_death.mp3',
    death2: 'assets/sfx/ko_death2.mp3',
    punch: 'assets/sfx/punch_impact.mp3',
    kick: 'assets/sfx/kick_impact.mp3',
    block: 'assets/sfx/block.mp3',
    sunmaya_death: 'assets/sfx/sunmaya_death.mp3',
    fall: 'assets/sfx/fall_impact.mp3',
    beemal_blaze: 'assets/sfx/beemal_blaze_voice.wav',
    sarin_gun: 'assets/sfx/sarin_gunshot.mp3',
    vickey_tatsu_kick12: 'assets/sfx/vickey_tatsu_kick12.wav',
    vickey_tatsu_kick3: 'assets/sfx/vickey_tatsu_kick3.wav',
    vickey_tatsu_final: 'assets/sfx/vickey_tatsu_final.wav',
    vickey_shoryu: 'assets/sfx/vickey_shoryu_voice.wav',
    vickey_death: 'assets/sfx/vickey_ko_voice.wav',
    munna_super_hit: 'assets/sfx/munna_super_hit.mp3',
    munna_super_voice: 'assets/sfx/munna_super_voice.mp3',   // Mixkit free-license fighting-man voice
    munna_super_charge: 'assets/sfx/munna_super_charge.mp3'  // Pixabay-license power-up (the super freeze opening)
  };
  // Fighters whose synthesized kiai / grunts are pitched up to a female register
  const FEMALE_VOICES = new Set(['sunmaya', 'anita', 'ayasha']);   // (their KO also plays the female death cry)
  const voicePitch = (id) => (FEMALE_VOICES.has(id) ? 1.75 : 1);
  const sampleBytes = {};
  const samples = {};
  Object.entries(SAMPLE_SRC).forEach(([key, src]) => {
    fetch(`${src}?v=2`)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((bytes) => {
        if (!bytes) return;
        sampleBytes[key] = bytes;
        decodeSample(key);
      })
      .catch(() => {});
  });

  function sampleOnset(buf) {
    const d = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    const gate = peak * 0.05;
    for (let i = 0; i < d.length; i++) {
      if (Math.abs(d[i]) > gate) return Math.max(0, i / buf.sampleRate - 0.008);
    }
    return 0;
  }

  function decodeSample(key) {
    if (!ctx || samples[key] || !sampleBytes[key]) return;
    const bytes = sampleBytes[key];
    sampleBytes[key] = null; // decodeAudioData detaches the buffer
    ctx.decodeAudioData(bytes, (buf) => {
      samples[key] = { buf, offset: sampleOnset(buf) };
    }, () => {});
  }

  // A voice line that cuts off its own previous take (quick fade) so rapid repeats don't pile up
  const lastTake = {};
  function playTake(key, volume = 1) {
    const ac = ensureContext();
    const s = samples[key];
    if (!ac || !s) return false;
    const prev = lastTake[key], t = ac.currentTime;
    if (prev) { try { prev.g.gain.cancelScheduledValues(t); prev.g.gain.setValueAtTime(prev.g.gain.value, t); prev.g.gain.linearRampToValueAtTime(0, t + 0.035); prev.src.stop(t + 0.05); } catch (e) {} }
    const src = ac.createBufferSource(); src.buffer = s.buf;
    const g = ac.createGain(); g.gain.value = volume;
    src.connect(g); g.connect(ac.destination);
    src.start(0, s.offset);
    lastTake[key] = { src, g };
    src.onended = () => { if (lastTake[key] && lastTake[key].src === src) lastTake[key] = null; };
    return true;
  }

  // Returns false when the clip isn't ready yet so callers can fall back to the synth sound
  function playSample(key, volume = 1, rate = 1, dur = 0) {
    const ac = ensureContext();
    const s = samples[key];
    if (!ac || !s) return false;
    const src = ac.createBufferSource();
    src.buffer = s.buf;
    src.playbackRate.value = rate;
    const g = ac.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(ac.destination);
    src.start(0, s.offset);
    if (dur > 0) {
      // clipped: fade the tail out so rapid repeats (gunfire) don't pile up into a wash
      const t = ac.currentTime;
      g.gain.setValueAtTime(volume, t + dur * 0.6);
      g.gain.linearRampToValueAtTime(0, t + dur);
      src.stop(t + dur + 0.02);
    }
    return true;
  }

  function playNoiseBurst(duration, filterFreq, gainVal, type = 'lowpass', delay = 0) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(c.sampleRate * duration));
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const src = c.createBufferSource();
    src.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = c.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
  }

  function playTone(freqStart, freqEnd, duration, oscType = 'sawtooth', gainVal = 0.18, delay = 0) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();

    osc.type = oscType;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  // Formant-filtered human martial-arts vocalization (kiai / grunt)
  function playHumanVoice(kind = 'attack', pitch = 1) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;

    const osc = c.createOscillator();
    osc.type = 'sawtooth';

    const f1 = c.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 4.5;

    const f2 = c.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 5.5;

    const gain = c.createGain();
    const fk = 1 + (pitch - 1) * 0.25; // formants shift only part-way

    let dur = 0.11;
    if (kind === 'attack') {
      // Sharp "Hah!"
      osc.frequency.setValueAtTime(165 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(125 * pitch, now + 0.11);
      f1.frequency.setValueAtTime(750 * fk, now);
      f2.frequency.setValueAtTime(1250 * fk, now);
      gain.gain.setValueAtTime(0.16, now);
    } else if (kind === 'heavy') {
      // Strong "Hyaa!"
      dur = 0.18;
      osc.frequency.setValueAtTime(210 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(135 * pitch, now + 0.18);
      f1.frequency.setValueAtTime(820 * fk, now);
      f2.frequency.setValueAtTime(1550 * fk, now);
      gain.gain.setValueAtTime(0.2, now);
    } else if (kind === 'hit') {
      // Winded "Ugh!"
      dur = 0.14;
      osc.frequency.setValueAtTime(145 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(82 * pitch, now + 0.14);
      f1.frequency.setValueAtTime(520 * fk, now);
      f2.frequency.setValueAtTime(980 * fk, now);
      gain.gain.setValueAtTime(0.18, now);
    } else {
      // Jump "Hup!"
      dur = 0.09;
      osc.frequency.setValueAtTime(150 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(215 * pitch, now + 0.09);
      f1.frequency.setValueAtTime(600 * fk, now);
      f2.frequency.setValueAtTime(1150 * fk, now);
      gain.gain.setValueAtTime(0.12, now);
    }

    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(f1);
    osc.connect(f2);
    f1.connect(gain);
    f2.connect(gain);
    gain.connect(c.destination);

    osc.start(now);
    osc.stop(now + dur);
  }

  // An original synthesized battle cry (Munna's super launches): a strained, buzzy vocal source
  // through three gliding vowel formants, with an "h" breath on the attack and soft saturation.
  // 'short' = a sharp "HAH!" (first launch); 'long' = a rising "Haa-YAAH!" (the corkscrew).
  function shoutInto(c, dest, t0, kind = 'short', pitch = 1) {
    const long = kind === 'long';
    const dur = long ? 0.66 : 0.3;
    const out = c.createGain(); out.gain.value = 0; out.connect(dest);
    // amplitude
    const A = out.gain;
    A.setValueAtTime(0.0001, t0);
    if (long) {
      A.linearRampToValueAtTime(0.2, t0 + 0.035);
      A.linearRampToValueAtTime(0.17, t0 + 0.2);
      A.linearRampToValueAtTime(0.09, t0 + 0.25);          // the breath between "haa" and "YAH"
      A.linearRampToValueAtTime(0.3, t0 + 0.31);
      A.setValueAtTime(0.3, t0 + 0.44);
      A.exponentialRampToValueAtTime(0.001, t0 + dur);
    } else {
      A.linearRampToValueAtTime(0.3, t0 + 0.022);
      A.setValueAtTime(0.28, t0 + 0.12);
      A.exponentialRampToValueAtTime(0.001, t0 + dur);
    }
    // soft saturation: the strain of a full-chest yell
    const shaper = c.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(2.6 * x); }
    shaper.curve = curve;
    const post = c.createBiquadFilter(); post.type = 'lowpass'; post.frequency.value = 5200;
    shaper.connect(post); post.connect(out);
    // formants (parallel band-passes): vowel "a" with a quick "y" glide into the second syllable
    const F = [[800, 7, 1], [1220, 9, 0.55], [2550, 11, 0.28]].map(([fq, q, g]) => {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      const bg = c.createGain(); bg.gain.value = g * 2.2;
      bp.connect(bg); bg.connect(shaper);
      return bp;
    });
    const fk = 1 + (pitch - 1) * 0.25;
    const setV = (t, a, b, d) => { F[0].frequency.linearRampToValueAtTime(a * fk, t); F[1].frequency.linearRampToValueAtTime(b * fk, t); F[2].frequency.linearRampToValueAtTime(d * fk, t); };
    F[0].frequency.setValueAtTime(700 * fk, t0); F[1].frequency.setValueAtTime(1150 * fk, t0); F[2].frequency.setValueAtTime(2500 * fk, t0);
    if (long) {
      setV(t0 + 0.06, 780, 1220, 2550);
      setV(t0 + 0.22, 760, 1250, 2550);
      setV(t0 + 0.27, 340, 2150, 2900);                   // "y"
      setV(t0 + 0.33, 830, 1300, 2600);                   // "AH"
      setV(t0 + dur, 680, 1150, 2450);
    } else {
      setV(t0 + 0.05, 830, 1280, 2600);
      setV(t0 + dur, 650, 1100, 2400);
    }
    // the vocal source: two slightly detuned saws with vibrato and a fast growl wobble
    const f0 = (long ? 165 : 185) * pitch;
    const oscs = [1, 1.012].map(dt => { const o = c.createOscillator(); o.type = 'sawtooth'; o.connect(F[0]); o.connect(F[1]); o.connect(F[2]); return [o, dt]; });
    const vib = c.createOscillator(); vib.frequency.value = 6.5; const vg = c.createGain(); vg.gain.value = 5 * pitch; vib.connect(vg);
    const grl = c.createOscillator(); grl.frequency.value = 31; const gg = c.createGain(); gg.gain.value = 7 * pitch; grl.connect(gg);
    for (const [o, dt] of oscs) {
      const P = o.frequency, p = x => x * f0 * dt;
      P.setValueAtTime(p(0.85), t0);
      if (long) {
        P.linearRampToValueAtTime(p(1.08), t0 + 0.07);
        P.linearRampToValueAtTime(p(1.15), t0 + 0.22);
        P.linearRampToValueAtTime(p(0.98), t0 + 0.26);
        P.linearRampToValueAtTime(p(1.6), t0 + 0.33);     // "YAH" kicks up
        P.linearRampToValueAtTime(p(1.5), t0 + 0.46);
        P.exponentialRampToValueAtTime(p(1.0), t0 + dur);
      } else {
        P.linearRampToValueAtTime(p(1.25), t0 + 0.035);
        P.exponentialRampToValueAtTime(p(0.82), t0 + dur);
      }
      vg.connect(P); gg.connect(P);
      o.start(t0); o.stop(t0 + dur + 0.02);
    }
    vib.start(t0); vib.stop(t0 + dur + 0.02); grl.start(t0); grl.stop(t0 + dur + 0.02);
    // breath: a hard "h" on the onset (and before the "YAH"), a little air under the whole yell
    const n = Math.floor(c.sampleRate * (dur + 0.02)), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const ns = c.createBufferSource(); ns.buffer = buf;
    const nb = c.createBiquadFilter(); nb.type = 'bandpass'; nb.frequency.value = 1600; nb.Q.value = 0.8;
    const ng = c.createGain(); const N = ng.gain;
    N.setValueAtTime(0.0001, t0); N.linearRampToValueAtTime(0.22, t0 + 0.012); N.exponentialRampToValueAtTime(0.03, t0 + 0.07);
    if (long) { N.setValueAtTime(0.03, t0 + 0.24); N.linearRampToValueAtTime(0.14, t0 + 0.27); N.exponentialRampToValueAtTime(0.025, t0 + 0.34); }
    N.exponentialRampToValueAtTime(0.001, t0 + dur);
    ns.connect(nb); nb.connect(ng); ng.connect(out);
    ns.start(t0); ns.stop(t0 + dur + 0.02);
  }
  function playShout(kind, pitch = 1) {
    const c = ensureContext();
    if (!c) return;
    shoutInto(c, c.destination, c.currentTime + 0.005, kind, pitch);
  }

  // Distinct synthesized animal sounds for each of the 6 Beast forms
  function playBeastSound(beastId, shortCall = false) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const scale = shortCall ? 0.55 : 1.0;

    if (beastId === 'munna') {
      // Bengal Tiger: Deep resonant roar & snarl
      const dur = 0.56 * scale;
      const osc = c.createOscillator();
      const sub = c.createOscillator();
      const filter = c.createBiquadFilter();
      const gain = c.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + dur);

      sub.type = 'triangle';
      sub.frequency.setValueAtTime(88, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + dur);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, now);
      filter.frequency.exponentialRampToValueAtTime(210, now + dur);
      filter.Q.value = 3.2;

      gain.gain.setValueAtTime(0.32 * scale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);

      osc.start(now);
      sub.start(now);
      osc.stop(now + dur);
      sub.stop(now + dur);
      playNoiseBurst(0.38 * scale, 520, 0.24 * scale, 'bandpass', 0.02);
    } else if (beastId === 'suwas') {
      // Monkey: Rapid energetic "Ooh-ooh-aah-aah!" screech chirps
      const chirps = shortCall ? 2 : 4;
      for (let i = 0; i < chirps; i++) {
        const delay = i * 0.085;
        playTone(460 + (i % 2) * 140, 880 + (i % 2) * 180, 0.065, 'triangle', 0.20 * scale, delay);
        playTone(760, 420, 0.055, 'sawtooth', 0.12 * scale, delay + 0.03);
      }
    } else if (beastId === 'nirbhaya') {
      // Ant: Rapid insectoid mandible clicks + chitinous buzz
      const clicks = shortCall ? 3 : 6;
      for (let i = 0; i < clicks; i++) {
        playNoiseBurst(0.025, 2800 + (i % 2) * 900, 0.18, 'bandpass', i * 0.045);
        playTone(1350 + i * 120, 420, 0.035, 'square', 0.1, i * 0.045);
      }
    } else if (beastId === 'dinesh') {
      // Mole: quick high squeaks + a snuffling huff
      const n = shortCall ? 2 : 3;
      for (let i = 0; i < n; i++) playTone(1500 + i * 220, 2300 + i * 160, 0.07, 'triangle', 0.14 * scale, i * 0.09);
      playNoiseBurst(0.12 * scale, 1200, 0.12 * scale, 'bandpass', n * 0.09);
    } else if (beastId === 'sumit') {
      // Mouse: Sharp high-pitched rodent squeaks
      const squeaks = shortCall ? 2 : 3;
      for (let i = 0; i < squeaks; i++) {
        const t = i * 0.085;
        playTone(1850, 2750, 0.045, 'sine', 0.16, t);
        playTone(2750, 1550, 0.035, 'triangle', 0.12, t + 0.035);
      }
    } else if (beastId === 'vickey') {
      // Cat: Predatory panther snarl / yowl + hiss
      const dur = 0.38 * scale;
      playTone(540, 290, dur, 'sawtooth', 0.18 * scale, 0);
      playTone(620, 360, dur * 0.8, 'triangle', 0.12 * scale, 0.04);
      playNoiseBurst(0.24 * scale, 3200, 0.16 * scale, 'highpass', 0.05);
    } else if (beastId === 'ibu') {
      // Hippo: deep wet bellow - low detuned saws through a closing lowpass + a breathy huff
      const dur = 0.5 * scale;
      playTone(92, 48, dur, 'sawtooth', 0.26 * scale, 0);
      playTone(97, 52, dur * 0.9, 'sawtooth', 0.18 * scale, 0.02);
      playTone(46, 30, dur, 'sine', 0.3 * scale, 0);
      playNoiseBurst(0.22 * scale, 380, 0.2 * scale, 'lowpass', 0.03);
    } else if (beastId === 'sunmaya') {
      // Bee: angry wing buzz (detuned saws through a wobbling bandpass) + a sharp sting
      const dur = 0.42 * scale;
      const o1 = c.createOscillator();
      const o2 = c.createOscillator();
      const bp = c.createBiquadFilter();
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      const g = c.createGain();
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(228, now);
      o2.frequency.setValueAtTime(236, now);
      o1.frequency.linearRampToValueAtTime(262, now + dur);
      o2.frequency.linearRampToValueAtTime(270, now + dur);
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 2.2;
      lfo.frequency.value = 23;
      lfoGain.gain.value = 420;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.24 * scale, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      o1.connect(bp);
      o2.connect(bp);
      bp.connect(g);
      g.connect(c.destination);
      [o1, o2, lfo].forEach((o) => { o.start(now); o.stop(now + dur); });
      if (!shortCall) playTone(2400, 3400, 0.06, 'square', 0.08, dur * 0.8);
    } else if (beastId === 'adheesh') {
      // Elephant: Booming brassy trumpet + sub-bass stomp
      const dur = 0.58 * scale;
      playTone(180, 580, dur * 0.45, 'sawtooth', 0.24 * scale, 0);
      playTone(580, 410, dur * 0.55, 'sawtooth', 0.22 * scale, dur * 0.4);
      playTone(95, 48, 0.28 * scale, 'triangle', 0.22 * scale, 0);
    }
  }

  return {
    isMuted() {
      return muted;
    },
    isMusicOn() {
      return !musicOff;
    },
    // Music on / off on its own (sound effects and voices unaffected); remembered between visits
    setMusicOn(on) {
      musicOff = !on;
      try { localStorage.setItem('br_music_off', musicOff ? '1' : '0'); } catch {}
      poolEls().forEach((el) => { if (!el.__priming) el.muted = muted || musicOff; });
      if (musicOff) {
        if (cur) cur.el.pause();
        for (const el of fades.keys()) el.pause();
        fades.clear();
      } else if (!muted) {
        const k = wantKey;
        if (cur && cur.key === k) { setVol(cur.el, MUSIC_VOL); if (!volumeWorks) cur.el.volume = 1; playEl(cur.el); } else setMusic(k);
      }
      return !musicOff;
    },
    debugMusic(seek) {
      if (cur && seek != null) cur.el.currentTime = seek >= 0 ? seek : cur.el.duration + seek;
      return { want: wantKey, key: cur && cur.key, t: cur ? +cur.el.currentTime.toFixed(1) : null, dur: cur ? +(cur.el.duration || 0).toFixed(1) : null, vol: cur ? +cur.el.volume.toFixed(2) : null, paused: cur ? cur.el.paused : null, playing: pool.filter((a) => !a.paused && !a.muted).map((a) => (a.__src || '').split('/').pop().split('?')[0] + '@' + a.volume.toFixed(2)) };
    },
    // Title / intro / main menu / story
    startBGM() {
      inBattle = false;
      setMusic('title');
    },
    stopBGM() {
      if (cur && cur.el) {
        cur.el.pause();
        cur = null;
      }
      fades.clear();
    },
    // Character select (arcade and versus)
    startSelectBGM() {
      inBattle = false;
      setMusic('select');
    },
    // The engine names the stage as it loads; its track plays once the match is on
    setStageMusic(id) {
      stageKey = id || null;
      if (inBattle && stageKey) setMusic(stageKey);
    },
    // Rain storm ambience (no music): a steady hiss of rain while a rainy fight is on, faded in / out.
    // Called every frame with whether it should be on; cheap when nothing changes.
    setRainAmbience(on) {
      on = !!on && !muted;
      if (on === rainAmb.on) return;
      rainAmb.on = on;
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      if (on && !rainAmb.src) {
        // 4 s of noise, looped: pink-ish (filtered) so it reads as rain on the ground, not radio static
        const len = c.sampleRate * 4, buf = c.createBuffer(2, len, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const d = buf.getChannelData(ch); let b0 = 0, b1 = 0, b2 = 0;
          for (let i = 0; i < len; i++) {
            const w = Math.random() * 2 - 1;
            b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527;
            d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16 * (Math.random() < 0.0009 ? 2.2 : 1);   // + the odd heavy drop
          }
        }
        const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
        const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 420;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7200;
        const g = c.createGain(); g.gain.value = 0.0001;
        src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(c.destination);
        src.start();
        rainAmb.src = src; rainAmb.g = g;
      }
      if (!rainAmb.g) return;
      rainAmb.g.gain.cancelScheduledValues(now);
      rainAmb.g.gain.setValueAtTime(Math.max(0.0001, rainAmb.g.gain.value), now);
      rainAmb.g.gain.exponentialRampToValueAtTime(on ? RAIN_VOL : 0.0001, now + (on ? 2.5 : 1.2));
    },
    // Thunder for a lightning strike: a sharp crack (when close) and a long rolling rumble, arriving a
    // moment after the flash like real thunder (delay grows with distance; far strikes are softer and
    // have no crack)
    playThunder(vol = 1) {
      if (muted) return;
      const c = ensureContext();
      if (!c) return;
      const dist = Math.random();                                 // 0 = right overhead .. 1 = far off
      const t0 = c.currentTime + 0.15 + dist * 1.6;
      const dur = 3.2 + Math.random() * 2.2;
      const amp = vol * THUNDER_VOL * (1 - dist * 0.45);
      const len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(2, len, c.sampleRate);
      // brown noise rumble with a few rolling swells
      const rolls = Array.from({ length: 3 + Math.floor(Math.random() * 3) }, () => [Math.random() * 0.8, 0.4 + Math.random() * 0.6]);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch); let last = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
          let env = Math.exp(-t * 2.2) * 0.55;
          for (const [at, k] of rolls) env += k * Math.exp(-Math.pow((t - at) / 0.07, 2)) * (1 - t * 0.6);
          d[i] = last * 9 * env * (ch ? 0.92 + 0.08 * Math.sin(t * 9) : 1);
        }
      }
      const src = c.createBufferSource(); src.buffer = buf;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260 - dist * 110; lp.Q.value = 0.7;
      const g = c.createGain(); g.gain.value = amp;
      src.connect(lp); lp.connect(g); g.connect(c.destination);
      src.start(t0);
      if (dist < 0.55) {
        // the crack: a short bright tearing burst right at the start
        const cl = Math.floor(c.sampleRate * 0.45), cb = c.createBuffer(1, cl, c.sampleRate), cd = cb.getChannelData(0);
        for (let i = 0; i < cl; i++) { const t = i / cl; cd[i] = (Math.random() * 2 - 1) * Math.exp(-t * 7) * (Math.random() < 0.3 ? 1 : 0.4); }
        const cs = c.createBufferSource(); cs.buffer = cb;
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.5;
        const cg = c.createGain(); cg.gain.value = amp * 0.75 * (1 - dist);
        cs.connect(bp); bp.connect(cg); cg.connect(c.destination);
        cs.start(t0);
      }
    },
    resumeCurrentBGM() {
      unlockPool();
      if (muted || musicOff) return;
      if (!cur || cur.key !== wantKey) setMusic(wantKey);
      else if (cur.el.paused) playEl(cur.el);
    },
    startBattleBGM() {
      inBattle = true;
      setMusic(stageKey || 'select');
    },
    stopBattleBGM() {
      if (!inBattle) return;
      this.startBGM();
    },
    // The boss fight plays its stage's track like every other match
    startBossBGM() {
      this.startBattleBGM();
    },
    stopBossBGM() {
      if (!inBattle) return;
      this.startBGM();
    },
    toggleMute() {
      muted = !muted;
      poolEls().forEach((el) => { if (!el.__priming) el.muted = muted || musicOff; });
      if (muted) { if (cur) cur.el.pause(); }
      else setMusic(wantKey);
      if (winVoice) winVoice.muted = muted;
      if (loseVoice) loseVoice.muted = muted;
      if (chooseFighterVoice) chooseFighterVoice.muted = muted;
      if (vsBloodyBathVoice) vsBloodyBathVoice.muted = muted;
      Object.values(beastTransformVoices).forEach((v) => {
        if (v) v.muted = muted;
      });
      Object.values(beastPainVoices).forEach((v) => {
        if (v) v.muted = muted;
      });
      return muted;
    },
    playMenuSelect() {
      playTone(520, 680, 0.06, 'triangle', 0.12);
    },
    playMenuConfirm() {
      playTone(440, 880, 0.12, 'square', 0.12);
      playTone(660, 1120, 0.14, 'triangle', 0.12, 0.06);
    },
    playJump(isBeast = false, beastId = '') {
      playTone(190, 420, 0.14, 'sine', 0.12);
      if (isBeast) playBeastSound(beastId, true);
      else playHumanVoice('jump', voicePitch(beastId));
    },
    playPunch() {
      playNoiseBurst(0.07, 1600, 0.16, 'bandpass');
      playTone(280, 110, 0.06, 'triangle', 0.1);
    },
    playKick() {
      playNoiseBurst(0.11, 1100, 0.22, 'bandpass');
      playTone(220, 75, 0.11, 'sawtooth', 0.13);
    },
    playAttackVoice(beastId, isBeast, heavy = false) {
      if (isBeast) {
        playBeastSound(beastId, true);
      } else {
        playHumanVoice(heavy ? 'heavy' : 'attack', voicePitch(beastId));
      }
    },
    // Beasts take hits silently (their recorded pain calls sounded comical); humans still grunt
    playHitVoice(beastId, isBeast) {
      if (isBeast) return;
      playHumanVoice('hit', voicePitch(beastId));
    },
    // Landed strike: recorded punch / kick impact with a little pitch variety so combos don't sound
    // copy-pasted; heavy hits play lower and louder
    playImpact(kind = 'punch', heavy = false) {
      if (muted) return;
      const rate = (heavy ? 0.9 : 1) * (0.95 + Math.random() * 0.1);
      if (!playSample(kind === 'kick' ? 'kick' : 'punch', heavy ? 1.0 : 0.85, rate)) this.playHit(heavy);
    },
    // Fence smashed by a knocked-out body: crunch + clatter + debris rain
    playFenceBreak() {
      if (muted) return;
      playSample('kick', 1.0, 0.62);
      playNoiseBurst(0.45, 900, 0.36, 'lowpass');
      playNoiseBurst(0.3, 3200, 0.16, 'highpass', 0.04);
      playTone(420, 160, 0.22, 'square', 0.08, 0.02);
      for (let i = 0; i < 5; i++) playNoiseBurst(0.05, 1800 + Math.random() * 2400, 0.1, 'bandpass', 0.18 + i * 0.09 + Math.random() * 0.05);
    },
    // A ring-out body plunging into water: low whump + a hiss of spray + droplets
    playSplash(heavy = true) {
      if (muted) return;
      playNoiseBurst(heavy ? 0.6 : 0.45, 520, heavy ? 0.42 : 0.3, 'lowpass');
      playNoiseBurst(0.5, 2600, 0.2, 'highpass', 0.03);
      playTone(150, 55, 0.3, 'sine', 0.22);
      for (let i = 0; i < 6; i++) playNoiseBurst(0.04, 2200 + Math.random() * 2600, 0.07, 'bandpass', 0.25 + i * 0.08 + Math.random() * 0.06);
    },
    // A body hitting the floor (knockdowns, launches, KOs)
    playFall(heavy = true) {
      if (muted) return;
      if (!playSample('fall', heavy ? 1.1 : 0.85, 0.96 + Math.random() * 0.08)) {
        playNoiseBurst(0.3, 420, 0.32, 'lowpass');
        playTone(110, 40, 0.24, 'sine', 0.26);
      }
    },
    // Drill Talon (Bee): launch whoosh + buzz, the drilling dive whine, and the finisher crunch
    playDrillTalon(kind = 'launch') {
      if (muted) return;
      if (kind === 'launch') {
        playNoiseBurst(0.28, 900, 0.26, 'bandpass');
        playTone(180, 720, 0.3, 'sawtooth', 0.12);
        playBeastSound('sunmaya', true);
      } else if (kind === 'dive') {
        playTone(1500, 380, 0.36, 'sawtooth', 0.11);
        playTone(1520, 400, 0.36, 'square', 0.06);
        playNoiseBurst(0.34, 2400, 0.18, 'highpass');
      } else {
        playNoiseBurst(0.3, 600, 0.38, 'lowpass');
        playTone(140, 40, 0.28, 'sawtooth', 0.28);
        playTone(2600, 900, 0.12, 'square', 0.08);
      }
    },
    // Beast chain finishers: spin whoosh (crescent kick), hop grunt, ground-shaking slam, launch crunch
    // a preloaded clip from SAMPLE_SRC (false while it is still decoding)
    playClip(key, volume = 1, rate = 1, dur = 0) {
      if (muted) return false;
      return playSample(key, volume, rate, dur);
    },
    playShout(kind = 'short', pitch = 1) { if (!muted) playShout(kind, pitch); },
    playTake(key, volume = 1) { return !muted && playTake(key, volume); },
    hasClip(key) { return !!samples[key]; },
    _shoutInto: shoutInto,   // (offline preview / tests)
    playFinisher(kind = 'impact') {
      if (muted) return;
      if (kind === 'ignite') {
        // flame ignition: a rushing roar that swells, with a crackle on top
        for (let i = 0; i < 4; i++) playNoiseBurst(0.55, 380 + i * 420, 0.22, 'bandpass', i * 0.05);
        playNoiseBurst(0.4, 4200, 0.08, 'highpass', 0.12);
        playTone(70, 140, 0.5, 'sawtooth', 0.12);
        return;
      }
      if (kind === 'chargeLong') {
        // the super freeze (~1 s): a hum climbing under a shimmer of gathering energy, then a snap
        playTone(70, 300, 0.95, 'sawtooth', 0.07);
        playTone(140, 600, 0.95, 'sine', 0.09);
        for (let i = 0; i < 6; i++) playNoiseBurst(0.12, 2200 + i * 600, 0.05 + i * 0.014, 'bandpass', i * 0.15);
        playNoiseBurst(0.1, 6500, 0.2, 'highpass', 0.95);
        playTone(1500, 520, 0.16, 'triangle', 0.13, 0.95);
        return;
      }
      if (kind === 'charge') {
        // super charge: energy gathering into a fist - a rising hum, a shimmering sweep, a bright snap
        playTone(110, 440, 0.34, 'sawtooth', 0.09);
        playTone(220, 880, 0.3, 'sine', 0.12, 0.02);
        playNoiseBurst(0.3, 3200, 0.12, 'bandpass', 0.02);
        playNoiseBurst(0.08, 6000, 0.16, 'highpass', 0.27);
        playTone(1200, 600, 0.12, 'triangle', 0.1, 0.27);
        return;
      }
      if (kind === 'fireburst') {
        // fire-burst punch: a hard thump wrapped in a short flame whoomp
        playNoiseBurst(0.09, 900, 0.36, 'lowpass');
        playNoiseBurst(0.22, 1600, 0.24, 'bandpass', 0.01);
        playNoiseBurst(0.12, 5200, 0.1, 'highpass', 0.02);
        playTone(150, 55, 0.12, 'square', 0.12);
        return;
      }
      if (kind === 'gundraw') {
        // twin pistols drawn: leather scrape, two slide racks, a hammer click
        playNoiseBurst(0.16, 2400, 0.16, 'bandpass');
        for (let i = 0; i < 2; i++) {
          playNoiseBurst(0.05, 3600, 0.24, 'highpass', 0.14 + i * 0.12);
          playTone(1900, 900, 0.04, 'square', 0.08, 0.15 + i * 0.12);
        }
        playTone(3200, 2600, 0.02, 'square', 0.07, 0.4);
        return;
      }
      if (kind === 'gunboom') {
        // the heavy finishing shot: deep concussive boom under the gunshot sample
        playNoiseBurst(0.9, 220, 0.5, 'lowpass');
        playNoiseBurst(0.35, 1800, 0.22, 'bandpass', 0.01);
        playTone(70, 22, 0.8, 'sine', 0.5);
        return;
      }
      if (kind === 'holster') {
        playNoiseBurst(0.12, 1800, 0.12, 'bandpass');
        playTone(2600, 2100, 0.025, 'square', 0.06, 0.1);
        playTone(2600, 2100, 0.025, 'square', 0.06, 0.22);
        return;
      }
      if (kind === 'kickwhoosh') {
        playNoiseBurst(0.18, 900, 0.22, 'bandpass');
        playNoiseBurst(0.12, 2600, 0.1, 'highpass', 0.03);
        return;
      }
      if (kind === 'fireblast') {
        // heavy explosive blast for the 5th strike
        playNoiseBurst(1.1, 260, 0.55, 'lowpass');
        playNoiseBurst(0.6, 1300, 0.3, 'bandpass', 0.02);
        playNoiseBurst(0.5, 4800, 0.14, 'highpass', 0.05);
        playTone(85, 24, 0.9, 'sine', 0.5);
        playTone(140, 36, 0.5, 'sawtooth', 0.22);
        return;
      }
      if (kind === 'spin') {
        playNoiseBurst(0.32, 1400, 0.26, 'bandpass');
        playNoiseBurst(0.22, 2600, 0.14, 'bandpass', 0.12);
        playTone(260, 620, 0.26, 'triangle', 0.08);
      } else if (kind === 'slap') {
        // open-palm slap: a sharp high crack over a meaty thud
        playNoiseBurst(0.07, 3400, 0.34, 'highpass');
        playNoiseBurst(0.09, 700, 0.3, 'lowpass');
        playTone(240, 90, 0.07, 'square', 0.1);
      } else if (kind === 'whiff') {
        playNoiseBurst(0.08, 1800, 0.1, 'bandpass');
      } else if (kind === 'thunder') {
        // the double-palm finisher: a thunderous boom
        playNoiseBurst(0.9, 220, 0.5, 'lowpass');
        playNoiseBurst(0.35, 2600, 0.22, 'highpass');
        playTone(90, 28, 0.8, 'sine', 0.45);
        playTone(160, 40, 0.4, 'sawtooth', 0.22);
      } else if (kind === 'cyclone') {
        // Screw Upper: a howling wind vortex - layered band-passed gusts rising in pitch + a low roar
        for (let i = 0; i < 6; i++) playNoiseBurst(0.42, 500 + i * 260, 0.2, 'bandpass', i * 0.11);
        playTone(220, 880, 0.9, 'sawtooth', 0.05);
        playTone(330, 1320, 0.9, 'triangle', 0.06, 0.08);
        playNoiseBurst(0.9, 260, 0.22, 'lowpass');
      } else if (kind === 'hop') {
        playNoiseBurst(0.2, 500, 0.2, 'lowpass');
        playTone(140, 220, 0.18, 'sine', 0.14);
      } else if (kind === 'slam') {
        if (!playSample('fall', 1.4, 0.7)) playNoiseBurst(0.3, 420, 0.32, 'lowpass');
        playNoiseBurst(0.6, 260, 0.42, 'lowpass');
        playTone(78, 26, 0.55, 'sine', 0.42);
        playTone(150, 40, 0.3, 'sawtooth', 0.2);
      } else {
        playNoiseBurst(0.3, 650, 0.38, 'lowpass');
        playTone(160, 38, 0.3, 'sawtooth', 0.28);
        playTone(2200, 700, 0.1, 'square', 0.07);
      }
    },
    playHit(heavy = false) {
      if (heavy) {
        playNoiseBurst(0.16, 750, 0.34, 'lowpass');
        playTone(150, 42, 0.18, 'sawtooth', 0.26);
      } else {
        playNoiseBurst(0.09, 1200, 0.24, 'lowpass');
        playTone(210, 70, 0.1, 'square', 0.16);
      }
    },
    // Distant T-rex roar (Raptor Ridge): a deep throaty bellow with a rasping growl, ~2.6 s
    playDinoRoar(vol = 0.55) {
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime, dur = 2.6;
      const out = c.createGain();
      out.gain.setValueAtTime(0.0001, now);
      out.gain.exponentialRampToValueAtTime(vol * 0.5, now + 0.35);
      out.gain.setValueAtTime(vol * 0.5, now + dur * 0.62);
      out.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 1.4;
      lp.frequency.setValueAtTime(380, now);
      lp.frequency.linearRampToValueAtTime(900, now + 0.5);
      lp.frequency.exponentialRampToValueAtTime(240, now + dur);
      lp.connect(out); out.connect(c.destination);
      // two detuned saws + sub, slow pitch fall, with a wobbling throat vibrato
      const vib = c.createOscillator(), vibG = c.createGain();
      vib.frequency.value = 7.5; vibG.gain.value = 6;
      vib.connect(vibG);
      [[78, 'sawtooth', 0.5], [83, 'sawtooth', 0.4], [39, 'triangle', 0.8]].forEach(([f, type, g]) => {
        const o = c.createOscillator(), og = c.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f * 0.8, now);
        o.frequency.linearRampToValueAtTime(f * 1.1, now + 0.45);
        o.frequency.exponentialRampToValueAtTime(f * 0.62, now + dur);
        vibG.connect(o.frequency);
        og.gain.value = g;
        o.connect(og); og.connect(lp);
        o.start(now); o.stop(now + dur + 0.05);
      });
      vib.start(now); vib.stop(now + dur + 0.05);
      // breath rasp: band-passed noise riding the bellow
      const len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(i / c.sampleRate * 2 * Math.PI * 23));
      const ns = c.createBufferSource(); ns.buffer = buf;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.9;
      const ng = c.createGain(); ng.gain.value = 0.55;
      ns.connect(bp); bp.connect(ng); ng.connect(lp);
      ns.start(now); ns.stop(now + dur);
    },
    // Grizzly roar (Raptor Ridge bear): shorter and higher than the T-rex - a snarling bellow with a
    // fast throat flutter and a lot of breath, ~1.8 s
    playBearRoar(vol = 0.6) {
      if (muted) return;
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime, dur = 1.8;
      const out = c.createGain();
      out.gain.setValueAtTime(0.0001, now);
      out.gain.exponentialRampToValueAtTime(vol * 0.55, now + 0.18);
      out.gain.setValueAtTime(vol * 0.55, now + dur * 0.55);
      out.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 2.2;
      lp.frequency.setValueAtTime(700, now);
      lp.frequency.linearRampToValueAtTime(1500, now + 0.3);
      lp.frequency.exponentialRampToValueAtTime(380, now + dur);
      lp.connect(out); out.connect(c.destination);
      const vib = c.createOscillator(), vibG = c.createGain();
      vib.frequency.value = 13; vibG.gain.value = 14;
      vib.connect(vibG);
      [[128, 'sawtooth', 0.5], [136, 'sawtooth', 0.4], [64, 'triangle', 0.7]].forEach(([f, type, g]) => {
        const o = c.createOscillator(), og = c.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f * 0.85, now);
        o.frequency.linearRampToValueAtTime(f * 1.15, now + 0.25);
        o.frequency.exponentialRampToValueAtTime(f * 0.6, now + dur);
        vibG.connect(o.frequency);
        og.gain.value = g;
        o.connect(og); og.connect(lp);
        o.start(now); o.stop(now + dur + 0.05);
      });
      vib.start(now); vib.stop(now + dur + 0.05);
      const len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (0.5 + 0.5 * Math.sin(i / c.sampleRate * 2 * Math.PI * 31));
      const ns = c.createBufferSource(); ns.buffer = buf;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
      const ng = c.createGain(); ng.gain.value = 0.8;
      ns.connect(bp); bp.connect(ng); ng.connect(lp);
      ns.start(now); ns.stop(now + dur);
    },
    playBlock() {
      if (muted) return;
      if (playSample('block', 0.9, 0.96 + Math.random() * 0.08)) return;
      playTone(720, 420, 0.08, 'square', 0.14);
      playTone(1080, 640, 0.09, 'triangle', 0.12, 0.02);
    },
    // just the per-beast transformation call (sample), e.g. replayed by Adheesh's Trunk Throw
    playTransformVoice(beastId) {
      this.playTransform(beastId, true);
    },
    playTransform(beastId = 'munna', voiceOnly = false) {
      if (!muted) {
        const key = beastId || 'munna';
        // per-beast transformation call (null = synthesized only)
        const TRANSFORM_VOICE = { krishna: 'assets/sfx/rooster_crow.mp3', sumit: 'assets/sfx/mouse_transform.mp3', vickey: 'assets/sfx/cat_transform.mp3', adheesh: 'assets/sfx/elephant_transform.mp3', suwas: 'assets/sfx/monkey_transform.mp3', sunil: 'assets/sfx/sunil_transform.mp3', beemal: 'assets/sfx/beemal_transform.mp3', sarin: 'assets/sfx/sarin_transform.mp3', dinesh: 'assets/sfx/dinesh_mole_transform.mp3', sunmaya: 'assets/sfx/bee_transform.mp3', ibu: 'assets/sfx/hippo_transform.mp3', ayasha: 'assets/sfx/falcon_transform.mp3', nirbhaya: 'assets/sfx/ant_transform.mp3', munna: 'assets/sfx/tiger_transform.mp3' };
        const src = key in TRANSFORM_VOICE ? TRANSFORM_VOICE[key] : null;
        if (src && !beastTransformVoices[key]) {
          const v = new Audio(src);
          v.volume = 1.0;
          beastTransformVoices[key] = v;
        }
        const voice = beastTransformVoices[key];
        if (voice) {
          voice.muted = muted;
          voice.currentTime = 0;
          voice.volume = 1;
          voice.play().catch(() => {});
          // long clips are cut short: [fade starts, silent by] in seconds
          const FADE = { beemal: [3, 5] };
          const fade = FADE[key];
          if (voice.__fadeTimer) clearInterval(voice.__fadeTimer);
          if (fade) {
            const t0 = performance.now();
            voice.__fadeTimer = setInterval(() => {
              const t = (performance.now() - t0) / 1000;
              if (t >= fade[1]) {
                voice.pause();
                voice.volume = 1;
                clearInterval(voice.__fadeTimer);
                voice.__fadeTimer = null;
              } else if (t > fade[0]) {
                voice.volume = Math.max(0, 1 - (t - fade[0]) / (fade[1] - fade[0]));
              }
            }, 50);
          }
        }
      }
      if (voiceOnly) return;
      playNoiseBurst(0.35, 950, 0.24, 'bandpass');
      playTone(110, 320, 0.22, 'sawtooth', 0.16);
      playBeastSound(beastId, false);
    },
    playChooseFighter() {
      if (muted) return;
      if (!chooseFighterVoice) {
        chooseFighterVoice = new Audio('assets/choose_fighters.mp3');
        chooseFighterVoice.volume = 0.95;
      }
      chooseFighterVoice.muted = muted;
      chooseFighterVoice.currentTime = 0;
      chooseFighterVoice.play().catch(() => {});
    },
    playVsAnnounce() {
      if (muted) return;
      if (!vsBloodyBathVoice) {
        vsBloodyBathVoice = new Audio('assets/vs_bloody_bath.wav');
        vsBloodyBathVoice.volume = 0.98;
      }
      vsBloodyBathVoice.muted = muted;
      vsBloodyBathVoice.currentTime = 0;
      vsBloodyBathVoice.play().catch(() => {});
    },
    playRoundAnnounce(roundNum = 1) {
      if (muted) return;
      playSample(roundNum === 1 ? 'round1' : roundNum === 2 ? 'round2' : 'round3', 1.2);
    },
    playRoundStart() {
      if (!muted && playSample('fight', 1.35)) return;
      playTone(330, 440, 0.12, 'square', 0.10);
      playTone(440, 660, 0.18, 'square', 0.12, 0.12);
    },
    // KO call only on a real knockout; a time-over just gets the low impact thud
    playKO(voice = true, loserId = '') {
      // the knocked-out fighter's death cry: her own for Sunmaya, otherwise one of two at random
      if (!muted && voice && !(FEMALE_VOICES.has(loserId) && playSample('sunmaya_death', 1.15)) && !(loserId === 'vickey' && playSample('vickey_death', 1.15))) {
        playSample(Math.random() < 0.5 ? 'death' : 'death2', 1.1);
      }
      if (!muted && (!voice || playSample('ko', 1.25))) {
        playNoiseBurst(0.42, 550, 0.3, 'lowpass');
        return;
      }
      playNoiseBurst(0.42, 550, 0.35, 'lowpass');
      playTone(440, 110, 0.45, 'sawtooth', 0.22);
      playTone(330, 82, 0.52, 'square', 0.18, 0.12);
    },
    playWin() {
      if (muted) return;
      if (!winVoice) {
        winVoice = new Audio('assets/you_win.wav');
        winVoice.volume = 0.95;
      }
      winVoice.muted = muted;
      winVoice.currentTime = 0;
      winVoice.play().catch(() => {});
    },
    playLose() {
      if (muted) return;
      if (!loseVoice) {
        loseVoice = new Audio('assets/you_lose.wav');
        loseVoice.volume = 0.95;
      }
      loseVoice.muted = muted;
      loseVoice.currentTime = 0;
      loseVoice.play().catch(() => {});
    }
  };
})();
