// src/tutorial.js — Sprint S13b "Basic Tutorial": short, action-driven onboarding.
// Pure + Node-safe. The tutorial starts when a run begins (NOT on the difficulty
// picker), pauses game time while active, and reveals the OS one part at a time:
// locked rail tabs stay veiled until their step unlocks them. Real actions complete
// steps automatically (opening ENERGY, toggling the LIGHTS relay, opening FARM);
// the player may skip a step or end the whole tutorial at any time.

export const TUTORIAL_MODES = ['basic', 'off'];
export const DEFAULT_TUTORIAL_MODE = 'basic';
export const TUTORIAL_TABS = Object.freeze(['command', 'energy', 'farm', 'warroom', 'ai', 'life']);
export const TUTORIAL_TARGETS = Object.freeze({
  survive: '.cmd-kpis',
  energyTab: '[data-action="set-tab"][data-tab="energy"]',
  relay: '#stage .tab[data-tab="energy"] [data-action="toggle-relay"][data-key="LIGHTS"]',
  farmTab: '[data-action="set-tab"][data-tab="farm"]',
});

// Step kinds: 'read' (player presses GOT IT) | 'tab' (active tab matches) |
// 'energy' (two-phase: open ENERGY, then toggle a relay — spotlight follows both).
// `unlock` lists the rail tabs accessible while the step is active.
export const TUTORIAL_STEPS = Object.freeze({
  basic: Object.freeze([
    Object.freeze({ id: 'survive', kind: 'read', tab: 'command', unlock: Object.freeze(['command']) }),
    Object.freeze({ id: 'energy', kind: 'energy', tab: 'energy', unlock: Object.freeze(['command', 'energy']) }),
    Object.freeze({ id: 'farm', kind: 'tab', tab: 'farm', unlock: Object.freeze(['command', 'energy', 'farm']) }),
    Object.freeze({ id: 'goal', kind: 'read', tab: null, unlock: TUTORIAL_TABS }),
  ]),
  off: Object.freeze([]),
});

/** Legacy S13b modes (full/quick) collapse to the single basic track. */
export function normalizeTutorialMode(mode) {
  if (mode === 'off') return 'off';
  if (mode === 'basic' || mode === 'full' || mode === 'quick') return 'basic';
  return 'off';
}

/** Steps for a mode (basic = 4, off = none). */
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

/** Start (or reset) the basic tutorial on a run state. `off` marks it done immediately. */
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

/** True while game time must be paused for the tutorial. */
export function tutorialActive(state) {
  return !!(state && state.tutorial && state.tutorial.active);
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
  const toggled = ((state.stats && state.stats.relayToggles) || 0) > ((state.tutorial && state.tutorial.baseRelayToggles) || 0);
  switch (step.kind) {
    case 'tab':
      return activeTab === step.tab;
    case 'energy':
      return activeTab === 'energy' && toggled;
    default:
      return false;
  }
}

/** Rail tabs the player may open at the current tutorial step (all when inactive). */
export function tutorialAllowedTabs(state) {
  const step = currentTutorialStep(state);
  if (!step) return TUTORIAL_TABS;
  return step.unlock || TUTORIAL_TABS;
}

/** True when a rail tab is still veiled/locked behind a later tutorial step. */
export function isTutorialTabLocked(state, tabId) {
  if (!tutorialActive(state)) return false;
  return !tutorialAllowedTabs(state).includes(tabId);
}

/** Spotlight target selector for the current step + live tab (null = centered final card). */
export function tutorialTargetSelector(state, activeTab) {
  const step = currentTutorialStep(state);
  if (!step) return null;
  if (step.id === 'survive') return TUTORIAL_TARGETS.survive;
  if (step.id === 'energy') return activeTab === 'energy' ? TUTORIAL_TARGETS.relay : TUTORIAL_TARGETS.energyTab;
  if (step.id === 'farm') return TUTORIAL_TARGETS.farmTab;
  return null;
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
