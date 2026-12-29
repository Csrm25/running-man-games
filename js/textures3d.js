// Running Man 3D — Shared High-Resolution Procedural PBR Texture, Lighting & Quality Engine
// Generates cached 512x512–1024x1024 procedural albedo, roughnessMap, bumpMap & normalMap CanvasTextures
// with safe anisotropic filtering, mipmaps, PMREM sky/studio reflections, bright outdoor sky domes,
// and adaptive High/Balanced quality guardrails for iOS 15+ Safari and desktop WebGL.

import * as THREE from '../vendor/three.module.js?v=20261230f';

const QUALITY_STORAGE_KEY = 'rm_gfx_quality_v1';
const textureCache = new Map();
const pmremCache = new WeakMap();
const qualityListeners = new Set();

let currentQuality = loadInitialQuality();

function loadInitialQuality() {
  try {
    if (typeof localStorage === 'undefined') return 'high';
    const saved = localStorage.getItem(QUALITY_STORAGE_KEY);
    if (saved === 'balanced' || saved === 'high') return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'high';
}

export function getQualityMode() {
  return currentQuality;
}

export function setQualityMode(mode) {
  const next = mode === 'balanced' ? 'balanced' : 'high';
  currentQuality = next;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(QUALITY_STORAGE_KEY, next);
    }
  } catch {
    // ignore storage restrictions
  }
  qualityListeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      // keep listeners isolated
    }
  });
  return next;
}

export function onQualityChange(cb) {
  if (typeof cb !== 'function') return () => {};
  qualityListeners.add(cb);
  return () => qualityListeners.delete(cb);
}

export function getEffectiveDPR(capOverride) {
  const rawDpr = (typeof window !== 'undefined' && Number(window.devicePixelRatio)) || 1;
  const qualityCap = currentQuality === 'balanced' ? 1.5 : 2.0;
  const hardCap = Math.min(2.0, Number(capOverride) || 2.0);
  return Math.max(1, Math.min(rawDpr, qualityCap, hardCap));
}

export function getShadowMapSize() {
  return currentQuality === 'balanced' ? 512 : 1024;
}

export function getMaxAnisotropy(renderer) {
  const desired = currentQuality === 'balanced' ? 4 : 8;
  try {
    const hw = renderer?.capabilities?.getMaxAnisotropy?.() || 1;
    return Math.max(1, Math.min(desired, hw));
  } catch {
    return 1;
  }
}

export function applyTextureSettings(tex, {
  renderer = null,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
  wrap = THREE.RepeatWrapping
} = {}) {
  if (!tex) return tex;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = renderer ? getMaxAnisotropy(renderer) : (currentQuality === 'balanced' ? 4 : 8);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Fast deterministic PRNG for crisp repeatable textures
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

// Converts a grayscale height canvas into a tangent-space normal map CanvasTexture
function buildNormalCanvasFromHeight(heightCanvas, strength = 2.0) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h);
  const img = out.ctx.createImageData(w, h);
  const dst = img.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  out.ctx.putImageData(img, 0, 0);
  return out.canvas;
}

function finalizePBRSet({ albedo, rough, bump, normal = null, normalStrength = 2.0 }, opts = {}) {
  const { renderer = null, repeatX = 1, repeatY = 1, wrap = THREE.RepeatWrapping } = opts;
  const set = {
    map: applyTextureSettings(new THREE.CanvasTexture(albedo), { renderer, repeatX, repeatY, srgb: true, wrap }),
    roughnessMap: applyTextureSettings(new THREE.CanvasTexture(rough), { renderer, repeatX, repeatY, srgb: false, wrap }),
    bumpMap: applyTextureSettings(new THREE.CanvasTexture(bump), { renderer, repeatX, repeatY, srgb: false, wrap })
  };
  if (normal) {
    set.normalMap = applyTextureSettings(new THREE.CanvasTexture(normal), { renderer, repeatX, repeatY, srgb: false, wrap });
  } else if (normalStrength > 0) {
    const nCanvas = buildNormalCanvasFromHeight(bump, normalStrength);
    set.normalMap = applyTextureSettings(new THREE.CanvasTexture(nCanvas), { renderer, repeatX, repeatY, srgb: false, wrap });
  }
  return set;
}

function drawNoiseDots(ctx, w, h, count, rng, alphaMin, alphaMax, dark) {
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 0.6 + rng() * 1.8;
    const a = alphaMin + rng() * (alphaMax - alphaMin);
    ctx.fillStyle = dark ? `rgba(15,23,42,${a.toFixed(3)})` : `rgba(255,255,255,${a.toFixed(3)})`;
    ctx.fillRect(x, y, r, r);
  }
}

// 1. Poolside Mosaic Ceramic Tiles
function genPoolTile() {
  const S = 512;
  const rng = makeRng(104729);
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  // Grout base
  a.ctx.fillStyle = '#dbeafe';
  a.ctx.fillRect(0, 0, S, S);
  r.ctx.fillStyle = '#cccccc';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#202020';
  b.ctx.fillRect(0, 0, S, S);

  const cells = 8;
  const cell = S / cells;
  const grout = 5;
  const palette = ['#38bdf8', '#0ea5e9', '#7dd3fc', '#22d3ee', '#60a5fa', '#0284c7'];

  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const px = gx * cell + grout * 0.5;
      const py = gy * cell + grout * 0.5;
      const pw = cell - grout;
      const ph = cell - grout;
      const col = palette[Math.floor(rng() * palette.length)];

      // Albedo tile with soft inner ceramic bevel
      const grad = a.ctx.createLinearGradient(px, py, px + pw, py + ph);
      grad.addColorStop(0, col);
      grad.addColorStop(0.5, col);
      grad.addColorStop(1, '#e0f2fe');
      a.ctx.fillStyle = col;
      a.ctx.fillRect(px, py, pw, ph);

      a.ctx.fillStyle = 'rgba(255,255,255,0.22)';
      a.ctx.fillRect(px, py, pw, 4);
      a.ctx.fillRect(px, py, 4, ph);
      a.ctx.fillStyle = 'rgba(3,105,161,0.22)';
      a.ctx.fillRect(px, py + ph - 4, pw, 4);
      a.ctx.fillRect(px + pw - 4, py, 4, ph);

      // Subtle glossy sheen variation
      const sheen = 28 + Math.floor(rng() * 34);
      r.ctx.fillStyle = `rgb(${sheen},${sheen},${sheen})`;
      r.ctx.fillRect(px, py, pw, ph);

      // Elevated bevel bump
      b.ctx.fillStyle = '#cfcfcf';
      b.ctx.fillRect(px, py, pw, ph);
      b.ctx.fillStyle = '#ffffff';
      b.ctx.fillRect(px + 3, py + 3, pw - 6, ph - 6);
    }
  }

  // Glossy wet streaks across tiles
  for (let i = 0; i < 6; i++) {
    const sx = rng() * S;
    const sy = rng() * S;
    const rad = 40 + rng() * 90;
    const rg = r.ctx.createRadialGradient(sx, sy, 4, sx, sy, rad);
    rg.addColorStop(0, 'rgba(12,12,12,0.85)');
    rg.addColorStop(1, 'rgba(12,12,12,0)');
    r.ctx.fillStyle = rg;
    r.ctx.beginPath();
    r.ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    r.ctx.fill();
  }

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 2.2 };
}

// 2. Wet Concrete Deck
function genWetConcrete() {
  const S = 512;
  const rng = makeRng(203911);
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  a.ctx.fillStyle = '#cbd5e1';
  a.ctx.fillRect(0, 0, S, S);
  r.ctx.fillStyle = '#c8c8c8';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#808080';
  b.ctx.fillRect(0, 0, S, S);

  // Damp darkened patches & micro-grain
  for (let i = 0; i < 24; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const rad = 32 + rng() * 88;
    const ag = a.ctx.createRadialGradient(x, y, 4, x, y, rad);
    const wet = i % 3 === 0;
    ag.addColorStop(0, wet ? 'rgba(71,85,105,0.28)' : 'rgba(248,250,252,0.16)');
    ag.addColorStop(1, 'rgba(100,116,139,0)');
    a.ctx.fillStyle = ag;
    a.ctx.beginPath();
    a.ctx.arc(x, y, rad, 0, Math.PI * 2);
    a.ctx.fill();

    if (wet) {
      const rg = r.ctx.createRadialGradient(x, y, 4, x, y, rad * 0.9);
      rg.addColorStop(0, 'rgba(18,18,18,0.85)');
      rg.addColorStop(1, 'rgba(18,18,18,0)');
      r.ctx.fillStyle = rg;
      r.ctx.beginPath();
      r.ctx.arc(x, y, rad * 0.9, 0, Math.PI * 2);
      r.ctx.fill();
    }
  }

  // Expansion joint lines
  a.ctx.strokeStyle = 'rgba(51,65,85,0.42)';
  a.ctx.lineWidth = 3;
  b.ctx.strokeStyle = '#262626';
  b.ctx.lineWidth = 4;
  for (let p = 0; p <= S; p += 256) {
    a.ctx.beginPath(); a.ctx.moveTo(p, 0); a.ctx.lineTo(p, S); a.ctx.stroke();
    a.ctx.beginPath(); a.ctx.moveTo(0, p); a.ctx.lineTo(S, p); a.ctx.stroke();
    b.ctx.beginPath(); b.ctx.moveTo(p, 0); b.ctx.lineTo(p, S); b.ctx.stroke();
    b.ctx.beginPath(); b.ctx.moveTo(0, p); b.ctx.lineTo(S, p); b.ctx.stroke();
  }

  drawNoiseDots(a.ctx, S, S, 4200, rng, 0.04, 0.14, true);
  drawNoiseDots(a.ctx, S, S, 2400, rng, 0.05, 0.16, false);
  drawNoiseDots(b.ctx, S, S, 4200, rng, 0.06, 0.18, true);
  drawNoiseDots(b.ctx, S, S, 4200, rng, 0.06, 0.18, false);

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.8 };
}

// 3. Brushed Painted Metal Truss Rig
function genBrushedMetal() {
  const S = 512;
  const rng = makeRng(309123);
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  const grad = a.ctx.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, '#cbd5e1');
  grad.addColorStop(0.5, '#94a3b8');
  grad.addColorStop(1, '#e2e8f0');
  a.ctx.fillStyle = grad;
  a.ctx.fillRect(0, 0, S, S);

  r.ctx.fillStyle = '#5a5a5a';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#808080';
  b.ctx.fillRect(0, 0, S, S);

  // Horizontal brushed scratches
  for (let i = 0; i < 650; i++) {
    const y = rng() * S;
    const len = 40 + rng() * 190;
    const x = rng() * S;
    const light = rng() > 0.45;
    a.ctx.strokeStyle = light ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.12)';
    a.ctx.lineWidth = 1;
    a.ctx.beginPath();
    a.ctx.moveTo(x, y);
    a.ctx.lineTo(x + len, y + (rng() - 0.5) * 1.2);
    a.ctx.stroke();

    r.ctx.strokeStyle = light ? 'rgba(40,40,40,0.3)' : 'rgba(140,140,140,0.28)';
    r.ctx.beginPath();
    r.ctx.moveTo(x, y);
    r.ctx.lineTo(x + len, y);
    r.ctx.stroke();

    b.ctx.strokeStyle = light ? 'rgba(200,200,200,0.22)' : 'rgba(55,55,55,0.22)';
    b.ctx.beginPath();
    b.ctx.moveTo(x, y);
    b.ctx.lineTo(x + len, y);
    b.ctx.stroke();
  }

  // Structural rivets
  for (let py = 24; py < S; py += 128) {
    for (let px = 24; px < S; px += 128) {
      a.ctx.fillStyle = '#475569';
      a.ctx.beginPath(); a.ctx.arc(px, py, 6, 0, Math.PI * 2); a.ctx.fill();
      a.ctx.fillStyle = 'rgba(255,255,255,0.45)';
      a.ctx.beginPath(); a.ctx.arc(px - 1.5, py - 1.5, 2.2, 0, Math.PI * 2); a.ctx.fill();
      b.ctx.fillStyle = '#eaeaea';
      b.ctx.beginPath(); b.ctx.arc(px, py, 6, 0, Math.PI * 2); b.ctx.fill();
    }
  }

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.6 };
}

// 4. Black-Yellow Festival Hazard Stripes
function genHazardStripe() {
  const S = 512;
  const rng = makeRng(441122);
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  a.ctx.fillStyle = '#facc15';
  a.ctx.fillRect(0, 0, S, S);
  r.ctx.fillStyle = '#707070';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#969696';
  b.ctx.fillRect(0, 0, S, S);

  // Diagonal black stripes
  a.ctx.fillStyle = '#0f172a';
  r.ctx.fillStyle = '#9a9a9a';
  b.ctx.fillStyle = '#6c6c6c';
  const step = 64;
  for (let x = -S; x < S * 2; x += step * 2) {
    a.ctx.beginPath();
    a.ctx.moveTo(x, 0);
    a.ctx.lineTo(x + step, 0);
    a.ctx.lineTo(x + step + S, S);
    a.ctx.lineTo(x + S, S);
    a.ctx.closePath();
    a.ctx.fill();

    r.ctx.beginPath();
    r.ctx.moveTo(x, 0); r.ctx.lineTo(x + step, 0); r.ctx.lineTo(x + step + S, S); r.ctx.lineTo(x + S, S);
    r.ctx.closePath(); r.ctx.fill();

    b.ctx.beginPath();
    b.ctx.moveTo(x, 0); b.ctx.lineTo(x + step, 0); b.ctx.lineTo(x + step + S, S); b.ctx.lineTo(x + S, S);
    b.ctx.closePath(); b.ctx.fill();
  }

  // Scuffs & edge wear
  for (let i = 0; i < 160; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const len = 8 + rng() * 34;
    a.ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.22)';
    a.ctx.lineWidth = 1 + rng() * 1.6;
    a.ctx.beginPath();
    a.ctx.moveTo(x, y);
    a.ctx.lineTo(x + len, y + (rng() - 0.5) * 6);
    a.ctx.stroke();
  }

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.5 };
}

// 5. Glossy Latex/Rubber Water Bomb Skin
function genWaterBombLatex() {
  const S = 512;
  const rng = makeRng(552233);
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  const grad = a.ctx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, '#bae6fd');
  grad.addColorStop(0.45, '#38bdf8');
  grad.addColorStop(1, '#0284c7');
  a.ctx.fillStyle = grad;
  a.ctx.fillRect(0, 0, S, S);

  r.ctx.fillStyle = '#1f1f1f';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#808080';
  b.ctx.fillRect(0, 0, S, S);

  // Molded subtle vertical ribs / seams
  for (let x = 0; x < S; x += 128) {
    a.ctx.strokeStyle = 'rgba(224,242,254,0.34)';
    a.ctx.lineWidth = 4;
    a.ctx.beginPath(); a.ctx.moveTo(x, 0); a.ctx.lineTo(x, S); a.ctx.stroke();
    b.ctx.strokeStyle = '#d4d4d4';
    b.ctx.lineWidth = 5;
    b.ctx.beginPath(); b.ctx.moveTo(x, 0); b.ctx.lineTo(x, S); b.ctx.stroke();
  }

  // Soft glossy droplet highlights & micro latex pores
  for (let i = 0; i < 42; i++) {
    const cx = rng() * S;
    const cy = rng() * S;
    const rad = 6 + rng() * 14;
    const dg = a.ctx.createRadialGradient(cx - rad * 0.25, cy - rad * 0.25, 1, cx, cy, rad);
    dg.addColorStop(0, 'rgba(255,255,255,0.38)');
    dg.addColorStop(0.6, 'rgba(186,230,253,0.1)');
    dg.addColorStop(1, 'rgba(14,165,233,0)');
    a.ctx.fillStyle = dg;
    a.ctx.beginPath(); a.ctx.arc(cx, cy, rad, 0, Math.PI * 2); a.ctx.fill();

    r.ctx.fillStyle = 'rgba(5,5,5,0.75)';
    r.ctx.beginPath(); r.ctx.arc(cx, cy, rad * 0.85, 0, Math.PI * 2); r.ctx.fill();

    b.ctx.fillStyle = '#bcbcbc';
    b.ctx.beginPath(); b.ctx.arc(cx, cy, rad * 0.55, 0, Math.PI * 2); b.ctx.fill();
  }

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.4 };
}

// 6. Weathered Painted Wood Stage Planks (1024x512)
function genWoodDeck() {
  const W = 1024;
  const H = 512;
  const rng = makeRng(663344);
  const a = makeCanvas(W, H);
  const r = makeCanvas(W, H);
  const b = makeCanvas(W, H);

  a.ctx.fillStyle = '#5c361a';
  a.ctx.fillRect(0, 0, W, H);
  r.ctx.fillStyle = '#b4b4b4';
  r.ctx.fillRect(0, 0, W, H);
  b.ctx.fillStyle = '#242424';
  b.ctx.fillRect(0, 0, W, H);

  const plankH = 64;
  const tones = ['#a46c3e', '#965f34', '#ad7646', '#8b572e', '#9e673a'];

  for (let row = 0; row < H / plankH; row++) {
    const py = row * plankH;
    const base = tones[row % tones.length];
    a.ctx.fillStyle = base;
    a.ctx.fillRect(0, py + 2, W, plankH - 4);
    b.ctx.fillStyle = '#b8b8b8';
    b.ctx.fillRect(0, py + 3, W, plankH - 6);

    const roughBase = 135 + Math.floor(rng() * 55);
    r.ctx.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
    r.ctx.fillRect(0, py + 2, W, plankH - 4);

    // Organic wood grain lines
    for (let g = 0; g < 36; g++) {
      const gy = py + 5 + rng() * (plankH - 10);
      const amp = 1.2 + rng() * 2.4;
      const freq = 0.008 + rng() * 0.012;
      const phase = rng() * Math.PI * 2;
      const dark = rng() > 0.35;
      a.ctx.strokeStyle = dark ? 'rgba(67,38,16,0.28)' : 'rgba(232,191,148,0.18)';
      a.ctx.lineWidth = 1 + rng() * 1.4;
      b.ctx.strokeStyle = dark ? 'rgba(70,70,70,0.35)' : 'rgba(230,230,230,0.25)';
      b.ctx.lineWidth = 1.1;

      a.ctx.beginPath();
      b.ctx.beginPath();
      for (let x = 0; x <= W; x += 24) {
        const yOff = Math.sin(x * freq + phase) * amp;
        if (x === 0) { a.ctx.moveTo(x, gy + yOff); b.ctx.moveTo(x, gy + yOff); }
        else { a.ctx.lineTo(x, gy + yOff); b.ctx.lineTo(x, gy + yOff); }
      }
      a.ctx.stroke();
      b.ctx.stroke();
    }

    // Staggered cross joints + nail heads
    const jointX = ((row * 340 + 180) % (W - 120)) + 60;
    a.ctx.fillStyle = '#472811';
    a.ctx.fillRect(jointX, py, 4, plankH);
    b.ctx.fillStyle = '#1d1d1d';
    b.ctx.fillRect(jointX, py, 5, plankH);

    [jointX - 18, jointX + 20].forEach((nx) => {
      [py + 16, py + plankH - 16].forEach((ny) => {
        a.ctx.fillStyle = '#334155';
        a.ctx.beginPath(); a.ctx.arc(nx, ny, 3.6, 0, Math.PI * 2); a.ctx.fill();
        b.ctx.fillStyle = '#505050';
        b.ctx.beginPath(); b.ctx.arc(nx, ny, 4, 0, Math.PI * 2); b.ctx.fill();
      });
    });
  }

  // Glossy damp poolside patches
  for (let i = 0; i < 8; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const rad = 50 + rng() * 110;
    const rg = r.ctx.createRadialGradient(x, y, 8, x, y, rad);
    rg.addColorStop(0, 'rgba(38,38,38,0.68)');
    rg.addColorStop(1, 'rgba(38,38,38,0)');
    r.ctx.fillStyle = rg;
    r.ctx.beginPath(); r.ctx.arc(x, y, rad, 0, Math.PI * 2); r.ctx.fill();
  }

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 2.3 };
}

// 7. Striped Canvas Umbrella
function genUmbrellaCanvas() {
  const S = 512;
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  const stripes = 8;
  const sw = S / stripes;
  for (let i = 0; i < stripes; i++) {
    a.ctx.fillStyle = i % 2 === 0 ? '#0ea5e9' : '#f8fafc';
    a.ctx.fillRect(i * sw, 0, sw, S);
    a.ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(14,165,233,0.12)';
    a.ctx.fillRect(i * sw + sw - 4, 0, 4, S);
  }
  r.ctx.fillStyle = '#cfcfcf';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#808080';
  b.ctx.fillRect(0, 0, S, S);

  // Canvas weave crosshatch
  a.ctx.strokeStyle = 'rgba(15,23,42,0.06)';
  b.ctx.strokeStyle = 'rgba(235,235,235,0.32)';
  a.ctx.lineWidth = 1;
  b.ctx.lineWidth = 1;
  for (let p = 0; p < S; p += 6) {
    a.ctx.beginPath(); a.ctx.moveTo(p, 0); a.ctx.lineTo(p, S); a.ctx.stroke();
    a.ctx.beginPath(); a.ctx.moveTo(0, p); a.ctx.lineTo(S, p); a.ctx.stroke();
    b.ctx.beginPath(); b.ctx.moveTo(p, 0); b.ctx.lineTo(p, S); b.ctx.stroke();
    b.ctx.beginPath(); b.ctx.moveTo(0, p); b.ctx.lineTo(S, p); b.ctx.stroke();
  }

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.1 };
}

// 8. Festival Bunting Fabric Weave
function genBuntingFabric() {
  const S = 512;
  const rng = makeRng(774455);
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  a.ctx.fillStyle = '#ffffff';
  a.ctx.fillRect(0, 0, S, S);
  r.ctx.fillStyle = '#d4d4d4';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#808080';
  b.ctx.fillRect(0, 0, S, S);

  // Fine linen weave
  for (let p = 0; p < S; p += 4) {
    a.ctx.fillStyle = p % 8 === 0 ? 'rgba(148,163,184,0.1)' : 'rgba(255,255,255,0.12)';
    a.ctx.fillRect(p, 0, 2, S);
    a.ctx.fillRect(0, p, S, 2);
    b.ctx.fillStyle = p % 8 === 0 ? 'rgba(210,210,210,0.4)' : 'rgba(90,90,90,0.35)';
    b.ctx.fillRect(p, 0, 2, S);
    b.ctx.fillRect(0, p, S, 2);
  }
  drawNoiseDots(a.ctx, S, S, 1800, rng, 0.03, 0.08, true);

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.0 };
}

// 9. Character Team Jersey Athletic Fabric Weave
function genJerseyFabric() {
  const S = 512;
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  a.ctx.fillStyle = '#f8fafc';
  a.ctx.fillRect(0, 0, S, S);
  r.ctx.fillStyle = '#c4c4c4';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#888888';
  b.ctx.fillRect(0, 0, S, S);

  // Athletic breathable knit dots
  const step = 12;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const ox = (y / step) % 2 === 0 ? 0 : step * 0.5;
      a.ctx.fillStyle = 'rgba(15,23,42,0.08)';
      a.ctx.beginPath(); a.ctx.arc(x + ox, y, 2.2, 0, Math.PI * 2); a.ctx.fill();
      b.ctx.fillStyle = '#4f4f4f';
      b.ctx.beginPath(); b.ctx.arc(x + ox, y, 2.5, 0, Math.PI * 2); b.ctx.fill();
      r.ctx.fillStyle = '#e0e0e0';
      r.ctx.beginPath(); r.ctx.arc(x + ox, y, 2.5, 0, Math.PI * 2); r.ctx.fill();
    }
  }

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.35 };
}

// 10. Running Man Velcro Nametag (base PBR texture + customizable dynamic label texture)
function genVelcroNametag() {
  const W = 512;
  const H = 256;
  const rng = makeRng(885566);
  const a = makeCanvas(W, H);
  const r = makeCanvas(W, H);
  const b = makeCanvas(W, H);

  a.ctx.fillStyle = '#f8fafc';
  a.ctx.fillRect(0, 0, W, H);
  r.ctx.fillStyle = '#dfdfdf';
  r.ctx.fillRect(0, 0, W, H);
  b.ctx.fillStyle = '#909090';
  b.ctx.fillRect(0, 0, W, H);

  // Velcro micro-fiber grain
  drawNoiseDots(a.ctx, W, H, 3200, rng, 0.04, 0.1, true);
  drawNoiseDots(b.ctx, W, H, 3200, rng, 0.08, 0.22, true);
  drawNoiseDots(b.ctx, W, H, 3200, rng, 0.08, 0.22, false);

  // Stitched border
  a.ctx.strokeStyle = '#ef4444';
  a.ctx.lineWidth = 14;
  a.ctx.strokeRect(14, 14, W - 28, H - 28);
  a.ctx.setLineDash([12, 8]);
  a.ctx.strokeStyle = '#ffffff';
  a.ctx.lineWidth = 3;
  a.ctx.strokeRect(22, 22, W - 44, H - 44);
  a.ctx.setLineDash([]);

  // Iconic "R" emblem corner mark
  a.ctx.fillStyle = '#0f172a';
  a.ctx.font = '900 112px system-ui, -apple-system, sans-serif';
  a.ctx.textAlign = 'center';
  a.ctx.textBaseline = 'middle';
  a.ctx.fillText('RM', W * 0.5, H * 0.52);

  b.ctx.strokeStyle = '#e8e8e8';
  b.ctx.lineWidth = 12;
  b.ctx.strokeRect(14, 14, W - 28, H - 28);

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.5 };
}

// 11. Lifebuoy Ring Painted Foam Texture
function genLifebuoy() {
  const S = 512;
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  const panels = 4;
  const pw = S / panels;
  for (let i = 0; i < panels; i++) {
    a.ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#f8fafc';
    a.ctx.fillRect(i * pw, 0, pw, S);
    a.ctx.fillStyle = 'rgba(15,23,42,0.18)';
    a.ctx.fillRect(i * pw - 3, 0, 6, S);
  }
  r.ctx.fillStyle = '#686868';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#909090';
  b.ctx.fillRect(0, 0, S, S);
  const rng = makeRng(991100);
  drawNoiseDots(b.ctx, S, S, 2400, rng, 0.04, 0.14, true);

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.2 };
}

// 12. Rubber Duck Glossy Sheen Texture
function genRubberDuck() {
  const S = 512;
  const rng = makeRng(112299);
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  const grad = a.ctx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, '#fef08a');
  grad.addColorStop(0.5, '#facc15');
  grad.addColorStop(1, '#eab308');
  a.ctx.fillStyle = grad;
  a.ctx.fillRect(0, 0, S, S);

  r.ctx.fillStyle = '#363636';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#808080';
  b.ctx.fillRect(0, 0, S, S);
  drawNoiseDots(b.ctx, S, S, 2000, rng, 0.03, 0.08, false);

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 0.7 };
}

// 13. Cup Rim Striations Texture
function genCupRim() {
  const S = 512;
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  a.ctx.fillStyle = '#f8fafc';
  a.ctx.fillRect(0, 0, S, S);
  r.ctx.fillStyle = '#484848';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#808080';
  b.ctx.fillRect(0, 0, S, S);

  for (let y = 0; y < S; y += 16) {
    a.ctx.fillStyle = y % 32 === 0 ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.2)';
    a.ctx.fillRect(0, y, S, 6);
    b.ctx.fillStyle = y % 32 === 0 ? '#d8d8d8' : '#585858';
    b.ctx.fillRect(0, y, S, 6);
  }
  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.5 };
}

// 14. Animated Water Caustics (Tileable)
function genCaustics() {
  const S = 512;
  const rng = makeRng(424242);
  const c = makeCanvas(S, S);
  c.ctx.fillStyle = '#0369a1';
  c.ctx.fillRect(0, 0, S, S);

  // Overlapping bright sinusoidal ribbons for sparkling pool floor caustics
  for (let i = 0; i < 34; i++) {
    const cx = rng() * S;
    const cy = rng() * S;
    const rad = 28 + rng() * 68;
    const strokeAlpha = 0.22 + rng() * 0.28;
    c.ctx.strokeStyle = `rgba(186,230,253,${strokeAlpha.toFixed(3)})`;
    c.ctx.lineWidth = 3 + rng() * 4;
    for (let ox = -S; ox <= S; ox += S) {
      for (let oy = -S; oy <= S; oy += S) {
        c.ctx.beginPath();
        c.ctx.ellipse(cx + ox, cy + oy, rad, rad * (0.55 + rng() * 0.45), rng() * Math.PI, 0, Math.PI * 2);
        c.ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c.canvas);
  applyTextureSettings(tex, { repeatX: 3, repeatY: 3, srgb: true });
  return tex;
}

// 15. Theme Park Grass Meadow
function genGrassPark() {
  const S = 512;
  const rng = makeRng(314159);
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  a.ctx.fillStyle = '#4ade80';
  a.ctx.fillRect(0, 0, S, S);
  r.ctx.fillStyle = '#dedede';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#808080';
  b.ctx.fillRect(0, 0, S, S);

  // Soft lawn stripes
  for (let i = 0; i < 8; i++) {
    if (i % 2 === 0) {
      a.ctx.fillStyle = 'rgba(22,163,74,0.16)';
      a.ctx.fillRect(i * (S / 8), 0, S / 8, S);
    }
  }
  // Grass blades
  for (let i = 0; i < 3800; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const h = 4 + rng() * 8;
    const tilt = (rng() - 0.5) * 4;
    a.ctx.strokeStyle = rng() > 0.5 ? 'rgba(22,163,74,0.34)' : 'rgba(134,239,172,0.34)';
    a.ctx.lineWidth = 1.4;
    a.ctx.beginPath(); a.ctx.moveTo(x, y); a.ctx.lineTo(x + tilt, y - h); a.ctx.stroke();

    b.ctx.strokeStyle = rng() > 0.5 ? 'rgba(210,210,210,0.35)' : 'rgba(70,70,70,0.3)';
    b.ctx.beginPath(); b.ctx.moveTo(x, y); b.ctx.lineTo(x + tilt, y - h); b.ctx.stroke();
  }

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.5 };
}

// 16. Stone Plaza / Park Walkway Pavers
function genStonePlaza() {
  const S = 512;
  const rng = makeRng(271828);
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  a.ctx.fillStyle = '#cbd5e1';
  a.ctx.fillRect(0, 0, S, S);
  r.ctx.fillStyle = '#d0d0d0';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#303030';
  b.ctx.fillRect(0, 0, S, S);

  const rows = 4;
  const rh = S / rows;
  const rw = S / 4;
  const tones = ['#f1f5f9', '#e2e8f0', '#f8fafc', '#e6ebf2'];
  for (let gy = 0; gy < rows; gy++) {
    const offset = gy % 2 === 0 ? 0 : rw * 0.5;
    for (let gx = -1; gx <= 4; gx++) {
      const px = gx * rw + offset + 3;
      const py = gy * rh + 3;
      a.ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
      a.ctx.fillRect(px, py, rw - 6, rh - 6);
      b.ctx.fillStyle = '#dadada';
      b.ctx.fillRect(px, py, rw - 6, rh - 6);
      const rg = 130 + Math.floor(rng() * 45);
      r.ctx.fillStyle = `rgb(${rg},${rg},${rg})`;
      r.ctx.fillRect(px, py, rw - 6, rh - 6);
    }
  }
  drawNoiseDots(a.ctx, S, S, 2400, rng, 0.03, 0.09, true);
  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.8 };
}

// 17. Warm Beach Sand
function genSandBeach() {
  const S = 512;
  const rng = makeRng(161803);
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  a.ctx.fillStyle = '#fde68a';
  a.ctx.fillRect(0, 0, S, S);
  r.ctx.fillStyle = '#e6e6e6';
  r.ctx.fillRect(0, 0, S, S);
  b.ctx.fillStyle = '#808080';
  b.ctx.fillRect(0, 0, S, S);

  drawNoiseDots(a.ctx, S, S, 5000, rng, 0.06, 0.16, true);
  drawNoiseDots(a.ctx, S, S, 3500, rng, 0.06, 0.16, false);
  drawNoiseDots(b.ctx, S, S, 4500, rng, 0.08, 0.22, true);
  drawNoiseDots(b.ctx, S, S, 4500, rng, 0.08, 0.22, false);

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 1.2 };
}

// 18. Glossy Soft-Vinyl Collectible Toy Finish (neutral albedo + micro-sheen roughnessMap)
function genVinylToy() {
  const S = 512;
  const rng = makeRng(314159);
  const a = makeCanvas(S, S);
  const r = makeCanvas(S, S);
  const b = makeCanvas(S, S);

  // Clean near-white neutral albedo so MeshPhysicalMaterial color stays true & vibrant
  a.ctx.fillStyle = '#ffffff';
  a.ctx.fillRect(0, 0, S, S);

  // Glossy soft-vinyl roughness base (low-medium sheen ~0.24-0.34 when roughness=1 or modulated)
  r.ctx.fillStyle = '#484848';
  r.ctx.fillRect(0, 0, S, S);

  // Soft airbrushed tonal sheen variation (gives tactile vinyl toy depth, never flat plastic)
  for (let i = 0; i < 18; i++) {
    const cx = rng() * S;
    const cy = rng() * S;
    const rad = 56 + rng() * 110;
    const bright = rng() > 0.45;
    const grad = r.ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    grad.addColorStop(0, bright ? 'rgba(115,115,115,0.22)' : 'rgba(28,28,28,0.24)');
    grad.addColorStop(1, 'rgba(72,72,72,0)');
    r.ctx.fillStyle = grad;
    r.ctx.fillRect(0, 0, S, S);
  }
  drawNoiseDots(r.ctx, S, S, 1800, rng, 0.02, 0.055, true);
  drawNoiseDots(r.ctx, S, S, 1400, rng, 0.02, 0.045, false);

  // Ultra-subtle micro vinyl molding grain for bump/normal
  b.ctx.fillStyle = '#808080';
  b.ctx.fillRect(0, 0, S, S);
  drawNoiseDots(b.ctx, S, S, 2000, rng, 0.015, 0.04, true);
  drawNoiseDots(b.ctx, S, S, 2000, rng, 0.015, 0.04, false);

  return { albedo: a.canvas, rough: r.canvas, bump: b.canvas, normalStrength: 0.35 };
}

const GENERATORS = {
  poolTile: genPoolTile,
  wetConcrete: genWetConcrete,
  brushedMetal: genBrushedMetal,
  hazardStripe: genHazardStripe,
  waterBombLatex: genWaterBombLatex,
  woodDeck: genWoodDeck,
  umbrellaCanvas: genUmbrellaCanvas,
  buntingFabric: genBuntingFabric,
  jerseyFabric: genJerseyFabric,
  velcroNametag: genVelcroNametag,
  lifebuoy: genLifebuoy,
  rubberDuck: genRubberDuck,
  cupRim: genCupRim,
  grassPark: genGrassPark,
  stonePlaza: genStonePlaza,
  sandBeach: genSandBeach,
  vinylToy: genVinylToy
};

/**
 * Retrieves a cached procedural PBR texture set ({ map, roughnessMap, bumpMap, normalMap }).
 * Pass repeatX/repeatY to clone repeat settings safely while reusing the underlying Canvas image!
 */
export function getPBRSet(name, opts = {}) {
  const { renderer = null, repeatX = 1, repeatY = 1 } = opts;
  const cacheKey = `pbr:${name}`;
  if (!textureCache.has(cacheKey)) {
    const gen = GENERATORS[name];
    if (!gen) return null;
    textureCache.set(cacheKey, finalizePBRSet(gen(), { renderer, repeatX: 1, repeatY: 1 }));
  }
  const base = textureCache.get(cacheKey);
  if (repeatX === 1 && repeatY === 1) {
    if (renderer) {
      const aniso = getMaxAnisotropy(renderer);
      base.map.anisotropy = aniso;
      base.roughnessMap.anisotropy = aniso;
      base.bumpMap.anisotropy = aniso;
      if (base.normalMap) base.normalMap.anisotropy = aniso;
    }
    return base;
  }
  // Clone texture handles (share image buffer, cheap!) when custom repeat is requested
  const cloneTex = (t, srgb) => {
    const c = t.clone();
    c.needsUpdate = true;
    return applyTextureSettings(c, { renderer, repeatX, repeatY, srgb });
  };
  return {
    map: cloneTex(base.map, true),
    roughnessMap: cloneTex(base.roughnessMap, false),
    bumpMap: cloneTex(base.bumpMap, false),
    normalMap: base.normalMap ? cloneTex(base.normalMap, false) : null
  };
}

/**
 * Retrieves the cached animated water caustics texture.
 */
export function getCausticsTexture(renderer = null) {
  const key = 'special:caustics';
  if (!textureCache.has(key)) {
    textureCache.set(key, genCaustics());
  }
  const tex = textureCache.get(key);
  if (renderer) tex.anisotropy = getMaxAnisotropy(renderer);
  return tex;
}

/**
 * Creates a crisp individual Running Man Velcro nametag CanvasTexture (not globally cached).
 */
export function createNametagTexture(label = 'RM', accentHex = '#ef4444', renderer = null) {
  const { canvas, ctx } = makeCanvas(512, 256);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 18;
  ctx.strokeRect(12, 12, 488, 232);
  ctx.setLineDash([12, 8]);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 472, 216);
  ctx.setLineDash([]);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 84px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(label || 'RM').slice(0, 8), 256, 134);
  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureSettings(tex, { renderer, srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/**
 * Creates a high-texture MeshStandardMaterial bound to a cached PBR set.
 */
export function createPBRMaterial(setName, matOpts = {}, texOpts = {}) {
  const set = getPBRSet(setName, texOpts);
  if (!set) return new THREE.MeshStandardMaterial(matOpts);
  return new THREE.MeshStandardMaterial({
    map: set.map,
    roughnessMap: set.roughnessMap,
    bumpMap: set.bumpMap,
    bumpScale: matOpts.bumpScale !== undefined ? matOpts.bumpScale : 0.035,
    normalMap: set.normalMap || undefined,
    roughness: matOpts.roughness !== undefined ? matOpts.roughness : 0.72,
    metalness: matOpts.metalness !== undefined ? matOpts.metalness : 0.06,
    ...matOpts
  });
}

/**
 * Builds and caches a procedural PMREM sky + studio reflection environment map per renderer.
 */
export function createStudioEnvironment(renderer) {
  if (!renderer || typeof THREE.PMREMGenerator !== 'function') return null;
  if (pmremCache.has(renderer)) return pmremCache.get(renderer);
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader?.();
    const envScene = new THREE.Scene();

    // Bright daytime sky gradient sphere inside env scene
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(20, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.BackSide })
    );
    envScene.add(sky);

    // Warm sun softbox card
    const sunCard = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfffbeb })
    );
    sunCard.position.set(10, 12, 8);
    envScene.add(sunCard);

    // Cool turquoise pool bounce floor
    const poolFloor = new THREE.Mesh(
      new THREE.CircleGeometry(18, 16),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, side: THREE.DoubleSide })
    );
    poolFloor.rotation.x = -Math.PI / 2;
    poolFloor.position.y = -4;
    envScene.add(poolFloor);

    // Studio rim light cards for crisp specular highlights on latex & metal
    const cardA = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 5),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    );
    cardA.position.set(-10, 6, -6);
    cardA.lookAt(0, 0, 0);
    envScene.add(cardA);

    const cardB = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 4),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, side: THREE.DoubleSide })
    );
    cardB.position.set(8, 5, -9);
    cardB.lookAt(0, 0, 0);
    envScene.add(cardB);

    const rt = pmrem.fromScene(envScene, 0.035);
    pmrem.dispose();
    // Dispose temporary env geometries/materials
    envScene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });

    pmremCache.set(renderer, rt.texture);
    return rt.texture;
  } catch {
    return null;
  }
}

/**
 * Creates a bright, horizon-matched gradient sky dome with soft sun glow (never black!).
 */
export function createSkyDome({
  radius = 120,
  topColor = 0x0284c7,
  midColor = 0x38bdf8,
  bottomColor = 0xe0f2fe,
  sunDir = new THREE.Vector3(0.55, 0.65, 0.45)
} = {}) {
  const geo = new THREE.SphereGeometry(radius, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(topColor) },
      midColor: { value: new THREE.Color(midColor) },
      bottomColor: { value: new THREE.Color(bottomColor) },
      sunDir: { value: sunDir.clone().normalize() }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y + 0.12, 0.0, 1.0);
        vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.24, h));
        col = mix(col, topColor, smoothstep(0.24, 0.85, h));
        float sunDot = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.97, 0.86) * pow(sunDot, 24.0) * 0.34;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Reusable outdoor lighting + PMREM environment + PCF soft shadows + bright sky setup.
 */
export function applyOutdoorLighting(scene, renderer, {
  skyRadius = 120,
  fogColor = 0xdbeafe,
  fogNear = 36,
  fogFar = 95,
  sunPos = [14, 22, 12],
  shadowBounds = 22,
  sunIntensity = 1.65,
  hemiIntensity = 1.15,
  rimIntensity = 0.72
} = {}) {
  scene.background = new THREE.Color(0xbae6fd);
  if (fogFar > fogNear) {
    scene.fog = new THREE.Fog(fogColor, fogNear, fogFar);
  }

  const envTex = createStudioEnvironment(renderer);
  if (envTex) {
    scene.environment = envTex;
  }

  const skyDome = createSkyDome({ radius: skyRadius });
  scene.add(skyDome);

  const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x38bdf8, hemiIntensity);
  hemi.position.set(0, 32, 0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfffbeb, sunIntensity);
  sun.position.set(sunPos[0], sunPos[1], sunPos[2]);
  sun.castShadow = true;
  const sSize = getShadowMapSize();
  sun.shadow.mapSize.set(sSize, sSize);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 75;
  sun.shadow.camera.left = -shadowBounds;
  sun.shadow.camera.right = shadowBounds;
  sun.shadow.camera.top = shadowBounds;
  sun.shadow.camera.bottom = -shadowBounds;
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0x7dd3fc, rimIntensity);
  rim.position.set(-sunPos[0] * 0.7, sunPos[1] * 0.45, -sunPos[2] * 0.85);
  scene.add(rim);

  if (renderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
  }

  return { skyDome, hemi, sun, rim, envTex };
}

/**
 * Safely disposes scene-only geometries & materials while preserving globally cached textures.
 */
export function disposeSceneOnly(scene) {
  if (!scene) return;
  const cachedTextures = new Set();
  textureCache.forEach((entry) => {
    if (!entry) return;
    if (entry.isTexture) {
      cachedTextures.add(entry);
    } else {
      ['map', 'roughnessMap', 'bumpMap', 'normalMap'].forEach((k) => {
        if (entry[k]) cachedTextures.add(entry[k]);
      });
    }
  });
  scene.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function' && !obj.geometry.userData?.sharedGeometry) {
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
    mats.forEach((m) => {
      if (!m || m.userData?.sharedMaterial) return;
      ['map', 'roughnessMap', 'bumpMap', 'normalMap'].forEach((k) => {
        const tex = m[k];
        if (tex && !cachedTextures.has(tex) && !tex.userData?.sharedTexture && typeof tex.dispose === 'function') {
          tex.dispose();
        }
      });
      if (typeof m.dispose === 'function') m.dispose();
    });
  });
}

/**
 * Disposes all globally cached procedural textures (call only on full app teardown).
 */
export function disposeTextureCache() {
  textureCache.forEach((entry) => {
    if (!entry) return;
    if (entry.isTexture) {
      entry.dispose();
    } else {
      ['map', 'roughnessMap', 'bumpMap', 'normalMap'].forEach((k) => {
        if (entry[k] && typeof entry[k].dispose === 'function') entry[k].dispose();
      });
    }
  });
  textureCache.clear();
}
