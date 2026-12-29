import { t } from './i18n.js?v=20261230g';
// Running Man 3D Games Hub — Local R-Coin Skin & Title Store (zero backend)

import { getSafeLocalStorage } from './store.js?v=20261230g';

const COSMETICS_KEY = 'rm_cosmetics_v1';

export const COSMETIC_CATALOG = [
  // Titles
  { id: 'title_rookie', slot: 'title', get name() { return t('cos.title_rookie'); }, price: 0, badge: '🌱' },
  { id: 'title_unlucky_king', slot: 'title', get name() { return t('cos.title_unlucky_king'); }, price: 100, badge: '💀' },
  { id: 'title_sparta_killer', slot: 'title', get name() { return t('cos.title_sparta_killer'); }, price: 250, badge: '⚔️' },
  { id: 'title_gold_hand', slot: 'title', get name() { return t('cos.title_gold_hand'); }, price: 400, badge: '✨' },
  { id: 'title_wb_survivor', slot: 'title', get name() { return t('cos.title_wb_survivor'); }, price: 180, badge: '💧' },
  { id: 'title_waterbomb_ace', slot: 'title', get name() { return t('cos.title_waterbomb_ace'); }, price: 320, badge: '💣' },
  { id: 'title_bluff_hunter', slot: 'title', get name() { return t('cos.title_bluff_hunter'); }, price: 320, badge: '🕵️' },
  { id: 'title_fc_ace', slot: 'title', get name() { return t('cos.title_fc_ace'); }, price: 220, badge: '🪑' },
  { id: 'title_flyingchair_survivor', slot: 'title', get name() { return t('cos.title_flyingchair_survivor'); }, price: 380, badge: '🪂' },
  { id: 'title_duck_king', slot: 'title', get name() { return t('cos.title_duck_king'); }, price: 450, badge: '🦆' },
  // Name Tag / Share Card Accent Frames
  { id: 'frame_classic_blue', slot: 'frame', get name() { return t('cos.frame_classic_blue'); }, price: 0, color: '#38bdf8' },
  { id: 'frame_gold_crown', slot: 'frame', get name() { return t('cos.frame_gold_crown'); }, price: 200, color: '#facc15' },
  { id: 'frame_neon_purple', slot: 'frame', get name() { return t('cos.frame_neon_purple'); }, price: 300, color: '#c084fc' },
  { id: 'frame_splash_cyan', slot: 'frame', get name() { return t('cos.frame_splash_cyan'); }, price: 260, color: '#06b6d4' },
  { id: 'frame_aqua_splash', slot: 'frame', get name() { return t('cos.frame_aqua_splash'); }, price: 280, color: '#22d3ee' },
  { id: 'frame_pool_gold', slot: 'frame', get name() { return t('cos.frame_pool_gold'); }, price: 340, color: '#fbbf24' },
  // Pirate Sword / Ddakji Accent Tint
  { id: 'tint_default', slot: 'tint', get name() { return t('cos.tint_default'); }, price: 0, hex: null, color: '#94a3b8' },
  { id: 'tint_flame_red', slot: 'tint', get name() { return t('cos.tint_flame_red'); }, price: 150, hex: 0xff4d4f, color: '#ff4d4f' },
  { id: 'tint_gold_limited', slot: 'tint', get name() { return t('cos.tint_gold_limited'); }, price: 350, hex: 0xfacc15, color: '#facc15' }
];

export const COSMETIC_SLOTS = [
  { id: 'title', get label() { return t('cos.slot.title'); } },
  { id: 'frame', get label() { return t('cos.slot.frame'); } },
  { id: 'tint', get label() { return t('cos.slot.tint'); } }
];

const DEFAULT_STATE = {
  owned: ['title_rookie', 'frame_classic_blue', 'tint_default'],
  equipped: {
    title: 'title_rookie',
    frame: 'frame_classic_blue',
    tint: 'tint_default'
  }
};

function readRaw() {
  const ls = getSafeLocalStorage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(COSMETICS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeRaw(data) {
  const ls = getSafeLocalStorage();
  if (!ls) return;
  try {
    ls.setItem(COSMETICS_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export function getCosmeticsState() {
  const parsed = readRaw();
  const ownedSet = new Set(DEFAULT_STATE.owned);
  if (Array.isArray(parsed?.owned)) {
    parsed.owned.forEach((id) => {
      if (COSMETIC_CATALOG.some((it) => it.id === id)) ownedSet.add(id);
    });
  }
  const equipped = { ...DEFAULT_STATE.equipped };
  if (parsed?.equipped && typeof parsed.equipped === 'object') {
    ['title', 'frame', 'tint'].forEach((slot) => {
      const candidate = parsed.equipped[slot];
      if (candidate && ownedSet.has(candidate)) {
        equipped[slot] = candidate;
      }
    });
  }
  return { owned: Array.from(ownedSet), equipped };
}

export function getEquippedCosmetics() {
  const st = getCosmeticsState();
  const byId = (id) => COSMETIC_CATALOG.find((it) => it.id === id) || null;
  return {
    title: byId(st.equipped.title) || byId('title_rookie') || COSMETIC_CATALOG[0],
    frame: byId(st.equipped.frame) || byId('frame_classic_blue'),
    tint: byId(st.equipped.tint) || byId('tint_default')
  };
}

export function buyCosmetic(store, itemId) {
  const item = COSMETIC_CATALOG.find((it) => it.id === itemId);
  if (!item) return { ok: false, reason: 'not_found' };
  const st = getCosmeticsState();
  if (st.owned.includes(item.id)) return { ok: false, reason: 'already_owned' };
  const balance = Number(store?.getState?.()?.wallet?.balance) || 0;
  if (item.price > 0 && balance < item.price) {
    return { ok: false, reason: 'insufficient_coins', needed: item.price, balance };
  }
  if (item.price > 0) {
    const tx = store.applyTransaction({
      delta: -item.price,
      type: 'cosmetics-store',
      gameId: 'hub',
      reason: t('cos.buyReason', { name: item.name, price: item.price.toLocaleString() }),
      txKey: `cosmetic-buy:${item.id}`
    });
    if (!tx || !tx.ok || tx.duplicate) {
      return { ok: false, reason: 'tx_failed' };
    }
  }
  st.owned.push(item.id);
  st.equipped[item.slot] = item.id;
  writeRaw(st);
  return { ok: true, item, state: st };
}

export function equipCosmetic(itemId) {
  const item = COSMETIC_CATALOG.find((it) => it.id === itemId);
  if (!item) return { ok: false, reason: 'not_found' };
  const st = getCosmeticsState();
  if (!st.owned.includes(item.id)) return { ok: false, reason: 'not_owned' };
  st.equipped[item.slot] = item.id;
  writeRaw(st);
  return { ok: true, item, state: st };
}
