// src/weather.js — deterministic weather schedule per game seed (pure, Node-safe)
// 90-day arc: early dry -> dry heat -> monsoon -> storm season -> heat wave -> late monsoon (loops after day 90 for Endless).

import { mulberry32, mix32, dayOf, hourOf, round } from './util.js';
import { pushAlert } from './alerts.js';

export const WEATHERS = ['SUNNY', 'CLOUDY', 'HEAVY_RAIN', 'STORM'];

const WEATHER_TEMP_MOD = { SUNNY: 1.5, CLOUDY: 0.0, HEAVY_RAIN: -2.5, STORM: -3.5 };

/** Season definition for a day number (1-based, loops every 90 days). */
export function seasonForDay(day) {
  const d = ((Math.max(1, Math.floor(day)) - 1) % 90) + 1;
  if (d <= 12) return { id: 'early_dry', baseTempC: 27, weights: { SUNNY: 0.66, CLOUDY: 0.22, HEAVY_RAIN: 0.09, STORM: 0.03 } };
  if (d <= 28) return { id: 'dry_heat', baseTempC: 30, weights: { SUNNY: 0.7, CLOUDY: 0.16, HEAVY_RAIN: 0.08, STORM: 0.06 } };
  if (d <= 46) return { id: 'monsoon', baseTempC: 27, weights: { SUNNY: 0.3, CLOUDY: 0.32, HEAVY_RAIN: 0.28, STORM: 0.1 } };
  if (d <= 58) return { id: 'storm_season', baseTempC: 26, weights: { SUNNY: 0.18, CLOUDY: 0.27, HEAVY_RAIN: 0.3, STORM: 0.25 } };
  if (d <= 75) return { id: 'heat_wave', baseTempC: 34, weights: { SUNNY: 0.64, CLOUDY: 0.16, HEAVY_RAIN: 0.08, STORM: 0.12 } };
  return { id: 'late_monsoon', baseTempC: 27, weights: { SUNNY: 0.34, CLOUDY: 0.28, HEAVY_RAIN: 0.26, STORM: 0.12 } };
}

function weightedPick(rng, weights) {
  let roll = rng();
  for (const w of WEATHERS) {
    roll -= weights[w] || 0;
    if (roll <= 0) return w;
  }
  return 'SUNNY';
}

/** Generate one day of weather (4 blocks of 6h) — deterministic for (weatherSeed, day). */
export function genDayWeather(weatherSeed, day) {
  const season = seasonForDay(day);
  const rng = mulberry32(mix32(weatherSeed, day * 7919 + 17));
  const main = weightedPick(rng, season.weights);
  const blocks = [0, 1, 2, 3].map((i) => {
    const stay = i === 0 ? 0.62 : i === 3 ? 0.66 : 0.8;
    return rng() < stay ? main : weightedPick(rng, season.weights);
  });
  return { day, season: season.id, main, blocks, baseTempC: season.baseTempC };
}

/** Grow state.weather.days so that it covers today + `aheadDays`. */
export function ensureWeather(state, seed, aheadDays = 5) {
  const days = state.weather.days;
  let last = days.length ? days[days.length - 1].day : 0;
  const target = dayOf(state.clockMin) + aheadDays;
  while (last < target) {
    last += 1;
    days.push(genDayWeather(state.weather.weatherSeed, last));
  }
  // prune far past days to keep the save small
  if (days.length > 24) days.splice(0, days.length - 24);
}

/** Weather + temperature at an absolute clock minute. */
export function weatherAt(state, clockMin) {
  const day = dayOf(clockMin);
  const entry = state.weather.days.find((d) => d.day === day) || state.weather.days[state.weather.days.length - 1];
  if (!entry) return { weather: 'SUNNY', tempC: 27, block: 0, main: 'SUNNY', day, season: 'early_dry' };
  const hour = hourOf(clockMin);
  const block = Math.min(3, Math.max(0, Math.floor(hour / 6)));
  const weather = entry.blocks[block];
  const tempC = entry.baseTempC + WEATHER_TEMP_MOD[weather] + 4.5 * Math.sin((2 * Math.PI * (hour - 9)) / 24);
  return { weather, tempC, block, main: entry.main, day, season: entry.season };
}

/** 3-day forecast starting tomorrow. */
export function getForecast(state, daysAhead = 3) {
  const today = dayOf(state.clockMin);
  const out = [];
  for (let i = 1; i <= daysAhead; i++) {
    const entry = state.weather.days.find((d) => d.day === today + i);
    if (!entry) continue;
    const mod = WEATHER_TEMP_MOD[entry.main];
    out.push({
      day: entry.day,
      offset: i,
      weather: entry.main,
      hiC: round(entry.baseTempC + mod + 4.5, 0),
      loC: round(entry.baseTempC + mod - 4.5, 0),
    });
  }
  return out;
}

/**
 * Rows for the COMMAND forecast card (UI only; does NOT change state.forecast).
 * Between 00:00 and 06:00 the calendar day has already rolled over, but the player still
 * thinks of the upcoming 06:00 block as "today". Showing only state.forecast (which starts
 * tomorrow) there made 05:00 read as "TOMORROW · D+2" — off by one. Before 06:00 we prepend
 * today's main weather as a DAYBREAK row and keep the next two forecast days (3 columns).
 */
export function forecastCardRows(state, daysAhead = 3) {
  const today = dayOf(state.clockMin);
  const hour = hourOf(state.clockMin);
  const fc = (state.forecast || []).slice(0, daysAhead);
  if (hour >= 6) return fc.map((d) => ({ ...d }));
  const entry = state.weather && Array.isArray(state.weather.days)
    ? state.weather.days.find((d) => d.day === today)
    : null;
  const rows = [];
  if (entry) {
    const mod = WEATHER_TEMP_MOD[entry.main];
    rows.push({
      day: today,
      offset: 0,
      weather: entry.main,
      hiC: round(entry.baseTempC + mod + 4.5, 0),
      loC: round(entry.baseTempC + mod - 4.5, 0),
      daybreak: true,
    });
  }
  return rows.concat(fc.slice(0, daysAhead - rows.length).map((d) => ({ ...d })));
}

/** Advance weather to the current clock: sets state.weather.current/tempC/forecast and emits storm alerts. */
export function stepWeather(state, seed, events) {
  ensureWeather(state, seed);
  const w = weatherAt(state, state.clockMin);
  state.weather.current = w.weather;
  state.weather.tempC = w.tempC;
  state.weather.main = w.main;
  state.forecast = getForecast(state);
  const blockKey = `${w.day}:${w.block}`;
  if (state.weather.lastBlockKey !== blockKey) {
    state.weather.lastBlockKey = blockKey;
    if (w.weather === 'STORM') {
      pushAlert(state, events, {
        key: `STORM_START:${blockKey}`,
        severity: 'warn',
        titleKey: 'alert.storm_start',
        titleParams: { day: w.day },
        cooldownMin: 0,
      });
    } else if (w.weather === 'HEAVY_RAIN') {
      pushAlert(state, events, {
        key: `RAIN_START:${blockKey}`,
        severity: 'info',
        titleKey: 'alert.rain_start',
        titleParams: { day: w.day },
        cooldownMin: 0,
      });
    }
  }
  return w;
}
