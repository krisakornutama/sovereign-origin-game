// src/rules.js — Automation Rule Engine (IF ... THEN ...)
// Seed rules are shaped after sovereign-origin `AutomationRule`
// (metric / condition / threshold / severity / enabled / is_default) with a richer
// `gameConditions[]` + `gameAction` extension for the game.
// Pure module: no DOM, safe for Node tests.

import { clearAlert, normSeverity, pushAlert } from './alerts.js';
import { clearRelayRestore } from './events.js';
import { round } from './util.js';
import { tIn } from './i18n.js';

export const METRIC_KEYS = [
  'BATT_SOC',
  'SOLAR_W',
  'FREEZER_TEMP',
  'SOIL_MOISTURE',
  'TIME_HOUR',
  'WEATHER',
  'STRESS',
  'CONTAINER_STATUS',
];

export const ACTION_KEYS = [
  'SET_RELAY',
  'SHED_LOAD',
  'SEND_ALERT',
  'RUN_BACKUP_NOW',
  'ENABLE_DIVERSION_LOAD',
  'RESTART_CONTAINER',
];

const OP_MAP = { lt: '<', lte: '<=', gt: '>', gte: '>=', eq: '==' };

/** Convert a seed AutomationRule row into the runtime rule shape used by the game. */
export function normalizeRule(seedRule) {
  const conditions = Array.isArray(seedRule.gameConditions)
    ? seedRule.gameConditions.map((c) => ({ metric: c.metric, op: c.op, value: c.value }))
    : [{ metric: seedRule.metric, op: OP_MAP[seedRule.condition] || '<', value: seedRule.threshold }];
  const actions = seedRule.gameAction
    ? [{ ...seedRule.gameAction }]
    : [{ type: 'SEND_ALERT', channel: 'TELEGRAM', severity: seedRule.severity || 'warn' }];
  return {
    id: seedRule.id,
    name: seedRule.gameName || { th: seedRule.message, en: seedRule.message },
    message: seedRule.message,
    enabled: !!seedRule.enabled,
    priority: seedRule.gamePriority || 99,
    join: seedRule.gameJoin || 'AND',
    conditions,
    actions,
    sourceSeverity: seedRule.severity || 'warning',
    is_default: !!seedRule.is_default,
    runtime: { lastFiredClock: null, untilClock: null, timedRelay: null, diverting: false, alertLatched: false },
  };
}

export function normalizeRules(seedRules) {
  return (seedRules || []).map(normalizeRule).sort((a, b) => a.priority - b.priority);
}

/** Worst container status label: 'OK' | 'WARN' | 'DOWN' (ACTIVE / IDLE count as OK). */
export function worstContainerStatus(state) {
  const rank = { OK: 0, ACTIVE: 0, IDLE: 0, WARN: 1, DOWN: 2 };
  let worst = 'OK';
  let r = 0;
  for (const c of Object.values(state.ops.containers)) {
    const s = typeof c === 'string' ? c : c.status;
    const rr = rank[s] ?? 0;
    if (rr > r) {
      r = rr;
      worst = rr === 2 ? 'DOWN' : 'WARN';
    }
  }
  return worst;
}

/** Current value of a rule metric. */
export function getMetric(state, metric) {
  switch (metric) {
    case 'BATT_SOC':
      return state.energy.battery.soc;
    case 'SOLAR_W':
      return state.energy.solarW;
    case 'FREEZER_TEMP':
      return state.freezer.tempC;
    case 'SOIL_MOISTURE': {
      const plots = state.farm.plots.filter((p) => !p.dead && p.status !== 'fallow');
      if (!plots.length) return 100;
      let m = Math.min(...plots.map((p) => p.moisture));
      // Sensor Drift crisis: the rule engine reads wetter soil than reality (+8%) until recalibrated.
      const fx = state.crisis && state.crisis.effects;
      if (fx && Number(fx.sensorDriftUntil) > state.clockMin) m = Math.min(100, m + 8);
      return m;
    }
    case 'TIME_HOUR':
      return ((state.clockMin % 1440) + 1440) % 1440 / 60;
    case 'WEATHER':
      return state.weather.current;
    case 'STRESS':
      return state.operator.stress;
    case 'CONTAINER_STATUS':
      return worstContainerStatus(state);
    default:
      return NaN;
  }
}

/** Compare metric value against a rule threshold. */
export function compareValue(value, op, target) {
  if (typeof value === 'string' || typeof target === 'string') {
    if (op === '==' || op === '===') return String(value) === String(target);
    if (op === '!=' || op === '!==') return String(value) !== String(target);
    if (op === 'IN') return Array.isArray(target) && target.map(String).includes(String(value));
    return false;
  }
  switch (op) {
    case '<':
      return value < target;
    case '<=':
      return value <= target;
    case '>':
      return value > target;
    case '>=':
      return value >= target;
    case '==':
    case '===':
      return Math.abs(value - target) < 1e-9;
    case '!=':
    case '!==':
      return Math.abs(value - target) >= 1e-9;
    default:
      return false;
  }
}

export function ruleConditionMet(state, rule) {
  const test = (c) => compareValue(getMetric(state, c.metric), c.op, c.value);
  return rule.join === 'OR' ? rule.conditions.some(test) : rule.conditions.every(test);
}

/**
 * Evaluate every enabled rule for the current tick.
 * Mutates relays / runtime / alerts and appends emitted events.
 */
export function evaluateRules(state, seed, events) {
  if (!Array.isArray(state.rules)) return;
  const clock = state.clockMin;
  const rules = state.rules.filter((r) => r.enabled).sort((a, b) => (a.priority || 99) - (b.priority || 99));

  for (const rule of rules) {
    const rt = rule.runtime || (rule.runtime = {});
    const relays = state.energy.relays;

    // 1) expire timed relay action (e.g. WATER_PUMP ON for 30 minutes)
    if (rt.untilClock != null && clock >= rt.untilClock) {
      const target = rt.timedRelay;
      if (target && relays[target] && relays[target].on) {
        relays[target].on = false;
        clearRelayRestore(state, target); // S44
        events.push({ type: 'relay', key: target, on: false, by: 'rule' });
      }
      rt.untilClock = null;
      rt.timedRelay = null;
      clearAlert(state, `RULE_ACTIVE:${rule.id}`);
    }

    const ok = ruleConditionMet(state, rule);

    for (const action of rule.actions) {
      switch (action.type) {
        case 'ENABLE_DIVERSION_LOAD': {
          const want = ok;
          if (want !== !!rt.diverting) {
            rt.diverting = want;
            if (want) {
              rt.lastFiredClock = clock;
              state.stats.ruleFires += 1;
              events.push({ type: 'rule', ruleId: rule.id, action: action.type, target: action.target });
              pushAlert(state, events, {
                key: `RULE:${rule.id}`,
                severity: 'info',
                channel: 'DISCORD',
                titleKey: 'alert.rule_fired',
                titleParams: { rule: rule.id, action: action.type, target: action.target, value: '' },
                source: 'rule',
                cooldownMin: 60,
              });
            }
          }
          break;
        }

        case 'SHED_LOAD': {
          if (!ok) break;
          const target = action.target;
          const relay = relays[target];
          if (!relay || !relay.on) break;
          relay.on = false;
          clearRelayRestore(state, target); // S44
          rt.lastFiredClock = clock;
          state.stats.ruleFires += 1;
          events.push({ type: 'relay', key: target, on: false, by: 'rule' });
          events.push({ type: 'rule', ruleId: rule.id, action: 'SHED_LOAD', target });
          pushAlert(state, events, {
            key: `RULE:${rule.id}`,
            severity: normSeverity(rule.sourceSeverity || 'warn'),
            channel: 'DISCORD',
            titleKey: 'alert.rule_fired',
            titleParams: { rule: rule.id, action: 'SHED_LOAD', target, value: round(getMetric(state, 'BATT_SOC'), 1) },
            source: 'rule',
            cooldownMin: 60,
          });
          break;
        }

        case 'SET_RELAY': {
          if (!ok) break;
          const target = action.target;
          const relay = relays[target];
          if (!relay) break;
          const wantOn = String(action.value).toUpperCase() !== 'OFF';
          if (!wantOn) {
            if (relay.on) {
              relay.on = false;
              clearRelayRestore(state, target); // S44
              events.push({ type: 'relay', key: target, on: false, by: 'rule' });
            }
            break;
          }
          if (rt.untilClock != null && clock < rt.untilClock) break; // already running the timed action
          if (action.durationMin) {
            rt.untilClock = clock + action.durationMin;
            rt.timedRelay = target;
          }
          if (!relay.on) {
            relay.on = true;
            clearRelayRestore(state, target); // S44: rule re-enabled it → old crisis restore is obsolete
            events.push({ type: 'relay', key: target, on: true, by: 'rule' });
          }
          rt.lastFiredClock = clock;
          state.stats.ruleFires += 1;
          events.push({ type: 'rule', ruleId: rule.id, action: 'SET_RELAY', target });
          pushAlert(state, events, {
            key: `RULE:${rule.id}`,
            severity: 'info',
            channel: 'DISCORD',
            titleKey: 'alert.rule_fired',
            titleParams: { rule: rule.id, action: 'SET_RELAY', target, value: action.durationMin || '' },
            source: 'rule',
            cooldownMin: action.durationMin || 30,
          });
          break;
        }

        case 'SEND_ALERT': {
          if (ok) {
            if (!rt.alertLatched) {
              rt.alertLatched = true;
              rt.lastFiredClock = clock;
              state.stats.ruleFires += 1;
            }
            const c0 = rule.conditions[0];
            pushAlert(state, events, {
              key: `RULE:${rule.id}`,
              severity: normSeverity(action.severity || 'warn'),
              channel: action.channel || 'TELEGRAM',
              titleKey: 'alert.rule_alert',
              titleParams: {
                rule: rule.id,
                metric: c0.metric,
                value: round(getMetric(state, c0.metric), 1),
              },
              source: 'rule',
              cooldownMin: 90,
            });
          } else {
            rt.alertLatched = false;
            clearAlert(state, `RULE:${rule.id}`);
          }
          break;
        }

        // Reserved for Phase 2/3 actions — intentionally no-ops in Phase 1.
        case 'RUN_BACKUP_NOW':
        case 'RESTART_CONTAINER':
        default:
          break;
      }
    }
  }
}

/** Enable/disable a rule from the UI. Returns emitted events. */
export function setRuleEnabled(state, ruleId, enabled) {
  const events = [];
  const rule = state.rules.find((r) => r.id === ruleId);
  if (!rule) return events;
  rule.enabled = !!enabled;
  if (!rule.enabled) {
    const rt = rule.runtime || {};
    if (rt.untilClock != null) {
      const target = rt.timedRelay;
      if (target && state.energy.relays[target] && state.energy.relays[target].on) {
        state.energy.relays[target].on = false;
        clearRelayRestore(state, target); // S44
        events.push({ type: 'relay', key: target, on: false, by: 'rule' });
      }
      rt.untilClock = null;
      rt.timedRelay = null;
    }
    rt.diverting = false;
    rt.alertLatched = false;
    clearAlert(state, `RULE:${rule.id}`);
    clearAlert(state, `RULE_ACTIVE:${rule.id}`);
  }
  return events;
}

/** Total watts the enabled diversion rules can absorb right now (0 when none active). */
export function diversionCapacityW(state) {
  let cap = 0;
  for (const rule of state.rules) {
    if (!rule.enabled || !rule.runtime || !rule.runtime.diverting) continue;
    for (const a of rule.actions) {
      if (a.type === 'ENABLE_DIVERSION_LOAD') cap += a.maxW || 0;
    }
  }
  return cap;
}

/** Remaining seconds of a rule's timed action, in game minutes (0 when idle). */
export function ruleRemainingMin(state, rule) {
  const rt = rule.runtime || {};
  if (rt.untilClock == null) return 0;
  return Math.max(0, rt.untilClock - state.clockMin);
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 3 Rule Editor: capacity grows with the SOLAR & IOT skill (4 → 8 → 12).
// ─────────────────────────────────────────────────────────────────────────────

export const NUMERIC_METRICS = ['BATT_SOC', 'SOIL_MOISTURE', 'FREEZER_TEMP', 'SOLAR_W', 'TIME_HOUR', 'STRESS'];
export const RULE_OPS = ['<', '<=', '>', '>=', '=='];
export const RULE_RELAY_TARGETS = ['FREEZER', 'WATER_PUMP', 'AI_NODE', 'CAMERAS', 'LIGHTS'];
export const RULE_ACTION_TYPES = ['SHED_LOAD', 'SET_RELAY', 'SEND_ALERT', 'ENABLE_DIVERSION_LOAD'];
export const MAX_CUSTOM_CONDITIONS = 2;

// ─────────────────────────────────────────────────────────────────────────────
// S17d Preset Library: ready-made IF–THEN rules. Every preset is plain data that goes through
// normalizeCustomSpec() (no new engine semantics), is opt-in (never auto-added), and uses ONE
// shared slot from ruleCapacity() (4 → 8 → 12) — owner decision 2026-12-22.
// ─────────────────────────────────────────────────────────────────────────────

export const RULE_PRESETS = [
  {
    id: 'preset-night-lights',
    cat: 'power',
    nameKey: 'preset.nightLights.name',
    descKey: 'preset.nightLights.desc',
    join: 'OR',
    conditions: [
      { metric: 'TIME_HOUR', op: '>=', value: 22 },
      { metric: 'TIME_HOUR', op: '<', value: 6 },
    ],
    actions: [{ type: 'SHED_LOAD', target: 'LIGHTS' }],
    recommended: true,
  },
  {
    id: 'preset-low-sun-ai',
    cat: 'power',
    nameKey: 'preset.lowSunAi.name',
    descKey: 'preset.lowSunAi.desc',
    join: 'AND',
    conditions: [
      { metric: 'SOLAR_W', op: '<', value: 150 },
      { metric: 'BATT_SOC', op: '<', value: 50 },
    ],
    actions: [{ type: 'SHED_LOAD', target: 'AI_NODE' }],
    recommended: true,
  },
  {
    id: 'preset-crit-batt-cameras',
    cat: 'power',
    nameKey: 'preset.critBattCameras.name',
    descKey: 'preset.critBattCameras.desc',
    join: 'AND',
    conditions: [{ metric: 'BATT_SOC', op: '<', value: 15 }],
    actions: [{ type: 'SHED_LOAD', target: 'CAMERAS' }],
  },
  {
    id: 'preset-surplus-diversion',
    cat: 'power',
    nameKey: 'preset.surplusDiversion.name',
    descKey: 'preset.surplusDiversion.desc',
    join: 'AND',
    conditions: [
      { metric: 'BATT_SOC', op: '>', value: 90 },
      { metric: 'SOLAR_W', op: '>', value: 300 },
    ],
    actions: [{ type: 'ENABLE_DIVERSION_LOAD', target: 'WATER_HEATER', maxW: 800 }],
  },
  {
    id: 'preset-sun-water',
    cat: 'farm',
    nameKey: 'preset.sunWater.name',
    descKey: 'preset.sunWater.desc',
    join: 'AND',
    conditions: [
      { metric: 'SOLAR_W', op: '>', value: 250 },
      { metric: 'SOIL_MOISTURE', op: '<', value: 45 },
    ],
    actions: [{ type: 'SET_RELAY', target: 'WATER_PUMP', value: 'ON', durationMin: 30 }],
    recommended: true,
  },
  {
    id: 'preset-dawn-water',
    cat: 'farm',
    nameKey: 'preset.dawnWater.name',
    descKey: 'preset.dawnWater.desc',
    join: 'AND',
    conditions: [
      { metric: 'TIME_HOUR', op: '>=', value: 5 },
      { metric: 'TIME_HOUR', op: '<', value: 6 },
    ],
    actions: [{ type: 'SET_RELAY', target: 'WATER_PUMP', value: 'ON', durationMin: 30 }],
  },
  {
    id: 'preset-freezer-warm',
    cat: 'cold',
    nameKey: 'preset.freezerWarm.name',
    descKey: 'preset.freezerWarm.desc',
    join: 'AND',
    conditions: [{ metric: 'FREEZER_TEMP', op: '>', value: 6 }],
    actions: [{ type: 'SEND_ALERT', severity: 'warn', channel: 'TELEGRAM' }],
    recommended: true,
  },
  {
    id: 'preset-batt-low-alert',
    cat: 'cold',
    nameKey: 'preset.battLowAlert.name',
    descKey: 'preset.battLowAlert.desc',
    join: 'AND',
    conditions: [{ metric: 'BATT_SOC', op: '<', value: 30 }],
    actions: [{ type: 'SEND_ALERT', severity: 'warn', channel: 'LINE' }],
  },
  {
    id: 'preset-stress-alert',
    cat: 'operator',
    nameKey: 'preset.stressAlert.name',
    descKey: 'preset.stressAlert.desc',
    join: 'AND',
    conditions: [{ metric: 'STRESS', op: '>', value: 70 }],
    actions: [{ type: 'SEND_ALERT', severity: 'warn', channel: 'LINE' }],
  },
];

export function presetById(presetId) {
  return RULE_PRESETS.find((p) => p.id === presetId) || null;
}

/** Build a fresh rule-editor spec (bilingual name from i18n) for a preset; null when unknown. */
export function presetRuleSpec(presetId) {
  const p = presetById(presetId);
  if (!p) return null;
  return {
    presetId: p.id,
    name: { th: tIn('th', p.nameKey), en: tIn('en', p.nameKey) },
    join: p.join,
    conditions: p.conditions.map((c) => ({ ...c })),
    action: { ...p.actions[0] },
  };
}

/** True when this preset is already in the live rule list (prevents duplicates). */
export function hasPresetRule(state, presetId) {
  return (state.rules || []).some((r) => r && r.presetId === presetId);
}

/** Add a preset to the live state through the normal custom-rule path. */
export function addPresetRule(state, presetId) {
  const spec = presetRuleSpec(presetId);
  if (!spec) return { ok: false, reason: 'bad_spec', rule: null };
  if (hasPresetRule(state, presetId)) return { ok: false, reason: 'duplicate', rule: null };
  return addRule(state, spec);
}

/** How many automation rules the operator can hold right now. */
export function ruleCapacity(state) {
  const lv = state.operator && state.operator.skills && state.operator.skills.solar ? state.operator.skills.solar.lv : 1;
  if (lv >= 6) return 12;
  if (lv >= 3) return 8;
  return 4;
}

function nextCustomRuleId(state) {
  let max = 0;
  for (const r of state.rules || []) {
    const m = /^rule-custom-(\d+)$/.exec(r.id || '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `rule-custom-${max + 1}`;
}

/**
 * Validate a rule-editor spec and build a runtime rule object without mutating state.
 * spec: { name, join, conditions:[{metric,op,value}], action:{type,target,value,durationMin,severity,channel,maxW} }
 * (an `actions` array is also accepted for AI suggestions).
 */
export function normalizeCustomSpec(state, spec) {
  if (!spec || typeof spec !== 'object') return { ok: false, reason: 'bad_spec' };
  if (spec.presetId != null) {
    if (typeof spec.presetId !== 'string' || spec.presetId.length > 48) return { ok: false, reason: 'bad_spec' };
    if (hasPresetRule(state, spec.presetId)) return { ok: false, reason: 'duplicate' };
  }
  if ((state.rules || []).length >= ruleCapacity(state)) return { ok: false, reason: 'slots_full' };
  const rawConds = Array.isArray(spec.conditions) ? spec.conditions : [];
  const conditions = [];
  for (const c of rawConds.slice(0, MAX_CUSTOM_CONDITIONS)) {
    if (!c || c.metric == null || c.metric === '' || c.metric === 'NONE') continue;
    if (!NUMERIC_METRICS.includes(c.metric)) return { ok: false, reason: 'bad_metric' };
    if (!RULE_OPS.includes(c.op)) return { ok: false, reason: 'bad_op' };
    const value = Number(c.value);
    if (!Number.isFinite(value)) return { ok: false, reason: 'bad_value' };
    conditions.push({ metric: c.metric, op: c.op, value });
  }
  if (!conditions.length) return { ok: false, reason: 'bad_condition' };

  const action = Array.isArray(spec.actions) ? spec.actions[0] : spec.action;
  if (!action || !RULE_ACTION_TYPES.includes(action.type)) return { ok: false, reason: 'bad_action' };
  let act;
  if (action.type === 'SHED_LOAD') {
    if (!RULE_RELAY_TARGETS.includes(action.target)) return { ok: false, reason: 'bad_target' };
    act = { type: 'SHED_LOAD', target: action.target };
  } else if (action.type === 'SET_RELAY') {
    if (!RULE_RELAY_TARGETS.includes(action.target)) return { ok: false, reason: 'bad_target' };
    const dur = Number(action.durationMin);
    if (!Number.isFinite(dur) || dur < 1 || dur > 720) return { ok: false, reason: 'bad_duration' };
    act = { type: 'SET_RELAY', target: action.target, value: 'ON', durationMin: Math.round(dur) };
  } else if (action.type === 'SEND_ALERT') {
    const sev = ['info', 'warn', 'critical'].includes(action.severity) ? action.severity : 'warn';
    act = { type: 'SEND_ALERT', severity: sev, channel: action.channel || 'TELEGRAM' };
  } else {
    const maxW = Number(action.maxW);
    if (!Number.isFinite(maxW) || maxW < 100 || maxW > 2000) return { ok: false, reason: 'bad_maxw' };
    act = { type: 'ENABLE_DIVERSION_LOAD', target: 'WATER_HEATER', maxW: Math.round(maxW) };
  }

  const join = spec.join === 'OR' ? 'OR' : 'AND';
  let nameObj;
  if (spec.name && typeof spec.name === 'object') {
    const th = String(spec.name.th || '').trim();
    const en = String(spec.name.en || '').trim();
    nameObj = th || en ? { th: th || en, en: en || th } : null;
  } else {
    const n = String(spec.name || '').trim().slice(0, 48);
    nameObj = n ? { th: n, en: n } : null;
  }
  const expr = `${conditions.map((c) => `${c.metric} ${c.op} ${c.value}`).join(` ${join} `)} → ${act.type}${act.target ? ` ${act.target}` : ''}${act.durationMin ? ` (${act.durationMin}m)` : ''}${act.severity ? ` (${act.severity})` : ''}`;
  if (!nameObj) nameObj = { th: expr, en: expr };

  return {
    ok: true,
    reason: null,
    rule: {
      id: nextCustomRuleId(state),
      name: nameObj,
      message: expr,
      enabled: true,
      priority: 50,
      join,
      conditions,
      actions: [act],
      sourceSeverity: act.severity || (act.type === 'SHED_LOAD' ? 'warn' : 'info'),
      is_default: false,
      custom: true,
      ...(spec.presetId ? { presetId: spec.presetId } : {}),
      runtime: { lastFiredClock: null, untilClock: null, timedRelay: null, diverting: false, alertLatched: false },
    },
  };
}

/** Add a custom rule to the live state (Rule Editor / AI suggestions). */
export function addRule(state, spec) {
  const res = normalizeCustomSpec(state, spec);
  if (!res.ok) return { ok: false, reason: res.reason, rule: null };
  if (!Array.isArray(state.rules)) state.rules = [];
  state.rules.push(res.rule);
  return { ok: true, rule: res.rule };
}

/** Delete a custom rule (default seed rules can only be toggled off). */
export function removeRule(state, ruleId) {
  const idx = (state.rules || []).findIndex((r) => r.id === ruleId);
  if (idx < 0) return { ok: false, reason: 'missing', events: [] };
  const rule = state.rules[idx];
  if (!rule.custom) return { ok: false, reason: 'not_custom', events: [] };
  const events = setRuleEnabled(state, ruleId, false);
  state.rules.splice(idx, 1);
  return { ok: true, events };
}
