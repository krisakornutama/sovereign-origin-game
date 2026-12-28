// scripts/qa/run-ambience.mjs — S36 browser QA: outdoor nature ambience (breeze/leaves,
// rain-on-roof detail, night crickets, bird/owl calls) and audibility of cloudy/rain/night
// scenarios measured on the real post-limiter master bus in Chrome.
// Usage: start the dev server (`npm run dev`), then `node scripts/qa/run-ambience.mjs`.
import { launch, sleep } from './cdp.mjs';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 360)}` : ''}`);
}

const b = await launch({ port: 9401, profile: 'profile-qa-ambience' });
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
  const dayStart = base.clockMin - (((base.clockMin % 1440) + 1440) % 1440);

  async function scenario(name, weather, clockMin, { reduceMotion = false, waitMs = 5000 } = {}) {
    const next = JSON.parse(JSON.stringify(base));
    next.clockMin = dayStart + clockMin;
    next.weather.current = weather;
    next.weather.weatherSeed = 11;
    next.weather.days = [];
    next.weather.lastBlockKey = 'qa:0';
    next.operator.stress = 20;
    next.crisis.active = null;
    next.crisis.queue = [];
    next.settings.speed = 0;
    next.settings.muted = false;
    next.settings.volume = 0.7;
    next.settings.reduceMotion = !!reduceMotion;
    await b.goto((process.env.QA_URL || 'http://localhost:5173/') + 'manifest.webmanifest');
    // S54: device prefs win on boot — clear them so this fixture's settings (e.g. reduceMotion) seed prefs.
    await b.eval(`localStorage.removeItem('sovereign-origin-os.prefs.v1'); localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))})`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot scenario');
    await sleep(350);
    await b.key('Shift', 'ShiftLeft');
    await sleep(500);
    const info = await b.eval(`(async () => {
      const a = window.OUTPOST_DEBUG.audio();
      const ctx = a.ctx;
      if (!ctx) return { error: 'no ctx' };
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      const an = ctx.createAnalyser();
      an.fftSize = 2048;
      a.bus.connect(an);
      const buf = new Float32Array(an.fftSize);
      const read = () => {
        an.getFloatTimeDomainData(buf);
        let s = 0, pk = 0;
        for (const x of buf) { s += x * x; const v = Math.abs(x); if (v > pk) pk = v; }
        return { rms: Math.sqrt(s / buf.length), peak: pk };
      };
      window.__ambRead = read;
      const m = window.OUTPOST_DEBUG.mix();
      return {
        key: m.key,
        rainGain: m.rainGain, windGain: m.windGain, rainLevel: m.rainLevel,
        breezeGain: m.breezeGain, roofGain: m.roofGain, cricketGain: m.cricketGain,
        birds: m.nature ? m.nature.birds : [], owl: !!(m.nature && m.nature.owl),
        bedGains: {
          breeze: a.breezeBed && a.breezeBed.g ? a.breezeBed.g.gain.value : null,
          roof: a.roofBed && a.roofBed.g ? a.roofBed.g.gain.value : null,
          cricket: a.cricketBed && a.cricketBed.g ? a.cricketBed.g.gain.value : null,
          rain: a.rainBed && a.rainBed.g ? a.rainBed.g.gain.value : null,
          wind: a.windBed && a.windBed.g ? a.windBed.g.gain.value : null,
        },
        sampleBeds: { rain: !!(a.rainBed && a.rainBed.sampleSrc), wind: !!(a.windBed && a.windBed.sampleSrc) },
        natureTimer: !!a.natureTimer,
      };
    })()`);
    const samples = [];
    const end = Date.now() + waitMs;
    while (Date.now() < end) {
      samples.push(await b.eval('window.__ambRead()'));
      await sleep(100);
    }
    const hist = await b.eval(`window.OUTPOST_DEBUG.audio().history.map((h) => h.name)`);
    // Read the bed gains again after the wait so setTargetAtTime glides have settled.
    const settled = await b.eval(`(async () => {
      const a = window.OUTPOST_DEBUG.audio();
      const m = window.OUTPOST_DEBUG.mix();
      return {
        breezeGain: m.breezeGain, roofGain: m.roofGain, cricketGain: m.cricketGain,
        bedGains: {
          breeze: a.breezeBed && a.breezeBed.g ? a.breezeBed.g.gain.value : null,
          roof: a.roofBed && a.roofBed.g ? a.roofBed.g.gain.value : null,
          cricket: a.cricketBed && a.cricketBed.g ? a.cricketBed.g.gain.value : null,
          rain: a.rainBed && a.rainBed.g ? a.rainBed.g.gain.value : null,
          wind: a.windBed && a.windBed.g ? a.windBed.g.gain.value : null,
        },
      };
    })()`);
    const avg = samples.reduce((s, x) => s + x.rms, 0) / Math.max(1, samples.length);
    const max = Math.max(...samples.map((x) => x.rms));
    const peak = Math.max(...samples.map((x) => x.peak));
    const row = {
      name,
      ...info,
      ...settled,
      avgRms: +avg.toFixed(4),
      maxRms: +max.toFixed(4),
      peak: +peak.toFixed(3),
      birdCues: hist.filter((n) => /^bird/.test(n)),
      owlCues: hist.filter((n) => n === 'owl'),
    };
    console.log('  scenario', name, JSON.stringify({ key: row.key, avgRms: row.avgRms, maxRms: row.maxRms, peak: row.peak, bedGains: row.bedGains, birdCues: row.birdCues, owlCues: row.owlCues }));
    return row;
  }

  // ── Day: sunny clear vs cloudy ───────────────────────────────────────────────────────────
  const sunny = await scenario('SUNNY day', 'SUNNY', 12 * 60, { waitMs: 5200 });
  check('sunny day: breeze/leaves bed runs from the mix, birds call, and the world is not silent',
    sunny.breezeGain > 0.05 && sunny.bedGains.breeze >= 0.03 && sunny.birdCues.length >= 1 && sunny.avgRms >= 0.045 && sunny.peak > 0.04,
    JSON.stringify({ breeze: sunny.breezeGain, bed: sunny.bedGains.breeze, birds: sunny.birdCues, avg: sunny.avgRms, peak: sunny.peak }));

  const cloudy = await scenario('CLOUDY day', 'CLOUDY', 12 * 60, { waitMs: 5200 });
  check('cloudy day: stronger breeze + occasional birds make overcast audibly richer than clear',
    cloudy.breezeGain >= 0.18 && cloudy.bedGains.breeze >= 0.12 && cloudy.windGain >= 0.028 && cloudy.birdCues.length >= 1 &&
      cloudy.avgRms >= 0.09 && cloudy.avgRms > sunny.avgRms * 1.15 && cloudy.peak < 0.99,
    JSON.stringify({ breeze: cloudy.breezeGain, bed: cloudy.bedGains.breeze, wind: cloudy.windGain, birds: cloudy.birdCues, avg: cloudy.avgRms, sunnyAvg: sunny.avgRms, peak: cloudy.peak }));

  // ── Rain: heavy rain adds roof detail + recorded rain-bed trim ────────────────────────────
  const heavy = await scenario('HEAVY_RAIN day', 'HEAVY_RAIN', 12 * 60, { waitMs: 4200 });
  check('heavy rain: roof detail bed + recorded rain bed are audible, birds stay quiet, no clipping',
    heavy.rainGain > 0 && heavy.roofGain >= 0.3 && heavy.bedGains.roof >= 0.2 && heavy.bedGains.rain >= 0.2 &&
      heavy.sampleBeds.rain && heavy.sampleBeds.wind && heavy.birdCues.length === 0 && heavy.owlCues.length === 0 &&
      heavy.avgRms >= 0.14 && heavy.peak < 0.99,
    JSON.stringify({ rainGain: heavy.rainGain, bedRain: heavy.bedGains.rain, roof: heavy.roofGain, bedRoof: heavy.bedGains.roof, samples: heavy.sampleBeds, avg: heavy.avgRms, peak: heavy.peak }));

  // ── Storm: strongest weather bed + roof + howl, no birds/owl ──────────────────────────────
  const storm = await scenario('STORM day', 'STORM', 12 * 60, { waitMs: 4200 });
  check('storm: rain + roof + wind/wood howl carry the storm with headroom and no bird calls',
    storm.roofGain >= 0.4 && storm.bedGains.roof >= 0.38 && storm.windGain >= 0.15 && storm.rainGain >= 0.24 &&
      storm.birdCues.length === 0 && storm.owlCues.length === 0 && storm.avgRms >= 0.16 && storm.avgRms > heavy.avgRms * 0.95 &&
      storm.peak <= 0.985,
    JSON.stringify({ rain: storm.rainGain, wind: storm.windGain, roof: storm.roofGain, bedRoof: storm.bedGains.roof, avg: storm.avgRms, heavyAvg: heavy.avgRms, peak: storm.peak }));

  // ── Night: crickets + owl + soft breeze ───────────────────────────────────────────────────
  const night = await scenario('SUNNY night', 'SUNNY', 23 * 60, { waitMs: 6200 });
  check('clear night: cricket bed fades in with the owl and a soft breeze (no daytime birds)',
    night.cricketGain >= 0.25 && night.bedGains.cricket >= 0.16 && night.breezeGain > 0.04 && night.bedGains.breeze >= 0.02 &&
      night.owl === true && night.owlCues.length >= 1 && night.birdCues.length === 0 && night.avgRms >= 0.05,
    JSON.stringify({ cricket: night.cricketGain, bed: night.bedGains.cricket, breeze: night.breezeGain, owlCues: night.owlCues, avg: night.avgRms }));

  const cloudyNight = await scenario('CLOUDY night', 'CLOUDY', 23 * 60, { waitMs: 6200 });
  check('cloudy night: crickets + stronger breeze still audible and richer than clear night',
    cloudyNight.cricketGain >= 0.25 && cloudyNight.bedGains.cricket >= 0.15 && cloudyNight.breezeGain > night.breezeGain &&
      cloudyNight.owlCues.length >= 1 && cloudyNight.avgRms > night.avgRms * 1.05,
    JSON.stringify({ cricket: cloudyNight.cricketGain, breeze: cloudyNight.breezeGain, nightBreeze: night.breezeGain, owlCues: cloudyNight.owlCues, avg: cloudyNight.avgRms, nightAvg: night.avgRms }));

  // ── Dusk: birds hand over to crickets ─────────────────────────────────────────────────────
  const dusk = await scenario('SUNNY dusk', 'SUNNY', 18 * 60 + 30, { waitMs: 5200 });
  check('dusk: evening birds and early crickets overlap as the handover ambience',
    dusk.cricketGain > 0.08 && dusk.bedGains.cricket >= 0.05 && dusk.bedGains.breeze >= 0.03 &&
      dusk.birdCues.length >= 1 && dusk.cricketGain < night.cricketGain,
    JSON.stringify({ cricket: dusk.cricketGain, bed: dusk.bedGains.cricket, birds: dusk.birdCues, avg: dusk.avgRms }));

  // ── Reduce motion: all looping nature beds + callers off ──────────────────────────────────
  const rm = await scenario('SUNNY day reduceMotion', 'SUNNY', 12 * 60, { reduceMotion: true, waitMs: 3400 });
  check('reduce motion: every looping nature bed, bird and owl caller is silent',
    rm.breezeGain === 0 && rm.roofGain === 0 && rm.cricketGain === 0 &&
      rm.bedGains.breeze < 0.002 && rm.bedGains.roof < 0.002 && rm.bedGains.cricket < 0.002 &&
      rm.natureTimer === false && rm.birdCues.length === 0 && rm.owlCues.length === 0 && rm.avgRms < 0.02,
    JSON.stringify({ gains: rm.bedGains, timer: rm.natureTimer, cues: rm.birdCues.concat(rm.owlCues), avg: rm.avgRms, peak: rm.peak }));

  // ── Console errors ────────────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions across all ambience scenarios', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 5)));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nNature ambience QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name} — ${String(f.detail).slice(0, 500)}`);
  process.exitCode = 1;
}
