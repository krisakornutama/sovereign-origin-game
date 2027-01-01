// tests/storyBeats.test.mjs — P1 story layer: 14 time-windowed beats, deterministic planning,
// quiet feed-only alerts, flags + evidence, gate/visitor hooks, legacy/load behaviour, i18n.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { SAVE_VERSION, createInitialState, hydrateState } from '../src/state.js';
import { stepMinute } from '../src/simulation.js';
import { homeChoose } from '../src/homeEvents.js';
import { activeVisitor, visitorChoose } from '../src/visitors.js';
import {
  EVIDENCE_KINDS,
  defaultStoryState,
  evidenceOf,
  flagCount,
  gateStyleOf,
  gateTone,
  getEvidence,
  getFlag,
  hasFlag,
  recordGateChoice,
  setFlag,
} from '../src/storyState.js';
import {
  STORY_BEATS,
  STORY_BEAT_COUNT,
  STORY_BEAT_IDS,
  STORY_FIRED_FLAG,
  STORY_LAST_DAY_FLAG,
  STORY_MIN_GAP_DAYS,
  beatCloseClock,
  beatFlagKey,
  beatInWindow,
  beatOpenClock,
  beatPlanClock,
  beatPlanDay,
  beatStatus,
  firedBeatIds,
  getStoryBeat,
  stepStoryBeats,
  storyBeatSummary,
} from '../src/storyBeats.js';
import { alertText, hasKey, setLang, t } from '../src/i18n.js';
import { dayOf } from '../src/util.js';

const seed = await loadSeed();
const mkState = (seedInt = 0x51a7c0) => createInitialState(seed, { seedInt });

/** Mark every beat except `keepId` as already missed so a test isolates one beat. */
function sealOthers(st, keepId) {
  for (const def of STORY_BEATS) if (def.id !== keepId) setFlag(st, def.flag, 0);
}

/** Advance minute by minute until a knock is on the card (or fail after maxDays). */
function advanceToKnock(st, maxDays = 40) {
  for (let i = 0; i < maxDays * 1440; i++) {
    if (st.home && st.home.event && st.home.event.kind === 'knock') return st.home.event;
    stepMinute(st, seed);
    if (st.status !== 'playing') break;
  }
  return null;
}

/** Advance minute by minute until a visitor is at the gate (or fail after maxDays). */
function advanceToVisitor(st, maxDays = 30) {
  for (let i = 0; i < maxDays * 1440; i++) {
    const ev = activeVisitor(st);
    if (ev) return ev;
    stepMinute(st, seed);
    if (st.status !== 'playing') break;
  }
  return null;
}

test('P1 beat table: 14 beats with valid ids, day windows, minute-of-day, keywords and i18n', () => {
  assert.equal(STORY_BEAT_COUNT, 14);
  assert.equal(STORY_BEATS.length, 14);
  assert.equal(new Set(STORY_BEAT_IDS).size, 14);
  assert.equal(STORY_MIN_GAP_DAYS, 2);
  let prevOpen = 0;
  STORY_BEATS.forEach((b, i) => {
    assert.match(b.id, /^[a-z][a-z0-9_]*$/);
    assert.equal(b.ord, i + 1);
    assert.equal(b.flag, beatFlagKey(b.id));
    assert.equal(b.flag, `beat_${b.id}`);
    assert.equal(b.alertKey, `alert.story.${b.id}`);
    assert.equal(b.evidenceKey, `story.evidence.${b.id}`);
    assert.ok(b.openDay >= 2 && b.closeDay <= 89 && b.openDay <= b.closeDay, `${b.id} window inside the run`);
    assert.ok(b.openDay >= prevOpen, 'table is chronological by openDay');
    prevOpen = b.openDay;
    assert.ok(Number.isInteger(b.fireMin) && b.fireMin >= 0 && b.fireMin <= 1439, `${b.id} fireMin`);
    assert.ok(EVIDENCE_KINDS.includes(b.evidenceKind), `${b.id} evidence kind`);
    assert.equal(typeof b.when, 'function');
    assert.match(b.timeWindow, /^\d\d:\d\d$/);
    // no beat may fire on day 1 (the prologue day stays quiet)
    assert.ok(beatOpenClock(b) > 1440);
    // i18n: alert title + evidence label exist in both languages
    assert.ok(hasKey(b.alertKey), `${b.alertKey} in DICT`);
    assert.ok(hasKey(b.evidenceKey), `${b.evidenceKey} in DICT`);
    setLang('th');
    const th = t(b.alertKey);
    const thEv = t(b.evidenceKey);
    setLang('en');
    const en = t(b.alertKey);
    const enEv = t(b.evidenceKey);
    assert.ok(th && th !== b.alertKey && en && en !== b.alertKey);
    assert.ok(thEv && thEv !== b.evidenceKey && enEv && enEv !== b.evidenceKey);
    assert.notEqual(th, en);
    assert.match(th, /บันทึกฐาน/);
    assert.match(en, /^OUTPOST LOG · /);
  });
  for (const clue of ['feed', 'help', 'scout']) {
    const key = `story.evidence.clue_${clue}`;
    assert.ok(hasKey(key), `${key} in DICT`);
    setLang('th');
    assert.ok(t(key) && t(key) !== key);
    setLang('en');
    assert.ok(t(key) && t(key) !== key);
  }
  setLang('th');
  // unknown ids are handled without throwing
  assert.equal(getStoryBeat('nope'), null);
  assert.equal(beatPlanDay('nope', 1), null);
  assert.equal(beatOpenClock('nope'), null);
  assert.equal(beatCloseClock('nope'), null);
});

test('P1 planning: deterministic per (worldSeed, beat), inside the window, spread across seeds', () => {
  const seeds = [0, 1, 2, 3, 7, 42, 99, 1234, 98765, 0x51a7c0, 0xbeef, 0xdead, 777777, 42424242, 13, 21, 88, 144, 512, 9001, 31337, 65535, 1000003, 271828, 314159, 8675309, 111, 222, 333, 444];
  for (const b of STORY_BEATS) {
    const days = new Set();
    for (const ws of seeds) {
      const d = beatPlanDay(b, ws);
      assert.ok(Number.isInteger(d) && d >= b.openDay && d <= b.closeDay, `${b.id} plan day in window for ws ${ws}`);
      assert.equal(beatPlanDay(b.id, ws), d, 'stable for the same input');
      assert.equal(beatPlanClock(b, ws), (d - 1) * 1440 + b.fireMin);
      days.add(d);
    }
    const span = b.closeDay - b.openDay + 1;
    assert.ok(days.size >= Math.min(span, 3), `${b.id} plan day varies with the seed (got ${days.size} distinct of span ${span})`);
  }
  // nearby seeds are decorrelated by the mix (two adjacent seeds rarely land on the same day for all beats)
  const same = STORY_BEATS.filter((b) => beatPlanDay(b, 1000) === beatPlanDay(b, 1001)).length;
  assert.ok(same < STORY_BEATS.length, 'adjacent seeds do not plan every beat on the same day');
});

test('P1 firing: an eligible beat fires once as a quiet feed-only alert with flag + evidence', () => {
  for (const ws of [0x51a7c0, 12345, 777]) {
    const st = mkState(ws);
    st.energy.battery.soc = 62;
    st.energy.inverter.blackout = false;
    const def = getStoryBeat('first_morning');
    const clock = beatPlanClock(def, ws);
    st.clockMin = clock;
    const before = JSON.stringify({
      energy: st.energy,
      food: st.food,
      operator: st.operator,
      farm: st.farm,
      home: st.home,
      visitors: st.visitors,
      stats: { ...st.stats, alertsSent: 0 },
      weather: st.weather,
    });
    const events = [];
    const fired = stepStoryBeats(st, seed, events);
    assert.equal(fired, 'first_morning');
    const day = dayOf(clock);
    assert.equal(getFlag(st, 'beat_first_morning'), day);
    assert.equal(getFlag(st, STORY_LAST_DAY_FLAG), day);
    assert.equal(flagCount(st, STORY_FIRED_FLAG), 1);
    assert.equal(events.length, 2);
    assert.equal(events[0].type, 'alert');
    assert.deepEqual(events[1], { type: 'story_beat', beat: 'first_morning', day });
    // quiet feed-only alert
    const storyAlerts = st.alerts.filter((a) => a.source === 'story');
    assert.equal(storyAlerts.length, 1);
    const a = storyAlerts[0];
    assert.equal(a.event_key, 'STORY:first_morning');
    assert.equal(a.titleKey, 'alert.story.first_morning');
    assert.equal(a.severity, 'info');
    assert.equal(a.channel, 'SYSTEM');
    assert.equal(a.sent, true);
    assert.equal(a.suppressed, null);
    assert.equal(a.created_at, clock);
    assert.ok(!('popup' in a) && !('modal' in a));
    // evidence entry
    const e = getEvidence(st, 'beat:first_morning');
    assert.ok(e);
    assert.equal(e.kind, 'log');
    assert.equal(e.source, 'story');
    assert.equal(e.key, 'story.evidence.first_morning');
    assert.equal(e.clock, clock);
    assert.equal(e.day, day);
    // alertText resolves in both languages (the feed renders alertText)
    setLang('th');
    const th = alertText(a, st);
    setLang('en');
    const en = alertText(a, st);
    assert.ok(th.includes('บันทึกฐาน') && en.startsWith('OUTPOST LOG'));
    setLang('th');
    // no double fire
    assert.equal(stepStoryBeats(st, seed, []), null);
    assert.equal(st.alerts.filter((x) => x.source === 'story').length, 1);
    assert.equal(evidenceOf(st).filter((x) => x.source === 'story').length, 1);
    // resource neutrality: firing touches only state.story / alerts / stats.alertsSent
    const after = JSON.stringify({
      energy: st.energy,
      food: st.food,
      operator: st.operator,
      farm: st.farm,
      home: st.home,
      visitors: st.visitors,
      stats: { ...st.stats, alertsSent: 0 },
      weather: st.weather,
    });
    assert.equal(after, before, 'story beat must not change gameplay resources');
  }
});

test('P1 condition: when() false defers to a later day in the window, then fires once it passes', () => {
  const ws = 0x2468;
  const st = mkState(ws);
  const def = getStoryBeat('first_harvest');
  sealOthers(st, def.id);
  const plan = beatPlanDay(def, ws);
  assert.ok(plan < def.closeDay, 'fixture: planned day leaves room inside the window');
  st.stats.harvests = 0;
  const ev = [];
  st.clockMin = (plan - 1) * 1440 + def.fireMin;
  assert.equal(stepStoryBeats(st, seed, ev), null);
  assert.equal(getFlag(st, def.flag), undefined, 'not resolved yet — still pending inside the window');
  // harvest happens → next day's chance fires
  st.stats.harvests = 1;
  st.clockMin = plan * 1440 + def.fireMin; // day plan+1
  assert.equal(stepStoryBeats(st, seed, ev), 'first_harvest');
  assert.equal(getFlag(st, def.flag), plan + 1);
  assert.equal(ev.filter((e) => e.type === 'story_beat').length, 1);
  assert.equal(ev.find((e) => e.type === 'story_beat').beat, 'first_harvest');
  assert.equal(ev.filter((e) => e.type === 'alert' && e.alert.source === 'story').length, 1);
  // before the planned day nothing happens even when the condition is already true
  const stEarly = mkState(ws);
  sealOthers(stEarly, def.id);
  stEarly.stats.harvests = 5;
  stEarly.clockMin = (plan - 2) * 1440 + def.fireMin; // day plan-1
  assert.equal(stepStoryBeats(stEarly, seed, []), null);
  assert.equal(getFlag(stEarly, def.flag), undefined);
});

test('P1 window close: an unmet beat is marked missed silently (no alert, no evidence)', () => {
  const ws = 0x1357;
  const st = mkState(ws);
  const def = getStoryBeat('first_harvest');
  sealOthers(st, def.id);
  st.stats.harvests = 0;
  const ev = [];
  // every chance inside the window fails quietly
  for (let day = beatPlanDay(def, ws); day <= def.closeDay; day++) {
    st.clockMin = (day - 1) * 1440 + def.fireMin;
    assert.equal(stepStoryBeats(st, seed, ev), null);
  }
  assert.equal(getFlag(st, def.flag), 0, 'last chance failed → missed');
  // one more tick later changes nothing and never emits a late alert
  st.clockMin = (def.closeDay - 1) * 1440 + def.fireMin + 1;
  assert.equal(stepStoryBeats(st, seed, ev), null);
  assert.equal(st.alerts.length, 0);
  assert.equal(evidenceOf(st).length, 0);
  assert.equal(ev.length, 0);
  assert.deepEqual(beatStatus(st, def), { id: def.id, status: 'missed', day: null, plannedDay: beatPlanDay(def, ws) });
  // beatInWindow reflects the closed edge
  assert.equal(beatInWindow(def, beatCloseClock(def)), true);
  assert.equal(beatInWindow(def, beatCloseClock(def) + 1), false);
});

test('P1 pacing: min gap blocks a second beat on the same day / next day', () => {
  const ws = 0xabc123;
  const st = mkState(ws);
  const def = getStoryBeat('answered_door');
  sealOthers(st, def.id);
  setFlag(st, 'answered_knock', true);
  const plan = beatPlanDay(def, ws);
  const clock = (plan - 1) * 1440 + def.fireMin;
  st.clockMin = clock;
  // another beat fired yesterday → gap of 1 day is not enough
  setFlag(st, STORY_LAST_DAY_FLAG, plan - 1);
  assert.equal(stepStoryBeats(st, seed, []), null);
  assert.equal(getFlag(st, def.flag), undefined);
  // same clock, but the previous beat is now two days back → fires
  setFlag(st, STORY_LAST_DAY_FLAG, plan - STORY_MIN_GAP_DAYS);
  assert.equal(stepStoryBeats(st, seed, []), 'answered_door');
  assert.equal(getFlag(st, def.flag), plan);
  // after firing, the very same day's other fireMin cannot fire another beat
  const other = getStoryBeat('first_visitor');
  const st2 = mkState(ws);
  sealOthers(st2, other.id);
  setFlag(st2, 'greeted_visitor', true);
  // find a day inside first_visitor's window where the plan is already reached and the window is still open
  const day = beatPlanDay(other, ws);
  st2.clockMin = (day - 1) * 1440 + other.fireMin;
  setFlag(st2, STORY_LAST_DAY_FLAG, day - 1);
  assert.equal(stepStoryBeats(st2, seed, []), null, 'fired yesterday → gap blocks today');
  setFlag(st2, STORY_LAST_DAY_FLAG, day - STORY_MIN_GAP_DAYS);
  assert.equal(stepStoryBeats(st2, seed, []), 'first_visitor');
});

test('P1 legacy: a save loaded past closed windows marks them missed silently on the first tick', () => {
  const st = mkState(0xbeef);
  st.clockMin = (60 - 1) * 1440 + 600; // Day 60 10:00
  st.story = defaultStoryState(); // as if the save predates P1 (hydrated defaults, no beat flags)
  const ev = [];
  assert.equal(stepStoryBeats(st, seed, ev), null);
  const summary = storyBeatSummary(st);
  const missed = summary.filter((b) => b.status === 'missed').map((b) => b.id);
  const pending = summary.filter((b) => b.status === 'pending').map((b) => b.id);
  const expected = STORY_BEATS.filter((b) => beatCloseClock(b) < st.clockMin).map((b) => b.id);
  assert.deepEqual(missed.sort(), expected.sort());
  assert.equal(missed.length, 12);
  assert.deepEqual(pending.sort(), ['last_stretch', 'pantry_midrun']);
  assert.equal(st.alerts.length, 0, 'no burst of alerts on a legacy save');
  assert.equal(evidenceOf(st).length, 0);
  assert.equal(ev.length, 0);
  assert.equal(getFlag(st, STORY_LAST_DAY_FLAG), undefined);
  assert.equal(getFlag(st, STORY_FIRED_FLAG), undefined);
  assert.equal(firedBeatIds(st).length, 0);

  // hydrateState on a raw save without a story field → defaults, then the same silent close
  const raw = mkState(0xbeef2);
  raw.clockMin = (60 - 1) * 1440 + 600;
  delete raw.story;
  const hydrated = hydrateState(JSON.parse(JSON.stringify(raw)), seed);
  assert.ok(hydrated);
  assert.equal(hydrated.meta.saveVersion, SAVE_VERSION);
  assert.deepEqual(hydrated.story, defaultStoryState());
  stepStoryBeats(hydrated, seed, []);
  assert.equal(storyBeatSummary(hydrated).filter((b) => b.status === 'missed').length, 12);
  assert.equal(hydrated.alerts.filter((a) => a.source === 'story').length, 0);
});

test('P1 save/load: fired beats, evidence and gateStyle survive a JSON roundtrip and never refire', () => {
  const ws = 0x5150;
  const st = mkState(ws);
  st.energy.battery.soc = 62;
  const def = getStoryBeat('first_morning');
  const clock = beatPlanClock(def, ws);
  st.clockMin = clock;
  assert.equal(stepStoryBeats(st, seed, []), 'first_morning');
  recordGateChoice(st, 'guarded');
  setFlag(st, 'answered_knock', true);
  const alertsBefore = st.alerts.length;
  const raw = JSON.parse(JSON.stringify(st));
  const h = hydrateState(raw, seed);
  assert.ok(h);
  assert.equal(h.meta.saveVersion, 1);
  const day = dayOf(clock);
  assert.equal(getFlag(h, def.flag), day);
  assert.deepEqual(firedBeatIds(h), ['first_morning']);
  assert.deepEqual(gateStyleOf(h), { counts: { open: 0, guarded: 1, closed: 0 }, tone: 'guarded' });
  assert.equal(hasFlag(h, 'answered_knock'), true);
  assert.ok(getEvidence(h, 'beat:first_morning'));
  assert.equal(h.alerts.filter((a) => a.source === 'story').length, 1);
  // ticking the loaded save at the same moment does not refire or duplicate
  assert.equal(stepStoryBeats(h, seed, []), null);
  assert.equal(h.alerts.length, alertsBefore);
  assert.equal(evidenceOf(h).filter((e) => e.id === 'beat:first_morning').length, 1);
  // loading does not reset the beat day: the next tick inside the same window keeps the old day
  h.clockMin = clock + 1;
  assert.equal(stepStoryBeats(h, seed, []), null);
  assert.equal(getFlag(h, def.flag), day);
});

test('P1 knock hooks: open/talk/ignore-timeout record gate posture, flags and counters', () => {
  // talk → guarded
  const st = mkState(0x16b);
  const knock = advanceToKnock(st);
  assert.ok(knock, 'fixture found a knock');
  let before = gateStyleOf(st).counts;
  let res = homeChoose(st, seed, 'talk');
  assert.equal(res.ok && res.done, true);
  assert.deepEqual(gateStyleOf(st).counts, { ...before, guarded: before.guarded + 1 });
  assert.equal(gateStyleOf(st).tone, gateTone(gateStyleOf(st).counts), 'tone always derived from the real counts');
  assert.equal(hasFlag(st, 'answered_knock'), true);
  assert.equal(hasFlag(st, 'talked_at_door'), true);
  assert.equal(hasFlag(st, 'opened_door'), false);
  assert.equal(flagCount(st, 'knock_count'), 1);

  // open → open posture (+ opened_door)
  const st2 = mkState(0x16b);
  const knock2 = advanceToKnock(st2);
  assert.ok(knock2);
  st2.energy.relays.LIGHTS.on = true; // keep the porch light on so a thief only grazes HP
  before = gateStyleOf(st2).counts;
  res = homeChoose(st2, seed, 'open');
  assert.equal(res.ok && res.done, true);
  assert.deepEqual(gateStyleOf(st2).counts, { ...before, open: before.open + 1 });
  assert.equal(hasFlag(st2, 'answered_knock'), true);
  assert.equal(hasFlag(st2, 'opened_door'), true);
  assert.equal(flagCount(st2, 'knock_count'), 1);

  // timeout → closed + ignored_knock (no player click)
  const st3 = mkState(0x16b);
  const knock3 = advanceToKnock(st3);
  assert.ok(knock3);
  before = gateStyleOf(st3).counts;
  let guard = 0;
  while (st3.home.event && guard < 120) {
    stepMinute(st3, seed);
    guard++;
  }
  assert.equal(st3.home.event, null);
  assert.equal(st3.home.log[0].timeout, true);
  assert.deepEqual(gateStyleOf(st3).counts, { ...before, closed: before.closed + 1 });
  assert.equal(hasFlag(st3, 'ignored_knock'), true);
  assert.equal(hasFlag(st3, 'answered_knock'), false);
  assert.equal(flagCount(st3, 'knock_count'), 1);
});

test('P1 visitor hooks: greet / turn_away / timeout record gate posture, flags and clue evidence', () => {
  const st = mkState(0x16c);
  // 1) greet → open, greeted_visitor, clue evidence (deduped per persona + clue)
  let ev = advanceToVisitor(st);
  assert.ok(ev, 'fixture found a visitor');
  let before = gateStyleOf(st).counts;
  let res = visitorChoose(st, seed, 'greet');
  assert.equal(res.ok && res.done, true);
  assert.deepEqual(gateStyleOf(st).counts, { ...before, open: before.open + 1 });
  assert.equal(hasFlag(st, 'greeted_visitor'), true);
  assert.equal(flagCount(st, 'visitor_count') >= 1, true);
  assert.ok(res.entry.clues.length >= 1);
  for (const clueId of res.entry.clues) {
    const e = getEvidence(st, `clue:${res.entry.visitorId}:${clueId}`);
    assert.ok(e, `clue evidence for ${clueId}`);
    assert.equal(e.kind, 'clue');
    assert.equal(e.source, 'visitor');
    assert.equal(e.key, `story.evidence.clue_${clueId}`);
    assert.ok(hasKey(e.key));
  }
  const cluesAfterGreet = evidenceOf(st).length;

  // 2) turn_away → guarded
  ev = advanceToVisitor(st);
  assert.ok(ev);
  before = gateStyleOf(st).counts;
  res = visitorChoose(st, seed, 'turn_away');
  assert.equal(res.ok && res.done, true);
  assert.deepEqual(gateStyleOf(st).counts, { ...before, guarded: before.guarded + 1 });
  assert.equal(hasFlag(st, 'turned_away_visitor'), true);
  assert.ok(evidenceOf(st).length >= cluesAfterGreet, 'clue evidence only ever grows / dedupes');

  // 3) timeout → closed + ignored_visitor
  ev = advanceToVisitor(st);
  assert.ok(ev);
  before = gateStyleOf(st).counts;
  let guard = 0;
  while (activeVisitor(st) && guard < 120) {
    stepMinute(st, seed);
    guard++;
  }
  assert.equal(activeVisitor(st), null);
  const lastLog = st.visitors.log[0];
  assert.equal(lastLog.timeout, true);
  assert.deepEqual(gateStyleOf(st).counts, { open: before.open, guarded: before.guarded, closed: (before.closed || 0) + 1 });
  assert.equal(hasFlag(st, 'ignored_visitor'), true);
  // evidence ids are unique
  const ids = evidenceOf(st).map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('P1 simulation integration: beats fire through stepMinute with quiet alerts, gaps and no stack', () => {
  const st = mkState(0x90d);
  const storyAlerts = [];
  // keep the operator alive with simple daily support so the run covers more windows
  for (let day = 1; day <= 30 && st.status === 'playing'; day++) {
    st.energy.battery.soc = Math.max(st.energy.battery.soc, 62);
    st.operator.stress = Math.min(st.operator.stress, 30);
    st.operator.hp = Math.max(st.operator.hp, 80);
    // answer visitors / knocks so the people beats have a chance to fire
    for (let m = 0; m < 1440 && st.status === 'playing'; m++) {
      const events = stepMinute(st, seed);
      for (const e of events) {
        if (e.type === 'alert' && e.alert && e.alert.source === 'story') storyAlerts.push(e.alert);
        if (e.type !== 'story_beat') continue;
        assert.equal(e.day, dayOf(st.clockMin));
        const a = storyAlerts[storyAlerts.length - 1];
        assert.equal(a.event_key, `STORY:${e.beat}`);
        assert.equal(a.severity, 'info');
        assert.equal(a.sent, true);
        assert.equal(a.suppressed, null);
      }
      if (st.visitors && st.visitors.event) visitorChoose(st, seed, 'greet');
      if (st.home && st.home.event && st.home.event.kind === 'knock') homeChoose(st, seed, 'open');
    }
  }
  const fired = storyBeatSummary(st).filter((b) => b.status === 'fired');
  assert.ok(fired.length >= 4, `expected several beats to fire through stepMinute (got ${fired.length})`);
  const days = fired.map((b) => b.day).sort((a, b) => a - b);
  for (let i = 1; i < days.length; i++) assert.ok(days[i] - days[i - 1] >= STORY_MIN_GAP_DAYS, 'min gap between fires');
  assert.equal(new Set(days).size, days.length, 'at most one beat per day');
  assert.equal(flagCount(st, STORY_FIRED_FLAG), fired.length);
  // one alert event + one evidence entry per fired beat (state.alerts itself is capped at 40 newest)
  assert.equal(storyAlerts.length, fired.length);
  assert.equal(evidenceOf(st).filter((e) => e.source === 'story').length, fired.length);
  assert.deepEqual(firedBeatIds(st), fired.slice().sort((a, b) => a.day - b.day).map((b) => b.id));
  // every story alert carries a resolvable title
  setLang('en');
  for (const a of storyAlerts) assert.ok(alertText(a, st).startsWith('OUTPOST LOG'));
  setLang('th');
});

test('P1 people beats: answered_door and quiet_gate fire once their flags / gate tone are earned', () => {
  // pick a world seed whose planned day leaves at least one more chance inside the window
  const seedLeavingRoom = (id, from) => {
    const def = getStoryBeat(id);
    for (let ws = from; ws < from + 10000; ws++) if (beatPlanDay(def, ws) < def.closeDay) return ws;
    throw new Error(`no test seed leaves room for ${id}`);
  };
  // answered_door: fires when 'answered_knock' is set (open or talk at the door)
  {
    const ws = seedLeavingRoom('answered_door', 0x4097);
    const st = mkState(ws);
    const def = getStoryBeat('answered_door');
    sealOthers(st, def.id);
    st.clockMin = beatPlanClock(def, ws);
    assert.equal(stepStoryBeats(st, seed, []), null, 'no knock answered yet → waits');
    setFlag(st, 'answered_knock', true);
    st.clockMin += 1440; // next day, same minute (plan day + 1 is inside the window)
    assert.equal(stepStoryBeats(st, seed, []), 'answered_door');
    assert.equal(getFlag(st, def.flag), dayOf(st.clockMin));
  }
  // quiet_gate: guarded / closed tone lets it fire; neutral or open passes it by
  {
    const ws = seedLeavingRoom('quiet_gate', 0x4097);
    const st = mkState(ws);
    const def = getStoryBeat('quiet_gate');
    sealOthers(st, def.id);
    const plan = beatPlanDay(def, ws);
    // neutral gate (no choices yet) → no fire, still pending
    st.clockMin = (plan - 1) * 1440 + def.fireMin;
    assert.equal(stepStoryBeats(st, seed, []), null);
    assert.equal(getFlag(st, def.flag), undefined);
    // turn people away → guarded tone leads → fires on the next chance
    recordGateChoice(st, 'guarded');
    recordGateChoice(st, 'guarded');
    assert.equal(gateStyleOf(st).tone, 'guarded');
    st.clockMin += 1440;
    assert.equal(stepStoryBeats(st, seed, []), 'quiet_gate');
    assert.equal(getFlag(st, def.flag), dayOf(st.clockMin));
    // a state where open leads has the opposite result
    const ws2 = seedLeavingRoom('quiet_gate', 0x5001);
    const st2 = mkState(ws2);
    sealOthers(st2, def.id);
    recordGateChoice(st2, 'open');
    recordGateChoice(st2, 'open');
    st2.clockMin = beatPlanClock(def, ws2);
    assert.equal(stepStoryBeats(st2, seed, []), null);
    assert.equal(gateStyleOf(st2).tone, 'open');
  }
});

test('P1 purity: storyBeats.js has no DOM, timers, randomness or popup layers', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/storyBeats.js', import.meta.url), 'utf8');
  const imports = [...src.matchAll(/from '([^']+)';/g)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ['./alerts.js', './storyState.js', './util.js']);
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/\bdocument\b|\bwindow\b|localStorage|setTimeout|setInterval|requestAnimationFrame|Math\.random|Date\.now|performance\.now/.test(code));
  assert.ok(!/toast|modal|popup|innerHTML|knockDecision|decisionMatrix|showModal/.test(code));
});
