// Authentic Running Man "쥐를 잡자 (Catch the Mouse)" Studio Circle Rhythm & Memory Game
// Restores classic Korean variety / RM EP.811 rules:
// "쥐를 잡자~ 쥐를 잡자~ 찍찍찍! 몇 마리?" -> N 마리 -> Clockwise "잡았다 (捉到了)" / "놓쳤다 (走甩了)" (+ EP.811 "풀어줬다" / "빵마리" / "고양이-야옹") -> Simultaneous ALL-PLAYER "만세! (萬歲!)" when the N-th mouse is caught!

import { sound } from './audio.js?v=20261230c';
import { t, onLangChange, getLang } from './i18n.js?v=20261230c';

const KOR_NUMS = ['빵 마리!', '한 마리!', '두 마리!', '세 마리!', '네 마리!', '다섯 마리!'];

const CAST_TEMPLATE = [
  { id: 'player', get name() { return t('member.you'); }, kor: 'YOU', color: '#1e78f0', hair: '#1f2937', badge: 'R', blunder: 0, isPlayer: true },
  { id: 'jaesuk', get name() { return t('member.jaesuk'); }, kor: '유재석', color: '#22c55e', hair: '#1e293b', badge: '🦗', blunder: 0.14 },
  { id: 'sukjin', get name() { return t('member.sukjin'); }, kor: '지석진', color: '#f59e0b', hair: '#475569', badge: '👃', blunder: 0.18 },
  { id: 'jongkook', get name() { return t('member.jongkook'); }, kor: '김종국', color: '#ef4444', hair: '#111827', badge: '🐯', blunder: 0.03 },
  { id: 'jihyo', get name() { return t('member.jihyo'); }, kor: '송지효', color: '#ec4899', hair: '#3f2318', badge: '🃏', blunder: 0.08 },
  { id: 'haha', get name() { return t('member.haha'); }, kor: '하하', color: '#eab308', hair: '#18181b', badge: '🕶️', blunder: 0.07 },
  { id: 'sechan', get name() { return t('member.sechan'); }, kor: '양세찬', color: '#06b6d4', hair: '#1f2937', badge: '🦷', blunder: 0.09 },
  { id: 'yeeun', get name() { return t('member.yeeun'); }, kor: '지예은', color: '#fb7185', hair: '#451a03', badge: '🎀', blunder: 0.16 }
];

export function initMouseGame(app) {
  const canvas = document.getElementById('mouse-stage-canvas');
  const ctx = canvas.getContext('2d');

  const ruleSelect = document.getElementById('mouse-rule-mode');
  const memoryBtn = document.getElementById('mouse-memory-toggle');
  const survivorsBadge = document.getElementById('mouse-survivors-badge');
  const speedBadge = document.getElementById('mouse-speed-badge');
  const roundBadge = document.getElementById('mouse-round-badge');

  const callPanel = document.getElementById('mouse-call-panel');
  const num0Btn = document.getElementById('mouse-num-0');
  const numBtns = document.querySelectorAll('.mouse-num-btn');

  const btnCatch = document.getElementById('btn-mouse-catch');
  const btnMiss = document.getElementById('btn-mouse-miss');
  const btnRelease = document.getElementById('btn-mouse-release');
  const btnCat = document.getElementById('btn-mouse-cat');
  const btnManse = document.getElementById('btn-mouse-manse');
  const btnStart = document.getElementById('mouse-start-btn');
  const feedEl = document.getElementById('mouse-feed-text');

  let blindMemory = false;
  let running = false;
  let paused = false;
  let rafId = null;

  // Game state
  // phases: 'IDLE' | 'CHANT' | 'CALL_NUM' | 'TURN' | 'ALL_MANSE' | 'ALL_MEOW' | 'BONK_ANIM' | 'VICTORY'
  let phase = 'IDLE';
  let players = [];
  let roundNum = 1;
  let speedMult = 1.0;
  let matchSeq = 0;
  let currentMatchId = '';
  let eliminatedAis = 0;
  let comboStreak = 0;

  let callerIdx = 1;
  let turnIdx = 1;
  let targetMice = 0;
  let caughtMice = 0;
  let chantStep = 0;
  let centerBanner = t('mouse.idleTitle');
  let subBanner = t('mouse.idleSub');

  let deadlineTs = 0;
  let windowMs = 1500;
  let phaseTimer = null;

  // Animated mice & visual FX on studio table
  let tableMice = [];
  let hammerAnim = null; // { targetIdx, startTs, reason }
  let confetti = [];

  function resetCast() {
    players = CAST_TEMPLATE.map((c, idx) => ({
      ...c,
      seatIdx: idx,
      alive: true,
      pose: 'idle', // 'idle' | 'clap' | 'catch' | 'miss' | 'release' | 'manse' | 'meow' | 'bonked'
      poseUntil: 0,
      bubble: '',
      bubbleColor: '#ffffff',
      bubbleUntil: 0
    }));
  }
  resetCast();

  function setFeed(msg) {
    if (feedEl) feedEl.textContent = msg;
  }

  function updateHud() {
    const aliveCount = players.filter((p) => p.alive).length;
    if (survivorsBadge) survivorsBadge.textContent = `${aliveCount} / 8`;
    if (speedBadge) speedBadge.textContent = `${speedMult.toFixed(1)}x`;
    if (roundBadge) roundBadge.textContent = String(roundNum);

    const isEp811 = ruleSelect.value === 'ep811';
    btnRelease.hidden = !isEp811;
    btnCat.hidden = !isEp811;
    if (num0Btn) num0Btn.hidden = !isEp811;
  }

  function syncActionButtons() {
    const playerAlive = players[0]?.alive;
    const isEp811 = ruleSelect.value === 'ep811';

    if (!running || !playerAlive || phase === 'IDLE' || phase === 'CHANT' || phase === 'BONK_ANIM' || phase === 'VICTORY') {
      callPanel.hidden = true;
      btnCatch.disabled = true;
      btnMiss.disabled = true;
      btnRelease.disabled = true;
      btnCat.disabled = true;
      btnManse.disabled = true;
      btnManse.innerHTML = `${t('mouse.manseBtn')} <span class="kbd-hint">Space</span>`;
      return;
    }

    if (phase === 'CALL_NUM' && callerIdx === 0) {
      callPanel.hidden = false;
      btnCatch.disabled = true;
      btnMiss.disabled = true;
      btnRelease.disabled = true;
      btnCat.disabled = true;
      btnManse.disabled = true;
      return;
    }

    callPanel.hidden = true;

    if (phase === 'ALL_MEOW') {
      // Everyone must shout 야옹! (喵!)
      btnCatch.disabled = false; // keep enabled so wrong button press is punished authentically!
      btnMiss.disabled = false;
      btnRelease.disabled = true;
      btnCat.disabled = true;
      btnManse.disabled = false;
      btnManse.innerHTML = `${t('mg.btnMeow')} <span class="kbd-hint">Space</span>`;
      return;
    }

    btnManse.innerHTML = `${t('mouse.manseBtn')} <span class="kbd-hint">Space</span>`;

    if (phase === 'ALL_MANSE') {
      // Everyone must shout萬歲! Keep catch/miss enabled so pressing them by mistake triggers authentic miscount bonk!
      btnCatch.disabled = false;
      btnMiss.disabled = false;
      btnRelease.disabled = !isEp811;
      btnCat.disabled = !isEp811;
      btnManse.disabled = false;
      return;
    }

    if (phase === 'TURN') {
      const myTurn = turnIdx === 0;
      btnCatch.disabled = !myTurn;
      btnMiss.disabled = !myTurn;
      btnRelease.disabled = !(myTurn && isEp811 && caughtMice > 0);
      btnCat.disabled = !(myTurn && isEp811);
      // Manse is ALWAYS enabled during TURN so jumping the gun early (劉在錫式早嗌萬歲) is possible!
      btnManse.disabled = false;
    }
  }

  function nextAliveIdx(fromIdx) {
    for (let step = 1; step <= players.length; step++) {
      const idx = (fromIdx + step) % players.length;
      if (players[idx].alive) return idx;
    }
    return fromIdx;
  }

  function setPlayerBubble(idx, text, pose, color = '#ffffff', holdMs = 950) {
    const p = players[idx];
    if (!p) return;
    const now = performance.now();
    p.pose = pose;
    p.poseUntil = now + holdMs;
    p.bubble = text;
    p.bubbleColor = color;
    p.bubbleUntil = now + holdMs;
  }

  function spawnTableMice(count) {
    tableMice = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.5;
      tableMice.push({
        angle,
        radius: 32 + (i % 2) * 24,
        speed: (Math.random() > 0.5 ? 1 : -1) * (1.4 + Math.random() * 1.1),
        caught: false
      });
    }
  }

  function spawnConfetti(cx, cy) {
    const colors = ['#ffd026', '#1e78f0', '#20c078', '#ef3b42', '#ffffff'];
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 5;
      confetti.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 2.5,
        color: colors[i % colors.length],
        life: 1.0
      });
    }
  }

  function clearPhaseTimer() {
    if (phaseTimer) {
      clearTimeout(phaseTimer);
      phaseTimer = null;
    }
  }

  // ==================== Core Game Flow ====================
  function startNewMatch() {
    clearPhaseTimer();
    resetCast();
    running = true;
    roundNum = 1;
    speedMult = 1.0;
    matchSeq += 1;
    currentMatchId = `${Date.now().toString(36)}_${matchSeq}`;
    eliminatedAis = 0;
    comboStreak = 0;
    callerIdx = 1; // Yoo Jae-suk opens Round 1, or player soon after!
    hammerAnim = null;
    updateHud();
    btnStart.textContent = t('mouse.restartBtn');
    beginChantSequence();
  }

  function beginChantSequence() {
    clearPhaseTimer();
    phase = 'CHANT';
    chantStep = 0;
    targetMice = 0;
    caughtMice = 0;
    tableMice = [];
    syncActionButtons();

    const beatMs = Math.max(460, Math.round(660 / speedMult));

    const runBeat = () => {
      if (!running) return;
      chantStep++;
      const now = performance.now();
      players.forEach((p) => {
        if (p.alive) {
          p.pose = chantStep % 2 === 1 ? 'clap' : 'idle';
          p.poseUntil = now + beatMs * 0.7;
        }
      });

      if (chantStep === 1) {
        sound.playClap(false);
        centerBanner = t('mg.clapBanner');
        subBanner = t('mg.clapSub');
        setFeed(t('mg.clapFeed'));
        phaseTimer = setTimeout(runBeat, beatMs);
      } else if (chantStep === 2) {
        sound.playClap(false);
        centerBanner = t('mg.clapBanner');
        phaseTimer = setTimeout(runBeat, beatMs);
      } else if (chantStep === 3) {
        sound.playSqueak(0);
        sound.speak('쥐를 잡자 찍찍찍! 몇 마리?', 'ko-KR', 1.25, 1.15);
        centerBanner = t('mg.askBanner');
        subBanner = t('mg.askSub', { name: players[callerIdx].name });
        setFeed(t('mg.askFeed', { name: players[callerIdx].name }));
        phaseTimer = setTimeout(() => beginCallNumber(), beatMs * 1.15);
      }
    };

    runBeat();
  }

  function beginCallNumber() {
    clearPhaseTimer();
    if (!running) return;
    phase = 'CALL_NUM';
    syncActionButtons();

    if (callerIdx === 0) {
      windowMs = 4500;
      deadlineTs = performance.now() + windowMs;
      centerBanner = t('mg.youCallBanner');
      subBanner = t('mg.youCallSub');
      setFeed(t('mg.youCallFeed'));
      phaseTimer = setTimeout(() => {
        triggerBonk(0, t('mg.callTimeout'));
      }, windowMs);
    } else {
      windowMs = Math.max(550, Math.round(780 / speedMult));
      deadlineTs = performance.now() + windowMs;
      phaseTimer = setTimeout(() => {
        const isEp811 = ruleSelect.value === 'ep811';
        let num;
        if (isEp811 && Math.random() < 0.18) {
          num = 0; // 빵마리 trap!
        } else {
          num = Math.floor(Math.random() * 5) + 1;
        }
        applyCalledNumber(callerIdx, num);
      }, windowMs * 0.75);
    }
  }

  function applyCalledNumber(whoIdx, num) {
    clearPhaseTimer();
    if (!running) return;
    targetMice = num;
    caughtMice = 0;
    spawnTableMice(num);

    const p = players[whoIdx];
    const korLabel = KOR_NUMS[num] || `${num} 마리!`;
    setPlayerBubble(whoIdx, t('mg.numBubble', { n: num, kor: korLabel }), 'catch', '#ffd026', 1050);
    sound.playClap(true);
    if (num > 0) sound.playMouseScurry();
    sound.speak(korLabel, 'ko-KR', 1.25, 1.15);

    if (num === 0) {
      centerBanner = t('mg.zeroBanner', { name: p.name });
      subBanner = t('mg.zeroSub');
      setFeed(t('mg.zeroFeed', { name: p.name }));
      beginAllManse(whoIdx);
      return;
    }

    centerBanner = t('mg.targetBanner', { n: num, kor: korLabel });
    subBanner = blindMemory
      ? t('mg.blindHint')
      : t('mg.normalHint', { n: num });
    setFeed(t('mg.targetFeed', { name: p.name, n: num }));

    turnIdx = nextAliveIdx(whoIdx);
    const beatDelay = Math.max(520, Math.round(760 / speedMult));
    phaseTimer = setTimeout(() => beginTurnBeat(), beatDelay);
  }

  function beginTurnBeat() {
    clearPhaseTimer();
    if (!running) return;
    phase = 'TURN';
    syncActionButtons();
    if (tableMice.some((m) => !m.caught)) {
      sound.playMouseScurry();
    }

    const actor = players[turnIdx];
    if (turnIdx === 0) {
      windowMs = Math.max(1350, Math.round(2200 / speedMult));
      deadlineTs = performance.now() + windowMs;
      centerBanner = t('mg.turnBanner');
      subBanner = blindMemory
        ? t('mg.turnBlind')
        : t('mg.turnCount', { c: caughtMice, t: targetMice, rem: targetMice - caughtMice });
      setFeed(t('mg.turnFeed'));
      phaseTimer = setTimeout(() => {
        triggerBonk(0, t('mg.turnTimeout'));
      }, windowMs);
    } else {
      windowMs = Math.max(560, Math.round(840 / speedMult));
      deadlineTs = performance.now() + windowMs;
      subBanner = blindMemory
        ? t('mg.aiTurnBlind', { name: actor.name })
        : t('mg.aiTurnCount', { name: actor.name, c: caughtMice, t: targetMice });

      phaseTimer = setTimeout(() => {
        executeAiTurn(turnIdx);
      }, windowMs * 0.82);
    }
  }

  function executeAiTurn(idx) {
    if (!running || phase !== 'TURN') return;
    const ai = players[idx];
    const isEp811 = ruleSelect.value === 'ep811';

    // Does AI blunder due to speed & pressure?
    const pressure = (speedMult - 0.9) * 0.35 + (caughtMice >= targetMice - 1 ? 0.05 : 0);
    if (Math.random() < ai.blunder * (0.65 + pressure)) {
      // Funny authentic RM blunder: shouting Manse early!
      setPlayerBubble(idx, t('mg.manseEarlyBubble'), 'manse', '#ef3b42', 1100);
      sound.speak('만세!', 'ko-KR', 1.3, 1.3);
      triggerBonk(idx, t('mg.aiEarlyBonk', { name: ai.name, rem: targetMice - caughtMice }));
      return;
    }

    // Valid AI action choice
    const r = Math.random();
    if (isEp811 && r < 0.11) {
      // Cat call!
      performAction(idx, 'cat');
    } else if (isEp811 && caughtMice > 0 && r < 0.25) {
      performAction(idx, 'release');
    } else if (r < 0.64) {
      performAction(idx, 'catch');
    } else {
      performAction(idx, 'miss');
    }
  }

  function performAction(idx, action) {
    clearPhaseTimer();
    if (!running) return;
    const p = players[idx];

    if (action === 'catch') {
      caughtMice++;
      if (idx === 0) comboStreak += 1;
      // Mark one uncaught visual mouse as caught
      const uncaught = tableMice.find((m) => !m.caught);
      if (uncaught) uncaught.caught = true;

      setPlayerBubble(idx, t('mg.catchBubble'), 'catch', '#20c078', 850);
      sound.playCatch(idx === 0 ? comboStreak : 1);
      if (idx === 0 && comboStreak >= 2) sound.playMouseCombo(comboStreak);
      sound.speak('잡았다!', 'ko-KR', 1.32, 1.08);
      setFeed(t('mg.catchFeed', { name: p.name }));

      if (caughtMice >= targetMice) {
        // LAST MOUSE CAUGHT -> NEXT BEAT IS SIMULTANEOUS ALL-MANSE!
        beginAllManse(idx);
      } else {
        turnIdx = nextAliveIdx(idx);
        const delay = Math.max(430, Math.round(640 / speedMult));
        phaseTimer = setTimeout(() => beginTurnBeat(), delay);
      }
    } else if (action === 'miss') {
      if (idx === 0) comboStreak = 0;
      setPlayerBubble(idx, t('mg.missBubble'), 'miss', '#cbd5e1', 850);
      sound.playMiss();
      sound.speak('놓쳤다!', 'ko-KR', 1.28, 0.95);
      setFeed(t('mg.missFeed', { name: p.name }));

      turnIdx = nextAliveIdx(idx);
      const delay = Math.max(430, Math.round(640 / speedMult));
      phaseTimer = setTimeout(() => beginTurnBeat(), delay);
    } else if (action === 'release') {
      caughtMice = Math.max(0, caughtMice - 1);
      const caughtObj = [...tableMice].reverse().find((m) => m.caught);
      if (caughtObj) caughtObj.caught = false;

      setPlayerBubble(idx, t('mg.relBubble'), 'release', '#fb923c', 900);
      sound.playSqueak(1);
      sound.speak('풀어줬다!', 'ko-KR', 1.25, 1.15);
      setFeed(t('mg.relFeed', { name: p.name }));

      turnIdx = nextAliveIdx(idx);
      const delay = Math.max(460, Math.round(680 / speedMult));
      phaseTimer = setTimeout(() => beginTurnBeat(), delay);
    } else if (action === 'cat') {
      setPlayerBubble(idx, t('mg.catBubble'), 'manse', '#ef3b42', 950);
      sound.playSqueak(1);
      sound.speak('고양이!', 'ko-KR', 1.25, 1.25);
      setFeed(t('mg.catFeed', { name: p.name }));
      beginAllMeow(idx);
    }
  }

  function beginAllManse(lastActorIdx) {
    clearPhaseTimer();
    phase = 'ALL_MANSE';
    syncActionButtons();

    windowMs = Math.max(1150, Math.round(1750 / speedMult));
    deadlineTs = performance.now() + windowMs;
    centerBanner = t('mg.syncManseBanner');
    subBanner = t('mg.syncManseSub');

    // AI members raise hands slightly into the beat
    players.forEach((p, idx) => {
      if (p.alive && idx !== 0) {
        setTimeout(() => {
          if (phase === 'ALL_MANSE' && p.alive) {
            setPlayerBubble(idx, '🙌 만세!', 'manse', '#ffd026', 900);
          }
        }, 160 + Math.random() * 220);
      }
    });

    phaseTimer = setTimeout(() => {
      if (phase === 'ALL_MANSE') {
        triggerBonk(0, t('mg.manseLate'));
      }
    }, windowMs);

    // Store who gets to call next if player succeeds
    canvas.dataset.lastActor = String(lastActorIdx);
  }

  function beginAllMeow(lastActorIdx) {
    clearPhaseTimer();
    phase = 'ALL_MEOW';
    syncActionButtons();

    windowMs = Math.max(1200, Math.round(1800 / speedMult));
    deadlineTs = performance.now() + windowMs;
    centerBanner = t('mg.syncCatBanner');
    subBanner = t('mg.syncCatSub');

    players.forEach((p, idx) => {
      if (p.alive && idx !== 0) {
        setTimeout(() => {
          if (phase === 'ALL_MEOW' && p.alive) {
            setPlayerBubble(idx, '🐾 야옹!', 'meow', '#ffd026', 900);
          }
        }, 160 + Math.random() * 220);
      }
    });

    phaseTimer = setTimeout(() => {
      if (phase === 'ALL_MEOW') {
        triggerBonk(0, t('mg.catLate'));
      }
    }, windowMs);

    canvas.dataset.lastActor = String(lastActorIdx);
  }

  function handlePlayerGroupShout(type) {
    clearPhaseTimer();
    const lastActor = Number(canvas.dataset.lastActor || 0);
    setPlayerBubble(0, type === 'manse' ? t('mg.manseOkBubble') : t('mg.meowOkBubble'), 'manse', '#ffd026', 1000);
    comboStreak += 1;
    sound.playManse();
    if (comboStreak >= 2) sound.playMouseCombo(comboStreak);
    sound.speak(type === 'manse' ? '만세!' : '야옹!', 'ko-KR', 1.25, 1.2);
    spawnConfetti(viewW / 2, viewH * 0.48);

    // Check if an AI member hilariously messed up on this climax beat!
    const aliveAis = players.filter((p) => p.alive && !p.isPlayer);
    const unluckyAi = aliveAis.find((ai) => Math.random() < ai.blunder * 0.55);
    if (unluckyAi) {
      setTimeout(() => {
        triggerBonk(
          unluckyAi.seatIdx,
          t('mg.aiLateBonk', { act: type === 'manse' ? t('mg.actManse') : t('mg.actMeow'), name: unluckyAi.name })
        );
      }, 420);
      return;
    }

    // Seamless RM rhythm continuation: next player calls new mice count!
    roundNum++;
    speedMult = Math.min(1.75, 1.0 + (roundNum - 1) * 0.08);
    callerIdx = nextAliveIdx(lastActor);
    updateHud();
    app.showVarietyCaption(type === 'manse' ? t('mg.syncManseCap') : t('mg.syncCatCap'), 'win');
    setFeed(t('mg.syncNextFeed', { name: players[callerIdx].name }));

    phaseTimer = setTimeout(() => beginCallNumber(), 750);
  }

  function triggerBonk(victimIdx, reason) {
    clearPhaseTimer();
    phase = 'BONK_ANIM';
    syncActionButtons();

    const victim = players[victimIdx];
    victim.pose = 'bonked';
    victim.poseUntil = performance.now() + 2000;
    hammerAnim = { targetIdx: victimIdx, startTs: performance.now() };

    sound.playToyHammer();
    setFeed(`🔨 뿅！${reason}`);

    if (victimIdx === 0) {
      victim.alive = false;
      const isHard = ruleSelect.value === 'ep811' || blindMemory;
      const tier = isHard ? 'difficultLoss' : 'normalLoss';
      const res = app.recordGameOutcome({
        matchKey: `mouse:${currentMatchId}`,
        gameId: 'mouse',
        outcome: 'loss',
        tier,
        detail: t('mg.outDetail', { n: eliminatedAis, r: roundNum })
      });
      const coinTxt = res.appliedDelta < 0 ? `${res.appliedDelta} ${t('p1.rcoin')}` : t('p1.rcoinFloor');
      app.showVarietyCaption(t('cap.mouse.elim', { coin: coinTxt }), 'danger');
      setFeed(t('mg.bonkFeed', { reason, coin: coinTxt }));
      updateHud();
      phaseTimer = setTimeout(() => {
        running = false;
        phase = 'IDLE';
        centerBanner = t('mg.bonkBanner');
        subBanner = `${reason}（${coinTxt}）`;
        btnStart.textContent = t('mouse.retryBtn');
        syncActionButtons();
      }, 1750);
    } else {
      victim.alive = false;
      eliminatedAis += 1;
      app.showVarietyCaption(t('cap.mouse.victimOut', { name: victim.name }), 'win');
      updateHud();

      const remainingAis = players.filter((p) => p.alive && !p.isPlayer);
      if (remainingAis.length === 0) {
        phaseTimer = setTimeout(() => {
          running = false;
          phase = 'VICTORY';
          const isEp = ruleSelect.value === 'ep811';
          const tier = isEp && blindMemory ? 'specialWin' : isEp || blindMemory ? 'difficultWin' : 'normalWin';
          const res = app.recordGameOutcome({
            matchKey: `mouse:${currentMatchId}`,
            gameId: 'mouse',
            outcome: 'win',
            tier,
            detail: t('mg.winDetail', { r: roundNum })
          });
          sound.playManse();
          spawnConfetti(viewW / 2, viewH / 2);
          app.showVarietyCaption(t('cap.mouse.win', { n: res.appliedDelta }), 'win');
          centerBanner = t('mg.winBanner');
          subBanner = t('mg.winSub', { d: res.appliedDelta, s: res.streakAfter });
          setFeed(t('mg.winFeed', { d: res.appliedDelta }));
          btnStart.textContent = t('mouse.playAgainBtn');
          syncActionButtons();
        }, 1600);
      } else {
        roundNum++;
        speedMult = Math.min(1.75, 1.0 + (roundNum - 1) * 0.08);
        callerIdx = nextAliveIdx(victimIdx);
        updateHud();
        phaseTimer = setTimeout(() => {
          hammerAnim = null;
          beginChantSequence();
        }, 1750);
      }
    }
  }

  // ==================== Player Input Handlers ====================
  btnStart.addEventListener('click', () => {
    sound.playClap(true);
    startNewMatch();
  });

  function syncMemoryBtnText() {
    memoryBtn.textContent = blindMemory ? t('ui.mouseBlindOn') : t('ui.mouseBlindOff');
  }
  memoryBtn.addEventListener('click', () => {
    blindMemory = !blindMemory;
    memoryBtn.setAttribute('aria-pressed', String(blindMemory));
    syncMemoryBtnText();
  });
  onLangChange(() => { if (phase === 'IDLE') { centerBanner = t('mouse.idleTitle'); subBanner = t('mouse.idleSub'); if (btnStart) btnStart.textContent = t('mouse.startBtn'); } syncMemoryBtnText(); updateHud(); draw(); });

  ruleSelect.addEventListener('change', () => updateHud());

  numBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!running || phase !== 'CALL_NUM' || callerIdx !== 0) return;
      const n = Number(btn.dataset.num);
      applyCalledNumber(0, n);
    });
  });

  function onPlayerGesture(gesture) {
    if (!running || !players[0].alive) return;

    if (phase === 'ALL_MANSE') {
      if (gesture === 'manse') {
        handlePlayerGroupShout('manse');
      } else {
        triggerBonk(0, t('mg.wrongAtManse', { t: targetMice }));
      }
      return;
    }

    if (phase === 'ALL_MEOW') {
      if (gesture === 'manse') {
        handlePlayerGroupShout('meow');
      } else {
        triggerBonk(0, t('mg.wrongAtCat'));
      }
      return;
    }

    if (phase === 'TURN') {
      if (gesture === 'manse') {
        // Early Manse blunder!
        setPlayerBubble(0, t('mg.manseEarlyBubble'), 'manse', '#ef3b42', 1100);
        triggerBonk(0, t('mg.earlyManse', { rem: targetMice - caughtMice }));
        return;
      }
      if (turnIdx !== 0) {
        triggerBonk(0, t('mg.stealBeat', { name: players[turnIdx].name }));
        return;
      }
      performAction(0, gesture);
    }
  }

  btnCatch.addEventListener('click', () => onPlayerGesture('catch'));
  btnMiss.addEventListener('click', () => onPlayerGesture('miss'));
  btnRelease.addEventListener('click', () => onPlayerGesture('release'));
  btnCat.addEventListener('click', () => onPlayerGesture('cat'));
  btnManse.addEventListener('click', () => onPlayerGesture('manse'));

  window.addEventListener('keydown', (e) => {
    if (!app.isActive()) return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

    if (phase === 'CALL_NUM' && callerIdx === 0) {
      if (e.key >= '1' && e.key <= '5') {
        e.preventDefault();
        applyCalledNumber(0, Number(e.key));
      } else if (e.key === '0' && ruleSelect.value === 'ep811') {
        e.preventDefault();
        applyCalledNumber(0, 0);
      }
      return;
    }

    if (e.key === '1' || e.key.toLowerCase() === 'a') {
      e.preventDefault();
      onPlayerGesture('catch');
    } else if (e.key === '2' || e.key.toLowerCase() === 's') {
      e.preventDefault();
      onPlayerGesture('miss');
    } else if ((e.key === '3' || e.key.toLowerCase() === 'd') && ruleSelect.value === 'ep811') {
      e.preventDefault();
      if (caughtMice > 0) onPlayerGesture('release');
    } else if ((e.key === '4' || e.key.toLowerCase() === 'f') && ruleSelect.value === 'ep811') {
      e.preventDefault();
      onPlayerGesture('cat');
    } else if (e.code === 'Space') {
      e.preventDefault();
      onPlayerGesture('manse');
    }
  });

  // ==================== Aspect-Adaptive & HiDPI 3D-Perspective Studio Renderer ====================
  let viewW = 960;
  let viewH = 440;
  const stageWrap = document.getElementById('mouse-stage-wrap') || canvas.parentElement;

  function syncMouseCanvasSize() {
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

  const mouseRo = new ResizeObserver(() => syncMouseCanvasSize());
  if (stageWrap) mouseRo.observe(stageWrap);
  window.addEventListener('resize', syncMouseCanvasSize);

  function getUnitScale(w, h) {
    return Math.max(0.54, Math.min(1.06, Math.min(w / 760, h / 430)));
  }

  // Oval seat positions (clockwise starting from bottom-center Seat 0 = Player)
  function getSeatCoords(idx, w, h) {
    const u = getUnitScale(w, h);
    const cx = w * 0.5;
    const cy = h * 0.59;
    const rx = Math.min(w * 0.37, w * 0.5 - 46 * u);
    const ry = Math.min(h * 0.27, h * 0.41 - 44 * u);
    // Seat 0 at +PI/2 (bottom front), going clockwise: +PI/2 -> +3PI/4 -> PI -> ...
    const angle = Math.PI / 2 + (idx / 8) * Math.PI * 2;
    const x = cx + Math.cos(angle) * rx;
    const y = cy + Math.sin(angle) * ry;
    // Perspective depth scale: back seats smaller, front seats larger, scaled cleanly to viewport!
    const depth = (Math.sin(angle) + 1) * 0.5; // 0 at top back, 1 at bottom front
    const scale = (0.76 + depth * 0.32) * u;
    return { x, y, scale, depth, angle };
  }

  function drawStudioScene(now) {
    const w = viewW;
    const h = viewH;
    const u = getUnitScale(w, h);
    ctx.clearRect(0, 0, w, h);

    // 1. Studio Floor Perspective & Stage Spotlights
    ctx.clearRect(0, 0, w, h);

    // Active turn spotlight beam from ceiling
    let spotSeat = -1;
    if (phase === 'TURN') spotSeat = turnIdx;
    else if (phase === 'CALL_NUM') spotSeat = callerIdx;

    if (spotSeat >= 0) {
      const sc = getSeatCoords(spotSeat, w, h);
      const beam = ctx.createLinearGradient(w * 0.5, 0, sc.x, sc.y);
      beam.addColorStop(0, 'rgba(255, 208, 38, 0.02)');
      beam.addColorStop(1, 'rgba(255, 208, 38, 0.22)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 36 * u, 0);
      ctx.lineTo(w * 0.5 + 36 * u, 0);
      ctx.lineTo(sc.x + 60 * u, sc.y + 22 * u);
      ctx.lineTo(sc.x - 60 * u, sc.y + 22 * u);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Sort seats back-to-front by Y so back members sit behind the 3D table and front members overlap foreground!
    const tcy = h * 0.6;
    const seatList = players.map((p, idx) => ({ p, idx, ...getSeatCoords(idx, w, h) }));
    const backSeats = seatList.filter((s) => s.y <= tcy).sort((a, b) => a.y - b.y);
    const frontSeats = seatList.filter((s) => s.y > tcy).sort((a, b) => a.y - b.y);

    backSeats.forEach((s) => drawCharacter(s, now));

    // 3. Draw 3D Perspective Studio Round Table
    const tcx = w * 0.5;
    const trx = Math.min(w * 0.255, w * 0.36 - 24 * u);
    const tryy = Math.min(h * 0.175, trx * 0.62);

    // Table shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(tcx, tcy + 20 * u, trx * 1.04, tryy * 1.06, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D Wood Rim Thickness
    ctx.fillStyle = '#6b3e26';
    ctx.beginPath();
    ctx.ellipse(tcx, tcy + 11 * u, trx, tryy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Table Top Felt / Studio Wood Surface
    const tableGrad = ctx.createRadialGradient(tcx, tcy - 12 * u, 8, tcx, tcy, Math.max(20, trx));
    tableGrad.addColorStop(0, '#29436e');
    tableGrad.addColorStop(0.82, '#1a2b49');
    tableGrad.addColorStop(1, '#c2854c');
    ctx.fillStyle = tableGrad;
    ctx.beginPath();
    ctx.ellipse(tcx, tcy, trx, tryy, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = Math.max(3, 5 * u);
    ctx.strokeStyle = '#e0a96d';
    ctx.stroke();

    // All-Manse / All-Meow Climax Pulsing Table Ring
    if (phase === 'ALL_MANSE' || phase === 'ALL_MEOW') {
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.018);
      ctx.save();
      ctx.lineWidth = (4 + pulse * 4) * u;
      ctx.strokeStyle = `rgba(255, 208, 38, ${0.55 + pulse * 0.45})`;
      ctx.beginPath();
      ctx.ellipse(tcx, tcy, Math.max(10, trx - 9 * u), Math.max(8, tryy - 7 * u), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Draw Animated Mice on Center Table (or Blind Mystery Cloche!)
    ctx.save();
    ctx.translate(tcx, tcy);
    ctx.scale(u, u);
    drawTableCenterMice(0, 0, now);
    ctx.restore();

    // 5. Draw Front Seats (including Player at bottom-center)
    frontSeats.forEach((s) => drawCharacter(s, now));

    // 6. Draw Giant 3D RM Squeaky Toy Hammer (뿅망치) when someone blunders!
    if (hammerAnim) {
      drawToyHammer(hammerAnim, w, h, now);
    }

    // 7. Confetti particles
    confetti = confetti.filter((c) => c.life > 0.02);
    confetti.forEach((c) => {
      c.x += c.vx * frameDtScale;
      c.y += c.vy * frameDtScale;
      c.vy += 0.14 * frameDtScale;
      c.life -= 0.022 * frameDtScale;
      ctx.fillStyle = c.color;
      ctx.globalAlpha = Math.max(0, c.life);
      ctx.fillRect(c.x, c.y, 7, 5);
      ctx.globalAlpha = 1;
    });

    // 8. Top Center Broadcast Banner & Beat Timer Bar (docked cleanly near top!)
    drawTopBroadcastCard(w, u, now);
  }

  function drawTableCenterMice(tcx, tcy, now) {
    if (targetMice <= 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.font = '900 20px "Noto Sans HK", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RUNNING MAN STUDIO', tcx, tcy + 6);
      return;
    }

    if (blindMemory && (phase === 'TURN' || phase === 'ALL_MANSE')) {
      // Draw 3D silver mystery dome cloche so player must count in their head!
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(tcx, tcy + 8, 44, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.ellipse(tcx, tcy + 8, 52, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd026';
      ctx.font = '900 17px "Noto Sans HK", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t('mouse.blindGoal', { n: targetMice }), tcx, tcy - 8);
      return;
    }

    // Animate 3D-shaded scurrying mice on table
    tableMice.forEach((m, idx) => {
      if (!m.caught) {
        m.angle += m.speed * 0.02;
      }
      const mx = tcx + Math.cos(m.angle) * (m.radius * 1.45);
      const my = tcy + Math.sin(m.angle) * (m.radius * 0.72);

      ctx.save();
      ctx.translate(mx, my);

      if (m.caught) {
        // Caught inside golden mini cage!
        ctx.fillStyle = 'rgba(32, 192, 120, 0.26)';
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffd026';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🐭', 0, 6);
      } else {
        // Scurrying mouse with shadow
        const hop = Math.abs(Math.sin(now * 0.012 + idx)) * 5;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 8, 12, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '22px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🐭', 0, 4 - hop);
      }
      ctx.restore();
    });

    // Center counter badge
    ctx.fillStyle = 'rgba(10, 15, 28, 0.82)';
    ctx.beginPath();
    ctx.roundRect(tcx - 56, tcy + 36, 112, 24, 8);
    ctx.fill();
    ctx.fillStyle = caughtMice >= targetMice ? '#ffd026' : '#e2e8f0';
    ctx.font = '800 14px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t('mouse.caughtProgress', { c: caughtMice, n: targetMice }), tcx, tcy + 52);
  }

  function drawCharacter(seat, now) {
    const { p, idx, x, y, scale } = seat;
    const activePose = now < p.poseUntil ? p.pose : 'idle';
    const isCurrentTurn =
      (phase === 'TURN' && turnIdx === idx) ||
      (phase === 'CALL_NUM' && callerIdx === idx) ||
      ((phase === 'ALL_MANSE' || phase === 'ALL_MEOW') && p.alive);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    if (!p.alive) {
      ctx.globalAlpha = 0.36;
    }

    // Shrinking Beat Countdown Ring around active player!
    if (isCurrentTurn && p.alive && deadlineTs > now) {
      const remainFrac = Math.max(0, Math.min(1, (deadlineTs - now) / windowMs));
      ctx.save();
      ctx.lineWidth = 5;
      ctx.strokeStyle = remainFrac < 0.3 ? '#ef3b42' : '#ffd026';
      ctx.beginPath();
      ctx.arc(0, -10, 48, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remainFrac);
      ctx.stroke();
      ctx.restore();
    }

    // Bounce animation
    let bounceY = Math.sin(now * 0.005 + idx) * 2;
    if (activePose === 'manse' || activePose === 'meow') bounceY = -12;
    if (activePose === 'bonked') bounceY = 6;

    // Seat Cushion Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 28, 34, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Torso (RM Team Jacket with Name Tag)
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.roundRect(-24, -6 + bounceY, 48, 34, 12);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.stroke();

    // Dynamic-width White RM Name Tag on chest (never clips English names)
    const chestLabel = p.isPlayer ? t('mouse.playerBadge') : (getLang() === 'ko' ? p.kor : p.name);
    ctx.font = '900 11px "Noto Sans HK", sans-serif';
    const tagW = Math.max(32, Math.ceil(ctx.measureText(chestLabel).width) + 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-tagW / 2, 4 + bounceY, tagW, 14);
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.fillText(chestLabel, 0, 14 + bounceY);

    // Head (3D shaded sphere look)
    const headY = -24 + bounceY;
    const skinGrad = ctx.createRadialGradient(-5, headY - 5, 3, 0, headY, 20);
    skinGrad.addColorStop(0, '#fde2c4');
    skinGrad.addColorStop(1, '#eab688');
    ctx.fillStyle = skinGrad;
    ctx.beginPath();
    ctx.arc(0, headY, 18, 0, Math.PI * 2);
    ctx.fill();

    // Hair cap
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.arc(0, headY - 3, 18.5, Math.PI * 1.08, Math.PI * 1.92);
    ctx.fill();

    // Eyes / Expression
    ctx.fillStyle = '#1e293b';
    if (activePose === 'bonked' || !p.alive) {
      ctx.font = '900 17px sans-serif';
      ctx.fillText('✖  ✖', 0, headY + 3);
    } else if (activePose === 'manse') {
      ctx.font = '900 17px sans-serif';
      ctx.fillText('^  ^', 0, headY + 3);
    } else {
      ctx.beginPath();
      ctx.arc(-6, headY - 1, 2.3, 0, Math.PI * 2);
      ctx.arc(6, headY - 1, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Animated Hands / Arms showing exact gesture!
    const drawHand = (hx, hy) => {
      ctx.fillStyle = '#fde2c4';
      ctx.strokeStyle = '#9a6b47';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hx, hy + bounceY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };

    if (activePose === 'clap' || activePose === 'catch') {
      // Hands clasped together in front catching the mouse!
      drawHand(-4, -3);
      drawHand(4, -3);
      if (activePose === 'catch') {
        ctx.strokeStyle = '#ffd026';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -3 + bounceY, 13, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (activePose === 'miss') {
      // Right hand slapping forehead! ("놓쳤다!")
      drawHand(-26, 8);
      drawHand(6, -30);
    } else if (activePose === 'manse' || activePose === 'meow') {
      // Both arms raised high above head shouting 만세!
      drawHand(-24, -44);
      drawHand(24, -44);
    } else if (activePose === 'release') {
      // Arms spread wide releasing mouse!
      drawHand(-34, -6);
      drawHand(34, -6);
    } else {
      drawHand(-27, 10);
      drawHand(27, 10);
    }

    // Seat Nameplate below character
    ctx.globalAlpha = 1;
    ctx.fillStyle = p.isPlayer ? '#1e78f0' : 'rgba(11, 16, 28, 0.86)';
    ctx.beginPath();
    ctx.roundRect(-38, 32, 76, 20, 6);
    ctx.fill();
    ctx.strokeStyle = p.alive ? 'rgba(255,255,255,0.25)' : 'rgba(239,59,66,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = p.alive ? '#ffffff' : '#94a3b8';
    ctx.font = '800 13px "Noto Sans HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${p.badge} ${p.name}`, 0, 46);

    // Speech Bubble above head
    if (now < p.bubbleUntil && p.bubble) {
      ctx.font = '900 14px "Noto Sans HK", sans-serif';
      const tw = Math.max(76, ctx.measureText(p.bubble).width + 18);
      const by = -68 + bounceY;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-tw / 2, by - 16, tw, 24, 8);
      ctx.fill();
      ctx.strokeStyle = p.bubbleColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = p.bubbleColor;
      ctx.fillText(p.bubble, 0, by);
    }

    ctx.restore();
  }

  function drawToyHammer(anim, w, h, now) {
    const sc = getSeatCoords(anim.targetIdx, w, h);
    const t = Math.min(1, (now - anim.startTs) / 260);
    const swingAngle = -1.2 + Math.sin(t * Math.PI * 0.65) * 1.35;

    ctx.save();
    ctx.translate(sc.x + 38, sc.y - 42);
    ctx.rotate(swingAngle);

    // Handle
    ctx.fillStyle = '#ef3b42';
    ctx.fillRect(-5, -10, 10, 52);

    // Giant Yellow Squeaky Hammer Cylinder
    ctx.fillStyle = '#ffd026';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-32, -36, 64, 32, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ef3b42';
    ctx.font = '900 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('뿅! 100t', 0, -16);
    ctx.restore();
  }

  function drawTopBroadcastCard(w, u, now) {
    const cw = Math.min(w - 20, 520);
    const ch = Math.round(48 * Math.max(0.84, u));
    const cx = (w - cw) / 2;
    const cy = 10;

    ctx.fillStyle = 'rgba(10, 14, 26, 0.88)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 10);
    ctx.fill();
    ctx.strokeStyle =
      phase === 'ALL_MANSE' || phase === 'ALL_MEOW'
        ? '#ffd026'
        : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = phase === 'ALL_MANSE' || phase === 'ALL_MEOW' ? 2.5 : 1;
    ctx.stroke();

    const titlePx = Math.max(12, Math.round(15 * Math.max(0.82, u)));
    const subPx = Math.max(10, Math.round(11.5 * Math.max(0.84, u)));

    ctx.fillStyle = '#ffd026';
    ctx.font = `900 ${titlePx}px "Noto Sans HK", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(centerBanner, w / 2, cy + ch * 0.44);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `700 ${subPx}px "Noto Sans HK", sans-serif`;
    ctx.fillText(subBanner, w / 2, cy + ch * 0.8);

    if (running && deadlineTs > now && (phase === 'TURN' || phase === 'ALL_MANSE' || phase === 'ALL_MEOW' || phase === 'CALL_NUM')) {
      const pct = Math.max(0, Math.min(1, (deadlineTs - now) / windowMs));
      const isPlayerUrgent =
        phase === 'ALL_MANSE' ||
        phase === 'ALL_MEOW' ||
        (phase === 'TURN' && turnIdx === 0) ||
        (phase === 'CALL_NUM' && callerIdx === 0);
      if (isPlayerUrgent && pct < 0.45) {
        sound.playMouseCountdown(pct < 0.25);
      }
      ctx.fillStyle = pct < 0.28 ? '#ef3b42' : '#20c078';
      ctx.fillRect(cx + 10, cy + ch - 4, (cw - 20) * pct, 3);
    }
  }

  let lastLoopTs = 0;
  let frameDtScale = 1;
  function loop(now) {
    if (paused) return;
    if (lastLoopTs <= 0) lastLoopTs = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastLoopTs) / 1000));
    lastLoopTs = now;
    frameDtScale = dt * 60;
    drawStudioScene(now);
    rafId = requestAnimationFrame(loop);
  }

  updateHud();
  syncActionButtons();
  syncMouseCanvasSize();

  return {
    onPause() {
      paused = true;
      lastLoopTs = 0;
      if (rafId) cancelAnimationFrame(rafId);
    },
    onResume() {
      paused = false;
      lastLoopTs = 0;
      syncMouseCanvasSize();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(loop);
    },
    onModeChange(mode) {
      if (mode === 'self-play') {
        setFeed(t('mg.modeSelf'));
      } else if (mode === 'multiplayer-preview') {
        setFeed(t('mg.modeMulti'));
      } else {
        setFeed(t('mg.modeAi'));
      }
    }
  };
}
