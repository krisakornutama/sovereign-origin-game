// src/ui/dataviz.js — Sprint S11 "Data-viz Depth": glowing strokes, chart event markers,
// mouse crosshair/tooltip helpers, ENERGY power-flow particles, and arc gauges.
// Everything here is DERIVED from existing state (no new state shape, no game logic, no
// balance changes). Pure helpers stay importable in Node; functions that touch the DOM or
// Canvas are only called from the browser UI modules.

import { reducedMotion } from './motion.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Apply alpha to a CSS colour string (hex or rgb/rgba) without hardcoding a colour value. */
export function withAlpha(color, a) {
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

// ── 1. Glowing chart strokes ─────────────────────────────────────────────────

/**
 * Stroke a path with a soft neon glow + crisp core.
 * `buildPath(ctx)` must call moveTo/lineTo/arc etc. on the already-open path (beginPath is done here).
 * Colours are passed in from the Canvas Theme Bridge (never hardcoded here).
 */
export function glowStroke(ctx, buildPath, color, opts = {}) {
  const width = opts.width ?? 1.8;
  const blur = opts.blur ?? 9;
  ctx.save();
  ctx.beginPath();
  buildPath(ctx);
  ctx.lineJoin = opts.join || 'miter';
  ctx.lineCap = opts.cap || 'butt';
  ctx.strokeStyle = color;
  // wide soft glow pass
  ctx.globalAlpha = opts.glowAlpha ?? 0.55;
  ctx.lineWidth = width * 2;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.stroke();
  // crisp core pass
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

// ── 2. Chart event markers (crisis log / active crisis / blackout alerts) ────

/**
 * Extract real event timestamps for the 24h charts.
 * - kind 'crisis': resolved entries in state.crisis.log + the active crisis (startedClock).
 * - kind 'blackout': real INVERTER_BLACKOUT alerts in state.alerts (created_at).
 * Returns a sorted, de-duplicated [{ t, kind }] list. Caller clips to the chart window.
 */
export function chartMarkers(state) {
  const out = [];
  const seen = new Set();
  const add = (t, kind) => {
    if (!Number.isFinite(t)) return;
    const key = `${kind}@${t}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ t, kind });
  };
  const crisis = state && state.crisis;
  if (crisis) {
    for (const e of Array.isArray(crisis.log) ? crisis.log : []) {
      if (!e) continue;
      add(Number.isFinite(e.startedClock) ? e.startedClock : e.resolvedClock, 'crisis');
    }
    if (crisis.active) add(crisis.active.startedClock, 'crisis');
  }
  const alerts = state && Array.isArray(state.alerts) ? state.alerts : [];
  for (const a of alerts) {
    if (!a) continue;
    if (a.event_key === 'INVERTER_BLACKOUT' || a.titleKey === 'alert.blackout') add(a.created_at, 'blackout');
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

// ── 3. Chart head pulse ring (DOM) + hover crosshair / tooltip ───────────────

/** Normalised (0..1) canvas position of the latest real sample for a chart geometry. */
export function chartHeadNorm(history, geom) {
  if (!history || history.length < 2 || !geom) return null;
  const last = history[history.length - 1];
  const x = (geom.padL + ((last.t - geom.t0) / Math.max(1, geom.t1 - geom.t0)) * geom.pw) / geom.w;
  const y = geom.yOf(last) / geom.h;
  return { x: clamp01(x), y: clamp01(y) };
}

/** Position the DOM `.chart-pulse` ring at the real head of the line (created once per wrap). */
export function placeChartPulse(canvas, norm, color) {
  const wrap = canvas && canvas.parentElement;
  if (!wrap || !norm || typeof document === 'undefined') return null;
  let pulse = wrap.querySelector('.chart-pulse');
  if (!pulse) {
    pulse = document.createElement('span');
    pulse.className = 'chart-pulse';
    pulse.setAttribute('aria-hidden', 'true');
    wrap.appendChild(pulse);
  }
  pulse.style.left = `${(norm.x * 100).toFixed(2)}%`;
  pulse.style.top = `${(norm.y * 100).toFixed(2)}%`;
  if (color) pulse.style.setProperty('--pulse-c', color);
  pulse.dataset.headX = norm.x.toFixed(4);
  pulse.dataset.headY = norm.y.toFixed(4);
  return pulse;
}

/** Get (or create) the hover tooltip element inside a `.chart-wrap`. */
export function ensureChartTip(wrap) {
  if (!wrap || typeof document === 'undefined') return null;
  let tip = wrap.querySelector('.chart-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'chart-tip';
    tip.setAttribute('role', 'status');
    wrap.appendChild(tip);
  }
  return tip;
}

/**
 * Bind pointer hover on a chart canvas. `model` = { history, padL, pw, t0, t1, tip,
 * tipHtml(sample), onHover(sample, idx), onLeave() }. The latest model is stored on the
 * canvas and refreshed on every draw; listeners are attached only once.
 */
export function bindChartHover(canvas, model) {
  if (!canvas || !model) return;
  canvas.__chartHover = model;
  if (canvas.__hoverBound) return;
  canvas.__hoverBound = true;
  canvas.addEventListener('pointermove', (ev) => {
    const rect = canvas.getBoundingClientRect();
    setChartHover(canvas, canvas.__chartHover, ev.clientX - rect.left);
  });
  canvas.addEventListener('pointerleave', () => clearChartHover(canvas));
}

/** Snap an x pixel to the nearest REAL history sample, expose dataset.hover* and move the tooltip. */
export function setChartHover(canvas, model, xPx) {
  if (!canvas || !model || !model.history || model.history.length < 2) return null;
  const frac = clamp01((xPx - model.padL) / Math.max(1, model.pw));
  const targetT = model.t0 + frac * (model.t1 - model.t0);
  let idx = 0;
  let bestD = Infinity;
  for (let i = 0; i < model.history.length; i += 1) {
    const d = Math.abs(model.history[i].t - targetT);
    if (d < bestD) {
      bestD = d;
      idx = i;
    }
  }
  const s = model.history[idx];
  const plotFrac = clamp01((s.t - model.t0) / Math.max(1, model.t1 - model.t0));
  const px = model.padL + plotFrac * model.pw;
  canvas.__hoverX = px;
  canvas.dataset.hoverActive = '1';
  canvas.dataset.hoverIndex = String(idx);
  canvas.dataset.hoverT = String(s.t);
  canvas.dataset.hoverSolarW = String(s.solarW);
  canvas.dataset.hoverLoadW = String(s.loadW);
  canvas.dataset.hoverSoc = String(s.soc);
  canvas.dataset.hoverX = px.toFixed(1);
  const tip = model.tip;
  if (tip) {
    tip.innerHTML = model.tipHtml ? model.tipHtml(s) : '';
    tip.classList.add('is-on');
    const wrap = tip.parentElement;
    const wr = wrap ? wrap.getBoundingClientRect() : null;
    const tw = tip.offsetWidth || 120;
    const left = wr ? Math.max(6, Math.min(px - tw / 2, wr.width - tw - 6)) : px;
    tip.style.left = `${left.toFixed(1)}px`;
    tip.style.top = '4px';
  }
  if (typeof model.onHover === 'function') model.onHover(s, idx);
  return s;
}

/** Clear hover state + hide the tooltip, then redraw the chart without the crosshair. */
export function clearChartHover(canvas) {
  if (!canvas) return;
  for (const k of ['hoverActive', 'hoverIndex', 'hoverT', 'hoverSolarW', 'hoverLoadW', 'hoverSoc', 'hoverX']) {
    delete canvas.dataset[k];
  }
  canvas.__hoverX = 0;
  const model = canvas.__chartHover;
  if (model && model.tip) {
    model.tip.classList.remove('is-on');
    model.tip.innerHTML = '';
  }
  if (model && typeof model.onLeave === 'function') model.onLeave();
}

// ── 4. ENERGY power-flow particles ───────────────────────────────────────────

/** Energy schematic viewBox (matches the SVG in src/ui/energy.js). */
export const FLOW_VIEW = Object.freeze({ w: 1280, h: 236 });
const FLOW_RELAY_KEYS = ['FREEZER', 'WATER_PUMP', 'AI_NODE', 'CAMERAS', 'LIGHTS'];

function flowEdge(id, a, b, watts, dir, colorKey, active) {
  const w = Math.max(0, Number.isFinite(watts) ? watts : 0);
  const speed = 24 + Math.min(150, Math.sqrt(w) * 2.1); // viewBox units / second, bound to real W
  const count = active ? Math.max(1, Math.min(6, 1 + Math.floor(Math.sqrt(w) / 11))) : 0;
  return { id, a, b, watts: w, dir, speed, count, colorKey, active: !!active };
}

/**
 * Derived power-flow edges for the real ENERGY schematic wires:
 * solar → MPPT → battery ↔ inverter → bus → 5 relay stubs.
 * Direction / speed / particle count / colour follow the real Watt values in state.energy.
 * A real inverter blackout stops every particle.
 */
export function flowEdges(state) {
  const E = state && state.energy;
  if (!E) return [];
  const inv = E.inverter || {};
  const blackout = !!inv.blackout;
  const netW = Number.isFinite(E.netW) ? E.netW : 0;
  const mpptW = Number.isFinite(E.mpptW) ? E.mpptW : 0;
  const loadW = Number.isFinite(inv.loadW) ? inv.loadW : 0;
  const live = !blackout;
  const edges = [];
  // solar → MPPT (wireSolarA/B at y=82)
  edges.push(flowEdge('solar-mppt', [200, 82], [212, 82], mpptW, 1, 'solar', live && mpptW > 5));
  // MPPT → battery (charging only; wireBatt-side of the charge path)
  edges.push(flowEdge('mppt-batt', [346, 82], [360, 82], netW, 1, 'charge', live && netW > 5 && mpptW > 5));
  // battery ↔ inverter: charging flows toward the battery (−1), discharge flows out (+1)
  edges.push(flowEdge('batt-inv', [574, 82], [588, 82], Math.abs(netW), netW >= 0 ? -1 : 1, netW >= 0 ? 'charge' : 'discharge', live && Math.abs(netW) > 5));
  // inverter → bus (wireLoad)
  edges.push(flowEdge('inv-bus', [744, 82], [788, 82], loadW, 1, 'load', live && loadW > 0));
  // vertical bus (busLine x=788, y 32..200)
  edges.push(flowEdge('bus', [788, 32], [788, 200], loadW, 1, 'load', live && loadW > 0));
  // bus → relay stubs (stub-<KEY> at y = 32 + i*42)
  const relays = E.relays || {};
  FLOW_RELAY_KEYS.forEach((key, i) => {
    const r = relays[key] || {};
    const mid = 32 + i * 42;
    const watts = r.effectiveOn ? (Number.isFinite(r.drawW) ? r.drawW : 0) : 0;
    edges.push(flowEdge(`relay-${key}`, [788, mid], [820, mid], watts, 1, 'load', live && !!r.effectiveOn && watts > 0));
  });
  return edges;
}

/** Map a point of the 1280×236 SVG viewBox into canvas CSS pixels (honours xMidYMid meet). */
export function flowProject(geom, x, y) {
  const scale = Math.min(geom.svgW / FLOW_VIEW.w, geom.svgH / FLOW_VIEW.h);
  const ox = geom.offX + (geom.svgW - FLOW_VIEW.w * scale) / 2;
  const oy = geom.offY + (geom.svgH - FLOW_VIEW.h * scale) / 2;
  return [ox + x * scale, oy + y * scale];
}

function flowColor(T, key) {
  if (key === 'solar') return T.solar2 || T.solar;
  if (key === 'charge') return T.soc;
  if (key === 'discharge') return T.solar2 || T.solar;
  if (key === 'load') return T.load2 || T.load;
  return T.soc;
}

/**
 * Draw the animated power-flow overlay canvas on top of the ENERGY SVG schematic.
 * geom = { w, h, svgW, svgH, offX, offY } (canvas + SVG rects in CSS pixels).
 * theme = Canvas Theme Bridge object. Under reduce motion particles are static dots.
 */
export function drawPowerFlow(canvas, state, geom, nowMs, theme) {
  if (!canvas || !geom || !state || !state.energy) return null;
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const cssW = Math.round(geom.w);
  const cssH = Math.round(geom.h);
  if (cssW < 40 || cssH < 40) return null;
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  const pw = Math.round(cssW * dpr);
  const ph = Math.round(cssH * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const rm = reducedMotion();
  const T = theme || {};
  const sec = rm ? 0 : (Number.isFinite(nowMs) ? nowMs : 0) / 1000;
  const edges = flowEdges(state);
  const activeIds = [];
  let particles = 0;

  for (const e of edges) {
    if (!e.active || e.count <= 0) continue;
    activeIds.push(e.id);
    const p0 = flowProject(geom, e.a[0], e.a[1]);
    const p1 = flowProject(geom, e.b[0], e.b[1]);
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy) || 1;
    const color = flowColor(T, e.colorKey);
    // faint energized conduit along the real SVG wire
    ctx.save();
    ctx.strokeStyle = withAlpha(color, 0.2);
    ctx.lineWidth = 2.2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.stroke();
    ctx.restore();
    // particles: speed/count already derived from real Watts in flowEdges()
    for (let i = 0; i < e.count; i += 1) {
      let phase;
      if (rm) {
        phase = (i + 0.5) / e.count; // static dots under reduce motion
      } else {
        phase = ((sec * e.speed * e.dir) / len + i / e.count) % 1;
        if (phase < 0) phase += 1;
      }
      const x = p0[0] + dx * phase;
      const y = p0[1] + dy * phase;
      const r = Math.max(1.8, 2.5 * (0.82 + Math.min(0.55, e.watts / 3200)));
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4);
      g.addColorStop(0, withAlpha(color, 0.95));
      g.addColorStop(0.4, withAlpha(color, 0.42));
      g.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      particles += 1;
    }
  }

  const inv = state.energy.inverter || {};
  const E = state.energy;
  canvas.dataset.flowReduced = rm ? '1' : '0';
  canvas.dataset.flowMode = inv.blackout ? 'blackout' : E.netW > 5 ? 'charge' : E.netW < -5 ? 'discharge' : 'float';
  canvas.dataset.flowEdges = activeIds.join(',');
  canvas.dataset.flowLoops = String(activeIds.length);
  canvas.dataset.flowWatts = edges.filter((e) => e.active).map((e) => `${e.id}:${Math.round(e.watts)}:${e.dir}`).join(',');
  canvas.dataset.flowParticles = String(particles);
  canvas.dataset.flowLoad = String(Math.round(inv.loadW || 0));
  canvas.dataset.flowMs = (performance.now() - t0).toFixed(2);
  return { edges, active: activeIds.length, particles, reduced: rm };
}

// ── 5. Arc gauges (RUNWAY / SOC / STRESS) ────────────────────────────────────

/** Real-state arc specs: RUNWAY 0–90 days (mark 7d low line), SOC 0–100% (mark 10% cut-off), STRESS 0–100 (mark 70 impairment). */
export const ARC_SPECS = Object.freeze({
  runway: Object.freeze({ max: 90, mark: 7 }),
  soc: Object.freeze({ max: 100, mark: 10 }),
  stress: Object.freeze({ max: 100, mark: 70 }),
});

// 270° open arc inside a 64×64 viewBox: starts bottom-left (135°) and sweeps clockwise to bottom-right (45°).
const ARC_D = 'M 13.62 50.38 A 26 26 0 1 1 50.38 50.38';
const ARC_CX = 32;
const ARC_CY = 32;
const ARC_R = 26;
const ARC_START = Math.PI * 0.75;
const ARC_SWEEP = Math.PI * 1.5;

/** Pure gauge math: clamp value into [0, max] and express value + mark as 0..100 percentages. */
export function arcGaugeModel(value, opts = {}) {
  const max = Number.isFinite(opts.max) && opts.max > 0 ? opts.max : 100;
  const v = Number.isFinite(value) ? value : 0;
  const clamped = Math.max(0, Math.min(max, v));
  const pct = (clamped / max) * 100;
  const markV = Number.isFinite(opts.mark) ? opts.mark : null;
  const markPct = markV == null ? null : Math.max(0, Math.min(100, (markV / max) * 100));
  return { value: v, max, clamped, pct, mark: markV, markPct };
}

/** Static SVG markup for one arc gauge (track, glowing value arc, threshold mark). */
export function arcGaugeSvg() {
  return (
    `<svg class="arc-gauge" viewBox="0 0 64 64" aria-hidden="true" focusable="false">` +
    `<path class="arc-track" d="${ARC_D}" pathLength="100"/>` +
    `<path class="arc-val" d="${ARC_D}" pathLength="100" stroke-dasharray="0 100"/>` +
    `<line class="arc-mark" x1="0" y1="0" x2="0" y2="0" opacity="0"/>` +
    `</svg>`
  );
}

/**
 * Bind a real value to an `.arc-gauge` SVG (passed directly or as a wrapper element).
 * Exposes dataset.arcValue / arcTone / arcPct / arcMark / arcMax for QA.
 */
export function drawArcGauge(el, value, opts = {}) {
  const svg = el && el.tagName && el.tagName.toLowerCase() === 'svg' ? el : el && el.querySelector ? el.querySelector('svg.arc-gauge') : null;
  if (!svg) return null;
  const m = arcGaugeModel(value, opts);
  const tone = opts.tone || 'emerald';
  const val = svg.querySelector('.arc-val');
  if (val) val.setAttribute('stroke-dasharray', `${m.pct.toFixed(2)} 100`);
  const mark = svg.querySelector('.arc-mark');
  if (mark) {
    if (m.markPct == null) {
      mark.setAttribute('opacity', '0');
    } else {
      const ang = ARC_START + (m.markPct / 100) * ARC_SWEEP;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      mark.setAttribute('opacity', '1');
      mark.setAttribute('x1', (ARC_CX + c * (ARC_R - 5)).toFixed(2));
      mark.setAttribute('y1', (ARC_CY + s * (ARC_R - 5)).toFixed(2));
      mark.setAttribute('x2', (ARC_CX + c * (ARC_R + 3)).toFixed(2));
      mark.setAttribute('y2', (ARC_CY + s * (ARC_R + 3)).toFixed(2));
    }
  }
  svg.setAttribute('data-tone', tone);
  svg.dataset.arcValue = m.value.toFixed(1);
  svg.dataset.arcTone = tone;
  svg.dataset.arcPct = m.pct.toFixed(1);
  svg.dataset.arcMark = m.mark == null ? '' : String(m.mark);
  svg.dataset.arcMax = String(m.max);
  return m;
}
