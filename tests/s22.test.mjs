// tests/s22.test.mjs — S22: DECISION MATRIX popup.
// Pure resolver (priority, keys, real choices + disabled reasons, home-leak step flow, cues,
// painted-scene keys), i18n coverage TH/EN, audio synth cues, and headless-safe source guards
// (popup / art / main wiring / sw precache / no raster / no DOM in the resolver).

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import {
  CRISIS_EVENTS,
  startCrisis,
  getCrisisEvent,
} from '../src/events.js';
import {
  HOME_START_DAY,
  LEAK_FIX_XP,
  homeSchedule,
  defaultHomeState,
  homeChoose,
  stepHomeEvents,
} from '../src/homeEvents.js';
import {
  OUTPOST_EVENT_DEFS,
  OUTPOST_KINDS,
  OUTPOST_DEADLINE_MIN,
  defaultOutpostState,
  outpostChoose,
} from '../src/outpostEvents.js';
import {
  VISITOR_DEADLINE_MIN,
  visitorSchedule,
  defaultVisitorState,
  stepVisitors,
  visitorChoose,
  markVisitorClipViewed,
} from '../src/visitors.js';
import {
  pendingDecision,
  DECISION_CUES,
  DECISION_ART_KEYS,
  DECISION_SITUATIONS,
  DECISION_AUTO_STEPS,
  decisionArtKey,
  decisionCue,
} from '../src/decisionMatrix.js';
import { SITUATION_ART_KEYS, ART_W, ART_H } from '../src/ui/situationArt.js';
import { setLang, t, hasKey } from '../src/i18n.js';
import { AudioEngine } from '../src/audio.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const seed = await loadSeed();
setLang('th');

const mkState = (seedInt = 0x521a01) => createInitialState(seed, { seedInt });

function clearBoard(st) {
  st.crisis.active = null;
  if (st.crisis.queue) st.crisis.queue = [];
  st.home.event = null;
  st.visitors.event = null;
  st.outpost.event = null;
  st.energy.inverter.blackout = false;
  return st;
}

function startLeak(seedInt = 0x521a02) {
  const st = mkState(seedInt);
  clearBoard(st);
  st.home = defaultHomeState();
  let row = null;
  for (let d = HOME_START_DAY; d <= 200 && !row; d++) {
    row = homeSchedule(st.meta.worldSeed, d).find((e) => e.kind === 'leak') || null;
  }
  assert.ok(row, 'a leak is scheduled');
  st.clockMin = row.startAbs;
  const events = [];
  stepHomeEvents(st, seed, events);
  assert.ok(st.home.event && st.home.event.kind === 'leak' && st.home.event.step === 'decide', 'leak starts at decide');
  return st;
}

function startVisitor() {
  const st = mkState(0x521a03);
  clearBoard(st);
  st.visitors = defaultVisitorState();
  const ws = st.meta.worldSeed;
  let row = null;
  for (let d = 1; d <= 240 && !row; d++) {
    const list = visitorSchedule(ws, d);
    row = list[0] || null;
  }
  assert.ok(row, 'a visitor is scheduled');
  // clear any blocking home event at that minute
  st.home.event = null;
  st.clockMin = row.startAbs;
  const events = [];
  stepVisitors(st, seed, events);
  assert.ok(st.visitors.event, 'visitor arrives');
  return st;
}

function startOutpost(st, kind) {
  clearBoard(st);
  st.outpost = defaultOutpostState();
  st.outpost.event = {
    id: `oe-${kind}`,
    kind,
    day: 4,
    startClock: st.clockMin,
    deadlineClock: st.clockMin + OUTPOST_DEADLINE_MIN,
    choicesUsed: 0,
  };
  return st.outpost.event;
}

test('S22 resolver: no pending decision on a fresh, clear state', () => {
  const st = mkState();
  clearBoard(st);
  assert.equal(pendingDecision(st), null);
  assert.equal(pendingDecision(null), null);
  st.status = 'victory';
  assert.equal(pendingDecision(st), null);
});

test('S22 resolver: every crisis event yields the real choices, keys, cue and caption', () => {
  assert.equal(CRISIS_EVENTS.length, 8);
  for (const def of CRISIS_EVENTS) {
    const st = mkState();
    clearBoard(st);
    st.clockMin = 6000;
    startCrisis(st, seed, def.id, []);
    const dec = pendingDecision(st);
    assert.ok(dec, `${def.id} has a pending decision`);
    assert.equal(dec.kind, 'crisis');
    assert.equal(dec.eventId, def.id);
    assert.equal(dec.artKey, def.id);
    assert.equal(dec.cue, DECISION_CUES[`crisis:${def.id}`]);
    assert.equal(decisionCue(dec.situation), dec.cue);
    assert.ok(hasKey(dec.titleKey), `${dec.titleKey} exists`);
    assert.ok(hasKey(dec.descKey), `${dec.descKey} exists`);
    assert.ok(hasKey(decisionArtKey(dec.situation)), `caption for ${def.id}`);
    assert.ok(dec.key.startsWith(`crisis:${def.id}:`));
    assert.equal(dec.rem, def.durationMin);
    assert.equal(dec.choices.length, def.choices.length);
    for (const ch of dec.choices) {
      assert.equal(ch.action, 'crisis-choice');
      assert.ok(hasKey(ch.labelKey), `${ch.labelKey} exists`);
      assert.ok(ch.icon);
      if (!ch.ok) assert.ok(hasKey(ch.reasonKey), `${ch.reasonKey} exists`);
    }
    // remaining time follows the real clock (never negative)
    st.clockMin = 6000 + def.durationMin + 30;
    assert.equal(pendingDecision(st).rem, 0);
  }
});

test('S22 resolver: disabled crisis choices carry real availability + reason keys', () => {
  const st = mkState();
  clearBoard(st);
  st.clockMin = 7000;
  if (st.ops.restoreDrill) st.ops.restoreDrill.verified = false;
  startCrisis(st, seed, 'service_crash', []);
  let dec = pendingDecision(st);
  const rb = dec.choices.find((c) => c.id === 'rollback');
  assert.ok(rb, 'rollback exists');
  assert.equal(rb.ok, false);
  assert.equal(rb.reason, 'not_verified');
  assert.equal(rb.reasonKey, 'war.matrix.needVerified');
  assert.equal(hasKey(rb.reasonKey), true);
  st.ops.restoreDrill = st.ops.restoreDrill || {};
  st.ops.restoreDrill.verified = true;
  dec = pendingDecision(st);
  assert.equal(dec.choices.find((c) => c.id === 'rollback').ok, true);
  // container param is the real crashed container id
  assert.ok(dec.descParams.container && dec.descParams.container !== '—');

  const st2 = mkState();
  clearBoard(st2);
  st2.clockMin = 7000;
  if (st2.farm.compost) st2.farm.compost.batch = null;
  startCrisis(st2, seed, 'blight_outbreak', []);
  let bl = pendingDecision(st2);
  const comp = bl.choices.find((c) => c.id === 'compost');
  assert.equal(comp.ok, false);
  assert.equal(comp.reason, 'no_compost');
  assert.equal(comp.reasonKey, 'war.matrix.needCompost');
  assert.ok(bl.descParams.plot && bl.descParams.plot !== '—');
  st2.farm.compost = st2.farm.compost || {};
  st2.farm.compost.batch = { status: 'ready' };
  bl = pendingDecision(st2);
  assert.equal(bl.choices.find((c) => c.id === 'compost').ok, true);
});

test('S22 resolver: home leak walks decide → locate → working → isolate → patch → test → resolved', () => {
  const st = startLeak();
  const seen = [];
  let dec = pendingDecision(st);
  assert.equal(dec.kind, 'home');
  assert.equal(dec.eventId, 'leak');
  assert.equal(dec.situation, 'home:leak');
  assert.equal(dec.artKey, 'leak');
  assert.equal(dec.cue, 'drip');
  assert.equal(dec.step, 'decide');
  assert.deepEqual(dec.choices.map((c) => c.id), ['attend', 'shutoff', 'ignore_leak']);
  assert.ok(hasKey(dec.titleKey) && hasKey(dec.descKey));
  for (const ch of dec.choices) assert.ok(hasKey(ch.labelKey), ch.labelKey);
  seen.push(dec.key);

  // decide → locate (a new key re-arms the popup)
  let res = homeChoose(st, seed, 'attend');
  assert.equal(res.ok, true);
  assert.equal(st.home.event.step, 'locate');
  dec = pendingDecision(st);
  assert.equal(dec.kind, 'home');
  assert.equal(dec.step, 'locate');
  assert.notEqual(dec.key, seen[0]);
  assert.deepEqual(dec.choices.map((c) => c.id), ['trace', 'rush']);
  seen.push(dec.key);

  // locate → working: no decision while the task runs
  res = homeChoose(st, seed, 'trace');
  assert.equal(res.ok, true);
  assert.equal(st.home.event.step, 'working');
  assert.equal(pendingDecision(st), null);
  st.clockMin = st.home.event.stepDoneClock;
  stepHomeEvents(st, seed, []);
  assert.equal(st.home.event.step, 'isolate', 'working completes into isolate');
  dec = pendingDecision(st);
  assert.equal(dec.kind, 'home');
  assert.equal(dec.step, 'isolate');
  assert.ok(!seen.includes(dec.key));
  assert.deepEqual(dec.choices.map((c) => c.id), ['valve', 'plug_wet']);
  seen.push(dec.key);

  // isolate → working → patch
  assert.equal(homeChoose(st, seed, 'valve').ok, true);
  st.clockMin = st.home.event.stepDoneClock;
  stepHomeEvents(st, seed, []);
  assert.equal(st.home.event.step, 'patch');
  dec = pendingDecision(st);
  assert.equal(dec.step, 'patch');
  assert.ok(!seen.includes(dec.key));
  // with zero spare parts the patch choice is disabled with the real reason, tape stays available
  st.home.parts = 0;
  dec = pendingDecision(st);
  const patch = dec.choices.find((c) => c.id === 'patch');
  assert.equal(patch.ok, false);
  assert.equal(patch.reason, 'need_parts');
  assert.equal(patch.reasonKey, 'home.needParts');
  assert.equal(hasKey(patch.reasonKey), true);
  assert.equal(dec.choices.find((c) => c.id === 'tape').ok, true);
  assert.equal(dec.descKey, 'home.leak.patch.descNoParts');
  st.home.parts = 1;
  dec = pendingDecision(st);
  assert.equal(dec.descKey, 'home.leak.patch.desc');
  assert.equal(dec.choices.find((c) => c.id === 'patch').ok, true);
  seen.push(dec.key);

  // patch → working → test
  assert.equal(homeChoose(st, seed, 'patch').ok, true);
  assert.equal(st.home.parts, 0);
  st.clockMin = st.home.event.stepDoneClock;
  stepHomeEvents(st, seed, []);
  assert.equal(st.home.event.step, 'test');
  dec = pendingDecision(st);
  assert.equal(dec.step, 'test');
  assert.equal(dec.descKey, 'home.leak.test.desc');
  assert.equal(dec.descParams.xp, LEAK_FIX_XP);
  assert.deepEqual(dec.choices.map((c) => c.id), ['test', 'skip']);
  assert.ok(!seen.includes(dec.key));
  for (const ch of dec.choices) assert.ok(hasKey(ch.labelKey), ch.labelKey);

  // test → working → leak resolved → nothing pending
  assert.equal(homeChoose(st, seed, 'test').ok, true);
  assert.equal(pendingDecision(st), null);
  st.clockMin = st.home.event.stepDoneClock;
  stepHomeEvents(st, seed, []);
  assert.equal(st.home.event, null, 'leak finishes after the test');
  assert.equal(pendingDecision(st), null);
  assert.deepEqual(DECISION_AUTO_STEPS, ['decide', 'locate', 'isolate', 'patch', 'test']);
});

test('S22 resolver: knock keeps its own S18a popup (never returned by the decision matrix)', () => {
  const st = mkState();
  clearBoard(st);
  st.home.event = { id: 'knock-1', kind: 'knock', step: 'decide', variant: 'thief', deadlineClock: st.clockMin + 30 };
  assert.equal(pendingDecision(st), null);
});

test('S22 resolver: visitor at the gate shows persona + observed clues, never intent', () => {
  const st = startVisitor();
  const ev = st.visitors.event;
  let dec = pendingDecision(st);
  assert.equal(dec.kind, 'visitor');
  assert.equal(dec.eventId, 'visitor');
  assert.equal(dec.artKey, 'visitor');
  assert.equal(dec.cue, 'visitorArrive');
  // S41: the popup opens at arrival and now shows the observed clues before the clip is reviewed
  assert.equal(dec.descKey, 'visitor.banner.detailSeen');
  assert.ok('clues' in dec.descParams && dec.descParams.clues && dec.descParams.clues !== '—');
  assert.deepEqual(dec.choices.map((c) => c.id), ['greet', 'turn_away']);
  for (const ch of dec.choices) {
    assert.equal(ch.action, 'visitor-choice');
    assert.ok(hasKey(ch.labelKey) && hasKey(ch.subKey));
  }
  assert.ok(dec.titleParams.name && dec.titleParams.name !== dec.titleKey);
  // the intent field is never echoed anywhere in the decision payload
  const json = JSON.stringify(dec);
  assert.equal(/\bintent\b|\bhostile\b|\bbenign\b/.test(json), false);

  markVisitorClipViewed(st);
  assert.equal(ev.viewed, true);
  dec = pendingDecision(st);
  assert.equal(dec.descKey, 'visitor.banner.detailSeen');
  assert.equal(hasKey(dec.descKey), true);
  assert.ok('clues' in dec.descParams);
  assert.equal(dec.rem, Math.max(0, Math.ceil(ev.deadlineClock - st.clockMin)));

  // resolving with a real choice clears the pending decision
  const res = visitorChoose(st, seed, 'turn_away');
  assert.equal(res.ok, true);
  assert.equal(pendingDecision(st), null);
});

test('S22 resolver: all five outpost events resolve to their own cue, caption and real choices', () => {
  assert.deepEqual([...OUTPOST_KINDS].sort(), ['gate_dog', 'greenhouse_tarp', 'inverter_fan', 'parcel_drop', 'radio_call']);
  for (const kind of OUTPOST_KINDS) {
    const st = mkState();
    st.clockMin = 9000;
    startOutpost(st, kind);
    const dec = pendingDecision(st);
    assert.ok(dec, `${kind} pending`);
    assert.equal(dec.kind, 'outpost');
    assert.equal(dec.eventId, kind);
    assert.equal(dec.artKey, kind);
    assert.equal(dec.cue, DECISION_CUES[`outpost:${kind}`]);
    assert.equal(dec.titleKey, `outpost.${kind}.name`);
    assert.equal(dec.descKey, `outpost.${kind}.desc`);
    assert.ok(hasKey(dec.titleKey) && hasKey(dec.descKey));
    assert.ok(hasKey(decisionArtKey(dec.situation)));
    assert.equal(dec.rem, OUTPOST_DEADLINE_MIN);
    const def = OUTPOST_EVENT_DEFS[kind];
    assert.deepEqual(dec.choices.map((c) => c.id), def.choices);
    for (const ch of dec.choices) {
      assert.equal(ch.action, 'outpost-choice');
      assert.ok(hasKey(ch.labelKey), ch.labelKey);
    }
    const res = outpostChoose(st, seed, def.choices[0]);
    assert.equal(res.ok, true);
    assert.equal(pendingDecision(st), null);
  }
});

test('S22 resolver: priority is crisis > home leak > visitor > outpost', () => {
  const st = startLeak();
  startCrisis(st, seed, 'storm_outage', []);
  // craft a visitor + outpost alongside without touching crisis/home
  const v = defaultVisitorState();
  v.event = {
    id: 'v-test', visitorId: 'mae', day: 6, startClock: st.clockMin,
    deadlineClock: st.clockMin + VISITOR_DEADLINE_MIN, viewed: false, clues: [],
  };
  st.visitors = v;
  const o = defaultOutpostState();
  o.event = { id: 'o-test', kind: 'gate_dog', day: 6, startClock: st.clockMin, deadlineClock: st.clockMin + OUTPOST_DEADLINE_MIN, choicesUsed: 0 };
  st.outpost = o;

  assert.equal(pendingDecision(st).kind, 'crisis');
  st.crisis.active = null;
  assert.equal(pendingDecision(st).kind, 'home');
  st.home.event = null;
  assert.equal(pendingDecision(st).kind, 'visitor');
  st.visitors.event = null;
  assert.equal(pendingDecision(st).kind, 'outpost');
  st.outpost.event = null;
  assert.equal(pendingDecision(st), null);
});

test('S22 resolver: 15 situations each have a distinct cue and painted-scene caption', () => {
  assert.equal(DECISION_SITUATIONS.length, 15);
  assert.equal(SITUATION_ART_KEYS.length, 15);
  assert.deepEqual([...SITUATION_ART_KEYS].sort(), [...DECISION_SITUATIONS.map((s) => s.split(':')[1])].sort());
  const artKeys = new Set();
  for (const sit of DECISION_SITUATIONS) {
    const key = DECISION_ART_KEYS[sit];
    assert.ok(key, `caption key for ${sit}`);
    assert.ok(hasKey(key), `${key} exists`);
    assert.ok(DECISION_CUES[sit], `cue for ${sit}`);
    assert.equal(decisionArtKey(sit), key);
    assert.equal(decisionCue(sit), DECISION_CUES[sit]);
    assert.equal(artKeys.has(key), false, `${key} is unique`);
    artKeys.add(key);
    // both languages are real Thai / English strings (not the raw key)
    setLang('th');
    const th = t(key);
    setLang('en');
    const en = t(key);
    setLang('th');
    assert.ok(th && th !== key, `TH caption for ${sit}`);
    assert.ok(en && en !== key, `EN caption for ${sit}`);
    assert.notEqual(th, en);
  }
  assert.equal(ART_W, 640);
  assert.equal(ART_H, 228);
});

test('S22 i18n: popup shell keys exist in TH + EN and are not the raw key', () => {
  const keys = ['decision.kicker', 'decision.later', 'decision.canvas.feed', 'decision.canvas.clock'];
  for (const k of keys) {
    assert.ok(hasKey(k), `${k} exists`);
    setLang('th');
    const th = t(k, { day: 1, hm: '08:00' });
    setLang('en');
    const en = t(k, { day: 1, hm: '08:00' });
    setLang('th');
    assert.ok(th && th !== k, `TH ${k}`);
    assert.ok(en && en !== k, `EN ${k}`);
  }
  assert.ok(t('decision.canvas.clock', { day: 3, hm: '08:05' }).includes('08:05'));
});

test('S22 audio: every situation cue maps to a real synth method + play() switch case', () => {
  const src = read('src/audio.js');
  const cues = new Set(Object.values(DECISION_CUES));
  assert.equal(cues.size, 15, '15 distinct sound cues');
  for (const name of cues) {
    const idx = src.indexOf(`case '${name}':`);
    assert.ok(idx >= 0, `play() switch handles ${name}`);
    const block = src.slice(idx, idx + 160);
    const call = block.match(/this\._([a-zA-Z0-9]+)\s*\(/);
    assert.ok(call, `case '${name}' calls a synth method`);
    assert.equal(typeof AudioEngine.prototype[`_${call[1]}`], 'function', `_${call[1]} method exists (${name})`);
  }
  // the 8 brand-new cues are not in MOODED_SFX (left untouched)
  const mooded = src.match(/MOODED_SFX = \[([^\]]+)\]/);
  assert.ok(mooded, 'MOODED_SFX list exists');
  for (const name of ['heatPing', 'sensorBeep', 'serverDown', 'blightAlert', 'dogBark', 'parcelThud', 'fanRattle', 'radioStatic']) {
    assert.equal(mooded[1].includes(`'${name}'`), false, `${name} not in MOODED_SFX`);
  }
});

test('S22 source guards: resolver is pure; popup is wired in main; sw precaches the new modules', () => {
  const dm = read('src/decisionMatrix.js');
  for (const bad of ['document', 'window', 'Math.random', 'Date.now', 'performance.now', 'setTimeout', 'localStorage', 'Audio(']) {
    assert.equal(dm.includes(bad), false, `decisionMatrix.js stays pure (no ${bad})`);
  }
  const popup = read('src/ui/decisionPopup.js');
  assert.ok(popup.includes('createDecisionPopup'));
  assert.ok(popup.includes("data-action=\"decision-later\""));
  assert.ok(popup.includes('decision-modal'));
  assert.ok(popup.includes('has-decision-modal'));
  assert.ok(popup.includes('drawSituation'));
  assert.ok(popup.includes('reduceMotion'));
  assert.ok(popup.includes('aria-modal="true"'));
  // no raster images loaded by the new UI files
  for (const [f, s] of [['src/ui/decisionPopup.js', popup], ['src/ui/situationArt.js', read('src/ui/situationArt.js')]]) {
    for (const bad of ['<img', 'new Image', '.png', '.jpg', '.jpeg', '<audio', 'new Audio']) {
      assert.equal(s.includes(bad), false, `${f} loads no raster/external media (${bad})`);
    }
  }
  const art = read('src/ui/situationArt.js');
  assert.ok(art.includes('export function drawSituation'));
  assert.ok(art.includes('if (typeof fn !== \'function\')'));
  for (const sit of DECISION_SITUATIONS) {
    assert.ok(art.includes(`  ${sit.split(':')[1]}: scene`), `scene registered for ${sit}`);
  }
  const main = read('src/main.js');
  assert.ok(main.includes("import { createDecisionPopup } from './ui/decisionPopup.js'"));
  assert.ok(main.includes("import { pendingDecision } from './decisionMatrix.js'"));
  assert.ok(main.includes('const decisionPopup = createDecisionPopup('));
  assert.ok(main.includes('function canAutoOpenDecision()'));
  assert.ok(main.includes('function openDecisionNow()'));
  assert.ok(main.includes('function closeDecisionIfOpen()'));
  assert.ok(main.includes("if (modalKind === 'decision')"));
  assert.ok(main.includes("case 'decision-later':"));
  assert.ok(main.includes('dismissedDecisionKey'));
  assert.ok(main.includes('audio.play(dec.cue)'));
  assert.equal((main.match(/closeDecisionIfOpen\(\);/g) || []).length >= 4, true, 'all four choice handlers close the popup');
  const sw = read('sw.js');
  for (const f of ['./src/decisionMatrix.js', './src/ui/decisionPopup.js', './src/ui/situationArt.js']) {
    assert.ok(sw.includes(`'${f}'`), `sw.js PRECACHE includes ${f}`);
  }
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['qa:s22'], 'node scripts/qa/run-s22.mjs');
  assert.ok(read('scripts/qa/run-s22.mjs').includes('s22'));
  assert.ok(read('AGENTS.md').includes('DECISION MATRIX popup'));
});
