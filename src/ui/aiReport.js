// src/ui/aiReport.js — S17e: single-layer AI REPORT modal (owner decision 2026-12-22).
// A finished AI job opens one card in the existing #modal-root layer while game time is paused
// (main.js sets modalKind = 'aiReport'; the loop already stops while the modal layer is open).
// Contents: header (job, tier, accuracy, clock, XP), a Canvas 2D visual drawn from the real state,
// the plain-language AI ANALYSIS lines from aiReportNarrative(), optional ADD buttons for rule
// suggestions, and actions (go to the related tab / close). Closes via button, Esc or backdrop,
// restores focus, and (if the card is open) pauses its animation for reduce-motion users.

import { t, getLang, targetLabel, plotName } from '../i18n.js';
import { dayOf, fmtHM, clamp } from '../util.js';
import { AI_REPORT_JOBS, aiReportNarrative, getAiJob } from '../ai.js';
import { icon, esc } from './dom.js';
import { getCanvasTheme } from './charts.js';

const MONO = '"Cascadia Mono", "SF Mono", Consolas, "Courier New", monospace';
const W = 640;
const H = 210;

function colors() {
  let th = {};
  try {
    th = getCanvasTheme() || {};
  } catch {
    th = {};
  }
  return {
    bgTop: '#0a1a36',
    bgBottom: '#06101f',
    panel: '#0c1730',
    grid: th.grid || '#142b55',
    line: th.gridMinor || '#1d3566',
    text: '#d7e6fb',
    dim: '#8aa6cc',
    cyan: th.load || '#38d4ff',
    emerald: th.soc || '#2ee6a6',
    amber: th.solar || '#ffb328',
    crimson: th.danger || '#ff4d6d',
    steel: '#6f8fc7',
  };
}

function rr(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + k);
  ctx.lineTo(x + w, y + h - k);
  ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
  ctx.lineTo(x + k, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - k);
  ctx.lineTo(x, y + k);
  ctx.quadraticCurveTo(x, y, x + k, y);
  ctx.closePath();
}

function txt(ctx, s, x, y, o = {}) {
  ctx.font = `${o.weight || 600} ${o.size || 11}px ${MONO}`;
  ctx.fillStyle = o.color || '#d7e6fb';
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.base || 'alphabetic';
  ctx.fillText(String(s), x, y);
}

function wrap(ctx, s, maxW) {
  const words = String(s).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function cloud(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx - r * 0.42, cy + r * 0.1, r * 0.36, 0, Math.PI * 2);
  ctx.arc(cx, cy - r * 0.14, r * 0.48, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.46, cy + r * 0.12, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  rr(ctx, cx - r * 0.72, cy + r * 0.08, r * 1.44, r * 0.36, r * 0.16);
  ctx.fill();
}

function weatherGlyph(ctx, w, cx, cy, c, col) {
  if (w === 'SUNNY') {
    ctx.strokeStyle = c.amber;
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13);
      ctx.lineTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
      ctx.stroke();
    }
    ctx.fillStyle = c.amber;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (w === 'CLOUDY') {
    cloud(ctx, cx, cy, 16, col);
  } else if (w === 'HEAVY_RAIN') {
    cloud(ctx, cx, cy - 4, 15, c.steel);
    ctx.strokeStyle = c.cyan;
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 8 + 2, cy + 9);
      ctx.lineTo(cx + i * 8 - 2, cy + 18);
      ctx.stroke();
    }
  } else if (w === 'STORM') {
    cloud(ctx, cx, cy - 5, 15, c.steel);
    ctx.strokeStyle = c.amber;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx + 3, cy + 4);
    ctx.lineTo(cx - 4, cy + 12);
    ctx.lineTo(cx + 2, cy + 12);
    ctx.lineTo(cx - 3, cy + 20);
    ctx.stroke();
  } else {
    cloud(ctx, cx, cy, 15, col);
  }
}

function condLabel(c) {
  return `${t(`metric.${c.metric}`)} ${c.op} ${c.value}`;
}

function actLabel(a) {
  switch (a.type) {
    case 'SHED_LOAD':
      return `SHED_LOAD ${targetLabel(a.target)}`;
    case 'SET_RELAY':
      return `SET_RELAY ${targetLabel(a.target)} ${String(a.value || 'ON').toUpperCase()}${a.durationMin ? ` · ${a.durationMin}m` : ''}`;
    case 'SEND_ALERT':
      return `SEND_ALERT ${String(a.severity || 'warn').toUpperCase()} → ${a.channel || 'TELEGRAM'}`;
    case 'ENABLE_DIVERSION_LOAD':
      return `${t('action.ENABLE_DIVERSION_LOAD')} ${targetLabel(a.target)}${a.maxW ? ` · ${a.maxW}W` : ''}`;
    default:
      return `${a.type}${a.target ? ` ${targetLabel(a.target)}` : ''}`;
  }
}

// ── canvas views ───────────────────────────────────────────────────────────────

function drawForecast(ctx, state, ms) {
  const c = colors();
  const res = (state.ai.results && state.ai.results.forecast) || {};
  const fc = (state.forecast || []).slice(0, 3);
  let days = fc.map((d) => ({ day: d.day, weather: d.weather, hiC: d.hiC, loC: d.loC }));
  if (!days.length && res.day != null) days = [{ day: res.day, weather: res.weather, hiC: res.hiC, loC: res.loC }];

  // sky backdrop
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, c.bgTop);
  g.addColorStop(1, c.bgBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // drifting scan shimmer (only when animated)
  if (ms > 0) {
    const sx = 30 + ((ms / 26) % (W - 60));
    const sg = ctx.createLinearGradient(sx - 36, 0, sx + 36, 0);
    sg.addColorStop(0, 'rgba(56,212,255,0)');
    sg.addColorStop(0.5, 'rgba(56,212,255,0.07)');
    sg.addColorStop(1, 'rgba(56,212,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 36, 0, 72, H);
  }

  const nowT = Number.isFinite(Number(state.weather.tempC)) ? Number(state.weather.tempC) : null;
  const temps = [];
  for (const d of days) {
    if (Number.isFinite(Number(d.hiC))) temps.push(Number(d.hiC));
    if (Number.isFinite(Number(d.loC))) temps.push(Number(d.loC));
  }
  if (nowT != null) temps.push(nowT);
  const tMax = temps.length ? Math.max(...temps) + 2 : 36;
  const tMin = temps.length ? Math.min(...temps) - 2 : 18;
  const span = Math.max(1, tMax - tMin);

  // grid + curve area
  const ax0 = 86;
  const ax1 = W - 26;
  const ay0 = 54;
  const ay1 = H - 34;
  ctx.strokeStyle = c.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const y = ay0 + ((ay1 - ay0) * i) / 3;
    ctx.beginPath();
    ctx.moveTo(ax0, y);
    ctx.lineTo(ax1, y);
    ctx.stroke();
  }
  const yOf = (v) => ay1 - ((Number(v) - tMin) / span) * (ay1 - ay0);
  const cols = days.length ? days.map((_, i) => ax0 + 46 + ((ax1 - ax0 - 70) * i) / Math.max(1, days.length - 1)) : [];

  // now marker
  if (nowT != null) {
    const ny = clamp(yOf(nowT), ay0, ay1);
    ctx.fillStyle = c.text;
    ctx.beginPath();
    ctx.arc(ax0 - 34, ny, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = c.cyan;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(ax0 - 34, ny);
    ctx.lineTo(ax1, ny);
    ctx.stroke();
    ctx.setLineDash([]);
    txt(ctx, 'NOW', ax0 - 34, ay0 - 8, { size: 9, color: c.dim, align: 'center' });
    txt(ctx, `${Math.round(nowT)}°`, ax0 - 34, ny - 10, { size: 12, color: c.text, align: 'center' });
  }

  // hi / lo curves
  if (days.length) {
    const hiPts = days.map((d, i) => ({ x: cols[i], y: yOf(d.hiC), v: d.hiC }));
    const loPts = days.map((d, i) => ({ x: cols[i], y: yOf(d.loC), v: d.loC }));
    for (const [pts, col] of [
      [hiPts, c.amber],
      [loPts, c.cyan],
    ]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      for (const p of pts) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
        ctx.fill();
        txt(ctx, `${Math.round(p.v)}°`, p.x, p.y - 8, { size: 11, color: col, align: 'center' });
      }
    }
    // day columns: glyph + labels
    days.forEach((d, i) => {
      const cx = cols[i];
      weatherGlyph(ctx, d.weather, cx, 24, c, c.dim);
      txt(ctx, `DAY ${d.day ?? '–'}`, cx, 44, { size: 10, color: c.dim, align: 'center' });
      txt(ctx, d.weather ? t(`weather.${d.weather}`) : '–', cx, H - 12, { size: 10, color: c.text, align: 'center' });
    });
  } else {
    txt(ctx, t('ai.report.forecast.l2none'), W / 2, H / 2, { size: 12, color: c.dim, align: 'center' });
  }
  // accuracy chip
  const acc = Math.round((res.accuracy || 0) * 100);
  txt(ctx, `${acc}%`, ax1, 18, { size: 12, color: c.emerald, align: 'right' });
  txt(ctx, t('ai.gauges.acc'), ax1 - 44, 18, { size: 9, color: c.dim, align: 'right' });
}

function drawDiagnose(ctx, state, ms) {
  const c = colors();
  ctx.fillStyle = c.panel;
  ctx.fillRect(0, 0, W, H);
  const plots = ((state.farm && state.farm.plots) || []).filter((p) => !p.dead && p.status !== 'fallow').slice(0, 6);
  const x0 = 40;
  const x1 = W - 26;
  const y0 = 26;
  const y1 = H - 40;
  ctx.strokeStyle = c.grid;
  ctx.lineWidth = 1;
  for (const pct of [0, 25, 50, 75, 100]) {
    const y = y1 - ((y1 - y0) * pct) / 100;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
    txt(ctx, `${pct}`, x0 - 8, y + 3, { size: 9, color: c.dim, align: 'right' });
  }
  // 35 % threshold
  const ty = y1 - ((y1 - y0) * 35) / 100;
  ctx.strokeStyle = c.amber;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x0, ty);
  ctx.lineTo(x1, ty);
  ctx.stroke();
  ctx.setLineDash([]);
  txt(ctx, '35%', x1, ty - 5, { size: 9, color: c.amber, align: 'right' });

  if (!plots.length) {
    txt(ctx, t('ai.report.diag.l1none', { total: 0 }), W / 2, H / 2, { size: 12, color: c.dim, align: 'center' });
    return;
  }
  const slot = (x1 - x0) / plots.length;
  const bw = Math.min(46, slot * 0.56);
  plots.forEach((p, i) => {
    const cx = x0 + slot * (i + 0.5);
    const m = clamp(Number(p.moisture) || 0, 0, 100);
    const col = m < 35 ? c.crimson : m < 45 ? c.amber : c.cyan;
    const bh = ((y1 - y0) * m) / 100;
    ctx.fillStyle = c.grid;
    rr(ctx, cx - bw / 2, y0, bw, y1 - y0, 3);
    ctx.fill();
    ctx.fillStyle = col;
    rr(ctx, cx - bw / 2, y1 - bh, bw, Math.max(2, bh), 3);
    ctx.fill();
    txt(ctx, `${Math.round(m)}%`, cx, y1 - bh - 8, { size: 11, color: col, align: 'center' });
    txt(ctx, plotName(p.id, state), cx, y1 + 15, { size: 10, color: c.text, align: 'center' });
    const issues = [];
    if (m < 35) issues.push('D');
    if (Math.min(p.n, p.p, p.k) < 20) issues.push('N');
    if (p.health < 55) issues.push('H');
    if (issues.length) txt(ctx, issues.join(' '), cx, y1 + 30, { size: 9, color: c.amber, align: 'center' });
  });
  if (ms > 0) {
    const sx = x0 + ((ms / 18) % (x1 - x0));
    ctx.fillStyle = 'rgba(56,212,255,0.35)';
    ctx.fillRect(sx, y0, 1.5, y1 - y0);
  }
  txt(ctx, t('ai.report.diag.legend'), x0, 16, { size: 9, color: c.dim });
}

function drawRuleSuggest(ctx, state) {
  const c = colors();
  ctx.fillStyle = c.panel;
  ctx.fillRect(0, 0, W, H);
  const sug = (state.ai.results && Array.isArray(state.ai.results.suggestions) && state.ai.results.suggestions) || [];
  if (!sug.length) {
    ctx.strokeStyle = c.line;
    ctx.lineWidth = 1;
    rr(ctx, 34, 34, W - 68, H - 68, 6);
    ctx.stroke();
    ctx.font = `600 12px ${MONO}`;
    const lines = wrap(ctx, t('ai.results.suggestNone'), W - 120);
    lines.forEach((l, i) => txt(ctx, l, W / 2, H / 2 - ((lines.length - 1) * 8) + i * 16, { size: 12, color: c.dim, align: 'center' }));
    return;
  }
  sug.slice(0, 2).forEach((s, i) => {
    const y = 18 + i * 94;
    const nm = s.name && typeof s.name === 'object' ? (getLang() === 'th' ? s.name.th : s.name.en) : String(s.name || '');
    txt(ctx, nm, 22, y + 10, { size: 12, color: c.text });
    // IF box
    const conds = (s.conditions || []).map(condLabel).join(` ${s.join || 'AND'} `);
    ctx.strokeStyle = c.cyan;
    ctx.lineWidth = 1.4;
    rr(ctx, 22, y + 20, 252, 60, 5);
    ctx.stroke();
    txt(ctx, 'IF', 32, y + 36, { size: 10, color: c.cyan });
    ctx.fillStyle = c.text;
    ctx.font = `600 10.5px ${MONO}`;
    wrap(ctx, conds, 226)
      .slice(0, 3)
      .forEach((l, li) => txt(ctx, l, 32, y + 51 + li * 13, { size: 10.5, color: c.text }));
    // arrow
    ctx.strokeStyle = c.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(284, y + 50);
    ctx.lineTo(348, y + 50);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(340, y + 44);
    ctx.lineTo(350, y + 50);
    ctx.lineTo(340, y + 56);
    ctx.stroke();
    // THEN box
    const acts = (s.actions || []).map(actLabel).join(' ');
    ctx.strokeStyle = c.amber;
    ctx.lineWidth = 1.4;
    rr(ctx, 366, y + 20, W - 388, 60, 5);
    ctx.stroke();
    txt(ctx, 'THEN', 376, y + 36, { size: 10, color: c.amber });
    wrap(ctx, acts, W - 410)
      .slice(0, 3)
      .forEach((l, li) => txt(ctx, l, 376, y + 51 + li * 13, { size: 10.5, color: c.text }));
  });
}

function drawAudit(ctx, state, ms) {
  const c = colors();
  ctx.fillStyle = c.panel;
  ctx.fillRect(0, 0, W, H);
  const a = (state.ai.results && state.ai.results.audit) || {};
  const total = Math.max(0, Number(a.total) || 0);
  const crits = Math.max(0, Number(a.crits) || 0);
  const warns = Math.max(0, Number(a.warns) || 0);
  const others = Math.max(0, total - crits - warns);
  const supp = Math.max(0, Number(a.suppressed) || 0);
  const maxV = Math.max(1, total, supp);
  const rows = [
    [t('ai.report.auditRow.crit'), crits, c.crimson],
    [t('ai.report.auditRow.warn'), warns, c.amber],
    [t('ai.report.auditRow.info'), others, c.cyan],
    [t('ai.report.auditRow.supp'), supp, c.steel],
  ];
  const x0 = 118;
  const x1 = W - 56;
  rows.forEach(([label, v, col], i) => {
    const y = 34 + i * 40;
    txt(ctx, label, x0 - 10, y + 15, { size: 10, color: c.dim, align: 'right' });
    ctx.fillStyle = c.grid;
    rr(ctx, x0, y, x1 - x0, 20, 4);
    ctx.fill();
    const w = Math.max(v > 0 ? 4 : 0, ((x1 - x0) * v) / maxV);
    if (w > 0) {
      ctx.fillStyle = col;
      rr(ctx, x0, y, w, 20, 4);
      ctx.fill();
    }
    txt(ctx, String(v), x1 + 8, y + 15, { size: 14, color: col });
    if (ms > 0 && v > 0) {
      const pulse = 0.45 + 0.35 * Math.sin(ms / 240 + i);
      ctx.fillStyle = col;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(x0 + w, y + 10, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  });
  txt(ctx, `${total}`, x0 - 10, 22, { size: 14, color: c.text, align: 'right' });
  txt(ctx, t('ai.report.audit.total'), 22, 22, { size: 9, color: c.dim });
}

// S17f: power plan — expected solar curve for tomorrow with the charge window and the heavy-load window.
function drawPowerPlan(ctx, state, ms) {
  const c = colors();
  ctx.fillStyle = c.panel;
  ctx.fillRect(0, 0, W, H);
  const p = state.ai.results && state.ai.results.powerPlan;
  if (!p) {
    txt(ctx, '–', W / 2, H / 2, { size: 12, color: c.dim, align: 'center' });
    return;
  }
  const x0 = 54;
  const x1 = W - 26;
  const y0 = 46;
  const y1 = H - 34;
  const s = p.startHour;
  const e = p.endHour;
  const ce = p.chargeEnd;
  const hx = (h) => x0 + ((h - s) / Math.max(1, e - s)) * (x1 - x0);
  // window bands: charge (cyan) then pump/AI heavy load (amber)
  ctx.fillStyle = 'rgba(56,212,255,0.10)';
  ctx.fillRect(hx(s), y0, hx(ce) - hx(s), y1 - y0);
  ctx.fillStyle = 'rgba(255,179,40,0.10)';
  ctx.fillRect(hx(ce), y0, hx(e) - hx(ce), y1 - y0);
  ctx.strokeStyle = c.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const y = y0 + ((y1 - y0) * i) / 3;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
  }
  const peak = Math.max(1, p.peakW);
  const pts = [];
  for (let h = s; h <= e + 0.001; h += 0.25) {
    const v = peak * Math.max(0, Math.sin((Math.PI * (h - s)) / Math.max(1, e - s)));
    pts.push([hx(h), y1 - (v / peak) * (y1 - y0)]);
  }
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineTo(hx(e), y1);
  ctx.lineTo(hx(s), y1);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, 'rgba(255,179,40,0.34)');
  g.addColorStop(1, 'rgba(255,179,40,0.02)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = c.amber;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  // peak marker
  const px = hx((s + e) / 2);
  ctx.fillStyle = c.amber;
  ctx.beginPath();
  ctx.arc(px, y0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  txt(ctx, `${Math.round(peak)} W`, px, y0 - 7, { size: 12, color: c.amber, align: 'center' });
  // window labels + hour axis
  txt(ctx, t('ai.report.power.charge'), hx((s + ce) / 2), y0 + 15, { size: 9, color: c.cyan, align: 'center' });
  txt(ctx, t('ai.report.power.heavy'), hx((ce + e) / 2), y0 + 15, { size: 9, color: c.amber, align: 'center' });
  for (let h = s; h <= e; h += 3) txt(ctx, `${String(h).padStart(2, '0')}:00`, hx(h), H - 12, { size: 9, color: c.dim, align: 'center' });
  txt(ctx, t('ai.report.power.socNow', { soc: Math.round(p.soc), reserve: p.reserve }), x0, 18, { size: 9, color: c.dim });
  if (ms > 0) {
    const sx = x0 + ((ms / 20) % (x1 - x0));
    ctx.fillStyle = 'rgba(56,212,255,0.28)';
    ctx.fillRect(sx, y0, 1.4, y1 - y0);
  }
}

// S17f: food & runway — stacked dry + fresh days against a 0..max day axis.
function drawRation(ctx, state) {
  const c = colors();
  ctx.fillStyle = c.panel;
  ctx.fillRect(0, 0, W, H);
  const r = state.ai.results && state.ai.results.ration;
  if (!r) {
    txt(ctx, '–', W / 2, H / 2, { size: 12, color: c.dim, align: 'center' });
    return;
  }
  const x0 = 62;
  const x1 = W - 36;
  const total = Math.max(1, r.totalDays);
  const maxD = Math.max(30, Math.ceil(total / 30) * 30);
  const xOf = (d) => x0 + (Math.min(d, maxD) / maxD) * (x1 - x0);
  const y = 84;
  const h = 30;
  ctx.fillStyle = c.grid;
  rr(ctx, x0, y, x1 - x0, h, 4);
  ctx.fill();
  const wDry = xOf(r.dryDays) - x0;
  const wFresh = xOf(r.dryDays + r.freshDays) - xOf(r.dryDays);
  if (wDry > 0) {
    ctx.fillStyle = c.amber;
    rr(ctx, x0, y, wDry, h, 4);
    ctx.fill();
  }
  if (wFresh > 0) {
    ctx.fillStyle = c.cyan;
    rr(ctx, xOf(r.dryDays), y, wFresh, h, 4);
    ctx.fill();
  }
  // day ticks
  for (let d = 0; d <= maxD; d += 15) {
    const x = xOf(d);
    ctx.strokeStyle = c.line;
    ctx.beginPath();
    ctx.moveTo(x, y + h + 4);
    ctx.lineTo(x, y + h + 10);
    ctx.stroke();
    txt(ctx, `${d}d`, x, y + h + 24, { size: 9, color: c.dim, align: 'center' });
  }
  // 90-day goal marker
  if (maxD >= 90) {
    const xg = xOf(90);
    ctx.strokeStyle = c.emerald;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(xg, y - 8);
    ctx.lineTo(xg, y + h + 4);
    ctx.stroke();
    ctx.setLineDash([]);
    txt(ctx, '90d', xg, y - 12, { size: 9, color: c.emerald, align: 'center' });
  }
  txt(ctx, `${r.totalDays} d`, xOf(total), y - 12, { size: 16, color: r.totalDays < 30 ? c.crimson : c.emerald, align: 'center' });
  // legend
  ctx.fillStyle = c.amber;
  ctx.fillRect(x0, 34, 10, 10);
  txt(ctx, `${t('ai.report.ration.legendDry')} ${r.dryDays} d`, x0 + 16, 43, { size: 11, color: c.text });
  ctx.fillStyle = c.cyan;
  ctx.fillRect(x0 + 200, 34, 10, 10);
  txt(ctx, `${t('ai.report.ration.legendFresh')} ${r.freshDays} d`, x0 + 216, 43, { size: 11, color: c.text });
  txt(ctx, t('ai.report.ration.burnLine', { burn: r.burn, kcal: Math.round(r.kcalDry + r.kcalFresh) }), x0, 160, { size: 10, color: c.dim });
  txt(ctx, t('ai.report.ration.freezerLine', { t: r.freezerC, spoilC: r.spoilC, risk: t(`ai.report.ration.risk.${r.risk}`) }), x0, 180, { size: 11, color: r.risk === 'high' ? c.crimson : c.emerald });
}

// S17f: crop sweep — per-bed moisture and health tracks with threshold ticks + nutrient value.
function drawPestScan(ctx, state) {
  const c = colors();
  ctx.fillStyle = c.panel;
  ctx.fillRect(0, 0, W, H);
  const s = state.ai.results && state.ai.results.pestScan;
  if (!s) {
    txt(ctx, '–', W / 2, H / 2, { size: 12, color: c.dim, align: 'center' });
    return;
  }
  const plots = ((state.farm && state.farm.plots) || []).filter((p) => !p.dead && p.status !== 'fallow').slice(0, 6);
  const x0 = 26;
  const x1 = W - 22;
  const nameW = 132;
  const trackX = x0 + nameW;
  const trackW = Math.floor((x1 - trackX) / 2) - 52;
  const mX = trackX;
  const hX = trackX + trackW + 56;
  const y0 = 36;
  const rowH = plots.length ? Math.min(30, (H - y0 - 10) / plots.length) : 30;
  txt(ctx, t('ai.report.pest.colM'), mX, 20, { size: 9, color: c.dim });
  txt(ctx, t('ai.report.pest.colH'), hX, 20, { size: 9, color: c.dim });
  txt(ctx, t('ai.report.pest.colN'), x1, 20, { size: 9, color: c.dim, align: 'right' });
  const risky = new Set((s.plots || []).map((p) => p.plotId));
  plots.forEach((p, i) => {
    const y = y0 + i * rowH;
    txt(ctx, plotName(p.id, state), x0, y + 15, { size: 10, color: risky.has(p.id) ? c.text : c.dim });
    const m = clamp(Number(p.moisture) || 0, 0, 100);
    const h = clamp(Number(p.health) || 0, 0, 100);
    const npk = Math.min(Number(p.n) || 0, Number(p.p) || 0, Number(p.k) || 0);
    const bar = (bx, val, tick, okMin, okMax) => {
      const by = y + 5;
      const bh = 10;
      ctx.fillStyle = c.grid;
      rr(ctx, bx, by, trackW, bh, 3);
      ctx.fill();
      const bad = val > okMax || val < okMin;
      ctx.fillStyle = bad ? c.crimson : c.cyan;
      rr(ctx, bx, by, Math.max(2, (trackW * val) / 100), bh, 3);
      ctx.fill();
      const tx = bx + (trackW * tick) / 100;
      ctx.strokeStyle = c.amber;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx, by - 2);
      ctx.lineTo(tx, by + bh + 2);
      ctx.stroke();
      txt(ctx, `${Math.round(val)}`, bx + trackW + 6, y + 15, { size: 9, color: bad ? c.crimson : c.dim });
    };
    bar(mX, m, 80, 0, 80);
    bar(hX, h, 55, 55, 100);
    txt(ctx, String(Math.round(npk)), x1, y + 15, { size: 10, color: npk < 20 ? c.crimson : c.dim, align: 'right' });
  });
}

// S17f: gate watch — counts from the last 7 days of visitor and home-event logs.
function drawGateDigest(ctx, state, ms) {
  const c = colors();
  ctx.fillStyle = c.panel;
  ctx.fillRect(0, 0, W, H);
  const g = state.ai.results && state.ai.results.gateDigest;
  if (!g) {
    txt(ctx, '–', W / 2, H / 2, { size: 12, color: c.dim, align: 'center' });
    return;
  }
  const rows = [
    [t('ai.report.gate.rowVisits'), g.visits, c.cyan],
    [t('ai.report.gate.rowGreet'), g.greet, c.emerald],
    [t('ai.report.gate.rowRob'), g.robbed, c.crimson],
    [t('ai.report.gate.rowHome'), g.home, c.amber],
  ];
  const maxV = Math.max(1, ...rows.map((r) => r[1]));
  const x0 = 148;
  const x1 = W - 56;
  rows.forEach(([label, v, col], i) => {
    const y = 30 + i * 40;
    txt(ctx, label, x0 - 10, y + 15, { size: 10, color: c.dim, align: 'right' });
    ctx.fillStyle = c.grid;
    rr(ctx, x0, y, x1 - x0, 20, 4);
    ctx.fill();
    const w = Math.max(v > 0 ? 4 : 0, ((x1 - x0) * v) / maxV);
    if (w > 0) {
      ctx.fillStyle = col;
      rr(ctx, x0, y, w, 20, 4);
      ctx.fill();
    }
    txt(ctx, String(v), x1 + 8, y + 15, { size: 14, color: col });
    if (ms > 0 && v > 0) {
      const pulse = 0.45 + 0.35 * Math.sin(ms / 240 + i);
      ctx.fillStyle = col;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(x0 + w, y + 10, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  });
  txt(ctx, t('ai.report.gate.suspect', { n: g.sus }), 22, 22, { size: 9, color: g.sus > 0 ? c.crimson : c.dim });
  txt(ctx, t('ai.report.gate.gift', { n: g.gift }), 22, H - 10, { size: 9, color: c.dim });
}

function drawReport(ctx, state, jobId, ms) {
  if (jobId === 'forecast') drawForecast(ctx, state, ms);
  else if (jobId === 'diagnose') drawDiagnose(ctx, state, ms);
  else if (jobId === 'ruleSuggest') drawRuleSuggest(ctx, state);
  else if (jobId === 'audit') drawAudit(ctx, state, ms);
  else if (jobId === 'powerPlan') drawPowerPlan(ctx, state, ms);
  else if (jobId === 'ration') drawRation(ctx, state);
  else if (jobId === 'pestScan') drawPestScan(ctx, state);
  else if (jobId === 'gateDigest') drawGateDigest(ctx, state, ms);
}

// ── controller ─────────────────────────────────────────────────────────────────

const GOTO = {
  forecast: { tab: 'command', key: 'ai.report.goto.command' },
  diagnose: { tab: 'farm', key: 'ai.report.goto.farm' },
  ruleSuggest: { tab: 'energy', key: 'ai.report.goto.energy' },
  audit: { tab: 'warroom', key: 'ai.report.goto.warroom' },
  powerPlan: { tab: 'command', key: 'ai.report.goto.command' },
  ration: { tab: 'life', key: 'ai.report.goto.life' },
  pestScan: { tab: 'farm', key: 'ai.report.goto.farm' },
  gateDigest: { tab: 'warroom', key: 'ai.report.goto.warroom' },
};

export function createAiReport(modalRoot) {
  let isOpen = false;
  let rafId = 0;
  let keyHandler = null;
  let lastFocus = null;
  let curJob = null;
  let curSeed = null;

  function isReduced(state) {
    if (state && state.settings && state.settings.reduceMotion) return true;
    return !!document.documentElement && document.documentElement.getAttribute('data-reduce-motion') === 'on';
  }

  function stopAnim() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function startDraw(state, jobId) {
    stopAnim();
    const canvas = modalRoot.querySelector('.ai-report-canvas');
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const drawAt = (ms) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      drawReport(ctx, state, jobId, ms);
    };
    drawAt(0);
    if (!isReduced(state)) {
      const t0 = performance.now();
      const tick = (now) => {
        drawAt(now - t0);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }
  }

  function sugHtml(state, jobId) {
    if (jobId !== 'ruleSuggest') return '';
    const sug = (state.ai.results && Array.isArray(state.ai.results.suggestions) && state.ai.results.suggestions) || [];
    if (!sug.length) return '';
    return `<div class="ai-report-sug">${sug
      .map((s, idx) => {
        const nm = s.name && typeof s.name === 'object' ? (getLang() === 'th' ? s.name.th : s.name.en) : String(s.name || '');
        const expr = `${(s.conditions || []).map(condLabel).join(` ${s.join || 'AND'} `)} → ${(s.actions || []).map(actLabel).join(' ')}`;
        return `<div class="ai-report-sug-row"><div class="ai-report-sug-main"><div class="ai-report-sug-name">${esc(nm)}</div><div class="ai-report-sug-expr">${esc(expr)}</div></div><button type="button" class="btn btn-cyan btn-xs" data-action="ai-add-suggestion" data-idx="${idx}">${esc(t('ai.results.add'))}</button></div>`;
      })
      .join('')}</div>`;
  }

  function render(state, seed, jobId) {
    if (!modalRoot || !AI_REPORT_JOBS.includes(jobId)) return false;
    const nar = aiReportNarrative(state, seed, jobId);
    const job = getAiJob(jobId);
    if (!nar || !job) return false;
    const lj = state.ai.lastJob || {};
    const clock = Number.isFinite(lj.clock) ? lj.clock : state.clockMin;
    const jobName = t(job.nameKey);
    const meta = t('ai.report.meta', { tier: nar.tier, acc: nar.acc, day: dayOf(clock), hm: fmtHM(clock), xp: nar.xp });
    const go = GOTO[jobId] || null;
    const canvasLabel = t(`ai.report.canvas.${jobId}`);
    modalRoot.innerHTML = `
      <div class="modal-backdrop ai-report-backdrop" data-action="modal-backdrop">
        <div class="modal ai-report" role="dialog" aria-modal="true" aria-labelledby="aiReportTitle" data-report="${esc(jobId)}">
          <div class="ai-report-head">
            <div class="ai-report-head-main">
              <div class="ai-report-kicker">${esc(t('ai.report.kicker'))} · ${esc(jobName)}</div>
              <div class="ai-report-title" id="aiReportTitle"><span class="ai-report-ico">${icon(job.icon)}</span>${esc(jobName)}</div>
              <div class="ai-report-meta">${esc(meta)}</div>
            </div>
            <button type="button" class="ai-report-x" data-action="ai-report-close" aria-label="${esc(t('ai.report.close'))}">${icon('x')}</button>
          </div>
          <div class="ai-report-canvas-wrap"><canvas class="ai-report-canvas" role="img" aria-label="${esc(canvasLabel)}"></canvas></div>
          <div class="ai-report-analysis">
            <div class="ai-report-k">${esc(t('ai.report.analysis'))}</div>
            <ul>${nar.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
          </div>
          <div class="ai-report-buff" data-b="reportBuff"><span class="ai-report-buff-lock">${esc(t('ai.report.buff.lock'))}</span><span class="ai-report-buff-desc">${esc(t(job.buffKey))}</span></div>
          ${sugHtml(state, jobId)}
          <div class="modal-actions ai-report-actions">
            ${go ? `<button type="button" class="btn btn-ghost" data-action="ai-report-goto" data-tab="${esc(go.tab)}">${esc(t(go.key))}</button>` : ''}
            <button type="button" class="btn btn-primary" data-action="ai-report-close">${esc(t('ai.report.close'))}</button>
          </div>
        </div>
      </div>`;
    startDraw(state, jobId);
    return true;
  }

  function bindKeys() {
    keyHandler = (e) => {
      if (!isOpen || e.key !== 'Tab') return; // Esc / backdrop closing stays with main.js
      const modal = modalRoot.querySelector('.ai-report');
      if (!modal) return;
      const items = [...modal.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.getBoundingClientRect().width > 0);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !modal.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !modal.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', keyHandler, true);
  }

  function focusPrimary() {
    const primary = modalRoot.querySelector('.ai-report-actions .btn-primary') || modalRoot.querySelector('.ai-report button');
    try {
      if (primary) primary.focus({ preventScroll: true });
    } catch {
      /* focus options unsupported */
    }
  }

  function open(state, seed, jobId) {
    if (!modalRoot) return false;
    const firstOpen = !isOpen;
    if (firstOpen) lastFocus = document.activeElement;
    isOpen = true;
    curJob = jobId;
    curSeed = seed;
    if (!render(state, seed, jobId)) {
      isOpen = false;
      curJob = null;
      return false;
    }
    if (firstOpen) {
      bindKeys();
      document.body.classList.add('has-ai-report');
    }
    focusPrimary();
    return true;
  }

  /** Re-render in place (e.g. after ADD RULE removed a suggestion) while the card stays open. */
  function redraw(state, seed) {
    if (!isOpen || !curJob) return;
    curSeed = seed;
    render(state, curSeed, curJob);
    focusPrimary();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    stopAnim();
    if (keyHandler) document.removeEventListener('keydown', keyHandler, true);
    keyHandler = null;
    if (modalRoot) modalRoot.innerHTML = '';
    document.body.classList.remove('has-ai-report');
    curJob = null;
    const f = lastFocus;
    lastFocus = null;
    try {
      if (f && f.isConnected && typeof f.focus === 'function') f.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }

  return { open, redraw, close, isOpen: () => isOpen, getJobId: () => curJob };
}
