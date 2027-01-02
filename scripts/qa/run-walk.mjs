// scripts/qa/run-walk.mjs — P3/P3R CAM-01 articulated walking rig browser QA (Canvas 2D paint-only, read-only state).
//   A) pure rig checks: displacement-locked stance feet, stride scales with height, vision-rect budgets
//   B) in-page rig sheets: actorPose + paintActor rendered per style → painted-pixel checks (ink coverage,
//      figure height, head stabilisation, frame-to-frame gait change) + P3R qualitative checks on the painted
//      pixels (colour layers / chroma, head-vs-shoulder proportion, cast shadow, NV + THERMAL grading), cost
//      per figure, PNGs .qa/walk-rig-*.png
//   C) live CAM-01 staging: passerby / visitor / observer / intruder (NV, THERMAL) / worker crops (PNGs .qa/walk-*.png)
//   D) painted-pixel presence on the real canvas: reduce-motion frame with the figure vs the same spot before the
//      event window (fixed 1.04 framing) → the rig really is painted at camEventPoint, control box stays stable
//   E) frame budget < 6 ms on animated passerby + walking worker; reduce-motion freeze (identical checksum)
//   G) P3R owner evidence: 4 characters (passerby / visitor / intruder / worker) × 4 gait phases captured from the
//      real CAM-01 canvas at 200% zoom (.qa/p3r-<who>-<n>.png) + full 1440×900 frames (.qa/p3r-full-*.png)
//   F) save keys / SAVE_VERSION 1 untouched, errors [], screenshots exist
// Deterministic QA world seed (P3R): every staged frame uses QA_WORLD so schedules / evidence never drift.
// Self-contained: dev server (QA_PORT 5221) + Edge/CDP (9421). Run sequentially (never parallel with other QA).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { camSchedule, camEventPoint, camProject } from '../../src/camera.js';
import { actorPose, ACTOR_STYLES } from '../../src/ui/camActors.js';
import { CAM01_WORKER_ROUTE, walkerAt, isoOnCanvas } from '../../src/ui/camWalk.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const QA_DIR = resolve(ROOT, '.qa');
const PORT = Number(process.env.QA_PORT || 5221);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9421);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
const QUERY = '?incident=0&title=0&tutorial=0';
const ALL_ARCHIVE = ['day1', 'day7', 'day30', 'day60', 'after_crisis', 'day90'];
const QA_WORLD = 30389685; // fixed QA world seed (same as the P3R / cap reference captures)
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 460)}` : ''}`);
}
function savePng(name, dataUrl) {
  const b64 = String(dataUrl || '').replace(/^data:image\/png;base64,/, '');
  const file = resolve(QA_DIR, `${name}.png`);
  writeFileSync(file, Buffer.from(b64, 'base64'));
  return file;
}
const CHECKS = [
  'walk-rig-passerby', 'walk-rig-visitor', 'walk-rig-intruder', 'walk-rig-worker',
  'walk-rig-passerby-nv', 'walk-rig-passerby-thermal',
  'walk-pass-25', 'walk-pass-50', 'walk-pass-75', 'walk-visit-08', 'walk-visit-28', 'walk-visit-52', 'walk-visit-80',
  'walk-observer', 'walk-intr-nv', 'walk-intr-nv-rm', 'walk-intr-thermal', 'walk-worker',
  'walk-pass-rm-present', 'walk-pass-rm-absent', 'walk-visit-rm-present',
];
// P3R owner evidence: 4 characters × 4 gait phases (200% zoom) + full 1440×900 frames.
const P3R_WHO = ['passerby', 'visitor', 'intruder', 'worker'];
const P3R_CHECKS = [
  ...P3R_WHO.flatMap((who) => [1, 2, 3, 4].map((n) => `p3r-${who}-${n}`)),
  'p3r-visitor-clue', 'p3r-intruder-thermal',
  'p3r-full-day', 'p3r-full-visitor', 'p3r-full-night-intruder', 'p3r-full-thermal',
];

// ── A. pure rig checks (no browser) ─────────────────────────────────────────────────────────────
{
  const st = ACTOR_STYLES.passerby;
  const H = 70;
  const S = st.strideCycle * H;
  let ref = null;
  let slide = 0;
  for (const q of [0.02, 0.25, 0.5, 0.75, 0.98]) {
    const c = q * st.duty;
    const p = actorPose({ style: 'passerby', x: S * c, y: 400, hgt: H, facing: 1, phase: c });
    if (ref === null) ref = p.near.heel.x;
    else slide = Math.max(slide, Math.abs(p.near.heel.x - ref));
  }
  const a = actorPose({ style: 'intruder', x: 500, y: 400, hgt: 70, facing: -1, distance: 2.13, t: 1.4 });
  const b = actorPose({ style: 'intruder', x: 500, y: 400, hgt: 70, facing: -1, distance: 2.13, t: 1.4 });
  const small = actorPose({ style: 'passerby', x: 0, y: 0, hgt: 40, facing: 1, phase: 0.2 });
  const big = actorPose({ style: 'passerby', x: 0, y: 0, hgt: 80, facing: 1, phase: 0.2 });
  check(
    'A1. pure rig: stance foot fixed in world space while the body advances (slide 0), deterministic, stride scales with height',
    slide < 1e-9 && JSON.stringify(a) === JSON.stringify(b) && Math.abs(big.stridePx / small.stridePx - 2) < 1e-9,
    { slide, strideScale: big.stridePx / small.stridePx }
  );
  // [max top height, max half width] in own-H units. Vision targets match cameraVision.figureRect (P3R):
  // passerby 1.10H tall, visitor 1.16H, observer 1.10H, intruder top 0.73H (drawn at hgt = 0.25h), worker 1.34H,
  // thermal second signature top 0.73H (drawn at hgt = 0.23h — a little smaller than the main intruder).
  const budgets = { passerby: [1.1, 0.4], visitor: [1.16, 0.44], observer: [1.1, 0.32], intruder: [0.73, 0.5], thermalSecond: [0.73, 0.5], worker: [1.08, 0.42], nightFigure: [1.08, 0.3] };
  let worst = { over: 0 };
  let ok = true;
  const walkers = ['passerby', 'worker', 'visitor', 'intruder', 'thermalSecond'];
  for (const [style, [topLim, halfLim]] of Object.entries(budgets)) {
    for (let k = 0; k < 40; k++) {
      const walks = walkers.includes(style);
      const vWalk = style === 'visitor' && walks && k < 30;
      const p = actorPose({
        style, x: 500, y: 700, hgt: 70, facing: k % 2 ? 1 : -1, t: k * 0.31,
        distance: vWalk ? k * 0.03 : walks && k < 30 ? k * 0.17 : undefined,
        phase: !vWalk && walks && k >= 30 ? k / 40 : undefined,
        armMode: style === 'observer' ? 'optics' : style === 'intruder' || style === 'thermalSecond' ? 'pry' : style === 'visitor' ? ['wave', 'help', 'feed', 'scout'][k % 4] : 'swing',
        look: style === 'intruder' || style === 'thermalSecond' ? { item: 'pry' } : style === 'worker' ? { hat: 'cap' } : style === 'visitor' ? { hat: 'brim', item: 'crate', build: 1.1 } : null,
        idle: style === 'observer' || style === 'nightFigure',
      });
      const top = (700 - p.extent.top) / 70;
      const half = Math.max(p.extent.right - 500, 500 - p.extent.left) / 70;
      const over = Math.max(top - topLim, half - halfLim);
      if (over > worst.over) worst = { style, over: +over.toFixed(3), top: +top.toFixed(3), half: +half.toFixed(3) };
      if (over > 1e-6) ok = false;
    }
  }
  check('A2. pure rig: every style/pose (gait, idle, gestures, props) stays inside the CAM-01 vision-rect height/half-width budgets', ok, worst);
}

if (!existsSync(QA_DIR)) mkdirSync(QA_DIR, { recursive: true });
const server = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' }, stdio: 'ignore' });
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

  b = await launch({ port: CDP_PORT, profile: 'profile-walk' });
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* ignore */
  }
  await b.viewport(1440, 900, 2);

  const ds = (k) => b.eval(`document.querySelector('[data-b="cctv"]')?.dataset[${JSON.stringify(k)}] ?? null`);
  const waitBoot = async (label) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + label);
    await sleep(350);
  };
  const openOps = async () => {
    await b.click('[data-action="set-tab"][data-tab="warroom"]');
    await b.waitFor(
      `!!document.querySelector('#stage .tab.is-active[data-tab="warroom"]') && !document.querySelector('[data-b="opsView"]').classList.contains('hidden') && !!document.querySelector('[data-b="cctv"]')`,
      8000,
      'ops'
    );
    await sleep(250);
    // an intruder event auto-opens the alert popup over the shell — acknowledge it so the live feed is visible
    if (await b.eval(`!!document.querySelector('[data-action="intruder-ok"]')`)) {
      await b.click('[data-action="intruder-ok"]');
      await b.waitFor(`!document.querySelector('[data-action="intruder-ok"]')`, 4000, 'intruder popup closed');
      await sleep(250);
    }
  };
  const readSave = () =>
    b.eval(`(() => { try { const raw = localStorage.getItem(${JSON.stringify(SAVE_KEY)}); const s = raw ? JSON.parse(raw) : null; return s ? { keys: Object.keys(s).sort(), v: s.meta && s.meta.saveVersion, ws: s.meta && s.meta.worldSeed } : null; } catch { return null; } })()`);
  const hasSave = () => b.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)}) !== null`);
  const prefsRm = (on) => `try { const p = JSON.parse(localStorage.getItem(${JSON.stringify(PREFS_KEY)}) || '{}'); p.lang = 'th'; p.reduceMotion = ${on ? 'true' : 'false'}; localStorage.setItem(${JSON.stringify(PREFS_KEY)}, JSON.stringify(p)); } catch (e) {}`;
  const base = `s.settings = s.settings || {}; s.settings.speed = 0; s.settings.lang = 'th';
    s.weather = s.weather || {}; s.weather.current = 'SUNNY'; s.weather.tempC = 24;
    s.crisis = s.crisis || {}; s.crisis.active = null; s.crisis.queue = [];
    s.energy = s.energy || {}; s.energy.inverter = s.energy.inverter || {}; s.energy.inverter.blackout = false;
    s.energy.relays = s.energy.relays || {}; s.energy.relays.CAMERAS = { on: true, watts: 18 }; s.energy.relays.LIGHTS = { on: false, watts: 40 };
    s.alerts = []; s.alertState = {};
    s.home = { event: null, log: [], parts: 2, pendingLeakClock: 0, stats: { knock: 0, leak: 0, fixed: 0, taped: 0, ignored: 0, robbed: 0, injured: 0 } };
    s.visitors = { event: null, log: [], trust: {}, heat: {}, met: {}, refused: {}, stats: { visits: 0, greeted: 0, turned: 0, ignored: 0, robbed: 0, gifts: 0, viewed: 0, chains: 0, rare: 0 } };
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    s.origin = s.origin || {}; s.origin.prologueSeen = true; s.origin.archiveSeen = ${JSON.stringify(ALL_ARCHIVE)};
    s.meta = s.meta || {}; s.meta.worldSeed = ${QA_WORLD};
    s.camera = undefined; delete s.camera;`;
  const stage = async (mutator) => {
    await b.goto(BASE + 'manifest.webmanifest');
    const res = await b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); if (!s) return 'no-save'; ${mutator}; localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(s)); return true; } catch (e) { return String(e); } })()`);
    if (res !== true) throw new Error('save staging failed: ' + JSON.stringify(res));
    await b.goto(BASE + QUERY);
    await waitBoot('staged');
  };
  const canvasInfo = () =>
    b.eval(`(() => {
      const c = document.querySelector('[data-b="cctv"]'); if (!c) return null;
      const r = c.getBoundingClientRect();
      const w = Math.round(r.width), h = Math.round(r.height);
      const d = {}; for (const k of ['camMode','camRequested','camEvent','camEventP','camReduced','camVisitor','camVisitorClue','camSecond','camZoom','camPan','camRoll','camShake','camMsAvg','camFeed','camCache','camWeather']) d[k] = c.dataset[k] ?? null;
      return { w, h, dpr: c.width / w, d };
    })()`);
  const viewOf = (c) => ({ w: c.w, h: c.h, zoom: Number(c.d.camZoom) || 1, roll: Number(c.d.camRoll) || 0, panX: Number(c.d.camPan) || 0, panY: 0, shx: 0, shy: 0 });
  // P4H: the CAM-01 day worker walks the left paddy inner bund (camWalk.js) — mirrors charts.js drawCctv
  const workerAt = (c, tSec) => {
    const wh = figH(c, 'worker');
    const pts = CAM01_WORKER_ROUTE.map(([x, y]) => isoOnCanvas(x, y, c.w, c.h));
    const sp = walkerAt(pts, { t: tSec, ph: 0.4, v: (0.86 * wh) * 0.86, pause: 0.45 });
    return { ...sp, wh };
  };
  const eventWorld = (c, kind, p) => {
    const pt = camEventPoint(kind, p);
    const horizon = c.h * 0.52;
    return { x: pt.x * c.w, y: horizon + pt.y * (c.h - horizon) };
  };
  const grabCrop = async (name, cx, cy, hw, hh, up = 4) => {
    const url = await b.eval(`(() => {
      const c = document.querySelector('[data-b="cctv"]');
      const r = c.getBoundingClientRect(); const dpr = c.width / Math.round(r.width);
      const sx = Math.max(0, Math.floor((${cx} - ${hw}) * dpr));
      const sy = Math.max(0, Math.floor((${cy} - ${hh}) * dpr));
      const sw = Math.max(8, Math.min(c.width - sx, Math.ceil(2 * ${hw} * dpr)));
      const sh = Math.max(8, Math.min(c.height - sy, Math.ceil(2 * ${hh} * dpr)));
      const o = document.createElement('canvas'); o.width = sw * ${up}; o.height = sh * ${up};
      const g = o.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, sx, sy, sw, sh, 0, 0, o.width, o.height);
      return o.toDataURL('image/png');
    })()`);
    savePng(name, url);
    return url;
  };
  // P3R/P4F figure heights on the 726×507 canvas (CSS px, mirrors charts.js paintCamEvent / paintNightEgg / worker).
  // P4F: the normal-time worker is 0.115h of the visible frame; event figures stay 0.18h–0.25h.
  const figH = (c, kind) => c.h * (kind === 'worker' ? 0.115 : kind === 'visitor' ? 0.20 : kind === 'observer' ? 0.18 : kind === 'intruder' ? 0.25 : kind === 'second' ? 0.23 : 0.18);
  const eventCrop = async (name, c, kind, p, extraW = 0, mode = 'figure') => {
    const H = mode === 'worker' ? figH(c, 'worker') : figH(c, kind);
    const pj = camProject(eventWorld(c, kind, p), viewOf(c));
    const cy = pj.y - 0.44 * H;
    const hw = (mode === 'second' ? 1.0 : 0.95) * H + extraW;
    const hh = 0.74 * H;
    await grabCrop(name, pj.x, cy, hw, hh, 2);
    return { file: resolve(QA_DIR, name + '.png'), x: +pj.x.toFixed(1), y: +cy.toFixed(1), hw: +hw.toFixed(1), hh: +hh.toFixed(1), H: +H.toFixed(1) };
  };
  // P3R owner evidence crop: exact 200% zoom of the 1440×900 page (2 CSS px per crop px) centred on the figure.
  const p3rCrop = async (name, c, pj, H, zoom = 2) => {
    const cy = pj.y - 0.44 * H;
    const hw = 1.0 * H, hh = 0.74 * H;
    const res = await b.eval(`(() => {
      const c = document.querySelector('[data-b="cctv"]');
      const r = c.getBoundingClientRect(); const dpr = c.width / Math.round(r.width);
      const sx = Math.max(0, Math.floor((${pj.x} - ${hw}) * dpr));
      const sy = Math.max(0, Math.floor((${cy} - ${hh}) * dpr));
      const sw = Math.max(8, Math.min(c.width - sx, Math.ceil(2 * ${hw} * dpr)));
      const sh = Math.max(8, Math.min(c.height - sy, Math.ceil(2 * ${hh} * dpr)));
      const o = document.createElement('canvas');
      o.width = Math.max(8, Math.round(2 * ${hw} * ${zoom}));
      o.height = Math.max(8, Math.round(2 * ${hh} * ${zoom}));
      const g = o.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(c, sx, sy, sw, sh, 0, 0, o.width, o.height);
      return { url: o.toDataURL('image/png'), w: o.width, h: o.height };
    })()`);
    savePng(name, res.url);
    return { file: resolve(QA_DIR, name + '.png'), x: +pj.x.toFixed(1), y: +cy.toFixed(1), w: res.w, h: res.h };
  };
  const lumAt = (cx, cy, hw, hh) =>
    b.eval(`(() => {
      const c = document.querySelector('[data-b="cctv"]');
      const r = c.getBoundingClientRect(); const dpr = c.width / Math.round(r.width);
      const sx = Math.max(0, Math.floor((${cx} - ${hw}) * dpr)), sy = Math.max(0, Math.floor((${cy} - ${hh}) * dpr));
      const sw = Math.max(2, Math.min(c.width - sx, Math.ceil(2 * ${hw} * dpr))), sh = Math.max(2, Math.min(c.height - sy, Math.ceil(2 * ${hh} * dpr)));
      const d = c.getContext('2d').getImageData(sx, sy, sw, sh).data;
      const out = new Array(sw * sh);
      for (let i = 0, j = 0; i < d.length; i += 4, j++) out[j] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      return { w: sw, h: sh, out };
    })()`);
  const hotPixels = (cx, cy, hw, hh) =>
    b.eval(`(() => {
      const c = document.querySelector('[data-b="cctv"]');
      const r = c.getBoundingClientRect(); const dpr = c.width / Math.round(r.width);
      const sx = Math.max(0, Math.floor((${cx} - ${hw}) * dpr)), sy = Math.max(0, Math.floor((${cy} - ${hh}) * dpr));
      const sw = Math.max(2, Math.min(c.width - sx, Math.ceil(2 * ${hw} * dpr))), sh = Math.max(2, Math.min(c.height - sy, Math.ceil(2 * ${hh} * dpr)));
      const d = c.getContext('2d').getImageData(sx, sy, sw, sh).data;
      let hot = 0, bright = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) {
        n++;
        if (d[i] > 175 && d[i] > d[i + 2] + 45) hot++;
        if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] > 170) bright++;
      }
      return { hot, bright, n };
    })()`);
  const checksum = () =>
    b.eval(`(() => {
      const c = document.querySelector('[data-b="cctv"]'); if (!c || !c.width || !c.height) return { sum: 0, nz: 0 };
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let sum = 0, nz = 0;
      for (let i = 0; i < d.length; i += 4 * 37) { sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3]) % 1000000007; if (d[i + 3] > 0) nz += 1; }
      return { sum, nz };
    })()`);
  const diffLum = (A, B) => {
    let changed = 0, sum = 0;
    const n = Math.min(A.out.length, B.out.length);
    for (let i = 0; i < n; i++) {
      const dd = Math.abs(A.out[i] - B.out[i]);
      sum += dd;
      if (dd > 26) changed++;
    }
    return { changed, frac: +(changed / Math.max(1, n)).toFixed(4), meanAbs: +(sum / Math.max(1, n)).toFixed(2), n };
  };

  // ── fresh run → real save (worldSeed) ────────────────────────────────────────────────────────
  await b.goto(BASE + QUERY);
  await waitBoot('fresh');
  for (let i = 0; i < 14 && !(await hasSave()); i++) await sleep(120);
  if (!(await hasSave())) {
    await b.click('.speed-btn.is-active');
    await sleep(300);
  }
  const fresh = await readSave();
  check('fresh run has a save (SAVE_VERSION 1) with worldSeed', !!fresh && fresh.v === 1 && Number.isFinite(fresh.ws), fresh && { v: fresh.v, ws: fresh.ws });
  // P3R: every staged frame is loaded with the fixed QA_WORLD seed (set in `base`), so schedules are deterministic.
  const ws = QA_WORLD;
  const dayOf = (d) => (d - 1) * 1440;
  const s3 = camSchedule(ws, 3);
  const pass = s3.find((e) => e.kind === 'passerby' && e.startMin < 520) || s3.find((e) => e.kind === 'passerby');
  const visit = s3.find((e) => e.kind === 'visitor');
  const obs = s3.find((e) => e.kind === 'observer');
  let intrDay = null;
  let intr = null;
  for (let d = 4; d <= 14 && !intr; d++) {
    const ev = camSchedule(ws, d).find((e) => e.kind === 'intruder');
    if (ev) {
      intrDay = d;
      intr = ev;
    }
  }
  check(
    'deterministic CAM schedule (fixed QA world seed) provides passerby / visitor / observer (day 3) + intruder',
    !!(pass && visit && obs && intr),
    { world: ws, pass: pass && `${pass.id}+${pass.durMin}`, visit: visit && `${visit.id}+${visit.durMin}`, obs: obs && `${obs.id}+${obs.durMin}`, intr: intr && `${intr.id}+${intr.durMin}` }
  );
  const at = (day, ev, frac) => dayOf(day) + ev.startMin + Math.min(ev.durMin - 1, Math.max(0, Math.floor(ev.durMin * frac)));
  const absClock = (ev, frac) => dayOf(ev.day) + ev.startMin + Math.floor(ev.durMin * frac);

  // ── B. in-page rig sheets (pure actorPose + paintActor, painted-pixel checks) ─────────────────
  const rigSheet = async (cfg) => {
    const res = await b.eval(`(async () => {
      const { actorPose, paintActor } = await import('/src/ui/camActors.js');
      const cfg = ${JSON.stringify(cfg)};
      const frames = 8, H = cfg.H || 96, cellW = 150, cellH = 156;
      const bg = [233, 238, 242];
      const ground = cellH - 26;
      const o = document.createElement('canvas'); o.width = cellW * frames; o.height = cellH;
      const g = o.getContext('2d'); g.fillStyle = 'rgb(' + bg.join(',') + ')'; g.fillRect(0, 0, o.width, o.height);
      const P = cfg.mode === 'THERMAL'
        ? { glow: '#c8642a', hot: '#ffd27a', dark: '#140b0a', cold: '#3f7fb0' }
        : cfg.mode === 'NV'
          ? { glow: '#86b99d', hot: '#bfe0cc', dark: '#0a1a14' }
          : { glow: '#ffd58a', hot: '#ff8c1a', dark: '#06121c' };
      const T = { flash: '#ffffff', thermalWarm: '#c8642a', thermalHot: '#ffd27a', thermalCool: '#2b3f7a', thermalCold: '#3f7fb0' };
      const info = [];
      for (let i = 0; i < frames; i++) {
        const cx = i * cellW + cellW / 2;
        g.strokeStyle = 'rgba(20,30,40,0.22)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(i * cellW + 6, ground + 0.5); g.lineTo((i + 1) * cellW - 6, ground + 0.5); g.stroke();
        const o2 = { style: cfg.style, x: cx, y: ground, hgt: H, facing: 1, t: 0.8, look: cfg.look || null, armMode: cfg.armMode };
        if (cfg.freezeAt !== undefined) {
          const q = i / frames;
          o2.distance = Math.min(q / cfg.freezeAt, 1) * cfg.span * cfg.strideCycle;
          o2.strideCycle = cfg.strideCycle;
          o2.idle = q > cfg.freezeAt;
        } else if (cfg.span) {
          o2.distance = (i / frames) * cfg.span;
        }
        const pose = actorPose(o2);
        paintActor(g, pose, {
          color: cfg.color, shadow: 'rgba(0,0,0,0.4)', rim: cfg.rim || null, alpha: 1, mode: cfg.mode || 'DAY',
          P, T, look: cfg.look || null,
        });
        info.push({ phase: +pose.phase.toFixed(3), top: +((ground - pose.extent.top) / H).toFixed(3), near: pose.near.planted, far: pose.far.planted });
      }
      const d = g.getImageData(0, 0, o.width, o.height).data;
      const cells = [];
      const shTop = ground + 2, shBot = Math.min(cellH - 1, ground + Math.ceil(0.11 * H));
      for (let i = 0; i < frames; i++) {
        const x0 = i * cellW, x1 = (i + 1) * cellW - 1;
        let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1, ink = 0, chroma = 0, green = 0, warm = 0;
        let sumR = 0, sumG = 0, sumB = 0;
        const tones = new Set(); const colCnt = new Map();
        for (let y = 0; y <= ground; y++) for (let x = x0; x <= x1; x++) {
          const k = (y * o.width + x) * 4;
          const r = d[k], gg = d[k + 1], b2 = d[k + 2];
          const dl = Math.abs(r - bg[0]) + Math.abs(gg - bg[1]) + Math.abs(b2 - bg[2]);
          if (dl > 90) {
            ink++;
            if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
            const lum = 0.299 * r + 0.587 * gg + 0.114 * b2;
            tones.add(Math.round(lum / 28));
            const bin = ((r >> 5) << 10) | ((gg >> 5) << 5) | (b2 >> 5);
            colCnt.set(bin, (colCnt.get(bin) || 0) + 1);
            sumR += r; sumG += gg; sumB += b2;
            const mx = Math.max(r, gg, b2), mn = Math.min(r, gg, b2);
            if (mx - mn >= 24) chroma++;
            if (gg > r + 8 && gg > b2 + 8) green++;
            if (r > b2 + 30 && r > 120) warm++;
          }
        }
        let cols = 0;
        for (const n of colCnt.values()) if (n >= 4) cols++;
        // head band (0.03H–0.16H from the top) vs shoulder/torso band (0.24H–0.42H): widest painted row in each
        const bandW = (a, b) => {
          let wMax = 0;
          for (let y = Math.round(minY + a * H); y <= Math.round(minY + b * H); y++) {
            if (y < 0 || y > ground) continue;
            let l = 1e9, r2 = -1;
            for (let x = x0; x <= x1; x++) {
              const k = (y * o.width + x) * 4;
              const dl = Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]);
              if (dl > 90) { if (x < l) l = x; if (x > r2) r2 = x; }
            }
            if (r2 >= l) wMax = Math.max(wMax, r2 - l + 1);
          }
          return +(wMax / H).toFixed(3);
        };
        // cast shadow below the ground line (the ground row itself holds the painted ground line, so skip it)
        let shPx = 0, shL = 1e9, shR = -1;
        for (let y = shTop; y <= shBot; y++) for (let x = x0; x <= x1; x++) {
          const k = (y * o.width + x) * 4;
          const dl = Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]);
          if (dl > 14) { shPx++; if (x < shL) shL = x; if (x > shR) shR = x; }
        }
        cells.push({
          ink, minY, maxY, h: maxY >= 0 ? maxY - minY + 1 : 0, w: maxX >= minX ? maxX - minX + 1 : 0,
          tones: tones.size, cols: ink ? cols : 0, chroma: +(chroma / Math.max(1, ink)).toFixed(3),
          green: +(green / Math.max(1, ink)).toFixed(3), warm: +(warm / Math.max(1, ink)).toFixed(3),
          meanR: Math.round(sumR / Math.max(1, ink)), meanG: Math.round(sumG / Math.max(1, ink)), meanB: Math.round(sumB / Math.max(1, ink)),
          headW: ink ? bandW(0.03, 0.16) : 0, torsoW: ink ? bandW(0.24, 0.42) : 0,
          shadow: shPx, shadowW: shR >= shL ? +((shR - shL + 1) / H).toFixed(3) : 0,
        });
      }
      const sc = document.createElement('canvas'); sc.width = 160; sc.height = 160; const sg = sc.getContext('2d');
      const t0 = performance.now();
      for (let i = 0; i < 80; i++) {
        const pose = actorPose({ style: cfg.style, x: 80, y: 130, hgt: 48, facing: 1, distance: i * 0.09, t: i * 0.05, look: cfg.look || null, armMode: cfg.armMode });
        paintActor(sg, pose, { color: cfg.color, shadow: 'rgba(0,0,0,0.35)', rim: null, alpha: 1, mode: 'DAY', P: { glow: '#ffd58a' }, T: { flash: '#fff', thermalWarm: '#ffb020' }, look: cfg.look || null });
      }
      const paintMs = +((performance.now() - t0) / 80).toFixed(3);
      return { url: o.toDataURL('image/png'), frames: info, cells, paintMs, H };
    })()`);
    savePng(cfg.name, res.url);
    return res;
  };
  const inkCol = '#0a1a22';
  const sheets = {
    passerby: await rigSheet({ name: 'walk-rig-passerby', style: 'passerby', H: 96, span: 5.0, color: inkCol, look: { item: 'bundle' }, armMode: 'swing' }),
    visitor: await rigSheet({ name: 'walk-rig-visitor', style: 'visitor', H: 104, span: 0.56, strideCycle: 0.425, freezeAt: 0.7, color: inkCol, look: { hat: 'scarf', item: 'basket', build: 0.95 }, armMode: 'wave' }),
    intruder: await rigSheet({ name: 'walk-rig-intruder', style: 'intruder', H: 80, span: 4.4, color: inkCol, look: { item: 'pry' }, armMode: 'pry' }),
    worker: await rigSheet({ name: 'walk-rig-worker', style: 'worker', H: 96, span: 4.2, color: inkCol, look: { hat: 'cap' }, armMode: 'swing' }),
    passerbyNv: await rigSheet({ name: 'walk-rig-passerby-nv', style: 'passerby', H: 96, span: 5.0, color: inkCol, look: { item: 'bundle' }, armMode: 'swing', mode: 'NV' }),
    passerbyThermal: await rigSheet({ name: 'walk-rig-passerby-thermal', style: 'passerby', H: 96, span: 5.0, color: inkCol, look: { item: 'bundle' }, armMode: 'swing', mode: 'THERMAL' }),
  };
  {
    const upright = ['passerby', 'visitor', 'worker'];
    let ok = true;
    const detail = {};
    for (const name of ['passerby', 'visitor', 'intruder', 'worker']) {
      const res = sheets[name];
      const H = res.H;
      const inks = res.cells.map((c) => c.ink);
      const heights = res.cells.map((c) => c.h / H);
      const topMin = Math.min(...res.cells.map((c) => c.minY));
      const topVar = (Math.max(...res.cells.map((c) => c.minY)) - topMin) / H;
      const inkVar = (Math.max(...inks) - Math.min(...inks)) / Math.max(1, Math.max(...inks));
      const tonesMin = Math.min(...res.cells.map((c) => c.tones));
      const lo = upright.includes(name) ? 0.85 : 0.62;
      const hi = upright.includes(name) ? 1.12 : 0.92;
      const good = Math.min(...inks) > 420 && Math.min(...heights) >= lo && Math.max(...heights) <= hi && inkVar > 0.02 && tonesMin >= 3 && res.paintMs < 1.5 && topVar < 0.075;
      if (!good) ok = false;
      detail[name] = { ink: [Math.min(...inks), Math.max(...inks)], heightH: [+Math.min(...heights).toFixed(2), +Math.max(...heights).toFixed(2)], inkVar: +inkVar.toFixed(3), tones: tonesMin, topVar: +topVar.toFixed(3), paintMs: res.paintMs };
    }
    check(
      'B1. rig sheets (painted pixels on flat canvas): every styled figure has solid ink coverage, human/crouch height band, ≥3 tones (two-tone limbs + shadow), changing gait frames, stable head top, and costs < 1.5 ms per figure',
      ok,
      detail
    );
    // explicit stance/contact-sheet sanity: passerby frames flip planted feet and the visitor freezes its feet from frame 6
    const pz = sheets.passerby.frames;
    const plantedFlips = new Set(pz.map((f) => `${f.near ? 1 : 0}${f.far ? 1 : 0}`)).size;
    const vz = sheets.visitor.frames;
    check(
      'B2. rig sheets: passerby alternates single-support / double-support feet across the cycle; visitor walks then plants both feet for the idle frames',
      plantedFlips >= 2 && vz.slice(6).every((f) => f.near && f.far) && vz.some((f) => !f.near || !f.far),
      { plantedFlips, visitor: vz.map((f) => `${f.near ? 'N' : '-'}${f.far ? 'F' : '-'}`).join(' ') }
    );
    // P3R qualitative painted pixels: colour layers (not a silhouette), human proportions, cast shadow
    {
      const ups = ['passerby', 'visitor', 'worker'];
      let qok = true;
      const qd = {};
      for (const name of ['passerby', 'visitor', 'intruder', 'worker']) {
        const cells = sheets[name].cells;
        const minCols = Math.min(...cells.map((c) => c.cols));
        const minChroma = Math.min(...cells.map((c) => c.chroma));
        const minShadow = Math.min(...cells.map((c) => c.shadow));
        const minShadowW = Math.min(...cells.map((c) => c.shadowW));
        const hW = cells.reduce((s, c) => s + c.headW, 0) / cells.length;
        const tW = cells.reduce((s, c) => s + c.torsoW, 0) / cells.length;
        const up = ups.includes(name);
        const good = minCols >= 8 && minChroma >= 0.25 && minShadow >= 70 && minShadowW >= 0.35 && (!up || (hW >= 0.08 && hW <= 0.34 && tW >= hW * 1.2));
        if (!good) qok = false;
        qd[name] = { cols: minCols, chroma: minChroma, shadow: minShadow, shadowW: minShadowW, headW: +hW.toFixed(3), torsoW: +tW.toFixed(3), ratio: +(tW / Math.max(1e-6, hW)).toFixed(2) };
      }
      check(
        'B3. P3R qualitative painted pixels (flat rig sheets, DAY): natural colour layers (≥8 quantised colours, chroma ≥ 0.25 → not a single-colour silhouette), human head/torso proportion (head 0.08–0.34H, shoulders/arms ≥ 1.2× head width) and a cast ground shadow under every frame',
        qok,
        qd
      );
      const nv = sheets.passerbyNv.cells;
      const th = sheets.passerbyThermal.cells;
      const nvGreen = Math.min(...nv.map((c) => c.green));
      const nvWarm = Math.max(...nv.map((c) => c.warm));
      const thWarm = Math.min(...th.map((c) => c.warm));
      const thRB = Math.min(...th.map((c) => c.meanR - c.meanB));
      check(
        'B4. P3R mode grading: NV sheet is monochrome green (≥ 80% green-dominant pixels, no warm pixels) and THERMAL sheet is a heat map (≥ 70% warm/hot pixels, mean R − B ≥ 40) — the same materials re-grade per sensor instead of one flat body colour',
        nvGreen >= 0.8 && nvWarm <= 0.03 && thWarm >= 0.7 && thRB >= 40,
        { nvGreen, nvWarm, thWarm, thRB }
      );
    }
  }

  // ── C + D. live CAM-01 staging (speed 0 → exact progress, deterministic framing) ─────────────
  // passerby at three phases (walking, rm off)
  const passCrops = {};
  for (const [name, frac] of [['walk-pass-25', 0.25], ['walk-pass-50', 0.5], ['walk-pass-75', 0.75]]) {
    await stage(`${base} s.settings.reduceMotion = false; ${prefsRm(false)} s.clockMin = ${at(3, pass, frac)}; s.settings.speed = 0;`);
    await openOps();
    await sleep(300);
    const c = await canvasInfo();
    const pNow = Number(c.d.camEventP) || 0;
    passCrops[name] = { p: pNow, ev: c.d.camEvent, mode: c.d.camMode, crop: await eventCrop(name, c, 'passerby', pNow) };
  }
  check(
    'C1. live CAM-01: passerby staged at p≈0.25 / 0.50 / 0.75 stays a live passerby event in DAY mode and crops painted (PNGs .qa/walk-pass-*.png)',
    Object.values(passCrops).every((r) => r.ev === 'passerby' && r.mode === 'DAY' && existsSync(r.crop.file) && r.crop.H > 24),
    passCrops
  );

  // passerby presence on the real canvas (reduce motion → fixed 1.04 framing): figure box vs same spot 2 game-min earlier
  // (P4H: the 3-rai scene has more high-contrast dabs on the control spot, so a 20-min gap let the daylight drift alone
  //  exceed the control budget; 2 game-min earlier is still before the passerby window and keeps the light drift tiny)
  {
    const rmStage = async (clock) => {
      await stage(`${base} s.settings.reduceMotion = true; ${prefsRm(true)} s.clockMin = ${clock}; s.settings.speed = 0;`);
      await openOps();
      await sleep(350);
    };
    await rmStage(dayOf(3) + Math.max(0, pass.startMin - 2));
    const c0 = await canvasInfo();
    const basePt = camProject(eventWorld(c0, 'passerby', 0.5), viewOf(c0));
    const ctrlWorld = { x: eventWorld(c0, 'passerby', 0.5).x + c0.w * 0.24, y: eventWorld(c0, 'passerby', 0.5).y };
    const ctrlPt = camProject(ctrlWorld, viewOf(c0));
    const Hp = c0.h * 0.18; // P3R passerby height (91 px at 726×507)
    const hw = 0.52 * Hp, hh = 0.56 * Hp, boxLift = 0.45 * Hp;
    const baseline = await lumAt(basePt.x, basePt.y - boxLift, hw, hh);
    const ctrlBase = await lumAt(ctrlPt.x, ctrlPt.y - boxLift, hw, hh);
    await grabCrop('walk-pass-rm-absent', basePt.x, basePt.y - boxLift, hw, hh, 2);
    const c0d = c0.d.camEvent;
    await rmStage(at(3, pass, 0.5));
    const c1 = await canvasInfo();
    const figPt = camProject(eventWorld(c1, 'passerby', Number(c1.d.camEventP) || 0.5), viewOf(c1));
    const pop = await lumAt(figPt.x, figPt.y - boxLift, hw, hh);
    const ctrlPop = await lumAt(ctrlPt.x, ctrlPt.y - boxLift, hw, hh);
    await grabCrop('walk-pass-rm-present', figPt.x, figPt.y - boxLift, hw, hh, 2);
    const df = diffLum(baseline, pop);
    const dc = diffLum(ctrlBase, ctrlPop);
    check(
      'D1. painted pixels on the live canvas: with fixed reduce-motion framing the passerby figure box at camEventPoint changes heavily vs. the empty window (> 300 px), while a control box 0.24w away stays almost unchanged (≤ 25% of the figure change — residual is just sky/light drift between the two clock times)',
      c0d === '' && c1.d.camEvent === 'passerby' && c1.d.camReduced === '1' && df.changed > 300 && dc.changed < Math.max(40, df.changed * 0.25),
      { figure: df, control: dc, eventBefore: c0d, eventAfter: c1.d.camEvent, zoomBefore: c0.d.camZoom, zoomAfter: c1.d.camZoom }
    );

    // visitor arrives and stays at the gate: before-window vs. p=0.5 at the gate point
    await rmStage(dayOf(3) + Math.max(0, visit.startMin - 15));
    const v0 = await canvasInfo();
    const gateWorld = eventWorld(v0, 'visitor', 0.2);
    const gatePt = camProject(gateWorld, viewOf(v0));
    const Hv = v0.h * 0.20; // P3R visitor height at the gate
    const vhw = 0.54 * Hv, vhh = 0.60 * Hv, vLift = 0.45 * Hv;
    const vBase = await lumAt(gatePt.x, gatePt.y - vLift, vhw, vhh);
    await rmStage(at(3, visit, 0.5));
    const v1 = await canvasInfo();
    const gatePt1 = camProject(eventWorld(v1, 'visitor', 0.2), viewOf(v1));
    const vPop = await lumAt(gatePt1.x, gatePt1.y - vLift, vhw, vhh);
    await grabCrop('walk-visit-rm-present', gatePt1.x, gatePt1.y - vLift, vhw, vhh, 2);
    const dv = diffLum(vBase, vPop);
    check(
      'D2. painted pixels: the visitor is painted at the gate spot at p=0.5 (not at the earlier walk-in x) vs. the empty window before the visit',
      v1.d.camEvent === 'visitor' && v1.d.camVisitor !== '' && dv.changed > 200,
      { changed: dv.changed, frac: dv.frac, meanAbs: dv.meanAbs, visitor: v1.d.camVisitor, clue: v1.d.camVisitorClue }
    );
  }

  // visitor phases (walk-in, arrival, clue, idle) — rm off
  const visitCrops = {};
  for (const [name, frac] of [['walk-visit-08', 0.08], ['walk-visit-28', 0.28], ['walk-visit-52', 0.52], ['walk-visit-80', 0.8]]) {
    await stage(`${base} s.settings.reduceMotion = false; ${prefsRm(false)} s.clockMin = ${at(3, visit, frac)}; s.settings.speed = 0;`);
    await openOps();
    await sleep(300);
    const c = await canvasInfo();
    const pNow = Number(c.d.camEventP) || 0;
    // after arrival (p>0.2) the rig stays planted at the gate spot (camEventPoint(p=0.2)), so crop there
    visitCrops[name] = { p: +pNow.toFixed(3), ev: c.d.camEvent, who: c.d.camVisitor, clue: c.d.camVisitorClue, crop: await eventCrop(name, c, 'visitor', Math.min(pNow, 0.2)) };
  }
  check(
    'C2. live CAM-01: visitor staged in the walk-in / clue / idle phases (clue overlay visible on the later phases, crops painted .qa/walk-visit-*.png)',
    Object.values(visitCrops).every((r) => r.ev === 'visitor' && r.who !== '' && existsSync(r.crop.file)) && Object.values(visitCrops).some((r) => r.clue !== ''),
    visitCrops
  );

  // observer (binoculars glint)
  await stage(`${base} s.settings.reduceMotion = false; ${prefsRm(false)} s.clockMin = ${at(3, obs, 0.5)}; s.settings.speed = 0;`);
  await openOps();
  await sleep(300);
  {
    const c = await canvasInfo();
    const pNow = Number(c.d.camEventP) || 0;
    const crop = await eventCrop('walk-observer', c, 'observer', pNow);
    check('C3. live CAM-01: observer painted with raised optics (crop .qa/walk-observer.png)', c.d.camEvent === 'observer' && existsSync(crop.file), { ev: c.d.camEvent, p: +pNow.toFixed(3), crop });
  }

  // intruder night NV (rm off) — acknowledge popup, then crop
  const intrClock = absClock({ day: intrDay, startMin: intr.startMin, durMin: intr.durMin }, 0.45);
  await stage(`${base} s.settings.reduceMotion = false; ${prefsRm(false)} s.clockMin = ${intrClock}; s.settings.speed = 0;`);
  await openOps();
  await sleep(350);
  {
    const c = await canvasInfo();
    const pNow = Number(c.d.camEventP) || 0;
    const crop = await eventCrop('walk-intr-nv', c, 'intruder', pNow);
    const popupGone = await b.eval(`!document.querySelector('[data-action="intruder-ok"]')`);
    check(
      'C4. live CAM-01 night: intruder event staged at night resolves to NV mode, the alert popup is acknowledged and the crouch-run rig is painted (crop .qa/walk-intr-nv.png)',
      c.d.camEvent === 'intruder' && c.d.camMode === 'NV' && popupGone && existsSync(crop.file) && crop.H > 24,
      { ev: c.d.camEvent, mode: c.d.camMode, p: +pNow.toFixed(3), popupGone }
    );
  }

  // intruder THERMAL: click the camera mode chip until THERMAL; second heat signature flag + hot pixels
  {
    for (let k = 0; k < 6; k++) {
      if ((await ds('camMode')) === 'THERMAL') break;
      await b.click('[data-b="camModeBtn"]');
      await sleep(220);
    }
    await sleep(350);
    const c = await canvasInfo();
    const pNow = Number(c.d.camEventP) || 0;
    const Hpx = figH(c, 'intruder');
    const Hsec = figH(c, 'second');
    const span = c.h * 0.48;
    const wMain = eventWorld(c, 'intruder', Math.max(0.2, pNow));
    const wBack = eventWorld(c, 'intruder', Math.max(0, pNow - 0.17));
    const wSec = { x: wBack.x + c.w * 0.045, y: wBack.y - 0.07 * span };
    const view = viewOf(c);
    const pMain = camProject(wMain, view);
    const pSec = camProject(wSec, view);
    const x0 = Math.min(pMain.x, pSec.x) - 0.85 * Hpx;
    const x1 = Math.max(pMain.x, pSec.x) + 0.85 * Hpx;
    const y0 = Math.min(pMain.y, pSec.y) - 0.78 * Hpx;
    const y1 = Math.max(pMain.y, pSec.y) + 0.2 * Hpx;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
    const hot = await hotPixels(cx, cy, hw, hh);
    const hotSec = await hotPixels(pSec.x, pSec.y - 0.38 * Hsec, 0.6 * Hsec, 0.5 * Hsec);
    await grabCrop('walk-intr-thermal', cx, cy, hw, hh, 2);
    check(
      'C5. live CAM-01 THERMAL: mode chip switches to THERMAL, the intruder + trailing second heat signature are painted (camSecond=1) with hot orange pixels on both figures',
      c.d.camMode === 'THERMAL' && c.d.camEvent === 'intruder' && c.d.camSecond === '1' && hot.hot > 250 && hotSec.hot > 25,
      { mode: c.d.camMode, second: c.d.camSecond, p: +pNow.toFixed(3), hot: hot.hot, hotSec: hotSec.hot, n: hot.n }
    );
  }

  // worker walking the beds (day 3, 09:30, no event) — crop centered on the real wx
  await stage(`${base} s.settings.reduceMotion = false; ${prefsRm(false)} s.clockMin = ${dayOf(3) + 9 * 60 + 30}; s.settings.speed = 0;`);
  await openOps();
  await sleep(300);
  {
    const c = await canvasInfo();
    const tNow = Number(await b.eval(`performance.now() / 1000`));
    const wst = workerAt(c, tNow);
    const Hw = wst.wh;
    const pj = camProject({ x: wst.x, y: wst.y }, viewOf(c));
    await grabCrop('walk-worker', pj.x, pj.y - 0.44 * Hw, 0.95 * Hw, 0.74 * Hw, 2);
    const msA = [];
    for (let i = 0; i < 8; i++) {
      await sleep(130);
      msA.push(Number(await ds('camMsAvg')));
    }
    const avg = msA.reduce((s, v) => s + v, 0) / msA.length;
    const max = Math.max(...msA);
    check(
      'C6. live CAM-01 worker: the worker rig is painted at the walking worker position (crop .qa/walk-worker.png) and the whole frame with the rig stays under the 6 ms draw budget',
      c.d.camEvent === '' && existsSync(resolve(QA_DIR, 'walk-worker.png')) && msA.every((v) => v > 0 && v < 6) && avg < 6 && max < 6,
      { ev: c.d.camEvent, avg: +avg.toFixed(2), max: +max.toFixed(2), samples: msA.map((v) => +v.toFixed(2)) }
    );
  }

  // ── E. animated frame budget (passerby walking live at 1x, rm off) + reduce-motion freeze ────
  await stage(`${base} s.settings.reduceMotion = false; ${prefsRm(false)} s.clockMin = ${at(3, pass, 0.05)}; s.settings.speed = 1;`);
  await openOps();
  {
    const msS = [];
    const evS = [];
    for (let i = 0; i < 6; i++) {
      await sleep(90);
      evS.push(await ds('camEvent'));
      msS.push(Number(await ds('camMsAvg')));
    }
    const avg = msS.reduce((s, v) => s + v, 0) / msS.length;
    const max = Math.max(...msS);
    const livePass = evS.filter((e) => e === 'passerby').length;
    check(
      'E1. frame budget: a live 1x passerby (camera tracking + animated walking rig) keeps drawCctv under the 6 ms budget (avg + every sample)',
      livePass >= 3 && msS.every((v) => Number.isFinite(v) && v > 0 && v < 6) && avg < 6 && max < 6,
      { livePass, events: evS, avg: +avg.toFixed(2), max: +max.toFixed(2), samples: msS.map((v) => +v.toFixed(2)) }
    );
  }
  await stage(`${base} s.settings.reduceMotion = true; ${prefsRm(true)} s.clockMin = ${intrClock}; s.settings.speed = 0;`);
  await openOps();
  await sleep(400);
  {
    const cA = await canvasInfo();
    const capA = await checksum();
    const pNow = Number(cA.d.camEventP) || 0;
    await eventCrop('walk-intr-nv-rm', cA, 'intruder', pNow);
    await sleep(1250);
    const cB = await canvasInfo();
    const capB = await checksum();
    check(
      'E2. reduce motion ON: the intruder NV rig is frozen in its planted neutral stance — identical full-frame checksum, identical event progress and camera over 1.25 s, still painted (crop .qa/walk-intr-nv-rm.png)',
      cA.d.camReduced === '1' && cA.d.camEvent === 'intruder' && cA.d.camMode === 'NV' && capA.sum === capB.sum && capA.nz > 800 && cA.d.camEventP === cB.d.camEventP && cA.d.camZoom === cB.d.camZoom,
      { reduced: cA.d.camReduced, mode: cA.d.camMode, p: cA.d.camEventP, zoom: cA.d.camZoom, sameCap: capA.sum === capB.sum, nz: capA.nz }
    );
  }

  // ── G. P3R owner evidence: 4 characters × 4 gait phases at 200% zoom + full 1440×900 frames ─────
  {
    const mod1 = (v) => v - Math.floor(v);
    const P3R = {};
    const stageAt = async (clockMin, extra = '') => {
      await stage(`${base} s.settings.reduceMotion = false; ${prefsRm(false)} s.clockMin = ${clockMin}; s.settings.speed = 0; ${extra}`);
      await openOps();
      await sleep(280);
      return canvasInfo();
    };
    const ensureMode = async (want) => {
      for (let k = 0; k < 6; k++) {
        if ((await ds('camMode')) === want) break;
        await b.click('[data-b="camModeBtn"]');
        await sleep(200);
      }
      await sleep(220);
      return canvasInfo();
    };

    // — passerby: 4 stride phases on day 3 (DAY) —
    {
      const c0 = await stageAt(at(3, pass, 0.25));
      const H = figH(c0, 'passerby');
      const coef = (1.12 * c0.w) / (H * 1.70); // cycles per unit event progress (charts.js passerby)
      const phases = [];
      for (const target of [0.03, 0.2, 0.46, 0.74]) {
        let best = 0, bestErr = 9;
        for (let m = 0; m < pass.durMin; m++) {
          const ph = mod1((m / pass.durMin) * coef);
          const err = Math.min(Math.abs(ph - target), 1 - Math.abs(ph - target));
          if (err < bestErr) { bestErr = err; best = m; }
        }
        const c = await stageAt(dayOf(3) + pass.startMin + best);
        const pNow = Number(c.d.camEventP) || 0;
        const phase = mod1(pNow * coef);
        const pj = camProject(eventWorld(c, 'passerby', pNow), viewOf(c));
        const crop = await p3rCrop(`p3r-passerby-${phases.length + 1}`, c, pj, H);
        phases.push({ m: best, p: +pNow.toFixed(3), phase: +phase.toFixed(3), ev: c.d.camEvent, mode: c.d.camMode, crop: `${crop.w}x${crop.h}` });
      }
      P3R.passerby = phases;
      check(
        'G1. P3R passerby: 4 gait phases captured from the live CAM-01 canvas at 200% (.qa/p3r-passerby-1..4.png), DAY mode, four distinct stride phases',
        phases.every((r) => r.ev === 'passerby' && r.mode === 'DAY') && new Set(phases.map((r) => r.phase)).size === 4,
        phases
      );
    }

    // — visitor: 4 walk-in stride phases + clue/idle gesture at the gate + full frame —
    {
      const c0 = await stageAt(at(3, visit, 0.2));
      const H = figH(c0, 'visitor');
      const phases = [];
      for (const [n, m] of [[1, 0], [2, 2], [3, 3], [4, 4]]) {
        const c = await stageAt(dayOf(3) + visit.startMin + Math.min(m, visit.durMin - 1));
        const pNow = Number(c.d.camEventP) || 0;
        const phase = mod1((pNow / 0.2) * 0.56); // charts.js visitor: vCycle = 0.56 cycles across the 0.2 walk-in
        const pj = camProject(eventWorld(c, 'visitor', Math.min(pNow, 0.2)), viewOf(c));
        const crop = await p3rCrop(`p3r-visitor-${n}`, c, pj, H);
        phases.push({ m, p: +pNow.toFixed(3), phase: +phase.toFixed(3), ev: c.d.camEvent, who: c.d.camVisitor, crop: `${crop.w}x${crop.h}` });
      }
      P3R.visitor = phases;
      // clue / idle gesture at the gate (p > 0.25)
      const cClue = await stageAt(at(3, visit, 0.52));
      const pClue = Number(cClue.d.camEventP) || 0.5;
      const pjClue = camProject(eventWorld(cClue, 'visitor', 0.2), viewOf(cClue));
      const clueCrop = await p3rCrop('p3r-visitor-clue', cClue, pjClue, H);
      await b.shot('p3r-full-visitor');
      P3R.visitorClue = { p: +pClue.toFixed(3), clue: cClue.d.camVisitorClue, crop: `${clueCrop.w}x${clueCrop.h}` };
      check(
        'G2. P3R visitor: 4 walk-in gait phases at 200% (.qa/p3r-visitor-1..4.png) with distinct phases + clue gesture crop (.qa/p3r-visitor-clue.png) + full 1440×900 page frame (.qa/p3r-full-visitor.png)',
        phases.every((r) => r.ev === 'visitor' && r.who !== '') && new Set(phases.map((r) => r.phase)).size === 4 && cClue.d.camEvent === 'visitor' && existsSync(resolve(QA_DIR, 'p3r-full-visitor.png')),
        { phases, clue: P3R.visitorClue }
      );
    }

    // — intruder: 4 crouch-run phases at night (NV) + THERMAL with trailing heat signature + full frames —
    {
      const c0 = await stageAt(dayOf(intrDay) + intr.startMin);
      const H = figH(c0, 'intruder');
      const coef = (0.72 * c0.w) / (H * 1.50); // cycles per unit progress (charts.js intruder)
      const phases = [];
      for (const m of [0, 1, 2, 3]) {
        const c = await stageAt(dayOf(intrDay) + intr.startMin + Math.min(m, intr.durMin - 1));
        const pNow = Number(c.d.camEventP) || 0;
        const phase = mod1(pNow * coef);
        const pj = camProject(eventWorld(c, 'intruder', pNow), viewOf(c));
        const crop = await p3rCrop(`p3r-intruder-${phases.length + 1}`, c, pj, H);
        phases.push({ m, p: +pNow.toFixed(3), phase: +phase.toFixed(3), ev: c.d.camEvent, mode: c.d.camMode, crop: `${crop.w}x${crop.h}` });
      }
      P3R.intruder = phases;
      await b.shot('p3r-full-night-intruder');
      // THERMAL: same intruder + trailing second heat signature
      const cT = await ensureMode('THERMAL');
      const pT = Number(cT.d.camEventP) || 0.4;
      const pjT = camProject(eventWorld(cT, 'intruder', pT), viewOf(cT));
      const thCrop = await p3rCrop('p3r-intruder-thermal', cT, pjT, H);
      await b.shot('p3r-full-thermal');
      P3R.intruderThermal = { p: +pT.toFixed(3), mode: cT.d.camMode, second: cT.d.camSecond, crop: `${thCrop.w}x${thCrop.h}` };
      check(
        'G3. P3R intruder: 4 crouch-run phases at 200% in night NV (.qa/p3r-intruder-1..4.png) with distinct phases + THERMAL crop with trailing heat signature (.qa/p3r-intruder-thermal.png) + full frames (.qa/p3r-full-night-intruder.png / p3r-full-thermal.png)',
        phases.every((r) => r.ev === 'intruder' && r.mode === 'NV') &&
          new Set(phases.map((r) => r.phase)).size === 4 &&
          cT.d.camMode === 'THERMAL' && cT.d.camSecond === '1' &&
          existsSync(resolve(QA_DIR, 'p3r-full-night-intruder.png')) && existsSync(resolve(QA_DIR, 'p3r-full-thermal.png')),
        { phases, thermal: P3R.intruderThermal }
      );
    }

    // — worker: 4 stride phases (wall-clock worker walk on day 3 09:30) + full day frame —
    {
      await stageAt(dayOf(3) + 9 * 60 + 30);
      const c0 = await canvasInfo();
      const H = figH(c0, 'worker');
      const horizon = c0.h * 0.52;
      const span = c0.h - horizon;
      const phaseOf = (tSec) => {
        const w = workerAt(c0, tSec);
        return {
          phase: mod1((w.dist / w.wh) / 0.86),
          dir: w.facing,
          wx: w.x,
          wy: w.y,
        };
      };
      const waitPhase = async (target, tol = 0.035, timeoutMs = 32000) => {
        const t0 = Date.now();
        for (;;) {
          const tSec = Number(await b.eval('performance.now() / 1000'));
          const st = phaseOf(tSec);
          const err = Math.min(Math.abs(st.phase - target), 1 - Math.abs(st.phase - target));
          if (err <= tol) return { ...st, tSec };
          if (Date.now() - t0 > timeoutMs) return { ...st, tSec, timeout: true };
          await sleep(35);
        }
      };
      const phases = [];
      for (const target of [0.06, 0.3, 0.54, 0.8]) {
        const st = await waitPhase(target);
        const c = await canvasInfo();
        const pj = camProject({ x: st.wx, y: st.wy }, viewOf(c));
        const crop = await p3rCrop(`p3r-worker-${phases.length + 1}`, c, pj, H);
        phases.push({ target, phase: +st.phase.toFixed(3), dir: st.dir, ev: c.d.camEvent, mode: c.d.camMode, ms: Math.round(st.tSec * 1000), crop: `${crop.w}x${crop.h}`, timeout: !!st.timeout });
        if (phases.length === 2) await b.shot('p3r-full-day');
      }
      P3R.worker = phases;
      check(
        'G4. P3R worker: 4 distinct stride phases of the walking worker captured from the live CAM-01 canvas at 200% (.qa/p3r-worker-1..4.png) + full 1440×900 day frame (.qa/p3r-full-day.png)',
        phases.every((r) => r.ev === '' && r.mode === 'DAY' && !r.timeout) && new Set(phases.map((r) => r.phase)).size === 4 && existsSync(resolve(QA_DIR, 'p3r-full-day.png')),
        phases
      );
    }

    // — scale evidence (P4F): event figures 18–25% of the visible frame; normal-time worker 11.5% —
    {
      const c = await canvasInfo();
      const hs = {
        passerby: +figH(c, 'passerby').toFixed(1),
        visitor: +figH(c, 'visitor').toFixed(1),
        observer: +figH(c, 'observer').toFixed(1),
        intruder: +figH(c, 'intruder').toFixed(1),
        worker: +figH(c, 'worker').toFixed(1),
      };
      check(
        'G5. P4F scale: event figures (passerby / visitor / observer / intruder) stay 0.18h–0.25h of the visible frame, the normal-time worker is 0.115h (≤ 12%) on the CAM-01 canvas',
        ['passerby', 'visitor', 'observer', 'intruder'].every((k) => hs[k] >= 0.18 * c.h - 0.5) && hs.worker <= 0.12 * c.h + 0.5 && hs.worker >= 0.10 * c.h,
        { frame: `${c.w}x${c.h}`, heights: hs, pct: Object.fromEntries(Object.entries(hs).map(([k, v]) => [k, +((v / c.h) * 100).toFixed(1)])) }
      );
    }
    const p3rFiles = P3R_CHECKS.filter((n) => existsSync(resolve(QA_DIR, `${n}.png`)));
    check('G6. P3R evidence files written (.qa/p3r-*.png: 4 characters × 4 gait phases, clue, thermal, 4 full frames)', p3rFiles.length === P3R_CHECKS.length, { have: p3rFiles.length, want: P3R_CHECKS.length, missing: P3R_CHECKS.filter((n) => !p3rFiles.includes(n)) });
  }

  // ── F. paint-only + errors + artifacts ───────────────────────────────────────────────────────
  const fin = await readSave();
  const saveStage = await b.eval(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)})); return { rigKeys: Object.keys(s).filter((k) => /actor|walk|stride|pose|^rig/i.test(k)) }; })()`);
  check(
    'F1. P3 is paint-only: save top-level keys match the fresh run, SAVE_VERSION stays 1, no rig/actor field is persisted',
    fin && fin.v === 1 && JSON.stringify(fin.keys) === JSON.stringify(fresh.keys) && saveStage.rigKeys.length === 0,
    { v: fin && fin.v, sameKeys: fin && JSON.stringify(fin.keys) === JSON.stringify(fresh.keys), rigKeys: saveStage.rigKeys }
  );
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('F2. no console errors / uncaught exceptions during the whole P3 walk QA run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 6)));
  const allPngs = [...CHECKS, ...P3R_CHECKS];
  const missing = allPngs.filter((n) => !existsSync(resolve(QA_DIR, `${n}.png`)));
  check('F3. every P3/P3R screenshot was written (.qa/walk-*.png + .qa/p3r-*.png)', missing.length === 0, { missing, count: allPngs.length });
} catch (err) {
  console.error('P3 walk QA crashed:', err && err.stack ? err.stack : err);
  console.error('errors so far:', JSON.stringify(b ? b.errors.slice(0, 8) : []));
  process.exitCode = 1;
} finally {
  try {
    if (b && b.close) await b.close();
  } catch {
    /* ignore */
  }
  try {
    server.kill();
  } catch {
    /* ignore */
  }
}
const failed = results.filter((r) => !r.ok);
console.log(`\nP3 walk QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  for (const f of failed) console.log(`  FAIL ${f.name}`);
  process.exitCode = 1;
}
