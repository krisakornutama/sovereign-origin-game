#!/usr/bin/env node
// scripts/qa/run-s71-time.mjs — S71 visitor / knock timing balance probe (pure Node, no browser).
//
// Compares the 4 balance-sim strategies BEFORE (pre-S71 timing: seed.constants.s71TimeFx = { weather: false,
// persona: false } → base CAM windows, no persona arrival offsets, no rain delay/cancel, knocks untimed)
// with AFTER (shipped S71 timing: persona offsets VISITOR_TIME_SHIFT + STORM cancels / HEAVY_RAIN delays
// 45 min for visitors and knocks). Also proves the neutrality contract:
//   - s71TimeFx defaults on; false / null / { weather:false, persona:false } all = neutral
//   - neutral schedule rows equal the base CAM windows (startMin === baseStartMin, no shift/delay)
//   - a neutral-seed run is bit-identical to an explicit `s71TimeFx: false` run
//   - weather helpers: worldWeatherSeed = mix32(worldSeed, 0x77), weatherDelay rules
// Prints a before/after table (headline + visitor/knock outcome counts) for the owner's sign-off and
// writes .qa/s71-time.json. The owner must review the numbers before S71 is marked complete.
//
// Usage: node scripts/qa/run-s71-time.mjs [--days N] [--json]
// Exit code is non-zero when any check fails, a run throws or any NaN appears.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadSeed } from '../../src/seed.js';
import { mix32 } from '../../src/util.js';
import {
  WEATHER_DELAY_MIN,
  genDayWeather,
  weatherDelay,
  worldWeatherAt,
  worldWeatherSeed,
} from '../../src/weather.js';
import {
  camSchedule,
  regularVisitorId,
  s71TimeFx,
  VISITOR_TIME_SHIFT,
  VISITOR_LATEST_REGULAR_MIN,
  VISITOR_LATEST_RARE_MIN,
} from '../../src/camera.js';
import { visitorSchedule } from '../../src/visitors.js';
import { homeSchedule, KNOCK_LATEST_MIN } from '../../src/homeEvents.js';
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
const cloneSeed = (s71TimeFx) => ({ ...seed, constants: { ...seed.constants, s71TimeFx } });
const NEUTRAL = { weather: false, persona: false };
const seedBefore = cloneSeed(NEUTRAL);
const seedBeforeOff = cloneSeed(false);
const seedAfter = seed;
const WS = 0x516c01;

let before = {};
let after = {};
let elapsedMs = 0;
try {
  // ── A. contract checks (override + weather helpers + schedules) ───────────────
  if (!json) console.log('S71 timing contract:');
  check('s71TimeFx: default on, neutral object / false / null → both off, partial merges',
    JSON.stringify(s71TimeFx(seedAfter)) === JSON.stringify({ weather: true, persona: true }) &&
      JSON.stringify(s71TimeFx(seedBefore)) === JSON.stringify(NEUTRAL) &&
      JSON.stringify(s71TimeFx(cloneSeed({ weather: false }))) === JSON.stringify({ weather: false, persona: true }),
    `live=${JSON.stringify(s71TimeFx(seedAfter))} neutral=${JSON.stringify(s71TimeFx(seedBefore))}`);

  check('worldWeatherSeed = mix32(worldSeed, 0x77) and worldWeatherAt matches genDayWeather blocks',
    worldWeatherSeed(WS) === mix32(WS >>> 0, 0x77) &&
      [1, 30, 60, 90].every((d) => {
        const day = genDayWeather(worldWeatherSeed(WS), d);
        return [0, 360, 720, 1080, 1439].every((m) => worldWeatherAt(WS, d, m) === day.blocks[Math.floor(m / 360)]);
      }),
    `weatherSeed=${worldWeatherSeed(WS)}`);

  const storm = weatherDelay(750, 1080, () => 'STORM');
  const heavy = weatherDelay(750, 1080, (m) => (m >= 750 + WEATHER_DELAY_MIN ? 'SUNNY' : 'HEAVY_RAIN'));
  const past = weatherDelay(1060, 1080, () => 'HEAVY_RAIN');
  const dry = weatherDelay(750, 1080, () => 'SUNNY');
  check('weatherDelay: STORM cancels · HEAVY_RAIN +45 · past cutoff cancels · SUNNY unchanged',
    storm.cancelled && heavy.delayed && heavy.startMin === 750 + WEATHER_DELAY_MIN && past.cancelled && !dry.delayed && dry.startMin === 750,
    `storm=${storm.reason} heavy=${heavy.startMin} past=${past.reason}`);

  const baseMirror = Array.from({ length: 60 }, (_, i) => i + 1).every((d) => {
    const rows = visitorSchedule(WS, d, NEUTRAL);
    const cam = camSchedule(WS, d, NEUTRAL).filter((e) => e.kind === 'visitor');
    return rows.length === cam.length && rows.every((r) => r.startMin === r.baseStartMin && r.personaShiftMin === 0 && r.weatherShift === null);
  });
  check('neutral visitorSchedule === base CAM windows (no persona offset, no rain shift/cancel)', baseMirror);

  let stormRows = 0;
  let delayedRows = 0;
  let personaRows = 0;
  let badRows = 0;
  for (let d = 1; d <= 90; d++) {
    const base = visitorSchedule(WS, d, NEUTRAL);
    const live = visitorSchedule(WS, d);
    if (live.length < base.length) stormRows += base.length - live.length;
    for (const r of live) {
      const b = base.find((x) => x.rare === r.rare);
      const shift = VISITOR_TIME_SHIFT[r.visitorId];
      const exp = b ? b.startMin + shift + (r.weatherShift === 'heavy_rain' ? WEATHER_DELAY_MIN : 0) : NaN;
      if (!b || r.startMin !== exp || r.startMin > (r.rare ? VISITOR_LATEST_RARE_MIN : VISITOR_LATEST_REGULAR_MIN)) badRows++;
      if (r.weatherShift === 'heavy_rain') delayedRows++;
      if (shift !== 0) personaRows++;
    }
  }
  check('live visitor timing: persona offsets + heavy-rain +45, none past cutoff, storm rows cancelled',
    badRows === 0 && stormRows >= 1 && delayedRows >= 1 && personaRows >= 1,
    `90d WS=${WS}: cancelled ${stormRows}, delayed ${delayedRows}, persona-shifted ${personaRows}, mismatches ${badRows}`);

  let kStorm = 0;
  let kDelay = 0;
  let kBad = 0;
  for (let d = 3; d <= 200; d++) {
    const base = homeSchedule(WS, d, { weather: false }).find((r) => r.kind === 'knock');
    const live = homeSchedule(WS, d).find((r) => r.kind === 'knock');
    if (!base) { if (live) kBad++; continue; }
    const w = worldWeatherAt(WS, d, base.startMin);
    if (w === 'STORM') { if (live) kBad++; else kStorm++; }
    else if (live && live.startMin === base.startMin + (w === 'HEAVY_RAIN' ? WEATHER_DELAY_MIN : 0) && live.startMin <= KNOCK_LATEST_MIN && live.variant === base.variant) {
      if (w === 'HEAVY_RAIN') kDelay++;
    } else if (!(w === 'HEAVY_RAIN' && !live)) kBad++;
  }
  check('live knock timing: storm cancels, heavy rain +45 inside the 02:30 window, variant kept',
    kBad === 0 && kStorm >= 1 && (kDelay >= 1 || kStorm >= 1),
    `200d WS=${WS}: cancelled ${kStorm}, delayed ${kDelay}, mismatches ${kBad}`);

  // ── B. neutral identity: {weather:false,persona:false} === false override ─────
  const idA = runStrategy('steward', seedBefore, Math.min(20, days), undefined, false);
  const idB = runStrategy('steward', seedBeforeOff, Math.min(20, days), undefined, false);
  check('s71TimeFx={...neutral} and s71TimeFx=false produce identical run results',
    JSON.stringify(idA) === JSON.stringify(idB) && idA.nan.length === 0 && !idA.error,
    `daysLived ${idA.daysLived} / ${idB.daysLived} · hp ${idA.hp} / ${idB.hp}`);

  // ── C. before/after over the 4 strategies ─────────────────────────────────────
  const t0 = Date.now();
  for (const name of STRATEGIES) {
    before[name] = runStrategy(name, seedBefore, days, undefined, false);
    after[name] = runStrategy(name, seedAfter, days, undefined, false);
  }
  elapsedMs = Date.now() - t0;
  const badRun = STRATEGIES.filter((n) => [before[n], after[n]].some((r) => r.error || r.nan.length > 0));
  check('all 8 runs finite, no exceptions, no NaN', badRun.length === 0, badRun.length ? `failed: ${badRun.join(', ')}` : `${elapsedMs}ms`);

  // ── D. report table ──────────────────────────────────────────────────────────
  if (!json) {
    console.log('');
    console.log(`S71 visitor / knock timing — BEFORE (neutral) vs AFTER (persona offsets + storm cancel / heavy rain +45) · horizon ${days}d · ${elapsedMs}ms`);
    console.log(`persona offsets: ${Object.entries(VISITOR_TIME_SHIFT).map(([k, v]) => `${k} ${v >= 0 ? '+' : ''}${v}`).join(' · ')} min`);
    console.log('');
    const cols = ['strategy', 'run', 'status', 'days', 'runway', 'minSoc', 'harv', 'spoiled', 'hp', 'stress', 'visits', 'greet', 'turned', 'ign', 'gifts', 'robs', 'rare', 'knocks', 'kIgn', 'kRob', 'leaks'];
    const widths = [8, 6, 8, 10, 8, 7, 5, 8, 4, 6, 6, 5, 6, 7, 5, 5, 4, 6, 4, 4, 4];
    const row = (name, run, r) => {
      const v = r.visitorStats || {};
      const h = r.homeStats || {};
      return [
        (run === 'before' ? name : '').padEnd(widths[0]),
        run.padEnd(widths[1]),
        String(r.status).padEnd(widths[2]),
        `${r.daysLived.toFixed(1)}/${r.requestedDays}`.padEnd(widths[3]),
        `${r.runwayDays.toFixed(1)}d`.padStart(widths[4]),
        `${r.minSoc.toFixed(1)}%`.padStart(widths[5]),
        String(r.harvests).padStart(widths[6]),
        String(r.spoiledKcal).padStart(widths[7]),
        String(r.hp).padStart(widths[8]),
        String(r.stress).padStart(widths[9]),
        String(Math.round(v.visits || 0)).padStart(widths[10]),
        String(Math.round(v.greeted || 0)).padStart(widths[11]),
        String(Math.round(v.turned || 0)).padStart(widths[12]),
        String(Math.round(v.ignored || 0)).padStart(widths[13]),
        String(Math.round(v.gifts || 0)).padStart(widths[14]),
        String(Math.round(v.robbed || 0)).padStart(widths[15]),
        String(Math.round(v.rare || 0)).padStart(widths[16]),
        String(Math.round(h.knock || 0)).padStart(widths[17]),
        String(Math.round(h.ignored || 0)).padStart(widths[18]),
        String(Math.round(h.robbed || 0)).padStart(widths[19]),
        String(Math.round(h.leak || 0)).padStart(widths[20]),
      ].join(' ');
    };
    console.log(cols.map((c, i) => (i < 3 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join(' '));
    console.log(widths.map((w) => '-'.repeat(w)).join(' '));
    for (const n of STRATEGIES) {
      console.log(row(n, 'before', before[n]));
      console.log(row(n, 'after', after[n]));
    }
    console.log('');
    console.log('delta (after − before):');
    const d = (x, y, digits = 0) => `${y - x >= 0 ? '+' : ''}${(y - x).toFixed(digits)}`;
    for (const n of STRATEGIES) {
      const b = before[n];
      const a = after[n];
      const vb = b.visitorStats || {};
      const va = a.visitorStats || {};
      const hb = b.homeStats || {};
      const ha = a.homeStats || {};
      console.log(
        `  ${n.padEnd(9)} days ${d(b.daysLived, a.daysLived, 1)} · runway ${d(b.runwayDays, a.runwayDays, 1)}d · minSoc ${d(b.minSoc, a.minSoc, 1)}% · ` +
          `harv ${d(b.harvests, a.harvests)} · spoiled ${d(b.spoiledKcal, a.spoiledKcal)} kcal · hp ${d(b.hp, a.hp)} · stress ${d(b.stress, a.stress)} · ` +
          `visits ${d(vb.visits || 0, va.visits || 0)} · greet ${d(vb.greeted || 0, va.greeted || 0)} · turned ${d(vb.turned || 0, va.turned || 0)} · ` +
          `ign ${d(vb.ignored || 0, va.ignored || 0)} · gifts ${d(vb.gifts || 0, va.gifts || 0)} · robbed ${d(vb.robbed || 0, va.robbed || 0)} · rare ${d(vb.rare || 0, va.rare || 0)} · ` +
          `knocks ${d(hb.knock || 0, ha.knock || 0)} · kIgn ${d(hb.ignored || 0, ha.ignored || 0)} · kRob ${d(hb.robbed || 0, ha.robbed || 0)} · leaks ${d(hb.leak || 0, ha.leak || 0)}`
      );
    }
  }

  // ── E. report artifact (.qa is gitignored) ───────────────────────────────────
  try {
    mkdirSync(join(ROOT, '.qa'), { recursive: true });
    writeFileSync(
      join(ROOT, '.qa', 's71-time.json'),
      JSON.stringify({ days, timing: { persona: VISITOR_TIME_SHIFT, delayMin: WEATHER_DELAY_MIN, latest: { regular: VISITOR_LATEST_REGULAR_MIN, rare: VISITOR_LATEST_RARE_MIN, knock: KNOCK_LATEST_MIN } }, neutral: NEUTRAL, before, after }, null, 2)
    );
  } catch (err) {
    check('write .qa/s71-time.json', false, String(err && err.message ? err.message : err));
  }
} catch (err) {
  check('probe completed without throwing', false, String(err && err.stack ? err.stack : err));
  console.error(err);
}

if (json) {
  console.log(JSON.stringify({ days, before, after, checks: results }, null, 2));
}
const failed = results.filter((r) => !r.ok);
const passed = results.length - failed.length;
if (!json) {
  console.log('');
  console.log(`qa:s71-time ${passed}/${results.length} passed`);
}
process.exitCode = failed.length ? 1 : 0;
