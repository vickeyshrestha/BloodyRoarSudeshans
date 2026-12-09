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
  let arenaYaw = 0;
  const ARENA_YAW_MAX = 0.85;
  const MAX_SEP = 880;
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
    img.src = `assets/sprites/npc_${n}.png`;
    return img;
  });
  const NPC_HOODIE_FRAMES = [1, 2, 3].map((n) => {
    const img = new Image();
    img.src = `assets/sprites/npc_hoodie_${n}.png`;
    return img;
  });
  const NPC_WORKER_IMAGES = [1, 2, 3, 4].map((n) => {
    const img = new Image();
    img.src = `assets/sprites/npc_worker_${n}.png`;
    return img;
  });
  const NPC_DANCER_IMAGES = [1, 2, 3, 4].map((n) => {
    const img = new Image();
    img.src = `assets/sprites/npc_dancer_${n}.png`;
    return img;
  });
  const STAGE_PROP_DEFS = [
    { src: 'assets/sprites/prop_hatchback.png', targetH: 108 },
    { src: 'assets/sprites/prop_armored.png', targetH: 126 },
    { src: 'assets/sprites/prop_jet.png', targetH: 122 },
    { src: 'assets/sprites/prop_cargo.png', targetH: 132 }
  ].map((def) => {
    const img = new Image();
    img.src = def.src;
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

  function pickStage(forcedIdx = null, forcedWeather = null) {
    const count = stageCount();
    let nextIdx;
    if (typeof forcedIdx === 'number' && forcedIdx >= 0 && forcedIdx < count) {
      nextIdx = forcedIdx;
      stageDeck = stageDeck.filter((i) => i !== nextIdx);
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
    if (weatherSystem) {
      const preset = forcedWeather || (meta ? meta.weather[Math.floor(Math.random() * meta.weather.length)] : null);
      if (preset) weatherSystem.setPreset(preset);
      else weatherSystem.resetForStage();
    }
    if (S3 && S3.isActive()) {
      S3.setWeather(weatherSystem ? weatherSystem.preset : 'sunny');
      S3.load(nextIdx);
      // Warm the cache for the arena most likely to come next (arcade ladder)
      if (stageDeck.length) S3.preload(stageDeck[stageDeck.length - 1]);
    }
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
  const optionsScreen = document.getElementById('options-screen');
  const adminLoginScreen = document.getElementById('admin-login-screen');
  const adminPanelScreen = document.getElementById('admin-panel-screen');
  const onlineScreen = document.getElementById('online-screen');
  const leaderboardScreen = document.getElementById('leaderboard-screen');
  const storyScreen = document.getElementById('story-screen');
  const selectScreen = document.getElementById('select-screen');
  const vsScreen = document.getElementById('vs-screen');
  const bossChallengeScreen = document.getElementById('boss-challenge-screen');
  const victoryScreen = document.getElementById('victory-screen');
  const creditsCutscene = document.getElementById('credits-cutscene');
  const pauseScreen = document.getElementById('pause-screen');

  const globalPlayerNameInput = document.getElementById('global-player-name');
  const onlinePlayerNameInput = document.getElementById('online-player-name');
  const onlineSelectBar = document.getElementById('online-select-bar');
  const onlineSelectTimerEl = document.getElementById('online-select-timer');
  const onlineSelectOppEl = document.getElementById('online-select-opp');
  const onlineRoomCodeInput = document.getElementById('online-room-code');
  const onlineStatusEl = document.getElementById('online-status');
  const onlineRoomsList = document.getElementById('online-rooms-list');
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
  const btnMode3D = document.getElementById('btn-mode-3d');
  const btnModeOnline = document.getElementById('btn-mode-online');
  const btnModeOptions = document.getElementById('btn-mode-options');
  const btnModeCredits = document.getElementById('btn-mode-credits');
  const btnModeScores = document.getElementById('btn-mode-scores');
  const btnOptionsBack = document.getElementById('btn-options-back');
  const optDifficulty = document.getElementById('opt-difficulty');
  const optTime = document.getElementById('opt-time');
  const optGore = document.getElementById('opt-gore');
  const linkAdmin = document.getElementById('link-admin');
  const adminUsernameInput = document.getElementById('admin-username');
  const adminPasswordInput = document.getElementById('admin-password');
  const adminLoginError = document.getElementById('admin-login-error');
  const btnAdminLoginSubmit = document.getElementById('btn-admin-login-submit');
  const btnAdminLoginBack = document.getElementById('btn-admin-login-back');
  const adminScoresList = document.getElementById('admin-scores-list');
  const btnAdminClearAll = document.getElementById('btn-admin-clear-all');
  const btnAdminLogout = document.getElementById('btn-admin-logout');
  const btnAdminLogout2 = document.getElementById('btn-admin-logout-2');
  const btnAdminTabScores = document.getElementById('btn-admin-tab-scores');
  const btnAdminTabTraffic = document.getElementById('btn-admin-tab-traffic');
  const adminScoresPane = document.getElementById('admin-scores-pane');
  const adminTrafficPane = document.getElementById('admin-traffic-pane');
  const adminTrafficSummary = document.getElementById('admin-traffic-summary');
  const adminTrafficList = document.getElementById('admin-traffic-list');
  const btnAdminRefreshTraffic = document.getElementById('btn-admin-refresh-traffic');
  const btnOnlineHost = document.getElementById('btn-online-host');
  const btnOnlineJoin = document.getElementById('btn-online-join');
  const btnRefreshRooms = document.getElementById('btn-refresh-rooms');
  const btnOnlineBack = document.getElementById('btn-online-back');
  const btnScoresRefresh = document.getElementById('btn-scores-refresh');
  const btnScoresBack = document.getElementById('btn-scores-back');
  const btnStoryContinue = document.getElementById('btn-story-continue');
  const btnStoryMenu = document.getElementById('btn-story-menu');
  const btnConfirmFighter = document.getElementById('btn-confirm-fighter');
  const btnSelectMenu = document.getElementById('btn-select-menu');
  const btnAcceptChallenge = document.getElementById('btn-accept-challenge');
  const btnBossMenu = document.getElementById('btn-boss-menu');
  const btnPause = document.getElementById('btn-pause');
  const btnPauseResume = document.getElementById('btn-pause-resume');
  const btnPauseRestart = document.getElementById('btn-pause-restart');
  const btnPauseMenu = document.getElementById('btn-pause-menu');
  const btnRematch = document.getElementById('btn-rematch');
  const btnChangeFighter = document.getElementById('btn-change-fighter');
  const onlineRematchPrompt = document.getElementById('online-rematch-prompt');
  const rematchPromptText = document.getElementById('rematch-prompt-text');
  const victoryActionsDefault = document.getElementById('victory-actions-default');
  const btnRematchAccept = document.getElementById('btn-rematch-accept');
  const btnRematchDecline = document.getElementById('btn-rematch-decline');
  const btnCreditsRematch = document.getElementById('btn-credits-rematch');
  const btnCreditsChange = document.getElementById('btn-credits-change');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnMute = document.getElementById('btn-mute');

  // Game State
  let gameMode = 'TITLE'; // TITLE | SELECT | VS | FIGHT | ROUND_END | MATCH_END
  let selectedIndex = 0;
  let globalTime = 0;
  let hitstopFrames = 0;
  let shakeFrames = 0;
  let shakeIntensity = 0;
  let roundNumber = 1;
  let arcadeStage = 1;
  let arcadeOpponents = [];
  let arcadeScore = 0;
  let arcadeStartTime = 0;
  let liveMatchScore = 0;
  let playerName = localStorage.getItem('br_player_name') || 'Sudeshan';
  let onlineRole = null; // null | 'host' | 'guest'
  let onlineHostName = 'Host';
  let onlineGuestName = 'Guest';
  let onlineSyncTick = 0;
  let standaloneCredits = false;
  let isPaused = false;
  let adminSession = null; // { username, password } kept only in memory while logged in
  let pendingNextMode = 'arcade'; // 'arcade' | 'online'
  let remoteInput = {
    left: false,
    right: false,
    up: false,
    down: false,
    block: false,
    punch: false,
    kick: false,
    transform: false,
    jump: false
  };
  const lastSentGuestInput = {
    left: false,
    right: false,
    up: false,
    down: false
  };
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

  // Saved Options (Difficulty: easy|medium|hard|brutal, Match Time, Blood & Gore)
  const savedOpts = (() => {
    try {
      return JSON.parse(localStorage.getItem('br_options') || '{}');
    } catch {
      return {};
    }
  })();
  const gameOptions = {
    difficulty: savedOpts.difficulty || 'medium',
    matchTime: Number(savedOpts.matchTime) || 99,
    bloodGore: savedOpts.bloodGore !== undefined ? !!savedOpts.bloodGore : true
  };

  // Input Tracking (Strict Mapping)
  const keysHeld = new Set();
  const keysJustPressed = new Set();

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
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (!keysHeld.has(code)) {
      keysJustPressed.add(code);
      if (code === 'KeyH') debugBoxes = !debugBoxes;
      if (
        (code === 'Escape' || code === 'KeyP') &&
        !onlineRole &&
        (gameMode === 'FIGHT' || gameMode === 'ROUND_INTRO' || gameMode === 'ROUND_END')
      ) {
        togglePause();
      }
    }
    keysHeld.add(code);

    if (gameMode === 'TITLE' && (code === 'Enter' || code === 'Space')) {
      goToMenu();
    } else if (gameMode === 'STORY' && (code === 'Enter' || code === 'Space')) {
      continueFromStory();
    } else if (gameMode === 'SELECT') {
      handleSelectKey(code);
    } else if (gameMode === 'STAGE_SELECT') {
      handleStageSelectKey(code);
    } else if (gameMode === 'VS' && (code === 'Enter' || code === 'Space')) {
      if (!onlineRole) vsTimer = 1;
    } else if (gameMode === 'BOSS_INTRO' && (code === 'Enter' || code === 'Space')) {
      acceptBossChallenge();
    }
  });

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
    syncPlayerNameFromInput(globalPlayerNameInput.value);
    onlineRole = null;
    OnlineManager.closeHostedRoom();
    OnlineManager.disconnectChannel();
    pendingNextMode = 'arcade';
    goToStory();
  });
  // 3D FIGHT (BETA): fully 3D fighters vs CPU, run by fight3d.js on top of the 3D arena
  if (btnMode3D) btnMode3D.addEventListener('click', async () => {
    const S3 = stage3d();
    if (!S3 || !window.Fight3D) { btnMode3D.textContent = '3D FIGHT NEEDS WEBGL'; return; }
    syncPlayerNameFromInput(globalPlayerNameInput.value);
    onlineRole = null;
    SoundFX.stopBGM && SoundFX.stopBGM();
    gameMode = 'FIGHT3D';
    showOnlyScreen(null);
    hudEl.classList.remove('hidden');
    document.body.classList.add('fight3d');
    const stage = Math.floor(Math.random() * S3.count);
    try {
      await window.Fight3D.start({
        p1: 'vickey', p2: 'beemal', stage, keys: keysHeld,
        onExit: () => {
          document.body.classList.remove('fight3d');
          SoundFX.stopBattleBGM();
          goToMenu();
        }
      });
    } catch (err) {
      console.error(err);
      document.body.classList.remove('fight3d');
      goToMenu();
    }
  });
  btnModeOnline.addEventListener('click', () => {
    syncPlayerNameFromInput(globalPlayerNameInput.value);
    pendingNextMode = 'online';
    goToStory();
  });
  btnModeOptions.addEventListener('click', openOptions);
  btnOptionsBack.addEventListener('click', saveAndCloseOptions);
  btnModeCredits.addEventListener('click', openStandaloneCredits);
  btnModeScores.addEventListener('click', openLeaderboard);
  linkAdmin.addEventListener('click', (e) => {
    e.preventDefault();
    openAdminLogin();
  });
  btnAdminLoginBack.addEventListener('click', goToMenu);
  btnAdminLoginSubmit.addEventListener('click', handleAdminLogin);
  btnAdminClearAll.addEventListener('click', handleAdminClearAll);
  btnAdminLogout.addEventListener('click', () => {
    adminSession = null;
    goToMenu();
  });
  btnAdminLogout2.addEventListener('click', () => {
    adminSession = null;
    goToMenu();
  });
  btnAdminTabScores.addEventListener('click', () => switchAdminTab('scores'));
  btnAdminTabTraffic.addEventListener('click', () => switchAdminTab('traffic'));
  btnAdminRefreshTraffic.addEventListener('click', loadAdminTraffic);
  btnOnlineHost.addEventListener('click', handleHostRoom);
  btnOnlineJoin.addEventListener('click', () => handleJoinRoom(onlineRoomCodeInput.value));
  btnRefreshRooms.addEventListener('click', refreshOpenRooms);
  btnOnlineBack.addEventListener('click', () => {
    OnlineManager.closeHostedRoom();
    OnlineManager.disconnectChannel();
    onlineRole = null;
    goToMenu();
  });
  btnScoresRefresh.addEventListener('click', loadLeaderboard);
  btnScoresBack.addEventListener('click', goToMenu);

  btnStoryContinue.addEventListener('click', continueFromStory);
  btnStoryMenu.addEventListener('click', goToMenu);
  btnConfirmFighter.addEventListener('click', startMatchFromSelect);
  btnSelectMenu.addEventListener('click', goToMenu);
  btnAcceptChallenge.addEventListener('click', acceptBossChallenge);
  btnBossMenu.addEventListener('click', () => {
    SoundFX.playTransform(p2.data.id);
    btnBossMenu.disabled = true;
    btnBossMenu.textContent = 'NO ESCAPE!';
    const quoteEl = document.getElementById('boss-challenge-quote');
    if (quoteEl) {
      quoteEl.textContent = '"TOO LATE!! You signed the 2060 BS canteen pact—you face the Boss anyway!"';
      quoteEl.style.color = '#ffd700';
    }
    setTimeout(() => {
      acceptBossChallenge();
    }, 1400);
  });
  btnPause.addEventListener('click', togglePause);
  btnPauseResume.addEventListener('click', togglePause);
  btnPauseRestart.addEventListener('click', () => {
    isPaused = false;
    pauseScreen.classList.add('hidden');
    nextStageIdx = currentStageIdx;
    startMatch(p1.data, p2.data);
  });
  btnPauseMenu.addEventListener('click', goToMenu);
  btnRematch.addEventListener('click', () => {
    SoundFX.playMenuConfirm();
    if (onlineRole) {
      btnRematch.disabled = true;
      document.getElementById('victory-subtitle').textContent = 'Rematch requested! Waiting for opponent...';
      OnlineManager.sendBroadcast('rematch_request', { from: playerName });
    } else {
      nextStageIdx = currentStageIdx;
      startMatch(p1.data, p2.data);
    }
  });
  btnChangeFighter.addEventListener('click', () => {
    SoundFX.playMenuSelect();
    if (onlineRole) {
      OnlineManager.sendBroadcast('rematch_decline', {});
    }
    goToMenu();
  });
  btnRematchAccept.addEventListener('click', () => {
    SoundFX.playMenuConfirm();
    OnlineManager.sendBroadcast('rematch_accept', {});
    nextStageIdx = currentStageIdx;
    startMatch(p1.data, p2.data);
  });
  btnRematchDecline.addEventListener('click', () => {
    SoundFX.playMenuSelect();
    OnlineManager.sendBroadcast('rematch_decline', {});
    goToMenu();
  });
  btnCreditsRematch.addEventListener('click', () => {
    SoundFX.playMenuConfirm();
    if (standaloneCredits) goToMenu();
    else if (onlineRole) goToOnline();
    else startArcadeLadder(p1.data);
  });
  btnCreditsChange.addEventListener('click', () => {
    SoundFX.playMenuSelect();
    if (standaloneCredits || onlineRole) goToMenu();
    else goToSelect();
  });
  btnMute.addEventListener('click', () => {
    const muted = SoundFX.toggleMute();
    btnMute.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
  });

  if (btnFullscreen) {
    btnFullscreen.addEventListener('click', () => {
      const target = document.documentElement;
      if (!document.fullscreenElement) {
        if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
        else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
      } else {
        if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
    });
  }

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

  // Build Character Select Cards
  function buildRoster() {
    rosterGrid.innerHTML = '';
    FIGHTERS.forEach((f, idx) => {
      const card = document.createElement('div');
      card.className = 'fighter-card' + (idx === selectedIndex ? ' selected' : '');
      card.dataset.index = idx;

      const wrap = document.createElement('div');
      wrap.className = 'card-portrait-wrap';

      const c = document.createElement('canvas');
      c.className = 'card-portrait';
      c.width = 96;
      c.height = 96;
      drawPortrait(c, f, false);

      const beastMini = document.createElement('canvas');
      beastMini.className = 'card-beast-mini';
      beastMini.width = 40;
      beastMini.height = 40;
      beastMini.title = `Beast: ${f.beastName}`;
      drawPortrait(beastMini, f, true);

      // Redraw portraits automatically if PNG sprites finish loading (skip human if photo exists)
      ['human', 'beast'].forEach((form) => {
        if (form === 'human' && f.portraitSrc) return;
        const entry = SPRITE_CACHE[`${f.id}_${form}`];
        if (entry && !entry.loaded && !entry.error) {
          entry.img.addEventListener('load', () => {
            drawPortrait(form === 'human' ? c : beastMini, f, form === 'beast');
          });
        }
      });

      wrap.appendChild(c);
      wrap.appendChild(beastMini);

      const info = document.createElement('div');
      info.className = 'card-info';
      info.innerHTML = `
        <div class="card-name">${f.name}</div>
        <div class="card-beast">Beast: ${f.beastName}</div>
        <div class="stat-row"><span>SPD</span><div class="stat-bar"><div class="stat-bar-fill" style="width:${f.stats.speed * 10}%"></div></div></div>
        <div class="stat-row"><span>PWR</span><div class="stat-bar"><div class="stat-bar-fill" style="width:${f.stats.power * 10}%"></div></div></div>
        <div class="stat-row"><span>RNG</span><div class="stat-bar"><div class="stat-bar-fill" style="width:${f.stats.range * 10}%"></div></div></div>
      `;

      card.appendChild(wrap);
      card.appendChild(info);

      card.addEventListener('click', () => {
        selectedIndex = idx;
        SoundFX.playMenuSelect();
        updateSelectUI();
      });
      card.addEventListener('dblclick', startMatchFromSelect);

      rosterGrid.appendChild(card);
    });
    updateSelectUI();
  }

  function updateSelectUI() {
    const cards = rosterGrid.querySelectorAll('.fighter-card');
    cards.forEach((card, i) => {
      card.classList.toggle('selected', i === selectedIndex);
    });
    const f = FIGHTERS[selectedIndex];
    selName.textContent = f.name;
    selBeast.textContent = `Beast: ${f.beastName}`;
    selDesc.textContent = f.desc;
  }

  function handleSelectKey(code) {
    let next = selectedIndex;
    const cols = window.innerWidth <= 900 ? 2 : 4;
    if (code === 'ArrowRight') next = (selectedIndex + 1) % FIGHTERS.length;
    else if (code === 'ArrowLeft') next = (selectedIndex - 1 + FIGHTERS.length) % FIGHTERS.length;
    else if (code === 'ArrowDown') next = (selectedIndex + cols) % FIGHTERS.length;
    else if (code === 'ArrowUp') next = (selectedIndex - cols + FIGHTERS.length) % FIGHTERS.length;
    else if (code === 'Enter' || code === 'Space') {
      startMatchFromSelect();
      return;
    }
    if (next !== selectedIndex) {
      selectedIndex = next;
      SoundFX.playMenuSelect();
      updateSelectUI();
    }
  }

  function showOnlyScreen(screen) {
    [
      titleScreen,
      menuScreen,
      optionsScreen,
      adminLoginScreen,
      adminPanelScreen,
      onlineScreen,
      leaderboardScreen,
      storyScreen,
      selectScreen,
      vsScreen,
      stageSelectScreen,
      bossChallengeScreen,
      victoryScreen,
      creditsCutscene,
      pauseScreen
    ].forEach((el) => el.classList.add('hidden'));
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
      !onlineRole &&
      (gameMode === 'FIGHT' || gameMode === 'ROUND_INTRO' || gameMode === 'ROUND_END');
    if (btnPause) btnPause.classList.toggle('hidden', !canPause);
  }

  function togglePause() {
    if (onlineRole) return; // Never pause online multiplayer
    if (gameMode !== 'FIGHT' && gameMode !== 'ROUND_INTRO' && gameMode !== 'ROUND_END') return;
    isPaused = !isPaused;
    pauseScreen.classList.toggle('hidden', !isPaused);
    SoundFX.playMenuSelect();
  }

  function syncPlayerNameFromInput(val) {
    const clean = (val || '').trim();
    if (clean) {
      playerName = clean.slice(0, 20);
      localStorage.setItem('br_player_name', playerName);
    }
    if (globalPlayerNameInput) globalPlayerNameInput.value = playerName;
    if (onlinePlayerNameInput) onlinePlayerNameInput.value = playerName;
  }

  function goToMenu() {
    SoundFX.stopBossBGM();
    SoundFX.stopBattleBGM();
    SoundFX.startBGM();
    SoundFX.playMenuConfirm();
    isPaused = false;
    if (onlineSelectInterval) {
      clearInterval(onlineSelectInterval);
      onlineSelectInterval = null;
    }
    if (onlineSelectBar) onlineSelectBar.classList.add('hidden');
    if (btnConfirmFighter) {
      btnConfirmFighter.disabled = false;
      btnConfirmFighter.textContent = 'FIGHT!';
    }
    standaloneCredits = false;
    onlineRole = null;
    OnlineManager.closeHostedRoom();
    OnlineManager.disconnectChannel();
    gameMode = 'MENU';
    syncPlayerNameFromInput(playerName);
    hudEl.classList.add('hidden');
    showOnlyScreen(menuScreen);
  }

  function continueFromStory() {
    if (pendingNextMode === 'online') goToOnline();
    else goToSelect();
  }

  window.addEventListener('beforeunload', () => {
    OnlineManager.closeHostedRoom();
  });

  function openAdminLogin() {
    SoundFX.playMenuConfirm();
    gameMode = 'ADMIN_LOGIN';
    adminUsernameInput.value = '';
    adminPasswordInput.value = '';
    adminLoginError.textContent = '';
    hudEl.classList.add('hidden');
    showOnlyScreen(adminLoginScreen);
  }

  async function handleAdminLogin() {
    const user = (adminUsernameInput.value || '').trim();
    const pass = adminPasswordInput.value || '';
    adminLoginError.textContent = 'Verifying...';
    const ok = await OnlineManager.verifyAdminLogin(user, pass);
    if (!ok) {
      adminLoginError.textContent = 'Invalid username or password.';
      return;
    }
    adminSession = { username: user, password: pass };
    adminLoginError.textContent = '';
    gameMode = 'ADMIN_PANEL';
    showOnlyScreen(adminPanelScreen);
    switchAdminTab('scores');
  }

  function switchAdminTab(tab) {
    const isScores = tab === 'scores';
    adminScoresPane.classList.toggle('hidden', !isScores);
    adminTrafficPane.classList.toggle('hidden', isScores);
    btnAdminTabScores.className = `arcade-btn ${isScores ? 'primary' : 'secondary'}`;
    btnAdminTabTraffic.className = `arcade-btn ${!isScores ? 'primary' : 'secondary'}`;
    if (isScores) loadAdminScores();
    else loadAdminTraffic();
  }

  async function loadAdminTraffic() {
    if (!adminSession) return;
    adminTrafficList.innerHTML = '<div class="empty-msg">Loading player traffic...</div>';
    const logs = await OnlineManager.fetchTrafficLogsAsAdmin(adminSession.username, adminSession.password, 60);
    if (!logs.length) {
      adminTrafficSummary.textContent = '0 recorded visits yet.';
      adminTrafficList.innerHTML = '<div class="empty-msg">No traffic logs yet.</div>';
      return;
    }
    const uniqueCountries = new Set(logs.map((l) => l.location || 'Unknown'));
    adminTrafficSummary.textContent = `Recent Visits: ${logs.length} | Distinct Locations: ${uniqueCountries.size}`;
    adminTrafficList.innerHTML = '';
    logs.forEach((l) => {
      const dt = l.created_at ? new Date(l.created_at).toLocaleString() : '';
      const fighterName = l.fighter_id ? getFighterById(l.fighter_id).name : '-';
      const row = document.createElement('div');
      row.className = 'score-row';
      row.innerHTML = `
        <span><span class="score-player-name">${escapeHtml(l.player_name)}</span> (<span class="score-char-name">${escapeHtml(fighterName)}</span>) &bull; ${escapeHtml(l.mode.toUpperCase())}</span>
        <span style="display:flex; align-items:center; gap:8px;">
          <span class="score-loc"><strong>${escapeHtml(l.location || 'Unknown')}</strong> &bull; ${escapeHtml(dt)}</span>
          <button class="mini-btn" style="background:#7a1622; border-color:#ff4d6d;">DELETE</button>
        </span>
      `;
      row.querySelector('button').addEventListener('click', async () => {
        if (!adminSession) return;
        const deleted = await OnlineManager.deleteTrafficLogAsAdmin(adminSession.username, adminSession.password, l.id);
        if (deleted) await loadAdminTraffic();
      });
      adminTrafficList.appendChild(row);
    });
  }

  async function loadAdminScores() {
    adminScoresList.innerHTML = '<div class="empty-msg">Loading high scores...</div>';
    const rows = await OnlineManager.fetchHighScores(30);
    if (!rows.length) {
      adminScoresList.innerHTML = '<div class="empty-msg">No high scores in database.</div>';
      return;
    }
    adminScoresList.innerHTML = '';
    rows.forEach((r) => {
      const row = document.createElement('div');
      row.className = 'score-row';
      row.innerHTML = `
        <span><strong>${escapeHtml(r.player_name)}</strong> (${escapeHtml(getFighterById(r.fighter_id).name)}) &bull; ${r.score} PTS (${r.mode.toUpperCase()})</span>
        <button class="mini-btn" style="background:#7a1622; border-color:#ff4d6d;">DELETE</button>
      `;
      row.querySelector('button').addEventListener('click', async () => {
        if (!adminSession) return;
        const deleted = await OnlineManager.deleteHighScoreAsAdmin(adminSession.username, adminSession.password, r.id);
        if (deleted) await loadAdminScores();
      });
      adminScoresList.appendChild(row);
    });
  }

  async function handleAdminClearAll() {
    if (!adminSession) return;
    await OnlineManager.clearAllHighScoresAsAdmin(adminSession.username, adminSession.password);
    await loadAdminScores();
  }

  function openOptions() {
    SoundFX.playMenuConfirm();
    gameMode = 'OPTIONS';
    if (optDifficulty) optDifficulty.value = gameOptions.difficulty;
    if (optTime) optTime.value = String(gameOptions.matchTime);
    if (optGore) optGore.value = gameOptions.bloodGore ? 'on' : 'off';
    hudEl.classList.add('hidden');
    showOnlyScreen(optionsScreen);
  }

  function saveAndCloseOptions() {
    if (optDifficulty) gameOptions.difficulty = optDifficulty.value;
    if (optTime) gameOptions.matchTime = Number(optTime.value) || 99;
    if (optGore) gameOptions.bloodGore = optGore.value === 'on';
    localStorage.setItem('br_options', JSON.stringify(gameOptions));
    goToMenu();
  }

  function openStandaloneCredits() {
    SoundFX.playMenuConfirm();
    standaloneCredits = true;
    gameMode = 'CREDITS';
    document.getElementById('credits-winner-title').textContent = 'CREDITS';
    btnCreditsRematch.textContent = 'MAIN MENU';
    btnCreditsChange.textContent = 'BACK';
    const roll = document.getElementById('credits-roll');
    roll.style.animation = 'none';
    void roll.offsetWidth;
    roll.style.animation = '';
    hudEl.classList.add('hidden');
    showOnlyScreen(creditsCutscene);
  }

  async function openLeaderboard() {
    SoundFX.playMenuConfirm();
    gameMode = 'SCORES';
    hudEl.classList.add('hidden');
    showOnlyScreen(leaderboardScreen);
    await loadLeaderboard();
  }

  async function loadLeaderboard() {
    leaderboardList.innerHTML = '<div class="empty-msg">Loading high scores...</div>';
    const rows = await OnlineManager.fetchHighScores(15);
    if (!rows.length) {
      leaderboardList.innerHTML = '<div class="empty-msg">No high scores yet. Play Arcade or Online to set one!</div>';
      return;
    }
    leaderboardList.innerHTML = rows
      .map(
        (r, i) => `
        <div class="score-row">
          <span><strong>#${i + 1}</strong> <span class="score-player-name">${escapeHtml(r.player_name)}</span> (<span class="score-char-name">${escapeHtml(getFighterById(r.fighter_id).name)}</span>) <span class="score-loc">&bull; ${escapeHtml(r.location || 'Unknown')}${r.clear_time ? ` &bull; ${escapeHtml(r.clear_time)}` : ''}</span></span>
          <span><strong>${r.score} PTS</strong> &bull; ${r.mode.toUpperCase()}</span>
        </div>`
      )
      .join('');
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  let onlineHostFighterId = null;
  let onlineGuestFighterId = null;
  let onlineLocalConfirmed = false;
  let onlineSelectSeconds = 20;
  let onlineSelectInterval = null;
  let onlineRoomsRefreshTimer = null;

  function stopOnlineRoomsAutoRefresh() {
    if (onlineRoomsRefreshTimer) {
      clearInterval(onlineRoomsRefreshTimer);
      onlineRoomsRefreshTimer = null;
    }
  }

  function enterOnlineFighterSelect() {
    pendingOnlineStage = null;
    onlineHostFighterId = null;
    onlineGuestFighterId = null;
    onlineLocalConfirmed = false;
    onlineSelectSeconds = 20;
    if (onlineSelectInterval) clearInterval(onlineSelectInterval);

    if (onlineSelectBar) onlineSelectBar.classList.remove('hidden');
    if (onlineSelectTimerEl) onlineSelectTimerEl.textContent = 'TIME: 20s';
    if (onlineSelectOppEl) onlineSelectOppEl.textContent = 'OPPONENT: SELECTING...';
    if (btnConfirmFighter) {
      btnConfirmFighter.disabled = false;
      btnConfirmFighter.textContent = 'LOCK IN!';
    }

    goToSelect();

    onlineSelectInterval = setInterval(() => {
      if (gameMode !== 'SELECT' || !onlineRole) {
        clearInterval(onlineSelectInterval);
        onlineSelectInterval = null;
        return;
      }
      onlineSelectSeconds--;
      if (onlineSelectTimerEl) {
        onlineSelectTimerEl.textContent = `TIME: ${Math.max(0, onlineSelectSeconds)}s`;
      }
      if (onlineSelectSeconds <= 0) {
        clearInterval(onlineSelectInterval);
        onlineSelectInterval = null;
        if (!onlineLocalConfirmed) {
          startMatchFromSelect();
        }
      }
    }, 1000);
  }

  function handleOnlineFighterPick(payload) {
    if (!payload || !payload.fighterId) return;
    if (payload.role === 'host') onlineHostFighterId = payload.fighterId;
    else if (payload.role === 'guest') onlineGuestFighterId = payload.fighterId;
    if (onlineSelectOppEl) {
      onlineSelectOppEl.textContent = `OPPONENT READY: ${getFighterById(payload.fighterId).name.toUpperCase()}`;
    }
    tryStartOnlineMatchFromSelect();
  }

  function tryStartOnlineMatchFromSelect() {
    if (!onlineRole || !onlineHostFighterId || !onlineGuestFighterId) return;
    if (onlineSelectInterval) {
      clearInterval(onlineSelectInterval);
      onlineSelectInterval = null;
    }
    if (onlineSelectBar) onlineSelectBar.classList.add('hidden');
    if (btnConfirmFighter) {
      btnConfirmFighter.disabled = false;
      btnConfirmFighter.textContent = 'FIGHT!';
    }
    const localFighterId = onlineRole === 'host' ? onlineHostFighterId : onlineGuestFighterId;
    OnlineManager.logPlayerVisit({ playerName, mode: 'online', fighterId: localFighterId });
    if (onlineRole === 'host') {
      openStageSelect({
        kicker: 'ONLINE • YOU PICK THE ARENA',
        autoSeconds: 15,
        onConfirm: (idx) => {
          const meta = window.Stage3D && window.Stage3D.STAGES[idx];
          const weather = meta ? meta.weather[Math.floor(Math.random() * meta.weather.length)] : null;
          OnlineManager.sendBroadcast('stage_pick', { stageIdx: idx, weather });
          startOnlineMatchOnStage(idx, weather);
        }
      });
    } else if (pendingOnlineStage) {
      startOnlineMatchOnStage(pendingOnlineStage.stageIdx, pendingOnlineStage.weather);
    } else {
      openStageSelect({ kicker: 'ONLINE • HOST IS PICKING THE ARENA...', readonly: true, note: 'Waiting for host...' });
    }
  }

  async function goToOnline() {
    SoundFX.startBattleBGM();
    SoundFX.playMenuConfirm();
    if (onlinePlayerNameInput) onlinePlayerNameInput.value = '';
    onlineStatusEl.style.color = '';
    onlineStatusEl.textContent = 'Enter your name, then host or join a match.';
    gameMode = 'ONLINE';
    hudEl.classList.add('hidden');
    showOnlyScreen(onlineScreen);
    await refreshOpenRooms();
    stopOnlineRoomsAutoRefresh();
    onlineRoomsRefreshTimer = setInterval(() => {
      if (gameMode !== 'ONLINE') {
        stopOnlineRoomsAutoRefresh();
        return;
      }
      refreshOpenRooms({ silent: true });
    }, 2000);
  }

  async function refreshOpenRooms({ silent = false } = {}) {
    if (!silent) {
      onlineRoomsList.innerHTML = '<div class="empty-msg">Loading open rooms...</div>';
    }
    const rooms = await OnlineManager.listWaitingRooms();
    if (!rooms.length) {
      onlineRoomsList.innerHTML = '<div class="empty-msg">No open rooms. Click HOST GAME to create one!</div>';
      return;
    }
    onlineRoomsList.innerHTML = '';
    rooms.forEach((r) => {
      const row = document.createElement('div');
      row.className = 'room-row';
      row.innerHTML = `
        <span><strong>${escapeHtml(r.code)}</strong> &bull; ${escapeHtml(r.host_name)}</span>
        <button class="mini-btn">JOIN</button>
      `;
      row.querySelector('button').addEventListener('click', () => handleJoinRoom(r.code));
      onlineRoomsList.appendChild(row);
    });
  }

  async function handleHostRoom() {
    const enteredName = (onlinePlayerNameInput.value || '').trim();
    if (!enteredName) {
      onlineStatusEl.style.color = '#ff6b6b';
      onlineStatusEl.textContent = 'Please enter Your Name first (required)!';
      onlinePlayerNameInput.focus();
      return;
    }
    onlineStatusEl.style.color = '';
    syncPlayerNameFromInput(enteredName);
    onlineStatusEl.textContent = 'Creating room in Supabase...';
    try {
      const code = await OnlineManager.hostRoom(playerName, FIGHTERS[0].id);
      onlineRole = 'host';
      onlineHostName = playerName;
      onlineStatusEl.textContent = `Room ${code} created! Share code & waiting for opponent...`;

      const onlineCallbacks = {
        onGuestJoin: (payload) => {
          OnlineManager.stopHeartbeat();
          onlineGuestName = payload.guestName || 'Guest';
          enterOnlineFighterSelect();
        },
        onFighterPick: (payload) => handleOnlineFighterPick(payload),
        onRemoteInput: (inp) => {
          if (inp) {
            remoteInput.left = !!inp.left;
            remoteInput.right = !!inp.right;
            remoteInput.up = !!inp.up;
            remoteInput.down = !!inp.down;
            remoteInput.block = !!inp.block;
            remoteInput.jump = !!inp.jump;
            if (inp.punch) remoteInput.punch = true;
            if (inp.kick) remoteInput.kick = true;
            if (inp.transform) remoteInput.transform = true;
          }
        },
        onRematchRequest: (payload) => handleIncomingRematchRequest(payload),
        onRematchAccept: () => {
          SoundFX.playMenuConfirm();
          nextStageIdx = currentStageIdx;
          startMatch(p1.data, p2.data);
        },
        onRematchDecline: () => {
          OnlineManager.disconnectChannel();
          onlineRole = null;
          goToMenu();
        },
        onPeerLeave: () => {
          if (gameMode === 'FIGHT' || gameMode === 'ROUND_INTRO' || ((gameMode === 'SELECT' || gameMode === 'STAGE_SELECT') && onlineRole)) {
            showBanner('OPPONENT LEFT', 'Returning to menu...', 90);
          }
        }
      };
      OnlineManager.connectChannel(code, onlineCallbacks);
    } catch (err) {
      onlineStatusEl.textContent = `Host error: ${err.message || err}`;
    }
  }

  async function handleJoinRoom(rawCode) {
    const enteredName = (onlinePlayerNameInput.value || '').trim();
    if (!enteredName) {
      onlineStatusEl.style.color = '#ff6b6b';
      onlineStatusEl.textContent = 'Please enter Your Name first (required)!';
      onlinePlayerNameInput.focus();
      return;
    }
    const code = (rawCode || '').trim().toUpperCase();
    if (!code) {
      onlineStatusEl.style.color = '#ff6b6b';
      onlineStatusEl.textContent = 'Enter a 6-character room code first.';
      return;
    }
    onlineStatusEl.style.color = '';
    syncPlayerNameFromInput(enteredName);
    onlineStatusEl.textContent = `Joining room ${code}...`;
    try {
      const room = await OnlineManager.joinRoom(code, playerName, FIGHTERS[1].id);
      onlineRole = 'guest';
      onlineHostName = room.host_name;
      onlineGuestName = playerName;

      OnlineManager.connectChannel(code, {
        onFighterPick: (payload) => handleOnlineFighterPick(payload),
        onStagePick: (payload) => handleRemoteStagePick(payload),
        onStageHover: (payload) => handleRemoteStageHover(payload),
        onRemoteState: (st) => applyRemoteState(st),
        onMatchEnd: (payload) => handleOnlineMatchEnd(payload),
        onRematchRequest: (payload) => handleIncomingRematchRequest(payload),
        onRematchAccept: () => {
          SoundFX.playMenuConfirm();
          nextStageIdx = currentStageIdx;
          startMatch(p1.data, p2.data);
        },
        onRematchDecline: () => {
          OnlineManager.disconnectChannel();
          onlineRole = null;
          goToMenu();
        },
        onPeerLeave: () => {
          if (gameMode === 'FIGHT' || gameMode === 'ROUND_INTRO' || ((gameMode === 'SELECT' || gameMode === 'STAGE_SELECT') && onlineRole)) {
            showBanner('HOST DISCONNECTED', 'Returning to menu...', 90);
          }
        }
      });

      // Notify Host that Guest is connected so both enter Fighter Select
      setTimeout(() => {
        OnlineManager.sendBroadcast('guest_join', {
          guestName: playerName
        });
      }, 350);

      enterOnlineFighterSelect();
    } catch (err) {
      onlineStatusEl.textContent = `Join error: ${err.message || err}`;
    }
  }

  function showBossChallenge() {
    SoundFX.startBossBGM();
    gameMode = 'BOSS_INTRO';
    btnBossMenu.disabled = false;
    btnBossMenu.textContent = 'RUN AWAY';
    const quoteEl = document.getElementById('boss-challenge-quote');
    quoteEl.style.color = '';
    const bossQuotes = [
      '"I coded this game, so I definitely rigged my own hitboxes!"',
      '"Still undefeated since 2004 canteen lunch. Prepare to get clawed!"',
      '"You beat the others... now face the Creator, Director & Stunt Double!"'
    ];
    quoteEl.textContent = bossQuotes[Math.floor(Math.random() * bossQuotes.length)];
    const bossCanvas = document.getElementById('boss-challenge-canvas');
    drawPortrait(bossCanvas, p2.data, false);
    hudEl.classList.add('hidden');
    showOnlyScreen(bossChallengeScreen);
    SoundFX.playTransform(p2.data.id);
  }

  function acceptBossChallenge() {
    SoundFX.playMenuConfirm();
    SoundFX.startBossBGM();
    startRound();
  }

  document.addEventListener('pointerdown', () => SoundFX.resumeCurrentBGM(), { passive: true });
  document.addEventListener('keydown', () => SoundFX.resumeCurrentBGM());

  function goToStory() {
    SoundFX.startBGM();
    SoundFX.playMenuConfirm();
    gameMode = 'STORY';
    hudEl.classList.add('hidden');
    showOnlyScreen(storyScreen);
  }

  function goToSelect() {
    SoundFX.startBattleBGM();
    SoundFX.playMenuConfirm();
    SoundFX.playChooseFighter();
    if (!onlineRole) {
      if (onlineSelectBar) onlineSelectBar.classList.add('hidden');
      if (btnConfirmFighter) {
        btnConfirmFighter.disabled = false;
        btnConfirmFighter.textContent = 'FIGHT!';
      }
    }
    gameMode = 'SELECT';
    hudEl.classList.add('hidden');
    showOnlyScreen(selectScreen);
  }

  function handleIncomingRematchRequest(payload) {
    if (gameMode !== 'MATCH_END') return;
    const fromName = (payload && payload.from) || 'Opponent';
    rematchPromptText.textContent = `${fromName} wants a REMATCH!`;
    onlineRematchPrompt.classList.remove('hidden');
    victoryActionsDefault.classList.add('hidden');
  }

  function showMatchEndScreen(title, subtitle) {
    gameMode = 'MATCH_END';
    btnRematch.disabled = false;
    onlineRematchPrompt.classList.add('hidden');
    victoryActionsDefault.classList.remove('hidden');
    document.getElementById('victory-title').textContent = title;
    document.getElementById('victory-subtitle').textContent = subtitle;
    showOnlyScreen(victoryScreen);
  }

  function startMatchFromSelect() {
    SoundFX.playMenuConfirm();
    const playerFighter = FIGHTERS[selectedIndex];
    if (onlineRole === 'host' || onlineRole === 'guest') {
      if (onlineLocalConfirmed) return;
      onlineLocalConfirmed = true;
      if (onlineRole === 'host') onlineHostFighterId = playerFighter.id;
      else onlineGuestFighterId = playerFighter.id;
      if (btnConfirmFighter) {
        btnConfirmFighter.disabled = true;
        btnConfirmFighter.textContent = 'READY!';
      }
      OnlineManager.sendBroadcast('fighter_pick', {
        role: onlineRole,
        fighterId: playerFighter.id
      });
      tryStartOnlineMatchFromSelect();
      return;
    }
    openStageSelect({
      kicker: 'ARCADE • CHOOSE YOUR FIRST BATTLEGROUND',
      onConfirm: (idx) => startArcadeLadder(playerFighter, idx),
      onBack: () => goToSelect()
    });
  }

  // ---- Stage Select (live 3D preview behind the overlay) ----
  let stageSelectIdx = 0;
  let stageSelectCtx = null;
  let stageSelectTimer = null;
  let stageHoverSentAt = 0;
  let pendingOnlineStage = null;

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
      if (st.id) card.style.setProperty('--thumb', `url(assets/stage_thumbs/${st.id}.webp)`);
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
    if (onlineRole === 'host' && stageSelectCtx && !stageSelectCtx.readonly) {
      const now = Date.now();
      if (now - stageHoverSentAt > 150) {
        stageHoverSentAt = now;
        OnlineManager.sendBroadcast('stage_hover', { stageIdx: stageSelectIdx });
      }
    }
  }

  // stage3d.js is an ES module (deferred), so it may register after this script runs
  function attachStage3DListeners() {
    if (!window.Stage3D || attachStage3DListeners.done) return;
    attachStage3DListeners.done = true;
    window.Stage3D.on('progress', ({ idx, value }) => {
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

  function startOnlineMatchOnStage(idx, weather) {
    pendingOnlineStage = null;
    nextStageIdx = idx;
    if (weatherSystem && weather) weatherSystem.setPreset(weather);
    startMatch(getFighterById(onlineHostFighterId), getFighterById(onlineGuestFighterId));
    if (weather && weatherSystem && weatherSystem.preset !== weather) pickStage(idx, weather);
  }

  function handleRemoteStagePick(payload) {
    if (onlineRole !== 'guest' || !payload || typeof payload.stageIdx !== 'number') return;
    if (gameMode === 'STAGE_SELECT') startOnlineMatchOnStage(payload.stageIdx, payload.weather);
    else pendingOnlineStage = payload;
  }

  function handleRemoteStageHover(payload) {
    if (onlineRole !== 'guest' || gameMode !== 'STAGE_SELECT' || !payload) return;
    highlightStage(payload.stageIdx, { silent: true });
  }

  function startArcadeLadder(playerFighter, firstStageIdx = null) {
    onlineRole = null;
    arcadeScore = 0;
    liveMatchScore = 0;
    arcadeStartTime = Date.now();
    OnlineManager.logPlayerVisit({ playerName, mode: 'arcade', fighterId: playerFighter.id });
    const nonBossPool = FIGHTERS.filter((f) => f.id !== playerFighter.id && f.id !== 'vickey');
    // Shuffle non-boss pool for Stages 1-4
    for (let i = nonBossPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [nonBossPool[i], nonBossPool[j]] = [nonBossPool[j], nonBossPool[i]];
    }
    const boss = getFighterById('vickey');
    arcadeOpponents = [nonBossPool[0], nonBossPool[1], nonBossPool[2], nonBossPool[3], boss];
    arcadeStage = 1;
    stageDeck = [];
    nextStageIdx = typeof firstStageIdx === 'number' ? firstStageIdx : null;
    startMatch(playerFighter, arcadeOpponents[0]);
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
      animOffset: isCPU ? 20 : 0,
      aiCooldown: 28,
      aiAction: 'pause',
      aiReactionTimer: 0
    };
  }

  function startMatch(f1Data, f2Data) {
    bannerTimer = 0;
    postMatchCallback = null;
    if (fightBanner) fightBanner.classList.add('hidden');
    hitstopFrames = 0;
    timerTicks = 0;
    isPaused = false;
    lastGuestHudSig = '';
    lastHudTimer = -1;
    remoteInput = {
      left: false,
      right: false,
      up: false,
      down: false,
      block: false,
      punch: false,
      kick: false,
      transform: false
    };
    lastSentGuestInput.left = false;
    lastSentGuestInput.right = false;
    lastSentGuestInput.up = false;
    lastSentGuestInput.down = false;
    bloodDrops = [];
    bloodStains = [];
    shockwaves = [];
    starbursts = [];
    particles = [];
    floatingTexts = [];

    pickStage(nextStageIdx);
    nextStageIdx = null;
    VIEW.camX = 480;
    VIEW.zoom = 1;
    arenaYaw = 0;
    p1 = createFighterState(f1Data, 260, 1, false);
    p2 = createFighterState(f2Data, 700, -1, !onlineRole);
    if (!onlineRole && arcadeStage === 5) {
      p2.maxHealth = Math.round(p2.maxHealth * 2.0);
      p2.health = p2.maxHealth;
      p2.trailHealth = p2.maxHealth;
      SoundFX.startBossBGM();
    } else {
      SoundFX.startBattleBGM();
    }
    roundNumber = 1;
    if (onlineRole) liveMatchScore = 0;

    if (vsStageBadge) {
      if (onlineRole) {
        vsStageBadge.textContent = 'ONLINE VERSUS MATCH';
      } else {
        vsStageBadge.textContent =
          arcadeStage === 5 ? 'FINAL STAGE • CLASS BOSS' : `STAGE ${arcadeStage} OF 5`;
      }
      vsStageBadge.textContent += ` • ${stageName(currentStageIdx)}`;
    }
    document.getElementById('vs-p1-name').textContent = onlineRole
      ? `${onlineHostName.toUpperCase()} (${f1Data.name.toUpperCase()})`
      : f1Data.name.toUpperCase();
    document.getElementById('vs-p1-beast').textContent = `BEAST: ${f1Data.beastName.toUpperCase()}`;
    document.getElementById('vs-p2-name').textContent = onlineRole
      ? `${onlineGuestName.toUpperCase()} (${f2Data.name.toUpperCase()})`
      : arcadeStage === 5
        ? `BOSS: ${f2Data.name.toUpperCase()}`
        : f2Data.name.toUpperCase();
    document.getElementById('vs-p2-beast').textContent = `BEAST: ${f2Data.beastName.toUpperCase()}`;
    const vsP1Canvas = document.getElementById('vs-p1-canvas');
    const vsP2Canvas = document.getElementById('vs-p2-canvas');
    drawPortrait(vsP1Canvas, f1Data, false);
    drawPortrait(vsP2Canvas, f2Data, false);

    gameMode = 'VS';
    vsTimer = 330; // ~5.5 seconds at 60 FPS
    hudEl.classList.add('hidden');
    showOnlyScreen(vsScreen);
    SoundFX.playVsAnnounce();
  }

  function startRound() {
    arenaYaw = 0;
    [p1, p2].forEach((f, idx) => {
      f.sideEvade = 0;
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
      f.beastGauge = 0;
      f.isBeast = false;
      f.state = 'idle';
      f.stateFrame = 0;
      f.walkFrame = 0;
      f.hasHitThisAttack = false;
      f.comboQueued = false;
      f.comboCount = 0;
      f.comboDisplayTimer = 0;
      f.hitstunFrames = 0;
      f.hitFlash = 0;
      f.aiCooldown = 30;
      f.aiReactionTimer = 0;
      f.aiMind = null;
      f.aiSideFrames = 0;
    });

    particles = [];
    bloodDrops = [];
    bloodStains = [];
    floatingTexts = [];
    shockwaves = [];
    starbursts = [];
    roundTimer = onlineRole ? 99 : gameOptions.matchTime;
    timerTicks = 0;
    gameMode = 'ROUND_INTRO';
    introPhase = 1;
    introTimer = 300; // 5 seconds hold for Round 1 / Round 2 / Final Round

    showOnlyScreen(null);
    hudEl.classList.remove('hidden');
    updateHUD();

    const roundTitle =
      roundNumber === 1 ? 'ROUND 1' : roundNumber === 2 ? 'ROUND 2' : 'FINAL ROUND';
    const subTitle = onlineRole
      ? 'ONLINE MATCH'
      : arcadeStage === 5
        ? 'FINAL STAGE'
        : `STAGE ${arcadeStage}`;
    showBanner(roundTitle, subTitle, 300);
    SoundFX.playRoundAnnounce(roundNumber);
  }

  function showBanner(main, sub = '', duration = 75) {
    fightBannerText.textContent = main;
    fightBannerSub.textContent = sub;
    fightBanner.classList.remove('hidden', 'flash');
    void fightBanner.offsetWidth;
    fightBanner.classList.add('flash');
    bannerTimer = duration;
  }

  function showBeastActivateBanner(fighterData, isPlayer2 = false) {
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
  function getAttackSpec(fighter, type) {
    const pwr = fighter.data.stats.power;
    const rng = fighter.data.stats.range;
    // Human form deals 30% damage; Beast form unleashes full 1.45x power
    const formMult = fighter.isBeast ? 1.45 : 0.3;

    if (type === 'punch') {
      return {
        startup: 6,
        active: 6,
        recovery: 10,
        damage: Math.max(1, Math.round((5 + pwr * 0.55) * formMult)),
        range: 64 + rng * 4.5,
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
        range: 60 + rng * 4.2,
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
        range: 86 + rng * 5.4,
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
      range: 82 + rng * 5.2,
      height: 64,
      knockback: fighter.data.id === 'munna' ? 10.5 : 8.0,
      hitstun: 24,
      heavy: true
    };
  }

  function applyTransformKnockback(fighter, opponent) {
    if (onlineRole === 'guest') return;
    const dir = opponent.x >= fighter.x ? 1 : -1;
    opponent.health = Math.max(0, opponent.health - 6);
    opponent.vx = dir * 28;
    opponent.vy = -6.5;
    opponent.state = 'knockdown';
    opponent.knockdownFrames = 120;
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

  function triggerTransform(fighter, opponent) {
    if (fighter.isBeast || fighter.beastGauge < 50) return;
    fighter.isBeast = true;
    // Deplete Beast Gauge over ~10 seconds (600 frames at 60 FPS)
    fighter.beastDrainRate = Math.max(0.08, fighter.beastGauge / 600);
    fighter.state = 'transform';
    fighter.stateFrame = 0;
    fighter.vx = 0;
    SoundFX.playTransform(fighter.data.id);
    showBeastActivateBanner(fighter.data, fighter === p2);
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

    // Short-range shockwave hit
    const dist = Math.abs(fighter.x - opponent.x);
    if (
      dist < 120 &&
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
    if (f.state === 'ko' || f.state === 'victory') return;

    if (f.state === 'knockdown') {
      f.knockdownFrames = (f.knockdownFrames || 0) - 1;
      if (f.knockdownFrames <= 0) f.state = 'idle';
      return;
    }
    if (f.state === 'hitstun') {
      f.hitstunFrames--;
      if (f.hitstunFrames <= 0) f.state = 'idle';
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

      if (
        !f.hasHitThisAttack &&
        f.stateFrame >= spec.startup &&
        f.stateFrame < spec.startup + spec.active
      ) {
        checkAttackHit(f, opponent, spec);
      }

      if (!f.isCPU && (f.state === 'punch' || f.state === 'low_punch') && keysJustPressed.has('KeyS')) {
        f.comboQueued = true;
      }

      const total = spec.startup + spec.active + spec.recovery;
      if (f.stateFrame >= total) {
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

    let left = false;
    let right = false;
    let up = false;
    let down = false;
    let punch = false;
    let kick = false;
    let transform = false;
    let jump = false;
    let cpuSide = null;
    let humanTaps = null;

    if (!f.isCPU && !(onlineRole === 'host' && f === p2)) {
      left = keysHeld.has('ArrowLeft');
      right = keysHeld.has('ArrowRight');
      humanTaps = { up: keysJustPressed.has('ArrowUp'), down: keysJustPressed.has('ArrowDown') };
      up = keysHeld.has('ArrowUp') || humanTaps.up;
      down = keysHeld.has('ArrowDown') || humanTaps.down;
      punch = keysJustPressed.has('KeyA');
      kick = keysJustPressed.has('KeyS');
      transform = keysJustPressed.has('KeyX');
    } else if (onlineRole === 'host' && f === p2) {
      left = remoteInput.left;
      right = remoteInput.right;
      up = remoteInput.up;
      down = remoteInput.down;
      punch = remoteInput.punch;
      kick = remoteInput.kick;
      transform = remoteInput.transform;
      remoteInput.punch = false;
      remoteInput.kick = false;
      remoteInput.transform = false;
    } else {
      const ai = computeCPUInput(f, opponent);
      left = ai.left;
      right = ai.right;
      jump = ai.up;
      cpuSide = ai.sideIn ? -1 : ai.sideOut ? 1 : 0;
      punch = ai.punch;
      kick = ai.kick;
      transform = ai.transform;
    }

    const holdingBack = (f.facing === 1 && left && !right) || (f.facing === -1 && right && !left);
    f.holdingBack = holdingBack;

    if (transform && f.beastGauge >= 50 && !f.isBeast && grounded) {
      triggerTransform(f, opponent);
      return;
    }

    const opponentAttacking =
      opponent &&
      (opponent.state === 'punch' ||
        opponent.state === 'kick' ||
        opponent.state === 'low_punch' ||
        opponent.state === 'low_kick');
    if (holdingBack && grounded && opponentAttacking) {
      f.state = 'block';
      f.vx = 0;
      return;
    }

    if (punch) {
      f.state = down && grounded ? 'low_punch' : 'punch';
      f.stateFrame = 0;
      f.hasHitThisAttack = false;
      f.comboQueued = false;
      if (grounded) f.vx *= 0.2;
      SoundFX.playPunch();
      SoundFX.playAttackVoice(f.data.id, f.isBeast, false);
      return;
    }

    if (kick) {
      f.state = down && grounded ? 'low_kick' : 'kick';
      f.stateFrame = 0;
      f.hasHitThisAttack = false;
      if (grounded) f.vx *= 0.2;
      SoundFX.playKick();
      SoundFX.playAttackVoice(f.data.id, f.isBeast, true);
      return;
    }

    // ↑ = jump, ↓ = crouch. Double-tap ↑ / ↓ = Tekken sidestep into / out of the screen (the fight
    // axis turns inside the 3D world and the camera orbits with it); keep holding the second tap to
    // keep circling. A fresh sidestep briefly makes incoming linear attacks whiff.
    f.inFrame = (f.inFrame || 0) + 1;
    let side = 0;
    let jumpNow = false;
    if (cpuSide !== null) {
      side = cpuSide;
      jumpNow = jump;
      if (side && f.sideMode !== side) { f.sideEvade = 16; f.sideBurst = 12; spawnDust(f.x, STAGE.groundY); }
      f.sideMode = side;
    } else {
      // Human taps come from keydown events (a quick tap can be shorter than a frame)
      const upPress = humanTaps ? humanTaps.up : up && !f.prevUp;
      const downPress = humanTaps ? humanTaps.down : down && !f.prevDown;
      f.prevUp = up;
      f.prevDown = down;
      let dbl = 0;
      if (upPress) { if (f.inFrame - (f.lastUpTap ?? -99) <= 15) dbl = -1; f.lastUpTap = f.inFrame; }
      if (downPress) { if (f.inFrame - (f.lastDownTap ?? -99) <= 15) dbl = 1; f.lastDownTap = f.inFrame; }
      if (dbl && grounded) {
        f.sideMode = dbl;
        f.pendingJump = 0;
        f.lastUpTap = f.lastDownTap = -99;
        f.sideEvade = 16;
        f.sideBurst = 12;
        spawnDust(f.x, STAGE.groundY);
      }
      if (f.sideMode && !(f.sideMode < 0 ? up : down)) f.sideMode = 0;
      side = f.sideMode || 0;
      if (upPress && !dbl) f.pendingJump = 8;
      if (f.pendingJump > 0) {
        f.pendingJump--;
        // A held ↑ is a jump, not the first half of a double-tap: don't make it wait
        if (f.pendingJump === 0 || (up && f.pendingJump <= 3)) { jumpNow = true; f.pendingJump = 0; }
      } else if (up && !side && !upPress) jumpNow = true; // keep hopping while held
    }
    let sidewalking = false;
    if (side && grounded) {
      const rate = f.sideBurst > 0 ? 0.034 : 0.016;
      arenaYaw = Math.max(-ARENA_YAW_MAX, Math.min(ARENA_YAW_MAX, arenaYaw + side * f.facing * rate));
      sidewalking = true;
    }
    f.sidewalking = sidewalking ? side : 0;

    if (!sidewalking && down && grounded && cpuSide === null) {
      f.state = 'crouch';
      f.vx = 0;
      return;
    }

    if (jumpNow && grounded && !sidewalking) {
      // ~30% reduced jump velocity paired with lower gravity for weighty jump arcs
      f.vy = f.data.stats.jumpForce * 0.72;
      f.state = 'jump';
      if (onlineRole === 'guest') f._localJumpUntil = performance.now() + 420;
      SoundFX.playJump(f.isBeast, f.data.id);
      spawnDust(f.x, STAGE.groundY);
    }

    if (left && !right) {
      f.vx = -moveSpeed;
      if (grounded) {
        f.state = 'walk';
        f.walkFrame++;
      } else {
        f.walkFrame = 0;
      }
    } else if (right && !left) {
      f.vx = moveSpeed;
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

  // Tekken-style CPU: a per-round personality, spacing / footsies instead of constant chasing,
  // whiff punishing, block punishing, sidestepping linear attacks, wall awareness and
  // adapting to the player's habits. Scaled by Options Difficulty.
  const AI_DIFF = {
    easy:   { react: 15, block: 0.25, punish: 0.18, side: 0.10, adapt: 0.25, gap: 34, step: 0.55 },
    medium: { react: 9,  block: 0.45, punish: 0.45, side: 0.20, adapt: 0.55, gap: 22, step: 0.75 },
    hard:   { react: 5,  block: 0.66, punish: 0.72, side: 0.28, adapt: 0.85, gap: 14, step: 0.9 },
    brutal: { react: 2,  block: 0.82, punish: 0.92, side: 0.34, adapt: 1.0,  gap: 9,  step: 1.0 }
  };
  const AI_STYLES = {
    // weights for: pressure, footsie, poke, bait, turtle, circle, jumpin
    rushdown: [0.42, 0.16, 0.14, 0.06, 0.04, 0.10, 0.08],
    footsie:  [0.14, 0.34, 0.22, 0.12, 0.06, 0.10, 0.02],
    counter:  [0.08, 0.26, 0.10, 0.20, 0.20, 0.14, 0.02],
    wildcard: [0.24, 0.18, 0.14, 0.10, 0.08, 0.16, 0.10]
  };
  const AI_PLANS = ['pressure', 'footsie', 'poke', 'bait', 'turtle', 'circle', 'jumpin'];
  const isAttackState = (s) => s === 'punch' || s === 'kick' || s === 'low_punch' || s === 'low_kick';

  function newAiMind() {
    const names = Object.keys(AI_STYLES);
    return {
      style: names[Math.floor(Math.random() * names.length)],
      plan: 'footsie', planT: 40, holdDir: 0, holdT: 0,
      queue: [], queueT: 0, atkCd: 30,
      seenAtk: -1, defense: null, defenseT: 0, punished: false,
      wasBlocking: false, lastPlayerX: null,
      // what the player tends to do (decays over time)
      habit: { attacks: 0, approach: 0, jumps: 0, blocks: 0, whiffs: 0 }
    };
  }

  function computeCPUInput(cpu, player) {
    const out = { left: false, right: false, up: false, down: false, block: false, punch: false, kick: false, transform: false, sideIn: false, sideOut: false };
    if (!cpu.aiMind) cpu.aiMind = newAiMind();
    const m = cpu.aiMind;

    let diff = gameOptions.difficulty || 'medium';
    if (!onlineRole && arcadeStage === 5 && cpu === p2) {
      const bossTier = { easy: 'medium', normal: 'hard', medium: 'hard', hard: 'brutal', brutal: 'brutal' };
      diff = bossTier[diff] || 'medium';
    }
    const D = AI_DIFF[diff] || AI_DIFF.medium;

    const dx = player.x - cpu.x;
    const dist = Math.abs(dx);
    const toward = dx >= 0 ? 1 : -1;
    const walk = (dir) => { if (dir > 0) { out.right = toward > 0; out.left = toward < 0; } else if (dir < 0) { out.left = toward > 0; out.right = toward < 0; } };
    const punchR = getAttackSpec(cpu, 'punch').range + 30;
    const kickR = getAttackSpec(cpu, 'kick').range + 34;
    const theirKickR = getAttackSpec(player, 'kick').range + 34;
    const footsieR = Math.max(theirKickR + 22, 150);
    const grounded = cpu.y >= STAGE.groundY - 1;
    const busy = isAttackState(cpu.state) || cpu.state === 'hitstun' || cpu.state === 'knockdown' || cpu.state === 'transform';

    // ---- learn the player's habits (slow decay) ----
    const h = m.habit;
    for (const k in h) h[k] *= 0.9985;
    if (isAttackState(player.state) && player.stateFrame === 1) h.attacks += 1;
    if (player.y < STAGE.groundY - 30 && player.vy < 0 && m.lastVy >= 0) h.jumps += 1;
    if (player.state === 'block') h.blocks += 0.05;
    if (m.lastPlayerX != null && Math.sign(player.x - m.lastPlayerX) === -toward && Math.abs(player.x - m.lastPlayerX) > 1) h.approach += 0.02;
    m.lastPlayerX = player.x;
    m.lastVy = player.vy;
    const spammy = Math.min(1, h.attacks / 12) * D.adapt;
    const turtly = Math.min(1, h.blocks / 6) * D.adapt;

    // ---- an ongoing sidestep / circle ----
    if (cpu.aiSideFrames > 0) {
      cpu.aiSideFrames--;
      out.sideIn = cpu.aiSideDir < 0;
      out.sideOut = cpu.aiSideDir > 0;
      return out;
    }
    if (cpu.state === 'hitstun' || cpu.state === 'knockdown' || cpu.state === 'ko') { m.queue.length = 0; return out; }
    if (m.atkCd > 0) m.atkCd--;

    // ---- defence: read the player's attack once per swing ----
    const pAtk = isAttackState(player.state);
    if (pAtk && (player.state !== m.lastPS || player.stateFrame < m.lastPF)) m.swing = (m.swing || 0) + 1;
    m.lastPS = player.state;
    m.lastPF = player.stateFrame;
    if (pAtk) {
      const spec = getAttackSpec(player, player.state);
      const inStartup = player.stateFrame < spec.startup + spec.active;
      const threat = dist < spec.range + 70;
      if (m.seenAtk !== m.swing && threat && inStartup) {
        m.defenseT++;
        if (m.defenseT >= D.react) {
          m.seenAtk = m.swing;
          m.defenseT = 0;
          const r = Math.random();
          const sideChance = D.side + spammy * 0.25;
          if (grounded && r < sideChance) {
            cpu.aiSideFrames = 12 + Math.floor(Math.random() * 8);
            cpu.aiSideDir = Math.random() < 0.5 ? -1 : 1;
            m.defense = 'side';
            return out;
          }
          m.defense = r < sideChance + D.block + spammy * 0.15 ? 'block' : 'none';
        }
      }
      if (m.defense === 'block' && player.stateFrame < spec.startup + spec.active + 2) { walk(-1); m.wasBlocking = true; return out; }
      // Whiff punish: the swing missed and the attacker is stuck in recovery
      if (!player.hasHitThisAttack && player.stateFrame >= spec.startup + spec.active && !m.punished && !busy) {
        if (Math.random() < D.punish) {
          m.punished = true;
          h.whiffs += 1;
          if (dist < punchR) out.punch = true;
          else if (dist < kickR + 40) { walk(1); out.kick = dist < kickR; if (!out.kick) m.queue = ['kick']; }
          m.atkCd = D.gap;
          return out;
        }
        m.punished = true;
      }
    } else {
      m.defenseT = 0;
      m.defense = null;
      m.punished = false;
    }

    // Block punish: just absorbed a hit on guard and the attacker is close
    if (m.wasBlocking && cpu.state !== 'block' && !pAtk) {
      m.wasBlocking = false;
      if (dist < punchR + 6 && Math.random() < D.punish * 0.9) {
        out.punch = true;
        m.queue = Math.random() < 0.5 ? ['kick'] : [];
        m.queueT = 9;
        m.atkCd = D.gap;
        return out;
      }
    }
    if (cpu.state === 'block') m.wasBlocking = true;

    // ---- queued string (punch, punch, kick ...) ----
    if (m.queue.length) {
      if (m.queueT > 0) m.queueT--;
      else if (!busy || cpu.stateFrame > 9) {
        const nxt = m.queue.shift();
        if (dist < (nxt === 'kick' ? kickR : punchR) + 10) out[nxt] = true;
        else { m.queue.length = 0; }
        m.queueT = 8 + Math.floor(Math.random() * 5);
        return out;
      }
    }
    if (busy) return out;

    // ---- Beast transform when it matters ----
    const hpLead = cpu.health - player.health;
    if (!cpu.isBeast && cpu.beastGauge >= 50 && dist < 300 && Math.random() < (hpLead < 0 ? 0.03 : 0.012) * (diff === 'brutal' ? 2 : 1)) {
      out.transform = true;
      return out;
    }

    // ---- choose a plan ----
    const nearWall = Math.min(cpu.x - STAGE.leftBound, STAGE.rightBound - cpu.x) < 140;
    const wallBehind = (toward > 0 && cpu.x - STAGE.leftBound < 140) || (toward < 0 && STAGE.rightBound - cpu.x < 140);
    if (--m.planT <= 0) {
      const w = AI_STYLES[m.style].slice();
      if (hpLead > 20) { w[1] += 0.12; w[4] += 0.08; }          // winning: play it safe
      if (hpLead < -25) { w[0] += 0.14; w[6] += 0.04; }         // losing: take risks
      if (spammy > 0.4) { w[3] += 0.12; w[4] += 0.1; w[5] += 0.08; } // player mashes: bait & guard
      if (turtly > 0.4) { w[6] += 0.1; w[3] += 0.08; w[0] -= 0.08; } // player turtles: jump-ins / wait
      if (wallBehind) { w[5] += 0.25; w[0] += 0.1; }             // cornered: sidestep out / push back
      let tot = 0; for (let i = 0; i < w.length; i++) { w[i] = Math.max(0, w[i]); tot += w[i]; }
      let r = Math.random() * tot, i = 0;
      while (i < w.length - 1 && (r -= w[i]) > 0) i++;
      m.plan = AI_PLANS[i];
      m.planT = 50 + Math.floor(Math.random() * 90);
      m.holdT = 0;
      if (m.plan === 'circle' && grounded) {
        cpu.aiSideFrames = 24 + Math.floor(Math.random() * 36);
        cpu.aiSideDir = wallBehind ? (Math.random() < 0.5 ? -1 : 1) : (Math.random() < 0.5 ? -1 : 1);
        m.planT = 20;
        return out;
      }
    }

    // ---- execute the plan ----
    const canAttack = m.atkCd <= 0;
    switch (m.plan) {
      case 'pressure': {
        if (dist > punchR - 8) walk(1);
        else if (canAttack) {
          const r = Math.random();
          if (r < 0.4) { out.punch = true; m.queue = ['punch', 'kick']; }
          else if (r < 0.65) { out.punch = true; m.queue = ['kick']; }
          else if (r < 0.85) out.kick = true;
          else { cpu.aiSideFrames = 10; cpu.aiSideDir = Math.random() < 0.5 ? -1 : 1; } // pressure sidestep
          m.queueT = 9;
          m.atkCd = D.gap + Math.floor(Math.random() * D.gap);
        }
        break;
      }
      case 'footsie': {
        // Dance around the edge of the player's range, stepping in and out
        if (m.holdT-- <= 0) {
          const want = dist > footsieR + 50 ? 1 : dist < footsieR - 25 ? -1 : (Math.random() < 0.5 ? 1 : Math.random() < 0.6 ? -1 : 0);
          m.holdDir = want;
          m.holdT = 8 + Math.floor(Math.random() * 18);
        }
        walk(m.holdDir);
        if (canAttack && dist < kickR && dist > punchR && Math.random() < 0.05 * D.step) { out.kick = true; m.atkCd = D.gap * 2; }
        break;
      }
      case 'poke': {
        if (dist > kickR - 6) walk(1);
        else if (canAttack) { out.kick = true; m.atkCd = D.gap * 2; m.plan = 'footsie'; m.holdDir = -1; m.holdT = 18; }
        break;
      }
      case 'bait': {
        // Step into range, then back off to make the player whiff
        if (m.holdT === 0) m.holdT = 1;
        if (m.holdT === 1) { walk(1); if (dist < theirKickR + 10) m.holdT = 2 + 16; }
        else if (m.holdT > 1) { walk(-1); m.holdT--; if (m.holdT === 1) m.holdT = 0, m.planT = Math.min(m.planT, 10); }
        break;
      }
      case 'turtle': {
        if (dist < theirKickR + 40) walk(-1);
        else if (dist > footsieR + 80) walk(1);
        break;
      }
      case 'jumpin': {
        if (dist > kickR + 120) walk(1);
        else if (grounded && dist < kickR + 120 && dist > punchR) { walk(1); out.up = true; m.queue = ['kick']; m.queueT = 12; m.plan = 'pressure'; }
        else if (dist <= punchR) m.plan = 'pressure';
        break;
      }
      default: break;
    }

    // Never get pinned at the invisible wall with nowhere to go
    if (wallBehind && dist < footsieR && !out.punch && !out.kick && Math.random() < 0.02 * D.step && grounded) {
      cpu.aiSideFrames = 18;
      cpu.aiSideDir = Math.random() < 0.5 ? -1 : 1;
    }
    void nearWall;
    return out;
  }

  // Street Fighter Pushbox, Hurtbox, and Active Attack Hitbox
  function getFighterScale(f) {
    let s = f.data.stats.scale * (f.isBeast ? 1.06 : 1.0);
    if (f.data.id === 'adheesh' && f.isBeast) s = 1.2;
    else if (f.data.id === 'sumit' && f.isBeast) s = 0.85;
    return s;
  }

  function getPushbox(f) {
    const s = getFighterScale(f);
    const w = 48 * s;
    const h = 155 * s;
    return { x: f.x - w / 2, y: f.y - h, w, h };
  }

  function getHurtbox(f) {
    const s = getFighterScale(f);
    const w = 68 * s;
    const isLow = f.state === 'crouch' || f.state === 'low_punch' || f.state === 'low_kick';
    const h = (isLow ? 120 : 192) * s;
    return { x: f.x - w / 2, y: f.y - h, w, h };
  }

  function getActiveHitbox(f) {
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
    else if (f.state === 'low_punch') y = f.y - 90 * s;
    else if (f.state === 'low_kick') y = f.y - 56 * s;
    return { x, y, w, h };
  }

  function boxesIntersect(a, b) {
    if (!a || !b) return false;
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function checkAttackHit(attacker, defender, spec) {
    if (onlineRole === 'guest') return;
    if (defender.state === 'ko' || defender.state === 'transform' || defender.state === 'knockdown') return;
    // Sidestep: the attack travels down the old fight line and whiffs
    if (defender.sideEvade > 0) return;

    const defenderCrouching =
      defender.state === 'crouch' ||
      defender.state === 'low_punch' ||
      defender.state === 'low_kick';
    const attackerGrounded = attacker.y >= STAGE.groundY - 1;

    // Rock-Paper-Scissors: standing mid punch/kick whiffs over crouching opponents
    if (
      attackerGrounded &&
      (attacker.state === 'punch' || attacker.state === 'kick') &&
      defenderCrouching
    ) {
      return;
    }

    const hitbox = getActiveHitbox(attacker);
    const hurtbox = getHurtbox(defender);
    if (!boxesIntersect(hitbox, hurtbox)) return;

    attacker.hasHitThisAttack = true;
    const impactX = Math.max(hurtbox.x, Math.min(hurtbox.x + hurtbox.w, hitbox.x + (attacker.facing === 1 ? hitbox.w * 0.75 : hitbox.w * 0.25)));
    const impactY = hitbox.y + hitbox.h * 0.5;

    const defenderCanBlock =
      defender.state === 'block' ||
      (defender.holdingBack &&
        defender.y >= STAGE.groundY - 1 &&
        (defender.state === 'idle' || defender.state === 'walk' || defender.state === 'crouch'));
    if (defenderCanBlock) {
      defender.state = 'block';
      defender.vx = 0;
      const chipDmg = Math.max(1, Math.round(spec.damage * 0.25));
      defender.health = Math.max(0, defender.health - chipDmg);
      defender.beastGauge = Math.min(100, defender.beastGauge + 4.5);
      defender.blockRecoil = 8;
      attacker.beastGauge = Math.min(100, attacker.beastGauge + 0.5);
      SoundFX.playBlock();
      spawnHitSparks(impactX, impactY, '#5ea8c9', 10);
      shockwaves.push({
        x: impactX,
        y: impactY,
        r: 12,
        maxR: 64,
        color: '#bfefff',
        alpha: 0.95
      });
      spawnFloatingText(defender.x, defender.y - 150, 'BLOCK!', '#5ea8c9');
      hitstopFrames = 4;
    } else {
      defender.health = Math.max(0, defender.health - spec.damage);
      defender.state = 'hitstun';
      defender.hitstunFrames = spec.hitstun;
      defender.hitFlash = 6;
      defender.vx = attacker.facing * spec.knockback;
      if (spec.heavy) defender.vy = -2.4;

      attacker.comboCount++;
      attacker.comboDisplayTimer = 75;
      const localAttacker = onlineRole === 'guest' ? attacker === p2 : attacker === p1;
      if (localAttacker) {
        liveMatchScore += spec.damage * 10 + (attacker.comboCount > 1 ? attacker.comboCount * 15 : 0);
      }
      if (!attacker.isBeast) attacker.beastGauge = Math.min(100, attacker.beastGauge + 1.5);
      if (!defender.isBeast) defender.beastGauge = Math.min(100, defender.beastGauge + 5);

      SoundFX.playHit(spec.heavy);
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
        angle: Math.random() * Math.PI
      });
      spawnFloatingText(defender.x, defender.y - 148, `-${spec.damage}`, spec.heavy ? '#e04f5f' : '#e6e8ee');

      // 4-6 frames hitstop on hit
      hitstopFrames = spec.heavy ? 6 : 4;
      if (spec.heavy) {
        shakeFrames = 8;
        shakeIntensity = 5;
      }
    }

    if (defender.health <= 0 && onlineRole !== 'guest') {
      handleKO(attacker, defender);
    }
  }

  function handleKO(winner, loser) {
    loser.state = 'ko';
    loser.vx = winner.facing * 6;
    loser.vy = -4.5;
    winner.state = 'victory';
    winner.roundsWon++;

    lastRoundWinner = winner;
    SoundFX.playKO();
    spawnDust(loser.x, STAGE.groundY);
    spawnDust(loser.x - 18, STAGE.groundY);
    spawnDust(loser.x + 18, STAGE.groundY);
    hitstopFrames = 12;
    shakeFrames = 18;
    shakeIntensity = 9;

    gameMode = 'ROUND_END';
    lastRoundWinner = winner;
    showBanner('K.O.!', `${winner.data.name.toUpperCase()} TAKES THE ROUND`, 300); // 5 seconds (+2s)
    updateHUD();
  }

  function handleTimeOver() {
    gameMode = 'ROUND_END';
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
    SoundFX.playKO();
    showBanner('TIME OVER!', winner ? `${winner.data.name.toUpperCase()} WINS ROUND` : 'DRAW ROUND', 180); // 3 seconds
    updateHUD();
  }

  function finishRoundTransition() {
    if (p1.roundsWon >= 2 || p2.roundsWon >= 2) {
      const p1Won = p1.roundsWon >= 2;

      if (!onlineRole) {
        if (p1Won) {
          arcadeScore = Math.max(arcadeScore, liveMatchScore) + 500 + Math.round(p1.health * 5);
          liveMatchScore = arcadeScore;
          if (arcadeStage < 5) {
            gameMode = 'POST_MATCH_BANNER';
            showBanner('YOU WIN!', `ADVANCING TO ${arcadeStage + 1 === 5 ? 'FINAL STAGE' : `STAGE ${arcadeStage + 1}`}`, 240);
            SoundFX.playWin();
            postMatchCallback = () => {
              arcadeStage++;
              startMatch(p1.data, arcadeOpponents[arcadeStage - 1]);
            };
            return;
          }
          const elapsedSec = Math.max(1, Math.round((Date.now() - arcadeStartTime) / 1000));
          const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
          const secs = String(elapsedSec % 60).padStart(2, '0');
          const clearTime = `${mins}:${secs}`;
          OnlineManager.submitHighScore({
            playerName,
            fighterId: p1.data.id,
            mode: 'arcade',
            score: arcadeScore + 1000,
            wins: 5,
            clearTime
          });
          gameMode = 'POST_MATCH_BANNER';
          showBanner('YOU WIN!', 'TOURNAMENT CHAMPION!', 240);
          SoundFX.playWin();
          postMatchCallback = () => {
            SoundFX.stopBossBGM();
            hudEl.classList.add('hidden');
            standaloneCredits = false;
            btnCreditsRematch.textContent = 'REMATCH';
            btnCreditsChange.textContent = 'CHANGE FIGHTER';
            gameMode = 'VICTORY_CUTSCENE';
            p1.x = 265;
            p1.y = STAGE.groundY;
            p1.facing = 1;
            p1.state = 'victory';
            document.getElementById('credits-winner-title').textContent =
              `${p1.data.name.toUpperCase()} WINS!`;
            const roll = document.getElementById('credits-roll');
            roll.style.animation = 'none';
            void roll.offsetWidth;
            roll.style.animation = '';
            showOnlyScreen(creditsCutscene);
          };
        } else {
          // Arcade loss: do not store unfinished run on scoreboard
          gameMode = 'POST_MATCH_BANNER';
          showBanner('YOU LOSE!', `${p2.data.name.toUpperCase()} TAKES THE MATCH`, 240);
          SoundFX.playLose();
          postMatchCallback = () => {
            SoundFX.stopBossBGM();
            hudEl.classList.add('hidden');
            showMatchEndScreen(
              'GAME OVER',
              `${p2.data.name} (Beast: ${p2.data.beastName}) defeated you on ${arcadeStage === 5 ? 'Final Stage' : `Stage ${arcadeStage}`}!`
            );
          };
        }
      } else {
        // Online Match End: broadcast to Guest and show 4s YOU WIN! / YOU LOSE! banner
        const payload = {
          p1RoundsWon: p1.roundsWon,
          p2RoundsWon: p2.roundsWon,
          p1Health: p1.health,
          p2Health: p2.health
        };
        OnlineManager.sendBroadcast('match_end', payload);
        handleOnlineMatchEnd(payload);
      }
    } else {
      const localWon =
        onlineRole === 'guest' ? lastRoundWinner === p2 : lastRoundWinner === p1;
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
        if (onlineRole === 'host') broadcastOnlineState();
      };
      if (onlineRole === 'host') broadcastOnlineState();
    }
  }

  function handleOnlineMatchEnd(payload) {
    if (!p1 || !p2) return;
    if (payload) {
      p1.roundsWon = payload.p1RoundsWon ?? p1.roundsWon;
      p2.roundsWon = payload.p2RoundsWon ?? p2.roundsWon;
      p1.health = payload.p1Health ?? p1.health;
      p2.health = payload.p2Health ?? p2.health;
    }
    const p1Won = p1.roundsWon >= 2;
    const localIsP1 = onlineRole === 'host';
    const localFighter = localIsP1 ? p1 : p2;
    const localWon = (localIsP1 && p1Won) || (!localIsP1 && !p1Won);
    const matchScore = Math.max(liveMatchScore, 500) + 1000 + Math.round(localFighter.health * 5);

    // Online Mode: only store the winner on the scoreboard
    if (localWon) {
      OnlineManager.submitHighScore({
        playerName,
        fighterId: localFighter.data.id,
        mode: 'online',
        score: matchScore,
        wins: 1
      });
    }

    gameMode = 'POST_MATCH_BANNER';
    showBanner(
      localWon ? 'YOU WIN!' : 'YOU LOSE!',
      `${p1Won ? onlineHostName : onlineGuestName} wins ${p1.roundsWon} - ${p2.roundsWon}!`,
      240
    );
    if (localWon) SoundFX.playWin();
    else SoundFX.playLose();
    postMatchCallback = () => {
      hudEl.classList.add('hidden');
      showMatchEndScreen(
        localWon ? 'YOU WIN!' : 'YOU LOSE!',
        `${p1Won ? onlineHostName : onlineGuestName} wins ${p1.roundsWon} - ${p2.roundsWon}! Score saved to Supabase.`
      );
    };
  }

  function applyPhysics(f) {
    f.x += f.vx;
    f.y += f.vy;

    if (f.y < STAGE.groundY) {
      f.vy += STAGE.gravity;
    } else {
      if (f.vy > 2.5) spawnDust(f.x, STAGE.groundY);
      f.y = STAGE.groundY;
      f.vy = 0;
    }

    if (f.state === 'knockdown') {
      f.vx *= 0.94;
    } else if (f.state === 'hitstun' || f.state === 'ko') {
      f.vx *= 0.86;
    }

    const minX = f.state === 'knockdown' || f.state === 'ko' ? STAGE.leftBound + 20 : STAGE.leftBound;
    const maxX = f.state === 'knockdown' || f.state === 'ko' ? STAGE.rightBound - 20 : STAGE.rightBound;
    f.x = Math.max(minX, Math.min(maxX, f.x));
    // Tekken-style: the camera keeps both fighters framed, so they can't drift further apart than this
    const other = f === p1 ? p2 : p1;
    if (other && f.state !== 'ko' && other.state !== 'ko') f.x = Math.max(other.x - MAX_SEP, Math.min(other.x + MAX_SEP, f.x));

    if (f.trailHealth > f.health) {
      f.trailHealth = Math.max(f.health, f.trailHealth - 0.55);
    }

    if (f.isBeast && f.state !== 'transform' && gameMode === 'FIGHT') {
      f.beastGauge = Math.max(0, f.beastGauge - (f.beastDrainRate || 0.1));
      if (f.beastGauge <= 0) {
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
    const b1 = getPushbox(p1);
    const b2 = getPushbox(p2);
    if (!boxesIntersect(b1, b2)) return;

    const minDist = (b1.w + b2.w) / 2;
    const dx = p2.x - p1.x;
    const push = (minDist - Math.abs(dx)) / 2;
    const dir = dx >= 0 ? 1 : -1;
    p1.x = Math.max(STAGE.leftBound, Math.min(STAGE.rightBound, p1.x - dir * push));
    p2.x = Math.max(STAGE.leftBound, Math.min(STAGE.rightBound, p2.x + dir * push));
  }

  function drawDebugBoxes() {
    if (!debugBoxes || !p1 || !p2) return;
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

  function spawnHitSparks(x, y, color, count) {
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
    floatingTexts.push({ x, y, text, color, life: 38 });
  }

  let lastHudTimer = -1;
  let lastHudScore = -1;
  let lastHudRound = -1;
  const lastFighterHud = { p1: {}, p2: {} };

  function updateHUD() {
    if (!p1 || !p2) return;

    if (lastHudRound !== roundNumber) {
      lastHudRound = roundNumber;
      document.getElementById('p1-name').textContent = p1.data.name.toUpperCase();
      document.getElementById('p2-name').textContent = p2.data.name.toUpperCase();
      document.getElementById('round-label').textContent = `ROUND ${roundNumber}`;

      const stageBadge = document.getElementById('stage-badge');
      if (stageBadge) {
        if (onlineRole) {
          stageBadge.textContent = 'ONLINE 1V1';
          stageBadge.classList.remove('boss');
        } else {
          stageBadge.textContent = arcadeStage === 5 ? 'FINAL STAGE' : `STAGE ${arcadeStage}`;
          stageBadge.classList.toggle('boss', arcadeStage === 5);
        }
      }
    }

    if (lastHudTimer !== roundTimer) {
      lastHudTimer = roundTimer;
      const timerBox = document.getElementById('timer-box');
      timerBox.textContent = String(roundTimer).padStart(2, '0');
      timerBox.classList.toggle('urgent', roundTimer <= 15);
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
        if (el) el.classList.toggle('active', keysHeld.has(code));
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
      const beastLabel = document.getElementById(`${prefix}-beast-label`);
      if (beastLabel) {
        beastLabel.textContent = `BEAST: ${f.data.beastName.toUpperCase()}`;
      }
    }

    const beastRound = Math.round(f.beastGauge * 10) / 10;
    const ready = !f.isBeast && f.beastGauge >= 50;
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
      badge.textContent = f.isBeast ? `BEAST: ${f.data.beastName.toUpperCase()}` : 'HUMAN';
      badge.className = `form-badge ${f.isBeast ? 'beast' : 'human'}`;
    }

    if (cache.ready !== ready) {
      cache.ready = ready;
      document.getElementById(`${prefix}-beast-ready`).classList.toggle('hidden', !ready);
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
      const pips = document.getElementById(`${prefix}-rounds`).children;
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
      pt.life--;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = pt.life / pt.maxLife;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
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

  function packFighterState(f) {
    return {
      x: Math.round(f.x),
      y: Math.round(f.y),
      vx: f.vx,
      vy: f.vy,
      facing: f.facing,
      health: f.health,
      trailHealth: f.trailHealth,
      beastGauge: Math.round(f.beastGauge),
      isBeast: f.isBeast,
      roundsWon: f.roundsWon,
      state: f.state,
      stateFrame: f.stateFrame,
      hitstunFrames: f.hitstunFrames || 0,
      knockdownFrames: f.knockdownFrames || 0,
      walkFrame: f.walkFrame,
      comboCount: f.comboCount,
      hitFlash: f.hitFlash,
      blockRecoil: f.blockRecoil
    };
  }

  function triggerGuestNetFeedback(f, snap) {
    if (!f || !snap || !p1 || !p2) return;
    const impactX = (p1.x + p2.x) / 2;
    const impactY = f.y - 105;

    if (snap.isBeast && !f.isBeast) {
      SoundFX.playTransform(f.data.id);
      showBeastActivateBanner(f.data, f === p2);
      shockwaves.push({
        x: f.x,
        y: f.y - 64,
        r: 18,
        maxR: 135,
        color: f.data.palette.accent,
        alpha: 1
      });
      spawnFloatingText(
        f.x,
        f.y - 125,
        `BEAST: ${f.data.beastName.toUpperCase()}!`,
        f.data.palette.accent
      );
    }

    if (snap.health < f.health && snap.hitFlash > 0) {
      const dmg = Math.max(1, Math.round(f.health - snap.health));
      const heavy = dmg >= 10;
      const dir = f === p2 ? p1.facing : p2.facing;
      SoundFX.playHit(heavy);
      SoundFX.playHitVoice(f.data.id, f.isBeast);
      spawnHitSparks(impactX, impactY, heavy ? '#ff4d6d' : '#ffd369', heavy ? 18 : 11);
      if (gameOptions.bloodGore) {
        spawnBloodSpray(impactX, impactY, dir, heavy ? 22 : 12);
      }
      starbursts.push({
        x: impactX,
        y: impactY,
        radius: heavy ? 52 : 34,
        color: heavy ? '#ff3b5c' : '#ffe169',
        life: heavy ? 10 : 7,
        maxLife: heavy ? 10 : 7,
        angle: Math.random() * Math.PI
      });
      spawnFloatingText(f.x, f.y - 148, `-${dmg}`, heavy ? '#e04f5f' : '#e6e8ee');
      if (heavy) {
        shakeFrames = 8;
        shakeIntensity = 5;
      }
    } else if (snap.blockRecoil > 0 && f.blockRecoil === 0) {
      SoundFX.playBlock();
      spawnHitSparks(impactX, impactY, '#5ea8c9', 10);
      shockwaves.push({
        x: impactX,
        y: impactY,
        r: 12,
        maxR: 64,
        color: '#bfefff',
        alpha: 0.95
      });
      spawnFloatingText(f.x, f.y - 150, 'BLOCK!', '#5ea8c9');
    }
  }

  function applyFighterSnapshot(f, snap, isLocalPredicted) {
    if (!f || !snap) return;
    triggerGuestNetFeedback(f, snap);
    if (isLocalPredicted) {
      const dx = snap.x - f.x;
      const dy = snap.y - f.y;
      // Avoid rubber-banding during normal movement/RTT lead; only correct large drift or when idle
      if (Math.abs(dx) > 140) f.x = snap.x;
      else if (Math.abs(dx) > 75) f.x += dx * 0.2;
      else if (f.state === 'idle' && Math.abs(f.vx) < 0.2 && Math.abs(snap.vx) < 0.2 && Math.abs(dx) > 4) {
        f.x += dx * 0.18;
      }

      const inJumpGrace = f._localJumpUntil && performance.now() < f._localJumpUntil;
      if (!inJumpGrace && Math.abs(dy) > 155) {
        f.y = snap.y;
        f.vy = snap.vy;
      }

      f.health = snap.health;
      f.trailHealth = snap.trailHealth;
      f.beastGauge = snap.beastGauge;
      f.isBeast = snap.isBeast;
      f.roundsWon = snap.roundsWon;
      f.comboCount = snap.comboCount;
      f.hitFlash = snap.hitFlash;
      f.blockRecoil = snap.blockRecoil;

      const isAuthOverride =
        snap.state === 'hitstun' ||
        snap.state === 'knockdown' ||
        snap.state === 'ko' ||
        snap.state === 'block' ||
        snap.state === 'victory' ||
        snap.state === 'transform';
      const wasAuthOverride =
        f.state === 'hitstun' ||
        f.state === 'knockdown' ||
        f.state === 'ko' ||
        f.state === 'block';

      if (isAuthOverride || wasAuthOverride) {
        f.state = snap.state;
        f.stateFrame = snap.stateFrame;
        f.hitstunFrames = snap.hitstunFrames ?? 0;
        f.knockdownFrames = snap.knockdownFrames ?? 0;
        f.vx = snap.vx;
        f.vy = snap.vy;
        f.facing = snap.facing;
      }
      return;
    }

    // Remote opponent (Host p1): store net target for smooth 60 FPS per-frame glide
    f._netX = snap.x;
    f._netY = snap.y;
    if (Math.abs(snap.x - f.x) > 120) f.x = snap.x;
    if (Math.abs(snap.y - f.y) > 95) f.y = snap.y;

    const stateChanged = f.state !== snap.state;
    f.vx = snap.vx;
    f.vy = snap.vy;
    f.facing = snap.facing;
    f.health = snap.health;
    f.trailHealth = snap.trailHealth;
    f.beastGauge = snap.beastGauge;
    f.isBeast = snap.isBeast;
    f.roundsWon = snap.roundsWon;
    f.state = snap.state;
    if (stateChanged || Math.abs((f.stateFrame || 0) - (snap.stateFrame || 0)) > 4) {
      f.stateFrame = snap.stateFrame;
    }
    if (stateChanged || Math.abs((f.walkFrame || 0) - (snap.walkFrame || 0)) > 5) {
      f.walkFrame = snap.walkFrame;
    }
    f.hitstunFrames = snap.hitstunFrames ?? 0;
    f.knockdownFrames = snap.knockdownFrames ?? 0;
    f.comboCount = snap.comboCount;
    f.hitFlash = snap.hitFlash;
    f.blockRecoil = snap.blockRecoil;
  }

  function broadcastOnlineState() {
    if (onlineRole !== 'host' || !p1 || !p2) return;
    OnlineManager.sendBroadcast('state', {
      gameMode,
      roundNumber,
      roundTimer,
      lastWinner: !lastRoundWinner ? 'draw' : lastRoundWinner === p1 ? 'p1' : 'p2',
      stageIdx: currentStageIdx,
      weather: weatherSystem ? weatherSystem.preset : 'sunny',
      p1: packFighterState(p1),
      p2: packFighterState(p2),
      arenaYaw
    });
  }

  let lastGuestHudSig = '';
  function applyRemoteState(st) {
    if (!st || onlineRole !== 'guest') return;
    if (typeof st.arenaYaw === 'number') arenaYaw = st.arenaYaw;
    if (
      typeof st.stageIdx === 'number' &&
      (st.stageIdx !== currentStageIdx ||
        (weatherSystem && st.weather && weatherSystem.preset !== st.weather))
    ) {
      pickStage(st.stageIdx, st.weather || null);
    }
    const rNum = st.roundNumber ?? roundNumber;
    if (st.gameMode && st.gameMode !== gameMode) {
      const prevMode = gameMode;
      gameMode = st.gameMode;
      if (gameMode === 'ROUND_INTRO') {
        bannerTimer = 0;
        postMatchCallback = null;
        showOnlyScreen(null);
        hudEl.classList.remove('hidden');
        showBanner(rNum === 3 ? 'FINAL ROUND' : `ROUND ${rNum}`, 'GET READY!', 110);
        SoundFX.playRoundAnnounce(rNum);
      } else if (gameMode === 'FIGHT') {
        bannerTimer = 0;
        postMatchCallback = null;
        showOnlyScreen(null);
        hudEl.classList.remove('hidden');
        showBanner('FIGHT!', '', 150);
        SoundFX.playRoundStart();
      } else if (gameMode === 'ROUND_END') {
        SoundFX.playKO();
        shakeFrames = 18;
        shakeIntensity = 9;
        if ((st.roundTimer ?? roundTimer) <= 0) {
          const winnerName =
            st.lastWinner === 'p2'
              ? p2.data.name
              : st.lastWinner === 'p1'
                ? p1.data.name
                : '';
          showBanner('TIME OVER!', winnerName ? `${winnerName.toUpperCase()} WINS ROUND` : 'DRAW ROUND', 180);
        } else {
          const winnerName = st.lastWinner === 'p2' ? p2.data.name : p1.data.name;
          showBanner('K.O.!', `${winnerName.toUpperCase()} TAKES THE ROUND`, 300);
        }
      } else if (gameMode === 'POST_MATCH_BANNER' && prevMode === 'ROUND_END') {
        if (st.lastWinner === 'draw') {
          showBanner('DRAW ROUND!', `ROUND ${rNum} TIED`, 180);
        } else {
          const guestWon = st.lastWinner === 'p2';
          showBanner(guestWon ? 'YOU WIN!' : 'YOU LOSE!', `ROUND ${rNum} COMPLETE`, 180);
          if (guestWon) SoundFX.playWin();
          else SoundFX.playLose();
        }
      }
    }
    roundNumber = rNum;
    roundTimer = st.roundTimer ?? roundTimer;
    applyFighterSnapshot(p1, st.p1, false);
    applyFighterSnapshot(p2, st.p2, true);
    const sig = `${roundNumber}|${roundTimer}|${p1?.health}|${p2?.health}|${p1?.beastGauge}|${p2?.beastGauge}|${p1?.isBeast}|${p2?.isBeast}|${p1?.roundsWon}|${p2?.roundsWon}`;
    if (sig !== lastGuestHudSig || lastHudTimer !== roundTimer) {
      lastGuestHudSig = sig;
      updateHUD();
    }
  }

  // ---- Tekken-style world camera ----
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
    const lo = STAGE.leftBound - VIEW.wallMargin + half;
    const hi = STAGE.rightBound + VIEW.wallMargin - half;
    if (lo > hi) return (STAGE.leftBound + STAGE.rightBound) / 2;
    return Math.max(lo, Math.min(hi, x));
  }

  function updateViewCamera() {
    let tx = STAGE.width / 2;
    let tz = 1;
    if (isFightView()) {
      // Zoom out as the fighters separate, back in when they close the distance
      const sep = Math.abs(p1.x - p2.x);
      tz = Math.max(VIEW.minZoom, Math.min(VIEW.maxZoom, STAGE.width / (sep + 520)));
      tx = (p1.x + p2.x) / 2;
    }
    const k = isFightView() ? 0.085 : 0.3;
    VIEW.zoom += (tz - VIEW.zoom) * k * 0.75;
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
    // Fighter bounds in world px -> device px
    const x0 = f.x - 240, x1 = f.x + 240, y0 = f.y - 360, y1 = f.y + 40;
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

  function syncStage3D() {
    const S3 = stage3d();
    if (!S3 || gameMode === 'FIGHT3D') return;
    let m = 'menu';
    if (gameMode === 'VS' || gameMode === 'BOSS_INTRO') m = 'intro';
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
    }
    lastShakeSeen = shakeFrames;
    if ((p1 && p1.comboCount >= 2) || (p2 && p2.comboCount >= 2)) S3.cheer(0.5);
    if (m === 'ko') S3.cheer(0.9);
  }

  // Main Loop: fixed-step simulation (PC 60 Hz, Mobile snappy 80 Hz) + cached stage + zero HUD thrashing
  const MOBILE_STEP_MS = 1000 / 80;
  const PC_STEP_MS = 1000 / 60;
  let mobileLastTime = performance.now();
  let mobileAccumulator = 0;

  function stepSimulation() {
    if (isPaused) {
      keysJustPressed.clear();
      return;
    }
    globalTime++;

    if (gameMode === 'VS') {
      if (onlineRole !== 'guest') {
        vsTimer--;
        if (vsTimer <= 0) {
          if (!onlineRole && arcadeStage === 5) showBossChallenge();
          else {
            startRound();
            if (onlineRole === 'host') broadcastOnlineState();
          }
        }
      }
    }

    if (bannerTimer > 0) {
      bannerTimer--;
      if (bannerTimer <= 0) {
        fightBanner.classList.add('hidden');
        if (gameMode === 'ROUND_END' && onlineRole !== 'guest') {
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

    if (gameMode === 'ROUND_INTRO' && onlineRole !== 'guest') {
      introTimer--;
      if (introTimer <= 0) {
        introPhase = 0;
        gameMode = 'FIGHT';
        showBanner('FIGHT!', '', 150); // 2.5 seconds hold for FIGHT!
        SoundFX.playRoundStart();
        if (onlineRole === 'host') broadcastOnlineState();
      }
    }

    // Online Guest: event-driven input sync + client-side local prediction for 0ms response
    if (onlineRole === 'guest' && (gameMode === 'FIGHT' || gameMode === 'ROUND_INTRO')) {
      onlineSyncTick++;
      const curLeft = keysHeld.has('ArrowLeft');
      const curRight = keysHeld.has('ArrowRight');
      const curUp = keysHeld.has('ArrowUp');
      const curDown = keysHeld.has('ArrowDown');
      const curJump = false;
      const hasTrigger =
        keysJustPressed.has('KeyA') || keysJustPressed.has('KeyS') || keysJustPressed.has('KeyX');
      const dirChanged =
        curLeft !== lastSentGuestInput.left ||
        curRight !== lastSentGuestInput.right ||
        curUp !== lastSentGuestInput.up ||
        curDown !== lastSentGuestInput.down ||
        curJump !== !!lastSentGuestInput.jump;

      if (hasTrigger || dirChanged || onlineSyncTick % 12 === 0) {
        lastSentGuestInput.left = curLeft;
        lastSentGuestInput.right = curRight;
        lastSentGuestInput.up = curUp;
        lastSentGuestInput.down = curDown;
        lastSentGuestInput.jump = curJump;
        OnlineManager.sendBroadcast('input', {
          jump: curJump,
          left: curLeft,
          right: curRight,
          up: curUp,
          down: curDown,
          punch: keysJustPressed.has('KeyA'),
          kick: keysJustPressed.has('KeyS'),
          transform: keysJustPressed.has('KeyX')
        });
      }

      if (gameMode === 'FIGHT' && p2 && p1) {
        updateFighterInput(p2, p1);
      }
      if (p1 && p2) {
        // Smoothly advance remote Host (p1) animation frames & glide toward latest net target
        if (p1.state === 'walk') p1.walkFrame = (p1.walkFrame || 0) + 1;
        else if (
          p1.state === 'punch' ||
          p1.state === 'kick' ||
          p1.state === 'low_punch' ||
          p1.state === 'low_kick' ||
          p1.state === 'transform'
        ) {
          p1.stateFrame = (p1.stateFrame || 0) + 1;
        }
        applyPhysics(p1);
        if (typeof p1._netX === 'number') p1.x += (p1._netX - p1.x) * 0.28;
        if (typeof p1._netY === 'number') p1.y += (p1._netY - p1.y) * 0.28;
        applyPhysics(p2);
        resolvePushbox();
      }
    }

    if (
      (gameMode === 'ROUND_INTRO' || gameMode === 'FIGHT' || gameMode === 'ROUND_END') &&
      onlineRole !== 'guest'
    ) {
      if (hitstopFrames > 0) {
        hitstopFrames--;
      } else {
        if (gameMode === 'FIGHT') {
          timerTicks++;
          const ticksPerSec = isMobileDevice() ? 80 : 60;
          if (timerTicks >= ticksPerSec) {
            timerTicks = 0;
            roundTimer = Math.max(0, roundTimer - 1);
            if (roundTimer === 0) handleTimeOver();
            else if (onlineRole === 'host') broadcastOnlineState();
          }
          updateFighterInput(p1, p2);
          updateFighterInput(p2, p1);
        }
        applyPhysics(p1);
        applyPhysics(p2);
        resolvePushbox();
      }

      // Online Host: broadcast authoritative state to Guest (~20 Hz to avoid Realtime throttling)
      if (onlineRole === 'host') {
        onlineSyncTick++;
        if (onlineSyncTick % 3 === 0) {
          broadcastOnlineState();
        }
      }
    }

    keysJustPressed.clear();
  }

  function loop(now) {
    // Fixed 60 Hz simulation on every device: low frame rates no longer cause slow motion and
    // high-refresh monitors (120/144 Hz) no longer speed the fight up
    {
      const ts = now || performance.now();
      const dt = Math.min(80, Math.max(0, ts - mobileLastTime));
      mobileLastTime = ts;
      mobileAccumulator += dt;
      let steps = 0;
      const stepMs = isMobileDevice() ? MOBILE_STEP_MS : PC_STEP_MS;
      while (mobileAccumulator >= stepMs - 0.5 && steps < 3) {
        stepSimulation();
        mobileAccumulator -= stepMs;
        if (mobileAccumulator < 0) mobileAccumulator = 0;
        steps++;
      }
    }

    if (
      (gameMode === 'ROUND_INTRO' || gameMode === 'FIGHT' || gameMode === 'ROUND_END') &&
      onlineRole !== 'guest'
    ) {
      updateHUD();
    }

    if (weatherSystem) {
      weatherSystem.skyless = !!stage3d();
      weatherSystem.update();
    }
    updateViewCamera();
    syncStage3D();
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
      drawLitFighter(ctx, p1, globalTime);
      drawLitFighter(ctx, p2, globalTime);
      drawDebugBoxes();
      renderEffects();
      ctx.restore();
      if (weatherSystem) weatherSystem.drawForegroundWeather(ctx);
    } else if (gameMode === 'VICTORY_CUTSCENE' && p1) {
      drawTrophyCutscene(ctx, p1, globalTime);
      renderEffects();
    }
    ctx.restore();

    requestAnimationFrame(loop);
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
