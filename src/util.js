// src/util.js — pure helpers shared by simulation and UI (no DOM access)

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const round = (v, d = 0) => {
  const m = 10 ** d;
  return Math.round(v * m) / m;
};

export const pad2 = (n) => String(Math.floor(n)).padStart(2, '0');

export const MIN_PER_DAY = 1440;

/** Day number (1-based) from absolute game clock minutes (0 = Day 1 00:00). */
export const dayOf = (clockMin) => Math.floor(clockMin / MIN_PER_DAY) + 1;

/** Minutes elapsed inside the current day [0, 1440). */
export const minuteOfDay = (clockMin) => ((clockMin % MIN_PER_DAY) + MIN_PER_DAY) % MIN_PER_DAY;

/** Fractional hour of day [0, 24). */
export const hourOf = (clockMin) => minuteOfDay(clockMin) / 60;

/** "HH:MM" label from absolute game clock. */
export const fmtHM = (clockMin) =>
  `${pad2(Math.floor(hourOf(clockMin)))}:${pad2(Math.floor(minuteOfDay(clockMin) % 60))}`;

/** 24h clock label for an hour float. */
export const fmtHour = (hour) => `${pad2(Math.floor(hour) % 24)}:${pad2(Math.round((hour - Math.floor(hour)) * 60) % 60)}`;

/** Human watt label: 845 -> "845W", 1240 -> "1.24kW". */
export const fmtW = (w) => {
  const a = Math.abs(w);
  if (a >= 1000) return `${(w / 1000).toFixed(2)}kW`;
  return `${Math.round(w)}W`;
};

/** Deterministic 32-bit PRNG (mulberry32). Returns a function -> [0, 1). */
export function mulberry32(seedInt) {
  let a = seedInt >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mix two 32-bit ints into a new seed. */
export function mix32(a, b) {
  let h = (a >>> 0) ^ Math.imul((b >>> 0) + 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Hash a string into a 32-bit unsigned int (FNV-1a). */
export function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const sum = (arr) => arr.reduce((a, b) => a + b, 0);

export const pct = (v, digits = 0) => `${v.toFixed(digits)}%`;

/** True during the game's daylight window (06:00–18:00). */
export const isDaylightClock = (clockMin) => {
  const h = hourOf(clockMin);
  return h >= 6 && h < 18;
};

/** Operator level progression: 200 XP per level (XP 180 = LV 1, XP 880 = LV 5). */
export const XP_PER_LEVEL = 200;

export function levelForXp(xp) {
  const v = Number(xp);
  if (!Number.isFinite(v) || v <= 0) return 1;
  return Math.floor(v / XP_PER_LEVEL) + 1;
}

/**
 * Random 32-bit run seed for a fresh New Game (non-zero). Uses crypto when present;
 * falls back to Math.random in bare environments/tests.
 */
export function randomSeedInt(host = globalThis) {
  try {
    const c = host && host.crypto;
    if (c && typeof c.getRandomValues === 'function') {
      const a = new Uint32Array(1);
      c.getRandomValues(a);
      if (a[0] !== 0) return a[0] >>> 0;
    }
  } catch {
    /* fall through to Math.random */
  }
  return ((Math.floor(Math.random() * 0xfffffffe) + 1) >>> 0);
}

/** Display a run seed as a stable 0x-padded 32-bit hex tag (e.g. 0x0050C0A1). */
export function formatSeedInt(n) {
  const v = Number.isFinite(Number(n)) ? Number(n) >>> 0 : 0;
  return `0x${v.toString(16).toUpperCase().padStart(8, '0')}`;
}

/** Add operator XP and keep level in sync; emits a system event only when the level rises. */
export function addOperatorXp(state, amount, events) {
  const o = state.operator;
  o.xp = Math.max(0, (Number(o.xp) || 0) + amount);
  const level = levelForXp(o.xp);
  if (level > (o.level || 1)) {
    o.level = level;
    if (events) events.push({ type: 'system', code: 'operator_level_up', level });
  } else {
    o.level = level;
  }
  return level;
}
