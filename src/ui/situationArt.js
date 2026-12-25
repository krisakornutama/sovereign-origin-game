// src/ui/situationArt.js — S22: Canvas 2D illustrations for the DECISION MATRIX popup.
// One painted scene per situation (8 crisis events, home water leak, 5 outpost side events,
// visitor at the gate), drawn from real state only. No external image files are loaded —
// every pixel is procedural Canvas 2D so the offline / zero-asset rules stay intact.
//
// Rules the scenes follow:
//   - never reveal a hidden variant or intent (no knock variant, no parcel contents, no visitor intent)
//   - state values shown are the real ones (battery SOC/temp, freezer temp, tank litres, tank level,
//     valve open/closed, LIGHTS relay on/off) so the picture matches the WAR-ROOM readouts
//   - animation is driven by the `ms` argument; pass 0 for one static frame (reduce motion)
//   - Thai / English captions come in through `labels` (built by ui/decisionPopup.js via t())

import { getCanvasTheme } from './charts.js';

export const ART_W = 640;
export const ART_H = 228;
const W = ART_W;
const H = ART_H;
const MONO = '"Cascadia Mono", "SF Mono", Consolas, "Courier New", monospace';

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const STARS = Array.from({ length: 44 }, (_, i) => ({
  x: 8 + hash(i * 3.17 + 1.3) * (W - 16),
  y: 8 + hash(i * 7.31 + 2.7) * 112,
  r: 0.5 + hash(i * 5.3 + 4.1) * 1.0,
  a: 0.2 + hash(i * 9.1 + 6.7) * 0.5,
}));

function colors() {
  let th = {};
  try {
    th = getCanvasTheme() || {};
  } catch {
    th = {};
  }
  return {
    amber: th.solar || '#ffb020',
    cyan: th.load || '#38d4ff',
    crimson: th.danger || '#ff4d6d',
    emerald: th.soc || '#2ee6a6',
    steel: '#6f8fc7',
    text: '#d7e6fb',
    dim: '#8aa6cc',
  };
}

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function txt(ctx, s, x, y, o = {}) {
  ctx.font = `${o.weight || 600} ${o.size || 10}px ${MONO}`;
  ctx.fillStyle = o.color || '#d7e6fb';
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.base || 'alphabetic';
  ctx.fillText(String(s), x, y);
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

function glow(ctx, x, y, r, rgb, a = 0.5) {
  const g = ctx.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function bg(ctx, a, b, d) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, a);
  g.addColorStop(0.62, b);
  g.addColorStop(1, d);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function stars(ctx, maxY = 112) {
  for (const s of STARS) {
    if (s.y > maxY) continue;
    ctx.fillStyle = `rgba(190,214,255,${s.a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function treeline(ctx, yBase, color, seed = 3) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, yBase + 20);
  for (let x = 0; x <= W; x += 36) {
    const h = 12 + hash(x * 0.37 + seed) * 24;
    ctx.lineTo(x + 18, yBase - h);
    ctx.lineTo(x + 36, yBase);
  }
  ctx.lineTo(W, yBase + 20);
  ctx.closePath();
  ctx.fill();
}

function ground(ctx, y, a, b) {
  const g = ctx.createLinearGradient(0, y, 0, H);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  ctx.fillStyle = g;
  ctx.fillRect(0, y, W, H - y);
  ctx.strokeStyle = 'rgba(80,120,180,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, y + 0.5);
  ctx.lineTo(W, y + 0.5);
  ctx.stroke();
}

function rain(ctx, u, n, color, alpha, slant = -2.4, len = 14) {
  for (let i = 0; i < n; i++) {
    const bx = hash(i * 3.7 + 1.1) * W;
    const speed = 0.09 + hash(i * 5.3 + 2.2) * 0.1;
    const off = u ? (u * speed + hash(i * 7.9 + 0.4) * H) % H : hash(i * 7.9 + 0.4) * H;
    const y = 20 + off;
    const x = bx + y * slant * 0.12;
    ctx.strokeStyle = color;
    ctx.globalAlpha = clamp01(alpha * (0.6 + hash(i * 2.3) * 0.4));
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + slant, y + len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Generic anonymous figure silhouette (never an identified person). y = feet baseline. */
function person(ctx, x, y, s, fill, rim, dir = 1) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y - 68 * s, 9.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 14 * s, y);
  ctx.lineTo(x - 13 * s, y - 40 * s);
  ctx.quadraticCurveTo(x - 11 * s, y - 56 * s, x, y - 58 * s);
  ctx.quadraticCurveTo(x + 11 * s, y - 56 * s, x + 13 * s, y - 40 * s);
  ctx.lineTo(x + 14 * s, y);
  ctx.closePath();
  ctx.fill();
  if (rim) {
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(x, y - 68 * s, 9.5 * s, dir > 0 ? -1.2 : Math.PI - 0.55, dir > 0 ? 0.55 : Math.PI + 1.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + dir * 4 * s, y - 58 * s);
    ctx.quadraticCurveTo(x + dir * 12 * s, y - 50 * s, x + dir * 13 * s, y - 34 * s);
    ctx.lineTo(x + dir * 14 * s, y - 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/** Vertical progress bar filled from the bottom. */
function bar(ctx, x, y, w, h, frac, color, dim = false) {
  ctx.fillStyle = dim ? 'rgba(90,120,165,0.2)' : 'rgba(90,120,165,0.28)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(140,175,220,0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y + h - 2 - (h - 4) * clamp01(frac), w - 4, (h - 4) * clamp01(frac));
}

function thermoGauge(ctx, x, yTop, h, frac, color) {
  const tw = 12;
  ctx.strokeStyle = 'rgba(180,205,235,0.55)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, yTop, tw, h - 10, 6);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + tw / 2, yTop + h - 6, 10, 0, Math.PI * 2);
  ctx.stroke();
  const colH = (h - 26) * clamp01(frac) + 8;
  ctx.fillStyle = color;
  rr(ctx, x + 3, yTop + h - 12 - colH, tw - 6, colH, 3);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + tw / 2, yTop + h - 6, 6.5, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i <= 4; i++) {
    const y = yTop + 8 + ((h - 22) * i) / 4;
    ctx.strokeStyle = 'rgba(180,205,235,0.4)';
    ctx.beginPath();
    ctx.moveTo(x + tw + 3, y);
    ctx.lineTo(x + tw + 9, y);
    ctx.stroke();
  }
}

/** Shared caption band (top) + feed / clock HUD strip (bottom). */
function frame(ctx, labels, tone) {
  const g = ctx.createLinearGradient(0, 0, 0, 30);
  g.addColorStop(0, 'rgba(3,8,18,0.9)');
  g.addColorStop(1, 'rgba(3,8,18,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 30);
  ctx.save();
  ctx.beginPath();
  ctx.rect(10, 0, W - 20, 28);
  ctx.clip();
  txt(ctx, String((labels && labels.caption) || ''), 12, 17, { size: 9.5, weight: 700, color: tone || '#ffd27a' });
  ctx.restore();

  ctx.fillStyle = 'rgba(3,8,18,0.78)';
  ctx.fillRect(0, H - 20, W, 20);
  ctx.strokeStyle = 'rgba(72,110,170,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, H - 20.5);
  ctx.lineTo(W, H - 20.5);
  ctx.stroke();
  txt(ctx, String((labels && labels.feed) || ''), 12, H - 6, { size: 9, weight: 700, color: '#8aa6cc' });
  txt(ctx, String((labels && labels.clock) || ''), W - 12, H - 6, { size: 9, weight: 700, color: '#8aa6cc', align: 'right' });
}

// ── 1. crisis: storm_outage — lightning, leaning pole, dark house, battery SOC ──
function sceneStormOutage(ctx, state, u, c, labels) {
  bg(ctx, '#040a18', '#0a1830', '#050d1c');
  stars(ctx, 70);
  ctx.fillStyle = '#12233d';
  for (const [x, y, w, h] of [[40, 26, 150, 44], [140, 18, 190, 52], [300, 26, 160, 40], [460, 20, 170, 48], [560, 34, 120, 36]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const flash = u ? 0.35 + 0.55 * Math.abs(Math.sin(u / 140)) : 0.72;
  glow(ctx, 128, 96, 120, '255,236,170', 0.22 * flash);
  ctx.fillStyle = `rgba(255,240,190,${flash})`;
  ctx.beginPath();
  ctx.moveTo(146, 34);
  ctx.lineTo(112, 96);
  ctx.lineTo(134, 96);
  ctx.lineTo(100, 162);
  ctx.lineTo(118, 112);
  ctx.lineTo(96, 112);
  ctx.lineTo(126, 34);
  ctx.closePath();
  ctx.fill();
  rain(ctx, u, 50, 'rgba(150,190,245,0.6)', 0.36, -3.2, 15);
  ground(ctx, 172, '#0a1830', '#040a16');
  // leaning utility pole + sagging wires
  ctx.strokeStyle = '#040a16';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(84, 180);
  ctx.lineTo(62, 46);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(48, 58);
  ctx.lineTo(80, 62);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(110,150,215,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(78, 62);
  ctx.quadraticCurveTo(210, 118, 344, 82);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(52, 60);
  ctx.quadraticCurveTo(190, 140, 344, 94);
  ctx.stroke();
  // house facade with dead windows
  const wall = ctx.createLinearGradient(0, 80, 0, 180);
  wall.addColorStop(0, '#0c1f3e');
  wall.addColorStop(1, '#071227');
  ctx.fillStyle = wall;
  ctx.fillRect(340, 86, 262, 88);
  ctx.fillStyle = '#040c1a';
  ctx.fillRect(326, 78, 290, 10);
  ctx.strokeStyle = 'rgba(86,132,200,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(340.5, 86.5, 261, 87);
  for (const wx of [362, 438, 514]) {
    ctx.fillStyle = '#050d1d';
    ctx.fillRect(wx, 104, 52, 40);
    ctx.strokeStyle = 'rgba(96,138,205,0.45)';
    ctx.strokeRect(wx + 0.5, 104.5, 51, 39);
    ctx.strokeStyle = 'rgba(5,13,29,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(wx + 26, 104);
    ctx.lineTo(wx + 26, 144);
    ctx.moveTo(wx, 124);
    ctx.lineTo(wx + 52, 124);
    ctx.stroke();
    ctx.fillStyle = 'rgba(80,120,190,0.12)';
    ctx.fillRect(wx + 3, 107, 18, 32);
  }
  ctx.fillStyle = '#040c1a';
  ctx.fillRect(404, 144, 34, 30);
  // inverter / battery box with real SOC
  ctx.fillStyle = '#0b1e3a';
  ctx.fillRect(446, 142, 138, 44);
  ctx.strokeStyle = 'rgba(56,212,255,0.5)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(446.5, 142.5, 137, 43);
  const soc = clamp01(num(state.energy && state.energy.battery && state.energy.battery.soc, 58) / 100);
  for (let i = 0; i < 5; i++) {
    const on = soc > (i + 0.15) / 5;
    ctx.fillStyle = on ? c.amber : 'rgba(90,120,165,0.3)';
    ctx.fillRect(458 + i * 18, 154, 12, 16);
  }
  txt(ctx, `SOC ${Math.round(soc * 100)}%`, 458, 181, { size: 8.5, weight: 700, color: c.cyan });
  const blink = u ? 0.35 + 0.65 * Math.abs(Math.sin(u / 220)) : 0.9;
  ctx.fillStyle = `rgba(255,77,109,${blink})`;
  ctx.beginPath();
  ctx.arc(570, 151, 3, 0, Math.PI * 2);
  ctx.fill();
  txt(ctx, 'OFFLINE', 566, 181, { size: 8, weight: 700, color: c.crimson, align: 'right' });
  frame(ctx, labels, c.amber);
}

// ── 2. crisis: perimeter_breach — cut fence, motion arcs, camera, floodlight if LIGHTS on ──
function scenePerimeterBreach(ctx, state, u, c, labels) {
  bg(ctx, '#050b1c', '#0a1732', '#06101f');
  stars(ctx, 110);
  glow(ctx, 560, 44, 52, '150,185,255', 0.18);
  ctx.fillStyle = '#d8e6ff';
  ctx.beginPath();
  ctx.arc(560, 44, 10, 0, Math.PI * 2);
  ctx.fill();
  treeline(ctx, 152, '#071226', 5);
  ground(ctx, 158, '#0c1c38', '#050d1e');
  ctx.fillStyle = '#071226';
  ctx.fillRect(40, 112, 90, 46);
  ctx.beginPath();
  ctx.moveTo(32, 112);
  ctx.lineTo(85, 84);
  ctx.lineTo(138, 112);
  ctx.closePath();
  ctx.fill();
  // fence with a breach gap between x 288 and 352
  ctx.strokeStyle = 'rgba(90,132,196,0.55)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= W; x += 64) {
    if (x >= 288 && x <= 352) continue;
    ctx.beginPath();
    ctx.moveTo(x, 118);
    ctx.lineTo(x, 178);
    ctx.stroke();
  }
  ctx.lineWidth = 1.4;
  for (const y of [132, 148, 164]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(282, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(358, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,176,32,0.7)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(282, 132);
  ctx.lineTo(300, 138);
  ctx.lineTo(292, 150);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(358, 148);
  ctx.lineTo(340, 152);
  ctx.lineTo(348, 166);
  ctx.stroke();
  // generic intruder silhouette beyond the gap
  person(ctx, 328, 168, 0.92, '#02060e', 'rgba(255,176,32,0.55)', -1);
  for (let i = 0; i < 3; i++) {
    const a = u ? 0.35 + 0.55 * Math.abs(Math.sin(u / 260 - i * 0.7)) : 0.78 - i * 0.18;
    ctx.strokeStyle = `rgba(255,176,32,${clamp01(a)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(328, 110, 22 + i * 9, -1.05, 0.25);
    ctx.stroke();
  }
  ctx.strokeStyle = c.amber;
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.9;
  for (const [cx, cy, dx, dy] of [[268, 92, 1, 1], [388, 92, -1, 1], [268, 180, 1, -1], [388, 180, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * 10, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * 10);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // camera pole
  ctx.fillStyle = '#061225';
  ctx.fillRect(592, 74, 5, 104);
  ctx.fillStyle = '#0d2344';
  ctx.fillRect(566, 66, 32, 16);
  ctx.strokeStyle = 'rgba(56,212,255,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(566.5, 66.5, 31, 15);
  const scan = u ? 0.4 + 0.5 * Math.abs(Math.sin(u / 320)) : 0.7;
  ctx.fillStyle = `rgba(56,212,255,${scan})`;
  ctx.beginPath();
  ctx.arc(570, 74, 2.4, 0, Math.PI * 2);
  ctx.fill();
  // floodlight follows the real LIGHTS relay + blackout state
  const lightsOn = !!(state.energy && state.energy.relays && state.energy.relays.LIGHTS && state.energy.relays.LIGHTS.on) && !(state.energy.inverter && state.energy.inverter.blackout);
  ctx.fillStyle = '#0b1e3a';
  ctx.fillRect(84, 104, 8, 70);
  if (lightsOn) {
    const cone = ctx.createLinearGradient(0, 104, 0, 190);
    cone.addColorStop(0, 'rgba(255,220,140,0.42)');
    cone.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(88, 104);
    ctx.lineTo(232, 190);
    ctx.lineTo(20, 190);
    ctx.closePath();
    ctx.fill();
    glow(ctx, 88, 104, 30, '255,210,120', 0.5);
    ctx.fillStyle = '#ffe4a3';
    ctx.beginPath();
    ctx.arc(88, 102, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#31445f';
    ctx.beginPath();
    ctx.arc(88, 102, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  txt(ctx, 'FENCE 01 · MOTION', 104, 190, { size: 8.5, weight: 700, color: c.dim });
  frame(ctx, labels, lightsOn ? c.amber : c.cyan);
}

// ── 3. crisis: thermal_spike — hard sun, freezer + battery temperatures, greenhouse ──
function sceneThermalSpike(ctx, state, u, c, labels) {
  bg(ctx, '#1a1408', '#2a1d0c', '#120c05');
  glow(ctx, 92, 66, 96, '255,196,90', 0.55);
  ctx.fillStyle = '#ffcf6b';
  ctx.beginPath();
  ctx.arc(92, 66, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,90,0.6)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (u ? u / 4000 : 0);
    ctx.beginPath();
    ctx.moveTo(92 + Math.cos(a) * 31, 66 + Math.sin(a) * 31);
    ctx.lineTo(92 + Math.cos(a) * 40, 66 + Math.sin(a) * 40);
    ctx.stroke();
  }
  ground(ctx, 170, '#2a1f0e', '#120c05');
  for (let i = 0; i < 4; i++) {
    const yy = 60 + i * 16;
    ctx.strokeStyle = `rgba(255,196,90,${0.28 - i * 0.04})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let x = 132; x <= 330; x += 8) {
      const y = yy + Math.sin(x / 18 + i * 1.7 + (u ? u / 160 : 0)) * 2.4;
      if (x === 132) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // greenhouse
  ctx.fillStyle = '#0e2036';
  ctx.fillRect(392, 104, 214, 74);
  const glass = ctx.createLinearGradient(0, 104, 0, 178);
  glass.addColorStop(0, 'rgba(255,200,110,0.3)');
  glass.addColorStop(1, 'rgba(120,170,220,0.14)');
  ctx.fillStyle = glass;
  ctx.fillRect(392, 104, 214, 74);
  ctx.strokeStyle = 'rgba(255,196,90,0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(392.5, 104.5, 213, 73);
  for (const x of [445, 499, 553]) {
    ctx.beginPath();
    ctx.moveTo(x, 104);
    ctx.lineTo(x, 178);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(392, 140);
  ctx.lineTo(606, 140);
  ctx.stroke();
  for (const x of [420, 474, 528, 582]) {
    ctx.fillStyle = '#2d6a4a';
    ctx.beginPath();
    ctx.ellipse(x, 168, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f8a5c';
    ctx.fillRect(x - 1, 160, 2, 9);
  }
  // freezer box with real freezer / battery temperatures
  ctx.fillStyle = '#0b1e3a';
  ctx.fillRect(148, 118, 132, 60);
  ctx.strokeStyle = 'rgba(56,212,255,0.5)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(148.5, 118.5, 131, 59);
  const ft = num(state.energy && state.energy.freezer && state.energy.freezer.tempC, 6);
  bar(ctx, 162, 140, 74, 10, clamp01(ft / 20), ft > 10 ? c.crimson : c.amber);
  txt(ctx, `FREEZER ${ft.toFixed(1)}°C`, 162, 132, { size: 8.5, weight: 700, color: ft > 10 ? c.crimson : c.cyan });
  const bt = num(state.energy && state.energy.battery && state.energy.battery.tempC, 30);
  txt(ctx, `BATT ${bt.toFixed(1)}°C`, 162, 170, { size: 8.5, weight: 700, color: bt > 42 ? c.crimson : c.dim });
  ctx.strokeStyle = c.crimson;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(330, 120);
  ctx.lineTo(356, 164);
  ctx.lineTo(304, 164);
  ctx.closePath();
  ctx.stroke();
  txt(ctx, '!', 330, 157, { size: 15, weight: 700, color: c.crimson, align: 'center' });
  frame(ctx, labels, c.amber);
}

// ── 4. crisis: sensor_drift — soil probe + display comparing raw vs true readings ──
function sceneSensorDrift(ctx, state, u, c, labels) {
  bg(ctx, '#061021', '#0a1a33', '#050d1c');
  ground(ctx, 138, '#2a2016', '#120d08');
  for (let x = 40; x < 300; x += 34) {
    ctx.strokeStyle = 'rgba(46,230,166,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 138);
    ctx.quadraticCurveTo(x + 8, 118, x + 3, 108);
    ctx.stroke();
    ctx.fillStyle = 'rgba(46,230,166,0.5)';
    ctx.beginPath();
    ctx.ellipse(x + 3, 108, 3, 7, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = 'rgba(120,92,60,0.35)';
    ctx.beginPath();
    ctx.arc(hash(i * 4.3 + 1) * 310, 148 + hash(i * 6.7 + 2) * 56, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // probe stake pushed into the soil
  ctx.strokeStyle = '#8aa6cc';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(176, 96);
  ctx.lineTo(176, 176);
  ctx.stroke();
  ctx.fillStyle = '#38d4ff';
  ctx.fillRect(168, 170, 16, 10);
  ctx.strokeStyle = 'rgba(56,212,255,0.6)';
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(176, 180);
  ctx.lineTo(176, 198);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(138,166,204,0.7)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(176, 96);
  ctx.bezierCurveTo(200, 70, 320, 70, 382, 96);
  ctx.stroke();
  // display unit
  ctx.fillStyle = '#0b1e3a';
  rr(ctx, 378, 60, 232, 126, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56,212,255,0.55)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(378.5, 60.5, 231, 125);
  ctx.fillStyle = '#04121f';
  ctx.fillRect(392, 74, 204, 96);
  ctx.strokeStyle = 'rgba(56,212,255,0.35)';
  ctx.strokeRect(392.5, 74.5, 203, 95);
  ctx.strokeStyle = 'rgba(56,212,255,0.12)';
  ctx.lineWidth = 1;
  for (let x = 432; x < 596; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 78);
    ctx.lineTo(x, 166);
    ctx.stroke();
  }
  for (let y = 100; y < 166; y += 22) {
    ctx.beginPath();
    ctx.moveTo(396, y);
    ctx.lineTo(594, y);
    ctx.stroke();
  }
  // RAW (drifted high) vs TRUE (real moisture)
  const rawPct = 0.78;
  const truePct = 0.56;
  bar(ctx, 410, 108, 34, 50, rawPct, c.amber);
  bar(ctx, 456, 108, 34, 50, truePct, c.emerald);
  txt(ctx, 'RAW', 410, 168, { size: 8, weight: 700, color: c.amber });
  txt(ctx, 'SOIL', 456, 168, { size: 8, weight: 700, color: c.emerald });
  const yRaw = 156 - rawPct * 46;
  const yTrue = 156 - truePct * 46;
  ctx.fillStyle = 'rgba(255,77,109,0.2)';
  ctx.fillRect(506, Math.min(yRaw, yTrue), 68, Math.abs(yTrue - yRaw));
  ctx.strokeStyle = c.crimson;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(540, yTrue);
  ctx.lineTo(540, yRaw);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(536, yRaw + 4);
  ctx.lineTo(540, yRaw);
  ctx.lineTo(544, yRaw + 4);
  ctx.stroke();
  const blink = u ? 0.45 + 0.45 * Math.abs(Math.sin(u / 300)) : 0.85;
  txt(ctx, '+8% DRIFT', 508, 94, { size: 9, weight: 700, color: `rgba(255,77,109,${blink})` });
  txt(ctx, 'SENSOR-04 · CALIBRATION', 394, 184, { size: 7.6, weight: 700, color: c.dim });
  frame(ctx, labels, c.cyan);
}

// ── 5. crisis: service_crash — three containers, one down with a flatline ──
function sceneServiceCrash(ctx, state, u, c, labels) {
  bg(ctx, '#050b18', '#0a1528', '#040912');
  ground(ctx, 178, '#0c1830', '#050b16');
  const boxes = [
    { x: 96, y: 92, w: 120, h: 84, down: false, label: 'API-01' },
    { x: 250, y: 78, w: 140, h: 98, down: true, label: 'CORE-02' },
    { x: 424, y: 92, w: 120, h: 84, down: false, label: 'DB-01' },
  ];
  for (const b of boxes) {
    ctx.fillStyle = b.down ? '#1a1220' : '#0b1e3a';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = b.down ? 'rgba(255,77,109,0.65)' : 'rgba(56,212,255,0.45)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = 'rgba(100,140,200,0.18)';
      ctx.beginPath();
      ctx.moveTo(b.x + 10, b.y + 18 + i * 16);
      ctx.lineTo(b.x + b.w - 10, b.y + 18 + i * 16);
      ctx.stroke();
    }
    txt(ctx, b.label, b.x + 12, b.y + b.h - 8, { size: 8.5, weight: 700, color: b.down ? c.crimson : c.dim });
    const blink = u ? 0.3 + 0.7 * Math.abs(Math.sin(u / (b.down ? 190 : 420))) : 0.85;
    ctx.fillStyle = b.down ? `rgba(255,77,109,${blink})` : `rgba(46,230,166,${blink})`;
    ctx.beginPath();
    ctx.arc(b.x + b.w - 14, b.y + 12, 3, 0, Math.PI * 2);
    ctx.fill();
    if (b.down) {
      ctx.fillStyle = '#12060c';
      ctx.fillRect(b.x + 16, b.y + 42, b.w - 32, 18);
      ctx.strokeStyle = c.crimson;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(b.x + 20, b.y + 51);
      ctx.lineTo(b.x + b.w - 20, b.y + 51);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(46,230,166,0.7)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) {
        const x = b.x + 16 + i * ((b.w - 32) / 10);
        const y = b.y + 51 + Math.sin(i * 1.4 + (u ? u / 220 : 0) + b.x) * 4;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#061020';
    ctx.fillRect(b.x + 10, b.y + b.h, 10, 8);
    ctx.fillRect(b.x + b.w - 20, b.y + b.h, 10, 8);
  }
  glow(ctx, 320, 70, 70, '255,77,109', u ? 0.16 + 0.16 * Math.abs(Math.sin(u / 190)) : 0.24);
  ctx.fillStyle = c.crimson;
  ctx.beginPath();
  ctx.moveTo(320, 44);
  ctx.lineTo(334, 68);
  ctx.lineTo(306, 68);
  ctx.closePath();
  ctx.fill();
  txt(ctx, '!', 320, 64, { size: 13, weight: 700, color: '#1a0509', align: 'center' });
  ctx.strokeStyle = 'rgba(110,150,215,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(216, 170);
  ctx.quadraticCurveTo(330, 200, 424, 170);
  ctx.stroke();
  txt(ctx, 'CONTAINER DOWN · 0 RESPONSES', 250, 198, { size: 8.5, weight: 700, color: c.crimson });
  frame(ctx, labels, c.crimson);
}

// ── 6. crisis: supply_freeze — blocked road, barrier, frost, crates and kcal stock ──
function sceneSupplyFreeze(ctx, state, u, c, labels) {
  bg(ctx, '#0b1320', '#1a2434', '#0a111b');
  treeline(ctx, 136, '#0a1420', 9);
  ground(ctx, 140, '#131c2a', '#080d14');
  // road to the horizon
  ctx.fillStyle = '#1c2635';
  ctx.beginPath();
  ctx.moveTo(300, 140);
  ctx.lineTo(340, 140);
  ctx.lineTo(520, 208);
  ctx.lineTo(120, 208);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,240,255,0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 9]);
  ctx.beginPath();
  ctx.moveTo(320, 144);
  ctx.lineTo(320, 206);
  ctx.stroke();
  ctx.setLineDash([]);
  // closed barrier arm
  ctx.fillStyle = '#0a1524';
  ctx.fillRect(294, 138, 10, 62);
  ctx.strokeStyle = c.crimson;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(276, 146);
  ctx.lineTo(368, 152);
  ctx.stroke();
  ctx.strokeStyle = '#f4f7fb';
  ctx.lineWidth = 5;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(276, 146);
  ctx.lineTo(368, 152);
  ctx.stroke();
  ctx.setLineDash([]);
  // supply truck stuck far down the road
  ctx.fillStyle = '#0a1420';
  ctx.fillRect(304, 120, 32, 14);
  ctx.fillRect(312, 113, 16, 8);
  ctx.beginPath();
  ctx.arc(312, 134, 3.5, 0, Math.PI * 2);
  ctx.arc(328, 134, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // snow / sleet specks
  for (let i = 0; i < 46; i++) {
    const bx = hash(i * 3.1 + 1) * W;
    const sp = 0.03 + hash(i * 4.7) * 0.05;
    const y = 24 + (u ? (u * sp + hash(i * 6.1) * 200) % 184 : hash(i * 6.1) * 184);
    const x = bx + Math.sin((u ? u / 500 : 0) + i) * 8;
    ctx.fillStyle = `rgba(225,240,255,${0.35 + hash(i * 2.9) * 0.5})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.2 + hash(i * 8.3) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // crates with frost caps
  for (const [x, y, w, h] of [[500, 156, 58, 42], [446, 168, 46, 30], [512, 134, 46, 22]]) {
    ctx.fillStyle = '#2a2118';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(240,248,255,0.55)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.moveTo(x + w, y);
    ctx.lineTo(x, y + h);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(225,240,255,0.75)';
  ctx.fillRect(512, 131, 46, 4);
  ctx.fillRect(500, 153, 58, 4);
  // real food stock
  const kcal = Math.round(num(state.food && state.food.kcalDry, 0) + num(state.food && state.food.kcalFresh, 0));
  txt(ctx, `${kcal} kcal`, 502, 192, { size: 9, weight: 700, color: c.cyan });
  // snowflake glyph
  const sx = 86;
  const sy = 74;
  glow(ctx, sx, sy, 34, '56,212,255', 0.2);
  ctx.strokeStyle = c.cyan;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(a) * 14, sy - Math.sin(a) * 14);
    ctx.lineTo(sx + Math.cos(a) * 14, sy + Math.sin(a) * 14);
    ctx.stroke();
  }
  txt(ctx, 'ROUTE CUT', 118, 78, { size: 9, weight: 700, color: c.cyan });
  // snow drift along the bottom edge
  ctx.fillStyle = 'rgba(225,240,255,0.12)';
  ctx.beginPath();
  ctx.ellipse(200, 210, 240, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  frame(ctx, labels, c.cyan);
}

// ── 7. crisis: blight_outbreak — infected plants, spots and a magnified leaf ──
function sceneBlightOutbreak(ctx, state, u, c, labels) {
  bg(ctx, '#0c1620', '#183222', '#08110c');
  ground(ctx, 150, '#243319', '#101708');
  ctx.fillStyle = '#101708';
  ctx.fillRect(0, 186, W, 24);
  ctx.fillStyle = '#2a2114';
  ctx.fillRect(28, 150, 584, 42);
  ctx.strokeStyle = 'rgba(120,96,60,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(28.5, 150.5, 583, 41);
  const plants = [78, 176, 274, 372, 470, 568];
  plants.forEach((x, idx) => {
    const infected = idx === 2 || idx === 4;
    const sway = u ? Math.sin(u / 600 + idx) * 3 : 0;
    const stemH = 58 + (idx % 3) * 6;
    ctx.strokeStyle = infected ? '#6f7a3a' : '#2f9a63';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, 150);
    ctx.quadraticCurveTo(x + sway * 0.4, 150 - stemH * 0.6, x + sway, 150 - stemH);
    ctx.stroke();
    for (let k = 0; k < 3; k++) {
      const ly = 150 - stemH * (0.45 + k * 0.22);
      const dir = k % 2 ? 1 : -1;
      const lx = x + sway * (0.5 + k * 0.2) + dir * (16 + k * 2);
      ctx.fillStyle = infected ? (k === 1 ? '#8a7a2e' : '#5d6b2f') : '#38b573';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 17, 8, dir * 0.45, 0, Math.PI * 2);
      ctx.fill();
      if (infected) {
        const spots = u ? 0.65 + 0.3 * Math.abs(Math.sin(u / 400 + k)) : 0.85;
        ctx.fillStyle = `rgba(196,112,34,${spots})`;
        ctx.beginPath();
        ctx.arc(lx - 4, ly - 1, 2.4, 0, Math.PI * 2);
        ctx.arc(lx + 4, ly + 1.5, 1.8, 0, Math.PI * 2);
        ctx.arc(lx + 1, ly - 3, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255,77,109,${spots * 0.8})`;
        ctx.beginPath();
        ctx.arc(lx + 7, ly - 0.5, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  // magnifier over the infected plant at x=274
  const mx = 300;
  const my = 100;
  ctx.fillStyle = 'rgba(255,77,109,0.08)';
  ctx.beginPath();
  ctx.arc(mx, my, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(mx, my, 32, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#5d6b2f';
  ctx.beginPath();
  ctx.ellipse(mx - 4, my - 2, 30, 15, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.amber;
  ctx.beginPath();
  ctx.arc(mx - 12, my - 6, 4, 0, Math.PI * 2);
  ctx.arc(mx + 4, my + 2, 3, 0, Math.PI * 2);
  ctx.arc(mx + 12, my - 8, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = c.crimson;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(mx, my, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(mx + 25, my + 25);
  ctx.lineTo(mx + 48, my + 50);
  ctx.stroke();
  // spores drifting off the infected plants
  for (let i = 0; i < 12; i++) {
    const x = 230 + hash(i * 3.7) * 130 + (u ? Math.sin(u / 700 + i) * 6 : 0);
    const y = 56 + hash(i * 5.9) * 36 + (u ? ((u * 0.012 * (0.5 + hash(i)) + hash(i * 2.1) * 30) % 30) : 0);
    ctx.fillStyle = `rgba(255,196,90,${0.25 + hash(i * 7.1) * 0.35})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  txt(ctx, 'BED INFECTED', 474, 138, { size: 8.5, weight: 700, color: c.amber });
  frame(ctx, labels, c.amber);
}

// ── 8. crisis: battery_thermal — glowing cell, heat waves, real battery temperature gauge ──
function sceneBatteryThermal(ctx, state, u, c, labels) {
  bg(ctx, '#160b0c', '#241210', '#0d0607');
  ground(ctx, 176, '#20100d', '#0d0607');
  const lvl = clamp01(num(state.energy && state.energy.battery && state.energy.battery.soc, 58) / 100);
  for (let i = 0; i < 4; i++) {
    const x = 96 + i * 74;
    const hot = i === 2;
    ctx.fillStyle = hot ? '#3a1410' : '#0e2238';
    ctx.fillRect(x, 96, 58, 78);
    ctx.strokeStyle = hot ? 'rgba(255,120,60,0.75)' : 'rgba(56,212,255,0.42)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x + 0.5, 96.5, 57, 77);
    ctx.fillStyle = '#06101c';
    ctx.fillRect(x + 10, 88, 10, 8);
    ctx.fillRect(x + 38, 88, 10, 8);
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = lvl > (k + 0.2) / 4 ? (hot ? c.crimson : c.emerald) : 'rgba(90,120,165,0.25)';
      ctx.fillRect(x + 12, 160 - k * 14, 34, 9);
    }
    if (hot) {
      const p = u ? 0.35 + 0.45 * Math.abs(Math.sin(u / 170)) : 0.65;
      glow(ctx, x + 29, 134, 70, '255,110,50', p * 0.7);
    }
  }
  for (let i = 0; i < 5; i++) {
    const hx = 240 + i * 8;
    ctx.strokeStyle = `rgba(255,140,70,${0.42 - i * 0.05})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let y = 86; y >= 44; y -= 6) {
      const x = hx + Math.sin(y / 9 + i * 1.2 + (u ? u / 170 : 0)) * 5;
      if (y === 86) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const bt = num(state.energy && state.energy.battery && state.energy.battery.tempC, 44);
  const tx = 474;
  thermoGauge(ctx, tx, 56, 112, clamp01((bt - 20) / 30), c.crimson);
  txt(ctx, `${bt.toFixed(1)}°C`, tx + 34, 86, { size: 16, weight: 700, color: c.crimson });
  txt(ctx, 'LIMIT 42°C', tx + 34, 104, { size: 8.5, weight: 700, color: c.amber });
  ctx.strokeStyle = 'rgba(255,77,109,0.8)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 4]);
  const limY = 164 - clamp01((42 - 20) / 30) * 100;
  ctx.beginPath();
  ctx.moveTo(tx + 28, limY);
  ctx.lineTo(tx + 120, limY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = c.amber;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(574, 130);
  ctx.lineTo(598, 170);
  ctx.lineTo(550, 170);
  ctx.closePath();
  ctx.stroke();
  txt(ctx, '!', 574, 163, { size: 14, weight: 700, color: c.amber, align: 'center' });
  frame(ctx, labels, c.crimson);
}

// ── 9. home: leak — dripping pipe joint, valve wheel, water tank level (real litres) ──
function sceneLeak(ctx, state, u, c, labels) {
  bg(ctx, '#071324', '#0c1f36', '#05101c');
  ctx.strokeStyle = 'rgba(110,150,215,0.2)';
  ctx.lineWidth = 1.2;
  for (const x of [90, 250, 410, 570]) {
    ctx.beginPath();
    ctx.moveTo(x, 30);
    ctx.lineTo(x, 196);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 54);
  ctx.lineTo(W, 54);
  ctx.stroke();
  ground(ctx, 190, '#132234', '#07101c');
  // horizontal pipe + flanges
  ctx.strokeStyle = '#7f9cc4';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(30, 98);
  ctx.lineTo(610, 98);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(215,230,251,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(30, 94);
  ctx.lineTo(610, 94);
  ctx.stroke();
  for (const x of [116, 226, 424, 534]) {
    ctx.fillStyle = '#0c1c33';
    ctx.fillRect(x, 86, 14, 24);
    ctx.strokeStyle = 'rgba(110,150,215,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, 86.5, 13, 23);
  }
  // leaking joint at x 316..338
  ctx.fillStyle = '#0c1c33';
  ctx.fillRect(316, 84, 22, 28);
  ctx.strokeStyle = c.crimson;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(316.5, 84.5, 21, 27);
  const closed = !!(state.home && state.home.event && state.home.event.valveClosed);
  // valve wheel
  ctx.strokeStyle = closed ? c.emerald : c.amber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(470, 76, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(457, 76);
  ctx.lineTo(483, 76);
  ctx.moveTo(470, 63);
  ctx.lineTo(470, 89);
  ctx.stroke();
  ctx.fillStyle = '#7f9cc4';
  ctx.fillRect(466, 84, 8, 14);
  txt(ctx, closed ? 'VALVE CLOSED' : 'VALVE OPEN', 470, 56, { size: 8, weight: 700, color: closed ? c.emerald : c.amber, align: 'center' });
  // drips falling from the joint
  const drops = closed ? 2 : 4;
  for (let i = 0; i < drops; i++) {
    const t = u ? (u * 0.00042 + i / drops) % 1 : 0.25 + i * 0.2;
    const y = 116 + t * ((closed ? 58 : 74) - 10);
    ctx.fillStyle = `rgba(56,212,255,${0.85 - t * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(326 + (i - 1) * 2, y, 2.4, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!closed) {
    ctx.strokeStyle = 'rgba(56,212,255,0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(326, 116);
    ctx.lineTo(326, 156);
    ctx.stroke();
  }
  // puddle + ripple
  ctx.fillStyle = 'rgba(56,212,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(326, 190, closed ? 44 : 64, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  const rp = u ? (u / 900) % 1 : 0.4;
  ctx.strokeStyle = `rgba(150,225,255,${0.5 - rp * 0.4})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(326, 190, 14 + rp * 42, 3 + rp * 7, 0, 0, Math.PI * 2);
  ctx.stroke();
  // tank gauge with the real water level
  const cap = Math.max(1, num(state.farm && state.farm.water && state.farm.water.capacityL, 1000));
  const tankL = num(state.farm && state.farm.water && state.farm.water.tankL, 620);
  const frac = clamp01(tankL / cap);
  const gx = 592;
  ctx.fillStyle = '#0b1e3a';
  ctx.fillRect(gx - 34, 64, 34, 112);
  ctx.strokeStyle = 'rgba(56,212,255,0.55)';
  ctx.lineWidth = 1.3;
  ctx.strokeRect(gx - 33.5, 64.5, 33, 111);
  ctx.fillStyle = 'rgba(56,212,255,0.5)';
  ctx.fillRect(gx - 30, 172 - frac * 104, 26, frac * 104);
  txt(ctx, `${Math.round(tankL)} L`, gx - 17, 58, { size: 8.5, weight: 700, color: c.cyan, align: 'center' });
  txt(ctx, 'TANK', gx - 17, 188, { size: 8, weight: 700, color: c.dim, align: 'center' });
  frame(ctx, labels, closed ? c.cyan : c.amber);
}

// ── 10. outpost: gate_dog — thin stray sitting by the gate at dusk ──
function sceneGateDog(ctx, state, u, c, labels) {
  bg(ctx, '#0b1424', '#2a2233', '#0a0f1a');
  glow(ctx, 500, 150, 180, '255,150,80', 0.28);
  treeline(ctx, 148, '#0a1120', 11);
  ground(ctx, 156, '#1b1a22', '#0a0c12');
  ctx.fillStyle = '#231f24';
  ctx.beginPath();
  ctx.moveTo(120, 228);
  ctx.lineTo(360, 156);
  ctx.lineTo(430, 156);
  ctx.lineTo(620, 228);
  ctx.closePath();
  ctx.fill();
  // gate on the right
  ctx.fillStyle = '#0a1524';
  ctx.fillRect(470, 92, 12, 96);
  ctx.fillRect(614, 92, 12, 96);
  ctx.strokeStyle = 'rgba(150,180,220,0.55)';
  ctx.lineWidth = 3;
  for (const y of [108, 126, 144, 162]) {
    ctx.beginPath();
    ctx.moveTo(478, y);
    ctx.lineTo(618, y);
    ctx.stroke();
  }
  ctx.lineWidth = 1.6;
  for (let x = 492; x < 614; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 100);
    ctx.lineTo(x, 174);
    ctx.stroke();
  }
  // fence continuing left
  ctx.strokeStyle = 'rgba(110,140,185,0.4)';
  ctx.lineWidth = 2;
  for (let x = 20; x < 450; x += 56) {
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x, 168);
    ctx.stroke();
  }
  for (const y of [138, 154]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(450, y);
    ctx.stroke();
  }
  // sitting thin dog facing the gate (tail sways slowly)
  const sway = u ? Math.sin(u / 520) * 8 : 0;
  ctx.fillStyle = '#0b0d12';
  ctx.beginPath();
  ctx.ellipse(360, 158, 24, 17, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(382, 134, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(372, 132);
  ctx.lineTo(366, 112);
  ctx.lineTo(382, 126);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(388, 130);
  ctx.lineTo(394, 110);
  ctx.lineTo(398, 128);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(396, 140, 10, 5.5, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(372, 164, 7, 22);
  ctx.fillRect(382, 164, 7, 20);
  ctx.strokeStyle = '#0b0d12';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(340, 162);
  ctx.quadraticCurveTo(326, 168 + sway, 320 + sway, 182);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // ribs (thin stray)
  ctx.strokeStyle = 'rgba(180,160,130,0.35)';
  ctx.lineWidth = 1.4;
  for (const dx of [-6, 0, 6]) {
    ctx.beginPath();
    ctx.arc(360 + dx, 156, 15, 0.35, 0.95);
    ctx.stroke();
  }
  // dusk rim light
  ctx.strokeStyle = 'rgba(255,170,100,0.6)';
  ctx.beginPath();
  ctx.arc(382, 134, 12, -0.9, 0.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(375, 146);
  ctx.quadraticCurveTo(384, 158, 376, 172);
  ctx.stroke();
  // empty bowl at the left
  ctx.fillStyle = '#2b3444';
  ctx.beginPath();
  ctx.ellipse(276, 184, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#10151f';
  ctx.beginPath();
  ctx.ellipse(276, 181, 14, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // grass tufts
  ctx.strokeStyle = 'rgba(70,100,120,0.5)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 14; i++) {
    const gx = 30 + hash(i * 3.9) * 580;
    const gy = 196 + hash(i * 5.1) * 10;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 2, gy - 7);
    ctx.moveTo(gx + 4, gy);
    ctx.lineTo(gx + 5, gy - 6);
    ctx.stroke();
  }
  txt(ctx, 'GATE · DUSK', 16, 44, { size: 8.5, weight: 700, color: c.dim });
  frame(ctx, labels, c.amber);
}

// ── 11. outpost: parcel_drop — unmarked box by the fence (contents stay hidden) ──
function sceneParcelDrop(ctx, state, u, c, labels) {
  bg(ctx, '#0d1626', '#1e2a3d', '#0a121c');
  treeline(ctx, 140, '#0b1522', 13);
  ground(ctx, 146, '#1a2130', '#0b1018');
  ctx.strokeStyle = 'rgba(140,170,215,0.45)';
  ctx.lineWidth = 2;
  for (let x = 20; x <= 620; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, 104);
    ctx.lineTo(x, 176);
    ctx.stroke();
  }
  for (const y of [118, 138, 158]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#0c1a2c';
  ctx.fillRect(548, 80, 18, 108);
  ctx.fillStyle = '#0b1626';
  ctx.fillRect(566, 96, 72, 96);
  const bob = u ? Math.sin(u / 520) * 1.2 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(320, 188, 74, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(262, 126 + bob, 116, 58);
  ctx.fillStyle = '#6a4c2a';
  ctx.fillRect(262, 126 + bob, 116, 10);
  ctx.strokeStyle = 'rgba(40,26,12,0.65)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(262.5, 126.5 + bob, 115, 57);
  ctx.beginPath();
  ctx.moveTo(320, 126 + bob);
  ctx.lineTo(320, 184 + bob);
  ctx.stroke();
  ctx.fillStyle = 'rgba(214,186,130,0.75)';
  ctx.fillRect(262, 144 + bob, 116, 8);
  ctx.fillStyle = '#e8e2d2';
  ctx.fillRect(348, 132 + bob, 24, 14);
  ctx.strokeStyle = 'rgba(90,80,60,0.5)';
  ctx.strokeRect(348.5, 132.5 + bob, 23, 13);
  txt(ctx, '?', 360, 143 + bob, { size: 10, weight: 700, color: '#5a4a34', align: 'center' });
  // hovering question marks — the contents are unknown until the player decides
  const qa = u ? 0.45 + 0.45 * Math.abs(Math.sin(u / 460)) : 0.85;
  txt(ctx, '?', 430, 100 + (u ? Math.sin(u / 520) * 3 : 0), { size: 34, weight: 700, color: `rgba(255,176,32,${qa})`, align: 'center' });
  txt(ctx, '?', 456, 128 + (u ? Math.cos(u / 600) * 3 : 0), { size: 20, weight: 700, color: `rgba(255,176,32,${qa * 0.7})`, align: 'center' });
  // footprints from the fence toward the box
  ctx.fillStyle = 'rgba(180,195,215,0.16)';
  for (const [fx, fy, rot] of [[196, 196, -0.2], [224, 190, 0.15], [250, 196, -0.15], [286, 194, 0.1]]) {
    ctx.beginPath();
    ctx.ellipse(fx, fy, 9, 4, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(70,100,120,0.45)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 12; i++) {
    const gx = 20 + hash(i * 4.1) * 600;
    const gy = 200 + hash(i * 6.3) * 8;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 2, gy - 7);
    ctx.stroke();
  }
  frame(ctx, labels, c.amber);
}

// ── 12. outpost: greenhouse_tarp — loose tarp flapping, wind streaks, rain cloud ──
function sceneGreenhouseTarp(ctx, state, u, c, labels) {
  bg(ctx, '#0a1322', '#1a2c44', '#091120');
  const gust = u ? u / 1000 : 0;
  for (let i = 0; i < 7; i++) {
    const yy = 40 + i * 17 + (i % 2) * 5;
    const off = (gust * (0.6 + hash(i * 3.3)) + hash(i * 5.1)) % 1;
    const x = -80 + off * (W + 160);
    ctx.strokeStyle = `rgba(190,220,255,${0.14 + hash(i * 7.7) * 0.16})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.quadraticCurveTo(x + 40, yy - 6, x + 96, yy);
    ctx.stroke();
  }
  ground(ctx, 174, '#141e2c', '#080d16');
  // greenhouse frame + glass
  ctx.fillStyle = '#0d2038';
  ctx.fillRect(176, 108, 296, 66);
  ctx.beginPath();
  ctx.moveTo(176, 108);
  ctx.quadraticCurveTo(324, 54, 472, 108);
  ctx.closePath();
  ctx.fill();
  const glass = ctx.createLinearGradient(0, 60, 0, 174);
  glass.addColorStop(0, 'rgba(140,190,235,0.24)');
  glass.addColorStop(1, 'rgba(80,140,200,0.1)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(176, 108);
  ctx.quadraticCurveTo(324, 54, 472, 108);
  ctx.lineTo(472, 174);
  ctx.lineTo(176, 174);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,200,240,0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(176, 108);
  ctx.quadraticCurveTo(324, 54, 472, 108);
  ctx.stroke();
  ctx.strokeRect(176.5, 108.5, 295, 65);
  for (const x of [250, 324, 398]) {
    ctx.beginPath();
    ctx.moveTo(x, x === 324 ? 80 : 88);
    ctx.lineTo(x, 174);
    ctx.stroke();
  }
  ctx.fillStyle = '#2d6a4a';
  for (const x of [206, 240, 286, 360, 434]) {
    ctx.beginPath();
    ctx.ellipse(x, 162, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // tarp with a flapping corner
  const flap = u ? Math.sin(u / 170) * 12 + Math.sin(u / 90) * 4 : 4;
  ctx.fillStyle = 'rgba(80,120,165,0.85)';
  ctx.beginPath();
  ctx.moveTo(168, 122);
  ctx.quadraticCurveTo(210, 62, 372, 70);
  ctx.quadraticCurveTo(452, 76, 500 + flap, 92 + flap * 0.35);
  ctx.quadraticCurveTo(468 + flap * 0.5, 106, 478, 132 + flap * 0.3);
  ctx.quadraticCurveTo(420, 100, 360, 98);
  ctx.quadraticCurveTo(250, 94, 168, 122);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,220,250,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(20,40,70,0.35)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(216 + i * 52, 92 - i * 4);
    ctx.quadraticCurveTo(232 + i * 52, 104, 226 + i * 52, 114);
    ctx.stroke();
  }
  // loose tie rope at the left post
  ctx.strokeStyle = c.amber;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(168, 122);
  ctx.lineTo(150, 168);
  ctx.stroke();
  ctx.fillStyle = '#0a1524';
  ctx.fillRect(144, 156, 12, 20);
  // rain cloud + drops
  ctx.fillStyle = '#1c2c44';
  ctx.beginPath();
  ctx.ellipse(548, 54, 58, 22, 0, 0, Math.PI * 2);
  ctx.ellipse(588, 62, 42, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 14; i++) {
    const x = 502 + hash(i * 3.3) * 110;
    const sp = 0.06 + hash(i * 4.9) * 0.06;
    const y = 84 + (u ? (u * sp + hash(i * 6.1) * 110) % 110 : hash(i * 6.1) * 110);
    ctx.strokeStyle = 'rgba(160,200,245,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y + 10);
    ctx.stroke();
  }
  txt(ctx, 'WIND GUST', 16, 44, { size: 8.5, weight: 700, color: c.cyan });
  frame(ctx, labels, c.cyan);
}

// ── 13. outpost: inverter_fan — rattling fan, dust build-up, vibration arcs, battery temp ──
function sceneInverterFan(ctx, state, u, c, labels) {
  bg(ctx, '#07101f', '#11203a', '#050b15');
  ground(ctx, 190, '#0f1c30', '#050b15');
  ctx.fillStyle = '#0c1e38';
  rr(ctx, 214, 46, 296, 150, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56,212,255,0.55)';
  ctx.lineWidth = 1.6;
  rr(ctx, 214, 46, 296, 150, 6);
  ctx.stroke();
  // cooling fins on the left
  ctx.strokeStyle = 'rgba(110,150,215,0.35)';
  ctx.lineWidth = 2;
  for (let y = 82; y < 184; y += 9) {
    ctx.beginPath();
    ctx.moveTo(228, y);
    ctx.lineTo(258, y);
    ctx.stroke();
  }
  // fan housing
  const fx = 372;
  const fy = 122;
  const fr = 54;
  ctx.fillStyle = '#061224';
  ctx.beginPath();
  ctx.arc(fx, fy, fr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56,212,255,0.65)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(fx, fy, fr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(fx, fy, fr - 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,160,220,0.35)';
  ctx.lineWidth = 1.2;
  for (const r of [18, 30, 42]) {
    ctx.beginPath();
    ctx.arc(fx, fy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // rotating blades
  const rot = u ? u / 185 : 0.5;
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(rot);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = 'rgba(160,200,245,0.55)';
    ctx.beginPath();
    ctx.moveTo(8, -6);
    ctx.quadraticCurveTo(36, -18, 46, -2);
    ctx.quadraticCurveTo(30, 10, 8, 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#0c1e38';
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // vibration arcs on both sides (rattling)
  for (let i = 0; i < 3; i++) {
    const a = u ? 0.25 + 0.6 * Math.abs(Math.sin(u / 95 + i * 0.8)) : 0.55;
    ctx.strokeStyle = `rgba(255,176,32,${clamp01(a)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(fx - fr - 6, fy, 12 + i * 8, Math.PI * 0.65, Math.PI * 1.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(fx + fr + 6, fy, 12 + i * 8, -Math.PI * 0.35, Math.PI * 0.35);
    ctx.stroke();
  }
  // dust caught on the grille
  for (let i = 0; i < 16; i++) {
    const ang = hash(i * 3.7) * Math.PI * 2;
    const rad = 8 + hash(i * 5.3) * 46;
    ctx.fillStyle = `rgba(200,180,140,${0.25 + hash(i * 7.1) * 0.35})`;
    ctx.beginPath();
    ctx.arc(fx + Math.cos(ang) * rad, fy + Math.sin(ang) * rad, 1.2 + hash(i * 2.3) * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // dust drifting out of the bottom right
  for (let i = 0; i < 8; i++) {
    const t = u ? (u * 0.0003 + hash(i * 4.1)) % 1 : hash(i * 4.1);
    ctx.fillStyle = `rgba(200,180,140,${0.4 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(440 + t * 76 + hash(i) * 10, 162 + t * 34 + Math.sin(i + (u ? u / 400 : 0)) * 6, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // warning LED + labels
  const wl = u ? 0.3 + 0.65 * Math.abs(Math.sin(u / 150)) : 0.85;
  ctx.fillStyle = `rgba(255,176,32,${wl})`;
  ctx.beginPath();
  ctx.arc(238, 64, 4, 0, Math.PI * 2);
  ctx.fill();
  txt(ctx, 'INVERTER', 250, 68, { size: 8.5, weight: 700, color: c.cyan });
  const bt = num(state.energy && state.energy.battery && state.energy.battery.tempC, 30);
  txt(ctx, `${bt.toFixed(1)}°C`, 238, 184, { size: 10, weight: 700, color: bt > 42 ? c.crimson : c.dim });
  txt(ctx, 'FAN RATTLE', 510, 44, { size: 8.5, weight: 700, color: c.amber, align: 'right' });
  // power cable
  ctx.strokeStyle = 'rgba(110,150,215,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(510, 176);
  ctx.quadraticCurveTo(560, 196, 610, 174);
  ctx.stroke();
  frame(ctx, labels, c.amber);
}

// ── 14. outpost: radio_call — old radio, broken voice waveform, static, antenna ──
function sceneRadioCall(ctx, state, u, c, labels) {
  bg(ctx, '#0b1020', '#151d33', '#070b15');
  const desk = ctx.createLinearGradient(0, 168, 0, H);
  desk.addColorStop(0, '#2a2118');
  desk.addColorStop(1, '#120d08');
  ctx.fillStyle = desk;
  ctx.fillRect(0, 168, W, H - 168);
  ctx.strokeStyle = 'rgba(255,196,120,0.25)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, 168.5);
  ctx.lineTo(W, 168.5);
  ctx.stroke();
  glow(ctx, 60, 150, 150, '255,180,90', 0.22);
  // radio body
  ctx.fillStyle = '#16283f';
  rr(ctx, 138, 84, 252, 92, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,235,0.5)';
  ctx.lineWidth = 1.5;
  rr(ctx, 138, 84, 252, 92, 6);
  ctx.stroke();
  // speaker grille
  ctx.fillStyle = '#0a1524';
  rr(ctx, 152, 96, 92, 68, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,160,215,0.35)';
  ctx.lineWidth = 1.2;
  for (let y = 104; y < 160; y += 7) {
    ctx.beginPath();
    ctx.moveTo(160, y);
    ctx.lineTo(236, y);
    ctx.stroke();
  }
  // tuning screen with broken voice waveform
  ctx.fillStyle = '#04121f';
  ctx.fillRect(256, 96, 118, 42);
  ctx.strokeStyle = 'rgba(56,212,255,0.4)';
  ctx.strokeRect(256.5, 96.5, 117, 41);
  ctx.strokeStyle = c.cyan;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i <= 56; i++) {
    const x = 260 + i * 1.98;
    const amp = u
      ? (0.35 + 0.65 * Math.abs(Math.sin(u / 210 + i * 0.37))) * (0.5 + hash(i + Math.floor(u / 420)) * 0.7)
      : 0.3 + hash(i * 3.1) * 0.7;
    const y = 117 + Math.sin(i * 0.6 + (u ? u / 90 : 0)) * 11 * amp * (i > 6 && i < 50 ? 1 : 0.25);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // static noise pixels
  const frameIdx = u ? Math.floor(u / 120) : 0;
  for (let i = 0; i < 14; i++) {
    const x = 260 + hash(i * 3.3 + frameIdx * 1.7) * 108;
    const y = 100 + hash(i * 5.9 + frameIdx * 2.3) * 34;
    ctx.fillStyle = `rgba(210,235,255,${0.15 + hash(i + frameIdx) * 0.35})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // knobs
  ctx.fillStyle = '#0a1524';
  ctx.beginPath();
  ctx.arc(276, 156, 8, 0, Math.PI * 2);
  ctx.arc(304, 156, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,235,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(276, 156, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(304, 156, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(276, 156);
  ctx.lineTo(280, 150);
  ctx.moveTo(304, 156);
  ctx.lineTo(300, 150);
  ctx.stroke();
  // dial tick marks
  ctx.strokeStyle = 'rgba(255,176,32,0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    const x = 330 + i * 4.4;
    ctx.beginPath();
    ctx.moveTo(x, 152);
    ctx.lineTo(x, 152 + (i % 2 ? 4 : 7));
    ctx.stroke();
  }
  // antenna
  ctx.strokeStyle = '#8aa6cc';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(378, 86);
  ctx.lineTo(452, 34);
  ctx.stroke();
  glow(ctx, 452, 34, 18, '255,176,32', u ? 0.2 + 0.3 * Math.abs(Math.sin(u / 380)) : 0.35);
  ctx.fillStyle = c.amber;
  ctx.beginPath();
  ctx.arc(452, 34, 3, 0, Math.PI * 2);
  ctx.fill();
  // sound arcs to the right
  for (let i = 0; i < 3; i++) {
    const a = u ? 0.2 + 0.55 * Math.abs(Math.sin(u / 340 - i * 0.6)) : 0.6 - i * 0.15;
    ctx.strokeStyle = `rgba(255,176,32,${clamp01(a)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(398, 128, 24 + i * 14, -0.62, 0.62);
    ctx.stroke();
  }
  txt(ctx, '· · · — — ·', 500, 112, { size: 11, weight: 700, color: `rgba(56,212,255,${u ? 0.4 + 0.45 * Math.abs(Math.sin(u / 500)) : 0.8})` });
  txt(ctx, 'NO SIGNAL ID', 500, 134, { size: 8.5, weight: 700, color: c.dim });
  frame(ctx, labels, c.amber);
}

// ── 15. visitor: visitor — anonymous figure at the farm gate, REC bracket, unknown intent ──
function sceneVisitor(ctx, state, u, c, labels) {
  bg(ctx, '#081426', '#14243f', '#060e1a');
  stars(ctx, 100);
  glow(ctx, 88, 46, 56, '150,185,255', 0.16);
  ctx.fillStyle = '#cfe0ff';
  ctx.beginPath();
  ctx.arc(88, 46, 9, 0, Math.PI * 2);
  ctx.fill();
  treeline(ctx, 142, '#0a1322', 15);
  ground(ctx, 150, '#16233a', '#080f1c');
  // path from the gate toward the viewer
  ctx.fillStyle = '#1c2a42';
  ctx.beginPath();
  ctx.moveTo(296, 150);
  ctx.lineTo(360, 150);
  ctx.lineTo(470, 228);
  ctx.lineTo(170, 228);
  ctx.closePath();
  ctx.fill();
  // side fences
  ctx.strokeStyle = 'rgba(110,140,185,0.35)';
  ctx.lineWidth = 2;
  for (const sx of [30, 90, 150, 490, 550, 610]) {
    ctx.beginPath();
    ctx.moveTo(sx, 128);
    ctx.lineTo(sx, 174);
    ctx.stroke();
  }
  for (const y of [138, 156]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(216, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(424, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  // gate posts + arch sign
  ctx.fillStyle = '#0a1524';
  ctx.fillRect(224, 88, 14, 108);
  ctx.fillRect(402, 88, 14, 108);
  ctx.fillRect(216, 80, 208, 10);
  ctx.strokeStyle = 'rgba(255,176,32,0.45)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(224.5, 88.5, 13, 107);
  ctx.strokeRect(402.5, 88.5, 13, 107);
  ctx.fillStyle = '#0d1e36';
  ctx.fillRect(280, 84, 80, 18);
  ctx.strokeStyle = 'rgba(110,150,215,0.5)';
  ctx.strokeRect(280.5, 84.5, 79, 17);
  txt(ctx, 'OUTPOST 90', 320, 97, { size: 8, weight: 700, color: c.cyan, align: 'center' });
  // anonymous visitor silhouette (intent is never drawn)
  person(ctx, 320, 190, 1.24, '#02060e', 'rgba(255,176,32,0.6)', 1);
  ctx.strokeStyle = 'rgba(110,160,230,0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(320, 190 - 68 * 1.24, 9.5 * 1.24, Math.PI - 0.5, Math.PI + 1.25);
  ctx.stroke();
  // observation bracket (camera framing, not identification)
  ctx.strokeStyle = c.amber;
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = 0.9;
  for (const [cx, cy, dx, dy] of [[262, 70, 1, 1], [384, 70, -1, 1], [262, 200, 1, -1], [384, 200, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * 12, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * 12);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const rec = u ? 0.35 + 0.6 * Math.abs(Math.sin(u / 360)) : 0.85;
  ctx.fillStyle = `rgba(255,77,109,${rec})`;
  ctx.beginPath();
  ctx.arc(272, 82, 3.6, 0, Math.PI * 2);
  ctx.fill();
  txt(ctx, 'REC · CLIP', 281, 86, { size: 8, weight: 700, color: c.crimson });
  // unknown intent
  const qa = u ? 0.45 + 0.45 * Math.abs(Math.sin(u / 460)) : 0.85;
  txt(ctx, '?', 366, 92 + (u ? Math.sin(u / 520) * 3 : 0), { size: 30, weight: 700, color: `rgba(255,176,32,${qa})`, align: 'center' });
  if (u) {
    const sy = 74 + (u / 14) % 122;
    const scan = ctx.createLinearGradient(0, sy - 14, 0, sy + 2);
    scan.addColorStop(0, 'rgba(56,212,255,0)');
    scan.addColorStop(1, 'rgba(56,212,255,0.16)');
    ctx.fillStyle = scan;
    ctx.fillRect(262, sy - 14, 122, 16);
  }
  frame(ctx, labels, c.amber);
}

// ── 9. crisis: backup_corrupt — corrupted backup cartridge, container down (S42) ──
function sceneBackupCorrupt(ctx, state, u, c, labels) {
  bg(ctx, '#050b18', '#0b1326', '#040912');
  ground(ctx, 178, '#0c1830', '#050b16');
  // server tower (down) on the right
  ctx.fillStyle = '#1a1220';
  ctx.fillRect(430, 72, 128, 104);
  ctx.strokeStyle = 'rgba(255,77,109,0.65)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(430.5, 72.5, 127, 103);
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = 'rgba(100,140,200,0.18)';
    ctx.beginPath();
    ctx.moveTo(442, 90 + i * 20);
    ctx.lineTo(546, 90 + i * 20);
    ctx.stroke();
  }
  txt(ctx, 'CORE', 442, 162, { size: 8.5, weight: 700, color: c.crimson });
  const blink = u ? 0.3 + 0.7 * Math.abs(Math.sin(u / 190)) : 0.85;
  ctx.fillStyle = 'rgba(255,77,109,' + blink + ')';
  ctx.beginPath();
  ctx.arc(544, 84, 3, 0, Math.PI * 2);
  ctx.fill();
  // backup cartridge with corrupted blocks
  ctx.fillStyle = '#0b1e3a';
  ctx.fillRect(152, 108, 210, 82);
  ctx.strokeStyle = 'rgba(56,212,255,0.5)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(152.5, 108.5, 209, 81);
  txt(ctx, 'BACKUP-01', 164, 124, { size: 8.5, weight: 700, color: c.cyan });
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 7; i++) {
      const bad = (r * 3 + i * 5) % 4 === 0;
      const glitch = bad && u ? Math.sin(u / 160 + r + i) * 2 : 0;
      ctx.fillStyle = bad
        ? 'rgba(255,77,109,' + (u ? 0.45 + 0.4 * Math.abs(Math.sin(u / 130 + i)) : 0.75) + ')'
        : 'rgba(46,230,166,0.7)';
      ctx.fillRect(166 + i * 24, 138 + r * 15 + glitch, 16, 9);
    }
  }
  // crack through the cartridge
  ctx.strokeStyle = c.crimson;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(240, 110);
  ctx.lineTo(252, 132);
  ctx.lineTo(236, 146);
  ctx.lineTo(258, 164);
  ctx.lineTo(244, 188);
  ctx.stroke();
  // warning triangle
  glow(ctx, 258, 74, 60, '255,77,109', u ? 0.16 + 0.16 * Math.abs(Math.sin(u / 190)) : 0.24);
  ctx.fillStyle = c.crimson;
  ctx.beginPath();
  ctx.moveTo(258, 50);
  ctx.lineTo(272, 74);
  ctx.lineTo(244, 74);
  ctx.closePath();
  ctx.fill();
  txt(ctx, '!', 256, 71, { size: 12, weight: 700, color: '#12060c' });
  // broken cable to the tower
  ctx.strokeStyle = 'rgba(120,150,190,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(362, 150);
  ctx.lineTo(396, 150);
  ctx.lineTo(406, 140);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(416, 140);
  ctx.lineTo(430, 150);
  ctx.stroke();
  frame(ctx, labels, c.crimson);
}

const SCENES = {
  storm_outage: sceneStormOutage,
  perimeter_breach: scenePerimeterBreach,
  thermal_spike: sceneThermalSpike,
  sensor_drift: sceneSensorDrift,
  service_crash: sceneServiceCrash,
  supply_freeze: sceneSupplyFreeze,
  blight_outbreak: sceneBlightOutbreak,
  battery_thermal: sceneBatteryThermal,
  backup_corrupt: sceneBackupCorrupt,
  leak: sceneLeak,
  gate_dog: sceneGateDog,
  parcel_drop: sceneParcelDrop,
  greenhouse_tarp: sceneGreenhouseTarp,
  inverter_fan: sceneInverterFan,
  radio_call: sceneRadioCall,
  visitor: sceneVisitor,
};

/** Paint one situation scene at ART_W × ART_H. Unknown keys fall back to a plain alert backdrop. */
export function drawSituation(ctx, situation, state, ms, labels) {
  if (!ctx) return;
  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.setLineDash([]);
  const c = colors();
  const u = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const fn = SCENES[situation];
  if (typeof fn !== 'function') {
    bg(ctx, '#050b1c', '#0a1732', '#040a16');
    frame(ctx, labels || {}, c.amber);
    return;
  }
  fn(ctx, state || {}, u, c, labels || {});
}

export const SITUATION_ART_KEYS = Object.keys(SCENES);
