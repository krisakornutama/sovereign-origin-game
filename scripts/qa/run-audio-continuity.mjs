// scripts/qa/run-audio-continuity.mjs — browser QA: weather + incident audio keep sounding for
// the whole event through the real app.
// Covers: heavy rain and storm beds stay audible after the start one-shot ends (two measured
// windows + live bed state), crisis-driven rain matches the CAM-01 visuals (thermal_spike under a
// sunny sky), critical crisis siren repeats while the crisis is active and stops once resolved,
// perimeter breach intrusion siren repeats then stops, reduce-motion disables repeating alarms,
// and the freezer alarm repeats while the freezer is over critical.
// Usage: start the dev server (`npm run dev`), then `node scripts/qa/run-audio-continuity.mjs`.
import { launch, sleep } from './cdp.mjs';
import { genDayWeather } from '../../src/weather.js';
import { CRISIS_EVENTS } from '../../src/events.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 300)}` : ''}`);
}

const dry = (w) => w !== 'HEAVY_RAIN' && w !== 'STORM';
function weatherSeedForBlock(wanted, wantNext = null) {
  for (let ws = 1; ws < 4000; ws++) {
    const d = genDayWeather(ws, 1);
    if (d.blocks[1] === wanted && (wantNext == null || d.blocks[2] === wantNext)) return ws;
  }
  return null;
}
// S24: 06:00-18:00 is two contiguous HEAVY_RAIN blocks (one 12 h spell, peak at 12:00).
const seedHeavy = weatherSeedForBlock('HEAVY_RAIN', 'HEAVY_RAIN');
// Single STORM block 06:00-12:00 (peak at 09:00), dry on both sides so it is a NEW spell at 06:00.
const seedStorm = (() => {
  for (let ws = 1; ws < 4000; ws++) {
    const b = genDayWeather(ws, 1).blocks;
    if (dry(b[0]) && b[1] === 'STORM' && dry(b[2])) return ws;
  }
  return null;
})();
const seedSunny = weatherSeedForBlock('SUNNY', 'SUNNY');

const b = await launch({ port: 9396, profile: 'profile-audio-continuity' });
try {
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(300);
  await b.key('Shift', 'ShiftLeft');
  await sleep(200);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(200);

  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  const base = JSON.parse(JSON.stringify(await getSave()));
  const dayStartOf = (clockMin) => clockMin - (((clockMin % 1440) + 1440) % 1440);

  async function withSave(mutator) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    // Weather-bed checks must not race a random hourly crisis roll (it changes the mix key and floods
    // the cue history with the repeating siren). Forced crises (withSave mutators that set
    // crisis.active) still work — cooldowns only stop the automatic hourly roll.
    if (!next.crisis) next.crisis = {};
    next.crisis.cooldowns = next.crisis.cooldowns || {};
    for (const ev of CRISIS_EVENTS) next.crisis.cooldowns[ev.id] = next.clockMin + 100000;
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    // S54: device prefs win on boot — clear them so this fixture's settings (e.g. reduceMotion) seed prefs.
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); localStorage.removeItem('sovereign-origin-os.prefs.v1'); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(280);
    await b.key('Shift', 'ShiftLeft');
    await sleep(220);
    return next;
  }

  const hist = () => b.eval(`window.OUTPOST_DEBUG ? window.OUTPOST_DEBUG.audio().history.map((h) => ({ name: h.name, at: h.at })) : []`);
  const clearHist = () => b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); a.history.length = 0; return true; })()`);
  const stateInfo = () => b.eval(`(() => {
    const d = window.OUTPOST_DEBUG; const a = d.audio(); const m = d.mix();
    const rb = a.rainBed, wb = a.windBed;
    return {
      key: m && m.key, rainGain: m && m.rainGain, windGain: m && m.windGain, sky: m && m.sky,
      ambience: m && m.ambience, crisis: !!(m && /\\|c$/.test(m.key || '')),
      profileRain: a.profile && a.profile.rainGain, profileWind: a.profile && a.profile.windGain,
      rainBedGain: rb ? rb.g.gain.value : null, windBedGain: wb ? wb.g.gain.value : null,
      rainSampleLoop: !!(rb && rb.sampleSrc && rb.sampleSrc.loop), windSampleLoop: !!(wb && wb.sampleSrc && wb.sampleSrc.loop),
      rainSample: !!(rb && rb.sampleSrc && a.samples && rb.sampleSrc.buffer === a.samples['rain-bed']),
      windSample: !!(wb && wb.sampleSrc && a.samples && wb.sampleSrc.buffer === a.samples['wind-bed']),
      rainLevel: m && m.rainLevel, rainTone: m && m.rainTone,
      cutoff: rb && rb.filter ? rb.filter.frequency.value : null,
      ctx: a.ctx && a.ctx.state, unlocked: a.unlocked,
    };
  })()`);

  // Attach an analyser to the real bus and stop automatic ambient one-shots from polluting bed
  // measurements (weather start cues still play through play()).
  const prepMeasure = (isolate) => b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const ctx = a.ctx;
    if (!window.__ac) {
      const an = ctx.createAnalyser(); an.fftSize = 2048;
      a.bus.connect(an);
      window.__ac = { an, buf: new Float32Array(2048) };
    }
    // S36: isolate the weather beds from the new nature ambience (breeze/roof/crickets/birds).
    if (!a.__qaNatureOff) {
      a.__qaNatureOff = true;
      a._applyNatureBeds = () => {};
      a._syncNature = () => {};
      a.setBedLevels = () => {};
      if (a.natureTimer) { clearTimeout(a.natureTimer); a.natureTimer = 0; }
      for (const bed of [a.breezeBed, a.roofBed, a.cricketBed]) {
        if (bed && bed.g) { const now = ctx.currentTime; bed.g.gain.cancelScheduledValues(now); bed.g.gain.setValueAtTime(0, now); }
      }
    }
    if (!a.__qaRawPlay) {
      a.__qaRawPlay = a.play.bind(a);
      a.play = (name) => {
        if (['windGust', 'thunderNear', 'thunderRoll', 'thunderDistant', 'thunder', 'birdChirp', 'birdWhistle', 'birdTrill', 'owl'].includes(name)) return;
        return a.__qaRawPlay(name);
      };
    }
    if (${isolate ? 'true' : 'false'}) {
      a.setMix({ ...a.profile, pianoOn: false, humGain: 0, windGain: 0, nature: false });
      a._syncPiano();
    } else {
      a.setMix({ ...a.profile, pianoOn: false, humGain: 0, nature: false });
      a._syncPiano();
    }
    return true;
  })()`);
  const readRms = () => b.eval(`(() => {
    const h = window.__ac; h.an.getFloatTimeDomainData(h.buf);
    let s = 0; for (let i = 0; i < h.buf.length; i++) s += h.buf[i] * h.buf[i];
    return Math.sqrt(s / h.buf.length);
  })()`);
  const measureRms = async (ms) => {
    const end = Date.now() + ms;
    let sum = 0, n = 0, peak = 0, min = 1;
    while (Date.now() < end) {
      const v = await readRms();
      sum += v * v; n++; if (v > peak) peak = v; if (v < min) min = v;
      await sleep(55);
    }
    return { rms: +Math.sqrt(sum / Math.max(1, n)).toFixed(4), peak: +peak.toFixed(4), min: +min.toFixed(4), n };
  };
  async function resolveCrisisUi(choiceId) {
    const inModal = await b.eval(`!!document.querySelector('#modal-root [data-action="crisis-choice"][data-id="${choiceId}"]')`);
    if (inModal) {
      await b.click(`#modal-root [data-action="crisis-choice"][data-id="${choiceId}"]`);
      return 'modal';
    }
    await b.click('[data-action="set-tab"][data-tab="warroom"]');
    await sleep(350);
    const inStage = await b.eval(`!!document.querySelector('#stage [data-action="crisis-choice"][data-id="${choiceId}"]')`);
    if (inStage) {
      await b.click(`#stage [data-action="crisis-choice"][data-id="${choiceId}"]`);
      return 'warroom';
    }
    return 'missing';
  }

  // ── A. HEAVY_RAIN: continuous bed after the start one-shot ends ───────────────
  await withSave((s) => {
    s.clockMin = dayStartOf(base.clockMin) + 11 * 60 + 58;
    s.weather.weatherSeed = seedHeavy; s.weather.days = []; s.weather.lastBlockKey = 'qa:0';
    s.operator.stress = 20; s.settings.speed = 1; s.settings.reduceMotion = false; s.settings.muted = false;
    s.crisis.active = null; s.crisis.queue = [];
    s.freezer.tempC = Math.min(s.freezer.tempC, s.freezer.criticalC - 6);
    return s;
  });
  await prepMeasure(true);
  await sleep(7500); // the soft rainLight onset (a few s) is over by now; clock ~12:30 (spell peak)
  const heavyStart = await stateInfo();
  const heavyEarly = await measureRms(2200);
  await sleep(1800);
  const heavyLate = await measureRms(2200);
  const heavyEnd = await stateInfo();
  const heavyHist = await hist();
  check('HEAVY_RAIN: soft onset (no heavy/storm burst; rainLight once) and the looping rain bed carries the spell at its peak with two measured windows after the one-shot',
    !heavyHist.some((h) => h.name === 'rainHeavy' || h.name === 'rainStorm') &&
      heavyHist.filter((h) => h.name === 'rainLight').length <= 1 &&
      String(heavyStart.key).includes('|heavy|') && heavyEnd.key === heavyStart.key &&
      heavyStart.rainGain > 0.125 && heavyStart.rainGain <= 0.14 && Math.abs(heavyStart.profileRain - heavyStart.rainGain) < 0.02 &&
      heavyStart.rainTone > 0.9 && heavyStart.cutoff > 9000 && heavyStart.rainSampleLoop && heavyStart.rainSample &&
      heavyEnd.rainBedGain > 0.18 &&
      heavyEarly.rms >= 0.016 && heavyLate.rms >= 0.016 && heavyLate.rms >= heavyEarly.rms * 0.6,
    JSON.stringify({ hist: heavyHist.map((h) => h.name).filter((n) => n === 'rainLight' || n === 'rainHeavy' || n === 'rainStorm').join(','), key: heavyEnd.key, rainGain: heavyEnd.rainGain, tone: heavyEnd.rainTone, cutoff: Math.round(heavyEnd.cutoff), gain: heavyEnd.rainBedGain, early: heavyEarly, late: heavyLate }));

  // ── B. STORM: rain + wind beds stay audible for the whole block ───────────────
  await withSave((s) => {
    s.clockMin = dayStartOf(base.clockMin) + 8 * 60 + 58;
    s.weather.weatherSeed = seedStorm; s.weather.days = []; s.weather.lastBlockKey = 'qa:0';
    s.operator.stress = 20; s.settings.speed = 1; s.settings.reduceMotion = false; s.settings.muted = false;
    s.crisis.active = null; s.crisis.queue = [];
    s.freezer.tempC = Math.min(s.freezer.tempC, s.freezer.criticalC - 6);
    return s;
  });
  await prepMeasure(false);
  await sleep(10200); // the soft storm onset + first thunder are over; clock ~09:40 (near spell peak)
  const stormStart = await stateInfo();
  const stormEarly = await measureRms(2200);
  await sleep(1800);
  const stormLate = await measureRms(2200);
  const stormEnd = await stateInfo();
  const stormHist = await hist();
  check('STORM: STORM_START fires the soft rainLight + thunderNear (no old rainStorm burst), then rain + wind beds keep sounding through the storm block',
    stormHist.some((h) => h.name === 'rainLight') && stormHist.some((h) => h.name === 'thunderNear') &&
      !stormHist.some((h) => h.name === 'rainStorm' || h.name === 'rainHeavy') &&
      String(stormStart.key).includes('|storm|') && stormEnd.key === stormStart.key &&
      stormStart.rainGain > 0.2 && stormStart.rainGain <= 0.24 && stormStart.profileWind > 0.16 && stormStart.profileWind <= 0.2 &&
      stormStart.rainSampleLoop && stormStart.windSampleLoop && stormStart.rainSample && stormStart.windSample &&
      stormEnd.rainBedGain > 0.28 && stormEnd.windBedGain > 0.14 &&
      stormEarly.rms >= 0.03 && stormLate.rms >= 0.03 && stormLate.rms >= stormEarly.rms * 0.6,
    JSON.stringify({ hist: stormHist.map((h) => h.name).filter((n) => n === 'rainLight' || n === 'thunderNear' || n === 'rainStorm' || n === 'rainHeavy'), key: stormEnd.key, rainGain: stormEnd.rainGain, windGain: stormEnd.profileWind, rainBed: stormEnd.rainBedGain, windBed: stormEnd.windBedGain, early: stormEarly, late: stormLate }));

  // ── C. Crisis-driven rain (thermal_spike under a sunny sky) + repeating siren ──
  await withSave((s) => {
    s.clockMin = dayStartOf(base.clockMin) + 12 * 60;
    s.weather.weatherSeed = seedSunny; s.weather.days = []; s.weather.lastBlockKey = 'qa:0';
    s.operator.stress = 20; s.settings.speed = 1; s.settings.reduceMotion = false; s.settings.muted = false;
    s.crisis.queue = [];
    s.crisis.active = { id: 'thermal_spike', startedClock: s.clockMin, deadlineClock: s.clockMin + 90, defaultChoice: 'accept', severity: 'critical', meta: {} };
    s.freezer.tempC = Math.min(s.freezer.tempC, s.freezer.criticalC - 6);
    return s;
  });
  await prepMeasure(false);
  await clearHist();
  const thermalStart = await stateInfo();
  await sleep(2500);
  const thermalBed = await stateInfo();
  await sleep(4700); // alarm cadence 3.2 s → at least two sirens by ~7.2 s
  const thermalHist = await hist();
  const sirens = thermalHist.filter((h) => h.name === 'siren');
  const sirenGaps = sirens.slice(1).map((h, i) => h.at - sirens[i].at);
  check('thermal_spike under a sunny sky: mixes heavy-rain bed matching CAM-01 rain, and the critical siren repeats while the crisis is active',
    thermalStart.rainGain === 0.14 && thermalStart.sky === 'heavy' && thermalStart.profileRain === 0.14 &&
      thermalBed.rainBedGain > 0.1 && thermalBed.rainSampleLoop &&
      sirens.length >= 2 && sirenGaps.every((g) => g >= 2400 && g <= 4200),
    JSON.stringify({ mix: { rainGain: thermalStart.rainGain, sky: thermalStart.sky, key: thermalStart.key }, bedGain: thermalBed.rainBedGain, sirens: sirens.map((h) => h.at), gaps: sirenGaps }));

  const resolvedThermal = await resolveCrisisUi('accept');
  await sleep(600);
  const thermalAfter = await stateInfo();
  const sirenCountBefore = (await hist()).filter((h) => h.name === 'siren').length;
  await sleep(4200);
  const sirenCountAfter = (await hist()).filter((h) => h.name === 'siren').length;
  check('resolving the crisis stops the siren loop and clears the crisis-only rain mix',
    resolvedThermal !== 'missing' && thermalAfter.crisis === false && thermalAfter.rainGain === 0 &&
      sirenCountAfter === sirenCountBefore,
    JSON.stringify({ resolvedVia: resolvedThermal, crisis: thermalAfter.crisis, rainGain: thermalAfter.rainGain, sirenBefore: sirenCountBefore, sirenAfter: sirenCountAfter }));

  // ── D. perimeter_breach: intrusion siren repeats, then stops after choice ─────
  await withSave((s) => {
    s.clockMin = dayStartOf(base.clockMin) + 12 * 60;
    s.weather.weatherSeed = seedSunny; s.weather.days = []; s.weather.lastBlockKey = 'qa:0';
    s.operator.stress = 20; s.settings.speed = 1; s.settings.reduceMotion = false; s.settings.muted = false;
    s.crisis.queue = [];
    s.crisis.active = { id: 'perimeter_breach', startedClock: s.clockMin, deadlineClock: s.clockMin + 60, defaultChoice: 'ignore', severity: 'warn', meta: {} };
    s.freezer.tempC = Math.min(s.freezer.tempC, s.freezer.criticalC - 6);
    return s;
  });
  await clearHist();
  await sleep(7200);
  const breachHist = await hist();
  const intrusions = breachHist.filter((h) => h.name === 'intrusionSiren');
  const intrusionGaps = intrusions.slice(1).map((h, i) => h.at - intrusions[i].at);
  check('perimeter_breach: intrusion siren repeats every ~3 s for as long as the breach is active',
    intrusions.length >= 2 && intrusionGaps.every((g) => g >= 2300 && g <= 3800),
    JSON.stringify({ entries: intrusions.map((h) => h.at), gaps: intrusionGaps }));

  const resolvedBreach = await resolveCrisisUi('ignore');
  await sleep(600);
  const breachBefore = (await hist()).filter((h) => h.name === 'intrusionSiren').length;
  await sleep(4200);
  const breachAfter = (await hist()).filter((h) => h.name === 'intrusionSiren').length;
  check('perimeter_breach: resolving with a crisis choice stops the intrusion siren loop',
    resolvedBreach !== 'missing' && breachAfter === breachBefore,
    JSON.stringify({ resolvedVia: resolvedBreach, before: breachBefore, after: breachAfter }));

  // ── E. reduce-motion disables repeating alarms (one-shots only) ───────────────
  await withSave((s) => {
    s.clockMin = dayStartOf(base.clockMin) + 12 * 60;
    s.weather.weatherSeed = seedSunny; s.weather.days = []; s.weather.lastBlockKey = 'qa:0';
    s.operator.stress = 20; s.settings.speed = 1; s.settings.reduceMotion = true; s.settings.muted = false;
    s.crisis.queue = [];
    s.crisis.active = { id: 'perimeter_breach', startedClock: s.clockMin, deadlineClock: s.clockMin + 60, defaultChoice: 'ignore', severity: 'warn', meta: {} };
    s.freezer.tempC = Math.min(s.freezer.tempC, s.freezer.criticalC - 6);
    return s;
  });
  await clearHist();
  await sleep(4000);
  const rmHist = await hist();
  check('reduce-motion: the breach produces no repeating siren loop',
    rmHist.filter((h) => h.name === 'intrusionSiren').length === 0,
    JSON.stringify({ sirenCount: rmHist.filter((h) => h.name === 'intrusionSiren').length }));

  // ── F. freezer over critical: freezer alarm repeats while it is hot ───────────
  await withSave((s) => {
    s.clockMin = dayStartOf(base.clockMin) + 12 * 60;
    s.weather.weatherSeed = seedSunny; s.weather.days = []; s.weather.lastBlockKey = 'qa:0';
    s.operator.stress = 20; s.settings.speed = 1; s.settings.reduceMotion = false; s.settings.muted = false;
    s.crisis.active = null; s.crisis.queue = [];
    if (s.energy && s.energy.relays && s.energy.relays.FREEZER) s.energy.relays.FREEZER.on = false;
    s.freezer.cooling = false; s.freezer.tempC = s.freezer.criticalC + 4;
    return s;
  });
  await clearHist();
  await sleep(4600);
  const freezerHist = await hist();
  const freezerCues = freezerHist.filter((h) => h.name === 'freezerSiren');
  check('freezer above critical: freezerSiren repeats while the temperature stays over the limit',
    freezerCues.length >= 2,
    JSON.stringify({ cues: freezerCues.map((h) => h.at) }));

  // ── G. errors ─────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole audio-continuity run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 5)));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nAudio continuity QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 500)}` : ''}`);
  process.exitCode = 1;
}
