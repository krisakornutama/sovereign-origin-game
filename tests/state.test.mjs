// tests/state.test.mjs — state factory, save hydration, localStorage wrapper, i18n helpers

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import {
  SAVE_KEY,
  SAVE_VERSION,
  createInitialState,
  hydrateState,
  summarizeRun,
} from '../src/state.js';
import { clearSave, loadRaw, saveState } from '../src/store.js';
import {
  alertText,
  getLang,
  hasKey,
  plotName,
  ruleName,
  setLang,
  t,
  targetLabel,
} from '../src/i18n.js';
import { stepMinute } from '../src/simulation.js';

const seed = await loadSeed();

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

test('createInitialState: sensible Day 1 06:00 defaults from the seed snapshot', () => {
  const state = createInitialState(seed);
  assert.equal(state.clockMin, 360);
  assert.equal(state.meta.saveVersion, SAVE_VERSION);
  assert.equal(state.meta.seedRef, seed.meta.sourceRef);
  assert.equal(state.settings.lang, 'th');
  assert.equal(state.settings.speed, 1);
  assert.equal(state.status, 'playing');
  assert.equal(state.endless, false);
  assert.equal(state.defeatReason, null);

  assert.equal(Object.keys(state.energy.relays).length, 5);
  assert.deepEqual(
    Object.keys(state.energy.relays).sort(),
    ['AI_NODE', 'CAMERAS', 'FREEZER', 'LIGHTS', 'WATER_PUMP']
  );
  assert.equal(state.energy.relays.FREEZER.on, true);
  assert.equal(state.energy.relays.WATER_PUMP.on, false);
  assert.equal(state.energy.relays.AI_NODE.on, false);
  assert.equal(state.energy.relays.CAMERAS.on, true);
  assert.equal(state.energy.relays.LIGHTS.on, true);
  assert.equal(state.energy.relays.AI_NODE.nominalWatts, 280);

  assert.equal(state.energy.battery.soc, 58);
  assert.equal(state.energy.battery.capacityKWh, seed.constants.energyCapacityKwh);
  assert.equal(state.energy.inverter.ratingKw, seed.constants.inverterRatingKw);
  assert.equal(state.energy.history.length, seed.constants.sim.historySamples);
  assert.equal(state.forecast.length, 3);
  assert.equal(state.forecast[0].offset, 1);
  for (const f of state.forecast) {
    assert.ok(['SUNNY', 'CLOUDY', 'HEAVY_RAIN', 'STORM'].includes(f.weather));
    assert.ok(Number.isFinite(f.hiC) && Number.isFinite(f.loC));
  }

  assert.equal(state.rules.length, 4);
  assert.deepEqual(
    state.rules.map((r) => r.id),
    ['rule-01', 'rule-02', 'rule-03', 'rule-04']
  );
  assert.equal(state.rules.find((r) => r.id === 'rule-04').enabled, false);

  assert.equal(state.farm.plots.length, seed.farmPlots.length);
  assert.equal(state.farm.plots.length, 5);
  assert.ok(state.farm.plots.every((p) => p.id && p.moisture > 0 && p.health > 0));
  assert.equal(state.farm.livestock.quantity, 12);
  assert.equal(state.farm.compost.wasteKg, 7);
  assert.ok(state.farm.compost.batch, 'seed compost batch exists');
  assert.equal(state.food.dailyBurnKcal, seed.constants.dailyBurnKcal);

  assert.equal(state.ai.tier, '8B');
  assert.equal(state.ai.vramGB, 4.8);
  assert.equal(state.operator.hp, 84);
  assert.equal(state.operator.maxHp, 100);
  assert.equal(state.ops.autoRecovery, 'ACTIVE');
  assert.equal(state.ops.containers.API.status, 'OK');
  assert.deepEqual(state.alerts, []);
  assert.deepEqual(state.alertState, {});

  const runway = (state.food.kcalDry + state.food.kcalFresh * (1 - state.food.spoilageRate)) / state.food.dailyBurnKcal;
  assert.ok(runway > 35 && runway < 50, `initial runway ${runway}`);
  for (const h of state.energy.history) {
    assert.ok(Number.isFinite(h.soc) && Number.isFinite(h.solarW) && Number.isFinite(h.loadW));
  }
});

test('createInitialState: opts (clockMin / seedInt) are respected and deterministic', () => {
  const a = createInitialState(seed, { clockMin: 12 * 60, seedInt: 12345 });
  const b = createInitialState(seed, { clockMin: 12 * 60, seedInt: 12345 });
  assert.equal(a.clockMin, 720);
  assert.equal(a.meta.worldSeed, 12345);
  assert.deepEqual(a.energy.history, b.energy.history);
  assert.deepEqual(a.forecast, b.forecast);
  assert.equal(a.weather.current, b.weather.current);

  // simulation is deterministic for the same seed and actions
  const c = createInitialState(seed, { seedInt: 777 });
  const d = createInitialState(seed, { seedInt: 777 });
  for (let i = 0; i < 180; i++) {
    stepMinute(c, seed);
    stepMinute(d, seed);
  }
  assert.equal(c.energy.battery.soc, d.energy.battery.soc);
  assert.equal(c.freezer.tempC, d.freezer.tempC);
  assert.equal(c.energy.solarW, d.energy.solarW);
});

test('hydrateState: JSON round-trip preserves state and the clone keeps simulating', () => {
  const state = createInitialState(seed);
  state.settings.lang = 'en';
  state.settings.muted = true;
  for (let i = 0; i < 90; i++) stepMinute(state, seed);

  const raw = JSON.parse(JSON.stringify(state));
  const clone = hydrateState(raw, seed);
  assert.ok(clone);
  assert.equal(JSON.stringify(clone), JSON.stringify(state));
  assert.equal(clone.clockMin, 450);
  assert.equal(clone.settings.lang, 'en');
  assert.equal(clone.rules.length, 4);

  // clone continues from the saved clock without errors
  stepMinute(clone, seed);
  assert.equal(clone.clockMin, 451);
  assert.ok(Number.isFinite(clone.energy.battery.soc));
});

test('hydrateState: rejects missing/incompatible saves', () => {
  assert.equal(hydrateState(null, seed), null);
  assert.equal(hydrateState(undefined, seed), null);
  assert.equal(hydrateState('nope', seed), null);
  assert.equal(hydrateState(42, seed), null);
  assert.equal(hydrateState({}, seed), null);

  const good = JSON.parse(JSON.stringify(createInitialState(seed)));
  const badVersion = JSON.parse(JSON.stringify(good));
  badVersion.meta.saveVersion = SAVE_VERSION + 1;
  assert.equal(hydrateState(badVersion, seed), null);

  const noFarm = JSON.parse(JSON.stringify(good));
  delete noFarm.farm;
  assert.equal(hydrateState(noFarm, seed), null);

  const badClock = JSON.parse(JSON.stringify(good));
  badClock.clockMin = '360';
  assert.equal(hydrateState(badClock, seed), null);

  const badRules = JSON.parse(JSON.stringify(good));
  badRules.rules = {};
  assert.equal(hydrateState(badRules, seed), null);
});

test('hydrateState: repairs optional fields and invalid settings', () => {
  const raw = JSON.parse(JSON.stringify(createInitialState(seed)));
  delete raw.alerts;
  delete raw.alertState;
  delete raw.stats;
  delete raw.ai.queue;
  raw.settings.speed = 99;
  raw.settings.lang = 'fr';
  const fixed = hydrateState(raw, seed);
  assert.ok(fixed);
  assert.deepEqual(fixed.alerts, []);
  assert.deepEqual(fixed.alertState, {});
  assert.deepEqual(fixed.stats, { crisesHandled: 0 }); // S42: hydrateState fills the new stat
  assert.deepEqual(fixed.ai.queue, []);
  assert.equal(fixed.settings.speed, 1);
  assert.equal(fixed.settings.lang, 'th');
});

test('store: saveState / loadRaw / clearSave with injectable storage', () => {
  const storage = fakeStorage();
  const state = createInitialState(seed);
  assert.equal(state.meta.savedAt, null);

  assert.equal(saveState(state, storage), true);
  assert.ok(typeof state.meta.savedAt === 'number' && state.meta.savedAt > 0);
  assert.ok(storage.map.has(SAVE_KEY));

  const loaded = loadRaw(storage);
  assert.ok(loaded);
  assert.equal(loaded.clockMin, 360);
  assert.equal(loaded.meta.saveVersion, SAVE_VERSION);
  const hydrated = hydrateState(loaded, seed);
  assert.ok(hydrated);
  assert.equal(hydrated.farm.plots.length, 5);

  // corrupt JSON → null (does not throw)
  storage.map.set(SAVE_KEY, '{not json');
  assert.equal(loadRaw(storage), null);

  clearSave(storage);
  assert.equal(loadRaw(storage), null);

  // broken storage backends are tolerated
  const throwing = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('quota');
    },
    removeItem() {
      throw new Error('denied');
    },
  };
  assert.equal(saveState(createInitialState(seed), throwing), false);
  assert.equal(loadRaw(throwing), null);
  assert.doesNotThrow(() => clearSave(throwing));
});

test('summarizeRun: day, runway, counters and spoilage share', () => {
  const state = createInitialState(seed);
  const s0 = summarizeRun(state);
  assert.equal(s0.day, 1);
  const runway0 = (state.food.kcalDry + state.food.kcalFresh) / state.food.dailyBurnKcal;
  assert.equal(s0.runwayDays, Math.round(runway0 * 10) / 10);
  assert.equal(s0.harvests, 0);
  assert.equal(s0.ruleFires, 0);
  assert.equal(s0.alertsSent, 0);
  assert.equal(s0.spoilagePct, 0);

  state.clockMin = 3 * 1440 + 300; // Day 4 05:00
  state.stats.harvests = 4;
  state.stats.ruleFires = 9;
  state.stats.alertsSent = 17;
  state.stats.spoiledKcal = 1000;
  state.food.kcalDry = 2000;
  state.food.kcalFresh = 1000;
  state.food.spoilageRate = 0;
  const s1 = summarizeRun(state);
  assert.equal(s1.day, 4);
  assert.equal(s1.runwayDays, 1.4); // 3000 / 2200 = 1.36 → 1.4
  assert.equal(s1.harvests, 4);
  assert.equal(s1.ruleFires, 9);
  assert.equal(s1.alertsSent, 17);
  assert.equal(s1.spoilagePct, 25); // 1000 / (1000 + 3000)
});

test('i18n: TH is default, EN toggles, interpolation and alert text resolve', () => {
  setLang('th');
  assert.equal(getLang(), 'th');
  const thHint = t('tab.command.hint');
  assert.ok(thHint.length > 0 && thHint !== 'tab.command.hint');

  assert.equal(hasKey('tab.command.hint'), true);
  assert.equal(hasKey('definitely.not.a.key'), false);
  assert.equal(t('definitely.not.a.key'), 'definitely.not.a.key');

  // interpolation in both languages
  const thTimed = t('energy.rules.timedLeft', { m: 30 });
  assert.ok(thTimed.includes('30'), thTimed);

  setLang('en');
  assert.equal(getLang(), 'en');
  const enHint = t('tab.command.hint');
  assert.notEqual(enHint, thHint);
  assert.equal(enHint, 'Command center');
  const enTimed = t('energy.rules.timedLeft', { m: 30 });
  assert.ok(enTimed.includes('30') && enTimed !== thTimed, enTimed);
  assert.equal(t('cmd.forecast.inDays', { n: 2 }), '+2D');

  // rule name + target label follow the language
  assert.equal(ruleName('rule-01'), 'Shed AI Node on low battery');
  assert.equal(targetLabel('WATER_PUMP'), t('energy.relay.WATER_PUMP'));
  assert.equal(targetLabel('WATER_HEATER'), t('target.WATER_HEATER'));

  // rule_fired alert text uses rule name, action label, target and duration
  const fired = alertText(
    {
      event_key: 'RULE:rule-02',
      titleKey: 'alert.rule_fired',
      titleParams: { rule: 'rule-02', action: 'SET_RELAY', target: 'WATER_PUMP', value: 30 },
    },
    null
  );
  assert.ok(fired.includes(ruleName('rule-02')), fired);
  assert.ok(fired.includes(targetLabel('WATER_PUMP')), fired);
  assert.ok(fired.includes('30'), fired);

  // rule_alert (freezer) includes the metric and value
  const ruleAlert = alertText(
    {
      event_key: 'RULE:rule-03',
      titleKey: 'alert.rule_alert',
      titleParams: { rule: 'rule-03', metric: 'FREEZER_TEMP', value: 9.5 },
    },
    null
  );
  assert.ok(ruleAlert.includes(ruleName('rule-03')), ruleAlert);
  assert.ok(ruleAlert.includes('9.5'), ruleAlert);

  // plot-parametrised alert resolves the plot name and formatted kcal
  const state = createInitialState(seed);
  const plot = state.farm.plots[0];
  const harvest = alertText(
    { event_key: 'ALERT_HARVEST_OK', titleKey: 'alert.harvest_ok', titleParams: { plot: plot.id, kcal: 12345 } },
    state
  );
  assert.ok(harvest.includes(plotName(plot.id, state)), harvest);
  assert.ok(harvest.includes('12,345'), harvest);

  // unknown titleKey falls back to the event key
  assert.equal(alertText({ event_key: 'MADE_UP', titleKey: 'nope.nope' }, state), 'MADE_UP');
  assert.equal(alertText(null, state), '');

  setLang('th');
  assert.equal(getLang(), 'th');
});
