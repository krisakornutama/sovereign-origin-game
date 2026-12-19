// src/ui/tutorial.js — Sprint S13b tutorial overlay controller (browser-only).
// The markup lives in index.html (#tutorial); this module fills localized labels from
// the real state (src/tutorial.js), shows/hides the panel and marks the target control
// with .is-tut-focus. No game rule lives here.

import { t } from '../i18n.js';
import { currentTutorialStep, tutorialProgress } from '../tutorial.js';

function el() {
  return typeof document === 'undefined' ? null : document.getElementById('tutorial');
}

export function tutorialPanelVisible() {
  const node = el();
  return !!node && !node.classList.contains('hidden');
}

function clearFocus() {
  if (typeof document === 'undefined') return;
  for (const prev of document.querySelectorAll('.is-tut-focus')) prev.classList.remove('is-tut-focus');
}

/** Hide the overlay (tutorial inactive/finished) and drop any focus ring. */
export function hideTutorialPanel() {
  const node = el();
  clearFocus();
  if (!node) return;
  node.classList.add('hidden');
  node.setAttribute('aria-hidden', 'true');
  node.dataset.tutStep = '';
  node.dataset.tutId = '';
  node.dataset.tutMode = '';
}

/** Paint the current tutorial step from the live state. */
export function renderTutorial(state) {
  const node = el();
  if (!node) return;
  const tut = state && state.tutorial;
  const step = currentTutorialStep(state);
  if (!tut || !tut.active || !step) {
    hideTutorialPanel();
    return;
  }
  const prog = tutorialProgress(state);
  const set = (key, text) => {
    const target = node.querySelector(`[data-b="${key}"]`);
    if (target) target.textContent = text;
  };
  set('tutKicker', t('tutorial.kicker'));
  set('tutProgress', t('tutorial.progress', { i: prog.current, n: prog.total }));
  set('tutTitle', t(`tutorial.step.${step.id}.title`));
  set('tutBody', t(`tutorial.step.${step.id}.body`));
  set('tutNext', step.kind === 'read' ? t('tutorial.nextRead') : t('tutorial.skipStep'));
  set('tutEnd', t('tutorial.end'));
  node.dataset.tutStep = String(prog.index);
  node.dataset.tutId = step.id;
  node.dataset.tutMode = tut.mode;
  node.dataset.tutKind = step.kind;
  node.dataset.tutTotal = String(prog.total);
  node.classList.remove('hidden');
  node.setAttribute('aria-hidden', 'false');
  clearFocus();
  if (step.target) {
    try {
      const target = document.querySelector(step.target);
      if (target) target.classList.add('is-tut-focus');
    } catch {
      /* selector not available in this view */
    }
  }
}
