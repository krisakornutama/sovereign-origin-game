// src/cameras.js — P4C/P4G/P4H: CCTV camera registry (fixed cameras around the homestead).
// Pure data + helpers (Node-safe, zero imports, no DOM). EVERY camera is a viewpoint onto the ONE
// 3D isometric homestead model (src/ui/camIso.js — 3-rai eight-direction octagon land, farmhouse with roof
// solar in the middle, coop pen, greenhouse + beds, water tower + shed, two rice paddies flanking the entry
// lane, gate on the south face). Its vantage point is a focus point + zoom into that model
// (fx / fy = centre of the view as a fraction of the 1440×900 master, zoom = how close it looks).
// P4H (owner 2027-01-02): the cameras stand by the house (CAM-01 whole farmhouse · CAM-02 coop · CAM-03
// greenhouse · CAM-04 water tank + roof solar · CAM-07 front yard), by the rice field (CAM-05) and by the
// entry lane / gate (CAM-06 entry lane · CAM-08 gate + road).

export const CAMERAS = Object.freeze([
  Object.freeze({ id: 'CAM-01', zone: 'north', fx: 0.50, fy: 0.50, zoom: 1.00 }), // whole 3-rai land: farmhouse (roof solar) at the centre, 8 lanes
  Object.freeze({ id: 'CAM-02', zone: 'coop', fx: 0.2766, fy: 0.6165, zoom: 1.85 }), // animal pen + coop, left of the house (world 2.65..5.7, 9.8..12.9)
  Object.freeze({ id: 'CAM-03', zone: 'greenhouse', fx: 0.675, fy: 0.6978, zoom: 1.90 }), // greenhouse + vegetable beds, right of the house (11.2..13.8, 5.9..10.05)
  Object.freeze({ id: 'CAM-04', zone: 'tank', fx: 0.5625, fy: 0.5228, zoom: 1.75 }), // water tower + tool shed + the farmhouse roof solar (the only solar)
  Object.freeze({ id: 'CAM-05', zone: 'beds', fx: 0.4594, fy: 0.8253, zoom: 2.00 }), // rice field: both paddies + the bunds by the entry lane
  Object.freeze({ id: 'CAM-06', zone: 'road', fx: 0.5031, fy: 0.8053, zoom: 1.80 }), // entry lane from the gate up to the porch bridge
  Object.freeze({ id: 'CAM-07', zone: 'yard', fx: 0.4531, fy: 0.6603, zoom: 1.70 }), // front yard: porch deck, moat, bridge, steps
  Object.freeze({ id: 'CAM-08', zone: 'gate', fx: 0.5031, fy: 0.9073, zoom: 1.35 }), // gate on the south face + loop road
]);


const r4 = (v) => Math.round(v * 10000) / 10000;

/** Look up a camera by id (case-insensitive); falls back to CAM-01. Accepts a camera object too. */
export function cameraById(id) {
  const key = String(id && typeof id === 'object' ? id.id : id || '').trim().toUpperCase();
  return CAMERAS.find((c) => c.id === key) || CAMERAS[0];
}

/** Next camera id in the ring (CAM-01 → CAM-02 → … → CAM-06 → CAM-01). */
export function nextCamera(id) {
  const cur = cameraById(id);
  const i = CAMERAS.findIndex((c) => c.id === cur.id);
  return CAMERAS[(i + 1) % CAMERAS.length].id;
}

/**
 * Base view of one camera, ready for camViewParams(): zoom + panX / panY in frame fractions.
 * pan = -(focus - 0.5), clamped so the zoomed frame always covers its own edges.
 */
export function cameraBase(cam) {
  const c = cameraById(cam);
  const zoom = Math.max(1, Number(c.zoom) || 1);
  const cover = zoom > 1.0001 ? (1 - 1 / zoom) / 2 : 0;
  const panX = Math.max(-cover, Math.min(cover, -(c.fx - 0.5)));
  const panY = Math.max(-cover, Math.min(cover, -(c.fy - 0.5)));
  const inCover = (v) => Math.max(-cover, Math.min(cover, r4(v)));
  return { id: c.id, zone: c.zone, zoom, panX: inCover(panX), panY: inCover(panY), fx: c.fx, fy: c.fy };
}

/** Visible area of the full scene for one camera: { x, y, w, h } as 0..1 fractions. */
export function cameraWindow(cam) {
  const c = cameraById(cam);
  const zoom = Math.max(1, Number(c.zoom) || 1);
  const w = 1 / zoom;
  const h = 1 / zoom;
  const x = Math.max(0, Math.min(1 - w, c.fx - w / 2));
  const y = Math.max(0, Math.min(1 - h, c.fy - h / 2));
  return { x: r4(x), y: r4(y), w: r4(w), h: r4(h) };
}

/** Smallest cache scale (1..3) that keeps a zoomed camera crop sharp at native pixel density. */
export function cameraCacheScale(cam) {
  const c = cameraById(cam);
  return Math.max(1, Math.min(3, Math.ceil(Number(c.zoom) || 1)));
}

/**
 * P4C: compose one frame of rig motion (camMotion) with a camera's base view (focus + zoom).
 * Pure; mutates the fresh motion object the painter just built. The composed pan is clamped
 * inside the zoomed frame's cover limit, so the scene edge is never exposed. Without a base
 * zoom (CAM-01) the motion stays exactly as camMotion returned it.
 */
export function applyCamBase(motion, base) {
  if (!motion || typeof motion !== 'object') return motion;
  const b = base && Number(base.zoom) > 1.0001 ? base : null;
  if (!b) return motion;
  const zoom = (Number(motion.zoom) || 1) * Number(b.zoom);
  const lim = Math.max(0, (1 - 1 / zoom) / 2 - 0.002);
  const panX = Math.max(-lim, Math.min(lim, (Number(motion.panX) || 0) + (Number(b.panX) || 0)));
  const panY = Math.max(-lim, Math.min(lim, (Number(motion.panY) || 0) + (Number(b.panY) || 0)));
  motion.zoom = Math.round(zoom * 1000) / 1000;
  motion.panX = Math.round(panX * 100000) / 100000;
  motion.panY = Math.round(panY * 100000) / 100000;
  return motion;
}
