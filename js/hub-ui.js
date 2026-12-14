import { t, onLangChange } from './i18n.js?v=20261214c';
// Running Man Games — Header Wallet/Streak/Daily Controls & Player Hub Modal UI

import { sound } from './audio.js?v=20261213f';
import {
  AVATAR_CHOICES,
  GAME_IDS,
  GAME_META,
  REWARD_TIERS,
  TIER_LABELS,
  getLocalDateKey
} from './store.js?v=20261213f';

const TX_TYPE_LABELS = {
  game: '🎮 遊戲結算',
  daily_login: '🎁 每日簽到',
  migration: '📦 舊版匯入',
  adjustment: '🛠️ 系統調整'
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
      coinEl.textContent = String(state.wallet.balance);
      if (state.wallet.balance !== lastBalance) {
        animateCoinPulse();
        lastBalance = state.wallet.balance;
      }
    }

    if (streakBadgeEl) {
      const cur = state.streaks.currentWinStreak;
      const best = state.streaks.bestWinStreak;
      streakBadgeEl.textContent = `🔥 連勝 ${cur}`;
      streakBadgeEl.title = `當前連勝 ${cur} 場・個人最高連勝 ${best} 場`;
      streakBadgeEl.dataset.hot = cur > 0 ? 'true' : 'false';
    }

    if (dailyBtn) {
      const canClaim = store.canClaimDailyLogin();
      if (canClaim) {
        dailyBtn.disabled = false;
        dailyBtn.textContent = `🎁 每日簽到 +${state.rewards.dailyLogin}`;
        dailyBtn.setAttribute('aria-pressed', 'true');
        dailyBtn.title = '領取今日登入 R 幣獎勵';
      } else {
        dailyBtn.disabled = true;
        dailyBtn.textContent = `✅ 今日已簽 (連${state.dailyLogin.consecutiveDays}日)`;
        dailyBtn.setAttribute('aria-pressed', 'false');
        dailyBtn.title = `今日已領取簽到獎勵（${state.dailyLogin.lastClaimDate || ''}）`;
      }
    }

    if (openHubBtn) {
      openHubBtn.textContent = `${state.profile.avatar} ${state.profile.name}・玩家中心`;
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
      const cards = [
        { label: '錢包餘額', value: `${state.wallet.balance} R幣`, sub: '保底不低於 0' },
        {
          label: '連勝紀錄',
          value: `${state.streaks.currentWinStreak} 連勝`,
          sub: `最高紀錄：${state.streaks.bestWinStreak} 場`
        },
        {
          label: '總對戰勝率',
          value: winRate,
          sub: `${state.stats.totalWins} 勝 / ${state.stats.totalLosses} 敗（共 ${state.stats.totalPlayed} 局）`
        },
        {
          label: '累積收支',
          value: `+${state.wallet.totalEarned} / -${state.wallet.totalSpent}`,
          sub: `每日簽到累計 ${state.dailyLogin.totalClaims} 次（連簽 ${state.dailyLogin.consecutiveDays} 日）`
        }
      ];

      cards.forEach((c) => {
        const div = document.createElement('div');
        div.className = 'hub-kpi-card';
        const lbl = document.createElement('div');
        lbl.className = 'hub-kpi-label';
        lbl.textContent = c.label;
        const val = document.createElement('div');
        val.className = 'hub-kpi-value mono-num';
        val.textContent = c.value;
        const sub = document.createElement('div');
        sub.className = 'hub-kpi-sub';
        sub.textContent = c.sub;
        div.append(lbl, val, sub);
        kpiGrid.appendChild(div);
      });

      // Quick Daily Login action banner inside KPI grid if claimable
      if (canDaily) {
        const banner = document.createElement('div');
        banner.className = 'hub-daily-callouts';
        const txt = document.createElement('span');
        txt.textContent = `🎁 今日尚未領取每日簽到獎勵 (+${state.rewards.dailyLogin} R幣)！`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-3d btn-gold';
        btn.style.padding = '7px 14px';
        btn.style.fontSize = '0.82rem';
        btn.textContent = `立即領取 +${state.rewards.dailyLogin}`;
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
      recordsCountLabel.textContent = `顯示 ${filtered.length} 筆（共保存最新 ${state.records.length} / 50 局）`;
    }
    if (!recordsList) return;
    recordsList.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'hub-empty';
      empty.textContent = '暫無對戰紀錄，去玩返局遊戲先！';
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
      outcomeBadge.textContent = rec.outcome === 'win' ? '勝' : '敗';

      const tierBadge = document.createElement('span');
      tierBadge.className = 'hub-pill neutral';
      tierBadge.textContent = TIER_LABELS[rec.tier] || rec.tier;

      const gameLabel = document.createElement('strong');
      gameLabel.textContent = `${meta.emoji} ${meta.name}`;

      topLine.append(outcomeBadge, tierBadge, gameLabel);

      const subLine = document.createElement('div');
      subLine.className = 'hub-log-sub';
      subLine.textContent = `${rec.detail} ・ ${formatTime(rec.timestamp)} ・ 連勝 ${rec.streakAfter}`;

      left.append(topLine, subLine);

      const right = document.createElement('div');
      right.className = 'hub-log-right';

      const deltaSpan = document.createElement('div');
      deltaSpan.className = `mono-num hub-delta ${rec.delta > 0 ? 'text-win' : rec.delta < 0 ? 'text-loss' : ''}`;
      deltaSpan.textContent =
        rec.delta !== rec.requestedDelta
          ? `${formatSignedCoins(rec.delta)} R幣 (保底)`
          : `${formatSignedCoins(rec.delta)} R幣`;

      const balSpan = document.createElement('div');
      balSpan.className = 'hub-log-sub mono-num';
      balSpan.textContent = `餘額：${rec.balanceAfter}`;

      right.append(deltaSpan, balSpan);
      row.append(left, right);
      recordsList.appendChild(row);
    });
  }

  function renderTransactions(state) {
    if (txCountLabel) {
      txCountLabel.textContent = `共 ${state.transactions.length} 筆交易紀錄（已啟用 txKey 防重複保護）`;
    }
    if (!txList) return;
    txList.innerHTML = '';

    if (state.transactions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'hub-empty';
      empty.textContent = '暫無金幣交易紀錄。';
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
      subLine.textContent = `${formatTime(tx.timestamp)} ・ 編號：${tx.txKey}`;

      left.append(topLine, subLine);

      const right = document.createElement('div');
      right.className = 'hub-log-right';

      const deltaSpan = document.createElement('div');
      deltaSpan.className = `mono-num hub-delta ${tx.appliedDelta > 0 ? 'text-win' : tx.appliedDelta < 0 ? 'text-loss' : ''}`;
      deltaSpan.textContent =
        tx.appliedDelta !== tx.requestedDelta
          ? `${formatSignedCoins(tx.appliedDelta)} (原 ${formatSignedCoins(tx.requestedDelta)} 保底)`
          : `${formatSignedCoins(tx.appliedDelta)} R幣`;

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
    if (!modal) return;
    modal.hidden = false;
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
    renderHeader();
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
      setBannerMsg(profileMsg, '✅ 玩家資料已儲存！', 'ok');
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
      setBannerMsg(rewardsMsg, '✅ 各遊戲獎懲與每日簽到數值已儲存！', 'ok');
    } else {
      setBannerMsg(rewardsMsg, `⚠️ ${res.errors[0]}`, 'error');
    }
  });

  rewardsResetBtn?.addEventListener('click', () => {
    store.resetRewardsConfig();
    renderRewards(store.getState());
    sound.playTick();
    setBannerMsg(rewardsMsg, '🔄 已還原預設獎懲（勝 +50/+100/+150、敗 -20/-40、每日 +20）', 'ok');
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
    setBannerMsg(backupMsg, '💾 已下載 JSON 存檔備份！', 'ok');
  });

  exportCopyBtn?.addEventListener('click', async () => {
    const json = store.exportStateJson();
    if (importTextarea) importTextarea.value = json;
    try {
      await navigator.clipboard.writeText(json);
      setBannerMsg(backupMsg, '📋 JSON 存檔已複製到剪貼簿！', 'ok');
    } catch {
      importTextarea?.select();
      setBannerMsg(backupMsg, '📄 已顯示於下方文字框，請手動複製。', 'ok');
    }
    sound.playTick();
  });

  importFileInput?.addEventListener('change', () => {
    const file = importFileInput.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setBannerMsg(backupMsg, '⚠️ 檔案超過 2MB 上限！', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (importTextarea) importTextarea.value = String(reader.result || '');
      setBannerMsg(backupMsg, `📂 已載入檔案「${file.name}」，請按「驗證並匯入」完成還原。`, 'ok');
    };
    reader.onerror = () => {
      setBannerMsg(backupMsg, '⚠️ 讀取檔案失敗', 'error');
    };
    reader.readAsText(file);
  });

  importBtn?.addEventListener('click', () => {
    const text = importTextarea?.value || '';
    const res = store.importStateJson(text);
    if (res.ok) {
      sound.playManse();
      setBannerMsg(backupMsg, '✅ 驗證通過！已成功匯入並儲存 JSON 存檔。', 'ok');
      showVarietyCaption('📥 JSON 存檔還原成功！', 'win');
    } else {
      sound.playMiss();
      setBannerMsg(backupMsg, `❌ 匯入被拒（原有資料絲毫未改）：${res.error}`, 'error');
    }
  });

  resetAllBtn?.addEventListener('click', () => {
    if (!resetConfirmArm) {
      resetConfirmArm = true;
      resetAllBtn.textContent = '⚠️ 再撳一次確認重置所有本機資料';
      clearTimeout(resetConfirmTimer);
      resetConfirmTimer = setTimeout(() => {
        resetConfirmArm = false;
        resetAllBtn.textContent = '🗑️ 清空本機存檔';
      }, 4000);
      return;
    }
    clearTimeout(resetConfirmTimer);
    resetConfirmArm = false;
    resetAllBtn.textContent = '🗑️ 清空本機存檔';
    store.resetAllData();
    if (importTextarea) importTextarea.value = '';
    sound.playToyHammer();
    setBannerMsg(backupMsg, '🗑️ 所有本機資料已重置為初始狀態。', 'ok');
  });

  // Subscribe to store updates & initial render
  store.subscribe((nextState) => {
    renderHeader(nextState);
    renderActiveHubTab(nextState);
  });
  renderHeader(store.getState());

  return { openHub, closeHub };
}
