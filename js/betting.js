// Running Man Games 2.0 — Mandatory Onboarding, Variety-Show R Coin Betting & Auditable History
import { BET_MULTIPLIERS, DEFAULT_GAME_REWARDS, GAME_IDS, GAME_META } from './store.js';
import { t, onLangChange } from './i18n.js?v=20261214i';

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
        errEl.textContent = t('bx.nameEmpty');
        errEl.hidden = false;
      }
      input.focus();
      return;
    }

    const res = store.updateProfile({ name: raw });
    if (!res.ok) {
      if (errEl) {
        errEl.textContent = `⚠️ ${res.error || t('bx.nameInvalid')}`;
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
    if (betType === 'double') return t('bx.typeDouble');
    if (betType === 'wta') return t('bx.typeWta');
    return t('bx.typeStd');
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
            <h2>${t('bx.histTitle')}</h2>
            <p class="hub-sub">${t('bx.histSub')}</p>
          </div>
          <button type="button" class="hub-close-btn" id="rm-bet-history-close" aria-label="${t('bx.close')}">✕</button>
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
      (tx) => tx.type === 'bet_stake' || tx.type === 'bet_payout'
    );

    let totalStaked = 0;
    let totalWon = 0;
    for (const tx of txs) {
      if (tx.type === 'bet_stake') totalStaked += Math.abs(tx.appliedDelta || 0);
      if (tx.type === 'bet_payout') totalWon += Math.max(0, tx.appliedDelta || 0);
    }
    const net = totalWon - totalStaked;

    const summaryHtml = `
      <div class="rm-bet-hist-summary">
        <div><span>${t('bx.totStake')}</span><strong class="mono-num">${t('bx.coins',{n:totalStaked})}</strong></div>
        <div><span>${t('bx.totWon')}</span><strong class="mono-num" style="color:#4ade80;">+${t('bx.coins',{n:totalWon})}</strong></div>
        <div><span>${t('bx.net')}</span><strong class="mono-num" style="color:${net >= 0 ? '#4ade80' : '#f87171'};">${net >= 0 ? '+' : ''}${t('bx.coins',{n:net})}</strong></div>
      </div>
    `;

    const listHtml = txs.length
      ? `<div class="rm-bet-hist-list">${txs
          .slice(0, 60)
          .map((tx) => {
            const isWin = tx.type === 'bet_payout';
            const sign = tx.appliedDelta >= 0 ? '+' : '';
            const timeStr = (tx.timestamp || '').replace('T', ' ').slice(0, 19);
            return `<div class="rm-bet-hist-row">
              <div>
                <div style="font-weight:700; font-size:0.86rem;">${escapeHtml(tx.reason || tx.type)}</div>
                <div class="mono-num" style="font-size:0.72rem; color:#94a3b8;">${timeStr} · ID: ${escapeHtml(tx.id)}</div>
              </div>
              <div style="text-align:right;">
                <div class="mono-num" style="font-weight:700; color:${isWin ? '#4ade80' : '#f87171'};">${sign}${tx.appliedDelta} ${t('bx.coinWord')}</div>
                <div class="mono-num" style="font-size:0.72rem; color:#94a3b8;">${t('bx.bal',{n:tx.balanceAfter})}</div>
              </div>
            </div>`;
          })
          .join('')}</div>`
      : `<div style="text-align:center; padding:28px; color:#94a3b8;">${t('bx.empty')}</div>`;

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
            <span class="rm-bet-balance mono-num">${t('bet.balance', { n: `<strong>${balance}</strong>` })}</span>
            <button type="button" class="rm-bet-hist-btn" data-action="history">${t('bet.historyBtn')}</button>
          </div>
          <div class="rm-bet-mode-toggle" role="group" aria-label="Game Mode">
            <button type="button" class="rm-bet-mode-btn ${st.mode === 'normal' ? 'is-active' : ''}" data-action="mode" data-val="normal" ${hasPending ? 'disabled' : ''}>${t('bet.modeStandard')}</button>
            <button type="button" class="rm-bet-mode-btn ${st.mode === 'bet' ? 'is-active' : ''}" data-action="mode" data-val="bet" ${hasPending ? 'disabled' : ''}>${t('bet.modeBet')}</button>
          </div>
        </div>

        ${
          st.mode === 'normal'
            ? `<div class="rm-bet-normal-info">
                <span>${t('bet.standardInfo', { win: rewards.normalWin, loss: Math.abs(rewards.normalLoss) })}</span>
              </div>`
            : hasPending
            ? `<div class="rm-bet-locked rm-bet-confirmed-flash">
                <span>🔥 <strong>${getBetTypeLabel(st.pendingBet.betType)}</strong> ${t('bet.confirmedBtn', { n: st.pendingBet.stake })} (${st.pendingBet.multiplier}x)</span>
                <span>${t('bet.summary', { stake: st.pendingBet.stake, payout: Math.round(st.pendingBet.stake * st.pendingBet.multiplier), net: Math.round(st.pendingBet.stake * st.pendingBet.multiplier) - st.pendingBet.stake })}</span>
              </div>`
            : `<div class="rm-bet-controls">
                <div class="rm-bet-presets">
                  ${PRESET_STAKES.map(
                    (amt) =>
                      `<button type="button" class="rm-bet-chip mono-num ${stakeNum === amt ? 'is-active' : ''}" data-action="preset" data-val="${amt}" ${amt > balance ? 'disabled' : ''}>${amt}</button>`
                  ).join('')}
                  <button type="button" class="rm-bet-chip rm-bet-allin mono-num ${stakeNum === balance && balance > 0 ? 'is-active' : ''}" data-action="preset" data-val="${balance}" ${balance < 1 ? 'disabled' : ''}>${t('bet.allIn')}</button>
                  <input type="number" class="rm-bet-custom mono-num" data-action="custom" min="1" max="${Math.max(1, balance)}" step="1" value="${stakeNum}" placeholder="${t('bet.customPlaceholder')}" aria-label="${t('bet.customPlaceholder')}" />
                  <select class="rm-bet-diff" data-action="betType" aria-label="${t('bet.modeLabel')}">
                    <option value="standard" ${st.betType === 'standard' ? 'selected' : ''}>${t('bet.optStandard', { m: getMultiplier(gameId, 'standard') })}</option>
                    <option value="double" ${st.betType === 'double' ? 'selected' : ''}>${t('bet.optDouble')}</option>
                    <option value="wta" ${st.betType === 'wta' ? 'selected' : ''}>${t('bet.optWta', { m: getMultiplier(gameId, 'wta') })}</option>
                  </select>
                </div>
                <div class="rm-bet-preview">
                  <span>${t('bet.summary', { stake: stakeNum, payout: potentialPayout, net: Math.max(0, potentialPayout - stakeNum) })}</span>
                  <button type="button" class="btn-3d btn-green rm-bet-confirm-btn" data-action="confirm" ${!canAfford ? 'disabled' : ''}>
                    ${t('bet.confirmBtn')} (${stakeNum})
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
            if (strongs[0]) strongs[0].textContent = `+${t('bx.coins',{n:payout})}`;
            if (strongs[1]) strongs[1].textContent = `-${t('bx.coins',{n:stakeNum})}`;
            const cBtn = preview.querySelector('[data-action="confirm"]');
            if (cBtn) {
              const valid = stakeNum >= 1 && stakeNum <= balance;
              cBtn.disabled = !valid;
              cBtn.textContent = valid ? t('bx.confirm',{n:stakeNum}) : t('bx.invalidAmt');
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
      showEconomyToast(t('bx.invalidToast'), 'error');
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
      reason: t('bx.reasonStake',{game:gameName,type:getBetTypeLabel(st.betType),m:mult})
    });

    if (!txRes.ok) {
      showEconomyToast(t('bx.failed',{err:txRes.error || t('bx.dup')}), 'error');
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
      t('bx.locked',{name:escapeHtml(store.getState().profile.name),stake,type:getBetTypeLabel(st.betType)}),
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
          reason: t('bx.reasonPay',{game:gameName,type:getBetTypeLabel(bet.betType),m:bet.multiplier})
        });
        const finalBal = payRes.ok ? payRes.balanceAfter : store.getState().wallet.balance;
        const net = payout - bet.stake;
        showEconomyToast(
          t('bx.win',{name:escapeHtml(playerName),payout,net,bal:finalBal}),
          'win'
        );
      } else {
        const finalBal = store.getState().wallet.balance;
        showEconomyToast(
          t('bx.loss',{name:escapeHtml(playerName),stake:bet.stake,bal:finalBal}),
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
        t('bx.done',{icon:d >= 0 ? '🏆' : '💥',name:escapeHtml(playerName),game:gameName,d:sign+d,bal:normalRes.balanceAfter}),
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
  onLangChange(() => {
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

onLangChange(() => { document.getElementById('rm-bet-history-modal')?.remove(); });
