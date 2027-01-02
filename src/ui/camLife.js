// src/ui/camLife.js — P4D: ambient farm life on the perimeter cameras (Canvas 2D only, zero imports).
// Paints the animals each camera really sees: hens (and a rooster) pecking in the coop run, the dog
// trotting across the yard / past the tank, goats grazing in the crop beds, and birds near the road
// tree line. Deterministic in the paint clock `t` (frozen under reduce motion); every shape is
// placed in full-scene coordinates so the camera's crop (src/cameras.js) frames it naturally, and
// colours come from the live CCTV palette (DAY / NV / THERMAL + night).

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function parseRgb(color) {
  const c = String(color || '').trim();
  if (c.startsWith('#')) {
    let hex = c.slice(1);
    if (hex.length === 3) hex = hex.split('').map((ch) => ch + ch).join('');
    if (hex.length === 6 && /^[0-9a-f]+$/i.test(hex)) {
      const n = parseInt(hex, 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map((s) => parseFloat(s));
    if (p.length >= 3) return [p[0], p[1], p[2]];
  }
  return null;
}

function mixColor(a, b, k) {
  const A = parseRgb(a);
  const B = parseRgb(b);
  if (!A || !B) return a;
  const t = clamp01(k);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`;
}

function withA(color, a) {
  const c = String(color || '').trim();
  const al = clamp01(a);
  const rgb = parseRgb(c);
  if (rgb) return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${al})`;
  return c || `rgba(0,0,0,${al})`;
}

/** Body palette for one animal, per camera mode (DAY natural tones, NV/THERMAL hot bodies). */
function coat(P, mode, kind) {
  if (mode === 'NV') return { body: withA(P.hot, 0.88), dark: withA(P.dark, 0.7), hi: withA(P.hot, 0.95), comb: withA(P.hot, 0.95) };
  if (mode === 'THERMAL') return { body: withA(P.hot, 0.95), dark: withA(P.stroke, 0.5), hi: withA(P.hot, 1), comb: withA(P.hot, 1) };
  if (kind === 'dog') return { body: mixColor(P.bedRow, P.stroke, 0.45), dark: mixColor(P.dark, P.bedRow, 0.3), hi: mixColor(P.sun, P.fog, 0.45), comb: mixColor(P.hot, P.sun, 0.4) };
  if (kind === 'goat') return { body: mixColor(P.fog, P.stroke, 0.35), dark: mixColor(P.dark, P.stroke, 0.4), hi: mixColor(P.fog, P.glow, 0.4), comb: mixColor(P.stroke, P.dark, 0.3) };
  return { body: mixColor(P.bedRow, P.stroke, 0.4), dark: mixColor(P.dark, P.bedRow, 0.35), hi: mixColor(P.sun, P.fog, 0.5), comb: mixColor(P.hot, P.sun, 0.45) };
}

/** Hen / rooster: body, tail fan, wing, neck, head (with comb, beak, eye, wattle), two pecking legs. */
function paintHen(ctx, x, y, s, dir, peck, step, P, mode, rooster) {
  const C = coat(P, mode, rooster ? 'rooster' : 'hen');
  const k = rooster ? 1.18 : 1;
  const L = s * 0.42 * k;
  ctx.save();
  if (mode === 'DAY') {
    ctx.fillStyle = withA(P.shadow, 0.32);
    ctx.beginPath();
    ctx.ellipse(x, y + 1, L * 1.15, s * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // legs (alternate when the bird steps)
  ctx.strokeStyle = C.comb;
  ctx.lineWidth = Math.max(0.9, s * 0.045);
  ctx.lineCap = 'round';
  for (const sgn of [-1, 1]) {
    const st = Math.sin(step + (sgn > 0 ? 0 : Math.PI)) * s * 0.07;
    ctx.beginPath();
    ctx.moveTo(x + sgn * L * 0.16, y - s * 0.3 * k);
    ctx.lineTo(x + sgn * L * 0.16 + st, y);
    ctx.stroke();
  }
  // tail fan
  ctx.fillStyle = C.dark;
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI * (0.62 + i * 0.16);
    const tx = x - dir * L * 0.9, ty = y - s * 0.5 * k;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + dir * Math.cos(a) * L * 1.15, ty - Math.sin(a) * L * (rooster ? 1.3 : 0.95) - i * s * 0.04);
    ctx.lineTo(tx - dir * L * 0.25, ty - s * 0.12);
    ctx.closePath();
    ctx.fill();
  }
  // body
  ctx.fillStyle = C.body;
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.42 * k, L, s * 0.29 * k, dir * 0.12, 0, Math.PI * 2);
  ctx.fill();
  // wing
  ctx.fillStyle = C.dark;
  ctx.beginPath();
  ctx.ellipse(x - dir * L * 0.12, y - s * 0.44 * k, L * 0.5, s * 0.17 * k, dir * 0.2, 0, Math.PI * 2);
  ctx.fill();
  // neck + head (dips when pecking)
  const nx = x + dir * L * 0.92, ny = y - s * 0.52 * k;
  const hx = nx + dir * L * 0.34 + dir * peck * L * 0.28, hy = ny - s * 0.11 + peck * s * 0.42;
  ctx.strokeStyle = C.body;
  ctx.lineWidth = s * 0.17;
  ctx.beginPath();
  ctx.moveTo(nx, ny);
  ctx.quadraticCurveTo(nx + dir * L * 0.2, ny - s * 0.1, hx, hy);
  ctx.stroke();
  ctx.fillStyle = C.body;
  ctx.beginPath();
  ctx.arc(hx, hy, s * 0.1 * k, 0, Math.PI * 2);
  ctx.fill();
  // comb
  ctx.fillStyle = C.comb;
  ctx.beginPath();
  ctx.arc(hx - dir * s * 0.03, hy - s * 0.1 * k, s * 0.055, 0, Math.PI * 2);
  ctx.arc(hx + dir * s * 0.03, hy - s * 0.11 * k, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
  // beak + wattle
  ctx.beginPath();
  ctx.moveTo(hx + dir * s * 0.08, hy);
  ctx.lineTo(hx + dir * s * 0.2, hy + s * 0.025);
  ctx.lineTo(hx + dir * s * 0.08, hy + s * 0.055);
  ctx.closePath();
  ctx.fillStyle = C.hi;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(hx + dir * s * 0.05, hy + s * 0.09, s * 0.03, s * 0.05, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.comb;
  ctx.fill();
  // eye
  if (s > 13) {
    ctx.fillStyle = withA(C.dark, 0.95);
    ctx.beginPath();
    ctx.arc(hx + dir * s * 0.03, hy - s * 0.015, Math.max(0.8, s * 0.018), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Yard dog: trotting body, four gait legs, head with snout + ears, wagging tail. */
function paintDog(ctx, x, y, s, dir, phase, P, mode) {
  const C = coat(P, mode, 'dog');
  const L = s * 0.42;
  ctx.save();
  if (mode === 'DAY') {
    ctx.fillStyle = withA(P.shadow, 0.34);
    ctx.beginPath();
    ctx.ellipse(x, y + 1, L * 1.5, s * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // legs (trot: diagonal pairs)
  ctx.strokeStyle = C.dark;
  ctx.lineWidth = Math.max(1.1, s * 0.075);
  ctx.lineCap = 'round';
  const legs = [[-0.34, 0], [0.3, Math.PI], [-0.24, Math.PI], [0.4, 0]];
  for (const [lx, ph] of legs) {
    const sw = Math.sin(phase + ph) * s * 0.15;
    const hx = x + dir * L * lx, hy = y - s * 0.4;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + sw, y);
    ctx.stroke();
  }
  // tail
  const wag = Math.sin(phase * 2.2) * s * 0.16;
  ctx.strokeStyle = C.dark;
  ctx.lineWidth = Math.max(1.2, s * 0.075);
  ctx.beginPath();
  ctx.moveTo(x - dir * L * 0.88, y - s * 0.6);
  ctx.quadraticCurveTo(x - dir * L * 1.25, y - s * 0.86 + wag * 0.4, x - dir * L * 1.42, y - s * 1.0 + wag);
  ctx.stroke();
  // body
  ctx.fillStyle = C.body;
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.56, L * 0.98, s * 0.24, dir * 0.04, 0, Math.PI * 2);
  ctx.fill();
  // chest + neck
  ctx.beginPath();
  ctx.ellipse(x + dir * L * 0.62, y - s * 0.66, L * 0.36, s * 0.22, dir * 0.5, 0, Math.PI * 2);
  ctx.fill();
  // head + snout
  const hx = x + dir * L * 0.98, hy = y - s * 0.92;
  ctx.beginPath();
  ctx.arc(hx, hy, s * 0.155, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(hx + dir * s * 0.15, hy + s * 0.04, s * 0.12, s * 0.07, dir * 0.15, 0, Math.PI * 2);
  ctx.fill();
  // ears (floppy, swing a little)
  const ear = Math.sin(phase * 1.7) * s * 0.02;
  ctx.fillStyle = C.dark;
  ctx.beginPath();
  ctx.moveTo(hx - dir * s * 0.1, hy - s * 0.1);
  ctx.lineTo(hx - dir * (s * 0.2 + ear), hy + s * 0.06);
  ctx.lineTo(hx - dir * s * 0.02, hy - s * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx - dir * s * 0.08, hy - s * 0.13);
  ctx.lineTo(hx - dir * (s * 0.16 + ear), hy - s * 0.02);
  ctx.lineTo(hx, hy - s * 0.07);
  ctx.closePath();
  ctx.fill();
  // nose + eye
  ctx.fillStyle = C.dark;
  ctx.beginPath();
  ctx.arc(hx + dir * s * 0.25, hy + s * 0.02, Math.max(0.9, s * 0.03), 0, Math.PI * 2);
  ctx.fill();
  if (s > 18) {
    ctx.beginPath();
    ctx.arc(hx + dir * s * 0.05, hy - s * 0.03, Math.max(0.8, s * 0.022), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Goat: shaggy body, four slim legs, horns + beard, head lowered while grazing. */
function paintGoat(ctx, x, y, s, dir, phase, graze, P, mode) {
  const C = coat(P, mode, 'goat');
  const L = s * 0.46;
  ctx.save();
  if (mode === 'DAY') {
    ctx.fillStyle = withA(P.shadow, 0.3);
    ctx.beginPath();
    ctx.ellipse(x, y + 1, L * 1.15, s * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = C.dark;
  ctx.lineWidth = Math.max(1.1, s * 0.06);
  ctx.lineCap = 'round';
  const legs = [[-0.62, 0], [0.56, Math.PI], [-0.5, Math.PI], [0.68, 0]];
  for (const [lx, ph] of legs) {
    const sw = Math.sin(phase + ph) * s * 0.07;
    const hx = x + dir * L * lx, hy = y - s * 0.52;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + sw, y);
    ctx.stroke();
  }
  // tail
  ctx.beginPath();
  ctx.moveTo(x - dir * L * 0.9, y - s * 0.72);
  ctx.lineTo(x - dir * L * 1.04, y - s * 0.92 + Math.sin(phase * 2) * s * 0.04);
  ctx.stroke();
  // shaggy body
  ctx.fillStyle = C.body;
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.68, L * 0.95, s * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.hi;
  ctx.beginPath();
  ctx.ellipse(x - dir * L * 0.1, y - s * 0.78, L * 0.55, s * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  // neck + head (drops toward the ground while grazing)
  const nx = x + dir * L * 0.8, ny = y - s * 0.74;
  const hx = nx + dir * L * (0.34 + graze * 0.3), hy = ny + s * (0.02 + graze * 0.52);
  ctx.strokeStyle = C.body;
  ctx.lineWidth = s * 0.17;
  ctx.beginPath();
  ctx.moveTo(nx, ny);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = C.body;
  ctx.beginPath();
  ctx.ellipse(hx, hy, s * 0.13, s * 0.09, dir * (0.25 + graze * 0.9), 0, Math.PI * 2);
  ctx.fill();
  // horns + ear + beard
  ctx.strokeStyle = C.dark;
  ctx.lineWidth = Math.max(1, s * 0.045);
  ctx.beginPath();
  ctx.moveTo(hx - dir * s * 0.04, hy - s * 0.08);
  ctx.quadraticCurveTo(hx - dir * s * 0.16, hy - s * 0.2, hx - dir * s * 0.1, hy - s * 0.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(hx - dir * s * 0.02, hy - s * 0.06);
  ctx.lineTo(hx - dir * s * 0.16, hy - s * 0.04);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(hx + dir * s * 0.06, hy + s * 0.06);
  ctx.lineTo(hx + dir * s * 0.08, hy + s * 0.17);
  ctx.stroke();
  ctx.restore();
}

/** Small perched / hopping birds along the road tree line (CAM-06). */
function paintBird(ctx, x, y, s, dir, hop, P, mode) {
  const C = coat(P, mode, 'hen');
  ctx.save();
  ctx.fillStyle = C.body;
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.5 - hop, s * 0.5, s * 0.28, dir * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + dir * s * 0.42, y - s * 0.78 - hop, s * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - dir * s * 0.4, y - s * 0.55 - hop);
  ctx.lineTo(x - dir * s * 0.95, y - s * 0.42 - hop);
  ctx.lineTo(x - dir * s * 0.42, y - s * 0.34 - hop);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = C.hi;
  ctx.beginPath();
  ctx.moveTo(x + dir * s * 0.56, y - s * 0.8 - hop);
  ctx.lineTo(x + dir * s * 0.74, y - s * 0.74 - hop);
  ctx.lineTo(x + dir * s * 0.56, y - s * 0.68 - hop);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Where each camera's animals live, in full-scene fractions: [x, ground depth, height/h, phase, x-amplitude].
// Ground depth yd maps to y = horizon + span * yd (same mapping the event figures use).
const LIFE = {
  north: { hens: [[0.10, 0.66, 0.075, 0.3], [0.18, 0.72, 0.07, 2.1], [0.24, 0.62, 0.065, 4.0]], dogs: [[0.40, 0.54, 0.115, 0.6, 0.2]] },
  coop: { hens: [[0.55, 0.60, 0.085, 0.5], [0.63, 0.70, 0.08, 1.7], [0.72, 0.60, 0.08, 3.1], [0.80, 0.72, 0.075, 4.4], [0.88, 0.62, 0.075, 5.2]], roosters: [[0.66, 0.54, 0.095, 1.1]] },
  greenhouse: { hens: [[0.06, 0.62, 0.08, 0.9], [0.16, 0.66, 0.075, 2.8]] },
  tank: { hens: [[0.48, 0.58, 0.075, 1.9]], dogs: [[0.62, 0.52, 0.115, 2.0, 0.14]] },
  beds: { birds: [[0.24, 0.62, 0.035, 0.4], [0.38, 0.70, 0.032, 1.7], [0.52, 0.66, 0.03, 3.0], [0.66, 0.74, 0.032, 4.3]], hens: [[0.30, 0.80, 0.07, 2.2], [0.58, 0.84, 0.068, 5.1]] }, // P4H: rice paddies — egrets + hens on the bunds
  yard: { hens: [[0.28, 0.60, 0.08, 0.2], [0.38, 0.68, 0.075, 1.4], [0.46, 0.58, 0.07, 3.3], [0.56, 0.70, 0.075, 5.0]], dogs: [[0.36, 0.50, 0.12, 0.3, 0.2]] },
  gate: { hens: [[0.44, 0.58, 0.075, 0.7], [0.52, 0.65, 0.07, 2.6]], dogs: [[0.60, 0.52, 0.11, 3.0, 0.16]] },
  road: { birds: [[0.30, 0.05, 0.035, 0.5], [0.36, 0.06, 0.032, 1.9], [0.42, 0.07, 0.03, 3.4], [0.64, 0.075, 0.032, 4.2]] },
};

/**
 * Paint the ambient animals of one camera zone. opt = { zone, mode, reduced } — `t` is the paint
 * clock in seconds (frozen by the caller under reduce motion), `mode` is the effective camera mode.
 */
export function paintCamLife(ctx, w, h, horizon, span, P, T, t, opt) {
  const L = LIFE[opt && opt.zone];
  if (!L || !(w > 0) || !(h > 0)) return;
  const mode = (opt && opt.mode) || 'DAY';
  const z = Math.max(0.5, Number(opt && opt.zoom) || 1); // P4F: divide animal sizes by the camera zoom (they are painted in zoomed scene space)
  const tt = Number(t) || 0;
  const items = [];
  for (const a of L.hens || []) items.push({ kind: 'hen', a });
  for (const a of L.roosters || []) items.push({ kind: 'rooster', a });
  for (const a of L.dogs || []) items.push({ kind: 'dog', a });
  for (const a of L.goats || []) items.push({ kind: 'goat', a });
  for (const a of L.birds || []) items.push({ kind: 'bird', a });
  items.sort((p, q) => (p.a[1] || 0) - (q.a[1] || 0));
  for (const it of items) {
    const [xf, yd, sh, ph, amp = 0.05] = it.a;
    if (it.kind === 'dog') {
      const u = Math.sin(tt * 0.16 + ph);
      paintDog(ctx, (xf + amp * u) * w, horizon + span * yd, (h * sh) / z, Math.cos(tt * 0.16 + ph) >= 0 ? 1 : -1, tt * 7 + ph * 2, P, mode);
    } else if (it.kind === 'goat') {
      const u = Math.sin(tt * 0.12 + ph);
      const graze = Math.max(0, Math.sin(tt * 0.35 + ph * 1.7));
      paintGoat(ctx, (xf + amp * u) * w, horizon + span * yd, (h * sh) / z, Math.cos(tt * 0.12 + ph) >= 0 ? 1 : -1, tt * 3.2 + ph, graze * graze, P, mode);
    } else if (it.kind === 'bird') {
      const x = (xf + 0.01 * Math.sin(tt * 0.5 + ph)) * w;
      const hop = Math.max(0, Math.sin(tt * 1.4 + ph * 2.1)) * h * 0.012;
      paintBird(ctx, x, horizon - h * yd - h * 0.01 / z, (h * sh) / z, Math.sin(tt * 0.31 + ph) >= 0 ? 1 : -1, hop, P, mode);
    } else {
      const u = Math.sin(tt * 0.2 + ph);
      const peck = Math.pow(Math.max(0, Math.sin(tt * 1.6 + ph * 2.3)), 3);
      paintHen(ctx, (xf + amp * u) * w, horizon + span * yd, (h * sh) / z, Math.cos(tt * 0.2 + ph) >= 0 ? 1 : -1, peck, tt * 5.5 + ph * 3, P, mode, it.kind === 'rooster');
    }
  }
}

/** Zone ids that carry ambient life (used by QA / checks). */
export const LIFE_ZONES = Object.freeze(Object.keys(LIFE));
