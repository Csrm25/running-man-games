// Running Man Games — 12th Mini-Game: Water Bomb (waterbomb3d.js)
// Low-poly bright outdoor festival/poolside 3D arena with suspended water-bomb rigs above 4 slots,
// plus 5 signature Running Man twists:
// 1) Running Ball Lottery drum draw (performance/risk adds name balls)
// 2) Midwinter Water Cup Catch & Cup-Break Reset (catch blue/gold drops, avoid red fakeout/overflow)
// 3) Secret Rule / Hidden Bluff (Decoy / Spy / Reverse AI with visual cues & one-tap Call Bluff)
// 4) Penalty Transfer Card in final 1.5s countdown window (redirect to AI or Double-or-Nothing)
// 5) PD Debt-Escalated Bomb Tier (unlimited negative R-coin debt; no caps; -500 triggers Top Debtor tier)

import * as THREE from '../vendor/three.module.js?v=20261229a';
import { observeViewport3D, fitFixedCamera } from './viewport3d.js?v=20261229a';
import { sound } from './audio.js?v=20261229a';
import { shakeEl, hitstop, haptic } from './juice.js?v=20261229a';
import { t, onLangChange } from './i18n.js?v=20261229a';
import { store } from './store.js?v=20261229a';

const AI_ROSTER = [
  { id: 'jaesuk',   key: 'member.jaesuk',   avatar: '🦗', color: 0x22c55e, style: 'smart' },
  { id: 'kwangsoo', key: 'member.kwangsoo', avatar: '🦒', color: 0xf59e0b, style: 'unlucky' },
  { id: 'jihyo',    key: 'member.jihyo',    avatar: '🃏', color: 0xf43f5e, style: 'lucky' },
  { id: 'jongkook', key: 'member.jongkook', avatar: '💪', color: 0x3b82f6, style: 'confident' },
  { id: 'haha',     key: 'member.haha',     avatar: '🐧', color: 0xa855f7, style: 'bluffer' },
  { id: 'sukjin',   key: 'member.sukjin',   avatar: '👃', color: 0x14b8a6, style: 'unlucky' },
  { id: 'somin',    key: 'member.somin',    avatar: '🐸', color: 0xec4899, style: 'chaotic' }
];

const BLUFF_TRAITS = [
  { id: 'decoy',   color: 0xf59e0b, hex: '#f59e0b', cueIcon: '💦', nameKey: 'wb.trait.decoy',   clueKey: 'wb.clue.decoy' },
  { id: 'spy',     color: 0xa855f7, hex: '#a855f7', cueIcon: '👁️', nameKey: 'wb.trait.spy',     clueKey: 'wb.clue.spy' },
  { id: 'reverse', color: 0x10b981, hex: '#10b981', cueIcon: '🔄', nameKey: 'wb.trait.reverse', clueKey: 'wb.clue.reverse' }
];

const SLOT_XS = [-3.15, -1.05, 1.05, 3.15];
const SLOT_ACCENTS = [0xfacc15, 0x38bdf8, 0xf97316, 0xec4899];
const MAX_ROUNDS = 3;
const CATCH_PHASE_MS = 6500;
const BLUFF_PHASE_MS = 4800;
const LOTTERY_PHASE_MS = 2300;
const COUNTDOWN_MS = 1650;
const TRANSFER_WINDOW_MS = 1500;
const TRANSFER_COST = 30;
const CUP_MAX_GAUGE = 5;
const CUP_MULTS = [1.0, 1.2, 1.5, 1.8, 2.2, 2.6];
const BEST_STORAGE_KEY = 'rm_wb_best_score_v1';

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffleArray(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function colorHex(num) {
  return '#' + (Number(num) || 0).toString(16).padStart(6, '0');
}

function getDebtBombTier() {
  let wallet = { balance: 0, pdDebt: 0 };
  try {
    const st = store.getState();
    if (st && st.wallet) wallet = st.wallet;
  } catch {
    // ignore store read issues
  }
  const balance = Number(wallet.balance) || 0;
  const pdDebt = Number(wallet.pdDebt) || 0;
  const negBalance = balance < 0 ? Math.abs(balance) : 0;
  const effectiveDebt = Math.max(pdDebt, negBalance);

  // Unlimited negative R-coin debt supported with zero caps;
  // -500 / 500 debt strictly triggers the Top Debtor mega tsunami tier!
  if (effectiveDebt >= 500) {
    const extraScale = Math.min(0.32, Math.log10(Math.max(1, effectiveDebt / 500)) * 0.16);
    return {
      tier: 3,
      id: 'tsunami',
      nameKey: 'wb.tier.tsunami',
      icon: '🌊',
      scale: 1.58 + extraScale,
      splashCount: 92,
      ringCount: 3,
      shake: 0.44,
      hasCream: true,
      hasSiren: true,
      bodyColor: 0xdc2626,
      bandColor: 0x38bdf8,
      effectiveDebt,
      balance,
      pdDebt,
      isTopDebtor: true
    };
  }
  if (effectiveDebt >= 250) {
    return {
      tier: 2,
      id: 'standard',
      nameKey: 'wb.tier.standard',
      icon: '💣',
      scale: 1.28,
      splashCount: 64,
      ringCount: 2,
      shake: 0.30,
      hasCream: false,
      hasSiren: false,
      bodyColor: 0x0284c7,
      bandColor: 0xfacc15,
      effectiveDebt,
      balance,
      pdDebt,
      isTopDebtor: false
    };
  }
  if (effectiveDebt > 0) {
    return {
      tier: 1,
      id: 'cream',
      nameKey: 'wb.tier.cream',
      icon: '🧁',
      scale: 1.06,
      splashCount: 46,
      ringCount: 2,
      shake: 0.22,
      hasCream: true,
      hasSiren: false,
      bodyColor: 0x0ea5e9,
      bandColor: 0xfffbeb,
      effectiveDebt,
      balance,
      pdDebt,
      isTopDebtor: false
    };
  }
  return {
    tier: 0,
    id: 'balloon',
    nameKey: 'wb.tier.balloon',
    icon: '🎈',
    scale: 0.86,
    splashCount: 30,
    ringCount: 1,
    shake: 0.16,
    hasCream: false,
    hasSiren: false,
    bodyColor: 0x38bdf8,
    bandColor: 0xe0f2fe,
    effectiveDebt,
    balance,
    pdDebt,
    isTopDebtor: false
  };
}

function makeTileFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, 0, 512, 512);
  const step = 64;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const alt = ((x / step) + (y / step)) % 2 === 0;
      ctx.fillStyle = alt ? '#e0f2fe' : '#bae6fd';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(x + 4, y + 4, step - 8, 8);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

function makeBadgeTexture(text, bgHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  const rx = 8, ry = 8, rw = 112, rh = 112, rad = 24;
  ctx.beginPath();
  ctx.moveTo(rx + rad, ry);
  ctx.lineTo(rx + rw - rad, ry);
  ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
  ctx.lineTo(rx + rw, ry + rh - rad);
  ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
  ctx.lineTo(rx + rad, ry + rh);
  ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
  ctx.lineTo(rx, ry + rad);
  ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 66px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function initWaterBomb3D(app = {}) {
  const container = document.getElementById('wb-3d-container');
  const startBtn = document.getElementById('wb-start-btn');
  const riskBtn = document.getElementById('wb-risk-btn');
  const roundBadge = document.getElementById('wb-round-badge');
  const cupBadge = document.getElementById('wb-cup-badge');
  const multBadge = document.getElementById('wb-mult-badge');
  const tierBadge = document.getElementById('wb-tier-badge');
  const cardBadge = document.getElementById('wb-card-badge');
  const timerFill = document.getElementById('wb-timer-fill');
  const statusEl = document.getElementById('wb-status-pill');
  const bubblesEl = document.getElementById('wb-ai-bubbles');
  const lotteryOverlay = document.getElementById('wb-lottery-overlay');
  const lotteryDrumEl = document.getElementById('wb-lottery-drum');
  const lotteryLabelEl = document.getElementById('wb-lottery-label');
  const bluffBar = document.getElementById('wb-bluff-bar');
  const bluffTargetsEl = document.getElementById('wb-bluff-targets');
  const bluffSkipBtn = document.getElementById('wb-bluff-skip');
  const transferBar = document.getElementById('wb-transfer-bar');
  const transferTimerEl = document.getElementById('wb-transfer-timer');
  const transferTargetsEl = document.getElementById('wb-transfer-targets');
  const doubleBtn = document.getElementById('wb-double-btn');
  const cupControlsEl = document.getElementById('wb-cup-controls');
  const moveLeftBtn = document.getElementById('wb-move-left');
  const moveRightBtn = document.getElementById('wb-move-right');

  if (!container || !startBtn) {
    return { onPause() {}, pause() {}, onResume() {}, onModeChange() {}, cleanup() {}, destroy() {} };
  }

  // ==================== 1. State ====================
  const state = {
    matchSeq: 0,
    matchId: '',
    phase: 'idle', // 'idle' | 'catch' | 'bluff' | 'lottery' | 'countdown' | 'detonate' | 'ended'
    round: 1,
    maxRounds: MAX_ROUNDS,
    highRiskMode: false,
    cupGauge: 0,
    cupStreak: 0,
    totalCaught: 0,
    cupCracks: 0,
    matchBonusCoins: 0,
    bestScore: 0,
    transferCards: 0,
    transferUsedThisRound: false,
    doubleUsedThisRound: false,
    doubleArmed: false,
    bluffCalledThisRound: false,
    bluffCorrectCount: 0,
    bluffReflectTarget: -1,
    secretSeatIdx: -1,
    secretTrait: null,
    targetSeatIdx: -1,
    phaseStart: 0,
    phaseDuration: 0,
    phaseDeadline: 0,
    countdownStart: 0,
    countdownDeadline: 0,
    cupX: 0,
    cupTargetX: 0,
    cupVelX: 0,
    pointerDragging: false,
    keysDown: { left: false, right: false },
    dropSpawnAccum: 0,
    seats: [],
    debtTier: getDebtBombTier(),
    timers: [],
    rafId: null,
    active: false,
    disposed: false,
    lastTs: 0,
    elapsed: 0,
    camShake: 0,
    lastStatusKey: 'wb.readyHint',
    lastStatusVars: {},
    lastStatusTone: 'normal'
  };

  function loadBestScore() {
    try {
      return Math.max(0, Number(localStorage.getItem(BEST_STORAGE_KEY)) || 0);
    } catch {
      return 0;
    }
  }

  function saveBestScore(v) {
    try {
      localStorage.setItem(BEST_STORAGE_KEY, String(Math.max(0, Math.floor(v))));
    } catch {
      // ignore storage errors
    }
  }

  state.bestScore = loadBestScore();

  function clearTimers() {
    while (state.timers.length) clearTimeout(state.timers.pop());
  }

  function schedule(fn, ms) {
    const id = setTimeout(() => {
      if (state.disposed) return;
      fn();
    }, ms);
    state.timers.push(id);
    return id;
  }

  function getCupMultiplier() {
    const base = CUP_MULTS[Math.min(state.cupGauge, CUP_MULTS.length - 1)] || 1.0;
    return state.highRiskMode ? Number((base * 1.25).toFixed(2)) : base;
  }

  // ==================== 2. Three.js Outdoor Festival Arena ====================
  let renderer = null;
  let scene = null;
  let camera = null;
  let stopResizeObserver = null;
  let useWebGL = true;
  let cupGroup = null;
  let cupWaterMesh = null;
  let cupCrackFlash = 0;
  let drumGroup3D = null;
  let drumBalls3D = [];
  let buntingGroup = null;
  const slotRigs = [];
  const fallingDrops = [];
  const splashParticles = [];
  const splashRings = [];
  const baseCamPos = new THREE.Vector3(0, 2.75, 8.2);
  const projVec = new THREE.Vector3();

  // Shared reusable geometries for particles/droplets
  let sharedDropGeo = null;
  let sharedSpikeGeo = null;
  let sharedStarGeo = null;
  let sharedSplashGeo = null;

  function disposeObjectTree(obj) {
    if (!obj) return;
    obj.traverse((child) => {
      if (child.geometry && typeof child.geometry.dispose === 'function') {
        child.geometry.dispose();
      }
      if (child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => {
            if (m && m.map && typeof m.map.dispose === 'function') m.map.dispose();
            if (m && typeof m.dispose === 'function') m.dispose();
          });
        } else {
          if (child.material.map && typeof child.material.map.dispose === 'function') {
            child.material.map.dispose();
          }
          if (typeof child.material.dispose === 'function') child.material.dispose();
        }
      }
    });
  }

  function clearDroplets() {
    while (fallingDrops.length) {
      const d = fallingDrops.pop();
      if (scene && d.mesh) scene.remove(d.mesh);
      if (d.mesh && d.mesh.material && typeof d.mesh.material.dispose === 'function') {
        d.mesh.material.dispose();
      }
    }
  }

  function clearSplashVfx() {
    while (splashParticles.length) {
      const p = splashParticles.pop();
      if (scene && p.mesh) scene.remove(p.mesh);
      if (p.mesh && p.mesh.material) p.mesh.material.dispose();
    }
    while (splashRings.length) {
      const r = splashRings.pop();
      if (scene && r.mesh) scene.remove(r.mesh);
      if (r.mesh && r.mesh.geometry) r.mesh.geometry.dispose();
      if (r.mesh && r.mesh.material) r.mesh.material.dispose();
    }
  }

  function createSplashRing(x, z, colorHexNum, delayScale) {
    if (!scene) return;
    const geo = new THREE.RingGeometry(0.22, 0.42, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHexNum || 0xe0f2fe,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, -0.52, z);
    scene.add(mesh);
    splashRings.push({ mesh, life: 1.0, maxLife: 1.0, expandRate: delayScale || 4.2 });
  }

  function spawnWaterBlastVfx(x, y, z, tierCfg) {
    if (!scene) return;
    const count = tierCfg ? tierCfg.splashCount : 42;
    const rings = tierCfg ? tierCfg.ringCount : 2;
    for (let r = 0; r < rings; r++) {
      createSplashRing(x, z, r % 2 === 0 ? 0x7dd3fc : 0xffffff, 3.6 + r * 1.9);
    }
    for (let i = 0; i < count; i++) {
      const isCream = tierCfg && tierCfg.hasCream && i % 3 === 1;
      const isTsunamiAccent = tierCfg && tierCfg.tier >= 3 && i % 5 === 0;
      const col = isCream ? 0xfffbeb : isTsunamiAccent ? 0x0284c7 : (i % 2 === 0 ? 0x38bdf8 : 0xe0f2fe);
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: isCream ? 0xfef3c7 : 0x0ea5e9,
        emissiveIntensity: isCream ? 0.12 : 0.28,
        roughness: isCream ? 0.65 : 0.14,
        transparent: true,
        opacity: 0.96
      });
      const mesh = new THREE.Mesh(sharedSplashGeo, mat);
      const angle = Math.random() * Math.PI * 2;
      const spread = (tierCfg && tierCfg.tier >= 3 ? 1.5 : 1.0) + Math.random() * (tierCfg && tierCfg.tier >= 3 ? 3.8 : 2.6);
      mesh.position.set(x + Math.cos(angle) * 0.25, y, z + Math.sin(angle) * 0.25);
      const sc = (isCream ? 0.95 : 0.55) + Math.random() * (tierCfg && tierCfg.tier >= 3 ? 1.45 : 0.95);
      mesh.scale.setScalar(sc);
      scene.add(mesh);
      splashParticles.push({
        mesh,
        vx: Math.cos(angle) * spread,
        vy: 1.6 + Math.random() * (tierCfg && tierCfg.tier >= 3 ? 5.2 : 3.6),
        vz: Math.sin(angle) * spread,
        life: 0.85 + Math.random() * 0.55,
        maxLife: 1.35
      });
    }
  }

  function buildSlotRig(slotIdx, xPos, accentColor, badgeText) {
    const root = new THREE.Group();
    root.position.set(xPos, 0, -0.35);

    // Wet circular festival podium pad
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.76, 0.16, 18),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.24, metalness: 0.35 })
    );
    pad.position.set(0, -0.48, 0);
    root.add(pad);

    const ringMat = new THREE.MeshBasicMaterial({ color: accentColor });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.048, 8, 28), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, -0.40, 0);
    root.add(ring);

    // Subtle hidden-bluff aura ring (only visible on the secret AI during bluff cues)
    const cueRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0
    });
    const cueRing = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.055, 8, 28), cueRingMat);
    cueRing.rotation.x = Math.PI / 2;
    cueRing.position.set(0, -0.34, 0);
    root.add(cueRing);

    // Target lock-on laser ring under targeted player
    const targetRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0
    });
    const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.76, 0.96, 28), targetRingMat);
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.position.set(0, -0.39, 0);
    root.add(targetRing);

    // Low-poly RM Avatar standing on podium
    const avatarGroup = new THREE.Group();
    avatarGroup.position.set(0, -0.38, 0);
    root.add(avatarGroup);

    const torsoMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45, flatShading: true });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.42, 6, 12), torsoMat);
    torso.position.set(0, 0.46, 0);
    avatarGroup.add(torso);

    const badgeTex = makeBadgeTexture(badgeText, '#0f172a');
    const badge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.30, 0.30),
      new THREE.MeshBasicMaterial({ map: badgeTex })
    );
    badge.position.set(0, 0.50, 0.34);
    avatarGroup.add(badge);

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffdfc4, roughness: 0.52, flatShading: true });
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.37, 1), skinMat);
    head.position.set(0, 1.08, 0);
    avatarGroup.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.46),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, flatShading: true })
    );
    hair.position.set(0, 1.13, -0.02);
    avatarGroup.add(hair);

    const headbandMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.25,
      roughness: 0.35
    });
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 22), headbandMat);
    headband.rotation.x = Math.PI / 2 - 0.12;
    headband.position.set(0, 1.24, 0.01);
    avatarGroup.add(headband);

    const eyeGeo = new THREE.SphereGeometry(0.048, 8, 8);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.12, 1.10, 0.33);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.12, 1.10, 0.33);
    avatarGroup.add(eyeL, eyeR);

    const armGeo = new THREE.CapsuleGeometry(0.085, 0.26, 6, 10);
    const leftArm = new THREE.Mesh(armGeo, skinMat);
    leftArm.position.set(-0.41, 0.52, 0.04);
    leftArm.rotation.z = 0.42;
    const rightArm = new THREE.Mesh(armGeo, skinMat);
    rightArm.position.set(0.41, 0.52, 0.04);
    rightArm.rotation.z = -0.42;
    avatarGroup.add(leftArm, rightArm);

    // Overhead cable & oversized suspended Water-Bomb rig
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 1.5, 6),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.28 })
    );
    cable.position.set(0, 3.05, 0);
    root.add(cable);

    const bombGroup = new THREE.Group();
    bombGroup.position.set(0, 2.38, 0);
    root.add(bombGroup);

    const bombBodyMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.22,
      roughness: 0.16,
      metalness: 0.18,
      flatShading: true
    });
    const bombSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(0.44, 1), bombBodyMat);
    bombSphere.scale.set(1.0, 1.14, 1.0);
    bombGroup.add(bombSphere);

    const bombBandMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.28,
      metalness: 0.25
    });
    const bombBand = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.065, 8, 22), bombBandMat);
    bombBand.rotation.x = Math.PI / 2;
    bombGroup.add(bombBand);

    // Cream canister collar (shown on Tier 1 Cream+Water & Tier 3 Tsunami)
    const creamRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.095, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.62, flatShading: true })
    );
    creamRing.rotation.x = Math.PI / 2;
    creamRing.position.set(0, -0.34, 0);
    creamRing.visible = false;
    bombGroup.add(creamRing);

    // Top nozzle / tie-knot + Tier 3 Siren Beacon
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.17, 0.22, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.3 })
    );
    nozzle.position.set(0, 0.52, 0);
    bombGroup.add(nozzle);

    const sirenMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.85,
      roughness: 0.2
    });
    const sirenBulb = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 8), sirenMat);
    sirenBulb.position.set(0, 0.68, 0);
    sirenBulb.visible = false;
    bombGroup.add(sirenBulb);

    scene.add(root);

    return {
      slotIdx,
      baseX: xPos,
      root,
      avatarGroup,
      torsoMat,
      headbandMat,
      ringMat,
      cueRing,
      cueRingMat,
      targetRing,
      targetRingMat,
      leftArm,
      rightArm,
      cable,
      bombGroup,
      bombBodyMat,
      bombBandMat,
      creamRing,
      sirenBulb,
      sirenMat,
      bombBaseY: 2.38,
      bombDropY: 2.38,
      soaked: false,
      soakTimer: 0,
      bombBurst: false
    };
  }

  function applyDebtTierToBombs() {
    state.debtTier = getDebtBombTier();
    const cfg = state.debtTier;
    for (let i = 0; i < slotRigs.length; i++) {
      const rig = slotRigs[i];
      if (!rig) continue;
      const sc = i === 0 ? cfg.scale : Math.max(0.86, cfg.scale * 0.92);
      rig.bombGroup.scale.setScalar(sc);
      rig.bombBodyMat.color.setHex(cfg.bodyColor);
      rig.bombBandMat.color.setHex(cfg.bandColor);
      rig.creamRing.visible = Boolean(cfg.hasCream);
      rig.sirenBulb.visible = Boolean(cfg.hasSiren);
    }
  }

  function buildCupRig() {
    cupGroup = new THREE.Group();
    cupGroup.position.set(0, -0.34, 2.05);

    // Translucent low-poly midwinter festival cup
    const cupMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.16,
      metalness: 0.12,
      transparent: true,
      opacity: 0.82
    });
    const cupWall = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, 0.62, 16, 1, true), cupMat);
    cupWall.position.y = 0.31;
    cupGroup.add(cupWall);

    const cupBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.35, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 })
    );
    cupBase.position.y = 0.04;
    cupGroup.add(cupBase);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.04, 8, 22),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.35, roughness: 0.25 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.62;
    cupGroup.add(rim);

    // Inner rising blue water level
    cupWaterMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.40, 0.31, 0.50, 14),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.35,
        roughness: 0.1,
        transparent: true,
        opacity: 0.88
      })
    );
    cupWaterMesh.position.y = 0.10;
    cupWaterMesh.scale.set(1, 0.05, 1);
    cupGroup.add(cupWaterMesh);

    scene.add(cupGroup);
  }

  function buildLotteryDrum3D() {
    drumGroup3D = new THREE.Group();
    drumGroup3D.position.set(0, 0.95, 1.35);
    drumGroup3D.visible = false;

    const glassCage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 1.25, 18),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        roughness: 0.12,
        metalness: 0.2,
        transparent: true,
        opacity: 0.42
      })
    );
    glassCage.rotation.z = Math.PI / 2;
    drumGroup3D.add(glassCage);

    const rimL = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.055, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.65, roughness: 0.25 })
    );
    rimL.rotation.y = Math.PI / 2;
    rimL.position.x = -0.62;
    const rimR = rimL.clone();
    rimR.position.x = 0.62;
    drumGroup3D.add(rimL, rimR);

    drumBalls3D = [];
    const bGeo = new THREE.SphereGeometry(0.13, 10, 10);
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: SLOT_ACCENTS[i % 4],
        emissive: SLOT_ACCENTS[i % 4],
        emissiveIntensity: 0.22,
        roughness: 0.28
      });
      const b = new THREE.Mesh(bGeo, mat);
      const a = (i / 12) * Math.PI * 2;
      b.position.set((Math.random() - 0.5) * 0.85, Math.sin(a) * 0.42, Math.cos(a) * 0.42);
      b.userData = { angle: a, rad: 0.28 + (i % 3) * 0.13, xOff: b.position.x };
      drumGroup3D.add(b);
      drumBalls3D.push(b);
    }

    scene.add(drumGroup3D);
  }

  function init3DStage() {
    try {
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 90);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true
      });
      renderer.setClearColor(0x000000, 0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      sharedDropGeo = new THREE.IcosahedronGeometry(0.18, 1);
      sharedSpikeGeo = new THREE.OctahedronGeometry(0.21, 0);
      sharedStarGeo = new THREE.DodecahedronGeometry(0.20, 0);
      sharedSplashGeo = new THREE.SphereGeometry(0.11, 7, 7);

      // Bright sunny outdoor summer/festival lighting
      const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x0284c7, 1.85);
      scene.add(hemi);

      const sun = new THREE.DirectionalLight(0xfffbeb, 2.05);
      sun.position.set(5.2, 9.5, 6.2);
      scene.add(sun);

      const bounce = new THREE.DirectionalLight(0x7dd3fc, 1.15);
      bounce.position.set(-4.5, 2.8, -3.5);
      scene.add(bounce);

      // Reflective wet festival floor
      const tileTex = makeTileFloorTexture();
      const wetFloor = new THREE.Mesh(
        new THREE.BoxGeometry(12.2, 0.44, 6.8),
        new THREE.MeshStandardMaterial({
          map: tileTex,
          roughness: 0.11,
          metalness: 0.34
        })
      );
      wetFloor.position.set(0, -0.78, 0.45);
      scene.add(wetFloor);

      // Sparkling poolside water behind stage
      const poolBackdrop = new THREE.Mesh(
        new THREE.PlaneGeometry(22, 9),
        new THREE.MeshStandardMaterial({
          color: 0x0ea5e9,
          emissive: 0x0284c7,
          emissiveIntensity: 0.34,
          roughness: 0.08,
          metalness: 0.25,
          transparent: true,
          opacity: 0.92
        })
      );
      poolBackdrop.rotation.x = -Math.PI / 2;
      poolBackdrop.position.set(0, -0.64, -6.5);
      scene.add(poolBackdrop);

      // Glossy wet puddles on festival floor
      [[-2.2, 0.9, 0.76], [2.1, 1.1, 0.68], [0.0, 0.3, 0.85]].forEach(([px, pz, pr]) => {
        const puddle = new THREE.Mesh(
          new THREE.CircleGeometry(pr, 20),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0ea5e9,
            emissiveIntensity: 0.2,
            roughness: 0.04,
            metalness: 0.5,
            transparent: true,
            opacity: 0.65
          })
        );
        puddle.rotation.x = -Math.PI / 2;
        puddle.scale.set(1.25, 0.75, 1);
        puddle.position.set(px, -0.555, pz);
        scene.add(puddle);
      });

      // Overhead festival truss gantry holding the 4 water bombs
      const trussMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.28 });
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.22, 0.26), trussMat);
      topBeam.position.set(0, 3.72, -0.35);
      scene.add(topBeam);

      [-4.78, 4.78].forEach((px) => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.24), trussMat);
        pillar.position.set(px, 1.56, -0.35);
        scene.add(pillar);
      });

      // Festive colorful bunting pennants along overhead gantry
      buntingGroup = new THREE.Group();
      const pennantColors = [0xfacc15, 0x38bdf8, 0xf43f5e, 0x22c55e, 0xa855f7];
      for (let i = 0; i < 13; i++) {
        const pen = new THREE.Mesh(
          new THREE.ConeGeometry(0.18, 0.34, 3),
          new THREE.MeshStandardMaterial({ color: pennantColors[i % pennantColors.length], roughness: 0.45, flatShading: true })
        );
        pen.rotation.x = Math.PI;
        pen.position.set(-4.2 + i * 0.7, 3.44, -0.22);
        buntingGroup.add(pen);
      }
      scene.add(buntingGroup);

      // Cup catch sliding rail bar in foreground
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(7.6, 0.08, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.55, roughness: 0.3 })
      );
      rail.position.set(0, -0.48, 2.05);
      scene.add(rail);

      // 4 player slots + suspended water bombs
      for (let i = 0; i < 4; i++) {
        const rig = buildSlotRig(i, SLOT_XS[i], i === 0 ? 0xfacc15 : AI_ROSTER[i - 1].color, String(i + 1));
        slotRigs.push(rig);
      }

      buildCupRig();
      buildLotteryDrum3D();
      applyDebtTierToBombs();

      // Floating color-matched HTML nameplate layer directly over canvas
      const plateLayer = document.createElement('div');
      plateLayer.id = 'wb-nameplate-layer';
      plateLayer.className = 'wb-nameplate-layer';
      container.appendChild(plateLayer);

      stopResizeObserver = observeViewport3D(container, renderer, camera, (w, h) => {
        const dist = fitFixedCamera(camera, w / h, {
          centerY: 1.05,
          worldWidth: 9.2,
          worldHeight: 4.5,
          elevationRad: 0.24
        });
        baseCamPos.set(0, 1.05 + Math.sin(0.24) * dist, Math.cos(0.24) * dist);
        renderer.render(scene, camera);
      });
    } catch (err) {
      console.warn('[waterbomb3d] WebGL unavailable, using DOM fallback:', err);
      useWebGL = false;
      container.innerHTML = `<div class="wb-fallback-grid">${SLOT_XS.map((_, i) => `<div id="wb-fb-slot-${i}" class="wb-fb-slot">💣</div>`).join('')}</div>`;
    }
  }

  // ==================== 3. Nameplates & HUD ====================
  function renderNameplates() {
    const layer = document.getElementById('wb-nameplate-layer');
    if (!layer) return;
    layer.innerHTML = '';
    state.seats.forEach((seat, idx) => {
      const plate = document.createElement('div');
      plate.className = `wb-nameplate${idx === 0 ? ' is-player' : ''}${!seat.alive ? ' is-soaked' : ''}`;
      plate.dataset.seat = String(idx);
      const hex = colorHex(seat.color);

      if (idx === 0) {
        const youLabel = t('wb.youLabel');
        plate.innerHTML = `<span class="wb-np-arrow" aria-hidden="true">▼</span><span class="wb-np-pill is-player"><span class="wb-np-dot" style="background:${hex}"></span><span class="wb-np-text"></span><span class="wb-np-balls"></span></span>`;
        plate.querySelector('.wb-np-text').textContent = youLabel;
      } else {
        const label = seat.key ? t(seat.key) : seat.name;
        plate.innerHTML = `<span class="wb-np-cue" aria-hidden="true"></span><span class="wb-np-pill"><span class="wb-np-dot" style="background:${hex}"></span><span class="wb-np-text"></span><span class="wb-np-balls"></span></span>`;
        plate.querySelector('.wb-np-text').textContent = label;
      }

      const ballsEl = plate.querySelector('.wb-np-balls');
      if (ballsEl) {
        ballsEl.textContent = `🎱${seat.balls}`;
      }
      const cueEl = plate.querySelector('.wb-np-cue');
      if (cueEl) {
        const showCue = idx === state.secretSeatIdx && state.secretTrait && (state.phase === 'bluff' || state.phase === 'catch' || state.phase === 'lottery');
        cueEl.textContent = showCue ? state.secretTrait.cueIcon : '';
        cueEl.style.opacity = showCue ? '1' : '0';
      }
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
    // Safe top clearance below HUD / mobile Safari address bar
    const minTop = Math.max(42, Math.min(56, h * 0.16));
    const coords = [];
    for (let i = 0; i < plates.length; i++) {
      const rig = slotRigs[i];
      const plate = plates[i];
      if (!rig || !plate) continue;
      projVec.set(rig.baseX, rig.avatarGroup.position.y + 1.66, -0.35);
      projVec.project(camera);
      const px = (projVec.x * 0.5 + 0.5) * w;
      const py = (-projVec.y * 0.5 + 0.5) * h;
      const pw = Math.max(76, plate.offsetWidth || 92);
      coords.push({ plate, px, py, pw });
    }
    // Enforce horizontal non-overlap between adjacent nameplates
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const cur = coords[i];
      const minGap = (prev.pw + cur.pw) * 0.5 + 8;
      if (cur.px - prev.px < minGap) {
        const shift = (minGap - (cur.px - prev.px)) * 0.5;
        prev.px -= shift;
        cur.px += shift;
      }
    }
    const narrowStagger = w < 440;
    for (let i = 0; i < coords.length; i++) {
      const c = coords[i];
      const halfW = c.pw * 0.5 + 4;
      const clampedX = Math.max(halfW, Math.min(w - halfW, c.px));
      const yOffset = narrowStagger && (i % 2 === 1) ? -18 : 0;
      const clampedY = Math.max(minTop, Math.min(h - 14, c.py + yOffset));
      c.plate.style.left = `${clampedX.toFixed(1)}px`;
      c.plate.style.top = `${clampedY.toFixed(1)}px`;
    }
  }

  function syncSeatAppearances() {
    state.seats.forEach((seat, idx) => {
      const rig = slotRigs[idx];
      if (!rig) return;
      rig.torsoMat.color.setHex(seat.color);
      rig.headbandMat.color.setHex(seat.color);
      rig.headbandMat.emissive.setHex(seat.color);
      rig.ringMat.color.setHex(seat.color);
      const fb = document.getElementById(`wb-fb-slot-${idx}`);
      if (fb) fb.textContent = `${seat.avatar} 🎱${seat.balls}`;
    });
    renderNameplates();
  }

  function setStatus(key, vars = {}, tone = 'normal') {
    state.lastStatusKey = key;
    state.lastStatusVars = vars || {};
    state.lastStatusTone = tone;
    if (!statusEl) return;
    statusEl.textContent = t(key, vars);
    statusEl.dataset.tone = tone;
  }

  function renderAiBubbles(entries) {
    if (!bubblesEl) return;
    bubblesEl.innerHTML = '';
    entries.forEach((item) => {
      const pill = document.createElement('span');
      pill.className = `wb-ai-bubble${item.tone ? ` is-${item.tone}` : ''}`;
      if (item.dotColor) {
        const dot = document.createElement('span');
        dot.className = 'wb-bubble-dot';
        dot.style.background = item.dotColor;
        pill.appendChild(dot);
      }
      const txt = document.createElement('span');
      txt.textContent = item.text;
      pill.appendChild(txt);
      bubblesEl.appendChild(pill);
    });
  }

  function updateHud() {
    state.debtTier = getDebtBombTier();
    if (roundBadge) {
      roundBadge.textContent = t('wb.roundBadge', { r: Math.min(state.round, state.maxRounds), max: state.maxRounds });
    }
    if (cupBadge) {
      cupBadge.textContent = t('wb.cupBadge', { cur: state.cupGauge, max: CUP_MAX_GAUGE });
    }
    if (multBadge) {
      multBadge.textContent = t('wb.multBadge', { m: getCupMultiplier().toFixed(1) });
    }
    if (tierBadge) {
      const cfg = state.debtTier;
      const debtTxt = cfg.effectiveDebt > 0 ? ` (${cfg.balance < 0 ? cfg.balance : '-' + cfg.effectiveDebt}R)` : '';
      tierBadge.textContent = `${cfg.icon} ${t(cfg.nameKey)}${debtTxt}`;
      tierBadge.dataset.tier = String(cfg.tier);
    }
    if (cardBadge) {
      cardBadge.textContent = t('wb.cardBadge', { n: state.transferCards });
    }
    if (riskBtn) {
      riskBtn.setAttribute('aria-pressed', String(state.highRiskMode));
      riskBtn.textContent = state.highRiskMode ? t('wb.riskOnBtn') : t('wb.riskOffBtn');
      riskBtn.disabled = state.phase !== 'idle' && state.phase !== 'ended' && state.phase !== 'catch';
    }
    if (cupControlsEl) {
      cupControlsEl.hidden = state.phase !== 'catch';
    }
  }

  // ==================== 4. Twist Panels (Bluff + Transfer Card + Lottery) ====================
  function showBluffControls(show) {
    if (!bluffBar || !bluffTargetsEl) return;
    bluffBar.hidden = !show;
    if (!show) return;
    bluffTargetsEl.innerHTML = '';
    state.seats.forEach((seat, idx) => {
      if (idx === 0 || !seat.alive) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wb-action-btn wb-bluff-btn';
      btn.disabled = state.bluffCalledThisRound;
      const dot = document.createElement('span');
      dot.className = 'wb-bubble-dot';
      dot.style.background = colorHex(seat.color);
      const lbl = document.createElement('span');
      lbl.textContent = `${seat.avatar} ${t(seat.key)} (${idx})`;
      btn.appendChild(dot);
      btn.appendChild(lbl);
      btn.addEventListener('click', () => handleCallBluff(idx));
      bluffTargetsEl.appendChild(btn);
    });
    if (bluffSkipBtn) {
      bluffSkipBtn.textContent = t('wb.bluffSkipBtn');
      bluffSkipBtn.disabled = state.bluffCalledThisRound;
    }
  }

  function showTransferControls(show) {
    if (!transferBar || !transferTargetsEl) return;
    transferBar.hidden = !show;
    if (!show) return;
    transferTargetsEl.innerHTML = '';
    const costLabel = state.transferCards > 0
      ? t('wb.transferFreeTag')
      : t('wb.transferCostTag', { cost: TRANSFER_COST });

    state.seats.forEach((seat, idx) => {
      if (idx === 0 || !seat.alive) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wb-action-btn wb-transfer-btn';
      btn.disabled = state.transferUsedThisRound || state.doubleUsedThisRound;
      btn.textContent = `🎴 ${t(seat.key)} · ${costLabel}`;
      btn.addEventListener('click', () => handleTransferCard(idx));
      transferTargetsEl.appendChild(btn);
    });
    if (doubleBtn) {
      doubleBtn.textContent = t('wb.doubleBtn');
      doubleBtn.disabled = state.transferUsedThisRound || state.doubleUsedThisRound;
    }
  }

  function showLotteryOverlay(show, labelText = '') {
    if (!lotteryOverlay) return;
    lotteryOverlay.hidden = !show;
    if (lotteryLabelEl && labelText) lotteryLabelEl.textContent = labelText;
    if (drumGroup3D) drumGroup3D.visible = Boolean(show && useWebGL);
  }

  function renderLotteryDrumBalls(highlightIdx = -1) {
    if (!lotteryDrumEl) return;
    lotteryDrumEl.innerHTML = '';
    state.seats.forEach((seat, idx) => {
      if (!seat.alive) return;
      const count = Math.min(8, Math.max(1, seat.balls));
      for (let b = 0; b < count; b++) {
        const ball = document.createElement('span');
        ball.className = `wb-drum-ball${idx === highlightIdx ? ' is-picked' : ''}`;
        ball.style.background = colorHex(seat.color);
        ball.textContent = idx === 0 ? '★' : seat.avatar;
        lotteryDrumEl.appendChild(ball);
      }
    });
  }

  // ==================== 5. Gameplay Flow ====================
  function buildSeats() {
    const rawProf = app.getProfile?.() || {};
    const playerName = rawProf.name ? rawProf.name : t('member.challenger');
    const picks = shuffleArray(AI_ROSTER).slice(0, 3);
    state.seats = [
      { id: 'player', isHuman: true, name: playerName, avatar: rawProf.avatar || '🏃', color: 0xfacc15, alive: true, balls: 2 },
      ...picks.map((m) => ({
        id: m.id,
        isHuman: false,
        key: m.key,
        name: t(m.key),
        avatar: m.avatar,
        color: m.color,
        style: m.style,
        alive: true,
        balls: 2
      }))
    ];
    assignSecretBluff();
    slotRigs.forEach((rig) => {
      rig.soaked = false;
      rig.soakTimer = 0;
      rig.bombBurst = false;
      rig.bombGroup.visible = true;
      rig.bombDropY = rig.bombBaseY;
      rig.bombGroup.position.y = rig.bombBaseY;
      rig.avatarGroup.rotation.set(0, 0, 0);
      rig.avatarGroup.position.y = -0.38;
      rig.leftArm.rotation.z = 0.42;
      rig.rightArm.rotation.z = -0.42;
      rig.cueRingMat.opacity = 0;
      rig.targetRingMat.opacity = 0;
    });
    applyDebtTierToBombs();
    syncSeatAppearances();
  }

  function assignSecretBluff() {
    const aliveAis = [];
    for (let i = 1; i < state.seats.length; i++) {
      if (state.seats[i].alive) aliveAis.push(i);
    }
    if (!aliveAis.length) {
      state.secretSeatIdx = -1;
      state.secretTrait = null;
      return;
    }
    state.secretSeatIdx = pickRandom(aliveAis);
    state.secretTrait = pickRandom(BLUFF_TRAITS);
  }

  function startMatch() {
    sound.unlockAudio();
    sound.playTick();
    clearTimers();
    clearDroplets();
    clearSplashVfx();

    state.matchSeq += 1;
    state.matchId = `wb_${Date.now()}_${state.matchSeq}`;
    state.round = 1;
    state.cupGauge = 0;
    state.cupStreak = 0;
    state.totalCaught = 0;
    state.cupCracks = 0;
    state.matchBonusCoins = 0;
    state.transferCards = 1; // Start with 1 PD rookie Transfer Card; earn more on 3+ cup catches or right bluff
    state.bluffCorrectCount = 0;
    state.cupX = 0;
    state.cupTargetX = 0;
    state.targetSeatIdx = -1;

    buildSeats();
    showBluffControls(false);
    showTransferControls(false);
    showLotteryOverlay(false);
    startBtn.textContent = t('wb.restartBtn');
    beginCatchPhase();
  }

  function beginCatchPhase() {
    clearTimers();
    clearDroplets();
    state.phase = 'catch';
    state.bluffCalledThisRound = false;
    state.bluffReflectTarget = -1;
    state.transferUsedThisRound = false;
    state.doubleUsedThisRound = false;
    state.doubleArmed = false;
    state.targetSeatIdx = -1;
    state.dropSpawnAccum = 0;

    // Reset bombs above alive seats
    slotRigs.forEach((rig, idx) => {
      const alive = Boolean(state.seats[idx] && state.seats[idx].alive);
      rig.bombBurst = false;
      rig.bombGroup.visible = alive;
      rig.bombDropY = rig.bombBaseY;
      rig.bombGroup.position.y = rig.bombBaseY;
      rig.targetRingMat.opacity = 0;
    });

    if (state.secretSeatIdx < 1 || !state.seats[state.secretSeatIdx]?.alive) {
      assignSecretBluff();
    }

    state.phaseStart = performance.now();
    state.phaseDuration = CATCH_PHASE_MS;
    state.phaseDeadline = state.phaseStart + state.phaseDuration;
    if (cupGroup) cupGroup.visible = true;
    showBluffControls(false);
    showTransferControls(false);
    showLotteryOverlay(false);

    setStatus('wb.phaseCatchHint', { r: state.round }, 'active');
    renderAiBubbles(buildBluffTelegraphBubbles(false));
    applyDebtTierToBombs();
    renderNameplates();
    updateHud();

    schedule(() => {
      if (state.phase === 'catch') finishCatchPhase();
    }, CATCH_PHASE_MS + 40);
  }

  function buildBluffTelegraphBubbles(revealStrong) {
    const entries = [];
    for (let i = 1; i < state.seats.length; i++) {
      const seat = state.seats[i];
      if (!seat.alive) continue;
      const isSecret = i === state.secretSeatIdx && state.secretTrait;
      if (isSecret) {
        const clueText = revealStrong
          ? `${state.secretTrait.cueIcon} ${t(seat.key)}: ${t(state.secretTrait.clueKey)}`
          : `${t(seat.key)}: ${t(state.secretTrait.clueKey)}`;
        entries.push({ dotColor: colorHex(seat.color), text: clueText, tone: revealStrong ? 'suspense' : '' });
      } else {
        const chatterKey = `wb.aiChatter.${(i + state.round) % 3}`;
        entries.push({ dotColor: colorHex(seat.color), text: `${t(seat.key)}: ${t(chatterKey)}` });
      }
    }
    return entries;
  }

  function spawnDroplet() {
    if (!scene || !useWebGL) return;
    const roll = Math.random();
    const fakeRate = state.highRiskMode ? 0.36 : 0.27;
    const kind = roll < fakeRate ? 'red' : (roll > 0.87 ? 'gold' : 'blue');
    const col = kind === 'red' ? 0xef4444 : (kind === 'gold' ? 0xfacc15 : 0x38bdf8);
    const emissive = kind === 'red' ? 0xdc2626 : (kind === 'gold' ? 0xf59e0b : 0x0284c7);
    const geo = kind === 'red' ? sharedSpikeGeo : (kind === 'gold' ? sharedStarGeo : sharedDropGeo);
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive,
      emissiveIntensity: 0.45,
      roughness: 0.16,
      flatShading: true
    });
    const mesh = new THREE.Mesh(geo, mat);
    const spawnX = (Math.random() - 0.5) * 5.6;
    mesh.position.set(spawnX, 3.25, 2.05);
    scene.add(mesh);

    fallingDrops.push({
      mesh,
      kind,
      x: spawnX,
      y: 3.25,
      vy: -(2.45 + Math.random() * 1.15 + (state.round - 1) * 0.32 + (state.highRiskMode ? 0.45 : 0))
    });
  }

  function handleDropletCaught(kind) {
    if (kind === 'red') {
      // Cup-break reset!
      state.cupGauge = 0;
      state.cupStreak = 0;
      state.cupCracks += 1;
      state.seats[0].balls = Math.min(10, state.seats[0].balls + 2);
      cupCrackFlash = 0.65;
      sound.playMiss?.();
      haptic([45, 25, 65]);
      shakeEl(container, 11, 260);
      setStatus('wb.cupBreakMsg', {}, 'danger');
      app.showVarietyCaption?.(t('wb.cupBreakCaption'), 'danger');
      renderNameplates();
      updateHud();
      return;
    }

    const gain = kind === 'gold' ? 2 : 1;
    state.totalCaught += gain;
    state.cupStreak += 1;
    state.cupGauge = Math.min(CUP_MAX_GAUGE, state.cupGauge + gain);
    const coinAdd = kind === 'gold' ? 12 : 4;
    state.matchBonusCoins += coinAdd;
    sound.playCatch?.(state.cupStreak);
    haptic([16]);

    // Earn a free Penalty Transfer Card when filling cup gauge to full!
    if (state.cupGauge >= CUP_MAX_GAUGE && state.cupStreak === CUP_MAX_GAUGE) {
      state.transferCards += 1;
      app.showVarietyCaption?.(t('wb.earnedCardCaption'), 'win');
    }
    updateHud();
  }

  function finishCatchPhase() {
    clearDroplets();
    if (cupGroup) cupGroup.visible = false;

    // Performance & risk adjust Running Balls in the PD lottery drum
    const playerSeat = state.seats[0];
    if (state.cupGauge <= 1) {
      playerSeat.balls += 2;
    } else if (state.cupGauge <= 3) {
      playerSeat.balls += 1;
    } else {
      // Strong cup catch trims 1 ball (min 1)
      playerSeat.balls = Math.max(1, playerSeat.balls - 1);
    }
    if (state.highRiskMode) {
      playerSeat.balls += 1;
    }

    // AI members add performance/persona balls
    for (let i = 1; i < state.seats.length; i++) {
      const s = state.seats[i];
      if (!s.alive) continue;
      const add = s.style === 'unlucky' ? 2 : (s.style === 'lucky' ? (Math.random() < 0.45 ? 1 : 0) : 1);
      s.balls = Math.max(1, Math.min(9, s.balls + add));
    }

    // Decoy hidden trait secretly sneaks +1 ball onto a random rival
    if (state.secretSeatIdx > 0 && state.secretTrait && state.secretTrait.id === 'decoy') {
      const victims = state.seats.map((s, idx) => (s.alive && idx !== state.secretSeatIdx ? idx : -1)).filter((idx) => idx >= 0);
      if (victims.length) {
        const vIdx = pickRandom(victims);
        state.seats[vIdx].balls = Math.min(9, state.seats[vIdx].balls + 1);
      }
    }

    // Small immediate R-coin catch bonus payout if player caught droplets
    if (state.cupGauge >= 2) {
      const bonusR = Math.round(state.cupGauge * 2 * getCupMultiplier());
      try {
        store.applyTransaction({
          txKey: `${state.matchId}_cup_r${state.round}`,
          type: 'adjustment',
          gameId: 'waterbomb',
          delta: bonusR,
          reason: t('wb.txCupBonus', { r: state.round, n: bonusR })
        });
      } catch {
        // ignore tx error
      }
    }

    renderNameplates();
    beginBluffPhase();
  }

  function beginBluffPhase() {
    clearTimers();
    state.phase = 'bluff';
    state.phaseStart = performance.now();
    state.phaseDuration = BLUFF_PHASE_MS;
    state.phaseDeadline = state.phaseStart + state.phaseDuration;

    setStatus('wb.phaseBluffHint', {}, 'suspense');
    renderAiBubbles(buildBluffTelegraphBubbles(true));
    showBluffControls(true);
    renderNameplates();
    updateHud();

    schedule(() => {
      if (state.phase === 'bluff') beginLotteryPhase();
    }, BLUFF_PHASE_MS + 40);
  }

  function handleCallBluff(guessIdx) {
    if (state.bluffCalledThisRound) return;
    if (state.phase !== 'bluff' && state.phase !== 'lottery') return;
    state.bluffCalledThisRound = true;
    sound.unlockAudio();

    const guessedSeat = state.seats[guessIdx];
    const isCorrect = guessIdx === state.secretSeatIdx && state.secretTrait !== null;

    if (isCorrect) {
      state.bluffCorrectCount += 1;
      state.bluffReflectTarget = guessIdx;
      state.seats[0].balls = Math.max(1, state.seats[0].balls - 2);
      state.seats[guessIdx].balls = Math.min(10, state.seats[guessIdx].balls + 3);
      state.transferCards += 1;
      sound.playVictory?.();
      haptic([25, 25, 50]);

      const traitName = t(state.secretTrait.nameKey);
      const caption = t('wb.bluffRightCaption', { name: t(guessedSeat.key), trait: traitName });
      setStatus('wb.bluffRightMsg', { name: t(guessedSeat.key), trait: traitName }, 'win');
      app.showVarietyCaption?.(caption, 'win');

      try {
        store.applyTransaction({
          txKey: `${state.matchId}_bluff_r${state.round}`,
          type: 'adjustment',
          gameId: 'waterbomb',
          delta: 25,
          reason: t('wb.txBluffBonus', { name: t(guessedSeat.key) })
        });
      } catch {
        // ignore
      }
    } else {
      state.seats[0].balls = Math.min(10, state.seats[0].balls + 2);
      sound.playFail?.();
      haptic([45, 35]);
      shakeEl(container, 9, 220);

      const caption = t('wb.bluffWrongCaption', { name: guessedSeat ? t(guessedSeat.key) : '' });
      setStatus('wb.bluffWrongMsg', { name: guessedSeat ? t(guessedSeat.key) : '' }, 'danger');
      app.showVarietyCaption?.(caption, 'danger');
    }

    showBluffControls(false);
    renderNameplates();
    updateHud();

    if (state.phase === 'bluff') {
      clearTimers();
      schedule(() => beginLotteryPhase(), 850);
    }
  }

  function skipBluffPhase() {
    if (state.phase !== 'bluff') return;
    sound.unlockAudio();
    sound.playTick();
    showBluffControls(false);
    clearTimers();
    beginLotteryPhase();
  }

  function drawRunningBallWinner() {
    // Weighted lottery draw based on each alive seat's Running Ball count
    const pool = [];
    state.seats.forEach((seat, idx) => {
      if (!seat.alive) return;
      const count = Math.max(1, seat.balls);
      for (let i = 0; i < count; i++) pool.push(idx);
    });
    if (!pool.length) return 0;
    let drawn = pickRandom(pool);

    // Twist 3 effect: if player called bluff right, reflect blast onto the revealed bluff AI!
    if (state.bluffReflectTarget > 0 && state.seats[state.bluffReflectTarget]?.alive) {
      return state.bluffReflectTarget;
    }

    // Twist 3 active hidden Reverse trait (if unexposed): flips target to seat with fewest balls!
    if (state.secretSeatIdx > 0 && state.secretTrait && state.secretTrait.id === 'reverse' && !state.bluffCalledThisRound) {
      let minBalls = 999;
      let fewestIdx = drawn;
      state.seats.forEach((s, idx) => {
        if (s.alive && s.balls < minBalls) {
          minBalls = s.balls;
          fewestIdx = idx;
        }
      });
      drawn = fewestIdx;
    } else if (state.secretSeatIdx > 0 && state.secretTrait && state.secretTrait.id === 'spy' && !state.bluffCalledThisRound) {
      // Spy slightly nudges wire toward player if spy was picked
      if (drawn === state.secretSeatIdx && Math.random() < 0.55) {
        drawn = 0;
      }
    }

    return drawn;
  }

  function beginLotteryPhase() {
    clearTimers();
    state.phase = 'lottery';
    state.phaseStart = performance.now();
    state.phaseDuration = LOTTERY_PHASE_MS;
    state.phaseDeadline = state.phaseStart + state.phaseDuration;
    showBluffControls(false);
    showTransferControls(false);

    const chosenIdx = drawRunningBallWinner();
    state.targetSeatIdx = chosenIdx;
    renderLotteryDrumBalls(-1);
    showLotteryOverlay(true, t('wb.lotterySpinning'));
    setStatus('wb.lotterySpinning', {}, 'suspense');

    // Rhythmic ball-drum ticks
    let tickStep = 0;
    const tickTimes = [180, 380, 620, 900, 1220, 1560];
    tickTimes.forEach((ms) => {
      schedule(() => {
        if (state.phase !== 'lottery') return;
        tickStep += 1;
        sound.playTick?.();
        const aliveIds = state.seats.map((s, i) => (s.alive ? i : -1)).filter((i) => i >= 0);
        const flashIdx = aliveIds[tickStep % Math.max(1, aliveIds.length)];
        renderLotteryDrumBalls(flashIdx);
      }, ms);
    });

    // Reveal drawn Running Ball!
    schedule(() => {
      if (state.phase !== 'lottery') return;
      renderLotteryDrumBalls(chosenIdx);
      const targetSeat = state.seats[chosenIdx];
      const targetLabel = chosenIdx === 0 ? t('wb.youLabel') : t(targetSeat.key);
      const revealText = t('wb.lotteryPicked', { name: targetLabel, balls: targetSeat.balls });
      if (lotteryLabelEl) lotteryLabelEl.textContent = revealText;
      setStatus('wb.lotteryPicked', { name: targetLabel, balls: targetSeat.balls }, chosenIdx === 0 ? 'danger' : 'win');
      sound.playClap?.(true);
      haptic([35, 30]);
    }, 1720);

    schedule(() => {
      if (state.phase === 'lottery') beginCountdownPhase();
    }, LOTTERY_PHASE_MS);
  }

  function beginCountdownPhase() {
    clearTimers();
    showLotteryOverlay(false);
    state.phase = 'countdown';
    state.countdownStart = performance.now();
    state.phaseDuration = COUNTDOWN_MS;
    state.countdownDeadline = state.countdownStart + COUNTDOWN_MS;
    state.phaseDeadline = state.countdownDeadline;

    const targetIsPlayer = state.targetSeatIdx === 0;
    if (targetIsPlayer) {
      setStatus('wb.countdownYou', {}, 'danger');
      app.showVarietyCaption?.(t('wb.transferWindowCaption'), 'danger');
      showTransferControls(true);
    } else {
      const targetSeat = state.seats[state.targetSeatIdx];
      setStatus('wb.countdownAi', { name: targetSeat ? t(targetSeat.key) : '' }, 'win');
      showTransferControls(false);
    }

    // Countdown tick beeps
    [120, 580, 1040, 1380].forEach((ms) => {
      schedule(() => {
        if (state.phase === 'countdown') sound.playTick?.();
      }, ms);
    });

    schedule(() => {
      if (state.phase === 'countdown') detonateWaterBomb();
    }, COUNTDOWN_MS);
  }

  function handleTransferCard(aiIdx) {
    if (state.phase !== 'countdown' || state.targetSeatIdx !== 0) return;
    if (state.transferUsedThisRound || state.doubleUsedThisRound) return;
    const remMs = state.countdownDeadline - performance.now();
    if (remMs <= 20 || remMs > TRANSFER_WINDOW_MS + 250) return;
    const targetAi = state.seats[aiIdx];
    if (!targetAi || !targetAi.alive) return;

    state.transferUsedThisRound = true;
    sound.unlockAudio();

    if (state.transferCards > 0) {
      state.transferCards -= 1;
    } else {
      // Spend 30 R-coins (supports unlimited PD debt without hard cap!)
      try {
        store.applyTransaction({
          txKey: `${state.matchId}_transfer_r${state.round}`,
          type: 'adjustment',
          gameId: 'waterbomb',
          delta: -TRANSFER_COST,
          reason: t('wb.txTransferCard', { name: t(targetAi.key) })
        });
      } catch {
        // ignore
      }
      applyDebtTierToBombs();
    }

    state.targetSeatIdx = aiIdx;
    showTransferControls(false);
    sound.playCatch?.(4);
    haptic([25, 20, 45]);

    const msg = t('wb.transferredCaption', { name: t(targetAi.key) });
    setStatus('wb.transferredMsg', { name: t(targetAi.key) }, 'win');
    app.showVarietyCaption?.(msg, 'win');
    updateHud();
  }

  function handleDoubleOrNothing() {
    if (state.phase !== 'countdown' || state.targetSeatIdx !== 0) return;
    if (state.transferUsedThisRound || state.doubleUsedThisRound) return;
    state.doubleUsedThisRound = true;
    state.doubleArmed = true;
    showTransferControls(false);
    sound.unlockAudio();
    sound.playClap?.(true);
    haptic([30, 30]);
    setStatus('wb.doubleArmedMsg', {}, 'suspense');
    app.showVarietyCaption?.(t('wb.doubleArmedCaption'), 'normal');
    updateHud();
  }

  async function detonateWaterBomb() {
    clearTimers();
    showTransferControls(false);
    state.phase = 'detonate';
    const tIdx = state.targetSeatIdx;
    const rig = slotRigs[tIdx];
    const targetSeat = state.seats[tIdx];
    const tierCfg = getDebtBombTier();
    state.debtTier = tierCfg;

    // Double-or-Nothing 50/50 dud check when player gambled!
    if (tIdx === 0 && state.doubleArmed) {
      const dudSurvived = Math.random() < 0.52;
      if (dudSurvived) {
        if (rig) {
          rig.bombBurst = true;
          rig.bombGroup.visible = false;
          spawnWaterBlastVfx(rig.baseX, 1.85, -0.35, { ...tierCfg, splashCount: 18, ringCount: 1 });
        }
        sound.playVictory?.();
        haptic([20, 20, 50]);
        state.matchBonusCoins += 40;
        try {
          store.applyTransaction({
            txKey: `${state.matchId}_double_r${state.round}`,
            type: 'adjustment',
            gameId: 'waterbomb',
            delta: 40,
            reason: t('wb.txDoubleWin')
          });
        } catch {
          // ignore
        }
        setStatus('wb.doubleWinMsg', {}, 'win');
        app.showVarietyCaption?.(t('wb.doubleWinCaption'), 'win');
        await hitstop(320);
        advanceOrFinishRound(true);
        return;
      }
    }

    // Full Water Bomb Detonation!
    if (rig) {
      rig.bombBurst = true;
      rig.bombGroup.visible = false;
      rig.soaked = true;
      rig.soakTimer = 0;
      rig.leftArm.rotation.z = 2.6;
      rig.rightArm.rotation.z = -2.6;
      rig.targetRingMat.opacity = 0;
      spawnWaterBlastVfx(rig.baseX, 1.35, -0.35, tierCfg);
    }

    state.camShake = Math.max(state.camShake, tierCfg.shake);
    sound.playMiss?.();
    sound.playClap?.(true);
    haptic([55, 35, 90]);
    shakeEl(container, tIdx === 0 ? 16 : 9, 360);

    if (targetSeat) targetSeat.alive = false;
    renderNameplates();

    if (tIdx === 0) {
      const tierLabel = t(tierCfg.nameKey);
      const caption = t('wb.youSoakedCaption', { tier: tierLabel });
      setStatus('wb.youSoakedMsg', { tier: tierLabel }, 'danger');
      app.showVarietyCaption?.(caption, 'danger');
      schedule(() => finishMatch(false), 1450);
      return;
    }

    const aiName = targetSeat ? t(targetSeat.key) : '';
    const winMsg = t('wb.aiSoakedCaption', { name: aiName });
    setStatus('wb.aiSoakedMsg', { name: aiName }, 'win');
    app.showVarietyCaption?.(winMsg, 'win');
    sound.playCatch?.(state.round + 1);

    schedule(() => advanceOrFinishRound(false), 1450);
  }

  function advanceOrFinishRound() {
    if (state.phase !== 'detonate') return;
    const aliveAis = state.seats.slice(1).filter((s) => s.alive).length;
    if (state.round >= state.maxRounds || aliveAis === 0) {
      finishMatch(true);
      return;
    }
    state.round += 1;
    beginCatchPhase();
  }

  function finishMatch(won) {
    state.phase = 'ended';
    clearTimers();
    clearDroplets();
    showBluffControls(false);
    showTransferControls(false);
    showLotteryOverlay(false);
    if (cupGroup) cupGroup.visible = false;

    const mult = getCupMultiplier();
    const score = state.totalCaught * 10 + state.bluffCorrectCount * 35 + (won ? 60 : 0);
    if (score > state.bestScore) {
      state.bestScore = score;
      saveBestScore(score);
    }

    const tier = won
      ? ((state.bluffCorrectCount >= 1 || mult >= 2.2 || state.doubleArmed) ? 'specialWin' : (mult >= 1.5 ? 'difficultWin' : 'normalWin'))
      : (state.doubleArmed || state.round === 1 ? 'difficultLoss' : 'normalLoss');

    const tierLabel = t(state.debtTier.nameKey);
    const detail = won
      ? t('wb.detailWin', { caught: state.totalCaught, bluffs: state.bluffCorrectCount, m: mult.toFixed(1) })
      : t('wb.detailLoss', { r: state.round, tier: tierLabel });

    if (won) {
      sound.playVictory?.();
      setStatus('wb.victoryMsg', { m: mult.toFixed(1), caught: state.totalCaught }, 'win');
      app.showVarietyCaption?.(t('wb.victoryCaption', { m: mult.toFixed(1) }), 'win');
    } else {
      sound.playFail?.();
    }

    startBtn.textContent = t('wb.playAgainBtn');
    updateHud();

    app.recordGameOutcome?.({
      gameId: 'waterbomb',
      matchId: state.matchId,
      outcome: won ? 'win' : 'loss',
      tier,
      detail
    });
  }

  // ==================== 6. Render & Physics Loop ====================
  function renderLoop(ts) {
    if (!state.active || state.disposed) {
      state.rafId = null;
      return;
    }
    const dt = state.lastTs ? Math.min(0.05, (ts - state.lastTs) / 1000) : 0.016;
    state.lastTs = ts;
    state.elapsed += dt;

    // Timer bar & countdown window updates
    if (timerFill && (state.phase === 'catch' || state.phase === 'bluff' || state.phase === 'lottery' || state.phase === 'countdown')) {
      const rem = Math.max(0, state.phaseDeadline - ts);
      const frac = Math.max(0, Math.min(1, rem / Math.max(1, state.phaseDuration)));
      timerFill.style.transform = `scaleX(${frac.toFixed(3)})`;
    } else if (timerFill && (state.phase === 'idle' || state.phase === 'ended')) {
      timerFill.style.transform = 'scaleX(0)';
    }

    if (state.phase === 'countdown' && transferTimerEl) {
      const remSec = Math.max(0, (state.countdownDeadline - ts) / 1000);
      transferTimerEl.textContent = t('wb.transferCountdown', { s: remSec.toFixed(2) });
    }

    // Cup movement (keyboard + pointer drag) during Catch phase
    if (state.phase === 'catch') {
      const keyDir = (state.keysDown.right ? 1 : 0) - (state.keysDown.left ? 1 : 0);
      if (keyDir !== 0) {
        state.cupTargetX = Math.max(-3.0, Math.min(3.0, state.cupTargetX + keyDir * 5.8 * dt));
      }
      state.cupX += (state.cupTargetX - state.cupX) * Math.min(1, dt * 16);

      // Spawn droplets
      const spawnInterval = state.highRiskMode ? 0.36 : 0.46;
      state.dropSpawnAccum += dt;
      if (state.dropSpawnAccum >= spawnInterval) {
        state.dropSpawnAccum = 0;
        spawnDroplet();
      }

      // Update falling droplets & check cup collision
      for (let i = fallingDrops.length - 1; i >= 0; i--) {
        const d = fallingDrops[i];
        d.y += d.vy * dt;
        d.mesh.position.y = d.y;
        d.mesh.rotation.y += dt * 3.2;

        if (d.y <= 0.34 && d.y >= -0.35 && Math.abs(d.x - state.cupX) <= 0.64) {
          const kind = d.kind;
          scene.remove(d.mesh);
          d.mesh.material.dispose();
          fallingDrops.splice(i, 1);
          handleDropletCaught(kind);
          continue;
        }
        if (d.y < -0.58) {
          scene.remove(d.mesh);
          d.mesh.material.dispose();
          fallingDrops.splice(i, 1);
        }
      }
    }

    if (useWebGL && renderer && scene && camera) {
      // Cup visuals
      if (cupGroup) {
        cupGroup.position.x = state.cupX;
        if (cupCrackFlash > 0) {
          cupCrackFlash = Math.max(0, cupCrackFlash - dt * 2.2);
          cupGroup.rotation.z = Math.sin(state.elapsed * 44) * 0.25 * cupCrackFlash;
        } else {
          cupGroup.rotation.z = (state.cupTargetX - state.cupX) * -0.14;
        }
        if (cupWaterMesh) {
          const fillRatio = Math.max(0.05, state.cupGauge / CUP_MAX_GAUGE);
          cupWaterMesh.scale.set(1, fillRatio, 1);
          cupWaterMesh.position.y = 0.08 + fillRatio * 0.24;
        }
      }

      // Lottery drum spin
      if (drumGroup3D && drumGroup3D.visible) {
        drumGroup3D.rotation.x += dt * 5.2;
        for (let i = 0; i < drumBalls3D.length; i++) {
          const b = drumBalls3D[i];
          const a = b.userData.angle + state.elapsed * 6.5;
          b.position.y = Math.sin(a) * b.userData.rad;
          b.position.z = Math.cos(a) * b.userData.rad;
        }
      }

      // Bunting gentle breeze
      if (buntingGroup) {
        buntingGroup.rotation.x = Math.sin(state.elapsed * 2.3) * 0.06;
      }

      // Camera micro-shake
      if (state.camShake > 0.004) {
        state.camShake = Math.max(0, state.camShake - dt * 1.15);
        camera.position.set(
          baseCamPos.x + (Math.random() - 0.5) * state.camShake,
          baseCamPos.y + (Math.random() - 0.5) * state.camShake * 0.85,
          baseCamPos.z
        );
      } else {
        camera.position.copy(baseCamPos);
      }

      // Animate 4 slots, suspended water bombs, bluff cues, and countdown tension
      for (let i = 0; i < slotRigs.length; i++) {
        const rig = slotRigs[i];
        const seat = state.seats[i];
        const isTarget = i === state.targetSeatIdx && (state.phase === 'countdown' || state.phase === 'lottery');
        const isSecret = i === state.secretSeatIdx && state.secretTrait && (state.phase === 'bluff' || state.phase === 'catch');

        if (rig.soaked) {
          rig.soakTimer += dt;
          rig.avatarGroup.position.y = -0.38 - Math.min(0.18, rig.soakTimer * 0.4);
          rig.avatarGroup.rotation.z = Math.sin(rig.soakTimer * 16) * Math.max(0, 0.22 - rig.soakTimer * 0.14);
        } else if (seat && seat.alive) {
          rig.avatarGroup.position.y = -0.38 + Math.sin(state.elapsed * 2.6 + i * 1.2) * 0.03;
          rig.avatarGroup.rotation.z = isTarget ? Math.sin(state.elapsed * 28) * 0.08 : 0;
        }

        // Hidden Bluff subtle visual cue ring
        if (isSecret) {
          rig.cueRingMat.color.setHex(state.secretTrait.color);
          rig.cueRingMat.opacity = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(state.elapsed * 6.0));
          rig.cueRing.scale.setScalar(0.95 + 0.1 * Math.sin(state.elapsed * 5.0));
        } else {
          rig.cueRingMat.opacity = 0;
        }

        // Target lock-on pulse + bomb lowering & swelling in countdown
        if (isTarget && state.phase === 'countdown') {
          const remFrac = Math.max(0, Math.min(1, (state.countdownDeadline - ts) / Math.max(1, COUNTDOWN_MS)));
          const progress = 1 - remFrac;
          rig.targetRingMat.opacity = 0.55 + 0.45 * Math.sin(state.elapsed * 22);
          rig.bombGroup.position.y = rig.bombBaseY - progress * 0.52;
          const pulse = 1 + Math.sin(state.elapsed * 26) * 0.09 * (0.4 + progress);
          const tierSc = i === 0 ? state.debtTier.scale : Math.max(0.86, state.debtTier.scale * 0.92);
          rig.bombGroup.scale.setScalar(tierSc * pulse);
          rig.bombBodyMat.emissive.setHex(0xef4444);
          rig.bombBodyMat.emissiveIntensity = 0.35 + progress * 0.65;
        } else {
          rig.targetRingMat.opacity = 0;
          if (!rig.bombBurst) {
            rig.bombGroup.position.y = rig.bombBaseY + Math.sin(state.elapsed * 2.1 + i * 0.9) * 0.06;
            rig.bombGroup.rotation.y += dt * (state.debtTier.tier >= 3 ? 1.5 : 0.45);
            rig.bombBodyMat.emissive.setHex(0x0284c7);
            rig.bombBodyMat.emissiveIntensity = 0.22;
          }
        }

        if (rig.sirenBulb.visible) {
          rig.sirenMat.emissiveIntensity = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(state.elapsed * 12 + i));
        }
      }

      // Splash particles physics
      for (let i = splashParticles.length - 1; i >= 0; i--) {
        const p = splashParticles[i];
        p.life -= dt;
        if (p.life <= 0) {
          scene.remove(p.mesh);
          p.mesh.material.dispose();
          splashParticles.splice(i, 1);
          continue;
        }
        p.vy -= 10.8 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
      }

      // Expanding splash rings
      for (let i = splashRings.length - 1; i >= 0; i--) {
        const r = splashRings[i];
        r.life -= dt * 1.15;
        if (r.life <= 0) {
          scene.remove(r.mesh);
          r.mesh.geometry.dispose();
          r.mesh.material.dispose();
          splashRings.splice(i, 1);
          continue;
        }
        const s = 1 + (1 - r.life) * r.expandRate;
        r.mesh.scale.setScalar(s);
        r.mesh.material.opacity = Math.max(0, r.life * 0.85);
      }

      renderer.render(scene, camera);
      updateNameplatePositions();
    }

    state.rafId = requestAnimationFrame(renderLoop);
  }

  function startLoop() {
    if (state.rafId || state.disposed) return;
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

  // ==================== 7. Input Listeners (Touch/Drag + Click/Tap + Keyboard) ====================
  function updateCupFromClientX(clientX) {
    const rect = container.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const norm = ((clientX - rect.left) / rect.width) * 2 - 1; // -1..1
    state.cupTargetX = Math.max(-3.0, Math.min(3.0, norm * 3.1));
  }

  function onPointerDown(e) {
    if (state.phase !== 'catch') return;
    state.pointerDragging = true;
    updateCupFromClientX(e.clientX);
    if (container.setPointerCapture && e.pointerId != null) {
      try { container.setPointerCapture(e.pointerId); } catch {}
    }
  }

  function onPointerMove(e) {
    if (!state.pointerDragging || state.phase !== 'catch') return;
    updateCupFromClientX(e.clientX);
  }

  function onPointerUp() {
    state.pointerDragging = false;
  }

  function onKeyDown(e) {
    if (!app.isActive?.()) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      state.keysDown.left = true;
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      state.keysDown.right = true;
    } else if (k === ' ' || k === 'Enter') {
      if (state.phase === 'idle' || state.phase === 'ended') {
        e.preventDefault();
        startMatch();
      } else if (state.phase === 'bluff') {
        e.preventDefault();
        skipBluffPhase();
      } else if (state.phase === 'countdown' && state.targetSeatIdx === 0 && !state.transferUsedThisRound) {
        e.preventDefault();
        const firstAliveAi = state.seats.findIndex((s, i) => i > 0 && s.alive);
        if (firstAliveAi > 0) handleTransferCard(firstAliveAi);
      }
    } else if (state.phase === 'bluff' && (k === '1' || k === '2' || k === '3')) {
      const targetIdx = Number(k);
      if (state.seats[targetIdx] && state.seats[targetIdx].alive) {
        handleCallBluff(targetIdx);
      }
    }
  }

  function onKeyUp(e) {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') state.keysDown.left = false;
    if (k === 'ArrowRight' || k === 'd' || k === 'D') state.keysDown.right = false;
  }

  function onRiskToggle() {
    sound.unlockAudio();
    sound.playTick();
    state.highRiskMode = !state.highRiskMode;
    updateHud();
  }

  function onMoveLeftDown() { state.keysDown.left = true; }
  function onMoveLeftUp() { state.keysDown.left = false; }
  function onMoveRightDown() { state.keysDown.right = true; }
  function onMoveRightUp() { state.keysDown.right = false; }

  startBtn.addEventListener('click', startMatch);
  riskBtn?.addEventListener('click', onRiskToggle);
  bluffSkipBtn?.addEventListener('click', skipBluffPhase);
  doubleBtn?.addEventListener('click', handleDoubleOrNothing);
  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerup', onPointerUp);
  container.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  moveLeftBtn?.addEventListener('pointerdown', onMoveLeftDown);
  moveLeftBtn?.addEventListener('pointerup', onMoveLeftUp);
  moveLeftBtn?.addEventListener('pointerleave', onMoveLeftUp);
  moveRightBtn?.addEventListener('pointerdown', onMoveRightDown);
  moveRightBtn?.addEventListener('pointerup', onMoveRightUp);
  moveRightBtn?.addEventListener('pointerleave', onMoveRightUp);

  const unsubLang = onLangChange(() => {
    startBtn.textContent = state.phase === 'ended'
      ? t('wb.playAgainBtn')
      : (state.phase === 'idle' ? t('wb.startBtn') : t('wb.restartBtn'));
    setStatus(state.lastStatusKey, state.lastStatusVars, state.lastStatusTone);
    renderNameplates();
    if (state.phase === 'bluff') showBluffControls(true);
    if (state.phase === 'countdown' && state.targetSeatIdx === 0) showTransferControls(true);
    updateHud();
  });

  const unsubStore = store.subscribe(() => {
    applyDebtTierToBombs();
    updateHud();
  });

  // Boot stage
  init3DStage();
  buildSeats();
  setStatus('wb.readyHint', {}, 'normal');
  updateHud();

  function pause() {
    stopLoop();
    clearTimers();
    state.keysDown.left = false;
    state.keysDown.right = false;
    state.pointerDragging = false;
    if (state.phase !== 'idle' && state.phase !== 'ended') {
      clearDroplets();
      showBluffControls(false);
      showTransferControls(false);
      showLotteryOverlay(false);
      state.phase = 'idle';
      if (cupGroup) cupGroup.visible = false;
      setStatus('wb.readyHint', {}, 'normal');
      updateHud();
    }
  }

  function cleanup() {
    if (state.disposed) return;
    state.disposed = true;
    stopLoop();
    clearTimers();
    clearDroplets();
    clearSplashVfx();

    startBtn.removeEventListener('click', startMatch);
    riskBtn?.removeEventListener('click', onRiskToggle);
    bluffSkipBtn?.removeEventListener('click', skipBluffPhase);
    doubleBtn?.removeEventListener('click', handleDoubleOrNothing);
    container.removeEventListener('pointerdown', onPointerDown);
    container.removeEventListener('pointermove', onPointerMove);
    container.removeEventListener('pointerup', onPointerUp);
    container.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    moveLeftBtn?.removeEventListener('pointerdown', onMoveLeftDown);
    moveLeftBtn?.removeEventListener('pointerup', onMoveLeftUp);
    moveLeftBtn?.removeEventListener('pointerleave', onMoveLeftUp);
    moveRightBtn?.removeEventListener('pointerdown', onMoveRightDown);
    moveRightBtn?.removeEventListener('pointerup', onMoveRightUp);
    moveRightBtn?.removeEventListener('pointerleave', onMoveRightUp);

    unsubLang?.();
    unsubStore?.();
    stopResizeObserver?.();

    if (scene) disposeObjectTree(scene);
    sharedDropGeo?.dispose?.();
    sharedSpikeGeo?.dispose?.();
    sharedStarGeo?.dispose?.();
    sharedSplashGeo?.dispose?.();
    renderer?.dispose?.();
    renderer = null;
    scene = null;
    camera = null;
  }

  return {
    onResume() {
      applyDebtTierToBombs();
      updateHud();
      startLoop();
    },
    onPause: pause,
    pause,
    onModeChange() {
      updateHud();
    },
    cleanup,
    destroy: cleanup
  };
}
