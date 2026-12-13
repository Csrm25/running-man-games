// Running Man 3D Interactive Games Hub — Coordinator, Unified Store Bridge, Audio Mixer & Variety Captions (자막)

import { sound } from './audio.js?v=20261213f';
import { store } from './store.js?v=20261213f';
import { initHubUI } from './hub-ui.js?v=20261213f';
import { initMouseGame } from './mouse-game.js?v=20261213f';
import { initPirate3D } from './pirate3d.js?v=20261213f';
import { initNametagArena } from './nametag-arena.js?v=20261213f';
import { initDdakji3D } from './ddakji3d.js?v=20261213f';
import { initBokbulbok3D } from './bokbulbok3d.js?v=20261213f';
import { initTugOfWar } from './tugofwar.js?v=20261213f';
import { initWaterGun } from './watergun.js?v=20261213f';
import { initDart3D } from './dart3d.js?v=20261213f';

const captionLayer = document.getElementById('variety-caption-layer');

export function showVarietyCaption(text, variant = 'normal') {
  if (!captionLayer) return;
  const el = document.createElement('div');
  el.className = `rm-jamak ${variant === 'danger' ? 'danger' : variant === 'win' ? 'win' : ''}`;
  el.textContent = text;
  captionLayer.appendChild(el);
  setTimeout(() => el.remove(), 2150);
}

// Header Audio Mixer Controls (persisted in LocalStorage via sound)
const muteBtn = document.getElementById('btn-mute-toggle');
const bgmBtn = document.getElementById('btn-bgm-toggle');
const bgmSlider = document.getElementById('slider-bgm-vol');
const sfxBtn = document.getElementById('btn-sfx-toggle');
const sfxSlider = document.getElementById('slider-sfx-vol');
const voiceBtn = document.getElementById('btn-voice-toggle');

function syncAudioControls(prefs) {
  if (muteBtn) {
    muteBtn.setAttribute('aria-pressed', String(prefs.muted));
    muteBtn.textContent = prefs.muted ? '🔇 已靜音' : '🔊 總音訊：開';
  }
  if (bgmBtn) {
    bgmBtn.setAttribute('aria-pressed', String(prefs.bgmOn && !prefs.muted));
    bgmBtn.textContent = prefs.bgmOn ? '🎵 配樂：開' : '🎵 配樂：關';
  }
  if (bgmSlider) {
    bgmSlider.value = String(prefs.bgmVolume);
    bgmSlider.disabled = prefs.muted || !prefs.bgmOn;
  }
  if (sfxBtn) {
    sfxBtn.setAttribute('aria-pressed', String(prefs.sfxOn && !prefs.muted));
    sfxBtn.textContent = prefs.sfxOn ? '💥 音效：開' : '💥 音效：關';
  }
  if (sfxSlider) {
    sfxSlider.value = String(prefs.sfxVolume);
    sfxSlider.disabled = prefs.muted || !prefs.sfxOn;
  }
  if (voiceBtn) {
    voiceBtn.setAttribute('aria-pressed', String(prefs.voiceOn && !prefs.muted));
    voiceBtn.textContent = prefs.voiceOn ? '🗣️ 韓語口號：開' : '🙊 韓語口號：關';
  }
}

sound.subscribe(syncAudioControls);
syncAudioControls(sound.getPrefs());

muteBtn?.addEventListener('click', () => {
  sound.unlockAudio();
  const muted = sound.toggleMute();
  if (!muted) sound.playTick();
});

bgmBtn?.addEventListener('click', () => {
  sound.unlockAudio();
  sound.setBgmOn(!sound.getPrefs().bgmOn);
  sound.playTick();
});

sfxBtn?.addEventListener('click', () => {
  sound.unlockAudio();
  sound.setSfxOn(!sound.getPrefs().sfxOn);
  sound.playTick();
});

voiceBtn?.addEventListener('click', () => {
  sound.unlockAudio();
  sound.setVoiceOn(!sound.getPrefs().voiceOn);
  sound.playTick();
});

bgmSlider?.addEventListener('input', () => {
  sound.unlockAudio();
  sound.setBgmVolume(bgmSlider.value);
});

sfxSlider?.addEventListener('input', () => {
  sound.unlockAudio();
  sound.setSfxVolume(sfxSlider.value);
});

// Lazy-init & lifecycle management for all 6 interactive game tabs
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
  else if (tabName === 'tugofwar') controllers.tugofwar = initTugOfWar(api);
  else if (tabName === 'watergun') controllers.watergun = initWaterGun(api);
  else if (tabName === 'dart') controllers.dart = initDart3D(api);
  return controllers[tabName];
}

function switchTab(nextTab) {
  if (activeTab === nextTab) return;
  controllers[activeTab]?.onPause?.();
  activeTab = nextTab;
  sound.setBgmTheme(nextTab);

  document.querySelectorAll('.game-tab-btn').forEach((btn) => {
    const selected = btn.dataset.tab === nextTab;
    btn.setAttribute('aria-selected', String(selected));
  });

  ['mouse', 'pirate', 'nametag', 'ddakji', 'bokbulbok', 'tugofwar', 'watergun', 'dart'].forEach((name) => {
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
    sound.unlockAudio();
    sound.playTick();
    switchTab(btn.dataset.tab);
  });
});

// Boot Hub UI + first tab + initial BGM theme
window.addEventListener('DOMContentLoaded', () => {
  initHubUI(store, { showVarietyCaption });
  sound.setBgmTheme('mouse');
  const ctrl = ensureTabInitialized('mouse');
  ctrl?.onResume?.();
});
