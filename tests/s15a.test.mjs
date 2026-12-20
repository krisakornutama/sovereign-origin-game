// tests/s15a.test.mjs — S15a feedback fixes: wellbeing preview, breach explainer,
// AI payoff previews/summary, achievement medals + fanfare, and TH/EN copy coverage.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import { setRelay } from '../src/simulation.js';
import { WELLBEING_ACTIONS, wellbeingPreview } from '../src/simulation.js';
import {
  CYBER_DEFENSES,
  cyberAttackStoppers,
  openCyberDefenseFixes,
  setDefense,
} from '../src/cyber.js';
import {
  CYBER_ATTACKS,
  applyCyberBreach,
  explainBreach,
  simulateAttack,
} from '../src/cyberImpact.js';
import {
  AI_JOBS,
  aiJobReward,
  aiLastJobSummary,
  cancelAiJob,
  queueAiJob,
  stepAi,
} from '../src/ai.js';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_TIERS,
  achievementStars,
  achievementTier,
} from '../src/achievements.js';
import { AudioEngine } from '../src/audio.js';
import { alertText, hasKey, setLang, t } from '../src/i18n.js';

const seed = await loadSeed();
const ALL_ON = { waf: true, canonical: true, param: true, rateLimit: true, hmac: true };

function fresh(opts = {}) {
  const st = createInitialState(seed, opts);
  st.settings.speed = 0;
  return st;
}

function runAiJob(st, jobId) {
  setRelay(st, seed, 'AI_NODE', true, 'test');
  const q = queueAiJob(st, seed, jobId);
  assert.equal(q.ok, true, `queue ${jobId}`);
  const steps = q.job.durationMin;
  for (let i = 0; i < steps; i++) stepAi(st, seed, []);
  return q.job;
}

// ── Wellbeing preview ─────────────────────────────────────────────────────────

test('wellbeingPreview: pure, mirrors WELLBEING_ACTIONS and clamps at bounds', () => {
  const st = fresh();
  Object.assign(st.operator, { hp: 70, maxHp: 100, stamina: 60, stress: 50, sleepDebtH: 6, focus: 80, studyCooldownUntil: 0 });
  const before = JSON.stringify(st);

  const rest = wellbeingPreview(st, 'rest');
  assert.equal(rest.minutes, WELLBEING_ACTIONS.rest.minutes);
  assert.equal(rest.stressDelta, -38);
  assert.equal(rest.staminaDelta, 34);
  assert.equal(rest.hpDelta, 6);
  assert.equal(rest.sleepDelta, -5.5);
  assert.equal(rest.stressAfter, 12);
  assert.equal(rest.staminaAfter, 94);
  assert.equal(rest.hpAfter, 76);
  assert.equal(rest.sleepAfter, 0.5);

  const med = wellbeingPreview(st, 'meditate');
  assert.equal(med.minutes, WELLBEING_ACTIONS.meditate.minutes);
  assert.equal(med.stressDelta, -12);
  assert.equal(med.staminaDelta, 4);
  assert.equal(med.hpDelta, 1);
  assert.equal(med.sleepDelta, 0);

  const study = wellbeingPreview(st, 'study');
  assert.equal(study.ok, true);
  assert.equal(study.minutes, WELLBEING_ACTIONS.study.minutes);
  assert.equal(study.staminaDelta, -3);
  assert.equal(study.stressDelta, 0);
  assert.equal(study.skillPoints, 16);
  assert.equal(study.xp, 10);

  assert.equal(JSON.stringify(st), before, 'preview never mutates state');
  assert.equal(wellbeingPreview(st, 'nope'), null);
});

test('wellbeingPreview: clamps gains/costs and reports the same lock reasons as studyAvailability', () => {
  const st = fresh();
  Object.assign(st.operator, { hp: 98, maxHp: 100, stamina: 5, stress: 5, sleepDebtH: 2, focus: 90, studyCooldownUntil: 0 });
  const rest = wellbeingPreview(st, 'rest');
  assert.equal(rest.stressAfter, 0);
  assert.equal(rest.stressDelta, -5);
  assert.equal(rest.staminaAfter, 39);
  assert.equal(rest.hpAfter, 100);
  assert.equal(rest.hpDelta, 2);
  assert.equal(rest.sleepAfter, 0);
  assert.equal(rest.sleepDelta, -2);

  const study = wellbeingPreview(st, 'study');
  assert.equal(study.ok, false);
  assert.equal(study.reason, 'stamina');
  assert.equal(study.skillPoints, 0);
  assert.equal(study.xp, 0);

  st.operator.stamina = 80;
  st.operator.focus = 10;
  const focusLock = wellbeingPreview(st, 'study');
  assert.equal(focusLock.ok, false);
  assert.equal(focusLock.reason, 'focus');

  st.operator.focus = 80;
  st.operator.studyCooldownUntil = st.clockMin + 30;
  const cd = wellbeingPreview(st, 'study');
  assert.equal(cd.ok, false);
  assert.equal(cd.reason, 'cooldown');
  assert.equal(cd.cooldownMin, 30);
});

// ── Cyber breach explainer ───────────────────────────────────────────────────

test('cyber stoppers: every attack lists its stopping layers and open fixes reflect switches', () => {
  for (const a of CYBER_ATTACKS) {
    const stoppers = cyberAttackStoppers(a.id);
    assert.ok(stoppers.length > 0, a.id);
    for (const id of stoppers) assert.ok(CYBER_DEFENSES.includes(id), `${a.id} -> ${id}`);
    assert.deepEqual(openCyberDefenseFixes(ALL_ON, a.id), []);
    const off = { ...ALL_ON };
    for (const id of stoppers) off[id] = false;
    assert.deepEqual(openCyberDefenseFixes(off, a.id), stoppers);
    assert.equal(simulateAttack(off, a.id).breach, true, `${a.id} breaches with all stoppers off`);
  }
  // SQLi has two stoppers: WAF off + param on is still neutralized.
  assert.deepEqual(openCyberDefenseFixes({ ...ALL_ON, waf: false }, 'sqli'), ['waf']);
  assert.equal(simulateAttack({ ...ALL_ON, waf: false }, 'sqli').breach, false);
});

test('explainBreach: reports cause, missing layers, snapshot alert params and resolves after fix', () => {
  const st = fresh();
  assert.equal(explainBreach(st), null, 'no breach yet');
  setDefense(st.cyber, 'waf', false);
  setDefense(st.cyber, 'param', false);
  const attack = CYBER_ATTACKS.find((a) => a.id === 'sqli');
  const evs = [];
  const res = applyCyberBreach(st, attack, { source: 'auto', clock: st.clockMin, events: evs });
  assert.equal(res.ok, true);
  const alert = st.alerts[0];
  assert.deepEqual(alert.titleParams.missing, ['waf', 'param']);

  const ex = explainBreach(st);
  assert.equal(ex.attackId, 'sqli');
  assert.equal(ex.kind, 'sqli');
  assert.equal(ex.source, 'auto');
  assert.deepEqual(ex.stoppers, ['waf', 'param']);
  assert.deepEqual(ex.missing, ['waf', 'param']);
  assert.equal(ex.resolved, false);
  assert.equal(ex.wouldBreachNow, true);
  assert.equal(ex.effect.type, 'tamper');
  assert.equal(ex.risk.grade === 'A', false);

  const prev = 'th';
  try {
    setLang('en');
    const en = alertText(alert, st);
    assert.match(en, /WAF/);
    assert.match(en, /PARAM/);
    assert.match(en, /OFF/i);
    assert.match(en, /re-enable/i);
    assert.match(t('cyber.explain.auto'), /posture 100/i);
    assert.ok(t('cyber.explain.fix', { layers: 'WAF + PARAM' }).length > 0);

    setLang('th');
    const th = alertText(alert, st);
    assert.notEqual(th, en);
    assert.ok(th.includes(t('cyber.layer.waf')));
  } finally {
    setLang(prev);
  }

  // One-click fix re-enables every missing stopper and the explainer becomes resolved.
  for (const id of ex.missing) setDefense(st.cyber, id, true);
  const ex2 = explainBreach(st);
  assert.deepEqual(ex2.missing, []);
  assert.equal(ex2.resolved, true);
  assert.equal(ex2.wouldBreachNow, false);
  // Historical alert keeps the cause captured at breach time.
  assert.deepEqual(alert.titleParams.missing, ['waf', 'param']);

  // A bench breach is labelled as such in the explainer.
  const st2 = fresh();
  setDefense(st2.cyber, 'hmac', false);
  applyCyberBreach(st2, CYBER_ATTACKS.find((a) => a.id === 'forged'), { source: 'bench' });
  const exBench = explainBreach(st2);
  assert.equal(exBench.source, 'bench');
  assert.deepEqual(exBench.missing, ['hmac']);
});

// ── AI payoff previews + last-job summary ─────────────────────────────────────

test('aiJobReward: previews real XP + artefact for every job without mutating state', () => {
  const st = fresh();
  const before = JSON.stringify(st.ai);
  const tier = seed.aiTiers.find((x) => x.id === '8B');
  for (const job of AI_JOBS) {
    const r = aiJobReward(seed, '8B', job.id);
    assert.equal(r.jobId, job.id);
    assert.equal(r.xp, job.xp);
    assert.equal(r.durationMin, job.durationMin);
    assert.equal(r.payoffKey, `ai.payoff.${job.id}`);
    assert.equal(r.extraW, Math.round(tier.gamePowerW * job.wFactor));
    assert.ok(r.acc >= 0 && r.acc <= 1);
    assert.ok(hasKey(r.payoffKey));
  }
  assert.equal(aiJobReward(seed, '8B', 'unknown'), null);
  assert.equal(JSON.stringify(st.ai), before);
});

test('aiLastJobSummary: null before any job, then done/cancelled summaries match real results', () => {
  const st = fresh();
  assert.equal(aiLastJobSummary(st), null);

  runAiJob(st, 'forecast');
  let sum = aiLastJobSummary(st);
  assert.equal(sum.jobId, 'forecast');
  assert.equal(sum.status, 'done');
  assert.equal(sum.xp, 8);
  assert.equal(sum.count, 1);
  assert.equal(sum.payoffKey, 'ai.payoff.forecast');
  assert.equal(sum.clock, st.clockMin);
  const snap = JSON.stringify(st.ai);
  aiLastJobSummary(st);
  assert.equal(JSON.stringify(st.ai), snap, 'summary is pure');

  // Cancel path: no XP earned.
  setRelay(st, seed, 'AI_NODE', true, 'test');
  assert.equal(queueAiJob(st, seed, 'audit').ok, true);
  assert.equal(cancelAiJob(st).ok, true);
  sum = aiLastJobSummary(st);
  assert.equal(sum.jobId, 'audit');
  assert.equal(sum.status, 'cancelled');
  assert.equal(sum.xp, 0);

  const st2 = fresh();
  runAiJob(st2, 'diagnose');
  sum = aiLastJobSummary(st2);
  assert.equal(sum.jobId, 'diagnose');
  assert.equal(sum.xp, 10);
  assert.equal(sum.count, st2.ai.results.diagnosis.length);

  const st3 = fresh();
  runAiJob(st3, 'ruleSuggest');
  sum = aiLastJobSummary(st3);
  assert.equal(sum.jobId, 'ruleSuggest');
  assert.equal(sum.xp, 12);
  assert.equal(sum.count, st3.ai.results.suggestions.length);

  const st4 = fresh();
  runAiJob(st4, 'audit');
  sum = aiLastJobSummary(st4);
  assert.equal(sum.jobId, 'audit');
  assert.equal(sum.xp, 6);
  assert.equal(sum.count, st4.ai.results.audit.total);
  assert.equal(st4.stats.aiJobs, 1);
});

// ── Achievements: medal tiers + fanfare ───────────────────────────────────────

test('achievement medals: every achievement has a valid tier with 1/2/3 stars', () => {
  const expected = { bronze: 1, silver: 2, gold: 3 };
  assert.deepEqual({ ...ACHIEVEMENT_TIERS }, expected);
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.tier in expected, `${a.id} tier`);
    assert.equal(achievementTier(a), a.tier);
    assert.equal(achievementStars(a), expected[a.tier]);
    assert.equal(achievementStars(a.id), expected[a.tier]);
  }
  assert.equal(achievementTier('missing'), 'bronze');
  assert.equal(achievementStars(null), 1);
  assert.equal(achievementTier(ACHIEVEMENTS.find((a) => a.id === 'victory')), 'gold');
});

test('audio + i18n: fanfare is headless-safe and all S15a keys exist', () => {
  const a = new AudioEngine();
  assert.doesNotThrow(() => a.play('fanfare'));
  const keys = [
    'ai.queue.reward',
    'ai.payoff.forecast',
    'ai.payoff.diagnose',
    'ai.payoff.ruleSuggest',
    'ai.payoff.audit',
    'ai.last.title',
    'ai.last.done',
    'ai.last.cancelled',
    'ai.last.reward',
    'ai.last.diagSub',
    'ai.last.rulesSub',
    'ai.last.openForecast',
    'ai.last.openFarm',
    'ai.last.openRules',
    'ai.last.openAlerts',
    'ai.results.open',
    'ai.results.openFarm',
    'ai.results.suggestNone',
    'cyber.explain.title',
    'cyber.explain.auto',
    'cyber.explain.bench',
    'cyber.explain.why',
    'cyber.explain.whyResolved',
    'cyber.explain.fix',
    'cyber.explain.dismiss',
    'cyber.explain.time',
    'alert.cyber_breach',
    'alert.cyber_breach.cause',
    'alert.cyber_breach.fixed',
    'toast.cyber_fixes_on',
    'toast.cyber_breach_cause',
    'toast.cyber_breach_cause_generic',
    'ach.tier.bronze',
    'ach.tier.silver',
    'ach.tier.gold',
    'life.preview.rest',
    'life.preview.meditate',
    'life.preview.study',
    'life.preview.locked',
    'cmd.forecast.daybreak',
    'cmd.forecast.now',
    'cmd.forecast.nowHint',
  ];
  for (const k of keys) assert.equal(hasKey(k), true, k);
});
