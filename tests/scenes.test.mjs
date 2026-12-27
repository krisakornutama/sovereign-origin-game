// tests/scenes.test.mjs — S59a (OUTPOST LIFE ▸ SENSES "หลับตาฟัง") + S59c (calm console).
// Covers: engine determinism / pool by weather-hour-power / 3 rounds with 3 distinct labelled
// options whose answer is always among them; every cue exists in AudioEngine; every label key
// exists TH + EN; no state mutation; engine stays pure (no DOM / timers); sceneLayer + main +
// index.html + CSS + SW + package wiring; secondary cards tagged; uiDensity stays a device pref
// (not in DEVICE_SETTING_KEYS / save.settings); SAVE_VERSION stays 1.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SENSES_VERSION,
  SENSES_ROUNDS,
  SENSES_LISTEN_MS,
  SENSES_FEEDBACK_MS,
  SENSES_PREROLL_MS,
  SENSES_SOUNDS,
  SENSES_IDS,
  sensesPeriod,
  sensesPool,
  buildSensesPlan,
} from '../src/scenes/engine.js';
import { loadSeed } from '../src/seed.js';
import { SAVE_KEY, SAVE_VERSION, createInitialState } from '../src/state.js';
import { DEFAULT_PREFS, DEVICE_SETTING_KEYS, clampPrefs, prefsFromSettings, applyPrefsToState } from '../src/settingsPrefs.js';
import { hasKey, setLang, tIn } from '../src/i18n.js';

const seed = await loadSeed();
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

/** A hand-made state slice: only the fields the planner reads. */
function mkState({ hour = 9, weather = 'SUNNY', blackout = false, day = 1, worldSeed = 12345 } = {}) {
  return {
    clockMin: (day - 1) * 1440 + hour * 60 + 15,
    weather: { current: weather },
    energy: { inverter: { blackout } },
    meta: { worldSeed },
  };
}

test('scenes/engine: constants + sound vocabulary (10 sounds, each with a real cue and i18n label)', () => {
  assert.equal(SENSES_VERSION, 1);
  assert.equal(SENSES_ROUNDS, 3);
  assert.equal(SENSES_LISTEN_MS, 8000);
  assert.equal(SENSES_FEEDBACK_MS, 2200);
  assert.equal(SENSES_PREROLL_MS, 1200);
  const ids = Object.keys(SENSES_SOUNDS);
  assert.deepEqual([...SENSES_IDS], ids);
  assert.equal(ids.length, 10);
  const audioSrc = read('../src/audio.js');
  for (const id of ids) {
    const s = SENSES_SOUNDS[id];
    assert.equal(typeof s.cue, 'string');
    assert.ok(audioSrc.includes(s.cue), `cue ${s.cue} exists in audio.js`);
    assert.equal(s.labelKey, `senses.sound.${id}`);
    for (const lang of ['th', 'en']) {
      setLang(lang);
      assert.equal(hasKey(s.labelKey), true, `${s.labelKey} exists (${lang})`);
      const txt = tIn(lang, s.labelKey);
      assert.ok(txt.length > 0 && !txt.includes(s.labelKey), `${s.labelKey} has ${lang} text`);
    }
  }
  setLang('th');
});

test('scenes/engine: sensesPeriod covers morning / day / dusk / night', () => {
  assert.equal(sensesPeriod(5), 'morning');
  assert.equal(sensesPeriod(10), 'morning');
  assert.equal(sensesPeriod(11), 'day');
  assert.equal(sensesPeriod(16), 'day');
  assert.equal(sensesPeriod(17), 'dusk');
  assert.equal(sensesPeriod(19), 'dusk');
  assert.equal(sensesPeriod(20), 'night');
  assert.equal(sensesPeriod(4), 'night');
  assert.equal(sensesPeriod(24), 'night');
  assert.equal(sensesPeriod(-1), 'night');
});

test('scenes/engine: sensesPool follows weather + hour + power and always offers at least 3 sounds', () => {
  const weathers = ['SUNNY', 'CLOUDY', 'HEAVY_RAIN', 'STORM'];
  for (const weather of weathers) {
    for (let hour = 0; hour < 24; hour++) {
      for (const blackout of [false, true]) {
        const pool = sensesPool(mkState({ hour, weather, blackout }));
        assert.ok(pool.length >= 3, `pool >= 3 for ${weather} ${hour}h blackout=${blackout} → ${pool.join(',')}`);
        assert.equal(new Set(pool).size, pool.length, 'pool has no duplicates');
      }
    }
  }
  const storm = sensesPool(mkState({ hour: 14, weather: 'STORM' }));
  assert.ok(storm.includes('rain') && storm.includes('thunder') && storm.includes('wind'), 'storm → rain + thunder + wind');
  assert.equal(storm.includes('rooster'), false, 'no rooster in rain');
  const sunnyDay = sensesPool(mkState({ hour: 10, weather: 'SUNNY', blackout: false }));
  assert.ok(sunnyDay.includes('rooster') && sunnyDay.includes('birds') && sunnyDay.includes('chickens') && sunnyDay.includes('fan'));
  const sunnyNight = sensesPool(mkState({ hour: 23, weather: 'SUNNY', blackout: true }));
  assert.equal(sunnyNight.includes('fan'), false, 'blackout → no inverter fan');
  assert.equal(sunnyNight.includes('rooster'), false, 'no rooster at night');
  assert.ok(sunnyNight.includes('owl') && sunnyNight.includes('drip') && sunnyNight.includes('pour'));
  const sunnyNightPower = sensesPool(mkState({ hour: 23, weather: 'SUNNY', blackout: false }));
  assert.ok(sunnyNightPower.includes('fan'));
});

test('scenes/engine: buildSensesPlan — 3 rounds, deterministic per state+salt, 3 distinct labelled options with the answer inside', () => {
  const st = mkState({ hour: 8, weather: 'HEAVY_RAIN', blackout: false, day: 4, worldSeed: 0x9e3779b9 });
  const before = JSON.stringify(st);
  const p1 = buildSensesPlan(st, { salt: 0 });
  const p2 = buildSensesPlan(st, { salt: 0 });
  assert.deepEqual(p1, p2, 'same state + salt → identical plan');
  assert.equal(JSON.stringify(st), before, 'state is not mutated');
  assert.equal(p1.version, SENSES_VERSION);
  assert.equal(p1.day, 4);
  assert.equal(p1.hour, 8);
  assert.equal(p1.weather, 'HEAVY_RAIN');
  assert.equal(p1.period, 'morning');
  assert.equal(p1.rounds.length, 3);
  assert.equal(p1.cues.length, 3);
  assert.equal(p1.listenMs, SENSES_LISTEN_MS);
  assert.equal(p1.feedbackMs, SENSES_FEEDBACK_MS);
  assert.equal(p1.prerollMs, SENSES_PREROLL_MS);
  assert.deepEqual(p1.cues, p1.rounds.map((r) => r.cue));
  const pool = sensesPool(st);
  assert.equal(new Set(p1.rounds.map((r) => r.id)).size, 3, 'rounds are distinct sounds');
  p1.rounds.forEach((r, i) => {
    assert.ok(pool.includes(r.id), `round ${i + 1} comes from the live pool`);
    assert.equal(r.answer, r.id);
    assert.equal(r.cue, SENSES_SOUNDS[r.id].cue);
    assert.equal(r.labelKey, SENSES_SOUNDS[r.id].labelKey);
    assert.equal(r.options.length, 3, 'three label options');
    const ids = r.options.map((o) => o.id);
    assert.equal(new Set(ids).size, 3, 'options are distinct');
    assert.ok(ids.includes(r.answer), 'the answer is always among the options');
    for (const o of r.options) assert.equal(o.labelKey, SENSES_SOUNDS[o.id].labelKey);
  });
  // A different salt (or the next hour) yields a different session at least once in 10 tries.
  const variants = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((salt) => buildSensesPlan(st, { salt }).rounds.map((r) => r.id).join(',')));
  assert.ok(variants.size >= 2, 'salt varies the session');
  const nextHour = buildSensesPlan({ ...st, clockMin: st.clockMin + 60 }, { salt: 0 });
  assert.equal(nextHour.hour, 9);
  // QA / short-listen overrides clamp cleanly and keep the cue inside the window.
  const q = buildSensesPlan(st, { salt: 3, listenMs: 900, feedbackMs: 400, rounds: 2 });
  assert.equal(q.rounds.length, 2);
  assert.equal(q.listenMs, 900);
  assert.equal(q.feedbackMs, 400);
  assert.ok(q.prerollMs <= 700 && q.prerollMs >= 100, 'preroll stays inside a short listen window');
  assert.equal(buildSensesPlan(st, { listenMs: 5 }).listenMs, 100, 'listenMs clamps to the minimum');
  const many = buildSensesPlan(st, { rounds: 99 });
  assert.ok(many.rounds.length >= 3 && many.rounds.length <= 5 && new Set(many.rounds.map((r) => r.id)).size === many.rounds.length, 'rounds clamps to 1..5 distinct sounds');
});

test('scenes/engine: buildSensesPlan works with a full initial state and never writes to it', () => {
  const state = createInitialState(seed);
  const snapshot = JSON.stringify(state);
  const plan = buildSensesPlan(state, { salt: 1 });
  assert.equal(JSON.stringify(state), snapshot);
  assert.equal(plan.rounds.length, 3);
  assert.equal(plan.day, 1);
  const raw = { settings: null }; // defensive: null-safe
  assert.equal(buildSensesPlan(raw).rounds.length, 3);
  assert.equal(buildSensesPlan(null).rounds.length, 3);
});

test('scenes/engine: module is pure / Node-safe (no DOM, no timers, no audio import)', () => {
  const src = read('../src/scenes/engine.js');
  assert.equal(/\bdocument\b/.test(src), false, 'no document access');
  assert.equal(/\bwindow\b/.test(src), false, 'no window access');
  assert.equal(/setTimeout|setInterval/.test(src), false, 'no timers');
  assert.deepEqual([...src.matchAll(/^import .*$/gm)].map((m) => m[0]), [], 'no imports');
  assert.equal(new RegExp('[\\u0E00-\\u0E7F]').test(src.replace(/\/\/.*$/gm, '')), false, 'no hard-coded Thai strings (labels come from i18n)');
});

test('S59a wiring: sceneLayer phases, index.html overlay slots, CSS, SW, package, i18n', () => {
  const sl = read('../src/ui/sceneLayer.js');
  for (const re of [
    /export function createSceneLayer\(root, deps = \{\}\)/,
    /import \{ t \} from '\.\.\/i18n\.js';/,
    /import \{ buildSensesPlan, SENSES_PREROLL_MS \} from '\.\.\/scenes\/engine\.js';/,
    /phase = 'listen'/,
    /phase = 'ask'/,
    /phase = 'feedback'/,
    /phase = 'done'/,
    /data-action="senses-answer" data-id="\$\{esc\(o\.id\)\}"/,
    /t\('scene\.senses\.doneSub', \{ n: correct, total \}\)/,
    /prefers-reduced-motion/,
    /isOpen: \(\) => open/,
  ]) {
    assert.match(sl, re, `sceneLayer has ${re}`);
  }
  assert.equal(new RegExp('[\\u0E00-\\u0E7F]').test(sl.replace(/\/\/.*$/gm, '')), false, 'no hard-coded Thai strings in sceneLayer');

  const html = read('../index.html');
  for (const b of ['sceneLayer', 'sceneKicker', 'sceneTitle', 'sceneDesc', 'sceneStep', 'sceneTimerBar', 'sceneStage', 'sceneNote', 'sceneClose']) {
    assert.ok(html.includes(`data-b="${b}"`), `index.html slot ${b}`);
  }
  assert.match(html, /<div id="scene-layer" class="scene-layer hidden" data-b="sceneLayer"[^>]*role="dialog" aria-modal="true"/);
  assert.ok(html.includes('./styles/scenes.css'));

  const css = read('../styles/scenes.css');
  assert.match(css, /\.scene-layer \{[\s\S]{0,160}z-index: 190;/);
  assert.match(css, /html\[data-reduce-motion='on'\] \.scene-rings/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /html\[data-density='calm'\] \.card--secondary \{/);

  const sw = read('../sw.js');
  for (const f of ["'./styles/scenes.css'", "'./src/scenes/engine.js'", "'./src/ui/sceneLayer.js'"]) assert.ok(sw.includes(f), `SW PRECACHE lists ${f}`);
  const pkg = JSON.parse(read('../package.json'));
  assert.equal(pkg.scripts['qa:scenes'], 'node scripts/qa/run-scenes.mjs');

  for (const lang of ['th', 'en']) {
    setLang(lang);
    for (const k of [
      'scene.senses.kicker', 'scene.senses.title', 'scene.senses.desc', 'scene.senses.listen', 'scene.senses.ask',
      'scene.senses.correct', 'scene.senses.wrong', 'scene.senses.doneTitle', 'scene.senses.doneSub',
      'scene.senses.close', 'scene.senses.quit', 'scene.senses.muted',
    ]) {
      assert.equal(hasKey(k), true, `${k} exists`);
      const txt = tIn(lang, k);
      assert.ok(txt.length > 0 && !txt.includes(k), `${k} has ${lang} text`);
    }
    assert.ok(tIn(lang, 'scene.senses.doneSub').includes('{n}') && tIn(lang, 'scene.senses.doneSub').includes('{total}'));
    assert.ok(tIn(lang, 'scene.senses.correct').includes('{name}') && tIn(lang, 'scene.senses.wrong').includes('{name}'));
  }
  setLang('th');
  assert.equal(tIn('th', 'life.act.senses'), 'หลับตาฟัง (SENSES)');
  assert.equal(tIn('th', 'top.calm'), 'โหมดโฟกัส (ซ่อนการ์ดรอง)');
  assert.equal(tIn('en', 'settings.calmRow'), 'Focus mode (hide secondary cards)');
});

test('S59a wiring: main.js pauses the loop, guards auto-popups, routes Esc / gamepad / Tab / clicks', () => {
  const main = read('../src/main.js');
  assert.match(main, /import \{ createSceneLayer \} from '\.\/ui\/sceneLayer\.js';/);
  assert.match(main, /const sceneLayer = createSceneLayer\([\s\S]{0,340}isMuted: \(\) => !!\(state && state\.settings && state\.settings\.muted\),/);
  assert.match(main, /  openSenses\(\) \{[\s\S]{0,1400}sceneLayer\.openSenses\(state, \{/);
  assert.match(main, /  closeSenses\(\) \{[\s\S]{0,320}sceneLayer\.close\(\);/);
  assert.match(main, /case 'open-senses':[\s\S]{0,120}actions\.openSenses\(\);/);
  assert.match(main, /case 'scene-close':\s*\n\s*actions\.closeSenses\(\);/);
  assert.match(main, /case 'senses-answer':\s*\n\s*sceneLayer\.answer\(el\.dataset\.id\);/);
  assert.match(main, /const modalPaused = [^\n]*\|\| sceneLayer\.isOpen\(\);/);
  assert.equal((main.match(/!sceneLayer\.isOpen\(\) &&\r?\n\s*!titleVisible\(\)/g) || []).length, 4, 'AI report / knock / intruder / decision wait for the overlay');
  assert.match(main, /: sceneLayer\.isOpen\(\)\s*\n\s*\? document\.getElementById\('scene-layer'\)/);
  assert.match(main, /const sceneOpen = sceneLayer\.isOpen\(\);/);
  assert.equal((main.match(/else if \(sceneOpen\) actions\.closeSenses\(\);/g) || []).length, 2, 'gamepad back + pause close the overlay first');
  assert.match(main, /if \(modalOpen \|\| titleOpen \|\| prologueOpen \|\| sceneOpen\) return;/);
  assert.match(main, /const trapSel = sceneLayer\.isOpen\(\) \? '#scene-layer' : shell && shell\.isModalOpen\(\) \? '#modal-root' : null;/);
  assert.match(main, /if \(sceneLayer\.isOpen\(\)\) \{\s*\n\s*if \(e\.key === 'Escape'\) \{\s*\n\s*e\.preventDefault\(\);\s*\n\s*actions\.closeSenses\(\);/);
  assert.match(main, /!\(shell && shell\.isModalOpen\(\)\) &&\s*\n\s*!sceneLayer\.isOpen\(\)/);
  // The overlay never survives boot/write paths: state is untouched by open/close (no state writes in openSenses/closeSenses).
  const openAt = main.indexOf('  openSenses() {');
  const closeEnd = main.indexOf('  /** S59c: calm console toggle');
  const body = main.slice(openAt, closeEnd);
  assert.equal(/state\.[a-zA-Z.\[\]]+\s*=[^=]/.test(body), false, 'openSenses/closeSenses never write state');
  assert.equal(/\bsaveNow\(|\bsaveState\(/.test(body), false, 'openSenses/closeSenses never save the run');
  assert.equal(SAVE_VERSION, 1);
});

test('S59c: uiDensity is a device pref only (never in DEVICE_SETTING_KEYS / save.settings), default full', () => {
  assert.equal(DEFAULT_PREFS.uiDensity, 'full');
  assert.equal(DEVICE_SETTING_KEYS.includes('uiDensity'), false);
  assert.equal(clampPrefs({ uiDensity: 'calm' }).uiDensity, 'calm');
  assert.equal(clampPrefs({ uiDensity: 'full' }).uiDensity, 'full');
  assert.equal(clampPrefs({ uiDensity: 'tiny' }).uiDensity, 'full');
  assert.equal(clampPrefs({ uiDensity: 1 }).uiDensity, 'full');
  assert.equal(clampPrefs(null).uiDensity, 'full');
  const state = createInitialState(seed);
  const p = prefsFromSettings(state.settings);
  assert.equal(p.uiDensity, 'full', 'prefsFromSettings returns the default (save.settings has no such field)');
  applyPrefsToState(state, { ...p, uiDensity: 'calm' });
  assert.equal('uiDensity' in state.settings, false, 'applyPrefsToState does not write uiDensity into save.settings');
  assert.equal(state.meta.saveVersion, 1);
  assert.equal(SAVE_KEY, 'sovereign-origin-os.save.v1');
});

test('S59c wiring: topbar + settings toggles, LIFE entry, focus icon, secondary cards in every tab, main apply/toggle/persist', () => {
  const main = read('../src/main.js');
  assert.match(main, /import \{[^}]*DEFAULT_PREFS \} from '\.\/settingsPrefs\.js';/);
  assert.match(main, /function applyDensity\(\) \{[\s\S]{0,260}document\.documentElement\.dataset\.density = 'calm';[\s\S]{0,80}else delete document\.documentElement\.dataset\.density;/);
  assert.match(main, /  toggleDensity\(\) \{[\s\S]{0,420}const next = prefs\.uiDensity === 'calm' \? 'full' : 'calm';[\s\S]{0,420}savePrefs\(prefs\);[\s\S]{0,120}applyDensity\(\);[\s\S]{0,120}syncSettingsModal\(\);/);
  assert.match(main, /case 'toggle-density':[\s\S]{0,80}actions\.toggleDensity\(\);/);
  assert.match(main, /next\.uiDensity = prefs && prefs\.uiDensity \? prefs\.uiDensity : DEFAULT_PREFS\.uiDensity;[\s\S]{0,80}prefs = clampPrefs\(next\);[\s\S]{0,40}savePrefs\(prefs\);/);
  assert.equal((main.match(/^\s*applyDensity\(\);/gm) || []).length, 3, 'applyDensity() calls: toggleDensity + resetSettings + boot');
  assert.match(main, /applyReduceMotion\(\);\s*\n\s*applyDensity\(\);\s*\n\s*lastSpeed = /);
  assert.match(main, /applyReduceMotion\(\);\s*\n\s*applyDensity\(\);\s*\n\s*buildUI\(\);/);

  const shell = read('../src/ui/shell.js');
  assert.match(shell, /<button class="icon-btn" data-action="toggle-density" data-b="densityBtn" title="\$\{t\('top\.calm'\)\}" aria-label="\$\{t\('top\.calm'\)\}" aria-pressed="false">\$\{icon\('focus'\)\}<\/button>/);
  assert.match(shell, /densityBtn: topbar\.querySelector\('\[data-b="densityBtn"\]'\)/);
  assert.match(shell, /dataset\.density === 'calm'/);
  const dom = read('../src/ui/dom.js');
  assert.match(dom, /  focus: '<path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3"\/><circle cx="12" cy="12" r="3"\/>',/);

  const ui = read('../src/ui/settings.js');
  assert.match(ui, /data-action="toggle-density" data-b="settings-b-density" aria-pressed="\$\{calm \? 'true' : 'false'\}"/);
  assert.match(ui, /const calm = typeof document !== 'undefined' && !!document\.documentElement && document\.documentElement\.dataset\.density === 'calm';/);
  assert.match(ui, /toggle\('density', typeof document !== 'undefined' && !!document\.documentElement && document\.documentElement\.dataset\.density === 'calm'\);/);

  const life = read('../src/ui/lifeOps.js');
  assert.match(life, /<button class="btn btn-ghost btn-sm btn-block senses-open" data-action="open-senses" data-b="sensesBtn">\$\{icon\('focus'\)\}\$\{t\('life\.act\.senses'\)\}<\/button>/);

  const want = { 'src/ui/command.js': 3, 'src/ui/energy.js': 1, 'src/ui/farm.js': 2, 'src/ui/warRoom.js': 1, 'src/ui/ai.js': 1, 'src/ui/lifeOps.js': 4 };
  for (const [rel, n] of Object.entries(want)) {
    const src = read('../' + rel);
    const got = (src.match(/<section class="card card--secondary/g) || []).length;
    assert.equal(got, n, `${rel} tags ${n} secondary card(s)`);
  }
  // Primary LIFE cards stay visible in calm mode: wellbeing (act) + settings (not tagged).
  const lifeCards = [...life.matchAll(/<section class="card([^"]*)"/g)].map((m) => m[1]);
  assert.equal(lifeCards.length, 6, 'LIFE has 6 cards total');
  assert.equal(lifeCards.filter((c) => c.includes('card--secondary')).length, 4, 'LIFE tags 4 secondary cards');
  assert.equal(lifeCards.filter((c) => !c.includes('card--secondary')).length, 2, 'LIFE keeps 2 primary cards (wellbeing + settings)');
  // LIFE senses button sits inside the wellbeing (act) card, before the act preview.
  assert.ok(life.indexOf('data-b="sensesBtn"') > life.indexOf("t('life.act.meditate')") && life.indexOf('data-b="sensesBtn"') < life.indexOf('data-b="actPreview"'));
});
