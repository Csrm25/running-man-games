// Running Man Games — Yoo Jae-suk's Nunchi Game (눈치게임)
import { sound } from './audio.js?v=20261215a';
import { t, onLangChange } from './i18n.js?v=20261215a';

const AI_ROSTER = [
  { name: '劉在錫 🦗', avatar: '🦗', style: 'strategic' },
  { name: '李光洙 🦒', avatar: '🦒', style: 'impulsive' },
  { name: '宋智孝 🃏', avatar: '🃏', style: 'patient' },
  { name: '金鍾國 💪', avatar: '💪', style: 'aggressive' },
  { name: '哈哈 🐧', avatar: '🐧', style: 'impulsive' },
  { name: '池石鎮 👃', avatar: '👃', style: 'patient' },
  { name: '全昭旻 🐸', avatar: '🐸', style: 'aggressive' }
];

const DIFF_CONFIG = {
  easy:   { minDelay: 950, maxDelay: 2400, collideChance: 0.14 },
  normal: { minDelay: 700, maxDelay: 1950, collideChance: 0.10 },
  hard:   { minDelay: 480, maxDelay: 1550, collideChance: 0.06 },
  expert: { minDelay: 320, maxDelay: 1200, collideChance: 0.03 }
};

export function initNunchiGame({ store, showVarietyCaption } = {}) {
  const startBtn = document.getElementById('nunchi-start-btn');
  const callBtn = document.getElementById('nunchi-call-btn');
  const modeSel = document.getElementById('nunchi-mode-select');
  const playersSel = document.getElementById('nunchi-players-select');
  const targetSel = document.getElementById('nunchi-target-select');
  const diffSel = document.getElementById('nunchi-diff-select');
  const roundsSel = document.getElementById('nunchi-rounds-select');
  const ruleSel = document.getElementById('nunchi-rule-select');

  const roundBadge = document.getElementById('nunchi-round-badge');
  const numDisplay = document.getElementById('nunchi-big-number');
  const statusEl = document.getElementById('nunchi-status');
  const arenaEl = document.getElementById('nunchi-arena');

  if (!startBtn || !callBtn || !arenaEl) return { onPause() {}, onResume() {} };

  let matchSeq = 0;
  let currentMatchId = '';
  let active = false;
  let round = 1;
  let totalRounds = 3;
  let currentNum = 0;
  let targetNum = 10;
  let players = [];
  let humanLosses = 0;
  let pendingCalls = [];
  let collisionTimer = null;
  let aiTimer = null;
  let suspenseTimer = null;

  function clearTimers() {
    if (collisionTimer) { clearTimeout(collisionTimer); collisionTimer = null; }
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    if (suspenseTimer) { clearTimeout(suspenseTimer); suspenseTimer = null; }
  }

  function buildPlayers() {
    const count = Number(playersSel?.value) || 5;
    const mode = modeSel?.value || 'ai-battle';
    const profile = store?.getState?.().profile || { name: 'RM 挑戰者', avatar: '🏃' };
    const list = [];
    if (mode === 'multiplayer-preview') {
      list.push({ id: 'p0', name: `P1 (${profile.name})`, avatar: profile.avatar || '🏃', isHuman: true, losses: 0, bubble: '' });
    } else {
      list.push({ id: 'p0', name: profile.name || '你', avatar: profile.avatar || '🏃', isHuman: true, losses: 0, bubble: '' });
    }
    for (let i = 1; i < count; i++) {
      const ai = AI_ROSTER[(i - 1) % AI_ROSTER.length];
      list.push({
        id: `p${i}`,
        name: mode === 'multiplayer-preview' ? `P${i + 1} (${ai.name})` : ai.name,
        avatar: ai.avatar,
        style: ai.style,
        isHuman: false,
        losses: 0,
        bubble: ''
      });
    }
    return list;
  }

  function renderArena(highlightIds = []) {
    arenaEl.innerHTML = players.map((p) => {
      const isLoser = highlightIds.includes(p.id);
      return `<div class="nunchi-seat ${p.isHuman ? 'is-human' : ''} ${isLoser ? 'is-loser' : ''}">
        <div class="nunchi-avatar">${p.avatar}</div>
        <div class="nunchi-name">${p.name}</div>
        <div class="nunchi-losses">${t('nunchi.losses', { n: p.losses })}</div>
        ${p.bubble ? `<div class="nunchi-bubble">${p.bubble}</div>` : ''}
      </div>`;
    }).join('');
  }

  function updateHud() {
    if (roundBadge) roundBadge.textContent = t('nunchi.roundBadge', { r: round, total: totalRounds, target: targetNum });
    if (numDisplay) numDisplay.textContent = currentNum === 0 ? 'READY' : String(currentNum);
    callBtn.textContent = t('nunchi.callBtn', { next: currentNum + 1 });
    callBtn.disabled = !active;
  }

  function scheduleSuspense() {
    if (suspenseTimer) clearTimeout(suspenseTimer);
    suspenseTimer = setTimeout(() => {
      if (!active) return;
      if (statusEl) statusEl.textContent = t('nunchi.suspense');
    }, 1700);
  }

  function scheduleNextAi() {
    if (!active) return;
    if (aiTimer) clearTimeout(aiTimer);
    const diff = DIFF_CONFIG[diffSel?.value || 'normal'] || DIFF_CONFIG.normal;
    const ais = players.filter((p) => !p.isHuman);
    if (!ais.length) return;
    const picked = ais[Math.floor(Math.random() * ais.length)];
    let mult = 1.0;
    if (picked.style === 'aggressive' || picked.style === 'impulsive') mult = 0.72;
    else if (picked.style === 'patient') mult = 1.28;
    const delay = (diff.minDelay + Math.random() * (diff.maxDelay - diff.minDelay)) * mult;

    aiTimer = setTimeout(() => {
      if (!active) return;
      submitCall(picked);
      if (Math.random() < diff.collideChance && ais.length > 1) {
        const other = ais.find((a) => a.id !== picked.id);
        if (other) setTimeout(() => { if (active) submitCall(other); }, 60 + Math.random() * 90);
      }
    }, delay);
  }

  function submitCall(player) {
    if (!active) return;
    if (pendingCalls.some((c) => c.id === player.id)) return;
    const nextVal = currentNum + 1;
    pendingCalls.push(player);
    player.bubble = `${nextVal}!`;
    sound.playTick?.();
    renderArena();

    if (!collisionTimer) {
      collisionTimer = setTimeout(() => {
        collisionTimer = null;
        resolveCalls(nextVal);
      }, 220);
    }
  }

  function resolveCalls(calledNum) {
    if (!active) return;
    const callers = pendingCalls.slice();
    pendingCalls = [];

    if (callers.length >= 2) {
      // Collision!
      sound.playFail?.();
      const ids = callers.map((c) => c.id);
      callers.forEach((c) => {
        c.losses += 1;
        c.bubble = t('nunchi.collideBubble');
        if (c.isHuman) humanLosses += 1;
      });
      renderArena(ids);
      finishRound(t('nunchi.collideLose', { names: callers.map((c) => c.name).join(' & '), num: calledNum }));
      return;
    }

    const caller = callers[0];
    currentNum = calledNum;
    updateHud();

    const rule = ruleSel?.value || 'last-loses';
    if (rule === 'last-loses' && currentNum >= targetNum) {
      sound.playFail?.();
      caller.losses += 1;
      caller.bubble = t('nunchi.lastBubble');
      if (caller.isHuman) humanLosses += 1;
      renderArena([caller.id]);
      finishRound(t('nunchi.lastLose', { name: caller.name, num: currentNum }));
      return;
    }

    if (currentNum >= targetNum) {
      sound.playVictory?.();
      finishRound(t('nunchi.roundClear'));
      return;
    }

    if (statusEl) statusEl.textContent = t('nunchi.called', { name: caller.name, num: currentNum });
    scheduleSuspense();
    scheduleNextAi();
  }

  function finishRound(msg) {
    active = false;
    clearTimers();
    updateHud();
    if (statusEl) statusEl.textContent = msg;

    if (round < totalRounds) {
      setTimeout(() => {
        round += 1;
        startRound();
      }, 1700);
    } else {
      const won = humanLosses === 0;
      const tier = won ? (diffSel?.value === 'hard' || diffSel?.value === 'expert' ? 'difficultWin' : 'normalWin') : 'normalLoss';
      const outcome = won ? 'win' : 'loss';
      if (won) sound.playVictory?.();
      if (statusEl) statusEl.textContent = won ? t('nunchi.matchWin') : t('nunchi.matchLose', { n: humanLosses });
      showVarietyCaption?.(won ? t('nunchi.matchWin') : t('nunchi.matchLose', { n: humanLosses }), won ? 'win' : 'lose');

      if (store && currentMatchId) {
        const res = store.recordGameResult({
          gameId: 'nunchi',
          outcome,
          tier,
          detail: `${totalRounds}R / ${targetNum}`,
          matchId: currentMatchId
        });
        window.__rmBetting?.settleGameOutcome?.('nunchi', outcome, res);
      }
      startBtn.disabled = false;
    }
  }

  function startRound() {
    clearTimers();
    players.forEach((p) => { p.bubble = ''; });
    currentNum = 0;
    pendingCalls = [];
    active = true;
    updateHud();
    renderArena();
    if (statusEl) statusEl.textContent = t('nunchi.go');
    sound.playTick?.();
    scheduleSuspense();
    scheduleNextAi();
  }

  startBtn.addEventListener('click', () => {
    sound.unlockAudio();
    matchSeq += 1;
    currentMatchId = `nunchi_${Date.now().toString(36)}_${matchSeq}`;
    totalRounds = Number(roundsSel?.value) || 3;
    targetNum = Number(targetSel?.value) || 10;
    round = 1;
    humanLosses = 0;
    players = buildPlayers();
    startBtn.disabled = true;
    startRound();
  });

  callBtn.addEventListener('click', () => {
    if (!active) return;
    const human = players.find((p) => p.isHuman);
    if (human) submitCall(human);
  });

  onLangChange(() => {
    updateHud();
    if (players.length) renderArena();
  });

  players = buildPlayers();
  renderArena();
  updateHud();

  return {
    onPause() { active = false; clearTimers(); },
    onResume() { sound.setBgmTheme('mouse'); }
  };
}
