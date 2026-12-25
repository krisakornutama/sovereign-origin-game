// src/milestones.js — S42: mid-game milestones (Day 20 / 40 / 60) — pure logic, Node-safe.
//
// S40 playtest showed Day 2–10 had little pressure and the only mid-game layer was the first
// directive on Day 10. Milestones give shorter, visible goals between Day 10 and Day 90:
//   Day 20 — ROUTINE ESTABLISHED  (harvest 5, compost 1, stress <= 60)
//   Day 40 — STEADY BASE          (4 crises handled by choice, HP >= 60, 10 days runway)
//   Day 60 — STRONGHOLD           (2 directives completed, 10 drills, 3 greeted, backup OK)
// Each milestone is checked once at 06:00 on its day from real state only: met → real reward
// (XP / dry food / battery / feed) + alert; not met → missed (no reward, recorded) + alert.
// Legacy saves mark milestones whose day already passed as evaluated silently (no alert burst).

import { pushAlert } from './alerts.js';
import { applyEffect } from './directives.js';

export const MILESTONE_HOUR = 6;

/** Clock minute of a milestone's 06:00 check (Day 1 06:00 = 360). */
export function milestoneClock(day) {
  return (day - 1) * 1440 + MILESTONE_HOUR * 60;
}

function runwayDays(s) {
  const total = (Number(s.food && s.food.kcalDry) || 0) + (Number(s.food && s.food.kcalFresh) || 0);
  return total / Math.max(1, Number(s.food && s.food.dailyBurnKcal) || 1);
}

export const MILESTONES = Object.freeze([
  {
    id: 'day20_routine',
    day: 20,
    reward: { xp: 120, kcalDry: 3000 },
    check: (s) => {
      const st = s.stats || {};
      const stress = Math.round(s.operator.stress);
      return [
        { key: 'harvests', cur: st.harvests || 0, target: 5, ok: (st.harvests || 0) >= 5 },
        { key: 'compost', cur: st.compostApplied || 0, target: 1, ok: (st.compostApplied || 0) >= 1 },
        { key: 'stress', cur: stress, target: 60, ok: stress <= 60, max: true },
      ];
    },
  },
  {
    id: 'day40_steady',
    day: 40,
    reward: { xp: 200, kcalDry: 5000 },
    check: (s) => {
      const st = s.stats || {};
      const hp = Math.round(s.operator.hp);
      const run = runwayDays(s);
      return [
        { key: 'crises', cur: st.crisesHandled || 0, target: 4, ok: (st.crisesHandled || 0) >= 4 },
        { key: 'hp', cur: hp, target: 60, ok: hp >= 60 },
        { key: 'runway', cur: Math.round(run * 10) / 10, target: 10, ok: run >= 10 },
      ];
    },
  },
  {
    id: 'day60_stronghold',
    day: 60,
    reward: { xp: 300, batterySoc: 10, feedKg: 8 },
    check: (s) => {
      const st = s.stats || {};
      const done = (s.directives && s.directives.completed) || 0;
      const drills = st.drills || 0;
      const greeted = (s.visitors && s.visitors.stats && s.visitors.stats.greeted) || 0;
      const backupOk = !!(s.ops && s.ops.lastBackup && s.ops.lastBackup.status === 'OK');
      return [
        { key: 'directives', cur: done, target: 2, ok: done >= 2 },
        { key: 'drills', cur: drills, target: 10, ok: drills >= 10 },
        { key: 'greeted', cur: greeted, target: 3, ok: greeted >= 3 },
        { key: 'backup', cur: backupOk ? 1 : 0, target: 1, ok: backupOk },
      ];
    },
  },
]);

const BY_ID = new Map(MILESTONES.map((m) => [m.id, m]));

export function getMilestoneDef(id) {
  return BY_ID.get(id) || null;
}

export function defaultMilestonesState() {
  return { evaluated: [], history: [], done: 0, missed: 0 };
}

/** Defensive fill / repair for saves created before S42. Legacy saves skip past milestones quietly. */
export function hydrateMilestones(raw, ctx = {}) {
  const src = raw && typeof raw === 'object' ? raw : null;
  const out = { ...defaultMilestonesState(), ...(src || {}) };
  out.evaluated = Array.isArray(out.evaluated) ? out.evaluated.filter((id) => BY_ID.has(id)) : [];
  out.history = Array.isArray(out.history)
    ? out.history.filter((h) => h && typeof h === 'object' && BY_ID.has(h.id)).slice(0, 12)
    : [];
  if (!Number.isFinite(out.done)) out.done = 0;
  if (!Number.isFinite(out.missed)) out.missed = 0;
  const clock = Number(ctx.clockMin);
  if (ctx.legacy && Number.isFinite(clock)) {
    for (const m of MILESTONES) {
      if (clock >= milestoneClock(m.day) && !out.evaluated.includes(m.id)) out.evaluated.push(m.id);
    }
  }
  return out;
}

/** Live progress of one milestone: { ok, items:[{ key, cur, target, ok, max? }] }. */
export function milestoneProgress(def, state) {
  const items = def.check(state);
  return { ok: items.every((i) => i.ok), items };
}

/** Reward of a milestone as effect records ([{ k, v }]) for effectListText / applyEffect. */
export function milestoneRewardEffects(def) {
  const r = (def && def.reward) || {};
  return Object.keys(r)
    .filter((k) => Number.isFinite(r[k]) && r[k] !== 0)
    .map((k) => ({ k, v: r[k] }));
}

/** Next milestone that has not been evaluated yet (for the COMMAND directive card). */
export function nextMilestone(state) {
  const done = state && state.milestones && Array.isArray(state.milestones.evaluated) ? state.milestones.evaluated : [];
  return MILESTONES.find((m) => !done.includes(m.id)) || null;
}

/**
 * Per-minute tick: checks milestones whose 06:00 has arrived. Pure (no DOM/timers/random).
 * Returns state.milestones; pushes alerts + a `milestone` event for the UI.
 */
export function stepMilestones(state, seed, events) {
  if (!state.milestones || typeof state.milestones !== 'object') state.milestones = defaultMilestonesState();
  const ms = state.milestones;
  if (!Array.isArray(ms.evaluated)) ms.evaluated = [];
  if (!Array.isArray(ms.history)) ms.history = [];
  if (state.status !== 'playing') return ms;
  const clock = state.clockMin;
  for (const def of MILESTONES) {
    if (ms.evaluated.includes(def.id)) continue;
    if (clock < milestoneClock(def.day)) continue;
    ms.evaluated.push(def.id);
    const pr = milestoneProgress(def, state);
    const gains = pr.ok ? milestoneRewardEffects(def) : [];
    const missed = pr.ok ? [] : pr.items.filter((i) => !i.ok).map((i) => i.key);
    if (pr.ok) {
      for (const e of gains) applyEffect(state, e.k, e.v, events);
      ms.done = (ms.done || 0) + 1;
      pushAlert(state, events, {
        key: `MILESTONE:${def.id}`,
        severity: 'info',
        channel: 'DISCORD',
        titleKey: 'alert.milestone_done',
        titleParams: { milestone: def.id, day: def.day, gains },
        source: 'directive',
        cooldownMin: 0,
      });
    } else {
      ms.missed = (ms.missed || 0) + 1;
      pushAlert(state, events, {
        key: `MILESTONE:${def.id}`,
        severity: 'warn',
        channel: 'DISCORD',
        titleKey: 'alert.milestone_missed',
        titleParams: { milestone: def.id, day: def.day, missed },
        source: 'directive',
        cooldownMin: 0,
      });
    }
    ms.history.unshift({ id: def.id, day: def.day, result: pr.ok ? 'done' : 'missed', clock, gains, missed });
    if (ms.history.length > 12) ms.history.length = 12;
    if (events) events.push({ type: 'milestone', kind: pr.ok ? 'done' : 'missed', id: def.id, day: def.day, gains, missed });
  }
  return ms;
}
