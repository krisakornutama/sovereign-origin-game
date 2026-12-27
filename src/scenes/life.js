// src/scenes/life.js — S59b: OUTPOST LIFE routine scenes (WAKE / SHOWER / KITCHEN / GARDEN / NIGHT).
// Pure, Node-safe module (no DOM, no timers, no audio). Each scene is a short script of beats:
// a text key (i18n) + real AudioEngine cues + a hold time. Content follows the run state (hour,
// weather, power) so the same scene is never quite the same twice. No fail, no score, no state
// change — the overlay pauses the loop while it plays.

export const LIFE_VERSION = 1;
export const LIFE_HOLD_MS = 4200;
export const LIFE_RECAP_HOLD_MS = 6000;
export const LIFE_SCENE_IDS = Object.freeze(['WAKE', 'SHOWER', 'KITCHEN', 'GARDEN', 'NIGHT']);

/** Routine scene that fits the hour of day. */
export function routineForHour(hour) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  if (h >= 5 && h < 10) return 'WAKE';
  if (h >= 10 && h < 15) return 'SHOWER';
  if (h >= 15 && h < 18) return 'GARDEN';
  if (h >= 18 && h < 22) return 'KITCHEN';
  return 'NIGHT';
}

/** Weather bucket used by the scene scripts + the NIGHT recap. */
export function lifeWeatherKey(state) {
  const w = state && state.weather && state.weather.current ? String(state.weather.current) : 'SUNNY';
  if (w === 'STORM') return 'storm';
  if (w === 'HEAVY_RAIN') return 'rain';
  if (w === 'CLOUDY') return 'cloudy';
  return 'sunny';
}

/** Everything a routine scene reads from the run. */
export function routineVars(state) {
  const clockMin = state && Number.isFinite(state.clockMin) ? state.clockMin : 360;
  const hour = Math.floor((((clockMin % 1440) + 1440) % 1440) / 60);
  const day = Math.floor(clockMin / 1440) + 1;
  const inv = state && state.energy && state.energy.inverter;
  return {
    hour,
    day,
    left: Math.max(0, 91 - day),
    weather: lifeWeatherKey(state),
    weatherKey: `scene.life.wx.${lifeWeatherKey(state)}`,
    blackout: !!(inv && inv.blackout),
  };
}

const beat = (id, key, cues, extra = {}) => ({ id, key, cues: cues.slice(), holdMs: LIFE_HOLD_MS, ...extra });

function sceneBeats(id, v) {
  const wet = v.weather === 'rain' || v.weather === 'storm';
  switch (id) {
    case 'WAKE':
      return [
        beat('b1', 'scene.life.wake.b1', ['roosterFar']),
        beat('b2', 'scene.life.wake.b2', ['birdChirp']),
        v.weather === 'sunny'
          ? beat('b3', 'scene.life.wake.b3sun', ['pour'])
          : v.weather === 'cloudy'
            ? beat('b3', 'scene.life.wake.b3cloud', ['windGust'])
            : beat('b3', 'scene.life.wake.b3rain', [v.weather === 'storm' ? 'rainHeavy' : 'rainLight']),
        beat('b4', 'scene.life.wake.b4', ['chickens']),
        v.blackout ? beat('b5', 'scene.life.wake.b5dark', ['windGust']) : beat('b5', 'scene.life.wake.b5ok', ['fanRattle']),
      ];
    case 'SHOWER':
      return [
        beat('b1', 'scene.life.shower.b1', ['valve']),
        beat('b2', 'scene.life.shower.b2', ['pour']),
        beat('b3', 'scene.life.shower.b3', ['drip']),
        beat('b4', 'scene.life.shower.b4', wet ? ['windGust'] : ['birdChirp']),
        v.blackout ? beat('b5', 'scene.life.shower.b5dark', ['drip']) : beat('b5', 'scene.life.shower.b5ok', ['fanRattle']),
      ];
    case 'KITCHEN':
      return [
        beat('b1', 'scene.life.kitchen.b1', ['pour']),
        beat('b2', 'scene.life.kitchen.b2', ['heatPing']),
        beat('b3', 'scene.life.kitchen.b3', ['radioStatic']),
        beat('b4', 'scene.life.kitchen.b4', ['chickens', 'windGust']),
        v.blackout ? beat('b5', 'scene.life.kitchen.b5dark', ['radioStatic']) : beat('b5', 'scene.life.kitchen.b5ok', ['fanRattle']),
      ];
    case 'GARDEN':
      return [
        beat('b1', 'scene.life.garden.b1', ['gateLatch']),
        wet ? beat('b2', 'scene.life.garden.b2rain', [v.weather === 'storm' ? 'rainHeavy' : 'rainLight']) : beat('b2', 'scene.life.garden.b2sun', ['birdTrill']),
        beat('b3', 'scene.life.garden.b3', ['windGust']),
        wet ? beat('b4', 'scene.life.garden.b4rain', ['drip']) : beat('b4', 'scene.life.garden.b4sun', ['pour']),
        beat('b5', 'scene.life.garden.b5', ['gateLatch']),
      ];
    case 'NIGHT':
    default:
      return [
        beat('b1', 'scene.life.night.b1', ['owl']),
        beat('b2', 'scene.life.night.b2', ['windGust']),
        v.blackout ? beat('b3', 'scene.life.night.b3dark', ['drip']) : beat('b3', 'scene.life.night.b3ok', ['fanRattle']),
        beat('b4', 'scene.life.night.b4', ['drip']),
        beat('b5', 'scene.life.night.recap', [], {
          recap: true,
          holdMs: LIFE_RECAP_HOLD_MS,
          params: { day: v.day, left: v.left, weatherKey: v.weatherKey },
        }),
      ];
  }
}

/**
 * Build one routine scene from the run state. Pure + deterministic for a given state.
 * @returns {{version:number, id:string, hour:number, day:number, weather:string, blackout:boolean,
 *   beats:Array<{id:string, key:string, cues:string[], holdMs:number, recap?:boolean, params?:object}>,
 *   holdMs:number}}
 */
export function buildRoutine(state, opts = {}) {
  const v = routineVars(state);
  const id = LIFE_SCENE_IDS.includes(opts.id) ? opts.id : routineForHour(v.hour);
  const override = Number.isFinite(opts.holdMs) && opts.holdMs >= 100 ? Math.trunc(opts.holdMs) : null;
  const beats = sceneBeats(id, v).map((b) => (override ? { ...b, holdMs: override } : b));
  return {
    version: LIFE_VERSION,
    id,
    hour: v.hour,
    day: v.day,
    weather: v.weather,
    weatherKey: v.weatherKey,
    blackout: v.blackout,
    beats,
    holdMs: override || LIFE_HOLD_MS,
  };
}
