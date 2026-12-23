// src/cyberSignal.js — Sprint S23: "Cyber Signal Budget" (a signal budget for cyber noise).
// Pure, Node-safe, zero-dep. The AI is an OBSERVER / SUMMARIZER, never another alarm:
//   - ambient blocked attacks (the daily noise) never alert on their own; they roll up into
//     one feed-only DAILY DIGEST (info, DISCORD channel, no sound, no toast) at 06:00;
//   - near-misses (an attack stopped by one of its REAL stopper layers) count as exposure;
//     one warn feed-only AI SIGNAL alert at most once per ~2 game days;
//   - real breaches stay critical, but repeat auto-breach alerts of the SAME cause are
//     budgeted with a per-cause cooldown (~1 actionable incident per 2 game days) — bench
//     breaches and Incident Zero waves keep their every-time alerts;
//   - the AUTO monitor proposes at most once per cause per cooldown window.
// Signal bookkeeping lives in state.cyber.signal (separate block, old saves hydrate cleanly).
// The signal budget only changes ALERTING; attack chances, penalties and the threat log
// (state.cyber.threat) are untouched.

import { CYBER_ATTACK_STOPPERS } from './cyber.js';
import { pushAlert } from './alerts.js';

/** Attack ids this module understands (kept in sync with CYBER_ATTACK_IDS in cyber.js). */
export const SIGNAL_ATTACK_IDS = Object.freeze(['sqli', 'xss', 'cmdi', 'traversal', 'proto', 'forged', 'burst']);

/** Digest window (1 game day) and the game minute the daily report fires (06:00). */
export const CYBER_SIGNAL_WINDOW_MIN = 1440;
export const CYBER_SIGNAL_DIGEST_AT_MIN = 360;
export const CYBER_SIGNAL_DIGEST_COOLDOWN = 1380; // < 1440 so the next 06:00 always re-arms

/** Near-miss exposure: N real-stopper blocks within the window → one warn, once per cooldown. */
export const CYBER_SIGNAL_EXPOSURE_WINDOW_MIN = 2880; // 2 game days
export const CYBER_SIGNAL_EXPOSURE_MIN = 3;
export const CYBER_SIGNAL_EXPOSURE_COOLDOWN = 2880; // ≤ 1 near-miss warning per ~2 game days

/** Auto breach alert budget: same cause stays quiet for this many game minutes (2 days). */
export const CYBER_SIGNAL_INCIDENT_COOLDOWN = 2880;
/** Breaches of one cause within this window are reported as a single incident. */
export const CYBER_SIGNAL_INCIDENT_WINDOW_MIN = 90;
/** The AUTO monitor proposes the same cause at most once per cooldown window. */
export const CYBER_AI_SIGNAL_COOLDOWN = 2880;

/** Default (inert) signal block stored on every cyber state; mirrored by defaultCyberState(). */
export function defaultCyberSignalState() {
  return {
    lastDigestClock: null,
    lastDigestBlocked: 0,
    lastDigestBreaches: 0,
    lastDigestNear: 0,
    lastExposureClock: null,
    exposureCause: null,
    lastPropose: null,
  };
}

/** Rebuild a clean signal block from arbitrary saved JSON (old saves → all-zero). */
export function hydrateCyberSignal(raw) {
  const out = defaultCyberSignalState();
  if (!raw || typeof raw !== 'object') return out;
  const clockOr = (v) => (Number.isFinite(v) && v >= 0 ? Math.max(0, Math.trunc(v)) : null);
  out.lastDigestClock = clockOr(raw.lastDigestClock);
  for (const k of ['lastDigestBlocked', 'lastDigestBreaches', 'lastDigestNear']) {
    out[k] = Number.isFinite(raw[k]) && raw[k] >= 0 ? Math.min(Math.trunc(raw[k]), 1e9) : 0;
  }
  out.lastExposureClock = clockOr(raw.lastExposureClock);
  out.exposureCause = SIGNAL_ATTACK_IDS.includes(raw.exposureCause) ? raw.exposureCause : null;
  const p = raw.lastPropose;
  if (p && typeof p === 'object' && SIGNAL_ATTACK_IDS.includes(p.attackId) && Number.isFinite(p.atClock) && p.atClock >= 0) {
    out.lastPropose = { attackId: p.attackId, atClock: Math.trunc(p.atClock) };
  }
  return out;
}

/** Self-heal the signal block on a live state (also covers saves hydrated before S23). */
export function ensureCyberSignal(cyber) {
  if (!cyber || typeof cyber !== 'object') return defaultCyberSignalState();
  if (!cyber.signal || typeof cyber.signal !== 'object') cyber.signal = defaultCyberSignalState();
  const s = cyber.signal;
  for (const k of ['lastDigestBlocked', 'lastDigestBreaches', 'lastDigestNear']) {
    if (!Number.isFinite(s[k]) || s[k] < 0) s[k] = 0;
  }
  for (const k of ['lastDigestClock', 'lastExposureClock']) {
    if (!Number.isFinite(s[k]) || s[k] < 0) s[k] = null;
  }
  if (!SIGNAL_ATTACK_IDS.includes(s.exposureCause)) s.exposureCause = null;
  const p = s.lastPropose;
  if (!p || typeof p !== 'object' || !SIGNAL_ATTACK_IDS.includes(p.attackId) || !Number.isFinite(p.atClock) || p.atClock < 0) {
    s.lastPropose = null;
  } else {
    s.lastPropose = { attackId: p.attackId, atClock: Math.max(0, Math.trunc(p.atClock)) };
  }
  return s;
}

/**
 * S23: a near-miss is a BLOCKED attack that was stopped by one of its real stopper layers
 * (the same layers that would have let it through had they been OFF). Parse errors, origin
 * rows and unknown attack ids never count. Returns the stopper id, or null.
 */
export function nearMissOf(entry) {
  if (!entry || entry.breached !== false) return null;
  const stoppers = CYBER_ATTACK_STOPPERS[entry.attackId];
  if (!stoppers || !stoppers.includes(entry.layer)) return null;
  return entry.layer;
}

/**
 * Group breached log rows into incidents: breaches of one cause within `windowMin` game
 * minutes of each other are a single incident. Read-only; oldest group first.
 */
export function incidentGroupsFromLog(log, windowMin = CYBER_SIGNAL_INCIDENT_WINDOW_MIN) {
  const rows = (Array.isArray(log) ? log : [])
    .filter((e) => e && typeof e === 'object' && e.breached === true && SIGNAL_ATTACK_IDS.includes(e.attackId) && Number.isFinite(e.atClock))
    .sort((a, b) => a.atClock - b.atClock);
  const groups = [];
  for (const r of rows) {
    const last = groups[groups.length - 1];
    if (last && last.attackId === r.attackId && r.atClock - last.to <= windowMin) {
      last.count += 1;
      last.to = r.atClock;
    } else {
      groups.push({ attackId: r.attackId, count: 1, from: r.atClock, to: r.atClock });
    }
  }
  return groups;
}

function recentRows(log, from, to) {
  return (Array.isArray(log) ? log : []).filter(
    (e) => e && typeof e === 'object' && Number.isFinite(e.atClock) && e.atClock >= from && e.atClock <= to
  );
}

/**
 * Read-only signal summary over the log rows in the window (or since a fixed clock).
 * Never mutates state and never reads counters, so UI and digest agree with the log.
 */
export function summarizeSignal(cyber, clockMin, opts = {}) {
  const th = (cyber && cyber.threat) || {};
  const now = Number.isFinite(clockMin) ? clockMin : 0;
  const from = Number.isFinite(opts.sinceAt)
    ? opts.sinceAt
    : now - (Number.isFinite(opts.windowMin) ? opts.windowMin : CYBER_SIGNAL_WINDOW_MIN);
  const rows = recentRows(th.log, from, now);
  const breachRows = rows.filter((e) => e.breached === true);
  const blockedRows = rows.filter((e) => e.breached === false);
  const nearMisses = blockedRows.map((e) => ({ entry: e, stopper: nearMissOf(e) })).filter((n) => n.stopper);
  const causeCount = {};
  for (const b of breachRows) causeCount[b.attackId] = (causeCount[b.attackId] || 0) + 1;
  // Ties resolve alphabetically so the top cause never depends on the log order.
  const topCause = Object.keys(causeCount).sort((a, b) => causeCount[b] - causeCount[a] || (a < b ? -1 : 1))[0] || null;
  const nearCount = {};
  for (const n of nearMisses) nearCount[n.entry.attackId] = (nearCount[n.entry.attackId] || 0) + 1;
  const topNearMiss = Object.keys(nearCount).sort((a, b) => nearCount[b] - nearCount[a] || (a < b ? -1 : 1))[0] || null;
  return {
    blocked: blockedRows.length,
    breaches: breachRows.length,
    nearMiss: nearMisses.length,
    topCause,
    topNearMiss,
    incidents: incidentGroupsFromLog(rows, Number.isFinite(opts.incidentWindowMin) ? opts.incidentWindowMin : CYBER_SIGNAL_INCIDENT_WINDOW_MIN),
  };
}

/** Read-only snapshot for the UI, tests and QA (never mutates state). */
export function cyberSignalStatus(state) {
  const cyber = state && state.cyber;
  const sig = (cyber && cyber.signal) || defaultCyberSignalState();
  const clock = state && Number.isFinite(state.clockMin) ? state.clockMin : 0;
  const summary = summarizeSignal(cyber, clock);
  return {
    blocked: summary.blocked,
    breaches: summary.breaches,
    nearMiss: summary.nearMiss,
    topCause: summary.topCause,
    topNearMiss: summary.topNearMiss,
    incidents: summary.incidents,
    exposureCause: sig.exposureCause || null,
    lastDigestClock: Number.isFinite(sig.lastDigestClock) ? sig.lastDigestClock : null,
    lastExposureClock: Number.isFinite(sig.lastExposureClock) ? sig.lastExposureClock : null,
    lastPropose: sig.lastPropose ? { ...sig.lastPropose } : null,
  };
}

/**
 * One game-minute tick of the signal budget (called from stepMinute after the AI monitor).
 * Feed-only by design: both alerts are info/warn on the AI channel and main.js keeps
 * `CYBER_SIGNAL_` events silent (no sound, no toast) — the player reads them, never hears them.
 * Returns the signal it emitted this minute ({ kind: 'digest' | 'exposure', ... }), or null.
 */
export function stepCyberSignal(state, seed, events) {
  const cyber = state && state.cyber;
  if (!cyber || !cyber.threat || state.status !== 'playing') return null;
  const sig = ensureCyberSignal(cyber);
  const clock = state.clockMin;
  const incidentActive = !!(state.incident && state.incident.status === 'active');

  // A) near-miss exposure (checked every minute; the cooldown does the budgeting)
  if (!incidentActive) {
    const lastExp = Number.isFinite(sig.lastExposureClock) ? sig.lastExposureClock : -1e9;
    if (clock - lastExp >= CYBER_SIGNAL_EXPOSURE_COOLDOWN) {
      const nears = recentRows(cyber.threat.log, clock - CYBER_SIGNAL_EXPOSURE_WINDOW_MIN, clock)
        .map((e) => ({ entry: e, stopper: nearMissOf(e) }))
        .filter((n) => n.stopper);
      if (nears.length >= CYBER_SIGNAL_EXPOSURE_MIN) {
        const count = {};
        for (const n of nears) count[n.entry.attackId] = (count[n.entry.attackId] || 0) + 1;
        const attackId = Object.keys(count).sort((a, b) => count[b] - count[a] || (a < b ? -1 : 1))[0];
        const stopper = nears.find((n) => n.entry.attackId === attackId).stopper;
        const alert = pushAlert(state, events || null, {
          key: 'CYBER_SIGNAL_EXPOSURE',
          severity: 'warn',
          channel: 'LINE',
          titleKey: 'alert.cyber_signal_exposure',
          titleParams: { attack: attackId, layer: stopper, n: nears.length },
          source: 'cyber_ai',
          cooldownMin: CYBER_SIGNAL_EXPOSURE_COOLDOWN,
        });
        if (alert) {
          sig.lastExposureClock = clock;
          sig.exposureCause = attackId;
          return { kind: 'exposure', attackId, layer: stopper, near: nears.length };
        }
      }
    }
  }

  // B) daily digest at 06:00 — one feed line that rolls up the last day of noise
  if (clock % CYBER_SIGNAL_WINDOW_MIN !== CYBER_SIGNAL_DIGEST_AT_MIN) return null;
  const since = Number.isFinite(sig.lastDigestClock) && sig.lastDigestClock >= 0
    ? sig.lastDigestClock
    : clock - CYBER_SIGNAL_WINDOW_MIN;
  const summary = summarizeSignal(cyber, clock, { sinceAt: since });
  sig.lastDigestClock = clock;
  sig.lastDigestBlocked = summary.blocked;
  sig.lastDigestBreaches = summary.breaches;
  sig.lastDigestNear = summary.nearMiss;
  pushAlert(state, events || null, {
    key: 'CYBER_SIGNAL_DIGEST',
    severity: 'info',
    channel: 'DISCORD',
    titleKey: 'alert.cyber_signal_digest',
    titleParams: { blocked: summary.blocked, breaches: summary.breaches, near: summary.nearMiss, attack: summary.topCause || null },
    source: 'cyber_ai',
    cooldownMin: CYBER_SIGNAL_DIGEST_COOLDOWN,
  });
  return { kind: 'digest', blocked: summary.blocked, breaches: summary.breaches, nearMiss: summary.nearMiss, topCause: summary.topCause };
}
