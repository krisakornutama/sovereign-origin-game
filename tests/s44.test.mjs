// tests/s44.test.mjs — S44: long-run verification fixes:
//   • crisis relay-restore no longer resurrects a relay that a rule/manual command has since superseded
//     (Day-70 storm outage used to switch WATER_PUMP ON 3h later with no owner → battery drain → starvation)
//   • battery_thermal trigger is reachable (37°C, field-driven) and copy matches
//   • balance-sim reports max battery temp, full crisis mix and milestone history
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInitialState } from '../src/state.js';
import { loadSeed } from '../src/seed.js';
import {
  clearRelayRestore,
  getCrisisEvent,
  resolveCrisis,
  startCrisis,
  stepEvents,
  triggerConditionMet,
} from '../src/events.js';
import { evaluateRules } from '../src/rules.js';
import { setRelay } from '../src/simulation.js';
import { setLang, t } from '../src/i18n.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const seed = await loadSeed();

function fresh(clockMin = 7) {
  const st = createInitialState(seed, { seedInt: 0x5739 });
  st.clockMin = clockMin;
  return st;
}

function shedWithPumpOn(st) {
  st.energy.relays.WATER_PUMP.on = true;
  st.energy.relays.LIGHTS.on = true;
  startCrisis(st, seed, 'storm_outage', []);
  const res = resolveCrisis(st, seed, 'shed');
  assert.equal(res.ok, true);
  assert.equal(st.energy.relays.WATER_PUMP.on, false, 'shed turns the pump off');
  assert.ok(st.crisis.effects.relayRestore.some((e) => e.key === 'WATER_PUMP' && e.on === true));
}

test('S44 relay restore: untouched storm-outage shed still restores WATER_PUMP after 180 min', () => {
  const st = fresh();
  shedWithPumpOn(st);
  st.clockMin += 179;
  stepEvents(st, seed, []);
  assert.equal(st.energy.relays.WATER_PUMP.on, false, 'not restored before 180 min');
  st.clockMin += 2;
  stepEvents(st, seed, []);
  assert.equal(st.energy.relays.WATER_PUMP.on, true, 'restored once the 180-min shed expires');
  assert.equal(st.crisis.effects.relayRestore.some((e) => e.key === 'WATER_PUMP'), false);
});

test('S44 relay restore: rule re-enabling the pump supersedes the pending restore (no resurrection)', () => {
  const st = fresh(7);
  shedWithPumpOn(st);
  for (const p of st.farm.plots) {
    p.dead = false;
    p.status = 'growing';
    p.moisture = 20;
  }
  st.energy.battery.soc = 80;
  // rule-02 fires: SOIL_MOISTURE < 35 AND BATT_SOC > 40 → WATER_PUMP ON (30 min)
  st.clockMin = 17;
  evaluateRules(st, seed, []);
  const r2 = st.rules.find((r) => r.id === 'rule-02');
  assert.equal(st.energy.relays.WATER_PUMP.on, true, 'rule-02 re-enables the pump');
  assert.equal(r2.runtime.untilClock, 47);
  assert.equal(st.crisis.effects.relayRestore.some((e) => e.key === 'WATER_PUMP'), false, 'pending restore cleared on rule ON');
  // soil is wet again; timed rule expires at 47 and turns the pump off
  for (const p of st.farm.plots) p.moisture = 60;
  st.clockMin = 48;
  evaluateRules(st, seed, []);
  assert.equal(st.energy.relays.WATER_PUMP.on, false, 'timed rule ends');
  assert.equal(r2.runtime.untilClock, null);
  // past the original 180-min shed window: the old restore must not switch the pump back on
  st.clockMin = 250;
  stepEvents(st, seed, []);
  assert.equal(st.energy.relays.WATER_PUMP.on, false, 'no resurrected pump load');
  assert.equal(st.crisis.effects.relayRestore.length, 0);
});

test('S44 relay restore: manual setRelay also cancels a pending restore for that relay', () => {
  const st = fresh();
  shedWithPumpOn(st);
  st.clockMin = 30;
  const r1 = setRelay(st, seed, 'WATER_PUMP', true, 'rule');
  assert.equal(r1.ok, true);
  assert.equal(st.crisis.effects.relayRestore.some((e) => e.key === 'WATER_PUMP'), false, 'manual ON clears restore');
  st.clockMin = 40;
  setRelay(st, seed, 'WATER_PUMP', false, 'rule');
  st.clockMin = 220;
  stepEvents(st, seed, []);
  assert.equal(st.energy.relays.WATER_PUMP.on, false);
  // LIGHTS is still untouched by other actors → its pending restore (previous ON) still works
  assert.equal(st.energy.relays.LIGHTS.on, true);
  assert.equal(clearRelayRestore(st, 'WATER_PUMP'), 0);
  assert.equal(clearRelayRestore(null, 'WATER_PUMP'), 0);
  assert.equal(clearRelayRestore(st, ''), 0);
});

test('S44 battery_thermal: threshold lowered to 37°C, field-driven, and copy matches', () => {
  const ev = getCrisisEvent('battery_thermal');
  assert.equal(ev.trigger.batteryTempAboveC, 37);
  const st = fresh();
  st.clockMin = 4 * 1440 + 13 * 60;
  st.weather.current = 'SUNNY';
  st.weather.tempC = 40;
  st.energy.battery.tempC = 36.9;
  assert.equal(triggerConditionMet(st, ev, st.clockMin), false, '36.9 < 37');
  st.energy.battery.tempC = 37;
  assert.equal(triggerConditionMet(st, ev, st.clockMin), true, '37.0 triggers');
  // uses the trigger field, not a hardcoded number
  const custom = { ...ev, trigger: { ...ev.trigger, batteryTempAboveC: 38.5 } };
  st.energy.battery.tempC = 38;
  assert.equal(triggerConditionMet(st, custom, st.clockMin), false);
  st.energy.battery.tempC = 38.6;
  assert.equal(triggerConditionMet(st, custom, st.clockMin), true);
  // minDay gate from S42 still applies
  const early = fresh();
  early.clockMin = 2 * 1440 + 13 * 60; // Day 3 13:00
  early.energy.battery.tempC = 40;
  assert.equal(triggerConditionMet(early, ev, early.clockMin), false);
  setLang('th');
  assert.match(t('crisis.battery_thermal.desc'), /37°C/);
  setLang('en');
  assert.match(t('crisis.battery_thermal.desc'), /37°C/);
  setLang('th');
});

test('S44 balance-sim JSON reports battery max temp, full crisis mix and milestone history', () => {
  const run = spawnSync(process.execPath, ['scripts/balance-sim.mjs', '--quick', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(run.status, 0, run.stderr || run.stdout);
  const out = JSON.parse(run.stdout);
  assert.equal(out.ok, true);
  assert.equal(out.results.length, 4);
  for (const r of out.results) {
    assert.equal(typeof r.maxBatteryC, 'number', `${r.strategy} maxBatteryC`);
    assert.ok(Number.isFinite(r.maxBatteryC) && r.maxBatteryC >= 5, `${r.strategy} maxBatteryC finite`);
    assert.equal(typeof r.crisisMix, 'object', `${r.strategy} crisisMix`);
    assert.ok(r.crisisMix && !Array.isArray(r.crisisMix));
    assert.ok(Array.isArray(r.milestoneHistory), `${r.strategy} milestoneHistory`);
  }
  const steward = out.results.find((r) => r.strategy === 'steward');
  assert.ok(steward.maxBatteryC >= 20, 'steward battery warms up during 10 quick days');
});
