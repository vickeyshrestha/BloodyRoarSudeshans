// Gallery: CONCEPT ART / FIGHTERS / MOVIES. A classic extras screen: a category bar on top, a big
// showcase with its info panel, and a thumbnail strip below. Arrows (or a pad's D-pad) browse:
// left / right walk the strip, up / down switch the category, Enter views (art full size, a fighter's
// other form, a movie), Esc / B goes back. Mouse and touch: tap a tab, a thumbnail or the showcase.
// The engine opens it (Gallery.open) and passes keys on (Gallery.key) while gameMode is 'GALLERY'.
(function () {
  'use strict';
  const screen = document.getElementById('gallery-screen');
  if (!screen) return;
  const $ = (id) => document.getElementById(id);
  const tabsEl = $('gx-tabs'), stageEl = $('gx-stage'), stripEl = $('gx-strip'), countEl = $('gx-count');
  const viewer = $('gx-viewer'), viewImg = $('gx-view-img'), viewVideo = $('gx-view-video'), viewCap = $('gx-view-cap');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fx = (name) => { try { if (typeof SoundFX !== 'undefined' && SoundFX[name]) SoundFX[name](); } catch {} };

  const ART = [
    ['keyart', 'Breed of 2060 B.S.', 'Key art', 'The whole crew lines up on a Kathmandu rooftop at sundown, prayer flags snapping in the wind. Behind each of them stands what they really are: ordinary people, extraordinary beasts, one city skyline.'],
    ['durbar-square', 'Durbar Square', 'Stage concept: twilight showdown', 'The Black Panther and the Gray Elephant lock fists on rain-slick stone between the pagodas, lanterns glowing overhead while the crowd packs the temple steps.'],
    ['vickey', 'Vickey', 'The Black Panther / Mastermind', 'An executive in a long black coat and glasses on one side, a scarred black panther in tattered cloth on the other, with the morph stages in between.'],
    ['adheesh', 'Adheesh', 'Tactical Gray Elephant / Heavyweight', 'Leather-jacket brawler turned tusked heavyweight: military vest, cargo trousers, taped fists and studies of the tusks.'],
    ['sunmaya', 'Sunmaya', 'The Golden Bee / Aerial Striker', 'From a red patterned jacket to gold chitin armor, translucent wings, antennae and blade gauntlets built for diving attacks.'],
    ['beemal-munna', 'Beemal & Munna', 'The Monk and the Bengal Tiger', 'Beemal\'s saffron robes crackle with a ki aura; Munna leaps from a football jersey into a snarling feral striker.'],
    ['sunil', 'Sunil', 'The Shadow Feline / Street Brawler', 'The bowler hat and worn purple trench coat survive the change: claws, pointed ears and a long tail grow out from under them.'],
    ['sumit', 'Sumit', 'Street Rat / Hyper-Agile Hustler', 'Orange track jacket, purple trousers and high-tops, plus whiskers, incisors and a balancing tail sketched in strike schematics.'],
    ['suwas-ibu', 'Suwas & Ibu', 'Muay Thai Macaque and Hippo Grappler', 'A macaque in Muay Thai shorts throwing elbows and knees, and the first pass of Ibu\'s hippo: hip mass and heavyweight grapples.'],
    ['sarin-ibu-dinesh', 'Sarin, Ibu & Dinesh', 'Dive-bar brawler, hockey hippo, mole', 'Sarin at the bar, Ibu in hockey gear beside his hippo, and Dinesh\'s underground mole with excavator claws.'],
    ['anita', 'Anita', 'The Australian Kangaroo / Kickboxing Striker', 'Expedition gear and taped fists in human form; as the kangaroo she keeps the harness, gains powerful legs and fights balanced on her tail.'],
    ['ayasha', 'Ayasha', 'The Falcon / Aerial Taekwondo Striker', 'A black-belt dobok in human form; as the falcon she keeps the belt and the torn dobok, with feathered brows, talon feet and a wingspan built for diving kicks.']
  ].map(([file, name, role, desc]) => ({ key: 'art:' + file, name, role, desc, thumb: `assets/gallery/concept/${file}-sm.webp`, full: `assets/gallery/concept/${file}.webp` }));

  // the website's one-line bios, in its roster order
  const BIOS = {
    munna: 'Agile mountain striker with razor tiger claws and a knockback kick.',
    vickey: 'Hurricane Kick and Rising Dragon as a man; Tornado Claw and Soaring Kick as the panther.',
    adheesh: 'A towering juggernaut: thick hide, ivory tusks, crushing power.',
    sunmaya: 'Acrobatic kickboxer whose Bee dives in with the spinning Drill Talon.',
    beemal: 'Ignites Blazing Ascent, a 5-hit flaming uppercut, then awakens the monk.',
    ibu: 'Hockey enforcer whose hippo flattens foes with a ground-shaking body slam.',
    sunil: 'Bowler-hatted trench-coat phantom who becomes an eerie shadow cat.',
    sumit: 'Lean, feral and blisteringly evasive, with razor claws.',
    dinesh: 'Hundred Palm Barrage on the punch chain, the spinning Burrow Drill on kicks.',
    suwas: 'Muay Thai flying-knee rush, and the monkey\'s 5-hit Screw Upper tornado.',
    nirbhaya: 'Armored brawler whose Ant chains end in the Mandible Rush, a 5-hit rocket dash.',
    krishna: 'Rooster martial artist with a 5-hit, wing-spread Beak Rush.',
    sarin: 'The 6-kick Whirlwind Rush, then twin pistols as the rooster.',
    anita: 'Boot Snare kicks, then the Kangaroo\'s Skyward Bloom and Outback Cyclone.',
    ayasha: 'Taekwondo prodigy: Moonrise Flip and the 9-kick Falcon Dive, then the Falcon\'s Maximum Falcon ricochet.',
    laxman: 'The principal, secretly a vampire: Blood Bolt, Night Dive, Mist Step and the draining Crimson Bite.'
  };
  const ROSTER_ORDER = Object.keys(BIOS);
  function fighters() {
    const all = typeof FIGHTERS !== 'undefined' ? FIGHTERS : [];
    // (a locked secret fighter stays out of the gallery until he is unlocked)
    const open = (f) => !(typeof isFighterLocked === 'function' && isFighterLocked(f));
    return ROSTER_ORDER.map((id) => all.find((f) => f.id === id)).filter(Boolean)
      .concat(all.filter((f) => !BIOS[f.id] && f.portraitSrc)).filter(open);
  }

  const storyCleared = () => {
    try { if (localStorage.getItem('br_story_cleared') === '1') return true; } catch {}
    return !!(window.BRDev && window.BRDev.unlockAll);
  };
  const MOVIES = [
    {
      key: 'movie:prologue', name: 'Prologue', role: 'Breed of 2060 B.S.', desc: 'The opening movie: the Class of 2004 and the beasts inside them, before the first fight.',
      poster: 'assets/gallery/movie_prologue.webp', src: () => (window.BR_NATIVE ? 'assets/sudeshan_roar_prologue.mp4?v=3' : 'assets/sudeshan_roar_prologue_web.mp4?v=1'),
      locked: () => false
    },
    {
      key: 'movie:final_boss', name: 'The Final Boss', role: 'Vickey steps out of the shadows', desc: 'The reveal that plays before the last fight of Arcade mode.',
      poster: 'assets/gallery/movie_final_boss.webp', src: () => 'assets/final_boss.mp4?v=1',
      locked: () => !storyCleared(), hint: 'Beat Arcade mode once to unlock this movie.'
    }
  ];

  const TABS = ['art', 'fighters', 'stories', 'movies'];
  let tab = 'art';
  const idx = { art: 0, fighters: 0, stories: 0, movies: 0 };
  let chap = 0;               // the highlighted chapter of a letter: 0 opening, 1 ending, 2 artwork
  const beastForm = {};       // fighter id -> showing the beast
  let opts = null;            // { onBack, musicOff, musicOn }
  let viewing = null;         // 'art' | 'movie'

  // ---- NEW: whatever this player has not looked at yet. Concept art and fighters are seen once they stand in the
  // showcase, a story chapter once it is opened, a movie once it is played. Locked things only turn NEW when they
  // unlock; anything added in a later version is NEW by itself. Kept on this device ----
  const SEEN = 'br_gallery_seen';
  let seen = new Set();
  try { const a = JSON.parse(localStorage.getItem(SEEN) || '[]'); if (Array.isArray(a)) seen = new Set(a); } catch {}
  const NEW = '<em class="gx-new">NEW</em>';
  const chapKey = (f, c) => `story:${f.id}:${CHAPS[c][1]}`;
  function keysOf(t, it) {
    if (t === 'fighters') return ['fighter:' + it.id];
    if (t === 'stories') return CHAPS.map((_, c) => c).filter((c) => chapOpen(it, c)).map((c) => chapKey(it, c));
    if (t === 'movies') return it.locked() ? [] : [it.key];
    return [it.key];
  }
  const listOf = (t) => (t === 'art' ? ART : t === 'fighters' ? fighters() : t === 'stories' ? letters() : MOVIES);
  const isNew = (t, it) => keysOf(t, it).some((k) => !seen.has(k));
  const tabNew = (t) => listOf(t).some((it) => isNew(t, it));
  // a mark that is no longer due shrinks away
  function drop(host) { const n = host && host.querySelector('.gx-new:not(.gone)'); if (n) { n.classList.add('gone'); setTimeout(() => n.remove(), 320); } }
  function see(k) {
    if (seen.has(k)) return;
    seen.add(k);
    try { localStorage.setItem(SEEN, JSON.stringify([...seen])); } catch {}
    refreshNew();
  }
  function refreshNew() {
    const list = items();
    stripEl.querySelectorAll('.gx-thumb').forEach((b) => { const it = list[+b.dataset.i]; if (it && !isNew(tab, it)) drop(b); });
    stageEl.querySelectorAll('.gx-chap').forEach((b) => { const f = list[idx.stories]; if (tab === 'stories' && f && seen.has(chapKey(f, +b.dataset.chap))) drop(b); });
    tabsEl.querySelectorAll('.gx-tab').forEach((b) => { if (!tabNew(b.dataset.tab)) drop(b); else if (!b.querySelector('.gx-new:not(.gone)')) b.insertAdjacentHTML('beforeend', NEW); });
    refreshMenu();
  }
  function refreshMenu() {
    const b = $('btn-mode-gallery');
    if (!b) return;
    const on = TABS.some(tabNew), n = b.querySelector('.gx-new');
    if (on && !n) b.insertAdjacentHTML('beforeend', NEW); else if (!on && n) n.remove();
  }
  // standing in the showcase for a moment counts as seen (rushing past does not)
  let lookTimer = null;
  function looking() {
    clearTimeout(lookTimer);
    if (tab !== 'art' && tab !== 'fighters') return;
    const t = tab, it = items()[idx[t]];
    if (it) lookTimer = setTimeout(() => { if (opts && tab === t && items()[idx[t]] === it) see(keysOf(t, it)[0]); }, 700);
  }

  // ---- STORIES: every fighter's gold-sealed letter (story.js). The ones already written come first ----
  const told = (f) => !!(window.Story && window.Story.has(f.id));
  const finished = (f) => told(f) && window.Story.unlocked(f.id);
  function letters() { const all = fighters(); return all.filter(told).concat(all.filter((f) => !told(f))); }
  const CHAPS = [['OPENING', 'opening'], ['ENDING', 'ending'], ['ARTWORK', 'art']];
  const chapOpen = (f, c) => told(f) && (c === 0 || finished(f));
  function letterHtml(f) {
    const first = esc(f.name.split(' ')[0].toUpperCase());
    const seal = '<div class="ul-seal"><b>R</b></div>';
    const beast = spriteSrc(f, !f.noBeast);
    const shadow = beast ? `<img class="gx-beast" src="${esc(beast)}" alt="" />` : '';
    const pic = finished(f)
      ? `<div class="gx-letter open"><div class="ul-paper"><div class="ul-flap"></div></div><div class="gx-note">${esc(window.Story.data(f.id).letter)}</div><div class="gx-front"></div>${seal}<div class="ul-to">${first}</div></div>`
      : `<div class="gx-letter${told(f) ? '' : ' sealed'}"><div class="ul-paper"><div class="ul-flap"></div><div class="ul-to">${first}</div></div>${seal}</div>`;
    if (!told(f)) return [shadow + pic, `<div class="gx-kick">SEALED</div><h3>${first}</h3><p>This letter is still on its way. The story comes in a later update.</p>`];
    const S = window.Story.data(f.id);
    const rows = CHAPS.map(([label], c) => {
      const open = chapOpen(f, c);
      const note = open ? (c === 0 ? S.opening.title : c === 1 ? S.ending.title : S.art.title) : 'BEAT ARCADE WITH ' + first;
      return `<button type="button" class="gx-chap${c === chap ? ' on' : ''}${open ? '' : ' locked'}" data-chap="${c}">${label}${open && !seen.has(chapKey(f, c)) ? NEW : ''}<small>${open ? '' : '&#128274; '}${esc(note)}</small></button>`;
    }).join('');
    return [shadow + pic, `<div class="gx-kick">${esc(S.opening.part)}</div><h3>${first}</h3><div class="gx-chaps">${rows}</div>`];
  }
  function markChap(c) {
    chap = c;
    stageEl.querySelectorAll('.gx-chap').forEach((b) => b.classList.toggle('on', +b.dataset.chap === c));
  }
  function openChapter() {
    const f = letters()[idx.stories];
    if (!f || !told(f)) { fx('playMenuSelect'); return; }
    if (!chapOpen(f, chap)) {
      fx('playMenuSelect');
      const b = stageEl.querySelector('.gx-chap.on');
      if (b) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
      return;
    }
    fx('playMenuConfirm');
    see(chapKey(f, chap));
    if (opts && opts.musicOff) opts.musicOff();
    const o = { canLeave: true, quick: true, outcome: window.Story.outcomeOf(f.id), onDone: () => { if (opts && opts.musicOn) opts.musicOn(); } };
    if (chap === 2) window.Story.reveal(f.id, o); else window.Story.play(f.id, CHAPS[chap][1], o);
  }

  function items() { return listOf(tab); }

  function spriteSrc(f, beast) {
    try {
      const img = typeof getFighterSprite === 'function' ? getFighterSprite(f.id, beast, '') : null;
      if (img && (img.currentSrc || img.src)) return img.currentSrc || img.src;
    } catch {}
    return beast ? '' : f.portraitSrc;
  }

  function statBars(st) {
    const rows = [['SPEED', st.speed, 10], ['POWER', st.power, 10], ['RANGE', st.range, 10], ['HEALTH', st.health, 130]];
    return rows.map(([k, v, max]) => `<div class="gx-stat"><span>${k}</span><i><b style="width:${Math.round(Math.min(1, (v || 0) / max) * 100)}%"></b></i></div>`).join('');
  }

  let warmTimer = null;
  function renderStage() {
    const list = items();
    const i = idx[tab];
    const it = list[i];
    if (!it) { stageEl.innerHTML = ''; return; }
    let pic, info;
    if (tab === 'art') {
      pic = `<button type="button" class="gx-pic gx-pic-art" data-open="1" aria-label="View full size"><img src="${esc(it.thumb)}" alt="${esc(it.name)}: ${esc(it.role)}" /></button>`;
      info = `<div class="gx-kick">${esc(it.role)}</div><h3>${esc(it.name)}</h3><p>${esc(it.desc)}</p><div class="gx-act"><span class="gx-key">ENTER</span> VIEW FULL SIZE</div>`;
    } else if (tab === 'fighters') {
      const beast = !!beastForm[it.id] && !it.noBeast;
      const src = spriteSrc(it, beast) || spriteSrc(it, false);
      pic = `<button type="button" class="gx-pic gx-pic-fighter${beast ? ' is-beast' : ''}" data-open="1" aria-label="Switch form">
        <img src="${esc(src)}" alt="${esc(it.name)}, ${beast ? esc(it.beastName) : 'human'} form" />
        ${it.noBeast ? `<span class="gx-forms"><em class="on">${esc(it.beastName.toUpperCase())}</em></span>`
          : `<span class="gx-forms"><em class="${beast ? '' : 'on'}">HUMAN</em><em class="${beast ? 'on' : ''}">${esc((it.beastName || 'BEAST').toUpperCase())}</em></span>`}</button>`;
      info = `<div class="gx-kick">${it.noBeast ? esc((it.gaugeName || '').toUpperCase()) + ' &bull; NO BEAST FORM' : 'BEAST: ' + esc((it.beastName || '').toUpperCase())}</div><h3>${esc(it.name)}</h3>
        <p>${esc(BIOS[it.id] || it.desc || '')}</p><div class="gx-stats">${statBars(it.stats || {})}</div>
        ${it.noBeast ? '' : '<div class="gx-act"><span class="gx-key">ENTER</span> SWITCH FORM</div>'}`;
    } else if (tab === 'stories') {
      const [desk, side] = letterHtml(it);
      pic = `<div class="gx-desk">${desk}</div>`;
      info = side;
    } else {
      const locked = it.locked();
      pic = `<button type="button" class="gx-pic gx-pic-movie${locked ? ' locked' : ''}" data-open="1" aria-label="${locked ? 'Locked' : 'Play movie'}">
        <img src="${esc(it.poster)}" alt="" /><span class="gx-play">${locked ? '&#128274;' : '&#9654;'}</span></button>`;
      info = locked
        ? `<div class="gx-kick">LOCKED</div><h3>? ? ?</h3><p>${esc(it.hint || '')}</p>`
        : `<div class="gx-kick">${esc(it.role)}</div><h3>${esc(it.name)}</h3><p>${esc(it.desc)}</p><div class="gx-act"><span class="gx-key">ENTER</span> PLAY MOVIE</div>`;
    }
    stageEl.innerHTML = `<div class="gx-show gx-show-${tab}">${pic}<div class="gx-info">${info}</div></div>`;
    countEl.textContent = `${i + 1} / ${list.length}`;
    looking();
    if (tab === 'stories' && told(it)) { clearTimeout(warmTimer); warmTimer = setTimeout(() => { if (opts && tab === 'stories') window.Story.preload(it.id, 'opening'); }, 500); }
  }

  function renderStrip() {
    const list = items();
    stripEl.innerHTML = list.map((it, i) => {
      let src, lock = false;
      if (tab === 'art') src = it.thumb;
      else if (tab === 'fighters' || tab === 'stories') src = it.portraitSrc || spriteSrc(it, false);
      else { src = it.poster; lock = it.locked(); }
      return `<button type="button" class="gx-thumb gx-thumb-${tab}${i === idx[tab] ? ' on' : ''}${lock ? ' locked' : ''}${tab === 'stories' ? (finished(it) ? ' done' : told(it) ? '' : ' sealed') : ''}" data-i="${i}" aria-label="${esc(lock ? 'Locked' : it.name)}"><img src="${esc(src)}" alt="" loading="lazy" />${lock ? '<span>&#128274;</span>' : ''}${tab === 'stories' ? '<i></i>' : ''}${isNew(tab, it) ? NEW : ''}</button>`;
    }).join('');
    scrollStrip();
  }
  function scrollStrip() {
    const on = stripEl.querySelector('.gx-thumb.on');
    if (on) {
      const r = on.offsetLeft - (stripEl.clientWidth - on.offsetWidth) / 2;
      stripEl.scrollTo({ left: Math.max(0, r), behavior: 'smooth' });
    }
  }
  function renderTabs() {
    tabsEl.querySelectorAll('.gx-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  }
  function render() { renderTabs(); renderStrip(); renderStage(); refreshNew(); }

  function select(i) {
    const n = items().length;
    if (!n) return;
    const j = (i + n) % n;
    if (j === idx[tab]) return;
    idx[tab] = j;
    chap = 0;
    fx('playMenuSelect');
    stripEl.querySelectorAll('.gx-thumb').forEach((b) => b.classList.toggle('on', +b.dataset.i === j));
    scrollStrip();
    renderStage();
  }
  function setTab(t) {
    if (t === tab || !TABS.includes(t)) return;
    tab = t;
    chap = 0;
    fx('playMenuSelect');
    render();
  }

  // ---- the viewer: concept art full size, or a movie ----
  function openCurrent() {
    const it = items()[idx[tab]];
    if (!it) return;
    if (tab === 'fighters') {
      if (it.noBeast) return;
      beastForm[it.id] = !beastForm[it.id];
      fx('playMenuConfirm');
      renderStage();
      return;
    }
    if (tab === 'movies' && it.locked()) { fx('playMenuSelect'); flashLocked(); return; }
    if (tab === 'stories') { openChapter(); return; }
    fx('playMenuConfirm');
    viewer.classList.remove('hidden');
    if (tab === 'art') {
      viewing = 'art';
      viewVideo.classList.add('hidden');
      viewImg.classList.remove('hidden');
      showArt();
    } else {
      viewing = 'movie';
      see(it.key);
      viewImg.classList.add('hidden');
      viewVideo.classList.remove('hidden');
      viewCap.textContent = it.name.toUpperCase();
      if (opts && opts.musicOff) opts.musicOff();
      viewVideo.src = it.src();
      viewVideo.muted = false;
      viewVideo.currentTime = 0;
      const pr = viewVideo.play();
      if (pr && pr.catch) pr.catch(() => { viewVideo.muted = true; viewVideo.play().catch(() => {}); });
    }
  }
  function showArt() {
    const it = ART[idx.art];
    see(it.key);
    viewImg.src = it.full;
    viewImg.alt = `${it.name}: ${it.role}`;
    viewCap.textContent = `${it.name.toUpperCase()}  \u2022  ${it.role.toUpperCase()}  (${idx.art + 1} / ${ART.length})`;
  }
  function closeViewer() {
    if (!viewing) return;
    const wasMovie = viewing === 'movie';
    viewing = null;
    viewer.classList.add('hidden');
    viewVideo.pause();
    viewVideo.removeAttribute('src');
    viewVideo.load();
    viewImg.removeAttribute('src');
    fx('playMenuSelect');
    if (wasMovie && opts && opts.musicOn) opts.musicOn();
    if (tab === 'art') { renderStrip(); renderStage(); }
  }
  function flashLocked() {
    const pic = stageEl.querySelector('.gx-pic');
    if (!pic) return;
    pic.classList.remove('shake');
    void pic.offsetWidth;
    pic.classList.add('shake');
  }

  function key(code) {
    if (viewing) {
      if (code === 'Escape' || (viewing === 'movie' && code === 'Enter')) closeViewer();
      else if (viewing === 'art' && (code === 'ArrowLeft' || code === 'ArrowRight')) {
        idx.art = (idx.art + (code === 'ArrowRight' ? 1 : -1) + ART.length) % ART.length;
        fx('playMenuSelect');
        showArt();
      } else if (viewing === 'art' && code === 'Enter') closeViewer();
      return;
    }
    if (code === 'Escape') { back(); return; }
    // a letter's chapters: up / down walk them first, then the categories
    if (tab === 'stories' && (code === 'ArrowUp' || code === 'ArrowDown')) {
      const f = letters()[idx.stories], c = chap + (code === 'ArrowDown' ? 1 : -1);
      if (f && told(f) && c >= 0 && c < CHAPS.length) { markChap(c); fx('playMenuSelect'); return; }
    }
    if (code === 'ArrowLeft') select(idx[tab] - 1);
    else if (code === 'ArrowRight') select(idx[tab] + 1);
    else if (code === 'ArrowUp' || code === 'KeyQ') setTab(TABS[(TABS.indexOf(tab) + TABS.length - 1) % TABS.length]);
    else if (code === 'ArrowDown' || code === 'KeyE') setTab(TABS[(TABS.indexOf(tab) + 1) % TABS.length]);
    else if (code === 'Enter') openCurrent();
  }
  function back() {
    closeViewer();
    const o = opts;
    opts = null;
    clearTimeout(lookTimer);
    if (o && o.onBack) o.onBack();
  }

  // ---- mouse / touch ----
  tabsEl.addEventListener('click', (e) => { const b = e.target.closest('.gx-tab'); if (b) setTab(b.dataset.tab); });
  stripEl.addEventListener('click', (e) => {
    const b = e.target.closest('.gx-thumb');
    if (!b) return;
    const i = +b.dataset.i;
    if (i === idx[tab]) openCurrent();
    else select(i);
  });
  stageEl.addEventListener('click', (e) => {
    const c = e.target.closest('.gx-chap');
    if (c) { markChap(+c.dataset.chap); openChapter(); return; }
    if (e.target.closest('[data-open]')) openCurrent();
  });
  $('gx-prev').addEventListener('click', () => select(idx[tab] - 1));
  $('gx-next').addEventListener('click', () => select(idx[tab] + 1));
  $('btn-gallery-back').addEventListener('click', () => { if (viewing) closeViewer(); else back(); });
  $('gx-view-close').addEventListener('click', (e) => { e.stopPropagation(); closeViewer(); });
  viewVideo.addEventListener('ended', closeViewer);
  viewVideo.addEventListener('error', () => { if (viewing === 'movie' && viewVideo.getAttribute('src')) closeViewer(); });
  // tap the full-size art: left third / right third browse, the middle closes
  viewImg.addEventListener('click', (e) => {
    const r = viewImg.getBoundingClientRect();
    const k = (e.clientX - r.left) / r.width;
    key(k < 0.3 ? 'ArrowLeft' : k > 0.7 ? 'ArrowRight' : 'Escape');
  });
  // a muted movie (no gesture yet on some phones): a tap turns the sound on
  viewVideo.addEventListener('click', () => {
    if (viewVideo.muted) { viewVideo.muted = false; viewVideo.play().catch(() => {}); }
  });
  // swipe the showcase to browse
  let sx = null;
  stageEl.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  stageEl.addEventListener('touchend', (e) => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx;
    sx = null;
    if (Math.abs(dx) > 50) select(idx[tab] + (dx < 0 ? 1 : -1));
  });

  // the main menu's own mark is worked out again each time the menu comes up (a story or a movie may have unlocked)
  const menu = $('menu-screen');
  if (menu) new MutationObserver(() => { if (!menu.classList.contains('hidden')) refreshMenu(); }).observe(menu, { attributes: true, attributeFilter: ['class'] });
  refreshMenu();

  window.Gallery = {
    open(o) {
      opts = o || null;
      viewing = null;
      viewer.classList.add('hidden');
      render();
    },
    key
  };
})();
