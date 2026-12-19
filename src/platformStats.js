// src/platformStats.js — progress counters mirrored through window.SovereignPlatform.setStat().
//
// Pure + Node-safe. The keys here MUST match STAT_NAMES in desktop/src/steam.cjs (verified by
// scripts/check.mjs): the wrapper maps each key to a Steam STAT_* name, and web/desktop builds
// without the adapter treat the call as a safe no-op. Values come from state.stats only.

export const PLATFORM_STAT_FIELDS = Object.freeze([
  Object.freeze({ key: 'days_completed', field: 'daysCompleted' }),
  Object.freeze({ key: 'victories', field: 'victories' }),
  Object.freeze({ key: 'blackouts', field: 'blackouts' }),
  Object.freeze({ key: 'harvests', field: 'harvests' }),
  Object.freeze({ key: 'spoiled_kcal', field: 'spoiledKcal' }),
  Object.freeze({ key: 'rule_fires', field: 'ruleFires' }),
  Object.freeze({ key: 'ai_jobs', field: 'aiJobs' }),
  Object.freeze({ key: 'crises', field: 'crises' }),
]);

/** [{ key, value }] pairs from state.stats, rounded, clamped at 0 (missing → 0). */
export function platformStatPayload(state) {
  const stats = state && state.stats ? state.stats : {};
  return PLATFORM_STAT_FIELDS.map(({ key, field }) => {
    const raw = Number(stats[field]);
    const value = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
    return { key, value };
  });
}

/** Stable signature of the payload so main.js only mirrors stats when a counter changed. */
export function platformStatSignature(state) {
  return platformStatPayload(state)
    .map(({ key, value }) => `${key}:${value}`)
    .join('|');
}
