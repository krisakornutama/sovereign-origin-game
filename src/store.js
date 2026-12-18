// src/store.js — localStorage persistence (injectable storage for Node tests)

import { SAVE_KEY } from './state.js';

export function defaultStorage() {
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
