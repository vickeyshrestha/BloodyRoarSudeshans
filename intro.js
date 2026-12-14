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
      // Mobile/browser autoplay fallback if no user gesture yet
      prologueVideo.muted = true;
      prologueVideo.play().catch(() => {
        showTitle();
      });
    });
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

  // While the intro is up it owns the keyboard (the engine must not see Enter/Space)
  function onKey(e) {
    if (phase === 'done') return;
    e.stopPropagation();
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
      e.preventDefault();
      if (phase === 'presents') showPrologue();
      else if (phase === 'prologue' && prologueCanSkip) showTitle();
      else if (phase === 'title') proceed();
    }
  }

  // Title music from the VICKEY ENTERTAINMENT card on (browsers hold it until the first tap / key;
  // the desktop app autoplays)
  const music = () => {
    if (phase === 'prologue' && prologueVideo && prologueVideo.muted) {
      prologueVideo.muted = false;
      return;
    }
    if (hasFx && phase !== 'done' && phase !== 'prologue') {
      SoundFX.startBGM();
      SoundFX.resumeCurrentBGM();
    }
  };
  if (hasFx) SoundFX.startBGM();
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
    prologueScreen.addEventListener('pointerdown', (e) => {
      if (e.target === btnSkipPrologue) return;
      if (prologueVideo && prologueVideo.muted) {
        prologueVideo.muted = false;
      } else if (prologueCanSkip) {
        showTitle();
      }
    });
  }
  btn.addEventListener('click', proceed);
  title.addEventListener('pointerdown', (e) => { if (e.target === title) proceed(); });
  timer = setTimeout(showPrologue, 4000);
})();
