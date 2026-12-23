// src/cyberImpact.js — Sprint S5: the cyber-defense bench has real game consequences.
// Pure, Node-safe, zero-dep. Two entry points feed the same penalty engine:
//   1) stepCyberThreat(state, seed, events) — deterministic hourly attack roll
//      (worldSeed + clock; chance rises as the defense posture drops).
//   2) applyBenchBreach(state, result, events) — a manual bench request that reached the
//      origin (blocked / neutralized requests do nothing to the game).
// Every penalty is a real state change: dry food, water tank, operator stress, relays,
// containers or battery. Relay / container damage reuses the crisis restore timers.

import {
  COMMAND_PATH,
  CYBER_THREAT_LOG_MAX,
  canonicalizePath,
  computePosture,
  cyberAttackStoppers,
  openCyberDefenseFixes,
  parseRequest,
  presetRaw,
  sqlMetaHit,
  wafScan,
} from './cyber.js';
import { pushAlert } from './alerts.js';
import { CYBER_SIGNAL_INCIDENT_COOLDOWN } from './cyberSignal.js';
import { clamp, mix32 } from './util.js';

/** Attack catalogue: id matches CYBER_ATTACK_IDS; effect matches CYBER_EFFECT_TYPES. */
export const CYBER_ATTACKS = Object.freeze([
  { id: 'sqli', preset: 'sqli', kind: 'sqli', effect: 'tamper', minutes: 0 },
  { id: 'xss', preset: 'xss', kind: 'xss', effect: 'spoof', minutes: 0 },
  { id: 'cmdi', preset: 'cmdi', kind: 'cmdi', effect: 'relay', minutes: 90 },
  { id: 'traversal', preset: 'traversal', kind: 'traversal', effect: 'exfil', minutes: 0 },
  { id: 'proto', preset: 'proto', kind: 'proto', effect: 'service', minutes: 60 },
  { id: 'forged', preset: 'forged', kind: 'forged', effect: 'command', minutes: 45 },
  { id: 'burst', preset: 'burst', kind: 'burst', effect: 'flood', minutes: 0 },
]);

/** Hourly attack chance even at posture 100 (all blocked) and extra risk at posture 0. */
export const CYBER_BASE_RISK = 0.02;
export const CYBER_EXPOSURE_RISK = 0.25;

const TAMPER_SHARE = 0.08;
const TAMPER_CAP = 12000;
const EXFIL_WATER_L = 150;
const SPOOF_STRESS = 14;
const FLOOD_SOC = 5;
const FLOOD_STRESS = 5;

const round4 = (v) => Math.round(v * 10000) / 10000;

/** Hourly chance that an external attack is rolled, from the active defense posture. */
export function attackChancePerHour(defenses) {
  const p = computePosture(defenses);
  return round4(CYBER_BASE_RISK + (1 - p.score / 100) * CYBER_EXPOSURE_RISK);
}

/** Compact risk summary for UI + tests. */
export function cyberRisk(defenses) {
  const p = computePosture(defenses);
  const chance = attackChancePerHour(defenses);
  return {
    score: p.score,
    grade: p.grade,
    active: p.active,
    total: p.total,
    chancePerHour: chance,
    perHourPct: Math.round(chance * 1000) / 10,
    perDay: Math.round(chance * 24 * 10) / 10,
  };
}

/**
 * Synchronous verdict for one catalogue attack against the current defense set.
 * Mirrors processRequest order (canonical → WAF → param; HMAC for commands, rate for bursts).
 * Returns { breach, verdict, layer, code, kind }.
 */
export function simulateAttack(defenses, attackId) {
  const attack = CYBER_ATTACKS.find((a) => a.id === attackId);
  if (!attack) return null;
  const def = defenses || {};
  const blocked = (layer, code) => ({ breach: false, verdict: 'blocked', layer, code, kind: attack.kind });
  if (attack.id === 'forged') {
    return def.hmac ? blocked('hmac', 'auth_bad_signature') : { breach: true, verdict: 'allowed', layer: 'origin', code: 'ok', kind: 'forged' };
  }
  if (attack.id === 'burst') {
    return def.rateLimit ? blocked('rateLimit', 'rate_limited') : { breach: true, verdict: 'allowed', layer: 'origin', code: 'burst_passed', kind: 'burst' };
  }
  const req = parseRequest(presetRaw(attack.preset));
  if (!req.ok) return blocked('parse', req.code);
  if (def.canonical) {
    const c = canonicalizePath(req.pathRaw);
    if (!c.ok) return blocked('canonical', c.code);
  }
  if (def.waf) {
    const hit = wafScan(req);
    if (hit) return blocked('waf', `waf_${hit.hit}`);
  }
  if (def.param && sqlMetaHit(req)) {
    return { breach: false, verdict: 'neutralized', layer: 'param', code: 'param_bound', kind: 'sqli' };
  }
  return { breach: true, verdict: 'allowed', layer: 'origin', code: 'ok', kind: attack.kind };
}

/**
 * S15a: explain why a breach happened and what to switch back on. Pure, no mutation.
 * `entry` is a threat-log row (defaults to the latest breached row). Returns null when
 * there is no breach to explain. `missing` is derived from the CURRENT defense switches;
 * when it is empty the layers that stop this attack are already back on (`resolved`).
 */
export function explainBreach(state, entry = null) {
  const cyber = state && state.cyber;
  const th = cyber && cyber.threat;
  if (!th) return null;
  const row = entry || (Array.isArray(th.log) ? th.log.find((e) => e && e.breached) : null);
  if (!row || !row.breached) return null;
  const attack = CYBER_ATTACKS.find((a) => a.id === row.attackId) || null;
  const stoppers = cyberAttackStoppers(row.attackId);
  const missing = openCyberDefenseFixes(cyber.defenses, row.attackId);
  const nowVerdict = attack ? simulateAttack(cyber.defenses, attack.id) : null;
  return {
    attackId: row.attackId,
    kind: attack ? attack.kind : row.kind,
    atClock: Number.isFinite(row.atClock) ? row.atClock : null,
    // S15a: which breach this is (1-based, from the counter applyCyberBreach increments).
    // Two breaches can share attackId + atClock (e.g. two bench shots in one paused minute),
    // so UI dismiss keys need this to stay unique per breach.
    seq: Number(th.breaches) || 0,
    source: row.source === 'bench' ? 'bench' : 'auto',
    effect: row.effect || null,
    stoppers,
    missing,
    resolved: missing.length === 0,
    wouldBreachNow: nowVerdict ? !!nowVerdict.breach : missing.length > 0,
    risk: cyberRisk(cyber.defenses),
  };
}

/** Malicious kinds that must never reach the origin unpunished. 'signed' (valid HMAC) is safe. */
const BREACH_KINDS = new Set(['sqli', 'xss', 'cmdi', 'traversal', 'proto', 'forged', 'replay', 'burst']);

/** Which catalogue attack a real processRequest / runBurst result represents (or null). */
export function benchBreachAttack(result, raw) {
  if (!result || result.verdict !== 'allowed') return null;
  const kind = result.kind;
  if (kind === 'burst') return CYBER_ATTACKS.find((a) => a.id === 'burst') || null;
  if (kind && BREACH_KINDS.has(kind)) {
    const id = kind === 'replay' ? 'forged' : kind;
    return CYBER_ATTACKS.find((a) => a.id === id) || null;
  }
  // processRequest resets kind to 'clean' once a request reaches the origin, so the
  // original raw request (or its allowed path) is re-scanned with the same detector rules.
  const rawPath = result.path || result.canonicalPath || '';
  if (rawPath === COMMAND_PATH && kind !== 'signed') return CYBER_ATTACKS.find((a) => a.id === 'forged') || null;
  const req = typeof raw === 'string' && raw.length
    ? parseRequest(raw)
    : parseRequest(`GET ${rawPath} HTTP/1.1\nHost: api.sovereign.local`);
  if (req.ok) {
    const hit = wafScan(req);
    if (hit) return CYBER_ATTACKS.find((a) => a.id === hit.hit) || null;
    const c = canonicalizePath(req.pathRaw || rawPath.split('?')[0]);
    if (!c.ok && c.code === 'canonical_traversal') return CYBER_ATTACKS.find((a) => a.id === 'traversal') || null;
    if (sqlMetaHit(req)) return CYBER_ATTACKS.find((a) => a.id === 'sqli') || null;
  }
  return null;
}

function ensureEffects(state) {
  if (!state.crisis || typeof state.crisis !== 'object') state.crisis = {};
  const fx = state.crisis.effects || (state.crisis.effects = {});
  if (!Array.isArray(fx.relayRestore)) fx.relayRestore = [];
  if (!Array.isArray(fx.containerRestore)) fx.containerRestore = [];
  return fx;
}

function bumpStress(state, delta) {
  const o = state.operator;
  const before = Number(o.stress) || 0;
  o.stress = clamp(before + delta, 0, 100);
  return Math.round(o.stress - before);
}

function pushThreatLog(th, entry) {
  th.log.unshift(entry);
  if (th.log.length > CYBER_THREAT_LOG_MAX) th.log.length = CYBER_THREAT_LOG_MAX;
}

/** Apply the concrete in-game penalty for one breached attack. Returns the effect record. */
export function applyPenalty(state, attack, clock = state.clockMin, fx = ensureEffects(state)) {
  const rec = { type: attack.effect, value: 0, extra: 0, detail: '' };
  const th = state.cyber.threat;
  switch (attack.effect) {
    case 'tamper': {
      const f = state.food;
      const loss = Math.min(Math.round(((Math.max(0, f.kcalDry) * TAMPER_SHARE) / 10)) * 10, TAMPER_CAP);
      if (loss > 0) {
        f.kcalDry = Math.max(0, f.kcalDry - loss);
        state.stats.cyberLossKcal = (state.stats.cyberLossKcal || 0) + loss;
        th.loss.kcal += loss;
      }
      bumpStress(state, 3);
      rec.value = loss;
      break;
    }
    case 'exfil': {
      const w = state.farm.water;
      const loss = Math.min(EXFIL_WATER_L, Math.max(0, Math.floor(w.tankL)));
      if (loss > 0) {
        w.tankL = Math.max(0, w.tankL - loss);
        th.loss.waterL += loss;
      }
      bumpStress(state, 4);
      rec.value = loss;
      break;
    }
    case 'spoof': {
      rec.value = bumpStress(state, SPOOF_STRESS);
      break;
    }
    case 'relay': {
      const relays = state.energy.relays;
      const key = relays.FREEZER && relays.FREEZER.on ? 'FREEZER' : Object.keys(relays).find((k) => relays[k] && relays[k].on) || 'FREEZER';
      const r = relays[key];
      rec.detail = key;
      if (r && r.on) {
        r.on = false;
        r.effectiveOn = false;
        fx.relayRestore.push({ key, on: true, untilClock: clock + (attack.minutes || 60) });
        rec.value = attack.minutes || 60;
      }
      bumpStress(state, 5);
      break;
    }
    case 'service': {
      const c = state.ops.containers;
      const name = ['DB', 'API', 'EMQX'].find((n) => c[n] && c[n].status === 'OK') || null;
      if (name) {
        c[name].status = 'DOWN';
        fx.containerRestore.push({ name, status: 'OK', untilClock: clock + (attack.minutes || 60) });
        rec.value = attack.minutes || 60;
        rec.detail = name;
      }
      bumpStress(state, 6);
      break;
    }
    case 'command': {
      const relays = state.energy.relays;
      const onKeys = Object.keys(relays).filter((k) => relays[k] && relays[k].on);
      if (!onKeys.length) {
        // nothing left to switch off → the forged command falls back to draining the battery
        const b = state.energy.battery;
        const before = Math.round((Number(b.soc) || 0) * 10) / 10;
        b.soc = Math.max(0, Math.round((before - FLOOD_SOC) * 10) / 10);
        const lost = Math.round(before - b.soc);
        if (lost > 0) th.loss.socPct += lost;
        rec.type = 'flood';
        rec.value = FLOOD_SOC;
        rec.extra = bumpStress(state, FLOOD_STRESS);
        break;
      }
      for (const k of onKeys) {
        relays[k].on = false;
        relays[k].effectiveOn = false;
        fx.relayRestore.push({ key: k, on: true, untilClock: clock + (attack.minutes || 45) });
      }
      rec.value = attack.minutes || 45;
      rec.detail = String(onKeys.length);
      bumpStress(state, 6);
      break;
    }
    case 'flood': {
      const b = state.energy.battery;
      const before = Math.round((Number(b.soc) || 0) * 10) / 10;
      b.soc = Math.max(0, Math.round((before - FLOOD_SOC) * 10) / 10);
      const lost = Math.round(before - b.soc);
      if (lost > 0) th.loss.socPct += lost;
      rec.value = FLOOD_SOC;
      rec.extra = bumpStress(state, FLOOD_STRESS);
      break;
    }
    default:
      break;
  }
  return rec;
}

/** Apply one breached attack to the real game state, log it, and raise a critical alert. */
export function applyCyberBreach(state, attack, opts = {}) {
  if (!state || !attack || !state.cyber || !state.cyber.threat) return null;
  const cyber = state.cyber;
  const th = cyber.threat;
  const clock = Number.isFinite(opts.clock) ? opts.clock : state.clockMin;
  const fx = ensureEffects(state);
  const effect = applyPenalty(state, attack, clock, fx);
  th.breaches += 1;
  th.lastBreachClock = clock;
  state.stats.cyberBreaches = (state.stats.cyberBreaches || 0) + 1;
  pushThreatLog(th, {
    atClock: Math.max(0, Math.trunc(clock)),
    attackId: attack.id,
    kind: attack.kind,
    breached: true,
    layer: 'origin',
    code: 'ok',
    source: opts.source === 'bench' ? 'bench' : 'auto',
    effect: { ...effect },
  });
  // S23 signal budget: bench breaches and scripted Incident Zero waves alert every time;
  // an automatic breach of the same cause stays quiet for CYBER_SIGNAL_INCIDENT_COOLDOWN
  // game minutes (~1 actionable incident per 2 game days) — losses and the threat log still
  // record every breach, and the daily AI digest reports the suppressed repeats.
  const source = opts.source === 'bench' ? 'bench' : 'auto';
  const perCause = source === 'auto' && !(state.incident && state.incident.status === 'active');
  pushAlert(state, opts.events || null, {
    key: perCause ? `CYBER_BREACH_AUTO:${attack.id}` : `CYBER_BREACH:${clock}:${attack.id}`,
    severity: 'critical',
    channel: 'TELEGRAM',
    titleKey: 'alert.cyber_breach',
    titleParams: {
      kind: attack.kind,
      effect: effect,
      missing: openCyberDefenseFixes(cyber.defenses, attack.id),
      source,
    },
    source: 'cyber',
    cooldownMin: perCause ? CYBER_SIGNAL_INCIDENT_COOLDOWN : 0,
  });
  return { ok: true, effect, attackId: attack.id };
}

/** A manual bench request (processRequest / runBurst result) that reached the origin is punished. */
export function applyBenchBreach(state, result, events, raw) {
  if (!state || !state.cyber) return null;
  const attack = benchBreachAttack(result, raw);
  if (!attack) return null;
  return applyCyberBreach(state, attack, { source: 'bench', clock: state.clockMin, events });
}

/**
 * Hourly deterministic attack roll. Called from stepMinute (one check per game hour).
 *   - roll < attackChancePerHour(defenses) → an attack happens.
 *   - blocked/neutralized → threat.blocked + stats.cyberBlocked (no alert, no damage).
 *   - breach → applyCyberBreach (real penalty + critical alert).
 * Returns { attack, breached, effect? } when an attack happened, else null.
 */
export function stepCyberThreat(state, seed, events) {
  const cyber = state && state.cyber;
  if (!cyber || !cyber.threat || state.status !== 'playing') return null;
  // S6: while Incident Zero is live the scripted waves are the only attack (no random double hit).
  if (state.incident && state.incident.status === 'active') return null;
  const clock = state.clockMin;
  if (clock % 60 !== 0) return null;
  const def = cyber.defenses || {};
  const chance = attackChancePerHour(def);
  const ws = ((state.meta && state.meta.worldSeed) >>> 0) || 0;
  const roll = mix32(ws, mix32(clock, 0x43594231)) / 4294967296;
  if (roll >= chance) return null;
  const pick = mix32(ws, mix32(clock, 0x9e3779b9));
  const n = CYBER_ATTACKS.length;
  let chosen = null;
  let chosenEval = null;
  for (let i = 0; i < n; i++) {
    const cand = CYBER_ATTACKS[(pick + i) % n];
    const ev = simulateAttack(def, cand.id);
    if (!chosen) {
      chosen = cand;
      chosenEval = ev;
    }
    if (ev && ev.breach) {
      chosen = cand;
      chosenEval = ev;
      break;
    }
  }
  if (!chosen) return null;
  const th = cyber.threat;
  th.lastAttackClock = clock;
  if (chosenEval && chosenEval.breach) {
    const res = applyCyberBreach(state, chosen, { source: 'auto', clock, events });
    return { attack: chosen.id, breached: true, effect: res ? res.effect : null };
  }
  th.blocked += 1;
  state.stats.cyberBlocked = (state.stats.cyberBlocked || 0) + 1;
  pushThreatLog(th, {
    atClock: clock,
    attackId: chosen.id,
    kind: chosen.kind,
    breached: false,
    layer: chosenEval ? chosenEval.layer : 'origin',
    code: chosenEval ? chosenEval.code : 'ok',
    source: 'auto',
    effect: null,
  });
  return { attack: chosen.id, breached: false };
}
