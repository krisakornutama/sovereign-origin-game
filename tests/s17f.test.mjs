// tests/s17f.test.mjs — S17f AI job variety: 4 advisory jobs (powerPlan, ration, pestScan, gateDigest),
// real-state results, tier gate (8B+), VRAM ≤ 0.4 GB, buffs designed but LOCKED OFF (AI_BUFFS_ENABLED = false),
// applyAiJobBuff pure fn, payoff/narrative/i18n keys, and old-save hydration.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState, SAVE_VERSION } from '../src/state.js';
import { setLang, t, hasKey } from '../src/i18n.js';
import {
  AI_JOBS,
  AI_BUFFS_ENABLED,
  AI_TIER_ORDER,
  AI_REPORT_JOBS,
  AI_REPORT_CUES,
  getAiJob,
  queueAiJob,
  cancelAiJob,
  stepAi,
  aiUsage,
  aiJobReward,
  aiLastJobSummary,
  aiReportKey,
  aiReportNarrative,
  applyAiJobBuff,
  buildPowerPlan,
  buildRation,
  buildPestScan,
  buildGateDigest,
  tierAllowed,
  defaultAiState,
} from '../src/ai.js';
import { AudioEngine } from '../src/audio.js';

const seed = await loadSeed();
const clone = (x) => JSON.parse(JSON.stringify(x));
const NEW = ['powerPlan', 'ration', 'pestScan', 'gateDigest'];
const mkState = (tier = '8B') => {
  const st = createInitialState(seed, { seedInt: 0x517f01 });
  st.ai.tier = tier;
  st.energy.relays.AI_NODE.on = true;
  st.energy.inverter.blackout = false;
  return st;
};
function finishJob(st, jobId) {
  const q = queueAiJob(st, seed, jobId);
  assert.equal(q.ok, true, `queue ${jobId}: ${q.reason || ''}`);
  const job = getAiJob(jobId);
  const events = [];
  for (let i = 0; i < job.durationMin + 5 && st.ai.lastJob == null; i++) stepAi(st, seed, events);
  assert.equal(st.ai.lastJob.jobId, jobId);
  assert.equal(st.ai.lastJob.status, 'done');
  return events;
}

test('s17f: catalog — 4 new jobs with plan timings, VRAM ≤ 0.4 GB, icons and buff keys; AI_REPORT lists all 8', () => {
  const want = { powerPlan: [90, 12], ration: [75, 10], pestScan: [120, 12], gateDigest: [60, 8] };
  assert.equal(AI_JOBS.length, 8);
  for (const [id, [dur, xp]] of Object.entries(want)) {
    const j = getAiJob(id);
    assert.ok(j, `${id} exists`);
    assert.equal(j.durationMin, dur);
    assert.equal(j.xp, xp);
    assert.ok(j.vramGB <= 0.4, `${id} vram ≤ 0.4`);
    assert.equal(j.vramGB, 0.4);
    assert.equal(j.nameKey, `ai.queue.${id}`);
    assert.equal(j.subKey, `ai.queue.${id}Sub`);
    assert.equal(j.buffKey, `ai.buff.${id}`);
    assert.ok(j.icon && j.icon.length > 1);
    assert.deepEqual(AI_REPORT_JOBS.includes(id), true);
    assert.equal(AI_REPORT_CUES[id], `ai${id[0].toUpperCase()}${id.slice(1)}`);
    for (const lang of ['th', 'en']) {
      setLang(lang);
      for (const k of [`ai.queue.${id}`, `ai.queue.${id}Sub`, `ai.payoff.${id}`, `ai.buff.${id}`, `ai.report.canvas.${id}`, `activity.ai_${id}`]) {
        assert.equal(hasKey(k), true, `${k} ${lang}`);
        assert.ok(t(k).length > 2 && !/[{}]/.test(t(k)), `${k} ${lang} filled`);
      }
      const rw = aiJobReward(seed, '8B', id);
      assert.equal(rw.payoffKey, `ai.payoff.${id}`);
      assert.equal(rw.vramGB, 0.4);
      assert.equal(rw.xp, xp);
      assert.equal(rw.durationMin, dur);
    }
  }
  // 14B base VRAM 7.6 + 0.4 = 8.0 → exactly the device limit, never clamped below it
  const st = mkState('14B');
  queueAiJob(st, seed, 'pestScan');
  const u = aiUsage(st, seed);
  assert.equal(u.baseVram, 7.6);
  assert.equal(u.vramGB, 8.0);
  setLang('th');
});

test('s17f: each new job runs through stepAi to completion — result, XP, stats, lastJob, payoff, narrative, report key', () => {
  for (const id of NEW) {
    const st = mkState();
    const job = getAiJob(id);
    const xp0 = st.operator.xp;
    const jobs0 = st.stats.aiJobs || 0;
    const events = finishJob(st, id);
    assert.ok(st.ai.results[id], `${id} wrote its result`);
    assert.equal(st.ai.lastJob.jobId, id);
    assert.equal(st.ai.lastJob.status, 'done');
    assert.equal(st.operator.xp, xp0 + job.xp);
    assert.equal(st.stats.aiJobs, jobs0 + 1);
    assert.ok(events.some((e) => e.type === 'alert' && String(e.alert.event_key || '').startsWith(`AI_JOB:${id}:`)), 'AI_JOB alert emitted');
    assert.ok(events.some((e) => e.type === 'activity' && e.activity.titleKey === `activity.ai_${id}`), 'activity emitted');
    const sum = aiLastJobSummary(st);
    assert.equal(sum.jobId, id);
    assert.equal(sum.xp, job.xp);
    assert.equal(sum.payoffKey, `ai.payoff.${id}`);
    assert.equal(aiReportKey(st), `${id}:${st.clockMin}`);
    for (const lang of ['th', 'en']) {
      setLang(lang);
      const nar = aiReportNarrative(st, seed, id);
      assert.ok(nar);
      assert.equal(nar.xp, job.xp);
      assert.equal(nar.lines.length, 3, `${id} ${lang} has 3 lines`);
      for (const l of nar.lines) assert.ok(l.length > 10 && !/[{}]/.test(l) && !/STALE/i.test(l), `${id}: ${l}`);
    }
    setLang('th');
    setLang('en');
    const en = aiReportNarrative(st, seed, id).lines.join('\n');
    setLang('th');
    const th = aiReportNarrative(st, seed, id).lines.join('\n');
    assert.notEqual(en, th, `${id} TH and EN differ`);
  }
  // a cancelled job produces no report key
  const st = mkState();
  queueAiJob(st, seed, 'ration');
  cancelAiJob(st);
  assert.equal(aiReportKey(st), null);
  assert.equal(aiLastJobSummary(st).status, 'cancelled');
});

test('s17f: results come from real state — power plan (weather factor, windows), ration (dry/fresh/spoilage/freezer), pest scan, gate digest (7-day window)', () => {
  // powerPlan
  const st = mkState();
  st.forecast = [{ day: 7, weather: 'STORM', hiC: 28, loC: 20 }, { day: 8, weather: 'SUNNY', hiC: 34, loC: 22 }];
  st.energy.battery.soc = 64;
  const pStorm = buildPowerPlan(st, seed);
  assert.equal(pStorm.weather, 'STORM');
  assert.equal(pStorm.factor, seed.constants.weatherSolarFactor.STORM);
  assert.ok(pStorm.peakW < 300, `storm peak small (${pStorm.peakW})`);
  assert.equal(pStorm.startHour, seed.constants.solarWindow.startHour);
  assert.equal(pStorm.endHour, seed.constants.solarWindow.endHour);
  assert.equal(pStorm.chargeEnd, 12);
  assert.equal(pStorm.reserve, 20);
  assert.equal(pStorm.blackout, seed.constants.blackoutSocPct);
  assert.equal(pStorm.soc, 64);
  st.forecast[0].weather = 'SUNNY';
  const pSun = buildPowerPlan(st, seed);
  assert.ok(pSun.peakW > pStorm.peakW * 5, 'sunny peak much larger than storm');
  assert.equal(pSun.peakW, Math.round(seed.constants.solarPeakW * seed.constants.mpptEfficiency));
  finishJob(st, 'powerPlan');
  assert.deepEqual(st.ai.results.powerPlan, buildPowerPlan(st, seed));

  // ration
  const fr = mkState();
  fr.food.kcalDry = 33000;
  fr.food.kcalFresh = 22000;
  fr.food.dailyBurnKcal = 2200;
  fr.food.spoilageRate = 0.1;
  fr.freezer.tempC = 9.5;
  const r = buildRation(fr, seed);
  assert.equal(r.dryDays, 15);
  assert.equal(r.freshDays, 9); // 22000 * 0.9 / 2200
  assert.equal(r.totalDays, 24);
  assert.equal(r.risk, 'high'); // 9.5 > spoilC 8
  fr.freezer.tempC = 4;
  assert.equal(buildRation(fr, seed).risk, 'low');
  finishJob(fr, 'ration');
  const th = (() => { setLang('th'); return aiReportNarrative(fr, seed, 'ration').lines.join('\n'); })();
  assert.match(th, /แห้ง 15 วัน/);
  assert.match(th, /รวม 24 วัน/);
  assert.match(th, /ความเสี่ยงเสื่อม: ต่ำ/);
  fr.freezer.tempC = 11;
  assert.match(aiReportNarrative(fr, seed, 'ration').lines.join('\n'), /ความเสี่ยงเสื่อม: สูง|เกณฑ์เสื่อม 8 °C/);
  setLang('th');

  // pestScan
  const ps = mkState();
  ps.farm.plots.forEach((p) => { p.status = 'growing'; p.dead = false; p.moisture = 60; p.n = 40; p.p = 40; p.k = 40; p.health = 90; });
  ps.farm.plots[0].moisture = 82;
  ps.farm.plots[1].health = 40;
  ps.farm.plots[2].n = 10;
  ps.weather.current = 'STORM';
  ps.weather.tempC = 22.4;
  const s = buildPestScan(ps);
  assert.equal(s.total, 5);
  assert.equal(s.wet, 1);
  assert.equal(s.nut, 1);
  assert.equal(s.hp, 1);
  assert.equal(s.plots.length, 3);
  assert.equal(s.rainRisk, true);
  assert.deepEqual(s.plots[0].issues.includes('wet'), true);
  finishJob(ps, 'pestScan');
  setLang('th');
  const pl = aiReportNarrative(ps, seed, 'pestScan').lines.join('\n');
  assert.match(pl, /เสี่ยง 3 แปลง/);
  assert.match(pl, /ชื้นเกิน >80 % 1/);
  assert.match(pl, /น้ำขัง/);
  ps.weather.current = 'SUNNY';
  assert.equal(buildPestScan(ps).rainRisk, false);
  setLang('th');

  // gateDigest (7-day window)
  const gs = mkState();
  const c = gs.clockMin;
  gs.visitors.log = [
    { id: 'v1', visitorId: 'trader', intent: 'benign', trait: 'gift', choice: 'greet', resolvedClock: c - 100 },
    { id: 'v2', visitorId: 'scout', intent: 'hostile', trait: 'scout', choice: 'greet', resolvedClock: c - 200 },
    { id: 'v3', visitorId: 'wanderer', intent: 'neutral', trait: 'help', choice: 'turn_away', resolvedClock: c - 300 },
    { id: 'v4', visitorId: 'silent', intent: 'neutral', trait: 'help', choice: 'ignore', timeout: true, resolvedClock: c - 400 },
    { id: 'v5', visitorId: 'old', intent: 'benign', trait: 'gift', choice: 'greet', resolvedClock: c - 8 * 1440 },
  ];
  gs.home.log = [
    { id: 'h1', kind: 'leak', variant: 'pipe', choice: 'fix', resolvedClock: c - 150 },
    { id: 'h2', kind: 'knock', choice: 'ignore', timeout: true, resolvedClock: c - 250 },
    { id: 'h3', kind: 'leak', variant: 'pipe', choice: 'fix', resolvedClock: c - 9 * 1440 },
  ];
  const g = buildGateDigest(gs);
  assert.equal(g.visits, 4, 'old visitor outside 7 days is excluded');
  assert.equal(g.greet, 2);
  assert.equal(g.turn, 1);
  assert.equal(g.ign, 1);
  assert.equal(g.gift, 1);
  assert.equal(g.robbed, 1);
  assert.equal(g.sus, 1);
  assert.equal(g.suspectVisitor, 'scout');
  assert.equal(g.home, 2, 'old home event excluded');
  assert.equal(g.handled, 1);
  assert.equal(g.homeIgn, 1);
  finishJob(gs, 'gateDigest');
  setLang('th');
  const gl = aiReportNarrative(gs, seed, 'gateDigest').lines.join('\n');
  assert.match(gl, /ผู้มาเยือน 4 ครั้ง/);
  assert.match(gl, /ของขวัญ 1 ครั้ง · ถูกปล้น 1 ครั้ง · น่าสงสัย 1 ครั้ง \(scout\)/);
  assert.match(gl, /เหตุการณ์บ้าน 2 ครั้ง \(จัดการ 1 · ไม่ได้จัดการ 1\)/);
  setLang('th');
  // an empty log state still yields clean 3-line text
  const empty = mkState();
  finishJob(empty, 'gateDigest');
  assert.equal(aiReportNarrative(empty, seed, 'gateDigest').lines.length, 3);
});

test('s17f: tier gate — pestScan + gateDigest need 8B+; powerPlan + ration run on any tier', () => {
  assert.deepEqual(AI_TIER_ORDER, ['3B', '8B', '14B']);
  const st = mkState('3B');
  for (const id of ['pestScan', 'gateDigest']) {
    const r = queueAiJob(st, seed, id);
    assert.equal(r.ok, false);
    assert.equal(r.reason, 'tier');
    assert.equal(tierAllowed(st, id), false);
    assert.equal(st.ai.active, null);
    assert.equal(st.ai.queue.length, 0);
  }
  for (const id of ['powerPlan', 'ration']) {
    assert.equal(tierAllowed(st, id), true);
    const r = queueAiJob(st, seed, id);
    assert.equal(r.ok, true, `${id} runs on 3B`);
    cancelAiJob(st);
  }
  st.ai.tier = '8B';
  for (const id of NEW) assert.equal(tierAllowed(st, id), true);
  st.ai.tier = '14B';
  for (const id of NEW) assert.equal(tierAllowed(st, id), true);
  assert.equal(tierAllowed(st, { id: 'x' }), true, 'jobs without minTier always pass');
});

test('s17f: buffs are locked off — flag is false, completing a job changes no buffed field, and completeJob is guarded by the flag', () => {
  assert.equal(AI_BUFFS_ENABLED, false);
  const src = readFileSync(new URL('../src/ai.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /export const AI_BUFFS_ENABLED = false;/);
  assert.match(src, /if \(AI_BUFFS_ENABLED === true\) \{\n    const buffed = applyAiJobBuff\(state, job\);/);
  assert.match(src, /completeJob[\s\S]*AI_BUFFS_ENABLED === true/);
  // completing through the real tick leaves the candidate buff fields untouched
  const checks = {
    powerPlan: (st) => st.energy.battery.soc,
    ration: (st) => st.food.spoilageRate,
    pestScan: (st) => st.farm.plots.map((p) => p.health).join(','),
    gateDigest: (st) => st.operator.focus,
    forecast: (st) => st.operator.sleepDebtH,
    diagnose: (st) => st.operator.skills.soil.pct,
    ruleSuggest: (st) => st.operator.skills.solar.pct,
    audit: (st) => st.operator.stress,
  };
  for (const id of AI_JOBS.map((j) => j.id)) {
    const st = mkState();
    queueAiJob(st, seed, id);
    const job = getAiJob(id);
    // tick until exactly the completion tick (last minute) to compare the field right before/after
    let guard = 0;
    while (st.ai.active && st.ai.active.remainingMin > 1 && guard++ < 500) stepAi(st, seed, []);
    const before = checks[id](st);
    stepAi(st, seed, []);
    assert.equal(st.ai.lastJob && st.ai.lastJob.jobId, id);
    assert.equal(checks[id](st), before, `${id}: buff field must not change while AI_BUFFS_ENABLED is false`);
    assert.ok(job.buffKey);
  }
});

test('s17f: applyAiJobBuff is pure (new state, input untouched) and applies one real effect for every job', () => {
  const cases = {
    powerPlan: (n) => n.energy.battery.soc,
    ration: (n) => n.food.spoilageRate,
    pestScan: (n) => n.farm.plots[0].health,
    gateDigest: (n) => n.operator.focus,
    forecast: (n) => n.operator.sleepDebtH,
    diagnose: (n) => n.operator.skills.soil.pct,
    ruleSuggest: (n) => n.operator.skills.solar.pct,
    audit: (n) => n.operator.stress,
  };
  for (const j of AI_JOBS) {
    const st = mkState();
    st.energy.battery.soc = 50;
    st.food.spoilageRate = 0.1;
    st.operator.sleepDebtH = 1.0;
    st.operator.skills.soil.pct = 50;
    st.operator.skills.solar.pct = 50;
    st.operator.stress = 40;
    st.operator.focus = 50;
    st.farm.plots.forEach((p) => { p.status = 'growing'; p.dead = false; p.health = 60; });
    const snapshot = JSON.stringify(st);
    const r = applyAiJobBuff(st, j.id);
    assert.equal(r.ok, true, j.id);
    assert.equal(r.buffKey, `ai.buff.${j.id}`);
    assert.ok(r.changes.length >= 1);
    assert.equal(JSON.stringify(st), snapshot, `${j.id}: input state was mutated`);
    assert.notEqual(r.state, st);
    assert.notEqual(cases[j.id](r.state), cases[j.id](st), `${j.id}: effect applied on the new state`);
    // also accepts a job object and stays deterministic
    assert.deepEqual(applyAiJobBuff(st, j).state, r.state);
  }
  const bad = applyAiJobBuff(mkState(), 'nope');
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'unknown');
});

test('s17f: old saves hydrate the 4 new result slots to null, keep SAVE_VERSION, and defaultAiState carries them', () => {
  const def = defaultAiState(seed.aiTiers[1]);
  for (const k of NEW) assert.equal(def.results[k], null);
  const raw = clone(createInitialState(seed, { seedInt: 9 }));
  delete raw.ai.results.powerPlan;
  delete raw.ai.results.ration;
  delete raw.ai.results.pestScan;
  delete raw.ai.results.gateDigest;
  raw.version = SAVE_VERSION;
  const h = hydrateState(raw, seed);
  for (const k of NEW) assert.equal(h.ai.results[k], null);
  assert.equal(SAVE_VERSION, 1);
  // a completed new result survives a hydrate round-trip untouched
  const st = mkState();
  finishJob(st, 'ration');
  const before = clone(st.ai.results.ration);
  const again = hydrateState(clone(st), seed);
  assert.deepEqual(again.ai.results.ration, before);
  // a stale save may carry a job in active from before S17f — unknown ids still sanitize
  const bad = clone(createInitialState(seed, { seedInt: 9 }));
  bad.ai.active = { jobId: 'ghostJob', remainingMin: 5, totalMin: 60 };
  assert.equal(hydrateState(bad, seed).ai.active, null);
});

test('s17f: 4 new report cues exist on AudioEngine and play() accepts them', () => {
  const proto = AudioEngine.prototype;
  for (const fn of ['_aiPowerPlan', '_aiRation', '_aiPestScan', '_aiGateDigest']) {
    assert.equal(typeof proto[fn], 'function', `${fn} synthesised in audio.js`);
  }
  const eng = new AudioEngine();
  for (const cue of ['aiPowerPlan', 'aiRation', 'aiPestScan', 'aiGateDigest']) {
    eng.play(cue);
    assert.equal(eng.history[eng.history.length - 1].name, cue);
  }
});
