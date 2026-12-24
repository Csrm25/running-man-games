// Running Man Games — Yoo Jae-suk's Nunchi Game (눈치게임)
import { sound } from './audio.js?v=20261224c';
import { t, onLangChange } from './i18n.js?v=20261224c';

const AI_ROSTER = [
  { key: 'member.jaesuk', avatar: '🦗', style: 'strategic' },
  { key: 'member.kwangsoo', avatar: '🦒', style: 'impulsive' },
  { key: 'member.jihyo', avatar: '🃏', style: 'patient' },
  { key: 'member.jongkook', avatar: '💪', style: 'aggressive' },
  { key: 'member.haha', avatar: '🐧', style: 'impulsive' },
  { key: 'member.sukjin', avatar: '👃', style: 'patient' },
  { key: 'member.somin', avatar: '🐸', style: 'aggressive' }
];

const COLLISION_WINDOW_MS = 240;

export function initNunchiGame(app = {}) {
  const showVarietyCaption = app.showVarietyCaption;
  const startBtn = document.getElementById('nunchi-start-btn');
  const callBtn = document.getElementById('nunchi-call-btn');
  const skipBtn = document.getElementById('nunchi-skip-btn');
  const modeSel = document.getElementById('nunchi-mode-select');
  const playersSel = document.getElementById('nunchi-players-select');
  const roundBadge = document.getElementById('nunchi-round-badge');
  const numDisplay = document.getElementById('nunchi-big-number');
  const statusEl = document.getElementById('nunchi-status');
  const arenaEl = document.getElementById('nunchi-arena');

  if (!startBtn || !callBtn || !arenaEl) return { onPause() {}, onResume() {} };

  // ==================== 1. Game State & Player Data ====================
  const state = {
    matchSeq: 0,
    matchId: '',
    phase: 'idle', // 'idle' | 'round' | 'showdown' | 'ended'
    round: 0,
    currentNum: 0,
    players: [],
    pendingCalls: [],
    humanCalledThisRound: false,
    timers: { collision: null, ai: [], nextRound: null }
  };

  function clearAllTimers() {
    if (state.timers.collision) { clearTimeout(state.timers.collision); state.timers.collision = null; }
    if (state.timers.nextRound) { clearTimeout(state.timers.nextRound); state.timers.nextRound = null; }
    state.timers.ai.forEach((id) => clearTimeout(id));
    state.timers.ai.length = 0;
  }

  function buildPlayers() {
    const count = Math.max(3, Math.min(8, Number(playersSel?.value) || 5));
    const mode = modeSel?.value || 'ai-battle';
    const rawProf = app.getProfile?.() || {};
    const profile = { name: (!rawProf.name || rawProf.name === t('p1.name')) ? t('member.challenger') : rawProf.name, avatar: rawProf.avatar || '🏃' };
    const list = [{
      id: 'p0',
      name: mode === 'multiplayer-preview' ? `P1 (${profile.name})` : (profile.name || t('member.you')),
      avatar: profile.avatar || '🏃',
      isHuman: true,
      alive: true,
      called: false,
      bubble: ''
    }];
    for (let i = 1; i < count; i++) {
      const ai = AI_ROSTER[(i - 1) % AI_ROSTER.length];
      list.push({
        id: `p${i}`,
        name: mode === 'multiplayer-preview' ? `P${i + 1} (${t(ai.key)} ${ai.avatar})` : `${t(ai.key)} ${ai.avatar}`,
        avatar: ai.avatar,
        style: ai.style,
        isHuman: false,
        alive: true,
        called: false,
        bubble: ''
      });
    }
    return list;
  }

  const alivePlayers = () => state.players.filter((p) => p.alive);

  // ==================== 2. AI Decision-Making ====================
  function scheduleAiDecisions() {
    const ais = alivePlayers().filter((p) => !p.isHuman && !p.called);
    // Shuffle AIs, biased slightly by personality, and stagger their call times so they don't all collide at once
    const ordered = ais
      .map((ai) => {
        const bias = (ai.style === 'aggressive' || ai.style === 'impulsive') ? -0.3 : (ai.style === 'patient' ? 0.35 : 0);
        return { ai, score: Math.random() + bias };
      })
      .sort((a, b) => a.score - b.score)
      .map((x) => x.ai);

    let cursor = state.phase === 'showdown' ? 650 : 850;
    ordered.forEach((ai) => {
      const gap = (state.phase === 'showdown' ? 500 : 750) + Math.random() * 650;
      const delay = cursor + (Math.random() - 0.5) * 260;
      cursor += gap;
      const tid = setTimeout(() => {
        if ((state.phase === 'round' || state.phase === 'showdown') && ai.alive && !ai.called) {
          submitCall(ai);
        }
      }, Math.max(450, delay));
      state.timers.ai.push(tid);
    });
  }

  // ==================== 3. Round & Elimination Logic ====================
  function submitCall(player) {
    if (state.phase !== 'round' && state.phase !== 'showdown') return;
    if (!player.alive || player.called) return;

    player.called = true;
    if (player.isHuman) state.humanCalledThisRound = true;
    state.pendingCalls.push(player);
    player.bubble = `${state.currentNum + 1}!`;
    sound.playTick?.();
    renderUI();

    if (!state.timers.collision) {
      state.timers.collision = setTimeout(() => {
        state.timers.collision = null;
        resolveCallBatch();
      }, COLLISION_WINDOW_MS);
    }
  }

  function resolveCallBatch() {
    if (state.phase !== 'round' && state.phase !== 'showdown') return;
    const callers = state.pendingCalls.splice(0);
    if (!callers.length) return;

    state.currentNum += 1;

    if (callers.length >= 2) {
      // Duplicate number call -> all involved eliminated!
      sound.playFail?.();
      callers.forEach((c) => {
        c.alive = false;
        c.bubble = t('nunchi.collideBubble');
      });
      setStatus(t('nunchi.collideLose', { names: callers.map((c) => c.name).join(' & '), num: state.currentNum }));
      renderUI();
      checkRoundOrMatchEnd();
      return;
    }

    // Unique number call -> survive!
    const caller = callers[0];
    if (state.phase === 'showdown') {
      // In 2-player final showdown, first clean unique call wins the crown!
      clearAllTimers();
      const other = alivePlayers().find((p) => p.id !== caller.id);
      if (other) other.alive = false;
      declareChampion(caller);
      return;
    }

    // If all alive players have called without collision, the last caller loses!
    const allCalled = alivePlayers().every((p) => p.called);
    if (allCalled) {
      sound.playFail?.();
      caller.alive = false;
      caller.bubble = t('nunchi.lastBubble');
      setStatus(t('nunchi.lastLose', { name: caller.name, num: state.currentNum }));
      renderUI();
      checkRoundOrMatchEnd();
      return;
    }

    setStatus(t('nunchi.called', { name: caller.name, num: state.currentNum }));
    renderUI();
    checkRoundOrMatchEnd();
  }

  function checkRoundOrMatchEnd() {
    const alive = alivePlayers();
    if (alive.length === 1) {
      clearAllTimers();
      declareChampion(alive[0]);
      return;
    }
    if (alive.length === 0) {
      // Everyone eliminated simultaneously -> no champion, human loses
      clearAllTimers();
      endMatch(null);
      return;
    }

    // Check if every alive player has called once this round
    const allCalled = alive.every((p) => p.called);
    if (allCalled) {
      clearAllTimers();
      const nextPhase = alive.length === 2 ? 'showdown' : 'round';
      setStatus(nextPhase === 'showdown' ? t('nunchi.showdownReady') : t('nunchi.roundClear'));
      state.timers.nextRound = setTimeout(() => startNextRound(), 1300);
    } else if (alive.length === 2 && state.phase === 'round') {
      // Transition into final showdown if 2 remain mid-round
      clearAllTimers();
      state.timers.nextRound = setTimeout(() => startNextRound(), 1100);
    }
  }

  function startNextRound() {
    clearAllTimers();
    const alive = alivePlayers();
    if (alive.length <= 1) {
      declareChampion(alive[0] || null);
      return;
    }
    state.round += 1;
    state.currentNum = 0;
    state.pendingCalls = [];
    state.humanCalledThisRound = false;
    state.phase = alive.length === 2 ? 'showdown' : 'round';
    state.players.forEach((p) => {
      p.called = false;
      p.bubble = p.alive ? '' : '💀';
    });
    setStatus(state.phase === 'showdown' ? t('nunchi.showdownGo') : t('nunchi.go'));
    sound.playTick?.();
    renderUI();
    scheduleAiDecisions();
  }

  // ==================== 4. Results, Scoring & R Coin Integration ====================
  function declareChampion(champ) {
    endMatch(champ);
  }

  function endMatch(champ) {
    if (state.phase === 'ended') return;
    state.phase = 'ended';
    clearAllTimers();
    const humanWon = Boolean(champ && champ.isHuman);
    if (humanWon) sound.playVictory?.();
    else sound.playFail?.();

    const msg = champ
      ? (humanWon ? t('nunchi.matchWin') : t('nunchi.champOther', { name: champ.name }))
      : t('nunchi.allEliminated');
    setStatus(msg);
    showVarietyCaption?.(msg, humanWon ? 'win' : 'lose');

    if (app.recordGameOutcome && state.matchId) {
      app.recordGameOutcome({
        gameId: 'nunchi',
        outcome: humanWon ? 'win' : 'loss',
        tier: humanWon ? 'normalWin' : 'normalLoss',
        detail: `${state.round}R · ${state.players.length}P`,
        matchKey: state.matchId
      });
    }
    renderUI();
  }

  // ==================== 5. Player Controls & UI ====================
  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function renderUI() {
    const aliveCount = alivePlayers().length;
    if (roundBadge) {
      roundBadge.textContent = state.phase === 'showdown'
        ? t('nunchi.showdownBadge', { r: state.round })
        : t('nunchi.roundStatus', { r: state.round || 1, alive: aliveCount, total: state.players.length });
    }
    if (numDisplay) {
      numDisplay.textContent = state.currentNum === 0 ? (state.phase === 'idle' ? t('nunchi.ready') : t('nunchi.goShort')) : String(state.currentNum);
    }

    const human = state.players.find((p) => p.isHuman);
    const canCall = (state.phase === 'round' || state.phase === 'showdown') && human && human.alive && !human.called;
    callBtn.disabled = !canCall;
    callBtn.textContent = state.phase === 'ended' ? t('nunchi.callBtn', { next: 1 }) : t('nunchi.callBtn', { next: state.currentNum + 1 });
    startBtn.disabled = state.phase === 'round' || state.phase === 'showdown';
    if (skipBtn) skipBtn.hidden = !(human && !human.alive && (state.phase === 'round' || state.phase === 'showdown'));

    arenaEl.textContent = '';
    state.players.forEach((p) => {
      const seat = document.createElement('div');
      seat.className = ['nunchi-seat', p.isHuman ? 'is-human' : '', !p.alive ? 'is-loser' : '', p.called && p.alive ? 'is-safe' : ''].filter(Boolean).join(' ');
      const av = document.createElement('div'); av.className = 'nunchi-avatar'; av.textContent = p.avatar;
      const nm = document.createElement('div'); nm.className = 'nunchi-name'; nm.textContent = p.name;
      const st = document.createElement('div'); st.className = 'nunchi-losses';
      st.textContent = !p.alive ? t('nunchi.eliminated') : (p.called ? t('nunchi.survived') : t('nunchi.waiting'));
      seat.append(av, nm, st);
      if (p.bubble) {
        const bb = document.createElement('div'); bb.className = 'nunchi-bubble'; bb.textContent = p.bubble;
        seat.appendChild(bb);
      }
      arenaEl.appendChild(seat);
    });
  }

  startBtn.addEventListener('click', () => {
    sound.unlockAudio?.();
    state.matchSeq += 1;
    state.matchId = `nunchi_${Date.now().toString(36)}_${state.matchSeq}`;
    state.round = 0;
    state.players = buildPlayers();
    startNextRound();
  });

  skipBtn?.addEventListener('click', () => {
    if (state.phase !== 'round' && state.phase !== 'showdown') return;
    clearAllTimers();
    // Fast-forward remaining rounds using actual Nunchi elimination rules
    while (alivePlayers().length > 1) {
      state.round += 1;
      const alive = alivePlayers();
      if (alive.length === 2) {
        // Showdown: faster/more aggressive AI wins, or random tie-break
        const loserIdx = Math.random() < 0.5 ? 0 : 1;
        alive[loserIdx].alive = false;
        break;
      }
      // Normal round: either 2 AIs collide or last caller is eliminated
      if (Math.random() < 0.25 && alive.length >= 3) {
        const i1 = Math.floor(Math.random() * alive.length);
        let i2 = Math.floor(Math.random() * alive.length);
        if (i2 === i1) i2 = (i1 + 1) % alive.length;
        alive[i1].alive = false;
        alive[i2].alive = false;
      } else {
        const lastIdx = Math.floor(Math.random() * alive.length);
        alive[lastIdx].alive = false;
      }
    }
    const champ = alivePlayers()[0] || null;
    endMatch(champ);
  });

  callBtn.addEventListener('click', () => {
    const human = state.players.find((p) => p.isHuman);
    if (human) submitCall(human);
  });

  onLangChange(() => renderUI());

  state.players = buildPlayers();
  renderUI();

  return {
    onPause() {
      clearAllTimers();
      if (state.phase === 'round' || state.phase === 'showdown') {
        state.pausedFrom = state.phase;
        state.phase = 'paused';
      }
    },
    onResume() {
      sound.setBgmTheme('mouse');
      if (state.phase === 'paused' && state.pausedFrom) {
        state.phase = state.pausedFrom;
        state.pausedFrom = null;
        scheduleAiDecisions();
      }
    },
    onModeChange(mode) {
      if (modeSel && mode) modeSel.value = mode;
    }
  };
}
