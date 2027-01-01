#!/usr/bin/env node
// scripts/sim-story.mjs — P1 multi-seed probe for the hybrid story layer (20–50 seeds × 90 days).
//
// Reuses the canonical sensible `steward` auto-policy from scripts/balance-sim.mjs (same seed
// data, same 90-day horizon, opt-in `collectStory` telemetry only) and asserts across seeds:
//   - no exception, no non-finite number, no fatal outcome (no seed ends in defeat);
//   - no back-to-back crises (two crisis starts never share a minute; every seed's crisis log
//     stays a normal paced sequence) — the story layer never stacks emergencies;
//   - story beats: at most one per day, >= STORY_MIN_GAP_DAYS apart, fired day inside the
//     beat window, every window resolved (no pending) by Day 90, flags / evidence / alerts
//     consistent, evidence keys exist in DICT;
//   - gateStyle counts equal the recorded knock + visitor decisions, tone derived from counts;
//   - determinism: the first seeds are re-run and must reproduce the same story + outcome;
//   - coverage: beats both fire and get missed across seeds (not a scripted rail).
//
// Usage: node scripts/sim-story.mjs [--seeds N] [--quick] [--json]

import { loadSeed } from '../src/seed.js';
import { runStrategy } from './balance-sim.mjs';
import {
  STORY_BEATS,
  STORY_FIRED_FLAG,
  STORY_LAST_DAY_FLAG,
  STORY_MIN_GAP_DAYS,
  getStoryBeat,
} from '../src/storyBeats.js';
import { gateTone } from '../src/storyState.js';
import { hasKey } from '../src/i18n.js';

const DEFAULT_SEEDS = 20;
const MIN_SEEDS = 4;
const MAX_SEEDS = 50;
const MIN_PER_SEED = 6;
const MIN_AVG_FIRED = 8;
const MIN_DISTINCT_FIRED = 10;
const MIN_DISTINCT_MISSED = 1;
const DETERMINISM_SEEDS = 2;
const CLUE_KEYS = ['clue_feed', 'clue_help', 'clue_scout'];
const EVIDENCE_KINDS = ['clue', 'testimony', 'artifact', 'photo', 'log'];

function parseArgs(argv) {
  const out = { seeds: DEFAULT_SEEDS, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--seeds') out.seeds = Math.max(MIN_SEEDS, Math.min(MAX_SEEDS, parseInt(argv[++i], 10) || DEFAULT_SEEDS));
    else if (a === '--quick') out.seeds = MIN_SEEDS;
    else if (a === '--json') out.json = true;
  }
  return out;
}

/** Deterministic, well-mixed seed integers (never the canonical 0x516c01 baseline). */
const seedIntFor = (i) => Math.imul(i + 1, 0x9e3779b1) >>> 0;

function checkRun(r, seedInt) {
  const fail = [];
  if (!r || typeof r !== 'object') return { fail: [`seed ${seedInt}: no result`], stats: null };
  if (r.error) fail.push(`error: ${String(r.error).split('\n')[0]}`);
  if (Array.isArray(r.nan) && r.nan.length) fail.push(`non-finite: ${r.nan.slice(0, 4).join(', ')}`);
  if (r.status === 'defeat') fail.push(`fatal outcome: ${r.reason || 'defeat'} on day ${r.day}`);
  const story = r.story;
  if (!story) {
    fail.push('missing story telemetry');
    return { fail, stats: null };
  }
  const flags = story.flags || {};
  const summary = Array.isArray(story.summary) ? story.summary : [];
  const fired = summary.filter((b) => b.status === 'fired');
  const missed = summary.filter((b) => b.status === 'missed');
  const pending = summary.filter((b) => b.status === 'pending');
  if (summary.length !== STORY_BEATS.length) fail.push(`summary has ${summary.length} beats (expected ${STORY_BEATS.length})`);
  if (pending.length) fail.push(`unresolved beats at end: ${pending.map((b) => b.id).join(', ')}`);
  if (Array.isArray(story.fired) && story.fired.length !== fired.length) fail.push('fired id list mismatches summary');

  // pacing: one beat per day, min gap, inside the window
  const firedDays = fired.map((b) => b.day).sort((a, b) => a - b);
  for (let i = 0; i < firedDays.length; i++) {
    if (i > 0 && firedDays[i] - firedDays[i - 1] < STORY_MIN_GAP_DAYS) {
      fail.push(`beats fired only ${firedDays[i] - firedDays[i - 1]} day(s) apart (day ${firedDays[i - 1]} → ${firedDays[i]})`);
    }
    const def = getStoryBeat(summary.find((b) => b.day === firedDays[i] && b.status === 'fired').id);
    if (firedDays[i] < def.openDay || firedDays[i] > def.closeDay) fail.push(`${def.id} fired outside its window on day ${firedDays[i]}`);
  }
  if (new Set(firedDays).size !== firedDays.length) fail.push('two beats fired on the same day');

  // flags
  for (const b of fired) if (flags[`beat_${b.id}`] !== b.day) fail.push(`flag beat_${b.id}=${flags[`beat_${b.id}`]} (expected ${b.day})`);
  for (const b of missed) if (flags[`beat_${b.id}`] !== 0) fail.push(`missed flag beat_${b.id}=${flags[`beat_${b.id}`]} (expected 0)`);
  if (firedDays.length) {
    const last = firedDays[firedDays.length - 1];
    if (flags[STORY_LAST_DAY_FLAG] !== last) fail.push(`last-beat-day flag ${flags[STORY_LAST_DAY_FLAG]} != ${last}`);
  }
  if (flags[STORY_FIRED_FLAG] !== fired.length) fail.push(`fired counter ${flags[STORY_FIRED_FLAG]} != ${fired.length}`);
  if (story.storyAlerts !== fired.length) fail.push(`story alert events ${story.storyAlerts} != fired beats ${fired.length}`);

  // evidence
  const ev = Array.isArray(story.evidence) ? story.evidence : [];
  if (ev.length > 40) fail.push(`evidenceLog overflow (${ev.length} > 40)`);
  const evIds = ev.map((e) => e.id);
  if (new Set(evIds).size !== evIds.length) fail.push('duplicate evidence ids');
  for (const e of ev) {
    if (!EVIDENCE_KINDS.includes(e.kind)) fail.push(`bad evidence kind ${e.kind}`);
    if (typeof e.key !== 'string' || !hasKey(e.key)) fail.push(`evidence key missing from DICT: ${e.key}`);
  }
  for (const b of fired) if (!evIds.includes(`beat:${b.id}`)) fail.push(`missing beat evidence beat:${b.id}`);
  for (const b of missed) if (evIds.includes(`beat:${b.id}`)) fail.push(`missed beat wrote evidence beat:${b.id}`);
  for (const id of evIds) {
    if (id.startsWith('clue:')) {
      const clue = id.split(':')[2];
      if (!CLUE_KEYS.includes(`clue_${clue}`)) fail.push(`unexpected clue evidence ${id}`);
    } else if (!id.startsWith('beat:')) fail.push(`unexpected evidence id ${id}`);
  }

  // gateStyle consistency with the hook counters
  const g = story.gate || { counts: { open: 0, guarded: 0, closed: 0 }, tone: 'neutral' };
  const c = g.counts || {};
  for (const k of ['open', 'guarded', 'closed']) {
    if (!Number.isInteger(c[k]) || c[k] < 0) fail.push(`bad gate count ${k}=${c[k]}`);
  }
  if (g.tone !== gateTone(c)) fail.push(`gate tone ${g.tone} does not match counts`);
  const knockCount = Number(flags.knock_count) || 0;
  const visitorCount = Number(flags.visitor_count) || 0;
  if ((c.open || 0) + (c.guarded || 0) + (c.closed || 0) !== knockCount + visitorCount) {
    fail.push(`gate counts ${(c.open || 0) + (c.guarded || 0) + (c.closed || 0)} != knock ${knockCount} + visitor ${visitorCount}`);
  }

  // crisis pacing: no two crisis starts in the same minute (no back-to-back bursts)
  const cs = Array.isArray(story.crisisStarts) ? story.crisisStarts : [];
  let minGap = Infinity;
  for (let i = 1; i < cs.length; i++) {
    const gap = cs[i] - cs[i - 1];
    if (gap < minGap) minGap = gap;
    if (gap <= 0) fail.push(`two crises started at clock ${cs[i]} (back-to-back)`);
  }
  const crisisStartsTotal = Object.values(r.crisisMix || {}).reduce((a, b) => a + b, 0);
  if (cs.length !== crisisStartsTotal) fail.push(`crisisStarts ${cs.length} != crisisMix total ${crisisStartsTotal}`);

  return {
    fail,
    stats: {
      seedInt,
      status: r.status,
      day: r.day,
      fired: fired.length,
      missed: missed.length,
      firedIds: fired.slice().sort((a, b) => a.day - b.day).map((b) => b.id),
      missedIds: missed.map((b) => b.id),
      evidence: ev.length,
      gate: `${c.open}/${c.guarded}/${c.closed} ${g.tone}`,
      crises: cs.length,
      minCrisisGap: Number.isFinite(minGap) ? minGap : null,
    },
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const seed = await loadSeed();
  const t0 = Date.now();
  const runs = [];
  const stats = [];
  const failures = [];

  for (let i = 0; i < args.seeds; i++) {
    const seedInt = seedIntFor(i);
    const r = runStrategy('steward', seed, 90, seedInt, false, { collectStory: true });
    const res = checkRun(r, seedInt);
    runs.push({ seedInt, r });
    if (res.stats) stats.push(res.stats);
    for (const f of res.fail) failures.push(`[seed ${seedInt}] ${f}`);
  }

  // determinism: re-run the first seeds and compare story + headline numbers exactly
  for (let i = 0; i < Math.min(DETERMINISM_SEEDS, args.seeds); i++) {
    const seedInt = seedIntFor(i);
    const a = runs[i].r;
    const b = runStrategy('steward', seed, 90, seedInt, false, { collectStory: true });
    const pick = (r) => JSON.stringify({
      status: r.status, day: r.day, daysLived: r.daysLived, hp: r.hp, stress: r.stress, harvests: r.harvests,
      blackouts: r.blackouts, story: r.story,
    });
    if (pick(a) !== pick(b)) failures.push(`[seed ${seedInt}] non-deterministic: second run differs`);
  }

  // aggregate coverage + balance thresholds
  const perBeat = Object.fromEntries(STORY_BEATS.map((b) => [b.id, { fired: 0, missed: 0 }]));
  for (const s of stats) {
    for (const id of s.firedIds) perBeat[id].fired += 1;
    for (const id of s.missedIds) perBeat[id].missed += 1;
    if (s.fired < MIN_PER_SEED) failures.push(`[seed ${s.seedInt}] only ${s.fired} beats fired (expected >= ${MIN_PER_SEED})`);
  }
  const n = stats.length || 1;
  const avgFired = stats.reduce((a, s) => a + s.fired, 0) / n;
  const minFired = stats.length ? Math.min(...stats.map((s) => s.fired)) : 0;
  const maxFired = stats.length ? Math.max(...stats.map((s) => s.fired)) : 0;
  const distinctFired = Object.values(perBeat).filter((v) => v.fired > 0).length;
  const distinctMissed = Object.values(perBeat).filter((v) => v.missed > 0).length;
  const totalCrises = stats.reduce((a, s) => a + s.crises, 0);
  const gaps = stats.map((s) => s.minCrisisGap).filter((g) => g != null);
  const minCrisisGap = gaps.length ? Math.min(...gaps) : null;
  if (avgFired < MIN_AVG_FIRED) failures.push(`average fired beats ${avgFired.toFixed(2)} < ${MIN_AVG_FIRED}`);
  if (distinctFired < MIN_DISTINCT_FIRED) failures.push(`only ${distinctFired} distinct beats fired across seeds (expected >= ${MIN_DISTINCT_FIRED})`);
  if (distinctMissed < MIN_DISTINCT_MISSED) failures.push(`no beat was ever missed across seeds (expected >= ${MIN_DISTINCT_MISSED} distinct missed)`);

  const summary = {
    seeds: args.seeds,
    avgFired: Number(avgFired.toFixed(2)),
    minFired,
    maxFired,
    distinctFired,
    distinctMissed,
    totalCrises,
    minCrisisGap,
    determinismSeeds: Math.min(DETERMINISM_SEEDS, args.seeds),
    perBeat,
    failures,
    elapsedMs: Date.now() - t0,
    ok: failures.length === 0,
  };

  if (args.json) {
    console.log(JSON.stringify({ summary, stats }, null, 2));
  } else {
    for (const s of stats) {
      console.log(
        `seed ${String(s.seedInt).padStart(10)}  ${s.status.padEnd(8)} d${String(s.day).padStart(2)}  beats ${String(s.fired).padStart(2)}/${STORY_BEATS.length}` +
          `  missed ${s.missed}  evidence ${String(s.evidence).padStart(2)}  gate ${s.gate.padEnd(14)}  crises ${String(s.crises).padStart(3)}  minGap ${s.minCrisisGap ?? '—'}m`
      );
    }
    console.log('');
    console.log('beat coverage (fired / missed across seeds):');
    for (const def of STORY_BEATS) {
      const v = perBeat[def.id];
      console.log(`  ${def.id.padEnd(18)} D${String(def.openDay).padStart(2)}–D${String(def.closeDay).padStart(2)} ${def.timeWindow}  fired ${String(v.fired).padStart(2)}  missed ${String(v.missed).padStart(2)}`);
    }
    console.log('');
    console.log(
      `P1 sim-story · ${args.seeds} seeds × 90d · beats avg ${summary.avgFired} (min ${minFired}, max ${maxFired}) · distinct fired ${distinctFired}/${STORY_BEATS.length}, missed ${distinctMissed}` +
        ` · ${totalCrises} crises (min gap ${minCrisisGap ?? '—'}m) · determinism ${summary.determinismSeeds}/${summary.determinismSeeds} · ${summary.elapsedMs}ms · ` +
        (summary.ok ? 'PASS' : `FAIL (${failures.length})`)
    );
    for (const f of failures.slice(0, 20)) console.error(`  FAIL ${f}`);
  }
  return summary.ok ? 0 : 1;
}

process.exitCode = await main();
