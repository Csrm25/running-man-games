const customCharImg = new Image();
customCharImg.src = './assets/custom-character.png?v=20261229d';
// Running Man 6th Game: RM 熱血拔河對決 (Tug of War)
// Features 3-2-1-GO countdown, rhythmic pull timing meter + team synergy burst (영차!),
// animated 4v4 characters across a water penalty pool, cheering crowd, and unique sound cues.

import { sound } from './audio.js?v=20261229d';
import { t, onLangChange } from './i18n.js?v=20261229d';

const OPPONENTS = {
  sukjin: { get name() { return t('tug.team.sukjin'); }, power: 0.22, surge: 0.10, tierWin: 'normalWin', tierLoss: 'normalLoss' },
  sechan: { get name() { return t('tug.team.sechan'); }, power: 0.40, surge: 0.20, tierWin: 'difficultWin', tierLoss: 'normalLoss' },
  jongkook: { get name() { return t('tug.team.jongkook'); }, power: 0.54, surge: 0.28, tierWin: 'specialWin', tierLoss: 'difficultLoss' }
};

export function initTugOfWar(app) {
  const canvas = document.getElementById('tug-stage-canvas');
  const ctx = canvas.getContext('2d');
  const stageWrap = document.getElementById('tug-stage-wrap') || canvas.parentElement;

  const rManImg = new Image();
  rManImg.src = './assets/rm-character.jpeg';

  const oppSelect = document.getElementById('tug-opponent-select');
  const posBadge = document.getElementById('tug-rope-pos-badge');
  const comboBadge = document.getElementById('tug-combo-badge');
  const meterCursor = document.getElementById('tug-rhythm-cursor');
  const pullBtn = document.getElementById('tug-pull-btn');
  const burstBtn = document.getElementById('tug-burst-btn');
  const startBtn = document.getElementById('tug-start-btn');
  const statusEl = document.getElementById('tug-status-text');

  let paused = false;
  let rafId = null;
  let viewW = 960;
  let viewH = 420;

  // Match state: 'IDLE' | 'COUNTDOWN' | 'PLAYING' | 'WON' | 'LOST'
  let phase = 'IDLE';
  let matchSeq = 0;
  let currentMatchId = '';
  let countdownStep = 3;
  let countdownTimer = null;

  // Physics: ropePos in [-1, 1] -> -1 = opponent (Left) wins, +1 = player RM team (Right) wins!
  let ropePos = 0;
  let ropeVel = 0;
  let rhythmPos = 50; // 0..100 sweeping cursor
  let rhythmDir = 1;
  let burstCharge = 0; // 0..100
  let burstActiveUntil = 0;
  let resumeGraceUntil = 0;
  let resumeCountdownFn = null;
  let lastAiSurge = 0;
  let pullLean = 0;
  let dustParticles = [];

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
  }

  const ro = new ResizeObserver(() => syncCanvasSize());
  if (stageWrap) ro.observe(stageWrap);
  window.addEventListener('resize', syncCanvasSize);

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function updateHud() {
    const pct = Math.round(ropePos * 100);
    if (posBadge) {
      if (Math.abs(pct) < 4) posBadge.textContent = t('tug.posEven');
      else if (pct > 0) posBadge.textContent = t('tug.posLead', { n: pct });
      else posBadge.textContent = t('tug.posBehind', { n: pct });
    }
    if (comboBadge) {
      comboBadge.textContent = `${Math.round(burstCharge)}%`;
    }
    if (pullBtn) pullBtn.disabled = phase !== 'PLAYING';
    if (burstBtn) burstBtn.disabled = !(phase === 'PLAYING' && burstCharge >= 100);
  }

  function spawnDust(x, y, count = 6, color = 'rgba(255, 255, 255, 0.55)') {
    for (let i = 0; i < count; i++) {
      dustParticles.push({
        x: x + (Math.random() - 0.5) * 32,
        y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 2.4,
        vy: -0.8 - Math.random() * 1.8,
        life: 1.0,
        color
      });
    }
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
    dustParticles = [];
    phase = 'COUNTDOWN';
    countdownStep = 3;
    sound.setTugIntensity(0.3);
    updateHud();
    startBtn.textContent = t('tug.restartBtn');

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
    burstCharge = Math.min(100, burstCharge + (isPerfect ? 26 : 12));

    sound.playRopePull(isPerfect);
    sound.playTugFootstep();
    if (isPerfect) {
      sound.playCrowdCheer(0.65);
    }
    spawnDust(viewW * 0.72 + ropePos * (viewW * 0.14), viewH * 0.72, isPerfect ? 9 : 4);
    updateHud();
  }

  function triggerBurst() {
    if (phase !== 'PLAYING' || burstCharge < 100) return;
    burstCharge = 0;
    burstActiveUntil = performance.now() + 1800;
    ropeVel += 0.095;
    pullLean = 1.25;
    sound.playRopePull(true);
    sound.playCrowdCheer(1.0);
    sound.speak('영차! 영차!', 'ko-KR', 1.25, 1.15);
    app.showVarietyCaption(t('tug.burstCap'), 'win');
    spawnDust(viewW * 0.7, viewH * 0.68, 16, 'rgba(255, 208, 38, 0.75)');
    updateHud();
  }

  function finishMatch(won) {
    phase = won ? 'WON' : 'LOST';
    const oppKey = oppSelect.value;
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
    updateHud();

    if (won) {
      sound.playTugVictory();
      sound.playCrowdCheer(1.0);
      sound.speak('이겼다! 만세!', 'ko-KR', 1.2, 1.15);
      app.showVarietyCaption(t('cap.tug.win', { team: opp.name, n: res.appliedDelta }), 'win');
      setStatus(t('tug.winStatus', { d: res.appliedDelta, s: res.streakAfter }));
    } else {
      sound.playTugDefeat();
      sound.speak('아이고!', 'ko-KR', 1.15, 0.95);
      const coinTxt = res.appliedDelta < 0 ? `${res.appliedDelta} ${t('p1.rcoin')}` : `${res.requestedDelta || 0} ${t('p1.rcoin')}`;
      app.showVarietyCaption(t('cap.tug.loss', { coin: coinTxt }), 'danger');
      setStatus(t('tug.loseStatus', { name: opp.name, coin: coinTxt }));
    }
  }

  function stepPhysics(now) {
    // Oscillate rhythm cursor smoothly
    const opp = OPPONENTS[oppSelect.value] || OPPONENTS.sechan;
    const cursorSpeed = phase === 'PLAYING' ? 2.45 : 1.1;
    rhythmPos += rhythmDir * cursorSpeed;
    if (rhythmPos >= 100) {
      rhythmPos = 100;
      rhythmDir = -1;
    } else if (rhythmPos <= 0) {
      rhythmPos = 0;
      rhythmDir = 1;
    }
    if (meterCursor) {
      meterCursor.style.left = `${rhythmPos}%`;
    }

    if (phase !== 'PLAYING') {
      pullLean *= 0.9;
      return;
    }

    // Continuous AI team force + periodic surges
    let aiForce = opp.power * 0.0046;
    if (now - lastAiSurge > 1950) {
      lastAiSurge = now;
      aiForce += opp.surge * 0.032;
      sound.playTugFootstep();
      spawnDust(viewW * 0.28 + ropePos * (viewW * 0.14), viewH * 0.72, 6, 'rgba(239, 59, 66, 0.5)');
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

    if (ropePos >= 1) {
      finishMatch(true);
    } else if (ropePos <= -1) {
      finishMatch(false);
    }
  }

  function drawScene(now) {
    const w = viewW;
    const h = viewH;
    const u = Math.max(0.56, Math.min(1.06, Math.min(w / 760, h / 380)));
    ctx.clearRect(0, 0, w, h);

    // 1. Stadium Backdrop & Spotlights
    ctx.clearRect(0, 0, w, h);

    // Background spectators silhouettes bobbing
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    for (let i = 0; i < 24; i++) {
      const sx = (i / 23) * w;
      const bob = Math.sin(now * (phase === 'PLAYING' ? 0.012 : 0.003) + i) * (phase === 'PLAYING' ? 4 : 1.5);
      ctx.beginPath();
      ctx.arc(sx, h * 0.33 + bob, 11 * u, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Arena Mat & Center Water Penalty Pool
    const groundY = h * 0.72;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, groundY, w, h - groundY);

    const poolW = 92 * u;
    const poolGrad = ctx.createLinearGradient(w / 2, groundY, w / 2, h);
    poolGrad.addColorStop(0, '#0284c7');
    poolGrad.addColorStop(1, '#0369a1');
    ctx.fillStyle = poolGrad;
    ctx.fillRect(w / 2 - poolW / 2, groundY - 4, poolW, h - groundY + 6);
    ctx.strokeStyle = '#ffd026';
    ctx.lineWidth = 2;
    ctx.strokeRect(w / 2 - poolW / 2, groundY - 4, poolW, h - groundY + 6);

    // Win/Loss threshold markers
    const shiftX = ropePos * (w * 0.14);
    const leftMark = w / 2 - poolW * 0.65;
    const rightMark = w / 2 + poolW * 0.65;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(leftMark, groundY - 25 * u);
    ctx.lineTo(leftMark, groundY + 12 * u);
    ctx.moveTo(rightMark, groundY - 25 * u);
    ctx.lineTo(rightMark, groundY + 12 * u);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3. Rope & Teams
    const ropeY = groundY - 32 * u;
    const leftEndX = w * 0.08 + shiftX;
    const rightEndX = w * 0.92 + shiftX;

    // Hemp rope shadow + braided line
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 8 * u;
    ctx.beginPath();
    ctx.moveTo(leftEndX, ropeY + 5);
    ctx.lineTo(rightEndX, ropeY + 5);
    ctx.stroke();

    ctx.strokeStyle = Math.abs(ropePos) > 0.65 ? '#f59e0b' : '#d4a373';
    ctx.lineWidth = 6.5 * u;
    ctx.beginPath();
    ctx.moveTo(leftEndX, ropeY);
    ctx.lineTo(rightEndX, ropeY);
    ctx.stroke();

    // Draw Opponent Team (Left - Red)
    const oppMembers = ['🐯', '🦷', '👃', '💥'];
    oppMembers.forEach((badge, i) => {
      const mx = w * 0.34 - i * 44 * u + shiftX;
      drawTugger(mx, groundY, -0.26, '#ef3b42', badge, u, now + i * 200);
    });

    // Draw Player Team (Right - Blue)
    const teamMembers = ['YOU', '🦗', '🃏', '🕶️'];
    const leanFactor = 0.24 + pullLean * 0.24;
    teamMembers.forEach((badge, i) => {
      const mx = w * 0.66 + i * 44 * u + shiftX;
      drawTugger(mx, groundY, leanFactor, '#1e78f0', badge, u, now + i * 160);
    });

    // Center Red Marker Flag on Rope
    const flagX = w / 2 + shiftX;
    ctx.fillStyle = '#ef3b42';
    ctx.beginPath();
    ctx.moveTo(flagX, ropeY);
    ctx.lineTo(flagX - 10 * u, ropeY + 26 * u);
    ctx.lineTo(flagX + 10 * u, ropeY + 26 * u);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 4. Dust particles
    dustParticles = dustParticles.filter((p) => p.life > 0.03);
    dustParticles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.04;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.life;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    // 5. Top Banner & Team Labels
    ctx.fillStyle = '#fca5a5';
    ctx.font = `900 ${Math.round(13 * u)}px "Noto Sans HK", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(t('tug.redTeam'), 16, 26);

    ctx.fillStyle = '#93c5fd';
    ctx.textAlign = 'right';
    ctx.fillText(t('tug.blueTeam'), w - 16, 26);

    // Center Rope Progress Bar
    const barW = Math.min(w - 180, 320);
    const barX = (w - barW) / 2;
    ctx.fillStyle = 'rgba(10, 14, 24, 0.85)';
    ctx.beginPath();
    ctx.roundRect(barX, 12, barW, 18, 9);
    ctx.fill();

    const markerPx = barX + barW * ((ropePos + 1) * 0.5);
    ctx.fillStyle = ropePos >= 0 ? '#20c078' : '#ef3b42';
    ctx.beginPath();
    ctx.arc(markerPx, 21, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (phase === 'COUNTDOWN') {
      ctx.fillStyle = 'rgba(9, 13, 24, 0.58)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffd026';
      ctx.font = `900 ${Math.round(52 * u)}px "Noto Sans HK", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(countdownStep > 0 ? String(countdownStep) : '1', w / 2, h * 0.45);
    } else if (phase === 'IDLE') {
      ctx.fillStyle = 'rgba(9, 13, 24, 0.52)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffd026';
      ctx.font = `900 ${Math.round(24 * u)}px "Noto Sans HK", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(t('tug.idleTitle'), w / 2, h * 0.42);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `700 ${Math.round(13 * u)}px "Noto Sans HK", sans-serif`;
      ctx.fillText(t('tug.idleSub'), w / 2, h * 0.53);
    }
  }

  function drawTugger(x, groundY, lean, color, badge, u, t) {
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(u, u);
    const bounce = phase === 'PLAYING' ? Math.sin(t * 0.025) * 2.5 : 0;
    ctx.rotate(lean);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (rManImg.complete && rManImg.naturalWidth > 0) {
      ctx.drawImage(rManImg, -26, -72 + bounce, 52, 72);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-14, -18 + bounce, 28, 14, 5);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(badge, 0, -8 + bounce);
    } else {
      // Fallback Body & Head
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-13, -44 + bounce, 26, 36, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#fde2c4';
      ctx.beginPath();
      ctx.arc(0, -56 + bounce, 12, 0, Math.PI * 2);
      if (customCharImg.complete && customCharImg.naturalWidth > 0) {
        ctx.drawImage(customCharImg, -22, -78 + bounce, 44, 78);
      }
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(badge, 0, -23 + bounce);
    }
    ctx.restore();
  }

  // Controls
  startBtn?.addEventListener('click', () => {
    sound.playTick();
    startMatch();
  });

  oppSelect?.addEventListener('change', () => {
    clearTimers();
    phase = 'IDLE';
    ropePos = 0;
    ropeVel = 0;
    burstCharge = 0;
    updateHud();
    setStatus(t('tug.pickedOpp'));
  });

  pullBtn?.addEventListener('click', performPull);
  burstBtn?.addEventListener('click', triggerBurst);

  window.addEventListener('keydown', (e) => {
    if (!app.isActive()) return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      performPull();
    } else if (e.key.toLowerCase() === 'e' && !e.repeat) {
      e.preventDefault();
      triggerBurst();
    }
  });

  let lastLoopTs = 0;
  let stepAccum = 0;
  const FIXED_STEP = 1 / 60;
  function loop(now) {
    if (paused) return;
    if (lastLoopTs <= 0) lastLoopTs = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastLoopTs) / 1000));
    lastLoopTs = now;
    stepAccum += dt;
    while (stepAccum >= FIXED_STEP) {
      stepPhysics(now);
      stepAccum -= FIXED_STEP;
    }
    drawScene(now);
    rafId = requestAnimationFrame(loop);
  }

  onLangChange(() => { if (startBtn && phase === 'IDLE') startBtn.textContent = t('tug.startBtn'); updateHud(); draw(performance.now()); });
  syncCanvasSize();
  updateHud();

  return {
    onPause() {
      if (countdownTimer) { clearTimeout(countdownTimer); countdownTimer = null; }
      if (phase === 'PLAYING' || phase === 'COUNTDOWN') { this._pausedFrom = phase; phase = 'PAUSED'; }
      paused = true;
      lastLoopTs = 0;
      stepAccum = 0;
      if (rafId) cancelAnimationFrame(rafId);
    },
    onResume() {
      paused = false;
      lastLoopTs = 0;
      stepAccum = 0;
      if (phase === 'PAUSED' && this._pausedFrom) { phase = this._pausedFrom; this._pausedFrom = null; if (phase === 'COUNTDOWN') { if (resumeCountdownFn) countdownTimer = setTimeout(resumeCountdownFn, 550); } else if (phase === 'PLAYING') { resumeGraceUntil = performance.now() + 3000; } }
      syncCanvasSize();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(loop);
    },
    onModeChange(mode) {
      if (mode === 'self-play') {
        setStatus(t('tug.modeSelf'));
      } else if (mode === 'multiplayer-preview') {
        setStatus(t('tug.modeMulti'));
      } else {
        setStatus(t('tug.modeAi'));
      }
    }
  };
}
