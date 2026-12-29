// Running Man Games — 10th Mini-Game: Cham Cham Cham (참참참 / 參參參)
// Fast Korean variety-show reaction & psychology duel with 3D Three.js stage,
// spring head-turn / toy foam hammer physics, RM AI personalities, swipe + D-pad controls.
import * as THREE from '../vendor/three.module.js?v=20261229d';
import { observeViewport3D, fitFixedCamera } from './viewport3d.js?v=20261229d';
import { sound } from './audio.js?v=20261229d';
import { shakeEl, hitstop, haptic } from './juice.js?v=20261229d';
import { t, onLangChange } from './i18n.js?v=20261229d';
import { attachWebGLContextHandlers, disposeSceneResources, createPerfController } from './resilience3d.js?v=20261229d';
import {
  getPBRSet,
  createStudioEnvironment,
  getEffectiveDPR,
  getShadowMapSize,
  getMaxAnisotropy,
  onQualityChange
} from './textures3d.js?v=20261229d';

const DIRS = ['left', 'up', 'down', 'right'];
const DIR_ARROWS = { left: '←', up: '↑', down: '↓', right: '→' };
const DIR_HEAD_ANGLES = {
  left:  { y: -0.78, x:  0.04, z:  0.08 },
  right: { y:  0.78, x:  0.04, z: -0.08 },
  up:    { y:  0.0,  x: -0.52, z:  0.0 },
  down:  { y:  0.0,  x:  0.54, z:  0.0 },
  center:{ y:  0.0,  x:  0.0,  z:  0.0 }
};

const OPPONENTS = [
  { id: 'jaesuk',   key: 'member.jaesuk',   avatar: '🦗', color: 0x22c55e, style: 'strategic',   feints: 1, baseTempo: 460 },
  { id: 'kwangsoo', key: 'member.kwangsoo', avatar: '🦒', color: 0xf59e0b, style: 'bluff',       feints: 2, baseTempo: 520 },
  { id: 'jihyo',    key: 'member.jihyo',    avatar: '🃏', color: 0xf43f5e, style: 'sharp',       feints: 2, baseTempo: 430 },
  { id: 'jongkook', key: 'member.jongkook', avatar: '💪', color: 0x3b82f6, style: 'speedy',      feints: 1, baseTempo: 380 },
  { id: 'haha',     key: 'member.haha',     avatar: '🐧', color: 0xa855f7, style: 'trickster',   feints: 2, baseTempo: 440 },
  { id: 'sukjin',   key: 'member.sukjin',   avatar: '👃', color: 0x14b8a6, style: 'predictable', feints: 1, baseTempo: 540 },
  { id: 'somin',    key: 'member.somin',    avatar: '🐸', color: 0xec4899, style: 'chaotic',     feints: 2, baseTempo: 410 }
];

const CHANT_KEY_LIST = ['cham.chant1', 'cham.chant2', 'cham.chant3'];
const SWIPE_THRESHOLD = 28;
const REACT_WINDOW_MS = 1650;
const ROUND_LIMIT = 3;

function createSpring(value = 0) {
  return { x: value, v: 0, target: value };
}

function stepSpring(s, dt, stiffness = 210, damping = 18) {
  const f = (s.target - s.x) * stiffness - s.v * damping;
  s.v += f * dt;
  s.x += s.v * dt;
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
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

export function initChamChamCham(app = {}) {
  const container = document.getElementById('cham-3d-container');
  const startBtn = document.getElementById('cham-start-btn');
  const modeSel = document.getElementById('cham-mode-select');
  const oppSel = document.getElementById('cham-opponent-select');
  const roleBadge = document.getElementById('cham-role-badge');
  const scoreBadge = document.getElementById('cham-score-badge');
  const streakBadge = document.getElementById('cham-streak-badge');
  const statusEl = document.getElementById('cham-status-pill');
  const chantEl = document.getElementById('cham-chant-text');
  const timerFill = document.getElementById('cham-timer-fill');
  const dpadBtns = Array.from(document.querySelectorAll('#cham-dpad .cham-dir-btn'));

  if (!container || !startBtn || !dpadBtns.length) {
    return { onPause() {}, onResume() {}, onModeChange() {} };
  }

  // ==================== 1. State ====================
  const state = {
    matchSeq: 0,
    matchId: '',
    phase: 'idle', // 'idle' | 'chant' | 'input' | 'reveal' | 'ended'
    mode: 'match', // 'match' (3 rounds) | 'streak' (endless rush)
    role: 'attack', // 'attack' | 'defense'
    opponent: OPPONENTS[0],
    round: 1,
    maxRounds: ROUND_LIMIT,
    playerScore: 0,
    aiScore: 0,
    streak: 0,
    bestStreak: 0,
    lastPlayerDir: null,
    lastAiDir: null,
    playerHistory: [],
    aiHistory: [],
    inputLocked: true,
    inputDeadline: 0,
    inputDuration: REACT_WINDOW_MS,
    timers: [],
    rafId: null,
    active: false,
    lastTs: 0,
    hitFlash: 0,
    hammerImpact: 0,
    pointerStart: null
  };

  function clearTimers() {
    while (state.timers.length) {
      clearTimeout(state.timers.pop());
    }
  }

  function schedule(fn, ms) {
    const id = setTimeout(fn, ms);
    state.timers.push(id);
    return id;
  }

  function loadBestStreak() {
    try {
      return Math.max(0, Number(localStorage.getItem('rm_cham_best_streak_v1')) || 0);
    } catch {
      return 0;
    }
  }

  function saveBestStreak(val) {
    try {
      localStorage.setItem('rm_cham_best_streak_v1', String(Math.max(0, Math.floor(val))));
    } catch {
      // ignore storage errors
    }
  }

  state.bestStreak = loadBestStreak();

  // ==================== 2. Three.js Stage ====================
  let renderer = null;
  let scene = null;
  let camera = null;
  let stopResizeObserver = null;
  let contextLost = false;
  let detachContext = null;
  let unsubQuality = null;
  let perfCtrl = null;
  let opponentGroup = null;
  let headGroup = null;
  let torsoMesh = null;
  let headbandMesh = null;
  let hammerPivot = null;
  let pointerHand = null;
  let bonkRing = null;
  let leftEye = null;
  let rightEye = null;
  let mouthMesh = null;
  let stageSpot = null;
  let useWebGL = true;

  const springs = {
    headY: createSpring(0),
    headX: createSpring(0),
    headZ: createSpring(0),
    bodyY: createSpring(0),
    bodyScaleY: createSpring(1),
    hammerX: createSpring(0),
    hammerY: createSpring(0),
    hammerRotZ: createSpring(0.55),
    hammerRotX: createSpring(0.1),
    handX: createSpring(0),
    handY: createSpring(-0.5),
    handZ: createSpring(1.9),
    ringScale: createSpring(0.01)
  };

  function buildOpponentColorHex(num) {
    return `#${num.toString(16).padStart(6, '0')}`;
  }

  function init3DStage() {
    try {
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 60);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      });
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(getEffectiveDPR(2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      const envTex = createStudioEnvironment(renderer);
      if (envTex) {
        scene.environment = envTex;
        if ('environmentIntensity' in scene) scene.environmentIntensity = 0.78;
      }
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      perfCtrl = createPerfController(renderer, { label: 'Cham' });
      detachContext = attachWebGLContextHandlers(renderer, {
        container,
        lostMessage: t('webgl.restoring'),
        onLost: () => {
          contextLost = true;
          stopLoop();
        },
        onRestored: () => {
          contextLost = false;
          stopResizeObserver?.syncSize?.();
          try { renderer.render(scene, camera); } catch {}
          if (app.isActive?.()) startLoop();
        }
      });

      // Studio lighting (royal blue broadcast spotlight)
      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f2554, 1.35);
      scene.add(hemi);

      const shadowSize = Math.min((window.innerWidth || 1024) < 768 ? 512 : 1024, getShadowMapSize() || 1024);
      stageSpot = new THREE.DirectionalLight(0xffffff, 1.85);
      stageSpot.position.set(2.8, 5.4, 5.2);
      stageSpot.castShadow = true;
      stageSpot.shadow.mapSize.set(shadowSize, shadowSize);
      scene.add(stageSpot);

      const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
      rimLight.position.set(-4.2, 2.5, -2.5);
      scene.add(rimLight);

      const warmAccent = new THREE.PointLight(0xfacc15, 0.85, 12);
      warmAccent.position.set(2.5, 1.6, 2.8);
      scene.add(warmAccent);

      const stonePBR = getPBRSet('stonePlaza', { repeatX: 2, repeatY: 2 });
      const metalPBR = getPBRSet('brushedMetal', { repeatX: 4, repeatY: 1 });
      const jerseyPBR = getPBRSet('jerseyFabric', { repeatX: 2, repeatY: 2 });
      const maxAniso = getMaxAnisotropy(renderer);
      [stonePBR, metalPBR, jerseyPBR].forEach((set) => {
        if (!set) return;
        for (const k of ['map', 'roughnessMap', 'bumpMap', 'normalMap']) {
          if (set[k]) {
            set[k].anisotropy = maxAniso;
            set[k].userData = { ...(set[k].userData || {}), sharedTexture: true };
          }
        }
      });

      // Podium floor
      const podiumGeo = new THREE.CylinderGeometry(2.35, 2.6, 0.42, 48);
      const podiumMat = new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        map: stonePBR?.map || null,
        roughnessMap: stonePBR?.roughnessMap || null,
        bumpMap: stonePBR?.bumpMap || null,
        bumpScale: 0.025,
        roughness: 0.34,
        metalness: 0.32
      });
      const podium = new THREE.Mesh(podiumGeo, podiumMat);
      podium.position.set(0, -1.52, 0);
      podium.receiveShadow = true;
      scene.add(podium);

      const trimGeo = new THREE.TorusGeometry(2.36, 0.045, 14, 64);
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0x854d0e,
        emissiveIntensity: 0.38,
        roughnessMap: metalPBR?.roughnessMap || null,
        bumpMap: metalPBR?.bumpMap || null,
        bumpScale: 0.015,
        roughness: 0.24,
        metalness: 0.82
      });
      const trim = new THREE.Mesh(trimGeo, trimMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.set(0, -1.31, 0);
      scene.add(trim);

      // RM Opponent character
      opponentGroup = new THREE.Group();
      opponentGroup.position.set(0, -0.08, -0.15);
      scene.add(opponentGroup);

      // Torso (jersey)
      const torsoGeo = new THREE.CapsuleGeometry(0.68, 0.72, 12, 24);
      const torsoMat = new THREE.MeshStandardMaterial({
        color: state.opponent.color,
        roughnessMap: jerseyPBR?.roughnessMap || null,
        bumpMap: jerseyPBR?.bumpMap || null,
        bumpScale: 0.022,
        roughness: 0.62,
        metalness: 0.08
      });
      torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
      torsoMesh.position.set(0, -0.58, 0);
      torsoMesh.castShadow = true;
      opponentGroup.add(torsoMesh);

      if (typeof unsubQuality === 'function') unsubQuality();
      unsubQuality = onQualityChange(() => {
        if (!renderer) return;
        renderer.setPixelRatio(getEffectiveDPR(2));
        const s = Math.min((window.innerWidth || 1024) < 768 ? 512 : 1024, getShadowMapSize() || 1024);
        if (stageSpot?.shadow) {
          stageSpot.shadow.mapSize.set(s, s);
          stageSpot.shadow.map?.dispose?.();
          stageSpot.shadow.map = null;
        }
        const a = getMaxAnisotropy(renderer);
        scene?.traverse?.((obj) => {
          const m = obj.material;
          if (m && m.map) { m.map.anisotropy = a; m.map.needsUpdate = true; }
        });
      });

      // Front R badge chest patch
      const badgeTex = makeBadgeTexture('R', '#0f172a');
      const badgeGeo = new THREE.PlaneGeometry(0.56, 0.56);
      const badgeMat = new THREE.MeshStandardMaterial({
        map: badgeTex,
        roughness: 0.4,
        metalness: 0.1
      });
      const badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
      badgeMesh.position.set(0, -0.45, 0.67);
      opponentGroup.add(badgeMesh);

      // Shoulders / cute stubby arms
      const armGeo = new THREE.CapsuleGeometry(0.18, 0.36, 8, 16);
      const armMat = new THREE.MeshStandardMaterial({ color: 0xfde2c4, roughness: 0.5 });
      const leftArm = new THREE.Mesh(armGeo, armMat);
      leftArm.position.set(-0.84, -0.52, 0.1);
      leftArm.rotation.z = 0.42;
      opponentGroup.add(leftArm);
      const rightArm = new THREE.Mesh(armGeo, armMat);
      rightArm.position.set(0.84, -0.52, 0.1);
      rightArm.rotation.z = -0.42;
      opponentGroup.add(rightArm);

      // Head group (pivots cleanly at the neck)
      headGroup = new THREE.Group();
      headGroup.position.set(0, 0.35, 0);
      opponentGroup.add(headGroup);

      const skinMat = new THREE.MeshStandardMaterial({ color: 0xffdfc4, roughness: 0.52, metalness: 0.04 });
      const headGeo = new THREE.SphereGeometry(0.74, 32, 24);
      const headMesh = new THREE.Mesh(headGeo, skinMat);
      headMesh.scale.set(1.02, 0.98, 0.95);
      headMesh.position.set(0, 0.48, 0);
      headGroup.add(headMesh);

      // Ears (cute variety character silhouette so head turns read clearly)
      const earGeo = new THREE.SphereGeometry(0.18, 16, 12);
      const leftEar = new THREE.Mesh(earGeo, skinMat);
      leftEar.position.set(-0.72, 0.46, 0);
      headGroup.add(leftEar);
      const rightEar = new THREE.Mesh(earGeo, skinMat);
      rightEar.position.set(0.72, 0.46, 0);
      headGroup.add(rightEar);

      // Hair cap
      const hairGeo = new THREE.SphereGeometry(0.755, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.48);
      const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
      const hair = new THREE.Mesh(hairGeo, hairMat);
      hair.position.set(0, 0.56, -0.04);
      headGroup.add(hair);

      // Colored RM headband
      const bandGeo = new THREE.TorusGeometry(0.71, 0.075, 12, 36);
      const bandMat = new THREE.MeshStandardMaterial({
        color: state.opponent.color,
        emissive: state.opponent.color,
        emissiveIntensity: 0.25,
        roughness: 0.35
      });
      headbandMesh = new THREE.Mesh(bandGeo, bandMat);
      headbandMesh.rotation.x = Math.PI / 2 - 0.14;
      headbandMesh.position.set(0, 0.78, 0.01);
      headGroup.add(headbandMesh);

      // Nose (prominent so facing direction is instantly readable!)
      const noseGeo = new THREE.SphereGeometry(0.14, 16, 12);
      const noseMat = new THREE.MeshStandardMaterial({ color: 0xf4a988, roughness: 0.45 });
      const nose = new THREE.Mesh(noseGeo, noseMat);
      nose.position.set(0, 0.42, 0.71);
      nose.scale.set(0.95, 0.85, 1.35);
      headGroup.add(nose);

      // Expressive eyes
      const eyeGeo = new THREE.SphereGeometry(0.095, 14, 12);
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });
      leftEye = new THREE.Mesh(eyeGeo, eyeMat);
      leftEye.position.set(-0.24, 0.58, 0.64);
      headGroup.add(leftEye);
      rightEye = new THREE.Mesh(eyeGeo, eyeMat);
      rightEye.position.set(0.24, 0.58, 0.64);
      headGroup.add(rightEye);

      // Blush cheeks
      const cheekGeo = new THREE.CircleGeometry(0.11, 16);
      const cheekMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.45 });
      const leftCheek = new THREE.Mesh(cheekGeo, cheekMat);
      leftCheek.position.set(-0.42, 0.38, 0.58);
      leftCheek.rotation.y = -0.5;
      headGroup.add(leftCheek);
      const rightCheek = new THREE.Mesh(cheekGeo, cheekMat);
      rightCheek.position.set(0.42, 0.38, 0.58);
      rightCheek.rotation.y = 0.5;
      headGroup.add(rightCheek);

      // Mouth
      const mouthGeo = new THREE.TorusGeometry(0.14, 0.032, 8, 20, Math.PI);
      const mouthMat = new THREE.MeshBasicMaterial({ color: 0x7c2d12 });
      mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
      mouthMesh.position.set(0, 0.28, 0.66);
      mouthMesh.rotation.z = Math.PI;
      headGroup.add(mouthMesh);

      // Iconic Toy Foam Hammer (뿅망치)
      hammerPivot = new THREE.Group();
      hammerPivot.position.set(1.45, -0.35, 1.35);
      scene.add(hammerPivot);

      const handleGeo = new THREE.CylinderGeometry(0.085, 0.1, 1.25, 16);
      const handleMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.35 });
      const handle = new THREE.Mesh(handleGeo, handleMat);
      handle.position.set(0, 0.6, 0);
      hammerPivot.add(handle);

      const hHeadGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.96, 20);
      const hHeadMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.32, metalness: 0.08 });
      const hHead = new THREE.Mesh(hHeadGeo, hHeadMat);
      hHead.rotation.z = Math.PI / 2;
      hHead.position.set(0, 1.22, 0);
      hammerPivot.add(hHead);

      const capGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.14, 20);
      const capMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });
      const capL = new THREE.Mesh(capGeo, capMat);
      capL.rotation.z = Math.PI / 2;
      capL.position.set(-0.48, 1.22, 0);
      hammerPivot.add(capL);
      const capR = new THREE.Mesh(capGeo, capMat);
      capR.rotation.z = Math.PI / 2;
      capR.position.set(0.48, 1.22, 0);
      hammerPivot.add(capR);

      // Pointing glove arrow indicator
      pointerHand = new THREE.Group();
      const arrowCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.65, 16),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.4, roughness: 0.25 })
      );
      arrowCone.rotation.x = -Math.PI / 2;
      pointerHand.add(arrowCone);
      pointerHand.position.set(0, -0.5, 1.9);
      pointerHand.visible = false;
      scene.add(pointerHand);

      // Bonk shockwave ring
      const ringGeo = new THREE.RingGeometry(0.42, 0.62, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0
      });
      bonkRing = new THREE.Mesh(ringGeo, ringMat);
      bonkRing.position.set(0, 0.78, 1.1);
      scene.add(bonkRing);

      stopResizeObserver = observeViewport3D(container, renderer, camera, (w, h) => {
        fitFixedCamera(camera, w / h, {
          centerY: 0.05,
          worldWidth: 4.5,
          worldHeight: 3.45,
          elevationRad: 0.14
        });
        renderer.render(scene, camera);
      });
    } catch (err) {
      console.warn('[chamchamcham] WebGL unavailable, using DOM fallback:', err);
      useWebGL = false;
      container.innerHTML = `<div class="cham-fallback-stage" aria-hidden="true"><div id="cham-fallback-head" class="cham-fallback-head"></div><div id="cham-fallback-arrow" class="cham-fallback-arrow"></div></div>`;
    }
  }

  function syncOpponentAppearance() {
    if (!opponentGroup) return;
    if (torsoMesh?.material) torsoMesh.material.color.setHex(state.opponent.color);
    if (headbandMesh?.material) {
      headbandMesh.material.color.setHex(state.opponent.color);
      headbandMesh.material.emissive.setHex(state.opponent.color);
    }
    const fb = document.getElementById('cham-fallback-head');
    if (fb) {
      fb.textContent = state.opponent.avatar;
      fb.style.borderColor = buildOpponentColorHex(state.opponent.color);
    }
  }

  function setHeadPose(dirKey) {
    const pose = DIR_HEAD_ANGLES[dirKey] || DIR_HEAD_ANGLES.center;
    springs.headY.target = pose.y;
    springs.headX.target = pose.x;
    springs.headZ.target = pose.z;
    const fb = document.getElementById('cham-fallback-head');
    if (fb) {
      const tx = dirKey === 'left' ? -36 : dirKey === 'right' ? 36 : 0;
      const ty = dirKey === 'up' ? -24 : dirKey === 'down' ? 24 : 0;
      fb.style.transform = `translate(${tx}px, ${ty}px) scale(${dirKey === 'center' ? 1 : 1.08})`;
    }
  }

  function triggerHammerSwing(dirKey, isHit = false) {
    if (!hammerPivot) return;
    const offsets = {
      left:  { x: -1.15, y:  0.15, rz:  1.15, rx: 0.45 },
      right: { x:  1.15, y:  0.15, rz: -1.15, rx: 0.45 },
      up:    { x:  0.15, y:  0.85, rz:  0.0,  rx: 0.72 },
      down:  { x:  0.15, y: -0.45, rz:  0.0,  rx: -0.35 }
    };
    const off = offsets[dirKey] || offsets.right;
    springs.hammerX.target = off.x;
    springs.hammerY.target = off.y;
    springs.hammerRotZ.target = off.rz;
    springs.hammerRotX.target = off.rx;

    if (pointerHand) {
      pointerHand.visible = true;
      pointerHand.position.set(off.x * 0.55, 0.3 + off.y * 0.4, 1.55);
      pointerHand.rotation.set(
        dirKey === 'up' ? -0.9 : dirKey === 'down' ? 0.9 : 0,
        dirKey === 'left' ? 0.95 : dirKey === 'right' ? -0.95 : 0,
        0
      );
    }

    if (isHit) {
      state.hitFlash = 1;
      state.hammerImpact = 1;
      springs.ringScale.x = 0.25;
      springs.ringScale.target = 2.4;
      springs.bodyScaleY.x = 0.72;
      springs.bodyScaleY.target = 1.0;
    }
  }

  function resetPose() {
    setHeadPose('center');
    springs.hammerX.target = 1.45;
    springs.hammerY.target = -0.35;
    springs.hammerRotZ.target = 0.42;
    springs.hammerRotX.target = 0.08;
    springs.bodyY.target = 0;
    springs.bodyScaleY.target = 1;
    if (pointerHand) pointerHand.visible = false;
  }

  // ==================== 3. AI Personalities ====================
  function chooseAiDirection(roleForPlayer) {
    const opp = state.opponent;
    const lastPlayer = state.playerHistory[state.playerHistory.length - 1];
    const lastAi = state.aiHistory[state.aiHistory.length - 1];

    // Predictable (Sukjin): tends to repeat or go horizontal
    if (opp.style === 'predictable') {
      if (Math.random() < 0.48) return pickRandom(['left', 'right']);
      if (lastAi && Math.random() < 0.42) return lastAi;
    }
    // Strategic (Jaesuk): lightly reads player's last direction
    if (opp.style === 'strategic' && lastPlayer && Math.random() < 0.42) {
      if (roleForPlayer === 'attack') {
        // AI defending: avoid player's last attack
        return pickRandom(DIRS.filter((d) => d !== lastPlayer));
      }
      // AI attacking: target player's last dodge
      return lastPlayer;
    }
    // Sharp (Jihyo): mixes vertical traps
    if (opp.style === 'sharp' && Math.random() < 0.42) {
      return pickRandom(['up', 'down']);
    }
    // Speedy (Jongkook): snaps sharply to left/right
    if (opp.style === 'speedy' && Math.random() < 0.5) {
      return pickRandom(['left', 'right']);
    }
    // Bluff / Trickster / Chaotic
    return pickRandom(DIRS);
  }

  // ==================== 4. UI Helpers ====================
  function updateHud() {
    const oppName = t(state.opponent.key);
    if (roleBadge) {
      const roleIcon = state.role === 'attack' ? '🔨' : '🛡️';
      const roleText = state.role === 'attack' ? t('cham.roleAttack') : t('cham.roleDefense');
      roleBadge.textContent = `${roleIcon} ${roleText}`;
      roleBadge.dataset.role = state.role;
    }
    if (scoreBadge) {
      if (state.mode === 'streak') {
        scoreBadge.textContent = `${t('cham.modeStreak')} · ${state.opponent.avatar} ${oppName}`;
      } else {
        scoreBadge.textContent = t('cham.scoreFormat', {
          round: Math.min(state.round, state.maxRounds),
          max: state.maxRounds,
          p: state.playerScore,
          ai: state.aiScore
        });
      }
    }
    if (streakBadge) {
      streakBadge.textContent = t('cham.streakFormat', { n: state.streak, best: state.bestStreak });
    }
    dpadBtns.forEach((btn) => {
      btn.disabled = state.inputLocked || state.phase !== 'input';
    });
  }

  function setStatus(text, tone = 'normal') {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
  }

  function setChant(text, pop = false) {
    if (!chantEl) return;
    chantEl.textContent = text;
    if (pop) {
      chantEl.classList.remove('is-pop');
      // Force reflow for snappy chant animation
      void chantEl.offsetWidth;
      chantEl.classList.add('is-pop');
    }
  }

  function updateDpadHighlight(playerDir, aiDir) {
    dpadBtns.forEach((btn) => {
      const d = btn.dataset.dir;
      btn.classList.toggle('is-player', d === playerDir);
      btn.classList.toggle('is-ai', d === aiDir);
    });
  }

  function clearDpadHighlight() {
    dpadBtns.forEach((btn) => {
      btn.classList.remove('is-player', 'is-ai');
    });
  }

  function pickOpponent() {
    const val = oppSel?.value || 'random';
    if (val === 'random') return pickRandom(OPPONENTS);
    return OPPONENTS.find((o) => o.id === val) || OPPONENTS[0];
  }

  // ==================== 5. Game Flow ====================
  function startMatch() {
    sound.unlockAudio();
    sound.playTick();
    clearTimers();
    state.matchSeq += 1;
    state.matchId = `cham_${Date.now()}_${state.matchSeq}`;
    state.mode = modeSel?.value === 'streak' ? 'streak' : 'match';
    state.opponent = pickOpponent();
    state.round = 1;
    state.playerScore = 0;
    state.aiScore = 0;
    state.streak = 0;
    state.role = 'attack';
    state.playerHistory = [];
    state.aiHistory = [];
    state.lastPlayerDir = null;
    state.lastAiDir = null;
    clearDpadHighlight();
    syncOpponentAppearance();
    resetPose();
    startBtn.textContent = t('cham.restartBtn');
    updateHud();
    beginChantRound();
  }

  function beginChantRound() {
    if (state.phase === 'ended') return;
    clearTimers();
    clearDpadHighlight();
    resetPose();
    state.phase = 'chant';
    state.inputLocked = true;
    if (timerFill) timerFill.style.transform = 'scaleX(1)';

    const tempo = Math.max(300, state.opponent.baseTempo - Math.min(120, state.streak * 22));
    const oppName = t(state.opponent.key);
    setStatus(
      state.role === 'attack'
        ? t('cham.promptAttack', { name: oppName })
        : t('cham.promptDefense', { name: oppName }),
      state.role
    );
    updateHud();

    // Beat 1: CHAM
    setChant(t(CHANT_KEY_LIST[0]), true);
    sound.playTick?.();
    springs.bodyY.target = 0.14;
    if (state.opponent.feints >= 1) {
      setHeadPose(pickRandom(['left', 'right']));
    }

    // Beat 2: CHAM
    schedule(() => {
      if (state.phase !== 'chant') return;
      setChant(t(CHANT_KEY_LIST[1]), true);
      sound.playTick?.();
      springs.bodyY.target = -0.05;
      if (state.opponent.feints >= 2) {
        setHeadPose(pickRandom(DIRS));
      } else {
        setHeadPose('center');
      }
    }, tempo);

    // Beat 3: CHAM! (input opens!)
    schedule(() => {
      if (state.phase !== 'chant') return;
      setHeadPose('center');
      springs.bodyY.target = 0.1;
      setChant(t(CHANT_KEY_LIST[2]), true);
      sound.playClap?.(true);
      state.phase = 'input';
      state.inputLocked = false;
      state.inputDuration = Math.max(920, REACT_WINDOW_MS - state.streak * 95);
      state.inputDeadline = performance.now() + state.inputDuration;
      updateHud();

      schedule(() => {
        if (state.phase === 'input' && !state.inputLocked) {
          resolveRound(null); // Timeout = miss / bonked!
        }
      }, state.inputDuration + 20);
    }, tempo * 2);
  }

  async function resolveRound(playerDir) {
    if (state.phase !== 'input' || state.inputLocked) return;
    state.inputLocked = true;
    state.phase = 'reveal';
    clearTimers();
    if (timerFill) timerFill.style.transform = 'scaleX(0)';

    const aiDir = chooseAiDirection(state.role);
    state.lastPlayerDir = playerDir;
    state.lastAiDir = aiDir;
    if (playerDir) state.playerHistory.push(playerDir);
    state.aiHistory.push(aiDir);

    const oppName = t(state.opponent.key);
    let roundWon = false;

    if (state.role === 'attack') {
      // Attacker catches AI turning the SAME direction
      setHeadPose(aiDir);
      if (playerDir) triggerHammerSwing(playerDir, playerDir === aiDir);
      roundWon = Boolean(playerDir && playerDir === aiDir);
    } else {
      // Defender dodges AI's pointing direction
      triggerHammerSwing(aiDir, !playerDir || playerDir === aiDir);
      roundWon = Boolean(playerDir && playerDir !== aiDir);
    }

    updateDpadHighlight(playerDir, aiDir);
    updateHud();

    if (roundWon) {
      state.playerScore += 1;
      state.streak += 1;
      if (state.streak > state.bestStreak) {
        state.bestStreak = state.streak;
        saveBestStreak(state.bestStreak);
      }
      sound.playCatch?.(state.streak);
      haptic([20, 25, 20]);
      if (state.role === 'attack') {
        shakeEl(container, 9, 220);
        const msg = t('cham.hitWin', { dir: DIR_ARROWS[playerDir], name: oppName });
        setStatus(msg, 'win');
        setChant(t('cham.bonkCaption'), true);
        app.showVarietyCaption?.(
          state.streak >= 2 ? t('cham.streakCaption', { n: state.streak }) : msg,
          'win'
        );
      } else {
        const msg = t('cham.dodgeWin', { p: DIR_ARROWS[playerDir], ai: DIR_ARROWS[aiDir] });
        setStatus(msg, 'win');
        setChant(t('cham.safeCaption'), true);
        if (state.streak >= 2) {
          app.showVarietyCaption?.(t('cham.streakCaption', { n: state.streak }), 'win');
        }
      }
      await hitstop(95);
    } else {
      state.aiScore += 1;
      state.streak = 0;
      sound.playMiss?.();
      haptic([45, 30, 65]);
      shakeEl(container, 13, 280);
      if (!playerDir) {
        const msg = t('cham.timeoutLose', { name: oppName });
        setStatus(msg, 'danger');
        setChant(t('cham.bonkCaption'), true);
        app.showVarietyCaption?.(msg, 'danger');
      } else if (state.role === 'attack') {
        const msg = t('cham.missAttack', { p: DIR_ARROWS[playerDir], ai: DIR_ARROWS[aiDir] });
        setStatus(msg, 'danger');
        setChant(t('cham.missCaption'), true);
        app.showVarietyCaption?.(msg, 'danger');
      } else {
        const msg = t('cham.bonkedDefense', { dir: DIR_ARROWS[aiDir], name: oppName });
        setStatus(msg, 'danger');
        setChant(t('cham.bonkCaption'), true);
        app.showVarietyCaption?.(msg, 'danger');
      }
      await hitstop(110);
    }

    updateHud();

    // Check match end conditions
    if (state.mode === 'streak') {
      if (!roundWon) {
        schedule(() => finishMatch(state.playerScore >= 2), 950);
      } else {
        state.role = state.role === 'attack' ? 'defense' : 'attack';
        schedule(beginChantRound, 980);
      }
      return;
    }

    if (state.round >= state.maxRounds) {
      schedule(() => finishMatch(state.playerScore > state.aiScore), 950);
    } else {
      state.round += 1;
      state.role = state.role === 'attack' ? 'defense' : 'attack';
      schedule(beginChantRound, 1020);
    }
  }

  function finishMatch(won) {
    state.phase = 'ended';
    state.inputLocked = true;
    clearTimers();
    resetPose();

    const tier = won
      ? (state.playerScore >= 3 || state.streak >= 4 ? 'specialWin' : state.mode === 'streak' ? 'difficultWin' : 'normalWin')
      : (state.playerScore === 0 ? 'difficultLoss' : 'normalLoss');

    const oppName = t(state.opponent.key);
    const detail = state.mode === 'streak'
      ? t('cham.detailStreak', { n: state.playerScore, name: oppName })
      : t('cham.detailMatch', { p: state.playerScore, ai: state.aiScore, name: oppName });

    if (won) {
      setStatus(t('cham.matchWin', { name: oppName }), 'win');
      setChant(t('cham.winBanner'), true);
      app.showVarietyCaption?.(t('cham.matchWin', { name: oppName }), 'win');
      sound.playMouseCombo?.(3);
    } else {
      setStatus(t('cham.matchLose', { name: oppName }), 'danger');
      setChant(t('cham.loseBanner'), true);
      app.showVarietyCaption?.(t('cham.matchLose', { name: oppName }), 'danger');
    }

    startBtn.textContent = t('cham.playAgainBtn');
    updateHud();

    app.recordGameOutcome?.({
      gameId: 'chamchamcham',
      matchKey: state.matchId,
      outcome: won ? 'win' : 'loss',
      tier,
      detail
    });
  }

  // ==================== 6. Render Loop ====================
  function renderLoop(ts) {
    if (!state.active) {
      state.rafId = null;
      return;
    }
    const dt = perfCtrl ? perfCtrl.tick(ts) : (state.lastTs ? Math.min(0.05, (ts - state.lastTs) / 1000) : 0.016);
    state.lastTs = ts;

    // Timer bar
    if (state.phase === 'input' && timerFill) {
      const rem = Math.max(0, state.inputDeadline - ts);
      const frac = Math.max(0, Math.min(1, rem / Math.max(1, state.inputDuration)));
      timerFill.style.transform = `scaleX(${frac.toFixed(3)})`;
    }

    // Spring physics
    stepSpring(springs.headY, dt, 240, 17);
    stepSpring(springs.headX, dt, 240, 17);
    stepSpring(springs.headZ, dt, 220, 18);
    stepSpring(springs.bodyY, dt, 160, 15);
    stepSpring(springs.bodyScaleY, dt, 260, 14);
    stepSpring(springs.hammerX, dt, 250, 16);
    stepSpring(springs.hammerY, dt, 250, 16);
    stepSpring(springs.hammerRotZ, dt, 260, 15);
    stepSpring(springs.hammerRotX, dt, 260, 15);
    stepSpring(springs.ringScale, dt, 180, 12);

    if (useWebGL && renderer && scene && camera) {
      if (headGroup) {
        headGroup.rotation.set(springs.headX.x, springs.headY.x, springs.headZ.x);
      }
      if (opponentGroup) {
        const idleBob = state.phase === 'idle' ? Math.sin(ts * 0.0028) * 0.045 : 0;
        opponentGroup.position.y = -0.08 + springs.bodyY.x + idleBob;
        opponentGroup.scale.set(1 / Math.sqrt(Math.max(0.65, springs.bodyScaleY.x)), springs.bodyScaleY.x, 1);
      }
      if (hammerPivot) {
        hammerPivot.position.x = springs.hammerX.x;
        hammerPivot.position.y = springs.hammerY.x;
        hammerPivot.rotation.z = springs.hammerRotZ.x;
        hammerPivot.rotation.x = springs.hammerRotX.x;
      }
      if (bonkRing && bonkRing.material) {
        if (state.hammerImpact > 0.01) {
          state.hammerImpact = Math.max(0, state.hammerImpact - dt * 2.4);
          bonkRing.scale.setScalar(springs.ringScale.x);
          bonkRing.material.opacity = state.hammerImpact * 0.85;
        } else {
          bonkRing.material.opacity = 0;
        }
      }
      if (state.hitFlash > 0.01 && stageSpot) {
        state.hitFlash = Math.max(0, state.hitFlash - dt * 4);
        stageSpot.color.setHex(state.hitFlash > 0.5 ? 0xfef08a : 0xffffff);
      }
      renderer.render(scene, camera);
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

  // ==================== 7. Inputs (Tap D-Pad, Swipe, Keyboard) ====================
  function handleDirection(dir) {
    if (!DIRS.includes(dir)) return;
    if (state.phase !== 'input' || state.inputLocked) return;
    sound.unlockAudio();
    resolveRound(dir);
  }

  const dpadHandlers = [];
  dpadBtns.forEach((btn) => {
    const h = () => handleDirection(btn.dataset.dir);
    dpadHandlers.push([btn, h]);
    btn.addEventListener('click', h);
  });

  startBtn.addEventListener('click', startMatch);

  const onModeSelChange = () => {
    state.mode = modeSel.value === 'streak' ? 'streak' : 'match';
    updateHud();
  };
  const onOppSelChange = () => {
    state.opponent = pickOpponent();
    syncOpponentAppearance();
    updateHud();
  };
  modeSel?.addEventListener('change', onModeSelChange);
  oppSel?.addEventListener('change', onOppSelChange);

  // Swipe gestures on stage
  const onContainerPointerDown = (e) => {
    if (state.phase !== 'input' || state.inputLocked) return;
    state.pointerStart = { x: e.clientX, y: e.clientY };
  };
  const onContainerPointerUp = (e) => {
    if (!state.pointerStart) return;
    const dx = e.clientX - state.pointerStart.x;
    const dy = e.clientY - state.pointerStart.y;
    state.pointerStart = null;
    if (Math.hypot(dx, dy) < SWIPE_THRESHOLD) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      handleDirection(dx > 0 ? 'right' : 'left');
    } else {
      handleDirection(dy > 0 ? 'down' : 'up');
    }
  };
  const onContainerPointerCancel = () => {
    state.pointerStart = null;
  };
  container.addEventListener('pointerdown', onContainerPointerDown);
  container.addEventListener('pointerup', onContainerPointerUp);
  container.addEventListener('pointercancel', onContainerPointerCancel);

  function onKeyDown(e) {
    if (!app.isActive?.()) return;
    if (state.phase !== 'input' || state.inputLocked) return;
    const map = {
      ArrowLeft: 'left', a: 'left', A: 'left',
      ArrowRight: 'right', d: 'right', D: 'right',
      ArrowUp: 'up', w: 'up', W: 'up',
      ArrowDown: 'down', s: 'down', S: 'down'
    };
    const dir = map[e.key];
    if (dir) {
      e.preventDefault();
      handleDirection(dir);
    }
  }
  window.addEventListener('keydown', onKeyDown);

  const unsubLang = onLangChange(() => {
    startBtn.textContent = state.phase === 'ended' ? t('cham.playAgainBtn') : (state.phase === 'idle' ? t('cham.startBtn') : t('cham.restartBtn'));
    if (state.phase === 'idle') {
      setStatus(t('cham.readyHint'), 'normal');
      setChant(t('cham.readyChant'));
    }
    updateHud();
  });

  // Boot stage
  init3DStage();
  syncOpponentAppearance();
  setStatus(t('cham.readyHint'), 'normal');
  setChant(t('cham.readyChant'));
  updateHud();

  return {
    onResume() {
      if (!contextLost) startLoop();
      updateHud();
    },
    onPause() {
      stopLoop();
      clearTimers();
      if (state.phase === 'chant' || state.phase === 'input') {
        state.phase = 'idle';
        state.inputLocked = true;
        resetPose();
        setStatus(t('cham.readyHint'), 'normal');
        setChant(t('cham.readyChant'));
        updateHud();
      }
    },
    onModeChange() {
      updateHud();
    },
    destroy() {
      stopLoop();
      clearTimers();
      dpadHandlers.forEach(([b, h]) => b.removeEventListener('click', h));
      startBtn.removeEventListener('click', startMatch);
      modeSel?.removeEventListener('change', onModeSelChange);
      oppSel?.removeEventListener('change', onOppSelChange);
      container.removeEventListener('pointerdown', onContainerPointerDown);
      container.removeEventListener('pointerup', onContainerPointerUp);
      container.removeEventListener('pointercancel', onContainerPointerCancel);
      window.removeEventListener('keydown', onKeyDown);
      unsubLang?.();
      unsubQuality?.();
      unsubQuality = null;
      detachContext?.();
      detachContext = null;
      stopResizeObserver?.disconnect?.();
      stopResizeObserver = null;
      disposeSceneResources(scene, renderer);
    }
  };
}
