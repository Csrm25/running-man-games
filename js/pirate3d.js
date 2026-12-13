// Three.js Full 3D Interactive Pop-Up Pirate ("3D 立體桶大叔 / 해적룰렛")
// Supports S/M/L/XL barrel sizes, adjustable height, 4 themes, 6/12/18/24 swords,
// Easy/Normal/Hard/Random difficulty, Classic/Sudden Death/Survival/Custom modes,
// 2–12 locally simulated players with custom names & fair shuffle, and R Coin rewards.

import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js?v=20261213f';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js?v=20261213f';
import { sound } from './audio.js?v=20261213f';
import { fitOrbitCamera, observeViewport3D } from './viewport3d.js?v=20261213f';

const BARREL_SIZES = {
  S: { radius: 0.92, scale: 0.80, worldW: 4.5, worldH: 4.2 },
  M: { radius: 1.15, scale: 1.00, worldW: 5.15, worldH: 4.75 },
  L: { radius: 1.38, scale: 1.20, worldW: 5.9, worldH: 5.3 },
  XL: { radius: 1.62, scale: 1.40, worldW: 6.7, worldH: 5.9 }
};

const BARREL_THEMES = {
  classic: { woodA: 0x8d4f25, woodB: 0x733d1a, hoop: 0x334155, rim: 0x522a11, inner: 0x1e110a },
  gold: { woodA: 0x92400e, woodB: 0x78350f, hoop: 0xfacc15, rim: 0xb45309, inner: 0x241308 },
  navy: { woodA: 0x1e3a8a, woodB: 0x172554, hoop: 0xeab308, rim: 0x1e40af, inner: 0x091229 },
  crimson: { woodA: 0x991b1b, woodB: 0x7f1d1d, hoop: 0x1f2937, rim: 0x450a0a, inner: 0x140606 }
};

const SWORD_COLORS = {
  red: 0xef3b42,
  blue: 0x1e78f0,
  yellow: 0xfcc419,
  green: 0x20c078
};

const DEFAULT_RM_NAMES = [
  '你 (玩家)', '李光洙', '劉在錫', '宋智孝', '金鍾國', 'HAHA',
  '池錫辰', '梁世燦', '全昭旻', '池睿恩', 'Gary', '宋仲基'
];

function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function initPirate3D(app) {
  const container = document.getElementById('pirate-3d-container');
  const modeSelect = document.getElementById('pirate-mode-select');
  const diffSelect = document.getElementById('pirate-difficulty-select');
  const sizeSelect = document.getElementById('pirate-size-select');
  const heightSlider = document.getElementById('pirate-height-slider');
  const heightValEl = document.getElementById('pirate-height-val');
  const themeSelect = document.getElementById('pirate-theme-select');
  const swordsSelect = document.getElementById('pirate-swords-select');
  const playersSelect = document.getElementById('pirate-players-select');
  const namesInput = document.getElementById('pirate-names-input');
  const shuffleBtn = document.getElementById('pirate-shuffle-players-btn');

  const turnBadge = document.getElementById('pirate-turn-indicator');
  const rewardBadge = document.getElementById('pirate-reward-preview');
  const countBadge = document.getElementById('pirate-swords-count');
  const tensionBadge = document.getElementById('pirate-tension-meter');
  const statusEl = document.getElementById('pirate-status-text');

  const btnCamLeft = document.getElementById('pirate-cam-left');
  const btnCamRight = document.getElementById('pirate-cam-right');
  const btnCamReset = document.getElementById('pirate-cam-reset');
  const btnNew = document.getElementById('pirate-new-btn');
  const colorBtns = document.querySelectorAll('.sword-color-btn');

  if (!container) return { onPause() {}, onResume() {} };

  let selectedColorKey = 'red';
  let paused = false;
  let rafId = null;

  // ==================== Three.js Scene Setup ====================
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
  camera.position.set(0, 2.35, 6.1);

  const isMobile = (window.innerWidth || 1024) < 768 || (window.devicePixelRatio || 1) > 2;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  container.replaceChildren();
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.55, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 3.8;
  controls.maxDistance = 10.5;
  controls.minPolarAngle = 0.36;
  controls.maxPolarAngle = 1.52;

  // Lighting (including subtle interior warm light so barrel inside & pirate are clearly visible)
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e1b18, 0.95));

  const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.15);
  keyLight.position.set(4.5, 7.5, 5.0);
  keyLight.castShadow = true;
  const shadowRes = isMobile ? 512 : 1024;
  keyLight.shadow.mapSize.set(shadowRes, shadowRes);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.9);
  rimLight.position.set(-5, 3, -4);
  scene.add(rimLight);

  const interiorLight = new THREE.PointLight(0xffedd5, 0.85, 5.0);
  interiorLight.position.set(0, 1.85, 0.4);
  scene.add(interiorLight);

  // Studio Stage Pedestal
  const stageMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(2.35, 2.56, 0.28, 48),
    new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.45, metalness: 0.25 })
  );
  stageMesh.position.y = -1.36;
  stageMesh.receiveShadow = true;
  scene.add(stageMesh);

  const goldRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.34, 0.045, 16, 64),
    new THREE.MeshStandardMaterial({ color: 0xfcc419, metalness: 0.72, roughness: 0.24 })
  );
  goldRing.rotation.x = Math.PI / 2;
  goldRing.position.y = -1.22;
  scene.add(goldRing);

  // ==================== Root Barrel Group & Dynamic Geometry ====================
  const barrelRig = new THREE.Group();
  scene.add(barrelRig);

  const barrelGeometryGroup = new THREE.Group();
  barrelRig.add(barrelGeometryGroup);

  const swordsGroup = new THREE.Group();
  barrelRig.add(swordsGroup);

  // ==================== Articulated 3D Pirate Uncle ====================
  const pirateGroup = new THREE.Group();
  barrelRig.add(pirateGroup);

  function buildPirateCharacter() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.6 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xeef2ff, roughness: 0.7 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xef3b42, roughness: 0.6 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.12 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.78, roughness: 0.22 });
    const beardMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.74, 24), shirtMat);
    torso.position.y = 0.0;
    torso.castShadow = true;
    pirateGroup.add(torso);

    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.45, 0.16, 24), stripeMat);
    stripe.position.y = 0.08;
    pirateGroup.add(stripe);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.41, 24, 24), skinMat);
    head.position.y = 0.58;
    head.castShadow = true;
    pirateGroup.add(head);

    const bandana = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 24), stripeMat);
    bandana.position.y = 0.74;
    pirateGroup.add(bandana);

    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.08, 24), hatMat);
    hatBrim.position.y = 0.88;
    hatBrim.castShadow = true;
    pirateGroup.add(hatBrim);

    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.36, 24), hatMat);
    hatCrown.position.y = 1.08;
    hatCrown.castShadow = true;
    pirateGroup.add(hatCrown);

    const hatGoldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.44, 0.06, 24), goldMat);
    hatGoldBand.position.y = 0.94;
    pirateGroup.add(hatGoldBand);

    const skullBadge = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    skullBadge.position.set(0, 1.07, 0.40);
    pirateGroup.add(skullBadge);

    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 16, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), beardMat);
    beard.position.set(0, 0.47, 0.14);
    pirateGroup.add(beard);

    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.06), hatMat);
    patch.position.set(-0.14, 0.63, 0.38);
    pirateGroup.add(patch);

    const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    eyeWhite.position.set(0.14, 0.63, 0.37);
    pirateGroup.add(eyeWhite);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), hatMat);
    pupil.position.set(0.14, 0.63, 0.42);
    pirateGroup.add(pupil);

    const armGeo = new THREE.CapsuleGeometry(0.11, 0.34, 8, 12);
    const leftArm = new THREE.Mesh(armGeo, skinMat);
    leftArm.position.set(-0.56, 0.14, 0.08);
    leftArm.rotation.z = 0.55;
    pirateGroup.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, skinMat);
    rightArm.position.set(0.56, 0.14, 0.08);
    rightArm.rotation.z = -0.55;
    pirateGroup.add(rightArm);
  }
  buildPirateCharacter();

  // ==================== 3D Sword Factory ====================
  function createSwordMesh(colorHex, isPreview = false) {
    const sword = new THREE.Group();
    const matOpts = isPreview ? { transparent: true, opacity: 0.55 } : {};

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.03, 0.85),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.18, ...matOpts })
    );
    blade.position.z = -0.45;
    if (!isPreview) blade.castShadow = true;
    sword.add(blade);

    const guard = new THREE.Mesh(
      new RoundedBoxGeometry(0.32, 0.12, 0.07, 3, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.65, roughness: 0.25, ...matOpts })
    );
    guard.position.z = -0.02;
    sword.add(guard);

    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.065, 0.38, 12),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.1, ...matOpts })
    );
    grip.rotation.x = Math.PI / 2;
    grip.position.z = 0.20;
    if (!isPreview) grip.castShadow = true;
    sword.add(grip);

    const pommel = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.65, roughness: 0.25, ...matOpts })
    );
    pommel.position.z = 0.41;
    sword.add(pommel);

    return sword;
  }

  let hoverPreviewSword = createSwordMesh(SWORD_COLORS.red, true);
  hoverPreviewSword.visible = false;
  barrelRig.add(hoverPreviewSword);

  // ==================== Game State & Customisation ====================
  let slots = [];
  let activeHoleMeshes = [];
  let activeSwords = [];

  let currentMode = modeSelect?.value || 'classic';
  let currentDiff = diffSelect?.value || 'normal';
  let currentSizeKey = sizeSelect?.value || 'M';
  let heightScale = (Number(heightSlider?.value) || 100) / 100;
  let currentThemeKey = themeSelect?.value || 'classic';
  let swordCount = Number(swordsSelect?.value) || 18;
  let playerCount = Number(playersSelect?.value) || 4;

  let trapIndices = new Set();
  let insertedCount = 0;
  let gameOver = false;
  let roundSettled = false;
  let isAnimatingTurn = false;
  let actors = [];
  let currentTurnIdx = 0;
  let roundId = 1;
  let survivalScore = 0;

  let barrelShake = 0;
  let cameraShake = 0;
  let pirateVel = new THREE.Vector3();
  let pirateRotVel = new THREE.Vector3();
  let pirateFlying = false;

  function buildActors() {
    const rawNames = (namesInput?.value || '')
      .split(/[,，\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const list = [];
    for (let i = 0; i < playerCount; i += 1) {
      const name = rawNames[i] || DEFAULT_RM_NAMES[i] || `玩家 ${i + 1}`;
      list.push({
        id: i,
        name,
        isHuman: i === 0,
        eliminated: false
      });
    }
    actors = list;
    currentTurnIdx = 0;
  }

  function getRewardTier(isWin) {
    if (isWin) {
      if (currentDiff === 'hard' || currentMode === 'survival') return 'difficultWin';
      return 'normalWin';
    }
    return currentDiff === 'hard' ? 'difficultLoss' : 'normalLoss';
  }

  function updateRewardPreview() {
    if (!rewardBadge) return;
    const cfg = app?.getGameRewards?.('pirate') || { normalWin: 50, difficultWin: 100, normalLoss: -20, difficultLoss: -40 };
    const winVal = cfg[getRewardTier(true)] ?? 50;
    const lossVal = cfg[getRewardTier(false)] ?? -20;
    rewardBadge.textContent = `💰 勝 +${winVal} / 敗 ${lossVal}`;
  }

  function rebuildBarrelGeometry() {
    disposeObject3D(barrelGeometryGroup);
    barrelGeometryGroup.clear();
    disposeObject3D(swordsGroup);
    swordsGroup.clear();
    activeHoleMeshes = [];
    activeSwords = [];
    slots = [];

    const sizeCfg = BARREL_SIZES[currentSizeKey] || BARREL_SIZES.M;
    const theme = BARREL_THEMES[currentThemeKey] || BARREL_THEMES.classic;
    const r = sizeCfg.radius;
    const h = 2.28 * heightScale;

    // 1. Hollow interior core (visible from top)
    const coreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.99, r * 0.92, h, 32),
      new THREE.MeshStandardMaterial({ color: theme.inner, roughness: 0.95 })
    );
    barrelGeometryGroup.add(coreMesh);

    // 2. Wooden Staves
    const staveCount = 18;
    const staveMatA = new THREE.MeshStandardMaterial({ color: theme.woodA, roughness: 0.64, metalness: 0.06 });
    const staveMatB = new THREE.MeshStandardMaterial({ color: theme.woodB, roughness: 0.70, metalness: 0.05 });
    const staveW = (r * 2 * Math.PI) / staveCount * 0.95;

    for (let i = 0; i < staveCount; i += 1) {
      const angle = (i / staveCount) * Math.PI * 2;
      const staveGroup = new THREE.Group();
      staveGroup.rotation.y = angle;
      const stave = new THREE.Mesh(
        new RoundedBoxGeometry(staveW, h, 0.14, 3, 0.03),
        i % 2 === 0 ? staveMatA : staveMatB
      );
      stave.position.z = r + 0.03;
      stave.castShadow = true;
      stave.receiveShadow = true;
      staveGroup.add(stave);
      barrelGeometryGroup.add(staveGroup);
    }

    // 3. Metallic Hoops & Top Rim
    const hoopMat = new THREE.MeshStandardMaterial({ color: theme.hoop, roughness: 0.34, metalness: 0.78 });
    [-0.95 * heightScale, -0.32 * heightScale, 0.34 * heightScale, 0.96 * heightScale].forEach((hy) => {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(r + 0.08, 0.048, 12, 48), hoopMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = hy;
      hoop.castShadow = true;
      barrelGeometryGroup.add(hoop);
    });

    const topRim = new THREE.Mesh(
      new THREE.TorusGeometry(r * 0.98, 0.085, 14, 48),
      new THREE.MeshStandardMaterial({ color: theme.rim, roughness: 0.55 })
    );
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = h * 0.5;
    barrelGeometryGroup.add(topRim);

    // Adjust pedestal & pirate resting height to match barrel height/size
    stageMesh.position.y = -h * 0.5 - 0.22;
    goldRing.position.y = -h * 0.5 - 0.08;
    pirateGroup.scale.setScalar(0.88 + (sizeCfg.scale - 1) * 0.45);
    pirateGroup.position.set(0, h * 0.45 - 0.34, 0);
    interiorLight.position.y = h * 0.5 + 0.65;

    // 4. Keyhole Slots (6, 12, 18, or 24) aligned strictly to barrel surface
    const ringConfigs =
      swordCount === 6
        ? [{ y: 0.0, count: 6, offset: 0 }]
        : swordCount === 12
        ? [
            { y: -0.45 * heightScale, count: 6, offset: 0 },
            { y: 0.45 * heightScale, count: 6, offset: Math.PI / 6 }
          ]
        : swordCount === 24
        ? [
            { y: -0.62 * heightScale, count: 8, offset: 0 },
            { y: 0.0, count: 8, offset: Math.PI / 8 },
            { y: 0.62 * heightScale, count: 8, offset: 0 }
          ]
        : [
            { y: -0.62 * heightScale, count: 6, offset: 0 },
            { y: 0.0, count: 6, offset: Math.PI / 6 },
            { y: 0.62 * heightScale, count: 6, offset: Math.PI / 12 }
          ];

    const slotRingGeo = new THREE.TorusGeometry(0.11, 0.025, 10, 24);
    const slotHoleGeo = new THREE.CircleGeometry(0.095, 18);
    const slotHitGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.16, 12);

    let idx = 0;
    ringConfigs.forEach((ring) => {
      for (let i = 0; i < ring.count; i += 1) {
        const theta = (i / ring.count) * Math.PI * 2 + ring.offset;
        const holeGroup = new THREE.Group();
        holeGroup.position.set(Math.sin(theta) * (r + 0.06), ring.y, Math.cos(theta) * (r + 0.06));
        holeGroup.rotation.y = theta;

        const frameMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.62, roughness: 0.3 });
        const frame = new THREE.Mesh(slotRingGeo, frameMat);
        holeGroup.add(frame);

        const holeMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
        const hole = new THREE.Mesh(slotHoleGeo, holeMat);
        hole.position.z = 0.01;
        holeGroup.add(hole);

        const hitMesh = new THREE.Mesh(slotHitGeo, new THREE.MeshBasicMaterial({ visible: false }));
        hitMesh.rotation.x = Math.PI / 2;
        hitMesh.userData.slotIndex = idx;
        holeGroup.add(hitMesh);

        barrelGeometryGroup.add(holeGroup);
        activeHoleMeshes.push(hitMesh);

        slots.push({
          index: idx,
          theta,
          y: ring.y,
          radius: r + 0.06,
          occupied: false,
          frameMat,
          holeGroup
        });
        idx += 1;
      }
    });

    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    fitOrbitCamera(
      camera,
      controls,
      aspect,
      { centerY: 0.35, worldWidth: sizeCfg.worldW, worldHeight: sizeCfg.worldH * Math.max(0.95, heightScale), defaultPhi: 1.24, defaultTheta: 0 },
      false
    );
  }

  function updateHud() {
    const actor = actors[currentTurnIdx] || { name: '你', isHuman: true };
    if (turnBadge) {
      turnBadge.textContent = gameOver ? '💥 機關觸發！' : `🗡️ 輪到：${actor.name}`;
    }
    if (countBadge) {
      countBadge.textContent = `${insertedCount} / ${swordCount}`;
    }
    if (tensionBadge) {
      const remaining = Math.max(1, swordCount - insertedCount);
      const pct = gameOver ? 100 : Math.min(99, Math.round((trapIndices.size / remaining) * 100));
      tensionBadge.textContent = `${pct}%`;
    }
    updateRewardPreview();
  }

  function startNewGame(keepActors = false) {
    roundId += 1;
    currentMode = modeSelect?.value || 'classic';
    currentDiff = diffSelect?.value || 'normal';
    currentSizeKey = sizeSelect?.value || 'M';
    heightScale = (Number(heightSlider?.value) || 100) / 100;
    if (heightValEl) heightValEl.textContent = `${heightScale.toFixed(2).replace(/\.00$/, '.0')}x`;
    currentThemeKey = themeSelect?.value || 'classic';
    swordCount = Number(swordsSelect?.value) || 18;
    playerCount = Number(playersSelect?.value) || 4;

    if (!keepActors || actors.length !== playerCount) {
      buildActors();
    } else {
      actors.forEach((a) => { a.eliminated = false; });
      currentTurnIdx = 0;
    }

    rebuildBarrelGeometry();

    // Assign trap indices based on difficulty
    trapIndices = new Set();
    const trapCount =
      currentDiff === 'hard' ? 2 : currentDiff === 'random' ? 1 + Math.floor(Math.random() * 3) : 1;
    while (trapIndices.size < Math.min(trapCount, swordCount - 1)) {
      trapIndices.add(Math.floor(Math.random() * swordCount));
    }

    insertedCount = 0;
    gameOver = false;
    roundSettled = false;
    isAnimatingTurn = false;
    survivalScore = 0;
    pirateFlying = false;
    barrelShake = 0;
    cameraShake = 0;
    pirateGroup.rotation.set(0, 0, 0);
    hoverPreviewSword.visible = false;

    updateHud();
    if (statusEl) {
      statusEl.textContent = `新機關已設好（${currentSizeKey} 桶・${swordCount} 劍・${actors.length} 人）！點擊任何鎖匙窿插劍！`;
    }
  }

  function recordOutcomeOnce(isWin, detailText) {
    if (roundSettled) return;
    roundSettled = true;
    const tier = getRewardTier(isWin);
    const res = app?.recordGameOutcome?.({
      matchKey: `pirate:${roundId}`,
      gameId: 'pirate',
      outcome: isWin ? 'win' : 'loss',
      tier,
      detail: detailText
    });
    if (res?.applied && statusEl) {
      const sign = res.delta >= 0 ? `+${res.delta}` : String(res.delta);
      statusEl.textContent += ` 💰 ${sign} R Coin`;
    }
  }

  function advanceTurn() {
    const alive = actors.filter((a) => !a.eliminated);
    if (alive.length <= 1) {
      const winner = alive[0];
      gameOver = true;
      const humanWon = Boolean(winner?.isHuman);
      sound.playPirateSurprise(humanWon);
      recordOutcomeOnce(humanWon, `Sudden Death 最後生還：${winner?.name || '玩家'}`);
      if (statusEl) {
        statusEl.textContent = humanWon
          ? `🎉 最後生還者係【${winner.name}】！你贏咗！`
          : `🏆 【${winner?.name}】成為最後生還者！`;
      }
      updateHud();
      return;
    }

    let next = (currentTurnIdx + 1) % actors.length;
    while (actors[next].eliminated) {
      next = (next + 1) % actors.length;
    }
    currentTurnIdx = next;
    updateHud();

    const nextActor = actors[currentTurnIdx];
    if (!nextActor.isHuman && !gameOver) {
      setTimeout(() => {
        if (gameOver || paused) return;
        const available = slots.filter((s) => !s.occupied);
        if (available.length > 0) {
          const pick = available[Math.floor(Math.random() * available.length)];
          insertSwordAtSlot(pick.index);
        }
      }, 650);
    }
  }

  function insertSwordAtSlot(slotIndex) {
    if (gameOver || isAnimatingTurn) return;
    const slot = slots[slotIndex];
    if (!slot || slot.occupied) return;

    slot.occupied = true;
    isAnimatingTurn = true;
    hoverPreviewSword.visible = false;
    insertedCount += 1;

    const actor = actors[currentTurnIdx];
    const swordColor = actor.isHuman
      ? SWORD_COLORS[selectedColorKey]
      : Object.values(SWORD_COLORS)[actor.id % 4];
    const swordMesh = createSwordMesh(swordColor, false);

    // Position outside barrel and animate inward thrust
    const dirX = Math.sin(slot.theta);
    const dirZ = Math.cos(slot.theta);
    swordMesh.position.set(dirX * (slot.radius + 0.9), slot.y, dirZ * (slot.radius + 0.9));
    swordMesh.rotation.y = slot.theta;
    swordsGroup.add(swordMesh);

    const startDist = slot.radius + 0.9;
    const endDist = slot.radius + 0.14;
    const animObj = { mesh: swordMesh, dirX, dirZ, y: slot.y, dist: startDist, targetDist: endDist, speed: 9.5 };
    activeSwords.push(animObj);

    const tension = insertedCount / Math.max(1, swordCount);
    sound.playPirateSwordInsert(tension);
    barrelShake = 0.06;

    setTimeout(() => {
      if (paused) {
        isAnimatingTurn = false;
        return;
      }

      if (trapIndices.has(slotIndex)) {
        // BOOM! Pirate Pops!
        sound.playPirateSuspense();
        setTimeout(() => {
          sound.playPiratePop();
          barrelShake = 0.24;
          cameraShake = 0.14;
          pirateFlying = true;
          pirateVel.set((Math.random() - 0.5) * 3.5, 11.5, (Math.random() - 0.5) * 3.5);
          pirateRotVel.set(6, 9, 5);

          if (currentMode === 'sudden-death' && actors.filter((a) => !a.eliminated).length > 2) {
            actor.eliminated = true;
            if (actor.isHuman) {
              gameOver = true;
              sound.playPirateSurprise(false);
              recordOutcomeOnce(false, `Sudden Death 觸發機關淘汰 (${insertedCount}/${swordCount})`);
              if (statusEl) statusEl.textContent = `💥 【${actor.name}】篤中機關被淘汰！`;
              app?.showVarietyCaption?.(`💥 ${actor.name} 淘汰！`, 'danger');
            } else {
              if (statusEl) statusEl.textContent = `💥 【${actor.name}】篤中機關出局！繼續下一位！`;
              isAnimatingTurn = false;
              setTimeout(() => {
                if (!gameOver) {
                  pirateFlying = false;
                  const sizeCfg = BARREL_SIZES[currentSizeKey] || BARREL_SIZES.M;
                  pirateGroup.position.set(0, 2.28 * heightScale * 0.45 - 0.34, 0);
                  pirateGroup.rotation.set(0, 0, 0);
                  pirateGroup.scale.setScalar(0.88 + (sizeCfg.scale - 1) * 0.45);
                  trapIndices.delete(slotIndex);
                  const remaining = slots.filter((s) => !s.occupied);
                  if (remaining.length > 0) {
                    trapIndices.add(remaining[Math.floor(Math.random() * remaining.length)].index);
                  }
                  advanceTurn();
                }
              }, 1100);
            }
            updateHud();
            return;
          }

          gameOver = true;
          const humanWon = !actor.isHuman;
          sound.playPirateSurprise(humanWon);
          recordOutcomeOnce(humanWon, `${actor.name} 篤中機關 (${insertedCount}/${swordCount})`);
          if (statusEl) {
            statusEl.textContent = humanWon
              ? `🎉 【${actor.name}】篤中機關飛起啦！你贏咗！`
              : `💥 哎呀！【${actor.name}】篤中機關，桶大叔飛上天啦！`;
          }
          app?.showVarietyCaption?.(humanWon ? '🎉 臭手對手出局！' : '💥 桶大叔飛走啦！', humanWon ? 'win' : 'danger');
          isAnimatingTurn = false;
          updateHud();
        }, 240);
      } else {
        if (actor.isHuman && currentMode === 'survival') {
          survivalScore += 1;
        }
        isAnimatingTurn = false;
        if (insertedCount >= swordCount - trapIndices.size) {
          gameOver = true;
          sound.playPirateSurprise(true);
          recordOutcomeOnce(true, `安全插滿 ${insertedCount} 劍通關！`);
          if (statusEl) statusEl.textContent = `🏆 奇蹟！全部安全鎖匙窿插滿，你贏晒！`;
          updateHud();
          return;
        }
        if (statusEl) {
          statusEl.textContent = `😮 【${actor.name}】安全過關！(${insertedCount}/${swordCount})`;
        }
        advanceTurn();
      }
    }, 180);
  }

  // ==================== Raycasting & Pointer Interaction ====================
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  function updateRaycaster(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    return true;
  }

  renderer.domElement.addEventListener('pointermove', (e) => {
    if (gameOver || isAnimatingTurn || !actors[currentTurnIdx]?.isHuman) {
      hoverPreviewSword.visible = false;
      return;
    }
    if (!updateRaycaster(e.clientX, e.clientY)) return;
    const hits = raycaster.intersectObjects(activeHoleMeshes, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData.slotIndex;
      const slot = slots[idx];
      if (slot && !slot.occupied) {
        hoverPreviewSword.visible = true;
        hoverPreviewSword.position.set(
          Math.sin(slot.theta) * (slot.radius + 0.42),
          slot.y,
          Math.cos(slot.theta) * (slot.radius + 0.42)
        );
        hoverPreviewSword.rotation.y = slot.theta;
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
    }
    hoverPreviewSword.visible = false;
    renderer.domElement.style.cursor = 'grab';
  });

  renderer.domElement.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 8) return;
    if (gameOver || isAnimatingTurn || !actors[currentTurnIdx]?.isHuman) return;
    if (!updateRaycaster(e.clientX, e.clientY)) return;
    const hits = raycaster.intersectObjects(activeHoleMeshes, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData.slotIndex;
      sound.unlockAudio();
      insertSwordAtSlot(idx);
    }
  });

  // ==================== UI Bindings ====================
  colorBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockAudio();
      sound.playTick();
      selectedColorKey = btn.dataset.color || 'red';
      colorBtns.forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
      disposeObject3D(hoverPreviewSword);
      barrelRig.remove(hoverPreviewSword);
      hoverPreviewSword = createSwordMesh(SWORD_COLORS[selectedColorKey], true);
      hoverPreviewSword.visible = false;
      barrelRig.add(hoverPreviewSword);
    });
  });

  [modeSelect, diffSelect, sizeSelect, themeSelect, swordsSelect, playersSelect].forEach((sel) => {
    sel?.addEventListener('change', () => {
      sound.unlockAudio();
      sound.playTick();
      startNewGame(false);
    });
  });

  heightSlider?.addEventListener('input', () => {
    heightScale = (Number(heightSlider.value) || 100) / 100;
    if (heightValEl) heightValEl.textContent = `${heightScale.toFixed(2).replace(/\.00$/, '.0')}x`;
    startNewGame(false);
  });

  namesInput?.addEventListener('change', () => {
    startNewGame(false);
  });

  shuffleBtn?.addEventListener('click', () => {
    sound.unlockAudio();
    sound.playTick();
    buildActors();
    shuffleArray(actors);
    currentTurnIdx = 0;
    startNewGame(true);
    if (statusEl) {
      statusEl.textContent = `🔀 已隨機排位！順序：${actors.map((a) => a.name).join(' → ')}`;
    }
  });

  btnNew?.addEventListener('click', () => {
    sound.unlockAudio();
    sound.playTick();
    startNewGame(false);
  });

  btnCamLeft?.addEventListener('click', () => {
    const offset = camera.position.clone().sub(controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.45);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  });

  btnCamRight?.addEventListener('click', () => {
    const offset = camera.position.clone().sub(controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.45);
    camera.position.copy(controls.target).add(offset);
    controls.update();
  });

  btnCamReset?.addEventListener('click', () => {
    const sizeCfg = BARREL_SIZES[currentSizeKey] || BARREL_SIZES.M;
    const aspect = container.clientWidth / Math.max(1, container.clientHeight);
    fitOrbitCamera(
      camera,
      controls,
      aspect,
      { centerY: 0.35, worldWidth: sizeCfg.worldW, worldHeight: sizeCfg.worldH * Math.max(0.95, heightScale), defaultPhi: 1.24, defaultTheta: 0 },
      true
    );
  });

  const resizeSub = observeViewport3D(container, renderer, camera, (_w, _h, aspect) => {
    const sizeCfg = BARREL_SIZES[currentSizeKey] || BARREL_SIZES.M;
    fitOrbitCamera(
      camera,
      controls,
      aspect,
      { centerY: 0.35, worldWidth: sizeCfg.worldW, worldHeight: sizeCfg.worldH * Math.max(0.95, heightScale), defaultPhi: 1.24, defaultTheta: 0 },
      false
    );
  });

  // ==================== Animation Loop ====================
  let lastTs = performance.now();

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    if (paused || (app?.isActive && !app.isActive())) return;

    // Sword thrust-in animation
    for (let i = 0; i < activeSwords.length; i += 1) {
      const s = activeSwords[i];
      if (s.dist > s.targetDist) {
        s.dist = Math.max(s.targetDist, s.dist - s.speed * dt);
        s.mesh.position.set(s.dirX * s.dist, s.y, s.dirZ * s.dist);
      }
    }

    // Barrel shake recoil
    if (barrelShake > 0.002) {
      barrelRig.position.set(
        (Math.random() - 0.5) * barrelShake,
        (Math.random() - 0.5) * barrelShake * 0.5,
        (Math.random() - 0.5) * barrelShake
      );
      barrelShake *= Math.exp(-14 * dt);
    } else {
      barrelRig.position.set(0, 0, 0);
    }

    // Camera shake on pop
    if (cameraShake > 0.002) {
      controls.target.set(
        (Math.random() - 0.5) * cameraShake,
        0.55 + (Math.random() - 0.5) * cameraShake,
        (Math.random() - 0.5) * cameraShake
      );
      cameraShake *= Math.exp(-10 * dt);
    } else {
      controls.target.set(0, 0.55, 0);
    }

    // Pirate flying physics
    if (pirateFlying) {
      pirateVel.y -= 18 * dt;
      pirateGroup.position.addScaledVector(pirateVel, dt);
      pirateGroup.rotation.x += pirateRotVel.x * dt;
      pirateGroup.rotation.y += pirateRotVel.y * dt;
      pirateGroup.rotation.z += pirateRotVel.z * dt;
    }

    controls.update();
    renderer.render(scene, camera);
  }

  startNewGame(false);
  resizeSub.syncSize();
  rafId = requestAnimationFrame(animate);

  return {
    onPause() {
      paused = true;
    },
    onResume() {
      paused = false;
      lastTs = performance.now();
      resizeSub.syncSize();
    },
    destroy() {
      cancelAnimationFrame(rafId);
      resizeSub.disconnect();
      disposeObject3D(scene);
      renderer.dispose();
    }
  };
}
