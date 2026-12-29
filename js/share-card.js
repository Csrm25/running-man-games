// Running Man Games — Universal Game Result Sharing System (9:16 Vertical Poster Default + 1:1 + 16:9)
import { GAME_META, store } from './store.js?v=20261230j';
import { t, onLangChange } from './i18n.js?v=20261230j';
import { getEquippedCosmetics } from './cosmetics.js?v=20261230j';

let lastSharedPayload = null;
let currentBlob = null;
let currentDataUrl = '';
let cachedLogoImg = null;
let selectedRatio = '9:16';

const fmtNum = (n) => (Number(n) || 0).toLocaleString();

const RATIO_DIMS = {
  '9:16': { w: 1080, h: 1920 },
  '1:1':  { w: 1080, h: 1080 },
  '16:9': { w: 1200, h: 675 }
};

function getLogoImg() {
  if (cachedLogoImg) return Promise.resolve(cachedLogoImg);
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => { cachedLogoImg = im; res(im); };
    im.onerror = () => res(null);
    im.src = './assets/apple-touch-icon.png?v=20261230j';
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

    let nonTrans = 0;
    const lums = [];
    for (let gy = 1; gy <= 5; gy++) {
      for (let gx = 1; gx <= 5; gx++) {
        const px = tctx.getImageData(Math.floor((tmp.width * gx) / 6), Math.floor((tmp.height * gy) / 6), 1, 1).data;
        if (px[3] > 10) nonTrans += 1;
        lums.push(0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2]);
      }
    }
    if (nonTrans < 4 || Math.max(...lums) - Math.min(...lums) < 6) return '';
    return tmp.toDataURL('image/png');
  } catch {
    return '';
  }
}

function drawFallbackGameScene(ctx, gameId, x, y, w, h, logoImg) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 24);
  ctx.clip();

  const bg = ctx.createRadialGradient(x + w * 0.5, y + h * 0.45, 24, x + w * 0.5, y + h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#1d4ed8');
  bg.addColorStop(0.55, '#0f172a');
  bg.addColorStop(1, '#020617');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  const cx = x + w / 2;
  const cy = y + h / 2;

  if (logoImg) {
    const lr = 46;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + w - lr - 24, y + lr + 24, lr, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoImg, x + w - lr * 2 - 24, y + 24, lr * 2, lr * 2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + w - lr - 24, y + lr + 24, lr, 0, Math.PI * 2);
    ctx.stroke();
  }

  const meta = GAME_META[gameId] || { emoji: '🎮', name: gameId };
  ctx.font = `${Math.round(Math.min(w, h) * 0.28)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta.emoji, cx, cy - 18);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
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



function drawContainedSnapshot(ctx, snapImg, x, y, w, h, radius = 24, won = null) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();

  // Smooth radial studio spotlight gradient (no ghostly duplicated pedestal)
  const rg = ctx.createRadialGradient(x + w * 0.5, y + h * 0.48, 30, x + w * 0.5, y + h * 0.5, Math.max(w, h) * 0.72);
  rg.addColorStop(0, won === true ? '#064e3b' : (won === false ? '#7f1d1d' : '#1e3a8a'));
  rg.addColorStop(0.6, '#0f172a');
  rg.addColorStop(1, '#020617');
  ctx.fillStyle = rg;
  ctx.fillRect(x, y, w, h);

  // Exact aspect-fit (contain, zero cropping/stretching, no inner box border)
  const scale = Math.min(w / snapImg.width, h / snapImg.height);
  const dw = snapImg.width * scale;
  const dh = snapImg.height * scale;
  ctx.drawImage(snapImg, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function renderStory916(ctx, W, H, data, snapImg, logoImg) {
  const padX = 64;
  const contentW = W - padX * 2; // 952

  // 1. Running Man royal-to-deep blue gradient (with themed accents for Water Bomb & Flying Chair!)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  if (data.gameId === 'waterbomb') {
    bg.addColorStop(0, '#04304a');
    bg.addColorStop(0.52, '#0369a1');
    bg.addColorStop(1, '#0891b2');
  } else if (data.gameId === 'flyingchair') {
    bg.addColorStop(0, '#082f49');
    bg.addColorStop(0.52, '#0284c7');
    bg.addColorStop(1, '#0d4f8b');
  } else {
    bg.addColorStop(0, '#072456');
    bg.addColorStop(0.52, '#0d3f8f');
    bg.addColorStop(1, '#1358b8');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Radial accent glow behind hero frame
  const glowColor = data.empty
    ? (data.gameId === 'waterbomb' ? 'rgba(6, 182, 212, 0.36)' : (data.gameId === 'flyingchair' ? 'rgba(251, 191, 36, 0.30)' : 'rgba(0, 87, 255, 0.34)'))
    : (data.won ? 'rgba(34, 197, 94, 0.30)' : 'rgba(239, 68, 68, 0.30)');
  const rg = ctx.createRadialGradient(W / 2, 640, 60, W / 2, 640, 560);
  rg.addColorStop(0, glowColor);
  rg.addColorStop(1, 'transparent');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  // Delicate rounded outer frame border (uses equipped cosmetic frame accent, or poolside theme accent)
  let eqCosmetics = null;
  try { eqCosmetics = getEquippedCosmetics(); } catch {}
  const defaultFrame = data.gameId === 'waterbomb' ? '#22d3ee' : (data.gameId === 'flyingchair' ? '#fbbf24' : null);
  ctx.strokeStyle = (eqCosmetics?.frame?.id && eqCosmetics.frame.id !== 'frame_classic_blue')
    ? eqCosmetics.frame.color
    : (defaultFrame || (data.empty ? 'rgba(59, 130, 246, 0.45)' : (data.won ? 'rgba(74, 222, 128, 0.45)' : 'rgba(248, 113, 113, 0.45)')));
  ctx.lineWidth = (eqCosmetics?.frame?.id && eqCosmetics.frame.id !== 'frame_classic_blue') || defaultFrame ? 8 : 4;
  ctx.beginPath();
  ctx.roundRect(24, 24, W - 48, H - 48, 44);
  ctx.stroke();

  let isDebtSlave = false;
  try {
    const w = store.getState()?.wallet || {};
    isDebtSlave = (Number(w.balance) || 0) < 0 || (Number(w.pdDebt) || 0) >= 100;
  } catch {}
  if (isDebtSlave || eqCosmetics?.title?.name) {
    ctx.save();
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    const label = isDebtSlave
      ? `💸 ${t('pd.slave', { n: 0 }).replace(/ ·.*$/, '')}`
      : `${eqCosmetics.title.badge || '✨'} ${eqCosmetics.title.name}`;
    const tw = Math.min(W - 140, ctx.measureText(label).width + 44);
    const tx = (W - tw) / 2;
    const ty = 46;
    ctx.fillStyle = isDebtSlave ? 'rgba(127, 29, 29, 0.88)' : 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, 44, 22);
    ctx.fill();
    ctx.strokeStyle = isDebtSlave ? '#ff6b6b' : (eqCosmetics?.frame?.color || '#38bdf8');
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = isDebtSlave ? '#fecaca' : '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, W / 2, ty + 22);
    ctx.restore();
  }

  // 2. Top Brand Bar (y: 96-184)
  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(padX + 34, 140, 34, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoImg, padX, 106, 68, 68);
    ctx.restore();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(padX + 34, 140, 34, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('RUNNING MAN GAMES 2.0', padX + (logoImg ? 86 : 0), 152);

  if (data.dateStr) {
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    const dw = ctx.measureText(data.dateStr).width + 32;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.roundRect(W - padX - dw, 116, dw, 46, 999);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    ctx.fillText(data.dateStr, W - padX - dw / 2, 147);
    ctx.textAlign = 'left';
  }

  // 3. Hero Image Frame (y: 230, height: 820)
  const artX = padX, artY = 220, artW = contentW, artH = 720;
  const meta = GAME_META[data.gameId] || { emoji: '🎮', name: data.gameId };

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(artX, artY, artW, artH, 40);
  ctx.clip();

  if (!data.empty && snapImg) {
    drawContainedSnapshot(ctx, snapImg, artX, artY, artW, artH, 40, data.won);
  } else {
    const hbg = ctx.createRadialGradient(W / 2, artY + artH * 0.44, 40, W / 2, artY + artH * 0.5, 520);
    hbg.addColorStop(0, '#1e3a8a');
    hbg.addColorStop(0.6, '#0f172a');
    hbg.addColorStop(1, '#020617');
    ctx.fillStyle = hbg;
    ctx.fillRect(artX, artY, artW, artH);

    if (logoImg) {
      const lr = 110;
      const lx = W / 2, ly = artY + 290;
      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(logoImg, lx - lr, ly - lr, lr * 2, lr * 2);
      ctx.restore();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.font = '110px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(meta.emoji, W / 2, artY + 545);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
    ctx.fillText(meta.name, W / 2, artY + 640, artW - 80);
  }
  ctx.restore();

  ctx.strokeStyle = data.empty ? 'rgba(59, 130, 246, 0.55)' : (data.won ? 'rgba(74, 222, 128, 0.6)' : 'rgba(248, 113, 113, 0.6)');
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(artX, artY, artW, artH, 40);
  ctx.stroke();

  // 4. Bottom Frosted Liquid Glass Result Card
  const cardY = 988, cardH = 560;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.beginPath();
  ctx.roundRect(padX, cardY, contentW, cardH, 40);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  const cx = W / 2;

  if (data.empty) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${meta.emoji} ${meta.name}`, cx, cardY + 110, contentW - 80);

    const badgeTxt = t('share.notPlayedTitle').toUpperCase();
    ctx.font = 'bold 32px system-ui, -apple-system, sans-serif';
    const bw = Math.min(contentW - 120, ctx.measureText(badgeTxt).width + 64);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cardY + 150, bw, 62, 999);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillText(badgeTxt, cx, cardY + 192);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '34px system-ui, -apple-system, sans-serif';
    drawWrappedText(ctx, t('share.notPlayedSub', { game: meta.name }), cx, cardY + 285, contentW - 120, 48, 3);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX + 80, cardY + 465);
    ctx.lineTo(W - padX - 80, cardY + 465);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(t('share.emptyHintRow'), cx, cardY + 520);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${meta.emoji} ${meta.name}`, cx, cardY + 86, contentW - 80);

    const statusText = data.won ? t('share.victory') : t('share.defeat');
    ctx.font = 'bold 36px system-ui, -apple-system, sans-serif';
    const pw = Math.min(contentW - 120, ctx.measureText(statusText).width + 68);
    ctx.fillStyle = data.won ? '#22c55e' : '#ef4444';
    ctx.beginPath();
    ctx.roundRect(cx - pw / 2, cardY + 118, pw, 68, 999);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(statusText, cx, cardY + 164);

    const sign = data.delta >= 0 ? '+' : '';
    ctx.fillStyle = data.delta >= 0 ? '#4ade80' : '#f87171';
    ctx.font = '900 112px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${sign}${fmtNum(data.delta)} R`, cx, cardY + 308);

    const hideName = document.getElementById('rm-share-hide-name')?.checked;
    const hideBal = document.getElementById('rm-share-hide-bal')?.checked;
    const parts = [];
    if (!hideName) {
      const rawName = (!data.playerName || data.playerName === t('p1.name')) ? t('member.challenger') : data.playerName;
      parts.push(`${data.avatar || '🏃'} ${rawName}`);
    }
    if (!hideBal) {
      parts.push(`${t('share.balanceLabel')}: ${fmtNum(data.balance)} R`);
    }
    if (parts.length) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 32px system-ui, -apple-system, sans-serif';
      ctx.fillText(parts.join('   ·   '), cx, cardY + 382, contentW - 80);
    }

    const cap = (document.getElementById('rm-share-caption')?.value || data.detail || '').trim();
    if (cap) {
      ctx.fillStyle = '#facc15';
      ctx.font = '30px system-ui, -apple-system, sans-serif';
      drawWrappedText(ctx, cap, cx, cardY + 450, contentW - 100, 42, 3);
    }
  }

  // 5. Footer Watermark Pill (y: 1740-1812)
  const urlTxt = (typeof window !== 'undefined' && window.location)
    ? `${window.location.host}${window.location.pathname}`.replace(/\/$/, '')
    : 'csrm25.github.io/running-man-games';
  ctx.font = '500 26px system-ui, -apple-system, sans-serif';
  const uw = ctx.measureText(urlTxt).width + 64;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.roundRect(cx - uw / 2, 1710, uw, 68, 999);
  ctx.fill();
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText(urlTxt, cx, 1753);
  ctx.textAlign = 'left';
}

function renderResultCanvas(data, snapImg, logoImg) {
  if (selectedRatio === '9:16') {
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1920;
    renderStory916(c.getContext('2d'), 1080, 1920, data, snapImg, logoImg);
    return c;
  }
  const { w: W, h: H } = RATIO_DIMS[selectedRatio] || RATIO_DIMS['9:16'];
  const isLandscape = selectedRatio === '16:9';
  const isStory = selectedRatio === '9:16';

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, data.empty ? '#0f172a' : (data.won ? '#064e3b' : '#450a0a'));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Outer border
  ctx.strokeStyle = data.empty ? '#3b82f6' : (data.won ? '#4ade80' : '#f87171');
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  // Safe margins (IG Story 9:16: top >= 140, bottom >= 180)
  const padX = isStory ? 64 : 48;
  const topY = isStory ? 140 : 62;
  const botY = isStory ? H - 180 : H - 36;

  // Brand Header
  if (logoImg) {
    const lr = isStory ? 26 : 20;
    ctx.save();
    ctx.beginPath();
    ctx.arc(padX + lr, topY - 8, lr, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoImg, padX, topY - 8 - lr, lr * 2, lr * 2);
    ctx.restore();
  }
  ctx.fillStyle = '#facc15';
  ctx.font = `bold ${isStory ? 28 : 24}px system-ui, -apple-system, sans-serif`;
  ctx.fillText('RUNNING MAN GAMES 2.0', padX + (logoImg ? 64 : 0), topY);

  if (data.dateStr) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `${isStory ? 28 : 18}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(data.dateStr, W - padX, topY);
    ctx.textAlign = 'left';
  }

  // Hero Artwork Box
  const artX = isLandscape ? 500 : padX;
  const artY = isLandscape ? 94 : (topY + 46);
  const artW = isLandscape ? W - 548 : W - padX * 2;
  const artH = isLandscape ? H - 144 : (isStory ? 680 : 440);

  if (!data.empty && snapImg) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(artX, artY, artW, artH, 24);
    ctx.clip();
    drawContainedSnapshot(ctx, snapImg, artX, artY, artW, artH, 24, data.won);
    ctx.restore();
    ctx.strokeStyle = data.won ? 'rgba(74, 222, 128, 0.55)' : 'rgba(248, 113, 113, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(artX, artY, artW, artH, 24);
    ctx.stroke();
  } else {
    drawFallbackGameScene(ctx, data.gameId, artX, artY, artW, artH, logoImg);
  }

  // Result Block
  const infoX = padX;
  const infoMaxW = isLandscape ? 420 : W - padX * 2;
  let curY = isLandscape ? 140 : artY + artH + (isStory ? 72 : 52);
  const meta = GAME_META[data.gameId] || { emoji: '🎮', name: data.gameId };

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${isStory ? 44 : 34}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(`${meta.emoji} ${meta.name}`, infoX, curY, infoMaxW);
  curY += isStory ? 38 : 26;

  if (data.empty) {
    ctx.fillStyle = '#facc15';
    ctx.font = `bold ${isStory ? 36 : 28}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(t('share.notPlayedTitle'), infoX, curY + 34);
    curY += isStory ? 84 : 68;
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `${isStory ? 28 : 21}px system-ui, -apple-system, sans-serif`;
    drawWrappedText(ctx, t('share.notPlayedSub', { game: meta.name }), infoX, curY, infoMaxW, isStory ? 38 : 28, 4);
  } else {
    const statusText = data.won ? t('share.victory') : t('share.defeat');
    ctx.font = `bold ${isStory ? 34 : 26}px system-ui, -apple-system, sans-serif`;
    const pillW = Math.min(infoMaxW, Math.ceil(ctx.measureText(statusText).width) + 48);
    ctx.fillStyle = data.won ? '#22c55e' : '#ef4444';
    ctx.beginPath();
    ctx.roundRect(infoX, curY, pillW, isStory ? 64 : 52, 16);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(statusText, infoX + 24, curY + (isStory ? 43 : 35));
    curY += isStory ? 116 : 96;

    const hideName = document.getElementById('rm-share-hide-name')?.checked;
    const hideBal = document.getElementById('rm-share-hide-bal')?.checked;

    if (!hideName) {
      const rawName = (!data.playerName || data.playerName === t('p1.name')) ? t('member.challenger') : data.playerName;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `bold ${isStory ? 36 : 28}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(`${data.avatar || '🏃'} ${rawName}`, infoX, curY, infoMaxW);
      curY += isStory ? 64 : 50;
    }

    const sign = data.delta >= 0 ? '+' : '';
    ctx.fillStyle = data.delta >= 0 ? '#4ade80' : '#f87171';
    ctx.font = `bold ${isStory ? 64 : 46}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(`${sign}${fmtNum(data.delta)} R`, infoX, curY);
    curY += isStory ? 56 : 42;

    if (!hideBal) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `${isStory ? 28 : 22}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(`${t('share.balanceLabel')}: ${fmtNum(data.balance)} R`, infoX, curY);
      curY += isStory ? 46 : 34;
    }

    const cap = (document.getElementById('rm-share-caption')?.value || data.detail || '').trim();
    if (cap) {
      ctx.fillStyle = '#facc15';
      ctx.font = `${isStory ? 28 : 21}px system-ui, -apple-system, sans-serif`;
      drawWrappedText(ctx, cap, infoX, curY, infoMaxW, isStory ? 38 : 28, 3);
    }
  }

  // Footer Watermark Pill
  const footerUrl = (typeof window !== 'undefined' && window.location)
    ? `${window.location.host}${window.location.pathname}`.replace(/\/$/, '')
    : 'csrm25.github.io/running-man-games';
  ctx.fillStyle = '#94a3b8';
  ctx.font = `${isStory ? 22 : 18}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(footerUrl, padX, botY);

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
    <div class="hub-modal rm-share-dialog">
      <div class="hub-modal-head">
        <div>
          <h2 id="rm-share-title"></h2>
          <p class="hub-sub" id="rm-share-sub"></p>
        </div>
        <button type="button" class="hub-close-btn" id="rm-share-close" aria-label="${t('bx.close')}">✕</button>
      </div>
      <div class="hub-modal-body" style="padding:14px 18px; display:flex; flex-direction:column; gap:10px;">
        <div class="rm-share-toolbar">
          <div class="rm-ratio-pills" role="group">
            <button type="button" class="rm-ratio-pill is-active" data-ratio="9:16">9:16</button>
            <button type="button" class="rm-ratio-pill" data-ratio="1:1">1:1</button>
            <button type="button" class="rm-ratio-pill" data-ratio="16:9">16:9</button>
          </div>
          <label class="rm-toggle-chip"><input type="checkbox" id="rm-share-hide-name" /> <span id="rm-share-hide-name-lbl"></span></label>
          <label class="rm-toggle-chip"><input type="checkbox" id="rm-share-hide-bal" /> <span id="rm-share-hide-bal-lbl"></span></label>
        </div>
        <input type="text" id="rm-share-caption" class="studio-input" maxlength="60" placeholder="${t('share.captionPh')}" style="padding:8px 12px;" />
        <img id="rm-share-preview" alt="Result Card" style="width:100%; max-height:300px; object-fit:contain; border-radius:14px; box-shadow:0 8px 24px rgba(0,0,0,0.45);" />
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <button type="button" class="btn-3d btn-green" id="rm-share-native-btn" style="min-height:44px;"></button>
          <button type="button" class="btn-3d btn-gold" id="rm-share-dl-btn" style="min-height:44px;"></button>
          <button type="button" class="chip-toggle" id="rm-share-copy-text-btn" style="min-height:44px;"></button>
          <button type="button" class="chip-toggle" id="rm-share-copy-link-btn" style="min-height:44px;"></button>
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

  modal.querySelectorAll('.rm-ratio-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedRatio = btn.dataset.ratio || '9:16';
      modal.querySelectorAll('.rm-ratio-pill').forEach((b) => b.classList.toggle('is-active', b === btn));
      if (lastSharedPayload) openShareModal(lastSharedPayload);
    });
  });

  const getShareUrl = () => {
    try { return `${window.location.origin}${window.location.pathname}`; } catch { return 'https://csrm25.github.io/running-man-games/'; }
  };

  document.getElementById('rm-share-dl-btn')?.addEventListener('click', () => {
    if (!currentDataUrl) return;
    const a = document.createElement('a');
    a.href = currentDataUrl;
    a.download = `running-man-${lastSharedPayload?.gameId || 'result'}-${selectedRatio.replace(':', 'x')}.png`;
    a.click();
  });

  document.getElementById('rm-share-copy-text-btn')?.addEventListener('click', async () => {
    if (!lastSharedPayload || lastSharedPayload.empty) return;
    const meta = GAME_META[lastSharedPayload.gameId] || { emoji: '🎮', name: lastSharedPayload.gameId };
    const sign = lastSharedPayload.delta >= 0 ? '+' : '';
    const txt = `${meta.emoji} ${meta.name} — ${lastSharedPayload.won ? t('share.victory') : t('share.defeat')} (${sign}${fmtNum(lastSharedPayload.delta)} R) | ${getShareUrl()}`;
    await navigator.clipboard?.writeText(txt).catch(() => {});
    const fb = document.getElementById('rm-share-feedback');
    if (fb) fb.textContent = t('share.copiedText');
  });

  document.getElementById('rm-share-copy-link-btn')?.addEventListener('click', async () => {
    await navigator.clipboard?.writeText(getShareUrl()).catch(() => {});
    const fb = document.getElementById('rm-share-feedback');
    if (fb) fb.textContent = t('share.copiedLink');
  });

  document.getElementById('rm-share-native-btn')?.addEventListener('click', async () => {
    if (!lastSharedPayload || lastSharedPayload.empty || !navigator.share) return;
    try {
      if (currentBlob && navigator.canShare) {
        const file = new File([currentBlob], `running-man-${lastSharedPayload.gameId}.png`, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ title: 'Running Man Games 2.0', files: [file] });
          return;
        }
      }
      await navigator.share({ title: 'Running Man Games 2.0', url: getShareUrl() });
    } catch {}
  });

  ['rm-share-hide-name', 'rm-share-hide-bal'].forEach((id) => {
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
  window.__rmCloseTransientOverlays?.();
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
  const dlBtn = document.getElementById('rm-share-dl-btn');
  const ctBtn = document.getElementById('rm-share-copy-text-btn');
  nativeBtn.textContent = t('share.nativeBtn');
  nativeBtn.style.display = (!payload.empty && navigator.share) ? '' : 'none';
  dlBtn.textContent = t('share.downloadBtn');
  ctBtn.textContent = t('share.copyTextBtn');
  dlBtn.disabled = Boolean(payload.empty);
  ctBtn.disabled = Boolean(payload.empty);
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
