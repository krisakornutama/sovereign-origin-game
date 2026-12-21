// scripts/qa/run-cam.mjs — Sprint S10 browser QA: CAM-01 Layered World.
// Verifies the upgraded perimeter camera: layered scene painted + static cache, time of day
// (day/night + sun elevation) changes the image, real weather (storm) changes the image, an
// active crisis changes the image, the three camera modes (DAY / NV / THERMAL) render distinct
// frames (screenshots saved to .qa/), frame-time budget < 6 ms at 1440×900, reduce-motion freezes
// the scene, and layout fits 1440×900 / 1280×800 with no console errors.
import { launch, sleep } from './cdp.mjs';
import { genDayWeather, weatherAt } from '../../src/weather.js';
import { mix32 } from '../../src/util.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 240)}` : ''}`);
}

const b = await launch({ port: 9357, profile: 'profile-s10' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const txt = (sel) => b.eval(`(document.querySelector(${JSON.stringify(sel)})?.textContent || '').replace(/\\s+/g, ' ').trim()`);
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
  const layout = () => b.eval(`(() => {
    const de = document.documentElement;
    const view = document.querySelector('#stage .tab.is-active .war-view-ops');
    const card = view ? view.querySelector('.cctv-card') : null;
    const wrap = view ? view.querySelector('.cctv-wrap') : null;
    const canv = view ? view.querySelector('[data-b="cctv"]') : null;
    const cr = card && wrap ? card.getBoundingClientRect() : null;
    const wr = wrap && canv ? wrap.getBoundingClientRect() : null;
    const cvr = canv ? canv.getBoundingClientRect() : null;
    return {
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      view: view ? { sw: view.scrollWidth, sh: view.scrollHeight, cw: view.clientWidth, ch: view.clientHeight } : null,
      cardOverflow: card ? card.scrollWidth > card.clientWidth + 4 || card.scrollHeight > card.clientHeight + 4 : null,
      wrapBox: wr && cr ? { w: Math.round(wr.width), h: Math.round(wr.height), inside: wr.left >= cr.left - 1 && wr.right <= cr.right + 1 && wr.top >= cr.top - 1 && wr.bottom <= cr.bottom + 1 } : null,
      canvasCovers: !!cvr && !!wr && Math.abs(cvr.width - wr.width) <= 3 && Math.abs(cvr.height - wr.height) <= 3,
    };
  })()`);
  async function bootFresh() {
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
    await sleep(250);
    await b.click('[data-action="set-speed"][data-speed="0"]');
    await sleep(200);
  }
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
  // Write a modified copy of the current save and reload (QA-only: same hydrate path as a real save).
  async function withSave(mutator, url = BASE) {
    const save = await getSave();
    if (!save) throw new Error('no save to mutate');
    const next = mutator(JSON.parse(JSON.stringify(save)));
    // leave the page first so its beforeunload save cannot overwrite the injected save
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch {} return true; })()`);
    await b.goto(url);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(300);
  }
  const dayStartOf = (clockMin) => clockMin - (((clockMin % 1440) + 1440) % 1440);
  // Weather seed whose day-1 block at 12:00 is STORM, and one that is SUNNY at 12:00.
  const weatherSeedFor = (wanted) => {
    for (let ws = 1; ws < 4000; ws++) {
      const d = genDayWeather(ws, 1);
      if (d.blocks[1] === wanted) return ws;
    }
    return null;
  };

  // ── A. default boot (06:00, paused): mounted, painted, layered, cached, mode AUTO → DAY ──
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await bootFresh();
  await openOps();
  await sleep(400);
  const c0 = await checksum();
  const d0 = {
    mode: await ds('camMode'), req: await ds('camRequested'), phase: await ds('camPhase'), weather: await ds('camWeather'),
    crisis: await ds('camCrisis'), cache: await ds('camCache'), sun: await ds('camSun'), ms: await ds('camMsAvg'), reduced: await ds('camReduced'),
  };
  const btn0 = await txt('[data-b="camModeBtn"]');
  check('CAM-01 canvas is mounted and painted (non-empty frame) inside the WAR-ROOM operations view', c0.nz > 800 && c0.w > 500, JSON.stringify(c0));
  check('AUTO mode at 06:00 picks DAYLIGHT from the real clock (dataset + button + HUD agree)', d0.mode === 'DAY' && d0.req === 'AUTO' && d0.phase === 'day' && btn0 === 'AUTO' && /DAYLIGHT/.test(await txt('[data-b="cctvMode"]')) && d0.reduced === '0', JSON.stringify({ d0, btn0, hud: await txt('[data-b="cctvMode"]') }));
  check('static layers are cached offscreen (first frame builds, following frames hit the cache)', (await ds('camCache')) === 'hit' && (d0.cache === 'hit' || d0.cache === 'build'), `first=${d0.cache} now=${await ds('camCache')}`);

  // ── B. frame-time budget at 1440×900 (< ~6 ms per draw) ──
  const msSamples = [];
  for (let i = 0; i < 10; i++) {
    await sleep(110);
    msSamples.push(Number(await ds('camMsAvg')));
  }
  const msAvg = msSamples.reduce((a, v) => a + v, 0) / msSamples.length;
  const msMax = Math.max(...msSamples);
  check('frame time at 1440×900 stays under the 6 ms budget (rolling average of drawCctv)', msSamples.every((v) => Number.isFinite(v) && v > 0) && msAvg < 6 && msMax < 6, `avg=${msAvg.toFixed(2)}ms max=${msMax.toFixed(2)}ms samples=${msSamples.map((v) => v.toFixed(1)).join(',')}`);

  // ── C. time of day changes the real scene: day 06:00 (DAY) vs night 22:00 (AUTO → NV) ──
  await withSave((s) => { s.clockMin = dayStartOf(s.clockMin) + 12 * 60; s.weather.days = []; return s; });
  await openOps();
  await sleep(350);
  const dayC = await checksum();
  const dayInfo = { mode: await ds('camMode'), hour: await ds('camHour'), sun: await ds('camSun'), phase: await ds('camPhase'), ms: await ds('camMsAvg') };
  await b.shot('cam-day');
  await withSave((s) => { s.clockMin = dayStartOf(s.clockMin) + 22 * 60; s.weather.days = []; return s; });
  await openOps();
  await sleep(350);
  const nightC = await checksum();
  const nightInfo = { mode: await ds('camMode'), hour: await ds('camHour'), sun: await ds('camSun'), phase: await ds('camPhase') };
  check('real clock drives the scene: 12:00 is DAY (sun high) and 22:00 switches AUTO to NV night — frames differ', dayInfo.mode === 'DAY' && dayInfo.phase === 'day' && Number(dayInfo.sun) > 0.9 && nightInfo.mode === 'NV' && nightInfo.phase === 'night' && Number(nightInfo.sun) === 0 && dayC.sum !== nightC.sum && /NIGHT VISION/.test(await txt('[data-b="cctvMode"]')), JSON.stringify({ dayInfo, nightInfo, daySum: dayC.sum, nightSum: nightC.sum, hud: await txt('[data-b="cctvMode"]') }));

  // ── D. three camera modes render distinct frames (screenshots) ──
  await withSave((s) => { s.clockMin = dayStartOf(s.clockMin) + 10 * 60; s.weather.days = []; return s; });
  await openOps();
  await sleep(350);
  const dayMode = { cap: await checksum(), mode: await ds('camMode'), btn: await txt('[data-b="camModeBtn"]') };
  await b.click('[data-action="cam-mode"]'); // AUTO → DAY
  await sleep(300);
  const dayForced = { cap: await checksum(), mode: await ds('camMode'), btn: await txt('[data-b="camModeBtn"]') };
  await b.shot('cam-mode-day');
  await b.click('[data-action="cam-mode"]'); // DAY → NV
  await sleep(300);
  const nvMode = { cap: await checksum(), mode: await ds('camMode'), btn: await txt('[data-b="camModeBtn"]'), hud: await txt('[data-b="cctvMode"]') };
  await b.shot('cam-mode-nv');
  await b.click('[data-action="cam-mode"]'); // NV → THERMAL
  await sleep(300);
  const thMode = { cap: await checksum(), mode: await ds('camMode'), btn: await txt('[data-b="camModeBtn"]'), hud: await txt('[data-b="cctvMode"]') };
  await b.shot('cam-mode-thermal');
  await b.click('[data-action="cam-mode"]'); // THERMAL → PATROL (S16a)
  await sleep(300);
  const ptMode = { cap: await checksum(), mode: await ds('camMode'), btn: await txt('[data-b="camModeBtn"]'), hud: await txt('[data-b="cctvMode"]'), patrol: await ds('camPatrol') };
  await b.shot('cam-mode-patrol');
  const saveCam = await getSave();
  const savedCamMode = saveCam && saveCam.settings ? saveCam.settings.camMode : undefined;
  check('camera-mode button cycles AUTO → DAY → NV → THERMAL → PATROL and each mode paints a different frame', dayForced.mode === 'DAY' && nvMode.mode === 'NV' && thMode.mode === 'THERMAL' && ptMode.mode === 'PATROL' && dayForced.btn === 'DAY' && nvMode.btn === 'NV' && thMode.btn === 'THERMAL' && ptMode.btn === 'PATROL' && ptMode.patrol === '1' && dayForced.cap.sum !== nvMode.cap.sum && nvMode.cap.sum !== thMode.cap.sum && dayForced.cap.sum !== thMode.cap.sum && ptMode.cap.sum !== dayForced.cap.sum && ptMode.cap.sum !== nvMode.cap.sum && ptMode.cap.sum !== thMode.cap.sum && /THERMAL/.test(thMode.hud) && /PATROL/.test(ptMode.hud), JSON.stringify({ day: dayForced, nv: { ...nvMode, cap: nvMode.cap.sum }, th: { ...thMode, cap: thMode.cap.sum }, pt: { ...ptMode, cap: ptMode.cap.sum } }).slice(0, 460));
  check('switching camera mode is view-only (no game state / save schema field added)', savedCamMode === undefined, `save.settings.camMode=${savedCamMode}`);
  await b.click('[data-action="cam-mode"]'); // PATROL → AUTO
  await sleep(200);

  // ── E. real weather drives the scene: SUNNY vs STORM at the same clock ──
  const wsSunny = weatherSeedFor('SUNNY');
  const wsStorm = weatherSeedFor('STORM');
  const dayForWeather = (s, ws) => {
    const clock = dayStartOf(s.clockMin) + 12 * 60;
    s.clockMin = clock;
    s.weather.weatherSeed = ws;
    s.weather.days = [];
    for (let d = 1; d <= 5; d++) s.weather.days.push(genDayWeather(ws, d));
    const w = weatherAt(s, clock);
    s.weather.current = w.weather;
    s.weather.tempC = w.tempC;
    s.weather.main = w.main;
    s.weather.lastBlockKey = `${w.day}:${w.block}`;
    return s;
  };
  await withSave((s) => dayForWeather(s, wsSunny));
  await openOps();
  await sleep(350);
  const sunnyC = await checksum();
  const sunnyW = await ds('camWeather');
  await b.shot('cam-sunny');
  await withSave((s) => dayForWeather(s, wsStorm));
  await openOps();
  await sleep(350);
  const stormC = await checksum();
  const stormW = await ds('camWeather');
  await b.shot('cam-storm');
  check('real weather drives the scene: STORM paints differently from SUNNY at the same 12:00 clock (rain/fog/clouds + lightning)', sunnyW === 'SUNNY' && stormW === 'STORM' && sunnyC.sum !== stormC.sum && (await ds('camWeather')) === 'STORM', JSON.stringify({ wsSunny, wsStorm, sunnyW, stormW, sunnySum: sunnyC.sum, stormSum: stormC.sum }));

  // ── F. active crisis changes the image (crisis overlay + alert frame) ──
  await withSave((s) => { s.clockMin = dayStartOf(s.clockMin) + 12 * 60; s.weather.days = []; s.crisis.active = { id: 'perimeter_breach', startedClock: s.clockMin, deadlineClock: s.clockMin + 120, defaultChoice: 'manual', severity: 'warn', meta: {} }; return s; });
  await openOps();
  await sleep(350);
  const crisisC = await checksum();
  const crisisId = await ds('camCrisis');
  const crisisHud = await txt('[data-b="cctvMode"]');
  await b.shot('cam-crisis');
  check('an active crisis changes CAM-01 (perimeter_breach overlay + HUD alert mode)', crisisId === 'perimeter_breach' && /BREACH|MOTION/.test(crisisHud) && crisisC.sum !== dayC.sum && crisisC.sum !== sunnyC.sum, JSON.stringify({ crisisId, crisisHud, crisisSum: crisisC.sum }));

  // ── G. reduce motion: the layered scene is frozen (identical checksum across 500 ms) ──
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(300);
  await b.click('[data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'on'`, 4000, 'reduce motion on');
  await sleep(200);
  await withSave((s) => { s.crisis.active = null; s.clockMin = dayStartOf(s.clockMin) + 12 * 60; s.weather.days = []; return s; });
  await openOps();
  await sleep(400);
  const rmA = await checksum();
  await sleep(500);
  const rmB = await checksum();
  check('reduce motion ON: the CAM-01 scene is frozen (identical checksum across 500 ms) and still painted', (await ds('camReduced')) === '1' && (await ds('camMode')) === 'DAY' && (await ds('camPhase')) === 'day' && rmA.sum === rmB.sum && rmA.nz > 800, JSON.stringify({ a: rmA.sum, b: rmB.sum, nz: rmA.nz, mode: await ds('camMode'), reduced: await ds('camReduced') }));
  // toggle reduce motion back off for layout checks
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(250);
  await b.click('[data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'off'`, 4000, 'reduce motion off');

  // ── H. layout: 1440×900 and 1280×800 no page scroll / card overflow / canvas covers wrap ──
  await b.viewport(1440, 900);
  await openOps();
  await sleep(300);
  const lay1440 = await layout();
  await b.viewport(1280, 800);
  await sleep(400);
  const lay1280 = await layout();
  const layOk = (l) => l.doc.sw <= l.doc.cw + 1 && l.doc.sh <= l.doc.ch + 1 && l.cardOverflow === false && l.wrapBox && l.wrapBox.inside && l.canvasCovers;
  check('1440×900: CAM-01 card fits with no page scroll, no card overflow, canvas covers the CCTV wrap', layOk(lay1440), JSON.stringify(lay1440));
  check('1280×800: CAM-01 card fits with no page scroll, no card overflow, canvas covers the CCTV wrap', layOk(lay1280), JSON.stringify(lay1280));

  // ── I. errors ──
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole CAM-01 run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nCAM-01 QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 300)}` : ''}`);
  process.exitCode = 1;
}
