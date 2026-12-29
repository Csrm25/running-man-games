// Running Man Games — 12th Mini-Game: Water Bomb (水炸彈 / 물폭탄)
// High-texture outdoor festival poolside stage using shared procedural PBR textures (js/textures3d.js).
// Includes 5 authentic Running Man twists: Running Ball Lottery, Water Cup Catch & Cup-Break Reset,
// Secret Rule / Hidden Bluff, Penalty Transfer Card, and PD Debt-Escalated Bomb Tiers.

import * as THREE from '../vendor/three.module.js?v=20261230h';
import { observeViewport3D, fitFixedCamera } from './viewport3d.js?v=20261230h';
import { createCameraOrbit } from './camera-orbit.js?v=20261230h';
import { sound } from './audio.js?v=20261230h';
import { store } from './store.js?v=20261230h';
import { shakeEl, haptic } from './juice.js?v=20261230h';
import { t, onLangChange } from './i18n.js?v=20261230h';
import { attachWebGLContextHandlers, createPerfController } from './resilience3d.js?v=20261230h';
import {
  applyOutdoorLighting,
  createPBRMaterial,
  getCausticsTexture,
  getEffectiveDPR,
  getShadowMapSize,
  getMaxAnisotropy,
  onQualityChange,
  disposeSceneOnly
} from './textures3d.js?v=20261230h';
import { createRManCharacter, RMAN_ROYAL_BLUE } from './rman3d.js?v=20261230h';

const AI_POOL = [
  { id: 'jaesuk', key: 'member.jaesuk', color: 0x22c55e, hex: '#22c55e' },
  { id: 'kwangsoo', key: 'member.kwangsoo', color: 0xf59e0b, hex: '#f59e0b' },
  { id: 'jihyo', key: 'member.jihyo', color: 0xf43f5e, hex: '#f43f5e' },
  { id: 'jongkook', key: 'member.jongkook', color: 0xef4444, hex: '#ef4444' },
  { id: 'haha', key: 'member.haha', color: 0xa855f7, hex: '#a855f7' },
  { id: 'sukjin', key: 'member.sukjin', color: 0x14b8a6, hex: '#14b8a6' },
  { id: 'somin', key: 'member.somin', color: 0xec4899, hex: '#ec4899' }
];

const SEAT_XS = [-2.7, -0.9, 0.9, 2.7];
const TRANSFER_CARD_COST = 60;
const BLUFF_TRAITS = ['decoy', 'spy', 'reverse'];
const BEST_STREAK_KEY = 'rm_wb_best_streak_v1';

const MODES = {
  quick: { rounds: 1, baseMult: 1.0, countdownMs: 6800, dropInterval: 0.56 },
  survival: { rounds: 3, baseMult: 1.4, countdownMs: 6000, dropInterval: 0.45 },
  chaos: { rounds: 2, baseMult: 2.2, countdownMs: 5200, dropInterval: 0.36 }
};

function shuffle(arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function loadBestStreak() {
  try {
    if (typeof localStorage === 'undefined') return 0;
    return Math.max(0, Number(localStorage.getItem(BEST_STREAK_KEY)) || 0);
  } catch {
    return 0;
  }
}

function saveBestStreak(n) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(BEST_STREAK_KEY, String(Math.max(0, Math.floor(n))));
  } catch {
    // ignore storage errors
  }
}

// Compute PD Debt-Escalated Bomb Tier (NO caps on negative debt; -500 is for title & Mega Tsunami!)
function computeBombTier(wallet = {}) {
  const bal = Number(wallet.balance) || 0;
  const debt = Math.max(0, Number(wallet.pdDebt) || 0);
  const pressure = Math.max(debt, bal < 0 ? Math.abs(bal) : 0);
  if (pressure >= 500) {
    return { tier: 4, key: 'wb.tier.tsunami', radius: 0.96, splashScale: 2.1, dropCount: 110, tint: 0x0369a1, emissive: 0x38bdf8 };
  }
  if (pressure >= 200) {
    return { tier: 3, key: 'wb.tier.standard', radius: 0.72, splashScale: 1.55, dropCount: 72, tint: 0x0ea5e9, emissive: 0x0284c7 };
  }
  if (pressure > 0 || bal < 0) {
    return { tier: 2, key: 'wb.tier.cream', radius: 0.56, splashScale: 1.25, dropCount: 52, tint: 0xfef3c7, emissive: 0x7dd3fc };
  }
  return { tier: 1, key: 'wb.tier.small', radius: 0.44, splashScale: 0.95, dropCount: 38, tint: 0x38bdf8, emissive: 0x0ea5e9 };
}

// Self-contained Web Audio synthesizer synchronized with sound.getPrefs()
function createWaterBombAudio() {
  let ctx = null;
  let noiseBuf = null;
  const activeNodes = new Set();

  function canPlay() {
    try {
      const prefs = sound.getPrefs?.();
      if (!prefs) return true;
      return !prefs.muted && prefs.sfxOn !== false;
    } catch {
      return true;
    }
  }

  function gainLevel() {
    try {
      const prefs = sound.getPrefs?.();
      const v = Number(prefs?.sfxVolume);
      return Number.isFinite(v) ? Math.max(0.08, Math.min(1, v / 100)) : 0.75;
    } catch {
      return 0.75;
    }
  }

  function ensureCtx() {
    if (!canPlay()) return null;
    try {
      const shared = sound?.getSharedContext?.() || sound?.ensure?.() || null;
      if (!shared || shared.state === 'closed') return null;
      ctx = shared;
      if (!noiseBuf && ctx) {
        const len = Math.floor(ctx.sampleRate * 0.8);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function track(node) {
    if (!node) return node;
    activeNodes.add(node);
    const cleanup = () => {
      activeNodes.delete(node);
      try { node.disconnect?.(); } catch {}
    };
    if ('onended' in node) node.onended = cleanup;
    return node;
  }

  function stopAll() {
    activeNodes.forEach((n) => {
      try { n.stop?.(); } catch {}
      try { n.disconnect?.(); } catch {}
    });
    activeNodes.clear();
  }

  function playLotteryRattle() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const vol = gainLevel() * 0.22;
    for (let i = 0; i < 6; i++) {
      const osc = track(c.createOscillator());
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340 + Math.random() * 280, now + i * 0.065);
      osc.frequency.exponentialRampToValueAtTime(160, now + i * 0.065 + 0.05);
      g.gain.setValueAtTime(0.0001, now + i * 0.065);
      g.gain.linearRampToValueAtTime(vol, now + i * 0.065 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.055);
      osc.connect(g).connect(c.destination);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.06);
    }
  }

  function playCountdownWhistle(urgency = 0) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = track(c.createOscillator());
    const g = c.createGain();
    osc.type = 'sine';
    const base = 760 + urgency * 340;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.18, now + 0.09);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainLevel() * (0.14 + urgency * 0.1), now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  function playWaterPlink(combo = 1) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = track(c.createOscillator());
    const g = c.createGain();
    osc.type = 'sine';
    const pitch = Math.min(1280, 520 + combo * 65);
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.6, now + 0.12);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainLevel() * 0.24, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  function playCupCrack() {
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const src = track(c.createBufferSource());
    src.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1600, now);
    const g = c.createGain();
    g.gain.setValueAtTime(gainLevel() * 0.36, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    src.connect(filter).connect(g).connect(c.destination);
    src.start(now);
    src.stop(now + 0.24);

    const osc = track(c.createOscillator());
    const og = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.2);
    og.gain.setValueAtTime(gainLevel() * 0.18, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(og).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  function playBluffChime(success) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const notes = success ? [523.25, 659.25, 783.99, 1046.5] : [311.13, 277.18, 220];
    notes.forEach((freq, idx) => {
      const osc = track(c.createOscillator());
      const g = c.createGain();
      osc.type = success ? 'triangle' : 'square';
      const st = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(gainLevel() * (success ? 0.22 : 0.14), st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.22);
      osc.connect(g).connect(c.destination);
      osc.start(st);
      osc.stop(st + 0.24);
    });
  }

  function playSplashBoom(intensity = 1) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const vol = gainLevel() * Math.min(0.65, 0.34 * intensity);

    // Deep boom thump
    const sub = track(c.createOscillator());
    const sg = c.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    sg.gain.setValueAtTime(vol, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    sub.connect(sg).connect(c.destination);
    sub.start(now);
    sub.stop(now + 0.46);

    // White-noise waterfall crash
    if (noiseBuf) {
      const src = track(c.createBufferSource());
      src.buffer = noiseBuf;
      const lp = c.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(980, now);
      lp.frequency.exponentialRampToValueAtTime(340, now + 0.65);
      lp.Q.value = 0.7;
      const ng = c.createGain();
      ng.gain.setValueAtTime(vol * 0.9, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      src.connect(lp).connect(ng).connect(c.destination);
      src.start(now);
      src.stop(now + 0.74);
    }
  }

  return {
    unlock: ensureCtx,
    playLotteryRattle,
    playCountdownWhistle,
    playWaterPlink,
    playCupCrack,
    playBluffChime,
    playSplashBoom,
    stopAll
  };
}

export function initWaterBomb3D(app = {}) {
  const container = document.getElementById('wb-3d-container');
  const startBtn = document.getElementById('wb-start-btn');
  const modeSelect = document.getElementById('wb-mode-select');
  const bluffBtn = document.getElementById('wb-bluff-btn');
  const transferBtn = document.getElementById('wb-transfer-btn');
  const buyCardBtn = document.getElementById('wb-buy-card-btn');
  const doubleBtn = document.getElementById('wb-double-btn');
  const roundBadge = document.getElementById('wb-round-badge');
  const tierBadge = document.getElementById('wb-tier-badge');
  const cupBadge = document.getElementById('wb-cup-badge');
  const ballsBadge = document.getElementById('wb-balls-badge');
  const cardsBadge = document.getElementById('wb-cards-badge');
  const timerFill = document.getElementById('wb-timer-fill');
  const statusEl = document.getElementById('wb-status-pill');
  const bubblesEl = document.getElementById('wb-ai-bubbles');
  const lotteryOverlay = document.getElementById('wb-lottery-overlay');
  const lotteryBallsEl = document.getElementById('wb-lottery-balls');
  const wetOverlay = document.getElementById('wb-wet-overlay');

  if (!container || !startBtn) {
    return { onPause() {}, onResume() {}, onModeChange() {}, destroy() {} };
  }

  const wbAudio = createWaterBombAudio();

  const state = {
    matchSeq: 0,
    matchId: '',
    mode: 'quick',
    phase: 'idle', // 'idle' | 'lottery' | 'countdown' | 'detonate' | 'between' | 'ended'
    round: 1,
    maxRounds: 1,
    seats: [],
    targetIdx: 0,
    bluffSeatIdx: -1,
    bluffTrait: '',
    bluffCalled: false,
    bluffSucceeded: false,
    doubleOrNothing: false,
    transferArmed: false,
    transferUsedThisRound: false,
    transferTargetIdx: 1,
    countdownTotal: 6800,
    countdownLeft: 0,
    lastTickSec: 99,
    cupX: 0, // -2.8 .. 2.8
    cupGauge: 0, // 0..100
    cupCombo: 0,
    cupBonusCoins: 0,
    playerBalls: 2,
    bestStreak: loadBestStreak(),
    currentStreak: 0,
    bombTier: computeBombTier(store.getState?.()?.wallet),
    dropTimer: 0,
    slowMoTimer: 0,
    camShake: 0,
    elapsed: 0,
    timers: [],
    rafId: null,
    active: false,
    lastTs: 0,
    keys: Object.create(null),
    draggingCup: false
  };

  function clearTimers() {
    while (state.timers.length) clearTimeout(state.timers.pop());
  }

  function schedule(fn, ms) {
    const id = setTimeout(fn, ms);
    state.timers.push(id);
    return id;
  }

  function colorHex(num) {
    return '#' + (Number(num) || 0).toString(16).padStart(6, '0');
  }

  function getModeConfig() {
    return MODES[state.mode] || MODES.quick;
  }

  function getTransferCardCount() {
    try {
      return Number(store.getTransferCards?.()) || 0;
    } catch {
      return 0;
    }
  }

  // ==================== Three.js High-Texture Poolside Arena ====================
  let renderer = null;
  let scene = null;
  let camera = null;
  let lightRig = null;
  let stopResizeObserver = null;
  let camOrbit = null;
  let contextLost = false;
  let detachContext = null;
  let perfCtrl = null;
  let unsubscribeQuality = null;
  let useWebGL = true;

  let poolMesh = null;
  let poolBasePos = null;
  let causticsTex = null;
  let bombGroup = null;
  let bombMesh = null;
  let bombMat = null;
  let bombCord = null;
  let beaconMatL = null;
  let beaconMatR = null;
  let cupGroup = null;
  let cupWaterMesh = null;
  let duckGroup = null;
  let umbrellas = [];
  let buntingFlags = [];
  const avatarRigs = [];
  const fallingDrops = [];
  const splashParticles = [];
  const mistParticles = [];
  const puddleDecals = [];
  const splashRings = [];
  let splashDome = null;
  let splashDomeLife = 0;
  const baseCamPos = new THREE.Vector3(0, 3.25, 8.6);
  const projVec = new THREE.Vector3();

  function buildPuddleDecal(x, z, scale = 1) {
    if (!scene) return;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.16,
      roughness: 0.04,
      metalness: 0.45,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, -0.545, z);
    mesh.scale.set(0.25, 0.25, 1);
    scene.add(mesh);
    puddleDecals.push({ mesh, targetScale: scale * (0.9 + Math.random() * 0.6), life: 1.0 });
    if (puddleDecals.length > 8) {
      const old = puddleDecals.shift();
      scene.remove(old.mesh);
      old.mesh.geometry.dispose();
      old.mesh.material.dispose();
    }
  }

  function buildAvatarRig(seatIdx, xPos, colorHexNum, labelText) {
    const root = new THREE.Group();
    root.position.set(xPos, -0.54, 0.65);

    const char = createRManCharacter({
      color: colorHexNum,
      nametagText: labelText,
      nametagColor: colorHex(colorHexNum),
      nametagSide: 'back',
      useCosmetics: seatIdx === 0,
      scale: 0.94,
      castShadow: true,
      renderer
    });
    root.add(char.root);

    // Floor selection target ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: seatIdx === 0 ? 0xfacc15 : 0x38bdf8,
      transparent: true,
      opacity: seatIdx === 0 ? 0.9 : 0.25,
      side: THREE.DoubleSide
    });
    const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.62, 28), ringMat);
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.position.y = 0.02;
    root.add(targetRing);

    scene.add(root);
    return {
      seatIdx,
      root,
      char,
      targetRing,
      ringMat,
      baseX: xPos,
      soaked: 0
    };
  }

  function buildUmbrella(x, z, tilt = 0.14) {
    const g = new THREE.Group();
    g.position.set(x, -0.54, z);
    const poleMat = createPBRMaterial('brushedMetal', { color: 0xe2e8f0, metalness: 0.72, roughness: 0.3 }, { renderer });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 3.2, 12), poleMat);
    pole.position.y = 1.6;
    pole.castShadow = true;
    g.add(pole);

    const canopyMat = createPBRMaterial(
      'umbrellaCanvas',
      { roughness: 0.85, metalness: 0.02, side: THREE.DoubleSide },
      { renderer, repeatX: 2, repeatY: 1 }
    );
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.72, 12, 1, true), canopyMat);
    canopy.position.y = 3.1;
    canopy.castShadow = true;
    g.add(canopy);
    g.rotation.z = tilt;
    scene.add(g);
    return g;
  }

  function init3DStage() {
    try {
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 140);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(getEffectiveDPR());
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      perfCtrl = createPerfController(renderer, { label: 'Bomb' });
      detachContext = attachWebGLContextHandlers(renderer, {
        container,
        lostMessage: t('webgl.restoring'),
        onLost: () => { contextLost = true; stopLoop(); },
        onRestored: () => { contextLost = false; stopResizeObserver?.syncSize?.(); try { renderer.render(scene, camera); } catch {} if (app.isActive?.()) startLoop(); }
      });

      lightRig = applyOutdoorLighting(scene, renderer, {
        skyRadius: 95,
        fogColor: 0xcbeafe,
        fogNear: 20,
        fogFar: 62,
        sunPos: [8, 15, 9],
        shadowBounds: 10,
        sunIntensity: 1.75,
        hemiIntensity: 1.15,
        rimIntensity: 0.85
      });

      // Poolside tiled concrete splash deck
      const deckMat = createPBRMaterial('wetConcrete', { roughness: 0.72, metalness: 0.08 }, { renderer, repeatX: 3, repeatY: 2 });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.6, 4.4), deckMat);
      deck.position.set(0, -0.86, 0.8);
      deck.receiveShadow = true;
      scene.add(deck);

      // Ceramic mosaic pool border tiles
      const tileMat = createPBRMaterial('poolTile', { roughness: 0.22, metalness: 0.1 }, { renderer, repeatX: 5, repeatY: 1 });
      const coping = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.18, 0.9), tileMat);
      coping.position.set(0, -0.54, -1.25);
      coping.receiveShadow = true;
      scene.add(coping);

      // Pool basin floor with scrolling caustics texture
      causticsTex = getCausticsTexture(renderer);
      const poolFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 11),
        new THREE.MeshBasicMaterial({ map: causticsTex })
      );
      poolFloor.rotation.x = -Math.PI / 2;
      poolFloor.position.set(0, -1.35, -6.4);
      scene.add(poolFloor);

      // Animated shimmering pool water surface
      const poolGeo = new THREE.PlaneGeometry(18, 11, 24, 14);
      poolBasePos = poolGeo.attributes.position.array.slice();
      const poolMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.22,
        roughness: 0.08,
        metalness: 0.25,
        transparent: true,
        opacity: 0.72
      });
      poolMesh = new THREE.Mesh(poolGeo, poolMat);
      poolMesh.rotation.x = -Math.PI / 2;
      poolMesh.position.set(0, -0.62, -6.4);
      scene.add(poolMesh);

      // Overhead brushed-metal gantry truss rig + hazard stripes
      const metalMat = createPBRMaterial('brushedMetal', { color: 0xe2e8f0, metalness: 0.82, roughness: 0.26 }, { renderer, repeatX: 2, repeatY: 1 });
      const hazardMat = createPBRMaterial('hazardStripe', { roughness: 0.45, metalness: 0.22 }, { renderer, repeatX: 4, repeatY: 1 });

      const gantry = new THREE.Group();
      [-4.2, 4.2].forEach((gx) => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.4, 0.32), metalMat);
        pillar.position.set(gx, 2.15, 0.5);
        pillar.castShadow = true;
        gantry.add(pillar);

        const basePad = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.75), hazardMat);
        basePad.position.set(gx, -0.44, 0.5);
        gantry.add(basePad);
      });

      const beam = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.34, 0.44), hazardMat);
      beam.position.set(0, 4.75, 0.5);
      beam.castShadow = true;
      gantry.add(beam);

      const topTruss = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.14, 0.52), metalMat);
      topTruss.position.set(0, 5.02, 0.5);
      gantry.add(topTruss);

      // Animated hazard beacons
      beaconMatL = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9, roughness: 0.2 });
      beaconMatR = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.9, roughness: 0.2 });
      const bL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), beaconMatL);
      bL.position.set(-4.2, 5.2, 0.5);
      const bR = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), beaconMatR);
      bR.position.set(4.2, 5.2, 0.5);
      gantry.add(bL, bR);
      scene.add(gantry);

      // Festival bunting flags across the gantry
      const buntingColors = [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7, 0xf97316];
      const buntingBaseMat = createPBRMaterial('buntingFabric', { roughness: 0.88, side: THREE.DoubleSide }, { renderer });
      for (let i = 0; i < 11; i++) {
        const flagMat = buntingBaseMat.clone();
        flagMat.color.setHex(buntingColors[i % buntingColors.length]);
        const flag = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.48, 3), flagMat);
        flag.rotation.z = Math.PI;
        flag.position.set(-3.5 + i * 0.7, 4.35 - Math.abs(i - 5) * 0.03, 0.72);
        scene.add(flag);
        buntingFlags.push({ mesh: flag, phase: i * 0.65 });
      }

      // Glossy suspended Water Bomb prop (moves across seats on gantry track!)
      bombGroup = new THREE.Group();
      bombGroup.position.set(0, 3.05, 0.65);
      bombCord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.35 })
      );
      bombCord.position.y = 0.85;
      bombGroup.add(bombCord);

      bombMat = createPBRMaterial(
        'waterBombLatex',
        { color: 0x38bdf8, roughness: 0.14, metalness: 0.12, emissive: 0x0284c7, emissiveIntensity: 0.18, transparent: true, opacity: 0.92 },
        { renderer }
      );
      bombMesh = new THREE.Mesh(new THREE.SphereGeometry(0.58, 28, 22), bombMat);
      bombMesh.scale.set(1.0, 1.12, 1.0);
      bombMesh.castShadow = true;
      bombGroup.add(bombMesh);

      const knot = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.24, 12), bombMat);
      knot.position.y = 0.64;
      bombGroup.add(knot);
      scene.add(bombGroup);

      // Translucent splash dome ring for detonations
      const domeGeo = new THREE.SphereGeometry(0.85, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
      const domeMat = new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.55,
        roughness: 0.06,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      splashDome = new THREE.Mesh(domeGeo, domeMat);
      splashDome.position.set(0, -0.54, 0.65);
      splashDome.visible = false;
      scene.add(splashDome);

      // Player movable water-catch cup (foreground rail!)
      cupGroup = new THREE.Group();
      cupGroup.position.set(0, -0.25, 2.02);
      const cupMat = createPBRMaterial('cupRim', { color: 0xf8fafc, roughness: 0.26, metalness: 0.12 }, { renderer });
      const cupWall = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.62, 20, 1, true), cupMat);
      cupWall.material.side = THREE.DoubleSide;
      cupWall.castShadow = true;
      cupGroup.add(cupWall);
      const cupBase = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), cupMat);
      cupBase.rotation.x = -Math.PI / 2;
      cupBase.position.y = -0.3;
      cupGroup.add(cupBase);
      const cupRimRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 10, 24), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.24, metalness: 0.4 }));
      cupRimRing.rotation.x = Math.PI / 2;
      cupRimRing.position.y = 0.31;
      cupGroup.add(cupRimRing);
      cupWaterMesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.36, 18),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.35, roughness: 0.08, transparent: true, opacity: 0.88 })
      );
      cupWaterMesh.rotation.x = -Math.PI / 2;
      cupWaterMesh.position.y = -0.26;
      cupGroup.add(cupWaterMesh);
      scene.add(cupGroup);

      // Swaying striped umbrellas, lifebuoy rings, and glossy rubber duck
      umbrellas.push(buildUmbrella(-4.65, -2.0, 0.16));
      umbrellas.push(buildUmbrella(4.65, -2.1, -0.14));

      const buoyMat = createPBRMaterial('lifebuoy', { roughness: 0.44, metalness: 0.04 }, { renderer, repeatX: 2, repeatY: 1 });
      const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.14, 12, 24), buoyMat);
      buoy.rotation.x = Math.PI / 2;
      buoy.position.set(-3.6, -0.56, -2.6);
      scene.add(buoy);

      duckGroup = new THREE.Group();
      const duckMat = createPBRMaterial('rubberDuck', { roughness: 0.22, metalness: 0.06 }, { renderer });
      const dBody = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), duckMat);
      dBody.scale.set(1.15, 0.85, 1.3);
      duckGroup.add(dBody);
      const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), duckMat);
      dHead.position.set(0, 0.26, 0.24);
      duckGroup.add(dHead);
      const beak = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.18, 10),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.3 })
      );
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.24, 0.46);
      duckGroup.add(beak);
      duckGroup.position.set(3.4, -0.45, -2.4);
      duckGroup.rotation.y = -0.6;
      scene.add(duckGroup);

      // Build 4 player/AI rigs
      for (let i = 0; i < 4; i++) {
        avatarRigs.push(buildAvatarRig(i, SEAT_XS[i], i === 0 ? RMAN_ROYAL_BLUE : AI_POOL[i - 1].color, String(i + 1)));
      }

      // Floating HTML nameplate layer directly over 3D canvas
      const plateLayer = document.createElement('div');
      plateLayer.id = 'wb-nameplate-layer';
      plateLayer.className = 'fc-nameplate-layer';
      container.appendChild(plateLayer);

      stopResizeObserver = observeViewport3D(container, renderer, camera, (w, h) => {
        renderer.setPixelRatio(getEffectiveDPR());
        const dist = fitFixedCamera(camera, w / h, {
          centerY: 1.85,
          worldWidth: 9.8,
          worldHeight: 6.8,
          elevationRad: 0.14
        });
        baseCamPos.set(0, 1.85 + Math.sin(0.14) * dist, Math.cos(0.14) * dist);
        camOrbit?.setBasePose(0, 1.85, 0);
        renderer.render(scene, camera);
      });
      camOrbit = createCameraOrbit({
        container,
        camera,
        requireToggle: true,
        position: 'bottom-right',
        minPolar: 0.3,
        maxPolar: 1.44
      });
      camOrbit.setBasePose(0, 1.85, 0, true);
      window.__rmWbCamOrbit = camOrbit;

      unsubscribeQuality = onQualityChange(() => {
        if (!renderer) return;
        renderer.setPixelRatio(getEffectiveDPR());
        if (lightRig?.sun) {
          const s = getShadowMapSize();
          lightRig.sun.shadow.mapSize.set(s, s);
          lightRig.sun.shadow.map?.dispose?.();
          lightRig.sun.shadow.map = null;
        }
        const aniso = getMaxAnisotropy(renderer);
        scene.traverse((obj) => {
          const m = obj.material;
          if (m?.map) m.map.anisotropy = aniso;
        });
      });
    } catch (err) {
      console.warn('[waterbomb3d] WebGL unavailable, fallback mode:', err);
      useWebGL = false;
      container.innerHTML = `<div class="wb-fallback-stage">💣💦</div>`;
    }
  }

  function spawnDroplet() {
    if (!scene || !useWebGL) return;
    const isFakeout = Math.random() < (state.mode === 'chaos' ? 0.34 : 0.24);
    const mat = new THREE.MeshStandardMaterial({
      color: isFakeout ? 0xef4444 : 0x38bdf8,
      emissive: isFakeout ? 0xdc2626 : 0x0ea5e9,
      emissiveIntensity: 0.45,
      roughness: 0.12
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(isFakeout ? 0.17 : 0.15, 10, 10), mat);
    mesh.scale.set(0.9, 1.25, 0.9);
    const x = -2.6 + Math.random() * 5.2;
    mesh.position.set(x, 3.85, 2.02);
    scene.add(mesh);
    fallingDrops.push({ mesh, x, y: 3.85, vy: -3.2 - Math.random() * 1.4, isFakeout });
  }

  function spawnSplashBurst(x, z, tierObj) {
    if (!scene) return;
    buildPuddleDecal(x, z, tierObj.splashScale);

    // Expanding splash dome hemisphere
    if (splashDome) {
      splashDome.visible = true;
      splashDome.position.set(x, -0.54, z);
      splashDome.scale.setScalar(0.35);
      splashDome.material.opacity = 0.85;
      splashDomeLife = 1.0;
    }

    // Concentric surface ring
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.48, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, -0.52, z);
    scene.add(ring);
    splashRings.push({ mesh: ring, life: 1.0, scaleMul: 3.4 * tierObj.splashScale });

    // High-speed droplet bursts
    const count = Math.min(tierObj.dropCount, 95);
    const geo = new THREE.SphereGeometry(0.1, 7, 7);
    for (let i = 0; i < count; i++) {
      const m = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0xffffff : tierObj.tint,
        emissive: tierObj.emissive,
        emissiveIntensity: 0.3,
        roughness: 0.1,
        transparent: true,
        opacity: 0.95
      });
      const mesh = new THREE.Mesh(geo, m);
      const ang = Math.random() * Math.PI * 2;
      const spd = (1.2 + Math.random() * 3.8) * tierObj.splashScale * 0.72;
      mesh.position.set(x, 0.9, z);
      mesh.scale.setScalar(0.55 + Math.random() * 1.15);
      scene.add(mesh);
      splashParticles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: (2.8 + Math.random() * 4.8) * Math.sqrt(tierObj.splashScale),
        vz: Math.sin(ang) * spd,
        life: 0.85 + Math.random() * 0.55,
        maxLife: 1.35
      });
    }

    // Rising foam mist puffs
    for (let i = 0; i < 16; i++) {
      const m = new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.58 });
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.28 + Math.random() * 0.25, 8, 8), m);
      puff.position.set(x + (Math.random() - 0.5) * 1.4, 0.2 + Math.random() * 0.8, z + (Math.random() - 0.5) * 1.1);
      scene.add(puff);
      mistParticles.push({
        mesh: puff,
        vx: (Math.random() - 0.5) * 1.2,
        vy: 1.2 + Math.random() * 1.8,
        vz: (Math.random() - 0.5) * 1.2,
        life: 1.1 + Math.random() * 0.5
      });
    }
  }

  function triggerWetScreenPulse() {
    if (!wetOverlay) return;
    wetOverlay.classList.remove('is-splashing');
    void wetOverlay.offsetWidth;
    wetOverlay.classList.add('is-splashing');
  }

  // ==================== Nameplates & UI ====================
  function renderNameplates() {
    const layer = document.getElementById('wb-nameplate-layer');
    if (!layer) return;
    layer.innerHTML = '';
    state.seats.forEach((seat, idx) => {
      const plate = document.createElement('div');
      plate.className = `fc-nameplate${idx === 0 ? ' is-player' : ''}`;
      const hex = colorHex(seat.color);
      const pill = document.createElement('span');
      pill.className = `fc-np-pill${idx === 0 ? ' is-player' : ''}`;
      const dot = document.createElement('span');
      dot.className = 'fc-np-dot';
      dot.style.background = hex;
      const txt = document.createElement('span');
      txt.className = 'fc-np-text';
      if (idx === 0) {
        const you = t('fc.youLabel');
        txt.textContent = you;
        const arrow = document.createElement('span');
        arrow.className = 'fc-np-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '▼';
        plate.appendChild(arrow);
      } else {
        const raw = seat.key ? t(seat.key) : seat.name;
        // Trim slash-combined long names for crisp non-overlapping pills
        txt.textContent = String(raw).split(' / ')[0].trim();
      }
      pill.appendChild(dot);
      pill.appendChild(txt);
      if (!seat.alive) plate.style.opacity = '0.45';
      plate.appendChild(pill);
      layer.appendChild(plate);
    });
  }

  function updateNameplatePositions() {
    if (!camera || !container) return;
    const layer = document.getElementById('wb-nameplate-layer');
    if (!layer) return;
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    const plates = layer.children;
    for (let i = 0; i < plates.length; i++) {
      const rig = avatarRigs[i];
      const plate = plates[i];
      if (!rig || !plate) continue;
      projVec.set(rig.root.position.x, rig.root.position.y + 1.98, rig.root.position.z);
      projVec.project(camera);
      const px = (projVec.x * 0.5 + 0.5) * w;
      const py = (-projVec.y * 0.5 + 0.5) * h - (i % 2 === 1 ? 18 : 0);
      // Keep clear top clearance below iOS Safari address bar & HUD
      plate.style.left = `${px.toFixed(1)}px`;
      plate.style.top = `${Math.max(40, Math.min(h - 14, py)).toFixed(1)}px`;
      plate.style.opacity = state.seats[i]?.alive ? '1' : '0.42';
    }
  }

  function renderBubbles(entries) {
    if (!bubblesEl) return;
    bubblesEl.innerHTML = '';
    if (!Array.isArray(entries) || entries.length === 0) return;
    // Show only the single most relevant/active line so nothing truncates off-screen
    const prioritized = entries.find((e) => e.tone === 'danger' || e.tone === 'warn' || e.tone === 'bluff') || entries[0];
    const shown = [prioritized];
    shown.forEach((item) => {
      const pill = document.createElement('span');
      pill.className = `fc-ai-bubble wb-ai-bubble${item.tone ? ` is-${item.tone}` : ''}`;
      if (item.hex) {
        pill.style.borderColor = item.hex;
      }
      if (item.name) {
        const nameTag = document.createElement('strong');
        nameTag.className = 'wb-bubble-name';
        if (item.hex) nameTag.style.background = item.hex;
        nameTag.textContent = item.name;
        pill.appendChild(nameTag);
      }
      const txt = document.createElement('span');
      txt.textContent = item.text;
      pill.appendChild(txt);
      bubblesEl.appendChild(pill);
    });
  }

  function setStatus(msg, tone = 'normal') {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.dataset.tone = tone;
  }

  function updateHud() {
    state.bombTier = computeBombTier(store.getState?.()?.wallet);
    if (roundBadge) {
      roundBadge.textContent = t('wb.roundBadge', { r: Math.min(state.round, state.maxRounds), max: state.maxRounds });
    }
    if (tierBadge) {
      tierBadge.textContent = `${t('wb.tierLabel')} ${t(state.bombTier.key)}`;
    }
    if (cupBadge) {
      cupBadge.textContent = t('wb.cupBadge', { g: Math.round(state.cupGauge), c: state.cupCombo });
    }
    if (ballsBadge) {
      ballsBadge.textContent = t('wb.ballsBadge', { n: state.playerBalls });
    }
    const cardCount = getTransferCardCount();
    if (cardsBadge) {
      cardsBadge.textContent = t('wb.cardsBadge', { n: cardCount });
    }
    if (bluffBtn) {
      const canBluff = state.phase === 'countdown' && !state.bluffCalled;
      bluffBtn.disabled = !canBluff;
      bluffBtn.classList.toggle('is-guided-active', canBluff);
      bluffBtn.textContent = state.bluffCalled ? t('wb.bluffDoneBtn') : t('wb.bluffBtn');
    }
    if (transferBtn) {
      const canUse = state.phase === 'countdown' && !state.transferUsedThisRound && cardCount > 0 && state.targetIdx === 0;
      transferBtn.disabled = !canUse;
      transferBtn.classList.toggle('is-guided-active', canUse);
      transferBtn.textContent = t('wb.transferBtn', { n: cardCount });
      transferBtn.classList.toggle('is-urgent', canUse && state.countdownLeft <= 1.6);
    }
    if (buyCardBtn) {
      buyCardBtn.textContent = t('wb.buyCardBtn', { cost: TRANSFER_CARD_COST });
      buyCardBtn.disabled = state.phase === 'detonate';
    }
    if (doubleBtn) {
      const canDouble = state.phase === 'countdown' && !state.doubleOrNothing;
      doubleBtn.disabled = !canDouble;
      doubleBtn.classList.toggle('is-guided-active', canDouble);
      doubleBtn.textContent = state.doubleOrNothing ? t('wb.doubleArmedBtn') : t('wb.doubleBtn');
    }
    if (modeSelect) {
      modeSelect.disabled = state.phase === 'countdown' || state.phase === 'lottery' || state.phase === 'detonate';
    }

    // Update suspended bomb visuals to reflect PD Debt tier
    if (bombMesh && bombMat) {
      const s = state.bombTier.radius / 0.58;
      bombMesh.scale.set(s, s * 1.12, s);
      bombMat.color.setHex(state.bombTier.tint);
      bombMat.emissive.setHex(state.bombTier.emissive);
    }
  }

  function buildSeats() {
    const prof = app.getProfile?.() || {};
    const playerName = prof.name ? prof.name : t('member.challenger');
    const picks = shuffle(AI_POOL).slice(0, 3);
    state.seats = [
      { id: 'player', isHuman: true, name: playerName, color: RMAN_ROYAL_BLUE, hex: '#247bff', alive: true, balls: state.playerBalls },
      ...picks.map((m) => ({
        id: m.id,
        isHuman: false,
        key: m.key,
        name: t(m.key),
        color: m.color,
        hex: m.hex,
        alive: true,
        balls: 1 + Math.floor(Math.random() * 2)
      }))
    ];
    state.seats.forEach((seat, idx) => {
      const rig = avatarRigs[idx];
      if (!rig || !rig.char) return;
      rig.char.setColors(seat.color);
      rig.char.setNametag(idx === 0 ? playerName : t(seat.key), seat.hex);
      if (idx === 0) rig.char.applyCosmetics();
      rig.soaked = 0;
    });
    renderNameplates();
  }

  // ==================== Twist Actions ====================
  function callBluff() {
    if (state.phase !== 'countdown' || state.bluffCalled) return;
    wbAudio.unlock();
    state.bluffCalled = true;
    const bluffSeat = state.seats[state.bluffSeatIdx];
    const bluffName = bluffSeat?.key ? t(bluffSeat.key) : '';
    const right = Math.random() < (state.bluffTrait === 'spy' ? 0.72 : 0.58);
    state.bluffSucceeded = right;
    wbAudio.playBluffChime(right);

    if (right) {
      haptic([25, 25, 45]);
      // Reflect blast away from player onto the bluffer!
      if (state.targetIdx === 0 && state.bluffSeatIdx > 0) {
        state.targetIdx = state.bluffSeatIdx;
      }
      state.cupBonusCoins += 25;
      store.addTransferCards?.(1, t('wb.cardEarnedToast'));
      setStatus(t('wb.bluffWin', { name: bluffName, trait: t(`wb.trait.${state.bluffTrait}`) }), 'win');
      app.showVarietyCaption?.(t('wb.bluffWin', { name: bluffName, trait: t(`wb.trait.${state.bluffTrait}`) }), 'win');
    } else {
      haptic([60, 40]);
      state.playerBalls += 2;
      if (state.seats[0]) state.seats[0].balls = state.playerBalls;
      setStatus(t('wb.bluffLose', { name: bluffName }), 'danger');
      app.showVarietyCaption?.(t('wb.bluffLose', { name: bluffName }), 'danger');
    }
    updateHud();
  }

  function useTransferCardAction() {
    if (state.phase !== 'countdown' || state.transferUsedThisRound || state.targetIdx !== 0) return;
    wbAudio.unlock();
    const res = store.useTransferCard?.();
    if (!res?.ok) {
      setStatus(t('wb.noCardHint'), 'danger');
      return;
    }
    state.transferUsedThisRound = true;
    const aliveAis = state.seats.map((s, idx) => ({ s, idx })).filter((x) => x.idx > 0 && x.s.alive);
    const chosen = aliveAis.length ? aliveAis[Math.floor(Math.random() * aliveAis.length)] : { idx: 1, s: state.seats[1] };
    state.targetIdx = chosen.idx;
    wbAudio.playBluffChime(true);
    haptic([20, 30, 20]);
    const targetName = chosen.s?.key ? t(chosen.s.key) : '';
    const msg = t('wb.transferUsed', { name: targetName });
    setStatus(msg, 'win');
    app.showVarietyCaption?.(msg, 'win');
    updateHud();
  }

  function buyTransferCardAction() {
    wbAudio.unlock();
    const res = store.buyTransferCard?.(TRANSFER_CARD_COST);
    if (res?.ok) {
      wbAudio.playWaterPlink(3);
      haptic([20]);
      setStatus(t('wb.buyCardOk', { n: res.transferCards }), 'win');
      app.showVarietyCaption?.(t('wb.buyCardOk', { n: res.transferCards }), 'win');
    } else {
      setStatus(t('wb.buyCardFail'), 'danger');
    }
    updateHud();
  }

  function armDoubleOrNothing() {
    if (state.phase !== 'countdown' || state.doubleOrNothing) return;
    wbAudio.unlock();
    state.doubleOrNothing = true;
    wbAudio.playCountdownWhistle(0.8);
    setStatus(t('wb.doubleArmedMsg'), 'suspense');
    updateHud();
  }

  // ==================== Round Lifecycle ====================
  function startMatch() {
    wbAudio.unlock();
    clearTimers();
    state.mode = modeSelect?.value && MODES[modeSelect.value] ? modeSelect.value : 'quick';
    const cfg = getModeConfig();
    state.matchSeq += 1;
    state.matchId = `wb_${Date.now()}_${state.matchSeq}`;
    state.round = 1;
    state.maxRounds = cfg.rounds;
    state.playerBalls = state.mode === 'chaos' ? 3 : 2;
    state.cupBonusCoins = 0;
    state.cupGauge = 0;
    state.cupCombo = 0;
    state.bombTier = computeBombTier(store.getState?.()?.wallet);
    buildSeats();
    startBtn.textContent = t('wb.restartBtn');
    beginLotteryPhase();
  }

  function beginLotteryPhase() {
    clearTimers();
    state.phase = 'lottery';
    state.bluffCalled = false;
    state.bluffSucceeded = false;
    state.doubleOrNothing = false;
    state.transferUsedThisRound = false;
    state.lastTickSec = 99;
    state.dropTimer = 0.25;

    // Build weighted lottery drum pool (Running Ball!)
    const pool = [];
    state.seats.forEach((seat, idx) => {
      if (!seat.alive) return;
      const count = Math.max(1, idx === 0 ? state.playerBalls : seat.balls);
      for (let i = 0; i < count; i++) pool.push(idx);
    });
    state.targetIdx = pool.length ? pool[Math.floor(Math.random() * pool.length)] : 0;

    // Assign hidden bluff trait to an AI member
    const aiIndices = state.seats.map((s, i) => (i > 0 && s.alive ? i : -1)).filter((i) => i >= 0);
    state.bluffSeatIdx = aiIndices.length ? aiIndices[Math.floor(Math.random() * aiIndices.length)] : 1;
    state.bluffTrait = BLUFF_TRAITS[Math.floor(Math.random() * BLUFF_TRAITS.length)];

    // Animated lottery drum overlay
    if (lotteryOverlay && lotteryBallsEl) {
      lotteryBallsEl.innerHTML = '';
      pool.slice(0, 12).forEach((seatIdx, i) => {
        const s = state.seats[seatIdx];
        const ball = document.createElement('span');
        ball.className = 'wb-lottery-ball';
        ball.style.background = s?.hex || '#38bdf8';
        ball.style.animationDelay = `${i * 0.04}s`;
        ball.textContent = seatIdx === 0 ? t('fc.youLabel') : (s?.key ? t(s.key).slice(0, 2) : '?');
        lotteryBallsEl.appendChild(ball);
      });
      lotteryOverlay.hidden = false;
    }

    wbAudio.playLotteryRattle();
    const targetSeat = state.seats[state.targetIdx];
    const targetName = state.targetIdx === 0 ? t('fc.youLabel') : t(targetSeat?.key || 'member.challenger');
    setStatus(t('wb.promptLottery'), 'suspense');
    updateHud();

    schedule(() => {
      if (lotteryOverlay) lotteryOverlay.hidden = true;
      if (state.phase !== 'lottery') return;
      beginCountdownPhase(targetName);
    }, 1050);
  }

  function beginCountdownPhase(targetName) {
    state.phase = 'countdown';
    const cfg = getModeConfig();
    state.countdownTotal = cfg.countdownMs / 1000;
    state.countdownLeft = state.countdownTotal;
    setStatus(t('wb.promptCountdown'), 'active');

    // Subtle telegraphed speech bubbles hinting which AI holds a bluff trait
    const aiEntries = state.seats.slice(1).filter((s) => s.alive).map((s) => {
      const idx = state.seats.indexOf(s);
      const isBluffer = idx === state.bluffSeatIdx;
      const cueKey = isBluffer ? `wb.cue.${state.bluffTrait}` : 'wb.cue.normal';
      return {
        name: t(s.key),
        hex: s.hex,
        text: t(cueKey),
        tone: isBluffer ? 'warn' : ''
      };
    });
    renderBubbles(aiEntries);
    updateHud();
  }

  function triggerDetonation() {
    if (state.phase !== 'countdown') return;
    state.phase = 'detonate';
    state.slowMoTimer = 0.28;
    state.camShake = 0.42 * state.bombTier.splashScale;

    const targetRig = avatarRigs[state.targetIdx];
    const targetX = targetRig ? targetRig.baseX : 0;
    spawnSplashBurst(targetX, 0.65, state.bombTier);
    wbAudio.playSplashBoom(state.bombTier.splashScale);
    haptic([55, 35, 95]);
    shakeEl(container, Math.round(12 * state.bombTier.splashScale), 360);

    if (state.targetIdx === 0) {
      triggerWetScreenPulse();
      // Overflow splash cracks & resets water cup gauge!
      if (state.cupGauge > 0) {
        state.cupGauge = 0;
        state.cupCombo = 0;
        wbAudio.playCupCrack();
      }
    }

    if (targetRig) targetRig.soaked = 1.0;

    const playerHit = state.targetIdx === 0;
    const hitName = playerHit ? t('fc.youLabel') : t(state.seats[state.targetIdx]?.key || 'member.challenger');
    const blastMsg = playerHit
      ? t('wb.playerSplashed', { tier: t(state.bombTier.key) })
      : t('wb.aiSplashed', { name: hitName, tier: t(state.bombTier.key) });
    setStatus('', playerHit ? 'danger' : 'win');
    app.showVarietyCaption?.(blastMsg, playerHit ? 'danger' : 'win');

    // In Survival mode, eliminate the splashed member
    if (state.mode === 'survival' && state.seats[state.targetIdx]) {
      state.seats[state.targetIdx].alive = false;
      renderNameplates();
    }

    // Pay bonus cup coins
    if (state.cupBonusCoins > 0) {
      const amt = Math.round(state.cupBonusCoins * (state.doubleOrNothing ? 2 : 1));
      store.applyTransaction?.({
        txKey: `${state.matchId}_r${state.round}_cup`,
        type: 'adjustment',
        gameId: 'waterbomb',
        delta: amt,
        reason: t('wb.cupBonusTx', { n: amt })
      });
      state.cupBonusCoins = 0;
    }

    updateHud();

    schedule(() => {
      if (state.phase !== 'detonate') return;
      if (playerHit) {
        state.currentStreak = 0;
        finishMatch(false, state.doubleOrNothing ? 'difficultLoss' : 'normalLoss', t('wb.detailLoss', { r: state.round }));
        return;
      }
      state.currentStreak += 1;
      if (state.currentStreak > state.bestStreak) {
        state.bestStreak = state.currentStreak;
        saveBestStreak(state.bestStreak);
      }
      if (state.round >= state.maxRounds) {
        const tier = state.doubleOrNothing || state.mode === 'chaos' ? 'specialWin' : (state.mode === 'survival' ? 'difficultWin' : 'normalWin');
        finishMatch(true, tier, t('wb.detailWin', { m: getModeConfig().baseMult.toFixed(1) }));
      } else {
        state.phase = 'between';
        state.round += 1;
        state.playerBalls += 1;
        if (state.seats[0]) state.seats[0].balls = state.playerBalls;
        updateHud();
        schedule(() => {
          if (state.phase === 'between') beginLotteryPhase();
        }, 1200);
      }
    }, 1450);
  }

  function finishMatch(won, tier, detail) {
    state.phase = 'ended';
    clearTimers();
    renderBubbles([]);
    startBtn.textContent = t('wb.playAgainBtn');
    const summary = won ? t('wb.winToast', { detail }) : t('wb.lossToast', { detail });
    setStatus(summary, won ? 'win' : 'danger');
    updateHud();

    app.recordGameOutcome?.({
      gameId: 'waterbomb',
      matchKey: state.matchId,
      outcome: won ? 'win' : 'loss',
      tier,
      detail
    });
  }

  // ==================== Animation Loop ====================
  function renderLoop(ts) {
    if (!state.active || contextLost) {
      state.rafId = null;
      return;
    }
    const rawDt = state.lastTs ? Math.min(0.05, Math.max(0.001, (ts - state.lastTs) / 1000)) : 0.016;
    state.lastTs = ts;

    // Brief slow-mo impact peak on water detonation
    let timeScale = 1.0;
    if (state.slowMoTimer > 0) {
      state.slowMoTimer = Math.max(0, state.slowMoTimer - rawDt);
      timeScale = 0.28;
    }
    const dt = rawDt * timeScale;
    state.elapsed += dt;

    // Countdown & ticking whistle
    if (state.phase === 'countdown') {
      state.countdownLeft = Math.max(0, state.countdownLeft - rawDt);
      const frac = Math.max(0, Math.min(1, state.countdownLeft / Math.max(0.1, state.countdownTotal)));
      if (timerFill) timerFill.style.transform = `scaleX(${frac.toFixed(3)})`;
      const wholeSec = Math.ceil(state.countdownLeft);
      if (wholeSec < state.lastTickSec && wholeSec >= 1) {
        state.lastTickSec = wholeSec;
        wbAudio.playCountdownWhistle(1 - frac);
      }
      if (transferBtn) {
        const canUse = !state.transferUsedThisRound && getTransferCardCount() > 0 && state.targetIdx === 0;
        transferBtn.classList.toggle('is-urgent', canUse && state.countdownLeft <= 1.6);
      }

      // Keyboard cup movement
      let move = 0;
      if (state.keys.a || state.keys.arrowleft) move -= 1;
      if (state.keys.d || state.keys.arrowright) move += 1;
      if (move !== 0) {
        state.cupX = Math.max(-2.7, Math.min(2.7, state.cupX + move * rawDt * 4.6));
      }

      // Water droplet spawn cadence
      state.dropTimer -= rawDt;
      if (state.dropTimer <= 0) {
        spawnDroplet();
        state.dropTimer = getModeConfig().dropInterval;
      }

      if (state.countdownLeft <= 0) {
        triggerDetonation();
      }
    }

    if (useWebGL && renderer && scene && camera) {
      // Animate caustics scrolling & pool ripples
      if (causticsTex) {
        causticsTex.offset.x = (state.elapsed * 0.06) % 1;
        causticsTex.offset.y = (state.elapsed * 0.04) % 1;
      }
      if (poolMesh && poolBasePos) {
        const pos = poolMesh.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const bx = poolBasePos[i * 3];
          const by = poolBasePos[i * 3 + 1];
          pos.setZ(i, Math.sin(bx * 0.7 + state.elapsed * 2.1) * 0.055 + Math.cos(by * 0.8 + state.elapsed * 1.7) * 0.045);
        }
        pos.needsUpdate = true;
      }

      // Animate hazard beacons
      if (beaconMatL && beaconMatR) {
        const blink = Math.sin(state.elapsed * 8) > 0;
        const urgent = state.phase === 'countdown' && state.countdownLeft < 1.8;
        beaconMatL.emissiveIntensity = urgent ? (blink ? 2.2 : 0.3) : (0.55 + Math.sin(state.elapsed * 3) * 0.35);
        beaconMatR.emissiveIntensity = urgent ? (!blink ? 2.2 : 0.3) : (0.55 + Math.cos(state.elapsed * 3) * 0.35);
      }

      // Swaying umbrellas & bunting flags
      umbrellas.forEach((u, i) => {
        u.rotation.z = (i === 0 ? 0.16 : -0.14) + Math.sin(state.elapsed * 1.2 + i * 2) * 0.035;
      });
      buntingFlags.forEach((f) => {
        f.mesh.rotation.x = Math.sin(state.elapsed * 3.8 + f.phase) * 0.22;
      });
      if (duckGroup) {
        duckGroup.position.y = -0.46 + Math.sin(state.elapsed * 2.2) * 0.05;
        duckGroup.rotation.z = Math.sin(state.elapsed * 1.7) * 0.09;
      }

      // Suspended water bomb slides smoothly toward target player & trembles near 0!
      if (bombGroup && bombMesh) {
        const targetX = state.phase === 'countdown' || state.phase === 'detonate'
          ? (SEAT_XS[state.targetIdx] || 0)
          : Math.sin(state.elapsed * 1.8) * 2.4;
        bombGroup.position.x += (targetX - bombGroup.position.x) * Math.min(1, rawDt * 6.5);
        const tremble = state.phase === 'countdown' && state.countdownLeft < 2.0 ? 0.08 : 0.02;
        bombGroup.position.y = 3.05 + Math.sin(state.elapsed * 3.2) * 0.08;
        bombMesh.rotation.z = Math.sin(state.elapsed * 28) * tremble;
        bombMesh.visible = state.phase !== 'detonate';
      }

      // Cup position & gauge water fill level
      if (cupGroup && cupWaterMesh) {
        cupGroup.position.x += (state.cupX - cupGroup.position.x) * Math.min(1, rawDt * 16);
        const fillH = Math.max(0.01, (state.cupGauge / 100) * 0.52);
        cupWaterMesh.position.y = -0.26 + fillH;
        cupWaterMesh.scale.setScalar(0.84 + (state.cupGauge / 100) * 0.22);
      }

      // Avatar procedural animations (splash on water bomb hit, stun when targeted, celebrate on win, bluffer jitter)
      for (let idx = 0; idx < avatarRigs.length; idx++) {
        const rig = avatarRigs[idx];
        const seat = state.seats[idx];
        const isTarget = (state.phase === 'countdown' || state.phase === 'lottery') && idx === state.targetIdx;
        const isBluffer = state.phase === 'countdown' && idx === state.bluffSeatIdx && !state.bluffCalled;
        rig.ringMat.color.setHex(isTarget ? 0xef4444 : (idx === 0 ? 0xfacc15 : 0x38bdf8));
        rig.ringMat.opacity = isTarget ? (0.65 + Math.sin(state.elapsed * 10) * 0.3) : (idx === 0 ? 0.85 : 0.22);
        if (rig.soaked > 0.01) {
          rig.soaked = Math.max(0, rig.soaked - rawDt * 0.32);
        }
        let animState = 'idle';
        if (rig.soaked > 0.01) {
          animState = 'splash';
        } else if (state.phase === 'ended' && seat?.alive) {
          animState = 'celebrate';
        } else if (isTarget) {
          animState = 'stun';
        }
        rig.char.setJitter(isBluffer ? 1.0 : 0);
        rig.char.update(rawDt, animState);
      }

      // Falling water catch droplets
      for (let i = fallingDrops.length - 1; i >= 0; i--) {
        const d = fallingDrops[i];
        d.y += d.vy * rawDt;
        d.mesh.position.y = d.y;

        // Check catch with cup!
        if (d.y <= 0.16 && d.y >= -0.45 && Math.abs(d.x - state.cupX) < 0.62) {
          if (d.isFakeout) {
            state.cupGauge = 0;
            state.cupCombo = 0;
            wbAudio.playCupCrack();
            haptic([50, 30]);
            setStatus(t('wb.cupBroken'), 'danger');
          } else {
            state.cupCombo += 1;
            state.cupGauge = Math.min(100, state.cupGauge + 18);
            const gain = 5 + Math.min(15, state.cupCombo * 2);
            state.cupBonusCoins += gain;
            wbAudio.playWaterPlink(state.cupCombo);
            if (state.cupGauge >= 100) {
              state.cupBonusCoins += 20;
              state.cupGauge = 0;
              setStatus(t('wb.cupFullBonus'), 'win');
            }
          }
          updateHud();
          scene.remove(d.mesh);
          d.mesh.geometry.dispose();
          d.mesh.material.dispose();
          fallingDrops.splice(i, 1);
          continue;
        }
        if (d.y < -0.75) {
          scene.remove(d.mesh);
          d.mesh.geometry.dispose();
          d.mesh.material.dispose();
          fallingDrops.splice(i, 1);
        }
      }

      // Splash dome animation
      if (splashDome && splashDomeLife > 0) {
        splashDomeLife = Math.max(0, splashDomeLife - rawDt * 1.65);
        const s = 0.4 + (1 - splashDomeLife) * 3.2 * state.bombTier.splashScale;
        splashDome.scale.set(s, s * 0.72, s);
        splashDome.material.opacity = splashDomeLife * 0.72;
        if (splashDomeLife <= 0) splashDome.visible = false;
      }

      // Expanding rings
      for (let i = splashRings.length - 1; i >= 0; i--) {
        const r = splashRings[i];
        r.life -= rawDt * 1.1;
        if (r.life <= 0) {
          scene.remove(r.mesh);
          r.mesh.geometry.dispose();
          r.mesh.material.dispose();
          splashRings.splice(i, 1);
          continue;
        }
        r.mesh.scale.setScalar(1 + (1 - r.life) * r.scaleMul);
        r.mesh.material.opacity = Math.max(0, r.life * 0.85);
      }

      // Expanding puddle decals
      puddleDecals.forEach((p) => {
        const cur = p.mesh.scale.x;
        const next = cur + (p.targetScale - cur) * Math.min(1, rawDt * 5);
        p.mesh.scale.set(next, next * 0.72, 1);
      });

      // Splash droplet particles
      for (let i = splashParticles.length - 1; i >= 0; i--) {
        const p = splashParticles[i];
        p.life -= dt;
        if (p.life <= 0) {
          scene.remove(p.mesh);
          p.mesh.material.dispose();
          splashParticles.splice(i, 1);
          continue;
        }
        p.vy -= 11.2 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
      }

      // Rising foam mist
      for (let i = mistParticles.length - 1; i >= 0; i--) {
        const m = mistParticles[i];
        m.life -= dt;
        if (m.life <= 0) {
          scene.remove(m.mesh);
          m.mesh.geometry.dispose();
          m.mesh.material.dispose();
          mistParticles.splice(i, 1);
          continue;
        }
        m.mesh.position.x += m.vx * dt;
        m.mesh.position.y += m.vy * dt;
        m.mesh.position.z += m.vz * dt;
        m.mesh.scale.addScalar(dt * 0.65);
        m.mesh.material.opacity = Math.max(0, m.life * 0.42);
      }

      // Camera shake decay
      if (state.camShake > 0.005) {
        state.camShake = Math.max(0, state.camShake - rawDt * 1.1);
        camera.position.set(
          baseCamPos.x + (Math.random() - 0.5) * state.camShake,
          baseCamPos.y + (Math.random() - 0.5) * state.camShake * 0.7,
          baseCamPos.z
        );
      } else if (!camOrbit?.isModified?.()) {
        camera.position.copy(baseCamPos);
      }

      camOrbit?.update(rawDt);
      renderer.render(scene, camera);
      updateNameplatePositions();
    }

    state.rafId = requestAnimationFrame(renderLoop);
  }

  function startLoop() {
    if (state.rafId) return;
    state.active = true;
    state.lastTs = 0;
    state.rafId = requestAnimationFrame(renderLoop);
  }

  function stopLoop() {
    state.active = false;
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  // ==================== Input Listeners ====================
  function updateCupFromPointer(clientX) {
    const rect = container.getBoundingClientRect();
    if (!rect.width) return;
    const nx = (clientX - rect.left) / rect.width;
    state.cupX = Math.max(-2.7, Math.min(2.7, (nx - 0.5) * 6.4));
  }

  const onPointerDown = (e) => {
    wbAudio.unlock();
    state.draggingCup = true;
    updateCupFromPointer(e.clientX);
  };
  const onPointerMove = (e) => {
    if (!state.draggingCup) return;
    updateCupFromPointer(e.clientX);
  };
  const onPointerUp = () => { state.draggingCup = false; };
  const onKeyDown = (e) => {
    if (!state.active) return;
    const k = String(e.key || '').toLowerCase();
    state.keys[k] = true;
    if ((k === ' ' || k === 'enter') && state.phase === 'idle') {
      e.preventDefault();
      startMatch();
    }
  };
  const onKeyUp = (e) => {
    state.keys[String(e.key || '').toLowerCase()] = false;
  };

  container.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  startBtn.addEventListener('click', startMatch);
  bluffBtn?.addEventListener('click', callBluff);
  transferBtn?.addEventListener('click', useTransferCardAction);
  buyCardBtn?.addEventListener('click', buyTransferCardAction);
  doubleBtn?.addEventListener('click', armDoubleOrNothing);
  modeSelect?.addEventListener('change', () => {
    if (modeSelect.value && MODES[modeSelect.value]) {
      state.mode = modeSelect.value;
      state.maxRounds = MODES[state.mode].rounds;
      updateHud();
    }
  });

  // ==================== First-Time 3-Card Quick Guide ====================
  const WB_GUIDE_KEY = 'rm_wb_guide_seen_v1';
  const tabHostEl = document.getElementById('tab-waterbomb') || container.parentElement;
  let guideTriggerBtn = null;
  let guideModalEl = null;

  function renderGuideContent() {
    if (!guideModalEl) return;
    guideModalEl.innerHTML = `
      <div class="wb-guide-card" role="dialog" aria-modal="true">
        <h3>${t('wb.guideTitle')}</h3>
        <div class="wb-guide-steps">
          <div class="wb-guide-step"><strong>${t('wb.guideStep1Title')}</strong><span>${t('wb.guideStep1Body')}</span></div>
          <div class="wb-guide-step"><strong>${t('wb.guideStep2Title')}</strong><span>${t('wb.guideStep2Body')}</span></div>
          <div class="wb-guide-step"><strong>${t('wb.guideStep3Title')}</strong><span>${t('wb.guideStep3Body')}</span></div>
        </div>
        <button type="button" class="btn-3d btn-gold" data-wb-guide-ok="1" style="width:100%; min-height:44px;">${t('wb.guideGotIt')}</button>
      </div>
    `;
    const okBtn = guideModalEl.querySelector('[data-wb-guide-ok]');
    if (okBtn) okBtn.addEventListener('click', closeGuide);
  }

  function closeGuide() {
    if (!guideModalEl) return;
    guideModalEl.hidden = true;
    try { localStorage.setItem(WB_GUIDE_KEY, '1'); } catch {}
    window.__rmSyncModalOpenState?.();
  }

  function openGuide() {
    if (!guideModalEl) {
      guideModalEl = document.createElement('div');
      guideModalEl.className = 'wb-guide-modal hub-modal-backdrop';
      guideModalEl.addEventListener('click', (e) => {
        if (e.target === guideModalEl) closeGuide();
      });
      document.body.appendChild(guideModalEl);
    }
    renderGuideContent();
    guideModalEl.hidden = false;
    window.__rmSyncModalOpenState?.();
  }

  if (tabHostEl) {
    guideTriggerBtn = document.createElement('button');
    guideTriggerBtn.type = 'button';
    guideTriggerBtn.className = 'wb-guide-trigger';
    guideTriggerBtn.textContent = 'i';
    guideTriggerBtn.setAttribute('aria-label', t('wb.guideBtn'));
    guideTriggerBtn.setAttribute('title', t('wb.guideBtn'));
    guideTriggerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openGuide();
    });
    tabHostEl.appendChild(guideTriggerBtn);
  }

  const unsubLang = onLangChange(() => {
    startBtn.textContent = state.phase === 'ended' ? t('wb.playAgainBtn') : (state.phase === 'idle' ? t('wb.startBtn') : t('wb.restartBtn'));
    if (state.phase === 'idle') setStatus(t('wb.readyHint'), 'normal');
    if (guideTriggerBtn) {
      guideTriggerBtn.setAttribute('aria-label', t('wb.guideBtn'));
      guideTriggerBtn.setAttribute('title', t('wb.guideBtn'));
    }
    if (guideModalEl && !guideModalEl.hidden) renderGuideContent();
    renderNameplates();
    updateHud();
  });

  init3DStage();
  buildSeats();
  setStatus(t('wb.readyHint'), 'normal');
  updateHud();
  try {
    if (!localStorage.getItem(WB_GUIDE_KEY)) openGuide();
  } catch {}

  function pause() {
    stopLoop();
    clearTimers();
    wbAudio.stopAll();
    if (lotteryOverlay) lotteryOverlay.hidden = true;
    if (guideModalEl && !guideModalEl.hidden) closeGuide();
  }

  function cleanup() {
    pause();
    container.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    detachContext?.();
    detachContext = null;
    stopResizeObserver?.disconnect?.();
    camOrbit?.destroy?.();
    camOrbit = null;
    guideTriggerBtn?.remove?.();
    guideTriggerBtn = null;
    guideModalEl?.remove?.();
    guideModalEl = null;
    if (typeof stopResizeObserver === 'function') stopResizeObserver();
    unsubscribeQuality?.();
    unsubLang?.();
    avatarRigs.forEach((rig) => rig.char?.dispose?.());
    disposeSceneOnly(scene);
    renderer?.dispose?.();
  }

  return {
    onResume() {
      startLoop();
      updateHud();
    },
    onPause: pause,
    onModeChange() {
      updateHud();
    },
    destroy: cleanup
  };
}
