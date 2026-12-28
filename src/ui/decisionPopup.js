// src/ui/decisionPopup.js — S22: single-layer DECISION MATRIX popup.
// Pops up automatically when a situation is waiting for the operator (crisis, home leak step,
// visitor at the gate, or an outpost side event) — see src/decisionMatrix.js for the resolver.
// Shows a painted Canvas 2D scene of the situation (src/ui/situationArt.js), the plain-language
// description, and the real available choices wired to the existing actions
// (crisis-choice / home-choice / outpost-choice / visitor-choice). "decide later" closes the
// popup and leaves the WAR-ROOM card available. Esc / backdrop close the same way.
// Game time is paused while open (main.js sets modalKind = 'decision' and the loop already
// stops when #modal-root has content). Hidden variants / intents are never revealed here.

import { t } from '../i18n.js';
import { fmtHM } from '../util.js';
import { icon, esc } from './dom.js';
import { drawSituation, ART_W, ART_H } from './situationArt.js';
import { decisionArtKey } from '../decisionMatrix.js';

const W = ART_W;
const H = ART_H;

function safeT(key, params) {
  if (!key) return '';
  const s = t(key, params);
  return s === key ? '' : s;
}

export function createDecisionPopup(modalRoot) {
  let isOpen = false;
  let rafId = 0;
  let keyHandler = null;
  let lastFocus = null;

  function isReduced(state) {
    if (state && state.settings && state.settings.reduceMotion) return true;
    return !!document.documentElement && document.documentElement.getAttribute('data-reduce-motion') === 'on';
  }

  function stopAnim() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function startDraw(state, dec) {
    stopAnim();
    const canvas = modalRoot.querySelector('.decision-canvas');
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const clock = Number.isFinite(state.clockMin) ? state.clockMin : 0;
    const labels = {
      caption: safeT(decisionArtKey(dec.situation)),
      feed: t('decision.canvas.feed'),
      clock: t('decision.canvas.clock', { day: Math.floor(clock / 1440) + 1, hm: fmtHM(clock) }),
    };
    const drawAt = (ms) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      drawSituation(ctx, dec.artKey, state, ms, labels);
    };
    drawAt(0);
    if (!isReduced(state)) {
      const t0 = performance.now();
      const tick = (now) => {
        drawAt(now - t0);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }
  }

  function render(state, dec) {
    if (!modalRoot || !state || !dec || !Array.isArray(dec.choices) || !dec.choices.length) return false;
    const title = t(dec.titleKey, dec.titleParams || {});
    const desc = t(dec.descKey, dec.descParams || {});
    // S63: optional "remembers you" line (visitor met / refused / trust).
    const memText = dec.memoryKey ? t(dec.memoryKey, dec.memoryParams || {}) : '';
    // S71: what the person says — picked from real weather, season and memory (read-only).
    const talkText = dec.talkKey ? t(dec.talkKey, dec.talkParams || {}) : '';
    const td = dec.talkData || {};
    const choices = dec.choices.map((ch) => {
      const label = t(ch.labelKey);
      const sub = ch.subKey ? safeT(ch.subKey) : '';
      const disabled = ch.ok === false;
      const reason = disabled ? t(ch.reasonKey || 'home.busy') : '';
      const attrs = disabled
        ? `disabled aria-disabled="true" title="${esc(reason || label)}"`
        : `title="${esc(label)}"`;
      return `<button type="button" class="decision-choice${disabled ? ' is-disabled' : ''}" data-action="${esc(ch.action)}" data-id="${esc(ch.id)}" data-choice-id="${esc(ch.id)}" ${attrs}>
          <span class="decision-choice-head"><span class="decision-choice-ico">${icon(disabled ? 'lock' : ch.icon)}</span><span class="decision-choice-t">${esc(label)}</span></span>
          ${sub ? `<span class="decision-choice-s">${esc(sub)}</span>` : ''}
          ${disabled ? `<span class="decision-choice-s decision-choice-why">${esc(reason)}</span>` : ''}
        </button>`;
    }).join('');
    modalRoot.innerHTML = `
      <div class="modal-backdrop decision-backdrop is-${esc(dec.severity || 'info')}" data-action="modal-backdrop">
        <div class="modal decision-modal is-${esc(dec.severity || 'info')}" role="dialog" aria-modal="true" aria-labelledby="decisionTitle" tabindex="-1" data-decision-key="${esc(dec.key)}" data-decision-kind="${esc(dec.kind)}" data-decision-situation="${esc(dec.situation)}">
          <div class="decision-head">
            <div class="decision-head-main">
              <div class="decision-kicker"><span class="decision-kicker-dot"></span>${esc(t('decision.kicker'))}</div>
              <div class="decision-title" id="decisionTitle"><span class="decision-title-ico">${icon(dec.icon || 'warn')}</span><span>${esc(title)}</span></div>
            </div>
            <div class="decision-clock">${icon('clock')}<span>${esc(t('home.knock.timeLeft', { m: dec.rem }))}</span></div>
          </div>
          <div class="decision-canvas-wrap"><canvas class="decision-canvas" role="img" aria-label="${esc(safeT(decisionArtKey(dec.situation)) || title)}"></canvas></div>
          <div class="decision-desc">${esc(desc)}</div>
          ${memText ? `<div class="dm-memory decision-memory" data-b="decisionMemory"><b>${esc(t('memory.label'))}</b> ${esc(memText)}</div>` : ''}
          ${talkText ? `<div class="dm-talk decision-talk" data-b="decisionTalk" data-who="${esc(td.who || 'visitor')}" data-mem="${esc(td.memory || '')}" data-ctx="${esc(td.ctx || '')}" data-season="${esc(td.season || '')}" data-wx="${esc(td.weather || '')}"><b>${esc(t('talk.label'))}</b> ${esc(talkText)}</div>` : ''}
          <div class="decision-choices">${choices}</div>
          <div class="modal-actions decision-actions">
            <button type="button" class="btn btn-ghost" data-action="decision-later">${esc(t('decision.later'))}</button>
          </div>
        </div>
      </div>`;
    startDraw(state, dec);
    return true;
  }

  function bindKeys() {
    keyHandler = (e) => {
      if (!isOpen || e.key !== 'Tab') return; // Esc / backdrop closing stays with main.js
      const modal = modalRoot.querySelector('.decision-modal');
      if (!modal) return;
      const items = [...modal.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.getBoundingClientRect().width > 0);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !modal.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || active === modal)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', keyHandler, true);
  }

  function focusDialog() {
    const modal = modalRoot.querySelector('.decision-modal');
    try {
      if (modal) modal.focus({ preventScroll: true });
    } catch {
      /* focus options unsupported */
    }
  }

  function open(state, dec) {
    if (!modalRoot) return false;
    const firstOpen = !isOpen;
    if (firstOpen) lastFocus = document.activeElement;
    isOpen = true;
    if (!render(state, dec)) {
      isOpen = false;
      stopAnim();
      return false;
    }
    if (firstOpen) {
      bindKeys();
      document.body.classList.add('has-decision-modal');
    } else if (!keyHandler) {
      bindKeys();
      document.body.classList.add('has-decision-modal');
    }
    focusDialog();
    return true;
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    stopAnim();
    if (keyHandler) document.removeEventListener('keydown', keyHandler, true);
    keyHandler = null;
    if (modalRoot) modalRoot.innerHTML = '';
    document.body.classList.remove('has-decision-modal');
    const f = lastFocus;
    lastFocus = null;
    try {
      if (f && f.isConnected && typeof f.focus === 'function') f.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }

  return { open, close, isOpen: () => isOpen };
}
