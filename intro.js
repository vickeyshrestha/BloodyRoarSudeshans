// Launch sequence: "VICKEY ENTERTAINMENT presents" -> "SUDESHANS ROAR" title -> PRESS START -> main menu.
// Runs before the engine's own title screen and hands over by pressing its START button, so the
// usual menu flow (fullscreen on phones, menu music) runs from the player's own tap.
(function () {
  'use strict';
  const root = document.getElementById('intro-seq');
  if (!root) return;
  const presents = root.querySelector('.presents-screen');
  const title = root.querySelector('.roar-screen');
  const btn = document.getElementById('btn-press-start');
  let phase = 'presents';
  let timer = 0;

  function showTitle() {
    if (phase !== 'presents') return;
    phase = 'title';
    clearTimeout(timer);
    presents.classList.add('hidden');
    title.classList.remove('hidden');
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
      if (phase === 'presents') showTitle(); else proceed();
    }
  }

  // Title music from the VICKEY ENTERTAINMENT card on (browsers hold it until the first tap / key;
  // the desktop app autoplays)
  const hasFx = typeof SoundFX !== 'undefined';
  const music = () => { if (hasFx && phase !== 'done') { SoundFX.startBGM(); SoundFX.resumeCurrentBGM(); } };
  if (hasFx) SoundFX.startBGM();
  window.addEventListener('pointerdown', music, { capture: true, passive: true });
  window.addEventListener('keydown', music, true);
  document.body.classList.add('intro-active');
  btn.disabled = true;
  window.addEventListener('keydown', onKey, true);
  presents.addEventListener('pointerdown', showTitle);
  btn.addEventListener('click', proceed);
  title.addEventListener('pointerdown', (e) => { if (e.target === title) proceed(); });
  timer = setTimeout(showTitle, 4000);
})();
