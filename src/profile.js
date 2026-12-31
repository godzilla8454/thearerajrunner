// ARERAJ RUNNER — Guest profile (localStorage, no login/signup)
const KEY = 'areraj-runner-guest-v1';

function makeGuestId() {
  const rand = (n) => {
    try {
      const a = new Uint8Array(n);
      const c = window.crypto || window.msCrypto;
      if (c && c.getRandomValues) {
        c.getRandomValues(a);
        return Array.from(a, b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      }
    } catch (e) { /* fall through to Math.random fallback */ }
    let s = '';
    for (let i = 0; i < n * 2; i++) s += '0123456789ABCDEF'[Math.floor(Math.random() * 16)];
    return s;
  };
  return 'ARJ-' + rand(4) + '-' + rand(3);
}

const DEFAULTS = () => ({
  guestId: makeGuestId(),
  coins: 0,            // lifetime banked coins
  highScore: 0,
  totalDistance: 0,    // metres, lifetime
  gamesPlayed: 0,
  createdAt: new Date().toISOString(),
  settings: {
    bgmVolume: 70,       // 0-100
    bgmMuted: false,
    mahadevVolume: 85,   // 0-100
    mahadevMuted: false,
    quality: 'auto',     // auto | high | medium | low
    perfPanel: false,   // developer FPS/draw-call monitor
  },
  store: { // coin store ownership (permanent, saved with the guest profile)
    ownedSkins: ['king'],
    selectedSkin: 'king',
    hoverboardCount: 0,          // purchased Hoverboard uses (exactly 1 per 200-coin buy)
    hoverboardCooldownUntil: 0, // epoch ms when the recharge cooldown ends (0 = ready)
    powerups: { jetpack: 0, magnet: 0, shield: 0, sneakers: 0, multiplier: 0 },
  },
});

export class GuestProfile {
  constructor() {
    this.data = this._load();
  }
  _load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) {
        const d = DEFAULTS();
        this._save(d);
        return d;
      }
      const parsed = JSON.parse(raw);
      const d = DEFAULTS();
      // merge safely (forward-compatible)
      const ps = parsed.store || {};
      const merged = {
        ...d, ...parsed,
        settings: { ...d.settings, ...(parsed.settings || {}) },
        store: {
          ...d.store, ...ps,
          ownedSkins: Array.isArray(ps.ownedSkins) && ps.ownedSkins.length ? ps.ownedSkins : d.store.ownedSkins,
          powerups: { ...d.store.powerups, ...(ps.powerups || {}) },
        },
      };
      // migrate the old permanent-hoverboard flag: one paid board = one use
      if (merged.store.hoverboardOwned) merged.store.hoverboardCount = (merged.store.hoverboardCount || 0) + 1;
      delete merged.store.hoverboardOwned;
      merged.store.hoverboardCount = Math.max(0, Math.floor(merged.store.hoverboardCount || 0));
      merged.store.hoverboardCooldownUntil = Math.max(0, merged.store.hoverboardCooldownUntil || 0);
      if (!merged.guestId) merged.guestId = makeGuestId();
      return merged;
    } catch (e) {
      return DEFAULTS();
    }
  }
  _save(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data || this.data)); } catch (e) {}
  }
  save() { this._save(this.data); }
  get id() { return this.data.guestId; }
  get coins() { return this.data.coins; }
  get highScore() { return this.data.highScore; }
  get totalDistance() { return this.data.totalDistance; }
  get settings() { return this.data.settings; }
  get store() { return this.data.store; }

  /** Bank a finished run. Returns {isNewBest}. */
  bankRun({ coinsEarned, score, distance }) {
    this.data.coins += Math.floor(coinsEarned || 0);
    this.data.totalDistance += Math.floor(distance || 0);
    this.data.gamesPlayed += 1;
    const isNewBest = Math.floor(score || 0) > this.data.highScore;
    if (isNewBest) this.data.highScore = Math.floor(score);
    this.save();
    return { isNewBest };
  }
  addCoinsLive(n) { this.data.coins += n; this.save(); }
  /** Spend lifetime coins in the Store. Returns true only if fully paid. */
  spendCoins(n) {
    n = Math.floor(n || 0);
    if (n < 0 || this.data.coins < n) return false;
    this.data.coins -= n;
    this.save();
    return true;
  }
  setSetting(k, v) { this.data.settings[k] = v; this.save(); }

  /** Reset progress (keeps Guest ID + volume settings). */
  resetProgress() {
    this.data.coins = 0;
    this.data.highScore = 0;
    this.data.totalDistance = 0;
    this.data.gamesPlayed = 0;
    this.data.store = DEFAULTS().store;
    this.save();
  }
}
