// src/ui/cyberDepth.js — Sprint S8: pseudo-3D depth layer for the CYBER DEFENSE view.
// Canvas 2D only (no GPU context, no raster): a perspective tunnel recedes behind the bento cards,
// five floating defense gates sit along the depth axis (rate limit → canonical → WAF →
// parameterization → HMAC) and glow emerald when that real defense toggle is ON / crimson
// when OFF. Ambient packets fly toward the camera; a real live-fire verdict (model.incident)
// fires a pulse that stops at the gate that blocked it or flashes red if it reaches the core.
// Pointer position adds parallax. Nothing here reads or mutates game state.

import { getCanvasTheme } from './charts.js';

const MONO = '"Cascadia Mono", "SF Mono", Consolas, "Courier New", monospace';
const TAU = Math.PI * 2;
const ANIM = new WeakMap();

export const DEPTH_GATES = Object.freeze([
  Object.freeze({ id: 'rateLimit', label: 'RATE', z: 2.1 }),
  Object.freeze({ id: 'canonical', label: 'CANON', z: 3.4 }),
  Object.freeze({ id: 'waf', label: 'WAF', z: 4.7 }),
  Object.freeze({ id: 'param', label: 'PARAM', z: 6.0 }),
  Object.freeze({ id: 'hmac', label: 'HMAC', z: 7.3 }),
]);

function hexA(color, a) {
  const c = String(color || '').trim();
  if (c.startsWith('#')) {
    let h = c.slice(1);
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    const n = parseInt(h, 16);
    if (Number.isFinite(n)) return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map((x) => parseFloat(x));
    if (p.length >= 3) return `rgba(${p[0]},${p[1]},${p[2]},${a})`;
  }
  return c;
}

function fallbackTheme() {
  return {
    cyberBg0: '#050a12',
    cyberBg1: '#0a1a2b',
    cyberCyan: '#38bdf8',
    cyberBlue: '#3b82f6',
    cyberEmerald: '#34d399',
    cyberAmber: '#fbbf24',
    cyberCrimson: '#fb7185',
    cyberViolet: '#a78bfa',
  };
}

function prep(canvas) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (w < 80 || h < 80) return null;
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

/** Project a world point (x right, y up, z depth) to screen space. Pure helper. */
export function projectDepth(x, y, z, view) {
  const s = view.f / Math.max(0.4, z);
  return { x: view.cx + (x - view.ox) * s, y: view.cy - (y - view.oy) * s, s };
}

function frameScale(view) {
  return Math.min(view.w * 0.62, view.h * 0.98);
}

function gateIndexFor(model) {
  const inc = model.incident;
  if (!inc) return -1;
  if (inc.verdict !== 'blocked' && inc.verdict !== 'neutralized') return -1; // allowed → passes every gate
  const idx = DEPTH_GATES.findIndex((g) => g.id === inc.layer);
  return idx >= 0 ? idx : 2;
}

function getAnim(canvas, model, nowMs) {
  let a = ANIM.get(canvas);
  if (!a) {
    a = { seq: model.seq || 0, pulses: [], px: 0, py: 0 };
    ANIM.set(canvas, a);
    return a;
  }
  if ((model.seq || 0) !== a.seq) {
    a.seq = model.seq || 0;
    const inc = model.incident;
    if (inc && model.motion !== false) {
      const gate = gateIndexFor(model);
      const count = inc.kind === 'burst' ? 4 : 1;
      for (let i = 0; i < count; i++) {
        a.pulses.push({
          start: nowMs + i * 120,
          dur: 980,
          gate,
          kind: inc.kind || 'clean',
          blocked: gate >= 0,
          seed: ((a.seq * 733 + i * 197) >>> 0) % 360,
        });
      }
      if (a.pulses.length > 10) a.pulses.splice(0, a.pulses.length - 10);
    }
  }
  return a;
}

function drawRectFrame(ctx, view, z, hx, hy, T, color, alpha, lineW) {
  const a = projectDepth(-hx, hy, z, view);
  const b = projectDepth(hx, -hy, z, view);
  ctx.save();
  ctx.strokeStyle = hexA(color, alpha);
  ctx.lineWidth = Math.max(1, lineW);
  ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  ctx.restore();
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
}

/**
 * Draw one frame of the cyber depth scene.
 * model = { defenses, seq, incident, motion, pointer: {x, y} }
 */
export function drawCyberDepth(canvas, model, nowMs, theme) {
  const g = prep(canvas);
  if (!g) return;
  const { ctx, w, h } = g;
  const T = { ...fallbackTheme(), ...(theme || getCanvasTheme() || {}) };
  const anim = getAnim(canvas, model, nowMs);
  const motion = model.motion !== false;
  // Reduce motion: never animate particles — drop any in-flight verdict pulse immediately so a
  // pulse fired before the setting was toggled cannot keep moving (or resume later).
  if (!motion) anim.pulses.length = 0;
  const t = motion ? nowMs / 1000 : 0.6;
  const defs = model.defenses || {};
  const ptr = (model.pointer && typeof model.pointer.x === 'number' && typeof model.pointer.y === 'number') ? model.pointer : { x: 0, y: 0 };

  // camera parallax (smoothed when animating, direct when motion is off so QA/static still tracks the pointer)
  const tgtX = Math.max(-1, Math.min(1, ptr.x));
  const tgtY = Math.max(-1, Math.min(1, ptr.y));
  if (motion) {
    anim.px += (tgtX - anim.px) * 0.08;
    anim.py += (tgtY - anim.py) * 0.08;
  } else {
    anim.px = tgtX;
    anim.py = tgtY;
  }
  const ox = anim.px * 0.46 + (motion ? Math.sin(t * 0.21) * 0.1 : 0);
  const oy = anim.py * 0.3 + (motion ? Math.cos(t * 0.17) * 0.06 : 0);
  const view = { cx: w * 0.5, cy: h * 0.44, ox, oy, f: 0, w, h };
  view.f = frameScale(view);

  // ── deep background ──
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, hexA(T.cyberBg0, 1));
  bg.addColorStop(0.55, hexA(T.cyberBg1, 1));
  bg.addColorStop(1, hexA(T.cyberBg0, 1));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(view.cx, view.cy, 10, view.cx, view.cy, Math.max(w * 0.6, 320));
  glow.addColorStop(0, hexA(T.cyberCyan, 0.15));
  glow.addColorStop(0.5, hexA(T.cyberBlue, 0.06));
  glow.addColorStop(1, hexA(T.cyberBg0, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // ── perspective tunnel: rails + scrolling frames receding to the far end ──
  const tunnelHX = 1.5;
  const tunnelHY = 0.95;
  const zNear = 1.15;
  const zFar = 11.5;
  const railCol = hexA(T.cyberBlue, 0.34);
  ctx.save();
  ctx.strokeStyle = railCol;
  ctx.lineWidth = 1.2;
  for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const a = projectDepth(sx * tunnelHX, sy * tunnelHY, zNear, view);
    const b = projectDepth(sx * tunnelHX, sy * tunnelHY, zFar, view);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
  const frameGap = 1.15;
  const frameSpan = zFar - zNear;
  for (let k = 0; k < 10; k++) {
    const z = zNear + (((k * frameGap - (motion ? t * 0.55 : 0)) % frameSpan) + frameSpan) % frameSpan;
    const depthK = 1 - (z - zNear) / frameSpan; // 1 near, 0 far
    drawRectFrame(ctx, view, z, tunnelHX, tunnelHY, T, T.cyberCyan, 0.07 + depthK * 0.22, 1 + depthK * 1.1);
  }

  // depth haze at the vanishing point
  const haze = ctx.createRadialGradient(view.cx, view.cy, 0, view.cx, view.cy, Math.min(w, h) * 0.22);
  haze.addColorStop(0, hexA(T.cyberCyan, 0.13));
  haze.addColorStop(1, hexA(T.cyberCyan, 0));
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, w, h);

  // ── ambient packets flying toward the camera (deterministic) ──
  const pCount = 26;
  for (let i = 0; i < pCount; i++) {
    const speed = 0.9 + (i % 5) * 0.16;
    const z = zFar - (((motion ? t * speed : 0) + i * 1.31) % (zFar - zNear + 0.4));
    if (z < zNear) continue;
    const px = Math.sin(i * 2.13) * 1.05;
    const py = Math.cos(i * 1.71) * 0.62;
    const p = projectDepth(px, py, z, view);
    const depthK = 1 - (z - zNear) / (zFar - zNear);
    const col = i % 3 === 0 ? T.cyberEmerald : T.cyberCyan;
    ctx.fillStyle = hexA(col, 0.16 + depthK * 0.6);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 0.9 + depthK * 2.1, 0, TAU);
    ctx.fill();
  }

  // ── five defense gates along the depth axis (real toggles → colour) ──
  for (let i = DEPTH_GATES.length - 1; i >= 0; i--) {
    const gate = DEPTH_GATES[i];
    const on = !!defs[gate.id];
    const depthK = 1 - (gate.z - zNear) / (zFar - zNear);
    const col = on ? T.cyberEmerald : T.cyberCrimson;
    const alpha = 0.38 + depthK * 0.5;
    const box = drawRectFrame(ctx, view, gate.z, 1.22, 0.76, T, col, alpha, 1.4 + depthK * 1.8);
    // inner offset frame for a layered holographic look
    ctx.save();
    ctx.strokeStyle = hexA(col, alpha * 0.45);
    ctx.lineWidth = 1;
    ctx.setLineDash(on ? [] : [4, 4]);
    ctx.strokeRect(box.x0 + 5, box.y0 + 4, Math.max(2, box.x1 - box.x0 - 10), Math.max(2, box.y1 - box.y0 - 8));
    ctx.restore();
    // corner ticks
    const tick = Math.max(4, Math.min(11, 12 * depthK + 3));
    ctx.save();
    ctx.strokeStyle = hexA(col, Math.min(1, alpha + 0.25));
    ctx.lineWidth = 2;
    for (const [cx0, cy0, dx, dy] of [[box.x0, box.y0, 1, 1], [box.x1, box.y0, -1, 1], [box.x0, box.y1, 1, -1], [box.x1, box.y1, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx0 + dx * tick, cy0);
      ctx.lineTo(cx0, cy0);
      ctx.lineTo(cx0, cy0 + dy * tick);
      ctx.stroke();
    }
    ctx.restore();
    // gate label
    ctx.save();
    ctx.font = `700 ${(7 + depthK * 3.5).toFixed(1)}px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = hexA(col, Math.min(1, alpha + 0.3));
    ctx.fillText(gate.label, box.x0 + 3, box.y1 + 3);
    ctx.restore();
  }

  // ── real verdict pulses: stop at the blocking gate, or reach the core ──
  let alive = false;
  for (const p of anim.pulses) {
    const raw = (nowMs - p.start) / p.dur;
    if (raw < 0) {
      alive = true;
      continue;
    }
    if (raw > 1.3) continue;
    alive = true;
    const targetZ = p.gate >= 0 ? DEPTH_GATES[p.gate].z : 1.25;
    const travelRaw = Math.min(1, raw / 0.7);
    const z = zFar - (zFar - targetZ) * travelRaw;
    const px = Math.cos((p.seed * Math.PI) / 180) * 0.42;
    const py = Math.sin((p.seed * Math.PI) / 180) * 0.3;
    const col = !p.blocked ? T.cyberCrimson : T.cyberCyan;
    // trail
    const trailZ = Math.min(zFar, z + 1.35);
    const a1 = projectDepth(px, py, trailZ, view);
    const a2 = projectDepth(px, py, z, view);
    ctx.save();
    ctx.strokeStyle = hexA(col, 0.55);
    ctx.lineWidth = Math.max(1.2, a2.s * 0.035);
    ctx.beginPath();
    ctx.moveTo(a1.x, a1.y);
    ctx.lineTo(a2.x, a2.y);
    ctx.stroke();
    if (raw < 0.7) {
      ctx.fillStyle = hexA(col, 0.28);
      ctx.beginPath();
      ctx.arc(a2.x, a2.y, 4 + a2.s * 0.05, 0, TAU);
      ctx.fill();
      ctx.fillStyle = hexA(col, 1);
      ctx.beginPath();
      ctx.arc(a2.x, a2.y, 1.8 + a2.s * 0.022, 0, TAU);
      ctx.fill();
    } else {
      const prog = Math.min(1, (raw - 0.7) / 0.6);
      if (p.blocked) {
        const box = { x0: projectDepth(-1.22, 0.76, targetZ, view).x, y0: projectDepth(-1.22, 0.76, targetZ, view).y, x1: projectDepth(1.22, -0.76, targetZ, view).x, y1: projectDepth(1.22, -0.76, targetZ, view).y };
        const grow = prog * 20;
        ctx.strokeStyle = hexA(T.cyberEmerald, (1 - prog) * 0.9);
        ctx.lineWidth = 2.2;
        ctx.strokeRect(box.x0 - grow, box.y0 - grow * 0.6, box.x1 - box.x0 + grow * 2, box.y1 - box.y0 + grow * 1.2);
        for (let s = 0; s < 8; s++) {
          const ang = ((p.seed + s * 45) * Math.PI) / 180;
          const d = 8 + prog * 26;
          const sx = a2.x + Math.cos(ang) * d;
          const sy = a2.y + Math.sin(ang) * d;
          ctx.strokeStyle = hexA(s % 2 ? T.cyberEmerald : T.cyberCyan, (1 - prog) * 0.9);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(ang) * 5, sy + Math.sin(ang) * 5);
          ctx.stroke();
        }
      } else {
        // allowed threat reaches the near plane: crimson ripple + edge flash
        ctx.strokeStyle = hexA(T.cyberCrimson, (1 - prog) * 0.85);
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(a2.x, a2.y, 10 + prog * 90, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = hexA(T.cyberCrimson, (1 - prog) * 0.1);
        ctx.fillRect(0, 0, w, h);
      }
    }
    ctx.restore();
  }
  if (!alive) anim.pulses.length = 0;

  // subtle scanline + bottom vignette so DOM cards stay readable above
  ctx.save();
  ctx.fillStyle = hexA(T.cyberBg0, 0.22);
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  const vig = ctx.createLinearGradient(0, 0, 0, h);
  vig.addColorStop(0, hexA(T.cyberBg0, 0.35));
  vig.addColorStop(0.3, hexA(T.cyberBg0, 0));
  vig.addColorStop(0.8, hexA(T.cyberBg0, 0));
  vig.addColorStop(1, hexA(T.cyberBg0, 0.45));
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
