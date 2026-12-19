// src/ui/tutorial.js — Sprint S13b basic tutorial: spotlight overlay controller (browser-only).
// The markup lives in index.html (#tutorial). This module fills the localized copy,
// positions the spotlight cutout over the real target (re-measured every frame while the
// panel is open) and places the floating card next to it without covering the target.
// No game rule lives here; src/tutorial.js owns the pure model.

import { t } from '../i18n.js';
import { currentTutorialStep, tutorialProgress, tutorialTargetSelector } from '../tutorial.js';

function el() {
  return typeof document === 'undefined' ? null : document.getElementById('tutorial');
}

function spotEl() {
  const node = el();
  return node ? node.querySelector('[data-b="tutSpot"]') : null;
}

function cardEl() {
  const node = el();
  return node ? node.querySelector('[data-b="tutCard"]') : null;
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
  node.classList.remove('is-center');
  node.setAttribute('aria-hidden', 'true');
  node.dataset.tutStep = '';
  node.dataset.tutId = '';
  node.dataset.tutMode = '';
  node.dataset.tutTarget = '';
  document.body.classList.remove('is-tut-active');
}

function visibleMatch(selector) {
  try {
    for (const node of document.querySelectorAll(selector)) {
      const r = node.getBoundingClientRect();
      if (r.width > 1 && r.height > 1 && r.bottom > 0 && r.right > 0) return node;
    }
  } catch {
    /* selector not available in this view */
  }
  return null;
}

function findTarget(state, activeTab) {
  const selector = tutorialTargetSelector(state, activeTab);
  if (!selector) return { selector: null, target: null };
  return { selector, target: visibleMatch(selector) };
}

/**
 * Measure the target and place the spotlight cutout + floating card. Called on every
 * render and once per animation frame from main.js while the tutorial is active so the
 * cutout tracks layout changes (tab switch, window resize, chart/layout updates).
 */
export function positionTutorial(state, activeTab) {
  const node = el();
  if (!node || node.classList.contains('hidden')) return;
  const spot = spotEl();
  const card = cardEl();
  if (!spot || !card) return;
  const { selector, target } = findTarget(state, activeTab);
  node.dataset.tutTarget = selector || '';
  if (!target) {
    // Final step (or missing target): no cutout, full veil + centered card.
    node.classList.add('is-center');
    spot.style.opacity = '0';
    spot.dataset.active = '0';
    card.style.left = '';
    card.style.top = '';
    return;
  }
  node.classList.remove('is-center');
  const r = target.getBoundingClientRect();
  const pad = 7;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const x = Math.max(2, r.left - pad);
  const y = Math.max(2, r.top - pad);
  const w = Math.min(vw - 4, Math.max(8, r.width + pad * 2));
  const h = Math.min(vh - 4, Math.max(8, r.height + pad * 2));
  spot.style.opacity = '1';
  spot.style.left = `${Math.round(x)}px`;
  spot.style.top = `${Math.round(y)}px`;
  spot.style.width = `${Math.round(w)}px`;
  spot.style.height = `${Math.round(h)}px`;
  spot.dataset.active = '1';
  node.dataset.tutTargetRect = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;

  // Card placement: prefer right of target, then left, then below/above (clamped to viewport).
  // Skip any candidate that would sit under the live toast stack (top-right).
  const gap = 16;
  const margin = 12;
  const cw = card.offsetWidth || 340;
  const ch = card.offsetHeight || 190;
  const toast = document.getElementById('toast-root');
  const toastRect = toast && toast.children.length ? toast.getBoundingClientRect() : null;
  const hitsToast = (x, y) =>
    !!toastRect && toastRect.height > 0 && x < toastRect.right && x + cw > toastRect.left && y < toastRect.bottom && y + ch > toastRect.top;
  const clampX = (x) => Math.max(margin, Math.min(vw - cw - margin, x));
  const clampY = (y) => Math.max(margin, Math.min(vh - ch - margin, y));
  const candidates = [
    { x: r.right + gap, y: r.top + r.height / 2 - ch / 2, fits: r.right + gap + cw <= vw - margin },
    { x: r.left - gap - cw, y: r.top + r.height / 2 - ch / 2, fits: r.left - gap - cw >= margin },
    { x: r.left + r.width / 2 - cw / 2, y: r.bottom + gap, fits: r.bottom + gap + ch <= vh - margin },
    { x: r.left + r.width / 2 - cw / 2, y: r.top - gap - ch, fits: r.top - gap - ch >= margin },
  ].map((c) => ({ x: clampX(c.x), y: clampY(c.y), fits: c.fits }));
  const pick = candidates.find((c) => c.fits && !hitsToast(c.x, c.y)) || candidates.find((c) => c.fits) || candidates[0];
  card.style.left = `${Math.round(pick.x)}px`;
  card.style.top = `${Math.round(pick.y)}px`;
}

/** Paint the current tutorial step from the live state. */
export function renderTutorial(state, activeTab = 'command') {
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
  set('tutEnd', t('tutorial.endAll'));
  set('tutPaused', t('tutorial.timePaused'));
  const dots = node.querySelector('[data-b="tutDots"]');
  if (dots) {
    dots.innerHTML = Array.from({ length: prog.total }, (_, i) => `<i class="${i < prog.index ? 'is-done' : i === prog.index ? 'is-on' : ''}"></i>`).join('');
  }
  const stepKey = `${tut.mode}:${step.id}:${prog.index}`;
  const changed = node.dataset.tutStep !== String(prog.index) || node.dataset.tutId !== step.id;
  node.dataset.tutStep = String(prog.index);
  node.dataset.tutId = step.id;
  node.dataset.tutMode = tut.mode;
  node.dataset.tutKind = step.kind;
  node.dataset.tutTotal = String(prog.total);
  node.dataset.tutKey = stepKey;
  node.classList.remove('hidden');
  node.setAttribute('aria-hidden', 'false');
  document.body.classList.add('is-tut-active');
  clearFocus();
  const selector = tutorialTargetSelector(state, activeTab);
  if (selector) {
    const target = visibleMatch(selector);
    if (target) target.classList.add('is-tut-focus');
  }
  positionTutorial(state, activeTab);
  if (changed) {
    // Restart the entrance animation for the card + spotlight pulse on every step change.
    const card = cardEl();
    if (card) {
      card.classList.remove('is-enter');
      void card.offsetWidth;
      card.classList.add('is-enter');
    }
    node.classList.remove('is-enter');
    void node.offsetWidth;
    node.classList.add('is-enter');
  }
}
