//
// Scope M — The Origin Will: pure narrative layer.
//
// 1) Prologue frames: 4 beats shown once per fresh save (DAY 0 03:17 → the predecessor's
//    ARCHIVE → the 90-day MISSION framing → SYSTEM READY). Tone: sombre but hopeful,
//    a builder's log — Day 90 is when the ROAD opens and you choose whether to reconnect
//    as a supplicant or as someone who stands on their own. No rescue framing.
// 2) Predecessor archive: 6 quiet info beats dropped into the alert feed over the run
//    (Day 1 / 7 / 30 / 60 / after the first crisis / Day 90). Feed-only, no balance effect.
// 3) Context-aware narratives for people events (knock at the door, visitors at the gate):
//    signal -> motive today -> price of the choice -> echo tomorrow. The narration
//    always matches what the player sees (porch light, blackout, weather, trait) and never
//    reveals a hidden knock variant or visitor intent.
// 4) Short causal reasons for non-person losses (crop death / spoilage) are attached to the
//    existing alerts by simulation.js via `cropDeathCause()` / `spoilageCause()`.
//
// Pure logic (Node-safe, no DOM, no balance changes). TH/EN copy lives in src/i18n.js.

import { pushAlert } from './alerts.js';
import { seasonForDay } from './weather.js';
import { dayOf } from './util.js';

// ── 1. Prologue ───────────────────────────────────────────────────────────────

/** The 4 prologue frames in show order. UI renders tag/title/body through i18n. */
export const PROLOGUE_FRAMES = [
  { id: 'day0', tagKey: 'prologue.f0.tag', titleKey: 'prologue.f0.title', bodyKey: 'prologue.f0.body' },
  { id: 'archive', tagKey: 'prologue.f1.tag', titleKey: 'prologue.f1.title', bodyKey: 'prologue.f1.body' },
  { id: 'mission', tagKey: 'prologue.f2.tag', titleKey: 'prologue.f2.title', bodyKey: 'prologue.f2.body' },
  { id: 'ready', tagKey: 'prologue.f3.tag', titleKey: 'prologue.f3.title', bodyKey: 'prologue.f3.body' },
];

/** Fresh origin state (also used by hydrateState for saves created before Scope M). */
export function defaultOriginState() {
  return { prologueSeen: false, archiveSeen: [], crisisSurvived: false };
}

// ── 2. Predecessor archive beats ─────────────────────────────────────────────

/** Clock of Day N 06:00 (the run starts at Day 1 06:00 = 360). */
const dayClock = (day) => (day - 1) * 1440 + 360;

/**
 * Archive beats in intended fire order. `after_crisis` has no fixed clock: it becomes
 * due the first tick after a crisis was actually resolved (stats.crises > 0).
 */
export const ARCHIVE_BEATS = [
  { id: 'day1', clock: dayClock(1) },
  { id: 'day7', clock: dayClock(7) },
  { id: 'day30', clock: dayClock(30) },
  { id: 'day60', clock: dayClock(60) },
  { id: 'after_crisis' },
  { id: 'day90', clock: dayClock(90) },
];

const ARCHIVE_IDS = new Set(ARCHIVE_BEATS.map((b) => b.id));

/**
 * Defensive fill for state.origin. Never throws.
 * `ctx.legacy` marks a save created before Scope M: the prologue must NOT auto-show
 * (the player is mid-run) and every archive beat whose time already passed is marked
 * seen, so an old save never bursts six logs at once.
 */
export function hydrateOrigin(raw, ctx = {}) {
  const out = defaultOriginState();
  if (raw && typeof raw === 'object') {
    out.prologueSeen = raw.prologueSeen === true;
    if (Array.isArray(raw.archiveSeen)) {
      out.archiveSeen = [...new Set(raw.archiveSeen.filter((id) => ARCHIVE_IDS.has(id)))];
    }
    out.crisisSurvived = raw.crisisSurvived === true;
  }
  if (ctx && ctx.legacy) {
    out.prologueSeen = true;
    const clock = Number(ctx.clockMin);
    const crises = Number(ctx.crises) || 0;
    if (Number.isFinite(clock)) {
      for (const b of ARCHIVE_BEATS) {
        if (b.clock != null && clock >= b.clock && !out.archiveSeen.includes(b.id)) out.archiveSeen.push(b.id);
      }
    }
    if (crises > 0 || ctx.crisisSurvived === true) {
      out.crisisSurvived = true;
      if (!out.archiveSeen.includes('after_crisis')) out.archiveSeen.push('after_crisis');
    }
  }
  return out;
}

/**
 * Per-minute tick: emit at most ONE unseen archive beat as a quiet info alert.
 * Deterministic per save; the seen list lives in state.origin so it survives saves.
 * Returns the fired beat id, or null.
 */
export function stepOriginStory(state, seed, events) {
  void seed;
  if (!state || typeof state !== 'object' || state.status !== 'playing') return null;
  if (!state.origin || typeof state.origin !== 'object') state.origin = defaultOriginState();
  const O = state.origin;
  if (!Array.isArray(O.archiveSeen)) O.archiveSeen = [];
  if (state.stats && (state.stats.crises || 0) > 0) O.crisisSurvived = true;

  const clock = Number(state.clockMin) || 0;
  let due = null;
  for (const b of ARCHIVE_BEATS) {
    if (O.archiveSeen.includes(b.id)) continue;
    const isDue = b.id === 'after_crisis' ? O.crisisSurvived : clock >= b.clock;
    if (isDue) {
      due = b;
      break;
    }
  }
  if (!due) return null;

  O.archiveSeen.push(due.id);
  pushAlert(state, events, {
    key: `ARCHIVE:${due.id}`,
    severity: 'info',
    channel: 'SYSTEM',
    titleKey: `alert.archive.${due.id}`,
    source: 'archive',
    cooldownMin: 0,
    force: true, // archive entries must land even while EMQX is down — they are local logs
  });
  return due.id;
}

// ── 3. Shared world-context helpers (pure reads of real state) ───────────────

/** Weather family for narrative copy: sunny / cloudy / rain / storm. */
export function weatherKind(state) {
  const cur = String((state && state.weather && (state.weather.current || state.weather.main)) || 'SUNNY').toUpperCase();
  if (cur === 'STORM') return 'storm';
  if (cur === 'HEAVY_RAIN') return 'rain';
  if (cur === 'CLOUDY') return 'cloudy';
  return 'sunny';
}

/** True while the inverter has cut the load (blackout). */
export function isBlackout(state) {
  return !!(state && state.energy && state.energy.inverter && state.energy.inverter.blackout);
}

/** True when the porch floodlight really shines (LIGHTS relay on and no blackout). */
export function porchLightsOn(state) {
  const lights = state && state.energy && state.energy.relays && state.energy.relays.LIGHTS;
  return !!(lights && lights.on) && !isBlackout(state);
}

// ── 4. Knock narrative (never names the hidden variant) ──────────────────────

const NARR_KEYS = {
  signal: {
    lightsOn: {
      rain: 'home.knock.narr.signal.lightsOnRain',
      storm: 'home.knock.narr.signal.lightsOnRain',
      plain: 'home.knock.narr.signal.lightsOn',
    },
    dark: {
      blackout: 'home.knock.narr.signal.blackout',
      rain: 'home.knock.narr.signal.darkRain',
      storm: 'home.knock.narr.signal.darkRain',
      plain: 'home.knock.narr.signal.dark',
    },
  },
  motive: { on: 'home.knock.narr.motive.lightsOn', off: 'home.knock.narr.motive.dark' },
  echo: { on: 'home.knock.narr.echo.lightsOn', off: 'home.knock.narr.echo.dark' },
};

/**
 * Context-aware narrative record for an active knock (or for its log entry).
 * The popup never reveals the hidden variant, so every line speaks in conditionals
 * ("if it is a thief...") that stay true for neighbour / stranger / thief alike.
 * `choice` (open | talk | ignore | null) picks the matching "price" line.
 */
export function knockNarrative(state, ev, choice = null) {
  const lightsOn = porchLightsOn(state);
  const blackout = isBlackout(state);
  const wx = weatherKind(state);
  const rainy = wx === 'rain' || wx === 'storm';

  const sig = lightsOn
    ? (rainy ? NARR_KEYS.signal.lightsOn.rain : NARR_KEYS.signal.lightsOn.plain)
    : blackout
      ? NARR_KEYS.signal.dark.blackout
      : rainy
        ? NARR_KEYS.signal.dark.rain
        : NARR_KEYS.signal.dark.plain;

  const priceKey =
    choice === 'open'
      ? lightsOn
        ? 'home.knock.narr.price.openLightsOn'
        : 'home.knock.narr.price.openDark'
      : choice === 'talk'
        ? 'home.knock.narr.price.talk'
        : choice === 'ignore'
          ? 'home.knock.narr.price.ignore'
          : null;

  return {
    lightsOn,
    blackout,
    weather: wx,
    signalKey: sig,
    motiveKey: lightsOn ? NARR_KEYS.motive.on : NARR_KEYS.motive.off,
    priceKey,
    echoKey: lightsOn ? NARR_KEYS.echo.on : NARR_KEYS.echo.off,
  };
}

// ── 5. Visitor narrative (trait is visible; hidden intent is never asserted) ──

/**
 * Context narrative record for an active visitor stay (or its log entry).
 * Signal priority: rare hour > blackout > storm > rain > returning > usual midday visit.
 * Auntie Nuan (mae) gets her own rain/blackout lines (sticky rice after the rain).
 * The pre-decision echo line is trait-based; `resultEchoKey()` is the post-decision
 * consequence actually stored in the visit log.
 */
export function visitorNarrative(state, ev) {
  const wx = weatherKind(state);
  const blackout = isBlackout(state);
  const rare = !!(ev && ev.rare);
  const returning = !!(ev && ev.return);
  const trait = (ev && ev.trait) || 'unknown';
  const id = (ev && ev.visitorId) || 'mae';

  let signalKey;
  if (rare) {
    signalKey = 'visitor.narr.signal.rare';
  } else if (blackout) {
    signalKey = id === 'mae' ? 'visitor.narr.mae.signal.blackout' : 'visitor.narr.signal.blackout';
  } else if (wx === 'storm') {
    signalKey = id === 'mae' ? 'visitor.narr.mae.signal.rain' : 'visitor.narr.signal.storm';
  } else if (wx === 'rain') {
    signalKey = id === 'mae' ? 'visitor.narr.mae.signal.rain' : 'visitor.narr.signal.rain';
  } else if (returning) {
    signalKey = id === 'mae' ? 'visitor.narr.mae.signal.return' : 'visitor.narr.signal.return';
  } else {
    signalKey = id === 'mae' ? 'visitor.narr.mae.signal.normal' : 'visitor.narr.signal.normal';
  }

  return {
    visitorId: id,
    trait,
    weather: wx,
    blackout,
    signalKey,
    motiveKey: `visitor.narr.motive.${id}`,
    priceKey: `visitor.narr.price.${trait}`,
    echoKey: `visitor.narr.echo.${trait}`,
  };
}

/** Post-decision consequence key that matches the REAL outcome (for the visit log). */
export function visitorResultEchoKey(persona, choice, timeout, chain) {
  if (timeout || choice === 'ignore') return 'visitor.narr.result.ignore';
  if (choice === 'turn_away') {
    return persona && persona.intent === 'hostile' ? 'visitor.narr.result.turnHostile' : 'visitor.narr.result.turnKind';
  }
  // greet
  if (persona && persona.intent === 'hostile') return 'visitor.narr.result.greetHostile';
  return chain ? 'visitor.narr.result.greetKindChain' : 'visitor.narr.result.greetKind';
}

// ── 5b. S63: memory — what the outpost remembers about the person at the gate / door ──

const MEM_DISPLAY_MAX = 99;

function memCount(map, id) {
  const v = map && typeof map === 'object' ? Number(map[id]) : 0;
  return Number.isFinite(v) && v > 0 ? Math.min(MEM_DISPLAY_MAX, Math.round(v)) : 0;
}

/**
 * S63: how this visitor persona remembers the operator — read from the existing state.visitors
 * met / refused / trust maps (greet = met, turn_away = refused). Pure, never writes state.
 * key is null when there is no history yet; hidden intent is never included.
 */
export function visitorMemory(state, visitorId) {
  const V = state && state.visitors;
  const id = typeof visitorId === 'string' ? visitorId : '';
  const met = memCount(V && V.met, id);
  const refused = memCount(V && V.refused, id);
  const trust = memCount(V && V.trust, id);
  let key = null;
  if (met > 0 && refused > 0) key = 'visitor.memory.both';
  else if (met > 0) key = trust >= 2 ? 'visitor.memory.trusted' : 'visitor.memory.helped';
  else if (refused > 0) key = 'visitor.memory.refused';
  return { id, met, refused, trust, key, params: { met, refused, trust } };
}

/**
 * S63: how the outpost remembers earlier knocks at the front door — read from state.home.log
 * (knock entries only; answered = open / talk, ignored = ignore or timeout). Pure; the hidden
 * variant is never returned.
 */
export function knockMemory(state) {
  const log = state && state.home && Array.isArray(state.home.log) ? state.home.log : [];
  let knocks = 0;
  let answered = 0;
  for (const e of log) {
    if (!e || e.kind !== 'knock') continue;
    knocks += 1;
    if (e.choice === 'open' || e.choice === 'talk') answered += 1;
  }
  const ignored = knocks - answered;
  const key = knocks <= 0 ? null : answered > 0 && ignored > 0 ? 'home.knock.memory.both' : answered > 0 ? 'home.knock.memory.answered' : 'home.knock.memory.ignored';
  return { knocks, answered, ignored, key, params: { n: knocks, a: answered, i: ignored } };
}

// ── 5c. S71: what people say — one dialogue line picked from a pool by real context ──
//
// Pure reads only: the speaking context is the live weather family, the season of the current
// day and what the outpost remembers of this person (visitorMemory / knockMemory). The line is
// chosen deterministically from the event's own start clock so every re-render shows the same
// words, and hidden intent / hidden knock variant are never part of the result.

const TALK_WET_SEASONS = new Set(['monsoon', 'late_monsoon', 'storm_season']);
const TALK_HEAT_SEASONS = new Set(['dry_heat', 'heat_wave']);

function talkHash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** S71: speech context — rainy/stormy weather wins, then the weather season of the current day. */
export function peopleContext(state) {
  const wx = weatherKind(state);
  const clock = Number(state && state.clockMin);
  const day = Number.isFinite(clock) ? dayOf(clock) : 1;
  const season = seasonForDay(day).id;
  const rainy = wx === 'rain' || wx === 'storm';
  const group = rainy ? 'rain' : TALK_HEAT_SEASONS.has(season) ? 'heat' : TALK_WET_SEASONS.has(season) ? 'wet' : 'calm';
  return { weather: wx, day, season, group, rainy };
}

function talkSeed(kind, ev, id) {
  const start = Number(ev && ev.startClock);
  const day = Number(ev && ev.day) || (Number.isFinite(start) ? dayOf(start) : 1);
  const s = String(id || '');
  let ch = 0;
  for (let i = 0; i < s.length; i++) ch = (ch + s.charCodeAt(i) * (i + 3)) % 97;
  return day * 53.17 + (Number.isFinite(start) ? start * 0.731 : 0) + ch * 7.13 + (kind === 'knock' ? 19.7 : 3.3);
}

/**
 * S71: the line this person says right now (i18n key + params), picked from the pool for the
 * real context. `kind` is 'visitor' (active stay / log entry) or 'knock' (active knock).
 * Returns { key, params, line, ctx, memory, season, weather }; key is null for bad input.
 */
export function peopleTalk(state, kind, ev) {
  if (!state || typeof state !== 'object') return { key: null, params: {}, line: null, ctx: null, memory: null, season: null, weather: null };
  const context = peopleContext(state);
  if (kind === 'visitor') {
    const id = (ev && ev.visitorId) || 'mae';
    const mem = visitorMemory(state, id);
    const memory = !mem.key ? 'first' : mem.refused > 0 ? 'refused' : 'back';
    const line = talkHash(talkSeed('visitor', ev, id)) < 0.5 ? 'a' : 'b';
    return { key: `talk.visitor.${context.group}.${memory}.${line}`, params: { n: mem.met, r: mem.refused, t: mem.trust }, line, ctx: context.group, memory, season: context.season, weather: context.weather };
  }
  if (kind === 'knock') {
    const km = knockMemory(state);
    const memory = !km.key ? 'first' : km.ignored > 0 ? 'ignored' : 'answered';
    const line = talkHash(talkSeed('knock', ev, 'door')) < 0.5 ? 'a' : 'b';
    return { key: `talk.knock.${context.group}.${memory}.${line}`, params: { n: km.knocks, a: km.answered, i: km.ignored }, line, ctx: context.group, memory, season: context.season, weather: context.weather };
  }
  return { key: null, params: {}, line: null, ctx: null, memory: null, season: null, weather: null };
}

// ── 6. Day-90 framing (victory modal epilogue) ───────────────────────────────

/** i18n key of the Day-90 epilogue line shown in the victory modal. */
export const DAY90_EPILOGUE_KEY = 'modal.victory.epilogue';

// ── 7. Causes for non-person losses (crop death / food spoilage) ─────────────

/**
 * Short in-world reason a plot died, derived from its REAL state at the minute it died.
 * Returns a cause id resolved by i18n (`alert.crop_died.cause.<id>`).
 */
export function cropDeathCause(plot, state) {
  if (!plot || typeof plot !== 'object') return 'weak';
  const blightPlot =
    state && state.crisis && state.crisis.active && state.crisis.active.id === 'blight_outbreak'
      ? state.crisis.active.meta && state.crisis.active.meta.plotId
      : null;
  const m = Number(plot.moisture);
  // A crop that died while "ready" rotted or withered on the plant — different story than a young bed.
  if (plot.status === 'ready' || (Number(plot.growth) >= 100 && plot.status !== 'fallow')) {
    if (Number.isFinite(m) && m > 92) return 'ready_rot';
    return 'ready_dry';
  }
  if (blightPlot && plot.id === blightPlot) return 'blight';
  if (Number.isFinite(m)) {
    if (m < 28) return 'drought';
    if (m > 90) return 'waterlogged';
  }
  const npk = Math.min(Number(plot.n), Number(plot.p), Number(plot.k));
  if (Number.isFinite(npk) && npk < 15) return 'nutrient';
  return 'weak';
}

/**
 * Short in-world reason the cold chain is losing fresh food right now
 * (resolved by i18n as `alert.spoil.cause.<id>` on the freezer alerts).
 */
export function spoilageCause(state) {
  if (isBlackout(state)) return 'blackout';
  const freezer = state && state.energy && state.energy.relays && state.energy.relays.FREEZER;
  if (!(freezer && freezer.on)) return 'relay_off';
  const activeCrisis = state && state.crisis && state.crisis.active ? state.crisis.active.id : null;
  if (activeCrisis === 'thermal_spike') return 'thermal';
  const temp = Number(state && state.weather && state.weather.tempC);
  if (Number.isFinite(temp) && temp >= 33) return 'heat';
  return 'warm';
}
