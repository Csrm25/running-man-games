// Three.js Full 3D Interactive Pop-Up Pirate ("3D 立體桶大叔 / 해적룰렛")
// Features 360° OrbitControls rotation, sculpted 3D wooden barrel & iron hoops,
// articulated 3D Pirate Uncle inside, 18 raycasted 3D keyhole slots, hover 3D dagger preview,
// physical sword thrust animation, RM AI turn opponents (李光洙/劉在錫/宋智孝), and 3D launch physics!

import * as THREE from '../vendor/three.module.js?v=20261230c';
import { OrbitControls } from '../vendor/OrbitControls.js?v=20261230c';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js?v=20261230c';
import { sound } from './audio.js?v=20261230c';
import { t, onLangChange } from './i18n.js?v=20261230c';
import { fitOrbitCamera, observeViewport3D } from './viewport3d.js?v=20261230c';
import { createCameraOrbit } from './camera-orbit.js?v=20261230c';
import { getStageConfig, getLadderState, recordLadderOutcome, renderLadderControls } from './rm-ladder.js?v=20261230c';
import { shakeEl, hitstop, haptic, burstParticles as juiceBurstParticles, playSfx } from './juice.js?v=20261230c';
import { getEquippedCosmetics } from './cosmetics.js?v=20261230c';
import {
  getWoodPBR,
  getBrushedMetalPBR,
  getStudioPedestalPBR,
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

const PIRATE_BOUNDS = {
  centerY: 0.85,
  worldWidth: 6.1,
  worldHeight: 5.8,
  defaultPhi: 1.24,
  defaultTheta: 0
};

const SWORD_COLORS = {
  red: 0xef3b42,
  blue: 0x1e78f0,
  yellow: 0xfcc419,
  green: 0x20c078
};

export function initPirate3D(app) {
  const container = document.getElementById('pirate-3d-container');
  const modeSelect = document.getElementById('pirate-mode-select');
  const diffSelect = document.getElementById('pirate-difficulty-select');
  const holesSelect = document.getElementById('pirate-holes-select');
  const turnBadge = document.getElementById('pirate-turn-indicator');
  const countBadge = document.getElementById('pirate-swords-count');
  const tensionBadge = document.getElementById('pirate-tension-meter');
  const statusEl = document.getElementById('pirate-status-text');

  const btnCamLeft = document.getElementById('pirate-cam-left');
  const btnCamRight = document.getElementById('pirate-cam-right');
  const btnCamReset = document.getElementById('pirate-cam-reset');
  const btnNew = document.getElementById('pirate-new-btn');
  const colorBtns = document.querySelectorAll('.sword-color-btn');

  let selectedColorKey = 'red';
  let paused = false;
  let rafId = null;

  // ==================== Three.js Scene Setup ====================
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
  const isMobileCam = (window.innerWidth || 1024) <= 768;
  camera.position.set(0, isMobileCam ? 2.25 : 2.05, isMobileCam ? 5.85 : 4.95);

  const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(getEffectiveDPR(2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const envTex = createStudioEnvironment(renderer);
  if (envTex) {
    scene.environment = envTex;
    if ('environmentIntensity' in scene) scene.environmentIntensity = 0.72;
  }
  container.appendChild(renderer.domElement);
  const perfCtrl = createPerfController(renderer, { label: 'Pirate' });
  let contextLost = false;
  const detachContext = attachWebGLContextHandlers(renderer, {
    container,
    lostMessage: t('webgl.restoring'),
    onLost: () => {
      contextLost = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    },
    onRestored: () => {
      contextLost = false;
      vpObserver?.syncSize?.();
      try { renderer.render(scene, camera); } catch {}
      if (!paused && !rafId) rafId = requestAnimationFrame(animate);
    }
  });

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.55, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 4.0;
  controls.maxDistance = 8.4;
  controls.minPolarAngle = 0.42;
  controls.maxPolarAngle = 1.52;

  // Shared PBR Lighting Rig
  const pirateLights = applyStudioLighting(scene, 'pirate');
  const unsubQuality = onQualityChange(() => {
    renderer.setPixelRatio(getEffectiveDPR(2));
    const s = Math.min((window.innerWidth || 1024) < 768 ? 512 : 1024, getShadowMapSize() || 1024);
    if (pirateLights?.key?.shadow) {
      pirateLights.key.shadow.mapSize.set(s, s);
      pirateLights.key.shadow.map?.dispose?.();
      pirateLights.key.shadow.map = null;
    }
    const maxA = getMaxAnisotropy(renderer);
    scene.traverse((obj) => {
      const m = obj.material;
      if (m && m.map) { m.map.anisotropy = maxA; m.map.needsUpdate = true; }
    });
  });

  // Shared PBR Texture Sets
  const pedestalPBR = getStudioPedestalPBR({ key: 'pirate-pedestal', base: '#162033', ring: '#2b446e', seed: 311 });
  const woodAPBR = getWoodPBR({ key: 'pirate-stave-a', base: '#8d4f25', dark: '#542a10', highlight: '#b86f3b', planks: 3, repeatX: 1, repeatY: 1, seed: 111 });
  const woodBPBR = getWoodPBR({ key: 'pirate-stave-b', base: '#733d1a', dark: '#45200b', highlight: '#9c5a2d', planks: 3, repeatX: 1, repeatY: 1, seed: 112 });
  const ironPBR = getBrushedMetalPBR({ key: 'pirate-iron', base: '#272a30', streak: '#6b7280', roughBase: 92, repeatX: 6, repeatY: 1, seed: 211 });
  const brassPBR = getBrushedMetalPBR({ key: 'pirate-brass', base: '#d4a359', streak: '#fef08a', roughBase: 68, repeatX: 2, repeatY: 1, seed: 212 });

  // Studio Stage Pedestal
  const stageGeo = new THREE.CylinderGeometry(2.15, 2.36, 0.28, 48);
  const stageMat = new THREE.MeshStandardMaterial({
    map: pedestalPBR.map,
    bumpMap: pedestalPBR.bumpMap,
    bumpScale: 0.015,
    roughnessMap: pedestalPBR.roughnessMap,
    roughness: 0.62,
    metalness: 0.28
  });
  const stageMesh = new THREE.Mesh(stageGeo, stageMat);
  stageMesh.position.y = -1.36;
  stageMesh.receiveShadow = true;
  scene.add(stageMesh);

  const goldRingGeo = new THREE.TorusGeometry(2.14, 0.045, 16, 64);
  const goldRingMat = new THREE.MeshStandardMaterial({
    color: 0xfcc419,
    bumpMap: brassPBR.bumpMap,
    bumpScale: 0.012,
    roughnessMap: brassPBR.roughnessMap,
    metalness: 0.78,
    roughness: 0.28
  });
  const goldRing = new THREE.Mesh(goldRingGeo, goldRingMat);
  goldRing.rotation.x = Math.PI / 2;
  goldRing.position.y = -1.22;
  scene.add(goldRing);

  // ==================== Root Barrel Group (for shake/recoil) ====================
  const barrelRig = new THREE.Group();
  scene.add(barrelRig);

  // 1. Dark hollow core cylinder
  const coreGeo = new THREE.CylinderGeometry(1.14, 1.06, 2.28, 32);
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x160d08, roughness: 0.95 });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  barrelRig.add(coreMesh);

  // 2. Sculpted 3D Wooden Staves around barrel
  const STAVE_COUNT = 18;
  const staveMatA = new THREE.MeshStandardMaterial({
    map: woodAPBR.map,
    bumpMap: woodAPBR.bumpMap,
    bumpScale: 0.025,
    roughnessMap: woodAPBR.roughnessMap,
    roughness: 0.76,
    metalness: 0.04
  });
  const staveMatB = new THREE.MeshStandardMaterial({
    map: woodBPBR.map,
    bumpMap: woodBPBR.bumpMap,
    bumpScale: 0.025,
    roughnessMap: woodBPBR.roughnessMap,
    roughness: 0.8,
    metalness: 0.04
  });

  for (let i = 0; i < STAVE_COUNT; i++) {
    const angle = (i / STAVE_COUNT) * Math.PI * 2;
    const staveGroup = new THREE.Group();
    staveGroup.rotation.y = angle;

    // 3 vertical segments to form authentic curved barrel belly!
    const midPlank = new THREE.Mesh(new RoundedBoxGeometry(0.41, 1.02, 0.14, 3, 0.03), i % 2 === 0 ? staveMatA : staveMatB);
    midPlank.position.set(0, 0, 1.24);
    midPlank.castShadow = true;
    midPlank.receiveShadow = true;

    const topPlank = new THREE.Mesh(new RoundedBoxGeometry(0.39, 0.72, 0.14, 3, 0.03), i % 2 === 0 ? staveMatA : staveMatB);
    topPlank.position.set(0, 0.81, 1.18);
    topPlank.rotation.x = -0.14;
    topPlank.castShadow = true;

    const botPlank = new THREE.Mesh(new RoundedBoxGeometry(0.39, 0.72, 0.14, 3, 0.03), i % 2 === 0 ? staveMatA : staveMatB);
    botPlank.position.set(0, -0.81, 1.18);
    botPlank.rotation.x = 0.14;
    botPlank.castShadow = true;

    staveGroup.add(midPlank, topPlank, botPlank);
    barrelRig.add(staveGroup);
  }

  // Top Wooden Lip Rim
  const lipGeo = new THREE.TorusGeometry(1.13, 0.09, 16, 48);
  const lipMesh = new THREE.Mesh(lipGeo, staveMatA);
  lipMesh.rotation.x = Math.PI / 2;
  lipMesh.position.y = 1.15;
  barrelRig.add(lipMesh);

  // 3. Iron Barrel Hoops & Brass Rivets
  const ironMat = new THREE.MeshStandardMaterial({
    map: ironPBR.map,
    bumpMap: ironPBR.bumpMap,
    bumpScale: 0.018,
    roughnessMap: ironPBR.roughnessMap,
    metalness: 0.84,
    roughness: 0.36
  });
  const rivetMat = new THREE.MeshStandardMaterial({
    map: brassPBR.map,
    bumpMap: brassPBR.bumpMap,
    bumpScale: 0.012,
    roughnessMap: brassPBR.roughnessMap,
    metalness: 0.86,
    roughness: 0.28
  });

  [
    { y: 0.92, r: 1.21 },
    { y: 0.0, r: 1.31 },
    { y: -0.92, r: 1.21 }
  ].forEach(({ y, r }) => {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.055, 14, 54), ironMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    hoop.castShadow = true;
    barrelRig.add(hoop);

    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), rivetMat);
      rivet.position.set(Math.sin(a) * (r + 0.045), y, Math.cos(a) * (r + 0.045));
      barrelRig.add(rivet);
    }
  });

  // ==================== 3D Sculpted Uncle Barrel (立體桶大叔) ====================
  function createStripedTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const cx = c.getContext('2d');
    for (let i = 0; i < 8; i++) {
      cx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f8fafc';
      cx.fillRect(0, i * 16, 128, 16);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createSkullTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const cx = c.getContext('2d');
    cx.fillStyle = '#18181b';
    cx.fillRect(0, 0, 128, 128);
    cx.fillStyle = '#ffffff';
    cx.font = 'bold 76px sans-serif';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText('☠', 64, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const pirateGroup = new THREE.Group();
  barrelRig.add(pirateGroup);

  // Pirate Torso
  const torsoMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.52, 0.9, 24),
    new THREE.MeshStandardMaterial({ map: createStripedTexture(), roughness: 0.6 })
  );
  torsoMesh.position.y = 0.95;
  torsoMesh.castShadow = true;
  pirateGroup.add(torsoMesh);

  // Pirate Arms
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4c29f, roughness: 0.55 });
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.42, 8, 12), skinMat);
  leftArm.position.set(-0.56, 1.1, 0.1);
  leftArm.rotation.z = 0.45;
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.42, 8, 12), skinMat);
  rightArm.position.set(0.56, 1.1, 0.1);
  rightArm.rotation.z = -0.45;
  pirateGroup.add(leftArm, rightArm);

  // Pirate Head Group
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.62;
  pirateGroup.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.48, 28, 24), skinMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Big Red Nose
  const noseMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xe78c73, roughness: 0.45 })
  );
  noseMesh.position.set(0, -0.02, 0.47);
  headGroup.add(noseMesh);

  // Expressive Left Eye + Right Pirate Eyepatch
  const eyeWhite = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })
  );
  eyeWhite.position.set(-0.17, 0.1, 0.42);
  const eyePupil = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0x0f172a })
  );
  eyePupil.position.set(-0.17, 0.1, 0.495);
  headGroup.add(eyeWhite, eyePupil);

  const patchMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 });
  const eyePatch = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 16), patchMat);
  eyePatch.scale.z = 0.45;
  eyePatch.position.set(0.17, 0.1, 0.44);
  const patchStrap = new THREE.Mesh(new THREE.TorusGeometry(0.485, 0.022, 8, 36), patchMat);
  patchStrap.rotation.x = Math.PI / 2 - 0.22;
  patchStrap.rotation.y = 0.2;
  patchStrap.position.y = 0.12;
  headGroup.add(eyePatch, patchStrap);

  // Full 3D Beard & Curled Mustache
  const beardMat = new THREE.MeshStandardMaterial({ color: 0x24160e, roughness: 0.8 });
  const beardChin = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), beardMat);
  beardChin.position.set(0, -0.18, 0.14);
  beardChin.scale.set(1.06, 0.85, 0.95);
  headGroup.add(beardChin);

  const stacheL = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.22, 8, 10), beardMat);
  stacheL.rotation.z = Math.PI / 2 + 0.28;
  stacheL.position.set(-0.15, -0.11, 0.46);
  const stacheR = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.22, 8, 10), beardMat);
  stacheR.rotation.z = Math.PI / 2 - 0.28;
  stacheR.position.set(0.15, -0.11, 0.46);
  headGroup.add(stacheL, stacheR);

  // Red Bandana + 3D Pirate Captain Hat
  const bandana = new THREE.Mesh(
    new THREE.CylinderGeometry(0.49, 0.5, 0.16, 28),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 })
  );
  bandana.position.y = 0.26;
  headGroup.add(bandana);

  const hatMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });
  const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 0.36, 24), hatMat);
  hatCrown.position.y = 0.46;
  const hatBrim = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.26, 0.72, 4, 0.08), hatMat);
  hatBrim.position.set(0, 0.42, 0.03);
  const skullBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.28),
    new THREE.MeshBasicMaterial({ map: createSkullTexture() })
  );
  skullBadge.position.set(0, 0.45, 0.4);
  headGroup.add(hatCrown, hatBrim, skullBadge);

  // ==================== 18 Interactive 3D Keyhole Slots & 3D Sword Factory ====================
  function buildSwordMesh(colorHex, ghost = false) {
    try {
      const tintHex = getEquippedCosmetics()?.tint?.hex;
      if (tintHex != null && !ghost) colorHex = tintHex;
    } catch {}
    const group = new THREE.Group();
    const matOpts = ghost
      ? { color: colorHex, transparent: true, opacity: 0.52, emissive: colorHex, emissiveIntensity: 0.45, roughness: 0.25 }
      : { color: colorHex, roughness: 0.28, metalness: 0.15 };
    const plasticMat = new THREE.MeshStandardMaterial(matOpts);
    const bladeMat = new THREE.MeshStandardMaterial(
      ghost
        ? matOpts
        : { color: 0xe2e8f0, metalness: 0.72, roughness: 0.22 }
    );

    // Blade pointing toward -Z (into barrel center)
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.78), bladeMat);
    blade.position.z = -0.39;
    blade.castShadow = !ghost;

    // Crossguard
    const guard = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.32, 0.07, 2, 0.02), plasticMat);
    guard.position.z = 0;
    guard.castShadow = !ghost;

    // Handle grip
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.3, 14), plasticMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.z = 0.17;
    grip.castShadow = !ghost;

    // Ring Pommel (iconic Pop-Up Pirate sword ring!)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.028, 10, 24), plasticMat);
    ring.position.z = 0.38;
    ring.castShadow = !ghost;

    group.add(blade, guard, grip, ring);
    return group;
  }

  const slots = [];
  const slotHitMeshes = [];
  const slotBezelMat = new THREE.MeshStandardMaterial({ color: 0xd99b4e, metalness: 0.55, roughness: 0.35 });
  const slotHoleMat = new THREE.MeshBasicMaterial({ color: 0x070403 });
  const hitInvisibleMat = new THREE.MeshBasicMaterial({ visible: false });

  function getTiersForHoleCount(count) {
    if (count === 8) {
      return [
        { y: 0.45, radius: 1.29, count: 4, offset: Math.PI / 4 },
        { y: -0.45, radius: 1.29, count: 4, offset: 0 }
      ];
    }
    if (count === 12) {
      return [
        { y: 0.42, radius: 1.29, count: 6, offset: 0 },
        { y: -0.42, radius: 1.29, count: 6, offset: Math.PI / 6 }
      ];
    }
    if (count === 24) {
      return [
        { y: 0.52, radius: 1.29, count: 8, offset: 0 },
        { y: 0.0, radius: 1.29, count: 8, offset: Math.PI / 8 },
        { y: -0.52, radius: 1.29, count: 8, offset: 0 }
      ];
    }
    return [
      { y: 0.45, radius: 1.29, count: 9, offset: 0 },
      { y: -0.45, radius: 1.29, count: 9, offset: Math.PI / 9 }
    ];
  }

  function rebuildSlots() {
    slots.forEach((s) => {
      if (s.swordMesh) barrelRig.remove(s.swordMesh);
      barrelRig.remove(s.anchor);
    });
    slots.length = 0;
    slotHitMeshes.length = 0;

    const holeCount = Number(holesSelect?.value) || 18;
    const tiers = getTiersForHoleCount(holeCount);

    tiers.forEach((tier, tIdx) => {
      for (let i = 0; i < tier.count; i++) {
        const idx = slots.length;
        const angle = tier.offset + (i / tier.count) * Math.PI * 2;
        const anchor = new THREE.Group();
        const bezelScale = 1.0;
        const rPos = holeCount === 8 ? 1.31 : tier.radius;
        anchor.position.set(Math.sin(angle) * rPos, tier.y, Math.cos(angle) * rPos);
        anchor.rotation.y = angle;
        barrelRig.add(anchor);

        const bezel = new THREE.Mesh(new RoundedBoxGeometry(0.11 * bezelScale, 0.22 * bezelScale, 0.05, 2, 0.02), slotBezelMat.clone());
        const hole = new THREE.Mesh(new THREE.BoxGeometry(0.048 * bezelScale, 0.15 * bezelScale, 0.06), slotHoleMat);
        hole.position.z = 0.005;

        const hitBox = new THREE.Mesh(new THREE.SphereGeometry(holeCount === 8 ? 0.30 : 0.21, 10, 10), hitInvisibleMat);
        hitBox.userData.slotIdx = idx;

        anchor.add(bezel, hole, hitBox);
        slotHitMeshes.push(hitBox);
        slots.push({
          idx,
          angle,
          tier: tIdx,
          anchor,
          bezel,
          used: false,
          swordMesh: null
        });
      }
    });
  }
  rebuildSlots();

  // Hover preview ghost dagger
  let ghostSword = buildSwordMesh(SWORD_COLORS[selectedColorKey], true);
  ghostSword.visible = false;
  scene.add(ghostSword);

  // 3D Burst Confetti Pool
  const burstParticles = [];

  // ==================== Game Logic & Turn Roster ====================
  let trapIdx = 0;
  let usedCount = 0;
  let gameOver = false;
  let busyAnimating = false;
  let hoveredSlotIdx = -1;
  let matchSeq = 0;
  let currentMatchId = '';
  let trapTimer = null;

  // Animation states
  let barrelShake = 0;
  let pirateLaunched = false;
  let pirateVelY = 0;
  let pirateSpinVel = 0;
  let activeStabAnims = []; // { mesh, fromZ, toZ, startTs, duration, onDone }
  let cameraTargetAzimuth = null;

  let roster = [];
  let turnPtr = 0;

  function buildRoster() {
    const mode = modeSelect?.value || 'ai-battle';
    const diff = diffSelect?.value || 'normal';
    const aiBias = diff === 'hard' ? 0.0 : diff === 'easy' ? 0.4 : 0.2;
    if (mode === 'ai-battle') {
      roster = [
        { name: t('pirate.youPlayer'), isHuman: true, colorKey: selectedColorKey },
        { name: `${t('member.kwangsoo')} 🦒`, isHuman: false, colorKey: 'yellow', unluckyBias: aiBias },
        { name: `${t('member.jaesuk')} 🦗`, isHuman: false, colorKey: 'green', unluckyBias: 0.0 },
        { name: `${t('member.jihyo')} 🃏`, isHuman: false, colorKey: 'blue', luckyGold: diff !== 'hard' }
      ];
    } else if (mode === 'multiplayer-preview') {
      roster = [
        { name: t('pir.p1'), isHuman: true, colorKey: 'red' },
        { name: t('pir.p2'), isHuman: true, colorKey: 'blue' },
        { name: t('pir.p3'), isHuman: true, colorKey: 'yellow' },
        { name: t('pir.p4'), isHuman: true, colorKey: 'green' }
      ];
    } else {
      roster = [{ name: t('pirate.youSelf'), isHuman: true, colorKey: selectedColorKey }];
    }
    turnPtr = 0;
  }

  function updatePirateHud() {
    const cur = roster[turnPtr];
    if (turnBadge && cur) {
      turnBadge.textContent = t('pirate.turnPrefix', { name: cur.name });
    }
    if (countBadge) {
      countBadge.textContent = `${usedCount} / ${slots.length}`;
    }
    const remaining = Math.max(1, slots.length - usedCount);
    const pct = gameOver ? 100 : Math.min(99, Math.round((1 / remaining) * 100));
    if (tensionBadge) {
      tensionBadge.textContent = `${pct}%`;
    }
  }

  function resetPirateGame() {
    if (trapTimer) {
      clearTimeout(trapTimer);
      trapTimer = null;
    }
    matchSeq += 1;
    currentMatchId = `${Date.now().toString(36)}_${matchSeq}`;
    trapIdx = Math.floor(Math.random() * slots.length);
    usedCount = 0;
    gameOver = false;
    busyAnimating = false;
    pirateLaunched = false;
    pirateVelY = 0;
    pirateSpinVel = 0;
    barrelShake = 0;
    activeStabAnims = [];
    sound.setPirateTension(0.05);

    pirateGroup.position.set(0, 0, 0);
    pirateGroup.rotation.set(0, 0, 0);
    eyeWhite.scale.setScalar(1);

    slots.forEach((s) => {
      s.used = false;
      s.bezel.material.color.setHex(0xd99b4e);
      if (s.swordMesh) {
        s.anchor.remove(s.swordMesh);
        s.swordMesh = null;
      }
    });

    burstParticles.forEach((p) => scene.remove(p.mesh));
    burstParticles.length = 0;

    buildRoster();
    refreshGhostColor();
    updatePirateHud();
    if (statusEl) {
      statusEl.textContent = t('pirate.statusIdle');
    }
  }

  function refreshGhostColor() {
    const cur = roster[turnPtr];
    const key = (cur && !cur.isHuman ? cur.colorKey : selectedColorKey) || 'red';
    scene.remove(ghostSword);
    ghostSword = buildSwordMesh(SWORD_COLORS[key], true);
    ghostSword.visible = false;
    scene.add(ghostSword);
  }

  function stabSlot(slotIdx) {
    const slot = slots[slotIdx];
    if (!slot || slot.used || gameOver || busyAnimating) return;

    const actor = roster[turnPtr];
    const swordColorKey = roster.length > 1 && modeSelect.value !== 'vs-rm'
      ? actor.colorKey
      : actor.isHuman
        ? selectedColorKey
        : actor.colorKey;

    slot.used = true;
    busyAnimating = true;
    ghostSword.visible = false;

    const sword = buildSwordMesh(SWORD_COLORS[swordColorKey], false);
    sword.position.set(0, 0, 0.95);
    slot.anchor.add(sword);
    slot.swordMesh = sword;

    sound.playSwordInsert(usedCount / slots.length);

    activeStabAnims.push({
      mesh: sword,
      fromZ: 0.95,
      toZ: 0.07,
      startTs: performance.now(),
      duration: 210,
      onDone: () => evaluateStabResult(slotIdx, actor)
    });
  }

  function evaluateStabResult(slotIdx, actor) {
    // Easier modes: sometimes the trap shifts away from a human's pick (never in hard)
    if (slotIdx === trapIdx && actor && actor.isHuman) {
      const dz = diffSelect?.value || 'normal';
      const forgive = dz === 'easy' ? 0.5 : dz === 'normal' ? 0.25 : 0;
      const others = slots.filter((sl) => !sl.used && sl.idx !== slotIdx);
      if (forgive && others.length > 1 && Math.random() < forgive) {
        trapIdx = others[Math.floor(Math.random() * others.length)].idx;
      }
    }
    if (slotIdx === trapIdx) {
      // TRAP TRIGGERED! Brief suspense rumble then 3D LAUNCH!
      barrelShake = 0.14;
      sound.playPirateSuspense();
      if (statusEl) statusEl.textContent = t('pirate.suspense');
      const matchToken = currentMatchId;

      trapTimer = setTimeout(async () => {
        if (matchToken !== currentMatchId) return;
        trapTimer = null;
        gameOver = true;
        busyAnimating = false;
        try {
          playSfx('boom');
          haptic([40, 30, 60]);
          const jHost = renderer?.domElement?.parentElement || renderer?.domElement;
          shakeEl(jHost, 12, 320);
          if (jHost) {
            const jr = jHost.getBoundingClientRect();
            juiceBurstParticles(jHost, jr.width * 0.5, jr.height * 0.45, '#ff6b6b', 20);
          }
        } catch (err) {
          console.warn('[pirate3d] juice boom error:', err);
        }
        await hitstop(90);
        if (matchToken !== currentMatchId) return;
        pirateLaunched = true;
        pirateVelY = 0.21;
        pirateSpinVel = 0.26;
        barrelShake = 0.24;
        slots[slotIdx].bezel.material.color.setHex(0xef3b42);

        sound.playPiratePop();
        sound.playPirateSurprise(!actor.isHuman);
        sound.setPirateTension(0.1);
        spawn3DBurst();
        updatePirateHud();

        if (actor.isHuman) {
          const firstShot = usedCount === 0;
          const tier = firstShot ? 'difficultLoss' : 'normalLoss';
          const res = app.recordGameOutcome({
            matchKey: `pirate:${matchToken}`,
            gameId: 'pirate',
            outcome: 'loss',
            tier,
            detail: firstShot ? t('pirate.detailFirst') : t('pirate.detailNth', { n: usedCount + 1 })
          });
          const coinTxt = res.appliedDelta < 0 ? `${res.appliedDelta} ${t('p1.rcoin')}` : `${res.requestedDelta || 0} ${t('p1.rcoin')}`;
          const msg = firstShot
            ? t('pirate.firstShotLose', { name: actor.name, coins: coinTxt })
            : t('pirate.normalLose', { name: actor.name, n: usedCount + 1, coins: coinTxt });
          if (statusEl) statusEl.textContent = msg;
          app.showVarietyCaption(
            firstShot ? t('pir.firstPop', { coin: coinTxt }) : t('pir.actorPop', { name: actor.name, coin: coinTxt }),
            'danger'
          );
        } else {
          const tier = usedCount >= 10 ? 'difficultWin' : 'normalWin';
          const res = app.recordGameOutcome({
            matchKey: `pirate:${matchToken}`,
            gameId: 'pirate',
            outcome: 'win',
            tier,
            detail: t('pir.popDetail', { name: actor.name, n: usedCount })
          });
          const msg = t('pirate.aiLoseWin', { name: actor.name, n: res.appliedDelta });
          if (statusEl) statusEl.textContent = msg;
          app.showVarietyCaption(t('cap.pirate.unlucky', { name: actor.name, n: res.appliedDelta }), 'win');
        }
      }, 320);
      return;
    }

    // SAFE STAB!
    usedCount++;
    barrelShake = 0.055;
    playSfx('stab');
    haptic([12]);
    {
      const jHost = renderer?.domElement?.parentElement || renderer?.domElement;
      shakeEl(jHost, 4, 140);
      if (jHost) {
        const jr = jHost.getBoundingClientRect();
        juiceBurstParticles(jHost, jr.width * 0.5, jr.height * 0.5, '#ffd166', 10);
      }
    }
    sound.playMetallicImpact();
    sound.setPirateTension(usedCount / (slots.length - 1));
    // Uncle Barrel flinches & turns toward the sword!
    pirateGroup.rotation.y = slots[slotIdx].angle;
    eyeWhite.scale.setScalar(1 + Math.min(0.45, usedCount * 0.03));

    if (usedCount >= slots.length - 1) {
      // All 17 safe slots cleared!
      gameOver = true;
      busyAnimating = false;
      const res = app.recordGameOutcome({
        matchKey: `pirate:${currentMatchId}`,
        gameId: 'pirate',
        outcome: 'win',
        tier: 'specialWin',
        detail: t('pir.perfectDetail')
      });
      sound.playPirateSurprise(true);
      sound.setPirateTension(0.1);
      if (statusEl) statusEl.textContent = t('pirate.perfectWin', { n: res.appliedDelta });
      app.showVarietyCaption(t('cap.pirate.perfect', { n: res.appliedDelta }), 'win');
      updatePirateHud();
      return;
    }

    if (statusEl) {
      statusEl.textContent = t('pirate.safeStab', { name: actor.name, left: slots.length - usedCount });
    }

    // Advance turn
    turnPtr = (turnPtr + 1) % roster.length;
    busyAnimating = false;
    refreshGhostColor();
    updatePirateHud();

    const nextActor = roster[turnPtr];
    if (!nextActor.isHuman && !gameOver) {
      scheduleAiPirateTurn(nextActor);
    }
  }

  function scheduleAiPirateTurn(aiActor) {
    busyAnimating = true;
    setTimeout(() => {
      if (gameOver) return;
      const available = slots.filter((s) => !s.used);
      if (available.length === 0) return;

      let chosen;
      if (aiActor.luckyGold && available.length > 1) {
        // Song Ji-hyo "Gold Hand" avoids trap 85% of the time!
        const safeOnes = available.filter((s) => s.idx !== trapIdx);
        chosen = Math.random() < 0.85
          ? safeOnes[Math.floor(Math.random() * safeOnes.length)]
          : available[Math.floor(Math.random() * available.length)];
      } else if (aiActor.unluckyBias && Math.random() < aiActor.unluckyBias) {
        // Lee Kwang-soo "Unlucky Hand" extra chance to find the trap!
        chosen = slots[trapIdx].used
          ? available[Math.floor(Math.random() * available.length)]
          : slots[trapIdx];
      } else {
        chosen = available[Math.floor(Math.random() * available.length)];
      }

      // Smoothly rotate camera azimuth toward AI's chosen slot so player watches it in 3D!
      cameraTargetAzimuth = chosen.angle;

      setTimeout(() => {
        cameraTargetAzimuth = null;
        busyAnimating = false;
        stabSlot(chosen.idx);
      }, 520);
    }, 550);
  }

  function spawn3DBurst() {
    const palette = [0xfcc419, 0xef3b42, 0x1e78f0, 0x20c078, 0xffffff];
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.11, 0.04),
        new THREE.MeshStandardMaterial({
          color: palette[i % palette.length],
          emissive: palette[i % palette.length],
          emissiveIntensity: 0.35
        })
      );
      m.position.set(0, 1.35, 0);
      const a = Math.random() * Math.PI * 2;
      const sp = 0.06 + Math.random() * 0.14;
      scene.add(m);
      burstParticles.push({
        mesh: m,
        vx: Math.cos(a) * sp,
        vy: 0.12 + Math.random() * 0.18,
        vz: Math.sin(a) * sp,
        rx: (Math.random() - 0.5) * 0.3,
        ry: (Math.random() - 0.5) * 0.3
      });
    }
  }

  // ==================== Raycasting Pointer Interaction ====================
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = { x: 0, y: 0 };

  function updatePointer(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  const onPointerMove = (e) => {
    const cur = roster[turnPtr];
    if (gameOver || busyAnimating || (cur && !cur.isHuman)) {
      ghostSword.visible = false;
      return;
    }
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(slotHitMeshes, false);
    const valid = hits.find((h) => !slots[h.object.userData.slotIdx].used);

    if (valid) {
      const s = slots[valid.object.userData.slotIdx];
      if (hoveredSlotIdx !== s.idx) {
        hoveredSlotIdx = s.idx;
        sound.playSwordHover();
      }
      const worldPos = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      s.anchor.getWorldPosition(worldPos);
      s.anchor.getWorldQuaternion(worldQuat);

      ghostSword.position.copy(worldPos);
      ghostSword.quaternion.copy(worldQuat);
      ghostSword.translateZ(0.45 + Math.sin(performance.now() * 0.01) * 0.06);
      ghostSword.visible = true;
      renderer.domElement.style.cursor = 'pointer';
    } else {
      hoveredSlotIdx = -1;
      ghostSword.visible = false;
      renderer.domElement.style.cursor = 'grab';
    }
  };
  const onPointerDown = (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e) => {
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    if (dist > 9) return; // Was an OrbitControls camera drag, not a stab click!

    const cur = roster[turnPtr];
    if (gameOver || busyAnimating || (cur && !cur.isHuman)) return;

    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(slotHitMeshes, false);
    const valid = hits.find((h) => !slots[h.object.userData.slotIdx].used);
    if (valid) {
      stabSlot(valid.object.userData.slotIdx);
    }
  };
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  // ==================== UI Controls ====================
  const colorBtnHandlers = [];
  colorBtns.forEach((btn) => {
    const handler = () => {
      selectedColorKey = btn.dataset.color;
      colorBtns.forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
      if (roster[turnPtr]?.isHuman) {
        roster[turnPtr].colorKey = selectedColorKey;
      }
      refreshGhostColor();
      sound.playTick();
    };
    colorBtnHandlers.push([btn, handler]);
    btn.addEventListener('click', handler);
  });

  const onModeChangeSelect = () => resetPirateGame();
  const onDiffChangeSelect = () => resetPirateGame();
  modeSelect.addEventListener('change', onModeChangeSelect);
  diffSelect?.addEventListener('change', onDiffChangeSelect);
  if (holesSelect) {
    try {
      const savedH = localStorage.getItem('rm_pirate_holes_v1');
      if (savedH && ['8', '12', '18', '24'].includes(savedH)) {
        holesSelect.value = savedH;
        rebuildSlots();
        resetPirateGame();
      }
    } catch {}
  }
  updatePirateHud();
  const unsubLang = onLangChange(() => {
    updatePirateHud();
    if (statusEl && usedCount === 0 && !roundEnded) statusEl.textContent = t('pirate.statusIdle');
  });
  const onHolesChange = () => {
    const usedNow = slots.filter((s) => s.used).length;
    if (usedNow > 0 && !roundEnded) {
      if (!window.confirm('Changing hole count will restart the current round. Continue?')) {
        holesSelect.value = String(slots.length);
        return;
      }
    }
    try { localStorage.setItem('rm_pirate_holes_v1', holesSelect.value); } catch {}
    rebuildSlots();
    resetPirateGame();
  };
  holesSelect?.addEventListener('change', onHolesChange);
  const onNewClick = () => {
    sound.playClap(true);
    resetPirateGame();
  };
  btnNew.addEventListener('click', onNewClick);
  const pirateToolbar = document.querySelector('#tab-pirate .toolbar-group');
  renderLadderControls({
    containerEl: pirateToolbar,
    gameId: 'pirate',
    onLevelChange: () => resetPirateGame(),
  });

  function rotateOrbitBy(deltaAngle) {
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += deltaAngle;
    offset.setFromSpherical(spherical);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  }

  let hasFramedOnce = false;
  const vpObserver = observeViewport3D(container, renderer, camera, (_w, _h, aspect) => {
    fitOrbitCamera(camera, controls, aspect, PIRATE_BOUNDS, !hasFramedOnce);
    hasFramedOnce = true;
  });

  const onCamLeft = () => rotateOrbitBy(-0.58);
  const onCamRight = () => rotateOrbitBy(0.58);
  const onCamReset = () => {
    fitOrbitCamera(camera, controls, camera.aspect || 1, PIRATE_BOUNDS, true);
  };
  const camOrbit = createCameraOrbit({
    container,
    camera,
    externalControl: true,
    position: 'bottom-right',
    onReset: onCamReset
  });
  btnCamLeft.addEventListener('click', onCamLeft);
  btnCamRight.addEventListener('click', onCamRight);
  btnCamReset.addEventListener('click', onCamReset);

  // ==================== Uncapped 120Hz+ Delta-Time 3D Animation Loop ====================
  const _camOffset = new THREE.Vector3();
  const _camSph = new THREE.Spherical();
  function animate(now) {
    if (paused || contextLost) {
      rafId = null;
      return;
    }
    const dt = perfCtrl.tick(now);
    const frameScale = dt * 60;

    // Smooth camera pan toward AI chosen slot (zero-GC, refresh-rate independent)
    if (cameraTargetAzimuth !== null) {
      _camOffset.copy(camera.position).sub(controls.target);
      _camSph.setFromVector3(_camOffset);
      let diff = cameraTargetAzimuth - _camSph.theta;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      _camSph.theta += diff * (1 - Math.exp(-9 * dt));
      _camOffset.setFromSpherical(_camSph);
      camera.position.copy(controls.target).add(_camOffset);
    }

    controls.update();

    // Sword thrust animations (in-place splice to avoid per-frame filter allocation)
    for (let i = activeStabAnims.length - 1; i >= 0; i--) {
      const anim = activeStabAnims[i];
      const p = Math.min(1, (now - anim.startTs) / anim.duration);
      const ease = 1 - Math.pow(1 - p, 3);
      anim.mesh.position.z = anim.fromZ + (anim.toZ - anim.fromZ) * ease;
      if (p >= 1) {
        activeStabAnims.splice(i, 1);
        anim.onDone?.();
      }
    }

    // Barrel shake recoil (exponential decay, identical across 60/120/144/240Hz)
    if (barrelShake > 0.001) {
      barrelRig.position.x = (Math.random() - 0.5) * barrelShake;
      barrelRig.position.z = (Math.random() - 0.5) * barrelShake;
      barrelRig.rotation.z = (Math.random() - 0.5) * barrelShake * 0.6;
      barrelShake *= Math.exp(-7.7 * dt);
    } else {
      barrelRig.position.set(0, 0, 0);
      barrelRig.rotation.z = 0;
    }

    // Uncle Barrel idle nervous breathing vs explosive 3D launch!
    if (pirateLaunched) {
      pirateGroup.position.y += pirateVelY * frameScale;
      pirateVelY -= 0.0095 * frameScale; // gravity
      pirateGroup.rotation.y += pirateSpinVel * frameScale;
      pirateGroup.rotation.x = Math.sin(now * 0.015) * 0.35;
      leftArm.rotation.z = 2.4 + Math.sin(now * 0.04) * 0.35;
      rightArm.rotation.z = -2.4 - Math.sin(now * 0.04) * 0.35;

      // Settle floating / bouncing above rim so user can admire the launched pirate!
      if (pirateGroup.position.y < 1.15 && pirateVelY < 0) {
        pirateGroup.position.y = 1.15;
        pirateVelY = Math.abs(pirateVelY) * 0.42;
        pirateSpinVel *= 0.7;
        if (pirateVelY < 0.02) pirateVelY = 0;
      }
    } else {
      const nervousSpeed = 0.004 + usedCount * 0.0012;
      pirateGroup.position.y = Math.sin(now * nervousSpeed) * 0.045;
      headGroup.rotation.y = Math.sin(now * 0.0023) * 0.25;
      leftArm.rotation.z = 0.45;
      rightArm.rotation.z = -0.45;
    }

    // 3D confetti particles
    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const p = burstParticles[i];
      p.mesh.position.x += p.vx * frameScale;
      p.mesh.position.y += p.vy * frameScale;
      p.mesh.position.z += p.vz * frameScale;
      p.vy -= 0.006 * frameScale;
      p.mesh.rotation.x += p.rx * frameScale;
      p.mesh.rotation.y += p.ry * frameScale;
      if (p.mesh.position.y < -1.3) {
        scene.remove(p.mesh);
        burstParticles.splice(i, 1);
      }
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }

  resetPirateGame();

  return {
    onPause() {
      if (trapTimer) { clearTimeout(trapTimer); trapTimer = null; }
      paused = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    },
    onResume() {
      paused = false;
      vpObserver.syncSize();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = contextLost ? null : requestAnimationFrame(animate);
    },
    destroy() {
      paused = true;
      if (trapTimer) { clearTimeout(trapTimer); trapTimer = null; }
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      colorBtnHandlers.forEach(([b, h]) => b.removeEventListener('click', h));
      modeSelect.removeEventListener('change', onModeChangeSelect);
      diffSelect?.removeEventListener('change', onDiffChangeSelect);
      holesSelect?.removeEventListener('change', onHolesChange);
      btnNew.removeEventListener('click', onNewClick);
      btnCamLeft.removeEventListener('click', onCamLeft);
      btnCamRight.removeEventListener('click', onCamRight);
      btnCamReset.removeEventListener('click', onCamReset);
      unsubLang?.();
      unsubQuality?.();
      detachContext?.();
      vpObserver.disconnect();
      camOrbit?.destroy?.();
      disposeSceneResources(scene, renderer, controls);
    }
  };
}
