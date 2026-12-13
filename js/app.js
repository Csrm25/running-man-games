// Running Man 3D Interactive Games Hub — Coordinator, Unified Store Bridge & Variety Captions (자막)

import { sound } from './audio.js?v=20261213d';
import { store } from './store.js?v=20261213d';
import { initHubUI } from './hub-ui.js?v=20261213d';
import { initMouseGame } from './mouse-game.js?v=20261213d';
import { initPirate3D } from './pirate3d.js?v=20261213d';
import { initNametagArena } from './nametag-arena.js?v=20261213d';
import { initDdakji3D } from './ddakji3d.js?v=20261213d';
import { initBokbulbok3D } from './bokbulbok3d.js?v=20261213d';

const captionLayer = document.getElementById('variety-caption-layer');

export function showVarietyCaption(text, variant = 'normal') {
  if (!captionLayer) return;
  const el = document.createElement('div');
  el.className = `rm-jamak ${variant === 'danger' ? 'danger' : variant === 'win' ? 'win' : ''}`;
  el.textContent = text;
  captionLayer.appendChild(el);
  setTimeout(() => el.remove(), 2150);
}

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
  const api = {
    recordGameOutcome: (opts) => store.recordGameOutcome(opts),
    getGameRewards: (id) => store.getGameRewardConfig(id),
    showVarietyCaption,
    isActive: () => activeTab === tabName
  };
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

// Boot Hub UI + first tab immediately
window.addEventListener('DOMContentLoaded', () => {
  initHubUI(store, { showVarietyCaption });
  const ctrl = ensureTabInitialized('mouse');
  ctrl?.onResume?.();
});
