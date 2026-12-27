// src/settingsPrefs.js — S54: per-device (global) player preferences for OUTPOST 90.
// Pure, Node-safe module (no DOM). The device prefs live in their own storage key
// (`PREFS_KEY`) so language / audio / motion follow the machine across New Game, import and
// fresh runs; every change is ALSO mirrored into `save.settings` (the historical home of these
// fields) so old saves, QA and the run file stay consistent. SAVE_VERSION stays 1 and the save
// key is unchanged. Storage is injectable ({ getItem, setItem, removeItem }) for tests.
//
// S59c: `uiDensity` ('full' | 'calm') is a device pref too, but it is NOT part of
// DEVICE_SETTING_KEYS — it lives only in the prefs blob (never written to save.settings), so the
// save schema stays untouched.
// S55 (display) and S56 (accessibility) will add fields here; unknown keys are ignored so an
// older build never chokes on a newer prefs blob.

import { defaultStorage } from './store.js';

export const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
export const PREFS_VERSION = 1;

/** Device-wide defaults (same values state.js DEFAULT_SETTINGS uses for these fields). */
export const DEFAULT_PREFS = Object.freeze({
  version: PREFS_VERSION,
  lang: 'th',
  muted: false,
  volume: 0.7,
  sfxVolume: 1,
  musicVolume: 1,
  ambienceVolume: 1,
  reduceMotion: false,
  uiDensity: 'full',
});

/** The save.settings fields that belong to the device (not to the run). */
export const DEVICE_SETTING_KEYS = Object.freeze([
  'lang',
  'muted',
  'volume',
  'sfxVolume',
  'musicVolume',
  'ambienceVolume',
  'reduceMotion',
]);

const VOLUME_KEYS = ['volume', 'sfxVolume', 'musicVolume', 'ambienceVolume'];

/** Validate one prefs field; returns the clean value or undefined when the input is unusable. */
function validValue(key, value) {
  if (key === 'version') return value === PREFS_VERSION ? value : undefined;
  if (key === 'lang') return value === 'th' || value === 'en' ? value : undefined;
  if (key === 'muted' || key === 'reduceMotion') return typeof value === 'boolean' ? value : undefined;
  if (key === 'uiDensity') return value === 'full' || value === 'calm' ? value : undefined;
  if (VOLUME_KEYS.includes(key)) {
    if (value === null || value === '' || value === undefined || typeof value === 'boolean') return undefined;
    const n = Number(value);
    if (!Number.isFinite(n)) return undefined;
    return Math.min(1, Math.max(0, n));
  }
  return undefined;
}

/** Clamp + repair any object into a complete prefs object (missing / bad fields → defaults). */
export function clampPrefs(raw) {
  const out = { ...DEFAULT_PREFS };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const key of Object.keys(out)) {
      const v = validValue(key, raw[key]);
      if (v !== undefined) out[key] = v;
    }
  }
  return out;
}

/** Merge prefs layers, later layers win per field; invalid fields fall through to earlier ones. */
export function mergePrefs(...parts) {
  const out = { ...DEFAULT_PREFS };
  for (const key of Object.keys(out)) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const part = parts[i];
      if (!part || typeof part !== 'object' || Array.isArray(part)) continue;
      const v = validValue(key, part[key]);
      if (v !== undefined) {
        out[key] = v;
        break;
      }
    }
  }
  return out;
}

/** Raw stored prefs object, or null when absent / unreadable / corrupt JSON. Never throws. */
export function readPrefs(storage = defaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return null;
  try {
    const raw = storage.getItem(PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Complete clamped prefs (defaults when nothing is stored yet). Never throws. */
export function loadPrefs(storage = defaultStorage()) {
  return clampPrefs(readPrefs(storage));
}

/** Persist clamped prefs. Returns the saved object, or null when storage fails. */
export function savePrefs(prefs, storage = defaultStorage()) {
  if (!storage || typeof storage.setItem !== 'function') return null;
  const clean = clampPrefs(prefs);
  try {
    storage.setItem(PREFS_KEY, JSON.stringify(clean));
    return clean;
  } catch {
    return null;
  }
}

/** Remove the stored prefs (tests / hard reset). Returns true when the storage call worked. */
export function clearPrefs(storage = defaultStorage()) {
  if (!storage || typeof storage.removeItem !== 'function') return false;
  try {
    storage.removeItem(PREFS_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Pick only the device fields out of a state.settings object (drops run settings). */
export function prefsFromSettings(settings) {
  const src = settings && typeof settings === 'object' ? settings : {};
  const picked = {};
  for (const key of DEVICE_SETTING_KEYS) {
    if (src[key] !== undefined) picked[key] = src[key];
  }
  return clampPrefs(picked);
}

/** Write the device fields into state.settings (mirror). Run settings are left untouched. */
export function applyPrefsToState(state, prefs) {
  if (!state || typeof state !== 'object') return state;
  if (!state.settings || typeof state.settings !== 'object') state.settings = {};
  const clean = clampPrefs(prefs);
  for (const key of DEVICE_SETTING_KEYS) state.settings[key] = clean[key];
  return state;
}
