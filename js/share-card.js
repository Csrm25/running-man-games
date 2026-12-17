// Running Man Games — Universal Game Result Sharing System (True 4-Ratio PNG + Live WebGL Capture)
import { GAME_META } from './store.js?v=20261217z';
import { t, onLangChange } from './i18n.js?v=20261217z';

let lastSharedPayload = null;
let currentBlob = null;
let currentDataUrl = '';
let cachedLogoImg = null;

const RATIO_DIMS = {
  '16:9': { w: 1200, h: 675 },
  '1:1':  { w: 1080, h: 1080 },
  '4:5':  { w: 960,  h: 1200 },
  '9:16': { w: 720,  h: 1280 }
};

function getLogoImg() {
  if (cachedLogoImg) return Promise.resolve(cachedLogoImg);
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => { cachedLogoImg = im; res(im); };
    im.onerror = () => res(null);
    im.src = './assets/rm-logo-r.jpeg';
  });
}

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

    // Sample 5x5 grid to reject transparent or uniform solid-color blank canvases
    let nonTrans = 0;
    const lums = [];
    for (let gy = 1; gy <= 5; gy++) {
      for (let gx = 1; gx <= 5; gx++) {
        const px = tctx.getImageData(Math.floor((tmp.width * gx) / 6), Math.floor((tmp.height * gy) / 6), 1, 1).data;
        if (px[3] > 10) nonTrans += 1;
        lums.push(0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2]);
      }
    }
    if (nonTrans < 4) return '';
    const minL = Math.min(...lums);
    const maxL = Math.max(...lums);
    if (maxL - minL < 6) return '';
    return tmp.toDataURL('image/png');
  } catch {
    return '';
  }
}

function drawFallbackGameScene(ctx, gameId, x, y, w, h, logoImg) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.clip();

  const bg = ctx.createRadialGradient(x + w * 0.5, y + h * 0.45, 20, x + w * 0.5, y + h * 0.5, Math.max(w, h) * 0.7);
  bg.addColorStop(0, '#1d4ed8');
  bg.addColorStop(0.55, '#0f172a');
  bg.addColorStop(1, '#020617');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  const cx = x + w / 2;
  const cy = y + h / 2;

  if (logoImg) {
    const lr = 44;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + w - lr - 20, y + lr + 20, lr, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoImg, x + w - lr * 2 - 20, y + 20, lr * 2, lr * 2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + w - lr - 20, y + lr + 20, lr, 0, Math.PI * 2);
    ctx.stroke();
  }

  const meta = GAME_META[gameId] || { emoji: '🎮', name: gameId };
  ctx.font = `${Math.round(Math.min(w, h) * 0.28)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta.emoji, cx, cy - 16);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(meta.name, cx, cy + Math.round(Math.min(w, h) * 0.22));
  ctx.restore();
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = text.split(/\s+/);
  let line = '';
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1;
      line = words[i];
      if (lines >= maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, x, y + lines * lineHeight);
  }
}

function renderResultCanvas(data, snapImg, logoImg) {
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

  if (data.empty) {
    drawFallbackGameScene(ctx, data.gameId, artX, artY, artW, artH, logoImg);
  } else if (snapImg) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(artX, artY, artW, artH, 18);
    ctx.clip();
    const scale = Math.max(artW / snapImg.width, artH / snapImg.height);
    const dw = snapImg.width * scale;
    const dh = snapImg.height * scale;
    ctx.drawImage(snapImg, artX + (artW - dw) / 2, artY + (artH - dh) / 2, dw, dh);
    ctx.restore();
    ctx.strokeStyle = data.won ? 'rgba(74, 222, 128, 0.5)' : 'rgba(248, 113, 113, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(artX, artY, artW, artH, 18);
    ctx.stroke();
  } else {
    drawFallbackGameScene(ctx, data.gameId, artX, artY, artW, artH, logoImg);
  }

  // Info block
  const infoX = 44;
  const infoMaxW = isLandscape ? 430 : W - 88;
  let curY = isLandscape ? 140 : artY + artH + 56;
  const meta = GAME_META[data.gameId] || { emoji: '🎮', name: data.gameId };

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${isLandscape ? 32 : 34}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(`${meta.emoji} ${meta.name}`, infoX, curY, infoMaxW);
  curY += 26;

  if (data.empty) {
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(t('share.notPlayedTitle'), infoX, curY + 32);
    curY += 72;
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '21px system-ui, -apple-system, sans-serif';
    drawWrappedText(ctx, t('share.notPlayedSub', { game: meta.name }), infoX, curY, infoMaxW, 30, 4);
    ctx.fillStyle = '#64748b';
    ctx.font = '18px system-ui, -apple-system, sans-serif';
    ctx.fillText('https://csrm25.github.io/running-man-games/', 44, H - 36);
    return canvas;
  }

  // Dynamic-width Outcome pill
  const statusText = data.won ? t('share.victory') : t('share.defeat');
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  const pillW = Math.min(infoMaxW, Math.ceil(ctx.measureText(statusText).width) + 44);
  ctx.fillStyle = data.won ? '#22c55e' : '#ef4444';
  ctx.beginPath();
  ctx.roundRect(infoX, curY, pillW, 52, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(statusText, infoX + 22, curY + 35);
  curY += 98;

  const hideName = document.getElementById('rm-share-hide-name')?.checked;
  const hideBal = document.getElementById('rm-share-hide-bal')?.checked;

  if (!hideName) {
    const rawName = (!data.playerName || data.playerName === 'RM 挑戰者') ? t('member.challenger') : data.playerName;
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${data.avatar || '🏃'} ${rawName}`, infoX, curY, infoMaxW);
    curY += 52;
  }

  const sign = data.delta >= 0 ? '+' : '';
  ctx.fillStyle = data.delta >= 0 ? '#4ade80' : '#f87171';
  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${sign}${data.delta} R`, infoX, curY);
  curY += 44;

  if (!hideBal) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '22px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${t('share.balanceLabel')}: ${data.balance} R`, infoX, curY);
    curY += 34;
  }

  const cap = (document.getElementById('rm-share-caption')?.value || data.detail || '').trim();
  if (cap) {
    ctx.fillStyle = '#facc15';
    ctx.font = '21px system-ui, -apple-system, sans-serif';
    drawWrappedText(ctx, cap, infoX, curY, infoMaxW, 28, 3);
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
        <button type="button" class="hub-close-btn" id="rm-share-close" aria-label="${t('bx.close')}">✕</button>
      </div>
      <div class="hub-modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:10px;">
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; font-size:0.8rem;">
          <select id="rm-share-ratio" class="studio-select" style="padding:4px 8px;">
            <option value="16:9" selected>16:9 (1200×675)</option>
            <option value="1:1">1:1 (1080×1080)</option>
            <option value="4:5">4:5 (960×1200)</option>
            <option value="9:16">9:16 (720×1280)</option>
          </select>
          <label style="display:flex; align-items:center; gap:4px; cursor:pointer;"><input type="checkbox" id="rm-share-hide-name" /> <span id="rm-share-hide-name-lbl"></span></label>
          <label style="display:flex; align-items:center; gap:4px; cursor:pointer;"><input type="checkbox" id="rm-share-hide-bal" /> <span id="rm-share-hide-bal-lbl"></span></label>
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
      lastSharedPayload = null; currentBlob = null; currentDataUrl = '';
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
  if (lastSharedPayload && lastSharedPayload.gameId !== payload.gameId) {
    currentBlob = null; currentDataUrl = '';
  }
  lastSharedPayload = payload;
  const modal = ensureShareModal();

  document.getElementById('rm-share-title').textContent = t('share.modalTitle');
  document.getElementById('rm-share-sub').textContent = t('share.modalSub');
  document.getElementById('rm-share-close').setAttribute('aria-label', t('bx.close'));
  document.getElementById('rm-share-hide-name-lbl').textContent = t('share.hideName');
  document.getElementById('rm-share-hide-bal-lbl').textContent = t('share.hideBal');
  document.getElementById('rm-share-caption').placeholder = t('share.captionPh');

  const nativeBtn = document.getElementById('rm-share-native-btn');
  nativeBtn.textContent = t('share.nativeBtn');
  nativeBtn.style.display = navigator.share ? '' : 'none';
  const dlBtn = document.getElementById('rm-share-dl-btn');
  const ctBtn = document.getElementById('rm-share-copy-text-btn');
  dlBtn.textContent = t('share.downloadBtn');
  ctBtn.textContent = t('share.copyTextBtn');
  dlBtn.disabled = Boolean(payload.empty);
  ctBtn.disabled = Boolean(payload.empty);
  if (payload.empty) nativeBtn.style.display = 'none';
  document.getElementById('rm-share-copy-link-btn').textContent = t('share.copyLinkBtn');
  document.getElementById('rm-share-feedback').textContent = '';

  const snapUrl = payload.empty ? '' : (payload.snapshot || captureGameSnapshot(payload.gameId));
  const loadSnap = new Promise((res) => {
    if (!snapUrl) return res(null);
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = snapUrl;
  });

  Promise.all([loadSnap, getLogoImg()]).then(([snapImg, logoImg]) => {
    const canvas = renderResultCanvas(payload, snapImg, logoImg);
    currentDataUrl = canvas.toDataURL('image/png');
    document.getElementById('rm-share-preview').src = currentDataUrl;
    canvas.toBlob((blob) => { currentBlob = blob; }, 'image/png');
  });

  modal.hidden = false;
  modal.style.display = 'flex';
}

onLangChange(() => {
  const modal = document.getElementById('rm-share-modal');
  if (modal && !modal.hidden && lastSharedPayload) {
    openShareModal(lastSharedPayload);
  }
});
