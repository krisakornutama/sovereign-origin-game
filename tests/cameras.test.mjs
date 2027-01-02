// tests/cameras.test.mjs — P4C: perimeter camera registry (pure helpers used by the CCTV painter).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMERAS, cameraById, nextCamera, cameraBase, cameraWindow, cameraCacheScale, applyCamBase } from '../src/cameras.js';
import { paintCamLife, LIFE_ZONES } from '../src/ui/camLife.js';

test('P4C/P4D registry: eight unique perimeter cameras around the homestead', () => {
  assert.equal(CAMERAS.length, 8);
  assert.deepEqual(CAMERAS.map((c) => c.id), ['CAM-01', 'CAM-02', 'CAM-03', 'CAM-04', 'CAM-05', 'CAM-06', 'CAM-07', 'CAM-08']);
  assert.equal(new Set(CAMERAS.map((c) => c.zone)).size, 8);
  assert.equal(CAMERAS[0].zoom, 1); // CAM-01 = the unchanged full front-yard view
  for (const c of CAMERAS) {
    assert.ok(c.fx > 0 && c.fx < 1 && c.fy > 0 && c.fy < 1, `${c.id} focus`);
    assert.ok(c.zoom >= 1 && c.zoom <= 3, `${c.id} zoom`);
  }
});

test('cameraById falls back to CAM-01; nextCamera walks the ring; cache scale follows the zoom', () => {
  assert.equal(cameraById('cam-03').id, 'CAM-03');
  assert.equal(cameraById('nope').id, 'CAM-01');
  assert.equal(cameraById(undefined).id, 'CAM-01');
  assert.equal(cameraById(CAMERAS[4]).id, 'CAM-05');
  assert.equal(nextCamera('CAM-01'), 'CAM-02');
  assert.equal(nextCamera('CAM-06'), 'CAM-07');
  assert.equal(nextCamera('CAM-08'), 'CAM-01');
  assert.equal(cameraCacheScale('CAM-01'), 1);
  assert.equal(cameraCacheScale('CAM-02'), Math.ceil(CAMERAS[1].zoom)); // P4G zooms: 1.30–2.00 → scale 2
  assert.equal(cameraCacheScale('CAM-02'), 2);
  assert.equal(cameraCacheScale('CAM-05'), Math.ceil(CAMERAS[4].zoom)); // 2.00 → 2
  assert.equal(cameraCacheScale('CAM-04'), 2);
});

test('cameraBase: focus becomes a pan that keeps the zoomed frame covered by the scene', () => {
  for (const c of CAMERAS) {
    const b = cameraBase(c);
    const cover = b.zoom > 1.0001 ? (1 - 1 / b.zoom) / 2 : 0;
    assert.ok(Math.abs(b.panX) <= cover + 1e-9, `${c.id} panX ${b.panX}`);
    assert.ok(Math.abs(b.panY) <= cover + 1e-9, `${c.id} panY ${b.panY}`);
    assert.equal(b.zoom, c.zoom);
  }
  const b2 = cameraBase('CAM-02');
  const c2 = CAMERAS.find((c) => c.id === 'CAM-02');
  assert.ok(Math.abs(b2.panX - -(c2.fx - 0.5)) < 1e-3 && Math.abs(b2.panY - -(c2.fy - 0.5)) < 1e-3);
});

test('cameraWindow stays inside the full frame for every camera', () => {
  for (const c of CAMERAS) {
    const w = cameraWindow(c);
    assert.ok(w.x >= 0 && w.y >= 0 && w.x + w.w <= 1.0001 && w.y + w.h <= 1.0001, `${c.id} window`);
    assert.ok(Math.abs(w.w - 1 / c.zoom) < 1e-3, `${c.id} window width`);
  }
});

test('applyCamBase composes zoom + pan, clamps to the cover limit, and leaves CAM-01 untouched', () => {
  const out = applyCamBase({ zoom: 1.05, panX: 0.02, panY: -0.01, roll: 0.002 }, cameraBase('CAM-02'));
  assert.ok(Math.abs(out.zoom - 1.05 * CAMERAS[1].zoom) < 1e-3);
  const lim = (1 - 1 / out.zoom) / 2;
  assert.ok(Math.abs(out.panX) <= lim && Math.abs(out.panY) <= lim, 'clamped');
  // PATROL sweep + drift must never expose a scene edge on a zoomed camera
  const p = applyCamBase({ zoom: 1.2, panX: -0.15, panY: 0.1 }, cameraBase('CAM-05'));
  const lim2 = (1 - 1 / p.zoom) / 2;
  assert.ok(Math.abs(p.panX) <= lim2 && Math.abs(p.panY) <= lim2, 'patrol clamped');
  const identity = { zoom: 1.03, panX: 0.01, panY: 0, roll: 0 };
  assert.equal(applyCamBase(identity, cameraBase('CAM-01')), identity);
  assert.equal(applyCamBase(identity, cameraBase('unknown')), identity);
});

test('P4D camLife: every camera zone paints its own animals (hens, dog, goats, birds)', () => {
  assert.deepEqual([...LIFE_ZONES].sort(), CAMERAS.map((c) => c.zone).sort());
  const P = { hot: '#fff', dark: '#111', stroke: '#888', glow: '#0ff', fog: '#aaa', sun: '#ff0', shadow: '#000', bedRow: '#963', groundTop: '#333', groundBottom: '#222', box: '#0ff' };
  for (const z of LIFE_ZONES) {
    let ops = 0;
    const ctx = new Proxy({}, { get: (t, k) => (typeof k === 'string' ? () => { ops += 1; } : undefined), set: () => true });
    paintCamLife(ctx, 645, 333, 173, 160, P, {}, 12.34, { zone: z, mode: 'DAY', reduced: false });
    assert.ok(ops > 40, z + ' ops ' + ops);
    // NV / THERMAL must also paint without throwing
    paintCamLife(ctx, 645, 333, 173, 160, P, {}, 7.7, { zone: z, mode: 'NV', reduced: false });
    paintCamLife(ctx, 645, 333, 173, 160, P, {}, 0.6, { zone: z, mode: 'THERMAL', reduced: true });
  }
});

test('P4E walkers: stroller gait keeps the stance foot world-locked and steps with a real cadence', async () => {
  const { readFileSync } = await import('node:fs');
  const { actorPose, ACTOR_STYLES } = await import('../src/ui/camActors.js');
  const st = ACTOR_STYLES.stroller;
  assert.ok(st && st.duty >= 0.55 && st.duty < 0.7, 'walking duty (no flight phase)');
  assert.ok(st.lift >= 0.05 && st.armSwing >= 0.7, 'clear foot lift + arm swing');
  const src = readFileSync(new URL('../src/ui/charts.js', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf('const CAM_WALKERS = {'), src.indexOf('function paintCamWalkers('));
  const entries = block.match(/\{ style: '/g) || [];
  assert.ok(entries.length >= 9, 'walker entries ' + entries.length);
  assert.ok((block.match(/rig: 'stroller'/g) || []).length === entries.length, 'every walker uses the stroller rig');
  assert.ok(/stride: 0\.(8|9)\d, cad: 0\.\d\d, pause: \d/.test(block), 'cadence + pause fields present');
  assert.ok(/distance: walked \/ hh, idle, t: rm \? 0\.6 : tt/.test(src), 'gait phase comes from walked distance');
  // walk the stroller rig forward at its own stride length: the stance foot must not move on the ground
  const H = 90, stride = 0.9, x0 = 100, y = 200;
  const heelX = [];
  let kneeA = null, kneeB = null, swingLift = 0;
  for (let i = 0; i <= 30; i++) {
    const p = 0.03 + (i / 30) * 0.52;
    const x = x0 + p * stride * H;
    const ps = actorPose({ style: 'stroller', x, y, hgt: H, facing: 1, strideCycle: stride, distance: p * stride });
    heelX.push(ps.near.heel.x);
    if (i === 0) kneeA = ps.near.knee;
    if (i === 30) kneeB = ps.near.knee;
  }
  const spread = Math.max(...heelX) - Math.min(...heelX);
  assert.ok(spread < 1e-6, 'stance foot slides ' + spread + ' px');
  assert.ok(Math.hypot(kneeA.x - kneeB.x, kneeA.y - kneeB.y) > 2, 'knee moves through stance');
  for (let p = 0.62; p < 0.96; p += 0.04) {
    const ps = actorPose({ style: 'stroller', x: x0 + p * stride * H, y, hgt: H, facing: 1, strideCycle: stride, distance: p * stride });
    swingLift = Math.max(swingLift, ps.near.lift);
  }
  assert.ok(swingLift > H * 0.05, 'swing foot lifts ' + swingLift + ' px');
});

test('P4F people in normal time: visible height <= 12% of frame in every camera, short turns, no crowd', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/ui/charts.js', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf('const CAM_WALKERS = {'), src.indexOf('// P4E: real walking cadence'));
  const rows = [...block.matchAll(/\{ style: '(\w+)', rig: 'stroller', y: ([\d.]+), x0: [\d.]+, x1: [\d.]+, stride: ([\d.]+), cad: ([\d.]+), pause: ([\d.]+), ph: [\d.]+, hf: ([\d.]+)/g)]
    .map((m) => ({ style: m[1], y: +m[2], stride: +m[3], cad: +m[4], pause: +m[5], hf: +m[6] }));
  assert.ok(rows.length >= 9, 'parsed walkers ' + rows.length);
  for (const r of rows) {
    assert.ok(r.hf <= 0.12, 'walker height ' + r.hf + ' > 0.12 of visible frame');
    assert.ok(r.pause <= 0.5, 'walker pause ' + r.pause + ' s > 0.5 s');
    assert.ok(r.stride >= 0.8 && r.stride <= 1.0 && r.cad >= 0.75 && r.cad <= 1.0, 'real stride / cadence');
  }
  // every zone has at most one normal-time walker; only the far road keeps two passers-by
  const zones = block.split(/\n  (\w+): /).slice(1);
  for (let i = 0; i < zones.length; i += 2) {
    const z = zones[i];
    const n = (zones[i + 1].match(/rig: 'stroller'/g) || []).length;
    assert.ok(z === 'road' ? n === 2 : n === 1, z + ' walkers ' + n);
  }
  // the zoom compensation is wired: walkers, zone life, CAM-01 worker and event figures divide by view.zoom
  assert.ok(/const figZ = Math\.max\(0\.5, Number\(view\.zoom\) \|\| 1\);/.test(src), 'figZ from view.zoom');
  assert.ok(/paintCamWalkers\(ctx, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm, cam\.zone, figZ\)/.test(src), 'walkers get figZ');
  assert.ok(/paintCamLife\(ctx, w, h, horizon, span, P, T, t, \{ zone: cam\.zone, mode: effMode, reduced: rm, zoom: figZ \}\)/.test(src), 'life gets figZ');
  assert.ok(/const hh = Math\.max\(6, \(h \* wl\.hf\) \/ vz\);/.test(src), 'walker height divided by zoom');
  assert.ok(/const wh = Math\.max\(6, \(h \* 0\.115\) \/ figZ\);/.test(src), 'worker height divided by zoom');
  assert.ok(/const hgt = \(h \* 0\.18\) \/ z;/.test(src) && /const hgt = \(h \* 0\.20\) \/ z;/.test(src), 'event figures divided by zoom');
  assert.ok(/no longer enlarges people beyond their real share of the visible frame/.test(src), 'P4F note in drawCctv');
});

test('P4F walk: torso rocks per step, arms swing opposite the legs, heel lifts at push-off, both feet never float', async () => {
  const { actorPose, ACTOR_STYLES } = await import('../src/ui/camActors.js');
  const st = ACTOR_STYLES.stroller;
  assert.ok(st.gaitPitch > 0.01 && st.gaitPitch < 0.05, 'small torso rock ' + st.gaitPitch);
  const H = 90, stride = 0.92, y = 200;
  const at = (c) => actorPose({ style: 'stroller', x: 100 + c * stride * H, y, hgt: H, facing: 1, strideCycle: stride, distance: c * stride });
  // arms counter-swing: near hand behind the shoulder at the near heel strike, in front at the far heel strike
  const a0 = at(0), a5 = at(0.5);
  const rel0 = a0.armNear.hand.x - a0.armNear.shoulder.x;
  const rel5 = a5.armNear.hand.x - a5.armNear.shoulder.x;
  assert.ok(rel0 < -0.02 * H && rel5 > 0.02 * H, 'arm counter-swing ' + rel0.toFixed(1) + ' / ' + rel5.toFixed(1));
  // the forward swing bends the elbow: hand is closer to the shoulder than in the back swing
  const d0 = Math.hypot(a0.armNear.hand.x - a0.armNear.shoulder.x, a0.armNear.hand.y - a0.armNear.shoulder.y);
  const d5 = Math.hypot(a5.armNear.hand.x - a5.armNear.shoulder.x, a5.armNear.hand.y - a5.armNear.shoulder.y);
  assert.ok(d5 < d0, 'forward arm bends, back arm straight ' + d5.toFixed(1) + ' < ' + d0.toFixed(1));
  // toe-off: late stance raises the heel above the toe (push-off) — check near foot around c = 0.58
  const push = at(0.58);
  assert.ok(push.near.toe.y - push.near.heel.y > 0.5, 'heel lift at push-off ' + (push.near.toe.y - push.near.heel.y).toFixed(2));
  // walking has no flight phase: at every sampled phase at least one foot stays on the ground plane
  for (let c = 0; c < 1; c += 0.02) {
    const p = at(c);
    assert.ok(p.near.planted || p.far.planted, 'flight phase at c=' + c.toFixed(2));
  }
  // torso rocks a little through the step (lean changes with phase) but stays small
  let leanMin = Infinity, leanMax = -Infinity;
  for (let c = 0; c < 1; c += 0.05) { const p = at(c); leanMin = Math.min(leanMin, p.lean); leanMax = Math.max(leanMax, p.lean); }
  assert.ok(leanMax - leanMin > 0.015 && leanMax - leanMin < 0.06, 'torso rock range ' + (leanMax - leanMin).toFixed(3));
});

test('P4G one 3D homestead model: every camera window contains the real place its zone names', () => {
  // iso mapping from src/ui/camIso.js: P(x, y, 0) = [720 + (x - y) * 45, 205 + (x + y) * 22.5] on the 1440×900 master
  const place = (wx, wy) => ({ fx: (720 + (wx - wy) * 45) / 1440, fy: (205 + (wx + wy) * 22.5) / 900 });
  const PLACES = {
    'CAM-01': place(7.5, 6.8), // farmhouse (drawHouse: x 5.7..9.3, y 5.5..8.1)
    'CAM-02': place(4.2, 11.35), // animal pen / coop (x 2.65..5.7, y 9.8..12.9)
    'CAM-03': place(12.2, 6.6), // greenhouse (x 11.2..13.2, y 5.9..7.3)
    'CAM-04': place(4.4, 3.2), // water tower (drawTower 4.4, 3.2) + shed
    'CAM-05': place(12.6, 9.0), // crop beds (x 11.38..13.8, y 8.05..10.05)
    'CAM-06': place(0.45, 8.0), // loop road along the west fence
    'CAM-07': place(7.5, 9.0), // front yard / porch deck (y 8.1..9.14)
    'CAM-08': place(13.95, 14.4), // roadside gate (x 13.42..14.48, y 14.4)
  };
  for (const c of CAMERAS) {
    const w = cameraWindow(c);
    const p = PLACES[c.id];
    assert.ok(p.fx >= w.x && p.fx <= w.x + w.w && p.fy >= w.y && p.fy <= w.y + w.h,
      c.id + ' window misses its place: place ' + p.fx.toFixed(3) + ',' + p.fy.toFixed(3) + ' window ' + JSON.stringify(w));
  }
  assert.equal(CAMERAS[0].zoom, 1); // CAM-01 = the whole model, no crop
  assert.ok(Math.abs(cameraBase('CAM-01').panX) < 1e-9 && Math.abs(cameraBase('CAM-01').panY) < 1e-9, 'CAM-01 pan 0');
  for (const c of CAMERAS.slice(1)) assert.ok(c.zoom > 1.2 && c.zoom <= 2.2, c.id + ' zoom ' + c.zoom);
});

test('P4G wiring: charts.js paints the shared isometric homestead master (house) and grades it per mode/time/weather', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/ui/charts.js', import.meta.url), 'utf8');
  const iso = readFileSync(new URL('../src/ui/camIso.js', import.meta.url), 'utf8');
  assert.ok(/import \{ paintIsoHomestead, paintIsoLights, isoCover, ISO_PUDDLES \} from '\.\/camIso\.js';/.test(src), 'iso import');
  assert.ok(!/from '\.\/camScene\.js'/.test(src), 'old perspective scene is no longer imported');
  assert.ok(/const CAM_MASTER = new WeakMap\(\);/.test(src), 'master cached per canvas');
  assert.ok(/paintIsoHomestead\(mc, w, h\)/.test(src), 'master painted from camIso');
  assert.ok(/if \(eff === 'NV'\)/.test(src) && /else if \(eff === 'THERMAL'\)/.test(src) && /else if \(night\)/.test(src) && /else if \(tw > 0\.02\)/.test(src), 'mode/time grades');
  assert.ok(/if \(lights > 0\) paintIsoLights\(c, w, h, lights\);/.test(src), 'night window/lamp glows');
  assert.ok(/camPuddles\(w, h\)/.test(src) && /function paintIsoWet\(/.test(src), 'iso puddles + wet sheen');
  assert.ok(/canvas\.dataset\.camScene = 'iso'/.test(src), 'dataset.camScene = iso');
  assert.ok(/function drawHouse\(\)/.test(iso) && /export function isoCover\(cw, ch\)/.test(iso), 'camIso has the farmhouse + cover fit');
});
