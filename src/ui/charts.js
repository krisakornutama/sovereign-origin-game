// src/ui/charts.js — Canvas 2D renderers: 24h energy charts, SOC/load trend, procedural CCTV.
// All colours come from CSS custom properties (see styles/tokens.css) via the Canvas Theme Bridge.
// Each draw reads the canvas' CSS size and scales for devicePixelRatio.

import { dayOf, fmtHM, hourOf, isDaylightClock } from '../util.js';
import { t } from '../i18n.js';
import { easeOutCubic, reducedMotion } from './motion.js';
import { camEventAt, nightEggAt, floodlit, camMotion, camEventPoint, camViewParams, camProject } from '../camera.js';
import { activeVisitor, visitorForEvent, visitorClueAt } from '../visitors.js';
import { visionTargets } from '../cameraVision.js';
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

/** Perspective road half-width at a ground y (shared by static road paint + live puddles). */
function camRoadHalf(w, horizon, span, y) {
  return w * (0.035 + 0.205 * clamp01((y - horizon) / span));
}

/** Deterministic wet-road puddle layout (same positions for static paint + live rain ripples). */
function camPuddles(w, horizon, span) {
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

const CAM_CACHE = new WeakMap();

/** Offscreen cache for the static layers (sky, stars, mountains, ground, beds, buildings, fence). */
function getCamStatic(canvas, w, h, key, paint) {
  const e = CAM_CACHE.get(canvas);
  if (e && e.key === key && e.off.width === canvas.width && e.off.height === canvas.height) {
    return e.off;
  }
  const off = document.createElement('canvas');
  off.width = canvas.width;
  off.height = canvas.height;
  const c = off.getContext('2d');
  const dpr = canvas.width / w;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  paint(c);
  CAM_CACHE.set(canvas, { key, off });
  return off;
}

function paintCamStatic(c, w, h, P, sky, opt) {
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

/** A stylised person silhouette with a soft ground shadow. */
function paintFigure(ctx, x, y, hgt, o) {
  const { color, shadow, stride = 0, crouch = false, alpha = 1, rim = null, armRaise = 0, mode = 'DAY', P, T } = o;
  const hh = hgt * (crouch ? 0.72 : 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  // ground shadow (moves with the figure)
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(x - hh * 0.12, y + 1, hh * (crouch ? 0.56 : 0.36), hh * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  // thermal bloom behind hot bodies
  if (mode === 'THERMAL') {
    const g = ctx.createRadialGradient(x, y - hh * 0.5, 1, x, y - hh * 0.5, hh * 1.5);
    g.addColorStop(0, withA(T.thermalWarm, 0.55));
    g.addColorStop(1, withA(T.thermalWarm, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y - hh * 0.5, hh * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  // legs (stride swings ±)
  const legY = y;
  const hipY = y - hh * (crouch ? 0.32 : 0.44);
  ctx.lineWidth = Math.max(2, hh * 0.11);
  ctx.beginPath();
  ctx.moveTo(x, hipY);
  ctx.lineTo(x + stride * hh * 0.16, legY);
  ctx.moveTo(x, hipY);
  ctx.lineTo(x - stride * hh * 0.16, legY - Math.abs(stride) * hh * 0.03);
  ctx.stroke();
  // torso
  const torsoH = hh * (crouch ? 0.34 : 0.36);
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x - hh * 0.13, hipY - torsoH, hh * 0.26, torsoH + hh * 0.04, hh * 0.08) : ctx.rect(x - hh * 0.13, hipY - torsoH, hh * 0.26, torsoH);
  ctx.fill();
  // arms
  ctx.lineWidth = Math.max(1.6, hh * 0.075);
  ctx.beginPath();
  ctx.moveTo(x - hh * 0.11, hipY - torsoH * 0.78);
  ctx.lineTo(x - hh * (crouch ? 0.3 : 0.2) - stride * hh * 0.06, hipY - torsoH * 0.1 - armRaise * hh * 0.2);
  ctx.moveTo(x + hh * 0.11, hipY - torsoH * 0.78);
  ctx.lineTo(x + hh * (crouch ? 0.32 : 0.2) + stride * hh * 0.06, hipY - torsoH * 0.14 - armRaise * hh * 0.55);
  ctx.stroke();
  // head
  const headY = hipY - torsoH - hh * 0.1;
  ctx.beginPath();
  ctx.arc(x + (crouch ? hh * 0.06 : 0), headY, hh * (crouch ? 0.13 : 0.15), 0, Math.PI * 2);
  ctx.fill();
  if (rim) {
    // rim highlight when a floodlight catches the silhouette
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x + (crouch ? hh * 0.06 : 0), headY, hh * (crouch ? 0.13 : 0.15), -1.9, -0.5);
    ctx.stroke();
  }
  ctx.restore();
}

/** Floodlight cones + ground pools from the real LIGHTS relay (left mast + guard-shed lamp). */
function paintFloodlights(ctx, w, h, horizon, span, P, T, t, effMode, sky, lightsOn) {
  if (!lightsOn) return;
  const night = !sky.daylight;
  const strength = night ? 1 : 0.32;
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
function paintEyeShine(ctx, x, y, hgt, crouch, P, T, effMode, rim, rm, t) {
  if (effMode === 'THERMAL') return;
  const hh = hgt * (crouch ? 0.72 : 1);
  const headX = x + (crouch ? hh * 0.06 : 0);
  const headY = y - hh * (crouch ? 0.32 : 0.44) - hh * (crouch ? 0.34 : 0.36) - hh * 0.1;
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
function paintVisitorClue(ctx, clue, p, x, y, hh, P, T, effMode, rim, body, rm, mo) {
  const a = clamp01((p - clue.at) / 0.06);
  if (a <= 0) return;
  const glow = withA(effMode === 'NV' || effMode === 'THERMAL' ? P.hot : rim || P.glow, 0.85 * a);
  const warm = withA(T.amber || T.flash, 0.9 * a);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.lineCap = 'round';
  const headY = y - hh * 0.9;
  // pop ring so a newly revealed clue catches the eye
  const since = clamp01((p - clue.at) / 0.12);
  if (since < 1) {
    ctx.strokeStyle = withA(T.amber || T.flash, (1 - since) * 0.9);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y - hh * 1.25, hh * (0.14 + since * 0.35), 0, Math.PI * 2);
    ctx.stroke();
  }
  if (clue.id === 'feed') {
    // feed scattered from an outstretched hand in little warm arcs + a feed bowl on the ground
    ctx.fillStyle = warm;
    const hx = x - hh * 0.26;
    const hy = y - hh * 0.56;
    for (let k = 0; k < 7; k++) {
      const q = (rm ? 0.5 : (mo * 0.9 + k * 0.143) % 1 + k * 0.08) % 1;
      const gx = hx - hh * (0.25 + q * 0.85) + (k - 3) * hh * 0.04;
      const gy = hy + (y - hy) * q * q + q * hh * 0.1;
      ctx.beginPath();
      ctx.arc(gx, gy, Math.max(1.3, hh * 0.032), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = glow;
    ctx.lineWidth = Math.max(1.2, hh * 0.03);
    ctx.beginPath();
    ctx.arc(x - hh * 0.62, y - hh * 0.02, hh * 0.15, Math.PI, 0);
    ctx.stroke();
  } else if (clue.id === 'help') {
    // arm stretched forward, open palm, pulsing ring
    const sx = x + hh * 0.11;
    const sy = y - hh * 0.62;
    const px = x + hh * 0.5;
    const py = y - hh * 0.72;
    ctx.strokeStyle = withA(effMode === 'NV' || effMode === 'THERMAL' ? P.hot : rim || body, 0.95 * a);
    ctx.lineWidth = Math.max(1.8, hh * 0.07);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(px, py, hh * 0.1, 0, Math.PI * 2);
    ctx.fill();
    const ring = rm ? 0.4 : (mo * 1.6) % 1;
    ctx.strokeStyle = withA(T.amber || T.flash, (1 - ring) * 0.8 * a);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, hh * (0.12 + ring * 0.22), 0, Math.PI * 2);
    ctx.stroke();
  } else if (clue.id === 'scout') {
    // shifty gaze: dashed sightline sweeping toward the gate / camera + an eye glyph beside the head
    const ex = x + hh * 0.1;
    const ey = headY;
    const look = rm ? 0.5 : 0.5 + 0.5 * Math.sin(mo * 2.4);
    const tx = x + hh * (0.5 + look * 0.5);
    const ty = y - hh * (0.5 - look * 0.2);
    ctx.strokeStyle = glow;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    const gx = x - hh * 0.55;
    const gy = headY - hh * 0.1;
    ctx.strokeStyle = warm;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(gx, gy, hh * 0.19, hh * 0.105, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(gx + (look - 0.5) * hh * 0.14, gy, hh * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw the live camera event figure. Returns true when the THERMAL-only second heat signature
 * was painted (the hidden accomplice behind the intruder), false otherwise.
 * S16c: `vinfo` carries the visitor persona look + clue schedule for visitor events (live or clip).
 */
function paintCamEvent(ctx, ev, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm, vinfo = null) {
  const night = !sky.daylight;
  const body =
    effMode === 'THERMAL' ? withA(P.hot, 0.96) : effMode === 'NV' ? withA(P.hot, 0.92) : night ? withA(P.star, 0.5) : withA(P.dark, 0.92);
  const shadow = effMode === 'THERMAL' ? withA(P.dark, 0.4) : withA(P.shadow, lightsOn ? 0.5 : 0.34);
  const rim = lightsOn || effMode === 'NV' ? withA(effMode === 'THERMAL' ? P.hot : P.glow, 0.85) : null;
  const p = ev.progress;
  const mo = rm ? 0.4 : t; // reduce motion freezes the limb motion at a neutral pose
  const pt = camEventPoint(ev.kind, p);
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
      const back = camEventPoint('intruder', Math.max(0, p - 0.17));
      const sx = back.x * w + w * 0.045;
      const sy = horizon + (back.y - 0.07) * span;
      const pulse = rm ? 0.8 : 0.72 + 0.28 * Math.sin(t * 2.6);
      paintFigure(ctx, sx, sy, h * 0.064, {
        color: withA(T.thermalWarm, 0.9 * pulse),
        shadow: withA(P.dark, 0.35),
        stride: 0,
        crouch: true,
        armRaise: 0.15,
        mode: effMode,
        P,
        T,
        rim: withA(T.thermalHot, 0.7 * pulse),
      });
      second = true;
    }
  }

  if (ev.kind === 'passerby') {
    const x = pt.x * w;
    const y = horizon + pt.y * span;
    const hgt = h * 0.07;
    paintFigure(ctx, x, y, hgt, { color: body, shadow, stride: rm ? 0.2 : Math.sin(mo * 6.5 + p * 24), armRaise: 0, mode: effMode, P, T, rim });
    // small haversack / bundle so a passer-by reads differently from the operator
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x + h * 0.022, y - h * 0.075, h * 0.022, h * 0.03, 2) : ctx.rect(x + h * 0.022, y - h * 0.075, h * 0.022, h * 0.03);
    ctx.fill();
    paintEyeShine(ctx, x, y, hgt, false, P, T, effMode, rim, rm, mo);
  } else if (ev.kind === 'visitor') {
    const x = pt.x * w;
    const y = horizon + pt.y * span;
    const hgt = h * 0.085;
    const wave = rm ? 0.3 : 0.5 + 0.5 * Math.sin(mo * 4.2);
    let clueNow = null;
    if (vinfo && Array.isArray(vinfo.clues)) {
      for (const c of vinfo.clues) if (p >= c.at) clueNow = c;
    }
    const arm = clueNow && clueNow.id === 'help' ? 0.85 : p > 0.25 && p < 0.8 ? wave : 0;
    paintFigure(ctx, x, y, hgt, { color: body, shadow, stride: 0, armRaise: arm, mode: effMode, P, T, rim });
    if (vinfo) paintVisitorLook(ctx, x, y, hgt, vinfo.look, body, P, T, effMode, rim);
    if (clueNow) paintVisitorClue(ctx, clueNow, p, x, y, hgt, P, T, effMode, rim, body, rm, mo);
    if (effMode === 'NV') {
      // a bottle / metal buckle catches the IR illuminator
      ctx.fillStyle = withA(T.flash, 0.9);
      ctx.fillRect(x - hgt * 0.12, y - hgt * 0.42, 2.2, 2.2);
    }
    paintEyeShine(ctx, x, y, hgt, false, P, T, effMode, rim, rm, mo);
  } else if (ev.kind === 'observer') {
    const x = pt.x * w;
    const y = horizon + pt.y * span;
    paintFigure(ctx, x, y, h * 0.075, { color: body, shadow, stride: 0, armRaise: 0.18, mode: effMode, P, T, rim });
    // glint of raised optics (binoculars) — blinks slowly
    const gy = y - h * 0.075 * 0.93;
    const gl = rm ? 0.7 : 0.35 + 0.65 * Math.abs(Math.sin(mo * 1.3 + p * 6));
    ctx.fillStyle = withA(effMode === 'NV' || effMode === 'THERMAL' ? P.hot : T.flash, gl);
    ctx.fillRect(x + h * 0.012, gy - 1, 3, 2);
    ctx.fillRect(x + h * 0.022, gy - 1, 3, 2);
    paintEyeShine(ctx, x, y, h * 0.075, false, P, T, effMode, rim, rm, mo);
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
    const hgt = h * 0.07;
    paintFigure(ctx, x, y, hgt, { color: body, shadow, stride: rm ? 0 : Math.sin(mo * 9.5 + p * 30), crouch: true, armRaise: 0.1, mode: effMode, P, T, rim });
    // the intruder carries a long tool/pry-bar that catches the light
    ctx.strokeStyle = withA(rim || body, 0.85);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + h * 0.03, y - h * 0.03);
    ctx.lineTo(x + h * 0.055, y - h * 0.055);
    ctx.stroke();
    paintEyeShine(ctx, x, y, hgt, true, P, T, effMode, rim, rm, mo);
  }
  return second;
}

/** Rare night easter eggs: eyes at the fence, a lamp in the greenhouse, a figure by the shed. */
function paintNightEgg(ctx, egg, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm) {
  if (sky.daylight) return;
  const mo = rm ? 0 : t;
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
    const ghH = h * 0.15;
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
    paintFigure(ctx, x, y, h * 0.085, { color: col, shadow: withA(P.shadow, 0.4), stride: 0, armRaise: 0, mode: effMode, P, T, rim: lightsOn ? withA(P.glow, 0.9) : null });
    // a faint pale glint where the face should be — enough to make the player look twice
    ctx.fillStyle = withA(T.flash, rm ? 0.5 : 0.25 + 0.35 * Math.abs(Math.sin(mo * 0.7)));
    ctx.fillRect(x - 1, y - h * 0.085 * 0.9, 2, 2);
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
function P_hudText(T) {
  return T.hudText || T.nightHudText || T.dayHudText || T.cyberCyan || '#e6f6ff';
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
  // S16a: camera head motion — hand-held drift + autofocus, PATROL sweep, motion-lock zoom + detection punch, storm shake
  const motion = camMotion({ t, mode: effMode, daylight: sky.daylight, storm, event: camEvent, reduced: rm, seed: worldSeed });

  canvas.dataset.camMode = effMode;
  canvas.dataset.camRequested = String(mode || 'AUTO').toUpperCase();
  canvas.dataset.camPhase = sky.daylight ? 'day' : 'night';
  canvas.dataset.camHour = sky.hour.toFixed(2);
  canvas.dataset.camWeather = String(weather);
  canvas.dataset.camCrisis = crisis || '';
  canvas.dataset.camSun = sky.sunEl.toFixed(3);
  canvas.dataset.camReduced = rm ? '1' : '0';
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
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(view.roll);
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-w / 2 + (view.panX + view.shx) * w, -h / 2 + (view.panY + view.shy) * h);

  // ── static layers via offscreen cache ──
  const phaseKey = effMode === 'DAY' || effMode === 'PATROL' ? sky.phaseKey : 'x';
  const cacheKey = `${w}x${h}|${effMode}|${phaseKey}|${sky.daylight ? 1 : 0}|${foggy ? 1 : 0}|${rain ? 1 : 0}`;
  const hadCache = CAM_CACHE.get(canvas);
  const cacheBuilt = !(hadCache && hadCache.key === cacheKey);
  const off = getCamStatic(canvas, w, h, cacheKey, (c) => paintCamStatic(c, w, h, P, sky, { effMode, foggy, wet: rain }));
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
  const workerAwake = sky.hour >= 6 && sky.hour < 22;
  if (workerAwake) {
    const wx = w * (0.3 + 0.09 * Math.sin(t * 0.14));
    const wy = horizon + span * 0.42;
    const wh = Math.max(10, h * 0.052);
    ctx.fillStyle = effMode === 'THERMAL' ? withA(P.hot, 0.95) : effMode === 'NV' ? withA(P.hot, 0.85) : withA(P.dark, 0.85);
    ctx.beginPath();
    ctx.arc(wx, wy - wh, wh * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(wx - wh * 0.2, wy - wh * 0.72, wh * 0.4, wh * 0.62);
    if (effMode === 'THERMAL') {
      const wg = ctx.createRadialGradient(wx, wy - wh * 0.5, 1, wx, wy - wh * 0.5, wh * 2.2);
      wg.addColorStop(0, withA(T.thermalWarm, 0.5));
      wg.addColorStop(1, withA(T.thermalWarm, 0));
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wx, wy - wh * 0.5, wh * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // S15c: live camera event (passerby / visitor / observer / intruder) + rare night egg.
  // S16a: paintCamEvent returns true when the THERMAL-only second heat signature is on screen.
  if (camEvent) {
    const second = paintCamEvent(ctx, camEvent, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm, visitorInfo);
    canvas.dataset.camSecond = second ? '1' : '0';
  }
  if (camEgg) paintNightEgg(ctx, camEgg, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm);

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
    // S46: drop ripples spreading across the wet-road puddles (same layout as the cached static paint)
    const puddles = camPuddles(w, horizon, span);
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
  if (crisis) drawCrisisOverlay(ctx, w, h, t, crisis, T);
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
