// tests/s74Outcomes.test.mjs — S74 visible consequences (read-only views over the existing state):
// pantry ledger per item, freezer melting status + series, repair progress/time, operator stress
// signal, epilogue variants with real run stats. No balance formula and no save field changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadSeed } from '../src/seed.js';
import { createInitialState, summarizeRun, SAVE_VERSION } from '../src/state.js';
import { LEAK_STEP_MIN } from '../src/homeEvents.js';
import {
  PANTRY_STOCK,
  pantryItems,
  freezerView,
  repairProgress,
  operatorSignal,
  epiloguePick,
  EPILOGUE_VARIANT_IDS,
} from '../src/outcomes.js';
import { hasKey, tIn } from '../src/i18n.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const seed = await loadSeed();
const mk = () => createInitialState(seed, { seedInt: 0x516c74 });

test('s74: pantry ledger splits real stock into items and sums to kcalDry + kcalFresh', () => {
  const st = mk();
  st.food.kcalDry = 66000;
  st.food.kcalFresh = 26400;
  st.food.spoilageRate = 0;
  st.freezer.tempC = 4;
  const items = pantryItems(st);
  assert.equal(items.length, 6);
  assert.equal(PANTRY_STOCK.length, 6);
  assert.deepEqual(items.map((i) => i.id), ['rice', 'beans', 'dry_other', 'greens', 'eggs', 'protein']);
  const drySum = Math.round(PANTRY_STOCK.filter((p) => p.kind === 'dry').reduce((a, p) => a + p.share, 0) * 100);
  const freshSum = Math.round(PANTRY_STOCK.filter((p) => p.kind === 'fresh').reduce((a, p) => a + p.share, 0) * 100);
  assert.equal(drySum, 100);
  assert.equal(freshSum, 100);
  const total = items.reduce((a, i) => a + i.kcal, 0);
  assert.ok(Math.abs(total - (st.food.kcalDry + st.food.kcalFresh)) <= 6, `sum ${total}`);
  assert.equal(items.find((i) => i.id === 'rice').kcal, 33000);
  assert.equal(items.find((i) => i.id === 'greens').kcal, Math.round(26400 * 0.35));
  for (const i of items) {
    assert.equal(i.statusKey, i.kind === 'dry' ? 'food.status.dry' : 'food.status.fresh');
    assert.equal(i.lossPerDayKcal, 0);
    assert.ok(hasKey(i.nameKey) && hasKey(i.statusKey));
  }
});

test('s74: fresh items show real spoilage per day and condition follows the freezer temperature', () => {
  const st = mk();
  st.food.kcalDry = 50000;
  st.food.kcalFresh = 20000;
  st.food.spoilageRate = 0.12;
  st.freezer.tempC = 9.5;
  st.freezer.spoilC = 8;
  st.freezer.criticalC = 12;
  let fresh = pantryItems(st).filter((i) => i.kind === 'fresh');
  for (const i of fresh) {
    assert.equal(i.status, 'spoiling');
    assert.equal(i.statusKey, 'food.status.spoiling');
    assert.equal(i.lossPerDayKcal, Math.round(i.kcal * 0.12));
    assert.ok(i.lossPerDayKcal > 0);
  }
  st.freezer.tempC = 13;
  fresh = pantryItems(st).filter((i) => i.kind === 'fresh');
  for (const i of fresh) assert.equal(i.status, 'critical');
  st.freezer.tempC = 13;
  st.food.kcalFresh = 0;
  st.food.spoilageRate = 0;
  fresh = pantryItems(st).filter((i) => i.kind === 'fresh');
  for (const i of fresh) {
    assert.equal(i.status, 'empty');
    assert.equal(i.kcal, 0);
    assert.equal(i.lossPerDayKcal, 0);
  }
  // inputs are never mutated
  const before = JSON.stringify(st);
  pantryItems(st);
  assert.equal(JSON.stringify(st), before);
});

test('s74: freezerView — melting flag, tone, history series and short-term trend', () => {
  const st = mk();
  st.freezer.spoilC = 8;
  st.freezer.criticalC = 12;
  st.energy.history = [];
  for (let i = 0; i < 40; i++) st.energy.history.push({ t: i * 30, solarW: 0, loadW: 100, soc: 60, freezerC: 4 + i * 0.05 });
  st.freezer.tempC = 4.2;
  st.food.kcalFresh = 20000;
  st.food.spoilageRate = 0;
  let fv = freezerView(st);
  assert.equal(fv.melting, false);
  assert.equal(fv.tone, 'safe');
  assert.equal(fv.statusKey, 'farm.cold.safe');
  assert.equal(fv.series.length, 40);
  assert.ok(Math.abs(fv.rateCPerMin - 0.05 / 30) < 1e-9);
  assert.equal(fv.lossKcalPerDay, 0);

  st.freezer.tempC = 9;
  st.food.spoilageRate = 0.1;
  fv = freezerView(st);
  assert.equal(fv.melting, true);
  assert.equal(fv.tone, 'warn');
  assert.equal(fv.statusKey, 'farm.cold.melting');
  assert.equal(fv.chipKey, 'farm.cold.meltingChip');
  assert.equal(fv.lossKcalPerDay, 2000);

  st.freezer.tempC = 12.5;
  fv = freezerView(st);
  assert.equal(fv.tone, 'crit');
  assert.equal(fv.statusKey, 'farm.cold.melting');

  // series is capped to the last 96 samples
  st.energy.history = Array.from({ length: 300 }, (_, i) => ({ t: i * 10, freezerC: 3 }));
  assert.equal(freezerView(st).series.length, 96);
  // bad history entries are ignored
  st.energy.history = [{ t: 0, freezerC: 3 }, null, { t: 10 }, { t: 20, freezerC: 4 }];
  assert.equal(freezerView(st).series.length, 2);
});

test('s74: repairProgress — elapsed / total / remaining minutes from stepDoneClock and LEAK_STEP_MIN', () => {
  const st = mk();
  st.home.event = null;
  assert.equal(repairProgress(st), null);
  st.home.event = { kind: 'knock', step: 'working', task: 'patch' };
  assert.equal(repairProgress(st), null);
  st.home.event = { kind: 'leak', step: 'decide', task: null };
  assert.equal(repairProgress(st), null);
  st.clockMin = 1000;
  st.home.event = { kind: 'leak', step: 'working', task: 'patch', stepDoneClock: 1012 };
  let rp = repairProgress(st);
  assert.equal(rp.totalMin, LEAK_STEP_MIN.patch);
  assert.equal(rp.totalMin, 20);
  assert.equal(rp.elapsedMin, 8);
  assert.equal(rp.remainMin, 12);
  assert.equal(rp.pct, 40);
  assert.equal(rp.stepKey, 'home.step.patch');
  // a crisis freezes the timer by advancing stepDoneClock (same derivation stays correct)
  st.home.event.stepDoneClock = 1020;
  rp = repairProgress(st);
  assert.equal(rp.remainMin, 20);
  assert.equal(rp.pct, 0);
  // finishing / overrun clamps to 100 %
  st.clockMin = 1030;
  rp = repairProgress(st);
  assert.equal(rp.remainMin, 0);
  assert.equal(rp.elapsedMin, 20);
  assert.equal(rp.pct, 100);
  // every repair task in LEAK_STEP_MIN is understood
  for (const task of Object.keys(LEAK_STEP_MIN)) {
    st.clockMin = 5000;
    st.home.event = { kind: 'leak', step: 'working', task, stepDoneClock: 5000 + LEAK_STEP_MIN[task] };
    assert.equal(repairProgress(st).totalMin, LEAK_STEP_MIN[task], task);
  }
  // no stepDoneClock yet → null (defensive)
  st.home.event = { kind: 'leak', step: 'working', task: 'patch', stepDoneClock: 0 };
  assert.equal(repairProgress(st), null);
});

test('s74: operatorSignal — ok below 45, warn from 45, high from 70 or sleep debt > 4h', () => {
  const st = mk();
  st.operator.stress = 20;
  st.operator.sleepDebtH = 1;
  let s = operatorSignal(st);
  assert.equal(s.level, 'ok');
  assert.equal(s.key, null);
  assert.equal(s.impaired, false);

  st.operator.stress = 45;
  s = operatorSignal(st);
  assert.equal(s.level, 'warn');
  assert.equal(s.key, 'life.stressSignal.warn');
  assert.deepEqual(s.params, { n: 45, h: '1.0' });

  st.operator.stress = 70;
  s = operatorSignal(st);
  assert.equal(s.level, 'high');
  assert.equal(s.key, 'life.stressSignal.high');
  assert.equal(s.impaired, false);

  st.operator.stress = 71;
  s = operatorSignal(st);
  assert.equal(s.level, 'high');
  assert.equal(s.impaired, true);

  st.operator.stress = 20;
  st.operator.sleepDebtH = 4.5;
  s = operatorSignal(st);
  assert.equal(s.level, 'high');
  assert.equal(s.impaired, true);
  for (const k of ['life.stressSignal.warn', 'life.stressSignal.high']) {
    assert.ok(hasKey(k));
    assert.notEqual(tIn('th', k, { n: 71, h: '4.5' }), tIn('en', k, { n: 71, h: '4.5' }));
  }
});

test('s74: epiloguePick — deterministic variant from real run stats, every variant has TH + EN copy', () => {
  assert.equal(EPILOGUE_VARIANT_IDS.length, 7);
  for (const id of EPILOGUE_VARIANT_IDS) {
    const k = `modal.victory.epilogue.${id}`;
    assert.ok(hasKey(k), k);
    assert.ok(tIn('th', k, { d: 90, h: 12, k: 20, a: 9, i: 11, v: 30, g: 12, s: 5, r: 40, st: 30, hp: 80, al: 15, rf: 6 }).length > 10);
    assert.ok(tIn('en', k, { d: 90, h: 12, k: 20, a: 9, i: 11, v: 30, g: 12, s: 5, r: 40, st: 30, hp: 80, al: 15, rf: 6 }).length > 10);
  }
  // real stats flow into the params
  const st = mk();
  st.meta.worldSeed = 424242;
  st.stats.harvests = 14;
  st.stats.spoiledKcal = 4000;
  st.home.stats.knock = 6;
  st.home.log = [
    { kind: 'knock', choice: 'open' },
    { kind: 'knock', choice: 'talk' },
    { kind: 'knock', choice: 'ignore' },
    { kind: 'leak', choice: 'fixed' },
  ];
  st.visitors.stats.visits = 25;
  st.visitors.stats.gifts = 9;
  st.operator.stress = 25;
  st.operator.hp = 88;
  const before = JSON.stringify(st);
  const p1 = epiloguePick(st);
  const p2 = epiloguePick(st);
  assert.deepEqual(p1, p2, 'deterministic for the same save');
  assert.equal(JSON.stringify(st), before, 'never mutates state');
  const sum = summarizeRun(st);
  assert.equal(p1.key, `modal.victory.epilogue.${p1.id}`);
  assert.ok(EPILOGUE_VARIANT_IDS.includes(p1.id));
  assert.equal(p1.params.d, sum.day);
  assert.equal(p1.params.h, sum.harvests);
  assert.equal(p1.params.k, 6);
  assert.equal(p1.params.a, 2, 'answered = open/talk entries in the real home log');
  assert.equal(p1.params.i, 4);
  assert.equal(p1.params.v, 25);
  assert.equal(p1.params.g, 9);
  assert.equal(p1.params.s, sum.spoilagePct);
  assert.equal(p1.params.r, sum.runwayDays);
  assert.equal(p1.params.st, 25);
  assert.equal(p1.params.hp, 88);
  assert.equal(p1.params.al, sum.alertsSent);
  assert.ok(['steward', 'shut'].includes(p1.id), `harvests 14 + answered 2/6 (gate shut more often) → ${p1.id}`);

  // candidate pool follows real conditions
  const mkCase = (mut) => {
    const s = mk();
    s.stats.harvests = 0;
    s.home.stats.knock = 0;
    s.visitors.stats.visits = 0;
    s.operator.stress = 20;
    s.operator.hp = 90;
    mut(s);
    return epiloguePick(s);
  };
  const quiet = mkCase(() => {});
  assert.equal(quiet.id, 'quiet');
  const shut = mkCase((s) => { s.home.stats.knock = 5; s.home.log = [{ kind: 'knock', choice: 'ignore' }]; });
  assert.equal(shut.id, 'shut');
  const hard = mkCase((s) => { s.operator.stress = 82; });
  assert.ok(['hard', 'quiet'].includes(hard.id), `stress 82 → ${hard.id}`);
  const spare = mkCase((s) => { s.stats.harvests = 5; s.visitors.stats.visits = 3; s.stats.spoiledKcal = 30000; });
  assert.equal(spare.id, 'spare');
  // different worlds / runs pick different variants inside the same pool
  const seen = new Set();
  for (let w = 1; w <= 60; w++) {
    const s = mk();
    s.meta.worldSeed = w * 7919;
    s.stats.harvests = 12;
    s.stats.spoiledKcal = 20000;
    s.home.stats.knock = 4;
    s.home.log = [{ kind: 'knock', choice: 'open' }];
    s.visitors.stats.visits = 10;
    s.operator.stress = 65;
    seen.add(epiloguePick(s).id);
  }
  assert.ok(seen.size >= 2, `variants vary across runs (${[...seen].join(', ')})`);
  // bad input never throws
  assert.equal(epiloguePick(null).id, 'road');
});

test('s74: read-only wiring — outcomes.js has no DOM/storage, state schema and SAVE_VERSION unchanged', () => {
  const src = read('src/outcomes.js');
  assert.equal(/\bdocument\b|\bwindow\b|localStorage/.test(src), false);
  assert.equal(SAVE_VERSION, 1);
  assert.equal(/outcomes|pantry|epiloguePick|freezerView|repairProgress|operatorSignal/.test(read('src/state.js')), false);
  assert.equal(/outcomes|pantry|freezerView|repairProgress|operatorSignal/.test(read('src/simulation.js')), false);
  const main = read('src/main.js');
  assert.ok(/import \{ epiloguePick \} from '\.\/outcomes\.js'/.test(main));
  assert.ok(/epiloguePick\(state\)/.test(main) && /epi\.key && hasKey\(epi\.key\) \? t\(epi\.key, epi\.params\)/.test(main));
  assert.ok(/t\(DAY90_EPILOGUE_KEY\)/.test(main), 'classic epilogue fallback kept');
  assert.ok(/import \{ freezerView, pantryItems \} from '\.\.\/outcomes\.js'/.test(read('src/ui/farm.js')) && /drawFreezerChart\(/.test(read('src/ui/farm.js')) && /data-b="pantryList"/.test(read('src/ui/farm.js')));
  assert.ok(/export function drawFreezerChart\(canvas, history, state\)/.test(read('src/ui/charts.js')));
  assert.ok(/import \{ freezerView \} from '\.\.\/outcomes\.js'/.test(read('src/ui/command.js')) && /kpiFreezer\.dataset\.melting/.test(read('src/ui/command.js')));
  assert.ok(/import \{[^}]*repairProgress[^}]*\} from '\.\.\/outcomes\.js'/.test(read('src/ui/warRoom.js')) && /data-b="homeProgress"/.test(read('src/ui/warRoom.js')) && /home\.work\.progress/.test(read('src/ui/warRoom.js')));
  assert.ok(/import \{ operatorSignal \} from '\.\.\/outcomes\.js'/.test(read('src/ui/lifeOps.js')) && /data-b="stressSignal"/.test(read('src/ui/lifeOps.js')));
  assert.ok(/\.\/src\/outcomes\.js/.test(read('sw.js')), 'outcomes.js is precached');
});
