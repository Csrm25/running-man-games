// Running Man 3D Games Hub — Local R-Coin Skin & Title Store (zero backend)

import { getSafeLocalStorage } from './store.js?v=20261220bu';

const COSMETICS_KEY = 'rm_cosmetics_v1';

export const COSMETIC_CATALOG = [
  // Titles
  { id: 'title_rookie', slot: 'title', name: '新手挑戰者', price: 0, badge: '🌱' },
  { id: 'title_unlucky_king', slot: 'title', name: '臭手之王', price: 100, badge: '💀' },
  { id: 'title_sparta_killer', slot: 'title', name: '能力者殺手', price: 250, badge: '⚔️' },
  { id: 'title_gold_hand', slot: 'title', name: '金手智孝徒弟', price: 400, badge: '✨' },
  // Name Tag / Share Card Accent Frames
  { id: 'frame_classic_blue', slot: 'frame', name: '經典藍', price: 0, color: '#38bdf8' },
  { id: 'frame_gold_crown', slot: 'frame', name: '黃金王冠', price: 200, color: '#facc15' },
  { id: 'frame_neon_purple', slot: 'frame', name: '霓虹紫光', price: 300, color: '#c084fc' },
  // Pirate Sword / Ddakji Accent Tint
  { id: 'tint_default', slot: 'tint', name: '預設', price: 0, hex: null, color: '#94a3b8' },
  { id: 'tint_flame_red', slot: 'tint', name: '火焰紅', price: 150, hex: 0xff4d4f, color: '#ff4d4f' },
  { id: 'tint_gold_limited', slot: 'tint', name: '金光限定', price: 350, hex: 0xfacc15, color: '#facc15' }
];

export const COSMETIC_SLOTS = [
  { id: 'title', label: '稱號' },
  { id: 'frame', label: '分享卡框' },
  { id: 'tint', label: '道具塗裝' }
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
    title: byId(st.equipped.title) || COSMETIC_CATALOG[0],
    frame: byId(st.equipped.frame) || COSMETIC_CATALOG[4],
    tint: byId(st.equipped.tint) || COSMETIC_CATALOG[7]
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
      source: 'cosmetics-store',
      gameId: 'hub',
      detail: `購買外觀：${item.name} (-${item.price} R幣)`,
      dedupeKey: `cosmetic-buy:${item.id}`
    });
    if (!tx || tx.applied === false) {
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
