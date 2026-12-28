#!/usr/bin/env node
// scripts/qa/run-season-sim.mjs — S70 season-effects balance probe (pure Node, no browser).
//
// Compares the 4 balance-sim strategies BEFORE (every seasonal multiplier neutral: ×1.0, ambient +0
// → the pre-S70 baseline) with AFTER (the S70 SEASON_FX table applied: solar factor, freezer load +
// ambient temperature, rain water, soil drying). It also proves the neutrality contract:
//   - seasonFxFor() falls back to neutral for unknown seasons / an empty override table
//   - an explicit all-1.0 table and `seasonFx` = {} produce identical run results
//   - solarRawW(h, wx, C, 1) === solarRawW(h, wx, C) and scales linearly with the factor
//   - early_dry (days 1-12, onboarding) is neutral in the shipped table
// Prints a before/after table for the owner's baseline sign-off and writes .qa/season-sim.json.
//
// Usage: node scripts/qa/run-season-sim.mjs [--days N] [--json]
// Exit code is non-zero when any check fails, a run throws or any NaN appears.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadSeed } from '../../src/seed.js';
import {
  NEUTRAL_SEASON_FX,
  SEASON_FX,
  SEASON_FX_KEYS,
  isNeutralSeasonFx,
  seasonFxFor,
  solarRawW,
} from '../../src/simulation.js';
import { runStrategy, STRATEGIES } from '../balance-sim.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
let days = 90;
let json = false;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--days') days = Math.max(1, Math.floor(Number(argv[++i]) || 90));
  else if (argv[i] === '--json') json = true;
}

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  if (!json) {
    const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
    console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 300)}` : ''}`);
  }
}

const seed = await loadSeed();
const C = seed.constants;
const cloneSeed = (seasonFx) => ({ ...seed, constants: { ...seed.constants, seasonFx } });
const seedNeutral = cloneSeed({}); // empty table → every season neutral (pre-S70 baseline)
const seedAllOnes = cloneSeed(
  Object.fromEntries(Object.keys(SEASON_FX).map((id) => [id, { ...NEUTRAL_SEASON_FX }]))
);
const neutralValues = SEASON_FX_KEYS.every((k) => NEUTRAL_SEASON_FX[k] === (k === 'ambientC' ? 0 : 1));

try {
  // ── A. multiplier table contract ─────────────────────────────────────────────
  if (!json) {
    console.log('S70 season multipliers (SEASON_FX):');
    for (const [id, row] of Object.entries(SEASON_FX)) {
      console.log(`  ${id.padEnd(13)} solar ×${row.solar}  freezerLoad ×${row.freezerLoad}  ambient ${row.ambientC >= 0 ? '+' : ''}${row.ambientC}°C  rain ×${row.rainWater}  soilDry ×${row.soilDry}`);
    }
    console.log('');
  }
  check('neutral values are ×1.0 (ambient +0)', neutralValues && NEUTRAL_SEASON_FX.solar === 1 && NEUTRAL_SEASON_FX.freezerLoad === 1 && NEUTRAL_SEASON_FX.ambientC === 0 && NEUTRAL_SEASON_FX.rainWater === 1 && NEUTRAL_SEASON_FX.soilDry === 1);
  check('six seasons, all finite', Object.keys(SEASON_FX).length === 6 && Object.values(SEASON_FX).every((r) => SEASON_FX_KEYS.every((k) => Number.isFinite(r[k]))));
  check('plan-fixed solar factors: monsoon 0.8 / storm_season 0.75 / heat_wave 1.05',
    SEASON_FX.monsoon.solar === 0.8 && SEASON_FX.storm_season.solar === 0.75 && SEASON_FX.heat_wave.solar === 1.05,
    JSON.stringify({ monsoon: SEASON_FX.monsoon.solar, storm_season: SEASON_FX.storm_season.solar, heat_wave: SEASON_FX.heat_wave.solar }));
  check('early_dry (days 1-12 onboarding) is neutral', isNeutralSeasonFx(SEASON_FX.early_dry), JSON.stringify(SEASON_FX.early_dry));
  check('unknown season / empty override → neutral fallback',
    isNeutralSeasonFx(seasonFxFor('no_such_season', seed)) && isNeutralSeasonFx(seasonFxFor('monsoon', seedNeutral)),
    JSON.stringify(seasonFxFor('monsoon', seedNeutral)));
  const custom = seasonFxFor('heat_wave', cloneSeed({ heat_wave: { solar: 0.5 } }));
  check('partial override merges over neutral (only solar 0.5 set)',
    custom.solar === 0.5 && custom.freezerLoad === 1 && custom.ambientC === 0 && custom.rainWater === 1 && custom.soilDry === 1,
    JSON.stringify(custom));

  // ── B. solarRawW neutrality + linearity ──────────────────────────────────────
  const noonNeutral = solarRawW(12, 'SUNNY', C);
  check('solarRawW(..., 1) is bit-identical to the 3-arg (pre-S70) call', solarRawW(12, 'SUNNY', C, 1) === noonNeutral && noonNeutral > 0, `noon neutral ${noonNeutral.toFixed(2)}W`);
  check('solarRawW scales linearly with the seasonal factor',
    Math.abs(solarRawW(12, 'SUNNY', C, 0.75) - noonNeutral * 0.75) < 1e-9 && Math.abs(solarRawW(12, 'SUNNY', C, 1.05) - noonNeutral * 1.05) < 1e-9,
    `×0.75=${solarRawW(12, 'SUNNY', C, 0.75).toFixed(2)}W ×1.05=${solarRawW(12, 'SUNNY', C, 1.05).toFixed(2)}W`);

  // ── C. baseline identity: {} override === explicit all-1.0 table ─────────────
  const idA = runStrategy('steward', seedNeutral, Math.min(20, days), undefined, false);
  const idB = runStrategy('steward', seedAllOnes, Math.min(20, days), undefined, false);
  check('all-1.0 table and seasonFx={} produce identical results (1.0 = old baseline)',
    JSON.stringify(idA) === JSON.stringify(idB) && idA.nan.length === 0 && !idA.error,
    `daysLived ${idA.daysLived} / ${idB.daysLived} · runway ${idA.runwayDays} / ${idB.runwayDays}`);

  // ── D. before/after over the 4 strategies ────────────────────────────────────
  const before = {};
  const after = {};
  const t0 = Date.now();
  for (const name of STRATEGIES) {
    before[name] = runStrategy(name, seedNeutral, days, undefined, false);
    after[name] = runStrategy(name, seed, days, undefined, false);
  }
  const elapsedMs = Date.now() - t0;
  const allRuns = [...Object.values(before), ...Object.values(after)];
  check('8 runs (4 strategies × before/after) finite, no exceptions, no NaN',
    allRuns.every((r) => !r.error && r.nan.length === 0),
    JSON.stringify(allRuns.filter((r) => r.error || r.nan.length).map((r) => ({ s: r.strategy, e: r.error, nan: r.nan }))));
  // determinism spot-check: idle reruns identical
  const d1 = runStrategy('idle', seedNeutral, Math.min(15, days), undefined, false);
  const d2 = runStrategy('idle', seedNeutral, Math.min(15, days), undefined, false);
  check('deterministic: two identical 15-day idle runs are byte-identical', JSON.stringify(d1) === JSON.stringify(d2));
  const changed = STRATEGIES.filter((n) => JSON.stringify(before[n]) !== JSON.stringify(after[n]));
  check('season table changes the mid/late-game strategies (steward + farmer); early-exit runs stay identical',
    changed.includes('steward') && changed.includes('farmer') && !changed.includes('careless'),
    `changed: ${changed.join(', ') || '(none)'}`);
  const fmtMetric = (r) => `${r.status}/${r.daysLived}d/minSoc ${r.minSoc}/frz ${r.maxFreezerC}/harv ${r.harvests}/spoil ${r.spoiledKcal}`;
  check('steward and farmer headline metrics differ before vs after',
    ['steward', 'farmer'].every((n) => fmtMetric(before[n]) !== fmtMetric(after[n])),
    ['steward', 'farmer'].map((n) => `${n}: ${fmtMetric(before[n])} → ${fmtMetric(after[n])}`).join(' | '));

  if (!json) {
    console.log('');
    console.log(`S70 season effects — BEFORE (all ×1.0 = old baseline) vs AFTER (SEASON_FX) · horizon ${days}d · ${elapsedMs}ms`);
    const cols = ['strategy', 'run', 'status', 'days', 'runway', 'minSoc', 'maxFrz', 'blackouts', 'harvest', 'spoilKcal', 'hp', 'stress'];
    const widths = [8, 6, 8, 10, 9, 8, 9, 9, 8, 11, 5, 7];
    const row = (name, run, r) => [
      (run === 'before' ? name : '').padEnd(widths[0]),
      run.padEnd(widths[1]),
      r.status.padEnd(widths[2]),
      `${r.daysLived.toFixed(1)}/${r.requestedDays}`.padEnd(widths[3]),
      `${r.runwayDays.toFixed(1)}d`.padStart(widths[4]),
      `${r.minSoc.toFixed(1)}%`.padStart(widths[5]),
      `${r.maxFreezerC.toFixed(1)}°C`.padStart(widths[6]),
      String(r.blackouts).padStart(widths[7]),
      String(r.harvests).padStart(widths[8]),
      String(r.spoiledKcal).padStart(widths[9]),
      String(r.hp).padStart(widths[10]),
      String(r.stress).padStart(widths[11]),
    ];
    console.log(cols.map((c, i) => (i < 4 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join(' '));
    console.log(widths.map((w) => '-'.repeat(w)).join(' '));
    for (const n of STRATEGIES) {
      console.log(row(n, 'before', before[n]).join(' '));
      console.log(row(n, 'after', after[n]).join(' '));
    }
    console.log('');
    console.log('delta (after − before):');
    for (const n of STRATEGIES) {
      const b = before[n];
      const a = after[n];
      const d = (x, y, digits = 1) => `${(y - x) >= 0 ? '+' : ''}${(y - x).toFixed(digits)}`;
      console.log(
        `  ${n.padEnd(9)} days ${d(b.daysLived, a.daysLived)} · runway ${d(b.runwayDays, a.runwayDays)}d · minSoc ${d(b.minSoc, a.minSoc)}% · maxFrz ${d(b.maxFreezerC, a.maxFreezerC)}°C · ` +
          `blackouts ${d(b.blackouts, a.blackouts, 0)} · harvests ${d(b.harvests, a.harvests, 0)} · spoiled ${d(b.spoiledKcal, a.spoiledKcal, 0)} kcal · hp ${d(b.hp, a.hp, 0)} · stress ${d(b.stress, a.stress, 0)}`
      );
    }
  }

  // ── E. report artifact (.qa is gitignored) ───────────────────────────────────
  try {
    mkdirSync(join(ROOT, '.qa'), { recursive: true });
    writeFileSync(
      join(ROOT, '.qa', 'season-sim.json'),
      JSON.stringify({ days, seasons: SEASON_FX, neutral: NEUTRAL_SEASON_FX, before, after }, null, 2)
    );
  } catch (err) {
    check('write .qa/season-sim.json', false, String(err && err.message ? err.message : err));
  }
} catch (err) {
  check('probe completed without throwing', false, String(err && err.stack ? err.stack : err));
  console.error(err);
}

if (json) {
  console.log(JSON.stringify({ days, seasons: SEASON_FX, before, after, checks: results }, null, 2));
}
const failed = results.filter((r) => !r.ok);
const passed = results.length - failed.length;
if (!json) {
  console.log('');
  console.log(`qa:season-sim ${passed}/${results.length} passed`);
}
process.exitCode = failed.length ? 1 : 0;
