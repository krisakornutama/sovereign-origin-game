// src/rulePreview.js — Phase 3 Simulation Preview: run a candidate rule on a cloned state
// for a short horizon and detect relay oscillation / runaway firing before the rule goes live.
// Pure logic (no DOM). Uses the real stepMinute so preview matches in-game behaviour.

import { normalizeCustomSpec, RULE_RELAY_TARGETS } from './rules.js';
import { stepMinute } from './simulation.js';

export const PREVIEW_MINUTES = 180;
export const OSCILLATION_TOGGLE_LIMIT = 4; // same relay toggled this many times in the window = oscillation
export const OSCILLATION_FIRE_LIMIT = 8;

/**
 * @returns {{ ok: boolean, reason?: string, minutes: number, fires: number, toggles: Record<string, number>, oscillation: boolean, message?: string }}
 */
export function previewRule(state, seed, spec, minutes = PREVIEW_MINUTES) {
  const built = normalizeCustomSpec(state, spec);
  if (!built.ok) return { ok: false, reason: built.reason, minutes: 0, fires: 0, toggles: {}, oscillation: false };

  let clone;
  try {
    clone = JSON.parse(JSON.stringify(state));
  } catch {
    return { ok: false, reason: 'clone_failed', minutes: 0, fires: 0, toggles: {}, oscillation: false };
  }
  // Do not let the preview clone emit crisis/alert noise into anything real; it is thrown away.
  clone.rules = Array.isArray(clone.rules) ? clone.rules : [];
  clone.rules.push(built.rule);
  // Keep the preview focused on the rule engine: freeze the crisis scheduler and clear queued incidents.
  if (clone.crisis) {
    clone.crisis.queue = [];
    clone.crisis.active = null;
  }
  const firesBefore = clone.stats && clone.stats.ruleFires ? clone.stats.ruleFires : 0;
  const toggles = {};
  for (const key of RULE_RELAY_TARGETS) toggles[key] = 0;
  let oscillation = false;

  for (let i = 0; i < minutes; i++) {
    if (clone.status !== 'playing') break;
    const prev = {};
    for (const key of RULE_RELAY_TARGETS) prev[key] = !!(clone.energy.relays[key] && clone.energy.relays[key].on);
    stepMinute(clone, seed);
    for (const key of RULE_RELAY_TARGETS) {
      const now = !!(clone.energy.relays[key] && clone.energy.relays[key].on);
      if (now !== prev[key]) toggles[key] += 1;
    }
    // Frozen crisis scheduler again in case stepEvents tried to enqueue something.
    if (clone.crisis && clone.crisis.active) clone.crisis.active = null;
  }
  const fires = Math.max(0, (clone.stats.ruleFires || 0) - firesBefore);
  for (const n of Object.values(toggles)) {
    if (n >= OSCILLATION_TOGGLE_LIMIT) oscillation = true;
  }
  if (fires >= OSCILLATION_FIRE_LIMIT) oscillation = true;
  return { ok: true, reason: null, minutes, fires, toggles, oscillation };
}
