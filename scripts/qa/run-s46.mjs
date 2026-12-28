// scripts/qa/run-s46.mjs — S46 CAM-01 visual polish browser QA (1440×900, real app).
// Verifies the three paint upgrades on the real canvas pixels (S47: now the isometric homestead scene —
// the former horizon sky band is replaced by a whole-scene warmth measurement):
//   A) DAY sunset palette — 17:45 warms the scene (R−B far above noon); dawn uses its own warm palette.
//   B) NV depth tint — the far/top band is brighter than the foreground and storm puddles show on NV.
//   C) wet road / rain puddles — STORM at 12:00 has reflective puddle pixels on the loop road that SUNNY lacks.
//   D) reduce-motion freeze holds on a rainy frame (ripples/rain frozen across 500 ms).
//   E) frame-time budget stays under 6 ms with animated rain ripples at 1440×900.
// Screenshots → .qa/s46-*.png. Usage: dev server on :5173 (or QA_URL), then `npm run qa:s46`.
import { launch, sleep } from './cdp.mjs';
import { genDayWeather, weatherAt } from '../../src/weather.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1'; // S54: device prefs win over save.settings on boot — mirror reduceMotion here too
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 560)}` : ''}`);
}

// Weather seed whose day-1 weather at a clock minute (default 12:00 = block 1) matches `wanted`.
const weatherSeedFor = (wanted, clockMin = 12 * 60) => {
  for (let ws = 1; ws < 4000; ws++) {
    const w = weatherAt({ clockMin, weather: { days: [genDayWeather(ws, 1)] } }, clockMin);
    if (w.weather === wanted) return ws;
  }
  return null;
};

const b = await launch({ port: 9398, profile: 'profile-s46' });
try {
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const ds = (k) => b.eval(`document.querySelector('[data-b="cctv"]')?.dataset[${JSON.stringify(k)}] ?? null`);
  const checksum = () => b.eval(`(() => {
    const c = document.querySelector('[data-b="cctv"]');
    if (!c || !c.width || !c.height) return { sum: 0, nz: 0, w: 0, h: 0 };
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0; let nz = 0;
    for (let i = 0; i < d.length; i += 4 * 37) {
      sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3]) % 1000000007;
      if (d[i + 3] > 0) nz += 1;
    }
    return { sum, nz, w: c.width, h: c.height };
  })()`);
  // Average RGB + luminance + bright-pixel fraction over a fractional box of the canvas.
  const stats = (fx0, fy0, fx1, fy1) => b.eval(`(() => {
    const c = document.querySelector('[data-b="cctv"]');
    if (!c || !c.width) return null;
    const W = c.width, H = c.height;
    const x0 = Math.max(0, Math.floor(${fx0} * W)), y0 = Math.max(0, Math.floor(${fy0} * H));
    const x1 = Math.min(W, Math.ceil(${fx1} * W)), y1 = Math.min(H, Math.ceil(${fy1} * H));
    const d = c.getContext('2d').getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data;
    let r = 0, g = 0, bl = 0, lum = 0, n = 0, bright = 0;
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i], G = d[i + 1], B = d[i + 2];
      r += R; g += G; bl += B;
      const l = 0.299 * R + 0.587 * G + 0.114 * B;
      lum += l; if (l > 150) bright += 1; n += 1;
    }
    const f = (v, k = 1) => +v.toFixed(k);
    return { r: f(r / n), g: f(g / n), b: f(bl / n), lum: f(lum / n), bright: f(bright / n, 4), n };
  })()`);

  async function openOps() {
    const inOps = `!!document.querySelector('#stage .tab.is-active[data-tab="warroom"]') && !document.querySelector('[data-b="opsView"]').classList.contains('hidden') && !!document.querySelector('[data-b="cctv"]')`;
    if (await b.eval(inOps)) return;
    await b.click('[data-action="set-tab"][data-tab="warroom"]');
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] .war-subnav')`, 6000, 'war subnav');
    const inCyber = await b.eval(`!document.querySelector('[data-b="cyberView"]').classList.contains('hidden')`);
    if (inCyber) await b.click('.war-view-btn[data-view="ops"]');
    await b.waitFor(inOps, 6000, 'ops view');
    await sleep(350);
  }
  // Write a modified copy of the current save and reload (same hydrate path as a real save).
  async function withSave(mutator) {
    const save = await getSave();
    if (!save) throw new Error('no save to mutate');
    const next = mutator(JSON.parse(JSON.stringify(save)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try {
      localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))});
      const cur = JSON.parse(localStorage.getItem(${JSON.stringify(PREFS_KEY)}) || '{}') || {};
      cur.version = 1;
      cur.reduceMotion = ${JSON.stringify(!!(next.settings && next.settings.reduceMotion))};
      localStorage.setItem(${JSON.stringify(PREFS_KEY)}, JSON.stringify(cur));
    } catch {} return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(300);
  }
  const dayStartOf = (clockMin) => clockMin - (((clockMin % 1440) + 1440) % 1440);
  // Fixed-clock scene. Defaults to reduced motion so pixel stats are deterministic (no lightning flash /
  // moving clouds / animated ripples); pass { reduceMotion: false } for the frame-budget run.
  const setScene = (minutes, opts = {}) => (s) => {
    s.settings.speed = 0;
    s.settings.reduceMotion = opts.reduceMotion !== false;
    s.clockMin = dayStartOf(s.clockMin) + minutes;
    s.crisis.active = null;
    if (s.crisis.queue) s.crisis.queue = [];
    s.energy.inverter.blackout = false;
    s.energy.relays.CAMERAS = { on: true, watts: 18 };
    if (opts.weatherSeed != null) {
      s.weather.weatherSeed = opts.weatherSeed;
      s.weather.days = [];
      for (let d = 1; d <= 5; d++) s.weather.days.push(genDayWeather(opts.weatherSeed, d));
      const w = weatherAt(s, s.clockMin);
      s.weather.current = w.weather;
      s.weather.tempC = w.tempC;
      s.weather.main = w.main;
      s.weather.lastBlockKey = `${w.day}:${w.block}`;
    } else {
      s.weather.days = [];
      s.weather.current = opts.weather || 'SUNNY';
      s.weather.tempC = opts.tempC ?? 24;
    }
    return s;
  };

  // ── boot fresh + enter WAR-ROOM ops ──
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(250);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(200);
  await openOps();
  await sleep(300);

  const wsSunny = weatherSeedFor('SUNNY');
  const wsStorm = weatherSeedFor('STORM');
  const wsStorm22 = weatherSeedFor('STORM', 22 * 60);
  const sceneInfo = async () => ({
    mode: await ds('camMode'), phase: await ds('camPhase'), weather: await ds('camWeather'),
    hour: await ds('camHour'), sun: await ds('camSun'), reduced: await ds('camReduced'), cache: await ds('camCache'),
  });

  // ── A. DAY sunset palette ──
  await withSave(setScene(12 * 60, { weather: 'SUNNY' }));
  await openOps();
  await sleep(420);
  const noonC = await checksum();
  const noonInfo = await sceneInfo();
  const noonScene = await stats(0.10, 0.12, 0.90, 0.86);
  await b.shot('s46-day-noon');

  await withSave(setScene(17 * 60 + 45, { weather: 'SUNNY' }));
  await openOps();
  await sleep(420);
  const sunsetC = await checksum();
  const sunsetInfo = await sceneInfo();
  const sunsetScene = await stats(0.10, 0.12, 0.90, 0.86);
  await b.shot('s46-day-sunset-1745');

  check('A1. DAY 17:45 vs 12:00: still DAY, sun low (camSun < 0.2), scene warmth R−B rises strongly at sunset and the frame differs',
    noonInfo.mode === 'DAY' && noonInfo.phase === 'day' && sunsetInfo.mode === 'DAY' && sunsetInfo.phase === 'day'
    && Number(noonInfo.sun) > 0.9 && Number(sunsetInfo.sun) < 0.2
    && sunsetScene.r - sunsetScene.b > noonScene.r - noonScene.b + 12 && sunsetScene.r > noonScene.r
    && noonC.sum !== sunsetC.sum,
    JSON.stringify({ noonWarm: +(noonScene.r - noonScene.b).toFixed(1), sunsetWarm: +(sunsetScene.r - sunsetScene.b).toFixed(1), noonScene, sunsetScene }));

  await withSave(setScene(6 * 60 + 20, { weather: 'SUNNY' }));
  await openOps();
  await sleep(420);
  const dawnC = await checksum();
  const dawnInfo = await sceneInfo();
  const dawnScene = await stats(0.10, 0.12, 0.90, 0.86);
  await b.shot('s46-day-dawn-0620');
  check('A2. dawn (06:20) uses its own warm palette (warmth above noon, frame distinct from both noon and sunset)',
    dawnInfo.mode === 'DAY' && dawnInfo.phase === 'day' && dawnScene.r - dawnScene.b > noonScene.r - noonScene.b + 10
    && dawnScene.r - dawnScene.b !== sunsetScene.r - sunsetScene.b && dawnC.sum !== noonC.sum && dawnC.sum !== sunsetC.sum,
    JSON.stringify({ dawnWarm: +(dawnScene.r - dawnScene.b).toFixed(1), noonWarm: +(noonScene.r - noonScene.b).toFixed(1), sunsetWarm: +(sunsetScene.r - sunsetScene.b).toFixed(1), dawnScene }));

  // ── B. NV depth tint ──
  await withSave(setScene(22 * 60, { weather: 'SUNNY' }));
  await openOps();
  await sleep(420);
  const nvInfo = await sceneInfo();
  const nvC = await checksum();
  const nvHorizon = await stats(0.08, 0.42, 0.92, 0.50);
  const nvFore = await stats(0.38, 0.86, 0.62, 0.96);
  await b.shot('s46-nv-sunny');
  check('B1. NV at 22:00 AUTO→NV: horizon haze/mountain band is brighter than the foreground (depth tint)',
    nvInfo.mode === 'NV' && nvInfo.phase === 'night' && nvHorizon.lum > nvFore.lum + 6 && nvC.nz > 800,
    JSON.stringify({ nvInfo, nvHorizon, nvFore }));

  await withSave(setScene(22 * 60, { weatherSeed: wsStorm22 }));
  await openOps();
  await sleep(420);
  const nvStormInfo = await sceneInfo();
  const nvStormC = await checksum();
  const nvStormHorizon = await stats(0.08, 0.42, 0.92, 0.50);
  const nvStormFore = await stats(0.38, 0.86, 0.62, 0.96);
  await b.shot('s46-nv-storm');
  check('B2. NV + STORM: wet puddles rebuild the NV frame (differs from NV sunny) while keeping horizon-vs-foreground depth',
    nvStormInfo.mode === 'NV' && nvStormInfo.weather === 'STORM' && nvStormC.sum !== nvC.sum
    && nvStormHorizon.lum > nvStormFore.lum + 6,
    JSON.stringify({ nvStormInfo, nvStormC: nvStormC.sum, nvC: nvC.sum, nvStormHorizon, nvStormFore }));

  // ── C. wet road / rain puddles (DAY 12:00, deterministic reduced-motion frames) ──
  await withSave(setScene(12 * 60, { weatherSeed: wsSunny }));
  await openOps();
  await sleep(420);
  const dySunnyInfo = await sceneInfo();
  const sunnyC = await checksum();
  const sunnyRoad = await stats(0.30, 0.60, 0.70, 0.98);
  await b.shot('s46-day-sunny');

  await withSave(setScene(12 * 60, { weatherSeed: wsStorm }));
  await openOps();
  await sleep(420);
  const dyStormInfo = await sceneInfo();
  const stormC = await checksum();
  const stormRoad = await stats(0.30, 0.60, 0.70, 0.98);
  await b.shot('s46-day-storm-wet');
  check('C. STORM at 12:00 paints reflective puddles on the road (bright-water fraction and mean luminance up vs SUNNY, frame differs)',
    dySunnyInfo.mode === 'DAY' && dyStormInfo.mode === 'DAY' && dySunnyInfo.weather === 'SUNNY' && dyStormInfo.weather === 'STORM'
    && sunnyC.sum !== stormC.sum && stormRoad.bright > sunnyRoad.bright + 0.01 && stormRoad.lum > sunnyRoad.lum + 4,
    JSON.stringify({ sunnyRoad, stormRoad, sunnySum: sunnyC.sum, stormSum: stormC.sum }));

  // ── D. reduce-motion freeze on a rainy frame ──
  const rmA = await checksum();
  await sleep(520);
  const rmB = await checksum();
  await b.shot('s46-day-storm-wet-frozen');
  check('D. reduce motion ON + STORM: the wet frame including ripples/rain is frozen (identical checksum across 520 ms) and still painted',
    dyStormInfo.reduced === '1' && rmA.sum === rmB.sum && rmA.nz > 800,
    JSON.stringify({ reduced: dyStormInfo.reduced, a: rmA.sum, b: rmB.sum, nz: rmA.nz }));

  // ── E. frame budget with animated rain ripples (1440×900) ──
  await withSave(setScene(12 * 60, { weatherSeed: wsStorm, reduceMotion: false }));
  await openOps();
  await sleep(500);
  const msSamples = [];
  for (let i = 0; i < 10; i++) {
    await sleep(110);
    msSamples.push(Number(await ds('camMsAvg')));
  }
  const msAvg = msSamples.reduce((a, v) => a + v, 0) / msSamples.length;
  const msMax = Math.max(...msSamples);
  const animInfo = await sceneInfo();
  await b.shot('s46-day-storm-animated');
  check('E. animated STORM frame at 1440×900 stays under the 6 ms budget (rolling average of drawCctv, ripples on)',
    animInfo.reduced === '0' && msSamples.every((v) => Number.isFinite(v) && v > 0) && msAvg < 6 && msMax < 6,
    `avg=${msAvg.toFixed(2)}ms max=${msMax.toFixed(2)}ms samples=${msSamples.map((v) => v.toFixed(1)).join(',')}`);

  // ── F. errors ──
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('F. no console errors / uncaught exceptions during the whole S46 run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS46 CAM-01 polish QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 300)}` : ''}`);
  process.exitCode = 1;
}
