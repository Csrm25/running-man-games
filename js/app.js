// Running Man 3D Interactive Games Hub — Coordinator, Unified Store Bridge, Audio Mixer & Variety Captions (자막)

import { sound } from './audio.js?v=20261218bc';
import { store } from './store.js?v=20261218bc';
import { initHubUI } from './hub-ui.js?v=20261218bc';
import { initMouseGame } from './mouse-game.js?v=20261218bc';
import { initPirate3D } from './pirate3d.js?v=20261218bc';
import { initNametagArena } from './nametag-arena.js?v=20261218bc';
import { initDdakji3D } from './ddakji3d.js?v=20261218bc';
import { initBokbulbok3D } from './bokbulbok3d.js?v=20261218bc';
import { initTugOfWar } from './tugofwar.js?v=20261218bc';
import { initWaterGun } from './watergun.js?v=20261218bc';
import { initDart3D } from './dart3d.js?v=20261218bc';
import { initNunchiGame } from './nunchi.js?v=20261218bc';
import { initFirstTimeNameSetup, createBettingManager } from './betting.js?v=20261218bc';
import { getLang, setLang, applyTranslations, onLangChange, t } from './i18n.js?v=20261218bc';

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
let platformMode = (() => { try { return localStorage.getItem('rm_platform_mode_v1') || 'ai-battle'; } catch { return 'ai-battle'; } })();
const modeRosterEl = document.getElementById('platform-mode-roster');

function syncPlatformModeUI(mode) {
  document.querySelectorAll('.platform-mode-btn').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  });
  const roster = document.getElementById('platform-mode-roster');
  if (roster) roster.hidden = mode !== 'multiplayer-preview';
  const pSel = document.getElementById('pirate-mode-select');
  if (pSel) pSel.value = mode;
  const nSel = document.getElementById('nunchi-mode-select');
  if (nSel) nSel.value = mode;
}

function setPlatformMode(nextMode) {
  if (!nextMode || platformMode === nextMode) return;
  platformMode = nextMode;
  try { localStorage.setItem('rm_platform_mode_v1', nextMode); } catch {}
  syncPlatformModeUI(nextMode);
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
    getProfile: () => store.getState().profile,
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
  else if (tabName === 'nunchi') controllers.nunchi = initNunchiGame(api);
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
    if (window.innerWidth <= 768) window.scrollTo({ top: 0, behavior: 'smooth' });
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
  const popover = document.getElementById('rm-header-popover');
  if (!btn || !popover) return;
  if (popover.parentElement !== document.body) {
    document.body.appendChild(popover);
  }
  const positionPopover = () => {
    const rect = btn.getBoundingClientRect();
    const top = Math.min(rect.bottom + 8, window.innerHeight - 16);
    const right = Math.max(12, window.innerWidth - rect.right);
    popover.style.top = `${Math.round(top)}px`;
    popover.style.right = `${Math.round(right)}px`;
  };
  const closePopover = () => {
    popover.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const nextOpen = popover.hidden;
    if (nextOpen) {
      const modeModal = document.getElementById('rm-bet-mode-modal');
      if (modeModal) { modeModal.hidden = true; modeModal.style.display = 'none'; }
      positionPopover();
    }
    popover.hidden = !nextOpen;
    btn.setAttribute('aria-expanded', String(nextOpen));
  });
  window.addEventListener('resize', () => {
    if (!popover.hidden) positionPopover();
  });
  document.addEventListener('click', (e) => {
    if (!popover.hidden && !popover.contains(e.target) && !btn.contains(e.target)) {
      closePopover();
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !popover.hidden) closePopover();
  });
}

function initInfoPopovers() {
  document.querySelectorAll('.panel-title-box').forEach((box) => {
    const h2 = box.querySelector('h2');
    const p = box.querySelector('p');
    if (!h2 || !p || box.querySelector('.rm-info-btn')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rm-info-btn';
    btn.textContent = 'i';
    btn.setAttribute('aria-label', 'Game Info');
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = !box.classList.contains('is-info-open');
      document.querySelectorAll('.panel-title-box.is-info-open').forEach((b) => {
        b.classList.remove('is-info-open');
        b.querySelector('.rm-info-btn')?.setAttribute('aria-expanded', 'false');
      });
      if (open) {
        box.classList.add('is-info-open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
    h2.appendChild(btn);
  });
  document.addEventListener('click', () => {
    document.querySelectorAll('.panel-title-box.is-info-open').forEach((b) => {
      b.classList.remove('is-info-open');
      b.querySelector('.rm-info-btn')?.setAttribute('aria-expanded', 'false');
    });
  });
}

function bootApp() {
  try { initSettingsSheet(); } catch (err) { console.error('[boot] initSettingsSheet:', err); }
  try { initInfoPopovers(); } catch (err) { console.error('[boot] initInfoPopovers:', err); }
  try { syncPlatformModeUI(platformMode); } catch (err) { console.error('[boot] syncPlatformModeUI:', err); }
  try { initHubUI(store, { showVarietyCaption }); } catch (err) { console.error('[boot] initHubUI:', err); }
  try { initFirstTimeNameSetup(store); } catch (err) { console.error('[boot] initFirstTimeNameSetup:', err); }
  try {
    betting = createBettingManager(store);
    window.__rmBetting = betting;
  } catch (err) { console.error('[boot] createBettingManager:', err); }
  try { sound.setBgmTheme('pirate'); } catch (err) { console.error('[boot] setBgmTheme:', err); }
  let ctrl = null;
  try { ctrl = ensureTabInitialized('pirate'); } catch (err) { console.error('[boot] ensureTabInitialized:', err); }
  requestAnimationFrame(() => {
    try { ctrl?.onResume?.(); } catch (err) { console.error('[boot] onResume:', err); }
    window.dispatchEvent(new Event('resize'));
  });
  try { window.__rmBetting?.openModeModal?.('pirate', true); } catch (err) { console.error('[boot] openModeModal:', err); }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootApp, { once: true });
} else {
  bootApp();
}
