// tests/s20.test.mjs — S20: outpost side events (gate dog, parcel, greenhouse tarp,
// inverter fan, radio call) — pure schedule, hydration, choices, timeout neutrality,
// freeze rules, weather gate, i18n TH/EN and headless-safe source guards.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState, SAVE_VERSION } from '../src/state.js';
import {
  OUTPOST_START_DAY,
  OUTPOST_DEADLINE_MIN,
  OUTPOST_EVENT_DEFS,
  OUTPOST_KINDS,
  OUTPOST_CHOICES,
  outpostSchedule,
  defaultOutpostState,
  hydrateOutpost,
  activeOutpost,
  outpostChoices,
  outpostChoiceAvailability,
  outpostChoose,
  stepOutpostEvents,
} from '../src/outpostEvents.js';
import { homeSchedule, defaultHomeState } from '../src/homeEvents.js';
import { defaultVisitorState } from '../src/visitors.js';
import { setLang, t, alertText, effectListText, hasKey } from '../src/i18n.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const seed = await loadSeed();
const mkState = (seedInt = 12345) => createInitialState(seed, { seedInt });
const SEEDS = [12345, 777, 424242, 90210, 31337, 24680, 13579];

function findSched(kind, { variant = null, from = OUTPOST_START_DAY, to = 500, seeds = SEEDS } = {}) {
  for (const ws of seeds) {
    for (let d = from; d <= to; d++) {
      const s = outpostSchedule(ws, d).find((e) => e.kind === kind && (!variant || e.variant === variant));
      if (s) return { ws, d, s };
    }
  }
  return null;
}

function startEvent(kind, opts = {}) {
  const hit = findSched(kind, opts);
  assert.ok(hit, `${kind}${opts.variant ? `/${opts.variant}` : ''} is scheduled`);
  const st = mkState(hit.ws);
  st.meta.worldSeed = hit.ws;
  st.home = defaultHomeState();
  st.visitors = defaultVisitorState();
  st.outpost = defaultOutpostState();
  st.crisis.active = null;
  if (st.crisis.queue) st.crisis.queue = [];
  st.status = 'playing';
  st.clockMin = hit.s.startAbs;
  if (kind === 'greenhouse_tarp') st.weather.current = 'STORM';
  if (opts.tweak) opts.tweak(st);
  const events = [];
  stepOutpostEvents(st, seed, events);
  assert.ok(st.outpost.event && st.outpost.event.kind === kind, `${kind} became active`);
  return { st, ev: st.outpost.event, sched: hit.s, events, ws: hit.ws, d: hit.d };
}

test('s20: schedule is deterministic, quiet on days 1–3, one event per day, windows match defs, all 5 kinds occur', () => {
  for (const ws of SEEDS.slice(0, 3)) {
    for (let d = 1; d <= 3; d++) assert.deepEqual(outpostSchedule(ws, d), [], 'quiet before day 4');
    assert.deepEqual(outpostSchedule(ws, 9), outpostSchedule(ws, 9), 'same seed + day -> identical');
    assert.notDeepEqual(outpostSchedule(ws, 9), [] .concat(outpostSchedule(ws + 7919, 9)));
  }
  const seen = new Set();
  for (const ws of SEEDS) {
    for (let d = OUTPOST_START_DAY; d <= 150; d++) {
      const list = outpostSchedule(ws, d);
      assert.ok(list.length <= 1, 'at most one side event per day');
      for (const e of list) {
        const def = OUTPOST_EVENT_DEFS[e.kind];
        assert.ok(def, `known kind ${e.kind}`);
        assert.ok(e.startMin >= def.base && e.startMin < def.base + def.jitter, `${e.kind} inside its window`);
        assert.equal(e.deadlineMin, OUTPOST_DEADLINE_MIN);
        assert.equal(e.startAbs, (e.day - 1) * 1440 + e.startMin);
        assert.equal(e.category, def.category);
        assert.deepEqual(e.weatherGate, !!def.weatherGate);
        if (e.kind === 'parcel_drop') assert.ok(['parts', 'food', 'empty'].includes(e.variant), 'parcel has hidden variant');
        else assert.equal(e.variant, null);
        seen.add(e.kind);
      }
    }
  }
  assert.deepEqual([...seen].sort(), [...OUTPOST_KINDS].sort(), 'all five kinds appear');
  assert.equal(OUTPOST_CHOICES.parcel_drop.includes('open'), true);
});

test('s20: state.outpost defaults, legacy saves hydrate without a SAVE_VERSION bump, invalid active dropped', () => {
  const st = mkState();
  assert.deepEqual(st.outpost, defaultOutpostState());
  assert.equal(SAVE_VERSION, 1);
  const raw = JSON.parse(JSON.stringify(st));
  delete raw.outpost;
  const h = hydrateState(raw, seed);
  assert.equal(h.meta.saveVersion, 1, 'save version stays 1');
  assert.deepEqual(h.outpost, defaultOutpostState());
  assert.equal(hydrateOutpost(null).event, null);
  assert.equal(hydrateOutpost({ event: { kind: 'nope', startClock: 10, deadlineClock: 20 } }).event, null);
  assert.equal(hydrateOutpost({ event: { kind: 'gate_dog' } }).event, null);
  const fixed = hydrateOutpost({ event: { kind: 'radio_call', startClock: 100, deadlineClock: 120, choicesUsed: 2 } });
  assert.equal(fixed.event.kind, 'radio_call');
  assert.equal(fixed.event.category, 'comms');
  assert.equal(fixed.event.step, 'decide');
  assert.ok(Array.isArray(fixed.event.accFx));
  assert.equal(hydrateOutpost({ stats: { gate_dog: 3, bogus: 9 } }).stats.gate_dog, 3);
  assert.equal('bogus' in hydrateOutpost({ stats: { bogus: 9 } }).stats, false);
});

test('s20: choosing feed / water / shoo on the gate dog applies the expected effects', () => {
  const t0 = startEvent('gate_dog');
  const { st } = t0;
  const before = { dry: st.food.kcalDry, water: st.farm.water.tankL, xp: st.operator.xp, stress: st.operator.stress, stam: st.operator.stamina };
  assert.deepEqual(outpostChoices(st).map((c) => c.id), ['feed', 'water', 'shoo']);
  assert.equal(outpostChoiceAvailability(st, 'feed').ok, true);
  assert.equal(outpostChoiceAvailability(st, 'bogus').ok, false);
  const res = outpostChoose(st, seed, 'feed');
  assert.equal(res.ok, true);
  assert.equal(res.done, true);
  assert.equal(st.outpost.event, null);
  assert.equal(st.food.kcalDry, before.dry - 180);
  assert.equal(st.farm.water.tankL, before.water);
  assert.equal(st.operator.xp, before.xp + 4);
  assert.equal(st.operator.stress, before.stress - 5);
  assert.equal(st.operator.stamina, before.stam - 1);
  assert.equal(st.outpost.log[0].kind, 'gate_dog');
  assert.equal(st.outpost.log[0].choice, 'feed');
  assert.ok(res.effects.some((e) => e.k === 'kcalDry' && e.v === -180));
  assert.ok(res.events.some((e) => e.type === 'alert' && String(e.alert.event_key).startsWith('OUTPOST_DONE:')));

  const w = startEvent('gate_dog');
  const b2 = { water: w.st.farm.water.tankL, xp: w.st.operator.xp, stress: w.st.operator.stress };
  const rw = outpostChoose(w.st, seed, 'water');
  assert.equal(rw.ok, true);
  assert.equal(w.st.farm.water.tankL, Math.round((b2.water - 2) * 100) / 100);
  assert.equal(w.st.operator.xp, b2.xp + 2);
  assert.equal(w.st.operator.stress, b2.stress - 3);

  const s = startEvent('gate_dog');
  const b3 = { xp: s.st.operator.xp, stress: s.st.operator.stress, dry: s.st.food.kcalDry, water: s.st.farm.water.tankL };
  const rs = outpostChoose(s.st, seed, 'shoo');
  assert.equal(rs.ok, true);
  assert.equal(s.st.operator.xp, b3.xp);
  assert.equal(s.st.food.kcalDry, b3.dry);
  assert.equal(s.st.farm.water.tankL, b3.water);
  assert.equal(s.st.operator.stress, b3.stress + 1);
});

test('s20: parcel variants (parts / food / empty) and leave; greenhouse tarp; inverter fan; radio call', () => {
  // parcel: parts
  const p = startEvent('parcel_drop', { variant: 'parts' });
  const pb = { parts: p.st.home.parts, xp: p.st.operator.xp };
  const rp = outpostChoose(p.st, seed, 'open');
  assert.equal(rp.ok, true);
  assert.equal(p.st.home.parts, pb.parts + 1);
  assert.equal(p.st.operator.xp, pb.xp + 3);
  // parcel: food
  const pf = startEvent('parcel_drop', { variant: 'food' });
  const pfb = { dry: pf.st.food.kcalDry, xp: pf.st.operator.xp };
  outpostChoose(pf.st, seed, 'open');
  assert.equal(pf.st.food.kcalDry, pfb.dry + 400);
  assert.equal(pf.st.operator.xp, pfb.xp + 2);
  // parcel: empty
  const pe = startEvent('parcel_drop', { variant: 'empty' });
  const peb = { stress: pe.st.operator.stress, xp: pe.st.operator.xp };
  outpostChoose(pe.st, seed, 'open');
  assert.equal(pe.st.food.kcalDry, mkState(pe.ws).food.kcalDry, 'empty parcel gives no food');
  assert.equal(pe.st.operator.stress, peb.stress + 1);
  assert.equal(pe.st.operator.xp, peb.xp + 1);
  // parcel: leave = neutral
  const pl = startEvent('parcel_drop');
  const plb = { dry: pl.st.food.kcalDry, parts: pl.st.home.parts, xp: pl.st.operator.xp, stress: pl.st.operator.stress };
  const rl = outpostChoose(pl.st, seed, 'leave');
  assert.equal(rl.ok, true);
  assert.deepEqual(rl.effects, []);
  assert.equal(pl.st.food.kcalDry, plb.dry);
  assert.equal(pl.st.home.parts, plb.parts);
  assert.equal(pl.st.operator.xp, plb.xp);
  assert.equal(pl.st.operator.stress, plb.stress);

  // tarp: tie / weight / ignore
  const tt = startEvent('greenhouse_tarp');
  const ttb = { stamina: tt.st.operator.stamina, stress: tt.st.operator.stress, xp: tt.st.operator.xp };
  outpostChoose(tt.st, seed, 'tie');
  assert.equal(tt.st.operator.stamina, ttb.stamina - 5);
  assert.equal(tt.st.operator.stress, ttb.stress - 2);
  assert.equal(tt.st.operator.xp, ttb.xp + 4);
  const tw = startEvent('greenhouse_tarp');
  const twb = { stamina: tw.st.operator.stamina, xp: tw.st.operator.xp };
  outpostChoose(tw.st, seed, 'weight');
  assert.equal(tw.st.operator.stamina, twb.stamina - 2);
  assert.equal(tw.st.operator.xp, twb.xp + 2);
  const ti = startEvent('greenhouse_tarp');
  const tib = { stamina: ti.st.operator.stamina, xp: ti.st.operator.xp, stress: ti.st.operator.stress };
  assert.deepEqual(outpostChoose(ti.st, seed, 'ignore').effects, []);
  assert.equal(ti.st.operator.stamina, tib.stamina);
  assert.equal(ti.st.operator.xp, tib.xp);

  // inverter: clean / tap / ignore
  const ic = startEvent('inverter_fan');
  const icb = { stamina: ic.st.operator.stamina, stress: ic.st.operator.stress, xp: ic.st.operator.xp };
  outpostChoose(ic.st, seed, 'clean');
  assert.equal(ic.st.operator.stamina, icb.stamina - 3);
  assert.equal(ic.st.operator.stress, icb.stress - 1);
  assert.equal(ic.st.operator.xp, icb.xp + 3);
  const it = startEvent('inverter_fan');
  const itb = { stamina: it.st.operator.stamina, xp: it.st.operator.xp };
  outpostChoose(it.st, seed, 'tap');
  assert.equal(it.st.operator.stamina, itb.stamina - 1);
  assert.equal(it.st.operator.xp, itb.xp + 1);

  // radio: answer / listen / off
  const ra = startEvent('radio_call');
  const rab = { stress: ra.st.operator.stress, xp: ra.st.operator.xp };
  outpostChoose(ra.st, seed, 'answer');
  assert.equal(ra.st.operator.stress, rab.stress + 2);
  assert.equal(ra.st.operator.xp, rab.xp + 6);
  const rl2 = startEvent('radio_call');
  const rl2b = { stress: rl2.st.operator.stress, xp: rl2.st.operator.xp };
  outpostChoose(rl2.st, seed, 'listen');
  assert.equal(rl2.st.operator.stress, rl2b.stress - 2);
  assert.equal(rl2.st.operator.xp, rl2b.xp + 1);
  const ro = startEvent('radio_call');
  const rob = { stress: ro.st.operator.stress, xp: ro.st.operator.xp };
  assert.deepEqual(outpostChoose(ro.st, seed, 'off').effects, []);
  assert.equal(ro.st.operator.stress, rob.stress);
  assert.equal(ro.st.operator.xp, rob.xp);
});

test('s20: timeout is silent and neutral; a choice is required to change any resource', () => {
  const e = startEvent('gate_dog');
  const st = e.st;
  const before = {
    hp: st.operator.hp, stress: st.operator.stress, stamina: st.operator.stamina, xp: st.operator.xp,
    dry: st.food.kcalDry, water: st.farm.water.tankL, parts: st.home.parts,
  };
  const events = [];
  st.clockMin = e.ev.deadlineClock;
  stepOutpostEvents(st, seed, events);
  assert.equal(st.outpost.event, null, 'timed out');
  assert.equal(st.outpost.log[0].timeout, true);
  assert.equal(st.outpost.log[0].choice, 'timeout');
  assert.deepEqual(st.outpost.log[0].effects, []);
  assert.equal(st.outpost.stats.ignored, 1);
  assert.ok(events.some((x) => x.type === 'alert' && x.alert.titleKey === 'alert.outpost_timeout'));
  assert.equal(st.operator.hp, before.hp);
  assert.equal(st.operator.stress, before.stress);
  assert.equal(st.operator.stamina, before.stamina);
  assert.equal(st.operator.xp, before.xp);
  assert.equal(st.food.kcalDry, before.dry);
  assert.equal(st.farm.water.tankL, before.water);
  assert.equal(st.home.parts, before.parts);
  assert.equal(outpostChoose(st, seed, 'feed').ok, false, 'nothing left to answer');
});

test('s20: freeze while a crisis / home event / visitor runs; no start on top of them; tarp needs bad weather', () => {
  const e = startEvent('radio_call');
  const st = e.st;
  st.crisis.active = { id: 'sensor_drift', deadlineClock: st.clockMin + 999 };
  st.clockMin = e.ev.deadlineClock + 5;
  stepOutpostEvents(st, seed, []);
  assert.equal(activeOutpost(st) && st.outpost.event.id, e.ev.id, 'frozen during crisis');
  st.crisis.active = null;
  st.home.event = { id: 'knock:1:0', kind: 'knock', step: 'decide', deadlineClock: st.clockMin + 30 };
  stepOutpostEvents(st, seed, []);
  assert.ok(st.outpost.event && st.outpost.event.id === e.ev.id, 'frozen during home event');
  st.home.event = null;
  st.visitors.event = { id: 'v:1', visitorId: 'mae', deadlineClock: st.clockMin + 60, clues: [] };
  stepOutpostEvents(st, seed, []);
  assert.ok(st.outpost.event && st.outpost.event.id === e.ev.id, 'frozen during visitor stay');
  st.visitors.event = null;
  stepOutpostEvents(st, seed, []);
  assert.equal(st.outpost.event, null, 'times out once the board is clear');

  // no side event starts while a home event or visitor is active
  const tarp = findSched('greenhouse_tarp');
  const make = (extra) => {
    const s2 = mkState(tarp.ws);
    s2.meta.worldSeed = tarp.ws;
    s2.home = defaultHomeState();
    s2.visitors = defaultVisitorState();
    s2.outpost = defaultOutpostState();
    s2.crisis.active = null;
    s2.status = 'playing';
    s2.clockMin = tarp.s.startAbs;
    s2.weather.current = 'SUNNY';
    Object.assign(s2, extra);
    return s2;
  };
  const sunny = make();
  stepOutpostEvents(sunny, seed, []);
  assert.equal(sunny.outpost.event, null, 'tarp weather gate blocks on a sunny day');
  const storm = make();
  storm.weather.current = 'STORM';
  stepOutpostEvents(storm, seed, []);
  assert.equal(storm.outpost.event && storm.outpost.event.kind, 'greenhouse_tarp', 'storm opens the tarp event');
  const busy = make({ weather: { current: 'STORM' } });
  busy.home.event = { id: 'knock:1:0', kind: 'knock', step: 'decide', deadlineClock: busy.clockMin + 30 };
  stepOutpostEvents(busy, seed, []);
  assert.equal(busy.outpost.event, null, 'home event blocks start');
  const vis = make({ weather: { current: 'STORM' } });
  vis.visitors.event = { id: 'v:1', visitorId: 'mae', deadlineClock: vis.clockMin + 60, clues: [] };
  stepOutpostEvents(vis, seed, []);
  assert.equal(vis.outpost.event, null, 'visitor stay blocks start');
});

test('s20: i18n keys exist in TH + EN for every event/choice/alert, alert text resolves names and effects', () => {
  const keys = ['alert.outpost_start', 'alert.outpost_done', 'alert.outpost_timeout', 'toast.outpost_start', 'home.choice.timeout',
    'war.cam.playback.seek', 'war.cam.playback.seekPct'];
  for (const cat of ['gate', 'farm', 'energy', 'comms']) keys.push(`outpost.cat.${cat}`);
  for (const k of OUTPOST_KINDS) {
    keys.push(`outpost.${k}.name`, `outpost.${k}.desc`);
    for (const c of OUTPOST_CHOICES[k]) keys.push(`outpost.choice.${c}`);
  }
  for (const k of keys) {
    assert.ok(hasKey(k), `key ${k}`);
    setLang('th');
    const th = t(k, { m: 12, event: 'gate_dog', choice: 'feed', effects: [], p: 42 });
    setLang('en');
    const en = t(k, { m: 12, event: 'gate_dog', choice: 'feed', effects: [], p: 42 });
    assert.ok(th.length > 2 && en.length > 2 && !/[{}]/.test(th) && !/[{}]/.test(en), `${k} filled in both`);
    if (!/^alert\.outpost_(done|timeout)$/.test(k)) assert.notEqual(th, en, `${k} is translated`);
  }
  setLang('th');
  const alert = { event_key: 'OUTPOST_DONE:gate_dog:5:100', titleKey: 'alert.outpost_done', titleParams: { event: 'gate_dog', choice: 'feed', effects: [{ k: 'kcalDry', v: -180 }, { k: 'xp', v: 4 }] } };
  const thAlert = alertText(alert, null);
  assert.ok(thAlert.includes(t('outpost.gate_dog.name')) && thAlert.includes('180') && thAlert.includes('4'), `TH alert: ${thAlert}`);
  setLang('en');
  const enAlert = alertText(alert, null);
  assert.ok(enAlert.includes('Stray Dog at the Gate') && enAlert.includes('180'), `EN alert: ${enAlert}`);
  const timeout = alertText({ event_key: 'OUTPOST_DONE:x:1:2', titleKey: 'alert.outpost_timeout', titleParams: { event: 'radio_call', choice: 'timeout', effects: [] } }, null);
  assert.ok(timeout.includes('Weak Radio Call') && !/[{}]/.test(timeout), `timeout alert: ${timeout}`);
  setLang('th');
  assert.ok(effectListText([{ k: 'waterL', v: -2 }, { k: 'stress', v: -3 }]).length > 0);
});

test('s20: source guards — pure logic, simulation wiring, UI/action wiring, clip scrubber controls, canonical sim untouched', () => {
  const oe = read('src/outpostEvents.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.ok(!/Math\.random|Date\.now|performance\.now|document\.|window\.|AudioContext/.test(oe), 'outpostEvents.js is pure/deterministic');
  const sim = read('src/simulation.js');
  assert.ok(/stepOutpostEvents\(state, seed, events\)/.test(sim), 'simulation calls stepOutpostEvents');
  const st = read('src/state.js');
  assert.ok(/outpost: defaultOutpostState\(\)/.test(st) && /raw\.outpost = hydrateOutpost\(raw\.outpost\)/.test(st), 'state defaults + hydrate');
  const m = read('src/main.js');
  assert.ok(/import \{ outpostChoose \} from '\.\/outpostEvents\.js'/.test(m) && /OUTPOST_START:/.test(m) && /OUTPOST_DONE:/.test(m) && /case 'outpost-choice':[\s\S]{0,120}actions\.outpostChoice\(el\.dataset\.id\)/.test(m), 'main wires alerts + outpost-choice');
  const wr = read('src/ui/warRoom.js');
  assert.ok(/outpostChoices/.test(wr) && /data-action="outpost-choice"/.test(wr) && /renderOutpostCard\(state, oe\)/.test(wr) && /dm-outpost/.test(wr), 'WAR-ROOM renders the outpost card');
  assert.ok(/data-b="clipSeek"/.test(wr) && /addEventListener\('input', onClipInput\)/.test(wr) && /addEventListener\('change', onClipChange\)/.test(wr) && /addEventListener\('pointerdown', onClipPointerDown\)/.test(wr) && /function clipProgressAt\(/.test(wr) && /syncClipSlider\(clipProgress\)/.test(wr), 'warRoom has the clip scrubber and its input/drag handlers');
  const css = read('styles/components.css');
  assert.ok(/\.cctv-wrap \.clip-seek \{/.test(css) && /\.clip-seek::\-webkit-slider-thumb/.test(css), 'clip scrubber CSS present');
  const sw = read('sw.js');
  assert.ok(sw.includes("'./src/outpostEvents.js'"), 'sw.js precaches outpostEvents.js');
  assert.ok(!/outpostEvents|outpostSchedule|outpostChoose/.test(read('scripts/balance-sim.mjs')) && !/outpostEvents|outpostSchedule|outpostChoose/.test(read('scripts/balance-s16.mjs')), 'canonical sims untouched');
  // outpost must not change the home schedule contract
  assert.ok(Array.isArray(homeSchedule(424242, 7)), 'home schedule still works');
});
