// tests/routine.test.mjs — S59b: OUTPOST LIFE routine scenes (WAKE / SHOWER / KITCHEN / GARDEN / NIGHT)
// + the daily rhythm invite (morning 06–09, night 22–23).
// Covers: hour → scene pick, weather/blackout variants, beat scripts (5 beats each, i18n keys TH/EN,
// real AudioEngine cues), NIGHT recap params, determinism + no state mutation, purity (no DOM/timers),
// sceneLayer routine API, main.js invite logic (never auto-opens, pauses while open, keys), markup/CSS/
// SW/package wiring, SAVE_VERSION unchanged.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LIFE_VERSION,
  LIFE_HOLD_MS,
  LIFE_RECAP_HOLD_MS,
  LIFE_SCENE_IDS,
  routineForHour,
  lifeWeatherKey,
  routineVars,
  daySummary,
  nightSummary,
  yesterdaySummary,
  tomorrowSummary,
  buildRoutine,
} from '../src/scenes/life.js';
import { loadSeed } from '../src/seed.js';
import { SAVE_VERSION, createInitialState } from '../src/state.js';
import { hasKey, setLang, tIn, t } from '../src/i18n.js';
import {
  LIFE_EFFECT_VERSION,
  SENSES_STRESS_RELIEF,
  ROUTINE_STRESS_RELIEF,
  WAKE_CLOCK_TARGET_MIN,
  effectDay,
  effectHour,
  defaultLifeState,
  hydrateLife,
  reliefAmount,
  reliefClaimed,
  applySceneRelief,
  sceneClockTarget,
} from '../src/scenes/effects.js';
import { hydrateState } from '../src/state.js';

const seed = await loadSeed();
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const THAI = new RegExp('[\\u0E00-\\u0E7F]');

function mkState({ hour = 7, weather = 'SUNNY', blackout = false, day = 1 } = {}) {
  return {
    clockMin: (day - 1) * 1440 + hour * 60 + 10,
    weather: { current: weather },
    energy: { inverter: { blackout } },
    meta: { worldSeed: 12345 },
  };
}

test('routine: hour → scene pick (WAKE 05–09, SHOWER 10–14, GARDEN 15–17, KITCHEN 18–21, NIGHT 22–04)', () => {
  assert.equal(LIFE_VERSION, 1);
  assert.deepEqual([...LIFE_SCENE_IDS], ['WAKE', 'SHOWER', 'KITCHEN', 'GARDEN', 'NIGHT']);
  for (const h of [5, 6, 7, 8, 9]) assert.equal(routineForHour(h), 'WAKE', `hour ${h}`);
  for (const h of [10, 11, 12, 13, 14]) assert.equal(routineForHour(h), 'SHOWER', `hour ${h}`);
  for (const h of [15, 16, 17]) assert.equal(routineForHour(h), 'GARDEN', `hour ${h}`);
  for (const h of [18, 19, 20, 21]) assert.equal(routineForHour(h), 'KITCHEN', `hour ${h}`);
  for (const h of [22, 23, 0, 1, 2, 3, 4, 24]) assert.equal(routineForHour(h), 'NIGHT', `hour ${h}`);
});

test('routine: weather bucket + vars follow the real state', () => {
  assert.equal(lifeWeatherKey(mkState({ weather: 'SUNNY' })), 'sunny');
  assert.equal(lifeWeatherKey(mkState({ weather: 'CLOUDY' })), 'cloudy');
  assert.equal(lifeWeatherKey(mkState({ weather: 'HEAVY_RAIN' })), 'rain');
  assert.equal(lifeWeatherKey(mkState({ weather: 'STORM' })), 'storm');
  assert.equal(lifeWeatherKey(null), 'sunny');
  const v = routineVars(mkState({ hour: 7, day: 12, weather: 'STORM', blackout: true }));
  assert.equal(v.hour, 7);
  assert.equal(v.day, 12);
  assert.equal(v.left, 79);
  assert.equal(v.weather, 'storm');
  assert.equal(v.weatherKey, 'scene.life.wx.storm');
  assert.equal(v.blackout, true);
  assert.equal(routineVars(mkState({ day: 95 })).left, 0, 'left never goes negative');
  assert.equal(routineVars(null).day, 1);
});

test('routine: every scene builds 5 beats; all keys exist TH + EN; all cues exist in audio.js; recap is NIGHT beat 5', () => {
  const audioSrc = read('../src/audio.js');
  const weathers = ['SUNNY', 'CLOUDY', 'HEAVY_RAIN', 'STORM'];
  let checked = 0;
  for (const id of LIFE_SCENE_IDS) {
    for (const weather of weathers) {
      for (const blackout of [false, true]) {
        const st = mkState({ hour: 12, weather, blackout });
        const before = JSON.stringify(st);
        const plan = buildRoutine(st, { id });
        assert.equal(JSON.stringify(st), before, 'state is not mutated');
        assert.deepEqual(buildRoutine(st, { id }), plan, 'deterministic');
        assert.equal(plan.id, id);
        assert.equal(plan.weather, lifeWeatherKey(st));
        assert.equal(plan.blackout, blackout);
        assert.equal(plan.beats.length, 5, `${id} has 5 beats`);
        assert.equal(new Set(plan.beats.map((b) => b.id)).size, 5, 'beat ids are unique');
        for (const b of plan.beats) {
          assert.equal(hasKey(b.key), true, `${b.key} exists`);
          assert.ok(b.holdMs >= 100);
          for (const cue of b.cues) assert.ok(audioSrc.includes(cue), `${id}/${b.id}: cue ${cue} exists in audio.js`);
          for (const lang of ['th', 'en']) {
            setLang(lang);
            const txt = tIn(lang, b.key);
            assert.ok(txt.length > 0 && !txt.includes(b.key), `${b.key} has ${lang} text`);
          }
          setLang('th');
        }
        const last = plan.beats[4];
        assert.equal(!!last.recap, id === 'NIGHT');
        if (id === 'NIGHT') {
          assert.equal(last.key, 'scene.life.night.recap');
          assert.equal(last.holdMs, LIFE_RECAP_HOLD_MS);
          assert.deepEqual(last.params, { day: 1, left: 90, weatherKey: 'scene.life.wx.' + lifeWeatherKey(st) });
          assert.ok(last.cues.length === 0);
        }
        checked += 1;
      }
    }
  }
  assert.equal(checked, LIFE_SCENE_IDS.length * weathers.length * 2);
});

test('routine: content follows weather + power (so the same scene differs day to day)', () => {
  assert.notEqual(buildRoutine(mkState({ weather: 'SUNNY' }), { id: 'WAKE' }).beats[2].key, buildRoutine(mkState({ weather: 'HEAVY_RAIN' }), { id: 'WAKE' }).beats[2].key);
  assert.equal(buildRoutine(mkState({ weather: 'CLOUDY' }), { id: 'WAKE' }).beats[2].key, 'scene.life.wake.b3cloud');
  assert.equal(buildRoutine(mkState({ weather: 'STORM' }), { id: 'GARDEN' }).beats[1].cues[0], 'rainStorm');
  assert.equal(buildRoutine(mkState({ weather: 'STORM' }), { id: 'GARDEN' }).beats[1].key, 'scene.life.garden.b2rain');
  assert.equal(buildRoutine(mkState({ weather: 'SUNNY', blackout: true }), { id: 'WAKE' }).beats[4].key, 'scene.life.wake.b5dark');
  assert.equal(buildRoutine(mkState({ weather: 'SUNNY', blackout: false }), { id: 'WAKE' }).beats[4].key, 'scene.life.wake.b5ok');
  assert.equal(buildRoutine(mkState({ blackout: true }), { id: 'NIGHT' }).beats[2].key, 'scene.life.night.b3dark');
  // Default scene id comes from the hour; invalid ids fall back to the hour too; hold override is clamped.
  assert.equal(buildRoutine(mkState({ hour: 7 })).id, 'WAKE');
  assert.equal(buildRoutine(mkState({ hour: 23 })).id, 'NIGHT');
  assert.equal(buildRoutine(mkState({ hour: 23 }), { id: 'NOPE' }).id, 'NIGHT');
  const fast = buildRoutine(mkState({ hour: 7 }), { id: 'WAKE', holdMs: 300 });
  assert.ok(fast.beats.every((b) => b.holdMs === 300), 'QA hold override applies to every beat');
  assert.equal(buildRoutine(mkState({ hour: 7 }), { holdMs: 5 }).beats[0].holdMs, LIFE_HOLD_MS, 'tiny hold override is ignored');
  assert.equal(buildRoutine(mkState({ hour: 7 })).beats[0].holdMs, LIFE_HOLD_MS);
});

test('routine: full initial state works and the day/left math holds on day 90', () => {
  const state = createInitialState(seed);
  const snap = JSON.stringify(state);
  const plan = buildRoutine(state);
  assert.equal(JSON.stringify(state), snap, 'state is not mutated');
  assert.equal(plan.beats.length, 5);
  const day90 = { ...mkState({ hour: 23 }), clockMin: 89 * 1440 + 22 * 60 };
  const n = buildRoutine(day90, { id: 'NIGHT' });
  assert.equal(n.day, 90);
  assert.deepEqual(n.beats[4].params.left, 1);
  setLang('en');
  assert.equal(t('scene.life.night.recap', { day: 90, weather: t('scene.life.wx.sunny'), left: 1 }), 'Day 90 · Sunny · 1 days to go');
  setLang('th');
  assert.equal(t('scene.life.night.recap', { day: 90, weather: t('scene.life.wx.sunny'), left: 1 }), 'วันที่ 90 · แดดออก · เหลืออีก 1 วัน');
});

test('routine: module is pure / Node-safe (no DOM, no timers, only the pure weather schedule, no Thai outside comments)', () => {
  const src = read('../src/scenes/life.js');
  assert.equal(/\bdocument\b/.test(src), false, 'no document access');
  assert.equal(/\bwindow\b/.test(src), false, 'no window access');
  assert.equal(/setTimeout|setInterval/.test(src), false, 'no timers');
  assert.deepEqual([...src.matchAll(/^import .*$/gm)].map((m) => m[0].replace(/\r$/, '')), ["import { rainSpellAt } from '../weather.js';"], 'S62: only the pure rain-arc helper is imported');
  assert.equal(THAI.test(src.replace(/\/\/.*$/gm, '')), false, 'no hard-coded Thai strings (text comes from i18n)');
});

test('S59b wiring: sceneLayer routine mode, index.html invite + slots, CSS, SW, package, LIFE button', () => {
  const sl = read('../src/ui/sceneLayer.js');
  for (const re of [
    /import \{ buildRoutine \} from '\.\.\/scenes\/life\.js';/,
    /function renderBeat\(\)/,
    /function showBeat\(\)/,
    /function advanceBeat\(\)/,
    /function openRoutine\(state, sceneId, opts = \{\}\)/,
    /data-action="routine-next" data-b="routineNext"/,
    /data-b="beatText"/,
    /isRoutine: \(\) => mode === 'routine'/,
    /routinePlan: \(\) => routine/,
    /nextBeat: advanceBeat/,
  ]) {
    assert.match(sl, re, `sceneLayer has ${re}`);
  }
  assert.equal(THAI.test(sl.replace(/\/\/.*$/gm, '')), false, 'no hard-coded Thai in sceneLayer');

  const html = read('../index.html');
  for (const b of ['ritual', 'ritualKicker', 'ritualTitle', 'ritualOpen', 'ritualDismiss']) {
    assert.ok(html.includes(`data-b="${b}"`), `index.html ritual slot ${b}`);
  }
  assert.match(html, /<aside id="ritual" class="ritual hidden" data-b="ritual"/);
  assert.match(html, /data-action="ritual-dismiss" data-kind="wake" data-b="ritualDismiss"/);
  assert.match(html, /data-action="open-routine" data-kind="wake" data-b="ritualOpen"/);

  const css = read('../styles/scenes.css');
  assert.match(css, /\.ritual \{[\s\S]{0,200}z-index: 130;/);
  assert.match(css, /\.ritual\.hidden \{\s*display: none !important;\s*\}/);
  assert.match(css, /\.scene-beat-text \{/);
  assert.match(css, /\.scene-beat\.is-recap \.scene-beat-text \{/);
  assert.match(css, /html\[data-reduce-motion='on'\] \.ritual/);

  const life = read('../src/ui/lifeOps.js');
  assert.match(life, /data-action="open-routine" data-kind="auto" data-b="routineBtn">\$\{icon\('home'\)\}\$\{t\('life\.act\.routine'\)\}<\/button>/);

  const sw = read('../sw.js');
  assert.ok(sw.includes("'./src/scenes/life.js'"), 'SW PRECACHE lists src/scenes/life.js');
  const pkg = JSON.parse(read('../package.json'));
  assert.equal(pkg.scripts['qa:routine'], 'node scripts/qa/run-routine.mjs');

  for (const lang of ['th', 'en']) {
    setLang(lang);
    for (const k of ['life.act.routine', 'ritual.kicker', 'ritual.wake.title', 'ritual.wake.open', 'ritual.night.title', 'ritual.night.open', 'ritual.dismiss', 'scene.life.kicker', 'scene.life.desc', 'scene.life.next', 'scene.life.close', 'scene.life.wx.sunny', 'scene.life.wx.cloudy', 'scene.life.wx.rain', 'scene.life.wx.storm', 'scene.life.WAKE.title', 'scene.life.SHOWER.title', 'scene.life.KITCHEN.title', 'scene.life.GARDEN.title', 'scene.life.NIGHT.title']) {
      assert.equal(hasKey(k), true, `${k} exists`);
      assert.ok(tIn(lang, k).length > 0 && !tIn(lang, k).includes(k), `${k} has ${lang} text`);
    }
  }
  setLang('th');
});

test('S59b wiring: main.js invite logic (never auto-opens, pauses while open, keys, click cases, no state writes)', () => {
  const main = read('../src/main.js');
  assert.match(main, /import \{ routineForHour \} from '\.\/scenes\/life\.js';/);
  assert.match(main, /let ritualDismissed = \{ wake: 0, night: 0 \};/);
  assert.match(main, /  openRoutine\(kind\) \{[\s\S]{0,900}sceneLayer\.openRoutine\(state, id, \{ holdMs:/);
  assert.match(main, /const id = kind === 'wake' \? 'WAKE' : kind === 'night' \? 'NIGHT' : routineForHour\(hour\);/);
  assert.match(main, /  dismissRitual\(kind\) \{[\s\S]{0,200}markRitual\(kind === 'night' \? 'night' : 'wake'\);/);
  assert.match(main, /function syncRitual\(\) \{[\s\S]{0,900}if \(hour >= 6 && hour < 10 && ritualDismissed\.wake !== day\) want = 'wake';[\s\S]{0,200}else if \(hour >= 22 && ritualDismissed\.night !== day\) want = 'night';/);
  assert.match(main, /function syncRitual\(\) \{[\s\S]{0,700}!tutorialActive\(state\) &&\s*\n\s*!sceneLayer\.isOpen\(\)/);
  // The invite only paints the card; it never opens a scene or a modal by itself.
  const syncAt = main.indexOf('function syncRitual() {');
  let syncEnd = main.indexOf('\n}\r\n', syncAt);
  if (syncEnd < 0) syncEnd = main.indexOf('\n}\n', syncAt);
  const syncBody = main.slice(syncAt, syncEnd);
  assert.equal(/openRoutine\(|openSenses\(|openModal\(|sceneLayer\.open/.test(syncBody), false, 'syncRitual never opens anything');
  assert.equal(/state\.[a-zA-Z.\[\]]+\s*=[^=]/.test(syncBody), false, 'syncRitual never writes state');
  assert.match(main, /  syncRitual\(\); \/\/ S59b: morning \/ evening invite card \(invitation only, never auto-opens\)/);
  assert.match(main, /else if \(sceneLayer\.isRoutine\(\) && \(e\.key === ' ' \|\| e\.key === 'Enter'\)\) \{\s*\n\s*e\.preventDefault\(\);\s*\n\s*sceneLayer\.nextBeat\(\);/);
  assert.match(main, /case 'open-routine':[\s\S]{0,120}actions\.openRoutine\(el\.dataset\.kind \|\| 'auto'\);/);
  assert.match(main, /case 'ritual-dismiss':\s*\n\s*actions\.dismissRitual\(el\.dataset\.kind \|\| 'wake'\);/);
  assert.match(main, /case 'routine-next':\s*\n\s*sceneLayer\.nextBeat\(\);/);
  const openAt = main.indexOf('  openRoutine(kind) {');
  const openEnd = main.indexOf('  /** S59c: calm console toggle');
  const body = main.slice(openAt, openEnd);
  assert.equal(/state\.[a-zA-Z.\[\]]+\s*=[^=]/.test(body), false, 'openRoutine / dismissRitual never write state');
  assert.equal(/\bsaveNow\(|\bsaveState\(/.test(body), false, 'openRoutine / dismissRitual never save the run');
  assert.equal(SAVE_VERSION, 1);
});


test('effects: stress relief constants + once-per-game-day ledger (clamped at 0, no state drift)', () => {
  assert.equal(LIFE_EFFECT_VERSION, 1);
  assert.equal(SENSES_STRESS_RELIEF, 4);
  assert.deepEqual({ ...ROUTINE_STRESS_RELIEF }, { WAKE: 2, SHOWER: 1, KITCHEN: 1, GARDEN: 2, NIGHT: 2 });
  assert.equal(WAKE_CLOCK_TARGET_MIN, 420);
  assert.equal(reliefAmount('senses'), 4);
  assert.equal(reliefAmount('WAKE'), 2);
  assert.equal(reliefAmount('GARDEN'), 2);
  assert.equal(reliefAmount('SHOWER'), 1);
  assert.equal(reliefAmount('NOPE'), 0);
  assert.equal(effectDay(0), 1);
  assert.equal(effectDay(1439), 1);
  assert.equal(effectDay(1440), 2);
  assert.equal(effectHour(0), 0);
  assert.equal(effectHour(419), 6);
  assert.equal(effectHour(1439), 23);
  assert.deepEqual(defaultLifeState(), { relief: {} });

  const st = createInitialState(seed);
  assert.deepEqual(st.life, { relief: {} }, 'fresh run has an empty relief ledger');
  st.clockMin = 8 * 60 + 30; // Day 1 08:30
  st.operator.stress = 22;
  const r1 = applySceneRelief(st, 'senses');
  assert.equal(r1.ok, true);
  assert.equal(r1.applied, 4);
  assert.equal(st.operator.stress, 18);
  assert.equal(st.life.relief.senses, 1);
  assert.equal(reliefClaimed(st, 'senses'), true);
  const r2 = applySceneRelief(st, 'senses');
  assert.equal(r2.ok, false);
  assert.equal(r2.already, true);
  assert.equal(r2.applied, 0);
  assert.equal(st.operator.stress, 18, 'same scene does not pay twice on the same day');
  // A different scene still pays on the same day.
  const r3 = applySceneRelief(st, 'WAKE');
  assert.equal(r3.applied, 2);
  assert.equal(st.operator.stress, 16);
  // Next game day: SENSES pays again.
  st.clockMin = 1440 + 8 * 60;
  assert.equal(reliefClaimed(st, 'senses'), false);
  const r4 = applySceneRelief(st, 'senses');
  assert.equal(r4.applied, 4);
  assert.equal(st.operator.stress, 12);
  assert.equal(st.life.relief.senses, 2);
  // Clamped at 0: stress 1 → −4 gives 1 applied, stress 0.
  st.operator.stress = 1;
  st.clockMin += 1440;
  const r5 = applySceneRelief(st, 'GARDEN');
  assert.equal(r5.applied, 1);
  assert.equal(st.operator.stress, 0);
  // Only operator.stress and life.relief change.
  const before = { xp: st.operator.xp, hp: st.operator.hp, stamina: st.operator.stamina, clockMin: st.clockMin, food: JSON.stringify(st.food) };
  st.clockMin += 1440;
  applySceneRelief(st, 'senses');
  assert.equal(st.operator.xp, before.xp);
  assert.equal(st.operator.hp, before.hp);
  assert.equal(st.operator.stamina, before.stamina);
  assert.equal(st.clockMin, before.clockMin + 1440);
  assert.equal(JSON.stringify(st.food), before.food);
  // Unknown kind / missing operator are no-ops.
  assert.equal(applySceneRelief(st, 'NOPE').applied, 0);
  assert.equal(applySceneRelief(null, 'senses').applied, 0);
  assert.equal(SAVE_VERSION, 1);
});

test('effects: WAKE anchors the morning to 07:00 only between 05:00 and 06:59 (never rewinds)', () => {
  const mk = (clockMin) => ({ clockMin, weather: { current: 'SUNNY' }, energy: { inverter: { blackout: false } } });
  assert.equal(sceneClockTarget(mk(5 * 60 + 1), 'WAKE'), 420, '05:01 → 07:00 same day');
  assert.equal(sceneClockTarget(mk(6 * 60 + 59), 'WAKE'), 420, '06:59 → 07:00 same day');
  assert.equal(sceneClockTarget(mk(6 * 60), 'WAKE'), 420);
  assert.equal(sceneClockTarget(mk(6 * 60 + 30), 'SHOWER'), null, 'only WAKE moves the clock');
  assert.equal(sceneClockTarget(mk(6 * 60 + 30), 'NIGHT'), null);
  assert.equal(sceneClockTarget(mk(7 * 60), 'WAKE'), null, '07:00 or later stays put (no rewind)');
  assert.equal(sceneClockTarget(mk(10 * 60), 'WAKE'), null);
  assert.equal(sceneClockTarget(mk(4 * 60 + 50), 'WAKE'), null, 'before 05:00 is not a morning scene');
  assert.equal(sceneClockTarget(mk(2 * 1440 + 6 * 60 + 15), 'WAKE'), 2 * 1440 + 420, 'day 3 06:15 → day 3 07:00');
  assert.equal(sceneClockTarget(mk(23 * 60), 'WAKE'), null);
  assert.equal(sceneClockTarget(null, 'WAKE'), null);
  assert.equal(sceneClockTarget({ clockMin: NaN }, 'WAKE'), null);
});

test('effects: hydrateLife repairs the ledger and old saves hydrate with an empty one (SAVE_VERSION 1)', () => {
  assert.deepEqual(hydrateLife(undefined), { relief: {} });
  assert.deepEqual(hydrateLife(null), { relief: {} });
  assert.deepEqual(hydrateLife({ relief: null }), { relief: {} });
  assert.deepEqual(hydrateLife({ relief: [1, 2] }), { relief: {} });
  assert.deepEqual(hydrateLife({ relief: { senses: 3, WAKE: 'x', NIGHT: -2, BAD: NaN, __proto__x: 1, toolongtoolongtoolongtoolongkey: 2 } }), { relief: { senses: 3 } });
  const state = createInitialState(seed);
  const raw = JSON.parse(JSON.stringify(state));
  delete raw.life; // simulate a save written before Phase 3
  const hyd = hydrateState(raw, seed);
  assert.deepEqual(hyd.life, { relief: {} });
  assert.equal(hyd.meta.saveVersion, 1);
  raw.life = { relief: { senses: 5, WAKE: 4 } };
  const hyd2 = hydrateState(JSON.parse(JSON.stringify(raw)), seed);
  assert.deepEqual(hyd2.life, { relief: { senses: 5, WAKE: 4 } }, 'existing ledger survives a reload');
});

test('S59 Phase 3 wiring: sceneLayer onFinish, main outcome (relief + 07:00 via stepMinute), state ledger, i18n, SW, probe', () => {
  const sl = read('../src/ui/sceneLayer.js');
  assert.match(sl, /const onFinish = typeof deps\.onFinish === 'function' \? deps\.onFinish : \(\) => \{\};/);
  assert.match(sl, /let finished = false;/);
  assert.match(sl, /function finish\(\) \{\s*\n\s*clearTimers\(\);\s*\n\s*finished = true;/);
  assert.match(sl, /if \(beatIdx >= routine\.beats\.length - 1\) finished = true;/);
  assert.match(sl, /const info = finished \? \{ mode, id: routine \? routine\.id : 'senses' \} : null;/);
  assert.match(sl, /if \(info\) onFinish\(info\);/);
  assert.equal((sl.match(/finished = false;/g) || []).length >= 3, true, 'reset on open + close');

  const main = read('../src/main.js');
  assert.match(main, /import \{ applySceneRelief, sceneClockTarget \} from '\.\/scenes\/effects\.js';/);
  assert.match(main, /onFinish: \(info\) => applySceneOutcome\(info\),/);
  assert.match(main, /function applySceneOutcome\(info\) \{[\s\S]{0,700}applySceneRelief\(state, 'senses'\)/);
  assert.match(main, /const r = applySceneRelief\(state, info\.id\);/);
  assert.match(main, /if \(info\.id === 'WAKE'\) \{\s*\n\s*const target = sceneClockTarget\(state, 'WAKE'\);/);
  assert.match(main, /while \(state\.status === 'playing' && state\.clockMin < target && steps < 180\) \{\s*\n\s*const ev = stepMinute\(state, seed\);/);
  assert.match(main, /shell\.toast\(t\('toast\.senses_relief', \{ n: Math\.round\(r\.applied\) \}\), 'info'\)/);
  assert.match(main, /shell\.toast\(t\('toast\.wake_0700'\), 'info'\)/);

  const state = read('../src/state.js');
  assert.match(state, /import \{ defaultLifeState, hydrateLife \} from '\.\/scenes\/effects\.js';/);
  assert.match(state, /life: defaultLifeState\(\),/);
  assert.match(state, /raw\.life = hydrateLife\(raw\.life\);/);
  assert.match(state, /export const SAVE_VERSION = 1;/);

  const i18n = read('../src/i18n.js');
  for (const k of ['toast.senses_relief', 'toast.routine_relief', 'toast.wake_0700']) assert.ok(i18n.includes("'" + k + "':"), k + ' exists');

  const sw = read('../sw.js');
  assert.ok(sw.includes("'./src/scenes/effects.js'"), 'SW PRECACHE lists src/scenes/effects.js');
  const pkg = JSON.parse(read('../package.json'));
  assert.equal(pkg.scripts['sim:life'], 'node scripts/sim/life-probe.mjs');
  const probe = read('../scripts/sim/life-probe.mjs');
  assert.match(probe, /import \{ applySceneRelief, sceneClockTarget \} from '\.\.\/\.\.\/src\/scenes\/effects\.js';/);
  assert.match(probe, /const MODES = \['steward', 'life-senses', 'life-routine', 'life-all'\];/);
  assert.match(probe, /applySceneRelief\(state, 'WAKE'\)/);
  assert.match(probe, /applySceneRelief\(state, 'senses'\)/);
  assert.equal(/[\u0E00-\u0E7F]/.test(read('../src/scenes/effects.js').replace(/\/\/.*$/gm, '')), false, 'no hard-coded Thai in effects.js');
});

test('S61 recap: daySummary counts real harvests / crises / guests per game day from the run logs (pure)', () => {
  const st = createInitialState(seed);
  st.clockMin = 2 * 1440 + 22 * 60; // day 3, 22:00
  st.farm.plots[0].harvestedClock = 2 * 1440 + 9 * 60; // day 3
  st.farm.plots[1].harvestedClock = 2 * 1440 + 18 * 60; // day 3
  st.farm.plots[2].harvestedClock = 1440 + 10 * 60; // day 2
  st.crisis.log = [
    { resolvedClock: 2 * 1440 + 11 * 60, timeout: false },
    { resolvedClock: 2 * 1440 + 12 * 60, timeout: true },
    { resolvedClock: 1440 + 12 * 60, timeout: false },
    { resolvedClock: 1440 + 13 * 60, timeout: false },
  ];
  st.visitors.log = [
    { day: 3, resolvedClock: 2 * 1440 + 19 * 60, choice: 'greet' },
    { day: 2, resolvedClock: 1440 + 20 * 60, choice: 'greet' },
    { day: 1, resolvedClock: 21 * 60, choice: 'turn_away' },
    { day: 3, choice: 'greet' }, // no clock → falls back to the day field
  ];
  const snap = JSON.stringify(st);
  assert.deepEqual(daySummary(st, 3), { day: 3, harvests: 2, crises: 1, guests: 2, total: 5 });
  assert.deepEqual(daySummary(st, 2), { day: 2, harvests: 1, crises: 2, guests: 1, total: 4 });
  assert.deepEqual(daySummary(st, 1), { day: 1, harvests: 0, crises: 0, guests: 1, total: 1 });
  assert.deepEqual(daySummary(st, 4), { day: 4, harvests: 0, crises: 0, guests: 0, total: 0 });
  assert.equal(JSON.stringify(st), snap, 'daySummary never writes state');
  assert.deepEqual(daySummary(null, 1), { day: 1, harvests: 0, crises: 0, guests: 0, total: 0 }, 'missing state is safe');
  assert.deepEqual(nightSummary(st), { key: 'scene.life.night.stats', params: { h: 2, c: 1, g: 2 } });
  assert.deepEqual(yesterdaySummary(st), { key: 'scene.life.wake.last', params: { h: 1, c: 2, g: 1 } }, 'day 3 morning = day 2 counts');
  assert.equal(SAVE_VERSION, 1, 'no save change');
});

test('S61 recap: NIGHT beat 5 carries today\'s line, WAKE beat 2 carries yesterday\'s line (quiet / day 1 fallbacks, TH + EN)', () => {
  const quiet = mkState({ hour: 23, day: 3 });
  const n = buildRoutine(quiet, { id: 'NIGHT' });
  assert.equal(n.beats[4].key, 'scene.life.night.recap');
  assert.equal(n.beats[4].recap, true);
  assert.deepEqual(n.beats[4].note, { key: 'scene.life.night.statsNone', params: {} });
  assert.deepEqual(n.beats[4].params, { day: 3, left: 88, weatherKey: 'scene.life.wx.sunny' }, 'recap params unchanged');
  assert.equal(n.beats.slice(0, 4).some((b) => b.note), false, 'only beat 5 of NIGHT has a note');
  const w = buildRoutine(quiet, { id: 'WAKE' });
  assert.deepEqual(w.beats[1].note, { key: 'scene.life.wake.lastQuiet', params: {} });
  assert.equal(w.beats.filter((b) => b.note).length, 1, 'only beat 2 of WAKE has a note');
  const d1 = buildRoutine(mkState({ hour: 7, day: 1 }), { id: 'WAKE' });
  assert.deepEqual(d1.beats[1].note, { key: 'scene.life.wake.lastNone', params: {} });
  const busy = createInitialState(seed);
  busy.clockMin = 2 * 1440 + 22 * 60;
  busy.farm.plots[0].harvestedClock = 2 * 1440 + 8 * 60;
  busy.crisis.log = [{ resolvedClock: 2 * 1440 + 9 * 60, timeout: false }];
  assert.deepEqual(buildRoutine(busy, { id: 'NIGHT' }).beats[4].note, { key: 'scene.life.night.stats', params: { h: 1, c: 1, g: 0 } });
  const busyWake = { ...busy, clockMin: 2 * 1440 + 7 * 60 };
  assert.deepEqual(buildRoutine(busyWake, { id: 'WAKE' }).beats[1].note, { key: 'scene.life.wake.lastQuiet', params: {} }, 'yesterday (day 2) was quiet');
  // TH + EN copy for all five keys.
  setLang('th');
  assert.equal(t('scene.life.night.stats', { h: 2, c: 1, g: 3 }), 'วันนี้: เก็บเกี่ยว 2 ครั้ง · ผ่านวิกฤต 1 ครั้ง · แขก 3 คน');
  assert.equal(t('scene.life.wake.last', { h: 1, c: 0, g: 2 }), 'เมื่อวานผ่านไป: เก็บเกี่ยว 1 ครั้ง · ผ่านวิกฤต 0 ครั้ง · แขก 2 คน');
  setLang('en');
  assert.equal(t('scene.life.night.stats', { h: 2, c: 1, g: 3 }), 'Today: harvests 2 · crises 1 · visitors 3');
  assert.equal(t('scene.life.wake.last', { h: 1, c: 0, g: 2 }), 'Yesterday: harvests 1 · crises 0 · visitors 2');
  for (const lang of ['th', 'en']) {
    for (const k of ['scene.life.night.stats', 'scene.life.night.statsNone', 'scene.life.wake.last', 'scene.life.wake.lastQuiet', 'scene.life.wake.lastNone']) {
      assert.equal(hasKey(k), true, `${k} exists`);
      assert.ok(tIn(lang, k).length > 0 && !tIn(lang, k).includes(k), `${k} has ${lang} text`);
    }
  }
  setLang('th');
});

test('S61 wiring: notes render in sceneLayer, CSS exists, and simulation / state / save are untouched', () => {
  const sl = read('../src/ui/sceneLayer.js');
  assert.match(sl, /const note = b\.note && b\.note\.key \? t\(b\.note\.key, b\.note\.params \|\| \{\}\) : '';/);
  assert.match(sl, /data-b="beatNote"/);
  assert.match(sl, /class="scene-beat-note"/);
  assert.equal(THAI.test(sl.replace(/\/\/.*$/gm, '')), false, 'no hard-coded Thai in sceneLayer');
  const css = read('../styles/scenes.css');
  assert.match(css, /\.scene-beat-note \{/);
  const life = read('../src/scenes/life.js');
  assert.match(life, /export function daySummary\(state, day\)/);
  assert.match(life, /export function nightSummary\(state\)/);
  assert.match(life, /export function yesterdaySummary\(state\)/);
  assert.match(life, /note: yesterdaySummary\(state\)/);
  assert.match(life, /note: nightSummary\(state\)/);
  assert.equal(/daySummary|nightSummary|yesterdaySummary|beatNote/.test(read('../src/simulation.js')), false, 'simulation.js untouched');
  assert.equal(/daySummary|nightSummary|yesterdaySummary|beatNote/.test(read('../src/state.js')), false, 'state.js untouched');
  assert.equal(SAVE_VERSION, 1, 'SAVE_VERSION stays 1');
});

test('S62 cues: storm, sunny, cloudy and blackout pick real existing sounds (no balance change)', () => {
  const audioSrc = read('../src/audio.js');
  const sunny = (opts = {}) => mkState({ hour: 16, weather: 'SUNNY', ...opts });
  const storm = (opts = {}) => mkState({ hour: 16, weather: 'STORM', ...opts });
  const sunnyGarden = buildRoutine(sunny(), { id: 'GARDEN' });
  assert.deepEqual(sunnyGarden.beats[0].cues, ['gateLatch']);
  assert.deepEqual(sunnyGarden.beats[1].cues, ['birdTrill']);
  assert.deepEqual(sunnyGarden.beats[2].cues, ['windGust']);
  assert.deepEqual(sunnyGarden.beats[3].cues, ['pour']);
  assert.deepEqual(sunnyGarden.beats[4].cues, ['gateLatch']);
  // Storm: storm rain + thunder in every wet beat, no chickens outside in the storm kitchen.
  const stormGarden = buildRoutine(storm(), { id: 'GARDEN' });
  assert.deepEqual(stormGarden.beats[0].cues, ['gateLatch', 'rainHeavy']);
  assert.deepEqual(stormGarden.beats[1].cues, ['rainStorm', 'thunderNear']);
  assert.deepEqual(stormGarden.beats[2].cues, ['windGust', 'thunderRoll']);
  assert.deepEqual(stormGarden.beats[3].cues, ['drip', 'rainHeavy']);
  assert.deepEqual(stormGarden.beats[4].cues, ['gateLatch', 'rainHeavy']);
  const stormKitchen = buildRoutine(storm({ hour: 19 }), { id: 'KITCHEN' });
  assert.deepEqual(stormKitchen.beats[2].cues, ['radioStatic', 'thunderRoll']);
  assert.deepEqual(stormKitchen.beats[3].cues, ['rainHeavy', 'windGust']);
  assert.deepEqual(buildRoutine(sunny({ hour: 19 }), { id: 'KITCHEN' }).beats[3].cues, ['chickens', 'windGust']);
  // Sunny vs cloudy vs storm in WAKE / SHOWER / NIGHT.
  assert.deepEqual(buildRoutine(sunny({ hour: 7 }), { id: 'WAKE' }).beats[2].cues, ['pour']);
  assert.deepEqual(buildRoutine(storm({ hour: 7 }), { id: 'WAKE' }).beats[0].cues, ['roosterFar', 'thunderRoll']);
  assert.deepEqual(buildRoutine(storm({ hour: 7 }), { id: 'WAKE' }).beats[2].cues, ['rainStorm', 'thunderRoll']);
  assert.deepEqual(buildRoutine(mkState({ hour: 7, weather: 'CLOUDY' }), { id: 'WAKE' }).beats[2].cues, ['windGust']);
  assert.deepEqual(buildRoutine(sunny({ hour: 12 }), { id: 'SHOWER' }).beats[3].cues, ['birdChirp']);
  assert.deepEqual(buildRoutine(mkState({ hour: 12, weather: 'CLOUDY' }), { id: 'SHOWER' }).beats[3].cues, ['windGust']);
  assert.deepEqual(buildRoutine(storm({ hour: 12 }), { id: 'SHOWER' }).beats[3].cues, ['rainStorm', 'thunderNear']);
  assert.deepEqual(buildRoutine(sunny({ hour: 23 }), { id: 'NIGHT' }).beats[0].cues, ['owl']);
  assert.deepEqual(buildRoutine(mkState({ hour: 23, weather: 'CLOUDY' }), { id: 'NIGHT' }).beats[0].cues, ['owl', 'windGust']);
  assert.deepEqual(buildRoutine(storm({ hour: 23 }), { id: 'NIGHT' }).beats[0].cues, ['rainHeavy', 'thunderRoll']);
  assert.deepEqual(buildRoutine(storm({ hour: 23 }), { id: 'NIGHT' }).beats[1].cues, ['windGust', 'rainHeavy']);
  // Blackout: never the inverter fan; wind / drip / radio instead. Power on: the fan hums.
  for (const id of LIFE_SCENE_IDS) {
    const dark = buildRoutine(mkState({ hour: 23, weather: 'SUNNY', blackout: true }), { id });
    const lit = buildRoutine(mkState({ hour: 23, weather: 'SUNNY', blackout: false }), { id });
    for (const b of dark.beats) assert.equal(b.cues.includes('fanRattle'), false, `${id}/${b.id}: no fan hum while the power is out`);
    if (id !== 'GARDEN') assert.equal(lit.beats.some((b) => b.cues.includes('fanRattle')), true, `${id}: fan hum when the power is on`);
    for (const b of dark.beats) for (const c of b.cues) assert.ok(audioSrc.includes(c), `${id}/${b.id}: ${c} exists in audio.js`);
  }
  // Pure + deterministic + no state writes, also with the real weather schedule in state.
  const real = createInitialState(seed);
  real.clockMin = 16 * 60 + 20;
  real.weather.days = [{ day: 1, main: 'STORM', season: 'early_dry', baseTempC: 27, blocks: ['STORM', 'STORM', 'STORM', 'STORM'] }];
  const snap = JSON.stringify(real);
  const plan = buildRoutine(real, { id: 'GARDEN' });
  assert.deepEqual(buildRoutine(real, { id: 'GARDEN' }), plan);
  assert.equal(JSON.stringify(real), snap, 'buildRoutine never writes state');
  assert.equal(SAVE_VERSION, 1, 'no save change');
});

test('S62 cues: steady rain follows the real rain arc (light at the spell edges, heavy + distant thunder at the peak)', () => {
  // Rain spell from day 1 18:00 to day 2 12:00 (18 h): day1 blocks [SUNNY,SUNNY,SUNNY,HEAVY_RAIN], day2 [HEAVY_RAIN,HEAVY_RAIN,SUNNY,SUNNY].
  const mkRain = (clockMin) => {
    const st = createInitialState(seed);
    st.clockMin = clockMin;
    st.weather.current = 'HEAVY_RAIN';
    st.weather.days = [
      { day: 1, main: 'HEAVY_RAIN', season: 'early_dry', baseTempC: 27, blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'HEAVY_RAIN'] },
      { day: 2, main: 'HEAVY_RAIN', season: 'early_dry', baseTempC: 27, blocks: ['HEAVY_RAIN', 'HEAVY_RAIN', 'SUNNY', 'SUNNY'] },
    ];
    return st;
  };
  // Day 2 06:05 → progress ≈ 0.67, rain arc ≈ 0.96 → heavy rain + distant thunder in the morning scene.
  const peakState = mkRain(1440 + 6 * 60 + 5);
  const pv = routineVars(peakState);
  assert.equal(pv.weather, 'rain');
  assert.ok(pv.rainLevel >= 0.9, `peak rain level ${pv.rainLevel}`);
  assert.deepEqual(buildRoutine(peakState, { id: 'WAKE' }).beats[2].cues, ['rainHeavy', 'thunderDistant']);
  assert.deepEqual(buildRoutine(peakState, { id: 'GARDEN' }).beats[1].cues, ['rainHeavy', 'thunderDistant']);
  // Day 2 11:05 → progress ≈ 0.95, rain arc ≈ 0.78 → light rain, no thunder, in the shower scene.
  const edgeState = mkRain(1440 + 11 * 60 + 5);
  const ev = routineVars(edgeState);
  assert.ok(ev.rainLevel < 0.86, `edge rain level ${ev.rainLevel}`);
  assert.deepEqual(buildRoutine(edgeState, { id: 'SHOWER' }).beats[3].cues, ['rainLight']);
  assert.deepEqual(buildRoutine(edgeState, { id: 'SHOWER' }).beats[2].cues, ['drip', 'rainLight']);
  assert.equal(buildRoutine(edgeState, { id: 'SHOWER' }).beats.some((b) => b.cues.some((c) => /thunder/.test(c))), false, 'no thunder at the spell edge');
  // A forced rain block (current ≠ schedule) is treated as a full-strength block by the weather module.
  const forced = mkState({ hour: 16, weather: 'HEAVY_RAIN' });
  assert.equal(routineVars(forced).rainLevel, 1);
  assert.deepEqual(buildRoutine(forced, { id: 'GARDEN' }).beats[1].cues, ['rainHeavy', 'thunderDistant']);
  // Dry weather keeps the rain arc at 0 and never plays rain / thunder.
  for (const w of ['SUNNY', 'CLOUDY']) {
    assert.equal(routineVars(mkState({ hour: 16, weather: w })).rainLevel, 0);
    for (const id of LIFE_SCENE_IDS) {
      const plan = buildRoutine(mkState({ hour: 23, weather: w }), { id });
      for (const b of plan.beats) for (const c of b.cues) assert.equal(/^(rain|thunder)/.test(c), false, `${w} ${id}/${b.id}: no wet cue ${c}`);
    }
  }
});

test('S64 brief: tomorrowSummary reads tomorrow real main sky from the run weather schedule (pure, read-only)', () => {
  const st = createInitialState(seed);
  st.clockMin = 1440 + 22 * 60; // day 2, 22:00 → tomorrow is day 3
  st.weather.days = [
    { day: 1, main: 'SUNNY', blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'SUNNY'] },
    { day: 2, main: 'SUNNY', blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'SUNNY'] },
    { day: 3, main: 'STORM', blocks: ['SUNNY', 'STORM', 'STORM', 'STORM'] },
  ];
  st.forecast = [];
  const snap = JSON.stringify(st);
  assert.deepEqual(tomorrowSummary(st), { key: 'scene.life.night.tomorrowStorm', params: {} });
  assert.equal(JSON.stringify(st), snap, 'tomorrowSummary never writes state');
  for (const [main, key] of [['SUNNY', 'scene.life.night.tomorrowSunny'], ['CLOUDY', 'scene.life.night.tomorrowCloudy'], ['HEAVY_RAIN', 'scene.life.night.tomorrowRain'], ['STORM', 'scene.life.night.tomorrowStorm']]) {
    st.weather.days[2].main = main;
    assert.deepEqual(tomorrowSummary(st), { key, params: {} }, main);
  }
  st.weather.days[2].main = 'METEOR';
  assert.deepEqual(tomorrowSummary(st), { key: null, params: {} }, 'unknown sky → no line');
  st.weather.days = [];
  st.forecast = [{ offset: 1, weather: 'HEAVY_RAIN' }];
  assert.deepEqual(tomorrowSummary(st), { key: 'scene.life.night.tomorrowRain', params: {} }, 'forecast fallback');
  st.forecast = [];
  assert.deepEqual(tomorrowSummary(st), { key: null, params: {} }, 'no schedule at all → no line');
  assert.deepEqual(tomorrowSummary(null), { key: null, params: {} }, 'missing state is safe');
  // NIGHT beat 5 carries note2 only; earlier beats and the other scenes never do.
  const nst = createInitialState(seed);
  nst.clockMin = 2 * 1440 + 23 * 60; // day 3, 23:00 → tomorrow is day 4
  nst.weather.days = [
    { day: 3, main: 'SUNNY', blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'SUNNY'] },
    { day: 4, main: 'CLOUDY', blocks: ['CLOUDY', 'CLOUDY', 'CLOUDY', 'CLOUDY'] },
  ];
  nst.forecast = [];
  const night = buildRoutine(nst, { id: 'NIGHT' });
  assert.deepEqual(night.beats[4].note2, { key: 'scene.life.night.tomorrowCloudy', params: {} });
  assert.deepEqual(night.beats[4].note, nightSummary(nst), 'S61 day line stays on beat 5');
  assert.equal(night.beats.slice(0, 4).some((b) => 'note2' in b), false, 'only beat 5 of NIGHT has note2');
  for (const id of ['WAKE', 'SHOWER', 'KITCHEN', 'GARDEN']) {
    assert.equal(buildRoutine(nst, { id }).beats.some((b) => 'note2' in b), false, id + ' has no note2');
  }
  // TH + EN copy for all eight keys.
  const keys = ['scene.life.night.tomorrowSunny', 'scene.life.night.tomorrowCloudy', 'scene.life.night.tomorrowRain', 'scene.life.night.tomorrowStorm', 'ritual.wake.wx.sunny', 'ritual.wake.wx.cloudy', 'ritual.wake.wx.rain', 'ritual.wake.wx.storm'];
  setLang('th');
  assert.equal(t('scene.life.night.tomorrowRain'), 'พรุ่งนี้: ฝนตก — เก็บของใต้ชายคาไว้ให้ดี');
  assert.equal(t('ritual.wake.wx.sunny'), 'วันนี้: แดดออก — วันที่ดีสำหรับงานกลางแจ้ง');
  setLang('en');
  assert.equal(t('scene.life.night.tomorrowStorm'), 'Tomorrow: storm — check the roof once more tonight');
  assert.equal(t('ritual.wake.wx.cloudy'), 'Today: cloudy — not too hot to work');
  for (const lang of ['th', 'en']) {
    for (const k of keys) {
      assert.equal(hasKey(k), true, k + ' exists');
      assert.ok(tIn(lang, k).length > 0 && !tIn(lang, k).includes(k), k + ' has ' + lang + ' text');
    }
  }
  setLang('th');
});

test('S64 wiring: second note line renders in sceneLayer, morning card shows today sky, game files untouched', () => {
  const sl = read('../src/ui/sceneLayer.js');
  assert.match(sl, /const note2 = b\.note2 && b\.note2\.key \? t\(b\.note2\.key, b\.note2\.params \|\| \{\}\) : '';/);
  assert.match(sl, /data-b="beatNote2"/);
  assert.equal(THAI.test(sl.replace(/\/\/.*$/gm, '')), false, 'no hard-coded Thai in sceneLayer');
  const life = read('../src/scenes/life.js');
  assert.match(life, /export function tomorrowSummary\(state\)/);
  assert.match(life, /note2: tomorrowSummary\(state\)/);
  assert.equal(/tomorrowSummary|note2|ritualNote/.test(read('../src/simulation.js')), false, 'simulation.js untouched');
  assert.equal(/tomorrowSummary|note2|ritualNote/.test(read('../src/state.js')), false, 'state.js untouched');
  assert.equal(/tomorrowSummary|note2|ritualNote/.test(read('../scripts/balance-sim.mjs')), false, 'balance-sim untouched');
  const html = read('../index.html');
  assert.match(html, /<div class="ritual-note hidden" data-b="ritualNote"><\/div>/);
  const css = read('../styles/scenes.css');
  assert.match(css, /\.ritual-note \{/);
  assert.match(css, /\.ritual-note\.hidden \{\s*display: none !important;\s*\}/);
  const main = read('../src/main.js');
  assert.match(main, /import \{ routineForHour \} from '\.\/scenes\/life\.js';/);
  assert.match(main, /import \{ lifeWeatherKey \} from '\.\/scenes\/life\.js';/);
  assert.match(main, /const rnote = el\.querySelector\('\[data-b="ritualNote"\]'\);/);
  assert.match(main, /const wx = want === 'wake' \? lifeWeatherKey\(state\) : '';/);
  assert.match(main, /ritual\.wake\.wx\./);
  assert.equal(THAI.test(main.replace(/\/\/.*$/gm, '')), false, 'no hard-coded Thai in main.js');
  assert.equal(SAVE_VERSION, 1, 'SAVE_VERSION stays 1');
});

test('S62 wiring: life.js imports only the pure rain arc; weather.js / audio.js / simulation untouched', () => {
  const life = read('../src/scenes/life.js');
  assert.match(life, /import \{ rainSpellAt \} from '\.\.\/weather\.js';/);
  assert.match(life, /function rainCue\(v, soft = false\)/);
  assert.match(life, /function thunderCue\(v, near = false\)/);
  assert.match(life, /rainLevel: spell\.rainy \? spell\.level : 0/);
  assert.match(life, /if \(v\.weather === 'rain'\) return v\.rainLevel >= 0\.86 \? 'rainHeavy' : 'rainLight';/);
  assert.match(life, /if \(v\.weather === 'rain' && v\.rainLevel >= 0\.9\) return 'thunderDistant';/);
  assert.equal(/rainCue|thunderCue|lifeCues/.test(read('../src/simulation.js')), false, 'simulation.js untouched');
  assert.equal(/rainCue|thunderCue|lifeCues/.test(read('../src/state.js')), false, 'state.js untouched');
  assert.equal(/rainCue|thunderCue|lifeCues/.test(read('../scripts/balance-sim.mjs')), false, 'balance-sim untouched');
  assert.equal(/rainCue|thunderCue|lifeCues/.test(read('../scripts/sim/life-probe.mjs')), false, 'life-probe untouched');
  assert.equal(SAVE_VERSION, 1, 'SAVE_VERSION stays 1');
});
