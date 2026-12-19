// src/ui/bootIntro.js — Sprint S13 cinematic boot sequence (browser-only UI).
// Reveals the system-check log lines across ~1.7 s while the real boot work
// (seed load, hydrate, buildUI) has already finished; clicking or pressing any
// key skips straight to "all on", and reduce motion (OS or in-game) resolves
// the whole sequence instantly. The total wait is hard-capped so the boot
// overlay can never hang QA or the player.

import { t } from '../i18n.js';

/** Total cinematic duration (ms). The plan caps the boot at < 2.5 s including load. */
export const BOOT_INTRO_MS = 1650;

/** Localized system-check lines shown under the boot title. */
export function bootIntroSteps() {
  return [
    { key: 'seed', label: t('boot.log.seed') },
    { key: 'grid', label: t('boot.log.grid') },
    { key: 'cold', label: t('boot.log.cold') },
    { key: 'ai', label: t('boot.log.ai') },
    { key: 'link', label: t('boot.log.link') },
  ];
}

/**
 * Pure scheduling helper: reveal times (ms from sequence start) for `count`
 * steps across `totalMs`. First line appears after `leadIn`, the last one
 * `tail` before the end so the bar can complete. Monotonic, within [0, totalMs].
 */
export function planBootSteps(count, totalMs, leadIn = 140, tail = 160) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const total = Math.max(0, Math.floor(Number(totalMs) || 0));
  if (n === 0) return [];
  if (n === 1) return [Math.min(leadIn, total)];
  const span = Math.max(0, total - leadIn - tail);
  return Array.from({ length: n }, (_, i) => Math.min(total, Math.round(leadIn + (span * i) / (n - 1))));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** OS-level reduce-motion preference (mirrors motion.js). */
function osReduceMotion() {
  try {
    return !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

/** One-shot skip listeners (any pointerdown / keydown). Returns { skipped, dispose }. */
export function armBootSkip() {
  let skipped = false;
  const mark = () => {
    skipped = true;
  };
  window.addEventListener('pointerdown', mark, { capture: true });
  window.addEventListener('keydown', mark, { capture: true });
  return {
    skipped: () => skipped,
    dispose() {
      window.removeEventListener('pointerdown', mark, { capture: true });
      window.removeEventListener('keydown', mark, { capture: true });
    },
  };
}

/**
 * Play the cinematic boot sequence inside #boot. Resolves when the minimum
 * duration elapsed or the player skipped — never longer than totalMs + tail
 * safety, and instantly under reduce motion.
 */
export async function playBootIntro({
  bootEl,
  steps,
  totalMs = BOOT_INTRO_MS,
  reduceMotion = false,
  audio = null,
} = {}) {
  if (!bootEl || typeof document === 'undefined') return;
  const log = bootEl.querySelector('.boot-log');
  const fill = bootEl.querySelector('.boot-bar i');
  const skipEl = bootEl.querySelector('.boot-skip');
  const items = [];
  if (log) {
    log.innerHTML = '';
    for (const step of steps && steps.length ? steps : bootIntroSteps()) {
      const li = document.createElement('li');
      const dot = document.createElement('i');
      const span = document.createElement('span');
      span.textContent = step.label;
      li.append(dot, span);
      log.appendChild(li);
      items.push(li);
    }
  }
  if (skipEl) skipEl.textContent = t('boot.skip');
  bootEl.classList.add('is-live');

  const finish = () => {
    for (const li of items) li.classList.add('is-on');
    if (fill) fill.style.width = '100%';
    bootEl.classList.add('is-done');
  };

  // Reduce motion (in-game setting or OS preference): no sequence, no wait.
  if (reduceMotion || osReduceMotion() || !items.length) {
    finish();
    return;
  }

  const skip = armBootSkip();
  if (audio) audio.play('boot');
  try {
    const times = planBootSteps(items.length, totalMs);
    const end = totalMs + 140; // hard cap: the boot overlay can never hang
    const t0 = Date.now();
    let i = 0;
    while (i < items.length) {
      if (skip.skipped()) break;
      const elapsed = Date.now() - t0;
      if (elapsed >= times[i]) {
        items[i].classList.add('is-on');
        if (fill) fill.style.width = `${Math.round(((i + 1) / items.length) * 100)}%`;
        i += 1;
        continue;
      }
      await sleep(Math.min(60, times[i] - elapsed));
    }
    while (Date.now() - t0 < end && !skip.skipped()) await sleep(40);
  } finally {
    skip.dispose();
    finish();
  }
}
