// Running Man 2.5D SBS Studio Stealth Name-Tag Chase + Physical Drag-to-Peel Velcro Minigame ("이름표 뜯기")

import * as THREE from '../vendor/three.module.js?v=20261230h';
import { sound } from './audio.js?v=20261230h';
import { t, onLangChange } from './i18n.js?v=20261230h';
import { observeViewport3D, fitFixedCamera } from './viewport3d.js?v=20261230h';
import { createCameraOrbit } from './camera-orbit.js?v=20261230h';
import { attachWebGLContextHandlers, disposeSceneResources, createPerfController } from './resilience3d.js?v=20261230h';
import { applyOutdoorLighting, createSkyDome, createPBRMaterial, getEffectiveDPR, getShadowMapSize, onQualityChange } from './textures3d.js?v=20261230h';
import { createRManCharacter, RMAN_ROYAL_BLUE } from './rman3d.js?v=20261230h';

const PILLARS = [
  { x: 210, y: 120, w: 74, h: 74 },
  { x: 676, y: 120, w: 74, h: 74 },
  { x: 443, y: 205, w: 74, h: 74 },
  { x: 210, y: 300, w: 74, h: 74 },
  { x: 676, y: 300, w: 74, h: 74 }
];

const TARGET_TEMPLATES = [
  { get name() { return t('member.sukjin'); }, kor: '지석진', badge: '👃', color: '#f59e0b', speed: 1.35, resist: 0.85 },
  { get name() { return t('member.haha'); }, kor: '하하', badge: '🕶️', color: '#eab308', speed: 1.65, resist: 1.0 },
  { get name() { return t('member.sechan'); }, kor: '양세찬', badge: '🦷', color: '#06b6d4', speed: 1.75, resist: 1.08 },
  { get name() { return t('member.jihyo'); }, kor: '송지효', badge: '🃏', color: '#ec4899', speed: 1.85, resist: 1.18 }
];

export function initNametagArena(app) {
  const canvas = document.getElementById('nametag-arena-canvas');
  const ctx = canvas.getContext('2d');
  const LOGICAL_W = 960;
  const LOGICAL_H = 480;

  function syncArenaHiDPI() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(LOGICAL_W * dpr);
    canvas.height = Math.round(LOGICAL_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  syncArenaHiDPI();
  window.addEventListener('resize', syncArenaHiDPI);

  const levelEl = document.getElementById('nt-level-badge');
  const leftEl = document.getElementById('nt-targets-left');
  const startBtn = document.getElementById('nt-start-btn');
  const sprintBtn = document.getElementById('nt-sprint-btn');
  const statusEl = document.getElementById('nt-status-text');
  const dpadBtns = document.querySelectorAll('.dpad-btn');

  let paused = false;
  let rafId = null;
  let level = 1;
  let matchSeq = 0;
  let currentMatchId = '';
  let rippedCount = 0;

  // Game modes: 'READY' | 'ARENA' | 'PEELING' | 'CAUGHT' | 'CLEAR'
  let state = 'READY';

  const keys = { up: false, down: false, left: false, right: false, sprint: false };
  let moveTarget = null; // Click/drag floor movement target

  const player = { x: 480, y: 425, r: 17, angle: -Math.PI / 2, stamina: 100 };
  let npcs = [];
  let hunter = null; // Kim Jong-kook with bells!
  let bellRipples = [];

  // Interactive Physical Velcro Peel State
  let peelState = null;
  // { npc, progress: 0..1, dragging: false, lastY: 0, lastX: 0, escapeTimer: 1.0, offsetX: 0, rippedFly: 0 }

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function updateHud() {
    if (levelEl) levelEl.textContent = String(level);
    const aliveTargets = npcs.filter((n) => !n.out).length;
    if (leftEl) leftEl.textContent = String(aliveTargets);
  }

  function circleRectCollide(cx, cy, cr, rect) {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < cr * cr;
  }

  function moveEntity(ent, vx, vy) {
    let hitPillar = false;
    const nx = Math.max(26, Math.min(LOGICAL_W - 26, ent.x + vx));
    if (!PILLARS.some((p) => circleRectCollide(nx, ent.y, ent.r, p))) {
      ent.x = nx;
    } else {
      hitPillar = true;
    }
    const ny = Math.max(32, Math.min(LOGICAL_H - 26, ent.y + vy));
    if (!PILLARS.some((p) => circleRectCollide(ent.x, ny, ent.r, p))) {
      ent.y = ny;
    } else {
      hitPillar = true;
    }
    if (hitPillar && ent === player) {
      sound.playCollisionThud();
    }
  }

  function lineBlockedByPillar(x1, y1, x2, y2) {
    // Sample 10 points along sight ray
    for (let i = 1; i <= 9; i++) {
      const t = i / 10;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      for (const r of PILLARS) {
        if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
          return true;
        }
      }
    }
    return false;
  }

  function pickWaypoint() {
    for (let tries = 0; tries < 20; tries++) {
      const x = 60 + Math.random() * (LOGICAL_W - 120);
      const y = 60 + Math.random() * (LOGICAL_H - 130);
      if (!PILLARS.some((p) => circleRectCollide(x, y, 28, p))) {
        return { x, y };
      }
    }
    return { x: 480, y: 100 };
  }

  function startArenaMatch(nextLevel = 1) {
    level = nextLevel;
    matchSeq += 1;
    currentMatchId = `${Date.now().toString(36)}_${matchSeq}`;
    rippedCount = 0;
    player.x = 480;
    player.y = 432;
    player.angle = -Math.PI / 2;
    player.stamina = 100;
    moveTarget = null;
    peelState = null;

    const spawnPts = [
      { x: 110, y: 95 },
      { x: 840, y: 95 },
      { x: 120, y: 365 },
      { x: 840, y: 365 }
    ];

    npcs = TARGET_TEMPLATES.map((t, idx) => {
      const wp = pickWaypoint();
      return {
        ...t,
        x: spawnPts[idx].x,
        y: spawnPts[idx].y,
        r: 17,
        angle: Math.atan2(wp.y - spawnPts[idx].y, wp.x - spawnPts[idx].x),
        wp,
        out: false,
        alert: 0
      };
    });

    const hWp = pickWaypoint();
    hunter = {
      get name() { return t('nt.spartaName'); },
      kor: '김종국',
      badge: '🐯',
      color: '#ef3b42',
      x: 480,
      y: 82,
      r: 19,
      angle: Math.PI / 2,
      speed: 1.9 + (level - 1) * 0.18,
      wp: hWp,
      chasing: false,
      bellTick: 0
    };

    state = 'ARENA';
    startBtn.textContent = t('nametag.redeployBtn');
    updateHud();
    setStatus(t('nt.startStatus'));
  }

  // ==================== Arena Update Tick ====================
  let wasSprinting = false;
  function updateArena() {
    if (state !== 'ARENA') return;

    // 1. Player Movement
    let dx = 0;
    let dy = 0;
    if (keys.up) dy -= 1;
    if (keys.down) dy += 1;
    if (keys.left) dx -= 1;
    if (keys.right) dx += 1;

    if (dx !== 0 || dy !== 0) {
      moveTarget = null;
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    } else if (moveTarget) {
      const tx = moveTarget.x - player.x;
      const ty = moveTarget.y - player.y;
      const dist = Math.hypot(tx, ty);
      if (dist > 6) {
        dx = tx / dist;
        dy = ty / dist;
      } else {
        moveTarget = null;
      }
    }

    const sprinting = keys.sprint && player.stamina > 5 && (dx !== 0 || dy !== 0);
    if (sprinting) {
      player.stamina = Math.max(0, player.stamina - 0.85);
      if (!wasSprinting) {
        sound.playMovementWhoosh();
      }
    } else {
      player.stamina = Math.min(100, player.stamina + 0.38);
    }
    wasSprinting = sprinting;

    const pSpeed = sprinting ? 4.3 : 2.85;
    if (dx !== 0 || dy !== 0) {
      moveEntity(player, dx * pSpeed, dy * pSpeed);
      player.angle = Math.atan2(dy, dx);
      sound.playFootstep(sprinting);
    }

    // 2. Target NPCs Patrol & Stealth Check
    for (const npc of npcs) {
      if (npc.out) continue;

      const toPlayerX = player.x - npc.x;
      const toPlayerY = player.y - npc.y;
      const distToPlayer = Math.hypot(toPlayerX, toPlayerY);
      const angleToPlayer = Math.atan2(toPlayerY, toPlayerX);
      let angleDiff = angleToPlayer - npc.angle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      const seesPlayer =
        distToPlayer < 135 &&
        Math.abs(angleDiff) < 0.62 &&
        !lineBlockedByPillar(npc.x, npc.y, player.x, player.y);

      if (seesPlayer) {
        // Target spots player in front and flees away!
        npc.alert = 1;
        const fleeAngle = angleToPlayer + Math.PI;
        npc.angle = fleeAngle;
        moveEntity(npc, Math.cos(fleeAngle) * (npc.speed * 1.45), Math.sin(fleeAngle) * (npc.speed * 1.45));
      } else {
        npc.alert = Math.max(0, npc.alert - 0.03);
        const wx = npc.wp.x - npc.x;
        const wy = npc.wp.y - npc.y;
        const wDist = Math.hypot(wx, wy);
        if (wDist < 16) {
          npc.wp = pickWaypoint();
        } else {
          const targetA = Math.atan2(wy, wx);
          let da = targetA - npc.angle;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          npc.angle += da * 0.08;
          moveEntity(npc, Math.cos(npc.angle) * npc.speed, Math.sin(npc.angle) * npc.speed);
        }
      }

      // Check Back-Grab Trigger! (Player touches NPC while NOT directly in front face-to-face)
      if (distToPlayer < player.r + npc.r + 7 && Math.abs(angleDiff) > 0.72) {
        enterPeelMinigame(npc);
        return;
      }
    }

    // 3. Hunter Kim Jong-kook (能力者鈴鐺追捕)
    if (hunter) {
      const hx = player.x - hunter.x;
      const hy = player.y - hunter.y;
      const hDist = Math.hypot(hx, hy);
      const hAngle = Math.atan2(hy, hx);
      let hDiff = hAngle - hunter.angle;
      while (hDiff > Math.PI) hDiff -= Math.PI * 2;
      while (hDiff < -Math.PI) hDiff += Math.PI * 2;

      const canSee =
        hDist < 185 &&
        Math.abs(hDiff) < 0.78 &&
        !lineBlockedByPillar(hunter.x, hunter.y, player.x, player.y);

      if (canSee) {
        if (!hunter.chasing) {
          sound.playHunterBell(1.0);
          setStatus(t('nt.alertStatus'));
        }
        hunter.chasing = true;
        hunter.angle = hAngle;
        moveEntity(hunter, Math.cos(hAngle) * (hunter.speed * 1.28), Math.sin(hAngle) * (hunter.speed * 1.28));
      } else {
        hunter.chasing = false;
        const wx = hunter.wp.x - hunter.x;
        const wy = hunter.wp.y - hunter.y;
        if (Math.hypot(wx, wy) < 18) {
          hunter.wp = pickWaypoint();
        } else {
          const ta = Math.atan2(wy, wx);
          let da = ta - hunter.angle;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          hunter.angle += da * 0.09;
          moveEntity(hunter, Math.cos(hunter.angle) * hunter.speed, Math.sin(hunter.angle) * hunter.speed);
        }
      }

      hunter.bellTick++;
      if (hunter.bellTick % 26 === 0) {
        bellRipples.push({ x: hunter.x, y: hunter.y, r: 12, alpha: 0.75 });
        sound.playHunterBell(Math.max(0.15, 1 - hDist / 380));
      }

      if (hDist < player.r + hunter.r - 2) {
        state = 'CAUGHT';
        sound.playNametagDefeat();
        const tier = level >= 2 ? 'difficultLoss' : 'normalLoss';
        const res = app.recordGameOutcome({
          matchKey: `nametag:${currentMatchId}`,
          gameId: 'nametag',
          outcome: 'loss',
          tier,
          detail: t('nt.caughtDetail', { lvl: level, n: rippedCount })
        });
        const coinTxt = res.appliedDelta < 0 ? `${res.appliedDelta} ${t('p1.rcoin')}` : t('p1.rcoinFloor');
        app.showVarietyCaption(t('cap.nametag.ripped', { coin: coinTxt }), 'danger');
        setStatus(t('nt.caughtStatus', { coin: coinTxt }));
      }
    }
  }

  function enterPeelMinigame(npc) {
    state = 'PEELING';
    moveTarget = null;
    peelState = {
      npc,
      progress: 0.06,
      dragging: false,
      lastX: 0,
      lastY: 0,
      escapeTimer: 1.0,
      swayPhase: Math.random() * Math.PI * 2,
      offsetX: 0,
      complete: false,
      flyT: 0
    };
    sound.playCollisionThud();
    sound.playVelcroGrain(0.1);
    setStatus(t('nt.grabStatus', { name: npc.name }));
  }

  function updatePeelMinigame() {
    if (state !== 'PEELING' || !peelState) return;
    if (peelState.complete) {
      peelState.flyT += 0.08;
      if (peelState.flyT >= 1) {
        const victim = peelState.npc;
        victim.out = true;
        peelState = null;
        updateHud();

        const remaining = npcs.filter((n) => !n.out).length;
        if (remaining === 0) {
          state = 'CLEAR';
          const tier = level >= 3 ? 'specialWin' : level === 2 ? 'difficultWin' : 'normalWin';
          const res = app.recordGameOutcome({
            matchKey: `nametag:${currentMatchId}`,
            gameId: 'nametag',
            outcome: 'win',
            tier,
            detail: t('nt.clearDetail', { lvl: level })
          });
          sound.playNametagVictory();
          app.showVarietyCaption(t('cap.nametag.cleared', { lv: level, n: res.appliedDelta }), 'win');
          setStatus(t('nt.clearStatus', { lvl: level, d: res.appliedDelta, s: res.streakAfter }));
          startBtn.textContent = t('nametag.nextLevelBtn', { level: level + 1 });
        } else {
          state = 'ARENA';
          setStatus(t('nt.outStatus', { name: victim.name, rem: remaining }));
        }
      }
      return;
    }

    // Target squirms left and right trying to break free!
    peelState.swayPhase += 0.06 * peelState.npc.resist;
    peelState.offsetX = Math.sin(peelState.swayPhase) * 38;
    peelState.escapeTimer -= 0.0042 * peelState.npc.resist;
    if (peelState.escapeTimer < 0.35 && peelState.escapeTimer > 0) {
      sound.playPeelCountdown();
    }

    if (peelState.escapeTimer <= 0) {
      // Target broke free! Push NPC away and resume arena chase
      const npc = peelState.npc;
      npc.wp = pickWaypoint();
      npc.x = Math.max(40, Math.min(LOGICAL_W - 40, npc.x + Math.cos(npc.angle) * 75));
      npc.y = Math.max(40, Math.min(LOGICAL_H - 40, npc.y + Math.sin(npc.angle) * 75));
      peelState = null;
      state = 'ARENA';
      sound.playMiss();
      app.showVarietyCaption(t('cap.nametag.escaped'), 'danger');
      setStatus(t('nt.escapeStatus', { name: npc.name }));
    }
  }

  // ==================== Canvas Rendering ====================
  function drawScene(now) {
    const w = LOGICAL_W;
    const h = LOGICAL_H;
    ctx.clearRect(0, 0, w, h);

    // 1. SBS Broadcast Building Tiled Floor (transparent over Liquid Glass studio)

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Click-to-move destination beacon
    if (moveTarget && state === 'ARENA') {
      ctx.strokeStyle = 'rgba(30, 120, 240, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(moveTarget.x, moveTarget.y, 10 + Math.sin(now * 0.015) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. Vision Cones
    npcs.forEach((npc) => {
      if (npc.out) return;
      drawVisionCone(npc.x, npc.y, npc.angle, 135, 0.62, npc.alert > 0.2 ? 'rgba(252, 196, 25, 0.24)' : 'rgba(255, 255, 255, 0.09)');
    });
    if (hunter) {
      drawVisionCone(hunter.x, hunter.y, hunter.angle, 185, 0.78, hunter.chasing ? 'rgba(239, 59, 66, 0.30)' : 'rgba(239, 59, 66, 0.15)');
    }

    // Bell sound ripples from Kim Jong-kook
    bellRipples = bellRipples.filter((b) => b.alpha > 0.02);
    bellRipples.forEach((b) => {
      b.r += 1.6;
      b.alpha -= 0.018;
      ctx.strokeStyle = `rgba(252, 196, 25, ${Math.max(0, b.alpha)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // 3. 2.5D Extruded Studio Concrete Pillars
    PILLARS.forEach((p) => {
      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(p.x + 8, p.y + 10, p.w, p.h);

      // Front 3D wall face
      ctx.fillStyle = '#24324d';
      ctx.fillRect(p.x, p.y, p.w, p.h);

      // Raised 3D roof face
      ctx.fillStyle = '#334669';
      ctx.fillRect(p.x, p.y - 12, p.w, p.h - 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p.x, p.y - 12, p.w, p.h - 4);

      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SBS', p.x + p.w / 2, p.y + p.h / 2 - 4);
    });

    // 4. Draw Runners with 3D-oriented Back Name Tags!
    npcs.forEach((npc) => {
      if (!npc.out) drawRunner(npc, false);
    });
    if (hunter) drawRunner(hunter, true);
    drawPlayerRunner();

    // Top-right Stamina HUD bar on canvas
    ctx.fillStyle = 'rgba(10, 14, 26, 0.82)';
    ctx.beginPath();
    ctx.roundRect(w - 178, 14, 162, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 11px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(t('nt.stamina'), w - 168, 32);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(w - 122, 22, 96, 11);
    ctx.fillStyle = player.stamina < 25 ? '#ef3b42' : '#20c078';
    ctx.fillRect(w - 122, 22, (96 * player.stamina) / 100, 11);

    // 5. Interactive 3D Velcro Name Tag Peel Overlay!
    if (state === 'PEELING' && peelState) {
      drawPeelOverlay(w, h, now);
    }

    if (state === 'READY') {
      drawBannerOverlay(w, h, t('nt.bannerTitle'), t('nt.bannerSub'));
    }
  }

  function drawVisionCone(x, y, angle, dist, halfArc, fill) {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, dist, angle - halfArc, angle + halfArc);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawRunner(ent, isHunter) {
    ctx.save();
    ctx.translate(ent.x, ent.y);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 10, ent.r, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(ent.angle);

    // White Velcro Name Tag visibly stuck on their BACK (-X direction)!
    if (!isHunter) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-ent.r - 4, -9, 8, 18);
      ctx.strokeStyle = '#1e78f0';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-ent.r - 4, -9, 8, 18);
    }

    // Body circle
    ctx.fillStyle = ent.color;
    ctx.beginPath();
    ctx.arc(0, 0, ent.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = isHunter ? '#ffd026' : '#ffffff';
    ctx.stroke();

    // Facing visor indicator (+X)
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ent.r * 0.52, -5, 2.5, 0, Math.PI * 2);
    ctx.arc(ent.r * 0.52, 5, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Floating Name Label
    ctx.fillStyle = isHunter ? '#ef3b42' : 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(ent.x - 34, ent.y - 35, 68, 17, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 10px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${ent.badge} ${ent.kor}`, ent.x, ent.y - 23);
  }

  function drawPlayerRunner() {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 10, player.r, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(player.angle);
    ctx.fillStyle = '#1e78f0';
    ctx.beginPath();
    ctx.arc(0, 0, player.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffd026';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(player.r * 0.52, -5, 2.5, 0, Math.PI * 2);
    ctx.arc(player.r * 0.52, 5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#1e78f0';
    ctx.beginPath();
    ctx.roundRect(player.x - 26, player.y - 35, 52, 17, 5);
    ctx.fill();
    ctx.fillStyle = '#ffd026';
    ctx.font = '900 10px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t('nt.youR'), player.x, player.y - 23);
  }

  function getTagBounds(w, h) {
    const cx = w * 0.5 + (peelState ? peelState.offsetX : 0);
    const cy = h * 0.52;
    const tw = 270;
    const th = 132;
    return { x: cx - tw / 2, y: cy - th / 2, w: tw, h: th, cx, cy };
  }

  function drawPeelOverlay(w, h) {
    const ps = peelState;
    const box = getTagBounds(w, h);

    // Dim arena backdrop
    ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
    ctx.fillRect(0, 0, w, h);

    // 3D Member Jacket Back Shoulders
    ctx.save();
    ctx.fillStyle = ps.npc.color;
    ctx.beginPath();
    ctx.roundRect(box.cx - 210, box.cy - 130, 420, 310, 68);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.stroke();

    // Escape Countdown Bar above shoulders
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(box.cx - 150, box.cy - 166, 300, 24, 10);
    ctx.fill();
    ctx.fillStyle = ps.escapeTimer < 0.32 ? '#ef3b42' : '#ffd026';
    ctx.beginPath();
    ctx.roundRect(box.cx - 146, box.cy - 162, 292 * Math.max(0, ps.escapeTimer), 16, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 12px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t('nt.peelHint'), box.cx, box.cy - 176);

    // Black Velcro Base Loop Pad stitched onto jacket back
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 10);
    ctx.fill();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(box.x + 6, box.y + 6, box.w - 12, box.h - 12);
    ctx.setLineDash([]);

    const p = Math.min(1, ps.progress);
    const peelY = box.y + box.h * p;

    // Velcro fiber strands stretching between pad and peeling flap!
    if (p > 0.05 && !ps.complete) {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 9; i++) {
        const sx = box.x + 24 + i * 28;
        ctx.beginPath();
        ctx.moveTo(sx, box.y + 12 + p * 35);
        ctx.lineTo(sx + (p * 18), peelY + 12);
        ctx.stroke();
      }
    }

    // Remaining Unpeeled Lower Portion of White Name Tag
    if (!ps.complete) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x - 4, peelY, box.w + 8, box.h * (1 - p) + 4);
      ctx.clip();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.w, box.h, 10);
      ctx.fill();
      ctx.strokeStyle = '#1e78f0';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = '900 44px "Noto Sans HK", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ps.npc.name, box.cx, box.cy + 15);

      ctx.fillStyle = '#64748b';
      ctx.font = '800 14px sans-serif';
      ctx.fillText(`RUNNING MAN ・ ${ps.npc.kor}`, box.cx, box.cy + 46);
      ctx.restore();

      // 3D Curled Folded Flap hanging down at peelY!
      const flapH = Math.max(22, box.h * p * 0.72);
      const grad = ctx.createLinearGradient(0, peelY, 0, peelY + flapH);
      grad.addColorStop(0, '#cbd5e1');
      grad.addColorStop(0.45, '#ffffff');
      grad.addColorStop(1, '#94a3b8');

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(box.x, peelY);
      ctx.lineTo(box.x + box.w, peelY);
      ctx.lineTo(box.x + box.w + 14 * p, peelY + flapH);
      ctx.lineTo(box.x + 14 * p, peelY + flapH);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Pulsing Grab Handle Indicator on Flap
      ctx.fillStyle = '#ffd026';
      ctx.beginPath();
      ctx.arc(box.cx, peelY + 12, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.font = '900 14px sans-serif';
      ctx.fillText('⬇', box.cx, peelY + 17);
    } else {
      // Name Tag Flying Off Animation!
      ctx.save();
      ctx.translate(box.cx + ps.flyT * 180, box.cy + ps.flyT * 90);
      ctx.rotate(ps.flyT * 0.65);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
      ctx.fillStyle = '#ef3b42';
      ctx.font = '900 42px "Noto Sans HK", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${ps.npc.name} OUT!`, 0, 14);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawBannerOverlay(w, h, title, desc) {
    ctx.fillStyle = 'rgba(8, 12, 22, 0.65)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffd026';
    ctx.font = '900 26px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, w / 2, h / 2 - 10);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 14px "Noto Sans HK", sans-serif';
    ctx.fillText(desc, w / 2, h / 2 + 22);
  }

  // ==================== Input Listeners (Keyboard, D-Pad & Drag-to-Peel) ====================
  function canvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((e.clientY - rect.top) / rect.height) * LOGICAL_H
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const pt = canvasCoords(e);
    if (state === 'PEELING' && peelState && !peelState.complete) {
      const box = getTagBounds(LOGICAL_W, LOGICAL_H);
      if (pt.x >= box.x - 50 && pt.x <= box.x + box.w + 50 && pt.y >= box.y - 40 && pt.y <= box.y + box.h + 90) {
        peelState.dragging = true;
        peelState.lastY = pt.y;
        peelState.lastX = pt.x;
        canvas.setPointerCapture?.(e.pointerId);
      }
      return;
    }

    if (state === 'ARENA') {
      moveTarget = pt;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (state === 'PEELING' && peelState && peelState.dragging && !peelState.complete) {
      const pt = canvasCoords(e);
      const dy = pt.y - peelState.lastY;
      const dx = Math.abs(pt.x - peelState.lastX);
      peelState.lastY = pt.y;
      peelState.lastX = pt.x;

      if (dy > 0) {
        const gain = (dy + dx * 0.25) / (155 * peelState.npc.resist);
        peelState.progress = Math.min(1, peelState.progress + gain);
        if (Math.random() < 0.65) {
          sound.playVelcroGrain(peelState.progress);
        }

        if (peelState.progress >= 0.98) {
          peelState.complete = true;
          peelState.dragging = false;
          rippedCount += 1;
          sound.playTagTearComplete();
          sound.speak(`${peelState.npc.kor} 아웃!`, 'ko-KR', 1.1, 0.95);
          app.showVarietyCaption(t('cap.nametag.out', { name: peelState.npc.name }), 'win');
        }
      }
      return;
    }

    if (state === 'ARENA' && e.buttons === 1) {
      moveTarget = canvasCoords(e);
    }
  });

  canvas.addEventListener('pointerup', () => {
    if (peelState) peelState.dragging = false;
  });

  const onKeyDown = (e) => {
    const tag = (e.target?.tagName || document.activeElement?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable || document.activeElement?.isContentEditable) return;
    
    if (!app.isActive()) return;
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') { keys.up = true; e.preventDefault(); }
    if (k === 's' || e.key === 'ArrowDown') { keys.down = true; e.preventDefault(); }
    if (k === 'a' || e.key === 'ArrowLeft') { keys.left = true; e.preventDefault(); }
    if (k === 'd' || e.key === 'ArrowRight') { keys.right = true; e.preventDefault(); }
    if (e.key === 'Shift') keys.sprint = true;
  };
  const onKeyUp = (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') keys.up = false;
    if (k === 's' || e.key === 'ArrowDown') keys.down = false;
    if (k === 'a' || e.key === 'ArrowLeft') keys.left = false;
    if (k === 'd' || e.key === 'ArrowRight') keys.right = false;
    if (e.key === 'Shift') keys.sprint = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  dpadBtns.forEach((btn) => {
    const dir = btn.dataset.dir;
    const setDir = (val) => { keys[dir] = val; };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); setDir(true); });
    btn.addEventListener('pointerup', () => setDir(false));
    btn.addEventListener('pointerleave', () => setDir(false));
  });

  sprintBtn.addEventListener('pointerdown', () => { keys.sprint = true; });
  sprintBtn.addEventListener('pointerup', () => { keys.sprint = false; });
  sprintBtn.addEventListener('pointerleave', () => { keys.sprint = false; });

  startBtn.addEventListener('click', () => {
    sound.playClap(true);
    startArenaMatch(state === 'CLEAR' ? level + 1 : 1);
  });

  // ==================== True 3D SBS Studio Arena Layer ====================
  const stageWrap = document.getElementById('nametag-stage-wrap') || canvas.parentElement;
  const WORLD_W = 16;
  const WORLD_H = 8;
  const toWX = (lx) => (lx / LOGICAL_W - 0.5) * WORLD_W;
  const toWZ = (ly) => (ly / LOGICAL_H - 0.5) * WORLD_H;

  let ntContextLost = false;
  const ntScene = new THREE.Scene();
  const ntCamera = new THREE.PerspectiveCamera(44, 2, 0.1, 120);
  const ntRenderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
  });
  ntRenderer.setPixelRatio(getEffectiveDPR(2));
  ntRenderer.shadowMap.enabled = true;
  ntRenderer.shadowMap.type = THREE.PCFShadowMap;
  ntRenderer.shadowMap.autoUpdate = false;
  ntRenderer.shadowMap.needsUpdate = true;
  ntRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  ntRenderer.toneMappingExposure = 1.08;

  stageWrap.style.position = 'relative';
  ntRenderer.domElement.style.position = 'absolute';
  ntRenderer.domElement.style.inset = '0';
  ntRenderer.domElement.style.width = '100%';
  ntRenderer.domElement.style.height = '100%';
  ntRenderer.domElement.style.display = 'block';
  ntRenderer.domElement.style.zIndex = '1';
  stageWrap.insertBefore(ntRenderer.domElement, canvas);

  // Layer the 2D Velcro peel canvas cleanly above the 3D arena
  canvas.style.position = 'relative';
  canvas.style.zIndex = '3';
  canvas.style.pointerEvents = 'none';
  canvas.style.opacity = '0';

  const ntPerfCtrl = createPerfController(ntRenderer, { label: 'Nametag3D' });

  ntScene.add(createSkyDome({ topColor: 0x0f172a, midColor: 0x1e293b, bottomColor: 0x334155, radius: 70 }));
  const ntLightRig = applyOutdoorLighting(ntScene, ntRenderer, {
    sunPos: [8, 16, 9],
    sunIntensity: 2.25,
    shadowBounds: 12
  });

  // SBS Studio stone floor
  const floorMat = createPBRMaterial('stonePlaza', { roughness: 0.72, metalness: 0.05 }, { renderer: ntRenderer, repeatX: 6, repeatY: 3 });
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(WORLD_W + 2, 0.5, WORLD_H + 2), floorMat);
  floorMesh.position.set(0, -0.25, 0);
  floorMesh.receiveShadow = true;
  ntScene.add(floorMesh);

  // Arena perimeter low walls
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.15 });
  const nWall = new THREE.Mesh(new THREE.BoxGeometry(WORLD_W + 1.2, 1.1, 0.5), wallMat);
  nWall.position.set(0, 0.55, -WORLD_H / 2 - 0.25);
  ntScene.add(nWall);
  const sWall = nWall.clone(); sWall.position.z = WORLD_H / 2 + 0.25; ntScene.add(sWall);
  const wWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, WORLD_H + 1.0), wallMat);
  wWall.position.set(-WORLD_W / 2 - 0.25, 0.55, 0);
  ntScene.add(wWall);
  const eWall = wWall.clone(); eWall.position.x = WORLD_W / 2 + 0.25; ntScene.add(eWall);

  // 5 3D SBS Studio Stealth Pillars
  const pillarMat = createPBRMaterial('brushedMetal', { color: 0x475569, roughness: 0.42, metalness: 0.35 }, { renderer: ntRenderer, repeatX: 1, repeatY: 2 });
  PILLARS.forEach((p) => {
    const pw = (p.w / LOGICAL_W) * WORLD_W;
    const pd = (p.h / LOGICAL_H) * WORLD_H;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(pw, 2.3, pd), pillarMat);
    mesh.position.set(toWX(p.x + p.w * 0.5), 1.15, toWZ(p.y + p.h * 0.5));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    ntScene.add(mesh);
  });

  // 3D Player R-Man Mascot
  const playerChar = createRManCharacter({
    color: RMAN_ROYAL_BLUE,
    accentColor: 0xfacc15,
    nametagText: 'YOU',
    nametagColor: '#1d4ed8',
    useCosmetics: true,
    scale: 0.62,
    renderer: ntRenderer
  });
  ntScene.add(playerChar.group);

  // 3D Hunter (Kim Jong-kook) + Golden Bell Aura Ring
  const hunterChar = createRManCharacter({
    color: 0xb91c1c,
    accentColor: 0xfacc15,
    nametagText: 'JK',
    nametagColor: '#7f1d1d',
    scale: 0.72,
    renderer: ntRenderer
  });
  const hunterBellRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  hunterBellRing.rotation.x = -Math.PI / 2;
  hunterBellRing.position.y = 0.05;
  hunterChar.group.add(hunterBellRing);
  hunterChar.group.visible = false;
  ntScene.add(hunterChar.group);

  // Dynamic 3D Target Pool (R-man + Floor Vision Cone)
  const targetChars = new Map();
  const coneGeo = new THREE.CircleGeometry(1.9, 18, -0.52, 1.04);
  coneGeo.rotateX(-Math.PI / 2);

  function getOrCreateTarget3D(npc) {
    let entry = targetChars.get(npc);
    if (entry) return entry;
    const ch = createRManCharacter({
      color: npc.color || '#f59e0b',
      accentColor: 0xffffff,
      nametagText: npc.kor || 'RM',
      nametagColor: npc.color || '#f59e0b',
      scale: 0.62,
      renderer: ntRenderer
    });
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.y = 0.04;
    ch.group.add(cone);
    ntScene.add(ch.group);
    entry = { char: ch, cone };
    targetChars.set(npc, entry);
    return entry;
  }

  function syncTargetPool() {
    for (const [npc, entry] of targetChars.entries()) {
      if (!npcs.includes(npc)) {
        ntScene.remove(entry.char.group);
        entry.char.dispose?.();
        entry.cone.material.dispose();
        targetChars.delete(npc);
      }
    }
  }

  const NT_BOUNDS = { centerY: 0.8, worldWidth: 16.5, worldHeight: 9.2, elevationRad: 0.72 };
  const ntCamOrbit = createCameraOrbit({
    container: stageWrap,
    camera: ntCamera,
    requireToggle: true,
    position: 'bottom-right',
    minPolar: 0.28,
    maxPolar: 1.42
  });
  const ntVp = observeViewport3D(stageWrap, ntRenderer, ntCamera, (_w, _h, aspect) => {
    fitFixedCamera(ntCamera, aspect, NT_BOUNDS);
    ntCamOrbit.setBasePose(0, 0.4, 0);
  });
  ntCamOrbit.setBasePose(0, 0.4, 0, true);

  const ntDetachContext = attachWebGLContextHandlers(ntRenderer, {
    container: stageWrap,
    lostMessage: t('webgl.restoring'),
    onLost: () => { ntContextLost = true; },
    onRestored: () => {
      ntContextLost = false;
      ntVp.syncSize();
      ntRenderer.shadowMap.needsUpdate = true;
      try { ntRenderer.render(ntScene, ntCamera); } catch {}
    }
  });

  const ntUnsubQuality = onQualityChange(() => {
    ntRenderer.setPixelRatio(getEffectiveDPR(2));
    if (ntLightRig?.sun) {
      const s = getShadowMapSize();
      ntLightRig.sun.shadow.mapSize.set(s, s);
      ntLightRig.sun.shadow.map?.dispose?.();
      ntLightRig.sun.shadow.map = null;
      ntRenderer.shadowMap.needsUpdate = true;
    }
  });

  // Floor click-to-move raycaster on 3D canvas
  const ntRaycaster = new THREE.Raycaster();
  const ntNdc = new THREE.Vector2();
  const ntFloorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ntHitPt = new THREE.Vector3();
  const on3DFloorClick = (e) => {
    if (state !== 'ARENA' || ntCamOrbit.isFreeLook()) return;
    const rect = ntRenderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    ntNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ntNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    ntRaycaster.setFromCamera(ntNdc, ntCamera);
    if (ntRaycaster.ray.intersectPlane(ntFloorPlane, ntHitPt)) {
      moveTarget = {
        x: Math.max(26, Math.min(LOGICAL_W - 26, (ntHitPt.x / WORLD_W + 0.5) * LOGICAL_W)),
        y: Math.max(32, Math.min(LOGICAL_H - 26, (ntHitPt.z / WORLD_H + 0.5) * LOGICAL_H))
      };
    }
  };
  ntRenderer.domElement.addEventListener('pointerdown', on3DFloorClick);

  let stepAccum = 0;
  const FIXED_STEP = 1 / 60;
  function loop(now) {
    if (paused || ntContextLost) return;
    const dt = ntPerfCtrl.tick(now);
    stepAccum += dt;
    while (stepAccum >= FIXED_STEP) {
      updateArena();
      updatePeelMinigame();
      stepAccum -= FIXED_STEP;
    }

    // Show 2D Velcro peel canvas overlay only during PEELING / READY / CAUGHT / CLEAR?
    // Keep 3D arena visible during ARENA, READY, CAUGHT, CLEAR; overlay 2D canvas strictly during PEELING!
    if (state === 'PEELING') {
      canvas.style.opacity = '1';
      canvas.style.pointerEvents = 'auto';
      drawScene(now);
    } else {
      canvas.style.opacity = '0';
      canvas.style.pointerEvents = 'none';
    }

    // Mirror entities into 3D SBS Studio Arena
    playerChar.group.position.set(toWX(player.x), 0, toWZ(player.y));
    playerChar.group.rotation.y = Math.atan2(Math.cos(player.angle), Math.sin(player.angle));
    playerChar.update(dt, state === 'CAUGHT' ? 'stun' : state === 'CLEAR' ? 'celebrate' : 'idle');

    if (hunter) {
      hunterChar.group.visible = true;
      hunterChar.group.position.set(toWX(hunter.x), 0, toWZ(hunter.y));
      hunterChar.group.rotation.y = Math.atan2(Math.cos(hunter.angle), Math.sin(hunter.angle));
      hunterBellRing.scale.setScalar(1 + Math.sin(now * 0.008) * 0.14);
      hunterChar.update(dt, hunter.chasing ? 'point' : 'idle');
    } else {
      hunterChar.group.visible = false;
    }

    syncTargetPool();
    for (let i = 0; i < npcs.length; i += 1) {
      const npc = npcs[i];
      const entry = getOrCreateTarget3D(npc);
      entry.char.group.visible = !npc.out;
      if (!npc.out) {
        entry.char.group.position.set(toWX(npc.x), 0, toWZ(npc.y));
        entry.char.group.rotation.y = Math.atan2(Math.cos(npc.angle), Math.sin(npc.angle));
        entry.cone.material.color.setHex(npc.alert ? 0xef4444 : 0xfef08a);
        entry.char.update(dt, npc.alert ? 'stun' : 'idle');
      }
    }

    ntCamOrbit.update(dt);
    ntRenderer.render(ntScene, ntCamera);
    rafId = requestAnimationFrame(loop);
  }

  ntVp.syncSize();
  updateHud();
  rafId = requestAnimationFrame(loop);

  return {
    onPause() {
      paused = true;
      stepAccum = 0;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    },
    onResume() {
      paused = false;
      stepAccum = 0;
      ntVp.syncSize();
      ntRenderer.shadowMap.needsUpdate = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(loop);
    },
    onModeChange(mode) {
      const label = mode === 'self-play' ? t('p1.modeSelf') : mode === 'multiplayer-preview' ? t('p1.modeMulti') : t('p1.modeAi');
      app?.showVarietyCaption?.(t('nt.modeSwitched', { label }), 'info');
    },
    destroy() {
      paused = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      window.removeEventListener('resize', syncArenaHiDPI);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      ntRenderer.domElement.removeEventListener('pointerdown', on3DFloorClick);
      ntUnsubQuality?.();
      ntDetachContext?.();
      ntVp.disconnect();
      ntCamOrbit.destroy();
      playerChar.dispose();
      hunterChar.dispose();
      for (const entry of targetChars.values()) {
        entry.char.dispose?.();
        entry.cone.material.dispose();
      }
      targetChars.clear();
      coneGeo.dispose();
      disposeSceneResources(ntScene, ntRenderer);
      ntRenderer.domElement.remove();
      canvas.style.opacity = '';
      canvas.style.pointerEvents = '';
    }
  };
}
