// scripts/qa/run-rain-arc.mjs — S24 browser QA: rain audio is one continuous arc across the
// whole rainy spell (soft start -> heavy middle -> gentle fade), measured on the real rain bed
// in Chrome: rain-only RMS through an AnalyserNode on rainBed.g, the live bed gain/tone filter,
// the arc level from the weather schedule, and the cue history.
// Usage: start the dev server (`npm run dev`), then `node scripts/qa/run-rain-arc.mjs`.
import { launch, sleep } from './cdp.mjs';
import { genDayWeather } from '../../src/weather.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 360)}` : ''}`);
}
const isRain = (w) => w === 'HEAVY_RAIN' || w === 'STORM';
function seedFor(pred) {
  for (let ws = 1; ws < 5000; ws++) {
    const d = genDayWeather(ws, 1);
    if (pred(d.blocks)) return ws;
  }
  throw new Error('no weather seed for predicate');
}
// 06:00-18:00 is two consecutive HEAVY_RAIN blocks -> one 12 h spell (start light, peak at noon, fade by 18:00).
const seedSpell = seedFor((b) => !isRain(b[0]) && b[1] === 'HEAVY_RAIN' && b[2] === 'HEAVY_RAIN' && !isRain(b[3]));
// One STORM block at 06:00-12:00 surrounded by dry blocks.
const seedStorm = seedFor((b) => !isRain(b[0]) && b[1] === 'STORM' && !isRain(b[2]) && !isRain(b[3]));

const b = await launch({ port: 9399, profile: 'profile-rain-arc' });
try {
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(320);
  await b.key('Shift', 'ShiftLeft');
  await sleep(220);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(220);
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  const base = await b.eval(saveExpr);
  const dayStartOf = (clockMin) => clockMin - (((clockMin % 1440) + 1440) % 1440);

  async function loadScenario({ seed, clock, speed, current, keepDays }) {
    const next = JSON.parse(JSON.stringify(base));
    next.clockMin = dayStartOf(base.clockMin) + clock;
    next.weather.weatherSeed = seed;
    // keepDays seeds the schedule explicitly so a speed-0 load still reads the real arc (not forced level 1).
    next.weather.days = keepDays ? [genDayWeather(seed, 1)] : [];
    if (current) next.weather.current = current;
    next.weather.lastBlockKey = 'qa:0';
    next.operator.stress = 20;
    next.settings.speed = speed;
    next.settings.reduceMotion = false;
    next.settings.muted = false;
    next.settings.aiReportAuto = false;
    next.crisis.active = null;
    next.crisis.queue = [];
    next.freezer.tempC = Math.min(next.freezer.tempC, next.freezer.criticalC - 6);
    await b.goto((process.env.QA_URL || 'http://localhost:5173/') + 'manifest.webmanifest');
    await b.eval(`localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))})`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(280);
    await b.key('Shift', 'ShiftLeft');
    await sleep(260);
    // History is fresh after the reload and must keep the spell's start cue, so don't clear it.
  }
  const waitBed = () => b.waitFor(`(() => { const a = window.OUTPOST_DEBUG.audio(); return !!(a && a.rainBed && a.rainBed.g && a.rainBed.sampleSrc && a.rainBed.sampleSrc.loop === true && a.samples && a.samples['rain-bed']); })()`, 8000, 'rain bed sample');

  const attachTap = () => b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    if (!a || !a.ctx || !a.rainBed) return false;
    const an = a.ctx.createAnalyser(); an.fftSize = 2048;
    // Tap the rain bed gain node output: this measures the rain alone (no piano/hum/thunder).
    a.rainBed.g.connect(an);
    window.__rainTap = { an, buf: new Float32Array(2048) };
    return true;
  })()`);
  const sample = () => b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio(); const m = window.OUTPOST_DEBUG.mix(); const t = window.__rainTap;
    let rms = 0;
    if (t) { t.an.getFloatTimeDomainData(t.buf); let s = 0; for (let i = 0; i < t.buf.length; i++) s += t.buf[i] * t.buf[i]; rms = Math.sqrt(s / t.buf.length); }
    const top = document.body.innerText.replace(/\\s+/g, ' ');
    const mm = top.match(/DAY (\\d+) . (\\d\\d):(\\d\\d)/);
    const clock = mm ? (+mm[1] - 1) * 1440 + (+mm[2]) * 60 + (+mm[3]) : null;
    const modal = document.querySelector('#modal-root .modal');
    return {
      clock, hm: mm ? mm[2] + ':' + mm[3] : '?', rms,
      key: m && m.key, rainGain: m && m.rainGain, rainLevel: m && m.rainLevel, rainTone: m && m.rainTone, windGain: m && m.windGain,
      profRain: a.profile.rainGain, profLevel: a.profile.rainLevel, profWind: a.profile.windGain,
      bedGain: a.rainBed ? a.rainBed.g.gain.value : null, cutoff: a.rainBed && a.rainBed.filter ? a.rainBed.filter.frequency.value : null,
      sampleLoop: !!(a.rainBed && a.rainBed.sampleSrc && a.rainBed.sampleSrc.loop), sampleLoaded: !!(a.samples && a.samples['rain-bed']),
      windBedGain: a.windBed ? a.windBed.g.gain.value : null,
      modal: !!(modal && getComputedStyle(modal).display !== 'none'),
      weatherTxt: /ฝนหนัก|พายุ/.test(top) ? (top.includes('พายุ') ? 'STORM' : 'HEAVY_RAIN') : 'other',
    };
  })()`);

  async function collect({ endClock, timeoutMs = 150000 }) {
    const rows = [];
    const t0 = Date.now();
    let lastClock = -1;
    let nudges = 0;
    while (Date.now() - t0 < timeoutMs) {
      const v = await sample();
      rows.push({ t: Date.now() - t0, ...v });
      if (v.clock == null) break;
      if (v.clock >= endClock) break;
      if (v.clock === lastClock) {
        // A visitor/knock/decision modal pauses time; dismiss its first button so the spell keeps going.
        await b.eval(`(() => { const m = document.querySelector('#modal-root .modal'); if (!m) return false; const btn = m.querySelector('[data-action="close-modal"], [data-action="modal-close"], button'); if (btn) { btn.click(); return true; } return false; })()`).catch(() => false);
        nudges++;
      }
      lastClock = v.clock;
      await sleep(360);
    }
    return { rows, nudges, elapsed: Date.now() - t0 };
  }

  function summarize(rows, startClock, endClock, binCount) {
    const bins = Array.from({ length: binCount }, () => ({ rms: [], level: [], gain: [], cut: [], wind: [], wbed: [], n: 0 }));
    for (const r of rows) {
      if (r.clock == null || r.clock < startClock || r.clock >= endClock) continue;
      const p = (r.clock - startClock) / (endClock - startClock);
      const bi = Math.max(0, Math.min(binCount - 1, Math.floor(p * binCount)));
      const bn = bins[bi];
      bn.rms.push(r.rms); bn.level.push(r.rainLevel); bn.gain.push(r.bedGain); bn.cut.push(r.cutoff); bn.wind.push(r.windGain); bn.wbed.push(r.windBedGain); bn.n++;
    }
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    return bins.map((bn, i) => ({
      i, n: bn.n,
      rms: +avg(bn.rms).toFixed(5), rmsMax: +Math.max(0, ...bn.rms).toFixed(5),
      level: +avg(bn.level).toFixed(3), gain: +avg(bn.gain).toFixed(4),
      cut: Math.round(avg(bn.cut)), wind: +avg(bn.wind).toFixed(4), wbed: +avg(bn.wbed).toFixed(4),
    }));
  }
  const hist = () => b.eval(`window.OUTPOST_DEBUG.audio().history.map((h) => h.name)`);

  // ══ A. 12 h heavy-rain spell (06:00 -> 18:00, two contiguous blocks) ══
  await loadScenario({ seed: seedSpell, clock: 5 * 60 + 58, speed: 4 });
  await waitBed();
  const tapOk = await attachTap();
  const rain0 = await sample();
  const A = await collect({ endClock: 18 * 60 + 18 });
  const aBins = summarize(A.rows, 6 * 60, 18 * 60, 12);
  const aHist = await hist();
  const rainLightCount = aHist.filter((n) => n === 'rainLight').length;
  const loudBursts = aHist.filter((n) => n === 'rainHeavy' || n === 'rainStorm' || n === 'rainHeavy').length;
  const thunderCount = aHist.filter((n) => n === 'thunderNear' || n === 'thunderRoll' || n === 'thunderDistant').length;
  const aDetail = JSON.stringify({ tapOk, nudges: A.nudges, elapsed: Math.round(A.elapsed / 1000), bins: aBins, rainLightCount, loudBursts, thunderCount, first: rain0 && { hm: rain0.hm, level: rain0.rainLevel, gain: rain0.bedGain, cut: rain0.cutoff } });

  check('A1 tap: rain bed is live on the recorded looping sample (27 s loop) and the analyser is attached to rainBed.g',
    tapOk && rain0.sampleLoaded && rain0.sampleLoop && rain0.bedGain != null && rain0.cutoff != null, aDetail);

  // Every 1 h bin from +1 h to +10 h must carry real rain level (sound never drops out after the start).
  const audible = aBins.slice(1, 11).every((bn) => bn.n >= 3 && bn.rms >= 0.009 && bn.rmsMax >= 0.014);
  check('A2 whole spell: rain keeps sounding through every 1 h bin from 07:00 to 16:00 (rain-only RMS stays clearly audible, >= 0.009 in every bin)',
    audible && A.rows.length > 30 && A.rows.every((r) => r.bedGain != null),
    JSON.stringify({ bins: aBins.map((x) => ({ i: x.i, n: x.n, rms: x.rms, max: x.rmsMax })) }));

  // Gradual build to noon then gradual fade: RMS and bed gain both follow the arc.
  const early = aBins.slice(1, 3);
  const mid = aBins.slice(4, 7);
  const late = aBins.slice(8, 11);
  const avgBin = (arr, k) => arr.reduce((s, x) => s + x[k], 0) / arr.length;
  const buildOk = avgBin(mid, 'level') > avgBin(early, 'level') * 1.08 && avgBin(mid, 'rms') > avgBin(early, 'rms') * 1.03 && aBins[4].level > aBins[1].level && aBins[5].level > aBins[2].level;
  const fadeOk = avgBin(late, 'level') < avgBin(mid, 'level') * 0.96 && avgBin(late, 'rms') < avgBin(mid, 'rms') * 1.02 && aBins[8].level > aBins[10].level && aBins[10].rms > 0.006;
  check('A3 gentle swell: rain is already strong at 07:00-08:00, swells slightly around noon and eases back toward 17:00-18:00 but stays clearly audible at both ends (RMS >= 0.008)',
    buildOk && fadeOk && avgBin(early, 'rms') >= 0.008 && avgBin(late, 'rms') >= 0.008, JSON.stringify({ early: early.map((x) => x.rms), mid: mid.map((x) => x.rms), late: late.map((x) => x.rms) }));

  const levelStart = aBins[0].level;
  const levelMid = avgBin(mid, 'level');
  const levelEnd = aBins[11].level;
  const cutoffMid = avgBin(mid, 'cut');
  const cutoffStart = aBins[0].cut;
  const gainMid = avgBin(mid, 'gain');
  const gainStart = aBins[0].gain;
  check('A4 bed follows the arc: mix rainLevel stays >= floor 0.75 at onset and at 18:00 with ~1 around noon; bed gain stays >= 70% of peak and the tone filter never closes toward silence',
    levelStart >= 0.7 && levelStart < 0.88 && levelMid > 0.95 && levelEnd >= 0.7 && levelEnd < 0.88 && gainMid > Math.max(0.15, gainStart * 1.15) && cutoffMid > 10500 && cutoffMid > cutoffStart * 1.3 && aBins[11].cut < cutoffMid * 0.9 && aBins[11].cut >= 6500,
    JSON.stringify({ level: [levelStart, levelMid, levelEnd], gain: [gainStart, gainMid, aBins[11].gain], cutoff: [cutoffStart, cutoffMid, aBins[11].cut] }));

  check('A5 onset is soft + no burst: history has rainLight at spell start (no rainHeavy / rainStorm burst), and the 12:00 contiguous block boundary does not replay it',
    rainLightCount === 1 && loudBursts === 0 && aBins[6].level > 0.85 && aBins[6].rms >= 0.006,
    JSON.stringify({ rainLightCount, loudBursts, hist: aHist.slice(0, 18), b6: aBins[6] }));

  // After the spell ends at 18:00 the bed has faded to near silence.
  const afterEnd = A.rows[A.rows.length - 1];
  // S36: RAIN_BED_TRIM is now 2.5 (was 1.6), so the pre-fade analyser tap sits ~1.56x higher while
  // the same bed gain envelope fades out; 0.002 is still about -54 dBFS at the bed tap (inaudible).
  check('A6 spell end: after 18:00 the sky clears and the bed fades to near-silence (rainLevel 0, bed gain < 0.008)',
    afterEnd && afterEnd.clock >= 18 * 60 + 6 && afterEnd.rainLevel === 0 && afterEnd.bedGain < 0.008 && afterEnd.rms < 0.002,
    JSON.stringify({ hm: afterEnd && afterEnd.hm, level: afterEnd && afterEnd.rainLevel, key: afterEnd && afterEnd.key, bedGain: afterEnd && afterEnd.bedGain, rms: afterEnd && afterEnd.rms }));

  // ══ B. Single STORM block (06:00 -> 12:00): rain + wind beds build together, thunder fires ══
  await loadScenario({ seed: seedStorm, clock: 5 * 60 + 58, speed: 4 });
  await waitBed();
  const tapB = await attachTap();
  const B = await collect({ endClock: 12 * 60 + 5 });
  const bBins = summarize(B.rows, 6 * 60, 12 * 60, 6);
  const bHist = await hist();
  const bThunder = bHist.filter((n) => n === 'thunderNear' || n === 'thunderRoll' || n === 'thunderDistant');
  const bBursts = bHist.filter((n) => n === 'rainStorm' || n === 'rainHeavy').length;
  const bLight = bHist.filter((n) => n === 'rainLight').length;
  const bEarly = (bBins[0].rms + bBins[1].rms) / 2;
  const bEdgeOk = bBins[0].rms >= 0.012 && bBins[5].rms >= 0.012;
  const bMid = (bBins[2].rms + bBins[3].rms) / 2;
  const bWindMid = (bBins[2].wind + bBins[3].wind) / 2;
  const bWindBedMid = (bBins[2].wbed + bBins[3].wbed) / 2;
  // The 27 s recorded rain loop has loud/quiet sections, so a 1 h (≈4 s) rain-only RMS bin swings with
  // the loop phase. The swell is asserted on the deterministic arc level + wind gain; RMS only proves
  // the bed keeps sounding (never collapses after the onset).
  const bLevelEarly = (bBins[0].level + bBins[1].level) / 2;
  const bLevelMid = (bBins[2].level + bBins[3].level) / 2;
  check('B1 storm spell: rain + wind beds sound from the first hour to the last (edge RMS >= 0.012, rain RMS mid >= early x0.9) and swell at the storm middle (mid level > early x1.05, windGain mid >= 0.15, wind bed live)',
    tapB && bBins.every((x) => x.n >= 2) && bEdgeOk && bLevelMid > bLevelEarly * 1.05 && bMid > bEarly * 0.9 && bMid > 0.018 && bBins[2].rms >= 0.012 && bBins[3].rms >= 0.012 && bWindMid >= 0.15 && bWindBedMid >= 0.12,
    JSON.stringify({ bins: bBins, early: +bEarly.toFixed(5), mid: +bMid.toFixed(5), levelEarly: bLevelEarly, levelMid: bLevelMid, windMid: bWindMid, windBedMid: bWindBedMid }));

  check('B2 storm cues: soft rainLight start + real thunder roll/clap during the storm; no rainStorm/rainHeavy burst, rainLight once, and the last hour keeps a strong bed (level >= 0.7 and below the mid level, RMS >= 0.012)',
    bLight === 1 && bBursts === 0 && bThunder.length >= 1 && bBins[5].level < 0.88 && bBins[5].level >= 0.7 && bBins[5].level < bLevelMid && bBins[5].rms >= 0.012,
    JSON.stringify({ rainLight: bLight, bursts: bBursts, thunder: bThunder, hist: bHist.slice(0, 16), lastBin: bBins[5], levelMid: bLevelMid }));

  // ══ C. Storm paused at the block boundary (the player's report): a clock frozen at 06:00 with a
  // storm sky must still sound like light rain + wind, never silence (mode reports || < 0.02). ══
  await loadScenario({ seed: seedStorm, clock: 6 * 60, speed: 0, current: 'STORM', keepDays: true });
  await waitBed();
  const tapC = await attachTap();
  await sleep(2400); // let the gain/tone glides settle while the game clock stays frozen at 06:00
  const cRows = [];
  for (let i = 0; i < 8; i++) {
    cRows.push(await sample());
    await sleep(300);
  }
  const cAvg = (k) => cRows.reduce((s, r) => s + (Number(r[k]) || 0), 0) / Math.max(1, cRows.length);
  const cFirst = cRows[0];
  const cFrozen = cRows.every((r) => r.hm === '06:00' && r.modal === false && /storm/.test(String(r.key)));
  check('C1 paused storm onset: clock frozen at 06:00 (storm visuals, no time passing) plays a strong storm rain bed + wind bed (RMS >= 0.02, bed gain >= 0.25) — never silent',
    tapC && cFrozen && cFirst.rainLevel >= 0.7 && cAvg('rms') >= 0.02 && cAvg('bedGain') >= 0.25 && cAvg('windBedGain') >= 0.12 && cAvg('cutoff') >= 6500 && cAvg('cutoff') <= 10000,
    JSON.stringify({ frozen: cFrozen, hm: cRows.map((r) => r.hm), level: cFirst.rainLevel, rainGain: cFirst.rainGain, windGain: cFirst.windGain, rms: +cAvg('rms').toFixed(5), bedGain: +cAvg('bedGain').toFixed(4), windBed: +cAvg('windBedGain').toFixed(4), cutoff: Math.round(cAvg('cutoff')), key: cFirst.key, sampleLoaded: cFirst.sampleLoaded }));

  // ══ D. console errors ══
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during both rain-arc runs', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 5)));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nRain arc QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name} — ${String(f.detail).slice(0, 500)}`);
  process.exitCode = 1;
}
