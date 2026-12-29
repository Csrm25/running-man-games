// Running Man Games 2.0 — Mandatory Onboarding, Variety-Show R Coin Betting & Auditable History
import { BET_MULTIPLIERS, DEFAULT_GAME_REWARDS, GAME_IDS, GAME_META } from './store.js?v=20261230b';
import { t, getLang, setLang, applyTranslations, onLangChange } from './i18n.js?v=20261230b';
import { openShareModal, captureGameSnapshot } from './share-card.js?v=20261230b';

const NAME_SETUP_KEY = 'rm_player_name_set_v1';
const PRESET_STAKES = [10, 25, 50, 100];
const fmtR = (n) => (Number(n) || 0).toLocaleString();

export function initFirstTimeNameSetup(store) {
  const modal = document.getElementById('welcome-name-modal');
  const form = document.getElementById('welcome-name-form');
  const input = document.getElementById('welcome-name-input');
  const errEl = document.getElementById('welcome-name-error');
  if (!modal || !form || !input) return;

  const langPills = Array.from(modal.querySelectorAll('.welcome-lang-pill[data-lang]'));
  let activeErrKey = '';

  const syncWelcomeLangPills = (activeLang) => {
    const cur = activeLang || getLang();
    langPills.forEach((btn) => {
      const isSelected = btn.dataset.lang === cur;
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.classList.toggle('is-active', isSelected);
    });
  };

  langPills.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLang = btn.dataset.lang;
      if (!nextLang) return;
      if (nextLang !== getLang()) {
        setLang(nextLang);
      } else {
        syncWelcomeLangPills(nextLang);
      }
    });
  });

  onLangChange((lang) => {
    syncWelcomeLangPills(lang);
    applyTranslations(modal);
    if (errEl && !errEl.hidden && activeErrKey) {
      errEl.textContent = activeErrKey === 'bx.nameEmpty'
        ? t('bx.nameEmpty')
        : `⚠️ ${t(activeErrKey)}`;
    }
  });

  syncWelcomeLangPills(getLang());
  applyTranslations(modal);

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
    window.__rmSyncModalOpenState?.();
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
      activeErrKey = 'bx.nameEmpty';
      if (errEl) {
        errEl.textContent = t('bx.nameEmpty');
        errEl.hidden = false;
      }
      input.focus();
      return;
    }

    const res = store.updateProfile({ name: raw });
    if (!res.ok) {
      activeErrKey = res.code === 'NAME_TAKEN' ? 'name.taken' : 'bx.nameInvalid';
      if (errEl) {
        errEl.textContent = `⚠️ ${res.error || t('bx.nameInvalid')}`;
        errEl.hidden = false;
      }
      return;
    }

    activeErrKey = '';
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
      prompted: false,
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
        window.__rmSyncModalOpenState?.();
      }
    });
    return modal;
  }

  let activeModalGameId = null;

  function ensureModeModal() {
    let modal = document.getElementById('rm-bet-mode-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'rm-bet-mode-modal';
    modal.className = 'hub-modal-backdrop';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="hub-modal" style="max-width:480px;">
        <div class="hub-modal-head">
          <div>
            <h2 id="rm-bet-modal-title"></h2>
            <p class="hub-sub" id="rm-bet-modal-sub"></p>
          </div>
          <button type="button" class="hub-close-btn" id="rm-bet-mode-close" aria-label="${t('bx.close')}">✕</button>
        </div>
        <div class="hub-modal-body" id="rm-bet-mode-body" style="padding:18px 20px;"></div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.id === 'rm-bet-mode-close') {
        if (activeModalGameId && gameStates[activeModalGameId]) {
          gameStates[activeModalGameId].prompted = true;
        }
        modal.hidden = true;
        modal.style.display = 'none';
        window.__rmSyncModalOpenState?.();
      }
    });
    return modal;
  }

  function renderModeModalBody(gameId) {
    const body = document.getElementById('rm-bet-mode-body');
    const titleEl = document.getElementById('rm-bet-modal-title');
    const subEl = document.getElementById('rm-bet-modal-sub');
    if (!body) return;
    const st = gameStates[gameId];
    const storeState = store.getState();
    const balance = storeState.wallet.balance;
    const rewards = store.getGameRewardConfig(gameId) || DEFAULT_GAME_REWARDS;
    const gameMeta = GAME_META[gameId] || { emoji: '🎮', name: gameId };
    const mult = getMultiplier(gameId, st.betType);
    const stakeNum = Math.max(0, Math.floor(Number(st.stake) || 0));
    const potentialPayout = Math.round(stakeNum * mult);
    const hasPending = Boolean(st.pendingBet && !st.pendingBet.settled);

    if (titleEl) titleEl.textContent = `${gameMeta.emoji} ${gameMeta.name}`;
    if (subEl) subEl.innerHTML = t('bet.balance', { n: `<strong>${fmtR(balance)}</strong>` });

    body.innerHTML = `
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:14px;">
        <button type="button" class="btn-3d ${st.mode === 'normal' ? 'btn-gold' : ''}" data-modal-action="choose-normal" ${hasPending ? 'disabled' : ''} style="padding:12px 10px; font-size:0.9rem;">
          ${t('bet.modeStandard')}
        </button>
        <button type="button" class="btn-3d ${st.mode === 'bet' ? 'btn-green' : ''}" data-modal-action="choose-bet" ${hasPending ? 'disabled' : ''} style="padding:12px 10px; font-size:0.9rem;">
          ${t('bet.modeBet')}
        </button>
      </div>
      ${
        st.mode === 'normal'
          ? `<div class="rm-bet-normal-info" style="margin-bottom:12px;">
              <span>${t('bet.standardInfo', { win: fmtR(rewards.normalWin), loss: fmtR(Math.abs(rewards.normalLoss)) })}</span>
            </div>
            <button type="button" class="btn-3d btn-gold" data-modal-action="start-normal" style="width:100%; padding:11px;">
              ${t('hh.onbGo')}
            </button>`
          : hasPending
          ? `<div class="rm-bet-locked rm-bet-confirmed-flash">
              <span>🔥 <strong>${getBetTypeLabel(st.pendingBet.betType)}</strong> ${t('bet.confirmedBtn', { n: fmtR(st.pendingBet.stake) })} (${st.pendingBet.multiplier}x)</span>
              <span>${t('bet.summary', { stake: fmtR(st.pendingBet.stake), payout: fmtR(Math.round(st.pendingBet.stake * st.pendingBet.multiplier)), net: fmtR(Math.round(st.pendingBet.stake * st.pendingBet.multiplier) - st.pendingBet.stake) })}</span>
              ${st.pendingBet.aiPot ? `<div class="rm-ai-pot-summary" style="margin-top:6px;padding:6px 10px;border-radius:10px;background:rgba(18,66,148,0.45);border:1px solid rgba(255,255,255,0.22);font-size:12px;color:rgba(255,255,255,0.92);">${formatAiPotSummary(st.pendingBet)}</div>` : ''}
              <button type="button" class="btn-3d btn-green" data-modal-action="continue-game" style="width:100%; padding:11px; margin-top:12px;">
                ${t('bet.continueGame')}
              </button>
            </div>`
          : `<div class="rm-bet-controls">
              ${balance < stakeNum ? `<div style="margin-bottom:8px;padding:6px 10px;border-radius:10px;background:rgba(239,68,68,0.2);border:1px solid rgba(255,107,107,0.55);color:#fecaca;font-size:12px;font-weight:700;">${t('bet.debtNotice', { tier: balance <= -3000 ? t('pd.tier.bankruptKing') : balance <= -1500 ? t('pd.tier.sbsSlave') : balance <= -500 ? t('pd.tier.topDebtor') : t('pd.tier.watchlist') })}</div>` : ''}
              <div class="rm-bet-presets">
                ${PRESET_STAKES.map(
                  (amt) =>
                    `<button type="button" class="rm-bet-chip mono-num ${stakeNum === amt ? 'is-active' : ''}" data-modal-action="preset" data-val="${amt}">${fmtR(amt)}</button>`
                ).join('')}
                <button type="button" class="rm-bet-chip rm-bet-allin mono-num ${stakeNum === balance && balance > 0 ? 'is-active' : ''}" data-modal-action="preset" data-val="${Math.max(1, balance)}" ${balance < 1 ? 'disabled' : ''}>${t('bet.allIn')}</button>
                <input type="number" class="rm-bet-custom mono-num" data-modal-action="custom" min="1" step="1" value="${stakeNum}" placeholder="${t('bet.customPlaceholder')}" aria-label="${t('bet.customPlaceholder')}" />
              </div>
              <div class="rm-bet-preview" style="margin-top:10px;">
                <span>${t('bet.summary', { stake: fmtR(stakeNum), payout: fmtR(potentialPayout), net: fmtR(Math.max(0, potentialPayout - stakeNum)) })}</span>
                <button type="button" class="btn-3d btn-green rm-bet-confirm-btn" data-modal-action="confirm">
                  ${balance < stakeNum ? t('bet.creditConfirmBtn', { n: fmtR(stakeNum) }) : `${t('bet.confirmBtn')} (${fmtR(stakeNum)})`}
                </button>
              </div>
            </div>`
      }
    `;

    body.onclick = (e) => {
      const btn = e.target.closest('[data-modal-action]');
      if (!btn) return;
      const act = btn.dataset.modalAction;
      if (act === 'choose-normal') {
        st.mode = 'normal';
        renderModeModalBody(gameId);
      } else if (act === 'choose-bet') {
        st.mode = 'bet';
        renderModeModalBody(gameId);
      } else if (act === 'start-normal' || act === 'continue-game') {
        if (act === 'start-normal') st.mode = 'normal';
        st.prompted = true;
        renderGamePanel(gameId);
        const modal = document.getElementById('rm-bet-mode-modal');
        if (modal) { modal.hidden = true; modal.style.display = 'none'; }
        window.__rmSyncModalOpenState?.();
        triggerGameStart(gameId);
      } else if (act === 'preset') {
        st.stake = Math.max(1, Math.floor(Number(btn.dataset.val) || 0));
        renderModeModalBody(gameId);
      } else if (act === 'confirm') {
        st.prompted = true;
        confirmBet(gameId);
        const modal = document.getElementById('rm-bet-mode-modal');
        if (modal && st.pendingBet) {
          modal.hidden = true; modal.style.display = 'none';
          window.__rmSyncModalOpenState?.();
          triggerGameStart(gameId);
        }
      }
    };
    body.oninput = (e) => {
      if (e.target?.dataset?.modalAction === 'custom') {
        st.stake = Math.max(0, Math.floor(Number(e.target.value) || 0));
        const b = store.getState().wallet.balance;
        const sn = st.stake;
        const m = getMultiplier(gameId, st.betType);
        const p = Math.round(sn * m);
        const pv = body.querySelector('.rm-bet-preview');
        if (pv) {
          const sp = pv.querySelector('span');
          if (sp) sp.innerHTML = t('bet.summary', { stake: fmtR(sn), payout: fmtR(p), net: fmtR(Math.max(0, p - sn)) });
          const cBtn = pv.querySelector('[data-modal-action="confirm"]');
          if (cBtn) {
            const valid = Number.isSafeInteger(sn) && sn >= 1;
            cBtn.disabled = !valid;
            cBtn.textContent = valid
              ? (b < sn ? t('bet.creditConfirmBtn', { n: fmtR(sn) }) : `${t('bet.confirmBtn')} (${fmtR(sn)})`)
              : t('bx.invalidAmt');
          }
        }
      }
    };
  }

  function triggerGameStart(gameId) {
    const startMap = {
      pirate: 'pirate-new-btn',
      bokbulbok: 'bbb-reset-eggs-btn',
      ddakji: 'ddakji-reset-btn',
      mouse: 'mouse-start-btn',
      nametag: 'nt-start-btn',
      tugofwar: 'tug-start-btn',
      watergun: 'wg-start-btn',
      dart: 'dart-start-btn',
      nunchi: 'nunchi-start-btn',
      chamchamcham: 'cham-start-btn',
      flyingchair: 'fc-start-btn',
      waterbomb: 'wb-start-btn',
    };
    const btnId = startMap[gameId];
    if (btnId) {
      const btn = document.getElementById(btnId);
      if (btn && !btn.disabled && !btn.hidden) btn.click();
    }
  }

  function closeTransientOverlays() {
    const modeModal = document.getElementById('rm-bet-mode-modal');
    if (modeModal) { modeModal.hidden = true; modeModal.style.display = 'none'; }
    const histModal = document.getElementById('rm-bet-history-modal');
    if (histModal) { histModal.hidden = true; histModal.style.display = 'none'; }
    document.getElementById('rm-share-popout')?.remove();
    const pop = document.querySelector('.rm-header-popover');
    if (pop) pop.hidden = true;
    const gear = document.getElementById('btn-settings-sheet');
    if (gear) gear.setAttribute('aria-expanded', 'false');
    window.__rmSyncModalOpenState?.();
  }
  window.__rmCloseTransientOverlays = closeTransientOverlays;

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const modeModal = document.getElementById('rm-bet-mode-modal');
    const histModal = document.getElementById('rm-bet-history-modal');
    let closed = false;
    if (modeModal && !modeModal.hidden && modeModal.style.display !== 'none') {
      if (activeModalGameId && gameStates[activeModalGameId]) gameStates[activeModalGameId].prompted = true;
      modeModal.hidden = true; modeModal.style.display = 'none';
      closed = true;
    }
    if (histModal && !histModal.hidden && histModal.style.display !== 'none') {
      histModal.hidden = true; histModal.style.display = 'none';
      closed = true;
    }
    if (closed) window.__rmSyncModalOpenState?.();
  });

  function openModeModal(gameId, onlyIfUnprompted = false) {
    if (!gameStates[gameId]) return;
    if (onlyIfUnprompted && (gameStates[gameId].prompted || gameStates[gameId].pendingBet)) return;
    // Don't overlap with mandatory onboarding modal or any open full-page modal
    const welcome = document.getElementById('welcome-name-modal');
    if (welcome && !welcome.hidden && welcome.style.display !== 'none') return;
    const hasOpenModal = Array.from(document.querySelectorAll('.hub-modal-backdrop')).some(
      (m) => !m.hidden && m.style.display !== 'none' && m.id !== 'rm-bet-mode-modal'
    );
    if (hasOpenModal) return;
    const pop = document.querySelector('.rm-header-popover');
    if (pop) pop.hidden = true;
    const gear = document.getElementById('btn-settings-sheet');
    if (gear) gear.setAttribute('aria-expanded', 'false');
    activeModalGameId = gameId;
    const modal = ensureModeModal();
    renderModeModalBody(gameId);
    modal.hidden = false;
    modal.style.display = 'flex';
    window.__rmSyncModalOpenState?.();
  }

  function openBetHistory() {
    closeTransientOverlays();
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
        <div><span>${t('bx.totStake')}</span><strong class="mono-num">${t('bx.coins',{n:fmtR(totalStaked)})}</strong></div>
        <div><span>${t('bx.totWon')}</span><strong class="mono-num" style="color:#4ade80;">+${t('bx.coins',{n:fmtR(totalWon)})}</strong></div>
        <div><span>${t('bx.net')}</span><strong class="mono-num" style="color:${net >= 0 ? '#4ade80' : '#f87171'};">${net >= 0 ? '+' : ''}${t('bx.coins',{n:fmtR(net)})}</strong></div>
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
                <div class="mono-num" style="font-weight:700; color:${isWin ? '#4ade80' : '#f87171'};">${sign}${fmtR(tx.appliedDelta)} ${t('bx.coinWord')}</div>
                <div class="mono-num" style="font-size:0.72rem; color:#94a3b8;">${t('bx.bal',{n:fmtR(tx.balanceAfter)})}</div>
              </div>
            </div>`;
          })
          .join('')}</div>`
      : `<div style="text-align:center; padding:28px; color:#94a3b8;">${t('bx.empty')}</div>`;

    if (body) body.innerHTML = summaryHtml + listHtml;
    modal.hidden = false;
    modal.style.display = 'flex';
    window.__rmSyncModalOpenState?.();
  }

  function renderGamePanel(gameId) {
    const host = document.getElementById(`rm-bet-host-${gameId}`);
    if (!host) return;
    const st = gameStates[gameId];
    const storeState = store.getState();
    const balance = storeState.wallet.balance;
    const hasPending = Boolean(st.pendingBet && !st.pendingBet.settled);

    host.innerHTML = `
      <div class="rm-bet-panel" data-game-id="${gameId}">
        <div class="rm-bet-mode-toggle" style="display:flex; gap:6px; flex-wrap:nowrap;">
          <button type="button" class="rm-bet-hist-btn" data-action="open-mode">${t('bet.modeBet')} / ${t('bet.modeStandard')}</button>
          <button type="button" class="rm-bet-hist-btn" data-action="share" style="padding:7px 14px; font-size:0.9rem; font-weight:800; background:linear-gradient(135deg,#f59e0b,#d97706); color:#fff; border:none;">${t('share.btn')}</button>
          <button type="button" class="rm-bet-hist-btn" data-action="history">${t('bet.historyBtn')}</button>
        </div>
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
        const header = section.querySelector('.panel-topbar, .panel-header');
        if (header) {
          let rightCol = header.querySelector('.panel-right-col');
          if (!rightCol) {
            const toolbar = header.querySelector('.toolbar-group, .panel-controls');
            if (toolbar) {
              rightCol = document.createElement('div');
              rightCol.className = 'panel-right-col';
              toolbar.parentNode.insertBefore(rightCol, toolbar);
              rightCol.appendChild(toolbar);
            } else {
              rightCol = header;
            }
          }
          rightCol.appendChild(host);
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
        } else if (action === 'open-mode') {
          openModeModal(gameId, false);
        } else if (action === 'share') {
          const payload = (st.lastResult && st.lastResult.gameId === gameId)
            ? st.lastResult
            : { gameId, empty: true };
          openShareModal(payload);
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
            if (strongs[0]) strongs[0].textContent = `+${t('bx.coins',{n:fmtR(payout)})}`;
            if (strongs[1]) strongs[1].textContent = `-${t('bx.coins',{n:fmtR(stakeNum)})}`;
            const cBtn = preview.querySelector('[data-action="confirm"]');
            if (cBtn) {
              const valid = Number.isSafeInteger(stakeNum) && stakeNum >= 1;
              cBtn.disabled = !valid;
              cBtn.textContent = valid ? t('bx.confirm',{n:fmtR(stakeNum)}) : t('bx.invalidAmt');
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
    const stake = Math.floor(Number(st.stake) || 0);
    if (!Number.isSafeInteger(stake) || stake < 1) {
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

    const aiBets = generateAiBets();
    const aiPot = aiBets.reduce((sum, b) => sum + b.stake, 0);
    st.pendingBet = {
      betId,
      gameId,
      stake,
      betType: st.betType,
      multiplier: mult,
      settled: false,
      aiBets,
      aiPot
    };
    savePendingBets();
    renderGamePanel(gameId);
    const potText = formatAiPotSummary(st.pendingBet);
    showEconomyToast(
      `${t('bx.locked',{name:escapeHtml(store.getState().profile.name),stake:fmtR(stake),type:getBetTypeLabel(st.betType)})} · ${potText}`,
      'info'
    );
  }

  const AI_BETTORS = [
    { get name() { return t('member.sukjin'); }, min: 10, max: 20 },
    { get name() { return t('member.jongkook'); }, min: 40, max: 80 },
    { get name() { return t('member.haha'); }, min: 40, max: 80 },
    { get name() { return t('member.kwangsoo'); }, min: 20, max: 100 }
  ];

  function generateAiBets() {
    const shuffled = AI_BETTORS.slice().sort(() => Math.random() - 0.5);
    const count = 2 + Math.floor(Math.random() * 2); // 2-3 RM members join each pot
    return shuffled.slice(0, count).map((m) => ({
      name: m.name,
      stake: Math.round((m.min + Math.random() * (m.max - m.min)) / 5) * 5
    }));
  }

  function formatAiPotSummary(bet) {
    if (!bet || !Array.isArray(bet.aiBets) || !bet.aiBets.length) return '';
    const totalPot = (Number(bet.stake) || 0) + (Number(bet.aiPot) || 0);
    const parts = bet.aiBets.map((b) => `${b.name} ${fmtR(b.stake)}`);
    parts.push(`${t('p1.you')} ${fmtR(bet.stake)}`);
    return t('bet.aiPotLine', { total: fmtR(totalPot), parts: parts.join(' / ') });
  }

  function showSharePopout(payload) {
    if (!payload) return;
    document.getElementById('rm-share-popout')?.remove();
    const wrap = document.createElement('div');
    wrap.id = 'rm-share-popout';
    wrap.style.cssText = 'position:fixed; bottom:max(20px, env(safe-area-inset-bottom, 20px)); right:max(20px, env(safe-area-inset-right, 20px)); z-index:1150; display:flex; align-items:center; flex-wrap:wrap; justify-content:flex-end; gap:8px; max-width:calc(100vw - 24px); background:rgba(18, 66, 148, 0.80); -webkit-backdrop-filter:blur(20px); backdrop-filter:blur(20px); border:1px solid rgba(255,255,255,0.28); border-radius:16px; padding:10px 12px; box-shadow:inset 0 1px 0 rgba(255,255,255,0.35), 0 12px 32px rgba(4,18,52,0.45);';
    wrap.innerHTML = `<button type="button" class="btn-3d btn-green" data-popout="rematch" style="padding:7px 12px; font-size:0.86rem; font-weight:800;">${t('nav.rematch')}</button><button type="button" class="btn-3d" data-popout="next" style="padding:7px 12px; font-size:0.86rem; font-weight:800;">${t('nav.nextGame')}</button><button type="button" class="btn-3d btn-gold" data-popout="share" style="padding:7px 12px; font-size:0.86rem; font-weight:800;">${t('share.btn')}</button><button type="button" data-popout="close" aria-label="${t('bx.close')}" style="background:transparent; border:none; color:#cbd5e1; font-size:1rem; cursor:pointer; padding:2px 6px;">✕</button>`;
    const rematchBtn = wrap.querySelector('[data-popout="rematch"]');
    const nextBtn = wrap.querySelector('[data-popout="next"]');
    const shareBtn = wrap.querySelector('[data-popout="share"]');
    const closeBtn = wrap.querySelector('[data-popout="close"]');
    if (rematchBtn) rematchBtn.onclick = () => { wrap.remove(); triggerGameStart(payload.gameId); };
    if (nextBtn) nextBtn.onclick = () => { wrap.remove(); window.__rmGoNextGame?.(payload.gameId); };
    if (shareBtn) shareBtn.onclick = () => { wrap.remove(); openShareModal(payload); };
    if (closeBtn) closeBtn.onclick = () => wrap.remove();
    document.body.appendChild(wrap);
    setTimeout(() => wrap.remove(), 11000);
  }

  function settleGameOutcome(gameId, outcome, normalRes) {
    const st = gameStates[gameId];
    const prof = store.getState().profile;
    const playerName = prof.name || t('bx.defaultName');
    const playerAvatar = prof.avatar || '🏃';
    const gameName = GAME_META[gameId]?.name || gameId;

    if (st && st.pendingBet && !st.pendingBet.settled) {
      const bet = st.pendingBet;
      bet.settled = true;

      if (outcome === 'win') {
        st.lossStreak = 0;
        const aiPot = Number(bet.aiPot) || 0;
        const payout = Math.round(bet.stake * bet.multiplier) + aiPot;
        const payRes = store.applyTransaction({
          txKey: `${bet.betId}_payout`,
          type: 'bet_payout',
          gameId,
          delta: payout,
          reason: t('bx.reasonPay',{game:gameName,type:getBetTypeLabel(bet.betType),m:bet.multiplier}) + (aiPot > 0 ? t('bet.aiPotPay', { n: fmtR(aiPot) }) : '')
        });
        const finalBal = payRes.ok ? payRes.balanceAfter : store.getState().wallet.balance;
        const net = payout - bet.stake;
        showEconomyToast(
          t('bx.win',{name:escapeHtml(playerName),payout:fmtR(payout),net:fmtR(net),bal:fmtR(finalBal)}) + (aiPot > 0 ? t('bet.aiPotWin', { n: fmtR(aiPot) }) : ''),
          'win'
        );
      } else {
        st.lossStreak = (Number(st.lossStreak) || 0) + 1;
        const mult = gameId === 'pirate' ? 2 : 1.5;
        const totalLoss = Math.round(bet.stake * mult);
        const extraPenalty = Math.max(0, totalLoss - bet.stake);
        if (extraPenalty > 0) {
          store.applyTransaction({
            txKey: `${bet.betId}_extra_loss`,
            type: 'adjustment',
            gameId,
            delta: -extraPenalty,
            reason: gameId === 'pirate'
              ? t('bet.pirateExtraLoss', { n: fmtR(extraPenalty) })
              : t('bet.stdExtraLoss', { n: fmtR(extraPenalty) })
          });
        }
        let taxNote = '';
        if (st.lossStreak >= 2) {
          store.applyTransaction({
            txKey: `${bet.betId}_tax_${st.lossStreak}`,
            type: 'adjustment',
            gameId,
            delta: -10,
            reason: t('bet.unluckyTax', { n: st.lossStreak })
          });
          taxNote = t('bet.taxNote', { n: 10 });
        }
        const finalBal = store.getState().wallet.balance;
        showEconomyToast(
          `${t('bx.loss',{name:escapeHtml(playerName),stake:fmtR(totalLoss),bal:fmtR(finalBal)})}${taxNote}`,
          'loss'
        );
      }

      const lossTotal = outcome === 'win' ? 0 : Math.round(bet.stake * (gameId === 'pirate' ? 2 : 1.5)) + ((Number(st.lossStreak) || 0) >= 2 ? 10 : 0);
      const delta = outcome === 'win' ? (Math.round(bet.stake * bet.multiplier) - bet.stake) : -lossTotal;
      st.lastResult = { gameId, won: outcome === 'win', delta, balance: store.getState().wallet.balance, playerName, avatar: playerAvatar, detail: getBetTypeLabel(bet.betType), dateStr: new Date().toLocaleDateString(), snapshot: captureGameSnapshot(gameId) };
      showSharePopout(st.lastResult);
      st.pendingBet = null;
      savePendingBets();
      renderGamePanel(gameId);
      return;
    }

    if (normalRes && normalRes.ok && !normalRes.duplicate) {
      let extraTax = 0;
      if (st) {
        if (outcome === 'win') {
          st.lossStreak = 0;
        } else {
          st.lossStreak = (Number(st.lossStreak) || 0) + 1;
          if (st.lossStreak >= 2) {
            store.applyTransaction({
              txKey: `tax_${gameId}_${Date.now()}`,
              type: 'adjustment',
              gameId,
              delta: -10,
              reason: t('bet.unluckyTax', { n: st.lossStreak })
            });
            extraTax = 10;
          }
        }
      }
      const d = (normalRes.appliedDelta || 0) - extraTax;
      const finalBal = store.getState().wallet.balance;
      if (st) { st.lastResult = { gameId, won: outcome === 'win', delta: d, balance: finalBal, playerName, avatar: playerAvatar, detail: normalRes.record?.detail || '', dateStr: new Date().toLocaleDateString(), snapshot: captureGameSnapshot(gameId) }; showSharePopout(st.lastResult); }
      const sign = d >= 0 ? '+' : '';
      const taxNote = extraTax > 0 ? t('bet.taxNote', { n: 10 }) : '';
      showEconomyToast(
        `${t('bx.done',{icon:d >= 0 ? '🏆' : '💥',name:escapeHtml(playerName),game:gameName,d:sign+fmtR(d),bal:fmtR(finalBal)})}${taxNote}`,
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


  const PENDING_BETS_KEY = 'rm_pending_bets_v1';
  function savePendingBets() {
    try {
      const map = {};
      for (const id of GAME_IDS) {
        if (gameStates[id]?.pendingBet && !gameStates[id].pendingBet.settled) {
          map[id] = gameStates[id].pendingBet;
        }
      }
      localStorage.setItem(PENDING_BETS_KEY, JSON.stringify(map));
    } catch {}
  }
  function refundInterruptedBets() {
    try {
      const raw = localStorage.getItem(PENDING_BETS_KEY);
      if (!raw) return;
      const map = JSON.parse(raw);
      if (map && typeof map === 'object') {
        for (const [id, bet] of Object.entries(map)) {
          if (bet && !bet.settled && Number(bet.stake) > 0 && bet.betId) {
            const gameName = GAME_META[id]?.name || id;
            store.applyTransaction({
              txKey: `${bet.betId}_refund`,
              type: 'adjustment',
              gameId: id,
              delta: Math.floor(Number(bet.stake)),
              reason: t('bet.refundReason', { game: gameName })
            });
          }
        }
      }
      localStorage.removeItem(PENDING_BETS_KEY);
    } catch {}
  }
  refundInterruptedBets();

  mountAllPanels();

  return {
    renderAllPanels,
    settleGameOutcome,
    openBetHistory,
    openModeModal,
    getPendingBet: (gameId) => gameStates[gameId]?.pendingBet || null
  };
}

onLangChange(() => { document.getElementById('rm-bet-history-modal')?.remove(); });
