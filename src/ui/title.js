// src/ui/title.js — Sprint S13 title screen controller (browser-only UI).
// The overlay markup lives in index.html (#title with an SVG compound silhouette);
// this module fills the localized labels, opens/closes the gate and syncs the
// settings row (language / audio / reduce motion) with the live game state.
// The simulation pauses while the gate is open (main.js checks titleVisible()).

import { t } from '../i18n.js';
import { DIFFICULTY_IDS } from '../difficulty.js';
import { TUTORIAL_MODES } from '../tutorial.js';

function el() {
  return typeof document === 'undefined' ? null : document.getElementById('title');
}

/** True while the gate was opened for a brand-new run (nothing to confirm when starting). */
let gateFresh = false;

export function titleVisible() {
  const node = el();
  return !!node && !node.classList.contains('hidden');
}

export function titleGateFresh() {
  return gateFresh;
}

/** Fill every localized label in the overlay (also re-run after a language switch). */
export function renderTitle() {
  const node = el();
  if (!node) return;
  const set = (key, text) => {
    const target = node.querySelector(`[data-b="${key}"]`);
    if (target) target.textContent = text;
  };
  set('titleKicker', t('title.kicker'));
  set('titleSub', t('title.sub'));
  set('titleNew', t('title.btn.new'));
  set('titleContinue', t('title.btn.continue'));
  set('titleSettings', t('title.btn.settings'));
  set('titleSetLang', t('title.settings.lang'));
  set('titleSetAudio', t('title.settings.audio'));
  set('titleSetMotion', t('title.settings.motion'));
  set('titleHint', t('title.hint'));
  set('titleEsc', t('title.esc'));
  // Sprint S14: new-run setup (difficulty + tutorial) labels.
  set('setupDiffLabel', t('title.setup.diff'));
  set('setupTutLabel', t('title.setup.tutorial'));
  set('setupStart', t('title.setup.start'));
  set('setupBack', t('title.setup.back'));
  for (const id of DIFFICULTY_IDS) {
    set(`diffName-${id}`, t(`diff.${id}.name`));
    set(`diffDesc-${id}`, t(`diff.${id}.desc`));
  }
  for (const mode of TUTORIAL_MODES) {
    set(`tutName-${mode}`, t(`tut.mode.${mode}.name`));
    set(`tutDesc-${mode}`, t(`tut.mode.${mode}.desc`));
  }
  node.setAttribute('aria-label', t('title.kicker'));
}

/** Show the S14 new-run setup panel (difficulty + tutorial) in place of the action row. */
export function showTitleSetup() {
  const node = el();
  if (!node) return false;
  const setup = node.querySelector('[data-b="titleSetup"]');
  const actionsRow = node.querySelector('.title-actions');
  const panel = node.querySelector('[data-b="titlePanel"]');
  if (setup) setup.classList.remove('hidden');
  if (actionsRow) actionsRow.classList.add('hidden');
  if (panel) panel.classList.add('hidden');
  return true;
}

/** Return from the setup panel to the NEW GAME / CONTINUE / SETTINGS row. */
export function hideTitleSetup() {
  const node = el();
  if (!node) return;
  const setup = node.querySelector('[data-b="titleSetup"]');
  const actionsRow = node.querySelector('.title-actions');
  if (setup) setup.classList.add('hidden');
  if (actionsRow) actionsRow.classList.remove('hidden');
}

export function titleSetupVisible() {
  const node = el();
  const setup = node && node.querySelector('[data-b="titleSetup"]');
  return !!setup && !setup.classList.contains('hidden');
}

/** Paint the selected difficulty / tutorial buttons on the setup panel. */
export function renderTitleSetup({ difficulty = 'normal', tutorial = 'full' } = {}) {
  const node = el();
  if (!node) return;
  node.dataset.difficulty = difficulty;
  node.dataset.tutorial = tutorial;
  for (const btn of node.querySelectorAll('[data-action="pick-difficulty"]')) {
    const on = btn.dataset.difficulty === difficulty;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  for (const btn of node.querySelectorAll('[data-action="pick-tutorial"]')) {
    const on = btn.dataset.tutorial === tutorial;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

/** Sync the settings row + continue button with the live state (called from refresh). */
export function syncTitle(state) {
  const node = el();
  if (!node || !state || !titleVisible()) return;
  const lang = state.settings.lang || 'th';
  for (const btn of node.querySelectorAll('[data-action="set-lang"]')) {
    btn.classList.toggle('is-active', btn.dataset.lang === lang);
  }
  const mute = node.querySelector('[data-b="titleMute"]');
  if (mute) mute.textContent = state.settings.muted ? t('top.unmute') : t('top.mute');
  const motion = node.querySelector('[data-b="titleMotion"]');
  if (motion) motion.textContent = state.settings.reduceMotion ? t('life.settings.motionOn') : t('life.settings.motionOff');
}

/**
 * Open the title gate. `freshRun` disables CONTINUE (nothing to continue yet);
 * the settings panel always starts closed.
 */
export function showTitle({ freshRun = false } = {}) {
  const node = el();
  if (!node) return;
  gateFresh = !!freshRun;
  renderTitle();
  const cont = node.querySelector('[data-action="title-continue"]');
  if (cont) cont.disabled = !!freshRun;
  const panel = node.querySelector('[data-b="titlePanel"]');
  if (panel) panel.classList.add('hidden');
  hideTitleSetup();
  node.classList.remove('hidden');
  node.setAttribute('aria-hidden', 'false');
  node.classList.add('is-on');
  const primary = node.querySelector('[data-action="title-start"]');
  if (primary && typeof primary.focus === 'function') {
    try {
      primary.focus({ preventScroll: true });
    } catch {
      primary.focus();
    }
  }
}

export function hideTitle() {
  const node = el();
  if (!node) return;
  node.classList.add('hidden');
  node.classList.remove('is-on');
  node.setAttribute('aria-hidden', 'true');
}

/** Toggle the inline settings panel (view-only; kept out of the modal stack). */
export function toggleTitleSettings() {
  const node = el();
  if (!node) return false;
  const panel = node.querySelector('[data-b="titlePanel"]');
  if (!panel) return false;
  panel.classList.toggle('hidden');
  return !panel.classList.contains('hidden');
}
