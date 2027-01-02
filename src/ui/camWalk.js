// src/ui/camWalk.js — P4H: natural walking on the 3-rai eight-direction land (pure, Node-safe, zero deps).
// A walker follows a real route of the isometric model (src/ui/camIso.js — same 45°/22.5° projection,
// design space 1440×900): points are [worldX, worldY] on the land (bunds, yard, garden path, entry lane, road).
// Motion per trip: ease in → cruise → ease out (smoothstep on the arc length), stand still for `pause`
// seconds at the end, turn and walk back. Gait phase comes from the distance really walked, so a planted
// foot never skates; every route runs mostly across the screen (side-on rig, horizontal foot lock).
export const ISO_VIEW = Object.freeze({ W: 1440, H: 900, U: 45, V: 22.5, OX: 720, OY: 205, HZ: 42 });

/** World point of the iso model → design pixel on the 1440×900 master. */
export function isoDesign(x, y, z = 0) {
  return [ISO_VIEW.OX + (x - y) * ISO_VIEW.U, ISO_VIEW.OY + (x + y) * ISO_VIEW.V - z * ISO_VIEW.HZ];
}

/** World point → pixel on a canvas of w×h CSS px (same cover fit as camIso.js isoCover). */
export function isoOnCanvas(x, y, w, h) {
  const sc = Math.max(w / ISO_VIEW.W, h / ISO_VIEW.H);
  const ox = (w - ISO_VIEW.W * sc) / 2;
  const oy = (h - ISO_VIEW.H * sc) / 2;
  const [dx, dy] = isoDesign(x, y, 0);
  return [ox + dx * sc, oy + dy * sc];
}

// Entry lane coordinates of the layout: s = distance along the lane from the land centre (world units),
// d = side offset across the lane (+ = right of the lane on screen). Must match src/ui/camIso.js.
const LX = 7.5, LY = 7.4, SQ2 = Math.SQRT1_2;
const lane = (s, d) => [Math.round((LX + (s + d) * SQ2) * 1000) / 1000, Math.round((LY + (s - d) * SQ2) * 1000) / 1000];

/**
 * Walking routes (world coords) — one per camera zone. Each leg follows a real path of the model:
 * north = front yard along the porch · yard = porch steps to the entry lane · coop = animal pen front rail ·
 * greenhouse = garden path along the crop beds · tank = between the water tower and the tool shed ·
 * beds = paddy-right inner bund · road = the two bunds across the entry lane (gate side + yard side) ·
 * gate = the roadside in front of the gate · worker = paddy-left inner bund (CAM-01 day worker).
 */
export const WALK_ROUTES = Object.freeze({
  north: Object.freeze([[5.9, 9.35], [7.6, 9.35]]),
  yard: Object.freeze([[9.0, 9.7], [7.65, 9.7]]),
  coop: Object.freeze([[3.2, 10.3], [5.4, 10.3]]),
  greenhouse: Object.freeze([[11.0, 7.8], [11.0, 10.0]]),
  tank: Object.freeze([[5.3, 4.1], [6.6, 4.1]]),
  beds: Object.freeze([lane(5.45, 1.0), lane(5.45, 2.8)]),
  road: Object.freeze([
    Object.freeze([lane(8.15, -2.8), lane(8.15, 2.8)]),
    Object.freeze([lane(5.45, -2.8), lane(5.45, 2.8)]),
  ]),
  gate: Object.freeze([lane(9.9, -1.2), lane(9.9, 1.2)]),
});
export const CAM01_WORKER_ROUTE = Object.freeze([lane(5.5, -2.8), lane(5.5, -1.0)]);

/** Length of a polyline in px. */
export function polyLen(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return L;
}

/** Point at arc length s (px) along the polyline + travel direction of increasing s. */
export function routeAt(pts, s) {
  const n = pts.length;
  if (n === 0) return { x: 0, y: 0, sx: 1, sy: 0 };
  if (n === 1) return { x: pts[0][0], y: pts[0][1], sx: 1, sy: 0 };
  let left = Math.max(0, s);
  for (let i = 1; i < n; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1];
    const d = Math.hypot(dx, dy);
    if (left <= d || i === n - 1) {
      const k = d > 1e-9 ? Math.min(1, left / d) : 0;
      return {
        x: pts[i - 1][0] + dx * k, y: pts[i - 1][1] + dy * k,
        sx: d > 1e-9 ? dx / d : 1, sy: d > 1e-9 ? dy / d : 0,
      };
    }
    left -= d;
  }
  return { x: pts[n - 1][0], y: pts[n - 1][1], sx: 1, sy: 0 };
}

const smooth = (u) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };

/**
 * Walk state at time t on a pixel polyline.
 * opt = { t, ph = 0, v (cruise speed px/s), pause = 0.45 (s standing at each end) }
 * Returns { x, y, sx, sy, facing (+1 right / -1 left on screen), idle, dist (px walked since the trip start,
 * monotonic while moving), L, T (one-way walk time), period }.
 * - speed = v · 6u(1−u): 0 at both ends, peak v·1.5 at mid-trip → the walker accelerates and slows down
 *   (no constant conveyor-belt sliding); foot-plant lock still holds because dist is the arc length walked.
 * - at each end the walker stands (idle) for `pause` seconds with the arrival facing, then turns and walks back.
 */
export function walkerAt(pts, opt = {}) {
  const L = polyLen(pts);
  const v = Math.max(1, Number(opt.v) || 30);
  const pause = Math.max(0, Number(opt.pause) || 0);
  const T = L / v;
  const period = 2 * (T + pause);
  const t = Number(opt.t) || 0;
  const tau = ((t + (Number(opt.ph) || 0)) % period + period) % period;
  let sTravel = 0, dir = 1, idle = false, dist = 0;
  if (tau < T) { dir = 1; dist = L * smooth(tau / T); sTravel = dist; }
  else if (tau < T + pause) { dir = 1; idle = true; dist = L; sTravel = L; }
  else if (tau < 2 * T + pause) { dir = -1; const w = L * smooth((tau - T - pause) / T); dist = L + w; sTravel = L - w; }
  else { dir = -1; idle = true; dist = 2 * L; sTravel = 0; }
  const p = routeAt(pts, sTravel);
  const step = Math.abs(p.sx) > 1e-6 ? (p.sx >= 0 ? 1 : -1) : 1;
  return { x: p.x, y: p.y, sx: p.sx, sy: p.sy, facing: dir * step, idle, dist, L, T, period, dir };
}
