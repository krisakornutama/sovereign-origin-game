// tests/p3Actors.test.mjs — P3 CAM-01 articulated walking rig: pure deterministic poses, stance lock,
// IK limbs, vision-rect bounds, visitor arrival choreography and charts/sw wiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { actorPose, ACTOR_STYLES, withAlpha } from '../src/ui/camActors.js';
import { camEventPoint } from '../src/camera.js';

const charts = readFileSync(new URL('../src/ui/charts.js', import.meta.url), 'utf8');
const actors = readFileSync(new URL('../src/ui/camActors.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const ALL = Object.keys(ACTOR_STYLES);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);

function checkPose(p, label) {
  assert.ok(p && typeof p === 'object', `${label}: pose object`);
  for (const k of ['hip', 'neck', 'head', 'near', 'far', 'armNear', 'armFar', 'anchors', 'extent', 'spine', 'footShadows']) {
    assert.ok(p[k], `${label}: missing ${k}`);
  }
  for (const seg of ['hip', 'knee', 'ankle', 'heel', 'toe']) {
    for (const [name, pt] of [['near', p.near[seg]], ['far', p.far[seg]]]) {
      assert.ok(fin(pt.x) && fin(pt.y), `${label}: ${name}.${seg} finite`);
    }
  }
  for (const arm of [p.armNear, p.armFar]) {
    for (const seg of ['shoulder', 'elbow', 'hand']) assert.ok(fin(arm[seg].x) && fin(arm[seg].y), `${label}: arm.${seg} finite`);
  }
  for (const k of ['head', 'eye', 'hat', 'shoulderNear', 'handNear', 'handFar', 'core', 'back', 'binoc', 'buckle', 'pry', 'item']) {
    const a = p.anchors[k];
    assert.ok(a && ['x', 'y', 'x1', 'x2'].some((q) => fin(a[q])), `${label}: anchor ${k}`);
  }
  assert.equal(p.footShadows.length, 2, `${label}: two contact shadows`);
  for (const s of p.footShadows) assert.ok(fin(s.x) && fin(s.y) && fin(s.rx) && fin(s.ry) && fin(s.alpha) && s.rx > 0 && s.ry > 0);
  for (const k of ['left', 'right', 'top', 'bottom']) assert.ok(fin(p.extent[k]), `${label}: extent.${k}`);
}

test('p3: actorPose is deterministic, garbage-safe and emits finite poses for every style/input', () => {
  const a = actorPose({ style: 'passerby', x: 100, y: 200, hgt: 35, facing: 1, distance: 1.23, t: 4.5 });
  const b = actorPose({ style: 'passerby', x: 100, y: 200, hgt: 35, facing: 1, distance: 1.23, t: 4.5 });
  assert.deepEqual(a, b, 'identical inputs → identical pose');
  for (const bad of [undefined, null, {}, { style: 'nope', x: NaN, y: 'x', hgt: -5, phase: Infinity, t: NaN }, { style: 'intruder', hgt: 0, distance: NaN }]) {
    const p = actorPose(bad);
    checkPose(p, 'garbage');
    assert.equal(p.style, bad && bad.style === 'intruder' ? 'intruder' : 'passerby');
  }
  for (const style of ALL) {
    for (const facing of [1, -1]) {
      const walk = actorPose({ style, x: 300, y: 400, hgt: 52, facing, distance: 2.4, t: 1.7 });
      const idle = actorPose({ style, x: 300, y: 400, hgt: 52, facing, t: 1.7 });
      const rm = actorPose({ style, x: 300, y: 400, hgt: 52, facing, distance: 2.4, reduced: true });
      for (const p of [walk, idle, rm]) checkPose(p, `${style}/${facing}`);
      assert.equal(rm.phase, 0, 'reduce motion uses the neutral stance, not the gait phase');
    }
  }
  assert.equal(withAlpha('#ff0000', 0.5), 'rgba(255,0,0,0.5)');
  assert.equal(withAlpha('rgb(10, 20, 30)', 0.25), 'rgba(10,20,30,0.25)');
});

test('p3: gait is displacement-locked — stance foot stays fixed in world space, phase follows arc length', () => {
  const H = 70;
  for (const [style, totalH] of [['passerby', 29.4], ['intruder', 18.9], ['worker', 4.0]]) {
    const st = ACTOR_STYLES[style];
    const S = st.strideCycle * H;
    const duty = st.duty;
    // near foot stance covers c ∈ [0, duty): body moves +S·dc while the planted foot must not move at all
    const samples = [0.01, 0.25, 0.5, 0.75, 0.97].map((q) => q * duty);
    let ref = null;
    for (const c of samples) {
      const p = actorPose({ style, x: S * c, y: 500, hgt: H, facing: 1, phase: c });
      assert.equal(p.near.planted, true, `${style}: near foot planted during its stance`);
      assert.ok(Math.abs(p.near.lift) < 1e-9, `${style}: planted foot lift is zero`);
      if (ref === null) ref = p.near.heel.x;
      else assert.ok(Math.abs(p.near.heel.x - ref) < 1e-6, `${style}: stance foot world x fixed (${p.near.heel.x} vs ${ref})`);
    }
    // far foot stance (c + 0.5 wrapped): world x stays fixed too
    let refF = null;
    for (const q of [0.05, 0.4, 0.7, 0.95]) {
      const c = (0.5 + q * duty) % 1;
      // x = forward arc length S·(cycle count) → use unwrapped cycles 0.5 + q·duty
      const p = actorPose({ style, x: S * (0.5 + q * duty), y: 500, hgt: H, facing: 1, distance: ((0.5 + q * duty) * st.strideCycle) });
      assert.equal(p.far.planted, true, `${style}: far foot planted in its stance`);
      if (refF === null) refF = p.far.heel.x;
      else assert.ok(Math.abs(p.far.heel.x - refF) < 1e-6, `${style}: far stance foot world x fixed`);
    }
    // swing foot lifts off the ground and the hip bobs from the stance geometry
    const hipHeights = [];
    let maxLift = 0;
    for (let k = 0; k < 120; k++) {
      const c = k / 120;
      const p = actorPose({ style, x: S * c, y: 500, hgt: H, facing: 1, phase: c });
      hipHeights.push(p.hip.y);
      if (!p.near.planted) maxLift = Math.max(maxLift, p.near.lift);
      if (!p.far.planted) maxLift = Math.max(maxLift, p.far.lift);
      // cadence/phase monotonic with arclength
      const q = actorPose({ style, x: S * (totalH / st.strideCycle) * 0.5, y: 500, hgt: H, facing: 1, distance: totalH * 0.5 });
      assert.ok(Math.abs(q.cycles - totalH * 0.5 / st.strideCycle) < 1e-9, `${style}: cycles = distance / strideCycle`);
    }
    assert.ok(maxLift > 0.4 * st.lift * H, `${style}: swing foot lifts (${maxLift.toFixed(2)}px)`);
    assert.ok(Math.max(...hipHeights) - Math.min(...hipHeights) > 0.008 * H, `${style}: hip bobs from stance geometry`);
    // flight phase: for running styles (duty < 0.5) both feet are airborne between stance windows
    if (duty < 0.5) {
      const cAir = duty + (0.5 - duty) * 0.5;
      const air = actorPose({ style, x: S * cAir, y: 500, hgt: H, facing: 1, phase: cAir });
      assert.equal(air.near.planted || air.far.planted, false, `${style}: both feet airborne in the flight phase`);
      assert.ok(air.footShadows.every((s) => s.alpha < 0.5), `${style}: flight contact shadows fade`);
    }
  }
});

test('p3: two-bone IK keeps limb lengths, bends knees forward and mirrors correctly for facing -1', () => {
  for (const style of ['passerby', 'intruder', 'visitor', 'worker']) {
    for (const facing of [1, -1]) {
      for (const phase of [0.02, 0.15, 0.33, 0.61, 0.87]) {
        const H = 60;
        const p = actorPose({ style, x: 400, y: 600, hgt: H, facing, phase, t: 2.1 });
        const thigh = p.thighLen;
        const shin = p.shinLen;
        for (const [name, lg] of [['near', p.near], ['far', p.far]]) {
          const d1 = Math.hypot(lg.hip.x - lg.knee.x, lg.hip.y - lg.knee.y);
          const d2 = Math.hypot(lg.knee.x - lg.ankle.x, lg.knee.y - lg.ankle.y);
          assert.ok(Math.abs(d1 - thigh) < 1e-3, `${style}/${facing}/${name}: thigh length (${d1} vs ${thigh})`);
          assert.ok(Math.abs(d2 - shin) < 1e-3, `${style}/${facing}/${name}: shin length (${d2} vs ${shin})`);
          const midX = (lg.hip.x + lg.ankle.x) / 2;
          // knee bends toward the facing direction relative to the hip→ankle chord
          assert.ok((lg.knee.x - midX) * facing > -1e-3, `${style}/${facing}/${name}: knee bends forward at phase ${phase}`);
        }
        if (style !== 'intruder' && style !== 'visitor') {
          // arm segment lengths stay exact for the free-swinging jog
          for (const arm of [p.armNear, p.armFar]) {
            const a1 = Math.hypot(arm.shoulder.x - arm.elbow.x, arm.shoulder.y - arm.elbow.y);
            const a2 = Math.hypot(arm.elbow.x - arm.hand.x, arm.elbow.y - arm.hand.y);
            assert.ok(Math.abs(a1 - p.upperArmLen) < 1e-3 && Math.abs(a2 - p.foreArmLen) < 1e-3, `${style}: arm IK lengths`);
          }
        }
      }
    }
  }
  // stride + extents scale with height
  const small = actorPose({ style: 'passerby', x: 0, y: 0, hgt: 40, facing: 1, phase: 0.2, lean: 0 });
  const big = actorPose({ style: 'passerby', x: 0, y: 0, hgt: 80, facing: 1, phase: 0.2, lean: 0 });
  assert.ok(Math.abs(big.stridePx / small.stridePx - 2) < 1e-9, 'stride cycle scales with height');
  const sh = -(small.extent.top - 0) / 40;
  const bh = -(big.extent.top - 0) / 80;
  assert.ok(Math.abs(sh - bh) < 1e-6, 'normalised silhouette height is height-invariant');
});

test('p3: every rig stays inside the CAM-01 vision rects (figureRect) in gait, idle and reduce-motion poses', () => {
  const limits = {
    passerby: { top: 1.1, half: 0.4 },
    visitor: { top: 1.16, half: 0.44 },
    observer: { top: 1.1, half: 0.32 },
    intruder: { top: 0.73, half: 0.5 },
    worker: { top: 1.34, half: 0.55 },
  };
  const visLook = { hat: 'brim', item: 'basket', build: 1.05 };
  for (const [style, lim] of Object.entries(limits)) {
    const H = style === 'visitor' ? 85 : style === 'observer' ? 75 : style === 'worker' ? 52 : 70;
    const variants = [];
    for (let k = 0; k < 48; k++) {
      const q = k / 48;
      const base = { style, x: 500, y: 700, hgt: H, facing: 500 % 2 ? 1 : -1, t: q * 9 };
      if (style === 'visitor') {
        variants.push(actorPose({ ...base, phase: q * 0.56, idle: q > 0.5, look: visLook, armMode: ['wave', 'feed', 'help', 'scout'][k % 4] }));
      } else if (style === 'observer') {
        variants.push(actorPose({ ...base, armMode: 'optics' }));
      } else {
        variants.push(actorPose({ ...base, distance: q * 5.2, look: style === 'intruder' ? { item: 'pry' } : style === 'worker' ? { hat: 'cap' } : null }));
      }
    }
    variants.push(actorPose({ style, x: 500, y: 700, hgt: H, facing: 1, reduced: true }));
    variants.push(actorPose({ style, x: 500, y: 700, hgt: H, facing: -1, reduced: true }));
    for (const p of variants) {
      const topRel = (700 - p.extent.top) / H;
      const half = Math.max(p.extent.right - 500, 500 - p.extent.left) / H;
      assert.ok(topRel <= lim.top + 1e-6, `${style}: top ${topRel.toFixed(3)}H ≤ ${lim.top.toFixed(3)}H`);
      assert.ok(half <= lim.half + 1e-6, `${style}: half-width ${half.toFixed(3)}H ≤ ${lim.half.toFixed(3)}H`);
    }
  }
  // thermal second signature is intentionally a little smaller than the main intruder (P3R: 0.23h tall, ≤ 0.73 own-H)
  const sec = actorPose({ style: 'thermalSecond', x: 300, y: 400, hgt: 64, facing: 1, distance: 1.1 });
  assert.ok((400 - sec.extent.top) / 64 <= 0.73, 'thermal second signature fits the vision height budget');
});

test('p3: visitor walks two stance-locked steps to the gate, then both feet stay planted while the pose idles', () => {
  const w = 1840;
  const h = 1000;
  const H = h * 0.085;
  const pStop = 0.2;
  const xGate = camEventPoint('visitor', pStop).x * w;
  const step = (p, t = 1.2) => {
    const pt = camEventPoint('visitor', p);
    const x = p <= pStop ? pt.x * w : xGate;
    // same displacement-locked setup as charts.js: 0.011·w (= .055·pStop·w) of walk-in spread over 0.56 cycles
    const vDist = (Math.min(p, pStop) * 0.055 * w) / H;
    const vCycle = (pStop * 0.055 * w) / (H * 0.56);
    return actorPose({ style: 'visitor', x, y: 260 + pt.y * (h - 260), hgt: H, facing: -1, distance: vDist, strideCycle: vCycle, idle: p > pStop, t, look: { hat: 'scarf', item: 'basket', build: 0.95 } });
  };
  // walk-in: foot world x must not slide while planted from one p sample to the next
  let prev = null;
  let plantedSamples = 0;
  let maxSlide = 0;
  for (let k = 0; k <= 40; k++) {
    const p = (k / 40) * pStop;
    const cur = step(p);
    if (prev) {
      for (const side of ['near', 'far']) {
        if (cur[side].planted && prev[side].planted) {
          plantedSamples++;
          maxSlide = Math.max(maxSlide, Math.abs(cur[side].heel.x - prev[side].heel.x));
        }
      }
    }
    prev = cur;
  }
  assert.ok(plantedSamples >= 40, 'visitor has planted-foot samples across the walk-in');
  assert.ok(maxSlide < 1e-6, `visitor stance foot world x fixed during the walk-in (max slide ${maxSlide})`);
  const atStop = step(pStop);
  assert.equal(atStop.near.planted && atStop.far.planted, true, 'double support at the gate');
  for (const p of [0.25, 0.45, 0.6, 0.85, 1]) {
    for (const t of [0.5, 2.4, 9.1]) {
      const idle = step(p, t);
      assert.equal(idle.near.planted && idle.far.planted, true, `visitor planted at p=${p}`);
      assert.ok(Math.abs(idle.near.heel.x - atStop.near.heel.x) < 1e-6, `near foot never drifts while idling (p=${p})`);
      assert.ok(Math.abs(idle.far.heel.x - atStop.far.heel.x) < 1e-6, `far foot never drifts while idling (p=${p})`);
      assert.ok(Math.abs(idle.hip.x - atStop.hip.x) > 0, 'idle weight shift moves the hips, not the feet');
    }
  }
  // gestures: wave / feed / help / scout move the near hand to distinct anchors
  const handAt = (mode) =>
    actorPose({ style: 'visitor', x: xGate, y: 300, hgt: H, facing: -1, phase: 0.56, idle: true, reduced: false, t: 1.4, armMode: mode }).anchors.handNear;
  const wave = handAt('wave');
  const help = handAt('help');
  const feed = handAt('feed');
  const scout = handAt('scout');
  assert.ok(help.x < wave.x - H * 0.08, 'help gesture stretches the arm forward (toward the gate)');
  assert.ok(wave.y < help.y - H * 0.08, 'wave raises the hand above shoulder height');
  assert.ok(scout.y < feed.y - H * 0.06, 'scout brings the hand to the brow');
  // reduce motion: arms and legs sit at the neutral stance (no stride, no wave oscillation)
  const r1 = actorPose({ style: 'visitor', x: xGate, y: 300, hgt: H, facing: -1, phase: 0.4, reduced: true, armMode: 'wave', t: 1.0 });
  const r2 = actorPose({ style: 'visitor', x: xGate, y: 300, hgt: H, facing: -1, phase: 0.4, reduced: true, armMode: 'wave', t: 7.0 });
  assert.deepEqual(r1.armNear, r2.armNear, 'reduce motion freezes the wave');
  assert.ok(r1.near.planted && r1.far.planted && r1.near.lift === 0 && r1.far.lift === 0);
});

test('p3: charts.js wires the rig into every CAM-01 figure, keeps the S73 invariants + sw.js precaches camActors.js', () => {
  assert.match(charts, /import \{ actorPose, paintActor \} from '\.\/camActors\.js';/);
  assert.match(charts, /function paintFigure\(ctx, x, y, hgt, o = \{\}\) \{[\s\S]{0,1500}paintActor\(ctx, ps, \{ color, shadow, rim, alpha, mode, P, T, look, noIr: true \}\);/);
  assert.match(charts, /const vCycle = \(pStop \* 0\.055 \* w\) \/ \(hgt \* 0\.56\);/);
  assert.match(charts, /const pose = actorPose\(\{ style: 'visitor', x, y, hgt, facing: -1, distance: vDist, strideCycle: vCycle, idle, t: mo, reduced: rm, look, armMode \}\);/);
  assert.match(charts, /S73: IR illuminator hotspot[\s\S]{0,320}mode === 'NV'/);
  assert.match(charts, /if \(mode === 'NV'\) \{[\s\S]{0,240}ps\.anchors\.core/);
  for (const style of ['passerby', 'visitor', 'observer', 'intruder', 'thermalSecond', 'worker', 'nightFigure']) {
    assert.match(charts, new RegExp(`style: '${style}'`), `charts.js paints ${style} with the rig`);
  }
  // P4H: the day worker walks the paddy-left bund (CAM01_WORKER_ROUTE + walkerAt), gait from the distance walked
  assert.match(charts, /style: 'worker'[\s\S]{0,260}distance: wDistH, idle: wSp\.idle/);
  assert.match(charts, /CAM01_WORKER_ROUTE\.map\(\(\[wx2, wy2\]\) => isoOnCanvas\(wx2, wy2, w, h\)\)/);
  assert.match(charts, /paintVisitorClue\(ctx, clueNow, p, x, y, hgt, P, T, effMode, rim, body, rm, mo, pose\);/);
  assert.match(charts, /paintEyeShine\(ctx, x, y, hgt, (false|true), P, T, effMode, rim, rm, mo, pose\.anchors\.head\)/);
  // no raster / video assets, no ctx.filter in the actor pipeline; zero-dependency pure module
  assert.ok(!/\.(png|jpe?g|webp|gif|mp4|webm)/i.test(actors), 'camActors.js ships no raster/video assets');
  assert.ok(!/ctx\.filter\s*=/.test(actors), 'camActors.js uses no ctx.filter');
  assert.ok(!/\b(document|window|localStorage)\b/.test(actors), 'camActors.js never touches DOM/global storage');
  assert.ok(!/^import\s/m.test(actors), 'camActors.js has zero imports (pure + Node-safe)');
  assert.match(sw, /'\.\/src\/ui\/camActors\.js'/);
  assert.match(actors, /export function actorPose\(/);
  assert.match(actors, /export function paintActor\(/);
  assert.match(actors, /stance feet pinned in world space/i);
});
