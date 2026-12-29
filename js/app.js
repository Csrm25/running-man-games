// Running Man 3D Interactive Games Hub — Coordinator, Unified Store Bridge, Audio Mixer & Variety Captions (자막)

import { sound } from './audio.js?v=20261230i';
import { store, GAME_IDS, GAME_META } from './store.js?v=20261230i';
import { getLadderState } from './rm-ladder.js?v=20261230i';
import { COSMETIC_CATALOG, COSMETIC_SLOTS, getCosmeticsState, buyCosmetic, equipCosmetic } from './cosmetics.js?v=20261230i';
import { initHubUI } from './hub-ui.js?v=20261230i';
import { initFirstTimeNameSetup, createBettingManager } from './betting.js?v=20261230i';
import { getLang, setLang, applyTranslations, onLangChange, t } from './i18n.js?v=20261230i';
import { initLiquidGlass } from './liquid-glass.js?v=20261230i';
import { initWorld3D } from './world3d.js?v=20261230i';
import { createLiveFpsSampler } from './resilience3d.js?v=20261230i';
import { getQualityMode, setQualityMode } from './textures3d.js?v=20261230i';
import { hideResultModal } from './result-modal.js?v=20261230i';

// Progressive Apple Liquid Glass (zero-dependency, Chromium SDF rim refraction)
if (typeof document !== 'undefined') {
  document.querySelectorAll('.app-header, .hub-back-btn, .pd-loan-card').forEach((el) => {
    el.setAttribute('data-liquid-glass', '');
  });
  initLiquidGlass(document);
}

const langSelector = document.getElementById('lang-selector');
if (langSelector) {
  langSelector.value = getLang();
  langSelector.addEventListener('change', (e) => {
    setLang(e.target.value);
  });
  onLangChange((lang) => {
    if (langSelector.value !== lang) langSelector.value = lang;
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

const GAME_LOADERS = {
  mouse: () => import('./mouse-game.js?v=20261230i').then((m) => m.initMouseGame),
  pirate: () => import('./pirate3d.js?v=20261230i').then((m) => m.initPirate3D),
  nametag: () => import('./nametag-arena.js?v=20261230i').then((m) => m.initNametagArena),
  ddakji: () => import('./ddakji3d.js?v=20261230i').then((m) => m.initDdakji3D),
  bokbulbok: () => import('./bokbulbok3d.js?v=20261230i').then((m) => m.initBokbulbok3D),
  tugofwar: () => import('./tugofwar.js?v=20261230i').then((m) => m.initTugOfWar),
  watergun: () => import('./watergun.js?v=20261230i').then((m) => m.initWaterGun),
  dart: () => import('./dart3d.js?v=20261230i').then((m) => m.initDart3D),
  nunchi: () => import('./nunchi.js?v=20261230i').then((m) => m.initNunchiGame),
  chamchamcham: () => import('./chamchamcham.js?v=20261230i').then((m) => m.initChamChamCham),
  flyingchair: () => import('./flying-chair.js?v=20261230i').then((m) => m.initFlyingChair),
  waterbomb: () => import('./waterbomb3d.js?v=20261230i').then((m) => m.initWaterBomb3D)
};

const loadingTabs = new Map();
let activeLoadToast = null;

function showLoadErrorToast(tabName, onRetry) {
  if (activeLoadToast) {
    activeLoadToast.remove();
    activeLoadToast = null;
  }
  const toast = document.createElement('div');
  toast.className = 'rm-load-toast';
  toast.setAttribute('role', 'alert');

  const msg = document.createElement('span');
  msg.textContent = t('load.failed');
  toast.appendChild(msg);

  if (typeof onRetry === 'function') {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'rm-load-toast-retry';
    retryBtn.textContent = t('load.retry');
    retryBtn.addEventListener('click', () => {
      toast.remove();
      if (activeLoadToast === toast) activeLoadToast = null;
      onRetry();
    });
    toast.appendChild(retryBtn);
  }

  document.body.appendChild(toast);
  activeLoadToast = toast;
  setTimeout(() => {
    if (activeLoadToast === toast) {
      toast.remove();
      activeLoadToast = null;
    }
  }, 8000);
  console.error(`[load] Failed to initialize game module: ${tabName}`);
}

async function ensureTabInitialized(tabName) {
  if (controllers[tabName]) return controllers[tabName];
  if (loadingTabs.has(tabName)) return loadingTabs.get(tabName);
  const loader = GAME_LOADERS[tabName];
  if (!loader) return null;

  const api = {
    recordGameOutcome: (opts) => {
      if (activeTab !== tabName) {
        return { applied: false, delta: 0, appliedDelta: 0, blockedByTabSwitch: true };
      }
      const gId = opts?.gameId || tabName;
      const hasBet = Boolean(betting?.getPendingBet?.(gId) && !betting.getPendingBet(gId).settled);
      const res = store.recordGameOutcome({ ...opts, skipCoinDelta: hasBet });
      try {
        store.recordMissionEvent('game_play', { gameId: gId });
        if (gId === 'pirate' && opts?.outcome === 'win') {
          store.recordMissionEvent('pirate_win', { gameId: 'pirate' });
        }
        if (hasBet) {
          store.recordMissionEvent('bet_play', { gameId: gId });
        }
      } catch {}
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

  const promise = (async () => {
    try {
      const initFn = await loader();
      if (typeof initFn !== 'function') throw new Error(`Missing initializer for ${tabName}`);
      controllers[tabName] = initFn(api);
      return controllers[tabName];
    } catch (err) {
      console.error(`[load] ${tabName}:`, err);
      if (activeTab === tabName && !inHub) {
        showLoadErrorToast(tabName, () => switchTab(tabName, true));
        goHomeToHub();
      }
      return null;
    } finally {
      loadingTabs.delete(tabName);
    }
  })();

  loadingTabs.set(tabName, promise);
  return promise;
}

let inHub = true;
const hubHomeEl = document.getElementById('hub-home');
const hubGridEl = document.getElementById('hub-grid');
const hubBackBarEl = document.getElementById('hub-back-bar');
const backToHubBtn = document.getElementById('btn-back-to-hub');

const HUB_SHORT_TITLES = {
  pirate: 'pirate',
  bokbulbok: 'bokbulbok',
  ddakji: 'ddakji',
  nametag: 'nametag',
  mouse: 'mouse',
  tugofwar: 'tugofwar',
  watergun: 'watergun',
  dart: 'dart',
  nunchi: 'nunchi',
  chamchamcham: 'Cham Cham Cham',
  flyingchair: 'Flying Chair',
  waterbomb: 'Water Bomb'
};

const HUB_TAGLINES = {
  pirate: '',
  bokbulbok: '',
  ddakji: '',
  nametag: '',
  mouse: '',
  tugofwar: '',
  watergun: '',
  dart: '',
  nunchi: '',
  chamchamcham: '참참참',
  flyingchair: '플라잉 체어',
  waterbomb: '물폭탄'
};

const HUB_ICON_SVGS = {
  ddakji: `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect x="5" y="5" width="22" height="22" rx="4" transform="rotate(-8 16 16)" fill="url(#ddakjiA)" stroke="rgba(255,255,255,0.65)" stroke-width="1.5"/><path d="M8 10L24 22M24 10L8 22" stroke="rgba(255,255,255,0.55)" stroke-width="1.6" stroke-linecap="round"/><defs><linearGradient id="ddakjiA" x1="5" y1="5" x2="27" y2="27"><stop stop-color="#60a5fa"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs></svg>`,
  bokbulbok: `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 4C11 4 7 11.2 7 18.2C7 23.6 11 27.5 16 27.5C21 27.5 25 23.6 25 18.2C25 11.2 21 4 16 4Z" fill="url(#eggG)" stroke="rgba(255,255,255,0.7)" stroke-width="1.5"/><ellipse cx="12.5" cy="13.5" rx="2.4" ry="4" transform="rotate(-18 12.5 13.5)" fill="rgba(255,255,255,0.55)"/><defs><linearGradient id="eggG" x1="9" y1="5" x2="23" y2="27"><stop stop-color="#fef9c3"/><stop offset="0.55" stop-color="#fde047"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs></svg>`
};

const hubTotalClearedEl = document.getElementById('hub-total-cleared');

function renderHubGrid() {
  if (!hubGridEl) return;
  hubGridEl.innerHTML = '';
  let clearedCount = 0;

  GAME_IDS.forEach((gameId, idx) => {
    const meta = GAME_META[gameId] || { emoji: '🎮', name: gameId };
    let bestLevel = 0;
    try {
      bestLevel = Number(getLadderState(gameId)?.bestLevel) || 0;
    } catch {
      bestLevel = 0;
    }
    if (bestLevel > 0) clearedCount += 1;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `rm-hub-tile${idx === 0 ? ' is-featured' : ''}`;
    btn.dataset.gameId = gameId;
    btn.setAttribute('role', 'listitem');
    const cardTitle = t(`hub.title.${gameId}`) || HUB_SHORT_TITLES[gameId] || meta.name || gameId;
    const cardTag = t(`hub.tag.${gameId}`) || HUB_TAGLINES[gameId] || '';
    const clearedLabel = bestLevel > 0 ? `Lv.${bestLevel}/5` : t('hub.notCleared');
    btn.setAttribute('aria-label', `${cardTitle} (${clearedLabel})`);

    const topRow = document.createElement('div');
    topRow.className = 'rm-hub-tile-top';

    const iconWrap = document.createElement('span');
    iconWrap.className = 'rm-hub-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    if (HUB_ICON_SVGS[gameId]) {
      iconWrap.innerHTML = HUB_ICON_SVGS[gameId];
    } else {
      iconWrap.textContent = meta.emoji || '🎮';
    }
    topRow.appendChild(iconWrap);

    if (idx === 0) {
      const feat = document.createElement('span');
      feat.className = 'rm-hub-featured-tag';
      feat.textContent = t('hub.featured');
      topRow.appendChild(feat);
    }

    const body = document.createElement('div');
    body.className = 'rm-hub-tile-body';

    const titleEl = document.createElement('span');
    titleEl.className = 'rm-hub-title';
    titleEl.textContent = cardTitle;

    const tagEl = document.createElement('span');
    tagEl.className = 'rm-hub-tagline';
    tagEl.textContent = cardTag;

    body.appendChild(titleEl);
    body.appendChild(tagEl);

    const footer = document.createElement('div');
    footer.className = 'rm-hub-footer';

    const badgeEl = document.createElement('span');
    badgeEl.className = `rm-hub-badge${bestLevel > 0 ? ' is-cleared' : ''}`;
    badgeEl.textContent = clearedLabel;

    const arrowEl = document.createElement('span');
    arrowEl.className = 'rm-hub-arrow';
    arrowEl.setAttribute('aria-hidden', 'true');
    arrowEl.textContent = '↗';

    footer.appendChild(badgeEl);
    footer.appendChild(arrowEl);

    btn.appendChild(topRow);
    btn.appendChild(body);
    btn.appendChild(footer);

    btn.addEventListener('click', () => {
      sound.unlockAudio();
      sound.playTick();
      openGameFromHub(gameId);
    });
    hubGridEl.appendChild(btn);
  });

  if (hubTotalClearedEl) {
    hubTotalClearedEl.textContent = t('hub.cleared', { n: clearedCount, total: GAME_IDS.length });
  }
}

function closeGameDrawer() {
  document.body.classList.remove('is-game-drawer-open');
  const btn = document.getElementById('btn-game-drawer');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function showHubChrome(isHub) {
  inHub = isHub;
  document.documentElement.classList.toggle('is-in-game', !isHub);
  document.body.classList.toggle('is-in-hub', isHub);
  document.body.classList.toggle('is-in-game', !isHub);
  if (isHub) {
    closeGameDrawer();
    document.body.classList.remove('is-focus-mode');
    const focusBtn = document.getElementById('btn-focus-toggle');
    if (focusBtn) {
      focusBtn.setAttribute('aria-pressed', 'false');
      focusBtn.textContent = '⤢';
      focusBtn.setAttribute('aria-label', t('stage.expandAria'));
      focusBtn.setAttribute('title', t('stage.expandAria'));
    }
  }
  if (hubHomeEl) hubHomeEl.hidden = !isHub;
  if (hubBackBarEl) hubBackBarEl.hidden = isHub;
}

const missionsCardEl = document.getElementById('hub-missions-card');
const cosmeticsModalEl = document.getElementById('cosmetics-modal');
const cosmeticsListEl = document.getElementById('cosmetics-list');
const cosmeticsBalanceEl = document.getElementById('cosmetics-balance-bar');
const openCosmeticsBtn = document.getElementById('btn-open-cosmetics');
const closeCosmeticsBtn = document.getElementById('btn-close-cosmetics');

function renderDailyMissionsCard() {
  if (!missionsCardEl) return;
  const info = store.getDailyMissions();
  missionsCardEl.innerHTML = '';

  const head = document.createElement('div');
  head.className = 'hub-missions-head';

  const title = document.createElement('span');
  title.className = 'hub-missions-title';
  title.textContent = t('mission.title');

  const meta = document.createElement('div');
  meta.className = 'hub-missions-meta';

  const prog = document.createElement('span');
  prog.className = 'hub-missions-progress';
  prog.textContent = `${info.completedCount}/${info.total}`;

  const streak = document.createElement('span');
  streak.className = 'hub-missions-streak';
  streak.textContent = t('mission.streak', { n: info.streak });

  meta.appendChild(prog);
  meta.appendChild(streak);
  head.appendChild(title);
  head.appendChild(meta);

  const list = document.createElement('div');
  list.className = 'hub-missions-list';
  info.missions.forEach((m) => {
    const row = document.createElement('div');
    row.className = `hub-mission-row${m.done ? ' is-done' : ''}`;
    const check = document.createElement('span');
    check.className = 'hub-mission-check';
    check.setAttribute('aria-hidden', 'true');
    if (m.done) {
      check.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2.2 6.3L4.8 8.9L9.8 3.3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    const text = document.createElement('span');
    text.className = 'hub-mission-text';
    text.textContent = t(`mission.${m.id}`) || m.label;
    row.appendChild(check);
    row.appendChild(text);
    list.appendChild(row);
  });

  const claimBtn = document.createElement('button');
  claimBtn.type = 'button';
  claimBtn.className = 'hub-missions-claim-btn';
  if (info.claimed) {
    claimBtn.disabled = true;
    claimBtn.textContent = t('mission.claimed');
  } else if (info.canClaim) {
    claimBtn.disabled = false;
    claimBtn.textContent = t('mission.claim');
    claimBtn.addEventListener('click', () => {
      sound.unlockAudio();
      const res = store.claimDailyMissionsReward();
      if (res.ok) {
        sound.playTick();
        showVarietyCaption(`${t('mission.title')} +${res.delta} R`, 'win');
      }
      renderDailyMissionsCard();
    });
  } else {
    claimBtn.disabled = true;
    claimBtn.textContent = t('mission.progress', { done: info.completedCount, total: info.total });
  }

  missionsCardEl.appendChild(head);
  missionsCardEl.appendChild(list);
  missionsCardEl.appendChild(claimBtn);
}

function renderCosmeticsModal() {
  if (!cosmeticsListEl) return;
  const st = getCosmeticsState();
  const coins = Number(store.getState()?.wallet?.balance) || 0;
  if (cosmeticsBalanceEl) {
    cosmeticsBalanceEl.textContent = `💰 ${t('share.balanceLabel')}: ${coins.toLocaleString()} R`;
  }
  cosmeticsListEl.innerHTML = '';
  COSMETIC_SLOTS.forEach((slot) => {
    const heading = document.createElement('div');
    heading.className = 'cosmetics-slot-title';
    heading.textContent = t(`store.slot.${slot.id}`) || slot.label;
    cosmeticsListEl.appendChild(heading);

    COSMETIC_CATALOG.filter((it) => it.slot === slot.id).forEach((item) => {
      const owned = st.owned.includes(item.id);
      const equipped = st.equipped[slot.id] === item.id;

      const row = document.createElement('div');
      row.className = 'cosmetics-item';

      const info = document.createElement('div');
      info.className = 'cosmetics-item-info';
      if (item.color) {
        const sw = document.createElement('span');
        sw.className = 'cosmetics-swatch';
        sw.style.background = item.color;
        info.appendChild(sw);
      } else if (item.badge) {
        const b = document.createElement('span');
        b.textContent = item.badge;
        info.appendChild(b);
      }
      const nameEl = document.createElement('span');
      nameEl.textContent = item.name;
      info.appendChild(nameEl);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cosmetics-action-btn${equipped ? ' is-equipped' : owned ? '' : ' is-buy'}`;
      if (equipped) {
        btn.disabled = true;
        btn.textContent = t('store.equipped');
      } else if (owned) {
        btn.textContent = t('store.equip');
        btn.addEventListener('click', () => {
          sound.unlockAudio();
          sound.playTick();
          equipCosmetic(item.id);
          world3d?.syncAvatarCosmetics?.();
          renderCosmeticsModal();
        });
      } else {
        btn.textContent = `${item.price} R`;
        btn.disabled = coins < item.price;
        btn.addEventListener('click', () => {
          sound.unlockAudio();
          const res = buyCosmetic(store, item.id);
          if (res.ok) {
            sound.playTick();
            world3d?.syncAvatarCosmetics?.();
            showVarietyCaption(`✨ ${item.name}`, 'win');
          } else if (res.reason === 'insufficient_coins') {
            showVarietyCaption(t('store.insufficient'), 'danger');
          }
          renderCosmeticsModal();
        });
      }

      row.appendChild(info);
      row.appendChild(btn);
      cosmeticsListEl.appendChild(row);
    });
  });
}

let world3d = null;
let lastPlayedGameId = null;
const fastTravelModalEl = document.getElementById('fast-travel-modal');
const openFastTravelBtn = document.getElementById('btn-open-fast-travel');
const closeFastTravelBtn = document.getElementById('btn-close-fast-travel');
const recenterWorldBtn = document.getElementById('btn-world-recenter');

function updateHeaderOffset() {
  const header = document.querySelector('.studio-header');
  if (!header) return;
  const rect = header.getBoundingClientRect();
  const offset = Math.max(56, Math.ceil(rect.bottom + 8));
  document.documentElement.style.setProperty('--rm-header-offset', `${offset}px`);
}

function syncModalOpenState() {
  const isModalShown = (el) => Boolean(el && !el.hidden && el.style.display !== 'none');
  const anyOpen = Boolean(
    isModalShown(fastTravelModalEl) ||
    isModalShown(cosmeticsModalEl) ||
    Array.from(document.querySelectorAll('.hub-modal-backdrop')).some(isModalShown)
  );
  document.body.classList.toggle('rm-modal-open', anyOpen);
  if (anyOpen) updateHeaderOffset();
}
window.__rmSyncModalOpenState = syncModalOpenState;
window.addEventListener('resize', () => {
  if (document.body.classList.contains('rm-modal-open')) updateHeaderOffset();
});

function openFastTravelModal() {
  renderDailyMissionsCard();
  renderHubGrid();
  updateHeaderOffset();
  if (fastTravelModalEl) fastTravelModalEl.hidden = false;
  syncModalOpenState();
}

function closeFastTravelModal() {
  if (fastTravelModalEl) fastTravelModalEl.hidden = true;
  syncModalOpenState();
}

openFastTravelBtn?.addEventListener('click', () => {
  sound.unlockAudio();
  sound.playTick();
  openFastTravelModal();
});
closeFastTravelBtn?.addEventListener('click', closeFastTravelModal);
fastTravelModalEl?.addEventListener('click', (e) => {
  if (e.target === fastTravelModalEl) closeFastTravelModal();
});
recenterWorldBtn?.addEventListener('click', () => {
  sound.unlockAudio();
  sound.playTick();
  world3d?.recenter?.();
});

function openCosmeticsStoreModal() {
  renderCosmeticsModal();
  updateHeaderOffset();
  if (cosmeticsModalEl) cosmeticsModalEl.hidden = false;
  syncModalOpenState();
}

function openPdLoanModal() {
  const hubOpenBtn = document.getElementById('btn-open-hub');
  if (hubOpenBtn) hubOpenBtn.click();
  setTimeout(() => {
    const overviewBtn = document.querySelector('[data-hub-tab="overview"]');
    if (overviewBtn) overviewBtn.click();
    const pdCard = document.getElementById('hub-pd-loan-card');
    if (pdCard && pdCard.scrollIntoView) {
      pdCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, 80);
}

openCosmeticsBtn?.addEventListener('click', () => {
  sound.unlockAudio();
  sound.playTick();
  openCosmeticsStoreModal();
});

closeCosmeticsBtn?.addEventListener('click', () => {
  if (cosmeticsModalEl) cosmeticsModalEl.hidden = true;
  syncModalOpenState();
  world3d?.syncAvatarCosmetics?.();
});

cosmeticsModalEl?.addEventListener('click', (e) => {
  if (e.target === cosmeticsModalEl) {
    cosmeticsModalEl.hidden = true;
    syncModalOpenState();
    world3d?.syncAvatarCosmetics?.();
  }
});

function goHomeToHub() {
  hideResultModal();
  if (activeTab) controllers[activeTab]?.onPause?.();
  const modeModal = document.getElementById('rm-bet-mode-modal');
  if (modeModal) { modeModal.hidden = true; modeModal.style.display = 'none'; }
  closeFastTravelModal();
  ['mouse', 'pirate', 'nametag', 'ddakji', 'bokbulbok', 'tugofwar', 'watergun', 'dart', 'nunchi', 'chamchamcham', 'flyingchair', 'waterbomb'].forEach((name) => {
    const panel = document.getElementById(`tab-${name}`);
    if (panel) panel.hidden = true;
  });
  showHubChrome(true);
  renderDailyMissionsCard();
  renderHubGrid();
  world3d?.resume?.(lastPlayedGameId);
  window.scrollTo({ top: 0, behavior: 'auto' });
}
window.__rmGoHomeToHub = goHomeToHub;

function openGameFromHub(nextTab) {
  hideResultModal();
  lastPlayedGameId = nextTab;
  closeFastTravelModal();
  world3d?.pause?.();
  showHubChrome(false);
  switchTab(nextTab, true);
  window.scrollTo({ top: 0, behavior: 'auto' });
}

backToHubBtn?.addEventListener('click', () => {
  sound.unlockAudio();
  sound.playTick();
  goHomeToHub();
});

function goNextGame(fromGameId = null) {
  hideResultModal();
  const curId = fromGameId || activeTab;
  const idx = GAME_IDS.indexOf(curId);
  const nextId = GAME_IDS[(idx + 1 + GAME_IDS.length) % GAME_IDS.length];
  if (!nextId) return;
  sound.unlockAudio();
  sound.playTick();
  switchTab(nextId, true);
  window.scrollTo({ top: 0, behavior: 'auto' });
}
window.__rmGoNextGame = goNextGame;

// Optional live FPS / ms telemetry pill strictly gated behind ?debug=1 (covers Hub + 2D games)
(() => {
  let debugOn = false;
  try { debugOn = /(?:[?&])debug=1(?:&|$)/.test(location.search || ''); } catch {}
  if (!debugOn) return;
  const GAMES_WITH_OWN_METER = new Set(['pirate', 'bokbulbok', 'ddakji', 'dart', 'chamchamcham']);
  let meterEl = null;
  let lastNow = 0;
  let emaMs = 16.67;
  let accMs = 0;
  let frames = 0;
  const tickMeter = (now) => {
    if (lastNow > 0) {
      const rawMs = Math.max(0.5, now - lastNow);
      if (rawMs < 100) emaMs = emaMs * 0.9 + rawMs * 0.1;
      accMs += rawMs;
      frames += 1;
      if (accMs >= 250) {
        if (!meterEl) {
          meterEl = document.querySelector('.rm-fps-meter');
          if (!meterEl) {
            meterEl = document.createElement('div');
            meterEl.className = 'rm-fps-meter';
            meterEl.setAttribute('aria-hidden', 'true');
            document.body.appendChild(meterEl);
          }
        }
        const fps = Math.round((frames * 1000) / Math.max(1, accMs));
        const tag = inHub ? 'Hub' : activeTab;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        meterEl.textContent = `${tag} · ${fps} FPS · ${emaMs.toFixed(1)} ms · ${dpr.toFixed(2)}x`;
        accMs = 0;
        frames = 0;
      }
    }
    lastNow = now;
    requestAnimationFrame(tickMeter);
  };
  requestAnimationFrame(tickMeter);
})();

onLangChange(() => {
  if (hubGridEl) renderHubGrid();
  world3d?.refreshLabelTexts?.();
});

function switchTab(nextTab, force = false) {
  if (!force && activeTab === nextTab && !inHub) return;
  if (activeTab && activeTab !== nextTab) controllers[activeTab]?.onPause?.();
  world3d?.pause?.();
  lastPlayedGameId = nextTab;
  activeTab = nextTab;
  closeGameDrawer();
  hideResultModal();
  showHubChrome(false);
  sound.setBgmTheme(nextTab);

  document.querySelectorAll('.game-tab-btn').forEach((btn) => {
    const selected = btn.dataset.tab === nextTab;
    btn.setAttribute('aria-selected', String(selected));
    if (selected && btn.scrollIntoView) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  });

  ['mouse', 'pirate', 'nametag', 'ddakji', 'bokbulbok', 'tugofwar', 'watergun', 'dart', 'nunchi', 'chamchamcham', 'flyingchair', 'waterbomb'].forEach((name) => {
    const panel = document.getElementById(`tab-${name}`);
    if (panel) panel.hidden = name !== nextTab;
  });

  Promise.resolve(ensureTabInitialized(nextTab)).then((ctrl) => {
    if (!ctrl) return;
    if (inHub || activeTab !== nextTab) {
      ctrl?.onPause?.();
      return;
    }
    requestAnimationFrame(() => {
      ctrl?.onResume?.();
      window.dispatchEvent(new Event('resize'));
    });
  });
}

document.querySelectorAll('.game-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.unlockAudio();
    sound.playTick();
    switchTab(btn.dataset.tab, true);
    if (window.innerWidth <= 768) window.scrollTo({ top: 0, behavior: 'smooth' });
  });
});

window.__rmPauseActiveGame = () => {
  controllers[activeTab]?.onPause?.();
  world3d?.pause?.();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    controllers[activeTab]?.onPause?.();
    world3d?.pause?.();
  } else {
    if (inHub) world3d?.resume?.(null);
    try { renderDailyMissionsCard(); } catch { /* ignore */ }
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
  const gfxBtn = document.getElementById('btn-gfx-quality');
  const fpsSampler = createLiveFpsSampler();
  let gfxTimer = null;

  const renderGfxLabel = () => {
    if (!gfxBtn) return;
    const isHigh = getQualityMode() !== 'balanced';
    gfxBtn.setAttribute('aria-pressed', String(isHigh));
    const fps = fpsSampler.getFps();
    if (getLang() === 'en') {
      const shortTier = isHigh ? 'High' : 'Balanced';
      gfxBtn.textContent = fps > 0 ? `${shortTier} · ${fps} fps` : shortTier;
    } else {
      const baseLabel = t(isHigh ? 'gfx.high' : 'gfx.balanced');
      gfxBtn.textContent = fps > 0 ? `${baseLabel} · ${fps} fps` : baseLabel;
    }
  };

  const stopGfxLoop = () => {
    if (gfxTimer) {
      clearInterval(gfxTimer);
      gfxTimer = null;
    }
    fpsSampler.stop();
  };

  const startGfxLoop = () => {
    fpsSampler.start();
    renderGfxLabel();
    if (!gfxTimer) {
      gfxTimer = setInterval(renderGfxLabel, 500);
    }
  };

  if (gfxBtn) {
    renderGfxLabel();
    gfxBtn.addEventListener('click', () => {
      sound.unlockAudio();
      sound.playTick();
      const next = getQualityMode() === 'balanced' ? 'high' : 'balanced';
      setQualityMode(next);
      renderGfxLabel();
    });
    onLangChange(renderGfxLabel);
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
    document.body.classList.remove('is-settings-open');
    stopGfxLoop();
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const nextOpen = popover.hidden;
    if (nextOpen) {
      const modeModal = document.getElementById('rm-bet-mode-modal');
      if (modeModal) { modeModal.hidden = true; modeModal.style.display = 'none'; }
      positionPopover();
      document.body.classList.add('is-settings-open');
      startGfxLoop();
    } else {
      document.body.classList.remove('is-settings-open');
      stopGfxLoop();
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

function initStageChromeControls() {
  const drawerBtn = document.getElementById('btn-game-drawer');
  const focusBtn = document.getElementById('btn-focus-toggle');

  if (drawerBtn) {
    drawerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      sound.unlockAudio();
      sound.playTick();
      const open = !document.body.classList.contains('is-game-drawer-open');
      document.body.classList.toggle('is-game-drawer-open', open);
      drawerBtn.setAttribute('aria-expanded', String(open));
    });
  }

  document.addEventListener('click', (e) => {
    if (!document.body.classList.contains('is-game-drawer-open')) return;
    if (drawerBtn?.contains(e.target)) return;
    const activePanel = document.querySelector('.game-panel:not([hidden])');
    const topbar = activePanel?.querySelector(':scope > .panel-topbar');
    if (topbar && topbar.contains(e.target)) return;
    closeGameDrawer();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('is-game-drawer-open')) {
      closeGameDrawer();
    }
  });

  if (focusBtn) {
    focusBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      sound.unlockAudio();
      sound.playTick();
      const on = document.body.classList.toggle('is-focus-mode');
      focusBtn.setAttribute('aria-pressed', String(on));
      focusBtn.textContent = on ? '⤡' : '⤢';
      const label = on ? t('stage.collapseAria') : t('stage.expandAria');
      focusBtn.setAttribute('aria-label', label);
      focusBtn.setAttribute('title', label);
      window.dispatchEvent(new Event('resize'));
    });
  }
}

function initImmersionStages() {
  // Primary start / quick-action buttons kept floating on stage for instant play & rematch
  const FLOATING_START_IDS = {
    mouse: ['mouse-start-btn'],
    nametag: ['nt-start-btn'],
    tugofwar: ['tug-start-btn'],
    watergun: ['wg-start-btn'],
    dart: ['dart-start-btn'],
    nunchi: ['nunchi-start-btn', 'nunchi-skip-btn'],
    chamchamcham: ['cham-start-btn'],
    flyingchair: ['fc-cashout-btn', 'fc-start-btn'],
    waterbomb: ['wb-start-btn'],
    bokbulbok: ['bbb-reset-eggs-btn', 'bbb-spin-btn']
  };

  GAME_IDS.forEach((gameId) => {
    const panel = document.getElementById(`tab-${gameId}`);
    if (!panel || panel.querySelector('.rm-stage-bottom-dock')) return;

    const frame = panel.querySelector(':scope > .viewport-frame');
    const dock = document.createElement('div');
    dock.className = 'rm-stage-bottom-dock';

    // Nametag: promote level/left badges into a floating top .stage-hud-bar
    if (gameId === 'nametag' && frame && !frame.querySelector('.stage-hud-bar')) {
      const topbar = panel.querySelector(':scope > .panel-topbar');
      const pills = topbar ? Array.from(topbar.querySelectorAll('.stat-pill')) : [];
      if (pills.length) {
        const hud = document.createElement('div');
        hud.className = 'stage-hud-bar rm-stage-badge-slot';
        pills.forEach((pill) => hud.appendChild(pill));
        frame.prepend(hud);
      }
    }

    // Move compact status/feed pill above the action deck inside the floating dock
    const feed = panel.querySelector('.feed-bar, #cham-status-pill, #fc-status-pill, #wb-status-pill');
    if (feed) {
      dock.appendChild(feed);
    }

    // Move bottom action bars out of .viewport-frame / panel flow into floating translucent dock
    const bottomSelectors = [
      '.ddakji-tune-bar',
      '.stage-ctrl-bar',
      '.mouse-deck',
      '.cham-dpad',
      '.fc-choices',
      '.wb-action-bar'
    ];
    bottomSelectors.forEach((sel) => {
      const el = panel.querySelector(sel);
      if (el && !el.closest('.panel-topbar')) {
        dock.appendChild(el);
      }
    });

    // Move any direct-child .toolbar-group below .viewport-frame (e.g. Ddakji power meter, Tug rhythm, Watergun/Dart bars)
    Array.from(panel.querySelectorAll(':scope > .toolbar-group')).forEach((tg) => {
      // Skip if it only wrapped the feed bar we already moved
      if (tg.children.length === 0) {
        tg.remove();
      } else {
        dock.appendChild(tg);
      }
    });

    // Nunchi main call button floats inside bottom dock
    if (gameId === 'nunchi') {
      const callBtn = document.getElementById('nunchi-call-btn');
      if (callBtn) dock.appendChild(callBtn);
    }

    // Place primary start/rematch buttons in a compact floating slot
    const startIds = FLOATING_START_IDS[gameId] || [];
    if (startIds.length) {
      const slot = document.createElement('div');
      slot.className = 'rm-stage-start-slot';
      startIds.forEach((id) => {
        const btn = document.getElementById(id);
        if (btn) slot.appendChild(btn);
      });
      if (slot.children.length) dock.appendChild(slot);
    }

    panel.appendChild(dock);
  });
}

function bootApp() {
  try { initSettingsSheet(); } catch (err) { console.error('[boot] initSettingsSheet:', err); }
  try { initInfoPopovers(); } catch (err) { console.error('[boot] initInfoPopovers:', err); }
  try { initStageChromeControls(); } catch (err) { console.error('[boot] initStageChromeControls:', err); }
  try { initImmersionStages(); } catch (err) { console.error('[boot] initImmersionStages:', err); }
  try { syncPlatformModeUI(platformMode); } catch (err) { console.error('[boot] syncPlatformModeUI:', err); }
  try { initHubUI(store, { showVarietyCaption }); } catch (err) { console.error('[boot] initHubUI:', err); }
  try { initFirstTimeNameSetup(store); } catch (err) { console.error('[boot] initFirstTimeNameSetup:', err); }
  try {
    betting = createBettingManager(store);
    window.__rmBetting = betting;
  } catch (err) { console.error('[boot] createBettingManager:', err); }
  try { showHubChrome(true); } catch (err) { console.error('[boot] showHubChrome:', err); }
  try { renderDailyMissionsCard(); } catch (err) { console.error('[boot] renderDailyMissionsCard:', err); }
  try { renderHubGrid(); } catch (err) { console.error('[boot] renderHubGrid:', err); }
  try {
    const worldStageEl = document.getElementById('world3d-stage');
    if (worldStageEl) {
      world3d = initWorld3D({
        mountEl: worldStageEl,
        onEnterGame: (gameId) => openGameFromHub(gameId),
        onOpenStore: () => openCosmeticsStoreModal(),
        onOpenLoan: () => openPdLoanModal(),
        onOpenFastTravel: () => openFastTravelModal()
      });
    }
  } catch (err) { console.error('[boot] initWorld3D:', err); }
  try {
    onLangChange(() => {
      renderHubGrid();
      renderDailyMissionsCard();
      if (backToHubBtn) backToHubBtn.textContent = t('hub.backBtn');
      if (cosmeticsModalEl && !cosmeticsModalEl.hidden) renderCosmeticsModal();
    });
  } catch (err) { console.error('[boot] onLangChange:', err); }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootApp, { once: true });
} else {
  bootApp();
}
