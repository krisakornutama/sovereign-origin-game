// tests/ruleEditor.test.mjs — Phase 3 Rule Editor: capacity, add/remove, validation, preview oscillation

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import { setRelay } from '../src/simulation.js';
import {
  addRule,
  normalizeCustomSpec,
  removeRule,
  ruleCapacity,
  NUMERIC_METRICS,
  RULE_OPS,
  RULE_RELAY_TARGETS,
  RULE_ACTION_TYPES,
} from '../src/rules.js';
import { previewRule } from '../src/rulePreview.js';
import { ruleLabelForId, setLang } from '../src/i18n.js';

const seed = await loadSeed();

const simpleSpec = () => ({
  name: 'Shed lights',
  join: 'AND',
  conditions: [{ metric: 'BATT_SOC', op: '<', value: 30 }],
  action: { type: 'SHED_LOAD', target: 'LIGHTS' },
});

test('rule editor: capacity grows 4 → 8 → 12 with SOLAR & IOT level (starts at 8 for lv3)', () => {
  const state = createInitialState(seed);
  assert.equal(ruleCapacity(state), 8);
  state.operator.skills.solar.lv = 2;
  assert.equal(ruleCapacity(state), 4);
  state.operator.skills.solar.lv = 6;
  assert.equal(ruleCapacity(state), 12);
  assert.deepEqual(NUMERIC_METRICS.length, 6);
  assert.ok(RULE_OPS.includes('<='));
  assert.ok(RULE_RELAY_TARGETS.includes('AI_NODE'));
  assert.ok(RULE_ACTION_TYPES.includes('SEND_ALERT'));
});

test('rule editor: add custom rule (id rule-custom-N, custom=true) and remove it', () => {
  const state = createInitialState(seed);
  const before = state.rules.length;
  const res = addRule(state, simpleSpec());
  assert.equal(res.ok, true);
  assert.equal(res.rule.id, 'rule-custom-1');
  assert.equal(res.rule.custom, true);
  assert.equal(res.rule.enabled, true);
  assert.deepEqual(res.rule.name, { th: 'Shed lights', en: 'Shed lights' });
  assert.equal(state.rules.length, before + 1);

  // Localized label resolves to the custom TH/EN name rather than the raw id
  setLang('en');
  assert.equal(ruleLabelForId('rule-custom-1', state), 'Shed lights');
  setLang('th');
  assert.equal(ruleLabelForId('rule-custom-1', state), 'Shed lights');

  const del = removeRule(state, 'rule-custom-1');
  assert.equal(del.ok, true);
  assert.equal(state.rules.length, before);
  // Seed rules cannot be deleted, only toggled off
  const seedDel = removeRule(state, 'rule-01');
  assert.equal(seedDel.ok, false);
  assert.equal(seedDel.reason, 'not_custom');
});

test('rule editor: validation rejects bad specs and enforces capacity', () => {
  const state = createInitialState(seed);
  assert.equal(normalizeCustomSpec(state, null).reason, 'bad_spec');
  assert.equal(normalizeCustomSpec(state, { conditions: [], action: { type: 'SHED_LOAD', target: 'LIGHTS' } }).reason, 'bad_condition');
  assert.equal(normalizeCustomSpec(state, { conditions: [{ metric: 'NOPE', op: '<', value: 1 }], action: { type: 'SHED_LOAD', target: 'LIGHTS' } }).reason, 'bad_metric');
  assert.equal(normalizeCustomSpec(state, { conditions: [{ metric: 'BATT_SOC', op: '!=', value: 1 }], action: { type: 'SHED_LOAD', target: 'LIGHTS' } }).reason, 'bad_op');
  assert.equal(normalizeCustomSpec(state, { conditions: [{ metric: 'BATT_SOC', op: '<', value: 'x' }], action: { type: 'SHED_LOAD', target: 'LIGHTS' } }).reason, 'bad_value');
  assert.equal(normalizeCustomSpec(state, { conditions: [{ metric: 'BATT_SOC', op: '<', value: 30 }], action: { type: 'BOOM' } }).reason, 'bad_action');
  assert.equal(normalizeCustomSpec(state, { conditions: [{ metric: 'BATT_SOC', op: '<', value: 30 }], action: { type: 'SHED_LOAD', target: 'TOASTER' } }).reason, 'bad_target');
  assert.equal(normalizeCustomSpec(state, { conditions: [{ metric: 'BATT_SOC', op: '<', value: 30 }], action: { type: 'SET_RELAY', target: 'LIGHTS', durationMin: 0 } }).reason, 'bad_duration');
  assert.equal(normalizeCustomSpec(state, { conditions: [{ metric: 'BATT_SOC', op: '<', value: 30 }], action: { type: 'ENABLE_DIVERSION_LOAD', maxW: 9999 } }).reason, 'bad_maxw');

  // Two conditions with OR + SET_RELAY + SEND_ALERT shapes
  const two = normalizeCustomSpec(state, {
    name: { th: 'สองเงื่อนไข', en: 'Two conditions' },
    join: 'OR',
    conditions: [
      { metric: 'BATT_SOC', op: '<', value: 35 },
      { metric: 'SOIL_MOISTURE', op: '>', value: 85 },
    ],
    action: { type: 'SET_RELAY', target: 'WATER_PUMP', durationMin: 15 },
  });
  assert.equal(two.ok, true);
  assert.equal(two.rule.join, 'OR');
  assert.equal(two.rule.conditions.length, 2);
  assert.deepEqual(two.rule.actions[0], { type: 'SET_RELAY', target: 'WATER_PUMP', value: 'ON', durationMin: 15 });

  // Fill to capacity (8 at lv3) then expect slots_full
  state.operator.skills.solar.lv = 2; // cap 4
  state.rules = state.rules.slice(0, 0);
  for (let i = 0; i < 4; i++) assert.equal(addRule(state, simpleSpec()).ok, true);
  assert.equal(addRule(state, simpleSpec()).reason, 'slots_full');
});

test('rule editor preview: runs 180 min on a cloned state and leaves the live state untouched', () => {
  const state = createInitialState(seed);
  const snapshot = JSON.stringify(state);
  const res = previewRule(state, seed, simpleSpec());
  assert.equal(res.ok, true);
  assert.equal(res.minutes, 180);
  assert.equal(res.oscillation, false);
  assert.ok(res.toggles && typeof res.toggles.LIGHTS === 'number');
  assert.equal(JSON.stringify(state), snapshot, 'live state must not change');
});

test('rule editor preview: detects oscillation from a relay flapping rule without adding it', () => {
  const state = createInitialState(seed);
  // Always-true condition, SET_RELAY LIGHTS ON for 1 minute → relay toggles every minute.
  const spec = {
    name: 'Flapper',
    join: 'AND',
    conditions: [{ metric: 'BATT_SOC', op: '>=', value: 0 }],
    action: { type: 'SET_RELAY', target: 'LIGHTS', durationMin: 1 },
  };
  setRelay(state, seed, 'LIGHTS', false, 'test');
  const res = previewRule(state, seed, spec, 60);
  assert.equal(res.ok, true);
  assert.equal(res.oscillation, true, 'runaway rule must be flagged as oscillation');
  assert.ok(res.fires >= 8 || res.toggles.LIGHTS >= 4, `expected >=8 fires or >=4 toggles, got ${res.fires}/${res.toggles.LIGHTS}`);
  assert.equal(state.rules.some((r) => r.name && (r.name.en === 'Flapper' || r.name.th === 'Flapper')), false);
});
