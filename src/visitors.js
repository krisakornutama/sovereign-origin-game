// src/visitors.js — S16c: visitors with intent, clue clips, trust and event chains.
//
// Pure logic (Node-safe, no DOM): every visitor arrival is tied to the deterministic CAM-01
// "visitor" schedule in src/camera.js (one regular midday visitor per day + a rare early one).
// The visitor's identity comes from a small rotating cast — each persona has a visible trait
// (kind / needy / unknown), a hidden intent (benign / neutral / hostile), a look for the canvas
// and a noisy clue distribution. Two consecutive visits never use the same regular persona.
//
// Clues played in the arrival clip (drawn live on the CCTV canvas + listed as a description):
//   feed  — scatters feed / shares food      (mostly friendly — but a hostile occasionally fakes it)
//   help  — holds out a hand asking for help (mostly needy, could be either intent)
//   scout — eyes the gate latch and camera   (mostly hostile, but a shy forager does it too)
// S16d balance: friend gifts were trimmed ~25 % and a hostile robbery now costs more (first
// visit vs. emboldened return), so greeting every visitor is clearly worse than reading the clues.
// Every visit shows a primary clue at ~22 % of the clip and a second clue 45 % of the time at ~60 %.
//
// Player decisions from the WAR-ROOM card (deadline 60 min after arrival):
//   greet     — benign/neutral personas reward trust (first gift → returning gift → bonded gift),
//               hostile personas rob (first visit light, a returning robber is emboldened → heavy)
//   turn_away — always safe; cools benign/neutral trust by 1, or makes a hostile lose interest by 1
//   timeout   — the visitor leaves without an answer: no effect at all (headless sims stay neutral)
// While a crisis is active the stay is frozen. `state.visitors` hydrates defensively so old saves
// keep working without bumping SAVE_VERSION.

import { camSchedule, cameraLive, regularVisitorId, s71TimeFx } from './camera.js';
import { pushAlert } from './alerts.js';
import { addOperatorXp, clamp, dayOf } from './util.js';
import { visitorNarrative, visitorResultEchoKey } from './originStory.js'; // Scope M: context narrative snapshot
import { addEvidence, bumpFlag, recordGateChoice, setFlag } from './storyState.js'; // P1: gate posture, flags, clue evidence

export const MAX_VISITOR_LOG = 16;
export const VISITOR_DEADLINE_MIN = 60; // how long a visitor waits at the gate before leaving
export const VISITOR_CLUE_AT = [0.22, 0.6]; // progress inside the arrival clip where clues play
export const VISITOR_SECOND_CLUE_CHANCE = 0.45;
export const VISITOR_CLIP_MS = 3600; // arrival clip playback length (loops, drawn live on the CCTV canvas)
export const VISITOR_TRAITS = ['kind', 'needy', 'unknown'];
export const VISITOR_INTENTS = ['benign', 'neutral', 'hostile'];
export const VISITOR_CLUES = ['feed', 'help', 'scout'];
export const VISITOR_CHOICES = ['greet', 'turn_away'];
export const VISITOR_MAX_TRUST = 2;

/**
 * Regular cast. Each visit shows one persona; outcomes are indexed by stage:
 *   benign/neutral → stage 0 first meet, 1 returning (trust ≥ 1), 2 bonded (trust ≥ 2)
 *   hostile        → stage 0 scouting, 1 emboldened after a previous successful robbery (heat 1)
 * Effect ops: [key, value] where key ∈ hp / stress / stamina / xp / kcalDry / kcalFresh / parts
 * or dryPct (percent of the dry stores at the moment of the choice, negative = stolen; a negative
 * kcalDry that cannot be covered by dry stores spills over into fresh food).
 */
export const VISITOR_CAST = [
  {
    id: 'mae',
    trait: 'kind',
    intent: 'benign',
    rare: false,
    look: { hat: 'scarf', item: 'basket', build: 0.95 },
    clueWeights: { feed: 0.65, help: 0.3, scout: 0.05 },
    outcomes: [
      [['kcalFresh', 700], ['stress', -3], ['xp', 3]],
      [['kcalFresh', 850], ['kcalDry', 400], ['stress', -4], ['xp', 5]],
      [['kcalFresh', 800], ['kcalDry', 500], ['parts', 1], ['stress', -4], ['xp', 8]],
    ],
  },
  {
    id: 'somsak',
    trait: 'kind',
    intent: 'neutral',
    rare: false,
    look: { hat: 'cap', item: 'pack', build: 1.05 },
    clueWeights: { feed: 0.45, help: 0.35, scout: 0.2 },
    outcomes: [
      [['kcalDry', 300], ['stress', -2], ['xp', 2]],
      [['kcalDry', 550], ['kcalFresh', 250], ['xp', 4]],
      [['kcalDry', 700], ['kcalFresh', 300], ['xp', 6]],
    ],
  },
  {
    id: 'tao',
    trait: 'needy',
    intent: 'benign',
    rare: false,
    look: { hat: 'none', item: 'toolroll', build: 0.9 },
    clueWeights: { help: 0.65, feed: 0.15, scout: 0.2 },
    outcomes: [
      [['parts', 1], ['stress', -2], ['xp', 4]],
      [['parts', 2], ['kcalDry', 300], ['stress', -3], ['xp', 6]],
      [['parts', 2], ['kcalDry', 450], ['stress', -4], ['xp', 8]],
    ],
  },
  {
    id: 'fah',
    trait: 'needy',
    intent: 'hostile',
    rare: false,
    look: { hat: 'hood', item: 'sack', build: 0.88 },
    clueWeights: { help: 0.65, feed: 0.05, scout: 0.3 },
    outcomes: [
      [['dryPct', -8], ['kcalDry', -600], ['parts', -1], ['stress', 10], ['hp', -4]],
      [['dryPct', -15], ['kcalDry', -1500], ['parts', -2], ['stress', 16], ['hp', -7]],
    ],
  },
  {
    id: 'kosin',
    trait: 'unknown',
    intent: 'benign',
    rare: false,
    look: { hat: 'brim', item: 'forage', build: 1.0 },
    clueWeights: { scout: 0.5, feed: 0.4, help: 0.1 },
    outcomes: [
      [['kcalFresh', 500], ['stress', -2], ['xp', 4]],
      [['kcalFresh', 700], ['kcalDry', 300], ['stress', -3], ['xp', 6]],
      [['kcalFresh', 700], ['kcalDry', 400], ['parts', 1], ['stress', -4], ['xp', 8]],
    ],
  },
  {
    id: 'hood',
    trait: 'unknown',
    intent: 'hostile',
    rare: false,
    look: { hat: 'hood', item: 'none', build: 1.02 },
    clueWeights: { scout: 0.72, feed: 0.04, help: 0.24 },
    outcomes: [
      [['dryPct', -11], ['kcalDry', -1000], ['parts', -2], ['stress', 12], ['hp', -5]],
      [['dryPct', -20], ['kcalDry', -2600], ['parts', -3], ['stress', 20], ['hp', -9]],
    ],
  },
];

/** Rare morning visitor (only on camera.js's rare 08:00 visitor window). */
export const RARE_VISITOR_CAST = [
  {
    id: 'courier',
    trait: 'unknown',
    intent: 'neutral',
    rare: true,
    look: { hat: 'cap', item: 'crate', build: 1.0 },
    clueWeights: { help: 0.5, feed: 0.3, scout: 0.2 },
    outcomes: [[['parts', 2], ['kcalDry', 1200], ['kcalFresh', 500], ['stress', -4], ['xp', 10]]],
  },
];

const CAST_BY_ID = Object.fromEntries([...VISITOR_CAST, ...RARE_VISITOR_CAST].map((p) => [p.id, p]));

/** Stable pseudo-random 0..1 from a number (same family as camera.js / homeEvents.js). */
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Persona definition by id, or null. */
export function visitorPersona(id) {
  return CAST_BY_ID[id] || null;
}

/** Weighted clue pick: fixed clue order so the result is deterministic for a given roll. */
function pickClue(weights, roll, exclude = null) {
  let total = 0;
  for (const c of VISITOR_CLUES) if (c !== exclude) total += weights[c] || 0;
  if (total <= 0) return VISITOR_CLUES.find((c) => c !== exclude) || 'help';
  let acc = 0;
  for (const c of VISITOR_CLUES) {
    if (c === exclude) continue;
    acc += (weights[c] || 0) / total;
    if (roll < acc) return c;
  }
  let best = null;
  for (const c of VISITOR_CLUES) {
    if (c === exclude) continue;
    if (!best || (weights[c] || 0) > (weights[best] || 0)) best = c;
  }
  return best || 'help';
}

/** Regular (non-rare) cast pick for a day — same deterministic pick as camSchedule (S71: shared). */
function regularPick(seed, day) {
  return CAST_BY_ID[regularVisitorId(seed, day)] || VISITOR_CAST[0];
}

/** Deterministic clue schedule for one visit (primary + optional secondary, never equal). */
export function visitorCluesFor(persona, worldSeed, day, slot) {
  const seed = Number(worldSeed) || 0;
  const roll1 = hash(seed * 4.13 + day * 23.71 + 11.3 + slot * 5.7);
  const primary = pickClue(persona.clueWeights, roll1);
  const clues = [{ id: primary, at: VISITOR_CLUE_AT[0] }];
  const roll2 = hash(seed * 6.29 + day * 41.3 + 17.9 + slot * 3.1);
  if (roll2 < VISITOR_SECOND_CLUE_CHANCE) {
    const roll3 = hash(seed * 8.47 + day * 13.63 + 29.1 + slot * 7.9);
    const secondary = pickClue(persona.clueWeights, roll3, primary);
    clues.push({ id: secondary, at: VISITOR_CLUE_AT[1] });
  }
  return clues;
}

/**
 * All visitor arrivals for one calendar day, sorted by start minute. Derived from the camera
 * visitor events (so "someone is at the gate on CAM-01" and "someone is at the gate in the
 * WAR-ROOM" are always the same person at the same minute). Deterministic per (worldSeed, day).
 * Row: { id, day, startMin, endMin, durMin, startAbs, deadlineMin, deadlineAbs, visitorId, trait,
 *        intent, rare, clues: [{ id, at }], look, seed }.
 */
export function visitorSchedule(worldSeed, day, fx = null) {
  const seed = Number(worldSeed) || 0;
  const d = Math.max(1, Math.floor(Number(day) || 1));
  const base = (d - 1) * 1440;
  const rows = [];
  // S71: camSchedule applies persona arrival offsets + rain rules (storm cancels, heavy rain delays
  // 45 min); `fx` = { weather, persona } lets the balance probe neutralise them (pre-S71 timing).
  const visitors = camSchedule(seed, d, fx)
    .filter((e) => e.kind === 'visitor')
    .sort((a, b) => a.startMin - b.startMin);
  visitors.forEach((ev, slot) => {
    const persona = ev.rare ? RARE_VISITOR_CAST[0] : regularPick(seed, d);
    rows.push({
      id: `visitor:${d}:${ev.startMin}`,
      day: d,
      startMin: ev.startMin,
      endMin: ev.endMin,
      durMin: ev.durMin,
      startAbs: base + ev.startMin,
      deadlineMin: VISITOR_DEADLINE_MIN,
      deadlineAbs: base + ev.startMin + VISITOR_DEADLINE_MIN,
      visitorId: persona.id,
      trait: persona.trait,
      intent: persona.intent,
      rare: !!ev.rare,
      clues: visitorCluesFor(persona, seed, d, slot),
      look: { ...persona.look },
      seed: Math.round(ev.seed * 1000) / 1000,
      // S71 timing details (view-only): base window minute, persona shift, rain delay reason.
      baseStartMin: Number.isFinite(ev.baseStartMin) ? ev.baseStartMin : ev.startMin,
      personaShiftMin: ev.personaShiftMin || 0,
      weatherShift: ev.weatherShift || null,
      delayed: !!ev.delayed,
    });
  });
  return rows;
}

/** Clue currently playing inside the arrival clip at `progress` (latest clue already reached), or ''. */
export function visitorClueAt(vinfo, progress) {
  if (!vinfo || !Array.isArray(vinfo.clues)) return '';
  const p = clamp(Number(progress) || 0, 0, 1);
  let cur = '';
  for (const c of vinfo.clues) if (p >= c.at) cur = c.id;
  return cur;
}

/**
 * Visitor data for a camera event painted on CAM-01 (live or clip playback).
 * Accepts either a schedule camera event or an already enriched visitor record (stay / clip).
 */
export function visitorForEvent(worldSeed, ev) {
  if (!ev || ev.kind !== 'visitor') return null;
  if (ev.clues && ev.visitorId) {
    const p = visitorPersona(ev.visitorId);
    return { ...ev, look: (p && p.look) || { hat: 'none', item: 'none', build: 1 } };
  }
  const day = Number.isFinite(ev.day) ? ev.day : dayOf(ev.startAbs || 0);
  const rows = visitorSchedule(worldSeed, day);
  const row = rows.find((r) => r.startMin === ev.startMin);
  if (row) return row;
  const seed = Number(worldSeed) || 0;
  const p = regularPick(seed, Math.max(1, day));
  return {
    id: ev.id || `visitor:${day}:${ev.startMin}`,
    day,
    startMin: Number(ev.startMin) || 0,
    visitorId: p.id,
    trait: p.trait,
    intent: p.intent,
    rare: !!ev.rare,
    clues: visitorCluesFor(p, seed, day, 0),
    look: { ...p.look },
  };
}

/** Visitor row active on CAM-01 at `clockMin` (inside the camera clip window), or null. */
export function visitorAt(worldSeed, clockMin) {
  const clock = Number(clockMin);
  if (!Number.isFinite(clock) || clock < 0) return null;
  const day = dayOf(clock);
  for (const row of visitorSchedule(worldSeed, day)) {
    if (clock >= row.startAbs && clock < row.startAbs + row.durMin) return row;
  }
  return null;
}

/** Fresh visitor state (also used by hydrateState for saves created before S16c). */
export function defaultVisitorState() {
  return {
    event: null,
    log: [],
    trust: {},
    heat: {},
    met: {},
    refused: {},
    stats: { visits: 0, greeted: 0, turned: 0, ignored: 0, robbed: 0, gifts: 0, viewed: 0, chains: 0, rare: 0 },
  };
}

/** Defensive fill / repair for state.visitors. Never throws. */
export function hydrateVisitors(raw) {
  const out = defaultVisitorState();
  if (!raw || typeof raw !== 'object') return out;
  const intMap = (src, max) => {
    const dst = {};
    if (src && typeof src === 'object') {
      for (const p of [...VISITOR_CAST, ...RARE_VISITOR_CAST]) {
        const v = Number(src[p.id]);
        if (Number.isFinite(v) && v > 0) dst[p.id] = clamp(Math.round(v), 0, max);
      }
    }
    return dst;
  };
  out.trust = intMap(raw.trust, VISITOR_MAX_TRUST);
  out.heat = intMap(raw.heat, 1);
  out.met = intMap(raw.met, 999);
  out.refused = intMap(raw.refused, 999);
  if (raw.stats && typeof raw.stats === 'object') {
    for (const k of Object.keys(out.stats)) {
      if (Number.isFinite(raw.stats[k]) && raw.stats[k] >= 0) out.stats[k] = Math.round(raw.stats[k]);
    }
  }
  if (Array.isArray(raw.log)) out.log = raw.log.filter((e) => e && typeof e === 'object').slice(0, MAX_VISITOR_LOG);
  const ev = raw.event;
  const persona = ev && typeof ev === 'object' ? visitorPersona(ev.visitorId) : null;
  if (persona && Number.isFinite(ev.startClock) && Number.isFinite(ev.deadlineClock)) {
    const startMin = Number.isFinite(ev.startMin) ? clamp(Math.round(ev.startMin), 0, 1439) : ((Math.round(ev.startClock) % 1440) + 1440) % 1440;
    const durMin = Number.isFinite(ev.durMin) && ev.durMin > 0 ? Math.round(ev.durMin) : 20;
    const clues = Array.isArray(ev.clues)
      ? ev.clues
          .filter((c) => c && VISITOR_CLUES.includes(c.id))
          .slice(0, 2)
          .map((c, i) => ({ id: c.id, at: Number.isFinite(c.at) ? clamp(c.at, 0, 1) : VISITOR_CLUE_AT[Math.min(i, 1)] }))
      : [];
    out.event = {
      id: typeof ev.id === 'string' ? ev.id : `visitor:${dayOf(ev.startClock)}:${startMin}`,
      visitorId: persona.id,
      trait: persona.trait,
      intent: persona.intent,
      rare: !!persona.rare,
      day: Number.isFinite(ev.day) ? Math.round(ev.day) : dayOf(ev.startClock),
      startClock: Math.round(ev.startClock),
      deadlineClock: Math.round(ev.startClock) + VISITOR_DEADLINE_MIN,
      startMin,
      endMin: startMin + durMin,
      durMin,
      clues: clues.length ? clues : visitorCluesFor(persona, 0, dayOf(ev.startClock), 0),
      viewed: !!ev.viewed,
      return: !!ev.return,
      stage: Number.isFinite(ev.stage) ? clamp(Math.round(ev.stage), 0, VISITOR_MAX_TRUST) : 0,
    };
  }
  return out;
}

// ── public queries ──────────────────────────────────────────────────────────
/** Active visitor stay (state.visitors.event), or null. */
export function activeVisitor(state) {
  const e = state && state.visitors && state.visitors.event;
  return e && typeof e === 'object' ? e : null;
}

/** Clue ids of the active stay (only meaningful once the clip was reviewed). */
export function visitorCluesSeen(ev) {
  return Array.isArray(ev && ev.clues) ? ev.clues.map((c) => c.id) : [];
}

/** Choices the player can pick on the active visitor (empty when nobody is waiting). */
export function visitorChoices(state) {
  const ev = activeVisitor(state);
  if (!ev) return [];
  return VISITOR_CHOICES.map((id) => ({ id, ok: true, reason: null }));
}

/** Choices the player can pick on the active visitor (empty when nobody is waiting). */
export function visitorChoiceAvailability(state, choiceId) {
  const ev = activeVisitor(state);
  if (!ev) return { ok: false, reason: 'none' };
  if (!VISITOR_CHOICES.includes(choiceId)) return { ok: false, reason: 'invalid' };
  return { ok: true, reason: null };
}

/** Mark the arrival clip as reviewed (reveals the behavioural clues in the card). */
export function markVisitorClipViewed(state) {
  const ev = activeVisitor(state);
  if (!ev || ev.viewed) return false;
  ev.viewed = true;
  state.visitors.stats.viewed = (state.visitors.stats.viewed || 0) + 1;
  return true;
}

// ── effects ────────────────────────────────────────────────────────────────
const FX_TRACK = [
  ['hp', (s) => s.operator.hp],
  ['stress', (s) => s.operator.stress],
  ['stamina', (s) => s.operator.stamina],
  ['xp', (s) => s.operator.xp],
  ['kcalDry', (s) => s.food.kcalDry],
  ['kcalFresh', (s) => s.food.kcalFresh],
  ['parts', (s) => (s.home && s.home.parts) || 0],
];

function snapshot(state) {
  const out = {};
  for (const [k, fn] of FX_TRACK) out[k] = Number(fn(state)) || 0;
  return out;
}

function diffFx(before, state) {
  const out = [];
  for (const [k, fn] of FX_TRACK) {
    let d = (Number(fn(state)) || 0) - before[k];
    if (!d) continue;
    d = k === 'xp' || k === 'kcalDry' || k === 'kcalFresh' || k === 'parts' ? Math.round(d) : Math.round(d * 10) / 10;
    if (d) out.push({ k, v: d });
  }
  return out;
}

function applyOps(state, ops, events) {
  for (const [k, v] of ops) {
    if (k === 'hp') state.operator.hp = clamp(state.operator.hp + v, 0, state.operator.maxHp || 100);
    else if (k === 'stress') state.operator.stress = clamp(state.operator.stress + v, 0, 100);
    else if (k === 'stamina') state.operator.stamina = clamp(state.operator.stamina + v, 0, 100);
    else if (k === 'xp') addOperatorXp(state, v, events);
    else if (k === 'kcalDry') {
      if (v >= 0) state.food.kcalDry += v;
      else {
        // a robbery drains dry stores first and spills over into the fresh pantry if that is all there is
        const before = state.food.kcalDry;
        state.food.kcalDry = Math.max(0, before + v);
        const short = Math.max(0, -(before + v));
        if (short > 0) state.food.kcalFresh = Math.max(0, state.food.kcalFresh - short);
      }
    }
    else if (k === 'kcalFresh') state.food.kcalFresh = Math.max(0, state.food.kcalFresh + v);
    else if (k === 'parts') {
      if (!state.home) state.home = { parts: 0 };
      state.home.parts = clamp((state.home.parts || 0) + v, 0, 9);
    } else if (k === 'dryPct') {
      // percent of the dry stores at the moment of the choice (negative steals, positive tops up)
      state.food.kcalDry = Math.max(0, state.food.kcalDry + Math.round((state.food.kcalDry * v) / 100));
    }
  }
}

// ── start / resolve ────────────────────────────────────────────────────────
function stageOf(V, persona) {
  if (persona.intent === 'hostile') return clamp((V.heat[persona.id] | 0), 0, 1);
  return clamp((V.trust[persona.id] | 0), 0, VISITOR_MAX_TRUST);
}

function startVisitor(state, row, events) {
  const V = state.visitors;
  const persona = visitorPersona(row.visitorId) || VISITOR_CAST[0];
  const stage = stageOf(V, persona);
  const ev = {
    id: row.id,
    visitorId: persona.id,
    trait: persona.trait,
    intent: persona.intent,
    rare: !!row.rare,
    day: row.day,
    startClock: state.clockMin,
    deadlineClock: state.clockMin + VISITOR_DEADLINE_MIN,
    startMin: row.startMin,
    endMin: row.endMin,
    durMin: row.durMin,
    clues: (row.clues || []).map((c) => ({ id: c.id, at: c.at })),
    viewed: false,
    return: stage >= 1,
    stage,
  };
  V.event = ev;
  V.stats.visits = (V.stats.visits || 0) + 1;
  if (row.rare) V.stats.rare = (V.stats.rare || 0) + 1;
  pushAlert(state, events, {
    key: `VISITOR_START:${row.id}`,
    severity: 'info',
    channel: 'SYSTEM',
    titleKey: 'alert.visitor_start',
    titleParams: { visitor: persona.id, trait: persona.trait, rare: !!row.rare },
    source: 'visitor',
    cooldownMin: 0,
  });
  events.push({ type: 'visitor', kind: 'start', visitorId: persona.id, id: row.id });
  return ev;
}

function finishVisitor(state, ev, choice, opts, events) {
  const V = state.visitors;
  const persona = visitorPersona(ev.visitorId) || VISITOR_CAST[0];
  const clock = state.clockMin;
  const hostile = persona.intent === 'hostile';
  let tone = 'info';
  let sfx = 'gateLatch';
  let effects = [];
  let timeout = !!opts.timeout;
  let chain = false;

  if (timeout) {
    // no answer: the visitor simply leaves — no reward, no penalty, no trust change
    choice = 'ignore';
    V.stats.ignored = (V.stats.ignored || 0) + 1;
    sfx = 'gateLatch';
    tone = 'info';
  } else if (choice === 'greet') {
    const stage = stageOf(V, persona);
    let ops = persona.outcomes[Math.min(stage, persona.outcomes.length - 1)] || [];
    if (hostile && !cameraLive(state)) {
      // robbing in the blind spot: cameras off / blackout makes it scarier for the operator
      ops = [...ops, ['stress', 4]];
    }
    const before = snapshot(state);
    applyOps(state, ops, events);
    effects = diffFx(before, state);
    V.met[persona.id] = (V.met[persona.id] | 0) + 1;
    V.stats.greeted = (V.stats.greeted || 0) + 1;
    if (hostile) {
      V.heat[persona.id] = stage === 0 ? 1 : 0; // robbed once → returns emboldened; robbed twice → lies low
      V.stats.robbed = (V.stats.robbed || 0) + 1;
      tone = 'bad';
      sfx = 'warn';
    } else {
      V.trust[persona.id] = Math.min(VISITOR_MAX_TRUST, stage + 1);
      if (stage >= 1) {
        chain = true;
        V.stats.chains = (V.stats.chains || 0) + 1;
      }
      V.stats.gifts = (V.stats.gifts || 0) + 1;
      tone = 'good';
      sfx = 'info';
    }
  } else {
    // turn_away — always safe; friendship cools / a hostile loses interest
    if (hostile) V.heat[persona.id] = Math.max(0, (V.heat[persona.id] | 0) - 1);
    else V.trust[persona.id] = Math.max(0, (V.trust[persona.id] | 0) - 1);
    V.refused[persona.id] = (V.refused[persona.id] | 0) + 1;
    V.stats.turned = (V.stats.turned || 0) + 1;
    tone = 'neutral';
    sfx = 'gateLatch';
  }

  const entry = {
    id: ev.id,
    visitorId: persona.id,
    trait: persona.trait,
    intent: persona.intent,
    rare: !!ev.rare,
    day: ev.day,
    choice,
    stage: ev.stage,
    returning: !!ev.return,
    chain,
    viewed: !!ev.viewed,
    clues: visitorCluesSeen(ev),
    startedClock: ev.startClock,
    resolvedClock: clock,
    timeout,
    effects,
    // Scope M: context narrative (signal → motive → price → echo) + the echo that matches
    // the outcome that actually happened (for the visit log / future UI).
    narrative: {
      ...visitorNarrative(state, ev),
      resultKey: visitorResultEchoKey(persona, choice, timeout, chain),
    },
  };
  V.log.unshift(entry);
  if (V.log.length > MAX_VISITOR_LOG) V.log.length = MAX_VISITOR_LOG;
  V.event = null;

  const alertKey = timeout ? 'alert.visitor_timeout' : choice === 'turn_away' ? 'alert.visitor_turned' : 'alert.visitor_done';
  pushAlert(state, events, {
    key: `VISITOR_DONE:${ev.id}:${clock}`,
    severity: tone === 'bad' ? 'warn' : 'info',
    channel: 'SYSTEM',
    titleKey: alertKey,
    titleParams: { visitor: persona.id, trait: persona.trait, choice, effects, returning: !!ev.return, chain },
    source: 'visitor',
    cooldownMin: 0,
  });
  events.push({ type: 'visitor', kind: 'resolved', choice, visitorId: persona.id, tone, chain, effects, entry });
  // P1: story layer — gate posture (greet → open, turn_away → guarded, ignore/timeout → closed),
  // what the player did, and one clue evidence entry per observed clue (deduped by persona + clue).
  // Flags and evidence only: no resource effect, no RNG draw.
  recordGateChoice(state, choice === 'greet' ? 'open' : choice === 'turn_away' ? 'guarded' : 'closed');
  bumpFlag(state, 'visitor_count', 1);
  if (choice === 'greet') {
    setFlag(state, 'greeted_visitor', true);
    if (hostile) setFlag(state, 'robbed_by_visitor', true);
  } else if (choice === 'turn_away') {
    setFlag(state, 'turned_away_visitor', true);
  } else {
    setFlag(state, 'ignored_visitor', true);
  }
  for (const clueId of entry.clues) {
    if (!clueId) continue;
    addEvidence(state, {
      id: `clue:${persona.id}:${clueId}`,
      kind: 'clue',
      source: 'visitor',
      key: `story.evidence.clue_${clueId}`,
      clock,
    });
  }
  return { entry, tone, sfx };
}

/**
 * Player picks greet / turn_away on the active visitor.
 * Returns { ok, reason?, choice, events, effects, sfx, tone, done, chain, entry }.
 */
export function visitorChoose(state, seed, choiceId) {
  void seed;
  const events = [];
  const fail = (reason) => ({ ok: false, reason, choice: null, events, effects: [], sfx: null, tone: 'info', done: false, chain: false, entry: null });
  if (!state || state.status !== 'playing') return fail('busy');
  const V = state.visitors;
  const ev = activeVisitor(state);
  const avail = visitorChoiceAvailability(state, choiceId);
  if (!avail.ok) return fail(avail.reason);
  const res = finishVisitor(state, ev, choiceId, { timeout: false }, events);
  void V;
  return { ok: true, choice: choiceId, events, effects: res.entry.effects, sfx: res.sfx, tone: res.tone, done: true, chain: res.entry.chain, entry: res.entry };
}

/**
 * Per-minute tick: start a scheduled visitor, timeout the stay, freeze while a crisis is active.
 * Only starts when no home event is active (one decision card at a time); if the arrival minute
 * is blocked by a home event or crisis the visitor is skipped (no card, no log, no effect).
 */
export function stepVisitors(state, seed, events) {
  if (!state || typeof state !== 'object') return;
  if (!state.visitors || typeof state.visitors !== 'object') state.visitors = defaultVisitorState();
  const V = state.visitors;
  if (!V.stats) V.stats = defaultVisitorState().stats;
  const clock = state.clockMin;
  const list = events || [];
  const ev = V.event;

  if (ev) {
    // 0) one emergency at a time: freeze the stay while a crisis is active
    if (state.crisis && state.crisis.active) {
      ev.deadlineClock += 1;
      return;
    }
    // 1) deadline → the visitor leaves without an answer
    if (clock >= ev.deadlineClock) {
      finishVisitor(state, ev, 'ignore', { timeout: true }, list);
    }
    return;
  }

  // 2) start a scheduled arrival (never while a home event is on the card)
  if (state.status === 'playing' && !(state.home && state.home.event)) {
    const ws = (state.meta && state.meta.worldSeed) || 0;
    if (clock === 0) return;
    const day = dayOf(clock);
    // S71: persona arrival habits + rain rules come from the run's seed (constant neutral override for probes).
    const fx = s71TimeFx(seed);
    for (const row of visitorSchedule(ws, day, fx)) {
      if (row.startAbs === clock) {
        startVisitor(state, row, list);
        break;
      }
    }
  }
}
