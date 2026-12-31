// src/ui/camActors.js — P3 CAM-01 articulated walking rig (pure pose + Canvas 2D painter, zero deps, Node-safe).
// `actorPose(opts)` turns an actor's ground position + gait phase into a deterministic skeleton:
// stance feet pinned in world space, two-bone IK knees/elbows, hip bob from stance-leg geometry (plus a run
// flight phase), torso lean with a stabilised head, per-foot contact shadows and overlay anchors.
// `paintActor(ctx, pose, opts)` paints it with two-tone far/near limbs, tapered torso and persona props.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const mod1 = (v) => {
  const f = v - Math.floor(v);
  return f < 0 ? f + 1 : f;
};
const has = (v) => v !== undefined && v !== null && Number.isFinite(Number(v));

/** Apply alpha to a CSS colour string (hex or rgb/rgba). Mirrors charts.js withA without importing it. */
export function withAlpha(color, a) {
  const c = String(color || '').trim();
  const al = clamp(Number.isFinite(a) ? a : 1, 0, 1);
  if (c.startsWith('#')) {
    let hex = c.slice(1);
    if (hex.length === 3) hex = hex.split('').map((ch) => ch + ch).join('');
    const n = parseInt(hex.slice(0, 6), 16);
    if (Number.isFinite(n)) return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${al})`;
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map((s) => parseFloat(s));
    if (p.length >= 3) return `rgba(${p[0]},${p[1]},${p[2]},${al})`;
  }
  return c || `rgba(0,0,0,${al})`;
}

// Body proportions in figure-height units (H = nominal standing height). Shared by every style so the
// skeleton never drifts outside the CAM-01 vision rects (see src/cameraVision.js figureRect).
const DIMS = {
  thigh: 0.235, shin: 0.235, ankleH: 0.045, torso: 0.325, headR: 0.095, neck: 0.012,
  upperArm: 0.155, forearm: 0.145, shoulderDrop: 0.035, footLen: 0.078,
};

// Style table: gait parameters are dimensionless (strideCycle in H, lift/bob in H).
export const ACTOR_STYLES = Object.freeze({
  passerby: { duty: 0.34, strideCycle: 1.70, lift: 0.10, ext: 0.96, bob: 0.028, lean: 0.15, crouch: 0, headComp: 0.72, armDrop: 0.52, armSwing: 1.0, hipSway: 0.008, idleSway: 0.01 },
  visitor: { duty: 0.62, strideCycle: 0.425, lift: 0.022, ext: 0.975, bob: 0.012, lean: 0.035, crouch: 0, headComp: 0.85, armDrop: 0.8, armSwing: 0.42, hipSway: 0.004, idleSway: 0.009, footSpread: 0.055 },
  observer: { duty: 0.62, strideCycle: 1.0, lift: 0.03, ext: 0.975, bob: 0.01, lean: 0.03, crouch: 0, headComp: 0.85, armDrop: 0.8, armSwing: 0.3, hipSway: 0.004, idleSway: 0.006, footSpread: 0.06, armMode: 'optics' },
  intruder: { duty: 0.36, strideCycle: 1.50, lift: 0.075, ext: 0.93, bob: 0.010, lean: 0.06, crouch: 1.0, headComp: 0.52, armDrop: 0.46, armSwing: 0.7, hipSway: 0.004, idleSway: 0.004, footSpread: 0.085, armMode: 'pry' },
  thermalSecond: { duty: 0.36, strideCycle: 1.50, lift: 0.06, ext: 0.93, bob: 0.010, lean: 0.08, crouch: 0.92, headComp: 0.52, armDrop: 0.46, armSwing: 0.55, hipSway: 0.003, idleSway: 0.004, footSpread: 0.08, armMode: 'pry' },
  worker: { duty: 0.62, strideCycle: 0.82, lift: 0.035, ext: 0.97, bob: 0.012, lean: 0.05, crouch: 0, headComp: 0.8, armDrop: 0.75, armSwing: 0.55, hipSway: 0.006, idleSway: 0.006, footSpread: 0.05 },
  nightFigure: { duty: 0.62, strideCycle: 1.1, lift: 0.04, ext: 0.975, bob: 0.01, lean: 0.02, crouch: 0, headComp: 0.85, armDrop: 0.86, armSwing: 0.25, hipSway: 0.004, idleSway: 0.007, footSpread: 0.05 },
});

/** Hermite swing ease with endpoint slope m = (1 - duty): starts/ends with zero velocity relative to the hip. */
function swingEase(u, m) {
  const u2 = u * u;
  const u3 = u2 * u;
  return m * (2 * u3 - 3 * u2 + u) + (-2 * u3 + 3 * u2);
}

/** Two-bone IK. bend = +1 bends the joint forward (+x local); -1 bends it backward. Local coords: up-positive. */
function solveTwoBone(root, target, a, b, bend) {
  let dx = target.x - root.x;
  let dy = target.y - root.y;
  let d = Math.hypot(dx, dy);
  const maxD = a + b - 1e-4;
  const minD = Math.abs(a - b) + 1e-4;
  if (d < 1e-6) {
    dx = 0;
    dy = -1;
    d = 1;
  }
  const ux = dx / d;
  const uy = dy / d;
  const cd = clamp(d, minD, maxD);
  const end = { x: root.x + ux * cd, y: root.y + uy * cd };
  const cosA = clamp((a * a + cd * cd - b * b) / (2 * a * cd), -1, 1);
  const ang = Math.atan2(uy, ux) + bend * Math.acos(cosA);
  const joint = { x: root.x + Math.cos(ang) * a, y: root.y + Math.sin(ang) * a };
  return { joint, end, clamped: Math.abs(cd - d) > 1e-3 };
}

/**
 * Pure deterministic skeleton.
 * opts: { style, x, y, hgt, facing, phase, distance, idle, reduced, t, look, armMode, crouch, lean }
 *  - `distance` (in figure heights) or `phase` (cycles) puts the rig in walk/run gait (phase 0 is a valid stance);
 *  - omit both (or pass reduced) for a planted idle/neutral stance;
 *  - `idle: true` with a frozen phase adds weight-shift sway without moving the planted feet.
 */
export function actorPose(opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const styleName = ACTOR_STYLES[o.style] ? o.style : 'passerby';
  const st = ACTOR_STYLES[styleName];
  const look = o.look && typeof o.look === 'object' ? o.look : null;
  const build = clamp(num(look && look.build, num(o.build, 1)), 0.75, 1.3);
  const H = clamp(num(o.hgt, 34), 2, 4000);
  const x = num(o.x, 0);
  const y = num(o.y, 0);
  const facing = num(o.facing, 1) < 0 ? -1 : 1;
  const t = clamp(num(o.t, 0), -1e7, 1e7);
  const reduced = !!o.reduced;
  const crouch = clamp(st.crouch + num(o.crouch, 0), 0, 1.25);
  const idleReq = !!o.idle;
  const strideCycle = clamp(num(o.strideCycle, st.strideCycle), 0.05, 8);

  // ── gait state ──────────────────────────────────────────────────────────────
  const hasPhase = has(o.phase);
  const hasDist = has(o.distance);
  const gait = !reduced && (hasPhase || hasDist);
  const cycles = hasPhase ? Number(o.phase) : hasDist ? Number(o.distance) / strideCycle : 0;
  const c = mod1(cycles);
  const duty = st.duty;
  const S = strideCycle * H;
  const L = S * duty;
  const tEff = reduced ? 0 : t;
  const thigh = DIMS.thigh * H;
  const shin = DIMS.shin * H;
  const legLen = thigh + shin;
  const ankleH = DIMS.ankleH * H;
  const torsoLen = DIMS.torso * H;
  const headR = DIMS.headR * H;
  const neck = DIMS.neck * H;
  const upper = DIMS.upperArm * H;
  const fore = DIMS.forearm * H;
  const armLen = upper + fore;
  const footLen = DIMS.footLen * H;
  const liftPx = st.lift * H;

  const footX = [0, 0];
  const lift = [0, 0];
  const planted = [true, true];
  const pitch = [0, 0];
  let hipX = 0;
  let hipY = 0;
  const R = legLen * st.ext;

  if (gait) {
    for (let i = 0; i < 2; i++) {
      const u = mod1(c + (i ? 0.5 : 0));
      if (u < duty) {
        const s = u / duty;
        footX[i] = L * 0.5 - L * s;
        lift[i] = 0;
        planted[i] = true;
        pitch[i] = 0;
      } else {
        const sw = (u - duty) / (1 - duty);
        footX[i] = -L * 0.5 + S * swingEase(sw, 1 - duty) - S * (1 - duty) * sw;
        lift[i] = liftPx * Math.pow(Math.sin(Math.PI * sw), 0.85);
        planted[i] = false;
        pitch[i] = 0.36 * Math.sin(Math.PI * sw);
      }
    }
    hipX = st.hipSway * H * Math.sin(TAU * c + 0.3);
    if (duty < 0.5) {
      // Running: flight phase. Lowest at mid-stance (knee loaded), highest mid-flight; touchdown just reaches.
      const halfL = L * 0.5;
      const constraint = ankleH + Math.sqrt(Math.max(0, R * R - halfL * halfL));
      const bobPx = st.bob * H;
      const base = constraint + bobPx * Math.cos(TAU * duty);
      hipY = base - bobPx * Math.cos(2 * TAU * (c - duty * 0.5));
    } else {
      // Walking: both/one foot planted. The hip sits as high as the most-extended planted leg allows.
      let best = Infinity;
      for (let i = 0; i < 2; i++) {
        if (!planted[i]) continue;
        const dx = footX[i] - hipX;
        best = Math.min(best, ankleH + Math.sqrt(Math.max(0, R * R - dx * dx)));
      }
      hipY = Number.isFinite(best) ? best : ankleH + R;
    }
    if (idleReq && !reduced) {
      hipX += st.idleSway * H * Math.sin(tEff * 1.05 + 0.4);
      hipY -= 0.004 * H * (0.5 - 0.5 * Math.cos(tEff * 1.6));
    }
  } else {
    // Planted idle / reduce-motion neutral stance (both feet grounded, staggered in profile).
    const spread = (st.footSpread !== undefined ? st.footSpread : 0.055) * H * (reduced ? 0.86 : 1);
    footX[0] = spread;
    footX[1] = -spread;
    hipX = reduced ? 0 : st.idleSway * H * Math.sin(tEff * 1.1);
    const Ri = legLen * (1 - 0.2 * clamp(crouch, 0, 1)) * (reduced ? 0.92 : 0.95);
    let best = Infinity;
    for (let i = 0; i < 2; i++) {
      const dx = footX[i] - hipX;
      best = Math.min(best, ankleH + Math.sqrt(Math.max(0, Ri * Ri - dx * dx)));
    }
    hipY = best - 0.003 * H * (reduced ? 0 : 0.5 - 0.5 * Math.cos(tEff * 1.35));
  }
  hipY = Math.max(ankleH + 0.08 * H, hipY);
  if (crouch > 0.5) hipY = Math.min(hipY, (0.398 - 0.006 * (crouch - 0.5)) * H);

  // ── legs (two-bone IK from the hip to each ankle) ───────────────────────────
  const local = { hip: { x: hipX, y: hipY } };
  const legs = [];
  for (let i = 0; i < 2; i++) {
    const target = { x: footX[i], y: ankleH + lift[i] };
    const sol = solveTwoBone({ x: hipX, y: hipY }, target, thigh, shin, 1);
    const ankle = sol.end;
    const sole = lift[i] + 0.012 * H;
    const toe = { x: ankle.x + 0.72 * footLen * Math.cos(pitch[i]), y: sole + 0.72 * footLen * Math.sin(pitch[i]) };
    const heel = { x: ankle.x - 0.30 * footLen, y: sole + 0.12 * footLen * Math.sin(pitch[i]) };
    legs.push({ hip: { x: hipX, y: hipY }, knee: sol.joint, ankle, toe, heel, planted: planted[i], lift: lift[i], pitch: pitch[i], footX: footX[i] });
  }

  // ── torso + stabilised head ─────────────────────────────────────────────────
  const leanTot = st.lean + num(o.lean, 0) + crouch * 1.02;
  const sinL = Math.sin(leanTot);
  const cosL = Math.cos(leanTot);
  const neckBase = { x: hipX + sinL * torsoLen, y: hipY + cosL * torsoLen };
  const headComp = st.headComp;
  const headAng = leanTot * (1 - headComp);
  const headOff = neck + headR * 0.82;
  const headC = { x: neckBase.x + Math.sin(headAng) * headOff, y: neckBase.y + Math.cos(headAng) * headOff };
  const shoulder = { x: hipX + sinL * (torsoLen - DIMS.shoulderDrop * H), y: hipY + cosL * (torsoLen - DIMS.shoulderDrop * H) };
  const perp = { x: cosL, y: -sinL }; // local forward perpendicular to the leaning spine

  // ── arms (IK; gesture overrides on the near arm, both arms for optics / crate) ─
  const armMode = String(o.armMode || (idleReq || !gait ? st.armMode || 'swing' : st.armMode || 'swing'));
  const armSwingOn = gait && !idleReq;
  const arms = [];
  for (let i = 0; i < 2; i++) {
    const phaseLeg = TAU * (c + (i ? 0.5 : 0));
    let sw = armSwingOn ? -Math.sin(phaseLeg) : reduced ? 0 : 0.14 * Math.sin(tEff * 0.9 + i * 1.3);
    let tx = shoulder.x + sw * st.armSwing * 0.105 * H;
    let ty = shoulder.y - armLen * st.armDrop;
    const near = i === 0;
    if (near && armMode === 'wave') {
      const wv = reduced ? 0.3 : Math.sin(tEff * 7.2);
      tx = shoulder.x + 0.115 * H + wv * 0.022 * H;
      ty = shoulder.y + armLen * 0.62 + Math.abs(wv) * 0.008 * H;
    } else if (near && armMode === 'help') {
      tx = shoulder.x + 0.265 * H;
      ty = shoulder.y + 0.012 * H;
    } else if (near && armMode === 'feed') {
      tx = shoulder.x + 0.205 * H;
      ty = shoulder.y - 0.05 * H;
    } else if (near && armMode === 'scout') {
      tx = headC.x + perp.x * headR * 0.95;
      ty = headC.y + headR * 0.42;
    } else if (near && armMode === 'pry') {
      tx = shoulder.x + perp.x * 0.13 * H;
      ty = shoulder.y + perp.y * 0.13 * H - 0.10 * H;
    } else if (armMode === 'optics') {
      tx = headC.x + perp.x * (near ? 0.075 : 0.095) * H;
      ty = headC.y + (near ? 0.005 : -0.012) * H;
    } else if (armMode === 'carryFront') {
      tx = hipX + perp.x * (near ? 0.175 : 0.19) * H;
      ty = hipY + perp.y * (near ? 0.175 : 0.19) * H + torsoLen * (near ? 0.36 : 0.42);
    }
    const sol = solveTwoBone(shoulder, { x: tx, y: ty }, upper, fore, -1);
    arms.push({ shoulder: { x: shoulder.x, y: shoulder.y }, elbow: sol.joint, hand: sol.end });
  }

  // ── page-space projection (x right, y down) ─────────────────────────────────
  const P = (p) => ({ x: x + facing * p.x, y: y - p.y });
  const V = (v) => ({ x: facing * v.x, y: -v.y });
  const hipP = P(local.hip);
  const neckP = P(neckBase);
  const shoulderP = P(shoulder);
  const headP = P(headC);
  const spinePerpP = V(perp);
  const makeLeg = (lg) => ({
    hip: P(lg.hip), knee: P(lg.knee), ankle: P(lg.ankle), heel: P(lg.heel), toe: P(lg.toe),
    planted: lg.planted, lift: lg.lift, pitch: lg.pitch, footX: x + facing * lg.footX,
  });
  const near = makeLeg(legs[0]);
  const far = makeLeg(legs[1]);
  const makeArm = (ar) => ({ shoulder: P(ar.shoulder), elbow: P(ar.elbow), hand: P(ar.hand) });
  const armNear = makeArm(arms[0]);
  const armFar = makeArm(arms[1]);

  // Per-foot contact shadows on the ground plane.
  const footShadows = [];
  for (let i = 0; i < 2; i++) {
    const lg = legs[i];
    const air = liftPx > 1e-6 ? clamp(lg.lift / liftPx, 0, 1) : 0;
    const a = lg.planted ? (i === 0 ? 1 : 0.82) : clamp(0.46 - 0.32 * air, 0.12, 0.46);
    const sc = lg.planted ? 1 : 0.82 - 0.22 * air;
    footShadows.push({
      x: x + facing * lg.footX, y: y + H * 0.008,
      rx: H * (crouch > 0.5 ? 0.14 : 0.118) * sc, ry: H * 0.03 * sc, alpha: a, planted: lg.planted,
    });
  }

  // ── anchors for overlays (eye-shine, binocular glint, pry-bar, visitor clue, props) ──
  const spineMid = P({ x: hipX + sinL * torsoLen * 0.58, y: hipY + cosL * torsoLen * 0.58 });
  const backbone = 0.52;
  const backLocal = { x: hipX + sinL * torsoLen * backbone - perp.x * 0.13 * H * build, y: hipY + cosL * torsoLen * backbone - perp.y * 0.13 * H * build };
  const backP = P(backLocal);
  const binocLocal = { x: headC.x + perp.x * (headR + 0.028 * H), y: headC.y - 0.004 * H };
  const hand0 = arms[0].hand;
  const pryA = { x: hand0.x - perp.x * 0.07 * H, y: hand0.y - perp.y * 0.07 * H + 0.015 * H };
  const pryB = { x: hand0.x + perp.x * 0.19 * H, y: hand0.y + perp.y * 0.19 * H + 0.11 * H };
  const itemLocal = { x: hipX + perp.x * 0.20 * H, y: hipY + perp.y * 0.20 * H + torsoLen * 0.36 };
  const anchors = {
    head: { x: headP.x, y: headP.y, r: headR },
    eye: { x: headP.x + facing * headR * 0.36, y: headP.y - headR * 0.02 },
    hat: { x: headP.x, y: headP.y, r: headR },
    shoulderNear: shoulderP,
    shoulderFar: shoulderP,
    handNear: armNear.hand,
    handFar: armFar.hand,
    elbowNear: armNear.elbow,
    elbowFar: armFar.elbow,
    core: { x: spineMid.x, y: spineMid.y },
    back: backP,
    binoc: P(binocLocal),
    buckle: P({ x: hipX + perp.x * 0.065 * H, y: hipY + perp.y * 0.065 * H + 0.02 * H }),
    pry: { x1: P(pryA).x, y1: P(pryA).y, x2: P(pryB).x, y2: P(pryB).y },
    item: P(itemLocal),
    hipFront: P({ x: hipX + perp.x * 0.09 * H, y: hipY + perp.y * 0.09 * H }),
  };

  // Bounding extent in page space (used by tests to prove the rig stays inside the CAM-01 vision rects).
  const hatTop = look && look.hat && look.hat !== 'none' ? headR * 0.2 : 0;
  let top = Math.min(headP.y - headR - hatTop, armNear.hand.y - 0.03 * H, armFar.hand.y - 0.03 * H, armNear.elbow.y, armFar.elbow.y);
  let bottom = y + H * 0.035;
  let left = Math.min(headP.x - headR, armNear.hand.x, armFar.hand.x, near.toe.x, far.toe.x, near.heel.x, far.heel.x) - 0.02 * H;
  let right = Math.max(headP.x + headR, armNear.hand.x, armFar.hand.x, near.toe.x, far.toe.x, near.heel.x, far.heel.x) + 0.02 * H;
  if (look && look.item === 'pry') {
    top = Math.min(top, anchors.pry.y1, anchors.pry.y2);
    left = Math.min(left, anchors.pry.x1, anchors.pry.x2);
    right = Math.max(right, anchors.pry.x1, anchors.pry.x2);
  }
  if (look && look.item === 'crate') {
    top = Math.min(top, anchors.item.y - 0.13 * H);
    left = Math.min(left, anchors.item.x - 0.17 * H);
    right = Math.max(right, anchors.item.x + 0.17 * H);
  }

  // Torso widths (page px).
  const hipBase = { x: hipP.x, y: hipP.y };
  const spine = {
    base: hipBase, top: neckP, perp: spinePerpP, dir: V({ x: sinL, y: cosL }),
    halfHip: 0.074 * H * build, halfChest: 0.094 * H * build, halfShoulder: 0.074 * H * build,
    len: torsoLen,
  };

  return {
    style: styleName, x, y, hgt: H, facing, phase: reduced ? 0 : c, cycles, gait, walking: gait, idle: !gait || idleReq,
    reduced, crouch, lean: leanTot, build, armMode,
    duty, strideCycle, stridePx: S, stepPx: L,
    hip: hipP, neck: neckP, head: { x: headP.x, y: headP.y, r: headR }, headAngle: headAng,
    spine, shinLen: shin, thighLen: thigh, upperArmLen: upper, foreArmLen: fore, ankleH, armLen, footLen,
    near, far, armNear, armFar, footShadows, anchors,
    extent: { left, right, top, bottom },
  };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, rad);
  else ctx.rect(x, y, w, h);
}

/**
 * Canvas 2D painter for an `actorPose` skeleton.
 * opts: { color, shadow, rim, alpha, mode, P, T, look } — same surface the old paintFigure accepted.
 */
export function paintActor(ctx, pose, opts = {}) {
  if (!ctx || !pose) return pose;
  const o = opts && typeof opts === 'object' ? opts : {};
  const H = pose.hgt;
  const mode = o.mode || 'DAY';
  const color = o.color || '#0a0d12';
  const shadow = o.shadow || 'rgba(0,0,0,0.35)';
  const rim = o.rim || null;
  const alpha = clamp(num(o.alpha, 1), 0, 1);
  const P = o.P || {};
  const T = o.T || {};
  const look = o.look && typeof o.look === 'object' ? o.look : null;
  const build = pose.build || 1;
  const f = pose.facing;
  const farCol = withAlpha(color, 0.56);
  const farDeep = withAlpha(color, 0.42);
  const gleam = rim || (P.glow && String(P.glow)) || color;
  const dark = P.dark || shadow;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // per-foot contact shadows (ground plane)
  for (const s of pose.footShadows) {
    ctx.fillStyle = withAlpha(shadow, s.alpha);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, TAU);
    ctx.fill();
  }

  // thermal bloom + retro-reflective IR hotspot at the body core
  if (mode === 'THERMAL') {
    const c = pose.anchors.core;
    const g = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, H * 1.45);
    g.addColorStop(0, withAlpha(T.thermalWarm || P.glow || '#ffb020', 0.5));
    g.addColorStop(1, withAlpha(T.thermalWarm || P.glow || '#ffb020', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y, H * 1.45, 0, TAU);
    ctx.fill();
  }
  // S73: IR illuminator hotspot — the retro-reflective body core catches the camera's own IR lamp
  if (mode === 'NV' && !o.noIr) {
    const c = pose.anchors.core;
    const g = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, H * 1.15);
    g.addColorStop(0, withAlpha(T.flash || '#ffffff', 0.4));
    g.addColorStop(0.35, withAlpha(T.flash || '#ffffff', 0.16));
    g.addColorStop(1, withAlpha(T.flash || '#ffffff', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y, H * 1.15, 0, TAU);
    ctx.fill();
  }

  const seg = (a, b, w, col) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(0.9, w);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };
  const hand = (p, col, r) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();
  };
  const foot = (lg, col) => {
    seg(lg.heel, lg.toe, H * 0.048 * build, col);
  };

  // ── far arm (behind torso) ──
  {
    const a = pose.armFar;
    seg(a.shoulder, a.elbow, H * 0.058 * build, farDeep);
    seg(a.elbow, a.hand, H * 0.047 * build, farDeep);
    hand(a.hand, farDeep, H * 0.028 * build);
  }

  // ── far leg + foot ──
  {
    const lg = pose.far;
    seg(lg.hip, lg.knee, H * 0.076 * build, farCol);
    seg(lg.knee, lg.ankle, H * 0.053 * build, farCol);
    foot(lg, farDeep);
  }

  // ── near leg + foot ──
  {
    const lg = pose.near;
    seg(lg.hip, lg.knee, H * 0.084 * build, color);
    seg(lg.knee, lg.ankle, H * 0.058 * build, color);
    foot(lg, withAlpha(color, 0.94));
  }

  // hip / pelvis mass
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(pose.hip.x, pose.hip.y, H * 0.08 * build, 0, TAU);
  ctx.fill();

  // soft daylight key light (no floodlight rim needed): a faint edge highlight gives the flat silhouette form.
  // NV / THERMAL frames keep their sensor look untouched (rim always set there, or mode is neither DAY/PATROL).
  const soft = !rim && (mode === 'DAY' || mode === 'PATROL') && P.glow ? withAlpha(P.glow, 0.36) : null;
  const formHi = rim || soft;

  // ── back-mounted props (drawn before the torso so they sit behind the body) ──
  const item = (look && look.item) || (o.bundle ? 'bundle' : 'none');
  const bk = pose.anchors.back;
  if (item === 'bundle' || item === 'pack') {
    const isPack = item === 'pack';
    const w = (isPack ? 0.15 : 0.13) * H * build;
    const h = (isPack ? 0.21 : 0.17) * H * build;
    const bx = bk.x - f * w * 0.10;
    const by = bk.y - h * 0.42;
    ctx.fillStyle = withAlpha(color, 0.8);
    roundRectPath(ctx, bx - w * 0.5, by, w, h, w * 0.3);
    ctx.fill();
    // flap + strap across the chest
    ctx.fillStyle = farDeep;
    roundRectPath(ctx, bx - w * 0.42, by + h * 0.05, w * 0.84, h * 0.3, w * 0.22);
    ctx.fill();
    ctx.strokeStyle = withAlpha(color, 0.8);
    ctx.lineWidth = Math.max(1, H * 0.022);
    ctx.beginPath();
    ctx.moveTo(bx + f * w * 0.32, by + h * 0.18);
    ctx.lineTo(pose.armNear.shoulder.x + f * H * 0.06, pose.armNear.shoulder.y + H * 0.105);
    ctx.stroke();
    if (formHi) {
      ctx.strokeStyle = withAlpha(formHi, 0.45);
      ctx.lineWidth = Math.max(1, H * 0.013);
      ctx.beginPath();
      ctx.moveTo(bx - f * w * 0.38, by + h * 0.12);
      ctx.quadraticCurveTo(bx - f * w * 0.42, by + h * 0.02, bx - f * w * 0.04, by + h * 0.01);
      ctx.stroke();
    }
  } else if (item === 'sack') {
    ctx.fillStyle = withAlpha(color, 0.8);
    ctx.beginPath();
    ctx.ellipse(bk.x - f * H * 0.03, bk.y + H * 0.03, H * 0.11 * build, H * 0.135 * build, f * 0.15, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bk.x + f * H * 0.005, bk.y - H * 0.09);
    ctx.lineTo(bk.x - f * H * 0.045, bk.y - H * 0.15);
    ctx.lineTo(bk.x + f * H * 0.06, bk.y - H * 0.13);
    ctx.closePath();
    ctx.fill();
  } else if (item === 'forage') {
    // a small satchel at the lower back with two short sprigs tucked in — kept below shoulder height so it
    // never reads as a raised hand next to the visitor's waving arm
    const w = 0.125 * H * build;
    const h = 0.12 * H * build;
    const bx = bk.x - f * H * 0.015;
    const by = bk.y + H * 0.045;
    ctx.strokeStyle = withAlpha(rim || color, 0.8);
    ctx.lineWidth = Math.max(1, H * 0.02);
    for (let i = 0; i < 2; i++) {
      const sgn = i ? 1 : -0.8;
      ctx.beginPath();
      ctx.moveTo(bx + sgn * H * 0.015 * f, by);
      ctx.quadraticCurveTo(bx + sgn * H * 0.055 * f, by - H * 0.045, bx + sgn * H * 0.075 * f, by - H * 0.085);
      ctx.stroke();
    }
    ctx.fillStyle = withAlpha(color, 0.8);
    roundRectPath(ctx, bx - w * 0.5, by - h * 0.25, w, h, w * 0.34);
    ctx.fill();
    ctx.fillStyle = farDeep;
    roundRectPath(ctx, bx - w * 0.36, by - h * 0.12, w * 0.72, h * 0.16, w * 0.12);
    ctx.fill();
  }

  // ── torso (tapered, leaning; chest biased toward the facing direction) ──
  {
    const sp = pose.spine;
    const px = sp.perp.x;
    const py = sp.perp.y;
    const rings = [
      [-0.06, sp.halfHip * 0.94, 0],
      [0.26, sp.halfChest * 0.98, 0.008],
      [0.62, sp.halfChest, 0.012],
      [0.88, sp.halfShoulder * 1.05, 0.004],
      [1.0, sp.halfShoulder * 0.66, 0],
    ];
    const ax = sp.base.x + (sp.top.x - sp.base.x) * 0.5;
    const ay = sp.base.y + (sp.top.y - sp.base.y) * 0.5;
    const tx = sp.top.x;
    const ty = sp.top.y;
    const bx = sp.base.x;
    const by = sp.base.y;
    const ringPts = rings.map(([tt, hw, bias]) => {
      const cx = tt <= 0.5 ? bx + (ax - bx) * (tt / 0.5) : ax + (tx - ax) * ((tt - 0.5) / 0.5);
      const cy = tt <= 0.5 ? by + (ay - by) * (tt / 0.5) : ay + (ty - ay) * ((tt - 0.5) / 0.5);
      const ox = px * (bias * H * build);
      const oy = py * (bias * H * build);
      return {
        px: cx + ox + px * hw, py: cy + oy + py * hw,
        qx: cx + ox - px * hw, qy: cy + oy - py * hw,
      };
    });
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, H * 0.02);
    ctx.beginPath();
    ctx.moveTo(ringPts[0].px, ringPts[0].py);
    for (let i = 1; i < ringPts.length; i++) ctx.lineTo(ringPts[i].px, ringPts[i].py);
    for (let i = ringPts.length - 1; i >= 0; i--) ctx.lineTo(ringPts[i].qx, ringPts[i].qy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (rim) {
      ctx.strokeStyle = withAlpha(rim, 0.55);
      ctx.lineWidth = Math.max(1, H * 0.016);
      ctx.beginPath();
      ctx.moveTo(ringPts[3].qx, ringPts[3].qy);
      ctx.lineTo(ringPts[2].qx, ringPts[2].qy);
      ctx.lineTo(ringPts[1].qx, ringPts[1].qy);
      ctx.lineTo(ringPts[0].qx, ringPts[0].qy);
      ctx.stroke();
    } else if (soft) {
      // daylight form light: top of the shoulders / chest edge
      ctx.strokeStyle = soft;
      ctx.lineWidth = Math.max(1, H * 0.013);
      ctx.beginPath();
      ctx.moveTo(ringPts[4].qx, ringPts[4].qy);
      ctx.lineTo(ringPts[3].px, ringPts[3].py);
      ctx.lineTo(ringPts[2].px, ringPts[2].py);
      ctx.lineTo(ringPts[1].px, ringPts[1].py);
      ctx.stroke();
    }
  }

  // neck + head
  seg(pose.neck, pose.head, H * 0.042 * build, color);
  {
    const hd = pose.head;
    const r = hd.r;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(hd.x, hd.y + r * 0.02, r * 0.88, r, 0, 0, TAU);
    ctx.fill();
    if (rim) {
      ctx.strokeStyle = withAlpha(rim, 0.8);
      ctx.lineWidth = Math.max(1, H * 0.018);
      ctx.beginPath();
      ctx.arc(hd.x, hd.y + r * 0.02, r * 0.86, -Math.PI * 0.82, -Math.PI * 0.18);
      ctx.stroke();
    } else if (soft) {
      ctx.strokeStyle = soft;
      ctx.lineWidth = Math.max(1, H * 0.014);
      ctx.beginPath();
      ctx.arc(hd.x, hd.y + r * 0.02, r * 0.86, -Math.PI * 0.86, -Math.PI * 0.2);
      ctx.stroke();
    }
    // hat / hood from the visitor look
    const hat = (look && look.hat) || 'none';
    if (hat !== 'none') {
      ctx.fillStyle = color;
      ctx.strokeStyle = withAlpha(rim || color, 0.55);
      ctx.lineWidth = Math.max(1, H * 0.015);
      if (hat === 'scarf') {
        roundRectPath(ctx, hd.x - r * 1.04, hd.y - r * 0.42, r * 2.08, r * 0.38, r * 0.16);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(hd.x - f * r * 0.9, hd.y - r * 0.2);
        ctx.lineTo(hd.x - f * r * 1.95, hd.y + r * 0.5);
        ctx.lineTo(hd.x - f * r * 1.52, hd.y + r * 0.7);
        ctx.lineTo(hd.x - f * r * 0.78, hd.y + r * 0.06);
        ctx.closePath();
        ctx.fill();
      } else if (hat === 'cap') {
        ctx.beginPath();
        ctx.arc(hd.x, hd.y - r * 0.18, r * 1.03, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        if (f > 0) ctx.fillRect(hd.x - r * 0.1, hd.y - r * 0.34, r * 1.7, r * 0.22);
        else ctx.fillRect(hd.x - r * 1.6, hd.y - r * 0.34, r * 1.7, r * 0.22);
      } else if (hat === 'brim') {
        ctx.beginPath();
        ctx.ellipse(hd.x, hd.y - r * 0.28, r * 1.72, r * 0.27, 0, 0, TAU);
        ctx.fill();
        roundRectPath(ctx, hd.x - r * 0.8, hd.y - r * 1.16, r * 1.6, r * 0.94, r * 0.28);
        ctx.fill();
      } else if (hat === 'hood') {
        ctx.beginPath();
        ctx.arc(hd.x, hd.y - r * 0.04, r * 1.28, Math.PI * 0.94, Math.PI * 0.06, false);
        ctx.lineTo(hd.x + r * 1.2, hd.y + r * 0.88);
        ctx.lineTo(hd.x - r * 1.2, hd.y + r * 0.88);
        ctx.closePath();
        ctx.fill();
      }
      if (rim || soft) {
        ctx.strokeStyle = rim ? withAlpha(rim, 0.6) : soft;
        ctx.lineWidth = Math.max(1, H * (rim ? 0.015 : 0.012));
        ctx.beginPath();
        ctx.moveTo(hd.x - r * (hat === 'hood' ? 0.9 : 0.7), hd.y - r * (hat === 'hood' ? 0.95 : 0.6));
        ctx.quadraticCurveTo(hd.x, hd.y - r * (hat === 'hood' ? 1.5 : 1.22), hd.x + r * 0.8, hd.y - r * 0.5);
        ctx.stroke();
      }
    }
  }

  // ── near arm (in front of torso) ──
  {
    const a = pose.armNear;
    seg(a.shoulder, a.elbow, H * 0.062 * build, color);
    seg(a.elbow, a.hand, H * 0.05 * build, color);
    hand(a.hand, color, H * 0.03 * build);
  }

  // ── held / belt props in front ──
  if (item === 'basket') {
    const bx = pose.hip.x - f * H * 0.075;
    const by = pose.hip.y + H * 0.07;
    ctx.strokeStyle = withAlpha(rim || color, 0.75);
    ctx.lineWidth = Math.max(1, H * 0.022);
    ctx.beginPath();
    ctx.arc(bx, by, H * 0.065, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = farCol;
    roundRectPath(ctx, bx - H * 0.085, by - H * 0.005, H * 0.17, H * 0.115, H * 0.022);
    ctx.fill();
  } else if (item === 'toolroll') {
    ctx.fillStyle = farCol;
    roundRectPath(ctx, pose.hip.x - f * H * 0.15 - H * 0.15, pose.hip.y - H * 0.035, H * 0.30, H * 0.085, H * 0.03);
    ctx.fill();
    ctx.fillStyle = withAlpha(gleam, 0.8);
    ctx.fillRect(pose.hip.x - f * H * 0.15 - H * 0.06, pose.hip.y - H * 0.035, Math.max(1, H * 0.016), H * 0.085);
    ctx.fillRect(pose.hip.x - f * H * 0.15 + H * 0.055, pose.hip.y - H * 0.035, Math.max(1, H * 0.016), H * 0.085);
  } else if (item === 'crate') {
    const c = pose.anchors.item;
    const w = H * 0.31;
    const h = H * 0.23;
    ctx.fillStyle = farCol;
    roundRectPath(ctx, c.x - w * 0.5, c.y - h * 0.62, w, h, H * 0.018);
    ctx.fill();
    ctx.strokeStyle = withAlpha(dark, 0.65);
    ctx.lineWidth = Math.max(1, H * 0.016);
    ctx.beginPath();
    ctx.moveTo(c.x - w * 0.5, c.y - h * 0.12);
    ctx.lineTo(c.x + w * 0.5, c.y - h * 0.12);
    ctx.moveTo(c.x - w * 0.18, c.y - h * 0.62);
    ctx.lineTo(c.x - w * 0.18, c.y + h * 0.38);
    ctx.stroke();
  } else if (item === 'pry') {
    const pr = pose.anchors.pry;
    seg({ x: pr.x1, y: pr.y1 }, { x: pr.x2, y: pr.y2 }, H * 0.042, withAlpha(rim || color, 0.92));
    ctx.strokeStyle = withAlpha(gleam, 0.85);
    ctx.lineWidth = Math.max(1, H * 0.016);
    ctx.beginPath();
    ctx.moveTo(pr.x1 + (pr.x2 - pr.x1) * 0.15, pr.y1 + (pr.y2 - pr.y1) * 0.15 - H * 0.012);
    ctx.lineTo(pr.x2 - H * 0.012, pr.y2 - H * 0.015);
    ctx.stroke();
  }

  // binoculars held to the eyes (observer)
  if (pose.armMode === 'optics') {
    const b = pose.anchors.binoc;
    const w = H * 0.045;
    const h = H * 0.038;
    ctx.fillStyle = withAlpha(color, 0.95);
    roundRectPath(ctx, b.x - w * 1.15, b.y - h * 0.5, w, h, w * 0.35);
    ctx.fill();
    roundRectPath(ctx, b.x + w * 0.15, b.y - h * 0.5, w, h, w * 0.35);
    ctx.fill();
    ctx.fillStyle = withAlpha(gleam, 0.35);
    ctx.fillRect(b.x + (f > 0 ? w * 0.65 : -w * 1.65), b.y - h * 0.34, w * 0.35, h * 0.68);
  }

  ctx.restore();
  return pose;
}

