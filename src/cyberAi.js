// src/cyberAi.js — Sprint S15e: Cyber AI monitor (MANUAL / AUTO). Pure, Node-safe, zero-dep.
//
// MANUAL is the default: stepCyberAi() returns immediately, so no defense switch, alert or
// counter changes — the baseline simulation is identical to before S15e.
// AUTO: the monitor watches real breaches recorded in state.cyber.threat. When an attack got
// through because the layers that stop it were OFF, it opens a short review window
// (CYBER_AI_REVIEW_MIN game minutes), announces what it saw and what it will do in plain
// language (info alert on the TELEGRAM channel), then re-enables exactly those layers and
// announces the fix. Every step lands in state.cyber.ai.decisions (newest first).
// OVERRIDE hands control straight back to the player: switch to MANUAL, drop any pending
// review and revert the layers the AI switched on (where they are still ON).

import {
  CYBER_AI_MODES,
  CYBER_AI_REVIEW_MIN,
  CYBER_AI_LOG_MAX,
  CYBER_ATTACK_IDS,
  CYBER_DEFENSES,
  defaultCyberAiState,
  openCyberDefenseFixes,
  setDefense,
} from './cyber.js';
import { pushAlert } from './alerts.js';
import { CYBER_AI_SIGNAL_COOLDOWN, ensureCyberSignal } from './cyberSignal.js';

function ensureAi(cyber) {
  if (!cyber.ai || typeof cyber.ai !== 'object') cyber.ai = defaultCyberAiState();
  const ai = cyber.ai;
  if (!CYBER_AI_MODES.includes(ai.mode)) ai.mode = 'manual';
  if (!Array.isArray(ai.decisions)) ai.decisions = [];
  if (!Number.isFinite(ai.seenBreaches) || ai.seenBreaches < 0) ai.seenBreaches = 0;
  return ai;
}

/** Append one decision (newest first, capped) and return the stored copy. */
function pushDecision(ai, d) {
  const entry = {
    atClock: Math.max(0, Math.trunc(Number(d.atClock) || 0)),
    kind: d.kind,
    attackId: CYBER_ATTACK_IDS.includes(d.attackId) ? d.attackId : null,
    layers: Array.isArray(d.layers) ? d.layers.filter((id) => CYBER_DEFENSES.includes(id)) : [],
  };
  ai.decisions.unshift(entry);
  if (ai.decisions.length > CYBER_AI_LOG_MAX) ai.decisions.length = CYBER_AI_LOG_MAX;
  return entry;
}

/** Read-only snapshot for the UI, tests and QA (never mutates state). */
export function cyberAiStatus(state) {
  const cyber = state && state.cyber;
  const src = (cyber && cyber.ai) || defaultCyberAiState();
  const clock = state && Number.isFinite(state.clockMin) ? state.clockMin : 0;
  const p = src.pending;
  return {
    mode: src.mode === 'auto' ? 'auto' : 'manual',
    pending: p
      ? {
          attackId: p.attackId,
          atClock: p.atClock,
          dueClock: p.dueClock,
          layers: [...p.layers],
          source: p.source,
          remainingMin: Math.max(0, Math.trunc(p.dueClock - clock)),
        }
      : null,
    lastFix: src.lastFix ? { atClock: src.lastFix.atClock, attackId: src.lastFix.attackId, layers: [...src.lastFix.layers] } : null,
    seenBreaches: src.seenBreaches || 0,
    decisions: (Array.isArray(src.decisions) ? src.decisions : []).map((d) => ({
      atClock: d.atClock,
      kind: d.kind,
      attackId: d.attackId,
      layers: [...d.layers],
    })),
  };
}

/**
 * Switch the monitor between MANUAL and AUTO (player action; no alerts, no simulation side
 * effects). Entering AUTO starts watching from the current breach count, so old breaches are
 * never re-litigated. Leaving AUTO cancels a pending review (logged as a `cancel` decision)
 * and drops any revertible fix.
 */
export function setCyberAiMode(state, mode) {
  const cyber = state && state.cyber;
  if (!cyber || !cyber.defenses || !CYBER_AI_MODES.includes(mode)) return { ok: false, reason: 'bad_mode' };
  const ai = ensureAi(cyber);
  if (ai.mode === mode) return { ok: true, changed: false, mode, pendingCanceled: false };
  const prev = ai.mode;
  const clock = Number.isFinite(state.clockMin) ? state.clockMin : 0;
  ai.mode = mode;
  let pendingCanceled = false;
  if (mode === 'auto') {
    const th = cyber.threat || {};
    ai.seenBreaches = Number(th.breaches) || 0;
    ai.pending = null;
    ai.lastFix = null;
  } else {
    if (ai.pending) {
      pendingCanceled = true;
      pushDecision(ai, { atClock: clock, kind: 'cancel', attackId: ai.pending.attackId, layers: [...ai.pending.layers] });
    }
    ai.pending = null;
    ai.lastFix = null;
  }
  return { ok: true, changed: true, mode, prev, pendingCanceled };
}

/**
 * Player override: only while AUTO is active. Switches to MANUAL, drops any pending review,
 * reverts the layers the AI switched on (only those still ON) and records an `override`
 * decision. Returns { ok, reverted, layers, decision }.
 */
export function overrideCyberAi(state) {
  const cyber = state && state.cyber;
  if (!cyber || !cyber.defenses) return { ok: false, reason: 'no_cyber' };
  const ai = ensureAi(cyber);
  if (ai.mode !== 'auto') return { ok: false, reason: 'not_auto' };
  const clock = Number.isFinite(state.clockMin) ? state.clockMin : 0;
  const reverted = [];
  const fix = ai.lastFix;
  if (fix && Array.isArray(fix.layers)) {
    for (const id of fix.layers) {
      if (CYBER_DEFENSES.includes(id) && cyber.defenses[id] === true) {
        setDefense(cyber, id, false);
        reverted.push(id);
      }
    }
  }
  const pending = ai.pending;
  const attackId = fix && fix.attackId ? fix.attackId : pending ? pending.attackId : null;
  ai.mode = 'manual';
  ai.pending = null;
  ai.lastFix = null;
  const decision = pushDecision(ai, { atClock: clock, kind: 'override', attackId, layers: [...reverted] });
  return { ok: true, changed: true, mode: 'manual', reverted: [...reverted], layers: [...reverted], decision, hadPending: !!pending, attackId };
}

/**
 * One game-minute tick of the AI monitor (called from stepMinute right after the cyber threat
 * roll). Returns the decision it took this minute, or null. A strict no-op in MANUAL.
 *   - due review → re-enable the still-missing stoppers (`fix` + info alert + toast event) or
 *     log `clear` when the layers are already back ON;
 *   - unhandled breach → open a review window (`propose` + info alert).
 */
export function stepCyberAi(state, seed, events) {
  const cyber = state && state.cyber;
  const ai = cyber && cyber.ai;
  const th = cyber && cyber.threat;
  if (!cyber || !ai || !th || state.status !== 'playing') return null;
  if (ai.mode !== 'auto') return null;
  const clock = state.clockMin;

  // 1) review window elapsed → act on what is still missing
  if (ai.pending) {
    if (clock < ai.pending.dueClock) return null;
    const p = ai.pending;
    const missing = openCyberDefenseFixes(cyber.defenses, p.attackId);
    ai.pending = null;
    if (!missing.length) {
      const decision = pushDecision(ai, { atClock: clock, kind: 'clear', attackId: p.attackId, layers: [] });
      return { kind: 'clear', attackId: p.attackId, layers: [], decision };
    }
    for (const id of missing) setDefense(cyber, id, true);
    ai.lastFix = { atClock: clock, attackId: p.attackId, layers: [...missing] };
    const decision = pushDecision(ai, { atClock: clock, kind: 'fix', attackId: p.attackId, layers: missing });
    pushAlert(state, events || null, {
      key: `CYBER_AI_FIX:${clock}:${p.attackId}`,
      severity: 'info',
      channel: 'TELEGRAM',
      titleKey: 'alert.cyber_ai_fix',
      titleParams: { kind: p.attackId, layers: [...missing], minutes: CYBER_AI_REVIEW_MIN, source: p.source },
      source: 'cyber_ai',
      cooldownMin: 0,
    });
    return { kind: 'fix', attackId: p.attackId, layers: missing, decision };
  }

  // 2) a new breach since the last review → open a review window for the newest one
  const breaches = Number(th.breaches) || 0;
  if (breaches <= (Number(ai.seenBreaches) || 0)) return null;
  const entry = Array.isArray(th.log) ? th.log.find((e) => e && e.breached === true) : null;
  ai.seenBreaches = breaches;
  if (!entry || !CYBER_ATTACK_IDS.includes(entry.attackId)) return null;
  const missing = openCyberDefenseFixes(cyber.defenses, entry.attackId);
  if (!missing.length) return null;
  const source = entry.source === 'bench' ? 'bench' : 'auto';
  // S23: the AI proposes the same cause at most once per cooldown window — repeated
  // breaches of an already-announced cause stay in the digest instead of re-alarming.
  const sig = ensureCyberSignal(cyber);
  if (sig.lastPropose && sig.lastPropose.attackId === entry.attackId && clock - sig.lastPropose.atClock < CYBER_AI_SIGNAL_COOLDOWN) {
    return null;
  }
  sig.lastPropose = { attackId: entry.attackId, atClock: clock };
  ai.pending = {
    attackId: entry.attackId,
    atClock: clock,
    dueClock: clock + CYBER_AI_REVIEW_MIN,
    layers: [...missing],
    source,
  };
  const decision = pushDecision(ai, { atClock: clock, kind: 'propose', attackId: entry.attackId, layers: missing });
  pushAlert(state, events || null, {
    key: `CYBER_AI_PROPOSE:${clock}:${entry.attackId}`,
    severity: 'info',
    channel: 'TELEGRAM',
    titleKey: 'alert.cyber_ai_propose',
    titleParams: { kind: entry.attackId, layers: [...missing], minutes: CYBER_AI_REVIEW_MIN, source },
    source: 'cyber_ai',
    cooldownMin: 0,
  });
  return { kind: 'propose', attackId: entry.attackId, layers: missing, decision };
}
