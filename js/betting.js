// Running Man Games 2.0 — Mandatory Onboarding, Variety-Show R Coin Betting & Auditable History
import { BET_MULTIPLIERS, DEFAULT_GAME_REWARDS, GAME_IDS, GAME_META } from './store.js';
import { t, onLangChange } from './i18n.js?v=20261214b';

const NAME_SETUP_KEY = 'rm_player_name_set_v1';
const PRESET_STAKES = [10, 25, 50, 100];

export function initFirstTimeNameSetup(store) {
  const modal = document.getElementById('welcome-name-modal');
  const form = document.getElementById('welcome-name-form');
  const input = document.getElementById('welcome-name-input');
  const errEl = document.getElementById('welcome-name-error');
  if (!modal || !form || !input) return;

  const currentName = (store.getState()?.profile?.name || '').trim();
  const isDone = (() => {
    try {
      return localStorage.getItem(NAME_SETUP_KEY) === '1' && currentName.length > 0;
    } catch {
      return false;
    }
  })();

  const lockDashboard = (locked) => {
    document.body.classList.toggle('rm-onboarding-locked', locked);
  };

  if (!isDone) {
    modal.removeAttribute('hidden');
    modal.hidden = false;
    modal.style.display = 'flex';
    lockDashboard(true);
    setTimeout(() => input.focus(), 60);
  } else {
    modal.hidden = true;
    modal.style.display = 'none';
    lockDashboard(false);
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
    lockDashboard(false);
  });
}

export function createBettingManager(store) {
  const gameStates = {};
  for (const id of GAME_IDS) {
    gameStates[id] = {
      mode: 'normal',
      stake: 25,
      betType: 'standard', // 'standard' | 'double' | 'wta'
      pendingBet: null
    };
  }

  let toastTimer = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showEconomyToast(html, variant = 'info') {
    const el = document.getElementById('rm-economy-toast');
    if (!el) return;
    el.innerHTML = html;
    el.className = `rm-economy-toast rm-economy-toast-${variant}`;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 5500);
  }

  function getMultiplier(gameId, betType = 'standard') {
    const cfg = BET_MULTIPLIERS[gameId] || { normal: 1.5, hard: 2.0 };
    if (betType === 'double') return 2.0;
    if (betType === 'wta') return Math.max(3.0, Number((cfg.hard * 1.4).toFixed(1)));
    return cfg.normal;
  }

  function getBetTypeLabel(betType) {
    if (betType === 'double') return 'Double or Nothing (2.0x)';
    if (betType === 'wta') return 'Winner Takes All 獎池';
    return '標準挑戰';
  }

  function ensureHistoryModal() {
    let modal = document.getElementById('rm-bet-history-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'rm-bet-history-modal';
    modal.className = 'hub-modal-backdrop';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="hub-modal" style="max-width:620px;">
        <div class="hub-modal-head">
          <div>
            <h2>🎲 Running Man 下注紀錄 (Betting History)</h2>
            <p class="hub-sub">所有 R 幣下注與派彩均經獨立交易 ID 核實記錄</p>
          </div>
          <button type="button" class="hub-close-btn" id="rm-bet-history-close" aria-label="關閉">✕</button>
        </div>
        <div class="hub-modal-body" id="rm-bet-history-body" style="padding:16px 20px; max-height:65vh; overflow-y:auto;"></div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.id === 'rm-bet-history-close') {
        modal.hidden = true;
        modal.style.display = 'none';
      }
    });
    return modal;
  }

  function openBetHistory() {
    const modal = ensureHistoryModal();
    const body = document.getElementById('rm-bet-history-body');
    const txs = (store.getState().transactions || []).filter(
      (t) => t.type === 'bet_stake' || t.type === 'bet_payout'
    );

    let totalStaked = 0;
    let totalWon = 0;
    for (const t of txs) {
      if (t.type === 'bet_stake') totalStaked += Math.abs(t.appliedDelta || 0);
      if (t.type === 'bet_payout') totalWon += Math.max(0, t.appliedDelta || 0);
    }
    const net = totalWon - totalStaked;

    const summaryHtml = `
      <div class="rm-bet-hist-summary">
        <div><span>總下注</span><strong class="mono-num">${totalStaked} R幣</strong></div>
        <div><span>總派彩</span><strong class="mono-num" style="color:#4ade80;">+${totalWon} R幣</strong></div>
        <div><span>淨盈虧</span><strong class="mono-num" style="color:${net >= 0 ? '#4ade80' : '#f87171'};">${net >= 0 ? '+' : ''}${net} R幣</strong></div>
      </div>
    `;

    const listHtml = txs.length
      ? `<div class="rm-bet-hist-list">${txs
          .slice(0, 60)
          .map((t) => {
            const isWin = t.type === 'bet_payout';
            const sign = t.appliedDelta >= 0 ? '+' : '';
            const timeStr = (t.timestamp || '').replace('T', ' ').slice(0, 19);
            return `<div class="rm-bet-hist-row">
              <div>
                <div style="font-weight:700; font-size:0.86rem;">${escapeHtml(t.reason || t.type)}</div>
                <div class="mono-num" style="font-size:0.72rem; color:#94a3b8;">${timeStr} · ID: ${escapeHtml(t.id)}</div>
              </div>
              <div style="text-align:right;">
                <div class="mono-num" style="font-weight:700; color:${isWin ? '#4ade80' : '#f87171'};">${sign}${t.appliedDelta} R幣</div>
                <div class="mono-num" style="font-size:0.72rem; color:#94a3b8;">餘額 ${t.balanceAfter}</div>
              </div>
            </div>`;
          })
          .join('')}</div>`
      : `<div style="text-align:center; padding:28px; color:#94a3b8;">暫時未有 R 幣下注紀錄，試下喺任何遊戲揀「🎲 R幣下注」！</div>`;

    if (body) body.innerHTML = summaryHtml + listHtml;
    modal.hidden = false;
    modal.style.display = 'flex';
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
    const mult = getMultiplier(gameId, st.betType);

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
            <button type="button" class="rm-bet-hist-btn" data-action="history">📜 下注紀錄</button>
          </div>
          <div class="rm-bet-mode-toggle" role="group" aria-label="遊戲模式">
            <button type="button" class="rm-bet-mode-btn ${st.mode === 'normal' ? 'is-active' : ''}" data-action="mode" data-val="normal" ${hasPending ? 'disabled' : ''}>標準模式</button>
            <button type="button" class="rm-bet-mode-btn ${st.mode === 'bet' ? 'is-active' : ''}" data-action="mode" data-val="bet" ${hasPending ? 'disabled' : ''}>🎲 R幣下注</button>
          </div>
        </div>

        ${
          st.mode === 'normal'
            ? `<div class="rm-bet-normal-info">
                <span>標準獎懲：</span>
                <span class="badge-pos mono-num">勝 +${rewards.normalWin} R幣</span>
                <span class="badge-neg mono-num">負 ${rewards.normalLoss} R幣</span>
                <span class="rm-bet-hint">（高難度勝 +${rewards.difficultWin} / 負 ${rewards.difficultLoss}）</span>
              </div>`
            : hasPending
            ? `<div class="rm-bet-locked rm-bet-confirmed-flash">
                <span>🔥 <strong>${getBetTypeLabel(st.pendingBet.betType)}</strong> 已鎖定：<strong class="mono-num">${st.pendingBet.stake} R幣</strong>（${st.pendingBet.multiplier}x）</span>
                <span>勝出可得 <strong class="mono-num" style="color:#4ade80;">+${Math.round(st.pendingBet.stake * st.pendingBet.multiplier)} R幣</strong> · 落敗沒收 <strong class="mono-num" style="color:#f87171;">-${st.pendingBet.stake} R幣</strong></span>
              </div>`
            : `<div class="rm-bet-controls">
                <div class="rm-bet-presets">
                  ${PRESET_STAKES.map(
                    (amt) =>
                      `<button type="button" class="rm-bet-chip mono-num ${stakeNum === amt ? 'is-active' : ''}" data-action="preset" data-val="${amt}" ${amt > balance ? 'disabled' : ''}>${amt}</button>`
                  ).join('')}
                  <button type="button" class="rm-bet-chip rm-bet-allin mono-num ${stakeNum === balance && balance > 0 ? 'is-active' : ''}" data-action="preset" data-val="${balance}" ${balance < 1 ? 'disabled' : ''}>🔥 ALL-IN</button>
                  <input type="number" class="rm-bet-custom mono-num" data-action="custom" min="1" max="${Math.max(1, balance)}" step="1" value="${stakeNum}" placeholder="自訂" aria-label="自訂下注金額" />
                  <select class="rm-bet-diff" data-action="betType" aria-label="下注玩法">
                    <option value="standard" ${st.betType === 'standard' ? 'selected' : ''}>標準賠率 (${getMultiplier(gameId, 'standard')}x)</option>
                    <option value="double" ${st.betType === 'double' ? 'selected' : ''}>Double or Nothing (2.0x)</option>
                    <option value="wta" ${st.betType === 'wta' ? 'selected' : ''}>Winner Takes All 獎池 (${getMultiplier(gameId, 'wta')}x)</option>
                  </select>
                </div>
                <div class="rm-bet-preview">
                  <span>預計派彩：<strong class="mono-num" style="color:#4ade80;">+${potentialPayout} R幣</strong>（淨賺 +${Math.max(0, potentialPayout - stakeNum)}）</span>
                  <span>預計損失：<strong class="mono-num" style="color:#f87171;">-${stakeNum} R幣</strong></span>
                  <button type="button" class="btn-3d btn-green rm-bet-confirm-btn" data-action="confirm" ${!canAfford ? 'disabled' : ''}>
                    ${balance < 1 ? '餘額不足' : !canAfford ? '金額無效' : `🎲 確認下注 ${stakeNum} R幣`}
                  </button>
                </div>
              </div>`
        }
      </div>
    `;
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
        } else if (action === 'history') {
          openBetHistory();
        }
      });

      host.addEventListener('input', (e) => {
        const target = e.target;
        if (target.dataset?.action === 'custom') {
          gameStates[gameId].stake = Math.max(0, Math.floor(Number(target.value) || 0));
          const balance = store.getState().wallet.balance;
          const stakeNum = gameStates[gameId].stake;
          const mult = getMultiplier(gameId, gameStates[gameId].betType);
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
              cBtn.textContent = valid ? `🎲 確認下注 ${stakeNum} R幣` : '金額無效';
            }
          }
        }
      });

      host.addEventListener('change', (e) => {
        const target = e.target;
        if (target.dataset?.action === 'betType') {
          gameStates[gameId].betType = target.value;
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
    const mult = getMultiplier(gameId, st.betType);
    const gameName = GAME_META[gameId]?.name || gameId;

    const txRes = store.applyTransaction({
      txKey: `${betId}_stake`,
      type: 'bet_stake',
      gameId,
      delta: -stake,
      reason: `${gameName}・${getBetTypeLabel(st.betType)}下注 (${mult}x)`
    });

    if (!txRes.ok) {
      showEconomyToast(`⚠️ 下注失敗：${txRes.error || '重複交易'}`, 'error');
      return;
    }

    st.pendingBet = {
      betId,
      gameId,
      stake,
      betType: st.betType,
      multiplier: mult,
      settled: false
    };
    renderGamePanel(gameId);
    showEconomyToast(
      `🎲 ${escapeHtml(store.getState().profile.name)} 已鎖定 <strong>${stake} R幣</strong>（${getBetTypeLabel(st.betType)}）！`,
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
          reason: `${gameName}・${getBetTypeLabel(bet.betType)}勝出派彩 (${bet.multiplier}x)`
        });
        const finalBal = payRes.ok ? payRes.balanceAfter : store.getState().wallet.balance;
        const net = payout - bet.stake;
        showEconomyToast(
          `🎉 ${escapeHtml(playerName)} 下注大勝！派彩 <strong>+${payout} R幣</strong>（淨賺 +${net}），餘額：<strong>${finalBal} R幣</strong>`,
          'win'
        );
      } else {
        const finalBal = store.getState().wallet.balance;
        showEconomyToast(
          `💸 ${escapeHtml(playerName)} 下注落敗！沒收 <strong>-${bet.stake} R幣</strong>，餘額：<strong>${finalBal} R幣</strong>`,
          'loss'
        );
      }

      st.pendingBet = null;
      renderGamePanel(gameId);
      return;
    }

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
    openBetHistory,
    getPendingBet: (gameId) => gameStates[gameId]?.pendingBet || null
  };
}
