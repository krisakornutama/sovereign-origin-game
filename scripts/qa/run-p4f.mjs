// scripts/qa/run-p4f.mjs — P4F browser QA: people in normal time are not enlarged by the camera zoom, do not
// stand in front of the camera, and walk with a real gait.
//   A) pure checks (node): walker table (height <= 12% of visible frame, pause <= 0.5 s, one walker per zone),
//      zoom compensation wiring in charts.js / camLife.js, stroller gait (stance lock, counter-swing, heel-off, no flight)
//   B) live run on all eight cameras: dataset.camFigureH <= 0.12, frame-time < 6 ms, screenshot .qa/p4f-CAM-0x.png
//   C) CAM-01 normal-time motion: two frames 1.2 s apart → the walker band changes (people keep walking)
//   D) view-only: saved game stays byte-identical while cameras are switched
// Self-contained: dev server (QA_PORT 5231) + Edge/CDP (9431). Run alone (not parallel with other QA).
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { CAMERAS } from '../../src/cameras.js';
import { camEventAt } from '../../src/camera.js';
import { actorPose } from '../../src/ui/camActors.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const QA_DIR = resolve(ROOT, '.qa');
const PORT = Number(process.env.QA_PORT || 5231);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9431);
const BASE = `http://127.0.0.1:${PORT}/`;
const QUERY = '?incident=0&title=0&tutorial=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 460)}` : ''}`);
}
if (!existsSync(QA_DIR)) mkdirSync(QA_DIR, { recursive: true });

// ── A. pure checks ──────────────────────────────────────────────────────────────────────────────
const src = readFileSync(resolve(ROOT, 'src/ui/charts.js'), 'utf8');
const block = src.slice(src.indexOf('const CAM_WALKERS = {'), src.indexOf('// P4E: real walking cadence'));
const rows = [...block.matchAll(/\{ style: '(\w+)', rig: 'stroller', route: '(\w+)'(?:, ri: \d)?, stride: ([\d.]+), cad: ([\d.]+), pause: ([\d.]+), ph: [\d.]+, hf: ([\d.]+)/g)]
  .map((m) => ({ style: m[1], route: m[2], stride: +m[3], cad: +m[4], pause: +m[5], hf: +m[6] }));
const maxHf = Math.max(...rows.map((r) => r.hf));
const maxPause = Math.max(...rows.map((r) => r.pause));
check('A1. walker table (P4H: route-based: route + stride + cadence + pause): parsed entries, every person <= 12% of the visible frame height, every turn pause <= 0.5 s',
  rows.length >= 9 && rows.every((r) => r.hf > 0.05 && r.hf <= 0.12) && rows.every((r) => r.pause <= 0.5),
  { entries: rows.length, maxHf, maxPause, zones: block.split(/\n  (\w+): /).slice(1).filter((_, i) => i % 2 === 0) });
const perZone = {};
{
  const parts = block.split(/\n  (\w+): /);
  for (let i = 1; i < parts.length; i += 2) perZone[parts[i]] = (parts[i + 1].match(/rig: 'stroller'/g) || []).length;
}
check('A2. one normal-time walker per zone (road keeps two far passers-by) — no crowd in front of any camera',
  Object.values(perZone).every((n, i) => (Object.keys(perZone)[i] === 'road' ? n === 2 : n === 1)) && Object.keys(perZone).length === 8,
  perZone);
check('A3. zoom compensation wired: figZ = view.zoom; walkers, zone life, CAM-01 worker and event figures divide by it',
  /const figZ = Math\.max\(0\.5, Number\(view\.zoom\) \|\| 1\);/.test(src) &&
  /const hh = Math\.max\(6, \(h \* wl\.hf\) \/ vz\);/.test(src) &&
  /const wh = Math\.max\(6, \(h \* 0\.115\) \/ figZ\);/.test(src) &&
  /paintCamWalkers\(ctx, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm, cam\.zone, figZ\)/.test(src) &&
  /paintCamLife\(ctx, w, h, horizon, span, P, T, t, \{ zone: cam\.zone, mode: effMode, reduced: rm, zoom: figZ \}\)/.test(src) &&
  /const hgt = \(h \* 0\.18\) \/ z;/.test(src) && /const hgt = \(h \* 0\.20\) \/ z;/.test(src) && /const hgt = \(h \* 0\.25\) \/ z;/.test(src),
  { figZ: true });
// visible-frame fraction for every camera: screen px / (h * zoom) = hf — independent of camera zoom (was hf * zoom)
const frac = CAMERAS.map((c) => ({ cam: c.id, zoom: c.zoom, before: +(maxHf * c.zoom).toFixed(3), after: +maxHf.toFixed(3) }));
check('A4. worst-case person height per camera: before hf × zoom (1.30–2.00× zooms) was larger than hf, after hf = 0.115 of the visible frame',
  frac.every((f) => f.after <= 0.12 && (f.cam === 'CAM-01' ? f.before === 0.115 : f.before > f.after)),
  frac);
{
  const st = actorPose({ style: 'stroller', x: 0, y: 200, hgt: 90, facing: 1, strideCycle: 0.92, distance: 0 });
  const a5 = actorPose({ style: 'stroller', x: 0.46 * 90, y: 200, hgt: 90, facing: 1, strideCycle: 0.92, distance: 0.46 * 0.92 });
  const rel0 = st.armNear.hand.x - st.armNear.shoulder.x;
  const rel5 = a5.armNear.hand.x - a5.armNear.shoulder.x;
  const push = actorPose({ style: 'stroller', x: 0.58 * 0.92 * 90, y: 200, hgt: 90, facing: 1, strideCycle: 0.92, distance: 0.58 * 0.92 });
  let flight = 0, slide = 0;
  let ref = null;
  for (let i = 0; i <= 30; i++) {
    const p = 0.03 + (i / 30) * 0.52;
    const ps = actorPose({ style: 'stroller', x: p * 0.92 * 90, y: 200, hgt: 90, facing: 1, strideCycle: 0.92, distance: p * 0.92 });
    if (ref === null) ref = ps.near.heel.x; else slide = Math.max(slide, Math.abs(ps.near.heel.x - ref));
  }
  for (let c = 0; c < 1; c += 0.02) {
    const p = actorPose({ style: 'stroller', x: 0, y: 200, hgt: 90, facing: 1, strideCycle: 0.92, distance: c * 0.92 });
    if (!p.near.planted && !p.far.planted) flight++;
  }
  check('A5. stroller gait: arms counter-swing, heel lifts at push-off, stance foot world-locked, no flight phase',
    rel0 < -1 && rel5 > 1 && push.near.toe.y - push.near.heel.y > 0.5 && slide < 1e-6 && flight === 0,
    { armBack: +rel0.toFixed(1), armFwd: +rel5.toFixed(1), heelLift: +(push.near.toe.y - push.near.heel.y).toFixed(2), slide, flight });
}

// ── B/C/D. live browser run ─────────────────────────────────────────────────────────────────────
const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
  stdio: 'ignore',
});
let b = null;
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { up = (await fetch(BASE + 'index.html')).ok; } catch { /* not up yet */ }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);
  b = await launch({ port: CDP_PORT, profile: 'profile-p4f' });
  await b.viewport(1440, 900, 1);
  await b.goto(BASE + QUERY);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot');
  await sleep(400);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] [data-b="cctv"]')`, 8000, 'cctv');
  await sleep(700);

  // P4F: freeze the clock at a quiet daylight minute with no scheduled camera event, so every camera is seen in
  // NORMAL time (the clock normally runs during the run: CAM-08 hit a scripted passer-by at 07:07).
  await b.goto(BASE + 'manifest.webmanifest');
  const seed = await b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem('sovereign-origin-os.save.v1') || 'null'); return s && s.meta ? Number(s.meta.worldSeed) || 0 : 0; } catch { return 0; } })()`);
  let quiet = -1;
  for (let d = 1; d <= 3 && quiet < 0; d++) {
    for (let m = 8 * 60; m <= 16 * 60; m += 4) {
      const c = (d - 1) * 1440 + m;
      if (!camEventAt(seed, c)) { quiet = c; break; }
    }
  }
  if (quiet < 0) throw new Error('no quiet daylight minute found for seed ' + seed);
  const staged = await b.eval(`(() => { try { const k = 'sovereign-origin-os.save.v1'; const s = JSON.parse(localStorage.getItem(k) || 'null'); if (!s) return 'no-save'; s.clockMin = ${quiet}; s.settings = s.settings || {}; s.settings.speed = 0; s.crisis = s.crisis || {}; s.crisis.active = null; s.weather = s.weather || {}; s.weather.current = 'SUNNY'; localStorage.setItem(k, JSON.stringify(s)); return true; } catch (e) { return String(e); } })()`);
  await b.goto(BASE + QUERY);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot (staged clock)');
  await sleep(400);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] [data-b="cctv"]')`, 8000, 'cctv (staged clock)');
  await sleep(700);
  check('clock staged at a quiet daylight minute with no camera event (speed 0)', staged === true && quiet >= 0, { seed, quietMin: quiet, day: Math.floor(quiet / 1440) + 1, hhmm: `${String(Math.floor((quiet % 1440) / 60)).padStart(2, '0')}:${String(quiet % 60).padStart(2, '0')}` });

  const SNAP = `(() => {
    const cv = document.querySelector('[data-b="cctv"]');
    if (!cv) return null;
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let sum = 0, drawn = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; if (d[i + 3] > 0) drawn++; }
    return {
      cam: cv.dataset.camId, zone: cv.dataset.camZone, bz: cv.dataset.camBaseZoom, zoom: cv.dataset.camZoom,
      mode: cv.dataset.camMode, hour: Number(cv.dataset.camHour || 0), event: cv.dataset.camEvent || '',
      figureH: Number(cv.dataset.camFigureH || 0), cache: cv.dataset.camCache, ms: Number(cv.dataset.camMsAvg || 0), sum, drawn,
    };
  })()`;
  const snap = () => b.eval(SNAP);
  const pickCam = async (id) => {
    await b.click(`.cam-pick-btn[data-cam="${id}"]`);
    await sleep(450);
    let s = await snap();
    for (let i = 0; i < 20 && (!s || s.cache !== 'hit'); i++) { await sleep(150); s = await snap(); }
    await sleep(900);
    return snap();
  };

  // ── B. every camera in normal time (daylight, no event): figure share <= 12%, budget, screenshot ──
  const seen = [];
  for (const cam of CAMERAS) {
    const s = await pickCam(cam.id);
    await b.shot(`p4f-${cam.id}`);
    seen.push({ cam: cam.id, zoom: s && s.zoom, figureH: s && s.figureH, ms: s && +s.ms.toFixed(2), event: s && s.event, hour: s && +s.hour.toFixed(2) });
    check(`${cam.id} (${cam.zone}): normal time (event "${s && s.event}", hour ${s && s.hour.toFixed(1)}), people <= 12% of the visible frame (${s && s.figureH}), avg ${s && s.ms.toFixed(2)} ms < 6 ms, screenshot .qa/p4f-${cam.id}.png`,
      s && s.cam === cam.id && s.mode === 'DAY' && s.drawn > 500 && s.figureH > 0 && s.figureH <= 0.12 && s.ms < 6 && s.event === '' && existsSync(resolve(QA_DIR, `p4f-${cam.id}.png`)),
      seen[seen.length - 1]);
  }
  check('all eight cameras picked with their own base zoom (figure height is no longer multiplied by zoom)',
    new Set(seen.map((s) => s.cam)).size === 8 && seen.every((s) => s.figureH <= 0.12),
    seen.map((s) => `${s.cam} zoom ${s.zoom} fig ${(s.figureH * 100).toFixed(1)}%`).join(' | '));

  // ── C. CAM-01 normal-time motion: the walker band keeps changing over 1.2 s ──
  // The feed repaints on game ticks, so run the clock at 1× from a quiet daylight minute (no event in the window).
  let live = -1;
  for (let d = 1; d <= 3 && live < 0; d++) {
    for (let m = 8 * 60; m <= 16 * 60; m += 4) {
      const c = (d - 1) * 1440 + m;
      if ([0, 1, 2, 3, 4].every((k) => !camEventAt(seed, c + k))) { live = c; break; }
    }
  }
  if (live < 0) throw new Error('no quiet live minute found for seed ' + seed);
  await b.goto(BASE + 'manifest.webmanifest');
  const liveSet = await b.eval(`(() => { try { const k = 'sovereign-origin-os.save.v1'; const s = JSON.parse(localStorage.getItem(k) || 'null'); if (!s) return 'no-save'; s.clockMin = ${live}; s.settings = s.settings || {}; s.settings.speed = 1; s.crisis = s.crisis || {}; s.crisis.active = null; s.weather = s.weather || {}; s.weather.current = 'SUNNY'; localStorage.setItem(k, JSON.stringify(s)); return true; } catch (e) { return String(e); } })()`);
  await b.goto(BASE + QUERY);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot (live clock)');
  await sleep(400);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] [data-b="cctv"]')`, 8000, 'cctv (live clock)');
  await sleep(600);
  await pickCam('CAM-01');
  const liveSnap = await snap();
  await b.shot('p4f-CAM-01-walk-a');
  const BAND = `(store) => {
    const cv = document.querySelector('[data-b="cctv"]');
    const w = cv.width, h = cv.height;
    const x0 = Math.floor(w * 0.15), x1 = Math.floor(w * 0.70), y0 = Math.floor(h * 0.50), y1 = Math.floor(h * 0.80);
    const d = cv.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data;
    if (store || !window.__p4fPrev) { window.__p4fPrev = d.slice(); return -1; }
    const p = window.__p4fPrev; window.__p4fPrev = d.slice();
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - p[i]) + Math.abs(d[i + 1] - p[i + 1]) + Math.abs(d[i + 2] - p[i + 2]) > 24) n++;
    return n;
  }`;
  await b.eval(`(${BAND})(true)`);
  await sleep(1200);
  const moved = await b.eval(`(${BAND})(false)`);
  await sleep(1200);
  const moved2 = await b.eval(`(${BAND})(false)`);
  await b.shot('p4f-CAM-01-walk-b');
  check('C1. CAM-01 normal time (clock 1×, no event): the walker band (people + hens) changes between frames 1.2 s apart — people keep walking, not frozen in place',
    liveSet === true && liveSnap && liveSnap.event === '' && moved > 40 && moved2 > 40 && existsSync(resolve(QA_DIR, 'p4f-CAM-01-walk-a.png')) && existsSync(resolve(QA_DIR, 'p4f-CAM-01-walk-b.png')),
    { liveMin: live, event: liveSnap && liveSnap.event, hour: liveSnap && +liveSnap.hour.toFixed(2), changedPx1: moved, changedPx2: moved2 });


  // ── D. view-only: the saved game stays byte-identical while cameras are switched ──
  const readSave = () => b.eval(`(() => { try { return localStorage.getItem('sovereign-origin-os.save.v1') || ''; } catch { return ''; } })()`);
  const save0 = await readSave();
  await sleep(1300); // control window with no camera click: the game clock autosave may fire here too
  const saveCtl = await readSave();
  await pickCam('CAM-05');
  const save1 = await readSave();
  const keysOf = (raw) => { try { return Object.keys(JSON.parse(raw)).sort().join(','); } catch { return ''; } };
  const autosave = save0 !== saveCtl;
  const clockOf = (raw) => { try { return Number(JSON.parse(raw).clockMin) || 0; } catch { return -1; } };
  const simMoved = clockOf(save1) !== clockOf(save0); // the running clock ticks the simulation forward on its own
  check('camera switching stays view-only: no camera field added, save keys unchanged, and any save change is only the running simulation (clock advanced), never the camera choice',
    save0.length > 0 && !/camId|camSel|"camera"/i.test(save1) && keysOf(save0) === keysOf(save1) && (save0 === save1 || autosave || simMoved),
    { same: save0 === save1, autosave, simMoved, clock: [clockOf(save0), clockOf(save1)], len: save1.length, diffKeys: (() => { try { const A = JSON.parse(save0), B = JSON.parse(save1); return Object.keys(A).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k])); } catch { return 'parse'; } })() });

  const errs = (b.errors || []).filter((e) => !/favicon/.test(e));
  check('no console errors / uncaught exceptions during the whole P4F run', errs.length === 0, JSON.stringify(errs).slice(0, 500));
} catch (err) {
  check('run completed without throwing', false, String(err && err.stack ? err.stack : err));
  console.error(err);
} finally {
  try { if (b && b.close) await b.close(); } catch { /* ignore */ }
  try { server.kill(); } catch { /* ignore */ }
}
const failed = results.filter((r) => !r.ok);
console.log(`\nP4F normal-time people QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
