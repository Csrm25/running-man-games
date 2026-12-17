// Running Man 3D Interactive Games Hub — Coordinator, Unified Store Bridge, Audio Mixer & Variety Captions (자막)

import { sound } from './audio.js?v=20261217d';
import { store } from './store.js?v=20261217d';
import { initHubUI } from './hub-ui.js?v=20261217d';
import { initMouseGame } from './mouse-game.js?v=20261217d';
import { initPirate3D } from './pirate3d.js?v=20261217d';
import { initNametagArena } from './nametag-arena.js?v=20261217d';
import { initDdakji3D } from './ddakji3d.js?v=20261217d';
import { initBokbulbok3D } from './bokbulbok3d.js?v=20261217d';
import { initTugOfWar } from './tugofwar.js?v=20261217d';
import { initWaterGun } from './watergun.js?v=20261217d';
import { initDart3D } from './dart3d.js?v=20261217d';
import { initNunchiGame } from './nunchi.js?v=20261217d';
import { initFirstTimeNameSetup, createBettingManager } from './betting.js?v=20261217d';
import { getLang, setLang, applyTranslations, onLangChange, t } from './i18n.js?v=20261217d';

const langSelector = document.getElementById('lang-selector');
if (langSelector) {
  langSelector.value = getLang();
  langSelector.addEventListener('change', (e) => {
    setLang(e.target.value);
  });
}
applyTranslations(document);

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
    muteBtn.textContent = prefs.muted ? t('audio.muteOn') : t('audio.muteOff');
  }
  if (bgmBtn) {
    bgmBtn.setAttribute('aria-pressed', String(prefs.bgmOn && !prefs.muted));
    bgmBtn.textContent = (prefs.muted || !prefs.bgmOn) ? t('audio.bgmOff') : t('audio.bgmOn');
  }
  if (bgmSlider) {
    bgmSlider.value = String(prefs.bgmVolume);
    bgmSlider.disabled = prefs.muted || !prefs.bgmOn;
  }
  if (sfxBtn) {
    sfxBtn.setAttribute('aria-pressed', String(prefs.sfxOn && !prefs.muted));
    sfxBtn.textContent = (prefs.muted || !prefs.sfxOn) ? t('audio.sfxOff') : t('audio.sfxOn');
  }
  if (sfxSlider) {
    sfxSlider.value = String(prefs.sfxVolume);
    sfxSlider.disabled = prefs.muted || !prefs.sfxOn;
  }
  if (voiceBtn) {
    voiceBtn.setAttribute('aria-pressed', String(prefs.voiceOn && !prefs.muted));
    voiceBtn.textContent = (prefs.muted || !prefs.voiceOn) ? t('audio.voiceOff') : t('audio.voiceOn');
  }
}

sound.subscribe(syncAudioControls);
syncAudioControls(sound.getPrefs());
onLangChange(() => syncAudioControls(sound.getPrefs()));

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

// Lazy-init & lifecycle management for all 8 interactive game tabs + Platform-Wide Mode
const controllers = {};
let activeTab = 'pirate';
let platformMode = localStorage.getItem('rm_platform_mode_v1') || 'ai-battle';
const modeRosterEl = document.getElementById('platform-mode-roster');

function setPlatformMode(nextMode) {
  if (!nextMode || platformMode === nextMode) return;
  platformMode = nextMode;
  try { localStorage.setItem('rm_platform_mode_v1', nextMode); } catch {}
  const nSel = document.getElementById('nunchi-mode-select');
  if (nSel) nSel.value = nextMode;
  document.querySelectorAll('.platform-mode-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.mode === nextMode));
  });
  if (modeRosterEl) {
    modeRosterEl.hidden = nextMode !== 'multiplayer-preview';
  }
  const pirateSelect = document.getElementById('pirate-mode-select');
  if (pirateSelect && pirateSelect.value !== nextMode) {
    pirateSelect.value = nextMode;
    pirateSelect.dispatchEvent(new Event('change'));
  }
  Object.values(controllers).forEach((ctrl) => ctrl?.onModeChange?.(nextMode));
}

document.querySelectorAll('.platform-mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.unlockAudio();
    sound.playTick();
    setPlatformMode(btn.dataset.mode);
  });
});

function ensureTabInitialized(tabName) {
  if (controllers[tabName]) return controllers[tabName];
  const api = {
    recordGameOutcome: (opts) => {
      if (activeTab !== tabName) {
        return { applied: false, delta: 0, appliedDelta: 0, blockedByTabSwitch: true };
      }
      const gId = opts?.gameId || tabName;
      const hasBet = Boolean(betting?.getPendingBet?.(gId) && !betting.getPendingBet(gId).settled);
      const res = store.recordGameOutcome({ ...opts, skipCoinDelta: hasBet });
      betting.settleGameOutcome(gId, opts?.outcome, res);
      return res;
    },
    getGameRewards: (id) => store.getGameRewardConfig(id),
    getPlatformMode: () => platformMode,
    showVarietyCaption: (text, variant) => {
      if (activeTab !== tabName) return;
      showVarietyCaption(text, variant);
    },
    isActive: () => activeTab === tabName && !document.hidden
  };
  if (tabName === 'mouse') controllers.mouse = initMouseGame(api);
  else if (tabName === 'pirate') controllers.pirate = initPirate3D(api);
  else if (tabName === 'nametag') controllers.nametag = initNametagArena(api);
  else if (tabName === 'ddakji') controllers.ddakji = initDdakji3D(api);
  else if (tabName === 'bokbulbok') controllers.bokbulbok = initBokbulbok3D(api);
  else if (tabName === 'tugofwar') controllers.tugofwar = initTugOfWar(api);
  else if (tabName === 'watergun') controllers.watergun = initWaterGun(api);
  else if (tabName === 'dart') controllers.dart = initDart3D(api);
  else if (tabName === 'nunchi') controllers.nunchi = initNunchiGame({ store, showVarietyCaption: api.showVarietyCaption });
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
    if (selected && btn.scrollIntoView) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  });

  ['mouse', 'pirate', 'nametag', 'ddakji', 'bokbulbok', 'tugofwar', 'watergun', 'dart', 'nunchi'].forEach((name) => {
    const panel = document.getElementById(`tab-${name}`);
    if (panel) panel.hidden = name !== nextTab;
  });

  const ctrl = ensureTabInitialized(nextTab);
  window.__rmBetting?.openModeModal?.(nextTab, true);
  requestAnimationFrame(() => {
    ctrl?.onResume?.();
    window.dispatchEvent(new Event('resize'));
  });
}

document.querySelectorAll('.game-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.unlockAudio();
    sound.playTick();
    switchTab(btn.dataset.tab);
  });
});

window.__rmPauseActiveGame = () => controllers[activeTab]?.onPause?.();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    controllers[activeTab]?.onPause?.();
  }
});

let betting;

// Boot Hub UI + first tab + initial BGM theme

function initSettingsSheet() {
  const btn = document.getElementById('btn-settings-sheet');
  if (!btn) return;
  let sheet = document.getElementById('rm-settings-sheet');
  if (!sheet) {
    sheet = document.createElement('div');
    sheet.id = 'rm-settings-sheet';
    sheet.className = 'hub-modal-backdrop';
    sheet.hidden = true;
    sheet.innerHTML = '<div class="hub-modal" style="max-width:440px;"><div class="hub-modal-head"><h2>⚙️</h2><button type="button" class="hub-close-btn" id="rm-settings-close" aria-label="Close">✕</button></div><div class="hub-modal-body" id="rm-settings-body" style="padding:16px; display:flex; flex-direction:column; gap:12px; align-items:center;"></div></div>';
    document.body.appendChild(sheet);
    const body = document.getElementById('rm-settings-body');
    ['lang-selector', 'btn-daily-login', 'header-streak-badge', 'platform-mode-bar'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) body.appendChild(el);
    });
    const audioBar = document.querySelector('.audio-mixer-bar');
    if (audioBar) body.appendChild(audioBar);
    sheet.addEventListener('click', (e) => {
      if (e.target === sheet || e.target.id === 'rm-settings-close') {
        sheet.hidden = true;
        sheet.style.display = 'none';
      }
    });
  }
  btn.addEventListener('click', () => {
    sheet.hidden = false;
    sheet.style.display = 'flex';
  });
}

function bootApp() {
  initSettingsSheet();
  initHubUI(store, { showVarietyCaption });
  initFirstTimeNameSetup(store);
  betting = createBettingManager(store);
  window.__rmBetting = betting;
  sound.setBgmTheme('pirate');
  const ctrl = ensureTabInitialized('pirate');
  requestAnimationFrame(() => {
    ctrl?.onResume?.();
    window.dispatchEvent(new Event('resize'));
  });
  window.__rmBetting?.openModeModal?.('pirate', true);
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootApp, { once: true });
} else {
  bootApp();
}
