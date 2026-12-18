// src/rules.js — Automation Rule Engine (IF ... THEN ...)
// Seed rules are shaped after sovereign-origin `AutomationRule`
// (metric / condition / threshold / severity / enabled / is_default) with a richer
// `gameConditions[]` + `gameAction` extension for the game.
// Pure module: no DOM, safe for Node tests.

import { clearAlert, normSeverity, pushAlert } from './alerts.js';
import { round } from './util.js';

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
