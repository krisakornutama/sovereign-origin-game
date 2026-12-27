// tests/returnHook.test.mjs — S60 return hook: title welcome-back card, one daily goal, one-line session summary.
// Covers: purity (Node-safe, no DOM/timers/storage/random), day + yesterday weather, tonight's visitor
// count (deterministic, matches visitorSchedule), daily goal selection/checks (urgent override + day
// rotation), session baseline -> one-line summary (TH + EN, single line, empty when nothing happened),
// welcome-back model, i18n keys, UI wiring (title.js / lifeOps.js / main.js / index.html / CSS / SW /
// package.json / QA script), no simulation or save-format change.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  RETURN_HOOK_VERSION,
  TOTAL_DAYS,
  GOAL_IDS,
  GOAL_TARGETS,
  returnDay,
  yesterdayWeather,
  tonightGuestCount,
  goalCheck,
  dailyGoal,
  sessionBaseline,
  sessionDelta,
  sessionLine,
  welcomeBack,
} from '../src/returnHook.js';
import { visitorSchedule } from '../src/visitors.js';
import { loadSeed } from '../src/seed.js';
import { SAVE_VERSION, createInitialState } from '../src/state.js';
import { t, setLang, tIn } from '../src/i18n.js';

const seed = await loadSeed();
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const THAI = /[\u0E00-\u0E7F]/;

function healthy(extra = {}) {
  const s = createInitialState(seed);
  s.operator.stress = 20;
  s.operator.sleepDebtH = 0.2;
  s.energy.battery.soc = 60;
  s.farm.water.tankL = 700;
  s.farm.water.capacityL = 1000;
  s.food.kcalDry = 66000;
  s.food.kcalFresh = 0;
  Object.assign(s, extra);
  return s;
}

test('returnHook: module is pure / Node-safe and constants are stable', () => {
  const src = read('../src/returnHook.js');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.equal(/\bdocument\b|\bwindow\b|localStorage|sessionStorage|setTimeout|setInterval|Math\.random|Date\.now|performance\.now|AudioContext|fetch\(/.test(code), false, 'no DOM / storage / timers / random / clock');
  assert.equal(THAI.test(code), false, 'no hard-coded Thai in returnHook.js');
  assert.equal(RETURN_HOOK_VERSION, 1);
  assert.equal(TOTAL_DAYS, 90);
  assert.deepEqual([...GOAL_IDS], ['battery', 'water', 'stress', 'rested', 'food']);
  assert.deepEqual({ ...GOAL_TARGETS }, { battery: 40, water: 60, stress: 25, rested: 2, food: 45 });
  assert.equal(/from '\.\/visitors\.js'/.test(src), true, 'only reads the deterministic visitor schedule');
});

test('returnHook: day, yesterday weather and tonight visitor count', () => {
  assert.equal(returnDay({ clockMin: 0 }), 1);
  assert.equal(returnDay({ clockMin: 1439 }), 1);
  assert.equal(returnDay({ clockMin: 1440 }), 2);
  assert.equal(returnDay({ clockMin: 36 * 1440 + 8 * 60 }), 37);
  assert.equal(returnDay(null), 1);

  const s = createInitialState(seed);
  assert.equal(yesterdayWeather(s), null, 'day 1 has no yesterday');
  s.clockMin = 1440 + 8 * 60;
  s.weather.days = [{ day: 1, main: 'HEAVY_RAIN', blocks: ['HEAVY_RAIN', 'CLOUDY', 'CLOUDY', 'SUNNY'], baseTempC: 27, season: 'early_dry' }];
  assert.equal(yesterdayWeather(s), 'HEAVY_RAIN');
  s.weather.days = [];
  assert.equal(yesterdayWeather(s), null, 'pruned history -> null');
  s.weather = undefined;
  assert.equal(yesterdayWeather(s), null);

  // Tonight's guest count must equal the deterministic visitorSchedule filter.
  const g = healthy();
  g.clockMin = 8 * 60; // 08:00 day 1
  const dayStart = 0;
  const rows = visitorSchedule(g.meta.worldSeed, 1);
  const from = Math.max(g.clockMin, dayStart + 18 * 60);
  const expectEvening = rows.filter((r) => r.startAbs >= from && r.startAbs < dayStart + 1440).length;
  assert.equal(tonightGuestCount(g), expectEvening);
  const late = healthy();
  late.clockMin = 22 * 60 + 30; // after 22:00 -> only visitors still to come before midnight
  const expectLate = rows.filter((r) => r.startAbs >= late.clockMin && r.startAbs < dayStart + 1440).length;
  assert.equal(tonightGuestCount(late), expectLate);
  assert.equal(tonightGuestCount({ clockMin: 600, meta: {} }), null, 'unknown world seed -> null');
  assert.equal(tonightGuestCount(null), null);
});

test('returnHook: daily goal — urgent override first, otherwise a day rotation; checks follow live state', () => {
  const s = healthy();
  s.clockMin = 8 * 60;
  // Rotation across 5 healthy days.
  const ids = [];
  for (let d = 1; d <= 5; d++) {
    s.clockMin = (d - 1) * 1440 + 8 * 60;
    const goal = dailyGoal(s);
    ids.push(goal.id);
    assert.equal(goal.key, `goal.${goal.id}`);
    assert.equal(goal.target, GOAL_TARGETS[goal.id]);
    assert.equal(goal.day, d);
    assert.equal(goal.done, goalCheck(s, goal.id).done);
  }
  assert.deepEqual(ids, ['battery', 'water', 'stress', 'rested', 'food']);
  s.clockMin = 5 * 1440 + 8 * 60;
  assert.equal(dailyGoal(s).id, 'battery', 'rotation wraps after 5 days');

  // Urgent overrides (any day).
  const urgent = (patch, expectId) => {
    const u = healthy();
    u.clockMin = 3 * 1440 + 9 * 60; // day 4 would rotate to 'rested'
    patch(u);
    const goal = dailyGoal(u);
    assert.equal(goal.id, expectId);
    return goal;
  };
  assert.equal(urgent((u) => { u.operator.stress = 60; }, 'stress').done, false);
  assert.equal(urgent((u) => { u.operator.stress = 59.9; u.energy.battery.soc = 29; }, 'battery').done, false);
  assert.equal(urgent((u) => { u.farm.water.tankL = 340; }, 'water').done, false);
  assert.equal(urgent((u) => { u.food.kcalDry = 1000; u.food.kcalFresh = 0; }, 'food').done, false);
  assert.equal(urgent((u) => { u.operator.sleepDebtH = 3.5; }, 'rested').done, false);

  // Done thresholds.
  const th = (id, patch, expect) => {
    const u = healthy();
    u.clockMin = 8 * 60;
    patch(u);
    assert.equal(goalCheck(u, id).done, expect, id);
  };
  th('battery', (u) => { u.energy.battery.soc = 39.4; }, false);
  th('battery', (u) => { u.energy.battery.soc = 40; }, true);
  th('water', (u) => { u.farm.water.tankL = 594; }, false);
  th('water', (u) => { u.farm.water.tankL = 600; }, true);
  th('stress', (u) => { u.operator.stress = 25.6; }, false);
  th('stress', (u) => { u.operator.stress = 25; }, true);
  th('rested', (u) => { u.operator.sleepDebtH = 2; }, false);
  th('rested', (u) => { u.operator.sleepDebtH = 1.9; }, true);
  th('food', (u) => { u.food.kcalDry = 44 * u.food.dailyBurnKcal; u.food.kcalFresh = 0; }, false);
  th('food', (u) => { u.food.kcalDry = 46 * u.food.dailyBurnKcal; u.food.kcalFresh = 0; }, true);
  assert.equal(goalCheck(s, 'nope').done, false);
  assert.equal(dailyGoal(null), null);
  assert.equal(dailyGoal({}), null);

  // Nothing is written to the state / save shape (no goal or session field added).
  const base = createInitialState(seed);
  const keys = Object.keys(base);
  assert.equal(keys.includes('goal'), false);
  assert.equal(keys.includes('session'), false);
  assert.equal(keys.includes('returnHook'), false);
  assert.equal(SAVE_VERSION, 1);
});

test('returnHook: session baseline -> one-line summary (TH + EN, one line, empty when idle)', () => {
  assert.equal(sessionBaseline(null), null);
  const s = healthy();
  s.clockMin = 36 * 1440 + 8 * 60;
  const base = sessionBaseline(s);
  assert.deepEqual(base, { clockMin: 36 * 1440 + 8 * 60, harvests: s.stats.harvests || 0, crisesHandled: 0 });

  setLang('th');
  assert.equal(sessionLine(s, base, t), '', 'nothing happened -> no line');
  assert.equal(sessionLine(null, base, t), '');
  assert.equal(sessionLine(s, null, t), '');

  // Under an hour -> minutes part; harvest + crisis deltas.
  s.clockMin = base.clockMin + 25;
  s.stats.harvests = base.harvests + 2;
  s.stats.crisesHandled = 1;
  const th = sessionLine(s, base, t);
  assert.equal(th.split('\n').length, 1, 'single line');
  assert.ok(th.startsWith('เซสชันนี้: '));
  assert.ok(th.includes('เวลาเดิน 25 นาที'));
  assert.ok(th.includes('เก็บเกี่ยว +2'));
  assert.ok(th.includes('ผ่านวิกฤต +1'));
  setLang('en');
  const en = sessionLine(s, base, t);
  assert.equal(en.split('\n').length, 1);
  assert.ok(en.startsWith('This session: '));
  assert.ok(en.includes('25 min passed') && en.includes('harvests +2') && en.includes('crises handled +1'));

  // Over an hour + day rollover.
  s.clockMin = base.clockMin + 25 * 60;
  s.stats.harvests = base.harvests;
  s.stats.crisesHandled = 0;
  assert.ok(sessionLine(s, base, t).includes('25 h passed'));
  s.clockMin = base.clockMin + 70; // 1 h 10 min -> hours part
  assert.ok(sessionLine(s, base, t).includes('1 h passed'));
  s.clockMin = base.clockMin + 1500; // next day
  const next = sessionLine(s, base, t);
  assert.ok(next.includes('Day 37 → 38'));
  setLang('th');
  assert.ok(sessionLine(s, base, t).includes('วันที่ 37 → 38'));
  const d = sessionDelta(s, base);
  assert.equal(d.fromDay, 37);
  assert.equal(d.toDay, 38);
  assert.equal(d.minutes, 1500);
  assert.equal(d.hours, 25);
});

test('returnHook: welcome-back model only for a run in progress', () => {
  assert.equal(welcomeBack(null), null);
  const s = healthy();
  s.clockMin = 36 * 1440 + 8 * 60;
  const m = welcomeBack(s);
  assert.equal(m.day, 37);
  assert.equal(m.totalDays, 90);
  assert.equal(typeof m.guests, 'number');
  assert.ok(m.goal && m.goal.id && typeof m.goal.done === 'boolean');
  assert.equal(m.yesterday, null, 'no day-36 entry in this fresh weather schedule');
  s.status = 'victory';
  assert.equal(welcomeBack(s), null, 'finished run -> no welcome card');
  s.status = 'defeat';
  assert.equal(welcomeBack(s), null);
  s.status = 'playing';
  s.clockMin = NaN;
  assert.equal(welcomeBack(s), null);
});

test('returnHook: every S60 i18n key exists TH + EN and the goal texts interpolate', () => {
  const keys = ['welcome.kicker', 'welcome.title', 'welcome.yesterday', 'welcome.yesterdayNone', 'welcome.tonightNone', 'welcome.tonightOne', 'welcome.tonightMany', 'welcome.goal', 'goal.label', 'goal.done', 'session.line', 'session.day', 'session.hours', 'session.minutes', 'session.harvest', 'session.crisis', ...GOAL_IDS.map((id) => `goal.${id}`)];
  for (const k of keys) {
    const th = tIn('th', k);
    const en = tIn('en', k);
    assert.notEqual(th, k, `${k} TH missing`);
    assert.notEqual(en, k, `${k} EN missing`);
    assert.ok(th.length > 0 && en.length > 0, `${k} empty`);
    assert.notEqual(th, en, `${k} TH and EN are identical`);
  }
  for (const id of GOAL_IDS) {
    const th = tIn('th', `goal.${id}`, { target: GOAL_TARGETS[id] });
    const en = tIn('en', `goal.${id}`, { target: GOAL_TARGETS[id] });
    assert.ok(th.includes(String(GOAL_TARGETS[id])), `${id} TH target interpolated`);
    assert.ok(en.includes(String(GOAL_TARGETS[id])), `${id} EN target interpolated`);
  }
  assert.ok(tIn('en', 'session.line', { parts: 'a · b' }).includes('a · b'));
  assert.ok(tIn('th', 'welcome.yesterday', { weather: tIn('th', 'weather.HEAVY_RAIN') }).includes('ฝนหนัก'));
});

test('S60 wiring: title welcome card, LIFE daily goal, main session baseline, index/CSS/SW/package/QA; sim untouched', () => {
  const html = read('../index.html');
  const tw = html.indexOf('data-b="titleWelcome"');
  assert.ok(tw > 0, 'welcome card in index.html');
  assert.ok(tw > html.indexOf('class="title-actions"') && tw < html.indexOf('data-b="titleSetup"'), 'welcome card sits between the action row and the setup panel');
  for (const b of ['welcomeKicker', 'welcomeTitle', 'welcomeWeather', 'welcomeGuest', 'welcomeGoal', 'welcomeSession']) assert.ok(html.includes(`data-b="${b}"`), `${b} slot`);
  assert.ok(/class="title-welcome hidden"/.test(html), 'welcome card starts hidden');

  const title = read('../src/ui/title.js');
  assert.ok(title.includes("import { welcomeBack, sessionLine } from '../returnHook.js';"));
  assert.ok(/export function syncTitle\(state, session\)/.test(title) && /if \(session !== undefined\) lastSession = session;/.test(title));
  assert.ok(/hasKey\(wKey\) \? t\(wKey\)/.test(title), 'weather label goes through hasKey before t(variable)');
  assert.ok(/function renderWelcome\(state, session\)/.test(title));
  assert.ok(/const model = gateFresh \? null : welcomeBack\(state\);/.test(title));
  assert.ok(/renderWelcome\(state, lastSession\);/.test(title));
  assert.ok(/sessionLine\(state, session, t\)/.test(title));

  const life = read('../src/ui/lifeOps.js');
  assert.ok(life.includes("import { dailyGoal } from '../returnHook.js';"));
  assert.ok(life.includes('data-b="dailyGoal"') && life.includes('data-b="goalLabel"') && life.includes('data-b="goalText"') && life.includes('data-b="goalDone"'));
  assert.ok(/const goal = dailyGoal\(state\);/.test(life));
  assert.ok(/refs\.goalText\.textContent = t\(goal\.key, \{ target: goal\.target \}\);/.test(life));
  assert.ok(/refs\.goalDone\.classList\.toggle\('hidden', !goal\.done\);/.test(life));

  const main = read('../src/main.js').replace(/\r\n/g, '\n');
  assert.ok(/let sessionBase = null;/.test(main));
  assert.ok(/function resetSessionBase\(\)/.test(main));
  assert.ok(/let sessionBase = null;[\s\S]{0,420}harvests: \(state\.stats && Number\(state\.stats\.harvests\)\) \|\| 0,/.test(main));
  assert.equal((main.match(/syncTitle\(state, sessionBase\);/g) || []).length >= 2, true, 'boot + openTitle pass the session baseline');
  assert.ok(/if \(titleVisible\(\)\) syncTitle\(state\);/.test(main), 'the per-frame refresh keeps the plain syncTitle(state) call (title.js remembers the last baseline)');
  assert.ok(/booted = true;\n\s*resetSessionBase\(\);/.test(main), 'baseline captured at boot');
  assert.ok(/runStarted = true;\n  saveNow\(\);\n  audio\.play\('click'\);\n  resetSessionBase\(\);/.test(main), 'baseline reset on a confirmed new game');
  assert.ok(/runStarted = true;\n  saveNow\(\);\n  audio\.play\('boot'\);\n  resetSessionBase\(\);/.test(main), 'baseline reset on a fresh start from the title setup');
  assert.ok(/resetSessionBase\(\);\n    saveNow\(\);\n    if \(state\.status !== 'playing'\) showEndModal\(\);\n    if \(shell\) shell\.toast\(t\('toast\.save_imported'\)/.test(main), 'baseline reset after a save import');
  assert.ok(/import \{ applySceneRelief, sceneClockTarget \} from '\.\/scenes\/effects\.js';/.test(main), 'Phase 3 wiring still intact');

  const css = read('../styles/title.css');
  assert.ok(/\.title-welcome \{/.test(css) && /\.title-welcome\.hidden \{ display: none; \}/.test(css) && /\.title-welcome-goal \{/.test(css) && /\.title-welcome-session\.hidden/.test(css));
  const comp = read('../styles/components.css');
  assert.ok(/\.life-goal \{/.test(comp) && /\.life-goal\.is-done \{/.test(comp) && /\.life-goal-done\.hidden/.test(comp));

  const sw = read('../sw.js');
  assert.ok(sw.includes("'./src/returnHook.js'"), 'SW precache lists returnHook.js');
  const pkg = JSON.parse(read('../package.json'));
  assert.equal(pkg.scripts['qa:return'], 'node scripts/qa/run-return.mjs');
  assert.equal(pkg.scripts['sim'], 'node scripts/balance-sim.mjs', 'canonical sim script untouched');
  assert.ok(pkg.scripts['sim:life'] === 'node scripts/sim/life-probe.mjs');
  assert.equal(existsSync(new URL('../scripts/qa/run-return.mjs', import.meta.url)), true);

  // No simulation / save-format change: simulation.js + state.js + probes do not import returnHook.
  for (const f of ['../src/simulation.js', '../src/state.js', '../src/weather.js', '../scripts/balance-sim.mjs', '../scripts/balance-s16.mjs', '../scripts/sim/life-probe.mjs']) {
    assert.equal(/returnHook/.test(read(f)), false, `${f} must not import the return hook`);
  }
  assert.ok(/export const SAVE_VERSION = 1;/.test(read('../src/state.js')));
});
