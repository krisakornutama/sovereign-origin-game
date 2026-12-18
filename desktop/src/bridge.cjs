// desktop/src/bridge.cjs — IPC channel table connecting preload shims with the file store and
// the platform adapter (pure: no Electron import, so tests can drive the handlers directly).
'use strict';

const PLATFORM_API_VERSION = 1;

/** Channels that must answer synchronously (renderer calls them at boot / on autosave). */
const SYNC_CHANNELS = Object.freeze([
  'sovereign:store:init',
  'sovereign:store:get',
  'sovereign:store:set',
  'sovereign:store:remove',
  'sovereign:platform:init',
  'sovereign:platform:unlock',
  'sovereign:platform:stat',
]);

/**
 * @param {{store: object, platform: object, onQuit?: () => void, version?: string}} deps
 * @returns {Record<string, (payload: any) => any>}
 */
function createHandlers({ store, platform, onQuit = () => {}, version = '0.1.0' }) {
  return {
    'sovereign:store:init': (legacy) => ({ ok: true, migrated: store.migrateLegacy(legacy || {}) }),
    'sovereign:store:get': (key) => store.get(key),
    'sovereign:store:set': (payload) => {
      if (!payload || typeof payload !== 'object') return false;
      return store.set(payload.key, payload.value) === true;
    },
    'sovereign:store:remove': (key) => store.remove(key) === true,
    'sovereign:platform:init': () => ({ name: platform.name, apiVersion: PLATFORM_API_VERSION, version }),
    'sovereign:platform:ready': (info) => {
      try {
        platform.ready(info && typeof info === 'object' ? info : {});
      } catch {
        /* fire-and-forget */
      }
      return true;
    },
    'sovereign:platform:unlock': (id) => {
      try {
        return platform.unlockAchievement(id) === true;
      } catch {
        return false;
      }
    },
    'sovereign:platform:stat': (payload) => {
      if (!payload || typeof payload !== 'object') return false;
      try {
        return platform.setStat(payload.key, payload.value) === true;
      } catch {
        return false;
      }
    },
    'sovereign:platform:quit': () => {
      try {
        onQuit();
      } catch {
        /* ignore */
      }
      return true;
    },
  };
}

/**
 * Register handlers on an Electron `ipcMain` (or a test double with `on(channel, fn)`).
 * Sync channels set `event.returnValue`; async channels ignore the reply.
 */
function bindIpc(ipcMain, handlers, log = () => {}) {
  const syncSet = new Set(SYNC_CHANNELS);
  for (const [channel, fn] of Object.entries(handlers)) {
    if (syncSet.has(channel)) {
      ipcMain.on(channel, (event, payload) => {
        let result;
        try {
          result = fn(payload);
        } catch (err) {
          log(`${channel} failed: ${(err && err.message) || err}`);
          result = fallbackFor(channel);
        }
        if (event) event.returnValue = result;
      });
    } else {
      ipcMain.on(channel, (_event, payload) => {
        try {
          fn(payload);
        } catch (err) {
          log(`${channel} failed: ${(err && err.message) || err}`);
        }
      });
    }
  }
}

function fallbackFor(channel) {
  if (channel === 'sovereign:store:get') return null;
  if (channel === 'sovereign:store:init' || channel === 'sovereign:platform:init') return null;
  return false;
}

module.exports = { PLATFORM_API_VERSION, SYNC_CHANNELS, createHandlers, bindIpc };
