// src/directives.js — S15d: Base Directives (opt-in contracts) — pure logic, Node-safe.
//
// Players get contract offers starting Day 10 (every 3 days), and faster after Day 20 (every 2 days).
// Offers are deterministic from (worldSeed, day) — never from state.rng — and cost nothing until the
// player ACCEPTS one. When nothing is accepted, the only state written is `state.directives` (offers,
// expiry history, counters); no stats, no alerts, no rng → headless sim numbers stay identical.
//
// Accepting a contract starts a timed objective (progress driven by real game state). At the
// deadline it either pays a real reward (XP / food / feed / battery charge) or applies a real
// penalty (stress / food), writes the numbers to the alert feed and to `directives.history`.

import { pushAlert } from './alerts.js';
import { addOperatorXp, clamp, dayOf, minuteOfDay } from './util.js';

export const DIRECTIVE_START_DAY = 10;
export const DIRECTIVE_FAST_DAY = 20; // offers tighten to every 2 days after this
export const DIRECTIVE_OFFER_HOUR = 8; // first offer minute-of-day (08:00)
export const DIRECTIVE_OFFER_TTL_MIN = 1440; // 24h to accept or decline
export const MAX_DIRECTIVE_HISTORY = 12;

/**
 * Contract deck. Every entry is a real objective with a measurable goal and real effects:
 *   goal.kind:
 *     food_delta  — (kcalDry + kcalFresh) must grow by `target` from the baseline at accept time
 *     no_blackout — zero inverter blackouts for the whole contract
 *     stress_cap  — operator stress must be <= target at the deadline
 *     no_breach   — zero successful cyber breaches for the whole contract
 *     drill       — complete at least `target` restore drills
 *   reward  — paid on success (all gains)
 *   penalty — applied on failure (stress is a loss, everything else is subtracted)
 */
export const DIRECTIVE_DEFS = Object.freeze([
  {
    id: 'stockpile',
    days: 3,
    goal: { kind: 'food_delta', target: 5000 },
    reward: { xp: 120, kcalFresh: 2000 },
    penalty: { stress: 10, kcalDry: 2500 },
  },
  {
    id: 'blackout_free',
    days: 3,
    goal: { kind: 'no_blackout', target: 0 },
    reward: { xp: 140, kcalDry: 5000 },
    penalty: { kcalDry: 3000, stress: 8 },
  },
  {
    id: 'steady_hands',
    days: 3,
    goal: { kind: 'stress_cap', target: 40 },
    reward: { xp: 100, batterySoc: 8 },
    penalty: { stress: 10 },
  },
  {
    id: 'cyber_shield',
    days: 3,
    goal: { kind: 'no_breach', target: 0 },
    reward: { xp: 160, kcalDry: 4000 },
    penalty: { kcalDry: 3500, stress: 8 },
  },
  {
    id: 'field_drill',
    days: 3,
    goal: { kind: 'drill', target: 1 },
    reward: { xp: 110, feedKg: 6 },
    penalty: { kcalDry: 2000 },
  },
  // S42: mid-game contracts join the deck once the run is long enough to make them fair.
  {
    id: 'harvest_push',
    days: 3,
    minDay: 18,
    goal: { kind: 'harvest', target: 3 },
    reward: { xp: 150, kcalDry: 4000 },
    penalty: { kcalDry: 3500, stress: 10 },
  },
  {
    id: 'crisis_ready',
    days: 3,
    minDay: 24,
    goal: { kind: 'crisis_handled', target: 2 },
    reward: { xp: 180, feedKg: 8 },
    penalty: { kcalDry: 4500, stress: 12 },
  },
]);

const DEF_BY_ID = new Map(DIRECTIVE_DEFS.map((d) => [d.id, d]));

export function getDirectiveDef(id) {
  return DEF_BY_ID.get(id) || null;
}

/** Fresh directives state (opt-in: nothing active, nothing accepted). */
export function defaultDirectivesState() {
  return {
    active: null,
    offer: null,
    history: [],
    nextOfferDay: DIRECTIVE_START_DAY,
    completed: 0,
    failed: 0,
    declined: 0,
    expired: 0,
  };
}

/** Defensive fill / repair for saves created before S15d. Never throws. */
export function hydrateDirectives(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const out = { ...defaultDirectivesState(), ...d };
  if (!Array.isArray(out.history)) out.history = [];
  out.history = out.history.filter((h) => h && typeof h === 'object').slice(0, MAX_DIRECTIVE_HISTORY);
  if (out.offer && (!out.offer.id || !getDirectiveDef(out.offer.defId) || !Number.isFinite(out.offer.expiresClock))) out.offer = null;
  if (out.active) {
    const a = out.active;
    if (!a.id || !getDirectiveDef(a.defId) || !Number.isFinite(a.deadlineClock) || !a.baseline || typeof a.baseline !== 'object') out.active = null;
  }
  for (const k of ['nextOfferDay', 'completed', 'failed', 'declined', 'expired']) {
    if (!Number.isFinite(out[k])) out[k] = defaultDirectivesState()[k];
  }
  out.nextOfferDay = Math.max(DIRECTIVE_START_DAY, Math.floor(out.nextOfferDay));
  return out;
}

/** Stable 0..1 hash from (seed, day, salt). */
function hash3(seed, day, salt) {
  const x = Math.sin((Number(seed) || 0) * 0.731 + (Number(day) || 0) * 97.13 + salt * 13.7 + 19.19) * 43758.5453;
  return x - Math.floor(x);
}

/** The day the next offer slot falls on after `day` (Day 10 → 13 → 16 → 19 → 21 → 23 …). */
export function nextOfferDayFor(day) {
  const d = Math.max(1, Math.floor(Number(day) || 1));
  if (d < DIRECTIVE_START_DAY) return DIRECTIVE_START_DAY;
  // S42: every 2 days from Day 10 (10 → 12 → 14 → 16 …) so mid-game pressure stays steady.
  return d + 2;
}

/** Deterministic contract for a given (worldSeed, day); never repeats the last contract twice in a row. */
export function directiveDefFor(worldSeed, day, lastDefId = null) {
  // S42: the deck grows at mid-game — contracts with minDay join once the run reaches that day.
  const pool = DIRECTIVE_DEFS.filter((d) => !d.minDay || day >= d.minDay);
  const n = pool.length;
  let idx = Math.floor(hash3(worldSeed, day, 5.3) * n) % n;
  if (lastDefId && pool[idx].id === lastDefId) idx = (idx + 1) % n;
  return pool[idx];
}

/** Effect list from a reward/penalty record → [{ k, v }] with positive magnitudes. */
export function directiveEffects(def, ok) {
  const rec = (ok ? def.reward : def.penalty) || {};
  return Object.keys(rec)
    .filter((k) => Number.isFinite(rec[k]) && rec[k] !== 0)
    .map((k) => ({ k, v: rec[k] }));
}

export function applyEffect(state, k, signed, events) {
  if (k === 'xp') {
    if (signed > 0) addOperatorXp(state, signed, events);
    return;
  }
  if (k === 'kcalDry') state.food.kcalDry = Math.max(0, state.food.kcalDry + signed);
  else if (k === 'kcalFresh') state.food.kcalFresh = Math.max(0, state.food.kcalFresh + signed);
  else if (k === 'feedKg') {
    const L = state.farm.livestock;
    L.feedKg = clamp(L.feedKg + signed, 0, L.feedMaxKg != null ? L.feedMaxKg : 999);
  } else if (k === 'batterySoc') state.energy.battery.soc = clamp(state.energy.battery.soc + signed, 0, 100);
  else if (k === 'stress') state.operator.stress = clamp(state.operator.stress + signed, 0, 100);
}

/**
 * Live progress of the active contract against the current state.
 * Returns { ok, current, target, frac, breached } — `frac` is 0..1 for the bar, `breached` flips
 * immediately for "must never happen" goals (a blackout / breach fails the spirit of the contract at once).
 */
export function directiveProgress(state, active) {
  if (!active) return null;
  const def = getDirectiveDef(active.defId);
  if (!def) return null;
  const g = def.goal;
  const b = active.baseline || {};
  const st = state.stats || {};
  if (g.kind === 'food_delta') {
    const current = Math.round(state.food.kcalDry + state.food.kcalFresh - (b.foodTotal || 0));
    return { ok: current >= g.target, current, target: g.target, frac: clamp(current / g.target, 0, 1), breached: false };
  }
  if (g.kind === 'no_blackout') {
    const current = (st.blackouts || 0) - (b.blackouts || 0);
    return { ok: current <= 0, current, target: 0, frac: current <= 0 ? 1 : 0, breached: current > 0 };
  }
  if (g.kind === 'no_breach') {
    const current = (st.cyberBreaches || 0) - (b.cyberBreaches || 0);
    return { ok: current <= 0, current, target: 0, frac: current <= 0 ? 1 : 0, breached: current > 0 };
  }
  if (g.kind === 'stress_cap') {
    const current = Math.round(state.operator.stress);
    const ok = current <= g.target;
    return { ok, current, target: g.target, frac: clamp((100 - current) / (100 - g.target), 0, 1), breached: false };
  }
  if (g.kind === 'drill') {
    const current = (st.drills || 0) - (b.drills || 0);
    return { ok: current >= g.target, current, target: g.target, frac: clamp(current / g.target, 0, 1), breached: false };
  }
  if (g.kind === 'harvest') {
    const current = (st.harvests || 0) - (b.harvests || 0);
    return { ok: current >= g.target, current, target: g.target, frac: clamp(current / g.target, 0, 1), breached: false };
  }
  if (g.kind === 'crisis_handled') {
    const current = (st.crisesHandled || 0) - (b.crisesHandled || 0);
    return { ok: current >= g.target, current, target: g.target, frac: clamp(current / g.target, 0, 1), breached: false };
  }
  return { ok: false, current: 0, target: 0, frac: 0, breached: false };
}

function baselineFor(state) {
  const st = state.stats || {};
  return {
    foodTotal: Math.round(state.food.kcalDry + state.food.kcalFresh),
    blackouts: st.blackouts || 0,
    cyberBreaches: st.cyberBreaches || 0,
    drills: st.drills || 0,
    harvests: st.harvests || 0,
    crisesHandled: st.crisesHandled || 0,
    acceptedClock: state.clockMin,
  };
}

/** Accept the pending offer → becomes the active contract. Opt-in: this is the first effect on the run. */
export function acceptDirective(state, seed, offerId) {
  const events = [];
  const d = state.directives;
  const offer = d && d.offer;
  if (!offer) return { ok: false, reason: 'none', events };
  if (offerId && offer.id !== offerId) return { ok: false, reason: 'stale', events };
  const def = getDirectiveDef(offer.defId);
  if (!def) {
    d.offer = null;
    return { ok: false, reason: 'unknown', events };
  }
  const clock = state.clockMin;
  d.active = {
    id: offer.id,
    defId: def.id,
    offeredDay: offer.offeredDay,
    acceptedClock: clock,
    deadlineClock: clock + def.days * 1440,
    baseline: baselineFor(state),
  };
  d.offer = null;
  pushAlert(state, events, {
    key: `DIRECTIVE_ACCEPTED:${offer.id}`,
    severity: 'info',
    channel: 'DISCORD',
    titleKey: 'alert.directive_accepted',
    titleParams: { directive: def.id, day: dayOf(clock + def.days * 1440) },
    source: 'directive',
    cooldownMin: 0,
  });
  events.push({ type: 'directive', kind: 'accepted', defId: def.id, id: offer.id });
  return { ok: true, def, events };
}

/** Decline the pending offer (the next slot is already scheduled). */
export function declineDirective(state, seed, offerId) {
  const events = [];
  const d = state.directives;
  const offer = d && d.offer;
  if (!offer) return { ok: false, reason: 'none', events };
  if (offerId && offer.id !== offerId) return { ok: false, reason: 'stale', events };
  const def = getDirectiveDef(offer.defId);
  d.offer = null;
  d.declined += 1;
  d.history.unshift({
    id: offer.id,
    defId: offer.defId,
    result: 'declined',
    acceptedClock: null,
    resolvedClock: state.clockMin,
    gains: [],
    losses: [],
  });
  if (d.history.length > MAX_DIRECTIVE_HISTORY) d.history.length = MAX_DIRECTIVE_HISTORY;
  if (def) {
    pushAlert(state, events, {
      key: `DIRECTIVE_DECLINED:${offer.id}`,
      severity: 'info',
      channel: 'DISCORD',
      titleKey: 'alert.directive_declined',
      titleParams: { directive: def.id },
      source: 'directive',
      cooldownMin: 0,
    });
  }
  events.push({ type: 'directive', kind: 'declined', defId: offer.defId, id: offer.id });
  return { ok: true, events };
}

/** Evaluate the active contract at its deadline, apply reward or penalty, log + alert. */
export function finishDirective(state, seed, events, forced = null) {
  const d = state.directives;
  const active = d && d.active;
  if (!active) return null;
  const def = getDirectiveDef(active.defId);
  const clock = state.clockMin;
  const prog = directiveProgress(state, active);
  const ok = forced === 'completed' ? true : forced === 'failed' ? false : !!(prog && prog.ok);
  const effects = directiveEffects(def, ok);
  // Losses are stored signed for display: stock/battery go down (−), stress goes up (+).
  const signed = ok ? effects : effects.map((e) => ({ k: e.k, v: e.k === 'stress' ? e.v : -e.v }));
  if (ok) {
    for (const e of effects) applyEffect(state, e.k, e.v, events);
    d.completed += 1;
  } else {
    for (const e of effects) applyEffect(state, e.k, e.k === 'stress' ? e.v : -e.v, events);
    d.failed += 1;
  }
  const entry = {
    id: active.id,
    defId: def.id,
    result: ok ? 'completed' : 'failed',
    acceptedClock: active.acceptedClock,
    resolvedClock: clock,
    gains: ok ? effects : [],
    losses: ok ? [] : signed,
  };
  d.history.unshift(entry);
  if (d.history.length > MAX_DIRECTIVE_HISTORY) d.history.length = MAX_DIRECTIVE_HISTORY;
  d.active = null;
  // S42: a new offer may arrive the day after a contract closes (contract 3 days + 1 day gap).
  d.nextOfferDay = Math.max(d.nextOfferDay, dayOf(clock) + 1);
  pushAlert(state, events, {
    key: `DIRECTIVE_${ok ? 'DONE' : 'FAILED'}:${active.id}`,
    severity: ok ? 'info' : 'warn',
    channel: 'DISCORD',
    titleKey: ok ? 'alert.directive_done' : 'alert.directive_failed',
    titleParams: ok ? { directive: def.id, gains: entry.gains } : { directive: def.id, losses: entry.losses },
    source: 'directive',
    cooldownMin: 0,
  });
  events.push({ type: 'directive', kind: ok ? 'completed' : 'failed', defId: def.id, id: active.id, gains: entry.gains, losses: entry.losses });
  return entry;
}

/**
 * Per-minute tick. Creates offers on schedule, expires stale offers, and closes the active
 * contract at its deadline. Never touches stats / alerts unless a contract was accepted.
 */
export function stepDirectives(state, seed, events) {
  if (!state.directives || typeof state.directives !== 'object') state.directives = defaultDirectivesState();
  const d = state.directives;
  const clock = state.clockMin;
  const day = dayOf(clock);

  // 1) close the active contract when its deadline arrives
  if (d.active && clock >= d.active.deadlineClock) {
    finishDirective(state, seed, events);
  }

  // 2) an unanswered offer expires quietly after its TTL (no alert → sim stays untouched)
  if (d.offer && clock >= d.offer.expiresClock) {
    const offer = d.offer;
    d.offer = null;
    d.expired += 1;
    d.history.unshift({
      id: offer.id,
      defId: offer.defId,
      result: 'expired',
      acceptedClock: null,
      resolvedClock: clock,
      gains: [],
      losses: [],
    });
    if (d.history.length > MAX_DIRECTIVE_HISTORY) d.history.length = MAX_DIRECTIVE_HISTORY;
    if (events) events.push({ type: 'directive', kind: 'expired', defId: offer.defId, id: offer.id });
  }

  // 3) new offer on schedule (only when no contract is running and nothing is pending)
  if (!d.active && !d.offer && day >= DIRECTIVE_START_DAY && day >= d.nextOfferDay && minuteOfDay(clock) >= DIRECTIVE_OFFER_HOUR * 60) {
    const lastDefId = d.history.length ? d.history[0].defId : null;
    const worldSeed = (state.meta && state.meta.worldSeed) || 0;
    const def = directiveDefFor(worldSeed, day, lastDefId);
    d.offer = {
      id: `dir:${day}:${def.id}`,
      defId: def.id,
      offeredDay: day,
      offeredClock: clock,
      expiresClock: clock + DIRECTIVE_OFFER_TTL_MIN,
      deadlineDay: day + def.days,
    };
    d.nextOfferDay = nextOfferDayFor(day);
    if (events) events.push({ type: 'directive', kind: 'offer', defId: def.id, id: d.offer.id });
  }
  return d;
}
