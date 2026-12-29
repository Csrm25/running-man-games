// Shared WebGL Context-Loss Resilience, Safe Teardown, Arena Lighting & 120Hz+ ProMotion Perf Controller
// Complements js/textures3d.js (cached PBR maps & outdoor lighting).

import * as THREE from '../vendor/three.module.js?v=20261230h';
import { getPBRSet, getShadowMapSize } from './textures3d.js?v=20261230h';

/**
 * Adds a balanced studio PBR light rig (hemi + warm key + cool rim + soft fill)
 * using textures3d.js quality-aware shadow map sizing.
 */
export function applyArenaLighting(scene, preset = 'default') {
  const configs = {
    pirate: {
      hemiSky: 0xdbeafe, hemiGround: 0x261a12, hemiInt: 1.05,
      keyColor: 0xfff7ed, keyInt: 2.2, keyPos: [4.5, 7.5, 5.0],
      rimColor: 0x60a5fa, rimInt: 1.05, rimPos: [-5.0, 3.2, -4.0],
      fillColor: 0xfde68a, fillInt: 0.45, fillPos: [-3.5, 2.0, 4.5]
    },
    bokbulbok: {
      hemiSky: 0xe0f2fe, hemiGround: 0x292018, hemiInt: 1.1,
      keyColor: 0xfff7ed, keyInt: 2.25, keyPos: [3.2, 7.2, 5.2],
      rimColor: 0x38bdf8, rimInt: 0.95, rimPos: [-4.5, 3.5, -4.0],
      fillColor: 0xfef3c7, fillInt: 0.5, fillPos: [-3.0, 2.6, 4.2]
    },
    ddakji: {
      hemiSky: 0xe0f2fe, hemiGround: 0x292018, hemiInt: 1.0,
      keyColor: 0xfffbeb, keyInt: 2.25, keyPos: [3.5, 7.0, 4.0],
      rimColor: 0x60a5fa, rimInt: 1.05, rimPos: [-4.0, 3.2, -3.5],
      fillColor: 0xfde68a, fillInt: 0.42, fillPos: [4.0, 2.2, -3.0]
    },
    dart: {
      hemiSky: 0xe0f2fe, hemiGround: 0x1e293b, hemiInt: 1.15,
      keyColor: 0xfffbeb, keyInt: 2.15, keyPos: [3.0, 5.5, 6.2],
      rimColor: 0x38bdf8, rimInt: 1.0, rimPos: [-4.5, 3.0, 2.8],
      fillColor: 0xfef08a, fillInt: 0.5, fillPos: [0.0, -2.5, 4.5]
    },
    default: {
      hemiSky: 0xe0f2fe, hemiGround: 0x1e1b18, hemiInt: 1.0,
      keyColor: 0xfff7ed, keyInt: 2.0, keyPos: [4, 7, 5],
      rimColor: 0x60a5fa, rimInt: 0.85, rimPos: [-4, 3, -4],
      fillColor: 0xfde68a, fillInt: 0.35, fillPos: [-3, 2, 4]
    }
  };
  const cfg = configs[preset] || configs.default;
  const isMobile = typeof window !== 'undefined' && ((window.innerWidth || 1024) < 768);
  const shadowSize = Math.min(isMobile ? 512 : 1024, getShadowMapSize() || 1024);

  const hemi = new THREE.HemisphereLight(cfg.hemiSky, cfg.hemiGround, cfg.hemiInt);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(cfg.keyColor, cfg.keyInt);
  key.position.set(...cfg.keyPos);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.025;
  scene.add(key);

  const rim = new THREE.DirectionalLight(cfg.rimColor, cfg.rimInt);
  rim.position.set(...cfg.rimPos);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(cfg.fillColor, cfg.fillInt);
  fill.position.set(...cfg.fillPos);
  scene.add(fill);

  return { hemi, key, rim, fill };
}

/**
 * Convenience wrapper returning a cached PBR texture set from js/textures3d.js
 * with sharedTexture tagged so scene disposal leaves cached CanvasTextures intact.
 */
export function getSharedPBR(name, opts = {}) {
  const set = getPBRSet(name, opts);
  if (set) {
    for (const k of ['map', 'roughnessMap', 'bumpMap', 'normalMap']) {
      if (set[k]) set[k].userData = { ...(set[k].userData || {}), sharedTexture: true };
    }
  }
  return set;
}

export const applyStudioLighting = applyArenaLighting;
export const getWoodPBR = (opts = {}) => getSharedPBR('woodDeck', { repeatX: opts.repeatX ?? 1, repeatY: opts.repeatY ?? 1 });
export const getBrushedMetalPBR = (opts = {}) => getSharedPBR('brushedMetal', { repeatX: opts.repeatX ?? 1, repeatY: opts.repeatY ?? 1 });
export const getStudioPedestalPBR = (opts = {}) => getSharedPBR('stonePlaza', { repeatX: opts.repeatX ?? 1, repeatY: opts.repeatY ?? 1 });
export const getEggshellPBR = () => getSharedPBR('wetConcrete', { repeatX: 2, repeatY: 2 });
export const getCorkFeltPBR = () => getSharedPBR('buntingFabric', { repeatX: 2, repeatY: 2 });
export const getPaperFiberPBR = () => getSharedPBR('umbrellaCanvas', { repeatX: 2, repeatY: 2 });

/**
 * Attaches resilient webglcontextlost / webglcontextrestored handlers to a renderer canvas,
 * shows a lightweight zero-blur recovery banner during loss, and returns a cleanup function.
 */
export function attachWebGLContextHandlers(renderer, {
  container = null,
  onLost = null,
  onRestored = null,
  lostMessage = '3D graphics paused — restoring…'
} = {}) {
  const canvas = renderer?.domElement;
  if (!canvas) return () => {};

  let noticeEl = null;
  const showNotice = () => {
    if (!container || noticeEl) return;
    const computed = typeof getComputedStyle === 'function' ? getComputedStyle(container).position : '';
    if (computed === 'static') container.style.position = 'relative';
    noticeEl = document.createElement('div');
    noticeEl.className = 'rm-webgl-lost-banner';
    noticeEl.setAttribute('role', 'status');
    noticeEl.textContent = lostMessage;
    container.appendChild(noticeEl);
  };
  const hideNotice = () => {
    if (noticeEl) {
      noticeEl.remove();
      noticeEl = null;
    }
  };

  const handleLost = (e) => {
    e.preventDefault();
    showNotice();
    try { onLost?.(e); } catch (err) { console.warn('[webglcontextlost]', err); }
  };
  const handleRestored = (e) => {
    hideNotice();
    try { onRestored?.(e); } catch (err) { console.warn('[webglcontextrestored]', err); }
  };

  canvas.addEventListener('webglcontextlost', handleLost, false);
  canvas.addEventListener('webglcontextrestored', handleRestored, false);

  return () => {
    hideNotice();
    canvas.removeEventListener('webglcontextlost', handleLost, false);
    canvas.removeEventListener('webglcontextrestored', handleRestored, false);
  };
}

/**
 * Safely disposes geometries, materials, non-shared textures, OrbitControls, and WebGLRenderer.
 */
export function disposeSceneResources(scene, renderer = null, controls = null) {
  const disposeMat = (mat) => {
    if (!mat || mat.userData?.sharedMaterial) return;
    for (const key of ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap']) {
      const tex = mat[key];
      if (tex && typeof tex.dispose === 'function' && !tex.userData?.sharedTexture) {
        tex.dispose();
      }
    }
    mat.dispose?.();
  };

  if (scene && typeof scene.traverse === 'function') {
    scene.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function' && !obj.geometry.userData?.sharedGeometry) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(disposeMat);
        else disposeMat(obj.material);
      }
    });
  }

  controls?.dispose?.();
  renderer?.dispose?.();
}

let sharedFpsEl = null;
const isPerfDebugEnabled = (() => {
  try {
    return typeof location !== 'undefined' && /(?:[?&])debug=1(?:&|$)/.test(location.search || '');
  } catch {
    return false;
  }
})();

function getSharedFpsEl() {
  if (!isPerfDebugEnabled || typeof document === 'undefined') return null;
  if (!sharedFpsEl) {
    sharedFpsEl = document.createElement('div');
    sharedFpsEl.className = 'rm-fps-meter';
    sharedFpsEl.setAttribute('aria-hidden', 'true');
    sharedFpsEl.textContent = '-- FPS · -- ms';
    document.body.appendChild(sharedFpsEl);
  }
  return sharedFpsEl;
}

/**
 * 120Hz+ ProMotion frame controller:
 * - Zero-GC EMA frame-time tracker (dt clamped <= 0.05s)
 * - Dynamic DPR scaling with hysteresis if moving-average frame time drifts > 8.5ms
 * - Singleton live FPS / ms / DPR overlay strictly gated behind ?debug=1
 */
export function createPerfController(renderer, {
  label = '',
  minDpr = 1.0,
  maxDpr = null,
  targetHighMs = 8.5,
  targetLowMs = 6.2
} = {}) {
  const nativeDpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
  const ceilingDpr = Math.max(minDpr, Math.min(2, maxDpr ?? nativeDpr));
  let curDpr = ceilingDpr;
  let emaMs = 8.33;
  let lastNow = 0;
  let slowFrames = 0;
  let fastFrames = 0;
  let hudAccumMs = 0;
  let hudFrames = 0;

  return {
    tick(now) {
      if (lastNow <= 0) {
        lastNow = now;
        return 0.00833;
      }
      const rawMs = Math.max(0.5, now - lastNow);
      lastNow = now;
      const dt = Math.min(0.05, Math.max(0.001, rawMs / 1000));

      if (rawMs < 100) {
        emaMs = emaMs * 0.9 + rawMs * 0.1;
        if (renderer && typeof renderer.setPixelRatio === 'function') {
          if (emaMs > targetHighMs && curDpr > minDpr) {
            slowFrames += 1;
            fastFrames = 0;
            if (slowFrames >= 45) {
              curDpr = Math.max(minDpr, Math.round((curDpr - 0.25) * 100) / 100);
              renderer.setPixelRatio(curDpr);
              slowFrames = 0;
            }
          } else if (emaMs < targetLowMs && curDpr < ceilingDpr) {
            fastFrames += 1;
            slowFrames = 0;
            if (fastFrames >= 120) {
              curDpr = Math.min(ceilingDpr, Math.round((curDpr + 0.25) * 100) / 100);
              renderer.setPixelRatio(curDpr);
              fastFrames = 0;
            }
          } else {
            slowFrames = Math.max(0, slowFrames - 1);
            fastFrames = Math.max(0, fastFrames - 1);
          }
        }
      }

      if (isPerfDebugEnabled) {
        hudAccumMs += rawMs;
        hudFrames += 1;
        if (hudAccumMs >= 250) {
          const el = getSharedFpsEl();
          if (el) {
            const fps = Math.round((hudFrames * 1000) / Math.max(1, hudAccumMs));
            el.textContent = `${label ? `${label} · ` : ''}${fps} FPS · ${emaMs.toFixed(1)} ms · ${curDpr.toFixed(2)}x`;
          }
          hudAccumMs = 0;
          hudFrames = 0;
        }
      }

      return dt;
    },
    reset() {
      lastNow = 0;
      slowFrames = 0;
      fastFrames = 0;
      hudAccumMs = 0;
      hudFrames = 0;
    },
    getDpr() {
      return curDpr;
    }
  };
}

/**
 * Lightweight zero-GC rAF frame-rate sampler (EMA-smoothed over ~0.5s window, idle-safe).
 * Starts/stops cleanly so zero rAF or DOM overhead runs when not needed.
 */
export function createLiveFpsSampler() {
  let rafId = 0;
  let running = false;
  let lastTs = 0;
  let emaMs = 0;
  let samples = 0;

  function step(now) {
    if (!running) return;
    if (lastTs > 0) {
      const rawMs = now - lastTs;
      if (rawMs > 1 && rawMs < 120) {
        emaMs = emaMs === 0 ? rawMs : emaMs * 0.88 + rawMs * 0.12;
        samples += 1;
      }
    }
    lastTs = now;
    rafId = requestAnimationFrame(step);
  }

  return {
    start() {
      if (running || typeof requestAnimationFrame !== 'function') return;
      running = true;
      lastTs = 0;
      rafId = requestAnimationFrame(step);
    },
    stop() {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTs = 0;
    },
    getFps() {
      if (samples < 4 || emaMs <= 0) return 0;
      return Math.min(240, Math.max(1, Math.round(1000 / emaMs)));
    },
    getFrameMs() {
      return emaMs;
    }
  };
}

