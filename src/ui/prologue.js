// src/ui/prologue.js — Scope M: "The Origin Will" prologue overlay.
// Browser-only controller for #prologue (markup in index.html, paint in styles/prologue.css).
// Four narrative frames from src/originStory.js rendered through i18n. Body text reveals
// progressively (typewriter); a click / Space / Enter completes the current reveal first and
// then advances the frame, Esc skips the whole sequence, and reduce motion (in-game setting or
// OS preference) reveals every frame instantly. main.js pauses time while isOpen() is true.

import { t } from '../i18n.js';
import { PROLOGUE_FRAMES } from '../originStory.js';

/** Total body reveal time per frame under normal motion (ms). */
export const PROLOGUE_REVEAL_MS = 1150;

function osReduceMotion() {
  try {
    return !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

export function createPrologue(root) {
  root = root || (typeof document !== 'undefined' ? document.getElementById('prologue') : null);
  let isOpen = false;
  let frameIdx = 0;
  let fullText = '';
  let revealed = 0;
  let revealTimer = 0;
  let keyHandler = null;
  let lastFocus = null;
  let opts = {};
  let frameDone = true;

  const slot = (name) => (root ? root.querySelector(`[data-b="${name}"]`) : null);

  function reduced() {
    if (opts && opts.reduceMotion) return true;
    if (typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset.reduceMotion === 'on') return true;
    return osReduceMotion();
  }

  function stopReveal() {
    if (revealTimer) clearInterval(revealTimer);
    revealTimer = 0;
  }

  function paintBody() {
    const body = slot('prologueBody');
    if (body) body.textContent = fullText.slice(0, revealed);
    if (root) root.dataset.revealed = frameDone ? '1' : '0';
  }

  function paintProgress() {
    const bar = slot('prologueBar');
    if (bar) {
      const frac = frameDone ? 1 : fullText.length ? revealed / fullText.length : 0;
      const total = PROLOGUE_FRAMES.length || 1;
      bar.style.width = `${Math.max(0, Math.min(100, Math.round(((frameIdx + frac) / total) * 100)))}%`;
    }
  }

  function finishReveal() {
    stopReveal();
    revealed = fullText.length;
    frameDone = true;
    paintBody();
    paintProgress();
  }

  function startReveal() {
    stopReveal();
    if (reduced() || !fullText.length) {
      finishReveal();
      return;
    }
    const total = PROLOGUE_REVEAL_MS;
    // Reveal in small chunks so long Thai/EN bodies always finish in ~1.15 s.
    const perTick = Math.max(1, Math.ceil((fullText.length * 16) / total));
    revealed = 0;
    frameDone = false;
    paintBody();
    paintProgress();
    revealTimer = setInterval(() => {
      revealed = Math.min(fullText.length, revealed + perTick);
      if (revealed >= fullText.length) {
        finishReveal();
      } else {
        paintBody();
        paintProgress();
      }
    }, 16);
  }

  function paintFrame() {
    const frame = PROLOGUE_FRAMES[frameIdx] || PROLOGUE_FRAMES[0];
    if (!frame) return;
    const n = PROLOGUE_FRAMES.length;
    fullText = t(frame.bodyKey);
    if (root) {
      root.dataset.frame = String(frameIdx);
      root.setAttribute('aria-label', t('prologue.aria'));
    }
    const kicker = slot('prologueKicker');
    if (kicker) kicker.textContent = t('prologue.kicker');
    const step = slot('prologueStep');
    if (step) step.textContent = t('prologue.step', { i: frameIdx + 1, n });
    const tag = slot('prologueTag');
    if (tag) tag.textContent = t(frame.tagKey);
    const title = slot('prologueTitle');
    if (title) title.textContent = t(frame.titleKey);
    const hint = slot('prologueHint');
    if (hint) hint.textContent = t('prologue.skipHint');
    const skip = slot('prologueSkip');
    if (skip) {
      skip.textContent = t('prologue.skip');
      skip.setAttribute('aria-label', t('prologue.skip'));
    }
    const next = slot('prologueNext');
    if (next) {
      const last = frameIdx >= n - 1;
      next.textContent = last ? t('prologue.begin') : t('prologue.next');
      next.setAttribute('aria-label', last ? t('prologue.begin') : t('prologue.next'));
    }
    startReveal();
  }

  function focusFrame() {
    const frame = slot('prologuePanel');
    if (!frame || typeof frame.focus !== 'function') return;
    try {
      frame.focus({ preventScroll: true });
    } catch {
      frame.focus();
    }
  }

  function bindKeys() {
    keyHandler = (e) => {
      if (!isOpen || e.key !== 'Tab') return;
      const panel = slot('prologuePanel');
      if (!panel) return;
      const items = [...panel.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')].filter(
        (el) => !el.disabled && el.getBoundingClientRect().width > 0
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', keyHandler, true);
  }

  /** Clicking anywhere that is not an action button advances (same as Space / Enter). */
  function onRootClick(e) {
    if (!isOpen) return;
    const actionEl = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (actionEl) return; // delegated handlers in main.js call advance()/skipAll()
    advance();
  }

  function open(options = {}) {
    if (!root || isOpen) return false;
    opts = options || {};
    lastFocus = typeof document !== 'undefined' ? document.activeElement : null;
    isOpen = true;
    frameIdx = 0;
    root.classList.remove('hidden');
    root.classList.add('is-on');
    root.setAttribute('aria-hidden', 'false');
    bindKeys();
    root.addEventListener('click', onRootClick);
    paintFrame();
    focusFrame();
    return true;
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    stopReveal();
    if (keyHandler) document.removeEventListener('keydown', keyHandler, true);
    keyHandler = null;
    root.removeEventListener('click', onRootClick);
    root.classList.add('hidden');
    root.classList.remove('is-on');
    root.setAttribute('aria-hidden', 'true');
    root.dataset.revealed = '1';
    const f = lastFocus;
    lastFocus = null;
    try {
      if (f && f.isConnected && typeof f.focus === 'function') f.focus({ preventScroll: true });
    } catch {
      /* restore focus unsupported */
    }
  }

  /** Reveal the rest of the current frame's body text. Returns true when it actually revealed. */
  function completeLine() {
    if (!isOpen || frameDone) return false;
    finishReveal();
    return true;
  }

  /** Click / Space / Enter: complete the current reveal first, then advance (or finish on the last frame). */
  function advance() {
    if (!isOpen) return 'closed';
    if (completeLine()) return 'revealed';
    if (frameIdx < PROLOGUE_FRAMES.length - 1) {
      frameIdx += 1;
      paintFrame();
      return 'next';
    }
    finish(false);
    return 'done';
  }

  /** Esc / skip button: leave the whole prologue immediately. */
  function skipAll() {
    if (!isOpen) return false;
    finish(true);
    return true;
  }

  function finish(skipped) {
    const info = { skipped: !!skipped, frame: frameIdx, total: PROLOGUE_FRAMES.length };
    const onDone = opts && typeof opts.onDone === 'function' ? opts.onDone : null;
    close();
    if (onDone) {
      try {
        onDone(info);
      } catch {
        /* callback errors must not trap the overlay */
      }
    }
  }

  function state() {
    return {
      open: isOpen,
      frame: frameIdx,
      total: PROLOGUE_FRAMES.length,
      revealed: frameDone,
      chars: revealed,
      len: fullText.length,
    };
  }

  return {
    open,
    close,
    advance,
    skipAll,
    completeLine,
    isOpen: () => isOpen,
    state,
  };
}
