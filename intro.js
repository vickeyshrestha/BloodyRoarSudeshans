// Launch sequence: "VICKEY ENTERTAINMENT presents" -> Prologue Video -> "SUDESHANS ROAR" title -> PRESS START -> main menu.
// Runs before the engine's own title screen and hands over by pressing its START button, so the
// usual menu flow (fullscreen on phones, menu music) runs from the player's own tap.
(function () {
  'use strict';
  const root = document.getElementById('intro-seq');
  if (!root) return;
  const presents = root.querySelector('.presents-screen');
  const prologueScreen = root.querySelector('.prologue-video-screen');
  const prologueVideo = document.getElementById('intro-prologue-video');
  const btnSkipPrologue = document.getElementById('btn-skip-prologue');
  const soundHint = document.getElementById('prologue-sound-hint');
  // the launch video: full quality from disk in the native apps; on the web a lighter encode of the
  // same cut (same 720p, about half the size). Set here rather than in the HTML so the web never
  // fetches the big file; it starts buffering during the presents card, just before it plays.
  if (prologueVideo && !prologueVideo.getAttribute('src')) {
    prologueVideo.src = window.BR_NATIVE ? 'assets/sudeshan_roar_prologue.mp4?v=3' : 'assets/sudeshan_roar_prologue_web.mp4?v=1';
  }
  const title = root.querySelector('.roar-screen');
  const btn = document.getElementById('btn-press-start');
  let phase = 'presents';
  let timer = 0;
  let prologueCanSkip = false;
  const hasFx = typeof SoundFX !== 'undefined';

  function showPrologue() {
    if (phase !== 'presents') return;
    if (!prologueScreen || !prologueVideo) {
      showTitle();
      return;
    }
    phase = 'prologue';
    clearTimeout(timer);
    presents.classList.add('hidden');
    prologueScreen.classList.remove('hidden');
    prologueCanSkip = false;
    setTimeout(() => { prologueCanSkip = true; }, 450);

    // Pause title BGM during the prologue video so the video's audio plays cleanly
    if (hasFx && typeof SoundFX.stopBGM === 'function') SoundFX.stopBGM();

    prologueVideo.currentTime = 0;
    prologueVideo.muted = false;
    prologueVideo.play().catch(() => {
      // Mobile Safari (no tap yet) refuses sound: play muted and ask for a tap to turn the sound on
      prologueVideo.muted = true;
      prologueVideo.play().then(() => setHint('sound')).catch(() => setHint('play'));
    });
  }

  // small pill over the video: 'sound' = playing muted, tap for audio; 'play' = blocked entirely
  function setHint(mode) {
    if (!soundHint) return;
    if (!mode) { soundHint.classList.add('hidden'); return; }
    soundHint.textContent = mode === 'play' ? '\u25B6  Tap to play' : '\uD83D\uDD0A  Tap for sound';
    soundHint.classList.remove('hidden');
  }
  // any tap on the video (never the skip): sound on / start playback - it does NOT skip
  function wakePrologue() {
    if (phase !== 'prologue' || !prologueVideo) return;
    if (prologueVideo.muted || prologueVideo.paused) {
      prologueVideo.muted = false;
      const pr = prologueVideo.play();
      if (pr && pr.catch) pr.catch(() => { prologueVideo.muted = true; prologueVideo.play().catch(() => {}); });
    }
    setHint(null);
  }

  function showTitle() {
    if (phase !== 'presents' && phase !== 'prologue') return;
    phase = 'title';
    clearTimeout(timer);
    if (prologueVideo) {
      prologueVideo.pause();
      prologueVideo.removeAttribute('src');
      prologueVideo.load();
    }
    if (prologueScreen) prologueScreen.classList.add('hidden');
    setHint(null);
    presents.classList.add('hidden');
    title.classList.remove('hidden');
    if (hasFx) { SoundFX.startBGM(); SoundFX.resumeCurrentBGM(); }
    // the button only takes input once the title has landed (no accidental double-skip)
    setTimeout(() => { if (phase === 'title') { btn.disabled = false; btn.focus({ preventScroll: true }); } }, 900);
  }

  function proceed() {
    if (phase !== 'title' || btn.disabled) return;
    phase = 'done';
    root.classList.add('intro-out');
    document.body.classList.remove('intro-active');
    const start = document.getElementById('btn-start');
    if (start) start.click();   // same path as the old START button: menu, fullscreen on phones
    setTimeout(() => root.remove(), 450);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('pointerdown', music, true);
    window.removeEventListener('keydown', music, true);
  }

  // Dev Mode: typing the code on the PRESS START screen unlocks it (a DEV MODE plate on the main menu)
  const DEV_CODE = 'vickeyshrestha';
  let typed = '';
  const devToast = document.getElementById('dev-toast');
  function devLetter(k) {
    if (phase !== 'title' || !/^[a-z]$/i.test(k)) return;
    typed = (typed + k.toLowerCase()).slice(-DEV_CODE.length);
    if (typed !== DEV_CODE) return;
    typed = '';
    const already = localStorage.getItem('br_dev') === '1';
    try { localStorage.setItem('br_dev', '1'); } catch {}
    window.dispatchEvent(new Event('br-dev-unlocked'));
    if (hasFx && SoundFX.playMenuConfirm) SoundFX.playMenuConfirm();
    if (devToast) {
      devToast.textContent = already ? 'DEV MODE IS ON' : 'DEV MODE UNLOCKED';
      devToast.classList.remove('hidden', 'show');
      void devToast.offsetWidth;
      devToast.classList.add('show');
    }
  }

  // While the intro is up it owns the keyboard (the engine must not see Enter/Space)
  function onKey(e) {
    if (phase === 'done') return;
    e.stopPropagation();
    devLetter(e.key || '');
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
      e.preventDefault();
      if (phase === 'presents') showPrologue();
      else if (phase === 'prologue' && prologueCanSkip && e.key === 'Escape') showTitle();   // keyboard: Esc skips
      else if (phase === 'prologue') wakePrologue();
      else if (phase === 'title') proceed();
    }
  }

  // Title music plays ONLY once the Press Start ("SUDESHANS ROAR") screen appears
  const music = () => {
    if (phase === 'prologue') return;   // the prologue screen's own handler deals with taps
    if (hasFx && phase === 'title') {
      SoundFX.startBGM();
      SoundFX.resumeCurrentBGM();
    }
  };
  window.addEventListener('pointerdown', music, { capture: true, passive: true });
  window.addEventListener('keydown', music, true);
  document.body.classList.add('intro-active');
  btn.disabled = true;
  window.addEventListener('keydown', onKey, true);
  presents.addEventListener('pointerdown', showPrologue);
  if (prologueVideo) {
    prologueVideo.addEventListener('ended', showTitle);
    prologueVideo.addEventListener('error', showTitle);
  }
  if (btnSkipPrologue) {
    btnSkipPrologue.addEventListener('click', (e) => {
      e.stopPropagation();
      showTitle();
    });
  }
  if (prologueScreen) {
    // taps on the video only wake the sound / playback; ONLY the SKIP button skips
    prologueScreen.addEventListener('pointerdown', (e) => {
      if (btnSkipPrologue && btnSkipPrologue.contains(e.target)) return;
      wakePrologue();
    });
  }
  btn.addEventListener('click', proceed);
  title.addEventListener('pointerdown', (e) => { if (e.target === title) proceed(); });
  timer = setTimeout(showPrologue, 4000);
})();
