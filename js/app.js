// Running Man 3D Interactive Games Hub — Coordinator, R-Coin Store & Variety Captions (자막)

import { sound } from './audio.js';
import { initMouseGame } from './mouse-game.js';
import { initPirate3D } from './pirate3d.js';
import { initNametagArena } from './nametag-arena.js';
import { initDdakji3D } from './ddakji3d.js';
import { initBokbulbok3D } from './bokbulbok3d.js';

const STORAGE_KEY = 'rm_3d_rcoins_v2';
let rCoins = Number(localStorage.getItem(STORAGE_KEY) || 0);

const coinEl = document.getElementById('r-coin-count');
const captionLayer = document.getElementById('variety-caption-layer');

export function addRCoins(amount) {
  rCoins = Math.max(0, rCoins + amount);
  localStorage.setItem(STORAGE_KEY, String(rCoins));
  if (coinEl) {
    coinEl.textContent = String(rCoins);
    coinEl.animate(
      [
        { transform: 'scale(1)', color: '#ffffff' },
        { transform: 'scale(1.35)', color: '#ffd026' },
        { transform: 'scale(1)', color: '#ffffff' }
      ],
      { duration: 340, easing: 'ease-out' }
    );
  }
}

export function showVarietyCaption(text, variant = 'normal') {
  if (!captionLayer) return;
  const el = document.createElement('div');
  el.className = `rm-jamak ${variant === 'danger' ? 'danger' : variant === 'win' ? 'win' : ''}`;
  el.textContent = text;
  captionLayer.appendChild(el);
  setTimeout(() => el.remove(), 2150);
}

// Initialize Header Controls
if (coinEl) coinEl.textContent = String(rCoins);

const sfxBtn = document.getElementById('btn-sfx-toggle');
const voiceBtn = document.getElementById('btn-voice-toggle');

sfxBtn?.addEventListener('click', () => {
  sound.sfxOn = !sound.sfxOn;
  sfxBtn.setAttribute('aria-pressed', String(sound.sfxOn));
  sfxBtn.textContent = sound.sfxOn ? '🔊 音效：開' : '🔇 音效：關';
});

voiceBtn?.addEventListener('click', () => {
  sound.voiceOn = !sound.voiceOn;
  voiceBtn.setAttribute('aria-pressed', String(sound.voiceOn));
  voiceBtn.textContent = sound.voiceOn ? '🗣️ 韓語口號：開' : '🙊 韓語口號：關';
});

// Lazy-init & lifecycle management for 5 interactive game tabs
const controllers = {};
let activeTab = 'mouse';

function ensureTabInitialized(tabName) {
  if (controllers[tabName]) return controllers[tabName];
  const api = { addRCoins, showVarietyCaption, isActive: () => activeTab === tabName };
  if (tabName === 'mouse') controllers.mouse = initMouseGame(api);
  else if (tabName === 'pirate') controllers.pirate = initPirate3D(api);
  else if (tabName === 'nametag') controllers.nametag = initNametagArena(api);
  else if (tabName === 'ddakji') controllers.ddakji = initDdakji3D(api);
  else if (tabName === 'bokbulbok') controllers.bokbulbok = initBokbulbok3D(api);
  return controllers[tabName];
}

function switchTab(nextTab) {
  if (activeTab === nextTab) return;
  controllers[activeTab]?.onPause?.();
  activeTab = nextTab;

  document.querySelectorAll('.game-tab-btn').forEach((btn) => {
    const selected = btn.dataset.tab === nextTab;
    btn.setAttribute('aria-selected', String(selected));
  });

  ['mouse', 'pirate', 'nametag', 'ddakji', 'bokbulbok'].forEach((name) => {
    const panel = document.getElementById(`tab-${name}`);
    if (panel) panel.hidden = name !== nextTab;
  });

  const ctrl = ensureTabInitialized(nextTab);
  requestAnimationFrame(() => {
    ctrl?.onResume?.();
  });
}

document.querySelectorAll('.game-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.playTick();
    switchTab(btn.dataset.tab);
  });
});

// Boot first tab immediately
window.addEventListener('DOMContentLoaded', () => {
  const ctrl = ensureTabInitialized('mouse');
  ctrl?.onResume?.();
});
