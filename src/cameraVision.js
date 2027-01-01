// src/cameraVision.js — S18b CAM-01 AI VISION: pure target model + hit-testing + action allowlist.
//
// This module is deliberately read-only and deterministic: it never writes state/save, never uses
// real time or randomness, and only imports pure/read helpers from camera.js, ai.js, homeEvents.js,
// visitors.js and tutorial.js. The CCTV painter (charts.js) draws the model, and the WAR-ROOM
// controller (ui/warRoom.js) feeds the selected target back in. An ANALYZE bar must be pressed
// before a target can be picked (owner answer #5).
//
// Target ids are stable strings. Targets never carry hidden game data: no visitor intent/persona/
// trait, no knock variant, and no night-egg kind. The uncertain shape exposes only a confidence.

import { camDetect, camEventAt, camEventPoint, cameraLive, nightEggAt } from './camera.js';
import { aiNodeRunning } from './ai.js';
import { homePorchLightsOn } from './homeEvents.js';
import { activeVisitor } from './visitors.js';
import { isTutorialTabLocked } from './tutorial.js';

export const VISION_ACTION_IDS = Object.freeze(['goFarm', 'goEnergy', 'focusCard', 'close']);

const ACTION_LABEL = Object.freeze({
  goFarm: 'vision.act.farm',
  goEnergy: 'vision.act.energy',
  focusCard: 'vision.act.card',
  close: 'vision.act.close',
});
const ACTION_TAB = Object.freeze({ goFarm: 'farm', goEnergy: 'energy' });
const KIND_LABEL = Object.freeze({
  worker: 'vision.kind.worker',
  passerby: 'vision.kind.passerby',
  visitor: 'vision.kind.visitor',
  observer: 'vision.kind.observer',
  intruder: 'vision.kind.intruder',
});
const KIND_DESC = Object.freeze({
  worker: 'vision.desc.worker',
  passerby: 'vision.desc.passerby',
  visitor: 'vision.desc.visitor',
  observer: 'vision.desc.observer',
  intruder: 'vision.desc.intruder',
});
const PERSON_KINDS = Object.freeze(['passerby', 'visitor', 'observer', 'intruder']);

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const round3 = (v) => Math.round(Number(v) * 1000) / 1000;

/** Stable pseudo-random from an integer (same visual model as the CCTV painter). */
function prand(n) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** True when the in-game AI model can run and the camera can see (owner answer #3). */
export function visionReady(state) {
  return !!(state && cameraLive(state) && aiNodeRunning(state));
}

/** Action allowlist. Tutorial-locked tabs stay disabled; focusCard needs a real waiting visitor. */
export function visionActionAllowed(actionId, state) {
  if (actionId === 'close') return true;
  if (actionId === 'goFarm') return !isTutorialTabLocked(state, 'farm');
  if (actionId === 'goEnergy') return !isTutorialTabLocked(state, 'energy');
  if (actionId === 'focusCard') return !!activeVisitor(state);
  return false;
}

function makeActions(state, ids) {
  return ids
    .filter((id) => VISION_ACTION_IDS.includes(id))
    .map((id) => ({
      id,
      labelKey: ACTION_LABEL[id],
      enabled: visionActionAllowed(id, state),
      tab: ACTION_TAB[id] || null,
    }));
}

function rect(x, y, w, h) {
  return { x, y, w: Math.max(1, w), h: Math.max(1, h) };
}

function target(id, kind, labelKey, descKey, descParams, sceneRect, confidence, actions) {
  return {
    id,
    kind,
    labelKey,
    descKey,
    descParams: descParams || {},
    sceneRect,
    anchor: { x: sceneRect.x + sceneRect.w / 2, y: sceneRect.y + sceneRect.h / 2 },
    confidence: clamp01(confidence),
    actions,
  };
}

/** Human figure at a grounded (x, groundY) point. Sizes mirror paintCamEvent/paintFigure. */
function figureRect(kind, x, groundY, w, h) {
  if (kind === 'intruder') {
    // P3R: crouched runner — rig top 0.719H, half-width ≤ 0.45H at hgt = 0.25h
    const hgt = h * 0.25;
    return rect(x - hgt * 0.5, groundY - hgt * 0.73, hgt, hgt * 0.8);
  }
  if (kind === 'visitor') {
    const hgt = h * 0.20;
    return rect(x - hgt * 0.44, groundY - hgt * 1.16, hgt * 0.88, hgt * 1.3);
  }
  if (kind === 'observer') {
    const hgt = h * 0.18;
    return rect(x - hgt * 0.32, groundY - hgt * 1.1, hgt * 0.64, hgt * 1.24);
  }
  const hgt = h * 0.18;
  return rect(x - hgt * 0.4, groundY - hgt * 1.1, hgt * 0.8, hgt * 1.24);
}

function addLivePerson(out, state, ev, progress, w, h, horizon, span, isClip) {
  const kind = String(ev && ev.kind);
  if (!PERSON_KINDS.includes(kind)) return;
  const detect = camDetect({ progress: clamp01(progress) });
  if (detect <= 0.06) return;
  const pt = camEventPoint(kind, progress);
  const rectBox = figureRect(kind, pt.x * w, horizon + pt.y * span, w, h);
  const actions = ['close'];
  if (kind === 'visitor') {
    const stay = activeVisitor(state);
    if (stay && visitorMatchesStay(stay, ev, isClip)) actions.unshift('focusCard');
  }
  out.push(
    target(
      `person_${kind}`,
      'person',
      KIND_LABEL[kind],
      KIND_DESC[kind],
      {},
      rectBox,
      clamp01(0.55 + 0.44 * detect),
      makeActions(state, actions)
    )
  );
}

function visitorMatchesStay(stay, ev, isClip) {
  if (!stay || !ev) return false;
  if (isClip) return String(ev.id || '') === String(stay.id || '');
  return String(ev.key || '').startsWith(`${stay.id}:`);
}

function addLivestock(out, state, w, h, horizon, span, t) {
  const qtyRaw = state.livestock && state.livestock.quantity;
  const qty = Number.isFinite(Number(qtyRaw)) ? Math.max(0, Number(qtyRaw)) : 0;
  const n = Math.max(1, Math.min(4, Math.round(qty / 30)));
  const actions = makeActions(state, ['goFarm', 'close']);
  for (let i = 0; i < n; i++) {
    const depth = 0.2 + prand(i * 5.1 + 0.7) * 0.34;
    const x = w * (0.3 + prand(i * 3.3 + 1) * 0.44 + 0.06 * Math.sin(t * 0.22 + i * 1.7));
    const y = horizon + span * (depth + 0.022 * Math.sin(t * 0.6 + i * 1.1));
    const r = Math.max(5, h * (0.016 + 0.03 * depth));
    out.push(
      target(
        `obj_livestock_${i + 1}`,
        'object',
        'vision.kind.livestock',
        'vision.desc.livestock',
        { qty: Math.round(qty), n },
        rect(x - r * 1.1, y - r * 0.78, r * 2.2, r * 1.56),
        1,
        actions
      )
    );
  }
}

/**
 * Build the deterministic target list for the current frame.
 * `opts`: { w, h, t, clip: { ev, progress } } — same clip object the CCTV painter replays.
 */
export function visionTargets(state, opts = {}) {
  if (!visionReady(state)) return [];
  const w = Math.max(40, num(opts.w, 800));
  const h = Math.max(40, num(opts.h, 450));
  const t = num(opts.t, 0);
  const horizon = h * 0.52;
  const span = h - horizon;
  const clockMin = num(state.clockMin, 0);
  const worldSeed = state.meta && Number.isFinite(Number(state.meta.worldSeed)) ? Number(state.meta.worldSeed) : 0;
  const clip = opts.clip && opts.clip.ev ? { ev: opts.clip.ev, progress: clamp01(opts.clip.progress) } : null;
  const live = clip ? null : camEventAt(worldSeed, clockMin);
  const ev = clip ? clip.ev : live;
  const progress = clip ? clip.progress : live ? live.progress : 0;
  const out = [];

  const plots = state.farm && Array.isArray(state.farm.plots) ? state.farm.plots : [];
  const planted = plots.filter((p) => p && !p.dead && p.status !== 'fallow').length;
  const ready = plots.filter((p) => p && !p.dead && p.status === 'ready').length;
  const avgMoisture = plots.length
    ? Math.round(plots.reduce((sum, p) => sum + num(p && p.moisture, 0), 0) / plots.length)
    : 0;
  const tankL = Math.round(num(state.farm && state.farm.water && state.farm.water.tankL, 0));
  const capacityL = Math.round(num(state.farm && state.farm.water && state.farm.water.capacityL, 0));
  const stay = activeVisitor(state);
  const stayMin = stay ? Math.max(0, Math.ceil(num(stay.deadlineClock, clockMin) - clockMin)) : 0;
  const lightsOn = homePorchLightsOn(state);

  // ── static places / objects (normalised frame bounds, same as the painter) ──
  out.push(
    target(
      'obj_greenhouse',
      'object',
      'vision.kind.greenhouse',
      'vision.desc.greenhouse',
      { n: planted },
      rect(0.13 * w, 0.568 * h, 0.27 * w, 0.15 * h),
      1,
      makeActions(state, ['goFarm', 'close'])
    )
  );
  out.push(
    target(
      'obj_tank',
      'object',
      'vision.kind.tank',
      'vision.desc.tank',
      { l: tankL, cap: capacityL },
      rect(0.66 * w, 0.549 * h, 0.1 * w, 0.16 * h),
      1,
      makeActions(state, ['goFarm', 'close'])
    )
  );
  out.push(
    target(
      'obj_shed',
      'object',
      'vision.kind.shed',
      lightsOn ? 'vision.desc.shedOn' : 'vision.desc.shedOff',
      {},
      rect(0.81 * w, 0.55 * h, 0.15 * w, 0.25 * h),
      1,
      makeActions(state, ['goEnergy', 'close'])
    )
  );
  const bedActions = makeActions(state, ['goFarm', 'close']);
  const bedParams = { avg: avgMoisture, ready };
  out.push(target('obj_bed_l', 'object', 'vision.kind.beds', 'vision.desc.beds', bedParams, rect(0.05 * w, 0.62 * h, 0.37 * w, 0.28 * h), 1, bedActions));
  out.push(target('obj_bed_r', 'object', 'vision.kind.beds', 'vision.desc.beds', bedParams, rect(0.58 * w, 0.62 * h, 0.37 * w, 0.28 * h), 1, bedActions));
  out.push(
    target(
      'obj_gate',
      'object',
      'vision.kind.gate',
      stay ? 'vision.desc.gateWait' : 'vision.desc.gateClear',
      stay ? { m: stayMin } : {},
      rect(0.45 * w, 0.52 * h, 0.1 * w, 0.11 * h),
      1,
      makeActions(state, stay ? ['focusCard', 'close'] : ['close'])
    )
  );

  addLivestock(out, state, w, h, horizon, span, t);

  // ── rare night shape: the target hides which egg it is (eyes/lamp/figure) ──
  if (!clip) {
    const egg = nightEggAt(worldSeed, clockMin);
    if (egg) {
      const ex = egg.x * w;
      const ey = horizon + egg.y * span;
      const conf = egg.kind === 'lamp' ? 0.5 : egg.kind === 'eyes' ? 0.42 : 0.36;
      out.push(
        target(
          'obj_egg',
          'uncertain',
          'vision.kind.egg',
          'vision.desc.egg',
          {},
          rect(ex - 0.0225 * w, ey - 0.04 * h, 0.045 * w, 0.08 * h),
          conf,
          makeActions(state, ['close'])
        )
      );
    }
  }

  // ── the worker is painted during the day; his position comes from the same paint clock ──
  const hour = (((clockMin % 1440) + 1440) % 1440) / 60;
  if (hour >= 6 && hour < 22) {
    const wx = w * (0.3 + 0.09 * Math.sin(t * 0.14));
    const wy = horizon + span * 0.42;
    const wh = Math.max(10, h * 0.18); // P3R: same ~18% frame height as charts.js paintCamEvent worker
    out.push(
      target(
        'person_worker',
        'person',
        'vision.kind.worker',
        'vision.desc.worker',
        {},
        rect(wx - wh * 0.55, wy - wh * 1.34, wh * 1.1, wh * 1.46),
        0.92,
        makeActions(state, ['close'])
      )
    );
  }

  if (ev) addLivePerson(out, state, ev, progress, w, h, horizon, span, !!clip);

  return out;
}

/**
 * Pick the target under a scene-space point. Smallest containing rect wins (specific over broad);
 * otherwise the closest anchor within `pad` px. Pure; returns the target reference or null.
 */
export function hitTestVision(targets, point, pad = 18) {
  if (!Array.isArray(targets) || !point) return null;
  const px = num(point.x, NaN);
  const py = num(point.y, NaN);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
  let best = null;
  let bestArea = Infinity;
  for (const tg of targets) {
    const r = tg && tg.sceneRect;
    if (!r) continue;
    if (px < r.x || px > r.x + r.w || py < r.y || py > r.y + r.h) continue;
    const area = r.w * r.h;
    if (area < bestArea - 1e-9) {
      best = tg;
      bestArea = area;
    }
  }
  if (best) return best;
  const reach = Math.max(0, num(pad, 18));
  let nearest = null;
  let nearestD = Infinity;
  for (const tg of targets) {
    if (!tg || !tg.anchor) continue;
    const d = Math.hypot(px - tg.anchor.x, py - tg.anchor.y);
    if (d <= reach && d < nearestD) {
      nearest = tg;
      nearestD = d;
    }
  }
  return nearest;
}

// Kept for callers that want the painter's exact figure bounds in tests (not part of the wire format).
export const VISION_INTERNALS = Object.freeze({ figureRect });
