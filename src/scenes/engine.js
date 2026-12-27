// src/scenes/engine.js — S59a: SENSES (eyes-closed listening) session planner.
// Pure, Node-safe module (no DOM, no timers, no audio). The plan is built from the REAL run state
// (weather, hour of day, power) so the sounds the player hears are the sounds of their outpost:
// rain in a storm, wind on a cloudy evening, a rooster in the morning, an owl at night, the
// house dripping, the inverter fan humming. Three rounds, each a "what did you hear?" pick from
// three labels (no fail, no score, no state change). Same state + same salt → same plan.

export const SENSES_VERSION = 1;
export const SENSES_ROUNDS = 3;
export const SENSES_LISTEN_MS = 8000;
export const SENSES_FEEDBACK_MS = 2200;
export const SENSES_PREROLL_MS = 1200;

/** The sound vocabulary: label key (TH/EN via i18n) + the real AudioEngine cue it plays. */
export const SENSES_SOUNDS = Object.freeze({
  rain: { cue: 'rainHeavy', labelKey: 'senses.sound.rain' },
  thunder: { cue: 'thunderDistant', labelKey: 'senses.sound.thunder' },
  wind: { cue: 'windGust', labelKey: 'senses.sound.wind' },
  rooster: { cue: 'rooster', labelKey: 'senses.sound.rooster' },
  birds: { cue: 'birdWhistle', labelKey: 'senses.sound.birds' },
  owl: { cue: 'owl', labelKey: 'senses.sound.owl' },
  drip: { cue: 'drip', labelKey: 'senses.sound.drip' },
  fan: { cue: 'fanRattle', labelKey: 'senses.sound.fan' },
  chickens: { cue: 'chickens', labelKey: 'senses.sound.chickens' },
  pour: { cue: 'pour', labelKey: 'senses.sound.pour' },
});

export const SENSES_IDS = Object.freeze(Object.keys(SENSES_SOUNDS));

/** Part of the day from the game clock (minute of day). */
export function sensesPeriod(hour) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'dusk';
  return 'night';
}

/**
 * Which sounds this outpost would really make right now (weather + hour + power).
 * Always at least 3 (day, sunny, blackout → birds, drip, pour, chickens).
 */
export function sensesPool(state) {
  const clockMin = state && Number.isFinite(state.clockMin) ? state.clockMin : 360;
  const hour = Math.floor((((clockMin % 1440) + 1440) % 1440) / 60);
  const weather = state && state.weather && state.weather.current ? String(state.weather.current) : 'SUNNY';
  const period = sensesPeriod(hour);
  const wet = weather === 'HEAVY_RAIN' || weather === 'STORM';
  const windy = weather === 'CLOUDY' || wet;
  const inv = state && state.energy && state.energy.inverter;
  const power = !inv || !inv.blackout;
  const pool = ['drip', 'pour'];
  if (wet) pool.push('rain');
  if (weather === 'STORM') pool.push('thunder');
  if (windy) pool.push('wind');
  if (period === 'morning' && !wet) pool.push('rooster');
  if ((period === 'morning' || period === 'day') && weather !== 'STORM') pool.push('birds');
  if ((period === 'night' || period === 'dusk') && !wet) pool.push('owl');
  if (power) pool.push('fan');
  if (hour >= 6 && hour < 19) pool.push('chickens');
  return pool;
}

function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a) {
  let x = a >>> 0;
  return function next() {
    x = (x + 0x6d2b79f5) | 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = out[i];
    out[i] = out[j];
    out[j] = t;
  }
  return out;
}

const clampInt = (v, lo, hi, dflt) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : dflt);

/**
 * Build one senses session from the run state. Pure + deterministic for a given state and salt.
 * @returns {{version:number, salt:number, day:number, hour:number, weather:string, period:string,
 *   rounds:Array<{id:string, cue:string, labelKey:string, answer:string, options:Array<{id:string,labelKey:string}>}>,
 *   cues:string[], listenMs:number, feedbackMs:number, prerollMs:number}}
 */
export function buildSensesPlan(state, opts = {}) {
  const salt = Number.isFinite(opts.salt) ? Math.trunc(opts.salt) : 0;
  const roundsN = clampInt(opts.rounds, 1, 5, SENSES_ROUNDS);
  const listenMs = clampInt(opts.listenMs, 100, 60000, SENSES_LISTEN_MS);
  const feedbackMs = clampInt(opts.feedbackMs, 100, 60000, SENSES_FEEDBACK_MS);
  const clockMin = state && Number.isFinite(state.clockMin) ? state.clockMin : 360;
  const day = Math.floor(clockMin / 1440) + 1;
  const hour = Math.floor((((clockMin % 1440) + 1440) % 1440) / 60);
  const weather = state && state.weather && state.weather.current ? String(state.weather.current) : 'SUNNY';
  const period = sensesPeriod(hour);
  const worldSeed = state && state.meta && Number.isFinite(state.meta.worldSeed) ? state.meta.worldSeed : 0;
  const rng = mulberry32(hashStr([worldSeed, day, hour, salt, weather].join(':')));

  const pool = sensesPool(state);
  const picks = shuffled(pool, rng).slice(0, Math.min(roundsN, pool.length));
  // Safety net: a hand-made state should still yield `roundsN` distinct rounds.
  if (picks.length < roundsN) {
    for (const id of shuffled(SENSES_IDS, rng)) {
      if (picks.length >= roundsN) break;
      if (!picks.includes(id)) picks.push(id);
    }
  }

  const rounds = picks.map((id) => {
    const others = shuffled(SENSES_IDS.filter((x) => x !== id), rng);
    const fromPool = shuffled(pool.filter((x) => x !== id), rng);
    const choices = [id];
    for (const x of [...fromPool, ...others]) {
      if (choices.length >= 3) break;
      if (!choices.includes(x)) choices.push(x);
    }
    const options = shuffled(choices, rng).map((o) => ({ id: o, labelKey: SENSES_SOUNDS[o].labelKey }));
    return { id, cue: SENSES_SOUNDS[id].cue, labelKey: SENSES_SOUNDS[id].labelKey, answer: id, options };
  });

  return {
    version: SENSES_VERSION,
    salt,
    day,
    hour,
    weather,
    period,
    rounds,
    cues: rounds.map((r) => r.cue),
    listenMs,
    feedbackMs,
    // QA can shorten listenMs: keep the cue inside the listen time (at least 100 ms of listening).
    prerollMs: Math.min(SENSES_PREROLL_MS, Math.max(100, listenMs - 200)),
  };
}
