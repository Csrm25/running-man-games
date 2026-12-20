// Progressive RM-Member Difficulty Ladder (Lv.1 -> Lv.5 Boss)
import { t } from './i18n.js?v=20261220by';
const LADDER_STORAGE_KEY = 'rm_ladder_progress_v1';

export const RM_LADDER_STAGES = [
  {
    level: 1,
    id: 'sukjin',
    get name() { return t('member.sukjin'); },
    emoji: '👃',
    get label() { return `Lv.1 ${t('member.sukjin')} 👃`; },
    multiplier: 1.0,
    aiThinkMs: 1350,
    sweetSpotWidth: 0.22,
    aiAccuracy: 0.45,
    turnLimitSec: 0,
  },
  {
    level: 2,
    id: 'haha',
    get name() { return t('member.haha'); },
    emoji: '🕶️',
    get label() { return `Lv.2 ${t('member.haha')} 🕶️`; },
    multiplier: 1.2,
    aiThinkMs: 1180,
    sweetSpotWidth: 0.19,
    aiAccuracy: 0.58,
    turnLimitSec: 0,
  },
  {
    level: 3,
    id: 'kwangsoo',
    get name() { return t('member.kwangsoo'); },
    emoji: '🦒',
    get label() { return `Lv.3 ${t('member.kwangsoo')} 🦒`; },
    multiplier: 1.5,
    aiThinkMs: 1020,
    sweetSpotWidth: 0.16,
    aiAccuracy: 0.68,
    turnLimitSec: 0,
  },
  {
    level: 4,
    id: 'jaesuk',
    get name() { return t('member.jaesuk'); },
    emoji: '🦗',
    get label() { return `Lv.4 ${t('member.jaesuk')} 🦗`; },
    multiplier: 2.0,
    aiThinkMs: 880,
    sweetSpotWidth: 0.13,
    aiAccuracy: 0.78,
    turnLimitSec: 5,
  },
  {
    level: 5,
    id: 'jongkook',
    get name() { return t('member.jongkook'); },
    emoji: '🐯',
    get label() { return `Lv.5 Boss ${t('member.jongkook')} 🐯`; },
    multiplier: 2.5,
    aiThinkMs: 720,
    sweetSpotWidth: 0.10,
    aiAccuracy: 0.88,
    turnLimitSec: 5,
  },
];

function getSafeStorage() {
  try {
    if (typeof globalThis === 'undefined' || !globalThis.localStorage) return null;
    const ls = globalThis.localStorage;
    const k = '__rm_ladder_test__';
    ls.setItem(k, '1');
    ls.removeItem(k);
    return ls;
  } catch {
    return null;
  }
}

function readAllProgress() {
  const ls = getSafeStorage();
  if (!ls) return {};
  try {
    const raw = ls.getItem(LADDER_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllProgress(data) {
  const ls = getSafeStorage();
  if (!ls) return;
  try {
    ls.setItem(LADDER_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export function getStageConfig(level) {
  const idx = Math.max(0, Math.min(RM_LADDER_STAGES.length - 1, (Number(level) || 1) - 1));
  return RM_LADDER_STAGES[idx];
}

export function getLadderState(gameId) {
  const all = readAllProgress();
  const cur = all[gameId] || {};
  const unlockedLevel = Math.max(1, Math.min(5, Number(cur.unlockedLevel) || 1));
  const bestLevel = Math.max(0, Math.min(5, Number(cur.bestLevel) || 0));
  const selectedLevel = Math.max(1, Math.min(unlockedLevel, Number(cur.selectedLevel) || unlockedLevel));
  const lossStreak = Math.max(0, Number(cur.lossStreak) || 0);
  return { unlockedLevel, bestLevel, selectedLevel, lossStreak };
}

export function selectLadderLevel(gameId, level) {
  const all = readAllProgress();
  const st = getLadderState(gameId);
  const clamped = Math.max(1, Math.min(st.unlockedLevel, Number(level) || 1));
  all[gameId] = { ...st, selectedLevel: clamped };
  writeAllProgress(all);
  return all[gameId];
}

export function recordLadderOutcome(gameId, level, won) {
  const all = readAllProgress();
  const st = getLadderState(gameId);
  const lv = Math.max(1, Math.min(5, Number(level) || st.selectedLevel));
  let { unlockedLevel, bestLevel, lossStreak } = st;
  let unlockedNext = false;
  if (won) {
    lossStreak = 0;
    if (lv > bestLevel) bestLevel = lv;
    if (lv >= unlockedLevel && unlockedLevel < 5) {
      unlockedLevel = lv + 1;
      unlockedNext = true;
    }
  } else {
    lossStreak += 1;
  }
  all[gameId] = {
    unlockedLevel,
    bestLevel,
    selectedLevel: lv,
    lossStreak,
  };
  writeAllProgress(all);
  return { ...all[gameId], unlockedNext };
}

export function renderLadderControls({ containerEl, gameId, onLevelChange }) {
  if (!containerEl) return null;
  let wrap = containerEl.querySelector(`.rm-ladder-wrap[data-game="${gameId}"]`);
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.className = 'rm-ladder-wrap';
    wrap.dataset.game = gameId;
    containerEl.prepend(wrap);
  }
  const st = getLadderState(gameId);
  const optionsHtml = RM_LADDER_STAGES.map((s) => {
    const locked = s.level > st.unlockedLevel;
    const selected = s.level === st.selectedLevel ? 'selected' : '';
    const disabled = locked ? 'disabled' : '';
    const lockTag = locked ? ' 🔒' : '';
    return `<option value="${s.level}" ${selected} ${disabled}>${s.label} (${s.multiplier.toFixed(1)}x)${lockTag}</option>`;
  }).join('');

  const showWarmup = st.lossStreak >= 2 && st.selectedLevel > 1;
  wrap.innerHTML = `
    <select class="studio-select rm-ladder-select" aria-label="${t('ladder.ariaLabel')}">${optionsHtml}</select>
    ${showWarmup ? `<button type="button" class="chip-toggle rm-ladder-hint" title="${t('ladder.warmupTitle')}">${t('ladder.warmup')}</button>` : ''}
  `;

  const sel = wrap.querySelector('.rm-ladder-select');
  sel?.addEventListener('change', () => {
    const nextLv = Number(sel.value) || 1;
    const updated = selectLadderLevel(gameId, nextLv);
    onLevelChange?.(getStageConfig(updated.selectedLevel), updated);
  });

  const hintBtn = wrap.querySelector('.rm-ladder-hint');
  hintBtn?.addEventListener('click', () => {
    const updated = selectLadderLevel(gameId, Math.max(1, st.selectedLevel - 1));
    renderLadderControls({ containerEl, gameId, onLevelChange });
    onLevelChange?.(getStageConfig(updated.selectedLevel), updated);
  });

  return wrap;
}
