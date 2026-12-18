// src/incidentZero.js — Sprint S6: "Incident Zero", the first-10-minutes opening demo.
// A new game boots with the cyber-defense stack in cold start (all layers off). A real
// inbound attack with 4 waves (traversal / sqli / forged command / burst) lands at the
// deadline. The player enables layers in WAR-ROOM ▸ CYBER DEFENSE and presses INTERCEPT:
//   - every wave is judged by the SAME simulateAttack() used by the hourly game loop;
//   - blocked / neutralized waves are stopped (canonical stops traversal, WAF or param
//     stops sqli, HMAC stops forged, rate limit stops burst);
//   - breached waves apply the real S5 penalties through applyCyberBreach().
// Blocking all waves rewards +40 XP; skipping is always allowed. Pure, Node-safe, zero-dep.

import { CYBER_DEFENSES, CYBER_EFFECT_TYPES } from './cyber.js';
import { CYBER_ATTACKS, applyCyberBreach, simulateAttack } from './cyberImpact.js';
import { pushAlert } from './alerts.js';
import { addOperatorXp, clamp, round } from './util.js';

export const INCIDENT_ZERO_ID = 'incident_zero';
export const INCIDENT_ZERO_DURATION_MIN = 240; // 4 game hours ≈ 1.1 real minutes at 1×
export const INCIDENT_ZERO_REWARD_XP = 40;
export const INCIDENT_ZERO_WAVES = Object.freeze([
  { attackId: 'traversal' },
  { attackId: 'sqli' },
  { attackId: 'forged' },
  { attackId: 'burst' },
]);
export const INCIDENT_ZERO_STATUSES = Object.freeze(['idle', 'active', 'won', 'lost', 'skipped']);

const intOrNull = (v, lo = 0, hi = 1e9) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.trunc(v))) : null);
const str = (v, max = 24) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Default (inactive) incident block stored on every save as `state.incident`. */
export function defaultIncidentState() {
  return { id: INCIDENT_ZERO_ID, status: 'idle', startedClock: null, deadlineClock: null, resolvedClock: null, result: null, seq: 0 };
}

/** Field-by-field hydration so old saves get an idle block and hostile data is dropped. */
export function hydrateIncident(raw) {
  const out = defaultIncidentState();
  if (!raw || typeof raw !== 'object' || raw.id !== INCIDENT_ZERO_ID) return out;
  if (!INCIDENT_ZERO_STATUSES.includes(raw.status)) return out;
  out.status = raw.status;
  out.startedClock = intOrNull(raw.startedClock);
  out.deadlineClock = intOrNull(raw.deadlineClock);
  out.resolvedClock = intOrNull(raw.resolvedClock);
  out.seq = Math.max(0, intOrNull(raw.seq) || 0);
  if (out.status === 'active' && out.deadlineClock == null) out.deadlineClock = (out.startedClock == null ? 0 : out.startedClock) + INCIDENT_ZERO_DURATION_MIN;
  if (raw.result && typeof raw.result === 'object' && Array.isArray(raw.result.waves)) {
    const total = raw.result.waves.length;
    const waves = raw.result.waves
      .filter((w) => w && typeof w === 'object' && INCIDENT_ZERO_WAVES.some((x) => x.attackId === w.attackId))
      .slice(0, INCIDENT_ZERO_WAVES.length)
      .map((w) => {
        const eff = w.effect && typeof w.effect === 'object' && CYBER_EFFECT_TYPES.includes(w.effect.type)
          ? { type: w.effect.type, value: Math.max(0, intOrNull(w.effect.value) || 0), extra: Math.max(0, intOrNull(w.effect.extra) || 0), detail: str(w.effect.detail, 16) }
          : null;
        return {
          attackId: w.attackId,
          blocked: !!w.blocked,
          verdict: ['allowed', 'blocked', 'neutralized'].includes(w.verdict) ? w.verdict : w.blocked ? 'blocked' : 'allowed',
          layer: str(w.layer, 16) || 'origin',
          code: str(w.code, 32) || 'ok',
          effect: eff,
        };
      });
    if (waves.length) {
      out.result = {
        blockedCount: clamp(intOrNull(raw.result.blockedCount) || 0, 0, waves.length),
        total: waves.length,
        waves,
      };
      if (total < 0) out.result = null;
    }
  }
  if (out.status === 'won' && !out.result) out.status = 'idle';
  return out;
}

/**
 * Arm Incident Zero on a brand-new run: active state, 4 game hours on the clock, and the
 * whole defense stack in cold start (all layers off) so the player has to enable it.
 * Pushes the incoming-attack alert into state.alerts (+ events when given).
 */
export function armIncidentZero(state, seed, events) {
  if (!state || !state.cyber || !state.cyber.defenses) return null;
  const clock = Number.isFinite(state.clockMin) ? Math.max(0, Math.trunc(state.clockMin)) : 0;
  state.incident = {
    id: INCIDENT_ZERO_ID,
    status: 'active',
    startedClock: clock,
    deadlineClock: clock + INCIDENT_ZERO_DURATION_MIN,
    resolvedClock: null,
    result: null,
    seq: 0,
  };
  for (const id of CYBER_DEFENSES) state.cyber.defenses[id] = false;
  state.cyber.rate = { windowStart: 0, count: 0 };
  pushAlert(state, events || null, {
    key: 'INCIDENT_ZERO_START',
    severity: 'critical',
    channel: 'TELEGRAM',
    titleKey: 'alert.incident_zero_start',
    titleParams: { min: INCIDENT_ZERO_DURATION_MIN },
    source: 'cyber',
    cooldownMin: 0,
    force: true,
  });
  return state.incident;
}

/**
 * Resolve the inbound attack against the CURRENT defense stack. Every wave uses the real
 * simulateAttack() verdict; breached waves call applyCyberBreach (real S5 losses + alerts).
 */
export function resolveIncidentZero(state, seed, events) {
  const inc = state && state.incident;
  if (!inc || inc.status !== 'active') return null;
  const clock = Number.isFinite(state.clockMin) ? Math.max(0, Math.trunc(state.clockMin)) : 0;
  const def = (state.cyber && state.cyber.defenses) || {};
  const waves = [];
  for (const wave of INCIDENT_ZERO_WAVES) {
    const verdict = simulateAttack(def, wave.attackId) || { breach: true, verdict: 'allowed', layer: 'origin', code: 'ok' };
    const blocked = !verdict.breach;
    const row = { attackId: wave.attackId, blocked, verdict: verdict.verdict, layer: verdict.layer, code: verdict.code, effect: null };
    if (!blocked && state.cyber && state.cyber.threat) {
      const attack = CYBER_ATTACKS.find((a) => a.id === wave.attackId) || null;
      const br = attack ? applyCyberBreach(state, attack, { source: 'auto', clock, events: events || null }) : null;
      row.effect = br ? { ...br.effect } : null;
    }
    waves.push(row);
  }
  const total = waves.length;
  const blockedCount = waves.filter((w) => w.blocked).length;
  const breach = total - blockedCount;
  const won = breach === 0;
  inc.status = won ? 'won' : 'lost';
  inc.resolvedClock = clock;
  inc.result = { blockedCount, total, waves };
  inc.seq = (inc.seq || 0) + 1;
  state.stats = state.stats || {};
  if (won) {
    state.stats.incidentZeroWins = (state.stats.incidentZeroWins || 0) + 1;
    addOperatorXp(state, INCIDENT_ZERO_REWARD_XP, events || null);
    pushAlert(state, events || null, {
      key: `INCIDENT_ZERO_WON:${clock}`,
      severity: 'info',
      channel: 'SYSTEM',
      titleKey: 'alert.incident_zero_won',
      titleParams: { blocked: blockedCount, total },
      source: 'cyber',
      cooldownMin: 0,
      force: true,
    });
    if (events) events.push({ type: 'toast', code: 'incident_zero_won', params: { blocked: blockedCount, total }, tone: 'info' });
  } else {
    state.stats.incidentZeroLost = (state.stats.incidentZeroLost || 0) + 1;
    pushAlert(state, events || null, {
      key: `INCIDENT_ZERO_LOST:${clock}`,
      severity: 'critical',
      channel: 'TELEGRAM',
      titleKey: 'alert.incident_zero_lost',
      titleParams: { breach, total },
      source: 'cyber',
      cooldownMin: 0,
      force: true,
    });
    if (events) events.push({ type: 'toast', code: 'incident_zero_lost', params: { breach, total }, tone: 'warn' });
  }
  return inc.result;
}

/** Skip the demo (no reward, no penalty). Returns true when an active incident was skipped. */
export function skipIncidentZero(state, seed, events) {
  const inc = state && state.incident;
  if (!inc || inc.status !== 'active') return false;
  inc.status = 'skipped';
  inc.resolvedClock = Number.isFinite(state.clockMin) ? Math.max(0, Math.trunc(state.clockMin)) : 0;
  inc.result = null;
  inc.seq = (inc.seq || 0) + 1;
  state.stats = state.stats || {};
  state.stats.incidentZeroSkipped = (state.stats.incidentZeroSkipped || 0) + 1;
  return true;
}

/** Per-minute tick from stepMinute: the attack lands when the deadline is reached. */
export function stepIncidentZero(state, seed, events) {
  const inc = state && state.incident;
  if (!inc || inc.status !== 'active') return null;
  if (state.clockMin < inc.deadlineClock) return null;
  return resolveIncidentZero(state, seed, events || null);
}

/** How many of the 4 waves the current defenses would stop (for UI chips / tests). */
export function incidentWavePreview(defenses) {
  return INCIDENT_ZERO_WAVES.map((w) => {
    const v = simulateAttack(defenses, w.attackId);
    return { attackId: w.attackId, stopped: !v || !v.breach, verdict: v ? v.verdict : 'allowed', layer: v ? v.layer : 'origin' };
  });
}

/** Seconds of real time left at 1× for a given realMsPerMin (helper for UI/tests). */
export function incidentRealSecondsLeft(clockMin, deadlineClock, realMsPerMin = 280) {
  const gameMin = Math.max(0, (deadlineClock || 0) - (clockMin || 0));
  return round((gameMin * realMsPerMin) / 1000, 1);
}
