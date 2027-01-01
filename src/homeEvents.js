// src/homeEvents.js — S16b: home events around the outpost — a knock at the door in the dark and a
// water leak at the greenhouse pipe. Pure logic (Node-safe, no DOM): deterministic per
// (worldSeed, day), stepped once per game minute from simulation.js, resolved by the player
// from the WAR-ROOM card (main.js → homeChoose). `state.home` is hydrated defensively so old
// saves keep working without bumping SAVE_VERSION.
//
// Knock (00:00–02:30, 30 min to decide):
//   variant neighbor — open: spare parts +2, dry food +800 kcal, stress −4 · talk: parts +1 · ignore: nothing
//   variant stranger — open: stress −6, stamina −4, +8 XP · talk: stress +2 · ignore: nothing
//   variant thief    — open (porch LIGHTS on): HP −5, stress +10, +4 XP (thief flees)
//                      open (dark): HP −18, stress +24, dry food −8 %, parts −2 (heavy)
//                      talk: stress +4 (safe) · ignore: parts −2, dry food −400 kcal, stress +8
//   timeout (no answer) → same as ignore; variant is revealed in the log only.
//
// Leak (08:00–17:00, 7 h deadline; drains the tank 0.9 L/min while open, 0.08 L/min after the valve closes):
//   decide  : attend / shutoff (closes valve → slower loss) / ignore_leak (heavy now: tank −35 % capacity, parts −1, stress +14, HP −6)
//   locate  : trace (15 min, safe) / rush (5 min, 40 % injury HP −10, stress +6, stamina −5)
//   isolate : valve (10 min, closes valve) / plug_wet (8 min, full-pressure patch → always hurts HP −12, stress +8, stamina −5)
//   patch   : patch (uses 1 spare part, 20 min → test) / tape (8 min, temporary → leaks again in ~2 days)
//   test    : test (10 min → fixed, +12 XP, stress −4) / skip (2 min, 35 % leaks again in ~1 day)
//   timeout : heavy — tank −20 % capacity, parts −1, stress +10, HP −4
// While a crisis is active the home event is frozen (deadline, work timer and leak drain pause).

import { pushAlert } from './alerts.js';
import { clearRelayRestore } from './events.js';
import { addOperatorXp, clamp, dayOf } from './util.js';
import { knockNarrative } from './originStory.js'; // Scope M: context narrative snapshot for the log
import { bumpFlag, recordGateChoice, setFlag } from './storyState.js'; // P1: gate posture + story flags (no balance effect)
import { s71TimeFx } from './camera.js'; // S71: knock timing follows rain unless the probe neutral override is set
import { worldWeatherAt, weatherDelay } from './weather.js';

export const MAX_HOME_LOG = 16;
export const HOME_START_DAY = 3; // grace: the first two days stay quiet while the player learns the loop

// Fuel / water constants (also used by tests and the WAR-ROOM card copy).
export const LEAK_RATE_FULL = 0.9; // L per game minute while the leak is open
export const LEAK_RATE_VALVE = 0.08; // L per game minute after the valve is closed
export const LEAK_IGNORE_FRAC = 0.35; // tank capacity lost when the player ignores the leak
export const LEAK_TIMEOUT_FRAC = 0.2; // tank capacity lost when the deadline expires
export const KNOCK_THIEF_STEAL_KCAL_FRAC = 0.08;
export const LEAK_STEP_MIN = { locate: 15, rush: 5, valve: 10, plug_wet: 8, patch: 20, tape: 8, test: 10, skip: 2 };
export const LEAK_FIX_XP = 12;
export const LEAK_SKIP_XP = 4;

/** S71: latest minute a delayed knock may still happen (the knock window ends at 02:30). */
export const KNOCK_LATEST_MIN = 150;

export const HOME_EVENT_DEFS = {
  knock: { id: 'knock', base: 0, jitter: 150, deadlineMin: 30, chance: 0.42, window: '00:00–02:30' },
  leak: { id: 'leak', base: 480, jitter: 540, deadlineMin: 420, chance: 0.36, window: '08:00–17:00' },
};

export const KNOCK_VARIANTS = ['neighbor', 'stranger', 'thief'];
export const HOME_STEPS = ['decide', 'locate', 'isolate', 'patch', 'test', 'working'];

const STEP_CHOICES = {
  knock: { decide: ['open', 'talk', 'ignore'] },
  leak: {
    decide: ['attend', 'shutoff', 'ignore_leak'],
    locate: ['trace', 'rush'],
    isolate: ['valve', 'plug_wet'],
    patch: ['patch', 'tape'],
    test: ['test', 'skip'],
  },
};

/** Stable pseudo-random 0..1 from a number (same family as camera.js). */
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Deterministic per-day home-event schedule for (worldSeed, day). Empty before HOME_START_DAY.
 * Each event: { id, kind, day, startMin, deadlineMin, variant, startAbs, seed }.
 * knock = 00:00–02:30, leak = 08:00–17:00; a day can hold both (knock resolves by 03:00 at the latest).
 */
export function homeSchedule(worldSeed, day, fx = null) {
  const ws = Number(worldSeed) || 0;
  const d = Math.max(1, Math.floor(Number(day) || 1));
  if (d < HOME_START_DAY) return [];
  // S71: knocks follow the rain (storm cancels, heavy rain delays 45 min within the window);
  // `fx = { weather: false }` restores the pre-S71 timing for the balance probe.
  const F = fx && typeof fx === 'object' ? { weather: fx.weather !== false } : { weather: true };
  const out = [];
  for (const def of [HOME_EVENT_DEFS.knock, HOME_EVENT_DEFS.leak]) {
    const idx = def.id === 'knock' ? 1 : 2;
    const roll = hash(ws * 0.73 + d * 61.37 + idx * 17.9);
    if (roll >= def.chance) continue;
    const j = hash(ws * 1.31 + d * 43.11 + idx * 7.3);
    const baseStartMin = def.base + Math.floor(j * def.jitter);
    let startMin = baseStartMin;
    let weatherShift = null;
    if (def.id === 'knock' && F.weather) {
      const plan = weatherDelay(baseStartMin, KNOCK_LATEST_MIN, (m) => worldWeatherAt(ws, d, m));
      if (plan.cancelled) continue;
      startMin = plan.startMin;
      weatherShift = plan.reason;
    }
    let variant = null;
    if (def.id === 'knock') {
      const v = hash(ws * 2.17 + d * 29.53 + 5.1);
      variant = v < 0.4 ? 'neighbor' : v < 0.7 ? 'stranger' : 'thief';
    }
    out.push({
      id: `${def.id}:${d}:${startMin}`,
      kind: def.id,
      day: d,
      startMin,
      deadlineMin: def.deadlineMin,
      variant,
      startAbs: (d - 1) * 1440 + startMin,
      seed: Math.round(j * 1000) / 1000,
      baseStartMin,
      weatherShift,
      delayed: !!weatherShift,
    });
  }
  return out.sort((a, b) => a.startMin - b.startMin);
}

/** Fresh home-event state (also used by hydrateState for saves created before S16b). */
export function defaultHomeState() {
  return {
    event: null,
    log: [],
    parts: 2,
    pendingLeakClock: 0,
    stats: { knock: 0, leak: 0, fixed: 0, taped: 0, ignored: 0, robbed: 0, injured: 0 },
  };
}

/** Defensive fill / repair for state.home. Never throws. */
export function hydrateHome(raw) {
  const out = defaultHomeState();
  if (!raw || typeof raw !== 'object') return out;
  if (Number.isFinite(raw.parts)) out.parts = clamp(Math.round(raw.parts), 0, 9);
  if (Array.isArray(raw.log)) out.log = raw.log.filter((e) => e && typeof e === 'object').slice(0, MAX_HOME_LOG);
  if (Number.isFinite(raw.pendingLeakClock)) out.pendingLeakClock = Math.max(0, raw.pendingLeakClock);
  if (raw.stats && typeof raw.stats === 'object') {
    for (const k of Object.keys(out.stats)) if (Number.isFinite(raw.stats[k])) out.stats[k] = raw.stats[k];
  }
  const ev = raw.event;
  if (
    ev && typeof ev === 'object' && (ev.kind === 'knock' || ev.kind === 'leak') &&
    HOME_STEPS.includes(ev.step) && Number.isFinite(ev.startClock) && Number.isFinite(ev.deadlineClock)
  ) {
    const e = { ...ev };
    if (e.kind === 'knock') {
      e.step = 'decide';
      e.deadlineClock = e.startClock + HOME_EVENT_DEFS.knock.deadlineMin;
      e.variant = KNOCK_VARIANTS.includes(e.variant) ? e.variant : 'stranger';
    } else {
      if (!KNOCK_VARIANTS.includes(e.variant) && e.variant !== 'pipe' && e.variant !== 'repeat') e.variant = 'pipe';
      if (e.step === 'working' && (!Number.isFinite(e.stepDoneClock) || !e.task)) {
        e.step = 'patch';
        e.task = null;
        e.nextStep = null;
        e.stepDoneClock = 0;
      }
    }
    e.valveClosed = !!e.valveClosed;
    e.pumpPrevOn = !!e.pumpPrevOn;
    e.leakL = Number.isFinite(e.leakL) ? e.leakL : 0;
    e.accFx = Array.isArray(e.accFx) ? e.accFx.filter((x) => x && typeof x === 'object') : [];
    out.event = e;
  }
  return out;
}

/** True when the porch floodlight really shines (LIGHTS relay on and no blackout). */
export function homePorchLightsOn(state) {
  const lights = state && state.energy && state.energy.relays && state.energy.relays.LIGHTS;
  const blackout = !!(state && state.energy && state.energy.inverter && state.energy.inverter.blackout);
  return !!(lights && lights.on) && !blackout;
}

// ── S26: named real outcomes for knock choices ───────────────────────────────
// Every knock resolution is classified into one stable id that the UI can translate
// (i18n `home.outcome.<id>`), persist in the log entry, and show again later — the
// result is a real consequence (gift / shared / injury / robbery / death), never just
// "a choice was made". The ids never name the hidden variant; only i18n copy does.
export const KNOCK_OUTCOMES = Object.freeze([
  'gift', // opened for a friendly knock → supplies left at the door
  'shared', // opened for a lonely traveller → a quiet, welcome talk
  'repelled_injured', // opened with the porch light on → the prowler bolts, you take a knock
  'robbed_injured', // opened into the dark → beaten and robbed
  'killed', // opened into the dark and the beating emptied your last HP
  'talk_gift', // answered without opening → a bundle still left for you
  'dismissed', // answered without opening → a short word, then footsteps away
  'scared', // answered without opening → the prowler backs off knowing you are awake
  'robbed_shed', // silence → the prowler pries the shed instead
  'missed', // silence → whoever knocked gives up and walks away
]);

/**
 * Pure classifier: which named outcome does this knock choice produce?
 * `opts.hpAfter` is the operator HP AFTER the choice effects were applied (0 = fatal);
 * `opts.lightsOn` / `opts.timeout` mirror the real door state at the moment of the choice.
 */
export function knockOutcome(variant, choice, opts = {}) {
  const v = KNOCK_VARIANTS.includes(variant) ? variant : 'stranger';
  const ch = opts.timeout ? 'ignore' : choice;
  const hpAfter = Number.isFinite(opts.hpAfter) ? opts.hpAfter : null;
  if (ch === 'open') {
    if (v === 'neighbor') return 'gift';
    if (v === 'stranger') return 'shared';
    if (hpAfter !== null && hpAfter <= 0) return 'killed';
    return opts.lightsOn ? 'repelled_injured' : 'robbed_injured';
  }
  if (ch === 'talk') {
    if (v === 'neighbor') return 'talk_gift';
    if (v === 'thief') return 'scared';
    return 'dismissed';
  }
  // ignore / timeout: a prowler pries the shed; anyone else just walks away
  if (v === 'thief') return 'robbed_shed';
  return 'missed';
}

/** Current leak rate in L/min for the active event (0 when not leaking). */
export function homeLeakRate(state) {
  const ev = state && state.home && state.home.event;
  if (!ev || ev.kind !== 'leak') return 0;
  return ev.valveClosed ? LEAK_RATE_VALVE : LEAK_RATE_FULL;
}

/** Choices the player can pick right now (empty while a multi-minute repair step is running). */
export function homeChoices(state) {
  const ev = state && state.home && state.home.event;
  if (!ev || ev.step === 'working') return [];
  const ids = (STEP_CHOICES[ev.kind] && STEP_CHOICES[ev.kind][ev.step]) || [];
  return ids.map((id) => {
    const a = homeChoiceAvailability(state, id);
    return { id, ok: a.ok, reason: a.reason };
  });
}

/** Whether a choice id is valid and possible right now. */
export function homeChoiceAvailability(state, choiceId) {
  const ev = state && state.home && state.home.event;
  if (!ev) return { ok: false, reason: 'none' };
  if (ev.step === 'working') return { ok: false, reason: 'working' };
  const ids = (STEP_CHOICES[ev.kind] && STEP_CHOICES[ev.kind][ev.step]) || [];
  if (!ids.includes(choiceId)) return { ok: false, reason: 'invalid' };
  if (choiceId === 'patch' && (state.home.parts || 0) < 1) return { ok: false, reason: 'need_parts' };
  return { ok: true, reason: null };
}

// ── effect helpers ──────────────────────────────────────────────────────────
const FX_TRACK = [
  ['hp', (s) => s.operator.hp],
  ['stress', (s) => s.operator.stress],
  ['stamina', (s) => s.operator.stamina],
  ['xp', (s) => s.operator.xp],
  ['kcalDry', (s) => s.food.kcalDry],
  ['parts', (s) => s.home.parts],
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
    d = k === 'xp' || k === 'kcalDry' || k === 'parts' ? Math.round(d) : Math.round(d * 10) / 10;
    if (d) out.push({ k, v: d });
  }
  return out;
}

function fxHp(state, d) { state.operator.hp = clamp(state.operator.hp + d, 0, state.operator.maxHp || 100); }
function fxStress(state, d) { state.operator.stress = clamp(state.operator.stress + d, 0, 100); }
function fxStamina(state, d) { state.operator.stamina = clamp(state.operator.stamina + d, 0, 100); }
function fxParts(state, d) { state.home.parts = clamp((state.home.parts || 0) + d, 0, 9); }
function fxDry(state, d) { state.food.kcalDry = Math.max(0, state.food.kcalDry + d); }
function fxWater(state, d) {
  const w = state.farm.water;
  w.tankL = Math.round(clamp(w.tankL + d, 0, w.capacityL) * 100) / 100;
}

/** Run `fn` and record every numeric effect it caused on the active event's accumulator. */
function withFx(state, ev, fn) {
  const before = snapshot(state);
  const waterBefore = state.farm.water.tankL;
  fn();
  const fx = diffFx(before, state);
  const dw = Math.round((state.farm.water.tankL - waterBefore) * 10) / 10;
  if (dw) fx.push({ k: 'waterL', v: dw });
  if (fx.length) ev.accFx = [...(ev.accFx || []), ...fx];
}

// ── start ───────────────────────────────────────────────────────────────────
function startKnock(state, sched, events) {
  const clock = state.clockMin;
  const H = state.home;
  const ev = {
    id: sched.id,
    kind: 'knock',
    variant: sched.variant || 'stranger',
    day: sched.day,
    startClock: clock,
    deadlineClock: clock + HOME_EVENT_DEFS.knock.deadlineMin,
    step: 'decide',
    task: null,
    nextStep: null,
    stepDoneClock: 0,
    valveClosed: false,
    pumpPrevOn: false,
    leakL: 0,
    accFx: [],
    choicesUsed: 0,
  };
  H.event = ev;
  H.stats.knock = (H.stats.knock || 0) + 1;
  pushAlert(state, events, {
    key: `HOME_START:knock:${sched.id}`,
    severity: 'warn',
    channel: 'SYSTEM',
    titleKey: 'alert.home_start',
    titleParams: { event: 'knock' },
    source: 'home',
    cooldownMin: 0,
  });
  events.push({ type: 'home', kind: 'start', event: 'knock', id: sched.id });
  return ev;
}

function startLeak(state, clock, events, forced = false) {
  const H = state.home;
  const day = dayOf(clock);
  const pump = state.energy && state.energy.relays && state.energy.relays.WATER_PUMP;
  const ev = {
    id: `leak:${day}:${clock}${forced ? ':r' : ''}`,
    kind: 'leak',
    variant: forced ? 'repeat' : 'pipe',
    day,
    startClock: clock,
    deadlineClock: clock + HOME_EVENT_DEFS.leak.deadlineMin,
    step: 'decide',
    task: null,
    nextStep: null,
    stepDoneClock: 0,
    valveClosed: false,
    pumpPrevOn: !!(pump && pump.on),
    leakL: 0,
    accFx: [],
    choicesUsed: 0,
  };
  H.event = ev;
  H.stats.leak = (H.stats.leak || 0) + 1;
  pushAlert(state, events, {
    key: `HOME_START:leak:${ev.id}`,
    severity: 'warn',
    channel: 'SYSTEM',
    titleKey: 'alert.home_start',
    titleParams: { event: 'leak' },
    source: 'home',
    cooldownMin: 0,
  });
  events.push({ type: 'home', kind: 'start', event: 'leak', id: ev.id });
  return ev;
}

// ── resolve ─────────────────────────────────────────────────────────────────
function pushHomeDoneAlert(state, events, entry, tone) {
  // S26: knock resolutions carry the named outcome so the alert (and the WAR-ROOM log)
  // states what really happened; leak entries and legacy saves keep the plain choice label.
  const params = { event: entry.kind, choice: entry.choice, effects: entry.effects };
  if (entry.outcome) params.outcome = entry.outcome;
  pushAlert(state, events, {
    key: `HOME_DONE:${entry.id}:${state.clockMin}`,
    severity: tone === 'bad' ? 'warn' : 'info',
    channel: 'SYSTEM',
    titleKey: entry.timeout ? 'alert.home_timeout' : 'alert.home_done',
    titleParams: params,
    source: 'home',
    cooldownMin: 0,
  });
}

function finishHome(state, choice, opts, events) {
  const H = state.home;
  const ev = H.event;
  const clock = state.clockMin;
  // release the WATER_PUMP relay we switched off when the valve closed
  if (ev.kind === 'leak' && ev.valveClosed && state.energy && state.energy.relays && state.energy.relays.WATER_PUMP) {
    state.energy.relays.WATER_PUMP.on = !!ev.pumpPrevOn;
    clearRelayRestore(state, 'WATER_PUMP'); // S44: leak valve command supersedes a pending crisis restore
  }
  // merge effects: water lost to the leak first, then everything the choices did
  const merged = [];
  const add = (e) => {
    const ex = merged.find((m) => m.k === e.k);
    if (ex) ex.v = Math.round((ex.v + e.v) * 10) / 10;
    else merged.push({ k: e.k, v: e.v });
  };
  if (ev.kind === 'leak' && ev.leakL >= 1) add({ k: 'waterL', v: -Math.round(ev.leakL) });
  for (const e of ev.accFx || []) add(e);
  // Scope M: keep the context narrative (signal → motive → price → echo) with the log entry.
  const narr = ev.kind === 'knock' ? knockNarrative(state, ev, choice) : null;
  const entry = {
    id: ev.id,
    kind: ev.kind,
    variant: ev.variant || null,
    choice,
    task: ev.task || null,
    startedClock: ev.startClock,
    resolvedClock: clock,
    timeout: !!opts.timeout,
    // S26: named real outcome (knock only) — null for leak entries and legacy saves
    outcome: opts.outcome || null,
    effects: merged,
    narrative: narr
      ? { signalKey: narr.signalKey, motiveKey: narr.motiveKey, priceKey: narr.priceKey, echoKey: narr.echoKey, lightsOn: narr.lightsOn }
      : null,
  };
  H.log.unshift(entry);
  if (H.log.length > MAX_HOME_LOG) H.log.length = MAX_HOME_LOG;
  H.event = null;
  events.push({ type: 'home', kind: 'resolved', event: ev.kind, choice, effects: merged, entry });
  // P1: story layer — every resolved knock records the gate posture and what the player did
  // (open → open, talk → guarded, ignore/timeout → closed). Flags only: no resource effect.
  if (ev.kind === 'knock') {
    recordGateChoice(state, choice === 'open' ? 'open' : choice === 'talk' ? 'guarded' : 'closed');
    bumpFlag(state, 'knock_count', 1);
    if (choice === 'open') {
      setFlag(state, 'answered_knock', true);
      setFlag(state, 'opened_door', true);
    } else if (choice === 'talk') {
      setFlag(state, 'answered_knock', true);
      setFlag(state, 'talked_at_door', true);
    } else {
      setFlag(state, 'ignored_knock', true);
    }
  }
  return entry;
}

function closeValve(state, ev) {
  if (ev.valveClosed) return;
  const pump = state.energy && state.energy.relays && state.energy.relays.WATER_PUMP;
  ev.pumpPrevOn = !!(pump && pump.on);
  ev.valveClosed = true;
  if (pump) {
    pump.on = false;
    clearRelayRestore(state, 'WATER_PUMP'); // S44
  }
}

function startWork(ev, clock, task, nextStep, mins, risky) {
  ev.step = 'working';
  ev.task = task;
  ev.nextStep = nextStep || null;
  ev.stepDoneClock = clock + mins;
  ev.risky = risky || null;
  ev.choicesUsed = (ev.choicesUsed || 0) + 1;
}

/**
 * Shared choice application for homeChoose (player click) and stepHomeEvents (timeout).
 * Returns { done, sfx, tone, choice }.
 */
function applyHomeChoice(state, choiceId, timeout, events) {
  const H = state.home;
  const ev = H.event;
  const clock = state.clockMin;
  let sfx = 'click';
  let tone = 'info';
  let done = false;

  if (ev.kind === 'knock') {
    const choice = timeout ? 'ignore' : choiceId;
    done = true;
    sfx = 'warn';
    const v = ev.variant;
    const lightsOn = homePorchLightsOn(state);
    withFx(state, ev, () => {
      if (choice === 'open') {
        if (v === 'neighbor') {
          fxParts(state, 2);
          fxDry(state, 800);
          fxStress(state, -4);
          tone = 'good';
          sfx = 'info';
        } else if (v === 'stranger') {
          fxStress(state, -6);
          fxStamina(state, -4);
          addOperatorXp(state, 8, events);
          tone = 'good';
          sfx = 'info';
        } else if (lightsOn) {
          // the porch floodlight catches the thief — they bolt, you only take a knock
          fxHp(state, -5);
          fxStress(state, 10);
          addOperatorXp(state, 4, events);
          ev.flushed = true;
          tone = 'bad';
        } else {
          // opening the door on a thief in the dark: the heavy outcome
          fxHp(state, -18);
          fxStress(state, 24);
          fxDry(state, -Math.round(state.food.kcalDry * KNOCK_THIEF_STEAL_KCAL_FRAC));
          fxParts(state, -2);
          H.stats.robbed = (H.stats.robbed || 0) + 1;
          tone = 'bad';
        }
      } else if (choice === 'talk') {
        if (v === 'neighbor') {
          fxParts(state, 1);
          fxStress(state, 2);
          tone = 'good';
          sfx = 'info';
        } else if (v === 'thief') {
          fxStress(state, 4);
          sfx = 'info';
        } else {
          fxStress(state, 2);
        }
      } else {
        // ignore / timeout — a thief pries the shed when nobody answers; a neighbor or a
        // stranger simply walks away into the night (no stress, no loss — just a missed chance).
        if (v === 'thief') {
          fxParts(state, -2);
          fxDry(state, -400);
          fxStress(state, 8);
          H.stats.robbed = (H.stats.robbed || 0) + 1;
          tone = 'bad';
        }
      }
    });
    // S26: classify the real outcome (gift / injury / robbery / death …) so the UI can show
    // it and the log keeps it; `killed` means the beating emptied the operator's last HP.
    const outcome = knockOutcome(v, choice, { timeout, lightsOn, hpAfter: state.operator.hp });
    return { done, sfx, tone, choice, outcome };
  }

  // ── leak ──
  if (timeout) {
    withFx(state, ev, () => {
      const cap = Number(state.farm.water.capacityL) || 1000;
      fxWater(state, -Math.round(cap * LEAK_TIMEOUT_FRAC));
      fxParts(state, -1);
      fxStress(state, 10);
      fxHp(state, -4);
    });
    H.stats.ignored = (H.stats.ignored || 0) + 1;
    return { done: true, sfx: 'warn', tone: 'bad', choice: 'timeout' };
  }

  if (ev.step === 'decide') {
    if (choiceId === 'attend') {
      ev.step = 'locate';
      ev.choicesUsed += 1;
    } else if (choiceId === 'shutoff') {
      withFx(state, ev, () => closeValve(state, ev));
      sfx = 'valve';
      ev.step = 'locate';
      ev.choicesUsed += 1;
    } else {
      // ignore_leak: heavy, immediate
      withFx(state, ev, () => {
        const cap = Number(state.farm.water.capacityL) || 1000;
        fxWater(state, -Math.round(cap * LEAK_IGNORE_FRAC));
        fxParts(state, -1);
        fxStress(state, 14);
        fxHp(state, -6);
      });
      H.stats.ignored = (H.stats.ignored || 0) + 1;
      return { done: true, sfx: 'warn', tone: 'bad', choice: 'ignore_leak' };
    }
  } else if (ev.step === 'locate') {
    if (choiceId === 'trace') {
      startWork(ev, clock, 'locate', 'isolate', LEAK_STEP_MIN.locate, null);
    } else {
      startWork(ev, clock, 'locate', 'isolate', LEAK_STEP_MIN.rush, 'chance');
    }
  } else if (ev.step === 'isolate') {
    if (choiceId === 'valve') {
      withFx(state, ev, () => closeValve(state, ev));
      sfx = 'valve';
      startWork(ev, clock, 'isolate', 'patch', LEAK_STEP_MIN.valve, null);
    } else {
      sfx = 'wrench';
      startWork(ev, clock, 'isolate', 'patch', LEAK_STEP_MIN.plug_wet, 'always');
    }
  } else if (ev.step === 'patch') {
    if (choiceId === 'patch') {
      withFx(state, ev, () => fxParts(state, -1));
      sfx = 'wrench';
      ev.resolveAs = 'fixed';
      startWork(ev, clock, 'patch', 'test', LEAK_STEP_MIN.patch, null);
    } else {
      sfx = 'wrench';
      ev.resolveAs = 'taped';
      startWork(ev, clock, 'tape', null, LEAK_STEP_MIN.tape, null);
    }
  } else if (ev.step === 'test') {
    if (choiceId === 'test') {
      sfx = 'valve';
      ev.resolveAs = 'fixed';
      startWork(ev, clock, 'test', null, LEAK_STEP_MIN.test, null);
    } else {
      ev.resolveAs = 'skip';
      startWork(ev, clock, 'skip', null, LEAK_STEP_MIN.skip, null);
    }
  }
  return { done, sfx, tone, choice: choiceId };
}

/**
 * Player picks a choice on the active home event.
 * Returns { ok, reason?, choice, events, effects, sfx, tone, done, outcome, entry }.
 * `outcome` (S26) is the named real result of a finished knock (or null for leaks / steps);
 * a fatal knock (`killed`) ends the run right here with defeatReason 'COLLAPSED'.
 */
export function homeChoose(state, seed, choiceId) {
  void seed;
  const events = [];
  const H = state && state.home;
  const ev = H && H.event;
  const fail = (reason) => ({ ok: false, reason, choice: null, events, effects: [], sfx: null, tone: 'info', done: false, outcome: null, entry: null });
  if (!ev) return fail('none');
  const avail = homeChoiceAvailability(state, choiceId);
  if (!avail.ok) return fail(avail.reason);
  const res = applyHomeChoice(state, choiceId, false, events);
  let effects = [];
  let entry = null;
  let outcome = null;
  if (res.done) {
    entry = finishHome(state, res.choice, { timeout: false, outcome: res.outcome || null }, events);
    effects = entry.effects;
    outcome = entry.outcome || null;
    pushHomeDoneAlert(state, events, entry, res.tone);
    if (outcome === 'killed') {
      // the beating at the door emptied the operator's last HP — the run ends here
      state.status = 'defeat';
      state.defeatReason = 'COLLAPSED';
      events.push({ type: 'system', code: 'defeat', reason: 'COLLAPSED' });
    }
  }
  return { ok: true, choice: res.choice, events, effects, sfx: res.sfx, tone: res.tone, done: !!res.done, outcome, entry };
}

/** Finish a multi-minute repair task: injury roll, advance to the next step, or resolve the leak. */
function completeWork(state, ev, events) {
  const H = state.home;
  const clock = state.clockMin;
  const task = ev.task;
  const taskLabel = task;
  if (ev.risky) {
    const ws = (state.meta && state.meta.worldSeed) || 0;
    const roll = hash(ws * 0.91 + ev.startClock * 0.37 + (task === 'locate' ? 3.1 : 7.7));
    if (ev.risky === 'always' || roll < 0.4) {
      withFx(state, ev, () => {
        fxHp(state, task === 'locate' ? -10 : -12);
        fxStress(state, task === 'locate' ? 6 : 8);
        fxStamina(state, -5);
      });
      H.stats.injured = (H.stats.injured || 0) + 1;
      events.push({ type: 'sound', name: 'warn' });
    }
    ev.risky = null;
  }
  if (ev.nextStep) {
    ev.step = ev.nextStep;
    ev.task = null;
    ev.nextStep = null;
    ev.stepDoneClock = 0;
    events.push({ type: 'sound', name: 'info' });
    return;
  }
  // end of a repair branch
  let choice = ev.resolveAs || 'fixed';
  let tone = 'info';
  let sfx = 'repairDone';
  if (choice === 'taped') {
    H.stats.taped = (H.stats.taped || 0) + 1;
    const ws = (state.meta && state.meta.worldSeed) || 0;
    H.pendingLeakClock = clock + 2880 + Math.floor(hash(ws * 0.61 + ev.startClock * 0.29) * 600);
    sfx = 'wrench';
  } else if (choice === 'skip') {
    const ws = (state.meta && state.meta.worldSeed) || 0;
    const roll = hash(ws * 1.37 + ev.startClock * 0.53 + 11.3);
    if (roll < 0.35) {
      H.pendingLeakClock = clock + 1440 + Math.floor(hash(ws * 0.43 + ev.startClock) * 600);
    } else {
      withFx(state, ev, () => addOperatorXp(state, LEAK_SKIP_XP, events));
      H.stats.fixed = (H.stats.fixed || 0) + 1;
      tone = 'good';
    }
  } else {
    withFx(state, ev, () => {
      fxStress(state, -4);
      addOperatorXp(state, LEAK_FIX_XP, events);
    });
    H.stats.fixed = (H.stats.fixed || 0) + 1;
    tone = 'good';
  }
  ev.task = taskLabel;
  const entry = finishHome(state, choice, { timeout: false }, events);
  pushHomeDoneAlert(state, events, entry, tone);
  events.push({ type: 'sound', name: sfx });
}

/**
 * Per-minute tick: leak drain, repair-task completion, timeout, and starting the scheduled event.
 * While a crisis is active the home event is frozen (deadline, work timer and leak drain pause).
 */
export function stepHomeEvents(state, seed, events) {
  if (!state || typeof state !== 'object') return;
  if (!state.home || typeof state.home !== 'object') state.home = defaultHomeState();
  const H = state.home;
  if (!H.stats) H.stats = defaultHomeState().stats;
  const clock = state.clockMin;
  const list = events || [];
  const ev = H.event;

  if (ev) {
    // 0) one emergency at a time: freeze while a crisis is active
    if (state.crisis && state.crisis.active) {
      ev.deadlineClock += 1;
      if (ev.stepDoneClock) ev.stepDoneClock += 1;
      return;
    }
    // 1) the leak keeps draining the tank every minute while it is open
    if (ev.kind === 'leak') {
      const rate = ev.valveClosed ? LEAK_RATE_VALVE : LEAK_RATE_FULL;
      const w = state.farm.water;
      const loss = Math.min(w.tankL, rate);
      if (loss > 0) {
        w.tankL = Math.round(Math.max(0, w.tankL - loss) * 100) / 100;
        ev.leakL = Math.round(((ev.leakL || 0) + loss) * 1000) / 1000;
      }
    }
    // 2) a multi-minute repair task completes
    if (ev.step === 'working' && clock >= ev.stepDoneClock) {
      completeWork(state, ev, list);
      return;
    }
    // 3) deadline
    if (H.event && clock >= H.event.deadlineClock) {
      const res = applyHomeChoice(state, null, true, list);
      const entry = finishHome(state, res.choice, { timeout: true, outcome: res.outcome || null }, list);
      pushHomeDoneAlert(state, list, entry, res.tone);
      list.push({ type: 'sound', name: 'warn' });
      return;
    }
  }

  // 4) start scheduled events (only when nothing else is active)
  if (!H.event && state.status === 'playing') {
    if (H.pendingLeakClock && clock >= H.pendingLeakClock) {
      H.pendingLeakClock = 0;
      startLeak(state, clock, list, true);
      return;
    }
    const ws = (state.meta && state.meta.worldSeed) || 0;
    const day = dayOf(clock);
    // S71: knock timing follows the rain (seed constant override = pre-S71 probe baseline).
    const fx = s71TimeFx(seed);
    for (const s of homeSchedule(ws, day, fx)) {
      if (s.startAbs === clock) {
        if (s.kind === 'knock') startKnock(state, s, list);
        else startLeak(state, clock, list, false);
        break;
      }
    }
  }
}
