// src/decisionMatrix.js — S22: pure resolver for the DECISION MATRIX popup.
// Answers one question from real state only: "is there a situation waiting for a decision right now,
// and what are the real choices?" No DOM, no timers, no randomness, no side effects.
//
// Priority: crisis > home leak (actionable repair step) > visitor at the gate > outpost side event.
// The S18a KNOCK event is excluded on purpose — it keeps its own dedicated popup (knockDecision.js).
// Every situation carries a signature `key` (event + instance + home step) so the popup can tell a new
// step from the one the player dismissed with "decide later".

import { getCrisisEvent, choiceAvailability } from './events.js';
import { homeChoices, LEAK_FIX_XP } from './homeEvents.js';
import { activeOutpost, outpostChoices } from './outpostEvents.js';
import { activeVisitor, visitorChoices, visitorCluesSeen } from './visitors.js';
import { visitorMemory } from './originStory.js';
import { peopleTalk } from './originStory.js'; // S71: line picked by weather / season / memory
import { plotName, t } from './i18n.js';

/** Home leak steps that actually ask the player to choose something (working = no choices). */
export const DECISION_AUTO_STEPS = ['decide', 'locate', 'isolate', 'patch', 'test'];

/** One sound cue per situation (all synthesised / recorded cues already in src/audio.js). */
export const DECISION_CUES = Object.freeze({
  'crisis:storm_outage': 'thunderNear',
  'crisis:perimeter_breach': 'intrusionSiren',
  'crisis:thermal_spike': 'heatPing',
  'crisis:sensor_drift': 'sensorBeep',
  'crisis:service_crash': 'serverDown',
  'crisis:supply_freeze': 'freezerSiren',
  'crisis:blight_outbreak': 'blightAlert',
  'crisis:battery_thermal': 'critical',
  'crisis:backup_corrupt': 'backupArpeggio',
  'home:leak': 'drip',
  'outpost:gate_dog': 'dogBark',
  'outpost:parcel_drop': 'parcelThud',
  'outpost:greenhouse_tarp': 'windGust',
  'outpost:inverter_fan': 'fanRattle',
  'outpost:radio_call': 'radioStatic',
  'visitor:visitor': 'visitorArrive',
});

/** The 15 situations that have a painted Canvas 2D scene (src/ui/situationArt.js) + caption key. */
export const DECISION_ART_KEYS = Object.freeze({
  'crisis:storm_outage': 'decision.art.storm_outage',
  'crisis:perimeter_breach': 'decision.art.perimeter_breach',
  'crisis:thermal_spike': 'decision.art.thermal_spike',
  'crisis:sensor_drift': 'decision.art.sensor_drift',
  'crisis:service_crash': 'decision.art.service_crash',
  'crisis:supply_freeze': 'decision.art.supply_freeze',
  'crisis:blight_outbreak': 'decision.art.blight_outbreak',
  'crisis:battery_thermal': 'decision.art.battery_thermal',
  'crisis:backup_corrupt': 'decision.art.backup_corrupt',
  'home:leak': 'decision.art.leak',
  'outpost:gate_dog': 'decision.art.gate_dog',
  'outpost:parcel_drop': 'decision.art.parcel_drop',
  'outpost:greenhouse_tarp': 'decision.art.greenhouse_tarp',
  'outpost:inverter_fan': 'decision.art.inverter_fan',
  'outpost:radio_call': 'decision.art.radio_call',
  'visitor:visitor': 'decision.art.visitor',
});

/** Situation list in display order (crisis deck, home, outpost deck, visitor). */
export const DECISION_SITUATIONS = Object.freeze(Object.keys(DECISION_ART_KEYS));

const SITUATION_ICONS = Object.freeze({
  storm_outage: 'storm',
  perimeter_breach: 'shield',
  thermal_spike: 'thermometer',
  sensor_drift: 'activity',
  service_crash: 'db',
  supply_freeze: 'snow',
  blight_outbreak: 'farm',
  battery_thermal: 'battery',
  backup_corrupt: 'db',
  leak: 'drop',
  gate_dog: 'home',
  parcel_drop: 'inbox',
  greenhouse_tarp: 'cloud',
  inverter_fan: 'cpu',
  radio_call: 'radio',
  visitor: 'user',
});

const CHOICE_ICONS = Object.freeze({
  // knock (unused here, kept so the table reads as one map)
  open: 'energy', talk: 'shield', ignore: 'clock',
  // leak
  attend: 'wrench', shutoff: 'energy', ignore_leak: 'clock', trace: 'activity', rush: 'play',
  valve: 'rotate', plug_wet: 'wrench', patch: 'wrench', tape: 'wrench', test: 'shield', skip: 'play',
  // outpost
  feed: 'farm', water: 'drop', shoo: 'arrow', leave: 'clock', tie: 'wrench', weight: 'layers',
  clean: 'rotate', tap: 'wrench', answer: 'radio', listen: 'user', off: 'mute',
  // crisis
  shed: 'power', override: 'energy', ride: 'play', lights: 'sun', cameras: 'warroom',
  cool: 'snow', vent: 'activity', accept: 'warn', restart: 'rotate', rollback: 'db', manual: 'wrench',
  recalibrate: 'sliders', ration: 'scale', trade: 'layers', forage: 'search', isolate: 'lock',
  compost: 'layers', burn: 'warn', shade: 'sun',
  // backup_corrupt (S42)
  rebuild: 'db', wipe: 'layers',
  // visitor
  greet: 'user', turn_away: 'x',
});

const REASON_KEYS = Object.freeze({
  not_verified: 'war.matrix.needVerified',
  no_compost: 'war.matrix.needCompost',
  need_parts: 'home.needParts',
  working: 'home.busy',
  none: 'home.busy',
  invalid: 'home.busy',
});

function clockOf(state) {
  const c = Number(state && state.clockMin);
  return Number.isFinite(c) ? c : 0;
}

function remOf(deadlineClock, clock) {
  const d = Number(deadlineClock);
  if (!Number.isFinite(d)) return 0;
  return Math.max(0, Math.ceil(d - clock));
}

function choiceRow(id, action, opts = {}) {
  const ok = opts.ok !== false;
  return {
    id,
    action,
    labelKey: opts.labelKey || `choice.${id}`,
    subKey: opts.subKey || null,
    icon: opts.icon || CHOICE_ICONS[id] || 'arrow',
    ok,
    reason: ok ? null : opts.reason || 'none',
    reasonKey: ok ? null : REASON_KEYS[opts.reason] || 'home.busy',
  };
}

function leakDescription(step, rem, parts) {
  if (step === 'decide') return { descKey: 'home.leak.decide.desc', descParams: { m: rem, parts } };
  if (step === 'locate') return { descKey: 'home.leak.locate.desc', descParams: { m: rem, parts } };
  if (step === 'isolate') return { descKey: 'home.leak.isolate.desc', descParams: { m: rem, parts } };
  if (step === 'patch') return { descKey: parts > 0 ? 'home.leak.patch.desc' : 'home.leak.patch.descNoParts', descParams: { m: rem, parts } };
  return { descKey: 'home.leak.test.desc', descParams: { m: rem, parts, xp: LEAK_FIX_XP } };
}

/**
 * Resolve the pending decision situation, or null when nothing needs the player right now.
 * Returned shape:
 *   { key, kind, eventId, artKey, situation, step, severity, titleKey, titleParams,
 *     descKey, descParams, icon, rem, cue, choices:[{ id, action, labelKey, subKey, icon, ok, reason, reasonKey }] }
 */
export function pendingDecision(state) {
  if (!state || state.status !== 'playing') return null;
  const clock = clockOf(state);

  // ── 1. crisis (highest priority — the deadline is the run's main threat) ──
  const crisis = state.crisis && state.crisis.active;
  if (crisis && crisis.id) {
    const def = getCrisisEvent(crisis.id);
    if (def && Array.isArray(def.choices) && def.choices.length) {
      const rem = remOf(crisis.deadlineClock, clock);
      const meta = crisis.meta || {};
      const situation = `crisis:${def.id}`;
      const params = {
        container: meta.container || '—',
        plot: meta.plotId ? plotName(meta.plotId, state) : '—',
      };
      const choices = def.choices.map((ch) => {
        const a = choiceAvailability(state, crisis, ch.id);
        return choiceRow(ch.id, 'crisis-choice', {
          labelKey: `crisis.${def.id}.choice.${ch.id}`,
          icon: CHOICE_ICONS[ch.id] || 'arrow',
          ok: !!(a && a.ok),
          reason: a ? a.reason : 'none',
        });
      });
      return {
        key: `crisis:${def.id}:${Math.round(Number(crisis.startedClock) || 0)}:${Math.round(Number(crisis.deadlineClock) || 0)}`,
        kind: 'crisis',
        eventId: def.id,
        artKey: def.id,
        situation,
        step: null,
        severity: def.severity === 'critical' ? 'critical' : 'warn',
        titleKey: `crisis.${def.id}.name`,
        titleParams: {},
        descKey: `crisis.${def.id}.desc`,
        descParams: params,
        icon: SITUATION_ICONS[def.id] || 'warn',
        rem,
        cue: DECISION_CUES[situation] || 'warn',
        choices,
      };
    }
  }

  // ── 2. home leak (actionable steps only; knock keeps the S18a popup; working = pure waiting) ──
  const h = state.home && state.home.event;
  if (h && h.kind === 'leak' && DECISION_AUTO_STEPS.includes(h.step)) {
    const raw = homeChoices(state);
    if (raw.length) {
      const rem = remOf(h.deadlineClock, clock);
      const parts = Number(state.home && state.home.parts) || 0;
      const desc = leakDescription(h.step, rem, parts);
      const choices = raw.map((c) => choiceRow(c.id, 'home-choice', {
        labelKey: `home.choice.${c.id}`,
        icon: CHOICE_ICONS[c.id] || 'arrow',
        ok: !!c.ok,
        reason: c.reason || 'none',
      }));
      return {
        key: `home:leak:${h.id != null ? h.id : `${h.day || 0}:${Math.round(Number(h.startClock) || 0)}`}:${h.step}`,
        kind: 'home',
        eventId: 'leak',
        artKey: 'leak',
        situation: 'home:leak',
        step: h.step,
        severity: 'warn',
        titleKey: 'home.leak.name',
        titleParams: {},
        descKey: desc.descKey,
        descParams: desc.descParams,
        icon: SITUATION_ICONS.leak,
        rem,
        cue: DECISION_CUES['home:leak'],
        choices,
      };
    }
  }

  // ── 3. visitor at the gate (intent stays hidden; only observed clues are passed through) ──
  const v = activeVisitor(state);
  if (v) {
    const raw = visitorChoices(state);
    if (raw.length) {
      const rem = remOf(v.deadlineClock, clock);
      const name = t(`visitor.persona.${v.visitorId}.name`);
      const choices = raw.map((c) => choiceRow(c.id, 'visitor-choice', {
        labelKey: `visitor.choice.${c.id}`,
        subKey: `visitor.choice.${c.id}Sub`,
        icon: c.id === 'greet' ? 'user' : 'x',
        ok: true,
      }));
      // S41: the popup opens the moment a visitor arrives, so it shows the observed clues right
      // away (S40 playtest: 5 of 11 blind greetings were robbed). Intent is still never exposed.
      const clueText = visitorCluesSeen(v).map((id) => t(`visitor.clue.${id}.short`)).join(' · ');
      const descKey = 'visitor.banner.detailSeen';
      const descParams = { clues: clueText || '—', m: rem };
      // S63: what this visitor remembers of the operator (met / refused / trust) — shown in the popup.
      const vmem = visitorMemory(state, v.visitorId);
      // S71: what the visitor says — same pool / same pick as the WAR-ROOM card.
      const vtalk = peopleTalk(state, 'visitor', v);
      return {
        key: `visitor:${v.id != null ? v.id : `${v.day || 0}:${Math.round(Number(v.startClock) || 0)}`}`,
        kind: 'visitor',
        eventId: 'visitor',
        artKey: 'visitor',
        situation: 'visitor:visitor',
        step: null,
        severity: 'info',
        titleKey: 'visitor.banner.title',
        titleParams: { name },
        descKey,
        descParams,
        memoryKey: vmem.key,
        memoryParams: vmem.params,
        talkKey: vtalk.key,
        talkParams: vtalk.params,
        talkData: { who: 'visitor', memory: vtalk.memory, ctx: vtalk.ctx, season: vtalk.season, weather: vtalk.weather },
        icon: SITUATION_ICONS.visitor,
        rem,
        cue: DECISION_CUES['visitor:visitor'],
        choices,
      };
    }
  }

  // ── 4. outpost side event ──
  const oe = activeOutpost(state);
  if (oe && oe.kind) {
    const raw = outpostChoices(state);
    if (raw.length) {
      const rem = remOf(oe.deadlineClock, clock);
      const situation = `outpost:${oe.kind}`;
      const choices = raw.map((c) => choiceRow(c.id, 'outpost-choice', {
        labelKey: `outpost.choice.${c.id}`,
        icon: CHOICE_ICONS[c.id] || 'arrow',
        ok: c.ok !== false,
        reason: c.reason || 'none',
      }));
      return {
        key: `outpost:${oe.kind}:${oe.id != null ? oe.id : `${oe.day || 0}:${Math.round(Number(oe.startClock) || 0)}`}`,
        kind: 'outpost',
        eventId: oe.kind,
        artKey: oe.kind,
        situation,
        step: null,
        severity: 'info',
        titleKey: `outpost.${oe.kind}.name`,
        titleParams: {},
        descKey: `outpost.${oe.kind}.desc`,
        descParams: { m: rem },
        icon: SITUATION_ICONS[oe.kind] || 'info',
        rem,
        cue: DECISION_CUES[situation] || 'info',
        choices,
      };
    }
  }

  return null;
}

/** Caption key for the painted scene of a situation (falls back to the visitor caption). */
export function decisionArtKey(situation) {
  return DECISION_ART_KEYS[situation] || 'decision.art.visitor';
}

/** Cue for a situation (falls back to 'info'). */
export function decisionCue(situation) {
  return DECISION_CUES[situation] || 'info';
}
