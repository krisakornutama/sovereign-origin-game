// desktop/src/steam.cjs — optional Steamworks adapter + achievement/stat mapping (pure Node).
//
// v1.0 stance (docs/steam/STEAM_PLAN.md §6): the wrapper stays DRM-free and does NOT bundle the
// Steamworks SDK. This module only knows how to translate the game's platform-bridge calls into
// the `steamworks.js`-style client API when an operator opts in (SOVEREIGN_STEAM_APP_ID set and
// `steamworks.js` installed in desktop/ after legal sign-off). Without it the adapter degrades
// to a no-op named `desktop`, and the game keeps working from its own file-backed unlocks.
'use strict';

/** Must match ACHIEVEMENTS[].id in src/achievements.js (verified by scripts/check.mjs). */
const ACHIEVEMENT_IDS = Object.freeze([
  'first_harvest',
  'harvests_10',
  'victory',
  'perfect_victory',
  'endless',
  'day_7',
  'day_30',
  'day_60',
  'rule_first_fire',
  'rule_fires_25',
  'custom_rule',
  'ai_first_job',
  'ai_jobs_5',
  'drill_verified',
  'compost_first',
  'eggs_24',
  'crisis_first',
  'crisis_10',
  'blackout_free_30',
  'max_skill',
]);

/** Game progress counters (state.stats keys) → Steam stats API names. */
const STAT_NAMES = Object.freeze({
  days_completed: 'STAT_DAYS_COMPLETED',
  victories: 'STAT_VICTORIES',
  blackouts: 'STAT_BLACKOUTS',
  harvests: 'STAT_HARVESTS',
  spoiled_kcal: 'STAT_SPOILED_KCAL',
  rule_fires: 'STAT_RULE_FIRES',
  ai_jobs: 'STAT_AI_JOBS',
  crises: 'STAT_CRISES',
});

const API_PREFIX = 'ACH_';
const PLATFORM_BRIDGE_VERSION = 1;

/** `first_harvest` → `ACH_FIRST_HARVEST`; unknown ids return null. */
function toSteamApiName(id) {
  return typeof id === 'string' && ACHIEVEMENT_IDS.includes(id) ? `${API_PREFIX}${id.toUpperCase()}` : null;
}

function toSteamStatName(key) {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(STAT_NAMES, key) ? STAT_NAMES[key] : null;
}

/**
 * Default SDK loader: optional, not a declared dependency. `steamworks.js` is looked up from
 * desktop/node_modules only when it has been installed deliberately.
 */
function defaultLoadSdk() {
  try {
    // eslint-disable-next-line global-require
    return require('steamworks.js');
  } catch {
    return null;
  }
}

/**
 * Build the `window.SovereignPlatform` implementation used by the main process.
 * @param {{sdk?: object|null, appId?: number, log?: (msg: string) => void, fallbackName?: string}} [opts]
 *   sdk shape: { init(appId) -> client | null }; client:
 *   { achievement: { activate(name) }, stats: { setInt(name, value), store() } }
 */
function createPlatformAdapter(opts = {}) {
  const log = typeof opts.log === 'function' ? opts.log : () => {};
  const fallbackName = typeof opts.fallbackName === 'string' && opts.fallbackName ? opts.fallbackName : 'desktop';
  const appId = Number.isInteger(opts.appId) && opts.appId > 0 ? opts.appId : 0;
  let client = null;
  let initError = null;

  if (appId > 0) {
    try {
      const sdk = opts.sdk === undefined ? defaultLoadSdk() : opts.sdk;
      if (sdk && typeof sdk.init === 'function') {
        client = sdk.init(appId) || null;
        if (!client) initError = 'init returned null (Steam client not running?)';
      } else if (sdk) {
        initError = 'sdk has no init()';
      }
    } catch (err) {
      initError = (err && err.message) || String(err);
      client = null;
    }
    if (initError) log(`steam adapter inactive: ${initError}`);
  }
  const name = client ? 'steam' : fallbackName;

  const flushStats = () => {
    try {
      if (client && client.stats && typeof client.stats.store === 'function') client.stats.store();
    } catch {
      /* stats flush is best-effort */
    }
  };

  return {
    name,
    active: !!client,
    appId,
    /** Handshake from the game's boot; no Steam call is required, just flush pending stats. */
    ready(info) {
      if (client && info && typeof info === 'object') flushStats();
      return true;
    },
    unlockAchievement(id) {
      const api = toSteamApiName(id);
      if (!api || !client) return false;
      try {
        const res = client.achievement && typeof client.achievement.activate === 'function' ? client.achievement.activate(api) : false;
        if (res === false) return false;
        flushStats();
        return true;
      } catch {
        return false;
      }
    },
    setStat(key, value) {
      const api = toSteamStatName(key);
      if (!api || !client || !Number.isFinite(value)) return false;
      try {
        if (!client.stats || typeof client.stats.setInt !== 'function') return false;
        client.stats.setInt(api, Math.max(0, Math.round(value)));
        flushStats();
        return true;
      } catch {
        return false;
      }
    },
    /** Quitting is owned by the main process (bridge `onQuit`), not the SDK adapter. */
    quit() {
      return false;
    },
  };
}

module.exports = {
  ACHIEVEMENT_IDS,
  STAT_NAMES,
  API_PREFIX,
  PLATFORM_BRIDGE_VERSION,
  toSteamApiName,
  toSteamStatName,
  defaultLoadSdk,
  createPlatformAdapter,
};
