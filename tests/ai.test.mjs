// tests/ai.test.mjs — Phase 3 AI Node: real job queue, power/RAM/VRAM draw, results, hydration

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState } from '../src/state.js';
import { setRelay, stepMinute } from '../src/simulation.js';
import {
  AI_JOBS,
  MAX_AI_QUEUE,
  aiJobProgress,
  aiNodeRunning,
  aiUsage,
  cancelAiJob,
  defaultAiState,
  queueAiJob,
  stepAi,
  suggestionToRule,
} from '../src/ai.js';
import { addRule, normalizeCustomSpec } from '../src/rules.js';

const seed = await loadSeed();

test('ai: default state carries real queue/results fields and matching tier usage', () => {
  const state = createInitialState(seed);
  assert.equal(state.ai.tier, '8B');
  assert.deepEqual(state.ai.queue, []);
  assert.equal(state.ai.active, null);
  // S17f: four advisory result slots joined the original four.
  assert.deepEqual(state.ai.results, { forecast: null, diagnosis: [], suggestions: [], audit: null, powerPlan: null, ration: null, pestScan: null, gateDigest: null });
  const u = aiUsage(state, seed);
  assert.equal(u.running, false);
  assert.equal(u.drawW, 0);
  assert.equal(u.ramGB, 0);
  assert.equal(u.vramGB, 0);
  assert.equal(u.basePowerW, 230);
  assert.equal(u.baseRam, 6.4);
  assert.equal(u.baseVram, 4.8);
});

test('ai: jobs need AI_NODE on; running job adds real watts, RAM and VRAM', () => {
  const state = createInitialState(seed);
  const off = queueAiJob(state, seed, 'forecast');
  assert.equal(off.ok, false);
  assert.equal(off.reason, 'node_off');

  setRelay(state, seed, 'AI_NODE', true, 'test');
  assert.equal(aiNodeRunning(state), true);
  const base = aiUsage(state, seed);
  assert.equal(base.drawW, 230);
  assert.equal(base.ramGB, 6.4);
  assert.equal(base.vramGB, 4.8);

  const res = queueAiJob(state, seed, 'forecast');
  assert.equal(res.ok, true);
  assert.equal(state.ai.active.jobId, 'forecast');
  assert.equal(state.ai.active.remainingMin, 60);
  const busy = aiUsage(state, seed);
  assert.equal(busy.extraW, Math.round(230 * 0.45));
  assert.equal(busy.drawW, 230 + Math.round(230 * 0.45));
  assert.equal(busy.ramGB, 6.8);
  assert.equal(busy.vramGB, 5.2);
  assert.equal(aiJobProgress(state), 0);
});

test('ai: queue cap is 3 pending + 1 active, unknown job ids are rejected', () => {
  const state = createInitialState(seed);
  setRelay(state, seed, 'AI_NODE', true, 'test');
  assert.equal(queueAiJob(state, seed, 'nope').reason, 'unknown');
  assert.equal(queueAiJob(state, seed, 'forecast').ok, true);
  for (let i = 0; i < MAX_AI_QUEUE; i++) assert.equal(queueAiJob(state, seed, 'audit').ok, true);
  assert.equal(state.ai.queue.length, MAX_AI_QUEUE);
  assert.equal(queueAiJob(state, seed, 'audit').reason, 'full');
});

test('ai: forecast job completes in 60 powered minutes and writes results + stats + XP', () => {
  const state = createInitialState(seed);
  setRelay(state, seed, 'AI_NODE', true, 'test');
  queueAiJob(state, seed, 'forecast');
  const xp0 = state.operator.xp;
  const events = [];
  for (let i = 0; i < 59; i++) stepAi(state, seed, events);
  assert.ok(state.ai.active, 'job still active at 59 min');
  assert.ok(aiJobProgress(state) > 0.9);
  stepAi(state, seed, events);
  assert.equal(state.ai.active, null);
  assert.ok(state.ai.results.forecast, 'forecast result stored');
  assert.ok(state.ai.results.forecast.day >= 1);
  assert.equal(state.ai.lastJob.jobId, 'forecast');
  assert.equal(state.stats.aiJobs, 1);
  assert.equal(state.operator.xp, xp0 + 8);
  assert.ok(events.some((e) => e.type === 'activity' && e.activity && e.activity.kind === 'ai'));
  assert.ok(state.alerts.some((a) => a.event_key.startsWith('AI_JOB:forecast')));
});

test('ai: job pauses when AI_NODE turns off and resumes when powered again', () => {
  const state = createInitialState(seed);
  setRelay(state, seed, 'AI_NODE', true, 'test');
  queueAiJob(state, seed, 'audit');
  for (let i = 0; i < 10; i++) stepAi(state, seed, []);
  const left = state.ai.active.remainingMin;
  assert.equal(left, AI_JOBS.find((j) => j.id === 'audit').durationMin - 10);
  setRelay(state, seed, 'AI_NODE', false, 'test');
  for (let i = 0; i < 20; i++) stepAi(state, seed, []);
  assert.equal(state.ai.active.remainingMin, left, 'no progress while unpowered');
  setRelay(state, seed, 'AI_NODE', true, 'test');
  stepAi(state, seed, []);
  assert.equal(state.ai.active.remainingMin, left - 1);
});

test('ai: cancel clears the active job and the next queued job starts on the next tick', () => {
  const state = createInitialState(seed);
  setRelay(state, seed, 'AI_NODE', true, 'test');
  queueAiJob(state, seed, 'diagnose');
  queueAiJob(state, seed, 'audit');
  const res = cancelAiJob(state);
  assert.equal(res.ok, true);
  assert.equal(state.ai.active, null);
  assert.equal(state.ai.lastJob.status, 'cancelled');
  stepAi(state, seed, []);
  assert.equal(state.ai.active.jobId, 'audit');
  assert.equal(cancelAiJob(createInitialState(seed)).ok, false);
});

test('ai: diagnose / ruleSuggest / audit produce real results, suggestion converts into a working rule', () => {
  const state = createInitialState(seed);
  setRelay(state, seed, 'AI_NODE', true, 'test');
  state.farm.plots[0].moisture = 12; // dry bed → diagnosis hit
  state.energy.battery.soc = 25;

  state.ai.active = { jobId: 'diagnose', remainingMin: 1, totalMin: 120, startedClock: state.clockMin };
  stepAi(state, seed, []);
  assert.ok(state.ai.results.diagnosis.some((p) => p.plotId === state.farm.plots[0].id && p.issues.includes('dry')));

  state.ai.active = { jobId: 'ruleSuggest', remainingMin: 1, totalMin: 150, startedClock: state.clockMin };
  stepAi(state, seed, []);
  assert.ok(state.ai.results.suggestions.length >= 1);
  const before = state.rules.length;
  const sug = suggestionToRule(state, seed, 0);
  assert.equal(sug.ok, true);
  const built = normalizeCustomSpec(state, sug.spec);
  assert.equal(built.ok, true);
  const added = addRule(state, sug.spec);
  assert.equal(added.ok, true);
  assert.equal(state.rules.length, before + 1);
  assert.equal(added.rule.custom, true);
  sug.remove();
  assert.equal(state.ai.results.suggestions.length, 0);

  state.ai.active = { jobId: 'audit', remainingMin: 1, totalMin: 45, startedClock: state.clockMin };
  stepAi(state, seed, []);
  assert.ok(state.ai.results.audit);
  // audit.total counts alerts before its own completion alert is pushed
  assert.equal(state.ai.results.audit.total, state.alerts.length - 1);
});

test('ai: power reaches the real relay + energy step (watts reflect base + job surcharge)', () => {
  const state = createInitialState(seed);
  state.energy.battery.soc = 90;
  setRelay(state, seed, 'AI_NODE', true, 'test');
  stepMinute(state, seed);
  const baseDraw = state.energy.relays.AI_NODE.watts;
  assert.equal(Math.round(baseDraw), 230);
  queueAiJob(state, seed, 'ruleSuggest');
  stepMinute(state, seed);
  assert.equal(state.energy.relays.AI_NODE.watts, 230 + Math.round(230 * 0.9));
  assert.ok(state.energy.relays.AI_NODE.drawW > baseDraw);
});

test('ai: defaultAiState matches tier and hydrateState repairs broken Phase-3 AI fields', () => {
  const tier = seed.aiTiers.find((t) => t.id === '14B');
  const def = defaultAiState(tier);
  assert.equal(def.vramGB, tier.gameVramGB);
  assert.equal(def.ramGB, tier.gameRamGB);
  assert.equal(def.accuracy, tier.gameAccuracy);

  const good = createInitialState(seed);
  const raw = JSON.parse(JSON.stringify(good));
  raw.ai.queue = [{ jobId: 'bogus' }, { jobId: 'audit', remainingMin: 10, totalMin: 45 }, { jobId: 'forecast', remainingMin: 5, totalMin: 60 }];
  raw.ai.active = { jobId: 'ghost', remainingMin: 3, totalMin: 10 };
  raw.ai.results = { forecast: null, diagnosis: 'bad', suggestions: null, audit: null };
  const fixed = hydrateState(raw);
  assert.deepEqual(fixed.ai.queue.map((q) => q.jobId), ['audit', 'forecast']);
  assert.equal(fixed.ai.active, null);
  assert.deepEqual(fixed.ai.results.diagnosis, []);
  assert.deepEqual(fixed.ai.results.suggestions, []);
  assert.equal(fixed.settings.ruleEditorOpen, false);
});
