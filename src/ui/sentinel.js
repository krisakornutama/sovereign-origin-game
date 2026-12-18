// src/ui/sentinel.js — procedural Canvas 2D "Sentinel Grid": holographic defense core,
// segmented posture ring (driven by real active defenses), node mesh and threat packets
// spawned from genuine pipeline verdicts (blocked / neutralized / allowed). No raster assets.

import { getCanvasTheme } from './charts.js';

const MONO = '"Cascadia Mono", "SF Mono", Consolas, "Courier New", monospace';
const TAU = Math.PI * 2;
const ANIM = new WeakMap();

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

function prep(canvas) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (w < 60 || h < 50) return null;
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

function fallbackTheme() {
  return {
    cyberBg0: '#050a12',
    cyberBg1: '#0a1a2b',
    cyberGrid: 'rgba(56,189,248,0.16)',
    cyberGridStrong: 'rgba(125,211,252,0.36)',
    cyberCyan: '#38bdf8',
    cyberBlue: '#3b82f6',
    cyberEmerald: '#34d399',
    cyberAmber: '#fbbf24',
    cyberCrimson: '#fb7185',
    cyberViolet: '#a78bfa',
  };
}

function nodeIndexFor(kind) {
  // 0 EDGE, 1 API, 2 DB, 3 AI, 4 BACKUP
  if (kind === 'sqli' || kind === 'xss' || kind === 'proto' || kind === 'forged' || kind === 'replay' || kind === 'stale' || kind === 'signed') return 1;
  if (kind === 'cmdi' || kind === 'rate' || kind === 'burst' || kind === 'malformed') return 0;
  if (kind === 'traversal' || kind === 'crlf') return 4;
  return 0;
}

function getAnim(canvas, model, now) {
  let a = ANIM.get(canvas);
  if (!a) {
    a = { seq: model.seq || 0, pulses: [], flash: 0 };
    ANIM.set(canvas, a);
    return a;
  }
  if ((model.seq || 0) !== a.seq) {
    a.seq = model.seq || 0;
    const inc = model.incident;
    if (inc && model.motion !== false) {
      const count = inc.kind === 'burst' ? 4 : inc.verdict === 'blocked' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        a.pulses.push({
          start: now + i * 110,
          dur: inc.kind === 'burst' ? 760 : 880,
          from: nodeIndexFor(inc.kind),
          blocked: inc.verdict === 'blocked',
          neutralized: inc.verdict === 'neutralized',
          kind: inc.kind,
          seed: (a.seq * 977 + i * 131) >>> 0,
        });
      }
      if (a.pulses.length > 14) a.pulses.splice(0, a.pulses.length - 14);
    }
  }
  return a;
}

function hexPath(ctx, cx, cy, r, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = rot + (i * Math.PI) / 3;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function nodeLayout(w, h) {
  const cx = w * 0.5;
  const cy = h * 0.47;
  const rx = Math.min(w * 0.405, 390);
  const ry = Math.min(h * 0.315, 98);
  const angles = [(-150 * Math.PI) / 180, (-90 * Math.PI) / 180, (-30 * Math.PI) / 180, (30 * Math.PI) / 180, (150 * Math.PI) / 180];
  return {
    cx,
    cy,
    nodes: angles.map((ang) => ({ x: cx + Math.cos(ang) * rx, y: cy + Math.sin(ang) * ry })),
  };
}

function drawLink(ctx, T, layout, i, active, t) {
  const { cx, cy, nodes } = layout;
  const n = nodes[i];
  const mx = (n.x + cx) / 2;
  const my = (n.y + cy) / 2 - 10;
  ctx.save();
  ctx.lineWidth = active ? 1.5 : 1;
  ctx.strokeStyle = hexA(active ? T.cyberCyan : T.cyberBlue, active ? 0.62 : 0.28);
  ctx.setLineDash(active ? [3, 5] : [2, 8]);
  ctx.lineDashOffset = -(t * 18 + i * 7) % 64;
  ctx.beginPath();
  ctx.moveTo(n.x, n.y);
  ctx.quadraticCurveTo(mx, my, cx, cy);
  ctx.stroke();
  ctx.restore();
}

function pointOnLink(layout, i, p) {
  const { cx, cy, nodes } = layout;
  const n = nodes[i];
  const mx = (n.x + cx) / 2;
  const my = (n.y + cy) / 2 - 10;
  const u = 1 - p;
  return {
    x: u * u * n.x + 2 * u * p * mx + p * p * cx,
    y: u * u * n.y + 2 * u * p * my + p * p * cy,
  };
}

function spawnSparks(ctx, T, x, y, seed, progress) {
  const n = 10;
  for (let i = 0; i < n; i++) {
    const ang = ((seed + i * 97) % 360) * (Math.PI / 180);
    const dist = 6 + progress * (24 + (i % 4) * 7);
    const alpha = Math.max(0, 1 - progress) * 0.9;
    const px = x + Math.cos(ang) * dist;
    const py = y + Math.sin(ang) * dist;
    ctx.strokeStyle = hexA(i % 2 ? T.cyberEmerald : T.cyberCyan, alpha);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(ang) * 5, py + Math.sin(ang) * 5);
    ctx.stroke();
  }
}

/**
 * Draw one frame of the Sentinel Grid.
 * model = { posture, defenses, seq, incident, metrics, labels, motion }
 */
export function drawSentinelGrid(canvas, model, nowMs, theme) {
  const g = prep(canvas);
  if (!g) return;
  const { ctx, w, h } = g;
  const T = { ...fallbackTheme(), ...(theme || getCanvasTheme() || {}) };
  const anim = getAnim(canvas, model, nowMs);
  const t = model.motion === false ? 0.65 : nowMs / 1000;
  const { cx, cy, nodes } = nodeLayout(w, h);
  const R = Math.max(22, Math.min(46, Math.min(w * 0.075, h * 0.17)));
  const defs = model.defenses || {};
  const defIds = ['rateLimit', 'canonical', 'waf', 'param', 'hmac'];
  const labels = model.labels || {};
  const nodeLabels = labels.nodes || ['EDGE', 'API', 'DB', 'AI', 'BAK'];
  const posture = model.posture || { score: 100, grade: 'A' };

  // ── background ──
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, T.cyberBg0);
  bg.addColorStop(0.55, T.cyberBg1);
  bg.addColorStop(1, T.cyberBg0);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(cx, cy, R * 0.4, cx, cy, Math.max(w * 0.42, 240));
  glow.addColorStop(0, hexA(posture.score >= 65 ? T.cyberCyan : T.cyberCrimson, 0.16));
  glow.addColorStop(0.45, hexA(T.cyberBlue, 0.07));
  glow.addColorStop(1, hexA(T.cyberBg0, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // dot matrix field
  ctx.fillStyle = hexA(T.cyberCyan, 0.13);
  const step = 22;
  for (let x = (w / 2) % step; x < w; x += step) {
    for (let y = 14; y < h - 48; y += step) ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }

  // ── deep-space backdrop: vanishing-point deck + hex data streams ──
  // vanishing-point deck (floor) below the mesh — moving rungs sell forward depth
  ctx.save();
  const horizonY = h * 0.43;
  const deck = ctx.createLinearGradient(0, horizonY, 0, h);
  deck.addColorStop(0, hexA(T.cyberBlue, 0));
  deck.addColorStop(0.35, hexA(T.cyberBlue, 0.16));
  deck.addColorStop(1, hexA(T.cyberCyan, 0.05));
  ctx.strokeStyle = deck;
  ctx.lineWidth = 1;
  const rungs = 7;
  for (let i = 0; i < rungs; i++) {
    const p = (i + (model.motion === false ? 0 : (t * 0.22) % 1)) / rungs;
    const y = horizonY + (h - horizonY) * p * p;
    ctx.globalAlpha = 0.22 + p * 0.78;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let i = -7; i <= 7; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 12, horizonY);
    ctx.lineTo(cx + i * (w / 7.2), h);
    ctx.stroke();
  }
  ctx.restore();
  // hex data streams trickling down the side margins
  if (model.motion !== false) {
    ctx.save();
    ctx.font = `600 7px ${MONO}`;
    ctx.textAlign = 'center';
    const glyphs = '0123456789ABCDEF';
    for (let col = 0; col < 2; col++) {
      const x = col === 0 ? w * 0.055 : w * 0.945;
      for (let row = 0; row < 12; row++) {
        const y = (row * 22 + t * (24 + col * 14)) % (h + 24) - 12;
        const gi = (row * 7 + col * 11 + Math.floor(t * 3 + row)) % glyphs.length;
        const fade = 0.06 + 0.2 * (0.5 + 0.5 * Math.sin(row * 1.7 + t * 1.4 + col));
        ctx.fillStyle = hexA(col === 0 ? T.cyberCyan : T.cyberViolet, fade);
        ctx.fillText(glyphs[gi], x, y);
      }
    }
    ctx.restore();
  }

  // radar sweep wedge
  if (model.motion !== false) {
    const ang = (t * 0.55) % TAU;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const rg = ctx.createLinearGradient(0, 0, R * 4.4, 0);
    rg.addColorStop(0, hexA(T.cyberCyan, 0.16));
    rg.addColorStop(1, hexA(T.cyberCyan, 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, R * 4.4, -0.34, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // concentric rings + tick marks
  for (let i = 1; i <= 3; i++) {
    ctx.save();
    ctx.strokeStyle = hexA(T.cyberBlue, 0.22 - i * 0.04);
    ctx.lineWidth = 1;
    ctx.setLineDash(i === 2 ? [4, 7] : []);
    ctx.beginPath();
    ctx.ellipse(cx, cy, R * (1.35 + i * 0.72), R * (1.05 + i * 0.56), 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.strokeStyle = hexA(T.cyberCyan, 0.24);
  ctx.lineWidth = 1;
  for (let i = 0; i < 48; i++) {
    const ang = (i / 48) * TAU + (model.motion === false ? 0 : t * 0.04);
    const r1 = R * 2.65;
    const r2 = R * (i % 4 === 0 ? 2.82 : 2.74);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1 * 0.78);
    ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2 * 0.78);
    ctx.stroke();
  }
  ctx.restore();

  // links
  const hotNode = model.motion === false ? -1 : nodeIndexFor(model.incident ? model.incident.kind : 'clean');
  for (let i = 0; i < nodes.length; i++) drawLink(ctx, T, { cx, cy, nodes }, i, i === hotNode, t);

  // ambient traffic dots (deterministic)
  for (let i = 0; i < nodes.length; i++) {
    for (let k = 0; k < 2; k++) {
      const p = model.motion === false ? 0.4 : ((t * (0.16 + i * 0.02) + i * 0.23 + k * 0.5) % 1);
      const pt = pointOnLink({ cx, cy, nodes }, i, 1 - p);
      ctx.fillStyle = hexA(k ? T.cyberCyan : T.cyberEmerald, 0.45 * (1 - p * 0.6));
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.5, 0, TAU);
      ctx.fill();
    }
  }

  // ── shield core ──
  // outer segmented defense ring: 5 arcs, one per real defense toggle
  const ringR = R * 1.24;
  const seg = TAU / 5;
  for (let i = 0; i < defIds.length; i++) {
    const on = !!defs[defIds[i]];
    const a0 = -Math.PI / 2 + i * seg + 0.08;
    const a1 = a0 + seg - 0.16;
    ctx.save();
    ctx.strokeStyle = on ? hexA(posture.score >= 65 ? T.cyberEmerald : T.cyberAmber, 0.92) : hexA(T.cyberCrimson, 0.6);
    ctx.lineWidth = 3;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, a0, a1);
    ctx.stroke();
    ctx.restore();
  }
  // tilted orbital arcs (3D depth rings around the core)
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 2; i++) {
    ctx.save();
    ctx.rotate((i ? -0.5 : 0.42) + (model.motion === false ? 0 : Math.sin(t * 0.35 + i) * 0.06));
    ctx.strokeStyle = hexA(i ? T.cyberViolet : T.cyberCyan, 0.24);
    ctx.lineWidth = 1.2;
    ctx.setLineDash(i ? [10, 8] : [2, 6]);
    ctx.lineDashOffset = model.motion === false ? 0 : -(t * (i ? 26 : 40)) % 400;
    ctx.beginPath();
    ctx.ellipse(0, 0, R * (2.55 - i * 0.55), R * (0.86 - i * 0.12), 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // rotating hex lattices
  const spin = model.motion === false ? 0.2 : t * 0.14;
  const flashAmt = Math.max(0, ...anim.pulses.map((p) => 1 - Math.max(0, (nowMs - p.start) / p.dur)));
  ctx.save();
  for (let i = 0; i < 3; i++) {
    hexPath(ctx, cx, cy, R * (1.08 - i * 0.2), spin * (i % 2 ? -1 : 1) + i * 0.35);
    ctx.strokeStyle = hexA(i === 0 ? T.cyberCyan : T.cyberEmerald, i === 0 ? 0.7 : 0.34);
    ctx.lineWidth = i === 0 ? 1.6 : 1;
    ctx.stroke();
  }
  ctx.restore();
  // core disc
  const coreGlow = ctx.createRadialGradient(cx, cy, 1, cx, cy, R * 1.05);
  coreGlow.addColorStop(0, hexA(flashAmt > 0.4 ? T.cyberCrimson : T.cyberCyan, 0.42 + flashAmt * 0.2));
  coreGlow.addColorStop(0.7, hexA(T.cyberBg1, 0.82));
  coreGlow.addColorStop(1, hexA(T.cyberBg0, 0.95));
  ctx.fillStyle = coreGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.96, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = hexA(flashAmt > 0.4 ? T.cyberCrimson : T.cyberCyan, 0.8);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // core letter grade + label
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = hexA(flashAmt > 0.4 ? T.cyberCrimson : T.cyberCyan, 0.96);
  ctx.font = `700 ${Math.round(R * 0.66)}px ${MONO}`;
  ctx.fillText(String(posture.grade || '–'), cx, cy - R * 0.08);
  ctx.fillStyle = hexA(T.cyberCyan, 0.72);
  ctx.font = `600 8px ${MONO}`;
  ctx.fillText(String(labels.core || 'CORE'), cx, cy + R * 0.47);
  ctx.restore();

  // nodes
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const hot = nowMs - anim.pulses[anim.pulses.length - 1]?.start < 500 && nodeIndexFor(model.incident ? model.incident.kind : 'clean') === i;
    const pulse = hot ? 0.5 + 0.5 * Math.sin(t * 12) : 0;
    ctx.save();
    ctx.fillStyle = hexA(T.cyberBg0, 0.85);
    hexPath(ctx, n.x, n.y, 13, Math.PI / 6);
    ctx.fill();
    ctx.strokeStyle = hexA(hot ? T.cyberAmber : T.cyberCyan, 0.82 + pulse * 0.18);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = hexA(i === 2 ? T.cyberEmerald : T.cyberCyan, 0.95);
    ctx.beginPath();
    ctx.arc(n.x, n.y, 3.2, 0, TAU);
    ctx.fill();
    if (pulse > 0) {
      ctx.strokeStyle = hexA(T.cyberAmber, 0.35 * (1 - pulse));
      ctx.beginPath();
      ctx.arc(n.x, n.y, 18 + pulse * 10, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = hexA(T.cyberCyan, 0.78);
    ctx.font = `600 8.5px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = i < 3 ? 'bottom' : 'top';
    ctx.fillText(String(nodeLabels[i] || ''), n.x, n.y + (i < 3 ? -18 : 18));
    ctx.restore();
  }

  // ── threat pulses spawned from real verdicts ──
  let alive = false;
  for (const p of anim.pulses) {
    const raw = (nowMs - p.start) / p.dur;
    if (raw < 0) {
      alive = true;
      continue;
    }
    if (raw > 1.25) continue;
    alive = true;
    // travel from node to shield edge (0..0.72), then resolve (0.72..1)
    const travel = Math.min(1, raw / 0.72);
    const pOnLink = 1 - travel * 0.82;
    const pos = pointOnLink({ cx, cy, nodes }, p.from, pOnLink);
    const col = p.blocked ? T.cyberCrimson : p.neutralized ? T.cyberAmber : T.cyberCyan;
    if (raw < 0.72) {
      ctx.save();
      ctx.fillStyle = hexA(col, 0.26);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 7, 0, TAU);
      ctx.fill();
      ctx.fillStyle = hexA(col, 1);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 2.6, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = hexA(col, 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 10 + Math.sin(raw * 20) * 1.5, 0, TAU);
      ctx.stroke();
      ctx.restore();
    } else {
      const prog = Math.min(1, (raw - 0.72) / 0.42);
      // impact point on shield at ~same angle as source node
      const n = nodes[p.from];
      const ang = Math.atan2(n.y - cy, n.x - cx);
      const ix = cx + Math.cos(ang) * ringR;
      const iy = cy + Math.sin(ang) * ringR;
      ctx.save();
      ctx.strokeStyle = hexA(col, (1 - prog) * 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR + prog * 22, ang - 0.35 - prog * 0.3, ang + 0.35 + prog * 0.3);
      ctx.stroke();
      ctx.restore();
      if (p.blocked) spawnSparks(ctx, T, ix, iy, p.seed, prog);
      if (!p.blocked && !p.neutralized) {
        // allowed threat reaches the core: crimson ripple
        ctx.save();
        ctx.strokeStyle = hexA(T.cyberCrimson, (1 - prog) * 0.7);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, R * (0.25 + prog * 0.7), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      // impact label pip
      ctx.fillStyle = hexA(col, Math.max(0, 1 - prog) * 0.9);
      ctx.fillRect(ix - 2, iy - 2, 4, 4);
    }
  }
  if (!alive) anim.pulses.length = 0;

  // top/bottom vignette lines to seat DOM overlays
  const vg = ctx.createLinearGradient(0, 0, 0, h);
  vg.addColorStop(0, hexA(T.cyberBg0, 0.55));
  vg.addColorStop(0.2, hexA(T.cyberBg0, 0));
  vg.addColorStop(0.75, hexA(T.cyberBg0, 0));
  vg.addColorStop(1, hexA(T.cyberBg0, 0.78));
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}
