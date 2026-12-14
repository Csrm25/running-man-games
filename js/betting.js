// Running Man Games 2.0 — First-Time Player Name Setup, R Coin Economy & Reusable Betting System
import { BET_MULTIPLIERS, DEFAULT_GAME_REWARDS, GAME_IDS, GAME_META } from './store.js';

const NAME_SETUP_KEY = 'rm_player_name_set_v1';
const PRESET_STAKES = [10, 25, 50, 100];

export function initFirstTimeNameSetup(store) {
  const modal = document.getElementById('welcome-name-modal');
  const form = document.getElementById('welcome-name-form');
  const input = document.getElementById('welcome-name-input');
  const errEl = document.getElementById('welcome-name-error');
  if (!modal || !form || !input) return;

  const isDone = (() => {
    try {
      return localStorage.getItem(NAME_SETUP_KEY) === '1';
    } catch {
      return false;
    }
  })();

  if (!isDone) {
    modal.hidden = false;
    modal.style.display = 'flex';
    setTimeout(() => input.focus(), 60);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = (input.value || '').trim();
    if (!raw) {
      if (errEl) {
        errEl.textContent = '⚠️ 請輸入稱號，不能留空！';
        errEl.hidden = false;
      }
      input.focus();
      return;
    }

    const res = store.updateProfile({ name: raw });
    if (!res.ok) {
      if (errEl) {
        errEl.textContent = `⚠️ ${res.error || '稱號無效'}`;
        errEl.hidden = false;
      }
      return;
    }

    try {
      localStorage.setItem(NAME_SETUP_KEY, '1');
    } catch {
      // ignore storage errors
    }
    if (errEl) errEl.hidden = true;
    modal.hidden = true;
    modal.style.display = 'none';
  });
}

export function createBettingManager(store) {
  // Per-game UI state: { mode: 'normal'|'bet', stake: 25, difficulty: 'normal'|'hard', pendingBet: null }
  const gameStates = {};
  for (const id of GAME_IDS) {
    gameStates[id] = {
      mode: 'normal',
      stake: 25,
      difficulty: 'normal',
      pendingBet: null
    };
  }

  let toastTimer = null;

  function showEconomyToast(html, variant = 'info') {
    const el = document.getElementById('rm-economy-toast');
    if (!el) return;
    el.innerHTML = html;
    el.className = `rm-economy-toast rm-economy-toast-${variant}`;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 5200);
  }

  function getMultiplier(gameId, difficulty = 'normal') {
    const cfg = BET_MULTIPLIERS[gameId] || { normal: 1.5, hard: 2.0 };
    return difficulty === 'hard' ? cfg.hard : cfg.normal;
  }

  function renderGamePanel(gameId) {
    const host = document.getElementById(`rm-bet-host-${gameId}`);
    if (!host) return;
    const st = gameStates[gameId];
    const storeState = store.getState();
    const balance = storeState.wallet.balance;
    const playerName = storeState.profile.name || 'RM 挑戰者';
    const playerAvatar = storeState.profile.avatar || '🏃';
    const rewards = store.getGameRewardConfig(gameId) || DEFAULT_GAME_REWARDS;
    const mult = getMultiplier(gameId, st.difficulty);

    const normalWin = st.difficulty === 'hard' ? rewards.difficultWin : rewards.normalWin;
    const normalLoss = st.difficulty === 'hard' ? rewards.difficultLoss : rewards.normalLoss;

    const stakeNum = Math.max(0, Math.floor(Number(st.stake) || 0));
    const potentialPayout = Math.round(stakeNum * mult);
    const hasPending = Boolean(st.pendingBet && !st.pendingBet.settled);
    const canAfford = stakeNum >= 1 && stakeNum <= balance;

    host.innerHTML = `
      <div class="rm-bet-panel" data-game-id="${gameId}">
        <div class="rm-bet-top">
          <div class="rm-bet-player">
            <span class="rm-bet-player-badge">${playerAvatar} <strong class="rm-player-name-slot">${escapeHtml(playerName)}</strong></span>
            <span class="rm-bet-balance mono-num">餘額: <strong>${balance}</strong> R幣</span>
          </div>
          <div class="rm-bet-mode-toggle" role="group" aria-label="遊戲模式">
            <button type="button" class="rm-bet-mode-btn ${st.mode === 'normal' ? 'is-active' : ''}" data-action="mode" data-val="normal" ${hasPending ? 'disabled' : ''}>標準模式</button>
            <button type="button" class="rm-bet-mode-btn ${st.mode === 'bet' ? 'is-active' : ''}" data-action="mode" data-val="bet" ${hasPending ? 'disabled' : ''}>🎲 R幣下注</button>
          </div>
        </div>

        ${
          st.mode === 'normal'
            ? `<div class="rm-bet-normal-info">
                <span>標準獎懲預覽：</span>
                <span class="badge-pos mono-num">勝 +${normalWin} R幣</span>
                <span class="badge-neg mono-num">負 ${normalLoss} R幣</span>
                <span class="rm-bet-hint">（高難度勝 +${rewards.difficultWin} / 負 ${rewards.difficultLoss}）</span>
              </div>`
            : hasPending
            ? `<div class="rm-bet-locked">
                <span>✅ 已確認下注 <strong class="mono-num">${st.pendingBet.stake} R幣</strong>（倍率 <strong class="mono-num">${st.pendingBet.multiplier}x</strong>）</span>
                <span>勝出可得 <strong class="mono-num" style="color:var(--positive,#16a34a);">+${Math.round(st.pendingBet.stake * st.pendingBet.multiplier)} R幣</strong> · 落敗沒收 <strong class="mono-num" style="color:var(--negative,#dc2626);">-${st.pendingBet.stake} R幣</strong></span>
              </div>`
            : `<div class="rm-bet-controls">
                <div class="rm-bet-presets">
                  ${PRESET_STAKES.map(
                    (amt) =>
                      `<button type="button" class="rm-bet-chip mono-num ${stakeNum === amt ? 'is-active' : ''}" data-action="preset" data-val="${amt}" ${amt > balance ? 'disabled' : ''}>${amt}</button>`
                  ).join('')}
                  <button type="button" class="rm-bet-chip mono-num" data-action="preset" data-val="${balance}" ${balance < 1 ? 'disabled' : ''}>Max</button>
                  <input type="number" class="rm-bet-custom mono-num" data-action="custom" min="1" max="${Math.max(1, balance)}" step="1" value="${stakeNum}" placeholder="自訂" aria-label="自訂下注金額" />
                  <select class="rm-bet-diff" data-action="diff" aria-label="下注風險倍率">
                    <option value="normal" ${st.difficulty === 'normal' ? 'selected' : ''}>標準 (${getMultiplier(gameId, 'normal')}x)</option>
                    <option value="hard" ${st.difficulty === 'hard' ? 'selected' : ''}>高風險 (${getMultiplier(gameId, 'hard')}x)</option>
                  </select>
                </div>
                <div class="rm-bet-preview">
                  <span>預計贏取：<strong class="mono-num" style="color:var(--positive,#16a34a);">+${potentialPayout} R幣</strong>（淨賺 +${Math.max(0, potentialPayout - stakeNum)}）</span>
                  <span>預計損失：<strong class="mono-num" style="color:var(--negative,#dc2626);">-${stakeNum} R幣</strong></span>
                  <button type="button" class="btn-3d btn-green rm-bet-confirm-btn" data-action="confirm" ${!canAfford ? 'disabled' : ''}>
                    ${balance < 1 ? '餘額不足' : !canAfford ? '金額無效' : `確認下注 ${stakeNum} R幣`}
                  </button>
                </div>
              </div>`
        }
      </div>
    `;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function mountAllPanels() {
    for (const gameId of GAME_IDS) {
      const section = document.getElementById(`tab-${gameId}`);
      if (!section) continue;
      let host = document.getElementById(`rm-bet-host-${gameId}`);
      if (!host) {
        host = document.createElement('div');
        host.id = `rm-bet-host-${gameId}`;
        host.className = 'rm-bet-host';
        // Insert right after the first heading/toolbar or at the top of the game panel
        const firstChild = section.firstElementChild;
        if (firstChild && firstChild.nextSibling) {
          section.insertBefore(host, firstChild.nextSibling);
        } else {
          section.prepend(host);
        }
      }

      host.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const action = btn.dataset.action;
        const st = gameStates[gameId];
        if (action === 'mode') {
          if (st.pendingBet && !st.pendingBet.settled) return;
          st.mode = btn.dataset.val === 'bet' ? 'bet' : 'normal';
          renderGamePanel(gameId);
        } else if (action === 'preset') {
          st.stake = Math.max(1, Math.floor(Number(btn.dataset.val) || 0));
          renderGamePanel(gameId);
        } else if (action === 'confirm') {
          confirmBet(gameId);
        }
      });

      host.addEventListener('input', (e) => {
        const target = e.target;
        if (target.dataset?.action === 'custom') {
          gameStates[gameId].stake = Math.max(0, Math.floor(Number(target.value) || 0));
          // Update preview numbers without losing input focus
          const balance = store.getState().wallet.balance;
          const stakeNum = gameStates[gameId].stake;
          const mult = getMultiplier(gameId, gameStates[gameId].difficulty);
          const payout = Math.round(stakeNum * mult);
          const preview = host.querySelector('.rm-bet-preview');
          if (preview) {
            const strongs = preview.querySelectorAll('strong');
            if (strongs[0]) strongs[0].textContent = `+${payout} R幣`;
            if (strongs[1]) strongs[1].textContent = `-${stakeNum} R幣`;
            const cBtn = preview.querySelector('[data-action="confirm"]');
            if (cBtn) {
              const valid = stakeNum >= 1 && stakeNum <= balance;
              cBtn.disabled = !valid;
              cBtn.textContent = valid ? `確認下注 ${stakeNum} R幣` : '金額無效';
            }
          }
        }
      });

      host.addEventListener('change', (e) => {
        const target = e.target;
        if (target.dataset?.action === 'diff') {
          gameStates[gameId].difficulty = target.value === 'hard' ? 'hard' : 'normal';
          renderGamePanel(gameId);
        }
      });

      renderGamePanel(gameId);
    }
  }

  function confirmBet(gameId) {
    const st = gameStates[gameId];
    if (st.pendingBet && !st.pendingBet.settled) return;
    const balance = store.getState().wallet.balance;
    const stake = Math.floor(Number(st.stake) || 0);
    if (!Number.isSafeInteger(stake) || stake < 1 || stake > balance) {
      showEconomyToast('⚠️ 下注金額無效或超過可用 R幣餘額！', 'error');
      return;
    }

    const betId = `bet_${gameId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const mult = getMultiplier(gameId, st.difficulty);
    const gameName = GAME_META[gameId]?.name || gameId;

    const txRes = store.applyTransaction({
      txKey: `${betId}_stake`,
      type: 'bet_stake',
      gameId,
      delta: -stake,
      reason: `${gameName}・R幣下注 (${mult}x)`
    });

    if (!txRes.ok) {
      showEconomyToast(`⚠️ 下注失敗：${txRes.error || '重複交易'}`, 'error');
      return;
    }

    st.pendingBet = {
      betId,
      gameId,
      stake,
      multiplier: mult,
      settled: false
    };
    renderGamePanel(gameId);
    showEconomyToast(
      `🎲 已確認下注 <strong>${stake} R幣</strong>！祝 ${escapeHtml(store.getState().profile.name)} 好運！`,
      'info'
    );
  }

  function settleGameOutcome(gameId, outcome, normalRes) {
    const st = gameStates[gameId];
    const playerName = store.getState().profile.name || 'RM 挑戰者';
    const gameName = GAME_META[gameId]?.name || gameId;

    if (st && st.pendingBet && !st.pendingBet.settled) {
      const bet = st.pendingBet;
      bet.settled = true;

      if (outcome === 'win') {
        const payout = Math.round(bet.stake * bet.multiplier);
        const payRes = store.applyTransaction({
          txKey: `${bet.betId}_payout`,
          type: 'bet_payout',
          gameId,
          delta: payout,
          reason: `${gameName}・下注勝出派彩 (${bet.multiplier}x)`
        });
        const finalBal = payRes.ok ? payRes.balanceAfter : store.getState().wallet.balance;
        const net = payout - bet.stake;
        showEconomyToast(
          `🎉 ${escapeHtml(playerName)} 下注勝出！派彩 <strong>+${payout} R幣</strong>（淨賺 +${net}），最新餘額：<strong>${finalBal} R幣</strong>`,
          'win'
        );
      } else {
        const finalBal = store.getState().wallet.balance;
        showEconomyToast(
          `💸 ${escapeHtml(playerName)} 下注落敗！沒收 <strong>-${bet.stake} R幣</strong>，最新餘額：<strong>${finalBal} R幣</strong>`,
          'loss'
        );
      }

      st.pendingBet = null;
      renderGamePanel(gameId);
      return;
    }

    // Normal mode feedback
    if (normalRes && normalRes.ok && !normalRes.duplicate) {
      const d = normalRes.appliedDelta;
      const sign = d >= 0 ? '+' : '';
      showEconomyToast(
        `${d >= 0 ? '🏆' : '💥'} ${escapeHtml(playerName)} 完成 ${gameName}：<strong>${sign}${d} R幣</strong>（餘額：<strong>${normalRes.balanceAfter} R幣</strong>）`,
        d >= 0 ? 'win' : 'loss'
      );
    }
    renderAllPanels();
  }

  function renderAllPanels() {
    for (const id of GAME_IDS) {
      renderGamePanel(id);
    }
  }

  store.subscribe(() => {
    renderAllPanels();
  });

  mountAllPanels();

  return {
    renderAllPanels,
    settleGameOutcome,
    getPendingBet: (gameId) => gameStates[gameId]?.pendingBet || null
  };
}
