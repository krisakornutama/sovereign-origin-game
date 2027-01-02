// src/ui/charts.js — Canvas 2D renderers: 24h energy charts, SOC/load trend, procedural CCTV.
// All colours come from CSS custom properties (see styles/tokens.css) via the Canvas Theme Bridge.
// Each draw reads the canvas' CSS size and scales for devicePixelRatio.

import { dayOf, fmtHM, hourOf, isDaylightClock } from '../util.js';
import { t } from '../i18n.js';
import { easeOutCubic, reducedMotion } from './motion.js';
import { camEventAt, nightEggAt, floodlit, camMotion, camEventPoint, camViewParams, camProject } from '../camera.js';
import { activeVisitor, visitorForEvent, visitorClueAt } from '../visitors.js';
import { visionTargets } from '../cameraVision.js';
import { paintIsoHomestead, paintIsoLights, isoCover, ISO_PUDDLES } from './camIso.js';
import { setHouseSprite, hasHouseSprite } from './camIso.js'; // P4G: one 3D homestead model (with the real house) is the base of every camera
import { WALK_ROUTES, CAM01_WORKER_ROUTE, walkerAt, isoOnCanvas } from './camWalk.js'; // P4H: natural walking routes on the 3-rai eight-direction land
import { paintCamLife } from './camLife.js'; // P4D: ambient animals per camera zone (hens, dog, goats, birds)
import { cameraById, cameraBase, applyCamBase, cameraWindow } from '../cameras.js'; // P4C: CCTV camera registry // P3R: 3D perspective CAM-01 scene (restored from pre-S47 6cd9635)
import { actorPose, paintActor } from './camActors.js'; // P3/P3R: articulated walking rig + realistic human painter
import { mixProfile } from '../audio.js'; // S73: the camera wind buffeting reads the same windGain as the audio wind bed
import { rainLevelAt, seasonForDay } from '../weather.js';
import {
  glowStroke,
  chartMarkers,
  chartHeadNorm,
  placeChartPulse,
  ensureChartTip,
  bindChartHover,
  setChartHover,
} from './dataviz.js';

export { setChartHover };

const MONO = '"Cascadia Mono", "SF Mono", Consolas, "Courier New", monospace';

/** CSS custom properties read by the Canvas Theme Bridge. */
const THEME_VARS = {
  // charts
  grid: '--chart-grid',
  gridMinor: '--chart-grid-minor',
  axis: '--chart-axis',
  socAxis: '--chart-soc-axis',
  solar: '--chart-solar',
  solar2: '--chart-solar-2',
  load: '--chart-load',
  load2: '--chart-load-2',
  soc: '--chart-soc',
  danger: '--chart-danger',
  markerCrisis: '--chart-marker-crisis',
  markerBlackout: '--chart-marker-blackout',
  // CAM-01 daylight
  daySkyTop: '--cam-day-sky-top',
  daySkyMid: '--cam-day-sky-mid',
  daySkyBottom: '--cam-day-sky-bottom',
  dayGroundTop: '--cam-day-ground-top',
  dayGroundBottom: '--cam-day-ground-bottom',
  dayDark: '--cam-day-dark',
  dayStroke: '--cam-day-stroke',
  dayWindow: '--cam-day-window',
  dayFence: '--cam-day-fence',
  dayGlow: '--cam-day-glow',
  dayTarget: '--cam-day-target',
  dayBox: '--cam-day-box',
  dayHudBg: '--cam-day-hud-bg',
  dayHudText: '--cam-day-hud-text',
  dayRain: '--cam-day-rain',
  // CAM-01 night vision
  nightSkyTop: '--cam-night-sky-top',
  nightSkyMid: '--cam-night-sky-mid',
  nightSkyBottom: '--cam-night-sky-bottom',
  nightGroundTop: '--cam-night-ground-top',
  nightGroundBottom: '--cam-night-ground-bottom',
  nightDark: '--cam-night-dark',
  nightLine: '--cam-night-line',
  nightHot: '--cam-night-hot',
  nightHudBg: '--cam-night-hud-bg',
  nightHudText: '--cam-night-hud-text',
  nightRain: '--cam-night-rain',
  // CAM-01 crisis overlays
  alert: '--cam-alert',
  alert2: '--cam-alert-2',
  heat: '--cam-heat',
  amber: '--cam-amber',
  cold: '--cam-cold',
  blight: '--cam-blight',
  glitch: '--cam-glitch',
  darkFade: '--cam-dark-fade',
  flash: '--cam-flash',
  // CAM-01 layered world (S10)
  dawnSkyTop: '--cam-dawn-sky-top',
  dawnSkyMid: '--cam-dawn-sky-mid',
  dawnSkyBottom: '--cam-dawn-sky-bottom',
  duskSkyTop: '--cam-dusk-sky-top',
  duskSkyMid: '--cam-dusk-sky-mid',
  duskSkyBottom: '--cam-dusk-sky-bottom',
  darkSkyTop: '--cam-dark-sky-top',
  darkSkyMid: '--cam-dark-sky-mid',
  darkSkyBottom: '--cam-dark-sky-bottom',
  darkGroundTop: '--cam-dark-ground-top',
  darkGroundBottom: '--cam-dark-ground-bottom',
  darkLine: '--cam-dark-line',
  mtnFar: '--cam-mtn-far',
  mtnNear: '--cam-mtn-near',
  fog: '--cam-fog',
  cloud: '--cam-cloud',
  sun: '--cam-sun',
  star: '--cam-star',
  greenhouse: '--cam-greenhouse',
  greenhouseGlow: '--cam-greenhouse-glow',
  bed: '--cam-bed',
  bedRow: '--cam-bed-row',
  tank: '--cam-tank',
  water: '--cam-water',
  shadow: '--cam-shadow',
  shaft: '--cam-shaft',
  thermalBg: '--cam-thermal-bg',
  thermalCool: '--cam-thermal-cool',
  thermalWarm: '--cam-thermal-warm',
  thermalHot: '--cam-thermal-hot',
  thermalCold: '--cam-thermal-cold',
  // SENTINEL GRID cyber-defense view
  cyberBg0: '--cyber-bg-0',
  cyberBg1: '--cyber-bg-1',
  cyberGrid: '--cyber-grid',
  cyberGridStrong: '--cyber-grid-strong',
  cyberCyan: '--cyber-cyan',
  cyberBlue: '--cyber-blue',
  cyberEmerald: '--cyber-emerald',
  cyberAmber: '--cyber-amber',
  cyberCrimson: '--cyber-crimson',
  cyberViolet: '--cyber-violet',
};

/** Read every canvas colour token from :root (CSS variables are the single source of truth). */
export function readTheme() {
  const cs = getComputedStyle(document.documentElement);
  const theme = {};
  for (const [key, cssVar] of Object.entries(THEME_VARS)) {
    theme[key] = cs.getPropertyValue(cssVar).trim();
  }
  return theme;
}

let cachedTheme = null;
let cachedAt = 0;
/** Cached theme accessor (refreshes ~1×/s so runtime CSS changes are picked up). */
export function getCanvasTheme() {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!cachedTheme || now - cachedAt > 1000) {
    cachedTheme = readTheme();
    cachedAt = now;
  }
  return cachedTheme;
}

/** Apply alpha to a CSS colour string (hex or rgb/rgba) without hardcoding any colour value. */
function withA(color, a) {
  const c = String(color || '').trim();
  if (c.startsWith('#')) {
    let hex = c.slice(1);
    if (hex.length === 3) hex = hex.split('').map((ch) => ch + ch).join('');
    const n = parseInt(hex, 16);
    if (Number.isFinite(n)) {
      const r = (n >> 16) & 255;
      const g = (n >> 8) & 255;
      const b = n & 255;
      return `rgba(${r},${g},${b},${a})`;
    }
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map((s) => parseFloat(s));
    if (p.length >= 3) return `rgba(${p[0]},${p[1]},${p[2]},${a})`;
  }
  return c;
}

function prepCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (w < 40 || h < 40) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

// ── S9: chart draw-in reveal (first time a chart becomes visible; skipped under reduce motion) ──
const REVEAL = new WeakMap();
const REVEAL_MS = 620;

function revealFor(canvas) {
  if (reducedMotion()) {
    REVEAL.set(canvas, { start: 0, done: true });
    return { p: 1, done: true };
  }
  const now = performance.now();
  let r = REVEAL.get(canvas);
  if (!r) {
    r = { start: now, done: false };
    REVEAL.set(canvas, r);
  }
  if (r.done) return { p: 1, done: true };
  const p = Math.min(1, (now - r.start) / REVEAL_MS);
  if (p >= 1) r.done = true;
  return { p: easeOutCubic(p), done: r.done };
}

function beginReveal(canvas) {
  if (canvas.__motionRaf) {
    cancelAnimationFrame(canvas.__motionRaf);
    canvas.__motionRaf = 0;
  }
  return revealFor(canvas);
}

function scheduleReveal(canvas, redraw) {
  if (canvas.__motionRaf) return;
  canvas.__motionRaf = requestAnimationFrame(() => {
    canvas.__motionRaf = 0;
    redraw();
  });
}

/** Glowing scan line at the edge of the reveal clip (only while revealing). */
function drawRevealHead(ctx, color, x, top, height) {
  ctx.save();
  const g = ctx.createLinearGradient(x - 34, 0, x, 0);
  g.addColorStop(0, withA(color, 0));
  g.addColorStop(1, withA(color, 0.38));
  ctx.fillStyle = g;
  ctx.fillRect(x - 34, top, 34, height);
  ctx.strokeStyle = withA(color, 0.85);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + 0.5, top);
  ctx.lineTo(x + 0.5, top + height);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, top + height * 0.5, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function fmtTick(t) {
  const h = Math.floor(hourOf(t));
  if (h === 0) return `D${dayOf(t)} 00:00`;
  return `${String(h).padStart(2, '0')}:00`;
}

/** X-axis ticks every `stepH` hours, aligned to multiples of stepH from Day 1 00:00. */
function xTicks(t0, t1, stepH = 6) {
  const step = stepH * 60;
  const out = [];
  for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) out.push(t);
  return out;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function stats(history) {
  const stepMin = 10;
  let netWh = 0;
  let peakSolar = 0;
  let peakLoad = 0;
  let rainy = false;
  for (let i = 0; i < history.length; i++) {
    const p = history[i];
    peakSolar = Math.max(peakSolar, p.solarW);
    peakLoad = Math.max(peakLoad, p.loadW);
    if (i > 0) {
      const h = (p.t - history[i - 1].t) / stepMin;
      netWh += (p.solarW * 0.97 - p.loadW) * (stepMin / 60) * h;
    }
    if (p.loadW > 800) rainy = true;
  }
  return { netKWh: netWh / 1000, peakSolar, peakLoad, rainy };
}

export function chartStats(history) {
  return stats(history);
}

/** Centered moving average (radius 3 = 7 samples / 70 game-min) used only for the LOAD line. */
function movingAverage(values, radius = 3) {
  const out = new Array(values.length);
  for (let i = 0; i < values.length; i++) {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(values.length - 1, i + radius); j++) {
      sum += values[j];
      n += 1;
    }
    out[i] = sum / Math.max(1, n);
  }
  return out;
}

// ── S11: chart overlays (real event markers, hover crosshair, tooltip, head pulse) ──
function chartTipHtml(s) {
  const stamp = s.t < 0 ? `${t('chart.tip.pre')} · ${fmtHM(s.t)}` : `D${dayOf(s.t)} · ${fmtHM(s.t)}`;
  return (
    `<span class="tip-time">${stamp}</span>` +
    `<span class="tip-row tip-solar"><i></i>${t('energy.chart.solar')}<b>${Math.round(s.solarW)} W</b></span>` +
    `<span class="tip-row tip-load"><i></i>${t('energy.chart.load')}<b>${Math.round(s.loadW)} W</b></span>` +
    `<span class="tip-row tip-soc"><i></i>${t('cmd.chart.soc')}<b>${Number(s.soc).toFixed(1)}%</b></span>`
  );
}

function windowMarkers(state, t0, t1) {
  return chartMarkers(state).filter((m) => m.t >= t0 && m.t <= t1);
}

function exposeMarkers(canvas, markers) {
  const kinds = [...new Set(markers.map((m) => m.kind))];
  canvas.dataset.markers = String(markers.length);
  canvas.dataset.markerKinds = kinds.join(',');
  canvas.dataset.markerCrisis = String(markers.filter((m) => m.kind === 'crisis').length);
  canvas.dataset.markerBlackout = String(markers.filter((m) => m.kind === 'blackout').length);
}

/** Dashed vertical event markers: amber flag = crisis, crimson flag = blackout (colours from theme). */
function drawChartMarkers(ctx, markers, X, top, height, T) {
  for (const m of markers) {
    const x = X(m.t);
    const color = m.kind === 'blackout' ? T.markerBlackout : T.markerCrisis;
    if (!color) continue;
    ctx.save();
    ctx.strokeStyle = withA(color, 0.62);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(x + 0.5, top);
    ctx.lineTo(x + 0.5, top + height);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(x - 4, top);
    ctx.lineTo(x + 4, top);
    ctx.lineTo(x, top + 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** Crosshair + glowing sample dots for the real history sample under the pointer. */
function drawCrosshair(ctx, canvas, history, X, top, height, series, T) {
  if (canvas.dataset.hoverActive !== '1') return;
  const idx = Number(canvas.dataset.hoverIndex);
  const s = history[idx];
  if (!s) return;
  const x = X(s.t);
  ctx.save();
  ctx.strokeStyle = withA(T.axis, 0.7);
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(x + 0.5, top);
  ctx.lineTo(x + 0.5, top + height);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const sp of series) {
    if (!sp) continue;
    const y = sp.y(idx, s);
    if (!Number.isFinite(y)) continue;
    ctx.fillStyle = sp.color;
    ctx.shadowColor = sp.color;
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function bindChartModel(canvas, model) {
  model.tip = ensureChartTip(canvas.parentElement);
  model.tipHtml = chartTipHtml;
  bindChartHover(canvas, model);
}

/**
 * 24h Solar vs Load chart with an SOC overlay on the right axis (ENERGY tab).
 */
export function drawPowerChart(canvas, history, state) {
  const g = prepCanvas(canvas);
  if (!g || !history || history.length < 2) return;
  const rev = beginReveal(canvas);
  const T = getCanvasTheme();
  const { ctx, w, h } = g;
  const padL = 42;
  const padR = 36;
  const padT = 10;
  const padB = 22;
  const pw = w - padL - padR;
  const ph = h - padT - padB;
  const t0 = history[0].t;
  const t1 = history[history.length - 1].t;
  const maxW = Math.max(2500, Math.ceil(Math.max(...history.map((p) => Math.max(p.solarW, p.loadW))) / 500) * 500);
  const loadSeries = movingAverage(history.map((p) => p.loadW), 3);
  const X = (t) => padL + ((t - t0) / Math.max(1, t1 - t0)) * pw;
  const Y = (v) => padT + ph - (Math.max(0, v) / maxW) * ph;
  const Ys = (s) => padT + ph - (Math.max(0, Math.min(100, s)) / 100) * ph;

  // grid + left axis (power) + right axis (SOC)
  ctx.font = `10px ${MONO}`;
  ctx.textBaseline = 'middle';
  const rows = 5;
  for (let i = 0; i <= rows; i++) {
    const y = padT + (ph * i) / rows;
    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y + 0.5);
    ctx.lineTo(padL + pw, y + 0.5);
    ctx.stroke();
    const wVal = maxW * (1 - i / rows);
    ctx.fillStyle = T.axis;
    ctx.textAlign = 'right';
    ctx.fillText(`${(wVal / 1000).toFixed(1)}kW`, padL - 6, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = T.socAxis;
    ctx.fillText(`${Math.round(100 * (1 - i / rows))}%`, padL + pw + 6, y);
  }
  // x ticks
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const t of xTicks(t0, t1, 6)) {
    const x = X(t);
    ctx.strokeStyle = T.gridMinor;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, padT);
    ctx.lineTo(x + 0.5, padT + ph);
    ctx.stroke();
    ctx.fillStyle = T.axis;
    ctx.fillText(fmtTick(t), Math.min(Math.max(x, padL + 22), padL + pw - 22), padT + ph + 6);
  }

  // S11: real event markers (crisis / blackout) drawn behind the glowing series
  const markers = windowMarkers(state, t0, t1);
  exposeMarkers(canvas, markers);
  drawChartMarkers(ctx, markers, X, padT, ph, T);

  // solar area + glowing lines
  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, pw * rev.p, ph);
  ctx.clip();
  ctx.beginPath();
  history.forEach((p, i) => {
    const x = X(p.t);
    const y = Y(p.solarW);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineTo(padL + pw, padT + ph);
  ctx.lineTo(padL, padT + ph);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, padT, 0, padT + ph);
  grad.addColorStop(0, withA(T.solar, 0.22));
  grad.addColorStop(1, withA(T.solar, 0.01));
  ctx.fillStyle = grad;
  ctx.fill();

  glowStroke(ctx, (c) => {
    history.forEach((p, i) => {
      const x = X(p.t);
      const y = Y(p.solarW);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
  }, T.solar2, { width: 1.6, blur: 9 });

  // load line (smoothed 7-sample moving average to remove freezer thermostat sawtooth)
  glowStroke(ctx, (c) => {
    history.forEach((p, i) => {
      const x = X(p.t);
      const y = Y(loadSeries[i]);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
  }, T.load2, { width: 1.6, blur: 8 });

  // SOC line (right axis)
  glowStroke(ctx, (c) => {
    history.forEach((p, i) => {
      const x = X(p.t);
      const y = Ys(p.soc);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
  }, T.soc, { width: 1.6, blur: 8 });
  ctx.restore();
  if (rev.p < 1) drawRevealHead(ctx, T.load2, padL + pw * rev.p, padT, ph);

  // end markers (glowing squares at the latest real sample)
  const last = history[history.length - 1];
  const marks = [
    { y: Y(last.solarW), c: T.solar2 },
    { y: Y(loadSeries[loadSeries.length - 1]), c: T.load2 },
    { y: Ys(last.soc), c: T.soc },
  ];
  ctx.save();
  for (const m of marks) {
    ctx.fillStyle = m.c;
    ctx.shadowColor = m.c;
    ctx.shadowBlur = 10;
    ctx.fillRect(X(last.t) - 2.5, m.y - 2.5, 5, 5);
  }
  ctx.restore();

  // S11: hover crosshair tied to the real sample under the mouse
  drawCrosshair(ctx, canvas, history, X, padT, ph, [
    { color: T.solar2, y: (i, s) => Y(s.solarW) },
    { color: T.load2, y: (i) => Y(loadSeries[i]) },
    { color: T.soc, y: (i, s) => Ys(s.soc) },
  ], T);

  // S11: DOM pulse ring at the real solar head + hover/tooltip binding
  const norm = chartHeadNorm(history, { w, h, padL, padT, pw, ph, t0, t1, yOf: (p) => Y(p.solarW) });
  placeChartPulse(canvas, norm, T.solar2);
  bindChartModel(canvas, {
    history, padL, pw, t0, t1,
    onHover: () => drawPowerChart(canvas, history, state),
    onLeave: () => drawPowerChart(canvas, history, state),
  });

  if (!rev.done) scheduleReveal(canvas, () => drawPowerChart(canvas, history, state));
}

/**
 * 24h SOC (emerald, left 0-100%) + Load (cyan area, right kW) chart for COMMAND.
 */
/**
 * S74: freezer temperature history (state.energy.history[].freezerC) with the spoil (8°C) and
 * critical (12°C) bands. Canvas 2D only, theme colours from getCanvasTheme — no new state.
 */
export function drawFreezerChart(canvas, history, state) {
  const g = prepCanvas(canvas);
  if (!g) return;
  const T = getCanvasTheme();
  const { ctx, w, h } = g;
  const padL = 34;
  const padR = 10;
  const padT = 10;
  const padB = 18;
  const pw = w - padL - padR;
  const ph = h - padT - padB;
  const F = (state && state.freezer) || {};
  const spoilC = Number.isFinite(Number(F.spoilC)) ? Number(F.spoilC) : 8;
  const criticalC = Number.isFinite(Number(F.criticalC)) ? Number(F.criticalC) : 12;
  const pts = (Array.isArray(history) ? history : []).filter((p) => p && Number.isFinite(Number(p.freezerC)) && Number.isFinite(Number(p.t)));
  const vals = pts.map((p) => Number(p.freezerC));
  const lo = Math.min(-2, ...vals, 0);
  const hi = Math.max(criticalC + 4, ...vals, spoilC + 4);
  const t0 = pts.length ? Number(pts[0].t) : 0;
  const t1 = pts.length ? Number(pts[pts.length - 1].t) : 1;
  const X = (t) => padL + ((t - t0) / Math.max(1, t1 - t0)) * pw;
  const Y = (c) => padT + ph - ((Math.max(lo, Math.min(hi, c)) - lo) / Math.max(1e-6, hi - lo)) * ph;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = withA(T.grid, 0.18);
  ctx.fillRect(padL, Y(criticalC), pw, Math.max(0, Y(spoilC) - Y(criticalC)));
  ctx.fillStyle = withA(T.danger, 0.12);
  ctx.fillRect(padL, Y(hi), pw, Math.max(0, Y(criticalC) - Y(hi)));
  ctx.font = "9px " + MONO;
  ctx.textBaseline = "middle";
  const rows = 3;
  for (let i = 0; i <= rows; i++) {
    const y = padT + (ph * i) / rows;
    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y + 0.5);
    ctx.lineTo(padL + pw, y + 0.5);
    ctx.stroke();
    ctx.fillStyle = T.axis;
    ctx.textAlign = "right";
    ctx.fillText(Math.round(hi - ((hi - lo) * i) / rows) + "°", padL - 5, y);
  }
  for (const [c, col] of [[spoilC, T.solar], [criticalC, T.danger]]) {
    const y = Y(c);
    ctx.strokeStyle = col;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(padL, y + 0.5);
    ctx.lineTo(padL + pw, y + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (pts.length >= 2) {
    ctx.strokeStyle = T.load;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = X(Number(pts[i].t));
      const y = Y(Number(pts[i].freezerC));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const nowC = Number.isFinite(Number(F.tempC)) ? Number(F.tempC) : pts.length ? Number(pts[pts.length - 1].freezerC) : null;
  if (nowC !== null) {
    const y = Y(nowC);
    ctx.fillStyle = nowC > spoilC ? T.danger : T.soc;
    ctx.beginPath();
    ctx.arc(padL + pw, y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  canvas.dataset.freezerSamples = String(pts.length);
  canvas.dataset.freezerMelting = nowC !== null && nowC > spoilC ? "1" : "0";
}

export function drawSocLoadChart(canvas, history, state) {
  const g = prepCanvas(canvas);
  if (!g || !history || history.length < 2) return;
  const rev = beginReveal(canvas);
  const T = getCanvasTheme();
  const { ctx, w, h } = g;
  const padL = 38;
  const padR = 40;
  const padT = 12;
  const padB = 22;
  const pw = w - padL - padR;
  const ph = h - padT - padB;
  const t0 = history[0].t;
  const t1 = history[history.length - 1].t;
  const maxW = Math.max(600, Math.ceil(Math.max(...history.map((p) => p.loadW)) / 300) * 300);
  const loadSeries = movingAverage(history.map((p) => p.loadW), 3);
  const X = (t) => padL + ((t - t0) / Math.max(1, t1 - t0)) * pw;
  const Ys = (s) => padT + ph - (Math.max(0, Math.min(100, s)) / 100) * ph;
  const Yw = (v) => padT + ph - (Math.max(0, v) / maxW) * ph;

  ctx.font = `10px ${MONO}`;
  ctx.textBaseline = 'middle';
  const rows = 4;
  for (let i = 0; i <= rows; i++) {
    const y = padT + (ph * i) / rows;
    ctx.strokeStyle = T.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y + 0.5);
    ctx.lineTo(padL + pw, y + 0.5);
    ctx.stroke();
    ctx.fillStyle = T.socAxis;
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(100 * (1 - i / rows))}%`, padL - 6, y);
    ctx.fillStyle = T.axis;
    ctx.textAlign = 'left';
    ctx.fillText(`${(maxW * (1 - i / rows) / 1000).toFixed(1)}kW`, padL + pw + 6, y);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const t of xTicks(t0, t1, 6)) {
    const x = X(t);
    ctx.strokeStyle = T.gridMinor;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, padT);
    ctx.lineTo(x + 0.5, padT + ph);
    ctx.stroke();
    ctx.fillStyle = T.axis;
    ctx.fillText(fmtTick(t), Math.min(Math.max(x, padL + 22), padL + pw - 22), padT + ph + 6);
  }

  // S11: real event markers (crisis / blackout) drawn behind the glowing series
  const markers = windowMarkers(state, t0, t1);
  exposeMarkers(canvas, markers);
  drawChartMarkers(ctx, markers, X, padT, ph, T);

  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, pw * rev.p, ph);
  ctx.clip();

  // load area (cyan) — smoothed 7-sample moving average to remove freezer sawtooth
  ctx.beginPath();
  history.forEach((p, i) => {
    const x = X(p.t);
    const y = Yw(loadSeries[i]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineTo(padL + pw, padT + ph);
  ctx.lineTo(padL, padT + ph);
  ctx.closePath();
  const lg = ctx.createLinearGradient(0, padT, 0, padT + ph);
  lg.addColorStop(0, withA(T.load, 0.16));
  lg.addColorStop(1, withA(T.load, 0.01));
  ctx.fillStyle = lg;
  ctx.fill();
  glowStroke(ctx, (c) => {
    history.forEach((p, i) => {
      const x = X(p.t);
      const y = Yw(loadSeries[i]);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
  }, T.load2, { width: 1.4, blur: 8 });

  // SOC area + line (emerald)
  ctx.beginPath();
  history.forEach((p, i) => {
    const x = X(p.t);
    const y = Ys(p.soc);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineTo(padL + pw, padT + ph);
  ctx.lineTo(padL, padT + ph);
  ctx.closePath();
  const eg = ctx.createLinearGradient(0, padT, 0, padT + ph);
  eg.addColorStop(0, withA(T.soc, 0.14));
  eg.addColorStop(1, withA(T.soc, 0.01));
  ctx.fillStyle = eg;
  ctx.fill();

  glowStroke(ctx, (c) => {
    history.forEach((p, i) => {
      const x = X(p.t);
      const y = Ys(p.soc);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
  }, T.soc, { width: 1.8, blur: 9 });

  // 10% cut-off reference line
  const y10 = Ys(10);
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = T.danger;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, y10 + 0.5);
  ctx.lineTo(padL + pw, y10 + 0.5);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  if (rev.p < 1) drawRevealHead(ctx, T.soc, padL + pw * rev.p, padT, ph);

  const last = history[history.length - 1];
  const endMarks = [[X(last.t), Ys(last.soc), T.soc], [X(last.t), Yw(loadSeries[loadSeries.length - 1]), T.load2]];
  ctx.save();
  for (const [x, y, col] of endMarks) {
    ctx.fillStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 10;
    ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
  }
  ctx.restore();

  // S11: hover crosshair tied to the real sample under the mouse
  drawCrosshair(ctx, canvas, history, X, padT, ph, [
    { color: T.load2, y: (i) => Yw(loadSeries[i]) },
    { color: T.soc, y: (i, s) => Ys(s.soc) },
  ], T);

  // S11: DOM pulse ring at the real SOC head + hover/tooltip binding
  const norm = chartHeadNorm(history, { w, h, padL, padT, pw, ph, t0, t1, yOf: (p) => Ys(p.soc) });
  placeChartPulse(canvas, norm, T.soc);
  bindChartModel(canvas, {
    history, padL, pw, t0, t1,
    onHover: () => drawSocLoadChart(canvas, history, state),
    onLeave: () => drawSocLoadChart(canvas, history, state),
  });

  if (!rev.done) scheduleReveal(canvas, () => drawSocLoadChart(canvas, history, state));
}

/** Stable pseudo-random from an integer (for rain / noise patterns). */
function prand(n) {
  let x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// ── S10: CAM-01 Layered World ────────────────────────────────────────────────
// Multi-layer pseudo-3D perimeter scene: time-driven sky (dawn/day/dusk/night) + sun/moon +
// stars, distant mountain ridges with depth fog, greenhouse / crop beds / water tank / guard
// shed / perspective fence, moving shadows from the real sun position, weather clouds / fog /
// rain / lightning, light shafts, deterministic livestock targets + operator, and three camera
// modes (DAYLIGHT / NIGHT VISION / THERMAL) on top of an offscreen static-layer cache.
// Everything is Canvas 2D (no WebGL, no raster) and colours come from the Canvas Theme Bridge.

export const CAM_MODES = ['AUTO', 'DAY', 'NV', 'THERMAL', 'PATROL'];

/** Next camera mode in the cycle (AUTO → DAY → NV → THERMAL → PATROL → AUTO). */
export function nextCamMode(mode) {
  const m = String(mode || 'AUTO').toUpperCase();
  const i = CAM_MODES.indexOf(m);
  return CAM_MODES[(i + 1) % CAM_MODES.length];
}

/** Resolve a requested mode against the real clock (AUTO = DAYLIGHT by day, NIGHT VISION by night). */
export function effectiveCamMode(mode, daylight) {
  const m = String(mode || 'AUTO').toUpperCase();
  if (m === 'AUTO') return daylight ? 'DAY' : 'NV';
  return CAM_MODES.includes(m) && m !== 'AUTO' ? m : 'DAY';
}

/** Pure sky/sun/moon geometry for a clock minute — exported so QA can assert time phases. */
export function camSky(clockMin) {
  const hour = ((((Number(clockMin) || 0) % 1440) + 1440) % 1440) / 60;
  const dayP = (hour - 6) / 12;
  const daylight = dayP >= 0 && dayP < 1;
  const sunEl = daylight ? Math.sin(Math.PI * dayP) : 0;
  const moonP = (((hour + 6) % 24) / 12);
  const moonEl = !daylight ? Math.sin(Math.PI * Math.min(1, Math.max(0, moonP))) : 0;
  const twilight = daylight
    ? Math.max(0, Math.min(1, 1 - sunEl * 2.4))
    : Math.max(0, Math.min(1, 1 - Math.min(Math.abs(hour - 6), Math.abs(hour - 18)) / 1.6));
  return {
    hour,
    daylight,
    dayP: Math.max(0, Math.min(1, daylight ? dayP : 0)),
    sunEl,
    moonP: Math.max(0, Math.min(1, moonP)),
    moonEl,
    twilight,
    phaseKey: Math.round(hour * 4),
  };
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// P4I art: preload the owner-approved painted house sprite (assets/art/house.png, the one raster exception).
// When it arrives the master cache is bumped (houseArtVer) so every canvas repaints with the picture
// instead of the procedural fallback house in camIso.js.
let houseArtVer = 0;
const houseArtImg = typeof Image !== 'undefined' ? new Image() : null;
if (houseArtImg) {
  houseArtImg.onload = () => { setHouseSprite(houseArtImg); houseArtVer += 1; };
  houseArtImg.src = './assets/art/house.png';
}

/**
 * S73: wind seen by the CAM-01 housing — the exact windGain the audio wind bed uses (S15f/S68),
 * computed from the same read-only state (0 on a calm day → camMotion stays untouched).
 */
export function camWind(state) {
  const clockMin = state && Number.isFinite(Number(state.clockMin)) ? Number(state.clockMin) : 360;
  const weather = state && state.weather ? String(state.weather.current || 'SUNNY') : 'SUNNY';
  const active = state && state.crisis && state.crisis.active ? state.crisis.active : null;
  let rainLevel = 1;
  try {
    rainLevel = state ? rainLevelAt(state, clockMin) : 1;
  } catch {
    rainLevel = 1;
  }
  const p = mixProfile({
    clockMin,
    weather,
    crisis: !!active,
    crisisId: active ? active.id : null,
    reduceMotion: !!(state && state.settings && state.settings.reduceMotion),
    rainLevel,
    season: seasonForDay(dayOf(clockMin)).id,
  });
  return Number(p && p.windGain) || 0;
}

/**
 * S73: camera OSD timestamp — game day + clock HH:MM and real ticking seconds (frozen under
 * reduce motion because the caller passes a fixed tSec). Pure and deterministic.
 */
export function camOsd(clockMin, tSec) {
  const c = Number(clockMin) || 0;
  const day = dayOf(c);
  const hhmm = fmtHM(c);
  const sec = ((Math.floor(Number(tSec) || 0) % 60) + 60) % 60;
  const ss = String(sec).padStart(2, '0');
  return { day, hhmm, ss: sec, text: `D${String(day).padStart(2, '0')} ${hhmm}:${ss}` };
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

/** Blend two CSS colours (hex/rgb) → rgb() string. */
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

/** Palette for the camera mode + real sky phase (all values from tokens). */
function camPalette(T, effMode, sky) {
  if (effMode === 'NV') {
    // S46: depth-tinted NV — pale IR haze in the distance, deep green foreground (near/far separation).
    const line = T.nightLine;
    const haze = mixColor(T.nightGroundTop, line, 0.46);
    return {
      skyTop: mixColor(T.nightSkyTop, T.nightDark, 0.35), skyMid: T.nightSkyMid, skyBottom: mixColor(T.nightSkyBottom, haze, 0.24),
      groundTop: mixColor(T.nightGroundTop, haze, 0.26), groundBottom: mixColor(T.nightGroundBottom, T.nightDark, 0.35),
      mtnFar: mixColor(T.nightSkyBottom, haze, 0.66),
      mtnNear: mixColor(T.nightDark, T.nightGroundTop, 0.56),
      fog: haze, cloud: mixColor(T.nightSkyMid, line, 0.22),
      sun: T.nightHot, star: T.nightHot,
      dark: T.nightDark, stroke: line, window: T.nightHot, fence: mixColor(line, T.nightGroundTop, 0.3),
      glow: line, target: T.nightHot, box: line,
      hudBg: T.nightHudBg, hudText: T.nightHudText, rain: T.nightRain,
      greenhouse: mixColor(T.nightDark, T.nightGroundTop, 0.74), greenhouseGlow: T.nightHot,
      bed: mixColor(T.nightGroundBottom, T.nightGroundTop, 0.74), bedRow: line,
      tank: mixColor(T.nightDark, T.nightGroundTop, 0.52), water: mixColor(T.water, T.nightGroundTop, 0.55),
      shadow: T.nightDark, shaft: mixColor(line, T.nightHot, 0.25), hot: T.nightHot, cold: T.nightSkyTop,
      wet: mixColor(T.nightSkyBottom, T.nightGroundTop, 0.42),
      puddle: mixColor(T.nightSkyBottom, line, 0.42),
      puddleHi: mixColor(line, T.nightHot, 0.62),
    };
  }
  if (effMode === 'THERMAL') {
    return {
      skyTop: T.thermalBg, skyMid: mixColor(T.thermalBg, T.thermalCool, 0.35), skyBottom: mixColor(T.thermalBg, T.thermalCool, 0.6),
      groundTop: mixColor(T.thermalBg, T.thermalCool, 0.45), groundBottom: T.thermalBg,
      mtnFar: mixColor(T.thermalBg, T.thermalCool, 0.32), mtnNear: mixColor(T.thermalBg, T.thermalCool, 0.18),
      fog: T.thermalCool, cloud: mixColor(T.thermalBg, T.thermalCool, 0.22),
      sun: T.thermalHot, star: T.thermalCool,
      dark: T.thermalBg, stroke: T.thermalCool, window: T.thermalHot, fence: T.thermalCool,
      glow: T.thermalWarm, target: T.thermalHot, box: T.thermalHot,
      hudBg: T.thermalBg, hudText: T.thermalHot, rain: mixColor(T.thermalCool, T.thermalHot, 0.15),
      greenhouse: mixColor(T.thermalBg, T.thermalWarm, 0.8), greenhouseGlow: T.thermalHot,
      bed: mixColor(T.thermalBg, T.thermalWarm, 0.32), bedRow: T.thermalWarm,
      tank: mixColor(T.thermalBg, T.thermalCool, 0.55), water: T.thermalCold,
      shadow: T.thermalBg, shaft: T.thermalWarm, hot: T.thermalHot, cold: T.thermalCold,
      wet: mixColor(T.thermalBg, T.thermalCool, 0.55),
      puddle: mixColor(T.thermalBg, T.thermalCold, 0.72),
      puddleHi: T.thermalHot,
    };
  }
  // DAY (natural colours; sky follows the real clock: dawn tokens → day → dusk tokens)
  if (sky.daylight) {
    const tw = sky.twilight;
    const evening = sky.dayP > 0.5;
    const wTop = evening ? T.duskSkyTop : T.dawnSkyTop;
    const wMid = evening ? T.duskSkyMid : T.dawnSkyMid;
    const wBot = evening ? T.duskSkyBottom : T.dawnSkyBottom;
    const warm = mixColor(T.sun, wBot, tw * 0.72); // sun turns gold/amber near the horizon
    return {
      skyTop: mixColor(T.daySkyTop, wTop, tw * 0.68),
      skyMid: mixColor(T.daySkyMid, wMid, tw * 0.82),
      skyBottom: mixColor(T.daySkyBottom, wBot, tw * 0.94),
      groundTop: mixColor(T.dayGroundTop, wBot, tw * 0.16),
      groundBottom: mixColor(T.dayGroundBottom, wTop, tw * 0.1),
      mtnFar: mixColor(mixColor(T.mtnFar, T.fog, 0.35), wBot, tw * 0.42),
      mtnNear: mixColor(mixColor(T.mtnNear, T.mtnFar, 0.2), wTop, tw * 0.34),
      fog: mixColor(T.fog, wBot, tw * 0.55), cloud: mixColor(T.cloud, wBot, tw * 0.62),
      sun: warm, star: T.star, dark: T.dayDark, stroke: T.dayStroke,
      window: T.dayWindow, fence: T.dayFence, glow: mixColor(T.dayGlow, wBot, tw * 0.5), target: T.dayTarget,
      box: T.dayBox, hudBg: T.dayHudBg, hudText: T.dayHudText, rain: T.dayRain,
      greenhouse: mixColor(T.greenhouse, wBot, tw * 0.2), greenhouseGlow: T.greenhouseGlow,
      bed: mixColor(T.bed, wBot, tw * 0.14), bedRow: mixColor(T.bedRow, wTop, tw * 0.18),
      tank: mixColor(T.tank, wBot, tw * 0.28), water: mixColor(T.water, wBot, tw * 0.3),
      shadow: mixColor(T.shadow, wTop, tw * 0.35), shaft: mixColor(T.shaft, wBot, tw * 0.7), hot: T.amber, cold: T.cold,
      wet: mixColor(T.dayStroke, T.daySkyTop, 0.35),
      puddle: mixColor(T.daySkyBottom, T.dayRain, 0.35),
      puddleHi: mixColor(warm, T.dayRain, 0.35),
    };
  }
  const tw = sky.twilight;
  return {
    skyTop: mixColor(T.darkSkyTop, T.duskSkyTop, tw * 0.55),
    skyMid: mixColor(T.darkSkyMid, T.duskSkyMid, tw * 0.55),
    skyBottom: mixColor(T.darkSkyBottom, T.duskSkyBottom, tw * 0.5),
    groundTop: T.darkGroundTop, groundBottom: T.darkGroundBottom,
    mtnFar: mixColor(T.darkSkyBottom, T.mtnFar, 0.32), mtnNear: mixColor(T.darkSkyBottom, T.mtnNear, 0.34),
    fog: mixColor(T.fog, T.darkSkyBottom, 0.55), cloud: mixColor(T.cloud, T.darkSkyMid, 0.72),
    sun: T.star, star: T.star, dark: T.darkGroundBottom, stroke: T.darkLine,
    window: T.dayWindow, fence: T.darkLine, glow: T.star, target: T.dayTarget, box: T.darkLine,
    hudBg: T.nightHudBg, hudText: T.nightHudText, rain: T.dayRain,
    greenhouse: mixColor(T.darkGroundTop, T.mtnNear, 0.5), greenhouseGlow: T.greenhouseGlow,
    bed: mixColor(T.darkGroundBottom, T.darkGroundTop, 0.7), bedRow: T.darkGroundBottom,
    tank: mixColor(T.darkGroundTop, T.darkLine, 0.4), water: mixColor(T.water, T.darkSkyBottom, 0.55),
    shadow: T.darkGroundBottom, shaft: T.star, hot: T.nightHot, cold: T.cold,
    wet: mixColor(T.darkGroundBottom, T.darkSkyBottom, 0.5),
    puddle: mixColor(T.darkSkyBottom, T.star, 0.32),
    puddleHi: mixColor(T.star, T.dayRain, 0.4),
  };
}

const CAM_CACHE = new WeakMap();

/** Offscreen cache for the static layers (sky, stars, mountains, ground, beds, buildings, fence). */
function getCamStatic(canvas, w, h, key, paint, scale = 1) {
  const e = CAM_CACHE.get(canvas);
  // P4C: a zoomed camera (scale > 1) paints its static cache at a higher resolution, so the crop
  // stays sharp when blitted through the view zoom (capped so large canvases never blow memory).
  const cap = Math.max(1, Math.floor(4096 / Math.max(1, canvas.width)));
  const k = Math.max(1, Math.min(3, cap, Math.round(Number(scale) || 1)));
  const ow = canvas.width * k;
  const oh = canvas.height * k;
  if (e && e.key === key && e.off.width === ow && e.off.height === oh) {
    return e.off;
  }
  const off = document.createElement('canvas');
  off.width = ow;
  off.height = oh;
  const c = off.getContext('2d');
  const dpr = (canvas.width / w) * k;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  paint(c);
  CAM_CACHE.set(canvas, { key, off });
  return off;
}

const CAM_MASTER = new WeakMap();

/** Deterministic wet-road puddle layout on the isometric loop road (shared by static wet paint + live ripples). */
function camPuddles(w, h) {
  const { sc, ox, oy } = isoCover(w, h);
  return ISO_PUDDLES.map(([dx, dy, drx, dry], i) => ({
    px: ox + dx * sc, py: oy + dy * sc, rx: drx * sc, ry: dry * sc, z: i % 3 === 0 ? 0.7 : 0.4,
  }));
}

/** Rain puddles + wet sheen drawn over the cached static scene (mode-aware colours). */
function paintIsoWet(c, w, h, eff, night) {
  const strength = eff === 'NV' || eff === 'THERMAL' ? 1 : night ? 0.72 : 1;
  c.save();
  // damp cool sheen across the whole frame (screen → lifts rainy luminance)
  c.globalCompositeOperation = 'screen';
  const sg = c.createLinearGradient(0, 0, 0, h);
  sg.addColorStop(0, `rgba(172,198,226,${0.16 * strength})`);
  sg.addColorStop(1, `rgba(140,170,204,${0.1 * strength})`);
  c.fillStyle = sg;
  c.fillRect(0, 0, w, h);
  // puddles along the loop road
  for (const pd of camPuddles(w, h)) {
    const { px, py, rx, ry } = pd;
    if (px + rx < -8 || px - rx > w + 8 || py + ry < -8 || py - ry > h + 8) continue;
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = strength;
    c.fillStyle = eff === 'NV' ? 'rgba(26,66,38,0.55)' : eff === 'THERMAL' ? 'rgba(10,20,40,0.5)' : 'rgba(72,62,46,0.42)';
    c.beginPath();
    c.ellipse(px + 1.5, py + 2, rx * 1.12, ry * 1.25, 0, 0, Math.PI * 2);
    c.fill();
    const wg = c.createLinearGradient(px, py - ry, px, py + ry);
    if (eff === 'NV') {
      wg.addColorStop(0, 'rgba(214,255,224,0.92)');
      wg.addColorStop(1, 'rgba(112,192,132,0.74)');
    } else if (eff === 'THERMAL') {
      wg.addColorStop(0, 'rgba(255,224,158,0.86)');
      wg.addColorStop(1, 'rgba(146,96,126,0.72)');
    } else {
      wg.addColorStop(0, 'rgba(218,238,252,0.95)');
      wg.addColorStop(0.55, 'rgba(154,194,224,0.88)');
      wg.addColorStop(1, 'rgba(96,136,168,0.82)');
    }
    c.fillStyle = wg;
    c.beginPath();
    c.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
    // sky glint
    c.fillStyle = eff === 'NV' ? 'rgba(242,255,248,0.86)' : eff === 'THERMAL' ? 'rgba(255,240,200,0.82)' : 'rgba(255,255,255,0.84)';
    c.beginPath();
    c.ellipse(px - rx * 0.28, py - ry * 0.3, rx * 0.44, ry * 0.3, -0.06, 0, Math.PI * 2);
    c.fill();
    // thin reflective rim
    c.globalAlpha = strength * 0.72;
    c.strokeStyle = eff === 'NV' ? 'rgba(190,242,202,0.6)' : eff === 'THERMAL' ? 'rgba(255,214,170,0.55)' : 'rgba(228,244,255,0.68)';
    c.lineWidth = Math.max(1, 1.2);
    c.beginPath();
    c.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    c.stroke();
  }
  c.restore();
}

/**
 * Static CAM-01 scene: isometric homestead master paint (src/ui/camIso.js) graded per camera mode,
 * real clock (day / dawn / dusk / night) and real weather (wet puddles, fog).
 * P4G: this isometric homestead (with the farmhouse) is the base of EVERY camera, not only CAM-01 —
 * each camera is a focus point + zoom into this one 3D model (src/cameras.js). The perspective camScene.js
 * backdrop (P3R) is no longer imported.
 */
function paintCamStatic(c, w, h, P, sky, opt) {
  const eff = opt.effMode || 'DAY';
  const day = !!sky.daylight;
  const night = !day;
  const tw = day ? Math.max(0, Math.min(1, Number(sky.twilight) || 0)) : 0;
  const wet = !!opt.wet;
  // master (neutral daylight isometric homestead): painted once per canvas size, shared by every grade
  const canvas = opt.canvas;
  let master = canvas ? CAM_MASTER.get(canvas) : null;
  const pw = c.canvas.width, ph = c.canvas.height;
  if (!master || master.pw !== pw || master.ph !== ph || master.hv !== houseArtVer) {
    const mcv = document.createElement('canvas');
    mcv.width = pw;
    mcv.height = ph;
    const mc = mcv.getContext('2d');
    const dpr = w ? pw / w : 1;
    mc.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintIsoHomestead(mc, w, h);
    master = { pw, ph, hv: houseArtVer, cv: mcv };
    if (canvas) CAM_MASTER.set(canvas, master);
  }
  c.drawImage(master.cv, 0, 0, w, h);

  let lights = 0;
  c.save();
  if (eff === 'NV') {
    // night vision: green monochrome from master luminance + pale far haze → deep green foreground
    c.globalCompositeOperation = 'color';
    c.fillStyle = '#2aa842';
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'multiply';
    const ng = c.createLinearGradient(0, 0, 0, h);
    ng.addColorStop(0, 'rgba(120,188,124,1)');
    ng.addColorStop(0.46, 'rgba(62,142,78,1)');
    ng.addColorStop(1, 'rgba(14,48,24,1)');
    c.fillStyle = ng;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'screen';
    const hz = c.createLinearGradient(0, h * 0.14, 0, h * 0.62);
    hz.addColorStop(0, 'rgba(168,232,176,0.36)');
    hz.addColorStop(0.55, 'rgba(128,206,146,0.2)');
    hz.addColorStop(1, 'rgba(128,206,146,0)');
    c.fillStyle = hz;
    c.fillRect(0, 0, w, h);
  } else if (eff === 'THERMAL') {
    // thermal: desaturate luminance → cool/warm vertical map + hot building cores
    c.globalCompositeOperation = 'saturation';
    c.fillStyle = '#808080';
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'color';
    const tg = c.createLinearGradient(0, 0, 0, h);
    tg.addColorStop(0, '#1d4068');
    tg.addColorStop(0.42, '#46326e');
    tg.addColorStop(0.74, '#a84c2e');
    tg.addColorStop(1, '#e2b244');
    c.fillStyle = tg;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = 'rgba(128,100,124,0.9)';
    c.fillRect(0, 0, w, h);
    lights = 0.55;
  } else if (night) {
    // natural night: navy multiply + cool moonlight screen + warm window/lamp glows
    c.globalCompositeOperation = 'multiply';
    const ng = c.createLinearGradient(0, 0, 0, h);
    ng.addColorStop(0, '#4a5a84');
    ng.addColorStop(0.55, '#34406a');
    ng.addColorStop(1, '#222b48');
    c.fillStyle = ng;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'screen';
    const mg = c.createLinearGradient(0, 0, 0, h * 0.72);
    mg.addColorStop(0, 'rgba(108,140,204,0.3)');
    mg.addColorStop(1, 'rgba(20,30,60,0)');
    c.fillStyle = mg;
    c.fillRect(0, 0, w, h);
    lights = 1;
  } else if (tw > 0.02) {
    // DAY / PATROL dawn/dusk: evening = deep amber-orange glow; dawn = rosy-gold sunrise
    const evening = sky.dayP > 0.5;
    const a = Math.min(1, tw);
    c.globalCompositeOperation = 'soft-light';
    c.fillStyle = evening ? `rgba(255,126,44,${0.6 * a})` : `rgba(255,158,96,${0.56 * a})`;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = evening ? `rgba(255,214,170,${0.42 * a})` : `rgba(255,226,196,${0.4 * a})`;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'screen';
    const sx = w * (0.1 + 0.8 * sky.dayP);
    const wg = c.createRadialGradient(sx, h * 0.1, 10, sx, h * 0.1, w * 0.55);
    wg.addColorStop(0, evening ? `rgba(255,176,80,${0.4 * a})` : `rgba(255,206,150,${0.38 * a})`);
    wg.addColorStop(0.5, evening ? `rgba(255,150,70,${0.14 * a})` : `rgba(255,190,140,${0.12 * a})`);
    wg.addColorStop(1, 'rgba(255,160,80,0)');
    c.fillStyle = wg;
    c.fillRect(0, 0, w, h);
  } else {
    // clear noon: gentle sun-warm wash, keep natural greens
    c.globalCompositeOperation = 'soft-light';
    c.fillStyle = 'rgba(255,240,196,0.10)';
    c.fillRect(0, 0, w, h);
  }
  c.restore();
  if (lights > 0) paintIsoLights(c, w, h, lights);
  if (opt.foggy) {
    c.save();
    if (eff === 'THERMAL') c.globalCompositeOperation = 'screen';
    c.fillStyle = withA(P.fog, Math.min(0.3, 0.14 + (wet ? 0.08 : 0)));
    c.fillRect(0, 0, w, h);
    const fgd = c.createLinearGradient(0, 0, 0, h);
    fgd.addColorStop(0, withA(P.fog, 0.2));
    fgd.addColorStop(0.5, withA(P.fog, 0.06));
    fgd.addColorStop(1, withA(P.fog, 0));
    c.fillStyle = fgd;
    c.fillRect(0, 0, w, h);
    c.restore();
  }
  if (wet) paintIsoWet(c, w, h, eff, night);
}

/**
 * Procedural perimeter camera (CAM-01) bound to live game state:
 * real clock (sky phase, sun/moon, shadows), real weather (clouds, fog, rain, lightning),
 * CAMERAS relay + inverter blackout, vision status, livestock + operator, crisis overlays,
 * and the selected camera mode (AUTO / DAY / NV / THERMAL).
 * Colours come from the Canvas Theme Bridge (T = CSS tokens, optionally passed in by warRoom.js).
 */
// ── S15b: varied storm lightning (pure, deterministic, paint-only) ──────────
// A 2.6 s cycle walks through four strike styles so storms don't repeat one flicker:
//   0 fork    — jagged bolt + bright flash (classic cloud-to-ground)
//   1 sheet   — broad soft flash across the sky, no bolt
//   2 double  — two quick pulses with a faint fork
//   3 distant — faint low flash moving along the horizon band
// Returns { kind, alpha, bolt, x, cycle } while a flash is visible, or null between strikes.
export const LIGHTNING_KINDS = ['fork', 'sheet', 'double', 'distant'];
export function camLightning(t) {
  const time = Number(t) || 0;
  const period = 2.6;
  const cycle = Math.floor(time / period);
  const ph = time - cycle * period;
  const kind = LIGHTNING_KINDS[((cycle % 4) + 4) % 4];
  const seed = Math.sin(cycle * 12.9898 + 7.13) * 43758.5453;
  const x = 0.18 + (seed - Math.floor(seed)) * 0.64;
  let alpha = 0;
  let bolt = false;
  if (kind === 'fork') {
    if (ph >= 0.05 && ph < 0.42) { alpha = ph < 0.13 ? 0.22 : ph < 0.21 ? 0.09 : 0.17; bolt = true; }
  } else if (kind === 'sheet') {
    if (ph >= 0.0 && ph < 0.55) {
      const u = ph / 0.55;
      alpha = 0.15 * Math.pow(Math.sin(Math.PI * u), 0.7);
    }
  } else if (kind === 'double') {
    if (ph >= 0.1 && ph < 0.2) { alpha = 0.2; bolt = ph < 0.15; }
    else if (ph >= 0.3 && ph < 0.45) { alpha = 0.13; bolt = false; }
  } else if (ph >= 0.15 && ph < 0.6) {
    alpha = 0.075 * Math.sin(Math.PI * ((ph - 0.15) / 0.45));
    bolt = false;
  }
  if (alpha <= 0.001) return null;
  return { kind, alpha, bolt, x, cycle };
}

// ── S15c: CAM-01 event figures, floodlights and night eggs (all paint-only) ──

/**
 * P3: person on the feed — delegated to the articulated rig in camActors.js.
 * Keeps the legacy paintFigure(ctx, x, y, hgt, o) signature and the S73 IR-hotspot block here
 * (a caller may pass a precomputed `pose`; otherwise a neutral/gait pose is built from o).
 */
function paintFigure(ctx, x, y, hgt, o = {}) {
  const { color, shadow, rim = null, alpha = 1, mode = 'DAY', P, T, look = null, pose = null } = o;
  const hh = hgt * (o.crouch ? 0.72 : 1);
  const ps =
    pose ||
    actorPose({
      style: o.style || (o.crouch ? 'intruder' : 'passerby'),
      x, y, hgt,
      facing: o.facing || 1,
      phase: o.phase !== undefined ? o.phase : 0.08,
      t: o.t || 0,
      reduced: !!o.reduced,
      idle: !!o.idle,
      look,
      armMode: o.armMode,
    });
  // S73: IR illuminator hotspot — the retro-reflective body core catches the camera's own IR lamp
  if (mode === 'NV') {
    const hx = ps.anchors.core.x;
    const hy = ps.anchors.core.y;
    const g = ctx.createRadialGradient(hx, hy, 1, hx, hy, hh * 1.15);
    g.addColorStop(0, withA(T.flash, 0.4));
    g.addColorStop(0.35, withA(T.flash, 0.16));
    g.addColorStop(1, withA(T.flash, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(hx, hy, hh * 1.15, 0, Math.PI * 2);
    ctx.fill();
  }
  paintActor(ctx, ps, { color, shadow, rim, alpha, mode, P, T, look, noIr: true });
  return ps;
}

/** Floodlight cones + ground pools from the real LIGHTS relay (left mast + guard-shed lamp). */
function paintFloodlights(ctx, w, h, horizon, span, P, T, t, effMode, sky, lightsOn) {
  if (!lightsOn) return;
  const night = !sky.daylight;
  // P3R: the 3D backdrop is much darker at night than the old iso grade, so the masts burn hotter at night.
  const strength = night ? 1.85 : 0.32;
  const color = effMode === 'THERMAL' ? T.thermalWarm : effMode === 'NV' ? P.glow : T.flash;
  const lampX = w * 0.06;
  const baseY = horizon + span * 0.33;
  const topY = baseY - h * 0.19;
  const shedX = w * 0.81;
  const shedW = w * 0.15;
  const shedY = horizon + span * 0.19;
  const shedH = h * 0.18;
  const cones = [
    { sx: lampX, sy: topY, tx: w * 0.23, ty: horizon + span * 0.8, spread: w * 0.15, a: 0.2 },
    { sx: shedX + shedW * 0.42, sy: shedY + shedH * 0.3, tx: w * 0.56, ty: horizon + span * 0.66, spread: w * 0.13, a: 0.17 },
  ];
  ctx.save();
  // mast + bulbs
  ctx.strokeStyle = withA(color, 0.5 * strength + 0.15);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(lampX, baseY);
  ctx.lineTo(lampX, topY);
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  for (const c of cones) {
    const dx = c.tx - c.sx;
    const dy = c.ty - c.sy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const g = ctx.createLinearGradient(c.sx, c.sy, c.tx, c.ty);
    g.addColorStop(0, withA(color, 0.26 * c.a * 5 * strength));
    g.addColorStop(0.5, withA(color, 0.11 * c.a * 5 * strength));
    g.addColorStop(1, withA(color, 0.02 * strength));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(c.sx, c.sy);
    ctx.lineTo(c.tx + nx * c.spread, c.ty + ny * c.spread);
    ctx.lineTo(c.tx - nx * c.spread, c.ty - ny * c.spread);
    ctx.closePath();
    ctx.fill();
    // pool of light on the ground
    const pg = ctx.createRadialGradient(c.tx, c.ty, 1, c.tx, c.ty, c.spread * 1.2);
    pg.addColorStop(0, withA(color, 0.2 * strength));
    pg.addColorStop(1, withA(color, 0));
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(c.tx, c.ty, c.spread * 1.2, c.spread * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    // bulb halo
    const hg = ctx.createRadialGradient(c.sx, c.sy, 1, c.sx, c.sy, h * 0.06);
    hg.addColorStop(0, withA(color, 0.85 * strength));
    hg.addColorStop(1, withA(color, 0));
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(c.sx, c.sy, h * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** S16a: retro-reflective eye-shine — NV sees every pair of eyes; floodlit DAY gets a faint glint. */
function paintEyeShine(ctx, x, y, hgt, crouch, P, T, effMode, rim, rm, t, headAnchor = null) {
  if (effMode === 'THERMAL') return;
  const hh = hgt * (crouch ? 0.72 : 1);
  const headX = headAnchor && Number.isFinite(headAnchor.x) ? headAnchor.x : x + (crouch ? hh * 0.06 : 0);
  const headY = headAnchor && Number.isFinite(headAnchor.y)
    ? headAnchor.y
    : y - hh * (crouch ? 0.32 : 0.44) - hh * (crouch ? 0.34 : 0.36) - hh * 0.1;
  ctx.save();
  if (effMode === 'NV') {
    const a = rm ? 0.95 : 0.78 + 0.22 * Math.abs(Math.sin(t * 2.3 + x * 0.05));
    const g = ctx.createRadialGradient(headX, headY, 0.5, headX, headY, hh * 0.3);
    g.addColorStop(0, withA(T.flash, 0.5 * a));
    g.addColorStop(1, withA(T.flash, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(headX, headY, hh * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = withA(T.flash, a);
    const r = Math.max(1.1, hh * 0.045);
    ctx.beginPath();
    ctx.arc(headX - hh * 0.055, headY - hh * 0.02, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(headX + hh * 0.055, headY - hh * 0.02, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (rim) {
    ctx.fillStyle = withA(T.flash, 0.55);
    const r = Math.max(0.8, hh * 0.03);
    ctx.beginPath();
    ctx.arc(headX - hh * 0.04, headY - hh * 0.015, r, 0, Math.PI * 2);
    ctx.arc(headX + hh * 0.04, headY - hh * 0.015, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** S16a: PATROL — the camera carries its own moving searchlight; the beam leans against the sweep. */
function paintPatrolBeam(ctx, w, h, horizon, span, motion, night, T) {
  const strength = night ? 0.2 : 0.07;
  const tx = w * (0.5 - motion.panX * 2.6);
  const ty = horizon + span * 0.62;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(w * 0.5, -h * 0.08, tx, ty);
  g.addColorStop(0, withA(T.flash, strength * 1.4));
  g.addColorStop(0.55, withA(T.flash, strength * 0.55));
  g.addColorStop(1, withA(T.flash, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(w * 0.48, -h * 0.08);
  ctx.lineTo(tx + w * 0.17, ty + h * 0.12);
  ctx.lineTo(tx - w * 0.17, ty + h * 0.12);
  ctx.lineTo(w * 0.52, -h * 0.08);
  ctx.closePath();
  ctx.fill();
  const pg = ctx.createRadialGradient(tx, ty, 1, tx, ty, w * 0.19);
  pg.addColorStop(0, withA(T.flash, strength * 0.9));
  pg.addColorStop(1, withA(T.flash, 0));
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.ellipse(tx, ty, w * 0.19, h * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** S16a: archive playback chrome — drawn live over the replayed clip (the game ships no video files). */
function paintPlaybackOverlay(ctx, w, h, clip, progress, T) {
  const p = clamp01(progress);
  const barH = Math.max(20, Math.min(28, h * 0.07));
  const y0 = h - barH;
  ctx.save();
  ctx.fillStyle = withA(T.thermalBg, 0.8);
  ctx.fillRect(0, y0, w, barH);
  // archive tint + rolling scan band, so playback reads differently from the live feed
  ctx.fillStyle = withA(T.flash, 0.05);
  ctx.fillRect(0, 0, w, y0);
  const bx = (p * 1.4 * w) % w;
  ctx.fillStyle = withA(T.flash, 0.045);
  ctx.fillRect(bx, 0, Math.max(10, w * 0.03), y0);
  ctx.fillStyle = withA(T.flash, 0.2);
  ctx.fillRect(10, y0 + barH / 2 - 2, w - 20, 4);
  ctx.fillStyle = T.flash;
  ctx.fillRect(10, y0 + barH / 2 - 2, Math.max(2, (w - 20) * p), 4);
  ctx.beginPath();
  ctx.arc(10 + (w - 20) * p, y0 + barH / 2, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** S16c: visitor silhouette details (hat / carried item) so each recurring persona reads differently. */
function paintVisitorLook(ctx, x, y, hh, look, body, P, T, effMode, rim) {
  const hat = (look && look.hat) || 'none';
  const item = (look && look.item) || 'none';
  const hipY = y - hh * 0.44;
  const torsoH = hh * 0.36;
  const headY = hipY - torsoH - hh * 0.1;
  const r = hh * 0.15;
  const solid = effMode === 'THERMAL' ? body : withA(rim || body, 0.95);
  const edge = withA(effMode === 'NV' || effMode === 'THERMAL' ? P.hot : rim || P.glow, 0.75);
  ctx.save();
  ctx.fillStyle = solid;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  if (hat === 'scarf') {
    ctx.fillRect(x - r * 1.12, headY - r * 0.42, r * 2.24, r * 0.5);
    ctx.beginPath();
    ctx.moveTo(x - r * 1.05, headY - r * 0.2);
    ctx.lineTo(x - r * 2.1, headY + r * 0.5);
    ctx.lineTo(x - r * 1.65, headY + r * 0.72);
    ctx.lineTo(x - r * 0.95, headY + r * 0.1);
    ctx.closePath();
    ctx.fill();
  } else if (hat === 'cap') {
    ctx.beginPath();
    ctx.arc(x, headY - r * 0.12, r * 1.05, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(x, headY - r * 0.3, r * 1.9, r * 0.24);
  } else if (hat === 'brim') {
    ctx.beginPath();
    ctx.ellipse(x, headY - r * 0.28, r * 1.75, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x - r * 0.82, headY - r * 1.16, r * 1.64, r * 0.95, r * 0.3) : ctx.rect(x - r * 0.82, headY - r * 1.16, r * 1.64, r * 0.95);
    ctx.fill();
  } else if (hat === 'hood') {
    ctx.beginPath();
    ctx.arc(x, headY - r * 0.05, r * 1.32, Math.PI * 0.92, Math.PI * 0.08, false);
    ctx.lineTo(x + r * 1.25, headY + r * 0.9);
    ctx.lineTo(x - r * 1.25, headY + r * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  if (item === 'basket') {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x - hh * 0.42, hipY - hh * 0.24, hh * 0.22, hh * 0.15, 2) : ctx.rect(x - hh * 0.42, hipY - hh * 0.24, hh * 0.22, hh * 0.15);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - hh * 0.31, hipY - hh * 0.24, hh * 0.085, Math.PI, 0);
    ctx.stroke();
  } else if (item === 'pack') {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x - hh * 0.31, hipY - torsoH * 0.95, hh * 0.17, torsoH * 0.72, 2) : ctx.rect(x - hh * 0.31, hipY - torsoH * 0.95, hh * 0.17, torsoH * 0.72);
    ctx.fill();
  } else if (item === 'toolroll') {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x - hh * 0.2, hipY - torsoH * 0.42, hh * 0.4, hh * 0.11, 2) : ctx.rect(x - hh * 0.2, hipY - torsoH * 0.42, hh * 0.4, hh * 0.11);
    ctx.fill();
    ctx.fillStyle = edge;
    ctx.fillRect(x - hh * 0.08, hipY - torsoH * 0.42, 1.2, hh * 0.11);
    ctx.fillRect(x + hh * 0.06, hipY - torsoH * 0.42, 1.2, hh * 0.11);
  } else if (item === 'sack') {
    ctx.beginPath();
    ctx.ellipse(x + hh * 0.3, hipY - hh * 0.14, hh * 0.12, hh * 0.15, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + hh * 0.26, hipY - hh * 0.28);
    ctx.lineTo(x + hh * 0.22, hipY - hh * 0.38);
    ctx.lineTo(x + hh * 0.36, hipY - hh * 0.36);
    ctx.closePath();
    ctx.fill();
  } else if (item === 'forage') {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      ctx.moveTo(x + hh * 0.22, hipY - hh * 0.2);
      ctx.lineTo(x + hh * (0.16 + i * 0.07), hipY - hh * (0.42 + (i % 2) * 0.07));
    }
    ctx.stroke();
  } else if (item === 'crate') {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x - hh * 0.3, hipY - hh * 0.34, hh * 0.6, hh * 0.3, 2) : ctx.rect(x - hh * 0.3, hipY - hh * 0.34, hh * 0.6, hh * 0.3);
    ctx.fill();
    ctx.strokeStyle = withA(P.dark, 0.55);
    ctx.beginPath();
    ctx.moveTo(x - hh * 0.3, hipY - hh * 0.19);
    ctx.lineTo(x + hh * 0.3, hipY - hh * 0.19);
    ctx.stroke();
  }
  ctx.restore();
}

/** S16c: draw the behavioural clue the visitor shows at `clue.at` inside the arrival clip (feed / help / scout). */
function paintVisitorClue(ctx, clue, p, x, y, hh, P, T, effMode, rim, body, rm, mo, pose = null) {
  const a = clamp01((p - clue.at) / 0.06);
  if (a <= 0) return;
  const glow = withA(effMode === 'NV' || effMode === 'THERMAL' ? P.hot : rim || P.glow, 0.85 * a);
  const warm = withA(T.amber || T.flash, 0.9 * a);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.lineCap = 'round';
  // P3: clue overlays anchor to the rig's head / shoulder / hand instead of the old stick-figure geometry.
  const anc = pose && pose.anchors ? pose.anchors : null;
  const hd = anc && anc.head ? anc.head : { x, y: y - hh * 0.915, r: hh * 0.095 };
  const fwd = pose && pose.facing ? pose.facing : -1;
  const headY = hd.y;
  // pop ring so a newly revealed clue catches the eye
  const since = clamp01((p - clue.at) / 0.12);
  if (since < 1) {
    ctx.strokeStyle = withA(T.amber || T.flash, (1 - since) * 0.9);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(hd.x, hd.y - hd.r * 1.7, hh * (0.14 + since * 0.35), 0, Math.PI * 2);
    ctx.stroke();
  }
  if (clue.id === 'feed') {
    // feed scattered from the outstretched hand in little warm arcs + a feed bowl on the ground
    const hx = anc ? anc.handNear.x : x + fwd * hh * 0.26;
    const hy = anc ? anc.handNear.y : y - hh * 0.56;
    ctx.fillStyle = warm;
    for (let k = 0; k < 7; k++) {
      const q = (rm ? 0.5 : (mo * 0.9 + k * 0.143) % 1 + k * 0.08) % 1;
      const gx = hx + fwd * hh * (0.08 + q * 0.72) + (k - 3) * fwd * hh * 0.035;
      const gy = hy + (y - hy) * q * q + q * hh * 0.08;
      ctx.beginPath();
      ctx.arc(gx, gy, Math.max(1.3, hh * 0.032), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = glow;
    ctx.lineWidth = Math.max(1.2, hh * 0.03);
    ctx.beginPath();
    ctx.arc(x + fwd * hh * 0.58, y - hh * 0.02, hh * 0.15, Math.PI, 0);
    ctx.stroke();
  } else if (clue.id === 'help') {
    // arm stretched forward, open palm, pulsing ring (reinforces the rig's 'help' arm)
    const sx = anc ? anc.shoulderNear.x : x + hh * 0.11;
    const sy = anc ? anc.shoulderNear.y : y - hh * 0.62;
    const px = anc ? anc.handNear.x : x + fwd * hh * 0.5;
    const py = anc ? anc.handNear.y : y - hh * 0.72;
    ctx.strokeStyle = withA(effMode === 'NV' || effMode === 'THERMAL' ? P.hot : rim || body, 0.95 * a);
    ctx.lineWidth = Math.max(1.8, hh * 0.055);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(px, py, hh * 0.085, 0, Math.PI * 2);
    ctx.fill();
    const ring = rm ? 0.4 : (mo * 1.6) % 1;
    ctx.strokeStyle = withA(T.amber || T.flash, (1 - ring) * 0.8 * a);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, hh * (0.12 + ring * 0.22), 0, Math.PI * 2);
    ctx.stroke();
  } else if (clue.id === 'scout') {
    // shifty gaze: dashed sightline sweeping toward the gate / camera + an eye glyph beside the head
    const ex = anc && anc.eye ? anc.eye.x : hd.x + fwd * hd.r * 0.36;
    const ey = anc && anc.eye ? anc.eye.y : headY;
    const look = rm ? 0.5 : 0.5 + 0.5 * Math.sin(mo * 2.4);
    const tx = ex + fwd * hh * (0.35 + look * 0.3);
    const ty = y - hh * (0.74 - look * 0.12);
    ctx.strokeStyle = glow;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    const gx = hd.x - fwd * hh * 0.48;
    const gy = headY - hd.r * 0.55;
    ctx.strokeStyle = warm;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(gx, gy, hh * 0.17, hh * 0.095, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(gx + (look - 0.5) * hh * 0.14, gy, hh * 0.052, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw the live camera event figure. Returns true when the THERMAL-only second heat signature
 * was painted (the hidden accomplice behind the intruder), false otherwise.
 * S16c: `vinfo` carries the visitor persona look + clue schedule for visitor events (live or clip).
 * P3: every figure is an articulated actorPose/paintFigure rig (stance-locked gait, IK limbs, anchors).
 */
function paintCamEvent(ctx, ev, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm, vinfo = null, zoom = 1) {
  const night = !sky.daylight;
  const body =
    effMode === 'THERMAL' ? withA(P.hot, 0.96) : effMode === 'NV' ? withA(P.hot, 0.92) : night ? withA(P.star, 0.5) : withA(P.dark, 0.92);
  const shadow = effMode === 'THERMAL' ? withA(P.dark, 0.4) : withA(P.shadow, lightsOn ? 0.5 : 0.34);
  const rim = lightsOn || effMode === 'NV' ? withA(effMode === 'THERMAL' ? P.hot : P.glow, 0.85) : null;
  const p = ev.progress;
  const mo = rm ? 0.4 : t; // reduce motion freezes the limb motion at a neutral pose
  const pt = camEventPoint(ev.kind, p);
  const z = Math.max(0.5, Number(zoom) || 1); // P4F: event figure heights divide by the camera zoom (visible-frame share stays the same)
  let second = false;

  // S16a: THERMAL — heat left behind (footprints fade with age) + a warm handprint on the gate.
  if (effMode === 'THERMAL') {
    if (ev.kind !== 'observer') {
      for (let i = 1; i <= 9; i++) {
        const q = p - (rm ? i * 0.04 : i * 0.032);
        if (q < 0) break;
        const back = camEventPoint(ev.kind, q);
        const fx = back.x * w + (i % 2 ? 1 : -1) * h * 0.008;
        const fy = horizon + back.y * span;
        const a = Math.min(0.8, 0.5 * (1 - i / 10) * (ev.kind === 'intruder' ? 1.15 : 0.8));
        const fg = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, h * 0.018);
        fg.addColorStop(0, withA(T.thermalHot, a));
        fg.addColorStop(1, withA(T.thermalWarm, 0));
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.ellipse(fx, fy, h * 0.014, h * 0.007, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (ev.kind === 'visitor' && p > 0.28) {
      const hx = 0.575 * w;
      const hy = horizon + 0.36 * span - h * 0.05;
      const hg = ctx.createRadialGradient(hx, hy, 0.5, hx, hy, h * 0.03);
      hg.addColorStop(0, withA(T.thermalHot, 0.6));
      hg.addColorStop(1, withA(T.thermalWarm, 0));
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.ellipse(hx, hy, h * 0.022, h * 0.014, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // a second, cooler heat signature trails behind the intruder — only LWIR sees it
    if (ev.kind === 'intruder' && p > 0.14 && p < 0.9) {
      const q = Math.max(0, p - 0.17);
      const back = camEventPoint('intruder', q);
      const sx = back.x * w + w * 0.045;
      const sy = horizon + (back.y - 0.07) * span;
      const pulse = rm ? 0.8 : 0.72 + 0.28 * Math.sin(t * 2.6);
      const secLook = { item: 'pry' };
      const secH = (h * 0.23) / z; // P4F: crouched visual ≈ 17% of the visible frame
      const secPose = actorPose({
        style: 'thermalSecond', x: sx, y: sy, hgt: secH, facing: -1,
        distance: (q * 0.72 * w) / secH, t: mo, reduced: rm, armMode: 'pry', look: secLook,
      });
      paintFigure(ctx, sx, sy, secH, {
        pose: secPose, color: withA(T.thermalWarm, 0.9 * pulse), shadow: withA(P.dark, 0.35), mode: effMode, P, T,
        rim: withA(T.thermalHot, 0.7 * pulse), look: secLook,
      });
      second = true;
    }
  }

  if (ev.kind === 'passerby') {
    const x = pt.x * w;
    const y = horizon + pt.y * span;
    const hgt = (h * 0.18) / z; // P4F: 18% of the visible frame on the 3D road at any camera zoom
    const look = { item: 'bundle' };
    // displacement-locked: phase = travel distance / stride cycle, so the stance foot never skates
    const dist = (p * 1.12 * w) / hgt;
    const pose = actorPose({ style: 'passerby', x, y, hgt, facing: 1, distance: dist, t: mo, reduced: rm, look, armMode: 'swing' });
    paintFigure(ctx, x, y, hgt, { pose, color: body, shadow, rim, mode: effMode, P, T, look });
    paintEyeShine(ctx, x, y, hgt, false, P, T, effMode, rim, rm, mo, pose.anchors.head);
  } else if (ev.kind === 'visitor') {
    // Arrival choreography: two slow stance-locked steps (p 0 → 0.2) bring the visitor to the gate, then
    // they stay planted at that gate spot (no idle drift) while waving / showing the clue gestures.
    const pStop = 0.2;
    const xWalk = pt.x * w;
    const xGate = camEventPoint('visitor', pStop).x * w;
    const x = p <= pStop ? xWalk : xGate;
    const y = horizon + pt.y * span;
    const hgt = (h * 0.20) / z; // P4F: 20% of the visible frame, visitor stands closest to the gate camera
    // 0.56 = double-support moment of this walk cycle; cycle length is fitted to the gate distance so the
    // two steps are exactly stance-locked (distance / cycle = phase, no foot slip at any canvas aspect)
    // x(p) = .565w − .055·p·w, so from p=0 to the gate (p=0.2) the visitor covers 0.011w = .055·pStop·w px
    const vDist = (Math.min(p, pStop) * 0.055 * w) / hgt;
    const vCycle = (pStop * 0.055 * w) / (hgt * 0.56);
    const idle = p > pStop;
    let clueNow = null;
    if (vinfo && Array.isArray(vinfo.clues)) {
      for (const c of vinfo.clues) if (p >= c.at) clueNow = c;
    }
    let armMode = 'swing';
    if (clueNow && clueNow.id === 'help') armMode = 'help';
    else if (clueNow && clueNow.id === 'feed') armMode = 'feed';
    else if (clueNow && clueNow.id === 'scout') armMode = 'scout';
    else if (p > 0.25 && p < 0.8) armMode = 'wave';
    if (idle && armMode === 'swing') armMode = 'idle';
    const look = vinfo ? vinfo.look : null;
    const pose = actorPose({ style: 'visitor', x, y, hgt, facing: -1, distance: vDist, strideCycle: vCycle, idle, t: mo, reduced: rm, look, armMode });
    paintFigure(ctx, x, y, hgt, { pose, color: body, shadow, rim, mode: effMode, P, T, look });
    if (clueNow) paintVisitorClue(ctx, clueNow, p, x, y, hgt, P, T, effMode, rim, body, rm, mo, pose);
    if (effMode === 'NV') {
      // a bottle / metal buckle catches the IR illuminator
      const gp = pose.anchors.buckle;
      const gs = Math.max(2.2, hgt * 0.03);
      ctx.fillStyle = withA(T.flash, 0.9);
      ctx.fillRect(gp.x - gs * 0.5, gp.y - gs * 0.5, gs, gs);
    }
    paintEyeShine(ctx, x, y, hgt, false, P, T, effMode, rim, rm, mo, pose.anchors.head);
  } else if (ev.kind === 'observer') {
    const x = pt.x * w;
    const y = horizon + pt.y * span;
    const hgt = (h * 0.18) / z;
    const pose = actorPose({ style: 'observer', x, y, hgt, facing: -1, t: mo, reduced: rm, armMode: 'optics' });
    paintFigure(ctx, x, y, hgt, { pose, color: body, shadow, rim, mode: effMode, P, T });
    // glint of raised optics (binoculars) — blinks slowly
    const gb = pose.anchors.binoc;
    const gl = rm ? 0.7 : 0.35 + 0.65 * Math.abs(Math.sin(mo * 1.3 + p * 6));
    const gw = Math.max(3, hgt * 0.042);
    ctx.fillStyle = withA(effMode === 'NV' || effMode === 'THERMAL' ? P.hot : T.flash, gl);
    ctx.fillRect(gb.x - gw * 0.9, gb.y - gw * 0.32, gw, gw * 0.66);
    ctx.fillRect(gb.x + gw * 0.4, gb.y - gw * 0.32, gw, gw * 0.66);
    paintEyeShine(ctx, x, y, hgt, false, P, T, effMode, rim, rm, mo, pose.anchors.head);
  } else if (ev.kind === 'intruder') {
    // crouched run across the foreground crop beds, right → left, with a hard shadow and faint motion trail
    // (kept low in the frame so the figure never hides behind the water tank / livestock target)
    const x = pt.x * w;
    const y = horizon + pt.y * span;
    if (!rm) {
      ctx.strokeStyle = withA(effMode === 'NV' || effMode === 'THERMAL' ? P.hot : P.star, 0.2);
      ctx.lineWidth = 1;
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * w * 0.035, y - h * 0.012 * i);
        ctx.lineTo(x + i * w * 0.05, y - h * 0.012 * i);
        ctx.stroke();
      }
    }
    const hgt = (h * 0.25) / z; // P4F: crouched run reads ≈ 18% of the visible frame on the foreground beds
    const look = { item: 'pry' };
    const dist = (p * 0.72 * w) / hgt;
    const pose = actorPose({ style: 'intruder', x, y, hgt, facing: -1, distance: dist, t: mo, reduced: rm, look, armMode: 'pry' });
    paintFigure(ctx, x, y, hgt, { pose, color: body, shadow, rim, mode: effMode, P, T, look });
    paintEyeShine(ctx, x, y, hgt, true, P, T, effMode, rim, rm, mo, pose.anchors.head);
  }
  return second;
}

/** Rare night easter eggs: eyes at the fence, a lamp in the greenhouse, a figure by the shed. */
function paintNightEgg(ctx, egg, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm, zoom = 1) {
  if (sky.daylight) return;
  const mo = rm ? 0 : t;
  const z = Math.max(0.5, Number(zoom) || 1);
  const x = w * egg.x;
  const y = horizon + h * 0.0 + egg.y * (h - horizon);
  ctx.save();
  if (egg.kind === 'eyes') {
    const blink = rm ? 0.85 : 0.35 + 0.65 * Math.pow(Math.abs(Math.sin(mo * 1.1 + egg.phase * 4)), 0.5);
    const g = ctx.createRadialGradient(x, y, 1, x, y, h * 0.05);
    g.addColorStop(0, withA(effMode === 'THERMAL' ? P.hot : T.flash, 0.22 * blink));
    g.addColorStop(1, withA(T.flash, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, h * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = withA(effMode === 'THERMAL' ? P.hot : T.flash, 0.9 * blink);
    ctx.beginPath();
    ctx.ellipse(x - h * 0.008, y, Math.max(1.6, h * 0.005), Math.max(1, h * 0.0032), 0, 0, Math.PI * 2);
    ctx.ellipse(x + h * 0.008, y, Math.max(1.6, h * 0.005), Math.max(1, h * 0.0032), 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (egg.kind === 'lamp') {
    const ghX = w * 0.13;
    const ghW = w * 0.27;
    const ghY = horizon + span * 0.1;
    const ghH = (h * 0.15) / z;
    const lx = x;
    const ly = ghY + ghH * 0.52;
    const flick = rm ? 0.55 : 0.42 + 0.2 * Math.sin(mo * 3.1 + egg.phase * 9) + 0.08 * Math.sin(mo * 11.7);
    const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, ghW * 0.5);
    g.addColorStop(0, withA(P.sun, 0.85 * flick));
    g.addColorStop(0.4, withA(P.sun, 0.3 * flick));
    g.addColorStop(1, withA(P.sun, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, ghW * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = withA(P.sun, Math.min(1, flick + 0.25));
    ctx.fillRect(lx - 4, ly - 3, 8, 6);
    // thin hanging cord
    ctx.strokeStyle = withA(P.stroke, 0.4);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lx, ghY + ghH * 0.2);
    ctx.lineTo(lx, ly - 3);
    ctx.stroke();
  } else if (egg.kind === 'figure') {
    const col = effMode === 'THERMAL' ? withA(P.hot, 0.95) : withA(P.dark, 0.92);
    const hgt = (h * 0.18) / z;
    const pose = actorPose({ style: 'nightFigure', x, y, hgt, facing: 1, t: mo, reduced: rm, armMode: 'swing' });
    paintFigure(ctx, x, y, hgt, { pose, color: col, shadow: withA(P.shadow, 0.4), mode: effMode, P, T, rim: lightsOn ? withA(P.glow, 0.9) : null });
    // a faint pale glint where the face should be — enough to make the player look twice
    const gn = Math.max(2, hgt * 0.028);
    ctx.fillStyle = withA(T.flash, rm ? 0.5 : 0.25 + 0.35 * Math.abs(Math.sin(mo * 0.7)));
    ctx.fillRect(pose.head.x - gn * 0.5, pose.head.y - pose.head.r * 0.12, gn, gn);
  }
  ctx.restore();
}

/** Greedy Canvas text wrap; long unspaced Thai words fall back to per-character wrapping. */
function wrapCanvasText(ctx, text, maxW, maxLines) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return [''];
  const lines = [];
  const words = s.split(' ');
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxW) {
      line = test;
    } else if (!line) {
      let piece = '';
      for (const ch of word) {
        if (piece && ctx.measureText(piece + ch).width > maxW) {
          lines.push(piece);
          piece = ch;
          if (lines.length >= maxLines) break;
        } else piece += ch;
      }
      line = piece;
    } else {
      lines.push(line);
      line = word;
    }
    if (lines.length >= maxLines) break;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length > maxLines) lines.length = maxLines;
  if (lines.length && lines.join(' ').length < s.length) {
    let last = lines[lines.length - 1];
    while (last && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last.replace(/[ ,.;:]+$/, '')}…`;
  }
  return lines.length ? lines : [''];
}

function truncCanvasText(ctx, text, maxW) {
  let s = String(text || '');
  if (ctx.measureText(s).width <= maxW) return s;
  while (s && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s.replace(/[ ,.;:]+$/, '')}…`;
}

function visionColor(T, target) {
  if (!target) return T.cyberCyan || T.dayBox;
  if (target.kind === 'uncertain') return T.cyberBlue || T.mtnFar || T.dayBox;
  if (target.kind === 'person') {
    return target.id === 'person_intruder' ? T.cyberCrimson || T.alert || T.amber : T.cyberAmber || T.amber || T.dayBox;
  }
  return T.cyberCyan || T.dayBox;
}

function visionTagText(target) {
  const pct = Math.round((Number(target.confidence) || 0) * 100);
  if (target.kind === 'uncertain') return t('vision.tag.uncertain', { p: pct });
  if (target.kind === 'person') return t('vision.tag.person', { p: pct });
  return t('vision.tag.object');
}

/**
 * S18b: Canvas-only AI VISION overlay + dock. The `vis` object is WAR-ROOM's local UI state;
 * this painter writes `vis.layout` (bar/buttons/panel/targets/view) back so clicks can hit-test
 * exactly the pixels that were drawn. Pure paint: no state writes, no timers, no game logic.
 */
function drawVisionOverlay(ctx, w, h, vis, targets, view, T, nowMs, clipOn, rm) {
  const layout = { bar: null, buttons: [], panel: null, targets, view, selectedId: vis.selectedId || null, armed: !!vis.armed, miss: vis.miss || null };
  vis.layout = layout;
  if (!targets.length) {
    vis.lastSelected = null;
    return;
  }
  const cyan = T.cyberCyan || T.dayBox;
  const armed = !!vis.armed;
  const hover = vis.hover || null;
  const now = Number(nowMs) || 0;
  const boxBg = 'rgba(5,11,24,0.88)';

  // Keep every style write scoped to this overlay so the crisis overlay after it is unaffected.
  ctx.save();

  // ── ANALYZE bar (must be pressed first — owner answer #5) ──
  ctx.save();
  ctx.font = `700 10px ${MONO}`;
  const barText = t(armed ? 'vision.bar.active' : 'vision.bar.idle');
  const barW = Math.min(w - 24, Math.max(150, ctx.measureText(barText).width + 30));
  const barH = 26;
  const barX = (w - barW) / 2;
  const barY = 9;
  layout.bar = { x: barX, y: barY, w: barW, h: barH };
  const barHot = armed || (hover && hover.type === 'bar');
  ctx.fillStyle = boxBg;
  ctx.fillRect(barX, barY, barW, barH);
  ctx.strokeStyle = withA(cyan, barHot ? 0.95 : 0.48);
  ctx.lineWidth = barHot ? 1.6 : 1;
  ctx.strokeRect(barX + 0.5, barY + 0.5, barW - 1, barH - 1);
  if (armed) {
    ctx.fillStyle = withA(cyan, 0.16);
    ctx.fillRect(barX + 1, barY + 1, barW - 2, barH - 2);
  }
  ctx.fillStyle = armed ? cyan : withA(cyan, 0.82);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(barText, barX + barW / 2, barY + barH / 2 + 0.5);
  ctx.restore();

  // ── preview the target under the pointer while armed ──
  if (armed && hover && hover.type === 'target' && hover.id !== vis.selectedId) {
    const tg = targets.find((x) => x.id === hover.id);
    if (tg) {
      const corners = [
        [tg.sceneRect.x, tg.sceneRect.y],
        [tg.sceneRect.x + tg.sceneRect.w, tg.sceneRect.y],
        [tg.sceneRect.x + tg.sceneRect.w, tg.sceneRect.y + tg.sceneRect.h],
        [tg.sceneRect.x, tg.sceneRect.y + tg.sceneRect.h],
      ].map(([x, y]) => camProject({ x, y }, view));
      const light = visionColor(T, tg);
      ctx.save();
      ctx.strokeStyle = withA(light, 0.6);
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  let selected = targets.find((x) => x.id === vis.selectedId) || null;
  let lost = false;
  if (selected) vis.lastSelected = selected;
  if (!selected && vis.selectedId && vis.lastSelected && vis.lastSelected.id === vis.selectedId) {
    selected = vis.lastSelected;
    lost = true;
  }
  if (!selected) {
    ctx.restore();
    return;
  }

  const col = visionColor(T, selected);
  const r = selected.sceneRect;
  const corners = [
    [r.x, r.y],
    [r.x + r.w, r.y],
    [r.x + r.w, r.y + r.h],
    [r.x, r.y + r.h],
  ].map(([x, y]) => camProject({ x, y }, view));
  const minX = Math.min(...corners.map((p) => p.x));
  const maxX = Math.max(...corners.map((p) => p.x));
  const minY = Math.min(...corners.map((p) => p.y));
  const maxY = Math.max(...corners.map((p) => p.y));

  // ── box: tint + thin outline + thick HUD corners; uncertain shapes are dashed ──
  ctx.save();
  ctx.beginPath();
  corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = withA(col, lost ? 0.03 : 0.07);
  ctx.fill();
  ctx.strokeStyle = withA(col, lost ? 0.35 : 0.45);
  ctx.lineWidth = 1;
  if (selected.kind === 'uncertain') ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);
  const side = Math.min(18, Math.max(7, Math.min(maxX - minX, maxY - minY) * 0.2));
  ctx.strokeStyle = withA(col, lost ? 0.55 : 0.98);
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const p = corners[i];
    const q = corners[(i + 1) % 4];
    const s = corners[(i + 3) % 4];
    const ux = Math.sign(q.x - p.x) || 0;
    const uy = Math.sign(q.y - p.y) || 0;
    const vx = Math.sign(s.x - p.x) || 0;
    const vy = Math.sign(s.y - p.y) || 0;
    ctx.beginPath();
    ctx.moveTo(p.x + ux * side, p.y + uy * side);
    ctx.lineTo(p.x, p.y);
    ctx.lineTo(p.x + vx * side, p.y + vy * side);
    ctx.stroke();
  }

  // one-shot scan line inside the box (skipped for reduce motion / a lost target)
  if (!rm && !lost) {
    const age = now - (Number(vis.selectedAt) || 0);
    if (age >= 0 && age < 1200) {
      const q = age / 1200;
      const scanY = minY + (maxY - minY) * q;
      ctx.save();
      ctx.beginPath();
      corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.clip();
      ctx.strokeStyle = withA(col, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(minX, scanY);
      ctx.lineTo(maxX, scanY);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ── name + AI-style tag above (or below when the box touches the top edge) ──
  const labelText = lost ? t('vision.lost') : t(selected.labelKey);
  const tagText = lost ? t('vision.tag.lost') : visionTagText(selected);
  ctx.font = `700 9.5px ${MONO}`;
  const labelW = ctx.measureText(labelText).width;
  ctx.font = `700 9px ${MONO}`;
  const tagW = ctx.measureText(tagText).width;
  const labelBoxW = Math.min(w - 8, labelW + tagW + 22);
  const above = minY - 20 >= 2;
  const labelY = above ? minY - 19 : maxY + 3;
  const labelX = Math.max(4, Math.min(w - labelBoxW - 4, minX));
  ctx.fillStyle = boxBg;
  ctx.fillRect(labelX, labelY, labelBoxW, 16);
  ctx.strokeStyle = withA(col, 0.55);
  ctx.lineWidth = 1;
  ctx.strokeRect(labelX + 0.5, labelY + 0.5, labelBoxW - 1, 15);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 9.5px ${MONO}`;
  ctx.fillStyle = col;
  ctx.fillText(truncCanvasText(ctx, labelText, Math.max(24, labelBoxW - tagW - 18)), labelX + 6, labelY + 8.5);
  ctx.font = `700 9px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = withA(P_hudText(T), 0.72);
  ctx.fillText(tagText, labelX + labelBoxW - 5, labelY + 8.5);
  ctx.restore();

  // ── bottom-left dock: title + 1–2 description lines + action buttons ──
  const title = t('vision.dock.title', { name: lost ? t('vision.lost') : t(selected.labelKey) });
  const desc = lost ? t('vision.desc.lost') : t(selected.descKey, selected.descParams);
  const actions = lost ? [{ id: 'close', labelKey: 'vision.act.close', enabled: true, tab: null }] : selected.actions;
  const pw = Math.min(w - 16, Math.max(236, Math.min(392, w - 24)));
  const innerW = pw - 20;
  ctx.font = `500 10.5px ${MONO}`;
  const descLines = wrapCanvasText(ctx, desc, innerW, 2);
  const ph = 8 + 12 + 3 + descLines.length * 13 + (actions.length ? 8 + 24 : 0) + 8;
  const bottomGap = clipOn ? Math.max(20, Math.min(28, h * 0.07)) + 14 : 30;
  const panelX = 12;
  const panelY = Math.max(38, h - bottomGap - ph);
  layout.panel = { x: panelX, y: panelY, w: pw, h: ph };
  ctx.fillStyle = boxBg;
  ctx.fillRect(panelX, panelY, pw, ph);
  ctx.strokeStyle = withA(col, 0.55);
  ctx.lineWidth = 1;
  ctx.strokeRect(panelX + 0.5, panelY + 0.5, pw - 1, ph - 1);
  ctx.fillStyle = withA(col, 0.9);
  ctx.fillRect(panelX, panelY, 2, ph);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 9.5px ${MONO}`;
  ctx.fillStyle = col;
  ctx.fillText(truncCanvasText(ctx, title, innerW), panelX + 10, panelY + 14);
  ctx.font = `500 10.5px ${MONO}`;
  ctx.fillStyle = withA(P_hudText(T), 0.72);
  descLines.forEach((line, i) => ctx.fillText(line, panelX + 10, panelY + 28 + i * 13));

  if (actions.length) {
    let btnFont = 9.5;
    let pad = 9;
    let gap = 6;
    const labelFor = (a) => t(a.labelKey);
    const widths = () => {
      ctx.font = `700 ${btnFont}px ${MONO}`;
      return actions.map((a) => Math.max(46, ctx.measureText(labelFor(a)).width + pad * 2));
    };
    let ws = widths();
    let total = ws.reduce((s, x) => s + x, 0) + gap * (actions.length - 1);
    if (total > innerW) {
      pad = 6;
      gap = 4;
      ws = widths();
      total = ws.reduce((s, x) => s + x, 0) + gap * (actions.length - 1);
    }
    if (total > innerW) {
      btnFont = 8.5;
      ws = widths();
    }
    const btnY = panelY + 8 + 12 + 3 + descLines.length * 13 + 8;
    let bx = panelX + 10;
    actions.forEach((a, i) => {
      const bw = ws[i];
      const bCol = a.id === 'focusCard' ? T.cyberAmber || T.amber || col : a.id === 'close' ? T.cyberCyan || col : col;
      const hot = hover && hover.type === 'button' && hover.id === a.id;
      ctx.fillStyle = a.enabled ? withA(bCol, hot ? 0.28 : 0.13) : 'rgba(255,255,255,0.035)';
      ctx.fillRect(bx, btnY, bw, 24);
      ctx.strokeStyle = a.enabled ? withA(bCol, hot ? 0.95 : 0.5) : withA(P_hudText(T), 0.16);
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, btnY + 0.5, bw - 1, 23);
      ctx.font = `700 ${btnFont}px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = a.enabled ? withA(P_hudText(T), hot ? 1 : 0.9) : withA(P_hudText(T), 0.36);
      ctx.fillText(labelFor(a), bx + bw / 2, btnY + 12.5);
      layout.buttons.push({ id: a.id, labelKey: a.labelKey, enabled: a.enabled, tab: a.tab || null, x: bx, y: btnY, w: bw, h: 24 });
      bx += bw + gap;
    });
  }

  // ── transient miss hint (real-time 1.2 s; not part of game state) ──
  if (vis.miss && Number.isFinite(vis.miss.x) && Number.isFinite(vis.miss.y)) {
    const age = now - (Number(vis.miss.at) || 0);
    if (age >= 0 && age < 1200) {
      const a = age > 900 ? Math.max(0, 1 - (age - 900) / 300) : 1;
      const mx = vis.miss.x;
      const my = vis.miss.y;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = withA(cyan, 0.9);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(mx, my, 10, 0, Math.PI * 2);
      ctx.moveTo(mx - 14, my);
      ctx.lineTo(mx - 5, my);
      ctx.moveTo(mx + 5, my);
      ctx.lineTo(mx + 14, my);
      ctx.moveTo(mx, my - 14);
      ctx.lineTo(mx, my - 5);
      ctx.moveTo(mx, my + 5);
      ctx.lineTo(mx, my + 14);
      ctx.stroke();
      const msg = t(vis.miss.key || 'vision.msg.miss');
      ctx.font = `700 9.5px ${MONO}`;
      const tw = Math.min(w - 12, ctx.measureText(msg).width + 14);
      const tx = Math.max(6, Math.min(w - tw - 6, mx - tw / 2));
      const ty = my > 46 ? my - 38 : my + 18;
      ctx.fillStyle = boxBg;
      ctx.fillRect(tx, ty, tw, 16);
      ctx.strokeStyle = withA(cyan, 0.5);
      ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, 15);
      ctx.fillStyle = withA(P_hudText(T), 0.9);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncCanvasText(ctx, msg, tw - 10), tx + 5, ty + 8.5);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Palette HUD text fallback (kept tiny so the overlay never hardcodes a colour). */
/**
 * S73: rain on the lens — soft wet edge haze (the blurred, pour-covered border of the frame) and
 * out-of-focus droplets that slide down the glass. Paint-only, purely gradient based (no ctx.filter,
 * no offscreen copies) so the animated storm frame stays inside the 6 ms budget.
 */
function paintLensRain(ctx, w, h, T, effMode, t, rm, storm) {
  const time = rm ? 0.6 : t;
  const drops = storm ? 16 : 9;
  const tint = effMode === 'NV' ? [200, 236, 208] : effMode === 'THERMAL' ? [255, 214, 158] : [214, 232, 246];
  const rg = (a) => `rgba(${tint[0]},${tint[1]},${tint[2]},${a})`;
  ctx.save();
  // wet glass edge blur: pale haze building up toward all four borders
  const eg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.hypot(w, h) * 0.56);
  eg.addColorStop(0, rg(0));
  eg.addColorStop(0.6, rg(0.025));
  eg.addColorStop(1, rg(storm ? 0.2 : 0.13));
  ctx.fillStyle = eg;
  ctx.fillRect(0, 0, w, h);
  const er = Math.max(24, h * 0.055);
  const tg = ctx.createLinearGradient(0, 0, 0, er * 2);
  tg.addColorStop(0, rg(storm ? 0.22 : 0.14));
  tg.addColorStop(1, rg(0));
  ctx.fillStyle = tg;
  ctx.fillRect(0, 0, w, er * 2);
  const bg = ctx.createLinearGradient(0, h - er * 2, 0, h);
  bg.addColorStop(0, rg(0));
  bg.addColorStop(1, rg(storm ? 0.24 : 0.16));
  ctx.fillStyle = bg;
  ctx.fillRect(0, h - er * 2, w, er * 2);
  const lgf = ctx.createLinearGradient(0, 0, er, 0);
  lgf.addColorStop(0, rg(storm ? 0.18 : 0.11));
  lgf.addColorStop(1, rg(0));
  ctx.fillStyle = lgf;
  ctx.fillRect(0, 0, er, h);
  const rgt = ctx.createLinearGradient(w - er, 0, w, 0);
  rgt.addColorStop(0, rg(0));
  rgt.addColorStop(1, rg(storm ? 0.18 : 0.11));
  ctx.fillStyle = rgt;
  ctx.fillRect(w - er, 0, er, h);
  // sliding droplets (static when reduce motion freezes the paint clock)
  for (let i = 0; i < drops; i++) {
    const edge = i % 3 !== 0; // most drops cling to the frame edges → the border reads blurred
    const bx = edge ? (i % 2 ? prand(i * 3.7 + 0.4) * w * 0.2 : w - prand(i * 5.3 + 0.9) * w * 0.2) : prand(i * 4.1 + 1.3) * w;
    const speed = (9 + prand(i * 2.9 + 0.2) * 22) * (i % 2 ? 1.5 : 0.7) * (storm ? 1.6 : 1);
    const r = Math.max(5, h * (0.016 + prand(i * 7.1 + 0.5) * (edge ? 0.045 : 0.026)));
    const y = ((prand(i * 9.7 + 0.1) * (h + r * 4) + time * speed) % (h + r * 4)) - r * 2;
    const x = bx + Math.sin(time * 0.7 + i * 1.9) * r * 0.5;
    const cg = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r);
    cg.addColorStop(0, rg(0.22));
    cg.addColorStop(0.55, `rgba(${Math.round(tint[0] * 0.35)},${Math.round(tint[1] * 0.38)},${Math.round(tint[2] * 0.4)},0.22)`);
    cg.addColorStop(1, 'rgba(10,16,20,0.1)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.82, r * 1.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rg(0.34);
    ctx.lineWidth = Math.max(1, r * 0.11);
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.82, r * 1.12, 0, -2.5, -1.05);
    ctx.stroke();
    if (storm || i % 2 === 0) {
      const sg = ctx.createLinearGradient(x, y - r * 3.4, x, y);
      sg.addColorStop(0, rg(0));
      sg.addColorStop(1, rg(0.16));
      ctx.strokeStyle = sg;
      ctx.lineWidth = Math.max(1, r * 0.26);
      ctx.beginPath();
      ctx.moveTo(x + Math.sin(i) * r * 0.2, y - r * 3.2);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * S73: degraded incident uplink — macroblock banding, dropped blocks, tear lines and the OSD
 * timestamp with real ticking seconds + compressed-link tag. Only drawn while a crisis is active.
 */
function paintIncidentFeed(ctx, w, h, T, clockMin, tSec, t, rm, effMode) {
  const seed = rm ? 0 : Math.floor(t * 8); // block pattern re-rolls ~8×/s; frozen under reduce motion
  const dark = effMode === 'THERMAL' ? T.thermalBg : T.darkFade;
  ctx.save();
  // macroblock banding: 8-px-ish blocks with faint luminance steps (low bitrate)
  const bw = Math.max(8, Math.round(w / 72));
  const bh = Math.max(6, Math.round(h / 40));
  let row = 0;
  for (let by = 0; by < h; by += bh, row++) {
    let col = 0;
    for (let bx = 0; bx < w; bx += bw, col++) {
      const n = prand(col * 0.73 + row * 1.91 + (row % 3) * 11.3);
      if (n > 0.52) continue;
      const a = 0.02 + n * 0.09;
      ctx.fillStyle = n > 0.26 ? withA(T.flash, a) : withA(dark, a + 0.03);
      ctx.fillRect(bx, by, bw, bh);
    }
    if (row % 3 === 0) {
      ctx.fillStyle = withA(dark, 0.12);
      ctx.fillRect(0, by, w, 1);
    }
  }
  // dropped macroblocks rolling with the frame index (bigger flat patches)
  for (let i = 0; i < 14; i++) {
    const qx = Math.floor(prand(i * 3.3 + seed * 1.7) * 24) * bw;
    const qy = Math.floor(prand(i * 7.9 + seed * 0.9) * 12) * bh * 2;
    const qw = bw * (2 + Math.floor(prand(i * 1.9 + 0.4) * 4));
    const qh = bh * (1 + Math.floor(prand(i * 5.1 + 0.8) * 2));
    ctx.fillStyle = prand(i * 2.7 + seed) > 0.5 ? withA(T.flash, 0.06) : withA(dark, 0.16);
    ctx.fillRect(qx, qy, qw, qh);
  }
  // tear lines: short horizontal strips shifted every frame
  for (let i = 0; i < 3; i++) {
    const ty = Math.floor(prand(i * 4.7 + seed * 2.3) * 28) * bh;
    const tx = prand(i * 8.1 + seed * 1.3) * w * 0.7;
    const tw = w * (0.14 + prand(i * 6.3 + seed) * 0.3);
    const th = Math.max(2, bh * 0.5);
    ctx.fillStyle = withA(T.flash, 0.14);
    ctx.fillRect(tx, ty, tw, th);
    ctx.fillStyle = withA(dark, 0.2);
    ctx.fillRect(tx, ty + th + 1, tw, 1.5);
  }
  // OSD: timestamp (real seconds) + compressed-link tag, top-centre clear of the HTML corner HUDs
  const osd = camOsd(clockMin, tSec);
  const kbps = 120 + Math.floor(prand(seed * 0.31 + 2.7) * 90);
  const label = `REC ● ${osd.text}  ·  COMP ▼ ${kbps} kbps`;
  ctx.font = `700 10px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw2 = ctx.measureText(label).width + 18;
  const bx2 = Math.round(w / 2 - tw2 / 2);
  const by2 = 8;
  ctx.fillStyle = withA(T.darkFade, 0.62);
  ctx.fillRect(bx2, by2, tw2, 18);
  ctx.strokeStyle = withA(T.flash, 0.22);
  ctx.lineWidth = 1;
  ctx.strokeRect(bx2 + 0.5, by2 + 0.5, tw2 - 1, 17);
  ctx.fillStyle = withA(T.alert || T.crimson || '#ff4d4d', 0.95);
  ctx.beginPath();
  ctx.arc(bx2 + 9, by2 + 9, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = P_hudText(T);
  ctx.fillText(label, w / 2 + 4, by2 + 9.5);
  ctx.restore();
}

function P_hudText(T) {
  return T.hudText || T.nightHudText || T.dayHudText || T.cyberCyan || '#e6f6ff';
}

// P4D/P4H: residents and passers-by walking their own routes inside each camera zone (view-only,
// deterministic in the paint clock). Every camera shows people going somewhere, not only the scheduled
// CAM-01 events. Each walker has a named route on the land (src/ui/camWalk.js — world waypoints on the
// model: bunds, yard, garden path, entry lane, roadside), a stride / cadence and a pause at each end.
// P4F: one walker per zone (the road keeps two far passers-by), every figure at most 0.12 of the visible
// frame height, turn pause at most 0.5 s. Heights divide by the camera zoom (visible frame share).
const CAM_WALKERS = {
  north: [
    { style: 'visitor', rig: 'stroller', route: 'north', stride: 0.92, cad: 0.90, pause: 0.45, ph: 0.0, hf: 0.105 },
  ],
  coop: [{ style: 'worker', rig: 'stroller', route: 'coop', stride: 0.86, cad: 0.85, pause: 0.45, ph: 0.6, hf: 0.11, hat: true }],
  greenhouse: [{ style: 'worker', rig: 'stroller', route: 'greenhouse', stride: 0.84, cad: 0.80, pause: 0.45, ph: 1.9, hf: 0.105, hat: true }],
  tank: [{ style: 'worker', rig: 'stroller', route: 'tank', stride: 0.86, cad: 0.86, pause: 0.45, ph: 0.8, hf: 0.11, hat: true }],
  beds: [{ style: 'worker', rig: 'stroller', route: 'beds', stride: 0.90, cad: 0.84, pause: 0.45, ph: 2.6, hf: 0.115, hat: true }],
  yard: [
    { style: 'visitor', rig: 'stroller', route: 'yard', stride: 0.92, cad: 0.92, pause: 0.45, ph: 0.2, hf: 0.11 },
  ],
  gate: [{ style: 'passerby', rig: 'stroller', route: 'gate', stride: 0.95, cad: 0.95, pause: 0.45, ph: 1.0, hf: 0.10 }],
  road: [
    { style: 'passerby', rig: 'stroller', route: 'road', ri: 0, stride: 0.92, cad: 0.90, pause: 0.40, ph: 2.2, hf: 0.095 },
    { style: 'visitor', rig: 'stroller', route: 'road', ri: 1, stride: 0.88, cad: 0.86, pause: 0.40, ph: 5.3, hf: 0.10 },
  ],
};
// P4E: real walking cadence — each walker covers `stride` body-heights per gait cycle at `cad` cycles/s
// (≈ 0.8 H/s, a human walking pace), stands at each end, turns around (pause ≤ 0.5 s), then walks back.
// P4H: the walker follows its route in world coordinates (camWalk.js walkerAt): it speeds up after leaving
// an end and slows down before the next one (smoothstep on the arc length — no conveyor-belt slide), the
// facing comes from the screen direction of the route, and the gait phase = distance walked / stride,
// so the stance foot is world-locked. While standing the gait is frozen on a double-support phase.
function paintCamWalkers(ctx, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm, zone, zoom = 1) {
  const list = CAM_WALKERS[zone];
  if (!list) return;
  const tt = Number(t) || 0;
  // P4F: the walkers are painted inside the camera zoom transform, so the height divides by the zoom
  // and the figure stays wl.hf of the VISIBLE frame height in every camera (walk speed / cadence stay real).
  const vz = Math.max(0.5, Number(zoom) || 1);
  for (const wl of list) {
    const hh = Math.max(6, (h * wl.hf) / vz);
    const raw = WALK_ROUTES[wl.route];
    if (!raw) continue;
    const world = wl.ri != null ? raw[wl.ri] : raw;
    const pts = world.map(([wx, wy]) => isoOnCanvas(wx, wy, w, h));
    const stridePx = wl.stride * hh;
    const sp = walkerAt(pts, { t: rm ? 0 : tt, ph: wl.ph, v: stridePx * wl.cad, pause: wl.pause });
    // standing at an end: freeze the gait on a double-support phase (distance rounded to whole strides)
    const dH = sp.idle ? Math.round((sp.dist / hh) / wl.stride) * wl.stride : sp.dist / hh;
    const look = wl.hat ? { hat: 'cap' } : null;
    const col = effMode === 'THERMAL' ? withA(P.hot, 0.95) : effMode === 'NV' ? withA(P.hot, 0.85) : withA(P.dark, 0.85);
    const rim = lightsOn || effMode === 'NV' ? withA(effMode === 'THERMAL' ? P.hot : P.glow, 0.55) : null;
    const pose = actorPose({
      style: wl.rig || wl.style, x: sp.x, y: sp.y, hgt: hh, facing: sp.facing, strideCycle: wl.stride,
      distance: dH, idle: sp.idle, t: rm ? 0.6 : tt, reduced: rm, look, armMode: 'swing',
    });
    paintFigure(ctx, sp.x, sp.y, hh, { pose, color: col, shadow: withA(P.shadow, lightsOn ? 0.4 : 0.28), rim, mode: effMode, P, T, look });
  }
}
/** CCTV procedural camera scene (see drawCctv). */
export function drawCctv(canvas, state, nowMs, theme, mode = 'AUTO', opt = {}) {
  const t0 = performance.now();
  const g = prepCanvas(canvas);
  if (!g) return;
  const T = theme || getCanvasTheme();
  const { ctx, w, h } = g;
  const rm = reducedMotion();
  const t = rm ? 0.6 : nowMs / 1000;
  const frameIdx = rm ? 0 : Math.floor(nowMs / 40);
  const clockMin = state.clockMin || 0;
  const sky = camSky(clockMin);
  const weather = state.weather.current;
  const crisis = state.crisis && state.crisis.active ? state.crisis.active.id : null;
  const storm = weather === 'STORM' || crisis === 'storm_outage';
  const rain = weather === 'HEAVY_RAIN' || storm || crisis === 'thermal_spike';
  const foggy = weather === 'CLOUDY' || weather === 'HEAVY_RAIN' || storm || sky.twilight > 0.25 || crisis === 'storm_outage';
  const camOn = state.energy.relays.CAMERAS.on && !state.energy.inverter.blackout;
  const effMode = effectiveCamMode(mode, sky.daylight);
  const P = camPalette(T, effMode, sky);
  // P4C: the active perimeter camera (default CAM-01 = full front-yard view, identical to before).
  const cam = cameraById(opt && opt.cam ? opt.cam : 'CAM-01');
  const camBase = cameraBase(cam);
  // P3R: shared sun azimuth for figure cast shadows (same real sun that moves the building shadows)
  P.sunDx = sky.daylight ? Math.cos(Math.PI * sky.dayP) * (1 - sky.sunEl * 0.5) : 0;
  const horizon = h * 0.52;
  const span = h - horizon;
  // S15c: deterministic camera events + night eggs + real floodlights (paint-only).
  const worldSeed = state.meta && Number.isFinite(state.meta.worldSeed) ? state.meta.worldSeed : 0;
  const liveEvent = camOn ? camEventAt(worldSeed, clockMin) : null;
  // S16a: ▶ CLIP playback replays the latest finished event in this same canvas (no video files).
  const clip = camOn && opt && opt.clip && opt.clip.ev ? opt.clip : null;
  const camEvent = clip
    ? { ...clip.ev, progress: Math.max(0, Math.min(1, Number(clip.progress) || 0)), key: `clip:${clip.ev.id}` }
    : liveEvent;
  const camEgg = camOn && !clip ? nightEggAt(worldSeed, clockMin) : null;
  // S16c: visitor persona + clue schedule for the visitor event currently painted (live feed or clip).
  // The active stay (trust stage / return / viewed flags) always wins over the schedule row.
  const visStay = state && state.visitors ? activeVisitor(state) : null;
  const visitorInfo = camOn && camEvent && camEvent.kind === 'visitor'
    ? (clip && clip.visitor ? clip.visitor : (visStay && camEvent.key && camEvent.key.startsWith(`${visStay.id}:`) ? visStay : visitorForEvent(worldSeed, camEvent)))
    : null;
  const visitorClueNow = visitorInfo ? visitorClueAt(visitorInfo, camEvent.progress) : '';
  const lightsOn = floodlit(state);
  // S73: wind buffeting on the housing uses the same windGain as the audio wind bed (0 on a calm day).
  const windGain = camWind(state);
  const camWind01 = Math.min(1, Math.max(0, windGain / 0.17));
  // S16a: camera head motion — hand-held drift + autofocus, PATROL sweep, motion-lock zoom + detection punch, storm/wind shake
  const motion = camMotion({ t, mode: effMode, daylight: sky.daylight, storm, event: camEvent, reduced: rm, seed: worldSeed, wind: camWind01 });
  applyCamBase(motion, camBase); // P4C: compose the selected camera's base view with the rig motion

  canvas.dataset.camMode = effMode;
  canvas.dataset.camId = cam.id;
  canvas.dataset.camZone = cam.zone;
  canvas.dataset.camBaseZoom = camBase.zoom.toFixed(3);
  canvas.dataset.camRequested = String(mode || 'AUTO').toUpperCase();
  canvas.dataset.camPhase = sky.daylight ? 'day' : 'night';
  canvas.dataset.camHour = sky.hour.toFixed(2);
  canvas.dataset.camWeather = String(weather);
  canvas.dataset.camCrisis = crisis || '';
  canvas.dataset.camSun = sky.sunEl.toFixed(3);
  canvas.dataset.camReduced = rm ? '1' : '0';
  canvas.dataset.camScene = 'iso'; // P4G: every camera draws the one isometric homestead model (camIso.js)
  canvas.dataset.camLand = '3rai-octagon-8dir'; // P4H: 3-rai eight-direction land (camIso.js ISO_LAND)
  canvas.dataset.camHouse = hasHouseSprite() ? 'art' : 'procedural'; // P4I art: painted 3D house picture loaded
  canvas.dataset.camFigureH = Math.max(...((CAM_WALKERS[cam.zone] || []).map((x) => x.hf)), cam.zone === 'north' && sky.hour >= 6 && sky.hour < 22 ? 0.115 : 0).toFixed(3);
  canvas.dataset.camEvent = camEvent ? camEvent.kind : '';
  canvas.dataset.camEventKey = camEvent ? camEvent.key : '';
  canvas.dataset.camEventP = camEvent ? camEvent.progress.toFixed(3) : '';
  canvas.dataset.camLights = lightsOn ? '1' : '0';
  canvas.dataset.camEgg = camEgg ? camEgg.kind : '';
  canvas.dataset.camTrack = motion.track;
  canvas.dataset.camZoom = motion.zoom.toFixed(3);
  canvas.dataset.camPan = motion.panX.toFixed(4);
  canvas.dataset.camRoll = motion.roll.toFixed(4);
  canvas.dataset.camShake = motion.shake.toFixed(4);
  canvas.dataset.camDetect = motion.detect.toFixed(3);
  canvas.dataset.camPunch = motion.punch.toFixed(3);
  canvas.dataset.camPatrol = motion.patrol ? '1' : '0';
  canvas.dataset.camSweep = motion.sweep.toFixed(3);
  canvas.dataset.camPlayback = clip ? '1' : '0';
  canvas.dataset.camPlaybackKind = clip ? clip.ev.kind : '';
  canvas.dataset.camPlaybackP = clip ? camEvent.progress.toFixed(3) : '';
  canvas.dataset.camVisitor = visitorInfo ? visitorInfo.visitorId : '';
  canvas.dataset.camVisitorRare = visitorInfo && visitorInfo.rare ? '1' : '0';
  canvas.dataset.camVisitorReturn = visitorInfo && visitorInfo.return ? '1' : '0';
  canvas.dataset.camVisitorClue = visitorClueNow;
  canvas.dataset.camVisitorClues = visitorInfo ? visitorInfo.clues.map((c) => c.id).join(',') : '';
  canvas.dataset.camSecond = '0';
  // S73: IR mode, wet lens, wind buffeting and the incident feed (banding + OSD seconds)
  const osdNow = camOsd(clockMin, rm ? 0.6 : nowMs / 1000);
  canvas.dataset.camWindGain = windGain.toFixed(3);
  canvas.dataset.camWind = motion.wind.toFixed(3);
  canvas.dataset.camIr = effMode === 'NV' && !sky.daylight ? '1' : '0';
  canvas.dataset.camLens = rain ? 'wet' : 'dry';
  canvas.dataset.camLensDrops = rain ? String(storm ? 16 : 9) : '0';
  canvas.dataset.camBlur = rain ? (storm ? '0.20' : '0.13') : '0';
  canvas.dataset.camFeed = crisis ? 'incident' : clip ? 'clip' : 'live';
  canvas.dataset.camOsd = crisis ? osdNow.text : '';
  canvas.dataset.camOsdSec = crisis ? String(osdNow.ss) : '';

  if (!camOn) {
    ctx.fillStyle = P.skyTop;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = prand(i * 3.1 + frameIdx * 0.37) * w;
      const y = prand(i * 7.7 + frameIdx * 0.91) * h;
      ctx.fillStyle = withA(P.fog, 0.03 + prand(i + t) * 0.1);
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    canvas.dataset.camCache = 'off';
    canvas.dataset.visionState = 'off';
    canvas.dataset.visionBar = '';
    canvas.dataset.visionTarget = '';
    canvas.dataset.visionButtons = '';
    if (opt && opt.vision) opt.vision.layout = null;
    finishCamTiming(canvas, t0);
    return;
  }

  // S16a: apply the rig motion to the whole scene (framing only — sensor overlay and HUD stay fixed)
  // S18b: camViewParams is the single source for this transform; the vision overlay uses the same view.
  const view = camViewParams(w, h, motion, t);
  // P4F: one scale for every person / animal painted in the zoomed scene — height / view.zoom, so the camera
  // zoom (1.50–2.10× on CAM-02..08) no longer enlarges people beyond their real share of the visible frame.
  const figZ = Math.max(0.5, Number(view.zoom) || 1);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(view.roll);
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-w / 2 + (view.panX + view.shx) * w, -h / 2 + (view.panY + view.shy) * h);

  // ── static layers via offscreen cache ──
  const phaseKey = effMode === 'DAY' || effMode === 'PATROL' ? sky.phaseKey : 'x';
  const cacheKey = `${w}x${h}|${effMode}|${phaseKey}|${sky.daylight ? 1 : 0}|${foggy ? 1 : 0}|${rain ? 1 : 0}|${cam.id}`;
  const hadCache = CAM_CACHE.get(canvas);
  const cacheBuilt = !(hadCache && hadCache.key === cacheKey);
  const off = getCamStatic(canvas, w, h, cacheKey, (c) => paintCamStatic(c, w, h, P, sky, { effMode, foggy, wet: rain, cam: cam.id, zone: cam.zone, camWin: cameraWindow(cam), canvas }), camBase.zoom);
  canvas.dataset.camCache = cacheBuilt ? 'build' : 'hit';
  ctx.drawImage(off, 0, 0, w, h);

  // ── sun / moon + light shafts (DAY / PATROL palette; NV/THERMAL keep their sensor look) ──
  if (effMode === 'DAY' || effMode === 'PATROL') {
    if (sky.daylight) {
      const tw = sky.twilight;
      const sx = w * (0.1 + 0.8 * sky.dayP);
      const sy = horizon - Math.sin(Math.PI * sky.dayP) * horizon * 0.78;
      const glowR = Math.max(46, h * 0.2) * (1 + 0.3 * tw);
      const gl = ctx.createRadialGradient(sx, sy, 1, sx, sy, glowR);
      gl.addColorStop(0, withA(P.sun, 0.9));
      gl.addColorStop(0.25, withA(P.sun, 0.32));
      gl.addColorStop(1, withA(P.sun, 0));
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = P.sun;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(9, h * 0.032) * (1 + 0.4 * tw), 0, Math.PI * 2);
      ctx.fill();
      // light shafts fanning from the sun toward the field
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const a0 = Math.PI / 2 + (i - 1.5) * 0.26 + Math.sin(t * 0.1 + i) * 0.03;
        const len = h * 1.15;
        const spread = 0.05 + 0.02 * Math.sin(t * 0.23 + i * 1.7);
        ctx.fillStyle = withA(P.shaft, 0.035 + 0.045 * (1 - sky.sunEl) + 0.05 * tw + 0.015 * Math.sin(t * 0.4 + i));
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(a0 - spread) * len, sy + Math.sin(a0 - spread) * len);
        ctx.lineTo(sx + Math.cos(a0 + spread) * len, sy + Math.sin(a0 + spread) * len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else {
      const mx = w * (0.12 + 0.76 * sky.moonP);
      const my = horizon - sky.moonEl * horizon * 0.7;
      const glowR = Math.max(24, h * 0.09);
      const gl = ctx.createRadialGradient(mx, my, 1, mx, my, glowR);
      gl.addColorStop(0, withA(P.sun, 0.55));
      gl.addColorStop(1, withA(P.sun, 0));
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(mx, my, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = P.sun;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(7, h * 0.022), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = withA(P.skyTop, 0.9);
      ctx.beginPath();
      ctx.arc(mx + 4, my - 2, Math.max(6, h * 0.019), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (effMode === 'THERMAL' && sky.daylight) {
    // thermal sun: a single hot core near the true sun position
    const sx = w * (0.1 + 0.8 * sky.dayP);
    const sy = horizon - Math.sin(Math.PI * sky.dayP) * horizon * 0.78;
    const gl = ctx.createRadialGradient(sx, sy, 1, sx, sy, h * 0.16);
    gl.addColorStop(0, withA(P.hot, 0.95));
    gl.addColorStop(0.3, withA(T.thermalWarm, 0.35));
    gl.addColorStop(1, withA(T.thermalWarm, 0));
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(sx, sy, h * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── clouds (density from real weather) ──
  const cloudCount = storm ? 6 : weather === 'HEAVY_RAIN' ? 5 : weather === 'CLOUDY' ? 4 : 1;
  if (effMode !== 'THERMAL') {
    for (let i = 0; i < cloudCount; i++) {
      const cw = w * (0.16 + prand(i * 4.3) * 0.18);
      const cy = h * (0.06 + prand(i * 6.1) * 0.2);
      const speed = 6 + prand(i * 2.7) * 10;
      const cx = ((prand(i * 8.9) * (w + cw) + t * speed) % (w + cw * 2)) - cw;
      const a = (storm ? 0.3 : weather === 'SUNNY' ? 0.14 : 0.24) * (sky.daylight ? 1 + 0.35 * sky.twilight : 0.55);
      ctx.fillStyle = withA(P.cloud, a);
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.ellipse(cx + (k - 1) * cw * 0.3, cy + (k === 1 ? -cy * 0.12 : 0), cw * 0.42, cw * (k === 1 ? 0.2 : 0.14), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ── drifting fog band (weather / twilight) ──
  if (foggy) {
    const fx = ((t * 7) % 120) - 60;
    const fa = weather === 'HEAVY_RAIN' || storm ? 0.26 : 0.15;
    const fgd = ctx.createLinearGradient(0, horizon - h * 0.06, 0, horizon + span * 0.42);
    fgd.addColorStop(0, withA(P.fog, 0));
    fgd.addColorStop(0.4, withA(P.fog, fa));
    fgd.addColorStop(1, withA(P.fog, 0));
    ctx.fillStyle = fgd;
    ctx.fillRect(0, horizon - h * 0.06, w, span * 0.5);
    ctx.fillStyle = withA(P.fog, fa * 0.55);
    for (let i = 0; i < 3; i++) {
      const bx = ((fx + i * w * 0.42) % (w + 200)) - 100;
      ctx.beginPath();
      ctx.ellipse(bx, horizon + span * (0.06 + i * 0.05), w * 0.24, h * 0.035, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // S15c: floodlight cones from the real LIGHTS relay — painted over the field before the figures.
  paintFloodlights(ctx, w, h, horizon, span, P, T, t, effMode, sky, lightsOn);
  // S16a: PATROL carries its own searchlight that leans with the sweep.
  if (effMode === 'PATROL') paintPatrolBeam(ctx, w, h, horizon, span, motion, !sky.daylight, T);

  // ── livestock targets (count from the real herd) + operator walking the beds ──
  const qty = (state.livestock && Number.isFinite(state.livestock.quantity)) ? state.livestock.quantity : 0;
  const nTargets = Math.max(1, Math.min(4, Math.round(qty / 30)));
  const targets = [];
  for (let i = 0; i < nTargets; i++) {
    const depth = 0.2 + prand(i * 5.1 + 0.7) * 0.34; // 0 near horizon → 1 foreground
    targets.push({
      x: w * (0.3 + prand(i * 3.3 + 1) * 0.44 + 0.06 * Math.sin(t * 0.22 + i * 1.7)),
      y: horizon + span * (depth + 0.022 * Math.sin(t * 0.6 + i * 1.1)),
      r: Math.max(5, h * (0.016 + 0.03 * depth)),
      label: `TRACK ${String(i + 1).padStart(2, '0')}`,
      conf: 0.82 + prand(i * 9.1) * 0.16,
    });
  }
  const workerAwake = sky.hour >= 6 && sky.hour < 22 && cam.zone === 'north'; // P4H: the day worker belongs to the house camera only
  if (workerAwake) {
    const wh = Math.max(6, (h * 0.115) / figZ); // P4F: worker is ~11.5% of the VISIBLE frame at any camera zoom (was 18% × zoom)
    // P4H: the worker walks the paddy-left inner bund (world route CAM01_WORKER_ROUTE in camWalk.js) with the
    // same natural walker as the zone people: ease in/out, stand at each end, turn, foot locked to the distance.
    const wPts = CAM01_WORKER_ROUTE.map(([wx2, wy2]) => isoOnCanvas(wx2, wy2, w, h));
    const wSp = walkerAt(wPts, { t: rm ? 0 : t, ph: 0.4, v: (0.86 * wh) * 0.86, pause: 0.45 });
    const wDistH = wSp.idle ? Math.round((wSp.dist / wh) / 0.86) * 0.86 : wSp.dist / wh;
    const wLook = { hat: 'cap' };
    const wCol = effMode === 'THERMAL' ? withA(P.hot, 0.95) : effMode === 'NV' ? withA(P.hot, 0.85) : withA(P.dark, 0.85);
    const wRim = lightsOn || effMode === 'NV' ? withA(effMode === 'THERMAL' ? P.hot : P.glow, 0.55) : null;
    const wPose = actorPose({
      style: 'worker', x: wSp.x, y: wSp.y, hgt: wh, facing: wSp.facing, strideCycle: 0.86,
      distance: wDistH, idle: wSp.idle, t: rm ? 0.6 : t, reduced: rm, look: wLook, armMode: 'swing',
    });
    paintFigure(ctx, wSp.x, wSp.y, wh, { pose: wPose, color: wCol, shadow: withA(P.shadow, lightsOn ? 0.42 : 0.3), rim: wRim, mode: effMode, P, T, look: wLook });
    const wCore = wPose.anchors.core;
    if (effMode === 'NV') {
      // S73: the worker's retro-reflective vest catches the IR illuminator too
      const ig = ctx.createRadialGradient(wCore.x, wCore.y, 1, wCore.x, wCore.y, wh * 1.9);
      ig.addColorStop(0, withA(T.flash, 0.32));
      ig.addColorStop(1, withA(T.flash, 0));
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.arc(wCore.x, wCore.y, wh * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    if (effMode === 'THERMAL') {
      const wg = ctx.createRadialGradient(wCore.x, wCore.y, 1, wCore.x, wCore.y, wh * 2.2);
      wg.addColorStop(0, withA(T.thermalWarm, 0.5));
      wg.addColorStop(1, withA(T.thermalWarm, 0));
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wCore.x, wCore.y, wh * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // P4D: ambient farm life of the active camera zone — animals + extra walkers on their own routes.
  paintCamLife(ctx, w, h, horizon, span, P, T, t, { zone: cam.zone, mode: effMode, reduced: rm, zoom: figZ });
  paintCamWalkers(ctx, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm, cam.zone, figZ);

  // S15c: live camera event (passerby / visitor / observer / intruder) + rare night egg.
  // S16a: paintCamEvent returns true when the THERMAL-only second heat signature is on screen.
  if (camEvent) {
    const second = paintCamEvent(ctx, camEvent, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm, visitorInfo, figZ);
    canvas.dataset.camSecond = second ? '1' : '0';
  }
  if (camEgg) paintNightEgg(ctx, camEgg, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm, figZ);

  const visionActive = state.ops.containers.VISION.status === 'ACTIVE';
  for (const tg of targets) {
    const glow = ctx.createRadialGradient(tg.x, tg.y, 1, tg.x, tg.y, tg.r * 3.2);
    if (effMode === 'THERMAL') {
      glow.addColorStop(0, withA(P.hot, 0.95));
      glow.addColorStop(0.3, withA(T.thermalWarm, 0.55));
      glow.addColorStop(1, withA(T.thermalWarm, 0));
    } else if (effMode === 'NV') {
      glow.addColorStop(0, withA(P.hot, 0.9));
      glow.addColorStop(0.28, withA(P.glow, 0.5));
      glow.addColorStop(1, withA(P.glow, 0));
    } else if (sky.daylight) {
      glow.addColorStop(0, withA(P.glow, 0.5));
      glow.addColorStop(0.28, withA(P.glow, 0.24));
      glow.addColorStop(1, withA(P.glow, 0));
    } else {
      glow.addColorStop(0, withA(P.glow, 0.3));
      glow.addColorStop(1, withA(P.glow, 0));
    }
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(tg.x, tg.y, tg.r * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = effMode === 'THERMAL' ? withA(P.hot, 0.96) : effMode === 'NV' ? withA(P.hot, 0.88) : withA(P.target, 0.9);
    ctx.beginPath();
    ctx.ellipse(tg.x, tg.y, tg.r, tg.r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    if (visionActive) {
      const bw = tg.r * 3.6;
      const bh = tg.r * 2.9;
      const bx = tg.x - bw / 2;
      const by = tg.y - bh / 2;
      ctx.strokeStyle = withA(P.box, 0.9);
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.setLineDash([]);
      ctx.lineWidth = 2;
      const c = Math.min(8, bw * 0.25);
      for (const [cx, cy, dx, dy] of [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * c, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * c);
        ctx.stroke();
      }
      ctx.font = `9px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      const label = `${tg.label}  ${tg.conf.toFixed(2)}`;
      const tw = ctx.measureText(label).width + 8;
      ctx.fillStyle = withA(P.hudBg, 0.88);
      ctx.fillRect(bx, by - 14, tw, 13);
      ctx.fillStyle = P.hudText;
      ctx.fillText(label, bx + 4, by - 2);
    }
  }

  // ── crosshair ──
  ctx.strokeStyle = withA(P.box, 0.32);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 10, h / 2);
  ctx.lineTo(w / 2 + 10, h / 2);
  ctx.moveTo(w / 2, h / 2 - 10);
  ctx.lineTo(w / 2, h / 2 + 10);
  ctx.stroke();

  // ── radar (top-right) ──
  const rx = w - Math.max(58, Math.min(78, w * 0.11));
  const ry = Math.max(64, Math.min(88, h * 0.16));
  const rr = Math.max(30, Math.min(40, h * 0.085));
  ctx.save();
  ctx.strokeStyle = withA(P.box, sky.daylight && effMode === 'DAY' ? 0.3 : 0.35);
  ctx.lineWidth = 1;
  for (const k of [1, 0.66, 0.33]) {
    ctx.beginPath();
    ctx.arc(rx, ry, rr * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(rx - rr, ry);
  ctx.lineTo(rx + rr, ry);
  ctx.moveTo(rx, ry - rr);
  ctx.lineTo(rx, ry + rr);
  ctx.stroke();
  const ang = (t * 1.3) % (Math.PI * 2);
  ctx.strokeStyle = withA(P.hot, 0.9);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.lineTo(rx + Math.cos(ang) * rr, ry + Math.sin(ang) * rr);
  ctx.stroke();
  ctx.fillStyle = withA(P.box, 0.12);
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.arc(rx, ry, rr, ang - 0.6, ang);
  ctx.closePath();
  ctx.fill();
  for (const tg of targets) {
    const bx = rx + ((tg.x / w) - 0.5) * rr * 1.3;
    const by = ry + ((tg.y - horizon) / span - 0.35) * rr * 1.1;
    const dist = Math.hypot(bx - rx, by - ry);
    if (dist < rr - 2) {
      const blink = 0.5 + 0.5 * Math.sin(t * 4 + tg.conf * 10);
      ctx.fillStyle = withA(P.hot, 0.5 + 0.5 * blink);
      ctx.beginPath();
      ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // S15c: camera event blip on the radar (red for an intruder, amber otherwise).
  if (camEvent) {
    const ex = camEventPoint(camEvent.kind, camEvent.progress).x;
    const bx = rx + (Math.max(0, Math.min(1, ex)) - 0.5) * rr * 1.3;
    const by = ry + (0.1 - 0.35) * rr * 1.1;
    if (Math.hypot(bx - rx, by - ry) < rr - 2) {
      const bl = 0.55 + 0.45 * Math.sin(t * 6);
      ctx.fillStyle = withA(camEvent.kind === 'intruder' ? T.crimson || P.hot : P.box, bl);
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // ── rain streaks + storm lightning ──
  if (rain) {
    // S46/P4G: drop ripples spreading across the iso loop-road puddles (same layout as the cached static paint)
    const puddles = camPuddles(w, h);
    ctx.save();
    ctx.lineWidth = 1;
    for (let i = 0; i < puddles.length; i++) {
      const pd = puddles[i];
      const rings = pd.z > 0.5 ? 2 : 1;
      for (let k = 0; k < rings; k++) {
        const ph = (t * (0.85 + 0.22 * ((i + k) % 3)) + i * 0.37 + k * 0.5) % 1;
        const rx = pd.rx * (0.14 + ph * 0.62);
        const ry = rx * (pd.ry / pd.rx);
        const ox = pd.px + (prand(i * 3.7 + k * 1.9) - 0.5) * pd.rx * 0.5;
        ctx.strokeStyle = withA(P.puddleHi, 0.5 * (1 - ph));
        ctx.beginPath();
        ctx.ellipse(ox, pd.py, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    const count = storm ? 120 : 76;
    ctx.strokeStyle = withA(P.rain, storm ? 0.42 : 0.3);
    ctx.lineWidth = 1;
    for (let i = 0; i < count; i++) {
      const rx0 = prand(i * 2.7 + 0.3) * (w + 80) - 40;
      const speed = 14 + prand(i * 5.1) * 16;
      const y = ((prand(i * 9.3) * h + frameIdx * speed) % (h + 40)) - 20;
      const len = 10 + prand(i * 3.3) * 14;
      const slant = storm ? 0.45 : 0.28;
      ctx.beginPath();
      ctx.moveTo(rx0 + y * slant, y);
      ctx.lineTo(rx0 + (y + len) * slant, y + len);
      ctx.stroke();
    }
    const fl = rm ? null : camLightning(t); // S15b: four deterministic strike styles, one per ~2.6 s cycle
    if (fl) {
      ctx.fillStyle = withA(T.flash, fl.alpha);
      ctx.fillRect(0, 0, w, h);
      if (fl.kind === 'sheet') {
        // Soft canopy glow instead of a bolt.
        const g = ctx.createLinearGradient(0, 0, 0, horizon);
        g.addColorStop(0, withA(T.flash, Math.min(0.5, fl.alpha * 2.6)));
        g.addColorStop(1, withA(T.flash, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, horizon);
      } else if (fl.kind === 'distant') {
        // Low horizon flicker behind the treeline.
        const g = ctx.createLinearGradient(0, horizon * 0.35, 0, horizon);
        g.addColorStop(0, withA(T.flash, 0));
        g.addColorStop(1, withA(T.flash, Math.min(0.4, fl.alpha * 3.4)));
        ctx.fillStyle = g;
        ctx.fillRect(0, horizon * 0.35, w, horizon * 0.65);
      }
      if (fl.bolt) {
        const bx = w * fl.x;
        const flake = Math.floor(t * 2.2);
        ctx.strokeStyle = withA(T.flash, fl.kind === 'double' ? 0.6 : 0.85);
        ctx.lineWidth = fl.kind === 'double' ? 1.4 : 1.8;
        const drawBolt = (x0, y0, x1, y1, depth) => {
          ctx.beginPath();
          let ly = y0;
          let lx = x0;
          ctx.moveTo(lx, ly);
          const steps = 6;
          while (ly < y1) {
            lx += (prand(ly * 0.13 + x0 * 0.01 + flake) - 0.5) * (x1 - x0) * 0.6;
            ly += (y1 - y0) / steps;
            ctx.lineTo(Math.max(x0 - w * 0.06, Math.min(x0 + w * 0.06, lx)), ly);
          }
          ctx.stroke();
          if (depth > 0) {
            // One small fork branching off the main channel (varies per cycle).
            const branchAt = 0.45 + prand(flake * 3.1 + x0) * 0.3;
            const by = y0 + (y1 - y0) * branchAt;
            const bx0 = x0 + (prand(flake * 1.7) - 0.5) * w * 0.02;
            const dir = prand(flake * 5.3 + 1.1) > 0.5 ? 1 : -1;
            drawBolt(bx0, by, x0 + dir * w * 0.09, by + (y1 - y0) * (0.2 + branchAt * 0.15), depth - 1);
          }
        };
        drawBolt(bx, 0, bx, horizon * 0.9, 1);
      }
    }
  }

  // S16a: end of the rig transform — sensor overlay, playback chrome and crisis frame stay fixed
  ctx.restore();

  // ── mode sensor look: NV depth tint + scanlines + vignette / THERMAL bloom + scanlines / DAY vignette ──
  if (effMode === 'NV') {
    // S46: depth tint — pale IR haze at the horizon, deep green foreground, stronger corners
    const dg = ctx.createLinearGradient(0, 0, 0, h);
    dg.addColorStop(0, withA(T.nightSkyBottom, 0.14));
    dg.addColorStop(0.5, withA(P.fog, 0.18));
    dg.addColorStop(0.58, withA(T.nightGroundTop, 0.05));
    dg.addColorStop(1, withA(T.nightDark, 0.46));
    ctx.fillStyle = dg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = withA(T.nightDark, 0.1);
    for (let y = (frameIdx % 4) * 1.5; y < h; y += 6) ctx.fillRect(0, y, w, 1);
    const vg = ctx.createRadialGradient(w / 2, h * 0.46, h * 0.26, w / 2, h * 0.5, h);
    vg.addColorStop(0, withA(T.nightDark, 0));
    vg.addColorStop(0.66, withA(T.nightDark, 0.3));
    vg.addColorStop(1, withA(T.nightDark, 0.74));
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    // S73: IR illuminator pool — the camera's own IR lamp lights the centre and falls off fast
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const irg = ctx.createRadialGradient(w * 0.5, h * 0.56, h * 0.04, w * 0.5, h * 0.56, h * 0.7);
    irg.addColorStop(0, withA(T.flash, 0.1));
    irg.addColorStop(0.5, withA(T.flash, 0.035));
    irg.addColorStop(1, withA(T.flash, 0));
    ctx.fillStyle = irg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (effMode === 'THERMAL') {
    ctx.fillStyle = withA(T.thermalBg, 0.14);
    for (let y = (frameIdx % 4) * 1.5; y < h; y += 6) ctx.fillRect(0, y, w, 1);
    const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.95);
    vg.addColorStop(0, withA(T.thermalBg, 0));
    vg.addColorStop(1, withA(T.thermalBg, 0.6));
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  } else {
    const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.45, w / 2, h / 2, h * 1.05);
    vg.addColorStop(0, withA(T.darkFade, 0));
    vg.addColorStop(1, withA(T.darkFade, 0.32));
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  // ── sensor noise (frozen under reduce motion) ──
  for (let i = 0; i < 64; i++) {
    const x = prand(i * 3.1 + frameIdx * 0.53) * w;
    const y = prand(i * 7.7 + frameIdx * 0.71) * h;
    ctx.fillStyle = withA(effMode === 'NV' ? P.hot : P.glow, 0.03 + prand(i + frameSafe(rm ? 0 : nowMs)) * 0.05);
    ctx.fillRect(x, y, 1.4, 1.4);
  }

  // S73: rain on the lens (wet edge blur + sliding droplets) sits on the glass, over the scene and sensor look.
  if (rain) paintLensRain(ctx, w, h, T, effMode, t, rm, storm);
  // S16a: detection punch flash (the sensor kicks when the camera snaps onto motion) + clip playback chrome.
  if (motion.punch > 0.02) {
    ctx.fillStyle = withA(effMode === 'THERMAL' ? T.thermalHot : T.flash, 0.16 * motion.punch);
    ctx.fillRect(0, 0, w, h);
  }
  if (clip) paintPlaybackOverlay(ctx, w, h, clip, camEvent.progress, T);
  // S18b: AI VISION overlay (bar, target box, dock buttons) on top of the scene + playback chrome.
  if (opt && opt.vision) {
    const targets = visionTargets(state, { w, h, t, clip: clip ? { ev: clip.ev, progress: camEvent.progress } : null });
    drawVisionOverlay(ctx, w, h, opt.vision, targets, view, T, nowMs, !!clip, rm);
    const L = opt.vision.layout;
    canvas.dataset.visionState = !targets.length ? 'off' : opt.vision.selectedId ? 'selected' : opt.vision.armed ? 'armed' : 'idle';
    canvas.dataset.visionBar = L && L.bar ? `${Math.round(L.bar.x)},${Math.round(L.bar.y)},${Math.round(L.bar.w)},${Math.round(L.bar.h)}` : '';
    canvas.dataset.visionTarget = opt.vision.selectedId || '';
    canvas.dataset.visionButtons = L ? L.buttons.map((b) => b.id).join(',') : '';
  }
  if (crisis) {
    drawCrisisOverlay(ctx, w, h, t, crisis, T);
    // S73: while an incident is live the uplink degrades — macroblock banding, tear lines, seconds OSD.
    paintIncidentFeed(ctx, w, h, T, clockMin, rm ? 0.6 : nowMs / 1000, t, rm, effMode);
  }
  finishCamTiming(canvas, t0, cacheBuilt);
}

/** Rolling frame-time meter (dataset.camMs / dataset.camMsAvg) for the QA budget check.
 * A static-cache rebuild (one-time work when mode/phase/weather changes) still reports its raw
 * ms in dataset.camMs, but restarts the per-frame rolling average so it does not skew it. */
function finishCamTiming(canvas, t0, cacheBuilt = false) {
  const ms = performance.now() - t0;
  if (cacheBuilt) {
    canvas.__camAvg = 0;
  } else {
    const prev = Number(canvas.__camAvg) || 0;
    const avg = prev ? prev * 0.9 + ms * 0.1 : ms;
    canvas.__camAvg = avg;
    canvas.dataset.camMsAvg = avg.toFixed(2);
  }
  canvas.dataset.camMs = ms.toFixed(2);
}

/** Crisis-specific CAM-01 overlays: driven by the active crisis id. */
function drawCrisisOverlay(ctx, w, h, t, crisis, T) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 6);
  if (crisis === 'storm_outage') {
    // red alert frame + storm lightning flash
    ctx.strokeStyle = withA(T.alert, 0.55 + 0.35 * pulse);
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = withA(T.alert, 0.08 + 0.08 * pulse);
    ctx.fillRect(0, 0, w, h);
    const flash = Math.sin(t * 2.3) * Math.sin(t * 7.1) > 0.72 ? 0.28 : 0;
    if (flash > 0) {
      ctx.fillStyle = withA(T.flash, flash);
      ctx.fillRect(0, 0, w, h);
    }
  } else if (crisis === 'thermal_spike') {
    // orange heat haze: warm overlay + drifting shimmer bars
    ctx.fillStyle = withA(T.heat, 0.12 + 0.05 * pulse);
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = withA(T.heat, 0.22);
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = ((t * 26 + i * h * 0.17) % (h + 20)) - 10;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.33, y + 10 * Math.sin(t * 2 + i), w * 0.66, y - 10 * Math.sin(t * 2 + i), w, y + 4 * Math.sin(t + i));
      ctx.stroke();
    }
    ctx.strokeStyle = withA(T.heat, 0.45 + 0.3 * pulse);
    ctx.lineWidth = 4;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  } else if (crisis === 'service_crash') {
    // signal degraded: horizontal glitch bands + dark flicker
    const bands = 7;
    for (let i = 0; i < bands; i++) {
      const seedN = Math.floor(t * 9) + i * 13;
      const y = prand(seedN) * h;
      const bh = 2 + prand(seedN + 3) * 14;
      ctx.fillStyle = withA(T.glitch, 0.08 + prand(seedN + 5) * 0.16);
      ctx.fillRect(0, y, w, bh);
      const shift = (prand(seedN + 7) - 0.5) * 36;
      ctx.drawImage(ctx.canvas, 0, y * (ctx.canvas.height / h), ctx.canvas.width, bh * (ctx.canvas.height / h), shift, y, w, bh);
    }
    if (Math.sin(t * 17) > 0.86) {
      ctx.fillStyle = withA(T.darkFade, 0.45);
      ctx.fillRect(0, 0, w, h);
    }
    ctx.strokeStyle = withA(T.alert2, 0.4 + 0.25 * pulse);
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  } else if (crisis === 'battery_thermal') {
    // red overheat pulse + rising heat from the bottom
    const g = ctx.createLinearGradient(0, h * 0.45, 0, h);
    g.addColorStop(0, withA(T.alert, 0));
    g.addColorStop(1, withA(T.alert, 0.3 + 0.12 * pulse));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = withA(T.alert, 0.6 + 0.35 * pulse);
    ctx.lineWidth = 5;
    ctx.strokeRect(3.5, 3.5, w - 7, h - 7);
  } else if (crisis === 'perimeter_breach') {
    // amber motion-detection box sweeping across the yard + alert frame
    const bx = w * (0.18 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.9)));
    const by = h * 0.58 + Math.sin(t * 1.7) * 8;
    const bw = w * 0.16;
    const bh = h * 0.18;
    ctx.strokeStyle = withA(T.amber, 0.7 + 0.3 * pulse);
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(bx - bw / 2, by - bh / 2, bw, bh);
    ctx.setLineDash([]);
    ctx.fillStyle = withA(T.amber, 0.85);
    ctx.font = `10px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`MOTION ${(0.72 + 0.26 * pulse).toFixed(2)}`, bx - bw / 2, by - bh / 2 - 4);
    ctx.strokeStyle = withA(T.amber, 0.5 + 0.3 * pulse);
    ctx.lineWidth = 4;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  } else if (crisis === 'sensor_drift') {
    // unsynced readings: thin horizontal static lines + amber flicker
    for (let i = 0; i < 10; i++) {
      const y = prand(Math.floor(t * 5) + i * 7) * h;
      ctx.fillStyle = withA(T.amber, 0.05 + prand(i + Math.floor(t * 5)) * 0.09);
      ctx.fillRect(0, y, w, 1.5);
    }
    if (Math.sin(t * 11) > 0.82) {
      ctx.fillStyle = withA(T.amber, 0.08);
      ctx.fillRect(0, 0, w, h);
    }
    ctx.strokeStyle = withA(T.amber, 0.35 + 0.25 * pulse);
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  } else if (crisis === 'supply_freeze') {
    // cold blue vignette: supply route cut, stores held
    const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, h * 0.85);
    g.addColorStop(0, withA(T.cold, 0));
    g.addColorStop(1, withA(T.cold, 0.22 + 0.1 * pulse));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = withA(T.cold, 0.45 + 0.25 * pulse);
    ctx.lineWidth = 4;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  } else if (crisis === 'blight_outbreak') {
    // sickly green patches drifting over the beds + amber watch frame
    for (let i = 0; i < 5; i++) {
      const px = w * (0.1 + prand(i * 3.1 + Math.floor(t * 0.4)) * 0.8);
      const py = h * (0.6 + prand(i * 5.7 + Math.floor(t * 0.4)) * 0.3);
      const pr = Math.max(16, h * 0.07) * (0.8 + prand(i * 2.3) * 0.6);
      const g = ctx.createRadialGradient(px, py, 1, px, py, pr);
      g.addColorStop(0, withA(T.blight, 0.28 + 0.1 * pulse));
      g.addColorStop(1, withA(T.blight, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = withA(T.amber, 0.45 + 0.3 * pulse);
    ctx.lineWidth = 4;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  }
}

function frameSafe(nowMs) {
  return Math.floor(nowMs / 80) * 0.13;
}

export { roundRect };
