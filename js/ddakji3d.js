// Three.js 3D Physics Ddakji Duel ("3D 拍畫片大戰 / 딱지치기")
// Interactive 3D floor aim reticle dragging + oscillating power charge + 3D folded paper slap,
// wind shockwave ring, and rigid-body edge-pivot flip physics!

import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js?v=20261213e';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js?v=20261213e';
import { sound } from './audio.js?v=20261213e';
import { fitOrbitCamera, observeViewport3D } from './viewport3d.js?v=20261213e';

const DDAKJI_BOUNDS = {
  centerY: 0.18,
  worldWidth: 5.15,
  worldHeight: 4.1,
  defaultPhi: 0.88,
  defaultTheta: 0
};

const OPPONENTS = {
  sukjin: { name: '池錫辰', mass: 0.78 },
  jaesuk: { name: '劉在錫 (畫片王)', mass: 1.0 },
  jongkook: { name: '金鍾國 (鋼鐵重畫片)', mass: 1.26 }
};

const MAX_ATTEMPTS = 3;

export function initDdakji3D(app) {
  const container = document.getElementById('ddakji-3d-container');
  const oppSelect = document.getElementById('ddakji-opponent-select');
  const resetBtn = document.getElementById('ddakji-reset-btn');
  const strikeBtn = document.getElementById('ddakji-strike-btn');
  const powerBar = document.getElementById('ddakji-power-bar');
  const scoreEl = document.getElementById('ddakji-player-score');
  const hpEl = document.getElementById('ddakji-enemy-hp');
  const statusEl = document.getElementById('ddakji-status-text');

  let paused = false;
  let rafId = null;
  let wins = 0;
  let enemyToughness = 100;
  let attemptsLeft = MAX_ATTEMPTS;
  let roundSeq = 1;
  let currentRoundId = `${Date.now().toString(36)}_1`;
  let roundResetTimer = null;

  function updateEnemyHpHud() {
    if (hpEl) {
      hpEl.textContent = `${enemyToughness}% ・ 剩 ${attemptsLeft} 拍`;
    }
  }

  // ==================== Three.js Scene ====================
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
  camera.position.set(0, 4.4, 5.2);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.1, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 3.6;
  controls.maxDistance = 7.8;
  controls.maxPolarAngle = 1.38;

  scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x1e1b18, 0.95));
  const dirLight = new THREE.DirectionalLight(0xfffbeb, 2.2);
  dirLight.position.set(3.5, 7, 4);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  scene.add(dirLight);

  // Wooden Studio Gymnasium Floor
  function createWoodFloorTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const cx = c.getContext('2d');
    cx.fillStyle = '#8b5a2b';
    cx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8; i++) {
      cx.fillStyle = i % 2 === 0 ? '#7c4d23' : '#966232';
      cx.fillRect(0, i * 64, 512, 62);
      cx.fillStyle = '#4a2c11';
      cx.fillRect(0, i * 64 + 62, 512, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const floorMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 4.35, 0.25, 48),
    new THREE.MeshStandardMaterial({ map: createWoodFloorTexture(), roughness: 0.55 })
  );
  floorMesh.position.y = -0.13;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Build Authentic 3D Folded Paper Ddakji Tile (4 interlocking folded triangles + emblem!)
  function createDdakjiTile(mainColor, accentColor, undersideColor) {
    const group = new THREE.Group();

    const base = new THREE.Mesh(
      new RoundedBoxGeometry(1.42, 0.11, 1.42, 2, 0.025),
      new THREE.MeshStandardMaterial({ color: mainColor, roughness: 0.48 })
    );
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Underside contrasting folded star badge (clearly visible when flipped 180°!)
    const under = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.02, 1.18),
      new THREE.MeshStandardMaterial({ color: undersideColor, roughness: 0.4 })
    );
    under.position.y = -0.052;
    group.add(under);

    // 4 Interlocking Folded Paper Flaps on Top Face
    const flapMatA = new THREE.MeshStandardMaterial({ color: mainColor, roughness: 0.42 });
    const flapMatB = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.42 });

    for (let i = 0; i < 4; i++) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.035, 0.66), i % 2 === 0 ? flapMatA : flapMatB);
      const a = (i * Math.PI) / 2;
      flap.position.set(Math.cos(a) * 0.31 - Math.sin(a) * 0.31, 0.062 + i * 0.004, Math.sin(a) * 0.31 + Math.cos(a) * 0.31);
      flap.rotation.z = 0.03;
      flap.castShadow = true;
      group.add(flap);
    }

    return group;
  }

  // Target Red Ddakji on Floor
  const enemyPivot = new THREE.Group();
  scene.add(enemyPivot);
  const enemyTile = createDdakjiTile(0xef3b42, 0xc81e2b, 0xfcc419);
  enemyTile.position.y = 0.065;
  enemyPivot.add(enemyTile);

  // Player Blue Striker Ddakji
  const playerTile = createDdakjiTile(0x1e78f0, 0x1557b8, 0xffffff);
  playerTile.visible = false;
  scene.add(playerTile);

  // Draggable 3D Golden Aim Reticle on Floor
  const reticleGroup = new THREE.Group();
  reticleGroup.position.set(0.58, 0.02, 0.15); // Default near sweet-spot edge!
  scene.add(reticleGroup);

  const reticleRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.52, 36),
    new THREE.MeshBasicMaterial({ color: 0xfcc419, side: THREE.DoubleSide })
  );
  reticleRing.rotation.x = -Math.PI / 2;
  const reticleCross = new THREE.Mesh(
    new THREE.RingGeometry(0.06, 0.12, 20),
    new THREE.MeshBasicMaterial({ color: 0x20c078, side: THREE.DoubleSide })
  );
  reticleCross.rotation.x = -Math.PI / 2;
  reticleGroup.add(reticleRing, reticleCross);

  // Wind Shockwave Ring
  const shockRing = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.55, 40),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide })
  );
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.y = 0.04;
  scene.add(shockRing);

  // ==================== Drag Reticle on 3D Floor ====================
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let draggingReticle = false;

  function getFloorPoint(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObject(floorMesh, false);
    return hits.length ? hits[0].point : null;
  }

  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (strikeAnim) return;
    const pt = getFloorPoint(e);
    if (pt && pt.distanceTo(reticleGroup.position) < 1.15) {
      draggingReticle = true;
      controls.enabled = false;
      moveReticleTo(pt);
    }
  });

  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!draggingReticle) return;
    const pt = getFloorPoint(e);
    if (pt) moveReticleTo(pt);
  });

  window.addEventListener('pointerup', () => {
    if (draggingReticle) {
      draggingReticle = false;
      controls.enabled = true;
    }
  });

  function moveReticleTo(pt) {
    const maxR = 1.65;
    const clampedX = Math.max(-maxR, Math.min(maxR, pt.x));
    const clampedZ = Math.max(-maxR, Math.min(maxR, pt.z));
    reticleGroup.position.set(clampedX, 0.02, clampedZ);

    // Highlight green when positioned near the aerodynamic edge sweet spot (0.48 ~ 0.92 distance from tile center)!
    const dist = Math.hypot(clampedX, clampedZ);
    const isSweetEdge = dist >= 0.45 && dist <= 0.96;
    reticleRing.material.color.setHex(isSweetEdge ? 0x20c078 : 0xfcc419);
  }

  // ==================== Power Charging & 3D Slam Physics ====================
  let charging = false;
  let chargeVal = 0; // 0..100
  let chargeDir = 1;
  let strikeAnim = null;

  function beginCharge() {
    if (charging || strikeAnim) return;
    charging = true;
    chargeVal = 0;
    chargeDir = 1;
  }

  function releaseStrike() {
    if (!charging || strikeAnim) return;
    charging = false;

    const powerPct = chargeVal / 100;
    const sweetBonus = chargeVal >= 74 && chargeVal <= 90 ? 1.28 : 1.0;

    sound.playDdakjiWhoosh(powerPct);

    // Launch 3D Player Blue Ddakji from high above down onto reticle!
    playerTile.visible = true;
    playerTile.position.set(reticleGroup.position.x, 3.6, reticleGroup.position.z);
    playerTile.rotation.set(0.35, 0.2, -0.25);

    strikeAnim = {
      phase: 'DROP',
      startTs: performance.now(),
      powerPct,
      sweetBonus,
      flipAngle: 0,
      targetFlip: 0,
      willFlipOver: false,
      tiltAxis: new THREE.Vector3(0, 0, 1),
      shockT: 0
    };
  }

  function resolveImpact(anim) {
    const opp = OPPONENTS[oppSelect.value] || OPPONENTS.jaesuk;
    const rx = reticleGroup.position.x;
    const rz = reticleGroup.position.z;
    const dist = Math.hypot(rx, rz);

    const isSweetEdge = dist >= 0.45 && dist <= 0.98;
    sound.playDdakjiSmack(anim.powerPct, isSweetEdge);

    shockRing.position.set(rx, 0.04, rz);
    shockRing.scale.setScalar(0.5);
    shockRing.material.opacity = 0.9;
    anim.shockT = 1.0;

    // Missed completely?
    if (dist > 1.28) {
      attemptsLeft = Math.max(0, attemptsLeft - 1);
      updateEnemyHpHud();
      anim.phase = 'SETTLE';
      anim.targetFlip = 0.08;
      if (statusEl) statusEl.textContent = `💨 拍落空地度！將瞄準環拖近紅色畫片嘅邊緣再拍（仲有 ${attemptsLeft} 拍）！`;
      return;
    }

    // Edge sweet-spot aerodynamic multiplier: best at dist ~ 0.68! Dead center (dist < 0.25) traps air poorly.
    let edgeFactor = 0.45;
    if (dist >= 0.45 && dist <= 0.98) {
      edgeFactor = 1.18 - Math.abs(dist - 0.68) * 0.7;
    } else if (dist < 0.45) {
      edgeFactor = 0.48 + dist * 0.6;
    } else {
      edgeFactor = 0.72;
    }

    // Chip enemy toughness on every solid hit
    const chip = Math.round(anim.powerPct * edgeFactor * anim.sweetBonus * 42);
    enemyToughness = Math.max(15, enemyToughness - chip);
    attemptsLeft = Math.max(0, attemptsLeft - 1);
    updateEnemyHpHud();

    const fatigueBonus = (100 - enemyToughness) * 0.0055;
    const totalTorque = (anim.powerPct * edgeFactor * anim.sweetBonus + fatigueBonus) / opp.mass;

    // Axis perpendicular to impact vector so tile flips away realistically!
    const angle = Math.atan2(rz, rx);
    anim.tiltAxis.set(-Math.sin(angle), 0, Math.cos(angle)).normalize();

    if (totalTorque >= 0.92) {
      anim.willFlipOver = true;
      anim.targetFlip = Math.PI; // Full 180° flip!
      anim.phase = 'FLIP';
      sound.playDdakjiFlip(true);
    } else {
      anim.willFlipOver = false;
      anim.targetFlip = Math.min(Math.PI * 0.72, totalTorque * Math.PI * 0.8);
      anim.phase = 'TEETER';
      sound.playDdakjiFlip(false);
    }
  }

  function resetRound(fullReset = false) {
    if (roundResetTimer) {
      clearTimeout(roundResetTimer);
      roundResetTimer = null;
    }
    strikeAnim = null;
    roundSeq += 1;
    currentRoundId = `${Date.now().toString(36)}_${roundSeq}`;
    enemyPivot.position.set(0, 0, 0);
    enemyPivot.rotation.set(0, 0, 0);
    playerTile.visible = false;
    enemyToughness = 100;
    attemptsLeft = MAX_ATTEMPTS;
    updateEnemyHpHud();
    if (fullReset && statusEl) {
      statusEl.textContent = '新畫片擺好啦！拖曳金色瞄準圈去畫片邊位，蓄力一擊拍翻佢（每局限 3 拍）！';
    }
  }
  updateEnemyHpHud();

  strikeBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    beginCharge();
  });
  window.addEventListener('pointerup', () => {
    if (charging) releaseStrike();
  });

  window.addEventListener('keydown', (e) => {
    if (!app.isActive()) return;
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      beginCharge();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (!app.isActive()) return;
    if (e.code === 'Space' && charging) {
      e.preventDefault();
      releaseStrike();
    }
  });

  resetBtn.addEventListener('click', () => resetRound(true));
  oppSelect.addEventListener('change', () => resetRound(true));

  let hasFramedOnce = false;
  const vpObserver = observeViewport3D(container, renderer, camera, (_w, _h, aspect) => {
    fitOrbitCamera(camera, controls, aspect, DDAKJI_BOUNDS, !hasFramedOnce);
    hasFramedOnce = true;
  });

  // ==================== 60fps Render Loop ====================
  function animate(now) {
    if (paused) return;
    controls.update();

    if (charging) {
      chargeVal += chargeDir * 2.4;
      if (chargeVal >= 100) { chargeVal = 100; chargeDir = -1; }
      if (chargeVal <= 0) { chargeVal = 0; chargeDir = 1; }
      if (powerBar) powerBar.style.width = `${chargeVal}%`;
      sound.playDdakjiCharge(chargeVal / 100);
    }

    reticleGroup.rotation.y = now * 0.0015;

    if (strikeAnim) {
      if (strikeAnim.shockT > 0.01) {
        strikeAnim.shockT *= 0.86;
        shockRing.scale.setScalar(0.5 + (1 - strikeAnim.shockT) * 3.4);
        shockRing.material.opacity = strikeAnim.shockT;
      } else {
        shockRing.material.opacity = 0;
      }

      if (strikeAnim.phase === 'DROP') {
        const t = Math.min(1, (now - strikeAnim.startTs) / 150);
        const ease = t * t;
        playerTile.position.y = 3.6 - 3.46 * ease;
        playerTile.rotation.x = 0.35 * (1 - ease);
        playerTile.rotation.z = -0.25 * (1 - ease);
        if (t >= 1) {
          strikeAnim.startTs = now;
          resolveImpact(strikeAnim);
        }
      } else if (strikeAnim.phase === 'FLIP') {
        const t = Math.min(1, (now - strikeAnim.startTs) / 480);
        const ease = 1 - Math.pow(1 - t, 3);
        const angle = Math.PI * ease;
        enemyPivot.setRotationFromAxisAngle(strikeAnim.tiltAxis, angle);
        enemyPivot.position.y = Math.sin(t * Math.PI) * 1.15;

        // Bounce player tile slightly aside
        playerTile.position.y = 0.14 + Math.sin(t * Math.PI) * 0.25;
        playerTile.position.x += 0.015;

        if (t >= 1) {
          enemyPivot.position.y = 0.13;
          wins++;
          if (scoreEl) scoreEl.textContent = String(wins);
          const opp = OPPONENTS[oppSelect.value] || OPPONENTS.jaesuk;
          const tier =
            oppSelect.value === 'jongkook'
              ? 'specialWin'
              : oppSelect.value === 'jaesuk'
                ? 'difficultWin'
                : 'normalWin';
          const res = app.recordGameOutcome({
            matchKey: `ddakji:${currentRoundId}`,
            gameId: 'ddakji',
            outcome: 'win',
            tier,
            detail: `對戰 ${opp.name}（剩 ${attemptsLeft} 拍翻轉）`
          });
          sound.playDdakjiVictory();
          app.showVarietyCaption(`💥 뒤집기！完美拍翻 ${opp.name} 塊畫片！+${res.appliedDelta} R幣`, 'win');
          if (statusEl) {
            statusEl.textContent = `🏆 完美破風翻轉（金色底朝天）！贏取 +${res.appliedDelta} R幣！1.5 秒後自動擺新局...`;
          }
          strikeAnim = null;
          roundResetTimer = setTimeout(() => resetRound(false), 1550);
        }
      } else if (strikeAnim.phase === 'TEETER' || strikeAnim.phase === 'SETTLE') {
        const t = Math.min(1, (now - strikeAnim.startTs) / 520);
        // Rise up to targetFlip then fall back down to 0!
        const arch = Math.sin(t * Math.PI);
        const angle = strikeAnim.targetFlip * arch;
        enemyPivot.setRotationFromAxisAngle(strikeAnim.tiltAxis, angle);
        enemyPivot.position.y = arch * 0.45;

        if (t >= 1) {
          enemyPivot.rotation.set(0, 0, 0);
          enemyPivot.position.y = 0;
          const finishedPhase = strikeAnim.phase;
          const hadSweet = strikeAnim.sweetBonus > 1;
          strikeAnim = null;

          if (attemptsLeft <= 0) {
            const opp = OPPONENTS[oppSelect.value] || OPPONENTS.jaesuk;
            const tier = oppSelect.value === 'jongkook' ? 'difficultLoss' : 'normalLoss';
            const res = app.recordGameOutcome({
              matchKey: `ddakji:${currentRoundId}`,
              gameId: 'ddakji',
              outcome: 'loss',
              tier,
              detail: `挑戰 ${opp.name} 用盡 3 拍未翻`
            });
            const coinTxt = res.appliedDelta < 0 ? `${res.appliedDelta} R幣` : '0 R幣 (保底)';
            sound.playDdakjiDefeat();
            app.showVarietyCaption(`💥 3 拍未翻 ${opp.name}！${coinTxt}`, 'danger');
            if (statusEl) {
              statusEl.textContent = `💥 3 拍機會用晒都未拍翻對手（${coinTxt}）！1.5 秒後自動擺新局...`;
            }
            roundResetTimer = setTimeout(() => resetRound(false), 1550);
          } else if (finishedPhase === 'TEETER' && statusEl) {
            const sweetMsg = hadSweet
              ? `好近呀！畫片已經翹起咗一半，仲有 ${attemptsLeft} 拍機會！`
              : `翹起咗少少跌返落嚟！試下喺綠色區放手＋瞄邊位（仲有 ${attemptsLeft} 拍）！`;
            statusEl.textContent = `😮 ${sweetMsg}`;
          } else if (statusEl) {
            statusEl.textContent = `💨 拍落空地！拖近紅色畫片邊緣再試（仲有 ${attemptsLeft} 拍）！`;
          }
        }
      }
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }

  return {
    onPause() {
      paused = true;
      if (rafId) cancelAnimationFrame(rafId);
    },
    onResume() {
      paused = false;
      vpObserver.syncSize();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(animate);
    }
  };
}
