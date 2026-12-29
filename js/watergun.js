// Running Man 7th Game: RM Water Gun Challenge (True 3D Three.js Poolside Arena)
// Features glossy 3D R-man mascots with water blasters, PBR wooden decks,
// sparkling swimming pool, 3D raycast aim reticle, water projectile arcs & splash bursts,
// 360° free-look camera toggle, and 120Hz delta-time clamping.

import * as THREE from '../vendor/three.module.js?v=20261230i';
import { sound } from './audio.js?v=20261230i';
import { t, onLangChange } from './i18n.js?v=20261230i';
import { observeViewport3D, fitFixedCamera } from './viewport3d.js?v=20261230i';
import { createCameraOrbit } from './camera-orbit.js?v=20261230i';
import {
  attachWebGLContextHandlers,
  disposeSceneResources,
  createPerfController
} from './resilience3d.js?v=20261230i';
import {
  applyOutdoorLighting,
  createSkyDome,
  createPBRMaterial,
  getEffectiveDPR,
  getShadowMapSize,
  onQualityChange
} from './textures3d.js?v=20261230i';
import { createRManCharacter, RMAN_ROYAL_BLUE } from './rman3d.js?v=20261230i';

const DIFF_CONFIG = {
  easy: { get name() { return t('wg.diffEasy'); }, aiSpeed: 2.8, fireMs: 1650, projSpeed: 6.8, damage: 8, color: 0xf59e0b, tierWin: 'normalWin', tierLoss: 'normalLoss' },
  normal: { get name() { return t('wg.diffNormal'); }, aiSpeed: 4.1, fireMs: 980, projSpeed: 8.8, damage: 14, color: 0xef4444, tierWin: 'difficultWin', tierLoss: 'normalLoss' },
  hard: { get name() { return t('wg.diffHard'); }, aiSpeed: 5.5, fireMs: 650, projSpeed: 10.6, damage: 18, color: 0x991b1b, tierWin: 'specialWin', tierLoss: 'difficultLoss' }
};

export function initWaterGun(app) {
  const legacyCanvas = document.getElementById('wg-stage-canvas');
  const stageWrap = document.getElementById('wg-stage-wrap') || legacyCanvas?.parentElement;
  if (legacyCanvas) legacyCanvas.style.display = 'none';

  const diffSelect = document.getElementById('wg-diff-select');
  const startBtn = document.getElementById('wg-start-btn');
  const leftBtn = document.getElementById('wg-left-btn');
  const rightBtn = document.getElementById('wg-right-btn');
  const shootBtn = document.getElementById('wg-shoot-btn');
  const playerHpBadge = document.getElementById('wg-player-hp');
  const aiHpBadge = document.getElementById('wg-ai-hp');
  const scoreBadge = document.getElementById('wg-score-badge');
  const statusEl = document.getElementById('wg-status-text');

  if (!stageWrap) return { onPause() {}, onResume() {}, destroy() {} };

  let paused = false;
  let rafId = null;
  let contextLost = false;

  let phase = 'IDLE'; // 'IDLE' | 'COUNTDOWN' | 'PLAYING' | 'WON' | 'LOST'
  let matchSeq = 0;
  let currentMatchId = '';
  let countdownVal = 3;
  let countdownTimer = null;

  const ARENA_HALF_W = 5.4;
  const PLAYER_Z = 3.6;
  const AI_Z = -3.6;

  let playerX = 0;
  let playerHp = 100;
  let playerHitFlash = 0;
  let playerCooldown = 0;

  let aiX = 0;
  let aiDir = 1;
  let aiHp = 100;
  let aiHitFlash = 0;
  let aiFireTimer = 0;

  let score = 0;
  let aimX = 0;
  let aimZ = AI_Z;

  const keys = { left: false, right: false };
  const projectiles = [];
  const splashes = [];

  // ==================== True 3D Poolside Arena ====================
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 120);
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(getEffectiveDPR(2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  stageWrap.style.position = 'relative';
  renderer.domElement.style.position = 'absolute';
  renderer.domElement.style.inset = '0';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  stageWrap.appendChild(renderer.domElement);

  const perfCtrl = createPerfController(renderer, { label: 'WaterGun3D' });

  const skyDome = createSkyDome({ topColor: 0x0284c7, midColor: 0x7dd3fc, bottomColor: 0xfef3c7, radius: 70 });
  scene.add(skyDome);
  const lightRig = applyOutdoorLighting(scene, renderer, {
    sunPos: [7, 14, 9],
    sunIntensity: 2.35,
    shadowBounds: 10
  });

  // Wooden decks (South player side & North AI side)
  const deckMat = createPBRMaterial('woodDeck', { roughness: 0.72, metalness: 0.04 }, { renderer, repeatX: 5, repeatY: 2 });
  const southDeck = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.8, 3.0), deckMat);
  southDeck.position.set(0, -0.4, 4.1);
  southDeck.receiveShadow = true;
  scene.add(southDeck);

  const northDeck = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.8, 3.0), deckMat);
  northDeck.position.set(0, -0.4, -4.1);
  northDeck.receiveShadow = true;
  scene.add(northDeck);

  // Sparkling pool in the middle
  const poolFloor = new THREE.Mesh(
    new THREE.BoxGeometry(13.2, 0.4, 5.4),
    new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.5 })
  );
  poolFloor.position.set(0, -0.6, 0);
  scene.add(poolFloor);

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    roughness: 0.1,
    metalness: 0.04,
    transmission: 0.25,
    transparent: true,
    opacity: 0.86,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(13.0, 5.2), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, -0.15, 0);
  scene.add(waterMesh);

  // Floating lane rope buoys
  const buoyGeo = new THREE.SphereGeometry(0.16, 10, 10);
  for (let i = -5; i <= 5; i += 1) {
    const b = new THREE.Mesh(
      buoyGeo,
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xfacc15 : 0xf43f5e, roughness: 0.3 })
    );
    b.position.set(i * 1.15, -0.1, 0);
    scene.add(b);
  }

  // Player & AI 3D R-Man Mascots + Water Blaster Props
  const playerChar = createRManCharacter({
    color: RMAN_ROYAL_BLUE,
    accentColor: 0xfacc15,
    nametagText: 'YOU',
    nametagColor: '#1d4ed8',
    useCosmetics: true,
    scale: 1.0,
    renderer
  });
  playerChar.group.position.set(0, 0, PLAYER_Z);
  playerChar.group.rotation.y = Math.PI;
  scene.add(playerChar.group);

  const blasterGeo = new THREE.BoxGeometry(0.22, 0.24, 0.65);
  const pBlaster = new THREE.Mesh(blasterGeo, new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.2 }));
  pBlaster.position.set(0.45, 0.95, 0.35);
  pBlaster.castShadow = true;
  playerChar.group.add(pBlaster);

  const aiChar = createRManCharacter({
    color: 0xef4444,
    accentColor: 0xfef08a,
    nametagText: 'RM',
    nametagColor: '#dc2626',
    scale: 1.02,
    renderer
  });
  aiChar.group.position.set(0, 0, AI_Z);
  scene.add(aiChar.group);

  const aBlaster = new THREE.Mesh(blasterGeo, new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.25, metalness: 0.2 }));
  aBlaster.position.set(0.45, 0.95, 0.35);
  aBlaster.castShadow = true;
  aiChar.group.add(aBlaster);

  // 3D Golden Aim Reticle
  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.36, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
  );
  reticle.rotation.x = -Math.PI / 2;
  reticle.position.set(0, 0.08, AI_Z);
  scene.add(reticle);

  // Reusable geometries for water orbs & splashes
  const projGeo = new THREE.SphereGeometry(0.22, 12, 12);
  const splashGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const pProjMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4, roughness: 0.08, clearcoat: 1.0 });
  const aProjMat = new THREE.MeshPhysicalMaterial({ color: 0xfb7185, emissive: 0xe11d48, emissiveIntensity: 0.4, roughness: 0.08, clearcoat: 1.0 });

  const WG_BOUNDS = { centerY: 0.85, worldWidth: 11.4, worldHeight: 7.4, elevationRad: 0.56 };
  const camOrbit = createCameraOrbit({
    container: stageWrap,
    camera,
    requireToggle: true,
    position: 'bottom-right',
    minPolar: 0.28,
    maxPolar: 1.4
  });
  const vpObserver = observeViewport3D(stageWrap, renderer, camera, (_w, _h, aspect) => {
    fitFixedCamera(camera, aspect, WG_BOUNDS);
    camOrbit.setBasePose(0, 0.6, 0);
  });
  camOrbit.setBasePose(0, 0.6, 0, true);

  const detachContext = attachWebGLContextHandlers(renderer, {
    container: stageWrap,
    lostMessage: t('webgl.restoring'),
    onLost: () => { contextLost = true; },
    onRestored: () => {
      contextLost = false;
      vpObserver.syncSize();
      renderer.shadowMap.needsUpdate = true;
      try { renderer.render(scene, camera); } catch {}
    }
  });

  const unsubQuality = onQualityChange(() => {
    renderer.setPixelRatio(getEffectiveDPR(2));
    if (lightRig?.sun) {
      const s = getShadowMapSize();
      lightRig.sun.shadow.mapSize.set(s, s);
      lightRig.sun.shadow.map?.dispose?.();
      lightRig.sun.shadow.map = null;
      renderer.shadowMap.needsUpdate = true;
    }
  });

  // Raycaster for aiming onto the horizontal arena plane
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);
  const hitPoint = new THREE.Vector3();

  function setAimFromEvent(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    if (raycaster.ray.intersectPlane(aimPlane, hitPoint)) {
      aimX = Math.max(-ARENA_HALF_W, Math.min(ARENA_HALF_W, hitPoint.x));
      aimZ = Math.max(AI_Z - 1.2, Math.min(0.8, hitPoint.z));
    }
  }

  function updateHud() {
    if (playerHpBadge) playerHpBadge.textContent = `${Math.max(0, playerHp)}%`;
    if (aiHpBadge) aiHpBadge.textContent = `${Math.max(0, aiHp)}%`;
    if (scoreBadge) scoreBadge.textContent = String(score);
  }

  function spawnSplash3D(x, y, z, colorHex, count = 10) {
    for (let i = 0; i < count; i += 1) {
      const mesh = new THREE.Mesh(splashGeo, new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 }));
      mesh.position.set(x, y, z);
      scene.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 3.4;
      splashes.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 1.6 + Math.random() * 2.8,
        vz: Math.sin(a) * spd,
        life: 0.4 + Math.random() * 0.25
      });
    }
  }

  function clearProjectiles() {
    projectiles.forEach((p) => scene.remove(p.mesh));
    projectiles.length = 0;
    splashes.forEach((s) => { scene.remove(s.mesh); s.mesh.material.dispose(); });
    splashes.length = 0;
  }

  function firePlayerShot() {
    if (phase !== 'PLAYING' || playerCooldown > 0) return;
    playerCooldown = 0.22;
    const dx = aimX - playerX;
    const dz = Math.min(-1.0, aimZ - PLAYER_Z);
    const len = Math.hypot(dx, dz) || 1;
    const spd = 12.2;
    const mesh = new THREE.Mesh(projGeo, pProjMat);
    mesh.position.set(playerX, 1.0, PLAYER_Z - 0.65);
    scene.add(mesh);
    projectiles.push({
      fromPlayer: true,
      mesh,
      vx: (dx / len) * spd,
      vz: (dz / len) * spd
    });
    sound.playWaterGunShoot();
  }

  function finishMatch(won) {
    phase = won ? 'WON' : 'LOST';
    const cfg = DIFF_CONFIG[diffSelect?.value || 'normal'] || DIFF_CONFIG.normal;
    const tier = won ? cfg.tierWin : cfg.tierLoss;
    if (won) sound.playWaterVictory();
    else sound.playWaterDefeat();

    const res = app?.recordGameOutcome?.({
      matchKey: currentMatchId,
      gameId: 'watergun',
      outcome: won ? 'win' : 'loss',
      tier,
      detail: t('wg.detail', { name: cfg.name, score })
    });
    const coinTxt = res?.applied ? ` (${res.delta >= 0 ? `+${res.delta}` : res.delta} ${t('p1.rcoin')})` : '';
    if (statusEl) {
      statusEl.textContent = won
        ? t('wg.winMsg', { name: cfg.name, coins: coinTxt })
        : t('wg.loseMsg', { name: cfg.name, coins: coinTxt });
    }
    app?.showVarietyCaption?.(won ? t('wg.winCap', { n: res?.delta ?? 30 }) : t('wg.loseCap'), won ? 'win' : 'danger');
    if (startBtn) startBtn.disabled = false;
    updateHud();
  }

  function startMatch() {
    if (countdownTimer) clearInterval(countdownTimer);
    matchSeq += 1;
    currentMatchId = `watergun:${Date.now().toString(36)}:${matchSeq}`;
    const cfg = DIFF_CONFIG[diffSelect?.value || 'normal'] || DIFF_CONFIG.normal;
    aiChar.setColors(cfg.color);
    playerX = 0;
    aiX = 0;
    aimX = 0;
    aimZ = AI_Z;
    playerHp = 100;
    aiHp = 100;
    score = 0;
    playerHitFlash = 0;
    aiHitFlash = 0;
    aiFireTimer = 0;
    clearProjectiles();
    updateHud();

    phase = 'COUNTDOWN';
    countdownVal = 3;
    if (startBtn) startBtn.disabled = true;
    sound.playWaterCountdown(3);
    if (statusEl) statusEl.textContent = t('wg.cdStart', { n: countdownVal });
    renderer.shadowMap.needsUpdate = true;

    countdownTimer = setInterval(() => {
      countdownVal -= 1;
      if (countdownVal > 0) {
        sound.playWaterCountdown(countdownVal);
        if (statusEl) statusEl.textContent = t('wg.cdTick', { n: countdownVal });
      } else {
        clearInterval(countdownTimer);
        countdownTimer = null;
        sound.playWaterCountdown(0);
        phase = 'PLAYING';
        if (statusEl) statusEl.textContent = t('wg.goMsg');
      }
    }, 650);
  }

  // Controls
  const onPointerMove = (e) => {
    if (camOrbit.isFreeLook()) return;
    setAimFromEvent(e.clientX, e.clientY);
  };
  const onPointerDown = (e) => {
    if (camOrbit.isFreeLook()) return;
    sound.unlockAudio();
    setAimFromEvent(e.clientX, e.clientY);
    firePlayerShot();
  };
  const onShootDown = (e) => { e.preventDefault(); sound.unlockAudio(); firePlayerShot(); };
  const onLeftDown = (e) => { e.preventDefault(); keys.left = true; };
  const onLeftUp = () => { keys.left = false; };
  const onRightDown = (e) => { e.preventDefault(); keys.right = true; };
  const onRightUp = () => { keys.right = false; };
  const onStartClick = () => { sound.unlockAudio(); startMatch(); };
  const onDiffChange = () => {
    const cfg = DIFF_CONFIG[diffSelect?.value || 'normal'] || DIFF_CONFIG.normal;
    aiChar.setColors(cfg.color);
  };
  const onKeyDown = (e) => {
    const tag = (e.target?.tagName || document.activeElement?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable || document.activeElement?.isContentEditable) return;
    if (!app?.isActive?.()) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    if (e.code === 'Space' && phase === 'PLAYING') {
      e.preventDefault();
      firePlayerShot();
    }
  };
  const onKeyUp = (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  };

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  shootBtn?.addEventListener('pointerdown', onShootDown);
  leftBtn?.addEventListener('pointerdown', onLeftDown);
  leftBtn?.addEventListener('pointerup', onLeftUp);
  leftBtn?.addEventListener('pointerleave', onLeftUp);
  leftBtn?.addEventListener('pointercancel', onLeftUp);
  rightBtn?.addEventListener('pointerdown', onRightDown);
  rightBtn?.addEventListener('pointerup', onRightUp);
  rightBtn?.addEventListener('pointerleave', onRightUp);
  rightBtn?.addEventListener('pointercancel', onRightUp);
  startBtn?.addEventListener('click', onStartClick);
  diffSelect?.addEventListener('change', onDiffChange);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  const unsubLang = onLangChange(updateHud);

  let elapsed = 0;
  function loop(now) {
    if (paused || contextLost) return;
    rafId = requestAnimationFrame(loop);
    const dt = perfCtrl.tick(now);
    elapsed += dt;

    const cfg = DIFF_CONFIG[diffSelect?.value || 'normal'] || DIFF_CONFIG.normal;

    if (phase === 'PLAYING') {
      const moveDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      playerX = Math.max(-ARENA_HALF_W, Math.min(ARENA_HALF_W, playerX + moveDir * 7.2 * dt));
      if (playerCooldown > 0) playerCooldown -= dt;

      aiX += aiDir * cfg.aiSpeed * dt;
      if (aiX < -ARENA_HALF_W) { aiX = -ARENA_HALF_W; aiDir = 1; }
      if (aiX > ARENA_HALF_W) { aiX = ARENA_HALF_W; aiDir = -1; }
      if (Math.random() < 0.015) aiDir *= -1;

      aiFireTimer += dt * 1000;
      if (aiFireTimer >= cfg.fireMs) {
        aiFireTimer = 0;
        const dx = playerX + (Math.random() - 0.5) * 1.4 - aiX;
        const dz = PLAYER_Z - AI_Z;
        const len = Math.hypot(dx, dz) || 1;
        const mesh = new THREE.Mesh(projGeo, aProjMat);
        mesh.position.set(aiX, 1.0, AI_Z + 0.65);
        scene.add(mesh);
        projectiles.push({
          fromPlayer: false,
          mesh,
          vx: (dx / len) * cfg.projSpeed,
          vz: (dz / len) * cfg.projSpeed
        });
      }

      for (let i = projectiles.length - 1; i >= 0; i -= 1) {
        const p = projectiles[i];
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.z += p.vz * dt;
        const px = p.mesh.position.x;
        const pz = p.mesh.position.z;

        if (p.fromPlayer && Math.hypot(px - aiX, pz - AI_Z) < 0.85) {
          aiHp = Math.max(0, aiHp - 14);
          aiHitFlash = 0.25;
          score += 100;
          spawnSplash3D(px, 1.0, pz, 0x38bdf8, 12);
          sound.playWaterSplashHit(false);
          scene.remove(p.mesh);
          projectiles.splice(i, 1);
          updateHud();
          if (aiHp <= 0) finishMatch(true);
          continue;
        }
        if (!p.fromPlayer && Math.hypot(px - playerX, pz - PLAYER_Z) < 0.82) {
          playerHp = Math.max(0, playerHp - cfg.damage);
          playerHitFlash = 0.28;
          spawnSplash3D(px, 1.0, pz, 0xfb7185, 12);
          sound.playWaterSplashHit(true);
          scene.remove(p.mesh);
          projectiles.splice(i, 1);
          updateHud();
          if (playerHp <= 0) finishMatch(false);
          continue;
        }
        if (Math.abs(px) > 10 || Math.abs(pz) > 10) {
          scene.remove(p.mesh);
          projectiles.splice(i, 1);
        }
      }
    }

    if (playerHitFlash > 0) playerHitFlash = Math.max(0, playerHitFlash - dt);
    if (aiHitFlash > 0) aiHitFlash = Math.max(0, aiHitFlash - dt);

    playerChar.group.position.x = playerX;
    aiChar.group.position.x = aiX;
    playerChar.update(dt, playerHitFlash > 0 ? 'stun' : phase === 'WON' ? 'celebrate' : 'idle');
    aiChar.update(dt, aiHitFlash > 0 ? 'stun' : phase === 'LOST' ? 'celebrate' : 'idle');

    reticle.visible = phase === 'PLAYING';
    reticle.position.set(aimX, 0.08, aimZ);
    reticle.rotation.z = elapsed * 2.2;

    waterMesh.position.y = -0.15 + Math.sin(elapsed * 2.8) * 0.03;

    for (let i = splashes.length - 1; i >= 0; i -= 1) {
      const s = splashes[i];
      s.life -= dt;
      if (s.life <= 0) {
        scene.remove(s.mesh);
        s.mesh.material.dispose();
        splashes.splice(i, 1);
        continue;
      }
      s.vy -= 9.5 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.material.opacity = Math.max(0, s.life * 2);
    }

    camOrbit.update(dt);
    renderer.render(scene, camera);
  }

  onDiffChange();
  vpObserver.syncSize();
  updateHud();
  rafId = requestAnimationFrame(loop);

  return {
    onPause() {
      paused = true;
      keys.left = false;
      keys.right = false;
      if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    },
    onResume() {
      paused = false;
      vpObserver.syncSize();
      renderer.shadowMap.needsUpdate = true;
      if (!rafId) rafId = requestAnimationFrame(loop);
    },
    onModeChange(mode) {
      const label = mode === 'self-play' ? t('p1.modeSelf') : mode === 'multiplayer-preview' ? t('p1.modeMulti') : t('p1.modeAi');
      if (statusEl) statusEl.textContent = t('wg.modeSwitched', { label });
    },
    destroy() {
      paused = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (countdownTimer) clearInterval(countdownTimer);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      shootBtn?.removeEventListener('pointerdown', onShootDown);
      leftBtn?.removeEventListener('pointerdown', onLeftDown);
      leftBtn?.removeEventListener('pointerup', onLeftUp);
      leftBtn?.removeEventListener('pointerleave', onLeftUp);
      leftBtn?.removeEventListener('pointercancel', onLeftUp);
      rightBtn?.removeEventListener('pointerdown', onRightDown);
      rightBtn?.removeEventListener('pointerup', onRightUp);
      rightBtn?.removeEventListener('pointerleave', onRightUp);
      rightBtn?.removeEventListener('pointercancel', onRightUp);
      startBtn?.removeEventListener('click', onStartClick);
      diffSelect?.removeEventListener('change', onDiffChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      unsubLang?.();
      unsubQuality?.();
      detachContext?.();
      vpObserver.disconnect();
      camOrbit.destroy();
      clearProjectiles();
      projGeo.dispose();
      splashGeo.dispose();
      pProjMat.dispose();
      aProjMat.dispose();
      playerChar.dispose();
      aiChar.dispose();
      disposeSceneResources(scene, renderer);
      renderer.domElement.remove();
      if (legacyCanvas) legacyCanvas.style.display = '';
    }
  };
}
