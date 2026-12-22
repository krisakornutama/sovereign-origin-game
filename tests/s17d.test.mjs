// tests/s17d.test.mjs — S17d rule preset library: every preset is plain data that passes the existing
// normalizeCustomSpec() path, is opt-in, shares the 4→8→12 slot capacity with custom rules, cannot be
// added twice, can be toggled/deleted like a custom rule, and actually works in the rule engine.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import { setLang, t, tIn, hasKey } from '../src/i18n.js';
import {
  RULE_PRESETS,
  presetById,
  presetRuleSpec,
  hasPresetRule,
  addPresetRule,
  normalizeCustomSpec,
  evaluateRules,
  setRuleEnabled,
  removeRule,
  ruleCapacity,
  NUMERIC_METRICS,
  RULE_OPS,
  RULE_RELAY_TARGETS,
  RULE_ACTION_TYPES,
  MAX_CUSTOM_CONDITIONS,
} from '../src/rules.js';

const seed = await loadSeed();
const mkState = () => createInitialState(seed, { seedInt: 0x517d01 });
const mkRule = (id, presetId) => {
  const st = mkState();
  st.rules = [];
  st.operator.skills.solar.lv = 6;
  const res = addPresetRule(st, presetId);
  assert.equal(res.ok, true, `add ${presetId}`);
  const rule = res.rule;
  st.rules = [rule]; // isolate: only this rule runs in the engine checks
  return { st, rule };
};

test('s17d: preset library — 9 unique presets, valid data, bilingual keys, no overlap with the 4 seed rules', () => {
  assert.equal(RULE_PRESETS.length, 9);
  const ids = new Set(RULE_PRESETS.map((p) => p.id));
  assert.equal(ids.size, RULE_PRESETS.length, 'ids unique');
  const st = mkState();
  assert.deepEqual(st.rules.map((r) => r.id), ['rule-01', 'rule-02', 'rule-03', 'rule-04']);
  assert.equal(st.rules.some((r) => r.presetId), false, 'fresh save has no preset rules (opt-in)');
  for (const p of RULE_PRESETS) {
    assert.ok(['power', 'farm', 'cold', 'operator'].includes(p.cat), `${p.id} cat`);
    assert.ok(Array.isArray(p.conditions) && p.conditions.length >= 1 && p.conditions.length <= MAX_CUSTOM_CONDITIONS, `${p.id} conditions`);
    for (const c of p.conditions) {
      assert.ok(NUMERIC_METRICS.includes(c.metric), `${p.id} metric ${c.metric}`);
      assert.ok(RULE_OPS.includes(c.op), `${p.id} op ${c.op}`);
      assert.ok(Number.isFinite(c.value), `${p.id} value`);
    }
    assert.equal(p.actions.length, 1, `${p.id} one action`);
    const a = p.actions[0];
    assert.ok(RULE_ACTION_TYPES.includes(a.type), `${p.id} action type`);
    if (a.target && a.type !== 'ENABLE_DIVERSION_LOAD') assert.ok(RULE_RELAY_TARGETS.includes(a.target), `${p.id} target`);
    for (const lang of ['th', 'en']) {
      assert.ok(hasKey(p.nameKey), `${p.id} nameKey`);
      assert.ok(hasKey(p.descKey), `${p.id} descKey`);
      assert.ok(tIn(lang, p.nameKey).length > 3, `${p.id} name ${lang}`);
      assert.ok(tIn(lang, p.descKey).length > 10, `${p.id} desc ${lang}`);
    }
    assert.notEqual(tIn('th', p.nameKey), tIn('en', p.nameKey), `${p.id} name differs TH/EN`);
    // not a clone of a seed rule (same conditions + same action type/target)
    const seedDup = st.rules.some((r) => r.actions.length === 1 && r.actions[0].type === a.type && (r.actions[0].target || '') === (a.target || '') && JSON.stringify(r.conditions) === JSON.stringify(p.conditions));
    assert.equal(seedDup, false, `${p.id} duplicates a seed rule`);
  }
  setLang('th');
  assert.ok(t('rule.presets.btn').length > 0 && t('toast.rule_duplicate').length > 0);
});

test('s17d: every preset passes normalizeCustomSpec on a live state, carries presetId, and cannot be added twice', () => {
  const st = mkState();
  st.rules = [];
  st.operator.skills.solar.lv = 6; // cap 12 so all 9 fit
  for (const p of RULE_PRESETS) {
    const spec = presetRuleSpec(p.id);
    const built = normalizeCustomSpec(st, spec);
    assert.equal(built.ok, true, `${p.id} normalize: ${built.reason}`);
    assert.equal(built.rule.presetId, p.id);
    assert.equal(built.rule.custom, true);
    assert.equal(built.rule.name.th, tIn('th', p.nameKey));
    assert.equal(built.rule.name.en, tIn('en', p.nameKey));
    const added = addPresetRule(st, p.id);
    assert.equal(added.ok, true, `${p.id} add: ${added.reason}`);
    assert.equal(hasPresetRule(st, p.id), true);
    const before = st.rules.length;
    const dup = addPresetRule(st, p.id);
    assert.deepEqual([dup.ok, dup.reason, dup.rule], [false, 'duplicate', null]);
    assert.equal(normalizeCustomSpec(st, spec).reason, 'duplicate', `${p.id} duplicate through normalizeCustomSpec`);
    assert.equal(st.rules.length, before, 'duplicate adds nothing');
  }
  assert.equal(st.rules.length, 9);
});

test('s17d: presetRuleSpec returns fresh copies; unknown ids are rejected', () => {
  const p = presetById('preset-night-lights');
  const spec = presetRuleSpec(p.id);
  spec.conditions[0].value = 99;
  spec.action.target = 'CAMERAS';
  assert.equal(p.conditions[0].value, 22, 'library condition not mutated');
  assert.equal(p.actions[0].target, 'LIGHTS', 'library action not mutated');
  assert.equal(presetRuleSpec('preset-nope'), null);
  const st = mkState();
  st.rules = [];
  assert.deepEqual(addPresetRule(st, 'preset-nope'), { ok: false, reason: 'bad_spec', rule: null });
  assert.equal(st.rules.length, 0);
});

test('s17d: presets share the custom-rule capacity (4 → 8 → 12); full slots reject the add', () => {
  const st = mkState();
  assert.equal(st.rules.length, 4);
  st.operator.skills.solar.lv = 1;
  assert.equal(ruleCapacity(st), 4);
  assert.equal(addPresetRule(st, 'preset-night-lights').reason, 'slots_full', 'lv1: 4/4 full');
  assert.equal(st.rules.length, 4);
  st.operator.skills.solar.lv = 3;
  assert.equal(ruleCapacity(st), 8);
  for (const id of ['preset-night-lights', 'preset-low-sun-ai', 'preset-crit-batt-cameras', 'preset-surplus-diversion']) {
    assert.equal(addPresetRule(st, id).ok, true, `lv3 add ${id}`);
  }
  assert.equal(st.rules.length, 8);
  assert.equal(addPresetRule(st, 'preset-sun-water').reason, 'slots_full', 'lv3: 8/8 full');
  st.operator.skills.solar.lv = 6;
  assert.equal(ruleCapacity(st), 12);
  assert.equal(addPresetRule(st, 'preset-sun-water').ok, true);
  assert.equal(addPresetRule(st, 'preset-dawn-water').ok, true);
  assert.equal(addPresetRule(st, 'preset-freezer-warm').ok, true);
  assert.equal(addPresetRule(st, 'preset-batt-low-alert').ok, true);
  assert.equal(st.rules.length, 12);
  assert.equal(addPresetRule(st, 'preset-stress-alert').reason, 'slots_full', 'lv6: 12/12 full');
});

test('s17d: an added preset can be toggled off/on and deleted, then added again', () => {
  const { st, rule } = mkRule('x', 'preset-night-lights');
  assert.equal(hasPresetRule(st, 'preset-night-lights'), true);
  setRuleEnabled(st, rule.id, false);
  assert.equal(st.rules[0].enabled, false);
  setRuleEnabled(st, rule.id, true);
  assert.equal(st.rules[0].enabled, true);
  const del = removeRule(st, rule.id);
  assert.equal(del.ok, true, 'preset rules are custom → deletable');
  assert.equal(st.rules.length, 0);
  assert.equal(hasPresetRule(st, 'preset-night-lights'), false);
  assert.equal(addPresetRule(st, 'preset-night-lights').ok, true, 'can be re-added after delete');
});

test('s17d: engine effect — night-lights sheds LIGHTS at 23:00 and 03:00 but not at noon', () => {
  const { st, rule } = mkRule('x', 'preset-night-lights');
  const run = (hour) => {
    st.clockMin = 4 * 1440 + hour * 60;
    st.energy.relays.LIGHTS.on = true;
    const ev = [];
    evaluateRules(st, seed, ev);
    return { on: st.energy.relays.LIGHTS.on, ev };
  };
  const night = run(23);
  assert.equal(night.on, false, '23:00 → LIGHTS shed');
  assert.ok(night.ev.some((e) => e.type === 'rule' && e.ruleId === rule.id && e.action === 'SHED_LOAD' && e.target === 'LIGHTS'));
  assert.equal(st.stats.ruleFires, 1);
  assert.equal(run(3).on, false, '03:00 → LIGHTS shed (OR branch)');
  assert.equal(run(12).on, true, '12:00 → LIGHTS stays on');
  assert.equal(run(6).on, true, '06:00 → LIGHTS stays on (boundary excluded)');
});

test('s17d: engine effect — low-sun AI shed fires only when solar is low AND battery is under 50 %', () => {
  const { st } = mkRule('x', 'preset-low-sun-ai');
  const run = (solarW, soc) => {
    st.energy.relays.AI_NODE.on = true;
    st.energy.solarW = solarW;
    st.energy.battery.soc = soc;
    const ev = [];
    evaluateRules(st, seed, ev);
    return st.energy.relays.AI_NODE.on;
  };
  assert.equal(run(100, 40), false, '100 W / 40 % → AI shed');
  assert.equal(run(400, 40), true, '400 W / 40 % → kept (sun is enough)');
  assert.equal(run(100, 60), true, '100 W / 60 % → kept (battery is fine)');
});

test('s17d: engine effect — 800 W surplus diversion turns on at high SOC + strong sun and off again', () => {
  const { st, rule } = mkRule('x', 'preset-surplus-diversion');
  st.energy.battery.soc = 95;
  st.energy.solarW = 400;
  evaluateRules(st, seed, []);
  assert.equal(rule.runtime.diverting, true, '95 % / 400 W → diverting');
  assert.equal(st.stats.ruleFires, 1);
  st.energy.battery.soc = 50;
  evaluateRules(st, seed, []);
  assert.equal(rule.runtime.diverting, false, 'battery no longer full → stop diverting');
});

test('s17d: engine effect — sun-powered watering runs the pump for 30 minutes when sunny and soil is dry', () => {
  const { st, rule } = mkRule('x', 'preset-sun-water');
  st.clockMin = 4 * 1440 + 10 * 60;
  st.energy.solarW = 300;
  for (const p of st.farm.plots) { p.status = 'growing'; p.dead = false; p.moisture = 30; }
  st.energy.relays.WATER_PUMP.on = false;
  if (!st.crisis) st.crisis = {};
  st.crisis.effects = {};
  evaluateRules(st, seed, []);
  assert.equal(st.energy.relays.WATER_PUMP.on, true, 'pump on');
  assert.equal(rule.runtime.untilClock, st.clockMin + 30, 'timed 30 min');
  // 31 minutes later the timed relay expires and turns off
  st.energy.solarW = 0;
  st.clockMin += 31;
  evaluateRules(st, seed, []);
  assert.equal(st.energy.relays.WATER_PUMP.on, false, 'pump off after the timed action expires');
});
