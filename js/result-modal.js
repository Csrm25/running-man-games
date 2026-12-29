// Shared Post-Game Result Sheet (all 12 Running Man games)
// Single-layer royal-blue Liquid Glass, zero nested backdrop-filter,
// compositor-only transform/opacity entrance (120Hz safe), iOS 15 Safari compatible.

import { t } from './i18n.js?v=20261230g';
import { GAME_META } from './store.js?v=20261230g';

let openTimer = null;
let backdropEl = null;
let keyHandlerBound = false;

function formatSignedCoins(n) {
  const num = Number(n) || 0;
  const absStr = Math.abs(num).toLocaleString();
  if (num > 0) return `+${absStr} R`;
  if (num < 0) return `-${absStr} R`;
  return '0 R';
}

function ensureBackdrop() {
  if (backdropEl && backdropEl.isConnected) return backdropEl;
  const el = document.createElement('div');
  el.id = 'rm-result-modal';
  el.className = 'hub-modal-backdrop rm-result-backdrop';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'rm-result-title');
  el.hidden = true;
  el.style.display = 'none';
  el.addEventListener('click', (e) => {
    if (e.target === el) hideResultModal();
  });
  document.body.appendChild(el);
  backdropEl = el;

  if (!keyHandlerBound) {
    keyHandlerBound = true;
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdropEl && !backdropEl.hidden) {
        hideResultModal();
      }
    });
  }
  return el;
}

export function hideResultModal() {
  if (openTimer) {
    clearTimeout(openTimer);
    openTimer = null;
  }
  if (!backdropEl) return;
  backdropEl.hidden = true;
  backdropEl.style.display = 'none';
  backdropEl.classList.remove('is-open');
  window.__rmSyncModalOpenState?.();
}

export function showResultModal(payload, handlers = {}) {
  if (!payload || typeof document === 'undefined') return;
  if (openTimer) {
    clearTimeout(openTimer);
    openTimer = null;
  }

  const backdrop = ensureBackdrop();
  const gameId = payload.gameId || 'pirate';
  const meta = GAME_META[gameId] || { emoji: '🎮', name: gameId };
  const gameTitle = t(`hub.title.${gameId}`) || meta.name || gameId;

  const isDraw = payload.outcome === 'draw';
  const isWin = !isDraw && Boolean(payload.won);
  const badgeText = isDraw ? t('res.drawBadge') : (isWin ? t('res.winBadge') : t('res.loseBadge'));
  const reactLine = isDraw ? t('res.drawLine') : (isWin ? t('res.winLine') : t('res.loseLine'));
  const deltaNum = Number(payload.delta) || 0;
  const balNum = Number(payload.balance) || 0;
  const streakNum = Number(payload.streak) || 0;
  const toneClass = isDraw ? 'is-draw' : (isWin ? 'is-win' : 'is-loss');

  backdrop.innerHTML = '';

  const card = document.createElement('div');
  card.className = `rm-result-card ${toneClass}`;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'rm-result-close';
  closeBtn.setAttribute('aria-label', t('bx.close'));
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', hideResultModal);
  card.appendChild(closeBtn);

  const badge = document.createElement('div');
  badge.className = 'rm-result-badge';
  badge.textContent = badgeText;
  card.appendChild(badge);

  const title = document.createElement('h2');
  title.id = 'rm-result-title';
  title.className = 'rm-result-title';
  title.textContent = `${meta.emoji || '🎮'} ${gameTitle}`;
  card.appendChild(title);

  const line = document.createElement('p');
  line.className = 'rm-result-line';
  line.textContent = payload.detail ? `${payload.detail} · ${reactLine}` : reactLine;
  card.appendChild(line);

  const stats = document.createElement('div');
  stats.className = 'rm-result-stats';

  const mkStat = (label, value, extraClass = '') => {
    const cell = document.createElement('div');
    cell.className = `rm-result-stat${extraClass ? ` ${extraClass}` : ''}`;
    const lbl = document.createElement('span');
    lbl.className = 'rm-result-stat-lbl';
    lbl.textContent = label;
    const val = document.createElement('strong');
    val.className = 'rm-result-stat-val mono-num';
    val.textContent = value;
    cell.appendChild(lbl);
    cell.appendChild(val);
    return cell;
  };

  stats.appendChild(mkStat(t('res.statCoins'), formatSignedCoins(deltaNum), deltaNum > 0 ? 'is-pos' : deltaNum < 0 ? 'is-neg' : ''));
  stats.appendChild(mkStat(t('res.statBal'), `${balNum.toLocaleString()} R`));
  if (streakNum > 0) {
    stats.appendChild(mkStat(t('res.statStreak'), `🔥 ${streakNum}`));
  }
  card.appendChild(stats);

  const actions = document.createElement('div');
  actions.className = 'rm-result-actions';

  const mkBtn = (text, cls, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    b.addEventListener('click', () => {
      hideResultModal();
      fn?.();
    });
    return b;
  };

  actions.appendChild(mkBtn(t('nav.rematch'), 'btn-3d btn-green rm-result-btn rm-result-btn-primary', handlers.onRematch));
  actions.appendChild(mkBtn(t('share.btn'), 'btn-3d btn-gold rm-result-btn', handlers.onShare));
  actions.appendChild(mkBtn(t('nav.nextGame'), 'btn-3d rm-result-btn', handlers.onNextGame));
  actions.appendChild(mkBtn(t('res.backHub'), 'chip-toggle rm-result-btn rm-result-btn-ghost', handlers.onBackHub));
  card.appendChild(actions);

  backdrop.appendChild(card);
  backdrop.hidden = false;
  backdrop.style.display = 'flex';
  // Trigger compositor-only entrance on next frame
  requestAnimationFrame(() => {
    backdrop.classList.add('is-open');
  });
  window.__rmSyncModalOpenState?.();
}

export function scheduleResultModal(payload, handlers = {}, delayMs = 950) {
  if (openTimer) {
    clearTimeout(openTimer);
    openTimer = null;
  }
  openTimer = setTimeout(() => {
    openTimer = null;
    showResultModal(payload, handlers);
  }, Math.max(0, delayMs));
}
