// src/ui/charts.js — Canvas 2D renderers: 24h energy charts, SOC/load trend, procedural CCTV.
// Everything is drawn from live state (no static images). Each draw reads the canvas'
// CSS size and scales for devicePixelRatio.

import { dayOf, fmtHM, hourOf, isDaylightClock } from '../util.js';
import { rgba } from './dom.js';

const MONO = '"JetBrains Mono", "Cascadia Mono", Consolas, monospace';
const C = {
  amber: '#f59e0b',
  amber2: '#fbbf24',
  cyan: '#22d3ee',
  cyanDim: '#0891b2',
  emerald: '#34d399',
  emeraldDim: '#059669',
  grid: 'rgba(255,255,255,0.055)',
  axis: '#5e7088',
  text: '#93a4b8',
};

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

/**
 * 24h Solar vs Load chart with an SOC overlay on the right axis (ENERGY tab).
 */
export function drawPowerChart(canvas, history) {
  const g = prepCanvas(canvas);
  if (!g || !history || history.length < 2) return;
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
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y + 0.5);
    ctx.lineTo(padL + pw, y + 0.5);
    ctx.stroke();
    const wVal = maxW * (1 - i / rows);
    ctx.fillStyle = C.axis;
    ctx.textAlign = 'right';
    ctx.fillText(`${(wVal / 1000).toFixed(1)}kW`, padL - 6, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4f8f7c';
    ctx.fillText(`${Math.round(100 * (1 - i / rows))}%`, padL + pw + 6, y);
  }
  // x ticks
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const t of xTicks(t0, t1, 6)) {
    const x = X(t);
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.beginPath();
    ctx.moveTo(x + 0.5, padT);
    ctx.lineTo(x + 0.5, padT + ph);
    ctx.stroke();
    ctx.fillStyle = C.axis;
    ctx.fillText(fmtTick(t), Math.min(Math.max(x, padL + 22), padL + pw - 22), padT + ph + 6);
  }

  // solar area + line
  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, pw, ph);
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
  grad.addColorStop(0, rgba(C.amber, 0.34));
  grad.addColorStop(1, rgba(C.amber, 0.02));
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  history.forEach((p, i) => {
    const x = X(p.t);
    const y = Y(p.solarW);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = C.amber2;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // load line (smoothed 7-sample moving average to remove freezer thermostat sawtooth)
  ctx.beginPath();
  history.forEach((p, i) => {
    const x = X(p.t);
    const y = Y(loadSeries[i]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // SOC line (right axis)
  ctx.beginPath();
  history.forEach((p, i) => {
    const x = X(p.t);
    const y = Ys(p.soc);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = C.emerald;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // end markers
  const last = history[history.length - 1];
  const marks = [
    { y: Y(last.solarW), c: C.amber2 },
    { y: Y(loadSeries[loadSeries.length - 1]), c: C.cyan },
    { y: Ys(last.soc), c: C.emerald },
  ];
  for (const m of marks) {
    ctx.beginPath();
    ctx.arc(X(last.t), m.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = m.c;
    ctx.fill();
  }
}

/**
 * 24h SOC (emerald, left 0-100%) + Load (cyan area, right kW) chart for COMMAND.
 */
export function drawSocLoadChart(canvas, history) {
  const g = prepCanvas(canvas);
  if (!g || !history || history.length < 2) return;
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
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y + 0.5);
    ctx.lineTo(padL + pw, y + 0.5);
    ctx.stroke();
    ctx.fillStyle = '#4f9c84';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(100 * (1 - i / rows))}%`, padL - 6, y);
    ctx.fillStyle = C.axis;
    ctx.textAlign = 'left';
    ctx.fillText(`${(maxW * (1 - i / rows) / 1000).toFixed(1)}kW`, padL + pw + 6, y);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const t of xTicks(t0, t1, 6)) {
    const x = X(t);
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.beginPath();
    ctx.moveTo(x + 0.5, padT);
    ctx.lineTo(x + 0.5, padT + ph);
    ctx.stroke();
    ctx.fillStyle = C.axis;
    ctx.fillText(fmtTick(t), Math.min(Math.max(x, padL + 22), padL + pw - 22), padT + ph + 6);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, pw, ph);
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
  lg.addColorStop(0, rgba(C.cyan, 0.22));
  lg.addColorStop(1, rgba(C.cyan, 0.01));
  ctx.fillStyle = lg;
  ctx.fill();
  ctx.beginPath();
  history.forEach((p, i) => {
    const x = X(p.t);
    const y = Yw(loadSeries[i]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = rgba(C.cyan, 0.85);
  ctx.lineWidth = 1.5;
  ctx.stroke();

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
  eg.addColorStop(0, rgba(C.emerald, 0.20));
  eg.addColorStop(1, rgba(C.emerald, 0.02));
  ctx.fillStyle = eg;
  ctx.fill();

  ctx.beginPath();
  history.forEach((p, i) => {
    const x = X(p.t);
    const y = Ys(p.soc);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = C.emerald;
  ctx.lineWidth = 2;
  ctx.shadowColor = rgba(C.emerald, 0.55);
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 10% cut-off reference line
  const y10 = Ys(10);
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = 'rgba(239,68,68,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, y10 + 0.5);
  ctx.lineTo(padL + pw, y10 + 0.5);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const last = history[history.length - 1];
  for (const [x, y, col] of [[X(last.t), Ys(last.soc), C.emerald], [X(last.t), Yw(loadSeries[loadSeries.length - 1]), C.cyan]]) {
    ctx.beginPath();
    ctx.arc(x, y, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  }
}

/** Stable pseudo-random from an integer (for rain / noise patterns). */
function prand(n) {
  let x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Procedural night-vision perimeter camera bound to live game state:
 * weather (rain / storm), CAMERAS relay, inverter blackout, vision status.
 */
export function drawCctv(canvas, state, nowMs) {
  const g = prepCanvas(canvas);
  if (!g) return;
  const { ctx, w, h } = g;
  const t = nowMs / 1000;
  const camOn = state.energy.relays.CAMERAS.on && !state.energy.inverter.blackout;
  const weather = state.weather.current;
  const crisis = state.crisis && state.crisis.active ? state.crisis.active.id : null;
  const storm = weather === 'STORM' || crisis === 'storm_outage';
  const rain = weather === 'HEAVY_RAIN' || storm || crisis === 'thermal_spike';
  const daylight = isDaylightClock(state.clockMin);

  // base background (daylight sky vs green night-vision palette)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (daylight) {
    bg.addColorStop(0, '#5f8fb4');
    bg.addColorStop(0.55, '#a9c6da');
    bg.addColorStop(1, '#8fa57c');
  } else {
    bg.addColorStop(0, '#03130b');
    bg.addColorStop(0.55, '#062015');
    bg.addColorStop(1, '#03110a');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (!camOn) {
    // no signal: dense static
    for (let i = 0; i < 900; i++) {
      const x = prand(i * 3.1 + Math.floor(nowMs / 60) * 0.37) * w;
      const y = prand(i * 7.7 + Math.floor(nowMs / 60) * 0.91) * h;
      ctx.fillStyle = `rgba(150,255,195,${0.03 + prand(i + t) * 0.1})`;
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    return;
  }

  const horizon = h * 0.56;
  // ground
  const gg = ctx.createLinearGradient(0, horizon, 0, h);
  if (daylight) {
    gg.addColorStop(0, 'rgba(118, 146, 88, 0.96)');
    gg.addColorStop(1, 'rgba(66, 88, 52, 0.98)');
  } else {
    gg.addColorStop(0, 'rgba(40,120,80,0.28)');
    gg.addColorStop(1, 'rgba(10,40,26,0.5)');
  }
  ctx.fillStyle = gg;
  ctx.fillRect(0, horizon, w, h - horizon);

  // distant tree line
  ctx.fillStyle = daylight ? 'rgba(40, 70, 50, 0.95)' : 'rgba(4, 24, 14, 0.9)';
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= w; x += 18) {
    const hh = 8 + 16 * prand(Math.round(x / 18) * 5.3) + 5 * Math.sin(x * 0.03 + 1);
    ctx.lineTo(x, horizon - hh);
  }
  ctx.lineTo(w, horizon);
  ctx.closePath();
  ctx.fill();

  // guard shed silhouette (right)
  ctx.save();
  ctx.fillStyle = daylight ? 'rgba(94, 78, 62, 0.98)' : 'rgba(5, 26, 17, 0.95)';
  ctx.strokeStyle = daylight ? 'rgba(46, 42, 32, 0.55)' : 'rgba(110, 255, 170, 0.25)';
  ctx.lineWidth = 1;
  const sx = w * 0.74;
  const sw = w * 0.16;
  const sh = h * 0.2;
  ctx.beginPath();
  ctx.moveTo(sx, horizon + 8);
  ctx.lineTo(sx, horizon - sh);
  ctx.lineTo(sx + sw * 0.5, horizon - sh - h * 0.07);
  ctx.lineTo(sx + sw, horizon - sh);
  ctx.lineTo(sx + sw, horizon + 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // window: daylight reflection vs lit night flicker
  const flick = 0.55 + 0.25 * Math.sin(t * 2.3) + 0.12 * Math.sin(t * 13.7);
  ctx.fillStyle = daylight ? 'rgba(168, 205, 224, 0.85)' : `rgba(255, 196, 92, ${0.35 * flick})`;
  ctx.fillRect(sx + sw * 0.2, horizon - sh * 0.62, sw * 0.22, sh * 0.26);
  ctx.restore();

  // perimeter fence
  ctx.strokeStyle = daylight ? 'rgba(66, 72, 50, 0.62)' : 'rgba(120, 255, 175, 0.26)';
  ctx.lineWidth = 1;
  const posts = 11;
  const fenceTop = horizon - h * 0.22;
  for (let i = 0; i <= posts; i++) {
    const x = (w * 0.04) + (w * 0.66) * (i / posts);
    ctx.beginPath();
    ctx.moveTo(x, horizon + 10);
    ctx.lineTo(x, fenceTop + 10 * Math.sin(i * 1.7));
    ctx.stroke();
  }
  for (let r = 0; r < 3; r++) {
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const x = (w * 0.04) + (w * 0.66) * (i / 40);
      const sag = 4 * Math.sin((i / 40) * Math.PI * 4 + r) * (r === 1 ? 1 : 0.4);
      const y = fenceTop + 10 * Math.sin((i / 40) * posts * 1.7) + r * 14 + sag;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // moving thermal targets (livestock wandering near the fence)
  const targets = [
    {
      x: w * (0.42 + 0.2 * Math.sin(t * 0.22)),
      y: horizon + h * 0.16 + 8 * Math.sin(t * 0.6),
      r: Math.max(8, h * 0.045),
      label: 'TRACK 01',
      conf: 0.93,
    },
    {
      x: w * (0.25 + 0.07 * Math.cos(t * 0.17)),
      y: horizon + h * 0.3 + 5 * Math.sin(t * 0.8 + 1.2),
      r: Math.max(6, h * 0.032),
      label: 'TRACK 02',
      conf: 0.87,
    },
  ];
  const visionActive = state.ops.containers.VISION.status === 'ACTIVE';
  for (const tg of targets) {
    const glow = ctx.createRadialGradient(tg.x, tg.y, 1, tg.x, tg.y, tg.r * 3.2);
    if (daylight) {
      glow.addColorStop(0, 'rgba(255, 245, 200, 0.55)');
      glow.addColorStop(0.28, 'rgba(205, 180, 125, 0.3)');
      glow.addColorStop(1, 'rgba(150, 130, 90, 0)');
    } else {
      glow.addColorStop(0, 'rgba(200, 255, 220, 0.95)');
      glow.addColorStop(0.28, 'rgba(110, 255, 170, 0.6)');
      glow.addColorStop(1, 'rgba(30, 120, 80, 0)');
    }
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(tg.x, tg.y, tg.r * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = daylight ? 'rgba(80, 64, 44, 0.9)' : 'rgba(230, 255, 240, 0.85)';
    ctx.beginPath();
    ctx.ellipse(tg.x, tg.y, tg.r, tg.r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    if (visionActive) {
      const bw = tg.r * 3.6;
      const bh = tg.r * 2.9;
      const bx = tg.x - bw / 2;
      const by = tg.y - bh / 2;
      ctx.strokeStyle = daylight ? 'rgba(22, 82, 56, 0.9)' : 'rgba(140, 255, 190, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.setLineDash([]);
      // corner ticks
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
      ctx.fillStyle = daylight ? 'rgba(246, 244, 231, 0.9)' : 'rgba(3, 24, 14, 0.8)';
      ctx.fillRect(bx, by - 14, tw, 13);
      ctx.fillStyle = daylight ? '#1f3a2b' : '#a7ffca';
      ctx.fillText(label, bx + 4, by - 2);
    }
  }

  // crosshair
  ctx.strokeStyle = daylight ? 'rgba(30, 50, 40, 0.32)' : 'rgba(130, 255, 180, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 10, h / 2);
  ctx.lineTo(w / 2 + 10, h / 2);
  ctx.moveTo(w / 2, h / 2 - 10);
  ctx.lineTo(w / 2, h / 2 + 10);
  ctx.stroke();

  // radar (top-right)
  const rx = w - Math.max(58, Math.min(78, w * 0.11));
  const ry = Math.max(64, Math.min(88, h * 0.16));
  const rr = Math.max(30, Math.min(40, h * 0.085));
  ctx.save();
  ctx.strokeStyle = 'rgba(120, 255, 170, 0.35)';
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
  const sweep = ctx.createConicGradient ? null : null;
  ctx.strokeStyle = 'rgba(160, 255, 200, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.lineTo(rx + Math.cos(ang) * rr, ry + Math.sin(ang) * rr);
  ctx.stroke();
  // sweeping wedge
  ctx.fillStyle = 'rgba(110, 255, 170, 0.12)';
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.arc(rx, ry, rr, ang - 0.6, ang);
  ctx.closePath();
  ctx.fill();
  // blips for targets
  for (const tg of targets) {
    const bx = rx + ((tg.x / w) - 0.5) * rr * 1.3;
    const by = ry + ((tg.y - horizon) / (h - horizon) - 0.35) * rr * 1.1;
    const dist = Math.hypot(bx - rx, by - ry);
    if (dist < rr - 2) {
      const blink = 0.5 + 0.5 * Math.sin(t * 4 + tg.conf * 10);
      ctx.fillStyle = `rgba(200, 255, 220, ${0.5 + 0.5 * blink})`;
      ctx.beginPath();
      ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // rain streaks
  if (rain) {
    const count = storm ? 120 : 70;
    ctx.strokeStyle = daylight
      ? `rgba(42, 74, 96, ${storm ? 0.42 : 0.32})`
      : `rgba(190, 240, 255, ${storm ? 0.3 : 0.2})`;
    ctx.lineWidth = 1;
    const frame = Math.floor(nowMs / 40);
    for (let i = 0; i < count; i++) {
      const rx0 = prand(i * 2.7 + 0.3) * (w + 80) - 40;
      const speed = 14 + prand(i * 5.1) * 16;
      const y = ((prand(i * 9.3) * h + frame * speed) % (h + 40)) - 20;
      const len = 10 + prand(i * 3.3) * 14;
      const slant = storm ? 0.45 : 0.28;
      ctx.beginPath();
      ctx.moveTo(rx0 + y * slant, y);
      ctx.lineTo(rx0 + (y + len) * slant, y + len);
      ctx.stroke();
    }
    if (storm) {
      const flash = Math.sin(t * 1.7) * Math.sin(t * 5.3) > 0.86 ? 0.2 : 0;
      if (flash > 0) {
        ctx.fillStyle = daylight ? `rgba(245, 250, 255, ${flash})` : `rgba(200, 255, 230, ${flash})`;
        ctx.fillRect(0, 0, w, h);
      }
    }
  }

  // sensor noise
  for (let i = 0; i < 70; i++) {
    const x = prand(i * 3.1 + Math.floor(nowMs / 80) * 0.53) * w;
    const y = prand(i * 7.7 + Math.floor(nowMs / 80) * 0.71) * h;
    // sensor noise
  ctx.fillStyle = `rgba(170,255,205,${0.03 + prand(i + frameSafe(nowMs)) * 0.06})`;
    ctx.fillRect(x, y, 1.4, 1.4);
  }

  if (crisis) drawCrisisOverlay(ctx, w, h, t, crisis);
}

/** Crisis-specific CAM-01 overlays (Phase 2): driven by the active crisis id. */
function drawCrisisOverlay(ctx, w, h, t, crisis) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 6);
  if (crisis === 'storm_outage') {
    // red alert frame + storm lightning flash
    ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 + 0.35 * pulse})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = `rgba(239, 68, 68, ${0.08 + 0.08 * pulse})`;
    ctx.fillRect(0, 0, w, h);
    const flash = Math.sin(t * 2.3) * Math.sin(t * 7.1) > 0.72 ? 0.28 : 0;
    if (flash > 0) {
      ctx.fillStyle = `rgba(220, 240, 255, ${flash})`;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (crisis === 'thermal_spike') {
    // orange heat haze: warm overlay + drifting shimmer bars
    ctx.fillStyle = `rgba(249, 115, 22, ${0.12 + 0.05 * pulse})`;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = ((t * 26 + i * h * 0.17) % (h + 20)) - 10;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.33, y + 10 * Math.sin(t * 2 + i), w * 0.66, y - 10 * Math.sin(t * 2 + i), w, y + 4 * Math.sin(t + i));
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(249, 115, 22, ${0.45 + 0.3 * pulse})`;
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  } else if (crisis === 'service_crash') {
    // signal degraded: horizontal glitch bands + dark flicker
    const bands = 7;
    for (let i = 0; i < bands; i++) {
      const seedN = Math.floor(t * 9) + i * 13;
      const y = prand(seedN) * h;
      const bh = 2 + prand(seedN + 3) * 14;
      ctx.fillStyle = `rgba(226, 232, 240, ${0.08 + prand(seedN + 5) * 0.16})`;
      ctx.fillRect(0, y, w, bh);
      const shift = (prand(seedN + 7) - 0.5) * 36;
      ctx.drawImage(ctx.canvas, 0, y * (ctx.canvas.height / h), ctx.canvas.width, bh * (ctx.canvas.height / h), shift, y, w, bh);
    }
    if (Math.sin(t * 17) > 0.86) {
      ctx.fillStyle = 'rgba(2, 6, 12, 0.45)';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.strokeStyle = `rgba(248, 113, 113, ${0.4 + 0.25 * pulse})`;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  } else if (crisis === 'battery_thermal') {
    // red overheat pulse + rising heat gradient from the bottom
    const g = ctx.createLinearGradient(0, h * 0.45, 0, h);
    g.addColorStop(0, 'rgba(239, 68, 68, 0)');
    g.addColorStop(1, `rgba(239, 68, 68, ${0.3 + 0.12 * pulse})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = `rgba(239, 68, 68, ${0.6 + 0.35 * pulse})`;
    ctx.lineWidth = 7;
    ctx.strokeRect(3.5, 3.5, w - 7, h - 7);
  } else if (crisis === 'perimeter_breach') {
    // amber motion-detection box sweeping across the yard + alert frame
    const bx = w * (0.18 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.9)));
    const by = h * 0.58 + Math.sin(t * 1.7) * 8;
    const bw = w * 0.16;
    const bh = h * 0.18;
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.7 + 0.3 * pulse})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(bx - bw / 2, by - bh / 2, bw, bh);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.8)';
    ctx.font = `10px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`MOTION ${(0.72 + 0.26 * pulse).toFixed(2)}`, bx - bw / 2, by - bh / 2 - 4);
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.5 + 0.3 * pulse})`;
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  } else if (crisis === 'sensor_drift') {
    // unsynced telemetry: thin horizontal static lines + amber flicker
    for (let i = 0; i < 10; i++) {
      const y = prand(Math.floor(t * 5) + i * 7) * h;
      ctx.fillStyle = `rgba(251, 191, 36, ${0.05 + prand(i + Math.floor(t * 5)) * 0.09})`;
      ctx.fillRect(0, y, w, 1.5);
    }
    if (Math.sin(t * 11) > 0.82) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.08)';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.35 + 0.25 * pulse})`;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  } else if (crisis === 'supply_freeze') {
    // cold blue vignette: supply route cut, stores held
    const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, h * 0.85);
    g.addColorStop(0, 'rgba(59, 130, 246, 0)');
    g.addColorStop(1, `rgba(59, 130, 246, ${0.22 + 0.1 * pulse})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = `rgba(96, 165, 250, ${0.45 + 0.25 * pulse})`;
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  } else if (crisis === 'blight_outbreak') {
    // sickly green patches drifting over the beds + amber watch frame
    for (let i = 0; i < 5; i++) {
      const px = w * (0.1 + prand(i * 3.1 + Math.floor(t * 0.4)) * 0.8);
      const py = h * (0.6 + prand(i * 5.7 + Math.floor(t * 0.4)) * 0.3);
      const pr = Math.max(16, h * 0.07) * (0.8 + prand(i * 2.3) * 0.6);
      const g = ctx.createRadialGradient(px, py, 1, px, py, pr);
      g.addColorStop(0, `rgba(132, 204, 22, ${0.28 + 0.1 * pulse})`);
      g.addColorStop(1, 'rgba(132, 204, 22, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.45 + 0.3 * pulse})`;
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
  }
}

function frameSafe(nowMs) {
  return Math.floor(nowMs / 80) * 0.13;
}

export { roundRect };
