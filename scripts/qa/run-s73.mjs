// scripts/qa/run-s73.mjs — S73 CAM-01 realism pass browser QA (Canvas 2D paint-only, read-only state).
//   A) IR night mode: AUTO at night = NV, IR flag on, retro-reflective hotspot adds pale pixels on a figure
//   B) rain on the lens: STORM → wet lens (edge haze + sliding droplets) vs SUNNY, under the 6 ms budget
//   C) incident feed: macroblock banding re-rolls + seconds OSD ticks in real time; reduce-motion freezes both
//   D) wind: camWindGain = audio windGain (SUNNY 0 · CLOUDY 0.06 · STORM > 0.1), storm housing shakes more
//   E) save keys / SAVE_VERSION 1 untouched, screenshots .qa/s73-*.png, errors []
// Self-contained: dev server (QA_PORT 5214) + Edge/CDP (9414), profile-spatial style save staging.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { genDayWeather, weatherAt } from '../../src/weather.js';
import { camSchedule, camEventPoint } from '../../src/camera.js';
import { camWind, camOsd } from '../../src/ui/charts.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5214);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9414);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const QUERY = '?incident=0&title=0&tutorial=0';
const ALL_ARCHIVE = ['day1', 'day7', 'day30', 'day60', 'after_crisis', 'day90'];
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 420)}` : ''}`);
}

const weatherSeedFor = (wanted, clockMin = 12 * 60) => {
  for (let ws = 1; ws < 4000; ws++) {
    const w = weatherAt({ clockMin, weather: { days: [genDayWeather(ws, 1)] } }, clockMin);
    if (w.weather === wanted) return ws;
  }
  return null;
};

// pure checks (no browser)
{
  const a = camOsd(360, 5.4);
  const b = camOsd(360, 6.2);
  check(
    'camOsd (pure): game day + HH:MM with real ticking seconds, wraps at 60, garbage-safe',
    a.text === 'D01 06:00:05' && b.text === 'D01 06:00:06' && camOsd(360, 60.1).ss === 0 && camOsd((3 - 1) * 1440 + 22 * 60 + 41, 30).text === 'D03 22:41:30' && /^D01 06:00:\d\d$/.test(camOsd(360, NaN).text),
    { a: a.text, b: b.text }
  );
  const mk = (w) => ({ clockMin: 720, weather: { current: w, days: [] }, crisis: { active: null }, settings: { reduceMotion: false } });
  check(
    'camWind (pure): calm SUNNY = 0 (camera untouched), CLOUDY = 0.06, reduce motion = 0 — same windGain as the audio bed',
    camWind(mk('SUNNY')) === 0 && camWind(mk('CLOUDY')) === 0.06 && camWind({ ...mk('CLOUDY'), settings: { reduceMotion: true } }) === 0 && camWind(null) === 0,
    { sunny: camWind(mk('SUNNY')), cloudy: camWind(mk('CLOUDY')), rm: camWind({ ...mk('CLOUDY'), settings: { reduceMotion: true } }) }
  );
}

const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
  stdio: 'ignore',
});
let b = null;
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try {
      up = (await fetch(BASE + 'index.html')).ok;
    } catch {
      /* not up yet */
    }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);

  b = await launch({ port: CDP_PORT, profile: 'profile-s73' });
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* ignore */
  }
  await b.viewport(1440, 900);

  const ds = (k) => b.eval(`document.querySelector('[data-b="cctv"]')?.dataset[${JSON.stringify(k)}] ?? null`);
  const dsAll = () =>
    b.eval(`(() => { const c = document.querySelector('[data-b="cctv"]'); if (!c) return null; const o = {}; for (const k of ['camMode','camPhase','camWeather','camCrisis','camReduced','camWindGain','camWind','camIr','camLens','camLensDrops','camBlur','camFeed','camOsd','camOsdSec','camEvent','camEventP','camShake','camZoom','camMsAvg','camCache']) o[k] = c.dataset[k] ?? null; return o; })()`);
  const checksum = () =>
    b.eval(`(() => {
      const c = document.querySelector('[data-b="cctv"]');
      if (!c || !c.width || !c.height) return { sum: 0, nz: 0 };
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let sum = 0; let nz = 0; let bright = 0; let n = 0;
      for (let i = 0; i < d.length; i += 4 * 37) {
        sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3]) % 1000000007;
        if (d[i + 3] > 0) nz += 1;
        const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (l > 200) bright += 1;
        n += 1;
      }
      return { sum, nz, bright: +(bright / Math.max(1, n)).toFixed(5) };
    })()`);
  const stats = (fx0, fy0, fx1, fy1) =>
    b.eval(`(() => {
      const c = document.querySelector('[data-b="cctv"]');
      if (!c || !c.width) return null;
      const W = c.width, H = c.height;
      const x0 = Math.max(0, Math.floor(${fx0} * W)), y0 = Math.max(0, Math.floor(${fy0} * H));
      const x1 = Math.min(W, Math.ceil(${fx1} * W)), y1 = Math.min(H, Math.ceil(${fy1} * H));
      const d = c.getContext('2d').getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data;
      let lum = 0, n = 0, bright = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        lum += l; if (l > 200) bright += 1; n += 1;
      }
      return { lum: +(lum / n).toFixed(2), bright: +(bright / n).toFixed(5), n };
    })()`);

  const waitBoot = async (label) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + label);
    await sleep(350);
  };
  const openOps = async () => {
    const inOps = `!!document.querySelector('#stage .tab.is-active[data-tab="warroom"]') && !document.querySelector('[data-b="opsView"]').classList.contains('hidden') && !!document.querySelector('[data-b="cctv"]')`;
    if (await b.eval(inOps)) return;
    await b.click('[data-action="set-tab"][data-tab="warroom"]');
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] .war-subnav')`, 6000, 'war subnav');
    const inCyber = await b.eval(`!document.querySelector('[data-b="cyberView"]').classList.contains('hidden')`);
    if (inCyber) await b.click('.war-view-btn[data-view="ops"]');
    await b.waitFor(inOps, 6000, 'ops view');
    await sleep(350);
  };
  const readSave = () => b.eval(`(() => { try { const raw = localStorage.getItem(${JSON.stringify(SAVE_KEY)}); const s = raw ? JSON.parse(raw) : null; return s ? { keys: Object.keys(s).sort(), v: s.meta && s.meta.saveVersion, ws: s.meta && s.meta.worldSeed, raw: raw.length } : null; } catch { return null; } })()`);
  const hasSave = () => b.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)}) !== null`);
  const stage = async (mutator) => {
    await b.goto(BASE + 'manifest.webmanifest');
    const res = await b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); if (!s) return 'no-save'; ${mutator}; localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(s)); return true; } catch (e) { return String(e); } })()`);
    if (res !== true) throw new Error('save staging failed: ' + JSON.stringify(res));
    await b.goto(BASE + QUERY);
    await waitBoot('staged');
  };
  const dayStartOf = (clockMin) => clockMin - (((clockMin % 1440) + 1440) % 1440);
  const baseMutator = `s.settings = s.settings || {}; s.settings.speed = 0; s.settings.lang = 'th';
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    s.origin = s.origin || {}; s.origin.prologueSeen = true; s.origin.archiveSeen = ${JSON.stringify(ALL_ARCHIVE)};
    s.crisis = s.crisis || {}; s.crisis.active = null; s.crisis.queue = [];
    s.energy = s.energy || {}; s.energy.inverter = s.energy.inverter || {}; s.energy.inverter.blackout = false;
    s.energy.relays = s.energy.relays || {}; s.energy.relays.CAMERAS = { on: true, watts: 18 };
    s.alerts = []; s.alertState = {};
    s.home = { event: null, log: [], parts: 2, pendingLeakClock: 0, stats: { knock: 0, leak: 0, fixed: 0, taped: 0, ignored: 0, robbed: 0, injured: 0 } };
    s.visitors = { event: null, log: [], trust: {}, heat: {}, met: {}, refused: {}, stats: { visits: 0, greeted: 0, turned: 0, ignored: 0, robbed: 0, gifts: 0, viewed: 0, chains: 0, rare: 0 } };
    s.camera = undefined; delete s.camera;
    try { const p = JSON.parse(localStorage.getItem('sovereign-origin-os.prefs.v1') || '{}'); p.lang = 'th'; p.reduceMotion = false; localStorage.setItem('sovereign-origin-os.prefs.v1', JSON.stringify(p)); } catch (e) {}`;
  // Reduce motion is a device pref (prefs.v1 → applyPrefsToState on boot), not a save field.
  const prefsRm = (on) => `try { const p = JSON.parse(localStorage.getItem('sovereign-origin-os.prefs.v1') || '{}'); p.reduceMotion = ${on ? 'true' : 'false'}; localStorage.setItem('sovereign-origin-os.prefs.v1', JSON.stringify(p)); } catch (e) {}`;
  const wxDay = (ws, wx) => `s.weather = s.weather || {}; s.weather.weatherSeed = ${ws}; s.weather.days = [];
    for (let d = 1; d <= 5; d++) s.weather.days.push(${JSON.stringify(genDayWeather(ws, 1))} && ${JSON.stringify(genDayWeather(ws, 1))}.day === d ? ${JSON.stringify(genDayWeather(ws, 1))} : { day: d, main: '${wx}', season: 'early_dry', baseTempC: 27, blocks: ['${wx}','${wx}','${wx}','${wx}'] });
    s.weather.current = '${wx}'; s.weather.tempC = 24;`;

  // fresh run → real save (keep key list + worldSeed)
  await b.goto(BASE + QUERY);
  await waitBoot('fresh');
  for (let i = 0; i < 12 && !(await hasSave()); i++) await sleep(120);
  if (!(await hasSave())) {
    await b.click('.speed-btn.is-active');
    await sleep(300);
  }
  const fresh = await readSave();
  check('fresh run has a save (SAVE_VERSION 1) with worldSeed', !!fresh && fresh.v === 1 && Number.isFinite(fresh.ws), fresh && { v: fresh.v, ws: fresh.ws });

  const wsSunny = weatherSeedFor('SUNNY');
  const wsStorm = weatherSeedFor('STORM');
  const wsCloudy = weatherSeedFor('CLOUDY');
  check('weather seeds found (SUNNY / CLOUDY / STORM at 12:00)', wsSunny && wsCloudy && wsStorm, { wsSunny, wsCloudy, wsStorm });

  // ── A. IR night mode: NV + IR flag + hotspot pixels on a live figure ────────────────────────
  const ws = fresh.ws;
  // stay inside early_dry (days 1–12) so the season-dependent windGain (D1) and the D01 OSD stamp (C3) are stable for every seed
  const intr = (() => { for (let d = 1; d <= 12; d++) { const ev = camSchedule(ws, d).find((e) => e.kind === 'intruder'); if (ev) return ev; } return null; })();
  check('deterministic CAM schedule provides an intruder event to stage', !!intr, intr && intr.id);
  const intrAbs = (intr.day - 1) * 1440 + intr.startMin;
  await stage(`${baseMutator}
    s.settings.reduceMotion = true;
    ${prefsRm(true)}
    s.clockMin = ${intrAbs + 6};
    ${wxDay(wsSunny, 'SUNNY')}`);
  await openOps();
  await sleep(450);
  const ir = await dsAll();
  const irCap = await checksum();
  await b.shot('s73-nv-ir');
  // reduce motion keeps the frame at zoom 1.04 centred → screen fraction = 0.5 + (scene - 0.5) / 1.04
  const figPt = camEventPoint('intruder', 6 / intr.durMin);
  const fx = 0.5 + (figPt.x - 0.5) / 1.04;
  const fy = 0.5 + (0.52 + figPt.y * 0.48 - 0.5) / 1.04;
  const figBox = await stats(fx - 0.07, fy - 0.1, fx + 0.07, fy + 0.04);
  const ctrlBox = await stats(fx - 0.45, fy - 0.1, fx - 0.31, fy + 0.04);
  // control: same night, 20 minutes after the event (no figure on screen)
  await stage(`${baseMutator}
    s.settings.reduceMotion = true;
    ${prefsRm(true)}
    s.clockMin = ${intrAbs + intr.durMin + 20};
    ${wxDay(wsSunny, 'SUNNY')}`);
  await openOps();
  await sleep(450);
  const ctrl = await dsAll();
  const ctrlCap = await checksum();
  check(
    'A. IR night: AUTO at 01:00 → NV with the IR flag on; the live figure box (IR hotspot) is clearly brighter than the same-height control box beside it, and the frame differs from the empty frame 20 min later',
    ir.camMode === 'NV' && ir.camPhase === 'night' && ir.camIr === '1' && ir.camEvent === 'intruder' && ir.camReduced === '1' && ctrl.camIr === '1' && ctrl.camEvent === '' &&
      figBox && ctrlBox && figBox.lum > ctrlBox.lum * 1.12 && figBox.lum > ctrlBox.lum + 4 && irCap.sum !== ctrlCap.sum,
    { mode: ir.camMode, phase: ir.camPhase, ir: ir.camIr, event: ir.camEvent, p: ir.camEventP, reduced: ir.camReduced, figLum: figBox && figBox.lum, ctrlLum: ctrlBox && ctrlBox.lum }
  );

  // ── B. rain on the lens (STORM noon DAY) ────────────────────────────────────────────────────
  await stage(`${baseMutator}
    s.settings.reduceMotion = true;
    ${prefsRm(true)}
    s.clockMin = ${dayStartOf(intrAbs) + 12 * 60};
    ${wxDay(wsSunny, 'SUNNY')}`);
  await openOps();
  await sleep(420);
  const sunny = await dsAll();
  const sunnyCap = await checksum();
  const sunnyEdge = await stats(0, 0, 0.09, 1);
  await stage(`${baseMutator}
    s.settings.reduceMotion = true;
    ${prefsRm(true)}
    s.clockMin = ${dayStartOf(intrAbs) + 12 * 60};
    ${wxDay(wsStorm, 'STORM')}`);
  await openOps();
  await sleep(420);
  const wet = await dsAll();
  const wetCap = await checksum();
  const wetEdge = await stats(0, 0, 0.09, 1);
  await b.shot('s73-rain-lens');
  check(
    'B1. rain on the lens: STORM → wet lens (16 sliding droplets, wet-edge blur haze), SUNNY stays dry; edges haze up and the frame differs',
    sunny.camLens === 'dry' && sunny.camLensDrops === '0' && sunny.camBlur === '0' && wet.camLens === 'wet' && wet.camLensDrops === '16' && wet.camBlur === '0.20' &&
      wet.camWeather === 'STORM' && sunny.camWeather === 'SUNNY' && wetCap.sum !== sunnyCap.sum && wetEdge.lum > sunnyEdge.lum + 3,
    { sunny: { lens: sunny.camLens, edgeLum: sunnyEdge.lum }, wet: { lens: wet.camLens, drops: wet.camLensDrops, blur: wet.camBlur, edgeLum: wetEdge.lum } }
  );
  // animated storm frame budget (reduce motion off → droplets slide, ripples + lightning run)
  await stage(`${baseMutator}
    s.settings.reduceMotion = false;
    s.clockMin = ${dayStartOf(intrAbs) + 12 * 60};
    ${wxDay(wsStorm, 'STORM')}`);
  await openOps();
  await sleep(500);
  const msSamples = [];
  for (let i = 0; i < 9; i++) {
    await sleep(110);
    msSamples.push(Number(await ds('camMsAvg')));
  }
  const msAvg = msSamples.reduce((a, v) => a + v, 0) / msSamples.length;
  const msMax = Math.max(...msSamples);
  check(
    'B2. animated STORM frame with the wet lens stays under the 6 ms draw budget (rolling average of drawCctv)',
    msSamples.every((v) => Number.isFinite(v) && v > 0) && msAvg < 6 && msMax < 6,
    { avg: +msAvg.toFixed(2), max: +msMax.toFixed(2), samples: msSamples.map((v) => +v.toFixed(1)) }
  );

  // ── D. wind: audio windGain → housing shake ─────────────────────────────────────────────────
  const windSamples = async () => {
    const arr = [];
    for (let i = 0; i < 8; i++) {
      await sleep(110);
      arr.push(Number(await ds('camShake')));
    }
    return arr;
  };
  await stage(`${baseMutator}
    s.settings.reduceMotion = false;
    s.clockMin = ${dayStartOf(intrAbs) + 12 * 60};
    ${wxDay(wsSunny, 'SUNNY')}`);
  await openOps();
  await sleep(420);
  const wSunny = await dsAll();
  const shSunny = await windSamples();
  await stage(`${baseMutator}
    s.settings.reduceMotion = false;
    s.clockMin = ${dayStartOf(intrAbs) + 12 * 60};
    ${wxDay(wsCloudy, 'CLOUDY')}`);
  await openOps();
  await sleep(420);
  const wCloudy = await dsAll();
  await stage(`${baseMutator}
    s.settings.reduceMotion = false;
    s.clockMin = ${dayStartOf(intrAbs) + 12 * 60};
    ${wxDay(wsStorm, 'STORM')}`);
  await openOps();
  await sleep(420);
  const wStorm = await dsAll();
  const shStorm = await windSamples();
  const avgS = (a) => a.reduce((x, v) => x + v, 0) / Math.max(1, a.length);
  check(
    'D1. wind: camWindGain follows the audio wind bed (SUNNY 0 · CLOUDY 0.06 · STORM > 0.1) and the housing shake rises with it',
    Number(wSunny.camWindGain) === 0 && Math.abs(Number(wSunny.camWind)) < 1e-9 &&
      Math.abs(Number(wCloudy.camWindGain) - 0.06) < 0.001 && Math.abs(Number(wCloudy.camWind) - 0.353) < 0.01 &&
      Number(wStorm.camWindGain) > 0.1 && Number(wStorm.camWindGain) <= 0.17 && Number(wStorm.camWind) >= 0.9 && Number(wStorm.camWind) <= 1 &&
      avgS(shStorm) > avgS(shSunny) + 0.0015,
    { sunny: { gain: wSunny.camWindGain, wind: wSunny.camWind, shake: +avgS(shSunny).toFixed(4) }, cloudy: { gain: wCloudy.camWindGain, wind: wCloudy.camWind }, storm: { gain: wStorm.camWindGain, wind: wStorm.camWind, shake: +avgS(shStorm).toFixed(4) } }
  );

  // ── C. incident feed: compression banding + real-seconds OSD ────────────────────────────────
  const crisisSet = (id) => `s.crisis = { active: { id: '${id}', startedClock: s.clockMin, deadlineClock: s.clockMin + 120, defaultChoice: 'manual', severity: 'warn', meta: {} }, queue: [] };`;
  await stage(`${baseMutator}
    s.settings.reduceMotion = false;
    s.clockMin = ${dayStartOf(intrAbs) + 12 * 60};
    ${wxDay(wsSunny, 'SUNNY')}
    ${crisisSet('perimeter_breach')}`);
  await openOps();
  await sleep(450);
  const incA = await dsAll();
  const capA = await checksum();
  const osdTopA = await stats(0.3, 0, 0.7, 0.06);
  await b.shot('s73-incident');
  await sleep(1250);
  const incB = await dsAll();
  const capB = await checksum();
  const expectedA = camOsd(dayStartOf(intrAbs) + 12 * 60, 0);
  check(
    'C1. incident feed: live crisis → camFeed incident, macroblock banding + tear lines re-roll, OSD stamp Dxx HH:MM:SS ticks its REAL seconds while the game clock is paused, frame changes between reads',
    incA.camFeed === 'incident' && incA.camCrisis === 'perimeter_breach' && /^D\d\d \d\d:\d\d:\d\d$/.test(incA.camOsd || '') && /^D\d\d \d\d:\d\d:\d\d$/.test(incB.camOsd || '') &&
      incA.camOsd.slice(0, 11) === expectedA.text.slice(0, 11) && incA.camOsdSec !== incB.camOsdSec && capA.sum !== capB.sum,
    { a: incA.camOsd, b: incB.camOsd, feed: incA.camFeed, secA: incA.camOsdSec, secB: incB.camOsdSec, capChanged: capA.sum !== capB.sum, osdTopA }
  );
  // no crisis → live feed, no OSD
  await stage(`${baseMutator}
    s.settings.reduceMotion = false;
    s.clockMin = ${dayStartOf(intrAbs) + 12 * 60};
    ${wxDay(wsSunny, 'SUNNY')}`);
  await openOps();
  await sleep(420);
  const live = await dsAll();
  check('C2. no crisis: camFeed live, OSD empty (banding + stamp only during an incident)', live.camFeed === 'live' && live.camOsd === '' && live.camOsdSec === '' && live.camCrisis === '', { feed: live.camFeed, osd: live.camOsd });
  // reduce motion on a stormy incident: banding, lens drops and OSD seconds all freeze
  await stage(`${baseMutator}
    s.settings.reduceMotion = true;
    ${prefsRm(true)}
    s.clockMin = ${dayStartOf(intrAbs) + 12 * 60};
    ${wxDay(wsStorm, 'STORM')}
    ${crisisSet('storm_outage')}`);
  await openOps();
  await sleep(500);
  const rmA = await dsAll();
  const rmCapA = await checksum();
  await sleep(1150);
  const rmB = await dsAll();
  const rmCapB = await checksum();
  check(
    'C3. reduce motion ON (storm + incident): banding, wet lens and the OSD seconds are frozen — identical checksum and identical OSD across 1.15 s, still painted',
    rmA.camReduced === '1' && rmA.camFeed === 'incident' && rmA.camLens === 'wet' && rmA.camOsd === rmB.camOsd && rmA.camOsdSec === rmB.camOsdSec && /^D01 12:00:0\d$/.test(rmA.camOsd) && rmCapA.sum === rmCapB.sum && rmCapA.nz > 800,
    { osd: rmA.camOsd, osdB: rmB.camOsd, secB: rmB.camOsdSec, reduced: rmA.camReduced, lens: rmA.camLens, feed: rmA.camFeed, crisis: rmA.camCrisis, sameCap: rmCapA.sum === rmCapB.sum, nz: rmCapA.nz }
  );

  const fin = await readSave();
  const saveStage = await b.eval(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)})); return { camKeys: Object.keys(s).filter((k) => /cam|spatial|osd|wind/i.test(k)) }; })()`);
  check(
    'E1. S73 is paint-only: save top-level keys match the fresh run, SAVE_VERSION stays 1, no camera/OSD/wind field is persisted',
    fin && fin.v === 1 && JSON.stringify(fin.keys) === JSON.stringify(fresh.keys) && saveStage.camKeys.length === 0,
    { v: fin && fin.v, sameKeys: fin && JSON.stringify(fin.keys) === JSON.stringify(fresh.keys), camKeys: saveStage.camKeys }
  );
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('E2. no console errors / uncaught exceptions during the whole S73 run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 6)));
  check('E3. screenshots written: .qa/s73-nv-ir.png, .qa/s73-rain-lens.png, .qa/s73-incident.png', existsSync(resolve(ROOT, '.qa', 's73-nv-ir.png')) && existsSync(resolve(ROOT, '.qa', 's73-rain-lens.png')) && existsSync(resolve(ROOT, '.qa', 's73-incident.png')));
} catch (err) {
  console.error('S73 CAM QA crashed:', err && err.stack ? err.stack : err);
  console.error('errors so far:', JSON.stringify(b ? b.errors.slice(0, 8) : []));
  process.exitCode = 1;
} finally {
  try {
    server.kill();
  } catch {
    /* ignore */
  }
  if (b) await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:s73: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${JSON.stringify(f.detail).slice(0, 300)}` : ''}`);
  process.exitCode = 1;
}
