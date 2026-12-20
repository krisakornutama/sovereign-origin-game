// tests/weather.test.mjs — 05:00 daybreak forecast rows (S15a) + unchanged state.forecast

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import { forecastCardRows, getForecast, seasonForDay, weatherAt } from '../src/weather.js';
import { stepMinute } from '../src/simulation.js';

const seed = await loadSeed();

test('forecastCardRows: daytime rows mirror state.forecast (no daybreak row)', () => {
  const st = createInitialState(seed);
  st.clockMin = 360 + 6 * 60; // Day 1 12:00
  stepMinute(st, seed); // refresh weather/forecast for the new clock
  const rows = forecastCardRows(st);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].offset, 1);
  assert.equal(rows.some((r) => r.daybreak), false);
  assert.deepEqual(rows.map((r) => r.day), st.forecast.map((f) => f.day));
});

test('forecastCardRows: at 05:00 the upcoming day is DAYBREAK (offset 0), not skipped', () => {
  const st = createInitialState(seed);
  st.clockMin = 360 + 23 * 60; // Day 2 05:00 (calendar day rolled at midnight)
  stepMinute(st, seed);
  assert.equal(st.forecast[0].day, 3, 'state.forecast still starts tomorrow (unchanged contract)');
  const rows = forecastCardRows(st);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].day, 2);
  assert.equal(rows[0].offset, 0);
  assert.equal(rows[0].daybreak, true);
  assert.equal(rows[0].weather, st.weather.days.find((d) => d.day === 2).main);
  assert.equal(rows[1].day, 3);
  assert.equal(rows[1].offset, 1);
  assert.equal(rows[2].offset, 2);
  // 05:00 still belongs to the 00:00–06:00 weather block, so the live weather matches block 0.
  const live = weatherAt(st, st.clockMin);
  assert.equal(live.block, 0);
  assert.equal(st.weather.current, live.weather);
});

test('forecastCardRows: pure helper does not mutate forecast or weather', () => {
  const st = createInitialState(seed);
  st.clockMin = 360 + 23 * 60;
  stepMinute(st, seed);
  const before = JSON.stringify({ f: st.forecast, w: st.weather });
  forecastCardRows(st);
  assert.equal(JSON.stringify({ f: st.forecast, w: st.weather }), before);
  assert.equal(getForecast(st).length, 3);
  assert.equal(seasonForDay(2).id, 'early_dry');
});
