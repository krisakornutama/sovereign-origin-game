// desktop/src/preload.cjs — sandboxed preload (contextIsolation: true, sandbox: true).
//
// Inside a sandboxed preload only `electron` is available, so this file stays tiny and forwards
// everything to the main process over IPC. It exposes two globals BEFORE the game modules run:
//
//   window.SovereignStorage   synchronous localStorage-compatible shim backed by userData JSON
//   window.SovereignPlatform  platform bridge v1 (see src/platform.js + docs/steam/STEAM_PLAN.md)
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const KEY_PREFIX = 'sovereign-origin-os.';
const LEGACY_KEYS = ['sovereign-origin-os.save.v1', 'sovereign-origin-os.achievements.v1'];

function isValidKey(key) {
  return typeof key === 'string' && key.startsWith(KEY_PREFIX) && key.length <= 160;
}

function sendSync(channel, payload, fallback) {
  try {
    return ipcRenderer.sendSync(channel, payload);
  } catch {
    return fallback;
  }
}

/** Read whatever an older wrapper build left in this origin's localStorage (first-run migration). */
function readLegacySnapshot() {
  const out = {};
  try {
    for (const key of LEGACY_KEYS) {
      const value = globalThis.localStorage.getItem(key);
      if (typeof value === 'string') out[key] = value;
    }
  } catch {
    /* storage unavailable or empty */
  }
  return out;
}

sendSync('sovereign:store:init', readLegacySnapshot(), null);

contextBridge.exposeInMainWorld('SovereignStorage', {
  getItem(key) {
    if (!isValidKey(key)) return null;
    const value = sendSync('sovereign:store:get', key, null);
    return typeof value === 'string' ? value : null;
  },
  setItem(key, value) {
    if (!isValidKey(key) || typeof value !== 'string') return false;
    return sendSync('sovereign:store:set', { key, value }, false) === true;
  },
  removeItem(key) {
    if (!isValidKey(key)) return false;
    return sendSync('sovereign:store:remove', key, false) === true;
  },
});

const platformInfo = sendSync('sovereign:platform:init', null, null) || { name: 'desktop', apiVersion: 1 };
const platformName = typeof platformInfo.name === 'string' && platformInfo.name ? platformInfo.name : 'desktop';
const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 64;

contextBridge.exposeInMainWorld('SovereignPlatform', {
  name: platformName,
  ready(info) {
    try {
      const payload = { apiVersion: 1, ...(info && typeof info === 'object' ? info : {}) };
      ipcRenderer.send('sovereign:platform:ready', payload);
    } catch {
      /* fire-and-forget */
    }
  },
  unlockAchievement(id) {
    return isId(id) && sendSync('sovereign:platform:unlock', id, false) === true;
  },
  setStat(key, value) {
    return isId(key) && Number.isFinite(value) && sendSync('sovereign:platform:stat', { key, value }, false) === true;
  },
  quit() {
    try {
      ipcRenderer.send('sovereign:platform:quit');
      return true;
    } catch {
      return false;
    }
  },
});
