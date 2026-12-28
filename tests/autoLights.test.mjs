// tests/autoLights.test.mjs — AUTO LIGHTS setting: LIGHTS relay on at night (18:00), off in the morning (06:00).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState, DEFAULT_SETTINGS } from '../src/state.js';
import { stepMinute, applyAutoLights, autoLightsWantOn } from '../src/simulation.js';

const seed = await loadSeed();
const clockAt = (day, h, m = 0) => (day - 1) * 1440 + h * 60 + m;

test('autoLights: night window is 18:00-06:00 (same daylight boundary as the CAM visuals)', () => {
  assert.equal(autoLightsWantOn(clockAt(1, 17, 59)), false);
  assert.equal(autoLightsWantOn(clockAt(1, 18, 0)), true);
  assert.equal(autoLightsWantOn(clockAt(1, 23, 30)), true);
  assert.equal(autoLightsWantOn(clockAt(2, 5, 59)), true);
  assert.equal(autoLightsWantOn(clockAt(2, 6, 0)), false);
});

test('autoLights: setting defaults off and hydrates as a boolean for old saves', () => {
  assert.equal(DEFAULT_SETTINGS.autoLights, false);
  const state = createInitialState(seed);
  assert.equal(state.settings.autoLights, false);
  const raw = JSON.parse(JSON.stringify(state));
  delete raw.settings.autoLights;
  assert.equal(hydrateState(raw, seed).settings.autoLights, false);
  raw.settings.autoLights = true;
  assert.equal(hydrateState(raw, seed).settings.autoLights, true);
});

test('autoLights: off (default) never touches the LIGHTS relay at the 18:00 boundary', () => {
  const state = createInitialState(seed, { clockMin: clockAt(1, 17, 59) });
  state.energy.relays.LIGHTS.on = false;
  stepMinute(state, seed);
  assert.equal(state.clockMin, clockAt(1, 18, 0));
  assert.equal(state.energy.relays.LIGHTS.on, false);
});

test('autoLights: on -> LIGHTS turns on at 18:00 (relay event by auto), stays on, turns off at 06:00', () => {
  const state = createInitialState(seed, { clockMin: clockAt(1, 17, 59) });
  state.settings.autoLights = true;
  state.energy.relays.LIGHTS.on = false;
  const ev = stepMinute(state, seed);
  assert.equal(state.clockMin, clockAt(1, 18, 0));
  assert.equal(state.energy.relays.LIGHTS.on, true);
  assert.ok(ev.some((e) => e.type === 'relay' && e.key === 'LIGHTS' && e.on === true && e.by === 'auto'), 'relay event by auto');
  // Next minute inside the night window: no repeated toggle.
  const toggles = state.stats.relayToggles;
  stepMinute(state, seed); // 18:01
  assert.equal(state.stats.relayToggles, toggles);
  assert.equal(state.energy.relays.LIGHTS.on, true);
  // Morning boundary 06:00 -> off; next minute stays off.
  state.clockMin = clockAt(2, 5, 59);
  stepMinute(state, seed);
  assert.equal(state.clockMin, clockAt(2, 6, 0));
  assert.equal(state.energy.relays.LIGHTS.on, false);
  const toggles2 = state.stats.relayToggles;
  stepMinute(state, seed); // 06:01
  assert.equal(state.energy.relays.LIGHTS.on, false);
  assert.equal(state.stats.relayToggles, toggles2);
});

test('autoLights: a manual toggle during the night is not overridden until the next boundary', () => {
  const state = createInitialState(seed, { clockMin: clockAt(1, 18, 0) });
  state.settings.autoLights = true;
  state.energy.relays.LIGHTS.on = true;
  assert.equal(applyAutoLights(state, seed, []).length, 0, 'already matching the night state');
  state.energy.relays.LIGHTS.on = false; // player turns the floodlight off by hand
  stepMinute(state, seed); // 18:01
  assert.equal(state.energy.relays.LIGHTS.on, false, 'no fight with the player mid-night');
});

test('autoLights: a fresh run at 06:00 (LIGHTS left on from the night) switches off on its first tick', () => {
  const state = createInitialState(seed);
  assert.equal(state.clockMin, clockAt(1, 6, 0));
  assert.equal(state.energy.relays.LIGHTS.on, true);
  state.settings.autoLights = true;
  const ev = stepMinute(state, seed); // 06:01 — no boundary crossed, first tick of the run
  assert.equal(state.energy.relays.LIGHTS.on, false);
  assert.ok(ev.some((e) => e.type === 'relay' && e.key === 'LIGHTS' && e.on === false && e.by === 'auto'), 'relay event by auto');
  const toggles = state.stats.relayToggles;
  stepMinute(state, seed); // 06:02 — stays off, no repeated toggle
  assert.equal(state.energy.relays.LIGHTS.on, false);
  assert.equal(state.stats.relayToggles, toggles);
});

test('autoLights: an ongoing run in daylight keeps a manual LIGHTS-on until the next boundary', () => {
  const state = createInitialState(seed);
  state.settings.autoLights = true;
  state.stats.ticks = 500; // not a fresh run
  state.clockMin = clockAt(3, 10, 0);
  state.energy.relays.LIGHTS.on = true; // player switched the floodlight on by hand
  stepMinute(state, seed); // 10:01
  assert.equal(state.energy.relays.LIGHTS.on, true);
});

test('autoLights: applyAutoLights acts at once (toggle on at night, off in daylight) and is a no-op when disabled', () => {
  const state = createInitialState(seed, { clockMin: clockAt(1, 20, 0) });
  state.energy.relays.LIGHTS.on = false;
  state.settings.autoLights = false;
  assert.equal(applyAutoLights(state, seed, []).length, 0);
  assert.equal(state.energy.relays.LIGHTS.on, false);
  state.settings.autoLights = true;
  const ev = applyAutoLights(state, seed, []);
  assert.equal(state.energy.relays.LIGHTS.on, true);
  assert.ok(ev.some((e) => e.type === 'relay' && e.key === 'LIGHTS' && e.on === true && e.by === 'auto'));
  state.clockMin = clockAt(2, 12, 0);
  applyAutoLights(state, seed, []);
  assert.equal(state.energy.relays.LIGHTS.on, false);
  // Already matching -> no event, no extra toggle counted.
  const toggles = state.stats.relayToggles;
  applyAutoLights(state, seed, []);
  assert.equal(state.stats.relayToggles, toggles);
});
