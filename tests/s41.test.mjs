// tests/s41.test.mjs — S41: playtest round 2 fixes.
// REST / MEDITATE / STUDY stop when a timed event needs the operator (no silent timeouts),
// visitor popup shows observed clues, crop-ready toast, compost button real disabled state,
// toast lane styling and new i18n keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import { homeSchedule } from '../src/homeEvents.js';
import {
  rest6h, meditate, studySkill, stepMinute, advanceMinutes, isWaitingForOperator, WELLBEING_ACTIONS,
} from '../src/simulation.js';
import { pendingDecision } from '../src/decisionMatrix.js';
import { setLang, t, hasKey, plotName } from '../src/i18n.js';

const seed = await loadSeed();
setLang('th');
const read = (rel) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');
const mkState = (seedInt = 0x541a01) => createInitialState(seed, { seedInt });

function clearBoard(st) {
  st.crisis.active = null;
  if (st.crisis.queue) st.crisis.queue = [];
  st.home.event = null;
  st.visitors.event = null;
  st.outpost.event = null;
  st.energy.inverter.blackout = false;
  return st;
}

/**
 * Find a scheduled knock and return a fresh state at `row.startAbs - lead` where nothing waits
 * for the operator during the minutes before the knock, and the knock lands on the final minute
 * with no decision-matrix situation beside it. So the knock is the only thing that can stop a
 * wellbeing action.
 */
function stateBeforeKnock(lead, seedInt = 0x541a02) {
  const base = mkState(seedInt);
  const ws = base.meta.worldSeed;
  for (let d = 3; d <= 90; d++) {
    for (const row of homeSchedule(ws, d).filter((r) => r.kind === 'knock')) {
      const st = clearBoard(JSON.parse(JSON.stringify(base)));
      st.clockMin = row.startAbs - lead;
      const probe = JSON.parse(JSON.stringify(st));
      let clean = true;
      for (let i = 0; i < lead; i++) {
        stepMinute(probe, seed);
        if (i < lead - 1 && isWaitingForOperator(probe)) { clean = false; break; }
      }
      if (!clean) continue;
      if (!probe.home.event || probe.home.event.kind !== 'knock' || probe.home.event.step !== 'decide') continue;
      if (pendingDecision(probe)) continue;
      return { st, row };
    }
  }
  throw new Error(`no quiet knock window found (lead ${lead})`);
}

test('S41: full REST (event only in the final minute) matches 6h advance + full recovery + RESTED alert', () => {
  const lead = WELLBEING_ACTIONS.rest.minutes;
  const { st, row } = stateBeforeKnock(lead, 0x541a03);
  st.operator.stamina = 60; st.operator.stress = 50; st.operator.hp = 90; st.operator.sleepDebtH = 5.5;
  const ctrl = JSON.parse(JSON.stringify(st));
  const ev = rest6h(st, seed);
  const def = WELLBEING_ACTIONS.rest;
  advanceMinutes(ctrl, seed, def.minutes); // old path: 6h jump, then the same fixed recovery
  ctrl.operator.stamina = Math.min(100, ctrl.operator.stamina + def.stamina);
  ctrl.operator.stress = Math.max(0, ctrl.operator.stress - def.stress);
  ctrl.operator.sleepDebtH = Math.max(0, ctrl.operator.sleepDebtH - def.sleepDebtH);
  ctrl.operator.hp = Math.min(ctrl.operator.maxHp, ctrl.operator.hp + def.hp);
  assert.equal(st.clockMin, row.startAbs, 'rest runs the full 6h (the knock starts in the very last minute)');
  assert.equal(st.clockMin, ctrl.clockMin);
  assert.equal(st.operator.stamina, ctrl.operator.stamina);
  assert.equal(st.operator.stress, ctrl.operator.stress);
  assert.equal(st.operator.hp, ctrl.operator.hp);
  assert.equal(st.operator.sleepDebtH, ctrl.operator.sleepDebtH);
  assert.equal(ev.some((e) => e.type === 'toast' && e.code === 'wellbeing_woken'), false, 'no woken toast on a full rest');
  assert.ok(st.alerts.some((a) => a.titleKey === 'alert.rested'), 'RESTED alert logged');
  assert.ok(st.home.event && st.home.event.kind === 'knock', 'the knock that landed at 06:00 is still waiting');
});

test('S41: REST 6H stops at a knock during the night — popup stays live and recovery is partial', () => {
  const lead = 60;
  const { st, row } = stateBeforeKnock(lead);
  st.operator.stamina = 50; st.operator.stress = 80; st.operator.hp = 70; st.operator.sleepDebtH = 6;
  const ctrl = JSON.parse(JSON.stringify(st));
  const ev = rest6h(st, seed);
  assert.equal(st.clockMin, row.startAbs, 'clock stops at the knock minute, not 6h later');
  assert.ok(st.home.event && st.home.event.kind === 'knock' && st.home.event.step === 'decide', 'knock stays pending for the popup');
  assert.ok(st.home.event.deadlineClock > st.clockMin, 'deadline is still in the future (not timed out)');
  assert.equal((st.home.log || []).length, 0, 'no knock timed out or finished');
  assert.equal(isWaitingForOperator(st), true);
  assert.equal(pendingDecision(st), null, 'knock keeps its dedicated popup (not the decision matrix)');
  // recovery is exactly the lead-minutes share of the 6h gain (ambient minute drift matches ctrl)
  const def = WELLBEING_ACTIONS.rest;
  advanceMinutes(ctrl, seed, lead);
  const frac = lead / def.minutes;
  const part = (v, unit = 1) => Math.round(v * frac * unit) / unit;
  ctrl.operator.stamina = Math.min(100, ctrl.operator.stamina + part(def.stamina));
  ctrl.operator.stress = Math.max(0, ctrl.operator.stress - part(def.stress));
  ctrl.operator.sleepDebtH = Math.max(0, Math.round((ctrl.operator.sleepDebtH - part(def.sleepDebtH, 10)) * 10) / 10);
  ctrl.operator.hp = Math.min(ctrl.operator.maxHp, ctrl.operator.hp + part(def.hp));
  assert.equal(st.operator.stamina, ctrl.operator.stamina);
  assert.equal(st.operator.stress, ctrl.operator.stress);
  assert.equal(st.operator.hp, ctrl.operator.hp);
  assert.equal(st.operator.sleepDebtH, ctrl.operator.sleepDebtH);
  assert.ok(ev.some((e) => e.type === 'toast' && e.code === 'wellbeing_woken' && e.params.m === lead), 'woken toast explains the early stop');
  assert.ok(!st.alerts.some((a) => a.titleKey === 'alert.rested'), 'partial rest is not logged as a completed rest');
  // pressing REST again while the knock waits must not move the clock at all
  const c0 = st.clockMin;
  const again = rest6h(st, seed);
  assert.equal(st.clockMin, c0);
  assert.equal(again.length, 0);
});

test('S41: REST does not run while a pending decision (visitor / crisis) is waiting', () => {
  const st = clearBoard(mkState());
  st.clockMin = 2 * 1440 + 10 * 60;
  st.visitors.event = { id: 'v-qa', visitorId: 'fah', trait: 'needy', day: 3, startClock: st.clockMin, deadlineClock: st.clockMin + 60, clues: [{ id: 'help', at: 0.22 }], viewed: false };
  assert.ok(pendingDecision(st), 'visitor popup pending');
  assert.equal(isWaitingForOperator(st), true);
  const c0 = st.clockMin;
  const ev = rest6h(st, seed);
  assert.equal(st.clockMin, c0);
  assert.equal(ev.length, 0);
});

test('S41: STUDY is interrupted by a knock — no skill points, no XP, no cooldown, clear toast', () => {
  const lead = 15;
  const { st, row } = stateBeforeKnock(lead, 0x541a04);
  st.operator.stamina = 80; st.operator.stress = 10; st.operator.sleepDebtH = 0; st.operator.focus = 80;
  st.operator.studyCooldownUntil = 0;
  const xp0 = st.operator.xp;
  const skills0 = JSON.stringify(st.operator.skills);
  const ev = studySkill(st, seed);
  assert.equal(st.clockMin, row.startAbs, 'study clock stops at the knock');
  assert.ok(st.home.event && st.home.event.kind === 'knock');
  assert.equal(JSON.stringify(st.operator.skills), skills0, 'no skill gain on an interrupted study');
  assert.equal(st.operator.xp, xp0, 'no XP on an interrupted study');
  assert.equal(st.operator.studyCooldownUntil, 0, 'no cooldown on an interrupted study');
  assert.ok(ev.some((e) => e.type === 'toast' && e.code === 'study_interrupted'));
});

test('S41: MEDITATE stops early with partial stress relief and never logs MEDITATED', () => {
  const lead = 5;
  const { st, row } = stateBeforeKnock(lead, 0x541a05);
  st.operator.stress = 50;
  const ctrl = JSON.parse(JSON.stringify(st));
  const ev = meditate(st, seed);
  assert.equal(st.clockMin, row.startAbs);
  assert.ok(st.home.event && st.home.event.kind === 'knock');
  const def = WELLBEING_ACTIONS.meditate;
  advanceMinutes(ctrl, seed, lead);
  const part = (v) => Math.round(v * lead / def.minutes);
  ctrl.operator.stress = Math.max(0, ctrl.operator.stress - part(def.stress));
  ctrl.operator.stamina = Math.min(100, ctrl.operator.stamina + part(def.stamina));
  ctrl.operator.hp = Math.min(ctrl.operator.maxHp, ctrl.operator.hp + part(def.hp));
  assert.equal(st.operator.stress, ctrl.operator.stress);
  assert.equal(st.operator.stamina, ctrl.operator.stamina);
  assert.equal(st.operator.hp, ctrl.operator.hp);
  assert.ok(ev.some((e) => e.type === 'toast' && e.code === 'wellbeing_woken' && e.params.m === lead));
  assert.ok(!st.alerts.some((a) => a.titleKey === 'alert.meditated'));
});

test('S41: a crop becoming ready emits a one-shot crop_ready toast with the plot name', () => {
  const st = clearBoard(mkState(0x541a09));
  st.clockMin = 2 * 1440 + 9 * 60;
  const plot = st.farm.plots.find((x) => !x.dead && x.status === 'growing') || st.farm.plots[0];
  plot.dead = false; plot.status = 'growing'; plot.growth = 99.9999; plot.health = 100;
  plot.moisture = 60; plot.n = 40; plot.p = 40; plot.k = 40;
  const ev = stepMinute(st, seed);
  const toast = ev.find((e) => e.type === 'toast' && e.code === 'crop_ready');
  assert.ok(toast, 'crop_ready toast emitted');
  assert.equal(toast.params.plot, plotName(plot.id, st));
  assert.equal(plot.status, 'ready');
  assert.ok(st.alerts.some((a) => a.titleKey === 'alert.crop_ready'), 'the alert-feed entry is still written');
  assert.ok(hasKey('toast.crop_ready'));
  setLang('en');
  assert.ok(t('toast.crop_ready', { plot: 'X' }).includes('X'));
  setLang('th');
});

test('S41: compost button is truly disabled and startCompost never spams the busy toast', () => {
  const farm = read('src/ui/farm.js');
  const main = read('src/main.js');
  assert.match(farm, /refs\.compostBtn\.disabled = cp\.wasteKg < 5;/);
  assert.match(farm, /refs\.compostBtn\.disabled = true;/);
  assert.match(main, /if \(!c \|\| c\.batch \|\| c\.wasteKg < 5\) return; \/\/ S41: disabled button/);
  for (const key of ['toast.compost_busy', 'toast.compost_no_waste', 'toast.wellbeing_woken', 'toast.study_interrupted', 'toast.crop_ready']) {
    assert.ok(hasKey(key), `${key} exists`);
  }
});

test('S41: visitor popup shows observed clues before the clip is reviewed; trait copy says "claims"', () => {
  const st = clearBoard(mkState(0x541a0b));
  st.clockMin = 2 * 1440 + 10 * 60;
  st.visitors.event = { id: 'v-qa2', visitorId: 'fah', trait: 'needy', day: 3, startClock: st.clockMin, deadlineClock: st.clockMin + 60, clues: [{ id: 'help', at: 0.22 }], viewed: false };
  const dec = pendingDecision(st);
  assert.equal(dec.kind, 'visitor');
  assert.equal(dec.descKey, 'visitor.banner.detailSeen');
  assert.equal(dec.descParams.clues, t('visitor.clue.help.short'));
  assert.equal(/\bintent\b|\bhostile\b|\bbenign\b/.test(JSON.stringify(dec)), false, 'intent never leaks');
  assert.equal(t('visitor.trait.needy').includes('บอกว่า'), true);
  const dm = read('src/decisionMatrix.js');
  assert.match(dm, /S41: the popup opens the moment a visitor arrives/);
});

test('S41: toast lane CSS keeps toasts single-line inside the bottom bar (no card/button cover)', () => {
  const polish = read('styles/polish.css');
  assert.match(polish, /#toast-root \{[^}]*bottom: 4px;[^}]*left: 50%;[^}]*transform: translateX\(-50%\);/s);
  assert.match(polish, /#toast-root \{[^}]*flex-direction: row;/s);
  assert.match(polish, /#toast-root \.toast \{[^}]*white-space: nowrap;/s);
  assert.match(polish, /#toast-root \.toast \.toast-text \{[^}]*text-overflow: ellipsis;/s);
});
