// src/scenes/effects.js — S59 Phase 3: small gameplay effects of the OUTPOST LIFE scenes.
// Pure, Node-safe (no DOM, no timers, no imports).
//
//  • Stress relief — completing a scene grants a small, fixed reduction in operator stress,
//    once per game day per scene: SENSES (all 3 rounds) −4, routine scenes −1..−2
//    (WAKE 2, SHOWER 1, KITCHEN 1, GARDEN 2, NIGHT 2). The "claimed today" ledger lives in
//    state.life.relief = { senses: day, WAKE: day, ... } (SAVE_VERSION stays 1; old saves
//    hydrate to an empty ledger).
//  • Morning anchor — finishing WAKE between 05:00 and 06:59 moves the game clock to 07:00 of
//    the same game day. The caller (main.js) advances the run minute by minute with stepMinute so
//    every system sees the same state as if that time had simply passed. After 07:00 nothing
//    moves (no rewind).

export const LIFE_EFFECT_VERSION = 1;
export const SENSES_STRESS_RELIEF = 4;
export const ROUTINE_STRESS_RELIEF = Object.freeze({ WAKE: 2, SHOWER: 1, KITCHEN: 1, GARDEN: 2, NIGHT: 2 });
export const WAKE_CLOCK_TARGET_MIN = 420; // 07:00 of the current game day
export const RELIEF_KINDS = Object.freeze(['senses', 'WAKE', 'SHOWER', 'KITCHEN', 'GARDEN', 'NIGHT']);

/** 1-based game day of a clock value (same math as dayOf). */
export function effectDay(clockMin) {
  return Number.isFinite(clockMin) ? Math.floor(clockMin / 1440) + 1 : 1;
}

/** Hour of day (0..23) of a clock value. */
export function effectHour(clockMin) {
  const m = Number.isFinite(clockMin) ? clockMin : 0;
  return Math.floor((((m % 1440) + 1440) % 1440) / 60);
}

/** Default ledger for state.life (kept in the save so "once per day" survives a reload). */
export function defaultLifeState() {
  return { relief: {} };
}

/** Repair / fill state.life for old saves (no field → empty ledger; bad entries dropped). */
export function hydrateLife(raw) {
  const out = { relief: {} };
  const src = raw && typeof raw === 'object' && raw.relief && typeof raw.relief === 'object' && !Array.isArray(raw.relief) ? raw.relief : null;
  if (src) {
    for (const k of Object.keys(src)) {
      if (RELIEF_KINDS.includes(k) && Number.isFinite(src[k]) && src[k] > 0) out.relief[k] = Math.trunc(src[k]);
    }
  }
  return out;
}

/** Stress relief for one scene kind ('senses' | 'WAKE' | 'SHOWER' | 'KITCHEN' | 'GARDEN' | 'NIGHT'), or 0. */
export function reliefAmount(kind) {
  if (kind === 'senses') return SENSES_STRESS_RELIEF;
  return ROUTINE_STRESS_RELIEF[kind] || 0;
}

/** True when this scene kind already gave its relief on the current game day. */
export function reliefClaimed(state, kind) {
  const key = kind === 'senses' ? 'senses' : String(kind || '');
  const ledger = state && state.life && state.life.relief;
  if (!ledger || typeof ledger !== 'object') return false;
  return ledger[key] === effectDay(state.clockMin);
}

/**
 * Apply the stress relief of a completed scene. Mutates state.operator.stress (clamped 0..100)
 * and records the day in state.life.relief. Returns what actually happened.
 */
export function applySceneRelief(state, kind) {
  const o = state && state.operator;
  const amount = reliefAmount(kind);
  const day = effectDay(state && state.clockMin);
  const base = { ok: false, applied: 0, stressBefore: o && Number.isFinite(o.stress) ? o.stress : null, stressAfter: o && Number.isFinite(o.stress) ? o.stress : null, day, already: false, amount };
  if (!o || !Number.isFinite(o.stress) || amount <= 0) return base;
  if (reliefClaimed(state, kind)) return { ...base, already: true };
  if (!state.life || typeof state.life !== 'object') state.life = defaultLifeState();
  if (!state.life.relief || typeof state.life.relief !== 'object' || Array.isArray(state.life.relief)) state.life.relief = {};
  const before = o.stress;
  const after = Math.max(0, Math.min(100, before - amount));
  o.stress = after;
  state.life.relief[kind === 'senses' ? 'senses' : String(kind)] = day;
  return { ok: true, applied: Number((before - after).toFixed(4)), stressBefore: before, stressAfter: after, day, already: false, amount };
}

/**
 * Where the morning scene should move the clock to (absolute clockMin), or null when it should
 * not move: only WAKE, only 05:00–06:59, and only forward to 07:00 of the same day.
 */
export function sceneClockTarget(state, sceneId) {
  if (sceneId !== 'WAKE' || !state || !Number.isFinite(state.clockMin)) return null;
  const hour = effectHour(state.clockMin);
  if (hour < 5 || hour >= 7) return null;
  const target = Math.floor(state.clockMin / 1440) * 1440 + WAKE_CLOCK_TARGET_MIN;
  return state.clockMin < target ? target : null;
}
