// src/ui/title.js — Sprint S13 title screen controller (browser-only UI).
// The overlay markup lives in index.html (#title with an SVG compound silhouette);
// this module fills the localized labels, opens/closes the gate and syncs the
// settings row (language / audio / reduce motion) with the live game state.
// The simulation pauses while the gate is open (main.js checks titleVisible()).

import { t } from '../i18n.js';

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
  node.setAttribute('aria-label', t('title.kicker'));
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
