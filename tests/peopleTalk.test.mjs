// tests/peopleTalk.test.mjs — S71: what people say (visitor / knock line picked from a pool by
// real weather, season and memory). Pure reads only — never changes a choice, a schedule or the save.
import test from 'node:test';
import assert from 'node:assert/strict';
import { peopleTalk, peopleContext } from '../src/originStory.js';
import { setLang, tIn, hasKey } from '../src/i18n.js';
setLang('th');

const dayClock = (day) => (day - 1) * 1440 + 360;
const baseState = (over = {}) => ({
  status: 'playing',
  clockMin: dayClock(5) + 600,
  weather: { current: 'SUNNY', main: 'SUNNY' },
  energy: { inverter: { blackout: false }, relays: { LIGHTS: { on: false } } },
  visitors: { met: {}, refused: {}, trust: {} },
  home: { log: [] },
  ...over,
});
const visitorEv = (over = {}) => ({ visitorId: 'mae', day: 5, startClock: dayClock(5) + 600, ...over });
const knockEv = (over = {}) => ({ kind: 'knock', variant: 'thief', day: 5, startClock: dayClock(5) + 60, ...over });

const VIS_MEM = ['first', 'back', 'refused'];
const KNOCK_MEM = ['first', 'answered', 'ignored'];
const GROUPS = ['rain', 'wet', 'heat', 'calm'];

test('S71 i18n: every talk pool entry exists in TH and EN and the two languages differ', () => {
  assert.ok(hasKey('talk.label'));
  for (const who of ['visitor', 'knock']) {
    for (const ctx of GROUPS) {
      for (const mem of who === 'visitor' ? VIS_MEM : KNOCK_MEM) {
        for (const line of ['a', 'b']) {
          const key = `talk.${who}.${ctx}.${mem}.${line}`;
          assert.ok(hasKey(key), `missing key ${key}`);
          const th = tIn('th', key, { n: 2, a: 1, i: 1 });
          const en = tIn('en', key, { n: 2, a: 1, i: 1 });
          assert.ok(th.trim().length > 8, `${key} TH empty`);
          assert.ok(en.trim().length > 8, `${key} EN empty`);
          assert.notEqual(th, en, `${key} TH === EN`);
          assert.ok(!/\{[a-z]\}/.test(th) && !/\{[a-z]\}/.test(en), `${key} leaves an unfilled param`);
        }
      }
    }
  }
});

test('S71 peopleContext: rain/storm wins, then the season of the day maps to wet / heat / calm', () => {
  assert.equal(peopleContext(baseState({ weather: { current: 'SUNNY' } })).group, 'calm', 'day 5 early_dry = calm');
  assert.equal(peopleContext(baseState({ clockMin: dayClock(20) + 600 })).group, 'heat', 'day 20 dry_heat = heat');
  assert.equal(peopleContext(baseState({ clockMin: dayClock(35) + 600 })).group, 'wet', 'day 35 monsoon = wet');
  assert.equal(peopleContext(baseState({ clockMin: dayClock(55) + 600 })).group, 'wet', 'day 55 storm_season = wet');
  assert.equal(peopleContext(baseState({ clockMin: dayClock(70) + 600 })).group, 'heat', 'day 70 heat_wave = heat');
  assert.equal(peopleContext(baseState({ clockMin: dayClock(85) + 600 })).group, 'wet', 'day 85 late_monsoon = wet');
  const rain = peopleContext(baseState({ clockMin: dayClock(70) + 600, weather: { current: 'HEAVY_RAIN' } }));
  const storm = peopleContext(baseState({ clockMin: dayClock(70) + 600, weather: { current: 'STORM' } }));
  assert.equal(rain.group, 'rain', 'rain beats the heat season');
  assert.equal(storm.group, 'rain', 'storm counts as rain');
  assert.equal(rain.weather, 'rain');
  assert.equal(storm.weather, 'storm');
  assert.equal(rain.season, 'heat_wave', 'the real season is still reported');
  assert.equal(peopleContext(baseState({ clockMin: dayClock(5) + 600, weather: { current: 'CLOUDY' } })).group, 'calm');
  const bad = peopleContext({});
  assert.equal(bad.group, 'calm');
  assert.equal(bad.season, 'early_dry');
});

test('S71 peopleTalk: the visitor line follows memory (first / back / refused) and carries the real counts', () => {
  const first = peopleTalk(baseState(), 'visitor', visitorEv({ visitorId: 'tao' }));
  assert.equal(first.memory, 'first');
  assert.ok(first.key.startsWith('talk.visitor.calm.first.'), first.key);
  assert.equal(first.params.n, 0);

  const back = peopleTalk(baseState({ visitors: { met: { mae: 2 }, refused: {}, trust: { mae: 2 } } }), 'visitor', visitorEv());
  assert.equal(back.memory, 'back');
  assert.equal(back.params.n, 2);
  assert.equal(back.params.t, 2);
  const backText = tIn('th', back.key, back.params);
  assert.ok(backText.includes('2'), 'back line names the real visit count');

  const refused = peopleTalk(baseState({ visitors: { met: {}, refused: { mae: 1 }, trust: {} } }), 'visitor', visitorEv());
  assert.equal(refused.memory, 'refused');
  assert.equal(refused.params.r, 1);

  const mixed = peopleTalk(baseState({ visitors: { met: { mae: 1 }, refused: { mae: 1 }, trust: { mae: 1 } } }), 'visitor', visitorEv());
  assert.equal(mixed.memory, 'refused', 'a past refusal shows the hesitant line');
  assert.notEqual(mixed.key, back.key);

  const rainy = peopleTalk(baseState({ weather: { current: 'HEAVY_RAIN' } }), 'visitor', visitorEv());
  assert.equal(rainy.ctx, 'rain');
  assert.ok(rainy.key.startsWith('talk.visitor.rain.'));
  assert.equal(rainy.weather, 'rain');
});

test('S71 peopleTalk: the knock line follows the knock log (first / answered / ignored) and never names the variant', () => {
  const first = peopleTalk(baseState(), 'knock', knockEv());
  assert.equal(first.memory, 'first');
  assert.ok(first.key.startsWith('talk.knock.calm.first.'), first.key);

  const answeredState = baseState({ home: { log: [{ kind: 'knock', choice: 'talk', variant: 'stranger' }] } });
  const answered = peopleTalk(answeredState, 'knock', knockEv());
  assert.equal(answered.memory, 'answered');
  assert.equal(answered.params.a, 1);
  assert.equal(answered.params.i, 0);

  const ignoredState = baseState({ home: { log: [{ kind: 'knock', choice: 'open', variant: 'neighbor' }, { kind: 'knock', choice: 'ignore', timeout: true, variant: 'thief' }] } });
  const ignored = peopleTalk(ignoredState, 'knock', knockEv());
  assert.equal(ignored.memory, 'ignored');
  assert.equal(ignored.params.i, 1);
  assert.equal(ignored.params.a, 1);

  const stormState = baseState({ weather: { current: 'STORM' }, home: { log: [{ kind: 'knock', choice: 'open' }] } });
  const storm = peopleTalk(stormState, 'knock', knockEv());
  assert.equal(storm.ctx, 'rain');
  assert.ok(storm.key.startsWith('talk.knock.rain.answered.'), storm.key);

  for (const r of [first, answered, ignored, storm]) {
    const blob = JSON.stringify(r);
    assert.ok(!/thief|neighbor|stranger|hostile|benign|variant|intent/i.test(blob), 'hidden variant / intent never leaks: ' + blob);
  }
});

test('S71 peopleTalk: deterministic per event start clock (stable across re-renders), pool varies across events', () => {
  const s = baseState();
  const ev = visitorEv();
  assert.deepEqual(peopleTalk(s, 'visitor', ev), peopleTalk(s, 'visitor', ev));
  assert.equal(peopleTalk(baseState({ clockMin: s.clockMin + 25 }), 'visitor', ev).key, peopleTalk(s, 'visitor', ev).key, 'live clock moving inside the event does not change the line');
  const seen = new Set();
  for (let k = 0; k < 40; k++) seen.add(peopleTalk(s, 'visitor', visitorEv({ startClock: dayClock(5) + 600 + k * 7 })).key);
  assert.ok(seen.size >= 2, 'the 2-line pool is actually used: ' + [...seen].join(','));
  const knockSeen = new Set();
  for (let k = 0; k < 40; k++) knockSeen.add(peopleTalk(s, 'knock', knockEv({ startClock: dayClock(5) + 30 + k * 5 })).key);
  assert.ok(knockSeen.size >= 2, 'knock pool varies too');
});

test('S71 peopleTalk: pure read (state untouched) and safe on bad input', () => {
  const s = baseState({ visitors: { met: { mae: 2 }, refused: {}, trust: { mae: 2 } }, home: { log: [{ kind: 'knock', choice: 'open' }] } });
  const before = JSON.parse(JSON.stringify(s));
  peopleTalk(s, 'visitor', visitorEv());
  peopleTalk(s, 'knock', knockEv());
  assert.deepEqual(s, before);
  assert.equal(peopleTalk(null, 'visitor', visitorEv()).key, null);
  assert.equal(peopleTalk(s, 'other', visitorEv()).key, null);
});
