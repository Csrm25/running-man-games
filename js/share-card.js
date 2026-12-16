// Running Man Games — Universal Game Result Sharing System (PNG Card + Web Share API)
import { GAME_META } from './store.js?v=20261216l';
import { t, onLangChange } from './i18n.js?v=20261216l';

let lastSharedPayload = null;
let currentBlob = null;
let currentDataUrl = '';

function renderResultCanvas(data) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext('2d');

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 1200, 675);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.55, '#1e293b');
  grad.addColorStop(1, data.won ? '#064e3b' : '#450a0a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 675);

  // Subtle decorative border
  ctx.strokeStyle = data.won ? '#4ade80' : '#f87171';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 1152, 627);

  // Header branding
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
  ctx.fillText('🏃 RUNNING MAN GAMES 2.0', 64, 86);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(data.dateStr, 1136, 86);
  ctx.textAlign = 'left';

  // Game title
  const meta = GAME_META[data.gameId] || { emoji: '🎮', name: data.gameId };
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${meta.emoji} ${meta.name}`, 64, 175);

  // Outcome badge
  const statusText = data.won ? t('share.victory') : t('share.defeat');
  ctx.fillStyle = data.won ? '#22c55e' : '#ef4444';
  ctx.beginPath();
  ctx.roundRect(64, 215, 320, 68, 16);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(statusText, 92, 260);

  // Player & Stats card
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.roundRect(64, 315, 1072, 260, 20);
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${data.avatar} ${data.playerName}`, 96, 378);

  const sign = data.delta >= 0 ? '+' : '';
  ctx.fillStyle = data.delta >= 0 ? '#4ade80' : '#f87171';
  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${t('share.coinsLabel')}: ${sign}${data.delta} R`, 96, 448);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '26px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${t('share.balanceLabel')}: ${data.balance} R`, 96, 502);
  if (data.detail) {
    ctx.fillText(`${t('share.detailLabel')}: ${data.detail}`, 96, 544);
  }

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '20px system-ui, -apple-system, sans-serif';
  ctx.fillText('https://csrm25.github.io/running-man-games/', 64, 622);

  return canvas;
}

function ensureShareModal() {
  let modal = document.getElementById('rm-share-modal');
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'rm-share-modal';
  modal.className = 'hub-modal-backdrop';
  modal.hidden = true;
  modal.innerHTML = `
    <div class="hub-modal" style="max-width:560px;">
      <div class="hub-modal-head">
        <div>
          <h2 id="rm-share-title"></h2>
          <p class="hub-sub" id="rm-share-sub"></p>
        </div>
        <button type="button" class="hub-close-btn" id="rm-share-close" aria-label="Close">✕</button>
      </div>
      <div class="hub-modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:12px;">
        <img id="rm-share-preview" alt="Result Card" style="width:100%; border-radius:12px; border:1px solid rgba(148,163,184,0.3);" />
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <button type="button" class="btn-3d btn-green" id="rm-share-native-btn" style="padding:10px;"></button>
          <button type="button" class="btn-3d btn-gold" id="rm-share-dl-btn" style="padding:10px;"></button>
          <button type="button" class="chip-toggle" id="rm-share-copy-text-btn" style="padding:10px;"></button>
          <button type="button" class="chip-toggle" id="rm-share-copy-link-btn" style="padding:10px;"></button>
        </div>
        <div id="rm-share-feedback" style="font-size:0.82rem; color:#4ade80; text-align:center; min-height:18px;"></div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.id === 'rm-share-close') {
      modal.hidden = true;
      modal.style.display = 'none';
    }
  });

  document.getElementById('rm-share-dl-btn').addEventListener('click', () => {
    if (!currentDataUrl) return;
    const a = document.createElement('a');
    a.href = currentDataUrl;
    a.download = `running-man-${lastSharedPayload?.gameId || 'result'}.png`;
    a.click();
  });

  document.getElementById('rm-share-copy-text-btn').addEventListener('click', async () => {
    if (!lastSharedPayload) return;
    const meta = GAME_META[lastSharedPayload.gameId] || { emoji: '🎮', name: lastSharedPayload.gameId };
    const sign = lastSharedPayload.delta >= 0 ? '+' : '';
    const txt = `${meta.emoji} ${meta.name} — ${lastSharedPayload.won ? t('share.victory') : t('share.defeat')} (${sign}${lastSharedPayload.delta} R) | ${lastSharedPayload.playerName} | https://csrm25.github.io/running-man-games/`;
    await navigator.clipboard?.writeText(txt).catch(() => {});
    const fb = document.getElementById('rm-share-feedback');
    if (fb) fb.textContent = t('share.copiedText');
  });

  document.getElementById('rm-share-copy-link-btn').addEventListener('click', async () => {
    await navigator.clipboard?.writeText('https://csrm25.github.io/running-man-games/').catch(() => {});
    const fb = document.getElementById('rm-share-feedback');
    if (fb) fb.textContent = t('share.copiedLink');
  });

  document.getElementById('rm-share-native-btn').addEventListener('click', async () => {
    if (!lastSharedPayload || !navigator.share) return;
    const meta = GAME_META[lastSharedPayload.gameId] || { emoji: '🎮', name: lastSharedPayload.gameId };
    const sign = lastSharedPayload.delta >= 0 ? '+' : '';
    const text = `${meta.emoji} ${meta.name} — ${lastSharedPayload.won ? t('share.victory') : t('share.defeat')} (${sign}${lastSharedPayload.delta} R)`;
    try {
      if (currentBlob && navigator.canShare) {
        const file = new File([currentBlob], `running-man-${lastSharedPayload.gameId}.png`, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ title: 'Running Man Games 2.0', text, files: [file] });
          return;
        }
      }
      await navigator.share({ title: 'Running Man Games 2.0', text, url: 'https://csrm25.github.io/running-man-games/' });
    } catch {
      // User cancelled share sheet
    }
  });

  return modal;
}

export function openShareModal(payload) {
  if (!payload) return;
  lastSharedPayload = payload;
  const modal = ensureShareModal();

  document.getElementById('rm-share-title').textContent = t('share.modalTitle');
  document.getElementById('rm-share-sub').textContent = t('share.modalSub');
  const nativeBtn = document.getElementById('rm-share-native-btn');
  nativeBtn.textContent = t('share.nativeBtn');
  nativeBtn.style.display = navigator.share ? '' : 'none';
  document.getElementById('rm-share-dl-btn').textContent = t('share.downloadBtn');
  document.getElementById('rm-share-copy-text-btn').textContent = t('share.copyTextBtn');
  document.getElementById('rm-share-copy-link-btn').textContent = t('share.copyLinkBtn');
  document.getElementById('rm-share-feedback').textContent = '';

  const canvas = renderResultCanvas(payload);
  currentDataUrl = canvas.toDataURL('image/png');
  document.getElementById('rm-share-preview').src = currentDataUrl;
  canvas.toBlob((blob) => { currentBlob = blob; }, 'image/png');

  modal.hidden = false;
  modal.style.display = 'flex';
}

onLangChange(() => {
  const modal = document.getElementById('rm-share-modal');
  if (modal && !modal.hidden && lastSharedPayload) {
    openShareModal(lastSharedPayload);
  }
});
