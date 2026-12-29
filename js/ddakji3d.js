// Three.js 3D Interactive Physics Ddakji Arena (딱지치기・真實物理摺紙對決)
// Driven 100% by ddakji-physics.js rigid-body + aerodynamic edge-wedge simulation.

import * as THREE from '../vendor/three.module.js?v=20261230c';
import { OrbitControls } from '../vendor/OrbitControls.js?v=20261230c';
import { sound } from './audio.js?v=20261230c';
import { t, onLangChange } from './i18n.js?v=20261230c';
import { fitOrbitCamera, observeViewport3D } from './viewport3d.js?v=20261230c';
import { createCameraOrbit } from './camera-orbit.js?v=20261230c';
import {
  getWoodPBR,
  getPaperFiberPBR,
  applyStudioLighting,
  attachWebGLContextHandlers,
  disposeSceneResources,
  createPerfController
} from './resilience3d.js?v=20261230c';
import {
  createStudioEnvironment,
  getEffectiveDPR,
  getShadowMapSize,
  getMaxAnisotropy,
  onQualityChange
} from './textures3d.js?v=20261230c';
import { getStageConfig, getLadderState, recordLadderOutcome, renderLadderControls } from './rm-ladder.js?v=20261230c';
import { shakeEl, haptic, burstParticles as juiceBurstParticles, playSfx } from './juice.js?v=20261230c';
import { getEquippedCosmetics } from './cosmetics.js?v=20261230c';
import {
  classifyAimZone,
  createDdakjiWorld,
  getBodyUpY,
  HALF_H,
  OPPONENT_PROFILES,
  TILE_D,
  TILE_H,
  TILE_W
} from './ddakji-physics.js?v=20261230c';

const MAX_ATTEMPTS = 3;

function createWoodFloorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#c89b62';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 8; i += 1) {
    const y = i * 64;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 82, 34, 0.14)' : 'rgba(255, 224, 178, 0.10)';
    ctx.fillRect(0, y, 512, 62);
    ctx.fillStyle = 'rgba(78, 46, 16, 0.28)';
    ctx.fillRect(0, y + 62, 512, 2);

    const jointX = ((i * 173 + 90) % 440) + 32;
    ctx.fillRect(jointX, y, 2, 62);
  }

  for (let i = 0; i < 42; i += 1) {
    const x = (i * 53) % 512;
    const y = (i * 97) % 512;
    ctx.fillStyle = 'rgba(92, 56, 22, 0.08)';
    ctx.fillRect(x, y, 90, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(18, 12, 6, 0.56)');
  grad.addColorStop(0.55, 'rgba(18, 12, 6, 0.24)');
  grad.addColorStop(1, 'rgba(18, 12, 6, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function createUndersideBadgeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f5c542';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 228, 228);

  ctx.fillStyle = '#78350f';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RM ★', 128, 112);
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('FLIPPED!', 128, 168);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDeformableDdakjiTile(primaryColor, trimColor, showFlippedBadge = false, badgeTex = null) {
  const group = new THREE.Group();

  const slabH = TILE_H * 0.72;
  const baseGeo = new THREE.BoxGeometry(TILE_W, slabH, TILE_D, 4, 1, 4);
  const posAttr = baseGeo.attributes.position;
  const restPositions = Float32Array.from(posAttr.array);

  const paperPBR = getPaperFiberPBR();
  const baseMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    bumpMap: paperPBR.bumpMap,
    bumpScale: 0.014,
    roughnessMap: paperPBR.roughnessMap,
    roughness: 0.78,
    metalness: 0.03
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // Interlocking origami folded top pinwheel flaps + crease ribs
  const flapGeo = new THREE.BoxGeometry(TILE_W * 0.42, 0.018, TILE_D * 0.42);
  const flapMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    bumpMap: paperPBR.bumpMap,
    bumpScale: 0.012,
    roughnessMap: paperPBR.roughnessMap,
    roughness: 0.72,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const fy = slabH * 0.50 + 0.020;
  const flapPositions = [
    [-0.26, fy, -0.26, 0.03, 0.03],
    [0.26, fy, -0.26, 0.03, -0.03],
    [-0.26, fy, 0.26, -0.03, 0.03],
    [0.26, fy, 0.26, -0.03, -0.03]
  ];
  const flaps = [];
  for (const [fx, fy, fz, rx, rz] of flapPositions) {
    const f = new THREE.Mesh(flapGeo, flapMat);
    f.position.set(fx, fy, fz);
    f.rotation.set(rx, Math.PI / 4, rz);
    f.castShadow = true;
    f.receiveShadow = true;
    group.add(f);
    flaps.push({ mesh: f, baseY: fy, baseRx: rx, baseRz: rz });
  }

  // Center X-crease ridge emblem
  const seamMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const seam1 = new THREE.Mesh(new THREE.BoxGeometry(TILE_W * 0.84, 0.008, 0.09), seamMat);
  seam1.position.y = slabH * 0.50 + 0.034;
  seam1.rotation.y = Math.PI / 4;
  group.add(seam1);

  const seam2 = new THREE.Mesh(new THREE.BoxGeometry(TILE_W * 0.84, 0.008, 0.09), seamMat);
  seam2.position.y = slabH * 0.50 + 0.039;
  seam2.rotation.y = -Math.PI / 4;
  group.add(seam2);

  if (showFlippedBadge && badgeTex) {
    const badgeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(TILE_W * 0.74, TILE_D * 0.74),
      new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.42, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
    );
    badgeMesh.rotation.x = Math.PI / 2;
    badgeMesh.position.y = -slabH * 0.50 - 0.006;
    group.add(badgeMesh);
  }

  return {
    group,
    baseGeo,
    posAttr,
    restPositions,
    flaps,
    wasBent: false
  };
}

function applyPaperBend(rig, bend, axisX, axisZ, flapFlutter) {
  const activeBend = Math.abs(bend) > 0.002;
  if (activeBend || rig.wasBent) {
    const arr = rig.posAttr.array;
    const rest = rig.restPositions;
    const applied = activeBend ? bend : 0;
    for (let i = 0; i < arr.length; i += 3) {
      const rx = rest[i];
      const ry = rest[i + 1];
      const rz = rest[i + 2];
      const proj = rx * axisX + rz * axisZ;
      arr[i + 1] = ry + applied * (proj * proj * 0.85 - 0.14);
    }
    rig.posAttr.needsUpdate = true;
    rig.baseGeo.computeVertexNormals();
    rig.wasBent = activeBend;
  }

  const flutterAmt = Math.min(0.32, (flapFlutter || 0) * 0.24 + Math.abs(bend) * 0.35);
  for (let i = 0; i < rig.flaps.length; i += 1) {
    const fl = rig.flaps[i];
    const dir = i % 2 === 0 ? 1 : -1;
    fl.mesh.position.y = fl.baseY + Math.max(0, bend) * 0.06 + flutterAmt * 0.04;
    fl.mesh.rotation.x = fl.baseRx + dir * flutterAmt * 0.5;
    fl.mesh.rotation.z = fl.baseRz - dir * flutterAmt * 0.5;
  }
}

function syncBodyTransform(group, body) {
  group.position.set(body.pos.x, body.pos.y, body.pos.z);
  group.quaternion.set(body.quat.x, body.quat.y, body.quat.z, body.quat.w);
}

function updateContactShadow(mesh, body) {
  if (!body.active) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  mesh.position.set(body.pos.x, 0.003, body.pos.z);
  const h = Math.max(0, body.pos.y - HALF_H);
  const flatness = 0.55 + 0.45 * Math.abs(getBodyUpY(body));
  const scale = (0.95 + Math.min(1.6, h * 0.28)) * (0.72 + 0.28 * flatness);
  mesh.scale.set(scale, scale, 1);
  mesh.material.opacity = Math.max(0.08, 0.62 * Math.exp(-h * 0.72) * flatness);
}

export function initDdakji3D(app) {
  const container = document.getElementById('ddakji-3d-container');
  const oppSelect = document.getElementById('ddakji-opponent-select');
  const resetBtn = document.getElementById('ddakji-reset-btn');
  const scoreEl = document.getElementById('ddakji-player-score');
  const hpEl = document.getElementById('ddakji-enemy-hp');
  const aimBadgeEl = document.getElementById('ddakji-aim-badge');
  const powerBarEl = document.getElementById('ddakji-power-bar');
  const strikeBtn = document.getElementById('ddakji-strike-btn');
  const forceSlider = document.getElementById('ddakji-force-slider');
  const forceValEl = document.getElementById('ddakji-force-val');
  const angleSlider = document.getElementById('ddakji-angle-slider');
  const angleValEl = document.getElementById('ddakji-angle-val');
  const statusEl = document.getElementById('ddakji-status-text');

  if (!container) return { onPause() {}, onResume() {} };

  const world = createDdakjiWorld();

  // Three.js Scene
  const scene = new THREE.Scene();
  scene.background = null;
  scene.fog = null;

  const camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 40);

  const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  const isMobileScreen = (window.innerWidth || 1024) < 768 || (window.devicePixelRatio || 1) > 2;
  renderer.setPixelRatio(getEffectiveDPR(1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const envTex = createStudioEnvironment(renderer);
  if (envTex) {
    scene.environment = envTex;
    if ('environmentIntensity' in scene) scene.environmentIntensity = 0.7;
  }
  container.replaceChildren();
  container.appendChild(renderer.domElement);
  const perfCtrl = createPerfController(renderer, { label: 'Ddakji' });
  let contextLost = false;
  const detachContext = attachWebGLContextHandlers(renderer, {
    container,
    lostMessage: t('webgl.restoring'),
    onLost: () => {
      contextLost = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    },
    onRestored: () => {
      contextLost = false;
      lastTs = performance.now();
      resizeSub?.syncSize?.();
      try { renderer.render(scene, camera); } catch {}
      if (running && !rafId) rafId = requestAnimationFrame(animate);
    }
  });

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = Math.PI * 0.44;
  controls.target.set(0, 0.25, 0);

  // Shared Studio PBR Lighting Rig with tightened shadow frustum matching floor bounds
  const { key: dirLight } = applyStudioLighting(scene, 'ddakji');
  dirLight.shadow.camera.left = -4.5;
  dirLight.shadow.camera.right = 4.5;
  dirLight.shadow.camera.top = 4.5;
  dirLight.shadow.camera.bottom = -4.5;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 16;
  const unsubQuality = onQualityChange(() => {
    renderer.setPixelRatio(getEffectiveDPR(1.75));
    const s = Math.min((window.innerWidth || 1024) < 768 ? 512 : 1024, getShadowMapSize() || 1024);
    if (dirLight?.shadow) {
      dirLight.shadow.mapSize.set(s, s);
      dirLight.shadow.map?.dispose?.();
      dirLight.shadow.map = null;
    }
    const maxA = getMaxAnisotropy(renderer);
    scene.traverse((obj) => {
      const m = obj.material;
      if (m && m.map) { m.map.anisotropy = maxA; m.map.needsUpdate = true; }
    });
  });

  // Hardwood Gym Arena Stage — cylinder top surface sits strictly at y = 0.000
  const floorWoodPBR = getWoodPBR({ key: 'ddakji-gym-oak', base: '#a67442', dark: '#6d4520', highlight: '#c9935a', planks: 8, repeatX: 2, repeatY: 2, seed: 131 });
  const floorMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 4.35, 0.24, 48),
    new THREE.MeshStandardMaterial({
      map: createWoodFloorTexture(),
      bumpMap: floorWoodPBR.bumpMap,
      bumpScale: 0.018,
      roughnessMap: floorWoodPBR.roughnessMap,
      roughness: 0.68,
      metalness: 0.04
    })
  );
  floorMesh.position.y = -0.12;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Subtle play-zone boundary ring
  const playBoundary = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 1.80, 48),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.28 })
  );
  playBoundary.rotation.x = -Math.PI / 2;
  playBoundary.position.y = 0.004;
  scene.add(playBoundary);

  // Deformable Opponent (Red) & Player Striker (Blue) 3D Folded Ddakji Tiles
  const badgeTex = createUndersideBadgeTexture();
  const enemyRig = createDeformableDdakjiTile(0xdc2626, 0x991b1b, true, badgeTex);
  const attackerRig = createDeformableDdakjiTile(0x2563eb, 0x1d4ed8, false, null);
  attackerRig.group.visible = false;
  scene.add(enemyRig.group);
  scene.add(attackerRig.group);

  // Soft Ground Contact Shadow Discs
  const shadowTex = createContactShadowTexture();
  const enemyShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(TILE_W * 1.35, TILE_D * 1.35),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.58, depthWrite: false })
  );
  enemyShadow.rotation.x = -Math.PI / 2;
  scene.add(enemyShadow);

  const attackerShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(TILE_W * 1.35, TILE_D * 1.35),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.0, depthWrite: false })
  );
  attackerShadow.rotation.x = -Math.PI / 2;
  attackerShadow.visible = false;
  scene.add(attackerShadow);

  // Interactive Aiming Reticle + Attack-Bevel Tilt Indicator
  const aimGroup = new THREE.Group();
  const aimRingMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85
  });
  const aimRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.54, 32), aimRingMat);
  aimRingMesh.rotation.x = -Math.PI / 2;
  aimGroup.add(aimRingMesh);

  const bevelPreviewMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    wireframe: true,
    transparent: true,
    opacity: 0.55
  });
  const bevelPreview = new THREE.Mesh(new THREE.BoxGeometry(TILE_W * 0.94, 0.02, TILE_D * 0.94), bevelPreviewMat);
  bevelPreview.position.y = 0.06;
  aimGroup.add(bevelPreview);

  aimGroup.position.set(0.68, 0.012, 0.06);
  scene.add(aimGroup);

  // Air-Wedge Shockwave Ring + Pre-Allocated 12-Sphere Dust Puff Pool
  const shockMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0
  });
  const shockwave = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.36, 32), shockMat);
  shockwave.rotation.x = -Math.PI / 2;
  shockwave.position.y = 0.015;
  shockwave.visible = false;
  scene.add(shockwave);

  const dustGeo = new THREE.SphereGeometry(0.085, 8, 6);
  const dustPool = [];
  for (let i = 0; i < 12; i += 1) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0 });
    const mesh = new THREE.Mesh(dustGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    dustPool.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.45 });
  }
  let dustCursor = 0;

  function spawnDustBurst(x, z, intensity = 0.8) {
    const count = intensity > 0.7 ? 8 : 4;
    for (let i = 0; i < count; i += 1) {
      const p = dustPool[dustCursor];
      dustCursor = (dustCursor + 1) % dustPool.length;
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.45;
      const spd = (1.6 + Math.random() * 2.4) * Math.max(0.5, intensity);
      p.mesh.position.set(x + Math.cos(a) * 0.22, 0.06, z + Math.sin(a) * 0.22);
      p.mesh.scale.setScalar(0.65 + intensity * 0.5);
      p.vx = Math.cos(a) * spd;
      p.vy = 0.8 + Math.random() * 1.4 * intensity;
      p.vz = Math.sin(a) * spd;
      p.life = 0.34 + Math.random() * 0.16;
      p.maxLife = p.life;
      p.mat.opacity = 0.65;
      p.mesh.visible = true;
    }
  }

  // Viewport Framing & HiDPI ResizeSync
  const resizeSub = observeViewport3D(container, renderer, camera, (_w, _h, aspect) => {
    fitOrbitCamera(
      camera,
      controls,
      aspect,
      { centerY: 0.25, worldWidth: 4.5, worldHeight: 3.4, defaultPhi: 1.12, defaultTheta: 0.22 },
      false
    );
  });
  const camOrbit = createCameraOrbit({
    container,
    camera,
    externalControl: true,
    position: 'bottom-right',
    onReset: () => fitOrbitCamera(
      camera,
      controls,
      camera.aspect || 1,
      { centerY: 0.25, worldWidth: 4.5, worldHeight: 3.4, defaultPhi: 1.12, defaultTheta: 0.22 },
      true
    )
  });

  // Game State
  let currentOppKey = oppSelect?.value || 'jaesuk';
  let wins = 0;
  let currentTurn = 'p1'; // 'p1' | 'p2'
  let turnCount = 1;
  let platformMode = app?.getPlatformMode?.() || 'ai-battle';
  let aiTurnTimer = null;
  let roundFinished = false;
  let roundId = 1;
  let throwPower = (Number(forceSlider?.value) || 85) / 100;
  let throwAngleDeg = Number(angleSlider?.value) || 12;

  let isCharging = false;
  let chargePct = 0;
  let chargeDir = 1;
  let lastChargeSoundMs = 0;
  let shockLife = 0;
  let shakeIntensity = 0;
  const aimPos = { x: 0.68, z: 0.06 };

  function updateAimVisuals() {
    aimGroup.position.set(aimPos.x, 0.012, aimPos.z);

    // Visually orient bevel preview frame along approach direction & attack angle
    const dx = aimPos.x - world.enemy.pos.x;
    const dz = aimPos.z - world.enemy.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    const yaw = Math.atan2(-(dz / len), dx / len);
    bevelPreview.rotation.set(0, yaw, (throwAngleDeg * Math.PI) / 180);

    const cls = classifyAimZone(aimPos.x, aimPos.z, world.enemy.pos);
    aimRingMat.color.setHex(cls.colorHex);
    bevelPreviewMat.color.setHex(cls.colorHex);
    if (aimBadgeEl) {
      aimBadgeEl.textContent = `🎯 ${cls.label}`;
    }
  }

  function updateHud() {
    const profile = OPPONENT_PROFILES[currentOppKey] || OPPONENT_PROFILES.jaesuk;
    if (scoreEl) scoreEl.textContent = String(wins);
    if (hpEl) hpEl.textContent = `${world.getToughnessPct()}%`;
    if (forceValEl) forceValEl.textContent = `${Math.round(throwPower * 100)}%`;
    if (angleValEl) angleValEl.textContent = `${throwAngleDeg > 0 ? '+' : ''}${throwAngleDeg}°`;
    if (strikeBtn) {
      if (world.isThrowActive() || (!roundFinished && currentTurn === 'p2' && platformMode === 'ai-battle')) {
        strikeBtn.disabled = true;
        if (!roundFinished && currentTurn === 'p2' && platformMode === 'ai-battle' && !world.isThrowActive()) {
          strikeBtn.innerHTML = t('ddakji.aiCharging');
        }
      } else {
        strikeBtn.disabled = false;
        const who = currentTurn === 'p1' ? 'P1' : (platformMode === 'multiplayer-preview' ? 'P2 [PREVIEW]' : 'P2');
        strikeBtn.innerHTML = roundFinished
          ? `${t('ddakji.rematchBtn')} <span class="kbd-hint">Space</span>`
          : `${t('ddakji.turnHoldBtn', { who, turn: turnCount })} <span class="kbd-hint">Space</span>`;
      }
    }
    if (statusEl && !world.isThrowActive() && turnCount === 1 && currentTurn === 'p1' && !roundFinished) {
      statusEl.textContent = t('dd.intro', { name: profile.name, w: profile.weightLabel });
    }
  }

  function clearAiTurnTimer() {
    if (aiTurnTimer) {
      clearTimeout(aiTurnTimer);
      aiTurnTimer = null;
    }
  }

  function startNewRound(silent = false) {
    clearAiTurnTimer();
    currentOppKey = oppSelect?.value || 'jaesuk';
    platformMode = app?.getPlatformMode?.() || 'ai-battle';
    world.resetRound(currentOppKey);
    currentTurn = 'p1';
    turnCount = 1;
    roundFinished = false;
    roundId += 1;
    isCharging = false;
    chargePct = 0;
    if (powerBarEl) powerBarEl.style.width = '0%';

    aimPos.x = 0.68;
    aimPos.z = 0.06;
    attackerRig.group.visible = false;
    applyPaperBend(enemyRig, 0, 1, 0, 0);
    applyPaperBend(attackerRig, 0, 1, 0, 0);
    syncBodyTransform(enemyRig.group, world.enemy);
    updateAimVisuals();
    updateHud();

    if (!silent && statusEl) {
      const profile = world.getProfile();
      statusEl.textContent = t('dd.reset', { name: profile.name, w: profile.weightLabel });
    }
  }

  function handlePhysicsEvent(ev) {
    if (ev.type === 'tile_hit') {
      sound.playDdakjiTileHit(ev.speed, ev.edgeRatio);
      spawnDustBurst(ev.point.x, ev.point.z, Math.min(1, ev.speed / 16));
      return;
    }

    if (ev.type === 'air_slap') {
      sound.playDdakjiSmack(ev.power, ev.isSweetEdge, ev.flatness);
      shockwave.position.set(ev.point.x, 0.015, ev.point.z);
      shockwave.scale.setScalar(0.35);
      shockwave.visible = true;
      shockMat.opacity = 0.85;
      shockLife = 0.38;
      shakeIntensity = 0.08 + ev.power * 0.14;
      spawnDustBurst(ev.point.x, ev.point.z, Math.max(0.55, ev.power));
      return;
    }

    if (ev.type === 'floor_bounce') {
      sound.playDdakjiBounce(ev.speed);
      return;
    }

    if (ev.type === 'floor_slide') {
      sound.playDdakjiSlide(ev.speed);
      return;
    }

    if (ev.type === 'settled') {
      const profile = world.getProfile();
      const rewards = app?.getGameRewards?.('ddakji') || {};

      if (ev.flipped) {
        roundFinished = true;
        if (currentTurn === 'p1') {
          wins += 1;
          playSfx('flip');
          haptic([20, 20, 35]);
          {
            const jHost = renderer?.domElement?.parentElement || renderer?.domElement;
            shakeEl(jHost, 9, 240);
            if (jHost) {
              const jr = jHost.getBoundingClientRect();
              const sparkColor = (() => {
                try { return getEquippedCosmetics()?.tint?.color || '#ffd166'; } catch { return '#ffd166'; }
              })();
              juiceBurstParticles(jHost, jr.width * 0.5, jr.height * 0.55, sparkColor, 20);
            }
          }
          sound.playDdakjiFlip(true);
          sound.playDdakjiVictory();

          const tier =
            currentOppKey === 'jongkook' ? 'specialWin' : currentOppKey === 'jaesuk' ? 'difficultWin' : 'normalWin';
          const res = app?.recordGameOutcome?.({
            matchKey: `ddakji:${roundId}`,
            gameId: 'ddakji',
            outcome: 'win',
            tier,
            detail: t('dd.winDetail', { t: turnCount, name: profile.name, deg: ev.maxTiltDeg })
          });
          const coinNote = res?.applied ? ` 💰 +${res.delta} R Coin` : '';
          if (statusEl) {
            statusEl.textContent = t('dd.winStatus', { t: turnCount, note: coinNote });
          }
          app?.showVarietyCaption?.(
            t('cap.ddakji.p1Win', { name: profile.name, n: rewards[tier] ?? 50 }),
            'win'
          );
        } else {
          sound.playDdakjiFlip(false);
          const lossTier = currentOppKey === 'jongkook' ? 'difficultLoss' : 'normalLoss';
          const res = app?.recordGameOutcome?.({
            matchKey: `ddakji:${roundId}`,
            gameId: 'ddakji',
            outcome: 'loss',
            tier: lossTier,
            detail: t('dd.loseDetail', { t: turnCount, name: profile.name, deg: ev.maxTiltDeg })
          });
          const coinNote = res?.applied ? ` (${res.delta} R Coin)` : '';
          const p2Label = platformMode === 'ai-battle' ? profile.name : 'P2';
          if (statusEl) {
            statusEl.textContent = t('dd.loseStatus', { p2: p2Label, t: turnCount, note: coinNote });
          }
          app?.showVarietyCaption?.(t('cap.ddakji.p2Win', { name: p2Label }), 'danger');
        }
      } else {
        sound.playDdakjiFlip(false);
        currentTurn = currentTurn === 'p1' ? 'p2' : 'p1';
        turnCount += 1;
        world.clampEnemyToPlayZone();
        aimPos.x = world.enemy.pos.x + 0.68;
        aimPos.z = world.enemy.pos.z + 0.06;
        updateAimVisuals();

        if (currentTurn === 'p2' && platformMode === 'ai-battle') {
          if (statusEl) {
            statusEl.textContent = t('dd.noFlipAi', { deg: ev.maxTiltDeg, name: profile.name });
          }
          clearAiTurnTimer();
          aiTurnTimer = setTimeout(() => {
            aiTurnTimer = null;
            if (!running || roundFinished || world.isThrowActive() || currentTurn !== 'p2') return;
            const aiSpread = currentOppKey === 'jongkook' ? 0.14 : currentOppKey === 'jaesuk' ? 0.24 : 0.34;
            const aiAimX = world.enemy.pos.x + 0.56 + (Math.random() - 0.5) * aiSpread;
            const aiAimZ = world.enemy.pos.z + (Math.random() - 0.5) * aiSpread;
            const aiPower = currentOppKey === 'jongkook' ? 0.92 : currentOppKey === 'jaesuk' ? 0.84 : 0.74;
            const aiAngle = 10 + (Math.random() - 0.5) * 8;
            world.launchThrow({
              aimX: aiAimX,
              aimZ: aiAimZ,
              power: aiPower,
              chargeRatio: 0.82,
              angleDeg: aiAngle,
              snapTiming: currentOppKey === 'jongkook'
            });
            updateHud();
          }, 850);
        } else {
          const nextWho = currentTurn === 'p1' ? 'P1' : (platformMode === 'multiplayer-preview' ? 'P2 [PREVIEW]' : 'P2');
          if (statusEl) {
            statusEl.textContent = t('dd.noFlipNext', { deg: ev.maxTiltDeg, who: nextWho, t: turnCount });
          }
        }
      }
      updateHud();
    }
  }

  // Pointer Dragging for Floor Aim Reticle
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitVec = new THREE.Vector3();
  let draggingAim = false;

  function projectToFloor(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    return raycaster.ray.intersectPlane(floorPlane, hitVec) !== null;
  }

  function applyAimFromHit() {
    const rx = hitVec.x - world.enemy.pos.x;
    const rz = hitVec.z - world.enemy.pos.z;
    const d = Math.hypot(rx, rz);
    const maxR = 1.68;
    const scale = d > maxR ? maxR / d : 1;
    aimPos.x = world.enemy.pos.x + rx * scale;
    aimPos.z = world.enemy.pos.z + rz * scale;
    updateAimVisuals();
  }

  const onCanvasPointerDown = (e) => {
    if (world.isThrowActive()) return;
    if (!projectToFloor(e.clientX, e.clientY)) return;
    const distToReticle = Math.hypot(hitVec.x - aimPos.x, hitVec.z - aimPos.z);
    if (distToReticle <= 0.95) {
      draggingAim = true;
      controls.enabled = false;
      applyAimFromHit();
    }
  };
  const onWindowPointerMove = (e) => {
    if (!draggingAim) return;
    if (projectToFloor(e.clientX, e.clientY)) {
      applyAimFromHit();
    }
  };

  function stopAimDrag() {
    if (!draggingAim) return;
    draggingAim = false;
    controls.enabled = true;
  }
  renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', stopAimDrag);
  window.addEventListener('pointercancel', stopAimDrag);

  // Power & Angle Sliders
  const onForceInput = () => {
    throwPower = Math.max(0.4, Math.min(1.0, (Number(forceSlider.value) || 85) / 100));
    if (forceValEl) forceValEl.textContent = `${Math.round(throwPower * 100)}%`;
  };
  const onAngleInput = () => {
    throwAngleDeg = Math.max(-20, Math.min(25, Number(angleSlider.value) || 0));
    if (angleValEl) angleValEl.textContent = `${throwAngleDeg > 0 ? '+' : ''}${throwAngleDeg}°`;
    updateAimVisuals();
  };
  forceSlider?.addEventListener('input', onForceInput);
  angleSlider?.addEventListener('input', onAngleInput);

  // Charge & Throw Controls
  function beginCharge() {
    if (world.isThrowActive()) return;
    if (!roundFinished && currentTurn === 'p2' && platformMode === 'ai-battle') return;
    sound.unlockAudio();
    if (roundFinished) {
      startNewRound(true);
    }
    if (isCharging) return;
    isCharging = true;
    chargePct = 8;
    chargeDir = 1;
    lastChargeSoundMs = 0;
  }

  function releaseThrow() {
    if (!isCharging) return;
    isCharging = false;
    const finalCharge = Math.round(chargePct);
    const snapTiming = finalCharge >= 74 && finalCharge <= 90;

    attackerRig.group.visible = true;
    world.launchThrow({
      aimX: aimPos.x,
      aimZ: aimPos.z,
      throwPower,
      chargePct: finalCharge,
      throwAngleDeg
    });
    sound.playDdakjiWhoosh(throwPower * (snapTiming ? 1.0 : 0.72));

    if (statusEl) {
      statusEl.textContent = snapTiming
        ? t('dd.throwGold', { pw: Math.round(throwPower * 100), ang: throwAngleDeg, ch: finalCharge })
        : t('dd.throwNorm', { pw: Math.round(throwPower * 100), ang: throwAngleDeg, ch: finalCharge });
    }
    updateHud();
  }

  const onStrikeDown = (e) => {
    e.preventDefault();
    beginCharge();
  };
  const onWindowKeyDown = (e) => {
    if (e.code !== 'Space' || !app?.isActive?.()) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
    e.preventDefault();
    if (!e.repeat) beginCharge();
  };
  const onWindowKeyUp = (e) => {
    if (e.code === 'Space' && isCharging) {
      e.preventDefault();
      releaseThrow();
    }
  };
  const onOppChange = () => {
    sound.unlockAudio();
    sound.playTick();
    startNewRound(false);
  };
  const onResetClick = () => {
    sound.unlockAudio();
    sound.playTick();
    startNewRound(false);
  };

  strikeBtn?.addEventListener('pointerdown', onStrikeDown);
  strikeBtn?.addEventListener('pointerup', releaseThrow);
  strikeBtn?.addEventListener('pointerleave', releaseThrow);
  strikeBtn?.addEventListener('pointercancel', releaseThrow);
  window.addEventListener('keydown', onWindowKeyDown);
  window.addEventListener('keyup', onWindowKeyUp);
  oppSelect?.addEventListener('change', onOppChange);
  resetBtn?.addEventListener('click', onResetClick);

  // Main Animation & Fixed-Substep Physics Loop
  let lastTs = performance.now();
  let running = true;
  let rafId = 0;

  function animate(now) {
    if (contextLost || !running) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(animate);
    const dt = perfCtrl.tick(now);
    lastTs = now;

    if (!running || (app?.isActive && !app.isActive())) return;

    if (isCharging) {
      chargePct += chargeDir * dt * 165;
      if (chargePct >= 100) {
        chargePct = 100;
        chargeDir = -1;
      } else if (chargePct <= 0) {
        chargePct = 0;
        chargeDir = 1;
      }
      if (powerBarEl) powerBarEl.style.width = `${chargePct}%`;
      if (now - lastChargeSoundMs > 68) {
        sound.playDdakjiCharge(chargePct);
        lastChargeSoundMs = now;
      }
    }

    world.step(dt, handlePhysicsEvent);

    // Sync 3D deformable meshes, flaps, and contact shadows from physics bodies
    syncBodyTransform(enemyRig.group, world.enemy);
    applyPaperBend(
      enemyRig,
      world.enemy.bend,
      world.enemy.bendAxisX,
      world.enemy.bendAxisZ,
      world.enemy.flapFlutter
    );
    updateContactShadow(enemyShadow, world.enemy);

    attackerRig.group.visible = world.attacker.active;
    if (world.attacker.active) {
      syncBodyTransform(attackerRig.group, world.attacker);
      applyPaperBend(
        attackerRig,
        world.attacker.bend,
        world.attacker.bendAxisX,
        world.attacker.bendAxisZ,
        world.attacker.flapFlutter
      );
    }
    updateContactShadow(attackerShadow, world.attacker);

    // Animate Expanding Shockwave & Dust Puffs
    if (shockLife > 0) {
      shockLife = Math.max(0, shockLife - dt);
      const t = 1 - shockLife / 0.38;
      shockwave.scale.setScalar(0.35 + t * 4.4);
      shockMat.opacity = Math.max(0, (1 - t) * 0.8);
      if (shockLife <= 0) shockwave.visible = false;
    }

    for (let i = 0; i < dustPool.length; i += 1) {
      const p = dustPool[i];
      if (!p.mesh.visible) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 4.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.03, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.addScalar(dt * 1.4);
      p.mat.opacity = Math.max(0, (p.life / p.maxLife) * 0.55);
    }

    // Subtle aim pulse while idle
    aimGroup.visible = !world.isThrowActive() && (typeof activeTurn === 'undefined' || activeTurn === 'player');
    aimRingMat.opacity = 0.72 + Math.sin(now * 0.006) * 0.16;

    // Brief camera tremor on hard slap impact
    if (shakeIntensity > 0.003) {
      controls.target.set(
        (Math.random() - 0.5) * shakeIntensity,
        0.25 + (Math.random() - 0.5) * shakeIntensity * 0.6,
        (Math.random() - 0.5) * shakeIntensity
      );
      shakeIntensity *= Math.exp(-16 * dt);
    } else {
      controls.target.set(0, 0.25, 0);
    }

    controls.update();
    renderer.render(scene, camera);
  }

  startNewRound(true);
  resizeSub.syncSize();
  rafId = requestAnimationFrame(animate);

  return {
    onPause() {
      running = false;
      isCharging = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      clearAiTurnTimer();
      stopAimDrag();
    },
    onResume() {
      running = true;
      lastTs = performance.now();
      resizeSub.syncSize();
      if (!contextLost && !rafId) rafId = requestAnimationFrame(animate);
    },
    onModeChange(mode) {
      platformMode = mode || 'ai-battle';
      updateHud();
    },
    destroy() {
      running = false;
      isCharging = false;
      clearAiTurnTimer();
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', stopAimDrag);
      window.removeEventListener('pointercancel', stopAimDrag);
      forceSlider?.removeEventListener('input', onForceInput);
      angleSlider?.removeEventListener('input', onAngleInput);
      strikeBtn?.removeEventListener('pointerdown', onStrikeDown);
      strikeBtn?.removeEventListener('pointerup', releaseThrow);
      strikeBtn?.removeEventListener('pointerleave', releaseThrow);
      strikeBtn?.removeEventListener('pointercancel', releaseThrow);
      window.removeEventListener('keydown', onWindowKeyDown);
      window.removeEventListener('keyup', onWindowKeyUp);
      oppSelect?.removeEventListener('change', onOppChange);
      resetBtn?.removeEventListener('click', onResetClick);
      unsubQuality?.();
      detachContext?.();
      resizeSub.disconnect();
      camOrbit?.destroy?.();
      disposeSceneResources(scene, renderer, controls);
    }
  };
}
