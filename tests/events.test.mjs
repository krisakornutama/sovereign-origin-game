// tests/events.test.mjs — Phase 2 crisis engine: triggers, queue cap, timeout fallback,
// service-crash fallback choices, impaired timers, hydration of new fields, i18n keys.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState } from '../src/state.js';
import {
  CRISIS_EVENTS,
  IMPLEMENTED_EVENTS,
  MAX_CRISIS_QUEUE,
  CRISIS_IMPAIRED_MULT,
  startCrisis,
  resolveCrisis,
  stepEvents,
  defaultCrisisState,
  choiceAvailability,
} from '../src/events.js';
import { stepMinute } from '../src/simulation.js';
import { t, setLang, hasKey } from '../src/i18n.js';

const seed = await loadSeed();

test('new game state carries a fresh crisis block and stats.crises = 0', () => {
  const state = createInitialState(seed);
  assert.deepEqual(state.crisis, defaultCrisisState());
  assert.equal(state.stats.crises, 0);
  assert.ok(Number.isFinite(state.energy.battery.tempC));
});

test('service crash: container goes DOWN, rollback needs Verified, manual repair is always available', () => {
  const state = createInitialState(seed);
  state.clockMin = 600;
  const events = [];
  const active = startCrisis(state, seed, 'service_crash', events);
  assert.ok(active);
  const target = active.meta.container;
  assert.ok(['API', 'DB'].includes(target));
  assert.equal(state.ops.containers[target].status, 'DOWN');
  assert.equal(state.crisis.active.id, 'service_crash');

  // Without Verified Backup, rollback is unavailable but manual repair is not blocked.
  assert.equal(state.ops.restoreDrill.verified, false);
  assert.equal(choiceAvailability(state, active, 'rollback').ok, false);
  assert.equal(choiceAvailability(state, active, 'manual').ok, true);
  const rejected = resolveCrisis(state, seed, 'rollback');
  assert.equal(rejected.ok, false);
  assert.equal(rejected.reason, 'not_verified');
  assert.ok(state.crisis.active, 'rejected choice must not clear the active crisis');

  const res = resolveCrisis(state, seed, 'manual');
  assert.equal(res.ok, true);
  assert.equal(res.choice, 'manual');
  assert.equal(state.crisis.active, null);
  assert.equal(state.crisis.log.length, 1);
  assert.equal(state.stats.crises, 1);
  // Container stays DOWN until the repair timer finishes.
  const restore = state.crisis.effects.containerRestore.find((e) => e.name === target);
  assert.ok(restore && restore.untilClock > state.clockMin);
  state.clockMin = restore.untilClock;
  stepEvents(state, seed, []);
  assert.equal(state.ops.containers[target].status, 'OK');

  // With Verified Backup the rollback choice restores immediately.
  state.ops.restoreDrill.verified = true;
  startCrisis(state, seed, 'service_crash', []);
  const target2 = state.crisis.active.meta.container;
  const rb = resolveCrisis(state, seed, 'rollback');
  assert.equal(rb.ok, true);
  assert.equal(state.ops.containers[target2].status, 'OK');
  assert.equal(state.crisis.active, null);
});

test('service crash: default fallback on timeout always resolves (no lock)', () => {
  const state = createInitialState(seed);
  state.clockMin = 1000;
  startCrisis(state, seed, 'service_crash', []);
  state.clockMin = state.crisis.active.deadlineClock;
  stepEvents(state, seed, []);
  assert.equal(state.crisis.active, null);
  assert.equal(state.crisis.log[0].timeout, true);
  assert.equal(state.crisis.log[0].choice, 'manual');
  assert.ok(state.crisis.effects.containerRestore.length === 1);
});

test('impaired operator (stress > 70 or sleep debt > 4h) makes repair timers 40% longer', () => {
  const state = createInitialState(seed);
  state.clockMin = 900;
  state.operator.stress = 85;
  startCrisis(state, seed, 'service_crash', []);
  const res = resolveCrisis(state, seed, 'restart');
  assert.equal(res.ok, true);
  const restore = state.crisis.effects.containerRestore[0];
  assert.equal(restore.untilClock - 900, Math.round(45 * CRISIS_IMPAIRED_MULT));

  const calm = createInitialState(seed);
  calm.clockMin = 900;
  calm.operator.stress = 20;
  calm.operator.sleepDebtH = 1;
  startCrisis(calm, seed, 'service_crash', []);
  resolveCrisis(calm, seed, 'restart');
  assert.equal(calm.crisis.effects.containerRestore[0].untilClock - 900, 45);
});

test('storm outage and battery thermal choices apply real relay / throttle / cooling effects', () => {
  const state = createInitialState(seed);
  state.clockMin = 1200;
  state.energy.relays.LIGHTS.on = true;
  state.energy.relays.AI_NODE.on = true;
  startCrisis(state, seed, 'storm_outage', []);
  let res = resolveCrisis(state, seed, 'shed');
  assert.equal(res.ok, true);
  assert.equal(state.energy.relays.LIGHTS.on, false);
  assert.equal(state.energy.relays.AI_NODE.on, false);
  assert.equal(state.energy.relays.FREEZER.on, true, 'freezer must stay on when shedding');
  // Timed relays come back after 180 min.
  state.clockMin += 180;
  stepEvents(state, seed, []);
  assert.equal(state.energy.relays.LIGHTS.on, true);
  assert.equal(state.energy.relays.AI_NODE.on, true);

  state.clockMin = 2000;
  startCrisis(state, seed, 'battery_thermal', []);
  const tempBefore = state.energy.battery.tempC;
  res = resolveCrisis(state, seed, 'shade');
  assert.equal(res.ok, true);
  assert.ok(state.crisis.effects.chargeThrottleUntil > state.clockMin);
  assert.ok(state.energy.battery.tempC <= tempBefore);

  state.clockMin = 3000;
  startCrisis(state, seed, 'thermal_spike', []);
  res = resolveCrisis(state, seed, 'cool');
  assert.equal(res.ok, true);
  assert.ok(state.crisis.effects.coolBoostUntil > state.clockMin);
});

test('stepEvents: queue is capped and no more than one incident is active at a time', () => {
  const state = createInitialState(seed);
  state.clockMin = 0;
  state.weather.current = 'STORM';
  state.energy.battery.tempC = 46;
  state.weather.tempC = 38;
  state.energy.inverter.blackout = false;
  let sawActive = false;
  for (let h = 0; h < 400; h++) {
    state.clockMin = h * 60;
    stepEvents(state, seed, []);
    assert.ok(state.crisis.queue.length <= MAX_CRISIS_QUEUE, `queue exceeded cap at hour ${h}`);
    if (state.crisis.active) sawActive = true;
    // resolve whatever is active so the queue keeps moving
    if (state.crisis.active) {
      const r = resolveCrisis(state, seed, state.crisis.active.defaultChoice, { timeout: true });
      assert.equal(r.ok, true);
    }
  }
  assert.ok(sawActive, 'crises should trigger under storm/heat conditions');
  assert.ok(state.crisis.log.length > 0);
  for (const entry of state.crisis.log) {
    assert.ok(IMPLEMENTED_EVENTS.has(entry.event));
  }
});

test('stepMinute runs crises deterministically without NaN (10-day headless run)', () => {
  const a = createInitialState(seed, { seedInt: 4242 });
  const b = createInitialState(seed, { seedInt: 4242 });
  for (let i = 0; i < 10 * 1440; i++) {
    stepMinute(a, seed);
    if (a.status !== 'playing') break;
  }
  for (let i = 0; i < 10 * 1440; i++) {
    stepMinute(b, seed);
    if (b.status !== 'playing') break;
  }
  assert.equal(a.clockMin, b.clockMin);
  assert.equal(a.crisis.log.length, b.crisis.log.length, 'crisis scheduling must be deterministic');
  assert.equal(a.stats.crises, b.stats.crises);
  assert.ok(Number.isFinite(a.energy.battery.tempC));
  assert.ok(Array.isArray(a.crisis.log));
  for (const entry of a.crisis.log) {
    assert.ok(IMPLEMENTED_EVENTS.has(entry.event), `unexpected event ${entry.event}`);
    assert.ok(Number.isFinite(entry.resolvedClock));
  }
  assert.ok(a.crisis.queue.length <= MAX_CRISIS_QUEUE);
});

test('hydrateState fills Phase 2 crisis fields and battery temp for old saves', () => {
  const state = createInitialState(seed);
  const raw = JSON.parse(JSON.stringify(state));
  delete raw.crisis;
  delete raw.energy.battery.tempC;
  delete raw.stats.crises;
  const hydrated = hydrateState(raw, seed);
  assert.ok(hydrated.crisis);
  assert.equal(hydrated.crisis.active, null);
  assert.deepEqual(hydrated.crisis.queue, []);
  assert.deepEqual(hydrated.crisis.effects.relayRestore, []);
  assert.equal(hydrated.energy.battery.tempC, 28.5);
  assert.equal(hydrated.stats.crises ?? 0, 0);

  // Corrupted / oversized queue and effects are repaired.
  const raw2 = JSON.parse(JSON.stringify(state));
  raw2.crisis.queue = [{ id: 'storm_outage' }, { id: 'thermal_spike' }, { id: 'service_crash' }, { id: 'bogus' }];
  raw2.crisis.effects = null;
  raw2.crisis.active = { id: 'not_real' };
  const h2 = hydrateState(raw2, seed);
  assert.equal(h2.crisis.queue.length, MAX_CRISIS_QUEUE);
  assert.equal(h2.crisis.active, null);
  assert.ok(Array.isArray(h2.crisis.effects.relayRestore));
  assert.equal(h2.crisis.effects.chargeThrottleUntil, 0);
});

test('every implemented crisis event has TH/EN name, description and choice labels', () => {
  for (const id of IMPLEMENTED_EVENTS) {
    assert.ok(hasKey(`crisis.${id}.name`), `crisis.${id}.name`);
    assert.ok(hasKey(`crisis.${id}.desc`), `crisis.${id}.desc`);
    const ev = CRISIS_EVENTS.find((e) => e.id === id);
    for (const c of ev.choices) {
      const k = `crisis.${id}.choice.${c.id}`;
      assert.ok(hasKey(k), k);
      setLang('th');
      const th = t(k);
      setLang('en');
      const en = t(k);
      assert.ok(th && en && th !== k && en !== k);
      assert.notEqual(th, en, `${k} should be translated (TH != EN)`);
    }
  }
  setLang('th');
  assert.ok(hasKey('alert.crisis_start'));
  assert.ok(hasKey('alert.crisis_timeout'));
  assert.ok(hasKey('war.matrix.needVerified'));
  assert.ok(hasKey('life.impaired'));
});
