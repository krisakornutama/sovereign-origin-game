// tests/s16c.test.mjs — S16c visitors: visible traits, hidden intent, arrival clue clips,
// trust / heat chains, timeout neutrality, rare courier, save hydration, i18n and headless audio.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState } from '../src/state.js';
import { camSchedule } from '../src/camera.js';
import {
  VISITOR_CAST,
  RARE_VISITOR_CAST,
  VISITOR_TRAITS,
  VISITOR_INTENTS,
  VISITOR_CLUES,
  VISITOR_CHOICES,
  VISITOR_DEADLINE_MIN,
  VISITOR_CLIP_MS,
  VISITOR_MAX_TRUST,
  visitorPersona,
  visitorSchedule,
  visitorAt,
  visitorCluesFor,
  visitorForEvent,
  visitorClueAt,
  defaultVisitorState,
  hydrateVisitors,
  activeVisitor,
  visitorChoices,
  visitorChoiceAvailability,
  visitorChoose,
  markVisitorClipViewed,
  visitorCluesSeen,
  stepVisitors,
  VISITOR_CLUE_AT,
} from '../src/visitors.js';
import { setLang, t, alertText, effectListText, hasKey } from '../src/i18n.js';
import { AudioEngine } from '../src/audio.js';

const seed = await loadSeed();
const mkState = (seedInt = 0x516c01) => createInitialState(seed, { seedInt });
const WS = 0x516c01;

/** Find the first visitor row matching `pred` over a range of days for world seed `ws`. */
function findRow(pred, ws = WS, fromDay = 1, maxDay = 240) {
  for (let d = fromDay; d <= maxDay; d++) {
    for (const r of visitorSchedule(ws, d)) if (pred(r, d)) return r;
  }
  return null;
}

function baseState(ws = WS) {
  const st = mkState();
  st.meta.worldSeed = ws;
  st.energy.relays.CAMERAS.on = true;
  st.energy.inverter.blackout = false;
  st.crisis.active = null;
  if (st.crisis.queue) st.crisis.queue = [];
  st.home.event = null;
  st.operator.hp = 100;
  st.operator.stress = 20;
  st.operator.stamina = 80;
  st.home.parts = 3;
  st.food.kcalDry = 10000;
  st.food.kcalFresh = 4000;
  return st;
}

/** Start the visitor for `row` on the given state (clock jumps to the arrival minute). */
function arrive(st, row) {
  st.clockMin = row.startAbs;
  const events = [];
  stepVisitors(st, seed, events);
  return { ev: st.visitors.event, events };
}

/** Advance `st` by n minutes calling stepVisitors each minute. */
function advance(st, n, events = []) {
  for (let i = 0; i < n; i++) {
    st.clockMin += 1;
    stepVisitors(st, seed, events);
  }
}

const snaps = (st) => ({
  hp: st.operator.hp,
  stress: st.operator.stress,
  stamina: st.operator.stamina,
  xp: st.operator.xp,
  kcalDry: st.food.kcalDry,
  kcalFresh: st.food.kcalFresh,
  parts: st.home.parts,
});
const fxMap = (effects) => Object.fromEntries(effects.map((e) => [e.k, e.v]));

test('s16c: cast is balanced (symmetric traits, hidden intents) and the rare visitor is the courier', () => {
  assert.equal(VISITOR_CAST.length, 6);
  assert.deepEqual(VISITOR_TRAITS, ['kind', 'needy', 'unknown']);
  assert.deepEqual(VISITOR_INTENTS, ['benign', 'neutral', 'hostile']);
  assert.deepEqual(VISITOR_CLUES, ['feed', 'help', 'scout']);
  for (const trait of VISITOR_TRAITS) {
    const grp = VISITOR_CAST.filter((p) => p.trait === trait);
    assert.equal(grp.length, 2, `two personas share trait ${trait}`);
    const intents = grp.map((p) => p.intent).sort();
    assert.ok(intents.includes('benign') && (intents.includes('hostile') || intents.includes('neutral')), `trait ${trait} mixes good and bad/neutral intent`);
  }
  for (const p of [...VISITOR_CAST, ...RARE_VISITOR_CAST]) {
    assert.ok(VISITOR_TRAITS.includes(p.trait) && VISITOR_INTENTS.includes(p.intent), `${p.id} trait/intent valid`);
    assert.ok(p.outcomes.length >= 1 && p.outcomes.every((o) => Array.isArray(o) && o.length > 0), `${p.id} has outcome tables`);
    for (const c of VISITOR_CLUES) assert.ok(Number.isFinite(p.clueWeights[c]) && p.clueWeights[c] >= 0, `${p.id} clue weight ${c}`);
    assert.equal(visitorPersona(p.id), p);
  }
  assert.equal(RARE_VISITOR_CAST.length, 1);
  assert.equal(RARE_VISITOR_CAST[0].id, 'courier');
  assert.equal(VISITOR_DEADLINE_MIN, 60);
  assert.ok(VISITOR_CLIP_MS >= 3000 && VISITOR_CLIP_MS <= 4500, 'clip loops in a few seconds');
  assert.equal(visitorPersona('nobody'), null);
});

test('s16c: schedule mirrors CAM-01 visitor windows (regular midday + rare 08:00 courier), deterministic, no repeat personas', () => {
  // S71: base windows are checked with the neutral timing override (persona offsets + rain rules are
  // covered by tests/s71Time.test.mjs); both sides must mirror each other in either mode.
  const BASE = { weather: false, persona: false };
  for (const ws of [WS, 424242, 0x51c0de]) {
    for (let d = 1; d <= 30; d++) {
      const rows = visitorSchedule(ws, d, BASE);
      const camVisitors = camSchedule(ws, d, BASE).filter((e) => e.kind === 'visitor').sort((a, b) => a.startMin - b.startMin);
      assert.equal(rows.length, camVisitors.length, 'one visitor row per camera visitor event');
      rows.forEach((row, i) => {
        const ev = camVisitors[i];
        assert.equal(row.startMin, ev.startMin);
        assert.equal(row.endMin, ev.endMin);
        assert.equal(row.durMin, ev.durMin);
        assert.equal(row.rare, !!ev.rare);
        assert.equal(row.id, `visitor:${d}:${ev.startMin}`);
        assert.equal(row.startAbs, (d - 1) * 1440 + ev.startMin);
        assert.equal(row.deadlineAbs, row.startAbs + VISITOR_DEADLINE_MIN);
        if (row.rare) {
          assert.equal(row.visitorId, 'courier');
          assert.ok(row.startMin >= 480 && row.startMin < 510, 'rare visitor arrives around 08:00');
        } else {
          assert.ok(VISITOR_CAST.some((p) => p.id === row.visitorId), 'regular row uses a cast persona');
          assert.equal(row.trait, visitorPersona(row.visitorId).trait);
          assert.equal(row.intent, visitorPersona(row.visitorId).intent);
        }
        assert.equal(row.clues[0].at, VISITOR_CLUE_AT[0]);
        assert.ok(VISITOR_CLUES.includes(row.clues[0].id));
        if (row.clues[1]) {
          assert.equal(row.clues[1].at, VISITOR_CLUE_AT[1]);
          assert.notEqual(row.clues[1].id, row.clues[0].id, 'second clue differs from the first');
        }
      });
    }
    // deterministic
    assert.deepEqual(visitorSchedule(ws, 9), visitorSchedule(ws, 9));
  }
  // default (S71) rows still mirror the default CAM windows row-for-row
  for (const ws of [WS, 424242, 0x51c0de]) {
    for (let d = 1; d <= 30; d++) {
      const liveRows = visitorSchedule(ws, d);
      const liveCam = camSchedule(ws, d).filter((e) => e.kind === 'visitor').sort((a, b) => a.startMin - b.startMin);
      assert.equal(liveRows.length, liveCam.length, 'default rows mirror default CAM visitor events');
      liveRows.forEach((row, i) => {
        assert.equal(row.startMin, liveCam[i].startMin);
        assert.equal(row.id, `visitor:${d}:${liveCam[i].startMin}`);
      });
    }
  }
  // consecutive days never show the same regular persona
  for (let ws = WS; ws < WS + 40; ws++) {
    let prev = null;
    for (let d = 1; d <= 40; d++) {
      const regular = visitorSchedule(ws, d, BASE).find((r) => !r.rare);
      assert.ok(regular, 'a regular visitor exists every day');
      assert.notEqual(regular.visitorId, prev, `seed ${ws} day ${d} repeats persona ${regular.visitorId}`);
      prev = regular.visitorId;
    }
  }
  // every persona shows up over a season; rare courier shows up occasionally but stays rare
  const found = new Set();
  let rares = 0;
  let total = 0;
  for (let d = 1; d <= 90; d++) {
    for (const r of visitorSchedule(WS, d, BASE)) {
      total++;
      if (r.rare) rares++;
      else found.add(r.visitorId);
    }
    assert.ok(visitorSchedule(WS, d).filter((r) => r.rare).length <= 1, 'at most one rare visitor per day');
  }
  assert.equal(found.size, 6, 'all six regular personas appear within 90 days');
  assert.ok(rares >= 5 && rares / total < 0.2, `rare courier stays rare (${rares}/${total})`);
  // rare visitor rolls differ across worlds (hash gate)
  const rareWorlds = new Set();
  for (let ws = 1; ws <= 40; ws++) rareWorlds.add(visitorSchedule(ws, 7, BASE).some((r) => r.rare) ? 1 : 0);
  assert.equal(rareWorlds.size, 2, 'rare window appears in some worlds and not others');

  // visitorAt / visitorForEvent / visitorClueAt (default S71 schedule)
  let row = visitorSchedule(WS, 3)[0];
  for (let d = 3; !row && d < 12; d++) row = visitorSchedule(WS, d)[0];
  assert.ok(row, 'a live visitor row exists in the first days');
  assert.equal(visitorAt(WS, row.startAbs)?.id, row.id);
  assert.equal(visitorAt(WS, row.startAbs + row.durMin), null);
  assert.equal(visitorForEvent(WS, { kind: 'visitor', day: 3, startMin: row.startMin })?.visitorId, row.visitorId);
  assert.equal(visitorForEvent(WS, { kind: 'passerby', day: 3, startMin: row.startMin }), null);
  const enriched = visitorForEvent(WS, { kind: 'visitor', visitorId: 'mae', clues: [{ id: 'feed', at: 0.22 }] });
  assert.equal(enriched.look.hat, 'scarf');
  assert.equal(visitorClueAt(enriched, 0.1), '');
  assert.equal(visitorClueAt(enriched, 0.25), 'feed');
  assert.equal(visitorClueAt(enriched, 0.9), 'feed');
});

test('s16c: clue weights produce noisy evidence (primary at 0.22, optional second clue under 45%)', () => {
  const stats = {};
  let total = 0;
  let seconds = 0;
  for (const p of VISITOR_CAST) {
    stats[p.id] = { feed: 0, help: 0, scout: 0, n: 0 };
    for (let d = 1; d <= 300; d++) {
      const clues = visitorCluesFor(p, 777, d, 0);
      assert.ok(clues.length === 1 || clues.length === 2);
      if (clues.length === 2) seconds++;
      total++;
      for (const c of clues) {
        stats[p.id][c.id]++;
        stats[p.id].n++;
      }
    }
  }
  const share = seconds / total;
  assert.ok(share > 0.38 && share < 0.52, `second clue share ≈ 0.45 (got ${share.toFixed(3)})`);
  // the dominant clue follows each persona's weights
  for (const p of VISITOR_CAST) {
    const s = stats[p.id];
    const best = VISITOR_CLUES.reduce((a, b) => (p.clueWeights[b] > p.clueWeights[a] ? b : a));
    const top = VISITOR_CLUES.reduce((a, b) => (s[b] > s[a] ? b : a));
    assert.equal(top, best, `${p.id} most frequent clue is ${best}`);
    for (const c of VISITOR_CLUES) if (p.clueWeights[c] === 0) assert.equal(s[c], 0, `${p.id} never shows ${c}`);
  }
  // traits are only a hint: both hostile personas sometimes show the friendly-looking clues
  assert.ok(stats.fah.help > 0 && stats.hood.help > 0, 'hostile personas can ask for help');
  assert.ok(stats.kosin.scout > 0 && stats.kosin.feed > 0, 'shy forager scouts and feeds');
  assert.ok(stats.mae.feed > stats.mae.scout, 'kind auntie mostly scatters feed');
});

test('s16c: state.visitors defaults, legacy saves hydrate without a SAVE_VERSION bump, broken active is dropped', () => {
  const st = mkState();
  assert.deepEqual(st.visitors, defaultVisitorState());
  const raw = JSON.parse(JSON.stringify(st));
  delete raw.visitors;
  const h = hydrateState(raw, seed);
  assert.equal(h.meta.saveVersion, 1, 'save version stays 1');
  assert.deepEqual(h.visitors, defaultVisitorState());
  assert.equal(hydrateVisitors(null).event, null);
  assert.deepEqual(hydrateVisitors({ trust: { mae: 99, ghost: 2, tao: -3 }, heat: { hood: 7 } }), {
    ...defaultVisitorState(),
    trust: { mae: VISITOR_MAX_TRUST },
    heat: { hood: 1 },
  });
  assert.equal(hydrateVisitors({ event: { visitorId: 'nobody', startClock: 10, deadlineClock: 70 } }).event, null);
  const hv = hydrateVisitors({
    event: { visitorId: 'mae', startClock: 760, deadlineClock: 9999, clues: [{ id: 'scout', at: 5 }, { id: 'bogus' }], viewed: true },
    log: [{ visitorId: 'mae' }, 'bad', null],
    stats: { visits: 4, robbed: -2, bogus: 9 },
  });
  assert.equal(hv.event.visitorId, 'mae');
  assert.equal(hv.event.deadlineClock, 760 + VISITOR_DEADLINE_MIN, 'deadline repaired from startClock');
  assert.equal(hv.event.trait, 'kind');
  assert.equal(hv.event.intent, 'benign');
  assert.deepEqual(hv.event.clues, [{ id: 'scout', at: 1 }]);
  assert.equal(hv.event.viewed, true);
  assert.equal(hv.log.length, 1);
  assert.equal(hv.stats.visits, 4);
  assert.equal(hv.stats.robbed, 0);
  assert.equal(hv.stats.bogus, undefined);
});

test('s16c: scheduled arrival starts a 60-minute stay with alert + events; timeout leaves with zero effects', () => {
  const row = findRow((r) => !r.rare && r.visitorId === 'mae');
  const st = baseState();
  const { ev, events } = arrive(st, row);
  assert.ok(ev, 'visitor stay started at the camera visitor minute');
  assert.equal(ev.visitorId, 'mae');
  assert.equal(ev.trait, 'kind');
  assert.equal(ev.intent, 'benign');
  assert.equal(ev.viewed, false);
  assert.equal(ev.return, false);
  assert.equal(ev.stage, 0);
  assert.equal(ev.deadlineClock, row.startAbs + VISITOR_DEADLINE_MIN);
  assert.equal(st.visitors.stats.visits, 1);
  assert.ok(events.some((e) => e.type === 'alert' && e.alert.event_key.startsWith('VISITOR_START:')), 'VISITOR_START alert emitted');
  const startEv = events.find((e) => e.type === 'visitor');
  assert.equal(startEv.kind, 'start');
  assert.equal(startEv.visitorId, 'mae');

  const before = snaps(st);
  const alertCount = st.alerts.length;
  const log = [];
  advance(st, VISITOR_DEADLINE_MIN - 1, log);
  assert.ok(st.visitors.event, 'still waiting one minute before the deadline');
  assert.deepEqual(snaps(st), before, 'waiting has no effects');
  advance(st, 1, log);
  assert.equal(st.visitors.event, null, 'timeout resolves exactly at the deadline');
  assert.deepEqual(snaps(st), before, 'timeout has zero effect on operator / food / parts');
  assert.equal(st.visitors.log.length, 1);
  const entry = st.visitors.log[0];
  assert.equal(entry.timeout, true);
  assert.equal(entry.choice, 'ignore');
  assert.deepEqual(entry.effects, []);
  assert.equal(st.visitors.stats.ignored, 1);
  assert.equal(st.visitors.stats.greeted, 0);
  assert.equal(st.visitors.stats.turned, 0);
  assert.equal(st.visitors.stats.robbed, 0);
  assert.ok(st.alerts.length > alertCount);
  assert.ok(st.alerts.some((a) => a.event_key.startsWith(`VISITOR_DONE:${row.id}:`) && a.titleKey === 'alert.visitor_timeout'));
  const resolved = log.find((e) => e.type === 'visitor' && e.kind === 'resolved');
  assert.ok(resolved && resolved.choice === 'ignore' && resolved.tone === 'info');

  // choices only exist while somebody is waiting
  assert.equal(visitorChoices(st).length, 0);
  assert.equal(visitorChoiceAvailability(st, 'greet').ok, false);
  const late = visitorChoose(st, seed, 'greet');
  assert.equal(late.ok, false);
  assert.equal(late.reason, 'none');

  // visitorAt on CAM-01 matches the stay window
  assert.equal(visitorAt(WS, row.startAbs + 5)?.id, row.id);
});

test('s16c: a home event or a non-playing game blocks the card; a crisis freezes the stay deadline', () => {
  const row = findRow((r) => !r.rare);
  const blocked = baseState();
  blocked.home.event = { id: 'knock:1', kind: 'knock', step: 'decide', deadlineClock: row.startAbs + 30 };
  const evs = [];
  blocked.clockMin = row.startAbs;
  stepVisitors(blocked, seed, evs);
  assert.equal(blocked.visitors.event, null, 'no visitor card while a home event holds the matrix');
  assert.equal(blocked.visitors.stats.visits, 0);
  assert.equal(blocked.visitors.log.length, 0, 'skipped arrival leaves no log');

  const ended = baseState();
  ended.status = 'victory';
  ended.clockMin = row.startAbs;
  stepVisitors(ended, seed, evs);
  assert.equal(ended.visitors.event, null);

  // crisis freeze
  const st = baseState();
  const { ev } = arrive(st, row);
  const dl = ev.deadlineClock;
  st.crisis.active = { id: 'storm_outage', startClock: st.clockMin, deadlineClock: st.clockMin + 40, meta: {} };
  advance(st, 25);
  assert.ok(st.visitors.event, 'stay does not time out during a crisis');
  assert.equal(st.visitors.event.deadlineClock, dl + 25, 'deadline pushed out minute by minute');
  st.crisis.active = null;
  advance(st, 59);
  assert.ok(st.visitors.event, 'still waiting one minute before the pushed-out deadline');
  advance(st, 1);
  assert.equal(st.visitors.event, null, 'times out after the remaining wait once the crisis ends');
});

test('s16c: greet on a kind persona builds trust through a 3-visit chain with growing gifts', () => {
  const row = findRow((r) => !r.rare && r.visitorId === 'mae');
  const st = baseState();
  const stages = [];
  for (let visit = 0; visit < 3; visit++) {
    const { ev } = arrive(st, row);
    assert.equal(ev.stage, visit, `visit ${visit + 1} uses stage ${visit}`);
    assert.equal(ev.return, visit >= 1, 'returning from the second visit');
    const before = snaps(st);
    const res = visitorChoose(st, seed, 'greet');
    assert.equal(res.ok, true);
    assert.equal(res.choice, 'greet');
    assert.equal(res.tone, 'good');
    assert.equal(res.done, true);
    assert.equal(st.visitors.event, null);
    const after = snaps(st);
    const delta = {};
    for (const k of Object.keys(before)) if (after[k] !== before[k]) delta[k] = Math.round((after[k] - before[k]) * 10) / 10;
    stages.push({ delta, fx: fxMap(res.effects), chain: res.chain, trust: st.visitors.trust.mae, returning: ev.return });
    assert.deepEqual(fxMap(res.effects), delta, 'reported effects match real state deltas');
  }
  // stage 0: fresh food +700, stress −3, XP +3
  assert.deepEqual(stages[0].delta, { stress: -3, xp: 3, kcalFresh: 700 });
  assert.equal(stages[0].chain, false);
  assert.equal(stages[0].trust, 1);
  assert.equal(stages[0].returning, false);
  // stage 1: fresh +850, dry +400, stress −4, XP +5 — a chain reward
  assert.deepEqual(stages[1].delta, { stress: -4, xp: 5, kcalDry: 400, kcalFresh: 850 });
  assert.equal(stages[1].chain, true);
  assert.equal(stages[1].trust, 2);
  assert.equal(stages[1].returning, true);
  // stage 2: bonded — fresh +800, dry +500, parts +1, stress −4, XP +8
  assert.deepEqual(stages[2].delta, { stress: -4, xp: 8, kcalDry: 500, kcalFresh: 800, parts: 1 });
  assert.equal(stages[2].chain, true);
  assert.equal(stages[2].trust, VISITOR_MAX_TRUST, 'trust capped at 2');
  assert.equal(st.visitors.stats.greeted, 3);
  assert.equal(st.visitors.stats.gifts, 3);
  assert.equal(st.visitors.stats.chains, 2);
  assert.equal(st.visitors.log.length, 3);
  assert.ok(st.visitors.log.every((e) => e.choice === 'greet' && e.visitorId === 'mae' && e.intent === 'benign'));
  assert.equal(st.visitors.log[2].chain, false, 'oldest entry = first visit');
  assert.equal(st.visitors.log[1].chain, true);
  assert.equal(st.visitors.log[0].chain, true, 'newest entry first');
  assert.equal(st.visitors.log.length, 3);
  // alerts read like real outcomes
  const done = st.alerts.filter((a) => a.event_key.startsWith('VISITOR_DONE:') && a.titleKey === 'alert.visitor_done');
  assert.equal(done.length, 3);
  assert.equal(done[2].severity, 'info');
  assert.ok(done[0].titleParams.effects.length >= 3);
});

test('s16c: turn_away is always safe and cools trust (or makes a hostile lose interest)', () => {
  const maeRow = findRow((r) => !r.rare && r.visitorId === 'mae');
  const st = baseState();
  st.visitors.trust.mae = 2;
  arrive(st, maeRow);
  const before = snaps(st);
  const res = visitorChoose(st, seed, 'turn_away');
  assert.equal(res.ok, true);
  assert.equal(res.tone, 'neutral');
  assert.deepEqual(snaps(st), before, 'no effect on stats / food / parts');
  assert.deepEqual(res.effects, []);
  assert.equal(st.visitors.trust.mae, 1, 'trust cooled by 1');
  assert.equal(st.visitors.stats.turned, 1);
  assert.equal(st.visitors.refused.mae, 1);
  assert.equal(st.visitors.log[0].choice, 'turn_away');

  arrive(st, maeRow);
  visitorChoose(st, seed, 'turn_away');
  assert.equal(st.visitors.trust.mae, 0);
  arrive(st, maeRow);
  visitorChoose(st, seed, 'turn_away');
  assert.equal(st.visitors.trust.mae || 0, 0, 'trust never goes below 0');
  assert.deepEqual(snaps(st), before);
  assert.ok(st.alerts.some((a) => a.titleKey === 'alert.visitor_turned'));

  const hoodRow = findRow((r) => r.visitorId === 'hood');
  const hst = baseState();
  hst.visitors.heat.hood = 1;
  const hv = arrive(hst, hoodRow).ev;
  assert.equal(hv.stage, 1);
  assert.equal(hv.return, true);
  const hb = snaps(hst);
  visitorChoose(hst, seed, 'turn_away');
  assert.deepEqual(snaps(hst), hb, 'turning a hostile away costs nothing');
  assert.equal(hst.visitors.heat.hood || 0, 0, 'hostile drops its heat step');
  assert.equal(hst.visitors.stats.turned, 1);
});

test('s16c: greet on hostile personas gets you robbed — light first, emboldened on return, worse in a camera blind spot', () => {
  // Fah (needy / hostile) — con artist
  const fahRow = findRow((r) => r.visitorId === 'fah');
  const st = baseState();
  const s0 = arrive(st, fahRow).ev;
  assert.equal(s0.intent, 'hostile');
  assert.equal(s0.trait, 'needy');
  assert.equal(s0.stage, 0);
  const before = snaps(st);
  const r0 = visitorChoose(st, seed, 'greet');
  assert.equal(r0.tone, 'bad');
  assert.deepEqual(fxMap(r0.effects), { hp: -4, stress: 10, kcalDry: -1400, parts: -1 });
  assert.equal(st.operator.hp, before.hp - 4);
  assert.equal(st.operator.stress, before.stress + 10);
  assert.equal(st.food.kcalDry, before.kcalDry - 1400); // 8 % of 10,000 + 600 carried off
  assert.equal(st.home.parts, before.parts - 1);
  assert.equal(st.visitors.heat.fah, 1, 'robbed once → emboldened');
  assert.equal(st.visitors.stats.robbed, 1);
  assert.equal(st.visitors.stats.gifts, 0);
  assert.equal(st.visitors.trust.fah, undefined, 'hostile personas never build trust');

  // second visit: stage 1 — heavy robbery, then heat resets
  const s1 = arrive(st, fahRow).ev;
  assert.equal(s1.stage, 1);
  assert.equal(s1.return, true);
  const before1 = snaps(st);
  const r1 = visitorChoose(st, seed, 'greet');
  assert.equal(r1.tone, 'bad');
  assert.deepEqual(fxMap(r1.effects), { hp: -7, stress: 16, kcalDry: -2790, parts: -2 }); // 15 % of the remaining 8,600 kcal + 1,500
  assert.equal(st.food.kcalDry, before1.kcalDry - 2790);
  assert.equal(st.home.parts, Math.max(0, before1.parts - 2));
  assert.equal(st.visitors.heat.fah || 0, 0, 'robbed twice → lies low again');
  assert.equal(st.visitors.stats.robbed, 2);
  // third visit is back to the light stage 0 robbery
  assert.equal(arrive(st, fahRow).ev.stage, 0);
  st.visitors.event = null;

  // Hood (unknown / hostile) — cameras OFF adds +4 stress on top of the visible outcome
  const hoodRow = findRow((r) => r.visitorId === 'hood');
  const dark = baseState();
  dark.energy.relays.CAMERAS.on = false;
  arrive(dark, hoodRow);
  const dRes = visitorChoose(dark, seed, 'greet');
  assert.deepEqual(fxMap(dRes.effects), { hp: -5, stress: 16, kcalDry: -2100, parts: -2 }); // 11 % + 1,000, +4 blind-spot stress
  assert.equal(dark.operator.stress, 20 + 16);

  const lit = baseState();
  arrive(lit, hoodRow);
  const lRes = visitorChoose(lit, seed, 'greet');
  assert.deepEqual(fxMap(lRes.effects), { hp: -5, stress: 12, kcalDry: -2100, parts: -2 });

  // denial by blackout counts as a blind spot too
  const black = baseState();
  black.energy.inverter.blackout = true;
  arrive(black, hoodRow);
  assert.deepEqual(fxMap(visitorChoose(black, seed, 'greet').effects), { hp: -5, stress: 16, kcalDry: -2100, parts: -2 });

  // a robbery that empties the dry store spills over into fresh food
  const empty = baseState();
  empty.food.kcalDry = 300;
  empty.food.kcalFresh = 5000;
  arrive(empty, hoodRow);
  const eFx = fxMap(visitorChoose(empty, seed, 'greet').effects);
  // 11 % of 300 = 33, then the 1,000 kcal haul takes the remaining 267 dry + 733 fresh
  assert.equal(empty.food.kcalDry, 0);
  assert.equal(empty.food.kcalFresh, 5000 - 733, 'the haul spills over into fresh food when dry stores run out');
  assert.equal(eFx.kcalDry, -300);
  assert.equal(eFx.kcalFresh, -733);

  // unknown trait is only a hint: Kosin (unknown / benign) is a shy forager who really gives food
  const kosinRow = findRow((r) => r.visitorId === 'kosin');
  const kst = baseState();
  arrive(kst, kosinRow);
  const kRes = visitorChoose(kst, seed, 'greet');
  assert.equal(kRes.tone, 'good');
  assert.deepEqual(fxMap(kRes.effects), { stress: -2, xp: 4, kcalFresh: 500 });
  assert.equal(kst.visitors.trust.kosin, 1);

  // Tao (needy / benign) brings spare parts even though the trait says "needy"
  const taoRow = findRow((r) => r.visitorId === 'tao');
  const tst = baseState();
  arrive(tst, taoRow);
  assert.deepEqual(fxMap(visitorChoose(tst, seed, 'greet').effects), { stress: -2, xp: 4, parts: 1 });

  // Somsak (kind / neutral) trades dry stores
  const somRow = findRow((r) => r.visitorId === 'somsak');
  const sst = baseState();
  arrive(sst, somRow);
  assert.equal(sst.visitors.event.intent, 'neutral');
  assert.deepEqual(fxMap(visitorChoose(sst, seed, 'greet').effects), { stress: -2, xp: 2, kcalDry: 300 });
});

test('s16c: rare courier brings a big supply drop and is tracked as rare', () => {
  const row = findRow((r) => r.rare);
  assert.ok(row, 'a rare visitor exists within 240 days');
  const st = baseState();
  const { ev } = arrive(st, row);
  assert.equal(ev.visitorId, 'courier');
  assert.equal(ev.rare, true);
  assert.equal(ev.intent, 'neutral');
  assert.equal(ev.return, false);
  assert.equal(st.visitors.stats.rare, 1);
  const res = visitorChoose(st, seed, 'greet');
  assert.equal(res.tone, 'good');
  assert.deepEqual(fxMap(res.effects), { stress: -4, xp: 10, kcalDry: 1200, kcalFresh: 500, parts: 2 });
  assert.equal(st.visitors.log[0].rare, true);
});

test('s16c: viewing the arrival clip marks clues as seen and is persisted (view-only, no stat changes)', () => {
  const row = findRow((r) => !r.rare && r.visitorId === 'mae');
  const st = baseState();
  arrive(st, row);
  const before = snaps(st);
  assert.equal(activeVisitor(st).viewed, false);
  const visited = visitorCluesSeen(activeVisitor(st));
  assert.ok(visited.length === 1 || visited.length === 2);
  assert.equal(markVisitorClipViewed(st), true, 'first review marks the clip viewed');
  assert.equal(markVisitorClipViewed(st), false, 'second review is a no-op');
  assert.equal(activeVisitor(st).viewed, true);
  assert.equal(st.visitors.stats.viewed, 1);
  assert.deepEqual(snaps(st), before, 'reviewing the clip never changes stats / food / parts');
  // survives a save/load round trip
  const h = hydrateState(JSON.parse(JSON.stringify(st)), seed);
  assert.equal(h.visitors.event.viewed, true);
  assert.deepEqual(h.visitors.event.clues, activeVisitor(st).clues);
  assert.equal(h.meta.saveVersion, 1);
});

test('s16c: i18n keys exist in TH/EN, visitor alerts read in plain language, new audio cues are headless-safe', () => {
  const keys = [
    'visitor.clip.btn', 'visitor.clip.stop', 'visitor.clip.again', 'visitor.clip.title', 'visitor.clip.sub', 'visitor.clip.camOff',
    'visitor.card.desc', 'visitor.card.unseen', 'visitor.card.camOff', 'visitor.card.return', 'visitor.card.rare',
    'visitor.banner.title', 'visitor.banner.detail', 'visitor.banner.detailSeen', 'visitor.busy', 'visitor.choice.ignore',
    'war.cctv.subVisitorClip', 'war.cctv.modeVisitorClip', 'war.cctv.clipDesc',
    'alert.visitor_start', 'alert.visitor_done', 'alert.visitor_turned', 'alert.visitor_timeout', 'toast.visitor_arrive',
  ];
  for (const p of [...VISITOR_CAST, ...RARE_VISITOR_CAST]) {
    keys.push(`visitor.persona.${p.id}.name`);
  }
  for (const x of VISITOR_TRAITS) keys.push(`visitor.trait.${x}`);
  for (const x of VISITOR_CLUES) {
    keys.push(`visitor.clue.${x}`, `visitor.clue.${x}.short`);
  }
  for (const x of VISITOR_CHOICES) keys.push(`visitor.choice.${x}`, `visitor.choice.${x}Sub`);
  for (const k of keys) assert.ok(hasKey(k), `i18n key ${k}`);

  // every persona / trait / clue / choice renders in both languages
  for (const lang of ['th', 'en']) {
    setLang(lang);
    for (const p of [...VISITOR_CAST, ...RARE_VISITOR_CAST]) {
      const s = t(`visitor.persona.${p.id}.name`);
      assert.ok(s && !s.includes('visitor.persona.'), `${lang} name ${p.id}`);
    }
    for (const k of ['visitor.card.desc', 'visitor.banner.title', 'visitor.banner.detailSeen', 'visitor.clue.scout', 'visitor.choice.greetSub']) {
      const s = t(k, { m: 12, name: 'X', clues: 'Y' });
      assert.ok(s && !s.includes(k), `${lang} ${k}`);
    }
  }

  const alert = {
    event_key: 'VISITOR_DONE:visitor:3:761:821',
    titleKey: 'alert.visitor_done',
    titleParams: {
      visitor: 'mae',
      trait: 'kind',
      choice: 'greet',
      returning: true,
      effects: [{ k: 'kcalFresh', v: 850 }, { k: 'kcalDry', v: 400 }, { k: 'stress', v: -4 }, { k: 'xp', v: 5 }],
    },
  };
  setLang('th');
  const nameTh = t('visitor.persona.mae.name');
  const traitTh = t('visitor.trait.kind');
  const choiceTh = t('visitor.choice.greet');
  const alertTh = alertText(alert, null);
  setLang('en');
  const nameEn = t('visitor.persona.mae.name');
  const traitEn = t('visitor.trait.kind');
  const alertEn = alertText(alert, null);
  assert.notEqual(nameTh, nameEn, 'bilingual names differ');
  assert.notEqual(traitTh, traitEn, 'bilingual traits differ');
  assert.ok(alertTh.includes(nameTh) && alertTh.includes(traitTh) && alertTh.includes(choiceTh) && alertTh.includes('850'), `TH alert reads: ${alertTh}`);
  assert.ok(alertEn.includes(nameEn) && alertEn.includes(traitEn) && alertEn.includes('850') && alertEn.includes('400') && alertEn.includes('5'), `EN alert reads: ${alertEn}`);
  // start / turned / timeout alerts resolve placeholders too
  for (const [titleKey, params] of [
    ['alert.visitor_start', { visitor: 'hood', trait: 'unknown', rare: false }],
    ['alert.visitor_turned', { visitor: 'fah', trait: 'needy', choice: 'turn_away' }],
    ['alert.visitor_timeout', { visitor: 'courier', trait: 'unknown', choice: 'ignore' }],
  ]) {
    for (const lang of ['th', 'en']) {
      setLang(lang);
      const s = alertText({ event_key: 'K', titleKey, titleParams: params }, null);
      assert.ok(s && !s.includes('{') && !s.includes(titleKey), `${lang} ${titleKey} → ${s}`);
    }
  }
  setLang('th');
  assert.ok(effectListText([{ k: 'kcalDry', v: -500 }, { k: 'parts', v: -1 }]).includes('500'));

  const a = new AudioEngine();
  for (const n of ['visitorArrive', 'visitorClip', 'visitorGift', 'visitorRob', 'gateLatch']) assert.doesNotThrow(() => a.play(n), `play(${n})`);
  assert.equal(a.ctx, null, 'no AudioContext in Node');
  assert.deepEqual(a.history.map((h) => h.name), ['visitorArrive', 'visitorClip', 'visitorGift', 'visitorRob', 'gateLatch']);
  a.history.length = 0;
  assert.equal(a.history.length, 0);
});
