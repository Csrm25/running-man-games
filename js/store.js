// Running Man Games — Unified LocalStorage Wallet, Profile, Rewards, Streaks, History & JSON Backup Store
// Zero external dependencies; safe to run both in browser (LocalStorage) and Node.js unit tests.

import { t } from './i18n.js?v=20261230i';

export const STORAGE_KEY = 'rm_games_state_v1';
export const LEGACY_COIN_KEY = 'rm_3d_rcoins_v2';
export const USED_NAMES_KEY = 'rm_used_names_v1';
export const SCHEMA_VERSION = 1;

export const MAX_GAME_RECORDS = 50;
export const MAX_TRANSACTIONS = 200;
export const MAX_DEDUPE_KEYS = 500;
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

export const GAME_IDS = ['pirate', 'bokbulbok', 'ddakji', 'nametag', 'mouse', 'tugofwar', 'watergun', 'dart', 'nunchi', 'chamchamcham', 'flyingchair', 'waterbomb'];

export const GAME_META = {
  mouse: { id: 'mouse', get name() { return t('gopt.mouse').replace(/^\S+\s/, ''); }, emoji: '🐭' },
  pirate: { id: 'pirate', get name() { return t('gopt.pirate').replace(/^\S+\s/, ''); }, emoji: '🏴‍☠️' },
  nametag: { id: 'nametag', get name() { return t('gopt.nametag').replace(/^\S+\s/, ''); }, emoji: '🏷️' },
  ddakji: { id: 'ddakji', get name() { return t('gopt.ddakji').replace(/^\S+\s/, ''); }, emoji: '🟦' },
  bokbulbok: { id: 'bokbulbok', get name() { return t('gopt.bokbulbok').replace(/^\S+\s/, ''); }, emoji: '💦' },
  tugofwar: { id: 'tugofwar', get name() { return t('gopt.tugofwar').replace(/^\S+\s/, ''); }, emoji: '🪢' },
  watergun: { id: 'watergun', get name() { return t('gopt.watergun').replace(/^\S+\s/, ''); }, emoji: '🔫' },
  dart: { id: 'dart', get name() { return t('gopt.dart').replace(/^\S+\s/, ''); }, emoji: '🎯' },
  nunchi: { id: 'nunchi', get name() { return t('gopt.nunchi').replace(/^\S+\s/, ''); }, emoji: '👀' },
  chamchamcham: { id: 'chamchamcham', get name() { return t('gopt.chamchamcham').replace(/^\S+\s/, ''); }, emoji: '🔨' },
  flyingchair: { id: 'flyingchair', get name() { return t('gopt.flyingchair').replace(/^\S+\s/, ''); }, emoji: '🪑' },
  waterbomb: { id: 'waterbomb', get name() { return t('gopt.waterbomb').replace(/^\S+\s/, ''); }, emoji: '💣' }
};

export const REWARD_TIERS = [
  'normalWin',
  'difficultWin',
  'specialWin',
  'normalLoss',
  'difficultLoss'
];

export const TIER_LABELS = {
  get normalWin() { return t('hh.tNW'); },
  get difficultWin() { return t('hh.tDW'); },
  get specialWin() { return t('hh.tSW'); },
  get normalLoss() { return t('hh.tNL'); },
  get difficultLoss() { return t('hh.tDL'); }
};

export const DEFAULT_GAME_REWARDS = {
  normalWin: 30,
  difficultWin: 65,
  specialWin: 100,
  normalLoss: -15,
  difficultLoss: -35
};

export const BET_MULTIPLIERS = {
  mouse: { normal: 1.5, hard: 2.0 },
  pirate: { normal: 1.6, hard: 2.2 },
  nametag: { normal: 1.8, hard: 2.5 },
  ddakji: { normal: 1.6, hard: 2.2 },
  bokbulbok: { normal: 1.7, hard: 2.3 },
  tugofwar: { normal: 1.6, hard: 2.2 },
  watergun: { normal: 1.7, hard: 2.4 },
  dart: { normal: 1.5, hard: 2.1 },
  nunchi: { normal: 1.5, hard: 2.2 },
  chamchamcham: { normal: 1.6, hard: 2.3 },
  flyingchair: { normal: 1.8, hard: 2.8 },
  waterbomb: { normal: 1.8, hard: 3.0 }
};

export const DEFAULT_DAILY_LOGIN_REWARD = 20;

export const AVATAR_CHOICES = ['🏃', '🐯', '🦗', '🃏', '🦒', '🕶️', '👑', '🐭'];

const VALID_TX_TYPES = new Set(['game', 'daily_login', 'daily-missions', 'cosmetics-store', 'migration', 'adjustment', 'bet_stake', 'bet_payout']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const WIN_TIERS = new Set(['normalWin', 'difficultWin', 'specialWin']);
const LOSS_TIERS = new Set(['normalLoss', 'difficultLoss']);

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isSafeInt(v) {
  return typeof v === 'number' && Number.isInteger(v) && Number.isSafeInteger(v);
}

function isValidIsoTimestamp(v) {
  return typeof v === 'string' && v.length >= 10 && Number.isFinite(Date.parse(v));
}

function hasForbiddenKeys(value) {
  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenKeys(item));
  }
  if (value && typeof value === 'object') {
    for (const k of Object.keys(value)) {
      if (FORBIDDEN_KEYS.has(k) || hasForbiddenKeys(value[k])) return true;
    }
  }
  return false;
}

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayDateKey(date = new Date()) {
  const prev = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return getLocalDateKey(prev);
}

export function isValidDateKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function createEmptyGameStats() {
  return {
    played: 0,
    wins: 0,
    losses: 0,
    currentStreak: 0,
    bestStreak: 0,
    netCoins: 0
  };
}

export function createDefaultState(now = new Date()) {
  const iso = now.toISOString();
  const gameRewards = {};
  const byGame = {};
  for (const id of GAME_IDS) {
    gameRewards[id] = { ...DEFAULT_GAME_REWARDS };
    byGame[id] = createEmptyGameStats();
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    wallet: {
      balance: 0,
      totalEarned: 0,
      totalSpent: 0,
      pdDebt: 0,
      pdLoanCount: 0
    },
    profile: {
      name: t('member.challenger'),
      avatar: '🏃',
      createdAt: iso,
      updatedAt: iso
    },
    rewards: {
      dailyLogin: DEFAULT_DAILY_LOGIN_REWARD,
      games: gameRewards
    },
    dailyLogin: {
      lastClaimDate: null,
      consecutiveDays: 0,
      totalClaims: 0
    },
    streaks: {
      currentWinStreak: 0,
      bestWinStreak: 0
    },
    stats: {
      totalPlayed: 0,
      totalWins: 0,
      totalLosses: 0,
      byGame
    },
    transactions: [],
    processedTxKeys: [],
    records: [],
    inventory: {
      transferCards: 1
    }
  };
}

export function validateRewardsConfigInput(input, allowMissingNewGames = false) {
  const errors = [];
  if (!isPlainObject(input)) {
    return { ok: false, errors: [t('store.errFormat')] };
  }

  const dailyLogin = Number(input.dailyLogin);
  if (!isSafeInt(dailyLogin) || dailyLogin < 0 || dailyLogin > 100000) {
    errors.push(t('store.errDailyRange'));
  }

  if (!isPlainObject(input.games)) {
    errors.push(t('store.errMissingGames'));
    return { ok: false, errors };
  }

  const normalizedGames = {};
  for (const key of Object.keys(input.games)) {
    if (!GAME_IDS.includes(key)) {
      errors.push(t('store.errUnknownGame', { key }));
    }
  }

  for (const gameId of GAME_IDS) {
    if (allowMissingNewGames && (gameId === 'tugofwar' || gameId === 'chamchamcham' || gameId === 'flyingchair' || gameId === 'waterbomb') && !(gameId in input.games)) {
      normalizedGames[gameId] = { ...DEFAULT_GAME_REWARDS };
      continue;
    }
    const g = input.games[gameId];
    const label = GAME_META[gameId]?.name || gameId;
    if (!isPlainObject(g)) {
      errors.push(t('st.errInvalidCfg', { label }));
      continue;
    }
    const extraKeys = Object.keys(g).filter((k) => !REWARD_TIERS.includes(k));
    if (extraKeys.length > 0) {
      errors.push(t('st.errExtraKeys', { label, keys: extraKeys.join(', ') }));
      continue;
    }

    const row = {};
    for (const tier of REWARD_TIERS) {
      const val = Number(g[tier]);
      if (!isSafeInt(val)) {
        errors.push(t('st.errMustInt', { label, tier: TIER_LABELS[tier] }));
        continue;
      }
      if (WIN_TIERS.has(tier) && (val < 0 || val > 100000)) {
        errors.push(t('st.errRangePos', { label, tier: TIER_LABELS[tier] }));
      } else if (LOSS_TIERS.has(tier) && (val > 0 || val < -100000)) {
        errors.push(t('st.errRangeNeg', { label, tier: TIER_LABELS[tier] }));
      } else {
        row[tier] = val;
      }
    }
    normalizedGames[gameId] = row;
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, value: { dailyLogin, games: normalizedGames } };
}

export function validateImportPayload(raw) {
  if (!isPlainObject(raw)) {
    return { ok: false, error: t('store.errJsonObj') };
  }
  if (hasForbiddenKeys(raw)) {
    return { ok: false, error: t('st.errUnsafeKey') };
  }

  let candidate = raw;
  if ('data' in raw) {
    if (raw.app !== undefined && raw.app !== 'running-man-games') {
      return { ok: false, error: t('st.errBadSource') };
    }
    if (!isPlainObject(raw.data)) {
      return { ok: false, error: t('st.errBadData') };
    }
    candidate = raw.data;
  }

  if (candidate.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, error: t('st.errBadVer', { ver: String(candidate.schemaVersion) }) };
  }

  // 1. Wallet
  const w = candidate.wallet;
  if (
    !isPlainObject(w) ||
    !isSafeInt(w.balance) ||
    !isSafeInt(w.totalEarned) || w.totalEarned < 0 ||
    !isSafeInt(w.totalSpent) || w.totalSpent < 0
  ) {
    return { ok: false, error: 'Wallet data invalid' };
  }

  // 2. Profile
  const p = candidate.profile;
  if (
    !isPlainObject(p) ||
    typeof p.name !== 'string' ||
    p.name.trim().length < 1 ||
    p.name.trim().length > 24 ||
    typeof p.avatar !== 'string' ||
    p.avatar.trim().length < 1 ||
    p.avatar.trim().length > 8 ||
    !isValidIsoTimestamp(p.createdAt) ||
    !isValidIsoTimestamp(p.updatedAt)
  ) {
    return { ok: false, error: t('st.errBadProfile') };
  }

  // 3. Rewards Config
  const rwCheck = validateRewardsConfigInput(candidate.rewards, true);
  if (!rwCheck.ok) {
    return { ok: false, error: t('st.errBadRewards', { err: rwCheck.errors[0] }) };
  }

  // 4. Daily Login
  const dl = candidate.dailyLogin;
  if (
    !isPlainObject(dl) ||
    (dl.lastClaimDate !== null && !isValidDateKey(dl.lastClaimDate)) ||
    !isSafeInt(dl.consecutiveDays) || dl.consecutiveDays < 0 ||
    !isSafeInt(dl.totalClaims) || dl.totalClaims < 0 ||
    (dl.lastClaimDate === null && dl.consecutiveDays > 0)
  ) {
    return { ok: false, error: t('st.errBadDaily') };
  }

  // 5. Streaks
  const st = candidate.streaks;
  if (
    !isPlainObject(st) ||
    !isSafeInt(st.currentWinStreak) || st.currentWinStreak < 0 ||
    !isSafeInt(st.bestWinStreak) || st.bestWinStreak < st.currentWinStreak
  ) {
    return { ok: false, error: t('st.errBadStreak') };
  }

  // 6. Stats
  const stats = candidate.stats;
  if (
    !isPlainObject(stats) ||
    !isSafeInt(stats.totalPlayed) || stats.totalPlayed < 0 ||
    !isSafeInt(stats.totalWins) || stats.totalWins < 0 ||
    !isSafeInt(stats.totalLosses) || stats.totalLosses < 0 ||
    stats.totalPlayed < stats.totalWins + stats.totalLosses ||
    !isPlainObject(stats.byGame)
  ) {
    return { ok: false, error: t('st.errBadStats') };
  }

  for (const key of Object.keys(stats.byGame)) {
    if (!GAME_IDS.includes(key)) {
      return { ok: false, error: t('st.errUnknownGame', { key }) };
    }
  }
  const cleanByGame = {};
  for (const id of GAME_IDS) {
    if ((id === 'tugofwar' || id === 'chamchamcham' || id === 'flyingchair' || id === 'waterbomb') && !(id in stats.byGame)) {
      cleanByGame[id] = createEmptyGameStats();
      continue;
    }
    const g = stats.byGame[id];
    if (
      !isPlainObject(g) ||
      !isSafeInt(g.played) || g.played < 0 ||
      !isSafeInt(g.wins) || g.wins < 0 ||
      !isSafeInt(g.losses) || g.losses < 0 ||
      g.played < g.wins + g.losses ||
      !isSafeInt(g.currentStreak) || g.currentStreak < 0 ||
      !isSafeInt(g.bestStreak) || g.bestStreak < g.currentStreak ||
      !isSafeInt(g.netCoins)
    ) {
      return { ok: false, error: t('st.errGameStats', { name: GAME_META[id].name }) };
    }
    cleanByGame[id] = {
      played: g.played,
      wins: g.wins,
      losses: g.losses,
      currentStreak: g.currentStreak,
      bestStreak: g.bestStreak,
      netCoins: g.netCoins
    };
  }

  // 7. Transactions
  if (!Array.isArray(candidate.transactions)) {
    return { ok: false, error: t('st.errTxArray') };
  }
  const cleanTransactions = [];
  for (const tx of candidate.transactions.slice(0, MAX_TRANSACTIONS)) {
    if (
      !isPlainObject(tx) ||
      typeof tx.id !== 'string' || !tx.id ||
      typeof tx.txKey !== 'string' || !tx.txKey ||
      !VALID_TX_TYPES.has(tx.type) ||
      (tx.gameId !== null && !GAME_IDS.includes(tx.gameId)) ||
      (tx.tier !== null && typeof tx.tier !== 'string') ||
      !isSafeInt(tx.requestedDelta) ||
      !isSafeInt(tx.appliedDelta) ||
      !isSafeInt(tx.balanceBefore) ||
      !isSafeInt(tx.balanceAfter) ||
      tx.appliedDelta !== tx.balanceAfter - tx.balanceBefore ||
      typeof tx.reason !== 'string' ||
      !isValidIsoTimestamp(tx.timestamp)
    ) {
      return { ok: false, error: t('st.errTxItem') };
    }
    cleanTransactions.push({
      id: tx.id,
      txKey: tx.txKey,
      type: tx.type,
      gameId: tx.gameId,
      tier: tx.tier,
      requestedDelta: tx.requestedDelta,
      appliedDelta: tx.appliedDelta,
      balanceBefore: tx.balanceBefore,
      balanceAfter: tx.balanceAfter,
      reason: tx.reason.slice(0, 140),
      timestamp: tx.timestamp
    });
  }

  // 8. Processed Tx Keys
  const keyList = [];
  if (candidate.processedTxKeys !== undefined) {
    if (!Array.isArray(candidate.processedTxKeys)) {
      return { ok: false, error: t('st.errDedupeFmt') };
    }
    for (const k of candidate.processedTxKeys) {
      if (typeof k !== 'string' || !k) {
        return { ok: false, error: t('st.errDedupeChar') };
      }
      keyList.push(k);
    }
  }
  for (let i = cleanTransactions.length - 1; i >= 0; i--) {
    const k = cleanTransactions[i].txKey;
    if (!keyList.includes(k)) keyList.push(k);
  }
  const cleanDedupeKeys = keyList.slice(-MAX_DEDUPE_KEYS);

  // 9. Game Records (keep latest 50)
  if (!Array.isArray(candidate.records)) {
    return { ok: false, error: t('st.errRecArray') };
  }
  const cleanRecords = [];
  for (const rec of candidate.records.slice(0, MAX_GAME_RECORDS)) {
    if (
      !isPlainObject(rec) ||
      typeof rec.id !== 'string' || !rec.id ||
      typeof rec.matchKey !== 'string' || !rec.matchKey ||
      !GAME_IDS.includes(rec.gameId) ||
      (rec.outcome !== 'win' && rec.outcome !== 'loss') ||
      !REWARD_TIERS.includes(rec.tier) ||
      (rec.outcome === 'win' && !WIN_TIERS.has(rec.tier)) ||
      (rec.outcome === 'loss' && !LOSS_TIERS.has(rec.tier)) ||
      !isSafeInt(rec.delta) ||
      !isSafeInt(rec.requestedDelta) ||
      !isSafeInt(rec.balanceAfter) ||
      !isSafeInt(rec.streakAfter) || rec.streakAfter < 0 ||
      typeof rec.detail !== 'string' ||
      !isValidIsoTimestamp(rec.timestamp)
    ) {
      return { ok: false, error: t('st.errRecItem') };
    }
    cleanRecords.push({
      id: rec.id,
      matchKey: rec.matchKey,
      gameId: rec.gameId,
      outcome: rec.outcome,
      tier: rec.tier,
      delta: rec.delta,
      requestedDelta: rec.requestedDelta,
      balanceAfter: rec.balanceAfter,
      streakAfter: rec.streakAfter,
      detail: rec.detail.slice(0, 140),
      timestamp: rec.timestamp
    });
  }

  const rawInv = isPlainObject(candidate.inventory) ? candidate.inventory : {};
  const cleanTransferCards = Number.isInteger(rawInv.transferCards) && rawInv.transferCards >= 0
    ? Math.min(999, rawInv.transferCards)
    : 1;

  return {
    ok: true,
    state: {
      schemaVersion: SCHEMA_VERSION,
      wallet: {
        balance: w.balance,
        totalEarned: w.totalEarned,
        totalSpent: w.totalSpent,
        pdDebt: Math.max(0, Number(w.pdDebt) || 0),
        pdLoanCount: Math.max(0, Number(w.pdLoanCount) || 0),
        pdTotalBorrowed: Math.max(0, Number(w.pdTotalBorrowed) || 0),
        pdTotalRepaid: Math.max(0, Number(w.pdTotalRepaid) || 0)
      },
      profile: {
        name: p.name.trim(),
        avatar: p.avatar.trim(),
        createdAt: p.createdAt,
        updatedAt: p.updatedAt
      },
      rewards: rwCheck.value,
      dailyLogin: {
        lastClaimDate: dl.lastClaimDate,
        consecutiveDays: dl.consecutiveDays,
        totalClaims: dl.totalClaims
      },
      streaks: {
        currentWinStreak: st.currentWinStreak,
        bestWinStreak: st.bestWinStreak
      },
      stats: {
        totalPlayed: stats.totalPlayed,
        totalWins: stats.totalWins,
        totalLosses: stats.totalLosses,
        byGame: cleanByGame
      },
      transactions: cleanTransactions,
      processedTxKeys: cleanDedupeKeys,
      records: cleanRecords,
      inventory: {
        transferCards: cleanTransferCards
      }
    }
  };
}

export function createStore(storage) {
  let state = createDefaultState();
  let dedupeSet = new Set();
  let seq = 0;
  const listeners = new Set();

  function makeId(prefix) {
    seq += 1;
    return `${prefix}_${Date.now().toString(36)}_${seq.toString(36)}`;
  }

  function rebuildDedupeSet() {
    dedupeSet = new Set(state.processedTxKeys);
    for (const tx of state.transactions) {
      if (tx.txKey) dedupeSet.add(tx.txKey);
    }
  }

  function recordTxKey(txKey) {
    if (!txKey) return;
    dedupeSet.add(txKey);
    state.processedTxKeys.push(txKey);
    if (state.processedTxKeys.length > MAX_DEDUPE_KEYS) {
      const removed = state.processedTxKeys.shift();
      if (removed && !state.processedTxKeys.includes(removed)) {
        dedupeSet.delete(removed);
      }
    }
  }

  function save() {
    if (!storage) return false;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  function notify(eventType = 'update') {
    const snap = getState();
    for (const fn of listeners) {
      try {
        fn(snap, eventType);
      } catch {
        // Keep store resilient against UI listener exceptions
      }
    }
  }

  function loadInitialState() {
    if (!storage) {
      rebuildDedupeSet();
      return;
    }

    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const res = validateImportPayload(parsed);
        if (res.ok) {
          state = res.state;
          rebuildDedupeSet();
          return;
        }
      }
    } catch {
      // Fall back to fresh default state + legacy migration below
    }

    state = createDefaultState();
    rebuildDedupeSet();

    // Migrate legacy v2 coin balance if present and positive
    try {
      const legacyRaw = storage.getItem(LEGACY_COIN_KEY);
      if (legacyRaw !== null) {
        const legacyCoins = Math.floor(Number(legacyRaw));
        if (Number.isSafeInteger(legacyCoins) && legacyCoins > 0) {
          commitTransaction({
            txKey: 'migration:legacy_v2',
            type: 'migration',
            gameId: null,
            tier: null,
            delta: Math.min(legacyCoins, 1000000),
            reason: t('st.legacyMigrate')
          });
          return;
        }
      }
    } catch {
      // Ignore invalid legacy value
    }

    save();
  }

  function commitTransaction({ txKey, type, gameId = null, tier = null, delta, reason = '' }) {
    const key = typeof txKey === 'string' && txKey.trim() ? txKey.trim() : makeId('txkey');
    if (dedupeSet.has(key)) {
      return {
        ok: false,
        duplicate: true,
        requestedDelta: Number(delta) || 0,
        appliedDelta: 0,
        balanceAfter: state.wallet.balance
      };
    }

    const reqDelta = isSafeInt(Number(delta)) ? Number(delta) : Math.trunc(Number(delta) || 0);
    if (typeof state.wallet.pdDebt !== 'number' || !Number.isFinite(state.wallet.pdDebt)) {
      state.wallet.pdDebt = 0;
    }
    if (typeof state.wallet.pdLoanCount !== 'number' || !Number.isFinite(state.wallet.pdLoanCount)) {
      state.wallet.pdLoanCount = 0;
    }
    let effectiveDelta = reqDelta;
    let autoRepay = 0;
    if (reqDelta > 0 && type !== 'pd_loan' && type !== 'pd_repay' && state.wallet.pdDebt > 0) {
      autoRepay = Math.min(state.wallet.pdDebt, Math.ceil(reqDelta * 0.5));
      effectiveDelta = reqDelta - autoRepay;
      state.wallet.pdDebt = Math.max(0, state.wallet.pdDebt - autoRepay);
    }
    const balanceBefore = state.wallet.balance;
    const balanceAfter = balanceBefore + effectiveDelta;
    const appliedDelta = balanceAfter - balanceBefore;
    const nowIso = new Date().toISOString();

    state.wallet.balance = balanceAfter;
    if (appliedDelta > 0) {
      state.wallet.totalEarned += appliedDelta;
    } else if (appliedDelta < 0) {
      state.wallet.totalSpent += Math.abs(appliedDelta);
    }
    if (autoRepay > 0) {
      state.transactions.unshift({
        id: makeId('tx'),
        txKey: makeId('pd_auto'),
        type: 'adjustment',
        gameId: gameId && GAME_IDS.includes(gameId) ? gameId : null,
        tier: null,
        requestedDelta: -autoRepay,
        appliedDelta: -autoRepay,
        balanceBefore: balanceBefore + reqDelta,
        balanceAfter,
        reason: t('st.pdAutoRepay', { n: autoRepay.toLocaleString(), debt: state.wallet.pdDebt.toLocaleString() }),
        timestamp: nowIso
      });
    }

    const tx = {
      id: makeId('tx'),
      txKey: key,
      type: VALID_TX_TYPES.has(type) ? type : 'adjustment',
      gameId: gameId && GAME_IDS.includes(gameId) ? gameId : null,
      tier: tier ? String(tier) : null,
      requestedDelta: reqDelta,
      appliedDelta,
      balanceBefore,
      balanceAfter,
      reason: String(reason || '').slice(0, 140),
      timestamp: nowIso
    };

    state.transactions.unshift(tx);
    if (state.transactions.length > MAX_TRANSACTIONS) {
      state.transactions.length = MAX_TRANSACTIONS;
    }
    recordTxKey(key);
    save();

    return {
      ok: true,
      duplicate: false,
      requestedDelta: reqDelta,
      appliedDelta,
      balanceAfter,
      tx
    };
  }

  function getState() {
    return clone(state);
  }

  function getGameRewardConfig(gameId) {
    const cfg = state.rewards.games[gameId] || DEFAULT_GAME_REWARDS;
    return { ...cfg };
  }

  function applyTransaction(params) {
    const res = commitTransaction(params || {});
    if (res.ok) notify('transaction');
    return res;
  }

  function recordGameOutcome({ matchKey, gameId, outcome, tier, detail = '', skipCoinDelta = false }) {
    if (!GAME_IDS.includes(gameId)) {
      return { ok: false, error: t('st.errBadGameId', { id: String(gameId) }) };
    }
    if (outcome !== 'win' && outcome !== 'loss') {
      return { ok: false, error: t('st.errBadOutcome', { o: String(outcome) }) };
    }
    const resolvedTier = REWARD_TIERS.includes(tier)
      ? tier
      : outcome === 'win'
        ? 'normalWin'
        : 'normalLoss';

    if (outcome === 'win' && !WIN_TIERS.has(resolvedTier)) {
      return { ok: false, error: t('st.errWinTier', { tier: resolvedTier }) };
    }
    if (outcome === 'loss' && !LOSS_TIERS.has(resolvedTier)) {
      return { ok: false, error: t('st.errLossTier', { tier: resolvedTier }) };
    }

    const cleanMatchKey =
      typeof matchKey === 'string' && matchKey.trim()
        ? matchKey.trim()
        : makeId(`match_${gameId}`);

    if (dedupeSet.has(cleanMatchKey) || state.records.some((r) => r.matchKey === cleanMatchKey)) {
      return {
        ok: false,
        duplicate: true,
        requestedDelta: 0,
        appliedDelta: 0,
        balanceAfter: state.wallet.balance,
        streakAfter: state.streaks.currentWinStreak
      };
    }

    const cfg = state.rewards.games[gameId] || DEFAULT_GAME_REWARDS;
    const rawDelta = Number(cfg[resolvedTier] ?? DEFAULT_GAME_REWARDS[resolvedTier]);
    const reqDelta = skipCoinDelta ? 0 : outcome === 'win' ? Math.max(0, rawDelta) : Math.min(0, rawDelta);

    const gameLabel = GAME_META[gameId].name;
    const tierLabel = TIER_LABELS[resolvedTier];
    const reason = detail ? `${gameLabel}・${tierLabel}（${detail}）` : `${gameLabel}・${tierLabel}`;

    const txRes = commitTransaction({
      txKey: cleanMatchKey,
      type: 'game',
      gameId,
      tier: resolvedTier,
      delta: reqDelta,
      reason
    });

    if (!txRes.ok) {
      return {
        ...txRes,
        streakAfter: state.streaks.currentWinStreak
      };
    }

    // Update global & per-game statistics and winning streaks
    const gStats = state.stats.byGame[gameId];
    state.stats.totalPlayed += 1;
    gStats.played += 1;
    gStats.netCoins += txRes.appliedDelta;

    if (outcome === 'win') {
      state.stats.totalWins += 1;
      gStats.wins += 1;
      state.streaks.currentWinStreak += 1;
      if (state.streaks.currentWinStreak > state.streaks.bestWinStreak) {
        state.streaks.bestWinStreak = state.streaks.currentWinStreak;
      }
      gStats.currentStreak += 1;
      if (gStats.currentStreak > gStats.bestStreak) {
        gStats.bestStreak = gStats.currentStreak;
      }
    } else {
      state.stats.totalLosses += 1;
      gStats.losses += 1;
      state.streaks.currentWinStreak = 0;
      gStats.currentStreak = 0;
    }

    const record = {
      id: makeId('rec'),
      matchKey: cleanMatchKey,
      gameId,
      outcome,
      tier: resolvedTier,
      delta: txRes.appliedDelta,
      requestedDelta: txRes.requestedDelta,
      balanceAfter: txRes.balanceAfter,
      streakAfter: state.streaks.currentWinStreak,
      detail: String(detail || tierLabel).slice(0, 140),
      timestamp: txRes.tx.timestamp
    };

    state.records.unshift(record);
    if (state.records.length > MAX_GAME_RECORDS) {
      state.records.length = MAX_GAME_RECORDS;
    }

    save();
    notify('record');

    return {
      ok: true,
      duplicate: false,
      requestedDelta: txRes.requestedDelta,
      appliedDelta: txRes.appliedDelta,
      balanceAfter: txRes.balanceAfter,
      streakAfter: state.streaks.currentWinStreak,
      tx: txRes.tx,
      record
    };
  }

  function canClaimDailyLogin(now = new Date()) {
    const today = getLocalDateKey(now);
    const txKey = `daily:${today}`;
    return state.dailyLogin.lastClaimDate !== today && !dedupeSet.has(txKey);
  }

  function claimDailyLogin(now = new Date()) {
    const today = getLocalDateKey(now);
    const yesterday = getYesterdayDateKey(now);
    const txKey = `daily:${today}`;

    if (!canClaimDailyLogin(now)) {
      return {
        ok: false,
        duplicate: true,
        dateKey: today,
        appliedDelta: 0,
        balanceAfter: state.wallet.balance,
        consecutiveDays: state.dailyLogin.consecutiveDays
      };
    }

    const amount = Math.max(0, Number(state.rewards.dailyLogin) || 0);
    const nextConsecutive =
      state.dailyLogin.lastClaimDate === yesterday ? state.dailyLogin.consecutiveDays + 1 : 1;

    const txRes = commitTransaction({
      txKey,
      type: 'daily_login',
      gameId: null,
      tier: null,
      delta: amount,
      reason: t('st.dailyReason', { today, n: nextConsecutive })
    });

    if (!txRes.ok) {
      return {
        ...txRes,
        dateKey: today,
        consecutiveDays: state.dailyLogin.consecutiveDays
      };
    }

    state.dailyLogin.lastClaimDate = today;
    state.dailyLogin.consecutiveDays = nextConsecutive;
    state.dailyLogin.totalClaims += 1;

    save();
    notify('daily_login');

    return {
      ok: true,
      duplicate: false,
      dateKey: today,
      appliedDelta: txRes.appliedDelta,
      balanceAfter: txRes.balanceAfter,
      consecutiveDays: nextConsecutive,
      tx: txRes.tx
    };
  }

  function normalizeName(n) {
    return typeof n === 'string' ? n.trim().toLowerCase() : '';
  }

  function loadUsedNames() {
    try {
      if (!storage) return [];
      const raw = storage.getItem(USED_NAMES_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveUsedNames(arr) {
    try {
      if (!storage) return;
      storage.setItem(USED_NAMES_KEY, JSON.stringify(arr));
    } catch {
      // ignore storage errors
    }
  }

  function updateProfile({ name, avatar }) {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanAvatar = typeof avatar === 'string' ? avatar.trim() : state.profile.avatar;

    if (cleanName.length < 1 || cleanName.length > 24) {
      return { ok: false, error: t('st.errNameLen') };
    }
    if (cleanAvatar.length < 1 || cleanAvatar.length > 8) {
      return { ok: false, error: t('st.errAvatar') };
    }

    const normNew = normalizeName(cleanName);
    const normCurrent = normalizeName(state.profile.name);
    const usedNames = loadUsedNames();
    if (normNew !== normCurrent && usedNames.includes(normNew)) {
      return { ok: false, code: 'NAME_TAKEN', error: t('name.taken') };
    }
    if (!usedNames.includes(normNew)) {
      usedNames.push(normNew);
      saveUsedNames(usedNames);
    }

    state.profile.name = cleanName;
    state.profile.avatar = cleanAvatar;
    state.profile.updatedAt = new Date().toISOString();
    save();
    notify('profile');
    return { ok: true, profile: { ...state.profile } };
  }

  function updateRewardsConfig(input) {
    const res = validateRewardsConfigInput(input);
    if (!res.ok) return res;
    state.rewards = res.value;
    save();
    notify('rewards');
    return { ok: true, rewards: clone(state.rewards) };
  }

  function resetRewardsConfig() {
    const games = {};
    for (const id of GAME_IDS) {
      games[id] = { ...DEFAULT_GAME_REWARDS };
    }
    state.rewards = {
      dailyLogin: DEFAULT_DAILY_LOGIN_REWARD,
      games
    };
    save();
    notify('rewards');
    return { ok: true, rewards: clone(state.rewards) };
  }

  function exportStateJson() {
    return JSON.stringify(
      {
        app: 'running-man-games',
        exportedAt: new Date().toISOString(),
        data: state
      },
      null,
      2
    );
  }

  function importStateJson(jsonString) {
    if (typeof jsonString !== 'string' || !jsonString.trim()) {
      return { ok: false, error: t('st.errEmptyJson') };
    }
    if (jsonString.length > MAX_IMPORT_BYTES) {
      return { ok: false, error: t('st.errBigJson') };
    }

    let parsed;
    try {
      parsed = JSON.parse(jsonString);
    } catch {
      return { ok: false, error: t('st.errSyntaxJson') };
    }

    const validation = validateImportPayload(parsed);
    if (!validation.ok) {
      return validation;
    }

    state = validation.state;
    rebuildDedupeSet();
    save();
    notify('import');
    return { ok: true, state: getState() };
  }

  function resetAllData() {
    state = createDefaultState();
    rebuildDedupeSet();
    save();
    notify('reset');
    return getState();
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  const MISSIONS_KEY = 'rm_daily_missions_v1';

  function loadMissionsData(today, now = new Date()) {
    let raw = null;
    try {
      raw = storage?.getItem?.(MISSIONS_KEY) || null;
    } catch {
      raw = null;
    }
    let parsed = null;
    try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = null; }
    const rawStreak = Math.max(0, Number(parsed?.streak) || 0);
    const lastClaimDate = typeof parsed?.lastClaimDate === 'string' ? parsed.lastClaimDate : '';
    const yesterday = getYesterdayDateKey(now);
    const streak = (lastClaimDate === today || lastClaimDate === yesterday) ? rawStreak : 0;
    if (!parsed || parsed.date !== today) {
      return {
        date: today,
        pirateWin: false,
        actionPlay: false,
        betPlayed: false,
        distinctGames: [],
        claimed: false,
        streak,
        lastClaimDate
      };
    }
    return {
      date: today,
      pirateWin: Boolean(parsed.pirateWin),
      actionPlay: Boolean(parsed.actionPlay),
      betPlayed: Boolean(parsed.betPlayed),
      distinctGames: Array.isArray(parsed.distinctGames) ? parsed.distinctGames.filter(Boolean) : [],
      claimed: Boolean(parsed.claimed),
      streak,
      lastClaimDate
    };
  }

  function saveMissionsData(data) {
    try {
      storage?.setItem?.(MISSIONS_KEY, JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
  }

  function getDailyMissions(now = new Date()) {
    const today = getLocalDateKey(now);
    const d = loadMissionsData(today, now);
    const missions = [
      { id: 'pirate_win', get label() { return t('st.mPirate'); }, done: d.pirateWin },
      { id: 'action_play', get label() { return t('st.mAction'); }, done: d.actionPlay },
      {
        id: 'bet_or_distinct',
        get label() { return t('st.mBetOr2'); },
        done: d.betPlayed || d.distinctGames.length >= 2
      }
    ];
    const completedCount = missions.filter((m) => m.done).length;
    return {
      date: today,
      missions,
      completedCount,
      total: 3,
      claimed: d.claimed,
      canClaim: completedCount >= 3 && !d.claimed,
      streak: d.streak
    };
  }

  function recordMissionEvent(type, meta = {}, now = new Date()) {
    const today = getLocalDateKey(now);
    const d = loadMissionsData(today, now);
    let changed = false;

    const gId = meta?.gameId || '';
    if (gId && !d.distinctGames.includes(gId)) {
      d.distinctGames.push(gId);
      changed = true;
    }
    if (type === 'pirate_win' && !d.pirateWin) {
      d.pirateWin = true;
      changed = true;
    }
    if (
      (type === 'game_play' || type === 'ddakji_play' || type === 'pirate_win') &&
      ['ddakji', 'mouse', 'watergun'].includes(gId) &&
      !d.actionPlay
    ) {
      d.actionPlay = true;
      changed = true;
    }
    if (type === 'bet_play' && !d.betPlayed) {
      d.betPlayed = true;
      changed = true;
    }
    if (changed) {
      saveMissionsData(d);
      listeners.forEach((fn) => {
        try { fn(getState()); } catch {}
      });
    }
    return getDailyMissions(now);
  }

  function claimDailyMissionsReward(now = new Date()) {
    const today = getLocalDateKey(now);
    const yesterday = getYesterdayDateKey(now);
    const d = loadMissionsData(today, now);
    const status = getDailyMissions(now);
    if (d.claimed || status.completedCount < 3) {
      return { ok: false, delta: 0, streak: d.streak };
    }
    d.claimed = true;
    d.streak = d.lastClaimDate === yesterday ? d.streak + 1 : 1;
    d.lastClaimDate = today;
    saveMissionsData(d);

    const tx = applyTransaction({
      delta: 100,
      type: 'daily-missions',
      gameId: 'hub',
      reason: t('st.mClaimDetail', { n: d.streak }),
      txKey: `daily-missions:${today}`
    });
    if (!tx || tx.duplicate) {
      return { ok: false, duplicate: Boolean(tx?.duplicate), delta: 0, streak: d.streak };
    }
    return { ok: true, delta: tx.appliedDelta ?? 100, streak: d.streak };
  }

  function borrowFromPD(amount = 100) {
    const allowed = [50, 100, 300, 500];
    const loan = allowed.includes(Number(amount)) ? Number(amount) : 100;
    const debt = Number(state.wallet.pdDebt) || 0;
    const repayAmount = Math.round(loan * 1.2);
    state.wallet.pdDebt = debt + repayAmount;
    state.wallet.pdLoanCount = (Number(state.wallet.pdLoanCount) || 0) + 1;
    state.wallet.pdTotalBorrowed = (Number(state.wallet.pdTotalBorrowed) || 0) + loan;
    const tx = commitTransaction({
      txKey: makeId('pd_loan'),
      type: 'pd_loan',
      delta: loan,
      reason: `PD Loan +${loan.toLocaleString()} R (repay ${repayAmount.toLocaleString()})`
    });
    notify('pd_loan');
    return {
      ok: true,
      amount: loan,
      repayAmount,
      balanceAfter: tx.balanceAfter,
      pdDebt: state.wallet.pdDebt,
      pdLoanCount: state.wallet.pdLoanCount
    };
  }

  function repayPDDebt() {
    const balance = Number(state.wallet.balance) || 0;
    const debt = Number(state.wallet.pdDebt) || 0;
    if (debt <= 0) return { ok: false, reason: 'no_debt' };
    if (balance < debt) return { ok: false, reason: 'insufficient_balance' };
    state.wallet.pdDebt = 0;
    state.wallet.pdTotalRepaid = (Number(state.wallet.pdTotalRepaid) || 0) + debt;
    const tx = commitTransaction({
      txKey: makeId('pd_repay'),
      type: 'pd_repay',
      delta: -debt,
      reason: `PD Debt Repaid -${debt.toLocaleString()} R`
    });
    notify('pd_repay');
    return { ok: true, repaid: debt, balanceAfter: tx.balanceAfter, pdDebt: 0 };
  }

  function setPDAutoRepayRate(rate) {
    const valid = [0, 0.5, 1];
    state.wallet.pdAutoRepayRate = valid.includes(Number(rate)) ? Number(rate) : 0.5;
    notify('pd_rate');
  }

  function ensureInventory() {
    if (!isPlainObject(state.inventory)) {
      state.inventory = { transferCards: 1 };
    }
    if (!Number.isInteger(state.inventory.transferCards) || state.inventory.transferCards < 0) {
      state.inventory.transferCards = 0;
    }
    return state.inventory;
  }

  function getTransferCards() {
    return ensureInventory().transferCards;
  }

  function addTransferCards(count = 1) {
    const inv = ensureInventory();
    const n = Math.max(0, Math.floor(Number(count) || 0));
    inv.transferCards = Math.min(999, inv.transferCards + n);
    save();
    notify('inventory');
    return inv.transferCards;
  }

  function useTransferCard() {
    const inv = ensureInventory();
    if (inv.transferCards <= 0) return { ok: false, transferCards: 0 };
    inv.transferCards -= 1;
    save();
    notify('inventory');
    return { ok: true, transferCards: inv.transferCards };
  }

  function buyTransferCard(cost = 60) {
    const price = Math.max(1, Math.floor(Number(cost) || 60));
    const tx = commitTransaction({
      txKey: makeId('wb_card'),
      type: 'adjustment',
      gameId: 'waterbomb',
      delta: -price,
      reason: `Water Bomb Transfer Card -${price.toLocaleString()} R`
    });
    if (!tx.ok) return { ok: false, transferCards: getTransferCards() };
    const inv = ensureInventory();
    inv.transferCards = Math.min(999, inv.transferCards + 1);
    save();
    notify('inventory');
    return { ok: true, transferCards: inv.transferCards, balanceAfter: tx.balanceAfter };
  }

  loadInitialState();

  return {
    getState,
    getGameRewardConfig,
    applyTransaction,
    recordGameOutcome,
    canClaimDailyLogin,
    claimDailyLogin,
    updateProfile,
    updateRewardsConfig,
    resetRewardsConfig,
    exportStateJson,
    importStateJson,
    resetAllData,
    getDailyMissions,
    recordMissionEvent,
    claimDailyMissionsReward,
    borrowFromPD,
    repayPDDebt,
    setPDAutoRepayRate,
    getTransferCards,
    addTransferCards,
    useTransferCard,
    buyTransferCard,
    subscribe
  };
}

export function getSafeLocalStorage() {
  try {
    if (typeof globalThis === 'undefined' || !globalThis.localStorage) return null;
    const ls = globalThis.localStorage;
    const testKey = '__rm_ls_test__';
    ls.setItem(testKey, '1');
    ls.removeItem(testKey);
    return ls;
  } catch {
    return null;
  }
}

export const store = createStore(getSafeLocalStorage());
