// tests/s18a.test.mjs — S18a: KNOCK DECISION popup (image + explanation + buttons, pauses time).
// Pure checks: i18n keys (TH/EN), porch-light helper, unchanged knock resolution, save version,
// module/wiring/source guards that keep the popup single-layer and hidden-variant-safe.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState, SAVE_VERSION } from '../src/state.js';
import { setLang, t, hasKey } from '../src/i18n.js';
import {
  homeSchedule,
  defaultHomeState,
  homePorchLightsOn,
  stepHomeEvents,
  homeChoose,
} from '../src/homeEvents.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const seed = await loadSeed();

const KEYS = [
  'home.knock.kicker',
  'home.knock.timeLeft',
  'home.knock.canvasLabel',
  'home.knock.canvasCam',
  'home.knock.canvasMotion',
  'home.knock.canvasLightOn',
  'home.knock.canvasLightOff',
  'home.knock.canvasKnocks',
  'home.knock.canvasClock',
  'home.knock.sensorOn',
  'home.knock.sensorOff',
  'home.knock.sensorNote',
  'home.knock.openSub',
  'home.knock.talkSub',
  'home.knock.ignoreSub',
  'home.knock.later',
];

test('s18a: popup i18n keys exist in TH + EN, filled, with distinct languages', () => {
  for (const k of KEYS) {
    assert.equal(hasKey(k), true, `${k} exists`);
    setLang('th');
    const th = t(k, { m: 12, day: 4, hm: '00:42' });
    setLang('en');
    const en = t(k, { m: 12, day: 4, hm: '00:42' });
    assert.ok(th.length > 4, `${k} TH filled`);
    assert.ok(en.length > 4, `${k} EN filled`);
    assert.ok(!/[{}]/.test(th) && !/[{}]/.test(en), `${k} params replaced`);
    assert.notEqual(th, en, `${k} has a real translation`);
  }
  setLang('th');
  assert.match(t('home.knock.timeLeft', { m: 12 }), /12/);
  assert.match(t('home.knock.canvasClock', { day: 4, hm: '00:42' }), /4.*00:42/);
  // the three choice subtitles are general advice; they never label the visitor as the specific hidden persona
  const subs = ['open', 'talk', 'ignore'].map((id) => t(`home.knock.${id}Sub`)).join(' ');
  assert.ok(!/เพื่อนบ้าน|คนแปลกหน้า|neighbor|stranger/i.test(subs), 'subtitles never identify the hidden visitor as neighbor or stranger');
});

test('s18a: homePorchLightsOn follows the real LIGHTS relay and blackout state', () => {
  const st = createInitialState(seed, { seedInt: 0x518a01 });
  st.energy.relays.LIGHTS.on = false;
  st.energy.inverter.blackout = false;
  assert.equal(homePorchLightsOn(st), false);
  st.energy.relays.LIGHTS.on = true;
  assert.equal(homePorchLightsOn(st), true);
  st.energy.inverter.blackout = true;
  assert.equal(homePorchLightsOn(st), false, 'blackout turns the porch light off');
  assert.equal(homePorchLightsOn(null), false);
  assert.equal(homePorchLightsOn({}), false);
});

test('s18a: knock resolution is unchanged and the popup adds no persisted state', () => {
  assert.equal(SAVE_VERSION, 1);
  const ws = 424242;
  let sched = null;
  for (let d = 3; d <= 200 && !sched; d++) sched = homeSchedule(ws, d).find((e) => e.kind === 'knock' && e.variant === 'neighbor');
  assert.ok(sched, 'a neighbor knock exists for this world');
  const st = createInitialState(seed, { seedInt: 0x518a02 });
  st.meta.worldSeed = ws;
  st.home = defaultHomeState();
  st.crisis.active = null;
  st.energy.inverter.blackout = false;
  st.energy.relays.LIGHTS.on = false;
  st.clockMin = sched.startAbs;
  const events = [];
  stepHomeEvents(st, seed, events);
  assert.equal(st.home.event.kind, 'knock');
  assert.equal(st.home.event.step, 'decide');
  assert.equal(homePorchLightsOn(st), false);
  assert.ok(events.some((e) => e.type === 'alert' && String(e.alert.event_key).startsWith('HOME_START:knock')));
  const parts0 = st.home.parts;
  const res = homeChoose(st, seed, 'talk');
  assert.equal(res.ok, true);
  assert.equal(res.done, true);
  assert.equal(st.home.event, null);
  assert.equal(st.home.log[0].choice, 'talk');
  assert.equal(st.home.log[0].variant, 'neighbor');
  assert.equal(st.home.parts, parts0 + 1);

  // an old save without any popup flag hydrates to the same home state; the popup is never stored
  const raw = JSON.parse(JSON.stringify(st));
  delete raw.settings.knockPopup;
  const h = hydrateState(raw, seed);
  assert.equal(h.home.event, null);
  assert.equal(h.settings.knockPopup, undefined);
});

test('s18a: popup module — Canvas 2D scene, real choice actions, decide-later, focus trap, reduce motion, no variant leak', () => {
  const src = read('src/ui/knockDecision.js');
  assert.match(src, /export function createKnockDecision\(modalRoot\)/);
  assert.match(src, /getContext\('2d'\)/);
  assert.match(src, /function drawScene\(/);
  assert.match(src, /homePorchLightsOn\(state\)/);
  assert.match(src, /data-action="home-choice"/);
  assert.match(src, /data-action="knock-later"/);
  assert.match(src, /role="dialog" aria-modal="true"/);
  assert.match(src, /aria-label="\$\{esc\(t\('home\.knock\.canvasLabel'\)\)\}"/);
  assert.match(src, /addEventListener\('keydown', keyHandler, true\)/);
  assert.match(src, /e\.key !== 'Tab'/);
  assert.match(src, /isReduced\(state\)/);
  assert.match(src, /has-knock-modal/);
  // S26: the RESULT phase lives in the same single layer (no second modal anywhere)
  assert.match(src, /function showResult\(state, entry\)/);
  assert.match(src, /data-knock="result"/);
  assert.match(src, /data-action="knock-result-ok"/);
  assert.ok(!/\.variant\b/.test(src), 'popup never reads the hidden knock variant');
  assert.ok(!/neighbor|stranger|thief/i.test(src), 'canvas copy never names a hidden variant');
});

test('s18a: main wiring — auto-open only when safe, time pauses via modal layer, choice and decide-later close it', () => {
  const m = read('src/main.js');
  assert.match(m, /import \{ createKnockDecision \} from '\.\/ui\/knockDecision\.js';/);
  assert.match(m, /const knockDecision = createKnockDecision\(/);
  assert.match(m, /function canAutoOpenKnock\(\)/);
  assert.match(m, /ev\.kind === 'knock'/);
  assert.match(m, /ev\.step === 'decide'/);
  assert.match(m, /state\.status === 'playing'/);
  assert.match(m, /!crisisNeedsDecision\(\)/);
  assert.match(m, /!tutorialActive\(state\)/);
  assert.match(m, /\/\/ S18a: pop the decision card[\s\S]{0,160}if \(canAutoOpenKnock\(\)\) openKnockNow\(\);/);
  assert.match(m, /function openKnockNow\(\)[\s\S]{0,420}modalKind = 'knock';[\s\S]{0,80}acc = 0;/);
  assert.match(m, /else if \(modalKind === 'knock'\) \{[\s\S]{0,280}knockDecision\.close\(\);[\s\S]{0,60}modalKind = null;/);
  assert.match(m, /case 'knock-later':\s+actions\.closeModal\(\);/);
  assert.match(m, /if \(modalKind === 'knock' && knockDecision && knockDecision\.isOpen\(\)\) \{\s+knockDecision\.close\(\);\s+modalKind = null;/);
  // S26: every arrival surfaces again — a deferred knock re-opens from the loop flush
  assert.match(m, /const kNow = activeKnockKey\(\);/);
  assert.match(m, /kNow !== dismissedKnockKey && canAutoOpenKnock\(\)\) openKnockNow\(\)/);
  assert.match(m, /if \(knockDeciding\) dismissedKnockKey = activeKnockKey\(\);/);
});

test('s18a: styles, offline precache, modal exception, QA script and canonical sim guard', () => {
  const css = read('styles/components.css');
  for (const sel of ['.modal.knock-modal {', '.knock-canvas {', '.knock-choices {', '.knock-choice {', '.knock-choice-s {', '.knock-sensor {', 'body.has-knock-modal {']) {
    assert.ok(css.includes(sel), `components.css has ${sel}`);
  }
  assert.match(read('sw.js'), /'\.\/src\/ui\/knockDecision\.js'/);
  assert.match(read('AGENTS.md'), /AI REPORT modal\*\* และ \*\*KNOCK DECISION popup\*\*/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['qa:s18a'], 'node scripts/qa/run-s18a.mjs');
  assert.ok(existsSync(join(ROOT, 'scripts/qa/run-s18a.mjs')));
  const qa = read('scripts/qa/run-s18a.mjs');
  assert.match(qa, /getImageData/);
  assert.match(qa, /knock-later/);
  assert.match(qa, /home-choice/);
  assert.match(qa, /reduceMotion/);
  assert.match(qa, /1280, 800/);
  assert.match(qa, /1920, 1080/);
  assert.ok(!/knockDecision|homePorchLightsOn|knock-modal/.test(read('scripts/balance-sim.mjs')), 'popup stays out of the canonical sim');
});
