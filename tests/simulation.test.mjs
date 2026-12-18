// tests/simulation.test.mjs — core physics & player actions (node:test, zero deps)

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import {
  stepMinute,
  advanceMinutes,
  toggleRelay,
  setRelay,
  setAiTier,
  harvestPlot,
  replantPlot,
  applyCompost,
  startCompostBatch,
  computeRunway,
} from '../src/simulation.js';
import { dayOf, hourOf } from '../src/util.js';

const seed = await loadSeed();

function finiteState(state) {
  const nums = [
    state.clockMin,
    state.energy.battery.soc,
    state.energy.battery.soh,
    state.energy.battery.tempC,
    state.energy.solarW,
    state.energy.mpptW,
    state.energy.netW,
    state.energy.inverter.loadW,
    state.freezer.tempC,
    state.food.kcalDry,
    state.food.kcalFresh,
    state.operator.hp,
    state.operator.stress,
    state.operator.focus,
    state.operator.stamina,
    state.ops.sysHealthPct,
    state.ops.uptimePct,
  ];
  for (const v of nums) assert.ok(Number.isFinite(v), `non-finite value: ${v}`);
  for (const p of state.farm.plots) {
    assert.ok(Number.isFinite(p.moisture) && p.moisture >= 0 && p.moisture <= 100);
    assert.ok(Number.isFinite(p.growth) && p.growth >= 0 && p.growth <= 100);
    assert.ok(Number.isFinite(p.health) && p.health >= 0 && p.health <= 100);
  }
  for (const h of state.energy.history) {
    assert.ok(Number.isFinite(h.soc) && Number.isFinite(h.solarW) && Number.isFinite(h.loadW));
  }
}

test('initial state: Day 1 06:00, 5 relays, 5 plots, 3-day forecast, 24h history', () => {
  const state = createInitialState(seed);
  assert.equal(state.clockMin, 360);
  assert.equal(dayOf(state.clockMin), 1);
  assert.equal(hourOf(state.clockMin), 6);
  assert.deepEqual(Object.keys(state.energy.relays).sort(), ['AI_NODE', 'CAMERAS', 'FREEZER', 'LIGHTS', 'WATER_PUMP']);
  assert.equal(state.farm.plots.length, 5);
  assert.equal(state.forecast.length, 3);
  assert.equal(state.energy.history.length, 145);
  assert.equal(state.rules.length, 4);
  assert.equal(state.status, 'playing');
  assert.ok(computeRunway(state) > 35 && computeRunway(state) < 50);
  finiteState(state);
});

test('one full day: no NaN, SOC bounded, freezer holds cold chain, history capped', () => {
  const state = createInitialState(seed);
  const events = advanceMinutes(state, seed, 1440);
  assert.ok(events.length > 0);
  finiteState(state);
  assert.equal(state.status, 'playing');
  assert.ok(state.energy.battery.soc >= 0 && state.energy.battery.soc <= 100);
  assert.ok(state.freezer.tempC > 2 && state.freezer.tempC < 8, `freezer drifted to ${state.freezer.tempC}`);
  assert.ok(state.energy.history.length <= seed.constants.sim.historySamples);
  assert.ok(state.stats.ticks === 1440);
  // midday solar was harvested at some point during the day
  const peakSolar = Math.max(...state.energy.history.map((h) => h.solarW));
  assert.ok(peakSolar > 1800, `peak solar too low: ${peakSolar}`);
  // backup ran at 03:00 on day 2
  assert.equal(state.ops.lastBackup.status, 'OK');
});

test('freezer OFF: temperature passes 12°C, fresh food spoils, critical alerts fire', () => {
  const state = createInitialState(seed);
  const fresh0 = state.food.kcalFresh;
  assert.equal(state.energy.relays.FREEZER.on, true);
  const res = toggleRelay(state, seed, 'FREEZER');
  assert.equal(res.ok, true);
  assert.equal(state.energy.relays.FREEZER.on, false);

  advanceMinutes(state, seed, 360); // 6 hours
  assert.ok(state.freezer.tempC > seed.constants.freezer.criticalC, `freezer only ${state.freezer.tempC}°C`);
  assert.ok(state.food.kcalFresh < fresh0, 'fresh kcal should decrease from spoilage + eating');
  assert.ok(state.stats.spoiledKcal > 0, 'spoilage should be recorded');
  assert.ok(state.food.spoilageRate > 0);
  const keys = state.alerts.map((a) => a.event_key);
  assert.ok(keys.includes('FREEZER_WARN'), 'FREEZER_WARN alert expected');
  assert.ok(keys.includes('FREEZER_CRIT'), 'FREEZER_CRIT alert expected');
  const rule3 = state.alerts.find((a) => a.event_key === 'RULE:rule-03');
  assert.ok(rule3, 'rule-03 alert expected when freezer > 8°C');
  finiteState(state);
});

test('relay guard: 2 game-min cooldown, 10 rapid attempts lock for 10 game-min', () => {
  const state = createInitialState(seed);
  const key = 'LIGHTS';
  assert.equal(state.energy.relays[key].on, true);

  const first = toggleRelay(state, seed, key);
  assert.equal(first.ok, true);
  assert.equal(state.energy.relays[key].on, false);

  const tooFast = toggleRelay(state, seed, key);
  assert.equal(tooFast.ok, false);
  assert.equal(tooFast.reason, 'cooldown');

  advanceMinutes(state, seed, seed.constants.relayGuard.gameMinIntervalMin);
  const second = toggleRelay(state, seed, key);
  assert.equal(second.ok, true);

  // spam while on cooldown → rapid-command lock
  let sawLock = false;
  for (let i = 0; i < 12; i++) {
    const r = toggleRelay(state, seed, key);
    if (!r.ok && r.reason === 'locked') {
      sawLock = true;
      break;
    }
  }
  assert.ok(sawLock, 'rapid attempts should trigger the lock');
  const lockedUntil = state.energy.relayGuard.lockedUntil[key];
  assert.ok(lockedUntil > state.clockMin, 'lock must be in the future');

  advanceMinutes(state, seed, 1);
  const whileLocked = toggleRelay(state, seed, key);
  assert.equal(whileLocked.ok, false);
  assert.equal(whileLocked.reason, 'locked');

  advanceMinutes(state, seed, seed.constants.relayGuard.gameLockDurationMin);
  const afterLock = toggleRelay(state, seed, key);
  assert.equal(afterLock.ok, true, 'relay should be usable again after the lock expires');
});

test('rule-driven relay changes bypass the manual anti-chatter guard', () => {
  const state = createInitialState(seed);
  const a = setRelay(state, seed, 'LIGHTS', false, 'rule');
  const b = setRelay(state, seed, 'LIGHTS', true, 'rule');
  const c = setRelay(state, seed, 'LIGHTS', false, 'rule');
  assert.equal(a.ok && b.ok && c.ok, true);
  assert.equal(state.energy.relayGuard.lastToggleClock.LIGHTS, undefined);
});

test('night drain triggers inverter blackout below 10% SOC; sunrise recovers at 12%', () => {
  // Start at Day 1 20:00 with all loads on so the 5 kWh battery drains overnight
  const state = createInitialState(seed, { clockMin: 20 * 60 });
  for (const key of ['WATER_PUMP', 'AI_NODE']) setRelay(state, seed, key, true, 'rule');
  assert.equal(state.energy.inverter.blackout, false);

  let blackoutAt = -1;
  for (let i = 0; i < 600; i++) {
    stepMinute(state, seed);
    if (state.energy.inverter.blackout) {
      blackoutAt = i;
      break;
    }
  }
  assert.ok(blackoutAt >= 0, 'expected a blackout while draining overnight');
  assert.ok(state.energy.battery.soc < seed.constants.blackoutSocPct);
  assert.equal(state.energy.inverter.online, false);
  assert.ok(state.stats.blackouts >= 1);
  assert.ok(state.alerts.some((a) => a.event_key === 'INVERTER_BLACKOUT'));
  // one tick later the shed is fully in effect: loads are dropped (drawW = 0)
  stepMinute(state, seed);
  assert.equal(state.energy.inverter.blackout, true);
  assert.equal(state.energy.inverter.loadW, 0);
  for (const r of Object.values(state.energy.relays)) assert.equal(r.drawW, 0);

  // wait for sunrise — PV charges the battery back to the 12% recovery threshold
  let recovered = false;
  for (let i = 0; i < 900; i++) {
    stepMinute(state, seed);
    if (!state.energy.inverter.blackout) {
      recovered = true;
      break;
    }
  }
  assert.ok(recovered, 'inverter should recover once SOC >= 12% from solar');
  assert.ok(state.energy.battery.soc >= seed.constants.blackoutRecoverySocPct);
  assert.equal(state.energy.inverter.online, true);
  finiteState(state);
});

test('AI tier selection changes AI_NODE wattage immediately and at tick time', () => {
  const state = createInitialState(seed);
  setRelay(state, seed, 'AI_NODE', true, 'rule');

  setAiTier(state, seed, '3B');
  assert.equal(state.energy.relays.AI_NODE.watts, 180);
  stepMinute(state, seed);
  assert.equal(state.energy.relays.AI_NODE.drawW, 180);
  assert.equal(state.ai.tier, '3B');

  setAiTier(state, seed, '14B');
  assert.equal(state.energy.relays.AI_NODE.watts, 280);
  stepMinute(state, seed);
  assert.equal(state.energy.relays.AI_NODE.drawW, 280);
  assert.equal(state.ai.vramGB, 7.6);
  assert.equal(state.ai.ramGB, 9.6);

  setAiTier(state, seed, '8B');
  assert.equal(state.energy.relays.AI_NODE.watts, 230);
  // unknown tier is ignored
  const before = state.ai.tier;
  setAiTier(state, seed, '999B');
  assert.equal(state.ai.tier, before);
});

test('farm loop: harvest → replant → compost batch → apply compost', () => {
  const state = createInitialState(seed);
  const plot = state.farm.plots[0];
  const fresh0 = state.food.kcalFresh;
  plot.growth = 100;
  plot.status = 'ready';

  harvestPlot(state, seed, plot.id);
  assert.equal(plot.status, 'fallow');
  assert.equal(state.stats.harvests, 1);
  assert.ok(state.stats.harvestedKcal > 1000);
  assert.ok(state.food.kcalFresh > fresh0, 'harvest adds fresh kcal');
  assert.ok(state.alerts.some((a) => a.titleKey === 'alert.harvest_ok'));

  replantPlot(state, seed, plot.id);
  assert.equal(plot.status, 'growing');
  assert.equal(plot.growth, 0);
  assert.equal(plot.dead, false);

  // compost: initial seed batch is mid-curing → applying must be refused with a toast
  const evNotReady = applyCompost(state, seed, state.farm.plots[1].id);
  assert.ok(evNotReady.some((e) => e.type === 'toast' && e.code === 'compost_not_ready'));

  // start a fresh batch once the seed batch is gone
  state.farm.compost.batch = null;
  state.farm.compost.wasteKg = 7;
  const evStart = startCompostBatch(state, seed);
  assert.ok(evStart.some((e) => e.type === 'alert'));
  assert.equal(state.farm.compost.batch.status, 'active');
  assert.ok(Math.abs(state.farm.compost.wasteKg - 2) < 1e-9);
  // busy → toast
  const evBusy = startCompostBatch(state, seed);
  assert.ok(evBusy.some((e) => e.type === 'toast' && e.code === 'compost_busy'));

  // force ready and apply
  state.farm.compost.batch.status = 'ready';
  const target = state.farm.plots[1];
  const n0 = target.n;
  const h0 = target.health;
  applyCompost(state, seed, target.id);
  assert.equal(state.farm.compost.batch, null);
  assert.ok(target.n > n0);
  assert.ok(target.health >= h0);
  assert.equal(state.stats.compostApplied, 1);
});

test('trade: buyFeed exchanges 3,200 kcal dry for 10 kg feed (and rejects when full/broke)', () => {
  const state = createInitialState(seed);
  const L = state.farm.livestock;
  L.feedKg = 10;
  const dry0 = state.food.kcalDry;
  // buyFeed is imported lazily to keep the import list above tidy
  return import('../src/simulation.js').then(({ buyFeed }) => {
    buyFeed(state, seed);
    assert.equal(L.feedKg, 20);
    assert.equal(state.food.kcalDry, dry0 - 3200);

    L.feedKg = L.feedMaxKg - 5;
    const ev = buyFeed(state, seed);
    assert.ok(ev.some((e) => e.type === 'toast' && e.code === 'feed_full'));

    L.feedKg = 10;
    state.food.kcalDry = 100;
    const ev2 = buyFeed(state, seed);
    assert.ok(ev2.some((e) => e.type === 'toast' && e.code === 'no_food_to_trade'));
  });
});

test('endless mode skips the Day-90 victory check', () => {
  const victoryDayStart = seed.constants.victoryDay * 1440;

  const a = createInitialState(seed, { clockMin: victoryDayStart - 1 });
  a.energy.battery.soc = 95;
  a.food.kcalDry = 200000;
  a.food.kcalFresh = 20000;
  assert.equal(a.endless, false);
  stepMinute(a, seed);
  assert.equal(a.status, 'victory');

  const b = createInitialState(seed, { clockMin: victoryDayStart - 1 });
  b.energy.battery.soc = 95;
  b.food.kcalDry = 200000;
  b.food.kcalFresh = 20000;
  b.endless = true;
  stepMinute(b, seed);
  assert.equal(b.status, 'playing');
  assert.equal(b.clockMin, victoryDayStart);
});

test('five days headless: status still playing (steady default load), no NaN', () => {
  const state = createInitialState(seed);
  for (let d = 0; d < 5; d++) advanceMinutes(state, seed, 1440);
  finiteState(state);
  assert.equal(state.clockMin, 360 + 5 * 1440);
  assert.equal(state.status, 'playing');
  assert.ok(state.energy.battery.soc > 30, `SOC after 5 days: ${state.energy.battery.soc}`);
  assert.ok(computeRunway(state) > 25, 'default stores should stay healthy for 5 days');
});
