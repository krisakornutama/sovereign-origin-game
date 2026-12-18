// tests/rules.test.mjs — Rule Engine: 4 seed rules, dispatch actions, enable/disable, diversion

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import { advanceMinutes, setRelay, stepMinute } from '../src/simulation.js';
import {
  compareValue,
  diversionCapacityW,
  evaluateRules,
  getMetric,
  ruleConditionMet,
  ruleRemainingMin,
  setRuleEnabled,
} from '../src/rules.js';

const seed = await loadSeed();

function ruleById(state, id) {
  const r = state.rules.find((x) => x.id === id);
  assert.ok(r, `rule ${id} should exist`);
  return r;
}

test('rule-01 SHED_LOAD: SOC < 25 sheds AI_NODE (by rule), emits events + alert, fires once', () => {
  const state = createInitialState(seed);
  assert.equal(state.energy.relays.AI_NODE.on, false);
  setRelay(state, seed, 'AI_NODE', true, 'rule');
  assert.equal(state.energy.relays.AI_NODE.on, true);

  // SOC still healthy → rule idle
  evaluateRules(state, seed, []);
  assert.equal(state.energy.relays.AI_NODE.on, true);
  assert.equal(state.stats.ruleFires, 0);

  state.energy.battery.soc = 20;
  const events = [];
  evaluateRules(state, seed, events);

  assert.equal(state.energy.relays.AI_NODE.on, false);
  const relayEv = events.find((e) => e.type === 'relay' && e.key === 'AI_NODE' && e.by === 'rule');
  assert.ok(relayEv, 'relay event with by=rule expected');
  assert.equal(relayEv.on, false);
  const ruleEv = events.find((e) => e.type === 'rule' && e.ruleId === 'rule-01' && e.action === 'SHED_LOAD');
  assert.ok(ruleEv, 'rule event expected');
  assert.equal(ruleEv.target, 'AI_NODE');
  assert.ok(state.alerts.some((a) => a.event_key === 'RULE:rule-01' && a.source === 'rule' && a.severity === 'warn'));
  assert.equal(state.stats.ruleFires, 1);
  assert.ok(ruleById(state, 'rule-01').runtime.lastFiredClock === state.clockMin);

  // Already off → no duplicate rule fire
  const events2 = [];
  evaluateRules(state, seed, events2);
  assert.equal(events2.filter((e) => e.type === 'rule').length, 0);
  assert.equal(state.stats.ruleFires, 1);
});

test('rule-02 SET_RELAY: dry soil + SOC > 40 turns WATER_PUMP on for 30 min, then off', () => {
  const state = createInitialState(seed);
  const rule = ruleById(state, 'rule-02');
  assert.equal(state.energy.relays.WATER_PUMP.on, false);

  // Make one bed dry (< 35%); other beds are fine and SOC is 58% (> 40%)
  state.farm.plots[0].moisture = 20;
  const events = [];
  evaluateRules(state, seed, events);

  assert.equal(state.energy.relays.WATER_PUMP.on, true);
  assert.equal(rule.runtime.timedRelay, 'WATER_PUMP');
  assert.equal(rule.runtime.untilClock, state.clockMin + 30);
  assert.equal(ruleRemainingMin(state, rule), 30);
  assert.ok(events.some((e) => e.type === 'relay' && e.key === 'WATER_PUMP' && e.on === true && e.by === 'rule'));
  assert.ok(events.some((e) => e.type === 'rule' && e.ruleId === 'rule-02' && e.action === 'SET_RELAY'));
  assert.ok(state.alerts.some((a) => a.event_key === 'RULE:rule-02'));
  assert.equal(state.stats.ruleFires, 1);

  // Idempotent while the timed window is still open (no extra fire)
  evaluateRules(state, seed, []);
  assert.equal(state.stats.ruleFires, 1);
  assert.equal(rule.runtime.untilClock, state.clockMin + 30);

  // 30 minutes later the timed relay switches off; irrigation raised moisture above 35%
  const ev2 = advanceMinutes(state, seed, 30);
  assert.equal(state.energy.relays.WATER_PUMP.on, false);
  assert.equal(rule.runtime.untilClock, null);
  assert.equal(rule.runtime.timedRelay, null);
  assert.equal(ruleRemainingMin(state, rule), 0);
  assert.ok(ev2.some((e) => e.type === 'relay' && e.key === 'WATER_PUMP' && e.on === false && e.by === 'rule'));
  assert.ok(state.farm.plots[0].moisture > 35, `bed should be irrigated (now ${state.farm.plots[0].moisture.toFixed(1)}%)`);
  // didn't immediately re-arm
  assert.equal(state.stats.ruleFires, 1);
});

test('rule-02 does NOT fire when SOC is too low to spare the pump', () => {
  const state = createInitialState(seed);
  state.farm.plots[0].moisture = 20;
  state.energy.battery.soc = 30; // > 25 so rule-01 is quiet, but <= 40 so rule-02 blocks
  const events = [];
  evaluateRules(state, seed, events);
  assert.equal(state.energy.relays.WATER_PUMP.on, false);
  assert.equal(ruleConditionMet(state, ruleById(state, 'rule-02')), false);
  assert.equal(events.filter((e) => e.type === 'rule').length, 0);
});

test('rule-03 SEND_ALERT: freezer > 8°C latches RULE:rule-03, clears after cooling, re-fires later', () => {
  const state = createInitialState(seed);
  const rule = ruleById(state, 'rule-03');
  assert.equal(rule.runtime.alertLatched, false);

  state.freezer.tempC = 9.5;
  const ev = [];
  evaluateRules(state, seed, ev);
  const alert = state.alerts.find((a) => a.event_key === 'RULE:rule-03');
  assert.ok(alert, 'RULE:rule-03 alert expected');
  assert.equal(alert.severity, 'warn');
  assert.equal(alert.channel, 'TELEGRAM');
  assert.equal(alert.titleKey, 'alert.rule_alert');
  assert.equal(alert.titleParams.rule, 'rule-03');
  assert.equal(rule.runtime.alertLatched, true);
  assert.equal(state.stats.ruleFires, 1);

  // still hot → stays latched, no extra rule fire credit
  evaluateRules(state, seed, []);
  assert.equal(rule.runtime.alertLatched, true);
  assert.equal(state.stats.ruleFires, 1);

  // cooled back into the safe band → alert cleared, no new alert emitted
  state.freezer.tempC = 5;
  const evCool = [];
  evaluateRules(state, seed, evCool);
  assert.equal(rule.runtime.alertLatched, false);
  assert.equal(state.alertState['RULE:rule-03'].active, false);
  assert.equal(evCool.filter((e) => e.type === 'alert').length, 0);
  assert.equal(state.stats.ruleFires, 1);

  // hot again → fires again
  state.freezer.tempC = 9;
  advanceMinutes(state, seed, 1);
  state.freezer.tempC = 9.2;
  evaluateRules(state, seed, []);
  assert.equal(rule.runtime.alertLatched, true);
  assert.equal(state.stats.ruleFires, 2);
});

test('rule-04 ENABLE_DIVERSION_LOAD: disabled by default; when enabled + SOC > 95 diverts up to 600 W', () => {
  const state = createInitialState(seed);
  const rule = ruleById(state, 'rule-04');
  assert.equal(rule.enabled, false);
  state.energy.battery.soc = 97;
  evaluateRules(state, seed, []);
  assert.equal(rule.runtime.diverting, false);
  assert.equal(diversionCapacityW(state), 0);

  // Enable → next evaluation flips the diversion load on
  setRuleEnabled(state, 'rule-04', true);
  const ev = [];
  evaluateRules(state, seed, ev);
  assert.equal(rule.runtime.diverting, true);
  assert.equal(diversionCapacityW(state), 600);
  assert.ok(ev.some((e) => e.type === 'rule' && e.ruleId === 'rule-04' && e.action === 'ENABLE_DIVERSION_LOAD' && e.target === 'WATER_HEATER'));
  const alert = state.alerts.find((a) => a.event_key === 'RULE:rule-04');
  assert.ok(alert);
  assert.equal(alert.severity, 'info');
  assert.equal(alert.channel, 'DISCORD');

  // Disabling clears the runtime flag immediately
  setRuleEnabled(state, 'rule-04', false);
  assert.equal(rule.runtime.diverting, false);
  assert.equal(diversionCapacityW(state), 0);
});

test('rule-04 in the tick loop: full battery at noon actually diverts surplus power (diversionW in (0, 600])', () => {
  // Pick the first midday whose weather is not STORM, so PV comfortably exceeds the base load.
  let dayIdx = -1;
  for (let d = 0; d < 20; d++) {
    const probeD = createInitialState(seed, { clockMin: d * 1440 + 12 * 60 });
    if (probeD.weather.current !== 'STORM') {
      dayIdx = d;
      break;
    }
  }
  assert.ok(dayIdx >= 0, 'expected at least one non-storm midday within 20 days');

  const state = createInitialState(seed, { clockMin: dayIdx * 1440 + 12 * 60 });
  setRuleEnabled(state, 'rule-04', true);
  state.energy.battery.soc = 99.97;

  // minute 1: evaluateRules arms diversion; minute 2: stepEnergy routes surplus into the heater
  stepMinute(state, seed);
  assert.equal(ruleById(state, 'rule-04').runtime.diverting, true);
  stepMinute(state, seed);
  const div = state.energy.inverter.diversionW;
  assert.ok(div > 0, `expected diversionW > 0, got ${div}`);
  assert.ok(div <= 600, `diversionW must be capped at 600 W, got ${div}`);
  assert.ok(state.energy.inverter.surplusW > 0);
  assert.ok(Math.abs(state.energy.inverter.diversionW - Math.min(600, state.energy.inverter.surplusW)) < 1e-6);
  // while diverting, the battery is not over-charged past 100%
  assert.ok(state.energy.battery.soc <= 100);
});

test('setRuleEnabled(false) stops a running timed relay and clears rule runtime', () => {
  const state = createInitialState(seed);
  const rule = ruleById(state, 'rule-02');
  state.farm.plots[0].moisture = 20;
  evaluateRules(state, seed, []);
  assert.equal(state.energy.relays.WATER_PUMP.on, true);
  assert.notEqual(rule.runtime.untilClock, null);

  const ev = setRuleEnabled(state, rule.id, false);
  assert.equal(rule.enabled, false);
  assert.equal(state.energy.relays.WATER_PUMP.on, false);
  assert.equal(rule.runtime.untilClock, null);
  assert.equal(rule.runtime.timedRelay, null);
  assert.ok(ev.some((e) => e.type === 'relay' && e.key === 'WATER_PUMP' && e.on === false && e.by === 'rule'));

  // disabled rules are skipped entirely
  const ev2 = [];
  evaluateRules(state, seed, ev2);
  assert.equal(state.energy.relays.WATER_PUMP.on, false);
  assert.equal(ev2.filter((e) => e.type === 'rule').length, 0);

  // unknown rule id is a safe no-op
  assert.deepEqual(setRuleEnabled(state, 'rule-999', true), []);
});

test('metric helpers: soil moisture ignores fallow/dead plots, comparisons and OR join work', () => {
  const state = createInitialState(seed);
  state.farm.plots[0].moisture = 10;
  state.farm.plots[0].status = 'fallow';
  state.farm.plots[0].dead = true;
  assert.ok(getMetric(state, 'SOIL_MOISTURE') >= 49);

  assert.equal(compareValue(5, '<', 10), true);
  assert.equal(compareValue(10, '<', 10), false);
  assert.equal(compareValue(10, '<=', 10), true);
  assert.equal(compareValue(10, '>=', 10), true);
  assert.equal(compareValue('SUNNY', '==', 'SUNNY'), true);
  assert.equal(compareValue('SUNNY', '==', 'STORM'), false);
  assert.equal(compareValue('STORM', 'IN', ['STORM', 'HEAVY_RAIN']), true);
  assert.equal(Number.isNaN(getMetric(state, 'NOPE')), true);

  const custom = {
    id: 'x',
    enabled: true,
    join: 'OR',
    conditions: [
      { metric: 'BATT_SOC', op: '<', value: 5 },
      { metric: 'WEATHER', op: '==', value: state.weather.current },
    ],
    actions: [],
    runtime: {},
  };
  assert.equal(ruleConditionMet(state, custom), true);
  custom.join = 'AND';
  assert.equal(ruleConditionMet(state, custom), false);
});
