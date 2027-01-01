// src/ui/camScene.js — P3R: CAM-01 static 3D perspective scene (restored from pre-S47 6cd9635), Canvas 2D only.
// Paints the cached backdrop in true perspective: sky gradient that lands on the real horizon, dawn/dusk
// glow, 72 stars, three mountain ridges with aerial perspective, depth fog band, tree line + palms,
// receding field strips, grass tufts, the dirt road converging on the vanishing point (ruts, pebbles,
// wet sheen + standing-water puddles produced by the caller's palette), crop beds with furrows and
// plants, moving sun shadows, arched greenhouse, water tank, guard shed, the receding perimeter fence
// and foreground framing. Zero imports (pure Canvas 2D + deterministic math, Node-safe); colours come
// from the charts.js camPalette (DAY / NV / THERMAL + day/night variants).

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Stable pseudo-random from an integer (same sequence as charts.js prand). */
function prand(n) {
  let x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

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

/** Blend two CSS colours (hex/rgb) to an rgb() string. */
function mixColor(a, b, k) {
  const A = parseRgb(a);
  const B = parseRgb(b);
  if (!A || !B) return a;
  const t = clamp01(k);
  const r = Math.round(A[0] + (B[0] - A[0]) * t);
  const g = Math.round(A[1] + (B[1] - A[1]) * t);
  const bl = Math.round(A[2] + (B[2] - A[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

/** Apply alpha to a hex/rgb(a) colour string. */
function withA(color, a) {
  const c = String(color || '').trim();
  const al = clamp01(a);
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

/** Perspective road half-width at a ground y (shared by static road paint + live puddles). */
export function camRoadHalf(w, horizon, span, y) {
  return w * (0.035 + 0.205 * clamp01((y - horizon) / span));
}

/** Deterministic wet-road puddle layout (same positions for static paint + live rain ripples). */
export function camPuddles(w, horizon, span) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const z = 0.16 + prand(i * 4.7 + 2.2) * 0.7;
    const py = horizon + span * z;
    const half = camRoadHalf(w, horizon, span, py);
    const px = w * 0.5 + (prand(i * 6.3 + 1.4) - 0.5) * half * 0.9;
    const rx = half * (0.2 + prand(i * 2.9 + 0.6) * 0.26);
    const ry = rx * (0.2 + z * 0.2);
    out.push({ px, py, rx, ry, z });
  }
  return out;
}

export function paintCamScene(c, w, h, P, sky, opt) {
  const horizon = h * 0.52;
  const night = !sky.daylight;
  const span = h - horizon;
  const dayLike = opt.effMode === 'DAY' || opt.effMode === 'PATROL';
  const warm = dayLike ? P.sun : P.hot;
  const wet = !!opt.wet;
  const tw = sky.daylight ? sky.twilight : 0;
  // Pre-computed colour strings (avoids per-shape parsing inside loops → faster cache build).
  const C = {
    glow06: withA(P.glow, 0.06),
    glow10: withA(P.glow, 0.1),
    glow12: withA(P.glow, 0.12),
    gb15: withA(P.groundBottom, 0.15),
    gb16: withA(P.groundBottom, 0.16),
    gb34: withA(P.groundBottom, 0.34),
    dark24: withA(P.dark, 0.24),
    dark30: withA(P.dark, 0.3),
    dark34: withA(P.dark, 0.34),
    shadow20: withA(P.shadow, 0.2),
    fog0: withA(P.fog, 0),
    fogB1: withA(P.fog, opt.foggy ? 0.44 : 0.26),
    bedRow42: withA(P.bedRow, 0.42),
    bedRow50: withA(P.bedRow, 0.5),
    plantLight: withA(mixColor(P.bed, P.glow, 0.34), 0.62),
    // S46: wet road + standing water (only used when opt.wet)
    wetRoad: withA(P.wet, 0.62),
    wetSheen: withA(P.puddle, 0.15),
    wetRut: withA(P.puddle, 0.3),
    puddleRim: withA(P.wet, 0.72),
    puddle: withA(P.puddle, 0.7),
    puddleHi: withA(P.puddleHi, 0.82),
    puddleGlint: withA(P.puddleHi, 0.58),
    vergeGlint: withA(P.puddle, 0.22),
  };

  // 1. sky gradient + horizon haze + sun-side glow (all cached per phase)
  // S46: skyBottom lands on the real horizon (not the bottom of the canvas) so dusk/dawn colours read.
  const bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, P.skyTop);
  bg.addColorStop(0.28, P.skyMid);
  bg.addColorStop(Math.min(0.99, horizon / h), P.skyBottom);
  bg.addColorStop(1, P.skyBottom);
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);

  // 1b. S46: dawn/dusk — warm horizon band + low-sun glow hugging the sun azimuth
  if (dayLike && tw > 0.02) {
    const sunX = w * (0.1 + 0.8 * sky.dayP);
    const hg = c.createLinearGradient(0, horizon - h * 0.22, 0, horizon + span * 0.08);
    hg.addColorStop(0, withA(P.sun, 0));
    hg.addColorStop(0.68, withA(P.sun, 0.16 * tw));
    hg.addColorStop(1, withA(P.fog, 0.1 * tw));
    c.fillStyle = hg;
    c.fillRect(0, horizon - h * 0.22, w, h * 0.22 + span * 0.08);
    const sg = c.createRadialGradient(sunX, horizon, 1, sunX, horizon, w * 0.44);
    sg.addColorStop(0, withA(P.sun, 0.3 * tw));
    sg.addColorStop(0.45, withA(P.sun, 0.1 * tw));
    sg.addColorStop(1, withA(P.sun, 0));
    c.fillStyle = sg;
    c.fillRect(0, horizon - h * 0.42, w, h * 0.42);
  }

  // 2. stars (natural night only)
  if (night && (opt.effMode === 'DAY' || opt.effMode === 'PATROL')) {
    for (let i = 0; i < 72; i++) {
      const sx = prand(i * 3.7 + 0.9) * w;
      const sy = prand(i * 5.3 + 1.7) * horizon * 0.82;
      const r = 0.6 + prand(i * 2.1) * 1.2;
      c.fillStyle = withA(P.star, 0.35 + prand(i * 7.7) * 0.55);
      c.fillRect(sx, sy, r, r);
    }
  }

  // 3. distant mountains — three ridges, aerial perspective (tops fade to fog, bases to land)
  const ridge = (amp, seed, topCol, botCol, rimA) => {
    const step = Math.max(9, Math.round(w / 56));
    const ys = [];
    for (let x = 0; x <= w + step; x += step) {
      const k = x / step;
      const n = prand(k * 2.7 + seed) * 0.56 + prand(k * 6.1 + seed * 2.3) * 0.28 + 0.07 * Math.sin(k * 0.55 + seed * 1.7);
      ys.push([Math.min(w, x), horizon + 1 - h * amp * (0.08 + n)]);
    }
    c.fillStyle = mixColor(topCol, botCol, 0.42);
    c.beginPath();
    c.moveTo(0, horizon + 1);
    ys.forEach(([x, y]) => c.lineTo(x, y));
    c.lineTo(w, horizon + 1);
    c.closePath();
    c.fill();
    if (rimA > 0) {
      c.save();
      c.strokeStyle = withA(warm, rimA);
      c.lineWidth = 1.1 + rimA * 1.2;
      c.beginPath();
      ys.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
      c.restore();
    }
  };
  const rimBase = dayLike && sky.daylight ? 0.15 + tw * 0.28 : 0;
  ridge(0.21, 1.3, mixColor(P.mtnFar, P.fog, 0.38), mixColor(P.mtnFar, P.fog, 0.72), rimBase);
  ridge(0.14, 4.9, mixColor(P.mtnNear, P.mtnFar, 0.5), mixColor(P.mtnNear, P.fog, 0.52), rimBase * 0.75);
  ridge(0.075, 8.7, P.mtnNear, mixColor(P.mtnNear, P.groundTop, 0.45), 0);

  // 4. depth fog band at the horizon
  const fg = c.createLinearGradient(0, horizon - h * 0.13, 0, horizon + h * 0.1);
  fg.addColorStop(0, C.fog0);
  fg.addColorStop(0.5, C.fogB1);
  fg.addColorStop(1, C.fog0);
  c.fillStyle = fg;
  c.fillRect(0, horizon - h * 0.13, w, h * 0.23);

  // 4b. distant tree line breaking the horizon seam (silhouettes + a few palms)
  {
    const treeTop = mixColor(P.mtnNear, P.fog, 0.28);
    const treeBot = mixColor(P.mtnNear, P.dark, 0.4);
    c.fillStyle = mixColor(treeTop, treeBot, 0.45);
    for (let i = 0; i < 16; i++) {
      const u = (i + 0.5 + (prand(i * 4.7 + 2.1) - 0.5) * 0.7) / 16;
      if (u > 0.37 && u < 0.63) continue; // keep the road vanishing point open
      const tx = u * w;
      const th = h * (0.022 + prand(i * 6.1) * 0.032);
      const tw = th * (0.7 + prand(i * 2.9) * 0.5);
      c.fillRect(tx - Math.max(0.8, tw * 0.06), horizon - th * 1.35, Math.max(1.5, tw * 0.12), th * 1.45);
      c.beginPath();
      c.ellipse(tx, horizon - th * 1.5, tw * 0.62, th * 0.76, 0, 0, Math.PI * 2);
      c.ellipse(tx - tw * 0.36 + prand(i * 3.7) * tw * 0.8, horizon - th * 1.1, tw * 0.44, th * 0.52, 0, 0, Math.PI * 2);
      c.fill();
    }
    for (const [pu, lean] of [[0.17, 0.006], [0.83, -0.005], [0.72, 0.004]]) {
      const px = w * pu;
      const ph = h * (0.07 + prand(pu * 37) * 0.025);
      c.strokeStyle = treeBot;
      c.lineWidth = Math.max(1.1, h * 0.004);
      c.beginPath();
      c.moveTo(px, horizon + 1);
      c.quadraticCurveTo(px + w * lean, horizon - ph * 0.55, px - w * lean, horizon - ph);
      c.stroke();
      c.strokeStyle = treeTop;
      c.lineWidth = Math.max(1.1, h * 0.0035);
      for (let f = 0; f < 6; f++) {
        const a = -Math.PI * 0.86 + (f / 5) * Math.PI * 0.72;
        const fx = px - w * lean + Math.cos(a) * ph * 0.42;
        const fy = horizon - ph + Math.sin(a) * ph * 0.34 + ph * 0.1;
        c.beginPath();
        c.moveTo(px - w * lean, horizon - ph);
        c.quadraticCurveTo(px - w * lean + Math.cos(a) * ph * 0.26, horizon - ph - ph * 0.12, fx, fy);
        c.stroke();
      }
    }
  }

  // 5. ground plane + receding field texture
  const gg = c.createLinearGradient(0, horizon, 0, h);
  gg.addColorStop(0, P.groundTop);
  gg.addColorStop(1, P.groundBottom);
  c.fillStyle = gg;
  c.fillRect(0, horizon, w, span);
  c.save();
  for (let i = 0; i < 9; i++) {
    const z0 = clamp01(0.1 + i * 0.1);
    const z1 = clamp01(z0 + 0.045 + prand(i * 3.7) * 0.03);
    const y0 = horizon + span * z0;
    const y1 = horizon + span * z1;
    const xa = prand(i * 5.3 + 0.4) * w * 0.92;
    const wa = (0.1 + prand(i * 2.1) * 0.24) * w * (0.5 + z0);
    c.fillStyle = i % 2 ? C.gb16 : C.glow06;
    c.beginPath();
    c.moveTo(xa, y0);
    c.lineTo(xa + wa, y0);
    c.lineTo(xa + wa + w * 0.04 * z0, y1);
    c.lineTo(xa - w * 0.04 * z0, y1);
    c.closePath();
    c.fill();
  }
  c.strokeStyle = C.gb15;
  c.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    const bx = ((i + 0.5) / 10) * w * 1.5 - w * 0.25;
    c.beginPath();
    c.moveTo(w * 0.5 + (bx - w * 0.5) * 0.12, horizon + 1);
    c.lineTo(bx, h);
    c.stroke();
  }
  c.restore();
  // near-camera grass tufts (texture that reads at the bottom of the frame)
  c.save();
  c.lineCap = 'round';
  for (let i = 0; i < 40; i++) {
    const tz = prand(i * 3.9 + 0.7);
    const gx = prand(i * 7.3 + 1.1) * w;
    const gy = horizon + span * (0.56 + tz * 0.42);
    const gl = (2 + prand(i * 2.3) * 5) * (0.6 + tz * 0.8);
    const gc = i % 3 === 0 ? C.glow10 : C.gb34;
    c.strokeStyle = gc;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(gx, gy);
    c.lineTo(gx - gl * 0.35, gy - gl);
    c.moveTo(gx, gy);
    c.lineTo(gx + gl * 0.3, gy - gl * 0.85);
    c.stroke();
  }
  c.restore();

  // helper: perspective road half-width at a ground y (shared with puddle layout)
  const roadHalf = (y) => camRoadHalf(w, horizon, span, y);
  // dirt road converging at the vanishing point (surface + ruts + pebbles; S46: wet sheen + puddles)
  c.save();
  c.fillStyle = wet ? C.wetRoad : C.dark24;
  c.beginPath();
  c.moveTo(w * 0.5 - roadHalf(horizon), horizon + 1);
  c.lineTo(w * 0.5 + roadHalf(horizon), horizon + 1);
  c.lineTo(w * 0.5 + roadHalf(h), h);
  c.lineTo(w * 0.5 - roadHalf(h), h);
  c.closePath();
  c.fill();
  c.fillStyle = wet ? C.wetSheen : C.glow06;
  c.beginPath();
  c.moveTo(w * 0.5 - roadHalf(horizon) * 0.55, horizon + 1);
  c.lineTo(w * 0.5 + roadHalf(horizon) * 0.55, horizon + 1);
  c.lineTo(w * 0.5 + roadHalf(h) * 0.5, h);
  c.lineTo(w * 0.5 - roadHalf(h) * 0.5, h);
  c.closePath();
  c.fill();
  c.strokeStyle = wet ? C.wetRut : C.dark34;
  c.lineWidth = 1.1;
  for (const rs of [-0.36, 0.36]) {
    c.beginPath();
    c.moveTo(w * 0.5 + roadHalf(horizon) * rs * 0.6, horizon + 2);
    c.quadraticCurveTo(w * 0.5 + roadHalf(horizon + span * 0.5) * rs, horizon + span * 0.5, w * 0.5 + roadHalf(h) * rs, h);
    c.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const z = prand(i * 5.9 + 0.3);
    const py = horizon + span * (0.14 + z * 0.82);
    const px = w * 0.5 + (prand(i * 3.1 + 1.9) - 0.5) * roadHalf(py) * 1.5;
    const pr = (0.8 + prand(i * 7.7) * 1.6) * (0.5 + z);
    c.fillStyle = i % 2 ? C.glow12 : C.dark30;
    c.beginPath();
    c.ellipse(px, py, pr, pr * 0.55, 0, 0, Math.PI * 2);
    c.fill();
  }
  if (wet) {
    // S46: standing water — sky-reflecting puddles (rim + reflection body + highlight + glint arc)
    const puddles = camPuddles(w, horizon, span);
    for (const pd of puddles) {
      c.fillStyle = C.puddleRim;
      c.beginPath();
      c.ellipse(pd.px, pd.py, pd.rx * 1.1, pd.ry * 1.34, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = C.puddle;
      c.beginPath();
      c.ellipse(pd.px, pd.py, pd.rx, pd.ry, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = C.puddleHi;
      c.beginPath();
      c.ellipse(pd.px - pd.rx * 0.18, pd.py - pd.ry * 0.26, pd.rx * 0.5, pd.ry * 0.3, -0.08, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = C.puddleGlint;
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(pd.px + pd.rx * 0.06, pd.py + pd.ry * 0.1, pd.rx * 0.72, pd.ry * 0.6, 0, 0.15, Math.PI - 0.35);
      c.stroke();
    }
    // wet verge glints hugging the road shoulders
    c.strokeStyle = C.vergeGlint;
    c.lineWidth = 1.4;
    for (const es of [-1, 1]) {
      c.beginPath();
      c.moveTo(w * 0.5 + es * roadHalf(horizon + span * 0.2) * 0.96, horizon + span * 0.2);
      c.lineTo(w * 0.5 + es * roadHalf(horizon + span * 0.82) * 0.96, horizon + span * 0.82);
      c.stroke();
    }
  }
  c.restore();

  // 6. crop beds receding on both sides of the road (soil body + furrows + plants + edge light)
  c.save();
  for (let k = 0; k < 3; k++) {
    const z0 = 0.08 + k * 0.22;
    const z1 = z0 + 0.16;
    const y0 = horizon + span * z0;
    const y1 = horizon + span * z1;
    const cropScale = 0.55 + z0 * 1.9;
    for (const side of [-1, 1]) {
      const outer = side < 0 ? w * 0.015 : w * 0.985;
      const x0 = w * 0.5 + side * (roadHalf(y0) + 6);
      const x1 = w * 0.5 + side * (roadHalf(y1) + 6);
      const bedPath = () => {
        c.beginPath();
        c.moveTo(outer, y0);
        c.lineTo(x0, y0);
        c.lineTo(x1, y1);
        c.lineTo(outer, y1);
        c.closePath();
      };
      c.fillStyle = withA(P.bed, 0.9);
      bedPath();
      c.fill();
      for (let j = 1; j <= 2; j++) {
        const yy = y0 + ((y1 - y0) * j) / 3;
        const xi = w * 0.5 + side * (roadHalf(yy) + 6);
        c.strokeStyle = C.bedRow42;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(outer, yy);
        c.lineTo(xi, yy);
        c.stroke();
        for (let p = 0; p < 6; p++) {
          const seed = k * 13 + j * 7 + p + (side > 0 ? 3 : 0);
          const t = clamp01((p + 0.5 + (prand(seed * 1.7) - 0.5) * 0.5) / 6);
          const px = xi + (outer - xi) * t;
          const r = (0.9 + 1.7 * t) * cropScale * (0.75 + prand(seed * 3.1) * 0.5);
          c.fillStyle = C.plantLight;
          c.beginPath();
          c.ellipse(px, yy - r * 0.55, r, r * 0.9, 0, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = C.bedRow50;
          c.fillRect(px - r * 0.3, yy - r * 0.2, r * 0.6, r * 0.5);
        }
      }
      c.strokeStyle = C.glow10;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(outer, y1);
      c.lineTo(x1, y1);
      c.stroke();
      c.fillStyle = C.shadow20;
      c.fillRect(Math.min(outer, x1), y1, Math.abs(outer - x1), Math.max(1.5, h * 0.012));
    }
  }
  c.restore();

  // 7. moving shadows from the real sun position (DAYLIGHT only)
  const ghX = w * 0.13;
  const ghW = w * 0.27;
  const ghY = horizon + span * 0.10;
  const ghH = h * 0.15;
  const tkX = w * 0.66;
  const tkW = w * 0.10;
  const tkY = horizon + span * 0.06;
  const tkH = h * 0.16;
  const shedX = w * 0.81;
  const shedW = w * 0.15;
  const shedH = h * 0.18;
  const shedY = horizon + span * 0.19;
  if (sky.daylight && (opt.effMode === 'DAY' || opt.effMode === 'PATROL')) {
    const dx = Math.cos(Math.PI * sky.dayP) * w * 0.11 * (1 - sky.sunEl * 0.5);
    const lean = sp => sp * 0.22 * (1 - sky.sunEl * 0.4);
    c.fillStyle = withA(P.shadow, 0.3);
    for (const [bx, bw, by] of [[ghX, ghW, ghY + ghH], [tkX, tkW, tkY + tkH], [shedX, shedW, shedY + shedH]]) {
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(bx + bw, by);
      c.lineTo(bx + bw + dx, by + lean(bw) + h * 0.03);
      c.lineTo(bx + dx, by + lean(bw) + h * 0.03);
      c.closePath();
      c.fill();
    }
  }

  // 8. greenhouse (arched glass house, mid-left) — volume shading, glass sheen, ribs, door, contact shadow
  c.save();
  c.fillStyle = withA(P.shadow, night ? 0.42 : 0.34);
  c.beginPath();
  c.ellipse(ghX + ghW * 0.5, ghY + ghH + h * 0.008, ghW * 0.54, h * 0.022, 0, 0, Math.PI * 2);
  c.fill();
  const ghArch = () => {
    c.beginPath();
    c.moveTo(ghX, ghY + ghH);
    c.lineTo(ghX, ghY + ghH * 0.38);
    c.quadraticCurveTo(ghX + ghW * 0.5, ghY - ghH * 0.14, ghX + ghW, ghY + ghH * 0.38);
    c.lineTo(ghX + ghW, ghY + ghH);
    c.closePath();
  };
  ghArch();
  const ghGlow = c.createLinearGradient(ghX, ghY, ghX + ghW, ghY + ghH);
  ghGlow.addColorStop(0, withA(mixColor(P.greenhouse, P.glow, 0.34), night ? 0.9 : 0.92));
  ghGlow.addColorStop(0.5, withA(P.greenhouse, 0.92));
  ghGlow.addColorStop(1, withA(mixColor(P.greenhouse, P.dark, 0.4), 0.95));
  c.fillStyle = ghGlow;
  c.fill();
  c.save();
  ghArch();
  c.clip();
  if (night) {
    const ig = c.createLinearGradient(0, ghY, 0, ghY + ghH);
    ig.addColorStop(0, withA(P.greenhouseGlow, 0));
    ig.addColorStop(1, withA(P.greenhouseGlow, 0.5));
    c.fillStyle = ig;
    c.fillRect(ghX, ghY - ghH * 0.2, ghW, ghH * 1.2);
  }
  c.fillStyle = withA(P.window, night ? 0.09 : 0.14);
  for (const [ox, sw2] of [[0.06, 0.06], [0.19, 0.03], [0.56, 0.05]]) {
    const x0 = ghX + ghW * ox;
    c.beginPath();
    c.moveTo(x0, ghY + ghH);
    c.lineTo(x0 + ghW * sw2, ghY + ghH);
    c.lineTo(x0 + ghW * (sw2 + 0.16), ghY - ghH * 0.1);
    c.lineTo(x0 + ghW * 0.16, ghY - ghH * 0.1);
    c.closePath();
    c.fill();
  }
  c.fillStyle = withA(P.shadow, 0.12);
  c.fillRect(ghX, ghY - ghH * 0.2, ghW, ghH * 0.45);
  c.restore();
  c.strokeStyle = withA(P.stroke, 0.55);
  c.lineWidth = 1.2;
  ghArch();
  c.stroke();
  c.strokeStyle = withA(P.stroke, 0.32);
  c.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const x = ghX + (ghW * i) / 5;
    c.beginPath();
    c.moveTo(x, ghY + ghH * 0.02);
    c.lineTo(x, ghY + ghH);
    c.stroke();
  }
  for (const hf of [0.42, 0.68]) {
    c.beginPath();
    c.moveTo(ghX, ghY + ghH * hf);
    c.lineTo(ghX + ghW, ghY + ghH * hf);
    c.stroke();
  }
  c.strokeStyle = withA(P.stroke, 0.5);
  c.strokeRect(ghX + ghW * 0.84, ghY + ghH * 0.52, ghW * 0.1, ghH * 0.48);
  c.restore();

  // 9. water tank (right of the road) — cylindrical shading, cap highlight, bands, ladder, contact shadow
  c.save();
  c.fillStyle = withA(P.shadow, night ? 0.4 : 0.32);
  c.beginPath();
  c.ellipse(tkX + tkW * 0.5, tkY + tkH + h * 0.006, tkW * 0.56, h * 0.016, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = P.tank;
  c.fillRect(tkX, tkY, tkW, tkH);
  c.fillStyle = withA(mixColor(P.tank, P.glow, 0.4), 0.55);
  c.fillRect(tkX, tkY, tkW * 0.3, tkH);
  c.fillStyle = withA(mixColor(P.tank, P.glow, 0.5), 0.4);
  c.fillRect(tkX + tkW * 0.3, tkY, tkW * 0.08, tkH);
  c.fillStyle = withA(mixColor(P.tank, P.dark, 0.55), 0.6);
  c.fillRect(tkX + tkW * 0.7, tkY, tkW * 0.3, tkH);
  c.fillStyle = mixColor(P.tank, P.dark, 0.45);
  c.beginPath();
  c.ellipse(tkX + tkW * 0.5, tkY + tkH, tkW * 0.5, tkH * 0.09, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = withA(mixColor(P.tank, P.glow, 0.55), 0.85);
  c.beginPath();
  c.ellipse(tkX + tkW * 0.5, tkY - 0.5, tkW * 0.44, tkH * 0.065, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = withA(P.stroke, 0.5);
  c.lineWidth = 1;
  c.beginPath();
  c.ellipse(tkX + tkW * 0.5, tkY, tkW * 0.5, tkH * 0.09, 0, 0, Math.PI * 2);
  c.stroke();
  for (const yy of [tkY + tkH * 0.3, tkY + tkH * 0.68]) {
    c.strokeStyle = withA(P.stroke, 0.45);
    c.beginPath();
    c.moveTo(tkX, yy);
    c.lineTo(tkX + tkW, yy);
    c.stroke();
    c.strokeStyle = withA(P.glow, 0.22);
    c.beginPath();
    c.moveTo(tkX + tkW * 0.06, yy - 1.4);
    c.lineTo(tkX + tkW * 0.94, yy - 1.4);
    c.stroke();
  }
  c.fillStyle = withA(P.water, 0.4);
  c.fillRect(tkX + tkW * 0.14, tkY + tkH * 0.2, tkW * 0.07, tkH * 0.58);
  c.strokeStyle = withA(P.stroke, 0.5);
  c.lineWidth = 0.9;
  const lx = tkX + tkW * 0.78;
  c.beginPath();
  c.moveTo(lx, tkY + tkH * 0.04);
  c.lineTo(lx, tkY + tkH);
  c.moveTo(lx + tkW * 0.14, tkY + tkH * 0.04);
  c.lineTo(lx + tkW * 0.14, tkY + tkH);
  c.stroke();
  for (let i = 1; i <= 5; i++) {
    const ry = tkY + tkH * (0.04 + i * 0.16);
    c.beginPath();
    c.moveTo(lx, ry);
    c.lineTo(lx + tkW * 0.14, ry);
    c.stroke();
  }
  c.restore();

  // 10. guard shed (far right) — two-tone roof, plank wall, framed window + door, contact shadow
  c.save();
  c.fillStyle = withA(P.shadow, night ? 0.42 : 0.34);
  c.beginPath();
  c.ellipse(shedX + shedW * 0.5, shedY + shedH + h * 0.008, shedW * 0.58, h * 0.022, 0, 0, Math.PI * 2);
  c.fill();
  const apexX = shedX + shedW * 0.5;
  const apexY = shedY - shedH * 0.34;
  c.fillStyle = P.dark;
  c.fillRect(shedX, shedY, shedW, shedH);
  c.fillStyle = withA(mixColor(P.dark, P.glow, 0.2), 0.7);
  c.fillRect(shedX, shedY, shedW * 0.42, shedH);
  c.strokeStyle = withA(P.stroke, 0.35);
  c.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const px = shedX + (shedW * i) / 6;
    c.beginPath();
    c.moveTo(px, shedY + shedH * 0.06);
    c.lineTo(px, shedY + shedH);
    c.stroke();
  }
  c.fillStyle = mixColor(P.dark, P.glow, 0.3);
  c.beginPath();
  c.moveTo(shedX - shedW * 0.04, shedY);
  c.lineTo(apexX, apexY);
  c.lineTo(apexX, shedY);
  c.closePath();
  c.fill();
  c.fillStyle = mixColor(P.dark, P.shadow, 0.45);
  c.beginPath();
  c.moveTo(apexX, apexY);
  c.lineTo(shedX + shedW * 1.04, shedY);
  c.lineTo(apexX, shedY);
  c.closePath();
  c.fill();
  c.strokeStyle = withA(P.stroke, 0.55);
  c.lineWidth = 1.1;
  c.beginPath();
  c.moveTo(shedX - shedW * 0.04, shedY);
  c.lineTo(apexX, apexY);
  c.lineTo(shedX + shedW * 1.04, shedY);
  c.stroke();
  c.strokeStyle = withA(P.stroke, 0.5);
  c.strokeRect(shedX, shedY, shedW, shedH);
  c.fillStyle = withA(P.shadow, 0.55);
  c.fillRect(shedX + shedW * 0.62, shedY + shedH * 0.38, shedW * 0.24, shedH * 0.62);
  c.strokeStyle = withA(P.stroke, 0.6);
  c.strokeRect(shedX + shedW * 0.62, shedY + shedH * 0.38, shedW * 0.24, shedH * 0.62);
  const wx = shedX + shedW * 0.18;
  const wy = shedY + shedH * 0.3;
  const ww = shedW * 0.26;
  const wh = shedH * 0.28;
  c.fillStyle = withA(P.greenhouseGlow, night ? 0.16 : 0.08);
  c.fillRect(wx - ww * 0.35, wy - wh * 0.35, ww * 1.7, wh * 1.7);
  c.fillStyle = night ? withA(P.greenhouseGlow, 0.85) : withA(P.window, 0.85);
  c.fillRect(wx, wy, ww, wh);
  c.strokeStyle = withA(P.stroke, 0.65);
  c.lineWidth = 1;
  c.strokeRect(wx, wy, ww, wh);
  c.beginPath();
  c.moveTo(wx + ww / 2, wy);
  c.lineTo(wx + ww / 2, wy + wh);
  c.moveTo(wx, wy + wh / 2);
  c.lineTo(wx + ww, wy + wh / 2);
  c.stroke();
  c.restore();

  // 11. perimeter fence receding into the scene (left foreground → right mid)
  c.save();
  c.strokeStyle = withA(P.fence, opt.effMode === 'DAY' || opt.effMode === 'PATROL' ? 0.68 : 0.42);
  c.lineWidth = 1.1;
  const posts = 13;
  const postsPos = [];
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    const x = w * 0.66 * Math.pow(t, 1.15);
    const baseY = horizon + span * (0.56 * Math.pow(1 - t, 1.6) + 0.05);
    const postH = h * (0.2 * Math.pow(1 - t, 1.25) + 0.04);
    postsPos.push({ x, baseY, postH });
    c.beginPath();
    c.moveTo(x, baseY);
    c.lineTo(x, baseY - postH);
    c.stroke();
  }
  for (const frac of [0.3, 0.62, 0.92]) {
    c.beginPath();
    postsPos.forEach((p, i) => {
      const y = p.baseY - p.postH * frac - (frac > 0.85 ? 4 * Math.sin(i * 1.3) : 0);
      if (i === 0) c.moveTo(p.x, y);
      else c.lineTo(p.x, y);
    });
    c.stroke();
  }
  c.restore();

  // 12. foreground framing — soft dark strip + grass tufts at the bottom corners (depth cue)
  c.save();
  c.fillStyle = withA(P.dark, 0.16);
  c.fillRect(0, h - h * 0.05, w, h * 0.05);
  const fgCol = dayLike && sky.daylight ? mixColor(P.dark, P.groundBottom, 0.3) : P.dark;
  const fgStroke = withA(fgCol, 0.78);
  c.lineCap = 'round';
  for (const [ox, dir, salt] of [[0, 1, 0], [w, -1, 7]]) {
    for (let i = 0; i < 12; i++) {
      const t = (i + 0.5) / 12;
      const baseX = ox + dir * w * (0.05 * Math.pow(t, 1.4));
      const bh = h * (0.03 + prand(i * 3.3 + salt) * 0.08) * (1 - t * 0.4);
      const tipX = baseX - dir * w * (0.006 + prand(i * 5.1 + salt * 0.7) * 0.014) * (0.4 + t);
      c.strokeStyle = fgStroke;
      c.lineWidth = Math.max(1.2, w * 0.0035);
      c.beginPath();
      c.moveTo(baseX, h + 2);
      c.quadraticCurveTo(baseX - dir * w * 0.004, h - bh * 0.55, tipX, h - bh);
      c.stroke();
    }
  }
  c.restore();
}

/**
 * P4C: zone-specific foreground detail for the auxiliary perimeter cameras (CAM-02..CAM-06).
 * Painted into the static cache in full-scene space; `opt.camWin` is the visible part of the scene
 * seen by the active camera (fractions from cameraWindow()), so U(u) / V(v) map into its frame.
 */
export function paintCamZone(c, w, h, P, sky, opt) {
  const zone = opt && opt.zone;
  if (!zone || zone === 'north') return;
  const win = (opt && opt.camWin) || { x: 0, y: 0, w: 1, h: 1 };
  const U = (u) => (win.x + u * win.w) * w;
  const V = (v) => (win.y + v * win.h) * h;
  const UW = win.w * w;
  const night = !sky.daylight;
  const darkA = withA(P.dark, 0.58);
  const darkB = withA(P.dark, 0.36);
  const lite = withA(P.glow, night ? 0.24 : 0.3);
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (zone === 'coop') {
    // wire-mesh curtain of the coop run in front of the lens + a hanging feeder
    c.fillStyle = withA(P.dark, 0.5);
    c.fillRect(U(0), V(0), UW, (V(1) - V(0)) * 0.05);
    c.strokeStyle = withA(P.dark, night ? 0.4 : 0.32);
    c.lineWidth = Math.max(0.7, h * 0.0022);
    for (let i = 0; i < 9; i++) {
      const vv = 0.55 + i * 0.056;
      c.beginPath(); c.moveTo(U(0), V(vv)); c.lineTo(U(1), V(vv)); c.stroke();
    }
    for (let i = 0; i < 14; i++) {
      const uu = i / 13;
      c.beginPath(); c.moveTo(U(uu), V(0.05)); c.lineTo(U(uu), V(1)); c.stroke();
    }
    c.strokeStyle = darkA; c.lineWidth = Math.max(1.6, h * 0.007);
    c.beginPath(); c.moveTo(U(0.02), V(0.52)); c.lineTo(U(0.98), V(0.5)); c.stroke();
    const fx = U(0.86), fy = V(0.74), fr = Math.max(4, UW * 0.05);
    c.strokeStyle = darkA; c.lineWidth = Math.max(1, h * 0.003);
    c.beginPath(); c.moveTo(fx, V(0.05)); c.lineTo(fx, fy - fr); c.stroke();
    c.fillStyle = withA(P.dark, 0.55);
    c.beginPath(); c.ellipse(fx, fy, fr, fr * 0.62, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(fx - fr * 0.8, fy + fr * 0.35); c.lineTo(fx + fr * 0.8, fy + fr * 0.35); c.lineTo(fx + fr * 0.45, fy + fr * 1.2); c.lineTo(fx - fr * 0.45, fy + fr * 1.2); c.closePath(); c.fill();
    c.strokeStyle = lite; c.lineWidth = 1;
    c.beginPath(); c.ellipse(fx, fy, fr, fr * 0.62, 0, Math.PI * 0.15, Math.PI * 0.85); c.stroke();
  } else if (zone === 'greenhouse') {
    // eave strut overhead + irrigation risers with spray arcs + tall leaves at the left edge
    c.fillStyle = withA(P.dark, 0.42);
    c.beginPath(); c.moveTo(U(0), V(0)); c.lineTo(U(0.42), V(0)); c.lineTo(U(0), V(0.16)); c.closePath(); c.fill();
    c.strokeStyle = darkA; c.lineWidth = Math.max(1.4, h * 0.006);
    c.beginPath(); c.moveTo(U(0.03), V(0.14)); c.lineTo(U(0.32), V(0.03)); c.stroke();
    for (let i = 0; i < 4; i++) {
      const bx = U(0.22 + i * 0.2), by = V(0.9), rh = (V(1) - V(0)) * 0.2;
      c.strokeStyle = withA(P.fog, 0.32); c.lineWidth = Math.max(0.8, h * 0.0025);
      c.beginPath(); c.moveTo(bx, by - rh); c.quadraticCurveTo(bx - UW * 0.08, by - rh * 1.2, bx - UW * 0.15, by); c.stroke();
      c.beginPath(); c.moveTo(bx, by - rh); c.quadraticCurveTo(bx + UW * 0.08, by - rh * 1.2, bx + UW * 0.15, by); c.stroke();
      c.strokeStyle = darkA; c.lineWidth = Math.max(1.5, h * 0.006);
      c.beginPath(); c.moveTo(bx, by + 4); c.lineTo(bx, by - rh); c.stroke();
    }
    c.fillStyle = withA(P.dark, 0.35);
    for (let i = 0; i < 5; i++) {
      const lx = U(0.03 + i * 0.04), ly = V(1.02), lh = (V(1) - V(0)) * (0.2 + 0.05 * (i % 2));
      c.beginPath(); c.moveTo(lx - UW * 0.02, ly); c.quadraticCurveTo(lx - UW * 0.05, ly - lh * 0.6, lx - UW * 0.01, ly - lh); c.quadraticCurveTo(lx + UW * 0.035, ly - lh * 0.5, lx + UW * 0.02, ly); c.closePath(); c.fill();
    }
  } else if (zone === 'tank') {
    // corrugated tank wall on the right + outlet pipe elbow bottom-left
    const x0 = U(0.78), x1 = U(0.995), y0 = V(0.2), y1 = V(1.02);
    c.fillStyle = withA(P.dark, 0.46);
    c.fillRect(x0, y0, x1 - x0, y1 - y0);
    c.strokeStyle = lite; c.lineWidth = Math.max(0.8, h * 0.0022);
    for (let i = 1; i < 11; i++) {
      const xx = x0 + (x1 - x0) * (i / 11);
      c.beginPath(); c.moveTo(xx, y0 + 2); c.lineTo(xx, y1); c.stroke();
    }
    c.strokeStyle = darkA; c.lineWidth = Math.max(2, h * 0.008);
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y0); c.stroke();
    c.beginPath(); c.ellipse((x0 + x1) / 2, y0, (x1 - x0) / 2, (V(1) - V(0)) * 0.032, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(U(0.02), V(0.88)); c.lineTo(U(0.3), V(0.88)); c.quadraticCurveTo(U(0.4), V(0.88), U(0.4), V(0.99)); c.stroke();
    c.fillStyle = withA(P.dark, 0.5); c.fillRect(U(0.02), V(0.83), UW * 0.05, (V(1) - V(0)) * 0.17);
  } else if (zone === 'yard') {
    // clothesline with washing across the top + porch step edge at the bottom
    c.strokeStyle = darkA; c.lineWidth = Math.max(1.6, h * 0.006);
    c.beginPath(); c.moveTo(U(0.05), V(0.56)); c.lineTo(U(0.05), V(0.24)); c.stroke();
    c.beginPath(); c.moveTo(U(0.95), V(0.56)); c.lineTo(U(0.95), V(0.24)); c.stroke();
    c.lineWidth = Math.max(0.8, h * 0.0026);
    c.beginPath(); c.moveTo(U(0.05), V(0.27)); c.quadraticCurveTo(U(0.5), V(0.36), U(0.95), V(0.27)); c.stroke();
    const cloth = [0.16, 0.34, 0.52, 0.7];
    for (let i = 0; i < cloth.length; i++) {
      const ux = cloth[i], wv = 0.285 + 0.05 * Math.sin(Math.PI * (ux - 0.05) / 0.9);
      c.fillStyle = withA(P.glow, night ? 0.16 : 0.24);
      c.beginPath(); c.moveTo(U(ux), V(wv)); c.lineTo(U(ux + 0.1), V(wv + 0.008)); c.lineTo(U(ux + 0.1), V(wv + 0.14)); c.lineTo(U(ux), V(wv + 0.14)); c.closePath(); c.fill();
      c.strokeStyle = darkB; c.lineWidth = 1; c.stroke();
    }
    c.fillStyle = withA(P.dark, 0.42); c.fillRect(U(0), V(0.93), UW, (V(1) - V(0)) * 0.09);
    c.strokeStyle = withA(P.glow, night ? 0.16 : 0.24); c.lineWidth = Math.max(1, h * 0.004);
    c.beginPath(); c.moveTo(U(0), V(0.93)); c.lineTo(U(1), V(0.93)); c.stroke();
  } else if (zone === 'gate') {
    // steel gate across the foreground: two posts, rails, bars and a diagonal brace
    const xa = U(0.07), xb = U(0.93), yt = V(0.5), yb = V(1.02);
    c.strokeStyle = darkA; c.lineWidth = Math.max(2.2, h * 0.009);
    c.beginPath(); c.moveTo(xa, V(0.3)); c.lineTo(xa, yb); c.stroke();
    c.beginPath(); c.moveTo(xb, V(0.36)); c.lineTo(xb, yb); c.stroke();
    c.lineWidth = Math.max(1.6, h * 0.006);
    for (const ry of [0.54, 0.78, 0.96]) { c.beginPath(); c.moveTo(xa, V(ry)); c.lineTo(xb, V(ry)); c.stroke(); }
    c.beginPath(); c.moveTo(xa, V(0.54)); c.lineTo(xb, V(0.96)); c.stroke();
    c.lineWidth = Math.max(0.8, h * 0.0026);
    for (let i = 1; i < 12; i++) { const xx = xa + (xb - xa) * (i / 12); c.beginPath(); c.moveTo(xx, V(0.54)); c.lineTo(xx, V(0.96)); c.stroke(); }
    c.fillStyle = withA(P.dark, 0.5); c.fillRect(xa - UW * 0.02, V(0.585), (xb - xa) + UW * 0.04, (V(1) - V(0)) * 0.02);
  } else if (zone === 'beds') {
    // raised-bed plank across the bottom + soil furrows + seedlings in the foreground
    const top = V(0.74);
    c.fillStyle = withA(P.dark, 0.44);
    c.beginPath(); c.moveTo(U(0.06), top); c.lineTo(U(0.96), top); c.lineTo(U(1.04), V(1.04)); c.lineTo(U(-0.04), V(1.04)); c.closePath(); c.fill();
    c.strokeStyle = withA(P.glow, night ? 0.2 : 0.3); c.lineWidth = Math.max(1.6, h * 0.007);
    c.beginPath(); c.moveTo(U(0.04), top); c.lineTo(U(0.97), top); c.stroke();
    c.strokeStyle = darkA; c.lineWidth = Math.max(1, h * 0.004);
    for (let i = 0; i < 3; i++) {
      const yy = top + (V(1.04) - top) * (0.3 + i * 0.26);
      c.beginPath(); c.moveTo(U(0.04 - i * 0.02), yy); c.lineTo(U(0.98 + i * 0.02), yy); c.stroke();
    }
    c.fillStyle = withA(P.glow, night ? 0.18 : 0.26);
    for (let i = 0; i < 9; i++) {
      const sx = U(0.1 + i * 0.1), sy = V(0.72), sh = (V(1) - V(0)) * (0.035 + 0.012 * (i % 3));
      c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx - sh * 0.9, sy - sh * 0.8, sx - sh * 0.5, sy - sh * 1.5); c.quadraticCurveTo(sx - sh * 0.1, sy - sh * 0.7, sx, sy); c.fill();
      c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx + sh * 0.9, sy - sh * 0.8, sx + sh * 0.5, sy - sh * 1.5); c.quadraticCurveTo(sx + sh * 0.1, sy - sh * 0.7, sx, sy); c.fill();
    }
  } else if (zone === 'road') {
    // utility pole + sagging wires + roadside reflector post
    c.strokeStyle = darkA; c.lineWidth = Math.max(2.2, h * 0.009);
    c.beginPath(); c.moveTo(U(0.1), V(0.1)); c.lineTo(U(0.1), V(0.94)); c.stroke();
    c.lineWidth = Math.max(1.8, h * 0.006);
    c.beginPath(); c.moveTo(U(0.04), V(0.13)); c.lineTo(U(0.16), V(0.13)); c.stroke();
    c.lineWidth = Math.max(0.7, h * 0.0022);
    for (let i = 0; i < 3; i++) {
      const wy = V(0.13 + i * 0.022), ey = V(0.2 + i * 0.03);
      c.beginPath(); c.moveTo(U(0.1), wy); c.quadraticCurveTo(U(0.55), wy + (V(1) - V(0)) * 0.09, U(1.04), ey); c.stroke();
    }
    c.fillStyle = withA(P.dark, 0.5); c.fillRect(U(0.86), V(0.52), UW * 0.03, (V(1) - V(0)) * 0.5);
    c.fillStyle = withA(P.glow, night ? 0.55 : 0.4); c.fillRect(U(0.862), V(0.55), UW * 0.026, (V(1) - V(0)) * 0.035);
  }
  c.restore();
}
