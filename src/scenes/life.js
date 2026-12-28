// src/scenes/life.js — S59b/S61/S62: OUTPOST LIFE routine scenes (WAKE / SHOWER / KITCHEN / GARDEN / NIGHT).
// S61: NIGHT recap and WAKE morning carry one extra line of real day counts (harvests / crises /
// guests) read from the run's own logs (daySummary) — no state writes, no save field.
// S62: every beat picks its AudioEngine cues from the real sky and the real power: storm → storm
// rain + thunder, steady rain → heavy at the rain-arc peak (rainSpellAt) or light at the edges,
// sunny → birds / pour, cloudy → wind, blackout → no fan hum (drip / wind / radio instead).
// S64: NIGHT beat 5 also carries tomorrow's real sky (state.weather.days) as a second line;
// the morning invite card (#ritual) shows today's real sky before the morning scene opens.
// Pure, Node-safe module (no DOM, no timers, no audio). Each scene is a short script of beats:
// a text key (i18n) + real AudioEngine cues + a hold time. Content follows the run state (hour,
// weather, power) so the same scene is never quite the same twice. No fail, no score, no state
// change — the overlay pauses the loop while it plays.

import { rainSpellAt } from '../weather.js';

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
  const weather = lifeWeatherKey(state);
  const spell = rainSpellAt(state, clockMin);
  return {
    hour,
    day,
    left: Math.max(0, 91 - day),
    weather,
    weatherKey: `scene.life.wx.${weather}`,
    blackout: !!(inv && inv.blackout),
    storm: weather === 'storm',
    wet: weather === 'rain' || weather === 'storm',
    rainLevel: spell.rainy ? spell.level : 0,
  };
}

/** S62: rain cue for the real spell — storm → storm rain (or heavy rain as a quiet bed); steady rain → heavy at the arc peak, light at the edges. */
function rainCue(v, soft = false) {
  if (v.storm) return soft ? 'rainHeavy' : 'rainStorm';
  if (v.weather === 'rain') return v.rainLevel >= 0.86 ? 'rainHeavy' : 'rainLight';
  return null;
}

/** S62: thunder that fits the real sky — storm → near/roll; heavy rain at the arc peak → distant. */
function thunderCue(v, near = false) {
  if (v.storm) return near ? 'thunderNear' : 'thunderRoll';
  if (v.weather === 'rain' && v.rainLevel >= 0.9) return 'thunderDistant';
  return null;
}

/** Cue list without the empty slots (so a dry, powered beat stays a single cue). */
function cues(...list) {
  return list.filter((c) => typeof c === 'string' && c.length > 0);
}

const DAY_MIN = 1440;

/**
 * S61: real counts for one game day, read from the run's own logs (pure, no state writes).
 * harvests = plots whose last harvest (plot.harvestedClock) falls in that day;
 * crises = resolved, non-timeout entries of state.crisis.log that day;
 * guests = resolved entries of state.visitors.log that day.
 */
export function daySummary(state, day) {
  const d = Number.isFinite(day) ? Math.trunc(day) : 0;
  const start = (d - 1) * DAY_MIN;
  const end = start + DAY_MIN;
  const inDay = (c) => Number.isFinite(c) && c >= start && c < end;
  const plots = state && state.farm && Array.isArray(state.farm.plots) ? state.farm.plots : [];
  const harvests = plots.filter((p) => p && inDay(p.harvestedClock)).length;
  const crises = (state && state.crisis && Array.isArray(state.crisis.log) ? state.crisis.log : []).filter((e) => e && !e.timeout && inDay(e.resolvedClock)).length;
  const guests = (state && state.visitors && Array.isArray(state.visitors.log) ? state.visitors.log : []).filter((e) => e && (Number.isFinite(e.resolvedClock) ? inDay(e.resolvedClock) : e.day === d)).length;
  return { day: d, harvests, crises, guests, total: harvests + crises + guests };
}

/** S61: NIGHT recap extra line — real counts of the current game day. */
export function nightSummary(state) {
  const s = daySummary(state, routineVars(state).day);
  if (s.total <= 0) return { key: 'scene.life.night.statsNone', params: {} };
  return { key: 'scene.life.night.stats', params: { h: s.harvests, c: s.crises, g: s.guests } };
}

/** S61: WAKE extra line — real counts of the previous game day (day 1 has no yesterday yet). */
export function yesterdaySummary(state) {
  const day = routineVars(state).day;
  if (day <= 1) return { key: 'scene.life.wake.lastNone', params: {} };
  const s = daySummary(state, day - 1);
  if (s.total <= 0) return { key: 'scene.life.wake.lastQuiet', params: {} };
  return { key: 'scene.life.wake.last', params: { h: s.harvests, c: s.crises, g: s.guests } };
}

const TOMORROW_KEY = Object.freeze({
  SUNNY: 'scene.life.night.tomorrowSunny',
  CLOUDY: 'scene.life.night.tomorrowCloudy',
  HEAVY_RAIN: 'scene.life.night.tomorrowRain',
  STORM: 'scene.life.night.tomorrowStorm',
});

/**
 * S64: real forecast line for NIGHT beat 5 — tomorrow's main sky from the run's own weather
 * schedule (state.weather.days day + 1), falling back to state.forecast offset 1. Pure, read-only.
 * Returns { key: null, params: {} } when the run has no schedule for tomorrow.
 */
export function tomorrowSummary(state) {
  const days = state && state.weather && Array.isArray(state.weather.days) ? state.weather.days : [];
  const day = routineVars(state).day;
  const entry = days.find((d) => d && d.day === day + 1);
  let main = entry && entry.main ? String(entry.main) : null;
  if (!main && state && Array.isArray(state.forecast)) {
    const f = state.forecast.find((d) => d && d.offset === 1);
    if (f && f.weather) main = String(f.weather);
  }
  const key = main && TOMORROW_KEY[main] ? TOMORROW_KEY[main] : null;
  return key ? { key, params: {} } : { key: null, params: {} };
}

const beat = (id, key, cues, extra = {}) => ({ id, key, cues: cues.slice(), holdMs: LIFE_HOLD_MS, ...extra });

function sceneBeats(id, v, state) {
  switch (id) {
    case 'WAKE':
      return [
        beat('b1', 'scene.life.wake.b1', cues('roosterFar', v.storm ? thunderCue(v) : null)),
        beat('b2', 'scene.life.wake.b2', cues('birdChirp', v.wet ? rainCue(v, true) : null), { note: yesterdaySummary(state) }),
        v.weather === 'sunny'
          ? beat('b3', 'scene.life.wake.b3sun', ['pour'])
          : v.weather === 'cloudy'
            ? beat('b3', 'scene.life.wake.b3cloud', ['windGust'])
            : beat('b3', 'scene.life.wake.b3rain', cues(rainCue(v), thunderCue(v))),
        beat('b4', 'scene.life.wake.b4', cues('chickens', v.wet ? rainCue(v, true) : null)),
        v.blackout ? beat('b5', 'scene.life.wake.b5dark', cues('windGust', v.wet ? rainCue(v, true) : null)) : beat('b5', 'scene.life.wake.b5ok', ['fanRattle']),
      ];
    case 'SHOWER':
      return [
        beat('b1', 'scene.life.shower.b1', ['valve']),
        beat('b2', 'scene.life.shower.b2', ['pour']),
        beat('b3', 'scene.life.shower.b3', cues('drip', v.wet ? rainCue(v, true) : null)),
        v.weather === 'sunny'
          ? beat('b4', 'scene.life.shower.b4', ['birdChirp'])
          : v.weather === 'cloudy'
            ? beat('b4', 'scene.life.shower.b4', ['windGust'])
            : beat('b4', 'scene.life.shower.b4', cues(rainCue(v), thunderCue(v, true))),
        v.blackout ? beat('b5', 'scene.life.shower.b5dark', ['drip']) : beat('b5', 'scene.life.shower.b5ok', ['fanRattle']),
      ];
    case 'KITCHEN':
      return [
        beat('b1', 'scene.life.kitchen.b1', ['pour']),
        beat('b2', 'scene.life.kitchen.b2', ['heatPing']),
        beat('b3', 'scene.life.kitchen.b3', cues('radioStatic', thunderCue(v))),
        v.weather === 'sunny' || v.weather === 'cloudy'
          ? beat('b4', 'scene.life.kitchen.b4', ['chickens', 'windGust'])
          : v.storm
            ? beat('b4', 'scene.life.kitchen.b4', ['rainHeavy', 'windGust'])
            : beat('b4', 'scene.life.kitchen.b4', ['chickens', rainCue(v, true)]),
        v.blackout ? beat('b5', 'scene.life.kitchen.b5dark', ['radioStatic']) : beat('b5', 'scene.life.kitchen.b5ok', ['fanRattle']),
      ];
    case 'GARDEN':
      return [
        beat('b1', 'scene.life.garden.b1', cues('gateLatch', v.wet ? rainCue(v, true) : v.weather === 'cloudy' ? 'windGust' : null)),
        v.wet ? beat('b2', 'scene.life.garden.b2rain', cues(rainCue(v), thunderCue(v, true))) : beat('b2', 'scene.life.garden.b2sun', ['birdTrill']),
        v.storm
          ? beat('b3', 'scene.life.garden.b3', ['windGust', thunderCue(v)])
          : v.wet
            ? beat('b3', 'scene.life.garden.b3', ['windGust', rainCue(v, true)])
            : beat('b3', 'scene.life.garden.b3', ['windGust']),
        v.wet ? beat('b4', 'scene.life.garden.b4rain', cues('drip', v.storm ? 'rainHeavy' : rainCue(v, true))) : beat('b4', 'scene.life.garden.b4sun', ['pour']),
        beat('b5', 'scene.life.garden.b5', cues('gateLatch', v.wet ? rainCue(v, true) : null)),
      ];
    case 'NIGHT':
    default:
      return [
        v.weather === 'sunny'
          ? beat('b1', 'scene.life.night.b1', ['owl'])
          : v.weather === 'cloudy'
            ? beat('b1', 'scene.life.night.b1', ['owl', 'windGust'])
            : v.storm
              ? beat('b1', 'scene.life.night.b1', ['rainHeavy', thunderCue(v)])
              : beat('b1', 'scene.life.night.b1', ['owl', rainCue(v, true)]),
        beat('b2', 'scene.life.night.b2', cues('windGust', v.wet ? rainCue(v, true) : null)),
        v.blackout ? beat('b3', 'scene.life.night.b3dark', ['drip']) : beat('b3', 'scene.life.night.b3ok', ['fanRattle']),
        beat('b4', 'scene.life.night.b4', cues('drip', v.wet ? rainCue(v, true) : null)),
        beat('b5', 'scene.life.night.recap', [], {
          recap: true,
          holdMs: LIFE_RECAP_HOLD_MS,
          params: { day: v.day, left: v.left, weatherKey: v.weatherKey },
          note: nightSummary(state),
          note2: tomorrowSummary(state),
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
  const beats = sceneBeats(id, v, state).map((b) => (override ? { ...b, holdMs: override } : b));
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
