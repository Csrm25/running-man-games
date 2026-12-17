// Running Man Games — Universal Game Result Sharing System (True 4-Ratio PNG + Live Caption + Privacy)
import { GAME_META } from './store.js?v=20261217x';
import { t, onLangChange } from './i18n.js?v=20261217x';

let lastSharedPayload = null;
let currentBlob = null;
let currentDataUrl = '';

const RATIO_DIMS = {
  '16:9': { w: 1200, h: 675 },
  '1:1':  { w: 1080, h: 1080 },
  '4:5':  { w: 960,  h: 1200 },
  '9:16': { w: 720,  h: 1280 }
};

export function captureGameSnapshot(gameId) {
  try {
    const section = document.getElementById(`tab-${gameId}`);
    if (!section) return '';
    const canvas = section.querySelector('canvas');
    if (!canvas || canvas.width === 0 || canvas.height === 0) return '';
    const tmp = document.createElement('canvas');
    tmp.width = 960;
    tmp.height = 540;
    const tctx = tmp.getContext('2d');
    tctx.drawImage(canvas, 0, 0, tmp.width, tmp.height);
    const px = tctx.getImageData(480, 270, 1, 1).data;
    if (px[0] === 0 && px[1] === 0 && px[2] === 0 && px[3] === 0) return '';
    return tmp.toDataURL('image/png');
  } catch {
    return '';
  }
}

function drawFallbackGameScene(ctx, gameId, x, y, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.clip();
  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, '#1e293b');
  bg.addColorStop(1, '#0f172a');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  const cx = x + w / 2;
  const cy = y + h / 2;
  const meta = GAME_META[gameId] || { emoji: '🎮' };
  ctx.font = `${Math.round(Math.min(w, h) * 0.32)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta.emoji, cx, cy);
  ctx.restore();
}

function renderResultCanvas(data, snapImg, charImg) {
  const ratio = document.getElementById('rm-share-ratio')?.value || '16:9';
  const { w: W, h: H } = RATIO_DIMS[ratio] || RATIO_DIMS['16:9'];
  const isLandscape = ratio === '16:9';

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, data.won ? '#064e3b' : '#450a0a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Outer border
  ctx.strokeStyle = data.won ? '#4ade80' : '#f87171';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  // Header
  ctx.fillStyle = '#facc15';
  ctx.font = `bold ${isLandscape ? 26 : 24}px system-ui, -apple-system, sans-serif`;
  ctx.fillText('🏃 RUNNING MAN GAMES 2.0', 44, 62);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(data.dateStr || '', W - 44, 62);
  ctx.textAlign = 'left';

  // Artwork box
  const artX = isLandscape ? 500 : 44;
  const artY = isLandscape ? 92 : 88;
  const artW = isLandscape ? W - 544 : W - 88;
  const artH = isLandscape ? H - 140 : Math.round(H * 0.42);

  if (snapImg) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(artX, artY, artW, artH, 18);
    ctx.clip();
    const scale = Math.max(artW / snapImg.width, artH / snapImg.height);
    const dw = snapImg.width * scale;
    const dh = snapImg.height * scale;
    ctx.drawImage(snapImg, artX + (artW - dw) / 2, artY + (artH - dh) / 2, dw, dh);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(artX, artY, artW, artH, 18);
    ctx.stroke();
  } else {
    drawFallbackGameScene(ctx, data.gameId, artX, artY, artW, artH);
  }

  // Optional uploaded character overlay
  if (charImg) {
    const cw = Math.round(artH * 0.34);
    const ch = Math.round(cw * 1.25);
    const cx = artX + artW - cw - 16;
    const cy = artY + artH - ch - 16;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 14);
    ctx.clip();
    ctx.drawImage(charImg, cx, cy, cw, ch);
    ctx.restore();
  }

  // Info block
  const infoX = 44;
  let curY = isLandscape ? 140 : artY + artH + 56;
  const meta = GAME_META[data.gameId] || { emoji: '🎮', name: data.gameId };

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${isLandscape ? 34 : 36}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(`${meta.emoji} ${meta.name}`.slice(0, 22), infoX, curY);
  curY += 28;

  // Outcome pill
  const statusText = data.won ? t('share.victory') : t('share.defeat');
  ctx.fillStyle = data.won ? '#22c55e' : '#ef4444';
  ctx.beginPath();
  ctx.roundRect(infoX, curY, 320, 54, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(statusText, infoX + 20, curY + 37);
  curY += 102;

  const hideName = document.getElementById('rm-share-hide-name')?.checked;
  const hideBal = document.getElementById('rm-share-hide-bal')?.checked;

  if (!hideName) {
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${data.avatar} ${data.playerName}`.slice(0, 22), infoX, curY);
    curY += 54;
  }

  const sign = data.delta >= 0 ? '+' : '';
  ctx.fillStyle = data.delta >= 0 ? '#4ade80' : '#f87171';
  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${sign}${data.delta} R`, infoX, curY);
  curY += 46;

  if (!hideBal) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '22px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${t('share.balanceLabel')}: ${data.balance} R`, infoX, curY);
    curY += 36;
  }

  const cap = (document.getElementById('rm-share-caption')?.value || data.detail || '').trim();
  if (cap) {
    ctx.fillStyle = '#facc15';
    ctx.font = '22px system-ui, -apple-system, sans-serif';
    ctx.fillText(cap.slice(0, 34), infoX, curY);
  }

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.fillText('https://csrm25.github.io/running-man-games/', 44, H - 36);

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
    <div class="hub-modal" style="max-width:580px;">
      <div class="hub-modal-head">
        <div>
          <h2 id="rm-share-title"></h2>
          <p class="hub-sub" id="rm-share-sub"></p>
        </div>
        <button type="button" class="hub-close-btn" id="rm-share-close" aria-label="Close">✕</button>
      </div>
      <div class="hub-modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:10px;">
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; font-size:0.8rem;">
          <select id="rm-share-ratio" class="studio-select" style="padding:4px 8px;">
            <option value="16:9" selected>16:9 (1200×675)</option>
            <option value="1:1">1:1 (1080×1080)</option>
            <option value="4:5">4:5 (960×1200)</option>
            <option value="9:16">9:16 (720×1280)</option>
          </select>
          <label style="display:flex; align-items:center; gap:4px; cursor:pointer;"><input type="checkbox" id="rm-share-hide-name" /> ${t('share.hideName')}</label>
          <label style="display:flex; align-items:center; gap:4px; cursor:pointer;"><input type="checkbox" id="rm-share-hide-bal" /> ${t('share.hideBal')}</label>
        </div>
        <input type="text" id="rm-share-caption" class="studio-input" maxlength="60" placeholder="${t('share.captionPh')}" style="padding:6px 10px; font-size:0.84rem;" />
        <img id="rm-share-preview" alt="Result Card" style="width:100%; max-height:320px; object-fit:contain; border-radius:12px; border:1px solid rgba(148,163,184,0.3);" />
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
    const txt = `${meta.emoji} ${meta.name} — ${lastSharedPayload.won ? t('share.victory') : t('share.defeat')} (${sign}${lastSharedPayload.delta} R) | https://csrm25.github.io/running-man-games/`;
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
    try {
      if (currentBlob && navigator.canShare) {
        const file = new File([currentBlob], `running-man-${lastSharedPayload.gameId}.png`, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ title: 'Running Man Games 2.0', files: [file] });
          return;
        }
      }
      await navigator.share({ title: 'Running Man Games 2.0', url: 'https://csrm25.github.io/running-man-games/' });
    } catch {}
  });

  ['rm-share-ratio', 'rm-share-hide-name', 'rm-share-hide-bal'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      if (lastSharedPayload) openShareModal(lastSharedPayload);
    });
  });
  document.getElementById('rm-share-caption')?.addEventListener('input', () => {
    if (lastSharedPayload) openShareModal(lastSharedPayload);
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

  const snapUrl = payload.snapshot || captureGameSnapshot(payload.gameId);
  const img = new Image();
  const finalize = (loadedImg) => {
    const canvas = renderResultCanvas(payload, loadedImg, null);
    currentDataUrl = canvas.toDataURL('image/png');
    document.getElementById('rm-share-preview').src = currentDataUrl;
    canvas.toBlob((blob) => { currentBlob = blob; }, 'image/png');
  };
  if (snapUrl) {
    img.onload = () => finalize(img);
    img.onerror = () => finalize(null);
    img.src = snapUrl;
  } else {
    finalize(null);
  }

  modal.hidden = false;
  modal.style.display = 'flex';
}

onLangChange(() => {
  const modal = document.getElementById('rm-share-modal');
  if (modal && !modal.hidden && lastSharedPayload) {
    openShareModal(lastSharedPayload);
  }
});
