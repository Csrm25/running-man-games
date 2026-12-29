// Three.js 3D Dart Challenge (3D 飛鏢大轉盤)
// Large central 3D spinning target wheel, 4 difficulty levels (Easy/Normal/Hard/Expert),
// physical dart flight & sticking to the rotating wheel, and R Coin integration.

import * as THREE from '../vendor/three.module.js?v=20261230d';
import { sound } from './audio.js?v=20261230d';
import { t, onLangChange } from './i18n.js?v=20261230d';
import { fitFixedCamera, observeViewport3D } from './viewport3d.js?v=20261230d';
import { createCameraOrbit } from './camera-orbit.js?v=20261230d';
import {
  getCorkFeltPBR,
  getBrushedMetalPBR,
  applyStudioLighting,
  attachWebGLContextHandlers,
  disposeSceneResources,
  createPerfController
} from './resilience3d.js?v=20261230d';
import {
  createStudioEnvironment,
  getEffectiveDPR,
  getShadowMapSize,
  getMaxAnisotropy,
  onQualityChange
} from './textures3d.js?v=20261230d';

const DIFF_SETTINGS = {
  easy: { get label() { return t('dart.diffEasy'); }, spinSpeed: 1.1, bullR: 0.42, targetScore: 120, tierWin: 'normalWin', tierLoss: 'normalLoss' },
  normal: { get label() { return t('dart.diffNormal'); }, spinSpeed: 1.9, bullR: 0.30, targetScore: 150, tierWin: 'difficultWin', tierLoss: 'normalLoss' },
  hard: { get label() { return t('dart.diffHard'); }, spinSpeed: 2.8, bullR: 0.22, targetScore: 180, tierWin: 'difficultWin', tierLoss: 'difficultLoss' },
  expert: { get label() { return t('dart.diffExpert'); }, spinSpeed: 3.8, bullR: 0.15, targetScore: 210, tierWin: 'specialWin', tierLoss: 'difficultLoss' }
};

const SECTORS = [
  { label: '50', pts: 50, color: '#ef4444' },
  { label: '10', pts: 10, color: '#1e293b' },
  { label: '30', pts: 30, color: '#3b82f6' },
  { label: '20', pts: 20, color: '#eab308' },
  { label: '40', pts: 40, color: '#10b981' },
  { label: '15', pts: 15, color: '#334155' },
  { label: '25', pts: 25, color: '#f97316' },
  { label: '5', pts: 5, color: '#0f172a' }
];

const MAX_DARTS = 5;

function createWheelTexture(bullR) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const cx = 256;
  const cy = 256;
  const R = 248;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 512);

  const n = SECTORS.length;
  const arc = (Math.PI * 2) / n;
  for (let i = 0; i < n; i += 1) {
    const a0 = i * arc - Math.PI / 2;
    const a1 = a0 + arc;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, a0, a1);
    ctx.closePath();
    ctx.fillStyle = SECTORS[i].color;
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Score text
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a0 + arc / 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(SECTORS[i].label, R * 0.68, 0);
    ctx.restore();
  }

  // Bullseye
  const bullPx = (bullR / 2.15) * R;
  ctx.beginPath();
  ctx.arc(cx, cy, bullPx, 0, Math.PI * 2);
  ctx.fillStyle = '#facc15';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.font = '900 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('100', cx, cy);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDartMesh() {
  const g = new THREE.Group();
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.035, 0.24, 12),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 })
  );
  tip.rotation.x = -Math.PI / 2;
  tip.position.z = -0.12;
  g.add(tip);

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 0.42, 12),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 })
  );
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.18;
  g.add(body);

  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.18, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
  );
  tail.position.z = 0.42;
  g.add(tail);
  return g;
}

export function initDart3D(app) {
  const container = document.getElementById('dart-3d-container');
  const diffSelect = document.getElementById('dart-diff-select');
  const powerSlider = document.getElementById('dart-power-slider');
  const powerValEl = document.getElementById('dart-power-val');
  const startBtn = document.getElementById('dart-start-btn');
  const throwBtn = document.getElementById('dart-throw-btn');
  const scoreBadge = document.getElementById('dart-score-badge');
  const leftBadge = document.getElementById('dart-left-badge');
  const targetBadge = document.getElementById('dart-target-badge');
  const statusEl = document.getElementById('dart-status-text');

  if (!container) return { onPause() {}, onResume() {} };

  let paused = false;
  let rafId = null;

  const scene = new THREE.Scene();
  scene.background = null;

  const camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 40);
  const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(getEffectiveDPR(1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const envTex = createStudioEnvironment(renderer);
  if (envTex) {
    scene.environment = envTex;
    if ('environmentIntensity' in scene) scene.environmentIntensity = 0.72;
  }
  container.replaceChildren();
  container.appendChild(renderer.domElement);
  const perfCtrl = createPerfController(renderer, { label: 'Dart' });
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
      lastTs = performance.now();
      resizeSub?.syncSize?.();
      try { renderer.render(scene, camera); } catch {}
      if (!paused && !rafId) rafId = requestAnimationFrame(animate);
    }
  });

  const dartLights = applyStudioLighting(scene, 'dart');
  const unsubQuality = onQualityChange(() => {
    renderer.setPixelRatio(getEffectiveDPR(1.75));
    const s = Math.min((window.innerWidth || 1024) < 768 ? 512 : 1024, getShadowMapSize() || 1024);
    if (dartLights?.key?.shadow) {
      dartLights.key.shadow.mapSize.set(s, s);
      dartLights.key.shadow.map?.dispose?.();
      dartLights.key.shadow.map = null;
    }
    const maxA = getMaxAnisotropy(renderer);
    scene.traverse((obj) => {
      const m = obj.material;
      if (m && m.map) { m.map.anisotropy = maxA; m.map.needsUpdate = true; }
    });
    renderer.shadowMap.needsUpdate = true;
  });

  // Large Spinning 3D Wheel
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, 0.25, 0);
  scene.add(wheelGroup);

  const corkPBR = getCorkFeltPBR();
  const goldPBR = getBrushedMetalPBR({ key: 'dart-gold', base: '#eab308', streak: '#fef08a', roughBase: 68, repeatX: 4, repeatY: 1, seed: 511 });
  const sideMetalPBR = getBrushedMetalPBR({ key: 'dart-slate', base: '#334155', streak: '#64748b', roughBase: 120, repeatX: 6, repeatY: 1, seed: 512 });

  const wheelMat = new THREE.MeshStandardMaterial({
    map: createWheelTexture(0.30),
    bumpMap: corkPBR.bumpMap,
    bumpScale: 0.018,
    roughnessMap: corkPBR.roughnessMap,
    roughness: 0.78,
    metalness: 0.06
  });
  const wheelMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 0.22, 48), [
    new THREE.MeshStandardMaterial({ map: sideMetalPBR.map, bumpMap: sideMetalPBR.bumpMap, bumpScale: 0.012, roughnessMap: sideMetalPBR.roughnessMap, roughness: 0.55, metalness: 0.45 }),
    wheelMat,
    new THREE.MeshStandardMaterial({ color: 0x1e293b, bumpMap: sideMetalPBR.bumpMap, bumpScale: 0.01, roughness: 0.62, metalness: 0.25 })
  ]);
  wheelMesh.rotation.x = Math.PI / 2;
  wheelMesh.castShadow = true;
  wheelMesh.receiveShadow = true;
  wheelGroup.add(wheelMesh);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(2.18, 0.08, 14, 48),
    new THREE.MeshStandardMaterial({
      map: goldPBR.map,
      bumpMap: goldPBR.bumpMap,
      bumpScale: 0.015,
      roughnessMap: goldPBR.roughnessMap,
      metalness: 0.82,
      roughness: 0.28
    })
  );
  rim.position.z = 0.05;
  wheelGroup.add(rim);

  const stuckDartsGroup = new THREE.Group();
  wheelGroup.add(stuckDartsGroup);

  // Aim Reticle
  const aimReticle = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.16, 24),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
  );
  aimReticle.position.set(0, 0.25, 0.14);
  scene.add(aimReticle);

  let camOrbit = null;
  const resizeSub = observeViewport3D(container, renderer, camera, (_w, _h, aspect) => {
    fitFixedCamera(camera, aspect, { centerY: 0.25, worldWidth: 4.8, worldHeight: 4.6, elevationRad: 0.08 });
    camOrbit?.setBasePose(0, 0.25, 0);
  });
  camOrbit = createCameraOrbit({
    container,
    camera,
    requireToggle: true,
    position: 'bottom-right',
    minPolar: 0.35,
    maxPolar: 1.48,
    minAzimuth: -1.15,
    maxAzimuth: 1.15
  });
  camOrbit.setBasePose(0, 0.25, 0, true);

  // Game State
  let phase = 'IDLE'; // 'IDLE' | 'COUNTDOWN' | 'PLAYING' | 'DONE'
  let matchSeq = 0;
  let currentMatchId = '';
  let totalScore = 0;
  let dartsLeft = MAX_DARTS;
  let wheelAngle = 0;
  let flyingDart = null;
  let aimLocal = { x: 0, y: 0.25 };
  let countdownTimer = null;

  function getDiff() {
    return DIFF_SETTINGS[diffSelect?.value || 'normal'] || DIFF_SETTINGS.normal;
  }

  function updateHud() {
    const cfg = getDiff();
    if (scoreBadge) scoreBadge.textContent = String(totalScore);
    if (leftBadge) leftBadge.textContent = String(dartsLeft);
    if (targetBadge) targetBadge.textContent = String(cfg.targetScore);
    if (throwBtn) throwBtn.disabled = phase !== 'PLAYING' || Boolean(flyingDart);
  }

  function startMatch() {
    if (countdownTimer) clearInterval(countdownTimer);
    const cfg = getDiff();
    wheelMat.map?.dispose();
    wheelMat.map = createWheelTexture(cfg.bullR);
    wheelMat.needsUpdate = true;

    while (stuckDartsGroup.children.length > 0) {
      stuckDartsGroup.remove(stuckDartsGroup.children[0]);
    }

    matchSeq += 1;
    currentMatchId = `dart:${Date.now().toString(36)}:${matchSeq}`;
    totalScore = 0;
    dartsLeft = MAX_DARTS;
    flyingDart = null;
    phase = 'COUNTDOWN';
    updateHud();

    let count = 3;
    sound.playWaterCountdown(3);
    if (statusEl) statusEl.textContent = t('dart.cdStart', { n: count });

    countdownTimer = setInterval(() => {
      count -= 1;
      if (count > 0) {
        sound.playWaterCountdown(count);
        if (statusEl) statusEl.textContent = t('dart.cdTick', { n: count });
      } else {
        clearInterval(countdownTimer);
        countdownTimer = null;
        sound.playWaterCountdown(0);
        phase = 'PLAYING';
        updateHud();
        if (statusEl) statusEl.textContent = t('dart.goMsg', { target: cfg.targetScore });
      }
    }, 600);
  }

  function throwDart() {
    if (phase !== 'PLAYING' || flyingDart || dartsLeft <= 0) return;
    const pwr = (Number(powerSlider?.value) || 80) / 100;
    const jitter = (1 - pwr) * 0.28 + 0.06;
    const tx = aimReticle.position.x + (Math.random() - 0.5) * jitter;
    const ty = aimReticle.position.y + (Math.random() - 0.5) * jitter;

    const mesh = createDartMesh();
    mesh.position.set(tx, ty, 4.2);
    scene.add(mesh);

    flyingDart = {
      mesh,
      tx,
      ty,
      z: 4.2,
      speed: 14 + pwr * 8
    };
    sound.playDartThrow();
    updateHud();
  }

  function finishMatch() {
    phase = 'DONE';
    const cfg = getDiff();
    const won = totalScore >= cfg.targetScore;
    if (won) sound.playDartVictory();
    else sound.playDartDefeat();

    const res = app?.recordGameOutcome?.({
      matchKey: currentMatchId,
      gameId: 'dart',
      outcome: won ? 'win' : 'loss',
      tier: won ? cfg.tierWin : cfg.tierLoss,
      detail: t('dart.detail', { label: cfg.label, score: totalScore, target: cfg.targetScore })
    });
    const coinTxt = res?.applied ? ` (${res.delta >= 0 ? `+${res.delta}` : res.delta} ${t('p1.rcoin')})` : '';
    if (statusEl) {
      statusEl.textContent = won
        ? t('dart.winMsg', { score: totalScore, coin: coinTxt })
        : t('dart.loseMsg', { score: totalScore, target: cfg.targetScore, coin: coinTxt });
    }
    app?.showVarietyCaption?.(won ? t('cap.dart.win', { n: res?.delta ?? 50 }) : t('cap.dart.loss'), won ? 'win' : 'danger');
    updateHud();
  }

  // Pointer aim
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const boardPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.14);
  const hitVec = new THREE.Vector3();

  function updateAim(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    if (raycaster.ray.intersectPlane(boardPlane, hitVec)) {
      aimLocal.x = Math.max(-1.95, Math.min(1.95, hitVec.x));
      aimLocal.y = Math.max(-1.70, Math.min(2.20, hitVec.y));
      aimReticle.position.set(aimLocal.x, aimLocal.y, 0.15);
    }
  }

  const onPointerMove = (e) => updateAim(e.clientX, e.clientY);
  const onPointerDown = (e) => {
    sound.unlockAudio();
    updateAim(e.clientX, e.clientY);
    throwDart();
  };
  const onPowerInput = () => {
    if (powerValEl) powerValEl.textContent = `${powerSlider.value}%`;
  };
  const onDiffChange = () => updateHud();
  const onStartClick = () => {
    sound.unlockAudio();
    startMatch();
  };
  const onThrowClick = () => {
    sound.unlockAudio();
    throwDart();
  };

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  powerSlider?.addEventListener('input', onPowerInput);
  diffSelect?.addEventListener('change', onDiffChange);
  startBtn?.addEventListener('click', onStartClick);
  throwBtn?.addEventListener('click', onThrowClick);
  const unsubLang = onLangChange(() => updateHud());

  let lastTs = performance.now();
  function animate(now) {
    if (contextLost || paused) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(animate);
    const dt = perfCtrl.tick(now);
    lastTs = now;
    if (app?.isActive && !app.isActive()) return;

    const cfg = getDiff();
    wheelAngle += cfg.spinSpeed * dt;
    wheelGroup.rotation.z = wheelAngle;

    if (phase === 'PLAYING' && !flyingDart) {
      const swayAmp = diffSelect?.value === 'expert' ? 0.55 : diffSelect?.value === 'hard' ? 0.42 : 0.28;
      aimReticle.position.x = Math.max(-1.95, Math.min(1.95, aimLocal.x + Math.sin(now * 0.0032) * swayAmp));
      aimReticle.position.y = Math.max(-1.70, Math.min(2.20, aimLocal.y + Math.cos(now * 0.0025) * swayAmp));
    }

    if (flyingDart) {
      flyingDart.z -= flyingDart.speed * dt;
      flyingDart.mesh.position.z = flyingDart.z;
      if (flyingDart.z <= 0.14) {
        const localX = flyingDart.tx;
        const localY = flyingDart.ty - 0.25;
        const dist = Math.hypot(localX, localY);

        // Transform world impact into wheelGroup local coordinates so dart rotates with wheel!
        const cos = Math.cos(-wheelAngle);
        const sin = Math.sin(-wheelAngle);
        const wx = localX * cos - localY * sin;
        const wy = localX * sin + localY * cos;

        scene.remove(flyingDart.mesh);
        if (dist <= 2.15) {
          flyingDart.mesh.position.set(wx, wy, 0.14);
          stuckDartsGroup.add(flyingDart.mesh);

          let pts = 0;
          if (dist <= cfg.bullR) {
            pts = 100;
          } else {
            let ang = Math.atan2(wy, wx) + Math.PI / 2;
            if (ang < 0) ang += Math.PI * 2;
            const sectorIdx = Math.floor((ang / (Math.PI * 2)) * SECTORS.length) % SECTORS.length;
            pts = SECTORS[sectorIdx].pts;
          }
          totalScore += pts;
          sound.playDartHit(pts);
          if (statusEl) statusEl.textContent = pts === 100 ? t('dart.bullseye') : t('dart.hitPts', { pts });
        } else {
          sound.playDartHit(0);
          if (statusEl) statusEl.textContent = t('dart.missOut');
        }

        flyingDart = null;
        dartsLeft -= 1;
        updateHud();
        if (dartsLeft <= 0) finishMatch();
      }
    }

    camOrbit?.update(0.016);
    renderer.render(scene, camera);
  }

  updateHud();
  resizeSub.syncSize();
  rafId = requestAnimationFrame(animate);

  return {
    onPause() {
      paused = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    },
    onResume() {
      paused = false;
      lastTs = performance.now();
      resizeSub.syncSize();
      if (!contextLost && !rafId) rafId = requestAnimationFrame(animate);
    },
    onModeChange(mode) {
      const label = mode === 'self-play' ? t('p1.modeSelf') : mode === 'multiplayer-preview' ? t('p1.modeMulti') : t('p1.modeAi');
      if (statusEl) statusEl.textContent = t('dart.modeSwitched', { label });
    },
    destroy() {
      paused = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      powerSlider?.removeEventListener('input', onPowerInput);
      diffSelect?.removeEventListener('change', onDiffChange);
      startBtn?.removeEventListener('click', onStartClick);
      throwBtn?.removeEventListener('click', onThrowClick);
      unsubLang?.();
      unsubQuality?.();
      detachContext?.();
      resizeSub.disconnect();
      camOrbit?.destroy?.();
      disposeSceneResources(scene, renderer);
    }
  };
}
