// Running Man Games — 11th Mini-Game: Flying Chair (플라잉 체어)
// Bright poolside wooden deck with 4 spring-loaded lawn chairs (player + 3 AI RM opponents),
// PD Sudden Quiz & Betrayal Trap, explosive upward launch arcs, 3D water splash particles,
// floating rubber duck, streak cash-out multiplier, and 9:16 Share Card snapshot support.
import * as THREE from '../vendor/three.module.js?v=20261229d';
import { observeViewport3D, fitFixedCamera } from './viewport3d.js?v=20261229d';
import { sound } from './audio.js?v=20261229d';
import { shakeEl, hitstop, haptic } from './juice.js?v=20261229d';
import { t, onLangChange } from './i18n.js?v=20261229d';
import { attachWebGLContextHandlers, disposeSceneResources, createPerfController } from './resilience3d.js?v=20261229d';
import {
  applyOutdoorLighting,
  createPBRMaterial,
  getCausticsTexture,
  createNametagTexture,
  getEffectiveDPR,
  getShadowMapSize,
  getMaxAnisotropy,
  onQualityChange,
  disposeSceneOnly
} from './textures3d.js?v=20261229d';

const AI_ROSTER = [
  { id: 'jaesuk',   key: 'member.jaesuk',   avatar: '🦗', color: 0x22c55e, style: 'smart',      bubbleKey: 'fc.aiBubble.jaesuk' },
  { id: 'kwangsoo', key: 'member.kwangsoo', avatar: '🦒', color: 0xf59e0b, style: 'betrayer',   bubbleKey: 'fc.aiBubble.kwangsoo' },
  { id: 'jihyo',    key: 'member.jihyo',    avatar: '🃏', color: 0xf43f5e, style: 'lucky',      bubbleKey: 'fc.aiBubble.jihyo' },
  { id: 'jongkook', key: 'member.jongkook', avatar: '💪', color: 0x3b82f6, style: 'confident',  bubbleKey: 'fc.aiBubble.jongkook' },
  { id: 'haha',     key: 'member.haha',     avatar: '🐧', color: 0xa855f7, style: 'bluffer',    bubbleKey: 'fc.aiBubble.haha' },
  { id: 'sukjin',   key: 'member.sukjin',   avatar: '👃', color: 0x14b8a6, style: 'unlucky',    bubbleKey: 'fc.aiBubble.sukjin' },
  { id: 'somin',    key: 'member.somin',    avatar: '🐸', color: 0xec4899, style: 'chaotic',    bubbleKey: 'fc.aiBubble.somin' }
];

// Quiz bank: every prompt and choice is a localized i18n key!
// answer = index of safe choice (0..3). type = 'quiz' | 'taboo' | 'trap'
const QUIZ_BANK = [
  { q: 'fc.q.0.prompt', opts: ['fc.q.0.a', 'fc.q.0.b', 'fc.q.0.c', 'fc.q.0.d'], answer: 1, type: 'quiz' },
  { q: 'fc.q.1.prompt', opts: ['fc.q.1.a', 'fc.q.1.b', 'fc.q.1.c', 'fc.q.1.d'], answer: 2, type: 'taboo' },
  { q: 'fc.q.2.prompt', opts: ['fc.q.2.a', 'fc.q.2.b', 'fc.q.2.c', 'fc.q.2.d'], answer: 0, type: 'trap' },
  { q: 'fc.q.3.prompt', opts: ['fc.q.3.a', 'fc.q.3.b', 'fc.q.3.c', 'fc.q.3.d'], answer: 3, type: 'quiz' },
  { q: 'fc.q.4.prompt', opts: ['fc.q.4.a', 'fc.q.4.b', 'fc.q.4.c', 'fc.q.4.d'], answer: 1, type: 'taboo' },
  { q: 'fc.q.5.prompt', opts: ['fc.q.5.a', 'fc.q.5.b', 'fc.q.5.c', 'fc.q.5.d'], answer: 2, type: 'trap' },
  { q: 'fc.q.6.prompt', opts: ['fc.q.6.a', 'fc.q.6.b', 'fc.q.6.c', 'fc.q.6.d'], answer: 0, type: 'quiz' },
  { q: 'fc.q.7.prompt', opts: ['fc.q.7.a', 'fc.q.7.b', 'fc.q.7.c', 'fc.q.7.d'], answer: 3, type: 'trap' }
];

const STREAK_MULTS = [1.0, 1.5, 2.2, 3.2, 4.5, 6.0];
const CHAIR_COLORS = [0x38bdf8, 0xf97316, 0x22c55e, 0xf43f5e];
const CHAIR_XS = [-2.55, -0.85, 0.85, 2.55];
const QUESTION_TIME_MS = 6500;
const ROUND_LIMIT = 3;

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

function makeBadgeTexture(letter, bgHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(8, 8, 112, 112, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function makeDeckTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#925b30';
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? '#a16739' : '#855028';
    ctx.fillRect(0, y, 512, 30);
    ctx.fillStyle = '#5c3317';
    ctx.fillRect(0, y + 30, 512, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.needsUpdate = true;
  return tex;
}

export function initFlyingChair(app = {}) {
  const container = document.getElementById('fc-3d-container');
  const startBtn = document.getElementById('fc-start-btn');
  const cashoutBtn = document.getElementById('fc-cashout-btn');
  const roundBadge = document.getElementById('fc-round-badge');
  const streakBadge = document.getElementById('fc-streak-badge');
  const multBadge = document.getElementById('fc-mult-badge');
  const promptEl = document.getElementById('fc-question-text');
  const timerFill = document.getElementById('fc-timer-fill');
  const statusEl = document.getElementById('fc-status-pill');
  const bubblesEl = document.getElementById('fc-ai-bubbles');
  const choicesEl = document.getElementById('fc-choices');
  const choiceBtns = choicesEl ? Array.from(choicesEl.querySelectorAll('.fc-choice-btn')) : [];

  if (!container || !startBtn || !choiceBtns.length) {
    return { onPause() {}, onResume() {}, onModeChange() {} };
  }

  // ==================== 1. State ====================
  const state = {
    matchSeq: 0,
    matchId: '',
    phase: 'idle', // 'idle' | 'question' | 'suspense' | 'launch' | 'between' | 'ended'
    round: 1,
    maxRounds: ROUND_LIMIT,
    safeStreak: 0,
    bestStreak: 0,
    playerAlive: true,
    seats: [], // 4 seats: index 0 = player, 1..3 = AI RM members
    currentQ: null,
    usedQIndices: [],
    questionDeadline: 0,
    questionDuration: QUESTION_TIME_MS,
    inputLocked: true,
    timers: [],
    rafId: null,
    active: false,
    lastTs: 0,
    camShake: 0,
    poolWavePhase: 0,
    lastOutcomeDetail: ''
  };

  function clearTimers() {
    while (state.timers.length) clearTimeout(state.timers.pop());
  }

  function schedule(fn, ms) {
    const id = setTimeout(fn, ms);
    state.timers.push(id);
    return id;
  }

  function loadBestStreak() {
    try {
      return Math.max(0, Number(localStorage.getItem('rm_fc_best_streak_v1')) || 0);
    } catch {
      return 0;
    }
  }

  function saveBestStreak(val) {
    try {
      localStorage.setItem('rm_fc_best_streak_v1', String(Math.max(0, Math.floor(val))));
    } catch {
      // ignore storage errors
    }
  }

  state.bestStreak = loadBestStreak();

  function getMultiplier() {
    return STREAK_MULTS[Math.min(state.safeStreak, STREAK_MULTS.length - 1)] || 1.0;
  }

  // ==================== 2. Three.js Poolside Stage ====================
  let renderer = null;
  let scene = null;
  let camera = null;
  let stopResizeObserver = null;
  let contextLost = false;
  let detachContext = null;
  let perfCtrl = null;
  let useWebGL = true;
  let poolMesh = null;
  let duckGroup = null;
  const chairRigs = []; // 4 chair + avatar + spring launch rigs
  const splashParticles = [];
  const splashRings = [];
  const baseCamPos = new THREE.Vector3(0, 2.35, 7.2);

  function createSplashRing(x, z) {
    const geo = new THREE.RingGeometry(0.18, 0.34, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, -0.58, z);
    scene.add(mesh);
    splashRings.push({ mesh, life: 1.0, maxLife: 1.0 });
  }

  function spawnWaterSplash(x, z, count = 28) {
    if (!scene) return;
    createSplashRing(x, z);
    const dropGeo = new THREE.SphereGeometry(0.11, 8, 8);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0xffffff : 0x7dd3fc,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.25,
        roughness: 0.15,
        transparent: true,
        opacity: 0.95
      });
      const mesh = new THREE.Mesh(dropGeo, mat);
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.8 + Math.random() * 2.1;
      mesh.position.set(x + Math.cos(angle) * 0.2, -0.5, z + Math.sin(angle) * 0.2);
      const scale = 0.55 + Math.random() * 1.15;
      mesh.scale.setScalar(scale);
      scene.add(mesh);
      splashParticles.push({
        mesh,
        vx: Math.cos(angle) * spread,
        vy: 3.6 + Math.random() * 3.8,
        vz: Math.sin(angle) * spread,
        life: 0.95 + Math.random() * 0.45,
        maxLife: 1.3
      });
    }
  }

  function buildChairRig(seatIdx, xPos, chairColor, torsoColor, badgeLetter) {
    const root = new THREE.Group();
    root.position.set(xPos, 0, 0.25);

    // Metallic coiled spring pad underneath the chair (brushed metal PBR!)
    const springGroup = new THREE.Group();
    springGroup.position.set(0, -0.52, 0);
    const coilMat = createPBRMaterial('brushedMetal', { color: 0xe2e8f0, metalness: 0.85, roughness: 0.24 }, { renderer });
    for (let c = 0; c < 3; c++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 24), coilMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = c * 0.13;
      springGroup.add(ring);
    }
    const basePlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.52, 0.08, 20),
      createPBRMaterial('brushedMetal', { color: 0x334155, metalness: 0.65, roughness: 0.35 }, { renderer })
    );
    basePlate.position.y = -0.04;
    springGroup.add(basePlate);
    root.add(springGroup);

    // Launch assembly (chair + seated RM character)
    const rider = new THREE.Group();
    rider.position.set(0, -0.15, 0);
    root.add(rider);

    // Colorful lawn chair seat & backrest
    const chairMat = new THREE.MeshStandardMaterial({ color: chairColor, roughness: 0.3, metalness: 0.16 });
    const frameMat = createPBRMaterial('brushedMetal', { color: 0xf8fafc, roughness: 0.26, metalness: 0.78 }, { renderer });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 0.94), chairMat);
    seat.position.set(0, 0.02, 0);
    seat.castShadow = true;
    rider.add(seat);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.05, 0.14), chairMat);
    backrest.position.set(0, 0.56, -0.44);
    backrest.rotation.x = -0.14;
    backrest.castShadow = true;
    rider.add(backrest);

    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.85), frameMat);
    armL.position.set(-0.56, 0.34, -0.02);
    rider.add(armL);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.85), frameMat);
    armR.position.set(0.56, 0.34, -0.02);
    rider.add(armR);

    // Seated RM Avatar with jersey fabric weave
    const avatarGroup = new THREE.Group();
    avatarGroup.position.set(0, 0.12, 0.04);
    rider.add(avatarGroup);

    const torsoMat = createPBRMaterial('jerseyFabric', { color: torsoColor, roughness: 0.62, metalness: 0.06 }, { renderer, repeatX: 2, repeatY: 2 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.38, 10, 18), torsoMat);
    torso.position.set(0, 0.38, 0);
    torso.castShadow = true;
    avatarGroup.add(torso);

    const badgeTex = createNametagTexture(badgeLetter, '#' + chairColor.toString(16).padStart(6, '0'), renderer);
    const badge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.24),
      new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.72 })
    );
    badge.position.set(0, 0.42, 0.37);
    avatarGroup.add(badge);

    // Arms (raised in panic when flying!)
    const armGeo = new THREE.CapsuleGeometry(0.1, 0.28, 8, 12);
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffdfc4, roughness: 0.5 });
    const leftArm = new THREE.Mesh(armGeo, skinMat);
    leftArm.position.set(-0.46, 0.46, 0.08);
    leftArm.rotation.z = 0.5;
    avatarGroup.add(leftArm);
    const rightArm = new THREE.Mesh(armGeo, skinMat);
    rightArm.position.set(0.46, 0.46, 0.08);
    rightArm.rotation.z = -0.5;
    avatarGroup.add(rightArm);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 20), skinMat);
    head.position.set(0, 1.04, 0.02);
    avatarGroup.add(head);

    // Hair cap
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.43, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.46),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 })
    );
    hair.position.set(0, 1.09, -0.02);
    avatarGroup.add(hair);

    // RM headband
    const headbandMat = new THREE.MeshStandardMaterial({
      color: torsoColor,
      emissive: torsoColor,
      emissiveIntensity: 0.28,
      roughness: 0.35
    });
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.048, 10, 28), headbandMat);
    headband.rotation.x = Math.PI / 2 - 0.14;
    headband.position.set(0, 1.22, 0.01);
    avatarGroup.add(headband);

    // Eyes
    const eyeGeo = new THREE.SphereGeometry(0.055, 10, 10);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.14, 1.07, 0.37);
    avatarGroup.add(eyeL);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.14, 1.07, 0.37);
    avatarGroup.add(eyeR);

    // Highlight halo under player chair (seat 0)
    if (seatIdx === 0) {
      const playerRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.045, 10, 36),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      playerRing.rotation.x = Math.PI / 2;
      playerRing.position.set(0, -0.54, 0);
      root.add(playerRing);
    }

    scene.add(root);

    return {
      seatIdx,
      root,
      rider,
      springGroup,
      torsoMat,
      headbandMat,
      leftArm,
      rightArm,
      avatarGroup,
      launched: false,
      splashed: false,
      launchT: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rotSpeedX: 0,
      rotSpeedZ: 0,
      baseX: xPos
    };
  }

  let causticsTex = null;
  let lightRig = null;
  let unsubscribeQuality = null;

  function init3DStage() {
    try {
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 130);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(getEffectiveDPR());
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      perfCtrl = createPerfController(renderer, { label: 'Chair' });
      detachContext = attachWebGLContextHandlers(renderer, {
        container,
        lostMessage: t('webgl.restoring'),
        onLost: () => { contextLost = true; stopLoop(); },
        onRestored: () => { contextLost = false; stopResizeObserver?.syncSize?.(); try { renderer.render(scene, camera); } catch {} if (app.isActive?.()) startLoop(); }
      });

      // Bright sunny outdoor poolside lighting + PMREM sky reflections + PCFShadowMap (no black sky!)
      lightRig = applyOutdoorLighting(scene, renderer, {
        skyRadius: 95,
        fogColor: 0xdbeafe,
        fogNear: 20,
        fogFar: 68,
        sunPos: [6, 12, 8],
        shadowBounds: 10,
        sunIntensity: 1.85,
        hemiIntensity: 1.25,
        rimIntensity: 0.9
      });

      // Wooden poolside deck (weathered painted wood planks PBR!)
      const deckMat = createPBRMaterial('woodDeck', { roughness: 0.72, metalness: 0.04 }, { renderer, repeatX: 2, repeatY: 1 });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.52, 3.2), deckMat);
      deck.position.set(0, -0.84, 0.42);
      deck.receiveShadow = true;
      scene.add(deck);

      // Numbered deck plaques (1 / 2 / 3 / 4) clearly visible under each chair
      for (let i = 0; i < 4; i++) {
        const plaqueTex = makeBadgeTexture(String(i + 1), '#' + CHAIR_COLORS[i].toString(16).padStart(6, '0'));
        const plaque = new THREE.Mesh(
          new THREE.PlaneGeometry(0.62, 0.62),
          new THREE.MeshBasicMaterial({ map: plaqueTex })
        );
        plaque.rotation.x = -Math.PI / 2;
        plaque.position.set(CHAIR_XS[i], -0.57, 1.32);
        scene.add(plaque);
      }

      // Glossy wet puddle decal next to chair #2 (high-texture visual clue for wet-chair prompts)
      const puddle = new THREE.Mesh(
        new THREE.CircleGeometry(0.72, 28),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.22,
          roughness: 0.04,
          metalness: 0.55,
          transparent: true,
          opacity: 0.82
        })
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.scale.set(1.28, 0.75, 1);
      puddle.position.set(CHAIR_XS[1], -0.568, 0.85);
      scene.add(puddle);

      // Ceramic mosaic poolside coping edge
      const coping = new THREE.Mesh(
        new THREE.BoxGeometry(9.8, 0.16, 0.46),
        createPBRMaterial('poolTile', { roughness: 0.22, metalness: 0.12 }, { renderer, repeatX: 6, repeatY: 1 })
      );
      coping.position.set(0, -0.56, -1.12);
      coping.receiveShadow = true;
      scene.add(coping);

      // Pool floor with scrolling animated caustics
      causticsTex = getCausticsTexture(renderer);
      const poolFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 12),
        new THREE.MeshBasicMaterial({ map: causticsTex })
      );
      poolFloor.rotation.x = -Math.PI / 2;
      poolFloor.position.set(0, -1.25, -6.1);
      scene.add(poolFloor);

      // Sparkling blue swimming pool behind the chairs
      const poolGeo = new THREE.PlaneGeometry(18, 12, 16, 10);
      const poolMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.28,
        roughness: 0.08,
        metalness: 0.26,
        transparent: true,
        opacity: 0.76
      });
      poolMesh = new THREE.Mesh(poolGeo, poolMat);
      poolMesh.rotation.x = -Math.PI / 2;
      poolMesh.position.set(0, -0.62, -6.1);
      scene.add(poolMesh);

      // Prominent glossy yellow rubber duck next to chair #4 (high-texture visual clue!)
      duckGroup = new THREE.Group();
      const duckMat = createPBRMaterial('rubberDuck', { roughness: 0.2, metalness: 0.08 }, { renderer });
      const dBody = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 14), duckMat);
      dBody.scale.set(1.15, 0.85, 1.35);
      dBody.castShadow = true;
      duckGroup.add(dBody);
      const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), duckMat);
      dHead.position.set(0, 0.3, 0.28);
      dHead.castShadow = true;
      duckGroup.add(dHead);
      const beak = new THREE.Mesh(
        new THREE.ConeGeometry(0.095, 0.21, 10),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.32 })
      );
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.28, 0.56);
      duckGroup.add(beak);
      duckGroup.position.set(3.25, -0.4, -1.68);
      duckGroup.rotation.y = -0.55;
      scene.add(duckGroup);

      // Build 4 chairs
      for (let i = 0; i < 4; i++) {
        const rig = buildChairRig(i, CHAIR_XS[i], CHAIR_COLORS[i], i === 0 ? 0xfacc15 : AI_ROSTER[i - 1].color, i === 0 ? '1' : String(i + 1));
        chairRigs.push(rig);
      }

      // Add floating HTML nameplate layer directly over the 3D canvas
      const plateLayer = document.createElement('div');
      plateLayer.id = 'fc-nameplate-layer';
      plateLayer.className = 'fc-nameplate-layer';
      container.appendChild(plateLayer);

      stopResizeObserver = observeViewport3D(container, renderer, camera, (w, h) => {
        renderer.setPixelRatio(getEffectiveDPR());
        const dist = fitFixedCamera(camera, w / h, {
          centerY: 0.5,
          worldWidth: 7.2,
          worldHeight: 3.7,
          elevationRad: 0.22
        });
        baseCamPos.set(0, 0.5 + Math.sin(0.22) * dist, Math.cos(0.22) * dist);
        renderer.render(scene, camera);
      });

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
          if (obj.material?.map) obj.material.map.anisotropy = aniso;
        });
      });
    } catch (err) {
      console.warn('[flying-chair] WebGL unavailable, using DOM fallback:', err);
      useWebGL = false;
      container.innerHTML = `<div class="fc-fallback-grid">${CHAIR_XS.map((_, i) => `<div id="fc-fb-chair-${i}" class="fc-fb-chair">🪑</div>`).join('')}</div>`;
    }
  }

  function resetChairRig(rig) {
    rig.launched = false;
    rig.splashed = false;
    rig.launchT = 0;
    rig.rider.position.set(0, -0.15, 0);
    rig.rider.rotation.set(0, 0, 0);
    rig.rider.visible = true;
    rig.springGroup.scale.set(1, 1, 1);
    rig.leftArm.rotation.z = 0.5;
    rig.rightArm.rotation.z = -0.5;
    const fb = document.getElementById(`fc-fb-chair-${rig.seatIdx}`);
    if (fb) {
      fb.style.transform = '';
      fb.style.opacity = '1';
    }
  }

  function launchChair(seatIdx) {
    const rig = chairRigs[seatIdx];
    if (!rig || rig.launched) return;
    rig.launched = true;
    rig.splashed = false;
    rig.launchT = 0;
    rig.springGroup.scale.set(1, 2.3, 1);
    // Explosive upward & backward arc straight into the pool!
    rig.vx = (Math.random() - 0.5) * 1.4;
    rig.vy = 6.9 + Math.random() * 0.9;
    rig.vz = -4.8 - Math.random() * 0.8;
    rig.rotSpeedX = -5.6 - Math.random() * 1.5;
    rig.rotSpeedZ = (Math.random() - 0.5) * 4.2;
    rig.leftArm.rotation.z = 2.65;
    rig.rightArm.rotation.z = -2.65;
    state.camShake = Math.max(state.camShake, 0.32);

    const fb = document.getElementById(`fc-fb-chair-${seatIdx}`);
    if (fb) {
      fb.style.transform = 'translateY(-120px) rotate(-35deg)';
      fb.style.opacity = '0.25';
    }
  }

  const projVec = new THREE.Vector3();

  function colorHex(num) {
    return '#' + (Number(num) || 0).toString(16).padStart(6, '0');
  }

  function renderNameplates() {
    const layer = document.getElementById('fc-nameplate-layer');
    if (!layer) return;
    layer.innerHTML = '';
    state.seats.forEach((seat, idx) => {
      const plate = document.createElement('div');
      plate.className = `fc-nameplate${idx === 0 ? ' is-player' : ''}`;
      plate.dataset.seat = String(idx);
      const hex = colorHex(seat.color);
      if (idx === 0) {
        const youLabel = t('fc.youLabel');
        const showName = seat.name && seat.name !== youLabel ? `${youLabel} · ${seat.name}` : youLabel;
        plate.innerHTML = `<span class="fc-np-arrow" aria-hidden="true">▼</span><span class="fc-np-pill is-player"><span class="fc-np-dot" style="background:${hex}"></span><span class="fc-np-text"></span></span>`;
        plate.querySelector('.fc-np-text').textContent = showName;
      } else {
        const label = seat.key ? t(seat.key) : seat.name;
        plate.innerHTML = `<span class="fc-np-pill"><span class="fc-np-dot" style="background:${hex}"></span><span class="fc-np-text"></span></span>`;
        plate.querySelector('.fc-np-text').textContent = label;
      }
      layer.appendChild(plate);
    });
  }

  function updateNameplatePositions() {
    if (!camera || !container) return;
    const layer = document.getElementById('fc-nameplate-layer');
    if (!layer) return;
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    const plates = layer.children;
    for (let i = 0; i < plates.length; i++) {
      const rig = chairRigs[i];
      const plate = plates[i];
      if (!rig || !plate) continue;
      if (rig.launched && rig.rider.position.y < -0.5) {
        plate.style.opacity = '0';
        continue;
      }
      projVec.set(
        rig.baseX + rig.rider.position.x,
        rig.rider.position.y + 1.85,
        rig.rider.position.z + 0.25
      );
      projVec.project(camera);
      const px = (projVec.x * 0.5 + 0.5) * w;
      const py = (-projVec.y * 0.5 + 0.5) * h;
      plate.style.opacity = '1';
      plate.style.left = `${px.toFixed(1)}px`;
      plate.style.top = `${Math.max(18, Math.min(h - 14, py)).toFixed(1)}px`;
    }
  }

  function syncSeatAppearances() {
    state.seats.forEach((seat, idx) => {
      const rig = chairRigs[idx];
      if (!rig) return;
      rig.torsoMat?.color?.setHex(seat.color);
      rig.headbandMat?.color?.setHex(seat.color);
      rig.headbandMat?.emissive?.setHex(seat.color);
      const fb = document.getElementById(`fc-fb-chair-${idx}`);
      if (fb) fb.textContent = seat.avatar;
    });
    renderNameplates();
  }

  // ==================== 3. UI Helpers ====================
  function updateHud() {
    if (roundBadge) {
      roundBadge.textContent = t('fc.roundBadge', { r: Math.min(state.round, state.maxRounds), max: state.maxRounds });
    }
    if (streakBadge) {
      streakBadge.textContent = t('fc.streakBadge', { n: state.safeStreak, best: state.bestStreak });
    }
    if (multBadge) {
      multBadge.textContent = t('fc.multBadge', { m: getMultiplier().toFixed(1) });
    }
    if (cashoutBtn) {
      const canCash = state.playerAlive && state.safeStreak >= 1 && (state.phase === 'between' || state.phase === 'question');
      cashoutBtn.hidden = !canCash;
      cashoutBtn.disabled = !canCash;
      if (canCash) {
        cashoutBtn.textContent = t('fc.cashoutBtn', { m: getMultiplier().toFixed(1) });
      }
    }
    choiceBtns.forEach((btn) => {
      btn.disabled = state.inputLocked || state.phase !== 'question';
    });
  }

  function setStatus(text, tone = 'normal') {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
  }

  function clearAiBubbles() {
    if (bubblesEl) bubblesEl.innerHTML = '';
  }

  function renderAiBubbles(entries) {
    if (!bubblesEl) return;
    bubblesEl.innerHTML = '';
    entries.forEach((item) => {
      const pill = document.createElement('span');
      pill.className = `fc-ai-bubble${item.tone ? ` is-${item.tone}` : ''}`;
      if (item.dotColor) {
        pill.style.borderColor = item.dotColor;
        const nameTag = item.name ? document.createElement('strong') : null;
        if (nameTag) {
          nameTag.className = 'fc-bubble-name';
          nameTag.style.background = item.dotColor;
          nameTag.textContent = item.name;
          pill.appendChild(nameTag);
        } else {
          const dot = document.createElement('span');
          dot.className = 'fc-bubble-dot';
          dot.style.background = item.dotColor;
          pill.appendChild(dot);
        }
      }
      const txt = document.createElement('span');
      txt.textContent = item.text;
      pill.appendChild(txt);
      bubblesEl.appendChild(pill);
    });
  }

  function renderQuestion(qObj) {
    if (!promptEl || !qObj) return;
    const prefix = qObj.type === 'trap' ? '🚨 ' : qObj.type === 'taboo' ? '🙊 ' : '🎬 ';
    promptEl.textContent = prefix + t(qObj.q);
    choiceBtns.forEach((btn, idx) => {
      btn.classList.remove('is-selected', 'is-safe', 'is-danger');
      const lbl = btn.querySelector('.fc-choice-text');
      if (lbl) lbl.textContent = t(qObj.opts[idx]);
      btn.disabled = false;
    });
  }

  // ==================== 4. Game Flow ====================
  function buildSeats() {
    const rawProf = app.getProfile?.() || {};
    const playerName = rawProf.name ? rawProf.name : t('member.challenger');
    const picks = shuffleArray(AI_ROSTER).slice(0, 3);
    state.seats = [
      { id: 'player', isHuman: true, name: playerName, avatar: rawProf.avatar || '🏃', color: 0xfacc15, alive: true },
      ...picks.map((m) => ({
        id: m.id,
        isHuman: false,
        key: m.key,
        name: t(m.key),
        avatar: m.avatar,
        color: m.color,
        style: m.style,
        bubbleKey: m.bubbleKey,
        alive: true
      }))
    ];
    syncSeatAppearances();
    chairRigs.forEach(resetChairRig);
  }

  function pickNextQuestion() {
    let available = QUIZ_BANK.map((_, i) => i).filter((i) => !state.usedQIndices.includes(i));
    if (!available.length) {
      state.usedQIndices = [];
      available = QUIZ_BANK.map((_, i) => i);
    }
    const idx = pickRandom(available);
    state.usedQIndices.push(idx);
    return QUIZ_BANK[idx];
  }

  function startMatch() {
    sound.unlockAudio();
    sound.playTick();
    clearTimers();
    state.matchSeq += 1;
    state.matchId = `fc_${Date.now()}_${state.matchSeq}`;
    state.round = 1;
    state.safeStreak = 0;
    state.playerAlive = true;
    state.usedQIndices = [];
    buildSeats();
    clearAiBubbles();
    startBtn.textContent = t('fc.restartBtn');
    beginRound();
  }

  function beginRound() {
    clearTimers();
    state.currentQ = pickNextQuestion();
    state.phase = 'question';
    state.inputLocked = false;
    state.questionDuration = Math.max(4600, QUESTION_TIME_MS - (state.round - 1) * 550);
    state.questionDeadline = performance.now() + state.questionDuration;
    if (timerFill) timerFill.style.transform = 'scaleX(1)';

    renderQuestion(state.currentQ);
    setStatus(t('fc.promptHint', { r: state.round }), 'active');

    // AI bluff / reaction bubbles appear quickly so the round feels alive!
    const aiPreview = state.seats.slice(1).filter((s) => s.alive).map((s) => ({
      dotColor: colorHex(s.color),
      name: t(s.key),
      text: t(s.bubbleKey)
    }));
    renderAiBubbles(aiPreview);
    updateHud();

    schedule(() => {
      if (state.phase === 'question' && !state.inputLocked) {
        handleChoice(-1); // Timeout!
      }
    }, state.questionDuration + 30);
  }

  async function handleChoice(choiceIdx) {
    if (state.phase !== 'question' || state.inputLocked) return;
    state.inputLocked = true;
    state.phase = 'suspense';
    clearTimers();
    if (timerFill) timerFill.style.transform = 'scaleX(0)';
    sound.unlockAudio();
    sound.playClap?.(false);

    if (choiceIdx >= 0 && choiceBtns[choiceIdx]) {
      choiceBtns[choiceIdx].classList.add('is-selected');
    }
    choiceBtns.forEach((b) => { b.disabled = true; });
    updateHud();

    // Mechanical click + brief dramatic suspense pause!
    setStatus(t('fc.suspense'), 'suspense');
    await hitstop(620);

    if (state.phase !== 'suspense') return;
    state.phase = 'launch';

    const safeIdx = state.currentQ.answer;
    const isBetrayalTrap = state.currentQ.type === 'trap' && Math.random() < 0.22;
    const playerSafe = choiceIdx === safeIdx && !isBetrayalTrap;

    // Color-code answer pills
    choiceBtns.forEach((b, idx) => {
      if (idx === safeIdx) b.classList.add('is-safe');
      else if (idx === choiceIdx) b.classList.add('is-danger');
    });

    // Determine which AI seats get launched this round
    const launchList = [];
    const bubbleResults = [];

    if (!playerSafe) {
      state.playerAlive = false;
      launchList.push(0);
      bubbleResults.push({
        dotColor: colorHex(state.seats[0]?.color || 0xfacc15),
        name: t('fc.youLabel'),
        text: isBetrayalTrap ? t('fc.betrayedTag') : choiceIdx < 0 ? t('fc.timeoutTag') : t('fc.splashedTag'),
        tone: 'danger'
      });
    } else {
      state.safeStreak += 1;
      if (state.safeStreak > state.bestStreak) {
        state.bestStreak = state.safeStreak;
        saveBestStreak(state.bestStreak);
      }
      bubbleResults.push({
        dotColor: colorHex(state.seats[0]?.color || 0xfacc15),
        name: t('fc.youLabel'),
        text: t('fc.safeTag'),
        tone: 'win'
      });
    }

    state.seats.slice(1).forEach((seat, aiOffset) => {
      const seatIdx = aiOffset + 1;
      if (!seat.alive) return;
      const surviveChance = seat.style === 'smart' ? 0.68 : seat.style === 'lucky' ? 0.65 : seat.style === 'unlucky' ? 0.32 : 0.48;
      if (Math.random() > surviveChance) {
        seat.alive = false;
        launchList.push(seatIdx);
        bubbleResults.push({
          dotColor: colorHex(seat.color),
          name: t(seat.key),
          text: t('fc.aiSplashed', { name: t(seat.key) }),
          tone: 'danger'
        });
      }
    });

    renderAiBubbles(bubbleResults);

    // Fire spring-loaded flying chairs!
    if (launchList.length > 0) {
      sound.playMiss?.();
      haptic([40, 35, 70]);
      shakeEl(container, launchList.includes(0) ? 14 : 7, 320);
      launchList.forEach((sIdx) => launchChair(sIdx));
    } else {
      sound.playCatch?.(state.safeStreak);
      haptic([20, 20]);
    }

    if (!playerSafe) {
      const caption = isBetrayalTrap
        ? t('fc.betrayedCaption')
        : choiceIdx < 0
          ? t('fc.timeoutCaption')
          : t('fc.splashCaption');
      setStatus(caption, 'danger');
      app.showVarietyCaption?.(caption, 'danger');
      state.lastOutcomeDetail = caption;
      updateHud();
      schedule(() => finishMatch(false, 'splashed'), 1450);
      return;
    }

    const safeMsg = t('fc.roundSafe', { m: getMultiplier().toFixed(1) });
    setStatus(safeMsg, 'win');
    app.showVarietyCaption?.(safeMsg, 'win');
    sound.playCatch?.(state.safeStreak);
    updateHud();

    if (state.round >= state.maxRounds) {
      schedule(() => finishMatch(true, 'survived'), 1200);
    } else {
      state.phase = 'between';
      state.round += 1;
      updateHud();
      schedule(() => {
        if (state.phase === 'between') beginRound();
      }, 1550);
    }
  }

  function cashOutEarly() {
    if (!state.playerAlive || state.safeStreak < 1) return;
    if (state.phase !== 'between' && state.phase !== 'question') return;
    clearTimers();
    sound.unlockAudio();
    sound.playMouseCombo?.(3);
    finishMatch(true, 'cashout');
  }

  function finishMatch(won, reason) {
    state.phase = 'ended';
    state.inputLocked = true;
    clearTimers();
    const mult = getMultiplier();
    const tier = won
      ? (reason === 'survived' || mult >= 3.0 ? 'specialWin' : mult >= 2.0 ? 'difficultWin' : 'normalWin')
      : (state.safeStreak === 0 ? 'difficultLoss' : 'normalLoss');

    const detail = reason === 'cashout'
      ? t('fc.detailCashout', { n: state.safeStreak, m: mult.toFixed(1) })
      : reason === 'survived'
        ? t('fc.detailSurvived', { m: mult.toFixed(1) })
        : t('fc.detailSplashed', { r: state.round });

    if (won) {
      const msg = reason === 'cashout' ? t('fc.cashoutWin', { m: mult.toFixed(1) }) : t('fc.fullWin', { m: mult.toFixed(1) });
      setStatus(msg, 'win');
      app.showVarietyCaption?.(msg, 'win');
    } else {
      setStatus(state.lastOutcomeDetail || t('fc.splashCaption'), 'danger');
    }

    startBtn.textContent = t('fc.playAgainBtn');
    updateHud();

    app.recordGameOutcome?.({
      gameId: 'flyingchair',
      matchKey: state.matchId,
      outcome: won ? 'win' : 'loss',
      tier,
      detail
    });
  }

  // ==================== 5. Animation Loop ====================
  function renderLoop(ts) {
    if (!state.active) {
      state.rafId = null;
      return;
    }
    const dt = perfCtrl ? perfCtrl.tick(ts) : (state.lastTs ? Math.min(0.05, Math.max(0.001, (ts - state.lastTs) / 1000)) : 0.016);
    state.lastTs = ts;
    state.poolWavePhase += dt;

    // Timer bar
    if (state.phase === 'question' && timerFill) {
      const rem = Math.max(0, state.questionDeadline - ts);
      timerFill.style.transform = `scaleX(${Math.max(0, Math.min(1, rem / Math.max(1, state.questionDuration))).toFixed(3)})`;
    }

    if (useWebGL && renderer && scene && camera) {
      // Gentle water caustics shimmer & bobbing rubber duck
      if (causticsTex) {
        causticsTex.offset.x = (state.poolWavePhase * 0.05) % 1;
        causticsTex.offset.y = (state.poolWavePhase * 0.035) % 1;
      }
      if (duckGroup) {
        duckGroup.position.y = -0.46 + Math.sin(state.poolWavePhase * 2.1) * 0.045;
        duckGroup.rotation.z = Math.sin(state.poolWavePhase * 1.6) * 0.08;
      }

      // Camera micro-shake on launch
      if (state.camShake > 0.004) {
        state.camShake = Math.max(0, state.camShake - dt * 1.2);
        camera.position.set(
          baseCamPos.x + (Math.random() - 0.5) * state.camShake,
          baseCamPos.y + (Math.random() - 0.5) * state.camShake * 0.8,
          baseCamPos.z
        );
      } else {
        camera.position.copy(baseCamPos);
      }

      // Chair launch physics & idle breathing
      for (let i = 0; i < chairRigs.length; i++) {
        const rig = chairRigs[i];
        if (rig.launched) {
          rig.launchT += dt;
          const tSec = rig.launchT;
          rig.rider.position.x = rig.vx * tSec;
          rig.rider.position.y = -0.15 + rig.vy * tSec - 6.6 * tSec * tSec;
          rig.rider.position.z = rig.vz * tSec;
          rig.rider.rotation.x = rig.rotSpeedX * tSec;
          rig.rider.rotation.z = rig.rotSpeedZ * tSec;

          // Water splash trigger!
          if (!rig.splashed && rig.rider.position.y <= -0.58 && tSec > 0.25) {
            rig.splashed = true;
            spawnWaterSplash(rig.baseX + rig.rider.position.x, rig.rider.position.z, 30);
            sound.playClap?.(true);
            state.camShake = Math.max(state.camShake, 0.22);
          }
          if (rig.rider.position.y < -1.8) {
            rig.rider.visible = false;
          }
        } else {
          // Subtle idle bounce
          const bob = Math.sin(state.poolWavePhase * 2.4 + i * 1.1) * 0.025;
          rig.rider.position.y = -0.15 + bob;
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
        p.vy -= 11.5 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
      }

      // Expanding water rings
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
        const s = 1 + (1 - r.life) * 3.8;
        r.mesh.scale.setScalar(s);
        r.mesh.material.opacity = Math.max(0, r.life * 0.85);
      }

      renderer.render(scene, camera);
      updateNameplatePositions();
    }

    state.rafId = requestAnimationFrame(renderLoop);
  }

  function startLoop() {
    if (state.rafId || contextLost) return;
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

  // ==================== 6. Listeners ====================
  startBtn.addEventListener('click', startMatch);
  cashoutBtn?.addEventListener('click', cashOutEarly);
  choiceBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => handleChoice(idx));
  });

  onLangChange(() => {
    startBtn.textContent = state.phase === 'ended' ? t('fc.playAgainBtn') : (state.phase === 'idle' ? t('fc.startBtn') : t('fc.restartBtn'));
    if (state.phase === 'idle') {
      if (promptEl) promptEl.textContent = t('fc.readyPrompt');
      setStatus(t('fc.readyHint'), 'normal');
    } else if (state.currentQ) {
      renderQuestion(state.currentQ);
    }
    renderNameplates();
    updateHud();
  });

  // Boot scene
  init3DStage();
  buildSeats();
  if (promptEl) promptEl.textContent = t('fc.readyPrompt');
  setStatus(t('fc.readyHint'), 'normal');
  updateHud();

  return {
    onResume() {
      startLoop();
      updateHud();
    },
    onPause() {
      stopLoop();
      clearTimers();
      if (state.phase === 'question' || state.phase === 'suspense' || state.phase === 'between') {
        state.phase = 'idle';
        state.inputLocked = true;
        chairRigs.forEach(resetChairRig);
        clearAiBubbles();
        if (promptEl) promptEl.textContent = t('fc.readyPrompt');
        setStatus(t('fc.readyHint'), 'normal');
        updateHud();
      }
    },
    onModeChange() {
      updateHud();
    },
    destroy() {
      stopLoop();
      clearTimers();
      stopResizeObserver?.disconnect?.();
      if (typeof stopResizeObserver === 'function') stopResizeObserver();
      unsubscribeQuality?.();
      disposeSceneOnly(scene);
      detachContext?.();
      detachContext = null;
      disposeSceneResources(scene, renderer);
    }
  };
}
