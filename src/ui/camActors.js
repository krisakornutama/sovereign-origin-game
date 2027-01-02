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
  thigh: 0.235, shin: 0.235, ankleH: 0.045, torso: 0.325, headR: 0.088, neck: 0.012,
  upperArm: 0.155, forearm: 0.145, shoulderDrop: 0.035, footLen: 0.105,
};

/** Gait foot roll (radians, +toe-up): heel strike → flat stance → heel-off (toe stays down, heel rises). */
function stancePitch(s) {
  if (s < 0.16) return 0.24 * (1 - smooth01(s / 0.16));
  if (s < 0.58) return 0;
  return -0.56 * smooth01((s - 0.58) / 0.42);
}
/** Swing foot pitch: toe-off continues from the heel-off angle, hangs toe-down, then toes up for the next strike. */
function swingPitch(sw) {
  if (sw < 0.35) return -0.56 + 0.34 * smooth01(sw / 0.35);
  if (sw < 0.8) return -0.22 + 0.44 * smooth01((sw - 0.35) / 0.45);
  return 0.22 + 0.02 * smooth01((sw - 0.8) / 0.2);
}
function smooth01(u) {
  const t = clamp(u, 0, 1);
  return t * t * (3 - 2 * t);
}

// Style table: gait parameters are dimensionless (strideCycle in H, lift/bob in H).
export const ACTOR_STYLES = Object.freeze({
  passerby: { duty: 0.34, strideCycle: 1.70, lift: 0.10, ext: 0.96, bob: 0.028, lean: 0.15, crouch: 0, headComp: 0.72, armDrop: 0.52, armSwing: 1.0, hipSway: 0.008, idleSway: 0.01 },
  visitor: { duty: 0.62, strideCycle: 0.425, lift: 0.022, ext: 0.975, bob: 0.012, lean: 0.035, crouch: 0, headComp: 0.85, armDrop: 0.8, armSwing: 0.42, hipSway: 0.004, idleSway: 0.009, footSpread: 0.055 },
  observer: { duty: 0.62, strideCycle: 1.0, lift: 0.03, ext: 0.975, bob: 0.01, lean: 0.03, crouch: 0, headComp: 0.85, armDrop: 0.8, armSwing: 0.3, hipSway: 0.004, idleSway: 0.006, footSpread: 0.06, armMode: 'optics' },
  intruder: { duty: 0.36, strideCycle: 1.50, lift: 0.075, ext: 0.93, bob: 0.010, lean: 0.06, crouch: 1.0, headComp: 0.52, armDrop: 0.46, armSwing: 0.7, hipSway: 0.004, idleSway: 0.004, footSpread: 0.085, armMode: 'pry' },
  thermalSecond: { duty: 0.36, strideCycle: 1.50, lift: 0.06, ext: 0.93, bob: 0.010, lean: 0.08, crouch: 0.92, headComp: 0.52, armDrop: 0.46, armSwing: 0.55, hipSway: 0.003, idleSway: 0.004, footSpread: 0.08, armMode: 'pry' },
  // P4F: relaxed adult walk — higher swing-foot lift, larger arm swing that bends the elbow on the forward swing,
  // a slight torso rock on every step (gaitPitch) with the head kept level.
  stroller: { duty: 0.60, strideCycle: 0.92, lift: 0.07, ext: 0.975, bob: 0.018, lean: 0.08, crouch: 0, headComp: 0.82, armDrop: 0.76, armSwing: 0.9, hipSway: 0.007, idleSway: 0.007, footSpread: 0.05, gaitPitch: 0.02 },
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
        pitch[i] = stancePitch(s);
      } else {
        const sw = (u - duty) / (1 - duty);
        footX[i] = -L * 0.5 + S * swingEase(sw, 1 - duty) - S * (1 - duty) * sw;
        lift[i] = liftPx * Math.pow(Math.sin(Math.PI * sw), 0.85);
        planted[i] = false;
        pitch[i] = swingPitch(sw);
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
    const hx = ankle.x - 0.30 * footLen;
    const tx = ankle.x + 0.72 * footLen;
    const fp = pitch[i];
    // Foot roll: +pitch pivots on the heel (heel strike, toe up); -pitch pivots on the toe (heel-off, heel up).
    // heel.x never depends on pitch, so the planted-foot world lock (near.heel.x) stays exact.
    const toe = fp >= 0
      ? { x: tx, y: sole + 0.72 * footLen * Math.sin(fp) }
      : { x: tx, y: sole };
    const heel = fp >= 0
      ? { x: hx, y: sole }
      : { x: hx, y: sole + 0.62 * footLen * Math.sin(-fp) };
    legs.push({ hip: { x: hipX, y: hipY }, knee: sol.joint, ankle, toe, heel, planted: planted[i], lift: lift[i], pitch: fp, footX: footX[i] });
  }

  // ── torso + stabilised head ─────────────────────────────────────────────────
  // P4F: while walking the torso rocks slightly twice per gait cycle (once per step); the head stays level.
  const gaitRock = gait && !idleReq && st.gaitPitch ? st.gaitPitch * Math.sin(TAU * 2 * c + 0.5) : 0;
  const leanTot = st.lean + num(o.lean, 0) + crouch * 1.02 + gaitRock;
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
    // Counter-swing: the near arm is fully back at the near heel strike (c = 0) and fully forward at the far
    // heel strike (c = 0.5), opposite its same-side leg; the forward swing lifts the hand slightly.
    let sw = armSwingOn ? -Math.cos(phaseLeg) : reduced ? 0 : 0.14 * Math.sin(tEff * 0.9 + i * 1.3);
    // P4F: the forward-swinging arm bends at the elbow and lifts the hand; the back swing stays almost straight.
    const fwdSwing = armSwingOn ? Math.max(0, sw) : 0;
    let tx = shoulder.x + sw * st.armSwing * (0.112 - 0.022 * fwdSwing) * H;
    let ty = shoulder.y - armLen * (st.armDrop - 0.11 * fwdSwing * st.armSwing);
    const near = i === 0;
    if (near && armMode === 'wave') {
      // open-hand greeting beside the face: hand waves at cheek height, clear of the nose, elbow at shoulder level
      const wv = reduced ? 0.3 : Math.sin(tEff * 7.2);
      tx = shoulder.x + 0.072 * H + wv * 0.018 * H;
      ty = shoulder.y + 0.105 * H + Math.abs(wv) * 0.006 * H;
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
    halfHip: 0.082 * H * build, halfChest: 0.104 * H * build, halfShoulder: 0.112 * H * build,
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

// ── P3R: realistic human painter ──────────────────────────────────────────────
// Each style is painted from a material palette: { c: day colour, t: thermal emission 0..1, n: NV reflectance 0..1 }.
// Modes grade the same materials: DAY = natural sun-lit cloth / skin / hair with a lit side and a core shadow;
// night DAY = cool moonlit grade; NV = green monochrome luminance map (IR hotspot stays on the body core);
// THERMAL = hot core and face, warm limbs, cooler boots. Limbs are tapered with a highlight + shadow strip,
// the torso has a lit contour and back-side core shadow, and the figure casts a ground shadow.

const LIGHT = { x: -0.34, y: -0.94 };
const C_SUN = [255, 245, 224];
const C_SHADE = [14, 20, 32];
const C_NIGHT_LO = [20, 26, 42];
const C_NIGHT_HI = [160, 178, 206];
const C_NV_LO = [8, 22, 16];
const C_WHITE_HOT = [255, 246, 224];

function parseCol(s) {
  const str = String(s || '').trim();
  if (str.charAt(0) === '#') {
    let x = str.slice(1);
    if (x.length === 3) x = x.charAt(0) + x.charAt(0) + x.charAt(1) + x.charAt(1) + x.charAt(2) + x.charAt(2);
    const n = parseInt(x.slice(0, 6), 16);
    if (Number.isFinite(n)) return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = str.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map((v) => parseFloat(v));
    if (p.length >= 3) return [p[0], p[1], p[2]];
  }
  return null;
}
const rgbCss = (c) => `rgb(${Math.round(clamp(c[0], 0, 255))},${Math.round(clamp(c[1], 0, 255))},${Math.round(clamp(c[2], 0, 255))})`;
const mixC = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lumC = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

/** Multiply an existing rgba/rgb/hex colour's own alpha by k. */
function fade(color, k) {
  const c = String(color || '').trim();
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map((v) => parseFloat(v));
    const a = p.length >= 4 ? clamp(p[3] * k, 0, 1) : clamp(k, 0, 1);
    return `rgba(${p[0]},${p[1]},${p[2]},${a})`;
  }
  return withAlpha(c, clamp(k, 0, 1));
}

const MAT = (c, t, n) => ({ c, t, n });

function actorMaterials(style, look) {
  const hat =
    (look && look.hat) ||
    (style === 'worker' || style === 'observer' ? 'cap' : style === 'intruder' || style === 'thermalSecond' ? 'hood' : 'none');
  const item = (look && look.item) || 'none';
  const pal = {
    skin: MAT('#c8916a', 0.95, 0.74), hair: MAT('#2c211b', 0.4, 0.16),
    coat: MAT('#4f6b82', 0.8, 0.52), pants: MAT('#77664a', 0.56, 0.38), shoe: MAT('#3a2b20', 0.3, 0.2),
    hat: MAT('#7a6a54', 0.46, 0.42), prop: MAT('#b08a58', 0.44, 0.54), metal: MAT('#9aa4ae', 0.32, 0.86),
    strap: MAT('#5b452e', 0.42, 0.34), vest: MAT('#c6d63a', 0.74, 0.92), stripe: MAT('#e6edee', 0.62, 0.97),
    glove: null, sprig: MAT('#5e7a3d', 0.4, 0.5), accent: MAT('#c9a13f', 0.5, 0.56),
  };
  if (style === 'visitor') {
    if (hat === 'scarf') { pal.coat = MAT('#9a4f3d', 0.82, 0.48); pal.pants = MAT('#5d4b3f', 0.58, 0.36); pal.hat = MAT('#d1a642', 0.52, 0.62); pal.accent = MAT('#7d3a2c', 0.6, 0.4); }
    else if (hat === 'cap') { pal.coat = MAT('#3f7a6d', 0.8, 0.52); pal.pants = MAT('#4a505c', 0.56, 0.36); pal.hat = MAT('#2c4763', 0.48, 0.38); }
    else if (hat === 'brim') { pal.coat = MAT('#b08a58', 0.8, 0.6); pal.pants = MAT('#5f6a4c', 0.56, 0.38); pal.hat = MAT('#94744a', 0.46, 0.5); }
    else if (hat === 'hood') { pal.coat = MAT('#4b505d', 0.78, 0.42); pal.pants = MAT('#3d4049', 0.56, 0.32); pal.hat = MAT('#3f4450', 0.46, 0.36); }
    else { pal.coat = MAT('#7d6a50', 0.8, 0.5); pal.pants = MAT('#4f5b6a', 0.56, 0.36); pal.hat = MAT('#7d6a50', 0.46, 0.42); }
    pal.prop = item === 'toolroll' ? MAT('#7c5b3b', 0.42, 0.42)
      : item === 'crate' ? MAT('#a27b4b', 0.4, 0.58)
      : item === 'pack' ? MAT('#6f7250', 0.44, 0.48)
      : item === 'sack' ? MAT('#9c8660', 0.42, 0.55)
      : MAT('#aa8150', 0.44, 0.56);
    if (hat === 'hood') pal.skin = MAT('#b17f5b', 0.95, 0.68);
  } else if (style === 'observer') {
    pal.coat = MAT('#2f3a4d', 0.76, 0.36); pal.pants = MAT('#252b35', 0.54, 0.24); pal.hat = MAT('#1f2632', 0.42, 0.28);
    pal.shoe = MAT('#1b1b1e', 0.28, 0.14); pal.skin = MAT('#c08d67', 0.95, 0.72); pal.hair = MAT('#241d19', 0.4, 0.14);
  } else if (style === 'intruder' || style === 'thermalSecond') {
    // dark but real cloth colours (olive-brown work jacket, slate-blue trousers, dark knit cap + boots)
    pal.coat = style === 'thermalSecond' ? MAT('#5a5140', 0.82, 0.34) : MAT('#5a4e38', 0.82, 0.32);
    pal.pants = MAT('#3c4a63', 0.58, 0.24); pal.hat = MAT('#332f3d', 0.5, 0.28); pal.shoe = MAT('#32261d', 0.28, 0.12);
    pal.skin = MAT('#b98663', 0.96, 0.66); pal.hair = MAT('#181513', 0.4, 0.1); pal.glove = MAT('#191b1f', 0.34, 0.16);
  } else if (style === 'worker') {
    pal.coat = MAT('#55614a', 0.82, 0.44); pal.pants = MAT('#3d4a5e', 0.58, 0.32); pal.hat = MAT('#5d6a4c', 0.48, 0.44);
    pal.shoe = MAT('#33261c', 0.3, 0.18); pal.skin = MAT('#c48e65', 0.95, 0.72);
  } else if (style === 'nightFigure') {
    pal.coat = MAT('#6b7482', 0.74, 0.44); pal.pants = MAT('#3b414b', 0.54, 0.28); pal.skin = MAT('#d9c2a6', 0.94, 0.82);
    pal.hair = MAT('#2b2b30', 0.4, 0.16); pal.shoe = MAT('#2a2c32', 0.28, 0.14);
  }
  return { hat, item, pal };
}

/** Per-figure mode environment (grading stops); night is detected from the DAY palette sky, absent in rig sheets. */
function actorEnv(mode, P, T) {
  const thermal = mode === 'THERMAL';
  const nv = mode === 'NV';
  let night = false;
  if (!thermal && !nv) {
    const sky = parseCol(P.skyTop);
    night = !!sky && lumC(sky) < 96;
  }
  return {
    thermal, nv, night,
    sun: C_SUN, shade: C_SHADE, white: C_WHITE_HOT,
    nvLo: C_NV_LO, nvHi: parseCol(P.hot) || [176, 222, 200],
    nightLo: C_NIGHT_LO, nightHi: C_NIGHT_HI,
    tCool: parseCol(T.thermalCool) || parseCol(T.thermalCold) || parseCol(P.cold) || [43, 63, 122],
    tWarm: parseCol(T.thermalWarm) || parseCol(P.glow) || [200, 100, 42],
    tHot: parseCol(T.thermalHot) || parseCol(P.hot) || [255, 210, 122],
  };
}

function thermalAt(v, env) {
  if (v < 0.34) return mixC(env.tCool, env.tWarm, v / 0.34);
  if (v < 0.8) return mixC(env.tWarm, env.tHot, (v - 0.34) / 0.46);
  return mixC(env.tHot, env.white, clamp((v - 0.8) / 0.22, 0, 1));
}

/** Grade one material into { base, hi, lo } CSS colours for the current mode; k dims far limbs. */
function matTone(mat, k, env) {
  let base;
  let hi;
  let lo;
  if (env.thermal) {
    base = thermalAt(clamp(mat.t * k, 0, 1), env);
    hi = mixC(base, env.white, 0.34);
    lo = mixC(base, env.tCool, 0.42);
  } else if (env.nv) {
    const v = clamp((0.07 + 0.93 * Math.pow(mat.n, 0.92)) * k, 0.04, 1);
    base = mixC(env.nvLo, env.nvHi, v);
    hi = mixC(base, [228, 255, 236], 0.34);
    lo = mixC(base, env.nvLo, 0.5);
  } else {
    base = parseCol(mat.c) || [128, 128, 128];
    if (env.night) base = mixC(env.nightLo, env.nightHi, clamp(lumC(base) / 255, 0, 1));
    if (k !== 1) base = mixC(base, env.shade, clamp(1 - k, 0, 1));
    hi = env.night ? mixC(base, env.nightHi, 0.36) : mixC(base, env.sun, 0.34);
    lo = env.night ? mixC(base, env.nightLo, 0.58) : mixC(base, env.shade, 0.46);
  }
  return { base: rgbCss(base), hi: rgbCss(hi), lo: rgbCss(lo) };
}

/** Tapered limb segment (quad + optional joint cap) with a lit strip and a core-shadow strip. */
function paintLimb(ctx, a, b, wa, wb, c, shade, joint) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.fillStyle = c.base;
  ctx.beginPath();
  ctx.moveTo(a.x + nx * wa, a.y + ny * wa);
  ctx.lineTo(b.x + nx * wb, b.y + ny * wb);
  ctx.lineTo(b.x - nx * wb, b.y - ny * wb);
  ctx.lineTo(a.x - nx * wa, a.y - ny * wa);
  ctx.closePath();
  ctx.fill();
  if (joint) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, wb, 0, TAU);
    ctx.fill();
  }
  const s = nx * LIGHT.x + ny * LIGHT.y >= 0 ? 1 : -1;
  ctx.lineCap = 'round';
  if (shade) {
    ctx.strokeStyle = c.lo;
    ctx.lineWidth = Math.max(0.8, (wa + wb) * 0.42);
    ctx.beginPath();
    ctx.moveTo(a.x - nx * s * wa * 0.55, a.y - ny * s * wa * 0.55);
    ctx.lineTo(b.x - nx * s * wb * 0.55, b.y - ny * s * wb * 0.55);
    ctx.stroke();
  }
  ctx.strokeStyle = c.hi;
  ctx.lineWidth = Math.max(0.8, (wa + wb) * 0.34);
  ctx.beginPath();
  ctx.moveTo(a.x + nx * s * wa * 0.48, a.y + ny * s * wa * 0.48);
  ctx.lineTo(b.x + nx * s * wb * 0.48, b.y + ny * s * wb * 0.48);
  ctx.stroke();
  return s;
}

function paintBlob(ctx, p, r, c, lit) {
  ctx.fillStyle = c.base;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, TAU);
  ctx.fill();
  if (lit) {
    ctx.fillStyle = c.hi;
    ctx.beginPath();
    ctx.arc(p.x + LIGHT.x * r * 0.34, p.y + LIGHT.y * r * 0.34, r * 0.56, 0, TAU);
    ctx.fill();
  }
}

function paintBoot(ctx, lg, H, build, c) {
  const dx = lg.toe.x - lg.heel.x;
  const dy = lg.toe.y - lg.heel.y;
  // boot shaft around the ankle down to the heel
  paintLimb(
    ctx,
    { x: lg.ankle.x, y: lg.ankle.y + H * 0.008 },
    { x: lg.heel.x + dx * 0.22, y: lg.heel.y - H * 0.026 * build },
    H * 0.032 * build, H * 0.034 * build, c, false, false
  );
  // boot body along the ground line, heel → toe (follows the foot pitch)
  paintLimb(
    ctx,
    { x: lg.heel.x + dx * 0.03, y: lg.heel.y - H * 0.027 * build },
    { x: lg.toe.x - dx * 0.07, y: lg.toe.y - H * 0.022 * build },
    H * 0.027 * build, H * 0.023 * build, c, false, true
  );
  // sole
  ctx.strokeStyle = c.lo;
  ctx.lineWidth = Math.max(0.8, H * 0.011 * build);
  ctx.beginPath();
  ctx.moveTo(lg.heel.x + dx * 0.04, lg.heel.y - H * 0.004);
  ctx.lineTo(lg.toe.x - dx * 0.05, lg.toe.y - H * 0.004);
  ctx.stroke();
}

function paintActorHead(ctx, pose, tone, mats, f, H, rim) {
  const hd = pose.head;
  const r = hd.r;
  const hat = mats.hat;
  // hood / scarf drape sits behind the head and neck
  if (hat === 'hood' || hat === 'scarf') {
    ctx.fillStyle = tone.hat.base;
    ctx.beginPath();
    ctx.ellipse(hd.x - f * r * 0.3, hd.y + r * 0.62, r * 0.72, r * 0.48, 0, 0, TAU);
    ctx.fill();
  }
  // face / skull
  ctx.fillStyle = tone.skin.base;
  ctx.beginPath();
  ctx.ellipse(hd.x + f * r * 0.05, hd.y + r * 0.02, r * 0.8, r * 0.99, 0, 0, TAU);
  ctx.fill();
  // shaded jaw + back of the skull
  ctx.fillStyle = tone.skin.lo;
  ctx.beginPath();
  ctx.ellipse(hd.x - f * r * 0.34, hd.y + r * 0.3, r * 0.36, r * 0.52, 0, 0, TAU);
  ctx.fill();
  // lit brow / cheek
  ctx.fillStyle = tone.skin.hi;
  ctx.beginPath();
  ctx.ellipse(hd.x + f * r * 0.3, hd.y - r * 0.2, r * 0.32, r * 0.42, 0, 0, TAU);
  ctx.fill();
  // nose
  ctx.fillStyle = tone.skin.base;
  ctx.beginPath();
  ctx.moveTo(hd.x + f * r * 0.7, hd.y - r * 0.1);
  ctx.lineTo(hd.x + f * r * 0.97, hd.y + r * 0.14);
  ctx.lineTo(hd.x + f * r * 0.68, hd.y + r * 0.24);
  ctx.closePath();
  ctx.fill();
  // eye + brow
  ctx.fillStyle = tone.hair.base;
  ctx.beginPath();
  ctx.ellipse(hd.x + f * r * 0.44, hd.y - r * 0.04, r * 0.1, r * 0.12, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = tone.hair.base;
  ctx.lineWidth = Math.max(0.8, r * 0.14);
  ctx.beginPath();
  ctx.moveTo(hd.x + f * r * 0.24, hd.y - r * 0.28);
  ctx.lineTo(hd.x + f * r * 0.66, hd.y - r * 0.23);
  ctx.stroke();
  // mouth
  ctx.strokeStyle = tone.skin.lo;
  ctx.lineWidth = Math.max(0.7, r * 0.11);
  ctx.beginPath();
  ctx.moveTo(hd.x + f * r * 0.44, hd.y + r * 0.48);
  ctx.lineTo(hd.x + f * r * 0.68, hd.y + r * 0.45);
  ctx.stroke();
  // hair: crown, back of the skull and sideburn (hats paint over it)
  ctx.fillStyle = tone.hair.base;
  ctx.beginPath();
  ctx.moveTo(hd.x + f * r * 0.6, hd.y - r * 0.42);
  ctx.quadraticCurveTo(hd.x + f * r * 0.34, hd.y - r * 1.42, hd.x - f * r * 0.28, hd.y - r * 1.06);
  ctx.quadraticCurveTo(hd.x - f * r * 0.96, hd.y - r * 0.86, hd.x - f * r * 0.86, hd.y + r * 0.08);
  ctx.lineTo(hd.x - f * r * 0.62, hd.y + r * 0.46);
  ctx.quadraticCurveTo(hd.x - f * r * 0.44, hd.y + r * 0.08, hd.x - f * r * 0.3, hd.y - r * 0.24);
  ctx.quadraticCurveTo(hd.x + f * r * 0.1, hd.y - r * 0.46, hd.x + f * r * 0.6, hd.y - r * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = tone.hair.hi;
  ctx.lineWidth = Math.max(0.8, r * 0.18);
  ctx.beginPath();
  ctx.moveTo(hd.x + f * r * 0.26, hd.y - r * 0.86);
  ctx.quadraticCurveTo(hd.x - f * r * 0.08, hd.y - r * 1.02, hd.x - f * r * 0.46, hd.y - r * 0.78);
  ctx.stroke();
  // ear over the hair edge
  ctx.fillStyle = tone.skin.lo;
  ctx.beginPath();
  ctx.ellipse(hd.x - f * r * 0.64, hd.y + r * 0.06, r * 0.15, r * 0.22, 0, 0, TAU);
  ctx.fill();

  if (hat === 'cap') {
    ctx.fillStyle = tone.hat.base;
    ctx.beginPath();
    ctx.moveTo(hd.x + f * r * 0.74, hd.y - r * 0.36);
    ctx.quadraticCurveTo(hd.x + f * r * 0.42, hd.y - r * 1.26, hd.x - f * r * 0.22, hd.y - r * 1.1);
    ctx.quadraticCurveTo(hd.x - f * r * 0.9, hd.y - r * 0.94, hd.x - f * r * 0.86, hd.y - r * 0.2);
    ctx.quadraticCurveTo(hd.x - f * r * 0.2, hd.y - r * 0.52, hd.x + f * r * 0.74, hd.y - r * 0.36);
    ctx.closePath();
    ctx.fill();
    // peak
    ctx.fillStyle = tone.hat.lo;
    ctx.beginPath();
    ctx.moveTo(hd.x + f * r * 0.58, hd.y - r * 0.48);
    ctx.lineTo(hd.x + f * r * 1.52, hd.y - r * 0.26);
    ctx.lineTo(hd.x + f * r * 1.44, hd.y - r * 0.12);
    ctx.lineTo(hd.x + f * r * 0.64, hd.y - r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = tone.hat.hi;
    ctx.lineWidth = Math.max(0.8, r * 0.16);
    ctx.beginPath();
    ctx.moveTo(hd.x + f * r * 0.1, hd.y - r * 1.02);
    ctx.quadraticCurveTo(hd.x - f * r * 0.3, hd.y - r * 0.96, hd.x - f * r * 0.62, hd.y - r * 0.62);
    ctx.stroke();
  } else if (hat === 'brim') {
    ctx.fillStyle = tone.hat.lo;
    ctx.beginPath();
    ctx.ellipse(hd.x, hd.y - r * 0.52, r * 1.62, r * 0.27, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = tone.hat.base;
    ctx.beginPath();
    ctx.ellipse(hd.x + f * r * 0.04, hd.y - r * 0.78, r * 0.8, r * 0.56, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = tone.accent.base;
    ctx.lineWidth = Math.max(0.8, r * 0.16);
    ctx.beginPath();
    ctx.moveTo(hd.x - f * r * 0.66, hd.y - r * 0.56);
    ctx.lineTo(hd.x + f * r * 0.74, hd.y - r * 0.56);
    ctx.stroke();
    ctx.fillStyle = tone.hat.hi;
    ctx.beginPath();
    ctx.ellipse(hd.x + f * r * 0.02, hd.y - r * 1.08, r * 0.4, r * 0.17, 0, 0, TAU);
    ctx.fill();
  } else if (hat === 'hood' || hat === 'scarf') {
    const a0 = f > 0 ? 0 : Math.PI;
    const hoodR = hat === 'hood' ? r * 1.0 : r * 0.98;
    ctx.strokeStyle = tone.hat.base;
    ctx.lineWidth = Math.max(1.5, r * (hat === 'hood' ? 0.56 : 0.5));
    ctx.beginPath();
    ctx.arc(hd.x - f * r * 0.05, hd.y - r * 0.03, hoodR, a0 + 0.43 * Math.PI, a0 + 1.57 * Math.PI, false);
    ctx.stroke();
    ctx.strokeStyle = tone.hat.hi;
    ctx.lineWidth = Math.max(0.8, r * 0.16);
    ctx.beginPath();
    ctx.arc(hd.x - f * r * 0.05, hd.y - r * 0.03, hoodR * 1.16, a0 + 1.08 * Math.PI, a0 + 1.48 * Math.PI, false);
    ctx.stroke();
    if (hat === 'scarf') {
      // scarf tail down the back
      ctx.fillStyle = tone.hat.base;
      ctx.beginPath();
      ctx.moveTo(hd.x - f * r * 0.95, hd.y + r * 0.05);
      ctx.lineTo(hd.x - f * r * 1.55, hd.y + r * 1.55);
      ctx.lineTo(hd.x - f * r * 1.18, hd.y + r * 1.72);
      ctx.lineTo(hd.x - f * r * 0.58, hd.y + r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = tone.hat.lo;
      ctx.lineWidth = Math.max(0.8, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(hd.x - f * r * 0.86, hd.y + r * 0.4);
      ctx.lineTo(hd.x - f * r * 1.28, hd.y + r * 1.5);
      ctx.stroke();
    }
  }
  if (rim) {
    ctx.strokeStyle = rim;
    ctx.lineWidth = Math.max(1, H * 0.016);
    ctx.beginPath();
    ctx.arc(hd.x, hd.y + r * 0.02, r * 0.9, -Math.PI * 0.82, -Math.PI * 0.18);
    ctx.stroke();
  }
}

/**
 * Canvas 2D painter for an `actorPose` skeleton (P3R human painter).
 * opts: { color, shadow, rim, alpha, mode, P, T, look, noIr, bundle } — same surface paintFigure always passed.
 */
export function paintActor(ctx, pose, opts = {}) {
  if (!ctx || !pose) return pose;
  const o = opts && typeof opts === 'object' ? opts : {};
  const H = pose.hgt;
  const mode = String(o.mode || 'DAY');
  const shadow = o.shadow || 'rgba(0,0,0,0.35)';
  const rim = o.rim || null;
  const alpha = clamp(num(o.alpha, 1), 0, 1);
  const P = o.P || {};
  const T = o.T || {};
  const look = o.look && typeof o.look === 'object' ? o.look : null;
  const style = pose.style || 'passerby';
  const build = pose.build || 1;
  const f = pose.facing || 1;
  const env = actorEnv(mode, P, T);
  const mats = actorMaterials(style, look);
  const pal = mats.pal;
  const farK = env.thermal || env.nv ? 0.86 : 0.84;
  const tone = {};
  for (const key in pal) if (pal[key]) tone[key] = matTone(pal[key], 1, env);
  const far = {};
  for (const key of ['coat', 'pants', 'skin', 'shoe', 'glove', 'hat']) if (pal[key]) far[key] = matTone(pal[key], farK, env);
  const hasGlove = !!pal.glove;
  const wristNear = hasGlove ? tone.glove : tone.skin;
  const wristFar = hasGlove ? far.glove : far.skin;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // ── ground plane: cast shadow (sun offset from P.sunDx) + per-foot contact shadows ──
  const sdx = env.thermal || env.nv ? 0 : env.night ? -0.06 : num(P.sunDx, 0) * 0.34 - f * 0.1;
  const footMid = (pose.near.footX + pose.far.footX) * 0.5;
  ctx.fillStyle = fade(shadow, env.night || env.thermal ? 0.7 : 0.85);
  ctx.beginPath();
  ctx.ellipse(footMid + sdx * H, pose.y + H * 0.012, H * (0.19 + Math.abs(sdx) * 0.5), H * 0.046, 0, 0, TAU);
  ctx.fill();
  for (const s of pose.footShadows) {
    ctx.fillStyle = withAlpha(shadow, s.alpha);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, TAU);
    ctx.fill();
  }

  // thermal bloom + retro-reflective IR hotspot at the body core (S73)
  if (env.thermal) {
    const c = pose.anchors.core;
    const g = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, H * 1.35);
    g.addColorStop(0, withAlpha(T.thermalWarm || P.glow || '#ffb020', 0.46));
    g.addColorStop(1, withAlpha(T.thermalWarm || P.glow || '#ffb020', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y, H * 1.35, 0, TAU);
    ctx.fill();
  }
  if (env.nv && !o.noIr) {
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

  // ── back-mounted props (behind the torso) ──
  const item = mats.item !== 'none' ? mats.item : o.bundle ? 'bundle' : 'none';
  const bk = pose.anchors.back;
  const prop = tone.prop;
  if (item === 'bundle' || item === 'pack') {
    const isPack = item === 'pack';
    const w = (isPack ? 0.15 : 0.14) * H * build;
    const h = (isPack ? 0.22 : 0.17) * H * build;
    const bx = bk.x - f * w * 0.12;
    const by = bk.y - h * 0.42;
    ctx.fillStyle = prop.base;
    roundRectPath(ctx, bx - w * 0.5, by, w, h, w * 0.3);
    ctx.fill();
    ctx.fillStyle = prop.lo;
    roundRectPath(ctx, bx - w * 0.42, by + h * 0.05, w * 0.84, h * 0.28, w * 0.22);
    ctx.fill();
    ctx.fillStyle = prop.hi;
    roundRectPath(ctx, bx - w * 0.4, by + h * 0.02, w * 0.8, h * 0.14, w * 0.14);
    ctx.fill();
    // shoulder strap across the chest
    ctx.strokeStyle = tone.strap.base;
    ctx.lineWidth = Math.max(1, H * 0.026 * build);
    ctx.beginPath();
    ctx.moveTo(bx + f * w * 0.3, by + h * 0.16);
    ctx.lineTo(pose.armNear.shoulder.x + f * H * 0.07, pose.armNear.shoulder.y + H * 0.115);
    ctx.stroke();
  } else if (item === 'sack') {
    const sx2 = bk.x - f * H * 0.03;
    const sy2 = bk.y + H * 0.03;
    ctx.fillStyle = prop.base;
    ctx.beginPath();
    ctx.ellipse(sx2, sy2, H * 0.115 * build, H * 0.14 * build, f * 0.15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = prop.hi;
    ctx.beginPath();
    ctx.ellipse(sx2 + LIGHT.x * H * 0.03, sy2 + LIGHT.y * H * 0.04, H * 0.06 * build, H * 0.075 * build, f * 0.15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = prop.lo;
    ctx.beginPath();
    ctx.moveTo(sx2, sy2 - H * 0.11);
    ctx.lineTo(sx2 - f * H * 0.06, sy2 - H * 0.17);
    ctx.lineTo(sx2 + f * H * 0.07, sy2 - H * 0.15);
    ctx.closePath();
    ctx.fill();
  } else if (item === 'forage') {
    // sprigs + satchel low at the lower back (below shoulder height, never reads as a raised hand)
    const w = 0.125 * H * build;
    const h = 0.12 * H * build;
    const bx = bk.x - f * H * 0.015;
    const by = bk.y + H * 0.045;
    ctx.strokeStyle = tone.sprig.base;
    ctx.lineWidth = Math.max(1, H * 0.018);
    for (let i = 0; i < 2; i++) {
      const sgn = i ? 1 : -0.8;
      ctx.beginPath();
      ctx.moveTo(bx + sgn * H * 0.015 * f, by);
      ctx.quadraticCurveTo(bx + sgn * H * 0.055 * f, by - H * 0.045, bx + sgn * H * 0.075 * f, by - H * 0.085);
      ctx.stroke();
    }
    ctx.fillStyle = prop.base;
    roundRectPath(ctx, bx - w * 0.5, by - h * 0.25, w, h, w * 0.34);
    ctx.fill();
    ctx.fillStyle = prop.lo;
    roundRectPath(ctx, bx - w * 0.36, by - h * 0.12, w * 0.72, h * 0.16, w * 0.12);
    ctx.fill();
    ctx.fillStyle = prop.hi;
    roundRectPath(ctx, bx - w * 0.34, by - h * 0.2, w * 0.5, h * 0.12, w * 0.1);
    ctx.fill();
  }

  // ── far arm (behind the torso) ──
  {
    const a = pose.armFar;
    paintLimb(ctx, a.shoulder, a.elbow, H * 0.05 * build, H * 0.04 * build, far.coat, false, true);
    paintLimb(ctx, a.elbow, a.hand, H * 0.04 * build, H * 0.029 * build, far.coat, false, false);
    paintBlob(ctx, a.hand, H * 0.028 * build, wristFar, false);
  }
  // ── far leg + boot ──
  {
    const lg = pose.far;
    paintLimb(ctx, lg.hip, lg.knee, H * 0.058 * build, H * 0.044 * build, far.pants, false, true);
    paintLimb(ctx, lg.knee, lg.ankle, H * 0.043 * build, H * 0.031 * build, far.pants, false, false);
    paintBoot(ctx, lg, H, build, far.shoe);
  }
  // ── near leg + boot ──
  {
    const lg = pose.near;
    paintLimb(ctx, lg.hip, lg.knee, H * 0.064 * build, H * 0.048 * build, tone.pants, true, true);
    paintLimb(ctx, lg.knee, lg.ankle, H * 0.047 * build, H * 0.034 * build, tone.pants, true, false);
    paintBoot(ctx, lg, H, build, tone.shoe);
  }
  // hip / pelvis mass in trouser cloth
  ctx.fillStyle = tone.pants.base;
  ctx.beginPath();
  ctx.ellipse(pose.hip.x, pose.hip.y, H * 0.086 * build, H * 0.06 * build, 0, 0, TAU);
  ctx.fill();

  // ── coat torso (tapered, leaning) ──
  const sp = pose.spine;
  const px = sp.perp.x;
  const py = sp.perp.y;
  const frontLit = px < 0;
  const spinePt = (tt, hw, bias) => {
    const cx = sp.base.x + (sp.top.x - sp.base.x) * tt + px * bias * H * build;
    const cy = sp.base.y + (sp.top.y - sp.base.y) * tt + py * bias * H * build;
    return { px: cx + px * hw, py: cy + py * hw, qx: cx - px * hw, qy: cy - py * hw, mx: cx, my: cy };
  };
  const hem = style === 'passerby' || style === 'observer' || style === 'nightFigure' ? -0.1 : style === 'intruder' || style === 'thermalSecond' ? -0.02 : -0.06;
  const rings = [
    spinePt(hem, sp.halfHip * 0.99, 0),
    spinePt(0.14, sp.halfHip * 1.02, 0),
    spinePt(0.38, sp.halfChest * 0.88, 0.004),
    spinePt(0.64, sp.halfChest * 1.0, 0.01),
    spinePt(0.88, sp.halfShoulder * 0.99, 0.006),
    spinePt(0.965, sp.halfShoulder * 0.9, 0),
    spinePt(1.05, sp.halfShoulder * 0.34, 0),
  ];
  const litPts = rings.map((r) => (frontLit ? [r.px, r.py] : [r.qx, r.qy]));
  const darkPts = rings.map((r) => (frontLit ? [r.qx, r.qy] : [r.px, r.py]));
  ctx.fillStyle = tone.coat.base;
  ctx.beginPath();
  ctx.moveTo(litPts[0][0], litPts[0][1]);
  for (let i = 1; i < rings.length; i++) ctx.lineTo(litPts[i][0], litPts[i][1]);
  for (let i = rings.length - 1; i >= 0; i--) ctx.lineTo(darkPts[i][0], darkPts[i][1]);
  ctx.closePath();
  ctx.fill();
  // core shadow on the side away from the light
  ctx.fillStyle = tone.coat.lo;
  ctx.beginPath();
  ctx.moveTo(darkPts[0][0], darkPts[0][1]);
  for (let i = 1; i < rings.length; i++) ctx.lineTo(darkPts[i][0], darkPts[i][1]);
  for (let i = rings.length - 1; i >= 0; i--) {
    ctx.lineTo(darkPts[i][0] + (litPts[i][0] - darkPts[i][0]) * 0.34, darkPts[i][1] + (litPts[i][1] - darkPts[i][1]) * 0.34);
  }
  ctx.closePath();
  ctx.fill();
  // coat closure / fold line
  ctx.strokeStyle = tone.coat.lo;
  ctx.lineWidth = Math.max(0.8, H * 0.012);
  ctx.beginPath();
  ctx.moveTo(rings[1].mx + px * sp.halfHip * 0.22, rings[1].my + py * sp.halfHip * 0.22);
  ctx.lineTo(rings[4].mx + px * sp.halfShoulder * 0.18, rings[4].my + py * sp.halfShoulder * 0.18);
  ctx.stroke();
  // lit contour (sun side) or sensor rim light
  ctx.strokeStyle = rim || tone.coat.hi;
  ctx.lineWidth = Math.max(1, H * (rim ? 0.017 : 0.018));
  ctx.beginPath();
  ctx.moveTo(litPts[1][0], litPts[1][1]);
  for (let i = 2; i <= 5; i++) ctx.lineTo(litPts[i][0], litPts[i][1]);
  ctx.stroke();

  // worker hi-vis vest with reflective bands (also bright under NV / IR)
  if (style === 'worker') {
    const vR = [
      spinePt(0.06, sp.halfHip * 0.96, 0),
      spinePt(0.38, sp.halfChest * 0.84, 0.004),
      spinePt(0.64, sp.halfChest * 0.96, 0.01),
      spinePt(0.9, sp.halfShoulder * 0.94, 0.006),
      spinePt(0.955, sp.halfShoulder * 0.84, 0),
    ];
    const vLit = vR.map((r) => (frontLit ? [r.px, r.py] : [r.qx, r.qy]));
    const vDark = vR.map((r) => (frontLit ? [r.qx, r.qy] : [r.px, r.py]));
    ctx.fillStyle = tone.vest.base;
    ctx.beginPath();
    ctx.moveTo(vLit[0][0], vLit[0][1]);
    for (let i = 1; i < vR.length; i++) ctx.lineTo(vLit[i][0], vLit[i][1]);
    for (let i = vR.length - 1; i >= 0; i--) ctx.lineTo(vDark[i][0], vDark[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tone.vest.lo;
    ctx.beginPath();
    ctx.moveTo(vDark[0][0], vDark[0][1]);
    for (let i = 1; i < vR.length; i++) ctx.lineTo(vDark[i][0], vDark[i][1]);
    for (let i = vR.length - 1; i >= 0; i--) {
      ctx.lineTo(vDark[i][0] + (vLit[i][0] - vDark[i][0]) * 0.3, vDark[i][1] + (vLit[i][1] - vDark[i][1]) * 0.3);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = tone.stripe.base;
    ctx.lineWidth = Math.max(1, H * 0.024);
    for (const band of [[0.43, 0.8], [0.72, 0.92]]) {
      const a = spinePt(band[0], sp.halfChest * band[1], 0.006);
      ctx.beginPath();
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(a.qx, a.qy);
      ctx.stroke();
    }
    ctx.lineWidth = Math.max(1, H * 0.02);
    for (const side of [-0.42, 0.42]) {
      const a = spinePt(0.72, sp.halfChest * 0.92 * side, 0.006);
      const b = spinePt(0.945, sp.halfShoulder * 0.84 * side, 0);
      ctx.beginPath();
      ctx.moveTo(a.mx + px * sp.halfChest * 0.92 * side, a.my + py * sp.halfChest * 0.92 * side);
      ctx.lineTo(b.mx + px * sp.halfShoulder * 0.84 * side, b.my + py * sp.halfShoulder * 0.84 * side);
      ctx.stroke();
    }
  }

  // scarf wrapped around the neck (mustard band over the coat collar)
  if (mats.hat === 'scarf') {
    const p6 = rings[6];
    ctx.strokeStyle = tone.hat.base;
    ctx.lineWidth = Math.max(1.5, H * 0.055);
    ctx.beginPath();
    ctx.moveTo(p6.qx, p6.qy + H * 0.006);
    ctx.quadraticCurveTo(pose.neck.x, pose.neck.y + H * 0.05, p6.px, p6.py + H * 0.006);
    ctx.stroke();
    ctx.strokeStyle = tone.hat.hi;
    ctx.lineWidth = Math.max(0.8, H * 0.015);
    ctx.beginPath();
    ctx.moveTo(p6.qx + (p6.px - p6.qx) * 0.12, p6.qy + H * 0.004);
    ctx.quadraticCurveTo(pose.neck.x, pose.neck.y + H * 0.04, p6.px - (p6.px - p6.qx) * 0.12, p6.py + H * 0.004);
    ctx.stroke();
  }

  // neck + head + hair + hat
  ctx.strokeStyle = tone.skin.lo;
  ctx.lineWidth = Math.max(1.2, H * 0.04 * build);
  ctx.beginPath();
  ctx.moveTo(pose.neck.x - f * H * 0.008, pose.neck.y + H * 0.01);
  ctx.lineTo(pose.head.x - f * H * 0.004, pose.head.y + pose.head.r * 0.42);
  ctx.stroke();
  paintActorHead(ctx, pose, tone, mats, f, H, rim);

  // ── near arm (in front of the torso) ──
  {
    const a = pose.armNear;
    paintLimb(ctx, a.shoulder, a.elbow, H * 0.054 * build, H * 0.042 * build, tone.coat, true, true);
    paintLimb(ctx, a.elbow, a.hand, H * 0.042 * build, H * 0.03 * build, tone.coat, true, false);
    paintBlob(ctx, a.hand, H * 0.03 * build, wristNear, true);
  }

  // ── held / belt props in front ──
  if (item === 'basket') {
    const bx = pose.hip.x - f * H * 0.075;
    const by = pose.hip.y + H * 0.07;
    ctx.strokeStyle = prop.lo;
    ctx.lineWidth = Math.max(1.2, H * 0.024);
    ctx.beginPath();
    ctx.arc(bx, by, H * 0.068, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = prop.base;
    roundRectPath(ctx, bx - H * 0.088, by - H * 0.005, H * 0.176, H * 0.118, H * 0.024);
    ctx.fill();
    ctx.fillStyle = prop.lo;
    ctx.fillRect(bx - H * 0.082, by + H * 0.032, H * 0.164, Math.max(0.8, H * 0.012));
    ctx.fillRect(bx - H * 0.078, by + H * 0.07, H * 0.156, Math.max(0.8, H * 0.012));
    ctx.fillStyle = prop.hi;
    ctx.fillRect(bx - H * 0.08, by + H * 0.008, H * 0.16, Math.max(0.8, H * 0.012));
  } else if (item === 'toolroll') {
    const tx = pose.hip.x - f * H * 0.15 - H * 0.15;
    const ty = pose.hip.y - H * 0.035;
    ctx.fillStyle = prop.base;
    roundRectPath(ctx, tx, ty, H * 0.3, H * 0.085, H * 0.03);
    ctx.fill();
    ctx.fillStyle = tone.metal.base;
    ctx.fillRect(pose.hip.x - f * H * 0.15 - H * 0.06, ty, Math.max(1.2, H * 0.016), H * 0.085);
    ctx.fillRect(pose.hip.x - f * H * 0.15 + H * 0.055, ty, Math.max(1.2, H * 0.016), H * 0.085);
    ctx.fillStyle = tone.metal.hi;
    ctx.fillRect(pose.hip.x - f * H * 0.15 - H * 0.058, ty + H * 0.012, Math.max(0.8, H * 0.007), H * 0.055);
    ctx.fillRect(pose.hip.x - f * H * 0.15 + H * 0.057, ty + H * 0.012, Math.max(0.8, H * 0.007), H * 0.055);
    ctx.strokeStyle = tone.strap.base;
    ctx.lineWidth = Math.max(1, H * 0.016);
    ctx.beginPath();
    ctx.moveTo(tx + H * 0.02, ty + H * 0.02);
    ctx.lineTo(tx + H * 0.02, ty + H * 0.07);
    ctx.moveTo(tx + H * 0.28, ty + H * 0.02);
    ctx.lineTo(tx + H * 0.28, ty + H * 0.07);
    ctx.stroke();
  } else if (item === 'crate') {
    const c = pose.anchors.item;
    const w = H * 0.31;
    const h = H * 0.23;
    ctx.fillStyle = prop.base;
    roundRectPath(ctx, c.x - w * 0.5, c.y - h * 0.62, w, h, H * 0.018);
    ctx.fill();
    ctx.fillStyle = prop.hi;
    ctx.fillRect(c.x - w * 0.48, c.y - h * 0.6, w * 0.96, Math.max(1, H * 0.022));
    ctx.strokeStyle = prop.lo;
    ctx.lineWidth = Math.max(1, H * 0.016);
    ctx.beginPath();
    ctx.moveTo(c.x - w * 0.5, c.y - h * 0.12);
    ctx.lineTo(c.x + w * 0.5, c.y - h * 0.12);
    ctx.moveTo(c.x - w * 0.18, c.y - h * 0.62);
    ctx.lineTo(c.x - w * 0.18, c.y + h * 0.38);
    ctx.stroke();
  } else if (item === 'pry') {
    const pr = pose.anchors.pry;
    ctx.strokeStyle = tone.metal.lo;
    ctx.lineWidth = Math.max(1.4, H * 0.044);
    ctx.beginPath();
    ctx.moveTo(pr.x1, pr.y1);
    ctx.lineTo(pr.x2, pr.y2);
    ctx.stroke();
    ctx.strokeStyle = tone.metal.base;
    ctx.lineWidth = Math.max(1.2, H * 0.032);
    ctx.beginPath();
    ctx.moveTo(pr.x1, pr.y1 - H * 0.004);
    ctx.lineTo(pr.x2, pr.y2 - H * 0.004);
    ctx.stroke();
    ctx.strokeStyle = tone.metal.hi;
    ctx.lineWidth = Math.max(0.8, H * 0.013);
    ctx.beginPath();
    ctx.moveTo(pr.x1 + (pr.x2 - pr.x1) * 0.12, pr.y1 + (pr.y2 - pr.y1) * 0.12 - H * 0.014);
    ctx.lineTo(pr.x2 - H * 0.014, pr.y2 - H * 0.016);
    ctx.stroke();
  }
  // binoculars held to the eyes (observer)
  if (pose.armMode === 'optics') {
    const b = pose.anchors.binoc;
    const w = H * 0.046;
    const h = H * 0.04;
    ctx.fillStyle = tone.metal.lo;
    roundRectPath(ctx, b.x - w * 1.15, b.y - h * 0.5, w, h, w * 0.35);
    ctx.fill();
    roundRectPath(ctx, b.x + w * 0.15, b.y - h * 0.5, w, h, w * 0.35);
    ctx.fill();
    ctx.fillStyle = tone.metal.hi;
    ctx.fillRect(b.x + (f > 0 ? w * 0.62 : -w * 1.58), b.y - h * 0.36, w * 0.38, h * 0.72);
  }

  ctx.restore();
  return pose;
}
