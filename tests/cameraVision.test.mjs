// tests/cameraVision.test.mjs — S18b: CAM-01 AI VISION target model, hit-testing and action allowlist.
// Pure checks: determinism, readiness gates (camera + AI node), static/live/clip/night targets,
// privacy (no hidden visitor/egg data leaks), project↔unproject, tutorial locks, immutability,
// i18n TH/EN, SAVE_VERSION and source guards.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSeed } from '../src/seed.js';
import { createInitialState, SAVE_VERSION } from '../src/state.js';
import { camSchedule, camEventAt, nightEggAt, camViewParams, camProject, camUnproject } from '../src/camera.js';
import { startTutorial, endTutorial } from '../src/tutorial.js';
import { visionReady, visionTargets, hitTestVision, visionActionAllowed } from '../src/cameraVision.js';
import { setLang, t, hasKey } from '../src/i18n.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const seed = await loadSeed();

const SEED = 0x518b01;

/** A ready state: CAMERAS on, AI_NODE on, no blackout, given world seed and clock. */
function readyState(clockMin) {
  const st = createInitialState(seed, { seedInt: 0x518b02 });
  st.meta.worldSeed = SEED;
  st.energy.relays.CAMERAS.on = true;
  st.energy.relays.AI_NODE.on = true;
  st.energy.inverter.blackout = false;
  st.crisis.active = null;
  st.clockMin = clockMin;
  return st;
}

function firstVisitorClock() {
  const sched = camSchedule(SEED, 2);
  const ev = sched.find((e) => e.kind === 'visitor');
  assert.ok(ev, 'day 2 has a visitor event');
  return { clockMin: 1440 + ev.startMin + Math.floor(ev.durMin / 2), ev };
}

function firstEggClock() {
  for (let d = 1; d <= 60; d++) {
    for (let m = 0; m < 240; m++) {
      const clock = (d - 1) * 1440 + m;
      const egg = nightEggAt(SEED, clock);
      if (egg) return { clockMin: clock, egg };
    }
  }
  return null;
}

test('s18b: visionReady needs both a live camera feed and a running AI node', () => {
  const st = readyState(360);
  assert.equal(visionReady(st), true);
  st.energy.relays.CAMERAS.on = false;
  assert.equal(visionReady(st), false, 'no camera → not ready');
  st.energy.relays.CAMERAS.on = true;
  st.energy.relays.AI_NODE.on = false;
  assert.equal(visionReady(st), false, 'AI off → not ready');
  st.energy.relays.AI_NODE.on = true;
  st.energy.inverter.blackout = true;
  assert.equal(visionReady(st), false, 'blackout kills both the feed and the AI node');
  assert.equal(visionReady(null), false);
  assert.equal(visionReady({}), false);
});

test('s18b: static targets appear only when ready and stay deterministic', () => {
  const st = readyState(360);
  const a = visionTargets(st, { w: 800, h: 450, t: 5 });
  const b = visionTargets(st, { w: 800, h: 450, t: 5 });
  assert.deepEqual(a, b, 'same state + clock + paint time → identical targets');
  const ids = a.map((x) => x.id);
  for (const id of ['obj_greenhouse', 'obj_tank', 'obj_shed', 'obj_bed_l', 'obj_bed_r', 'obj_gate']) {
    assert.ok(ids.includes(id), `${id} is present`);
  }
  assert.ok(ids.some((id) => id.startsWith('obj_livestock_')), 'livestock targets exist');
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  for (const tg of a) {
    assert.ok(tg.labelKey && tg.descKey, `${tg.id} has label + desc keys`);
    assert.ok(tg.sceneRect.w > 0 && tg.sceneRect.h > 0, `${tg.id} has a positive rect`);
    assert.ok(Number.isFinite(tg.anchor.x) && Number.isFinite(tg.anchor.y), `${tg.id} has an anchor`);
    assert.ok(tg.actions.some((x) => x.id === 'close'), `${tg.id} can always be closed`);
  }
  // Turning the camera or the model off hides every target.
  const camOff = readyState(360);
  camOff.energy.relays.CAMERAS.on = false;
  assert.deepEqual(visionTargets(camOff, { w: 800, h: 450, t: 5 }), []);
  const aiOff = readyState(360);
  aiOff.energy.relays.AI_NODE.on = false;
  assert.deepEqual(visionTargets(aiOff, { w: 800, h: 450, t: 5 }), []);
});

test('s18b: a live visitor becomes a person target with confidence from camDetect', () => {
  const { clockMin, ev } = firstVisitorClock();
  const st = readyState(clockMin);
  st.visitors = { event: { id: ev.id, deadlineClock: clockMin + 30 } };
  const targets = visionTargets(st, { w: 800, h: 450, t: 6 });
  const person = targets.find((x) => x.id === 'person_visitor');
  assert.ok(person, 'live visitor target exists');
  assert.equal(person.kind, 'person');
  assert.equal(person.labelKey, 'vision.kind.visitor');
  assert.ok(person.confidence > 0.5 && person.confidence <= 1, 'confidence derived from camDetect');
  // a waiting visitor enables the decision-card action
  assert.ok(person.actions.some((x) => x.id === 'focusCard'), 'focusCard offered while a visitor waits');
  // no hidden persona data leaks into the target
  const json = JSON.stringify(person);
  for (const secret of ['intent', 'visitorId', 'trait']) assert.ok(!json.includes(secret), `person target hides ${secret}`);
  // without a waiting stay, focusCard disappears
  st.visitors = { event: null };
  const solo = visionTargets(st, { w: 800, h: 450, t: 6 }).find((x) => x.id === 'person_visitor');
  assert.ok(solo && !solo.actions.some((x) => x.id === 'focusCard'), 'no card action without a waiting stay');
});

test('s18b: a clip drives the live figure by CLIP progress and suppresses the live event/egg', () => {
  const { clockMin, ev } = firstVisitorClock();
  const st = readyState(clockMin);
  const live = camEventAt(SEED, clockMin);
  assert.ok(live, 'there is a live event at this clock');
  const clip = { ev, progress: 0.2 };
  const targets = visionTargets(st, { w: 800, h: 450, t: 7, clip });
  const persons = targets.filter((x) => x.kind === 'person');
  assert.ok(persons.length >= 1, 'clip person target exists');
  assert.ok(!targets.some((x) => x.id === 'obj_egg'), 'no night egg target during clip playback');
  // The clip person sits at progress 0.2 regardless of the live clock.
  const pLive = camEventAt(SEED, clockMin).progress;
  assert.notEqual(pLive, 0.2);
  const at02 = targets.find((x) => x.id === 'person_visitor');
  const at08 = visionTargets(st, { w: 800, h: 450, t: 7, clip: { ev, progress: 0.8 } }).find((x) => x.id === 'person_visitor');
  assert.ok(at02 && at08 && at02.anchor.x !== at08.anchor.x, 'sceneRect follows clip progress');
});

test('s18b: the night shape is an uncertain target that never reveals which egg it is', () => {
  const found = firstEggClock();
  assert.ok(found, 'a night egg exists within 60 days');
  const st = readyState(found.clockMin);
  const targets = visionTargets(st, { w: 640, h: 360, t: 3 });
  const egg = targets.find((x) => x.id === 'obj_egg');
  assert.ok(egg, 'night egg target exists');
  assert.equal(egg.kind, 'uncertain');
  assert.ok(egg.confidence <= 0.55, 'low confidence — it is only a shape');
  const json = JSON.stringify(egg).toLowerCase();
  for (const secret of ['eggkind', 'eyes', 'lamp', 'figure']) assert.ok(!json.includes(secret), `egg target hides ${secret}`);
});

test('s18b: hit-testing prefers the smallest containing rect, then the nearest anchor within the pad', () => {
  const box = (x, y, w, h) => ({ id: `${x}-${y}`, sceneRect: { x, y, w, h }, anchor: { x: x + w / 2, y: y + h / 2 } });
  const big = box(0, 0, 200, 100);
  const small = box(40, 30, 30, 20);
  const targets = [big, small];
  assert.equal(hitTestVision(targets, { x: 45, y: 35 }), small, 'inside both → smaller wins');
  assert.equal(hitTestVision(targets, { x: 10, y: 10 }), big, 'inside only the big rect');
  assert.equal(hitTestVision(targets, { x: 300, y: 300 }), null, 'far from every target');
  // near the anchor of a tiny rect (outside it) still snaps within the pad
  const tiny = { id: 'tiny', sceneRect: { x: 500, y: 500, w: 2, h: 2 }, anchor: { x: 501, y: 501 } };
  assert.equal(hitTestVision([tiny], { x: 516, y: 501 }, 18), tiny, 'anchor snap within pad');
  assert.equal(hitTestVision([tiny], { x: 540, y: 501 }, 18), null, 'outside the pad → miss');
  assert.equal(hitTestVision(targets, null), null);
});

test('s18b: camViewParams / camProject / camUnproject round-trip the scene transform', () => {
  const view = camViewParams(800, 450, { zoom: 1.08, roll: 0.02, panX: 0.01, panY: -0.015, shake: 0.002 }, 12.5);
  assert.equal(view.w, 800);
  assert.equal(view.h, 450);
  assert.ok(Number.isFinite(view.shx) && Number.isFinite(view.shy));
  for (const p of [{ x: 10, y: 20 }, { x: 400, y: 225 }, { x: 790, y: 440 }]) {
    const screen = camProject(p, view);
    const back = camUnproject(screen, view);
    assert.ok(Math.abs(back.x - p.x) < 1e-6, `x round-trip (${p.x})`);
    assert.ok(Math.abs(back.y - p.y) < 1e-6, `y round-trip (${p.y})`);
  }
  // Centre maps to centre when there is no pan/shake.
  const flat = camViewParams(200, 100, { zoom: 1, roll: 0, panX: 0, panY: 0, shake: 0 }, 0);
  assert.deepEqual(camProject({ x: 100, y: 50 }, flat), { x: 100, y: 50 });
});

test('s18b: actions are read-only and respect tutorial tab locks', () => {
  const st = readyState(360);
  assert.equal(visionActionAllowed('close', st), true, 'close always allowed');
  assert.equal(visionActionAllowed('goFarm', st), true);
  assert.equal(visionActionAllowed('goEnergy', st), true);
  assert.equal(visionActionAllowed('focusCard', st), false, 'no card without a waiting visitor');
  assert.equal(visionActionAllowed('bogus', st), false);
  startTutorial(st, 'basic'); // step 0 unlocks only COMMAND
  assert.equal(visionActionAllowed('goFarm', st), false, 'farm locked by the tutorial');
  assert.equal(visionActionAllowed('goEnergy', st), false, 'energy locked by the tutorial');
  assert.equal(visionActionAllowed('close', st), true);
  const locked = visionTargets(st, { w: 800, h: 450, t: 5 });
  const gh = locked.find((x) => x.id === 'obj_greenhouse');
  assert.ok(gh, 'targets are still listed while locked');
  assert.equal(gh.actions.find((x) => x.id === 'goFarm').enabled, false, 'locked tab action is disabled');
  endTutorial(st);
  assert.equal(visionActionAllowed('goFarm', st), true, 'unlocked after the tutorial ends');
});

test('s18b: building targets never mutates state and the save version is unchanged', () => {
  assert.equal(SAVE_VERSION, 1);
  const { clockMin } = firstVisitorClock();
  const st = readyState(clockMin);
  const before = JSON.stringify(st);
  const targets = visionTargets(st, { w: 800, h: 450, t: 6 });
  hitTestVision(targets, { x: 400, y: 300 }, 18);
  assert.equal(JSON.stringify(st), before, 'pure read-only model');
});

test('s18b: i18n keys exist in TH + EN with interpolation and no leftover braces', () => {
  const keys = [
    'vision.toast.title',
    'vision.toast.body',
    'vision.toast.off',
    'vision.toast.arm',
    'vision.toast.close',
    'vision.bar.idle',
    'vision.bar.active',
    'vision.canvasLabel',
    'vision.dock.title',
    'vision.lost',
    'vision.tag.object',
    'vision.tag.person',
    'vision.tag.uncertain',
    'vision.tag.lost',
    'vision.kind.greenhouse',
    'vision.kind.tank',
    'vision.kind.shed',
    'vision.kind.beds',
    'vision.kind.gate',
    'vision.kind.livestock',
    'vision.kind.egg',
    'vision.kind.worker',
    'vision.kind.passerby',
    'vision.kind.visitor',
    'vision.kind.observer',
    'vision.kind.intruder',
    'vision.desc.greenhouse',
    'vision.desc.tank',
    'vision.desc.shedOn',
    'vision.desc.shedOff',
    'vision.desc.beds',
    'vision.desc.gateWait',
    'vision.desc.gateClear',
    'vision.desc.livestock',
    'vision.desc.egg',
    'vision.desc.worker',
    'vision.desc.passerby',
    'vision.desc.visitor',
    'vision.desc.observer',
    'vision.desc.intruder',
    'vision.desc.lost',
    'vision.act.farm',
    'vision.act.energy',
    'vision.act.card',
    'vision.act.close',
    'vision.msg.miss',
    'vision.msg.noSignal',
    'vision.msg.aiOff',
    'vision.msg.armFirst',
    'vision.msg.locked',
  ];
  for (const k of keys) {
    assert.equal(hasKey(k), true, `${k} exists`);
    setLang('th');
    const th = t(k, { name: 'X', p: 90, n: 3, l: 620, cap: 1000, avg: 55, ready: 1, m: 12, qty: 60 });
    setLang('en');
    const en = t(k, { name: 'X', p: 90, n: 3, l: 620, cap: 1000, avg: 55, ready: 1, m: 12, qty: 60 });
    assert.ok(th && en && th !== k && en !== k, `${k} translated`);
    assert.ok(!/[{}]/.test(th) && !/[{}]/.test(en), `${k} params replaced`);
  }
  setLang('th');
});

test('s18b: source guards — pure module, wired modules, offline precache and QA script', () => {
  const src = read('src/cameraVision.js');
  assert.ok(!/Math\.random|Date\.now|performance\.now/.test(src), 'no wall-clock/random in the pure model');
  assert.ok(!/\bstate\.[A-Za-z_$][\w$]*\s*=/.test(src), 'never assigns into the game state');
  assert.ok(!/from '\.\/(simulation|rules|cyberImpact)\.js'/.test(src), 'no sim/rules imports');
  assert.match(src, /export function visionReady\(/);
  assert.match(src, /export function visionTargets\(/);
  assert.match(src, /export function hitTestVision\(/);
  assert.match(src, /export function visionActionAllowed\(/);

  assert.match(read('src/ui/charts.js'), /drawVisionOverlay\(/);
  assert.match(read('src/ui/charts.js'), /camViewParams\(/);
  const wr = read('src/ui/warRoom.js');
  assert.match(wr, /visionToast/);
  assert.match(wr, /hitTestVision\(/);
  assert.match(wr, /onEnter\(state\)/);
  const m = read('src/main.js');
  assert.match(m, /visionGo\(tab\)/);
  assert.match(m, /visionFocusCard\(\)/);
  assert.match(m, /visionClose\(\)/);
  assert.match(m, /prev\.onLeave\(state\)/);

  assert.match(read('sw.js'), /'\.\/src\/cameraVision\.js'/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['qa:s18b'], 'node scripts/qa/run-s18b.mjs');
  const css = read('styles/components.css');
  assert.match(css, /\.vision-toast \{/);
  assert.match(css, /\.vision-flash \{/);
  assert.match(css, /\.sr-only \{/);
  assert.ok(!/cameraVision|visionTargets/.test(read('scripts/balance-sim.mjs')), 'S18b stays out of the canonical sim');
});
