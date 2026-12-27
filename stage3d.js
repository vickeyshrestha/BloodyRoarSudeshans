// Real-time 3D stage renderer (Three.js) drawn BEHIND the 2D fighter canvas.
// The fight still happens on a 2D plane: the 3D camera is solved every frame so the
// world fight-line (z = 0, y = 0) lands exactly on the 2D ground line (y = 488 of 540),
// and it mirrors the engine's Tekken-style 2D camera (pan + zoom anchored on the ground).
// Exposes window.Stage3D for engine.js (classic script) to drive.

import * as THREE from 'three';
import { GLTFLoader } from './lib/three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from './lib/three/addons/utils/SkeletonUtils.js';
import { mergeVertices, mergeGeometries } from './lib/three/addons/utils/BufferGeometryUtils.js';

const STAGE_W = 960;
const STAGE_H = 540;
const GROUND_Y_2D = 488;
const PX_PER_M = 100; // 2D pixels per world metre at the fight line
const BASE_FOV = 30; // vertical FOV that maps onto the 16:9 fight view at zoom 1
const CAM_DIST = 10;
const CAM_HEIGHT = 2.6;
const WALL_X = 7.6; // invisible walls sit at ±7.04 m (engine bounds); edge props just outside
const S = new URL('./assets/stages3d/', import.meta.url).href;
const N = new URL('./assets/npc3d/', import.meta.url).href;

const IS_MOBILE =
  (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(navigator.userAgent)) ||
  window.matchMedia('(hover: none) and (pointer: coarse)').matches;

// ---------------------------------------------------------------------------
// Show-off NPC catalogue (assets reused from the "Multiple Dragon" project, recompressed copies).
// fwd: local axis the model faces; size: longest dimension in metres.
// ---------------------------------------------------------------------------
const NPC = {
  tank: { file: 'tank_challenger_optimized.glb', fwd: 'z', size: 8, wheels: true },
  excavator: { file: 'stage1_1_excavator.glb', fwd: 'x', size: 8.5, wheels: true },
  utilityTruck: { file: 'stage2_1_utility_truck.glb', fwd: 'x', size: 7, wheels: true },
  armoredTruck: { file: 'stage5_police_truck.glb', fwd: 'z', size: 6, wheels: true },
  chopper: { file: 'nepal_news_chopper.glb', fwd: '-x', size: 13, anim: 'all' },
  jet: { file: 'player1_fighter_jet.glb', fwd: 'z', size: 17, anim: 'all' },
  crystalDragon: { file: 'crystalwing_dragon.glb', fwd: 'z', size: 12, anim: 'lv2_idle' },
  sanctumDragon: { file: 'sanctum_dragon_boss.glb', fwd: 'z', size: 14, flap: 1 },
  shadowDragon: { file: 'chovar_ko_putali.glb', fwd: 'z', size: 11, flap: 1.15 },
  violetDragon: { file: 'stage2_2_mid.glb', fwd: 'z', size: 12, flap: 0.9 },
  antlerBeast: { file: 'stage2_2_boss.glb', fwd: '-x', size: 3.6, gait: { legs: 4, hip: 0.45, amp: 0.35, freq: 4.5 } },
  raptor: { file: 'stage2_2_raptor.glb', fwd: 'z', size: 3.4, gait: { legs: 2, hip: 0.5, amp: 0.55, freq: 7.5 } },
  trike: { file: 'stage2_2_trike.glb', fwd: 'z', size: 8, gait: { legs: 4, hip: 0.42, amp: 0.32, freq: 3.2 } },
  stego: { file: 'stage2_2_stego.glb', fwd: 'z', size: 9, gait: { legs: 4, hip: 0.4, amp: 0.3, freq: 2.8 } },
  rhino: { file: 'depressed_3d_rhino.glb', fwd: 'x', size: 4.2, anim: 'all', bright: 1.9 },
  rooster: { file: 'chitwan_rooster_hen.glb', fwd: 'z', size: 0.75, bird: 0, waddle: 1, gait: { legs: 2, hip: 0.4, amp: 0.6, freq: 11 } },
  hen: { file: 'chitwan_rooster_hen.glb', fwd: 'z', size: 0.55, bird: 1, waddle: 1, gait: { legs: 2, hip: 0.38, amp: 0.6, freq: 12 } },
  trex: { file: 'trex.glb', fwd: '-z', size: 26, proc: 'trex', planarShadow: true },
  // high-detail T-rex scan, skinned at load (desktop: full 800k-tri mesh + 4K maps; phones: 360k + 2K)
  trexScan: { file: IS_MOBILE ? 'trex_scan_md.glb' : 'trex_scan_hd.glb', fwd: 'z', size: 26, proc: 'rexscan', autoRig: 'rex', pbr: true, planarShadow: true },
  roadRoller: { file: 'road_roller_truck.glb', fwd: 'z', size: 5.6, roller: true },
  t34: { file: 't34_tank.glb', fwd: 'z', size: 6.2, wheels: true },
  ghoul: { file: 'crypt_ghoul.glb', fwd: 'z', size: 2.5, bright: 0.8, gait: { legs: 2, hip: 0.46, amp: 0.42, freq: 5.2 } },
  plagueDoctor: { file: 'plague_doctor.glb', fwd: 'z', size: 2.2, bright: 1.6, gait: { legs: 2, hip: 0.44, amp: 0.3, freq: 4.4 } },
  // rigged + clips (converted from FBX): roams with Idle / Sniff / Walk / Run blended by its speed
  // Aria (rigged character, Bento clips retargeted onto her own skeleton): a fan behind the fence who
  // runs round to stay in the middle of the view and cheers, jumps, claps and shouts for the fight
  // web build: aria_web (1K / 512 maps, same mesh + rig: 5 MB instead of 19); native apps keep hd / md
  aria: { file: !window.BR_NATIVE ? 'aria_web.glb' : IS_MOBILE ? 'aria_md.glb' : 'aria_hd.glb', fwd: 'z', size: 1.66, pbr: true, anim: 'km_idle_combat_bounce', moveAnim: 'run', walkV: 3.4, actsLoop: true, fan: true,
    acts: ['km_cheer', 'km_jump_in_place', 'km_fist_pump', 'km_clap', 'shout', 'km_battle_cry', 'jump', 'km_taunt', 'km_victory', 'victory_celebration', 'km_point_forward', 'km_wave_hello', 'dance_05', 'cheer'] },
  // rigged armoured knight with sword clips (root motion stripped: the game walks him)
  knight: { file: IS_MOBILE ? 'knight_md.glb' : 'knight_hd.glb', fwd: 'z', size: 3.41, pbr: true, planarShadow: true, anim: 'idle_sword', idleAlt: 'km_warrior_idle_b_sword', moveAnim: 'km_walk_forward_sword', walkV: 2.5, acts: ['km_attack_slash_sword', 'km_parry_riposte_sword', 'victory_celebration_sword'] },
  // rigged witch (Ironhold Summit): glides about behind the fight and casts / brews / curses / cackles
  witch: { file: IS_MOBILE ? 'witch_md.glb' : 'witch_hd.glb', fwd: 'z', size: 1.72, pbr: true, anim: 'km_idle_breathe', idleAlt: 'km_idle_look_around', moveAnim: 'km_glide_walk', walkV: 0.93, castGlow: '#a24dff',
    acts: ['cast_a_spell', 'km_cast_circle_summon', 'km_cast_overhead_storm', 'km_dark_ritual', 'km_hex_brew_stir', 'km_curse_point', 'km_cackle', 'km_levitate_cast', 'km_raise_dead', 'km_hex_dance', 'km_soul_pull', 'km_drain_life', 'km_crow_call', 'km_dark_blessing'] },
  // static photo-scan standing still among the spectators behind the fence (no rig, no clips)
  xmasTree: { file: IS_MOBILE ? 'xmastree_md.glb' : 'xmastree_hd.glb', fwd: 'z', size: 5.6, pbr: true },
  lxh: { file: IS_MOBILE ? 'lxh_md.glb' : 'lxh_hd.glb', fwd: 'z', size: 1.68, pbr: true },
  // rigged samurai (own walk; Bento sword drills retargeted onto his skeleton) with a drawn katana in his
  // right hand (his own sheathed sword stays on the belt): practises kata inside the fence at Kyoto
  samurai: { file: IS_MOBILE ? 'samurai_md.glb' : 'samurai_hd.glb', fwd: 'z', size: 3.06, pbr: true, planarShadow: true, anim: 'km_guard_high_idle', idleAlt: 'idle_sword', moveAnim: 'walk', walkV: 2.3, actsLoop: true,
    katana: { bone: 'RightHand', axis: [0.684, 0.267, -0.679], edge: [0.247, -0.960, -0.128], grip: [0.0346, 0.0414, 0.0407], unit: 100 },
    acts: ['km_attack_combo', 'km_attack_overhead', 'km_attack_slash', 'km_attack_thrust', 'km_rising_cut', 'km_spin_slash', 'km_lunge_thrust_2h', 'km_parry_riposte', 'km_block', 'km_attack_overhead', 'km_attack_combo', 'bow'] },
  // rigged dragonkin brawler (own walk; Bento clips retargeted): Ironhold Summit, beside the witch
  dragonkin: { file: IS_MOBILE ? 'dragonkin_md.glb' : 'dragonkin_hd.glb', fwd: 'z', size: 2.0, pbr: true, anim: 'km_warrior_idle_b_inplace', idleAlt: 'km_guard_high_idle', moveAnim: 'walk', walkV: 1.4,
    acts: ['km_victory', 'angry_01', 'km_kick_push', 'front_kick_01', 'km_shoulder_charge_inplace', 'km_rally_troops', 'km_victory', 'km_kick_push'] },
  // rigged holiday fans (own skeletons, Bento cheer clips retargeted): cheer behind the fence on every stage with spectators
  mrsClaus: { file: IS_MOBILE ? 'mrsclaus_md.glb' : 'mrsclaus_hd.glb', fwd: 'z', size: 1.62, pbr: true, anim: 'km_idle_combat_bounce', acts: ['km_cheer', 'km_jump_in_place', 'km_fist_pump', 'km_clap', 'shout', 'km_battle_cry', 'jump', 'km_taunt', 'km_victory', 'victory_celebration', 'km_point_forward', 'km_wave_hello', 'dance_05', 'cheer'] },
  elfGirl: { file: IS_MOBILE ? 'elfgirl_md.glb' : 'elfgirl_hd.glb', fwd: 'z', size: 1.6, pbr: true, anim: 'km_idle_combat_bounce', acts: ['km_cheer', 'km_jump_in_place', 'km_fist_pump', 'km_clap', 'shout', 'km_battle_cry', 'jump', 'km_taunt', 'km_victory', 'victory_celebration', 'km_point_forward', 'km_wave_hello', 'dance_05', 'cheer'] },
  // rigged kunoichi (own walk / run; Bento idles retargeted): prowls behind the Kyoto fence
  kunoichi: { file: IS_MOBILE ? 'kunoichi_md.glb' : 'kunoichi_hd.glb', fwd: 'z', size: 1.68, pbr: true, anim: 'km_idle_relaxed', idleAlt: 'km_sneak_inplace', moveAnim: 'walk', walkV: 1.4, runAnim: 'run', runV: 4.2 },
  // rigged stone golem (own walk / run; Bento idles retargeted): strides round behind the Swan Lake fence
  golem: { file: IS_MOBILE ? 'golem_md.glb' : 'golem_hd.glb', fwd: 'z', size: 4.94, pbr: true, planarShadow: true, anim: 'km_warrior_idle_b_inplace', idleAlt: 'km_idle_relaxed', moveAnim: 'walk', walkV: 2.47, runAnim: 'run', runV: 6.76,
    acts: ['km_victory', 'angry_01'] },
  // rigged cyberpunk bystander (own walk; Bento everyday idles retargeted): strolls about behind the fence
  // and stops to look around, fold his arms, stretch, scratch, laugh, wait
  cyberpunk: { file: IS_MOBILE ? 'cyberpunk_md.glb' : 'cyberpunk_hd.glb', fwd: 'z', size: 1.8, pbr: true, anim: 'km_idle_relaxed', idleAlt: 'idle_contrapposto', moveAnim: 'walk', walkV: 1.3,
    acts: ['look_around', 'fold_arms', 'scratch', 'warm_up', 'laugh_01', 'wait', 'agree', 'standing_relax'] },
  // rigged old fisherman (same everyday idles): ambles about behind the fence
  fisherman: { file: IS_MOBILE ? 'fisherman_md.glb' : 'fisherman_hd.glb', fwd: 'z', size: 1.76, pbr: true, anim: 'km_idle_relaxed', idleAlt: 'standing_relax', moveAnim: 'walk', walkV: 1.3,
    acts: ['look_around', 'fold_arms', 'scratch', 'warm_up', 'laugh_01', 'wait', 'agree', 'idle_contrapposto'] },
  // rigged space marine (own walk / run; Bento soldier idles retargeted): Las Vegas, inside the fence. 45%
  // larger than life-size (1.85 -> 2.68 m; walk / run speeds scaled with the stride so the feet don't slide)
  spaceMarine: { file: IS_MOBILE ? 'spacemarine_md.glb' : 'spacemarine_hd.glb', fwd: 'z', size: 2.68, pbr: true, planarShadow: true, anim: 'km_warrior_idle_b_inplace', idleAlt: 'km_idle_relaxed', moveAnim: 'walk', walkV: 2.03, runAnim: 'run', runV: 6.38,
    acts: ['km_salute_formal', 'look_around', 'km_rally_troops', 'fold_arms', 'warm_up', 'agree', 'km_victory'] },
  // rigged mummy (own walk / run; witch dark-magic clips retargeted): Bonegate Crypt, follows the view
  mummy: { file: IS_MOBILE ? 'mummy_md.glb' : 'mummy_hd.glb', fwd: 'z', size: 2.78, pbr: true, planarShadow: true, anim: 'km_idle_breathe', idleAlt: 'km_idle_look_around', moveAnim: 'walk', walkV: 1.95, runAnim: 'run', runV: 6.3,
    acts: ['km_raise_dead', 'km_soul_pull', 'km_drain_life', 'km_curse_point', 'km_dark_ritual', 'km_cast_overhead_storm', 'km_hex_dance'] },
  // rigged vampire (own walk / run; sneak + witch dark-magic clips retargeted): Aldermoor Hollow, inside the
  // fence behind the fight, hunched and reaching toward the nearest fighter as if about to bite
  vampire: { file: IS_MOBILE ? 'vampire_md.glb' : 'vampire_hd.glb', fwd: 'z', size: 3.24, pbr: true, planarShadow: true, anim: 'km_sneak_inplace', idleAlt: 'km_idle_look_around', moveAnim: 'walk', walkV: 2.3, runAnim: 'run', runV: 7.3,
    acts: ['km_drain_life', 'km_soul_pull', 'km_curse_point', 'km_cackle', 'km_taunt', 'km_drain_life', 'km_soul_pull'] },
  // rigged witch tourist (own walk / run; cheer + held selfie / photo poses retargeted) with a phone in her
  // right hand: Pacific Reef, follows the view behind the fence, snaps selfies and flash photos of the fight
  tourist: { file: IS_MOBILE ? 'tourist_md.glb' : 'tourist_hd.glb', fwd: 'z', size: 1.68, pbr: true, anim: 'km_idle_relaxed', idleAlt: 'look_around', moveAnim: 'walk', walkV: 1.3, runAnim: 'run', runV: 4.2,
    phone: 'RightHand', flash: true, acts: ['photo', 'selfie', 'photo', 'km_wave_hello', 'selfie', 'photo', 'km_point_forward', 'km_cheer'] },
  // rigged alpaca (own idle / chew / alert / walk / run clips): grazes inside the Stonehaven fence
  alpaca: { file: IS_MOBILE ? 'alpaca_md.glb' : 'alpaca_hd.glb', fwd: 'z', size: 1.8, pbr: true, planarShadow: true, anim: 'idle', moveAnim: 'walk', walkV: 1.0, runAnim: 'run', runV: 4.2 },
  // rigged labrador (own idle / eat / wag-tail / walk / run clips): Angel City Overpass, inside the fence,
  // trots round to stay in the middle of the view, then stands watching the fight, eating or wagging
  labrador: { file: IS_MOBILE ? 'labrador_md.glb' : 'labrador_hd.glb', fwd: 'z', size: 1.05, pbr: true, anim: 'idle', idleAlt: 'wag-tail', moveAnim: 'walk', walkV: 1.25, runAnim: 'run', runV: 4.6,
    acts: ['eat', 'wag-tail', 'eat', 'wag-tail', 'eat'] },
  // rigged grizzly (own idle / walk / run / lie-down / roar clips): Raptor Ridge, inside the fence behind the
  // fight, follows the view round; at stops it idles, lies down (and gets up: the clip played backwards)
  // or roars, and it always roars at the match-ending K.O. (bear: its own clip handling, updateBear)
  bear: { file: IS_MOBILE ? 'bear_md.glb' : 'bear_hd.glb', fwd: 'z', size: 2.4, pbr: true, anim: 'idle', moveAnim: 'walk', walkV: 1.4, runAnim: 'run', runV: 5.4, bear: true, planarShadow: true },
  // Raptor Ridge playmates (mode 'play'): they chase each other round the valley floor beyond the fence.
  // Rigged velociraptor (own idle / move / sprint / roar / bite / taunt clips; ships untextured, so its
  // skin is painted in the shader: dinoSkin) and a rigged carnotaurus (own idle / walk / roar; it runs
  // on the walk clip sped up). walkV / runV: ground speed the clips are authored for (no foot slide);
  // playV: top speed in the chase (the clip is sped up to match). planarShadow: the sun-projected
  // ground shadow the T-rex uses (no shadow maps in this renderer)
  raptorRig: { file: 'raptor_rig.glb', fwd: 'z', size: 5, pbr: true, planarShadow: true, skin: 'raptor', anim: 'Idle', idleAlt: 'Idle_2', moveAnim: 'Move', walkV: 3.75, runAnim: 'Sprint', runV: 5.3, playV: 9.5,
    acts: ['Roar', 'Taunt', 'Bite', 'Idle_2', 'Bite2', 'Roar'] },
  carno: { file: IS_MOBILE ? 'carno_md.glb' : 'carno_hd.glb', fwd: 'z', size: 8.5, pbr: true, planarShadow: true, anim: 'idle', moveAnim: 'walk', walkV: 5.9, runAnim: 'walk', runV: 5.9, playV: 9,
    acts: ['Road', 'idle', 'Road'], roarClip: 'Road' },
  dog: { file: 'german_shepherd.glb', fwd: 'z', size: 1.73, planarShadow: true, anim: 'Idle', idleAlt: 'Sniff', moveAnim: 'Walk', walkV: 1.95, runAnim: 'Run', runV: 6.9 }
};


// ---------------------------------------------------------------------------
// Stage definitions
// floor.glb: a scanned floor patch scaled up under the fighters; floor.proc: procedural surface.
// props: big backdrop models. fit = [axis, metres]; ground = vertex-height percentile used as
// the model's ground level (photogrammetry has junk "skirts" far below the real ground).
// edge: physical feature placed at the invisible arena walls.
// ---------------------------------------------------------------------------
const STAGES = [
  {
    id: 'jackpot', fence: 'iron_b', name: 'NEON JACKPOT STRIP', tag: 'Las Vegas • Midnight', night: true,
    sky: ['#0c0626', '#7a3a8c', '#1a0c22'], fog: ['#3a1c48', 160, 1100],
    hemi: ['#d8c8ff', '#4a3a40', 1.75], sun: ['#ffe2c0', 1.35, [-0.4, 0.8, 0.5]],
    floor: { proc: 'concrete', ground: '#3a3a3e', size: [42, 50] }, edge: 'neon',   // deep enough to reach under the Welcome sign
    pano: { file: 'las_vegas', rot: 0.15, shift: -0.04, zoom: 1.25, sunU: 0.72, ground: false }, 
    props: [
      { file: 'vegas.glb', fit: ['y', 13], pos: [12.5, 0, -26], rotY: -Math.PI / 2 - 0.5, ground: 0.0,
        marquee: { mat: 'Board Material', axes: ['y', 'z'], bands: 22, speed: 1.4, period: 9, glow: 1.5 } }   // chasing bulbs
    ],
    lights: [['#ff2fd2', 3.2, [-6, 3.5, -4], 26], ['#20e3ff', 3.0, [6, 3.5, -5], 26], ['#ffd9a0', 2.6, [0, 6, 3], 30]],
    npcs: [
      // inside the fence, behind the fight: keeps to the middle of the view (jogs back when it moves away),
      // stopping to run through his clips; in front of the truck's lane (z -11)
      { type: 'spaceMarine', mode: 'roam', x: [-2, 2], z: [-8.8, -8], speed: 2.0, turn: 1.4, pause: [5, 9], look: 0.15, faceArena: true, keepAway: 3.2, followView: { r: [7.8, 8.8], off: 0, spread: 0.16, rejoin: 1.0, runFar: 3.0 } },
      { type: 'aria', mode: 'roam', x: [-2, 2], z: [-15, -14.5], speed: 3.2, turn: 3.2, pause: [7, 13], look: 0.1, faceArena: true, followView: { r: [14.0, 14.5], off: 0, spread: 0.12, rejoin: 1.0, tight: true } },   // fan behind the fence, kept centred
      { type: 'armoredTruck', mode: 'patrol', z: -11, x: [-13, 13], speed: 3.5 }
    ],
    weather: ['sunny', 'rain'], accent: '#ff2fd2'
  },
  {
    id: 'skydeck', fence: 'factory_rail', name: 'MANHATTAN SKYDECK', tag: 'New York • Rooftop at Dusk',
    sky: ['#22325e', '#f0b48c', '#2a1b2b'], fog: ['#c9a28e', 2600, 9000], keepFar: true,
    // Sun sits on the panorama's sunset glow (low, behind the skyline): long shadows toward camera
    hemi: ['#ffd7b0', '#433044', 1.1], sun: ['#ffb27a', 1.6, [0.19, 0.34, -0.95]],
    floor: { proc: 'helipad', elevated: true }, edge: 'barrier',
    // Distant Manhattan is a flat 360° equirectangular photo on the sky sphere (1 draw call): no city
    // meshes, no skyline band. rot turns it so downtown + the sunset face the default camera and the
    // Brooklyn Bridge / Statue of Liberty swing in as the arena rotates; shift drops the horizon
    // slightly below eye level so the helipad reads as elevated.
    pano: { file: 'manhattan_skydeck', rot: 0.15, shift: -0.09, zoom: 1.4, sunU: 0.43 }, 
    props: [],
    npcs: [
      { type: 'aria', mode: 'roam', x: [-2, 2], z: [-15, -14.5], speed: 3.2, turn: 3.2, pause: [7, 13], look: 0.1, faceArena: true, followView: { r: [14.0, 14.5], off: 0, spread: 0.12, rejoin: 1.0, tight: true } },   // fan behind the fence, kept centred
      { type: 'chopper', mode: 'orbit', center: [-4, 7.5, -52], radius: [22, 8], speed: 0.16 },   // small loop that stays in frame
      // two military jets on low passes, well inside the frame
      { type: 'jet', mode: 'flyby', y: 7, z: -105, speed: 80, every: [1.5, 3.5], spread: 6 },
      { type: 'jet', mode: 'flyby', y: 9, z: -130, speed: 95, every: [2.5, 5], spread: 6 }
    ],
    weather: ['sunny', 'rain'], accent: '#ff9b5c'
  },
  {
    id: 'overpass', fence: 'balcony', name: 'ANGEL CITY OVERPASS', tag: 'Los Angeles • Freeway Nights', night: true,
    sky: ['#020611', '#16324f', '#04070d'], fog: ['#0e1d2d', 60, 520],
    hemi: ['#6fa8ff', '#0b0f18', 0.95], sun: ['#9fc6ff', 0.6, [0.3, 0.8, 0.4]],
    floor: { proc: 'asphalt', elevated: true }, edge: 'barrier',
    pano: { file: 'los_angeles_night', rot: -0.06, shift: -0.09, zoom: 1.4 }, 
    props: [],
    lights: [['#ffb347', 2.0, [-7, 4.5, -4], 18], ['#7fd0ff', 1.6, [7, 4.5, -4], 18]],
    npcs: [
      { type: 't34', mode: 'roam', x: [-14, 14], z: [-22.5, -19.5], speed: 2.4, turn: 0.35, pause: [2, 5], look: 0 },
      { type: 'lxh', mode: 'idle', facing: true, pos: [1.4, 0, -14.4] },   // still figure behind the fence
      // labrador inside the fence: follows the view round (runs when it is far off, walks the last bit)
      { type: 'labrador', mode: 'roam', x: [-2, 2], z: [-8, -7], speed: 1.25, burst: 1.2, turn: 2.6, pause: [4, 8], look: 0.25, faceArena: true, keepAway: 1.2, followView: { r: [6.8, 8.2], off: 0, spread: 0.22, rejoin: 1.0, runFar: 3.4 } }
    ],
    weather: ['sunny', 'rain'], accent: '#38b6ff'
  },
  {
    id: 'bonegate', fence: 'iron_a', name: 'BONEGATE CRYPT', tag: 'Forsaken Catacombs', night: true,
    sky: ['#1a0a06', '#5a1e0c', '#120604'], fog: ['#3a160c', 40, 260],
    hemi: ['#ffc2a0', '#2a1410', 1.05], sun: ['#ff9a5a', 0.85, [0.2, 0.75, -0.6]],
    floor: { glb: 'floor_rock.glb', ground: '#2a2622' }, edge: 'pillar',
    pano: { file: 'bonegate_crypt', rot: 0.25, shift: -0.035, zoom: 3.64 }, 
    props: [
      { file: 'decor_rock.glb', fit: ['x', 3.4], pos: [-11, 0, -8], rotY: 0.6, ground: 0.0 },
      { file: 'decor_root.glb', fit: ['x', 6], pos: [10.5, 0, -9], rotY: -0.4, ground: 0.0 }
    ],
    lights: [['#ff7a2a', 2.6, [-WALL_X, 3.4, -1], 14, 'flicker'], ['#ff7a2a', 2.6, [WALL_X, 3.4, -1], 14, 'flicker'],
      ['#ffb060', 1.8, [5, 2.6, -16.2], 11, 'flicker']], // the plague doctor's lantern
    npcs: [
      // both stalk the crypt floor on procedurally swinging legs, stopping now and then to look round
      { type: 'ghoul', mode: 'roam', x: [-8, -1.5], z: [-18, -15], speed: 1.0, turn: 0.6, pause: [1.5, 4], look: 0.5 },
      { type: 'plagueDoctor', mode: 'roam', x: [2, 8], z: [-18, -15], speed: 0.8, turn: 0.5, pause: [2, 5], look: 0.4 },
      // mummy inside the fence (~12 m behind the fight, 1.5x size): shambles / runs round to the middle
      // of the view, then curses the fight
      { type: 'mummy', mode: 'roam', x: [-2, 2], z: [-12, -11.5], speed: 1.95, turn: 1.4, pause: [5, 9], look: 0.15, faceArena: true, keepAway: 3.2, followView: { r: [11.4, 12.2], off: 0, spread: 0.12, rejoin: 1.0, runFar: 3.0, tight: true } }
    ],
    crowd: false,
    weather: ['sunny'], accent: '#7dffb6'
  },
  {
    id: 'swanlake', fence: 'cc0_iron', name: 'SWAN LAKE CITADEL', tag: 'Schwerin • Golden Hour',
    sky: ['#3d6fb0', '#ffd39a', '#5e7d9c'], fog: ['#e8c9a2', 140, 1000],
    hemi: ['#fff1d6', '#4b5a3a', 1.15], sun: ['#ffcf8a', 1.7, [0.6, 0.45, -0.6]], sunDisc: true,
    // palace terrace above the lake (like Manhattan's rooftop): the photo backdrop carries the water
    // the terrace runs out 75 m each way and dissolves into the lake photo from ~24 m: its edge never
    // shows as the arena rotates
    floor: { tex: 'floor_mossy', tile: [3.0, 2.4], bright: 1.25, elevated: true, size: [150, 150] }, edge: 'hedge',
    pano: { file: 'schwerin', rot: 0.24, shift: -0.14, zoom: 4.2, sunU: 0.28, fade: [24, 72] }, 
    props: [],
    npcs: [
      // stone golem behind the spectators: walks / runs round to stay in the middle of the view
      { type: 'golem', mode: 'roam', x: [-2, 2], z: [-19.5, -18.5], speed: 2.47, burst: 1.6, turn: 1.2, pause: [5, 10], look: 0.15, faceArena: true, followView: { r: [18.5, 19.5], off: 0, spread: 0.14, rejoin: 1.0, runFar: 2.5 } }
    ],
    weather: ['sunny', 'sunny', 'rain'], accent: '#ffcf8a'
  },
  {
    id: 'tidebreaker', fence: 'trench_wood', name: 'TIDEBREAKER ISLE', tag: 'Pacific Reef • Open Sea',
    sky: ['#2b6fc2', '#bfe6ff', '#3d7fae'], fog: ['#b9dcf0', 180, 1300],
    hemi: ['#ffffff', '#2c5a6e', 1.1], sun: ['#fff4d8', 1.8, [-0.5, 0.75, -0.3]], sunDisc: true,
    // sea-view deck (like Manhattan's rooftop): the photo backdrop carries the ocean
    floor: { tex: 'floor_beach', tile: [3.2, 3.1], elevated: true }, edge: 'posts',
    pano: { file: 'pacific_reef', rot: 0.05, shift: -0.06, zoom: 1.4, sunU: 0.18 }, 
    props: [],
    npcs: [
      // witch tourist behind the fence: walks / runs round to stay in the middle of the view, snapping photos
      { type: 'tourist', mode: 'roam', x: [-2, 2], z: [-15, -14.5], speed: 1.4, turn: 2.2, pause: [6, 11], look: 0.1, faceArena: true, followView: { r: [14.2, 14.8], off: 0, spread: 0.12, rejoin: 1.0, tight: true, runFar: 3.0 } },
      // tall Christmas tree behind the fence, left of the spectators
      { type: 'xmasTree', mode: 'idle', pos: [Math.cos(-Math.PI / 2 - 0.6) * 17.5, 0, Math.sin(-Math.PI / 2 - 0.6) * 17.5] }
    ],
    weather: ['sunny', 'rain'], accent: '#3fd4ff'
  },
  {
    id: 'ironhold', fence: 'concrete', name: 'IRONHOLD SUMMIT', tag: 'Frostfang Peaks • Fortress',
    sky: ['#4a5d7a', '#c9d6e6', '#6d7b8c'], fog: ['#c3cedb', 60, 420],
    hemi: ['#e8f0ff', '#3f3a36', 1.1], sun: ['#ffffff', 1.4, [0.5, 0.6, 0.3]],
    // fortress rampart terrace (like Manhattan's rooftop): no 3D ground / trees, just the peaks photo
    floor: { tex: 'floor_snow', tile: [14.8, 19.3], elevated: true }, edge: 'pillar',
    pano: { file: 'frostfang_peaks', rot: 0.07, shift: -0.12, zoom: 4.2, sunU: 0.64 }, 
    props: [],
    lights: [['#ff9a4a', 1.6, [-WALL_X, 3.4, -1], 12, 'flicker'], ['#ff9a4a', 1.6, [WALL_X, 3.4, -1], 12, 'flicker']],
    // no spectators: the witch has the rampart to herself - inside the fence, ~10 m behind the fight
    // line, following the view round like the Stonehaven knight and working her spells at each stop
    npcs: [
      // separate lanes so their paths never cross: the witch keeps the outer ring just inside the fence,
      // a little left of the view; the dragonkin the inner ring, in the middle of the view
      { type: 'witch', mode: 'roam', x: [-4, -2], z: [-12, -11.5], speed: 0.9, turn: 1.0, pause: [5, 9], look: 0.1, faceArena: true, keepAway: 3.5, followView: { r: [11.4, 12.2], off: -0.4, spread: 0.08, rejoin: 1.0, tight: true } },
      { type: 'dragonkin', mode: 'roam', x: [-1, 1], z: [-9.8, -8.8], speed: 1.4, turn: 1.3, pause: [5, 9], look: 0.1, faceArena: true, keepAway: 3.5, followView: { r: [8.8, 9.8], off: 0, spread: 0.08, rejoin: 1.0, runFar: 2.6 } }
    ],
    crowd: false,
    weather: ['snow', 'snow', 'sunny'], accent: '#cfe3ff'
  },
  {
    id: 'vermilion', fence: 'iron', name: 'VERMILION SHRINE', tag: 'Kyoto • Sacred Grounds',
    sky: ['#4f86c9', '#f7e1c0', '#7d9a7a'], fog: ['#e6d9be', 110, 800],
    hemi: ['#fff6e2', '#46563a', 1.15], sun: ['#ffe2b0', 1.6, [-0.5, 0.6, -0.4]], sunDisc: true,
    floor: { glb: 'floor_mud.glb', cliff: '#4a3d30' }, edge: 'lanterns',
    pano: { file: 'kyoto', rot: 0.1, shift: -0.1, zoom: 2.38, sunU: 0.72 }, 
    props: [],
    npcs: [
      { type: 'dog', mode: 'roam', x: [-8, 8], z: [-6.5, -4.2], speed: 2.4, burst: 1.4, turn: 2.2, pause: [1.5, 4.5], look: 0.6 },
      { type: 'dog', mode: 'roam', x: [-9, 9], z: [-7, -4.5], speed: 1.6, burst: 0.6, turn: 1.8, pause: [2.5, 6], look: 0.4 },
      // samurai drilling sword kata inside the fence, behind the dogs' run and kept clear of them
      // kunoichi walking and sprinting about behind the fence
      { type: 'kunoichi', mode: 'roam', x: [-9, 9], z: [-16.5, -15], speed: 1.5, burst: 2.2, turn: 2.4, pause: [1.5, 4.5], look: 0.3 },
      { type: 'samurai', mode: 'roam', x: [-2, 2], z: [-10.5, -9.5], speed: 2.2, turn: 1.1, pause: [7, 12], look: 0.1, faceArena: true, keepAway: 3.5, followView: { r: [9.5, 11], off: 0, spread: 0.16, rejoin: 1.0 } }
    ],
    weather: ['sunny', 'rain'], accent: '#ff5a3c'
  },
  {
    id: 'raptor', fence: 'trench_wood', name: 'RAPTOR RIDGE', tag: 'Lost Valley • Prehistoric Pass',
    sky: ['#4c87c4', '#e9f0d8', '#7d8f6a'], fog: ['#d9e3c8', 70, 480],
    hemi: ['#fffbe8', '#4d5a33', 1.1], sun: ['#fff0c8', 1.7, [0.4, 0.7, 0.2]], sunDisc: true,
    // CC0 rocky-trail PBR set (Poly Haven), tiled without visible repeats (the old trail scan was full of cracks)
    floor: { tex: 'floor_trail', tile: [3.6, 3.6], size: [110, 110], ground: '#5b5a3c' }, edge: 'rocks',
    pano: { file: 'lost_valley', rot: 0.22, shift: -0.21, zoom: 4.9, sunU: 0.58 }, 
    props: [],
    npcs: [
      // The T-rex roams the valley in front of the camera: when the arena turns it walks round (on an
      // arc outside the arena) to stay in view, slightly right of centre
      { type: 'trexScan', mode: 'roam', x: [-4, 28], z: [-42, -36], speed: 3.2, turn: 0.4, pause: [2.5, 6], look: 0.25, roar: true, roarAtPlayers: true, followView: { r: [36, 44], off: -0.3, spread: 0.22 } },
      // a raptor and a carnotaurus playing tag on the valley floor beyond the fence, always in view
      { type: 'raptorRig', mode: 'play', play: 'p1', pos: [-5, -22] },
      { type: 'carno', mode: 'play', play: 'p1', pos: [6, -25] },
      // grizzly inside the fence, ~9-10 m behind the fight line (never reaches the fighters), kept in view
      { type: 'bear', mode: 'roam', x: [-2, 2], z: [-10.5, -9.5], speed: 1.4, burst: 1.3, turn: 1.6, pause: [6, 11], look: 0.15, faceArena: true, keepAway: 2, followView: { r: [9, 10.8], off: 0.08, spread: 0.2, rejoin: 1.0, runFar: 3.2 } }
    ],
    crowd: false,
    weather: ['sunny', 'rain'], accent: '#c7e35a'
  },
  {
    id: 'westminster', fence: 'cc0_iron', name: 'WESTMINSTER WARZONE', tag: 'London • Under Siege',
    sky: ['#3a4250', '#a9a39a', '#4b4c4c'], fog: ['#9a978f', 110, 860],
    hemi: ['#e6e8ef', '#3d362f', 1.1], sun: ['#fff1dc', 1.2, [0.3, 0.6, -0.5]],
    floor: { glb: 'floor_mud.glb', cliff: '#4a3d30' }, edge: 'sandbags',
    pano: { file: 'london', rot: 0.17, shift: -0.105, zoom: 1.4, sunU: 0.4 }, 
    props: [],
    npcs: [
      { type: 'aria', mode: 'roam', x: [-2, 2], z: [-15, -14.5], speed: 3.2, turn: 3.2, pause: [7, 13], look: 0.1, faceArena: true, followView: { r: [14.0, 14.5], off: 0, spread: 0.12, rejoin: 1.0, tight: true } },   // fan behind the fence, kept centred
      { type: 'tank', mode: 'patrol', z: -11, x: [-13, 13], speed: 2.6 },
      { type: 'excavator', mode: 'idle', pos: [-13, 0, -15], heading: 0.5 },
      { type: 'armoredTruck', mode: 'patrol', z: -17, x: [-20, 20], speed: 5, startDir: -1 },
      { type: 'chopper', mode: 'orbit', center: [20, 30, -90], radius: [55, 20], speed: 0.15 }
    ],
    weather: ['rain', 'rain', 'sunny'], accent: '#d6c19a'
  },
  {
    id: 'aldermoor', fence: 'iron_a', name: 'ALDERMOOR HOLLOW', tag: 'Gothic Hamlet • Moonrise', night: true,
    sky: ['#070b1c', '#33406a', '#0c1020'], fog: ['#1f2742', 35, 230],
    hemi: ['#b4c3ff', '#2a2c20', 1.15], sun: ['#d6e0ff', 1.0, [-0.3, 0.7, -0.6]], moonDisc: true,
    floor: { glb: 'floor_trail.glb', ground: '#2f3324' }, edge: 'rocks',
    pano: { file: 'gothic_hamlet', rot: 0.25, shift: 0.0, zoom: 1.8, sunU: 0.6 }, 
    props: [{ file: 'elderbloom.glb', fit: ['x', 110], pos: [8, 1.05, -88], rotY: 0.2, groundAt: 1.0,
      // landscape tiles nearest the arena slope up through the fight floor (a bare raised slab)
      dropMeshes: ['LandscapeComponent_43_1', 'LandscapeComponent_44_1', 'LandscapeComponent_45_1'],
      twoSided: ['Roof', 'Wooden_Beam', 'Brick_Wall', 'Modular_Building_Door', 'Modular_Fence'] }],
    lights: [['#ffb46b', 1.4, [-WALL_X, 2.8, -1], 12, 'flicker']],
    npcs: [
      { type: 'rhino', mode: 'patrol', front: true, z: -15.5, x: [-12, 12], speed: 2.2 },
      { type: 'rhino', mode: 'patrol', front: true, z: -18.5, x: [-14, 10], speed: 1.6, startDir: -1 },
      { type: 'rhino', mode: 'patrol', front: true, z: -22, x: [-8, 14], speed: 1.9 },
      // vampire stalking the fight from ~8.5 m behind it (inside the fence), kept in the middle of the view
      { type: 'vampire', mode: 'roam', x: [-2, 2], z: [-9, -8], speed: 2.2, turn: 1.6, pause: [5, 9], look: 0.05, faceArena: true, stalk: true, followView: { r: [8, 9], off: 0, spread: 0.14, rejoin: 1.0, runFar: 3.0 } }
    ],
    crowd: false,
    weather: ['sunny'], accent: '#9fb2ff'
  },
  {
    id: 'stonehaven', fence: 'trench_wood', name: 'STONEHAVEN HAMLET', tag: 'Cliffside Village • Overcast',
    sky: ['#5b6f86', '#d5d9d2', '#6f7564'], fog: ['#c4c8bd', 60, 380],
    hemi: ['#f4f6ff', '#4a4430', 1.15], sun: ['#fff1d8', 1.3, [0.5, 0.7, 0.3]],
    floor: { proc: 'grass', ground: '#536b30' }, edge: 'rocks',
    pano: { file: 'cliffside_village', rot: 0.12, shift: -0.24, zoom: 7.0, sunU: 0.57, ground: false }, 
    props: [],
    npcs: [
      // Just the road roller working the village green: drums roll, the front frame steers. Its lane stays
      // on the grass deck (which ends at z -23; this photo has no ground of its own) and behind the fence
      { type: 'roadRoller', mode: 'roam', x: [-15, 15], z: [-19.2, -18], speed: 1.7, turn: 0.32, pause: [1.5, 4], look: 0, keepAway: 8 },
      // the knight stays inside the fence but ~10 m behind the fight line (never near the fighters);
      // like the Raptor Ridge T-rex he walks round to stay in the middle of the view when the arena
      // turns, and at each stop faces the fight and runs a sword drill (slash / parry / flourish)
      { type: 'knight', mode: 'roam', x: [-2, 2], z: [-10.5, -9.5], speed: 2.5, turn: 1.1, pause: [4.5, 8], look: 0.12, faceArena: true, keepAway: 8, followView: { r: [9.5, 11], off: 0, spread: 0.16, rejoin: 1.0 } },
      // four alpacas grazing inside the fence, well apart, behind / beside the fight; they bump into
      // nothing (each other or the knight) and trot off a few metres when the knight comes near
      { type: 'alpaca', mode: 'graze', pos: [-7.8, -6.2] },
      { type: 'alpaca', mode: 'graze', pos: [-4.8, -10.2] },
      { type: 'alpaca', mode: 'graze', pos: [4.6, -9.8] },
      { type: 'alpaca', mode: 'graze', pos: [7.9, -6] }
    ],
    crowd: false,
    weather: ['sunny', 'rain'], accent: '#e0c27a'
  }
];

// ---------------------------------------------------------------------------
// Renderer & scene state
// ---------------------------------------------------------------------------
let renderer = null;
let scene = null;
let camera = null;
let skyMesh = null;

// ---------------------------------------------------------------------------
// Backdrop fog: on photo (pano) stages, distance fog fades geometry toward the backdrop pixel
// that lies behind it (same projection as the sky dome) instead of a flat colour. The far ground
// and the arena perimeter therefore dissolve into the 360° photo with no visible line or
// brightness step, whichever way the camera orbits. One extra texture fetch, only where fogged.
// ---------------------------------------------------------------------------
const PANO_GLSL = /* glsl */ `
  vec3 brPanoSample(sampler2D map, vec3 d, float rot, float shift, float zoom, float az) {
    float rel = mod(atan(d.z, d.x) - az + 3.14159265, 6.28318531) - 3.14159265;
    vec2 uv = vec2(fract((az + rel * zoom) * 0.15915494 + 0.5 + rot),
                   clamp(asin(clamp(d.y, -1.0, 1.0)) * zoom * 0.31830989 + 0.5 + shift, 0.001, 0.999));
    vec3 pc = texture2D(map, uv).rgb;
    // zoomed out far enough, the photo's left/right edges meet on screen: soft mirrored join
    if (uv.x < 0.08) pc = mix(texture2D(map, vec2(1.0 - uv.x, uv.y)).rgb, pc, smoothstep(0.0, 1.0, uv.x / 0.08));
    return pc;
  }`;
const PANO_FOG = {};   // shared uniform objects (filled with the sky dome's own uniforms in makeSky)
{
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex += '\n#ifdef USE_FOG\n  varying vec3 vBrFogDir;\n#endif\n';
  // view-space offset -> world direction (inverse view rotation): works for skinned / instanced / sprites
  C.fog_vertex += '\n#ifdef USE_FOG\n  vBrFogDir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif\n';
  C.fog_pars_fragment += `
#ifdef USE_FOG
  varying vec3 vBrFogDir;
  uniform sampler2D brPfMap; uniform float brPfOn; uniform float brPfRot; uniform float brPfShift;
  uniform float brPfZoom; uniform float brPfAz; uniform vec3 brPfTint; uniform vec2 brPfGround;
  ${PANO_GLSL}
#endif
`;
  C.fog_fragment = `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  vec3 brFogC = fogColor;
  if ( brPfOn > 0.5 ) {
    // ground-level surfaces past the arena dissolve into the photo's own ground over a wide band
    // (tall things - props, animals, fences - keep the ordinary distance fog)
    float brGy = 1.0 - smoothstep( 0.6, 2.5, cameraPosition.y + vBrFogDir.y );
    fogFactor = max( fogFactor, brGy * smoothstep( brPfGround.x, brPfGround.y, length( vBrFogDir ) ) );
  }
  if ( brPfOn > 0.5 && fogFactor > 0.002 )
    brFogC = linearToOutputTexel( vec4( brPanoSample( brPfMap, normalize( vBrFogDir ), brPfRot, brPfShift, brPfZoom, brPfAz ) * brPfTint, 1.0 ) ).rgb;
  gl_FragColor.rgb = mix( gl_FragColor.rgb, brFogC, fogFactor );
#endif
`;
  // every material picks up the shared uniforms (chained with any material-specific hook)
  const addPanoFog = (sh) => { if (PANO_FOG.brPfMap) Object.assign(sh.uniforms, PANO_FOG); };
  const proto = THREE.Material.prototype;
  Object.defineProperty(proto, 'onBeforeCompile', {
    configurable: true,
    get() { return this._brObc || addPanoFog; },
    set(fn) {
      if (!fn || fn === addPanoFog) { this._brObc = null; return; }
      if (fn._brWrapped) { this._brObc = fn; return; }
      const w = function (sh, r) { fn.call(this, sh, r); addPanoFog(sh); };
      w._brWrapped = true;
      w.toString = () => fn.toString();   // keeps three's default program cache key per hook
      this._brObc = w;
    }
  });
}
let hemi = null;
let sun = null;
let frameEl = null;
let gameCanvasEl = null;
let glCanvas = null;
let stageRoot = null;
let currentIdx = -1;
let loadingIdx = -1;
let loadToken = 0;
let pendingLoad = null;
let weatherPreset = 'sunny';
let mode = 'menu';
let modeT = 0;
let focusX = 0; // metres, fighters' midpoint
let viewX = 0; // metres, 2D camera centre
let viewZoom = 1;
let shakeAmt = 0;
let excitement = 0.15;
let pixelRatio = 1;
let lastNow = performance.now();
let elapsed = 0;
let frameTimes = [];
let rect = null;
let rectDirty = true;
let ready = false;
let initTried = false;
// Lighting / post state
let envRT = null;
let pmrem = null;
let bloom = null;
// HDR option (desktop / mobile apps): filmic tone mapping of the half-float scene, stronger glow on highlights
let hdrOn = false;
const HDR_EXPOSURE = 1.05, HDR_BLOOM = 1.45;
let flashLight = null;
let flashAmt = 0;
let flashColor = new THREE.Color('#ffffff');
let lightning = 0; // 0..1 current lightning flash level
let nextLightning = 6;
let shadowFrame = 0;
// LITE: phones AND integrated laptop/desktop GPUs (Intel UHD/Iris, AMD Radeon Graphics/Vega...):
// cheaper materials, no IBL, 1x resolution cap, 2x MSAA, shadows refreshed every other frame
let LITE = IS_MOBILE;
let quality = IS_MOBILE ? 1 : 2; // 2: shadows+bloom+IBL, 1: mobile (cheaper), 0: survival
// Arena frame: the fight line rotates in the world when fighters sidestep (Tekken-style).
// Everything tied to the fighters (walls, their shadows, hit flashes) lives in this frame.
let arenaYaw = 0;
let arenaYawShown = 0;
let arenaFrame = null;
let stageEdges = null;
function arenaToWorld(x, z) {
  const c = Math.cos(arenaYawShown), sn = Math.sin(arenaYawShown);
  return { x: x * c + z * sn, z: -x * sn + z * c };
}
const fighterProxies = [];
const fighterState = [];
const floorMats = [];
const _camFwd = new THREE.Vector3();
const baseLight = { hemi: 1, sun: 1, horizon: new THREE.Color(), top: new THREE.Color(), panoTint: new THREE.Color(1, 1, 1) };
const mixers = [];
const npcs = [];
const sprite2d = [];   // 2D hand-drawn onlookers standing in the 3D arena (camera-facing cards)
const flickers = [];
const animatedMats = [];
const listeners = { progress: [] };

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const npcTemplates = new Map(); // NPC templates live for the whole session (small)

function init() {
  if (renderer) return true;
  if (initTried) return false;
  initTried = true;
  frameEl = document.getElementById('arcade-frame');
  gameCanvasEl = document.getElementById('game-canvas');
  if (!frameEl || !gameCanvasEl) return false;
  glCanvas = document.createElement('canvas');
  glCanvas.id = 'stage3d-canvas';
  frameEl.insertBefore(glCanvas, frameEl.firstChild);
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: !IS_MOBILE, powerPreference: 'high-performance', stencil: false });
  } catch (e) {
    glCanvas.remove();
    console.warn('[Stage3D] WebGL unavailable, using 2D fallback', e);
    return false;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = hdrOn ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = HDR_EXPOSURE;
  // No real-time shadow maps anywhere: the fighters use projected silhouettes (SilhouetteShadowSystem)
  renderer.shadowMap.enabled = false;
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    if (/Intel|Radeon\(TM\) Graphics|Radeon Graphics|Vega|UHD|Iris|SwiftShader|llvmpipe|Microsoft Basic/i.test(gpu)) LITE = true;
    if (/[?&]gpu=full/.test(location.search)) LITE = IS_MOBILE;
    if (/[?&]gpu=lite/.test(location.search)) LITE = true;
  } catch (e) { /* keep default */ }
  renderer.shadowMap.type = LITE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  if (LITE) renderer.shadowMap.autoUpdate = false; // refreshed every other frame
  pixelRatio = Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.5 : LITE ? 1 : 2);
  renderer.setPixelRatio(pixelRatio);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(BASE_FOV, 16 / 9, 0.1, 5000);
  hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  sun = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(hemi, sun, sun.target);
  // Soft real-time sun shadows, tightly fitted around the arena (follows the camera pivot)
  sun.castShadow = true;
  sun.shadow.mapSize.set(IS_MOBILE ? 1024 : 2048, IS_MOBILE ? 1024 : 2048);
  const sc = sun.shadow.camera;
  sc.left = -17; sc.right = 17; sc.top = 15; sc.bottom = -15; sc.near = 1; sc.far = 140;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  skyMesh = makeSky();
  scene.add(skyMesh);
  horizonMesh = makeHorizon();
  scene.add(horizonMesh);
  dustPts = makeDust();
  scene.add(dustPts);
  firePts = makeDust(FIRE_MAX);
  scene.add(firePts);
  // Hit flashes light up the arena (one permanent light: no shader recompiles)
  flashLight = new THREE.PointLight(0xffffff, 0, 9, 1.6);
  flashLight.position.set(0, 1.4, 0.6);
  arenaFrame = new THREE.Group();
  arenaFrame.name = 'arena-frame';
  scene.add(arenaFrame);
  arenaFrame.add(flashLight);
  // Invisible fighter stand-ins: they only cast the 2D fighters' shadows onto the 3D world
  const proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.0, 4, 10), proxyMat);
    body.position.y = 0.85;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), proxyMat);
    head.position.y = 1.72;
    const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 8), proxyMat);
    legs.position.y = 0.35;
    legs.scale.x = 1.9;
    [body, head, legs].forEach((m) => { m.castShadow = true; m.frustumCulled = false; });
    g.add(body, head, legs);
    g.visible = false;
    arenaFrame.add(g);
    fighterProxies.push(g);
    fighterState.push({ x: 0, y: 0, h: 1.9, on: false });
  }
  makeSilhouetteShadows();
  pmrem = new THREE.PMREMGenerator(renderer);
  try { bloom = createBloom(); } catch (e) { bloom = null; console.warn('[Stage3D] bloom disabled', e); }

  const ro = new ResizeObserver(() => { rectDirty = true; });
  ro.observe(frameEl);
  ro.observe(gameCanvasEl);
  window.addEventListener('orientationchange', () => { rectDirty = true; });
  document.documentElement.classList.add('has-stage3d');
  ready = true;
  requestAnimationFrame(tick);
  return true;
}

// ---------------------------------------------------------------------------
// Sky dome
// ---------------------------------------------------------------------------
function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color('#203060') },
      horizon: { value: new THREE.Color('#a0b0c0') },
      bottom: { value: new THREE.Color('#202020') },
      sunDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() },
      sunColor: { value: new THREE.Color('#ffffff') },
      sunSize: { value: 0 },
      stars: { value: 0 },
      time: { value: 0 },
      pano: { value: null },
      usePano: { value: 0 },
      panoRot: { value: 0 },
      panoShift: { value: 0 },
      panoZoom: { value: 1 },
      camAz: { value: 0 },
      panoTint: { value: new THREE.Color(1, 1, 1) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * p;
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor;
      uniform float sunSize; uniform float stars; uniform float time;
      uniform sampler2D pano; uniform float usePano; uniform float panoRot; uniform float panoShift; uniform float panoZoom; uniform float camAz; uniform vec3 panoTint;
      varying vec3 vDir;
      ${PANO_GLSL}
      float h(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        if (usePano > 0.5) {
          // Equirectangular 360° photo. No mipmaps + linear filtering: no seam where u wraps
          // panoZoom > 1 zooms the photo out around the view centre (azimuth) and the horizon (elevation);
          // the wrap discontinuity lands directly behind the camera, never on screen
          // the wrap discontinuity lands directly behind the camera, never on screen
          vec3 pc = brPanoSample(pano, d, panoRot, panoShift, panoZoom, camAz);
          gl_FragColor = vec4(pc * panoTint, 1.0);
          #include <colorspace_fragment>
          return;
        }
        float y = d.y;
        vec3 col = y > 0.0 ? mix(horizon, top, pow(clamp(y, 0.0, 1.0), 0.55)) : mix(horizon, bottom, pow(clamp(-y, 0.0, 1.0), 0.45));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        col += sunColor * (pow(s, 900.0) * 2.5 + pow(s, 12.0) * 0.35 + pow(s, 3.0) * 0.08) * sunSize;
        if (stars > 0.0 && y > 0.05) {
          vec3 g = floor(d * 380.0);
          float r = h(g);
          float tw = 0.6 + 0.4 * sin(time * 2.0 + r * 40.0);
          col += vec3(step(0.9965, r) * tw * stars * smoothstep(0.05, 0.35, y));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const U = mat.uniforms;
  Object.assign(PANO_FOG, { brPfMap: U.pano, brPfOn: U.usePano, brPfRot: U.panoRot, brPfShift: U.panoShift, brPfZoom: U.panoZoom, brPfAz: U.camAz, brPfTint: U.panoTint, brPfGround: { value: new THREE.Vector2(45, 200) } });
  const m = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

// ---------------------------------------------------------------------------
// Procedural textures (canvas) for city / dock / shrine floors and edge props
// ---------------------------------------------------------------------------
function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = Math.min(IS_MOBILE ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
function noise(g, s, n, a) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`;
    const r = Math.random() * 2.2 + 0.4;
    g.fillRect(Math.random() * s, Math.random() * s, r, r);
  }
}
const PROC = {
  helipad: (g, s) => {
    g.fillStyle = '#6b6d70'; g.fillRect(0, 0, s, s); noise(g, s, 26000, 0.18);
    for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(30,30,32,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, i * s / 6); g.lineTo(s, i * s / 6); g.stroke(); }
    g.strokeStyle = '#f1c40f'; g.lineWidth = s * 0.018; g.beginPath(); g.arc(s / 2, s / 2, s * 0.3, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#f5f5f0'; const w = s * 0.045, hh = s * 0.26, cx = s / 2, cy = s / 2;
    g.fillRect(cx - s * 0.11, cy - hh / 2, w, hh); g.fillRect(cx + s * 0.11 - w, cy - hh / 2, w, hh); g.fillRect(cx - s * 0.11, cy - w / 2, s * 0.22, w);
    for (let x = 0; x < s; x += s / 16) { g.fillStyle = (x / (s / 16)) % 2 ? '#111' : '#f1c40f'; g.fillRect(x, 0, s / 16, s * 0.025); g.fillRect(x, s - s * 0.025, s / 16, s * 0.025); }
  },
  asphalt: (g, s) => {
    g.fillStyle = '#26282c'; g.fillRect(0, 0, s, s); noise(g, s, 40000, 0.22);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let x = 0; x < s; x += s / 6) g.fillRect(x, s * 0.47, s / 12, s * 0.018);
    g.fillStyle = '#e6b422'; g.fillRect(0, s * 0.08, s, s * 0.012); g.fillRect(0, s * 0.9, s, s * 0.012);
    const gr = g.createRadialGradient(s * 0.3, s * 0.6, 4, s * 0.3, s * 0.6, s * 0.25); gr.addColorStop(0, 'rgba(120,160,220,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
  },
  neon: (g, s) => {
    g.fillStyle = '#0d0a14'; g.fillRect(0, 0, s, s); noise(g, s, 14000, 0.12);
    const step = s / 8;
    for (let i = 0; i <= 8; i++) {
      g.strokeStyle = i % 2 ? 'rgba(255,47,210,0.85)' : 'rgba(32,227,255,0.85)'; g.lineWidth = 3;
      g.shadowColor = g.strokeStyle; g.shadowBlur = 12;
      g.beginPath(); g.moveTo(i * step, 0); g.lineTo(i * step, s); g.stroke();
      g.beginPath(); g.moveTo(0, i * step); g.lineTo(s, i * step); g.stroke();
    }
    g.shadowBlur = 0;
  },
  planks: (g, s) => {
    const n = 8, ph = s / n;
    for (let i = 0; i < n; i++) {
      const base = 92 + Math.random() * 30;
      g.fillStyle = `rgb(${base + 40},${base + 8},${base - 30})`; g.fillRect(0, i * ph, s, ph);
      for (let k = 0; k < 60; k++) { g.strokeStyle = `rgba(60,35,15,${Math.random() * 0.25})`; g.lineWidth = 1; const y = i * ph + Math.random() * ph; g.beginPath(); g.moveTo(0, y); g.lineTo(s, y + (Math.random() - 0.5) * 6); g.stroke(); }
      g.fillStyle = 'rgba(20,10,4,0.85)'; g.fillRect(0, i * ph, s, 3);
      const cut = Math.random() * s; g.fillRect(cut, i * ph, 3, ph);
      g.fillStyle = '#3b3b3b'; g.beginPath(); g.arc(cut - 10, i * ph + ph * 0.3, 3, 0, 7); g.arc(cut - 10, i * ph + ph * 0.7, 3, 0, 7); g.fill();
    }
    noise(g, s, 9000, 0.12);
  },
  flagstone: (g, s) => {
    g.fillStyle = '#4c463d'; g.fillRect(0, 0, s, s);
    const rows = 6;
    for (let r = 0; r < rows; r++) {
      let x = -Math.random() * 60; const h = s / rows;
      while (x < s) {
        const w = 70 + Math.random() * 90; const v = 120 + Math.random() * 40;
        g.fillStyle = `rgb(${v + 10},${v + 4},${v - 10})`; g.fillRect(x + 3, r * h + 3, w - 6, h - 6);
        x += w;
      }
    }
    noise(g, s, 30000, 0.16);
    g.fillStyle = 'rgba(70,95,40,0.25)'; for (let i = 0; i < 90; i++) g.fillRect(Math.random() * s, Math.random() * s, 3 + Math.random() * 10, 2);
  },
  grass: (g, s) => {
    g.fillStyle = '#4d6b2c'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30 + Math.random() * 90);
      gr.addColorStop(0, Math.random() < 0.5 ? 'rgba(110,140,50,0.35)' : 'rgba(40,60,20,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.translate(Math.random() * s, Math.random() * s); g.fillStyle = gr; g.fillRect(-120, -120, 240, 240); g.restore();
    }
    for (let i = 0; i < 26000; i++) {
      const x = Math.random() * s, y = Math.random() * s, l = 3 + Math.random() * 7;
      g.strokeStyle = `rgba(${70 + Math.random() * 80},${100 + Math.random() * 90},${30 + Math.random() * 30},${0.35 + Math.random() * 0.4})`;
      g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 3, y - l); g.stroke();
    }
    g.fillStyle = 'rgba(90,70,40,0.25)'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * s, Math.random() * s, 4 + Math.random() * 12, 3);
  },
  concrete: (g, s) => {
    g.fillStyle = '#7d7b78'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 40 + Math.random() * 120);
      gr.addColorStop(0, Math.random() < 0.5 ? 'rgba(60,58,56,0.22)' : 'rgba(150,148,144,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.translate(Math.random() * s, Math.random() * s); g.fillStyle = gr; g.fillRect(-160, -160, 320, 320); g.restore();
    }
    noise(g, s, 60000, 0.16);
    g.strokeStyle = 'rgba(40,40,40,0.55)'; g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * s / 4, 0); g.lineTo(i * s / 4, s); g.stroke(); g.beginPath(); g.moveTo(0, i * s / 4); g.lineTo(s, i * s / 4); g.stroke(); }
    g.strokeStyle = 'rgba(30,30,30,0.35)'; g.lineWidth = 1;
    for (let i = 0; i < 14; i++) { let x = Math.random() * s, y = Math.random() * s; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = 'rgba(20,18,16,0.25)'; for (let i = 0; i < 25; i++) { g.beginPath(); g.ellipse(Math.random() * s, Math.random() * s, 6 + Math.random() * 30, 4 + Math.random() * 16, Math.random() * 3, 0, 7); g.fill(); }
  },
  hazard: (g, s) => {
    g.fillStyle = '#b9b6ae'; g.fillRect(0, 0, s, s); noise(g, s, 8000, 0.2);
    for (let i = -s; i < s * 2; i += s / 4) { g.fillStyle = '#e0a800'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s / 8, 0); g.lineTo(i + s / 8 - s / 3, s * 0.28); g.lineTo(i - s / 3, s * 0.28); g.fill(); }
  },
  stone: (g, s) => {
    g.fillStyle = '#5b5852'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += s / 8) for (let x = (y / (s / 8)) % 2 ? -s / 8 : 0; x < s; x += s / 4) {
      const v = 80 + Math.random() * 40; g.fillStyle = `rgb(${v},${v - 3},${v - 8})`; g.fillRect(x + 2, y + 2, s / 4 - 4, s / 8 - 4);
    }
    noise(g, s, 14000, 0.2);
  },
  // natural cliff rock: mottled grey-brown masses, fine grain, dark fissures, pale weathering, moss
  rock: (g, s) => {
    g.fillStyle = '#6a655c'; g.fillRect(0, 0, s, s);
    const blob = (n, rMin, rMax, cols) => {
      for (let i = 0; i < n; i++) {
        const r = rMin + Math.random() * (rMax - rMin);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, cols[Math.floor(Math.random() * cols.length)]); gr.addColorStop(1, 'rgba(0,0,0,0)');
        const x = Math.random() * s, y = Math.random() * s;
        // wrap so the tile repeats seamlessly
        for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {
          g.save(); g.translate(x + ox, y + oy); g.scale(1.6, 1); g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
        }
      }
    };
    blob(90, 30, 110, ['rgba(40,37,33,0.35)', 'rgba(140,134,122,0.3)', 'rgba(96,84,66,0.3)']);
    blob(40, 10, 40, ['rgba(70,92,48,0.28)', 'rgba(25,22,20,0.3)']);
    noise(g, s, 70000, 0.22);
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      let x = Math.random() * s, y = Math.random() * s;
      const dark = Math.random() < 0.75;
      g.strokeStyle = dark ? `rgba(20,18,16,${0.35 + Math.random() * 0.35})` : 'rgba(190,184,170,0.25)';
      g.lineWidth = dark ? 1 + Math.random() * 2.2 : 1;
      g.beginPath(); g.moveTo(x, y);
      const dx = (Math.random() < 0.6 ? 1 : 0.3) * (Math.random() < 0.5 ? -1 : 1);
      for (let k = 0; k < 8; k++) { x += dx * (8 + Math.random() * 18); y += (Math.random() - 0.5) * 16; g.lineTo(x, y); }
      g.stroke();
    }
  },
  sandbag: (g, s) => {
    g.fillStyle = '#8a7a58'; g.fillRect(0, 0, s, s); noise(g, s, 12000, 0.25);
    for (let y = 0; y < s; y += s / 4) { g.strokeStyle = 'rgba(40,30,15,0.6)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); }
  },
  ground: (color) => (g, s) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    noise(g, s, 18000, 0.2);
    for (let i = 0; i < 40; i++) {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 40 + Math.random() * 60);
      gr.addColorStop(0, `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},0.08)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.translate(Math.random() * s, Math.random() * s); g.fillStyle = gr; g.fillRect(-100, -100, 200, 200); g.restore();
    }
  }
};
let glowTex = null;
function getGlowTex() {
  if (glowTex) return glowTex;
  glowTex = canvasTex(128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,220,150,0.8)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  glowTex.userData.persistent = true;
  return glowTex;
}

// ---------------------------------------------------------------------------
// Loading helpers
// ---------------------------------------------------------------------------
const ASSET_V = '20261227a'; // bump when a .glb changes (long-lived CDN cache)
function loadGLB(url, onProgress) {
  return new Promise((resolve, reject) => {
    url += (url.includes('?') ? '&' : '?') + 'v=' + ASSET_V;
    loader.load(url, resolve, (e) => { if (onProgress && e.total) onProgress(e.loaded / e.total); }, reject);
  });
}
function std(params) { return liteMaterial(new THREE.MeshStandardMaterial(params)); }

// Mobile: swap PBR for Lambert (same textures) to keep fill-rate cheap; small hero models
// (NPCs, crowd) get Blinn-Phong so they keep specular highlights.
function liteMaterial(m, phong = false, matte = false) {
  if (!m || !m.isMeshStandardMaterial || !(LITE || m.userData.foliage || matte)) return m;
  if (phong && !matte && !m.userData.foliage) {
    const ph = new THREE.MeshPhongMaterial({
      map: m.map, color: m.color, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
      transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, vertexColors: m.vertexColors,
      shininess: 8 + (1 - (m.roughness ?? 0.7)) * 70, specular: new THREE.Color(0.16, 0.16, 0.16).lerp(m.color || new THREE.Color(1, 1, 1), m.metalness ?? 0)
    });
    ph.name = m.name;
    m.dispose();
    return ph;
  }
  const l = new THREE.MeshLambertMaterial({
    map: m.map, color: m.color, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
    transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, vertexColors: m.vertexColors
  });
  l.name = m.name;
  m.dispose();
  return l;
}
function prepareModel(root, opts = {}) {
  const aniso = Math.min(IS_MOBILE ? 2 : 4, renderer.capabilities.getMaxAnisotropy());
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map((m) => {
      if (!m) return m;
      if (m.map) m.map.anisotropy = aniso;
      // Metallic surfaces need the sky environment map (desktop IBL); without it they render black
      if ('metalness' in m && !m.metalnessMap) m.metalness = Math.min(m.metalness, IS_MOBILE ? 0.12 : 0.45);
      if ('roughness' in m && !m.roughnessMap) m.roughness = Math.max(m.roughness, IS_MOBILE ? 0.55 : 0.35);
      if (opts.alphaTest) { m.alphaTest = opts.alphaTest; m.transparent = false; }
      // Foliage cards authored as alpha-BLEND sort badly (shards / holes): render as cut-outs
      if (m.transparent && m.map && /leaf|leaves|foliage|grass|plant|bush|fern|ivy|tree/i.test(m.name || '')) {
        m.transparent = false; m.alphaTest = 0.3; m.depthWrite = true; m.side = THREE.DoubleSide;
        // Keep mipmaps (un-mipmapped leaves thrash the texture cache: the biggest per-pixel cost on
        // big tree-covered backdrops); a lower cut-off keeps distant leaves from thinning out.
        // Leaves are always lit with cheap Lambert: PBR on overlapping cut-out cards is wasted.
        m.userData.foliage = true;
      }
      return liteMaterial(m, !!opts.phong, !!opts.matte);
    });
    o.material = Array.isArray(o.material) ? out : out[0];
    if (opts.cast) o.castShadow = true;
    if (opts.receive) o.receiveShadow = true;
  });
}

// Percentile bounds from sampled vertices: robust to photogrammetry skirts / stray triangles
function robustBounds(obj, groundP = 0.12) {
  obj.updateMatrixWorld(true);
  const xs = [], ys = [], zs = [];
  const v = new THREE.Vector3();
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 6000));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      xs.push(v.x); ys.push(v.y); zs.push(v.z);
    }
  });
  if (!xs.length) return null;
  const q = (arr, p) => arr[Math.min(arr.length - 1, Math.max(0, Math.floor(p * (arr.length - 1))))];
  xs.sort((a, b) => a - b); ys.sort((a, b) => a - b); zs.sort((a, b) => a - b);
  return {
    min: new THREE.Vector3(q(xs, 0.01), q(ys, 0.01), q(zs, 0.01)),
    max: new THREE.Vector3(q(xs, 0.99), q(ys, 0.995), q(zs, 0.99)),
    ground: q(ys, groundP)
  };
}
// Photogrammetry exports carry stray triangles that stretch across the sky: drop any triangle
// with a vertex far outside the model's robust (percentile) bounds.
function cullOutliers(obj, pad = 0.12) {
  obj.updateMatrixWorld(true);
  const b = robustBounds(obj, 0.1);
  if (!b) return;
  const size = b.max.clone().sub(b.min);
  const lo = b.min.clone().sub(size.clone().multiplyScalar(pad));
  const hi = b.max.clone().add(size.clone().multiplyScalar(pad));
  lo.y = b.min.y - size.y * 0.05;
  const v = new THREE.Vector3();
  obj.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry.index) return;
    const pos = o.geometry.attributes.position;
    const bad = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      bad[i] = v.x < lo.x || v.x > hi.x || v.y < lo.y || v.y > hi.y || v.z < lo.z || v.z > hi.z ? 1 : 0;
    }
    const idx = o.geometry.index.array;
    const keep = [];
    for (let t = 0; t < idx.length; t += 3) if (!bad[idx[t]] && !bad[idx[t + 1]] && !bad[idx[t + 2]]) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    if (keep.length !== idx.length) {
      o.geometry.setIndex(pos.count > 65535 ? new THREE.Uint32BufferAttribute(keep, 1) : new THREE.Uint16BufferAttribute(keep, 1));
      o.geometry.computeBoundingBox();
      o.geometry.computeBoundingSphere();
    }
  });
}
// Aerial scans (map tiles) are often exported tilted with the Earth's curvature: find the
// ground plane (smallest-variance axis of the vertex cloud) and rotate it level.
function levelObject(obj) {
  obj.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const pts = [];
  obj.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 8000));
    for (let i = 0; i < pos.count; i += step) pts.push(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).clone());
  });
  if (pts.length < 10) return;
  const m = new THREE.Vector3();
  pts.forEach((p) => m.add(p));
  m.multiplyScalar(1 / pts.length);
  const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const p of pts) {
    const d = [p.x - m.x, p.y - m.y, p.z - m.z];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] += d[i] * d[j];
  }
  // Smallest eigenvector via power iteration on (trace*I - C)
  const tr = C[0] + C[4] + C[8];
  let n = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k < 60; k++) {
    const x = (tr - C[0]) * n.x - C[1] * n.y - C[2] * n.z;
    const y = -C[3] * n.x + (tr - C[4]) * n.y - C[5] * n.z;
    const z = -C[6] * n.x - C[7] * n.y + (tr - C[8]) * n.z;
    n.set(x, y, z).normalize();
  }
  if (n.y < 0) n.negate();
  if (n.y < 0.8) return; // not a flat tile: leave it alone
  const qL = new THREE.Quaternion().setFromUnitVectors(n, new THREE.Vector3(0, 1, 0));
  obj.quaternion.premultiply(qL);
  obj.updateMatrixWorld(true);
}
// World-space triplanar texturing: the map is sampled along all three axes and blended by the
// surface normal, so steep rock faces never stretch or smear
function triplanar(mat, tile) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vTpPos;\nvarying vec3 vTpNor;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vTpPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vTpNor = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = 'varying vec3 vTpPos;\nvarying vec3 vTpNor;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        vec3 tpW = pow(abs(normalize(vTpNor)), vec3(4.0));
        tpW /= (tpW.x + tpW.y + tpW.z);
        vec4 tpC = texture2D(map, vTpPos.zy / ${tile.toFixed(2)}) * tpW.x
                 + texture2D(map, vTpPos.xz / ${tile.toFixed(2)}) * tpW.y
                 + texture2D(map, vTpPos.xy / ${tile.toFixed(2)}) * tpW.z;
        diffuseColor *= tpC;
      #endif`);
  };
  mat.customProgramCacheKey = () => 'triplanar' + tile;
  mat.needsUpdate = true;
}
// Meshes exported without UVs: box-project fresh UVs in world space and use a procedural texture
function retexture(obj, map) {
  const mats = {};
  obj.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const kind = map[[].concat(o.material)[0]?.name];
    if (!kind) return;
    let g = toFloatGeometry(o.geometry);
    if (kind === 'rock') {
      // faceted low-LOD rock: weld the vertices and smooth the shading so facets don't read as shards
      const bare = new THREE.BufferGeometry();
      bare.setAttribute('position', g.attributes.position);
      if (g.index) bare.setIndex(g.index);
      g = mergeVertices(bare, 1e-3);
      g.computeVertexNormals();
    }
    o.geometry = g;
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position, nor = g.attributes.normal;
    nm.getNormalMatrix(o.matrixWorld);
    const uv = new Float32Array(pos.count * 2);
    const tile = kind === 'grass' ? 9 : kind === 'rock' ? 16 : 4;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      n.fromBufferAttribute(nor, i).applyMatrix3(nm);
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      const [a, b] = ay >= ax && ay >= az ? [v.x, v.z] : ax >= az ? [v.z, v.y] : [v.x, v.y];
      uv[i * 2] = a / tile;
      uv[i * 2 + 1] = b / tile;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (!mats[kind]) {
      const tex = canvasTex(512, PROC[kind] || PROC.stone, 1);
      mats[kind] = std({ map: tex, color: kind === 'grass' ? '#c8cfa0' : kind === 'rock' ? '#e6e0d6' : '#d8d2c8', roughness: 1 });
      // per-pixel triplanar mapping in world space: no per-vertex projection seams / zig-zag smears
      triplanar(mats[kind], tile);
    }
    o.material = mats[kind];
  });
}
// Baked, static tree shadows: one soft dappled canopy decal per tree on the ground, drawn as a
// single instanced draw call. Trees never enter the real-time shadow pass (zero shadow cost).
let treeShadowTex = null;
function getTreeShadowTex() {
  if (treeShadowTex) return treeShadowTex;
  const s = 128, cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d');
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 34; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * s * 0.27;
    const x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r, rad = s * (0.09 + rnd() * 0.12);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(0,0,0,0.32)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  }
  treeShadowTex = new THREE.CanvasTexture(cv);
  treeShadowTex.userData.shared = true;
  return treeShadowTex;
}
// Each tree kind's real silhouette, flattened onto the ground along the sun direction, rendered ONCE
// at load into a small texture; every tree then gets a ground decal of its own shape (no runtime cost).
function treeSilhouette(kind, L) {
  const g = new THREE.Group();
  g.matrixAutoUpdate = false;
  g.matrix.set(1, -L.x / L.y, 0, 0, 0, 0.001, 0, 0, 0, -L.z / L.y, 1, 0, 0, 0, 0, 1);
  const c = kind.clone(true);
  const tmp = [];
  c.traverse((o) => {
    if (!o.isMesh) return;
    const m0 = [].concat(o.material)[0] || {};
    const cut = !!(m0.map && (m0.transparent || m0.alphaTest > 0));
    o.material = new THREE.MeshBasicMaterial({ color: 0x000000, map: cut ? m0.map : null, alphaTest: cut ? Math.max(0.3, m0.alphaTest || 0.5) : 0, side: THREE.DoubleSide });
    tmp.push(o.material);
  });
  g.add(c);
  const sc = new THREE.Scene();
  sc.add(g);
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const pad = (box.max.x - box.min.x) * 0.04;
  box.min.x -= pad; box.max.x += pad; box.min.z -= pad; box.max.z += pad;
  const w = box.max.x - box.min.x, d = box.max.z - box.min.z;
  const rw = 256, rh = Math.max(32, Math.min(512, Math.round(256 * d / Math.max(w, 1e-3))));
  const cam = new THREE.OrthographicCamera(box.min.x, box.max.x, -box.min.z, -box.max.z, 0.1, 100);
  cam.up.set(0, 0, -1);
  cam.position.set(0, 20, 0);
  cam.lookAt(0, 0, 0);
  const rt = new THREE.WebGLRenderTarget(rw, rh);
  const prevT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
  const prevSh = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(sc, cam);
  const px = new Uint8Array(rw * rh * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, rw, rh, px);
  renderer.setRenderTarget(prevT);
  renderer.setClearColor(prevC, prevA);
  renderer.shadowMap.enabled = prevSh;
  rt.dispose();
  tmp.forEach((m) => m.dispose());
  const cv = document.createElement('canvas');
  cv.width = rw; cv.height = rh;
  const g2 = cv.getContext('2d');
  const img = g2.createImageData(rw, rh);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
    const s = ((rh - 1 - y) * rw + x) * 4, o = (y * rw + x) * 4; // GL rows are bottom-up
    img.data[o + 3] = px[s + 3];
  }
  g2.putImageData(img, 0, 0);
  // soften the edge (penumbra)
  const cv2 = document.createElement('canvas');
  cv2.width = rw; cv2.height = rh;
  const g3 = cv2.getContext('2d');
  g3.filter = 'blur(2px)';
  g3.drawImage(cv, 0, 0);
  g3.drawImage(cv, 0, 0); // second pass densifies sparse foliage into a readable canopy shadow
  const tex = new THREE.CanvasTexture(g3.filter === 'blur(2px)' ? cv2 : cv);
  return { tex, cx: (box.min.x + box.max.x) / 2, cz: (box.min.z + box.max.z) / 2, w, d, h: kind.userData.h };
}
function treeShadowDecals(list, sunDir, kinds) {
  const L = new THREE.Vector3(...(sunDir || [0.4, 0.7, 0.2])).normalize();
  L.y = Math.max(L.y, 0.35); // very low suns would smear the decal across the valley
  const g = new THREE.Group();
  g.userData.cat = 'treeShadow';
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  kinds.forEach((kind, ki) => {
    const mine = list.filter((_, i) => i % kinds.length === ki);
    if (!mine.length) return;
    let sil;
    try { sil = treeSilhouette(kind, L); } catch (e) { console.warn('[Stage3D] tree silhouette failed', e); return; }
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, map: sil.tex, transparent: true, opacity: 0.7, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const im = new THREE.InstancedMesh(geo, mat, mine.length);
    mine.forEach(([x, z, h], i) => {
      const s = h / Math.max(0.01, sil.h);
      p.set(x + sil.cx * s, 0.04, z + sil.cz * s);
      sc.set(sil.w * s, 1, sil.d * s);
      im.setMatrixAt(i, m4.compose(p, q, sc));
    });
    im.castShadow = false; im.receiveShadow = false;
    im.renderOrder = 1;
    g.add(im);
  });
  return g;
}
// Scatter clones of the tree kinds in a file: [x, z, heightMetres, rotY] each
function scatterTrees(src, list, sunDir) {
  const g = new THREE.Group();
  const kinds = src.children.map((k) => {
    const holder = new THREE.Group();
    const c = k.clone(true);
    holder.add(c);
    let b = new THREE.Box3().setFromObject(holder);
    let sz = b.getSize(new THREE.Vector3());
    if (sz.z > sz.y * 1.3) { c.rotation.x -= Math.PI / 2; b = new THREE.Box3().setFromObject(holder); sz = b.getSize(new THREE.Vector3()); }
    const ctr = b.getCenter(new THREE.Vector3());
    c.position.x -= ctr.x; c.position.z -= ctr.z; c.position.y -= b.min.y;
    holder.userData.h = sz.y;
    holder.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } }); // shadow is the baked decal
    return holder;
  });
  list.forEach(([x, z, h, ry], i) => {
    const k = kinds[i % kinds.length];
    const t = k.clone(true);
    t.scale.setScalar(h / Math.max(0.01, k.userData.h));
    t.position.set(x, -0.05, z);
    t.rotation.y = ry;
    g.add(t);
  });
  g.add(treeShadowDecals(list, sunDir, kinds));
  return g;
}
// GPU-instanced scatter (grass/flowers/pebbles) can be millions of tris: keep an even subset per mesh
function thinInstances(root, cap) {
  const m4 = new THREE.Matrix4(), c = new THREE.Color();
  root.traverse((o) => {
    if (!o.isInstancedMesh) return;
    const g = o.geometry;
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const keep = Math.max(4, Math.floor(cap / Math.max(1, tris)));
    if (o.count <= keep) return;
    for (let i = 0; i < keep; i++) {
      const j = Math.floor(i * o.count / keep);
      o.getMatrixAt(j, m4); o.setMatrixAt(i, m4);
      if (o.instanceColor) { o.getColorAt(j, c); o.setColorAt(i, c); }
    }
    o.count = keep;
    o.instanceMatrix.needsUpdate = true;
    if (o.instanceColor) o.instanceColor.needsUpdate = true;
    o.computeBoundingSphere(); o.computeBoundingBox();
    o.castShadow = false;
  });
}
// Marquee bulbs (the Welcome sign): the bright yellow bulbs painted into the board's texture light up
// in a chase running round the sign, and every few seconds the whole border flashes - all in the
// material's own shader (no extra lights, meshes or passes: one shared time uniform)
const MARQUEE_T = { value: 0 };
function marqueeMaterial(obj, cfg) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    [].concat(o.material).forEach((m) => {
      if (!m || (cfg.mat && m.name !== cfg.mat)) return;
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = function (sh, r) {
        if (prev) prev.call(this, sh, r);
        sh.uniforms.mqT = MARQUEE_T;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vMqPos;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMqPos = position;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vMqPos;\nuniform float mqT;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          {
            vec3 bc = diffuseColor.rgb;
            // bulbs: bright warm yellow texels (not the orange / red / white panels)
            float bulb = smoothstep(0.62, 0.8, bc.r) * smoothstep(0.5, 0.68, bc.g) * (1.0 - smoothstep(0.38, 0.55, bc.b));
            float ang = atan(vMqPos.${cfg.axes[0]}, vMqPos.${cfg.axes[1]}) / 6.2831853;
            float chase = step(0.42, fract(ang * ${cfg.bands.toFixed(1)} - mqT * ${cfg.speed.toFixed(2)}));
            float cyc = mod(mqT, ${cfg.period.toFixed(1)});
            float flash = step(${(cfg.period - 1.6).toFixed(1)}, cyc) * step(0.5, fract(mqT * 3.0));
            float on = cyc > ${(cfg.period - 1.6).toFixed(1)} ? flash : chase;
            totalEmissiveRadiance += vec3(1.0, 0.82, 0.45) * bulb * (0.25 + on * ${cfg.glow.toFixed(2)});
          }`);
      };
      m.customProgramCacheKey = () => 'marquee';
      m.needsUpdate = true;
    });
  });
}

function fitObject(obj, p) {
  if (p.level) levelObject(obj);
  obj.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), p.rotY || 0);
  // Manual tilt fix for scans captured off-vertical: [about world X, about world Z] in radians
  if (p.tilt) { obj.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), p.tilt[0]); obj.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), p.tilt[1]); }
  if (p.cull) cullOutliers(obj);
  const b0 = robustBounds(obj, p.ground ?? 0.12);
  if (!b0) return obj;
  const size = b0.max.clone().sub(b0.min);
  const [axis, target] = p.fit;
  const dim = axis === 'max' ? Math.max(size.x, size.y, size.z) : size[axis];
  obj.scale.multiplyScalar(dim > 0 ? target / dim : 1);
  const b = robustBounds(obj, p.ground ?? 0.12);
  obj.position.x += p.pos[0] - (b.min.x + b.max.x) / 2;
  const groundY = p.groundAt !== undefined ? b.min.y + (p.groundAt - b0.min.y) * (target / dim) : b.ground;
  obj.position.y += p.pos[1] - groundY;
  obj.position.z += p.pos[2] - (b.min.z + b.max.z) / 2;
  obj.updateMatrixWorld(true);
  return obj;
}
function disposeTree(root) {
  root.traverse((o) => {
    if (o.userData.shared) return;
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    mats.forEach((m) => {
      if (m.userData && m.userData.shared) return;
      for (const k in m) { const t = m[k]; if (t && t.isTexture && !t.userData.persistent) t.dispose(); }
      m.dispose();
    });
  });
}
function markShared(root) {
  root.traverse((o) => {
    o.userData.shared = true;
    if (o.geometry) o.geometry.userData.shared = true;
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    mats.forEach((m) => { m.userData.shared = true; });
  });
}


// ---------------------------------------------------------------------------
// Horizon ring: a 360-degree band of layered distant silhouettes (ranges, treelines, skylines,
// islands) that rides with the camera just inside the sky dome. Classic arcade-fighter trick:
// whatever way the arena turns, the frame edges show land meeting sky instead of empty fog.
// One draw call, no shadows, no textures; colours derive from the stage's fog/sky so the
// layers fade into the haze exactly like real distance.
// ---------------------------------------------------------------------------
const HORIZON_R = 3600;
// mode: 0 hills/ranges, 1 jagged peaks, 2 city skyline, 3 treeline, 4 open sea (scattered islands)
const HORIZON = {
  jackpot: { mode: 2, h: 330 }, skydeck: { mode: 2, h: 420 }, overpass: { mode: 2, h: 300 },
  bonegate: { mode: 3, h: 240 }, swanlake: { mode: 0, h: 170 }, tidebreaker: { mode: 4, h: 130 },
  ironhold: { mode: 1, h: 950 }, vermilion: { mode: 0, h: 420 }, raptor: { mode: 1, h: 700 },
  westminster: { mode: 2, h: 260 }, aldermoor: { mode: 3, h: 260 }, stonehaven: { mode: 0, h: 360 }
};
let horizonMesh = null;
function makeHorizon() {
  const geo = new THREE.CylinderGeometry(HORIZON_R, HORIZON_R, 1, 160, 1, true);
  geo.translate(0, 0.5, 0); // y in [0, 1]: scaled per stage, base dips below eye level
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    uniforms: {
      uMode: { value: 0 }, uSeed: { value: 0 }, uNight: { value: 0 }, uH: { value: 400 }, uBase: { value: -300 },
      uFog: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }
    },
    vertexShader: /* glsl */ `
      varying vec3 vL;
      void main() {
        vL = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uMode; uniform float uSeed; uniform float uNight; uniform float uH; uniform float uBase;
      uniform vec3 uFog; uniform vec3 uSky; uniform vec3 uDark;
      varying vec3 vL;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
      // Ridge height (0..1 of uH) for layer L (0 = far/tall/hazy .. 2 = near/low/dark) at angle a
      float ridge(float a, float L) {
        vec2 c = vec2(cos(a), sin(a));
        vec2 o = vec2(uSeed * 3.7 + L * 11.0, L * 5.3);
        if (uMode > 1.5 && uMode < 2.5) {
          // Skyline: integer column count around the circle, so the seam at -PI/PI matches
          float n = 150.0 + L * 90.0;
          float id = floor((a + 3.14159265) / 6.2831853 * n);
          float h = hash(vec2(id, L + uSeed));
          float cluster = fbm(c * 2.2 + o);
          float tall = h * h * (0.35 + 0.9 * cluster);
          float spire = step(0.93, hash(vec2(id * 1.7, L + 3.0))) * 0.25;
          return (0.12 + tall + spire) * (0.95 - L * 0.22);
        }
        if (uMode > 3.5) {
          // Open sea: mostly flat water line with a few low islands / far headlands
          float isl = smoothstep(0.58, 0.8, fbm(c * 3.0 + o));
          return isl * (0.25 + 0.75 * fbm(c * 14.0 + o)) * (1.0 - L * 0.25) + 0.004;
        }
        float f = fbm(c * (1.6 + L * 1.4) + o);
        if (uMode > 0.5 && uMode < 1.5) { float r = 1.0 - abs(2.0 * fbm(c * (2.4 + L) + o) - 1.0); f = mix(f, r * r, 0.65); }
        if (uMode > 2.5) f = f * 0.55 + vnoise(c * 260.0 + o) * 0.18 + vnoise(c * 90.0 + o) * 0.2; // treeline crowns
        return f * (1.0 - L * 0.24) + 0.03;
      }
      void main() {
        float y = vL.y * uH * 1.6 + uBase;    // metres above the water / ground line
        float a = atan(vL.x, vL.z);
        float v = y / uH;
        float px = fwidth(v) * 1.5;
        vec3 near = mix(uDark, uFog, 0.38);
        vec3 col = vec3(0.0); float alpha = 0.0;
        for (int i = 0; i < 3; i++) {
          float L = float(i);
          float k = 1.0 - smoothstep(-px, px, v - ridge(a, L));
          // Each layer further back sinks into the haze / sky colour
          vec3 lc = L < 0.5 ? mix(near, uSky, 0.72) : L < 1.5 ? mix(near, uFog, 0.5) : near;
          if (uMode > 1.5 && uMode < 2.5 && uNight > 0.5) {
            // Night skyline: scattered lit windows (warmer on the nearer layers)
            vec2 w = vec2(a * ${HORIZON_R.toFixed(1)} / (16.0 - L * 3.0), y / (11.0 - L * 2.0));
            float lit = step(0.72, hash(floor(w) + L * 17.0)) * step(0.35, fract(w.x)) * step(0.4, fract(w.y));
            lc += vec3(1.0, 0.78, 0.45) * lit * (0.25 + L * 0.3);
          }
          col = mix(col, lc, k);
          alpha = max(alpha, k);
        }
        // Haze where the land meets the water/ground line
        col = mix(col, uFog, (1.0 - smoothstep(0.0, 0.18, v)) * 0.55);
        if (y < 0.0) { col = uFog; alpha = 1.0; } // below the horizon line: distant ground / sea haze
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = -2;
  return m;
}
function configureHorizon(st) {
  if (!horizonMesh) return;
  const cfg = st.horizon === false || st.pano ? null : (st.horizon || HORIZON[st.id] || { mode: 0, h: 380 });
  horizonMesh.visible = !!cfg;
  if (!cfg) return;
  const u = horizonMesh.material.uniforms;
  u.uMode.value = cfg.mode;
  u.uSeed.value = (st.id.length * 7.13) % 10;
  u.uNight.value = st.night ? 1 : 0;
  u.uH.value = cfg.h;
  u.uBase.value = -cfg.h * 0.6;
  horizonMesh.scale.set(1, cfg.h * 1.6, 1);
  horizonMesh.position.y = -cfg.h * 0.6;
  u.uFog.value.copy(scene.fog.color);
  u.uSky.value.copy(skyMesh.material.uniforms.horizon.value);
  // Silhouette tone: the stage's ground bounce colour, dimmed at night
  u.uDark.value.set(st.hemi[1]).multiplyScalar(st.night ? 0.55 : 0.8).lerp(scene.fog.color, st.night ? 0.25 : 0.12);
}


// ---------------------------------------------------------------------------
// Guard dust: real 3D silver particles thrown off a blocked hit (Tekken-style). One pooled
// THREE.Points cloud; particles spray away from the attacker in depth, slow, drift and fade.
// ---------------------------------------------------------------------------
const DUST_MAX = 480;
let dustPts = null;
const dustList = [];
function makeDust(max = DUST_MAX) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(max), 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(max), 1));
  geo.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: 400 } },
    vertexShader: /* glsl */ `
      attribute float aAlpha; attribute float aSize; attribute vec3 aTint;
      uniform float uScale;
      varying float vA; varying vec3 vT;
      void main() {
        vA = aAlpha; vT = aTint;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.0, aSize * uScale / -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying vec3 vT;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        if (d > 1.0) discard;
        float a = (1.0 - d * d) * vA;
        vec3 col = vT * (0.8 + 0.45 * (1.0 - d));   // bright silver core, soft rim
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`
  });
  const p = new THREE.Points(geo, mat);
  p.frustumCulled = false;
  p.renderOrder = 10;
  return p;
}
const DUST_TINTS = [[0.96, 0.97, 0.99], [0.86, 0.88, 0.92], [0.74, 0.77, 0.82], [0.92, 0.93, 0.95]];
function spawnGuardDust(xPx, yPx, away) {
  if (!dustPts) return;
  const xm = (xPx - STAGE_W / 2) / PX_PER_M;
  const h = Math.max(0.2, (GROUND_Y_2D - yPx) / PX_PER_M);
  const c = Math.cos(arenaYawShown), sn = Math.sin(arenaYawShown);
  const toW = (lx, lz) => ({ x: lx * c + lz * sn, z: -lx * sn + lz * c });
  const add = (o) => { if (dustList.length >= DUST_MAX) dustList.shift(); dustList.push(o); };
  for (let i = 0; i < 120; i++) {
    const lx = xm + (Math.random() - 0.5) * 0.12, lz = 0.15 + (Math.random() - 0.5) * 0.3;
    const p = toW(lx, lz);
    const sp = 1.6 + Math.random() * 5.2;
    const ang = (Math.random() - 0.5) * 2.6;         // cone around the "away" direction
    const lvx = away * Math.cos(ang) * sp, lvz = Math.sin(ang) * sp * 0.9 + (Math.random() - 0.3) * 1.2;
    const v = toW(lvx, lvz);
    const t = DUST_TINTS[i % DUST_TINTS.length];
    add({ x: p.x, y: h + (Math.random() - 0.5) * 0.3, z: p.z, vx: v.x, vy: (Math.random() - 0.2) * 3.6, vz: v.z,
      life: 0, max: 0.6 + Math.random() * 0.6, size: 0.07 + Math.random() * 0.1, grow: 0.06 + Math.random() * 0.08, tint: t, a0: 0.85 });
  }
  // soft silver puff + a few bright glints at the contact point
  for (let i = 0; i < 9; i++) {
    const p = toW(xm + away * 0.15, 0.2);
    const v = toW(away * (0.6 + Math.random() * 1.2), (Math.random() - 0.5) * 0.6);
    add({ x: p.x, y: h + (Math.random() - 0.5) * 0.25, z: p.z, vx: v.x, vy: 0.2 + Math.random() * 0.3, vz: v.z,
      life: 0, max: 0.45 + Math.random() * 0.3, size: 0.35 + Math.random() * 0.25, grow: 1.1, tint: [0.7, 0.72, 0.76], a0: 0.28 });
  }
  for (let i = 0; i < 10; i++) {
    const p = toW(xm + away * 0.2 + (Math.random() - 0.5) * 0.45, 0.2);
    add({ x: p.x, y: h + (Math.random() - 0.5) * 0.35, z: p.z, vx: 0, vy: 0, vz: 0,
      life: 0, max: 0.14 + Math.random() * 0.12, size: 0.16 + Math.random() * 0.12, grow: 0, tint: [1.2, 1.2, 1.25], a0: 1 });
  }
}
// ---------------------------------------------------------------------------
// 3D fire (additive, pooled): flame pillar spiralling round a rising fighter, impact bursts and a
// lingering body burn that follows a fighter (arena-local 2D position from setFighters)
// ---------------------------------------------------------------------------
const FIRE_MAX = IS_MOBILE ? 520 : 1100;
let firePts = null;
const fireList = [];
const fireEmitters = [];
const FIRE_RAMP = [[0, [1, 0.96, 0.78]], [0.18, [1, 0.72, 0.22]], [0.5, [1, 0.38, 0.06]], [0.82, [0.62, 0.1, 0.02]], [1, [0.25, 0.04, 0.01]]];
function fireColor(k, out) {
  let i = 1;
  while (i < FIRE_RAMP.length - 1 && k > FIRE_RAMP[i][0]) i++;
  const [k0, a] = FIRE_RAMP[i - 1], [k1, b] = FIRE_RAMP[i], t = Math.max(0, Math.min(1, (k - k0) / (k1 - k0)));
  out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t;
}
// arena-local (lx, ly, lz) metres -> a particle in world space
function addFlame(lx, ly, lz, lvx, vy, lvz, o) {
  if (!firePts) return;
  if (fireList.length >= FIRE_MAX) fireList.shift();
  const p = arenaToWorld(lx, lz), v = arenaToWorld(lvx, lvz);
  fireList.push({ x: p.x, y: ly, z: p.z, vx: v.x, vy, vz: v.z, life: 0, max: o.max, size: o.size, grow: o.grow || 0, a0: o.a0 ?? 0.9,
    buoy: o.buoy ?? 2.4, ember: !!o.ember, swirl: o.swirl || 0, cx: o.cx, cz: o.cz, tint: [1, 1, 1] });
}
function updateFire(dt) {
  if (!firePts) return;
  // emitters
  for (let i = fireEmitters.length - 1; i >= 0; i--) {
    const e = fireEmitters[i];
    e.t += dt;
    const st = fighterState[e.fi];
    if (e.t >= e.ttl || !st || !st.on) { fireEmitters.splice(i, 1); continue; }
    const fade = Math.min(1, (e.ttl - e.t) / 0.5);
    e.acc += dt * e.rate * fade * (IS_MOBILE ? 0.6 : 1);
    while (e.acc >= 1) {
      e.acc -= 1;
      const r = Math.random();
      if (e.kind === 'pillar') {
        // helix of flame round the rising body: tangential spin + buoyant climb
        const a = e.t * 11 + Math.random() * 6.283, rad = 0.32 + Math.random() * 0.3;
        const lx = st.x + Math.cos(a) * rad, lz = Math.sin(a) * rad * 0.8;
        const y = st.y + Math.random() * st.h * 1.05;
        const tan = 2.6 + Math.random() * 1.6;
        addFlame(lx, y, lz, -Math.sin(a) * tan, 1.8 + Math.random() * 2.6, Math.cos(a) * tan * 0.8,
          { max: 0.45 + Math.random() * 0.5, size: 0.22 + Math.random() * 0.26, grow: -0.12, buoy: 3.2, swirl: 5.5, cx: st.x, cz: 0 });
        if (r < 0.18) addFlame(lx, y, lz, (Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3,
          { max: 0.9 + Math.random() * 0.8, size: 0.035, ember: true, buoy: 1.2, a0: 1 });
      } else {
        // burning body: tongues of flame over the whole figure, embers drifting up
        const lx = st.x + (Math.random() - 0.5) * (st.ko ? st.h * 0.9 : 0.55);
        const y = st.y + (st.ko ? Math.random() * 0.35 : Math.random() * st.h * 0.95);
        const lz = (Math.random() - 0.5) * 0.4;
        if (r < 0.22) addFlame(lx, y, lz, (Math.random() - 0.5) * 1.2, 1 + Math.random() * 2, (Math.random() - 0.5) * 1.2,
          { max: 1 + Math.random() * 1.2, size: 0.03, ember: true, buoy: 1.1, a0: 1 });
        else addFlame(lx, y, lz, (Math.random() - 0.5) * 0.5, 0.6 + Math.random() * 1.3, (Math.random() - 0.5) * 0.5,
          { max: 0.35 + Math.random() * 0.4, size: 0.13 + Math.random() * 0.16, grow: -0.1, buoy: 3, a0: 0.75 * fade + 0.15 });
      }
    }
  }
  const geo = firePts.geometry;
  const pos = geo.attributes.position.array, al = geo.attributes.aAlpha.array, sz = geo.attributes.aSize.array, tn = geo.attributes.aTint.array;
  let n = 0;
  const drag = Math.exp(-2.2 * dt);
  for (let i = 0; i < fireList.length; i++) {
    const d = fireList[i];
    d.life += dt;
    if (d.life >= d.max) continue;
    d.vx *= drag; d.vz *= drag; d.vy = d.vy * drag + d.buoy * dt;
    if (d.swirl && d.cx !== undefined) {   // keep circling the pillar's axis
      const c = arenaToWorld(d.cx, d.cz), rx = d.x - c.x, rz = d.z - c.z;
      d.vx += -rz * d.swirl * dt; d.vz += rx * d.swirl * dt;
      d.vx -= rx * 2.2 * dt; d.vz -= rz * 2.2 * dt;
    }
    d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    d.size = Math.max(0.01, d.size + d.grow * dt);
    const k = d.life / d.max;
    pos[n * 3] = d.x; pos[n * 3 + 1] = d.y; pos[n * 3 + 2] = d.z;
    if (d.ember) { tn[n * 3] = 1; tn[n * 3 + 1] = 0.75 - 0.35 * k; tn[n * 3 + 2] = 0.25 - 0.2 * k; al[n] = d.a0 * (1 - k) * (0.6 + 0.4 * Math.sin(d.life * 40)); }
    else { fireColor(k, d.tint); tn[n * 3] = d.tint[0]; tn[n * 3 + 1] = d.tint[1]; tn[n * 3 + 2] = d.tint[2]; al[n] = d.a0 * (k < 0.12 ? k / 0.12 : 1) * (1 - k); }
    sz[n] = d.size;
    fireList[n] = d;
    n++;
  }
  fireList.length = n;
  geo.setDrawRange(0, n);
  firePts.visible = n > 0;
  if (n) {
    geo.attributes.position.needsUpdate = true; geo.attributes.aAlpha.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true; geo.attributes.aTint.needsUpdate = true;
    const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    firePts.material.uniforms.uScale.value = h * camera.projectionMatrix.elements[5] * 0.5;
  }
}
function fireBurst(xPx, yPx, power) {
  const lx = (xPx - STAGE_W / 2) / PX_PER_M, ly = Math.max(0.2, (GROUND_Y_2D - yPx) / PX_PER_M);
  const N = Math.round((IS_MOBILE ? 26 : 46) * power);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * 6.283, sp = (1.5 + Math.random() * 4) * power;
    addFlame(lx, ly, 0, Math.cos(a) * sp, Math.sin(a) * sp * 0.8 + 1, (Math.random() - 0.5) * sp,
      { max: 0.25 + Math.random() * 0.35, size: 0.16 + Math.random() * 0.2 * power, grow: 0.25, buoy: 2 });
  }
  for (let i = 0; i < N / 3; i++) addFlame(lx, ly, 0, (Math.random() - 0.5) * 9, Math.random() * 6, (Math.random() - 0.5) * 6,
    { max: 0.5 + Math.random() * 0.6, size: 0.03, ember: true, buoy: -2, a0: 1 });
}

function updateDust(dt) {
  if (!dustPts) return;
  const geo = dustPts.geometry;
  const pos = geo.attributes.position.array, al = geo.attributes.aAlpha.array, sz = geo.attributes.aSize.array, tn = geo.attributes.aTint.array;
  let n = 0;
  const drag = Math.exp(-3.2 * dt);
  for (let i = 0; i < dustList.length; i++) {
    const d = dustList[i];
    d.life += dt;
    if (d.life >= d.max) continue;
    d.vx *= drag; d.vy = d.vy * drag - 1.6 * dt; d.vz *= drag;
    d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    d.size += d.grow * dt;
    const k = d.life / d.max;
    pos[n * 3] = d.x; pos[n * 3 + 1] = d.y; pos[n * 3 + 2] = d.z;
    al[n] = d.a0 * (1 - k) * (1 - k);
    sz[n] = d.size;
    tn[n * 3] = d.tint[0]; tn[n * 3 + 1] = d.tint[1]; tn[n * 3 + 2] = d.tint[2];
    dustList[n] = d;
    n++;
  }
  dustList.length = n;
  geo.setDrawRange(0, n);
  dustPts.visible = n > 0;
  if (n) {
    geo.attributes.position.needsUpdate = true; geo.attributes.aAlpha.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true; geo.attributes.aTint.needsUpdate = true;
    const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    dustPts.material.uniforms.uScale.value = h * camera.projectionMatrix.elements[5] * 0.5;
  }
}

// ---------------------------------------------------------------------------
// Atmosphere
// ---------------------------------------------------------------------------
function applyAtmosphere(st) {
  const u = skyMesh.material.uniforms;
  const panoEntry = StageBackdropManager.entry(st);
  const panoTex = panoEntry && panoEntry.tex;
  u.pano.value = panoTex || null;
  u.usePano.value = panoTex ? 1 : 0;
  u.panoRot.value = st.pano ? st.pano.rot || 0 : 0;
  u.panoShift.value = st.pano ? st.pano.shift || 0 : 0;
  u.panoZoom.value = st.pano ? st.pano.zoom || 1 : 1;
  // where the 3D ground starts / finishes melting into the photo (pano.fade overrides per stage)
  PANO_FOG.brPfGround.value.fromArray(st.pano && st.pano.fade ? st.pano.fade : [45, 200]);
  u.panoTint.value.setRGB(1, 1, 1);
  u.top.value.set(st.sky[0]);
  u.horizon.value.set(st.sky[1]);
  u.bottom.value.set(st.sky[2]);
  const sd = StageBackdropManager.sunFor(st);
  u.sunDir.value.copy(sd);
  u.sunColor.value.set(st.sun[0]);
  // the photo carries its own sun / moon / stars
  u.sunSize.value = panoTex ? 0 : st.sunDisc ? 1 : st.moonDisc ? 0.55 : 0;
  u.stars.value = !panoTex && st.night ? 1 : 0;
  scene.fog = new THREE.Fog(st.fog[0], st.fog[1], st.fog[2]);
  // far ground melts into the photo's own horizon colour
  if (panoEntry && panoEntry.horizon) scene.fog.color.lerp(panoEntry.horizon, 0.7);
  hemi.color.set(st.hemi[0]);
  hemi.groundColor.set(st.hemi[1]);
  hemi.intensity = st.hemi[2];
  sun.color.set(st.sun[0]);
  sun.intensity = st.sun[1];
  sunDir.copy(sd);
  if (weatherPreset === 'rain') {
    scene.fog.color.lerp(new THREE.Color('#3b4452'), 0.55);
    scene.fog.near *= st.keepFar ? 0.8 : 0.45; scene.fog.far *= st.keepFar ? 0.85 : 0.5;
    u.sunSize.value = 0;
    hemi.intensity *= 0.82; sun.intensity *= 0.45;
    u.top.value.lerp(new THREE.Color('#2a3140'), 0.6);
    u.horizon.value.lerp(new THREE.Color('#5d6673'), 0.6);
    u.panoTint.value.setRGB(0.5, 0.54, 0.62); // overcast: the photo dims and cools
  } else if (weatherPreset === 'snow') {
    scene.fog.color.lerp(new THREE.Color('#dfe7f2'), 0.45);
    scene.fog.near *= 0.6; scene.fog.far *= 0.65;
  }
  // Night scenes: strong bloom on neon/torches; daylight: subtle glow on the sun and highlights
  bloomStrength = st.night ? 1.0 : weatherPreset === 'rain' ? 0.45 : 0.32;
  bloomThreshold = st.night ? 0.62 : 0.82;
  // Image-based light from this stage's own sky (global illumination + specular reflections)
  if (!LITE && pmrem) {
    const envScene = new THREE.Scene();
    const sky2 = new THREE.Mesh(skyMesh.geometry, skyMesh.material);
    envScene.add(sky2);
    envScene.add(new THREE.Mesh(new THREE.CircleGeometry(3800, 24).rotateX(-Math.PI / 2).translate(0, -60, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(st.hemi[1]).multiplyScalar(0.8) })));
    const prev = envRT;
    envRT = pmrem.fromScene(envScene, 0.02, 1, 4000);
    if (prev) prev.dispose();
    scene.environment = envRT.texture;
    scene.environmentIntensity = st.night ? 0.55 : 0.75;
    hemi.intensity *= 0.72;
    envScene.children[1].geometry.dispose();
    envScene.children[1].material.dispose();
  }
  baseLight.hemi = hemi.intensity;
  baseLight.sun = sun.intensity;
  baseLight.horizon.copy(u.horizon.value);
  baseLight.top.copy(u.top.value);
  baseLight.panoTint.copy(u.panoTint.value);
  configureHorizon(st);
  applySurfaceWeather();
}

// Rain: dark, glossy, reflective floors. Snow: frosted floors.
function applySurfaceWeather() {
  for (const m of floorMats) {
    const ud = m.userData;
    if (!ud.base) ud.base = { color: m.color.clone(), roughness: m.roughness };
    m.color.copy(ud.base.color);
    if ('roughness' in m) m.roughness = ud.base.roughness;
    if (weatherPreset === 'rain') {
      m.color.multiplyScalar(0.72);
      if ('roughness' in m) m.roughness = Math.min(ud.base.roughness, 0.22);
    } else if (weatherPreset === 'snow') {
      m.color.lerp(new THREE.Color('#e8eef6'), 0.28);
    }
    m.needsUpdate = false;
  }
}

// ---------------------------------------------------------------------------
// Stage pieces
// ---------------------------------------------------------------------------
function buildWater(cfg, st, ctx) {
  const g = new THREE.Group();
  const far = makeWaterMesh(new THREE.PlaneGeometry(3000, 3000, 1, 1), cfg, st, ctx, 0);
  far.position.set(0, cfg.y - 0.03, -1500 + (cfg.ring ? 60 : cfg.from ?? 0));
  g.add(far);
  // Near-field: densely subdivided ("tessellated") grid with real vertex waves
  const seg = IS_MOBILE ? 72 : 140;
  const nearW = 220, nearD = 120;
  const near = makeWaterMesh(new THREE.PlaneGeometry(nearW, nearD, seg, Math.round(seg * nearD / nearW)), cfg, st, ctx, 1);
  near.position.set(0, cfg.y, Math.min(-nearD / 2 - 4, -nearD / 2 + (cfg.from ?? 0) - 2));
  if ((cfg.from ?? 0) < 0) g.add(near);
  far.userData.water = near.userData.water = true;   // surfaceAt(): ring-out bodies splash down here
  return g;
}
function makeWaterMesh(geo, cfg, st, ctx, displace) {
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, deep: { value: new THREE.Color(cfg.color) }, sky: { value: new THREE.Color(st.sky[1]) },
      sunDir: { value: sunDir }, sunColor: { value: new THREE.Color(st.sun[0]) }, displace: { value: displace }
    }]),
    vertexShader: /* glsl */ `
      uniform float time; uniform float displace;
      varying vec3 vW;
      #include <fog_pars_vertex>
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        float edge = smoothstep(0.0, 0.18, uv.x) * smoothstep(1.0, 0.82, uv.x) * smoothstep(0.0, 0.25, uv.y) * smoothstep(1.0, 0.75, uv.y);
        w.y += displace * edge * (sin(w.x * 0.45 + time * 1.4) * 0.16 + sin(w.z * 0.7 - time * 1.2) * 0.12 + sin((w.x + w.z) * 1.3 + time * 2.3) * 0.05);
        vW = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform vec3 deep; uniform vec3 sky; uniform vec3 sunDir; uniform vec3 sunColor;
      varying vec3 vW;
      #include <fog_pars_fragment>
      float wave(vec2 p) { return sin(p.x * 0.35 + time * 1.3) * 0.5 + sin(p.y * 0.52 - time * 1.1) * 0.5 + sin((p.x + p.y) * 0.9 + time * 2.1) * 0.25; }
      void main() {
        float w = wave(vW.xz) + wave(vW.xz * 2.7 + 7.0) * 0.5;
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
        if (n.y < 0.0) n = -n;
        n = normalize(n + vec3(cos(vW.x * 1.7 + time * 2.0), 0.0, sin(vW.z * 2.1 - time * 1.6)) * 0.06);
        vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(v, n), 0.0), 3.0);
        vec3 col = mix(deep, sky, clamp(fres * 0.75 + w * 0.06, 0.0, 1.0));
        col += vec3(smoothstep(1.05, 1.35, w)) * 0.35;
        vec3 h = normalize(normalize(sunDir) + v);
        col += sunColor * pow(max(dot(n, h), 0.0), 180.0) * 1.6;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  ctx.animMats.push(mat);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -1;
  return m;
}

// Scanned ground (photogrammetry baked top-down into seamless albedo / normal / ORM tiles), laid
// at real-world scale. Anti-tiling: two offset samples per map, switched by low-frequency noise
// (same offsets for every map, so the relief stays in register) plus a broad tone variation.
const FLOOR_TEX = new URL('./assets/stages3d/floors/', import.meta.url).href;
const scanFloorCache = new Map();
function loadScanFloor(name) {
  if (scanFloorCache.has(name)) return scanFloorCache.get(name);
  const q = IS_MOBILE ? 'md' : 'hd';
  const ld = new THREE.TextureLoader();
  const get = (m) => ld.loadAsync(`${FLOOR_TEX}${name}_${m}_${q}.webp?v=${ASSET_V}`);
  const pr = Promise.all([get('albedo'), get('normal'), get('orm')]);
  scanFloorCache.set(name, pr);
  pr.catch(() => scanFloorCache.delete(name));
  return pr;
}
const NOTILE_GLSL = /* glsl */ `
  float brNtHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float brNtNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(brNtHash(i), brNtHash(i + vec2(1, 0)), f.x), mix(brNtHash(i + vec2(0, 1)), brNtHash(i + vec2(1, 1)), f.x), f.y);
  }
  vec4 brNoTile(sampler2D s, vec2 x) {
    float l = brNtNoise(x * 0.37) * 6.0;
    float i = floor(l), f = fract(l);
    vec2 oa = sin(vec2(3.0, 7.0) * i), ob = sin(vec2(3.0, 7.0) * (i + 1.0));
    vec2 dx = dFdx(x), dy = dFdy(x);
    return mix(textureGrad(s, x + oa, dx, dy), textureGrad(s, x + ob, dx, dy), smoothstep(0.25, 0.75, f));
  }`;
function scanFloorMaterial([albedo, normal, orm], repX, repY) {
  const aniso = Math.min(IS_MOBILE ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  for (const t of [albedo, normal, orm]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repX, repY);
    t.anisotropy = aniso;
    t.colorSpace = t === albedo ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
  }
  const common = { map: albedo, normalMap: normal, normalScale: new THREE.Vector2(1.15, 1.15), aoMap: orm, aoMapIntensity: 0.9 };
  // mobile: Lambert still carries the normal + AO maps (the relief is the point of a scanned floor)
  const m = LITE ? new THREE.MeshLambertMaterial(common)
    : new THREE.MeshStandardMaterial({ ...common, roughnessMap: orm, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', NOTILE_GLSL + '\nvoid main() {')
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        vec4 sampledDiffuseColor = brNoTile( map, vMapUv );
        sampledDiffuseColor.rgb *= 0.86 + 0.28 * brNtNoise( vMapUv * 0.09 + 17.0 );
        diffuseColor *= sampledDiffuseColor;
      #endif`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('texture2D( normalMap, vNormalMapUv )', 'brNoTile( normalMap, vNormalMapUv )'))
      .replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replace('texture2D( roughnessMap, vRoughnessMapUv )', 'brNoTile( roughnessMap, vRoughnessMapUv )'))
      .replace('#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv )', 'brNoTile( aoMap, vAoMapUv )'));
  };
  m.customProgramCacheKey = () => 'scanfloor' + (LITE ? 'L' : 'S');
  return m;
}

function buildPlatform(st, ctx) {
  const g = new THREE.Group();
  const f = st.floor;
  // Big enough that the fight line stays on the deck whichever way the arena has rotated
  // (floor.size: a much bigger terrace whose far reaches melt into the photo - no deck edge or corner
  // ever shows when the arena turns, the ground dissolve hides where it ends)
  const W = f.size ? f.size[0] : 42;
  const D = f.size ? f.size[1] : f.elevated ? 38 : 36;
  const CZ = f.elevated ? -6 : -5;
  if (f.proc || f.tex) {
    let topMat;
    if (f.tex && ctx.scanFloor) { topMat = scanFloorMaterial(ctx.scanFloor, W / f.tile[0], D / f.tile[1]); if (f.bright) topMat.color.multiplyScalar(f.bright); }
    else {
      const tex = canvasTex(1024, PROC[f.proc || 'stone'], 1);
      const rep = { helipad: [1, 1], grass: [4, 2], concrete: [4, 2], flagstone: [5, 4], stone: [5, 4] }[f.proc || 'stone'] || [2, 1];
      tex.repeat.set(rep[0], rep[1]);
      topMat = std({ map: tex, roughness: f.proc === 'neon' || f.proc === 'asphalt' ? 0.35 : f.proc === 'concrete' ? 0.6 : 0.85, metalness: 0.05, emissive: f.proc === 'neon' ? '#ffffff' : '#000000', emissiveMap: f.proc === 'neon' ? tex : null, emissiveIntensity: 0.55 });
    }
    const side = std({ color: '#2b2b30', roughness: 0.9 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(W, f.elevated ? 0.6 : 0.3, D), [side, side, topMat, side, side, side]);
    top.position.set(0, -(f.elevated ? 0.3 : 0.15), CZ);
    top.receiveShadow = true;
    ctx.floorMats.push(top.material[2]);
    g.add(top);
    if (f.elevated) {
      // Rooftop / freeway deck: the building / pillar mass below + a back railing
      const base = new THREE.Mesh(new THREE.BoxGeometry(W - 0.6, 60, D - 0.6), std({ color: '#30323a', roughness: 1 }));
      base.position.set(0, -30.6, CZ);
      g.add(base);
    }
    if (f.elevated && !f.size) {
      const railMat = std({ color: '#c9ccd2', metalness: 0.1, roughness: 0.4 });
      const rail = new THREE.Mesh(new THREE.BoxGeometry(W, 0.08, 0.08), railMat);
      rail.position.set(0, 1.1, CZ - D / 2 + 0.2);
      g.add(rail);
      for (let x = -W / 2 + 0.3; x <= W / 2; x += 2.2) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), railMat);
        post.position.set(x, 0.55, CZ - D / 2 + 0.2);
        g.add(post);
      }
    }
    if (f.proc === 'planks') {
      const postMat = std({ color: '#4a3524', roughness: 1 });
      for (const x of [-W / 2 + 0.5, -4, 4, W / 2 - 0.5]) for (const z of [CZ - D / 2 + 0.4, CZ + D / 2 - 0.4]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.4, 8), postMat);
        p.position.set(x, -1.4, z);
        g.add(p);
      }
    }
  }
  if (f.cliff) {
    // Plateau: the arena sits on a raised earth shelf overlooking the backdrop below
    const cliffTex = canvasTex(512, PROC.ground(f.cliff), 1);
    cliffTex.repeat.set(8, 6);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(80, 50, 44), std({ map: cliffTex, roughness: 1 }));
    shelf.position.set(0, -25.13, -8);
    shelf.receiveShadow = true;
    g.add(shelf);
  }
  // aerial 360° photos carry their own ground beyond the arena: no flat 3D ground plane there
  if (f.ground && !(st.pano && st.pano.ground === false)) {
    const gt = canvasTex(512, PROC.ground(f.ground), 80);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), std({ map: gt, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ctx.floorMats.push(ground.material);
    ground.position.set(0, f.glb ? -0.12 : -0.31, -700);
    g.add(ground);
  }
  return g;
}

// Physical features at the invisible walls so the arena edge reads as a real boundary
function buildEdges(st, loaded, ctx) {
  const g = new THREE.Group();
  // Invisible walls (Tekken style): nothing marks the arena edge
  if (!st.edgeProps) return g;
  for (const sideSign of [-1, 1]) {
    const e = new THREE.Group();
    const x = sideSign * WALL_X;
    switch (st.edge) {
      case 'neon': {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.2, 10), std({ color: '#1b1b22', metalness: 0.1, roughness: 0.4 }));
        pole.position.y = 2.1;
        const tube = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.6, 0.12), new THREE.MeshBasicMaterial({ color: sideSign < 0 ? '#ff2fd2' : '#20e3ff' }));
        tube.position.set(0, 2.2, 0.16);
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 0.9), std({ color: '#222228' }));
        base.position.y = 0.12;
        e.add(pole, tube, base, glowSprite(sideSign < 0 ? '#ff2fd2' : '#20e3ff', 2.2, [0, 3.9, 0.2], ctx, 0.55));
        break;
      }
      case 'barrier': {
        const tex = canvasTex(256, PROC.hazard, 1);
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.95, 3.2), [std({ map: tex }), std({ map: tex }), std({ color: '#a9a69e' }), std({ color: '#a9a69e' }), std({ map: tex }), std({ map: tex })]);
        b.position.y = 0.47;
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffb000' }));
        lamp.position.set(0, 1.05, 0);
        e.add(b, lamp, glowSprite('#ffb000', 1.2, [0, 1.05, 0], ctx, 0.8, 'blink'));
        break;
      }
      case 'pillar': {
        const tex = canvasTex(256, PROC.stone, 1);
        tex.repeat.set(1, 2);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 4.2, 12), std({ map: tex, roughness: 0.95 }));
        col.position.y = 2.1;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 1.2), std({ map: tex }));
        cap.position.y = 4.35;
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.2, 0.3, 10), std({ color: '#2b211a' }));
        bowl.position.y = 4.65;
        e.add(col, cap, bowl, flame([0, 5.0, 0], ctx));
        break;
      }
      case 'lanterns': {
        const red = std({ color: '#b3261e', roughness: 0.6 });
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.4, 10), red);
        post.position.y = 1.7;
        const beam = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 0.3), std({ color: '#1d1a18' }));
        beam.position.y = 3.45;
        const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.6, 12), new THREE.MeshBasicMaterial({ color: '#ffd08a' }));
        lantern.position.set(sideSign * -0.5, 2.9, 0);
        e.add(post, beam, lantern, glowSprite('#ffb05c', 1.6, [sideSign * -0.5, 2.9, 0], ctx, 0.6));
        break;
      }
      case 'posts': {
        const wood = std({ color: '#5a3f27', roughness: 1 });
        for (const dz of [-1.4, 0.4]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 1.6, 8), wood);
          p.position.set(0, 0.8, dz);
          e.add(p);
        }
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 6), std({ color: '#cbb48a' }));
        rope.rotation.x = Math.PI / 2;
        rope.position.set(0, 1.3, -0.5);
        e.add(rope);
        break;
      }
      case 'hedge': {
        const hedge = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 3.4), std({ color: '#3f6a2a', roughness: 1 }));
        hedge.position.y = 0.55;
        const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3, 8), std({ color: '#1c1c1c' }));
        lampPost.position.set(0, 1.5, 1.1);
        e.add(hedge, lampPost, glowSprite('#ffe2a8', 1.0, [0, 3.05, 1.1], ctx, 0.7));
        break;
      }
      case 'sandbags': {
        const tex = canvasTex(256, PROC.sandbag, 1);
        const bags = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 3.4), std({ map: tex, roughness: 1 }));
        bags.position.y = 0.5;
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 1.2), std({ map: canvasTex(256, PROC.hazard, 1) }));
        sign.position.set(sideSign * -0.3, 1.5, 0);
        e.add(bags, sign);
        break;
      }
      case 'rocks':
      default: {
        const src = loaded['decor_rock.glb'];
        if (src) {
          const r = src.scene.clone(true);
          fitObject(r, { fit: ['x', 2.6], pos: [0, 0, 0], rotY: sideSign * 1.1, ground: 0.0 });
          e.add(r);
        }
        const root = loaded['decor_root.glb'];
        if (root) {
          const r2 = root.scene.clone(true);
          fitObject(r2, { fit: ['x', 3.2], pos: [sideSign * 1.2, 0, -1.5], rotY: sideSign * 0.4, ground: 0.0 });
          e.add(r2);
        }
      }
    }
    e.position.set(x, 0, -0.9);
    g.add(e);
  }
  return g;
}
function glowSprite(color, size, pos, ctx, opacity = 0.7, fx = 'flicker') {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  s.position.set(...pos);
  ctx.flicker.push({ sprite: s, base: size, op: opacity, seed: Math.random() * 50, fx });
  return s;
}
function flame(pos, ctx) {
  const g = new THREE.Group();
  g.add(glowSprite('#ff7a2a', 1.6, [0, 0, 0], ctx, 0.75));
  g.add(glowSprite('#ffd27a', 0.7, [0, 0.12, 0], ctx, 0.95));
  g.position.set(...pos);
  return g;
}

// ---------------------------------------------------------------------------
// Breakable perimeter fence: a full ring just outside the fight radius (walls at ±12.4 m along
// the rotating fight line) and inside the crowd. Pieces between the camera and the fight are
// hidden outright (never ghosted); a knockout into the wall smashes the nearest panels.
// ---------------------------------------------------------------------------
const FENCE_R = 13.4;
const FENCE_URL = new URL('./assets/fences/', import.meta.url).href;
// h: panel height in metres; flip: turn the panel's "front" face toward the arena
const FENCES = {
  iron_b: { file: 'fence_iron_b.glb', h: 1.1, kind: 'metal' },
  factory_rail: { file: 'fence_factory_rail.glb', h: 1.15, kind: 'metal' },
  balcony: { file: 'fence_balcony.glb', h: 1.25, kind: 'stone', flip: true },
  iron_a: { file: 'fence_iron_a.glb', h: 1.5, kind: 'metal' },
  cc0_iron: { file: 'fence_cc0_iron.glb', h: 1.7, kind: 'metal' },
  trench_wood: { file: 'fence_trench_wood.glb', h: 1.35, kind: 'wood' },
  concrete: { file: 'fence_concrete.glb', h: 1.6, kind: 'stone' },
  iron: { file: 'fence_iron.glb', h: 1.6, kind: 'metal' }
};
const fenceTemplates = {};
let fence = null;          // { group, pieces: [{ obj, a, broken }], tpl, segA }
const fenceDebris = [];

function getFenceTemplate(key) {
  const def = FENCES[key];
  if (!def) return Promise.resolve(null);
  if (fenceTemplates[key]) return fenceTemplates[key];
  fenceTemplates[key] = loadGLB(FENCE_URL + def.file).then((gl) => {
    prepareModel(gl.scene, { cast: true, receive: true });
    gl.scene.updateMatrixWorld(true);
    // bake every mesh into one geometry per material (1-2 draw calls per panel)
    const byMat = new Map();
    gl.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geo = toFloatGeometry(o.geometry).clone();
      geo.applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
      const m = [].concat(o.material)[0];
      if (!byMat.has(m)) byMat.set(m, []);
      byMat.get(m).push(geo);
    });
    const parts = [];
    for (const [mat, geos] of byMat) {
      let g = geos.length > 1 ? mergeGeometries(geos.map((q) => q.attributes.uv ? q : (q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)), q))) : geos[0];
      if (!g) g = geos[0];
      parts.push({ geo: g, mat });
    }
    const box = new THREE.Box3();
    parts.forEach((p) => { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); });
    const size = box.getSize(new THREE.Vector3());
    const rotY = size.z > size.x ? Math.PI / 2 : 0;       // long side along local X
    const c = box.getCenter(new THREE.Vector3());
    const s = def.h / size.y;
    const mtx = new THREE.Matrix4().makeScale(s, s, s)
      .multiply(new THREE.Matrix4().makeRotationY(rotY + (def.flip ? Math.PI : 0)))
      .multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
    parts.forEach((p) => {
      p.geo.applyMatrix4(mtx);
      p.geo.computeBoundingBox();
      p.geo.computeBoundingSphere();
      p.geo.userData.shared = true;
      [].concat(p.mat).forEach((m) => { m.userData.shared = true; if (m.map) m.map.userData.persistent = true; if (m.normalMap) m.normalMap.userData.persistent = true; });
    });
    const len = Math.max(size.x, size.z) * s;
    return { parts, len, def };
  }).catch((e) => { console.warn('[Stage3D] fence failed', key, e); return null; });
  return fenceTemplates[key];
}

function buildFence(tpl, group) {
  const g = new THREE.Group();
  g.userData.cat = 'fence';
  const circ = 2 * Math.PI * FENCE_R;
  const n = Math.max(10, Math.round(circ / tpl.len));
  const stretch = circ / n / tpl.len;                    // panels close the ring exactly
  // ground snap: raycast the floor / platform under each panel
  const rc = new THREE.Raycaster();
  const ground = [];
  group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) { let p = o; while (p && !p.userData.cat) p = p.parent; if (p && (p.userData.cat === 'floor' || p.userData.cat === 'platform')) ground.push(o); } });
  group.updateMatrixWorld(true);
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    const x = Math.cos(a) * FENCE_R, z = Math.sin(a) * FENCE_R;
    let y = 0;
    if (ground.length) {
      rc.set(new THREE.Vector3(x, 40, z), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObjects(ground, false).find((q) => q.point.y > -4 && q.point.y < 4);
      if (h) y = h.point.y - 0.02;
    }
    const piece = new THREE.Group();
    tpl.parts.forEach(({ geo, mat }) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = !IS_MOBILE;
      m.receiveShadow = true;
      piece.add(m);
    });
    piece.position.set(x, y, z);
    piece.rotation.y = -a - Math.PI / 2;                 // tangent to the ring, +Z facing the arena
    piece.scale.x = stretch;
    piece.userData.shared = true;
    g.add(piece);
    pieces.push({ obj: piece, a, y, broken: false, hidden: false });
  }
  return { group: g, pieces, tpl, segA: (Math.PI * 2) / n };
}

// Hide (never fade) every panel standing between the camera and the fight
const _fv = new THREE.Vector3(), _fd = new THREE.Vector3();
function updateFence(dt) {
  if (fence) {
    camera.getWorldDirection(_fd);
    const reach = camera.position.length() * 0.85;      // distance to the arena centre, roughly
    for (const p of fence.pieces) {
      if (p.broken) continue;
      _fv.copy(p.obj.position).sub(camera.position);
      const hide = _fv.dot(_fd) < reach - 2.5;
      if (hide !== p.hidden) { p.hidden = hide; p.obj.visible = !hide; }
    }
  }
  for (let i = fenceDebris.length - 1; i >= 0; i--) {
    const d = fenceDebris[i];
    d.t += dt;
    d.v.y -= 18 * dt;
    d.o.position.addScaledVector(d.v, dt);
    d.o.rotation.x += d.w.x * dt; d.o.rotation.y += d.w.y * dt; d.o.rotation.z += d.w.z * dt;
    if (d.o.position.y < d.floor) {
      d.o.position.y = d.floor;
      d.v.y = Math.abs(d.v.y) * 0.28;
      d.v.x *= 0.6; d.v.z *= 0.6;
      d.w.multiplyScalar(0.55);
    }
    if (d.puff) {
      const k = d.t / d.life;
      d.o.scale.setScalar(d.s0 * (1 + k * 2.6));
      d.o.material.opacity = 0.55 * (1 - k);
    } else if (d.t > d.life - 0.6) {
      d.o.scale.multiplyScalar(Math.max(0, 1 - dt * 4));
    }
    if (d.t >= d.life) {
      d.o.parent && d.o.parent.remove(d.o);
      if (d.geo) d.geo.dispose();
      if (d.puff) d.o.material.dispose();
      fenceDebris.splice(i, 1);
    }
  }
}

let puffTex = null;
function getPuffTex() {
  if (puffTex) return puffTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  puffTex = new THREE.CanvasTexture(cv);
  puffTex.userData.persistent = true;
  return puffTex;
}

// Smash the panels where a knocked-out fighter hits the wall. xm: metres along the fight line.
// What lies under a point of the (rotated) fight line, for ring-out bodies beyond the fence:
// { y: surface height in metres (0 = fight floor), water: true when it is water } or null (open drop).
// Raycast straight down against the floor / platform / terrain props / water only (never fence, crowd,
// NPCs or the edge clutter). Target list cached per stage.
let surfTargets = null, surfStage = -1;
const _surfRc = new THREE.Raycaster(), _surfP = new THREE.Vector3(), _surfDown = new THREE.Vector3(0, -1, 0);
function surfaceAt(xPx) {
  if (!stageRoot || !arenaFrame) return { y: 0, water: false };
  if (surfStage !== currentIdx || !surfTargets) {
    surfStage = currentIdx;
    surfTargets = [];
    stageRoot.updateMatrixWorld(true);
    stageRoot.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
      let ok = !!o.userData.water;
      for (let q = o; q && !ok; q = q.parent) {
        const c = q.userData.cat;
        if (c) { ok = c === 'floor' || c === 'platform' || c.startsWith('prop:'); break; }
      }
      if (ok) surfTargets.push(o);
    });
  }
  arenaFrame.localToWorld(_surfP.set((xPx - STAGE_W / 2) / PX_PER_M, 0, 0));
  _surfP.y = 2.5;
  _surfRc.set(_surfP, _surfDown);
  _surfRc.far = 400;
  const h = _surfRc.intersectObjects(surfTargets, false)[0];
  if (!h) return null;
  return { y: h.point.y, water: !!h.object.userData.water };
}

function breakFenceAt(xm) {
  if (!fence || !stageRoot) return false;
  const p = arenaFrame.localToWorld(new THREE.Vector3(Math.sign(xm || 1) * FENCE_R, 0, 0));
  const a = Math.atan2(p.z, p.x);
  const near = fence.pieces
    .map((q) => ({ q, d: Math.abs(Math.atan2(Math.sin(q.a - a), Math.cos(q.a - a))) }))
    .filter((r) => !r.q.broken && r.d < fence.segA * 1.3)
    .sort((x, y) => x.d - y.d)
    .slice(0, 2);
  if (!near.length) return false;
  const kind = fence.tpl.def.kind;
  const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  for (const { q } of near) {
    q.broken = true;
    q.obj.visible = false;
    // the panel itself tears loose and tumbles outward
    const chunk = q.obj.clone(true);
    chunk.visible = true;
    chunk.userData.shared = true;
    chunk.position.y += 0.05;
    stageRoot.add(chunk);
    fenceDebris.push({ o: chunk, v: out.clone().multiplyScalar(9 + Math.random() * 5).setY(4 + Math.random() * 3), w: new THREE.Vector3((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 7), t: 0, life: 3.2, floor: q.y });
    // splinters / shards / rubble in the fence's own material
    const mat = [].concat(fence.tpl.parts[0].mat)[0];
    for (let k = 0; k < (IS_MOBILE ? 7 : 14); k++) {
      const s = kind === 'wood' ? [0.05, 0.05, 0.25 + Math.random() * 0.45] : kind === 'stone' ? [0.12 + Math.random() * 0.2, 0.1 + Math.random() * 0.15, 0.12 + Math.random() * 0.2] : [0.03, 0.03, 0.3 + Math.random() * 0.5];
      const m = new THREE.Mesh(new THREE.BoxGeometry(...s), mat);
      m.position.copy(q.obj.position).setY(q.y + 0.3 + Math.random() * fence.tpl.def.h);
      m.castShadow = !IS_MOBILE;
      stageRoot.add(m);
      const v = out.clone().multiplyScalar(5 + Math.random() * 9);
      v.x += (Math.random() - 0.5) * 6; v.z += (Math.random() - 0.5) * 6; v.y = 2 + Math.random() * 6;
      // shared material: only the box geometry is disposed afterwards
      fenceDebris.push({ o: m, v, w: new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16), t: 0, life: 2.6 + Math.random(), floor: q.y, geo: m.geometry });
    }
    // dust burst
    for (let k = 0; k < (IS_MOBILE ? 4 : 8); k++) {
      const sm = new THREE.SpriteMaterial({ map: getPuffTex(), color: kind === 'metal' ? '#b9b2a6' : kind === 'wood' ? '#a8916f' : '#c9c3b8', transparent: true, opacity: 0.55, depthWrite: false });
      const sp = new THREE.Sprite(sm);
      sp.position.copy(q.obj.position).setY(q.y + 0.4 + Math.random() * 0.8);
      const s0 = 0.8 + Math.random() * 0.8;
      sp.scale.setScalar(s0);
      stageRoot.add(sp);
      const v = out.clone().multiplyScalar(1 + Math.random() * 3);
      v.x += (Math.random() - 0.5) * 2; v.z += (Math.random() - 0.5) * 2; v.y = 0.5 + Math.random();
      fenceDebris.push({ o: sp, v, w: new THREE.Vector3(), t: 0, life: 1.4 + Math.random() * 0.6, floor: q.y + 0.2, puff: true, s0 });
    }
  }
  shakeAmt = Math.max(shakeAmt, 0.09);
  return true;
}

function clearFenceDebris() {
  for (const d of fenceDebris) {
    d.o.parent && d.o.parent.remove(d.o);
    if (d.geo) d.geo.dispose();
    if (d.puff) d.o.material.dispose();
  }
  fenceDebris.length = 0;
}
function resetFence() {
  clearFenceDebris();
  if (fence) fence.pieces.forEach((p) => { p.broken = false; p.hidden = false; p.obj.visible = true; });
}

async function buildStage(idx, token) {
  const st = STAGES[idx];
  const group = new THREE.Group();
  group.name = 'stage-' + st.id;
  const ctx = { npcs: [], mixers: [], flicker: [], animMats: [], floorMats: [], sunDir: st.sun && st.sun[2] };
  group.userData.ctx = ctx;
  const files = [];
  if (st.floor.glb) files.push(st.floor.glb);
  st.props.forEach((p) => { if (!files.includes(p.file)) files.push(p.file); });
  if ((st.edge === 'rocks' || !st.edge)) ['decor_rock.glb', 'decor_root.glb'].forEach((f) => { if (!files.includes(f)) files.push(f); });
  const prog = new Array(files.length).fill(0);
  const report = () => emit('progress', { idx, value: 0.6 * prog.reduce((a, b) => a + b, 0) / files.length });
  const loaded = {};
  const panoP = st.pano ? StageBackdropManager.load(st.pano.file) : null;
  await Promise.all(files.map((f, i) => loadGLB(S + f, (v) => { prog[i] = v; report(); }).then((gl) => { prog[i] = 1; report(); loaded[f] = gl; prepareModel(gl.scene, f === st.floor.glb ? { alphaTest: st.floor.alphaTest, receive: true } : f.startsWith('decor_') ? { cast: true, receive: true } : {}); })));
  if (token !== loadToken) { Object.values(loaded).forEach((gl) => disposeTree(gl.scene)); return null; }

  if (panoP) { try { await panoP; } catch (e) { console.warn('[Stage3D] panorama failed', e); } }
  if (st.floor.tex) { try { ctx.scanFloor = await loadScanFloor(st.floor.tex); } catch (e) { console.warn('[Stage3D] scan floor failed', e); } }
  if (token !== loadToken) { Object.values(loaded).forEach((gl) => disposeTree(gl.scene)); return null; }
  { const pf = buildPlatform(st, ctx); pf.userData.cat = 'platform'; group.add(pf); }
  if (st.water) group.add(buildWater(st.water, st, ctx));

  // Scanned hero floor under the fighters (flattened so relief stays subtle)
  if (st.floor.glb) {
    const fl = loaded[st.floor.glb].scene;
    const b0 = robustBounds(fl, 0.5);
    const size = b0.max.clone().sub(b0.min);
    if (size.z > size.x) fl.rotation.y = Math.PI / 2;
    const longSide = Math.max(size.x, size.z);
    const sxz = (st.floor.span || 48) / longSide;
    const sy = Math.min(sxz, 0.3 / Math.max(size.y, 1e-3));
    fl.scale.set(sxz, sy, sxz);
    const b = robustBounds(fl, 0.5);
    fl.position.set(-(b.min.x + b.max.x) / 2, -b.ground - 0.03, -5 - (b.min.z + b.max.z) / 2);
    fl.traverse((o) => { if (o.isMesh) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m && !ctx.floorMats.includes(m)) ctx.floorMats.push(m); }); } });
    fl.userData.cat = 'floor'; group.add(fl);
  }
  // Backdrop props (same file may be instanced twice)
  const used = new Set();
  for (const p of st.props) {
    if (p.scatter) { const sc = scatterTrees(loaded[p.file].scene, p.scatter, st.sun && st.sun[2]); sc.userData.cat = 'scatter'; group.add(sc); continue; }
    let obj = loaded[p.file].scene;
    if (p.dropMats || p.dropMeshes) {
      const drop = [];
      obj.traverse((o) => { if (o.isMesh && ((p.dropMeshes && p.dropMeshes.includes(o.name)) || (p.dropMats && [].concat(o.material).some((m) => m && p.dropMats.includes(m.name))))) drop.push(o); });
      drop.forEach((o) => o.parent.remove(o));
    }
    if (p.retex) retexture(obj, p.retex);
    // single-sided roof / wall cards seen from behind get culled and the sky shows through: render both faces
    if (p.twoSided) obj.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach((m) => { if (m && p.twoSided.some((k) => m.name.includes(k))) m.side = THREE.DoubleSide; }); });
    thinInstances(obj, p.instCap || (IS_MOBILE ? 25000 : 45000));
    if (used.has(p.file)) obj = obj.clone(true);
    used.add(p.file);
    fitObject(obj, p);
    if (p.marquee) marqueeMaterial(obj, p.marquee);
    obj.userData.cat = 'prop:' + p.file; group.add(obj);
  }
  if (st.sprites2d) group.add(buildSprites2D(ctx));
  if (st.fence) {
    const tpl = await getFenceTemplate(st.fence);
    if (token !== loadToken) return group;
    if (tpl) { ctx.fence = buildFence(tpl, group); group.add(ctx.fence.group); }
  }
  const edges = buildEdges(st, loaded, ctx);
  edges.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  edges.userData.arenaBound = true;
  group.add(edges);
  ctx.edges = edges;
  // Coloured practical lights (neon, torches)
  (st.lights || []).forEach(([color, intensity, pos, dist, fx]) => {
    const l = new THREE.PointLight(color, intensity, dist, 1.4);
    l.position.set(...pos);
    group.add(l);
    if (fx === 'flicker') ctx.flicker.push({ light: l, base: l.intensity, seed: Math.random() * 100 });
  });

  // Show-off NPCs (+ the rigged fans behind the fence on stages with spectators)
  const cast = st.npcs.concat(st.crowd === false ? [] : CROWD_FANS);
  for (const n of cast) {
    stageBusy(idx, 0.62 + 0.18 * (cast.indexOf(n) / cast.length));
    await breathe();
    try {
      const inst = await spawnNPC(n, ctx);
      if (token !== loadToken) return group;
      if (inst) { inst.obj.userData.cat = 'npc:' + n.type; group.add(inst.obj); }
    } catch (e) {
      console.warn('[Stage3D] NPC failed', n.type, e);
    }
  }
  // every floor surface receives the fighters' projected silhouettes
  ctx.floorMats.forEach(silPatchMaterial);
  stageBusy(idx, 0.8);
  return group;
}

// Quantized (16-bit normalized) attributes clamp to [-1, 1] when transformed in place, which
// chopped heads and smeared arms: expand to float before baking transforms.
function toFloatGeometry(src) {
  const geo = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) {
    const at = src.attributes[name];
    if (!at) continue;
    const n = at.itemSize;
    const arr = new Float32Array(at.count * n);
    for (let i = 0; i < at.count; i++) {
      arr[i * n] = at.getX(i);
      if (n > 1) arr[i * n + 1] = at.getY(i);
      if (n > 2) arr[i * n + 2] = at.getZ(i);
      if (n > 3) arr[i * n + 3] = at.getW(i);
    }
    geo.setAttribute(name, new THREE.BufferAttribute(arr, n));
  }
  if (src.index) geo.setIndex(src.index.clone());
  for (const g of src.groups) geo.addGroup(g.start, g.count, g.materialIndex);
  return geo;
}

// rigged fans cheering behind the fence on every stage with spectators (each person once per stage)
const CROWD_FANS = [
  { type: 'fisherman', mode: 'roam', x: [-8, 8], z: [-16.8, -15.2], speed: 0.95, turn: 1.2, pause: [7, 15], look: 0.2, faceArena: true },
  { type: 'cyberpunk', mode: 'roam', x: [-8, 8], z: [-16.8, -15.2], speed: 1.2, turn: 1.4, pause: [6, 14], look: 0.2, faceArena: true },
  { type: 'mrsClaus', mode: 'cheer', facing: true, pos: [Math.cos(-Math.PI / 2 - 0.42) * 15.3, 0, Math.sin(-Math.PI / 2 - 0.42) * 15.3] },
  { type: 'elfGirl', mode: 'cheer', facing: true, pos: [Math.cos(-Math.PI / 2 + 0.5) * 15.3, 0, Math.sin(-Math.PI / 2 + 0.5) * 15.3] }
];
// ---------------------------------------------------------------------------
// Show-off NPCs
// ---------------------------------------------------------------------------
// Ground shadow for creatures roaming outside the sun's shadow box (the T-rex): the model's own
// (skinned) geometry flattened onto the ground along the sun direction in the vertex shader.
// Exact silhouette that follows every pose; stencil keeps overlapping parts from double-darkening.
function addPlanarShadow(model, sunDir) {
  const L = new THREE.Vector3(...(sunDir || [0.4, 0.7, 0.2])).normalize();
  L.y = Math.max(L.y, 0.25);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSunL = { value: L };
    sh.vertexShader = 'uniform vec3 uSunL;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      vec4 wpS = modelMatrix * vec4(transformed, 1.0);
      wpS.xz -= uSunL.xz * (wpS.y / uSunL.y);
      wpS.y = 0.05;
      vec4 mvPosition = viewMatrix * wpS;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  mat.customProgramCacheKey = () => 'planar-shadow';
  const list = [];
  model.traverse((o) => { if (o.isMesh) list.push(o); });
  for (const m of list) {
    m.castShadow = false;
    let s;
    if (m.isSkinnedMesh) { s = new THREE.SkinnedMesh(m.geometry, mat); s.bind(m.skeleton, m.bindMatrix); s.bindMode = m.bindMode; }
    else s = new THREE.Mesh(m.geometry, mat);
    s.position.copy(m.position); s.quaternion.copy(m.quaternion); s.scale.copy(m.scale);
    s.frustumCulled = false;
    s.renderOrder = 2;
    s.userData.shared = true;
    m.parent.add(s);
  }
}

async function getTemplate(type) {
  if (!npcTemplates.has(type)) {
    const def = NPC[type];
    npcTemplates.set(type, loadGLB(N + def.file).then((gl) => {
      // Animals / creatures: diffuse only (no specular sheen); machines keep their shine
      // (high-detail scans keep full PBR: normal + roughness maps carry the skin detail)
      prepareModel(gl.scene, def.pbr ? { cast: true } : { phong: true, matte: !NPC_SHINY.has(type), cast: !NPC_NO_SHADOW.has(type) });
      if (def.skin) dinoSkin(gl.scene);
      if (def.autoRig === 'rex') { try { autoRigRex(gl.scene); } catch (e) { console.warn('[Stage3D] rex rig failed', e); } }
      if (def.bright) {
        gl.scene.traverse((o) => {
          if (!o.isMesh) return;
          [].concat(o.material).forEach((m) => {
            if (!m || m.userData.tuned) return;
            m.userData.tuned = true;
            if (def.bright && m.color) m.color.multiplyScalar(def.bright);
          });
        });
      }
      try {
        if (def.bird !== undefined) splitBird(gl.scene, def.bird);
        if (def.wheels) extractWheels(gl.scene, def.fwd);
        if (def.wheels && !def.roller) weldParts(gl.scene);
        if (def.flap) applyWingFlap(gl.scene, def);
        if (def.gait) applyLegGait(gl.scene, def);
      } catch (e) { console.warn('[Stage3D] model rig failed', type, e); }
      markShared(gl.scene);
      return gl;
    }));
  }
  return npcTemplates.get(type);
}

// Untextured rigged raptor: paint its skin in the shader from the bind-pose position (so the pattern
// rides with the skinned mesh). Long bbox axis = nose-to-tail, middle = up: pale sandy belly, olive
// flanks, a dark brown back with irregular cross bands and fine mottling.
function dinoSkin(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.position) return;
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox, sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
    const ax = [['x', sz.x], ['y', sz.y], ['z', sz.z]].sort((a, b) => b[1] - a[1]);
    const unit = (k) => new THREE.Vector3(k === 'x' ? 1 : 0, k === 'y' ? 1 : 0, k === 'z' ? 1 : 0);
    const U = { uSkC: { value: c }, uSkL: { value: unit(ax[0][0]) }, uSkU: { value: unit(ax[1][0]) }, uSkH: { value: new THREE.Vector2(ax[0][1] / 2, ax[1][1] / 2) } };
    [].concat(o.material).forEach((m) => {
      if (!m || m.userData.skinned) return;
      m.userData.skinned = true;
      m.color.set('#ffffff');
      if ('roughness' in m) m.roughness = 0.62;
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = 'varying vec3 vSkP; varying vec3 vSkN;\n' + sh.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSkP = position; vSkN = normal;');
        sh.fragmentShader = `varying vec3 vSkP; varying vec3 vSkN;
          uniform vec3 uSkC, uSkL, uSkU; uniform vec2 uSkH;
          float skH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
          float skN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(skH(i), skH(i + vec3(1,0,0)), f.x), mix(skH(i + vec3(0,1,0)), skH(i + vec3(1,1,0)), f.x), f.y),
                       mix(mix(skH(i + vec3(0,0,1)), skH(i + vec3(1,0,1)), f.x), mix(skH(i + vec3(0,1,1)), skH(i + vec3(1,1,1)), f.x), f.y), f.z); }
          ` + sh.fragmentShader.replace('#include <map_fragment>', `
          {
            vec3 q = vSkP - uSkC;
            float along = dot(q, uSkL) / uSkH.x;            // -1..1 nose..tail
            float up = dot(q, uSkU) / uSkH.y;               // -1..1 feet..back
            float nUp = dot(normalize(vSkN), uSkU);         // facing up (back) or down (belly)
            vec3 wp = q / uSkH.x * 9.0;
            float mot = skN(wp * 2.3) * 0.6 + skN(wp * 5.1) * 0.4;
            float back = smoothstep(-0.05, 0.75, nUp + up * 0.25 + (mot - 0.5) * 0.45);
            vec3 belly = vec3(0.80, 0.66, 0.44), flank = vec3(0.62, 0.32, 0.10), dorsal = vec3(0.22, 0.09, 0.04);
            vec3 col = mix(belly, flank, smoothstep(-0.75, -0.2, nUp + (mot - 0.5) * 0.4));
            col = mix(col, dorsal, back * 0.9);
            // irregular dark cross bands over the back, flanks and tail
            float band = sin(along * 30.0 + skN(wp * 1.1) * 5.5);
            col = mix(col, vec3(0.08, 0.05, 0.03), smoothstep(0.3, 0.85, band) * smoothstep(-0.45, 0.2, nUp) * 0.85);
            // fine scale mottling
            col *= 0.72 + mot * 0.5;
            diffuseColor.rgb *= col;
          }`);
      };
      m.customProgramCacheKey = () => 'dinoSkin';
      m.needsUpdate = true;
    });
  });
}

// The rooster + hen pack is ONE merged mesh: split it into connected islands, cluster the islands
// into the two birds, keep one (0 = bigger rooster, 1 = hen) and turn it so the head faces +z.
function splitBird(root, which) {
  root.updateMatrixWorld(true);
  let src = null;
  root.traverse((o) => { if (!src && o.isMesh) src = o; });
  if (!src) return;
  const g = toFloatGeometry(src.geometry);
  g.applyMatrix4(src.matrixWorld);
  const pos = g.attributes.position;
  const n = pos.count;
  const index = g.index ? g.index.array : Array.from({ length: n }, (_, i) => i);
  const par = new Int32Array(n).map((_, i) => i);
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const unite = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) par[ra] = rb; };
  for (let t = 0; t < index.length; t += 3) { unite(index[t], index[t + 1]); unite(index[t], index[t + 2]); }
  const weld = new Map();
  for (let i = 0; i < n; i++) { const k = pos.getX(i).toFixed(4) + ',' + pos.getY(i).toFixed(4) + ',' + pos.getZ(i).toFixed(4); const w = weld.get(k); if (w === undefined) weld.set(k, i); else unite(i, w); }
  const all = new THREE.Box3().setFromBufferAttribute(pos);
  const axis = all.max.x - all.min.x >= all.max.z - all.min.z ? 'x' : 'z';
  const isl = new Map();
  for (let i = 0; i < n; i++) { const r = find(i); const e = isl.get(r) || { s: 0, c: 0 }; e.s += axis === 'x' ? pos.getX(i) : pos.getZ(i); e.c++; isl.set(r, e); }
  const cents = [...isl.entries()].map(([r, e]) => ({ r, v: e.s / e.c })).sort((a, b) => a.v - b.v);
  let cut = 0, best = -1;
  for (let i = 0; i + 1 < cents.length; i++) { const gap = cents[i + 1].v - cents[i].v; if (gap > best) { best = gap; cut = (cents[i].v + cents[i + 1].v) / 2; } }
  const side = new Map(cents.map((e) => [e.r, e.v < cut ? 0 : 1]));
  const tris = [[], []];
  for (let t = 0; t < index.length; t += 3) tris[side.get(find(index[t]))].push(index[t], index[t + 1], index[t + 2]);
  const heightOf = (I) => { let lo = Infinity, hi = -Infinity; for (const v of I) { const y = pos.getY(v); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };
  const order = heightOf(tris[0]) >= heightOf(tris[1]) ? [0, 1] : [1, 0];
  const keep = tris[order[which]];
  const geo = g.clone();
  geo.setIndex(keep);
  // head = highest vertices, forward of the body centre: rotate it onto +z
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  const c = b.getCenter(new THREE.Vector3());
  let hx = 0, hz = 0, hc = 0;
  const yTop = b.min.y + (b.max.y - b.min.y) * 0.8;
  for (const v of keep) if (pos.getY(v) > yTop) { hx += pos.getX(v) - c.x; hz += pos.getZ(v) - c.z; hc++; }
  geo.translate(-c.x, -b.min.y, -c.z);
  if (hc) geo.rotateY(Math.atan2(-hx, hz)); // head direction -> +z
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, src.material);
  mesh.castShadow = true;
  while (root.children.length) root.remove(root.children[0]);
  root.add(mesh);
}

// ---- Vehicle wheels: the vehicle models are single merged meshes, so find the tyres by
// geometry (disc-shaped islands touching the ground), cut them out and spin them for real.
function bakeToRoot(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
  for (const m of meshes) {
    const geo = toFloatGeometry(m.geometry);
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    if (!geo.index) { const n = geo.attributes.position.count; const ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; geo.setIndex(new THREE.BufferAttribute(ix, 1)); }
    m.geometry = geo;
    m.removeFromParent();
    m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
    root.add(m);
  }
  return meshes;
}
const AXIS_I = { x: 0, y: 1, z: 2 };
function extractWheels(root, fwd) {
  const meshes = bakeToRoot(root);
  const box = new THREE.Box3();
  meshes.forEach((m) => { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); });
  const size = box.getSize(new THREE.Vector3());
  const fi = AXIS_I[fwd.replace('-', '')];
  const li = fi === 0 ? 2 : 0;
  const H = size.y;
  const islands = [];
  for (const m of meshes) {
    const pos = m.geometry.attributes.position.array;
    const idx = m.geometry.index.array;
    const n = pos.length / 3;
    const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
    const key = new Map();
    const qz = Math.max(size.x, size.y, size.z) * 1e-4;
    for (let i = 0; i < n; i++) {
      const k = Math.round(pos[i * 3] / qz) + ',' + Math.round(pos[i * 3 + 1] / qz) + ',' + Math.round(pos[i * 3 + 2] / qz);
      const o = key.get(k); if (o === undefined) key.set(k, i); else uni(i, o);
    }
    for (let t = 0; t < idx.length; t += 3) { uni(idx[t], idx[t + 1]); uni(idx[t + 1], idx[t + 2]); }
    const map = new Map();
    for (let t = 0; t < idx.length; t += 3) {
      const r = find(idx[t]);
      let isl = map.get(r);
      if (!isl) { isl = { mesh: m, tris: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }; map.set(r, isl); islands.push(isl); }
      isl.tris.push(t);
      for (let k = 0; k < 3; k++) { const v = idx[t + k]; for (let a = 0; a < 3; a++) { const x = pos[v * 3 + a]; if (x < isl.min[a]) isl.min[a] = x; if (x > isl.max[a]) isl.max[a] = x; } }
    }
  }
  const dims = (i) => [i.max[0] - i.min[0], i.max[1] - i.min[1], i.max[2] - i.min[2]];
  const ctr = (i) => [(i.max[0] + i.min[0]) / 2, (i.max[1] + i.min[1]) / 2, (i.max[2] + i.min[2]) / 2];
  let tires = islands.filter((i) => {
    const d = dims(i);
    return i.tris.length >= 16 && d[1] > 0.1 * H && d[1] < 0.65 * H && Math.abs(d[fi] - d[1]) < 0.3 * d[1] && d[li] < d[1] * 0.95 && i.min[1] < box.min.y + 0.1 * H;
  }).sort((a, b) => dims(b)[1] - dims(a)[1]);
  const wheels = [];
  for (const t of tires) {
    const c = ctr(t);
    const host = wheels.find((w) => Math.abs(w.c[fi] - c[fi]) < w.r * 0.6 && Math.abs(w.c[1] - c[1]) < w.r * 0.6 && Math.abs(w.c[li] - c[li]) < w.r);
    if (host) { host.parts.push(t); continue; }
    wheels.push({ c, r: dims(t)[1] / 2, w: dims(t)[li], parts: [t] });
  }
  if (!wheels.length || wheels.length > 20) return;
  // Hubs / rims / bolts that sit inside a tyre spin with it
  for (const isl of islands) {
    if (tires.includes(isl)) continue;
    const c = ctr(isl), d = dims(isl);
    const w = wheels.find((w) => Math.hypot(c[fi] - w.c[fi], c[1] - w.c[1]) < w.r * 0.85 && Math.abs(c[li] - w.c[li]) < w.w * 0.9 + w.r * 0.15 && d[1] <= w.r * 2.05 && d[fi] <= w.r * 2.05);
    if (w) w.parts.push(isl);
  }
  const axis = new THREE.Vector3(0, 1, 0).cross(new THREE.Vector3(fi === 0 ? 1 : 0, 0, fi === 2 ? 1 : 0)).normalize();
  if (fwd.startsWith('-')) axis.negate();
  const removed = new Map();
  for (const w of wheels) {
    const g = new THREE.Group();
    g.position.set(w.c[0], w.c[1], w.c[2]);
    g.userData.wheel = { axis: axis.toArray(), r: w.r };
    const byMesh = new Map();
    w.parts.forEach((p) => { if (!byMesh.has(p.mesh)) byMesh.set(p.mesh, []); byMesh.get(p.mesh).push(...p.tris); });
    for (const [m, tris] of byMesh) {
      const src = m.geometry;
      const pos = src.attributes.position, nor = src.attributes.normal, uv = src.attributes.uv;
      const idx = src.index.array;
      const P = [], Nn = [], U = [];
      for (const t of tris) for (let k = 0; k < 3; k++) {
        const v = idx[t + k];
        P.push(pos.getX(v) - w.c[0], pos.getY(v) - w.c[1], pos.getZ(v) - w.c[2]);
        if (nor) Nn.push(nor.getX(v), nor.getY(v), nor.getZ(v));
        if (uv) U.push(uv.getX(v), uv.getY(v));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      if (nor) geo.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
      if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      const wm = new THREE.Mesh(geo, m.material);
      wm.castShadow = m.castShadow;
      g.add(wm);
      if (!removed.has(m)) removed.set(m, new Set());
      tris.forEach((t) => removed.get(m).add(t));
    }
    root.add(g);
  }
  for (const [m, set] of removed) {
    const idx = m.geometry.index.array;
    const keep = [];
    for (let t = 0; t < idx.length; t += 3) if (!set.has(t)) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    m.geometry.setIndex(keep);
  }
  root.userData.wheelCount = wheels.length;
}
// A vehicle made of hundreds of little parts costs a draw call for each: weld the ones that share a material and move together
function weldParts(root) {
  const hosts = [root]; root.traverse((o) => { if (o.userData.wheel) hosts.push(o); });
  for (const host of hosts) {
    const byMat = new Map();
    host.children.forEach((m) => { if (m.isMesh && !m.isSkinnedMesh && !m.children.length && !Array.isArray(m.material) && !m.morphTargetInfluences) { if (!byMat.has(m.material)) byMat.set(m.material, []); byMat.get(m.material).push(m); } });
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const geos = list.map((m) => {
        m.updateMatrix();
        const src = m.geometry, g = new THREE.BufferGeometry(), n = src.attributes.position.count;
        ['position', 'normal', 'uv'].forEach((k) => { if (src.attributes[k]) g.setAttribute(k, src.attributes[k]); });
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
        if (!g.attributes.normal) g.computeVertexNormals();
        g.setIndex(src.index || [...Array(n).keys()]);
        const f = toFloatGeometry(g);
        f.applyMatrix4(m.matrix);
        return f;
      });
      const one = mergeGeometries(geos);
      if (!one) continue;
      // see-through materials relied on part-by-part sorting; a welded body needs the depth buffer
      if (mat.transparent && mat.opacity >= 1) { mat.transparent = false; mat.depthWrite = true; mat.alphaTest = 0.4; mat.needsUpdate = true; }
      const w = new THREE.Mesh(one, mat);
      w.castShadow = list[0].castShadow; w.receiveShadow = list[0].receiveShadow;
      list.forEach((m) => { m.removeFromParent(); m.geometry.dispose(); });
      host.add(w);
    }
  }
}
// Clothes, hair and body exported with a skeleton each, all of them the same bones: one is enough (each one is worked
// out and uploaded again every frame)
function shareSkeletons(model) {
  const kept = [];
  model.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const s = o.skeleton;
    const same = kept.find((k) => k.bones.length === s.bones.length && k.bones.every((b, i) => b === s.bones[i]) && k.boneInverses.every((m, i) => m.elements.every((v, e) => Math.abs(v - s.boneInverses[i].elements[e]) < 1e-5)));
    if (same) o.skeleton = same; else kept.push(s);
  });
}

// ---- Wing flap for static dragon meshes (no skeleton): vertices beyond the body sweep up and
// down around the shoulder line in the vertex shader. Costs nothing on the CPU.
const flapUniforms = { uFlapTime: { value: 0 } };
function applyWingFlap(root, def) {
  const meshes = bakeToRoot(root);
  const box = new THREE.Box3();
  meshes.forEach((m) => { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); });
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const li = def.fwd.replace('-', '') === 'x' ? 'z' : 'x';
  const span = li === 'x' ? size.x : size.z;
  const body = span * 0.11;
  const pivotY = c.y + size.y * 0.08;
  const done = new Set();
  meshes.forEach((m) => [].concat(m.material).forEach((mat) => {
    if (done.has(mat)) return;
    done.add(mat);
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uFlapTime = flapUniforms.uFlapTime;
      sh.vertexShader = 'uniform float uFlapTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float lat = transformed.${li} - ${c[li].toFixed(4)};
          float ax = abs(lat);
          float w = smoothstep(${body.toFixed(4)}, ${(body + span * 0.3).toFixed(4)}, ax);
          float ang = (sin(uFlapTime * ${(3.2 * def.flap).toFixed(3)}) * 0.55 + 0.12) * w;
          vec2 p = vec2(ax - ${body.toFixed(4)}, transformed.y - ${pivotY.toFixed(4)});
          float cs = cos(ang), sn = sin(ang);
          vec2 r = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
          transformed.${li} = ${c[li].toFixed(4)} + sign(lat) * (r.x + ${body.toFixed(4)});
          transformed.y = r.y + ${pivotY.toFixed(4)} - ax * 0.0;
        }`);
    };
    mat.customProgramCacheKey = () => 'flap-' + def.file;
    mat.needsUpdate = true;
  }));
}

// Static (unrigged) dinosaur scans: a vertex-shader walk cycle. Feet are found from the lowest
// vertices; each leg swings about its hip, quadrupeds in a diagonal gait, bipeds alternating.
function applyLegGait(root, def) {
  const meshes = bakeToRoot(root);
  const box = new THREE.Box3();
  meshes.forEach((m) => { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); });
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const fa = def.fwd.replace('-', '');
  const li = fa === 'x' ? 'z' : 'x';
  const g = def.gait;
  const footY = box.min.y + size.y * 0.12;
  // foot centres along the forward axis, per leg (lateral side, front/back)
  const acc = {};
  const v = new THREE.Vector3();
  meshes.forEach((m) => {
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 3) {
      v.fromBufferAttribute(pos, i);
      if (v.y > footY) continue;
      const sl = v[li] >= c[li] ? 1 : 0;
      const sf = g.legs === 4 ? (v[fa] >= c[fa] ? 1 : 0) : 0;
      const k = sl * 2 + sf;
      (acc[k] = acc[k] || [0, 0])[0] += v[fa];
      acc[k][1]++;
    }
  });
  const fc = [0, 1, 2, 3].map((k) => (acc[k] && acc[k][1] ? acc[k][0] / acc[k][1] : c[fa]));
  const len = size[fa];
  const hipY = box.min.y + size.y * g.hip;
  const band = size.y * 0.14;
  const latIn = size[li] * 0.05;
  const latOut = size[li] * 0.16;
  const rad = len * (g.legs === 4 ? 0.13 : 0.12);
  const f = (n) => n.toFixed(4);
  const done = new Set();
  meshes.forEach((m) => [].concat(m.material).forEach((mat) => {
    if (done.has(mat)) return;
    done.add(mat);
    // Each spawned animal gets its own gait clock (userData.gaitU) so its legs stop when it stops
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uFlapTime = this.userData.gaitU || flapUniforms.uFlapTime;
      sh.vertexShader = 'uniform float uFlapTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float lat = transformed.${li} - ${f(c[li])};
          float fw = transformed.${fa};
          float sl = lat >= 0.0 ? 1.0 : 0.0;
          float sf = ${g.legs === 4 ? `fw >= ${f(c[fa])} ? 1.0 : 0.0` : '0.0'};
          float k = sl * 2.0 + sf;
          float fcv = k < 0.5 ? ${f(fc[0])} : k < 1.5 ? ${f(fc[1])} : k < 2.5 ? ${f(fc[2])} : ${f(fc[3])};
          float mLeg = (1.0 - smoothstep(${f(rad)}, ${f(rad * 1.7)}, abs(fw - fcv)))
                     * smoothstep(${f(latIn)}, ${f(latOut)}, abs(lat))
                     * (1.0 - smoothstep(${f(hipY - band)}, ${f(hipY)}, transformed.y));
          float ph = ${g.legs === 4 ? '(abs(sl - sf) < 0.5 ? 0.0 : 3.14159)' : '(sl > 0.5 ? 0.0 : 3.14159)'};
          float sw = sin(uFlapTime * ${f(g.freq)} + ph);
          float ang = sw * ${f(g.amp)} * mLeg;
          // lift the swinging foot a little
          float lift = max(0.0, sw) * ${f(size.y * 0.05)} * mLeg * (1.0 - smoothstep(${f(box.min.y)}, ${f(hipY)}, transformed.y));
          vec2 p = vec2(fw - fcv, transformed.y - ${f(hipY)});
          float cs = cos(ang), sn = sin(ang);
          transformed.${fa} = fcv + p.x * cs - p.y * sn;
          transformed.y = ${f(hipY)} + p.x * sn + p.y * cs + lift;
        }`);
    };
    mat.customProgramCacheKey = () => 'gait-' + def.file;
    mat.needsUpdate = true;
  }));
}

// A cheering fan's face (morph targets): mouth wide open shouting on the loud moves (and while she
// runs in), a grin otherwise, and a blink every few seconds
const FAN_LOUD = /cheer|shout|battle_cry|fist_pump|victory|taunt|jump/;
function updateFanFace(n, R, dt) {
  if (!n.face) {
    n.face = [];
    n.obj.traverse((o) => { if (o.morphTargetDictionary && o.morphTargetInfluences) n.face.push(o); });
    n.blinkAt = n.t + 2 + Math.random() * 3;
  }
  const acting = R.actFor !== undefined && n.t >= R.actAt && n.t < R.actUntil;
  const loud = (acting && FAN_LOUD.test(R.actFor)) || R.v > 0.5;
  // shouts come in bursts: open-close a couple of times a second
  const yell = loud ? 0.55 + 0.45 * Math.max(0, Math.sin(n.t * 7.5)) : 0;
  const k = Math.min(1, dt * 10);
  let blink = 0;
  if (n.t > n.blinkAt) { const bt = n.t - n.blinkAt; blink = bt < 0.14 ? Math.sin((bt / 0.14) * Math.PI) : 0; if (bt >= 0.14) n.blinkAt = n.t + 2 + Math.random() * 4; }
  const want = { jawOpen: yell * 0.8, mouthStretchLeft: yell * 0.5, mouthStretchRight: yell * 0.5, mouthUpperUpLeft: yell * 0.35, mouthUpperUpRight: yell * 0.35,
    mouthSmileLeft: loud ? 0.25 : 0.55, mouthSmileRight: loud ? 0.25 : 0.55, eyeBlinkLeft: blink, eyeBlinkRight: blink };
  for (const m of n.face) for (const [name, v] of Object.entries(want)) {
    const i = m.morphTargetDictionary[name]; if (i === undefined) continue;
    m.morphTargetInfluences[i] += (v - m.morphTargetInfluences[i]) * (name.startsWith('eye') ? 1 : k);
  }
}

// Drawn katana for the samurai: built along +y from the grip (y = 0 at the right hand), edge toward +x
function makeKatana() {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#e4e8ee', metalness: 0.55, roughness: 0.22 });
  const dark = new THREE.MeshStandardMaterial({ color: '#16120f', metalness: 0.1, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: '#b8913e', metalness: 0.6, roughness: 0.35 });
  // blade: gently curved (sori), tapering to a kissaki
  const L = 0.72, base = 0.05, W = 0.032, sori = 0.018;
  const sh = new THREE.Shape();
  const N = 24, back = [], edge = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = base + t * L, bend = -sori * Math.sin(t * Math.PI * 0.5) ** 2;
    const w = t < 0.92 ? W * (1 - 0.3 * t) : W * 0.72 * (1 - (t - 0.92) / 0.08);
    back.push([bend - w * 0.5, y]); edge.push([bend + w * 0.5, y]);
  }
  sh.moveTo(edge[0][0], edge[0][1]);
  edge.forEach(([x, y]) => sh.lineTo(x, y));
  for (let i = N; i >= 0; i--) sh.lineTo(back[i][0], back[i][1]);
  const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.007, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.002, bevelSegments: 1, steps: 1 });
  bg.translate(0, 0, -0.0035);
  const blade = new THREE.Mesh(bg, steel);
  // habaki + tsuba (oval guard) + wrapped tsuka with a gold kashira
  const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.03, 0.012), gold); habaki.position.y = 0.062;
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.009, 20), dark); tsuba.scale.set(1, 1, 0.82); tsuba.position.y = 0.04;
  const tsuka = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.27, 10), dark); tsuka.scale.set(1.15, 1, 0.85); tsuka.position.y = -0.1;
  const kashira = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.02, 10), gold); kashira.scale.set(1.15, 1, 0.85); kashira.position.y = -0.24;
  g.add(blade, habaki, tsuba, tsuka, kashira);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
// Mount on the hand bone: hand-local blade axis / edge direction / grip offset (metres; the bone is in cm)
function mountKatana(bone, k) {
  const s = new THREE.Vector3(); bone.getWorldScale(s);
  const sw = makeKatana();
  const Y = new THREE.Vector3(...k.axis).normalize(), X0 = new THREE.Vector3(...k.edge);
  const X = X0.addScaledVector(Y, -X0.dot(Y)).normalize(), Z = new THREE.Vector3().crossVectors(X, Y);
  sw.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  sw.position.set(...k.grip).multiplyScalar(k.unit);
  sw.scale.setScalar(k.unit);
  bone.add(sw);
  return sw;
}

// Phone held in a hand bone (bone space is cm on these rigs): dark slab with a lit screen
function mountPhone(bone) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.155, 0.009), new THREE.MeshStandardMaterial({ color: '#15171c', metalness: 0.4, roughness: 0.35 }));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.14), new THREE.MeshBasicMaterial({ color: '#9fd4ff' }));
  scr.position.z = 0.0048; body.add(scr);
  g.add(body);
  g.position.set(0, 6, 2); g.scale.setScalar(100);
  bone.add(g);
  return g;
}

// Fliers are far away: their shadows would never land in the arena
const NPC_SHINY = new Set(['roadRoller', 'tank', 't34', 'excavator', 'utilityTruck', 'armoredTruck', 'chopper', 'jet']);
const NPC_NO_SHADOW = new Set(['jet', 'chopper', 'crystalDragon', 'violetDragon', 'shadowDragon', 'sanctumDragon']);
const FWD_ANGLE = { z: 0, x: Math.PI / 2, '-x': -Math.PI / 2, '-z': Math.PI };

async function spawnNPC(cfg, ctx) {
  const def = NPC[cfg.type];
  if (!def) return null;
  // Ground patrols run behind the spectator ring
  if (cfg.mode === 'patrol' && !cfg.front && cfg.z > -19.5 && cfg.z < -7 && def.size > 2) cfg = { ...cfg, z: -19.5 - (def.size > 6 ? 2 : 0) };
  const gltf = await getTemplate(cfg.type);
  const model = cloneSkinned(gltf.scene);
  shareSkeletons(model);
  model.traverse((o) => { o.userData.shared = true; });
  const holder = new THREE.Group();
  const inner = new THREE.Group();
  inner.add(model);
  holder.add(inner);
  // Bounds with the skeleton posed (world matrices updated first): measuring an un-updated SkinnedMesh collapsed it (models scaled to 0)
  const geoBox = (root) => {
    root.updateMatrixWorld(true);
    const b = new THREE.Box3();
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.isSkinnedMesh) { o.computeBoundingBox(); b.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); }
      else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); }
    });
    return b;
  };
  let box = geoBox(model);
  const size = box.getSize(new THREE.Vector3());
  model.scale.multiplyScalar(def.size / Math.max(size.x, size.y, size.z, 1e-4));
  box = geoBox(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.x -= c.x;
  model.position.z -= c.z;
  model.position.y -= box.min.y;
  inner.rotation.y = -FWD_ANGLE[def.fwd]; // model now faces +z inside holder
  holder.userData.shared = true;

  const inst = { cfg, def, obj: holder, inner, mixer: null, actions: {}, t: Math.random() * 100, dir: cfg.startDir || 1, wait: 0 };
  if (def.gait) {
    inst.gaitU = { value: Math.random() * 10 };
    const swap = new Map();
    model.traverse((o) => {
      if (!o.isMesh) return;
      const one = (m) => {
        if (!m || !m.onBeforeCompile) return m;
        if (!swap.has(m)) {
          const nm = m.clone();
          nm.onBeforeCompile = m.onBeforeCompile; nm.customProgramCacheKey = m.customProgramCacheKey;
          nm.userData.gaitU = inst.gaitU;
          swap.set(m, nm);
        }
        return swap.get(m);
      };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    });
  }
  if (def.phone) { let bone = null; model.traverse((o) => { if (o.name === def.phone) bone = o; }); if (bone) mountPhone(bone); }
  if (def.flash) { inst.glow = new THREE.PointLight('#ffffff', 0, 9, 2); inst.glow.position.set(0, def.size * 0.95, 0.8); holder.add(inst.glow); }
  if (def.katana) {
    let bone = null; model.traverse((o) => { if (o.name === def.katana.bone) bone = o; });
    if (bone) mountKatana(bone, def.katana);
  }
  if (def.castGlow) {   // spell light at her hands, lit while she casts
    inst.glow = new THREE.PointLight(def.castGlow, 0, 7, 2);
    inst.glow.position.set(0, def.size * 0.8, 1.3);
    holder.add(inst.glow);
  }
  if (def.proc) inst.rig = makeProcRig(model, def.proc);
  inst.wheels = [];
  model.traverse((o) => { if (o.userData.wheel) inst.wheels.push({ o, axis: new THREE.Vector3(...o.userData.wheel.axis), r: o.userData.wheel.r * model.scale.x }); });
  if (def.roller) rigRoller(inst, model);
  if (def.planarShadow) addPlanarShadow(model, ctx.sunDir);
  if (gltf.animations && gltf.animations.length) {
    inst.mixer = new THREE.AnimationMixer(model);
    gltf.animations.forEach((clip) => { inst.actions[clip.name] = inst.mixer.clipAction(clip); });
    playAnim(inst, def.anim);
    ctx.mixers.push(inst.mixer);
  }
  if (cfg.mode === 'patrol') {
    const [a, b] = cfg.x;
    holder.position.set(a + Math.random() * (b - a), 0, cfg.z);
    if (def.moveAnim) playAnim(inst, def.moveAnim);
  } else if (cfg.mode === 'roam') {
    holder.position.set(cfg.x[0] + Math.random() * (cfg.x[1] - cfg.x[0]), 0, cfg.z[0] + Math.random() * (cfg.z[1] - cfg.z[0]));
    holder.rotation.y = Math.random() * Math.PI * 2;
  } else if (cfg.mode === 'play') {
    holder.position.set(cfg.pos[0], 0, cfg.pos[1]);
    holder.rotation.y = Math.random() * Math.PI * 2;
  } else if (cfg.mode === 'graze') {
    holder.position.set(cfg.pos[0], 0, cfg.pos[1]);
    holder.rotation.y = Math.random() * Math.PI * 2;
    if (inst.actions['idle-chew']) inst.actions['idle-chew'].time = Math.random() * 4;
  } else if (cfg.mode === 'idle' || cfg.mode === 'lurk' || cfg.mode === 'cheer') {
    holder.position.set(...cfg.pos);
    holder.rotation.y = cfg.facing ? Math.atan2(-cfg.pos[0], -cfg.pos[2]) : (cfg.heading || 0);
  } else if (cfg.mode === 'hover') {
    holder.position.set(...cfg.pos);
  } else if (cfg.mode === 'flyby') {
    holder.visible = false;
    inst.wait = 1 + Math.random() * 4;
  }
  if (cfg.beam) {
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(4, 26, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: '#cfe6ff', transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.position.y = -13;
    beam.rotation.x = 0.25;
    holder.add(beam);
  }
  ctx.npcs.push(inst);
  return inst;
}
// ---- High-detail T-rex scan (static mesh): skinned at load ------------------------------------
// Joints in the scan's own units (head +z, tail -z, y up, ~12 long). Names follow makeProcRig:
// spine001.. (body / neck), face (head), spine.004 = lower jaw, tail001.., thigh/shin/foot L|R.
// +x leg is planted back, -x leg forward in the scan's stance.
const REX_JOINTS = [
  ['spine001', null, [0, 3.6, 0.2]], ['spine002', 'spine001', [0, 3.85, 1.4]], ['spine003', 'spine002', [0, 4.1, 2.35]],
  ['spine005', 'spine003', [0, 4.55, 2.9]], ['face', 'spine005', [0, 4.95, 3.3]], ['headEnd', 'face', [0, 4.75, 6.0]],
  ['spine004', 'face', [0, 4.82, 3.38]], ['spine006', 'spine004', [0, 4.42, 5.3]], ['jawEnd', 'spine006', [0, 4.32, 5.95]],
  ['tail001', 'spine001', [0, 3.75, -1.3]], ['tail002', 'tail001', [0, 3.85, -2.4]], ['tail003', 'tail002', [0.02, 4.0, -3.4]],
  ['tail004', 'tail003', [0.15, 4.12, -4.3]], ['tail005', 'tail004', [0.4, 4.2, -5.0]], ['tail006', 'tail005', [0.75, 4.12, -5.6]],
  ['tailEnd', 'tail006', [1.1, 4.0, -6.0]],
  ['thighL', 'spine001', [0.75, 3.0, 0.25]], ['shinL', 'thighL', [0.95, 2.0, 0.05]], ['footL', 'shinL', [0.75, 0.72, -1.2]], ['toeL', 'footL', [0.88, 0.06, -0.55]],
  ['thighR', 'spine001', [-0.75, 3.0, 0.25]], ['shinR', 'thighR', [-1.0, 2.0, 1.2]], ['footR', 'shinR', [-0.8, 0.72, 0.9]], ['toeR', 'footR', [-0.85, 0.06, 1.75]]
];
const REX_SEG = { spine001: 'spine002', spine002: 'spine003', spine003: 'spine005', spine005: 'face', face: 'headEnd',
  tail001: 'tail002', tail002: 'tail003', tail003: 'tail004', tail004: 'tail005', tail005: 'tail006', tail006: 'tailEnd',
  thighL: 'shinL', shinL: 'footL', footL: 'toeL', thighR: 'shinR', shinR: 'footR', footR: 'toeR' };
// closed mouth line (lip seam) from the hinge to the snout: y at z
const rexLip = (z) => 4.92 - Math.max(0, Math.min(1, (z - 3.35) / 2.6)) * 0.4;
const rexHalfW = (z) => {
  const k = [[3.4, 0.46], [4.0, 0.5], [4.6, 0.48], [5.2, 0.37], [5.85, 0.2]];
  if (z <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (z <= k[i][0]) { const t = (z - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * t; }
  return k[k.length - 1][1];
};
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function autoRigRex(root) {
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
  if (!meshes.length) return;
  const abs = {}, bones = {}, list = [];
  for (const [name, parent, p] of REX_JOINTS) {
    const b = new THREE.Bone();
    b.name = name === 'spine004' ? 'spine.004' : name === 'spine006' ? 'spine.006' : name;
    abs[name] = new THREE.Vector3(...p);
    if (parent) { b.position.copy(abs[name]).sub(abs[parent]); bones[parent].add(b); } else b.position.copy(abs[name]);
    bones[name] = b;
    list.push(b);
  }
  root.add(bones.spine001);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);
  const idx = Object.fromEntries(REX_JOINTS.map(([n], i) => [n, i]));
  const segs = Object.keys(REX_SEG).map((n) => ({ i: idx[n], a: abs[n], b: abs[REX_SEG[n]], n,
    side: /L$/.test(n) ? 1 : /R$/.test(n) ? -1 : 0, leg: /^(thigh|shin|foot)/.test(n), tail: /^tail/.test(n), head: n === 'face' }));
  const ab = new THREE.Vector3(), ap = new THREE.Vector3(), q = new THREE.Vector3(), v = new THREE.Vector3();
  const distSeg = (p, s) => {
    ab.subVectors(s.b, s.a); ap.subVectors(p, s.a);
    const t = Math.max(0, Math.min(1, ap.dot(ab) / ab.lengthSq()));
    return q.copy(s.a).addScaledVector(ab, t).distanceTo(p);
  };
  for (const m of meshes) {
    let g = m.geometry;
    const pos = g.attributes.position, n = pos.count;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const ys = new Float32Array(n), zs = new Float32Array(n), zf = new Float32Array(n), head = new Uint8Array(n);
    const cand = [];
    for (let k = 0; k < n; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld);   // scan units (meshopt-quantized meshes carry a node transform)
      ys[k] = v.y; zs[k] = v.z;
      cand.length = 0;
      // soft gates (hard cut-offs tear the skin where neighbouring verts pick different bones)
      const legZone = smooth(3.55, 2.85, v.y) * smooth(-2.6, -2.1, v.z) * smooth(3.1, 2.6, v.z);
      for (const s of segs) {
        let f = 1;
        if (s.leg) f = legZone * smooth(-0.05, 0.4, v.x * s.side);
        else if (s.tail) f = smooth(-0.2, -0.9, v.z);
        else if (s.head) f = smooth(2.7, 3.1, v.z);
        if (f <= 0.001) continue;
        const d = distSeg(v, s);
        cand.push([s.i, f / Math.pow(d * d + 0.012, 2)]);
      }
      cand.sort((a, b) => b[1] - a[1]);
      // head verts keep slot 0 for the lower jaw (its weight is set once the lip seam is cut, below)
      head[k] = v.z > 3.0 ? 1 : 0;
      zf[k] = head[k] ? smooth(3.25, 3.95, v.z) : 0;
      const c0 = head[k], nC = Math.min(4 - c0, cand.length);
      let tot = 0;
      for (let c = 0; c < nC; c++) tot += cand[c][1];
      if (c0) si[k * 4] = idx.spine004;
      for (let c = 0; c < nC; c++) { si[k * 4 + c0 + c] = cand[c][0]; sw[k * 4 + c0 + c] = cand[c][1] / tot; }
    }
    // The scan's mouth is modelled shut: upper and lower lips share triangles. Split the head along the
    // lip seam (triangles under it ride the jaw) and duplicate the verts both sides use, so the jaw
    // drops open onto the mouth interior instead of dragging a curtain of stretched skin.
    if (!g.index) { const ia = new Uint32Array(n); for (let k = 0; k < n; k++) ia[k] = k; g.setIndex(new THREE.BufferAttribute(ia, 1)); }
    const ix = Uint32Array.from(g.index.array), T = ix.length / 3;
    const triJ = new Uint8Array(T), used = new Uint8Array(n);   // used: 1 = upper side, 2 = jaw side
    for (let t = 0; t < T; t++) {
      const i0 = ix[t * 3], i1 = ix[t * 3 + 1], i2 = ix[t * 3 + 2];
      if (!(head[i0] || head[i1] || head[i2])) continue;
      const cy = (ys[i0] + ys[i1] + ys[i2]) / 3, cz = (zs[i0] + zs[i1] + zs[i2]) / 3;
      const jSide = cz > 3.0 && rexLip(cz) - cy > 0.02;
      triJ[t] = jSide ? 1 : 0;
      const bit = jSide ? 2 : 1;
      used[i0] |= bit; used[i1] |= bit; used[i2] |= bit;
    }
    const dup = new Int32Array(n).fill(-1);
    let D = 0;
    for (let k = 0; k < n; k++) if (head[k] && used[k] === 3) dup[k] = n + D++;
    for (let t = 0; t < T; t++) if (triJ[t]) for (let c = 0; c < 3; c++) { const vi = ix[t * 3 + c]; if (dup[vi] >= 0) ix[t * 3 + c] = dup[vi]; }
    const N2 = n + D, src = new Int32Array(N2);
    for (let k = 0; k < n; k++) src[k] = k;
    for (let k = 0; k < n; k++) if (dup[k] >= 0) src[dup[k]] = k;
    const g2 = new THREE.BufferGeometry();
    for (const name of Object.keys(g.attributes)) {
      const at = g.attributes[name], isz = at.itemSize;
      const Ctor = at.array.constructor;
      const na = new THREE.BufferAttribute(new Ctor(N2 * isz), isz, at.normalized);
      for (let k = 0; k < N2; k++) for (let c = 0; c < isz; c++) na.setComponent(k, c, at.getComponent(src[k], c));
      g2.setAttribute(name, na);
    }
    g2.setIndex(new THREE.BufferAttribute(ix, 1));
    for (const gr of g.groups) g2.addGroup(gr.start, gr.count, gr.materialIndex);
    g2.boundingBox = g.boundingBox; g2.boundingSphere = g.boundingSphere;
    const si2 = new Uint16Array(N2 * 4), sw2 = new Float32Array(N2 * 4);
    for (let k = 0; k < N2; k++) {
      const o = src[k];
      for (let c = 0; c < 4; c++) { si2[k * 4 + c] = si[o * 4 + c]; sw2[k * 4 + c] = sw[o * 4 + c]; }
      if (!head[o]) continue;
      // duplicate -> jaw copy; shared original -> upper copy; single-sided verts follow their triangles
      const onJaw = k >= n ? true : dup[o] >= 0 ? false : used[o] === 2;
      const jw = onJaw ? zf[o] : 0;
      sw2[k * 4] = jw;
      for (let c = 1; c < 4; c++) sw2[k * 4 + c] *= 1 - jw;
    }
    g.dispose();
    g = g2;
    const si_ = si2, sw_ = sw2;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si_, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw_, 4));
    const sm = new THREE.SkinnedMesh(g, m.material);
    sm.name = m.name; sm.position.copy(m.position); sm.quaternion.copy(m.quaternion); sm.scale.copy(m.scale);
    sm.castShadow = m.castShadow; sm.receiveShadow = m.receiveShadow; sm.frustumCulled = false;
    sm.userData = { ...m.userData };
    // the mouth opens: the inside of the head shell shows (textured, shaded dark)
    [].concat(sm.material).forEach((mt) => { if (mt) mt.side = THREE.DoubleSide; });
    m.parent.add(sm); m.parent.remove(m);
    sm.updateMatrixWorld(true);
    sm.bind(skeleton, sm.matrixWorld);
  }
  buildRexMouth(bones);
}

// Mouth interior for the roar: palate + upper teeth ride the head, tongue + lower teeth the jaw
function buildRexMouth(bones) {
  const flesh = new THREE.MeshStandardMaterial({ color: '#5c1a1a', roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
  const tongue = new THREE.MeshStandardMaterial({ color: '#8a2c2c', roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
  const tooth = new THREE.MeshStandardMaterial({ color: '#d9c99c', roughness: 0.42, metalness: 0 });
  const add = (bone, mesh) => { bone.updateMatrixWorld(true); bone.add(mesh); mesh.applyMatrix4(bone.matrixWorld.clone().invert()); };
  // arched sheet following the lip seam (dy: offset from the seam, arch: centre lift)
  const sheet = (dy, arch, inset, mat) => {
    const zs = [], N = 14;
    for (let i = 0; i <= N; i++) zs.push(3.42 + (5.85 - 3.42) * (i / N));
    const p = [], ix = [];
    zs.forEach((z) => { const w = rexHalfW(z) * inset, y = rexLip(z) + dy; for (let j = 0; j <= 6; j++) { const u = j / 6 * 2 - 1; p.push(u * w, y + arch * (1 - u * u), z); } });
    for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) { const a = i * 7 + j, b = a + 7; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  };
  add(bones.face, sheet(0.05, 0.12, 0.86, flesh));
  add(bones.spine004, sheet(-0.07, -0.06, 0.8, tongue));
  // throat wall at the back of the mouth
  const tw = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.7), flesh);
  tw.position.set(0, rexLip(3.45) - 0.1, 3.45);
  add(bones.face, tw);
  // teeth: big curved cones along both jaws, largest mid-jaw
  const cone = new THREE.ConeGeometry(1, 1, 7);
  const row = (bone, up) => {
    let seed = up ? 7 : 3;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let z = 3.8; z < 5.8; z += 0.21) {
      const big = 1 - Math.abs(z - 4.6) / 1.6, w = rexHalfW(z) * 0.84;
      for (const s of [1, -1]) {
        const len = ((up ? 0.1 : 0.16) + 0.08 * big) * (0.75 + rnd() * 0.45);
        const t = new THREE.Mesh(cone, tooth);
        t.scale.set(len * 0.24, len, len * 0.24);
        t.rotation.z = (rnd() - 0.5) * 0.25;
        t.position.set(s * w, rexLip(z) + (up ? -0.06 + len * 0.5 : 0.04 - len * 0.5), z);
        t.rotation.x = (up ? 0 : Math.PI) + (up ? 0.12 : -0.12);   // slight backward rake
        add(bone, t);
      }
    }
  };
  row(bones.face, false);
  row(bones.spine004, true);
}

const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Procedural skeletal animation for rigs shipped without clips (T-rex): walk cycle, tail sway,
// breathing and periodic roars, layered on the rest pose.
function makeProcRig(model, kind) {
  const bones = {};
  model.traverse((o) => { if (o.isBone) bones[o.name.replace(/[^A-Za-z0-9]/g, '')] = o; });
  const pick = (re) => Object.keys(bones).filter((k) => re.test(k)).sort().map((k) => bones[k]);
  const rig = {
    kind,
    tail: pick(/^tail\d+$/),
    // spine.004 -> .006 is the T-rex's lower jaw (sculpted wide open); posed separately, kept shut
    spine: pick(/^spine\d+$/).filter((b) => !((kind === 'trex' || kind === 'rexscan') && /^spine00[46]$/.test(b.name.replace(/[^A-Za-z0-9]/g, '')))),
    jaw: kind === 'trex' || kind === 'rexscan' ? bones.spine004 : null,
    jawTip: kind === 'trex' || kind === 'rexscan' ? bones.spine006 : null,
    thighL: bones.thighL, thighR: bones.thighR, shinL: bones.shinL, shinR: bones.shinR,
    footL: bones.footL, footR: bones.footR,
    face: bones.face,
    phase: Math.random() * 10,
    roar: 0, nextRoar: 5 + Math.random() * 6
  };
  const all = [...rig.tail, ...rig.spine, rig.thighL, rig.thighR, rig.shinL, rig.shinR, rig.footL, rig.footR, rig.face, rig.jaw, rig.jawTip].filter(Boolean);
  // drool strands / spit bubble hang off the open jaws: hidden with the mouth shut
  if (rig.jaw) model.traverse((o) => { if (o.isMesh && /^(Cube|SpitBubble)/.test(o.name)) o.visible = false; });
  all.forEach((b) => { b.userData.rest = b.quaternion.clone(); });
  rig.all = all;
  return all.length ? rig : null;
}
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
function poseBone(b, x, y, z) {
  if (!b) return;
  _e.set(x, y, z);
  b.quaternion.copy(b.userData.rest).multiply(_q.setFromEuler(_e));
}
// High-detail T-rex scan: stance-correcting walk, neck/head tracking the fighters, and a staged roar
// (inhale -> head thrown up, jaw wide, trembling -> close). Roars are started by updateRoam when it
// has turned to face the players (rig.roar = REX_ROAR).
const REX_ROAR = 3.2;
function updateRexScan(n, dt, w) {
  const r = n.rig, o = n.obj;
  r.phase += dt * (0.55 + 1.45 * w);
  const t = r.phase;
  if (r.roar > 0) r.roar -= dt;
  const u = r.roar > 0 ? 1 - r.roar / REX_ROAR : 1;
  const inhale = r.roar > 0 ? smooth(0, 0.18, u) * (1 - smooth(0.18, 0.3, u)) : 0;
  const open = r.roar > 0 ? smooth(0.16, 0.32, u) * (1 - smooth(0.82, 0.98, u)) : 0;
  n.roaring = r.roar > 0;
  // gait: both legs swing about a neutral stance while walking (the scan stands mid-stride)
  const sL = Math.sin(t), cL = Math.cos(t);
  const stride = 0.4 * w * (1 - open);
  const liftL = Math.max(0, cL) * w, liftR = Math.max(0, -cL) * w;
  poseBone(r.thighL, -0.26 * w - sL * stride - liftL * 0.12, 0, 0);
  poseBone(r.thighR, 0.42 * w + sL * stride - liftR * 0.12, 0, 0);
  poseBone(r.shinL, liftL * 0.5, 0, 0);
  poseBone(r.shinR, liftR * 0.5, 0, 0);
  poseBone(r.footL, 0.26 * w - liftL * 0.35, 0, 0);
  poseBone(r.footR, -0.42 * w - liftR * 0.35, 0, 0);
  const foot = Math.sign(sL);
  if (w > 0.4 && r.lastFoot !== undefined && foot !== r.lastFoot) shakeAmt = Math.max(shakeAmt, 0.012);
  r.lastFoot = foot;
  // where are the fighters (arena centre) relative to the body
  let yaw = Math.atan2(-o.position.x, -o.position.z) - o.rotation.y;
  yaw = Math.max(-1.0, Math.min(1.0, Math.atan2(Math.sin(yaw), Math.cos(yaw))));
  const lookW = n.roam && n.roam.state === 'go' ? 0.35 : 1;
  r.lookYaw = (r.lookYaw || 0) + (yaw * lookW - (r.lookYaw || 0)) * Math.min(1, dt * 2.2);
  const ly = r.lookYaw;
  const breath = Math.sin(elapsed * 1.4 + r.phase * 0.1) * 0.018;
  const roll = Math.sin(t) * 0.035 * w;
  const [sp1, sp2, sp3, sp5] = r.spine;
  poseBone(sp1, breath * 0.5 + 0.03 * w, 0, roll);
  poseBone(sp2, breath - open * 0.07 + inhale * 0.05, ly * 0.1, -roll * 0.5);
  poseBone(sp3, breath - open * 0.14 + inhale * 0.1, ly * 0.25, 0);
  poseBone(sp5, -open * 0.2 + inhale * 0.12, ly * 0.3, 0);
  const tremble = Math.sin(elapsed * 41) * 0.014 * open;
  poseBone(r.face, -open * 0.16 + inhale * 0.06 + tremble + breath * 0.5, ly * 0.35 + Math.sin(elapsed * 0.6) * 0.05 * (1 - open), tremble * 0.6);
  poseBone(r.jaw, open * 0.7 + inhale * 0.08 + Math.max(0, breath) * 0.4 + tremble, 0, 0);
  poseBone(r.jawTip, open * 0.06, 0, 0);
  r.tail.forEach((b, i) => poseBone(b, Math.sin(t * 0.5 + i * 0.35) * 0.02 + open * 0.035, Math.sin(t * 0.5 - i * 0.45) * (0.05 + 0.04 * w) - ly * 0.04, 0));
}
function updateProcRig(n, dt, moving) {
  const r = n.rig;
  if (r.kind === 'rexscan') { updateRexScan(n, dt, typeof moving === 'number' ? Math.max(0, Math.min(1, moving)) : moving ? 1 : 0); return; }
  const w = typeof moving === 'number' ? Math.max(0, Math.min(1, moving)) : moving ? 1 : 0;
  r.phase += dt * (0.8 + 1.8 * w);
  const t = r.phase;
  // Roar: stop, rear up, throw the head back
  r.nextRoar -= dt;
  if (n.cfg.roar && r.nextRoar <= 0 && r.roar <= 0) { r.roar = 2.6; r.nextRoar = 9 + Math.random() * 8; }
  if (r.roar > 0) r.roar -= dt;
  const roarK = r.roar > 0 ? Math.sin(Math.min(1, (2.6 - r.roar) / 2.6) * Math.PI) : 0;
  n.roaring = roarK > 0.05;
  const stride = Math.sin(t) * 0.5 * w * (1 - roarK);
  // Giant footfalls rumble the camera
  const foot = Math.sign(Math.sin(t));
  if (w > 0.4 && r.lastFoot !== undefined && foot !== r.lastFoot) shakeAmt = Math.max(shakeAmt, 0.012);
  r.lastFoot = foot;
  poseBone(r.thighL, stride, 0, 0);
  poseBone(r.thighR, -stride, 0, 0);
  poseBone(r.shinL, Math.max(0, -Math.sin(t)) * 0.45 * w, 0, 0);
  poseBone(r.shinR, Math.max(0, Math.sin(t)) * 0.45 * w, 0, 0);
  poseBone(r.footL, -stride * 0.6, 0, 0);
  poseBone(r.footR, stride * 0.6, 0, 0);
  r.tail.forEach((b, i) => poseBone(b, Math.sin(t * 0.5 + i * 0.35) * 0.025, 0, Math.sin(t * 0.5 - i * 0.45) * (0.05 + 0.03 * w)));
  const breath = Math.sin(elapsed * 1.6 + r.phase * 0.1) * 0.02;
  r.spine.forEach((b, i) => poseBone(b, breath + (i > r.spine.length - 4 ? -roarK * 0.22 : 0), Math.sin(t * 0.5 + i * 0.3) * 0.02 * w, 0));
  poseBone(r.face, -roarK * 0.25 + breath, Math.sin(elapsed * 0.7) * 0.08 * (1 - roarK), 0);
  if (r.jaw) {
    // static closed/barely-parted jaw matching reference: smooth heavy jawline with upper teeth peeking out
    poseBone(r.jaw, -0.44, 0, 0);
    poseBone(r.jawTip, 0.05, 0, 0);
  }
}

function playAnim(inst, name) {
  const keys = Object.keys(inst.actions);
  if (!keys.length) return;
  if (name === 'all') { keys.forEach((k) => inst.actions[k].play()); return; }
  const pick = inst.actions[name] || inst.actions[keys[0]];
  if (inst.current === pick) return;
  if (inst.current) inst.current.fadeOut(0.25);
  pick.reset().fadeIn(0.25).play();
  inst.current = pick;
}

// Road roller: its named parts get pivots at their true centres so the drums roll about their
// axles (at the real ground speed) and the front drum frame steers into turns.
function rigRoller(inst, model) {
  const byName = {};
  model.traverse((o) => { if (o.name) byName[o.name] = o; });
  model.updateMatrixWorld(true);
  const lateral = new THREE.Vector3(1, 0, 0);
  const pivotOf = (node) => {
    const b = new THREE.Box3().setFromObject(node);
    const c = b.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group();
    node.parent.add(pivot);
    pivot.position.copy(node.parent.worldToLocal(c.clone()));
    pivot.updateMatrixWorld(true);
    pivot.attach(node);
    const q = pivot.getWorldQuaternion(new THREE.Quaternion()).invert();
    return { pivot, r: (b.max.y - b.min.y) / 2, axis: lateral.clone().applyQuaternion(q).normalize(), up: new THREE.Vector3(0, 1, 0).applyQuaternion(q).normalize() };
  };
  ['Wheel_F', 'Wheel_B'].forEach((n) => {
    if (!byName[n]) return;
    const w = pivotOf(byName[n]);
    inst.wheels.push({ o: w.pivot, axis: w.axis, r: Math.max(0.05, w.r) });
  });
  if (byName.Body_2) {
    const f = pivotOf(byName.Body_2);
    inst.steer = { o: f.pivot, up: f.up, q0: f.pivot.quaternion.clone(), a: 0 };
  }
  inst.vibrate = true;
}

// ---------------------------------------------------------------------------
// 2D onlookers in 3D: the game's original hand-drawn spectator / hoodie / dancer / worker sprites,
// each an upright card standing on the floor behind the fighters, turned to face the camera about
// its vertical axis only, with the same frame cycle, bounces and sways as the old 2D backdrops.
// ---------------------------------------------------------------------------
const SPR = new URL('./assets/sprites/', import.meta.url).href;
const sprTex = new Map();
function spriteTex(file) {
  if (!sprTex.has(file)) {
    // web: the sprite's bytes come out of its bundle (window.SpritePacks); native: the single file
    const t = new THREE.Texture();
    const SP = window.SpritePacks;
    (SP ? SP.url(file, SPR + file) : Promise.resolve(SPR + file)).then((u) => new THREE.ImageLoader().load(u, (im) => { t.image = im; t.needsUpdate = true; }));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.userData.shared = true;
    sprTex.set(file, t);
  }
  return sprTex.get(file);
}
function buildSprites2D(ctx) {
  const g = new THREE.Group();
  g.userData.cat = 'sprites2d';
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = [];
  const workers = shuffle([1, 2, 3, 4]), dancers = shuffle([1, 2, 3, 4]), fans = shuffle([1, 2, 3, 4, 5, 'hoodie']);
  for (let i = 0; i < (Math.random() < 0.5 ? 2 : 1); i++) pick.push({ kind: 'worker', n: workers[i] });
  for (let i = 0; i < 3; i++) pick.push({ kind: 'dancer', n: dancers[i] });
  for (let i = 0; i < 4; i++) pick.push(fans[i] === 'hoodie' ? { kind: 'hoodie', n: 1 } : { kind: 'fan', n: fans[i] });
  shuffle(pick);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false });
  const shadowGeo = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2);
  const list = [];
  const span = 24, n = pick.length;
  pick.forEach((e, i) => {
    const file = e.kind === 'worker' ? `npc_worker_${e.n}.webp` : e.kind === 'dancer' ? `npc_dancer_${e.n}.webp` : e.kind === 'hoodie' ? 'npc_hoodie_1.webp' : `npc_${e.n}.webp`;
    const tex = spriteTex(file);
    const frames = e.kind === 'hoodie' ? [1, 2, 3].map((k) => spriteTex(`npc_hoodie_${k}.webp`)) : null;
    const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, color: new THREE.Color(0.86, 0.9, 0.88) });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), mat);
    const h = (e.kind === 'dancer' && e.n === 2 ? 1.88 : e.kind === 'fan' && e.n === 1 ? 1.84 : 1.74) + Math.random() * 0.1;
    const holder = new THREE.Group();
    const x = -span / 2 + (i + 0.5) * (span / n) + (Math.random() - 0.5) * 0.8;
    holder.position.set(x, 0, -8.6 - Math.random() * 2.2);
    const sh = new THREE.Mesh(shadowGeo, shadowMat);
    sh.position.y = 0.02;
    holder.add(sh, card);
    g.add(holder);
    list.push({ kind: e.kind, holder, card, sh, mat, frames, h, aspect: 0.5, facing: x < 0 ? 1 : -1, phase: Math.random() * 6.28,
      speed: e.kind === 'worker' ? 0.024 + Math.random() * 0.01 : e.kind === 'dancer' ? 0.042 + Math.random() * 0.014 : 0.032 + Math.random() * 0.015, n: e.n });
  });
  ctx.sprites = list;
  return g;
}
const _sprV = new THREE.Vector3();
function updateSprites2D() {
  if (!sprite2d.length) return;
  const excited = excitement > 0.7;
  const PX = 1.75 / 140;   // the old 2D backdrop's pixels -> metres
  const ticks = elapsed * 60;
  for (const s of sprite2d) {
    let shiftX = 0, bounce = 0, rot = 0, sx = 1, sy = 1;
    const t = ticks * s.speed * (excited ? 1.4 : 1) + s.phase;
    if (s.kind === 'dancer') {
      shiftX = Math.sin(t * 0.9) * 5; bounce = Math.abs(Math.sin(t * 1.8)) * (excited ? 6.5 : 4);
      sy = 1 + Math.sin(t * 1.8) * 0.026; sx = 1 - Math.sin(t * 1.8) * 0.018; rot = Math.sin(t * 0.9) * 0.045;
    } else if (s.kind === 'worker') {
      if (s.n <= 2) { shiftX = Math.sin(t * 0.85) * 6; sy = 1 + Math.sin(t * 1.7) * 0.015; sx = 1 - Math.sin(t * 1.7) * 0.012; }
      else { shiftX = Math.sin(t * 0.45) * 7; bounce = Math.abs(Math.sin(t * 0.9)) * 2.5; }
    } else if (s.kind === 'hoodie') {
      const cyc = [0, 0, 1, 2, 2, 1];
      const f = cyc[Math.floor((ticks * (excited ? 0.045 : 0.024) + s.phase) % cyc.length)];
      if (s.mat.map !== s.frames[f]) { s.mat.map = s.frames[f]; }
      bounce = f === 1 ? 6 : 0;
    } else {
      const active = s.n === 1 || s.n === 3;
      bounce = active ? Math.abs(Math.sin(t)) * (excited ? 7 : 3.5) : excited ? Math.abs(Math.sin(t)) * 3.5 : 0;
      sy = 1 + Math.sin(t * 1.3) * (active ? 0.028 : 0.016); sx = 1 - Math.sin(t * 1.3) * 0.01;
    }
    const img = s.mat.map && s.mat.map.image;
    if (img && img.width) s.aspect = img.width / img.height;
    s.card.scale.set(s.h * s.aspect * sx * s.facing, s.h * sy, 1);
    s.card.position.set(shiftX * PX, bounce * PX, 0);
    s.card.rotation.z = -rot * s.facing;
    const k = Math.max(0.75, 1 - bounce * 0.03);
    s.sh.scale.set(s.h * s.aspect * 0.72 * k, 1, 0.36 * k);
    // face the camera, turning about the vertical only (stays upright)
    s.holder.getWorldPosition(_sprV);
    const par = s.holder.parent;
    const yawW = Math.atan2(camera.position.x - _sprV.x, camera.position.z - _sprV.z);
    let parentYaw = 0;
    if (par) { par.getWorldQuaternion(_q); _e.setFromQuaternion(_q, 'YXZ'); parentYaw = _e.y; }
    s.holder.rotation.y = yawW - parentYaw;
  }
}

// ---- Grazing herd (Stonehaven alpacas) ---------------------------------------------------------
// Each animal wanders short legs inside the fence, stops to chew / look about, and never walks
// through another animal or the knight: it checks the way ahead, steps round or stops, and a hard
// body push backs that up. When the knight (any 'roam' walker with keepAway) comes within
// GRAZE_FLEE m it trots off a few metres. The fight floor and the camera side of it are kept clear:
// in the fight frame (which turns with sidesteps) they stay behind the fighters or out at the sides.
const GRAZE_BODY = 0.95;          // body radius (m)
const GRAZE_FLEE = 4.2;           // the knight this close: run
const GRAZE_FENCE = 12.2;         // stay this far inside the fence
function grazeLocal(x, z) {       // world -> fight frame
  const c = Math.cos(arenaYawShown), sn = Math.sin(arenaYawShown);
  return { x: x * c - z * sn, z: x * sn + z * c };
}
function grazeOK(lx, lz) {          // the pasture behind the fight, in view, inside the fence
  return Math.hypot(lx, lz) < GRAZE_FENCE && lz < -5.2 && Math.abs(lx) < 9.5;
}
function grazeOthers(n) {
  return npcs.filter((m) => m !== n && m.obj && (m.cfg.mode === 'graze' || m.cfg.mode === 'roam'));
}
function grazePick(n, R, fromX, fromZ, minD, maxD, awayX, awayZ) {
  // a reachable free spot: allowed, clear of the others (and their targets), away from the knight
  const others = grazeOthers(n);
  let best = null, bestS = -1e9;
  for (let i = 0; i < 28; i++) {
    let a = Math.random() * Math.PI * 2;
    if (awayX !== undefined) a = Math.atan2(awayX, awayZ) + (Math.random() * 2 - 1) * 1.1;
    const r = minD + Math.random() * (maxD - minD);
    const x = fromX + Math.sin(a) * r, z = fromZ + Math.cos(a) * r;
    const L = grazeLocal(x, z);
    if (!grazeOK(L.x, L.z)) continue;
    let s = 0;
    for (const m of others) {
      const dm = Math.hypot(x - m.obj.position.x, z - m.obj.position.z);
      const isK = m.cfg.mode === 'roam';
      s -= Math.max(0, (isK ? 7 : 3.6) - dm) * (isK ? 2 : 1.5);
      if (m.graze && m.graze.state === 'go') s -= Math.max(0, 3 - Math.hypot(x - m.graze.tx, z - m.graze.tz)) * 1.5;
    }
    s += Math.random() * 0.4;
    if (s > bestS) { bestS = s; best = { x, z }; }
  }
  if (!best) {   // nothing free around: head for the back pasture
    const c = Math.cos(arenaYawShown), sn = Math.sin(arenaYawShown);
    const lx = (Math.random() * 2 - 1) * 8, lz = -6.5 - Math.random() * 4;
    best = { x: lx * c + lz * sn, z: -lx * sn + lz * c };
  }
  R.tx = best.x; R.tz = best.z;
}
function updateGraze(n, dt) {
  const o = n.obj, d = n.def;
  const R = n.graze || (n.graze = { state: 'pause', t: 1 + Math.random() * 4, v: 0, tx: 0, tz: 0, run: false, anim: 'idle-chew', block: 0 });
  const p = o.position;
  const L = grazeLocal(p.x, p.z);
  // the knight (any roaming walker)
  let kx = 0, kz = 0, kd = 1e9;
  for (const m of npcs) {
    if (m.cfg.mode !== 'roam' || !m.obj) continue;
    const dd = Math.hypot(m.obj.position.x - p.x, m.obj.position.z - p.z);
    if (dd < kd) { kd = dd; kx = m.obj.position.x; kz = m.obj.position.z; }
  }
  if (kd < GRAZE_FLEE && !(R.state === 'go' && R.run)) {
    // startled: trot away from him
    grazePick(n, R, p.x, p.z, 3.5, 6, p.x - kx, p.z - kz);
    R.state = 'go'; R.run = true; R.timeout = 6; R.flee = true;
  } else if (!grazeOK(L.x, L.z) && (R.state !== 'go' || !grazeOK(grazeLocal(R.tx, R.tz).x, grazeLocal(R.tx, R.tz).z))) {
    // a sidestep swung the fight round: back into the pasture behind it
    const c = Math.cos(arenaYawShown), sn = Math.sin(arenaYawShown);
    let lx, lz;
    if (Math.abs(L.x) < 10.5 && L.z > -2.5) {
      // now on the fight floor / camera side: like the knight, it rejoins from the back pasture
      lx = Math.max(-8, Math.min(8, L.x)) * 0.9; lz = -7 - Math.random() * 3.5;
      for (let i = 0; i < 8; i++) {
        const wx = lx * c + lz * sn, wz = -lx * sn + lz * c;
        if (grazeOthers(n).every((m) => Math.hypot(wx - m.obj.position.x, wz - m.obj.position.z) > 3)) break;
        lx = (Math.random() * 2 - 1) * 8; lz = -6.5 - Math.random() * 4.5;
      }
      p.x = lx * c + lz * sn; p.z = -lx * sn + lz * c;
      o.rotation.y = Math.random() * Math.PI * 2;
      R.state = 'pause'; R.t = 1 + Math.random() * 2; R.v = 0; R.anim = 'idle-chew'; R.run = false; R.flee = false;
    } else {
      lx = Math.max(-9, Math.min(9, L.x)); lz = Math.min(-5.8, L.z);
      if (Math.hypot(lx, lz) > GRAZE_FENCE - 0.3) { const k = (GRAZE_FENCE - 0.5) / Math.hypot(lx, lz); lx *= k; lz *= k; }
      R.tx = lx * c + lz * sn; R.tz = -lx * sn + lz * c;
      R.state = 'go'; R.run = Math.hypot(R.tx - p.x, R.tz - p.z) > 3; R.timeout = 10; R.flee = false;
    }
  }
  let vGoal = 0;
  if (R.state === 'pause') {
    R.t -= dt;
    if (R.t <= 0) {
      grazePick(n, R, p.x, p.z, 2.2, 5.5);
      R.state = 'go'; R.run = false; R.timeout = 14; R.flee = false;
    }
  } else {
    const dx = R.tx - p.x, dz = R.tz - p.z, dist = Math.hypot(dx, dz);
    const top = R.run ? d.runV : d.walkV;
    let dr = Math.atan2(dx, dz) - o.rotation.y;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    const turn = R.run ? 3.2 : 1.5;
    o.rotation.y += Math.max(-turn * dt, Math.min(turn * dt, dr));
    vGoal = top * Math.max(0.15, Math.cos(dr)) * Math.min(1, dist / (R.run ? 2.2 : 1.2));
    // the way ahead: someone within a body or two in front -> step round, or stop and rethink
    const hx = Math.sin(o.rotation.y), hz = Math.cos(o.rotation.y);
    for (const m of grazeOthers(n)) {
      const ex = m.obj.position.x - p.x, ez = m.obj.position.z - p.z, de = Math.hypot(ex, ez);
      const reach = GRAZE_BODY * 2 + (m.cfg.mode === 'roam' ? 0.6 : 0.3) + R.v * 0.5;
      if (de > reach || de < 1e-3) continue;
      const ahead = (ex * hx + ez * hz) / de;
      if (ahead < 0.35) continue;
      const side = ex * hz - ez * hx;                    // >0: it's on our left -> veer right
      o.rotation.y += (side > 0 ? -1 : 1) * turn * 0.8 * dt;
      vGoal *= Math.max(0.1, (de - GRAZE_BODY * 2) / (reach - GRAZE_BODY * 2));
      if (de < GRAZE_BODY * 2 + 0.25) R.block += dt;
    }
    R.timeout -= dt;
    if (R.block > 0.8 && !R.flee) { R.block = 0; grazePick(n, R, p.x, p.z, 2, 4.5); }
    if (dist < (R.run ? 0.9 : 0.5) || R.timeout <= 0) {
      R.state = 'pause'; R.block = 0;
      // after a fright it stands alert a while, otherwise it grazes (chews) or idles
      const roll = Math.random();
      R.anim = R.flee ? 'alert' : roll < 0.62 ? 'idle-chew' : roll < 0.86 ? 'idle' : 'alert';
      R.t = R.anim === 'alert' ? 3.2 + Math.random() * 1.5 : 4 + Math.random() * 6;
      R.flee = false; R.run = false;
    }
  }
  const acc = R.run ? 6 : 1.6;
  R.v += Math.max(-acc * 1.5 * dt, Math.min(acc * dt, vGoal - R.v));
  if (R.v < 0) R.v = 0;
  p.x += Math.sin(o.rotation.y) * R.v * dt;
  p.z += Math.cos(o.rotation.y) * R.v * dt;
  // hard bodies: never overlap another animal or the knight
  for (const m of grazeOthers(n)) {
    const ex = p.x - m.obj.position.x, ez = p.z - m.obj.position.z, de = Math.hypot(ex, ez);
    const min = m.cfg.mode === 'graze' ? GRAZE_BODY * 2 : GRAZE_BODY + m.def.size * 0.3;
    if (de > 1e-3 && de < min) { const k = (min - de) / de * (m.cfg.mode === 'graze' ? 0.5 : 1); p.x += ex * k; p.z += ez * k; }
  }
  const rr = Math.hypot(p.x, p.z);
  if (rr > GRAZE_FENCE) { p.x *= GRAZE_FENCE / rr; p.z *= GRAZE_FENCE / rr; }
  if (n.mixer) {
    const want = R.v > 0.12 ? (R.v > (d.walkV + d.runV) * 0.5 ? d.runAnim : d.moveAnim) : R.state === 'pause' ? R.anim : d.anim;
    playAnim(n, want);
    if (n.current) n.current.timeScale = want === d.runAnim ? Math.max(0.6, Math.min(1.3, R.v / d.runV)) : want === d.moveAnim ? Math.max(0.5, Math.min(1.8, R.v / d.walkV)) : 1;
  }
}

// ---- Playmates (Raptor Ridge) --------------------------------------------------------------------
// Two dinosaurs (same cfg.play) playing tag on the valley floor beyond the fence. One runs, the other
// chases; a catch swaps the roles. Every so often they break off, pull up well apart, face the fight
// and roar / taunt / snap, then start again. They keep to a band beyond the fence that is always in
// view (it turns with the sidesteps and widens with the screen), run round the outside of the fence
// to get back into it, never overlap and never stand nose to nose.
const PLAY_NEAR = 18.5, PLAY_FAR = 31;     // band depth behind the fight line (fight frame, m)
const PLAY_RING = FENCE_R + 3.2;           // never closer to the arena centre than this
function playCam() { return grazeLocal(camera.position.x, camera.position.z); }
function playHalfW(cam, lz) {               // usable half width of the view at depth lz
  const hf = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
  return Math.max(3, Math.min(22, Math.tan(hf) * (cam.z - lz) * 0.8 - 2.2));
}
function playIn(L, cam, m = 0) {
  return L.z <= -PLAY_NEAR + m && L.z >= -PLAY_FAR - m && Math.abs(L.x - cam.x) <= playHalfW(cam, L.z) + m;
}
function playDist(a, b) { return Math.hypot(a.obj.position.x - b.obj.position.x, a.obj.position.z - b.obj.position.z); }
function playGap(a, b) { return (a.def.size + b.def.size) * 0.34; }   // bodies never closer than this
// a spot in the band, a run away from p (and away from `from`, the chaser, when given)
function playPick(n, cam, from, minRun = 6) {
  const p = n.obj.position, c = Math.cos(arenaYawShown), s = Math.sin(arenaYawShown);
  let best = null, bestS = -1e9;
  for (let i = 0; i < 30; i++) {
    const lz = -PLAY_NEAR - 0.5 - Math.random() * (PLAY_FAR - PLAY_NEAR - 1);
    const hw = playHalfW(cam, lz);
    const lx = cam.x + (Math.random() * 2 - 1) * hw;
    const x = lx * c + lz * s, z = -lx * s + lz * c;
    const run = Math.hypot(x - p.x, z - p.z);
    let sc = -Math.abs(run - (minRun + 5)) * 0.3 + Math.random() * 1.5;
    if (run < minRun) sc -= 20;
    if (from) {
      const fx = from.obj.position.x, fz = from.obj.position.z;
      sc += Math.min(14, Math.hypot(x - fx, z - fz)) * 0.8;
      // don't run back past the chaser
      const ax = x - p.x, az = z - p.z, bx = fx - p.x, bz = fz - p.z;
      const t = Math.max(0, Math.min(1, (bx * ax + bz * az) / Math.max(1e-3, ax * ax + az * az)));
      if (Math.hypot(p.x + ax * t - fx, p.z + az * t - fz) < playGap(n, from) + 2) sc -= 12;
    }
    if (sc > bestS) { bestS = sc; best = { x, z }; }
  }
  n.play.tx = best.x; n.play.tz = best.z;
}
function playLoop(n, name) {
  const a = n.actions[name];
  if (!a) return;
  a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false;
  playAnim(n, name);
}
function playAct(n, name) {
  const a = n.actions[name];
  if (!a) return 0;
  if (name === n.def.anim || name === n.def.idleAlt) { playLoop(n, name); return name === n.def.anim ? 2.5 + Math.random() * 2 : a.getClip().duration; }
  a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = 1;
  if (n.current === a) { a.reset(); a.play(); } else playAnim(n, name);
  if (name === n.def.roarClip && typeof SoundFX !== 'undefined' && SoundFX.playDinoRoar) SoundFX.playDinoRoar(0.28);
  return a.getClip().duration;
}
function updatePlayPair(P, dt) {
  const cam = playCam();
  P.t -= dt; P.tagCd -= dt;
  const out = P.m.some((n) => !playIn(grazeLocal(n.obj.position.x, n.obj.position.z), cam, 3));
  if (P.phase !== 'chase' && out) { P.phase = 'chase'; P.t = 6 + Math.random() * 4; P.m.forEach((n) => { n.play.act = 0; }); }
  if (P.phase === 'chase') {
    const run = P.runner, ch = P.chaser, Rr = run.play, Rc = ch.play;
    const d = playDist(run, ch);
    const tl = grazeLocal(Rr.tx, Rr.tz);
    // the runner keeps going: a fresh spot when it gets there, when the view moved on, or when the
    // chaser is on its heels and the spot is the wrong way
    if (Rr.reached || !playIn(tl, cam) || (d < playGap(run, ch) + 3 && Math.hypot(Rr.tx - ch.obj.position.x, Rr.tz - ch.obj.position.z) < d)) { playPick(run, cam, ch); Rr.reached = false; }
    Rr.speed = run.def.playV; Rr.stop = false;
    // the chaser aims a little ahead of the runner; it never pushes into it
    const rv = run.play.v * 0.6;
    Rc.tx = run.obj.position.x + Math.sin(run.obj.rotation.y) * rv; Rc.tz = run.obj.position.z + Math.cos(run.obj.rotation.y) * rv;
    Rc.speed = d < playGap(run, ch) + 1.5 ? Math.min(ch.def.playV, Rr.v) : ch.def.playV; Rc.stop = false;
    // tag: caught -> roles swap, the new runner breaks away
    if (d < playGap(run, ch) + 1.2 && P.tagCd <= 0) { P.runner = ch; P.chaser = run; P.tagCd = 3; playPick(ch, cam, run, 7); }
    if (P.t <= 0) {
      // pull up apart: the runner stops at its spot, the chaser well short of it
      P.phase = 'settle'; P.t = 6;
      Rr.stop = true; Rc.stop = true; Rr.reached = false; Rc.reached = false;
      if (Math.hypot(Rr.tx - ch.obj.position.x, Rr.tz - ch.obj.position.z) > playGap(run, ch) + 5) { Rc.tx = ch.obj.position.x + Math.sin(ch.obj.rotation.y) * 2; Rc.tz = ch.obj.position.z + Math.cos(ch.obj.rotation.y) * 2; }
      else playPick(ch, cam, run, 4);
      Rr.speed = Math.min(5, run.def.walkV * 1.2); Rc.speed = Math.min(5, ch.def.walkV * 1.2);
    }
  } else if (P.phase === 'settle') {
    if (P.m.every((n) => n.play.reached) || P.t <= 0) {
      P.phase = 'act'; P.t = 0;
      for (const n of P.m) {
        // face the fight (each a little off to its own side), then play
        n.play.face = Math.atan2(-n.obj.position.x, -n.obj.position.z) + (Math.random() * 2 - 1) * 0.5;
        n.play.act = 0.7 + Math.random() * 0.8;   // turn first
        P.t = Math.max(P.t, n.play.act + 4);
      }
    }
  } else if (P.phase === 'act') {
    for (const n of P.m) {
      const R = n.play;
      if (R.act > 0) { R.act -= dt; if (R.act <= 0) { const acts = n.def.acts; const dur = playAct(n, acts[Math.floor(Math.random() * acts.length)]); R.actEnd = dur; P.t = Math.max(P.t, dur + 0.6); } }
      else if (R.actEnd !== undefined) { R.actEnd -= dt; if (R.actEnd <= 0) { R.actEnd = undefined; playLoop(n, n.def.anim); } }
    }
    if (P.t <= 0) {
      P.phase = 'chase'; P.t = 7 + Math.random() * 6; P.tagCd = 2;
      if (Math.random() < 0.55) { const r = P.runner; P.runner = P.chaser; P.chaser = r; }
      P.m.forEach((n) => { n.play.face = undefined; n.play.actEnd = undefined; n.play.reached = false; });
      playPick(P.runner, cam, P.chaser, 7);
    }
  }
}
function updatePlay(n, dt) {
  const o = n.obj, d = n.def, p = o.position;
  const R = n.play || (n.play = { tx: p.x, tz: p.z, v: 0, speed: 0, stop: false, reached: false });
  if (!n.pair) {
    const m = npcs.filter((q) => q.cfg.mode === 'play' && q.cfg.play === n.cfg.play && q.obj);
    if (m.length < 2) return;
    const P = { m: m.slice(0, 2), phase: 'chase', t: 8 + Math.random() * 4, tagCd: 2 };
    P.runner = P.m[0]; P.chaser = P.m[1];
    P.m.forEach((q) => { q.pair = P; q.play = q.play || { tx: q.obj.position.x, tz: q.obj.position.z, v: 0, speed: 0, stop: false, reached: true }; });
  }
  const P = n.pair;
  if (P.m[0] === n) updatePlayPair(P, dt);
  if (!P.m.includes(n)) return;
  const mate = P.m[0] === n ? P.m[1] : P.m[0];
  const acting = P.phase === 'act';
  let vGoal = 0;
  const turn = d.size > 5 ? 2.2 : 4.2;
  if (acting) {
    if (R.face !== undefined) {
      let dr = R.face - o.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      o.rotation.y += Math.max(-turn * 0.6 * dt, Math.min(turn * 0.6 * dt, dr));
    }
  } else {
    let dx = R.tx - p.x, dz = R.tz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < (R.stop ? 0.8 : 2.5)) R.reached = true;
    // round the outside of the fence: never cut across the arena
    const rr = Math.hypot(p.x, p.z);
    if (rr < PLAY_RING + 5) {
      const ux = p.x / rr, uz = p.z / rr;
      const t = Math.max(0, Math.min(1, -(p.x * dx + p.z * dz) / Math.max(1e-3, dist * dist)));
      if (Math.hypot(p.x + dx * t, p.z + dz * t) < PLAY_RING) {
        const side = Math.sign(ux * dz - uz * dx) || 1;        // tangent toward the target's side
        dx = -uz * side * 10 + ux * 2; dz = ux * side * 10 + uz * 2;
      }
    }
    if (!(R.reached && R.stop)) {
      let dr = Math.atan2(dx, dz) - o.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      o.rotation.y += Math.max(-turn * dt, Math.min(turn * dt, dr));
      vGoal = R.speed * Math.max(0.2, Math.cos(dr)) * (R.stop ? Math.min(1, dist / 3) : 1);
    }
  }
  const acc = d.size > 5 ? 4.5 : 9;
  R.v += Math.max(-acc * 1.4 * dt, Math.min(acc * dt, vGoal - R.v));
  if (R.v < 0) R.v = 0;
  p.x += Math.sin(o.rotation.y) * R.v * dt;
  p.z += Math.cos(o.rotation.y) * R.v * dt;
  // hard bodies, and outside the fence
  const ex = p.x - mate.obj.position.x, ez = p.z - mate.obj.position.z, de = Math.hypot(ex, ez), gap = playGap(n, mate);
  if (de > 1e-3 && de < gap) { const k = (gap - de) / de * 0.5; p.x += ex * k; p.z += ez * k; }
  const r2 = Math.hypot(p.x, p.z);
  if (r2 < PLAY_RING) { p.x *= PLAY_RING / r2; p.z *= PLAY_RING / r2; }
  if (n.mixer && !(acting && (R.act <= 0 || R.actEnd !== undefined))) {
    const moving = R.v > 0.25;
    const run = moving && R.v > (d.walkV + d.runV) * 0.5;
    const want = moving ? (run ? d.runAnim : d.moveAnim) : d.anim;
    playLoop(n, want);
    if (n.current) n.current.timeScale = moving ? Math.max(0.55, Math.min(2.3, R.v / (run && d.runAnim !== d.moveAnim ? d.runV : d.walkV))) : 1;
  }
}

// ---- Grizzly (Raptor Ridge) ----------------------------------------------------------------------
// The roam walker moves it; this picks its clips. Stopped a while, it may lie down (clip once, held
// on its last frame) and later get up (the same clip backwards), or roar. While lying / rising /
// roaring it is held in place (bearHold). The match-ending K.O. (Stage3D.react('matchKO')) makes it
// stop and roar - getting up first, quickly, if it was lying.
function bearAct(n, name, speed) {
  const a = n.actions[name];
  if (!a) return 0;
  a.setLoop(THREE.LoopOnce, 1);
  a.clampWhenFinished = true;
  a.timeScale = speed || 1;
  if (n.current === a) { a.reset(); a.timeScale = speed || 1; a.play(); }
  else playAnim(n, name);
  return a.getClip().duration / Math.abs(speed || 1);
}
function bearRoar(n) {
  const B = n.bear;
  B.mode = 'roar'; B.t = bearAct(n, 'roar', 0.9) + 0.25;
  if (typeof SoundFX !== 'undefined' && SoundFX.playBearRoar) SoundFX.playBearRoar();
}
function bearHold(n, dt) {
  const R = n.roam, B = n.bear || (n.bear = { mode: 'free', t: 0, stopId: -1 });
  if (!R) return;
  if (B.mode !== 'free') {
    R.state = 'pause'; R.v = 0; R.t = Math.max(R.t, 0.4);
    R.face = false;
  }
  if (B.pendingRoar && B.mode === 'free') { B.pendingRoar = false; R.state = 'pause'; R.v = 0; R.t = Math.max(R.t, 3); bearRoar(n); }
  else if (B.pendingRoar && B.mode === 'lying') { B.mode = 'rise'; B.t = bearRise(n, 2.4); }
}
function bearRise(n, speed) {
  const a = n.actions['lie-down'];
  if (!a) return 0;
  a.paused = false; a.enabled = true;
  a.timeScale = -speed;
  if (a.time <= 0.01) a.time = a.getClip().duration - 0.01;
  return a.getClip().duration / speed;
}
function updateBear(n, R) {
  const d = n.def, B = n.bear || (n.bear = { mode: 'free', t: 0, stopId: -1 });
  const dt = n._dt || 1 / 60;
  if (!n.mixer) return;
  if (B.mode !== 'free') {
    B.t -= dt;
    if (B.mode === 'lie' && B.t <= 0) { B.mode = 'lying'; B.until = n.t + 4 + Math.random() * 6; }
    else if (B.mode === 'lying') {
      // get up when the rest is over or the view has swung off (it must follow)
      if (n.t >= B.until || R.follow) { B.mode = 'rise'; B.t = bearRise(n, 1.3); }
    } else if ((B.mode === 'rise' || B.mode === 'roar') && B.t <= 0) {
      B.mode = 'free';
      const a = n.actions['lie-down']; if (a) a.timeScale = 1;
      playAnim(n, d.anim);
      if (B.pendingRoar) { B.pendingRoar = false; bearRoar(n); }
      else if (R.state === 'pause') R.t = Math.min(R.t, 1.5 + Math.random() * 2);   // stood back up: wander on soon
    }
    return;
  }
  // free: clips by speed; a fresh stop may turn into a lie-down or a roar
  if (R.state === 'pause' && R.v < 0.1) {
    if (B.stopId !== R.stops) {
      B.stopId = R.stops;
      B.choice = R.follow ? 'idle' : (Math.random() < 0.38 ? 'lie' : Math.random() < 0.45 ? 'roar' : 'idle');
      B.at = n.t + 0.8 + Math.random() * 1.2;
    }
    if (B.choice !== 'idle' && n.t >= B.at && !R.follow) {
      const c = B.choice; B.choice = 'idle';
      if (c === 'lie') { B.mode = 'lie'; B.t = bearAct(n, 'lie-down', 1); R.t = Math.max(R.t, 9); return; }
      bearRoar(n); return;
    }
    playAnim(n, d.anim);
    if (n.current) n.current.timeScale = 1;
    return;
  }
  const running = R.v > (d.walkV + d.runV) * 0.5;
  const want = R.v < 0.15 ? d.anim : running ? d.runAnim : d.moveAnim;
  playAnim(n, want);
  if (n.current) n.current.timeScale = want === d.runAnim ? Math.max(0.6, Math.min(1.4, R.v / d.runV)) : want === d.moveAnim ? Math.max(0.5, Math.min(1.6, R.v / d.walkV)) : 1;
}

// Free-roaming animal: walks curved paths to random spots in its pasture, eases in and out of
// its stride, then stops to look around. Legs (gait clock / rig) follow its real speed.
function updateRoam(n, dt) {
  const c = n.cfg, o = n.obj;
  const R = n.roam || (n.roam = { state: 'pause', t: 0.5 + Math.random() * 2.5, v: 0, tx: 0, tz: 0, burst: 1, timeout: 0, seed: Math.random() * 6, face: !!c.roarAtPlayers });
  const walk = c.speed;
  let vGoal = 0;
  // followView: the backdrop sector the camera faces (camera sits at arena yaw, looking through the origin)
  let fvDiff = 0, fvAim = 0;
  const fv = c.followView;
  if (fv) {
    fvAim = arenaYawShown + Math.PI + fv.off;
    fvDiff = wrapA(fvAim - Math.atan2(o.position.x, o.position.z));
    // walkers close to the arena (fv.rejoin): a big swing would march them past the camera, so once
    // they are out beside / behind it they step back in from the side of the new view and walk in
    if (fv.rejoin && Math.abs(fvDiff) > 1.5) {
      const a = fvAim - Math.sign(fvDiff) * fv.rejoin, rr = (fv.r[0] + fv.r[1]) / 2;
      o.position.x = Math.sin(a) * rr; o.position.z = Math.cos(a) * rr;
      o.rotation.y = a + Math.PI + Math.sign(fvDiff) * 1.2;   // already heading round toward the centre
      fvDiff = wrapA(fvAim - a);
      R.state = 'pause'; R.t = 0; R.v = 0; R.follow = true;
    }
    // the view has swung away: break off whatever it was doing (except a roar) and head round
    if (!n.roaring && Math.abs(fvDiff) > 0.4 && (R.state === 'pause' || !R.follow)) {
      R.state = 'pause'; R.t = 0; R.face = false; R.follow = true;
    }
  }
  if (n.roaring) {
    shakeAmt = Math.max(shakeAmt, 0.015);
  } else if (R.state === 'pause' && R.face) {
    // turn the whole body toward the fighters, then roar at them
    let dr = Math.atan2(-o.position.x, -o.position.z) - o.rotation.y;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    o.rotation.y += Math.max(-0.7 * dt, Math.min(0.7 * dt, dr));
    R.faceT = (R.faceT || 0) + dt;
    if (Math.abs(dr) < 0.18 || R.faceT > 4) {
      R.face = false; R.faceT = 0;
      n.rig.roar = REX_ROAR; n.roaring = true;
      R.t = Math.max(R.t, REX_ROAR + 0.6 + Math.random() * 1.5);
      R.lastRoar = n.t;
      if (typeof SoundFX !== 'undefined' && SoundFX.playDinoRoar) SoundFX.playDinoRoar();
    }
  } else if (R.state === 'pause') {
    R.t -= dt;
    // idle life: unhurried look-around turns (twitchy for raptors)
    const look = c.look ?? 0.2;
    if (c.faceArena) {
      // stand facing the fight (small glances aside)
      let fx = 0, fz = 0;
      if (c.stalk) {   // face the nearer fighter (his prey) instead of the arena centre
        let best = 1e9;
        for (const f of fighterState) { if (!f.on) continue; const w = arenaToWorld(f.x, 0); const d = Math.hypot(w.x - o.position.x, w.z - o.position.z); if (d < best) { best = d; fx = w.x; fz = w.z; } }
      }
      let dr = Math.atan2(fx - o.position.x, fz - o.position.z) + Math.sin(n.t * 0.4 + R.seed) * look - o.rotation.y;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      o.rotation.y += Math.max(-1.2 * dt, Math.min(1.2 * dt, dr));
    } else o.rotation.y += Math.sin(n.t * (0.5 + look * 1.5) + R.seed) * dt * look;
    if (R.t <= 0) {
      if (fv) {
        // next stop on the arc toward the view sector (at most ~0.45 rad per leg, so it walks round
        // the arena instead of through it); once there, short wanders inside the sector
        const aNow = Math.atan2(o.position.x, o.position.z);
        const far = Math.abs(fvDiff) > 0.4;
        const a = far ? aNow + Math.max(-0.45, Math.min(0.45, fvDiff)) : fvAim + (Math.random() * 2 - 1) * fv.spread;
        const rr = fv.r[0] + Math.random() * (fv.r[1] - fv.r[0]);
        R.tx = Math.sin(a) * rr; R.tz = Math.cos(a) * rr;
        R.follow = far;
      } else for (let i = 0; i < 6; i++) {
        R.tx = c.x[0] + Math.random() * (c.x[1] - c.x[0]);
        R.tz = c.z[0] + Math.random() * (c.z[1] - c.z[0]);
        if (Math.hypot(R.tx - o.position.x, R.tz - o.position.z) > (c.x[1] - c.x[0]) * 0.3) break;
      }
      R.state = 'go';
      R.burst = c.burst ? 0.75 + Math.random() * c.burst : 0.85 + Math.random() * 0.3;
      if (fv && fv.runFar && R.follow) R.burst = fv.runFar;   // far from the view centre: run to catch up
      R.timeout = 30;
    }
  } else {
    const dx = R.tx - o.position.x, dz = R.tz - o.position.z;
    const dist = Math.hypot(dx, dz);
    let dr = Math.atan2(dx, dz) - o.rotation.y;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    const turn = (c.turn || 0.8) * (0.4 + 0.6 * Math.min(1, R.v / walk + 0.3));
    o.rotation.y += Math.max(-turn * dt, Math.min(turn * dt, dr));
    R.steerGoal = Math.max(-0.4, Math.min(0.4, dr * 0.9));
    vGoal = walk * R.burst * Math.max(0.2, Math.cos(dr)) * Math.min(1, dist / (walk * 1.5));
    R.timeout -= dt;
    if (dist < Math.max(0.8, walk * 0.35) || R.timeout <= 0) {
      R.state = 'pause'; R.stops = (R.stops || 0) + 1;
      if (fv && Math.abs(fvDiff) > 0.4) { R.t = 0; R.follow = true; }
      else {
      const arrived = fv && R.follow;   // just walked into view: turn to the fighters and roar
      if (arrived) R.follow = false;
      R.t = c.pause[0] + Math.random() * (c.pause[1] - c.pause[0]);
      if (c.roarAtPlayers && n.rig) { if (arrived || (n.t - (R.lastRoar ?? -99) > 7 && Math.random() < 0.7)) { R.face = true; R.faceT = 0; } }
      else if (c.roar && n.rig && Math.random() < 0.45) n.rig.nextRoar = Math.min(n.rig.nextRoar, 0.8);
      }
    }
  }
  const acc = walk * 0.9;
  R.v += Math.max(-acc * 1.6 * dt, Math.min(acc * dt, vGoal - R.v));
  if (R.v < 0) R.v = 0;
  o.position.x += Math.sin(o.rotation.y) * R.v * dt;
  o.position.z += Math.cos(o.rotation.y) * R.v * dt;
  // keep a polite distance from the other animals
  for (const m of npcs) {
    if (m === n || !(m.cfg.mode === 'roam' || m.cfg.mode === 'cheer' || m.cfg.mode === 'idle' || m.cfg.mode === 'graze')) continue;   // walkers step round standing figures too
    const ex = o.position.x - m.obj.position.x, ez = o.position.z - m.obj.position.z;
    const d = Math.hypot(ex, ez);
    // grazing animals: bodies only (they get out of the way themselves)
    const min = m.cfg.mode === 'graze' ? GRAZE_BODY + n.def.size * 0.3 : Math.max((n.def.size + m.def.size) * 0.32, c.keepAway || 0, m.cfg.keepAway || 0);
    if (d > 1e-3 && d < min) { const k = ((min - d) / d) * Math.min(1, dt * 3); o.position.x += ex * k; o.position.z += ez * k; }
  }
  if (fv) {   // stays in the ring of valley floor round the arena
    const m2 = fv.tight ? 0.3 : 2;   // tight: a narrow lane (e.g. between the fence and the crowd)
    const rr = Math.hypot(o.position.x, o.position.z), cl = Math.max(fv.r[0] - m2, Math.min(fv.r[1] + m2, rr));
    if (rr > 1e-3 && cl !== rr) { o.position.x *= cl / rr; o.position.z *= cl / rr; }
  } else {
    o.position.x = Math.max(c.x[0] - 2, Math.min(c.x[1] + 2, o.position.x));
    o.position.z = Math.max(c.z[0] - 1, Math.min(c.z[1] + 1, o.position.z));
  }
  n.moveK = R.v / walk;
  if (n.def.bear) updateBear(n, R);
  else if (n.mixer && n.def.moveAnim) {
    const d = n.def;
    if (R.state === 'pause' && R.altFor === undefined) R.altFor = Math.random() < 0.45;
    if (R.state !== 'pause') R.altFor = undefined;
    const running = d.runAnim && R.v > (d.walkV + d.runV) * 0.5;
    let want = R.v < 0.15 ? (R.altFor && d.idleAlt ? d.idleAlt : d.anim) : running ? d.runAnim : d.moveAnim;
    // stopped: one show move (played once, timed to its clip) after a short settle, then idle
    if (d.acts) {
      if (R.v >= 0.15 || R.state !== 'pause') R.actFor = undefined;
      else {
        // actsLoop: one move straight after another for as long as she stands there
        if (d.actsLoop && R.actFor !== undefined && n.t >= R.actUntil) R.actFor = undefined;
        if (R.actFor === undefined) {
          let next = d.acts[Math.floor(Math.random() * d.acts.length)];
          if (next === R.lastAct) next = d.acts[(d.acts.indexOf(next) + 1) % d.acts.length];
          R.actFor = R.lastAct = next;
          const a = n.actions[R.actFor];
          R.actAt = n.t + (d.actsLoop ? 0.25 : 0.8); R.actUntil = R.actAt + (a ? a.getClip().duration - 0.2 : 0);
        }
        if (n.t >= R.actAt && n.t < R.actUntil) want = R.actFor;
      }
    }
    if (d.fan) updateFanFace(n, R, dt);
    if (n.glow && d.flash) {   // camera flash: quick double blink while she holds the photo pose
      const ph = R.actFor === 'photo' && n.t >= R.actAt && n.t < R.actUntil ? (n.t - R.actAt) % 1.4 : 9;
      n.glow.intensity = ph > 0.9 && ph < 0.96 ? 6 : ph > 1.02 && ph < 1.06 ? 4 : 0;
    } else if (n.glow) {
      const casting = R.actFor !== undefined && n.t >= R.actAt && n.t < R.actUntil && !/cackle|crow_call/.test(R.actFor);
      const goal = casting ? 0.9 + Math.sin(n.t * 9) * 0.3 + Math.sin(n.t * 23) * 0.12 : 0;
      n.glow.intensity += (goal - n.glow.intensity) * Math.min(1, dt * 4);
    }
    playAnim(n, want);
    if (n.current) n.current.timeScale = want === d.runAnim ? Math.max(0.6, Math.min(1.4, R.v / d.runV)) : want === d.moveAnim ? Math.max(0.5, Math.min(1.6, R.v / d.walkV)) : 1;
  }
  for (const w of n.wheels) w.o.rotateOnAxis(w.axis, (R.v * dt) / w.r);
  if (n.steer) {
    const goal = R.state === 'go' ? (R.steerGoal || 0) : n.steer.a * 0.98;
    n.steer.a += (goal - n.steer.a) * Math.min(1, dt * 2.5);
    n.steer.o.quaternion.copy(n.steer.q0).multiply(_q.setFromAxisAngle(n.steer.up, n.steer.a));
  }
  // diesel idle shudder, stronger while the vibrating drums are rolling
  if (n.vibrate) n.inner.position.y = Math.sin(n.t * 71) * (0.004 + 0.008 * Math.min(1, n.moveK));
  if (n.gaitU) {
    const g = n.def.gait;
    n.gaitU.value += dt * Math.min(1.6, n.moveK);
    // standing still: let the stride finish so the legs settle under the body
    if (n.moveK < 0.08) {
      const P = Math.PI / g.freq, ph = ((n.gaitU.value % P) + P) % P;
      if (ph > P * 0.04 && ph < P * 0.96) n.gaitU.value += dt * 0.5;
    }
    if (g.legs === 2 && !n.def.waddle && n.inner) {
      // walking biped: the body rises over each planted foot and rolls side to side with the stride
      const sw = Math.sin(n.gaitU.value * g.freq), k = Math.min(1, n.moveK);
      n.inner.position.y = Math.abs(sw) * n.def.size * 0.014 * k;
      n.inner.rotation.z = sw * 0.045 * k;
      n.inner.rotation.x = 0.05 * k;               // lean into the walk
    }
  }
}

function updateNPCs(dt) {
  for (const n of npcs) {
    const c = n.cfg;
    const o = n.obj;
    // the stalker vampire steps out of the scenery while Kedraj (the same vampire) is fighting
    if (c.type === 'vampire') o.visible = !window.BR_HIDE_STALKER;
    n.t += dt;
    n._dt = dt;
    if (n.rig) updateProcRig(n, dt, c.mode === 'roam' ? (n.moveK || 0) : c.mode === 'patrol' && !n.roaring);
    if (c.mode === 'roam') {
      if (n.def.bear) bearHold(n, dt);
      updateRoam(n, dt);
    } else if (c.mode === 'play') {
      updatePlay(n, dt);
    } else if (c.mode === 'graze') {
      updateGraze(n, dt);
    } else if (c.mode === 'patrol') {
      const [a, b] = c.x;
      if (n.roaring) { shakeAmt = Math.max(shakeAmt, 0.015); continue; }
      if (n.gaitU) n.gaitU.value += dt;
      o.position.x += n.dir * c.speed * dt;
      if (n.def.waddle) {
        // birds: side-to-side waddle, little hops and the odd peck
        const m = o.children[0] && o.children[0].children[0];
        if (m) { m.rotation.z = Math.sin(n.t * 11) * 0.12; m.rotation.x = Math.max(0, Math.sin(n.t * 0.9 + (n.seed || 0)) - 0.85) * 3.5; m.position.y = Math.abs(Math.sin(n.t * 11)) * 0.035; }
      }
      const zAmp = c.zAmp ?? (c.z < -8 ? Math.max(0.3, Math.min(n.def.size > 6 ? 2.5 : 1.2, -c.z - 18.2)) : 0.8);
      const zPrev = o.position.z;
      o.position.z = c.z + Math.sin(n.t * 0.35 + (n.seed || (n.seed = Math.random() * 6))) * zAmp;
      n.vz = (o.position.z - zPrev) / Math.max(dt, 1e-4);
      for (const w of n.wheels) w.o.rotateOnAxis(w.axis, (c.speed * dt) / Math.max(0.05, w.r));
      if (o.position.x > b) { o.position.x = b; n.dir = -1; }
      if (o.position.x < a) { o.position.x = a; n.dir = 1; }
      const target = Math.atan2(n.dir * c.speed, n.vz || 0);
      let dr = target - o.rotation.y;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      o.rotation.y += dr * Math.min(1, dt * 4);
      if (!n.mixer && !n.rig) o.position.y = Math.abs(Math.sin(n.t * c.speed * 1.6)) * 0.04;
    } else if (c.mode === 'cheer') {
      // stands behind the fence facing the fight: one cheer straight after another
      const R = n.roam || (n.roam = { v: 0, state: 'pause' });
      if (R.actFor === undefined || n.t >= R.actUntil) {
        const acts = n.def.acts;
        let next = acts[Math.floor(Math.random() * acts.length)];
        if (next === R.lastAct) next = acts[(acts.indexOf(next) + 1) % acts.length];
        const a = n.actions[next];
        R.actFor = R.lastAct = next; R.actAt = n.t; R.actUntil = n.t + (a ? Math.max(1, a.getClip().duration - 0.2) : 2);
      }
      playAnim(n, R.actFor);
    } else if (c.mode === 'lurk') {
      // Static creature scans brought to life: slow breathing, swaying weight shifts, a scanning
      // head turn toward the fight and (ghoul) sudden twitchy lunges
      const L = n.lurk || (n.lurk = { seed: Math.random() * 6, jerk: 0, next: 2 + Math.random() * 3 });
      o.rotation.y = (c.heading || 0) + Math.sin(n.t * 0.21 + L.seed) * (c.scan ?? 0.4);
      n.inner.scale.y = 1 + Math.sin(n.t * 1.6 + L.seed) * 0.014;
      n.inner.rotation.z = Math.sin(n.t * 0.55 + L.seed) * (c.sway ?? 0.035);
      L.next -= dt;
      if (c.lunge && L.next <= 0) { L.jerk = 1; L.next = 3.5 + Math.random() * 5; }
      L.jerk = Math.max(0, L.jerk - dt * 1.6);
      const lj = Math.sin(L.jerk * Math.PI);
      n.inner.rotation.x = lj * 0.2 * (c.lunge || 0) + Math.sin(n.t * 0.8 + L.seed) * 0.02;
      o.position.x = c.pos[0] + Math.sin(n.t * 0.13 + L.seed) * (c.wander || 0);
      o.position.z = c.pos[2] + lj * 0.5 * (c.lunge || 0);
    } else if (c.mode === 'orbit') {
      const w = c.speed;
      const ang = n.t * w;
      const [rx, rz] = c.radius;
      const [cx, cy, cz] = c.center;
      o.position.set(cx + Math.cos(ang) * rx, cy + Math.sin(n.t * 0.7) * 2.5, cz + Math.sin(ang) * rz);
      o.rotation.y = Math.atan2(-Math.sin(ang) * rx * w, Math.cos(ang) * rz * w);
      n.inner.rotation.z = -Math.sign(w) * 0.25;
    } else if (c.mode === 'hover') {
      o.position.y = c.pos[1] + Math.sin(n.t * 0.9) * 1.6;
      o.position.x = c.pos[0] + Math.sin(n.t * 0.23) * 6;
      n.inner.rotation.y += dt * 0.8;
    } else if (c.mode === 'flyby') {
      if (!o.visible) {
        n.wait -= dt;
        if (n.wait <= 0) {
          n.dir = Math.random() < 0.5 ? 1 : -1;
          o.position.set(-n.dir * 420, c.y + Math.random() * (c.spread ?? 15), c.z - Math.random() * 40);
          o.rotation.y = n.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
          o.visible = true;
        }
      } else {
        o.position.x += n.dir * c.speed * dt;
        n.inner.rotation.z = Math.sin(n.t * 1.5) * 0.15;
        if (Math.abs(o.position.x) > 440) {
          o.visible = false;
          const [lo, hi] = c.every;
          n.wait = lo + Math.random() * (hi - lo);
        }
      }
    }
  }
}

function clearStage() {
  clearFenceDebris();
  fence = null;
  npcs.length = 0;
  sprite2d.length = 0;
  mixers.length = 0;
  flickers.length = 0;
  animatedMats.length = 0;
  if (stageRoot) {
    scene.remove(stageRoot);
    disposeTree(stageRoot);
    stageRoot = null;
  }
}

// Night stages: spectators and show-off NPCs self-illuminate from their own textures, so they
// read clearly against dark backdrops (materials are shared templates: day stages restore them)
function applyNightGlow(group, st) {
  const k = st.night ? 0.55 : 0;
  group.traverse((o) => {
    const cat = o.userData.cat;
    if (!cat || !cat.startsWith('npc:')) return;
    o.traverse((q) => {
      if (!q.isMesh) return;
      [].concat(q.material).forEach((m) => {
        if (!m || !m.emissive) return;
        if (!m.userData.glowBase) m.userData.glowBase = { c: m.emissive.clone(), map: m.emissiveMap || null };
        const b = m.userData.glowBase;
        if (k > 0 && m.map) { m.emissive.setRGB(k, k, k); m.emissiveMap = m.map; }
        else if (k > 0) m.emissive.copy(m.color || b.c).multiplyScalar(k * 0.6);
        else { m.emissive.copy(b.c); m.emissiveMap = b.map; }
        m.needsUpdate = true;
      });
    });
  });
}

// Long jobs on the loading screen are cut into short slices, so its animation and the bar keep moving
let sliceT = 0;
async function breathe() {
  if (performance.now() - sliceT < 10) return;
  await new Promise((r) => setTimeout(r, 0));
  sliceT = performance.now();
}
const stageBusy = (idx, value) => emit('progress', { idx, value });

// Load (or switch to) a stage. Resolves true when visible.
function load(idx) {
  if (!ready && !init()) return Promise.resolve(false);
  idx = ((idx % STAGES.length) + STAGES.length) % STAGES.length;
  if (idx === currentIdx && stageRoot) return Promise.resolve(true);
  if (idx === loadingIdx && pendingLoad) return pendingLoad;
  const token = ++loadToken;
  loadingIdx = idx;
  // nobody sees the old arena (a full-screen page is up): free it first, phones never hold two at once
  if (paused && stageRoot) { clearStage(); currentIdx = -1; }
  pendingLoad = (async () => {
    try {
      let group = null;
      for (let tries = 0; ; tries++) {
        try { group = await buildStage(idx, token); break; } catch (e) {
          if (tries >= 3 || token !== loadToken) throw e;
          console.warn('[Stage3D] stage download failed, trying again', e);
          await new Promise((r) => setTimeout(r, 700 * (tries + 1)));
        }
      }
      if (!group || token !== loadToken) { if (group) disposeTree(group); return false; }
      // Upload every texture now, so nothing stalls the first time an NPC or prop scrolls into view mid-fight
      try {
        const texs = new Set();
        group.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach((m) => { if (m) for (const k in m) { const v = m[k]; if (v && v.isTexture) texs.add(v); } }); });
        let n = 0;
        for (const t of texs) { renderer.initTexture(t); stageBusy(idx, 0.8 + 0.08 * (++n / texs.size)); await breathe(); if (token !== loadToken) break; }
      } catch (e) { console.warn('[Stage3D] warm-up skipped', e); }
      if (token !== loadToken) { disposeTree(group); return false; }
      clearStage();
      const ctx = group.userData.ctx;
      npcs.push(...ctx.npcs);
      sprite2d.push(...(ctx.sprites || []));
      mixers.push(...ctx.mixers);
      flickers.push(...ctx.flicker);
      animatedMats.push(...ctx.animMats);
      floorMats.length = 0;
      stageEdges = ctx.edges || null;
      clearFenceDebris();
      fence = ctx.fence || null;
      floorMats.push(...ctx.floorMats);
      stageRoot = group;
      currentIdx = idx;
      scene.add(group);
      applyAtmosphere(STAGES[idx]);
      applyNightGlow(group, STAGES[idx]);
      silShadows.forEach((sh) => { sh.fresh = false; });
      StageBackdropManager.keepOnly(STAGES[idx]);
      // Shaders are compiled for the scene exactly as the fight draws it (its lights, fog, night glow and render target),
      // off the main thread where the browser can; then everything is drawn once, on screen or not. The view holds its
      // last picture meanwhile.
      warming++;
      try {
        stageBusy(idx, 0.9);
        if (renderer.compileAsync) {
          renderer.setRenderTarget(bloom && bloom.enabled ? bloom.sceneRT : null);
          const done = renderer.compileAsync(scene, camera);
          renderer.setRenderTarget(null);
          await done;
        }
        if (token !== loadToken) return false;
        await breathe();
        drawEverythingOnce();
      } catch (e) { console.warn('[Stage3D] warm-up skipped', e); } finally { warming--; }
      emit('progress', { idx, value: 1, done: true });
      return true;
    } catch (e) {
      console.error('[Stage3D] stage load failed', e);
      emit('progress', { idx, value: 1, done: true, error: true });
      return false;
    } finally {
      if (token === loadToken) { loadingIdx = -1; pendingLoad = null; }
    }
  })();
  return pendingLoad;
}
function drawEverythingOnce() {
  if (rectDirty || !rect) measure();
  if (!rect || rect.w < 2) return;
  const off = [];
  scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; off.push(o); } });
  try { step(0.016); gpuCost(1); } finally { off.forEach((o) => { o.frustumCulled = true; }); }
}

// Loading screen before a fight: the stage, then the picture quality this device can hold at 60 fps
async function prepare(idx) {
  const ok = await load(idx);
  if (ok && currentIdx === idx) { await breathe(); calibrate(); }
  return ok;
}

// Warm the HTTP cache for a stage without decoding it (cheap preload on mobile)
const warmed = new Set();
function preload(idx) {
  const st = STAGES[idx];
  if (!st) return;
  [st.floor.glb, ...st.props.map((p) => p.file)].filter(Boolean).forEach((f) => {
    if (warmed.has(f)) return;
    warmed.add(f);
    fetch(S + f).then((r) => r.arrayBuffer()).catch(() => warmed.delete(f));
  });
}

// ---------------------------------------------------------------------------
// Camera: off-centre projection so the 16:9 fight view lines up with the 2D canvas
// wherever CSS places it (letterboxed landscape, or portrait with sky above / floor below).
// ---------------------------------------------------------------------------
function measure() {
  // Reference = the 3D canvas itself (on portrait phones it stops above the touch-control deck)
  const fr = glCanvas.getBoundingClientRect();
  const cr = gameCanvasEl.getBoundingClientRect();
  const cs = getComputedStyle(gameCanvasEl);
  const scale = Math.min(cr.width / STAGE_W, cr.height / STAGE_H);
  const w = STAGE_W * scale;
  const h = STAGE_H * scale;
  const op = (cs.objectPosition || '50% 50%').split(' ');
  const pct = (v) => (v && v.endsWith('%') ? parseFloat(v) / 100 : 0.5);
  const x = cr.left - fr.left + (cr.width - w) * pct(op[0]);
  const y = cr.top - fr.top + (cr.height - h) * pct(op[1] || op[0]);
  rect = { x, y, w, h, fw: Math.max(1, fr.width), fh: Math.max(1, fr.height) };
  renderer.setSize(rect.fw, rect.fh, false);
  rectDirty = false;
}

const camTarget = new THREE.Vector3();
let camYaw = 0;
let camDist = CAM_DIST;
let camH = CAM_HEIGHT;
let pivotX = 0;
const sunDir = new THREE.Vector3(0, 1, 0);
let bloomStrength = 0.4;
let bloomThreshold = 0.8;
let debugCam = null; // [[pos],[target]] for local inspection only
let debugFollow = null; // NPC type the inspection camera follows from the side
function updateCamera(dt) {
  modeT += dt;
  let yawGoal;
  let distGoal;
  let hGoal;
  let pivotGoal = 0;
  let exact = false;
  if (mode === 'fight' || mode === 'ko') {
    // Mirror the engine's 2D camera exactly: dolly by 1/zoom, pan to its centre
    distGoal = CAM_DIST / viewZoom;
    hGoal = CAM_HEIGHT / viewZoom;
    pivotGoal = viewX;
    exact = true;
    yawGoal = mode === 'ko'
      ? 0.1 + Math.sin(elapsed * 0.3) * 0.03
      : Math.sin(elapsed * 0.22) * 0.035 + (focusX - viewX) * 0.01;
  } else if (mode === 'intro') {
    // VS-screen sweep that settles into the fight framing
    const k = Math.min(1, modeT / 2.6);
    const e = 1 - Math.pow(1 - k, 3);
    yawGoal = (1 - e) * 0.9;
    distGoal = CAM_DIST + (1 - e) * 9;
    hGoal = CAM_HEIGHT + (1 - e) * 5;
  } else {
    // Menu / stage-select showcase: a slow full 360° orbit around the arena
    yawGoal = camYaw + 0.18;   // eased at 0.9/s -> ~0.16 rad/s
    distGoal = CAM_DIST + 9 + Math.sin(elapsed * 0.09) * 3;
    hGoal = CAM_HEIGHT + 4.5;
  }
  const k = mode === 'intro' ? 1 : Math.min(1, dt * (mode === 'fight' ? 2.2 : 0.9));
  yawGoal += Math.round((camYaw - yawGoal) / (Math.PI * 2)) * Math.PI * 2;
  camYaw += (yawGoal - camYaw) * k;
  if (exact) { camDist = distGoal; camH = hGoal; pivotX = pivotGoal; }
  else { camDist += (distGoal - camDist) * k; camH += (hGoal - camH) * k; pivotX += (pivotGoal - pivotX) * k; }

  const fov = BASE_FOV * Math.PI / 180;
  // Pitch chosen so the pivot on the fight line projects onto the 2D ground line
  const g = (GROUND_Y_2D - STAGE_H / 2) / (STAGE_H / 2);
  const beta = Math.atan2(camH, camDist);
  const alpha = beta - Math.atan(g * Math.tan(fov / 2));
  camera.position.set(pivotX + Math.sin(camYaw) * camDist, camH, Math.cos(camYaw) * camDist);
  camTarget.set(pivotX, camH - camDist * Math.tan(alpha), 0);
  if (shakeAmt > 0.001) {
    camera.position.x += (Math.random() - 0.5) * shakeAmt;
    camera.position.y += (Math.random() - 0.5) * shakeAmt;
    shakeAmt *= Math.pow(0.02, dt);
  }
  // Ease the arena angle (sidesteps) and carry the fight-frame camera into the world
  arenaYawShown += (arenaYaw - arenaYawShown) * Math.min(1, dt * 4.5);
  if (Math.abs(arenaYawShown) > 1e-5) {
    const cp = arenaToWorld(camera.position.x, camera.position.z);
    camera.position.x = cp.x; camera.position.z = cp.z;
    const ct = arenaToWorld(camTarget.x, camTarget.z);
    camTarget.x = ct.x; camTarget.z = ct.z;
  }
  arenaFrame.rotation.y = arenaYawShown;
  updateFence(dt);
  if (stageEdges) stageEdges.rotation.y = arenaYawShown;
  if (debugFollow) {
    const n = npcs.find((q) => q.cfg.type === debugFollow);
    if (n) { const p = n.obj.position, sz = n.def.size; camera.position.set(p.x + sz * (window.__fox ?? 0.6), p.y + sz * 0.9, p.z + sz * 1.3 + 2.5); camTarget.set(p.x, p.y + sz * 0.3, p.z); }
  }
  if (debugCam) { camera.position.set(...debugCam[0]); camTarget.set(...debugCam[1]); }
  camera.lookAt(camTarget);

  // Off-centre frustum mapped onto the 2D canvas content rect
  const near = camera.near;
  const halfH = near * Math.tan(fov / 2);
  const sPx = halfH / (rect.h / 2);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  camera.projectionMatrix.makePerspective((0 - cx) * sPx, (rect.fw - cx) * sPx, cy * sPx, (cy - rect.fh) * sPx, near, camera.far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

// ---------------------------------------------------------------------------
// SilhouetteShadowSystem: GameCube / Xbox-era projected silhouette shadows, game-wide.
// The engine hands over each fighter's CURRENT 2D pose every frame (setFighterSilhouette). Instead of
// a soft shadow map or a round blob, every floor material projects that silhouette onto itself:
// for a floor point P (arena space) a ray toward the light meets the fighter's sprite plane (the fight
// line, z = 0); if it lands inside the sprite's opaque pixels, P is in shadow.
//  - works on any receiver shape (scanned rocky floors, slopes, decks) with no geometry of its own
//  - flat, unblurred: alpha is thresholded, the shade is one constant (#000 at SIL_OPACITY)
//  - grounded: the feet row maps exactly onto the contact point; an airborne fighter's shadow slides
//    away along the light by the jump height
//  - no double-darkening: both fighters' masks are combined with max() before shading (the job a
//    stencil buffer would do, for free and without a stencil attachment)
// The light is the stage's sun; its depth component is mirrored to the camera side when needed so the
// shadow always falls BEHIND the fighters onto visible floor (a backlit sunset would otherwise throw it
// straight at the camera, under the HUD).
// ---------------------------------------------------------------------------
const SIL_W = 288, SIL_H = 240;            // silhouette texture (matches the engine's capture)
const SIL_BOX = { left: -240, right: 240, top: 360, bottom: -40 }; // 2D px around the feet
const SIL_OPACITY = 0.38;
const silShadows = [];
const silhouetteMode = true;
const SIL_UNIFORMS = {
  uSilTex0: { value: null },
  uSilTex1: { value: null },
  uSilOn: { value: new THREE.Vector2(0, 0) },
  uSilInv: { value: new THREE.Matrix4() },          // world -> arena frame
  uSilL: { value: new THREE.Vector3(0.3, 0.8, 0.5) }, // toward the light, arena frame
  uSilF: { value: new THREE.Vector4() },             // P1 x, P1 air height, P2 x, P2 air height (m)
  uSilBox: { value: new THREE.Vector4(SIL_BOX.left / PX_PER_M, SIL_BOX.right / PX_PER_M, SIL_BOX.bottom / PX_PER_M, SIL_BOX.top / PX_PER_M) },
  uSilOpacity: { value: SIL_OPACITY }
};
const SIL_GLSL = /* glsl */ `
  uniform sampler2D uSilTex0; uniform sampler2D uSilTex1; uniform vec2 uSilOn; uniform mat4 uSilInv;
  uniform vec3 uSilL; uniform vec4 uSilF; uniform vec4 uSilBox; uniform float uSilOpacity;
  varying vec3 vSilW;
  float silMask(sampler2D t, vec2 f, vec3 p) {
    float k = -p.z / uSilL.z;                       // march toward the light onto the fight-line plane
    if (k < 0.0) return 0.0;
    vec2 h = p.xy + k * uSilL.xy;
    vec2 uv = vec2((h.x - f.x - uSilBox.x) / (uSilBox.y - uSilBox.x), (h.y - f.y - uSilBox.z) / (uSilBox.w - uSilBox.z));
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
    return step(0.5, texture2D(t, uv).a);          // hard silhouette edge
  }
  float silShade() {
    vec3 p = (uSilInv * vec4(vSilW, 1.0)).xyz;
    float m = 0.0;
    if (uSilOn.x > 0.5) m = silMask(uSilTex0, uSilF.xy, p);
    if (uSilOn.y > 0.5) m = max(m, silMask(uSilTex1, uSilF.zw, p));
    return m * uSilOpacity;
  }`;
function silPatchMaterial(mat) {
  if (!mat || mat.userData.silPatched) return;
  if (!(mat.isMeshStandardMaterial || mat.isMeshPhongMaterial || mat.isMeshLambertMaterial || mat.isMeshBasicMaterial)) return;
  mat.userData.silPatched = true;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    Object.assign(sh.uniforms, SIL_UNIFORMS);
    sh.vertexShader = 'varying vec3 vSilW;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  vSilW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = SIL_GLSL + '\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>',
      'gl_FragColor.rgb *= 1.0 - silShade();\n  #include <tonemapping_fragment>');
  };
  mat.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|sil'; };
  mat.needsUpdate = true;
}
function makeSilhouetteShadows() {
  for (let i = 0; i < 2; i++) {
    const cv = document.createElement('canvas');
    cv.width = SIL_W; cv.height = SIL_H;
    const tex = new THREE.CanvasTexture(cv);
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.userData.shared = true;
    tex.userData.persistent = true;
    silShadows.push({ canvas: cv, ctx: cv.getContext('2d'), tex, fresh: false });
  }
  SIL_UNIFORMS.uSilTex0.value = silShadows[0].tex;
  SIL_UNIFORMS.uSilTex1.value = silShadows[1].tex;
}
const _silQ = new THREE.Quaternion();
function updateSilhouetteShadows(mode) {
  const U = SIL_UNIFORMS;
  arenaFrame.updateMatrixWorld();
  U.uSilInv.value.copy(arenaFrame.matrixWorld).invert();
  // light direction in the arena frame (which yaws with the sidesteps)
  _silQ.copy(arenaFrame.quaternion).invert();
  const L = U.uSilL.value.copy(sunDir).applyQuaternion(_silQ);
  const hx = L.x;
  let hz = Math.max(0.3, Math.abs(L.z));            // mirrored to the camera side: falls behind
  const h = Math.hypot(hx, hz);
  const ratio = Math.min(1.15, Math.max(0.55, h / Math.max(0.05, L.y))); // stretch "slightly"
  L.set(hx, h / ratio, hz);
  const fightish = mode === 'fight' || mode === 'ko';
  for (let i = 0; i < 2; i++) {
    const f = fighterState[i];
    const on = fightish && f.on && silShadows[i].fresh;
    if (i === 0) { U.uSilOn.value.x = on ? 1 : 0; U.uSilF.value.x = f.x; U.uSilF.value.y = f.y; }
    else { U.uSilOn.value.y = on ? 1 : 0; U.uSilF.value.z = f.x; U.uSilF.value.w = f.y; }
  }
}

// ---------------------------------------------------------------------------
// StageBackdropManager: each stage's 360° equirectangular photo, sampled by the sky sphere shader
// (one draw call; the sphere rides on the camera's position so it can never be reached, and every
// yaw shows the right slice). Only the current stage's photo stays on the GPU.
//   rot   : yaw offset (fraction of a turn) so the landmark faces the default camera
//   shift : horizon offset (fraction of the image height); >0 drops the horizon below eye level
//   sunU  : where the sun / glow sits in the photo -> the stage's sun azimuth follows it
// The photo's horizon colour also tints the fog, so the 3D ground melts into the picture.
// ---------------------------------------------------------------------------
const PANO_URL = new URL('./assets/stages3d/pano/', import.meta.url).href;
const StageBackdropManager = {
  cache: new Map(),      // file -> Promise<texture> (texture also on promise.tex)
  load(file) {
    if (this.cache.has(file)) return this.cache.get(file);
    const pr = new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(PANO_URL + file + '.webp?v=' + ASSET_V, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.mapping = THREE.EquirectangularReflectionMapping;
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.ClampToEdgeWrapping;
        t.minFilter = THREE.LinearFilter;      // no mipmaps: no seam where the longitude wraps
        t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = false;
        t.userData.shared = true;
        t.userData.persistent = true;
        pr.horizon = this.horizonColor(t.image);
        pr.tex = t;
        resolve(t);
      }, undefined, (e) => { this.cache.delete(file); reject(e); });
    });
    this.cache.set(file, pr);
    return pr;
  },
  // average colour of the band just below the horizon (fog / ground blend)
  horizonColor(img) {
    try {
      const cv = document.createElement('canvas');
      cv.width = 64; cv.height = 32;
      const g = cv.getContext('2d');
      g.drawImage(img, 0, 0, 64, 32);
      const d = g.getImageData(0, 15, 64, 3).data;
      let r = 0, gg = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4;
      return new THREE.Color().setRGB(r / n / 255, gg / n / 255, b / n / 255, THREE.SRGBColorSpace);
    } catch (e) { return null; }
  },
  entry(st) { return st && st.pano ? this.cache.get(st.pano.file) : null; },
  // free every photo but the current stage's (each is ~16 MB of GPU memory)
  keepOnly(st) {
    const keep = st && st.pano ? st.pano.file : null;
    for (const [file, pr] of this.cache) {
      if (file === keep) continue;
      if (pr.tex) { pr.tex.dispose(); this.cache.delete(file); }
    }
  },
  // sun azimuth from the photo; elevation from the stage definition
  sunFor(st) {
    const base = new THREE.Vector3(...st.sun[2]).normalize();
    if (!st.pano || st.pano.sunU == null) return base;
    const az = (st.pano.sunU - 0.5 - (st.pano.rot || 0)) * Math.PI * 2;
    const c = Math.sqrt(Math.max(0, 1 - base.y * base.y));
    return new THREE.Vector3(Math.cos(az) * c, base.y, Math.sin(az) * c);
  }
};

// FenceManager: the 360° breakable perimeter (ring of GLB panels, ground-snapped by raycast, tangent to
// the ring). Thin facade over the functions below; the engine reaches it through Stage3D.breakFence /
// resetFence.
const FenceManager = {
  build: (tpl, group) => buildFence(tpl, group),
  update: (dt) => updateFence(dt),
  breakAt: (xm) => breakFenceAt(xm),
  reset: () => resetFence()
};

// ---- 60 fps on every device: the picture gives way, never the frame rate ----
// calibrate() runs on the loading screen: it times real frames of this stage on this graphics chip and settles on the
// sharpest picture that fits the budget (the rest of a 16.7 ms frame is for the fighters, the HUD and the browser).
// adaptResolution() keeps watch during the fight and gives a step back when something else starts eating the chip.
let lockPR = false;
let lastCost = 0;
const GPU_BUDGET = 8;
const topPR = () => Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.5 : LITE ? 1 : 2);
// 4x edge smoothing only where pixels are big enough to show it; on a dense screen 2x looks the same at 3/4 of the cost
const topSamples = () => (IS_MOBILE ? 0 : LITE || topPR() >= 1.5 ? 2 : 4);
function setPR(pr) { pixelRatio = pr; renderer.setPixelRatio(pr); rectDirty = true; measure(); }
function setSamples(n) { if (bloom && bloom.sceneRT.samples !== n) { bloom.sceneRT.samples = n; bloom.sceneRT.dispose(); } }
// one step down, sized by how far over budget the last frame was; false at the bottom
function shed(cost) {
  const k = Math.min(0.94, Math.max(0.7, Math.sqrt(GPU_BUDGET / cost)));
  const aa = bloom ? bloom.sceneRT.samples : 0, base = Math.min(1, topPR());
  if (aa > 2) setSamples(2);
  else if (pixelRatio > base + 0.01) setPR(Math.max(base, pixelRatio * k));
  else if (aa > 0) setSamples(0);
  else if (pixelRatio > base * 0.65 + 0.01) setPR(Math.max(base * 0.65, pixelRatio * k));
  else if (bloom && !bloom.lite) bloom.lite = true;
  else return false;
  return true;
}
function calibrate() {
  if (lockPR || !stageRoot) return;
  const keep = [mode, modeT];
  try {
    mode = 'fight'; modeT = 0;
    if (bloom) bloom.lite = false;
    setSamples(topSamples()); setPR(topPR());
    if (!rect || rect.w < 2) return;
    for (let i = 0; i < 40; i++) updateCamera(0.05);   // the fight's own framing
    step(0.016);
    gpuCost(1);
    lastCost = gpuCost(3);
    for (let i = 0; i < 9 && lastCost > GPU_BUDGET; i++) {
      const was = [pixelRatio, bloom ? bloom.sceneRT.samples : 0, lastCost];
      if (!shed(lastCost)) break;
      gpuCost(1);                       // (the first frame at a new size also pays for the new buffers)
      lastCost = gpuCost(3);
      // a softer picture that is not faster either: the pixels are not the problem here, so keep them
      if (lastCost > was[2] * 0.96 && pixelRatio < 1) { setPR(was[0]); setSamples(was[1]); break; }
    }
    // stepped down too far (a hiccup while measuring)? take back what fits
    if (lastCost < GPU_BUDGET * 0.65 && pixelRatio < topPR() - 0.01) {
      const was = pixelRatio;
      setPR(Math.min(topPR(), pixelRatio * Math.sqrt(GPU_BUDGET * 0.85 / lastCost)));
      gpuCost(1); lastCost = gpuCost(3);
      if (lastCost > GPU_BUDGET) { setPR(was); lastCost = gpuCost(1); }
    }
  } catch (e) { console.warn('[Stage3D] calibration skipped', e); } finally { [mode, modeT] = keep; frameTimes = []; }
}
let probeAt = 0, probeGap = 2000, riseAt = 0;
let crowdHalf = false;   // weak processors: the onlookers move every other frame
let cpuAvg = 0;
function adaptResolution(dt) {
  if (lockPR || dt >= 0.1) return;
  frameTimes.push(dt);
  if (frameTimes.length < 45) return;
  const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length, now = performance.now();
  frameTimes = [];
  if (avg < 1 / 55) {
    // steady 60 again with a softened picture (something else was busy for a while): take a step back up
    if (now > riseAt && pixelRatio < Math.min(1, topPR()) - 0.01) {
      riseAt = now + 5000;
      const up = Math.min(1, topPR(), pixelRatio * 1.2);
      lastCost = gpuCost(1);
      if (lastCost * (up / pixelRatio) ** 2 < GPU_BUDGET * 0.85) setPR(up);
    }
    return;
  }
  riseAt = now + 5000;
  if (now < probeAt) return;
  // Below 60: is it the graphics chip? (a 30 fps battery saver is not: a softer picture would not win a frame back)
  lastCost = gpuCost(1);
  if (lastCost > GPU_BUDGET && shed(lastCost)) { probeGap = 2000; frameTimes = []; } else {
    if (cpuAvg > 5) crowdHalf = true;
    probeGap = Math.min(20000, probeGap * 2);
  }
  probeAt = performance.now() + probeGap;
}

// ---------------------------------------------------------------------------
// Bloom: bright-pass at 1/4 resolution, separable blur at 1/4 and 1/8, additive composite.
// Cheap enough for phones (a few small full-screen passes); adds glow to neon, torches, sun.
// ---------------------------------------------------------------------------
function createBloom() {
  const caps = renderer.capabilities;
  const type = caps.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const mk = (samples = 0) => new THREE.WebGLRenderTarget(2, 2, { type, samples, depthBuffer: samples >= 0, colorSpace: THREE.LinearSRGBColorSpace });
  const sceneRT = mk(topSamples());
  const a1 = mk(), b1 = mk(), a2 = mk(), b2 = mk();
  [a1, b1, a2, b2].forEach((rt) => { rt.depthBuffer = false; });
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const vs = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const bright = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, threshold: { value: 0.8 }, texel: { value: new THREE.Vector2() } },
    vertexShader: vs,
    fragmentShader: `uniform sampler2D tex; uniform float threshold; uniform vec2 texel; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tex, vUv + texel * vec2(-1.0, -1.0)).rgb + texture2D(tex, vUv + texel * vec2(1.0, -1.0)).rgb
               + texture2D(tex, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(tex, vUv + texel * vec2(1.0, 1.0)).rgb;
        c *= 0.25;
        float l = max(c.r, max(c.g, c.b));
        float k = smoothstep(threshold, threshold + 0.25, l);
        gl_FragColor = vec4(c * k, 1.0);
      }`,
    depthTest: false, depthWrite: false
  });
  const blur = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, dir: { value: new THREE.Vector2() } },
    vertexShader: vs,
    fragmentShader: `uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tex, vUv).rgb * 0.227;
        c += (texture2D(tex, vUv + dir * 1.385).rgb + texture2D(tex, vUv - dir * 1.385).rgb) * 0.316;
        c += (texture2D(tex, vUv + dir * 3.231).rgb + texture2D(tex, vUv - dir * 3.231).rgb) * 0.070;
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthTest: false, depthWrite: false
  });
  const comp = new THREE.ShaderMaterial({
    uniforms: { base: { value: null }, b1: { value: null }, b2: { value: null }, strength: { value: 0.5 }, flash: { value: new THREE.Vector3() }, hdr: { value: 0 }, exposure: { value: 1 } },
    vertexShader: vs,
    fragmentShader: `uniform sampler2D base; uniform sampler2D b1; uniform sampler2D b2; uniform float strength; uniform vec3 flash; uniform float hdr; uniform float exposure; varying vec2 vUv;
      vec3 acesFit(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      void main() {
        vec3 c = texture2D(base, vUv).rgb + (texture2D(b1, vUv).rgb * 0.65 + texture2D(b2, vUv).rgb * 0.55) * strength + flash;
        // HDR: keep the over-bright range (sun, fire, neon, lightning) and roll it off filmically instead of clipping
        if (hdr > 0.5) c = acesFit(c * exposure);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false
  });
  const quad = new THREE.Mesh(tri, bright);
  quad.frustumCulled = false;
  const qScene = new THREE.Scene();
  qScene.add(quad);
  const size = new THREE.Vector2();
  const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(qScene, quadCam); };
  return {
    enabled: true,
    lite: false,   // no glow passes (the very last step down)
    sceneRT,
    render(strength, threshold, flashRGB) {
      renderer.getDrawingBufferSize(size);
      const w = Math.max(2, size.x), h = Math.max(2, size.y);
      if (sceneRT.width !== w || sceneRT.height !== h) {
        sceneRT.setSize(w, h);
        a1.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)); b1.setSize(a1.width, a1.height);
        a2.setSize(Math.max(2, w >> 3), Math.max(2, h >> 3)); b2.setSize(a2.width, a2.height);
      }
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      if (!this.lite) {
      bright.uniforms.tex.value = sceneRT.texture;
      bright.uniforms.threshold.value = threshold;
      bright.uniforms.texel.value.set(1 / w, 1 / h);
      pass(bright, a1);
      blur.uniforms.tex.value = a1.texture; blur.uniforms.dir.value.set(1 / a1.width, 0); pass(blur, b1);
      blur.uniforms.tex.value = b1.texture; blur.uniforms.dir.value.set(0, 1 / a1.height); pass(blur, a1);
      blur.uniforms.tex.value = a1.texture; blur.uniforms.dir.value.set(2 / a2.width, 0); pass(blur, b2);
      blur.uniforms.tex.value = b2.texture; blur.uniforms.dir.value.set(0, 2 / a2.height); pass(blur, a2);
      }
      comp.uniforms.base.value = sceneRT.texture;
      comp.uniforms.b1.value = a1.texture;
      comp.uniforms.b2.value = a2.texture;
      comp.uniforms.strength.value = this.lite ? 0 : strength;
      comp.uniforms.flash.value.copy(flashRGB);
      comp.uniforms.hdr.value = hdrOn ? 1 : 0;
      comp.uniforms.exposure.value = HDR_EXPOSURE;
      pass(comp, null);
    }
  };
}

// Lightning in rain, hit flashes, fighter shadow stand-ins
const flashRGB = new THREE.Vector3();
function updateLighting(dt) {
  // Sun shadow frustum follows the action
  const pw = arenaToWorld(pivotX, -4);
  sun.target.position.set(pw.x, 0, pw.z);
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 60);
  if (LITE && renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = (shadowFrame++ & 1) === 0;

  // Hit flash point light
  flashAmt = Math.max(0, flashAmt - dt * 5.5);
  flashLight.intensity = flashAmt * 14;
  flashLight.color.copy(flashColor);

  // Lightning (rain only): double-strike flicker that lights the whole scene
  lightning = Math.max(0, lightning - dt * 3.2);
  if (weatherPreset === 'rain') {
    nextLightning -= dt;
    if (nextLightning <= 0) {
      lightning = 1;
      nextLightning = 5 + Math.random() * 9;
      setTimeout(() => { lightning = Math.max(lightning, 0.8); }, 140 + Math.random() * 120);
      emit('lightning', {});
    }
  }
  const L = lightning * lightning;
  hemi.intensity = baseLight.hemi * (1 + L * 2.2);
  sun.intensity = baseLight.sun * (1 + L * 1.5);
  const u = skyMesh.material.uniforms;
  u.horizon.value.copy(baseLight.horizon).lerp(new THREE.Color(0.85, 0.9, 1), L * 0.7);
  u.top.value.copy(baseLight.top).lerp(new THREE.Color(0.6, 0.65, 0.8), L * 0.6);
  u.panoTint.value.copy(baseLight.panoTint).multiplyScalar(1 + L * 1.4);
  flashRGB.set(L * 0.12, L * 0.13, L * 0.16);

  // Fighter shadow casters
  for (let i = 0; i < fighterProxies.length; i++) {
    const f = fighterState[i];
    const g = fighterProxies[i];
    g.visible = f.on && (mode === 'fight' || mode === 'ko') && renderer.shadowMap.enabled && !silhouetteMode;
    if (!g.visible) continue;
    g.position.set(f.x, f.y, 0);
    const k = f.h / 1.9;
    g.scale.set(f.ko ? 2.2 : 1, f.ko ? 0.22 : k, f.ko ? 1 : 1);
  }
  updateSilhouetteShadows(mode);
}

// Draw one frame of the 3D view
function drawFrame() {
  if (bloom && bloom.enabled) bloom.render(bloomStrength * (hdrOn ? HDR_BLOOM : 1) * (1 + flashAmt * 0.6), bloomThreshold, flashRGB);
  else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
}

// What one frame really costs the graphics chip, in ms: draw, then wait for it (reading a pixel back forces the wait).
// Unlike the frame rate this is not fooled by a 30 fps battery saver or a slow display.
const _px = new Uint8Array(4);
function gpuCost(n = 3) {
  const gl = renderer.getContext();
  const wait = () => { renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, _px); };
  wait();
  let best = Infinity;
  for (let i = 0; i < n; i++) { const t = performance.now(); drawFrame(); wait(); best = Math.min(best, performance.now() - t); }
  return best;
}

let paused = false;    // a full-screen page covers the view: nothing is drawn behind it
let warming = 0;       // a new stage is being compiled: the view holds its last picture
let crowdDt = 0, crowdOdd = false;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - lastNow) / 1000);
  lastNow = now;
  if (document.hidden || paused || warming) return;
  if (renderer) { renderer.info.autoReset = false; renderer.info.reset(); }
  if (rectDirty || !rect) measure();
  if (!rect || rect.w < 2) return;
  const t0 = performance.now();
  step(dt);
  drawFrame();
  cpuAvg += (performance.now() - t0 - cpuAvg) * 0.05;
  adaptResolution(dt);
}

// Move everything in the 3D world on by dt seconds
function step(dt) {
  elapsed += dt;
  MARQUEE_T.value = elapsed;
  crowdDt += dt; crowdOdd = !crowdOdd;
  if (!crowdHalf || crowdOdd) {
    for (const m of mixers) m.update(crowdDt);
    updateNPCs(crowdDt);
    crowdDt = 0;
  }
  excitement = Math.max(mode === 'ko' ? 0.9 : mode === 'fight' ? 0.55 : 0.4, excitement - dt * 0.25);
  updateDust(dt);
  updateFire(dt);
  updateSprites2D();
  for (const f of flickers) {
    const n = Math.sin(elapsed * 13 + f.seed) * 0.5 + Math.sin(elapsed * 23 + f.seed * 2) * 0.3;
    if (f.light) f.light.intensity = f.base * (0.85 + n * 0.18);
    if (f.sprite) {
      if (f.fx === 'blink') f.sprite.material.opacity = f.op * (Math.sin(elapsed * 5 + f.seed) > 0 ? 1 : 0.15);
      else f.sprite.scale.setScalar(f.base * (1 + n * 0.12));
    }
  }
  for (const m of animatedMats) m.uniforms.time.value = elapsed;
  skyMesh.material.uniforms.time.value = elapsed;
  flapUniforms.uFlapTime.value = elapsed;
  updateCamera(dt);
  updateLighting(dt);
  skyMesh.position.copy(camera.position);
  camera.getWorldDirection(_camFwd);
  skyMesh.material.uniforms.camAz.value = Math.atan2(_camFwd.z, _camFwd.x);
  if (horizonMesh) { horizonMesh.position.x = camera.position.x; horizonMesh.position.z = camera.position.z; }
}

function emit(ev, data) {
  (listeners[ev] || []).forEach((fn) => { try { fn(data); } catch (e) { /* listener errors must not break rendering */ } });
}

window.Stage3D = {
  STAGES: STAGES.map((s, i) => ({ index: i, id: s.id, name: s.name, tag: s.tag, weather: s.weather.slice(), accent: s.accent, sky: s.sky.slice() })),
  get count() { return STAGES.length; },
  get currentIndex() { return currentIdx; },
  get isMobile() { return IS_MOBILE; },
  get isLite() { return LITE; },
  get debugNpcs() { return npcs; },
  init,
  load,
  prepare,
  // true while a full-screen page (menu, story, loading screen) hides the arena: it stops drawing
  setPaused(on) { on = !!on; if (on !== paused) { paused = on; frameTimes = []; } },
  preload,
  isActive: () => ready,
  isLoaded: (idx) => currentIdx === idx && !!stageRoot,
  setMode(m) { if (m !== mode) { mode = m; modeT = 0; } },
  // KO into the arena wall: smash the fence panels there (xm: metres along the fight line, sign = side)
  breakFence(xm) { return breakFenceAt(xm); },
  surfaceAt(xPx) { return surfaceAt(xPx); },
  resetFence() { resetFence(); },
  setView(camXpx, zoom) { viewX = (camXpx - STAGE_W / 2) / PX_PER_M; viewZoom = Math.max(0.3, zoom || 1); },
  // Arena rotation (radians) driven by fighter sidesteps; the 3D world turns around the fight
  setArenaYaw(y) { arenaYaw = y || 0; },   // unbounded: sidesteps circle the full 360°
  get arenaYaw() { return arenaYawShown; },
  setFocus(p1x, p2x) { focusX = ((p1x + p2x) / 2 - STAGE_W / 2) / PX_PER_M; },
  shake(amount) { shakeAmt = Math.min(0.35, shakeAmt + amount); },
  cheer(level) { excitement = Math.max(excitement, Math.min(1, level)); },
  // Crowd event: 'hit' | 'knockdown' | 'beast' | 'ko', at a 2D arena x (ripples out from there)
  // Blocked hit: 3D silver guard dust at 2D arena (xPx, yPx), sprayed toward `away` (+1/-1 along the fight line)
  blockDust(xPx, yPx, away) { spawnGuardDust(xPx, yPx, away); },
  react(kind) {
    if (kind === 'matchKO') { for (const n of npcs) if (n.def.bear) { n.bear = n.bear || { mode: 'free', t: 0, stopId: -1 }; n.bear.pendingRoar = true; } } excitement = Math.max(excitement, kind === 'hit' ? 0.7 : 1); },
  // Stages with planar silhouette shadows want the fighters' live pose each frame
  wantsSilhouettes() { return silhouetteMode; },
  debugPano(o) {
    const u = skyMesh.material.uniforms;
    if (o) { if (o.zoom != null) u.panoZoom.value = o.zoom; if (o.shift != null) u.panoShift.value = o.shift; if (o.rot != null) u.panoRot.value = o.rot; }
    return [u.usePano.value, u.panoZoom.value, u.panoShift.value, u.panoRot.value, +u.camAz.value.toFixed(2)].join(',');
  },
  debugNPCs() { return npcs.map((n) => { const s = n.obj.position.clone().setY(0.8).project(camera); return [n.cfg.type, n.obj.position.toArray().map((v) => +v.toFixed(2)), n.obj.visible, !!n.rap, n.duelState ? n.duelState.act : '', [+s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(3)], camera.position.toArray().map((v) => +v.toFixed(1))]; }); },
  // frame an NPC's head bone from its side/front (dist, side angle); returns roar state
  debugNPCFocus(type, dist = 14, ang = 0.9, faceNow = false) {
    const n = npcs.find((q) => q.cfg.type === type); if (!n) return null;
    if (faceNow && n.roam) Object.assign(n.roam, { state: 'pause', face: true, faceT: 0, t: 1 });
    let head = null; n.obj.traverse((o) => { if (!head && o.isBone && o.name === 'face') head = o; });
    const t = head ? head.getWorldPosition(new THREE.Vector3()) : n.obj.position.clone().setY(10);
    const yaw = n.obj.rotation.y + ang;
    debugCam = [[t.x + Math.sin(yaw) * dist, t.y + dist * 0.12, t.z + Math.cos(yaw) * dist], t.toArray()];
    return { st: n.roam && [n.roam.state, +n.roam.t.toFixed(2), +(n.roam.tx || 0).toFixed(1), +(n.roam.tz || 0).toFixed(1), +n.roam.v.toFixed(2), n.roam.follow, n.roaring], roar: n.rig && +(n.rig.roar || 0).toFixed(2), face: n.roam && n.roam.face, head: t.toArray().map((v) => +v.toFixed(1)) };
  },
  debugFence() { return fence ? fence.pieces.filter((q) => q.broken).length : -1; },
  debugSilhouettes(op) { if (op != null) SIL_UNIFORMS.uSilOpacity.value = op; const U = SIL_UNIFORMS; return { on: U.uSilOn.value.toArray(), f: U.uSilF.value.toArray().map((v) => +v.toFixed(2)), L: U.uSilL.value.toArray().map((v) => +v.toFixed(2)), fresh: silShadows.map((q) => q.fresh), floors: floorMats.map((m) => !!m.userData.silPatched) }; },
  silhouetteSize: { w: SIL_W, h: SIL_H, box: SIL_BOX },
  // i: 0 = P1, 1 = P2. draw(ctx2d, w, h) paints the fighter's current pose (alpha = body) into a
  // w x h canvas that spans SIL_BOX (2D px around the feet; feet at x = 0, y = 0)
  setFighterSilhouette(i, draw) {
    const sh = silShadows[i];
    if (!sh || !silhouetteMode) return;
    sh.ctx.setTransform(1, 0, 0, 1, 0, 0);
    sh.ctx.clearRect(0, 0, SIL_W, SIL_H);
    draw(sh.ctx, SIL_W, SIL_H);
    sh.tex.needsUpdate = true;
    sh.fresh = true;
  },
  // Fighters in 2D pixels: [{ x, y (feet), h (sprite height), ko }]. They cast real 3D shadows.
  setFighters(list) {
    for (let i = 0; i < fighterState.length; i++) {
      const f = list && list[i];
      const st = fighterState[i];
      st.on = !!f;
      if (!f) continue;
      st.x = (f.x - STAGE_W / 2) / PX_PER_M;
      st.y = Math.max(0, (GROUND_Y_2D - f.y) / PX_PER_M);
      st.h = Math.max(0.8, (f.h || 190) / PX_PER_M);
      st.ko = !!f.ko;
    }
  },
  // 3D fire: 'pillar' (spiralling flame round fighter fi for dur s), 'burn' (body on fire for dur s),
  // 'burst' (one-shot impact blast at a 2D pixel position, power ~1)
  fireFx(kind, fi, xPx, yPx, dur = 1, power = 1) {
    if (kind === 'burst') { fireBurst(xPx, yPx, power); return; }
    const e = fireEmitters.find((q) => q.kind === kind && q.fi === fi);
    if (e) { e.ttl = Math.max(e.ttl, e.t + dur); return; }
    fireEmitters.push({ kind, fi, t: 0, ttl: dur, acc: 0, rate: kind === 'pillar' ? 190 : 75 });
  },
  clearFire() { fireEmitters.length = 0; fireList.length = 0; },
  // Impact flash at a 2D pixel position: lights the floor, crowd and boosts bloom for a moment
  flash(xPx, yPx, color = '#ffd27a', amount = 1) {
    flashLight.position.set((xPx - STAGE_W / 2) / PX_PER_M, Math.max(0.3, (GROUND_Y_2D - yPx) / PX_PER_M), 0.8);
    flashColor.set(color);
    flashAmt = Math.min(1.5, Math.max(flashAmt, amount));
  },
  // Light info for lighting the 2D fighter sprites so they sit in the 3D scene
  getLighting() {
    const st = STAGES[currentIdx];
    if (!st) return null;
    const camRight = new THREE.Vector3(Math.cos(camYaw + arenaYawShown), 0, -Math.sin(camYaw + arenaYawShown));
    const side = sunDir.dot(camRight);
    const rain = weatherPreset === 'rain';
    return {
      keyColor: '#' + sun.color.getHexString(),
      keySide: side >= 0 ? 1 : -1,
      keyAmt: Math.min(1, Math.abs(side) * 0.8 + 0.2) * (rain ? 0.5 : 1) * Math.min(1.2, baseLight.sun / 1.4),
      ambColor: '#' + hemi.groundColor.clone().lerp(hemi.color, 0.4).getHexString(),
      shade: st.night ? 0.24 : rain ? 0.22 : 0.16,
      rimColor: st.night ? st.accent : '#' + sun.color.getHexString(),
      rimAmt: st.night ? 0.55 : 0.3,
      lightning: lightning * lightning,
      flash: flashAmt, flashColor: '#' + flashColor.getHexString(),
      flashX: flashLight.position.x * PX_PER_M + STAGE_W / 2
    };
  },
  setWeather(p) { weatherPreset = p || 'sunny'; if (currentIdx >= 0) applyAtmosphere(STAGES[currentIdx]); },
  get weather() { return weatherPreset; },
  on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
  refreshLayout() { rectDirty = true; },
  debugInfo() {
    return npcs.map((n) => {
      const b = new THREE.Box3().setFromObject(n.obj);
      const sz = b.getSize(new THREE.Vector3());
      let meshes = 0, skinned = 0;
      n.obj.traverse((o) => { if (o.isMesh) { meshes++; if (o.isSkinnedMesh) skinned++; } });
      return { type: n.cfg.type, pos: n.obj.position.toArray().map((v) => +v.toFixed(1)), size: sz.toArray().map((v) => +v.toFixed(2)), meshes, skinned, anims: n.actions ? Object.keys(n.actions) : [], wheels: n.wheels ? n.wheels.length : 0, wheelInfo: (n.wheels || []).map((w) => [+w.r.toFixed(2), w.o.children.length, w.o.position.toArray().map((v) => +v.toFixed(2))]) };
    });
  },
  debugCamera(pos, target) { debugCam = pos ? [pos, target] : null; },
  debugHide(cat) { scene.traverse((o) => { if (o.userData.cat && o.userData.cat.startsWith(cat)) o.visible = false; }); },
  debugInstances() { const out = []; scene.traverseVisible((o) => { if (o.isInstancedMesh) { const g = o.geometry; out.push([[].concat(o.material)[0].name, o.count, Math.round((g.index ? g.index.count : g.attributes.position.count) / 3)]); } }); return out.sort((a, b) => b[1] * b[2] - a[1] * a[2]); },
  debugBreakdown() {
    const out = {};
    const add = (k, t, sh) => { const e = out[k] || (out[k] = { tris: 0, casters: 0, meshes: 0 }); e.tris += t; e.meshes++; if (sh) e.casters += t; };
    const label = (o) => { let x = o; while (x && x.parent && x.parent !== scene) { if (x.userData.cat) return x.userData.cat; x = x.parent; } return (x && x.userData.cat) || (x && x.name) || 'other'; };
    scene.traverseVisible((o) => { if (!o.isMesh) return; const g = o.geometry; const t = (g.index ? g.index.count : g.attributes.position.count) / 3; add(label(o), Math.round(t), o.castShadow); });
    return out;
  },
  setHDR(on) {
    hdrOn = !!on;
    // the direct path (no bloom: perf fallback) tone-maps in the renderer; the bloom path does it in its composite
    if (renderer) { renderer.toneMapping = hdrOn ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; renderer.toneMappingExposure = HDR_EXPOSURE; }
  },
  getHDR() { return hdrOn; },
  debugSet(o) {
    if ('bloom' in o && bloom) bloom.enabled = o.bloom;
    if ('shadows' in o) { renderer.shadowMap.enabled = o.shadows; scene.traverse((q) => { if (q.material) [].concat(q.material).forEach((m) => { m.needsUpdate = true; }); }); }
    if ('horizon' in o && horizonMesh) horizonMesh.visible = o.horizon;
    if ('pr' in o) { pixelRatio = o.pr; renderer.setPixelRatio(o.pr); rectDirty = true; frameTimes = [1e9]; }
    if ('lockPR' in o) lockPR = o.lockPR;
  },
  debugBoxes(cat, re) { const out = []; const b = new THREE.Box3(); const rx = new RegExp(re, 'i'); scene.traverse((o) => { if (o.userData.cat === cat) o.traverse((q) => { if (q.isMesh && rx.test([].concat(q.material)[0].name + ' ' + q.name)) { b.setFromObject(q); out.push([q.name, ...b.min.toArray().map(Math.round), ...b.max.toArray().map(Math.round)]); } }); }); return out; },
  debugMeshes(cat) {
    const out = []; const b = new THREE.Box3(); const v = new THREE.Vector3();
    scene.traverse((o) => { if (o.userData.cat === cat) o.traverse((q) => { if (q.isMesh) { b.setFromObject(q); b.getSize(v); out.push([[].concat(q.material)[0].name, q.name, Math.round(v.x), Math.round(v.y), Math.round(v.z)]); } }); });
    return out.sort((x, y) => (y[2] * y[3] * y[4]) - (x[2] * x[3] * x[4]));
  },
  debugCost(n) { return +gpuCost(n).toFixed(1); },
  debugSamples(n) { bloom.sceneRT.samples = n; bloom.sceneRT.dispose(); },
  debugPerf() { const r = renderer.info.render; return { calls: r.calls, tris: r.triangles, pr: +pixelRatio.toFixed(2), samples: bloom ? bloom.sceneRT.samples : -1, cost: +lastCost.toFixed(1), cpu: +cpuAvg.toFixed(1), crowdHalf, paused, quality, shadows: renderer.shadowMap.enabled, bloom: !!(bloom && bloom.enabled) }; },
  get debugScene() { return scene; },
  debugGround(x0, x1, z0, z1, step = 4) {
    const rc = new THREE.Raycaster(), targets = [], npcObjs = new Set(npcs.map((n) => n.obj));
    stageRoot.traverse((o) => { let x = o; while (x) { if (npcObjs.has(x)) return; x = x.parent; } if (o.isMesh && o.visible && !o.isInstancedMesh) targets.push(o); });
    const rows = [];
    for (let z = z0; z <= z1; z += step) {
      const row = [];
      for (let x = x0; x <= x1; x += step) { rc.set(new THREE.Vector3(x, 300, z), new THREE.Vector3(0, -1, 0)); const h = rc.intersectObjects(targets, false)[0]; row.push(h ? +h.point.y.toFixed(1) : null); }
      rows.push(z + ': ' + row.join(' '));
    }
    return rows;
  },
  // play-mode dinos: position (world + fight frame), speed, clip, pair phase and role, on-screen ndc
  playmates() { return npcs.filter((n) => n.cfg.mode === 'play').map((n) => { const v = n.obj.position.clone(); v.y += n.def.size * 0.25; v.project(camera); const L = grazeLocal(n.obj.position.x, n.obj.position.z); return { t: n.cfg.type, x: +n.obj.position.x.toFixed(1), z: +n.obj.position.z.toFixed(1), lx: +L.x.toFixed(1), lz: +L.z.toFixed(1), v: n.play ? +n.play.v.toFixed(2) : 0, a: n.current ? n.current.getClip().name : '', ts: n.current ? +n.current.timeScale.toFixed(2) : 0, ph: n.pair ? n.pair.phase : '', role: n.pair ? (n.pair.runner === n ? 'run' : 'chase') : '', ndc: [+v.x.toFixed(2), +v.y.toFixed(2)], gap: n.pair ? +playDist(n.pair.m[0], n.pair.m[1]).toFixed(1) : 0 }; }); },
  // ground speed a clip is authored for: the planted (lowest) foot's backward speed, median over the cycle
  clipSpeed(type, clip) {
    const n = npcs.find((q) => q.cfg.type === type); if (!n) return null;
    const act = n.actions[clip]; if (!act) return null;
    const feet = []; n.obj.traverse((o) => { if (o.isBone && /foot|toe|ankle|paw/i.test(o.name)) feet.push(o); });
    const mx = new THREE.AnimationMixer(n.obj.children[0].children[0]); const a2 = mx.clipAction(act.getClip()); a2.play();
    const saved = n.mixer; n.mixer.stopAllAction();
    const T = act.getClip().duration, N = 60, vs = [], v = new THREE.Vector3(), inv = new THREE.Matrix4();
    let prev = null;
    for (let i = 0; i <= N; i++) {
      mx.setTime(T * i / N); n.obj.updateMatrixWorld(true); inv.copy(n.obj.matrixWorld).invert();
      const pts = feet.map((f) => f.getWorldPosition(v.clone()).applyMatrix4(inv));
      let lo = 0; pts.forEach((q, k) => { if (q.y < pts[lo].y) lo = k; });
      if (prev) vs.push(-(pts[lo].z - prev[lo].z) / (T / N));
      prev = pts;
    }
    vs.sort((x, y) => x - y);
    saved.stopAllAction(); playAnim(n, n.def.anim); n.current = null; playAnim(n, n.def.anim);
    return { feet: feet.map((f) => f.name), median: +vs[Math.floor(vs.length / 2)].toFixed(2), q75: +vs[Math.floor(vs.length * 0.75)].toFixed(2), T };
  },
  herd(i, x, z) { if (i !== undefined) { const a = npcs.filter((n) => n.cfg.mode === 'graze')[i]; if (a) { a.obj.position.x = x; a.obj.position.z = z; } } return npcs.filter((n) => n.cfg.mode === 'graze' || n.cfg.type === 'knight' || n.cfg.type === 'labrador' || n.cfg.type === 'bear').map((n) => ({ ndc: (() => { const v = n.obj.position.clone(); v.y += 1; v.project(camera); return [+v.x.toFixed(2), +v.y.toFixed(2)]; })(), b: n.bear ? n.bear.mode : '', f: n.roam ? !!n.roam.follow : null, rt: n.roam ? +n.roam.t.toFixed(1) : null, rs: n.roam ? n.roam.state : '', t: n.cfg.type, x: +n.obj.position.x.toFixed(2), z: +n.obj.position.z.toFixed(2), st: n.graze ? n.graze.state + (n.graze.run ? '/run' : '') : '', a: n.current ? n.current.getClip().name : '' })); },
  debugFollow(type) { debugFollow = type || null; const n = npcs.find((q) => q.cfg.type === type); return n ? { dir: n.dir, x: +n.obj.position.x.toFixed(1) } : null; }
};
init();
window.dispatchEvent(new Event('stage3d-ready'));
