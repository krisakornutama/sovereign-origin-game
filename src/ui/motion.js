// src/ui/motion.js — Sprint S9 motion primitives ("Holographic OS").
// Small, dependency-free helpers that animate numbers/charts toward REAL state values and
// switch themselves off when the player asked for reduced motion (OS preference or the
// in-game REDUCE MOTION setting → html[data-reduce-motion="on"]).
// Nothing here reads or changes game state.

/** Standard durations (keep in sync with styles/tokens.css --m-*). */
export const MOTION_MS = Object.freeze({ fast: 120, base: 220, slow: 420 });

/** True when animations must be skipped: OS prefers-reduced-motion or in-game setting. */
export function reducedMotion() {
  if (typeof document === 'undefined') return true;
  const root = document.documentElement;
  if (root && root.dataset && root.dataset.reduceMotion === 'on') return true;
  try {
    return !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

/** Cubic ease-out (fast start, soft landing) in [0, 1]. */
export function easeOutCubic(t) {
  const p = Math.max(0, Math.min(1, Number(t) || 0));
  return 1 - Math.pow(1 - p, 3);
}

/** Tween a value between two numbers (pure; used by tests/QA). */
export function tweenValue(from, to, progress) {
  return from + (to - from) * easeOutCubic(progress);
}

const TW = new WeakMap();

/**
 * Animate an element's text from its previous displayed value to `value` (real state data).
 * - First call (no previous value): shows the value immediately (no fake count-up from 0).
 * - Later changes: tween over `duration` ms (default MOTION_MS.slow); calling again with the
 *   same target is a no-op, a new target restarts the tween from the current live value.
 * - reducedMotion(): snaps to the final value immediately.
 * The final displayed string is always `format(value)`; `data-motion-target` mirrors the
 * numeric target so QA can compare the UI against real state.
 */
export function animateNumber(el, value, format, opts = {}) {
  if (!el) return;
  const target = Number.isFinite(value) ? value : 0;
  const fmt = typeof format === 'function' ? format : (v) => String(Math.round(v));
  el.dataset.motionTarget = String(Math.round(target * 1000) / 1000);
  const prev = TW.get(el);
  if (prev && prev.target === target) return;
  const had = el.dataset.motionValue !== undefined && el.dataset.motionValue !== '';
  const from = prev ? prev.current : had ? Number(el.dataset.motionValue) : target;
  if (prev) cancelAnimationFrame(prev.raf);
  const dur = opts.duration === undefined ? MOTION_MS.slow : opts.duration;
  const snap = () => {
    el.textContent = fmt(target);
    el.dataset.motionValue = String(target);
    el.dataset.motionState = 'idle';
    TW.delete(el);
  };
  if (reducedMotion() || dur <= 0 || !Number.isFinite(from) || Math.abs(from - target) < 1e-9) {
    snap();
    return;
  }
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const st = { target, current: from, raf: 0 };
  el.dataset.motionState = 'running';
  const tick = (now) => {
    const p = Math.min(1, (now - start) / dur);
    st.current = p >= 1 ? target : tweenValue(from, target, p);
    el.textContent = fmt(st.current);
    el.dataset.motionValue = String(st.current);
    if (p < 1) {
      st.raf = requestAnimationFrame(tick);
    } else {
      el.dataset.motionState = 'idle';
      TW.delete(el);
    }
  };
  TW.set(el, st);
  st.raf = requestAnimationFrame(tick);
}
