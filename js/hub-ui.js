import { t, onLangChange } from './i18n.js?v=20261230j';
// Running Man Games — Header Wallet/Streak/Daily Controls & Player Hub Modal UI

import { sound } from './audio.js?v=20261230j';
import {
  AVATAR_CHOICES,
  GAME_IDS,
  GAME_META,
  REWARD_TIERS,
  TIER_LABELS,
  getLocalDateKey
} from './store.js?v=20261230j';

const TX_TYPE_LABELS = {
  get game() { return t('tx.game'); },
  get daily_login() { return t('tx.daily_login'); },
  get migration() { return t('tx.migration'); },
  get adjustment() { return t('tx.adjustment'); }
};

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return String(iso);
  return d.toLocaleString('zh-HK', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
}

function formatSignedCoins(n) {
  if (n > 0) return `+${n}`;
  return String(n);
}

export function initHubUI(store, { showVarietyCaption }) {
  // Header elements
  const coinBtn = document.getElementById('btn-wallet-hub');
  const coinEl = document.getElementById('r-coin-count');
  const streakBadgeEl = document.getElementById('header-streak-badge');
  const dailyBtn = document.getElementById('btn-daily-login');
  const openHubBtn = document.getElementById('btn-open-hub');

  // Modal & tab elements
  const modal = document.getElementById('rm-hub-modal');
  const closeBtn = document.getElementById('btn-hub-close');
  const tabBtns = document.querySelectorAll('[data-hub-tab]');
  const tabPanes = document.querySelectorAll('[data-hub-pane]');

  // Overview pane
  const profileForm = document.getElementById('hub-profile-form');
  const profileNameInput = document.getElementById('hub-profile-name');
  const avatarGroup = document.getElementById('hub-avatar-group');
  const profileMsg = document.getElementById('hub-profile-msg');
  const kpiGrid = document.getElementById('hub-kpi-grid');
  const statsTbody = document.getElementById('hub-stats-tbody');

  // Rewards pane
  const rewardsForm = document.getElementById('hub-rewards-form');
  const dailyRewardInput = document.getElementById('hub-daily-reward-input');
  const rewardsTbody = document.getElementById('hub-rewards-tbody');
  const rewardsResetBtn = document.getElementById('hub-rewards-reset-btn');
  const rewardsMsg = document.getElementById('hub-rewards-msg');

  // Records pane
  const recordsFilter = document.getElementById('hub-records-filter');
  const recordsCountLabel = document.getElementById('hub-records-count');
  const recordsList = document.getElementById('hub-records-list');

  // Transactions pane
  const txCountLabel = document.getElementById('hub-tx-count');
  const txList = document.getElementById('hub-tx-list');

  // Backup pane
  const exportDownloadBtn = document.getElementById('hub-export-download-btn');
  const exportCopyBtn = document.getElementById('hub-export-copy-btn');
  const importFileInput = document.getElementById('hub-import-file');
  const importTextarea = document.getElementById('hub-import-textarea');
  const importBtn = document.getElementById('hub-import-btn');
  const resetAllBtn = document.getElementById('hub-reset-all-btn');
  const backupMsg = document.getElementById('hub-backup-msg');

  let activeHubTab = 'overview';
  let selectedAvatar = store.getState().profile.avatar || '🏃';
  let lastBalance = store.getState().wallet.balance;
  let resetConfirmArm = false;
  let resetConfirmTimer = null;

  function setBannerMsg(el, text, kind = 'info') {
    if (!el) return;
    el.textContent = text;
    el.dataset.kind = kind;
    el.hidden = !text;
  }

  function animateCoinPulse() {
    if (!coinEl || !coinEl.animate) return;
    coinEl.animate(
      [
        { transform: 'scale(1)', color: '#ffffff' },
        { transform: 'scale(1.35)', color: '#ffd026' },
        { transform: 'scale(1)', color: '#ffffff' }
      ],
      { duration: 340, easing: 'ease-out' }
    );
  }

  function renderHeader(state) {
    if (coinEl) {
      coinEl.textContent = (Number(state.wallet.balance) || 0).toLocaleString();
      if (state.wallet.balance !== lastBalance) {
        animateCoinPulse();
        lastBalance = state.wallet.balance;
      }
    }

    if (streakBadgeEl) {
      const cur = state.streaks.currentWinStreak;
      const best = state.streaks.bestWinStreak;
      streakBadgeEl.textContent = t('hx.streakBadge',{n:cur});
      streakBadgeEl.title = t('hx.streakTitle',{cur,best});
      streakBadgeEl.dataset.hot = cur > 0 ? 'true' : 'false';
    }

    if (dailyBtn) {
      const canClaim = store.canClaimDailyLogin();
      if (canClaim) {
        dailyBtn.disabled = false;
        dailyBtn.textContent = t('hx.dailyBtn',{n:state.rewards.dailyLogin});
        dailyBtn.setAttribute('aria-pressed', 'true');
        dailyBtn.title = t('hx.dailyTip');
      } else {
        dailyBtn.disabled = true;
        dailyBtn.textContent = t('hx.dailyDone',{n:state.dailyLogin.consecutiveDays});
        dailyBtn.setAttribute('aria-pressed', 'false');
        dailyBtn.title = t('hx.dailyDoneTip',{date:state.dailyLogin.lastClaimDate || ''});
      }
    }

    if (openHubBtn) {
      openHubBtn.textContent = t('hx.hubBtn',{avatar:state.profile.avatar,name:state.profile.name});
    }
  }

  function renderAvatarChoices(activeAvatar) {
    if (!avatarGroup) return;
    avatarGroup.innerHTML = '';
    AVATAR_CHOICES.forEach((emo) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hub-avatar-btn';
      btn.textContent = emo;
      btn.setAttribute('aria-checked', String(emo === activeAvatar));
      btn.addEventListener('click', () => {
        selectedAvatar = emo;
        renderAvatarChoices(emo);
      });
      avatarGroup.appendChild(btn);
    });
  }

  function renderOverview(state) {
    if (profileNameInput && document.activeElement !== profileNameInput) {
      profileNameInput.value = state.profile.name;
    }
    selectedAvatar = state.profile.avatar;
    renderAvatarChoices(selectedAvatar);

    if (kpiGrid) {
      kpiGrid.innerHTML = '';
      const winRate =
        state.stats.totalPlayed > 0
          ? `${Math.round((state.stats.totalWins / state.stats.totalPlayed) * 100)}%`
          : '0%';
      const canDaily = store.canClaimDailyLogin();
      const bal = Number(state.wallet.balance) || 0;
      const pdDebt = Number(state.wallet.pdDebt) || 0;
      const isDebtSlave = bal < 0 || pdDebt >= 100;
      if (coinEl) {
        coinEl.classList.toggle('is-negative', bal < 0);
        coinEl.closest('.rcoin-badge')?.classList.toggle('is-negative', bal < 0);
      }
      const cards = [
        {
          label: isDebtSlave ? t('pd.slave', { n: (Number(pdDebt) || 0).toLocaleString() }) : t('hx.kpiBal'),
          value: t('hx.coins',{n:(Number(bal) || 0).toLocaleString()}),
          sub: pdDebt > 0 ? t('pd.debt', { n: (Number(pdDebt) || 0).toLocaleString() }) : (bal < 0 ? t('pd.title') : t('hx.floor')),
          neg: bal < 0
        },
        {
          label: t('hx.kpiStreak'),
          value: t('hx.wins',{n:state.streaks.currentWinStreak}),
          sub: t('hx.bestRec',{n:state.streaks.bestWinStreak})
        },
        {
          label: t('hx.kpiRate'),
          value: winRate,
          sub: t('hx.wl',{w:state.stats.totalWins,l:state.stats.totalLosses,p:state.stats.totalPlayed})
        },
        {
          label: t('hx.kpiNet'),
          value: `+${(Number(state.wallet.totalEarned) || 0).toLocaleString()} / -${(Number(state.wallet.totalSpent) || 0).toLocaleString()}`,
          sub: t('hx.dailyStat',{n:state.dailyLogin.totalClaims,d:state.dailyLogin.consecutiveDays})
        }
      ];

      cards.forEach((c) => {
        const div = document.createElement('div');
        div.className = 'hub-kpi-card';
        const lbl = document.createElement('div');
        lbl.className = 'hub-kpi-label';
        lbl.textContent = c.label;
        const val = document.createElement('div');
        val.className = `hub-kpi-value mono-num${c.neg ? ' is-negative' : ''}`;
        val.textContent = c.value;
        const sub = document.createElement('div');
        sub.className = 'hub-kpi-sub';
        sub.textContent = c.sub;
        div.appendChild(lbl);
        div.appendChild(val);
        div.appendChild(sub);
        kpiGrid.appendChild(div);
      });

      const pdCard = document.getElementById('hub-pd-loan-card');
      if (pdCard) {
        pdCard.innerHTML = '';
        const tierTitle = bal <= -3000 ? t('pd.tier.bankruptKing')
          : bal <= -1500 ? t('pd.tier.sbsSlave')
          : bal <= -500 ? t('pd.tier.topDebtor')
          : (bal < 0 || pdDebt > 0 ? t('pd.tier.watchlist') : '');
        const head = document.createElement('div');
        head.className = 'pd-loan-head';
        const hTitle = document.createElement('span');
        hTitle.className = 'pd-loan-title';
        hTitle.textContent = tierTitle ? `${t('pd.title')} · ${tierTitle}` : t('pd.title');
        const debtPill = document.createElement('span');
        debtPill.className = `pd-debt-badge${bal < 0 || pdDebt >= 100 ? ' is-slave' : ''}`;
        debtPill.textContent = isDebtSlave
          ? t('pd.slave', { n: pdDebt })
          : t('pd.debt', { n: pdDebt });
        head.appendChild(hTitle);
        head.appendChild(debtPill);

        const quote = document.createElement('p');
        quote.className = 'pd-loan-quote';
        quote.textContent = t('pd.quote');

        const statsEl = document.createElement('p');
        statsEl.className = 'pd-loan-quote';
        statsEl.style.opacity = '0.85';
        statsEl.textContent = t('pd.statsLine', {
          borrowed: Number(state.wallet.pdTotalBorrowed) || 0,
          repaid: Number(state.wallet.pdTotalRepaid) || 0,
          count: Number(state.wallet.pdLoanCount) || 0
        });

        const actions = document.createElement('div');
        actions.className = 'pd-loan-actions';

        [
          { amt: 100, key: 'pd.pkg.rescue' },
          { amt: 300, key: 'pd.pkg.comeback' },
          { amt: 500, key: 'pd.pkg.contract' }
        ].forEach(({ amt, key }) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pd-loan-btn';
          btn.textContent = t(key);
          btn.addEventListener('click', () => {
            const res = store.borrowFromPD(amt);
            if (res.ok) {
              const msg = amt === 500 ? t('pd.pkg.contractStamp') : `${t('pd.title')} +${amt} R`;
              opts?.showVarietyCaption?.(msg, 'danger');
            }
          });
          actions.appendChild(btn);
        });

        if (pdDebt > 0 && bal >= pdDebt) {
          const repayBtn = document.createElement('button');
          repayBtn.type = 'button';
          repayBtn.className = 'pd-loan-btn is-repay';
          repayBtn.textContent = `${t('pd.escapeTitle')} · ${t('pd.repayBtn', { n: pdDebt })}`;
          repayBtn.addEventListener('click', () => {
            const res = store.repayPDDebt();
            if (res.ok) {
              opts?.showVarietyCaption?.(t('pd.repaidToast'), 'win');
            }
          });
          actions.appendChild(repayBtn);
        }

        const rateRow = document.createElement('div');
        rateRow.className = 'pd-loan-actions';
        rateRow.style.marginTop = '8px';
        const rateLabel = document.createElement('span');
        rateLabel.style.fontSize = '12px';
        rateLabel.style.opacity = '0.85';
        rateLabel.textContent = t('pd.autoRepayLabel');
        rateRow.appendChild(rateLabel);
        const curRate = typeof state.wallet.pdAutoRepayRate === 'number' ? state.wallet.pdAutoRepayRate : 0.5;
        [
          { v: 0, label: t('pd.autoRepayOff') },
          { v: 0.5, label: '50%' },
          { v: 1, label: '100%' }
        ].forEach(({ v, label }) => {
          const rb = document.createElement('button');
          rb.type = 'button';
          rb.className = `pd-loan-btn${curRate === v ? ' is-repay' : ''}`;
          rb.textContent = label;
          rb.addEventListener('click', () => store.setPDAutoRepayRate?.(v));
          rateRow.appendChild(rb);
        });

        pdCard.appendChild(head);
        pdCard.appendChild(quote);
        pdCard.appendChild(statsEl);
        pdCard.appendChild(actions);
        pdCard.appendChild(rateRow);
      }

      // Quick Daily Login action banner inside KPI grid if claimable
      if (canDaily) {
        const banner = document.createElement('div');
        banner.className = 'hub-daily-callouts';
        const txt = document.createElement('span');
        txt.textContent = t('hx.dailyPrompt',{n:state.rewards.dailyLogin});
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-3d btn-gold';
        btn.style.padding = '7px 14px';
        btn.style.fontSize = '0.82rem';
        btn.textContent = t('hx.claimNow',{n:state.rewards.dailyLogin});
        btn.addEventListener('click', handleDailyClaim);
        banner.append(txt, btn);
        kpiGrid.appendChild(banner);
      }
    }

    if (statsTbody) {
      statsTbody.innerHTML = '';
      GAME_IDS.forEach((id) => {
        const meta = GAME_META[id];
        const gs = state.stats.byGame[id];
        const wr = gs.played > 0 ? `${Math.round((gs.wins / gs.played) * 100)}%` : '—';
        const tr = document.createElement('tr');

        const tdGame = document.createElement('td');
        tdGame.textContent = `${meta.emoji} ${meta.name}`;

        const tdPlayed = document.createElement('td');
        tdPlayed.className = 'mono-num';
        tdPlayed.textContent = String(gs.played);

        const tdWL = document.createElement('td');
        tdWL.className = 'mono-num';
        tdWL.textContent = `${gs.wins} / ${gs.losses}`;

        const tdRate = document.createElement('td');
        tdRate.className = 'mono-num';
        tdRate.textContent = wr;

        const tdStreak = document.createElement('td');
        tdStreak.className = 'mono-num';
        tdStreak.textContent = `${gs.currentStreak} / ${gs.bestStreak}`;

        const tdNet = document.createElement('td');
        tdNet.className = `mono-num ${gs.netCoins > 0 ? 'text-win' : gs.netCoins < 0 ? 'text-loss' : ''}`;
        tdNet.textContent = formatSignedCoins(gs.netCoins);

        tr.append(tdGame, tdPlayed, tdWL, tdRate, tdStreak, tdNet);
        statsTbody.appendChild(tr);
      });
    }
  }

  function renderRewards(state) {
    if (dailyRewardInput) {
      dailyRewardInput.value = String(state.rewards.dailyLogin);
    }
    if (!rewardsTbody) return;
    rewardsTbody.innerHTML = '';

    GAME_IDS.forEach((gameId) => {
      const meta = GAME_META[gameId];
      const cfg = state.rewards.games[gameId];
      const tr = document.createElement('tr');

      const tdName = document.createElement('td');
      tdName.textContent = `${meta.emoji} ${meta.name}`;
      tr.appendChild(tdName);

      REWARD_TIERS.forEach((tier) => {
        const td = document.createElement('td');
        const input = document.createElement('input');
        input.type = 'number';
        input.step = '1';
        input.className = 'studio-input hub-num-input mono-num';
        input.dataset.gameId = gameId;
        input.dataset.tier = tier;
        input.setAttribute('aria-label', `${meta.name} ${TIER_LABELS[tier]}`);
        if (tier.endsWith('Win')) {
          input.min = '0';
          input.max = '100000';
        } else {
          input.min = '-100000';
          input.max = '0';
        }
        input.value = String(cfg[tier]);
        td.appendChild(input);
        tr.appendChild(td);
      });

      rewardsTbody.appendChild(tr);
    });
  }

  function renderRecords(state) {
    const filterVal = recordsFilter ? recordsFilter.value : 'all';
    const filtered =
      filterVal === 'all'
        ? state.records
        : state.records.filter((r) => r.gameId === filterVal);

    if (recordsCountLabel) {
      recordsCountLabel.textContent = t('hx.recCount',{a:filtered.length,b:state.records.length});
    }
    if (!recordsList) return;
    recordsList.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'hub-empty';
      empty.textContent = t('hx.noRecords');
      recordsList.appendChild(empty);
      return;
    }

    filtered.forEach((rec) => {
      const meta = GAME_META[rec.gameId] || { emoji: '🎮', name: rec.gameId };
      const row = document.createElement('div');
      row.className = 'hub-log-row';

      const left = document.createElement('div');
      left.className = 'hub-log-main';

      const topLine = document.createElement('div');
      topLine.className = 'hub-log-title';

      const outcomeBadge = document.createElement('span');
      outcomeBadge.className = `hub-pill ${rec.outcome === 'win' ? 'win' : 'loss'}`;
      outcomeBadge.textContent = rec.outcome === 'win' ? t('hx.win') : t('hx.loss');

      const tierBadge = document.createElement('span');
      tierBadge.className = 'hub-pill neutral';
      tierBadge.textContent = TIER_LABELS[rec.tier] || rec.tier;

      const gameLabel = document.createElement('strong');
      gameLabel.textContent = `${meta.emoji} ${meta.name}`;

      topLine.append(outcomeBadge, tierBadge, gameLabel);

      const subLine = document.createElement('div');
      subLine.className = 'hub-log-sub';
      subLine.textContent = `${rec.detail} ・ ${formatTime(rec.timestamp)} ・ ${t('hx.streakAfter',{n:rec.streakAfter})}`;

      left.append(topLine, subLine);

      const right = document.createElement('div');
      right.className = 'hub-log-right';

      const deltaSpan = document.createElement('div');
      deltaSpan.className = `mono-num hub-delta ${rec.delta > 0 ? 'text-win' : rec.delta < 0 ? 'text-loss' : ''}`;
      deltaSpan.textContent =
        rec.delta !== rec.requestedDelta
          ? t('hx.deltaFloor',{d:formatSignedCoins(rec.delta)})
          : t('hx.delta',{d:formatSignedCoins(rec.delta)});

      const balSpan = document.createElement('div');
      balSpan.className = 'hub-log-sub mono-num';
      balSpan.textContent = t('hx.balAfter',{n:rec.balanceAfter});

      right.append(deltaSpan, balSpan);
      row.append(left, right);
      recordsList.appendChild(row);
    });
  }

  function renderTransactions(state) {
    if (txCountLabel) {
      txCountLabel.textContent = t('hx.txCount',{n:state.transactions.length});
    }
    if (!txList) return;
    txList.innerHTML = '';

    if (state.transactions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'hub-empty';
      empty.textContent = t('hx.noTx');
      txList.appendChild(empty);
      return;
    }

    state.transactions.forEach((tx) => {
      const row = document.createElement('div');
      row.className = 'hub-log-row';

      const left = document.createElement('div');
      left.className = 'hub-log-main';

      const topLine = document.createElement('div');
      topLine.className = 'hub-log-title';

      const typeBadge = document.createElement('span');
      typeBadge.className = 'hub-pill neutral';
      typeBadge.textContent = TX_TYPE_LABELS[tx.type] || tx.type;

      const reasonEl = document.createElement('strong');
      reasonEl.textContent = tx.reason || tx.txKey;

      topLine.append(typeBadge, reasonEl);

      const subLine = document.createElement('div');
      subLine.className = 'hub-log-sub';
      subLine.textContent = `${formatTime(tx.timestamp)} ・ ${t('hx.txId',{id:tx.txKey})}`;

      left.append(topLine, subLine);

      const right = document.createElement('div');
      right.className = 'hub-log-right';

      const deltaSpan = document.createElement('div');
      deltaSpan.className = `mono-num hub-delta ${tx.appliedDelta > 0 ? 'text-win' : tx.appliedDelta < 0 ? 'text-loss' : ''}`;
      deltaSpan.textContent =
        tx.appliedDelta !== tx.requestedDelta
          ? t('hx.deltaOrig',{a:formatSignedCoins(tx.appliedDelta),b:formatSignedCoins(tx.requestedDelta)})
          : t('hx.delta',{d:formatSignedCoins(tx.appliedDelta)});

      const balSpan = document.createElement('div');
      balSpan.className = 'hub-log-sub mono-num';
      balSpan.textContent = `${tx.balanceBefore} → ${tx.balanceAfter}`;

      right.append(deltaSpan, balSpan);
      row.append(left, right);
      txList.appendChild(row);
    });
  }

  function renderActiveHubTab(state) {
    if (modal?.hidden) return;
    if (activeHubTab === 'overview') renderOverview(state);
    else if (activeHubTab === 'rewards') renderRewards(state);
    else if (activeHubTab === 'records') renderRecords(state);
    else if (activeHubTab === 'transactions') renderTransactions(state);
  }

  function switchHubTab(tabName) {
    activeHubTab = tabName;
    tabBtns.forEach((btn) => {
      const active = btn.dataset.hubTab === tabName;
      btn.setAttribute('aria-selected', String(active));
    });
    tabPanes.forEach((pane) => {
      pane.hidden = pane.dataset.hubPane !== tabName;
    });
    renderActiveHubTab(store.getState());
  }

  function openHub(tabName = 'overview') {
    window.__rmCloseTransientOverlays?.();
    window.__rmPauseActiveGame?.();
    if (!modal) return;
    modal.hidden = false;
    document.body.classList.add('rm-modal-open');
    document.body.style.overflow = 'hidden';
    setBannerMsg(profileMsg, '');
    setBannerMsg(rewardsMsg, '');
    setBannerMsg(backupMsg, '');
    switchHubTab(tabName);
  }

  function closeHub() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    if (!document.querySelector('.cosmetics-modal-backdrop:not([hidden]), .hub-modal-backdrop:not([hidden])')) document.body.classList.remove('rm-modal-open');
  }

  function handleDailyClaim() {
    const res = store.claimDailyLogin();
    if (res.ok) {
      sound.playManse();
      showVarietyCaption(
        t('daily.claimed', { days: res.consecutiveDays, n: res.appliedDelta }),
        'win'
      );
    } else if (res.duplicate) {
      showVarietyCaption(t('daily.alreadyClaimed'), 'normal');
    }
  }

  // Wire header controls
  dailyBtn?.addEventListener('click', handleDailyClaim);
  onLangChange(() => {
    renderHeader(store.getState());
  });
  openHubBtn?.addEventListener('click', () => {
    sound.playTick();
    openHub('overview');
  });
  coinBtn?.addEventListener('click', () => {
    sound.playTick();
    openHub('transactions');
  });

  // Wire modal navigation & dismiss
  closeBtn?.addEventListener('click', closeHub);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeHub();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && !modal.hidden) {
      closeHub();
    }
  });
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTick();
      switchHubTab(btn.dataset.hubTab);
    });
  });

  // Profile form submit
  profileForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const res = store.updateProfile({
      name: profileNameInput?.value || '',
      avatar: selectedAvatar
    });
    if (res.ok) {
      sound.playCatch();
      setBannerMsg(profileMsg, t('hx.profileSaved'), 'ok');
    } else {
      setBannerMsg(profileMsg, `⚠️ ${res.error}`, 'error');
    }
  });

  // Rewards form submit & reset
  rewardsForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const gamesInput = {};
    GAME_IDS.forEach((id) => {
      gamesInput[id] = {};
    });
    rewardsTbody?.querySelectorAll('input[data-game-id]').forEach((inp) => {
      const gid = inp.dataset.gameId;
      const tier = inp.dataset.tier;
      if (gamesInput[gid] && tier) {
        gamesInput[gid][tier] = Number(inp.value);
      }
    });

    const res = store.updateRewardsConfig({
      dailyLogin: Number(dailyRewardInput?.value),
      games: gamesInput
    });
    if (res.ok) {
      sound.playCatch();
      setBannerMsg(rewardsMsg, t('hx.rewardsSaved'), 'ok');
    } else {
      setBannerMsg(rewardsMsg, `⚠️ ${res.errors[0]}`, 'error');
    }
  });

  rewardsResetBtn?.addEventListener('click', () => {
    store.resetRewardsConfig();
    renderRewards(store.getState());
    sound.playTick();
    setBannerMsg(rewardsMsg, t('hx.rewardsReset'), 'ok');
  });

  // Records filter
  recordsFilter?.addEventListener('change', () => {
    renderRecords(store.getState());
  });

  // Export & Import JSON
  exportDownloadBtn?.addEventListener('click', () => {
    const json = store.exportStateJson();
    if (importTextarea) importTextarea.value = json;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `running-man-save-${getLocalDateKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    sound.playCatch();
    setBannerMsg(backupMsg, t('hx.downloaded'), 'ok');
  });

  exportCopyBtn?.addEventListener('click', async () => {
    const json = store.exportStateJson();
    if (importTextarea) importTextarea.value = json;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(json);
      setBannerMsg(backupMsg, t('hx.copied'), 'ok');
    } catch {
      importTextarea?.select();
      setBannerMsg(backupMsg, t('hx.shownBelow'), 'ok');
    }
    sound.playTick();
  });

  importFileInput?.addEventListener('change', () => {
    const file = importFileInput.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setBannerMsg(backupMsg, t('hx.tooBig'), 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (importTextarea) importTextarea.value = String(reader.result || '');
      setBannerMsg(backupMsg, t('hx.fileLoaded',{name:file.name}), 'ok');
    };
    reader.onerror = () => {
      setBannerMsg(backupMsg, t('hx.readFail'), 'error');
    };
    reader.readAsText(file);
  });

  importBtn?.addEventListener('click', () => {
    const text = importTextarea?.value || '';
    const res = store.importStateJson(text);
    if (res.ok) {
      sound.playManse();
      setBannerMsg(backupMsg, t('hx.importOk'), 'ok');
      showVarietyCaption(t('hx.importOkCaption'), 'win');
    } else {
      sound.playMiss();
      setBannerMsg(backupMsg, t('hx.importRejected',{err:res.error}), 'error');
    }
  });

  resetAllBtn?.addEventListener('click', () => {
    if (!resetConfirmArm) {
      resetConfirmArm = true;
      resetAllBtn.textContent = t('hx.resetConfirm');
      clearTimeout(resetConfirmTimer);
      resetConfirmTimer = setTimeout(() => {
        resetConfirmArm = false;
        resetAllBtn.textContent = t('hx.resetBtn');
      }, 4000);
      return;
    }
    clearTimeout(resetConfirmTimer);
    resetConfirmArm = false;
    resetAllBtn.textContent = t('hx.resetBtn');
    store.resetAllData();
    if (importTextarea) importTextarea.value = '';
    sound.playToyHammer();
    setBannerMsg(backupMsg, t('hx.resetDone'), 'ok');
  });

  // Subscribe to store updates & initial render
  store.subscribe((nextState) => {
    renderHeader(nextState);
    renderActiveHubTab(nextState);
  });
  renderHeader(store.getState());

  return { openHub, closeHub };
}
