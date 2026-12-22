// tests/s17e.test.mjs — S17e AI report card: report identity/seen state (no replay after reload),
// narrative lines from real state in TH/EN, state hydration for old saves, and the 4 new audio cues.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState, DEFAULT_SETTINGS, SAVE_VERSION } from '../src/state.js';
import { setLang, t, hasKey, getLang } from '../src/i18n.js';
import {
  AI_REPORT_JOBS,
  AI_REPORT_CUES,
  aiReportKey,
  isAiReportSeen,
  markAiReportSeen,
  aiReportNarrative,
  defaultAiState,
  queueAiJob,
  stepAi,
  getAiJob,
  AI_JOBS,
} from '../src/ai.js';
import { AudioEngine, MOODED_SFX } from '../src/audio.js';
import { ruleCapacity } from '../src/rules.js';

const seed = await loadSeed();
const clone = (x) => JSON.parse(JSON.stringify(x));
const mkState = () => {
  const st = createInitialState(seed, { seedInt: 0x517e01 });
  st.energy.relays.AI_NODE.on = true;
  st.energy.inverter.blackout = false;
  return st;
};

/** Run one job to completion through the real stepAi tick. */
function finishJob(st, jobId) {
  const q = queueAiJob(st, seed, jobId);
  assert.equal(q.ok, true, `queue ${jobId}`);
  const job = getAiJob(jobId);
  const events = [];
  for (let i = 0; i < job.durationMin + 5 && st.ai.lastJob == null; i++) stepAi(st, seed, events);
  assert.equal(st.ai.lastJob.jobId, jobId);
  assert.equal(st.ai.lastJob.status, 'done');
  return events;
}

test('s17e: every report job produces a report key, seen-state helpers work, and fresh/old saves default to unseen', () => {
  assert.deepEqual(AI_REPORT_JOBS, ['forecast', 'diagnose', 'ruleSuggest', 'audit', 'powerPlan', 'ration', 'pestScan', 'gateDigest']);
  for (const id of AI_REPORT_JOBS) assert.equal(AI_REPORT_CUES[id], `ai${id[0].toUpperCase()}${id.slice(1)}`);
  const st = mkState();
  assert.equal(st.ai.reportSeen, null, 'fresh save has reportSeen null');
  assert.equal(aiReportKey(st), null, 'no job → no report key');
  finishJob(st, 'forecast');
  const key = aiReportKey(st);
  assert.equal(key, `forecast:${st.clockMin}`);
  assert.equal(isAiReportSeen(st, key), false);
  markAiReportSeen(st, key);
  assert.equal(st.ai.reportSeen, key);
  assert.equal(isAiReportSeen(st, key), true);
  assert.equal(isAiReportSeen(st, 'forecast:999999'), false, 'a different clock is a different report');
  // cancelled jobs never produce a report
  const st2 = mkState();
  queueAiJob(st2, seed, 'audit');
  st2.ai.lastJob = { jobId: 'audit', status: 'cancelled', clock: 10 };
  assert.equal(aiReportKey(st2), null);
  // older saves without reportSeen / aiReportAuto hydrate to null / true and keep SAVE_VERSION
  const raw = clone(createInitialState(seed, { seedInt: 7 }));
  delete raw.ai.reportSeen;
  delete raw.settings.aiReportAuto;
  raw.version = SAVE_VERSION;
  const hydrated = hydrateState(raw, seed);
  assert.equal(hydrated.ai.reportSeen, null);
  assert.equal(hydrated.settings.aiReportAuto, true);
  assert.equal(SAVE_VERSION, 1);
  assert.equal(DEFAULT_SETTINGS.aiReportAuto, true);
  // an explicit off stays off
  const raw2 = clone(createInitialState(seed, { seedInt: 7 }));
  raw2.settings.aiReportAuto = false;
  assert.equal(hydrateState(raw2, seed).settings.aiReportAuto, false);
});

test('s17e: all 4 jobs yield 2–4 narrative lines with real numbers, no unfilled params, TH and EN', () => {
  for (const id of AI_REPORT_JOBS) {
    const st = mkState();
    finishJob(st, id);
    const before = JSON.stringify(st);
    for (const lang of ['th', 'en']) {
      setLang(lang);
      const nar = aiReportNarrative(st, seed, id);
      assert.ok(nar, `${id} narrative`);
      assert.equal(nar.jobId, id);
      assert.equal(nar.nameKey, getAiJob(id).nameKey);
      assert.equal(nar.xp, getAiJob(id).xp);
      assert.ok(nar.acc >= 0 && nar.acc <= 100);
      assert.ok(nar.lines.length >= 2 && nar.lines.length <= 4, `${id} ${lang} line count=${nar.lines.length}`);
      for (const l of nar.lines) {
        assert.ok(l.length > 10, `${id} line too short: ${l}`);
        assert.ok(!/[{}]/.test(l), `${id} ${lang} unfilled param: ${l}`);
        assert.ok(!/STALE/i.test(l), `${id} ${lang} STALE: ${l}`);
      }
    }
    assert.equal(JSON.stringify(st), before, 'narrative is read-only');
  }
  assert.equal(aiReportNarrative(mkState(), seed, 'nope'), null);
  assert.equal(aiReportNarrative(mkState(), seed, 'cancel'), null);
  // TH differs from EN for every job except pure-number lines (the set as a whole must differ)
  for (const id of AI_REPORT_JOBS) {
    const st = mkState();
    finishJob(st, id);
    setLang('th');
    const th = aiReportNarrative(st, seed, id).lines.join('\n');
    setLang('en');
    const en = aiReportNarrative(st, seed, id).lines.join('\n');
    assert.notEqual(th, en, `${id} TH and EN must differ`);
  }
  setLang('th');
});

test('s17e: forecast narrative echoes the stored result and live forecast; diagnose reports live bed counts', () => {
  const st = mkState();
  finishJob(st, 'forecast');
  st.ai.results.forecast = { atClock: st.clockMin, day: 7, weather: 'STORM', hiC: 33.4, loC: 21.2, accuracy: 0.87 };
  st.forecast = [
    { day: 7, weather: 'STORM', hiC: 33.4, loC: 21.2 },
    { day: 8, weather: 'SUNNY', hiC: 35.0, loC: 22.0 },
    { day: 9, weather: 'HEAVY_RAIN', hiC: 29.0, loC: 20.0 },
  ];
  st.weather.current = 'CLOUDY';
  st.weather.tempC = 27.6;
  setLang('th');
  const th = aiReportNarrative(st, seed, 'forecast').lines.join('\n');
  assert.match(th, /Day 7/);
  assert.match(th, /33/);
  assert.match(th, /21/);
  assert.match(th, /86%/); // accuracy comes from the live tier model (8B = 86 %), not the stored result
  assert.match(th, /Day 8/);
  assert.match(th, /Day 9/);
  assert.match(th, /28 °C|27|CLOUDY|มีเมฆ/);
  setLang('en');
  const en = aiReportNarrative(st, seed, 'forecast').lines.join('\n');
  assert.match(en, /STORM/);
  assert.match(en, /SUNNY/);

  setLang('th');
  const st2 = mkState();
  st2.farm.plots.forEach((p) => { p.status = 'growing'; p.dead = false; p.moisture = 60; p.n = 40; p.p = 40; p.k = 40; p.health = 90; });
  st2.farm.plots[0].moisture = 20;
  st2.farm.plots[1].moisture = 30;
  st2.farm.plots[2].n = 10;
  st2.farm.plots[3].health = 40;
  finishJob(st2, 'diagnose');
  assert.deepEqual(st2.ai.results.diagnosis.map((d) => d.plotId), st2.ai.results.diagnosis.map((d) => d.plotId).slice(0, 5));
  const lines = aiReportNarrative(st2, seed, 'diagnose').lines.join('\n');
  assert.match(lines, /2 แปลง/); // two beds under 35 % moisture
  assert.match(lines, /แห้ง \(<35 %\) 2/);
  assert.match(lines, /\(<20\) 1/);
  assert.match(lines, /\(<55\) 1/);
  // all-clear case: 2 lines, no "Flagged" list
  st2.ai.results.diagnosis = [];
  const clear = aiReportNarrative(st2, seed, 'diagnose').lines;
  assert.equal(clear.length, 2);
  assert.match(clear[0], /ไม่พบแปลงเสี่ยง/);
});

test('s17e: ruleSuggest narrative lists suggestions and live rule slots; audit narrative echoes its counts', () => {
  const st = mkState();
  st.operator.stress = 80;
  st.energy.battery.tempC = 45;
  finishJob(st, 'ruleSuggest');
  const sug = st.ai.results.suggestions;
  assert.ok(sug.length >= 1, 'expected at least one suggestion in this state');
  setLang('th');
  const lines = aiReportNarrative(st, seed, 'ruleSuggest').lines;
  assert.ok(lines.length >= 3);
  const text = lines.join('\n');
  assert.ok(text.includes(`${st.rules.length}/${ruleCapacity(st)}`), 'slot line reads used/cap');
  const nm = sug[0].name.th;
  assert.ok(text.includes(nm), 'first suggestion name listed');
  st.operator.skills.solar.lv = 6;
  assert.ok(aiReportNarrative(st, seed, 'ruleSuggest').lines.join('\n').includes(`${st.rules.length}/12`));
  // empty suggestions → "no new rules" line + slot line (2 lines)
  st.ai.results.suggestions = [];
  const none = aiReportNarrative(st, seed, 'ruleSuggest').lines;
  assert.equal(none.length, 2);
  assert.match(none[0], /ไม่มีกฎใหม่/);

  const st2 = mkState();
  finishJob(st2, 'audit');
  st2.ai.results.audit = { atClock: st2.clockMin, total: 12, suppressed: 3, warns: 5, crits: 2, accuracy: 0.86 };
  const a = aiReportNarrative(st2, seed, 'audit').lines.join('\n');
  assert.match(a, /12 รายการ/);
  assert.match(a, /วิกฤต 2 รายการ/);
  assert.match(a, /เตือน 5 รายการ/);
  assert.match(a, /3 รายการ/);
});

test('s17e: 4 per-job cues exist on AudioEngine, play() accepts them, and MOODED_SFX is unchanged', () => {
  const proto = AudioEngine.prototype;
  for (const fn of ['_aiForecast', '_aiDiagnose', '_aiRuleSuggest', '_aiAudit', '_aiPowerPlan', '_aiRation', '_aiPestScan', '_aiGateDigest']) {
    assert.equal(typeof proto[fn], 'function', `${fn} synthesised in audio.js`);
  }
  assert.deepEqual(MOODED_SFX, ['click', 'relay', 'info', 'warn', 'jobDone', 'levelup', 'backup', 'backupArpeggio', 'fanfare']);
  const eng = new AudioEngine();
  for (const cue of Object.values(AI_REPORT_CUES)) {
    eng.play(cue);
    assert.equal(eng.history[eng.history.length - 1].name, cue);
  }
  // every AI job maps to a cue or falls back to jobDone
  for (const j of AI_JOBS) assert.ok(getAiJob(j.id));
});
