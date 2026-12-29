// Running Man 3D Games Hub — Reusable Game Juice Helpers (pure local JS, zero external assets)

import { sound } from './audio.js?v=20261229d';

let audioCtx = null;
let audioUnlocked = false;

function getAudioCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    try { audioCtx.resume(); } catch {}
  }
  return audioCtx;
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    if (audioUnlocked) return;
    audioUnlocked = true;
    getAudioCtx();
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('touchstart', unlock, { passive: true, once: true });
  window.addEventListener('keydown', unlock, { passive: true, once: true });
}

function isMuted() {
  try {
    const prefs = sound?.getPrefs?.();
    if (!prefs) return false;
    return Boolean(prefs.muted || prefs.sfxOn === false || Number(prefs.sfxVolume) <= 0);
  } catch {
    return false;
  }
}

sound?.subscribe?.((prefs) => {
  if (!audioCtx) return;
  try {
    if (prefs.muted || prefs.sfxOn === false || Number(prefs.sfxVolume) <= 0) {
      if (audioCtx.state === 'running') audioCtx.suspend().catch(() => {});
    }
  } catch {}
});

/**
 * CSS transform spring shake that cleans up cleanly.
 * @param {HTMLElement|null} el
 * @param {number} intensityPx
 * @param {number} durationMs
 */
export function shakeEl(el, intensityPx = 6, durationMs = 180) {
  if (!el || typeof el.style === 'undefined' || !intensityPx || durationMs <= 0) return;
  if (el._rmShakeRaf) {
    cancelAnimationFrame(el._rmShakeRaf);
    el._rmShakeRaf = null;
  }
  const prevTransform = el._rmShakeOrigTransform !== undefined
    ? el._rmShakeOrigTransform
    : (el.style.transform || '');
  el._rmShakeOrigTransform = prevTransform;

  const start = performance.now();
  const step = (now) => {
    const elapsed = now - start;
    if (elapsed >= durationMs) {
      el.style.transform = prevTransform;
      delete el._rmShakeOrigTransform;
      el._rmShakeRaf = null;
      return;
    }
    const p = elapsed / durationMs;
    const decay = 1 - p;
    const angle = p * Math.PI * 10;
    const dx = Math.sin(angle) * intensityPx * decay;
    const dy = Math.cos(angle * 0.85) * intensityPx * 0.55 * decay;
    el.style.transform = `${prevTransform ? `${prevTransform} ` : ''}translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    el._rmShakeRaf = requestAnimationFrame(step);
  };
  el._rmShakeRaf = requestAnimationFrame(step);
}

/**
 * Short promise pause / animation freeze beat.
 * @param {number} durationMs
 * @returns {Promise<void>}
 */
export function hitstop(durationMs = 80) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(durationMs) || 0)));
}

/**
 * Safely guarded haptic feedback.
 * @param {number|number[]} pattern
 */
export function haptic(pattern = [15]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported vibration errors
  }
}

/**
 * Lightweight GPU-composited spark burst overlay, auto-removes DOM nodes.
 * @param {HTMLElement|HTMLCanvasElement|null} containerOrCanvas
 * @param {number} x
 * @param {number} y
 * @param {string} color
 * @param {number} count
 */
export function burstParticles(containerOrCanvas, x, y, color = '#ffd166', count = 16) {
  if (!containerOrCanvas || typeof document === 'undefined') return;
  const host = containerOrCanvas.tagName === 'CANVAS'
    ? (containerOrCanvas.parentElement || document.body)
    : containerOrCanvas;
  if (!host) return;

  const rect = host.getBoundingClientRect();
  const px = Number.isFinite(x) ? x : rect.width * 0.5;
  const py = Number.isFinite(y) ? y : rect.height * 0.5;

  const computedPos = getComputedStyle(host).position;
  if (computedPos === 'static') {
    host.style.position = 'relative';
  }

  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:40;';

  const n = Math.max(4, Math.min(36, Number(count) || 16));
  const duration = 480;

  for (let i = 0; i < n; i++) {
    const dot = document.createElement('span');
    const size = 4 + (i % 4) * 2;
    const angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.45;
    const dist = 28 + Math.random() * 58;
    const tx = Math.cos(angle) * dist;
    const ty = Math.sin(angle) * dist - 10;

    dot.style.cssText = [
      'position:absolute',
      `left:${px.toFixed(1)}px`,
      `top:${py.toFixed(1)}px`,
      `width:${size}px`,
      `height:${size}px`,
      'border-radius:999px',
      `background:${color}`,
      `box-shadow:0 0 8px ${color}`,
      'transform:translate3d(-50%,-50%,0) scale(1)',
      'opacity:1',
      `transition:transform ${duration}ms cubic-bezier(.16,.84,.44,1), opacity ${duration}ms ease-out`,
      'will-change:transform,opacity'
    ].join(';');

    layer.appendChild(dot);
    requestAnimationFrame(() => {
      dot.style.transform = `translate3d(calc(-50% + ${tx.toFixed(1)}px), calc(-50% + ${ty.toFixed(1)}px), 0) scale(0.25)`;
      dot.style.opacity = '0';
    });
  }

  host.appendChild(layer);
  setTimeout(() => layer.remove(), duration + 80);
}

function getSfxGainValue() {
  try {
    const v = Number(sound?.getPrefs?.()?.sfxVolume);
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v / 100)) * 0.28 : 0.2;
  } catch {
    return 0.2;
  }
}

/**
 * Pure Web Audio API SFX synthesizer unlocked on first tap.
 * @param {'stab'|'boom'|'flip'|'win'|'lose'|'coin'} type
 */
export function playSfx(type) {
  if (isMuted()) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const baseVol = getSfxGainValue();

  const tone = (freqStart, freqEnd, dur, wave = 'triangle', vol = 1, delay = 0) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freqStart, now + delay);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + delay + dur);
    }
    g.gain.setValueAtTime(0.0001, now + delay);
    g.gain.linearRampToValueAtTime(baseVol * vol, now + delay + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + dur + 0.02);
  };

  if (type === 'stab') {
    tone(520, 140, 0.09, 'sawtooth', 0.7);
    tone(1100, 620, 0.06, 'triangle', 0.45, 0.01);
  } else if (type === 'boom') {
    tone(150, 32, 0.42, 'sawtooth', 1.15);
    tone(95, 24, 0.5, 'square', 0.75, 0.02);
    tone(420, 90, 0.16, 'triangle', 0.65, 0.01);
  } else if (type === 'flip') {
    tone(260, 720, 0.14, 'triangle', 0.85);
    tone(720, 1040, 0.12, 'sine', 0.55, 0.08);
  } else if (type === 'win') {
    tone(523.25, 523.25, 0.12, 'triangle', 0.8, 0);
    tone(659.25, 659.25, 0.12, 'triangle', 0.8, 0.09);
    tone(783.99, 783.99, 0.16, 'triangle', 0.85, 0.18);
    tone(1046.5, 1046.5, 0.28, 'sine', 0.9, 0.28);
  } else if (type === 'lose') {
    tone(330, 293.66, 0.16, 'sawtooth', 0.6, 0);
    tone(261.63, 196, 0.28, 'sawtooth', 0.65, 0.14);
  } else if (type === 'coin') {
    tone(987.77, 1318.51, 0.09, 'sine', 0.75, 0);
    tone(1318.51, 1567.98, 0.14, 'sine', 0.6, 0.06);
  }
}
