// Core 60 FPS Game Loop, Weighty Physics, Combat State Machine, Beast Gauge, and Approachable CPU AI

(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const STAGE = {
    width: 960,
    height: 540,
    floorTopY: 412, // Back horizon edge of the wooden floor
    groundY: 488,   // Fighters stand in the middle of the wooden floor (Street Fighter style)
    // Invisible arena walls: the world is wider than one screen (Tekken-style camera zooms out to fit)
    leftBound: -760,
    rightBound: 1720,
    gravity: 0.42
  };

  // 2D world camera: pans to the fighters' midpoint and zooms out as they separate.
  // Anchored on the ground line so feet stay planted; the 3D camera mirrors it exactly.
  // Tekken-style 3D arena: sidesteps / sidewalks rotate the fight axis inside the 3D world
  // Full 360°: holding the 3D button keeps circling the whole way round the stage
  let arenaYaw = 0;
  const MAX_SEP = 880;
  const CATCHUP_NEAR = 380;   // px apart: normal walk speed inside this
  const CATCHUP_FULL = 640;   // px apart: full catch-up boost from here out
  const VIEW = { camX: 480, zoom: 1, minZoom: 0.56, maxZoom: 1.06, wallMargin: 150 };
  const STAGE_COUNT_FALLBACK = 12;
  function stage3d() {
    return window.Stage3D && window.Stage3D.isActive() ? window.Stage3D : null;
  }
  function stageCount() {
    return window.Stage3D ? window.Stage3D.count : STAGE_COUNT_FALLBACK;
  }
  let stageDeck = [];
  let lastStageIdx = -1;
  let currentStageIdx = 0;
  let nextStageIdx = null; // set by Stage Select / rematch to force the next match's arena
  const NPC_SPECTATOR_IMAGES = [1, 2, 3, 4, 5].map((n) => {
    const img = new Image();
    SpritePacks.setSrc(img, `npc_${n}.webp`, `assets/sprites/npc_${n}.webp`);
    return img;
  });
  const NPC_HOODIE_FRAMES = [1, 2, 3].map((n) => {
    const img = new Image();
    SpritePacks.setSrc(img, `npc_hoodie_${n}.webp`, `assets/sprites/npc_hoodie_${n}.webp`);
    return img;
  });
  const NPC_WORKER_IMAGES = [1, 2, 3, 4].map((n) => {
    const img = new Image();
    SpritePacks.setSrc(img, `npc_worker_${n}.webp`, `assets/sprites/npc_worker_${n}.webp`);
    return img;
  });
  const NPC_DANCER_IMAGES = [1, 2, 3, 4].map((n) => {
    const img = new Image();
    SpritePacks.setSrc(img, `npc_dancer_${n}.webp`, `assets/sprites/npc_dancer_${n}.webp`);
    return img;
  });
  const STAGE_PROP_DEFS = [
    { src: 'assets/sprites/prop_hatchback.webp', targetH: 108 },
    { src: 'assets/sprites/prop_armored.webp', targetH: 126 },
    { src: 'assets/sprites/prop_jet.webp', targetH: 122 },
    { src: 'assets/sprites/prop_cargo.webp', targetH: 132 }
  ].map((def) => {
    const img = new Image();
    SpritePacks.setSrc(img, def.src.slice(def.src.lastIndexOf('/') + 1), def.src);
    return { img, targetH: def.targetH };
  });
  let bgProps = [];
  let bgSpectators = [];
  const weatherSystem =
    typeof WeatherSystem === 'function'
      ? new WeatherSystem({
          width: STAGE.width,
          height: STAGE.height,
          floorTopY: STAGE.floorTopY,
          groundY: STAGE.groundY
        })
      : null;

  function spawnBackgroundProps() {
    bgProps = [];
    const count = isMobileDevice() ? 1 : (Math.random() < 0.55 ? 2 : 1);
    const deck = STAGE_PROP_DEFS.map((_, idx) => idx);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const zones = count === 1
      ? [Math.random() < 0.5 ? [140, 290] : [670, 820]]
      : [[120, 270], [690, 840]];
    for (let i = 0; i < count; i++) {
      const propIdx = deck[i % deck.length];
      const [minX, maxX] = zones[i];
      const x = minX + Math.random() * (maxX - minX);
      bgProps.push({
        x,
        y: STAGE.floorTopY + 8 + Math.random() * 6,
        propIdx,
        facing: x < STAGE.width / 2 ? 1 : -1
      });
    }
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function spawnBackgroundSpectators() {
    bgSpectators = [];
    const workerPool = shuffleArray([0, 1, 2, 3]);
    const dancerPool = shuffleArray([0, 1, 2, 3]);
    const spectatorPool = shuffleArray([0, 1, 2, 3, 4, 'hoodie']);

    const compact = isMobileDevice();
    const workerCount = compact ? 1 : (Math.random() < 0.45 ? 2 : 1);
    const dancerCount = compact ? 2 : (2 + Math.floor(Math.random() * 2)); // 2-3 dancers on desktop
    const spectatorCount = compact ? 2 : (3 + Math.floor(Math.random() * 2)); // 3-4 spectators on desktop

    const selected = [];
    for (let i = 0; i < workerCount; i++) {
      selected.push({ kind: 'worker', idx: workerPool[i] });
    }
    for (let i = 0; i < dancerCount; i++) {
      selected.push({ kind: 'dancer', idx: dancerPool[i] });
    }
    for (let i = 0; i < spectatorCount; i++) {
      const pick = spectatorPool[i];
      selected.push(pick === 'hoodie' ? { kind: 'hoodie', idx: 0 } : { kind: 'spectator', idx: pick });
    }
    shuffleArray(selected);

    const count = selected.length;
    const marginX = 52;
    const slotW = (STAGE.width - marginX * 2) / count;
    const maxJitter = Math.min(12, Math.max(0, (slotW - 96) * 0.4));

    for (let i = 0; i < count; i++) {
      const entry = selected[i];
      const isHoodie = entry.kind === 'hoodie';
      const isWorker = entry.kind === 'worker';
      const isDancer = entry.kind === 'dancer';
      const slotCenter = marginX + (i + 0.5) * slotW;
      const x = slotCenter + (Math.random() - 0.5) * 2 * maxJitter;
      const targetH = isWorker
        ? 138 + Math.random() * 8
        : isDancer
          ? (entry.idx === 1 ? 148 : 138) + Math.random() * 8
          : (isHoodie ? 142 : (entry.idx === 0 ? 146 : 134)) + Math.random() * 10;

      bgSpectators.push({
        x,
        y: STAGE.floorTopY + 10 + Math.random() * 8,
        imgIdx: entry.idx,
        isHoodie,
        isWorker,
        isDancer,
        targetH,
        facing: Math.random() < 0.7 ? (x < STAGE.width / 2 ? 1 : -1) : (Math.random() < 0.5 ? 1 : -1),
        phase: Math.random() * Math.PI * 2,
        speed: isWorker
          ? (0.024 + Math.random() * 0.01)
          : isDancer
            ? (0.042 + Math.random() * 0.014)
            : (0.032 + Math.random() * 0.015)
      });
    }
  }

  let stageSwapToken = 0;
  // what the VS screen is waiting for: the arena (built, compiled, tuned to this device) and both fighters' moves
  let vsLoad = { idx: -1, stage: 1, stageDone: true, shown: 1, ready: true, wait: 0 };
  function pickStage(forcedIdx = null, forcedWeather = null) {
    const count = stageCount();
    let nextIdx;
    if (typeof forcedIdx === 'number' && forcedIdx >= 0 && forcedIdx < count) {
      nextIdx = forcedIdx;
      if (stageDeck.length === 0) {
        stageDeck = shuffleArray(Array.from({ length: count }, (_, i) => i).filter((i) => i !== nextIdx));
      } else {
        stageDeck = stageDeck.filter((i) => i !== nextIdx);
      }
    } else {
      if (stageDeck.length === 0) {
        stageDeck = shuffleArray(Array.from({ length: count }, (_, i) => i));
        // Never repeat the immediately previous arena on reshuffle
        if (stageDeck.length > 1 && stageDeck[stageDeck.length - 1] === lastStageIdx) {
          [stageDeck[stageDeck.length - 1], stageDeck[0]] = [stageDeck[0], stageDeck[stageDeck.length - 1]];
        }
      }
      nextIdx = stageDeck.pop();
    }
    lastStageIdx = nextIdx;
    currentStageIdx = nextIdx;
    const S3 = window.Stage3D;
    const meta = S3 && S3.STAGES[nextIdx];
    if (meta) SoundFX.setStageMusic(meta.id);
    if (weatherSystem) {
      const preset = meta && meta.weather.length === 1 ? meta.weather[0] : forcedWeather || (meta ? meta.weather[Math.floor(Math.random() * meta.weather.length)] : null);
      if (preset) weatherSystem.setPreset(preset);
      else weatherSystem.resetForStage();
    }
    if (S3 && S3.isActive()) {
      S3.setWeather(weatherSystem ? weatherSystem.preset : 'sunny');
      // a different arena: black the old one out now (VS cards sit over a see-through screen)
      // and fade the new one in once it is built - never a glimpse of the previous stage
      const swapTok = ++stageSwapToken;
      if (!S3.isLoaded(nextIdx)) document.body.classList.add('stage-swapping');
      vsLoad = { idx: nextIdx, stage: S3.isLoaded(nextIdx) ? 0.9 : 0, stageDone: false, shown: 0, ready: false, wait: 0 };
      S3.setPaused(true);     // the loading screen has the whole machine: no arena is drawn behind it
      Promise.resolve(S3.prepare(nextIdx)).catch(() => {}).then(() => {
        if (swapTok !== stageSwapToken) return;
        document.body.classList.remove('stage-swapping');
        vsLoad.stageDone = true;
        // Warm the cache for the arena most likely to come next (arcade ladder), out of this one's way
        if (stageDeck.length) S3.preload(stageDeck[stageDeck.length - 1]);
      });
    } else vsLoad = { idx: nextIdx, stage: 1, stageDone: true, shown: 0, ready: false, wait: 0 };
    spawnBackgroundProps();
    spawnBackgroundSpectators();
  }

  function stageName(idx) {
    const S3 = window.Stage3D;
    return S3 && S3.STAGES[idx] ? S3.STAGES[idx].name : `ARENA ${idx + 1}`;
  }

  // DOM References
  const hudEl = document.getElementById('hud');
  const titleScreen = document.getElementById('title-screen');
  const menuScreen = document.getElementById('menu-screen');
  const onlineScreen = document.getElementById('online-screen');
  const optionsScreen = document.getElementById('options-screen');
  const leaderboardScreen = document.getElementById('leaderboard-screen');
  const storyScreen = document.getElementById('story-screen');
  const selectScreen = document.getElementById('select-screen');
  const vsScreen = document.getElementById('vs-screen');
  const victoryScreen = document.getElementById('victory-screen');
  const creditsCutscene = document.getElementById('credits-cutscene');
  const pauseScreen = document.getElementById('pause-screen');
  const galleryScreen = document.getElementById('gallery-screen');
  const devScreen = document.getElementById('dev-screen');

  const leaderboardList = document.getElementById('leaderboard-list');

  const rosterGrid = document.getElementById('roster-grid');
  const selName = document.getElementById('sel-name');
  const selBeast = document.getElementById('sel-beast');
  const selDesc = document.getElementById('sel-desc');

  const fightBanner = document.getElementById('fight-banner');
  const fightBannerText = document.getElementById('fight-banner-text');
  const fightBannerSub = document.getElementById('fight-banner-sub');
  const p1BeastBanner = document.getElementById('p1-beast-banner');
  const p1BeastBannerName = document.getElementById('p1-beast-banner-name');
  const p1BeastPortrait = document.getElementById('p1-beast-portrait');
  const p2BeastBanner = document.getElementById('p2-beast-banner');
  const p2BeastBannerName = document.getElementById('p2-beast-banner-name');
  const p2BeastPortrait = document.getElementById('p2-beast-portrait');
  const creditsEndingVideo = document.getElementById('credits-ending-video');
  const prologueVideo = document.getElementById('prologue-video');
  const hudScoreBox = document.getElementById('hud-score-box');
  const vsStageBadge = document.getElementById('vs-stage-badge');
  const stageSelectScreen = document.getElementById('stage-select-screen');
  const stageGridEl = document.getElementById('stage-grid');
  const stageSelNameEl = document.getElementById('stage-sel-name');
  const stageSelTagEl = document.getElementById('stage-sel-tag');
  const stageSelNoteEl = document.getElementById('stage-sel-note');
  const stageProgressFill = document.getElementById('stage-progress-fill');
  const btnStageConfirm = document.getElementById('btn-stage-confirm');
  const btnStageRandom = document.getElementById('btn-stage-random');
  const btnStageBack = document.getElementById('btn-stage-back');

  const btnStart = document.getElementById('btn-start');
  const btnModeArcade = document.getElementById('btn-mode-arcade');
  const btnModeOnline = document.getElementById('btn-mode-online');
  const onlineNameInput = document.getElementById('online-name');
  const btnHostRoom = document.getElementById('btn-host-room');
  const joinCodeInput = document.getElementById('join-code-input');
  const btnJoinRoom = document.getElementById('btn-join-room');
  const onlineStatusEl = document.getElementById('online-status');
  const btnRefreshRooms = document.getElementById('btn-refresh-rooms');
  const openRoomsList = document.getElementById('open-rooms-list');
  const btnOnlineBack = document.getElementById('btn-online-back');
  const onlineSelectStatus = document.getElementById('online-select-status');
  const victoryActionsOnline = document.getElementById('victory-actions-online');
  const onlineRematchStatus = document.getElementById('online-rematch-status');
  const btnOnlineRematch = document.getElementById('btn-online-rematch');
  const btnOnlineMenu = document.getElementById('btn-online-menu');
  const btnModeOptions = document.getElementById('btn-mode-options');
  const btnModeCredits = document.getElementById('btn-mode-credits');
  const btnModeScores = document.getElementById('btn-mode-scores');
  const btnModeExit = document.getElementById('btn-mode-exit');
  const btnModeGallery = document.getElementById('btn-mode-gallery');
  const btnModeDev = document.getElementById('btn-mode-dev');
  const btnOptionsBack = document.getElementById('btn-options-back');
  const optDifficulty = document.getElementById('opt-difficulty');
  const optTime = document.getElementById('opt-time');
  const optGore = document.getElementById('opt-gore');
  const optVibe = document.getElementById('opt-vibe');
  const optHdr = document.getElementById('opt-hdr');
  // HDR is offered in the native builds (desktop exe/dmg, mobile app) and in desktop browsers; phone
  // browsers often run without the bloom pass it builds on, so they keep the standard look
  const HDR_OK = !!window.BR_NATIVE || !((navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(navigator.userAgent)) ||
    window.matchMedia('(hover: none) and (pointer: coarse)').matches);
  if (HDR_OK) document.querySelectorAll('.native-only').forEach((el) => el.classList.remove('hidden'));
  const btnOptSfx = document.getElementById('btn-opt-sfx');
  const btnOptMusic = document.getElementById('btn-opt-music');
  const btnOptFullscreen = document.getElementById('btn-opt-fullscreen');
  const btnScoresRefresh = document.getElementById('btn-scores-refresh');
  const btnScoresBack = document.getElementById('btn-scores-back');
  const btnStoryContinue = document.getElementById('btn-story-continue');
  const btnStoryMenu = document.getElementById('btn-story-menu');
  const btnConfirmFighter = document.getElementById('btn-confirm-fighter');
  const btnSelectMenu = document.getElementById('btn-select-menu');
  const btnPause = document.getElementById('btn-pause');
  const btnPauseResume = document.getElementById('btn-pause-resume');
  const btnPauseOptions = document.getElementById('btn-pause-options');
  const btnPauseRestart = document.getElementById('btn-pause-restart');
  const btnPauseMenu = document.getElementById('btn-pause-menu');
  const btnPauseExit = document.getElementById('btn-pause-exit');
  const btnRematch = document.getElementById('btn-rematch');
  const btnChangeFighter = document.getElementById('btn-change-fighter');
  const victoryActionsDefault = document.getElementById('victory-actions-default');
  const btnCreditsChange = document.getElementById('btn-credits-change');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnMute = document.getElementById('btn-mute');

  // Game State
  let gameMode = 'TITLE'; // TITLE | SELECT | VS | FIGHT | ROUND_END | MATCH_END
  let selectedIndex = 0;
  let globalTime = 0;
  let hitstopFrames = 0;
  // Fighters-only freeze (cinematic Hurricane Kick contact): the two fighters hold their contact
  // frames while the round timer, effects, crowd and stage keep running
  let fighterFreeze = 0;
  let shakeFrames = 0;
  let shakeIntensity = 0;
  let roundNumber = 1;
  let arcadeStage = 1;
  // ---- Dev Mode (typed on the PRESS START screen, see intro.js): test switches, kept on this device ----
  const DEV_DEFAULTS = { oneHit: false, god: false, beastFull: false, rounds: 3, stage: 1, hitboxes: false, unlockAll: false };
  let devOn = false;
  let devOpts = Object.assign({}, DEV_DEFAULTS);
  try {
    devOn = localStorage.getItem('br_dev') === '1';
    devOpts = Object.assign({}, DEV_DEFAULTS, JSON.parse(localStorage.getItem('br_dev_opts') || '{}'));
  } catch {}
  let arcadeDevRun = false;   // this Arcade run started with a dev switch on (no Hall of Champions record)
  // never online: both players must run the same rules
  function devLive() { return devOn && !onlineRole; }
  function devCheats() {
    return devLive() && (devOpts.oneHit || devOpts.god || devOpts.beastFull || devOpts.rounds !== 3 || devOpts.stage !== 1);
  }
  // rounds to win a match: best of 3 (dev: best of 1 / 3 / 5)
  function winsNeeded() { return devLive() ? Math.ceil(devOpts.rounds / 2) : 2; }
  // every hit's damage goes through here: one-hit K.O. for P1's hits, an invincible P1 (chip too)
  function devHit(def, dmg, chip = false) {
    if (devLive()) {
      if (devOpts.god && def === p1) return def.health;
      if (devOpts.oneHit && !chip && def === p2) return 0;
    }
    return Math.max(0, def.health - dmg);
  }
  window.BRDev = { get on() { return devOn; }, get unlockAll() { return devOn && devOpts.unlockAll; } };
  const ARCADE_FINAL = 10;   // 10-stage ladder: Stage 10 is the Final Boss (Vickey)
  // a clear on HARD or BRUTAL goes on to a secret 11th fight against Kedraj (the secret final boss,
  // home arena Aldermoor Hollow); beating him on BRUTAL unlocks him on the select screen
  const ARCADE_SECRET = 11;
  const bossStage = () => arcadeStage >= ARCADE_FINAL;
  const secretBossStage = () => arcadeStage === ARCADE_SECRET && !versusMode && !practiceMode;
  let arcadeOpponents = [];
  let arcadeScore = 0;
  let arcadeStartTime = 0;
  let liveMatchScore = 0;
  // Arcade scoring, arcade-classic style: damage and combo points during the fight, then per round a
  // vitality, time, finish and perfect bonus; per match a win and flawless bonus; at the clear a clear,
  // speed and no-continue bonus, the whole total scaled by the CPU difficulty
  let arcadeContinues = 0;
  let arcadeLost = false;
  let runTally = null;
  let championPending = null;
  const DIFF_MULT = { easy: 0.5, medium: 1, hard: 1.5, brutal: 2 };
  function isArcadeRun() { return !versusMode && !practiceMode && !onlineRole && arcadeStage > 0; }
  function freshTally() { return { damage: 0, vitality: 0, time: 0, finish: 0, perfect: 0, match: 0, flawless: 0, perfects: 0, supers: 0 }; }
  function awardRoundBonus(winner, how) {
    if (simResimulating || winner !== p1 || !isArcadeRun()) return 0;
    if (!runTally) runTally = freshTally();
    const vit = Math.round((Math.max(0, p1.health) / p1.maxHealth) * 100) * 30;            // up to 3,000
    const time = Math.round((Math.max(0, roundTimer) / (gameOptions.matchTime || 99)) * 100) * 40;   // up to 4,000
    const fin = how === 'super' ? 3000 : how === 'ko' ? 1000 : 0;                           // finisher K.O. / K.O.
    const perf = p1.health >= p1.maxHealth ? 10000 : 0;                                    // no damage taken
    runTally.vitality += vit; runTally.time += time; runTally.finish += fin; runTally.perfect += perf;
    if (perf) runTally.perfects++;
    if (how === 'super') runTally.supers++;
    const total = vit + time + fin + perf;
    liveMatchScore += total;
    lastRoundBonus = { total, perfect: !!perf, super: how === 'super' };
    return total;
  }
  let lastRoundBonus = null;
  let playerName = localStorage.getItem('br_player_name') || 'Sudeshan';
  let standaloneCredits = false;
  let isPaused = false;
  let simResimulating = false;
  let onlineRole = null; // 'host' | 'guest' | null
  let onlineRoomCode = null;
  let onlineLocalPick = null;
  let onlineRemotePick = null;
  let onlineHostName = 'HOST';
  let onlineGuestName = 'GUEST';
  let onlineSelectTimerId = null;
  let onlineRoomsRefreshId = null;
  let onlineRematchSelf = false;
  let onlineRematchPeer = false;
  let onlineMatchSeed = 0x12345678;

  // Deterministic Simulation State + 64-frame Snapshot Ring Buffer + Rollback State
  const RING_SIZE = 64;
  const INPUT_DELAY = 3;
  const MAX_ROLLBACK = 24;
  const IN_LEFT = 1 << 0;
  const IN_RIGHT = 1 << 1;
  const IN_UP = 1 << 2;
  const IN_DOWN = 1 << 3;
  const IN_PUNCH = 1 << 4;
  const IN_KICK = 1 << 5;
  const IN_BEAST = 1 << 6;
  const IN_SIDE = 1 << 7;

  const simState = {
    frame: 0,
    rngState: 0x12345678,
    gameMode: 'TITLE',
    roundNumber: 1,
    roundTimer: 99,
    timerTicks: 0,
    introTimer: 0,
    introPhase: 0,
    hitstopFrames: 0,
    fighterFreeze: 0,
    koSlowMoTimer: 0,
    pendingKO: null,
    lastRoundWinnerIdx: -1
  };

  function nextSimRandom() {
    let t = (simState.rngState = (simState.rngState + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function encodePlayerMask(inputObj) {
    if (!inputObj) return 0;
    const { held, just } = inputObj;
    let m = 0;
    if (held.has('ArrowLeft')) m |= IN_LEFT;
    if (held.has('ArrowRight')) m |= IN_RIGHT;
    if (held.has('ArrowUp') || just.has('ArrowUp')) m |= IN_UP;
    if (held.has('ArrowDown') || just.has('ArrowDown')) m |= IN_DOWN;
    if (held.has('KeyA') || just.has('KeyA')) m |= IN_PUNCH;
    if (held.has('KeyS') || just.has('KeyS')) m |= IN_KICK;
    if (held.has('KeyX') || just.has('KeyX')) m |= IN_BEAST;
    if (held.has('KeyD') || just.has('KeyD')) m |= IN_SIDE;
    return m;
  }

  function decodeMaskToInput(dst, mask, prevMask) {
    dst.held.clear();
    dst.just.clear();
    const edge = mask & ~prevMask;
    if (mask & IN_LEFT) dst.held.add('ArrowLeft');
    if (mask & IN_RIGHT) dst.held.add('ArrowRight');
    if (mask & IN_UP) dst.held.add('ArrowUp');
    if (mask & IN_DOWN) dst.held.add('ArrowDown');
    if (mask & IN_PUNCH) dst.held.add('KeyA');
    if (mask & IN_KICK) dst.held.add('KeyS');
    if (mask & IN_BEAST) dst.held.add('KeyX');
    if (mask & IN_SIDE) dst.held.add('KeyD');
    if (edge & IN_LEFT) dst.just.add('ArrowLeft');
    if (edge & IN_RIGHT) dst.just.add('ArrowRight');
    if (edge & IN_UP) dst.just.add('ArrowUp');
    if (edge & IN_DOWN) dst.just.add('ArrowDown');
    if (edge & IN_PUNCH) dst.just.add('KeyA');
    if (edge & IN_KICK) dst.just.add('KeyS');
    if (edge & IN_BEAST) dst.just.add('KeyX');
    if (edge & IN_SIDE) dst.just.add('KeyD');
  }

  const FIGHTER_SCALAR_KEYS = [

    'x', 'y', 'vx', 'vy', 'facing', 'noGravity', 'sideEvade', 'sideBurst', 'sideMode', 'pendingJump',
    'guardSlide', 'ringOut', 'fenceHit', 'heavyWallKO', 'outFall', 'outWater', 'splashed', 'clipY',
    'maxHealth', 'health', 'trailHealth', 'beastGauge', 'beastDrainRate', 'isBeast',
    'roundsWon', 'state', 'stateFrame', 'walkFrame', 'hasHitThisAttack', 'comboQueued', 'comboCount',
    'comboDisplayTimer', 'hitstunFrames', 'knockdownFrames', 'launchFrames', 'blockRecoil',
    'holdingBack', 'holdingDown', 'chainStep', 'beeChain', 'beeChainTimer', 'beeQueued',
    'drillHits', 'drillInvuln', 'finKind', 'superQueue', 'finSeg', 'finHits', 'finTick', 'finDash', 'finLand', 'finAir', 'mfDir', 'mfAx', 'mfAy', 'mfBx', 'mfBy',
    'slamLanded', 'slamFrame', 'zT', 'zPhase', 'airAtk', 'airVx', 'drillGrind', 'drillTick', 'lastSideDir', 'prevSideBtn', 'sidewalking', 'ascLand', 'ascBlocked', 'volleyAir', 'volleyLand', 'pwActive', 'pwX', 'pwDir', 'pwT', 'pwPhase', 'pwKind', 'wallBounce', 'juggle', 'koFree', 'koLanding',
    'prevInputMask', 'bufA', 'bufS', 'comboTaken', 'comboFin', 'isCPU', 'aiCooldown', 'aiAction', 'aiReactionTimer', 'aiSideFrames'
  ];

  function createEmptySnapshot() {
    return { frame: -1, checksum: 0, sim: {}, p1: {}, p2: {} };
  }
  const SNAPSHOT_RING = Array.from({ length: RING_SIZE }, createEmptySnapshot);

  function copyFighterScalars(src, dst) {
    for (let i = 0; i < FIGHTER_SCALAR_KEYS.length; i++) {
      const k = FIGHTER_SCALAR_KEYS[i];
      dst[k] = src[k];
    }
  }

  function computeSimChecksum() {
    let h = 2166136261 >>> 0;
    const mix = (v) => {
      h ^= (v | 0);
      h = Math.imul(h, 16777619) >>> 0;
    };
    mix(simState.frame);
    mix(simState.roundTimer);
    mix(simState.hitstopFrames);
    mix(simState.fighterFreeze);
    mix(simState.koSlowMoTimer);
    [p1, p2].forEach((f) => {
      if (!f) return;
      mix(Math.round(f.x * 100));
      mix(Math.round(f.y * 100));
      mix(Math.round(f.vx * 100));
      mix(Math.round(f.vy * 100));
      mix(Math.round(f.health * 10));
      mix(Math.round(f.beastGauge * 10));
      mix(f.isBeast ? 1 : 0);
      mix(f.stateFrame || 0);
      mix(f.roundsWon || 0);
      mix(f.facing || 1);
    });
    return h >>> 0;
  }

  function saveCombatState(slot) {
    if (!slot || !p1 || !p2) return;
    simState.gameMode = gameMode;
    simState.roundNumber = roundNumber;
    simState.roundTimer = roundTimer;
    simState.timerTicks = timerTicks;
    simState.introTimer = introTimer;
    simState.introPhase = introPhase;
    simState.hitstopFrames = hitstopFrames;
    simState.fighterFreeze = fighterFreeze;
    simState.koSlowMoTimer = koSlowMoTimer;
    simState.lastRoundWinnerIdx = lastRoundWinner === p1 ? 0 : lastRoundWinner === p2 ? 1 : -1;
    slot.frame = simState.frame;
    slot.sim.frame = simState.frame;
    slot.sim.rngState = simState.rngState;
    slot.sim.gameMode = simState.gameMode;
    slot.sim.roundNumber = simState.roundNumber;
    slot.sim.roundTimer = simState.roundTimer;
    slot.sim.timerTicks = simState.timerTicks;
    slot.sim.introTimer = simState.introTimer;
    slot.sim.introPhase = simState.introPhase;
    slot.sim.hitstopFrames = simState.hitstopFrames;
    slot.sim.fighterFreeze = simState.fighterFreeze;
    slot.sim.koSlowMoTimer = simState.koSlowMoTimer;
    slot.sim.lastRoundWinnerIdx = simState.lastRoundWinnerIdx;
    slot.sim.pendingWinnerIdx = pendingKO ? (pendingKO.winner === p1 ? 0 : 1) : -1;
    slot.sim.pendingLoserIdx = pendingKO ? (pendingKO.loser === p1 ? 0 : 1) : -1;
    copyFighterScalars(p1, slot.p1);
    copyFighterScalars(p2, slot.p2);
    slot.checksum = computeSimChecksum();
  }

  function loadCombatState(slot) {
    if (!slot || slot.frame < 0 || !p1 || !p2) return false;
    simState.frame = slot.sim.frame;
    simState.rngState = slot.sim.rngState;
    gameMode = simState.gameMode = slot.sim.gameMode;
    roundNumber = simState.roundNumber = slot.sim.roundNumber;
    roundTimer = simState.roundTimer = slot.sim.roundTimer;
    timerTicks = simState.timerTicks = slot.sim.timerTicks;
    introTimer = simState.introTimer = slot.sim.introTimer;
    introPhase = simState.introPhase = slot.sim.introPhase;
    hitstopFrames = simState.hitstopFrames = slot.sim.hitstopFrames;
    fighterFreeze = simState.fighterFreeze = slot.sim.fighterFreeze;
    koSlowMoTimer = simState.koSlowMoTimer = slot.sim.koSlowMoTimer;
    simState.lastRoundWinnerIdx = slot.sim.lastRoundWinnerIdx;
    lastRoundWinner = slot.sim.lastRoundWinnerIdx === 0 ? p1 : slot.sim.lastRoundWinnerIdx === 1 ? p2 : null;
    pendingKO = slot.sim.pendingWinnerIdx >= 0
      ? { winner: slot.sim.pendingWinnerIdx === 0 ? p1 : p2, loser: slot.sim.pendingLoserIdx === 0 ? p1 : p2 }
      : null;
    copyFighterScalars(slot.p1, p1);
    copyFighterScalars(slot.p2, p2);
    return true;
  }

  let rbLocalInputs = new Map();
  let rbRemoteInputs = new Map();
  let rbPredictedInputs = new Map();
  let rbLastConfirmedRemoteFrame = -1;
  let rbLastConfirmedRemoteMask = 0;
  let rbPendingRemoteFrame = null;
  let rbChecksumMismatches = 0;

  function resetRollbackState(seed = 0x12345678) {
    simState.frame = 0;
    simState.rngState = seed >>> 0 || 0x12345678;
    rbLocalInputs.clear();
    rbRemoteInputs.clear();
    rbPredictedInputs.clear();
    rbLastConfirmedRemoteFrame = -1;
    rbLastConfirmedRemoteMask = 0;
    rbPendingRemoteFrame = null;
    rbChecksumMismatches = 0;
    for (let i = 0; i < RING_SIZE; i++) SNAPSHOT_RING[i].frame = -1;
  }

  function receiveRemoteRollbackInput(payload) {
    if (!payload || typeof payload.f !== 'number' || !Array.isArray(payload.h)) return;
    const baseFrame = payload.f - payload.h.length + 1;
    for (let i = 0; i < payload.h.length; i++) {
      const rf = baseFrame + i;
      if (rf < 0) continue;
      const rmask = payload.h[i] | 0;
      if (!rbRemoteInputs.has(rf)) {
        rbRemoteInputs.set(rf, rmask);
        if (rf > rbLastConfirmedRemoteFrame) {
          rbLastConfirmedRemoteFrame = rf;
          rbLastConfirmedRemoteMask = rmask;
        }
        if (rbPredictedInputs.has(rf) && rbPredictedInputs.get(rf) !== rmask && rf < simState.frame) {
          rbPendingRemoteFrame = rbPendingRemoteFrame === null ? rf : Math.min(rbPendingRemoteFrame, rf);
        }
      }
    }
    if (typeof payload.cs === 'number' && typeof payload.csf === 'number') {
      const slot = SNAPSHOT_RING[payload.csf % RING_SIZE];
      if (slot && slot.frame === payload.csf && slot.checksum !== payload.cs) {
        rbChecksumMismatches++;
        if (rbChecksumMismatches <= 3) {
          console.warn(`[Rollback] Checksum drift at frame ${payload.csf}: local=${slot.checksum}, remote=${payload.cs}`);
        }
      }
    }
  }
  let roundTimer = 99;
  let timerTicks = 0;
  let bannerTimer = 0;
  let introPhase = 0; // 0: none, 1: ROUND X flash, 2: FIGHT! flash
  let introTimer = 0;
  let postMatchCallback = null;
  let lastRoundWinner = null;
  let p1BeastBannerTimer = 0;
  let p2BeastBannerTimer = 0;
  let vsTimer = 0;
  let debugBoxes = false; // Toggle with 'H' key: Blue=Pushbox, Green=Hurtbox, Red=Hitbox

  let p1 = null;
  let p2 = null;
  let particles = [];
  let bloodDrops = [];
  let bloodStains = [];
  let floatingTexts = [];
  let shockwaves = [];
  let starbursts = [];
  let clawSlashes = [];   // tiger claw streaks (Munna beast hits, Rising Scrape Up)
  let tornadoes = [];     // Screw Upper cyclones: a sky-high pillar on hit, a small ground vortex on block

  // Saved Options (Difficulty: easy|medium|hard|brutal, Match Time, Blood & Gore)
  const savedOpts = (() => {
    try {
      return JSON.parse(localStorage.getItem('br_options') || '{}');
    } catch {
      return {};
    }
  })();
  // v2: everyone starts again on the defaults (99s timer, Medium CPU); later choices are kept
  const OPTS_VERSION = 2;
  const optsCurrent = savedOpts.v === OPTS_VERSION;
  const gameOptions = {
    v: OPTS_VERSION,
    difficulty: (optsCurrent && savedOpts.difficulty) || 'medium',
    matchTime: (optsCurrent && Number(savedOpts.matchTime)) || 99,
    bloodGore: savedOpts.bloodGore !== undefined ? !!savedOpts.bloodGore : true,
    vibration: savedOpts.vibration !== undefined ? !!savedOpts.vibration : true,
    hdr: HDR_OK && savedOpts.hdr === true
  };

  // Input Tracking (Strict Mapping)
  const keysHeld = new Set();
  const keysJustPressed = new Set();

  // ---- Controllers (PC only) + per-player input for local 2-player VERSUS ----
  // 1P: keyboard and every connected pad drive P1. 2P: two pads -> P1 = pad 1 (+ keyboard), P2 = pad 2;
  // one pad -> P1 = keyboard, P2 = the pad. VERSUS cannot start without at least one controller.
  const GP = window.GamepadInput && window.GamepadInput.enabled ? window.GamepadInput : null;
  let versusMode = false;
  // PRACTICE: pick a fighter + a CPU dummy that never moves; beast bar starts full, no timer
  let practiceMode = false;
  let dummyLowGuard = false;   // debug (?debug=1): the practice dummy holds crouch + back
  let versusSelectPhase = 1; // 1 = P1 picking, 2 = P2 picking
  let versusP1Data = null;
  const PLAYER_INPUT = [{ held: new Set(), just: new Set() }, { held: new Set(), just: new Set() }];
  function mergeInput(dst, held, just) {
    held.forEach((c) => dst.held.add(c));
    just.forEach((c) => dst.just.add(c));
  }
  function rebuildPlayerInputs() {
    const [a, b] = PLAYER_INPUT;
    a.held.clear(); a.just.clear(); b.held.clear(); b.just.clear();
    mergeInput(a, keysHeld, keysJustPressed);
    const pads = GP ? GP.list() : [];
    if (!versusMode) pads.forEach((pd) => mergeInput(a, pd.held, pd.just));
    else if (pads.length >= 2) { mergeInput(a, pads[0].held, pads[0].just); mergeInput(b, pads[1].held, pads[1].just); }
    else if (pads.length === 1) mergeInput(b, pads[0].held, pads[0].just);
  }
  function inputOf(f) {
    return PLAYER_INPUT[f === p2 ? 1 : 0];
  }
  // ---- Controller rumble: only the pad(s) driving fighter f, never during a rollback re-sim ----
  // 1P / arcade / practice: every pad drives P1. Online: every pad drives the local fighter.
  // 2P versus: pad 1 -> P1 and pad 2 -> P2 (a lone pad belongs to P2).
  function padsOf(f) {
    if (!GP || !f || f.isCPU) return [];
    const pads = GP.list();
    if (!pads.length) return [];
    if (onlineRole) return f === (onlineRole === 'guest' ? p2 : p1) ? pads : [];
    if (!versusMode) return f === p1 ? pads : [];
    if (pads.length >= 2) return [pads[f === p1 ? 0 : 1]];
    return f === p2 ? [pads[0]] : [];
  }
  // strength presets: [strong motor, weak motor, ms]
  const RUMBLE = {
    land: [0.0, 0.22, 55],      // your light hit connects: a short buzz
    landHeavy: [0.25, 0.4, 90], // your kick / sweep connects
    block: [0.0, 0.18, 60],     // you guarded a hit
    hit: [0.25, 0.45, 110],     // you took a light hit
    hitHeavy: [0.55, 0.7, 170], // you took a heavy hit
    launch: [0.85, 0.9, 280],   // launched by a special, a projectile or a Beast eruption
    counter: [0.7, 0.8, 200],   // sweep caught a sidestep (both players feel it)
    beast: [0.6, 0.4, 450],     // you transformed into the Beast
    koWin: [0.4, 0.6, 300],
    koLose: [1.0, 1.0, 650]
  };
  function rumbleFor(f, kind) {
    if (simResimulating || !gameOptions.vibration) return;
    const r = RUMBLE[kind];
    if (r) padsOf(f).forEach((pd) => GP.rumble(pd.index, r[0], r[1], r[2]));
  }
  function versusDeviceLabel() {
    const n = GP ? GP.count() : 0;
    return n >= 2 ? 'P1: CONTROLLER 1  \u2022  P2: CONTROLLER 2' : 'P1: KEYBOARD  \u2022  P2: CONTROLLER';
  }

  const PAD_FIGHT_MODES = ['FIGHT', 'ROUND_INTRO', 'ROUND_END'];
  function handlePadStart(padIdx) {
    if (quitConfirmOpen()) return;
    if (PAD_FIGHT_MODES.includes(gameMode)) { togglePause(); return; }
    handlePadMenu('Enter', padIdx);
  }
  function handlePadMenu(code, padIdx) {
    if (quitConfirmOpen()) { quitConfirmKey(code); return; }
    if (window.Story && window.Story.active) { window.Story.key(code); return; }
    if (document.body.classList.contains('intro-active')) {
      if (code === 'Enter' || code === 'Escape') {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: code, code, bubbles: true }));
      }
      return;
    }
    if (isPaused) {
      if (optionsReturnToPause && !optionsScreen.classList.contains('hidden')) {
        if (code === 'Escape') saveAndCloseOptions();
        else padNavigateDom(code, optionsScreen);
      } else if (movesOpen()) {
        movesKey(code);
      } else {
        if (code === 'Escape') togglePause();
        else padNavigateDom(code, pauseList);
      }
      return;
    }
    if (PAD_FIGHT_MODES.includes(gameMode) || gameMode === 'POST_MATCH_BANNER') return;
    if (['TITLE', 'ARCADE_INTRO', 'STORY', 'SELECT', 'STAGE_SELECT', 'VS', 'BOSS_VIDEO', 'GALLERY', 'DEV', 'SCORES', 'CONTINUE'].includes(gameMode)) {
      handleMenuKey(code);
      return;
    }
    padNavigateDom(code);
  }
  // Button menus (main menu, options, results, credits): D-pad moves a highlight, A/Cross presses it
  let padFocusEl = null;
  function padNavigateDom(code, rootEl) {
    const root = rootEl || [...document.querySelectorAll('.screen-overlay:not(.hidden)')].pop();
    if (!root) return;
    const items = [...root.querySelectorAll('button, select')].filter(
      (el) => !el.disabled && el.offsetParent !== null && !el.closest('.hidden')
    );
    if (!items.length) return;
    let i = items.indexOf(padFocusEl);
    const cur = i >= 0 ? items[i] : null;
    if (code === 'Enter') {
      if (!cur) padFocus(items[0]);
      else if (cur.tagName === 'SELECT') padCycleSelect(cur, 1);
      else cur.click();
      return;
    }
    if (code === 'Escape') {
      const back = items.find((el) => /back|close|resume/i.test(el.id));
      if (back) back.click();
      return;
    }
    if (cur && cur.tagName === 'SELECT' && (code === 'ArrowLeft' || code === 'ArrowRight')) {
      padCycleSelect(cur, code === 'ArrowRight' ? 1 : -1);
      return;
    }
    const d = code === 'ArrowDown' || code === 'ArrowRight' ? 1 : code === 'ArrowUp' || code === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    i = i < 0 ? (d > 0 ? 0 : items.length - 1) : (i + d + items.length) % items.length;
    padFocus(items[i]);
    SoundFX.playMenuSelect();
  }
  function padFocus(el) {
    if (padFocusEl) padFocusEl.classList.remove('pad-focus');
    padFocusEl = el;
    el.classList.add('pad-focus');
    el.focus({ preventScroll: true });
  }
  function padCycleSelect(sel, d) {
    sel.selectedIndex = (sel.selectedIndex + d + sel.options.length) % sel.options.length;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    SoundFX.playMenuSelect();
  }

  function normalizeCode(e) {
    if (e.code) return e.code;
    return e.key;
  }

  window.addEventListener('keydown', (e) => {
    // Allow typing in name/room inputs without game key interception
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) {
      return;
    }
    const code = normalizeCode(e);
    if (quitConfirmOpen()) {
      // the quit prompt owns the keys while it is up
      e.preventDefault();
      if (!keysHeld.has(code)) quitConfirmKey(code);
      keysHeld.add(code);
      return;
    }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyD'].includes(code)) {
      e.preventDefault();
    }
    if (!keysHeld.has(code)) {
      keysJustPressed.add(code);
      if (code === 'KeyH') debugBoxes = !debugBoxes;
      if (
        (code === 'Escape' || code === 'KeyP') &&
        (gameMode === 'FIGHT' || gameMode === 'ROUND_INTRO' || gameMode === 'ROUND_END')
      ) {
        if (movesOpen()) movesKey('Escape');
        else togglePause();
      } else if (isPaused && !(optionsReturnToPause && !optionsScreen.classList.contains('hidden'))) {
        // the pause menu, like the main menu: arrows move the highlighted plate, Enter picks it
        const k = code === 'Space' || code === 'NumpadEnter' ? 'Enter' : code;
        if (movesOpen()) movesKey(k);
        else if (['Enter', 'ArrowUp', 'ArrowDown'].includes(k)) { e.preventDefault(); padNavigateDom(k, pauseList); }
      }
    }
    // main menu: the arrows / Enter drive the highlighted plate (not the browser's own button focus,
    // which would fire a focused button a second time)
    if (['MENU', 'GALLERY', 'DEV', 'SCORES'].includes(gameMode) && ['Enter', 'NumpadEnter', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
    keysHeld.add(code);
    handleMenuKey(code);
  });

  // Menu routing shared by the keyboard and controllers (a pad's A/Cross arrives as Enter, B/Circle as Escape)
  function handleMenuKey(code) {
    if (gameMode === 'TITLE' && (code === 'Enter' || code === 'Space')) {
      goToMenu();
    } else if (gameMode === 'ARCADE_INTRO' && (code === 'Enter' || code === 'Space')) {
      goToSelect();
    } else if (gameMode === 'ARCADE_INTRO' && code === 'Escape') {
      goToMenu();
    } else if (gameMode === 'STORY' && (code === 'Enter' || code === 'Space')) {
      continueFromStory();
    } else if (gameMode === 'SELECT') {
      handleSelectKey(code);
    } else if (gameMode === 'STAGE_SELECT') {
      handleStageSelectKey(code);
    } else if (gameMode === 'VS' && (code === 'Enter' || code === 'Space')) {
      if (!vsLoad.held) vsTimer = 1;
    } else if (gameMode === 'MENU' && !menuScreen.classList.contains('hidden')) {
      const k = code === 'Space' || code === 'NumpadEnter' ? 'Enter' : code;
      if (['Enter', 'ArrowUp', 'ArrowDown'].includes(k)) padNavigateDom(k, menuScreen);
    } else if (gameMode === 'BOSS_VIDEO' && bossVideoCanSkip && (code === 'Enter' || code === 'Space' || code === 'Escape')) {
      finishBossVideo();
    } else if (gameMode === 'GALLERY' && window.Gallery) {
      window.Gallery.key(code === 'Space' || code === 'NumpadEnter' ? 'Enter' : code);
    } else if (gameMode === 'DEV') {
      devKey(code === 'Space' || code === 'NumpadEnter' ? 'Enter' : code);
    } else if (gameMode === 'SCORES') {
      scoresKey(code === 'Space' || code === 'NumpadEnter' ? 'Enter' : code);
    } else if (gameMode === 'CONTINUE') {
      continueKey(code);
    }
  }

  window.addEventListener('keyup', (e) => {
    keysHeld.delete(normalizeCode(e));
  });

  const IS_MOBILE_DEVICE =
    window.matchMedia('(hover: none) and (pointer: coarse)').matches || window.innerWidth <= 900;

  function isMobileDevice() {
    return IS_MOBILE_DEVICE;
  }

  function enterMobileFullscreenLandscape() {
    if (!isMobileDevice()) return;
    const target = document.documentElement;
    const req =
      target.requestFullscreen ||
      target.webkitRequestFullscreen ||
      target.msRequestFullscreen;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (req && !fsEl) {
      Promise.resolve(req.call(target))
        .catch(() => {});
    }
  }

  document.addEventListener(
    'click',
    (e) => {
      if (!isMobileDevice()) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        enterMobileFullscreenLandscape();
      }
    },
    true
  );

  // Button Events
  btnStart.addEventListener('click', () => {
    enterMobileFullscreenLandscape();
    goToMenu();
  });
  btnModeArcade.addEventListener('click', () => {
    versusMode = false;
    practiceMode = false;
    goToArcadeIntro();
  });
  if (btnModeOnline) btnModeOnline.addEventListener('click', openOnlineLobby);
  if (btnHostRoom) btnHostRoom.addEventListener('click', hostOnlineRoom);
  if (btnJoinRoom) btnJoinRoom.addEventListener('click', () => joinOnlineRoom(joinCodeInput ? joinCodeInput.value : ''));
  if (btnRefreshRooms) btnRefreshRooms.addEventListener('click', refreshOpenRooms);
  if (btnOnlineBack) btnOnlineBack.addEventListener('click', goToMenu);
  if (btnOnlineRematch) btnOnlineRematch.addEventListener('click', requestOnlineRematch);
  if (btnOnlineMenu) btnOnlineMenu.addEventListener('click', goToMenu);
  // Arcade Mode briefing banner: shown every time Arcade is chosen; any key / tap continues
  const arcadeIntroScreen = document.getElementById('arcade-intro-screen');
  function goToArcadeIntro() {
    SoundFX.playMenuConfirm();
    gameMode = 'ARCADE_INTRO';
    hudEl.classList.add('hidden');
    showOnlyScreen(arcadeIntroScreen);
    arcadeIntroScreen.classList.remove('intro-in');
    void arcadeIntroScreen.offsetWidth;
    arcadeIntroScreen.classList.add('intro-in');
  }
  if (arcadeIntroScreen) arcadeIntroScreen.addEventListener('click', () => { if (gameMode === 'ARCADE_INTRO') goToSelect(); });

  // 2-player VERSUS (PC only, needs at least one controller)
  const btnModeVersus = document.getElementById('btn-mode-versus');
  const versusNote = document.getElementById('versus-note');
  function updateVersusButton() {
    if (!btnModeVersus) return;
    const n = GP ? GP.count() : 0;
    btnModeVersus.classList.toggle('locked', n === 0);
    if (versusNote) {
      versusNote.textContent = n === 0
        ? 'Plug in an Xbox or PlayStation controller to unlock 2-player VERSUS'
        : versusDeviceLabel();
    }
    const dev = document.getElementById('select-versus-devices');
    if (dev) dev.textContent = versusDeviceLabel();
  }
  function startVersusSelect() {
    versusMode = true;
    practiceMode = false;
    versusSelectPhase = 1;
    versusP1Data = null;
    goToSelect();
  }
  if (btnModeVersus) {
    btnModeVersus.addEventListener('click', () => {
      if (!GP || GP.count() === 0) {
        updateVersusButton();
        if (versusNote) {
          versusNote.classList.remove('flash');
          void versusNote.offsetWidth;
          versusNote.classList.add('flash');
        }
        SoundFX.playMenuSelect();
        return;
      }
      startVersusSelect();
    });
  }
  if (GP) {
    GP.onChange((pads) => {
      updateVersusButton();
      // a VERSUS player's controller dropped out mid-fight: pause until it is back
      if (versusMode && pads.length === 0 && PAD_FIGHT_MODES.includes(gameMode) && !isPaused) togglePause();
    });
  }
  updateVersusButton();
  btnModeOptions.addEventListener('click', () => openOptions(false));
  const btnModePractice = document.getElementById('btn-mode-practice');
  function startPracticeSelect() {
    versusMode = false;
    practiceMode = true;
    versusSelectPhase = 1;
    versusP1Data = null;
    goToSelect();
  }
  if (btnModePractice) btnModePractice.addEventListener('click', startPracticeSelect);
  btnOptionsBack.addEventListener('click', saveAndCloseOptions);
  if (btnModeExit) btnModeExit.addEventListener('click', () => openQuitConfirm('menu', btnModeExit));
  btnModeCredits.addEventListener('click', openStandaloneCredits);
  btnModeScores.addEventListener('click', openLeaderboard);
  // one 'visit' row per game launch (the owner's own IP is never logged)
  setTimeout(() => { try { OnlineManager.logPlayerVisit({ playerName, mode: 'visit' }); } catch {} }, 1500);
  btnScoresRefresh.addEventListener('click', loadLeaderboard);
  btnScoresBack.addEventListener('click', goToMenu);
  // Hall of Champions: arrows scroll the list, left / right / Enter work the two plates, R refreshes
  const hallList = document.getElementById('leaderboard-list');
  function scoresKey(code) {
    if (code === 'Escape') { goToMenu(); return; }
    if (code === 'KeyR') { SoundFX.playMenuSelect(); loadLeaderboard(); return; }
    if (code === 'ArrowUp' || code === 'ArrowDown') { hallList.scrollBy({ top: code === 'ArrowUp' ? -70 : 70, behavior: 'smooth' }); return; }
    if (['Enter', 'ArrowLeft', 'ArrowRight'].includes(code)) padNavigateDom(code === 'ArrowLeft' ? 'ArrowUp' : code === 'ArrowRight' ? 'ArrowDown' : code, leaderboardScreen.querySelector('.hc-btns'));
  }

  // ---- Gallery (gallery.js draws and drives it; the engine only opens it and passes keys on) ----
  if (btnModeGallery) btnModeGallery.addEventListener('click', () => {
    if (!window.Gallery) return;
    SoundFX.playMenuConfirm();
    gameMode = 'GALLERY';
    hudEl.classList.add('hidden');
    showOnlyScreen(galleryScreen);
    window.Gallery.open({
      onBack: goToMenu,
      musicOff: () => SoundFX.stopBGM(),
      musicOn: () => { SoundFX.startBGM(); SoundFX.resumeCurrentBGM(); }
    });
  });

  // ---- Dev Mode screen ----
  const devList = document.getElementById('dev-list');
  const DEV_ITEMS = [
    { key: 'oneHit', label: 'ONE-HIT K.O. (YOUR HITS)', vals: [false, true] },
    { key: 'god', label: 'INVINCIBLE PLAYER 1', vals: [false, true] },
    { key: 'beastFull', label: 'BEAST GAUGE ALWAYS FULL', vals: [false, true] },
    { key: 'rounds', label: 'ROUNDS PER MATCH', vals: [1, 3, 5], fmt: (v) => `BEST OF ${v}` },
    { key: 'stage', label: 'ARCADE STARTS AT', vals: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], fmt: (v) => (v === ARCADE_FINAL ? 'FINAL BOSS' : `STAGE ${v}`) },
    { key: 'hitboxes', label: 'SHOW HITBOXES', vals: [false, true] },
    { key: 'unlockAll', label: 'UNLOCK ALL GALLERY', vals: [false, true] },
    { act: 'arcade', label: 'START ARCADE NOW' },
    { act: 'reset', label: 'RESET SWITCHES' },
    { act: 'off', label: 'TURN OFF DEV MODE' },
    { act: 'back', label: 'BACK' }
  ];
  function devValText(it) {
    const v = devOpts[it.key];
    return it.fmt ? it.fmt(v) : v ? 'ON' : 'OFF';
  }
  function saveDevOpts() {
    try { localStorage.setItem('br_dev_opts', JSON.stringify(devOpts)); } catch {}
  }
  function renderDevList() {
    devList.innerHTML = DEV_ITEMS.map((it, i) => it.key
      ? `<button type="button" class="mm-btn mm-steel dv-item" data-i="${i}"><span class="mm-plate"></span><span class="mm-label">${it.label}</span><span class="dv-val${devOpts[it.key] !== DEV_DEFAULTS[it.key] ? ' dv-on' : ''}">&#9664; ${devValText(it)} &#9654;</span></button>`
      : `<button type="button" class="mm-btn ${it.act === 'arcade' ? 'mm-hot' : 'mm-steel'} dv-item" data-i="${i}"><span class="mm-plate"></span><span class="mm-label">${it.label}</span></button>`).join('');
    devList.querySelectorAll('.mm-btn').forEach((el) => el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || padFocusEl === el) return;
      padFocus(el);
      SoundFX.playMenuSelect();
    }));
  }
  function devChange(btn, d) {
    const it = DEV_ITEMS[+btn.dataset.i];
    if (!it || !it.key) return false;
    const k = it.vals.indexOf(devOpts[it.key]);
    devOpts[it.key] = it.vals[(k + d + it.vals.length) % it.vals.length];
    saveDevOpts();
    SoundFX.playMenuSelect();
    const i = btn.dataset.i;
    renderDevList();
    padFocus(devList.querySelector(`[data-i="${i}"]`));
    return true;
  }
  devList.addEventListener('click', (e) => {
    const btn = e.target.closest('.dv-item');
    if (!btn) return;
    const it = DEV_ITEMS[+btn.dataset.i];
    if (it.key) { devChange(btn, 1); return; }
    if (it.act === 'arcade') btnModeArcade.click();
    else if (it.act === 'reset') { devOpts = Object.assign({}, DEV_DEFAULTS); saveDevOpts(); SoundFX.playMenuConfirm(); renderDevList(); padFocus(devList.querySelector('.mm-btn')); }
    else if (it.act === 'off') {
      devOn = false;
      try { localStorage.removeItem('br_dev'); } catch {}
      refreshDevMenu();
      goToMenu();
    } else goToMenu();
  });
  function devKey(code) {
    if (code === 'Escape') { goToMenu(); return; }
    if ((code === 'ArrowLeft' || code === 'ArrowRight') && padFocusEl && devList.contains(padFocusEl)) { devChange(padFocusEl, code === 'ArrowRight' ? 1 : -1); return; }
    if (['Enter', 'ArrowUp', 'ArrowDown'].includes(code)) padNavigateDom(code, devList);
  }
  function refreshDevMenu() {
    if (btnModeDev) btnModeDev.classList.toggle('hidden', !devOn);
  }
  refreshDevMenu();
  window.addEventListener('br-dev-unlocked', () => {
    devOn = true;
    refreshDevMenu();
  });
  if (btnModeDev) btnModeDev.addEventListener('click', () => {
    SoundFX.playMenuConfirm();
    gameMode = 'DEV';
    hudEl.classList.add('hidden');
    renderDevList();
    showOnlyScreen(devScreen);
    padFocus(devList.querySelector('.mm-btn'));
  });

  btnStoryContinue.addEventListener('click', continueFromStory);
  btnStoryMenu.addEventListener('click', goToMenu);
  btnConfirmFighter.addEventListener('click', startMatchFromSelect);
  btnSelectMenu.addEventListener('click', goToMenu);
  btnPause.addEventListener('click', togglePause);
  // touch HUD pause: only while a fight is running (same rule as the utility-bar button)
  document.getElementById('btn-hud-pause').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!isPaused && (gameMode === 'FIGHT' || gameMode === 'ROUND_INTRO' || gameMode === 'ROUND_END')) togglePause();
  });
  btnPauseResume.addEventListener('click', togglePause);
  if (btnPauseOptions) btnPauseOptions.addEventListener('click', () => openOptions(true));
  btnPauseRestart.addEventListener('click', () => {
    isPaused = false;
    optionsReturnToPause = false;
    pauseScreen.classList.add('hidden');
    optionsScreen.classList.add('hidden');
    nextStageIdx = currentStageIdx;
    startMatch(p1.data, p2.data);
  });
  btnPauseMenu.addEventListener('click', goToMenu);
  if (btnPauseExit) btnPauseExit.addEventListener('click', () => openQuitConfirm('pause', btnPauseExit));

  // ---- Pause: FIGHTER MOVES & COMBOS ----
  // The list is built from the fighter's own data (humanChain / beastChain / beastFinisher /
  // drillTalon + BEAST_FINISHERS), so it always matches what the chain engine (beginAttack) fires.
  const MOVE_INFO = {
    kick: 'Three spinning crescent kicks; the last one launches.',
    slam: 'Hop and crash down belly-first, bouncing for 3 hits; the last sends them skidding.',
    rise: 'Spiralling leap with a rising claw flurry: 3 claws, each one freezing both fighters for a moment, the last launches.',
    trunk: 'Heavy wind-up, three trunk lashes; the third hurls them across the stage.',
    saxe: 'Hop back, forward somersault, then a landing axe kick.',
    fist: 'Hop back, the fist ignites, then a 4-hit flaming lunge punch.',
    twister: 'Flip upside down and spin skyward: 3 hits, a strong anti-air.',
    tsuper: 'His SUPER, human form, from half a gauge: time stops while energy streams into him, then three rising uppercuts: two short ones (2 hits each) and a flaming corkscrew (3 hits) that launches them into a hard knockdown. 7 hits, a freeze on every hit, spends half the gauge (the rest stays for another super or the Beast). With the gauge FULL it spends all of it on a DOUBLE SUPER: he lands still holding them and goes straight into a second Tiger Ascent. On touch: the 3D button turns into SUPER.',
    tatsu: 'Three rising spin kicks, then a slow spinning finisher kick.',
    tiger: 'Run-up into three hopping flying knees.',
    btiger: 'Run-up into three hopping flying knees with beast power.',
    screw: 'Coiled wind-up into a spinning corkscrew uppercut.',
    blaze: 'The fist ignites, then a 5-hit spiralling flame uppercut.',
    whirl: 'Short crouch, then 6 spinning rush kicks that carry them along.',
    volley: 'Hops back drawing both pistols: a 7-shot volley and one heavy shot.',
    zane: 'Rockets forward into 5 rapid mandible strikes.',
    mdrill: 'Rockets forward spinning like a drill: 5 claw strikes.',
    slap: 'Leans in for 8 open-palm slaps; the last is a double-palm thrust.',
    gsurge: 'Steps back and sends a shockwave along the ground.',
    sblaze: 'Plants, gathers a fire orb and hurls it.',
    snare: 'Four chained kicks ending in a flying kick.',
    bloom: 'Rising knee, backflip kick, then an overhead kick flurry: 5 hits in the air.',
    cyclone: 'Two spinning kicks and a straight flying kick: 3 hits.',
    ascent: 'Crouch, then 5 rising high claws.',
    kungfu: 'Palm thrust, backfist, low sweep, rising palm and a power strike.',
    beak: 'Flies back and up, then dives in for 5 pecking strikes.',
    shoryu: 'Invincible rising uppercut; beats jump-ins.',
    tornado: 'Coiled wind-up into a spinning claw tornado.',
    hishou: 'A soaring flying kick that plants on the chest for 4 kicks.',
    moonflip: 'Rising somersault anti-air: 4 kicks on the way up.',
    fdive: 'Leap and dive onto the chest: 9 stomping kicks down to the floor.',
    maxfalcon: 'Ricochet across the screen through them: 7 rushes, the last a heavy punch.',
    drill: 'Rockets up, hangs, then a spinning diagonal Drill Talon dive.',
    bbolt: 'Steps back, gathers his blood and hurls a crimson bolt.',
    ndive: 'Flies cape-first across the stage at chest height: one heavy hit.',
    mist: 'Dissolves into mist and re-forms behind the opponent. Untouchable while it lasts.',
    bite: 'Up close: an unblockable grab that bites 3 times, draining their health into his.'
  };
  const pauseList = document.getElementById('pause-list');
  const pauseMoves = document.getElementById('pause-moves');
  const pmTabs = document.getElementById('pm-tabs');
  const pmBody = document.getElementById('pm-body');
  let movesSide = 1;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const K = (k) => `<kbd>${k}</kbd>`;
  const THEN = '<span class="pm-then">&rsaquo;</span>';
  const OR = '<span class="pm-or">/</span>';
  function moveName(kind) {
    if (kind === 'drill') return 'DRILL TALON!';
    const c = BEAST_FINISHERS[kind];
    return c ? c.name : kind;
  }
  function moveRow(name, keys, desc, basic) {
    return `<div class="pm-row${basic ? ' basic' : ''}"><div class="pm-name">${esc(name)}</div>` +
      `<div class="pm-keys">${keys}</div>${desc ? `<div class="pm-desc">${esc(desc)}</div>` : ''}</div>`;
  }
  // one form's chain finishers as rows: [third input, finisher kind] pairs
  function chainRows(br, any) {
    const opener = `${K('A')}${OR}${K('S')}`;
    const seq = (third) => `${opener}${THEN}${opener}${THEN}${third}`;
    if (any) return moveRow(moveName(any), seq(`${K('A')}${OR}${K('S')}`), MOVE_INFO[any]);
    if (!br) return '';
    const fk = BEAST_FINISHERS[br.punch];
    if (br.punch && br.punch === br.kick) return moveRow(moveName(br.punch), seq(`${K('A')}${OR}${K('S')}`), MOVE_INFO[br.punch]);
    let out = '';
    if (br.punch) {
      out += fk && fk.projectile
        ? moveRow(moveName(br.punch), `${K('A')}${THEN}${K('A')}${THEN}${K('A')} <span class="pm-chip">NO CONTACT NEEDED</span>`, MOVE_INFO[br.punch] + ' Three punches thrown, from any range.')
        : moveRow(moveName(br.punch), seq(K('A')), MOVE_INFO[br.punch]);
    }
    if (br.kick) out += moveRow(moveName(br.kick), seq(K('S')), MOVE_INFO[br.kick]);
    return out;
  }
  function renderMovesList(fighter) {
    const d = fighter.data;
    const basics = [
      moveRow('Punch', K('A'), 'Quick strike. Tap again to chain.', true),
      moveRow('Kick', K('S'), 'Heavy strike with knockback.', true),
      moveRow('Punch into Kick', `${K('A')}${THEN}${K('S')}`, 'Cancel a punch straight into a kick.', true),
      moveRow('Jump / Crouch', `${K('↑')}${OR}${K('↓')}`, 'Jump attacks: in the air press A or S. Low attacks: hold ↓ + A or S.', true),
      moveRow('Move / Block', `${K('←')}${OR}${K('→')}`, 'Hold away from the opponent to block; add ↓ to block low.', true),
      moveRow('3D Sidestep', K('D'), 'Step into or out of the screen; hold to circle around.', true),
      moveRow('Beast Transform', K('X'), 'Transform once the beast gauge is at least half full.', true)
    ];
    let humanRows = chainRows(d.humanChain, null) || (d.superMove ? '' :
      '<div class="pm-desc">No special chain in human form. Transform with X to unleash the beast finishers.</div>');
    if (d.superMove) {
      humanRows += moveRow(moveName(d.superMove), `${K('D')} <span class="pm-chip">SUPER &bull; HALF GAUGE</span>`, MOVE_INFO[d.superMove]);
      // his D button doubles as the SUPER once the gauge is full
      basics[5] = moveRow('3D Sidestep / SUPER', K('D'), 'Step into or out of the screen; hold to circle around. With half the gauge in human form: his SUPER (a double at full gauge).', true);
    }
    const beastRows = d.drillTalon ? chainRows(null, 'drill') : chainRows(d.beastChain, d.beastChain ? null : d.beastFinisher);
    if (d.noBeast) {
      // no beast form: X spends the gauge on his blood arts instead
      basics[6] = moveRow(d.gaugeName || 'Gauge', K('X'), 'Spends the gauge: Mist Step (a quarter), or the Crimson Bite up close (half).', true);
    }
    const artsRows = d.noBeast
      ? moveRow(moveName('mist'), `${K('X')} <span class="pm-chip">1/4 GAUGE</span>`, MOVE_INFO.mist) +
        moveRow(moveName('bite'), `${K('X')} <span class="pm-chip">CLOSE &bull; 1/2 GAUGE</span>`, MOVE_INFO.bite)
      : null;
    pmBody.innerHTML =
      `<section class="pm-sec"><h3>${d.noBeast ? esc(d.beastName.toUpperCase()) : 'HUMAN'} &mdash; ${esc(d.name.toUpperCase())}</h3>${humanRows}</section>` +
      (d.noBeast
        ? `<section class="pm-sec"><h3>${esc((d.gaugeName || '').toUpperCase())} &mdash; NO BEAST FORM</h3>${artsRows}</section>`
        : `<section class="pm-sec"><h3>BEAST &mdash; ${esc((d.beastName || 'BEAST').toUpperCase())}</h3>${beastRows || '<div class="pm-desc">No beast finisher.</div>'}</section>`) +
      `<div class="pm-note">COMBO RULES: the first two strikes must connect (hit or blocked) while standing &mdash; crouching strikes and whiffs do not count. Press the third within 2 seconds. ${K('A')} = punch, ${K('S')} = kick.</div>` +
      `<section class="pm-sec wide"><h3 class="steel">CONTROLS</h3></section>` +
      `<section class="pm-sec">${basics.slice(0, 4).join('')}</section>` +
      `<section class="pm-sec">${basics.slice(4).join('')}</section>`;
    pmBody.scrollTop = 0;
    if (GP && GP.refreshPrompts) GP.refreshPrompts(pmBody);
  }
  // the fighters the players control: P1 (P2 too in local versus; the guest's own fighter online)
  function movesFighters() {
    if (onlineRole) return [onlineRole === 'host' ? p1 : p2];
    return versusMode ? [p1, p2] : [p1];
  }
  function showMovesFor(side) {
    const list = movesFighters();
    movesSide = Math.max(1, Math.min(list.length, side));
    pmTabs.innerHTML = list.length > 1
      ? list.map((f, i) => `<button class="pm-tab${i + 1 === movesSide ? ' on' : ''}" data-side="${i + 1}">P${i + 1} &bull; ${esc(f.data.name.toUpperCase())}</button>`).join('')
      : '';
    renderMovesList(list[movesSide - 1]);
  }
  function openMovesView() {
    SoundFX.playMenuConfirm();
    pauseList.classList.add('hidden');
    pauseMoves.classList.remove('hidden');
    pauseScreen.classList.add('pm-show-moves');
    showMovesFor(1);
    padFocus(document.getElementById('btn-moves-back'));
  }
  function closeMovesView(silent) {
    if (!silent) SoundFX.playMenuSelect();
    pauseMoves.classList.add('hidden');
    pauseList.classList.remove('hidden');
    pauseScreen.classList.remove('pm-show-moves');
    padFocus(document.getElementById('btn-pause-moves'));
  }
  const movesOpen = () => isPaused && !pauseMoves.classList.contains('hidden');
  // keys / pad inside the moves view: up/down scroll, left/right switch player tab, Enter/Esc back
  function movesKey(code) {
    if (code === 'ArrowUp' || code === 'ArrowDown') pmBody.scrollBy({ top: code === 'ArrowUp' ? -90 : 90, behavior: 'smooth' });
    else if (code === 'ArrowLeft' || code === 'ArrowRight') { if (movesFighters().length > 1) { SoundFX.playMenuSelect(); showMovesFor(movesSide === 1 ? 2 : 1); } }
    else if (code === 'Enter' || code === 'Escape') closeMovesView();
  }
  document.getElementById('btn-pause-moves').addEventListener('click', openMovesView);
  document.getElementById('btn-moves-back').addEventListener('click', () => closeMovesView());
  pmTabs.addEventListener('click', (e) => {
    const t = e.target.closest('.pm-tab');
    if (t) { SoundFX.playMenuSelect(); showMovesFor(+t.dataset.side); }
  });
  btnRematch.addEventListener('click', () => {
    SoundFX.playMenuConfirm();
    if (arcadeLost && isArcadeRun()) {
      // continue: the lost match's points are dropped, and the run no longer earns the no-continue bonus
      arcadeContinues++;
      liveMatchScore = arcadeScore;
    }
    arcadeLost = false;
    nextStageIdx = currentStageIdx;
    startMatch(p1.data, p2.data);
  });
  btnChangeFighter.addEventListener('click', () => {
    SoundFX.playMenuSelect();
    if (versusMode) startVersusSelect();
    else if (practiceMode) startPracticeSelect();
    else goToMenu();
  });
  // (only the Credits from the main menu have a BACK button: an Arcade clear rolls them to the end card)
  btnCreditsChange.addEventListener('click', () => {
    SoundFX.playMenuSelect();
    goToMenu();
  });
  // ---- EXIT GAME confirmation (main menu / pause): NO is highlighted first; arrows / D-pad switch,
  // Enter / A picks, Esc / B (or a click outside) backs out ----
  const quitConfirmEl = document.getElementById('quit-confirm');
  const qcYes = document.getElementById('qc-yes'), qcNo = document.getElementById('qc-no');
  let qcReturnFocus = null, qcExiting = false;
  function quitConfirmOpen() { return !!quitConfirmEl && !quitConfirmEl.classList.contains('hidden'); }
  function openQuitConfirm(from, returnEl) {
    if (!quitConfirmEl) { exitDesktopApp(); return; }
    qcReturnFocus = returnEl || null; qcExiting = false;
    const txt = document.getElementById('qc-text');
    if (txt) txt.textContent = from === 'pause'
      ? 'The current fight will be lost. Close Sudeshans Roar and return to the desktop?'
      : 'Close Sudeshans Roar and return to the desktop?';
    quitConfirmEl.classList.remove('hidden', 'qc-exiting');
    if (GP && GP.refreshPrompts) GP.refreshPrompts(quitConfirmEl);
    padFocus(qcNo);
    SoundFX.playFinisher('whiff');
  }
  function closeQuitConfirm() {
    if (!quitConfirmOpen()) return;
    quitConfirmEl.classList.add('hidden');
    quitConfirmEl.classList.remove('qc-exiting');
    qcExiting = false;
    SoundFX.playMenuSelect();
    if (qcReturnFocus && qcReturnFocus.offsetParent !== null) padFocus(qcReturnFocus);
  }
  function confirmQuit() {
    if (qcExiting) return;
    qcExiting = true;
    SoundFX.playMenuConfirm();
    quitConfirmEl.classList.add('qc-exiting');
    setTimeout(() => {
      exitDesktopApp();
      // a browser tab that refuses to close: bring the prompt back down after a moment
      setTimeout(() => { if (quitConfirmOpen()) closeQuitConfirm(); }, 900);
    }, 420);
  }
  function quitConfirmKey(code) {
    if (qcExiting) return;
    const k = code === 'Space' || code === 'NumpadEnter' ? 'Enter' : code;
    if (k === 'Escape' || k === 'Backspace') closeQuitConfirm();
    else if (k === 'Enter') { if (padFocusEl === qcYes) confirmQuit(); else closeQuitConfirm(); }
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) {
      const to = k === 'ArrowLeft' ? qcYes : k === 'ArrowRight' ? qcNo : padFocusEl === qcYes ? qcNo : qcYes;
      if (to !== padFocusEl) { padFocus(to); SoundFX.playMenuSelect(); }
    }
  }
  if (quitConfirmEl) {
    qcYes.addEventListener('click', (e) => { e.stopPropagation(); padFocus(qcYes); confirmQuit(); });
    qcNo.addEventListener('click', (e) => { e.stopPropagation(); closeQuitConfirm(); });
    [qcYes, qcNo].forEach((b) => b.addEventListener('mouseenter', () => { if (padFocusEl !== b && !qcExiting) { padFocus(b); SoundFX.playMenuSelect(); } }));
    quitConfirmEl.addEventListener('click', (e) => { if (!e.target.closest('.qc-opt')) closeQuitConfirm(); });
  }
  function exitDesktopApp() {
    SoundFX.playMenuConfirm();
    cleanupOnlineSession();
    if (window.DesktopBridge && window.DesktopBridge.exitApp) {
      window.DesktopBridge.exitApp();
    } else {
      window.close();
    }
  }
  window.addEventListener('beforeunload', () => {
    if (onlineRole && typeof OnlineManager !== 'undefined') {
      OnlineManager.sendBroadcast('leave', {});
      OnlineManager.closeHostedRoom();
    }
  });

  function syncOptionButtons() {
    const muted = SoundFX.isMuted();
    if (btnMute) btnMute.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    if (btnOptSfx) btnOptSfx.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    if (btnOptMusic) btnOptMusic.textContent = SoundFX.isMusicOn() ? 'MUSIC: ON' : 'MUSIC: OFF';
    const fs = document.body.classList.contains('is-fullscreen');
    if (btnOptFullscreen) btnOptFullscreen.textContent = fs ? 'ON' : 'OFF';
    if (btnFullscreen) btnFullscreen.textContent = fs ? 'EXIT FULL' : 'FULLSCREEN';
  }

  function toggleSfxState() {
    SoundFX.toggleMute();
    syncOptionButtons();
  }

  function toggleFullscreenState() {
    if (window.DesktopBridge && window.DesktopBridge.toggleFullscreen) {
      window.DesktopBridge.toggleFullscreen();
      setTimeout(syncFullscreenClass, 80);
      return;
    }
    const target = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
      else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    }
  }

  btnMute.addEventListener('click', toggleSfxState);
  if (btnOptSfx) btnOptSfx.addEventListener('click', toggleSfxState);
  if (btnOptMusic) btnOptMusic.addEventListener('click', () => {
    SoundFX.setMusicOn(!SoundFX.isMusicOn());
    SoundFX.playMenuSelect();
    syncOptionButtons();
  });

  // Fullscreen (browser API, or the desktop app's F11 / Alt+Enter window fullscreen, which the page only
  // sees as a screen-sized viewport) and the desktop app window: the game fills the screen / window
  // instead of sitting in the 1020 px web frame.
  if ((window.DesktopBridge && window.DesktopBridge.isDesktop) || /Electron/i.test(navigator.userAgent)) {
    document.body.classList.add('desktop-app');
  }
  function syncFullscreenClass() {
    const fs = !!(document.fullscreenElement || document.webkitFullscreenElement) ||
      (Math.abs(window.innerWidth - screen.width) < 2 && Math.abs(window.innerHeight - screen.height) < 2);
    document.body.classList.toggle('is-fullscreen', fs);
    // menus / HUD / prompts were laid out for the ~1000 px web frame: scale them with the frame
    const frame = document.getElementById('arcade-frame');
    const big = document.body.classList.contains('is-fullscreen') || document.body.classList.contains('desktop-app');
    const k = big && frame && window.innerWidth > 900 && window.innerHeight > 560 ? Math.max(1, frame.getBoundingClientRect().width / 1000) : 1;
    document.documentElement.style.setProperty('--ui-scale', k.toFixed(3));
    syncOptionButtons();
  }
  document.addEventListener('fullscreenchange', syncFullscreenClass);
  document.addEventListener('webkitfullscreenchange', syncFullscreenClass);
  window.addEventListener('resize', syncFullscreenClass);
  syncFullscreenClass();

  if (btnFullscreen) btnFullscreen.addEventListener('click', toggleFullscreenState);
  if (btnOptFullscreen) btnOptFullscreen.addEventListener('click', toggleFullscreenState);

  // Mobile Touch Controls Binding (8-way Sega Genesis D-Pad + TouchList sync)
  const touchControlsEl = document.getElementById('touch-controls');
  const genesisDpadEl = document.getElementById('genesis-dpad');
  const dpadIndicators = genesisDpadEl ? Array.from(genesisDpadEl.querySelectorAll('.dpad-ind')) : [];
  const touchBtnMap = new Map();
  document.querySelectorAll('.touch-btn[data-key]').forEach((btn) => {
    touchBtnMap.set(btn.dataset.key, btn);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('selectstart', (e) => e.preventDefault());
  });
  if (genesisDpadEl) {
    genesisDpadEl.addEventListener('contextmenu', (e) => e.preventDefault());
    genesisDpadEl.addEventListener('selectstart', (e) => e.preventDefault());
  }

  let activeTouchKeys = new Set();

  function getDpadKeysFromPoint(clientX, clientY) {
    if (!genesisDpadEl) return [];
    const rect = genesisDpadEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < 10 || dist > rect.width * 0.72) return [];
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const sector = Math.round(deg / 45);
    switch (sector) {
      case 0:
        return ['ArrowRight'];
      case 1:
        return ['ArrowRight', 'ArrowDown'];
      case 2:
        return ['ArrowDown'];
      case 3:
        return ['ArrowLeft', 'ArrowDown'];
      case 4:
      case -4:
        return ['ArrowLeft'];
      case -3:
        return ['ArrowLeft', 'ArrowUp'];
      case -2:
        return ['ArrowUp'];
      case -1:
        return ['ArrowRight', 'ArrowUp'];
      default:
        return [];
    }
  }

  function updateDpadVisuals(keys) {
    if (!dpadIndicators.length) return;
    const up = keys.has('ArrowUp');
    const down = keys.has('ArrowDown');
    const left = keys.has('ArrowLeft');
    const right = keys.has('ArrowRight');
    const activeDirs = new Set();
    if (up && right) activeDirs.add('ur');
    else if (down && right) activeDirs.add('dr');
    else if (down && left) activeDirs.add('dl');
    else if (up && left) activeDirs.add('ul');
    if (up) activeDirs.add('up');
    if (down) activeDirs.add('down');
    if (left) activeDirs.add('left');
    if (right) activeDirs.add('right');
    dpadIndicators.forEach((el) => {
      el.classList.toggle('active', activeDirs.has(el.dataset.dir));
    });
  }

  function applyTouchKeys(nextKeys) {
    for (const code of activeTouchKeys) {
      if (!nextKeys.has(code)) {
        keysHeld.delete(code);
        const btn = touchBtnMap.get(code);
        if (btn) btn.classList.remove('pressed');
      }
    }
    for (const code of nextKeys) {
      if (!activeTouchKeys.has(code)) {
        if (!keysHeld.has(code)) keysJustPressed.add(code);
        keysHeld.add(code);
        const btn = touchBtnMap.get(code);
        if (btn) btn.classList.add('pressed');
      }
    }
    activeTouchKeys = nextKeys;
    updateDpadVisuals(nextKeys);
  }

  function clearAllTouchPointers() {
    applyTouchKeys(new Set());
  }

  if (touchControlsEl && 'ontouchstart' in window) {
    const syncTouches = (e) => {
      e.preventDefault();
      const next = new Set();
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        const el = document.elementFromPoint(t.clientX, t.clientY);
        if (el && el.closest && el.closest('#genesis-dpad')) {
          getDpadKeysFromPoint(t.clientX, t.clientY).forEach((k) => next.add(k));
        } else {
          const btn = el && el.closest ? el.closest('.touch-btn[data-key]') : null;
          if (btn && btn.dataset.key) {
            next.add(btn.dataset.key);
          }
        }
      }
      applyTouchKeys(next);
    };
    touchControlsEl.addEventListener('touchstart', syncTouches, { passive: false });
    touchControlsEl.addEventListener('touchmove', syncTouches, { passive: false });
    touchControlsEl.addEventListener('touchend', syncTouches, { passive: false });
    touchControlsEl.addEventListener('touchcancel', clearAllTouchPointers, { passive: false });
  } else {
    // Desktop / non-touch pointer fallback
    const activeTouchPointers = new Map();
    const syncPointers = () => {
      const next = new Set();
      for (const entry of activeTouchPointers.values()) {
        if (entry.dpad) {
          getDpadKeysFromPoint(entry.x, entry.y).forEach((k) => next.add(k));
        } else if (entry.code) {
          next.add(entry.code);
        }
      }
      applyTouchKeys(next);
    };
    if (genesisDpadEl) {
      genesisDpadEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activeTouchPointers.set(e.pointerId, { dpad: true, x: e.clientX, y: e.clientY });
        syncPointers();
      });
      genesisDpadEl.addEventListener('pointermove', (e) => {
        if (activeTouchPointers.has(e.pointerId)) {
          activeTouchPointers.set(e.pointerId, { dpad: true, x: e.clientX, y: e.clientY });
          syncPointers();
        }
      });
    }
    touchBtnMap.forEach((btn, code) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activeTouchPointers.set(e.pointerId, { code });
        syncPointers();
      });
    });
    const releasePointer = (e) => {
      if (activeTouchPointers.delete(e.pointerId)) syncPointers();
    };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
  }

  window.addEventListener('blur', () => {
    keysHeld.clear();
    clearAllTouchPointers();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keysHeld.clear();
      clearAllTouchPointers();
    }
  });

  // ===================== Character Select (arcade board on painted frames) =====================
  // Two painted frames (16:9 landscape / 9:16 portrait) are swapped by the screen's own shape; the
  // board is fitted inside it (contain) and every slot / ring is placed in % of the frame (style.css).
  // Human faces fill the roster (the beast shows in the big ring); the frame's spare slots are
  // sealed 'coming soon' placeholders for future fighters. Cursor, timer, picks and music all live outside the layout, so resizing or rotating the
  // phone never resets them.
  const csStage = document.getElementById('cs-stage');
  const csTimerEl = selectScreen.querySelector('.cs-timer');
  const csTimerNum = document.getElementById('cs-timer-num');
  const csModeText = document.getElementById('cs-mode-text');
  const csRing = {
    1: { ring: selectScreen.querySelector('.cs-ring-p1'), cv: document.getElementById('cs-ring-p1'), name: document.getElementById('cs-p1-name'), beast: document.getElementById('cs-p1-beast'), lock: document.getElementById('cs-p1-lock'), shown: null },
    2: { ring: selectScreen.querySelector('.cs-ring-p2'), cv: document.getElementById('cs-ring-p2'), name: document.getElementById('cs-p2-name'), beast: document.getElementById('cs-p2-beast'), lock: document.getElementById('cs-p2-lock'), shown: null }
  };
  const csWait = document.getElementById('cs-p2-wait');
  const csBadgeP2 = document.getElementById('cs-badge-p2');
  // slot layouts in % of the frame: landscape = 14 columns x 2 rows, portrait = 8/8/8/6 grid
  const CS_LAYOUT = {
    land: {
      cols: Array.from({ length: 14 }, (_, i) => ((284 + 165.7 * i - 67) / 2720) * 100),
      rows: [(1108 / 1530) * 100, (1295 / 1530) * 100]
    },
    port: {
      cols: Array.from({ length: 8 }, (_, i) => ((187 + 165 * i - 67) / 1530) * 100),
      rows: [1191, 1384, 1578, 1772].map((y) => (y / 2720) * 100)
    }
  };
  let csOrient = 'land';
  let csSlots = [];              // { el, idx (fighter or -1), beast }
  let csTimerLeft = 30;
  let csTimerId = null;
  let csHold = false;            // both picks made: inputs locked for the 3 s hold
  let csHoldTimer = null;
  let csRouletteId = null;
  let csCpuIdx = -1;             // arcade CPU pick shown on the board
  let csCpuLanded = false;
  let arcadePreparedFor = null;  // the ladder built at lock-in (its first opponent is the CPU pick)

  // where fighter i sits: landscape top row (beast below); portrait rows 1-2 (8 + 6 centred), beasts rows 3-4
  function csPos(i) {
    // the secret boss (Kedraj) sits in the bottom-right corner slot, locked or not
    if (FIGHTERS[i] && FIGHTERS[i].secret) return csOrient === 'land' ? { r: 1, c: 13 } : { r: 3, c: 6 };
    // the first 14 keep their places; newer fighters fill the bottom placeholder row(s) from the left
    if (csOrient === 'land') return i < 14 ? { r: 0, c: i } : { r: 1, c: i - 14 };
    if (i < 8) return { r: 0, c: i };
    if (i < 14) return { r: 1, c: i - 7 };
    return i < 22 ? { r: 2, c: i - 14 } : { r: 3, c: i - 21 };
  }

  function csFit() {
    const w = selectScreen.clientWidth, h = selectScreen.clientHeight;
    if (!w || !h) return;
    const orient = w >= h ? 'land' : 'port';
    const ar = orient === 'land' ? 16 / 9 : 9 / 16;
    const sw = Math.min(w, h * ar), sh = sw / ar;
    selectScreen.style.setProperty('--cs-w', `${sw}px`);
    selectScreen.style.setProperty('--cs-h', `${sh}px`);
    if (orient !== csOrient || !selectScreen.classList.contains('cs-' + orient)) {
      csOrient = orient;
      selectScreen.classList.toggle('cs-land', orient === 'land');
      selectScreen.classList.toggle('cs-port', orient === 'port');
      csPlaceSlots();
    }
  }

  function csPlaceSlots() {
    const L = CS_LAYOUT[csOrient];
    const used = new Set();
    csSlots.forEach((s) => {
      if (s.idx < 0) { s.el.style.display = 'none'; return; }
      const { r, c } = csPos(s.idx);
      used.add(r + ':' + c);
      s.el.style.display = '';
      s.el.style.left = L.cols[c] + '%';
      s.el.style.top = L.rows[r] + '%';
    });
    // every spare slot in the frame is a sealed 'coming soon' placeholder for future fighters
    rosterGrid.querySelectorAll('.cs-slot.sealed').forEach((el) => el.remove());
    let sealedN = 0;
    L.rows.forEach((top, r) => {
      L.cols.forEach((left, c) => {
        if (csOrient === 'port' && r === 3 && (c === 0 || c === 7)) return;   // the art has no slot there
        if (used.has(r + ':' + c)) return;
        const el = document.createElement('div');
        el.className = 'cs-slot sealed';
        el.title = 'Coming soon';
        el.innerHTML = '<span class="cs-q">?</span>';
        el.style.setProperty('--d', `${(sealedN++ * 0.23) % 4.6}s`);
        el.style.left = left + '%';
        el.style.top = top + '%';
        rosterGrid.appendChild(el);
      });
    });
  }

  function redrawOnLoad(key, fn) {
    const entry = SPRITE_CACHE[key];
    if (entry && !entry.loaded && !entry.error) entry.img.addEventListener('load', fn, { once: true });
  }

  function buildRoster() {
    rosterGrid.innerHTML = '';
    csSlots = [];
    FIGHTERS.forEach((f, idx) => {
      [false].forEach((beast) => {
        const el = document.createElement('div');
        el.className = (beast ? 'cs-slot beast' : 'cs-slot fighter-card') + (isFighterLocked(f) ? ' locked' : '');
        el.dataset.index = idx;
        const c = document.createElement('canvas');
        c.width = 120;
        c.height = 142;
        drawPortrait(c, f, beast);
        if (beast || !f.portraitSrc) redrawOnLoad(`${f.id}_${beast ? 'beast' : 'human'}`, () => drawPortrait(c, f, beast));
        el.appendChild(c);
        el.insertAdjacentHTML('beforeend', '<span class="cs-tag t1">1P</span><span class="cs-tag t2">2P</span>');
        el.title = beast ? `${f.name} - ${f.beastName}` : f.name;
        el.addEventListener('click', (e) => csSlotPress(idx, e));
        el.addEventListener('dblclick', () => { if (!csHold && selectedIndex === idx) startMatchFromSelect(); });
        rosterGrid.appendChild(el);
        csSlots.push({ el, idx, beast });
      });
    });
    csPlaceSlots();
    updateSelectUI();
  }

  // tap / click a slot: highlight it; a second touch on the highlighted fighter locks it in
  // (mouse: double-click or SELECT)
  function csSlotPress(idx, e) {
    if (gameMode !== 'SELECT' || csHold) return;
    if (onlineRole && onlineLocalPick) return;
    const touchy = e && (e.pointerType === 'touch' || e.pointerType === 'pen' || (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents));
    if (selectedIndex === idx) {
      if (touchy) startMatchFromSelect();
      return;
    }
    selectedIndex = idx;
    SoundFX.playMenuSelect();
    updateSelectUI();
  }

  // the big ring: the fighter's full-body beast form, fitted and floor-aligned inside the circle. When the
  // beast sheet is loaded it's drawn live by the fight renderer (a stand-in idle fighter), so it breathes /
  // sways like in a match - the Bee buzzes and the Falcon flaps in their hover; else a still fallback
  function csRingBg(ctx, W, H, f) {
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H * 0.45, W * 0.05, W / 2, H * 0.5, W * 0.62);
    g.addColorStop(0, (f.palette && f.palette.accent ? f.palette.accent : '#c9a14a') + '66');
    g.addColorStop(0.55, '#1a1a22');
    g.addColorStop(1, '#07080b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // floor glow
    const fl = ctx.createRadialGradient(W / 2, H * 0.86, 4, W / 2, H * 0.86, W * 0.32);
    fl.addColorStop(0, 'rgba(255, 210, 120, 0.28)');
    fl.addColorStop(1, 'rgba(255, 210, 120, 0)');
    ctx.fillStyle = fl;
    ctx.fillRect(0, H * 0.7, W, H * 0.3);
  }
  function csDrawRingLive(R, now) {
    const ctx = R.cv.getContext('2d');
    const W = R.cv.width, H = R.cv.height, a = R.anim;
    csRingBg(ctx, W, H, a.data);
    ctx.save();
    ctx.translate(W / 2, H * 0.9);
    ctx.scale(R.animK, R.animK);
    ctx.translate(0, -STAGE.groundY);
    try { drawFighter(ctx, a, now / 12.5); } catch (e) { R.anim = null; }   // (80 Hz sim ticks)
    ctx.restore();
  }
  let csAnimOn = false, csAnimLast = 0;
  function csAnimLoop(now) {
    if (gameMode !== 'SELECT') { csAnimOn = false; return; }
    requestAnimationFrame(csAnimLoop);
    if (now - csAnimLast < 33) return;   // ~30 fps is plenty for an idle loop (cheap on phones)
    csAnimLast = now;
    for (const side of [1, 2]) { const R = csRing[side]; if (R.anim && R.shown === R.anim.data) csDrawRingLive(R, now); }
  }
  function csDrawRing(side, f) {
    const R = csRing[side];
    if (R.shown === f) return;
    R.shown = f;
    R.anim = null;
    const ctx = R.cv.getContext('2d');
    const W = R.cv.width, H = R.cv.height;
    ctx.clearRect(0, 0, W, H);
    R.ring.classList.toggle('empty', !f);
    R.ring.classList.remove('f-locked');
    if (!f) { R.name.textContent = ''; R.beast.textContent = ''; return; }
    csRingBg(ctx, W, H, f);
    // (a fighter without a beast form shows his own idle)
    const img = f.noBeast ? getFighterSprite(f.id, false, '') : getFighterSprite(f.id, true, '') || getFighterSprite(f.id, true, '_walk');
    if (img && (f.beastSheet || f.noBeast)) {
      // live idle: fit the drawn body (plus the hover and the wingspan of the fliers) in the circle
      const a = createFighterState(f, 0, side === 2 ? -1 : 1, false);
      a.isBeast = !f.noBeast; a.state = 'idle'; a.stateFrame = 0; a.animOffset = side;
      const hgt = 260 * (f.stats.scale || 1) * (f.noBeast ? 1 : f.beastScale || 1.06);
      const flier = !!(f.drillTalon || f.hoverBeast);
      const aspect = (img.naturalWidth || 1) / (img.naturalHeight || 1);
      R.animK = Math.min((H * 0.74) / (hgt + (flier ? 55 : 0)), (W * 0.84) / (hgt * aspect));
      R.anim = a;
      csDrawRingLive(R, performance.now());
      if (!csAnimOn) { csAnimOn = true; requestAnimationFrame(csAnimLoop); }
    } else if (img) {
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const sc = Math.min((W * 0.8) / iw, (H * 0.78) / ih);
      const dw = iw * sc, dh = ih * sc;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 18;
      ctx.drawImage(img, (W - dw) / 2, H * 0.9 - dh, dw, dh);
      ctx.restore();
    } else {
      drawPortrait(R.cv, f, !f.noBeast);
      redrawOnLoad(`${f.id}_${f.noBeast ? 'human' : 'beast'}`, () => { if (R.shown === f) { R.shown = null; csDrawRing(side, f); } });
    }
    R.cv.classList.remove('cs-swap');
    void R.cv.offsetWidth;
    R.cv.classList.add('cs-swap');
    R.name.textContent = f.name;
    const lockShown = isFighterLocked(f) && !(side === 2 && csCpuIdx >= 0);   // (as the CPU opponent he is shown plainly)
    R.beast.textContent = lockShown ? 'LOCKED \u2022 BEAT HIM ON BRUTAL' : f.noBeast ? (f.gaugeName || '') : f.beastName;
    R.ring.classList.toggle('f-locked', lockShown);
  }

  function csSetLock(side, on) {
    const R = csRing[side];
    R.lock.classList.toggle('hidden', !on);
    R.ring.classList.toggle('locked', !!on);
  }

  function updateSelectHeader() {
    const twoPick = versusMode || practiceMode;
    const shortTxt = onlineRole ? 'ONLINE' : practiceMode ? (versusSelectPhase === 1 ? 'PRACTICE \u2022 1P' : 'PRACTICE \u2022 CPU')
      : versusMode ? (versusSelectPhase === 1 ? 'VERSUS \u2022 1P' : 'VERSUS \u2022 2P') : 'ARCADE';
    const fullTxt = onlineRole
      ? 'ONLINE \u2022 SELECT YOUR FIGHTER'
      : practiceMode
      ? (versusSelectPhase === 1 ? 'PRACTICE \u2022 SELECT YOUR FIGHTER' : 'PRACTICE \u2022 SELECT CPU OPPONENT')
      : versusMode
      ? (versusSelectPhase === 1 ? 'VERSUS \u2022 PLAYER 1 SELECT' : 'VERSUS \u2022 PLAYER 2 SELECT')
      : continuePending ? 'ARCADE \u2022 CONTINUE \u2022 SELECT YOUR FIGHTER' : 'ARCADE \u2022 SELECT YOUR FIGHTER';
    csModeText.innerHTML = `<span class="cs-full">${fullTxt}</span><span class="cs-short">${shortTxt}</span>`;
    selectScreen.classList.toggle('versus', versusMode);
    selectScreen.classList.toggle('versus-p2', twoPick && versusSelectPhase === 2);
    csBadgeP2.textContent = versusMode || onlineRole ? '2P' : 'CPU';
    csBadgeP2.classList.toggle('is-2p', !!(versusMode || onlineRole));
    const dev = document.getElementById('select-versus-devices');
    if (dev) dev.textContent = versusMode ? versusDeviceLabel() : '';
    updateSelectUI();
  }

  function updateSelectUI() {
    const twoPick = versusMode || practiceMode;
    const p2Phase = twoPick && versusSelectPhase === 2;
    const p1Pick = p2Phase && versusP1Data ? FIGHTERS.indexOf(versusP1Data) : -1;
    csSlots.forEach((s) => {
      s.el.classList.toggle('cur', !p2Phase && s.idx === selectedIndex);
      s.el.classList.toggle('taken', s.idx === p1Pick);
      s.el.classList.toggle('p2cur', p2Phase && s.idx === selectedIndex);
      s.el.classList.toggle('cpucur', csCpuIdx >= 0 && s.idx === csCpuIdx);
      s.el.classList.toggle('cpu-landed', csCpuLanded && s.idx === csCpuIdx);
    });
    const f = FIGHTERS[selectedIndex];
    const locked = isFighterLocked(f);
    selName.textContent = f.name;
    selBeast.textContent = locked ? 'LOCKED' : beastTag(f);
    selDesc.textContent = locked ? 'LOCKED: the secret final boss. Clear Arcade on HARD or BRUTAL to face him, then beat him on BRUTAL to unlock him.' : f.desc;
    selectScreen.classList.toggle('cs-cur-locked', locked);
    // rings: left = 1P (cursor, or the locked pick), right = 2P / CPU
    if (p2Phase) {
      csDrawRing(1, versusP1Data);
      csDrawRing(2, f);
    } else {
      csDrawRing(1, f);
      const remote = onlineRole && onlineRemotePick ? getFighterById(onlineRemotePick) : null;
      csDrawRing(2, csCpuIdx >= 0 ? FIGHTERS[csCpuIdx] : remote);
    }
    csWait.classList.toggle('hidden', !!csRing[2].shown);
  }

  // ---- 30 s countdown (offline modes; online shows its own 20 s pick clock here) ----
  function csShowTime(sec) {
    csTimerNum.textContent = String(Math.max(0, sec)).padStart(2, '0');
    csTimerEl.classList.toggle('low', sec <= 5 && sec > 0 && !csHold);
    csTimerEl.classList.toggle('done', csHold);
  }
  function csStopTimer() {
    if (csTimerId) { clearInterval(csTimerId); csTimerId = null; }
  }
  function csStartTimer() {
    csStopTimer();
    csTimerLeft = 30;
    csShowTime(csTimerLeft);
    if (onlineRole) return;
    csTimerId = setInterval(() => {
      if (gameMode !== 'SELECT' || csHold) { csStopTimer(); return; }
      if (isPaused) return;
      csTimerLeft--;
      csShowTime(csTimerLeft);
      if (csTimerLeft <= 0) {
        csStopTimer();
        startMatchFromSelect(true);   // time up: the highlighted fighter is locked in
      }
    }, 1000);
  }

  function csResetPicks() {
    if (csHoldTimer) { clearTimeout(csHoldTimer); csHoldTimer = null; }
    if (csRouletteId) { clearInterval(csRouletteId); csRouletteId = null; }
    csHold = false;
    csCpuIdx = -1;
    csCpuLanded = false;
    selectScreen.classList.remove('cs-hold');
    csSetLock(1, (versusMode || practiceMode) && versusSelectPhase === 2 && !!versusP1Data);
    csSetLock(2, false);
    csRing[1].shown = undefined;
    csRing[2].shown = undefined;
  }

  // both fighters chosen: stop the clock, lock inputs, hold the board 3 s, then move on
  function csHoldThen(next) {
    csHold = true;
    csStopTimer();
    csShowTime(csTimerLeft);
    selectScreen.classList.add('cs-hold');
    csHoldTimer = setTimeout(() => {
      csHoldTimer = null;
      if (gameMode !== 'SELECT') return;
      next();
    }, 3000);
  }

  // arcade: the CPU opponent (the ladder's first fight) is drawn the moment 1P locks in - a quick
  // roulette over the roster that snaps onto the pick and reveals its beast in the right ring
  function csCpuRoulette(target, done) {
    const n = FIGHTERS.length;
    let steps = 0;
    const total = 12;
    csCpuIdx = Math.floor(Math.random() * n);
    csCpuLanded = false;
    updateSelectUI();
    csRouletteId = setInterval(() => {
      steps++;
      if (steps >= total) {
        clearInterval(csRouletteId);
        csRouletteId = null;
        csCpuIdx = target;
        csCpuLanded = true;
        updateSelectUI();
        csSetLock(2, true);
        SoundFX.playMenuConfirm();
        done();
        return;
      }
      let k = Math.floor(Math.random() * n);
      if (k === csCpuIdx) k = (k + 1) % n;
      csCpuIdx = k;
      SoundFX.playMenuSelect();
      updateSelectUI();
    }, 60);
  }

  function csMove(code) {
    const n = FIGHTERS.length;
    let next = selectedIndex;
    if (code === 'ArrowRight') next = (selectedIndex + 1) % n;
    else if (code === 'ArrowLeft') next = (selectedIndex - 1 + n) % n;
    else if (code === 'ArrowDown' || code === 'ArrowUp') {
      // up / down hops to the face in the next row nearest this column (wrapping top <-> bottom)
      const { r, c } = csPos(selectedIndex);
      const rows = [...new Set(FIGHTERS.map((_, i) => csPos(i).r))].sort((a, b) => a - b);
      if (rows.length > 1) {
        const k = rows.indexOf(r), tr = rows[(k + (code === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length];
        let best = selectedIndex, bd = 1e9;
        FIGHTERS.forEach((_, i) => { const q = csPos(i); if (q.r === tr && Math.abs(q.c - c) < bd) { bd = Math.abs(q.c - c); best = i; } });
        next = best;
      }
    }
    if (next !== selectedIndex) {
      selectedIndex = next;
      SoundFX.playMenuSelect();
      updateSelectUI();
    }
  }

  function handleSelectKey(code) {
    if (csHold) return;
    if (onlineRole && onlineLocalPick) return;
    if (code === 'Enter' || code === 'Space') {
      startMatchFromSelect();
      return;
    }
    if (code === 'Escape') {
      if ((versusMode || practiceMode) && versusSelectPhase === 2) {
        versusSelectPhase = 1;
        versusP1Data = null;
        SoundFX.playMenuSelect();
        csResetPicks();
        csStartTimer();
        updateSelectHeader();
      } else {
        goToMenu();
      }
      return;
    }
    csMove(code);
  }

  if (window.ResizeObserver) new ResizeObserver(() => csFit()).observe(selectScreen);
  window.addEventListener('resize', csFit);
  document.getElementById('cs-prev').addEventListener('click', () => { if (gameMode === 'SELECT' && !csHold && !(onlineRole && onlineLocalPick)) csMove('ArrowLeft'); });
  document.getElementById('cs-next').addEventListener('click', () => { if (gameMode === 'SELECT' && !csHold && !(onlineRole && onlineLocalPick)) csMove('ArrowRight'); });

  function showOnlyScreen(screen) {
    [
      titleScreen,
      menuScreen,
      onlineScreen,
      optionsScreen,
      leaderboardScreen,
      storyScreen,
      document.getElementById('arcade-intro-screen'),
      selectScreen,
      vsScreen,
      stageSelectScreen,
      victoryScreen,
      creditsCutscene,
      pauseScreen,
      galleryScreen,
      devScreen,
      document.getElementById('continue-screen')
    ].forEach((el) => el && el.classList.add('hidden'));
    if (screen) screen.classList.remove('hidden');
    if (creditsEndingVideo) {
      if (screen === creditsCutscene) {
        creditsEndingVideo.currentTime = 0;
        creditsEndingVideo.play().catch(() => {
          creditsEndingVideo.muted = true;
          creditsEndingVideo.play().catch(() => {});
        });
      } else {
        creditsEndingVideo.pause();
      }
    }
    if (prologueVideo) {
      if (screen === storyScreen) {
        prologueVideo.currentTime = 0;
        prologueVideo.play().catch(() => {});
        const crawl = document.getElementById('story-crawl-content');
        if (crawl) {
          crawl.style.animation = 'none';
          void crawl.offsetWidth;
          crawl.style.animation = '';
        }
      } else {
        prologueVideo.pause();
      }
    }
    updatePauseButtonVisibility();
  }

  function updatePauseButtonVisibility() {
    const canPause =
      (gameMode === 'FIGHT' || gameMode === 'ROUND_INTRO' || gameMode === 'ROUND_END');
    if (btnPause) btnPause.classList.toggle('hidden', !canPause);
  }

  function applyPauseState(paused, fromRemote = false) {
    if (gameMode !== 'FIGHT' && gameMode !== 'ROUND_INTRO' && gameMode !== 'ROUND_END') return;
    isPaused = !!paused;
    if (!isPaused) {
      optionsReturnToPause = false;
      optionsScreen.classList.add('hidden');
      hudEl.classList.remove('hidden');
    }
    if (btnPauseRestart) btnPauseRestart.classList.toggle('hidden', !!onlineRole);
    const pk = document.getElementById('pause-kicker');
    if (pk) pk.textContent = onlineRole ? 'ONLINE MATCH PAUSED' : practiceMode ? 'PRACTICE PAUSED' : versusMode ? 'VERSUS PAUSED' : 'ARCADE PAUSED';
    const ps = document.getElementById('pause-sub');
    if (ps && p1 && p2) ps.textContent = `${p1.data.name.toUpperCase()}  VS  ${p2.data.name.toUpperCase()}`;
    if (isPaused) closeMovesView(true);
    pauseScreen.classList.toggle('hidden', !isPaused);
    if (isPaused) padFocus(btnPauseResume);
    SoundFX.playMenuSelect();
    if (!fromRemote && onlineRole && typeof OnlineManager !== 'undefined') {
      OnlineManager.sendBroadcast('pause_toggle', { paused: isPaused, by: onlineRole });
    }
  }

  function togglePause() {
    applyPauseState(!isPaused, false);
  }

  function goToMenu() {
    continuePending = null;
    if (contTimer) { clearInterval(contTimer); contTimer = null; }
    SoundFX.stopBossBGM();
    SoundFX.stopBattleBGM();
    SoundFX.startBGM();
    SoundFX.playMenuConfirm();
    cleanupOnlineSession();
    isPaused = false;
    optionsReturnToPause = false;
    standaloneCredits = false;
    versusMode = false;
    practiceMode = false;
    gameMode = 'MENU';
    hudEl.classList.add('hidden');
    showOnlyScreen(menuScreen);
    menuFocusFirst();
  }

  // ---- Main menu dressing (layout and look live in index.html / style.css) ----
  // The cursor starts on the first mode; the mouse moves it on hover (so keyboard, pad and mouse share
  // one highlight); a quick second tap / click within 450 ms is swallowed so a mode never fires twice.
  function menuFocusFirst() {
    const first = [...menuScreen.querySelectorAll('.mm-btn')].find((el) => el.offsetParent !== null);
    if (first) padFocus(first);
  }
  menuScreen.querySelectorAll('.mm-btn').forEach((el) => {
    // pointermove (not just enter): after the pad / keys moved the cursor away, nudging the mouse
    // on the plate it rests on takes the cursor back
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || padFocusEl === el) return;
      padFocus(el);
      SoundFX.playMenuSelect();
    });
  });
  let menuLastPress = 0;
  menuScreen.addEventListener('click', (e) => {
    if (!e.target.closest('.mm-btn')) return;
    const now = performance.now();
    if (now - menuLastPress < 450) { e.stopPropagation(); e.preventDefault(); return; }
    menuLastPress = now;
  }, true);
  (function spawnMenuEmbers() {
    document.querySelectorAll('.mm-embers').forEach((box) => {
    const n = IS_MOBILE_DEVICE ? 14 : 24;
    for (let i = 0; i < n; i++) {
      const e = document.createElement('span');
      e.className = 'mm-ember';
      const sz = 2 + Math.random() * 4;
      e.style.cssText = `--x:${(Math.random() * 100).toFixed(1)}%;--s:${sz.toFixed(1)}px;--d:${(6 + Math.random() * 8).toFixed(1)}s;--w:${(-Math.random() * 12).toFixed(1)}s;--dx:${((Math.random() - 0.3) * 120).toFixed(0)}px;--o:${(0.35 + Math.random() * 0.5).toFixed(2)}`;
      box.appendChild(e);
    }
    });
  })();

  function continueFromStory() {
    goToSelect();
  }

  let optionsReturnToPause = false;
  function openOptions(fromPause = false) {
    SoundFX.playMenuConfirm();
    optionsReturnToPause = !!fromPause;
    if (optDifficulty) optDifficulty.value = gameOptions.difficulty;
    if (optTime) optTime.value = String(gameOptions.matchTime);
    if (optGore) optGore.value = gameOptions.bloodGore ? 'on' : 'off';
    if (optVibe) optVibe.value = gameOptions.vibration ? 'on' : 'off';
    if (optHdr) optHdr.value = gameOptions.hdr ? 'on' : 'off';
    syncOptionButtons();
    if (optionsReturnToPause) {
      pauseScreen.classList.add('hidden');
      optionsScreen.classList.remove('hidden');
    } else {
      gameMode = 'OPTIONS';
      hudEl.classList.add('hidden');
      showOnlyScreen(optionsScreen);
    }
  }

  function saveAndCloseOptions() {
    if (optDifficulty) gameOptions.difficulty = optDifficulty.value;
    if (optTime) gameOptions.matchTime = Number(optTime.value) || 99;
    if (optGore) gameOptions.bloodGore = optGore.value === 'on';
    if (optVibe) gameOptions.vibration = optVibe.value === 'on';
    if (optHdr && HDR_OK) gameOptions.hdr = optHdr.value === 'on';
    if (window.Stage3D && window.Stage3D.setHDR) window.Stage3D.setHDR(gameOptions.hdr);
    localStorage.setItem('br_options', JSON.stringify(gameOptions));
    if (optionsReturnToPause) {
      optionsReturnToPause = false;
      optionsScreen.classList.add('hidden');
      pauseScreen.classList.remove('hidden');
      hudEl.classList.remove('hidden');
      SoundFX.playMenuSelect();
    } else {
      goToMenu();
    }
  }

  // Credits roll once; when it ends, the "Thanks for playing" card fades in and stays
  const creditsRollEl = document.getElementById('credits-roll');
  const creditsThanksEl = document.getElementById('credits-thanks');
  const creditsActions = creditsCutscene.querySelector('.credits-actions');
  function restartCreditsRoll() {
    preloadEndCard();
    if (creditsThanksEl) creditsThanksEl.classList.add('hidden');
    if (!creditsRollEl) return;
    creditsRollEl.style.visibility = '';
    creditsRollEl.style.animation = 'none';
    void creditsRollEl.offsetWidth;
    creditsRollEl.style.animation = '';
  }
  if (creditsRollEl) {
    creditsRollEl.addEventListener('animationend', () => {
      creditsRollEl.style.visibility = 'hidden';
      if (creditsCutscene.classList.contains('hidden')) return;
      // (an Arcade clear already took the name for the Hall of Champions before the roll)
      showEndCard();
    });
  }

  // End card: once the credits have rolled, the "Thank you for playing" card fills the screen for 5 s,
  // fades slowly out (the ending music with it), then the game starts over from the launch intro
  // ("VICKEY ENTERTAINMENT presents")
  const endCard = document.getElementById('end-card');
  const endCardImg = document.getElementById('end-card-img');
  const endCardFallback = document.getElementById('end-card-fallback');
  const END_CARD_SRC = 'assets/thank_you_card.webp?v=1';
  let endCardRunning = false;
  function preloadEndCard() {
    if (endCardImg && !endCardImg.getAttribute('src')) endCardImg.setAttribute('src', END_CARD_SRC);
  }
  if (endCardImg) endCardImg.addEventListener('error', () => {
    endCardImg.style.display = 'none';
    if (endCardFallback) endCardFallback.classList.remove('hidden');
  });
  function showEndCard() {
    if (!endCard || endCardRunning) return;
    endCardRunning = true;
    preloadEndCard();
    gameMode = 'END_CARD';
    endCard.classList.remove('hidden', 'in', 'out');
    void endCard.offsetWidth;
    endCard.classList.add('in');
    setTimeout(() => {
      endCard.classList.add('out');
      // the ending music fades with the card
      const v = creditsEndingVideo;
      const v0 = v ? v.volume : 0;
      const t0 = performance.now();
      const fade = () => {
        const k = Math.min(1, (performance.now() - t0) / 2400);
        if (v) v.volume = Math.max(0, v0 * (1 - k));
        try { SoundFX.stopBGM(); } catch {}
        if (k < 1) requestAnimationFrame(fade);
      };
      fade();
      setTimeout(() => {
        // back to the very beginning: a fresh start replays the launch intro
        location.reload();
      }, 2700);
    }, 900 + 5000);
  }

  function openStandaloneCredits() {
    SoundFX.playMenuConfirm();
    standaloneCredits = true;
    gameMode = 'CREDITS';
    document.getElementById('credits-winner-title').textContent = 'CREDITS';
    creditsActions.classList.remove('hidden');
    restartCreditsRoll();
    hudEl.classList.add('hidden');
    showOnlyScreen(creditsCutscene);
  }

  async function openLeaderboard() {
    SoundFX.playMenuConfirm();
    gameMode = 'SCORES';
    hudEl.classList.add('hidden');
    showOnlyScreen(leaderboardScreen);
    padFocus(btnScoresBack);
    await loadLeaderboard();
  }

  async function loadLeaderboard() {
    leaderboardList.innerHTML = '<div class="empty-msg">Loading champions...</div>';
    const rows = await OnlineManager.fetchChampions(100);
    if (rows === null) {
      leaderboardList.innerHTML = '<div class="empty-msg">Couldn\'t reach the Hall right now. Check your connection and press REFRESH.</div>';
      return;
    }
    if (!rows.length) {
      leaderboardList.innerHTML = '<div class="empty-msg">No champions yet. Beat Arcade mode to carve your name here!</div>';
      return;
    }
    const fmtDate = (iso) => {
      const d = new Date(iso);
      if (isNaN(d)) return '';
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) +
        ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    };
    leaderboardList.innerHTML = rows
      .map((r, i) => {
        const f = getFighterById(r.fighter_id);
        const medal = i < 3 ? ` hall-top hall-top${i + 1}` : '';
        return `
        <div class="hall-row${medal}">
          <span class="hall-rank">${i + 1}</span>
          <span class="hall-who"><b>${escapeHtml(r.player_name)}</b><small>${escapeHtml(f ? f.name : r.fighter_id)}${r.location ? ` &bull; ${escapeHtml(r.location)}` : ''}</small></span>
          <span class="hall-diff"><i class="diff-${escapeHtml(r.difficulty)}">${escapeHtml(r.difficulty.toUpperCase())}</i>${r.continues ? `<small>${r.continues} CONT.</small>` : '<small class="hall-1cc">NO CONTINUE</small>'}</span>
          <span class="hall-time">${escapeHtml(r.clear_time || '--:--')}</span>
          <span class="hall-date">${escapeHtml(fmtDate(r.created_at))}</span>
          <span class="hall-pts">${Number(r.score).toLocaleString()}<small>PTS</small></span>
        </div>`;
      })
      .join('');
  }

  // After an Arcade clear (once the credits have rolled): the score tally, then the name for the record.
  // SAVE posts it to the Hall of Champions; SKIP leaves without a record. `after` runs either way.
  const champEntry = document.getElementById('champion-entry');
  const champName = document.getElementById('champ-name');
  const champStatus = document.getElementById('champ-status');
  const btnChampSave = document.getElementById('btn-champ-save');
  const btnChampSkip = document.getElementById('btn-champ-skip');
  let champAfter = null;
  let champSaving = false;
  function openChampionEntry(after) {
    const c = championPending;
    if (!c || !champEntry) { if (after) after(); return; }
    champAfter = after;
    champSaving = false;
    if (gameMode !== 'VICTORY_CUTSCENE') gameMode = 'CHAMPION_ENTRY';
    document.getElementById('champ-meta').innerHTML =
      `<span>${escapeHtml(c.fighterName)}</span><span class="diff-${c.difficulty}">${c.difficulty.toUpperCase()}</span><span>CLEAR ${escapeHtml(c.clearTime)}</span>`;
    document.getElementById('champ-tally').innerHTML =
      c.lines.map(([k, v]) => `<div class="champ-line"><span>${escapeHtml(k)}</span><b>${typeof v === 'number' ? v.toLocaleString() : escapeHtml(v)}</b></div>`).join('') +
      `<div class="champ-line champ-total"><span>TOTAL POINTS</span><b>${c.score.toLocaleString()}</b></div>`;
    champName.value = (localStorage.getItem('br_player_name') || '').slice(0, 16);
    champStatus.textContent = '';
    btnChampSave.disabled = false;
    btnChampSkip.disabled = false;
    champEntry.classList.remove('hidden');
    // a keyboard can type at once; on touch screens the on-screen keyboard waits for a tap on the box
    if (!document.body.classList.contains('touch-device') && !('ontouchstart' in window)) {
      setTimeout(() => { try { champName.focus({ preventScroll: true }); } catch {} }, 60);
    }
  }
  function closeChampionEntry() {
    championPending = null;
    champEntry.classList.add('hidden');
    try { champName.blur(); } catch {}
    const a = champAfter;
    champAfter = null;
    if (a) a();
  }
  async function saveChampion() {
    if (champSaving || !championPending) return;
    const nm = champName.value.replace(/[<>]/g, '').trim().slice(0, 16);
    if (!nm) {
      champStatus.textContent = 'Type a name first (or SKIP).';
      champName.focus();
      return;
    }
    champSaving = true;
    btnChampSave.disabled = true;
    btnChampSkip.disabled = true;
    champStatus.textContent = 'Saving your record...';
    SoundFX.playMenuConfirm();
    localStorage.setItem('br_player_name', nm);
    playerName = nm;
    const c = championPending;
    let ok = false;
    try {
      ok = await OnlineManager.submitChampion({ playerName: nm, fighterId: c.fighterId, difficulty: c.difficulty, continues: c.continues, score: c.score, clearTime: c.clearTime });
    } catch { ok = false; }
    if (!ok) {
      champSaving = false;
      btnChampSave.disabled = false;
      btnChampSkip.disabled = false;
      champStatus.textContent = 'Couldn\'t save (no connection?). Try again, or SKIP.';
      return;
    }
    champStatus.textContent = 'Saved! Your name is in the Hall of Champions.';
    setTimeout(closeChampionEntry, 1400);
  }
  if (btnChampSave) btnChampSave.addEventListener('click', saveChampion);
  if (btnChampSkip) btnChampSkip.addEventListener('click', () => {
    if (champSaving) return;
    SoundFX.playMenuSelect();
    closeChampionEntry();
  });
  if (champName) champName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); saveChampion(); }
  });

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // Final Boss reveal: a full-screen video between Stage 9 and Stage 10, before the arena loads and
  // the VS cards show. Ends on its own (or SKIP / Enter / Esc / pad A or B after a short guard)
  const bossVideoScreen = document.getElementById('boss-video-screen');
  const bossVideo = document.getElementById('boss-video');
  const bossVideoHint = document.getElementById('boss-video-hint');
  const btnSkipBossVideo = document.getElementById('btn-skip-boss-video');
  const BOSS_VIDEO_SRC = 'assets/final_boss.mp4?v=1';
  let bossVideoDone = null;
  let bossVideoCanSkip = false;

  function setBossVideoHint(kind) {
    if (!bossVideoHint) return;
    if (!kind) { bossVideoHint.classList.add('hidden'); return; }
    bossVideoHint.textContent = kind === 'sound' ? 'TAP FOR SOUND' : 'TAP TO PLAY';
    bossVideoHint.classList.remove('hidden');
  }

  function playBossVideo(onDone) {
    if (!bossVideoScreen || !bossVideo) { onDone(); return; }
    gameMode = 'BOSS_VIDEO';
    bossVideoDone = onDone;
    bossVideoCanSkip = false;
    // the Final Boss reveal always plays to the end (Dev Mode can skip it, after a short guard)
    const skippable = devLive();
    if (btnSkipBossVideo) btnSkipBossVideo.classList.toggle('hidden', !skippable);
    if (skippable) setTimeout(() => { bossVideoCanSkip = true; }, 1000);
    hudEl.classList.add('hidden');
    SoundFX.stopBGM();   // silence the music under the video (the boss theme starts with the fight)
    bossVideoScreen.classList.remove('hidden');
    if (bossVideo.getAttribute('src') !== BOSS_VIDEO_SRC) bossVideo.setAttribute('src', BOSS_VIDEO_SRC);
    try { bossVideo.currentTime = 0; } catch {}
    bossVideo.muted = false;
    setBossVideoHint(null);
    const pr = bossVideo.play();
    if (pr && pr.catch) pr.catch(() => {
      // sound refused (no recent gesture on some phones): play muted and offer a tap for sound
      bossVideo.muted = true;
      bossVideo.play().then(() => setBossVideoHint('sound')).catch(() => setBossVideoHint('play'));
    });
  }

  function finishBossVideo() {
    if (!bossVideoDone) return;
    const done = bossVideoDone;
    bossVideoDone = null;
    bossVideo.pause();
    setBossVideoHint(null);
    bossVideoScreen.classList.add('hidden');
    done();
  }

  if (bossVideo) {
    bossVideo.addEventListener('ended', finishBossVideo);
    bossVideo.addEventListener('error', finishBossVideo);
  }
  if (btnSkipBossVideo) btnSkipBossVideo.addEventListener('click', (e) => { e.stopPropagation(); if (bossVideoCanSkip) finishBossVideo(); });
  if (bossVideoScreen) {
    // taps on the video only wake sound / playback; the SKIP button skips
    bossVideoScreen.addEventListener('pointerdown', (e) => {
      if (btnSkipBossVideo && btnSkipBossVideo.contains(e.target)) return;
      if (bossVideo.muted || bossVideo.paused) {
        bossVideo.muted = false;
        const pr = bossVideo.play();
        if (pr && pr.catch) pr.catch(() => { bossVideo.muted = true; bossVideo.play().catch(() => {}); });
        setBossVideoHint(null);
      }
    });
  }

  // (not under the Final Boss video: its own audio plays alone)
  document.addEventListener('pointerdown', () => { if (gameMode !== 'BOSS_VIDEO') SoundFX.resumeCurrentBGM(); }, { passive: true });
  document.addEventListener('keydown', () => { if (gameMode !== 'BOSS_VIDEO') SoundFX.resumeCurrentBGM(); });

  function goToStory() {
    SoundFX.startBGM();
    SoundFX.playMenuConfirm();
    gameMode = 'STORY';
    hudEl.classList.add('hidden');
    showOnlyScreen(storyScreen);
  }

  function stopOnlineTimers() {
    if (onlineRoomsRefreshId) { clearInterval(onlineRoomsRefreshId); onlineRoomsRefreshId = null; }
    if (onlineSelectTimerId) { clearInterval(onlineSelectTimerId); onlineSelectTimerId = null; }
  }

  function cleanupOnlineSession(skipLeaveBroadcast = false) {
    stopOnlineTimers();
    if (typeof OnlineManager !== 'undefined') {
      const hadRole = !!onlineRole;
      if (!skipLeaveBroadcast && hadRole) OnlineManager.sendBroadcast('leave', {});
      OnlineManager.closeHostedRoom();
      OnlineManager.disconnectChannel(!skipLeaveBroadcast && hadRole ? 180 : 0);
    }
    onlineRole = null;
    onlineRoomCode = null;
    onlineLocalPick = null;
    onlineRemotePick = null;
    onlineRematchSelf = false;
    onlineRematchPeer = false;
    if (onlineSelectStatus) onlineSelectStatus.classList.add('hidden');
    if (victoryActionsOnline) victoryActionsOnline.classList.add('hidden');
    if (victoryActionsDefault) victoryActionsDefault.classList.remove('hidden');
  }

  function setOnlineStatus(msg, isErr = false) {
    if (!onlineStatusEl) return;
    onlineStatusEl.textContent = msg;
    onlineStatusEl.style.color = isErr ? '#ff4d6d' : 'var(--accent-gold)';
  }

  async function refreshOpenRooms() {
    if (!openRoomsList || typeof OnlineManager === 'undefined') return;
    const rooms = await OnlineManager.listWaitingRooms();
    if (onlineRole === 'host' && onlineRoomCode && !rooms.some((r) => r.code === onlineRoomCode)) {
      rooms.unshift({ code: onlineRoomCode, host_name: onlineHostName || 'Host', status: 'waiting' });
    }
    if (!rooms.length) {
      openRoomsList.innerHTML = '<div class="empty-msg">No open rooms. Click HOST GAME to create one!</div>';
      return;
    }
    openRoomsList.innerHTML = '';
    rooms.forEach((r) => {
      const row = document.createElement('div');
      row.className = 'room-row';
      row.innerHTML = `<div><strong>${escapeHtml(r.code)}</strong> &bull; ${escapeHtml(r.host_name || 'Host')}</div>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'arcade-btn primary';
      btn.style.cssText = 'padding:5px 14px; font-size:11px; flex-shrink:0;';
      btn.textContent = 'JOIN';
      btn.addEventListener('click', () => joinOnlineRoom(r.code));
      row.appendChild(btn);
      openRoomsList.appendChild(row);
    });
  }

  function openOnlineLobby() {
    cleanupOnlineSession();
    versusMode = false;
    practiceMode = false;
    SoundFX.playMenuConfirm();
    gameMode = 'ONLINE_LOBBY';
    hudEl.classList.add('hidden');
    showOnlyScreen(onlineScreen);
    setOnlineStatus('Enter your name to host or join a match.');
    refreshOpenRooms();
    onlineRoomsRefreshId = setInterval(refreshOpenRooms, 2000);
  }

  function connectOnlineMatchChannel(code) {
    OnlineManager.connectChannel(code, {
      onGuestJoin: (payload) => {
        if (onlineRole !== 'host') return;
        onlineGuestName = (payload && payload.guestName) ? payload.guestName : 'GUEST';
        setOnlineStatus(`Opponent ${onlineGuestName} joined! Starting fighter select...`);
        startOnlineFighterSelect();
      },
      onFighterPick: (payload) => {
        if (!payload || payload.role === onlineRole) return;
        onlineRemotePick = payload.fighterId;
        updateOnlineSelectBanner();
        maybeAdvanceOnlineAfterSelect();
      },
      onStageHover: (payload) => {
        if (onlineRole !== 'guest' || !payload || typeof payload.stageIdx !== 'number') return;
        if (gameMode === 'STAGE_SELECT') highlightStage(payload.stageIdx, { silent: true });
      },
      onStagePick: (payload) => {
        if (!payload) return;
        onlineMatchSeed = payload.seed || 0x12345678;
        const hostF = FIGHTERS.find((f) => f.id === payload.hostFighterId) || FIGHTERS[0];
        const guestF = FIGHTERS.find((f) => f.id === payload.guestFighterId) || FIGHTERS[1];
        startOnlineMatch(hostF, guestF, payload.stageIdx, payload.weather || null);
      },
      onRemoteInput: (payload) => receiveRemoteRollbackInput(payload),
      onPauseToggle: (payload) => {
        if (payload && typeof payload.paused === 'boolean') applyPauseState(payload.paused, true);
      },
      onRematchRequest: () => {
        onlineRematchPeer = true;
        if (onlineRematchStatus) onlineRematchStatus.textContent = 'Opponent wants a REMATCH!';
        if (onlineRematchSelf) {
          OnlineManager.sendBroadcast('rematch_accept', {});
          launchOnlineRematch();
        }
      },
      onRematchAccept: () => {
        onlineRematchPeer = true;
        launchOnlineRematch();
      },
      onRematchDecline: () => {
        if (onlineRematchStatus) onlineRematchStatus.textContent = 'Opponent declined rematch.';
      },
      onPeerLeave: () => {
        if (onlineRole) {
          cleanupOnlineSession(true);
          isPaused = false;
          goToMenu();
        }
      }
    });
  }

  async function hostOnlineRoom() {
    const nm = onlineNameInput ? onlineNameInput.value.trim() : '';
    if (!nm) { setOnlineStatus('Please enter your name first!', true); if (onlineNameInput) onlineNameInput.focus(); return; }
    playerName = nm;
    onlineHostName = nm;
    onlineRole = 'host';
    setOnlineStatus('Creating room...');
    try {
      const code = await OnlineManager.hostRoom(nm, null);
      onlineRoomCode = code;
      connectOnlineMatchChannel(code);
      setOnlineStatus(`Room ${code} created! Waiting for opponent...`);
      refreshOpenRooms();
    } catch (e) {
      onlineRole = null;
      setOnlineStatus(`Host failed: ${e.message || 'error'}`, true);
    }
  }

  async function joinOnlineRoom(rawCode) {
    const nm = onlineNameInput ? onlineNameInput.value.trim() : '';
    if (!nm) { setOnlineStatus('Please enter your name first!', true); if (onlineNameInput) onlineNameInput.focus(); return; }
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) { setOnlineStatus('Enter a Room Code or pick an open room.', true); return; }
    playerName = nm;
    onlineGuestName = nm;
    onlineRole = 'guest';
    setOnlineStatus(`Joining ${code}...`);
    try {
      const room = await OnlineManager.joinRoom(code, nm, null);
      onlineRoomCode = code;
      onlineHostName = room.host_name || 'HOST';
      connectOnlineMatchChannel(code);
      setTimeout(() => {
        OnlineManager.sendBroadcast('guest_join', { guestName: nm });
        startOnlineFighterSelect();
      }, 250);
    } catch (e) {
      onlineRole = null;
      setOnlineStatus(`Join failed: ${e.message || 'error'}`, true);
    }
  }

  function updateOnlineSelectBanner(secLeft) {
    if (!onlineSelectStatus) return;
    if (!onlineRole) { onlineSelectStatus.classList.add('hidden'); return; }
    onlineSelectStatus.classList.remove('hidden');
    const localTxt = onlineLocalPick ? 'LOCKED' : 'SELECTING';
    const remoteTxt = onlineRemotePick ? 'READY' : 'SELECTING...';
    const timePart = '';
    if (typeof secLeft === 'number') csShowTime(secLeft);
    if (gameMode === 'SELECT') updateSelectUI();
    onlineSelectStatus.textContent = `${timePart}YOU: ${localTxt} • OPPONENT: ${remoteTxt}`;
  }

  function startOnlineFighterSelect() {
    stopOnlineTimers();
    onlineLocalPick = null;
    onlineRemotePick = null;
    goToSelect();
    let left = 20;
    updateOnlineSelectBanner(left);
    onlineSelectTimerId = setInterval(() => {
      left--;
      if (gameMode !== 'SELECT' || !onlineRole) { clearInterval(onlineSelectTimerId); onlineSelectTimerId = null; return; }
      updateOnlineSelectBanner(Math.max(0, left));
      if (left <= 0) {
        clearInterval(onlineSelectTimerId);
        onlineSelectTimerId = null;
        if (!onlineLocalPick) lockOnlineFighterPick();
      }
    }, 1000);
  }

  function lockOnlineFighterPick() {
    if (!onlineRole || onlineLocalPick) return;
    const f = FIGHTERS[selectedIndex];
    onlineLocalPick = f.id;
    OnlineManager.sendBroadcast('fighter_pick', { role: onlineRole, fighterId: f.id });
    updateOnlineSelectBanner();
    maybeAdvanceOnlineAfterSelect();
  }

  function maybeAdvanceOnlineAfterSelect() {
    if (!onlineRole || !onlineLocalPick || !onlineRemotePick) return;
    if (onlineSelectTimerId) { clearInterval(onlineSelectTimerId); onlineSelectTimerId = null; }
    const hostFighterId = onlineRole === 'host' ? onlineLocalPick : onlineRemotePick;
    const guestFighterId = onlineRole === 'host' ? onlineRemotePick : onlineLocalPick;
    if (onlineRole === 'host') {
      openStageSelect({
        kicker: 'ONLINE 1v1 • CHOOSE THE BATTLEGROUND',
        autoSeconds: 12,
        onConfirm: (idx) => {
          const S3 = window.Stage3D;
          const meta = S3 && S3.STAGES[idx];
          const wList = meta && meta.weather && meta.weather.length ? meta.weather : ['sunny'];
          const weather = wList[Math.floor(Math.random() * wList.length)];
          const seed = (Date.now() ^ (idx * 2654435761)) >>> 0 || 0x12345678;
          onlineMatchSeed = seed;
          OnlineManager.sendBroadcast('stage_pick', { stageIdx: idx, weather, seed, hostFighterId, guestFighterId });
          const hostF = FIGHTERS.find((f) => f.id === hostFighterId) || FIGHTERS[0];
          const guestF = FIGHTERS.find((f) => f.id === guestFighterId) || FIGHTERS[1];
          startOnlineMatch(hostF, guestF, idx, weather);
        },
        onBack: null
      });
    } else {
      openStageSelect({
        kicker: 'ONLINE 1v1 • HOST IS CHOOSING STAGE',
        readonly: true,
        note: 'Waiting for host to pick arena...',
        onConfirm: null,
        onBack: null
      });
    }
  }

  function startOnlineMatch(hostF, guestF, stageIdx, weather) {
    onlineRematchSelf = false;
    onlineRematchPeer = false;
    nextStageIdx = stageIdx;
    arcadeStage = 0;
    versusMode = false;
    practiceMode = false;
    resetRollbackState(onlineMatchSeed);
    OnlineManager.logPlayerVisit({ playerName, mode: 'online', fighterId: (onlineRole === 'guest' ? guestF : hostF).id });
    startMatch(hostF, guestF, weather);
  }

  function requestOnlineRematch() {
    if (!onlineRole) return;
    onlineRematchSelf = true;
    if (btnOnlineRematch) btnOnlineRematch.disabled = true;
    if (onlineRematchStatus) onlineRematchStatus.textContent = 'Waiting for opponent to accept...';
    OnlineManager.sendBroadcast('rematch_request', {});
    if (onlineRematchPeer) {
      OnlineManager.sendBroadcast('rematch_accept', {});
      launchOnlineRematch();
    }
  }

  function launchOnlineRematch() {
    if (!onlineRole || !p1 || !p2) return;
    onlineRematchSelf = false;
    onlineRematchPeer = false;
    onlineMatchSeed = (onlineMatchSeed + 0x9E3779B9) >>> 0 || 0x12345678;
    resetRollbackState(onlineMatchSeed);
    nextStageIdx = currentStageIdx;
    startMatch(p1.data, p2.data, weatherSystem ? weatherSystem.preset : null);
  }

  function goToSelect() {
    SoundFX.startSelectBGM();
    SoundFX.playMenuConfirm();
    SoundFX.playChooseFighter();
    gameMode = 'SELECT';
    hudEl.classList.add('hidden');
    showOnlyScreen(selectScreen);
    csFit();
    csResetPicks();
    updateSelectHeader();
    csStartTimer();
  }

  // ---- Arcade CONTINUE? (Tekken-style countdown) ----
  const continueScreen = document.getElementById('continue-screen');
  const contNum = document.getElementById('cont-num');
  let contTimer = null, contN = 10, contDone = null, contOver = false;
  let continuePending = null;    // { opp, stageIdx }: the next select-screen pick refights this stage
  function contShow(n) {
    contNum.textContent = String(n);
    contNum.classList.remove('tick'); void contNum.offsetWidth; contNum.classList.add('tick');
  }
  function contStep() {
    if (gameMode !== 'CONTINUE' || contOver) return;
    contN--;
    if (contN < 0) { contGameOver(); return; }
    contShow(contN);
    SoundFX.playMenuSelect();
  }
  function showContinueScreen(oppData, onGameOver) {
    SoundFX.stopBossBGM();
    SoundFX.stopBattleBGM();
    hudEl.classList.add('hidden');
    gameMode = 'CONTINUE';
    contOver = false;
    contDone = onGameOver;
    contN = 10;
    continuePending = { opp: oppData, stageIdx: currentStageIdx };
    document.getElementById('cont-over').classList.add('hidden');
    drawPortrait(document.getElementById('cont-portrait'), p1.data, false);
    document.getElementById('cont-info').textContent =
      `${arcadeStage === ARCADE_SECRET ? 'SECRET STAGE' : arcadeStage === ARCADE_FINAL ? 'FINAL STAGE' : `STAGE ${arcadeStage}`} \u2022 VS ${oppData.name}` +
      (arcadeContinues ? ` \u2022 CONTINUES USED: ${arcadeContinues}` : '');
    contShow(contN);
    showOnlyScreen(continueScreen);
    if (contTimer) clearInterval(contTimer);
    contTimer = setInterval(contStep, 1000);
  }
  function contGameOver() {
    contOver = true;
    if (contTimer) { clearInterval(contTimer); contTimer = null; }
    continuePending = null;
    document.getElementById('cont-over').classList.remove('hidden');
    SoundFX.playLose();
    setTimeout(() => {
      if (gameMode !== 'CONTINUE') return;
      const done = contDone;
      contDone = null;
      if (done === arcadeEnding) arcadeEnding();
      else goToMenu();
    }, 2600);
  }
  // START / Enter / a tap: continue (to the select screen, any fighter); a punch / kick / Esc
  // hurries the count along, like the arcade cabinets
  function continueKey(code) {
    if (gameMode !== 'CONTINUE' || contOver) return;
    if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') {
      if (contTimer) { clearInterval(contTimer); contTimer = null; }
      arcadeContinues++;
      liveMatchScore = arcadeScore;   // the lost match's points are dropped
      const pend = continuePending;
      goToSelect();
      continuePending = pend;
      csCpuIdx = FIGHTERS.indexOf(pend.opp);
      csCpuLanded = true;
      updateSelectHeader();
    } else if (code === 'KeyA' || code === 'KeyS' || code === 'Escape') {
      if (contTimer) { clearInterval(contTimer); contTimer = setInterval(contStep, 1000); }
      contStep();
    }
  }
  if (continueScreen) continueScreen.addEventListener('pointerdown', (e) => { e.preventDefault(); continueKey('Enter'); });

  function showMatchEndScreen(title, subtitle) {
    gameMode = 'MATCH_END';
    if (onlineRole) {
      if (victoryActionsDefault) victoryActionsDefault.classList.add('hidden');
      if (victoryActionsOnline) victoryActionsOnline.classList.remove('hidden');
      if (btnOnlineRematch) btnOnlineRematch.disabled = false;
      if (onlineRematchStatus) onlineRematchStatus.textContent = 'Ready for rematch?';
    } else {
      if (victoryActionsOnline) victoryActionsOnline.classList.add('hidden');
      btnRematch.disabled = false;
      victoryActionsDefault.classList.remove('hidden');
    }
    document.getElementById('victory-title').textContent = title;
    document.getElementById('victory-subtitle').textContent = subtitle;
    showOnlyScreen(victoryScreen);
  }

  function startMatchFromSelect(timeUp) {
    if (gameMode !== 'SELECT' || csHold) return;
    if (isFighterLocked(FIGHTERS[selectedIndex])) {
      // a locked fighter can't be picked; when the clock runs out on him, a random open fighter is taken
      if (!timeUp) {
        SoundFX.playMenuSelect();
        const slot = csSlots.find((sl) => sl.idx === selectedIndex);
        if (slot) { slot.el.classList.remove('deny'); void slot.el.offsetWidth; slot.el.classList.add('deny'); }
        return;
      }
      const open = FIGHTERS.map((f, i) => i).filter((i) => !isFighterLocked(FIGHTERS[i]));
      selectedIndex = open[Math.floor(Math.random() * open.length)];
      updateSelectUI();
    }
    SoundFX.playMenuConfirm();
    if (onlineRole) {
      lockOnlineFighterPick();
      csSetLock(1, true);
      return;
    }
    if (versusMode || practiceMode) {
      if (versusSelectPhase === 1) {
        versusP1Data = FIGHTERS[selectedIndex];
        versusSelectPhase = 2;
        csSetLock(1, true);
        updateSelectHeader();
        csStartTimer();             // a fresh 30 s for the second pick
        return;
      }
      const p1Data = versusP1Data;
      const p2Data = FIGHTERS[selectedIndex];
      csSetLock(2, true);
      updateSelectUI();
      csHoldThen(() => openStageSelect(versusMode ? {
        kicker: 'VERSUS \u2022 CHOOSE THE BATTLEGROUND',
        onConfirm: (idx) => {
          nextStageIdx = idx;
          arcadeStage = 0;
          startMatch(p1Data, p2Data);
        },
        onBack: () => goToSelect()
      } : {
        kicker: 'PRACTICE \u2022 CHOOSE THE ARENA',
        onConfirm: (idx) => {
          nextStageIdx = idx;
          arcadeStage = 0;
          liveMatchScore = 0;
          startMatch(p1Data, p2Data);
        },
        onBack: () => goToSelect()
      }));
      return;
    }
    // arcade continue: the new pick refights the stage that was lost (same opponent, same arena)
    if (continuePending) {
      const pend = continuePending;
      const pick = FIGHTERS[selectedIndex];
      continuePending = null;
      csSetLock(1, true);
      csHold = true;
      csStopTimer();
      selectScreen.classList.add('cs-hold');
      arcadeLost = false;
      csHoldThen(() => {
        nextStageIdx = pend.stageIdx;
        startMatch(pick, pend.opp);
      });
      return;
    }
    // arcade: lock 1P, draw the CPU opponent at once (the ladder's first fight), hold 3 s
    const playerFighter = FIGHTERS[selectedIndex];
    csSetLock(1, true);
    csHold = true;
    csStopTimer();
    csShowTime(csTimerLeft);
    selectScreen.classList.add('cs-hold');
    buildArcadeLadder(playerFighter);
    if (window.Story) window.Story.preload(playerFighter.id, 'opening');
    csCpuRoulette(FIGHTERS.indexOf(arcadeOpponents[0]), () => {
      const begin = (idx) => tellStory(playerFighter, 'opening', () => startArcadeLadder(playerFighter, idx));
      csHoldThen(() => {
        // the arena of the first fight is only a choice in Dev mode; players get a drawn one, like every later fight
        if (devLive()) {
          openStageSelect({ kicker: 'ARCADE • CHOOSE YOUR FIRST BATTLEGROUND', onConfirm: begin, onBack: () => goToSelect() });
          return;
        }
        const arenas = Array.from({ length: stageCount() }, (_, i) => i).filter((i) => i !== lastStageIdx);
        const idx = arenas[Math.floor(Math.random() * arenas.length)];
        const S3 = stage3d();
        if (S3) S3.preload(idx);   // it is built while the story is read
        begin(idx);
      });
    });
  }

  // ---- Stage Select (live 3D preview behind the overlay) ----
  let stageSelectIdx = 0;
  let stageSelectCtx = null;
  let stageSelectTimer = null;

  function buildStageGrid() {
    if (!stageGridEl || stageGridEl.childElementCount) return;
    const S3 = window.Stage3D;
    const list = S3 ? S3.STAGES : Array.from({ length: STAGE_COUNT_FALLBACK }, (_, i) => ({ index: i, name: `ARENA ${i + 1}`, tag: '', sky: ['#222', '#444', '#111'], accent: '#ffd166' }));
    list.forEach((st, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'stage-card';
      card.dataset.idx = String(i);
      card.style.setProperty('--sky-top', st.sky[0]);
      card.style.setProperty('--sky-mid', st.sky[1]);
      card.style.setProperty('--sky-low', st.sky[2]);
      card.style.setProperty('--accent', st.accent);
      if (st.id) card.style.setProperty('--thumb', `url(assets/stage_thumbs/${st.id}.webp?v=20261214)`);
      card.innerHTML = `<span class="stage-card-num">${String(i + 1).padStart(2, '0')}</span><span class="stage-card-name">${escapeHtml(st.name)}</span><span class="stage-card-tag">${escapeHtml(st.tag)}</span>`;
      card.addEventListener('click', () => {
        if (stageSelectCtx && stageSelectCtx.readonly) return;
        if (stageSelectIdx === i) confirmStageSelect();
        else highlightStage(i);
      });
      stageGridEl.appendChild(card);
    });
  }

  function highlightStage(idx, { silent = false } = {}) {
    const count = stageCount();
    stageSelectIdx = ((idx % count) + count) % count;
    if (onlineRole === 'host' && gameMode === 'STAGE_SELECT' && !silent) {
      OnlineManager.sendBroadcast('stage_hover', { stageIdx: stageSelectIdx });
    }
    if (stageGridEl) {
      [...stageGridEl.children].forEach((c, i) => c.classList.toggle('active', i === stageSelectIdx));
      const active = stageGridEl.children[stageSelectIdx];
      if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    const meta = window.Stage3D && window.Stage3D.STAGES[stageSelectIdx];
    if (stageSelNameEl) stageSelNameEl.textContent = meta ? meta.name : stageName(stageSelectIdx);
    if (stageSelTagEl) stageSelTagEl.textContent = meta ? meta.tag : '';
    if (meta && stageSelectScreen) stageSelectScreen.style.setProperty('--stage-accent', meta.accent);
    if (!silent) SoundFX.playMenuSelect();
    const S3 = stage3d();
    if (S3) {
      if (stageProgressFill) stageProgressFill.style.width = S3.isLoaded(stageSelectIdx) ? '100%' : '4%';
      S3.setWeather(meta ? meta.weather[0] : 'sunny');
      S3.load(stageSelectIdx);
    }
  }

  // stage3d.js is an ES module (deferred), so it may register after this script runs
  function attachStage3DListeners() {
    if (!window.Stage3D || attachStage3DListeners.done) return;
    attachStage3DListeners.done = true;
    if (window.Stage3D.setHDR) window.Stage3D.setHDR(gameOptions.hdr);
    // a lightning strike in a rainy stage: thunder follows the flash (only while a fight is on screen)
    window.Stage3D.on('lightning', () => {
      if (['VS', 'ROUND_INTRO', 'FIGHT', 'ROUND_END', 'POST_MATCH_BANNER'].includes(gameMode) && SoundFX.playThunder) SoundFX.playThunder();
    });
    window.Stage3D.on('progress', ({ idx, value }) => {
      if (idx === vsLoad.idx) vsLoad.stage = Math.max(vsLoad.stage, value);
      if (gameMode === 'STAGE_SELECT' && idx === stageSelectIdx && stageProgressFill) {
        stageProgressFill.style.width = `${Math.max(4, Math.round(value * 100))}%`;
      }
    });
  }
  attachStage3DListeners();
  window.addEventListener('stage3d-ready', attachStage3DListeners);

  function openStageSelect({ kicker = 'CHOOSE YOUR BATTLEGROUND', onConfirm, onBack, readonly = false, autoSeconds = 0, note = '' }) {
    buildStageGrid();
    stageSelectCtx = { onConfirm, onBack, readonly };
    gameMode = 'STAGE_SELECT';
    hudEl.classList.add('hidden');
    const k = document.getElementById('stage-sel-kicker');
    if (k) k.textContent = kicker;
    stageSelectScreen.classList.toggle('readonly', !!readonly);
    if (btnStageConfirm) btnStageConfirm.classList.toggle('hidden', !!readonly);
    if (btnStageRandom) btnStageRandom.classList.toggle('hidden', !!readonly);
    if (btnStageBack) btnStageBack.classList.toggle('hidden', !onBack);
    if (stageSelNoteEl) stageSelNoteEl.textContent = note;
    showOnlyScreen(stageSelectScreen);
    highlightStage(readonly ? stageSelectIdx : (currentStageIdx || 0), { silent: true });
    if (stageSelectTimer) clearInterval(stageSelectTimer);
    stageSelectTimer = null;
    if (autoSeconds > 0) {
      let left = autoSeconds;
      if (stageSelNoteEl) stageSelNoteEl.textContent = `${note} AUTO-PICK IN ${left}s`;
      stageSelectTimer = setInterval(() => {
        left--;
        if (gameMode !== 'STAGE_SELECT') { clearInterval(stageSelectTimer); stageSelectTimer = null; return; }
        if (stageSelNoteEl) stageSelNoteEl.textContent = `${note} AUTO-PICK IN ${Math.max(0, left)}s`;
        if (left <= 0) { clearInterval(stageSelectTimer); stageSelectTimer = null; confirmStageSelect(); }
      }, 1000);
    }
  }

  function confirmStageSelect() {
    if (!stageSelectCtx || stageSelectCtx.readonly || gameMode !== 'STAGE_SELECT') return;
    if (stageSelectTimer) { clearInterval(stageSelectTimer); stageSelectTimer = null; }
    SoundFX.playMenuConfirm();
    const cb = stageSelectCtx.onConfirm;
    stageSelectCtx = null;
    if (cb) cb(stageSelectIdx);
  }

  function handleStageSelectKey(code) {
    if (!stageSelectCtx || stageSelectCtx.readonly) return;
    const cols = stageGridEl ? Math.max(1, Math.round(stageGridEl.clientWidth / ((stageGridEl.firstElementChild && stageGridEl.firstElementChild.clientWidth) || 1))) : 4;
    if (code === 'ArrowRight' || code === 'KeyD') highlightStage(stageSelectIdx + 1);
    else if (code === 'ArrowLeft' || code === 'KeyA') highlightStage(stageSelectIdx - 1);
    else if (code === 'ArrowDown') highlightStage(stageSelectIdx + cols);
    else if (code === 'ArrowUp') highlightStage(stageSelectIdx - cols);
    else if (code === 'KeyR') highlightStage(Math.floor(Math.random() * stageCount()));
    else if (code === 'Enter' || code === 'Space') confirmStageSelect();
    else if (code === 'Escape' && stageSelectCtx.onBack) { const b = stageSelectCtx.onBack; stageSelectCtx = null; b(); }
  }

  if (btnStageConfirm) btnStageConfirm.addEventListener('click', confirmStageSelect);
  if (btnStageRandom) btnStageRandom.addEventListener('click', () => {
    let r = Math.floor(Math.random() * stageCount());
    if (r === stageSelectIdx) r = (r + 1) % stageCount();
    highlightStage(r);
  });
  if (btnStageBack) btnStageBack.addEventListener('click', () => {
    if (stageSelectTimer) { clearInterval(stageSelectTimer); stageSelectTimer = null; }
    const b = stageSelectCtx && stageSelectCtx.onBack;
    stageSelectCtx = null;
    SoundFX.playMenuSelect();
    if (b) b();
  });

  // ---- The fighters' stories (story.js) between the Arcade fights ----
  let arcadeClearedBy = null;     // who beat Vickey this run: the ending is theirs, whoever fights on
  let arcadeOutcome = 'wet';      // how the Kedraj fight went: 'wet' (never fought) | 'won' | 'lost'
  function tellStory(fighter, part, next, o) {
    if (!window.Story || onlineRole || !fighter || !window.Story.has(fighter.id, part)) { next(); return; }
    gameMode = 'NOVEL';
    hudEl.classList.add('hidden');
    showOnlyScreen(null);
    SoundFX.stopBossBGM();
    SoundFX.stopBGM();
    const t0 = Date.now();
    // the next pages of this run come in quietly behind this one
    (part === 'opening' ? ['door'] : part === 'door' ? ['attendance', 'ending'] : []).forEach((k) => setTimeout(() => window.Story.preload(fighter.id, k), 15000));
    window.Story.play(fighter.id, part, Object.assign({
      onDone: () => { arcadeStartTime += Date.now() - t0; next(); }   // reading never costs clear time
    }, o));
  }
  // the page before Vickey, then his reveal video
  function finalBossIntro(fighter, go) {
    tellStory(fighter, 'door', () => playBossVideo(go));
  }

  function startArcadeLadder(playerFighter, firstStageIdx = null) {
    arcadeScore = 0;
    liveMatchScore = 0;
    arcadeStartTime = Date.now();
    arcadeContinues = 0;
    arcadeLost = false;
    runTally = freshTally();
    championPending = null;
    arcadeClearedBy = null;
    arcadeOutcome = 'wet';
    OnlineManager.logPlayerVisit({ playerName, mode: 'arcade', fighterId: playerFighter.id });
    // the select screen already drew this run's ladder (its first fight is the CPU pick shown there)
    if (arcadePreparedFor !== playerFighter) buildArcadeLadder(playerFighter);
    arcadePreparedFor = null;
    arcadeStage = 1;
    arcadeDevRun = devCheats();
    if (devLive() && devOpts.stage > 1) arcadeStage = Math.min(ARCADE_FINAL, devOpts.stage);
    const totalStages = stageCount();
    const exclude = typeof firstStageIdx === 'number' ? firstStageIdx : -1;
    stageDeck = shuffleArray(Array.from({ length: totalStages }, (_, i) => i).filter((i) => i !== exclude));
    nextStageIdx = typeof firstStageIdx === 'number' ? firstStageIdx : null;
    const go = () => startMatch(playerFighter, arcadeOpponents[arcadeStage - 1]);
    if (arcadeStage === ARCADE_FINAL) finalBossIntro(playerFighter, go);
    else go();
  }

  function buildArcadeLadder(playerFighter) {
    // 10-stage ladder. Stage 1: Sunmaya, Suwas, Munna, Sarin or Beemal at random (never the player's own fighter).
    // Stages 2-9: shuffled roster without Vickey, no mirror matches and no repeats. Stage 10: Vickey,
    // the Final Boss - he appears nowhere else in the ladder (a mirror only when the player is Vickey).
    const boss = getFighterById('vickey');
    const openers = ['sunmaya', 'suwas', 'munna', 'sarin', 'beemal'].filter((id) => id !== playerFighter.id).map(getFighterById).filter(Boolean);
    const first = openers[Math.floor(Math.random() * openers.length)];
    // (the secret boss never shows up in the ladder: he waits behind the Final Boss)
    const pool = shuffleArray(FIGHTERS.filter((f) => f.id !== playerFighter.id && f.id !== 'vickey' && f !== first && !f.secret));
    const middle = [];
    for (let i = 0; middle.length < ARCADE_FINAL - 2 && pool.length; i++) middle.push(pool[i % pool.length]);
    arcadeOpponents = [first, ...middle, boss];
    arcadePreparedFor = playerFighter;
  }

  // the Arcade ending: the champion's name for the Hall of Champions over the victory scene, then
  // the credits roll (after the Final Boss, or after the secret fight - won or lost)
  function arcadeEnding() {
    const hero = arcadeClearedBy;
    arcadeClearedBy = null;
    if (!hero || !window.Story || !window.Story.has(hero.id, 'ending')) { arcadeFinale(); return; }
    if (!arcadeDevRun) window.Story.unlock(hero.id, arcadeOutcome);
    tellStory(hero, 'ending', () => window.Story.reveal(hero.id, {
      onDone: () => { SoundFX.startBGM(); arcadeFinale(); }
    }), { outcome: arcadeOutcome, carry: true });
  }
  function arcadeFinale() {
    SoundFX.stopBossBGM();
    hudEl.classList.add('hidden');
    standaloneCredits = false;
    creditsActions.classList.add('hidden');
    gameMode = 'VICTORY_CUTSCENE';
    p1.x = 265;
    p1.y = STAGE.groundY;
    p1.facing = 1;
    p1.state = 'victory';
    document.getElementById('credits-winner-title').textContent =
      `${p1.data.name.toUpperCase()} WINS!`;
    const rollCredits = () => {
      restartCreditsRoll();
      showOnlyScreen(creditsCutscene);
    };
    // the name for the Hall of Champions comes first, over the victory scene; then the credits roll
    if (championPending) {
      showOnlyScreen(null);
      openChampionEntry(rollCredits);
    } else rollCredits();
  }
  // the secret boss is down: a bonus on the run's score; on BRUTAL he is unlocked for good
  function secretBossBeaten() {
    arcadeOutcome = 'won';
    const unlock = gameOptions.difficulty === 'brutal';
    if (championPending) {
      const mult = DIFF_MULT[championPending.difficulty] || 1;
      const bonus = 100000;
      championPending.lines.splice(championPending.lines.length - 1, 0, ['SECRET BOSS DEFEATED', bonus]);
      championPending.score += Math.round(bonus * mult);
      liveMatchScore = championPending.score;
    }
    let fresh = false;
    if (unlock) {
      try { fresh = localStorage.getItem(SECRET_UNLOCK_KEY) !== '1'; localStorage.setItem(SECRET_UNLOCK_KEY, '1'); } catch {}
      if (csSlots.length) buildRoster();   // the select screen shows him unlocked from now on
    }
    gameMode = 'POST_MATCH_BANNER';
    showBanner('YOU WIN!', unlock ? (fresh ? `${p2.data.name.toUpperCase()} UNLOCKED!` : 'THE PRINCIPAL FALLS!')
      : 'BEAT HIM ON BRUTAL TO UNLOCK HIM', 300);
    SoundFX.playWin();
    postMatchCallback = arcadeEnding;
  }

  function createFighterState(data, x, facing, isCPU) {
    return {
      data,
      isCPU,
      x,
      y: STAGE.groundY,
      vx: 0,
      vy: 0,
      facing,
      maxHealth: data.stats.health * 2,
      health: data.stats.health * 2,
      trailHealth: data.stats.health * 2,
      beastGauge: 0,
      beastDrainRate: 0.1,
      isBeast: false,
      roundsWon: 0,
      state: 'idle',
      stateFrame: 0,
      walkFrame: 0,
      hasHitThisAttack: false,
      comboQueued: false,
      comboCount: 0,
      comboDisplayTimer: 0,
      hitstunFrames: 0,
      hitFlash: 0,
      blockRecoil: 0,
      guardSlide: 0,
      animOffset: isCPU ? 20 : 0,
      prevInputMask: 0,
      aiCooldown: 28,
      aiAction: 'pause',
      aiReactionTimer: 0
    };
  }

  // the loading bar of the VS screen (once per game tick)
  const vsBarEl = document.getElementById('vs-load-fill');
  const vsPctEl = document.getElementById('vs-load-pct');
  let vsLoadText = '';
  function updateVsLoad() {
    const L = vsLoad;
    const moves = typeof activeSpritesReady === 'function' ? activeSpritesReady() : 1;
    // (a move picture that never arrives can't lock the fight out: 12 s after the arena is ready, it starts)
    if (L.stageDone && !L.ready) L.wait++;
    const goal = L.stageDone ? (L.wait > 720 ? 1 : 0.88 + 0.12 * moves) : Math.min(0.88, L.stage * 0.88);
    L.shown = Math.min(goal, L.shown + Math.max(0.002, (goal - L.shown) * 0.09));
    if (L.stageDone && L.shown > 0.995 && !L.ready) { L.ready = true; L.shown = 1; vsScreen.classList.add('vs-ready'); }
    const t = Math.floor(L.shown * 100) + '%';
    if (t !== vsLoadText) { vsLoadText = t; if (vsPctEl) vsPctEl.textContent = t; if (vsBarEl) vsBarEl.style.transform = `scaleX(${L.shown.toFixed(3)})`; }
  }

  function startMatch(f1Data, f2Data, forcedWeather = null) {
    bannerTimer = 0;
    postMatchCallback = null;
    if (fightBanner) hideBanners();
    hitstopFrames = 0;
    timerTicks = 0;
    isPaused = false;
    lastHudTimer = -1;
    bloodDrops = [];
    bloodStains = [];
    shockwaves = [];
    starbursts = [];
    clawSlashes = [];
    tornadoes = [];
    particles = [];
    floatingTexts = [];

    pickStage(nextStageIdx, forcedWeather);
    nextStageIdx = null;
    VIEW.camX = 480;
    VIEW.zoom = 1;
    arenaYaw = 0;
    if (typeof setActiveSpriteFighters === 'function') setActiveSpriteFighters([f1Data && f1Data.id, f2Data && f2Data.id]);
    window.BR_HIDE_STALKER = !!((f1Data && f1Data.secret) || (f2Data && f2Data.secret));
    lastHudRound = -1;   // the stage badge refreshes for every new match
    p1 = createFighterState(f1Data, 260, 1, false);
    p2 = createFighterState(f2Data, 700, -1, !versusMode && !onlineRole);
    document.body.classList.toggle('versus-match', versusMode);
    if (bossStage()) {
      p2.maxHealth = Math.round(p2.maxHealth * (arcadeStage === ARCADE_SECRET ? 2.6 : 2.0));
      p2.health = p2.maxHealth;
      p2.trailHealth = p2.maxHealth;
      SoundFX.startBossBGM();
    } else {
      SoundFX.startBattleBGM();
    }
    roundNumber = 1;

    if (vsStageBadge) {
      vsStageBadge.textContent =
        arcadeStage === ARCADE_SECRET ? 'SECRET STAGE • THE PRINCIPAL'
        : arcadeStage === ARCADE_FINAL ? 'FINAL STAGE • CLASS BOSS' : `STAGE ${arcadeStage} OF ${ARCADE_FINAL}`;
      vsStageBadge.textContent += ` • ${stageName(currentStageIdx)}`;
      if (versusMode) vsStageBadge.textContent = `VERSUS • PLAYER 1 vs PLAYER 2 • ${stageName(currentStageIdx)}`;
      if (practiceMode) vsStageBadge.textContent = `PRACTICE • ${stageName(currentStageIdx)}`;
    }
    document.getElementById('vs-p1-name').textContent = (versusMode ? 'P1 ' : '') + f1Data.name.toUpperCase();
    document.getElementById('vs-p1-beast').textContent = beastTag(f1Data).toUpperCase();
    document.getElementById('vs-p2-name').textContent =
      versusMode ? `P2 ${f2Data.name.toUpperCase()}`
      : practiceMode ? `CPU DUMMY: ${f2Data.name.toUpperCase()}`
      : arcadeStage === ARCADE_SECRET ? `SECRET BOSS: ${f2Data.name.toUpperCase()}`
      : arcadeStage === ARCADE_FINAL ? `BOSS: ${f2Data.name.toUpperCase()}` : f2Data.name.toUpperCase();
    document.getElementById('vs-p2-beast').textContent = beastTag(f2Data).toUpperCase();
    const vsP1Canvas = document.getElementById('vs-p1-canvas');
    const vsP2Canvas = document.getElementById('vs-p2-canvas');
    drawPortrait(vsP1Canvas, f1Data, false);
    drawPortrait(vsP2Canvas, f2Data, false);

    const thumb = window.Stage3D && window.Stage3D.STAGES[currentStageIdx];
    vsScreen.style.setProperty('--vs-arena', thumb ? `url(assets/stage_thumbs/${thumb.id}.webp?v=20261214)` : 'none');
    vsScreen.style.setProperty('--vs-accent', (thumb && thumb.accent) || '#ff9a2e');
    vsScreen.classList.remove('vs-ready');
    vsLoadText = '';
    gameMode = 'VS';
    vsTimer = onlineRole ? 330 : 290; // ~5 seconds at 60 FPS (online both sides count the same)
    hudEl.classList.add('hidden');
    showOnlyScreen(vsScreen);
    SoundFX.playVsAnnounce();
  }

  function startRound() {
    if (onlineRole) resetRollbackState((onlineMatchSeed + roundNumber * 2654435761) >>> 0);
    else simState.frame = 0;
    fighterFreeze = 0;
    arenaYaw = 0;
    koSlowMoTimer = 0;
    pendingKO = null;
    if (window.Stage3D && window.Stage3D.resetFence) window.Stage3D.resetFence();
    [p1, p2].forEach((f, idx) => {
      f.sideEvade = 0;
      f.bufA = 0; f.bufS = 0; f.comboTaken = 0; f.comboFin = false;
      f.sideBurst = 0;
      f.sideMode = 0;
      f.pendingJump = 0;
      f.x = idx === 0 ? 260 : 700;
      f.y = STAGE.groundY;
      f.vx = 0;
      f.vy = 0;
      f.facing = idx === 0 ? 1 : -1;
      f.health = f.maxHealth;
      f.trailHealth = f.maxHealth;
      f.beastGauge = practiceMode && idx === 0 ? 100 : 0; // practice: beast bar full (drains as usual)
      f.isBeast = false;
      f.state = 'idle';
      f.koFree = false;
      f.koLanding = false;
      f.stateFrame = 0;
      f.walkFrame = 0;
      f.hasHitThisAttack = false;
      f.comboQueued = false;
      f.comboCount = 0;
      f.comboDisplayTimer = 0;
      f.hitstunFrames = 0;
      f.launchFrames = 0;
      f.ringOut = 0;           // KO'd through the fence: flies past the arena wall
      f.heavyWallKO = false;   // Hurricane Kick KO: extra wall-splat impact at the barrier
      f.finKind = null;
      f.fenceHit = false;
      f.outFall = false;       // ring-out body went over the floor's edge (falling / sinking)
      f.outWater = null;       // water surface y (px) when it went over the edge into water
      f.splashed = false;
      f.clipY = null;          // draw only above this y (the floor edge / water line) while falling
      f.beeChain = 0;          // Drill Talon chain (Bee form): attacks thrown inside the window
      f.beeChainTimer = 0;
      f.beeQueued = null;
      f.drillInvuln = 0;
      f.drillHits = 0;
      f.chainStep = 0;         // beast chain strike pose (1 / 2)
      f.finHits = 0;
      f.slamLanded = false;
      f.wallBounce = false;
      f.juggle = 0;
      f.noGravity = false;
      f.hitFlash = 0;
      f.aiCooldown = 30;
      f.aiReactionTimer = 0;
      f.aiMind = null;
      f.aiSideFrames = 0;
      f.prevInputMask = 0;
      f.pwActive = 0;          // Ground Surge wave / Sovereign Blaze fireball in flight (rides on its owner)
      f.pwKind = null;
    });

    particles = [];
    bloodDrops = [];
    bloodStains = [];
    floatingTexts = [];
    shockwaves = [];
    starbursts = [];
    clawSlashes = [];
    tornadoes = [];
    roundTimer = gameOptions.matchTime;
    timerTicks = 0;
    gameMode = 'ROUND_INTRO';
    introPhase = 1;
    introTimer = SIM_HZ * 2; // 2 second hold for Round 1 / Round 2 / Final Round

    showOnlyScreen(null);
    hudEl.classList.remove('hidden');
    updateHUD();

    const roundTitle =
      roundNumber === 1 ? 'ROUND 1' : roundNumber === 2 ? 'ROUND 2' : 'FINAL ROUND';
    const subTitle = practiceMode ? 'PRACTICE' : versusMode ? 'VERSUS' : arcadeStage === ARCADE_SECRET ? 'SECRET STAGE' : arcadeStage === ARCADE_FINAL ? 'FINAL STAGE' : `STAGE ${arcadeStage}`;
    showBanner(roundTitle, subTitle, SIM_HZ * 2);
    SoundFX.playRoundAnnounce(roundNumber);
  }

  // Announcement art: these titles use the PNG banners (preloaded); anything else (TIME OVER, DRAW)
  // keeps the styled text banner. A title whose image failed / is missing falls back to text too.
  const BANNER_ART = {
    'ROUND 1': 'round_1', 'ROUND 2': 'round_2', 'FINAL ROUND': 'final_round', 'FIGHT!': 'fight',
    'K.O.!': 'ko', 'YOU WIN!': 'you_win', 'YOU LOSE!': 'you_lose'
  };
  const BANNER_SHAKE = new Set(['ko', 'final_round']);
  const bannerImgs = {};
  Object.values(BANNER_ART).forEach((k) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { im.__ok = true; };
    im.src = `assets/banners/${k}.webp?v=1`;
    bannerImgs[k] = im;
  });
  const imgBanner = document.getElementById('img-banner');
  const imgBannerImg = document.getElementById('img-banner-img');
  let imgBannerOutAt = 0;

  function hideBanners() {
    fightBanner.classList.add('hidden');
    imgBanner.classList.add('hidden');
    imgBanner.classList.remove('in', 'out', 'shake');
  }

  function showBanner(main, sub = '', duration = 75) {
    if (simResimulating) return;
    const key = BANNER_ART[main];
    const art = key && bannerImgs[key];
    if (art && art.__ok) {
      fightBanner.classList.add('hidden');
      imgBannerImg.src = art.src;
      imgBanner.classList.remove('hidden', 'in', 'out', 'shake');
      void imgBanner.offsetWidth;
      imgBanner.classList.add('in');
      if (BANNER_SHAKE.has(key)) {
        imgBanner.classList.add('shake');
        shakeFrames = Math.max(shakeFrames, 14);
        shakeIntensity = Math.max(shakeIntensity, 6);
      }
      imgBannerOutAt = Math.min(16, Math.floor(duration / 3));   // start the zoom-out ~0.2s before the end
      bannerTimer = duration;
      return;
    }
    imgBanner.classList.add('hidden');
    imgBannerOutAt = 0;
    fightBannerText.textContent = main;
    fightBannerSub.textContent = sub;
    fightBanner.classList.remove('hidden', 'flash');
    void fightBanner.offsetWidth;
    fightBanner.classList.add('flash');
    bannerTimer = duration;
  }

  function showBeastActivateBanner(fighterData, isPlayer2 = false) {
    return;   // the side beast-name banners (red P1 / blue P2) are switched off
    const banner = isPlayer2 ? p2BeastBanner : p1BeastBanner;
    const nameEl = isPlayer2 ? p2BeastBannerName : p1BeastBannerName;
    const portraitEl = isPlayer2 ? p2BeastPortrait : p1BeastPortrait;

    nameEl.textContent = `- ${fighterData.beastName.toUpperCase()}`;
    if (portraitEl) {
      drawPortrait(portraitEl, fighterData, true);
    }
    banner.classList.remove('hidden', 'mk-pop');
    void banner.offsetWidth;
    banner.classList.add('mk-pop');

    if (isPlayer2) p2BeastBannerTimer = 300; // 5 seconds
    else p1BeastBannerTimer = 300; // 5 seconds
  }

  function showBossIntroBanner(quote) {
    beastActivateKicker.textContent = 'HERE COMES THE CLASS BOSS!';
    beastActivateName.textContent = 'VICKEY SHRESTHA';
    beastActivateQuote.textContent = quote;
    beastActivateQuote.classList.remove('hidden');
    beastActivateBanner.classList.remove('hidden', 'slam');
    void beastActivateBanner.offsetWidth;
    beastActivateBanner.classList.add('slam');
    beastBannerTimer = 155;
  }

  // 3-Phase Street Fighter Attack Frame Data
  // Punch: Startup 6 -> Active 6 -> Recovery 10
  // Kick:  Startup 10 -> Active 8 -> Recovery 14
  // ---- Drill Talon (Sunmaya's Bee form, Jenny-style aerial finisher) ----
  // Every 3rd grounded attack thrown inside the chain window launches her: a steep rocket climb
  // (invulnerable), a short anticipation hang at the apex, then a spinning diagonal dive that
  // grinds through the opponent for several hits before a heavy finisher and a back-flip bounce.
  const DRILL = { up: 20, hang: 4, speed: 17, hits: 4, tick: 5, land: 22, window: 36 };
  // 3-hit chains (every fighter): each next hit must follow within 2 s (80 Hz sim), else it counts as hit 1
  const CHAIN_WINDOW = 160;
  function isBee(f) {
    return !!(f && f.isBeast && f.data.drillTalon);
  }
  // Beast 3-hit chains: 'drill' (Sunmaya's Bee) or a BEAST_FINISHERS key ('kick' Sumit, 'slam' Ibu)
  // a projectile chain (Dinesh's Ground Surge) counts thrown punches, not confirmed contact
  // global projectile rule (PROJECTILE_STEP_BACK in fighters.js): a chain whose PUNCH finisher is a
  // projectile counts thrown punches, no contact needed
  function projectileBranch(br) {
    const fk = br && br.punch;
    return !!(fk && BEAST_FINISHERS[fk] && BEAST_FINISHERS[fk].projectile);
  }
  function rangedChain(f) {
    return projectileBranch(f.isBeast ? f.data.beastChain : f.data.humanChain);
  }
  function chainType(f) {
    if (!f) return null;
    // Vickey's human branching chain: 3rd input picks Hurricane Kick (kick) or Rising Dragon (punch)
    if (!f.isBeast) return f.data.humanChain ? 'human' : null;
    return f.data.drillTalon ? 'drill' : f.data.beastChain ? 'branch' : f.data.beastFinisher || null;
  }
  function startFinisher(f, opponent, kindIn) {
    const kind = kindIn || f.data.beastFinisher;
    const cfg = BEAST_FINISHERS[kind];
    f.finKind = kind;
    f.finSeg = 0;
    f.state = 'finisher';
    f.stateFrame = 0;
    f.finHits = 0;
    f.finTick = -99;
    f.hasHitThisAttack = false;
    f.slamLanded = false;
    f.slamFrame = 0;
    f.beeQueued = null;
    f.comboQueued = false;
    f.chainStep = 0;
    f.facing = opponent.x >= f.x ? 1 : -1;
    if (kind === 'shoryu') {
      // invincible through the crouch and the first frames of the rise
      f.vx = 0;
      f.finDash = f.facing * Math.max(0, Math.min(18, (Math.abs(opponent.x - f.x) - cfg.reachDash) / cfg.su));
      f.drillInvuln = cfg.su + 4;
      f.finLand = 0;
      // explosive shout (Vickey: his own Rising Dragon cry)
      if (!(f.data.id === 'vickey' && SoundFX.playClip('vickey_shoryu', 1.1))) SoundFX.playAttackVoice(f.data.id, false, true);
      SoundFX.playFinisher('impact');
      spawnFloatingText(f.x, f.y - 210, cfg.name, cfg.color);
      return;
    }
    if (kind === 'tsuper') {
      // Munna's Tiger Ascent (SUPER): the whole gauge is already spent; invincible through the charge
      // and the first hop, drifting in toward them while the energy gathers
      f.vx = 0; f.vy = 0;
      f.finDash = f.facing * Math.max(0, Math.min(4, (Math.abs(opponent.x - f.x) - cfg.reachDash) / (cfg.T.u2 - cfg.T.u1)));
      f.drillInvuln = cfg.invuln;
      f.finLand = 0; f.finAir = false; f.zT = 0;
      if (!simResimulating) {
        SoundFX.playFinisher('chargeLong');
        SoundFX.playClip('munna_super_charge', 1);   // the power-up as the energy dots start to circle
        spawnFloatingText(f.x, f.y - 236, cfg.name, cfg.color);
        shockwaves.push({ x: f.x, y: f.y - 130, r: 8, maxR: 150, color: cfg.color, alpha: 0.9 });
      }
      return;
    }
    if (kind === 'bbolt' || kind === 'ndive' || kind === 'mist' || kind === 'bite') {
      // Kedraj's blood arts: phase-driven in updateFinisher (zPhase / zT)
      f.vx = 0;
      f.finDash = 0;
      f.zPhase = kind === 'ndive' ? 'coil' : kind === 'mist' ? 'vanish' : kind === 'bite' ? 'lunge' : 'cast';
      f.zT = 0;
      if (kind === 'mist') f.drillInvuln = cfg.vanish + cfg.gone + cfg.form;
      if (!simResimulating) {
        if (kind === 'mist') {
          SoundFX.playFinisher('whiff');
          shockwaves.push({ x: f.x, y: f.y - 120, r: 10, maxR: 90, color: cfg.color, alpha: 0.7 });
        } else {
          SoundFX.playFinisher(kind === 'bite' ? 'whiff' : 'spin');
          SoundFX.playAttackVoice(f.data.id, true, true);
        }
        spawnFloatingText(f.x, f.y - 210, cfg.name, cfg.color);
      }
      return;
    }
    if (kind === 'slam') {
      // hop + lunge sized to come down on top of the opponent (~30 frames of air)
      const air = (2 * -cfg.hop) / STAGE.gravity;
      const want = (opponent.x - f.facing * 34 - f.x) / air;
      f.vx = f.facing * Math.max(2.5, Math.min(cfg.drive, want * f.facing));
      f.vy = cfg.hop;
      spawnDust(f.x, STAGE.groundY);
      spawnDust(f.x - f.facing * 18, STAGE.groundY);
    } else if (kind === 'volley') {
      f.vx = 0;
      f.finDash = 0;
      f.volleyAir = false;
      f.volleyLand = 0;
      SoundFX.playFinisher('gundraw');
    } else {
      // kick / rise: dash through the startup so the move opens right on top of the opponent
      f.vx = 0;
      f.finDash = f.facing * Math.max(0, Math.min(11, (Math.abs(opponent.x - f.x) - (cfg.reachDash || (kind === 'rise' ? 70 : 85))) / cfg.su));
      f.finLand = 0;
    }
    if (kind !== 'volley') SoundFX.playFinisher(kind === 'slam' ? 'hop' : 'spin');
    if (!(kind === 'tatsu' && f.data.id === 'vickey')) SoundFX.playAttackVoice(f.data.id, true, true);   // (his kick voices play per kick)
    spawnFloatingText(f.x, f.y - 210, cfg.name, cfg.color);
  }
  function endFinisher(f) {
    tornadoes.forEach((t) => { if (t.owner === f && !t.released) t.released = performance.now(); });
    f.noGravity = false;   // (Soaring Kick hovers while planted on the chest)
    f.state = 'idle';
    f.stateFrame = 0;
    f.vx = 0;
    f.slamLanded = false;
    f.beeChain = 0;
    f.beeChainTimer = 0;
  }
  // the shared opening of every projectile special: the same long step back for everyone
  function projectileStepBack(f, cfg, fr) {
    if (fr >= cfg.backT) return false;
    f.vx = -f.facing * cfg.back * (fr < cfg.backT * 0.7 ? 1 : 0.45);
    if (fr % 6 === 0 && !simResimulating) spawnDust(f.x + f.facing * 16, STAGE.groundY);
    return true;
  }
  // Munna's Tiger Ascent (SUPER). The height is scripted frame by frame from cfg.T (so it always
  // matches the sprite on screen): charge -> uppercut 1 (a short hop, 2 hits) -> uppercut 2 (a
  // higher hop, 2 hits) -> a dip on the floor -> the flaming corkscrew rise (3 hits, the last one
  // launches) -> hang -> fall -> land. Each cfg.hitAt frame opens a `win`-frame window for one hit;
  // every connecting hit freezes both fighters (spec.freeze). Hits 1-6 juggle the opponent and carry
  // them along just in front of / above his fist, so the next uppercut always meets them
  function tigerAscentHeight(fr, T) {
    if (fr < T.u1) return 0;
    if (fr < T.dip) {
      const two = fr >= T.u2, a = two ? T.u2 : T.u1, len = (two ? T.dip : T.u2) - a;
      return (two ? T.H2 : T.H1) * Math.sin(Math.PI * Math.min(1, (fr - a) / len));
    }
    if (fr < T.u3) return 0;
    if (fr < T.hang) { const k = 1 - (fr - T.u3) / (T.hang - T.u3); return T.H3 * (1 - k * k); }
    if (fr < T.fall) return T.H3 + 6 * Math.sin((Math.PI * (fr - T.hang)) / (T.fall - T.hang));
    const d = fr - T.fall;
    return Math.max(0, T.H3 - 0.5 * T.fallG * d * d);
  }
  // a SUPER's opening freeze (Tiger Ascent's charge): the opponent, the clock and projectiles stop
  function superCharging(f) {
    return !!f && f.state === 'finisher' && f.finKind === 'tsuper' && f.stateFrame < BEAST_FINISHERS.tsuper.T.u1;
  }
  function updateTigerAscent(f, opponent, cfg) {
    const fr = f.stateFrame, T = cfg.T, G = STAGE.groundY;
    const h = tigerAscentHeight(fr, T);
    if (fr < T.u1) f.vx = 0;                                   // the super freeze: he stays put
    else if (fr < T.dip) f.vx = f.facing * T.drive + (fr < T.u2 ? f.finDash || 0 : 0);
    else if (fr < T.u3) f.vx = 0;
    else if (fr < T.hang) f.vx = f.facing * T.riseDrive;
    else f.vx = fr < T.fall ? 0 : f.facing * 0.4;
    // land exactly on the scripted height (physics adds vy this frame)
    f.vy = G - h - f.y;
    if (!simResimulating) {
      if (fr === T.u1 || fr === T.u2 || fr === T.u3) {
        spawnDust(f.x, G); spawnDust(f.x + f.facing * 20, G);
        SoundFX.playFinisher('whiff');
        // the battle voice rides on every hit (checkAttackHit); the synth shout only covers a clip still loading
        if ((fr === T.u1 || fr === T.u3) && !(SoundFX.hasClip && SoundFX.hasClip('munna_super_voice'))) { if (SoundFX.playShout) SoundFX.playShout(fr === T.u1 ? 'short' : 'long'); else SoundFX.playAttackVoice(f.data.id, true, true); }
      }
      if (fr === T.dip) SoundFX.playFinisher('ignite');
    }
    if (fr > T.u1 && h > 0) f.finAir = true;
    // the 7 hit windows
    const slot = cfg.hitAt.indexOf(fr);
    if (slot >= 0) { f.finSeg = slot + 1; f.zT = cfg.win; f.hasHitThisAttack = false; }
    if (f.zT > 0) {
      if (!f.hasHitThisAttack) {
        checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
        if (f.hasHitThisAttack) { f.finHits++; f.finTick = fr; }
      }
      f.zT--;
    }
    // carry the juggled opponent (hits 1-6): a touch higher with every uppercut, then up with the rise
    const launched = f.finSeg >= cfg.hits && f.hasHitThisAttack && !(f.superQueue > 0);
    if (f.finHits > 0 && !launched && opponent.state === 'knockdown' && (opponent.juggle > 0 || f.superQueue > 0)) {
      const tx = f.x + f.facing * 78;
      const ty = fr < T.u2 ? G - 34 - h * 0.9 : fr < T.dip ? G - 54 - h * 0.9 : fr < T.u3 ? G - 62 : G - 70 - h;
      opponent.vx = (tx - opponent.x) * 0.35;
      opponent.vy = (Math.min(G - 30, ty) - opponent.y) * 0.35;
      opponent.knockdownFrames = Math.max(opponent.knockdownFrames || 0, 50);
      opponent.launchFrames = Math.max(opponent.launchFrames || 0, 20);
    }
    // landed: hold the landing crouch, then back to the guard
    if (fr >= T.fall && h <= 0) {
      f.finLand = (f.finLand || 0) + 1;
      if (f.finLand === 1 && !simResimulating) { spawnDust(f.x, G); spawnDust(f.x - f.facing * 22, G); }
      if (f.superQueue > 0 && f.finLand >= 2) {
        // DOUBLE SUPER: straight into the second Tiger Ascent (a short crouch instead of the full charge),
        // unless the first one already finished them
        f.superQueue = 0;
        if (opponent.state !== 'ko' && opponent.health > 0) { restartTigerAscent(f, opponent, cfg); return; }
      }
      if (f.finLand >= cfg.rec) endFinisher(f);
    } else if (fr > 260) endFinisher(f);
  }
  // the second half of a DOUBLE SUPER: rewind to just before the first uppercut (the opponent hovers,
  // frozen, in front of him through the short crouch) and run the whole thing again
  function restartTigerAscent(f, opponent, cfg) {
    const T = cfg.T;
    f.stateFrame = T.u1 - 10;
    f.finSeg = 0; f.finHits = 0; f.finTick = 0; f.zT = 0; f.hasHitThisAttack = false;
    f.finLand = 0; f.finAir = false; f.vx = 0; f.vy = 0;
    f.finDash = f.facing * Math.max(0, Math.min(4, (Math.abs(opponent.x - f.x) - cfg.reachDash) / (T.u2 - T.u1)));
    f.drillInvuln = cfg.invuln;
    if (opponent.state === 'knockdown') {
      opponent.knockdownFrames = Math.max(opponent.knockdownFrames || 0, 60);
      opponent.juggle = Math.max(opponent.juggle || 0, 3);
    }
    if (!simResimulating) {
      SoundFX.playFinisher('charge');
      spawnFloatingText(f.x, f.y - 236, 'x2!', cfg.fire);
      shockwaves.push({ x: f.x, y: f.y - 130, r: 8, maxR: 130, color: cfg.color, alpha: 0.85 });
    }
  }
  function updateFinisher(f, opponent) {
    const kind = f.finKind || f.data.beastFinisher;
    const cfg = BEAST_FINISHERS[kind];
    f.stateFrame++;
    if (kind === 'tsuper') { updateTigerAscent(f, opponent, cfg); return; }
    if (kind === 'saxe') {
      // Sumit's Mouse Somersault Axe (beast chain, 3rd input a kick): hop back a few steps, spring up and
      // forward into a forward somersault (aimed to come down just in front of the opponent), then the
      // axe kick: the heel whips down as he lands - one heavy hit with hit-stop (cfg.freeze), sparks and
      // knockback - then he steps out of it into his guard
      const fr = f.stateFrame;
      if (fr === 1) { f.finLand = 0; f.finAir = false; }
      if (fr < cfg.hopT) {
        if (fr === 1) { f.vy = cfg.hopVy; spawnDust(f.x, STAGE.groundY); }
        f.vx = -f.facing * cfg.hopVx;
      } else if (fr < cfg.su) {
        f.vx *= 0.5;
      } else {
        const t = fr - cfg.su;
        if (t === 0) {
          const dist = Math.abs(opponent.x - f.x);
          f.vy = cfg.leap;
          f.vx = f.facing * Math.max(0.5, Math.min(7, (dist - cfg.landGap) / cfg.airT));
          f.finSeg = 1;
          spawnDust(f.x, STAGE.groundY); spawnDust(f.x - f.facing * 16, STAGE.groundY);
          SoundFX.playAttackVoice(f.data.id, true, true);
          SoundFX.playFinisher('spin');
        }
        if (f.y < STAGE.groundY - 6) f.finAir = true;
        if (f.finAir && f.y >= STAGE.groundY) {
          f.finLand++;
          if (f.finLand === 1) {
            f.finSeg = 2; f.vx = f.facing * 1;
            spawnDust(f.x, STAGE.groundY); spawnDust(f.x + f.facing * 40, STAGE.groundY);
          }
          f.vx *= 0.6;
        }
        // the heel is live from the last stretch of the fall until a few frames after touchdown
        const live = (f.finAir && !f.finLand && f.vy > 2 && f.y > STAGE.groundY - 110) || (f.finLand > 0 && f.finLand <= cfg.slamT);
        if (live && !f.hasHitThisAttack && f.finHits < cfg.hits) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) {
            f.finHits++; f.finTick = fr;
            spawnHitSparks(f.x + f.facing * 110, f.y - 110, '#ffd23f', 18);
            shakeFrames = Math.max(shakeFrames, 9); shakeIntensity = Math.max(shakeIntensity, 6);
          }
        }
        if (f.finLand >= cfg.slamT + cfg.rec) endFinisher(f);
        else if (fr > 220) endFinisher(f);
      }
      return;
    }
    if (kind === 'fist') {
      // Sumit's Blazing Fist (human chain, 3rd input a punch): a hop back for runway, the fist ignites,
      // then a flaming forward lunge that lands up to 4 hits (one per `tick`; each holds both fighters
      // 0.2 s via cfg.freeze, hit or block); the 4th knocks them away. Damage: one total budget split
      // over the 4 hits (cfg.split)
      const fr = f.stateFrame;
      if (fr < cfg.hopT) {
        if (fr === 1) { f.vy = cfg.hopVy; spawnDust(f.x, STAGE.groundY); }
        f.vx = -f.facing * cfg.hopVx;
      } else if (fr < cfg.su) {
        f.vx *= 0.55;
        if (fr === cfg.hopT + 1) SoundFX.playFinisher('ignite');
      } else if (fr < cfg.su + cfg.act) {
        if (fr === cfg.su) {
          SoundFX.playAttackVoice(f.data.id, true, true);
          SoundFX.playFinisher('spin');
          spawnDust(f.x, STAGE.groundY);
        }
        // full speed until the first contact, then pressing in behind the punches
        f.vx = f.facing * (f.finHits >= cfg.hits ? 0.8 : f.finHits ? 2.4 : cfg.drive);
        if (f.hasHitThisAttack && f.finHits < cfg.hits && fr - f.finTick >= cfg.tick) f.hasHitThisAttack = false;
        if (!f.hasHitThisAttack && f.finHits < cfg.hits) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) {
            f.finHits++; f.finTick = fr; f.finSeg = f.finHits;
            spawnHitSparks(f.x + f.facing * 120, f.y - 150, '#ff9a3c', 14);
            shakeFrames = Math.max(shakeFrames, 5); shakeIntensity = Math.max(shakeIntensity, 3);
            SoundFX.playFinisher(f.finHits >= cfg.hits ? 'fireburst' : 'ignite');
          }
        }
      } else {
        f.vx *= 0.7;
      }
      if (fr >= cfg.su + cfg.act + cfg.rec && f.y >= STAGE.groundY) endFinisher(f);
      else if (fr > 200) endFinisher(f);
      return;
    }
    if (kind === 'maxfalcon') {
      // Ayasha's Maximum Falcon (Falcon beast chain, 3rd input a punch). While it runs f.y is her body
      // centre (the frames are centre-of-mass anchored), gravity is off and she can't be hit.
      // finSeg 0: shoot back to the wall-side start; 1-7: rush k - finLand 0 = the bounce leg to its
      // start point, 1 = the strike stroke straight through their body centre (the 7th stops short:
      // the heavy punch), 2 = hold after the 7th; 8: wings flare, brake, settle into the hover
      const fr = f.stateFrame;
      const sD = getFighterScale(opponent);
      const d = f.mfDir || f.facing;
      const L = STAGE.leftBound + 60, R = STAGE.rightBound - 60, TOP = STAGE.groundY - 420, LOW = STAGE.groundY - 45;
      const cx = opponent.x, cy = Math.min(STAGE.groundY - 60, opponent.y - cfg.bodyY * sD);
      const clampX = (x) => Math.max(L, Math.min(R, x)), clampY = (y) => Math.max(TOP, Math.min(LOW, y));
      const setLeg = (bx, by, speed) => {
        f.mfAx = f.x; f.mfAy = f.y; f.mfBx = clampX(bx); f.mfBy = clampY(by);
        f.finTick = 0; f.finDash = Math.max(4, Math.ceil(Math.hypot(f.mfBx - f.mfAx, f.mfBy - f.mfAy) / speed));
      };
      const legStep = (ease) => {
        f.finTick++;
        const t = Math.min(1, f.finTick / f.finDash), e = ease ? 1 - (1 - t) * (1 - t) : t;
        f.x = f.mfAx + (f.mfBx - f.mfAx) * e; f.y = f.mfAy + (f.mfBy - f.mfAy) * e;
        return t;
      };
      const startOf = (k) => { const s = cfg.starts[k - 1]; return [cx + d * s[0], cy + s[1]]; };
      const strike = (k) => {
        // straight through their body centre and on past it (7th: stop at punching distance)
        const [ax, ay] = [f.x, f.y];
        let ux = cx - ax, uy = cy - ay; const n = Math.hypot(ux, uy) || 1; ux /= n; uy /= n;
        f.facing = ux >= 0 ? 1 : -1;
        f.finLand = 1; f.hasHitThisAttack = false;
        // the 7th lands planted level with them: her talons on their ground line (the punch frame's
        // body centre sits cfg.footY above its feet), not hanging at their chest height
        if (k === 7) setLeg(cx - f.facing * 112 * getFighterScale(f), opponent.y - cfg.footY, cfg.rush * 0.9);
        else setLeg(cx + ux * cfg.over, cy + uy * cfg.over, cfg.rush);
        SoundFX.playFinisher('kickwhoosh');
      };
      f.noGravity = true; f.vx = 0; f.vy = 0;
      f.drillInvuln = 2;
      if (fr === 1) {
        f.mfDir = f.facing; f.finLand = 0; f.finAir = true;
        f.y -= 150;   // feet line -> body centre (she's a flier: one wingbeat up)
        // the first flight starts from the top corner of the screen behind her. The corner comes from
        // the camera's framing rule worked out on the sim state (the live camera differs between
        // desktop / portrait and must never steer the sim: online peers would drift apart)
        // (the camera always keeps ~260 px either side of both fighters, so "the corner" is that far
        // inside the frame: 600 px out, at the height that puts her wings at the top of the view)
        const wx = clampX(opponent.x - d * 600);
        const zoom = Math.max(VIEW.minZoom, Math.min(VIEW.maxZoom, STAGE.width / (Math.abs(wx - opponent.x) + 520)));
        const wy = STAGE.groundY - (STAGE.groundY - 70) / zoom + 150;
        setLeg(wx, wy, cfg.bounce * 0.6);
        SoundFX.playFinisher('spin');
        spawnDust(f.x, STAGE.groundY);
        return;
      }
      if (f.finSeg === 0) {
        if (legStep(true) >= 1) { f.finSeg = 1; strike(1); }
        return;
      }
      if (f.finSeg <= 7) {
        const k = f.finSeg;
        if (f.finLand === 0) {
          // bounce leg: ricochet off the edge to this rush's start point
          if (legStep(true) >= 1) strike(k);
          return;
        }
        if (f.finLand === 2) {
          if (++f.finTick >= 10) { f.finSeg = 8; f.finLand = 0; setLeg(f.x - f.facing * 40, STAGE.groundY - 180, 99); f.finDash = cfg.recT; }
          return;
        }
        const t = legStep(false);
        if (!f.hasHitThisAttack) {
          // live as she passes their body (the hitbox reaches ahead of her fist)
          const along = (cx - f.mfAx) * (f.mfBx - f.mfAx) + (cy - f.mfAy) * (f.mfBy - f.mfAy);
          const len2 = (f.mfBx - f.mfAx) ** 2 + (f.mfBy - f.mfAy) ** 2 || 1;
          const tc = Math.max(0, Math.min(1, along / len2));
          if (t >= tc - 0.18 && (k === 7 ? t >= 0.7 : t <= tc + 0.25)) {
            checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
            if (f.hasHitThisAttack) {
              f.finHits++;
              spawnHitSparks((f.x + cx) / 2, (f.y + cy) / 2, cfg.color, k === 7 ? 22 : 12);
              shakeFrames = Math.max(shakeFrames, k === 7 ? 18 : 6);
              shakeIntensity = Math.max(shakeIntensity, k === 7 ? 11 : 3.5);
              if (k === 7) {
                shockwaves.push({ x: cx, y: cy, r: 14, maxR: 170, color: '#fff2c0', alpha: 1 });
                shockwaves.push({ x: cx, y: cy, r: 6, maxR: 110, color: cfg.color, alpha: 0.9 });
              }
            }
          }
        }
        if (t >= 1) {
          if (k === 7) { f.finLand = 2; f.finTick = 0; }
          else { f.finSeg = k + 1; f.finLand = 0; const [sx, sy] = startOf(k + 1); setLeg(sx, sy, cfg.bounce); }
        }
        return;
      }
      // finSeg 8: wings flared, braking down into the hover; then back to her guard (feet on the line)
      if (legStep(true) >= 1 || fr > 900) {
        f.y = STAGE.groundY; f.noGravity = false; f.drillInvuln = 0; f.finAir = false;
        f.facing = opponent.x >= f.x ? 1 : -1;
        endFinisher(f);
      }
      return;
    }
    if (kind === 'fdive') {
      // Ayasha's Falcon Dive (human chain, 3rd input a kick). finSeg 0: crouch + leap up; 1: diagonal dive
      // at the opponent's chest (gravity off); 2: planted - 9 stomping kicks (one per `tick`, each holding
      // both fighters 0.1 s via cfg.freeze, hit or guard) sliding from their chest down to the floor, the
      // 9th knocking them down; 3: drop, ground impact, crouch, guard. Damage: one budget split over the 9
      const fr = f.stateFrame;
      const sA = getFighterScale(f), sD = getFighterScale(opponent);
      if (f.finSeg === 0) {
        if (fr < cfg.su) { f.vx = 0; if (fr === 1) { f.finLand = 0; f.finAir = false; } return; }
        if (fr === cfg.su) {
          // leap so the apex sits up-and-behind the chest point by the drop: the dive comes in at ~45 deg
          // (close in, that means springing back a little; far away, bounding forward)
          const rise = -cfg.leap / STAGE.gravity, apexY = f.y - (cfg.leap * cfg.leap) / (2 * STAGE.gravity);
          const drop = Math.max(60, opponent.y - cfg.hiY * sD - apexY);
          const apexX = opponent.x - f.facing * (cfg.hold * sA + drop);
          f.vy = cfg.leap; f.vx = Math.max(-cfg.leapVx, Math.min(cfg.leapVx * 2.4, ((apexX - f.x) * f.facing) / rise)) * f.facing;
          spawnDust(f.x, STAGE.groundY); spawnDust(f.x - f.facing * 16, STAGE.groundY);
          SoundFX.playFinisher('spin');
        }
        if ((f.vy || 0) >= -1 && fr > cfg.su + 4) { f.finSeg = 1; f.noGravity = true; SoundFX.playFinisher('kickwhoosh'); }
        return;
      }
      if (f.finSeg === 1) {
        // dive along the line to a point a leg's length short of their chest (never backwards / upwards)
        const tx = opponent.x - f.facing * cfg.hold * sA, ty = Math.min(STAGE.groundY, opponent.y - cfg.hiY * sD);
        let dx = (tx - f.x) * f.facing, dy = ty - f.y;
        if (dx < 20) dx = 20;
        if (dy < 30) dy = 30;
        const L = Math.hypot(dx, dy);
        f.vx = f.facing * (cfg.dive * dx) / L; f.vy = (cfg.dive * dy) / L;
        if (!f.hasHitThisAttack && f.y >= ty - 30) {   // the heel meets them at the chest, not on the way down
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) {
            f.finHits = 1; f.finTick = fr; f.finSeg = 2; f.vx = 0; f.vy = 0;
            spawnHitSparks(f.x + f.facing * 110 * sA, f.y - 20, cfg.color, 12);
            shakeFrames = Math.max(shakeFrames, 4); shakeIntensity = Math.max(shakeIntensity, 2.5);
          }
        }
        if (f.finSeg === 1 && f.y >= STAGE.groundY - 2) { f.finSeg = 3; f.noGravity = false; f.vy = 0; f.vx *= 0.3; }
        return;
      }
      if (f.finSeg === 2) {
        // planted on them: each kick a little lower, neck -> just above the thighs (cfg.hiY -> cfg.loY)
        const down = Math.min(1, (f.finHits - 1) / (cfg.hits - 1));
        const tx = opponent.x - f.facing * cfg.hold * sA;
        const ty = Math.min(STAGE.groundY, opponent.y - (cfg.hiY + (cfg.loY - cfg.hiY) * down) * sD);
        if (f.finHits < cfg.hits) { f.x += (tx - f.x) * 0.45; f.y += (ty - f.y) * 0.45; }   // the 9th launches them: stay put
        f.vx = 0; f.vy = 0;
        const since = fr - f.finTick;
        if (since >= cfg.tick) {
          if (f.finHits >= cfg.hits || opponent.state === 'ko' || since > cfg.tick + 10) {
            f.finSeg = 3; f.noGravity = false; f.vx = -f.facing * 1.2; f.vy = 1;
            if (f.finHits >= cfg.hits && cfg.flipVy) {
              // all nine landed: kick off them into a backflip, touching down a few steps back
              f.finAir = true; f.vy = cfg.flipVy; f.vx = -f.facing * cfg.flipVx; f.y = Math.min(f.y, STAGE.groundY - 1);
              SoundFX.playFinisher('spin');
            }
          } else {
            if (since === cfg.tick) { f.hasHitThisAttack = false; SoundFX.playFinisher('whiff'); }
            if (!f.hasHitThisAttack) {
              checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
              if (f.hasHitThisAttack) {
                f.finHits++; f.finTick = fr;
                spawnHitSparks(f.x + f.facing * 110 * sA, f.y - 20, cfg.color, f.finHits >= cfg.hits ? 18 : 9);
                shakeFrames = Math.max(shakeFrames, f.finHits >= cfg.hits ? 8 : 4);
                shakeIntensity = Math.max(shakeIntensity, f.finHits >= cfg.hits ? 5 : 2.5);
              }
            }
          }
        }
        return;
      }
      // finSeg 3: drop (or backflip, finAir) to the floor, impact, crouch, guard
      if (f.y >= STAGE.groundY) {
        f.vx *= f.finAir && !f.finLand ? 0.25 : 0.5;
        f.finLand = (f.finLand || 0) + 1;
        if (f.finLand === 1) { spawnDust(f.x, STAGE.groundY); spawnDust(f.x + f.facing * 30, STAGE.groundY); }
        if (f.finLand >= cfg.landT + cfg.rec) endFinisher(f);
      } else if (fr > 400) endFinisher(f);
      return;
    }
    if (kind === 'twister' || kind === 'moonflip') {
      // (also Ayasha's Moonrise Flip: same rising somersault, 4 kicks)
      // Sumit's Twister Rise (human chain, 3rd input a kick): a crouch, then he flips upside down and
      // rockets up spinning (slight forward drift), 3 hits on the way up (one per `tick`, each holding
      // both fighters 0.2 s, hit or block) that carry the opponent up with him; the 3rd knocks them away.
      // He rights himself on the way down and lands. One damage budget split over the 3 hits
      const fr = f.stateFrame;
      if (fr < cfg.su) {
        f.vx = 0;
        if (fr === 1) { f.finLand = 0; f.finAir = false; }
      } else {
        const rel = fr - cfg.su;
        if (rel === 0) {
          f.vy = cfg.rise; f.vx = f.facing * cfg.drive;
          spawnDust(f.x, STAGE.groundY); spawnDust(f.x + f.facing * 18, STAGE.groundY);
          SoundFX.playAttackVoice(f.data.id, true, true);
        }
        if (f.y < STAGE.groundY - 6) f.finAir = true;
        if (rel < cfg.act) {
          f.vx = f.facing * cfg.drive;
          if (rel % cfg.tick === 0) SoundFX.playFinisher('spin');
          if (f.hasHitThisAttack && f.finHits < cfg.hits && fr - f.finTick >= cfg.tick) f.hasHitThisAttack = false;
          if (!f.hasHitThisAttack && f.finHits < cfg.hits) {
            checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
            if (f.hasHitThisAttack) {
              f.finHits++; f.finTick = fr; f.finSeg = f.finHits;
              spawnHitSparks(f.x + f.facing * 50, f.y - 160, cfg.color || '#e8fbff', 12);
              shakeFrames = Math.max(shakeFrames, 5); shakeIntensity = Math.max(shakeIntensity, 3);
            }
          }
          // the opponent rides the spin up (just in front of / above him) until the last hit
          if (f.finHits > 0 && f.finHits < cfg.hits && opponent.state !== 'ko' && /knockdown|hitstun/.test(opponent.state)) {
            const tx = f.x + f.facing * 78, ty = Math.min(STAGE.groundY, f.y - 70);
            opponent.x += (tx - opponent.x) * 0.35; opponent.y += (ty - opponent.y) * 0.35;
            opponent.vx = f.vx; opponent.vy = f.vy;
          }
        } else {
          f.vx *= 0.9;
        }
        if (f.finAir && f.y >= STAGE.groundY) {
          f.vx *= 0.5;
          f.finLand = (f.finLand || 0) + 1;
          if (f.finLand === 1) spawnDust(f.x, STAGE.groundY);
          if (f.finLand >= cfg.rec) endFinisher(f);
        } else if (fr > 220) endFinisher(f);
      }
      return;
    }
    if (kind === 'tatsu') {
      // Hurricane Kick: a hop, 3 fast airborne spins (one kick per `tick`), each springing Vickey up and
      // forward with the opponent carried along in front of him (both rise on a diagonal), then a slow,
      // hovering full turn (`kickAt` - 3 ticks long) ending in the finisher kick that launches them away
      const fr = f.stateFrame;
      const rel = fr - cfg.su, spinEnd = 3 * cfg.tick;
      const carry = () => {
        // the juggled opponent rides the spin: held just in front of the kicking leg, rising with him
        if (f.finHits > 0 && opponent.state !== 'ko' && /knockdown|hitstun/.test(opponent.state)) {
          const tx = f.x + f.facing * 118, ty = Math.min(STAGE.groundY, f.y - 6);
          opponent.x += (tx - opponent.x) * 0.35; opponent.y += (ty - opponent.y) * 0.35;
          opponent.vx = f.vx; opponent.vy = f.vy;
        }
      };
      if (fr < cfg.su) {
        f.vx = f.finDash || 0;
      } else if (rel < spinEnd) {
        if (rel === 0) spawnDust(f.x, STAGE.groundY);
        f.vx = f.facing * cfg.drive;
        const seg = Math.floor(rel / cfg.tick);
        f.finSeg = seg;
        if (rel % cfg.tick === 0) {
          // one rotation: a diagonal spring up-and-forward, whoosh, kiai, ring of wind; re-arm
          f.vy = cfg.climbVy[seg];
          SoundFX.playFinisher('spin');
          if (f.data.id === 'vickey') SoundFX.playClip(seg === 2 ? 'vickey_tatsu_kick3' : 'vickey_tatsu_kick12', 1.1);
          f.hasHitThisAttack = false;
        }
        if (!f.hasHitThisAttack) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) { f.finHits++; f.finTick = fr; }
        }
        carry();
      } else if (rel < cfg.kickAt) {
        // the finisher turn: hovering, gliding forward, one slow full rotation the eye can follow
        if (rel === spinEnd) { f.hasHitThisAttack = true; SoundFX.playFinisher('spin'); }
        f.finSeg = 2;
        f.noGravity = true; f.vy = Math.min(0, f.vy * 0.5) - 0.6; f.vx = f.facing * 2.2;
        carry();
      } else if (rel < cfg.act) {
        f.noGravity = rel - cfg.kickAt < 4;
        if (rel - cfg.kickAt === 4) f.vy = 3;   // done: drop out of the hover
        if (rel === cfg.kickAt) {
          f.finSeg = 3; f.vy = 0; f.vx = f.facing * 3;
          SoundFX.playFinisher('spin');
          if (f.data.id === 'vickey') SoundFX.playClip('vickey_tatsu_final', 1.1);
          shockwaves.push({ x: f.x + f.facing * 80, y: f.y - 130, r: 18, maxR: 110, color: '#e8fbff', alpha: 0.35 });
          f.hasHitThisAttack = false;
        }
        if (!f.hasHitThisAttack) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) { f.finHits++; f.finTick = fr; }
        }
      } else {
        f.noGravity = false;
        f.vx *= 0.8;
      }
      if (fr >= cfg.su + cfg.act + cfg.rec && f.y >= STAGE.groundY) endFinisher(f);
      else if (fr > 170) endFinisher(f);
      return;
    }
    if (kind === 'tiger' || kind === 'btiger') {
      // Tiger Kick (Suwas, human & Monkey): run-up, then 3 hopping flying knees (one per `tick`). Each knee
      // drives the opponent back; the 3rd is the finisher. Recovery: follow-through, land, guard.
      const fr = f.stateFrame;
      if (fr < cfg.su) {
        f.vx = f.finDash || 0;
      } else if (fr < cfg.su + cfg.act) {
        const rel = fr - cfg.su;
        const seg = Math.min(2, Math.floor(rel / cfg.tick));
        const k = rel % cfg.tick;
        f.finSeg = seg;
        if (k === 0) {
          // spring into the next knee: whoosh, dust, re-arm (one hit per knee)
          f.vy = cfg.hop;
          f.vx = f.facing * cfg.drive;
          f.hasHitThisAttack = false;
          SoundFX.playFinisher('spin');
          spawnDust(f.x, STAGE.groundY);
        }
        // the knee is out from the rise to just past the apex of each hop
        if (!f.hasHitThisAttack && k >= cfg.kneeOn && k <= cfg.kneeOff) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) {
            f.finHits++; f.finTick = fr; f.vx = f.facing * 1.2;
            if (seg === 2) SoundFX.playAttackVoice(f.data.id, true, true);   // the last knee: a yell
          }
        }
      } else if (f.y >= STAGE.groundY) {
        f.vx *= 0.6;
      }
      if (fr >= cfg.su + cfg.act + cfg.rec && f.y >= STAGE.groundY) endFinisher(f);
      else if (fr > 160) endFinisher(f);
      return;
    }
    if (kind === 'zane' || kind === 'mdrill') {
      // (also Dinesh's Mole Burrow Drill: same plan, the body spinning like a drill)
      // Mandible Rush (Nirbhaya's Ant), phase-driven so the strikes always start on arrival:
      // launch -> dash (rocket forward) -> strike x5 (one per `tick`) -> lunge -> brake -> recover
      if (f.stateFrame === 1) { f.zPhase = 'launch'; f.zT = 0; }
      f.zT++;
      const ph = f.zPhase;
      const gap = Math.abs(opponent.x - f.x);
      if (ph === 'launch') {
        f.vx = 0;
        if (f.zT >= cfg.su) {
          f.zPhase = 'dash'; f.zT = 0;
          spawnDust(f.x, STAGE.groundY);
          spawnDust(f.x - f.facing * 26, STAGE.groundY);
          SoundFX.playFinisher('spin');
        }
      } else if (ph === 'dash') {
        f.vx = f.facing * cfg.dash;
        if (f.zT % 3 === 0) spawnDust(f.x - f.facing * 30, STAGE.groundY);
        checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
        if (f.hasHitThisAttack || gap < (cfg.hold || 100) * getFighterScale(f) || f.zT > 30) {
          if (f.hasHitThisAttack) f.finHits++;
          f.zPhase = 'strike'; f.zT = 0;
        }
      } else if (ph === 'strike') {
        // stay glued to them (they're rocked back a little by each strike)
        // (cfg.hold: a longer stand-off, so the claws - not the head - land on them)
        f.vx = (opponent.x - f.facing * (cfg.hold || 96) * getFighterScale(f) - f.x) * 0.5 + (opponent.vx || 0);
        if (f.zT % cfg.tick === 0) {
          if (f.finSeg >= cfg.hits - 1) {
            f.zPhase = 'lunge'; f.zT = 0; f.vx = f.facing * 7;
          } else {
            f.finSeg++;
            f.hasHitThisAttack = false;
            SoundFX.playFinisher(kind === 'mdrill' ? 'spin' : 'whiff');
          }
        }
        if (f.zPhase === 'strike' && !f.hasHitThisAttack) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) f.finHits++;
        }
      } else if (ph === 'lunge') {
        f.vx *= 0.9;
        if (f.zT >= 8) { f.zPhase = 'brake'; f.zT = 0; }
      } else if (ph === 'brake') {
        f.vx *= 0.82;
        if (f.zT % 3 === 0) spawnDust(f.x + f.facing * 20, STAGE.groundY);
        if (f.zT >= 12) { f.zPhase = 'recover'; f.zT = 0; f.vx = 0; }
      } else if (ph === 'recover') {
        f.vx = 0;
        if (f.zT >= cfg.rec) endFinisher(f);
      }
      if (f.stateFrame > 200) endFinisher(f);
      return;
    }
    if (kind === 'ascent' || kind === 'whirl' || kind === 'bloom' || kind === 'cyclone') {
      // (also Anita's Kangaroo Skyward Bloom / Outback Cyclone)
      // (also Sarin's Whirlwind Rush: 6 hopping rush kicks on the same frame plan)
      // Skyclaw Ascent (Sunil's Billaa): crouch, then 5 rising high kicks (one per `tick`, landing `hitAt`
      // in), each springing him higher; if the opponent is guarding he hangs at kick height instead of
      // climbing away, so all 5 still meet the guard. Then he drops and recovers on landing.
      const fr = f.stateFrame;
      if (fr === 1) { f.ascLand = 0; f.ascBlocked = false; }
      if (fr < cfg.su) {
        f.vx = f.finDash || 0;
      } else if (fr < cfg.su + cfg.act) {
        const rel = fr - cfg.su;
        const k = rel % cfg.tick;
        const seg = Math.min(cfg.hits - 1, Math.floor(rel / cfg.tick));
        f.finSeg = seg;
        f.vx = f.facing * (f.ascBlocked ? cfg.drive * 0.4 : cfg.drive);
        // cfg.hold: fly at them but stop a leg's length short (the foot lands, not the body)
        if (cfg.hold) f.vx = Math.max(-cfg.drive, Math.min(cfg.drive, (opponent.x - f.facing * cfg.hold * getFighterScale(f) - f.x) * 0.4 + (opponent.vx || 0)));
        if (k === 0) {
          f.vy = f.ascBlocked ? cfg.guardVy : cfg.climbVy[seg];
          f.hasHitThisAttack = true;
          if (seg === 0) spawnDust(f.x, STAGE.groundY);
        }
        if (k === cfg.hitAt) { f.hasHitThisAttack = false; SoundFX.playFinisher(kind === 'ascent' ? 'spin' : 'kickwhoosh'); }
        if (k >= cfg.hitAt && !f.hasHitThisAttack) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) f.finHits++;
        }
      } else {
        f.vx *= 0.92;
        if (f.y >= STAGE.groundY && f.vy >= 0) {
          if (!f.ascLand) spawnDust(f.x, STAGE.groundY);
          f.ascLand = (f.ascLand || 0) + 1;
          f.vx = 0;
          if (f.ascLand >= cfg.land) endFinisher(f);
        }
      }
      if (fr > 220) endFinisher(f);
      return;
    }
    if (kind === 'bbolt') {
      // Blood Bolt (Kedraj): step back, gather blood between the palms, thrust - the bolt flies
      const fr = f.stateFrame;
      const live = !simResimulating;
      if (fr === 1) f.facing = opponent.x >= f.x ? 1 : -1;
      if (!projectileStepBack(f, cfg, fr)) f.vx *= 0.5;
      const s = getFighterScale(f);
      if (fr >= cfg.prep && fr < cfg.thrust && fr % 4 === 0 && live) {
        spawnHitSparks(f.x + f.facing * 30 * s, f.y - 150 * s, fr % 8 ? '#ff2e4c' : '#5a0010', 3);
      }
      if (fr === cfg.thrust && live) {
        SoundFX.playFinisher('fireblast');
        shakeFrames = Math.max(shakeFrames, 6);
        shakeIntensity = Math.max(shakeIntensity, 3);
      }
      if (fr === cfg.fireAt) {
        f.pwActive = 1;
        f.pwKind = 'bbolt';
        f.pwPhase = 0;
        f.pwT = 0;
        f.pwDir = f.facing;
        f.pwX = f.x + f.facing * cfg.ballX * s;
      }
      if (fr > cfg.fireAt && fr < cfg.recoil) f.vx = -f.facing * 1.2;
      if (fr >= cfg.total) endFinisher(f);
      return;
    }
    if (kind === 'ndive') {
      // Night Dive (Kedraj): coil -> fly flat out at chest height -> one heavy hit -> land
      f.zT++;
      const ph = f.zPhase;
      if (ph === 'coil') {
        f.vx = 0;
        if (f.zT >= cfg.su) {
          f.zPhase = 'fly'; f.zT = 0;
          f.facing = opponent.x >= f.x ? 1 : -1;
          if (!simResimulating) { spawnDust(f.x, STAGE.groundY); spawnDust(f.x - f.facing * 26, STAGE.groundY); SoundFX.playFinisher('spin'); }
        }
      } else if (ph === 'fly') {
        f.vx = f.facing * cfg.dash;
        if (!simResimulating && f.zT % 4 === 0) spawnHitSparks(f.x - f.facing * 50, f.y - 150, '#5a0010', 2);
        checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
        const atWall = f.x <= STAGE.leftBound + 30 || f.x >= STAGE.rightBound - 30;
        if (f.hasHitThisAttack) { f.finHits++; f.zPhase = 'hit'; f.zT = 0; f.vx = f.facing * 4; }
        else if (f.zT >= cfg.act || atWall) { f.zPhase = 'land'; f.zT = 0; }
      } else if (ph === 'hit') {
        f.vx *= 0.8;
        if (f.zT >= 8) { f.zPhase = 'land'; f.zT = 0; }
      } else {
        f.vx *= 0.8;
        if (f.zT === 1 && !simResimulating) spawnDust(f.x + f.facing * 20, STAGE.groundY);
        if (f.zT >= cfg.rec) endFinisher(f);
      }
      if (f.stateFrame > 120) endFinisher(f);
      return;
    }
    if (kind === 'mist') {
      // Mist Step (Kedraj): dissolve -> gone (re-placed behind the opponent) -> re-form
      f.zT++;
      f.vx = 0;
      const ph = f.zPhase;
      if (!simResimulating && ph !== 'gone' && f.zT % 3 === 0) spawnHitSparks(f.x, f.y - 60 - (f.zT * 7) % 140, '#cdbdf0', 2);
      if (ph === 'vanish' && f.zT >= cfg.vanish) {
        f.zPhase = 'gone'; f.zT = 0;
        // behind them: the side away from where he stood (clamped inside the arena)
        const side = f.x <= opponent.x ? 1 : -1;
        let nx = opponent.x + side * cfg.behind;
        if (nx < STAGE.leftBound + 40 || nx > STAGE.rightBound - 40) nx = opponent.x - side * cfg.behind;   // no room behind: in front
        f.x = Math.max(STAGE.leftBound + 40, Math.min(STAGE.rightBound - 40, nx));
      } else if (ph === 'gone' && f.zT >= cfg.gone) {
        f.zPhase = 'form'; f.zT = 0;
        f.facing = opponent.x >= f.x ? 1 : -1;
        if (!simResimulating) shockwaves.push({ x: f.x, y: f.y - 120, r: 10, maxR: 90, color: cfg.color, alpha: 0.7 });
      } else if (ph === 'form' && f.zT >= cfg.form) endFinisher(f);
      if (f.stateFrame > 80) endFinisher(f);
      return;
    }
    if (kind === 'bite') {
      // Crimson Bite (Kedraj): lunge -> grab within reach (unblockable) -> bite x ticks, draining
      // health back -> shove them away. A miss whiffs
      f.zT++;
      const ph = f.zPhase;
      const s = getFighterScale(f);
      if (ph === 'lunge') {
        f.vx = f.facing * cfg.lunge;
        if (f.zT >= cfg.su) {
          const gap = Math.abs(opponent.x - f.x);
          const grabbable = gameMode === 'FIGHT' && gap < cfg.reach * s && Math.abs(opponent.y - f.y) < 40 &&
            opponent.state !== 'ko' && opponent.state !== 'knockdown' && opponent.state !== 'transform' &&
            !(opponent.sideEvade > 0) && !(opponent.drillInvuln > 0) && !(pendingKO && pendingKO.loser === opponent);
          f.vx = 0;
          if (grabbable) {
            f.zPhase = 'hold'; f.zT = 0;
            opponent.state = 'hitstun'; opponent.hitstunFrames = 6; opponent.vx = 0; opponent.vy = 0;
            if (!simResimulating) SoundFX.playImpact('punch', false);
          } else { f.zPhase = 'whiff'; f.zT = 0; }
        }
      } else if (ph === 'hold') {
        f.vx = 0;
        // keep them clamped in his hands
        opponent.state = 'hitstun';
        opponent.hitstunFrames = Math.max(opponent.hitstunFrames || 0, 6);
        opponent.x += (f.x + f.facing * 70 * s - opponent.x) * 0.5;
        opponent.vx = 0;
        const every = Math.floor(cfg.hold / cfg.ticks);
        if (f.zT % every === Math.floor(every / 2)) {
          const pwr = f.data.stats.power;
          let dmg = Math.max(2, Math.round((cfg.dmgTick[0] + pwr * cfg.dmgTick[1]) * formMultOf(f)));
          dmg = comboScaled(f, opponent, dmg);
          opponent.health = devHit(opponent, dmg);
          f.health = Math.min(f.maxHealth, f.health + Math.max(1, Math.round(dmg * cfg.heal)));
          opponent.hitFlash = 8;
          f.comboCount++;
          f.comboDisplayTimer = 75;
          if (f === p1) liveMatchScore += dmg * 10;
          fighterFreeze = Math.max(fighterFreeze, 8);
          if (!simResimulating) {
            const ix = opponent.x - f.facing * 6, iy = opponent.y - 205 * getFighterScale(opponent);
            SoundFX.playImpact('punch', false);
            SoundFX.playHitVoice(opponent.data.id, opponent.isBeast);
            spawnHitSparks(ix, iy, '#ff2e4c', 10);
            if (gameOptions.bloodGore) spawnBloodSpray(ix, iy, f.facing, 8);
            spawnFloatingText(opponent.x, opponent.y - 150, `-${dmg}`, '#e04f5f');
            spawnFloatingText(f.x, f.y - 175, `+${Math.max(1, Math.round(dmg * cfg.heal))}`, '#6fe08a');
          }
          if (opponent.health <= 0 && !pendingKO) { handleKO(f, opponent); f.zPhase = 'shove'; f.zT = 0; return; }
        }
        if (f.zT >= cfg.hold) {
          f.zPhase = 'shove'; f.zT = 0;
          opponent.state = 'knockdown';
          opponent.knockdownFrames = 70;
          opponent.launchFrames = 30;
          opponent.vx = f.facing * cfg.launchVx;
          opponent.vy = cfg.launchVy;
          if (!simResimulating) { SoundFX.playKick(); spawnDust(opponent.x, STAGE.groundY); }
        }
      } else if (ph === 'shove') {
        f.vx = 0;
        if (f.zT >= 16) endFinisher(f);
      } else {
        f.vx *= 0.7;
        if (f.zT >= cfg.whiff) endFinisher(f);
      }
      if (f.stateFrame > 140) endFinisher(f);
      return;
    }
    if (kind === 'sblaze') {
      // Sovereign Blaze (Adheesh): plant, gather the fire orb, double-palm thrust, the fireball flies
      const fr = f.stateFrame;
      const live = !simResimulating;
      if (fr === 1) f.facing = opponent.x >= f.x ? 1 : -1;
      if (!projectileStepBack(f, cfg, fr)) f.vx *= 0.5;
      const s = getFighterScale(f);
      if (fr === cfg.prep && live) SoundFX.playFinisher('fireburst');
      if (fr >= cfg.prep && fr < cfg.thrust && fr % 4 === 0 && live) {
        // embers sucked into the orb between his palms
        const ox = f.x + f.facing * -22 * s, oy = f.y - 148 * s;
        spawnHitSparks(ox, oy, fr < cfg.c1 ? '#ffb347' : '#fff1c2', fr < cfg.c1 ? 3 : 5);
      }
      if (fr === cfg.c2 && live) { shakeFrames = Math.max(shakeFrames, 6); shakeIntensity = Math.max(shakeIntensity, 2.5); }
      if (fr === cfg.thrust && live) {
        SoundFX.playFinisher('fireblast');
        shakeFrames = Math.max(shakeFrames, 10);
        shakeIntensity = Math.max(shakeIntensity, 5);
        const S3 = window.Stage3D;
        if (S3 && S3.isActive() && S3.flash) S3.flash(f.x + f.facing * cfg.ballX * s, f.y - cfg.ballY * s, '#ff8a2a', 1.1);
      }
      if (fr === cfg.fireAt) {
        // the fireball leaves his palms (its sprite stops being drawn in his hands here)
        f.pwActive = 1;
        f.pwKind = 'sblaze';
        f.pwPhase = 0;
        f.pwT = 0;
        f.pwDir = f.facing;
        f.pwX = f.x + f.facing * cfg.ballX * s;
      }
      if (fr > cfg.fireAt && fr < cfg.recoil) f.vx = -f.facing * 1.6;   // recoil of the release
      if (fr >= cfg.total) endFinisher(f);
      return;
    }
    if (kind === 'gsurge') {
      // Ground Surge (Dinesh): long step back, knee-slam the floor, launch the ground wave, recover
      const fr = f.stateFrame;
      if (fr === 1) f.facing = opponent.x >= f.x ? 1 : -1;
      if (!projectileStepBack(f, cfg, fr)) f.vx *= 0.5;
      if (fr === cfg.slamAt && !simResimulating) {
        SoundFX.playFinisher('fireburst');
        spawnDust(f.x + f.facing * 40, STAGE.groundY);
        spawnHitSparks(f.x + f.facing * 46, STAGE.groundY - 6, '#ffd36b', 12);
        shakeFrames = Math.max(shakeFrames, 8);
        shakeIntensity = Math.max(shakeIntensity, 4);
      }
      if (fr === cfg.fireAt) {
        f.pwActive = 1;
        f.pwKind = 'gsurge';
        f.pwPhase = 0;        // 0 travelling, 1 blasting
        f.pwT = 0;
        f.pwDir = f.facing;
        f.pwX = f.x + f.facing * 70;
        if (!simResimulating) SoundFX.playFinisher('fireblast');
      }
      if (fr >= cfg.total) endFinisher(f);
      return;
    }
    if (kind === 'volley') {
      // High Roller (Sarin's Gunslinger Rooster): steps back drawing both pistols, then one shot per
      // `tick` (fired `hitAt` in; the last, heavy shot after a held aim at `finalAt`). Each shot is
      // live until its tick ends, so it lands as soon as the opponent is in the line of fire
      const fr = f.stateFrame;
      const shotAt = cfg.su + (cfg.hits - 1) * cfg.tick;
      if (fr < cfg.su) {
        // crouch, then a backward hop of a few steps (drawing the pistols in the air), land, settle
        if (fr < cfg.hopAt) f.vx = 0;
        else if (fr === cfg.hopAt) {
          f.vx = -f.facing * cfg.back;
          f.vy = cfg.hopVy;
          f.volleyAir = true;
          if (!simResimulating) { spawnDust(f.x, STAGE.groundY); SoundFX.playFinisher('hop'); }
        } else if (f.volleyAir) {
          f.vx = -f.facing * cfg.back;
          if (f.y >= STAGE.groundY && f.vy >= 0) {
            f.volleyAir = false;
            f.volleyLand = fr;
            f.vx = -f.facing * cfg.back * 0.4;
            if (!simResimulating) { spawnDust(f.x, STAGE.groundY); spawnDust(f.x + f.facing * 20, STAGE.groundY); }
          }
        } else f.vx *= 0.6;
      } else if (fr < cfg.su + cfg.act) {
        const rel = fr - cfg.su;
        const seg = Math.min(cfg.hits - 1, Math.floor(rel / cfg.tick));
        f.volleyAir = false;
        const k = seg === cfg.hits - 1 ? fr - shotAt : rel % cfg.tick;
        const at = seg === cfg.hits - 1 ? cfg.finalAt : cfg.hitAt;
        f.finSeg = seg;
        f.vx = 0;
        f.facing = opponent.x >= f.x ? 1 : -1;
        if (k === 0) f.hasHitThisAttack = true;            // holstered between shots
        if (k === at) { f.hasHitThisAttack = false; fireShot(f, seg); }
        if (k >= at && !f.hasHitThisAttack) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) f.finHits++;
        }
      } else {
        f.vx *= 0.6;
        if (fr === cfg.su + cfg.act + 6) SoundFX.playFinisher('holster');
      }
      if (fr >= cfg.su + cfg.act + cfg.rec) endFinisher(f);
      return;
    }
    if (kind === 'kungfu' || kind === 'snare') {
      // (also Anita's Boot Snare: 4 chained kicks)
      // Kung Fu Combo (Beemal's monk): 5 strikes, one per `tick`, each landing `hitAt` frames in (after
      // its wind-up pose), creeping forward to stay on the opponent; the 5th is the power strike
      const fr = f.stateFrame;
      const holdAt = cfg.hold ? cfg.hold * getFighterScale(f) : 0;
      if (fr < cfg.su) {
        f.vx = f.finDash || 0;
        if (holdAt && Math.abs(opponent.x - f.x) <= holdAt) f.vx = 0;   // already at leg's length
      } else if (fr < cfg.su + cfg.act) {
        const rel = fr - cfg.su;
        const k = rel % cfg.tick;
        f.finSeg = Math.min(cfg.hits - 1, Math.floor(rel / cfg.tick));
        // cfg.hold: keep a leg's length away so the boots land on them (not the hips)
        f.vx = holdAt ? (opponent.x - f.facing * holdAt - f.x) * 0.4 + (opponent.vx || 0) : f.facing * cfg.drive;
        if (k === 0) f.hasHitThisAttack = true;            // disarmed through the wind-up
        if (k === cfg.hitAt) { f.hasHitThisAttack = false; SoundFX.playFinisher(kind === 'snare' ? 'kickwhoosh' : 'whiff'); }
        if (k >= cfg.hitAt && !f.hasHitThisAttack) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) f.finHits++;
        }
      } else {
        f.vx *= 0.6;
      }
      if (fr >= cfg.su + cfg.act + cfg.rec) endFinisher(f);
      return;
    }
    if (kind === 'slap') {
      // Hundred Palm Barrage (Dinesh's Ganesha): planted stance, 8 slaps (one per `tick`, re-armed),
      // creeping forward to stay on them; the 8th is the double-palm finisher
      const fr = f.stateFrame;
      if (fr < cfg.su) {
        f.vx = f.finDash || 0;
        if (cfg.hold && Math.abs(opponent.x - f.x) <= cfg.hold * getFighterScale(f)) f.vx = 0;   // already at arm's length
      } else if (fr < cfg.su + cfg.act) {
        const rel = fr - cfg.su;
        f.finSeg = Math.min(cfg.hits - 1, Math.floor(rel / cfg.tick));
        // cfg.hold: stay at arm's length (the palms land, the body never walks into them)
        f.vx = cfg.hold ? (opponent.x - f.facing * cfg.hold * getFighterScale(f) - f.x) * 0.4 + (opponent.vx || 0) : f.facing * cfg.drive;
        if (rel % cfg.tick === 0) {
          f.hasHitThisAttack = false;
          SoundFX.playFinisher('whiff');
        }
        if (!f.hasHitThisAttack) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) f.finHits++;
        }
      } else {
        f.vx *= 0.6;
      }
      if (fr >= cfg.su + cfg.act + cfg.rec) endFinisher(f);
      return;
    }
    if (kind === 'beak') {
      // Beak Rush (Krishna's Rooster), driven by phases so the pecks always start on arrival:
      //  crouch -> rise (flies BACK and UP to an apex about twice a fighter's height) -> aim (hangs,
      //  turning the beak onto the target) -> dive (a straight missile line at the opponent) ->
      //  peck (5 strikes, one per `tick`, 0.2 s freeze each) -> brake -> fall -> recover on landing
      if (f.stateFrame === 1) { f.beakPhase = 'crouch'; f.beakT = 0; f.beakAng = 0; }
      f.beakT++;
      const ph = f.beakPhase;
      const aimAt = () => ({ x: opponent.x - f.facing * 72, y: Math.min(opponent.y, STAGE.groundY) - 105 });
      if (ph === 'crouch') {
        f.vx = 0;
        if (f.beakT >= cfg.su) {
          f.beakPhase = 'rise'; f.beakT = 0; f.beakFrom = { x: f.x, y: f.y };
          spawnDust(f.x, STAGE.groundY);
          spawnDust(f.x + f.facing * 22, STAGE.groundY);
          SoundFX.playFinisher('hop');
        }
      } else if (ph === 'rise') {
        const p = Math.min(1, f.beakT / cfg.riseT), e = 1 - (1 - p) * (1 - p);
        const tx = f.beakFrom.x - f.facing * cfg.back, ty = STAGE.groundY - cfg.apex;
        f.vx = f.beakFrom.x + (tx - f.beakFrom.x) * e - f.x;
        f.vy = f.beakFrom.y + (ty - f.beakFrom.y) * e - f.y;
        if (p >= 1) { f.beakPhase = 'aim'; f.beakT = 0; }
      } else if (ph === 'aim') {
        f.vx = 0; f.vy = 0;
        f.facing = opponent.x >= f.x ? 1 : -1;
        const t = aimAt();
        f.beakAng = Math.atan2(t.y - (f.y - 120), Math.abs(t.x - f.x));
        if (f.beakT >= cfg.aimT) {
          f.beakPhase = 'dive'; f.beakT = 0; f.hasHitThisAttack = false; f.finSeg = 0;
          SoundFX.playFinisher('spin');
        }
      } else if (ph === 'dive') {
        const t = aimAt();
        const dx = t.x - f.x, dy = t.y - f.y, d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(cfg.dive, d);
        f.vx = (dx / d) * sp;
        f.vy = (dy / d) * sp;
        f.beakAng = Math.atan2(dy, Math.abs(dx));
        if (f.beakT % 3 === 0) spawnDust(f.x - f.facing * 40, f.y - 120);   // vapour trail
        checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
        if (f.hasHitThisAttack || d < 14 || f.beakT > 45) {
          if (f.hasHitThisAttack) f.finHits++;
          f.beakPhase = 'peck'; f.beakT = 0;
        }
      } else if (ph === 'peck') {
        const t = aimAt();
        const dx = t.x - f.x, dy = t.y - f.y, d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(cfg.rush, d);
        f.vx = (dx / d) * sp + (opponent.vx || 0) * 0.8;
        f.vy = (dy / d) * sp;
        f.beakAng *= 0.7;
        if (f.beakT % cfg.tick === 0) {
          if (f.finSeg >= cfg.hits - 1) {
            f.beakPhase = 'brake'; f.beakT = 0;
            f.vx = -f.facing * 3.2; f.vy = -3;
          } else {
            f.finSeg++;
            f.hasHitThisAttack = false;
            SoundFX.playFinisher('spin');
          }
        }
        if (f.beakPhase === 'peck' && !f.hasHitThisAttack) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) f.finHits++;
        }
      } else if (ph === 'brake') {
        if (f.beakT >= 8) { f.beakPhase = 'fall'; f.beakT = 0; }
      } else if (ph === 'fall') {
        if (f.y >= STAGE.groundY) {
          f.vx *= 0.6;
          f.finLand = (f.finLand || 0) + 1;
          if (f.finLand >= cfg.rec) endFinisher(f);
        }
      }
      if (f.stateFrame > 220) endFinisher(f);
      return;
    }
    if (kind === 'screw' || kind === 'blaze') {
      // Screw Upper (Suwas's Monkey) / Blazing Ascent (Beemal): coil, spring into a spinning
      // uppercut, hang in the rise for 5 hits (one per `tick`, each re-armed), then drop and recover
      const fr = f.stateFrame;
      const hitEnd = cfg.su + cfg.act;
      const blaze = kind === 'blaze';
      const S3 = window.Stage3D;
      const fi = f === p1 ? 0 : 1;
      if (blaze && fr === 1) {
        // the fist ignites: flame roar + his battle cry, fire coiling round him
        SoundFX.playFinisher('ignite');
        SoundFX.playClip('beemal_blaze', 1);
        if (S3 && S3.isActive() && S3.fireFx && !simResimulating) S3.fireFx('pillar', fi, 0, 0, (cfg.su + cfg.act + 10) / 80);
      }
      if (fr < cfg.su) {
        f.vx = f.finDash || 0;
      } else if (fr < hitEnd) {
        if (fr === cfg.su) {
          f.vy = cfg.leap;
          spawnDust(f.x, STAGE.groundY);
          spawnDust(f.x + f.facing * 20, STAGE.groundY);
          if (!blaze) SoundFX.playFinisher('cyclone');
        }
        f.vx = f.facing * cfg.drive;
        // hang in the vortex: cancel gravity (physics adds it back) and bleed off the rise
        f.vy = f.vy * 0.9 - STAGE.gravity;
        const rel = fr - cfg.su;
        const seg = Math.min(cfg.hits - 1, Math.floor(rel / cfg.tick));
        f.finSeg = seg;
        if (rel % cfg.tick === 0) {
          f.hasHitThisAttack = false;
          SoundFX.playFinisher(blaze ? 'whiff' : 'spin');
        }
        if (!f.hasHitThisAttack) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) { f.finHits++; f.finTick = fr; }
        }
      } else {
        f.vx *= f.y >= STAGE.groundY ? 0.6 : 0.9;
        const tw = tornadoes.find((t) => t.owner === f && !t.released);
        if (tw) tw.released = performance.now();
      }
      if (fr >= hitEnd + cfg.rec && f.y >= STAGE.groundY) endFinisher(f);
      else if (fr > 170) endFinisher(f);
      return;
    }
    if (kind === 'shoryu') {
      // Rising Dragon: invincible crouch -> leap; one hit from the rise through the peak;
      // vulnerable while falling and through the landing recovery
      const fr = f.stateFrame;
      if (fr < cfg.su) {
        f.vx = f.finDash || 0;
      } else if (fr === cfg.su) {
        f.vy = cfg.leap;
        f.vx = f.facing * cfg.drive;
        spawnDust(f.x, STAGE.groundY);
        spawnDust(f.x - f.facing * 20, STAGE.groundY);
        SoundFX.playFinisher('spin');
      }
      if (fr >= cfg.su && fr < cfg.su + cfg.act && !f.hasHitThisAttack) checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
      if (fr > cfg.su + 2 && f.y >= STAGE.groundY) {
        f.vx *= 0.5;
        f.finLand = (f.finLand || 0) + 1;
        if (f.finLand >= cfg.rec) endFinisher(f);
      } else if (fr > 140) endFinisher(f);
      return;
    }
    if (kind === 'slam') {
      if (!f.slamLanded) {
        if (f.stateFrame > 3 && f.y >= STAGE.groundY) {
          // CRASH: ground shockwave, dust ring, heavy camera shake - the hit window opens now
          f.slamLanded = true;
          f.slamFrame = 0;
          f.vx = 0;
          const gx = f.x + f.facing * 60;
          shockwaves.push({ x: gx, y: STAGE.groundY - 8, r: 12, maxR: 190, color: cfg.color, alpha: 0.95 });
          shockwaves.push({ x: gx, y: STAGE.groundY - 8, r: 6, maxR: 120, color: '#fff1d6', alpha: 0.8 });
          for (let i = -3; i <= 3; i++) spawnDust(gx + i * 34, STAGE.groundY);
          shakeFrames = Math.max(shakeFrames, 18);
          shakeIntensity = Math.max(shakeIntensity, 11);
          SoundFX.playFinisher('slam');
        } else if (f.stateFrame > 200) {
          endFinisher(f);
        }
        return;
      }
      f.slamFrame++;
      if (!f.hasHitThisAttack && f.slamFrame <= cfg.act) {
        checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
        if (f.hasHitThisAttack) f.finHits++;
      }
      // connected (hit or guard) and slams left: belly-bounce up off them and crash down again
      if (f.hasHitThisAttack && f.finHits < cfg.hits && f.slamFrame >= 7 && opponent.state !== 'ko') {
        f.slamLanded = false;
        f.hasHitThisAttack = false;
        f.finSeg = f.finHits;
        f.vy = cfg.bounceVy;
        f.vx = f.facing * Math.max(0.8, Math.min(3, (Math.abs(opponent.x - f.x) - 40) / 22));
        spawnDust(f.x, STAGE.groundY);
        SoundFX.playFinisher('hop');
        return;
      }
      if (f.slamFrame >= cfg.act + cfg.rec) endFinisher(f);
      return;
    }
    if (kind === 'hishou') {
      // Soaring Kick: spring, fast diagonal flight with the leg locked out; one hit, then a rebound
      const fr = f.stateFrame;
      if (fr < cfg.su) {
        f.vx = f.finDash || 0;
      } else if (fr === cfg.su) {
        f.vy = cfg.hop;
        f.vx = f.facing * cfg.drive;
        spawnDust(f.x, STAGE.groundY);
        spawnDust(f.x - f.facing * 22, STAGE.groundY);
        SoundFX.playFinisher('spin');
      }
      if (f.finSeg === 1) {
        // planted on the chest: hover so the extended heel sits on their sternum, re-kicking every `tick`
        const sA = getFighterScale(f), sD = getFighterScale(opponent);
        const tx = opponent.x - f.facing * (182 * sA - 30 * sD);
        const ty = Math.min(STAGE.groundY - 20, opponent.y - (172 * sD - 105 * sA));
        f.x += (tx - f.x) * 0.45;
        f.y += (ty - f.y) * 0.45;
        f.vx = 0; f.vy = 0;
        const since = fr - f.finTick;
        if (since >= cfg.tick) {
          if (f.finHits >= cfg.hits || opponent.state === 'ko' || since > cfg.tick + 10) {
            // done (or they slipped away): push off the chest and drop
            f.finSeg = 2; f.noGravity = false;
            f.vx = -f.facing * 2.6; f.vy = -3.5;
          } else {
            if (since === cfg.tick) { f.hasHitThisAttack = false; SoundFX.playFinisher('whiff'); }
            if (!f.hasHitThisAttack) {
              checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
              if (f.hasHitThisAttack) { f.finHits++; f.finTick = fr; }
            }
          }
        }
        return;
      }
      if (fr >= cfg.su && f.finSeg === 0 && !f.hasHitThisAttack && f.y < STAGE.groundY) {
        checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
        if (f.hasHitThisAttack) {
          f.finHits++;
          f.finTick = fr;
          if (f.finHits < cfg.hits && opponent.state !== 'ko') { f.finSeg = 1; f.noGravity = true; f.vx = 0; f.vy = 0; }
          else { f.finSeg = 2; f.vx = -f.facing * 2.6; f.vy = Math.min(f.vy, -3.5); }
        }
      }
      if (fr > cfg.su + 2 && f.y >= STAGE.groundY) {
        f.vx *= 0.5;
        f.finLand = (f.finLand || 0) + 1;
        if (f.finLand >= cfg.rec) endFinisher(f);
      } else if (fr > 220) { f.noGravity = false; endFinisher(f); }
      return;
    }
    if (kind === 'rise' || kind === 'tornado') {
      // Rising Scrape Up / Tornado Claw: leap at the end of the coil, flurry of rising claws during the ascent
      if (f.stateFrame < cfg.su) {
        f.vx = f.finDash || 0;
      } else if (f.stateFrame === cfg.su) {
        f.vy = cfg.leap;
        f.vx = f.facing * cfg.drive;
        spawnDust(f.x, STAGE.groundY);
        spawnDust(f.x - f.facing * 20, STAGE.groundY);
        SoundFX.playFinisher('spin');
      }
      const activeR = f.stateFrame >= cfg.su && f.stateFrame < cfg.su + cfg.act;
      if (activeR) {
        if (f.hasHitThisAttack && f.finHits < cfg.hits && f.stateFrame - f.finTick >= cfg.tick) f.hasHitThisAttack = false;
        if (!f.hasHitThisAttack && f.finHits < cfg.hits) {
          checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
          if (f.hasHitThisAttack) { f.finHits++; f.finTick = f.stateFrame; }
        }
      }
      if (f.stateFrame > cfg.su + 2 && f.y >= STAGE.groundY) {
        f.vx *= 0.5;
        f.finLand = (f.finLand || 0) + 1;
        if (f.finLand >= cfg.rec) endFinisher(f);
      } else if (f.stateFrame > 120) endFinisher(f);
      return;
    }
    // crescent kick: drive forward through the active spin, re-arming every `tick` frames
    const active = f.stateFrame >= cfg.su && f.stateFrame < cfg.su + cfg.act;
    if (f.stateFrame < cfg.su) {
      f.vx = f.finDash || 0;
    } else if (active) {
      f.vx = f.facing * cfg.drive;
      if (f.hasHitThisAttack && f.finHits < cfg.hits && f.stateFrame - f.finTick >= cfg.tick) f.hasHitThisAttack = false;
      if (!f.hasHitThisAttack && f.finHits < cfg.hits) {
        checkAttackHit(f, opponent, getAttackSpec(f, 'finisher'));
        if (f.hasHitThisAttack) {
          f.finHits++;
          f.finTick = f.stateFrame;
        }
      }
    } else if (f.stateFrame >= cfg.su + cfg.act) {
      f.vx *= 0.7;
    }
    if (f.stateFrame >= cfg.su + cfg.act + cfg.rec) endFinisher(f);
  }
  function startDrillTalon(f, opponent) {
    f.state = 'drill_up';
    f.stateFrame = 0;
    f.noGravity = true;
    f.drillInvuln = DRILL.up + DRILL.hang + 4;
    f.facing = opponent.x >= f.x ? 1 : -1;
    f.vx = -f.facing * 2.2;
    f.vy = -24;
    f.hasHitThisAttack = true;
    f.drillHits = 0;
    f.drillGrind = false;
    f.beeQueued = null;
    f.comboQueued = false;
    SoundFX.playDrillTalon('launch');
    spawnDust(f.x, STAGE.groundY);
    spawnDust(f.x - 16, STAGE.groundY);
    spawnDust(f.x + 16, STAGE.groundY);
    shockwaves.push({ x: f.x, y: STAGE.groundY - 12, r: 8, maxR: 72, color: '#ffd23f', alpha: 0.85 });
    spawnFloatingText(f.x, f.y - 190, 'DRILL TALON!', '#ffd23f');
  }
  function endDrillTalon(f, bounce) {
    f.state = 'drill_land';
    f.stateFrame = 0;
    f.noGravity = false;
    f.drillGrind = false;
    f.vy = bounce ? -7 : -4;
    f.vx = -f.facing * (bounce ? 4 : 2.5);
    f.drillInvuln = 10;
    if (!bounce) {
      spawnDust(f.x, STAGE.groundY);
      spawnDust(f.x + f.facing * 20, STAGE.groundY);
      shakeFrames = Math.max(shakeFrames, 6);
      shakeIntensity = Math.max(shakeIntensity, 4);
    }
  }
  // Starts a normal strike - or, for the Bee's 3rd chained attack, the Drill Talon
  function beginAttack(f, type, grounded, opponent) {
    const ct = chainType(f);
    f.chainStep = 0;
    if (ct && grounded && !/^low_/.test(type)) {
      // (a crouching strike can't fire the special either)
      // f.beeChain counts CONFIRMED contacts (hit or block) inside the chain window - it is raised in
      // checkAttackHit, never here. Two connected strikes + this 3rd input = the finisher; whiffs
      // reset it, so swinging at air can never bank a raw finisher.
      f.beeChainTimer = 0;
      const br = ct === 'human' ? f.data.humanChain : ct === 'branch' ? f.data.beastChain : null;
      // branching chain: the 3rd input decides the finisher (kick vs punch); a branch left empty
      // (Beemal's human kick) means that 3rd strike is just a normal strike and the chain restarts
      const brKind = br ? (/kick/.test(type) ? br.kick : br.punch) : null;
      if ((f.beeChain || 0) >= 2 && (!br || brKind)) {
        f.beeChain = 0;
        if (ct === 'drill') startDrillTalon(f, opponent);
        else if (br) startFinisher(f, opponent, brKind);
        else startFinisher(f, opponent);
        return;
      }
      if ((f.beeChain || 0) >= 2) f.beeChain = 0;
      if (br && projectileBranch(br)) {
        // projectile chain: punches count as they are thrown (no contact needed); a kick breaks it
        if (type === 'punch') { f.beeChain = (f.beeChain || 0) + 1; f.beeChainTimer = CHAIN_WINDOW; }
        else f.beeChain = 0;
      }
      f.chainStep = (f.beeChain || 0) + 1;   // 1 -> strike_1 pose, 2 -> strike_2 pose
    }
    f.state = type;
    f.stateFrame = 0;
    f.airAtk = !grounded;   // a jump attack keeps its overhead properties until it ends (even after landing)
    f.hasHitThisAttack = false;
    f.comboQueued = false;
    f.beeQueued = null;
    if (grounded) f.vx *= 0.2;
    const isKick = type === 'kick' || type === 'low_kick';
    if (isKick) SoundFX.playKick();
    else SoundFX.playPunch();
    SoundFX.playAttackVoice(f.data.id, f.isBeast, isKick);
  }
  function updateDrillTalon(f, opponent) {
    f.stateFrame++;
    if (f.state === 'drill_up') {
      if (f.stateFrame <= DRILL.up) {
        const p = f.stateFrame / DRILL.up;
        f.vy = -24 * (1 - p) * (1 - p) - 0.4;
        f.vx = -f.facing * 2.2 * (1 - p);
      } else if (f.stateFrame <= DRILL.up + DRILL.hang) {
        f.vx = 0;                                   // anticipation hang at the apex
        f.vy = 0;
        f.facing = opponent.x >= f.x ? 1 : -1;
      } else {
        // rocket down at the opponent's current position
        f.facing = opponent.x >= f.x ? 1 : -1;
        const dx = opponent.x - f.x - f.facing * 20;
        const dy = STAGE.groundY - f.y;
        const len = Math.hypot(dx, dy) || 1;
        f.vx = (dx / len) * DRILL.speed;
        f.vy = Math.max(6, (dy / len) * DRILL.speed);
        f.state = 'drill_dive';
        f.stateFrame = 0;
        f.drillHits = 0;
        f.drillTick = -99;
        f.hasHitThisAttack = false;
        SoundFX.playDrillTalon('dive');
      }
      return;
    }
    if (f.state === 'drill_dive') {
      if (f.hasHitThisAttack && f.drillHits < DRILL.hits && f.stateFrame - f.drillTick >= DRILL.tick) {
        f.hasHitThisAttack = false;                // multi-hit: re-arm every few frames
      }
      if (!f.hasHitThisAttack && f.drillHits < DRILL.hits) {
        checkAttackHit(f, opponent, getAttackSpec(f, 'drill_dive'));
        if (f.hasHitThisAttack) {
          f.drillHits++;
          f.drillTick = f.stateFrame;
          if (!f.drillGrind) {
            // bore into the target: slow right down so the rest of the hits grind through
            f.drillGrind = true;
            f.vx *= 0.16;
            f.vy *= 0.16;
          }
          if (f.drillHits >= DRILL.hits || opponent.state === 'ko' || opponent.state === 'block') {
            endDrillTalon(f, true);
            return;
          }
        }
      }
      if (f.y >= STAGE.groundY - 0.5 && f.stateFrame > 1) {
        endDrillTalon(f, false);
        return;
      }
      if (f.stateFrame > 70) endDrillTalon(f, false);
      return;
    }
    if (f.state === 'drill_land') {
      if (f.y >= STAGE.groundY - 0.5 && f.stateFrame > 2) f.vx *= 0.72;
      if (f.stateFrame >= DRILL.land && f.y >= STAGE.groundY - 0.5) {
        f.state = 'idle';
        f.stateFrame = 0;
        f.vx = 0;
      }
    }
  }

  // Normal strikes reach as far as the fist / foot is drawn (SHEET_REACH, measured from the sprites);
  // the hitbox starts 20 px (x scale) ahead of the body, so the range is the rest of that reach
  // (jump attacks use the jump_punch / jump_kick poses' reach)
  const REACH_IDX = { punch: 0, kick: 1, low_punch: 2, low_kick: 3 };
  function strikeRange(fighter, type, base) {
    if (typeof SHEET_REACH === 'undefined') return base;
    const r = SHEET_REACH[fighter.data.id];
    const v = r && r[fighter.isBeast ? 'beast' : 'human'];
    const idx = fighter.airAtk ? (type === 'kick' ? 5 : type === 'punch' ? 4 : -1) : REACH_IDX[type];
    if (!v || idx < 0 || !v[idx]) return base;
    return Math.max(base, v[idx] - 20 * getFighterScale(fighter));
  }

  // damage multiplier of a fighter's current form (a fighter without a beast form - Kedraj - hits
  // at his own constant multiplier)
  function formMultOf(f) {
    // the secret boss (CPU, Arcade's secret stage) hits harder than anyone
    if (f.data.noBeast) return (f.data.formMult || 0.6) * (f.isCPU && f === p2 && secretBossStage() ? 1.35 : 1);
    return f.isBeast ? 1.45 : 0.3;
  }

  function getAttackSpec(fighter, type) {
    const pwr = fighter.data.stats.power;
    const rng = fighter.data.stats.range;
    // Human form deals 30% damage; Beast form unleashes full 1.45x power
    const formMult = formMultOf(fighter);

    if (type === 'finisher') {
      const kind = fighter.finKind || fighter.data.beastFinisher;
      const cfg = BEAST_FINISHERS[kind];
      // Hurricane Kick: the 4th rotation is the finisher kick whatever connected before it
      const final = kind === 'tatsu' ? (fighter.finSeg || 0) >= 3 : kind === 'tiger' || kind === 'btiger' ? (fighter.finSeg || 0) >= 2 : kind === 'screw' || kind === 'blaze' || kind === 'beak' ? (fighter.finSeg || 0) >= 4 : kind === 'slap' ? (fighter.finSeg || 0) >= 7 : kind === 'zane' || kind === 'mdrill' || kind === 'kungfu' || kind === 'ascent' ? (fighter.finSeg || 0) >= 4 : kind === 'whirl' ? (fighter.finSeg || 0) >= 5 : kind === 'snare' ? (fighter.finSeg || 0) >= 3 : kind === 'bloom' ? (fighter.finSeg || 0) >= 4 : kind === 'cyclone' ? (fighter.finSeg || 0) >= 2 : kind === 'volley' ? (fighter.finSeg || 0) >= 7 : kind === 'maxfalcon' || kind === 'tsuper' ? (fighter.finSeg || 0) >= 7 : (fighter.finHits || 0) >= cfg.hits - 1;
      // (a config without one of the two - a projectile special - falls back to the other / its dmg)
      const d = (final ? cfg.dmgFinal : cfg.dmgTick) || cfg.dmgFinal || cfg.dmgTick || cfg.dmg || [0, 0];
      let damage = Math.max(2, Math.round((d[0] + pwr * d[1]) * formMult));
      if (cfg.split) {
        // a single big hit split over `hits` connecting strikes: the shares always add up to the old total
        const total = Math.max(2, Math.round((cfg.dmgFinal[0] + pwr * cfg.dmgFinal[1]) * formMult));
        // (Maximum Falcon: the share follows the rush, so a whiffed rush never shifts the 40% finale)
        const i = Math.min(cfg.hits - 1, kind === 'maxfalcon' || kind === 'tsuper' ? Math.max(0, (fighter.finSeg || 1) - 1) : fighter.finHits || 0);
        if (cfg.splitW) {
          // weighted shares (splitW), still adding up to the total
          const W = cfg.splitW, sum = W.reduce((a, b) => a + b, 0);
          let c0 = 0; for (let k = 0; k < i; k++) c0 += W[k];
          damage = Math.round((total * (c0 + W[i])) / sum) - Math.round((total * c0) / sum);
        } else damage = Math.round((total * (i + 1)) / cfg.hits) - Math.round((total * i) / cfg.hits);
      }
      return {
        startup: cfg.su,
        active: cfg.act,
        recovery: cfg.rec,
        damage,
        range: cfg.range,
        height: cfg.height,
        knockback: final ? 6 : cfg.tickKb != null ? cfg.tickKb : 3,
        hitstun: final ? 40 : cfg.holdStun || 20,
        heavy: final,
        finisher: final,
        multi: cfg.hits > 1,
        launch: final ? cfg : null,
        slam: kind === 'slam',
        rise: kind === 'rise' || kind === 'tornado',
        tatsu: kind === 'tatsu',
        tatsuStep: fighter.finSeg || 0,
        tiger: kind === 'tiger' || kind === 'btiger',
        screw: kind === 'screw',
        blaze: kind === 'blaze',
        beak: kind === 'beak',
        slap: kind === 'slap',
        zane: kind === 'zane' || kind === 'mdrill',
        mdrill: kind === 'mdrill',
        kungfu: kind === 'kungfu' || kind === 'snare',
        ascent: kind === 'ascent' || kind === 'whirl' || kind === 'bloom' || kind === 'cyclone',
        whirl: kind === 'whirl',
        volley: kind === 'volley',
        tsuper: kind === 'tsuper',
        freeze: cfg.freeze || 0,   // fighter-only freeze per connecting hit (sim frames)
        kind,
        color: cfg.color
      };
    }

    if (type === 'drill_dive') {
      // Drill Talon: multi-hit spinning dive (each tick re-arms; the last tick is the finisher)
      const finisher = (fighter.drillHits || 0) >= DRILL.hits - 1;
      return {
        startup: 0,
        active: 999,
        recovery: 0,
        damage: Math.max(2, Math.round((finisher ? 7 + pwr * 0.7 : 3 + pwr * 0.3) * formMult)),
        range: 96,
        height: 110,
        knockback: finisher ? 13 : 2.5,
        hitstun: finisher ? 34 : 18,
        heavy: finisher,
        drill: true,
        finisher
      };
    }

    if (type === 'punch') {
      return {
        startup: 6,
        active: 6,
        recovery: 10,
        damage: Math.max(1, Math.round((5 + pwr * 0.55) * formMult)),
        range: strikeRange(fighter, 'punch', 64 + rng * 4.5),
        height: 54,
        knockback: 4.5,
        hitstun: 16,
        heavy: false
      };
    }
    if (type === 'low_punch') {
      return {
        startup: 5,
        active: 5,
        recovery: 8,
        damage: Math.max(1, Math.round((4 + pwr * 0.45) * formMult)),
        range: strikeRange(fighter, 'low_punch', 60 + rng * 4.2),
        height: 44,
        knockback: 3.5,
        hitstun: 14,
        heavy: false
      };
    }
    if (type === 'low_kick') {
      return {
        startup: 8,
        active: 8,
        recovery: 13,
        damage: Math.max(2, Math.round((8 + pwr * 0.85) * formMult)),
        range: strikeRange(fighter, 'low_kick', 86 + rng * 5.4),
        height: 48,
        knockback: fighter.data.id === 'munna' ? 9.5 : 7.5,
        hitstun: 22,
        heavy: true
      };
    }
    return {
      startup: 10,
      active: 8,
      recovery: 14,
      damage: Math.max(2, Math.round((9 + pwr * 0.95) * formMult)),
      range: strikeRange(fighter, 'kick', 82 + rng * 5.2),
      height: 64,
      knockback: fighter.data.id === 'munna' ? 10.5 : 8.0,
      hitstun: 24,
      heavy: true
    };
  }

  function applyTransformKnockback(fighter, opponent) {
    const dir = opponent.x >= fighter.x ? 1 : -1;
    opponent.health = devHit(opponent, 6, true);
    // Beast eruption: ~10x the old shove - the victim is launched clear across the arena
    // (low air drag while launched; the camera zooms out to keep both fighters framed)
    opponent.vx = dir * 52;
    opponent.vy = -12;
    opponent.launchFrames = 150;
    opponent.state = 'knockdown';
    opponent.knockdownFrames = 150;
    shakeFrames = Math.max(shakeFrames, 22);
    shakeIntensity = Math.max(shakeIntensity, 10);
    opponent.hitFlash = 6;
    SoundFX.playHit(false);
    spawnHitSparks(opponent.x, opponent.y - 64, '#c99a3b', 12);
    shockwaves.push({
      x: (fighter.x + opponent.x) / 2,
      y: opponent.y - 64,
      r: 10,
      maxR: 68,
      color: fighter.data.palette.accent,
      alpha: 0.9
    });
  }

  let koSlowMoTimer = 0;
  let pendingKO = null;

  function triggerTransform(fighter, opponent) {
    if (fighter.isBeast || fighter.beastGauge < 50) return;
    fighter.isBeast = true;
    rumbleFor(fighter, 'beast');
    fighter.beastDrainRate = Math.max(0.04, fighter.beastGauge / 1200); // full bar lasts ~15s at 80Hz (was ~7.5s)
    fighter.state = 'transform';
    fighter.stateFrame = 0;
    fighter.vx = 0;
    if (!simResimulating) {
      SoundFX.playTransform(fighter.data.id);
      showBeastActivateBanner(fighter.data, fighter === p2);
    }
    shakeFrames = 15;
    shakeIntensity = 7;

    shockwaves.push({
      x: fighter.x,
      y: fighter.y - 64,
      r: 18,
      maxR: 135,
      color: fighter.data.palette.accent,
      alpha: 1
    });

    spawnFloatingText(
      fighter.x,
      fighter.y - 125,
      `BEAST: ${fighter.data.beastName.toUpperCase()}!`,
      fighter.data.palette.accent
    );

    // Short-range shockwave hit (close / touching range)
    const dist = Math.abs(fighter.x - opponent.x);
    if (
      dist < 170 &&
      Math.abs(fighter.y - opponent.y) < 90 &&
      opponent.state !== 'ko' &&
      opponent.state !== 'transform' &&
      opponent.state !== 'knockdown'
    ) {
      applyTransformKnockback(fighter, opponent);
    }
  }

  function updateFighterInput(f, opponent) {
    if (f.sideEvade > 0) f.sideEvade--;
    if (f.sideBurst > 0) f.sideBurst--;
    if (pendingKO && pendingKO.loser === f) return;
    if (f.drillInvuln > 0) f.drillInvuln--;
    // Final Boss (Vickey at Stage 10): the beast meter keeps refilling (~5 per second)
    if (f.isCPU && !versusMode && bossStage() && !f.isBeast && f.state !== 'ko') f.beastGauge = Math.min(100, f.beastGauge + (arcadeStage === ARCADE_SECRET ? 0.1 : 0.06));
    if (f.state === 'ko' || f.state === 'victory') return;
    if (f.state === 'drill_up' || f.state === 'drill_dive' || f.state === 'drill_land') {
      updateDrillTalon(f, opponent);
      return;
    }
    if (f.state === 'finisher') {
      updateFinisher(f, opponent);
      return;
    }
    if (f.beeChainTimer > 0) {
      f.beeChainTimer--;
      if (f.beeChainTimer <= 0) f.beeChain = 0;
    }

    if (f.state === 'knockdown') {
      f.knockdownFrames = (f.knockdownFrames || 0) - 1;
      if (f.knockdownFrames <= 0) { f.state = 'idle'; f.facing = opponent.x >= f.x ? 1 : -1; }
      return;
    }
    if (f.state === 'hitstun') {
      f.beeChain = 0;
      f.chainStep = 0;
      f.hitstunFrames--;
      if (f.hitstunFrames <= 0) { f.state = 'idle'; f.facing = opponent.x >= f.x ? 1 : -1; }
      return;
    }
    if (f.state === 'transform') {
      f.stateFrame++;
      if (
        opponent &&
        opponent.state !== 'ko' &&
        opponent.state !== 'transform' &&
        opponent.state !== 'hitstun' &&
        opponent.state !== 'knockdown' &&
        Math.abs(f.x - opponent.x) < 76 &&
        Math.abs(f.y - opponent.y) < 105
      ) {
        applyTransformKnockback(f, opponent);
      }
      if (f.stateFrame >= 120) f.state = 'idle';
      return;
    }

    if (
      f.state === 'punch' ||
      f.state === 'kick' ||
      f.state === 'low_punch' ||
      f.state === 'low_kick'
    ) {
      const spec = getAttackSpec(f, f.state);
      f.stateFrame++;
      // the opponent crossed over (jumped over / was jumped over) mid-strike: turn and keep swinging at them
      // (a few px of dead zone so two fighters stacked on the same spot don't flicker)
      if (Math.abs(opponent.x - f.x) > 12) f.facing = opponent.x >= f.x ? 1 : -1;

      if (
        !f.hasHitThisAttack &&
        f.stateFrame >= spec.startup &&
        f.stateFrame < spec.startup + spec.active
      ) {
        checkAttackHit(f, opponent, spec);
      }

      if (chainType(f)) {
        // Beast chain (Bee / Mouse / Hippo): buffer the next strike (A/S, low with down) - it chains on recovery
        let qa = false, qk = false, qd = false;
        if (!f.isCPU) {
          const inp = inputOf(f);
          qa = inp.just.has('KeyA') || f.bufA > 0;
          qk = inp.just.has('KeyS') || f.bufS > 0;
          if (qa || qk) { f.bufA = 0; f.bufS = 0; }
          qd = inp.held.has('ArrowDown');
        } else if (f.stateFrame > spec.startup) {
          const ai = computeCPUInput(f, opponent);
          qa = ai.punch; qk = ai.kick; qd = ai.down;
        }
        if (qa || qk) f.beeQueued = qk ? (qd ? 'low_kick' : 'kick') : qd ? 'low_punch' : 'punch';
      } else if (!f.isCPU && (f.state === 'punch' || f.state === 'low_punch') && (inputOf(f).just.has('KeyS') || f.bufS > 0)) {
        f.comboQueued = true;
        f.bufS = 0;
      }

      const total = spec.startup + spec.active + spec.recovery;
      if (f.stateFrame >= total && chainType(f)) {
        if (!f.hasHitThisAttack && !rangedChain(f)) f.beeChain = 0;   // whiffed into empty air: the chain is broken
        const grounded = f.y >= STAGE.groundY;
        if (f.beeQueued) {
          beginAttack(f, f.beeQueued, grounded, opponent);
        } else {
          f.state = 'idle';
          f.stateFrame = 0;
        }
      } else if (f.stateFrame >= total) {
        if (f.comboQueued) {
          f.comboQueued = false;
          f.state = f.state === 'low_punch' ? 'low_kick' : 'kick';
          f.stateFrame = 0;
          f.hasHitThisAttack = false;
          SoundFX.playKick();
        } else {
          f.state = 'idle';
          f.stateFrame = 0;
        }
      }
      return;
    }

    f.facing = opponent.x >= f.x ? 1 : -1;

    const grounded = f.y >= STAGE.groundY;
    // Noticeable speed boost in Beast Mode (+32%)
    const moveSpeed = (1.8 + f.data.stats.speed * 0.24) * (f.isBeast ? 1.32 : 1.0);
    // Catch-up: when the fighters are far apart, walking TOWARD the opponent speeds up (ramping to
    // ~2.1x by CATCHUP_FULL px apart); inside CATCHUP_NEAR the normal walk speed applies again
    const gap = Math.abs(opponent.x - f.x);
    const catchK = Math.max(0, Math.min(1, (gap - CATCHUP_NEAR) / (CATCHUP_FULL - CATCHUP_NEAR)));
    const towardSpeed = moveSpeed * (1 + 1.1 * catchK);

    let left = false;
    let right = false;
    let up = false;
    let down = false;
    let punch = false;
    let kick = false;
    let transform = false;
    let jump = false;
    let cpuSide = null;
    let sideHeld = false;
    let sidePress = false;
    let superAi = false;

    if (!f.isCPU) {
      const { held, just } = inputOf(f);
      left = held.has('ArrowLeft');
      right = held.has('ArrowRight');
      up = held.has('ArrowUp') || just.has('ArrowUp');
      down = held.has('ArrowDown') || just.has('ArrowDown');
      sidePress = just.has('KeyD');
      sideHeld = held.has('KeyD') || sidePress;
      // buffered presses: a button hit up to INPUT_BUFFER frames early still fires now
      punch = just.has('KeyA') || f.bufA > 0;
      kick = !punch && (just.has('KeyS') || f.bufS > 0);
      transform = just.has('KeyX');
    } else if (practiceMode) {
      // practice dummy: stands still, never attacks, blocks or transforms (debug: can hold a low guard)
      if (dummyLowGuard) { down = true; if (f.facing === 1) left = true; else right = true; }
    } else {
      const ai = computeCPUInput(f, opponent);
      left = ai.left;
      right = ai.right;
      jump = ai.up;
      down = ai.down; // crouching attacks (low A / low S) for mix-ups
      cpuSide = ai.sideIn ? -1 : ai.sideOut ? 1 : 0;
      punch = ai.punch;
      kick = ai.kick;
      transform = ai.transform;
      superAi = !!ai.superMove;
    }

    const holdingBack = (f.facing === 1 && left && !right) || (f.facing === -1 && right && !left);
    f.holdingBack = holdingBack;
    f.holdingDown = !!down;   // block_high vs block_low pose

    // SUPER (Munna's Tiger Ascent): human form with half the gauge - the 3D button (D / Y / touch 3D,
    // relabelled SUPER) spends 50% instead of sidestepping; with the gauge FULL it spends all of it and
    // a second Tiger Ascent follows straight out of the first (superQueue)
    if ((f.isCPU ? superAi : sidePress) && f.data.superMove && !f.isBeast && grounded && f.beastGauge >= 50) {
      const dbl = f.beastGauge >= 100;
      f.beastGauge = dbl ? 0 : f.beastGauge - 50;
      startFinisher(f, opponent, f.data.superMove);
      f.superQueue = dbl ? 1 : 0;
      return;
    }
    if (transform && f.data.noBeast && grounded) {
      // no beast to awaken: X spends the gauge on his blood arts - the Crimson Bite up close (half
      // the gauge), else the Mist Step (a quarter)
      const near = Math.abs(opponent.x - f.x) < BEAST_FINISHERS.bite.reach * getFighterScale(f) + 30;
      if (near && f.beastGauge >= BEAST_FINISHERS.bite.cost) { f.beastGauge -= BEAST_FINISHERS.bite.cost; startFinisher(f, opponent, 'bite'); return; }
      if (f.beastGauge >= BEAST_FINISHERS.mist.cost) { f.beastGauge -= BEAST_FINISHERS.mist.cost; startFinisher(f, opponent, 'mist'); return; }
    }
    if (transform && f.beastGauge >= 50 && !f.isBeast && grounded && !f.data.noBeast) {
      triggerTransform(f, opponent);
      return;
    }

    const opponentAttacking =
      opponent &&
      (opponent.state === 'punch' ||
        opponent.state === 'kick' ||
        opponent.state === 'low_punch' ||
        opponent.state === 'low_kick' ||
        opponent.state === 'drill_dive' ||
        opponent.state === 'finisher');
    if (holdingBack && grounded && opponentAttacking) {
      f.state = 'block';
      f.vx = 0;
      return;
    }

    if (punch) {
      f.bufA = 0;
      beginAttack(f, down && grounded ? 'low_punch' : 'punch', grounded, opponent);
      return;
    }

    if (kick) {
      f.bufS = 0;
      beginAttack(f, down && grounded ? 'low_kick' : 'kick', grounded, opponent);
      return;
    }

    // ↑ = jump, ↓ = crouch. The dedicated 3D button (D / touch "3D") sidesteps through the arena:
    // a tap is a quick evasive step (linear attacks whiff), holding keeps circling. Direction is
    // automatic: it alternates each tap; holding keeps circling a full 360° around the stage.
    let side = 0;
    let jumpNow = false;
    if (cpuSide !== null) {
      side = cpuSide;
      jumpNow = jump;
      if (side && f.sideMode !== side) { f.sideEvade = 16; f.sideBurst = 12; spawnDust(f.x, STAGE.groundY); }
      f.sideMode = side;
    } else {
      f.prevSideBtn = sideHeld;
      if (sidePress && grounded) {
        const dir = f.lastSideDir ? -f.lastSideDir : -1;
        f.sideMode = dir;
        f.lastSideDir = dir;
        f.sideEvade = 16;
        f.sideBurst = 12;
        spawnDust(f.x, STAGE.groundY);
      }
      if (f.sideMode && !sideHeld) f.sideMode = 0;
      side = f.sideMode || 0;
      jumpNow = up && !side;
    }
    let sidewalking = false;
    if (side && grounded) {
      const rate = f.sideBurst > 0 ? 0.034 : 0.016;
      arenaYaw += side * f.facing * rate;
      sidewalking = true;
    }
    f.sidewalking = sidewalking ? side : 0;

    if (!sidewalking && down && grounded && cpuSide === null) {
      f.state = 'crouch';
      f.vx = 0;
      return;
    }

    if (jumpNow && grounded && !sidewalking) {
      // High, floaty jump: clears the opponent's head so you can cross over to the other side
      // (facing / sprites flip automatically once you pass them)
      f.vy = Math.min(f.data.stats.jumpForce, -13.2); // apex >= ~205px: everyone clears a standing head
      // Committed arcade arc: horizontal speed is fixed at take-off (forward/back/neutral jump),
      // ~290px of travel, so a close-range forward jump carries you over to the other side
      f.airVx = (right && !left ? 1 : left && !right ? -1 : 0) * Math.max(moveSpeed * 1.3, 4.6);
      f.state = 'jump';
      SoundFX.playJump(f.isBeast, f.data.id);
      spawnDust(f.x, STAGE.groundY);
    }

    if (grounded && f.vy >= 0) f.airVx = null; // (take-off frame still reads grounded: vy < 0 then)
    if (!grounded && f.airVx != null) {
      f.vx = f.airVx;
    } else if (left && !right) {
      f.vx = -(f.facing === -1 ? towardSpeed : moveSpeed);
      if (grounded) {
        f.state = 'walk';
        f.walkFrame++;
      } else {
        f.walkFrame = 0;
      }
    } else if (right && !left) {
      f.vx = f.facing === 1 ? towardSpeed : moveSpeed;
      if (grounded) {
        f.state = 'walk';
        f.walkFrame++;
      } else {
        f.walkFrame = 0;
      }
    } else if (sidewalking) {
      f.vx = 0;
      f.state = 'walk';
      f.walkFrame++;
    } else {
      f.vx = 0;
      f.walkFrame = 0;
      if (grounded) f.state = 'idle';
    }

    if (!grounded) {
      f.state = 'jump';
      f.walkFrame = 0;
    }
  }

  // CPU brain lives in ai.js (tactical state machine + tuning table). The engine only hands it
  // read-only context and applies its button presses like any other player's input.
  function computeCPUInput(cpu, player) {
    return window.CpuAI.compute(cpu, player, {
      getAttackSpec, STAGE,
      // the secret boss always fights at BRUTAL
      difficulty: secretBossStage() && cpu === p2 ? 'brutal' : gameOptions.difficulty || 'medium',
      projBox: projectileBox, hurtBox: getHurtbox,
      arcadeStage,
      isBoss: bossStage() && cpu === p2
    });
  }

  // Street Fighter Pushbox, Hurtbox, and Active Attack Hitbox
  function getFighterScale(f) {
    // fixedBox: the transformation never changes this fighter's collision (Sumit)
    if (f.data.fixedBox) return f.data.stats.scale;
    let s = f.data.stats.scale * (f.isBeast ? 1.06 : 1.0);
    if (f.data.id === 'adheesh' && f.isBeast) s = 1.2;
    else if (f.isBeast && f.data.beastScale) s = f.data.stats.scale * f.data.beastScale;
    return s;
  }

  // half-width of the body that keeps the two fighters apart: ~2/3 of the drawn torso's front (so a
  // bulky beast doesn't sink into the opponent), never less than the old 24 px
  function pushHalf(f) {
    const s = getFighterScale(f);
    const b = typeof SHEET_BODY !== 'undefined' && SHEET_BODY[f.data.id] && SHEET_BODY[f.data.id][f.isBeast ? 'beast' : 'human'];
    return Math.max(24 * s, b ? b[1] * 0.65 : 0);
  }
  function getPushbox(f) {
    const s = getFighterScale(f);
    const w = pushHalf(f) * 2;
    const h = 155 * s;
    return { x: f.x - w / 2, y: f.y - h, w, h };
  }

  function getHurtbox(f) {
    const s = getFighterScale(f);
    const isLow = f.state === 'crouch' || f.state === 'low_punch' || f.state === 'low_kick' ||
      (f.state === 'block' && f.holdingDown);
    // sized to the drawn body (SHEET_BODY, measured from the sprites): head and shoulders, and the
    // full width of a bulky beast, are hittable. Never smaller than the old generic box.
    const b = typeof SHEET_BODY !== 'undefined' && SHEET_BODY[f.data.id] && SHEET_BODY[f.data.id][f.isBeast ? 'beast' : 'human'];
    const back = Math.max(34 * s, b ? b[0] : 0);
    const front = Math.max(34 * s, b ? b[1] : 0);
    const h = isLow ? Math.max(120 * s, b ? b[3] : 0) : Math.max(192 * s, b ? b[2] : 0);
    const left = f.facing === 1 ? back : front;
    return { x: f.x - left, y: f.y - h, w: back + front, h };
  }

  function getActiveHitbox(f) {
    if (f.state === 'finisher') {
      const fk = f.finKind || f.data.beastFinisher;
      const cfg = BEAST_FINISHERS[fk];
      const s = getFighterScale(f);
      if (fk === 'slam') {
        if (!f.slamLanded || f.slamFrame > cfg.act) return null;
      } else if (fk === 'beak') {
        if (f.beakPhase !== 'dive' && f.beakPhase !== 'peck') return null;
      } else if (fk === 'gsurge' || fk === 'sblaze' || fk === 'bbolt' || fk === 'mist' || fk === 'bite') {
        return null;                                   // the wave does the hitting, not the body
      } else if (fk === 'ndive') {
        if (f.zPhase !== 'fly') return null;           // only while flying
      } else if (fk === 'zane' || fk === 'mdrill') {
        if (f.zPhase !== 'dash' && f.zPhase !== 'strike') return null;
      } else if (fk === 'tsuper') {
        if (!(f.zT > 0)) return null;                  // only inside the 7 hit windows
      } else if (fk === 'maxfalcon') {
        if (f.finSeg < 1 || f.finSeg > 7 || f.finLand !== 1) return null;   // only on the rush strokes
      } else if (fk === 'fdive') {
        // live only through the dive and the planted kicks
        if (f.finSeg !== 1 && f.finSeg !== 2) return null;
      } else if (fk === 'hishou') {
        // flight + planted chest kicks stay live past `act`; nothing once he pushes off
        if (f.stateFrame < cfg.su || f.finSeg === 2 || (f.finSeg === 0 && f.stateFrame >= cfg.su + cfg.act)) return null;
      } else if (f.stateFrame < cfg.su || f.stateFrame >= cfg.su + cfg.act) return null;
      // reaches a little behind the hips (spinning body / sprawling bulk) and far ahead
      const back = 30 * s, w = cfg.range * s + back, h = cfg.height * s;
      return { x: f.facing === 1 ? f.x - back : f.x + back - w, y: f.y - cfg.top * s, w, h };
    }
    if (f.state === 'drill_dive') {
      // drill: talons + spinning energy below / ahead of her
      const w = 96, h = 110;
      return { x: f.facing === 1 ? f.x - 10 : f.x + 10 - w, y: f.y - h + 14, w, h };
    }
    if (
      f.state !== 'punch' &&
      f.state !== 'kick' &&
      f.state !== 'low_punch' &&
      f.state !== 'low_kick'
    ) {
      return null;
    }
    const spec = getAttackSpec(f, f.state);
    if (f.stateFrame < spec.startup || f.stateFrame >= spec.startup + spec.active) {
      return null;
    }
    const s = getFighterScale(f);
    const w = spec.range;
    const h = spec.height;
    const x = f.facing === 1 ? f.x + 20 * s : f.x - 20 * s - w;
    const isAir = f.y < STAGE.groundY - 1;
    let y = isAir ? f.y - 110 * s : f.y - 166 * s;
    if (f.state === 'kick') y = isAir ? f.y - 95 * s : f.y - 142 * s;
    // Jump kick: the extended leg reaches below the feet, so it comes down on a crouching head
    if (f.airAtk && f.state === 'kick') return { x, y: f.y - 95 * s, w, h: Math.max(h, 95 * s + 34) };
    if (f.airAtk && f.state === 'punch') return { x, y: f.y - 110 * s, w, h: Math.max(h, 110 * s + 10) };
    else if (f.state === 'low_punch') y = f.y - 90 * s;
    else if (f.state === 'low_kick') y = f.y - 56 * s;
    return { x, y, w, h };
  }

  function boxesIntersect(a, b) {
    if (!a || !b) return false;
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // ---- Ground Surge wave (Dinesh) -------------------------------------------------------------------
  // A low wave skimming the floor: frozen with the fighters while a hit-freeze holds, then it travels
  // `speed` px/frame. On contact (or at the end of its run / the arena edge) it turns into a blast:
  // a hit knocks the opponent back; a LOW guard (crouch + back) takes chip damage only. Jump it.
  const GS_BLAST_FRAMES = 22;
  function groundWaveBox(f) {
    return { x: f.pwX - 58, y: STAGE.groundY - 105, w: 116, h: 105 };
  }
  function updateGroundWave(owner, defender) {
    if (!owner || !owner.pwActive) return;
    if (owner.pwKind === 'sblaze') { updateBlazeBall(owner, defender); return; }
    if (owner.pwKind === 'bbolt') { updateBloodBolt(owner, defender); return; }
    const cfg = BEAST_FINISHERS.gsurge;
    owner.pwT++;
    if (owner.pwPhase === 1) {
      if (owner.pwT >= GS_BLAST_FRAMES) owner.pwActive = 0;
      return;
    }
    if (fighterFreeze > 0) { owner.pwT--; return; }   // travels only while the fighters move
    // launches slowly, then picks up speed as it closes in
    owner.pwX += owner.pwDir * Math.min(cfg.speed, cfg.speed0 + cfg.accel * owner.pwT);
    if (!simResimulating && owner.pwT % 5 === 0) spawnDust(owner.pwX - owner.pwDir * 30, STAGE.groundY);
    const atEdge = owner.pwX < STAGE.leftBound + 40 || owner.pwX > STAGE.rightBound - 40;
    if (owner.pwT >= cfg.life || atEdge) { groundWaveBlast(owner); return; }
    if (gameMode !== 'FIGHT') return;
    const juggling = defender.state === 'knockdown' && defender.juggle > 0;
    if (defender.state === 'ko' || defender.state === 'transform' || (defender.state === 'knockdown' && !juggling)) return;
    if (defender.sideEvade > 0 || defender.drillInvuln > 0) return;
    if (!boxesIntersect(groundWaveBox(owner), getHurtbox(defender))) return;
    groundWaveHit(owner, defender, cfg);
  }
  function groundWaveBlast(owner) {
    owner.pwPhase = 1;
    owner.pwT = 0;
    if (simResimulating) return;
    SoundFX.playFinisher('thunder');
    shockwaves.push({ x: owner.pwX, y: STAGE.groundY - 30, r: 10, maxR: 130, color: '#ffd36b', alpha: 0.9 });
    shakeFrames = Math.max(shakeFrames, 10);
    shakeIntensity = Math.max(shakeIntensity, 5);
  }
  function groundWaveHit(owner, defender, cfg) {
    const dir = owner.pwDir;
    const grounded = defender.y >= STAGE.groundY - 1;
    // only a LOW guard stops it: holding crouch + back while standing free
    const lowGuard = grounded && defender.holdingBack && defender.holdingDown && !(pendingKO && pendingKO.loser === defender) &&
      (defender.state === 'idle' || defender.state === 'walk' || defender.state === 'crouch' || defender.state === 'block');
    const formMult = formMultOf(owner);
    let dmg = Math.max(3, Math.round((cfg.dmg[0] + owner.data.stats.power * cfg.dmg[1]) * formMult));
    const ix = defender.x - dir * 20, iy = STAGE.groundY - 60;
    owner.pwX = defender.x - dir * 30;             // the blast goes off at their feet
    if (lowGuard) {
      const chip = Math.max(1, Math.round(dmg * cfg.chip));
      defender.state = 'block';
      defender.vx = 0;
      defender.blockRecoil = 10;
      defender.guardSlide = dir * 5;
      defender.health = devHit(defender, chip, true);
      defender.beastGauge = Math.min(100, defender.beastGauge + 4.5);
      if (!simResimulating) {
        SoundFX.playBlock();
        spawnBlockDust(ix, iy, dir);
        spawnFloatingText(defender.x, defender.y - 150, 'BLOCK!', '#d9dee6');
        spawnFloatingText(defender.x, defender.y - 125, `-${chip}`, '#c8ccd6');
      }
    } else {
      dmg = comboScaled(owner, defender, dmg);
      rumbleFor(defender, 'launch');
      rumbleFor(owner, 'landHeavy');
      defender.health = devHit(defender, dmg);
      defender.noGravity = false;
      defender.state = 'knockdown';
      defender.knockdownFrames = 70;
      defender.launchFrames = 34;
      defender.vx = dir * cfg.launchVx;
      defender.vy = cfg.launchVy;
      defender.hitFlash = 8;
      owner.comboCount++;
      owner.comboDisplayTimer = 75;
      if (owner === p1) liveMatchScore += dmg * 10;
      if (!defender.isBeast) defender.beastGauge = Math.min(100, defender.beastGauge + 5);
      if (!simResimulating) {
        SoundFX.playImpact('punch', true);
        SoundFX.playHitVoice(defender.data.id, defender.isBeast);
        spawnHitSparks(ix, iy, '#ffd36b', 16);
        spawnHitSparks(ix, iy, '#bfe8ff', 8);
        if (gameOptions.bloodGore) spawnBloodSpray(ix, iy - 40, dir, 14);
        spawnFloatingText(defender.x, defender.y - 148, `-${dmg}`, '#e04f5f');
      }
    }
    fighterFreeze = Math.max(fighterFreeze, cfg.freeze);   // 0.2 s hold on hit or guard
    groundWaveBlast(owner);
    if (defender.health <= 0 && !pendingKO) handleKO(owner, defender);
  }
  function drawGroundWave(c, f) {
    if (f && f.state === 'finisher' && f.finKind === 'sblaze') drawBlazeCharge(c, f);
    if (f && f.pwActive && f.pwKind === 'sblaze') { drawBlazeBall(c, f); return; }
    if (f && f.state === 'finisher' && f.finKind === 'bbolt') drawBloodCharge(c, f);
    if (f && f.pwActive && f.pwKind === 'bbolt') { drawBloodBolt(c, f); return; }
    if (!f || !f.pwActive || typeof getFighterSprite !== 'function') return;
    let suf;
    if (f.pwPhase === 0) {
      // grows through travel 1-4, then keeps surging (2-3-4-3)
      suf = f.pwT < 16 ? '_gsw' + (1 + Math.floor(f.pwT / 4)) : '_gsw' + [2, 3, 4, 3][Math.floor(f.pwT / 4) % 4];
    } else suf = '_gsb' + Math.min(4, 1 + Math.floor(f.pwT / (GS_BLAST_FRAMES / 4)));
    const img = getFighterSprite(f.data.id, false, suf);
    if (!img || !img.naturalWidth) return;
    const idle = getFighterSprite(f.data.id, false, '');
    const k = 260 / ((idle && idle.naturalHeight) || 456);   // same pixel scale as his body sprites
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    c.save();
    c.translate(f.pwX, STAGE.groundY + 4);
    c.scale(f.pwDir, 1);
    if (f.pwPhase === 1 && f.pwT > GS_BLAST_FRAMES * 0.75) c.globalAlpha = Math.max(0, 1 - (f.pwT - GS_BLAST_FRAMES * 0.75) / (GS_BLAST_FRAMES * 0.25));
    // the wave's leading edge rides at pwX (its sprite crest is on the right)
    c.drawImage(img, f.pwPhase === 0 ? -w * 0.7 : -w / 2, -h, w, h);
    c.restore();
  }

  // ---- Sovereign Blaze fireball (Adheesh) -----------------------------------------------------------
  // A giant fireball at chest height: launches fast and keeps accelerating; frozen with the fighters
  // during a hit-freeze. Upper/mid-body box (jump high over it, or guard: back held). A hit launches
  // the opponent across the stage and sets them alight; a guard takes chip damage. Either way (or at
  // the arena edge / end of its run) it bursts into a pyroclastic blast.
  const SB_BLAST_FRAMES = 34;
  function blazeBallBox(f) {
    const cfg = BEAST_FINISHERS.sblaze, s = getFighterScale(f);
    const cy = STAGE.groundY - cfg.ballY * s;
    return { x: f.pwX - cfg.boxW / 2, y: cy - cfg.boxH / 2, w: cfg.boxW, h: cfg.boxH };
  }
  // Any live projectile's hit area (the CPU reads it to time its guard / jump / sidestep): a ball-type
  // projectile (boxW / boxH / ballY in its finisher config) or else a floor-skimming wave
  function projectileBox(f) {
    const cfg = BEAST_FINISHERS[f.pwKind];
    if (f.pwKind === 'sblaze') return blazeBallBox(f);
    if (f.pwKind === 'bbolt') return bloodBoltBox(f);
    if (cfg && cfg.boxW && cfg.boxH) {
      const cy = STAGE.groundY - (cfg.ballY || cfg.boxH / 2) * getFighterScale(f);
      return { x: f.pwX - cfg.boxW / 2, y: cy - cfg.boxH / 2, w: cfg.boxW, h: cfg.boxH };
    }
    return groundWaveBox(f);
  }
  function updateBlazeBall(owner, defender) {
    const cfg = BEAST_FINISHERS.sblaze;
    owner.pwT++;
    if (owner.pwPhase === 1) {
      if (owner.pwT >= SB_BLAST_FRAMES) { owner.pwActive = 0; owner.pwKind = null; }
      return;
    }
    if (fighterFreeze > 0) { owner.pwT--; return; }
    owner.pwX += owner.pwDir * Math.min(cfg.speed, cfg.speed0 + cfg.accel * owner.pwT);
    const atEdge = owner.pwX < STAGE.leftBound + 30 || owner.pwX > STAGE.rightBound - 30;
    if (owner.pwT >= cfg.life || atEdge) { blazeBallBlast(owner, 0.6); return; }
    if (gameMode !== 'FIGHT') return;
    const juggling = defender.state === 'knockdown' && defender.juggle > 0;
    if (defender.state === 'ko' || defender.state === 'transform' || (defender.state === 'knockdown' && !juggling)) return;
    if (defender.sideEvade > 0 || defender.drillInvuln > 0) return;
    if (!boxesIntersect(blazeBallBox(owner), getHurtbox(defender))) return;
    blazeBallHit(owner, defender, cfg);
  }
  function blazeBallBlast(owner, power) {
    owner.pwPhase = 1;
    owner.pwT = 0;
    if (simResimulating) return;
    const cfg = BEAST_FINISHERS.sblaze;
    const y = STAGE.groundY - cfg.ballY * getFighterScale(owner);
    SoundFX.playFinisher('fireblast');
    shockwaves.push({ x: owner.pwX, y, r: 14, maxR: 210 * power, color: '#ff8a2a', alpha: 0.95 });
    shockwaves.push({ x: owner.pwX, y, r: 8, maxR: 130 * power, color: '#fff1d6', alpha: 0.8 });
    shakeFrames = Math.max(shakeFrames, Math.round(22 * power));
    shakeIntensity = Math.max(shakeIntensity, 11 * power);
    const S3 = window.Stage3D;
    if (S3 && S3.isActive()) {
      if (S3.fireFx) S3.fireFx('burst', 0, owner.pwX, y, 0, 0.9 * power);
      if (S3.flash) S3.flash(owner.pwX, y, '#ff7a1a', 1.6 * power);
    }
  }
  function blazeBallHit(owner, defender, cfg) {
    const dir = owner.pwDir;
    const grounded = defender.y >= STAGE.groundY - 1;
    const guard = grounded && defender.holdingBack && !(pendingKO && pendingKO.loser === defender) &&
      (defender.state === 'idle' || defender.state === 'walk' || defender.state === 'crouch' || defender.state === 'block');
    const formMult = formMultOf(owner);
    let dmg = Math.max(4, Math.round((cfg.dmg[0] + owner.data.stats.power * cfg.dmg[1]) * formMult));
    const ix = defender.x - dir * 24, iy = STAGE.groundY - cfg.ballY * getFighterScale(owner);
    owner.pwX = defender.x - dir * 40;             // bursts against their body
    if (guard) {
      const chip = Math.max(1, Math.round(dmg * cfg.chip));
      defender.state = 'block';
      defender.vx = 0;
      defender.blockRecoil = 12;
      defender.guardSlide = dir * 9;
      defender.health = devHit(defender, chip, true);
      defender.beastGauge = Math.min(100, defender.beastGauge + 4.5);
      if (!simResimulating) {
        SoundFX.playBlock();
        spawnBlockDust(ix, iy, dir);
        spawnFloatingText(defender.x, defender.y - 150, 'BLOCK!', '#d9dee6');
        spawnFloatingText(defender.x, defender.y - 125, `-${chip}`, '#c8ccd6');
      }
    } else {
      dmg = comboScaled(owner, defender, dmg);
      rumbleFor(defender, 'launch');
      rumbleFor(owner, 'landHeavy');
      defender.health = devHit(defender, dmg);
      defender.noGravity = false;
      defender.state = 'knockdown';
      defender.knockdownFrames = 78;
      defender.launchFrames = 40;
      defender.vx = dir * cfg.launchVx;
      defender.vy = cfg.launchVy;
      defender.hitFlash = 10;
      owner.comboCount++;
      owner.comboDisplayTimer = 75;
      if (owner === p1) liveMatchScore += dmg * 10;
      if (!defender.isBeast) defender.beastGauge = Math.min(100, defender.beastGauge + 5);
      if (!simResimulating) {
        SoundFX.playImpact('punch', true);
        SoundFX.playHitVoice(defender.data.id, defender.isBeast);
        spawnHitSparks(ix, iy, '#ffb347', 22);
        spawnHitSparks(ix, iy, '#fff1c2', 10);
        spawnFloatingText(defender.x, defender.y - 160, cfg.name, cfg.color);
        spawnFloatingText(defender.x, defender.y - 132, `-${dmg}`, '#e04f5f');
      }
    }
    fighterFreeze = Math.max(fighterFreeze, cfg.freeze);   // hit-stop on contact (hit or guard)
    blazeBallBlast(owner, guard ? 0.7 : 1);
    if (defender.health <= 0 && !pendingKO) handleKO(owner, defender);
  }
  function drawBlazeBall(c, f) {
    const cfg = BEAST_FINISHERS.sblaze, s = getFighterScale(f);
    const y = STAGE.groundY - cfg.ballY * s;
    const fx = typeof drawFireFx === 'function' ? drawFireFx : null;
    c.save();
    c.translate(f.pwX, y);
    c.scale(f.pwDir, 1);
    if (f.pwPhase === 0) {
      const grow = Math.min(1, 0.55 + f.pwT * 0.05);
      // 1) baked 3D comet (flame shells, cinders, smoke wake): its head sits 3/4 along the frame
      if (fx) {
        const W = 620 * grow, H = W / 2;
        c.globalAlpha = 0.95;
        c.translate(-W * 0.25, 0);
        fx(c, 'fireball', Math.floor(f.pwT / 2), 0, 0, W, H);
        c.translate(W * 0.25, 0);
      }
      // 2) the painted fireball as the hot core (travel frames 1-4, then surging 2-3-4-3)
      const suf = f.pwT < 12 ? '_sbw' + (1 + Math.floor(f.pwT / 3)) : '_sbw' + [2, 3, 4, 3][Math.floor(f.pwT / 3) % 4];
      const img = getFighterSprite(f.data.id, false, suf);
      if (img && img.naturalWidth) {
        const w = 250 * grow * (img.naturalWidth / 332), h = w * img.naturalHeight / img.naturalWidth;
        c.globalAlpha = 1;
        c.drawImage(img, -w * 0.66, -h / 2, w, h);
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.35 + 0.1 * Math.sin(f.pwT * 0.9);
        c.drawImage(img, -w * 0.66, -h / 2, w, h);
      }
    } else {
      // blast: pyroclastic cauliflower burst (baked) under the painted explosion frames
      const k = f.pwT / SB_BLAST_FRAMES;
      if (fx) {
        c.globalAlpha = 1;
        fx(c, 'blast', Math.min(13, Math.floor(k * 14)), 0, 0, 430, 430);
      }
      const img = getFighterSprite(f.data.id, false, '_sbb' + Math.min(4, 1 + Math.floor(k * 4)));
      if (img && img.naturalWidth) {
        const h = 330, w = h * img.naturalWidth / img.naturalHeight;
        c.globalAlpha = k > 0.7 ? Math.max(0, 1 - (k - 0.7) / 0.3) : 1;
        c.drawImage(img, -w / 2, -h / 2, w, h);
      }
    }
    c.restore();
  }
  // ---- Blood Bolt (Kedraj) ------------------------------------------------------------------------
  // A crimson bolt at chest height, drawn procedurally (a hot core, a dark-red glow and a whipping
  // tail of blood streaks). Guard (back held) takes chip; a hit knocks them down. Bursts on contact,
  // at the arena edge or at the end of its run.
  const BB_BLAST_FRAMES = 24;
  function bloodBoltBox(f) {
    const cfg = BEAST_FINISHERS.bbolt, s = getFighterScale(f);
    const cy = STAGE.groundY - cfg.ballY * s;
    return { x: f.pwX - cfg.boxW / 2, y: cy - cfg.boxH / 2, w: cfg.boxW, h: cfg.boxH };
  }
  function updateBloodBolt(owner, defender) {
    const cfg = BEAST_FINISHERS.bbolt;
    owner.pwT++;
    if (owner.pwPhase === 1) {
      if (owner.pwT >= BB_BLAST_FRAMES) { owner.pwActive = 0; owner.pwKind = null; }
      return;
    }
    if (fighterFreeze > 0) { owner.pwT--; return; }
    owner.pwX += owner.pwDir * Math.min(cfg.speed, cfg.speed0 + cfg.accel * owner.pwT);
    const atEdge = owner.pwX < STAGE.leftBound + 30 || owner.pwX > STAGE.rightBound - 30;
    if (owner.pwT >= cfg.life || atEdge) { bloodBoltBurst(owner, 0.6); return; }
    if (gameMode !== 'FIGHT') return;
    const juggling = defender.state === 'knockdown' && defender.juggle > 0;
    if (defender.state === 'ko' || defender.state === 'transform' || (defender.state === 'knockdown' && !juggling)) return;
    if (defender.sideEvade > 0 || defender.drillInvuln > 0) return;
    if (!boxesIntersect(bloodBoltBox(owner), getHurtbox(defender))) return;
    bloodBoltHit(owner, defender, cfg);
  }
  function bloodBoltBurst(owner, power) {
    owner.pwPhase = 1;
    owner.pwT = 0;
    if (simResimulating) return;
    const y = STAGE.groundY - BEAST_FINISHERS.bbolt.ballY * getFighterScale(owner);
    SoundFX.playFinisher('fireblast');
    shockwaves.push({ x: owner.pwX, y, r: 10, maxR: 150 * power, color: '#c8102e', alpha: 0.9 });
    shockwaves.push({ x: owner.pwX, y, r: 6, maxR: 90 * power, color: '#ffd0d8', alpha: 0.7 });
    spawnHitSparks(owner.pwX, y, '#ff2e4c', 14);
    shakeFrames = Math.max(shakeFrames, Math.round(12 * power));
    shakeIntensity = Math.max(shakeIntensity, 6 * power);
    const S3 = window.Stage3D;
    if (S3 && S3.isActive() && S3.flash) S3.flash(owner.pwX, y, '#c8102e', 1.1 * power);
  }
  function bloodBoltHit(owner, defender, cfg) {
    const dir = owner.pwDir;
    const grounded = defender.y >= STAGE.groundY - 1;
    const guard = grounded && defender.holdingBack && !(pendingKO && pendingKO.loser === defender) &&
      (defender.state === 'idle' || defender.state === 'walk' || defender.state === 'crouch' || defender.state === 'block');
    let dmg = Math.max(4, Math.round((cfg.dmg[0] + owner.data.stats.power * cfg.dmg[1]) * formMultOf(owner)));
    const ix = defender.x - dir * 24, iy = STAGE.groundY - cfg.ballY * getFighterScale(owner);
    owner.pwX = defender.x - dir * 34;
    if (guard) {
      const chip = Math.max(1, Math.round(dmg * cfg.chip));
      defender.state = 'block';
      defender.vx = 0;
      defender.blockRecoil = 10;
      defender.guardSlide = dir * 7;
      defender.health = devHit(defender, chip, true);
      defender.beastGauge = Math.min(100, defender.beastGauge + 4.5);
      if (!simResimulating) {
        SoundFX.playBlock();
        spawnBlockDust(ix, iy, dir);
        spawnFloatingText(defender.x, defender.y - 150, 'BLOCK!', '#d9dee6');
        spawnFloatingText(defender.x, defender.y - 125, `-${chip}`, '#c8ccd6');
      }
    } else {
      dmg = comboScaled(owner, defender, dmg);
      rumbleFor(defender, 'launch');
      defender.health = devHit(defender, dmg);
      defender.noGravity = false;
      defender.state = 'knockdown';
      defender.knockdownFrames = 70;
      defender.launchFrames = 34;
      defender.vx = dir * cfg.launchVx;
      defender.vy = cfg.launchVy;
      defender.hitFlash = 10;
      owner.comboCount++;
      owner.comboDisplayTimer = 75;
      if (owner === p1) liveMatchScore += dmg * 10;
      if (!defender.isBeast) defender.beastGauge = Math.min(100, defender.beastGauge + 5);
      if (!simResimulating) {
        SoundFX.playImpact('punch', true);
        SoundFX.playHitVoice(defender.data.id, defender.isBeast);
        spawnHitSparks(ix, iy, '#ff2e4c', 18);
        spawnHitSparks(ix, iy, '#ffd0d8', 6);
        if (gameOptions.bloodGore) spawnBloodSpray(ix, iy, dir, 10);
        spawnFloatingText(defender.x, defender.y - 160, cfg.name, cfg.color);
        spawnFloatingText(defender.x, defender.y - 132, `-${dmg}`, '#e04f5f');
      }
    }
    fighterFreeze = Math.max(fighterFreeze, cfg.freeze);
    bloodBoltBurst(owner, guard ? 0.7 : 1);
    if (defender.health <= 0 && !pendingKO) handleKO(owner, defender);
  }
  function drawBloodBolt(c, f) {
    const cfg = BEAST_FINISHERS.bbolt, s = getFighterScale(f);
    const y = STAGE.groundY - cfg.ballY * s;
    c.save();
    c.translate(f.pwX, y);
    c.scale(f.pwDir, 1);
    if (f.pwPhase === 0) {
      const t = f.pwT, grow = Math.min(1, 0.5 + t * 0.06), R = 34 * grow;
      // tail: blood streaks whipping behind it
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 5; k++) {
        const ph = t * 0.55 + k * 1.3, len = (110 + k * 22) * grow, amp = (8 + k * 3) * grow;
        c.strokeStyle = `rgba(${200 - k * 25},${16 + k * 4},${40 + k * 6},${0.55 - k * 0.08})`;
        c.lineWidth = (12 - k * 2) * grow;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(0, 0);
        for (let j = 1; j <= 8; j++) {
          const u = j / 8;
          c.lineTo(-len * u, Math.sin(ph + u * 5) * amp * u * (k % 2 ? 1 : -1));
        }
        c.stroke();
      }
      // glow + core
      const g = c.createRadialGradient(0, 0, 0, 0, 0, R * 2.4);
      g.addColorStop(0, 'rgba(255,220,226,0.95)');
      g.addColorStop(0.25, 'rgba(255,46,76,0.9)');
      g.addColorStop(0.6, 'rgba(120,0,24,0.45)');
      g.addColorStop(1, 'rgba(60,0,10,0)');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(0, 0, R * 2.6, R * 2.0, 0, 0, Math.PI * 2);
      c.fill();
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = 'rgba(255,240,242,0.9)';
      c.beginPath();
      c.ellipse(R * 0.25, 0, R * 0.55 * (1 + 0.1 * Math.sin(t * 1.1)), R * 0.42, 0, 0, Math.PI * 2);
      c.fill();
    } else {
      const k = f.pwT / BB_BLAST_FRAMES;
      c.globalCompositeOperation = 'lighter';
      const R = 40 + k * 110;
      const g = c.createRadialGradient(0, 0, 0, 0, 0, R);
      g.addColorStop(0, `rgba(255,200,210,${0.8 * (1 - k)})`);
      g.addColorStop(0.4, `rgba(220,20,50,${0.6 * (1 - k)})`);
      g.addColorStop(1, 'rgba(80,0,16,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, R, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
  // blood gathering between his palms while he charges the bolt
  function drawBloodCharge(c, f) {
    const cfg = BEAST_FINISHERS.bbolt, fr = f.stateFrame || 0;
    if (fr < cfg.prep || fr >= cfg.fireAt) return;
    const s = getFighterScale(f);
    const charging = fr < cfg.thrust;
    const x = charging ? f.x + f.facing * 30 * s : f.x + f.facing * cfg.ballX * s;
    const y = charging ? f.y - 150 * s : f.y - cfg.ballY * s;
    const p = charging ? Math.min(1, (fr - cfg.prep) / (cfg.thrust - cfg.prep)) : 1;
    const r = (16 + 26 * p) * s * (1 + 0.1 * Math.sin(fr * 1.4));
    c.save();
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(x, y, 0, x, y, r * 1.8);
    g.addColorStop(0, `rgba(255,210,218,${0.5 * p + 0.2})`);
    g.addColorStop(0.4, `rgba(220,20,50,${0.45 * p + 0.1})`);
    g.addColorStop(1, 'rgba(90,0,16,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r * 1.8, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  // the fire orb gathering between his palms (a pulsing glow over the painted orb)
  function drawBlazeCharge(c, f) {
    const cfg = BEAST_FINISHERS.sblaze, fr = f.stateFrame || 0;
    if (fr < cfg.prep || fr >= cfg.fireAt) return;
    const s = getFighterScale(f);
    const charging = fr < cfg.thrust;
    const x = charging ? f.x + f.facing * -22 * s : f.x + f.facing * cfg.ballX * s;
    const y = charging ? f.y - 148 * s : f.y - cfg.ballY * s;
    const p = charging ? Math.min(1, (fr - cfg.prep) / (cfg.thrust - cfg.prep)) : 1;
    const r = (34 + 46 * p) * s * (1 + 0.08 * Math.sin(fr * 1.3));
    c.save();
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(x, y, 0, x, y, r * 1.8);
    g.addColorStop(0, `rgba(255,240,200,${0.55 * p + 0.15})`);
    g.addColorStop(0.35, `rgba(255,150,50,${0.38 * p + 0.1})`);
    g.addColorStop(1, 'rgba(255,90,20,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r * 1.8, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // Input buffer: an A / S press is remembered for INPUT_BUFFER frames, so a button hit a little
  // early (during recovery, hit-stun or the hit-freeze) still comes out the moment the fighter can act.
  // The count only runs while the fighters move, so a press during a hit-freeze is never lost.
  const INPUT_BUFFER = 8;
  function recordInputBuffer(f, frozen) {
    if (!f || f.isCPU) return;
    const just = inputOf(f).just;
    if (just.has('KeyA')) f.bufA = INPUT_BUFFER; else if (!frozen && f.bufA > 0) f.bufA--;
    if (just.has('KeyS')) f.bufS = INPUT_BUFFER; else if (!frozen && f.bufS > 0) f.bufS--;
  }
  // Combo scaling: each further hit while the opponent is still reeling (hit-stun / launched) does
  // 10% less, down to 30%. All the strikes of one special move share one step, so a special that
  // opens a combo keeps its full damage and one used as a combo ender is scaled as a single hit.
  function comboScaled(attacker, defender, dmg) {
    const reeling = defender.state === 'hitstun' || defender.state === 'knockdown';
    const special = attacker.state === 'finisher' || /^drill/.test(attacker.state);
    if (!reeling) defender.comboTaken = 0;
    else if (!(special && defender.comboFin)) defender.comboTaken = (defender.comboTaken || 0) + 1;
    defender.comboFin = special;
    return Math.max(1, Math.round(dmg * Math.max(0.3, 1 - 0.1 * defender.comboTaken)));
  }
  // Sidestep vs tracking: a sidestep makes straight-line strikes and projectiles whiff, but the low
  // sweep (every fighter) and the spinning Beast specials sweep round and catch the sidestepper
  const TRACKING_SPECIALS = new Set(['tatsu', 'whirl', 'cyclone', 'tornado', 'screw', 'bloom']);
  function isTracking(attacker, spec) {
    return attacker.state === 'low_kick' || (attacker.state === 'finisher' && TRACKING_SPECIALS.has(spec.kind));
  }

  function checkAttackHit(attacker, defender, spec) {
    // juggle: a Rising-Scrape-launched opponent can be hit again while still airborne
    const juggling = defender.state === 'knockdown' && defender.juggle > 0 && defender.y < STAGE.groundY - 12;
    if (defender.state === 'ko' || defender.state === 'transform' || (defender.state === 'knockdown' && !juggling)) return;
    if (defender.drillInvuln > 0) return;            // Drill Talon ascent i-frames
    const tracking = isTracking(attacker, spec);
    const trackedStep = defender.sideEvade > 0 && tracking;

    const defenderCrouching =
      defender.state === 'crouch' ||
      defender.state === 'low_punch' ||
      defender.state === 'low_kick';
    const attackerGrounded = attacker.y >= STAGE.groundY - 1;

    // Rock-Paper-Scissors: crouch beats standing strikes, the jump kick beats crouch.
    // Low strikes can't reach an opponent in the air (jumping over a crouch attack is the counter)
    if (/^low_/.test(attacker.state) && !juggling && defender.y < STAGE.groundY - 24) return;
    // standing mid punch/kick whiffs over crouching opponents (a jump attack never does)
    if (
      attackerGrounded && !attacker.airAtk &&
      (attacker.state === 'punch' || attacker.state === 'kick') &&
      defenderCrouching
    ) {
      return;
    }

    const hitbox = getActiveHitbox(attacker);
    const hurtbox = getHurtbox(defender);
    if (!boxesIntersect(hitbox, hurtbox)) return;
    // Sidestep: a straight-line attack travels down the old fight line and whiffs (spent for good)
    if (defender.sideEvade > 0 && !tracking) {
      if (/^(punch|kick|low_punch)$/.test(attacker.state)) {
        attacker.hasHitThisAttack = true;
        if (!simResimulating) spawnFloatingText(defender.x, defender.y - 160, 'EVADE!', '#9fd8ff');
      }
      return;
    }

    attacker.hasHitThisAttack = true;
    // Chain fighters: this normal strike connected (hit OR block) -> it counts toward the 1-2-3 chain
    // standing and jump strikes count toward the 3-hit special; crouching strikes never do
    const chainStrike = !!chainType(attacker) && !rangedChain(attacker) && /^(punch|kick)$/.test(attacker.state);
    if (chainStrike) {
      attacker.beeChain = Math.min(2, (attacker.beeChain || 0) + 1);
      attacker.beeChainTimer = CHAIN_WINDOW;   // the next hit must be thrown within 2 s, or it counts as hit 1 again
    }
    const impactX = Math.max(hurtbox.x, Math.min(hurtbox.x + hurtbox.w, hitbox.x + (attacker.facing === 1 ? hitbox.w * 0.75 : hitbox.w * 0.25)));
    const impactY = hitbox.y + hitbox.h * 0.5;

    // Jump attacks are overheads: a crouching guard can't stop them (hold back STANDING to block)
    const overheadVsCrouch = !!attacker.airAtk && (defenderCrouching || defender.holdingDown);
    const defenderCanBlock = !juggling && !overheadVsCrouch && !(pendingKO && pendingKO.loser === defender) && (
      defender.state === 'block' ||
      (defender.holdingBack &&
        defender.y >= STAGE.groundY - 1 &&
        (defender.state === 'idle' || defender.state === 'walk' || defender.state === 'crouch')));
    if (defenderCanBlock) {
      defender.state = 'block';
      defender.vx = 0;
      const chipDmg = Math.max(1, Math.round(spec.damage * 0.25));
      defender.health = devHit(defender, chipDmg, true);
      defender.beastGauge = Math.min(100, defender.beastGauge + 4.5);
      defender.blockRecoil = 8;
      attacker.beastGauge = Math.min(100, attacker.beastGauge + 0.5);
      SoundFX.playBlock();
      spawnBlockDust(impactX, impactY, defender.x >= attacker.x ? 1 : -1);
      spawnFloatingText(defender.x, defender.y - 150, 'BLOCK!', '#d9dee6');
      rumbleFor(defender, 'block');
      hitstopFrames = 4;
      if (spec.freeze) {
        // Hurricane Kick / Tiger Kick guarded: every strike still holds on contact (fighters only) + a shiver
        hitstopFrames = 0;
        fighterFreeze = spec.freeze;
        shakeFrames = Math.max(shakeFrames, 12);
        shakeIntensity = Math.max(shakeIntensity, 2.5);
      }
      // a guarded flying knee still shoves them back across the floor
      if (spec.tiger) defender.guardSlide = attacker.facing * (spec.launch ? 7 : 5.5);
      if (spec.zane) defender.guardSlide = attacker.facing * (spec.launch ? 8 : 2);
      if (spec.ascent) { attacker.ascBlocked = true; defender.guardSlide = attacker.facing * (spec.launch ? 7 : 1.5); spawnHitSparks(impactX, impactY, '#d9ccff', 6); }
      if (spec.kungfu) { defender.guardSlide = attacker.facing * (spec.launch ? 8 : 1.8); spawnHitSparks(impactX, impactY, '#ffe2b0', 6); }
      if (spec.beak) defender.guardSlide = attacker.facing * (spec.launch ? 7 : 2.5);
      if (spec.slap) {
        defender.guardSlide = attacker.facing * (spec.launch ? 8 : 1.6);
        SoundFX.playFinisher(spec.launch ? 'thunder' : 'slap');
      }
      if (spec.volley) {
        // rounds spark off the guard; the heavy shot shoves them well back
        spawnHitSparks(impactX, impactY, '#ffe9a8', 7);
        defender.guardSlide = attacker.facing * (spec.launch ? 9 : 1.6);
      }
      if (spec.blaze) {
        spawnHitSparks(impactX, impactY, '#ffb347', 10);
        defender.guardSlide = attacker.facing * (spec.launch ? 7 : 2.2);
      }
      if (spec.screw) {
        tornadoes.push({ x: impactX, y: STAGE.groundY, small: true, born: performance.now() });
        spawnHitSparks(impactX, impactY, '#d8f6ff', 8);
        defender.guardSlide = attacker.facing * (spec.launch ? 6 : 2.5);
      }
    } else {
      spec = Object.assign({}, spec, { damage: comboScaled(attacker, defender, spec.damage) });
      defender.health = devHit(defender, spec.damage);
      defender.noGravity = false;
      defender.state = 'hitstun';
      defender.hitstunFrames = spec.hitstun;
      // the sweep caught a sidestep: counter hit - longer stun, so it can be followed up
      if (trackedStep) defender.hitstunFrames += 14;
      // jump-in on a crouching fighter: big advantage, the attacker lands and recovers well before them
      if (attacker.airAtk && defenderCrouching) defender.hitstunFrames += 22;
      defender.hitFlash = 6;
      // a chain-building strike only nudges them: knocked out of reach, the 2nd / 3rd strike would whiff
      // and the special (Body Slam, Boot Snare...) could never come out
      defender.vx = attacker.facing * (chainStrike && !attacker.airAtk ? Math.min(spec.knockback, 1.4) : spec.knockback);
      if (spec.heavy && !(chainStrike && !attacker.airAtk)) defender.vy = -2.4;
      // Rock-Paper-Scissors: a jump KICK crashing onto a crouch always wins - knocked flat
      if (attacker.airAtk && attacker.state === 'kick' && defenderCrouching) {
        defender.state = 'knockdown';
        defender.knockdownFrames = 56;
        defender.vx = attacker.facing * 3.4;
        defender.vy = -3;
        spawnFloatingText(defender.x, defender.y - 175, 'COUNTER!', '#ffd23f');
      }

      attacker.comboCount++;
      attacker.comboDisplayTimer = 75;
      if (attacker === p1) {
        liveMatchScore += spec.damage * 10 + (attacker.comboCount > 1 ? attacker.comboCount * 15 : 0);
      }
      if (!attacker.isBeast) attacker.beastGauge = Math.min(100, attacker.beastGauge + 1.5);
      if (!defender.isBeast) defender.beastGauge = Math.min(100, defender.beastGauge + 5);

      if (spec.tsuper && SoundFX.playTake) SoundFX.playTake('munna_super_voice', spec.launch ? 1.0 : 0.85);   // his voice on every hit
      if (!(spec.tsuper && SoundFX.playClip('munna_super_hit', spec.launch ? 1.15 : 1))) SoundFX.playImpact(/kick/.test(attacker.state) || spec.tiger || spec.tatsu ? 'kick' : 'punch', spec.heavy);
      SoundFX.playHitVoice(defender.data.id, defender.isBeast);
      spawnHitSparks(impactX, impactY, spec.heavy ? '#ff4d6d' : '#ffd369', spec.heavy ? 18 : 11);
      if (gameOptions.bloodGore) {
        spawnBloodSpray(impactX, impactY, attacker.facing, spec.heavy ? 22 : 12);
      }
      starbursts.push({
        x: impactX,
        y: impactY,
        radius: spec.heavy ? 52 : 34,
        color: spec.heavy ? '#ff3b5c' : '#ffe169',
        life: spec.heavy ? 10 : 7,
        maxLife: spec.heavy ? 10 : 7,
        angle: nextSimRandom() * Math.PI
      });
      spawnFloatingText(defender.x, defender.y - 148, `-${spec.damage}`, spec.heavy ? '#e04f5f' : '#e6e8ee');

      // hit-stop on contact: 4 frames for a light hit, 7 for a heavy one
      hitstopFrames = spec.heavy ? 7 : 4;
      if (spec.drill) {
        if (spec.finisher) {
          // Drill Talon finisher: heavy hit-stop, big shake, gold burst
          hitstopFrames = 8;
          shakeFrames = Math.max(shakeFrames, 16);
          shakeIntensity = Math.max(shakeIntensity, 10);
          defender.vy = -5;
          SoundFX.playDrillTalon('impact');
          shockwaves.push({ x: impactX, y: impactY, r: 10, maxR: 90, color: '#ffd23f', alpha: 0.95 });
        } else {
          hitstopFrames = 3;
          spawnHitSparks(impactX, impactY, '#ffd23f', 8);
        }
      }
      if (spec.multi && !spec.finisher) {
        hitstopFrames = 3;
        spawnHitSparks(impactX, impactY, spec.color, 8);
      }
      if (spec.rise) {
        clawSlashes.push({ x: impactX, y: impactY, dir: attacker.facing, life: 12, maxLife: 12, rise: true });
        // the claw flurry drags the opponent up with the climb
        if (!spec.finisher) { defender.vy = -5.5; defender.vx = attacker.facing * 2.2; }
      } else if (attacker.isBeast && ((attacker.data.id === 'munna' && /punch|kick/.test(attacker.state)) || (attacker.data.id === 'vickey' && /punch/.test(attacker.state)))) {
        clawSlashes.push({ x: impactX, y: impactY, dir: attacker.facing, life: 9, maxLife: 9 });
      }
      if (spec.tsuper && !spec.launch) {
        // Tiger Ascent hits 1-6: knocked up off their feet (juggled; the engine carries them along)
        const k = spec.tatsuStep || 1;
        defender.state = 'knockdown';
        defender.knockdownFrames = 110;
        defender.launchFrames = Math.max(defender.launchFrames || 0, 30);
        defender.juggle = 3;
        defender.vy = -3 - k * 0.6;
        defender.vx = attacker.facing * 1.2;
        const fire = k >= 5;
        spawnHitSparks(impactX, impactY, fire ? '#ffb347' : '#9fe6ff', 8 + k * 2);
        spawnHitSparks(impactX, impactY, '#ffffff', 4 + k);
        shockwaves.push({ x: impactX, y: impactY, r: 6, maxR: 40 + k * 12, color: fire ? '#ff7a1a' : '#5fd2ff', alpha: 0.9 });
        if (fire) SoundFX.playFinisher('fireburst');
        shakeFrames = Math.max(shakeFrames, 4 + k * 2);
        shakeIntensity = Math.max(shakeIntensity, k <= 2 ? 2.5 : k <= 4 ? 4.5 : 6.5);
      } else if (spec.tiger && !spec.launch) {
        defender.hitstunFrames = Math.max(defender.hitstunFrames, 34);
        defender.vx = attacker.facing * BEAST_FINISHERS[spec.kind].kneeVx;
        defender.vy = Math.min(defender.vy || 0, -2.2);
        shakeFrames = Math.max(shakeFrames, 10);
        shakeIntensity = Math.max(shakeIntensity, 3);
      } else if (spec.ascent && !spec.launch) {
        // rising kicks 1-4: juggled up with him, always a touch above the climbing kicker
        defender.state = 'knockdown';
        defender.knockdownFrames = 100;
        defender.launchFrames = Math.max(defender.launchFrames || 0, 30);
        defender.juggle = Math.max(defender.juggle || 0, 2);
        defender.vy = Math.min(spec.tatsuStep === 0 ? -7 : Math.min(defender.vy, 0) - 3, attacker.vy - 2);
        defender.vx = attacker.facing * 3.2;
        spawnHitSparks(impactX, impactY, '#b9a3ff', 10);
        shakeFrames = Math.max(shakeFrames, 9);
        shakeIntensity = Math.max(shakeIntensity, 3);
      } else if (spec.kungfu && !spec.launch) {
        // Kung Fu strikes 1-4: rocked back a little each, stunned for the next one
        defender.hitstunFrames = Math.max(defender.hitstunFrames, 30);
        defender.vx = attacker.facing * 2.2;
        spawnHitSparks(impactX, impactY, '#ffb347', 10);
        shakeFrames = Math.max(shakeFrames, 8);
        shakeIntensity = Math.max(shakeIntensity, 3);
      } else if (spec.zane && !spec.launch) {
        // rush strikes 1-4: rocked back a little each, stunned for the next one
        defender.hitstunFrames = Math.max(defender.hitstunFrames, 26);
        defender.vx = attacker.facing * 2.6;
        spawnHitSparks(impactX, impactY, spec.mdrill ? '#f2e6c8' : '#cfd8ff', 10);
        if (spec.mdrill) spawnHitSparks(impactX, impactY, '#ffffff', 5);   // claw sparks + wind
        shakeFrames = Math.max(shakeFrames, 8);
        shakeIntensity = Math.max(shakeIntensity, 3);
      } else if (spec.volley && !spec.launch) {
        // shots 1-7: each round jolts them back a touch, stunned through the volley
        defender.hitstunFrames = Math.max(defender.hitstunFrames, 26);
        defender.vx = attacker.facing * 1.8;
        spawnHitSparks(impactX, impactY, '#ffe9a8', 8);
        spawnHitSparks(impactX, impactY, '#b3121b', 5);
      } else if (spec.slap && !spec.launch) {
        // palm slaps 1-7: rocked back half a step each, stunned through the barrage
        defender.hitstunFrames = Math.max(defender.hitstunFrames, 26);
        defender.vx = attacker.facing * 2;
        SoundFX.playFinisher('slap');
        spawnHitSparks(impactX, impactY, '#ffe08a', 9);
        shakeFrames = Math.max(shakeFrames, 8);
        shakeIntensity = Math.max(shakeIntensity, 3);
      } else if (spec.beak && !spec.launch) {
        // Beak Rush pecks 1-4: stagger them back a step each, kept stunned for the next peck
        defender.hitstunFrames = Math.max(defender.hitstunFrames, 30);
        defender.vx = attacker.facing * 3.2;
        spawnHitSparks(impactX, impactY, '#ffcf6b', 10);
        shakeFrames = Math.max(shakeFrames, 10);
        shakeIntensity = Math.max(shakeIntensity, 3);
      } else if ((spec.screw || spec.blaze) && !spec.launch) {
        // Screw Upper / Blazing Ascent hits 1-4: carried higher with every hit, kept over the riser
        const lift = BEAST_FINISHERS[spec.kind].juggleVy[Math.min(3, spec.tatsuStep)];
        defender.state = 'knockdown';
        defender.knockdownFrames = 110;
        defender.launchFrames = Math.max(defender.launchFrames || 0, 30);
        defender.juggle = 3;
        defender.vy = spec.tatsuStep === 0 ? lift : Math.min(defender.vy, 0) + lift;
        defender.vx = attacker.facing * 1.4;
        spawnHitSparks(impactX, impactY, spec.blaze ? '#ffb347' : '#d8f6ff', 12);
        shakeFrames = Math.max(shakeFrames, 12);
        shakeIntensity = Math.max(shakeIntensity, 4);
      } else if (spec.tatsu && !spec.launch) {
        // Hurricane Kick climbing juggle: each spin lifts them higher (-8, then a further -6, -5)
        const lift = (BEAST_FINISHERS.tatsu.juggleVy || [-8, -6, -5])[Math.min(2, spec.tatsuStep)];
        defender.state = 'knockdown';
        defender.knockdownFrames = 100;
        defender.launchFrames = Math.max(defender.launchFrames || 0, 30);
        defender.juggle = Math.max(defender.juggle || 0, 2);
        // carried up with him: always rising a touch faster than the climbing kicker
        defender.vy = Math.min(spec.tatsuStep === 0 ? lift : Math.min(defender.vy, 0) + lift, attacker.vy - 2);
        defender.vx = attacker.facing * 4.2;
        // EX2 Plus weight: each kick freezes both fighters on contact (7 frames) with a 2-3 px shiver;
        // the next rotation only starts once the freeze ends
        shakeFrames = Math.max(shakeFrames, 12);
        shakeIntensity = Math.max(shakeIntensity, 2.5);
      } else if (juggling && !spec.launch) {
        // air follow-up: keep them airborne a little longer (max 3 juggle hits), reduced damage
        if (defender.health > 0) defender.health = Math.min(defender.maxHealth, defender.health + Math.round(spec.damage * 0.3));
        defender.state = 'knockdown';
        defender.knockdownFrames = 100;
        defender.launchFrames = Math.max(defender.launchFrames || 0, 30);
        defender.vy = Math.min(defender.vy, -6.5);
        defender.vx = attacker.facing * 3;
        defender.juggle--;
        spawnFloatingText(defender.x, defender.y - 180, 'JUGGLE!', '#ffb347');
      }
      if (spec.launch) {
        // chain finisher: long hit-stop, big shake, then the opponent is launched into a hard
        // knockdown (the kick bounces them off the wall; the slam sends them skidding far away)
        const L = spec.launch;
        hitstopFrames = L.stop;
        defender.state = 'knockdown';
        defender.knockdownFrames = spec.slam ? 120 : 80;
        defender.launchFrames = L.launch;
        defender.vx = attacker.facing * L.launchVx;
        defender.vy = L.launchVy;
        defender.wallBounce = spec.kind === 'kick';
        defender.juggle = spec.rise || spec.kind === 'shoryu' ? 3 : 0;   // airborne follow-ups allowed until they land
        if (spec.rise) defender.knockdownFrames = 110;  // hard knockdown when they crash down
        shockwaves.push({ x: impactX, y: impactY, r: 10, maxR: spec.slam ? 130 : 100, color: L.color, alpha: 0.95 });
        SoundFX.playFinisher('impact');
      }
      // Vickey's chain: the two opening hits get a crisp 4-frame hit-stop
      const ctA = chainType(attacker);
      if (!spec.launch && !spec.freeze && (ctA === 'human' || ctA === 'branch')) hitstopFrames = spec.heavy ? 7 : 4;
      if (spec.launch) {
        shakeFrames = Math.max(shakeFrames, spec.slam ? 22 : 16);
        shakeIntensity = Math.max(shakeIntensity, spec.slam ? 13 : 10);
      } else if (spec.heavy) {
        shakeFrames = Math.max(shakeFrames, 9);
        shakeIntensity = Math.max(shakeIntensity, 5.5);
      } else if (attacker.data.humanSheet && !attacker.isBeast) {
        // photo-sheet fighters: a subtle camera kick on every landed light hit too
        shakeFrames = Math.max(shakeFrames, 3);
        shakeIntensity = Math.max(shakeIntensity, 2);
      }
    }

    if (defender.state !== 'block') {
      const big = !!spec.launch || defender.state === 'knockdown';
      rumbleFor(defender, trackedStep ? 'counter' : big ? 'launch' : spec.heavy ? 'hitHeavy' : 'hit');
      rumbleFor(attacker, trackedStep ? 'counter' : spec.heavy || big ? 'landHeavy' : 'land');
    }
    // the sweep caught them mid-sidestep: counter-hit freeze, shake and call-out
    if (trackedStep && defender.state !== 'block') {
      hitstopFrames = Math.max(hitstopFrames, 9);
      shakeFrames = Math.max(shakeFrames, 10);
      shakeIntensity = Math.max(shakeIntensity, 6);
      spawnFloatingText(defender.x, defender.y - 178, 'COUNTER!', '#ffd23f');
    }

    // Screw Upper connected (not guarded): raise the sky-high tornado pillar at their feet
    if (spec.screw && defender.state !== 'block' && !tornadoes.some((t) => t.owner === attacker && !t.released)) {
      tornadoes.push({ x: defender.x, y: STAGE.groundY, owner: attacker, target: defender, born: performance.now() });
    }
    if (spec.volley && spec.launch && attacker.hasHitThisAttack && defender.state !== 'block') {
      shockwaves.push({ x: defender.x, y: defender.y - 120, r: 12, maxR: 170, color: '#ffd36b', alpha: 0.95 });
      shakeFrames = Math.max(shakeFrames, 20);
      shakeIntensity = Math.max(shakeIntensity, 10);
    }
    if (spec.ascent && spec.launch && attacker.hasHitThisAttack && defender.state !== 'block') {
      SoundFX.playFinisher('impact');
      shockwaves.push({ x: defender.x, y: defender.y - 120, r: 12, maxR: 140, color: spec.whirl ? '#ffe066' : '#b9a3ff', alpha: 0.95 });
      shakeFrames = Math.max(shakeFrames, 16);
      shakeIntensity = Math.max(shakeIntensity, 9);
    }
    if (spec.kungfu && spec.launch && attacker.hasHitThisAttack && defender.state !== 'block') {
      SoundFX.playFinisher('thunder');
      shockwaves.push({ x: defender.x, y: defender.y - 120, r: 12, maxR: 150, color: '#ffb347', alpha: 0.95 });
      shakeFrames = Math.max(shakeFrames, 16);
      shakeIntensity = Math.max(shakeIntensity, 10);
    }
    if (spec.slap && spec.launch && attacker.hasHitThisAttack && defender.state !== 'block') {
      SoundFX.playFinisher('thunder');
      shockwaves.push({ x: defender.x, y: defender.y - 110, r: 12, maxR: 140, color: '#ffe08a', alpha: 0.95 });
      shakeFrames = Math.max(shakeFrames, 18);
      shakeIntensity = Math.max(shakeIntensity, 11);
    }
    if (spec.blaze && attacker.hasHitThisAttack) {
      // every strike (hit or guard): fire-burst impact, flame blast at the fist, orange floor flash
      const S3 = window.Stage3D;
      const live = S3 && S3.isActive() && !simResimulating;
      SoundFX.playFinisher(spec.launch ? 'fireblast' : 'fireburst');
      if (live && S3.fireFx) S3.fireFx('burst', 0, impactX, impactY, 0, spec.launch ? 2.2 : 1);
      if (live && S3.flash) S3.flash(impactX, impactY, '#ff7a1a', spec.launch ? 1.4 : 0.6);
      shakeFrames = Math.max(shakeFrames, spec.launch ? 22 : 8);
      shakeIntensity = Math.max(shakeIntensity, spec.launch ? 11 : 3);
      if (defender.state !== 'block' && spec.launch) shockwaves.push({ x: defender.x, y: defender.y - 120, r: 12, maxR: 160, color: '#ff7a1a', alpha: 0.95 });
    }
    if (spec.screw && spec.launch) {
      const tw = tornadoes.find((t) => t.owner === attacker && !t.released);
      if (tw) tw.released = performance.now() + 250;
      shakeFrames = Math.max(shakeFrames, 20);
      shakeIntensity = Math.max(shakeIntensity, 10);
    }
    if (spec.tsuper && spec.launch && attacker.hasHitThisAttack && defender.state !== 'block') {
      // the flaming finisher: fire explosion, a hard diagonal launch away from him, heavy shake
      SoundFX.playFinisher('fireblast');
      shockwaves.push({ x: defender.x, y: defender.y - 120, r: 14, maxR: 210, color: '#ff7a1a', alpha: 0.95 });
      shockwaves.push({ x: defender.x, y: defender.y - 120, r: 6, maxR: 120, color: '#fff1c2', alpha: 0.9 });
      spawnHitSparks(defender.x, defender.y - 130, '#ffb347', 26);
      spawnHitSparks(defender.x, defender.y - 130, '#ff4d1a', 16);
      defender.knockdownFrames = 110;   // hard knockdown
      const S3 = window.Stage3D;
      if (S3 && S3.isActive() && !simResimulating) {
        if (S3.fireFx) S3.fireFx('burst', 0, defender.x, defender.y - 130, 0, 2.2);
        if (S3.flash) S3.flash(defender.x, defender.y - 130, '#ff7a1a', 1.5);
      }
      shakeFrames = Math.max(shakeFrames, 26);
      shakeIntensity = Math.max(shakeIntensity, 13);
    }
    if (spec.freeze && attacker.hasHitThisAttack) {
      // Cinematic multi-strike finishers (Hurricane Kick 0.3 s, Tiger Kick 0.2 s): each connecting
      // strike, finisher included, holds both fighters; the timer, effects and stage keep moving
      // (a finisher config's `finalHold` adds extra frames on the last, launching strike only)
      const fc = spec.finisher && spec.kind && BEAST_FINISHERS[spec.kind];
      hitstopFrames = 0;
      fighterFreeze = spec.freeze + ((fc && fc.finalHold) || 0);
    }
    if (defender.health <= 0) {
      const isMidMultiFinisher = (spec.multi || spec.drill) && !spec.finisher &&
        (attacker.state === 'finisher' || attacker.state === 'drill_dive' || attacker.state === 'drill_up');
      if (isMidMultiFinisher) {
        if (!pendingKO) {
          pendingKO = { winner: attacker, loser: defender };
          koSlowMoTimer = 180;
        } else {
          koSlowMoTimer = Math.max(koSlowMoTimer, 60);
        }
        updateHUD();
      } else {
        pendingKO = null;
        handleKO(attacker, defender);
      }
    }
  }

  // Screw Upper tornado: frames 1-3 rise, 4-6 loop while the move holds, 7-8 dissolve after release.
  // The pillar is stretched to reach the top of the screen whatever the camera zoom; a guarded hit
  // gets a small ground-level vortex that plays straight through
  const TORNADO_RISE = 330, TORNADO_LOOP = 110, TORNADO_FADE = 520;
  function drawTornadoes() {
    const now = performance.now();
    for (let i = tornadoes.length - 1; i >= 0; i--) {
      const t = tornadoes[i];
      const age = now - t.born;
      let frame, alpha = 0.88;
      if (t.small) {
        frame = Math.min(8, 1 + Math.floor(age / 70));
        if (age > 640) { tornadoes.splice(i, 1); continue; }
      } else if (t.released && now >= t.released) {
        const k = (now - t.released) / TORNADO_FADE;
        if (k >= 1) { tornadoes.splice(i, 1); continue; }
        frame = 6 + Math.min(2, Math.floor(k * 3));
        alpha = 0.88 * (1 - k * 0.5);
      } else if (age < TORNADO_RISE) {
        frame = 1 + Math.floor((age / TORNADO_RISE) * 3);
      } else {
        frame = 4 + (Math.floor((age - TORNADO_RISE) / TORNADO_LOOP) % 3);
        if (age > 6000) t.released = now;   // safety: never linger
      }
      const img = getFxSprite('fx_tornado' + frame);
      if (!img) continue;
      if (t.target && !t.released) t.x += (t.target.x - t.x) * 0.15;   // stays under them
      const topY = STAGE.groundY - STAGE.groundY / VIEW.zoom - 30;       // the top edge of the view
      const h = t.small ? 170 : (t.y - topY) * Math.min(1, 0.35 + age / TORNADO_RISE * 0.65);
      const w = t.small ? 140 : 300;
      const wob = Math.sin(now * 0.02) * (t.small ? 2 : 6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, t.x - w / 2 + wob, t.y - h + 6, w, h);
      ctx.restore();
    }
  }

  function handleKO(winner, loser) {
    const koHow = winner.state === 'finisher' ? 'super' : 'ko';   // read before the K.O. changes states
    rumbleFor(loser, 'koLose');
    rumbleFor(winner, 'koWin');
    if (!simResimulating) {
      tornadoes.forEach((t) => { if (!t.released) t.released = performance.now() + 300; });
    }
    loser.state = 'ko';
    // Default KO: knocked back a couple of metres in a short arc, then a skid.
    // A finishing move that already launched harder (Rising Dragon, Soaring Kick...) keeps its launch.
    const koVx = winner.facing * 6.5, koVy = -6;
    loser.vx = Math.sign(loser.vx) === winner.facing && Math.abs(loser.vx) > Math.abs(koVx) ? loser.vx : koVx;
    loser.vy = Math.min(loser.vy || 0, koVy);
    // Cornered against the wall: the finishing blow smashes them through the fence and far beyond
    const dir = winner.facing;
    const hurricaneKO = winner.state === 'finisher' && winner.finKind === 'tatsu';
    if (hurricaneKO || (dir > 0 ? loser.x > STAGE.rightBound - 300 : loser.x < STAGE.leftBound + 300)) {
      loser.ringOut = dir;
      loser.fenceHit = false;
      loser.vx = dir * 24;
      loser.vy = -9;
      if (hurricaneKO) {
        // flung the whole width of the stage, flat and fast, into the barrier
        loser.vx = dir * 34;
        loser.vy = -6;
        loser.heavyWallKO = true;
      }
    }
    // a player-controlled winner keeps moving (walk, jump, swing at air) through the K.O. banner and
    // strikes the victory pose when the round / YOU WIN banner comes up; a CPU winner poses right away
    if (winner.isCPU) {
      winner.state = 'victory';
      if (winner.y >= STAGE.groundY) winner.vx = 0;
    } else {
      winner.koFree = true;
    }
    winner.roundsWon++;
    lastRoundBonus = null;
    awardRoundBonus(winner, koHow);

    lastRoundWinner = winner;
    loser.noGravity = false;
    winner.noGravity = false;
    if (!simResimulating) {
      SoundFX.playKO(true, loser.data.id);
      spawnDust(loser.x, STAGE.groundY);
      spawnDust(loser.x - 18, STAGE.groundY);
      spawnDust(loser.x + 18, STAGE.groundY);
      shakeFrames = 18;
      shakeIntensity = 9;
      showBanner('K.O.!', `${winner.data.name.toUpperCase()} TAKES THE ROUND`, 300);
    }
    hitstopFrames = 12;
    koSlowMoTimer = 42;
    gameMode = 'ROUND_END';
    lastRoundWinner = winner;
    if (!simResimulating) updateHUD();
  }

  function handleTimeOver() {
    gameMode = 'ROUND_END';
    [p1, p2].forEach((f) => {
      // freeze both fighters where they stand (input stops running once the round ends)
      if (f.y >= STAGE.groundY) f.vx = 0;
      if (f.state !== 'ko' && f.state !== 'knockdown') f.state = 'idle';
      f.noGravity = false;
    });
    let winner = null;
    if (p1.health > p2.health) {
      p1.roundsWon++;
      p1.state = 'victory';
      winner = p1;
    } else if (p2.health > p1.health) {
      p2.roundsWon++;
      p2.state = 'victory';
      winner = p2;
    }
    lastRoundWinner = winner;
    lastRoundBonus = null;
    if (winner) awardRoundBonus(winner, 'time');
    SoundFX.playKO(false); // time over: thud only, no KO call
    showBanner('TIME OVER!', winner ? `${winner.data.name.toUpperCase()} WINS ROUND` : 'DRAW ROUND', 180); // 3 seconds
    updateHUD();
  }

  function finishVersusRound() {
    gameMode = 'POST_MATCH_BANNER';
    if (p1.roundsWon >= winsNeeded() || p2.roundsWon >= winsNeeded()) {
      const w = p1.roundsWon >= winsNeeded() ? p1 : p2;
      const l = w === p1 ? p2 : p1;
      const tag = w === p1 ? 'PLAYER 1' : 'PLAYER 2';
      showBanner(`${tag} WINS!`, `${w.data.name.toUpperCase()} TAKES THE MATCH`, 240);
      SoundFX.playWin();
      postMatchCallback = () => {
        hudEl.classList.add('hidden');
        showMatchEndScreen(`${tag} WINS`, `${w.data.name} (${beastTag(w.data)}) defeated ${l.data.name}!`);
      };
      return;
    }
    if (!lastRoundWinner) {
      showBanner('DRAW ROUND!', `ROUND ${roundNumber} TIED`, 180);
    } else {
      showBanner(lastRoundWinner === p1 ? 'P1 WINS ROUND' : 'P2 WINS ROUND', `ROUND ${roundNumber} COMPLETE`, 180);
      SoundFX.playWin();
    }
    postMatchCallback = () => {
      roundNumber++;
      startRound();
    };
  }

  function finishOnlineRound() {
    gameMode = 'POST_MATCH_BANNER';
    if (p1.roundsWon >= winsNeeded() || p2.roundsWon >= winsNeeded()) {
      const w = p1.roundsWon >= winsNeeded() ? p1 : p2;
      const l = w === p1 ? p2 : p1;
      const iWon = (onlineRole === 'host' && w === p1) || (onlineRole === 'guest' && w === p2);
      showBanner(iWon ? 'YOU WIN!' : 'YOU LOSE!', `${w.data.name.toUpperCase()} TAKES THE MATCH`, 240);
      if (iWon) SoundFX.playWin();
      else SoundFX.playLose();
      postMatchCallback = () => {
        hudEl.classList.add('hidden');
        showMatchEndScreen(iWon ? 'YOU WIN!' : 'YOU LOSE!', `${w.data.name} (${beastTag(w.data)}) defeated ${l.data.name}!`);
      };
      return;
    }
    if (!lastRoundWinner) {
      showBanner('DRAW ROUND!', `ROUND ${roundNumber} TIED`, 180);
    } else {
      const iWonRound = (onlineRole === 'host' && lastRoundWinner === p1) || (onlineRole === 'guest' && lastRoundWinner === p2);
      showBanner(iWonRound ? 'ROUND WON!' : 'ROUND LOST', `ROUND ${roundNumber} COMPLETE`, 180);
      if (iWonRound) SoundFX.playWin();
    }
    postMatchCallback = () => {
      roundNumber++;
      startRound();
    };
  }

  // the K.O. banner is over: a winner still in the air takes no more input and falls back to the
  // floor (physics keeps running in ROUND_END); true while anyone is still landing
  function holdForKoLanding() {
    let airborne = false;
    [p1, p2].forEach((f) => {
      if (!f || !f.koFree || f.y >= STAGE.groundY - 0.5) return;
      airborne = true;
      if (!f.koLanding) {
        f.koLanding = true;
        if (f.state === 'finisher') endFinisher(f);
        f.noGravity = false;
        if (f.state !== 'jump') { f.state = 'jump'; f.stateFrame = 0; }   // a falling pose, not a frozen strike
      }
    });
    return airborne;
  }
  // a winner still under control now plants and strikes the victory pose
  function plantKoWinners() {
    [p1, p2].forEach((f) => {
      if (!f.koFree) return;
      f.koFree = false;
      f.koLanding = false;
      if (f.state === 'finisher') endFinisher(f);
      f.noGravity = false;
      f.state = 'victory';
      f.stateFrame = 0;
      if (f.y >= STAGE.groundY) f.vx = 0;
    });
  }
  function finishRoundTransition() {
    plantKoWinners();
    if (onlineRole) { finishOnlineRound(); return; }
    if (versusMode) { finishVersusRound(); return; }
    if (practiceMode) {
      // the dummy is back on its feet with full health; the beast bar starts full again
      gameMode = 'POST_MATCH_BANNER';
      showBanner('PRACTICE', 'DUMMY RESET', 120);
      postMatchCallback = () => {
        p1.roundsWon = 0;
        p2.roundsWon = 0;
        startRound();
      };
      return;
    }
    if (p1.roundsWon >= winsNeeded() || p2.roundsWon >= winsNeeded()) {
      const p1Won = p1.roundsWon >= winsNeeded();

      if (p1Won) {
        if (!runTally) runTally = freshTally();
        const matchBonus = 2000 + (p2.roundsWon === 0 ? 5000 : 0);   // match win, + flawless (no round lost)
        runTally.match += 2000;
        if (p2.roundsWon === 0) runTally.flawless += 5000;
        arcadeScore = Math.max(arcadeScore, liveMatchScore) + matchBonus;
        liveMatchScore = arcadeScore;
        if (arcadeStage < ARCADE_FINAL) {
          gameMode = 'POST_MATCH_BANNER';
          showBanner('YOU WIN!', `ADVANCING TO ${arcadeStage + 1 === ARCADE_FINAL ? 'FINAL STAGE' : `STAGE ${arcadeStage + 1}`}`, 240);
          SoundFX.playWin();
          postMatchCallback = () => {
            arcadeStage++;
            const go = () => startMatch(p1.data, arcadeOpponents[arcadeStage - 1]);
            // the Final Boss reveal plays first, before the last arena loads and the VS cards show
            if (arcadeStage === ARCADE_FINAL) finalBossIntro(p1.data, go);
            else go();
          };
          return;
        }
        if (arcadeStage === ARCADE_SECRET) { secretBossBeaten(); return; }
        const elapsedSec = Math.max(1, Math.round((Date.now() - arcadeStartTime) / 1000));
        const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
        const secs = String(elapsedSec % 60).padStart(2, '0');
        const clearTime = `${mins}:${secs}`;
        {
          const t = runTally || freshTally();
          const roundBonus = t.vitality + t.time + t.finish + t.perfect;
          const fightPts = Math.max(0, arcadeScore - roundBonus - t.match - t.flawless);   // damage and combos
          const clearBonus = 50000;
          const speedBonus = Math.max(0, 1800 - elapsedSec) * 20;           // under 30 minutes: 20 per second saved
          const oneCredit = arcadeContinues === 0 ? 30000 : 0;              // beaten without a continue
          const difficulty = DIFF_MULT[gameOptions.difficulty] ? gameOptions.difficulty : 'medium';
          const mult = DIFF_MULT[difficulty];
          const subtotal = arcadeScore + clearBonus + speedBonus + oneCredit;
          const score = Math.round(subtotal * mult);
          championPending = {
            fighterId: p1.data.id, fighterName: p1.data.name, difficulty, continues: arcadeContinues, clearTime, score,
            lines: [
              ['FIGHT POINTS (DAMAGE & COMBOS)', fightPts],
              ['VITALITY BONUS', t.vitality],
              ['TIME BONUS', t.time],
              [`K.O. BONUS${t.supers ? ` (${t.supers} FINISHER K.O.)` : ''}`, t.finish],
              [`PERFECT BONUS${t.perfects ? ` (x${t.perfects})` : ''}`, t.perfect],
              ['MATCH WINS', t.match],
              ['FLAWLESS MATCHES', t.flawless],
              ['CHAMPION CLEAR BONUS', clearBonus],
              [`SPEED BONUS (${clearTime})`, speedBonus],
              [arcadeContinues ? `NO-CONTINUE BONUS (${arcadeContinues} CONTINUE${arcadeContinues > 1 ? 'S' : ''} USED)` : 'NO-CONTINUE BONUS', oneCredit],
              [`DIFFICULTY: ${difficulty.toUpperCase()}`, 'x' + mult]
            ]
          };
          liveMatchScore = score;
        }
        // this fighter's ending and artwork are earned now, whatever happens in the secret fight
        arcadeClearedBy = p1.data;
        if (!arcadeDevRun && window.Story && window.Story.has(p1.data.id, 'ending')) window.Story.unlock(p1.data.id, 'wet');
        // the story is beaten: unlocks the Final Boss movie in the Gallery
        try { localStorage.setItem('br_story_cleared', '1'); } catch {}
        // a run with dev switches on is not a real clear: no Hall of Champions record
        if (arcadeDevRun) championPending = null;
        gameMode = 'POST_MATCH_BANNER';
        // HARD / BRUTAL: the principal is waiting (the secret 11th fight)
        const secret = FIGHTERS.find((f) => f.secret);
        if (secret && (gameOptions.difficulty === 'hard' || gameOptions.difficulty === 'brutal')) {
          showBanner('YOU WIN!', 'WAIT... A NEW CHALLENGER APPROACHES!', 300);
          SoundFX.playWin();
          postMatchCallback = () => {
            SoundFX.stopBossBGM();
            arcadeStage = ARCADE_SECRET;
            const S3 = window.Stage3D;
            const home = S3 && S3.STAGES ? S3.STAGES.findIndex((st) => st.id === 'aldermoor') : -1;
            nextStageIdx = home >= 0 ? home : null;
            tellStory(p1.data, 'attendance', () => startMatch(p1.data, secret));
          };
          return;
        }
        showBanner('YOU WIN!', 'TOURNAMENT CHAMPION!', 240);
        SoundFX.playWin();
        postMatchCallback = arcadeEnding;
      } else {
        // Arcade loss: the CONTINUE? countdown. Continuing picks a fighter (any) and refights this
        // stage; at 0 it is GAME OVER (the unfinished run is not stored). Losing the secret fight
        // can be continued too - left to run out, the already-cleared run rolls its ending instead
        arcadeLost = true;
        const secretLoss = arcadeStage === ARCADE_SECRET;
        if (secretLoss) arcadeOutcome = 'lost';
        gameMode = 'POST_MATCH_BANNER';
        showBanner('YOU LOSE!', secretLoss ? `${p2.data.name.toUpperCase()} REMAINS UNDEFEATED` : `${p2.data.name.toUpperCase()} TAKES THE MATCH`, 240);
        SoundFX.playLose();
        postMatchCallback = () => showContinueScreen(p2.data, secretLoss ? arcadeEnding : goToMenu);
      }
    } else {
      const localWon = lastRoundWinner === p1;
      const isDraw = !lastRoundWinner;
      gameMode = 'POST_MATCH_BANNER';
      if (isDraw) {
        showBanner('DRAW ROUND!', `ROUND ${roundNumber} TIED`, 180);
      } else {
        showBanner(
          localWon ? 'YOU WIN!' : 'YOU LOSE!',
          `ROUND ${roundNumber} COMPLETE`,
          180
        );
        if (localWon) SoundFX.playWin();
        else SoundFX.playLose();
      }
      postMatchCallback = () => {
        roundNumber++;
        startRound();
      };
    }
  }

  // Ring-out bodies beyond the broken fence: the 3D stage says what is under the body's centre on the
  // fight line. Solid ground: land / skid on it. Open drop or water: once the centre (more than half the
  // body) is past the edge it tips over and falls, clipped at the edge so it drops out of sight
  // behind it; water takes a splash and the body sinks.
  const PX_PER_M_2D = 100;   // matches Stage3D's PX_PER_M
  function ringOutFloor(f) {
    if (f.outFall) return Infinity;
    const S3 = stage3d();
    const s = S3 && S3.surfaceAt ? S3.surfaceAt(f.x) : { y: 0, water: false };
    if (s && !s.water && s.y > -1.2) return STAGE.groundY - s.y * PX_PER_M_2D;
    f.outFall = true;
    f.clipY = STAGE.groundY + 4;
    if (s && s.water) {
      f.outWater = STAGE.groundY - s.y * PX_PER_M_2D;
      f.clipY = f.outWater;
    }
    // sliding off the edge: keep enough outward drift that it tips over rather than dropping straight
    if (f.y >= STAGE.groundY - 2) f.vx = f.ringOut * Math.max(Math.abs(f.vx), 2.2);
    return Infinity;
  }

  function splashAt(x, y, speed) {
    const n = 26 + Math.min(20, Math.round(speed * 2));
    for (let i = 0; i < n; i++) {
      const up = 3 + Math.random() * (5 + speed * 0.5);
      particles.push({
        x: x + (Math.random() - 0.5) * 70,
        y: y - 2,
        vx: (Math.random() - 0.5) * 5,
        vy: -up,
        grav: 0.32,
        life: 26 + Math.random() * 16,
        maxLife: 42,
        color: i % 3 ? '#d9f1ff' : '#8cc9ea',
        size: 2.5 + Math.random() * 4
      });
    }
    for (let i = 0; i < 8; i++) {
      // low spray ring
      particles.push({ x: x + (Math.random() - 0.5) * 120, y: y - 1, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 1.2, life: 30, maxLife: 30, color: '#eef8ff', size: 4 + Math.random() * 4 });
    }
    SoundFX.playSplash && SoundFX.playSplash(speed > 6);
    shakeFrames = Math.max(shakeFrames, 8);
    shakeIntensity = Math.max(shakeIntensity, 5);
  }

  function applyPhysics(f) {
    const prevX = f.x;
    f.x += f.vx;
    f.y += f.vy;
    if (f.launchFrames > 0) f.launchFrames--;

    const floating = f.noGravity && (f.state === 'drill_up' || f.state === 'drill_dive');
    const floorY = f.ringOut && f.fenceHit ? ringOutFloor(f) : STAGE.groundY;
    if (f.y < floorY) {
      if (!floating) f.vy += STAGE.gravity;
      if (f.outWater != null && f.y > f.outWater) {
        // under water: heavy drag, a slow sink out of sight
        if (!f.splashed) {
          f.splashed = true;
          splashAt(f.x, f.outWater, Math.abs(f.vy));
          f.vx *= 0.35;
        }
        f.vy = Math.min(f.vy, 1.3);
        f.vx *= 0.9;
      }
      if (f.outFall && f.y > STAGE.groundY + 900) { f.y = STAGE.groundY + 900; f.vy = 0; f.vx = 0; }
    } else {
      if (f.vy > 2.5) spawnDust(f.x, STAGE.groundY);
      // body slams into the floor: knockdowns, launches and KOs
      if (f.vy > 1.5 && (f.state === 'ko' || f.state === 'knockdown')) SoundFX.playFall(f.state === 'ko' || f.vy > 6);
      if (f.juggle && f.vy > 0) f.juggle = 0;
      f.y = floorY;
      f.vy = 0;
    }

    if (f.state === 'knockdown') {
      // Launched by a Beast eruption: barely any drag in the air, then a long skid on landing
      f.vx *= f.launchFrames > 0 ? (f.y < STAGE.groundY ? 0.995 : 0.975) : 0.94;
    } else if (f.state === 'ko' && !f.ringOut) {
      // KO body: carried through the air, then skids to a stop
      f.vx *= f.y < STAGE.groundY ? 0.985 : 0.88;
    } else if (f.state === 'hitstun' && !f.ringOut) {
      f.vx *= 0.86;
    } else if (f.state === 'victory' && f.y >= STAGE.groundY) {
      // the winner plants their feet: no sliding off on leftover walk / attack momentum
      f.vx *= 0.6;
      if (Math.abs(f.vx) < 0.05) f.vx = 0;
    }

    if (f.guardSlide) {
      // pushed back while guarding (blocking pins vx to 0, so the shove rides on its own)
      f.x += f.guardSlide;
      f.guardSlide *= 0.84;
      if (Math.abs(f.guardSlide) < 0.1) f.guardSlide = 0;
    }
    let minX = f.state === 'knockdown' || f.state === 'ko' ? STAGE.leftBound + 20 : STAGE.leftBound;
    let maxX = f.state === 'knockdown' || f.state === 'ko' ? STAGE.rightBound - 20 : STAGE.rightBound;
    if (f.ringOut) {
      // through the fence (ring at 13.4 m = wall + 100px) and well out beyond it
      if (f.ringOut > 0) maxX = STAGE.rightBound + 1500; else minX = STAGE.leftBound - 1500;
      f.vx *= f.y < STAGE.groundY ? 0.993 : 0.93;
      if (!f.fenceHit && (f.ringOut > 0 ? f.x > STAGE.rightBound + 100 : f.x < STAGE.leftBound - 100)) {
        f.fenceHit = true;
        if (window.Stage3D && window.Stage3D.breakFence) window.Stage3D.breakFence(f.ringOut);
        SoundFX.playFenceBreak();
        if (f.heavyWallKO) {
          // Hurricane Kick KO: a heavy wall-splat impact before the barrier gives way
          SoundFX.playFinisher('slam');
          hitstopFrames = Math.max(hitstopFrames, 10);
          shockwaves.push({ x: f.x, y: f.y - 100, r: 16, maxR: 170, color: '#bfefff', alpha: 0.95 });
          f.vy = Math.min(f.vy, -5);
        }
        shakeFrames = Math.max(shakeFrames, 18);
        shakeIntensity = Math.max(shakeIntensity, 11);
        hitstopFrames = Math.max(hitstopFrames, 5);
        spawnHitSparks(f.x, f.y - 90, '#e8e2d0', 16);
      }
    }
    const hitWall = f.x < minX || f.x > maxX;
    f.x = Math.max(minX, Math.min(maxX, f.x));
    if (hitWall && f.launchFrames > 0 && Math.abs(f.vx) > 6) {
      // Slammed into the invisible arena wall
      spawnDust(f.x, Math.min(f.y, STAGE.groundY));
      // Heavy knockback / beast throw: the fence panels at that wall fracture.
      // Intact panels elsewhere stay solid; everything is rebuilt at the next round.
      if (Math.abs(f.vx) > 8.5) {
        const S3w = stage3d();
        if (S3w && S3w.breakFence && S3w.breakFence(f.x > STAGE.rightBound - 50 ? 1 : -1)) {
          SoundFX.playFenceBreak();
          hitstopFrames = Math.max(hitstopFrames, 4);
          spawnHitSparks(f.x, f.y - 90, '#e8e2d0', 14);
        }
      }
      shakeFrames = Math.max(shakeFrames, 10);
      shakeIntensity = Math.max(shakeIntensity, 6);
      if (f.wallBounce) {
        // crescent-kick wall bounce: rebound off the wall and pop back up
        f.wallBounce = false;
        f.vx = -f.vx * 0.38;
        f.vy = Math.min(f.vy, -6);
        hitstopFrames = Math.max(hitstopFrames, 4);
        spawnHitSparks(f.x, f.y - 90, '#e8e2d0', 12);
        SoundFX.playFall(true);
      } else {
        f.vx = -f.vx * 0.05;
      }
    }
    // Tekken-style: the camera keeps both fighters framed, so they can't drift further apart than
    // this - except mid-launch; afterwards the gap may only shrink (never a snap back)
    const other = f === p1 ? p2 : p1;
    if (other && f.state !== 'ko' && other.state !== 'ko' && !(f.launchFrames > 0) && !(other.launchFrames > 0)) {
      const sep = Math.abs(f.x - other.x);
      const allowed = Math.max(MAX_SEP, Math.abs(prevX - other.x));
      if (sep > allowed) f.x = other.x + Math.sign(f.x - other.x) * allowed;
    }

    if (f.trailHealth > f.health) {
      f.trailHealth = Math.max(f.health, f.trailHealth - 0.55);
    }

    if (f.isBeast && f.state !== 'transform' && gameMode === 'FIGHT') {
      f.beastGauge = Math.max(0, f.beastGauge - (f.beastDrainRate || 0.05));
      // an empty bar never cuts a beast special short (Maximum Falcon, Drill Talon...): the revert waits
      // until the move has ended and control is back
      const inSpecial = f.state === 'finisher' || /^drill_/.test(f.state);
      if (f.beastGauge <= 0 && !inSpecial) {
        f.isBeast = false;
        spawnFloatingText(f.x, f.y - 160, 'REVERT', '#8a92a6');
      }
    }

    if (f.hitFlash > 0) f.hitFlash--;
    if (f.blockRecoil > 0) f.blockRecoil--;
    if (f.comboDisplayTimer > 0) {
      f.comboDisplayTimer--;
      if (f.comboDisplayTimer <= 0) f.comboCount = 0;
    }
  }

  function resolvePushbox() {
    if (p1.state === 'ko' || p2.state === 'ko' || p1.state === 'knockdown' || p2.state === 'knockdown') return;
    // Maximum Falcon rushes straight through them: no shoving while it runs
    if ((p1.state === 'finisher' && p1.finKind === 'maxfalcon') || (p2.state === 'finisher' && p2.finKind === 'maxfalcon')) return;
    // A jumping fighter sails over the other's head instead of being shoved back (cross-up)
    const airborne = p1.y < STAGE.groundY - 1 || p2.y < STAGE.groundY - 1;
    if (airborne && Math.abs(p1.y - p2.y) > 40) return;
    const b1 = getPushbox(p1);
    const b2 = getPushbox(p2);
    if (!boxesIntersect(b1, b2)) return;

    const minDist = pushHalf(p1) + pushHalf(p2);
    const dx = p2.x - p1.x;
    const push = (minDist - Math.abs(dx)) / 2;
    const dir = dx >= 0 ? 1 : -1;
    p1.x = Math.max(STAGE.leftBound, Math.min(STAGE.rightBound, p1.x - dir * push));
    p2.x = Math.max(STAGE.leftBound, Math.min(STAGE.rightBound, p2.x + dir * push));
  }

  function drawDebugBoxes() {
    if ((!debugBoxes && !(devLive() && devOpts.hitboxes)) || !p1 || !p2) return;
    [p1, p2].forEach((f) => {
      const push = getPushbox(f);
      const hurt = getHurtbox(f);
      const hit = getActiveHitbox(f);

      ctx.save();
      ctx.lineWidth = 2;

      // Green = Hurtbox
      ctx.strokeStyle = 'rgba(50, 230, 110, 0.9)';
      ctx.fillStyle = 'rgba(50, 230, 110, 0.14)';
      ctx.fillRect(hurt.x, hurt.y, hurt.w, hurt.h);
      ctx.strokeRect(hurt.x, hurt.y, hurt.w, hurt.h);

      // Blue = Pushbox
      ctx.strokeStyle = 'rgba(40, 150, 255, 0.95)';
      ctx.fillStyle = 'rgba(40, 150, 255, 0.16)';
      ctx.fillRect(push.x, push.y, push.w, push.h);
      ctx.strokeRect(push.x, push.y, push.w, push.h);

      // Red = Active Hitbox
      if (hit) {
        ctx.strokeStyle = 'rgba(255, 45, 70, 0.95)';
        ctx.fillStyle = 'rgba(255, 45, 70, 0.28)';
        ctx.fillRect(hit.x, hit.y, hit.w, hit.h);
        ctx.strokeRect(hit.x, hit.y, hit.w, hit.h);
      }
      ctx.restore();
    });
  }

  function spawnBloodSpray(x, y, dir, count) {
    if (simResimulating) return;
    for (let i = 0; i < count; i++) {
      const speed = 2.5 + Math.random() * 6.5;
      const spread = (Math.random() - 0.35) * 1.1;
      bloodDrops.push({
        x,
        y,
        vx: dir * Math.cos(spread) * speed + (Math.random() - 0.5) * 2.5,
        vy: -2.0 - Math.random() * 5.0,
        size: 2.5 + Math.random() * 4.5,
        color: Math.random() < 0.45 ? '#8c0812' : '#d91122',
        life: 45 + Math.random() * 25
      });
    }
  }

  // Tekken-style guard effect: a burst of silver dust thrown off the guard (away from the
  // attacker), soft silver puffs and a few white glints - no coloured ring
  function spawnBlockDust(x, y, away) {
    if (simResimulating) return;
    const S3 = stage3d();
    if (S3 && S3.flash) S3.flash(x, y, '#dfe6ee', 0.45);
    // Real 3D silver dust in the arena when the 3D stage is running; 2D fallback otherwise
    // The 3D cloud sits behind the 2D sprites, so a light 2D sparkle layer stays in front of them
    const in3D = !!(S3 && S3.blockDust);
    if (in3D) S3.blockDust(x, y, away);
    const silver = ['#f4f6fa', '#dfe4eb', '#c4cad4', '#a9b1bd', '#eef1f6'];
    for (let i = 0; i < (in3D ? 12 : 24); i++) {
      const ang = (away > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 2.4;
      const spd = 1.4 + Math.random() * 4.6;
      particles.push({
        x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 26,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 0.6,
        drag: 0.88, grav: -0.025, grow: 0.06,
        life: 26 + Math.random() * 18, maxLife: 44,
        color: silver[i % silver.length], size: 2 + Math.random() * 3
      });
    }
    for (let i = 0; i < (in3D ? 0 : 4); i++) {
      particles.push({
        x: x + away * (4 + Math.random() * 10), y: y + (Math.random() - 0.5) * 22,
        vx: away * (0.6 + Math.random() * 1.2), vy: -0.3 - Math.random() * 0.4,
        drag: 0.9, grow: 0.55,
        life: 24 + Math.random() * 8, maxLife: 32,
        color: 'rgba(214, 220, 230, 0.34)', size: 8 + Math.random() * 6
      });
    }
    for (let i = 0; i < 5; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 22, y: y + (Math.random() - 0.5) * 30,
        vx: away * Math.random() * 1.5, vy: (Math.random() - 0.5) * 1.2,
        drag: 0.85, glint: true,
        life: 14 + Math.random() * 8, maxLife: 22,
        color: '#ffffff', size: 7 + Math.random() * 6
      });
    }
  }

  // High Roller: one pistol shot - gunshot sample (clipped so the volley stays crisp), muzzle flash,
  // tracer, an ejected brass casing, a stage flash and a micro-shake. Fires whether or not it lands
  function fireShot(f, seg) {
    const cfg = BEAST_FINISHERS.volley;
    const heavy = seg >= cfg.hits - 1;
    if (!simResimulating) {
      SoundFX.playClip('sarin_gun', heavy ? 1 : 0.75, heavy ? 0.82 : 0.96 + Math.random() * 0.1, heavy ? 1.4 : 0.3);
      if (heavy) SoundFX.playFinisher('gunboom');
    }
    shakeFrames = Math.max(shakeFrames, heavy ? 10 : 4);
    shakeIntensity = Math.max(shakeIntensity, heavy ? 6 : 1.6);
    if (simResimulating) return;
    const s = getFighterScale(f);
    // the two pistols alternate between a high and a low hand (the heavy shot is the two together)
    const mx = f.x + f.facing * (heavy ? 150 : 132) * s;
    const my = f.y - (heavy ? 158 : seg % 2 ? 140 : 162) * s;
    particles.push({ x: mx, y: my, vx: 0, vy: 0, life: heavy ? 9 : 5, maxLife: heavy ? 9 : 5, color: '#fff2b0', size: (heavy ? 30 : 17) * s, muzzle: f.facing });
    particles.push({ x: mx, y: my, vx: 0, vy: 0, life: 4, maxLife: 4, color: '#ffe9a8', size: 1, tracer: f.facing * (heavy ? 520 : 420) * s, w: heavy ? 4 : 2 });
    particles.push({ x: f.x + f.facing * 70 * s, y: my - 6, vx: -f.facing * (1.5 + Math.random() * 2), vy: -3.5 - Math.random() * 2, grav: 0.38,
      life: 34, maxLife: 34, color: '#d9a536', size: 2.2 * s, casing: Math.random() * 6, floorY: STAGE.groundY - 2 });
    for (let i = 0; i < (heavy ? 3 : 1); i++) {
      particles.push({ x: mx + f.facing * 8, y: my, vx: f.facing * (0.6 + Math.random()), vy: -0.4 - Math.random() * 0.5, drag: 0.94, grow: 0.5,
        life: 26, maxLife: 26, color: 'rgba(200,200,205,0.45)', size: 5 * s });
    }
    const S3 = stage3d();
    if (S3 && S3.flash) S3.flash(mx, my, '#ffcc66', heavy ? 1.4 : 0.55);
  }

  function spawnHitSparks(x, y, color, count) {
    if (simResimulating) return;
    const S3 = stage3d();
    if (S3 && S3.flash) S3.flash(x, y, typeof color === 'string' && color[0] === '#' ? color : '#ffd27a', Math.min(1.3, 0.35 + count * 0.05));
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 5.8;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 14 + Math.random() * 10,
        maxLife: 24,
        color,
        size: 2.5 + Math.random() * 3.5
      });
    }
  }

  function spawnDust(x, y) {
    if (simResimulating) return;
    for (let i = 0; i < 5; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y - 3,
        vx: (Math.random() - 0.5) * 2.0,
        vy: -Math.random() * 1.4,
        life: 16,
        maxLife: 16,
        color: '#6b7280',
        size: 3.5 + Math.random() * 3
      });
    }
  }

  function spawnFloatingText(x, y, text, color) {
    if (simResimulating) return;
    floatingTexts.push({ x, y, text, color, life: 38 });
  }

  let lastHudTimer = -1;
  let lastHudScore = -1;
  let lastHudRound = -1;
  const lastHudNames = { p1: null, p2: null };
  const lastFighterHud = { p1: {}, p2: {} };

  function updateHUD() {
    if (!p1 || !p2) return;

    // names follow the fighters themselves: a new match starts at round 1 again, so a round-only
    // check kept the previous match's names (e.g. Krishna's HUD reading NIRBHAYA RISAL)
    if (lastHudNames.p1 !== p1.data.name || lastHudNames.p2 !== p2.data.name) {
      lastHudNames.p1 = p1.data.name; lastHudNames.p2 = p2.data.name;
      document.getElementById('p1-name').textContent = p1.data.name.toUpperCase();
      document.getElementById('p2-name').textContent = p2.data.name.toUpperCase();
    }
    if (lastHudRound !== roundNumber) {
      lastHudRound = roundNumber;
      document.getElementById('round-label').textContent = `ROUND ${roundNumber}`;

      const stageBadge = document.getElementById('stage-badge');
      if (stageBadge) {
        stageBadge.textContent = practiceMode ? 'PRACTICE' : versusMode ? 'VERSUS' : arcadeStage === ARCADE_SECRET ? 'SECRET STAGE' : arcadeStage === ARCADE_FINAL ? 'FINAL STAGE' : `STAGE ${arcadeStage}`;
        stageBadge.classList.toggle('boss', bossStage() && !versusMode && !practiceMode);
      }
    }

    if (lastHudTimer !== roundTimer) {
      lastHudTimer = roundTimer;
      const timerBox = document.getElementById('timer-box');
      timerBox.textContent = practiceMode ? '\u221e' : String(roundTimer).padStart(2, '0');
      timerBox.classList.toggle('urgent', !practiceMode && roundTimer <= 15);
    }

    if (hudScoreBox && lastHudScore !== liveMatchScore) {
      lastHudScore = liveMatchScore;
      hudScoreBox.textContent = `SCORE: ${liveMatchScore}`;
    }

    updateFighterHUD('p1', p1);
    updateFighterHUD('p2', p2);

    if (!isMobileDevice()) {
      const keyMap = { KeyA: 'hud-key-A', KeyS: 'hud-key-S', KeyX: 'hud-key-X' };
      Object.entries(keyMap).forEach(([code, elId]) => {
        const el = document.getElementById(elId);
        if (el) el.classList.toggle('active', PLAYER_INPUT[0].held.has(code));
      });
    }
  }

  function updateFighterHUD(prefix, f) {
    const cache = lastFighterHud[prefix];
    const hpPct = Math.max(0, Math.round((f.health / f.maxHealth) * 1000) / 10);
    const trailPct = Math.max(0, Math.round((f.trailHealth / f.maxHealth) * 1000) / 10);

    if (cache.hpPct !== hpPct) {
      cache.hpPct = hpPct;
      const fill = document.getElementById(`${prefix}-health-fill`);
      fill.style.width = `${hpPct}%`;
      fill.classList.toggle('low', hpPct < 28);
    }
    if (cache.trailPct !== trailPct) {
      cache.trailPct = trailPct;
      document.getElementById(`${prefix}-health-trail`).style.width = `${trailPct}%`;
    }

    if (cache.beastName !== f.data.beastName) {
      cache.beastName = f.data.beastName;
      cache.superReady = undefined;
      const beastLabel = document.getElementById(`${prefix}-beast-label`);
      if (beastLabel) {
        beastLabel.textContent = beastTag(f.data).toUpperCase();
      }
      // a fighter without a beast: the ready call-out offers his blood arts instead
      const readyEl = document.getElementById(`${prefix}-beast-ready`);
      const readyTxt = readyEl && (readyEl.querySelector('span') || readyEl);
      if (readyTxt) {
        if (readyTxt.__beastTxt == null) readyTxt.__beastTxt = readyTxt.innerHTML;
        readyTxt.innerHTML = !f.data.noBeast ? readyTxt.__beastTxt
          : readyEl.classList.contains('beast-ready-callout') ? 'PRESS <kbd>X</kbd> MIST STEP / BITE!' : 'BLOOD READY';
        if (GP && GP.refreshPrompts) GP.refreshPrompts(readyEl);
      }
      if (prefix === 'p1') {
        // the X key hint and the touch X button name what X does for this fighter
        const pill = document.querySelector('#hud-key-X span'), tb = document.querySelector('.touch-btn.act-x small');
        if (pill) { if (pill.__t == null) pill.__t = pill.innerHTML; pill.innerHTML = f.data.noBeast ? `${esc(f.data.gaugeName || 'Gauge')} (&ge;25% Gauge)` : pill.__t; }
        if (tb) { if (tb.__t == null) tb.__t = tb.textContent; tb.textContent = f.data.noBeast ? 'BLOOD' : tb.__t; }
      }
    }

    const beastRound = Math.round(f.beastGauge * 10) / 10;
    const ready = f.data.noBeast ? f.beastGauge >= BEAST_FINISHERS.mist.cost : !f.isBeast && f.beastGauge >= 50;
    if (cache.beastRound !== beastRound || cache.isBeast !== f.isBeast) {
      cache.beastRound = beastRound;
      const beastFill = document.getElementById(`${prefix}-beast-fill`);
      beastFill.style.width = `${beastRound}%`;
      beastFill.classList.toggle('ready', ready);
      beastFill.classList.toggle('active', f.isBeast);
    }

    if (cache.isBeast !== f.isBeast || cache.beastNameBadge !== f.data.beastName) {
      cache.isBeast = f.isBeast;
      cache.beastNameBadge = f.data.beastName;
      const badge = document.getElementById(`${prefix}-form-badge`);
      badge.textContent = f.isBeast ? `BEAST: ${f.data.beastName.toUpperCase()}` : f.data.noBeast ? f.data.beastName.toUpperCase() : 'HUMAN';
      badge.className = `form-badge ${f.isBeast ? 'beast' : 'human'}`;
    }

    if (cache.ready !== ready) {
      cache.ready = ready;
      document.getElementById(`${prefix}-beast-ready`).classList.toggle('hidden', !ready);
    }
    // SUPER ready (Munna, human form, gauge full): the call-out names it, the bar burns gold and the
    // touch 3D button turns into a flashing SUPER button
    const superReady = !!f.data.superMove && !f.isBeast && f.beastGauge >= 50 ? (f.beastGauge >= 100 ? 2 : 1) : 0;
    if (cache.superReady !== superReady) {
      cache.superReady = superReady;
      const readyEl = document.getElementById(`${prefix}-beast-ready`);
      const readyTxt = readyEl && (readyEl.querySelector('span') || readyEl);
      if (readyTxt) {
        if (readyTxt.__beastTxt == null) readyTxt.__beastTxt = readyTxt.innerHTML;
        readyTxt.innerHTML = superReady
          ? (readyEl.classList.contains('beast-ready-callout') ? `PRESS <kbd>D</kbd> SUPER${superReady === 2 ? ' x2' : ''}! &bull; <kbd>X</kbd> BEAST` : superReady === 2 ? 'SUPER x2 READY' : 'SUPER READY')
          : readyTxt.__beastTxt;
        readyEl.classList.toggle('super-ready', !!superReady);
        if (GP && GP.refreshPrompts) GP.refreshPrompts(readyEl);   // D -> Y / triangle on a pad
      }
      const fillEl = document.getElementById(`${prefix}-beast-fill`);
      if (fillEl) fillEl.classList.toggle('super', !!superReady);
      if (prefix === 'p1') {
        const tb = document.querySelector('.touch-btn.act-d');
        if (tb) {
          const sp = tb.querySelector('span'), sm = tb.querySelector('small');
          if (sp.__t == null) { sp.__t = sp.textContent; sm.__t = sm.textContent; }
          sp.textContent = superReady ? 'SUPER' : sp.__t;
          sm.textContent = superReady === 2 ? 'x2' : superReady ? 'TIGER' : sm.__t;
          tb.classList.toggle('super-ready', !!superReady);
        }
      }
    }

    const showCombo = f.comboCount >= 2 && f.comboDisplayTimer > 0;
    const comboKey = showCombo ? f.comboCount : 0;
    if (cache.comboKey !== comboKey) {
      cache.comboKey = comboKey;
      const comboEl = document.getElementById(`${prefix}-combo`);
      if (showCombo) {
        comboEl.textContent = `${f.comboCount} HIT COMBO!`;
        comboEl.classList.remove('hidden');
      } else {
        comboEl.classList.add('hidden');
      }
    }

    if (cache.roundsWon !== f.roundsWon) {
      cache.roundsWon = f.roundsWon;
      const pipBox = document.getElementById(`${prefix}-rounds`);
      while (pipBox.children.length < winsNeeded()) pipBox.appendChild(Object.assign(document.createElement('span'), { className: 'pip' }));
      while (pipBox.children.length > winsNeeded()) pipBox.lastElementChild.remove();
      const pips = pipBox.children;
      for (let i = 0; i < pips.length; i++) {
        pips[i].classList.toggle('won', i < f.roundsWon);
      }
    }
  }

  // 2D fallback stage (only used when WebGL is unavailable; the real stage is 3D in stage3d.js)
  let mobileStageCacheCanvas = null;
  let mobileStageCacheKey = '';

  function renderStageToContext(targetCtx) {
    const sky = targetCtx.createLinearGradient(0, 0, 0, STAGE.floorTopY);
    sky.addColorStop(0, '#07080d');
    sky.addColorStop(0.55, '#151824');
    sky.addColorStop(1, '#261822');
    targetCtx.fillStyle = sky;
    targetCtx.fillRect(0, 0, STAGE.width, STAGE.floorTopY);

    // Polished Wooden Dojo Floor (starts at floorTopY; fighters stand in the middle at groundY)
    const floorH = STAGE.height - STAGE.floorTopY;
    const woodGrad = targetCtx.createLinearGradient(0, STAGE.floorTopY, 0, STAGE.height);
    woodGrad.addColorStop(0, '#5a3821');
    woodGrad.addColorStop(0.45, '#422716');
    woodGrad.addColorStop(1, '#24140b');
    targetCtx.fillStyle = woodGrad;
    targetCtx.fillRect(0, STAGE.floorTopY, STAGE.width, floorH);

    // Subtle horizontal plank bands
    targetCtx.fillStyle = 'rgba(255, 210, 160, 0.04)';
    targetCtx.fillRect(0, STAGE.floorTopY + 18, STAGE.width, 20);
    targetCtx.fillRect(0, STAGE.floorTopY + 64, STAGE.width, 24);

    // Perspective plank seams
    targetCtx.strokeStyle = 'rgba(18, 9, 4, 0.55)';
    targetCtx.lineWidth = 2;
    targetCtx.beginPath();
    for (let y = STAGE.floorTopY + 18; y < STAGE.height; y += 26) {
      targetCtx.moveTo(0, y);
      targetCtx.lineTo(STAGE.width, y);
    }
    for (let i = -6; i <= 6; i++) {
      targetCtx.moveTo(480 + i * 74, STAGE.floorTopY);
      targetCtx.lineTo(480 + i * 140, STAGE.height);
    }
    targetCtx.stroke();

    // Crisp wooden floor horizon trim
    targetCtx.strokeStyle = '#9c6b3b';
    targetCtx.lineWidth = 3;
    targetCtx.beginPath();
    targetCtx.moveTo(0, STAGE.floorTopY);
    targetCtx.lineTo(STAGE.width, STAGE.floorTopY);
    targetCtx.stroke();
  }

  function drawStage() {
    if (stage3d()) {
      // 3D stage renders behind this transparent canvas
      ctx.clearRect(-40, -40, STAGE.width + 80, STAGE.height + 80);
      return;
    }
    if (isMobileDevice()) {
      const cacheKey = 'fallback';
      if (!mobileStageCacheCanvas || mobileStageCacheKey !== cacheKey) {
        if (!mobileStageCacheCanvas) {
          mobileStageCacheCanvas = document.createElement('canvas');
          mobileStageCacheCanvas.width = STAGE.width;
          mobileStageCacheCanvas.height = STAGE.height;
        }
        const cctx = mobileStageCacheCanvas.getContext('2d');
        renderStageToContext(cctx);
        mobileStageCacheKey = cacheKey;
      }
      ctx.drawImage(mobileStageCacheCanvas, 0, 0);
      return;
    }
    renderStageToContext(ctx);
  }

  function drawBackgroundProps() {
    if (!bgProps.length || stage3d()) return;
    ctx.save();
    for (let i = 0; i < bgProps.length; i++) {
      const prop = bgProps[i];
      const def = STAGE_PROP_DEFS[prop.propIdx];
      if (!def || !def.img || !def.img.complete || def.img.naturalWidth <= 0) continue;
      const aspect = def.img.naturalWidth / def.img.naturalHeight;
      const drawH = def.targetH;
      const drawW = drawH * aspect;
      ctx.save();
      ctx.translate(prop.x, prop.y);
      ctx.globalAlpha = 0.9;
      ctx.scale(prop.facing, 1);
      ctx.drawImage(def.img, -drawW / 2, -drawH, drawW, drawH);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawBackgroundSpectators() {
    if (!bgSpectators.length || stage3d()) return;
    const excited =
      gameMode === 'ROUND_END' ||
      (p1 && p1.comboCount >= 2) ||
      (p2 && p2.comboCount >= 2);
    const speedMult = excited ? 1.55 : 1.0;

    ctx.save();
    const hoodieCycle = [0, 0, 1, 2, 2, 1];
    for (let i = 0; i < bgSpectators.length; i++) {
      const sp = bgSpectators[i];
      let img;
      let shiftX = 0;
      let bounceY = 0;
      let rot = 0;
      let sx = 1;
      let sy = 1;

      if (sp.isDancer) {
        img = NPC_DANCER_IMAGES[sp.imgIdx];
        const t = globalTime * sp.speed * (excited ? 1.25 : 1.0) + sp.phase;
        shiftX = Math.sin(t * 0.9) * 5;
        bounceY = -Math.abs(Math.sin(t * 1.8)) * (excited ? 6.5 : 4);
        sy = 1 + Math.sin(t * 1.8) * 0.026;
        sx = 1 - Math.sin(t * 1.8) * 0.018;
        rot = Math.sin(t * 0.9) * 0.045;
      } else if (sp.isWorker) {
        img = NPC_WORKER_IMAGES[sp.imgIdx];
        const t = globalTime * sp.speed + sp.phase;
        if (sp.imgIdx === 0 || sp.imgIdx === 1) {
          // Sweeping / mopping back-and-forth motion
          shiftX = Math.sin(t * 0.85) * 6;
          sy = 1 + Math.sin(t * 1.7) * 0.015;
          sx = 1 - Math.sin(t * 1.7) * 0.012;
        } else {
          // Carrying boxes / toolbox gentle trudge
          shiftX = Math.sin(t * 0.45) * 7;
          bounceY = -Math.abs(Math.sin(t * 0.9)) * 2.5;
        }
      } else if (sp.isHoodie) {
        const frameStep = Math.floor((globalTime * (excited ? 0.045 : 0.024) + sp.phase) % hoodieCycle.length);
        const frameIdx = hoodieCycle[frameStep];
        img = NPC_HOODIE_FRAMES[frameIdx];
        bounceY = frameIdx === 1 ? -6 : 0;
      } else {
        img = NPC_SPECTATOR_IMAGES[sp.imgIdx];
        const t = globalTime * sp.speed * speedMult + sp.phase;
        const isActiveCheer = sp.imgIdx === 0 || sp.imgIdx === 2; // cheering fan or pointing spectator
        bounceY = isActiveCheer
          ? -Math.abs(Math.sin(t)) * (excited ? 7 : 3.5)
          : excited
            ? -Math.abs(Math.sin(t)) * 3.5
            : 0;
        sy = 1 + Math.sin(t * 1.3) * (isActiveCheer ? 0.028 : 0.016);
        sx = 1 - Math.sin(t * 1.3) * 0.01;
      }

      if (!img || !img.complete || img.naturalWidth <= 0) continue;

      const aspect = img.naturalWidth / img.naturalHeight;
      const drawH = sp.targetH;
      const drawW = drawH * aspect;

      ctx.save();
      ctx.translate(sp.x + shiftX, sp.y);

      // Subtle floor contact shadow seated directly under the feet
      const shadowScale = Math.max(0.75, 1 + bounceY * 0.03);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.beginPath();
      ctx.ellipse(0, -3, drawW * 0.36 * shadowScale, 5.5 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.88;
      ctx.translate(0, bounceY);
      if (rot) ctx.rotate(rot);
      ctx.scale(sp.facing * sx, sy);
      ctx.drawImage(img, -drawW / 2, -drawH + 2, drawW, drawH);
      ctx.restore();
    }
    ctx.restore();
  }

  function renderEffects() {
    drawTornadoes();
    // Floor Blood Splatters
    for (let i = bloodStains.length - 1; i >= 0; i--) {
      const st = bloodStains[i];
      st.life--;
      if (st.life <= 0) {
        bloodStains.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.min(0.72, st.life / 120);
      ctx.fillStyle = st.color;
      ctx.beginPath();
      ctx.ellipse(st.x, st.y, st.rx, st.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Flying Blood Droplets
    for (let i = bloodDrops.length - 1; i >= 0; i--) {
      const b = bloodDrops[i];
      b.x += b.vx;
      b.y += b.vy;
      b.vy += 0.38;
      b.life--;
      if (b.y >= STAGE.groundY) {
        if (bloodStains.length < 40) {
          bloodStains.push({
            x: b.x,
            y: STAGE.groundY + (Math.random() * 6 - 2),
            rx: b.size * 1.6,
            ry: b.size * 0.55,
            color: b.color,
            life: 240
          });
        }
        bloodDrops.splice(i, 1);
        continue;
      }
      if (b.life <= 0) {
        bloodDrops.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const s = shockwaves[i];
      s.r += 7;
      s.alpha -= 0.065;
      if (s.alpha <= 0 || (s.maxR && s.r > s.maxR)) {
        shockwaves.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = s.alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Tiger claw streaks: three parallel curved slashes (rising ones sweep upward)
    for (let i = clawSlashes.length - 1; i >= 0; i--) {
      const c = clawSlashes[i];
      c.life--;
      if (c.life <= 0) { clawSlashes.splice(i, 1); continue; }
      const r = c.life / c.maxLife;
      const grow = 1 - r;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.dir, 1);
      ctx.rotate(c.rise ? -1.15 : -0.45);
      ctx.globalCompositeOperation = 'lighter';
      for (let k = -1; k <= 1; k++) {
        const len = 70 + grow * 40;
        ctx.strokeStyle = `rgba(255, ${200 + k * 20}, 150, ${(0.9 * r).toFixed(2)})`;
        ctx.lineWidth = 4.5 * r + 1;
        ctx.beginPath();
        ctx.moveTo(-len / 2, k * 13);
        ctx.quadraticCurveTo(0, k * 13 - 16, len / 2, k * 13);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Explosive Hit Starbursts
    for (let i = starbursts.length - 1; i >= 0; i--) {
      const sb = starbursts[i];
      sb.life--;
      if (sb.life <= 0) {
        starbursts.splice(i, 1);
        continue;
      }
      const ratio = sb.life / sb.maxLife;
      const spikes = 10;
      const outerR = sb.radius * (1.25 - ratio * 0.25);
      const innerR = outerR * 0.32;
      ctx.save();
      ctx.translate(sb.x, sb.y);
      ctx.rotate(sb.angle);
      ctx.globalAlpha = ratio;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = sb.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let k = 0; k < spikes * 2; k++) {
        const r = k % 2 === 0 ? outerR : innerR;
        const a = (k * Math.PI) / spikes;
        if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      if (pt.drag) { pt.vx *= pt.drag; pt.vy *= pt.drag; }
      if (pt.grav) pt.vy += pt.grav;
      if (pt.grow) pt.size += pt.grow;
      if (pt.casing != null) {
        pt.casing += 0.6;                                  // tumbling brass, bounces once on the floor
        if (pt.y > pt.floorY && pt.vy > 0) { pt.y = pt.floorY; pt.vy *= -0.35; pt.vx *= 0.5; }
      }
      pt.life--;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      if (pt.muzzle) {
        // muzzle flash: a hot elongated star pointing down the barrel
        const r = pt.size * (0.7 + 0.3 * (pt.life / pt.maxLife));
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(pt.x, pt.y);
        ctx.scale(pt.muzzle, 1);
        const g = ctx.createRadialGradient(r * 0.4, 0, 0, r * 0.4, 0, r * 1.3);
        g.addColorStop(0, 'rgba(255,255,230,1)'); g.addColorStop(0.35, 'rgba(255,200,90,0.9)'); g.addColorStop(1, 'rgba(255,120,20,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, 0); ctx.lineTo(r * 0.5, -r * 0.42); ctx.lineTo(r * 0.75, -r * 0.12); ctx.lineTo(r * 1.9, 0);
        ctx.lineTo(r * 0.75, r * 0.12); ctx.lineTo(r * 0.5, r * 0.42);
        ctx.closePath();
        ctx.fill();
      } else if (pt.tracer) {
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(pt.x, pt.y, pt.x + pt.tracer, pt.y);
        g.addColorStop(0, 'rgba(255,240,180,0.9)'); g.addColorStop(1, 'rgba(255,200,90,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = pt.w;
        ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x + pt.tracer, pt.y); ctx.stroke();
      } else if (pt.casing != null) {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.casing);
        ctx.fillRect(-pt.size * 1.4, -pt.size * 0.6, pt.size * 2.8, pt.size * 1.2);
      } else if (pt.glint) {
        // four-point star sparkle
        const r = pt.size * (0.6 + 0.4 * (pt.life / pt.maxLife));
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y - r); ctx.lineTo(pt.x + r * 0.18, pt.y - r * 0.18); ctx.lineTo(pt.x + r, pt.y);
        ctx.lineTo(pt.x + r * 0.18, pt.y + r * 0.18); ctx.lineTo(pt.x, pt.y + r); ctx.lineTo(pt.x - r * 0.18, pt.y + r * 0.18);
        ctx.lineTo(pt.x - r, pt.y); ctx.lineTo(pt.x - r * 0.18, pt.y - r * 0.18);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 0.9;
      ft.life--;
      if (ft.life <= 0) {
        floatingTexts.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life / 14);
      ctx.font = '900 17px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#000';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  // ---- Tekken-style world camera ----
  let lastInFightClass = null;
  // Test hook (only with ?debug=1 in the URL)
  if (/[?&]debug=1/.test(location.search)) window.__br = { get p1() { return p1; }, get p2() { return p2; }, get view() { return VIEW; }, get ladder() { return arcadeOpponents.map((f) => f.id); }, get stage() { return arcadeStage; }, set stage(v) { arcadeStage = v; }, get mode() { return gameMode; }, fin(k) { startFinisher(p1, p2, k); }, atk(who, type) { const a = who === 2 ? p2 : p1, o = a === p1 ? p2 : p1; beginAttack(a, type || 'kick', true, o); }, lowGuard(v) { dummyLowGuard = !!v; }, set practice(v) { practiceMode = !!v; }, blockFx() { spawnBlockDust(p1.x + 34, p1.y - 130, -1); }, boxes() { return { hit: getActiveHitbox(p1), hurt: getHurtbox(p2), st: p1.state, t: p1.stateTimer, ox: p2.x, ost: p2.state, of: p2.facing, ob: p2.isBeast }; } };
  function isFightView() {
    return (
      !!p1 &&
      !!p2 &&
      (gameMode === 'ROUND_INTRO' ||
        gameMode === 'FIGHT' ||
        gameMode === 'ROUND_END' ||
        gameMode === 'POST_MATCH_BANNER' ||
        gameMode === 'MATCH_END')
    );
  }

  function clampCamX(x, zoom) {
    const half = STAGE.width / 2 / zoom;
    // a fighter smashed through the fence: let the camera chase them past the wall
    const ro = p1 && p2 && (p1.ringOut || p2.ringOut) ? 1800 : 0;
    const lo = STAGE.leftBound - VIEW.wallMargin - ro + half;
    const hi = STAGE.rightBound + VIEW.wallMargin + ro - half;
    if (lo > hi) return (STAGE.leftBound + STAGE.rightBound) / 2;
    return Math.max(lo, Math.min(hi, x));
  }

  function updateViewCamera() {
    let tx = STAGE.width / 2;
    let tz = 1;
    if (isFightView()) {
      // Zoom out as the fighters separate, back in when they close the distance
      const sep = Math.abs(p1.x - p2.x);
      tz = Math.max(sep > MAX_SEP ? 0.3 : VIEW.minZoom, Math.min(VIEW.maxZoom, STAGE.width / (sep + 520)));
      // High jumps: zoom out just enough that the whole sprite stays inside the view (the zoom is
      // anchored on the floor, so height above ground scales by zoom). Portrait phones show only the
      // 16:9 band, so keep a little margin there; desktop keeps the top HUD clear.
      const portraitBand = document.body.classList.contains('in-fight') && window.innerHeight > window.innerWidth;
      const headroom = STAGE.groundY - (portraitBand ? 10 : 70);
      let tallest = 0;
      for (const f of [p1, p2]) {
        // (Maximum Falcon runs with f.y at her body centre: her wings reach ~150 px above it)
        const topY = f.state === 'finisher' && f.finKind === 'maxfalcon' ? f.y - 150 : f.y - 268 * getFighterScale(f);
        tallest = Math.max(tallest, STAGE.groundY - topY);
      }
      if (tallest > 0) tz = Math.max(0.3, Math.min(tz, headroom / tallest));
      tx = (p1.x + p2.x) / 2;
      // Ring-out: once the body is through the fence the camera follows it out to the edge / the water
      const out = p1.ringOut && p1.fenceHit ? p1 : p2.ringOut && p2.fenceHit ? p2 : null;
      if (out) {
        tx = out.x - out.ringOut * 160;
        tz = Math.min(tz, 0.66);
        tz = Math.max(tz, 0.5);
      }
    }
    const k = isFightView() ? 0.085 : 0.3;
    // Zoom out fast (a launched fighter must stay in frame), ease back in slowly
    VIEW.zoom += (tz - VIEW.zoom) * (tz < VIEW.zoom - 0.02 && isFightView() ? 0.22 : k * 0.75);
    VIEW.camX = clampCamX(VIEW.camX + (clampCamX(tx, tz) - VIEW.camX) * k, VIEW.zoom);
  }

  // Screen = (world - cam) * zoom, anchored on the ground line so fighters stay planted
  function applyWorldTransform(c) {
    c.translate(STAGE.width / 2, STAGE.groundY);
    c.scale(VIEW.zoom, VIEW.zoom);
    c.translate(-VIEW.camX, -STAGE.groundY);
  }

  let lastShakeSeen = 0;
  function fighterShadowInfo(f) {
    const down = f.state === 'ko' || f.state === 'knockdown';
    const crouch = f.state === 'crouch' || f.state === 'low_punch' || f.state === 'low_kick';
    return { x: f.x, y: f.y, h: 250 * ((f.data && f.data.stats && f.data.stats.scale) || 1) * (crouch ? 0.75 : 1), ko: down };
  }

  // ---- 2D fighters lit by the 3D stage: key light from the sun side, cool ambient on the
  // far side, a coloured rim light, lightning / impact flashes. Done per fighter in an
  // offscreen buffer limited to the fighter's bounding box (cheap on phones).
  let litCanvas = null;
  let litCtx = null;
  let rimCanvas = null;
  let rimCtx = null;
  function hexA(hex, a) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  }
  // A ring-out body falling past the floor edge / into water is cut at that line (drops out of sight)
  function drawClippedFighter(c, f, time) {
    if (f.clipY == null) { drawLitFighter(c, f, time); return; }
    if (f.y - 400 > f.clipY) return;
    c.save();
    c.beginPath();
    c.rect(-1e5, -1e5, 2e5, 1e5 + f.clipY);
    c.clip();
    drawLitFighter(c, f, time);
    c.restore();
  }
  function drawLitFighter(c, f, time) {
    const S3 = stage3d();
    const L = S3 && S3.getLighting ? S3.getLighting() : null;
    if (!L) { drawFighter(c, f, time); return; }
    const W = c.canvas.width, H = c.canvas.height;
    if (!litCanvas || litCanvas.width !== W || litCanvas.height !== H) {
      litCanvas = document.createElement('canvas'); litCanvas.width = W; litCanvas.height = H;
      rimCanvas = document.createElement('canvas'); rimCanvas.width = W; rimCanvas.height = H;
      litCtx = litCanvas.getContext('2d');
      rimCtx = rimCanvas.getContext('2d');
    }
    const T = c.getTransform();
    // Fighter bounds in world px -> device px (generous below the feet: airborne / hit poses such as
    // Ibu's hippo tuck hang the legs well under the body's anchor point)
    // (wider for finishers / afterimage trails: fast rushes leave ghosts far behind, and centre-of-mass
    // anchored frames hang well below f.y)
    const wide = f.state === 'finisher' || !!f.__trail;
    const x0 = f.x - (wide ? 560 : 260), x1 = f.x + (wide ? 560 : 260), y0 = f.y - (wide ? 560 : 400), y1 = f.y + (wide ? 330 : 130);
    const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [T.a * x + T.c * y + T.e, T.b * x + T.d * y + T.f]);
    let bx = Math.floor(Math.max(0, Math.min(...pts.map((p) => p[0]))));
    let by = Math.floor(Math.max(0, Math.min(...pts.map((p) => p[1]))));
    const bx2 = Math.ceil(Math.min(W, Math.max(...pts.map((p) => p[0]))));
    const by2 = Math.ceil(Math.min(H, Math.max(...pts.map((p) => p[1]))));
    const bw = bx2 - bx, bh = by2 - by;
    if (bw <= 2 || bh <= 2) return;
    const scale = Math.hypot(T.a, T.b);

    // No painted blob shadow: the fighters cast real soft shadows in the 3D scene
    litCtx.setTransform(1, 0, 0, 1, 0, 0);
    litCtx.globalCompositeOperation = 'source-over';
    litCtx.globalAlpha = 1;
    litCtx.clearRect(bx, by, bw, bh);
    litCtx.setTransform(T);
    f.__noGroundShadow = true;
    drawFighter(litCtx, f, time);
    f.__noGroundShadow = false;
    litCtx.setTransform(1, 0, 0, 1, 0, 0);

    // Planar silhouette shadow (stages that ask for it): hand the 3D stage this exact pose, cropped
    // to a fixed box around the feet, before any lighting is composited onto it
    if (S3.wantsSilhouettes && S3.wantsSilhouettes() && (f === p1 || f === p2)) {
      const box = S3.silhouetteSize.box;
      const sx = T.a * (f.x + box.left) + T.c * (f.y - box.top) + T.e;
      const sy = T.b * (f.x + box.left) + T.d * (f.y - box.top) + T.f;
      const sw = T.a * (box.right - box.left);
      const sh = T.d * (box.top - box.bottom);
      S3.setFighterSilhouette(f === p1 ? 0 : 1, (g, w, h) => {
        if (sw > 1 && sh > 1) g.drawImage(litCanvas, sx, sy, sw, sh, 0, 0, w, h);
      });
    }

    // Rim light: the sprite's edge band facing the light
    const d = Math.max(2, Math.round(4 * scale));
    rimCtx.setTransform(1, 0, 0, 1, 0, 0);
    rimCtx.globalCompositeOperation = 'source-over';
    rimCtx.clearRect(bx, by, bw, bh);
    rimCtx.drawImage(litCanvas, bx, by, bw, bh, bx, by, bw, bh);
    rimCtx.globalCompositeOperation = 'destination-out';
    rimCtx.drawImage(litCanvas, bx, by, bw, bh, bx - L.keySide * d, by + d * 0.6, bw, bh);
    rimCtx.globalCompositeOperation = 'source-in';
    rimCtx.fillStyle = L.rimColor;
    rimCtx.fillRect(bx, by, bw, bh);

    // Shading (far side darker, tinted by the sky/ground bounce) + warm key on the lit side
    litCtx.globalCompositeOperation = 'source-atop';
    const cx = (bx + bx2) / 2;
    const half = bw * 0.18;
    const g = litCtx.createLinearGradient(cx - L.keySide * half, 0, cx + L.keySide * half, 0);
    g.addColorStop(0, hexA(L.ambColor, L.shade));
    g.addColorStop(1, hexA(L.keyColor, L.keyAmt * 0.16));
    litCtx.fillStyle = g;
    litCtx.fillRect(bx, by, bw, bh);
    const fl = Math.max(L.lightning * 0.45, L.flash * 0.3 * Math.max(0, 1 - Math.abs(L.flashX - f.x) / 320));
    if (fl > 0.01) {
      litCtx.fillStyle = L.lightning * 0.45 >= L.flash * 0.3 ? `rgba(225,235,255,${fl.toFixed(3)})` : hexA(L.flashColor, fl);
      litCtx.fillRect(bx, by, bw, bh);
    }
    litCtx.globalCompositeOperation = 'lighter';
    litCtx.globalAlpha = L.rimAmt + L.lightning * 0.4;
    litCtx.drawImage(rimCanvas, bx, by, bw, bh, bx, by, bw, bh);
    litCtx.globalAlpha = 1;
    litCtx.globalCompositeOperation = 'source-over';

    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(litCanvas, bx, by, bw, bh, bx, by, bw, bh);
    c.restore();
  }

  // a page that hides the whole view is up: neither the 3D arena nor the fight layer needs drawing
  const COVERS = [menuScreen, leaderboardScreen, galleryScreen, devScreen, selectScreen, storyScreen, vsScreen,
    document.getElementById('arcade-intro-screen'), document.getElementById('continue-screen')].filter(Boolean);
  function viewCovered() {
    if (gameMode === 'BOSS_VIDEO' || (window.Story && window.Story.active)) return true;
    for (const el of COVERS) if (!el.classList.contains('hidden')) return true;
    return false;
  }
  function syncStage3D() {
    const S3 = stage3d();
    if (!S3) return;
    let m = 'menu';
    if (gameMode === 'VS') m = 'intro';
    else if (gameMode === 'FIGHT' || gameMode === 'ROUND_INTRO') m = 'fight';
    else if (gameMode === 'ROUND_END' || gameMode === 'POST_MATCH_BANNER' || gameMode === 'MATCH_END' || gameMode === 'VICTORY_CUTSCENE') m = 'ko';
    S3.setMode(m);
    S3.setView(VIEW.camX, VIEW.zoom);
    if (S3.setArenaYaw) S3.setArenaYaw(arenaYaw);
    if (p1 && p2 && isFightView()) {
      S3.setFocus(p1.x, p2.x);
      if (S3.setFighters) S3.setFighters([p1, p2].map(fighterShadowInfo));
    } else if (S3.setFighters) S3.setFighters(null);
    // Hits shake the 3D camera too and get the 3D crowd roaring
    if (shakeFrames > lastShakeSeen) {
      S3.shake(Math.min(0.3, (shakeIntensity || 4) * 0.02));
      S3.cheer(Math.min(1, 0.45 + (shakeIntensity || 4) * 0.06));
      if (S3.react && p1 && p2) S3.react('hit', (p1.x + p2.x) / 2);
    }
    // Crowd reactions are read from state edges (works for local, CPU and online-guest fighters
    // alike, and never touches combat logic): knockdowns, KOs and Beast transforms ripple through the stands
    if (S3.react && p1 && p2) {
      for (const f of [p1, p2]) {
        const pv = f.s3Prev || { state: f.state, beast: !!f.isBeast };
        if (f.state === 'knockdown' && pv.state !== 'knockdown') S3.react('knockdown', f.x);
        else if (f.state === 'ko' && pv.state !== 'ko') {
          S3.react('ko', f.x);
          // the final blow of the match (a fighter has just reached 2 rounds): stage animals roar
          if (!practiceMode && (p1.roundsWon >= winsNeeded() || p2.roundsWon >= winsNeeded())) S3.react('matchKO', f.x);
        }
        if ((f.state === 'transform' && pv.state !== 'transform') || (f.isBeast && !pv.beast && pv.state !== 'transform')) S3.react('beast', f.x);
        f.s3Prev = { state: f.state, beast: !!f.isBeast };
      }
    }
    lastShakeSeen = shakeFrames;
    if ((p1 && p1.comboCount >= 2) || (p2 && p2.comboCount >= 2)) S3.cheer(0.5);
    if (m === 'ko') S3.cheer(0.9);
  }

  // Main Loop: fixed-step simulation (PC 60 Hz, Mobile snappy 80 Hz) + cached stage + zero HUD thrashing
  // One snappy 80 Hz simulation on every device (was 60 Hz on PC, which felt sluggish)
  const SIM_HZ = 80;
  window.GAME_SIM_HZ = SIM_HZ;
  const MOBILE_STEP_MS = 1000 / SIM_HZ;
  const PC_STEP_MS = 1000 / SIM_HZ;
  let mobileLastTime = performance.now();
  let mobileAccumulator = 0;

  function stepCombatFrame(inMask1, inMask2, isResim = false) {
    const prevResim = simResimulating;
    simResimulating = !!isResim;
    try {
      if (p1) {
        decodeMaskToInput(PLAYER_INPUT[0], inMask1, p1.prevInputMask || 0);
        p1.prevInputMask = inMask1;
      }
      if (p2) {
        decodeMaskToInput(PLAYER_INPUT[1], inMask2, p2.prevInputMask || 0);
        p2.prevInputMask = inMask2;
      }
      if (koSlowMoTimer > 0) koSlowMoTimer--;
      if (gameMode === 'ROUND_INTRO') {
        introTimer--;
        if (introTimer <= 0) {
          introPhase = 0;
          gameMode = 'FIGHT';
          if (!simResimulating) {
            showBanner('FIGHT!', '', 150);
            SoundFX.playRoundStart();
          }
        }
      }
      if (gameMode === 'ROUND_INTRO' || gameMode === 'FIGHT' || gameMode === 'ROUND_END') {
        if (gameMode === 'FIGHT') {
          const frozen = hitstopFrames > 0 || fighterFreeze > 0 || superCharging(p1) || superCharging(p2);
          recordInputBuffer(p1, frozen);
          recordInputBuffer(p2, frozen);
        }
        if (hitstopFrames > 0) {
          hitstopFrames--;
        } else {
          if (gameMode === 'FIGHT' && !pendingKO && !practiceMode && !superCharging(p1) && !superCharging(p2)) {
            timerTicks++;
            if (timerTicks >= SIM_HZ) {
              timerTicks = 0;
              roundTimer = Math.max(0, roundTimer - 1);
              if (roundTimer === 0) handleTimeOver();
            }
          }
          // Dev Mode: P1's Beast gauge never runs dry
          if (gameMode === 'FIGHT' && p1 && devLive() && devOpts.beastFull) p1.beastGauge = 100;
          const superHold = superCharging(p1) || superCharging(p2);
          if (!superHold) {
            updateGroundWave(p1, p2);
            updateGroundWave(p2, p1);
          }
          if (fighterFreeze > 0) {
            fighterFreeze--;
          } else {
            if (gameMode === 'FIGHT') {
              // a SUPER's freeze: only the one charging it moves
              if (!superCharging(p2)) updateFighterInput(p1, p2);
              if (!superCharging(p1)) updateFighterInput(p2, p1);
            } else if (gameMode === 'ROUND_END') {
              if (p1.koFree && !p1.koLanding) updateFighterInput(p1, p2);
              if (p2.koFree && !p2.koLanding) updateFighterInput(p2, p1);
            }
            if (!superCharging(p2)) applyPhysics(p1);
            if (!superCharging(p1)) applyPhysics(p2);
            resolvePushbox();
            if (pendingKO && gameMode === 'FIGHT') {
              const { winner, loser } = pendingKO;
              koSlowMoTimer = Math.max(koSlowMoTimer, 18);
              const stillComboing = winner.state === 'finisher' || winner.state === 'drill_dive' || winner.state === 'drill_up';
              if (!stillComboing) {
                pendingKO = null;
                handleKO(winner, loser);
              }
            }
          }
        }
      }
      simState.frame++;
    } finally {
      simResimulating = prevResim;
    }
  }

  function processPendingRollback() {
    if (rbPendingRemoteFrame === null || rbPendingRemoteFrame >= simState.frame) {
      rbPendingRemoteFrame = null;
      return;
    }
    const targetFrame = Math.max(0, Math.max(simState.frame - MAX_ROLLBACK, rbPendingRemoteFrame));
    const curFrame = simState.frame;
    const slot = SNAPSHOT_RING[targetFrame % RING_SIZE];
    if (!slot || slot.frame !== targetFrame) {
      rbPendingRemoteFrame = null;
      return;
    }
    loadCombatState(slot);
    for (let f = targetFrame; f < curFrame; f++) {
      const localMask = rbLocalInputs.get(f) ?? 0;
      let remoteMask;
      if (rbRemoteInputs.has(f)) {
        remoteMask = rbRemoteInputs.get(f);
      } else {
        remoteMask = rbLastConfirmedRemoteMask;
        rbPredictedInputs.set(f, remoteMask);
      }
      saveCombatState(SNAPSHOT_RING[f % RING_SIZE]);
      const in1 = onlineRole === 'host' ? localMask : remoteMask;
      const in2 = onlineRole === 'host' ? remoteMask : localMask;
      stepCombatFrame(in1, in2, true);
    }
    rbPendingRemoteFrame = null;
  }

  function stepOnlineRollbackTick() {
    if (isPaused) {
      keysJustPressed.clear();
      if (GP) GP.clearJust();
      return;
    }
    rebuildPlayerInputs();
    globalTime++;
    SoundFX.setRainAmbience(
      !!weatherSystem && weatherSystem.preset === 'rain' &&
      ['VS', 'ROUND_INTRO', 'FIGHT', 'ROUND_END', 'POST_MATCH_BANNER'].includes(gameMode)
    );

    if (bannerTimer > 0) {
      bannerTimer--;
      if (imgBannerOutAt && bannerTimer === imgBannerOutAt) {
        imgBanner.classList.remove('in', 'shake');
        imgBanner.classList.add('out');
      }
      if (bannerTimer <= 0 && gameMode === 'ROUND_END' && holdForKoLanding()) {
        bannerTimer = 1;   // a KO winner still in the air lands first, then the round / YOU WIN banner
      } else if (bannerTimer <= 0) {
        hideBanners();
        if (gameMode === 'ROUND_END') {
          finishRoundTransition();
        } else if (gameMode === 'POST_MATCH_BANNER' && postMatchCallback) {
          const cb = postMatchCallback;
          postMatchCallback = null;
          cb();
        }
      }
    }
    if (p1BeastBannerTimer > 0) {
      p1BeastBannerTimer--;
      if (p1BeastBannerTimer <= 0) p1BeastBanner.classList.add('hidden');
    }
    if (p2BeastBannerTimer > 0) {
      p2BeastBannerTimer--;
      if (p2BeastBannerTimer <= 0) p2BeastBanner.classList.add('hidden');
    }

    processPendingRollback();

    // Only pause simulation if we're about to exceed the rollback window (prevents stuttering on high-ping links like USA<->Nepal)
    const curFrame = simState.frame;
    if (rbLastConfirmedRemoteFrame >= 0 && curFrame - (rbLastConfirmedRemoteFrame + INPUT_DELAY) >= MAX_ROLLBACK - 2) {
      keysJustPressed.clear();
      if (GP) GP.clearJust();
      return;
    }

    const targetInputFrame = curFrame + INPUT_DELAY;
    const localMask = encodePlayerMask(PLAYER_INPUT[0]);
    rbLocalInputs.set(targetInputFrame, localMask);

    // Send redundant recent 4-frame input history + periodic checksum every 15 frames
    const hist = [];
    const startH = Math.max(0, targetInputFrame - 3);
    for (let f = startH; f <= targetInputFrame; f++) {
      hist.push(rbLocalInputs.get(f) ?? 0);
    }
    const packet = { f: targetInputFrame, h: hist };
    if (curFrame > 0 && curFrame % 15 === 0) {
      const checkSlot = SNAPSHOT_RING[(curFrame - 1) % RING_SIZE];
      if (checkSlot && checkSlot.frame === curFrame - 1) {
        packet.csf = checkSlot.frame;
        packet.cs = checkSlot.checksum;
      }
    }
    OnlineManager.sendBroadcast('input', packet);

    const inLocalCur = rbLocalInputs.get(curFrame) ?? 0;
    let inRemoteCur;
    if (rbRemoteInputs.has(curFrame)) {
      inRemoteCur = rbRemoteInputs.get(curFrame);
    } else {
      inRemoteCur = rbLastConfirmedRemoteMask;
      rbPredictedInputs.set(curFrame, inRemoteCur);
    }

    saveCombatState(SNAPSHOT_RING[curFrame % RING_SIZE]);
    const in1 = onlineRole === 'host' ? inLocalCur : inRemoteCur;
    const in2 = onlineRole === 'host' ? inRemoteCur : inLocalCur;
    stepCombatFrame(in1, in2, false);

    keysJustPressed.clear();
    if (GP) GP.clearJust();
  }

  function stepSimulation() {
    if (onlineRole && (gameMode === 'ROUND_INTRO' || gameMode === 'FIGHT' || gameMode === 'ROUND_END')) {
      stepOnlineRollbackTick();
      return;
    }
    if (isPaused) {
      keysJustPressed.clear();
      if (GP) GP.clearJust();
      return;
    }
    rebuildPlayerInputs();
    globalTime++;
    SoundFX.setRainAmbience(
      !!weatherSystem && weatherSystem.preset === 'rain' &&
      ['VS', 'ROUND_INTRO', 'FIGHT', 'ROUND_END', 'POST_MATCH_BANNER'].includes(gameMode)
    );

    if (gameMode === 'VS') {
      vsTimer--;
      updateVsLoad();
      // the fight waits for the loading to finish, then READY shows for a moment
      if (vsTimer <= 0 && !onlineRole) {
        if (!vsLoad.ready) vsTimer = 1;
        else if (!vsLoad.held) { vsLoad.held = true; vsTimer = 32; }
      }
      if (vsTimer <= 0) {
        if (bossStage()) SoundFX.startBossBGM();   // the boss theme kicks in for the fight
        startRound();
      }
    }

    if (bannerTimer > 0) {
      bannerTimer--;
      if (imgBannerOutAt && bannerTimer === imgBannerOutAt) {
        imgBanner.classList.remove('in', 'shake');
        imgBanner.classList.add('out');
      }
      if (bannerTimer <= 0 && gameMode === 'ROUND_END' && holdForKoLanding()) {
        bannerTimer = 1;   // a KO winner still in the air lands first, then the round / YOU WIN banner
      } else if (bannerTimer <= 0) {
        hideBanners();
        if (gameMode === 'ROUND_END') {
          finishRoundTransition();
        } else if (gameMode === 'POST_MATCH_BANNER' && postMatchCallback) {
          const cb = postMatchCallback;
          postMatchCallback = null;
          cb();
        }
      }
    }

    if (p1BeastBannerTimer > 0) {
      p1BeastBannerTimer--;
      if (p1BeastBannerTimer <= 0) {
        p1BeastBanner.classList.add('hidden');
      }
    }
    if (p2BeastBannerTimer > 0) {
      p2BeastBannerTimer--;
      if (p2BeastBannerTimer <= 0) {
        p2BeastBanner.classList.add('hidden');
      }
    }

    if (gameMode === 'ROUND_INTRO' || gameMode === 'FIGHT' || gameMode === 'ROUND_END') {
      const m1 = encodePlayerMask(PLAYER_INPUT[0]);
      const m2 = encodePlayerMask(PLAYER_INPUT[1]);
      stepCombatFrame(m1, m2, false);
    }

    keysJustPressed.clear();
    if (GP) GP.clearJust();
  }

  // a bug in one frame is logged (once per message) and the game carries on instead of freezing
  const loopErrorsSeen = new Set();
  function reportLoopError(err) {
    const k = String(err && err.message);
    if (loopErrorsSeen.has(k)) return;
    loopErrorsSeen.add(k);
    console.error('[game loop]', err);
  }
  function loop(now) {
    requestAnimationFrame(loop);   // scheduled first: an exception below can no longer end the loop
    try { loopBody(now); } catch (err) {
      reportLoopError(err);
      if (ctx.reset) ctx.reset();   // a draw that threw mid-way left ctx.save()s open
    }
  }
  function loopBody(now) {
    if (GP && GP.enabled) GP.poll(handlePadMenu, handlePadStart);
    // Fixed 60 Hz simulation on every device: low frame rates no longer cause slow motion and
    // high-refresh monitors (120/144 Hz) no longer speed the fight up
    {
      const ts = now || performance.now();
      const dt = Math.min(125, Math.max(0, ts - mobileLastTime));
      mobileLastTime = ts;
      mobileAccumulator += dt;
      let steps = 0;
      const baseStepMs = isMobileDevice() ? MOBILE_STEP_MS : PC_STEP_MS;
      const stepMs = koSlowMoTimer > 0 ? baseStepMs * 3.0 : baseStepMs;
      // Up to 8 catch-up steps: real-time speed holds down to ~10 fps (no slow motion on weak phones)
      while (mobileAccumulator >= stepMs - 0.5 && steps < 8) {
        try { stepSimulation(); } catch (err) { reportLoopError(err); }
        mobileAccumulator -= stepMs;
        if (mobileAccumulator < 0) mobileAccumulator = 0;
        steps++;
      }
    }

    if (
      gameMode === 'ROUND_INTRO' || gameMode === 'FIGHT' || gameMode === 'ROUND_END'
    ) {
      updateHUD();
    }

    const covered = viewCovered();
    if (weatherSystem && !covered) {
      weatherSystem.skyless = !!stage3d();
      weatherSystem.update();
    }
    updateViewCamera();
    // Portrait phones: during a fight the screen splits into game view (top) + control deck (bottom)
    const inFight = isFightView() || gameMode === 'VS';
    if (inFight !== lastInFightClass) { lastInFightClass = inFight; document.body.classList.toggle('in-fight', inFight); }
    syncStage3D();
    if (window.Stage3D && window.Stage3D.setPaused) window.Stage3D.setPaused(covered);
    if (covered) return;     // nothing behind a full-screen page is drawn
    ctx.save();
    if (shakeFrames > 0) {
      shakeFrames--;
      const sx = (Math.random() - 0.5) * shakeIntensity * 2;
      const sy = (Math.random() - 0.5) * shakeIntensity * 2;
      ctx.translate(sx, sy);
    }

    drawStage();
    if (weatherSystem) weatherSystem.drawBackgroundWeather(ctx);
    drawBackgroundProps();
    drawBackgroundSpectators();
    if (
      (gameMode === 'ROUND_INTRO' ||
        gameMode === 'FIGHT' ||
        gameMode === 'ROUND_END' ||
        gameMode === 'POST_MATCH_BANNER' ||
        gameMode === 'MATCH_END') &&
      p1 &&
      p2
    ) {
      ctx.save();
      applyWorldTransform(ctx);
      // the fighter taking the hit (or blocking it) is drawn in front of the attacker: otherwise a
      // broad attacker pressed in close covers a slim fighter whole for the hit (P1 always went
      // under P2, so the player vanished behind the CPU on every hit taken)
      const recv = (f) => f.state === 'hitstun' || f.state === 'knockdown' || f.state === 'ko' || f.state === 'block';
      const p1Front = recv(p1) && !recv(p2);
      // a SUPER's freeze darkens the stage behind both fighters (in and out over a few frames)
      const chg = superCharging(p1) ? p1 : superCharging(p2) ? p2 : null;
      if (chg) {
        const U = BEAST_FINISHERS.tsuper.T.u1, fr = chg.stateFrame;
        const k = Math.min(1, fr / 6, (U - fr) / 6);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = `rgba(4, 6, 22, ${(0.62 * k).toFixed(3)})`;
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.restore();
      }
      drawClippedFighter(ctx, p1Front ? p2 : p1, globalTime);
      drawClippedFighter(ctx, p1Front ? p1 : p2, globalTime);
      drawGroundWave(ctx, p1);
      drawGroundWave(ctx, p2);
      drawDebugBoxes();
      renderEffects();
      ctx.restore();
      if (weatherSystem) weatherSystem.drawForegroundWeather(ctx);
    } else if (gameMode === 'VICTORY_CUTSCENE' && p1) {
      drawTrophyCutscene(ctx, p1, globalTime);
      renderEffects();
    }
    ctx.restore();

  }

  function drawTrophyCutscene(ctx, winner, time) {
    // Spotlight beam on the champion
    ctx.save();
    const beam = ctx.createLinearGradient(265, 0, 265, STAGE.groundY);
    beam.addColorStop(0, 'rgba(255, 215, 90, 0.35)');
    beam.addColorStop(1, 'rgba(255, 215, 90, 0.04)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(195, 0);
    ctx.lineTo(335, 0);
    ctx.lineTo(410, STAGE.groundY + 15);
    ctx.lineTo(120, STAGE.groundY + 15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Confetti shower
    if (time % 4 === 0) {
      const colors = ['#ffd700', '#ff2e4c', '#24e5ff', '#52ff88', '#ffffff'];
      particles.push({
        x: 60 + Math.random() * 440,
        y: -10,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 1.8 + Math.random() * 2.4,
        life: 160,
        maxLife: 160,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 4 + Math.random() * 3
      });
    }

    // Champion bouncing in celebration
    const bounce = Math.abs(Math.sin(time * 0.1)) * -10;
    const savedY = winner.y;
    winner.y = STAGE.groundY + bounce;
    drawFighter(ctx, winner, time);
    winner.y = savedY;

    // Gleaming Golden Championship Trophy held up!
    const tx = winner.x + 48;
    const ty = STAGE.groundY - 98 + bounce;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(Math.sin(time * 0.08) * 0.08);

    // Trophy base
    ctx.fillStyle = '#3b2412';
    ctx.strokeStyle = '#090a0f';
    ctx.lineWidth = 2.5;
    ctx.fillRect(-14, 18, 28, 10);
    ctx.strokeRect(-14, 18, 28, 10);

    // Stem
    ctx.fillStyle = '#e5b83b';
    ctx.fillRect(-5, 6, 10, 12);
    ctx.strokeRect(-5, 6, 10, 12);

    // Cup & Handles
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-15, -10, 8, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(15, -10, 8, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();

    const cupGrad = ctx.createLinearGradient(-16, -24, 16, 8);
    cupGrad.addColorStop(0, '#fff2a6');
    cupGrad.addColorStop(0.5, '#ffd700');
    cupGrad.addColorStop(1, '#b88214');
    ctx.fillStyle = cupGrad;
    ctx.strokeStyle = '#090a0f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-16, -22);
    ctx.lineTo(16, -22);
    ctx.quadraticCurveTo(14, 6, 0, 8);
    ctx.quadraticCurveTo(-14, 6, -16, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // "#1" on trophy
    ctx.fillStyle = '#090a0f';
    ctx.font = '900 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('#1', 0, -5);
    ctx.restore();

    // Funny Speech Bubble above winner
    const quotes = [
      'MOM, GET THE CAMERA!!',
      'EZ CLAP! NEXT CHALLENGER?',
      'WHO ORDERED THE TROPHY?!',
      '100% SKILL. ZERO BUTTON MASHING.'
    ];
    const quote = quotes[Math.floor(time / 150) % quotes.length];
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#090a0f';
    ctx.lineWidth = 3;
    const bx = winner.x + 10;
    const by = STAGE.groundY - 190 + bounce * 0.5;
    ctx.beginPath();
    ctx.roundRect(bx - 135, by - 22, 270, 38, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#090a0f';
    ctx.font = '900 13px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(quote, bx, by + 2);
    ctx.restore();
  }

  buildRoster();
  requestAnimationFrame(loop);
})();
