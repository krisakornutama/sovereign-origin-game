// scripts/qa/run-p4h.mjs — P4H browser QA (owner 2027-01-02): 3-rai eight-direction land, roof-only solar,
// natural walking on real routes, cameras by the house / rice field / entry lane.
//   A) pure checks: ISO_LAND octagon = 3 rai (4,800 m²), fence + road on 8 faces, 8 lanes + 2 rice paddies,
//      ground solar removed (roof solar only), walkers follow land routes with ease-in/out + stand + turn
//   B) live run: all eight cameras paint the octagon land (dataset.camLand) with the painted 3D house sprite
//      (P4I, dataset.camHouse "art"), distinct frames, cache hit, avg < 6 ms, screenshot .qa/p4h-CAM-0x.png
//   C) walking evidence: the rice-field walker (CAM-05) and the day worker (CAM-01) move on their bund routes —
//      canvas pixels in the walker band change between two frames 0.7 s apart (.qa/p4h-walk-a/b.png,
//      .qa/p4h-CAM-01-walk-a/b.png) and the pure walker position moves
//   D) layout 1440×900 + 1280×800 (no page scroll), view-only save, no console errors
// Self-contained: dev server (QA_PORT 5233) + Edge/CDP (9433). Run alone (not parallel with other QA).
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { CAMERAS, cameraBase, cameraWindow } from '../../src/cameras.js';
import { camEventAt, camProject } from '../../src/camera.js';
import { ISO_LAND } from '../../src/ui/camIso.js';
import { WALK_ROUTES, CAM01_WORKER_ROUTE, walkerAt, isoOnCanvas, isoDesign, polyLen } from '../../src/ui/camWalk.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const QA_DIR = resolve(ROOT, '.qa');
const PORT = Number(process.env.QA_PORT || 5233);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9433);
const BASE = `http://127.0.0.1:${PORT}/`;
const QUERY = '?incident=0&title=0&tutorial=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 460)}` : ''}`);
}
if (!existsSync(QA_DIR)) mkdirSync(QA_DIR, { recursive: true });

// ── A. pure checks ──────────────────────────────────────────────────────────
const src = readFileSync(resolve(ROOT, 'src/ui/charts.js'), 'utf8');
const iso = readFileSync(resolve(ROOT, 'src/ui/camIso.js'), 'utf8');
const walk = readFileSync(resolve(ROOT, 'src/ui/camWalk.js'), 'utf8');
const areaM2 = 2 * Math.SQRT2 * ISO_LAND.R * ISO_LAND.R * ISO_LAND.mPerUnit * ISO_LAND.mPerUnit;
check('A1. land = regular octagon of 3 rai: 8 sides, 4,800 m² (1 unit = 4.38 m), lawn + fence + road on the 8 faces',
  ISO_LAND.sides === 8 && ISO_LAND.rai === 3 && Math.abs(areaM2 - 4800) < 1 && Math.abs(ISO_LAND.apothem / ISO_LAND.R - Math.cos(Math.PI / 8)) < 1e-9 &&
  /const A = octScreen\(LAND\.R\)/.test(iso) && /const pts = octScreen\(LAND\.roadR\);/.test(iso) && /for \(let k = 0; k < 8; k\+\+\) \{[\s\S]{0,220}addFenceRun\(a\[0\]/.test(iso),
  { areaM2: +areaM2.toFixed(1), mPerUnit: +ISO_LAND.mPerUnit.toFixed(3), widthAcrossFlatsM: +(2 * ISO_LAND.apothem * ISO_LAND.mPerUnit).toFixed(1) });
check('A2. eight-direction camp: 8 lanes from the house ring to the 8 faces, entry lane from the south-face gate, two rice paddies flank it',
  /const LANE_DIRS = \[0, 90, 135, 180, 225, 270, 315\]/.test(iso) && /const ENTRY_LANE = \[\[14\.33, 14\.23\], \[13\.64, 13\.54\]/.test(iso) &&
  /const PADDIES = \[/.test(iso) && (iso.match(/\{ s0: 5\.6, s1: 8\.2, d0: /g) || []).length === 2 && /function drawPaddy\(p\)/.test(iso) && /const \[gx, gy\] = gateWorld\(\);/.test(iso));
check('A3. solar panels only on the farmhouse roof: no ground array (drawSolarArray / solarPanel removed), roof array kept',
  !/drawSolarArray|solarPanel\(|add\(11\.95/.test(iso) && /roof-top solar array: 3 cols × 2 rows/.test(iso) && /roof solar array/.test(iso));
check('A4. charts.js paints the shared octagon master and exposes the land badge (dataset.camLand), walkers use camWalk routes',
  /canvas\.dataset\.camLand = '3rai-octagon-8dir'/.test(src) && /import \{ WALK_ROUTES, CAM01_WORKER_ROUTE, walkerAt, isoOnCanvas \} from '\.\/camWalk\.js';/.test(src) &&
  /const sp = walkerAt\(pts, \{ t: rm \? 0 : tt, ph: wl\.ph, v: stridePx \* wl\.cad, pause: wl\.pause \}\);/.test(src) && /export function walkerAt\(pts, opt = \{\}\)/.test(walk));
{
  // walker math: starts at the route start, eases in, stands at the far end, turns, walks back, distance monotonic
  const pts = [[100, 200], [300, 200]];
  const v = 40, pause = 0.45, L = polyLen(pts), T = L / v;
  const at = (t) => walkerAt(pts, { t, v, pause });
  const spEnd = (at(0.05).x - at(0).x) / 0.05, spMid = (at(T / 2 + 0.05).x - at(T / 2 - 0.05).x) / 0.1;
  const stand = at(T + pause * 0.5), still = at(T + pause - 0.02), back = at(T + pause + T / 2);
  check('A5. natural walk math (camWalk.walkerAt): ease in/out speed, stand still at the end, turn and walk back',
    spMid > v * 1.3 && spEnd < v * 0.5 && stand.idle && Math.abs(stand.x - 300) < 1e-6 && Math.abs(still.x - stand.x) < 1e-9 && !back.idle && Math.abs(back.x - 200) < 1e-6 && back.facing === -1,
    { speedMid: +spMid.toFixed(1), speedEnd: +spEnd.toFixed(1), L: +L.toFixed(0), T: +T.toFixed(2) });
  const zonesOk = CAMERAS.every((c) => Array.isArray(WALK_ROUTES[c.zone]) && WALK_ROUTES[c.zone].length >= 1) && CAM01_WORKER_ROUTE.length === 2;
  const horiz = Object.entries(WALK_ROUTES).every(([z, r]) => (z === 'road' ? r : [r]).every((rt) => { const a = isoDesign(rt[0][0], rt[0][1]), b = isoDesign(rt[rt.length - 1][0], rt[rt.length - 1][1]); return Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]); }));
  check('A6. every camera zone has a real land route (bunds / yard / garden path / coop rail / tower yard / entry bunds / roadside); all run across the screen', zonesOk && horiz,
    Object.fromEntries(Object.entries(WALK_ROUTES).map(([z, r]) => [z, (z === 'road' ? r : [r]).map((rt) => { const a = isoDesign(rt[0][0], rt[0][1]), b = isoDesign(rt[rt.length - 1][0], rt[rt.length - 1][1]); return [Math.round(a[0]), Math.round(a[1]), Math.round(b[0]), Math.round(b[1])]; })])));
}
const place = (wx, wy) => ({ fx: (720 + (wx - wy) * 45) / 1440, fy: (205 + (wx + wy) * 22.5) / 900 });
const PLACES = {
  'CAM-01': place(7.5, 6.8), 'CAM-02': place(4.2, 11.35), 'CAM-03': place(12.2, 6.6), 'CAM-04': place(6.9, 4.9),
  'CAM-05': place(11.3, 12.6), 'CAM-06': place(11.6, 11.5), 'CAM-07': place(7.9, 9.4), 'CAM-08': place(13.64, 13.54),
};
const hit = CAMERAS.map((c) => {
  const w = cameraWindow(c);
  const p = PLACES[c.id];
  return { cam: c.id, zone: c.zone, zoom: c.zoom, inside: p.fx >= w.x && p.fx <= w.x + w.w && p.fy >= w.y && p.fy <= w.y + w.h };
});
check('A7. cameras stand by the house (CAM-01/02/03/04/07), the rice field (CAM-05) and the entry lane / gate (CAM-06/08): each window contains its place',
  hit.every((h) => h.inside) && CAMERAS[0].zoom === 1 && Math.abs(cameraBase('CAM-01').panX) < 1e-9 && Math.abs(cameraBase('CAM-01').panY) < 1e-9, hit);

// ── B/C/D. live browser run ─────────────────────────────────────────────────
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
  b = await launch({ port: CDP_PORT, profile: 'profile-p4h' });
  await b.viewport(1440, 900, 1);
  // headless Edge reports prefers-reduced-motion: reduce on this machine → emulate normal motion so the
  // walkers, the clock-driven sky and the frame loop run exactly as they do for a normal player
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.goto(BASE + QUERY);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot');
  await sleep(400);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] [data-b="cctv"]')`, 8000, 'cctv');
  await sleep(700);

  // freeze the clock at a quiet daylight minute with no scheduled camera event
  await b.goto(BASE + 'manifest.webmanifest');
  const seed = await b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem('sovereign-origin-os.save.v1') || 'null'); return s && s.meta ? Number(s.meta.worldSeed) || 0 : 0; } catch { return 0; } })()`);
  let quiet = -1;
  for (let d = 1; d <= 3 && quiet < 0; d++) {
    for (let m = 9 * 60; m <= 15 * 60; m += 4) {
      const c = (d - 1) * 1440 + m;
      if (!camEventAt(seed, c)) { quiet = c; break; }
    }
  }
  if (quiet < 0) throw new Error('no quiet daylight minute found for seed ' + seed);
  const staged = await b.eval(`(() => { try { const k = 'sovereign-origin-os.save.v1'; const s = JSON.parse(localStorage.getItem(k) || 'null'); if (!s) return 'no-save'; s.clockMin = ${quiet}; s.settings = s.settings || {}; s.settings.speed = 0; s.crisis = s.crisis || {}; s.crisis.active = null; localStorage.setItem(k, JSON.stringify(s)); return true; } catch { return 'err'; } })()`);
  await b.goto(BASE + QUERY);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot (staged)');
  await sleep(400);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] [data-b="cctv"]')`, 8000, 'cctv (staged)');
  await sleep(700);
  check('clock staged at a quiet daylight minute (speed 0, no event)', staged === true && quiet >= 0, { seed, quietMin: quiet });
  const artReady = await b.waitFor(`document.querySelector('[data-b="cctv"]')?.dataset.camHouse === 'art'`, 10000, 'house art').catch(() => false);
  check('P4I golden house: the painted 3D house sprite (assets/art/house.png, owner-approved) is loaded and drawn on the shared isometric master (dataset.camHouse "art")', artReady === true, { artReady });

  const SNAP = `(() => {
    const cv = document.querySelector('[data-b="cctv"]');
    if (!cv) return null;
    const r = cv.getBoundingClientRect();
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let sum = 0, drawn = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; if (d[i + 3] > 0) drawn++; }
    return {
      cam: cv.dataset.camId, zone: cv.dataset.camZone, bz: Number(cv.dataset.camBaseZoom || 0), mode: cv.dataset.camMode,
      scene: cv.dataset.camScene || '', land: cv.dataset.camLand || '', house: cv.dataset.camHouse || '', event: cv.dataset.camEvent || '', cache: cv.dataset.camCache, reduced: cv.dataset.camReduced || '',
      ms: Number(cv.dataset.camMsAvg || 0), sum, drawn, w: Math.round(r.width), h: Math.round(r.height),
      camZoom: Number(cv.dataset.camZoom || 1), camPan: Number(cv.dataset.camPan || 0), camRoll: Number(cv.dataset.camRoll || 0),
      doc: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, cw: document.documentElement.clientWidth, ch: document.documentElement.clientHeight },
    };
  })()`;
  const snap = () => b.eval(SNAP);
  const pickCam = async (id) => {
    await b.click(`.cam-pick-btn[data-cam="${id}"]`);
    await sleep(500);
    let s = await snap();
    for (let i = 0; i < 20 && (!s || s.cache !== 'hit'); i++) { await sleep(150); s = await snap(); }
    await sleep(900);
    return snap();
  };
  const regionSum = (x0, y0, x1, y1) => b.eval(`(() => {
    const cv = document.querySelector('[data-b="cctv"]');
    const r = cv.getBoundingClientRect(); const dpr = cv.width / r.width;
    const sx = Math.max(0, Math.floor(${x0} * dpr)), sy = Math.max(0, Math.floor(${y0} * dpr));
    const sw = Math.max(1, Math.min(cv.width - sx, Math.ceil((${x1} - ${x0}) * dpr))), sh = Math.max(1, Math.min(cv.height - sy, Math.ceil((${y1} - ${y0}) * dpr)));
    const d = cv.getContext('2d').getImageData(sx, sy, sw, sh).data;
    let sum = 0, lit = 0;
    for (let i = 0; i < d.length; i += 4) { sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; if (d[i + 3] > 0) lit++; }
    return { sum, lit, w: sw, h: sh };
  })()`);
  // camera view of the live CCTV canvas: zoom / panX from the dataset, base panY from the camera registry
  const viewOf = (c) => ({ w: c.w, h: c.h, zoom: Number(c.camZoom) || 1, roll: Number(c.camRoll) || 0, panX: Number(c.camPan) || 0, panY: cameraBase(c.cam).panY, shx: 0, shy: 0 });
  // screen position of a route walker on the live CCTV canvas (same math as charts.js drawCctv:
  // height = h*hf/zoom, speed = stride*height*cad, position = isoOnCanvas → camera transform)
  const walkerScreen = (c, route, opt, tSec) => {
    const zoom = Number(c.camZoom) || 1;
    const hh = (c.h * opt.hf) / zoom;
    const pts = route.map(([x, y]) => isoOnCanvas(x, y, c.w, c.h));
    const sp = walkerAt(pts, { t: tSec, ph: opt.ph, v: opt.stride * hh * opt.cad, pause: opt.pause });
    const pj = camProject({ x: sp.x, y: sp.y }, viewOf(c));
    return { ...sp, px: pj.x, py: pj.y, hh };
  };
  const nowSec = () => b.eval('performance.now() / 1000');

  // ── B. all eight cameras on the 3-rai eight-direction land ──
  const seen = [];
  for (const cam of CAMERAS) {
    const s = await pickCam(cam.id);
    await b.shot(`p4h-${cam.id}`);
    const ok = s && s.cam === cam.id && s.zone === cam.zone && s.scene === 'iso' && s.land === '3rai-octagon-8dir' && s.house === 'art' && s.mode === 'DAY' && s.drawn > 500 && s.cache === 'hit' &&
      Math.abs(s.bz - cam.zoom) < 1e-3 && s.ms < 6 && s.event === '' && existsSync(resolve(QA_DIR, `p4h-${cam.id}.png`));
    seen.push({ cam: cam.id, scene: s && s.scene, land: s && s.land, house: s && s.house, zoom: s && s.bz, ms: s && +s.ms.toFixed(2), sum: s && s.sum, reduced: s && s.reduced });
    check(`${cam.id} (${cam.zone}): octagon land (land "${s && s.land}"), base zoom ${s && s.bz}, cached, avg ${s && s.ms.toFixed(2)} ms < 6 ms, screenshot .qa/p4h-${cam.id}.png`, ok, seen[seen.length - 1]);
  }
  check('B1. all eight cameras are different crops of the same 3-rai model (eight distinct frames, all on the octagon land, normal motion on)',
    new Set(seen.map((s) => s.sum)).size === CAMERAS.length && seen.every((s) => s.scene === 'iso' && s.land === '3rai-octagon-8dir' && s.house === 'art' && s.reduced === '0'), { distinct: new Set(seen.map((s) => s.sum)).size, reduced: seen.map((s) => s.reduced), houses: seen.map((s) => s.house) });

  // ── C. walking evidence: rice-field walker (CAM-05) + day worker (CAM-01) ──
  const moving = async (c, route, opt) => {
    // wait until the walker is mid-stride (fast part of the trip), then measure 0.7 s apart
    for (let i = 0; i < 16; i++) {
      const tA = await nowSec();
      const a = walkerScreen(c, route, opt, tA);
      const b2 = walkerScreen(c, route, opt, tA + 0.7);
      if (!a.idle && Math.abs(b2.px - a.px) >= 8) return { a, b: b2, tA };
      await sleep(140);
    }
    const tA = await nowSec();
    return { a: walkerScreen(c, route, opt, tA), b: walkerScreen(c, route, opt, tA + 0.7), tA };
  };
  {
    const c = await pickCam('CAM-05');
    const opt = { ph: 2.6, stride: 0.90, cad: 0.84, pause: 0.45, hf: 0.115 }; // CAM_WALKERS.beds[0]
    const mv = await moving(c, WALK_ROUTES.beds, opt);
    const xa = Math.min(mv.a.px, mv.b.px) - 30, xb = Math.max(mv.a.px, mv.b.px) + 30;
    const ya = mv.a.py - mv.a.hh * 1.35, yb = mv.a.py + 8;
    const rA = await regionSum(xa, ya, xb, yb);
    await b.shot('p4h-walk-a');
    await sleep(700);
    const rB = await regionSum(xa, ya, xb, yb);
    await b.shot('p4h-walk-b');
    check('C1. CAM-05 rice field: the farmer walks the paddy bund — walker position moves along the route and the canvas pixels in the walker band change between .qa/p4h-walk-a.png and .qa/p4h-walk-b.png',
      c.cam === 'CAM-05' && c.reduced === '0' && Math.abs(mv.b.px - mv.a.px) >= 8 && mv.b.dist > mv.a.dist && rA.sum !== rB.sum && rA.lit > 0 &&
      existsSync(resolve(QA_DIR, 'p4h-walk-a.png')) && existsSync(resolve(QA_DIR, 'p4h-walk-b.png')),
      { xA: +mv.a.px.toFixed(1), xB: +mv.b.px.toFixed(1), dx: +(mv.b.px - mv.a.px).toFixed(1), facing: [mv.a.facing, mv.b.facing], dist: [+mv.a.dist.toFixed(1), +mv.b.dist.toFixed(1)], band: { w: rA.w, h: rA.h, changed: rA.sum !== rB.sum } });
  }
  {
    const c = await pickCam('CAM-01');
    const opt = { ph: 0.4, stride: 0.86, cad: 0.86, pause: 0.45, hf: 0.115 }; // CAM-01 day worker (charts.js drawCctv)
    const mv = await moving(c, CAM01_WORKER_ROUTE, opt);
    const xa = Math.min(mv.a.px, mv.b.px) - 30, xb = Math.max(mv.a.px, mv.b.px) + 30;
    const ya = mv.a.py - mv.a.hh * 1.35, yb = mv.a.py + 8;
    const rA = await regionSum(xa, ya, xb, yb);
    await b.shot('p4h-CAM-01-walk-a');
    await sleep(700);
    const rB = await regionSum(xa, ya, xb, yb);
    await b.shot('p4h-CAM-01-walk-b');
    check('C2. CAM-01 day worker: walks the left paddy inner bund — position moves on the route and the canvas pixels in the worker band change (.qa/p4h-CAM-01-walk-a/b.png)',
      c.cam === 'CAM-01' && c.reduced === '0' && Math.abs(mv.b.px - mv.a.px) >= 8 && mv.b.dist > mv.a.dist && rA.sum !== rB.sum && rA.lit > 0 &&
      existsSync(resolve(QA_DIR, 'p4h-CAM-01-walk-a.png')) && existsSync(resolve(QA_DIR, 'p4h-CAM-01-walk-b.png')),
      { xA: +mv.a.px.toFixed(1), xB: +mv.b.px.toFixed(1), dx: +(mv.b.px - mv.a.px).toFixed(1), dist: [+mv.a.dist.toFixed(1), +mv.b.dist.toFixed(1)], band: { w: rA.w, h: rA.h, changed: rA.sum !== rB.sum } });
  }

  // ── D. layout + view-only + errors ──
  const fit = (s) => s && s.doc.sw <= s.doc.cw + 1 && s.doc.sh <= s.doc.ch + 1;
  const big = await pickCam('CAM-01');
  await b.viewport(1280, 800, 1);
  await sleep(500);
  const small = await snap();
  check('D1. 1440×900 and 1280×800: no page scroll with the 3-rai land painted on the CCTV card', fit(big) && fit(small), { big: big && big.doc, small: small && small.doc });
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
  const diffKeys = (() => { try { const A = JSON.parse(save0), B = JSON.parse(save1); return Object.keys(A).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k])); } catch { return ['parse']; } })();
  // the 10 s autosave in main.js can land between the control read and the camera click: with the clock paused it rewrites meta.savedAt only
  const metaOnlySave = diffKeys.length > 0 && diffKeys.every((k) => k === 'meta');
  check('D2. camera switching stays view-only: no camera field added, save keys unchanged, and any save change is only the running simulation (clock advanced / autosave / meta.savedAt), never the camera choice',
    save0.length > 0 && !/camId|camSel|"camera"/i.test(save1) && keysOf(save0) === keysOf(save1) && (save0 === save1 || autosave || simMoved || metaOnlySave),
    { same: save0 === save1, autosave, simMoved, metaOnlySave, clock: [clockOf(save0), clockOf(save1)], len: save1.length, diffKeys });
  const errs = (b.errors || []).filter((e) => !/favicon/.test(e));
  check('D3. no console errors / uncaught exceptions during the whole P4H run', errs.length === 0, JSON.stringify(errs).slice(0, 500));
} catch (err) {
  check('run completed without throwing', false, String(err && err.stack ? err.stack : err));
  console.error(err);
} finally {
  try { if (b && b.close) await b.close(); } catch { /* ignore */ }
  try { server.kill(); } catch { /* ignore */ }
}
const failed = results.filter((r) => !r.ok);
console.log(`\nP4H 3-rai eight-direction land + natural walking QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
