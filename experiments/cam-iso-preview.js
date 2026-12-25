/*
 * experiments/cam-iso-preview.js
 * Standalone prototype: what CAM-01 could look like as a procedural isometric Canvas-2D scene.
 * Zero dependencies, no raster assets — every shape is drawn from code on this canvas.
 * Not wired into the game (no state, no weather, no frame loop); this is the "what can we draw" sample.
 */
(() => {
  'use strict';
  const W = 1440, H = 900, U = 45, V = 22.5, HZ = 42, OX = 720, OY = 205, SQ = Math.SQRT2;
  const cv = document.getElementById('c');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const P = (x, y, z = 0) => [OX + (x - y) * U, OY + (x + y) * V - z * HZ];
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  // Screen-space ellipse radii for a world-plane circle of radius r (iso maps circles to 2:1 ellipses).
  const RX = (r) => r * U * SQ;
  const RY = (r) => r * V * SQ;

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
    const [ax, ay] = P(1.6, 1.6, 0), [bx, by] = P(14.4, 1.6, 0), [dx, dy] = P(1.6, 14.4, 0);
    const topY = Math.min(ay, by, dy);
    const fg = ctx.createLinearGradient(0, topY - 270, 0, topY + 160);
    fg.addColorStop(0, '#2c4d24'); fg.addColorStop(0.55, '#3a642b'); fg.addColorStop(1, 'rgba(58,100,43,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-40, 0); ctx.lineTo(W + 40, 0); ctx.lineTo(W + 40, topY + 120);
    ctx.lineTo(bx + 60, topY + 150); ctx.lineTo(ax, topY - 20); ctx.lineTo(dx - 60, topY + 150);
    ctx.lineTo(-40, topY + 110); ctx.closePath(); ctx.fill();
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
    // diamond road around the fenced compound, sitting just outside the perimeter
    const pts = [P(0.45, 0.45), P(15.55, 0.45), P(15.55, 15.55), P(0.45, 15.55)];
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
    // sandy patch toward the gate
    line([P(14.5, 14.5), P(14.05, 14.4)], '#c2a173', 30);
    for (let i = 0; i < 90; i++) {
      const t = r(); const x = r() * 200 - 20; const y = r() * H;
      // sparse speckles only where the road band roughly is: cheap rejection using diamond distance
      const sx = x, sy = y;
      const wx = (sx - OX) / (2 * U) + (sy - OY) / (2 * V), wy = (sy - OY) / (2 * V) - (sx - OX) / (2 * U);
      const dd = Math.max(Math.abs(wx - 8) - 6.9, Math.abs(wy - 8) - 6.9, -9);
      if (Math.abs(Math.max(wx - 0.45, 0.45 - wx, wy - 0.45, 0.45 - wy)) < 0.42 || (Math.abs(wx - 15.55) < 0.42 || Math.abs(wy - 15.55) < 0.42) || dd > -0.45) {
        ctx.fillStyle = r() > 0.5 ? 'rgba(226,205,164,0.5)' : 'rgba(104,82,52,0.45)';
        ctx.beginPath(); ctx.ellipse(sx, sy, 1.5 + r() * 2.5, 1 + r() * 1.2, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function paintLawn() {
    const A = P(1.6, 1.6), B = P(14.4, 1.6), C = P(14.4, 14.4), D = P(1.6, 14.4);
    quad([A, B, C, D], grad2(0, 250, 0, 860, [[0, '#8cb14c'], [0.5, '#7da444'], [1, '#6a923a']]));
    // mowed arcs / tonal patches
    ctx.save(); path([A, B, C, D]); ctx.clip();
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
  const POND = { x: 12.5, y: 11.9, r: 1.38 };
  const MOAT = { x: 7.6, y: 6.85, rx: 3.02, ry: 2.72, w: 0.34 };
  function paintWater() {
    const r = rng(31);
    // ── moat ring ──
    const [mcx, mcy] = P(MOAT.x, MOAT.y, 0);
    // grassy bank
    ellipseBand(mcx, mcy, RX(MOAT.rx + 0.16), RY(MOAT.ry + 0.16), RX(MOAT.rx), RY(MOAT.ry), 'rgba(96,112,54,0.55)');
    // water
    const wg = ctx.createRadialGradient(mcx - 40, mcy - 25, 20, mcx, mcy, RX(MOAT.rx));
    wg.addColorStop(0, '#5aa39a'); wg.addColorStop(0.6, '#3f8683'); wg.addColorStop(1, '#2d6b6e');
    ellipseBand(mcx, mcy, RX(MOAT.rx), RY(MOAT.ry), RX(MOAT.rx - MOAT.w), RY(MOAT.ry - MOAT.w), wg);
    // banks
    ellP(mcx, mcy, RX(MOAT.rx), RY(MOAT.ry), null, '#9d8459', 5);
    ellP(mcx, mcy, RX(MOAT.rx - MOAT.w), RY(MOAT.ry - MOAT.w), null, '#2b5d5f', 4);
    ellP(mcx, mcy, RX(MOAT.rx - MOAT.w) - 1, RY(MOAT.ry - MOAT.w) - 1, null, 'rgba(190,232,218,0.35)', 1.6);
    // ripples
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2, mid = MOAT.rx - MOAT.w / 2, my = MOAT.ry - MOAT.w / 2;
      const x = MOAT.x + Math.cos(a) * mid, y = MOAT.y + Math.sin(a) * my;
      const [sx, sy] = P(x, y, 0);
      ctx.strokeStyle = r() > 0.5 ? 'rgba(205,240,228,0.5)' : 'rgba(28,74,76,0.4)';
      ctx.lineWidth = 1.3; ctx.beginPath();
      ctx.ellipse(sx, sy, 6 + r() * 9, 2 + r() * 2.5, 0, Math.PI * 1.05, Math.PI * 1.8); ctx.stroke();
    }
    ctx.restore();
    // ── stream moat → pond ──
    const spts = [[9.95, 8.75], [10.5, 9.25], [10.85, 9.95], [11.25, 10.5], [11.65, 10.95]];
    const sp = spts.map(([x, y]) => P(x, y, 0));
    for (const [lw, col] of [[20, '#7d6a46'], [13, '#9d8459'], [10, '#3f8683'], [5, '#5aa39a']]) {
      ctx.beginPath(); sp.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    }
    // ── pond ──
    const [pcx, pcy] = P(POND.x, POND.y, 0);
    ellP(pcx, pcy, RX(POND.r + 0.2), RY(POND.r + 0.2), 'rgba(96,112,54,0.6)');
    ellP(pcx, pcy, RX(POND.r + 0.1), RY(POND.r + 0.1), '#9b855e');
    ellP(pcx, pcy, RX(POND.r), RY(POND.r), '#b3a077', '#7e6a48', 2);
    const pg = ctx.createRadialGradient(pcx - 26, pcy - 20, 6, pcx, pcy, RX(POND.r));
    pg.addColorStop(0, '#74b8a8'); pg.addColorStop(0.45, '#4a9089'); pg.addColorStop(1, '#235a63');
    ellP(pcx, pcy, RX(POND.r - 0.12), RY(POND.r - 0.12), pg);
    ellP(pcx, pcy, RX(POND.r - 0.12) - 1.5, RY(POND.r - 0.12) - 1.5, null, 'rgba(206,240,226,0.4)', 1.8);
    ellP(pcx, pcy, RX(POND.r - 0.12) - 10, RY(POND.r - 0.12) - 6, null, 'rgba(20,62,66,0.35)', 5);
    // water highlights
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 20; i++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * (POND.r - 0.3);
      const [sx, sy] = P(POND.x + Math.cos(a) * rr, POND.y + Math.sin(a) * rr * 0.95, 0);
      ctx.strokeStyle = r() > 0.45 ? 'rgba(214,244,233,0.5)' : 'rgba(28,74,76,0.35)';
      ctx.lineWidth = 1.2 + r();
      ctx.beginPath(); ctx.ellipse(sx, sy, 5 + r() * 10, 1.8 + r() * 2, 0, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
    }
    ctx.restore();
    // lily pads
    for (let i = 0; i < 22; i++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * (POND.r - 0.26);
      const lx = POND.x + Math.cos(a) * rr, ly = POND.y + Math.sin(a) * rr * 0.92;
      const size = 0.09 + r() * 0.09;
      const [sx, sy] = P(lx, ly, 0.02);
      const rot = r() * Math.PI;
      ellP(sx, sy, RX(size), RY(size), r() > 0.4 ? '#5d9b48' : '#71ab52', 'rgba(34,72,34,0.7)', 1.2);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(rot) * RX(size), sy + Math.sin(rot) * RY(size));
      ctx.strokeStyle = 'rgba(32,72,38,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
      if (r() > 0.72) ellP(sx - RX(size) * 0.25, sy - RY(size) * 0.3, 2.6, 2.2, '#f3c6d6', '#d88aa8', 0.8);
    }
    // a few pads in the moat
    for (let i = 0; i < 12; i++) {
      const a = 0.3 + r() * (Math.PI * 2 - 0.6), rx = MOAT.rx - MOAT.w / 2, ry = MOAT.ry - MOAT.w / 2;
      const [sx, sy] = P(MOAT.x + Math.cos(a) * rx, MOAT.y + Math.sin(a) * ry, 0.02);
      ellP(sx, sy, RX(0.07 + r() * 0.05), RY(0.07 + r() * 0.05), '#5d9b48', 'rgba(34,72,34,0.7)', 1);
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
  const MAIN_PATH = [[13.98, 14.42], [13.3, 13.52], [12.3, 12.2], [11.35, 10.95], [10.55, 10.15], [9.85, 9.6], [8.85, 9.6], [8.15, 9.38], [7.55, 9.05], [7.2, 8.92]];
  const LEFT_PATH = [[10.55, 10.15], [9.9, 10.35], [8.7, 10.5], [7.3, 10.5], [6.3, 10.4], [5.85, 10.15]];
  const SOLAR_PATH = [[7.3, 10.5], [6.4, 10.0], [5.4, 9.65], [4.75, 9.2], [4.45, 9.05]];
  const GH_PATH = [[10.55, 10.15], [10.5, 9.3], [10.4, 8.3], [10.75, 7.7], [11.0, 7.55]];

  function paintPaths() {
    for (const [pts, w] of [[MAIN_PATH, 17], [LEFT_PATH, 11], [SOLAR_PATH, 9], [GH_PATH, 9]]) {
      strokeWorldPath(pts, w + 5, 'rgba(104,84,54,0.55)');
      strokeWorldPath(pts, w, '#cfc5b2');
      strokeWorldPath(pts, w - 3, 'rgba(236,229,214,0.65)');
      strokeWorldPath(pts, Math.max(2, w * 0.35), 'rgba(150,138,114,0.4)', [5, 9]);
    }
    // gravel speckles on the main path
    const r = rng(41);
    for (let i = 0; i < 130; i++) {
      const seg = Math.floor(r() * (MAIN_PATH.length - 1));
      const t = r(), a = MAIN_PATH[seg], b = MAIN_PATH[seg + 1];
      const x = lerp(a[0], b[0], t) + (r() - 0.5) * 0.22, y = lerp(a[1], b[1], t) + (r() - 0.5) * 0.22;
      const [sx, sy] = P(x, y, 0.02);
      ctx.fillStyle = r() > 0.5 ? 'rgba(250,246,235,0.7)' : 'rgba(130,118,96,0.6)';
      ctx.beginPath(); ctx.ellipse(sx, sy, 1 + r() * 1.8, 0.8 + r() * 1, 0, 0, Math.PI * 2); ctx.fill();
    }
    // stepping planks where the main path crosses the moat
    const c = [9.0, 9.5];
    // simple wooden bridge perpendicular to the path around (8.5,9.5)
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
    add(14.42 + 14.42, () => {
      // two open gate leaves swung inward from the posts
      for (const [px, py, qx, qy] of [[13.5, 14.4, 13.55, 13.75], [14.4, 14.4, 14.4, 13.55]]) {
        for (const z of [0.28, 0.66, 0.98]) {
          line([P(px, py, z), P(qx, qy, z - 0.06)], '#7a5a36', 4);
        }
        line([P(px, py, 0), P(px, py, 1.14)], '#4e341c', 7.4);
        const tp = P(px, py, 1.14);
        line([[tp[0] - 1.4, tp[1]], [P(px, py, 0)[0] - 1.4, P(px, py, 0)[1]]], '#c99f65', 2);
        ellP(tp[0], tp[1] - 2, 5, 4, '#2f2a20', '#d9c9a0', 1.2); // lantern cap
        ellP(tp[0], tp[1] - 2, 2.6, 2.2, '#ffe6a6');
      }
      // small sign over the gate
      line([P(13.5, 14.4, 1.22), P(14.4, 14.4, 1.22)], '#5c3f24', 5);
      const s0 = P(13.62, 14.4, 1.34), s1 = P(14.18, 14.4, 1.04);
      quad([s0, [s1[0], s1[1] - 2], s1, [s0[0], s0[1] + 12]], '#d8b97c', '#6d4d2a', 1.4);
      line([[s0[0] + 8, s0[1] + 3], [s0[0] + 24, s0[1] + 9]], 'rgba(90,64,34,0.7)', 2);
      line([[s0[0] + 14, s0[1] - 5], [s0[0] + 30, s0[1] + 1]], 'rgba(90,64,34,0.7)', 2);
    });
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
    for (const [px, py, rad] of blobs) ellP(px + 2.5 * s, py + 4 * s, rad * 1.06, rad * 0.94, pal[0]);
    // mid foliage
    for (const [px, py, rad] of blobs) ellP(px, py, rad, rad * 0.9, pal[1]);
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
    for (const [lw, col, lift] of [[7.5, '#2b5527', 0], [4.2, '#4f8032', 1.5], [1.6, '#8fb64a', 2.6]]) {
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
    for (const [px, py, rad] of blobs) ellP(px + 1.5 * s, py + 2.4 * s, rad * 1.05, rad * 0.85, pal[0]);
    for (const [px, py, rad] of blobs) ellP(px, py, rad, rad * 0.86, pal[1]);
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
  // 5. PROPS — water tower, tool shed, drying terrace, solar array, greenhouse,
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

  function solarPanel(ax, ay, w, d) {
    const zT = 1.16, zB = 0.46;
    // legs
    for (const [lx, ly, z] of [[ax, ay, zT - 0.14], [ax + w, ay, zT - 0.14], [ax + w, ay + d, zB - 0.06], [ax, ay + d, zB - 0.06]]) {
      line([P(lx, ly, 0), P(lx, ly, z)], '#7c8588', 3.6);
      line([P(lx - 0.02, ly, 0), P(lx - 0.02, ly, z)], '#d6dcdd', 1.1);
    }
    const A = P(ax, ay, zT), B = P(ax + w, ay, zT), C = P(ax + w, ay + d, zB), D = P(ax, ay + d, zB);
    // thickness under the lower edge
    quad([D, C, [C[0], C[1] + 5], [D[0], D[1] + 5]], '#cdd5d8', '#6f787c', 1.4);
    // body
    quad([A, B, C, D], grad2(A[0], A[1], C[0], C[1], [[0, '#3a63ad'], [0.45, '#22417f'], [1, '#162f63']]), '#e8eef4', 2.2);
    // cells 4×3
    for (let i = 1; i < 4; i++) {
      const t = i / 4;
      line([[lerp(A[0], B[0], t), lerp(A[1], B[1], t)], [lerp(D[0], C[0], t), lerp(D[1], C[1], t)]], 'rgba(205,224,248,0.55)', 1.2);
    }
    for (let j = 1; j < 3; j++) {
      const t = j / 3;
      line([[lerp(A[0], D[0], t), lerp(A[1], D[1], t)], [lerp(B[0], C[0], t), lerp(B[1], C[1], t)]], 'rgba(205,224,248,0.55)', 1.2);
    }
    // sky glint
    quad([A, [lerp(A[0], B[0], 0.42), lerp(A[1], B[1], 0.42)], [lerp(D[0], C[0], 0.3), lerp(D[1], C[1], 0.3)], D], 'rgba(180,214,255,0.16)');
  }
  function drawSolarArray() {
    shadow(3.4, 8.1, 1.25, 0.2);
    // small combiner box + cable to the house
    box(4.35, 8.6, 4.62, 8.86, 0.38, { y: '#c9c6b8', x: '#989587', top: '#e0ddd0', line: '#66645a' }, 0);
    for (const [ax, ay] of [[2.5, 7.24], [3.38, 7.24], [2.5, 8.1], [3.38, 8.1]]) solarPanel(ax, ay, 0.84, 0.76);
    // cable
    line([P(4.48, 8.6, 0.3), P(5.2, 8.3, 0.1), P(6.0, 8.05, 0.55)], 'rgba(40,40,36,0.65)', 2.2);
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
    // gable roof sloping toward the viewer
    const R0 = P(a0 - 0.16, midY, ridgeZ), R1 = P(a1 + 0.16, midY, ridgeZ), E1 = P(a1 + 0.22, b1 + 0.18, wallH - 0.04), E0 = P(a0 - 0.22, b1 + 0.18, wallH - 0.04);
    quad([R0, R1, E1, E0], grad2(R0[0], R0[1], E0[0], E0[1], [[0, '#b3b8b2'], [0.55, '#888f8d'], [1, '#676e6d']]), '#474c4b', 2);
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      line([[lerp(R0[0], R1[0], t), lerp(R0[1], R1[1], t)], [lerp(E0[0], E1[0], t), lerp(E0[1], E1[1], t)]], i % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(40,44,44,0.2)', 1.3);
    }
    quad([[lerp(R0[0], R1[0], 0.05), lerp(R0[1], R1[1], 0.05)], [lerp(R0[0], R1[0], 0.18), lerp(R0[1], R1[1], 0.18)], [lerp(E0[0], E1[0], 0.2), lerp(E0[1], E1[1], 0.2)], [lerp(E0[0], E1[0], 0.06), lerp(E0[1], E1[1], 0.06)]], 'rgba(158,98,58,0.38)');
    line([R0, R1], 'rgba(210,214,210,0.8)', 3);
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
  function drawHouse() {
    const x0 = 6.0, x1 = 9.2, y0 = 5.7, y1 = 8.0, h = 1.5, mid = (y0 + y1) / 2, ridgeZ = 2.64;
    shadow((x0 + x1) / 2 + 0.1, (y0 + y1) / 2 + 0.15, 2.25, 0.30);
    // ── deck + lower steps on the +y (front-left) side ──
    box(x0 + 0.3, y1, x1 - 0.08, y1 + 0.7, 0.22, { y: '#8f663c', x: '#644525', top: '#b88b58', line: '#4c3219', lw: 1.5 }, 0);
    for (let i = 1; i < 8; i++) {
      const xx = lerp(x0 + 0.3, x1 - 0.08, i / 8);
      line([P(xx, y1 + 0.02, 0.225), P(xx, y1 + 0.68, 0.225)], 'rgba(90,60,30,0.45)', 1.3);
    }
    // steps in front of the door
    for (const [sy0, sy1, sz] of [[y1 + 0.7, y1 + 0.86, 0.15], [y1 + 0.86, y1 + 1.02, 0.07]]) {
      box(6.76, sy0, 7.56, sy1, sz, { y: '#a67a4b', x: '#7a5730', top: '#c79a64', line: '#4c3219' }, 0);
    }
    // ── walls ──
    // +y wall (lit wood, facing lower-left)
    quad([P(x0, y1, 0), P(x1, y1, 0), P(x1, y1, h), P(x0, y1, h)],
      grad2(0, P(0, y1, h)[1], 0, P(0, y1, 0)[1], [[0, '#ab7a4c'], [0.5, '#93653c'], [1, '#6c492b']]), '#4b3019', 2);
    for (let i = 1; i < 9; i++) {
      const xx = lerp(x0, x1, i / 9);
      line([P(xx, y1, 0.04), P(xx, y1, h - 0.02)], 'rgba(70,44,22,0.36)', 1.5);
    }
    line([P(x0, y1, 0.22), P(x1, y1, 0.22)], 'rgba(60,38,18,0.55)', 3);
    line([P(x0, y1, 0.1), P(x1, y1, 0.1)], '#4c3219', 5.5);
    // +x wall (shaded)
    quad([P(x1, y0, 0), P(x1, y1, 0), P(x1, y1, h), P(x1, y0, h)],
      grad2(0, P(0, y0, h)[1], 0, P(0, y1, 0)[1], [[0, '#7f5936'], [1, '#553820']]), '#3c2512', 2);
    for (let i = 1; i < 6; i++) {
      const yy = lerp(y0, y1, i / 6);
      line([P(x1, yy, 0.04), P(x1, yy, h - 0.02)], 'rgba(50,30,14,0.4)', 1.5);
    }
    // gable triangle at x1
    quad([P(x1, y0, h), P(x1, y1, h), P(x1, mid, ridgeZ - 0.07)], '#7f5936', '#3c2512', 2);
    // louver vent in the gable
    {
      const [gx, gy] = P(x1, mid, 1.86);
      ellP(gx, gy, 11, 12, '#3d5862', '#e6dcc4', 2.2);
      for (let i = -1; i <= 1; i++) line([[gx - 7, gy + i * 4], [gx + 7, gy + i * 4]], 'rgba(230,220,196,0.55)', 1.4);
    }
    // ── door on the +y wall ──
    {
      const d0 = 6.74, d1 = 7.52, dz0 = 0.05, dz1 = 1.18;
      quad([P(d0 - 0.06, y1, dz0), P(d1 + 0.06, y1, dz0), P(d1 + 0.06, y1, dz1 + 0.08), P(d0 - 0.06, y1, dz1 + 0.08)], '#d9c7a4', '#6e5736', 1.8);
      quad([P(d0, y1 + 0.01, dz0), P(d1, y1 + 0.01, dz0), P(d1, y1 + 0.01, dz1), P(d0, y1 + 0.01, dz1)], grad2(0, P(0, y1, dz1)[1], 0, P(0, y1, dz0)[1], [[0, '#6a4526'], [1, '#46301a']]), '#2f1e0f', 1.6);
      line([P((d0 + d1) / 2, y1 + 0.015, dz0 + 0.04), P((d0 + d1) / 2, y1 + 0.015, dz1 - 0.04)], 'rgba(30,18,8,0.65)', 2);
      for (const zz of [0.32, 0.86]) {
        quad([P(d0 + 0.06, y1 + 0.02, zz), P(d1 - 0.06, y1 + 0.02, zz), P(d1 - 0.06, y1 + 0.02, zz + 0.36), P(d0 + 0.06, y1 + 0.02, zz + 0.36)], 'rgba(120,84,48,0.45)', 'rgba(40,24,10,0.6)', 1.2);
      }
      const [hx, hy] = P(d1 - 0.12, y1 + 0.03, 0.62);
      ellP(hx, hy, 3.2, 4.2, '#e3c06a', '#6a501e', 1.2);
    }
    // window on the +y wall
    {
      const w0 = 7.95, w1 = 8.76, z0 = 0.7, z1 = 1.2;
      quad([P(w0 - 0.08, y1, z0 - 0.08), P(w1 + 0.08, y1, z0 - 0.08), P(w1 + 0.08, y1, z1 + 0.08), P(w0 - 0.08, y1, z1 + 0.08)], '#e7dcc2', '#6b5738', 2);
      // shutters
      quad([P(w0 - 0.34, y1, z0 - 0.02), P(w0 - 0.08, y1, z0 - 0.02), P(w0 - 0.08, y1, z1 + 0.02), P(w0 - 0.34, y1, z1 + 0.02)], '#7b4f2b', '#3f2a14', 1.5);
      quad([P(w1 + 0.08, y1, z0 - 0.02), P(w1 + 0.34, y1, z0 - 0.02), P(w1 + 0.34, y1, z1 + 0.02), P(w1 + 0.08, y1, z1 + 0.02)], '#7b4f2b', '#3f2a14', 1.5);
      for (let i = 1; i < 6; i++) {
        const zz = lerp(z0, z1, i / 6);
        line([P(w0 - 0.32, y1, zz), P(w0 - 0.1, y1, zz)], 'rgba(40,26,12,0.5)', 1.2);
        line([P(w1 + 0.1, y1, zz), P(w1 + 0.32, y1, zz)], 'rgba(40,26,12,0.5)', 1.2);
      }
      quad([P(w0, y1 + 0.01, z0), P(w1, y1 + 0.01, z0), P(w1, y1 + 0.01, z1), P(w0, y1 + 0.01, z1)], grad2(0, P(0, y1, z1)[1], 0, P(0, y1, z0)[1], [[0, '#5d8a9c'], [0.5, '#35596c'], [1, '#213a48']]), '#4a3620', 2.4);
      quad([P(w0 + 0.05, y1 + 0.015, z1 - 0.08), P(w0 + 0.4, y1 + 0.015, z1 - 0.08), P(w0 + 0.16, y1 + 0.015, z0 + 0.12), P(w0 + 0.05, y1 + 0.015, z0 + 0.2)], 'rgba(220,240,248,0.22)');
      line([P((w0 + w1) / 2, y1 + 0.02, z0), P((w0 + w1) / 2, y1 + 0.02, z1)], '#e7dcc2', 2.4);
      line([P(w0, y1 + 0.02, (z0 + z1) / 2), P(w1, y1 + 0.02, (z0 + z1) / 2)], '#e7dcc2', 2.4);
      // flower box
      box(w0 - 0.05, y1 + 0.02, w1 + 0.05, y1 + 0.16, 0.12, { y: '#8c6238', x: '#664424', top: '#5c4526', line: '#3d2814' }, z0 - 0.24);
      const r = rng(19);
      for (let i = 0; i < 9; i++) {
        const [sx, sy] = P(lerp(w0, w1, i / 8), y1 + 0.09, z0 - 0.04);
        ellP(sx, sy, 5, 4.4, '#4f8f38');
        ellP(sx - 1.4, sy - 1.4, 2.2, 2, i % 3 === 0 ? '#f2d16b' : i % 3 === 1 ? '#e88aa8' : '#f4f0e2');
      }
    }
    // window on the +x wall
    {
      const wa = 6.28, wb = 7.08, z0 = 0.72, z1 = 1.2;
      quad([P(x1, wa - 0.07, z0 - 0.07), P(x1, wb + 0.07, z0 - 0.07), P(x1, wb + 0.07, z1 + 0.07), P(x1, wa - 0.07, z1 + 0.07)], '#d9cdb2', '#5e4b2f', 2);
      quad([P(x1 + 0.01, wa, z0), P(x1 + 0.01, wb, z0), P(x1 + 0.01, wb, z1), P(x1 + 0.01, wa, z1)], grad2(0, P(0, wa, z1)[1], 0, P(0, wa, z0)[1], [[0, '#4d7888'], [1, '#1e3440']]), '#402d18', 2.2);
      line([P(x1 + 0.02, (wa + wb) / 2, z0), P(x1 + 0.02, (wa + wb) / 2, z1)], '#d9cdb2', 2.2);
      line([P(x1 + 0.02, wa, (z0 + z1) / 2), P(x1 + 0.02, wb, (z0 + z1) / 2)], '#d9cdb2', 2.2);
    }
    // ── roof ──
    const R0 = P(x0 - 0.32, mid, ridgeZ), R1 = P(x1 + 0.34, mid, ridgeZ);
    const E1 = P(x1 + 0.38, y1 + 0.36, 1.38), E0 = P(x0 - 0.38, y1 + 0.36, 1.38);
    // small awning continuation over the porch
    const A1 = P(x1 - 0.12, y1 + 0.86, 1.15), A0 = P(x0 + 0.12, y1 + 0.86, 1.15);
    quad([E0, E1, A1, A0], grad2(E0[0], E0[1], A0[0], A0[1], [[0, '#7a858e'], [1, '#5b656e']]), '#3c434a', 2);
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      line([[lerp(E0[0], E1[0], t), lerp(E0[1], E1[1], t)], [lerp(A0[0], A1[0], t), lerp(A0[1], A1[1], t)]], 'rgba(255,255,255,0.13)', 1.4);
    }
    // porch posts
    for (const px of [x0 + 0.2, x1 - 0.2]) {
      const a = P(px, y1 + 0.8, 0.22), b = P(px, y1 + 0.8, 1.16);
      line([a, b], '#5d3f22', 6);
      line([[a[0] - 1.4, a[1]], [b[0] - 1.4, b[1]]], '#c0965d', 1.8);
    }
    // front slope
    const slopeG = grad2(R0[0], R0[1], E0[0], E0[1], [[0, '#a9b2b8'], [0.45, '#87929b'], [1, '#5f6a74']]);
    quad([R0, R1, E1, E0], slopeG, '#343b42', 2.4);
    // standing-seam ribs
    for (let i = 1; i < 10; i++) {
      const t = i / 10;
      line([[lerp(R0[0], R1[0], t), lerp(R0[1], R1[1], t)], [lerp(E0[0], E1[0], t), lerp(E0[1], E1[1], t)]], i % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(24,30,36,0.22)', 1.6);
    }
    // Q(s,t): s along x (left→right), t down the front slope (ridge→eave)
    const Q = (s, t) => {
      const x = lerp(x0 - 0.32, x1 + 0.34, s);
      const y = lerp(mid, y1 + 0.36, t);
      const z = lerp(ridgeZ, 1.38, t);
      return P(x, y, z);
    };
    // roof-top solar array: 3 cols × 2 rows
    for (let c = 0; c < 3; c++) {
      for (let rr = 0; rr < 2; rr++) {
        const s0 = 0.09 + (0.82 / 3) * c + 0.014, s1 = 0.09 + (0.82 / 3) * (c + 1) - 0.014;
        const t0 = 0.17 + (0.7 / 2) * rr + 0.02, t1 = 0.17 + (0.7 / 2) * (rr + 1) - 0.02;
        const pA = Q(s0, t0), pB = Q(s1, t0), pC = Q(s1, t1), pD = Q(s0, t1);
        quad([pA, pB, pC, pD], grad2(pA[0], pA[1], pC[0], pC[1], [[0, '#4a78c2'], [0.45, '#2a4d98'], [1, '#18316c']]), '#eef3f7', 2);
        for (let i = 1; i < 3; i++) {
          const t = i / 3;
          line([[lerp(pA[0], pB[0], t), lerp(pA[1], pB[1], t)], [lerp(pD[0], pC[0], t), lerp(pD[1], pC[1], t)]], 'rgba(205,224,248,0.55)', 1.2);
        }
        for (let j = 1; j < 2; j++) {
          const t = j / 2;
          line([[lerp(pA[0], pD[0], t), lerp(pA[1], pD[1], t)], [lerp(pB[0], pC[0], t), lerp(pB[1], pC[1], t)]], 'rgba(205,224,248,0.55)', 1.2);
        }
        quad([pA, [lerp(pA[0], pB[0], 0.45), lerp(pA[1], pB[1], 0.45)], [lerp(pD[0], pC[0], 0.3), lerp(pD[1], pC[1], 0.3)], pD], 'rgba(185,216,255,0.18)');
      }
    }
    // ridge cap + eave trim
    line([R0, R1], '#c2cad0', 5.5);
    line([[R0[0], R0[1] + 2], [R1[0], R1[1] + 2]], 'rgba(40,48,56,0.5)', 1.8);
    line([E0, E1], '#3c444b', 4);
    // jars on the deck + a big clay pot on the ground
    jar(x0 + 0.42, y1 + 0.38, 0.24, 1.15);
    jar(x1 - 0.32, y1 + 0.44, 0.24, 1.0);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. FOREGROUND FRAME — corner foliage, warm light, vignette
  // ═══════════════════════════════════════════════════════════════════════════
  function drawForegroundClump(ox, oy, seed, scale = 1) {
    const pal = ['#1e3d1c', '#2c5a26', '#3f7430', '#5e943d', '#86b24c'];
    const r = rng(seed);
    const n = 34;
    for (let pass = 0; pass < 4; pass++) {
      const rr = rng(seed + 1);
      for (let i = 0; i < n; i++) {
        const a = rr() * Math.PI * 2, dist = Math.pow(rr(), 0.7) * 210 * scale;
        const cx = ox + Math.cos(a) * dist, cy = oy + Math.sin(a) * dist * 0.86 - 40 * scale;
        const rad = (22 + rr() * 46) * scale * (1 - pass * 0.12);
        ellP(cx + 2, cy + 4, rad, rad * 0.86, pal[Math.min(pass, 2)]);
        if (pass >= 1) ellP(cx - rad * 0.2, cy - rad * 0.22, rad * 0.62, rad * 0.5, pal[pass + 1]);
        if (pass === 3) ellP(cx - rad * 0.32, cy - rad * 0.32, rad * 0.3, rad * 0.24, '#b5d468');
      }
    }
    // a few frond-like blades for structure
    const rf = rng(seed + 3);
    for (let i = 0; i < 12; i++) {
      const gx = ox + (rf() - 0.5) * 280 * scale, gy = oy - rf() * 150 * scale;
      const a = -Math.PI / 2 + (rf() - 0.5) * 2.2;
      const len = (40 + rf() * 70) * scale;
      ctx.beginPath(); ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + Math.cos(a) * len * 0.5, gy + Math.sin(a) * len * 0.7, gx + Math.cos(a) * len, gy + Math.sin(a) * len);
      ctx.strokeStyle = rf() > 0.5 ? '#234a20' : '#3a6d2c'; ctx.lineWidth = (5 + rf() * 5) * scale; ctx.lineCap = 'round'; ctx.stroke();
    }
  }
  function paintForeground() {
    drawForegroundClump(-30, 930, 501, 1.25);
    drawForegroundClump(1480, 950, 733, 1.3);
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
    paintPaths();

    // ── perimeter fence (gate gap near the bottom vertex on the C–D edge) ──
    addFenceRun(1.6, 1.6, 14.4, 1.6);
    addFenceRun(14.4, 1.6, 14.4, 14.4);
    addFenceRun(14.4, 14.4, 1.6, 14.4, (mx) => mx > 13.45);
    addFenceRun(1.6, 14.4, 1.6, 1.6);
    addGate();

    // ── forest backdrop: trees along the two far edges outside the fence ──
    {
      const r = rng(1201);
      for (let x = 0.2; x <= 1.45; x += 0.42) {
        for (let y = 0.15 + r() * 0.35; y <= 14.3; y += 0.55 + r() * 0.35) {
          const v = [0, 3, 0, 3, 1][Math.floor(r() * 5)], s = 1.35 + r() * 0.6, palm = r() > 0.86;
          const jx = x + (r() - 0.5) * 0.24, jy = y + (r() - 0.5) * 0.22;
          if (palm) add(jx + jy - 0.5, () => drawPalm(jx, jy, 1.05 + r() * 0.3));
          else add(jx + jy - 0.5, () => drawTree(jx, jy, s, v));
        }
      }
      for (let y = 0.2; y <= 1.45; y += 0.42) {
        for (let x = 1.9 + r() * 0.3; x <= 14.4; x += 0.52 + r() * 0.34) {
          const v = [0, 3, 0, 3, 1][Math.floor(r() * 5)], s = 1.35 + r() * 0.62, palm = r() > 0.87;
          const jx = x + (r() - 0.5) * 0.22, jy = y + (r() - 0.5) * 0.24;
          if (palm) add(jx + jy - 0.5, () => drawPalm(jx, jy, 1.0 + r() * 0.35));
          else add(jx + jy - 0.5, () => drawTree(jx, jy, s, v));
        }
      }
    }

    // ── interior trees & palms ──
    const palms = [[2.25, 2.35, 1.15], [6.05, 2.2, 1.0], [13.65, 2.4, 1.15], [13.6, 9.85, 1.02], [2.2, 13.0, 0.95], [10.95, 13.72, 0.92]];
    for (const [x, y, s] of palms) add(x + y + 0.02, () => drawPalm(x, y, s));
    const trees = [[2.2, 5.95, 1.12, 0], [2.0, 9.55, 0.76, 1], [6.15, 3.95, 1.16, 2], [9.75, 4.1, 1.22, 0], [12.55, 4.55, 0.98, 3], [13.55, 5.3, 1.16, 1], [7.15, 11.95, 0.95, 2], [4.15, 9.35, 0.9, 3], [13.72, 13.55, 0.86, 2]];
    for (const [x, y, s, v] of trees) add(x + y + 0.03, () => drawTree(x, y, s, v));
    const bushes = [[1.95, 6.65, 0.95, 6], [1.95, 11.55, 0.98, 7], [5.25, 2.05, 0.9, 5], [10.25, 2.02, 0.88, 6], [12.9, 2.02, 0.9, 5], [13.95, 8.92, 0.82, 4], [12.9, 14.05, 0.95, 6], [6.35, 14.05, 0.92, 5], [4.95, 14.06, 0.88, 4], [2.0, 13.95, 0.9, 5], [7.95, 11.35, 0.74, 3], [5.9, 7.9, 0.7, 4], [9.9, 6.1, 0.62, 3]];
    for (const [x, y, s, fl] of bushes) add(x + y + 0.25, () => drawBush(x, y, s, fl));

    // ── structures & props ──
    add(4.4 + 3.2, () => drawTower(4.4, 3.2));
    add(5.65 + 3.4 + 0.4, () => drawPumpHut(5.65, 3.38));
    add(5.15 + 4.15 + 0.35, () => drawBasin(5.15, 4.15));
    add(10.7, () => drawShed(6.8, 2.35, 8.7, 3.55));
    add(10.2 + 3.0 + 0.2, () => drawTerrace(10.2, 3.0));
    add(11.95, () => drawSolarArray());
    add(12.2 + 6.6 + 0.1, () => drawGreenhouse(11.2, 5.9, 13.2, 7.3));
    const beds = [[11.38, 'cabbage', 2], [12.0, 'lettuce', 3], [12.62, 'carrot', 4], [13.24, 'lettuce', 5], [13.8, 'pepper', 6]];
    for (const [cx, kind, seed] of beds) add(cx + 9.05 + 0.15, () => drawBed(cx, cx - 0.21, cx + 0.21, 8.05, 10.05, kind, seed * 131));
    add(4.3 + 11.35 + 0.2, () => drawPen());
    add(7.6 + 6.85 + 0.1, () => drawHouse());
    add(9.2 + 13.4 + 0.3, () => drawStall());
    add(6.9 + 13.6 + 0.45, () => drawPole(6.9, 13.6));
    drawReeds();

    // ── depth-sorted painter's pass ──
    objs.sort((a, b) => a.d - b.d);
    for (const o of objs) o.fn();

    paintForeground();
  }

  paintScene();
  cv.dataset.ready = '1';
})();
