// src/saveio.js — save export/import envelope, validation and achievement merge (pure; Node-safe).
//
// Export = a single JSON document holding the run save + the global achievement unlocks:
//   { format: 'sovereign-origin-save', formatVersion: 1, appVersion, exportedAt, save, achievements }
// Import accepts that envelope or a bare run save (the object stored under SAVE_KEY), validates
// it through hydrateState()/hydrateAchievements() and returns a repaired, ready-to-use state.

import { hydrateState, SAVE_VERSION } from './state.js';
import { emptyAchievements, hydrateAchievements } from './achievements.js';
import { dayOf, formatSeedInt } from './util.js';

export const EXPORT_FORMAT = 'sovereign-origin-save';
export const EXPORT_VERSION = 1;

/** Build the export document. `state` is referenced as-is (serialize straight after). */
export function buildExport(state, achievements, opts = {}) {
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  const unlocked = (achievements && achievements.unlocked) || {};
  return {
    format: EXPORT_FORMAT,
    formatVersion: EXPORT_VERSION,
    appVersion: typeof opts.appVersion === 'string' ? opts.appVersion : '',
    exportedAt: new Date(now).toISOString(),
    save: state,
    achievements: { unlocked: { ...unlocked } },
  };
}

/** Pretty-printed JSON text for download. */
export function serializeExport(state, achievements, opts = {}) {
  return JSON.stringify(buildExport(state, achievements, opts), null, 1);
}

/**
 * Parse + validate imported text.
 * @returns {{ ok: true, state: object, achievements: object } | { ok: false, error: 'empty'|'json'|'format'|'formatVersion'|'newer'|'invalid' }}
 */
export function parseImport(text, seed) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'empty' };
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'json' };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'format' };

  let saveRaw = raw;
  let incomingAch = emptyAchievements();
  const looksLikeEnvelope =
    raw.format !== undefined || raw.formatVersion !== undefined || (raw.save !== undefined && raw.meta === undefined);
  if (looksLikeEnvelope) {
    if (raw.format !== EXPORT_FORMAT) return { ok: false, error: 'format' };
    const version = Number(raw.formatVersion);
    if (!Number.isInteger(version) || version < 1) return { ok: false, error: 'formatVersion' };
    if (version > EXPORT_VERSION) return { ok: false, error: 'newer' };
    saveRaw = raw.save;
    incomingAch = hydrateAchievements(raw.achievements);
  }

  const state = hydrateState(saveRaw, seed);
  if (!state) return { ok: false, error: 'invalid' };
  return { ok: true, state, achievements: incomingAch };
}

/**
 * Union of two achievement stores (unknown ids dropped). Existing unlocks in `base` keep their
 * timestamps; unlocks only present in `incoming` are added as-is.
 */
export function mergeAchievements(base, incoming) {
  const out = hydrateAchievements(base);
  const add = hydrateAchievements(incoming);
  for (const [id, stamp] of Object.entries(add.unlocked)) {
    if (out.unlocked[id] == null) out.unlocked[id] = stamp;
  }
  return out;
}

/** Download filename: sovereign-origin-save-0x0050C0A1-day01.json */
export function exportFileName(state) {
  const seedInt = state && state.meta ? state.meta.worldSeed : 0;
  const day = state && Number.isFinite(state.clockMin) ? dayOf(state.clockMin) : 1;
  return `sovereign-origin-save-${formatSeedInt(seedInt)}-day${String(day).padStart(2, '0')}.json`;
}

/** True when the save uses the current saveVersion (kept for quick UI hints/tests). */
export function isCurrentSave(raw) {
  return !!(raw && raw.meta && raw.meta.saveVersion === SAVE_VERSION);
}
