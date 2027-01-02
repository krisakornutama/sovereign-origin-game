// src/ui/camIso.js — procedural isometric homestead scene (Canvas 2D, zero deps, no raster).
// charts.js grades this master paint per camera mode, time of day and weather (day / dusk / dawn / night /
// NV / THERMAL / wet).
// P4H (owner 2027-01-02): the land is a 3-rai octagon laid out as an eight-direction camp (eight lanes):
// the farmhouse sits at the centre, one lane leaves it along each of the 8 compass directions of the model,
// the fence + loop road follow the 8 sides, two flooded rice paddies flank the entry lane on the south face,
// and the solar panels are only on the farmhouse roof (the ground array was removed).
export const ISO_W = 1440;
export const ISO_H = 900;

// P4H land metrics: octagon with circumradius R = 9.4 world units. Area = 2·√2·R² world units² = 4,800 m²
// (3 rai, 1 rai = 1,600 m²) → 1 world unit = 4.38 m; the land is 76 m wide across the flats.
export const ISO_LAND = Object.freeze({
  cx: 7.5, cy: 7.4, R: 9.4, sides: 8, rai: 3, areaM2: 4800,
  apothem: 9.4 * Math.cos(Math.PI / 8), roadR: 10.45,
  mPerUnit: Math.sqrt(4800 / (2 * Math.SQRT2 * 9.4 * 9.4)),
});

// Deterministic wet-road puddles (design-space x, y on the octagon loop road + rx, ry) shared by the
// static wet paint and the live rain ripples in charts.js. One puddle row per octagon face.
const _puddle = (ang, along, rx, ry) => {
  const a = (ang * Math.PI) / 180, r = ISO_LAND.roadR * Math.cos(Math.PI / 8);
  const wx = ISO_LAND.cx + Math.cos(a) * r - Math.sin(a) * along;
  const wy = ISO_LAND.cy + Math.sin(a) * r + Math.cos(a) * along;
  return [Math.round(720 + (wx - wy) * 45), Math.round(205 + (wx + wy) * 22.5), rx, ry];
};
export const ISO_PUDDLES = [
  _puddle(45, -2.2, 84, 20), _puddle(45, 0.4, 88, 21), _puddle(45, 2.6, 70, 17),
  _puddle(0, -1.6, 66, 17), _puddle(0, 1.4, 74, 18),
  _puddle(90, -1.8, 70, 17), _puddle(90, 1.2, 64, 16),
  _puddle(135, -1.2, 60, 16), _puddle(135, 1.8, 66, 17),
  _puddle(180, -1.4, 62, 16), _puddle(180, 1.6, 70, 17),
  _puddle(225, -1.8, 64, 16), _puddle(225, 1.2, 60, 15),
  _puddle(270, -1.2, 66, 17), _puddle(270, 1.8, 62, 16),
  _puddle(315, -1.6, 60, 15), _puddle(315, 1.4, 68, 17),
];

export function isoCover(cw, ch) {
  const sc = Math.max(cw / ISO_W, ch / ISO_H);
  return { sc, ox: (cw - ISO_W * sc) / 2, oy: (ch - ISO_H * sc) / 2 };
}

// P4I art: the painted 3D stilt-house picture (assets/art/house.png — the house art from the original
// Sovereign project, 960×800 ARGB: thatched roof with the two roof solar panels, timber wall, stilt stairs).
// charts.js preloads it and calls setHouseSprite(); until it is ready drawHouse() falls back to the
// procedural house so first paint and Node tests never depend on a decoded image.
let houseArt = null;
export function setHouseSprite(img) { houseArt = img && img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null; }
export function hasHouseSprite() { return !!houseArt; }

export function paintIsoHomestead(ctx, cw, ch) {
  const W = ISO_W, H = ISO_H;
  const U = 45, V = 22.5, HZ = 42, OX = 720, OY = 205, SQ = Math.SQRT2;
  const { sc, ox, oy } = isoCover(cw, ch);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(sc, sc);

  const P = (x, y, z = 0) => [OX + (x - y) * U, OY + (x + y) * V - z * HZ];
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  // Screen-space ellipse radii for a world-plane circle of radius r (iso maps circles to 2:1 ellipses).
  const RX = (r) => r * U * SQ;
  const RY = (r) => r * V * SQ;

  // P4H: 8-direction octagon land helpers. Vertices sit at 22.5° + k·45° so the 8 flat faces point at
  // 45° + k·45°: the 45° face is the bottom face of the screen → it carries the gate and the entry lane.
  const LAND = ISO_LAND;
  const SQ2 = Math.SQRT1_2;
  const octVerts = (r) => { const out = []; for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + (k * Math.PI) / 4; out.push([LAND.cx + Math.cos(a) * r, LAND.cy + Math.sin(a) * r]); } return out; };
  const octScreen = (r) => octVerts(r).map(([x, y]) => P(x, y));
  const gateWorld = () => [LAND.cx + LAND.apothem * SQ2, LAND.cy + LAND.apothem * SQ2];
  const laneWorld = (s, d) => [LAND.cx + (s + d) * SQ2, LAND.cy + (s - d) * SQ2];

  // ── low-level paint helpers ───────────────────────────────────────────────
  function path(pts) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
  }
  function quad(pts, fill, stroke, lw) {
    path(pts);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  function line(pts, stroke, lw, cap = 'round') {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineCap = cap; ctx.lineJoin = 'round';
    ctx.stroke();
  }
  function ellP(cx, cy, rx, ry, fill, stroke, lw) {
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  // World-plane ellipse at ground height z.
  function groundEll(x, y, rW, fill, stroke, lw, z = 0) {
    const [cx, cy] = P(x, y, z);
    ellP(cx, cy, RX(rW), RY(rW), fill, stroke, lw);
  }
  // Soft contact shadow under an object (world circle).
  function shadow(x, y, rW, alpha = 0.22, dx = 0.06, dy = 0.03) {
    const [cx, cy] = P(x, y, 0);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, RX(rW));
    g.addColorStop(0, `rgba(26,36,14,${alpha})`);
    g.addColorStop(1, 'rgba(26,36,14,0)');
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, RY(rW) / RX(rW)); ctx.translate(-cx, -cy);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx + dx * 20, cy + dy * 20, RX(rW), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function grad2(x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [t, c] of stops) g.addColorStop(t, c);
    return g;
  }
  // Rounded path through screen-space points.
  function roundPath(pts, r) {
    ctx.beginPath();
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
      const v1x = p0[0] - p1[0], v1y = p0[1] - p1[1], v2x = p2[0] - p1[0], v2y = p2[1] - p1[1];
      const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
      const rr = Math.min(r, l1 / 2, l2 / 2);
      const a = [p1[0] + (v1x / l1) * rr, p1[1] + (v1y / l1) * rr];
      const b = [p1[0] + (v2x / l2) * rr, p1[1] + (v2y / l2) * rr];
      if (i === 0) ctx.moveTo(a[0], a[1]); else ctx.lineTo(a[0], a[1]);
      ctx.quadraticCurveTo(p1[0], p1[1], b[0], b[1]);
    }
    ctx.closePath();
  }
  function ellipseBand(cxP, cyP, rxO, ryO, rxI, ryI, fill) {
    ctx.beginPath();
    ctx.ellipse(cxP, cyP, rxO, ryO, 0, 0, Math.PI * 2);
    ctx.moveTo(cxP + rxI, cyP);
    ctx.ellipse(cxP, cyP, rxI, ryI, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill('evenodd');
  }
  // Organic world-space blob (radius gently modulated) → smooth closed path in screen space.
  function blobPath(cx, cy, r, fill, stroke, lw, z = 0, mod = 0.12, ph = 0.8) {
    ctx.beginPath();
    const N = 64;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const rr = r * (1 + mod * Math.sin(2 * a + ph) + mod * 0.55 * Math.sin(3 * a + ph * 2.3 + 1));
      const [sx, sy] = P(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z);
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1.5; ctx.stroke(); }
  }
  // Wobbly moat ring band: outer + inner organic loops filled evenodd.
  function blobBand(cx, cy, rx, ry, w, fill, mod = 0.055, ph = 0.6) {
    const N = 72;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const k = 1 + mod * Math.sin(2 * a + ph) + mod * 0.55 * Math.sin(3 * a + ph * 2.1 + 0.7) + mod * 0.35 * Math.sin(4 * a + 1.9);
      const [sx, sy] = P(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, 0);
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const k = 1 + mod * Math.sin(2 * a + ph) + mod * 0.55 * Math.sin(3 * a + ph * 2.1 + 0.7) + mod * 0.35 * Math.sin(4 * a + 1.9);
      const [sx, sy] = P(cx + Math.cos(a) * (rx - w) * k, cy + Math.sin(a) * (ry - w) * k, 0);
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill('evenodd');
  }
  function moatPoint(a, inset = 0) {
    const k = 1 + 0.055 * Math.sin(2 * a + 0.6) + 0.055 * 0.55 * Math.sin(3 * a + 0.6 * 2.1 + 0.7) + 0.055 * 0.35 * Math.sin(4 * a + 1.9);
    return [MOAT.x + Math.cos(a) * (MOAT.rx - inset) * k, MOAT.y + Math.sin(a) * (MOAT.ry - inset) * k];
  }

  const objs = [];
  const add = (d, fn) => objs.push({ d, fn });

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. BACKGROUND — lush terrain outside the compound + forest canopy mass
  // ═══════════════════════════════════════════════════════════════════════════
  function paintBackground() {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#6f9843'); bg.addColorStop(0.45, '#7ea648'); bg.addColorStop(1, '#587f33');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const r = rng(7);
    // sunlit / shaded grass mottles
    for (let i = 0; i < 340; i++) {
      const x = r() * W, y = r() * H, rad = 40 + r() * 150;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const light = r() > 0.5;
      g.addColorStop(0, light ? 'rgba(170,200,92,0.16)' : 'rgba(38,66,26,0.16)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // top forest mass (behind the compound's back edges)
    const topY = Math.min(...octScreen(LAND.R).map((q) => q[1]));
    const fg = ctx.createLinearGradient(0, topY - 270, 0, topY + 160);
    fg.addColorStop(0, '#2c4d24'); fg.addColorStop(0.55, '#3a642b'); fg.addColorStop(1, 'rgba(58,100,43,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-40, 0); ctx.lineTo(W + 40, 0); ctx.lineTo(W + 40, topY + 140);
    ctx.lineTo(-40, topY + 120); ctx.closePath(); ctx.fill();
    // scattered under-story bushes/mottles in that band
    for (let i = 0; i < 90; i++) {
      const x = r() * W, y = 30 + r() * (topY - 20);
      const rad = 22 + r() * 55;
      const g = ctx.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 0, x, y, rad);
      g.addColorStop(0, 'rgba(118,158,66,0.55)'); g.addColorStop(0.6, 'rgba(56,96,40,0.62)'); g.addColorStop(1, 'rgba(30,56,24,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    // distant forest canopy wall across the whole top band (reads as dense jungle behind the fence)
    const rf = rng(101);
    const farPal = ['#2a4a22', '#355c29', '#446e31', '#587f3a', '#6f9447'];
    for (let pass = 0; pass < 3; pass++) {
      for (let x = -30; x < W + 40; x += 26 + rf() * 26) {
        const yy = 20 + rf() * 190;
        const rad = (24 + rf() * 34) * (1.18 - pass * 0.14);
        const cx = x + (rf() - 0.5) * 24, cy = yy + (rf() - 0.5) * 30;
        ellP(cx + 2, cy + 4, rad, rad * 0.86, farPal[Math.min(pass + 1, 3)]);
        ellP(cx - rad * 0.18, cy - rad * 0.2, rad * 0.66, rad * 0.54, farPal[Math.min(pass + 2, 4)]);
        if (pass === 2) ellP(cx - rad * 0.3, cy - rad * 0.3, rad * 0.26, rad * 0.2, '#8fb34f');
      }
    }
    // soft dark base under the canopy wall so gaps don't show raw grass
    const base = ctx.createLinearGradient(0, 0, 0, topY + 30);
    base.addColorStop(0, 'rgba(28,52,24,0.85)'); base.addColorStop(1, 'rgba(28,52,24,0)');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, topY + 30);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. GROUND — road loop, compound lawn, water, paths, beds, sand
  // ═══════════════════════════════════════════════════════════════════════════
  function paintRoadLoop() {
    // P4H: the loop road follows the 8 sides of the 3-rai octagon, sitting just outside the fence
    const pts = octScreen(LAND.roadR);
    // soft edge (worn grass → dirt)
    roundPath(pts, 90); ctx.strokeStyle = 'rgba(92,108,52,0.75)'; ctx.lineWidth = 84; ctx.lineJoin = 'round'; ctx.stroke();
    roundPath(pts, 86); ctx.strokeStyle = '#8a6f4a'; ctx.lineWidth = 70; ctx.stroke();
    roundPath(pts, 84); ctx.strokeStyle = grad2(0, 150, 0, 900, [[0, '#b59467'], [0.5, '#c2a173'], [1, '#9c7c51']]); ctx.lineWidth = 58; ctx.stroke();
    // dust + wheel ruts along the loop
    const r = rng(11);
    for (const off of [-13, 13]) {
      ctx.save();
      ctx.setLineDash([26, 20]); roundPath(pts.map((p) => [p[0] + off * 0.72, p[1] + off * 0.5]), 84);
      ctx.strokeStyle = 'rgba(116,90,56,0.42)'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
    }
    // sandy patch toward the gate (bottom face)
    const [gwx, gwy] = gateWorld();
    line([P(gwx + 1.0, gwy + 1.0), P(gwx + 0.22, gwy + 0.22)], '#c2a173', 30);
    for (let i = 0; i < 90; i++) {
      const t = r(); const x = r() * 200 - 20; const y = r() * H;
      // sparse speckles only where the road band roughly is: cheap rejection using diamond distance
      const sx = x, sy = y;
      const wx = (sx - OX) / (2 * U) + (sy - OY) / (2 * V), wy = (sy - OY) / (2 * V) - (sx - OX) / (2 * U);
      const dRing = Math.abs(Math.hypot(wx - LAND.cx, wy - LAND.cy) - LAND.roadR * Math.cos(Math.PI / 8));
      if (dRing < 0.42 || Math.hypot(wx - gwx - 0.55, wy - gwy - 0.55) < 0.9) {
        ctx.fillStyle = r() > 0.5 ? 'rgba(226,205,164,0.5)' : 'rgba(104,82,52,0.45)';
        ctx.beginPath(); ctx.ellipse(sx, sy, 1.5 + r() * 2.5, 1 + r() * 1.2, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function paintLawn() {
    const A = octScreen(LAND.R); // P4H: the fenced land is the 8-sided 3-rai octagon
    quad(A, grad2(0, 250, 0, 860, [[0, '#8cb14c'], [0.5, '#7da444'], [1, '#6a923a']]));
    // mowed arcs / tonal patches
    ctx.save(); path(A); ctx.clip();
    const r = rng(23);
    for (let i = 0; i < 90; i++) {
      const x = 80 + r() * 1280, y = 250 + r() * 640, rad = 30 + r() * 90;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, r() > 0.5 ? 'rgba(170,196,92,0.22)' : 'rgba(52,86,32,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // soft shading along the lower edge of the lawn
    const sh = ctx.createLinearGradient(0, 560, 0, 880);
    sh.addColorStop(0, 'rgba(30,52,18,0)'); sh.addColorStop(1, 'rgba(30,52,18,0.22)');
    ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // Water: moat ring around the house, small stream, lily pond.
  const POND = { x: 7.6, y: 13.35, r: 1.0 }; // P4H: pond moved to the left-front garden corner, clear of the entry lane + rice paddies
  const MOAT = { x: 7.6, y: 6.85, rx: 2.93, ry: 2.64, w: 0.32 };
  function paintWater() {
    const r = rng(31);
    // ── moat (organic ring around the house) ──
    const [mcx, mcy] = P(MOAT.x, MOAT.y, 0);
    blobBand(MOAT.x, MOAT.y, MOAT.rx + 0.16, MOAT.ry + 0.16, 0.16, 'rgba(104,124,58,0.6)');      // grass lip
    blobBand(MOAT.x, MOAT.y, MOAT.rx + 0.06, MOAT.ry + 0.06, 0.06, '#b49a6f');                    // stone rim
    const wg = ctx.createRadialGradient(mcx - 40, mcy - 25, 20, mcx, mcy, RX(MOAT.rx));
    wg.addColorStop(0, '#63b3a8'); wg.addColorStop(0.55, '#3f8b8a'); wg.addColorStop(1, '#2a6a70');
    blobBand(MOAT.x, MOAT.y, MOAT.rx, MOAT.ry, MOAT.w, wg);
    blobBand(MOAT.x, MOAT.y, MOAT.rx - MOAT.w + 0.025, MOAT.ry - MOAT.w + 0.025, 0.025, 'rgba(22,62,68,0.55)');
    // ripples
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2;
      const [wx, wy] = moatPoint(a, MOAT.w * 0.5);
      const [sx, sy] = P(wx, wy, 0);
      ctx.strokeStyle = r() > 0.5 ? 'rgba(210,244,232,0.55)' : 'rgba(28,74,76,0.4)';
      ctx.lineWidth = 1.3; ctx.beginPath();
      ctx.ellipse(sx, sy, 6 + r() * 9, 2 + r() * 2.5, 0, Math.PI * 1.05, Math.PI * 1.8); ctx.stroke();
    }
    ctx.restore();
    // ── stream moat → pond ──
    const spts = [[5.7, 8.85], [6.1, 10.1], [6.6, 11.4], [7.1, 12.4]];
    const sp = spts.map(([x, y]) => P(x, y, 0));
    for (const [lw, col] of [[24, 'rgba(104,124,58,0.55)'], [19, '#b49a6f'], [13, '#3f8b8a'], [5, '#63b3a8']]) {
      ctx.beginPath(); sp.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    }
    // ── pond (organic blob) ──
    const [pcx, pcy] = P(POND.x, POND.y, 0);
    blobPath(POND.x, POND.y, POND.r + 0.24, 'rgba(104,124,58,0.6)');
    blobPath(POND.x, POND.y, POND.r + 0.12, '#a08a62', '#6f5d41', 2);
    blobPath(POND.x, POND.y, POND.r, '#b9a57c', '#7e6a48', 2);
    const pg = ctx.createRadialGradient(pcx - 26, pcy - 20, 6, pcx, pcy, RX(POND.r));
    pg.addColorStop(0, '#7ac2b2'); pg.addColorStop(0.45, '#4a9590'); pg.addColorStop(1, '#22606b');
    blobPath(POND.x, POND.y, POND.r - 0.11, pg);
    blobPath(POND.x, POND.y, POND.r - 0.19, null, 'rgba(212,244,232,0.42)', 1.8);
    // water highlights
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * (POND.r - 0.34);
      const [sx, sy] = P(POND.x + Math.cos(a) * rr, POND.y + Math.sin(a) * rr * 0.95, 0);
      ctx.strokeStyle = r() > 0.45 ? 'rgba(218,246,235,0.55)' : 'rgba(28,74,76,0.35)';
      ctx.lineWidth = 1.2 + r();
      ctx.beginPath(); ctx.ellipse(sx, sy, 5 + r() * 10, 1.8 + r() * 2, 0, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
    }
    ctx.restore();
    // lily pads
    for (let i = 0; i < 24; i++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * (POND.r - 0.36);
      const lx = POND.x + Math.cos(a) * rr, ly = POND.y + Math.sin(a) * rr * 0.92;
      const size = 0.1 + r() * 0.09;
      const [sx, sy] = P(lx, ly, 0.02);
      const rot = r() * Math.PI;
      ellP(sx, sy, RX(size), RY(size), r() > 0.4 ? '#5da04a' : '#74b055', 'rgba(30,66,30,0.8)', 1.3);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(rot) * RX(size), sy + Math.sin(rot) * RY(size));
      ctx.strokeStyle = 'rgba(32,72,38,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
      if (r() > 0.62) {
        // pink lotus flower
        const fx = sx - RX(size) * 0.3, fy = sy - RY(size) * 0.5;
        ellP(fx, fy, 3.4, 2.8, '#f6c3d6', '#c97d9c', 0.9);
        ellP(fx - 2.4, fy + 1.4, 2.6, 2, '#f9dbe7', '#c97d9c', 0.8);
        ellP(fx + 2.4, fy + 1.2, 2.4, 2, '#f3b3ca', '#c97d9c', 0.8);
        ellP(fx, fy - 1.2, 1.6, 1.4, '#f6e08a');
      }
    }
    // a few pads in the moat
    for (let i = 0; i < 12; i++) {
      const a = 0.3 + r() * (Math.PI * 2 - 0.6);
      const [wx, wy] = moatPoint(a, MOAT.w * 0.5);
      const [sx, sy] = P(wx, wy, 0.02);
      ellP(sx, sy, RX(0.07 + r() * 0.05), RY(0.07 + r() * 0.05), '#5da04a', 'rgba(30,66,30,0.8)', 1);
    }
  }

  function strokeWorldPath(worldPts, lw, style, dashed) {
    const pts = worldPts.map(([x, y]) => P(x, y, 0.01));
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (dashed) ctx.setLineDash(dashed);
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.stroke();
    ctx.restore();
  }
  // P4H: 8-direction lanes — one lane from the house ring to the middle of each of the 8 octagon faces,
  // plus the wide entry lane from the gate on the south face to the porch bridge (the bottom spoke).
  const RING_R = 3.7;
  const LANE_DIRS = [0, 90, 135, 180, 225, 270, 315].map((deg) => (deg * Math.PI) / 180);
  const SPOKE_T = [0.42, 0.68, 0.86, 1.0];
  const spokePts = (a) => SPOKE_T.map((t) => { const r = lerp(RING_R, LAND.apothem - 0.25, t); return [LAND.cx + Math.cos(a) * r, LAND.cy + Math.sin(a) * r]; });
  const ENTRY_LANE = [[14.33, 14.23], [13.64, 13.54], [12.6, 12.5], [11.65, 11.55], [10.8, 10.5], [10.05, 9.85], [9.45, 9.6], [8.5, 9.49], [7.65, 9.15], [7.2, 8.95]];

  function paintPaths() {
    for (const a of LANE_DIRS) {
      const pts = spokePts(a);
      strokeWorldPath(pts, 14, 'rgba(104,84,54,0.55)');
      strokeWorldPath(pts, 9, '#cfc5b2');
      strokeWorldPath(pts, 6, 'rgba(236,229,214,0.65)');
      strokeWorldPath(pts, 3, 'rgba(150,138,114,0.4)', [5, 9]);
    }
    const MAIN_PATH = ENTRY_LANE;
    for (const [pts, w] of [[ENTRY_LANE, 17]]) {
      strokeWorldPath(pts, w + 5, 'rgba(104,84,54,0.55)');
      strokeWorldPath(pts, w, '#cfc5b2');
      strokeWorldPath(pts, w - 3, 'rgba(236,229,214,0.65)');
      strokeWorldPath(pts, Math.max(2, w * 0.35), 'rgba(150,138,114,0.4)', [5, 9]);
    }
    // gravel speckles on the entry lane
    const r = rng(41);
    for (let i = 0; i < 130; i++) {
      const seg = Math.floor(r() * (MAIN_PATH.length - 1));
      const t = r(), a = MAIN_PATH[seg], b = MAIN_PATH[seg + 1];
      const x = lerp(a[0], b[0], t) + (r() - 0.5) * 0.22, y = lerp(a[1], b[1], t) + (r() - 0.5) * 0.22;
      const [sx, sy] = P(x, y, 0.02);
      ctx.fillStyle = r() > 0.5 ? 'rgba(250,246,235,0.7)' : 'rgba(130,118,96,0.6)';
      ctx.beginPath(); ctx.ellipse(sx, sy, 1 + r() * 1.8, 0.8 + r() * 1, 0, 0, Math.PI * 2); ctx.fill();
    }
    // wooden bridge where the entry lane crosses the moat
    drawBridge(8.5, 9.49, 0.34, 0.3);
  }
  function drawBridge(cx, cy, halfLen, halfW) {
    // direction along the path around (8.5, 9.5) → toward gate is +x, slightly +y
    const dir = [0.82, 0.57], perp = [0.57, -0.82];
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) =>
      P(cx + dir[0] * a * halfLen + perp[0] * b * halfW, cy + dir[1] * a * halfLen + perp[1] * b * halfW, 0.16));
    quad(pts, '#7d5c38', '#4c3620', 2);
    const inner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) =>
      P(cx + dir[0] * a * halfLen * 0.92 + perp[0] * b * halfW * 0.86, cy + dir[1] * a * halfLen * 0.92 + perp[1] * b * halfW * 0.86, 0.17));
    quad(inner, '#b08a5a');
    for (let i = -3; i <= 3; i++) {
      const a = i / 3.6;
      const p0 = P(cx + dir[0] * a * halfLen * 0.92 - perp[0] * halfW * 0.86, cy + dir[1] * a * halfLen * 0.92 - perp[1] * halfW * 0.86, 0.18);
      const p1 = P(cx + dir[0] * a * halfLen * 0.92 + perp[0] * halfW * 0.86, cy + dir[1] * a * halfLen * 0.92 + perp[1] * halfW * 0.86, 0.18);
      line([p0, p1], 'rgba(80,56,30,0.55)', 1.4);
    }
  }
  // ═══════════════════════════════════════════════════════════════════════════
  // 3. FENCE + GATE
  // ═══════════════════════════════════════════════════════════════════════════
  function drawFenceSpan(x0, y0, x1, y1) {
    for (const z of [0.30, 0.64]) {
      line([P(x0, y0, z), P(x1, y1, z)], '#5c3f24', 5.4);
      const a = P(x0, y0, z + 0.035), b = P(x1, y1, z + 0.035);
      line([[a[0], a[1] - 1.1], [b[0], b[1] - 1.1]], '#bd9259', 2.2);
    }
    for (const [x, y] of [[x0, y0], [x1, y1]]) {
      const a = P(x, y, 0), b = P(x, y, 0.98);
      line([a, b], '#583b20', 6.5);
      line([[a[0] - 1.3, a[1]], [b[0] - 1.3, b[1] - 1]], '#c69c62', 2);
      ellP(b[0], b[1], 3.6, 2.8, '#8a6238', '#452d17', 1.1);
    }
  }
  function addFenceRun(ax, ay, bx, by, skip) {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 0.85));
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const x0 = lerp(ax, bx, t0), y0 = lerp(ay, by, t0), x1 = lerp(ax, bx, t1), y1 = lerp(ay, by, t1);
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      if (skip && skip(mx, my)) continue;
      add(mx + my, () => drawFenceSpan(x0, y0, x1, y1));
    }
  }
  function addGate() {
    // P4H: gate rebuilt on the bottom (south) face of the octagon. G(u, v, z) maps the old roadside-gate
    // coordinates: u along the face (screen horizontal), v outward from the fence, z up.
    const [gx, gy] = gateWorld();
    // u = offset along the south face from the gate centre, v = offset outward (all callers pass px - 13.95 / py - 14.4)
    const G = (u, v, z = 0) => P(gx + u * SQ2 + v * SQ2, gy - u * SQ2 + v * SQ2, z);
    add(gx + gy + 4.0, () => { // depth: after the bottom-face fence (x+y = 27.18)
      // two open gate leaves swung inward from the posts
      for (const [px, py, qx, qy] of [[13.5, 14.4, 13.55, 13.75], [14.4, 14.4, 14.4, 13.55]]) {
        for (const z of [0.28, 0.66, 0.98]) {
          line([G(px - 13.95, py - 14.4, z), G(qx - 13.95, qy - 14.4, z - 0.06)], '#7a5a36', 4);
        }
        line([G(px - 13.95, py - 14.4, 0), G(px - 13.95, py - 14.4, 1.14)], '#4e341c', 7.4);
        const tp = G(px - 13.95, py - 14.4, 1.14);
        line([[tp[0] - 1.4, tp[1]], [G(px - 13.95, py - 14.4, 0)[0] - 1.4, G(px - 13.95, py - 14.4, 0)[1]]], '#c99f65', 2);
        ellP(tp[0], tp[1] - 2, 5, 4, '#2f2a20', '#d9c9a0', 1.2); // lantern cap
        ellP(tp[0], tp[1] - 2, 2.6, 2.2, '#ffe6a6');
      }
      // small sign over the gate
      line([G(13.56 - 13.95, 14.4 - 14.4, 1.3), G(14.34 - 13.95, 14.4 - 14.4, 1.3)], '#5c3f24', 5);
      const s0 = G(13.62 - 13.95, 14.4 - 14.4, 1.44), s1 = G(14.18 - 13.95, 14.4 - 14.4, 1.12);
      quad([s0, [s1[0], s1[1] - 2], s1, [s0[0], s0[1] + 12]], '#d8b97c', '#6d4d2a', 1.4);
      line([[s0[0] + 8, s0[1] + 3], [s0[0] + 24, s0[1] + 9]], 'rgba(90,64,34,0.7)', 2);
      line([[s0[0] + 14, s0[1] - 5], [s0[0] + 30, s0[1] + 1]], 'rgba(90,64,34,0.7)', 2);
      // gate posts + thatched little gable roof
      for (const px of [13.42, 14.48]) {
        line([G(px - 13.95, 14.4 - 14.4, 0), G(px - 13.95, 14.4 - 14.4, 1.9)], '#5a3d21', 7);
        line([G(px - 0.03 - 13.95, 14.4 - 14.4, 0), G(px - 0.03 - 13.95, 14.4 - 14.4, 1.9)], '#bd9259', 1.8);
      }
      const gR0 = G(13.24 - 13.95, 14.4 - 14.4, 2.12), gR1 = G(14.66 - 13.95, 14.4 - 14.4, 2.12);
      const gB0 = G(13.24 - 13.95, 14.08 - 14.4, 1.72), gB1 = G(14.66 - 13.95, 14.08 - 14.4, 1.72);
      const gF0 = G(13.24 - 13.95, 14.74 - 14.4, 1.7), gF1 = G(14.66 - 13.95, 14.74 - 14.4, 1.7);
      quad([gB0, gB1, gR1, gR0], '#b48d47', '#5e4620', 2);
      quad([gR0, gR1, gF1, gF0], grad2(gR0[0], gR0[1], gF0[0], gF0[1], [[0, '#e6c87e'], [0.55, '#cba558'], [1, '#a07b3c']]), '#5e4620', 2.2);
      const gt = rng(71);
      for (let i = 0; i < 26; i++) {
        const t = 0.15 + gt() * 0.85, u = gt();
        const px = lerp(lerp(gR0[0], gR1[0], u), lerp(gF0[0], gF1[0], u), t);
        const py = lerp(lerp(gR0[1], gR1[1], u), lerp(gF0[1], gF1[1], u), t);
        line([[px, py], [px + (gt() - 0.3) * 5, py + 6 + gt() * 6]], gt() > 0.5 ? 'rgba(250,228,160,0.55)' : 'rgba(110,82,36,0.45)', 1.4);
      }
      for (let i = 0; i <= 16; i++) {
        const t = i / 16, x = lerp(gF0[0], gF1[0], t), y = lerp(gF0[1], gF1[1], t);
        line([[x, y], [x + (gt() - 0.3) * 5, y + 6 + gt() * 5]], gt() > 0.5 ? '#d9b566' : '#9e7a3c', 2.2);
      }
      line([gR0, gR1], '#f2d88c', 4.6);
      line([[gR0[0], gR0[1] + 2], [gR1[0], gR1[1] + 2]], 'rgba(110,82,36,0.5)', 1.5);
    });
  }

  function addGardenFence(ax, ay, bx, by, bias = 0) {
    const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 0.44));
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const xa = lerp(ax, bx, t0), ya = lerp(ay, by, t0), xb = lerp(ax, bx, t1), yb = lerp(ay, by, t1);
      add((xa + xb) / 2 + (ya + yb) / 2 + bias, () => {
        // rails
        for (const z of [0.2, 0.44]) line([P(xa, ya, z), P(xb, yb, z)], '#c9a468', 3.4);
        for (const z of [0.24, 0.48]) line([P(xa, ya, z), P(xb, yb, z)], '#f0dcaa', 1.2);
        // pickets (two per span)
        for (const t of [0.14, 0.5, 0.86]) {
          const x = lerp(xa, xb, t), y = lerp(ya, yb, t);
          const a = P(x, y, 0), b = P(x, y, 0.58), c = P(x, y, 0.68);
          ctx.beginPath(); ctx.moveTo(a[0] - 4.2, a[1]); ctx.lineTo(b[0] - 4.2, b[1] + 3); ctx.lineTo(c[0], c[1]); ctx.lineTo(b[0] + 4.2, b[1] + 3); ctx.lineTo(a[0] + 4.2, a[1]); ctx.closePath();
          ctx.fillStyle = '#f3e2b6'; ctx.fill(); ctx.strokeStyle = '#6b4e2c'; ctx.lineWidth = 1.6; ctx.stroke();
          line([[a[0] - 2.6, a[1] - 1], [b[0] - 2.6, b[1] + 2]], 'rgba(255,250,232,0.75)', 1.1);
        }
      });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. TREES, PALMS, BUSHES
  // ═══════════════════════════════════════════════════════════════════════════
  const PALS = [
    ['#2e5a28', '#4b792f', '#8fb548', '#c2d86a'],
    ['#2a5428', '#42702c', '#7fa23e', '#b5cc60'],
    ['#35622b', '#548434', '#9bbf4c', '#cde07a'],
    ['#274d26', '#3e6b2b', '#749638', '#a9c255'],
  ];
  function drawTree(x, y, s = 1.2, variant = 0, opt = {}) {
    const pal = PALS[variant % PALS.length];
    if (!opt.noShadow) shadow(x + 0.1, y + 0.08, 0.6 * s, 0.24);
    const [bx, by] = P(x, y, 0);
    const topZ = 0.68 * s;
    const [tx, ty] = P(x + 0.015 * s, y, topZ);
    // trunk + branches
    line([[bx, by], [tx, ty]], '#5a3e22', 7.2 * s);
    line([[bx - 1.6 * s, by], [tx - 1.6 * s, ty + 2]], '#8c6439', 2.4 * s);
    line([[tx, ty + 6 * s], [tx - 16 * s, ty - 24 * s]], '#5a3e22', 3.2 * s);
    line([[tx, ty + 8 * s], [tx + 15 * s, ty - 22 * s]], '#5a3e22', 3.2 * s);
    const seed = Math.floor(hash(x * 1.7, y * 2.1) * 100000);
    const r = rng(seed + 17);
    const [cx, cy] = P(x, y, 1.22 * s);
    const R0 = 33 * s;
    const blobs = [];
    const n = 6 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.5;
      const rad = (0.42 + r() * 0.2) * R0;
      blobs.push([cx + Math.cos(a) * R0 * 0.5 + (r() - 0.5) * 6 * s, cy + Math.sin(a) * R0 * 0.36 + (r() - 0.5) * 4 * s, rad]);
    }
    blobs.push([cx, cy, R0 * 0.62]);
    // dark underside mass
    for (const [px, py, rad] of blobs) ellP(px + 2.5 * s, py + 4 * s, rad * 1.06, rad * 0.94, pal[0], 'rgba(20,44,20,0.75)', 2.2 * s);
    // mid foliage
    for (const [px, py, rad] of blobs) ellP(px, py, rad, rad * 0.9, pal[1], 'rgba(20,44,20,0.55)', 1.8 * s);
    // light crowns (sun from upper-left)
    for (const [px, py, rad] of blobs) ellP(px - rad * 0.16, py - rad * 0.2, rad * 0.66, rad * 0.58, pal[2]);
    // bright tips + leaf speckles
    for (let i = 0; i < 16; i++) {
      const b = blobs[Math.floor(r() * blobs.length)];
      const a = r() * Math.PI * 2, rr = r() * b[2] * 0.7;
      const px = b[0] + Math.cos(a) * rr, py = b[1] + Math.sin(a) * rr * 0.8;
      const light = py < cy + 2 * s;
      ellP(px, py, (2 + r() * 3.4) * s, (1.4 + r() * 2.2) * s, light ? pal[3] : pal[0], null, 0);
    }
    for (let i = 0; i < 4; i++) {
      const b = blobs[Math.floor(r() * blobs.length)];
      ellP(b[0] - b[2] * 0.28, b[1] - b[2] * 0.3, (4 + r() * 4) * s, (3 + r() * 3) * s, pal[3]);
    }
    if (opt.fruit) {
      for (let i = 0; i < 9; i++) {
        const b = blobs[Math.floor(r() * blobs.length)];
        const a = r() * Math.PI * 2, rr = r() * b[2] * 0.62;
        const fx = b[0] + Math.cos(a) * rr, fy = b[1] + Math.sin(a) * rr * 0.72;
        const col = r() > 0.5 ? '#e8663a' : '#f29a3c';
        ellP(fx, fy, 4.6 * s, 4.4 * s, col, 'rgba(96,38,16,0.8)', 1.2 * s);
        ellP(fx - 1.4 * s, fy - 1.5 * s, 1.6 * s, 1.4 * s, 'rgba(255,224,180,0.7)');
      }
    }
  }

  function drawBamboo(x, y, s = 1) {
    shadow(x + 0.12, y + 0.06, 0.55 * s, 0.2);
    const [bx, by] = P(x, y, 0);
    const r = rng(Math.floor(hash(x * 3.1, y * 1.7) * 100000) + 11);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const ox = (r() - 0.5) * 54 * s, lean = (r() - 0.5) * 28 * s, h = (118 + r() * 66) * s;
      const tx = bx + ox + lean, ty = by - h;
      ctx.beginPath(); ctx.moveTo(bx + ox, by); ctx.quadraticCurveTo(bx + ox + lean * 0.25, by - h * 0.55, tx, ty);
      ctx.strokeStyle = '#3a6529'; ctx.lineWidth = 5.6 * s; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = i % 2 ? '#8fbc60' : '#7baa50'; ctx.lineWidth = 2.9 * s; ctx.stroke();
      for (let j = 1; j <= 6; j++) {
        const t = j / 7;
        const px = lerp(bx + ox, tx, t) + Math.sin(t * Math.PI) * lean * 0.06, py = lerp(by, ty, t);
        line([[px - 2.8 * s, py], [px + 2.8 * s, py]], 'rgba(46,84,36,0.75)', 1.4 * s);
      }
      for (let j = 0; j < 8; j++) {
        const t = 0.48 + r() * 0.52;
        const px = lerp(bx + ox, tx, t), py = lerp(by, ty, t);
        const dir = r() > 0.5 ? 1 : -1;
        const len = (11 + r() * 15) * s;
        const ex = px + dir * len, ey = py - (0.2 + r() * 0.8) * len;
        const mx = (px + ex) / 2, my = (py + ey) / 2;
        ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.atan2(ey - py, ex - px));
        ctx.beginPath(); ctx.ellipse(0, 0, len * 0.62, len * 0.2, 0, 0, Math.PI * 2);
        ctx.fillStyle = r() > 0.5 ? '#4e8a36' : '#74ad4a'; ctx.fill();
        ctx.strokeStyle = 'rgba(28,60,24,0.75)'; ctx.lineWidth = 1 * s; ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawPalm(x, y, s = 1, opt = {}) {
    if (!opt.noShadow) shadow(x + 0.22, y + 0.1, 0.62 * s, 0.24);
    const [bx, by] = P(x, y, 0);
    const h = 112 * s;
    const tx = bx + 16 * s, ty = by - h;
    // curved trunk
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx - 6 * s, by - h * 0.55, tx, ty);
    ctx.strokeStyle = '#6f5b3c'; ctx.lineWidth = 9.5 * s; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx - 2.4 * s, by); ctx.quadraticCurveTo(bx - 8 * s, by - h * 0.55, tx - 2.4 * s, ty);
    ctx.strokeStyle = '#a68a5c'; ctx.lineWidth = 3.2 * s; ctx.stroke();
    for (let i = 1; i < 9; i++) {
      const t = i / 9;
      const px = lerp(bx, tx, t) + Math.sin(t * Math.PI) * -5 * s, py = lerp(by, ty, t);
      line([[px - 4.4 * s, py], [px + 4.4 * s, py - 1.6 * s]], 'rgba(60,46,26,0.5)', 1.4 * s);
    }
    // fronds — angles from left through up to right, drooping at the tips
    const L = 62 * s;
    const angs = [-2.95, -2.55, -2.15, -1.82, -1.48, -1.16, -0.82, -0.48, -0.16];
    for (const [lw, col, lift] of [[10.5, '#1e401c', 0], [6.6, '#35622a', 0.6], [3.4, '#6a9c40', 1.8], [1.2, '#a6c85a', 2.8]]) {
      for (const a of angs) {
        const dx = Math.cos(a) * L, dy = Math.sin(a) * L * 0.42 + L * 0.30;
        const cxp = tx + dx * 0.52, cyp = ty + dy * 0.5 - 15 * s - lift;
        ctx.beginPath(); ctx.moveTo(tx, ty - lift);
        ctx.quadraticCurveTo(cxp, cyp, tx + dx, ty + dy - lift * 0.4);
        ctx.strokeStyle = col; ctx.lineWidth = lw * s; ctx.lineCap = 'round'; ctx.stroke();
      }
    }
    // leaflet ticks along the fronds
    ctx.strokeStyle = 'rgba(38,78,32,0.55)'; ctx.lineWidth = 1.2 * s;
    for (const a of angs) {
      const dx = Math.cos(a) * L, dy = Math.sin(a) * L * 0.42 + L * 0.30;
      for (let j = 1; j <= 5; j++) {
        const t = 0.25 + j * 0.14;
        const px = tx + dx * t, py = ty + dy * (t * t * 0.6 + t * 0.4) - 7 * s;
        ctx.beginPath(); ctx.moveTo(px - 4 * s, py - 3 * s); ctx.lineTo(px + 4 * s, py + 3 * s); ctx.stroke();
      }
    }
    // coconut cluster
    for (const [ox, oy, rr] of [[-5, 3, 4.4], [1, 5, 4.2], [5, 2, 3.8]]) {
      ellP(tx + ox * s, ty + oy * s, rr * s, rr * s, '#7a5a30', '#503a1c', 1);
    }
  }

  function drawBush(x, y, s = 1, flowers = 0) {
    shadow(x + 0.05, y + 0.05, 0.36 * s, 0.2);
    const [cx, cy] = P(x, y, 0.2 * s);
    const pal = PALS[Math.floor(hash(x, y) * 4)];
    const r = rng(Math.floor(hash(x + 3, y + 7) * 9999) + 3);
    const blobs = [];
    for (let i = 0; i < 5; i++) blobs.push([cx + (r() - 0.5) * 26 * s, cy + (r() - 0.5) * 12 * s - 4 * s, (9 + r() * 7) * s]);
    for (const [px, py, rad] of blobs) ellP(px + 1.5 * s, py + 2.4 * s, rad * 1.05, rad * 0.85, pal[0], 'rgba(20,44,20,0.75)', 1.8 * s);
    for (const [px, py, rad] of blobs) ellP(px, py, rad, rad * 0.86, pal[1], 'rgba(20,44,20,0.55)', 1.5 * s);
    for (const [px, py, rad] of blobs) ellP(px - rad * 0.2, py - rad * 0.24, rad * 0.56, rad * 0.46, pal[2]);
    if (flowers) {
      for (let i = 0; i < flowers; i++) {
        const b = blobs[Math.floor(r() * blobs.length)];
        ellP(b[0] + (r() - 0.5) * b[2] * 1.2, b[1] + (r() - 0.5) * b[2] * 0.7, 2.2 * s, 2 * s, ['#f2d16b', '#f4f0e2', '#e58aa8'][i % 3]);
      }
    }
  }

  // Iso box helper: visible faces are +y (lit) and +x (shaded) plus the top.
  function box(x0, y0, x1, y1, h, cols, z0 = 0) {
    const z = z0 + h;
    quad([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z), P(x0, y1, z)], cols.y, cols.line, cols.lw || 1.2);
    quad([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z), P(x1, y0, z)], cols.x, cols.line, cols.lw || 1.2);
    quad([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], cols.top, cols.line, cols.lw || 1.2);
  }
  function cylinder(cx, cy, z0, z1, rW, cols, lineCol) {
    const [bx, by] = P(cx, cy, z0), [tx, ty] = P(cx, cy, z1);
    const rx = RX(rW), ry = RY(rW);
    // side
    const g = ctx.createLinearGradient(bx - rx, 0, bx + rx, 0);
    g.addColorStop(0, cols.sideDark); g.addColorStop(0.32, cols.side); g.addColorStop(0.62, cols.sideLight); g.addColorStop(1, cols.sideDark);
    ctx.beginPath();
    ctx.moveTo(bx - rx, by); ctx.lineTo(bx - rx, ty);
    ctx.ellipse(bx, ty, rx, ry, 0, Math.PI, 0, true); // top arc? (draw as top half ellipse from 180→0)
    ctx.lineTo(bx + rx, by);
    ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI, false);
    ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    if (lineCol) { ctx.strokeStyle = lineCol; ctx.lineWidth = 1.4; ctx.stroke(); }
    // bottom edge shade
    ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI, false); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.stroke();
    // rings / bands
    if (cols.bands) {
      for (const t of cols.bands) {
        const yy = lerp(by, ty, t);
        ctx.beginPath(); ctx.ellipse(bx, yy, rx, ry, 0, 0.08, Math.PI - 0.08); ctx.strokeStyle = cols.bandCol || 'rgba(50,40,24,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
    // top face
    ellP(bx, ty, rx, ry, cols.top, lineCol, 1.4);
    ellP(bx - rx * 0.22, ty - ry * 0.22, rx * 0.55, ry * 0.5, cols.topHi || 'rgba(255,255,255,0.22)');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. PROPS — water tower, tool shed, drying terrace, greenhouse,
  //    garden beds, animal pen, stall, utility pole, reeds
  // ═══════════════════════════════════════════════════════════════════════════
  function drawTower(x, y) {
    shadow(x + 0.05, y + 0.05, 0.95, 0.24);
    // concrete pad
    groundEll(x, y, 0.62, '#a8a595', '#7d7a6c', 2, 0.02);
    const half = 0.3;
    const corners = [[-half, -half], [half, -half], [half, half], [-half, half]];
    // back legs first
    for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const a = P(x + sx * half, y + sy * half, 0), b = P(x + sx * half, y + sy * half, 2.05);
      line([a, b], '#5f6459', 5.2);
      line([[a[0] - 1, a[1]], [b[0] - 1, b[1]]], '#9a9e90', 1.6);
    }
    // cross braces on the two visible faces
    for (const z of [0.55, 1.15, 1.72]) {
      line([P(x - half, y + half, z), P(x + half, y + half, z)], '#666b5f', 3);
      line([P(x + half, y - half, z), P(x + half, y + half, z)], '#5a5f54', 3);
      line([P(x - half, y + half, z - 0.5), P(x + half, y + half, z)], 'rgba(95,100,88,0.85)', 2.2);
      line([P(x + half, y - half, z - 0.5), P(x + half, y + half, z)], 'rgba(85,90,79,0.85)', 2.2);
    }
    // platform
    box(x - 0.42, y - 0.42, x + 0.42, y + 0.42, 0.1, { y: '#7d7c6d', x: '#616154', top: '#989683', line: '#4f4e42' }, 2.0);
    // tank
    cylinder(x, y, 2.1, 3.0, 0.58, {
      side: '#8e948c', sideLight: '#b9beb4', sideDark: '#666b64', top: '#d4d6cb', topHi: '#f1f1e6',
      bands: [0.18, 0.52, 0.84], bandCol: 'rgba(60,66,60,0.4)',
    }, '#4c5049');
    // conical cap
    const [tx, ty] = P(x, y, 3.0);
    ellP(tx, ty - 4, RX(0.62), RY(0.62) * 0.7, '#7d837c', '#4c5049', 1.4);
    ellP(tx - RX(0.2), ty - 7, RX(0.3), RY(0.3) * 0.6, 'rgba(230,232,222,0.5)');
    // ladder on the right face
    for (const dx of [0.14, 0.24]) line([P(x + dx, y + half, 0), P(x + dx, y + half, 2.05)], '#3f3a2f', 1.8);
    for (let z = 0.25; z < 2.0; z += 0.22) line([P(x + 0.14, y + half, z), P(x + 0.24, y + half, z)], '#3f3a2f', 1.6);
    // pipe to pump hut
    line([P(x + 0.2, y + 0.3, 0.15), P(x + 0.95, y + 0.25, 0.15), P(x + 1.12, y + 0.1, 0.5)], '#555a52', 4);
  }
  function drawPumpHut(x, y) {
    shadow(x, y + 0.1, 0.62, 0.22);
    box(x - 0.42, y - 0.34, x + 0.42, y + 0.34, 0.86, { y: '#c9c2ad', x: '#9d9787', top: '#ddd6c2', line: '#6c6656', lw: 1.4 });
    // generator door + vent
    quad([P(x + 0.06, y + 0.34, 0.12), P(x + 0.34, y + 0.34, 0.12), P(x + 0.34, y + 0.34, 0.72), P(x + 0.06, y + 0.34, 0.72)], '#6e6a5b', '#4b4739', 1.4);
    for (let i = 0; i < 3; i++) line([P(x + 0.1, y + 0.34, 0.3 + i * 0.13), P(x + 0.3, y + 0.34, 0.3 + i * 0.13)], 'rgba(40,38,30,0.6)', 1.5);
    // corrugated mono-pitch roof
    const r0 = P(x - 0.52, y - 0.42, 0.98), r1 = P(x + 0.52, y - 0.42, 1.14), r2 = P(x + 0.52, y + 0.46, 0.86), r3 = P(x - 0.52, y + 0.46, 0.72);
    quad([r0, r1, r2, r3], grad2(r0[0], r0[1], r2[0], r2[1], [[0, '#aab0b0'], [1, '#717877']]), '#4f5453', 1.6);
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      line([[lerp(r0[0], r1[0], t), lerp(r0[1], r1[1], t)], [lerp(r3[0], r2[0], t), lerp(r3[1], r2[1], t)]], 'rgba(255,255,255,0.22)', 1.2);
    }
  }
  function drawBasin(x, y) {
    groundEll(x, y, 0.56, '#bdb7a5', '#8c8674', 2.4, 0.06);
    groundEll(x, y, 0.42, '#5b9d98', '#2f6668', 1.8, 0.10);
    groundEll(x - 0.08, y - 0.06, 0.16, 'rgba(210,240,230,0.45)', null, 0, 0.12);
  }

  function drawShed(x0, y0, x1, y1) {
    shadow((x0 + x1) / 2, (y0 + y1) / 2 + 0.1, 1.35, 0.26);
    // floor slab
    quad([P(x0, y0, 0.06), P(x1, y0, 0.06), P(x1, y1, 0.06), P(x0, y1, 0.06)], '#b09470', '#7c6243', 1.6);
    // back wall (y=y0, visible face +y)
    quad([P(x0, y0 + 0.06, 0.06), P(x1, y0 + 0.06, 0.06), P(x1, y0 + 0.06, 1.18), P(x0, y0 + 0.06, 1.18)],
      grad2(0, P(0, y0, 1.18)[1], 0, P(0, y0, 0.06)[1], [[0, '#94683d'], [1, '#6f4a2a']]), '#4d321b', 1.6);
    for (let i = 1; i < 7; i++) {
      const xx = lerp(x0, x1, i / 7);
      line([P(xx, y0 + 0.06, 0.08), P(xx, y0 + 0.06, 1.16)], 'rgba(60,38,20,0.42)', 1.4);
    }
    // interior shelves + stores (drawn on the back wall / floor)
    box(x0 + 0.15, y0 + 0.18, x0 + 0.72, y0 + 0.5, 0.42, { y: '#7b5732', x: '#5d3f22', top: '#a67a49', line: '#3f2a16' }, 0.06);
    for (const [u, c] of [[0.3, '#d9c48e'], [0.48, '#c9a05e'], [0.62, '#e3d7b0']]) {
      quad([P(x0 + u, y0 + 0.22, 0.48), P(x0 + u + 0.14, y0 + 0.22, 0.48), P(x0 + u + 0.14, y0 + 0.22, 0.72), P(x0 + u, y0 + 0.22, 0.72)], c, '#7a6840', 1);
    }
    box(x1 - 0.5, y0 + 0.2, x1 - 0.12, y0 + 0.62, 0.62, { y: '#8a6338', x: '#664726', top: '#ad834f', line: '#3f2a16' }, 0.06);
    // barrel
    cylinder(x0 + 0.95, y0 + 0.42, 0.06, 0.58, 0.15, { side: '#7a5a36', sideLight: '#a17b4d', sideDark: '#54391e', top: '#b89160', bands: [0.25, 0.75], bandCol: 'rgba(40,28,14,0.5)' }, '#3f2a16');
    // right wall (x=x1)
    quad([P(x1 - 0.05, y0, 0.06), P(x1 - 0.05, y1 - 0.2, 0.06), P(x1 - 0.05, y1 - 0.2, 1.05), P(x1 - 0.05, y0, 1.25)], '#5f4124', '#3f2a16', 1.4);
    // front posts
    for (const px of [x0 + 0.04, x1 - 0.08]) {
      line([P(px, y1 - 0.14, 0.06), P(px, y1 - 0.14, 1.16)], '#5b3d20', 5.2);
      line([P(px - 0.02, y1 - 0.14, 0.06), P(px - 0.02, y1 - 0.14, 1.16)], '#c0965d', 1.6);
    }
    // corrugated roof, sloping down toward the front
    const R = [[x0 - 0.22, y0 - 0.14, 1.68], [x1 + 0.22, y0 - 0.14, 1.68], [x1 + 0.22, y1 + 0.1, 1.16], [x0 - 0.22, y1 + 0.1, 1.16]].map((p) => P(...p));
    quad(R, grad2(R[0][0], R[0][1], R[3][0], R[3][1], [[0, '#b6b9b3'], [0.55, '#8e9491'], [1, '#6e7473']]), '#4b504f', 2);
    for (let i = 1; i < 16; i++) {
      const t = i / 16;
      line([[lerp(R[0][0], R[1][0], t), lerp(R[0][1], R[1][1], t)], [lerp(R[3][0], R[2][0], t), lerp(R[3][1], R[2][1], t)]], i % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(40,44,44,0.22)', 1.3);
    }
    // rust patches
    quad([[lerp(R[0][0], R[1][0], 0.08), lerp(R[0][1], R[1][1], 0.08)], [lerp(R[0][0], R[1][0], 0.24), lerp(R[0][1], R[1][1], 0.24)], [lerp(R[3][0], R[2][0], 0.26), lerp(R[3][1], R[2][1], 0.26)], [lerp(R[3][0], R[2][0], 0.1), lerp(R[3][1], R[2][1], 0.1)]], 'rgba(158,98,58,0.4)');
    // crates outside
    for (const [cx, cy, cw, ch] of [[x1 - 0.2, y1 + 0.12, 0.34, 0.3], [x1 + 0.2, y1 + 0.02, 0.3, 0.26], [x0 + 0.25, y1 + 0.18, 0.4, 0.32]]) {
      box(cx, cy, cx + cw, cy + cw * 0.8, ch, { y: '#c39a5f', x: '#94723f', top: '#dcb97c', line: '#5f4425' }, 0.06);
      line([P(cx + 0.02, cy + cw * 0.4, 0.06 + ch * 0.55), P(cx + cw - 0.02, cy + cw * 0.4, 0.06 + ch * 0.55)], 'rgba(84,60,32,0.6)', 1.4);
    }
  }

  function drawTerrace(x, y) {
    shadow(x + 0.04, y + 0.05, 1.16, 0.2);
    groundEll(x, y, 1.06, '#8f7f66', '#6e604a', 2, 0.06);
    groundEll(x, y, 1.0, '#c9b99c', '#9a8a6e', 1.6, 0.09);
    groundEll(x, y, 0.74, '#bfae90', '#a08f71', 1.2, 0.10);
    // dry trays arranged in the round terrace
    const trays = [[-0.42, -0.18, '#e2b955'], [-0.06, -0.36, '#c8623a'], [0.34, -0.24, '#ecd98c'], [-0.28, 0.22, '#8fae4e'], [0.1, 0.1, '#d99a4a'], [0.42, 0.24, '#b85a36']];
    for (const [dx, dy, c] of trays) {
      const [sx, sy] = P(x + dx, y + dy, 0.12);
      ellP(sx + 1.4, sy + 2.2, RX(0.2), RY(0.2), 'rgba(50,40,24,0.28)');
      ellP(sx, sy, RX(0.19), RY(0.19), '#a67c46', '#6e4e28', 1.6);
      ellP(sx, sy, RX(0.155), RY(0.155), c, 'rgba(90,64,30,0.5)', 1);
      const r = rng(Math.floor((dx + 3) * 100 + (dy + 3) * 37));
      for (let i = 0; i < 8; i++) {
        const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * 0.12;
        ellP(sx + Math.cos(a) * RX(rr), sy + Math.sin(a) * RY(rr), 2.2, 1.6, r() > 0.5 ? 'rgba(255,245,200,0.55)' : 'rgba(90,54,24,0.45)');
      }
    }
    // low stone edging stones
    const r = rng(55);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.3;
      const [sx, sy] = P(x + Math.cos(a) * 0.98, y + Math.sin(a) * 0.98, 0.1);
      ellP(sx, sy, 9 + r() * 4, 5 + r() * 2.4, r() > 0.5 ? '#b3a58c' : '#9b8d75', '#6f6350', 1.2);
    }
  }

  // P4H: the ground-mounted solar array was removed — the only solar panels are on the farmhouse roof
  // (see drawHouse: "roof-top solar array: 3 cols × 2 rows").
  // P4H: flooded rice paddies on the south face, flanking the entry lane. Corners use the entry-lane
  // coordinates: s along the lane from the land centre, d across the lane (+ = right of the lane on screen).
  const PADDIES = [
    { s0: 5.6, s1: 8.2, d0: 1.0, d1: 2.8, seed: 811 },   // right of the lane
    { s0: 5.6, s1: 8.2, d0: -2.8, d1: -1.0, seed: 823 }, // left of the lane
  ];
  function drawPaddy(p) {
    const { s0, s1, d0, d1 } = p;
    const cor = [[s0, d0], [s1, d0], [s1, d1], [s0, d1]].map(([s, d]) => P(...laneWorld(s, d), 0.02));
    // earthen bund around the paddy (wide ridge → sunlit top)
    quad(cor, null, 'rgba(104,84,54,0.6)', 26);
    quad(cor, null, '#a8854f', 18);
    quad(cor, null, '#d2b27c', 11);
    // flooded field (muddy water with a pale sky reflection)
    const [ax, ay] = cor[0], [cx2, cy2] = cor[2];
    quad(cor, grad2(ax, ay, cx2, cy2, [[0, '#a7c4c4'], [0.4, '#7ea6a0'], [1, '#5f8a86']]), 'rgba(70,60,40,0.65)', 2);
    // mud at the inner edge
    quad([[s0 + 0.08, d0], [s1 - 0.08, d0], [s1 - 0.08, d1], [s0 + 0.08, d1]].map(([s, d]) => P(...laneWorld(s, d), 0.03)), null, 'rgba(84,70,46,0.4)', 7);
    const r = rng(p.seed);
    const dLo = Math.min(d0, d1), dHi = Math.max(d0, d1);
    // rice hills in transplanted rows (rows run across the lane → horizontal on screen), water shows between hills
    for (let ss = s0 + 0.3; ss <= s1 - 0.22; ss += 0.34) {
      for (let dd = dLo + 0.2; dd <= dHi - 0.16; dd += 0.24) {
        const [wx, wy] = laneWorld(ss + (r() - 0.5) * 0.08, dd + (r() - 0.5) * 0.05);
        const [sx, sy] = P(wx, wy, 0.1);
        // reflection of the hill on the water
        ellP(sx + 1.2, sy + 2.0, 6.2, 2.6, 'rgba(34,58,52,0.32)');
        ellP(sx + 1.2, sy + 1.2, 4.0, 1.4, 'rgba(150,190,110,0.35)');
        // thin blades, taller in the middle of each hill
        for (let b = 0; b < 5; b++) {
          const off = (b - 2) * 2.1;
          const lean = off * 0.42 + (r() - 0.5) * 0.9;
          const hgt2 = 12 + r() * 6 - Math.abs(b - 2) * 1.6;
          line([[sx + off, sy], [sx + off + lean * 2.4, sy - hgt2]], b % 2 ? '#4c8f36' : '#76b447', 2);
          if (b === 2) ellP(sx + off + lean * 2.6, sy - hgt2 - 1.5, 1.9, 3.4, '#c8dc6a');
        }
      }
    }
    // water glints
    for (let i = 0; i < 34; i++) {
      const ss = lerp(s0 + 0.12, s1 - 0.12, r()), dd = lerp(dLo + 0.08, dHi - 0.08, r());
      const [sx, sy] = P(...laneWorld(ss, dd), 0.03);
      ctx.strokeStyle = r() > 0.4 ? 'rgba(232,248,246,0.62)' : 'rgba(40,72,70,0.4)';
      ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(sx, sy, 6 + r() * 10, 1.8 + r() * 1.6, 0, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
    }
  }

  function drawGreenhouse(x0, y0, x1, y1) {
    const midY = (y0 + y1) / 2, wallH = 0.78, ridgeZ = 1.5;
    shadow((x0 + x1) / 2, midY + 0.12, 1.35, 0.2);
    // interior soil + crop rows
    quad([P(x0 + 0.1, y0 + 0.1, 0.05), P(x1 - 0.1, y0 + 0.1, 0.05), P(x1 - 0.1, y1 - 0.1, 0.05), P(x0 + 0.1, y1 - 0.1, 0.05)], '#6d5639', '#4f3d28', 1.2);
    for (let c = 0; c < 4; c++) {
      const xx = lerp(x0 + 0.32, x1 - 0.32, c / 3);
      for (let j = 0; j < 7; j++) {
        const yy = lerp(y0 + 0.22, y1 - 0.22, j / 6);
        const [sx, sy] = P(xx, yy, 0.12);
        ellP(sx + 1, sy + 1.6, 7, 4.2, 'rgba(30,50,20,0.35)');
        ellP(sx, sy, 5.8, 4.2, '#4f8a35');
        ellP(sx - 1.6, sy - 1.6, 3.2, 2.4, '#8cbb4d');
      }
    }
    // corner posts
    for (const [px, py] of [[x0, y0], [x0, y1], [x1, y1]]) {
      line([P(px, py, 0), P(px, py, wallH)], '#e9efec', 3.4);
    }
    // translucent walls (+y then +x)
    quad([P(x0, y1, 0), P(x1, y1, 0), P(x1, y1, wallH), P(x0, y1, wallH)], 'rgba(238,248,244,0.30)', 'rgba(236,244,240,0.9)', 2);
    quad([P(x1, y0, 0), P(x1, y1, 0), P(x1, y1, wallH), P(x1, y0, wallH)], 'rgba(206,226,222,0.36)', 'rgba(236,244,240,0.9)', 2);
    // gable at x1
    quad([P(x1, y0, wallH), P(x1, y1, wallH), P(x1, midY, ridgeZ)], 'rgba(222,238,234,0.4)', 'rgba(236,244,240,0.95)', 2);
    // wall ribs
    for (const t of [0.25, 0.5, 0.75]) {
      const xx = lerp(x0, x1, t);
      line([P(xx, y1, 0), P(xx, y1, wallH)], 'rgba(236,244,240,0.6)', 1.6);
      const yy = lerp(y0, y1, t);
      line([P(x1, yy, 0), P(x1, yy, wallH)], 'rgba(236,244,240,0.55)', 1.6);
    }
    // roof — front slope
    const rA = P(x0 - 0.06, midY, ridgeZ), rB = P(x1 + 0.06, midY, ridgeZ);
    const eL = P(x0 - 0.06, y1 + 0.1, wallH - 0.03), eR = P(x1 + 0.06, y1 + 0.1, wallH - 0.03);
    quad([rA, rB, eR, eL], grad2(rA[0], rA[1], eL[0], eL[1], [[0, 'rgba(250,253,252,0.72)'], [1, 'rgba(224,240,236,0.5)']]), 'rgba(255,255,255,0.95)', 2.4);
    for (let i = 1; i < 7; i++) {
      const t = i / 7;
      line([[lerp(rA[0], rB[0], t), lerp(rA[1], rB[1], t)], [lerp(eL[0], eR[0], t), lerp(eL[1], eR[1], t)]], 'rgba(255,255,255,0.8)', 2);
    }
    // roof glint
    quad([[lerp(rA[0], rB[0], 0.12), lerp(rA[1], rB[1], 0.12)], [lerp(rA[0], rB[0], 0.34), lerp(rA[1], rB[1], 0.34)], [lerp(eL[0], eR[0], 0.42), lerp(eL[1], eR[1], 0.42)], [lerp(eL[0], eR[0], 0.24), lerp(eL[1], eR[1], 0.24)]], 'rgba(255,255,255,0.35)');
    line([rA, rB], '#f4f8f6', 3.2);
    // door on the +y wall
    quad([P(11.42, y1, 0.02), P(11.92, y1, 0.02), P(11.92, y1, 0.72), P(11.42, y1, 0.72)], 'rgba(255,255,255,0.16)', '#f4f7f5', 2.4);
    line([P(11.67, y1, 0.05), P(11.67, y1, 0.7)], 'rgba(244,247,245,0.8)', 1.6);
  }

  function drawBed(cx, x0, x1, y0, y1, kind, seed) {
    const zb = 0.13;
    quad([P(x0, y1, 0), P(x1, y1, 0), P(x1, y1, zb), P(x0, y1, zb)], '#5f4529', '#3f2c18', 1.2);
    quad([P(x1, y0, 0), P(x1, y1, 0), P(x1, y1, zb), P(x1, y0, zb)], '#4d3720', '#3f2c18', 1.2);
    quad([P(x0, y0, zb), P(x1, y0, zb), P(x1, y1, zb), P(x0, y1, zb)], '#7d5c3a', '#4a3520', 1.4);
    // timber edging along the top
    line([P(x0, y0, zb + 0.01), P(x1, y0, zb + 0.01)], '#b18d5d', 3);
    line([P(x0, y1, zb + 0.01), P(x1, y1, zb + 0.01)], '#9a7849', 3);
    // soil furrows
    for (const t of [0.3, 0.7]) line([P(lerp(x0, x1, t), y0 + 0.12, zb + 0.005), P(lerp(x0, x1, t), y1 - 0.12, zb + 0.005)], 'rgba(70,48,26,0.5)', 2.2);
    const r = rng(seed);
    const rows = 7;
    for (let j = 0; j < rows; j++) {
      const yy = lerp(y0 + 0.16, y1 - 0.16, j / (rows - 1));
      const xx = cx + (r() - 0.5) * 0.05;
      const [sx, sy] = P(xx, yy, zb + 0.06);
      ellP(sx + 1.5, sy + 2, 8, 4.6, 'rgba(28,44,18,0.35)');
      if (kind === 'cabbage') {
        ellP(sx, sy, 8.4, 6.2, '#3f7a30');
        ellP(sx - 0.8, sy - 1.2, 6.2, 4.6, '#64a041');
        ellP(sx - 2.4, sy - 2.4, 3.4, 2.4, '#a2cc62');
        ellP(sx, sy, 2.2, 1.4, '#4a8436');
      } else if (kind === 'lettuce') {
        ellP(sx, sy, 7.2, 5.2, '#5a9638');
        ellP(sx - 1, sy - 1.4, 5, 3.4, '#8fbf4f');
        ellP(sx - 2.2, sy - 2.4, 2.4, 1.6, '#c6e07c');
      } else if (kind === 'carrot') {
        for (let a = 0; a < 3; a++) line([[sx + (a - 1) * 2, sy + 2], [sx + (a - 1) * 5, sy - 7 - a]], '#4e8d38', 2.2);
        ellP(sx - 2, sy + 2.4, 2.2, 1.8, '#e08a34');
        ellP(sx + 2.4, sy + 2, 2, 1.6, '#d67d2c');
      } else {
        // pepper / tall greens
        line([P(xx, yy, zb), P(xx, yy, zb + 0.24)], '#3f7430', 2.2);
        ellP(sx - 1, sy - 8, 5, 3.6, '#5e9c3c');
        ellP(sx - 2.4, sy - 9.6, 2.6, 1.8, '#a7cf61');
        if (j % 2 === 0) { ellP(sx + 2.6, sy - 4.6, 2.4, 2, '#d94c38'); ellP(sx + 2, sy - 5.2, 1, 0.8, '#f6a08c'); }
      }
    }
    // corner stakes
    for (const [px, py] of [[x0 + 0.03, y0 + 0.04], [x1 - 0.03, y1 - 0.04]]) line([P(px, py, 0.02), P(px, py, 0.34)], '#8a6a3e', 2.6);
  }

  function penRail(ax, ay, bx, by) {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 0.62));
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const xa = lerp(ax, bx, t0), ya = lerp(ay, by, t0), xb = lerp(ax, bx, t1), yb = lerp(ay, by, t1);
      for (const z of [0.22, 0.47]) {
        line([P(xa, ya, z), P(xb, yb, z)], '#5c3f24', 4);
        const a = P(xa, ya, z + 0.03), b = P(xb, yb, z + 0.03);
        line([[a[0], a[1] - 0.8], [b[0], b[1] - 0.8]], '#bd9259', 1.8);
      }
      const a = P(xa, ya, 0), b = P(xa, ya, 0.74);
      line([a, b], '#583b20', 5);
      line([[a[0] - 1, a[1]], [b[0] - 1, b[1]]], '#c69c62', 1.5);
      ellP(b[0], b[1], 2.8, 2.2, '#8a6238', '#452d17', 1);
    }
  }
  function drawChicken(x, y, s, col) {
    const [sx, sy] = P(x, y, 0.1);
    ellP(sx + 1, sy + 1.6, 8.5 * s, 6.4 * s, 'rgba(40,30,14,0.28)');
    // legs
    line([[sx - 2 * s, sy + 1.5 * s], [sx - 2.5 * s, sy + 6 * s]], '#c98f3a', 1.6 * s);
    line([[sx + 2 * s, sy + 1.5 * s], [sx + 2.4 * s, sy + 6 * s]], '#c98f3a', 1.6 * s);
    // tail
    ellP(sx + 7 * s, sy - 2.6 * s, 4.4 * s, 3 * s, col.x);
    // body
    ellP(sx, sy - 1 * s, 8.4 * s, 6.2 * s, col.y, 'rgba(80,56,30,0.55)', 1 * s);
    ellP(sx - 1.6 * s, sy - 2.6 * s, 4.8 * s, 3.2 * s, col.top);
    // head + neck
    ellP(sx - 4.4 * s, sy - 7 * s, 4 * s, 3.8 * s, col.y, 'rgba(80,56,30,0.55)', 0.9 * s);
    ellP(sx - 5.5 * s, sy - 8.2 * s, 1.8 * s, 1.4 * s, '#e04a36');
    ellP(sx - 3.2 * s, sy - 8.4 * s, 1.4 * s, 1.2 * s, '#e04a36');
    // beak
    ctx.beginPath(); ctx.moveTo(sx - 8.2 * s, sy - 6.6 * s); ctx.lineTo(sx - 11 * s, sy - 5.6 * s); ctx.lineTo(sx - 8.4 * s, sy - 5 * s); ctx.closePath(); ctx.fillStyle = '#eda83a'; ctx.fill();
  }
  function drawPen() {
    const x0 = 2.65, x1 = 5.7, y0 = 9.8, y1 = 12.9;
    const r = rng(77);
    // back + left pen rails (drawn before coop/chickens)
    penRail(x0, y0, x1, y0);
    penRail(x0, y0, x0, y1);
    // hay mound
    for (const [hx, hy, hs] of [[5.15, 12.35, 1], [4.75, 12.55, 0.7]]) {
      const [sx, sy] = P(hx, hy, 0.22);
      ellP(sx + 2, sy + 3, 26 * hs, 14 * hs, 'rgba(50,36,16,0.25)');
      ellP(sx, sy, 24 * hs, 13 * hs, '#c79d4d', '#8f6c30', 1.6);
      ellP(sx - 4 * hs, sy - 4 * hs, 15 * hs, 8 * hs, '#e8c670');
      for (let i = 0; i < 10; i++) line([[sx + (r() - 0.5) * 34 * hs, sy + (r() - 0.4) * 16 * hs], [sx + (r() - 0.5) * 42 * hs, sy + (r() - 0.2) * 20 * hs]], 'rgba(140,102,44,0.6)', 1.5);
    }
    // coop
    const a0 = 3.0, a1 = 4.6, b0 = 10.05, b1 = 11.2, midY = (b0 + b1) / 2, wallH = 0.8, ridgeZ = 1.38;
    shadow((a0 + a1) / 2, midY + 0.12, 0.95, 0.26);
    quad([P(a0, b1, 0), P(a1, b1, 0), P(a1, b1, wallH), P(a0, b1, wallH)],
      grad2(0, P(0, b1, wallH)[1], 0, P(0, b1, 0)[1], [[0, '#9a6f42'], [1, '#6d4a29']]), '#432b15', 1.8);
    for (let i = 1; i < 6; i++) line([P(lerp(a0, a1, i / 6), b1, 0.04), P(lerp(a0, a1, i / 6), b1, wallH - 0.02)], 'rgba(60,38,20,0.42)', 1.4);
    // dark doorway
    quad([P(3.28, b1, 0.05), P(4.05, b1, 0.05), P(4.05, b1, 0.62), P(3.28, b1, 0.62)], '#2e1f12', '#402816', 2.4);
    // roost bars inside the doorway
    for (const zz of [0.24, 0.4]) line([P(3.34, b1 + 0.01, zz), P(3.99, b1 + 0.01, zz)], 'rgba(190,150,96,0.7)', 2.4);
    // right wall
    quad([P(a1, b0, 0), P(a1, b1, 0), P(a1, b1, wallH), P(a1, b0, wallH)], '#5e3f23', '#3f2a16', 1.6);
    quad([P(a1, b0, wallH), P(a1, b1, wallH), P(a1, midY, ridgeZ)], '#7a5531', '#3f2a16', 1.8);
    ellP(P(a1, midY, 0.95)[0], P(a1, midY, 0.95)[1], 5, 6, '#33261a', '#c9a26a', 1.6);
    // thatched gable roof sloping toward the viewer
    const R0 = P(a0 - 0.16, midY, ridgeZ + 0.02), R1 = P(a1 + 0.16, midY, ridgeZ + 0.02), E1 = P(a1 + 0.26, b1 + 0.22, wallH - 0.04), E0 = P(a0 - 0.26, b1 + 0.22, wallH - 0.04);
    quad([R0, R1, E1, E0], grad2(R0[0], R0[1], E0[0], E0[1], [[0, '#e3c47a'], [0.5, '#c9a256'], [1, '#9a7638']]), '#5e4620', 2.2);
    const rt = rng(58);
    for (let i = 0; i < 30; i++) {
      const t = 0.2 + rt() * 0.8, u = rt();
      const px = lerp(lerp(R0[0], R1[0], u), lerp(E0[0], E1[0], u), t);
      const py = lerp(lerp(R0[1], R1[1], u), lerp(E0[1], E1[1], u), t);
      line([[px, py], [px + (rt() - 0.3) * 5, py + 7 + rt() * 7]], rt() > 0.5 ? 'rgba(250,228,160,0.55)' : 'rgba(110,82,36,0.45)', 1.4);
    }
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, x = lerp(E0[0], E1[0], t), y = lerp(E0[1], E1[1], t);
      line([[x, y], [x + (rt() - 0.3) * 5, y + 6 + rt() * 5]], rt() > 0.5 ? '#d9b566' : '#9e7a3c', 2.2);
    }
    line([R0, R1], '#f0d488', 4.6);
    line([[R0[0], R0[1] + 2], [R1[0], R1[1] + 2]], 'rgba(110,82,36,0.5)', 1.5);
    // ramp from doorway
    quad([P(3.34, b1, 0.4), P(3.99, b1, 0.4), P(3.94, b1 + 0.52, 0.04), P(3.4, b1 + 0.52, 0.04)], '#b18b58', '#5e4526', 1.6);
    for (let i = 1; i < 5; i++) line([P(lerp(3.36, 3.98, i / 5), b1 + 0.01, 0.38), P(lerp(3.42, 3.94, i / 5), b1 + 0.5, 0.06)], 'rgba(80,58,30,0.45)', 1.4);
    // feed trough
    box(4.85, 11.75, 5.35, 11.98, 0.16, { y: '#9c7a48', x: '#755a34', top: '#c8a366', line: '#4c3920' }, 0.03);
    // chickens
    drawChicken(4.3, 11.75, 0.95, { y: '#f2ead8', x: '#cfc4ac', top: '#fffaf0' });
    drawChicken(4.85, 11.3, 0.85, { y: '#c98a45', x: '#9a6630', top: '#e3ad6b' });
    drawChicken(5.35, 11.35, 0.9, { y: '#f4ecd9', x: '#cfc4ac', top: '#fffaf0' });
    drawChicken(4.1, 12.2, 0.9, { y: '#8a5a34', x: '#66401f', top: '#b07a4b' });
    drawChicken(5.0, 12.05, 0.8, { y: '#f2ead8', x: '#cfc4ac', top: '#fffaf0' });
    drawChicken(4.55, 12.55, 0.85, { y: '#c98a45', x: '#9a6630', top: '#e3ad6b' });
    drawChicken(3.7, 10.95, 0.8, { y: '#f4ecd9', x: '#cfc4ac', top: '#fffaf0' });
    // front pen rails (right edge with opening near the top)
    penRail(x1, 10.65, x1, y1);
    penRail(x0, y1, x1, y1);
  }

  function jar(x, y, z, s = 1) {
    const [sx, sy] = P(x, y, z);
    const g = ctx.createRadialGradient(sx - 3 * s, sy - 6 * s, 1, sx, sy - 4 * s, 12 * s);
    g.addColorStop(0, '#e0a070'); g.addColorStop(0.55, '#b9693c'); g.addColorStop(1, '#7c4222');
    ellP(sx, sy - 5 * s, 8 * s, 9 * s, g, '#6a3a1e', 1.2);
    ellP(sx, sy - 13 * s, 5.2 * s, 2.8 * s, '#c77a49', '#6a3a1e', 1.1);
    ellP(sx - 2.6 * s, sy - 8.6 * s, 2 * s, 3.2 * s, 'rgba(255,214,170,0.45)');
  }
  function drawStall() {
    const x0 = 8.55, x1 = 9.85, y0 = 13.02, y1 = 13.78, midY = (y0 + y1) / 2;
    shadow((x0 + x1) / 2, midY + 0.12, 0.95, 0.26);
    // posts
    for (const [px, py] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      line([P(px, py, 0), P(px, py, 1.05)], '#6a4a2a', 5.2);
      line([P(px - 0.02, py, 0), P(px - 0.02, py, 1.05)], '#b58c57', 1.6);
    }
    // back panel with hanging goods
    quad([P(x0 + 0.1, y0 + 0.04, 0.1), P(x1 - 0.1, y0 + 0.04, 0.1), P(x1 - 0.1, y0 + 0.04, 0.95), P(x0 + 0.1, y0 + 0.04, 0.95)], '#8f6a40', '#4e351c', 1.6);
    for (const [hx, hy, hz, col] of [[x0 + 0.35, y0 + 0.06, 0.82, '#d9b25a'], [x0 + 0.62, y0 + 0.06, 0.74, '#b7543a'], [x0 + 0.9, y0 + 0.06, 0.8, '#7fa046']]) {
      const [sx, sy] = P(hx, hy, hz);
      line([[sx, sy - 12], [sx, sy - 4]], 'rgba(70,50,26,0.7)', 1.6);
      ellP(sx, sy, 6, 7, col, '#5a4020', 1.2);
    }
    // counter
    box(x0 + 0.08, y1 - 0.34, x1 - 0.06, y1 - 0.02, 0.5, { y: '#a67c4c', x: '#7b5832', top: '#c9a36c', line: '#4e351c' }, 0.02);
    // goods on the counter
    jar(x0 + 0.3, y1 - 0.2, 0.52, 0.72);
    jar(x0 + 0.56, y1 - 0.14, 0.52, 0.6);
    // potted herbs
    for (const [px, py] of [[x0 + 0.82, y1 - 0.18], [x0 + 1.04, y1 - 0.15]]) {
      cylinder(px, py, 0.52, 0.66, 0.07, { side: '#b06a3f', sideLight: '#d18d5d', sideDark: '#7a4322', top: '#4a3018' }, '#5e3419');
      const [sx, sy] = P(px, py, 0.8);
      ellP(sx, sy, 8, 7, '#3f7a30'); ellP(sx - 2, sy - 2.4, 5, 4, '#7fb347'); ellP(sx + 3, sy + 2, 4.6, 3.6, '#5d9a3c');
    }
    // thatched hip roof
    const A = P(x0 + 0.26, midY, 1.6), B = P(x1 - 0.2, midY, 1.6);
    const eL = P(x0 - 0.24, y1 + 0.2, 1.0), eR = P(x1 + 0.24, y1 + 0.2, 1.0), eBR = P(x1 + 0.24, y0 - 0.2, 1.0);
    const strawG = grad2(A[0], A[1], eL[0], eL[1], [[0, '#e0c074'], [0.55, '#c79f52'], [1, '#9c7736']]);
    quad([A, B, eR, eL], strawG, '#6e5124', 2);
    quad([B, eBR, eR], '#a98343', '#6e5124', 2);
    // thatch strands
    const r = rng(91);
    for (let i = 0; i < 46; i++) {
      const t = r();
      const xa = lerp(A[0], B[0], t), ya = lerp(A[1], B[1], t);
      const xb = lerp(eL[0], eR[0], t), yb = lerp(eL[1], eR[1], t);
      const tt = 0.25 + r() * 0.75;
      const sx = lerp(xa, xb, tt), sy = lerp(ya, yb, tt);
      line([[sx, sy], [sx + (r() - 0.3) * 8, sy + 9 + r() * 9]], r() > 0.5 ? 'rgba(250,228,160,0.55)' : 'rgba(110,82,36,0.5)', 1.6);
    }
    // fringe along the eave
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const x = lerp(eL[0], eR[0], t), y = lerp(eL[1], eR[1], t);
      line([[x, y], [x + (r() - 0.3) * 6, y + 7 + r() * 6]], r() > 0.5 ? '#d9b566' : '#9e7a3c', 2);
    }
    // ridge cap
    line([A, B], '#f0d488', 5);
    line([[A[0], A[1] + 2], [B[0], B[1] + 2]], 'rgba(110,82,36,0.5)', 1.6);
    // bench beside the stall
    box(10.15, 13.5, 10.85, 13.68, 0.08, { y: '#b28a56', x: '#86643a', top: '#d2ad76', line: '#513a1e' }, 0.3);
    for (const lx of [10.22, 10.78]) line([P(lx, 13.59, 0), P(lx, 13.59, 0.3)], '#6c5030', 4);
    // basket with produce
    const [bx, by] = P(x0 + 0.32, y1 + 0.18, 0.04);
    ellP(bx + 2, by + 3, 15, 8, 'rgba(40,30,14,0.25)');
    ellP(bx, by, 14, 8, '#b58a4e', '#6e4e26', 1.6);
    for (let i = 0; i < 6; i++) ellP(bx - 9 + i * 3.6, by - 4 + (i % 2) * 2, 3.4, 2.8, i % 2 ? '#d9553a' : '#e6b64a');
  }

  function drawPole(x, y) {
    const [bx, by] = P(x, y, 0);
    shadow(x + 0.2, y + 0.04, 0.35, 0.3);
    const top = P(x, y, 3.85);
    // concrete base
    quad([[bx - 7, by + 4], [bx + 7, by + 4], [bx + 5, by - 10], [bx - 5, by - 10]], '#b9b6a8', '#77746a', 1.4);
    // pole
    line([[bx, by], [top[0], top[1]]], '#584838', 7.2);
    line([[bx - 1.8, by], [top[0] - 1.6, top[1]]], '#9a856a', 2.2);
    // cross-arm
    const a = P(x - 0.42, y, 3.56), b = P(x + 0.42, y, 3.56);
    line([a, b], '#4e4032', 5);
    line([[a[0], a[1] - 1.4], [b[0], b[1] - 1.4]], '#96826a', 1.6);
    for (const t of [0.1, 0.9]) ellP(lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 6, 2.6, 4.2, '#e6e2d6', '#6c675c', 1.1);
    // small solar panel + lamp
    const pA = P(x + 0.1, y - 0.02, 3.0), pB = P(x + 0.42, y - 0.02, 3.12), pC = P(x + 0.42, y + 0.24, 2.82), pD = P(x + 0.1, y + 0.24, 2.7);
    quad([pA, pB, pC, pD], '#2a4a8e', '#dfe7ee', 1.8);
    line([[lerp(pA[0], pD[0], 0.5), lerp(pA[1], pD[1], 0.5)], [lerp(pB[0], pC[0], 0.5), lerp(pB[1], pC[1], 0.5)]], 'rgba(220,232,246,0.6)', 1.1);
    const lamp = P(x - 0.3, y, 3.36);
    line([[lamp[0] - 8, lamp[1] + 4], [lamp[0], lamp[1] - 2]], '#4e4032', 3);
    ellP(lamp[0] - 10, lamp[1] + 5, 6.4, 3.6, '#e9e6da', '#5a554a', 1.3);
    const gg = ctx.createRadialGradient(lamp[0] - 11, lamp[1] + 7, 0, lamp[0] - 11, lamp[1] + 7, 26);
    gg.addColorStop(0, 'rgba(255,236,170,0.55)'); gg.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(lamp[0] - 11, lamp[1] + 7, 26, 0, Math.PI * 2); ctx.fill();
    // wire to the house roof
    const w0 = P(x, y, 3.72);
    const w1 = P(9.2, 6.9, 2.95);
    ctx.beginPath(); ctx.moveTo(w0[0], w0[1] - 4);
    ctx.quadraticCurveTo((w0[0] + w1[0]) / 2, Math.max(w0[1], w1[1]) + 34, w1[0], w1[1]);
    ctx.strokeStyle = 'rgba(36,34,30,0.8)'; ctx.lineWidth = 1.7; ctx.stroke();
  }

  function drawReeds() {
    const r = rng(303);
    const spots = [];
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2;
      spots.push([POND.x + Math.cos(a) * (POND.r + 0.1 + r() * 0.12), POND.y + Math.sin(a) * (POND.r + 0.1 + r() * 0.12)]);
    }
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2;
      spots.push([MOAT.x + Math.cos(a) * (MOAT.rx + 0.06), MOAT.y + Math.sin(a) * (MOAT.ry + 0.06)]);
    }
    for (const [wx, wy] of spots) {
      add(wx + wy + 0.05, () => {
        const [sx, sy] = P(wx, wy, 0);
        const n = 3 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const ox = (r() - 0.5) * 14, h = 16 + r() * 18, lean = (r() - 0.5) * 9;
          ctx.beginPath(); ctx.moveTo(sx + ox, sy);
          ctx.quadraticCurveTo(sx + ox + lean * 0.4, sy - h * 0.6, sx + ox + lean, sy - h);
          ctx.strokeStyle = r() > 0.4 ? '#4c7f32' : '#6a9a3e'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
          if (r() > 0.55) { ellP(sx + ox + lean, sy - h - 2, 2.4, 5.4, '#7a5230', '#4e331c', 0.8); }
        }
      });
    }
    // bank rocks around the pond
    const rr = rng(404);
    for (let i = 0; i < 16; i++) {
      const a = rr() * Math.PI * 2;
      const wx = POND.x + Math.cos(a) * (POND.r + 0.2 + rr() * 0.08), wy = POND.y + Math.sin(a) * (POND.r + 0.2 + rr() * 0.08);
      add(wx + wy + 0.04, () => {
        const [sx, sy] = P(wx, wy, 0.04);
        ellP(sx + 2, sy + 2, 12 + rr() * 7, 7 + rr() * 3, 'rgba(30,40,20,0.22)');
        ellP(sx, sy, 11 + rr() * 7, 6 + rr() * 3.4, rr() > 0.5 ? '#aaa595' : '#8f8c7e', '#5f5c50', 1.3);
        ellP(sx - 3, sy - 2, 5, 2.4, 'rgba(240,240,230,0.35)');
      });
    }
  }

  function paintYard() {
    const x0 = 2.65, x1 = 5.7, y0 = 9.8, y1 = 12.9;
    quad([P(x0, y0, 0.03), P(x1, y0, 0.03), P(x1, y1, 0.03), P(x0, y1, 0.03)],
      grad2(0, 440, 0, 740, [[0, '#cdb17d'], [0.6, '#bd9d69'], [1, '#aa8a59']]), '#8c6f47', 1.8);
    const r = rng(77);
    for (let i = 0; i < 90; i++) {
      const wx = lerp(x0 + 0.1, x1 - 0.1, r()), wy = lerp(y0 + 0.1, y1 - 0.1, r());
      const [sx, sy] = P(wx, wy, 0.04);
      ctx.strokeStyle = r() > 0.5 ? 'rgba(240,220,160,0.7)' : 'rgba(150,118,70,0.5)';
      ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 3 + r() * 5, sy - 1.5 + r() * 2.5); ctx.stroke();
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. FARMHOUSE — pitched roof, roof solar array, porch, deck, jars
  // ═══════════════════════════════════════════════════════════════════════════
  // P4I art: the painted 3D house image drawn as a billboard over the farmhouse footprint (x 5.7..9.3,
  // y 5.5..8.1). Bottom-centre sits on the front face line; width matches the iso front wall length.
  function drawHouseArt() {
    const x0 = 5.7, x1 = 9.3, y0 = 5.5, y1 = 8.1;
    const cxp = (P(x0, y1, 0)[0] + P(x1, y1, 0)[0]) / 2 + 14;
    const baseY = P((x0 + x1) / 2, y1 + 0.25, 0)[1];
    const wpx = 192, hpx = wpx * (houseArt.naturalHeight / houseArt.naturalWidth);
    shadow((x0 + x1) / 2 + 0.1, (y0 + y1) / 2 + 0.15, 2.55, 0.32);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(houseArt, cxp - wpx / 2, baseY - hpx, wpx, hpx);
    ctx.restore();
  }

  function drawHouse() {
    if (houseArt) { drawHouseArt(); return; }
    const x0 = 5.7, x1 = 9.3, y0 = 5.5, y1 = 8.1, h = 1.56, mid = (y0 + y1) / 2, ridgeZ = 2.74;
    shadow((x0 + x1) / 2 + 0.1, (y0 + y1) / 2 + 0.15, 2.55, 0.32);
    // ── deck + lower steps on the +y (front-left) side ──
    box(x0 + 0.28, y1, x1 - 0.06, y1 + 0.72, 0.22, { y: '#9a7045', x: '#6d4c2a', top: '#c1945f', line: '#4c3219', lw: 1.6 }, 0);
    for (let i = 1; i < 9; i++) {
      const xx = lerp(x0 + 0.28, x1 - 0.06, i / 9);
      line([P(xx, y1 + 0.02, 0.225), P(xx, y1 + 0.7, 0.225)], 'rgba(90,60,30,0.42)', 1.3);
    }
    for (const [sy0, sy1, sz] of [[y1 + 0.72, y1 + 0.88, 0.15], [y1 + 0.88, y1 + 1.04, 0.07]]) {
      box(6.34, sy0, 7.24, sy1, sz, { y: '#b08656', x: '#83603a', top: '#d0a570', line: '#4c3219' }, 0);
    }
    // ── walls (cream timber planks) ──
    // +y wall (lit, facing lower-left)
    quad([P(x0, y1, 0), P(x1, y1, 0), P(x1, y1, h), P(x0, y1, h)],
      grad2(0, P(0, y1, h)[1], 0, P(0, y1, 0)[1], [[0, '#f4ecd8'], [0.55, '#e3d7bc'], [1, '#c3b393']]), '#4a3824', 2.4);
    for (let i = 1; i < 10; i++) {
      const xx = lerp(x0, x1, i / 10);
      line([P(xx, y1, 0.05), P(xx, y1, h - 0.02)], 'rgba(122,100,70,0.34)', 1.4);
    }
    // +x wall (shaded side)
    quad([P(x1, y0, 0), P(x1, y1, 0), P(x1, y1, h), P(x1, y0, h)],
      grad2(0, P(0, y0, h)[1], 0, P(0, y1, 0)[1], [[0, '#d3c4a5'], [1, '#a59478']]), '#3e2f1e', 2.4);
    for (let i = 1; i < 7; i++) {
      const yy = lerp(y0, y1, i / 7);
      line([P(x1, yy, 0.05), P(x1, yy, h - 0.02)], 'rgba(80,62,38,0.36)', 1.4);
    }
    // dark skirting + corner trim
    line([P(x0, y1, 0.1), P(x1, y1, 0.1)], '#5b452c', 5.5);
    line([P(x1, y0, 0.1), P(x1, y1, 0.1)], '#463421', 5.5);
    line([P(x1, y1, 0.02), P(x1, y1, h)], '#f6efdd', 5);
    // gable triangle at x1
    quad([P(x1, y0, h), P(x1, y1, h), P(x1, mid, ridgeZ - 0.07)], '#d7c8a9', '#3e2f1e', 2.2);
    line([P(x1, y0 + 0.12, h + 0.08), P(x1, y1 - 0.12, h + 0.08)], 'rgba(246,239,221,0.85)', 3);
    // louver vent in the gable
    {
      const [gx, gy] = P(x1, mid, 1.98);
      ellP(gx, gy, 11, 12, '#3f5a63', '#f4ecd8', 2.4);
      for (let i = -1; i <= 1; i++) line([[gx - 7, gy + i * 4], [gx + 7, gy + i * 4]], 'rgba(240,232,214,0.6)', 1.4);
    }
    // ── door on the +y wall ──
    {
      const d0 = 6.36, d1 = 7.18, dz0 = 0.05, dz1 = 1.2;
      quad([P(d0 - 0.08, y1, dz0), P(d1 + 0.08, y1, dz0), P(d1 + 0.08, y1, dz1 + 0.09), P(d0 - 0.08, y1, dz1 + 0.09)], '#f4ecd8', '#5e4628', 1.8);
      quad([P(d0, y1 + 0.01, dz0), P(d1, y1 + 0.01, dz0), P(d1, y1 + 0.01, dz1), P(d0, y1 + 0.01, dz1)], grad2(0, P(0, y1, dz1)[1], 0, P(0, y1, dz0)[1], [[0, '#8a5f38'], [1, '#553922']]), '#33210f', 1.8);
      for (const xx of [lerp(d0, d1, 0.34), lerp(d0, d1, 0.67)]) line([P(xx, y1 + 0.015, dz0 + 0.02), P(xx, y1 + 0.015, dz1 - 0.02)], 'rgba(46,28,12,0.55)', 1.6);
      for (const zz of [0.3, 0.86]) {
        quad([P(d0 + 0.05, y1 + 0.02, zz), P(d1 - 0.05, y1 + 0.02, zz), P(d1 - 0.05, y1 + 0.02, zz + 0.34), P(d0 + 0.05, y1 + 0.02, zz + 0.34)], 'rgba(120,84,48,0.32)', 'rgba(40,24,10,0.6)', 1.2);
      }
      const [hx, hy] = P(d1 - 0.12, y1 + 0.03, 0.62);
      ellP(hx, hy, 3.4, 4.4, '#f0cd76', '#6a501e', 1.2);
    }
    // window on the +y wall
    {
      const w0 = 7.66, w1 = 8.54, z0 = 0.66, z1 = 1.22;
      quad([P(w0 - 0.09, y1, z0 - 0.09), P(w1 + 0.09, y1, z0 - 0.09), P(w1 + 0.09, y1, z1 + 0.09), P(w0 - 0.09, y1, z1 + 0.09)], '#f6efdd', '#5e4628', 2);
      // shutters
      for (const [a, b] of [[w0 - 0.36, w0 - 0.09], [w1 + 0.09, w1 + 0.36]]) {
        quad([P(a, y1, z0 - 0.02), P(b, y1, z0 - 0.02), P(b, y1, z1 + 0.02), P(a, y1, z1 + 0.02)], '#7f5832', '#3f2a14', 1.6);
        for (let i = 1; i < 6; i++) {
          const zz = lerp(z0, z1, i / 6);
          line([P(a + 0.03, y1, zz), P(b - 0.03, y1, zz)], 'rgba(40,26,12,0.5)', 1.2);
        }
      }
      quad([P(w0, y1 + 0.01, z0), P(w1, y1 + 0.01, z0), P(w1, y1 + 0.01, z1), P(w0, y1 + 0.01, z1)], grad2(0, P(0, y1, z1)[1], 0, P(0, y1, z0)[1], [[0, '#8ab7c6'], [0.5, '#4b7c92'], [1, '#284a5c']]), '#4a3620', 2.4);
      quad([P(w0 + 0.05, y1 + 0.015, z1 - 0.08), P(w0 + 0.42, y1 + 0.015, z1 - 0.08), P(w0 + 0.16, y1 + 0.015, z0 + 0.12), P(w0 + 0.05, y1 + 0.015, z0 + 0.2)], 'rgba(230,246,252,0.28)');
      line([P((w0 + w1) / 2, y1 + 0.02, z0), P((w0 + w1) / 2, y1 + 0.02, z1)], '#f6efdd', 2.4);
      line([P(w0, y1 + 0.02, (z0 + z1) / 2), P(w1, y1 + 0.02, (z0 + z1) / 2)], '#f6efdd', 2.4);
      // flower box
      box(w0 - 0.05, y1 + 0.02, w1 + 0.05, y1 + 0.17, 0.13, { y: '#96693c', x: '#6f4c28', top: '#5c4526', line: '#3d2814' }, z0 - 0.26);
      for (let i = 0; i < 10; i++) {
        const [sx, sy] = P(lerp(w0, w1, i / 9), y1 + 0.1, z0 - 0.05);
        ellP(sx, sy, 5.4, 4.6, i % 2 ? '#4f8f38' : '#5fa044', 'rgba(22,48,20,0.6)', 1.2);
        ellP(sx - 1.4, sy - 1.4, 2.4, 2.2, i % 3 === 0 ? '#f4d066' : i % 3 === 1 ? '#ea7f9f' : '#fbf6e8', 'rgba(90,40,30,0.5)', 0.8);
      }
    }
    // window on the +x wall
    {
      const wa = 6.2, wb = 7.02, z0 = 0.68, z1 = 1.2;
      quad([P(x1, wa - 0.08, z0 - 0.08), P(x1, wb + 0.08, z0 - 0.08), P(x1, wb + 0.08, z1 + 0.08), P(x1, wa - 0.08, z1 + 0.08)], '#efe6d1', '#5e4628', 2);
      for (const [a, b] of [[wa - 0.34, wa - 0.08], [wb + 0.08, wb + 0.34]]) {
        quad([P(x1 + 0.005, a, z0 - 0.02), P(x1 + 0.005, b, z0 - 0.02), P(x1 + 0.005, b, z1 + 0.02), P(x1 + 0.005, a, z1 + 0.02)], '#74502d', '#3a2713', 1.4);
      }
      quad([P(x1 + 0.01, wa, z0), P(x1 + 0.01, wb, z0), P(x1 + 0.01, wb, z1), P(x1 + 0.01, wa, z1)], grad2(0, P(0, wa, z1)[1], 0, P(0, wa, z0)[1], [[0, '#6d9bae'], [1, '#264452']]), '#402d18', 2.2);
      line([P(x1 + 0.02, (wa + wb) / 2, z0), P(x1 + 0.02, (wa + wb) / 2, z1)], '#efe6d1', 2.2);
      line([P(x1 + 0.02, wa, (z0 + z1) / 2), P(x1 + 0.02, wb, (z0 + z1) / 2)], '#efe6d1', 2.2);
    }
    // ── roof ──
    const R0 = P(x0 - 0.34, mid, ridgeZ), R1 = P(x1 + 0.36, mid, ridgeZ);
    const E1 = P(x1 + 0.4, y1 + 0.38, 1.42), E0 = P(x0 - 0.4, y1 + 0.38, 1.42);
    // porch awning continuation
    const A1 = P(x1 - 0.12, y1 + 0.9, 1.16), A0 = P(x0 + 0.12, y1 + 0.9, 1.16);
    quad([E0, E1, A1, A0], grad2(E0[0], E0[1], A0[0], A0[1], [[0, '#9aa3aa'], [1, '#727c85']]), '#3a4046', 2);
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      line([[lerp(E0[0], E1[0], t), lerp(E0[1], E1[1], t)], [lerp(A0[0], A1[0], t), lerp(A0[1], A1[1], t)]], 'rgba(255,255,255,0.16)', 1.4);
    }
    // porch posts
    for (const px of [x0 + 0.18, x1 - 0.2]) {
      const a = P(px, y1 + 0.84, 0.22), b = P(px, y1 + 0.84, 1.17);
      line([a, b], '#6a4828', 6.4);
      line([[a[0] - 1.5, a[1]], [b[0] - 1.5, b[1]]], '#d2a56a', 1.9);
      ellP(a[0], a[1] - 4, 5.5, 3, '#7d5a35', '#3d2814', 1.2);
    }
    // front slope
    const slopeG = grad2(R0[0], R0[1], E0[0], E0[1], [[0, '#d8dcdf'], [0.45, '#b6bdc2'], [1, '#8b949b']]);
    quad([R0, R1, E1, E0], slopeG, '#343b42', 2.6);
    for (let i = 1; i < 11; i++) {
      const t = i / 11;
      line([[lerp(R0[0], R1[0], t), lerp(R0[1], R1[1], t)], [lerp(E0[0], E1[0], t), lerp(E0[1], E1[1], t)]], i % 2 ? 'rgba(255,255,255,0.24)' : 'rgba(24,30,36,0.2)', 1.6);
    }
    // Q(s,t): s along x (left→right), t down the front slope (ridge→eave)
    const Q = (s, t) => {
      const x = lerp(x0 - 0.34, x1 + 0.36, s);
      const y = lerp(mid, y1 + 0.38, t);
      const z = lerp(ridgeZ, 1.42, t);
      return P(x, y, z);
    };
    // roof-top solar array: 3 cols × 2 rows
    for (let c = 0; c < 3; c++) {
      for (let rr = 0; rr < 2; rr++) {
        const s0 = 0.08 + (0.84 / 3) * c + 0.016, s1 = 0.08 + (0.84 / 3) * (c + 1) - 0.016;
        const t0 = 0.16 + (0.68 / 2) * rr + 0.022, t1 = 0.16 + (0.68 / 2) * (rr + 1) - 0.022;
        const pA = Q(s0, t0), pB = Q(s1, t0), pC = Q(s1, t1), pD = Q(s0, t1);
        quad([pA, pB, pC, pD], grad2(pA[0], pA[1], pC[0], pC[1], [[0, '#5a86c9'], [0.45, '#2f559f'], [1, '#1a3572']]), '#f2f5f7', 2);
        for (let i = 1; i < 3; i++) {
          const t = i / 3;
          line([[lerp(pA[0], pB[0], t), lerp(pA[1], pB[1], t)], [lerp(pD[0], pC[0], t), lerp(pD[1], pC[1], t)]], 'rgba(210,228,250,0.6)', 1.2);
        }
        for (let j = 1; j < 2; j++) {
          const t = j / 2;
          line([[lerp(pA[0], pD[0], t), lerp(pA[1], pD[1], t)], [lerp(pB[0], pC[0], t), lerp(pB[1], pC[1], t)]], 'rgba(210,228,250,0.6)', 1.2);
        }
        quad([pA, [lerp(pA[0], pB[0], 0.45), lerp(pA[1], pB[1], 0.45)], [lerp(pD[0], pC[0], 0.3), lerp(pD[1], pC[1], 0.3)], pD], 'rgba(195,222,255,0.2)');
      }
    }
    // ridge cap + eave trim
    line([R0, R1], '#e4e7e9', 5.8);
    line([[R0[0], R0[1] + 2.4], [R1[0], R1[1] + 2.4]], 'rgba(40,48,56,0.45)', 2);
    line([E0, E1], '#3c444b', 4.6);
    // jars on the deck + a big clay pot by the porch
    jar(x0 + 0.42, y1 + 0.42, 0.24, 1.2);
    jar(x1 - 0.3, y1 + 0.48, 0.24, 1.05);
    jar(x0 - 0.08, y1 + 0.86, 0.02, 1.45);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. FOREGROUND FRAME — corner foliage, warm light, vignette
  // ═══════════════════════════════════════════════════════════════════════════
  function drawForegroundClump(ox, oy, seed, scale = 1, dir = 1) {
    const r = rng(seed);
    // large dark base mass
    for (let i = 0; i < 16; i++) {
      const a = r() * Math.PI * 2, dist = Math.pow(r(), 0.7) * 190 * scale;
      const cx = ox + Math.cos(a) * dist, cy = oy + Math.sin(a) * dist * 0.82 - 30 * scale;
      const rad = (34 + r() * 52) * scale;
      ellP(cx + 3, cy + 5, rad * 1.04, rad * 0.88, '#16311a', 'rgba(10,26,12,0.8)', 2.4);
      ellP(cx, cy, rad * 0.94, rad * 0.8, i % 3 ? '#22451f' : '#2b5325', 'rgba(12,32,14,0.65)', 2);
    }
    // big glossy banana / palm leaves fanning into the frame
    const leafPal = [['#1f4720', '#2f6329', '#4d8a36', '#7fb550'], ['#1b3f1d', '#2a5a26', '#448033', '#74aa4a'], ['#245026', '#35702e', '#5a9a3d', '#90c25a']];
    const nLeaf = 16;
    for (let i = 0; i < nLeaf; i++) {
      const a = -Math.PI / 2 + dir * (r() - 0.5) * 2.3 + (dir < 0 ? 0.15 : -0.15);
      const len = (110 + r() * 120) * scale;
      const w = (26 + r() * 26) * scale;
      const bx = ox + (r() - 0.5) * 120 * scale, by = oy + 20 * scale - r() * 40 * scale;
      const tx = bx + Math.cos(a) * len, ty = by + Math.sin(a) * len;
      const mx = (bx + tx) / 2, my = (by + ty) / 2 - len * 0.16;
      const pal = leafPal[Math.floor(r() * leafPal.length)];
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(Math.atan2(ty - by, tx - bx));
      // leaf blade: pointed ellipse with wavy edge
      const L = len * 0.56, Wd = w;
      ctx.beginPath();
      ctx.moveTo(-L, 0);
      ctx.bezierCurveTo(-L * 0.4, -Wd * 1.05, L * 0.35, -Wd * 0.95, L, 0);
      ctx.bezierCurveTo(L * 0.35, Wd * 0.95, -L * 0.4, Wd * 1.05, -L, 0);
      ctx.closePath();
      const lg = ctx.createLinearGradient(0, -Wd, 0, Wd);
      lg.addColorStop(0, pal[2]); lg.addColorStop(0.5, pal[1]); lg.addColorStop(1, pal[0]);
      ctx.fillStyle = lg; ctx.fill();
      ctx.strokeStyle = 'rgba(10,28,12,0.85)'; ctx.lineWidth = 2.6 * scale; ctx.stroke();
      // midrib + side veins
      ctx.beginPath(); ctx.moveTo(-L, 0); ctx.quadraticCurveTo(0, -Wd * 0.12, L, 0);
      ctx.strokeStyle = pal[3]; ctx.lineWidth = 2.4 * scale; ctx.stroke();
      ctx.strokeStyle = 'rgba(18,44,18,0.45)'; ctx.lineWidth = 1.2 * scale;
      for (let k = 1; k <= 6; k++) {
        const t = -0.8 + k * 0.24;
        const vx = L * t;
        ctx.beginPath(); ctx.moveTo(vx, 0); ctx.lineTo(vx + Wd * 0.42, -Wd * 0.62); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(vx, 0); ctx.lineTo(vx + Wd * 0.42, Wd * 0.56); ctx.stroke();
      }
      // specular sheen along the upper half
      ctx.beginPath(); ctx.ellipse(-L * 0.15, -Wd * 0.42, L * 0.5, Wd * 0.16, -0.05, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(190,226,130,0.2)'; ctx.fill();
      ctx.restore();
    }
    // a few small bright highlights on top
    for (let i = 0; i < 14; i++) {
      const gx = ox + (r() - 0.5) * 300 * scale, gy = oy - 20 * scale - r() * 110 * scale;
      ellP(gx, gy, (5 + r() * 7) * scale, (3 + r() * 4) * scale, 'rgba(170,214,104,0.4)');
    }
  }

  function paintForeground() {
    drawForegroundClump(-20, 940, 501, 1.12, -1);
    drawForegroundClump(1465, 950, 733, 1.14, 1);
    // corner shadow grounding
    for (const [x, y] of [[0, 900], [1440, 900]]) {
      const g = ctx.createRadialGradient(x, y, 40, x, y, 460);
      g.addColorStop(0, 'rgba(14,26,10,0.42)'); g.addColorStop(1, 'rgba(14,26,10,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // warm morning light from the upper-left
    const warm = ctx.createRadialGradient(240, 40, 40, 240, 40, 1100);
    warm.addColorStop(0, 'rgba(255,231,170,0.20)'); warm.addColorStop(0.5, 'rgba(255,225,160,0.07)'); warm.addColorStop(1, 'rgba(255,225,160,0)');
    ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
    // vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, 380, W / 2, H / 2, 930);
    vg.addColorStop(0, 'rgba(18,28,12,0)'); vg.addColorStop(1, 'rgba(18,28,12,0.34)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 8. SCENE ASSEMBLY
  // ═══════════════════════════════════════════════════════════════════════════
  function paintScene() {
    paintBackground();
    paintRoadLoop();
    paintLawn();
    paintYard();
    paintWater();
    for (const p of PADDIES) drawPaddy(p);
    paintPaths();

    // ── P4H perimeter fence: the 8 sides of the octagon; gate gap on the bottom (south) face ──
    const fenceV = octVerts(LAND.R);
    const [gmx, gmy] = gateWorld();
    for (let k = 0; k < 8; k++) {
      const a = fenceV[k], b = fenceV[(k + 1) % 8];
      addFenceRun(a[0], a[1], b[0], b[1], (mx, my) => Math.hypot(mx - gmx, my - gmy) < 0.62);
    }
    addGate();

    // ── P4H forest backdrop: trees outside the far faces of the octagon (left, top, right-back) ──
    {
      const r = rng(1201);
      for (const deg of [135, 180, 225, 270, 315]) {
        const a = (deg * Math.PI) / 180;
        const nx = Math.cos(a), ny = Math.sin(a), tx = -ny, ty = nx;
        for (let along = -3.7; along <= 3.7; along += 0.55 + r() * 0.3) {
          for (let out = LAND.apothem + 0.55 + r() * 0.5; out <= LAND.apothem + 2.9; out += 0.62 + r() * 0.4) {
            const wx = LAND.cx + nx * out + tx * along + (r() - 0.5) * 0.22;
            const wy = LAND.cy + ny * out + ty * along + (r() - 0.5) * 0.22;
            const [dsx, dsy] = P(wx, wy, 0);
            if (dsx < -30 || dsx > W + 30 || dsy < -20 || dsy > H + 20) continue;
            const v = [0, 3, 0, 3, 1][Math.floor(r() * 5)], sc2 = 1.35 + r() * 0.6, roll = r();
            if (roll > 0.9) { const px2 = wx, py2 = wy; add(wx + wy - 0.5, () => drawPalm(px2, py2, 1.05 + r() * 0.3)); }
            else if (roll > 0.56) { const px2 = wx, py2 = wy; add(wx + wy - 0.5, () => drawBamboo(px2, py2, 0.82 + r() * 0.36)); }
            else { const px2 = wx, py2 = wy; add(wx + wy - 0.5, () => drawTree(px2, py2, sc2, v)); }
          }
        }
      }
    }

    // ── interior trees & palms ──
    const palms = [[2.25, 2.35, 1.15], [6.05, 2.2, 1.0], [13.65, 2.4, 1.15], [13.6, 9.85, 1.02], [2.2, 13.0, 0.95], [10.95, 13.72, 0.92]];
    for (const [x, y, s] of palms) add(x + y + 0.02, () => drawPalm(x, y, s));
    const trees = [[2.2, 5.95, 1.12, 0, 1], [2.0, 9.55, 0.76, 1, 1], [6.15, 3.95, 1.16, 2, 0], [9.75, 4.1, 1.22, 0, 0], [12.55, 4.55, 0.98, 3, 1], [13.55, 5.3, 1.16, 1, 0], [7.15, 11.95, 0.95, 2, 1], [4.15, 9.35, 0.9, 3, 0], [9.45, 11.85, 0.86, 0, 1], [5.55, 6.25, 0.82, 2, 0]];
    for (const [x, y, s, v, fruit] of trees) add(x + y + 0.03, () => drawTree(x, y, s, v, { fruit }));
    const bushes = [[1.95, 6.65, 0.95, 6], [1.95, 11.55, 0.98, 7], [5.25, 2.05, 0.9, 5], [10.25, 2.02, 0.88, 6], [12.9, 2.02, 0.9, 5], [13.95, 8.92, 0.82, 4], [12.9, 14.05, 0.95, 6], [6.35, 14.05, 0.92, 5], [4.95, 14.06, 0.88, 4], [2.0, 13.95, 0.9, 5], [7.95, 11.35, 0.74, 3], [5.9, 7.9, 0.7, 4], [9.9, 6.1, 0.62, 3]];
    for (const [x, y, s, fl] of bushes) add(x + y + 0.25, () => drawBush(x, y, s, fl));

    // ── structures & props ──
    add(4.4 + 3.2, () => drawTower(4.4, 3.2));
    add(5.65 + 3.4 + 0.4, () => drawPumpHut(5.65, 3.38));
    add(5.15 + 4.15 + 0.35, () => drawBasin(5.15, 4.15));
    add(10.7, () => drawShed(6.8, 2.35, 8.7, 3.55));
    add(10.2 + 3.0 + 0.2, () => drawTerrace(10.2, 3.0));
    add(12.2 + 6.6 + 0.1, () => drawGreenhouse(11.2, 5.9, 13.2, 7.3));
    const beds = [[11.38, 'cabbage', 2], [12.0, 'lettuce', 3], [12.62, 'carrot', 4], [13.24, 'lettuce', 5], [13.8, 'pepper', 6]];
    for (const [cx, kind, seed] of beds) add(cx + 9.05 + 0.15, () => drawBed(cx, cx - 0.21, cx + 0.21, 8.05, 10.05, kind, seed * 131));
    add(4.3 + 11.35 + 0.2, () => drawPen());
    add(7.6 + 6.85 + 0.1, () => drawHouse());
    add(9.2 + 13.4 + 0.3, () => drawStall());
    add(6.9 + 13.6 + 0.45, () => drawPole(6.9, 13.6));
    drawReeds();

    // ── picket fence around the greenhouse + vegetable plot ──
    addGardenFence(14.08, 5.72, 11.02, 5.72, -1.3);   // far side
    addGardenFence(14.08, 5.72, 14.08, 10.22, 0.2);   // right side
    addGardenFence(11.02, 7.82, 11.02, 10.22, -0.2);  // left side (gap for the garden path)
    addGardenFence(11.02, 10.22, 14.08, 10.22, 0.35); // near side

    // ── depth-sorted painter's pass ──
    objs.sort((a, b) => a.d - b.d);
    for (const o of objs) o.fn();

    paintForeground();
  }

  paintScene();
  ctx.restore();
}

/** Warm window / lamp / porch glows for night grades (drawn in design space). */
export function paintIsoLights(ctx, cw, ch, strength = 1) {
  const { sc, ox, oy } = isoCover(cw, ch);
  const U = 45, V = 22.5, HZ = 42, OX = 720, OY = 205;
  const P = (x, y, z = 0) => [OX + (x - y) * U, OY + (x + y) * V - z * HZ];
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(sc, sc);
  ctx.globalCompositeOperation = 'lighter';
  const spots = [
    [8.1, 8.12, 0.95, 50, 0.5], [9.34, 6.9, 0.95, 42, 0.42], [6.96, 8.12, 0.64, 32, 0.36],
    [4.5, 9.15, 0.5, 26, 0.24], [9.2, 13.35, 0.85, 36, 0.4], [6.88, 13.6, 3.3, 24, 0.4],
    [12.2, 6.6, 0.72, 52, 0.26], [3.8, 10.6, 0.5, 22, 0.22], [13.95, 14.34, 1.16, 18, 0.5], [13.5, 14.34, 1.16, 18, 0.5],
  ];
  for (const [x, y, z, r, a] of spots) {
    const [sx, sy] = P(x, y, z);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(255,214,132,${a * strength})`);
    g.addColorStop(0.5, `rgba(255,196,104,${a * strength * 0.42})`);
    g.addColorStop(1, 'rgba(255,190,96,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
  // lit window panes (+y front window and +x side window) — with the painted house art the only lit
  // pane is the sprite window (design px 711..733 × 453..472, from drawHouseArt's placement)
  const panes = hasHouseSprite() ? [] : [
    [[7.95, 8.11, 0.72], [8.76, 8.11, 1.2]],
    [[9.31, 6.28, 0.74], [9.31, 7.08, 1.22]],
  ];
  if (hasHouseSprite()) {
    ctx.fillStyle = `rgba(255,214,128,${0.78 * strength})`;
    ctx.fillRect(711, 453, 22, 19);
    ctx.fillStyle = `rgba(120,70,24,${0.55 * strength})`;
    ctx.fillRect(721, 453, 2.4, 19);
    ctx.fillRect(711, 461.8, 22, 2.4);
  }
  for (const [p0, p1] of panes) {
    const a = P(...p0), b = P(...p1);
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    ctx.fillStyle = `rgba(255,214,128,${0.78 * strength})`;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = `rgba(120,70,24,${0.55 * strength})`;
    ctx.fillRect((x0 + x1) / 2 - 1.4, y0, 2.8, y1 - y0);
    ctx.fillRect(x0, (y0 + y1) / 2 - 1.4, x1 - x0, 2.8);
  }
  // porch lantern by the door
  {
    const [sx, sy] = P(6.42, 8.1, 1.26);
    ctx.fillStyle = `rgba(255,230,160,${0.95 * strength})`;
    ctx.beginPath(); ctx.arc(sx, sy, 4.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
