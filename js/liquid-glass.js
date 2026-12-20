// Progressive Apple Liquid Glass module (zero dependencies, ES2020-safe)
// Layer 1: Pointer-following specular sheen via --lg-x / --lg-y CSS custom properties
// Layer 2: Chromium-only rounded-rect SDF rim refraction via inline SVG <filter>

const SVG_NS = 'http://www.w3.org/2000/svg';
let defsEl = null;
let filterCounter = 0;

function supportsBackdropUrlFilter() {
  if (typeof window === 'undefined' || !window.CSS || !CSS.supports) return false;
  // Exclude Safari / WebKit where backdrop-filter: url(#...) is unsupported or flickers
  const ua = navigator.userAgent || '';
  const isChromium = /Chrome|Chromium|Edg\//.test(ua) && !/OPR\//.test(ua);
  if (!isChromium) return false;
  try {
    return CSS.supports('backdrop-filter', 'url(#lg-test)');
  } catch {
    return false;
  }
}

function ensureSvgDefs() {
  if (defsEl) return defsEl;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'fixed';
  svg.style.width = '0';
  svg.style.height = '0';
  svg.style.pointerEvents = 'none';
  svg.style.overflow = 'hidden';
  defsEl = document.createElementNS(SVG_NS, 'defs');
  svg.appendChild(defsEl);
  document.body.appendChild(svg);
  return defsEl;
}

// Signed distance to a rounded rectangle centered at (w/2, h/2)
function roundedRectSdf(px, py, w, h, r) {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const dx = Math.abs(px - cx) - (cx - r);
  const dy = Math.abs(py - cy) - (cy - r);
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - r;
}

function buildDisplacementDataUrl(width, height, radius, bezel = 16) {
  const w = Math.max(32, Math.min(512, Math.round(width)));
  const h = Math.max(24, Math.min(512, Math.round(height)));
  const r = Math.min(radius, Math.min(w, h) * 0.5);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(w, h);
  const d = img.data;
  const invBezel = 1 / Math.max(4, bezel);

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const dist = roundedRectSdf(x + 0.5, y + 0.5, w, h, r);
      // Neutral 128 in center so text stays razor sharp
      if (dist < -bezel || dist > 2) {
        d[idx] = 128;
        d[idx + 1] = 128;
        d[idx + 2] = 128;
        d[idx + 3] = 255;
        continue;
      }
      // Approximate outward normal via central differences
      const gx = roundedRectSdf(x + 1.5, y + 0.5, w, h, r) - roundedRectSdf(x - 0.5, y + 0.5, w, h, r);
      const gy = roundedRectSdf(x + 0.5, y + 1.5, w, h, r) - roundedRectSdf(x + 0.5, y - 0.5, w, h, r);
      const len = Math.hypot(gx, gy) || 1;
      const nx = gx / len;
      const ny = gy / len;
      const t = Math.max(0, Math.min(1, 1 + dist * invBezel));
      const strength = t * t * (3 - 2 * t); // smoothstep near rim

      d[idx] = Math.round(128 + nx * strength * 120);
      d[idx + 1] = Math.round(128 + ny * strength * 120);
      d[idx + 2] = 128;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function attachRimRefraction(el) {
  const id = `lg-refract-${(filterCounter += 1)}`;
  const defs = ensureSvgDefs();
  const filter = document.createElementNS(SVG_NS, 'filter');
  filter.setAttribute('id', id);
  filter.setAttribute('color-interpolation-filters', 'sRGB');
  filter.setAttribute('x', '0%');
  filter.setAttribute('y', '0%');
  filter.setAttribute('width', '100%');
  filter.setAttribute('height', '100%');

  const feImg = document.createElementNS(SVG_NS, 'feImage');
  feImg.setAttribute('result', 'map');
  feImg.setAttribute('preserveAspectRatio', 'none');

  const feDisp = document.createElementNS(SVG_NS, 'feDisplacementMap');
  feDisp.setAttribute('in', 'SourceGraphic');
  feDisp.setAttribute('in2', 'map');
  feDisp.setAttribute('scale', '10');
  feDisp.setAttribute('xChannelSelector', 'R');
  feDisp.setAttribute('yChannelSelector', 'G');

  filter.appendChild(feImg);
  filter.appendChild(feDisp);
  defs.appendChild(filter);

  const rebuild = () => {
    const rect = el.getBoundingClientRect();
    if (rect.width < 24 || rect.height < 18) return;
    const cs = window.getComputedStyle(el);
    const radius = parseFloat(cs.borderTopLeftRadius) || 18;
    const url = buildDisplacementDataUrl(rect.width, rect.height, radius, 14);
    if (!url) return;
    feImg.setAttribute('href', url);
    el.style.backdropFilter = `url(#${id}) blur(18px) saturate(185%) brightness(1.06)`;
  };

  rebuild();
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      window.requestAnimationFrame(rebuild);
    });
    ro.observe(el);
  }
}

export function initLiquidGlass(root = document) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const canRefract = supportsBackdropUrlFilter();
  const targets = root.querySelectorAll('[data-liquid-glass]');

  targets.forEach((el) => {
    if (el.dataset.lgInit === '1') return;
    el.dataset.lgInit = '1';

    // Layer 1: pointer/touch-following specular sheen
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const x = ((e.clientX - r.left) / r.width) * 100;
      const y = ((e.clientY - r.top) / r.height) * 100;
      el.style.setProperty('--lg-x', `${x.toFixed(1)}%`);
      el.style.setProperty('--lg-y', `${y.toFixed(1)}%`);
    }, { passive: true });

    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--lg-x', '50%');
      el.style.setProperty('--lg-y', '0%');
    }, { passive: true });

    // Layer 2: Chromium-only real rim refraction
    if (canRefract) {
      attachRimRefraction(el);
    }
  });
}
