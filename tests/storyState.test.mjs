// tests/storyState.test.mjs — P0 hybrid event/story state primitives.
// flags + evidenceLog + gateStyle: defaults, defensive hydration of legacy saves, pure helpers.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadSeed } from '../src/seed.js';
import { SAVE_VERSION, createInitialState, hydrateState } from '../src/state.js';
import {
  MAX_FLAGS,
  MAX_EVIDENCE,
  GATE_POSTURES,
  GATE_TONES,
  EVIDENCE_KINDS,
  defaultGateStyle,
  defaultStoryState,
  normalizeFlagKey,
  sanitizeFlagValue,
  getFlag,
  setFlag,
  unsetFlag,
  hasFlag,
  flagCount,
  bumpFlag,
  addEvidence,
  evidenceOf,
  hasEvidence,
  getEvidence,
  gateTone,
  gateStyleOf,
  recordGateChoice,
  hydrateStory,
} from '../src/storyState.js';

const seed = await loadSeed();

test('P0 defaults: idle story shape with flags {}, empty evidenceLog and a neutral gateStyle', () => {
  assert.deepEqual(defaultStoryState(), {
    flags: {},
    evidenceLog: [],
    gateStyle: { counts: { open: 0, guarded: 0, closed: 0 }, tone: 'neutral' },
  });
  assert.deepEqual(defaultGateStyle(), { counts: { open: 0, guarded: 0, closed: 0 }, tone: 'neutral' });
  assert.deepEqual([...GATE_POSTURES], ['open', 'guarded', 'closed']);
  assert.deepEqual([...GATE_TONES], ['neutral', 'open', 'guarded', 'closed', 'balanced']);
  assert.deepEqual([...EVIDENCE_KINDS], ['clue', 'testimony', 'artifact', 'photo', 'log']);
  // fresh objects every call (no shared references)
  const a = defaultStoryState();
  const b = defaultStoryState();
  a.flags.x = true;
  a.evidenceLog.push({ id: 'e' });
  a.gateStyle.counts.open = 3;
  assert.deepEqual(b, defaultStoryState());
  // every returned object is JSON-serialisable (nothing exotic stored)
  assert.equal(JSON.stringify(defaultStoryState()), JSON.stringify(b));
});

test('P0 flags: set/get/has/flagCount/bump/unset with sanitising and lazy story creation', () => {
  const st = { clockMin: 360 };
  assert.equal(getFlag(st, 'met_neighbor'), undefined);
  assert.equal(getFlag(st, 'met_neighbor', 'fallback'), 'fallback');
  assert.equal(hasFlag(st, 'met_neighbor'), false);
  assert.ok(!st.story, 'read-only helpers must not create state.story');

  assert.equal(setFlag(st, 'met_neighbor', true), true);
  assert.equal(hasFlag(st, 'met_neighbor'), true);
  assert.equal(getFlag(st, 'met_neighbor'), true);
  assert.equal(st.story.flags.met_neighbor, true);

  // numbers / strings are kept, strings are trimmed + capped
  assert.equal(setFlag(st, 'gate_visits', 3), 3);
  assert.equal(flagCount(st, 'gate_visits'), 3);
  assert.equal(flagCount(st, 'missing_counter'), 0);
  assert.equal(setFlag(st, 'last_signal', '  radio  '), 'radio');
  assert.equal(getFlag(st, 'last_signal'), 'radio');
  assert.equal(hasFlag(st, 'gate_visits'), false, 'hasFlag is strict boolean true');

  // bumpFlag: missing counter starts at 0, rounds to 3 decimals
  assert.equal(bumpFlag(st, 'knocks_answered'), 1);
  assert.equal(bumpFlag(st, 'knocks_answered', 2), 3);
  assert.equal(bumpFlag(st, 'ratio', 0.1), 0.1);
  assert.equal(bumpFlag(st, 'ratio', 0.2), 0.3);
  assert.equal(bumpFlag(st, 'gate_visits', -1), 2);
  assert.equal(bumpFlag(st, 'nope', NaN), undefined);

  // invalid keys / values are refused (state unchanged)
  for (const bad of ['', 'Upper', '1abc', 'has space', 'a-b', 'a.b', null, undefined, 42, 'x'.repeat(65)]) {
    assert.equal(setFlag(st, bad, true), undefined, `bad key ${String(bad)}`);
  }
  for (const bad of [NaN, Infinity, -Infinity, {}, [], null, undefined, '   ', Symbol('x')]) {
    if (bad === null || bad === undefined) continue; // handled as delete below
    assert.equal(setFlag(st, 'bad_value', bad), undefined);
  }
  assert.equal(normalizeFlagKey('  ok_key_2  '), 'ok_key_2');
  assert.equal(normalizeFlagKey('x'.repeat(64)), 'x'.repeat(64));
  assert.equal(normalizeFlagKey('x'.repeat(65)), null);
  assert.equal(sanitizeFlagValue('  '), undefined);
  assert.equal(sanitizeFlagValue('y'.repeat(100)).length, 48);
  assert.equal(getFlag(st, 'ok_key_2'), undefined);

  // undefined / null delete an existing flag; unsetFlag reports whether it removed one
  assert.equal(setFlag(st, 'temp_flag', true), true);
  assert.equal(setFlag(st, 'temp_flag', undefined), undefined);
  assert.equal(getFlag(st, 'temp_flag'), undefined, 'setFlag(undefined) removes');
  assert.equal(setFlag(st, 'temp_flag', true), true);
  assert.equal(setFlag(st, 'temp_flag', null), undefined);
  assert.equal(hasFlag(st, 'temp_flag'), false, 'setFlag(null) removes');
  assert.equal(unsetFlag(st, 'never_set'), false);
  assert.equal(unsetFlag(st, 'temp_flag'), false);
  assert.equal(setFlag(st, 'temp_flag', false), false);
  assert.equal(unsetFlag(st, 'temp_flag'), true);
  assert.equal(Object.prototype.hasOwnProperty.call(st.story.flags, 'temp_flag'), false);
});

test('P0 flags: count cap refuses new keys but still updates existing ones', () => {
  const st = { story: defaultStoryState() };
  for (let i = 0; i < MAX_FLAGS; i++) assert.equal(setFlag(st, `flag_${i}`, true), true);
  assert.equal(Object.keys(st.story.flags).length, MAX_FLAGS);
  assert.equal(setFlag(st, 'one_too_many', true), undefined);
  assert.equal(Object.keys(st.story.flags).length, MAX_FLAGS);
  // existing keys remain writable
  assert.equal(setFlag(st, 'flag_0', 7), 7);
  assert.equal(bumpFlag(st, 'flag_0', 1), 8);
});

test('P0 evidenceLog: addEvidence validates, dedupes, derives day, rolls off oldest, queries', () => {
  const st = { clockMin: 2 * 1440 + 615 }; // Day 3 10:15
  assert.deepEqual(evidenceOf(st), [], 'missing story yields an empty list without creating it');
  assert.equal(hasEvidence(st, 'clue:visitor:1'), false);
  assert.equal(getEvidence(st, 'clue:visitor:1'), null);

  const e1 = addEvidence(st, { id: 'clue:visitor:1', kind: 'clue', source: 'visitor', key: 'story.evidence.visitor_clue', params: { n: 1, honest: true, note: ' scout ' } });
  assert.deepEqual(e1, {
    id: 'clue:visitor:1',
    kind: 'clue',
    source: 'visitor',
    key: 'story.evidence.visitor_clue',
    clock: 2 * 1440 + 615,
    day: 3,
    params: { n: 1, honest: true, note: 'scout' },
  });
  assert.equal(hasEvidence(st, 'clue:visitor:1'), true);
  assert.equal(getEvidence(st, 'clue:visitor:1'), e1);
  assert.equal(addEvidence(st, { id: 'clue:visitor:1', kind: 'clue' }), null, 'duplicate id ignored');
  assert.equal(evidenceOf(st).length, 1);

  // defaults + explicit clock; kind falls back to log; bad params are dropped
  const e2 = addEvidence(st, { id: 'log-1', clock: 1440, kind: 'weird', source: '  ', key: 42, params: { BAD: 1, ok: '', deep: { a: 1 } } });
  assert.deepEqual(e2, { id: 'log-1', kind: 'log', source: 'story', key: '', clock: 1440, day: 2 });
  assert.equal('params' in e2, false);
  // param sanitation: max 8 valid keys kept, invalid keys/values skipped
  const many = {};
  for (let i = 0; i < 12; i++) many[`p_${i}`] = i;
  many.Bad = 1;
  const e3 = addEvidence(st, { id: 'x-2', params: many, clock: -5 });
  assert.equal(Object.keys(e3.params).length, 8);
  assert.equal(e3.clock, 2 * 1440 + 615, 'negative clock falls back to state.clockMin');
  assert.equal(e3.day, 3);

  // invalid entries return null and do not touch the log
  const before = evidenceOf(st).length;
  for (const bad of [null, undefined, 'str', [], {}, { id: '' }, { id: 'has space' }, { id: 'x'.repeat(65) }, { id: 'ok', kind: 'x', clock: NaN }]) {
    if (bad && bad.id === 'ok') continue; // valid shape separate check below
    assert.equal(addEvidence(st, bad), null, `bad evidence ${JSON.stringify(bad)}`);
  }
  assert.equal(evidenceOf(st).length, before);
  assert.equal(addEvidence(null, { id: 'no-state' }), null);

  // cap: oldest entries roll off, order kept oldest -> newest
  const st2 = { clockMin: 0 };
  for (let i = 0; i < MAX_EVIDENCE + 5; i++) addEvidence(st2, { id: `ev-${i}`, clock: i });
  assert.equal(evidenceOf(st2).length, MAX_EVIDENCE);
  assert.equal(hasEvidence(st2, 'ev-0'), false);
  assert.equal(hasEvidence(st2, 'ev-4'), false);
  assert.equal(hasEvidence(st2, 'ev-5'), true);
  assert.equal(evidenceOf(st2)[0].id, 'ev-5');
  assert.equal(evidenceOf(st2)[MAX_EVIDENCE - 1].id, `ev-${MAX_EVIDENCE + 4}`);
});

test('P0 gateStyle: recordGateChoice increments counts and derives the tone deterministically', () => {
  // pure tone table
  assert.equal(gateTone(null), 'neutral');
  assert.equal(gateTone({ open: 0, guarded: 0, closed: 0 }), 'neutral');
  assert.equal(gateTone({ open: 3, guarded: 0, closed: 0 }), 'open');
  assert.equal(gateTone({ open: 0, guarded: 3, closed: 0 }), 'guarded');
  assert.equal(gateTone({ open: 0, guarded: 0, closed: 3 }), 'closed');
  assert.equal(gateTone({ open: 2, guarded: 1, closed: 0 }), 'open');
  assert.equal(gateTone({ open: 1, guarded: 2, closed: 0 }), 'guarded');
  assert.equal(gateTone({ open: 0, guarded: 1, closed: 2 }), 'closed');
  assert.equal(gateTone({ open: 1, guarded: 0, closed: 1 }), 'balanced');
  assert.equal(gateTone({ open: 2, guarded: 1, closed: 2 }), 'balanced');
  assert.equal(gateTone({ open: 2, guarded: 1, closed: 1 }), 'open');
  assert.equal(gateTone({ open: 1, guarded: 1, closed: 1 }), 'guarded', 'cautious wins ties');
  assert.equal(gateTone({ open: 2, guarded: 2, closed: 0 }), 'guarded');
  assert.equal(gateTone({ open: 2, guarded: 2, closed: 1 }), 'guarded', 'cautious tie with the top posture');
  assert.equal(gateTone({ open: 4, guarded: 3, closed: 2 }), 'open');

  const st = { clockMin: 360 };
  assert.deepEqual(gateStyleOf(st), defaultGateStyle());
  assert.ok(!st.story, 'gateStyleOf does not create state.story');
  assert.equal(recordGateChoice(st, 'bogus'), null);
  assert.equal(recordGateChoice(st, 'open'), 'open'); // 1/0/0
  assert.deepEqual(gateStyleOf(st), { counts: { open: 1, guarded: 0, closed: 0 }, tone: 'open' });
  assert.equal(recordGateChoice(st, 'closed'), 'balanced'); // 1/0/1
  assert.equal(recordGateChoice(st, 'closed'), 'closed'); // 1/0/2
  assert.equal(recordGateChoice(st, 'guarded'), 'closed'); // 1/1/2 (guarded not top yet)
  assert.equal(recordGateChoice(st, 'guarded', 2), 'guarded'); // 1/3/2
  assert.equal(recordGateChoice(st, 'open', 3), 'open'); // 4/3/2
  assert.equal(recordGateChoice(st, 'open', 0), 'open'); // count 0 clamps to 1 -> 5/3/2
  assert.deepEqual(st.story.gateStyle, { counts: { open: 5, guarded: 3, closed: 2 }, tone: 'open' });
  assert.equal(recordGateChoice(null, 'open'), null);
  // tone is always recomputed from counts (never trusted from input)
  st.story.gateStyle.tone = 'closed';
  assert.equal(gateStyleOf(st).tone, 'open');
});

test('P0 hydrateStory: legacy saves get idle defaults; corrupt or tampered input is repaired', () => {
  assert.deepEqual(hydrateStory(undefined), defaultStoryState());
  assert.deepEqual(hydrateStory(null), defaultStoryState());
  assert.deepEqual(hydrateStory('nope'), defaultStoryState());
  assert.deepEqual(hydrateStory([]), defaultStoryState());

  const messy = {
    flags: {
      ok: true,
      count: 4,
      label: '  text  ',
      BadKey: true,
      'a-b': 1,
      badval: NaN,
      obj: { x: 1 },
      empty: '   ',
      long: 'z'.repeat(100),
    },
    evidenceLog: [
      { id: 'keep-1', kind: 'clue', source: 'visitor', key: 'k', clock: 1500, day: 99, params: { n: 1, Bad: 2, s: 'x', b: false } },
      { id: 'keep-1', kind: 'photo', clock: 10 },
      { id: 'bad id', clock: 1 },
      null,
      { id: 'keep-2', kind: 'unknown', clock: -1, source: 123 },
      'str',
      { id: 'keep-3', clock: 5.9, day: 1 },
    ],
    gateStyle: { counts: { open: 4, guarded: -2, closed: '3' }, tone: 'lies' },
  };
  const out = hydrateStory(messy);
  assert.deepEqual(out.flags, { ok: true, count: 4, label: 'text', long: 'z'.repeat(48) });
  assert.deepEqual(out.evidenceLog, [
    { id: 'keep-1', kind: 'clue', source: 'visitor', key: 'k', clock: 1500, day: 2, params: { n: 1, s: 'x', b: false } },
    { id: 'keep-2', kind: 'log', source: 'story', key: '', clock: 0, day: 1 },
    { id: 'keep-3', kind: 'log', source: 'story', key: '', clock: 5, day: 1 },
  ]);
  assert.deepEqual(out.gateStyle, { counts: { open: 4, guarded: 0, closed: 3 }, tone: 'open' });

  // caps on hydrate: flags and evidence log stay bounded, newest evidence kept
  const bigFlags = {};
  for (let i = 0; i < MAX_FLAGS + 20; i++) bigFlags[`f_${i}`] = i;
  const bigLog = [];
  for (let i = 0; i < MAX_EVIDENCE + 10; i++) bigLog.push({ id: `h-${i}`, clock: i });
  const big = hydrateStory({ flags: bigFlags, evidenceLog: bigLog, gateStyle: 'oops' });
  assert.equal(Object.keys(big.flags).length, MAX_FLAGS);
  assert.equal(big.flags.f_0, 0);
  assert.equal(big.flags[`f_${MAX_FLAGS}`], undefined);
  assert.equal(big.evidenceLog.length, MAX_EVIDENCE);
  assert.equal(big.evidenceLog[0].id, 'h-10');
  assert.equal(big.evidenceLog[MAX_EVIDENCE - 1].id, `h-${MAX_EVIDENCE + 9}`);
  assert.deepEqual(big.gateStyle, defaultGateStyle());
  // legacy flat counts object (no .counts wrapper) still hydrates
  assert.deepEqual(hydrateStory({ gateStyle: { open: 1, guarded: 0, closed: 1 } }).gateStyle, {
    counts: { open: 1, guarded: 0, closed: 1 },
    tone: 'balanced',
  });
});

test('P0 state integration: createInitialState / hydrateState keep story optional and SAVE_VERSION at 1', () => {
  assert.equal(SAVE_VERSION, 1);
  const st = createInitialState(seed, { seedInt: 4242 });
  assert.deepEqual(st.story, defaultStoryState());

  // round trip preserves flags, evidence and gate profile
  setFlag(st, 'met_neighbor', true);
  bumpFlag(st, 'knocks', 2);
  addEvidence(st, { id: 'clue:1', kind: 'clue', source: 'gate', key: 'story.evidence.demo' });
  recordGateChoice(st, 'guarded');
  const clone = hydrateState(JSON.parse(JSON.stringify(st)), seed);
  assert.deepEqual(clone.story, st.story);
  assert.equal(clone.meta.saveVersion, 1);

  // legacy save without story (and with a corrupt one) hydrates to defaults and still simulates
  const legacy = JSON.parse(JSON.stringify(st));
  delete legacy.story;
  assert.equal('story' in legacy, false);
  const repaired = hydrateState(legacy, seed);
  assert.deepEqual(repaired.story, defaultStoryState());
  assert.equal(legacy.story.evidenceLog.length, 0, 'hydrateState filled the optional field in place');

  const corrupt = JSON.parse(JSON.stringify(st));
  corrupt.story = { flags: 'nope', evidenceLog: 7, gateStyle: { counts: { open: 'x' }, tone: 'open' } };
  const fixed = hydrateState(corrupt, seed);
  assert.deepEqual(fixed.story, { flags: {}, evidenceLog: [], gateStyle: { counts: { open: 0, guarded: 0, closed: 0 }, tone: 'neutral' } });

  // the module stays pure: no DOM / browser globals / imports beyond util
  const src = readFileSync(new URL('../src/storyState.js', import.meta.url), 'utf8');
  assert.ok(/export function defaultStoryState\(/.test(src));
  assert.ok(/export function hydrateStory\(/.test(src));
  assert.ok(!/\bdocument\b|\bwindow\b|localStorage|requestAnimationFrame/.test(src));
});
