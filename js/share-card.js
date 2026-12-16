// Running Man Games — Universal Game Result Sharing System (Live Canvas Capture + Game-Specific Artwork)
import { GAME_META } from './store.js?v=20261216u';
import { t, onLangChange } from './i18n.js?v=20261216u';

let lastSharedPayload = null;

const BASE_URL = 'https://csrm25.github.io/running-man-games/';

function encodeResultPayload(p) {
  const mini = {
    id: p.id || ('RM' + Date.now().toString(36).toUpperCase()),
    g: String(p.gameId || 'pirate'),
    w: p.won ? 1 : 0,
    d: Number(p.delta) || 0,
    b: Number(p.balance) || 0,
    n: String(p.playerName || 'RM').slice(0, 24),
    a: String(p.avatar || '🏃').slice(0, 4),
    dt: String(p.detail || '').slice(0, 40),
    ts: String(p.dateStr || '')
  };
  const bytes = new TextEncoder().encode(JSON.stringify(mini));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeResultPayload(token) {
  try {
    if (!token || token.length > 600) return null;
    const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const obj = JSON.parse(new TextDecoder().decode(bytes));
    if (!obj || typeof obj !== 'object' || !GAME_META[obj.g]) return null;
    return {
      id: String(obj.id || ''),
      gameId: obj.g,
      won: Boolean(obj.w),
      delta: Number.isFinite(Number(obj.d)) ? Number(obj.d) : 0,
      balance: Number.isFinite(Number(obj.b)) ? Number(obj.b) : 0,
      playerName: String(obj.n || 'RM').slice(0, 24),
      avatar: String(obj.a || '🏃').slice(0, 4),
      detail: String(obj.dt || '').slice(0, 40),
      dateStr: String(obj.ts || ''),
      fromUrl: true
    };
  } catch {
    return null;
  }
}

function getShareUrl(payload) {
  return `${BASE_URL}?r=${encodeResultPayload(payload)}`;
}

let currentBlob = null;
let currentDataUrl = '';

export function captureGameSnapshot(gameId) {
  try {
    const section = document.getElementById(`tab-${gameId}`);
    if (!section) return '';
    const canvas = section.querySelector('canvas');
    if (!canvas || canvas.width === 0 || canvas.height === 0) return '';
    const tmp = document.createElement('canvas');
    tmp.width = 720;
    tmp.height = 405;
    const tctx = tmp.getContext('2d');
    tctx.drawImage(canvas, 0, 0, tmp.width, tmp.height);
    // Check if non-blank (sample center pixel)
    const px = tctx.getImageData(360, 202, 1, 1).data;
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

  if (gameId === 'pirate') {
    ctx.fillStyle = '#92400e';
    ctx.beginPath(); ctx.roundRect(cx - 80, cy - 90, 160, 190, 24); ctx.fill();
    ctx.fillStyle = '#d97706';
    ctx.fillRect(cx - 84, cy - 45, 168, 16);
    ctx.fillRect(cx - 84, cy + 35, 168, 16);
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(cx - 140, cy - 20); ctx.lineTo(cx - 60, cy - 10); ctx.stroke();
    ctx.strokeStyle = '#3b82f6';
    ctx.beginPath(); ctx.moveTo(cx + 140, cy + 20); ctx.lineTo(cx + 60, cy + 10); ctx.stroke();
  } else if (gameId === 'bokbulbok') {
    ctx.fillStyle = '#78350f';
    ctx.beginPath(); ctx.roundRect(cx - 150, cy + 20, 300, 70, 14); ctx.fill();
    [-80, 0, 80].forEach((ox, idx) => {
      ctx.fillStyle = idx === 1 ? '#f59e0b' : '#fef3c7';
      ctx.beginPath(); ctx.ellipse(cx + ox, cy + 10, 32, 42, 0, 0, Math.PI * 2); ctx.fill();
    });
  } else if (gameId === 'ddakji') {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(cx - 110, cy - 50, 95, 95);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(cx + 15, cy - 30, 95, 95);
  } else if (gameId === 'dart') {
    [110, 80, 50, 22].forEach((r, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#ef4444' : '#f8fafc';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    });
  } else if (gameId === 'tugofwar') {
    ctx.strokeStyle = '#d97706'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(x + 40, cy); ctx.lineTo(x + w - 40, cy); ctx.stroke();
    ctx.fillStyle = '#ef4444'; ctx.fillRect(cx - 6, cy - 24, 12, 48);
  } else if (gameId === 'watergun') {
    ctx.fillStyle = '#38bdf8';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.arc(cx - 80 + i * 35, cy + (i % 2 ? -25 : 25), 18, 0, Math.PI * 2); ctx.fill();
    }
  } else if (gameId === 'nunchi') {
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 96px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('1 · 2 · 3!', cx, cy + 25);
    ctx.textAlign = 'left';
  }

  // Big game emoji watermark
  const meta = GAME_META[gameId] || { emoji: '🎮' };
  ctx.font = '88px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.globalAlpha = 0.28;
  ctx.fillText(meta.emoji, cx, cy + 30);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  ctx.restore();
}


const CHAR_STORAGE_KEY = 'rm_char_assets_v1';

function loadCharAsset(playerName) {
  try {
    const raw = localStorage.getItem(CHAR_STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return map[playerName] || map._default || '';
  } catch {
    return '';
  }
}

function saveCharAsset(playerName, dataUrl) {
  try {
    const raw = localStorage.getItem(CHAR_STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    if (dataUrl) map[playerName || '_default'] = dataUrl;
    else delete map[playerName || '_default'];
    localStorage.setItem(CHAR_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

function drawCharacterInScene(ctx, charImg, data, artX, artY, artW, artH) {
  if (!charImg) return;
  const charW = 190;
  const charH = 240;
  // Position character naturally inside the game scene based on gameId
  let cx = artX + artW - charW - 24;
  let cy = artY + artH - charH - 18;
  if (data.gameId === 'bokbulbok' || data.gameId === 'nunchi') {
    cx = artX + 24;
    cy = artY + artH - charH - 18;
  } else if (data.gameId === 'tugofwar') {
    cx = artX + 30;
    cy = artY + artH - charH - 22;
  }

  ctx.save();
  // Ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.ellipse(cx + charW / 2, cy + charH + 4, charW * 0.42, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Character frame with matching lighting rim
  ctx.beginPath();
  ctx.roundRect(cx, cy, charW, charH, 20);
  ctx.clip();
  ctx.drawImage(charImg, cx, cy, charW, charH);
  ctx.restore();

  ctx.strokeStyle = data.won ? '#4ade80' : '#f87171';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(cx, cy, charW, charH, 20);
  ctx.stroke();

  // Player name tag badge on character
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.beginPath();
  ctx.roundRect(cx + 12, cy + charH - 36, charW - 24, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(data.playerName || '').slice(0, 14), cx + charW / 2, cy + charH - 17);
  ctx.textAlign = 'left';
}

function renderResultCanvas(data, snapImg, charImg) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext('2d');

  // Background
  const grad = ctx.createLinearGradient(0, 0, 1200, 675);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, data.won ? '#064e3b' : '#450a0a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 675);

  // Right-side large game visual (56% width)
  const artX = 500, artY = 96, artW = 656, artH = 480;
  if (snapImg) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(artX, artY, artW, artH, 18);
    ctx.clip();
    ctx.drawImage(snapImg, artX, artY, artW, artH);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(artX, artY, artW, artH, 18);
    ctx.stroke();
  } else {
    drawFallbackGameScene(ctx, data.gameId, artX, artY, artW, artH);
  }

  if (charImg) drawCharacterInScene(ctx, charImg, data, artX, artY, artW, artH);

  // Outer border
  ctx.strokeStyle = data.won ? '#4ade80' : '#f87171';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, 1160, 635);

  // Header
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('🏃 RUNNING MAN GAMES 2.0', 54, 68);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(data.dateStr || '', 1152, 68);
  ctx.textAlign = 'left';

  // Left-side info column
  const meta = GAME_META[data.gameId] || { emoji: '🎮', name: data.gameId };
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${meta.emoji} ${meta.name}`.slice(0, 22), 54, 150);

  // Outcome pill
  const statusText = data.won ? t('share.victory') : t('share.defeat');
  ctx.fillStyle = data.won ? '#22c55e' : '#ef4444';
  ctx.beginPath();
  ctx.roundRect(54, 182, 340, 60, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(statusText, 76, 222);

  // Player & R Coins
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
  const dispName = document.getElementById('rm-share-hide-name')?.checked ? 'RM Player' : `${data.avatar} ${data.playerName}`;
  ctx.fillText(dispName.slice(0, 20), 54, 305);

  const sign = data.delta >= 0 ? '+' : '';
  ctx.fillStyle = data.delta >= 0 ? '#4ade80' : '#f87171';
  ctx.font = 'bold 48px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${sign}${data.delta} R`, 54, 380);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '24px system-ui, -apple-system, sans-serif';
  if (!document.getElementById('rm-share-hide-bal')?.checked) ctx.fillText(`${t('share.balanceLabel')}: ${data.balance} R`, 54, 435);
  const cap = (document.getElementById('rm-share-caption')?.value || data.detail || '').trim();
  if (cap) ctx.fillText(cap.slice(0, 32), 54, 480);

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '19px system-ui, -apple-system, sans-serif';
  ctx.fillText('https://csrm25.github.io/running-man-games/', 54, 622);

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
      <div class="hub-modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:12px;">
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; font-size:0.8rem;">
          <select id="rm-share-ratio" class="studio-select" style="padding:4px 8px;">
            <option value="16:9" selected>16:9</option>
            <option value="1:1">1:1</option>
            <option value="4:5">4:5</option>
            <option value="9:16">9:16</option>
          </select>
          <label style="display:flex; align-items:center; gap:4px; cursor:pointer;"><input type="checkbox" id="rm-share-hide-name" /> Hide Name</label>
          <label style="display:flex; align-items:center; gap:4px; cursor:pointer;"><input type="checkbox" id="rm-share-hide-bal" /> Hide Balance</label>
        </div>
        <input type="text" id="rm-share-caption" class="studio-input" maxlength="60" placeholder="Custom caption..." style="padding:6px 10px; font-size:0.84rem;" />
        <img id="rm-share-preview" alt="Result Card" style="width:100%; max-height:320px; object-fit:contain; border-radius:12px; border:1px solid rgba(148,163,184,0.3);" />
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <button type="button" class="btn-3d btn-green" id="rm-share-native-btn" style="padding:10px;"></button>
          <button type="button" class="btn-3d btn-gold" id="rm-share-dl-btn" style="padding:10px;"></button>
          <button type="button" class="chip-toggle" id="rm-share-copy-text-btn" style="padding:10px;"></button>
          <button type="button" class="chip-toggle" id="rm-share-copy-link-btn" style="padding:10px;"></button>
          <label class="chip-toggle" style="padding:10px; text-align:center; cursor:pointer;"><span id="rm-share-upload-lbl"></span><input type="file" id="rm-share-char-input" accept="image/*" hidden /></label>
          <button type="button" class="chip-toggle" id="rm-share-clear-char-btn" style="padding:10px;"></button>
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
    const txt = `${meta.emoji} ${meta.name} — ${lastSharedPayload.won ? t('share.victory') : t('share.defeat')} (${sign}${lastSharedPayload.delta} R) | ${lastSharedPayload.playerName} | ${getShareUrl(lastSharedPayload)}`;
    await navigator.clipboard?.writeText(txt).catch(() => {});
    const fb = document.getElementById('rm-share-feedback');
    if (fb) fb.textContent = t('share.copiedText');
  });

  document.getElementById('rm-share-copy-link-btn').addEventListener('click', async () => {
    await navigator.clipboard?.writeText(lastSharedPayload ? getShareUrl(lastSharedPayload) : BASE_URL).catch(() => {});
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
      await navigator.share({ title: 'Running Man Games 2.0', text, url: getShareUrl(lastSharedPayload) });
    } catch {
      // Cancelled
    }
  });


  document.getElementById('rm-share-char-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file || !lastSharedPayload) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 320;
        const ctx = c.getContext('2d');
        const scale = Math.max(c.width / img.width, c.height / img.height);
        const w = img.width * scale, h = img.height * scale;
        ctx.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
        saveCharAsset(lastSharedPayload.playerName, c.toDataURL('image/webp', 0.85));
        openShareModal(lastSharedPayload);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('rm-share-clear-char-btn').addEventListener('click', () => {
    if (!lastSharedPayload) return;
    saveCharAsset(lastSharedPayload.playerName, '');
    openShareModal(lastSharedPayload);
  });

  ['rm-share-ratio', 'rm-share-hide-name', 'rm-share-hide-bal', 'rm-share-caption'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      if (lastSharedPayload) openShareModal(lastSharedPayload);
    });
  });
  return modal;
}

export function openShareModal(payload) {
  if (!payload) return;
  lastSharedPayload = payload;
  const modal = ensureShareModal();

  document.getElementById('rm-share-title').textContent = t('share.modalTitle');
  document.getElementById('rm-share-sub').textContent = payload.fromUrl ? t('share.urlBadge') : t('share.modalSub');
  const nativeBtn = document.getElementById('rm-share-native-btn');
  nativeBtn.textContent = t('share.nativeBtn');
  nativeBtn.style.display = navigator.share ? '' : 'none';
  document.getElementById('rm-share-dl-btn').textContent = t('share.downloadBtn');
  document.getElementById('rm-share-copy-text-btn').textContent = t('share.copyTextBtn');
  document.getElementById('rm-share-copy-link-btn').textContent = t('share.copyLinkBtn');
  document.getElementById('rm-share-upload-lbl').textContent = t('share.uploadCharBtn');
  document.getElementById('rm-share-clear-char-btn').textContent = t('share.clearCharBtn');
  document.getElementById('rm-share-feedback').textContent = '';

  const snapUrl = payload.snapshot || captureGameSnapshot(payload.gameId);
  const charUrl = loadCharAsset(payload.playerName);
  const loadImg = (url) => new Promise((res) => {
    if (!url) return res(null);
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = url;
  });

  Promise.all([loadImg(snapUrl), loadImg(charUrl)]).then(([snapImg, charImg]) => {
    const canvas = renderResultCanvas(payload, snapImg, charImg);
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

// Auto-open public shared result if ?r= is present in URL
if (typeof window !== 'undefined') {
  const rParam = new URLSearchParams(window.location.search).get('r');
  if (rParam) {
    const decoded = decodeResultPayload(rParam);
    if (decoded) {
      setTimeout(() => openShareModal(decoded), 350);
    }
  }
}
