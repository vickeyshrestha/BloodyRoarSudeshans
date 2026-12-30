// Fighter Roster, Stats, and Gritty Graphic-Novel Anatomical Vector Renderer

const FIGHTERS = [
  {
    id: 'munna',
    name: 'Munna Thapa',
    humanSheet: true,
    // Bengal Tiger: 14-pose sheet; chain claw slash -> cross slash -> Rising Scrape Up launcher
    beastSheet: true,
    beastFinisher: 'rise',
    beastExtra: ['_jump_punch', '_jump_kick', '_strike1', '_strike2', '_special'],
    // Super (human form, gauge FULL, 3D button / Y / D): Tiger Ascent, 3 rising uppercuts, 7 hits
    superMove: 'tsuper',
    humanExtra: ['_su1', '_su2', '_su3', '_su4', '_su5', '_su6', '_su7', '_su8', '_su9', '_su10', '_su11', '_su12', '_su13'],
    beastScale: 1.12,
    guardWalk: { human: true, beast: true },   // walk keeps the guard up: only the legs stride (no arm-swinging pose swap)
    tail: true,
    beastName: 'Bengal Tiger',
    portraitSrc: 'assets/Munna.jpg',
    desc: 'Agile mountain striker with razor Bengal Tiger claws & devastating kick knockback.',
    stats: { speed: 7, power: 7, range: 6, health: 105, jumpForce: -14.8, scale: 1.0 },
    palette: {
      skin: '#b88563',
      skinShadow: '#7d5238',
      hair: '#141318',
      top: '#6e2329',
      topShadow: '#3f1116',
      pants: '#1f242e',
      accent: '#d97a26',
      beastMain: '#c86a22',
      beastDark: '#2b1c12',
      beastLight: '#e89848',
      beastHorn: '#f0e2ce',
      eye: '#ffaa22'
    }
  },
  {
    id: 'nirbhaya',
    name: 'Nirbhaya Risal',
    humanSheet: true,
    sheetCoat: 0.3, // loose beach shirt: light fabric sway
    beastName: 'Ant',
    guardWalk: { human: 'fwd', beast: true },   // walk keeps the guard up (human walk-back already does)
    // Ant: 14-pose chitin beast sheet + 8 dash-rush poses. Beast chain (confirmed contact): any 3rd
    // strike fires the Mandible Rush - a rocket dash into 5 rapid strikes (0.15 s freeze each, hit or
    // guard); the 5th sends them flying far, then a lunge, a skidding brake and recovery
    beastSheet: true,
    beastFinisher: 'zane',
    beastExtra: ['_jump_punch', '_jump_kick', '_hit', '_zane1', '_zane2', '_zane3', '_zane4', '_zane5', '_zane6', '_zane7', '_zane8'],
    portraitSrc: 'assets/Nirbhaya.jpg',
    desc: 'Armored chitinous brawler: his Ant chains end in the Mandible Rush, a 5-hit rocket-dash barrage.',
    stats: { speed: 9, power: 6, range: 5, health: 98, jumpForce: -13.6, scale: 0.97 },
    palette: {
      skin: '#b07b5a',
      skinShadow: '#754c33',
      hair: '#11141c',
      top: '#243a5e',
      topShadow: '#142238',
      pants: '#171b24',
      accent: '#4a9e82',
      beastMain: '#59161e',
      beastDark: '#29090e',
      beastLight: '#8f2935',
      beastHorn: '#140c10',
      eye: '#45d68a'
    }
  },
  {
    id: 'dinesh',
    name: 'Dinesh Sapkota',
    guardWalk: { human: true, beast: true },   // walk keeps the guard up: only the legs stride
    beastName: 'Mole',
    // 14-pose photo sheet for the human form (baseline roster height). Human chain (confirmed contact;
    // crouching strikes never count): a 3rd strike that is a PUNCH fires the Ground Surge - he springs
    // well back, slams a fist into the floor and sends a ground-skimming energy wave at the opponent
    // (jump it, or block it LOW: crouch + back = chip damage). A 3rd kick stays a normal kick.
    humanSheet: true,
    // Ground Surge is a projectile special: every standing PUNCH thrown counts (hit or whiff), so he can
    // fire the wave from across the stage with 3 punches; a kick breaks the string (global projectile rule)
    humanChain: { window: 60, punch: 'gsurge' },
    humanExtra: ['_gs1', '_gs2', '_gs3', '_gs4', '_gs5', '_gs6', '_gs7', '_gs8',
                 '_gsw1', '_gsw2', '_gsw3', '_gsw4', '_gsb1', '_gsb2', '_gsb3', '_gsb4'],
    // Mole: photoreal 14-pose beast sheet + 8 special poses. Beast branching chain (confirmed contact;
    // crouching strikes never count): a 3rd strike that is a PUNCH fires the 8-hit Hundred Palm Barrage,
    // a KICK fires the 5-hit Burrow Drill (a spinning claw rush). Every hit or guarded hit freezes both
    // fighters 0.15 s; the last one knocks the opponent far back
    beastSheet: true,
    beastChain: { window: 60, punch: 'slap', kick: 'mdrill' },
    beastFinisher: 'slap',
    slap4: true,   // 4-pose palm barrage (prep / slaps 1-2 / 3-5 / 6-8)
    beastExtra: ['_jump_punch', '_jump_kick', '_hit', '_slap1', '_slap2', '_slap3', '_slap4', '_mdrill1', '_mdrill2', '_mdrill3', '_mdrill4'],
    portraitSrc: 'assets/Dinesh.jpg',
    desc: 'Burly brawler who awakens as a clawed Mole: a 3rd-punch chain unleashes the Hundred Palm Barrage, a 3rd kick the spinning Burrow Drill.',
    stats: { speed: 6, power: 8, range: 7, health: 115, jumpForce: -13.0, scale: 1.0 },
    palette: {
      skin: '#ab7452',
      skinShadow: '#70462e',
      hair: '#141217',
      top: '#8c4923',
      topShadow: '#522710',
      pants: '#3b1523',
      accent: '#c99e38',
      beastMain: '#6e7278',
      beastDark: '#42454a',
      beastLight: '#979ca3',
      beastHorn: '#dbd0b4',
      eye: '#e8b946'
    }
  },
  {
    id: 'sumit',
    name: 'Sumit J Thapa',
    guardWalk: { human: true, beast: true },   // walk keeps the guard up: only the legs stride
    legsCx: { beast: 0.6 },   // beast guard walk: split right of the tail tip (it curls between the legs)
    beastName: 'Mouse',
    // human 3-hit branching chain (confirmed contact): a PUNCH 3rd fires Blazing Fist, a KICK 3rd fires
    // Twister Rise
    humanChain: { window: 60, punch: 'fist', kick: 'twister' },
    humanExtra: ['_fist_hop1', '_fist_hop2', '_fist_windup', '_fist_hit1', '_fist_hit2', '_fist_hit3', '_fist_hit4', '_fist_guard',
                 '_twist_crouch', '_twist_launch', '_twist_spin1', '_twist_spin2', '_twist_spin3', '_twist_descend', '_twist_land', '_twist_guard'],
    // 14-pose photo sheets for both forms. Mouse form: Kung Fu chain strike_1 -> strike_2 ->
    // spinning crescent-kick finisher (3rd chained attack). Same height + collision box in both forms.
    humanSheet: true,
    beastSheet: true,
    beastFinisher: 'kick',
    // Mouse 3-hit branching chain (confirmed contact): a PUNCH 3rd fires the Crescent Kick (unchanged),
    // a KICK 3rd fires the Somersault Axe
    beastChain: { window: 60, punch: 'kick', kick: 'saxe' },
    beastExtra: ['_jump_punch', '_jump_kick', '_strike1', '_strike2', '_special',
                 '_saxe_hop', '_saxe_tuck', '_saxe_roll', '_saxe_apex', '_saxe_sweep', '_saxe_slam', '_saxe_righting', '_saxe_guard'],
    beastScale: 1.0,
    fixedBox: true,
    tail: true,
    portraitSrc: 'assets/Sumit.jpg',
    desc: 'Lean, feral rodent-humanoid with razor claws & blistering evasion.',
    stats: { speed: 10, power: 5, range: 4, health: 90, jumpForce: -14.2, scale: 1.0 },
    palette: {
      skin: '#bd8d6c',
      skinShadow: '#825a40',
      hair: '#241c18',
      top: '#264b66',
      topShadow: '#142a3b',
      pants: '#1a1f29',
      accent: '#99556e',
      beastMain: '#4d5461',
      beastDark: '#2b3038',
      beastLight: '#768091',
      beastHorn: '#855863',
      eye: '#d63e5c'
    }
  },
  {
    id: 'vickey',
    name: 'Vickey Shrestha',
    // 14-pose human sheet + 8 special poses. Human 3-hit branching chain (60-frame window): the 3rd
    // input decides - a KICK fires the Hurricane Kick (3 climbing juggle spins + a spin-kick finisher),
    // a PUNCH fires the Rising Dragon uppercut (invincible startup, launches high).
    humanSheet: true,
    humanChain: { window: 60, kick: 'tatsu', punch: 'shoryu' },
    humanExtra: ['_tatsu_s1', '_tatsu_s2', '_tatsu_s3', '_tatsu_s4', '_tatsu_f4', '_shoryu1', '_shoryu2', '_shoryu3', '_shoryu4'],
    guardWalk: { human: true },   // walk keeps the guard up: only the legs stride
    // Black Panther guard walk: 7 frames (_walk01.._walk07, beast form) = two steps; steps = how far the
    // planted foot moves from each frame to the next (sets each frame's hold), dist = world px per cycle
    beastWalkCycle: { frames: 7, dist: 260, steps: [86, 50, 85, 34, 86, 47, 94] },
    // Black Panther: 14-pose sheet + 8 special poses. Beast branching chain: 3rd input a PUNCH ->
    // Tornado Claw (spinning rising multi-slash launcher), a KICK -> Soaring Kick (diagonal
    // straight-legged flying kick)
    beastSheet: true,
    beastChain: { window: 60, punch: 'tornado', kick: 'hishou' },
    beastExtra: ['_jump_punch', '_jump_kick', '_hit', '_tornado1', '_tornado2', '_tornado3', '_tornado4', '_hishou1', '_hishou2', '_hishou3', '_hishou4'],
    tail: true,
    beastName: 'Black Panther',
    portraitSrc: 'assets/Vickey.jpg?v=2',
    desc: 'Street brawler turned Black Panther: 3-hit chains end in a Hurricane Kick or Rising Dragon (human), a Tornado Claw or Soaring Kick (Panther).',
    stats: { speed: 8, power: 7, range: 8, health: 102, jumpForce: -14.0, scale: 1.0 },
    palette: {
      skin: '#b58460',
      skinShadow: '#785136',
      hair: '#16131a',
      top: '#3f264f',
      topShadow: '#23132e',
      pants: '#16171f',
      accent: '#b87630',
      beastMain: '#6e492a',
      beastDark: '#3b2412',
      beastLight: '#9c6c42',
      beastHorn: '#dfd5c3',
      eye: '#8cd943'
    }
  },
  {
    id: 'adheesh',
    name: 'Adheesh Bhandari',
    guardWalk: { human: true, beast: true },   // walk keeps the guard up: only the legs stride
    beastName: 'Elephant',
    portraitSrc: 'assets/Adheesh.jpg',
    // 14-pose sheets for both forms. Elephant chain: beast punch/kick x2 -> Trunk Throw finisher
    // (3rd strike), which replays his transformation trumpet.
    // Human chain: 3 standing PUNCHES thrown (hit or whiff - a projectile special, so no contact is
    // needed; a kick breaks the string) fire the Sovereign Blaze - he steps well back, gathers a fire
    // orb between his palms and thrusts a giant fireball across the arena.
    humanSheet: true,
    humanChain: { window: 60, punch: 'sblaze' },
    humanExtra: ['_sb1', '_sb2', '_sb3', '_sb4', '_sb5', '_sb6', '_sb7', '_sb8',
                 '_sbw1', '_sbw2', '_sbw3', '_sbw4', '_sbb1', '_sbb2', '_sbb3', '_sbb4'],
    beastSheet: true,
    beastFinisher: 'trunk',
    beastExtra: ['_jump_punch', '_jump_kick', '_special'],
    desc: 'Towering juggernaut with thick wrinkled hide, ivory tusks & crushing power.',
    stats: { speed: 4, power: 10, range: 9, health: 132, jumpForce: -11.8, scale: 1.16 },
    palette: {
      skin: '#a16b49',
      skinShadow: '#694028',
      hair: '#121217',
      top: '#264530',
      topShadow: '#14261a',
      pants: '#211c19',
      accent: '#a67444',
      beastMain: '#4d545e',
      beastDark: '#2c3138',
      beastLight: '#727b87',
      beastHorn: '#dcd4be',
      eye: '#cf3838'
    }
  },
  {
    id: 'krishna',
    name: 'Krishna Hari Thapa',
    guardWalk: { human: true, beast: true },   // walk keeps the guard up: only the legs stride
    beastName: 'Cock Rooster',
    portraitSrc: 'assets/Krishna.jpg',
    // Human form: 14-pose photo sheet; suit jacket & tie sway lightly (sheetCoat = sway strength)
    humanSheet: true,
    sheetCoat: 0.45,
    // Rooster: 14-pose beast sheet + 8 Beak Rush poses. Beast chain (confirmed contact): any 3rd strike
    // fires the Beak Rush - a diagonal wing-spread launch, then 5 pecking strikes (0.2 s freeze each,
    // hit or guard) and a finisher that knocks the opponent far across the stage
    beastSheet: true,
    beastFinisher: 'beak',
    beastExtra: ['_jump_punch', '_jump_kick', '_hit', '_beak1', '_beak2', '_beak3', '_beak4', '_beak5', '_beak6', '_beak7', '_beak8'],
    tail: true,
    desc: 'Fierce rooster-beast martial artist: his Rooster chains end in a 5-hit diagonal wing-spread Beak Rush.',
    stats: { speed: 9, power: 7, range: 7, health: 100, jumpForce: -14.4, scale: 1.0 },
    palette: {
      skin: '#b58260',
      skinShadow: '#784e34',
      hair: '#131318',
      top: '#185c6b',
      topShadow: '#0d3640',
      pants: '#283825',
      accent: '#d9412b',
      beastMain: '#b84c1d',
      beastDark: '#6b240b',
      beastLight: '#e07a38',
      beastHorn: '#d6a347',
      eye: '#f2c12e'
    }
  },
  {
    id: 'sunil',
    name: 'Sunil Thapa',
    guardWalk: { human: true, beast: true },   // walk keeps the guard up: only the legs stride
    beastName: 'Billaa - The Weird Cat',
    // Billaa beast: 14-pose photoreal shadow-cat sheet + 8 rising-kick poses. Beast chain (confirmed
    // contact): any 3rd strike, punch or kick, fires the Skyclaw Ascent - a crouch, then 5 rising high
    // kicks climbing into the air and juggling the opponent up with him, each hit (or guarded hit)
    // freezing both fighters 0.18 s; the 5th launches them far, then he drops and recovers
    beastSheet: true,
    beastFinisher: 'ascent',
    beastExtra: ['_jump_punch', '_jump_kick', '_hit', '_sk1', '_sk2', '_sk3', '_sk4', '_sk5', '_sk6', '_sk7', '_sk8'],
    tail: true,
    portraitSrc: 'assets/Sunil.jpg',
    // Human form: 14-pose photo sheet; the long trench coat sways on walks and billows in the air
    humanSheet: true,
    sheetCoat: true,
    desc: 'Bowler-hatted trenchcoat phantom who morphs into Billaa, the eerie shadow cat.',
    stats: { speed: 9, power: 8, range: 7, health: 100, jumpForce: -14.2, scale: 1.0 },
    palette: {
      skin: '#b58465',
      skinShadow: '#785038',
      hair: '#14131a',
      top: '#38224a',
      topShadow: '#1e1029',
      pants: '#1a1b22',
      accent: '#9b5de5',
      beastMain: '#2b2d38',
      beastDark: '#14151c',
      beastLight: '#52576b',
      beastHorn: '#d9d9e3',
      eye: '#e0e6ff'
    }
  },
  {
    id: 'beemal',
    name: 'Beemal K.C.',
    guardWalk: { human: true, beast: true },   // walk keeps the guard up: only the legs stride
    beastName: 'Saadhu The Monk',
    // Saffron monk beast: 14-pose beast sheet + 8 Kung Fu combo poses. Beast chain (confirmed contact):
    // any 3rd strike, punch or kick, fires the 5-hit Kung Fu Combo - palm thrust, spinning backfist,
    // low sweep, rising palm, power strike - each hit (or guarded hit) freezing both fighters 0.16 s;
    // the 5th sends the opponent far across the stage
    // Human: photo-real 14-pose sheet (biker jacket, sun-emblem gloves) + 8 Blazing Ascent poses.
    // Human chain (confirmed contact, standing / jump strikes; crouching strikes never count): a 3rd
    // strike that is a PUNCH fires Blazing Ascent - a 5-hit spiralling flame uppercut, every hit (or
    // guarded hit) freezing both fighters 0.2 s, the 5th blasting them far back and setting them
    // alight. A 3rd strike that is a kick is just a kick.
    humanSheet: true,
    humanChain: { window: 60, punch: 'blaze', kick: null },
    humanExtra: ['_blaze1', '_blaze2', '_blaze3', '_blaze4', '_blaze5', '_blaze6', '_blaze7', '_blaze8'],
    beastSheet: true,
    beastFinisher: 'kungfu',
    beastExtra: ['_jump_punch', '_jump_kick', '_hit', '_kf1', '_kf2', '_kf3', '_kf4', '_kf5', '_kft1', '_kft2', '_kfrec'],
    portraitSrc: 'assets/Beemal.jpg',
    desc: 'Leather-jacketed street fighter: a 3rd-punch chain ignites Blazing Ascent, a 5-hit flaming uppercut. Awakens into Saadhu The Monk.',
    stats: { speed: 8, power: 8, range: 7, health: 105, jumpForce: -14.0, scale: 1.0 },
    palette: {
      skin: '#b07b58',
      skinShadow: '#734a30',
      hair: '#141318',
      top: '#6b1826',
      topShadow: '#3d0b14',
      pants: '#1a263b',
      accent: '#e07a22',
      beastMain: '#d16a19',
      beastDark: '#823b08',
      beastLight: '#f09543',
      beastHorn: '#734019',
      eye: '#ffd166'
    }
  },
  {
    id: 'suwas',
    name: 'Suwas Thapa',
    // 14-pose Muay Thai human sheet + 8 Tiger Kick poses. Human 3-hit chain (60-frame window, confirmed
    // contact only): the 3rd strike, punch or kick, fires the Tiger Kick - 3 hopping flying knees, each
    // freezing both fighters 0.2 s and driving the opponent back a couple of feet
    humanSheet: true,
    humanChain: { window: 60, kick: 'tiger', punch: 'tiger' },
    humanExtra: ['_tiger1', '_tiger2', '_tiger3', '_tiger4', '_tiger5', '_tiger6', '_tiger7', '_tiger8'],
    guardWalk: { human: true },   // walk keeps the guard up: only the legs stride
    // Monkey: 14-pose Muay Thai beast sheet + 8 special poses. Beast branching chain (60-frame window,
    // confirmed contact): 3rd input a KICK -> Tiger Kick (3 flying knees), a PUNCH -> Screw Upper
    // (5-hit spinning uppercut that raises a sky-high tornado). Every hit freezes both fighters 0.2 s
    beastSheet: true,
    beastChain: { window: 60, punch: 'screw', kick: 'btiger' },
    beastExtra: ['_jump_punch', '_jump_kick', '_hit', '_screw1', '_screw2', '_screw3', '_screw4', '_btiger1', '_btiger2', '_btiger3', '_btiger4'],
    tail: true,
    beastName: 'Monkey',
    portraitSrc: 'assets/Suwas.jpg',
    desc: 'Relentless Muay Thai brawler: 3-hit chains end in a Tiger Kick flying-knee rush; his Monkey adds the 5-hit Screw Upper tornado.',
    stats: { speed: 9, power: 7, range: 7, health: 102, jumpForce: -14.5, scale: 1.0 },
    palette: {
      skin: '#b8825e',
      skinShadow: '#784e34',
      hair: '#141318',
      top: '#243554',
      topShadow: '#152036',
      pants: '#171920',
      accent: '#d44234',
      beastMain: '#9c7838',
      beastDark: '#573f19',
      beastLight: '#c7a158',
      beastHorn: '#d44234',
      eye: '#ffd166'
    }
  },
  {
    id: 'sunmaya',
    name: 'Sunmaya Tamang',
    // 14-pose photo sheets for BOTH forms; Bee form chains every 3rd strike into the Drill Talon
    humanSheet: true,
    beastSheet: true,
    drillTalon: true,
    beastExtra: ['_hit', '_drill_up', '_drill_dive'],
    guardWalk: { human: true },   // walk keeps the guard up: only the legs stride
    beastName: 'Bee',
    portraitSrc: 'assets/Sunmaya.jpg',
    desc: 'Acrobatic kick-boxer whose Bee form chains strikes into a spinning Drill Talon dive.',
    stats: { speed: 9, power: 6, range: 7, health: 98, jumpForce: -14.8, scale: 0.96 },
    palette: {
      skin: '#c08a66',
      skinShadow: '#7f5639',
      hair: '#120f12',
      top: '#a3162a',
      topShadow: '#5c0b17',
      pants: '#151417',
      accent: '#ffc21a',
      beastMain: '#b8861c',
      beastDark: '#1c1710',
      beastLight: '#e2b33a',
      beastHorn: '#2a2116',
      eye: '#ffd23f'
    }
  },
  {
    id: 'ibu',
    name: 'Ibu Raj Thapa',
    // Canadian hockey enforcer; Hippopotamus form bursts out of the uniform. Beast chain:
    // wrestle_strike_1 -> wrestle_strike_2 -> Full-Body Slam (3rd chained attack)
    humanSheet: true,
    beastSheet: true,
    beastFinisher: 'slam',
    beastExtra: ['_strike1', '_strike2', '_special'],
    beastScale: 1.14,
    beastName: 'Hippopotamus',
    guardWalk: { human: true, beast: true },   // walk keeps the guard up: only the legs stride
    desc: 'Hockey enforcer whose Hippo form crushes foes with a ground-shaking body slam.',
    stats: { speed: 6, power: 9, range: 7, health: 118, jumpForce: -13.2, scale: 1.0 },
    palette: {
      skin: '#b98262',
      skinShadow: '#7a5038',
      hair: '#141110',
      top: '#c8102e',
      topShadow: '#7a0a1c',
      pants: '#b30f28',
      accent: '#ff9a3c',
      beastMain: '#8c7378',
      beastDark: '#4e3d41',
      beastLight: '#b79ba0',
      beastHorn: '#e8e2d0',
      eye: '#ffcf6b'
    }
  },
  {
    id: 'sarin',
    name: 'Sarin Rajkarnikar',
    guardWalk: { human: true, beast: true },   // walk keeps the guard up: only the legs stride
    beastName: 'Gunslinger Rooster',
    // Human: photo-real 14-pose sheet + 8 Whirlwind Rush poses. Human chain (confirmed contact,
    // standing / jump strikes; crouching strikes never count): ANY 3rd strike, punch or kick, fires
    // the Whirlwind Rush - 6 spinning rush kicks, every kick (or guarded kick) freezing both fighters
    // 0.2 s, the 6th knocking them far back; then he drops and recovers.
    // Beast: half-rooster gunslinger, 14-pose sheet + 8 High Roller poses. Beast chain: any 3rd strike
    // fires High Roller - step back and draw twin pistols, a 7-shot volley then an aimed heavy shot
    // (0.2 s freeze per shot that connects or is guarded), knocking them far back; then re-holster.
    humanSheet: true,
    humanChain: { window: 60, punch: 'whirl', kick: 'whirl' },
    humanExtra: ['_whirl1', '_whirl2', '_whirl3', '_whirl4', '_whirl5', '_whirl6', '_whirl7', '_whirl8'],
    beastSheet: true,
    beastFinisher: 'volley',
    beastExtra: ['_jump_punch', '_jump_kick', '_hit', '_gun1', '_gun2', '_gun3', '_gun4', '_gun5', '_gun6', '_gun7', '_gun8'],
    portraitSrc: 'assets/Sarin.jpg',
    desc: 'Street kickboxer: any 3rd chained strike unleashes the 6-kick Whirlwind Rush. Awakens as a twin-pistol Gunslinger Rooster.',
    stats: { speed: 8, power: 7, range: 7, health: 102, jumpForce: -14.2, scale: 1.0 },
    palette: {
      skin: '#b07b58',
      skinShadow: '#734a30',
      hair: '#141318',
      top: '#16161a',
      topShadow: '#050507',
      pants: '#2f4f7a',
      accent: '#e6b422',
      beastMain: '#d9a441',
      beastDark: '#8a5a1c',
      beastLight: '#f0cc7a',
      beastHorn: '#c8202a',
      eye: '#ffcf6b'
    }
  },
  {
    id: 'anita',
    name: 'Anita Galami',
    guardWalk: { human: true, beast: true },   // walk keeps the guard up: only the legs stride
    beastName: 'Kangaroo',
    // Human: photo-real 14-pose sheet (military tactical kit) + 8 Boot Snare poses. Human chain
    // (confirmed contact; crouching strikes never count): a 3rd strike that is a KICK fires the Boot
    // Snare - 4 chained kicks, each (hit or guarded) freezing both fighters 0.2 s, the 4th a flying
    // kick that launches them back. A 3rd punch stays a normal punch.
    // Beast: Kangaroo, 14-pose sheet + 8 special poses. Branching chain: 3rd strike a PUNCH ->
    // Skyward Bloom (rising knee launch, backflip, overhead kick flurry - both fly high, 5 hits);
    // a KICK -> Outback Cyclone (3-hit acrobatic flying kick, the 3rd blasting them far across the
    // stage). 0.2 s freeze on every hit / guard.
    humanSheet: true,
    humanChain: { window: 60, kick: 'snare' },
    humanExtra: ['_snare1', '_snare2', '_snare3', '_snare4', '_snare5', '_snare6', '_snare7', '_snare8'],
    beastSheet: true,
    beastChain: { window: 60, punch: 'bloom', kick: 'cyclone' },
    beastFinisher: 'bloom',
    beastExtra: ['_jump_punch', '_jump_kick', '_hit', '_bloom1', '_bloom2', '_bloom3', '_bloom4', '_cyc1', '_cyc2', '_cyc3', '_cyc4'],
    tail: true,
    portraitSrc: 'assets/Anita.jpg',
    desc: 'Tactical kickboxer: a 3rd chained kick springs the 4-kick Boot Snare. Awakens as a Kangaroo with the Skyward Bloom and the Outback Cyclone.',
    stats: { speed: 8, power: 7, range: 7, health: 102, jumpForce: -14.6, scale: 0.98 },
    palette: {
      skin: '#c89a74',
      skinShadow: '#8a6244',
      hair: '#111014',
      top: '#3d4430',
      topShadow: '#22261b',
      pants: '#1c1c20',
      accent: '#c9b27a',
      beastMain: '#b97a45',
      beastDark: '#6f4626',
      beastLight: '#e3b386',
      beastHorn: '#2a2320',
      eye: '#f0b24a'
    }
  },
  {
    id: 'ayasha',
    name: 'Ayasha Shakya',
    // Taekwondo. Human: photo-real 14-pose sheet + 8 Moonrise Flip + 8 (+5 clean) Falcon Dive poses.
    // Branching human chain (confirmed contact; crouching strikes never count): 3rd strike a PUNCH ->
    // Moonrise Flip (rising somersault anti-air, 4 kicks on the way up, 0.2 s freeze each); a KICK ->
    // Falcon Dive (leap, diagonal dive onto the chest, 9 stomping kicks down to the floor, 0.1 s freeze
    // each). One damage budget split over each finisher's hits.
    // Beast: Falcon - upright body, falcon wings beating constantly (flap-cycle frames), hovering
    // off the floor like Sunmaya's Bee (drawn only: hitboxes stay on the ground)
    humanSheet: true,
    guardWalk: { human: true },   // walk keeps the guard up: only the legs stride
    humanChain: { window: 60, punch: 'moonflip', kick: 'fdive' },
    humanExtra: ['_kick2', '_fall', '_win',
                 '_mf1', '_mf2', '_mf3', '_mf4', '_mf5', '_mf6', '_mf7', '_mf8',
                 '_fd_leap', '_fd_dive', '_fd_s2', '_fd_s3', '_fd_s4', '_fd_s5', '_fd_low', '_fd_guard',
                 '_fd_c1', '_fd_c2', '_fd_c3', '_fd_c4', '_fd_c5',
                 '_fdb1', '_fdb2', '_fdb3', '_fdb4', '_fdb5', '_fdb6', '_fdb7', '_fdb8'],
    beastSheet: true,
    hoverBeast: true,              // flies upright like the Bee (still body, wing layers beating: wingRig); falls
                                   // through _kof1-3, hits the floor (_koi), bounces (_kob), settles (_kos), dead (_kod1/2)
    wingRig: { pL: [0.495, 0.145], pR: [0.695, 0.136] },   // wing-root pivots (fractions of the rig frame)
    beastExtra: ['_hit', '_jump_punch', '_jump_kick', '_kick2', '_fall', '_rig_body', '_rig_wingL', '_rig_wingR',
                 '_kof1', '_kof2', '_kof3', '_koi', '_kob', '_kos', '_kod1', '_kod2',
                 '_max1', '_max2', '_max3', '_max4', '_max5', '_max6', '_max7', '_max8'],
    // beast chain: two confirmed hits, then a PUNCH = Maximum Falcon; a kick stays a normal heavy kick
    beastChain: { window: 60, punch: 'maxfalcon', kick: null },
    beastScale: 1.10,             // body (head to talons, wings excluded) as tall as Vickey's beast; the wingspan never changes her size...
    fixedBox: true,                // ...or her collision box
    beastName: 'Falcon',
    portraitSrc: 'assets/Ayasha.jpg',
    desc: 'Taekwondo black belt: a 3rd chained punch fires the Moonrise Flip, a 3rd kick the 9-kick Falcon Dive. Awakens as a winged Falcon.',
    stats: { speed: 9, power: 7, range: 8, health: 98, jumpForce: -14.8, scale: 0.97 },
    palette: {
      skin: '#c9946e',
      skinShadow: '#8a5f42',
      hair: '#141015',
      top: '#f2f2ee',
      topShadow: '#b9bab6',
      pants: '#f2f2ee',
      accent: '#1a1a1e',
      beastMain: '#8a6a48',
      beastDark: '#3e2c1c',
      beastLight: '#c9a77e',
      beastHorn: '#f2f2ee',
      eye: '#ffd23f'
    }
  },
  {
    id: 'laxman',   // (his id and file names stay from his first name: saves and records use them)
    name: 'Kedraj - The Principal',
    // SECRET FINAL BOSS, locked until beaten on BRUTAL (see isFighterLocked): an Arcade run cleared on
    // HARD or BRUTAL ends with a secret 11th fight against him. The one fighter with NO beast form: the
    // principal is a vampire, drawn from his own rigged 3D model (the Aldermoor Hollow
    // stalker), every pose rendered to a sprite. He never transforms; instead:
    //  - human chain, 3rd PUNCH: Blood Bolt (a crimson projectile: 3 punches thrown, no contact needed)
    //  - human chain, 3rd KICK: Night Dive (cape-first flying lunge across the stage)
    //  - X with a quarter of the gauge: Mist Step (dissolves and re-forms behind the opponent)
    //  - X with half the gauge, up close: Crimson Bite (unblockable grab, drains health back)
    // Without beast power his strikes hit at a constant formMult (between human and beast damage).
    secret: true,
    noBeast: true,
    formMult: 0.62,
    gaugeName: 'Blood Arts',
    humanSheet: true,
    walkCycle: { frames: 8, dist: 230 },
    humanChain: { window: 60, punch: 'bbolt', kick: 'ndive' },
    humanExtra: ['_fall', '_win', '_bb1', '_bb2', '_bb3', '_bb4', '_nd1', '_nd2', '_nd3', '_nd4', '_ms1', '_ms2', '_bt1', '_bt2', '_bt3'],
    beastName: 'Vampire',
    portraitSrc: 'assets/Laxman.jpg',
    desc: 'The principal, a vampire with no beast form: Blood Bolt, Night Dive, Mist Step and the Crimson Bite.',
    stats: { speed: 8, power: 7, range: 8, health: 100, jumpForce: -14.2, scale: 1.0 },
    palette: {
      skin: '#d9c7cf',
      skinShadow: '#9c8790',
      hair: '#141016',
      top: '#1a1418',
      topShadow: '#0b080a',
      pants: '#141016',
      accent: '#c8102e',
      beastMain: '#1a1418',
      beastDark: '#0b080a',
      beastLight: '#3a2a30',
      beastHorn: '#d9c7cf',
      eye: '#ff2e4c'
    }
  }
];

// the line naming a fighter's beast ('Beast: Black Panther'); a fighter without one shows his gauge's name
function beastTag(d) {
  return d.noBeast ? d.gaugeName || 'No beast form' : `Beast: ${d.beastName}`;
}

// a secret fighter (Kedraj) stays locked on the select screen until he is beaten on BRUTAL
// (Arcade's secret 11th fight); the Dev Mode 'unlock gallery' switch opens him too
const SECRET_UNLOCK_KEY = 'br_laxman_unlocked';
function isFighterLocked(f) {
  if (!f || !f.secret) return false;
  try { if (localStorage.getItem(SECRET_UNLOCK_KEY) === '1') return false; } catch {}
  return !(window.BRDev && window.BRDev.unlockAll);
}

function getFighterById(id) {
  return FIGHTERS.find((f) => f.id === id) || FIGHTERS[0];
}

// Web build: sprites come from bundles (assets/sprites/packs, made by scripts/pack_sprites.mjs) - the
// very same image bytes as the single files, ~20 requests instead of ~680, cached until a bundle
// changes. The idle-pose bundle (core) loads first, the rest after it. Native apps (BR_NATIVE) and any
// sprite missing from the bundles fall back to the single file.
const SpritePacks = (() => {
  const native = !!window.BR_NATIVE;
  const DIR = 'assets/sprites/packs/';
  const index = native ? Promise.resolve(null)
    : fetch(DIR + 'index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const packs = {};
  function pack(ix, name) {
    if (!packs[name]) {
      const before = name === 'core' || !ix.packs.core ? Promise.resolve() : pack(ix, 'core').catch(() => {});
      packs[name] = before
        .then(() => fetch(`${DIR}${name}.bin?h=${ix.packs[name].h}`))
        .then((r) => { if (!r.ok) throw new Error('pack ' + name); return r.arrayBuffer(); })
        .then((buf) => {
          // one blob URL per sprite, then the bundle buffer itself is let go
          const urls = {};
          for (const f in ix.keys) {
            const k = ix.keys[f];
            if (k[0] === name) urls[f] = URL.createObjectURL(new Blob([new Uint8Array(buf, k[1], k[2])], { type: 'image/webp' }));
          }
          return urls;
        });
    }
    return packs[name];
  }
  // URL for a sprite file ('vickey_human.webp'): a blob URL from its bundle, else `fallback`
  function url(file, fallback) {
    if (native) return Promise.resolve(fallback);
    return index.then((ix) => {
      const k = ix && ix.keys[file];
      if (!k || !ix.packs[k[0]]) return fallback;
      return pack(ix, k[0]).then((urls) => urls[file] || fallback, () => fallback);
    });
  }
  function setSrc(img, file, fallback) {
    if (native) { img.src = fallback; return; }
    url(file, fallback).then((u) => { img.src = u; });
  }
  return { url, setSrc, native };
})();
window.SpritePacks = SpritePacks;

// Preload multi-action PNG sprites from assets/sprites/
// Actions: '' (idle), '_punch', '_kick' for both 'human' and 'beast' forms
const SPRITE_CACHE = {};
const SPRITE_BITMAPS = new WeakMap();
const SPRITE_VERSION = '30';

// Pre-decoded ImageBitmaps are kept only for the two fighters in the current match plus shared
// (non-fighter) sprites. Decoding all ~440 sprites up front pins ~285 MB of pixels, which gets the
// tab killed on phones; the rest stay as plain <img> the browser may decode/discard on its own.
let SPRITE_ACTIVE_IDS = new Set();
function spriteOwnerId(key) {
  for (let i = 0; i < FIGHTERS.length; i++) if (key.startsWith(FIGHTERS[i].id + '_')) return FIGHTERS[i].id;
  return null;
}
function spriteWantsBitmap(key) {
  const owner = spriteOwnerId(key);
  return owner === null || SPRITE_ACTIVE_IDS.has(owner);
}
function decodeSpriteBitmap(entry) {
  if (typeof createImageBitmap !== 'function' || !entry.loaded || entry.bmpPending || SPRITE_BITMAPS.has(entry.img)) return;
  entry.bmpPending = true;
  createImageBitmap(entry.img)
    .then((bmp) => {
      entry.bmpPending = false;
      if (spriteWantsBitmap(entry.key)) SPRITE_BITMAPS.set(entry.img, bmp);
      else bmp.close();
    })
    .catch(() => { entry.bmpPending = false; });
}
// Called at match start with the two fighter ids: decode theirs, release everyone else's
let SPRITE_ACTIVE_KEYS = [];
// how much of the two fighters' move set is decoded and ready to draw (0..1): the loading screen waits for it
function activeSpritesReady() {
  if (!SPRITE_ACTIVE_KEYS.length) return 1;
  let n = 0;
  for (const key of SPRITE_ACTIVE_KEYS) {
    const e = SPRITE_CACHE[key];
    if (e.error || SPRITE_BITMAPS.has(e.img) || (e.loaded && !e.bmpPending)) n++;
  }
  return n / SPRITE_ACTIVE_KEYS.length;
}
function setActiveSpriteFighters(ids) {
  SPRITE_ACTIVE_IDS = new Set(ids.filter(Boolean));
  SPRITE_ACTIVE_KEYS = Object.keys(SPRITE_CACHE).filter((key) => SPRITE_ACTIVE_IDS.has(spriteOwnerId(key)));
  Object.keys(SPRITE_CACHE).forEach((key) => {
    const entry = SPRITE_CACHE[key];
    if (spriteWantsBitmap(key)) decodeSpriteBitmap(entry);
    else {
      const bmp = SPRITE_BITMAPS.get(entry.img);
      if (bmp) { bmp.close(); SPRITE_BITMAPS.delete(entry.img); }
    }
  });
}

function preloadAllSprites() {
  const loadSpriteKey = (key) => {
    const img = new Image();
    const entry = { img, key, loaded: false, error: false, bmpPending: false };
    img.onload = () => {
      if (img.naturalWidth > 0) {
        entry.loaded = true;
        if (spriteWantsBitmap(key)) decodeSpriteBitmap(entry);
      } else {
        entry.error = true;
      }
    };
    img.onerror = () => {
      entry.error = true;
    };
    SpritePacks.setSrc(img, `${key}.webp`, `assets/sprites/${key}.webp?v=${SPRITE_VERSION}`);
    SPRITE_CACHE[key] = entry;
  };

  FIGHTERS.forEach((f) => {
    (f.noBeast ? ['human'] : ['human', 'beast']).forEach((form) => {
      ['', '_punch', '_kick', '_walk'].forEach((action) => {
        loadSpriteKey(`${f.id}_${form}${action}`);
      });
    });
  });

  // 14-pose human sheets: the extra key poses beyond the classic set
  FIGHTERS.forEach((f) => {
    if (f.humanSheet) HUMAN_SHEET_EXTRA.concat(f.humanExtra || []).forEach((a) => loadSpriteKey(`${f.id}_human${a}`));
    if (f.walkCycle) for (let k = 1; k <= f.walkCycle.frames; k++) loadSpriteKey(`${f.id}_human_walk${String(k).padStart(2, '0')}`);
    if (f.beastWalkCycle) for (let k = 1; k <= f.beastWalkCycle.frames; k++) loadSpriteKey(`${f.id}_beast_walk${String(k).padStart(2, '0')}`);
    if (f.beastSheet) BEAST_SHEET_EXTRA.concat(f.beastExtra || []).forEach((a) => loadSpriteKey(`${f.id}_beast${a}`));
  });

  // Custom crouching & low-attack sprites for Vickey, Krishna & Adheesh (human & beast forms)
  [
    'munna_human_low_punch',
    'munna_human_low_kick',
    'munna_human_ko',
    'munna_beast_crouch',
    'munna_beast_low_punch',
    'munna_beast_low_kick',
    'munna_beast_ko',
    'nirbhaya_human_low_punch',
    'nirbhaya_human_low_kick',
    'nirbhaya_human_ko',
    'nirbhaya_beast_ko',
    'dinesh_human_ko',
    'dinesh_beast_ko',
    'vickey_human_crouch',
    'vickey_human_low_punch',
    'vickey_human_low_kick',
    'vickey_human_ko',
    'vickey_beast_crouch',
    'vickey_beast_low_punch',
    'vickey_beast_low_kick',
    'vickey_beast_ko',
    'krishna_human_low_punch',
    'krishna_human_low_kick',
    'krishna_human_ko',
    'krishna_beast_crouch',
    'krishna_beast_low_punch',
    'krishna_beast_low_kick',
    'krishna_beast_ko',
    'adheesh_human_low_punch',
    'adheesh_human_low_kick',
    'adheesh_human_ko',
    'adheesh_beast_crouch',
    'adheesh_beast_low_punch',
    'adheesh_beast_low_kick',
    'adheesh_beast_ko',
    'sunil_human_low_punch',
    'sunil_human_low_kick',
    'sunil_human_ko',
    'sunil_beast_crouch',
    'sunil_beast_low_punch',
    'sunil_beast_low_kick',
    'sunil_beast_ko',
    'sumit_human_crouch',
    'sumit_human_low_punch',
    'sumit_human_low_kick',
    'sumit_human_ko',
    'sumit_beast_crouch',
    'sumit_beast_low_punch',
    'sumit_beast_low_kick',
    'sumit_beast_ko',
    'beemal_human_crouch',
    'beemal_human_low_punch',
    'beemal_human_low_kick',
    'beemal_human_ko',
    'beemal_beast_crouch',
    'beemal_beast_low_punch',
    'beemal_beast_low_kick',
    'beemal_beast_ko',
    'suwas_human_crouch',
    'suwas_human_low_punch',
    'suwas_human_low_kick',
    'suwas_human_ko',
    'suwas_beast_crouch',
    'suwas_beast_low_punch',
    'suwas_beast_low_kick',
    'suwas_beast_ko',
    // Screw Upper tornado pillar (8-frame VFX: rising, fully formed, dissolving)
    'fx_tornado1', 'fx_tornado2', 'fx_tornado3', 'fx_tornado4', 'fx_tornado5', 'fx_tornado6', 'fx_tornado7', 'fx_tornado8'
  ].forEach(loadSpriteKey);
}

// ---------------------------------------------------------------------------
// 14-pose human sprite sheets (Adheesh). One key pose per move, brought to life procedurally.
// Pose sheet -> sprite key suffix (assets/sprites/<id>_human<suffix>.png, all bottom-centre
// anchored on the torso, same pixel scale, facing right):
//   idle ''  walk_forward _walk  walk_backward _walk_back  block_high _block  block_low _block_low
//   jump _jump  jump_punch _jump_punch  jump_kick _jump_kick  low_punch _low_punch  low_kick _low_kick
//   mid_punch _punch  mid_kick _kick  knockback _hit  ko_dead _ko
// ---------------------------------------------------------------------------
const HUMAN_SHEET_EXTRA = ['_walk_back', '_block', '_block_low', '_jump', '_jump_punch', '_jump_kick', '_hit', '_low_punch', '_low_kick', '_ko'];
// 14-pose BEAST sheets: the shared poses; each fighter adds its own (data.beastExtra), e.g. the Bee's
// Drill Talon poses or the chain strikes _strike1 / _strike2 / _special (finisher)
const BEAST_SHEET_EXTRA = ['_walk_back', '_block', '_block_low', '_jump', '_low_punch', '_low_kick', '_ko'];
// Engine frame data (getAttackSpec): startup / active / recovery in sim frames
const SHEET_ATTACK = {
  punch: [6, 6, 10],
  low_punch: [5, 5, 8],
  kick: [10, 8, 14],
  low_kick: [8, 8, 13]
};
// Visible reach (world px ahead of the fighter's x, at its draw scale) of each sheet pose's fist / foot:
// [punch, kick, low_punch, low_kick, jump_punch, jump_kick]. Measured from the sprites (alpha bbox + the strike lunge); the engine
// stretches a normal strike's hitbox out to this so a strike that visibly lands, lands. (0: a beast chain
// fighter whose standing strikes use its _strike poses - keeps the default reach)
const SHEET_REACH = {"munna":{"human":[132,168,126,150,141,187],"beast":[130,130,153,194,152,223]},"nirbhaya":{"human":[122,165,117,156,130,181],"beast":[163,192,153,185,168,209]},"dinesh":{"human":[131,163,128,161,131,166],"beast":[160,182,148,198,163,205]},"sumit":{"human":[134,177,127,163,132,195],"beast":[95,95,137,178,156,196]},"vickey":{"human":[133,167,125,165,135,183],"beast":[151,187,154,191,136,217]},"adheesh":{"human":[143,199,139,176,153,207],"beast":[184,193,162,203,186,223]},"krishna":{"human":[133,168,127,158,131,177],"beast":[137,181,135,152,158,191]},"sunil":{"human":[131,170,101,166,135,196],"beast":[153,185,135,192,158,201]},"beemal":{"human":[130,173,129,168,119,192],"beast":[114,171,129,179,137,181]},"suwas":{"human":[136,174,132,157,143,193],"beast":[168,195,146,183,151,207]},"sunmaya":{"human":[129,158,127,168,129,172],"beast":[163,163,131,177,0,0]},"ibu":{"human":[139,179,127,167,141,186],"beast":[140,140,106,201,0,0]},"sarin":{"human":[135,176,128,164,127,198],"beast":[154,187,141,170,147,196]},"anita":{"human":[133,161,127,163,132,193],"beast":[151,183,129,177,149,201]},"laxman":{"human":[138,156,100,130,121,158]}};
// Visible BODY of each sheet fighter (world px at draw scale, measured from the idle / crouch sprites):
// [back, front, height, crouchHeight] - back/front: the solid torso core either side of the fighter's
// x (limbs, tails and wings excluded), height: feet to the top of the head. The hurtbox is built from
// it, so a strike that visibly lands on the head or a wide beast body connects.
const SHEET_BODY = {"munna":{"human":[40,31,248,167],"beast":[64,48,278,211]},"nirbhaya":{"human":[35,32,241,158],"beast":[74,59,256,188]},"dinesh":{"human":[43,34,249,169],"beast":[75,82,263,207]},"sumit":{"human":[42,34,248,162],"beast":[59,40,248,197]},"vickey":{"human":[40,26,249,164],"beast":[56,41,263,187]},"adheesh":{"human":[48,39,288,192],"beast":[79,88,298,229]},"krishna":{"human":[39,33,249,161],"beast":[91,64,263,195]},"sunil":{"human":[45,39,248,171],"beast":[62,62,263,195]},"beemal":{"human":[42,33,249,168],"beast":[44,37,263,191]},"suwas":{"human":[39,30,248,170],"beast":[99,71,263,200]},"sunmaya":{"human":[32,29,239,169],"beast":[57,38,253,185]},"ibu":{"human":[53,35,248,179],"beast":[88,70,283,222]},"sarin":{"human":[36,35,248,172],"beast":[84,71,263,202]},"anita":{"human":[36,34,243,172],"beast":[52,56,258,202]},"laxman":{"human":[36,30,250,166]}};
const SHEET_FLOOR_Y = 487;
const MDRILL_LIFT = 88;   // Burrow Drill: the drilling mole flies this high, claws level with the chest

// Bee flight air, kept quiet so it reads as real air rather than a cartoon effect.
// Downwash: thin pressure rings spreading over the floor under her wings, plus dust motes skittering
// outward (floor space, unflipped)
function drawBeeDownwash(ctx, hover, air, gt) {
  const k = Math.min(1, (hover || 0) / 40);
  ctx.save();
  for (let j = 0; j < 3; j++) {
    const ph = (gt * 0.045 + j / 3) % 1;
    const rx = 34 + ph * 92, ry = 6 + ph * 9;
    const a = 0.16 * k * Math.sin(Math.PI * ph);
    if (a < 0.01) continue;
    ctx.strokeStyle = `rgba(214,206,190,${a.toFixed(3)})`;
    ctx.lineWidth = 2.4 - ph * 1.4;
    ctx.beginPath();
    ctx.ellipse(-air.dx * 2, 3, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const r = ((i * 0.6180339 + air.seed * 0.13) % 1);
    const ph = (gt * (0.012 + r * 0.01) + r) % 1;
    const side = i % 2 ? 1 : -1;
    const x = side * (18 + ph * (70 + r * 50)) - air.dx * 4 * ph;
    const y = 4 - Math.sin(Math.PI * ph) * (3 + r * 7);
    const a = 0.42 * k * Math.sin(Math.PI * ph) * (0.5 + r * 0.5);
    if (a < 0.02) continue;
    ctx.fillStyle = `rgba(196,184,160,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 1.6 + r * 1.6, 1 + r, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Falcon wing wash (sprite space, drawn behind her body): every downstroke sheds a few soft white
// streaks from under each wing that curl down and out and fade; moving, they trail behind her.
// wr.T = wingbeat clock in beats (the downstroke runs from 0.58 to 1 of each beat)
function drawWingWash(ctx, w, h, wr, air) {
  const back = air && air.v < -0.3 ? 1 : -1;   // sprite space: behind her
  const spd = air ? Math.min(1, Math.abs(air.v) / 4) : 0;
  ctx.save();
  ctx.lineCap = 'round';
  // under-wing release points (rig-frame fractions), out along the span from the shoulder
  const roots = [[0.21, 0.36, -1], [0.29, 0.40, -1], [0.38, 0.42, -1], [0.88, 0.40, 1], [0.80, 0.42, 1]];
  for (let k = 0; k < 2; k++) {
    const age = ((((wr.T - 0.62) % 1) + 1) % 1) + k;   // beats since that downstroke started
    const life = 1.5;
    if (age > life) continue;
    const t = age / life;
    const a = 0.7 * Math.min(1, age * 5) * (1 - t) * (1 - t);
    if (a < 0.01) continue;
    roots.forEach(([fx0, fy0, side], i) => {
      const x0 = -w / 2 + fx0 * w + side * t * w * 0.12 + back * spd * t * w * 0.35;
      const y0 = -h + fy0 * h + t * h * 0.34 + (i % 2) * 6;
      const len = h * (0.09 + 0.05 * (1 - t));
      const g = ctx.createLinearGradient(x0, y0 - len, x0, y0 + len * 0.3);
      g.addColorStop(0, 'rgba(240,246,252,0)');
      g.addColorStop(0.7, `rgba(240,246,252,${(a * (0.7 + (i % 3) * 0.15)).toFixed(3)})`);
      g.addColorStop(1, 'rgba(240,246,252,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 3.6 - t * 2;
      ctx.beginPath();
      ctx.moveTo(x0 - side * len * 0.15, y0 - len);
      ctx.quadraticCurveTo(x0 - side * len * 0.05, y0 - len * 0.3, x0 + side * len * 0.35, y0 + len * 0.3);
      ctx.stroke();
    });
  }
  ctx.restore();
}

// Falcon flap gust on the floor under her (floor space, before her sprite): each downstroke slaps the
// ground - dust: a puff ring and kicked-up grit; rain: water ripples spreading and a fine spray
function drawFlapGust(ctx, hover, lift, air, g) {
  const k = Math.min(1, (hover || 0) / 34) * Math.max(0, 1 - lift / 170);   // weaker high up
  if (k < 0.03) return;
  ctx.save();
  const cx = -air.dx * 2;
  for (let n = 0; n < 3; n++) {
    const age = ((((g.T - 0.8) % 1) + 1) % 1) + n;    // beats since the gust reached the floor
    const life = g.wet ? 2.4 : 1.7;
    if (age > life) continue;
    const t = age / life;
    if (g.wet) {
      // two thin concentric ripple rings per beat, bright crest + dark trough
      for (let r = 0; r < 2; r++) {
        const tt = Math.max(0, t - r * 0.12);
        const rx = 26 + tt * 120, ry = 4 + tt * 11;
        const a = 0.6 * k * (1 - tt) * Math.min(1, age * 6);
        if (a < 0.01) continue;
        ctx.lineWidth = 1.6 - tt;
        ctx.strokeStyle = `rgba(20,30,40,${(a * 0.45).toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(cx, 4.5, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = `rgba(210,232,248,${a.toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(cx, 3, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      }
    } else {
      // a soft dust ring rolling outward
      const rx = 30 + t * 105, ry = 6 + t * 12;
      const a = 0.4 * k * Math.sin(Math.PI * Math.min(1, t * 1.15));
      if (a > 0.01) {
        ctx.lineWidth = 6 - t * 4;
        ctx.strokeStyle = `rgba(206,194,170,${a.toFixed(3)})`;
        ctx.beginPath(); ctx.ellipse(cx, 2, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    // spray / grit thrown out along the floor
    if (age < 1.2) {
      const tp = age / 1.2;
      for (let i = 0; i < 12; i++) {
        const r = ((i * 0.6180339 + n * 0.37 + air.seed * 0.13) % 1);
        const side = i % 2 ? 1 : -1;
        const x = cx + side * (22 + tp * (60 + r * 70));
        const y = 3 - Math.sin(Math.PI * tp) * (g.wet ? 8 + r * 14 : 4 + r * 9);
        const a = (g.wet ? 0.5 : 0.45) * k * (1 - tp) * (0.5 + r * 0.5);
        if (a < 0.02) continue;
        ctx.fillStyle = g.wet ? `rgba(220,238,252,${a.toFixed(3)})` : `rgba(190,176,150,${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(x, y, g.wet ? 1.3 + r : 1.8 + r * 1.8, g.wet ? 1.3 + r : 1 + r, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// Wake: soft, blurred wisps of disturbed air peeling off the wings and trailing behind her as she
// moves (sprite space, after the facing flip; air.v > 0 = moving the way she faces)
function drawBeeWake(ctx, w, h, air, gt) {
  const spd = Math.min(1, Math.abs(air.v) / 4);
  const back = air.v >= 0 ? -1 : 1;           // trails opposite to travel
  ctx.save();
  ctx.lineCap = 'round';
  // always: a faint downdraft column under the wings
  for (let i = 0; i < 5; i++) {
    const ph = (gt * 0.03 + i / 5) % 1;
    const x = -w * 0.12 + Math.sin(i * 2.3 + gt * 0.05) * w * 0.12;
    const y0 = -h * (0.58 - ph * 0.6);
    const a = 0.07 * Math.sin(Math.PI * ph);
    const g = ctx.createLinearGradient(0, y0 - 26, 0, y0 + 26);
    g.addColorStop(0, 'rgba(235,240,245,0)');
    g.addColorStop(0.5, `rgba(235,240,245,${a.toFixed(3)})`);
    g.addColorStop(1, 'rgba(235,240,245,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x, y0 - 26);
    ctx.lineTo(x + Math.sin(gt * 0.07 + i) * 4, y0 + 26);
    ctx.stroke();
  }
  // moving: long low-alpha streaks behind her body and wings
  if (spd > 0.05) {
    for (let i = 0; i < 7; i++) {
      const r = (i * 0.6180339) % 1;
      const ph = (gt * 0.06 + r) % 1;
      const y = -h * (0.28 + r * 0.5);
      const x0 = back * (w * 0.22 + ph * w * 0.5);
      const len = w * (0.35 + r * 0.4) * spd;
      const a = 0.16 * spd * Math.sin(Math.PI * ph);
      if (a < 0.01) continue;
      const g = ctx.createLinearGradient(x0, 0, x0 + back * len, 0);
      g.addColorStop(0, `rgba(240,244,248,${a.toFixed(3)})`);
      g.addColorStop(1, 'rgba(240,244,248,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 3 + r * 5;
      const wave = Math.sin(gt * 0.2 + i * 1.7) * 3;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.quadraticCurveTo(x0 + back * len * 0.5, y + wave, x0 + back * len, y - wave);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Soft wind wisp: a thin streak that tapers to nothing at both ends, drawn as a faint wide glow pass
// under a fine bright core (no blur filter: cheap on phones). pts: [[x, y], ...]; a: peak opacity
function drawWisp(ctx, pts, a, wMax) {
  const n = pts.length - 1;
  if (n < 1 || a <= 0.01) return;
  ctx.lineCap = 'butt';   // (round caps would stack up into bright beads at every joint)
  for (const [glow, wk, ak] of [[1, 3.2, 0.12], [0, 1, 0.75]]) {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, env = Math.sin(Math.PI * t);
      const al = a * ak * Math.pow(env, glow ? 1 : 0.6);
      if (al < 0.006) continue;
      ctx.strokeStyle = `rgba(240, 248, 255, ${al.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.4, wMax * wk * env);
      ctx.beginPath();
      ctx.moveTo(pts[i][0], pts[i][1]);
      ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
      ctx.stroke();
    }
  }
}

// Hurricane Kick whirlwind: a few thin soft wisps chasing the spinning foot round a flat ellipse at
// hip height. The part behind the body (upper half of the ellipse) is drawn before the sprite, the
// near part after it, so the wisps wrap round him. whirl: { ph: leg angle in turns (0 = leg
// forward), a: opacity, y: hip height as a fraction of the sprite }
function drawWhirl(ctx, w, h, whirl, front) {
  const rx = h * 0.6, ry = rx * 0.17, cy = -h * (whirl.y || 0.5);
  const th = whirl.ph * Math.PI * 2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  // 4 wisps of different length / radius / height, each trailing the foot
  const W = [[0.95, 1, 0, 1], [0.7, 0.9, 7, 0.7], [0.55, 1.07, -6, 0.55], [0.4, 0.8, 12, 0.4]];
  for (const [len, sc, dy, ak] of W) {
    const L = Math.PI * len, steps = 16;
    let seg = [];
    const flush = () => { if (seg.length > 1) drawWisp(ctx, seg, whirl.a * ak * 0.8, 1.6); seg = []; };
    for (let i = 0; i <= steps; i++) {
      const ang = th - L * (1 - i / steps);
      // keep only this pass's half; split the stroke where it crosses behind / in front of him
      if ((Math.sin(ang) >= 0) !== front) { flush(); continue; }
      seg.push([Math.cos(ang) * rx * sc, cy + dy + Math.sin(ang) * ry * sc]);
    }
    flush();
  }
  ctx.restore();
}

// Somersault wind: thin wisps chasing the feet round a forward flip (a circle in the screen plane
// around the body's middle; th = the feet's angle, clockwise from +x with the sprite facing +x)
function drawFlipArc(ctx, w, h, fa) {
  const R = h * 0.46, cy = -h * 0.5;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [len, sc, ak] of [[0.85, 1, 0.9], [0.6, 0.86, 0.6], [0.45, 1.12, 0.45]]) {
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const ang = fa.th - Math.PI * len * (1 - i / 18);
      pts.push([Math.cos(ang) * R * sc, cy + Math.sin(ang) * R * sc]);
    }
    drawWisp(ctx, pts, fa.a * ak * 0.85, 1.7);
  }
  ctx.restore();
}

// Wind trail (every fighter's rushing / spinning moves): a fan of thin tapered streaks sweeping back from the
// body, curving up and out like air peeled off the spin, flowing backwards and fading
function drawSoftWind(ctx, w, h, wind, gt) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const n = 7, L = w * (1.0 + 0.5 * wind.k);
  for (let i = 0; i < n; i++) {
    const fy = wind.y0 + (wind.y1 - wind.y0) * (i / (n - 1));
    const ph = (gt * 0.06 + i * 0.381) % 1;
    const x0 = -w * wind.back - ph * L * 0.3, y0 = -h * fy;
    const len = L * (0.45 + 0.4 * ((i * 0.618) % 1));
    const lift = (i - (n - 1) / 2) * h * 0.07 - h * 0.1;   // the fan spreads out and sweeps up as it trails
    const a = (0.35 + 0.35 * wind.k) * Math.sin(Math.PI * Math.min(1, ph * 1.2 + 0.05));
    const pts = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      pts.push([x0 - len * t, y0 + lift * Math.pow(t, 1.6) + Math.sin(gt * 0.2 + i * 1.7 + t * 2) * 2]);
    }
    drawWisp(ctx, pts, a, 1.3 + (i % 3) * 0.4);
  }
  ctx.restore();
}

// Beast 3-hit chain finishers (3rd attack thrown inside the chain window), frame data in sim frames.
//  kick: Sumit's Mouse spinning crescent kick - multi-hit, long reach, forward drive, big launch
//  slam: Ibu's Hippo Full-Body Slam - hop + lunge, crashes down; one huge hit + ground shockwave
// GLOBAL PROJECTILE RULE: a finisher marked `projectile: true` is fired by 3 standing PUNCHES thrown
// (hit or whiff - no contact needed, so it works from across the stage; a kick breaks the string),
// and opens with this exact step back (px/frame for backT frames, easing off over the last 30%)
// before the power comes out - the same distance for every fighter's projectile
// Anita's Boot Snare flying kick: how high she springs (px) and how far the body tips back so the
// boot rises to the opponent's neck
const SNARE_LIFT = 120, SNARE_TILT = 11;
const PROJECTILE_STEP_BACK = { back: 14.2, backT: 40 };
const BEAST_FINISHERS = {
  //  kick: Sumit's Crescent Kick - 3 spinning kicks, each connecting / guarded kick freezes both 0.2 s
  kick: { su: 7, act: 18, rec: 18, hits: 3, tick: 6, drive: 3.4, freeze: 16, holdStun: 30, tickKb: 2, range: 140, height: 170, top: 176,
          dmgTick: [3, 0.3], dmgFinal: [8, 0.8], launchVx: 16, launchVy: -8, launch: 70, stop: 8,
          name: 'CRESCENT KICK!', color: '#c58bff' },
  //  slam: Ibu's Body Slam - hop and crash, then 2 belly-bounces that crash down again (3 hits, the
  //        original single hit's damage split across them, 0.2 s freeze each); the 3rd sends them skidding
  slam: { su: 13, act: 9, rec: 26, hits: 3, split: true, bounceVy: -4.6, tick: 99, hop: -6.4, drive: 8.5, range: 168, height: 130, top: 120,
          freeze: 16, holdStun: 42, tickKb: 1.2,
          dmgTick: [0, 0], dmgFinal: [13, 1.1], launchVx: 34, launchVy: -7, launch: 140, stop: 8,
          name: 'BODY SLAM!', color: '#ff9a3c' },
  //  rise: Munna's Bengal Tiger Rising Scrape Up - spiralling leap, ascending claw flurry, launches
  //        the opponent high (juggle state) for air follow-ups, hard knockdown on the crash
  rise: { su: 6, act: 14, rec: 10, hits: 3, tick: 4, leap: -12.5, drive: 3.4, range: 112, height: 236, top: 214,
          dmgTick: [3, 0.3], dmgFinal: [8, 0.8], launchVx: 3, launchVy: -14, launch: 60, stop: 8,
          freeze: 16,   // 0.2 s fighters-only hold on every connecting claw (hit or guard), like the Panther's
          name: 'RISING SCRAPE UP!', color: '#ff8a1e' },
  //  trunk: Adheesh's Elephant Trunk Throw - heavy wind-up, the trunk whips out far beyond his fists,
  //         one crushing hit that hurls the opponent a set distance across the stage
  //         now 3 whip lashes (damage split, 0.2 s freeze each); the 3rd lash is the throw
  trunk: { su: 9, act: 27, rec: 18, hits: 3, split: true, tick: 9, drive: 1.6, range: 196, height: 96, top: 186, reachDash: 150,
           freeze: 16, holdStun: 30, tickKb: 2.4,
           dmgTick: [0, 0], dmgFinal: [12, 1.0], launchVx: 22, launchVy: -6, launch: 48, stop: 7,
           name: 'TRUNK THROW!', color: '#cfd6dc', voice: true },
  //  saxe: Sumit's Mouse Somersault Axe (beast chain, 3rd input a kick) - hops back `hopT` frames, then from
  //        `su` springs into a forward somersault (leap vy; forward speed aimed so he comes down `landGap`
  //        px short of the opponent over ~airT frames) and lands the axe kick: one heavy hit live from
  //        the end of the fall to `slamT` frames after touchdown, 0.2 s hit-stop (freeze 16), knockback
  saxe: { su: 14, hopT: 10, hopVx: 5, hopVy: -3.4, leap: -10.5, airT: 50, landGap: 105, slamT: 10,
          act: 90, rec: 16, hits: 1, tick: 99, range: 165, height: 300, top: 320, reachDash: 0,
          freeze: 16, holdStun: 30, dmgTick: [0, 0], dmgFinal: [12, 1.0], launchVx: 14, launchVy: -7, launch: 50, stop: 6,
          name: 'SOMERSAULT AXE!', color: '#ffd23f' },
  //  fist: Sumit's Blazing Fist (human chain, 3rd input a punch) - hops back `hopT` frames for runway,
  //        ignites the fist, then a flaming forward lunge (from `su`) landing up to 4 hits, one per
  //        `tick`; each connecting or guarded hit holds both fighters 0.2 s (freeze 16 sim frames).
  //        dmgFinal is the move's TOTAL damage, split evenly over the 4 hits (split: true); the 4th
  //        knocks the opponent away
  fist: { su: 30, hopT: 18, hopVx: 7.5, hopVy: -4.6, act: 36, rec: 20, hits: 4, split: true, tick: 7, drive: 9.5,
          range: 160, height: 150, top: 210, reachDash: 0, freeze: 16, holdStun: 36, tickKb: 1.2,
          dmgTick: [0, 0], dmgFinal: [12, 1.0], launchVx: 16, launchVy: -6, launch: 40, stop: 6,
          name: 'BLAZING FIST!', color: '#ff9a3c' },
  //  maxfalcon: Ayasha's Maximum Falcon (Falcon beast chain, 3rd input a punch) - shoots back to the edge,
  //         then ricochets through the opponent on 7 criss-cross rushes (forward, from upper right, two
  //         zig-zag dives, rising, descending), each a 0.1 s hold; the 7th, a heavy punch from the other
  //         side, holds 0.45 s (freeze + finalHold) and launches a hard knockdown along her approach.
  //         One damage budget split 10% x 6 + 40% (splitW). rushes: start points around the opponent's
  //         body centre ([x along her first facing, y]); the airborne frames are centre-of-mass anchored
  maxfalcon: { su: 0, act: 999, rec: 0, hits: 7, split: true, splitW: [1, 1, 1, 1, 1, 1, 4],
               rush: 32, bounce: 38, over: 400, range: 115, height: 250, top: 125, bodyY: 120,
               // (rush 1 starts from the top corner of the screen behind her: see the engine)
               starts: [[-380, 0], [480, -250], [-480, -260], [480, -260], [-460, 110], [-460, -270], [500, -45]],
               freeze: 8, finalHold: 28, holdStun: 45, tickKb: 0.3, dmgFinal: [14, 1.1],
               launchVx: 18, launchVy: -9, launch: 60, stop: 8, anchorDrop: 265, recT: 26, footY: 163,
               name: 'MAXIMUM FALCON!', color: '#ffd76a' },
  //  tsuper: Munna's Tiger Ascent (human SUPER: full gauge + the 3D button, drains the whole gauge) -
  //          blue energy gathers into his fist, then three rising uppercuts: two short hops (2 hits
  //          each, landing in between) and a big flaming corkscrew (3 hits, the last launches them
  //          into a hard knockdown). Every connecting hit freezes both fighters (cfg.freeze); the
  //          whole path is scripted frame by frame in the engine (see SU_PLAN there)
  tsuper: { su: 22, act: 0, rec: 22, hits: 7, split: true, splitW: [1, 1, 1, 1, 1.2, 1.2, 3.6],
            range: 118, height: 330, top: 330, reachDash: 70,
            dmgFinal: [233, 0], freeze: 16, finalHold: 30, holdStun: 60, tickKb: 0.6,   // (x0.3 human form: 70 total, a third of a bar)
            launchVx: 8, launchVy: -7, launch: 60, stop: 0, invuln: 130,
            name: 'TIGER ASCENT!', color: '#5fd2ff', fire: '#ff7a1a',
            // timeline (stateFrame): charge -> uppercut 1 (hop) -> uppercut 2 (hop) -> dip -> flaming
            // corkscrew rise -> hang -> fall -> land. H*: hop / rise heights (px). hitAt: the 7 hit
            // windows (each `win` frames long, one hit each)
            // u1 = the super freeze: the opponent and the clock stop, the screen darkens and the energy
            // streams into him (the engine's superCharging())
            T: { u1: 120, u2: 148, dip: 176, u3: 184, hang: 233, fall: 241, H1: 55, H2: 75, H3: 280, fallG: 0.42, drive: 1.0, riseDrive: 0.7 },
            hitAt: [122, 130, 150, 158, 186, 194, 219], win: 6,
            // the corkscrew: one full turn on the way up (sprite, mirrored?) - front, front, away,
            // back, back three-quarter, profile; then the tucked peak
            spin: [['_su12', 0], ['_su9', 0], ['_su7', 1], ['_su11', 0], ['_su6', 0], ['_su7', 0], ['_su4', 0]], spinStep: 7,
            // the punching fist in each frame (sprite pixels from the top-left), for the fire / energy
            fist: { _su1: [100, 135], _su2: [160, 170], _su3: [163, 12], _su4: [164, 12], _su5: [228, 82], _su6: [195, 22],
                    _su7: [174, 12], _su8: [310, 115], _su9: [103, 10], _su10: [145, 215], _su11: [173, 10], _su12: [235, 10], _su13: [199, 10] } },
  //  twister: Sumit's Twister Rise (human chain, 3rd input a kick) - crouches `su` frames, then flips
  //           upside down and rockets up spinning (rise vy, slight forward drift): 3 hits on the way up,
  //           one per `tick`, each holding both fighters 0.2 s (hit or block) and carrying the opponent
  //           up with him; the 3rd knocks them away. dmgFinal = TOTAL damage, split over the 3 hits
  //  moonflip: Ayasha's Moonrise Flip (human chain, 3rd input a punch) - coiled crouch, then a rising
  //            somersault: two-footed launch kick, inverted sweep, scissor apex, trailing-leg sweep = 4
  //            hits on the way up (0.2 s freeze each, hit or guard), carrying the opponent up; the 4th
  //            knocks them away. She tucks out of the flip and lands in guard. Damage budget split over 4
  moonflip: { su: 9, act: 30, rec: 16, hits: 4, split: true, tick: 7, rise: -13.4, drive: 2.2, range: 135, height: 300, top: 330,
              freeze: 16, holdStun: 36, tickKb: 0.8, dmgFinal: [26, 1.0], launchVx: 12, launchVy: -10, launch: 50,
              anchorDrop: 148,   // the airborne frames are centre-of-mass anchored this far below their feet line
              name: 'MOONRISE FLIP!', color: '#d8f0ff' },
  //  fdive: Ayasha's Falcon Dive (human chain, 3rd input a kick) - leaps up, dives diagonally down onto the
  //         opponent's chest and stomps 9 kicks while sliding down them to the floor (0.1 s freeze each, hit
  //         or guard); the 9th knocks them down. Damage budget split over the 9 kicks
  fdive: { su: 8, leap: -14.5, leapVx: 2.6, dive: 12, hits: 9, split: true, tick: 6, hold: 118, hiY: 140, loY: 80,   // her feet this high on them: 1st kick at the neck, 9th just above the thighs
           act: 999, rec: 16, landT: 16, range: 160, height: 270, top: 240,
           freeze: 8, holdStun: 30, tickKb: 0.4, dmgFinal: [33, 1.0], launchVx: 13, launchVy: -6, launch: 40,
           flipVy: -10, flipVx: 3.6,   // after all 9: backflip off them, ~0.6 s in the air, lands ~170 px back
           name: 'FALCON DIVE!', color: '#cfe8ff' },
  twister: { su: 9, act: 27, rec: 16, hits: 3, split: true, tick: 8, rise: -13, drive: 1.8,
             range: 120, height: 290, top: 330, reachDash: 0, freeze: 16, holdStun: 36, tickKb: 0.8,
             dmgTick: [0, 0], dmgFinal: [11, 1.0], launchVx: 12, launchVy: -9, launch: 50, stop: 6,
             name: 'TWISTER RISE!', color: '#e8fbff' },
  //  tatsu: Vickey's Hurricane Kick (human chain, 3rd input a kick) - a hop, 3 fast airborne spins
  //         (a 4-frame turn each), every kick springing him and the carried opponent up and forward on
  //         a diagonal; then a slow hovering full turn into the finisher kick at `kickAt` (relative to
  //         the end of startup) that sends them flying across the stage; on a KO it smashes them
  //         through the barrier. `act` is also relative to startup's end. The final kick holds
  //         both fighters `finalHold` frames longer than the other kicks (~0.35 s in all).
  tatsu: { su: 5, act: 50, kickAt: 42, hits: 4, tick: 9, rec: 16, hop: -5.6, drive: 4.8, range: 150, height: 230, top: 250, reachDash: 80,
           dmgTick: [3, 0.3], dmgFinal: [9, 0.8], launchVx: 18, launchVy: -10, launch: 60, stop: 8,
           juggleVy: [-8, -6, -5], climbVy: [-6.2, -6.6, -7], freeze: 24, finalHold: 6, name: 'HURRICANE KICK!', color: '#bfefff' },
  //  tiger: Suwas's Tiger Kick (human chain, any 3rd strike) - a run-up, then 3 hopping flying knees.
  //         Low chip damage per knee; each connecting / guarded knee freezes both fighters 0.2 s
  //         (freeze 16 sim frames) and knocks the opponent back ~70 px; the 3rd knee launches them
  tiger: { su: 8, act: 66, rec: 18, hits: 3, tick: 22, hop: -4.8, drive: 4.4, kneeOn: 4, kneeOff: 15,
           range: 118, height: 190, top: 240, reachDash: 70, kneeVx: 10,
           dmgTick: [3, 0.3], dmgFinal: [5, 0.5], launchVx: 7, launchVy: -5, launch: 24, stop: 0,
           freeze: 16, name: 'TIGER KICK!', color: '#ffcf6b' },
  //  btiger: Suwas's Monkey Tiger Kick (beast chain, 3rd input a kick) - the same 3 hopping flying
  //          knees with beast power: moderate damage, 0.2 s freeze per knee, pushed back several feet
  btiger: { su: 7, act: 63, rec: 16, hits: 3, tick: 21, hop: -5, drive: 5, kneeOn: 4, kneeOff: 15,
            range: 128, height: 200, top: 250, reachDash: 75, kneeVx: 12,
            dmgTick: [2, 0.25], dmgFinal: [4, 0.4], launchVx: 9, launchVy: -6, launch: 30, stop: 0,
            freeze: 16, name: 'TIGER KICK!', color: '#ffcf6b' },
  //  screw: Suwas's Monkey Screw Upper (beast chain, 3rd input a punch) - coiled wind-up, a spinning
  //         close-range uppercut that rises and hangs inside a cyclone: 5 hits (one per `tick`), each
  //         freezing both fighters 0.2 s; on hit a tornado pillar to the top of the screen lifts the
  //         opponent higher on hits 1-4 and the 5th blasts them away. Guarded: a small ground vortex
  screw: { su: 9, act: 50, rec: 16, hits: 5, tick: 10, leap: -6.5, drive: 1.6, range: 125, height: 560, top: 540,
           reachDash: 55, juggleVy: [-9, -6, -5, -5],
           dmgTick: [2, 0.25], dmgFinal: [6, 0.6], launchVx: 17, launchVy: -9, launch: 50, stop: 0,
           freeze: 16, name: 'SCREW UPPER!', color: '#cfeeff' },
  //  blaze: Beemal's Blazing Ascent (human chain, 3rd strike a PUNCH) - coils (fist ignites), then a
  //         spiralling flame uppercut that climbs through 5 strikes (one per `tick`), each connecting /
  //         guarded strike freezing both fighters 0.2 s (16 sim frames); hits 1-4 carry the opponent up
  //         with him, the 5th blasts them far across the stage and leaves them burning; apex, descend,
  //         land and recover
  blaze: { su: 12, act: 50, rec: 18, hits: 5, tick: 10, leap: -7.2, drive: 1.9, range: 128, height: 330, top: 320,
           reachDash: 60, juggleVy: [-8, -5.5, -5, -5],
           dmgTick: [2, 0.25], dmgFinal: [7, 0.7], launchVx: 22, launchVy: -9, launch: 55, stop: 0,
           freeze: 16, name: 'BLAZING ASCENT!', color: '#ff7a1a' },
  //  whirl: Sarin's Whirlwind Rush (human chain, any 3rd strike) - a short crouch, then 6 spinning rush
  //         kicks (one per `tick`, landing `hitAt` in) that hop him forward and carry the opponent;
  //         each connecting / guarded kick freezes both fighters 0.2 s; the 6th knocks them far back.
  //         Then he drops (descend pose) and recovers on landing. Driven by the 'ascent' engine path
  whirl: { su: 7, act: 60, rec: 0, hits: 6, tick: 10, hitAt: 3, drive: 3.4, range: 150, height: 250, top: 270, reachDash: 70,
           climbVy: [-3.4, -3.0, -3.2, -3.2, -3.4, -4.6], guardVy: -2.0, land: 14,
           dmgTick: [2, 0.25], dmgFinal: [7, 0.7], launchVx: 22, launchVy: -9, launch: 55, stop: 0,
           freeze: 16, name: 'WHIRLWIND RUSH!', color: '#ffe066' },
  //  volley: Sarin's Gunslinger Rooster High Roller (beast chain, any 3rd strike) - hops a few steps
  //          back (hopAt / hopVy / back px per frame) drawing both pistols, lands, a 7-shot alternating volley (one shot per `tick`, fired
  //          `hitAt` in), then a held aim and one heavy shot (`finalAt` in). Every shot that connects
  //          or is guarded freezes both fighters 0.2 s; the last blasts them far back. Re-holster
  volley: { su: 46, hopAt: 4, hopVy: -7, act: 70, rec: 26, hits: 8, tick: 8, hitAt: 2, finalAt: 6, back: 6.2, range: 430, height: 150, top: 205, reachDash: 0,
            dmgTick: [1.5, 0.2], dmgFinal: [8, 0.8], launchVx: 26, launchVy: -7, launch: 60, stop: 0,
            freeze: 16, name: 'HIGH ROLLER!', color: '#ffd36b' },
  //  zane: Nirbhaya's Ant Mandible Rush (beast chain, any 3rd strike) - launches into a rocket dash,
  //        5 rapid strikes on arrival (one per `tick`, 0.15 s freeze each = 12 sim frames, hit or
  //        guard), the 5th knocks them far back; then a follow-through lunge, skidding brake, recover
  zane: { su: 6, dash: 15, act: 36, rec: 12, hits: 5, tick: 7, range: 135, height: 210, top: 250, reachDash: 0,
          dmgTick: [2, 0.25], dmgFinal: [7, 0.7], launchVx: 22, launchVy: -5, launch: 40, stop: 0,
          freeze: 12, name: 'MANDIBLE RUSH!', color: '#9fb4ff' },
  //  mdrill: Dinesh's Mole Burrow Drill (beast chain, 3rd strike a kick) - the Mandible Rush plan: launch,
  //          rocket forward spinning like a drill, 5 claw strikes on arrival (0.15 s freeze each, hit or
  //          guard), the 5th knocks them far back; lunge, brake, recover
  mdrill: { su: 7, dash: 15, act: 36, rec: 12, hits: 5, tick: 7, range: 215, hold: 190, height: 190, top: 220, reachDash: 0,
            dmgTick: [2, 0.25], dmgFinal: [7, 0.7], launchVx: 24, launchVy: -6, launch: 45, stop: 0,
            freeze: 12, name: 'BURROW DRILL!', color: '#e8dcc0' },
  //  slap: Dinesh's Mole Hundred Palm Barrage (beast chain, any 3rd strike) - leans in and unleashes
  //        8 open-palm slaps (one per `tick`), each freezing both fighters 0.15 s (freeze 12 sim
  //        frames, hit or guard); the 8th, a double-palm thrust, knocks the opponent far back
  slap: { su: 8, act: 56, rec: 16, hits: 8, tick: 7, drive: 1.1, range: 190, hold: 140, height: 200, top: 250, reachDash: 105,
          dmgTick: [1.5, 0.2], dmgFinal: [7, 0.7], launchVx: 20, launchVy: -6, launch: 45, stop: 0,
          freeze: 12, name: 'HUNDRED PALM BARRAGE!', color: '#ffe08a' },
  //  gsurge: Dinesh's Ground Surge (human chain, 3rd strike a PUNCH) - steps a long way back (back px
  //          per frame for backT frames), knee-slams his fist into the floor (slamAt), and at fireAt
  //          launches a ground-skimming energy wave (starts at speed0 px/frame, accelerating by accel
  //          per frame up to speed, for at most life frames) that blasts on
  //          contact: a hit knocks the opponent back (dmg), a crouch + back guard takes chip only.
  //          The wave rides on its owner (pw* fields), so rollback snapshots carry it. The body
  //          itself never has a hitbox (su is never reached)
  gsurge: { su: 999, act: 0, rec: 0, hits: 1, reachDash: 9999, projectile: true, ...PROJECTILE_STEP_BACK, slamAt: 48, fireAt: 56, total: 104,
            speed0: 2.4, accel: 0.22, speed: 15, life: 160, dmg: [12, 1.0], dmgTick: [12, 1.0], dmgFinal: [12, 1.0], range: 0, height: 0, chip: 0.25, freeze: 16, launchVx: 14, launchVy: -7,
            name: 'GROUND SURGE!', color: '#ffd36b' },
  //  sblaze: Adheesh's Sovereign Blaze (human chain, 3rd strike a PUNCH) - plants, gathers a fire orb
  //          between his palms (prep -> charge x2), double-palm thrust; the giant fireball leaves his
  //          hands at fireAt and flies across the arena (speed0 -> speed px/frame). Upper/mid-body hit:
  //          heavy launch + sets them alight; any guard (back held) takes chip damage. Rides on the
  //          owner's projectile fields (pw*, pwKind 'sblaze'), like the Ground Surge wave
  sblaze: { su: 999, act: 0, rec: 0, hits: 1, reachDash: 9999, projectile: true, ...PROJECTILE_STEP_BACK,
            prep: 50, c1: 70, c2: 92, thrust: 102, fireAt: 110, recoil: 124, cool: 138, total: 152,
            speed0: 8, accel: 0.55, speed: 19, life: 130, ballX: 82, ballY: 186, boxW: 150, boxH: 170,
            dmg: [40, 2.5], dmgTick: [40, 2.5], dmgFinal: [40, 2.5], range: 0, height: 0, chip: 0.25, freeze: 22,
            launchVx: 24, launchVy: -9,
            name: 'SOVEREIGN BLAZE!', color: '#ffb347' },
  //  snare: Anita's Boot Snare (human chain, 3rd strike a KICK) - 4 chained kicks (front snap, high
  //         kick, chambered high kick, flying kick), one per `tick` landing `hitAt` in after its
  //         chamber pose; every kick that connects or is guarded freezes both fighters 0.2 s (16 sim
  //         frames); the 4th launches them back. Driven by the 'kungfu' engine path
  snare: { su: 6, act: 56, rec: 16, hits: 4, tick: 14, hitAt: 5, drive: 1.5, hold: 165, range: 215, height: 240, top: 255, reachDash: 110,
           dmgTick: [2.5, 0.25], dmgFinal: [8, 0.8], launchVx: 22, launchVy: -8, launch: 50, stop: 0,
           freeze: 16, name: 'BOOT SNARE!', color: '#dfe6c4' },
  //  bloom: Anita's Kangaroo Skyward Bloom (beast chain, 3rd strike a PUNCH) - a rising knee that
  //         launches both of them high (climbVy[0]), a backflip kick, then an overhead kick flurry,
  //         each hit carrying the opponent up with her (5 hits, 0.2 s freeze per hit / guard); the
  //         5th knocks them away, she drops and lands. Driven by the 'ascent' engine path
  bloom: { su: 8, act: 50, rec: 0, hits: 5, tick: 10, hitAt: 3, drive: 2.0, range: 165, height: 310, top: 310, reachDash: 70,
           climbVy: [-13, -4.6, -4.6, -4.6, -5.2], guardVy: -2.3, land: 12,
           dmgTick: [2.5, 0.25], dmgFinal: [8, 0.8], launchVx: 22, launchVy: -3, launch: 50, stop: 0,
           freeze: 16, name: 'SKYWARD BLOOM!', color: '#ffc27a' },
  //  cyclone: Anita's Kangaroo Outback Cyclone (beast chain, 3rd strike a KICK) - springs into an
  //           acrobatic flying kick: 2 spinning kicks and a straight flying kick (3 hits, 0.2 s
  //           freeze per hit / guard); the 3rd blasts them far across the stage. 'ascent' path
  cyclone: { su: 7, act: 30, rec: 0, hits: 3, tick: 10, hitAt: 3, drive: 5.5, hold: 150, range: 200, height: 250, top: 270, reachDash: 90,
             climbVy: [-4.6, -3.2, -3.8], guardVy: -2.0, land: 14,
             dmgTick: [3, 0.3], dmgFinal: [9, 0.9], launchVx: 34, launchVy: -8, launch: 60, stop: 0,
             freeze: 16, name: 'OUTBACK CYCLONE!', color: '#fff1c2' },
  //  ascent: Sunil's Billaa Skyclaw Ascent (beast chain, any 3rd strike) - crouch (su), then 5 rising high
  //          kicks, one per `tick`, each springing him higher (climbVy) and carrying the opponent up;
  //          every connecting / guarded kick freezes both fighters 0.18 s (freeze 14 sim frames). The
  //          5th launches them far; then he drops (descend pose) and recovers on landing (land frames)
  ascent: { su: 8, act: 50, rec: 0, hits: 5, tick: 10, hitAt: 3, drive: 3.2, range: 150, height: 270, top: 290, reachDash: 70,
            climbVy: [-5.2, -5.0, -5.2, -5.4, -5.6], guardVy: -2.3, land: 12,
            dmgTick: [2.5, 0.25], dmgFinal: [8, 0.8], launchVx: 20, launchVy: -9, launch: 50, stop: 0,
            freeze: 14, name: 'SKYCLAW ASCENT!', color: '#b9a3ff' },
  //  kungfu: Beemal's monk 5-hit Kung Fu Combo (beast chain, any 3rd strike) - palm thrust, (wind-up)
  //          spinning backfist, low sweep, (wind-up) rising palm, power-strike finisher. One strike per
  //          `tick`, landing `hitAt` into it (after the wind-up pose); each connecting / guarded strike
  //          freezes both fighters 0.16 s (freeze 13 sim frames); the 5th knocks them far back
  kungfu: { su: 6, act: 70, rec: 16, hits: 5, tick: 14, hitAt: 5, drive: 1.3, range: 165, height: 230, top: 250, reachDash: 110,
            dmgTick: [2.5, 0.25], dmgFinal: [8, 0.8], launchVx: 21, launchVy: -7, launch: 50, stop: 0,
            freeze: 13, name: 'KUNG FU COMBO!', color: '#ffb347' },
  //  beak: Krishna's Rooster Beak Rush (beast chain, any 3rd strike) - wings spread, he flies BACK and
  //        UP to an apex (apex px above the floor, ~2x a fighter's height), hangs while aiming, then
  //        dives at the opponent like a missile: 5 pecking strikes (one per `tick`, 0.2 s freeze each,
  //        hit or guard); the 5th knocks them far back; then brake, descend, recover
  beak: { su: 7, riseT: 24, back: 130, apex: 330, aimT: 9, dive: 17, act: 40, rec: 14, hits: 5, tick: 8, rush: 8.5,
          range: 150, height: 300, top: 280,
          reachDash: 150, dmgTick: [2, 0.25], dmgFinal: [6, 0.6], launchVx: 18, launchVy: -5, launch: 40, stop: 0,
          freeze: 16, name: 'BEAK RUSH!', color: '#ffb347' },
  //  shoryu: Vickey's Rising Dragon uppercut (human chain, 3rd input a punch) - invincible crouch,
  //          one rising hit through the peak that launches the opponent high, vulnerable on the fall
  shoryu: { su: 6, act: 16, rec: 16, hits: 1, tick: 99, leap: -14, drive: 3.2, range: 130, height: 260, top: 260, reachDash: 40,
            dmgTick: [0, 0], dmgFinal: [11, 0.9], launchVx: 4, launchVy: -16, launch: 50, stop: 8,
            name: 'RISING DRAGON!', color: '#ffb02e' },
  //  tornado: Vickey's Black Panther Tornado Claw (beast chain, 3rd input a punch) - coiled wind-up,
  //           a spinning rising climb with a flurry of claw slashes that drags the opponent up, launches
  tornado: { su: 7, act: 18, rec: 12, hits: 3, tick: 5, leap: -12.5, drive: 3.4, range: 128, height: 250, top: 262, reachDash: 70,
             dmgTick: [3, 0.3], dmgFinal: [8, 0.8], launchVx: 6, launchVy: -13, launch: 60, stop: 8,
             freeze: 16,   // 0.2 s fighters-only hold on every connecting claw (hit or guard), like the others
             name: 'TORNADO CLAW!', color: '#d8e6ff' },
  //  hishou: Vickey's Black Panther Soaring Kick (beast chain, 3rd input a kick) - springs off the
  //          floor into a fast diagonal straight-legged flying kick; one heavy hit, big launch
  //          The flying heel lands on the opponent's CHEST and stays planted there for 4 kicks (damage
  //          of the old single hit split across them, 0.2 s freeze each); the 4th launches them
  hishou: { su: 6, act: 30, rec: 12, hits: 4, split: true, tick: 11, hop: -6.2, drive: 12, range: 170, height: 130, top: 190, reachDash: 160,
            freeze: 16, holdStun: 32, tickKb: 1.4,
            dmgTick: [0, 0], dmgFinal: [12, 1.0], launchVx: 32, launchVy: -8, launch: 90, stop: 8,
            name: 'SOARING KICK!', color: '#9fd0ff' },
  //  bbolt: Kedraj's Blood Bolt (human chain, 3rd strike a PUNCH; projectile rule) - the shared step
  //         back, gathers blood between his palms (prep -> thrust), and at fireAt a crimson bolt leaves
  //         his hand at chest height (speed0 -> speed px/frame). Hit: knocks them down; guard: chip.
  //         Rides on the owner's projectile fields (pw*, pwKind 'bbolt')
  bbolt: { su: 999, act: 0, rec: 0, hits: 1, reachDash: 9999, projectile: true, ...PROJECTILE_STEP_BACK,
           prep: 42, thrust: 64, fireAt: 68, recoil: 84, total: 100,
           speed0: 9, accel: 0.5, speed: 17, life: 120, ballX: 96, ballY: 170, boxW: 110, boxH: 92,
           dmg: [16, 1.4], dmgTick: [16, 1.4], dmgFinal: [16, 1.4], range: 0, height: 0, chip: 0.25, freeze: 16,
           launchVx: 18, launchVy: -7,
           name: 'BLOOD BOLT!', color: '#ff2e4c' },
  //  ndive: Kedraj's Night Dive (human chain, 3rd strike a KICK) - coils (su), then flies flat out
  //         at chest height (dash px/frame, at most act frames or until the wall); one heavy hit on
  //         contact launches them; then he lands in a crouched lunge (rec frames)
  ndive: { su: 12, act: 34, rec: 18, hits: 1, dash: 17, range: 150, height: 110, top: 205, reachDash: 0,
           dmgTick: [14, 1.1], dmgFinal: [14, 1.1], launchVx: 26, launchVy: -9, launch: 80, stop: 8,
           freeze: 14, name: 'NIGHT DIVE!', color: '#d0213f' },
  //  mist: Kedraj's Mist Step (X with a quarter of the gauge) - dissolves (vanish frames), is gone
  //        (gone), and re-forms behind the opponent (form). Untouchable throughout; no hitbox
  mist: { su: 0, act: 0, rec: 0, hits: 0, vanish: 16, gone: 14, form: 16, cost: 25, behind: 95,
          name: 'MIST STEP!', color: '#cdbdf0' },
  //  bite: Kedraj's Crimson Bite (X with half the gauge, up close) - a lunge (su frames) that grabs
  //        within reach (unblockable), holds them for `hold` frames biting `ticks` times (each drains
  //        dmgTick and heals him `heal` of it), then shoves them away. A miss whiffs (whiff frames)
  bite: { su: 10, act: 0, rec: 0, hits: 1, reach: 125, lunge: 6, hold: 54, ticks: 3, whiff: 26, cost: 50, heal: 0.6,
          dmgTick: [5, 0.5], dmgFinal: [5, 0.5], launchVx: 16, launchVy: -7,
          name: 'CRIMSON BITE!', color: '#ff2e4c' }
};
// a loaded VFX sprite (assets/sprites/<key>.png) or null
function getFxSprite(key) {
  const e = SPRITE_CACHE[key];
  return e && !e.error && (e.loaded || (e.img.complete && e.img.naturalWidth > 0)) ? e.img : null;
}
// which chain finisher a fighter is performing (human chains pick it per combo; beasts have one)
function finKindOf(f) {
  return f.finKind || f.data.beastFinisher;
}

preloadAllSprites();

function getFighterSprite(id, isBeast, action = '') {
  const key = `${id}_${isBeast ? 'beast' : 'human'}${action}`;
  const entry = SPRITE_CACHE[key];
  if (entry && !entry.error && (entry.loaded || (entry.img.complete && entry.img.naturalWidth > 0))) {
    entry.loaded = true;
    return entry.img;
  }
  return null;
}

// Offscreen scratch canvas for clean hitstun / transform tinting
let tintCanvas = null;
let tintCtx = null;

function getTintedSprite(img, w, h, color, alpha) {
  if (!tintCanvas) {
    tintCanvas = document.createElement('canvas');
    tintCtx = tintCanvas.getContext('2d');
  }
  const cw = Math.max(1, Math.ceil(w));
  const ch = Math.max(1, Math.ceil(h));
  if (tintCanvas.width !== cw || tintCanvas.height !== ch) {
    tintCanvas.width = cw;
    tintCanvas.height = ch;
  }
  tintCtx.clearRect(0, 0, cw, ch);
  tintCtx.globalCompositeOperation = 'source-over';
  tintCtx.drawImage(img, 0, 0, cw, ch);
  tintCtx.globalCompositeOperation = 'source-atop';
  tintCtx.fillStyle = color;
  tintCtx.globalAlpha = alpha;
  tintCtx.fillRect(0, 0, cw, ch);
  tintCtx.globalAlpha = 1;
  tintCtx.globalCompositeOperation = 'source-over';
  return tintCanvas;
}

// Tapered, anatomically shaded limb segment (muscle bulge + rim light + dark ink outline)
function drawShadedLimb(ctx, x1, y1, x2, y2, wStart, wEnd, lightCol, darkCol, outline = '#090a0f') {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const midX = (x1 + x2) * 0.5;
  const midY = (y1 + y2) * 0.5;
  const wMid = (wStart + wEnd) * 0.56;

  ctx.save();
  const grad = ctx.createLinearGradient(
    midX + nx * wMid,
    midY + ny * wMid,
    midX - nx * wMid,
    midY - ny * wMid
  );
  grad.addColorStop(0, lightCol);
  grad.addColorStop(0.55, darkCol);
  grad.addColorStop(1, '#12131a');

  ctx.beginPath();
  ctx.moveTo(x1 + nx * wStart * 0.5, y1 + ny * wStart * 0.5);
  ctx.quadraticCurveTo(midX + nx * wMid * 0.58, midY + ny * wMid * 0.58, x2 + nx * wEnd * 0.5, y2 + ny * wEnd * 0.5);
  ctx.arc(x2, y2, wEnd * 0.5, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
  ctx.quadraticCurveTo(midX - nx * wMid * 0.54, midY - ny * wMid * 0.54, x1 - nx * wStart * 0.5, y1 - ny * wStart * 0.5);
  ctx.arc(x1, y1, wStart * 0.5, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = outline;
  ctx.stroke();
  ctx.restore();
}

function computePose(state, timer, isBeast) {
  const t = timer * 0.095; // Deliberate, grounded breathing & stride cadence
  const pose = {
    bodyY: 0,
    torsoLean: isBeast ? 0.16 : 0.08,
    headTilt: 0,
    frontArmAngle: -0.45,
    frontForearmAngle: -1.15,
    backArmAngle: 0.35,
    backForearmAngle: -1.05,
    frontLegAngle: 0.32,
    frontShinAngle: 0.15,
    backLegAngle: -0.34,
    backShinAngle: 0.22
  };

  switch (state) {
    case 'idle':
      pose.bodyY = Math.sin(t) * 1.8;
      pose.frontArmAngle = -0.42 + Math.sin(t) * 0.05;
      pose.backArmAngle = 0.34 - Math.sin(t) * 0.05;
      break;
    case 'walk':
      pose.bodyY = Math.abs(Math.sin(t * 2.0)) * -3.0;
      pose.torsoLean += 0.08;
      pose.frontLegAngle = Math.sin(t * 2.0) * 0.52;
      pose.backLegAngle = -Math.sin(t * 2.0) * 0.52;
      pose.frontArmAngle = -0.4 - Math.sin(t * 2.0) * 0.32;
      pose.backArmAngle = 0.3 + Math.sin(t * 2.0) * 0.32;
      break;
    case 'crouch':
      pose.bodyY = 26;
      pose.torsoLean = 0.34;
      pose.frontLegAngle = 0.92;
      pose.frontShinAngle = -1.05;
      pose.backLegAngle = -0.52;
      pose.backShinAngle = 0.78;
      pose.frontArmAngle = -0.6;
      break;
    case 'jump':
      pose.bodyY = -4;
      pose.torsoLean = 0.14;
      pose.frontLegAngle = 0.82;
      pose.frontShinAngle = -0.95;
      pose.backLegAngle = -0.38;
      pose.backShinAngle = 0.72;
      pose.frontArmAngle = -0.9;
      pose.backArmAngle = 0.65;
      break;
    case 'block':
      pose.bodyY = 7;
      pose.torsoLean = -0.06;
      pose.frontArmAngle = -1.3;
      pose.frontForearmAngle = -1.35;
      pose.backArmAngle = -1.0;
      pose.backForearmAngle = -1.2;
      pose.frontLegAngle = 0.38;
      pose.backLegAngle = -0.46;
      break;
    case 'punch':
      pose.torsoLean = 0.28;
      pose.frontArmAngle = 0.0;
      pose.frontForearmAngle = 0.05;
      pose.backArmAngle = 0.62;
      pose.frontLegAngle = 0.38;
      pose.backLegAngle = -0.44;
      break;
    case 'kick':
      pose.torsoLean = -0.3;
      pose.bodyY = -3;
      pose.frontLegAngle = -1.38;
      pose.frontShinAngle = 0.05;
      pose.backLegAngle = 0.25;
      pose.frontArmAngle = 0.5;
      pose.backArmAngle = -0.75;
      break;
    case 'hitstun':
      pose.torsoLean = -0.34;
      pose.headTilt = -0.25;
      pose.frontArmAngle = 0.55;
      pose.backArmAngle = 0.85;
      pose.frontLegAngle = 0.2;
      pose.backLegAngle = -0.22;
      break;
    case 'transform':
      pose.bodyY = -5 + Math.sin(t * 3.5) * 2;
      pose.torsoLean = -0.18;
      pose.headTilt = -0.22;
      pose.frontArmAngle = -1.1;
      pose.frontForearmAngle = -0.35;
      pose.backArmAngle = 1.05;
      pose.backForearmAngle = 0.35;
      break;
    case 'ko':
    case 'knockdown':
      pose.bodyY = 52;
      pose.torsoLean = -1.48;
      pose.headTilt = -0.25;
      pose.frontArmAngle = 0.4;
      pose.backArmAngle = -0.5;
      pose.frontLegAngle = 0.2;
      pose.backLegAngle = -0.15;
      break;
    case 'victory':
      pose.bodyY = Math.sin(t * 1.4) * 2 - 2;
      pose.frontArmAngle = -2.1;
      pose.frontForearmAngle = -0.25;
      pose.backArmAngle = 0.52;
      break;
  }
  return pose;
}

function drawFighter(ctx, f, globalTime) {
  drawFighterBody(ctx, f, globalTime);
}

// Baked fire FX atlases (rendered offline from a Three.js port of the "3D Fire VFX Lite" shaders:
// sheer-jet flame shells, pyro cauliflower core, cool smoke, cinders): comet fireball loop,
// pyroclastic blast
const FIRE_FX = {};
[['fireball', 4, 4, 16], ['blast', 7, 2, 14]].forEach(([k, cols, rows, n]) => {
  const img = new Image();
  img.src = `assets/fx/fire_${k}.webp?v=1`;
  FIRE_FX[k] = { img, cols, rows, n };
});
// draw frame `i` of a fire atlas with its bottom-centre (anchor 'bottom') or centre at (x, y)
function drawFireFx(ctx, key, i, x, y, w, h, anchor) {
  const fx = FIRE_FX[key];
  if (!fx || !fx.img.complete || !fx.img.naturalWidth) return false;
  const fw = fx.img.naturalWidth / fx.cols, fh = fx.img.naturalHeight / fx.rows;
  const k = ((i % fx.n) + fx.n) % fx.n;
  const sx = (k % fx.cols) * fw, sy = Math.floor(k / fx.cols) * fh;
  ctx.drawImage(fx.img, sx, sy, fw, fh, x - w / 2, anchor === 'bottom' ? y - h : y - h / 2, w, h);
  return true;
}

function drawFighterBody(ctx, f, globalTime) {
  // Photo-sheet human form (the transform flash keeps the classic human<->beast swap below)
  if (f.state !== 'transform' && (f.isBeast ? f.data.beastSheet : f.data.humanSheet) && drawSheetFighter(ctx, f, globalTime)) return;
  const idleImg =
    getFighterSprite(f.data.id, f.isBeast, '') ||
    getFighterSprite(f.data.id, f.isBeast, '_walk') ||
    getFighterSprite(f.data.id, f.isBeast, '_punch') ||
    getFighterSprite(f.data.id, f.isBeast, '_kick');
  if (idleImg) {
    // Select action sprite during Active & early Recovery phases, or 2-frame Walk stride
    let activeImg = idleImg;
    let customHeightScale = 1.0;
    let hasCustomLowSprite = false;

    if (f.state === 'crouch') {
      const crouchImg = getFighterSprite(f.data.id, f.isBeast, '_crouch');
      if (crouchImg) {
        activeImg = crouchImg;
        customHeightScale = 0.8;
        hasCustomLowSprite = true;
      }
    } else if (f.state === 'punch' && f.stateFrame >= 6 && f.stateFrame < 17) {
      activeImg = getFighterSprite(f.data.id, f.isBeast, '_punch') || idleImg;
    } else if (f.state === 'low_punch') {
      const crouchImg = getFighterSprite(f.data.id, f.isBeast, '_crouch');
      const lowPunchImg = getFighterSprite(f.data.id, f.isBeast, '_low_punch');
      if (f.stateFrame >= 5 && f.stateFrame < 15 && lowPunchImg) {
        activeImg = lowPunchImg;
        customHeightScale = 0.76;
        hasCustomLowSprite = true;
      } else if (crouchImg) {
        activeImg = crouchImg;
        customHeightScale = 0.8;
        hasCustomLowSprite = true;
      } else if (f.stateFrame >= 5 && f.stateFrame < 15) {
        activeImg = getFighterSprite(f.data.id, f.isBeast, '_punch') || idleImg;
      }
    } else if (f.state === 'kick' && f.stateFrame >= 10 && f.stateFrame < 25) {
      activeImg = getFighterSprite(f.data.id, f.isBeast, '_kick') || idleImg;
    } else if (f.state === 'low_kick') {
      const crouchImg = getFighterSprite(f.data.id, f.isBeast, '_crouch');
      const lowKickImg = getFighterSprite(f.data.id, f.isBeast, '_low_kick');
      if (f.stateFrame >= 8 && f.stateFrame < 22 && lowKickImg) {
        activeImg = lowKickImg;
        customHeightScale = 0.66;
        hasCustomLowSprite = true;
      } else if (crouchImg) {
        activeImg = crouchImg;
        customHeightScale = 0.8;
        hasCustomLowSprite = true;
      } else if (f.stateFrame >= 8 && f.stateFrame < 22) {
        activeImg = getFighterSprite(f.data.id, f.isBeast, '_kick') || idleImg;
      }
    } else if (f.state === 'transform') {
      const showHuman =
        f.stateFrame < 36 ||
        (f.stateFrame < 76 && Math.floor(f.stateFrame / 5) % 2 === 0);
      activeImg =
        getFighterSprite(f.data.id, !showHuman, '') ||
        getFighterSprite(f.data.id, f.isBeast, '') ||
        idleImg;
    } else if (f.state === 'walk' && Math.floor((f.walkFrame || 0) / 9) % 2 === 1) {
      activeImg = getFighterSprite(f.data.id, f.isBeast, '_walk') || idleImg;
    } else if (f.state === 'ko' || f.state === 'knockdown') {
      const koImg = getFighterSprite(f.data.id, f.isBeast, '_ko');
      if (koImg) {
        activeImg = koImg;
        const koAspect = (koImg.naturalHeight || 350) / Math.max(1, koImg.naturalWidth || 1300);
        customHeightScale = Math.min(0.48, Math.max(0.24, koAspect * 0.98));
        hasCustomLowSprite = true;
      }
    }
    drawSpriteFighter(ctx, f, activeImg, globalTime, customHeightScale, hasCustomLowSprite);
    return;
  }
  drawVectorFighter(ctx, f, globalTime);
}

// Guard walk support: where a standing sprite's legs part. Scans the alpha from the feet up for the
// gap between the two legs: cx = the column between them (the split line), hip = a little above the
// row where the gap closes (the crotch). Cached per image; null if the legs never part.
const LEG_SPLIT = new WeakMap();
function legSplit(img) {
  if (LEG_SPLIT.has(img)) return LEG_SPLIT.get(img);
  let res = null;
  try {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const c = document.createElement('canvas'); c.width = iw; c.height = ih;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const a = x.getImageData(0, 0, iw, ih).data;
    // lower-body centre (rows 55-85%): the gap between the legs is the one nearest it, not one
    // between toes / claws or under a tail
    let sx = 0, sn = 0;
    for (let y = Math.round(ih * 0.55); y < ih * 0.85; y += 2) for (let i = 0; i < iw; i += 2) if (a[(y * iw + i) * 4 + 3] > 100) { sx += i; sn++; }
    const mid = sn ? sx / sn : iw / 2;
    const gapAt = (y, near, maxD) => {   // transparent run with body on both sides, nearest x = near
      let best = null, bd = 1e9, run = -1, seen = false;
      for (let i = 0; i < iw; i++) {
        const on = a[(y * iw + i) * 4 + 3] > 100;
        if (on) {
          if (run >= 0 && seen && i - run > iw * 0.03) { const d = Math.abs((run + i) / 2 - near); if (d < bd) { bd = d; best = [run, i]; } }
          run = -1; seen = true;
        } else if (run < 0) run = i;
      }
      return best && bd < maxD ? best : null;
    };
    // start at ankle height (above toes / claws), on the gap nearest the lower-body centre, then
    // follow that same gap up row by row until the legs join (a tail beside a leg is not followed)
    let y = Math.round(ih * 0.82), g = gapAt(y, mid, iw * 0.22);
    if (!g) { y = Math.round(ih * 0.9); g = gapAt(y, mid, iw * 0.22); }
    if (g) {
      while (y > ih * 0.35) { const n = gapAt(y - 2, (g[0] + g[1]) / 2, iw); if (!n || n[0] >= g[1] || n[1] <= g[0]) break; g = n; y -= 2; }   // same gap = overlaps the one below
      res = { cx: Math.round((g[0] + g[1]) / 2), hip: Math.max(0, Math.round(y - ih * 0.06)) };
    }
  } catch (e) { res = null; }
  LEG_SPLIT.set(img, res);
  return res;
}

function drawSpriteFighter(
  ctx,
  f,
  img,
  globalTime,
  customHeightScale = 1.0,
  hasCustomLowSprite = false,
  fx = null
) {
  const data = f.data;
  const pal = data.palette;
  const isBeast = f.isBeast;
  const t = (globalTime + f.animOffset) * 0.1;

  // Normalize rendered height (Adheesh Elephant ~20% taller; data.beastScale overrides per fighter)
  let sizeMult = data.stats.scale * (isBeast ? 1.06 : 1.0);
  if (data.id === 'adheesh' && isBeast) sizeMult = 1.2;
  else if (isBeast && data.beastScale) sizeMult = data.stats.scale * data.beastScale;

  const targetH = 260 * sizeMult * customHeightScale;
  const aspect = (img.naturalWidth || 100) / (img.naturalHeight || 100);
  const drawH = targetH;
  const drawW = targetH * aspect;

  // Ground cast shadow (stays anchored on the wooden floor at y=488 even during jumps)
  const heightAboveFloor = Math.max(0, 488 - f.y);
  // a hovering fighter (the Bee) casts a smaller, fainter shadow, so the gap under her reads as flight
  const shadowScale = Math.max(0.45, 1 - (heightAboveFloor + ((fx && fx.hover) || 0) * 2.2) / 260);
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.save();
  if (f.__noGroundShadow) ctx.globalAlpha = 0;
  ctx.translate(0, heightAboveFloor);
  ctx.fillStyle = `rgba(0, 0, 0, ${(0.58 * shadowScale).toFixed(2)})`;
  ctx.beginPath();
  const shadowW = (f.state === 'ko' || f.state === 'knockdown' ? (hasCustomLowSprite ? 118 : 78) : 50 * sizeMult) * shadowScale;
  ctx.ellipse(0, 3, shadowW, 10 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (fx && fx.beeAir) {
    ctx.save(); ctx.translate(0, heightAboveFloor);
    if (fx.flapGust) drawFlapGust(ctx, fx.hover, heightAboveFloor, fx.beeAir, fx.flapGust);
    else drawBeeDownwash(ctx, fx.hover, fx.beeAir, globalTime);
    ctx.restore();
  }

  // Ganesha subtle warm spiritual aura in Beast form (skip expensive radial gradient on mobile)
  if (isBeast && data.id === 'dinesh') {
    const auraR = 84 + Math.sin(globalTime * 0.1) * 5;
    if (window.innerWidth <= 900) {
      ctx.fillStyle = 'rgba(201, 158, 56, 0.14)';
    } else {
      const grad = ctx.createRadialGradient(0, -drawH * 0.52, 12, 0, -drawH * 0.52, auraR);
      grad.addColorStop(0, 'rgba(201, 158, 56, 0.32)');
      grad.addColorStop(1, 'rgba(166, 94, 30, 0)');
      ctx.fillStyle = grad;
    }
    ctx.beginPath();
    ctx.arc(0, -drawH * 0.52, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Flip horizontally when facing left (-1)
  ctx.scale(f.facing, 1);

  // Clean 3-phase Street Fighter animation transforms (no overlapping legacy vector limbs)
  let offsetX = 0;
  let offsetY = 0;
  let rot = 0;
  let sx = 1;
  let sy = 1;
  let spriteAlpha = 1;
  let skewX = 0;   // pivots at the feet (y = 0), so boots stay planted while the body/coat sways

  const deg = Math.PI / 180;
  const punchStartup = 6;
  const punchActive = 6;
  const punchRecovery = 10;
  const kickStartup = 10;
  const kickActive = 8;
  const kickRecovery = 14;

  if (fx) {
    offsetX = fx.offsetX || 0; offsetY = fx.offsetY || 0; rot = fx.rot || 0;
    if (fx.anchorDrop) offsetY += (fx.anchorDrop * drawH) / (img.naturalHeight || 1);   // image px -> screen
    sx = fx.sx || 1; sy = fx.sy || 1; spriteAlpha = fx.alpha == null ? 1 : fx.alpha;
    skewX = fx.skewX || 0;
  } else switch (f.state) {
    case 'idle':
      sy = 1 + Math.sin(t) * 0.022;
      sx = 1 - Math.sin(t) * 0.012;
      break;
    case 'walk': {
      const isStep = Math.floor((f.walkFrame || 0) / 9) % 2 === 1;
      offsetY = isStep ? -3 : 0;
      const walkingForward = f.vx * f.facing >= 0;
      rot = (walkingForward ? 3 : -2) * deg;
      break;
    }
    case 'crouch':
      if (!hasCustomLowSprite) {
        sy = 0.76;
        sx = 1.08;
        offsetY = 4;
      }
      break;
    case 'jump':
      sy = 1.04;
      sx = 0.96;
      rot = 2.5 * deg;
      break;
    case 'punch':
    case 'low_punch': {
      const isLow = f.state === 'low_punch';
      const su = isLow ? 5 : punchStartup;
      const act = isLow ? 5 : punchActive;
      const rec = isLow ? 8 : punchRecovery;
      const fr = f.stateFrame;
      if (fr < su) {
        const p = fr / su;
        offsetX = -5 * p;
        rot = -3 * deg * p;
      } else if (fr < su + act) {
        offsetX = 12;
        rot = (isLow ? 4 : 2) * deg;
      } else {
        const p = Math.min(1, (fr - su - act) / rec);
        offsetX = 12 * (1 - p);
        rot = (isLow ? 4 : 2) * deg * (1 - p);
      }
      if (isLow && !hasCustomLowSprite) {
        sy *= 0.78;
        sx *= 1.08;
        offsetY += 4;
      }
      break;
    }
    case 'kick':
    case 'low_kick': {
      const isLow = f.state === 'low_kick';
      const su = isLow ? 8 : kickStartup;
      const act = isLow ? 8 : kickActive;
      const rec = isLow ? 13 : kickRecovery;
      const fr = f.stateFrame;
      if (fr < su) {
        const p = fr / su;
        offsetX = -5 * p;
        rot = -4 * deg * p;
        sy = 1 - 0.04 * p;
      } else if (fr < su + act) {
        offsetX = 12;
        rot = (isLow ? 6 : -2) * deg;
      } else {
        const p = Math.min(1, (fr - su - act) / rec);
        offsetX = 12 * (1 - p);
        rot = (isLow ? 6 : -2) * deg * (1 - p);
      }
      if (isLow && !hasCustomLowSprite) {
        sy *= 0.72;
        sx *= 1.12;
        offsetY += 6;
      }
      break;
    }
    case 'block': {
      const recoil = f.blockRecoil ? f.blockRecoil * 1.1 : 0;
      offsetX = -recoil;
      rot = -4 * deg;
      sx = 0.97;
      sy = 0.97;
      break;
    }
    case 'hitstun':
      offsetX = Math.sin(globalTime * 2.2) * 5 - 5;
      rot = -8 * deg;
      break;
    case 'transform':
      sy = 1.03 + Math.sin(f.stateFrame * 0.14) * 0.05;
      sx = 1.02 + Math.cos(f.stateFrame * 0.14) * 0.03;
      break;
    case 'ko':
    case 'knockdown':
      if (hasCustomLowSprite) {
        rot = 0;
        offsetX = 0;
        offsetY = 6;
        spriteAlpha = f.state === 'ko' ? 0.94 : 1;
      } else {
        rot = -Math.PI / 2;
        offsetY = -14;
        offsetX = drawH * 0.5;
        spriteAlpha = f.state === 'ko' ? 0.82 : 1;
      }
      break;
    case 'victory':
      sy = 1 + Math.sin(t * 1.4) * 0.025;
      break;
  }

  const bee = fx && fx.wings;
  // afterimages (Bee drill, beast finishers): tinted copies along the recent path, behind the sprite
  const trail = fx && fx.trail && fx.trail.pts;
  if (trail && trail.length > 2) {
    const ghost = getTintedSprite(img, drawW, drawH, fx.trail.color, 0.55);
    for (let i = trail.length - 1; i >= 2; i -= 2) {
      const g = trail[i];
      ctx.save();
      ctx.globalAlpha = 0.32 * (1 - i / trail.length);
      ctx.translate((g.x - f.x) * f.facing + offsetX, g.y - f.y + offsetY);
      ctx.rotate(rot);
      ctx.drawImage(ghost, -drawW / 2, -drawH, drawW, drawH);
      ctx.restore();
    }
  }

  ctx.save();
  ctx.globalAlpha = spriteAlpha;
  ctx.translate(offsetX, offsetY);
  const pivot = fx && fx.pivotY ? drawH * fx.pivotY : 0;
  if (pivot) ctx.translate(0, -pivot);
  ctx.rotate(rot);
  if (pivot) ctx.translate(0, pivot);
  ctx.scale(sx, sy);
  if (skewX) ctx.transform(1, 0, skewX, 1, 0, 0);

  if (fx && fx.wind) drawSoftWind(ctx, drawW, drawH, fx.wind, globalTime);
  if (fx && fx.whirl) drawWhirl(ctx, drawW, drawH, fx.whirl, false);
  if (fx && fx.beeAir) drawBeeWake(ctx, drawW, drawH, fx.beeAir, globalTime);

  // Bee wings: two pairs of clearly visible veined wings beating behind her back (~7 beats/s at rest,
  // faster in the Drill Talon), each with a faint smear trailing the stroke
  if (bee) {
    const ph = globalTime * 0.75 * bee.rate;
    const wx = -drawW * 0.14;
    const wy = -drawH * 0.62;
    const drawWing = (len, wid, ang, a) => {
      ctx.save();
      ctx.rotate(ang);
      const g = ctx.createLinearGradient(0, 0, -len, 0);
      g.addColorStop(0, `rgba(255, 246, 214, ${(0.85 * a).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(226, 240, 255, ${(0.6 * a).toFixed(3)})`);
      g.addColorStop(1, `rgba(190, 220, 255, ${(0.4 * a).toFixed(3)})`);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-len * 0.3, -wid * 1.15, -len * 0.95, -wid * 0.95, -len, 0);
      ctx.bezierCurveTo(-len * 0.9, wid * 0.7, -len * 0.3, wid * 0.55, 0, 0);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.85 * a).toFixed(3)})`;
      ctx.stroke();
      // veins
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = `rgba(120, 95, 40, ${(0.45 * a).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.quadraticCurveTo(-len * 0.5, -wid * 0.45, -len * 0.93, -wid * 0.15);
      ctx.moveTo(-len * 0.25, -wid * 0.2); ctx.quadraticCurveTo(-len * 0.45, -wid * 0.85, -len * 0.7, -wid * 0.75);
      ctx.moveTo(-len * 0.3, 0.05 * wid); ctx.quadraticCurveTo(-len * 0.6, wid * 0.35, -len * 0.85, wid * 0.3);
      ctx.stroke();
      // sheen
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.12 * a).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(-len * 0.45, -wid * 0.3, len * 0.25, wid * 0.18, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    ctx.save();
    ctx.translate(wx, wy);
    const L = drawH * 0.36, Wd = drawH * 0.1;
    // a stroke sweeps the wings from raised (-1.25 rad) to lowered (+0.15 rad)
    const angAt = (p) => -0.55 + Math.sin(p) * 0.7;
    for (const [len, wid, lag, base] of [[L * 0.78, Wd * 0.8, 0.5, 0.35], [L, Wd, 0, 0]]) {   // hind wing, then fore wing
      for (let s = 2; s >= 1; s--) drawWing(len, wid, angAt(ph - lag - s * 0.28) + base, 0.16 / s);   // motion smear
      drawWing(len, wid, angAt(ph - lag) + base, 1);
    }
    ctx.restore();
  }

  // Draw base sprite anchored at bottom-center (prefer pre-decoded ImageBitmap for zero-hitch blits)
  const drawableImg = SPRITE_BITMAPS.get(img) || img;
  if (fx && fx.wingRig && fx.wingRig.L && fx.wingRig.R) {
    // Falcon wings, behind the body: each layer is the full frame, rotated about its shoulder root
    // (positive angle = raised; on the upstroke the span shortens toward the root: the half-folded wing)
    const wr = fx.wingRig;
    for (const [layer, p, sgn, ang, fold] of [[wr.L, wr.pL, 1, wr.angL, wr.foldL], [wr.R, wr.pR, -1, wr.angR, wr.foldR]]) {
      const px = -drawW / 2 + p[0] * drawW, py = -drawH + p[1] * drawH;
      ctx.save();
      ctx.translate(px, py); ctx.rotate(sgn * ang); ctx.scale(1 - fold, 1 - fold * 0.35); ctx.translate(-px, -py);
      ctx.drawImage(SPRITE_BITMAPS.get(layer) || layer, -drawW / 2, -drawH, drawW, drawH);
      ctx.restore();
    }
    drawWingWash(ctx, drawW, drawH, wr, fx.beeAir);
  }
  const lg = fx && fx.legs ? legSplit(img) : null;
  if (lg) {
    // Guard walk: the body above the hips is drawn as is; below, the front and back legs are drawn
    // in thin rows that scissor apart / together with the stride (offset grows from the hip to the
    // foot), the leg swinging forward lifting a little
    const iw = img.naturalWidth, ih = img.naturalHeight, k = drawW / iw, kh = drawH / ih;
    const s = Math.sin(fx.legs.ph), c = Math.cos(fx.legs.ph), A = iw * 0.085 * fx.legs.amp, Lf = ih * 0.03 * fx.legs.amp;
    // legsCx: a fixed split column (fraction of width) where the auto gap would cut through a tail
    const y0 = lg.hip, cx = fx.legs.cx ? Math.round(iw * fx.legs.cx) : lg.cx;
    ctx.drawImage(drawableImg, 0, 0, iw, y0, -drawW / 2, -drawH, drawW, y0 * kh);
    const rows = 6;
    for (let y = y0; y < ih; y += rows) {
      const h = Math.min(rows, ih - y), t = (y + h / 2 - y0) / (ih - y0), tt = t * t * (3 - 2 * t);
      const fdx = s * A * tt, bdx = -s * A * tt;
      const fdy = -Math.max(0, c) * Lf * tt, bdy = -Math.max(0, -c) * Lf * tt;
      const yy = -drawH + y * kh;
      ctx.drawImage(drawableImg, 0, y, cx, h, -drawW / 2 + bdx * k, yy + bdy * kh, cx * k + 0.5, h * kh + 0.6);
      ctx.drawImage(drawableImg, cx, y, iw - cx, h, -drawW / 2 + (cx + fdx) * k, yy + fdy * kh, (iw - cx) * k + 0.5, h * kh + 0.6);
    }
  } else if (fx && fx.tail) {
    // Tail ripple: the rear ~22% of the image (where only the tail reaches) is drawn as thin
    // columns, each lifted by a travelling sine wave that grows toward the tip
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const edge = Math.round(iw * 0.22);
    const k = drawW / iw;
    ctx.drawImage(drawableImg, edge, 0, iw - edge, ih, -drawW / 2 + edge * k, -drawH, drawW - edge * k, drawH);
    const step = 4;
    for (let x = 0; x < edge; x += step) {
      const tip = 1 - x / edge;                       // 1 at the tip, 0 at the hip
      const dy = Math.sin(fx.tail.phase - tip * 3.2) * fx.tail.amp * tip * tip;
      const sw = Math.min(step, edge - x);
      ctx.drawImage(drawableImg, x, 0, sw, ih, -drawW / 2 + x * k, -drawH + dy, sw * k + 0.6, drawH);
    }
  } else {
    ctx.drawImage(drawableImg, -drawW / 2, -drawH, drawW, drawH);
  }
  if (fx && fx.whirl) drawWhirl(ctx, drawW, drawH, fx.whirl, true);
  if (fx && fx.flipArc) drawFlipArc(ctx, drawW, drawH, fx.flipArc);

  // Drill Talon energy: rapidly spinning golden rings + sparks around the talons
  if (bee && bee.drill) {
    const tx = drawW * 0.3;
    const ty = -drawH * 0.18;
    const spin = globalTime * 1.4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(tx, ty);
    ctx.rotate(0.65);
    for (let k = 0; k < 4; k++) {
      const r = drawH * (0.07 + k * 0.035) * (1 + Math.sin(spin * 2 + k) * 0.12);
      ctx.strokeStyle = `rgba(255, ${190 + k * 15}, 60, ${(0.55 - k * 0.11).toFixed(2)})`;
      ctx.lineWidth = 3 - k * 0.5;
      ctx.beginPath();
      ctx.ellipse(-k * drawH * 0.06, 0, r * 0.45, r, 0, spin + k, spin + k + Math.PI * 1.4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 236, 140, 0.9)';
    for (let k = 0; k < 5; k++) {
      const a = spin * 3 + k * 1.26;
      ctx.fillRect(Math.cos(a) * drawH * 0.06 - 1.5, Math.sin(a) * drawH * 0.12 - 1.5, 3, 3);
    }
    ctx.restore();
  }

  // Hitstun red/dark flash or Beast Transform white flash
  if (f.hitFlash > 0) {
    const tinted = getTintedSprite(img, drawW, drawH, f.hitFlash % 2 === 0 ? '#ff2e4c' : '#550912', 0.6);
    ctx.drawImage(tinted, -drawW / 2, -drawH, drawW, drawH);
  } else if (fx && fx.tint) {
    const tinted = getTintedSprite(img, drawW, drawH, fx.tint, fx.tintAlpha || 0.4);
    ctx.drawImage(tinted, -drawW / 2, -drawH, drawW, drawH);
  } else if (f.state === 'transform' && f.stateFrame < 100) {
    const flashPeak = 1 - Math.abs(f.stateFrame - 50) / 50;
    const tinted = getTintedSprite(img, drawW, drawH, '#ffffff', Math.max(0.12, 0.72 * flashPeak));
    ctx.drawImage(tinted, -drawW / 2, -drawH, drawW, drawH);
  }
  ctx.restore();

  // (block feedback is the silver guard-dust burst spawned on impact - no shield arc)

  ctx.restore();
}

// Sheet controller: picks the key pose for the fighter's state and layers the game-feel on top
// (breathing, walk bob, attack anticipation/snap/recovery, jump tilt + landing squash, block
// recoil jitter, knockback arc with red flashes, KO ground bounce). Returns false if the sheet
// hasn't loaded yet so the caller can fall back to the classic sprites.
function drawSheetFighter(ctx, f, globalTime) {
  const id = f.data.id;
  const beast = !!f.isBeast;
  const pose = (suffix) => getFighterSprite(id, beast, suffix);
  const idle = pose('');
  if (!idle) return false;
  const deg = Math.PI / 180;
  const now = performance.now();
  const airborne = f.y < SHEET_FLOOR_Y;
  const t = (globalTime + f.animOffset) * 0.1;
  let img = idle;
  let offsetX = 0, offsetY = 0, rot = 0, sx = 1, sy = 1, alpha = 1, tint = null, tintAlpha = 0;
  let skewX = 0;
  let lowSprite = false;
  let pivotY = 0;          // rotate about a point this far up the body (0 = the feet)
  let ghosts = false;      // golden afterimages along the recent path
  let whirl = null;        // Hurricane Kick hip whirlwind ring { ph, a, y }
  let flipArc = null;      // somersault wind wisps trailing the feet round the flip { th, a }
  let wind = null;         // soft airstream streaks trailing behind the body: { y0, y1, back, k }
  let drill = false;       // spinning drill-energy at the talons
  let wingRate = 1;        // Bee wing-buzz speed
  let beeHover = 0;        // Bee hover height (drawn only)
  let anchorDrop = 0;      // centre-of-mass anchored frames: drop them this many image px (see BEAST_FINISHERS.moonflip)
  const hoverForm = beast && (f.data.drillTalon || f.data.hoverBeast);   // flies off the floor (Bee, Falcon)
  // hoverBeast: like the Bee - one still body pose, the wings beating smoothly: the hover frame split into
  // a body and two wing layers (_rig_body / _rig_wingL / _rig_wingR) that swing about their shoulder
  // roots (data.wingRig pivots); a quicker beat when moving / airborne
  let wingBeat = null;
  const flap = (fast) => {
    const body = f.data.wingRig && pose('_rig_body');
    if (!body) return idle;
    wingBeat = { rate: fast ? 1.35 : 1 };
    return body;
  };
  let legs = null;         // guard walk: idle pose held, only the legs stride ({ ph, amp })
  let taFx = null;         // Tiger Ascent (Munna's SUPER): energy / fire / afterimage effects
  const coat = f.data.sheetCoat === true ? 1 : Number(f.data.sheetCoat) || 0;   // sway strength

  // landing squash (render-side: notices the air -> ground edge)
  if (airborne) f.__sheetAir = true;
  else if (f.__sheetAir) { f.__sheetAir = false; f.__sheetLandAt = now; }
  const sinceLand = (now - (f.__sheetLandAt || -1e9)) / 1000;

  // Attack phase helper: 0 startup (wind-up), 1 active (snap), 2 recovery
  const phaseOf = (kind) => {
    const [su, act, rec] = SHEET_ATTACK[kind];
    const fr = f.stateFrame || 0;
    if (fr < su) return { ph: 0, p: fr / su };
    if (fr < su + act) return { ph: 1, p: (fr - su) / act };
    return { ph: 2, p: Math.min(1, (fr - su - act) / rec) };
  };

  switch (f.state) {
    case 'idle':
    case 'victory':
      if (beast && f.data.hoverBeast) img = flap(false);
      else if (f.state === 'victory') img = pose('_win') || idle;
      sy = 1 + Math.sin(t) * 0.025;            // breathing: ~2.5% squash/stretch
      sx = 1 - Math.sin(t) * 0.012;
      if (coat) skewX = Math.sin(t * 0.7) * 0.008 * coat;   // coat hangs, barely stirring
      break;

    case 'walk': {
      const back = f.vx * f.facing < -0.01;
      if (hoverForm) {
        // the Bee / Falcon doesn't walk: she hovers and glides, tipped into the direction she's flying
        img = f.data.hoverBeast ? flap(true) : idle;
        // Falcon: a soft airstream trailing her body and wings while she flies across
        if (f.data.hoverBeast && !back) wind = { y0: 0.18, y1: 0.85, back: 0.24, k: 0.8 };
        rot = (f.sidewalking ? 2 : back ? -5 : 6) * deg;
        wingRate = 1.35;
        break;
      }
      const wc = beast ? f.data.beastWalkCycle : f.data.walkCycle;
      if (wc) {
        // full stride cycle, advanced by the distance actually covered so the feet never skate
        // (sidewalking round the arena has no x travel: it strides at the plain walk pace)
        const resumed = now - (f.__wT || 0) > 150;   // just started walking: no stale travel
        const dt = resumed ? 0 : Math.min(0.1, (now - f.__wT) / 1000);
        f.__wT = now;
        const dx = resumed ? 0 : Math.abs(f.x - f.__wX);
        f.__wX = f.x;
        const travel = f.sidewalking && dx < 0.5 ? dt * 300 : Math.min(dx, 40);
        f.__wPh = ((f.__wPh || 0) + travel / wc.dist) % 1;
        let k;
        if (wc.steps) {
          // uneven frames: each frame holds for its share of the stride (how far the planted foot
          // moves to the next pose), so a big leg swing isn't rushed and a landing isn't dragged out
          if (!wc.__marks) { const tot = wc.steps.reduce((s, v) => s + v, 0); let c = 0; wc.__marks = wc.steps.map((v) => (c += v) / tot); }
          const p = back ? 1 - f.__wPh : f.__wPh;
          k = wc.__marks.findIndex((m) => p < m);
          if (k < 0) k = wc.frames - 1;
        } else {
          k = Math.floor(f.__wPh * wc.frames) % wc.frames;
          if (back) k = wc.frames - 1 - k;
        }
        img = pose('_walk' + String(k + 1).padStart(2, '0')) || pose(back ? '_walk_back' : '_walk') || idle;
        f.__cycleWalk = true;   // the filmed tail already sways: no procedural tail ripple
        break;
      }
      const wf = f.walkFrame || 0;
      const step = Math.floor(wf / 9) % 2 === 1;
      const speedK = Math.min(1, Math.abs(f.vx) / 3 + (f.sidewalking ? 0.6 : 0));
      const ph = (wf * Math.PI) / 9;               // one bob per step, synced to the stride
      // guardWalk per form: true = both directions, 'fwd' = forward only (its walk-back pose already
      // keeps the guard up)
      const gwv = f.data.guardWalk && f.data.guardWalk[beast ? 'beast' : 'human'];
      const gw = gwv === true || (gwv === 'fwd' && !back);
      if (gw) {
        // guard walk: the idle guard pose throughout (no arms-down walk pose flipping in and out,
        // which read as bicep curls); only the legs stride, drawn by drawSpriteFighter
        img = idle;
        legs = { ph: back ? -ph : ph, amp: speedK, cx: f.data.legsCx && f.data.legsCx[beast ? 'beast' : 'human'] };
      } else img = step ? (pose(back ? '_walk_back' : '_walk') || idle) : idle;
      offsetY = -Math.abs(Math.sin(ph)) * 4 * speedK;
      rot = ((back ? -3.5 : 4) + Math.sin(ph) * 1.2) * deg * speedK;   // lean into the direction of travel
      // coat tails swing with the stride and trail the direction of travel (~±4 deg of shear)
      if (coat) skewX = (Math.sin(ph) * 0.05 + (back ? 0.025 : -0.025)) * speedK * coat;
      break;
    }

    case 'crouch':
      img = pose('_block_low') || idle;
      lowSprite = true;
      sy = 1 + Math.sin(t) * 0.015;
      break;

    case 'block': {
      img = f.holdingDown ? pose('_block_low') || idle : pose('_block') || idle;
      lowSprite = !!f.holdingDown;
      const rc = f.blockRecoil || 0;               // 8 -> 0 sim frames after absorbing a hit
      offsetX = -rc * 1.3 + (rc > 0 ? Math.sin(globalTime * 3.3) * rc * 0.55 : 0);   // push-back + jitter
      rot = -2.5 * deg;
      sx = 0.985; sy = 0.985;
      break;
    }

    case 'jump': {
      img = beast && f.data.hoverBeast ? flap(true) : pose('_jump') || idle;
      // nose up on the way up, tipping forward on the way down
      rot = Math.max(-5, Math.min(6, (f.vy || 0) * 0.45)) * deg;
      sy = 1.03; sx = 0.97;
      if (coat) {
        // coat billows: flares wider as he falls, trails behind his horizontal drift
        const fall = Math.max(0, Math.min(1, ((f.vy || 0) + 4) / 12));
        sx = 0.97 + 0.05 * fall * coat;
        skewX = (-Math.max(-0.07, Math.min(0.07, (f.vx || 0) * f.facing * 0.012)) + Math.sin(globalTime * 0.35) * 0.012) * coat;
      }
      break;
    }

    case 'punch':
    case 'kick':
    case 'low_punch':
    case 'low_kick': {
      const kind = f.state;
      const isLow = kind === 'low_punch' || kind === 'low_kick';
      const isKick = kind === 'kick' || kind === 'low_kick';
      const { ph, p } = phaseOf(kind);
      // beast chain fighters: 2nd chained strike uses strike_2, an opening punch uses strike_1
      const chain = beast && f.data.beastFinisher && !airborne && !isLow;
      const chainPose = chain && !isKick ? (f.chainStep === 2 ? pose('_strike2') : pose('_strike1')) : null;   // kicks keep the kick pose
      // a 2nd chained kick can have its own pose (_kick2: Ayasha's roundhouse after the snap kick)
      const kick2 = isKick && !isLow && !airborne && f.chainStep === 2 ? pose('_kick2') : null;
      const strike = airborne
        ? pose(isKick ? '_jump_kick' : '_jump_punch') || pose(isKick ? '_kick' : '_punch')
        : chainPose || kick2 || pose(isLow ? (isKick ? '_low_kick' : '_low_punch') : isKick ? '_kick' : '_punch');
      const rest = airborne ? pose('_jump') || idle : isLow ? pose('_block_low') || idle : idle;
      lowSprite = isLow && !airborne;
      const lunge = isKick ? 14 : 12;
      if (ph === 0) {
        // Startup: anticipation - draw back and coil
        img = rest;
        offsetX = -6 * p;
        rot = (isKick ? -4 : -3) * deg * p;
        sy = 1 - 0.03 * p;
      } else if (ph === 1) {
        // Active: abrupt snap forward (the engine adds hit-stop + shake when it connects)
        img = strike || rest;
        offsetX = lunge;
        rot = (isLow ? 3 : isKick ? -2 : 2) * deg;
        sx = 1.02;
      } else {
        // Recovery: hold the strike briefly, then ease back to guard
        img = p < 0.6 ? strike || rest : rest;
        offsetX = lunge * (1 - p);
        rot = (isLow ? 3 : isKick ? -2 : 2) * deg * (1 - p);
      }
      if (airborne) rot += Math.max(-4, Math.min(4, (f.vy || 0) * 0.3)) * deg;
      break;
    }

    case 'hitstun': {
      img = pose('_hit') || idle;
      // short parabolic hop backwards (the engine supplies the push; this sells the arc)
      const k = Math.max(0, Math.min(1, 1 - (f.hitstunFrames || 0) / 16));
      offsetY = -Math.sin(k * Math.PI) * 7;
      offsetX = -4 - Math.sin(k * Math.PI) * 3;
      rot = (-7 + k * 4) * deg;
      break;
    }

    case 'knockdown':
    case 'ko': {
      const kof = beast && f.data.hoverBeast;   // Falcon: her own fall / impact / bounce / settle / dead frames
      if (airborne && kof) {
        const vy = f.vy || 0;
        img = vy < -2 ? pose('_kof1') : f.y > SHEET_FLOOR_Y - 70 && vy > 0 ? pose('_kof3') : pose('_kof2');
        img = img || idle;
        if (Math.floor(globalTime / 4) % 2 === 0) { tint = '#ff2e4c'; tintAlpha = 0.3; }
        f.__sheetKoLand = 0;
      } else if (kof) {
        if (!f.__sheetKoLand) f.__sheetKoLand = now;
        const s = (now - f.__sheetKoLand) / 1000;
        img = s < 0.1 ? pose('_koi') : s < 0.26 ? pose('_kob') : s < 0.5 || f.state !== 'ko' ? pose('_kos') : s < 1.1 ? pose('_kod1') : pose('_kod2');
        img = img || pose('_ko') || idle;
        lowSprite = true;
        offsetY = s >= 0.1 && s < 0.26 ? -Math.sin(((s - 0.1) / 0.16) * Math.PI) * 9 : 0;   // the bounce
        alpha = f.state === 'ko' ? 0.96 : 1;
      } else if (airborne) {
        // launched: knockback pose (or a dedicated falling pose) tumbling back along the arc, flashing red
        img = pose('_fall') || pose('_hit') || idle;
        rot = -(10 + Math.min(32, Math.abs(f.vy || 0) * 3.2)) * deg;
        if (Math.floor(globalTime / 4) % 2 === 0) { tint = '#ff2e4c'; tintAlpha = 0.38; }
        f.__sheetKoLand = 0;
      } else {
        // flat on the floor line, with a small bounce on impact
        img = pose('_ko') || idle;
        lowSprite = true;
        if (!f.__sheetKoLand) f.__sheetKoLand = now;
        const s = (now - f.__sheetKoLand) / 1000;
        offsetY = 2 - (s < 0.55 ? Math.abs(Math.sin(s * Math.PI / 0.2)) * 10 * Math.exp(-s * 6) : 0);
        alpha = f.state === 'ko' ? 0.96 : 1;
      }
      break;
    }

    // ---- Beast chain finishers ----
    case 'finisher': {
      const kindF = finKindOf(f);
      const cfg = BEAST_FINISHERS[kindF] || BEAST_FINISHERS.kick;
      const fr = f.stateFrame || 0;
      const special = pose('_special') || pose('_kick') || idle;
      const vp = (n, fb) => pose(n) || fb || idle;   // Kedraj's poses (fallback while loading)
      if (kindF === 'bbolt') {
        // Blood Bolt: step back drawing the hand back -> gather the blood between the palms -> thrust
        // (the bolt leaves the hand at fireAt) -> hold, then ease back to guard
        if (fr < cfg.prep) img = vp('_bb1');
        else if (fr < cfg.thrust) { img = vp('_bb2'); sy = 1 + 0.012 * Math.sin(fr * 0.9); }
        else if (fr < cfg.recoil) { img = vp('_bb3'); offsetX = 8; }
        else img = fr < cfg.total - 8 ? vp('_bb4') : idle;
      } else if (kindF === 'ndive') {
        // Night Dive: coil low -> fly horizontally cape-first at chest height (afterimages) -> claws
        // out on contact -> land in a crouched lunge
        const ph = f.zPhase;
        if (ph === 'coil') { img = vp('_nd1'); sy = 1 - 0.03 * Math.min(1, (f.zT || 0) / 8); }
        else if (ph === 'fly' || ph === 'hit') {
          img = ph === 'hit' ? vp('_nd3', pose('_nd2')) : vp('_nd2');
          offsetY = -118;   // the body skims at chest height (the hitbox rides there too)
          ghosts = true;
          wind = { y0: 0.2, y1: 0.8, back: 0.3, k: 1 };
        } else img = vp('_nd4');
      } else if (kindF === 'mist') {
        // Mist Step: wraps in the coat and dissolves, gone, then re-forms (alpha fades)
        const ph = f.zPhase, k = (f.zT || 0) / (cfg[ph] || 1);
        if (ph === 'vanish') { img = vp('_ms1'); alpha = Math.max(0, 1 - k); tint = '#b9a7d6'; tintAlpha = 0.5 * k; }
        else if (ph === 'gone') { img = vp('_ms1'); alpha = 0; }
        else { img = vp('_ms2'); alpha = Math.min(1, k * 1.2); tint = '#b9a7d6'; tintAlpha = 0.5 * (1 - k); }
      } else if (kindF === 'bite') {
        // Crimson Bite: lunge with both hands reaching -> holds them and bites -> shoves them away
        const ph = f.zPhase;
        img = ph === 'hold' ? vp('_bt2') : ph === 'shove' ? vp('_bt3', pose('_kick')) : vp('_bt1');
        if (ph === 'lunge') offsetX = 6;
      } else if (kindF === 'saxe') {
        // Somersault Axe: hop back -> tuck -> roll (inverted) -> apex (inverted, leg out) -> heel sweeping
        // down on the fall -> slam on touchdown -> step out -> guard; wind wisps trail the feet round the flip
        const sp = (n) => pose('_saxe_' + n) || special;
        const t = fr - cfg.su;
        if (fr < cfg.su) img = sp('hop');
        else if (!f.finLand) {
          const falling = f.vy > 2 && f.y > 488 - 110;
          if (t < 5) { img = sp('tuck'); rot = 12 * deg * (t / 5); }
          else if (falling) img = sp('sweep');
          else if (t < 16) img = sp('roll');
          else img = sp('apex');
          if (t >= 2 && !falling) {
            // feet travel round the forward flip: below -> behind -> over the top -> in front
            const k = Math.min(1, (t - 2) / (cfg.airT * 0.75));
            flipArc = { th: Math.PI * 0.5 + k * Math.PI * 2, a: Math.min(1, (t - 2) / 4) };
          }
          ghosts = t >= 5;
        } else if (f.finLand <= cfg.slamT) img = sp('slam');
        else img = f.finLand < cfg.slamT + cfg.rec * 0.45 ? sp('righting') : sp('guard');
      } else if (kindF === 'fist') {
        // Blazing Fist: hop back (fist_hop1/2) -> windup (fist ignites) -> lunge, one pose per landed hit
        // (fist_hit1..4) -> guard
        const fp = (n) => pose('_fist_' + n) || pose('_punch') || idle;
        if (fr < cfg.hopT) img = fp(fr < cfg.hopT / 2 ? 'hop1' : 'hop2');
        else if (fr < cfg.su) img = fp('windup');
        else if (fr < cfg.su + cfg.act) {
          img = fp('hit' + Math.min(4, (f.finHits || 0) + 1));
          if ((f.finHits || 0) < cfg.hits) {
            ghosts = true;
            wind = { y0: 0.3, y1: 0.75, back: 0.15, k: f.finHits ? 0.6 : 1 };
          }
        } else {
          const p = Math.min(1, (fr - cfg.su - cfg.act) / cfg.rec);
          img = fp(p < 0.35 ? 'hit4' : 'guard');
        }
      } else if (kindF === 'twister') {
        // Twister Rise: crouch -> flip -> 3 upside-down spin poses on the rise (one per tick) ->
        // right himself on the way down -> land -> guard
        const tp = (n) => pose('_twist_' + n) || pose('_jump_kick') || idle;
        const rel = fr - cfg.su;
        if (fr < cfg.su) { img = tp('crouch'); sy = 1 - 0.03 * (fr / cfg.su); }
        else if (rel < 4) img = tp('launch');
        else if (rel < cfg.act) {
          img = tp('spin' + (1 + Math.min(2, Math.floor((rel - 4) / cfg.tick))));
          rot = Math.sin(rel * 0.9) * 4 * deg;
          ghosts = true;
        } else if (!f.finLand) img = f.vy < 0 ? tp('spin3') : tp('descend');
        else img = f.finLand < cfg.rec * 0.5 ? tp('land') : tp('guard');
      } else if (kindF === 'tatsu') {
        // Hurricane Kick: 3 fast airborne turns, each a 4-frame rotation (tatsu_s1 leg forward, _s2 leg
        // swinging toward the camera, _s3 back turned leg trailing, _s4 back turned leg sweeping round to the front), then a slow hovering turn
        // (s2 -> s3 held -> s4) into the finisher kick on s1; lands in _f4 guard
        const rel = fr - cfg.su, spinEnd = 3 * cfg.tick, kickAt = cfg.kickAt;
        const sp = (i) => pose('_tatsu_s' + i) || pose('_kick') || idle;
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = sp(1);
          offsetX = -6 * p; rot = -5 * deg * p; sy = 1 - 0.04 * p;
        } else if (rel < spinEnd) {
          const k = (rel % cfg.tick) / cfg.tick;
          img = sp(1 + Math.min(3, Math.floor(k * 4)));
          rot = (Math.sin(k * Math.PI * 2) * 5 - 2) * deg;
          sx = 1 - Math.abs(Math.sin(k * Math.PI * 2)) * 0.06;
          ghosts = true;   // (the whirl ring belongs to the spinning finisher only)
          wind = { y0: 0.3, y1: 0.75, back: 0.18, k: 0.7 };
        } else if (rel < kickAt) {
          const k = (rel - spinEnd) / (kickAt - spinEnd);          // 0..1 over the slow turn
          img = sp(k < 0.27 ? 2 : k < 0.7 ? 3 : 4);
          rot = (Math.sin(k * Math.PI * 2) * 4 - 2) * deg;
          sx = 1 - Math.abs(Math.sin(k * Math.PI * 2)) * 0.08;
          ghosts = true;
          whirl = { ph: 0.25 + k * 0.75, a: 1, y: 0.5 };
        } else if (fr < cfg.su + cfg.act) {
          img = sp(1);
          const p = Math.min(1, (rel - kickAt) / 4);
          sx = 1.1 - 0.06 * p; rot = -3 * deg;
          ghosts = true;
          whirl = { ph: 1, a: 1 - p, y: 0.5 };
          wind = { y0: 0.3, y1: 0.65, back: 0.2, k: 1 - 0.5 * p };
        } else {
          img = airborne ? pose('_jump') || sp(1) : pose('_tatsu_f4') || idle;
        }
      } else if (kindF === 'mdrill') {
        // Burrow Drill: prep -> spinning dash -> strikes 1-2 (spin) / 3-5 (rush) -> lunge -> brake/recover
        const ph = f.zPhase || 'launch', zt = f.zT || 0;
        pivotY = 0.45;
        if (ph === 'launch') {
          img = pose('_mdrill1') || idle;
          sy = 1 - 0.06 * Math.min(1, zt / cfg.su); rot = 4 * deg;
        } else if (ph === 'dash') {
          img = pose('_mdrill2') || idle;
          // rises off the floor as he rockets in, so the claws arrive at chest height
          offsetY = -MDRILL_LIFT * Math.min(1, zt / 6);
          rot = Math.sin(zt * 0.9) * 4 * deg; ghosts = true;   // corkscrewing
          wind = { y0: 0.22, y1: 0.78, back: 0.18, k: 1 };
        } else if (ph === 'strike') {
          const seg = Math.min(4, f.finSeg || 0);
          img = pose(seg < 4 ? '_mdrill2' : '_mdrill4') || idle;   // claws-first poses on every strike
          offsetX = Math.sin(((zt % cfg.tick) / cfg.tick) * Math.PI) * 10;
          if (seg < 4) {
            offsetY = -MDRILL_LIFT + Math.sin(zt * 0.9) * 3;     // drilling into the chest
            wind = { y0: 0.22, y1: 0.78, back: 0.18, k: 0.8 };
          } else wind = { y0: 0.3, y1: 0.7, back: 0.2, k: 0.5 };
          rot = Math.sin(zt * 0.9) * 5 * deg; ghosts = true;
        } else if (ph === 'lunge') {
          img = pose('_mdrill4') || idle;
          wind = { y0: 0.3, y1: 0.7, back: 0.2, k: 0.6 };
          ghosts = true;
        } else {
          img = pose('_mdrill4') || idle;
          if (ph === 'brake') rot = -3 * deg * (1 - zt / 12);
        }
      } else if (kindF === 'zane') {
        // Mandible Rush phases (engine): launch -> dash -> strikes 1-2 / 3 / rush 4 / finisher 5 -> lunge -> brake -> recover
        const ph = f.zPhase || 'launch', zt = f.zT || 0;
        if (ph === 'launch') {
          img = pose('_zane1') || idle;
          sy = 1 - 0.05 * Math.min(1, zt / cfg.su); rot = 5 * deg;
        } else if (ph === 'dash') {
          img = pose('_zane2') || idle;
          rot = 7 * deg; sx = 1.06; sy = 0.97; ghosts = true;
        } else if (ph === 'strike') {
          const seg = Math.min(4, f.finSeg || 0);
          img = pose(['_zane2', '_zane2', '_zane3', '_zane4', '_zane5'][seg]) || idle;
          offsetX = Math.sin(((zt % cfg.tick) / cfg.tick) * Math.PI) * 10;
          rot = 5 * deg; ghosts = true;
        } else if (ph === 'lunge') {
          img = pose('_zane6') || idle;
          rot = 6 * deg; ghosts = true;
        } else if (ph === 'brake') {
          img = pose('_zane7') || idle;
          rot = -4 * deg * (1 - zt / 12);
        } else {
          img = pose('_zane8') || idle;
        }
      } else if (kindF === 'gsurge') {
        // Ground Surge: step back x2 -> knee slam -> floor spark -> wave launch -> surge -> recover -> guard
        if (fr < cfg.backT) {
          img = pose(fr < cfg.backT * 0.45 ? '_gs1' : '_gs2') || idle;
          rot = -3 * deg; offsetY = -Math.sin((fr / cfg.backT) * Math.PI) * 10;   // a long hop back
        } else if (fr < cfg.slamAt) img = pose('_gs3') || idle;
        else if (fr < cfg.fireAt) { img = pose('_gs4') || idle; sy = 0.98; }
        else if (fr < cfg.fireAt + 12) img = pose('_gs5') || idle;
        else if (fr < cfg.fireAt + 24) img = pose('_gs6') || idle;
        else if (fr < cfg.fireAt + 38) img = pose('_gs7') || idle;
        else img = pose('_gs8') || idle;
      } else if (kindF === 'sblaze') {
        // Sovereign Blaze: step back -> guard -> gather the orb (x2) -> double-palm thrust -> hold -> recoil -> cool -> guard
        if (fr < cfg.backT) {
          img = pose('_sb1') || idle;
          rot = -3 * deg; offsetY = -Math.sin((fr / cfg.backT) * Math.PI) * 10;   // the long hop back
        } else if (fr < cfg.prep) img = pose('_sb1') || idle;
        else if (fr < cfg.c1) img = pose('_sb2') || idle;
        else if (fr < cfg.c2) { img = pose('_sb3') || idle; offsetX = Math.sin(fr * 1.9) * 1.2; }   // straining
        else if (fr < cfg.thrust) img = pose('_sb4') || idle;
        else if (fr < cfg.fireAt) img = pose('_sb5') || idle;
        else if (fr < cfg.recoil) { img = pose('_sb6') || idle; offsetX = -4 * Math.min(1, (fr - cfg.fireAt) / 6); }
        else if (fr < cfg.cool) img = pose('_sb7') || idle;
        else img = pose('_sb8') || idle;
      } else if (kindF === 'snare') {
        // Boot Snare: guard -> (chamber) front snap kick -> (knee chamber) high kick -> (knee chamber)
        // high kick -> (chamber) flying kick -> recover
        const WIND = ['_snare1', '_snare4', '_snare4', '_snare6'], HIT = ['_snare2', '_snare3', '_snare5', '_snare7'];
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose('_snare1') || idle;
          offsetX = -6 * p; sy = 1 - 0.02 * p;
        } else if (fr < cfg.su + cfg.act) {
          const rel = fr - cfg.su;
          const seg = Math.min(3, Math.floor(rel / cfg.tick));
          const k = rel % cfg.tick;
          const chamber = k < cfg.hitAt;
          img = pose(chamber ? WIND[seg] : HIT[seg]) || idle;
          const strike = Math.max(0, k - cfg.hitAt) / (cfg.tick - cfg.hitAt);
          offsetX = chamber ? -5 * (k / cfg.hitAt) : Math.sin(Math.min(1, strike * 1.6) * Math.PI * 0.5) * (seg === 3 ? 20 : 10) * (1 - strike * 0.5);
          // the flying kick springs up off the chamber so the boot meets them at the neck, hangs there
          // through the strike and drops back in the recovery
          if (seg === 3) offsetY = -SNARE_LIFT * (chamber ? 0.6 * Math.sin((k / cfg.hitAt) * Math.PI * 0.5) : Math.min(1, 0.6 + strike * 2.2));
          rot = (seg === 3 ? (chamber ? -3 : -SNARE_TILT) : -1.5) * deg * (chamber ? k / cfg.hitAt : seg === 3 ? 1 : 1 - strike * 0.6);
          ghosts = !chamber;
          if (seg === 3 && !chamber) wind = { y0: 0.3, y1: 0.75, back: 0.2, k: 0.7 };
        } else {
          const p = Math.min(1, (fr - cfg.su - cfg.act) / cfg.rec);
          img = pose(p < 0.35 ? '_snare7' : '_snare8') || idle;
          offsetX = 10 * (1 - p);
          offsetY = -SNARE_LIFT * (1 - p * p);                       // falls back to the floor
          rot = -SNARE_TILT * deg * Math.max(0, 1 - p * 2.5);
        }
      } else if (kindF === 'bloom' || kindF === 'cyclone') {
        // Skyward Bloom: crouch -> rising knee -> backflip -> overhead flurry x3 -> descend -> land
        // Outback Cyclone: crouch -> spinning kick x2 -> flying kick -> descend -> land
        const bloom = kindF === 'bloom';
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose(bloom ? '' : '_cyc1') || idle;
          sy = 1 - 0.08 * p; sx = 1 + 0.04 * p;
        } else if (fr < cfg.su + cfg.act) {
          const rel = fr - cfg.su;
          const seg = Math.min(cfg.hits - 1, Math.floor(rel / cfg.tick));
          const k = (rel % cfg.tick) / cfg.tick;
          ghosts = true;
          if (bloom) {
            if (seg === 0) { img = pose('_bloom1') || idle; rot = (-4 - 3 * Math.sin(k * Math.PI)) * deg; }
            else if (seg === 1) {
              img = pose('_bloom2') || idle;               // backflip: one full turn about the waist
              pivotY = 0.5; rot = (k - 0.5) * -2 * Math.PI;
            } else {
              img = pose('_bloom3') || idle;               // overhead kick flurry
              rot = (Math.sin(k * Math.PI * 2) * 5 - 3) * deg;
              offsetX = Math.sin(k * Math.PI) * 10;
            }
            wind = { y0: 0.25, y1: 0.75, back: 0.18, k: 0.55 };
          } else {
            img = pose(seg < 2 ? '_cyc2' : '_cyc3') || idle;
            if (seg < 2) { rot = (Math.sin(k * Math.PI * 2) * 6) * deg; sx = 1 + Math.sin(k * Math.PI) * 0.04; }
            else { rot = -2 * deg; offsetX = Math.sin(Math.min(1, k * 1.5) * Math.PI * 0.5) * 18; }
            offsetX += Math.sin(k * Math.PI) * 6;
            wind = { y0: 0.25, y1: 0.8, back: 0.2, k: 1 };
          }
        } else if (!f.ascLand) {
          img = pose(bloom ? '_bloom4' : '_cyc3') || idle;
          rot = 3 * deg;
        } else {
          const p = Math.min(1, f.ascLand / cfg.land);
          img = pose(bloom ? '_bloom4' : '_cyc4') || idle;
          if (bloom && p > 0.5) img = idle;
          sy = 1 - 0.07 * (1 - p); sx = 1 + 0.04 * (1 - p);   // landing squash easing out
        }
      } else if (kindF === 'whirl') {
        // Whirlwind Rush: crouch -> rush kicks 1-6 (spinning) -> descend (air) -> recover (landed)
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose('_whirl8') || idle;
          sy = 1 - 0.06 * p; sx = 1 + 0.03 * p;
        } else if (fr < cfg.su + cfg.act) {
          const rel = fr - cfg.su;
          const seg = Math.min(5, Math.floor(rel / cfg.tick));
          const k = (rel % cfg.tick) / cfg.tick;
          img = pose('_whirl' + (seg + 1)) || idle;
          rot = (Math.sin(k * Math.PI * 2) * 4 - 2) * deg;   // whipping round into each kick
          offsetX = Math.sin(k * Math.PI) * 8;
          sx = 1 + Math.sin(k * Math.PI) * 0.03;
          ghosts = true;
        } else if (!f.ascLand) {
          img = pose('_whirl7') || idle;
          rot = 3 * deg;
        } else {
          const p = Math.min(1, f.ascLand / cfg.land);
          img = pose('_whirl8') || idle;
          sy = 1 - 0.06 * (1 - p); sx = 1 + 0.04 * (1 - p);
        }
      } else if (kindF === 'volley') {
        // High Roller: draw + step back -> 7 shots (aim pose between, firing pose with recoil on the
        // shot) -> aim focus -> heavy blast -> holster
        if (fr < cfg.su) {
          if (fr < cfg.hopAt) {
            img = pose('_gun1') || idle;                          // crouch to spring
            sy = 1 - 0.06 * (fr / cfg.hopAt);
          } else if (f.volleyAir) {
            img = pose('_jump') || pose('_gun1') || idle;         // backward hop
            rot = -6 * deg;
          } else {
            const p = Math.min(1, (fr - (f.volleyLand || fr)) / 6);
            img = pose('_gun1') || idle;                          // landed: draw both pistols
            sy = 1 - 0.07 * (1 - p); rot = -2 * deg * p;
          }
        } else if (fr < cfg.su + cfg.act) {
          const rel = fr - cfg.su;
          const seg = Math.min(cfg.hits - 1, Math.floor(rel / cfg.tick));
          const k = seg === cfg.hits - 1 ? rel - seg * cfg.tick : rel % cfg.tick;
          const at = seg === cfg.hits - 1 ? cfg.finalAt : cfg.hitAt;
          if (k < at) {
            img = pose('_gun6') || idle;
            offsetX = seg === cfg.hits - 1 ? -2 * (k / at) : 0;
          } else {
            img = pose(seg === cfg.hits - 1 ? '_gun7' : ['_gun2', '_gun3', '_gun4', '_gun5', '_gun3', '_gun4', '_gun5'][seg]) || idle;
            const r = Math.max(0, 1 - (k - at) / 4);              // recoil kick, easing back
            offsetX = -(seg === cfg.hits - 1 ? 16 : 6) * r;
            rot = -(seg === cfg.hits - 1 ? 4 : 1.5) * deg * r;
          }
        } else {
          img = pose('_gun8') || idle;
          offsetX = -4 * Math.max(0, 1 - (fr - cfg.su - cfg.act) / 8);
        }
      } else if (kindF === 'ascent') {
        // Skyclaw Ascent: crouch -> kicks 1-4 -> finisher 5 (rising) -> descend (air) -> recover (landed)
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose('_sk1') || idle;
          sy = 1 - 0.05 * p; sx = 1 + 0.03 * p;
        } else if (fr < cfg.su + cfg.act) {
          const rel = fr - cfg.su;
          const seg = Math.min(4, Math.floor(rel / cfg.tick));
          const k = (rel % cfg.tick) / cfg.tick;
          img = pose('_sk' + (seg + 2)) || idle;
          rot = (-3 - 2 * Math.sin(k * Math.PI)) * deg;      // leaning back into each rising kick
          offsetX = Math.sin(k * Math.PI) * 6;
          ghosts = true;
        } else if (!f.ascLand) {
          img = pose('_sk7') || idle;
          rot = 4 * deg;
        } else {
          const p = Math.min(1, f.ascLand / cfg.land);
          img = pose('_sk8') || idle;
          sy = 1 - 0.06 * (1 - p); sx = 1 + 0.04 * (1 - p);   // landing squash easing out
        }
      } else if (kindF === 'kungfu') {
        // Kung Fu Combo: guard -> palm thrust -> (trans 1) backfist -> sweep -> (trans 2) rising palm ->
        // power strike -> recover. Wind-up poses hold until the strike lands `hitAt` into its tick;
        // each strike lunges the body in and eases back so the chain flows instead of snapping
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose('_kfrec') || idle;
          offsetX = -8 * p; sy = 1 - 0.02 * p;
        } else if (fr < cfg.su + cfg.act) {
          const rel = fr - cfg.su;
          const seg = Math.min(4, Math.floor(rel / cfg.tick));
          const k = rel % cfg.tick;
          const wind = (seg === 1 || seg === 3) && k < cfg.hitAt;
          img = pose(wind ? (seg === 1 ? '_kft1' : '_kft2') : '_kf' + (seg + 1)) || idle;
          const strike = Math.max(0, k - cfg.hitAt) / (cfg.tick - cfg.hitAt);
          offsetX = wind ? -6 * (k / cfg.hitAt) : Math.sin(Math.min(1, strike * 1.6) * Math.PI * 0.5) * (seg === 4 ? 18 : 10) * (1 - strike * 0.5);
          rot = (seg === 1 ? -3 : seg === 2 ? 2 : seg === 3 ? -4 : seg === 4 ? 4 : 1.5) * deg * (wind ? k / cfg.hitAt : 1 - strike * 0.6);
          ghosts = !wind;
        } else {
          const p = Math.min(1, (fr - cfg.su - cfg.act) / cfg.rec);
          img = pose(p < 0.4 ? '_kf5' : '_kfrec') || idle;
          offsetX = 10 * (1 - p);
        }
      } else if (kindF === 'slap') {
        // Palm Barrage: startup -> slap 1 -> slap 2 -> barrage 3-4 -> barrage 5-6 -> thrust 7 -> finisher 8 -> recovery
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose('_slap1') || idle;
          offsetX = -6 * p; sy = 1 - 0.03 * p;
        } else if (fr < cfg.su + cfg.act) {
          const rel = fr - cfg.su;
          const seg = Math.min(7, Math.floor(rel / cfg.tick));
          img = pose(f.data.slap4 ? ['_slap2', '_slap2', '_slap3', '_slap3', '_slap3', '_slap4', '_slap4', '_slap4'][seg]
                               : ['_slap2', '_slap3', '_slap4', '_slap4', '_slap5', '_slap5', '_slap6', '_slap7'][seg]) || idle;
          const k = (rel % cfg.tick) / cfg.tick;
          offsetX = Math.sin(k * Math.PI) * (seg >= 6 ? 14 : 7);    // each slap drives the shoulder in
          rot = (seg >= 6 ? 3 : Math.sin(rel * 1.7) * 1.5) * deg;
          ghosts = seg >= 2;
        } else {
          img = pose(f.data.slap4 ? '_slap1' : '_slap8') || idle;
          offsetX = 8 * Math.max(0, 1 - (fr - cfg.su - cfg.act) / cfg.rec);
        }
      } else if (kindF === 'beak') {
        // Beak Rush phases (set by the engine): crouch -> rise (back & up) -> aim -> missile dive ->
        // pecks 1-2 / 3-4 / finisher 5 -> brake -> descend -> recover
        const ph = f.beakPhase || 'crouch', bt = f.beakT || 0;
        pivotY = 0.45;   // turn about the chest (fraction of the sprite height), not the feet
        if (ph === 'crouch') {
          const p = Math.min(1, bt / cfg.su);
          img = pose('_beak1') || idle;
          sy = 1 - 0.07 * p; sx = 1 + 0.04 * p;
        } else if (ph === 'rise') {
          img = pose('_beak1') || idle;
          rot = -14 * deg;            // flying back and up, chest leading
          ghosts = true;
        } else if (ph === 'aim') {
          img = pose('_beak2') || idle;
          rot = (f.beakAng || 0) * Math.min(1, bt / 4);   // swings the beak onto the target
        } else if (ph === 'dive') {
          img = pose('_beak2') || idle;
          rot = f.beakAng || 0;       // the whole body points down the flight line
          sx = 1.06; sy = 0.96;
          ghosts = true;
        } else if (ph === 'peck') {
          const seg = Math.min(4, f.finSeg || 0);
          img = pose(seg < 2 ? '_beak3' : seg < 4 ? '_beak4' : '_beak5') || idle;
          offsetX = Math.sin(((bt % cfg.tick) / cfg.tick) * Math.PI) * 12;   // each peck snaps forward
          rot = (f.beakAng || 0) + 3 * deg;
          ghosts = true;
        } else if (ph === 'brake') {
          img = pose('_beak6') || idle;
          rot = -6 * deg;
        } else {
          img = airborne ? pose('_beak7') || idle : pose('_beak8') || idle;
          if (!airborne) sy = 0.97;
        }
      } else if (kindF === 'tsuper') {
        // Tiger Ascent (Munna's SUPER): charge -> uppercut 1 -> uppercut 2 -> dip -> the corkscrew (one
        // full turn: a sprite per quarter, squeezed narrow between frames so the body reads as turning;
        // the far-side profile is a mirrored frame) -> tucked peak -> fall -> landing crouch
        const T = cfg.T;
        let key = '_su1', flip = false;
        if (fr < 24) key = '_su1';
        else if (fr < T.u1) {
          // crouched, gathering: a slow breathing squash that tightens toward the release
          key = '_su2'; const p = Math.min(1, (fr - 24) / 30);
          sy = 1 - 0.04 * p + Math.sin(fr * 0.25) * 0.006 * p; sx = 1 + 0.03 * p;
        }
        else if (fr < T.u2) { const r = fr - T.u1; key = r < 6 ? '_su3' : r < 20 ? '_su4' : '_su5'; if (r < 6) { sy = 1.04; sx = 0.97; } }
        else if (fr < T.dip) { const r = fr - T.u2; key = r < 6 ? '_su6' : r < 20 ? '_su7' : '_su8'; if (r < 6) { sy = 1.04; sx = 0.97; } }
        else if (fr < T.u3) { key = '_su2'; sy = 0.95; sx = 1.04; }
        else if (fr < T.hang) {
          const r = fr - T.u3, n = cfg.spin.length;
          const i = Math.min(n - 1, Math.floor(r / cfg.spinStep)), q = (r % cfg.spinStep) / cfg.spinStep;
          key = cfg.spin[i][0]; flip = !!cfg.spin[i][1];
          if (i < n - 1) sx *= 0.86 + 0.14 * Math.sin(Math.PI * Math.max(0.15, Math.min(0.85, q)));
          if (r < 3) { sy *= 1.05; }
        }
        else if (fr < T.fall) key = '_su12';
        else if (airborne) key = '_su13';
        else key = (f.finLand || 0) < cfg.rec - 5 ? '_su10' : '_su1';
        img = pose(key) || idle;
        if (flip) sx = -sx;
        taFx = { key, cfg, fr };
      } else if (kindF === 'blaze') {
        // Blazing Ascent: coil (fist ignites) -> strike 1 -> strikes 2-3 -> strike 4 -> 5th (finisher)
        // -> apex -> descend -> land / recover
        const hitEnd = cfg.su + cfg.act;
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose('_blaze1') || idle;
          sy = 1 - 0.05 * p; sx = 1 + 0.03 * p; rot = -3 * deg * p;
        } else if (fr < hitEnd) {
          const seg = Math.min(4, Math.floor((fr - cfg.su) / cfg.tick));
          img = pose(['_blaze2', '_blaze3', '_blaze3', '_blaze4', '_blaze5'][seg]) || idle;
          const q = ((fr - cfg.su) % cfg.tick) / cfg.tick;
          // each strike snaps up and settles: a quick stretch at the impact, a slight corkscrew wobble
          sy = 1 + 0.05 * (1 - q); sx = 1 - 0.03 * (1 - q);
          rot = Math.sin(fr * 0.8) * 2.5 * deg;
          ghosts = true;
        } else if (airborne) {
          img = (f.vy || 0) < 0.5 ? pose('_blaze6') || idle : pose('_blaze7') || idle;
          ghosts = (f.vy || 0) < 0.5;
        } else {
          img = pose('_blaze8') || idle;
          sy = 0.98;
        }
      } else if (kindF === 'screw') {
        // Screw Upper: windup crouch -> launch -> vortex spin (hits) -> recover / land
        const hitEnd = cfg.su + cfg.act;
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose('_screw1') || idle;
          sy = 1 - 0.06 * p; sx = 1 + 0.04 * p; rot = -4 * deg * p;
        } else if (fr < cfg.su + 6) {
          img = pose('_screw2') || idle;
          sy = 1.05; sx = 0.96; ghosts = true;
        } else if (fr < hitEnd) {
          img = pose('_screw3') || pose('_screw2') || idle;
          // corkscrewing in the cyclone: a fast wobble and a slight stretch
          rot = Math.sin(fr * 0.9) * 5 * deg;
          sx = 1 + Math.sin(fr * 0.9) * 0.04;
          sy = 1.03;
          ghosts = true;
        } else {
          img = airborne ? pose('_screw2') || idle : pose('_screw4') || idle;
          if (!airborne) sy = 0.97;
        }
      } else if (kindF === 'btiger') {
        // Monkey Tiger Kick: prep -> knee 1 -> knee 2 -> knee 3 impact -> land
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose('_btiger1') || idle;
          rot = 4 * deg * p; sy = 1 - 0.04 * p;
        } else if (fr < cfg.su + cfg.act) {
          const rel = fr - cfg.su;
          const seg = Math.min(2, Math.floor(rel / cfg.tick));
          const k = rel % cfg.tick;
          const kneeOut = k >= cfg.kneeOn - 2;
          img = kneeOut ? pose('_btiger' + (seg + 2)) || pose('_kick') || idle : pose('_jump') || idle;
          rot = (kneeOut ? 6 - Math.min(1, (k - cfg.kneeOn) / 10) * 4 : 2) * deg;
          sx = kneeOut ? 1.03 : 1;
          ghosts = kneeOut;
        } else {
          img = airborne ? pose('_jump') || idle : (fr - cfg.su - cfg.act) < cfg.rec * 0.6 ? pose('_btiger1') || idle : idle;
          if (!airborne && (fr - cfg.su - cfg.act) < cfg.rec * 0.6) sy = 0.97;
        }
      } else if (kindF === 'tiger') {
        // Tiger Kick: guard -> run-up -> knee 1 (_tiger3) -> knee 2 (_tiger4) -> knee 3 impact (_tiger5)
        // -> follow-through in the air (_tiger6) -> landing (_tiger7) -> guard (_tiger8)
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = p < 0.45 ? pose('_tiger1') || idle : pose('_tiger2') || idle;
          rot = 4 * deg * p; offsetY = -3 * p;
        } else if (fr < cfg.su + cfg.act) {
          const rel = fr - cfg.su;
          const seg = Math.min(2, Math.floor(rel / cfg.tick));
          const k = rel % cfg.tick;
          const kneeOut = k >= cfg.kneeOn - 2;
          img = kneeOut ? pose('_tiger' + (seg + 3)) || pose('_kick') || idle : pose('_tiger2') || idle;
          // drive the hips through each knee, lean into it
          rot = (kneeOut ? 6 - Math.min(1, (k - cfg.kneeOn) / 10) * 4 : 2) * deg;
          sx = kneeOut ? 1.03 : 1;
          ghosts = kneeOut;
        } else {
          img = airborne ? pose('_tiger6') || idle : (fr - cfg.su - cfg.act) < cfg.rec * 0.6 ? pose('_tiger7') || idle : pose('_tiger8') || idle;
          if (!airborne && (fr - cfg.su - cfg.act) < cfg.rec * 0.6) sy = 0.97;
        }
      } else if (kindF === 'shoryu') {
        // Rising Dragon: crouch (invincible) -> rising -> peak -> fall
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose('_shoryu1') || idle;
          sy = 1 - 0.05 * p; sx = 1 + 0.03 * p;
        } else if (airborne) {
          const vy = f.vy || 0;
          img = vy < -5 ? pose('_shoryu2') || idle : vy < 1.5 ? pose('_shoryu3') || idle : pose('_shoryu4') || idle;
          rot = vy < -5 ? -3 * deg : vy < 1.5 ? 0 : Math.min(6, vy * 0.6) * deg;
          sy = vy < -5 ? 1.05 : 1; sx = vy < -5 ? 0.96 : 1;
          ghosts = vy < 1.5;
        } else {
          img = pose('_shoryu4') || idle;
        }
      } else if (kindF === 'tornado') {
        // Tornado Claw: windup -> spin rise -> peak -> recover
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose('_tornado1') || idle;
          offsetX = -5 * p; sy = 1 - 0.05 * p; rot = -4 * deg * p;
        } else if (airborne) {
          const vy = f.vy || 0;
          img = vy < -4 ? pose('_tornado2') || idle : vy < 2 ? pose('_tornado3') || idle : pose('_tornado4') || idle;
          // the spin: a fast wobble while climbing, settling at the peak
          rot = (vy < -4 ? Math.sin(fr * 1.3) * 7 : 0) * deg;
          sx = vy < -4 ? 1 + Math.sin(fr * 1.3) * 0.06 : 1;
          ghosts = vy < 2;
        } else {
          img = fr < cfg.su + 2 ? pose('_tornado2') || idle : pose('_tornado4') || idle;
        }
      } else if (kindF === 'moonflip') {
        // Moonrise Flip: coil -> two-footed launch -> inverted sweep -> scissor apex -> trailing sweep
        // (one pose per kick, kept in step with the hits) -> tuck -> descend -> land in guard. The airborne
        // frames are anchored on her centre of mass so the body rides one smooth arc through the flip
        const fp = (n) => pose('_mf' + n) || idle;
        const rel = fr - cfg.su;
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = fp(1); sy = 1 - 0.04 * p; offsetX = -3 * p;
        } else if (airborne || !f.finAir) {
          // kick n shows pose n: two-footed launch, inverted sweep, scissor apex, trailing-leg sweep (a
          // whiffed flip still advances one pose per `tick`)
          const step = Math.max((f.finHits || 0) - 1, Math.floor(rel / (cfg.tick + 2)), 0);
          const rising = rel < cfg.act && (f.vy || 0) < 1.5;
          if (rising) img = fp(2 + Math.min(3, step));
          else if ((f.vy || 0) > 0 && f.y > SHEET_FLOOR_Y - 95) img = fp(7);
          else img = fp(6);
          anchorDrop = cfg.anchorDrop;
          if (rising) wind = { y0: 0.2, y1: 0.85, back: 0.12, k: 0.7 };
        } else {
          // landed: the feet-down descend frame touches down, then the guard
          img = (f.finLand || 0) < 5 ? fp(7) : fp(8);
          if (img === fp(7)) anchorDrop = cfg.anchorDrop;
        }
      } else if (kindF === 'maxfalcon') {
        // Maximum Falcon: coil at the wall -> one frame per rush (3 and 4 share the zig-zag dive frame)
        // -> the heavy punch -> wings flared into the hover. Every frame is centre-of-mass anchored on
        // f.y (her body centre while it runs); _max3 is drawn facing back along her path, so it's mirrored
        const mx = (n) => pose('_max' + n) || idle;
        const seg = f.finSeg || 0, rushing = seg >= 1 && seg <= 7;
        if (seg === 0) { img = mx(1); wind = { y0: 0.2, y1: 0.85, back: 0.2, k: 0.8 }; }
        else if (rushing) {
          const n = [2, 3, 4, 4, 5, 6, 7][seg - 1];
          img = mx(n);
          if (n === 3) sx = -sx;
          ghosts = f.finLand !== 2;
          wind = { y0: 0.15, y1: 0.85, back: f.finLand === 1 ? 0.3 : 0.2, k: 1 };
        } else { img = mx(8); sx *= 1 + Math.max(0, 1 - (f.finTick || 0) / 10) * 0.05; }
        anchorDrop = cfg.anchorDrop;
      } else if (kindF === 'fdive') {
        // Falcon Dive: crouch -> leap -> diagonal dive -> 9 stomping kicks while sliding down the opponent
        // (each kick its own impact frame, re-chambering in between) -> ground impact -> crouch -> guard
        const fd = (n) => pose('_fd_' + n) || idle;
        if (f.finSeg === 0) {
          if (!airborne) { const p = Math.min(1, fr / cfg.su); img = fd('low'); sy = 1 - 0.03 * p; }
          else img = fd('leap');
        } else if (f.finSeg === 1) {
          img = fd('dive');
          ghosts = true;
          wind = { y0: 0.2, y1: 0.8, back: 0.18, k: 1 };
        } else if (f.finSeg === 2) {
          const k = Math.min(1, (fr - (f.finTick || fr)) / cfg.tick);
          const IMPACT = ['s2', 'c2', 's3', 'c3', 's2', 'c4', 's4', 'c5', 's5'];
          const n = Math.max(1, f.finHits || 1);
          const rechamber = k > 0.55 && n < cfg.hits;
          img = rechamber ? fd('c1') : fd(IMPACT[Math.min(IMPACT.length - 1, n - 1)]);
          offsetX = rechamber ? -8 * ((k - 0.55) / 0.45) : 6 * (1 - Math.min(1, k * 3));
          wind = { y0: 0.25, y1: 0.75, back: 0.2, k: 0.55 };
        } else if (f.finAir && pose('_fdb8')) {
          // backflip off them: push-off -> lean back -> tuck -> inverted (turned on past it) -> righted ->
          // feet first -> touchdown crouch -> guard. Airborne frames are centre-of-mass anchored, so they
          // turn about that point (~280 px up the frame)
          const fb = (n) => pose('_fdb' + n) || idle;
          if (airborne) {
            const p = Math.max(0, Math.min(1, ((f.vy || 0) - cfg.flipVy) / (-2 * cfg.flipVy)));
            if (p < 0.1) img = fb(1);
            else if (p < 0.26) img = fb(2);
            else if (p < 0.42) img = fb(3);
            else if (p < 0.6) { img = fb(4); rot = -((p - 0.42) / 0.18) * 75 * deg; }
            else if (p < 0.8) { img = fb(5); rot = (1 - (p - 0.6) / 0.2) * 35 * deg; }
            else img = fb(6);
            pivotY = 280 / (img.naturalHeight || 480);
            ghosts = p > 0.15 && p < 0.42;
            if (p < 0.75) wind = { y0: 0.15, y1: 0.85, back: 0.14, k: 0.7 };
          } else {
            const l = f.finLand || 0;
            img = l < 12 ? fb(7) : fb(8);
            if (l < 12) sy = 1 - 0.03 * (1 - l / 12);
          }
        } else if (airborne) {
          img = fd('c1');
        } else {
          const l = f.finLand || 0;
          img = l < 7 && f.finHits >= cfg.hits ? fd('s5') : l < cfg.landT ? fd('low') : fd('guard');
          lowSprite = l < cfg.landT && img !== fd('s5');
        }
      } else if (kindF === 'hishou') {
        // Soaring Kick: launch crouch -> flight (straight leg chambered) -> impact (leg locked out) -> recover
        if (fr < cfg.su) {
          const p = fr / cfg.su;
          img = pose('_hishou1') || idle;
          sy = 1 - 0.05 * p; offsetX = -4 * p;
        } else if (f.finSeg === 1) {
          // planted on the chest: heel drives in, snaps back to the chamber, drives in again
          const k = Math.min(1, (fr - (f.finTick || fr)) / cfg.tick);
          const rechamber = k > 0.5 && f.finHits < cfg.hits;
          img = rechamber ? pose('_hishou2') || idle : pose('_hishou3') || idle;
          offsetX = rechamber ? -10 * Math.sin(((k - 0.5) / 0.5) * Math.PI * 0.5) : 6 * (1 - Math.min(1, k * 3));
          rot = (rechamber ? -3 : 2) * deg;
          ghosts = !rechamber && k < 0.2;
          wind = { y0: 0.3, y1: 0.75, back: 0.22, k: 0.55 };
        } else if (airborne) {
          img = f.hasHitThisAttack || (f.vy || 0) > 0 ? pose('_hishou3') || idle : pose('_hishou2') || idle;
          rot = Math.max(-4, Math.min(6, (f.vy || 0) * 0.5)) * deg;
          ghosts = !f.hasHitThisAttack;
          wind = { y0: 0.25, y1: 0.8, back: 0.2, k: 1 };     // slipstream behind the flying kick
        } else {
          img = pose('_hishou4') || idle;
        }
      } else if (kindF === 'trunk') {
        if (fr < cfg.su) {
          // heavy wind-up: rear back, sink into the stance
          const p = fr / cfg.su;
          img = idle;
          offsetX = -12 * p; rot = -5 * deg * p; sy = 1 - 0.04 * p; sx = 1 + 0.02 * p;
        } else if (fr < cfg.su + cfg.act) {
          // three whip lashes: each lunges the trunk out along the throw, then draws it back for the next
          const rel = fr - cfg.su;
          const k = (rel % cfg.tick) / cfg.tick;
          const last = rel >= cfg.tick * (cfg.hits - 1);
          const out = last ? Math.min(1, k * 2) : Math.sin(k * Math.PI);
          img = out > 0.25 || last ? special : idle;
          offsetX = -6 + 24 * out;
          sx = 1 + 0.04 * out; sy = 1 - 0.02 * out;
          rot = (-3 + 5 * out) * deg;
          ghosts = out > 0.6;
        } else {
          const p = Math.min(1, (fr - cfg.su - cfg.act) / cfg.rec);
          img = p < 0.55 ? special : idle;
          offsetX = 18 * (1 - p);
        }
      } else if (kindF === 'rise') {
        if (fr < cfg.su) {
          // coil low, weight on the back leg
          const p = fr / cfg.su;
          img = pose('_block_low') || idle;
          lowSprite = true;
          offsetX = -6 * p; sy = 1 - 0.05 * p; rot = -4 * deg * p;
        } else if (fr < cfg.su + cfg.act) {
          // spiralling ascent: the rising claw pose, stretched along the leap, twisting
          const p = (fr - cfg.su) / cfg.act;
          img = special;
          sy = 1.06; sx = 0.95;
          rot = (Math.sin(p * Math.PI * 3) * 6 - 4) * deg;
          ghosts = true;
        } else if (airborne) {
          img = pose('_jump') || idle;
          rot = Math.max(-5, Math.min(8, (f.vy || 0) * 0.5)) * deg;
        } else {
          img = pose('_block_low') || idle;
          lowSprite = true;
        }
      } else if (kindF === 'slam') {
        if (!f.slamLanded) {
          // hop: arms up (strike_2) on the rise, belly-first dive pose on the way down
          const rising = (f.vy || 0) < 0 && fr < cfg.su;
          img = rising ? pose('_strike2') || idle : special;
          lowSprite = !rising;
          rot = rising ? -4 * deg : Math.min(14, (f.vy || 0) * 1.6) * deg;
          sy = rising ? 1.05 : 1; sx = rising ? 0.96 : 1;
          ghosts = !rising;
        } else {
          const k = Math.min(1, (f.slamFrame || 0) / 6);
          img = (f.slamFrame || 0) < cfg.act + cfg.rec * 0.55 ? special : pose('_block_low') || idle;
          lowSprite = true;
          // impact squash: flattened wide, springing back
          sy = 1 - 0.14 * (1 - k); sx = 1 + 0.1 * (1 - k);
          offsetX = Math.sin(globalTime * 4.1) * 2 * (1 - k);
        }
      } else {
        if (fr < cfg.su) {
          // coil: drop the hips and wind the hips back before the spin
          const p = fr / cfg.su;
          img = pose('_block_low') || idle;
          lowSprite = true;
          offsetX = -8 * p; rot = -6 * deg * p; sy = 1 - 0.04 * p;
        } else if (fr < cfg.su + cfg.act) {
          // active spin: the crescent arc, driving forward, pulsing with each tick
          const p = (fr - cfg.su) / cfg.act;
          img = special;
          offsetX = 10 + p * 6;
          rot = (Math.sin(p * Math.PI * cfg.hits) * 5 - 3) * deg;
          sx = 1.03 + Math.sin(globalTime * 2.2) * 0.02;
          offsetY = -Math.sin(p * Math.PI) * 10;
          ghosts = true;
        } else {
          const p = Math.min(1, (fr - cfg.su - cfg.act) / cfg.rec);
          img = p < 0.5 ? special : idle;
          offsetX = 16 * (1 - p);
          rot = -3 * deg * (1 - p);
        }
      }
      break;
    }

    // ---- Drill Talon (Bee) ----
    case 'drill_up': {
      const fr = f.stateFrame || 0;
      img = pose('_drill_up') || pose('_jump') || idle;
      if (fr <= 20) {
        // rocket climb: stretched along the launch, leaning back, wings at full blur
        rot = -7 * deg;
        sy = 1.07; sx = 0.94;
        ghosts = true;
        wingRate = 2.4;
      } else {
        // anticipation hang: coil up, a tiny shiver before the dive
        const k = Math.min(1, (fr - 20) / 4);
        sy = 1 - 0.06 * Math.sin(k * Math.PI);
        sx = 1 + 0.05 * Math.sin(k * Math.PI);
        rot = (Math.sin(globalTime * 1.9) * 1.5 + 4 * k) * deg;
        wingRate = 1.6;
      }
      break;
    }
    case 'drill_dive': {
      img = pose('_drill_dive') || pose('_kick') || idle;
      // the key pose is already diagonal: tilt a touch further into steep dives, pulse with the spin
      const steep = Math.atan2(Math.abs(f.vy || 0), Math.abs(f.vx || 0) + 0.01);
      rot = (steep - 0.75) * 0.35;
      const pulse = Math.sin(globalTime * 1.8);
      sx = 1 + pulse * 0.025;
      sy = 1 - pulse * 0.02;
      offsetX = Math.sin(globalTime * 3.1) * 1.5;   // drill judder
      ghosts = true;
      drill = true;
      wingRate = 2.6;
      break;
    }
    case 'drill_land': {
      if (airborne) {
        // acrobatic back-flip off the target, turning about her waist
        img = pose('_jump') || idle;
        const p = Math.min(1, (f.stateFrame || 0) / 20);
        rot = -Math.PI * 2 * (1 - Math.pow(1 - p, 2.2));
        pivotY = 0.5;
        sy = 0.96;
      } else {
        img = idle;
        sy = 1 + Math.sin(t) * 0.025;
      }
      break;
    }

    default:
      break;
  }

  // Bee form: rhythmic wing buzz everywhere but the floor (KO); walking adds a springy stride
  if (hoverForm && f.state !== 'ko' && f.state !== 'knockdown') {
    if (f.data.drillTalon) sx *= 1 + Math.sin(globalTime * 2.7 * wingRate) * 0.006;
    // hovering a little off the floor with a slow bob (drawn only: her hitboxes stay put, so her
    // punches and kicks reach exactly as before; the shadow stays on the floor to show the gap)
    if (!/^drill_/.test(f.state) && !(f.state === 'finisher' && finKindOf(f) === 'maxfalcon')) {
      // ~40 px up while gliding; she dips back to ~26 px for her strikes so the fist still meets the
      // opponent on screen (the hit itself never depended on this: the hover is drawn only)
      const want = /punch|kick|special|finisher|strike|grab|throw/.test(f.state) ? 26 : 40;
      f.__beeH = f.__beeH == null ? want : f.__beeH + (want - f.__beeH) * 0.18;
      beeHover = f.__beeH + Math.sin(globalTime * 0.09) * 4;
      offsetY -= beeHover;
      // air speed for the wake (smoothed |dx| per frame)
      const dx = f.__beeLX == null ? 0 : f.x - f.__beeLX;
      f.__beeLX = f.x;
      f.__beeV = (f.__beeV || 0) * 0.85 + dx * 0.15;
    }
  }

  // golden afterimages: remember where she's been (render-side trail, world space)
  if (ghosts) {
    f.__trail = f.__trail || [];
    f.__trail.unshift({ x: f.x, y: f.y });
    if (f.__trail.length > 9) f.__trail.length = 9;
  } else if (f.__trail) f.__trail = null;

  // 4-frame landing squash (~70ms) layered on whatever pose follows the landing
  if (!airborne && sinceLand < 0.07 && f.state !== 'ko' && f.state !== 'knockdown') {
    const k = 1 - sinceLand / 0.07;
    sy *= 1 - 0.1 * k;
    sx *= 1 + 0.06 * k;
  }
  if (f.state !== 'ko' && f.state !== 'knockdown') f.__sheetKoLand = 0;

  // Every pose shares the sheet's pixel scale: size relative to the idle pose
  const rel = (img.naturalHeight || 1) / (idle.naturalHeight || 1);
  const fxOpts = { offsetX, offsetY, rot, sx, sy, skewX, alpha, tint, tintAlpha, pivotY };
  if (legs && f.state === 'walk') fxOpts.legs = legs;
  if (beast && f.data.drillTalon) fxOpts.wings = { rate: wingRate, drill };
  if (beeHover) { fxOpts.hover = beeHover; fxOpts.beeAir = { v: (f.__beeV || 0) * f.facing, dx: f.__beeV || 0, seed: f.animOffset || 0 }; }
  if (wind) fxOpts.wind = wind;
  if (whirl) fxOpts.whirl = whirl;
  if (flipArc) fxOpts.flipArc = flipArc;
  if (anchorDrop) fxOpts.anchorDrop = anchorDrop;
  if (wingBeat) {
    // Wingbeat clock: advanced by real render time (not the 80 Hz sim counter, which steps unevenly at
    // 60 fps and made the beat judder), and integrated so a change of rate never jumps the phase. It
    // only runs while the sim does (paused game: wings hold)
    const now = performance.now();
    if (f.__wingG !== globalTime) { f.__wingG = globalTime; f.__wingGAt = now; }
    const dt = Math.min(50, Math.max(0, now - (f.__wingNow || now)));
    f.__wingNow = now;
    f.__wingRate = (f.__wingRate || wingBeat.rate) + (wingBeat.rate - (f.__wingRate || wingBeat.rate)) * 0.08;
    // ~2.4 beats/s hovering, ~3.2 moving; a slow drift in tempo so no two beats are quite alike
    if (now - (f.__wingGAt || 0) < 90) f.__wingT = (f.__wingT || (f.animOffset || 0) * 3.7) + (dt / 1000) * 2.4 * f.__wingRate * (1 + Math.sin(now * 0.0011 + (f.animOffset || 0)) * 0.07);
    const T = f.__wingT || 0;
    // one beat: a slow, easing upstroke (wings half-folding on the way up) and a quick, powerful
    // downstroke (wings fully spread). The far wing trails the near one by a hair
    const UP = 0.58, LO = -0.3, HI = 0.44;
    const stroke = (t) => {
      const c = ((t % 1) + 1) % 1;
      if (c < UP) { const u = c / UP; return { a: LO + (HI - LO) * (0.5 - 0.5 * Math.cos(Math.PI * u)), fold: Math.sin(Math.PI * u) * 0.17, d: 0 }; }
      const u = (c - UP) / (1 - UP);
      return { a: LO + (HI - LO) * (0.5 + 0.5 * Math.cos(Math.PI * u)), fold: 0, d: Math.sin(Math.PI * u) };
    };
    const sL = stroke(T), sR = stroke(T - 0.035);
    fxOpts.wingRig = { L: pose('_rig_wingL'), R: pose('_rig_wingR'), pL: f.data.wingRig.pL, pR: f.data.wingRig.pR,
      angL: sL.a, angR: sR.a, foldL: sL.fold, foldR: sR.fold, T, d: sL.d, lo: LO };
    // each downstroke lifts her a little (the body answers the wings a moment late)
    if (fxOpts.hover) fxOpts.offsetY -= Math.sin(2 * Math.PI * (T - 0.72)) * 3.2;
    if (fxOpts.beeAir) {
      fxOpts.flapGust = { T, d: sL.d, wet: !!(window.Stage3D && Stage3D.weather === 'rain') };
    }
  }
  if (ghosts && f.__trail) {
    const fin = BEAST_FINISHERS[finKindOf(f)];
    fxOpts.trail = { pts: f.__trail, color: fin && !f.data.drillTalon ? fin.color : '#ffd23f' };
  }
  // procedural tail: idle sway, faster wag while walking, whipping during strikes
  const cycleWalk = f.state === 'walk' && f.__cycleWalk;
  f.__cycleWalk = false;
  if (beast && f.data.tail && !cycleWalk && f.state !== 'ko' && f.state !== 'knockdown' && !(f.state === 'finisher' && finKindOf(f) === 'saxe')) {
    const busy = f.state === 'walk' ? 1.8 : /punch|kick|finisher/.test(f.state) ? 2.6 : 1;
    fxOpts.tail = { phase: globalTime * 0.11 * busy + f.animOffset, amp: f.state === 'idle' ? 6 : 9 };
  }
  if (taFx) drawTigerAscentFx(ctx, f, img, idle, taFx, sx, sy, globalTime, false);
  else if (f.__taTrail) { f.__taTrail = null; f.__taFist = null; }
  drawSpriteFighter(ctx, f, img, globalTime, rel, lowSprite || rel < 0.8, fxOpts);
  if (taFx) drawTigerAscentFx(ctx, f, img, idle, taFx, sx, sy, globalTime, true);
  return true;
}

// ---- Tiger Ascent (Munna's SUPER) effects, drawn in world space around his sprite ----
//  behind him: blue afterimages of his last poses (the classic arcade super shadow), a cyan outline
//  on each launch, the energy / fire comet trail behind the fist. In front: the charge (blue
//  particles orbiting him and spiralling into his fist, the fist glow, the release flash), the blue
//  fist aura on uppercuts 1-2 and the flaming fist from the dip to the fall
const TA_SIL = new Map();
function taSilhouette(img, color) {
  const id = color;
  let m = TA_SIL.get(img);
  if (!m) { m = {}; TA_SIL.set(img, m); }
  if (!m[id]) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = color;
    g.globalAlpha = 0.88;
    g.fillRect(0, 0, w, h);
    m[id] = c;
  }
  return m[id];
}
function drawTigerAscentFx(ctx, f, img, idle, fx, sx, sy, globalTime, front) {
  const { key, cfg, fr } = fx, T = cfg.T;
  const k = (260 * (f.data.stats.scale || 1)) / (idle.naturalHeight || idle.height || 446);
  const w = (img.naturalWidth || img.width) * k, h = (img.naturalHeight || img.height) * k;
  const fp = cfg.fist[key] || [w / 2 / k, 20];
  const fistX = f.x + f.facing * sx * (fp[0] * k - w / 2);
  const fistY = f.y - sy * (h - fp[1] * k);
  const moving = fr >= T.u1 && (fr < T.fall + 6 || f.y < SHEET_FLOOR_Y - 4);
  const fire = fr >= T.dip && fr < T.fall + 14;
  const now = performance.now();
  if (!front) {
    // record this frame (render rate): pose + place for the afterimages, fist for the comet trail
    f.__taTrail = f.__taTrail || [];
    // afterimages are laid down by distance travelled (or a new pose), so they space out the same at
    // any frame rate; the fist trail records every frame
    const last = f.__taTrail[0];
    if (!last || (Math.hypot(last.x - f.x, last.y - f.y) > 14 || last.img !== img)) {
      f.__taTrail.unshift({ x: f.x, y: f.y, img, sx, sy, t: now });
      if (f.__taTrail.length > 7) f.__taTrail.length = 7;
    }
    if (!f.__taFist || !f.__taFist.length || f.__taFist[0].t !== now) {
      f.__taFist = f.__taFist || [];
      f.__taFist.unshift({ x: fistX, y: fistY, t: now });
      if (f.__taFist.length > 16) f.__taFist.length = 16;
    }
    if (!moving) return;
    ctx.save();
    // afterimages: his last poses as solid blue shadows, fading out behind him
    const tr = f.__taTrail;
    for (let i = tr.length - 1; i >= 1; i--) {
      const g = tr[i];
      if (Math.hypot(g.x - f.x, g.y - f.y) < 8 && g.img === img) continue;
      const gw = (g.img.naturalWidth || g.img.width) * k, gh = (g.img.naturalHeight || g.img.height) * k;
      ctx.save();
      ctx.globalAlpha = 0.62 * (1 - (i - 1) / tr.length);
      ctx.translate(g.x, g.y);
      ctx.scale(f.facing * g.sx, g.sy);
      ctx.drawImage(taSilhouette(g.img, '#1846ff'), -gw / 2, -gh, gw, gh);
      ctx.restore();
    }
    // cyan outline the moment each uppercut launches
    const sinceLaunch = Math.min(...[T.u1, T.u2, T.u3].map((a) => (fr >= a ? fr - a : 99)));
    if (sinceLaunch < 9) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.6 * (1 - sinceLaunch / 9);
      ctx.translate(f.x, f.y + 3);
      ctx.scale(f.facing * sx * 1.06, sy * 1.04);
      ctx.drawImage(taSilhouette(img, '#62e6ff'), -w / 2, -h, w, h);
      ctx.restore();
    }
    // comet trail behind the fist: blue energy, flames once it ignites
    const pts = f.__taFist;
    if (pts && pts.length > 2) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], u = 1 - i / pts.length;
        if (Math.hypot(a.x - b.x, a.y - b.y) > 120) break;
        ctx.strokeStyle = fire ? `rgba(255, ${120 + 100 * u | 0}, 40, ${0.75 * u})` : `rgba(95, 210, 255, ${0.7 * u})`;
        ctx.lineWidth = 4 + 26 * u;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.6 * u})`;
        ctx.lineWidth = 2 + 8 * u;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, r, inner, outer, a = 1) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, inner); g.addColorStop(0.35, outer); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = a; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  if (fr < T.u1) {
    // the super freeze: waves of energy dots appear out around him, circle in on a tightening spiral
    // (faster as the charge builds) and vanish into his body, flaring as they enter; the aura round
    // him and the glow at his fist swell, and the release ends in a bright flash
    const p = Math.min(1, fr / (T.u1 - 4));
    const bx = f.x, by = f.y - 128;                          // his chest: where the dots enter
    const N = 44, P = 46;                                    // dots, frames per dot's trip
    const ft = fr + (globalTime % 1);                        // (smooth between sim frames)
    for (let i = 0; i < N; i++) {
      const start = (i * P) / N;
      if (ft < start * 0.6 || fr > T.u1 - 8) continue;      // staggered first arrivals; none at the release
      const a = (((ft - start) % P) + P) % P / P;           // 0 = appears far out, 1 = enters him
      const dir = i % 2 ? 1 : -1;
      const rad = (150 + (i % 6) * 22) * Math.pow(1 - a, 1.35);
      const ang = i * 2.399 + dir * (a * (5 + 4 * p)) + dir * ft * 0.02;
      const x = bx + Math.cos(ang) * rad, y = by + Math.sin(ang) * rad * 0.8;
      const col = i % 5 === 0 ? '#ffffff' : i % 2 ? '#7fe0ff' : '#4f9bff';
      const fade = Math.min(1, a * 5);                       // fades in as it appears
      // its streak: where it was a moment ago on the spiral
      const a2 = Math.max(0, a - 0.07), rad2 = (150 + (i % 6) * 22) * Math.pow(1 - a2, 1.35);
      const ang2 = i * 2.399 + dir * (a2 * (5 + 4 * p)) + dir * ft * 0.02;
      ctx.strokeStyle = col; ctx.lineWidth = 2 + 2.5 * a;
      ctx.globalAlpha = 0.5 * fade;
      ctx.beginPath(); ctx.moveTo(bx + Math.cos(ang2) * rad2, by + Math.sin(ang2) * rad2 * 0.8); ctx.lineTo(x, y); ctx.stroke();
      ctx.globalAlpha = (0.55 + 0.45 * a) * fade;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x, y, 3 + 3.5 * a, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.3 * fade;
      ctx.beginPath(); ctx.arc(x, y, 8 + 7 * a, 0, Math.PI * 2); ctx.fill();
      if (a > 0.9) glow(x, y, 26, 'rgba(255,255,255,0.9)', 'rgba(120,220,255,0.6)', (a - 0.9) * 8);   // the flare as it enters
    }
    // the aura round his body, breathing and growing with the charge
    glow(bx, by, 70 + 50 * p + Math.sin(ft * 0.3) * 8, 'rgba(160,230,255,0.35)', 'rgba(60,140,255,0.22)', 0.45 + 0.4 * p);
    glow(fistX, fistY, 14 + 26 * p + Math.sin(globalTime * 0.6) * 3, 'rgba(255,255,255,0.95)', 'rgba(95,210,255,0.7)', 0.4 + 0.6 * p);
    if (fr >= T.u1 - 4) glow(fistX, fistY, 110, 'rgba(255,255,255,1)', 'rgba(120,220,255,0.8)', 0.95);
  } else if (fire) {
    // the flaming fist: flickering tongues licking down the arm, a white-hot core
    const t = globalTime * 0.35;
    for (let i = 0; i < 9; i++) {
      const ph = t + i * 1.7;
      const dx = Math.sin(ph * 1.3 + i) * 9, dy = 6 + ((i * 7 + globalTime * 3) % 34);
      const r = 18 + 10 * Math.sin(ph * 2.1 + i) * 0.5 + (fr >= T.u3 ? 10 : 0);
      glow(fistX + dx, fistY + dy, r, 'rgba(255,240,170,0.95)', 'rgba(255,120,30,0.75)', 0.85 - dy / 60);
    }
    glow(fistX, fistY - 4, fr >= T.u3 ? 46 : 32, 'rgba(255,255,220,1)', 'rgba(255,150,40,0.85)', 0.95);
    // embers
    for (let i = 0; i < 6; i++) {
      const a = (globalTime * 0.05 + i * 1.05) % 1;
      ctx.globalAlpha = 1 - a;
      ctx.fillStyle = i % 2 ? '#ffd36b' : '#ff7a1a';
      ctx.beginPath();
      ctx.arc(fistX + Math.sin(i * 2.3 + globalTime * 0.1) * 26 * a, fistY + 40 * a + 6, 2.5 * (1 - a) + 1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (moving && fr < T.dip) {
    // uppercuts 1-2: blue energy round the fist, brighter on the second
    const two = fr >= T.u2;
    const pulse = Math.sin(globalTime * 0.7) * 3;
    glow(fistX, fistY, (two ? 34 : 26) + pulse, 'rgba(255,255,255,0.95)', 'rgba(95,210,255,0.75)', two ? 0.95 : 0.8);
    if (fr - (two ? T.u2 : T.u1) < 5) glow(fistX, fistY, 70, 'rgba(220,250,255,0.9)', 'rgba(95,180,255,0.5)', 0.7);
  }
  ctx.restore();
}

function drawVectorFighter(ctx, f, globalTime) {
  const data = f.data;
  const pal = data.palette;
  const isBeast = f.isBeast;
  const scale = data.stats.scale * (isBeast ? 1.08 : 1.0) * 2.05;
  const pose = computePose(f.state, globalTime + f.animOffset, isBeast);

  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.facing * scale, scale);

  const isFlashing = f.hitFlash > 0;

  // Ground cast shadow
  ctx.save();
  ctx.scale(1 / scale, 1 / scale);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  const shadowWidth = f.state === 'ko' || f.state === 'knockdown' ? 64 : 36 * scale;
  ctx.ellipse(0, 2, shadowWidth, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Ganesha subtle warm spiritual aura in Beast form
  if (isBeast && data.id === 'dinesh') {
    ctx.save();
    const auraR = 62 + Math.sin(globalTime * 0.1) * 4;
    const grad = ctx.createRadialGradient(0, -76, 10, 0, -76, auraR);
    grad.addColorStop(0, 'rgba(201, 158, 56, 0.32)');
    grad.addColorStop(0.6, 'rgba(166, 94, 30, 0.12)');
    grad.addColorStop(1, 'rgba(166, 94, 30, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -76, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Transform energy ring
  if (f.state === 'transform') {
    ctx.save();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(0, -64, 52 + Math.sin(globalTime * 0.5) * 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Realistic adult proportions: longer legs & defined torso, smaller head
  const hipX = 0;
  const hipY = -56 + pose.bodyY;

  const legUpper = 28;
  const legLower = 28;
  const torsoLen = data.id === 'adheesh' ? 48 : 44;
  const shoulderW = data.id === 'adheesh' ? 23 : data.id === 'sumit' ? 14 : 18;
  const waistW = data.id === 'adheesh' ? 15 : 10;

  const legLight = isFlashing ? '#ffffff' : isBeast ? pal.beastMain : pal.pants;
  const legDark = isFlashing ? '#dddddd' : isBeast ? pal.beastDark : '#0e1017';
  const torsoLight = isFlashing ? '#ffffff' : isBeast ? pal.beastLight : pal.top;
  const torsoDark = isFlashing ? '#dddddd' : isBeast ? pal.beastDark : pal.topShadow;
  const armLight = isFlashing ? '#ffffff' : isBeast ? pal.beastLight : pal.skin;
  const armDark = isFlashing ? '#dddddd' : isBeast ? pal.beastDark : pal.skinShadow;

  // --- Back Leg ---
  const bKneeX = hipX + Math.sin(pose.backLegAngle) * legUpper;
  const bKneeY = hipY + Math.cos(pose.backLegAngle) * legUpper;
  const bFootX = bKneeX + Math.sin(pose.backLegAngle + pose.backShinAngle) * legLower;
  const bFootY = bKneeY + Math.cos(pose.backLegAngle + pose.backShinAngle) * legLower;
  drawShadedLimb(ctx, hipX - 3, hipY, bKneeX, bKneeY, 14, 10, legLight, legDark);
  drawShadedLimb(ctx, bKneeX, bKneeY, bFootX, bFootY, 10, 7, legLight, legDark);

  // --- Beast Tails (Mouse & Cat) ---
  if (isBeast && (data.id === 'sumit' || data.id === 'vickey')) {
    ctx.save();
    const tailWag = Math.sin(globalTime * 0.14) * 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hipX - 6, hipY);
    ctx.quadraticCurveTo(hipX - 34, hipY - 8 + tailWag, hipX - 54, hipY - 26 + tailWag);
    ctx.lineWidth = data.id === 'vickey' ? 8 : 5;
    ctx.strokeStyle = '#090a0f';
    ctx.stroke();
    ctx.lineWidth = data.id === 'vickey' ? 4.5 : 2.5;
    ctx.strokeStyle = data.id === 'vickey' ? pal.beastMain : pal.beastHorn;
    ctx.stroke();
    ctx.restore();
  }

  // --- Torso Coordinates ---
  const shoulderX = hipX + Math.sin(pose.torsoLean) * torsoLen;
  const shoulderY = hipY - Math.cos(pose.torsoLean) * torsoLen;

  // --- Back Arm ---
  const bElbowX = shoulderX - 5 + Math.sin(pose.backArmAngle) * 21;
  const bElbowY = shoulderY + Math.cos(pose.backArmAngle) * 21;
  const bHandX = bElbowX + Math.sin(pose.backArmAngle + pose.backForearmAngle) * 20;
  const bHandY = bElbowY + Math.cos(pose.backArmAngle + pose.backForearmAngle) * 20;
  drawShadedLimb(ctx, shoulderX - 5, shoulderY + 4, bElbowX, bElbowY, 11, 8.5, armLight, armDark);
  drawShadedLimb(ctx, bElbowX, bElbowY, bHandX, bHandY, 8.5, 6.5, armLight, armDark);

  // --- Sculpted V-Tapered Torso ---
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(pose.torsoLean);
  const torsoGrad = ctx.createLinearGradient(-shoulderW, -torsoLen, shoulderW, 4);
  torsoGrad.addColorStop(0, torsoLight);
  torsoGrad.addColorStop(0.65, torsoDark);
  torsoGrad.addColorStop(1, '#0f1117');

  ctx.fillStyle = torsoGrad;
  ctx.strokeStyle = '#090a0f';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-waistW, 4);
  ctx.lineTo(-shoulderW, -torsoLen + 4);
  ctx.quadraticCurveTo(0, -torsoLen - 4, shoulderW, -torsoLen + 4);
  ctx.lineTo(waistW, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Anatomical / armor / chitin detail
  if (isBeast && data.id === 'nirbhaya') {
    // Segmented chitinous armor plates
    ctx.strokeStyle = '#090a0f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -12);
    ctx.quadraticCurveTo(0, -8, 12, -12);
    ctx.moveTo(-15, -24);
    ctx.quadraticCurveTo(0, -20, 15, -24);
    ctx.stroke();
  } else if (isBeast && data.id === 'dinesh') {
    // Ornate tarnished-gold chest sash & shoulder trim
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-shoulderW + 3, -torsoLen + 6);
    ctx.lineTo(waistW - 2, -2);
    ctx.stroke();
  } else if (!isBeast) {
    // Martial arts lapel / collar seam
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -torsoLen + 4);
    ctx.lineTo(2, -12);
    ctx.lineTo(7, -torsoLen + 4);
    ctx.stroke();
  }
  ctx.restore();

  // --- Front Leg ---
  const fKneeX = hipX + Math.sin(pose.frontLegAngle) * legUpper;
  const fKneeY = hipY + Math.cos(pose.frontLegAngle) * legUpper;
  const fFootX = fKneeX + Math.sin(pose.frontLegAngle + pose.frontShinAngle) * legLower;
  const fFootY = fKneeY + Math.cos(pose.frontLegAngle + pose.frontShinAngle) * legLower;
  drawShadedLimb(ctx, hipX + 3, hipY, fKneeX, fKneeY, 15, 10.5, legLight, legDark);
  drawShadedLimb(ctx, fKneeX, fKneeY, fFootX, fFootY, 10.5, 7.5, legLight, legDark);

  // Kick slash arc (subtle graphic-novel motion blur)
  if (f.state === 'kick' && f.stateFrame >= 6 && f.stateFrame <= 18) {
    ctx.save();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(hipX + 12, hipY - 14, 48, -0.75, 0.25);
    ctx.stroke();
    ctx.restore();
  }

  // --- Head (Realistic Adult Scale: ~10.5px) ---
  const headX = shoulderX + Math.sin(pose.torsoLean + pose.headTilt) * 14;
  const headY = shoulderY - Math.cos(pose.torsoLean + pose.headTilt) * 14;

  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(pose.torsoLean * 0.45 + pose.headTilt);

  if (!isBeast) {
    // Sculpted human jawline & head
    const headGrad = ctx.createLinearGradient(-8, -10, 10, 10);
    headGrad.addColorStop(0, isFlashing ? '#ffffff' : pal.skin);
    headGrad.addColorStop(1, isFlashing ? '#dddddd' : pal.skinShadow);
    ctx.fillStyle = headGrad;
    ctx.strokeStyle = '#090a0f';
    ctx.lineWidth = 2.4;

    ctx.beginPath();
    ctx.moveTo(-8, -9);
    ctx.quadraticCurveTo(0, -13, 9, -8);
    ctx.lineTo(10, 2);
    ctx.lineTo(5, 10);
    ctx.lineTo(-4, 10);
    ctx.lineTo(-9, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Grounded hair silhouette
    ctx.fillStyle = pal.hair;
    ctx.beginPath();
    if (data.id === 'munna') {
      ctx.moveTo(-9, -4);
      ctx.lineTo(-10, -12);
      ctx.lineTo(-2, -15);
      ctx.lineTo(7, -13);
      ctx.lineTo(10, -6);
      ctx.closePath();
    } else if (data.id === 'adheesh') {
      ctx.rect(-9, -13, 18, 7);
    } else {
      ctx.arc(0, -4, 9.8, Math.PI * 0.92, Math.PI * 0.08, false);
    }
    ctx.fill();
    ctx.stroke();

    // Sharp brow & focused eye
    ctx.fillStyle = '#090a0f';
    ctx.fillRect(3, -3, 5, 2.2);
    ctx.fillStyle = '#e6e8ee';
    ctx.fillRect(5, -2.5, 2, 1.5);
  } else {
    drawRealisticBeastHead(ctx, data, pal, isFlashing);
  }
  ctx.restore();

  // --- Front Arm ---
  const fShoulderX = shoulderX + 5;
  const fShoulderY = shoulderY + 4;
  const fElbowX = fShoulderX + Math.sin(pose.frontArmAngle + 1.15) * 21;
  const fElbowY = fShoulderY + Math.cos(pose.frontArmAngle + 1.15) * 21;
  const fHandX =
    f.state === 'punch'
      ? fShoulderX + 46
      : fElbowX + Math.sin(pose.frontArmAngle + pose.frontForearmAngle + 1.2) * 20;
  const fHandY =
    f.state === 'punch'
      ? fShoulderY + 1
      : fElbowY + Math.cos(pose.frontArmAngle + pose.frontForearmAngle + 1.2) * 20;

  drawShadedLimb(ctx, fShoulderX, fShoulderY, fElbowX, fElbowY, 12, 9, armLight, armDark);
  drawShadedLimb(ctx, fElbowX, fElbowY, fHandX, fHandY, 9, 7, armLight, armDark);

  // Taped Fist / Beast Claws
  ctx.fillStyle = isBeast ? pal.beastDark : pal.accent;
  ctx.strokeStyle = '#090a0f';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(fHandX, fHandY, isBeast ? 5.5 : 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (isBeast && (data.id === 'vickey' || data.id === 'nirbhaya' || data.id === 'sumit')) {
    ctx.strokeStyle = '#d8dce6';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(fHandX + 3, fHandY - 2.5);
    ctx.lineTo(fHandX + 12, fHandY - 4);
    ctx.moveTo(fHandX + 4, fHandY);
    ctx.lineTo(fHandX + 13, fHandY);
    ctx.moveTo(fHandX + 3, fHandY + 2.5);
    ctx.lineTo(fHandX + 12, fHandY + 4);
    ctx.stroke();
  }


  ctx.restore();
}

function drawRealisticBeastHead(ctx, data, pal, isFlashing) {
  const light = isFlashing ? '#ffffff' : pal.beastLight;
  const dark = isFlashing ? '#dddddd' : pal.beastDark;
  const grad = ctx.createLinearGradient(-10, -12, 12, 12);
  grad.addColorStop(0, light);
  grad.addColorStop(1, dark);

  ctx.strokeStyle = '#090a0f';
  ctx.lineWidth = 2.4;

  if (data.id === 'munna') {
    // Bengal Tiger: Rounded ears, muscular feline snout, white cheek ruff & stripes
    ctx.fillStyle = pal.beastMain;
    ctx.beginPath();
    ctx.arc(-5, -9, 4.5, 0, Math.PI * 2);
    ctx.arc(3, -10, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-9, -9);
    ctx.lineTo(5, -10);
    ctx.lineTo(14, -1);
    ctx.lineTo(11, 7);
    ctx.lineTo(-7, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tiger stripes & cheek ruff
    ctx.fillStyle = pal.beastDark;
    ctx.fillRect(-5, -8, 2.5, 6);
    ctx.fillRect(0, -8, 2.5, 5);
  } else if (data.id === 'nirbhaya') {
    // Ant: Biomechanical chitinous skull, swept antennae, serrated mandibles
    ctx.strokeStyle = '#090a0f';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(2, -9);
    ctx.lineTo(12, -22);
    ctx.lineTo(20, -19);
    ctx.moveTo(-3, -9);
    ctx.lineTo(-9, -23);
    ctx.stroke();

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-9, -6);
    ctx.lineTo(3, -11);
    ctx.lineTo(13, -3);
    ctx.lineTo(10, 7);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Serrated mandibles
    ctx.fillStyle = pal.beastHorn;
    ctx.beginPath();
    ctx.moveTo(9, 3);
    ctx.lineTo(20, 7);
    ctx.lineTo(14, 9);
    ctx.lineTo(8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (data.id === 'dinesh') {
    // Ganesha: Sculpted elephant skull, weathered ear, ivory tusk, tarnished gold crown
    ctx.fillStyle = pal.beastDark;
    ctx.beginPath();
    ctx.ellipse(-9, 1, 8, 12, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(2, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Trunk
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.quadraticCurveTo(22, 6, 15, 19);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#090a0f';
    ctx.stroke();
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = pal.beastMain;
    ctx.stroke();

    // Ornate Gold Crown
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = '#090a0f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, -9);
    ctx.lineTo(-4, -20);
    ctx.lineTo(1, -14);
    ctx.lineTo(6, -21);
    ctx.lineTo(10, -9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (data.id === 'sumit') {
    // Mouse: Lean, feral rodent skull with swept-back ears & pointed snout
    ctx.fillStyle = pal.beastDark;
    ctx.beginPath();
    ctx.ellipse(-7, -10, 6, 8, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-8, -7);
    ctx.lineTo(3, -9);
    ctx.lineTo(16, 1);
    ctx.lineTo(8, 8);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (data.id === 'vickey') {
    // Cat: Predatory panther/lynx skull, sharp ears & jaw
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-7, -6);
    ctx.lineTo(-10, -18);
    ctx.lineTo(-1, -10);
    ctx.lineTo(5, -18);
    ctx.lineTo(8, -6);
    ctx.lineTo(13, 2);
    ctx.lineTo(6, 9);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (data.id === 'adheesh') {
    // Elephant: Heavy juggernaut skull, thick wrinkled ear, long trunk & curved ivory tusks
    ctx.fillStyle = pal.beastDark;
    ctx.beginPath();
    ctx.ellipse(-10, 1, 10, 14, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(2, 0, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Heavy Trunk
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.quadraticCurveTo(26, 8, 18, 25);
    ctx.lineWidth = 8.5;
    ctx.strokeStyle = '#090a0f';
    ctx.stroke();
    ctx.lineWidth = 5.2;
    ctx.strokeStyle = pal.beastMain;
    ctx.stroke();

    // Curved Ivory Tusk
    ctx.fillStyle = pal.beastHorn;
    ctx.strokeStyle = '#090a0f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(7, 7);
    ctx.quadraticCurveTo(20, 12, 24, 2);
    ctx.quadraticCurveTo(15, 7, 7, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Intense narrow beast eye
  ctx.fillStyle = pal.eye;
  ctx.beginPath();
  ctx.moveTo(4, -3);
  ctx.lineTo(10, -5);
  ctx.lineTo(9, -1.5);
  ctx.closePath();
  ctx.fill();
}

const portraitImageCache = {};

function drawPortrait(canvas, fighter, isBeast = false) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // 1. Always prefer user-provided photo portrait (Munna.jpg, Vickey.jpg, Sumit.jpg, Adheesh.jpg) if available
  if (!isBeast && fighter.portraitSrc) {
    let img = portraitImageCache[fighter.portraitSrc];
    if (!img) {
      img = new Image();
      img.src = fighter.portraitSrc;
      portraitImageCache[fighter.portraitSrc] = img;
    }

    const renderPhoto = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (iw && ih) {
        const scale = Math.max(canvas.width / iw, canvas.height / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        const dx = (canvas.width - dw) / 2;
        const dy = Math.min(0, (canvas.height - dh) * 0.18);
        ctx.drawImage(img, dx, dy, dw, dh);

        const vig = ctx.createRadialGradient(
          canvas.width / 2,
          canvas.height / 2,
          canvas.width * 0.28,
          canvas.width / 2,
          canvas.height / 2,
          canvas.width * 0.72
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(7,8,12,0.5)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    };

    if (img.complete && img.naturalWidth > 0) {
      renderPhoto();
    } else {
      img.addEventListener('load', renderPhoto);
    }
    return;
  }

  // 2. Otherwise use _human.png / _beast.png sprite if available
  const spriteImg =
    getFighterSprite(fighter.id, isBeast, '') ||
    getFighterSprite(fighter.id, isBeast, '_walk');
  if (spriteImg) {
    const grad = ctx.createRadialGradient(
      canvas.width / 2,
      canvas.height / 2,
      6,
      canvas.width / 2,
      canvas.height / 2,
      canvas.width * 0.72
    );
    grad.addColorStop(0, fighter.palette.accent + '44');
    grad.addColorStop(1, '#080a0f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const iw = spriteImg.naturalWidth;
    const ih = spriteImg.naturalHeight;
    const scale = Math.max(canvas.width / iw, canvas.height / ih) * 1.45;
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (canvas.width - dw) / 2;
    const dy = Math.min(4, (canvas.height - dh) * 0.08);
    ctx.drawImage(spriteImg, dx, dy, dw, dh);
    return;
  }

  const grad = ctx.createRadialGradient(
    canvas.width / 2,
    canvas.height / 2,
    8,
    canvas.width / 2,
    canvas.height / 2,
    canvas.width * 0.7
  );
  grad.addColorStop(0, fighter.palette.accent + '44');
  grad.addColorStop(1, '#080a0f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const mock = {
    data: fighter,
    x: 0,
    y: 0,
    facing: 1,
    isBeast,
    state: 'idle',
    stateFrame: 0,
    hitFlash: 0,
    animOffset: 0
  };

  // Close-up face & shoulders bust framing for character select & VS screen
  ctx.save();
  const s = (canvas.width / 98.4) / fighter.stats.scale;
  ctx.translate(canvas.width * 0.48, canvas.height * 2.28);
  ctx.scale(s, s);
  drawVectorFighter(ctx, mock, 12);
  ctx.restore();
}
