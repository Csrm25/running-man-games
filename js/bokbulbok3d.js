// Three.js 3D Bokbulbok Punishment Stage ("3D 福不福生熟蛋危機 & 3D 物理懲罰轉盤")
// Mode A: 6 interactive 3D eggs in a wooden crate (4 boiled safe, 2 raw egg yolk 3D splat!)
// Mode B: Real 3D tilted Wheel of Fortune with brass pegs, flapping clapper physics, and direct mouse/touch swipe-to-spin!

import * as THREE from '../vendor/three.module.js?v=20261229d';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js?v=20261229d';
import { OrbitControls } from '../vendor/OrbitControls.js?v=20261229d';
import { sound } from './audio.js?v=20261229d';
import { t, onLangChange } from './i18n.js?v=20261229d';
import { fitFixedCamera, observeViewport3D } from './viewport3d.js?v=20261229d';
import {
  getWoodPBR,
  getEggshellPBR,
  applyStudioLighting,
  attachWebGLContextHandlers,
  disposeSceneResources,
  createPerfController
} from './resilience3d.js?v=20261229d';
import {
  createStudioEnvironment,
  getEffectiveDPR,
  getShadowMapSize,
  getMaxAnisotropy,
  onQualityChange
} from './textures3d.js?v=20261229d';

const EGGS_BOUNDS = {
  centerY: 0.08,
  worldWidth: 5.05,
  worldHeight: 3.15,
  elevationRad: 0.52
};

const WHEEL_BOUNDS = {
  centerY: 0.56,
  worldWidth: 4.68,
  worldHeight: 4.68,
  elevationRad: 0.16
};

export function initBokbulbok3D(app) {
  const container = document.getElementById('bokbulbok-3d-container');
  const btnModeEggs = document.getElementById('bbb-mode-eggs');
  const btnModeWheel = document.getElementById('bbb-mode-wheel');
  const hudLeft = document.getElementById('bbb-hud-left');
  const btnResetEggs = document.getElementById('bbb-reset-eggs-btn');
  const btnSpin = document.getElementById('bbb-spin-btn');
  const customPanel = document.getElementById('bbb-custom-panel');
  const itemForm = document.getElementById('bbb-item-form');
  const itemInput = document.getElementById('bbb-item-input');
  const itemChips = document.getElementById('bbb-item-chips');
  const statusEl = document.getElementById('bbb-status-text');
  const eggCountSelect = document.getElementById('bbb-egg-count');
  const eggCustomInput = document.getElementById('bbb-egg-custom');
  const camPresetBtns = document.querySelectorAll('.bbb-cam-btn');

  let paused = false;
  let rafId = null;
  let subMode = 'eggs'; // 'eggs' | 'wheel'
  let traySeq = 0;
  let currentTrayId = '';
  let crackedInTray = 0;
  let spinSeq = 0;
  let currentSpinId = '';
  let eggCount = 6;

  // ==================== Three.js Scene ====================
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);
  camera.position.set(0, 2.35, 4.45);
  camera.lookAt(0, 0.35, 0);

  const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(getEffectiveDPR(2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const envTex = createStudioEnvironment(renderer);
  if (envTex) {
    scene.environment = envTex;
    if ('environmentIntensity' in scene) scene.environmentIntensity = 0.72;
  }
  container.appendChild(renderer.domElement);
  const perfCtrl = createPerfController(renderer, { label: 'Egg' });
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
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 2.8;
  controls.maxDistance = 12.5;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.target.set(0, 0.35, 0);
  controls.update();

  function setCameraPreset(preset) {
    if (preset === 'front') camera.position.set(0, 2.35, 4.45);
    else if (preset === 'side') camera.position.set(6.0, 2.5, 0.2);
    else if (preset === 'top') camera.position.set(0, 6.8, 0.8);
    else camera.position.set(2.3, 2.8, 4.6); // diagonal
    controls.target.set(0, 0.35, 0);
    controls.update();
    camPresetBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.cam === preset));
  }

  const camBtnHandlers = [];
  camPresetBtns.forEach((btn) => {
    const h = () => setCameraPreset(btn.dataset.cam);
    camBtnHandlers.push([btn, h]);
    btn.addEventListener('click', h);
  });

  const bbbLights = applyStudioLighting(scene, 'bokbulbok');
  const unsubQuality = onQualityChange(() => {
    renderer.setPixelRatio(getEffectiveDPR(2));
    const s = Math.min((window.innerWidth || 1024) < 768 ? 512 : 1024, getShadowMapSize() || 1024);
    if (bbbLights?.key?.shadow) {
      bbbLights.key.shadow.mapSize.set(s, s);
      bbbLights.key.shadow.map?.dispose?.();
      bbbLights.key.shadow.map = null;
    }
    const maxA = getMaxAnisotropy(renderer);
    scene.traverse((obj) => {
      const m = obj.material;
      if (m && m.map) { m.map.anisotropy = maxA; m.map.needsUpdate = true; }
    });
  });

  const trayWoodPBR = getWoodPBR({ key: 'bbb-tray-oak', base: '#854d27', dark: '#4f2b12', highlight: '#b06d3c', planks: 4, repeatX: 2, repeatY: 1, seed: 121 });
  const eggshellPBR = getEggshellPBR();

  // ==================== Group A: 3D Raw vs Boiled Egg Roulette ====================
  const eggsStage = new THREE.Group();
  scene.add(eggsStage);

  const trayMesh = new THREE.Mesh(
    new RoundedBoxGeometry(4.2, 0.34, 2.5, 4, 0.08),
    new THREE.MeshStandardMaterial({
      map: trayWoodPBR.map,
      bumpMap: trayWoodPBR.bumpMap,
      bumpScale: 0.022,
      roughnessMap: trayWoodPBR.roughnessMap,
      roughness: 0.78,
      metalness: 0.04
    })
  );
  trayMesh.position.y = -0.35;
  trayMesh.receiveShadow = true;
  trayMesh.castShadow = true;
  eggsStage.add(trayMesh);

  const shellDebrisGroup = new THREE.Group();
  eggsStage.add(shellDebrisGroup);
  const brokenShellPieces = [];

  function spawnBrokenEggDebris(isRaw, targetPos, shellColor) {
    const halfGeo = new THREE.SphereGeometry(0.31, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const shellMat = new THREE.MeshStandardMaterial({
      color: shellColor || 0xfef3c7,
      roughness: 0.55,
      side: THREE.DoubleSide
    });
    const startY = 1.45;
    const startZ = -(currentTrayDims.d / 2 + 0.25);

    for (let h = 0; h < 2; h++) {
      const half = new THREE.Mesh(halfGeo, shellMat);
      half.castShadow = true;
      half.receiveShadow = true;
      half.position.set(
        (Math.random() - 0.5) * 0.4,
        startY + Math.random() * 0.25,
        startZ + 0.2
      );
      half.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      shellDebrisGroup.add(half);
      const tx = targetPos.x + (h === 0 ? -0.14 : 0.14) + (Math.random() - 0.5) * 0.18;
      const tz = targetPos.z + (Math.random() - 0.5) * 0.24;
      brokenShellPieces.push({
        mesh: half,
        vx: (tx - half.position.x) * 2.1,
        vy: 1.6 + Math.random() * 1.2,
        vz: (tz - half.position.z) * 2.1,
        rx: (Math.random() - 0.5) * 9,
        ry: (Math.random() - 0.5) * 9,
        rz: (Math.random() - 0.5) * 9,
        settled: false,
        floorY: -0.08 + Math.random() * 0.04
      });
    }

    const fragGeo = new THREE.TetrahedronGeometry(0.11, 0);
    for (let f = 0; f < 4; f++) {
      const frag = new THREE.Mesh(fragGeo, shellMat);
      frag.scale.set(1.2, 0.35, 1.0);
      frag.castShadow = true;
      frag.position.set((Math.random() - 0.5) * 0.5, startY, startZ + 0.25);
      shellDebrisGroup.add(frag);
      const tx = targetPos.x + (Math.random() - 0.5) * 0.28;
      const tz = targetPos.z + (Math.random() - 0.5) * 0.28;
      brokenShellPieces.push({
        mesh: frag,
        vx: (tx - frag.position.x) * 2.3,
        vy: 1.8 + Math.random() * 1.5,
        vz: (tz - frag.position.z) * 2.3,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        settled: false,
        floorY: -0.15 + Math.random() * 0.03
      });
    }

    for (const p of brokenShellPieces) {
      if (!p.settled) continue;
      const dx = p.mesh.position.x - targetPos.x;
      const dz = p.mesh.position.z - targetPos.z;
      if (dx * dx + dz * dz < 0.65) {
        p.settled = false;
        p.vx = dx * 1.6 + (Math.random() - 0.5) * 0.5;
        p.vy = 0.7 + Math.random() * 0.6;
        p.vz = dz * 1.6 + (Math.random() - 0.5) * 0.5;
      }
    }

    if (isRaw) {
      const white = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.35, 0.025, 18),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.72, roughness: 0.12 })
      );
      white.position.set(targetPos.x, -0.16, targetPos.z);
      const yolk = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.12, metalness: 0.05 })
      );
      yolk.scale.set(1.15, 0.45, 1.15);
      yolk.position.set(targetPos.x, -0.13, targetPos.z);
      shellDebrisGroup.add(white, yolk);
    }
  }


  const eggs = [];
  const eggHitMeshes = [];
  const cupMeshes = [];
  const cupMat = new THREE.MeshStandardMaterial({ color: 0x5c3419, roughness: 0.8 });

  const TRAY_SIZES = {
    small:  { minW: 3.0, minD: 2.0, padX: 0.7, padZ: 0.7 },
    medium: { minW: 4.0, minD: 2.6, padX: 1.0, padZ: 0.9 },
    large:  { minW: 5.2, minD: 3.4, padX: 1.4, padZ: 1.2 },
    xlarge: { minW: 6.4, minD: 4.2, padX: 1.8, padZ: 1.5 }
  };
  let currentTrayDims = { w: 4.0, d: 2.6 };

  function computeEggLayout(count, sizeKey = 'medium') {
    const cfg = TRAY_SIZES[sizeKey] || TRAY_SIZES.medium;
    const cols = count <= 4 ? 2 : count <= 6 ? 3 : count <= 12 ? 4 : count <= 18 ? 5 : 6;
    const rows = Math.ceil(count / cols);
    const spacingX = Math.max(0.86, (cfg.minW - cfg.padX) / Math.max(1, cols));
    const spacingZ = Math.max(0.86, (cfg.minD - cfg.padZ) / Math.max(1, rows));
    const trayW = Math.max(cfg.minW, cols * spacingX + cfg.padX);
    const trayD = Math.max(cfg.minD, rows * spacingZ + cfg.padZ);
    currentTrayDims = { w: trayW, d: trayD };
    const positions = [];
    for (let i = 0; i < count; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const itemsInRow = r === rows - 1 ? count - r * cols : cols;
      const x = (c - (itemsInRow - 1) / 2) * spacingX;
      const z = (r - (rows - 1) / 2) * spacingZ;
      positions.push({ x, z });
    }
    return { positions, trayW, trayD };
  }

  // Seated Blue R-Man Mascot Challenger behind the table
  const challenger = new THREE.Group();
  challenger.position.set(0, 0.08, -1.72);
  eggsStage.add(challenger);

  const rManBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e78f0, roughness: 0.38, metalness: 0.08 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });

  const cTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.96, 24), rManBlueMat);
  cTorso.position.y = 0.26;
  cTorso.castShadow = true;
  challenger.add(cTorso);

  const cHead = new THREE.Group();
  cHead.position.set(0, 1.16, 0);
  challenger.add(cHead);

  cTorso.visible = true;
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfcd5b5, roughness: 0.52 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.50, 28, 24), skinMat);
  headSphere.castShadow = true;
  cHead.add(headSphere);

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.54), hairMat);
  hairCap.rotation.x = -0.22;
  hairCap.position.y = 0.04;
  cHead.add(hairCap);

  [-0.5, 0.5].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), skinMat);
    ear.position.set(ex, 0, 0);
    cHead.add(ear);
  });

  const armGeo = new THREE.CapsuleGeometry(0.12, 0.52, 6, 10);
  const leftArm = new THREE.Mesh(armGeo, rManBlueMat);
  leftArm.position.set(-0.62, 0.45, 0.18);
  leftArm.rotation.set(-0.55, 0, 0.25);
  const charRightArm = new THREE.Mesh(armGeo, rManBlueMat);
  charRightArm.position.set(0.62, 0.45, 0.18);
  charRightArm.rotation.set(-0.55, 0, -0.25);
  challenger.add(leftArm, charRightArm);

  const tableTop = new THREE.Mesh(
    new THREE.CylinderGeometry(7.5, 7.5, 0.2, 40),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.08 })
  );
  tableTop.position.set(0, -0.62, -0.5);
  tableTop.receiveShadow = true;
  eggsStage.add(tableTop);

  // White 'R' forehead emblem on the R-Man head
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 128;
  rCanvas.height = 128;
  const rCtx = rCanvas.getContext('2d');
  rCtx.clearRect(0, 0, 128, 128);
  rCtx.fillStyle = '#ffffff';
  rCtx.font = '900 92px "Plus Jakarta Sans", sans-serif';
  rCtx.textAlign = 'center';
  rCtx.textBaseline = 'middle';
  rCtx.fillText('R', 64, 68);
  const rTex = new THREE.CanvasTexture(rCanvas);
  rTex.colorSpace = THREE.SRGBColorSpace;
  const rEmblem = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.42),
    new THREE.MeshBasicMaterial({ map: rTex, transparent: true })
  );
  rEmblem.position.set(0, 0.22, 0.49);
  cHead.add(rEmblem);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 12), whiteMat);
  eyeL.position.set(-0.16, 0.06, 0.41);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.16;
  cHead.add(eyeL, eyeR);

  const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), darkMat);
  pupilL.position.set(-0.16, 0.06, 0.46);
  const pupilR = pupilL.clone();
  pupilR.position.x = 0.16;
  cHead.add(pupilL, pupilR);

  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.04), darkMat);
  browL.position.set(-0.16, 0.18, 0.43);
  const browR = browL.clone();
  browR.position.x = 0.16;
  cHead.add(browL, browR);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.04), darkMat);
  mouth.position.set(0, -0.16, 0.43);
  cHead.add(mouth);

  const foreheadYolk = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.15, metalness: 0.08 })
  );
  foreheadYolk.scale.set(1.2, 0.9, 0.4);
  foreheadYolk.position.set(0.04, 0.26, 0.48);
  foreheadYolk.visible = false;
  cHead.add(foreheadYolk);

  const foreheadWhite = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.85, roughness: 0.15 })
  );
  foreheadWhite.scale.set(1.3, 1.1, 0.3);
  foreheadWhite.position.set(0.02, 0.22, 0.47);
  foreheadWhite.visible = false;
  cHead.add(foreheadWhite);

  const armPivot = new THREE.Group();
  armPivot.position.set(0.62, 0.62, 0.08);
  challenger.add(armPivot);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.55, 8, 12), rManBlueMat);
  rightArm.position.set(0, -0.25, 0.22);
  rightArm.rotation.x = -0.85;
  armPivot.add(rightArm);

  let challengerMood = 'idle';
  function setChallengerMood(mood) {
    challengerMood = mood;
    if (mood === 'idle') {
      foreheadYolk.visible = false;
      foreheadWhite.visible = false;
      eyeL.scale.set(1, 1, 1);
      eyeR.scale.set(1, 1, 1);
      browL.rotation.z = 0;
      browR.rotation.z = 0;
      mouth.scale.set(1, 1, 1);
      cHead.rotation.set(0, 0, 0);
      armPivot.rotation.set(0, 0, 0);
    } else if (mood === 'suspense') {
      eyeL.scale.set(1, 0.35, 1);
      eyeR.scale.set(1, 0.35, 1);
      browL.rotation.z = -0.25;
      browR.rotation.z = 0.25;
      mouth.scale.set(0.7, 1.3, 1);
    } else if (mood === 'raw') {
      foreheadYolk.visible = true;
      foreheadWhite.visible = true;
      eyeL.scale.set(1.35, 1.35, 1);
      eyeR.scale.set(1.35, 1.35, 1);
      browL.rotation.z = 0.3;
      browR.rotation.z = -0.3;
      mouth.scale.set(1.1, 2.8, 1);
      cHead.rotation.x = -0.22;
    } else if (mood === 'safe') {
      foreheadYolk.visible = false;
      foreheadWhite.visible = false;
      eyeL.scale.set(1.1, 0.65, 1);
      eyeR.scale.set(1.1, 0.65, 1);
      browL.rotation.z = 0.15;
      browR.rotation.z = -0.15;
      mouth.scale.set(1.4, 1.1, 1);
      cHead.rotation.x = 0.1;
    }
  }

  function setupEggs() {
    traySeq += 1;
    currentTrayId = `${Date.now().toString(36)}_${traySeq}`;
    crackedInTray = 0;
    traySettled = false;
    brokenShellPieces.length = 0;
    while (shellDebrisGroup.children.length) {
      const c = shellDebrisGroup.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }
    eggs.forEach((e) => eggsStage.remove(e.group));
    eggs.length = 0;
    eggHitMeshes.length = 0;
    cupMeshes.forEach((c) => eggsStage.remove(c));
    cupMeshes.length = 0;

    const { positions, trayW, trayD } = computeEggLayout(eggCount);
    trayMesh.geometry.dispose();
    trayMesh.geometry = new RoundedBoxGeometry(trayW, 0.34, trayD, 4, 0.08);
    challenger.position.set(0, 0.08, -(trayD / 2 + 0.55));

    positions.forEach((pos) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.32, 0.22, 22), cupMat);
      cup.position.set(pos.x, -0.16, pos.z);
      eggsStage.add(cup);
      cupMeshes.push(cup);
    });

    const rawCount = Math.max(1, Math.min(eggCount - 1, Math.round(eggCount * 0.33)));
    const rawSet = new Set();
    while (rawSet.size < rawCount) {
      rawSet.add(Math.floor(Math.random() * eggCount));
    }

    positions.forEach((pos, idx) => {
      const g = new THREE.Group();
      g.position.set(pos.x, 0.28, pos.z);

      const shellMat = new THREE.MeshStandardMaterial({
        color: idx % 2 === 0 ? 0xf6dec5 : 0xf2cfa9,
        bumpMap: eggshellPBR.bumpMap,
        bumpScale: 0.012,
        roughnessMap: eggshellPBR.roughnessMap,
        roughness: 0.56,
        metalness: 0.03
      });
      const eggMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 20), shellMat);
      eggMesh.scale.set(1, 1.34, 1);
      eggMesh.castShadow = true;
      eggMesh.userData.eggIdx = idx;

      g.add(eggMesh);
      eggsStage.add(g);
      eggHitMeshes.push(eggMesh);

      eggs.push({
        idx,
        isRaw: rawSet.has(idx),
        cracked: false,
        group: g,
        eggMesh,
        baseY: 0.28,
        anim: null
      });
    });

    setChallengerMood('idle');
    updateEggHud();
    if (statusEl && subMode === 'eggs') {
      statusEl.textContent = t('bbb.eggIntro', { total: eggCount, raw: rawCount });
    }
  }

  eggCountSelect?.addEventListener('change', () => {
    if (eggCountSelect.value === 'custom') {
      if (eggCustomInput) eggCustomInput.hidden = false;
      const v = Math.max(4, Math.min(16, Math.floor(Number(eggCustomInput?.value) || 6)));
      eggCount = v;
    } else {
      if (eggCustomInput) eggCustomInput.hidden = true;
      eggCount = Math.max(4, Math.min(16, Math.floor(Number(eggCountSelect.value) || 6)));
    }
    setupEggs();
  });

  eggCustomInput?.addEventListener('change', () => {
    const v = Math.max(4, Math.min(16, Math.floor(Number(eggCustomInput.value) || 6)));
    eggCustomInput.value = String(v);
    eggCount = v;
    setupEggs();
  });

  function updateEggHud() {
    const safeLeft = eggs.filter((e) => !e.cracked && !e.isRaw).length;
    const rawLeft = eggs.filter((e) => !e.cracked && e.isRaw).length;
    if (hudLeft && subMode === 'eggs') {
      hudLeft.textContent = t('bbb.hudLeft', { safe: safeLeft, raw: rawLeft });
    }
  }

  let traySettled = false;

  function crackEgg(idx) {
    const e = eggs[idx];
    if (!e || e.cracked || e.anim || traySettled) return;
    const trayToken = currentTrayId;
    e.anim = { startTs: performance.now(), startX: e.group.position.x, startZ: e.group.position.z };
    setChallengerMood('suspense');
    sound.playEggSuspenseCountdown();

    setTimeout(() => {
      if (trayToken !== currentTrayId || traySettled) return;
      e.cracked = true;
      e.anim = null;
      const trayPos = e.basePos ? e.basePos.clone() : e.group.position.clone();
      if (e.eggMesh) {
        e.group.remove(e.eggMesh);
        e.eggMesh.geometry?.dispose?.();
        e.eggMesh.material?.dispose?.();
        e.eggMesh = null;
      }
      eggsStage.remove(e.group);
      crackedInTray += 1;
      spawnBrokenEggDebris(e.isRaw, trayPos, e.shellColor);
      sound.playEggCrack(e.isRaw);

      if (e.isRaw) {
        traySettled = true;
        setChallengerMood('raw');
        const tier = crackedInTray === 1 ? 'difficultLoss' : 'normalLoss';
        const res = app.recordGameOutcome({
          matchKey: `bokbulbok:egg:${trayToken}`,
          gameId: 'bokbulbok',
          outcome: 'loss',
          tier,
          detail: t('bb.rawDetail', { n: crackedInTray })
        });
        const coinTxt = res.appliedDelta < 0 ? `${res.appliedDelta} ${t('p1.rcoin')}` : t('p1.rcoinFloor');
        app.showVarietyCaption(t('bbb.rawCaption', { coins: coinTxt }), 'danger');
        if (statusEl) statusEl.textContent = t('bbb.rawStatus', { coins: coinTxt });
      } else {
        setChallengerMood('safe');

        const safeLeft = eggs.filter((x) => !x.cracked && !x.isRaw).length;
        if (safeLeft === 0) {
          traySettled = true;
          const res = app.recordGameOutcome({
            matchKey: `bokbulbok:egg:${trayToken}`,
            gameId: 'bokbulbok',
            outcome: 'win',
            tier: 'difficultWin',
            detail: t('bb.clearDetail')
          });
          app.showVarietyCaption(t('bbb.winCaption', { n: res.appliedDelta }), 'win');
          if (statusEl) statusEl.textContent = t('bbb.winStatus', { total: eggs.filter((x) => !x.isRaw).length, n: res.appliedDelta });
        } else {
          app.showVarietyCaption(t('bbb.safeCaption', { left: safeLeft }), 'win');
          if (statusEl) statusEl.textContent = t('bbb.safeStatus', { left: safeLeft });
        }
      }
      updateEggHud();
    }, 220);
  }

  // ==================== Group B: 3D Tilted Punishment Wheel of Fortune ====================
  const wheelStage = new THREE.Group();
  wheelStage.visible = false;
  scene.add(wheelStage);

  const DEFAULT_WHEEL_KEYS = ['bbb.w1', 'bbb.w2', 'bbb.w3', 'bbb.w4', 'bbb.w5', 'bbb.w6'];
  let wheelItems = DEFAULT_WHEEL_KEYS.map((k) => t(k));

  // Stand Pedestal
  const standMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.7, 2.4, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.4 })
  );
  standMesh.position.set(0, -0.3, -0.45);
  wheelStage.add(standMesh);

  // Tilted Wheel Rig so it shows rich 3D thickness & pegs!
  const wheelTiltRig = new THREE.Group();
  wheelTiltRig.rotation.x = -0.26;
  wheelTiltRig.position.y = 0.52;
  wheelStage.add(wheelTiltRig);

  const wheelDiscGroup = new THREE.Group();
  wheelTiltRig.add(wheelDiscGroup);

  let wheelBodyMesh = null;
  let wheelFaceMesh = null;
  let pegGroup = new THREE.Group();
  wheelDiscGroup.add(pegGroup);

  // Gold Rim & Center Cap
  const rimMesh = new THREE.Mesh(
    new THREE.TorusGeometry(1.98, 0.1, 18, 64),
    new THREE.MeshStandardMaterial({ color: 0xfcc419, metalness: 0.72, roughness: 0.25 })
  );
  wheelDiscGroup.add(rimMesh);

  const hubCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.32, 0.24, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e78f0, metalness: 0.4, roughness: 0.3 })
  );
  hubCap.rotation.x = Math.PI / 2;
  hubCap.position.z = 0.08;
  wheelDiscGroup.add(hubCap);

  // 3D Top Clapper Pointer that physically flicks when pegs hit it!
  const clapperPivot = new THREE.Group();
  clapperPivot.position.set(0, 2.12, 0.16);
  wheelTiltRig.add(clapperPivot);

  const clapperMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.44, 16),
    new THREE.MeshStandardMaterial({ color: 0xef3b42, roughness: 0.3 })
  );
  clapperMesh.rotation.z = Math.PI;
  clapperMesh.position.y = -0.14;
  clapperPivot.add(clapperMesh);

  function buildWheelTexture() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 1024;
    const cx = c.getContext('2d');
    const palette = ['#1e78f0', '#ef3b42', '#20c078', '#f59e0b', '#0891b2', '#e11d48', '#2563eb', '#d97706'];
    const n = wheelItems.length;
    const arc = (Math.PI * 2) / n;

    for (let i = 0; i < n; i++) {
      // Canvas Y points down, while Three.js XY plane +Y points up; draw clockwise in canvas = counter-clockwise in XY
      // To make slice i occupy [i*arc, (i+1)*arc] in Three.js standard polar angle (+X=0, +Y=PI/2):
      const a0 = -(i + 1) * arc;
      const a1 = -i * arc;
      cx.beginPath();
      cx.moveTo(512, 512);
      cx.arc(512, 512, 504, a0, a1);
      cx.closePath();
      cx.fillStyle = palette[i % palette.length];
      cx.fill();
      cx.lineWidth = 8;
      cx.strokeStyle = '#ffffff';
      cx.stroke();

      cx.save();
      cx.translate(512, 512);
      cx.rotate((a0 + a1) / 2);
      cx.textAlign = 'right';
      cx.fillStyle = '#ffffff';
      cx.font = '900 44px "Noto Sans HK", sans-serif';
      cx.shadowColor = 'rgba(0,0,0,0.45)';
      cx.shadowBlur = 6;
      cx.fillText(wheelItems[i], 456, 15);
      cx.restore();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function rebuild3DWheel() {
    if (!wheelBodyMesh) {
      const bodyGeo = new THREE.CylinderGeometry(1.96, 1.96, 0.16, 64);
      const sideMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
      wheelBodyMesh = new THREE.Mesh(bodyGeo, sideMat);
      wheelBodyMesh.rotation.x = Math.PI / 2;
      wheelBodyMesh.castShadow = true;
      wheelDiscGroup.add(wheelBodyMesh);
    }
    if (wheelFaceMesh) {
      wheelDiscGroup.remove(wheelFaceMesh);
      wheelFaceMesh.geometry.dispose();
    }
    const faceGeo = new THREE.CircleGeometry(1.95, 64);
    const faceMat = new THREE.MeshStandardMaterial({ map: buildWheelTexture(), roughness: 0.36 });
    wheelFaceMesh = new THREE.Mesh(faceGeo, faceMat);
    wheelFaceMesh.position.z = 0.083;
    wheelDiscGroup.add(wheelFaceMesh);

    // Rebuild 3D Brass Pegs at every slice boundary
    wheelDiscGroup.remove(pegGroup);
    pegGroup = new THREE.Group();
    const pegMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.85, roughness: 0.2 });
    const n = wheelItems.length;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.18, 12), pegMat);
      peg.rotation.x = Math.PI / 2;
      peg.position.set(Math.cos(a) * 1.88, Math.sin(a) * 1.88, 0.12);
      pegGroup.add(peg);
    }
    wheelDiscGroup.add(pegGroup);
    renderWheelChips();
  }

  function renderWheelChips() {
    if (!itemChips) return;
    itemChips.innerHTML = '';
    wheelItems.forEach((label, idx) => {
      const chip = document.createElement('span');
      chip.className = 'wheel-chip';
      const txt = document.createElement('span');
      txt.textContent = label;
      chip.appendChild(txt);

      if (wheelItems.length > 2) {
        const del = document.createElement('button');
        del.type = 'button';
        del.textContent = '✕';
        del.addEventListener('click', () => {
          wheelItems.splice(idx, 1);
          rebuild3DWheel();
        });
        chip.appendChild(del);
      }
      itemChips.appendChild(chip);
    });
  }

  let wheelAngle = 0;
  let wheelVel = 0;
  let wheelSpinning = false;
  let lastPegSector = -1;

  function triggerWheelSpin(initialVel) {
    if (wheelSpinning) return;
    spinSeq += 1;
    currentSpinId = `${Date.now().toString(36)}_${spinSeq}`;
    wheelVel = initialVel || (0.34 + Math.random() * 0.18);
    wheelSpinning = true;
    if (statusEl) statusEl.textContent = t('bb.wheelSpin');
  }

  // ==================== Pointer Raycasting (Click Eggs OR Swipe-Flick 3D Wheel!) ====================
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let wheelDrag = null;
  let lastHoveredEgg = -1;

  function updatePtr(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  const onPointerMove = (e) => {
    updatePtr(e);
    if (subMode === 'eggs') {
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(eggHitMeshes, false);
      const hitIdx = hits.length ? hits[0].object.userData.eggIdx : -1;
      if (hitIdx !== lastHoveredEgg) {
        lastHoveredEgg = hitIdx;
        if (hitIdx >= 0) sound.playEggSelect();
      }
      eggs.forEach((egg) => {
        if (!egg.cracked && !egg.anim) {
          egg.group.position.y = egg.idx === hitIdx ? 0.44 : 0.28;
        }
      });
      renderer.domElement.style.cursor = hitIdx >= 0 ? 'pointer' : 'default';
    } else if (wheelDrag) {
      const dy = e.clientY - wheelDrag.y;
      const dx = e.clientX - wheelDrag.x;
      const delta = (dx - dy) * 0.008;
      wheelAngle += delta;
      wheelDrag.vel = delta;
      wheelDrag.x = e.clientX;
      wheelDrag.y = e.clientY;
    }
  };
  const onPointerDown = (e) => {
    updatePtr(e);
    if (subMode === 'eggs') {
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(eggHitMeshes, false);
      if (hits.length) {
        sound.playEggSelect();
        crackEgg(hits[0].object.userData.eggIdx);
      }
    } else if (!wheelSpinning) {
      wheelDrag = { x: e.clientX, y: e.clientY, vel: 0 };
    }
  };
  const onWindowPointerUp = () => {
    if (wheelDrag) {
      if (Math.abs(wheelDrag.vel) > 0.03) {
        triggerWheelSpin(Math.min(0.55, Math.max(0.22, Math.abs(wheelDrag.vel) * 3.5)));
      }
      wheelDrag = null;
    }
  };

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onWindowPointerUp);

  function syncBokbulbokCamera(aspect) {
    const a = aspect || camera.aspect || 1;
    fitFixedCamera(camera, a, subMode === 'eggs' ? EGGS_BOUNDS : WHEEL_BOUNDS);
  }

  // ==================== UI Mode Switching ====================
  function setSubMode(mode) {
    subMode = mode;
    const isEggs = mode === 'eggs';
    eggsStage.visible = isEggs;
    wheelStage.visible = !isEggs;
    btnResetEggs.hidden = !isEggs;
    btnSpin.hidden = isEggs;
    customPanel.hidden = isEggs;
    customPanel.style.display = isEggs ? 'none' : 'flex';

    btnModeEggs.className = isEggs ? 'btn-3d' : 'btn-3d btn-neutral';
    btnModeWheel.className = !isEggs ? 'btn-3d' : 'btn-3d btn-neutral';

    syncBokbulbokCamera(camera.aspect);

    if (isEggs) {
      updateEggHud();
      if (statusEl) statusEl.textContent = t('bb.eggHint');
    } else {
      if (hudLeft) hudLeft.textContent = t('bb.wheelHud');
      if (statusEl) statusEl.textContent = t('bb.wheelHint');
    }
  }

  const onModeEggs = () => { sound.playTick(); setSubMode('eggs'); };
  const onModeWheel = () => { sound.playTick(); setSubMode('wheel'); };
  const onResetEggs = () => { sound.playEggSelect(); setupEggs(); };
  const onSpinClick = () => { if (!wheelSpinning) triggerWheelSpin(); };
  const onItemSubmit = (e) => {
    e.preventDefault();
    const v = itemInput.value.trim();
    if (!v || wheelItems.length >= 10) return;
    wheelItems.push(v);
    itemInput.value = '';
    rebuild3DWheel();
  };

  btnModeEggs.addEventListener('click', onModeEggs);
  btnModeWheel.addEventListener('click', onModeWheel);
  btnResetEggs.addEventListener('click', onResetEggs);
  btnSpin.addEventListener('click', onSpinClick);
  itemForm.addEventListener('submit', onItemSubmit);

  const vpObserver = observeViewport3D(container, renderer, camera, (_w, _h, aspect) => {
    syncBokbulbokCamera(aspect);
  });

  // ==================== Uncapped 120Hz+ Delta-Time Animation Loop ====================
  function animate(now) {
    if (paused || contextLost) {
      rafId = null;
      return;
    }
    const dt = perfCtrl.tick(now);
    const frameScale = dt * 60;

    if (subMode === 'eggs') {
      for (let i = 0; i < eggs.length; i++) {
        const e = eggs[i];
        if (e.anim) {
          const p = Math.min(1, (now - e.anim.startTs) / 210);
          e.group.position.x = THREE.MathUtils.lerp(e.anim.startX, 0.08, p);
          e.group.position.y = 0.28 + Math.sin(p * Math.PI * 0.65) * 1.18;
          e.group.position.z = THREE.MathUtils.lerp(e.anim.startZ, -1.24, p);
          e.group.rotation.x = p * 0.9;
          armPivot.rotation.x = -p * 1.35;
        } else if (!e.cracked) {
          e.group.rotation.z = Math.sin(now * 0.003 + e.idx) * 0.04;
        }
      }
    } else {
      if (wheelSpinning) {
        wheelAngle += wheelVel * frameScale;
        wheelVel *= Math.exp(-0.846 * dt);

        const n = wheelItems.length;
        const sector = Math.floor((((wheelAngle % (Math.PI * 2)) + Math.PI * 2) / (Math.PI * 2)) * n);
        if (sector !== lastPegSector) {
          lastPegSector = sector;
          clapperPivot.rotation.z = -0.48;
          sound.playWheelPeg(wheelVel);
        }

        if (wheelVel < 0.0022) {
          wheelVel = 0;
          wheelSpinning = false;
          const arc = (Math.PI * 2) / n;
          // Determine winning slice at top (12 o'clock = +PI/2 in XY plane)
          const norm = (((Math.PI / 2 - wheelAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const winIdx = Math.floor(norm / arc) % n;
          const prize = wheelItems[winIdx];

          const isSafe = /\u514d\u6b7b|\u52a0\u5206|\u734e|\u5b89\u5168|SAFE|WIN/i.test(prize);
          const isHeavy = /\u6c34\u70ae|\u8acb\u5168\u5834|\u7d42\u6975|\u96d9\u500d/i.test(prize);
          sound.playWheelResult(isSafe);
          const outcome = isSafe ? 'win' : 'loss';
          const tier = isSafe ? 'difficultWin' : isHeavy ? 'difficultLoss' : 'normalLoss';
          const res = app.recordGameOutcome({
            matchKey: `bokbulbok:wheel:${currentSpinId}`,
            gameId: 'bokbulbok',
            outcome,
            tier,
            detail: t('bb.wheelDetail', { prize })
          });
          const coinTxt =
            res.appliedDelta > 0
              ? `+${res.appliedDelta} ${t('p1.rcoin')}`
              : res.appliedDelta < 0
                ? `${res.appliedDelta} ${t('p1.rcoin')}`
                : t('p1.rcoinFloor');
          app.showVarietyCaption(t('cap.bok.result', { prize, coin: coinTxt }), isSafe ? 'win' : 'danger');
          if (statusEl) statusEl.textContent = t('bb.wheelDone', { prize, coin: coinTxt });
        }
      }

      wheelDiscGroup.rotation.z = wheelAngle;
      clapperPivot.rotation.z *= Math.exp(-11.9 * dt); // Spring return of clapper (refresh-rate independent)
    }

    controls.update();
    const maxX = Math.max(0.8, currentTrayDims.w / 2 - 0.25);
    const maxZ = Math.max(0.6, currentTrayDims.d / 2 - 0.25);
    for (const p of brokenShellPieces) {
      if (p.settled) continue;
      p.vy -= 9.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.mesh.rotation.z += p.rz * dt;
      if (p.mesh.position.x > maxX || p.mesh.position.x < -maxX) {
        p.mesh.position.x = Math.max(-maxX, Math.min(maxX, p.mesh.position.x));
        p.vx *= -0.45;
      }
      if (p.mesh.position.z > maxZ || p.mesh.position.z < -maxZ) {
        p.mesh.position.z = Math.max(-maxZ, Math.min(maxZ, p.mesh.position.z));
        p.vz *= -0.45;
      }
      if (p.mesh.position.y <= p.floorY) {
        p.mesh.position.y = p.floorY;
        if (Math.abs(p.vy) < 0.75) {
          p.vy = 0; p.vx = 0; p.vz = 0;
          p.settled = true;
        } else {
          p.vy = -p.vy * 0.35;
          p.vx *= 0.6;
          p.vz *= 0.6;
        }
      }
    }
    for (let i = 0; i < eggs.length; i++) {
      const eg = eggs[i];
      if (!eg.cracked && eg.group) {
        eg.group.rotation.z = Math.sin(now * 0.003 + i * 1.3) * 0.035;
      }
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }

  setupEggs();
  rebuild3DWheel();
  setSubMode('eggs');

  return {
    onPause() {
      paused = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    },
    onResume() {
      paused = false;
      vpObserver.syncSize();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = contextLost ? null : requestAnimationFrame(animate);
    },
    onModeChange(mode) {
      const label = mode === 'self-play' ? t('p1.modeSelf') : mode === 'multiplayer-preview' ? t('p1.modeMulti') : t('p1.modeAi');
      app?.showVarietyCaption?.(t('bb.modeSwitched', { label }), 'info');
    },
    destroy() {
      paused = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onWindowPointerUp);
      camBtnHandlers.forEach(([b, h]) => b.removeEventListener('click', h));
      btnModeEggs.removeEventListener('click', onModeEggs);
      btnModeWheel.removeEventListener('click', onModeWheel);
      btnResetEggs.removeEventListener('click', onResetEggs);
      btnSpin.removeEventListener('click', onSpinClick);
      itemForm.removeEventListener('submit', onItemSubmit);
      unsubQuality?.();
      detachContext?.();
      vpObserver.disconnect();
      disposeSceneResources(scene, renderer, controls);
    }
  };
}
