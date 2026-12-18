// src/platform.js — optional distribution-platform bridge (Steam wrapper) with a web no-op.
//
// The shipped game is zero-dependency and runs on the plain web. A desktop wrapper may inject
// `window.SovereignPlatform` BEFORE ./src/main.js loads; if it does not exist, every helper here
// is a safe no-op. Contract (v1) — see docs/steam/STEAM_PLAN.md:
//
//   window.SovereignPlatform = {
//     name: 'steam',
//     ready(info),                 // info = { apiVersion, saveVersion, lang, seed }
//     unlockAchievement(id),       // returns true when accepted by the platform
//     setStat(key, value),         // optional progress stat mirror; returns true when accepted
//   }
//
// All calls are wrapped so a broken/missing wrapper can never break gameplay.

export const PLATFORM_API_VERSION = 1;

export function getPlatform(host = globalThis) {
  const p = host && host.SovereignPlatform;
  return p && typeof p === 'object' ? p : null;
}

export function platformName(host = globalThis) {
  const p = getPlatform(host);
  return p && typeof p.name === 'string' && p.name ? p.name : 'web';
}

function call(method, args, host) {
  const p = getPlatform(host);
  if (!p || typeof p[method] !== 'function') return undefined;
  try {
    return p[method](...args);
  } catch {
    return undefined;
  }
}

/** Tell the wrapper the game has booted with a hydrated state (fire-and-forget). */
export function platformReady(info = {}, host = globalThis) {
  const present = !!getPlatform(host);
  if (present) call('ready', [{ apiVersion: PLATFORM_API_VERSION, ...info }], host);
  return present;
}

/** Mirror an achievement unlock to the platform (local unlock happens regardless). */
export function platformUnlockAchievement(id, host = globalThis) {
  return call('unlockAchievement', [String(id)], host) === true;
}

/** Mirror a progress stat (optional for wrappers). */
export function platformSetStat(key, value, host = globalThis) {
  return call('setStat', [String(key), Number(value)], host) === true;
}

/** Ask the wrapper to quit (used by a future in-game Quit button; no-op on web). */
export function platformQuit(host = globalThis) {
  return call('quit', [], host) === true;
}
