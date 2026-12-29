// Running Man 6th Game: RM Tug of War (True 3D Three.js Poolside Arena)
// Features 4v4 glossy 3D R-man mascots, braided hemp rope with red marker flag,
// central water penalty pool, bright sky dome, PBR decks, 360° free-look camera,
// 3-2-1-GO countdown, rhythmic pull timing meter, team synergy burst, and 120Hz delta-time clamping.

import * as THREE from '../vendor/three.module.js?v=20261230e';
import { sound } from './audio.js?v=20261230e';
import { t, onLangChange } from './i18n.js?v=20261230e';
import { observeViewport3D, fitFixedCamera } from './viewport3d.js?v=20261230e';
import { createCameraOrbit } from './camera-orbit.js?v=20261230e';
import {
  attachWebGLContextHandlers,
  disposeSceneResources,
  createPerfController
} from './resilience3d.js?v=20261230e';
import {
  applyOutdoorLighting,
  createSkyDome,
  createPBRMaterial,
  getEffectiveDPR,
  getShadowMapSize,
  onQualityChange
} from './textures3d.js?v=20261230e';
import { createRManCharacter, RMAN_ROYAL_BLUE } from './rman3d.js?v=20261230e';

const OPPONENTS = {
  sukjin: { get name() { return t('tug.team.sukjin'); }, power: 0.22, surge: 0.10, tierWin: 'normalWin', tierLoss: 'normalLoss', color: 0xf59e0b },
  sechan: { get name() { return t('tug.team.sechan'); }, power: 0.40, surge: 0.20, tierWin: 'difficultWin', tierLoss: 'normalLoss', color: 0xef4444 },
  jongkook: { get name() { return t('tug.team.jongkook'); }, power: 0.54, surge: 0.28, tierWin: 'specialWin', tierLoss: 'difficultLoss', color: 0xdc2626 }
};

export function initTugOfWar(app) {
  const legacyCanvas = document.getElementById('tug-stage-canvas');
  const stageWrap = document.getElementById('tug-stage-wrap') || legacyCanvas?.parentElement;
  if (legacyCanvas) legacyCanvas.style.display = 'none';

  const oppSelect = document.getElementById('tug-opponent-select');
  const posBadge = document.getElementById('tug-rope-pos-badge');
  const comboBadge = document.getElementById('tug-combo-badge');
  const meterCursor = document.getElementById('tug-rhythm-cursor');
  const pullBtn = document.getElementById('tug-pull-btn');
  const burstBtn = document.getElementById('tug-burst-btn');
  const startBtn = document.getElementById('tug-start-btn');
  const statusEl = document.getElementById('tug-status-text');

  if (!stageWrap) return { onPause() {}, onResume() {}, destroy() {} };

  let paused = false;
  let rafId = null;
  let contextLost = false;

  // Match state: 'IDLE' | 'COUNTDOWN' | 'PLAYING' | 'WON' | 'LOST' | 'PAUSED'
  let phase = 'IDLE';
  let pausedFrom = null;
  let matchSeq = 0;
  let currentMatchId = '';
  let countdownStep = 3;
  let countdownTimer = null;

  // Physics: ropePos in [-1, 1] -> -1 = opponent (Left) wins, +1 = player RM team (Right) wins
  let ropePos = 0;
  let ropeVel = 0;
  let rhythmPos = 50;
  let rhythmDir = 1;
  let burstCharge = 0;
  let burstActiveUntil = 0;
  let resumeGraceUntil = 0;
  let lastAiSurge = 0;
  let pullLean = 0;
  let shakeAmp = 0;

  // ==================== True 3D Arena Setup ====================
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

  const perfCtrl = createPerfController(renderer, { label: 'Tug3D' });

  const skyDome = createSkyDome({ topColor: 0x38bdf8, midColor: 0x93c5fd, bottomColor: 0xfef3c7, radius: 70 });
  scene.add(skyDome);
  const lightRig = applyOutdoorLighting(scene, renderer, {
    sunPos: [8, 15, 10],
    sunIntensity: 2.35,
    shadowBounds: 12
  });

  // Left & Right wooden competition decks flanking the central water penalty pool
  const deckMat = createPBRMaterial('woodDeck', { roughness: 0.72, metalness: 0.04 }, { renderer, repeatX: 4, repeatY: 2 });
  const deckGeo = new THREE.BoxGeometry(9.5, 0.9, 6.2);
  const leftDeck = new THREE.Mesh(deckGeo, deckMat);
  leftDeck.position.set(-6.55, -0.45, 0);
  leftDeck.receiveShadow = true;
  scene.add(leftDeck);

  const rightDeck = new THREE.Mesh(deckGeo, deckMat);
  rightDeck.position.set(6.55, -0.45, 0);
  rightDeck.receiveShadow = true;
  scene.add(rightDeck);

  // Yellow safety edge curbs
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.1 });
  const curbGeo = new THREE.BoxGeometry(0.28, 0.16, 6.28);
  const leftCurb = new THREE.Mesh(curbGeo, curbMat);
  leftCurb.position.set(-1.92, 0.06, 0);
  leftCurb.receiveShadow = true;
  scene.add(leftCurb);

  const rightCurb = new THREE.Mesh(curbGeo, curbMat);
  rightCurb.position.set(1.92, 0.06, 0);
  rightCurb.receiveShadow = true;
  scene.add(rightCurb);

  // Central Water Penalty Pool
  const poolBaseMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.5 });
  const poolBase = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.4, 6.2), poolBaseMat);
  poolBase.position.set(0, -0.65, 0);
  scene.add(poolBase);

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    roughness: 0.12,
    metalness: 0.05,
    transmission: 0.28,
    transparent: true,
    opacity: 0.86,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.85, 6.0), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, -0.18, 0);
  scene.add(waterMesh);

  // Background stadium perimeter & festive RM bunting poles
  const backWallMat = createPBRMaterial('stonePlaza', { roughness: 0.85 }, { renderer, repeatX: 6, repeatY: 1 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 2.4, 1.2), backWallMat);
  backWall.position.set(0, 1.0, -4.6);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const spectatorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
  const spectatorGeo = new THREE.CapsuleGeometry(0.24, 0.55, 6, 10);
  const spectators = [];
  for (let i = 0; i < 16; i += 1) {
    const m = new THREE.Mesh(spectatorGeo, spectatorMat.clone());
    m.material.color.setHSL(((i * 0.13) % 1), 0.58, 0.54);
    const sx = -9.5 + (i / 15) * 19;
    m.position.set(sx, 2.45, -4.5 + (i % 2) * 0.35);
    scene.add(m);
    spectators.push({ mesh: m, baseY: m.position.y, phase: i * 0.65 });
  }

  // Moving Rope + Teams Group
  const ropeTeamGroup = new THREE.Group();
  scene.add(ropeTeamGroup);

  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xc29356, roughness: 0.88, metalness: 0.02 });
  const ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 16.4, 14), ropeMat);
  ropeMesh.rotation.z = Math.PI / 2;
  ropeMesh.position.set(0, 0.92, 0);
  ropeMesh.castShadow = true;
  ropeTeamGroup.add(ropeMesh);

  // Center Red Marker Flag on Rope
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.38 });
  const flagMesh = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.62, 4), flagMat);
  flagMesh.rotation.z = Math.PI;
  flagMesh.position.set(0, 0.58, 0);
  flagMesh.castShadow = true;
  ropeTeamGroup.add(flagMesh);

  // 4v4 Glossy 3D R-Man Mascots
  const redTeam = [];
  const blueTeam = [];
  const redLabels = ['JK', 'SC', 'SJ', 'HH'];
  const blueLabels = ['YOU', 'JS', 'JH', 'SM'];

  for (let i = 0; i < 4; i += 1) {
    const oppChar = createRManCharacter({
      color: 0xef4444,
      accentColor: 0xfef08a,
      nametagText: redLabels[i],
      nametagColor: '#ef4444',
      scale: 0.92,
      renderer
    });
    oppChar.group.position.set(-2.55 - i * 1.25, 0, (i % 2 === 0 ? -0.22 : 0.22));
    oppChar.group.rotation.y = Math.PI * 0.5;
    ropeTeamGroup.add(oppChar.group);
    redTeam.push(oppChar);

    const playerChar = createRManCharacter({
      color: RMAN_ROYAL_BLUE,
      accentColor: 0xfacc15,
      nametagText: blueLabels[i],
      nametagColor: '#1d4ed8',
      useCosmetics: i === 0,
      scale: i === 0 ? 0.98 : 0.92,
      renderer
    });
    playerChar.group.position.set(2.55 + i * 1.25, 0, (i % 2 === 0 ? 0.22 : -0.22));
    playerChar.group.rotation.y = -Math.PI * 0.5;
    ropeTeamGroup.add(playerChar.group);
    blueTeam.push(playerChar);
  }

  // Reusable 3D Particle Pool (zero GC spikes)
  const particleGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const particles = [];
  function spawnBurst3D(x, y, z, count = 8, colorHex = 0xffffff) {
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
      const mesh = new THREE.Mesh(particleGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.8, y + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.8);
      scene.add(mesh);
      particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 3.2,
        vy: 1.5 + Math.random() * 2.8,
        vz: (Math.random() - 0.5) * 2.4,
        life: 0.55 + Math.random() * 0.3
      });
    }
  }

  const TUG_BOUNDS = { centerY: 1.0, worldWidth: 13.8, worldHeight: 5.2, elevationRad: 0.26 };
  const camOrbit = createCameraOrbit({
    container: stageWrap,
    camera,
    requireToggle: false,
    position: 'bottom-right',
    minPolar: 0.28,
    maxPolar: 1.44
  });
  const vpObserver = observeViewport3D(stageWrap, renderer, camera, (_w, _h, aspect) => {
    fitFixedCamera(camera, aspect, TUG_BOUNDS);
    camOrbit.setBasePose(0, 1.0, 0);
  });
  camOrbit.setBasePose(0, 1.0, 0, true);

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

  // ==================== Gameplay Logic (100% Preserved) ====================
  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function syncOpponentColors() {
    const opp = OPPONENTS[oppSelect?.value || 'sechan'] || OPPONENTS.sechan;
    redTeam.forEach((c) => c.setColors(opp.color));
  }

  function updateHud() {
    const pct = Math.round(ropePos * 100);
    if (posBadge) {
      if (Math.abs(pct) < 4) posBadge.textContent = t('tug.posEven');
      else if (pct > 0) posBadge.textContent = t('tug.posLead', { n: pct });
      else posBadge.textContent = t('tug.posBehind', { n: pct });
    }
    if (comboBadge) comboBadge.textContent = `${Math.round(burstCharge)}%`;
    if (pullBtn) pullBtn.disabled = phase !== 'PLAYING';
    if (burstBtn) burstBtn.disabled = !(phase === 'PLAYING' && burstCharge >= 100);
  }

  function clearTimers() {
    if (countdownTimer) {
      clearTimeout(countdownTimer);
      countdownTimer = null;
    }
  }

  function startMatch() {
    clearTimers();
    matchSeq += 1;
    currentMatchId = `${Date.now().toString(36)}_${matchSeq}`;
    ropePos = 0;
    ropeVel = 0;
    burstCharge = 0;
    burstActiveUntil = 0;
    pullLean = 0;
    shakeAmp = 0;
    phase = 'COUNTDOWN';
    countdownStep = 3;
    syncOpponentColors();
    sound.setTugIntensity(0.3);
    updateHud();
    if (startBtn) startBtn.textContent = t('tug.restartBtn');
    renderer.shadowMap.needsUpdate = true;

    const tickCountdown = () => {
      if (phase !== 'COUNTDOWN') return;
      if (countdownStep > 0) {
        sound.playTugCountdown(false);
        setStatus(t('tug.cdText', { n: countdownStep }));
        countdownStep -= 1;
        countdownTimer = setTimeout(tickCountdown, 550);
      } else {
        phase = 'PLAYING';
        lastAiSurge = performance.now();
        sound.playTugCountdown(true);
        sound.playCrowdCheer(0.7);
        sound.speak('시작!', 'ko-KR', 1.25, 1.15);
        setStatus(t('tug.startPrompt'));
        updateHud();
      }
    };
    tickCountdown();
  }

  function performPull() {
    if (phase !== 'PLAYING') return;
    const isPerfect = rhythmPos >= 36 && rhythmPos <= 64;
    const impulse = isPerfect ? 0.048 : 0.024;
    ropeVel += impulse;
    pullLean = isPerfect ? 1.0 : 0.6;
    shakeAmp = Math.max(shakeAmp, isPerfect ? 0.14 : 0.05);
    burstCharge = Math.min(100, burstCharge + (isPerfect ? 26 : 12));

    sound.playRopePull(isPerfect);
    sound.playTugFootstep();
    if (isPerfect) sound.playCrowdCheer(0.65);
    spawnBurst3D(2.6 + ropePos * 2.2, 0.25, 0, isPerfect ? 10 : 5, isPerfect ? 0xfacc15 : 0xe2e8f0);
    updateHud();
  }

  function triggerBurst() {
    if (phase !== 'PLAYING' || burstCharge < 100) return;
    burstCharge = 0;
    burstActiveUntil = performance.now() + 1800;
    ropeVel += 0.095;
    pullLean = 1.25;
    shakeAmp = 0.25;
    sound.playRopePull(true);
    sound.playCrowdCheer(1.0);
    sound.speak('영차! 영차!', 'ko-KR', 1.25, 1.15);
    app.showVarietyCaption?.(t('tug.burstCap'), 'win');
    spawnBurst3D(3.2 + ropePos * 2.2, 0.45, 0, 18, 0xfacc15);
    updateHud();
  }

  function finishMatch(won) {
    phase = won ? 'WON' : 'LOST';
    const oppKey = oppSelect?.value || 'sechan';
    const opp = OPPONENTS[oppKey] || OPPONENTS.sechan;
    const tier = won ? opp.tierWin : opp.tierLoss;
    const res = app.recordGameOutcome({
      matchKey: `tugofwar:${currentMatchId}`,
      gameId: 'tugofwar',
      outcome: won ? 'win' : 'loss',
      tier,
      detail: `${opp.name} · ${won ? t('tug.winWord') : t('tug.loseWord')}`
    });
    sound.setTugIntensity(0.15);
    spawnBurst3D(0, 0.2, 0, 24, 0x38bdf8);
    updateHud();

    if (won) {
      sound.playTugVictory();
      sound.playCrowdCheer(1.0);
      sound.speak('이겼다! 만세!', 'ko-KR', 1.2, 1.15);
      app.showVarietyCaption?.(t('cap.tug.win', { team: opp.name, n: res.appliedDelta }), 'win');
      setStatus(t('tug.winStatus', { d: res.appliedDelta, s: res.streakAfter }));
    } else {
      sound.playTugDefeat();
      sound.speak('아이고!', 'ko-KR', 1.15, 0.95);
      const coinTxt = res.appliedDelta < 0 ? `${res.appliedDelta} ${t('p1.rcoin')}` : `${res.requestedDelta || 0} ${t('p1.rcoin')}`;
      app.showVarietyCaption?.(t('cap.tug.loss', { coin: coinTxt }), 'danger');
      setStatus(t('tug.loseStatus', { name: opp.name, coin: coinTxt }));
    }
  }

  function stepPhysics(now) {
    const opp = OPPONENTS[oppSelect?.value || 'sechan'] || OPPONENTS.sechan;
    const cursorSpeed = phase === 'PLAYING' ? 2.45 : 1.1;
    rhythmPos += rhythmDir * cursorSpeed;
    if (rhythmPos >= 100) { rhythmPos = 100; rhythmDir = -1; }
    else if (rhythmPos <= 0) { rhythmPos = 0; rhythmDir = 1; }
    if (meterCursor) meterCursor.style.left = `${rhythmPos}%`;

    if (phase !== 'PLAYING') {
      pullLean *= 0.9;
      return;
    }

    let aiForce = opp.power * 0.0046;
    if (now - lastAiSurge > 1950) {
      lastAiSurge = now;
      aiForce += opp.surge * 0.032;
      sound.playTugFootstep();
      spawnBurst3D(-2.6 + ropePos * 2.2, 0.25, 0, 6, 0xef4444);
    }

    const burstLift = now < burstActiveUntil ? 0.0028 : 0;
    const effectiveAi = now < resumeGraceUntil ? 0 : (aiForce * 0.45);
    ropeVel += burstLift - effectiveAi;
    ropeVel *= 0.87;
    ropePos = Math.max(-1, Math.min(1, ropePos + ropeVel));
    pullLean *= 0.91;

    const tension = Math.min(1, Math.abs(ropePos) * 0.9 + Math.abs(ropeVel) * 10);
    sound.setTugIntensity(0.35 + tension * 0.65);
    if (Math.abs(ropePos) > 0.45 && Math.random() < 0.12) {
      sound.playRopeTension(tension);
    }

    updateHud();
    if (ropePos >= 1) finishMatch(true);
    else if (ropePos <= -1) finishMatch(false);
  }

  // Controls
  const onStartClick = () => { sound.playTick(); startMatch(); };
  const onOppChange = () => {
    clearTimers();
    phase = 'IDLE';
    ropePos = 0;
    ropeVel = 0;
    burstCharge = 0;
    syncOpponentColors();
    updateHud();
    setStatus(t('tug.pickedOpp'));
  };
  const onKeyDown = (e) => {
    if (!app.isActive?.()) return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      performPull();
    } else if (e.key.toLowerCase() === 'e' && !e.repeat) {
      e.preventDefault();
      triggerBurst();
    }
  };

  startBtn?.addEventListener('click', onStartClick);
  oppSelect?.addEventListener('change', onOppChange);
  pullBtn?.addEventListener('click', performPull);
  burstBtn?.addEventListener('click', triggerBurst);
  window.addEventListener('keydown', onKeyDown);

  let stepAccum = 0;
  const FIXED_STEP = 1 / 60;
  let elapsed = 0;

  function loop(now) {
    if (paused || contextLost) return;
    const dt = perfCtrl.tick(now);
    elapsed += dt;
    stepAccum += dt;
    while (stepAccum >= FIXED_STEP) {
      stepPhysics(now);
      stepAccum -= FIXED_STEP;
    }

    // Update 3D scene motion
    ropeTeamGroup.position.x = ropePos * 2.25;
    ropeMesh.material.color.setHex(Math.abs(ropePos) > 0.65 ? 0xf59e0b : 0xc29356);

    const redState = phase === 'WON' ? 'stun' : phase === 'LOST' ? 'celebrate' : 'idle';
    const blueState = phase === 'WON' ? 'celebrate' : phase === 'LOST' ? 'stun' : 'idle';
    redTeam.forEach((c, i) => {
      c.update(dt, redState);
      c.group.rotation.z = 0.16 + (phase === 'PLAYING' ? Math.sin(elapsed * 8 + i) * 0.05 : 0);
    });
    blueTeam.forEach((c, i) => {
      c.update(dt, blueState);
      c.group.rotation.z = -(0.14 + pullLean * 0.22) + (phase === 'PLAYING' ? Math.sin(elapsed * 9 + i) * 0.04 : 0);
    });

    // Spectators cheer bob
    const cheerSpeed = phase === 'PLAYING' ? 9 : 2.5;
    const cheerAmp = phase === 'PLAYING' ? 0.18 : 0.05;
    for (let i = 0; i < spectators.length; i += 1) {
      const s = spectators[i];
      s.mesh.position.y = s.baseY + Math.sin(elapsed * cheerSpeed + s.phase) * cheerAmp;
    }

    // Water shimmer
    waterMesh.position.y = -0.18 + Math.sin(elapsed * 2.6) * 0.025;

    // 3D Particles
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        scene.remove(p.mesh);
        p.mesh.material.dispose();
        particles.splice(i, 1);
        continue;
      }
      p.vy -= 8.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.material.opacity = Math.max(0, p.life * 1.4);
    }

    if (shakeAmp > 0.005) {
      shakeAmp = Math.max(0, shakeAmp - dt * 1.2);
      if (!camOrbit.isModified()) {
        fitFixedCamera(camera, camera.aspect || 1, TUG_BOUNDS);
        camera.position.x += (Math.random() - 0.5) * shakeAmp;
        camera.position.y += (Math.random() - 0.5) * shakeAmp * 0.6;
      }
    }

    camOrbit.update(dt);
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(loop);
  }

  const unsubLang = onLangChange(() => {
    if (startBtn && phase === 'IDLE') startBtn.textContent = t('tug.startBtn');
    updateHud();
  });

  syncOpponentColors();
  vpObserver.syncSize();
  updateHud();
  rafId = requestAnimationFrame(loop);

  return {
    onPause() {
      clearTimers();
      if (phase === 'PLAYING' || phase === 'COUNTDOWN') {
        pausedFrom = phase;
        phase = 'PAUSED';
      }
      paused = true;
      stepAccum = 0;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    },
    onResume() {
      paused = false;
      stepAccum = 0;
      if (phase === 'PAUSED' && pausedFrom) {
        phase = pausedFrom;
        pausedFrom = null;
        if (phase === 'PLAYING') resumeGraceUntil = performance.now() + 2500;
      }
      vpObserver.syncSize();
      renderer.shadowMap.needsUpdate = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(loop);
    },
    onModeChange(mode) {
      if (mode === 'self-play') setStatus(t('tug.modeSelf'));
      else if (mode === 'multiplayer-preview') setStatus(t('tug.modeMulti'));
      else setStatus(t('tug.modeAi'));
    },
    destroy() {
      paused = true;
      clearTimers();
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      startBtn?.removeEventListener('click', onStartClick);
      oppSelect?.removeEventListener('change', onOppChange);
      pullBtn?.removeEventListener('click', performPull);
      burstBtn?.removeEventListener('click', triggerBurst);
      window.removeEventListener('keydown', onKeyDown);
      unsubLang?.();
      unsubQuality?.();
      detachContext?.();
      vpObserver.disconnect();
      camOrbit.destroy();
      redTeam.forEach((c) => c.dispose?.());
      blueTeam.forEach((c) => c.dispose?.());
      particles.forEach((p) => { scene.remove(p.mesh); p.mesh.material.dispose(); });
      particles.length = 0;
      disposeSceneResources(scene, renderer);
      renderer.domElement.remove();
      if (legacyCanvas) legacyCanvas.style.display = '';
    }
  };
}
