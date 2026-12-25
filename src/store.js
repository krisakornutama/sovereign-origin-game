// src/store.js — run-save persistence. Web: localStorage. Desktop wrapper (Electron preload):
// window.SovereignStorage, a synchronous shim backed by a JSON file under userData. Both satisfy
// the same { getItem, setItem, removeItem } contract and tests can inject any storage.

import { SAVE_KEY } from './state.js';

export function defaultStorage() {
  // Desktop wrapper shim wins when present (injected before main.js by desktop/src/preload.cjs).
  try {
    const shim = typeof window !== 'undefined' && window ? window.SovereignStorage : null;
    if (
      shim &&
      typeof shim.getItem === 'function' &&
      typeof shim.setItem === 'function' &&
      typeof shim.removeItem === 'function'
    ) {
      return shim;
    }
  } catch {
    /* shim unavailable */
  }
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* access denied (private mode / sandbox) */
  }
  return null;
}

export function loadRaw(storage = defaultStorage()) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveState(state, storage = defaultStorage()) {
  if (!storage) return false;
  try {
    state.meta.savedAt = Date.now();
    storage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    // quota exceeded or storage disabled
    return false;
  }
}

export function clearSave(storage = defaultStorage()) {
  if (!storage) return;
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

// S39: small per-profile flags (survive New Game, never part of the run save).
export const AUDIO_HINT_KEY = 'sovereign-origin-os.audio-hint.v1';

export function loadFlag(key, storage = defaultStorage()) {
  if (!storage || !key) return false;
  try {
    const raw = storage.getItem(key);
    return raw === '1' || raw === 'true';
  } catch {
    return false;
  }
}

export function saveFlag(key, value = true, storage = defaultStorage()) {
  if (!storage || !key) return false;
  try {
    storage.setItem(key, value ? '1' : '0');
    return true;
  } catch {
    return false;
  }
}
