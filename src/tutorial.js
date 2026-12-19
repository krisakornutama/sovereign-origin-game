// src/tutorial.js — Sprint S13b "Tutorial & Difficulty": player-chosen guided onboarding.
// Pure + Node-safe. The tutorial is stored on the run state (`state.tutorial`) and is
// fully driven by real actions: switching tabs, toggling a relay and opening the rule
// editor complete steps automatically; the player may skip any step or end the tutorial
// at any time. Read-only steps wait for the player to press "got it".

export const TUTORIAL_MODES = ['full', 'quick', 'off'];
export const DEFAULT_TUTORIAL_MODE = 'full';

// Step kinds: 'read' (no auto-complete) | 'tab' (ui tab matches) | 'relay' (a relay was
// toggled since the tutorial started) | 'ruleEditor' (settings.ruleEditorOpen is true).
// `target` is a CSS selector used only by the browser UI to draw the focus ring.
export const TUTORIAL_STEPS = Object.freeze({
  full: Object.freeze([
    Object.freeze({ id: 'overview', kind: 'read', tab: null, target: null }),
    Object.freeze({ id: 'energy', kind: 'tab', tab: 'energy', target: '[data-action="set-tab"][data-tab="energy"]' }),
    Object.freeze({ id: 'relay', kind: 'relay', tab: 'energy', target: '[data-action="toggle-relay"][data-key="LIGHTS"]' }),
    Object.freeze({ id: 'rules', kind: 'ruleEditor', tab: 'energy', target: '[data-action="toggle-rule-editor"]' }),
    Object.freeze({ id: 'farm', kind: 'tab', tab: 'farm', target: '[data-action="set-tab"][data-tab="farm"]' }),
    Object.freeze({ id: 'warroom', kind: 'tab', tab: 'warroom', target: '[data-action="set-tab"][data-tab="warroom"]' }),
    Object.freeze({ id: 'life', kind: 'tab', tab: 'life', target: '[data-action="set-tab"][data-tab="life"]' }),
    Object.freeze({ id: 'goal', kind: 'read', tab: null, target: null }),
  ]),
  quick: Object.freeze([
    Object.freeze({ id: 'energy', kind: 'tab', tab: 'energy', target: '[data-action="set-tab"][data-tab="energy"]' }),
    Object.freeze({ id: 'relay', kind: 'relay', tab: 'energy', target: '[data-action="toggle-relay"][data-key="LIGHTS"]' }),
    Object.freeze({ id: 'goal', kind: 'read', tab: null, target: null }),
  ]),
  off: Object.freeze([]),
});

export function normalizeTutorialMode(mode) {
  return TUTORIAL_MODES.includes(mode) ? mode : 'off';
}

/** Steps for a mode (full = 8, quick = 3, off = none). */
export function tutorialStepsFor(mode) {
  return TUTORIAL_STEPS[normalizeTutorialMode(mode)];
}

/** Inactive tutorial (used by headless sims, tests and legacy saves). */
export function defaultTutorial() {
  return { active: false, mode: 'off', step: 0, done: true, baseRelayToggles: 0 };
}

/** Defensive fill for stored saves: unknown/missing tutorial → finished (no replay). */
export function hydrateTutorial(raw) {
  if (!raw || typeof raw !== 'object') return defaultTutorial();
  const mode = normalizeTutorialMode(raw.mode);
  const total = tutorialStepsFor(mode).length;
  let step = Number.isFinite(raw.step) ? Math.floor(raw.step) : 0;
  if (step < 0) step = 0;
  if (step > total) step = total;
  const active = raw.active === true && total > 0 && step < total;
  return {
    active,
    mode,
    step,
    done: raw.done === true || !active,
    baseRelayToggles: Number.isFinite(raw.baseRelayToggles) ? raw.baseRelayToggles : 0,
  };
}

/** Start (or reset) the tutorial on a run state. `off` marks it done immediately. */
export function startTutorial(state, mode) {
  const m = normalizeTutorialMode(mode);
  const total = tutorialStepsFor(m).length;
  state.tutorial = {
    active: total > 0,
    mode: m,
    step: 0,
    done: total === 0,
    baseRelayToggles: state.stats && Number.isFinite(state.stats.relayToggles) ? state.stats.relayToggles : 0,
  };
  return state.tutorial;
}

/** Steps list of the state's current tutorial mode. */
export function tutorialSteps(state) {
  return tutorialStepsFor(state && state.tutorial ? state.tutorial.mode : 'off');
}

/** Current step object, or null when the tutorial is inactive/finished. */
export function currentTutorialStep(state) {
  const tut = state && state.tutorial;
  if (!tut || !tut.active) return null;
  const steps = tutorialSteps(state);
  return steps[tut.step] || null;
}

/** True when a step's real in-game action has happened (read steps never auto-complete). */
export function tutorialStepDone(step, state, activeTab) {
  if (!step || !state) return false;
  switch (step.kind) {
    case 'tab':
      return activeTab === step.tab;
    case 'relay':
      return ((state.stats && state.stats.relayToggles) || 0) > ((state.tutorial && state.tutorial.baseRelayToggles) || 0);
    case 'ruleEditor':
      return !!(state.settings && state.settings.ruleEditorOpen);
    default:
      return false;
  }
}

/** Advance to the next step; finishing sets done + hides the tutorial. */
export function advanceTutorial(state) {
  const tut = state && state.tutorial;
  if (!tut || !tut.active) return { finished: false, step: null };
  const steps = tutorialSteps(state);
  tut.step += 1;
  if (tut.step >= steps.length) {
    tut.step = steps.length;
    tut.active = false;
    tut.done = true;
    return { finished: true, step: null };
  }
  return { finished: false, step: steps[tut.step] || null };
}

/** End the tutorial early (player choice). */
export function endTutorial(state) {
  const tut = state && state.tutorial;
  if (!tut) return null;
  tut.active = false;
  tut.done = true;
  return tut;
}

/** Progress descriptor for the panel header. */
export function tutorialProgress(state) {
  const tut = state && state.tutorial;
  const steps = tutorialSteps(state);
  const total = steps.length;
  const index = tut ? Math.min(Math.max(tut.step || 0, 0), total) : 0;
  return { index, total, current: total ? Math.min(index + 1, total) : 0, active: !!(tut && tut.active) };
}
