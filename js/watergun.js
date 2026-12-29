// Running Man 7th Game: RM 水槍大戰 (Water Gun Challenge)
// Single-player poolside variety-show duel against an AI opponent with aiming,
// water projectiles, splash particles, dodging/movement, 3-2-1-GO countdown, and R Coin rewards.

import { sound } from './audio.js?v=20261229d';
import { t, onLangChange } from './i18n.js?v=20261229d';

const DIFF_CONFIG = {
  easy: { get name() { return t('wg.diffEasy'); }, aiSpeed: 120, fireMs: 1650, projSpeed: 280, damage: 8, tierWin: 'normalWin', tierLoss: 'normalLoss' },
  normal: { get name() { return t('wg.diffNormal'); }, aiSpeed: 185, fireMs: 980, projSpeed: 370, damage: 14, tierWin: 'difficultWin', tierLoss: 'normalLoss' },
  hard: { get name() { return t('wg.diffHard'); }, aiSpeed: 255, fireMs: 650, projSpeed: 450, damage: 18, tierWin: 'specialWin', tierLoss: 'difficultLoss' }
};

export function initWaterGun(app) {
  const canvas = document.getElementById('wg-stage-canvas');
  const ctx = canvas?.getContext('2d');
  const stageWrap = document.getElementById('wg-stage-wrap') || canvas?.parentElement;

  const diffSelect = document.getElementById('wg-diff-select');
  const startBtn = document.getElementById('wg-start-btn');
  const leftBtn = document.getElementById('wg-left-btn');
  const rightBtn = document.getElementById('wg-right-btn');
  const shootBtn = document.getElementById('wg-shoot-btn');
  const playerHpBadge = document.getElementById('wg-player-hp');
  const aiHpBadge = document.getElementById('wg-ai-hp');
  const scoreBadge = document.getElementById('wg-score-badge');
  const statusEl = document.getElementById('wg-status-text');

  if (!canvas || !ctx) return { onPause() {}, onResume() {} };

  const playerImg = new Image();
  playerImg.src = './assets/rm-character.jpeg';

  let paused = false;
  let rafId = null;
  let viewW = 960;
  let viewH = 440;

  let phase = 'IDLE'; // 'IDLE' | 'COUNTDOWN' | 'PLAYING' | 'WON' | 'LOST'
  let matchSeq = 0;
  let currentMatchId = '';
  let countdownVal = 3;
  let countdownTimer = null;

  let playerX = 480;
  let playerHp = 100;
  let playerHitFlash = 0;
  let playerCooldown = 0;

  let aiX = 480;
  let aiDir = 1;
  let aiHp = 100;
  let aiHitFlash = 0;
  let aiFireTimer = 0;

  let score = 0;
  let aimX = 480;
  let aimY = 100;

  const keys = { left: false, right: false };
  const projectiles = [];
  const splashes = [];

  function syncCanvasSize() {
    if (!stageWrap) return;
    const rect = stageWrap.getBoundingClientRect();
    if (rect.width <= 4 || rect.height <= 4) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = Math.round(rect.width);
    viewH = Math.round(rect.height);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    playerX = Math.max(46, Math.min(viewW - 46, playerX));
    aiX = Math.max(46, Math.min(viewW - 46, aiX));
  }

  const ro = new ResizeObserver(() => syncCanvasSize());
  if (stageWrap) ro.observe(stageWrap);
  const unsubLang = onLangChange(() => { if (typeof draw === 'function') draw(performance.now()); });
  window.addEventListener('resize', syncCanvasSize);

  function updateHud() {
    if (playerHpBadge) playerHpBadge.textContent = `${Math.max(0, playerHp)}%`;
    if (aiHpBadge) aiHpBadge.textContent = `${Math.max(0, aiHp)}%`;
    if (scoreBadge) scoreBadge.textContent = String(score);
  }

  function spawnSplash(x, y, color, count = 10) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 170;
      splashes.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 3 + Math.random() * 4,
        color,
        life: 0.35 + Math.random() * 0.2
      });
    }
  }

  function firePlayerShot() {
    if (phase !== 'PLAYING' || playerCooldown > 0) return;
    playerCooldown = 0.22;
    const startX = playerX;
    const startY = viewH - 64;
    const dx = aimX - startX;
    const dy = Math.min(-40, aimY - startY);
    const len = Math.hypot(dx, dy) || 1;
    const spd = 560;
    projectiles.push({
      fromPlayer: true,
      x: startX,
      y: startY,
      vx: (dx / len) * spd,
      vy: (dy / len) * spd,
      r: 7,
      color: '#38bdf8'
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
    playerX = viewW * 0.5;
    aiX = viewW * 0.5;
    aimX = viewW * 0.5;
    aimY = 80;
    playerHp = 100;
    aiHp = 100;
    score = 0;
    playerHitFlash = 0;
    aiHitFlash = 0;
    aiFireTimer = 0;
    projectiles.length = 0;
    splashes.length = 0;
    updateHud();

    phase = 'COUNTDOWN';
    countdownVal = 3;
    if (startBtn) startBtn.disabled = true;
    sound.playWaterCountdown(3);
    if (statusEl) statusEl.textContent = t('wg.cdStart', { n: countdownVal });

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
  function setAimFromEvent(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    aimX = ((clientX - rect.left) / rect.width) * viewW;
    aimY = ((clientY - rect.top) / rect.height) * viewH;
  }

  canvas.addEventListener('pointermove', (e) => setAimFromEvent(e.clientX, e.clientY));
  canvas.addEventListener('pointerdown', (e) => {
    sound.unlockAudio();
    setAimFromEvent(e.clientX, e.clientY);
    firePlayerShot();
  });

  shootBtn?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sound.unlockAudio();
    firePlayerShot();
  });

  leftBtn?.addEventListener('pointerdown', (e) => { e.preventDefault(); keys.left = true; });
  leftBtn?.addEventListener('pointerup', () => { keys.left = false; });
  leftBtn?.addEventListener('pointerleave', () => { keys.left = false; });
  leftBtn?.addEventListener('pointercancel', () => { keys.left = false; });

  rightBtn?.addEventListener('pointerdown', (e) => { e.preventDefault(); keys.right = true; });
  rightBtn?.addEventListener('pointerup', () => { keys.right = false; });
  rightBtn?.addEventListener('pointerleave', () => { keys.right = false; });
  rightBtn?.addEventListener('pointercancel', () => { keys.right = false; });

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
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  startBtn?.addEventListener('click', () => {
    sound.unlockAudio();
    startMatch();
  });

  // Main Loop
  let lastTs = performance.now();

  function stepAndDraw(now) {
    rafId = requestAnimationFrame(stepAndDraw);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    if (paused || (app?.isActive && !app.isActive())) return;

    const cfg = DIFF_CONFIG[diffSelect?.value || 'normal'] || DIFF_CONFIG.normal;

    if (phase === 'PLAYING') {
      // Player movement
      const moveDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      playerX = Math.max(44, Math.min(viewW - 44, playerX + moveDir * 330 * dt));
      if (playerCooldown > 0) playerCooldown -= dt;

      // AI movement & firing
      aiX += aiDir * cfg.aiSpeed * dt;
      if (aiX < 52) { aiX = 52; aiDir = 1; }
      if (aiX > viewW - 52) { aiX = viewW - 52; aiDir = -1; }
      if (Math.random() < 0.015) aiDir *= -1;

      aiFireTimer += dt * 1000;
      if (aiFireTimer >= cfg.fireMs) {
        aiFireTimer = 0;
        const dx = playerX + (Math.random() - 0.5) * 70 - aiX;
        const dy = (viewH - 54) - 66;
        const len = Math.hypot(dx, dy) || 1;
        projectiles.push({
          fromPlayer: false,
          x: aiX,
          y: 66,
          vx: (dx / len) * cfg.projSpeed,
          vy: (dy / len) * cfg.projSpeed,
          r: 8,
          color: '#fb7185'
        });
      }

      // Projectiles update & hit detection
      for (let i = projectiles.length - 1; i >= 0; i -= 1) {
        const p = projectiles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        if (p.fromPlayer && Math.hypot(p.x - aiX, p.y - 54) < 34) {
          aiHp = Math.max(0, aiHp - 14);
          aiHitFlash = 0.22;
          score += 100;
          spawnSplash(p.x, p.y, '#38bdf8', 12);
          sound.playWaterSplashHit(false);
          projectiles.splice(i, 1);
          updateHud();
          if (aiHp <= 0) finishMatch(true);
          continue;
        }

        if (!p.fromPlayer && Math.hypot(p.x - playerX, p.y - (viewH - 54)) < 32) {
          playerHp = Math.max(0, playerHp - cfg.damage);
          playerHitFlash = 0.24;
          spawnSplash(p.x, p.y, '#fb7185', 12);
          sound.playWaterSplashHit(true);
          projectiles.splice(i, 1);
          updateHud();
          if (playerHp <= 0) finishMatch(false);
          continue;
        }

        if (p.x < -20 || p.x > viewW + 20 || p.y < -20 || p.y > viewH + 20) {
          projectiles.splice(i, 1);
        }
      }
    }

    if (playerHitFlash > 0) playerHitFlash = Math.max(0, playerHitFlash - dt);
    if (aiHitFlash > 0) aiHitFlash = Math.max(0, aiHitFlash - dt);

    for (let i = splashes.length - 1; i >= 0; i -= 1) {
      const s = splashes[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) splashes.splice(i, 1);
    }

    // Draw Poolside Arena
    const bgGrad = ctx.createLinearGradient(0, 0, 0, viewH);
    bgGrad.addColorStop(0, '#0284c7');
    bgGrad.addColorStop(0.5, '#0ea5e9');
    bgGrad.addColorStop(1, '#0369a1');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Animated water ripples
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    for (let r = 0; r < 4; r += 1) {
      const ry = ((now * 0.04 + r * 110) % (viewH - 60)) + 30;
      ctx.beginPath();
      ctx.moveTo(24, ry);
      ctx.lineTo(viewW - 24, ry);
      ctx.stroke();
    }

    // Top & Bottom Wooden Decks
    ctx.fillStyle = '#92400e';
    ctx.fillRect(0, 0, viewW, 24);
    ctx.fillRect(0, viewH - 24, viewW, 24);

    // AI Opponent
    ctx.save();
    ctx.translate(aiX, 54);
    ctx.fillStyle = aiHitFlash > 0 ? '#38bdf8' : '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(cfg.name.split(' ')[0], 0, 5);
    ctx.restore();

    // Player
    ctx.save();
    ctx.translate(playerX, viewH - 54);
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fillStyle = playerHitFlash > 0 ? '#fb7185' : '#2563eb';
    ctx.fill();
    if (playerImg.complete && playerImg.naturalWidth > 0) {
      ctx.save();
      ctx.clip();
      ctx.drawImage(playerImg, -26, -26, 52, 52);
      ctx.restore();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 14px "Noto Sans HK", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t('member.you'), 0, 5);
    }
    ctx.strokeStyle = playerHitFlash > 0 ? '#fb7185' : '#facc15';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // Aim Reticle
    if (phase === 'PLAYING') {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(aimX, aimY, 14, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Projectiles & Splashes
    projectiles.forEach((p) => {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    splashes.forEach((s) => {
      ctx.globalAlpha = Math.max(0, s.life * 2);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  syncCanvasSize();
  updateHud();
  rafId = requestAnimationFrame(stepAndDraw);

  return {
    onPause() {
      paused = true;
      keys.left = false;
      keys.right = false;
      if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    },
    onResume() {
      paused = false;
      lastTs = performance.now();
      syncCanvasSize();
    },
    onModeChange(mode) {
      const label = mode === 'self-play' ? t('p1.modeSelf') : mode === 'multiplayer-preview' ? t('p1.modeMulti') : t('p1.modeAi');
      if (statusEl) statusEl.textContent = t('wg.modeSwitched', { label });
    },
    destroy() {
      paused = true;
      cancelAnimationFrame(rafId);
      if (countdownTimer) clearInterval(countdownTimer);
      window.removeEventListener('resize', syncCanvasSize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      unsubLang?.();
    }
  };
}
