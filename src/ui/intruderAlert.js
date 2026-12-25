// src/ui/intruderAlert.js — S26: single-layer CAM-01 INTRUDER ALERT popup.
// When the live CAM-01 feed sees an intruder (relay on, no blackout), this card pops up in the
// existing #modal-root layer while game time is paused (main.js sets modalKind = 'intruder'; the
// loop already stops while the modal layer is open). It shows one real CCTV snapshot frame drawn
// from state (src/ui/charts.js drawCctv — the same painter as the WAR-ROOM card), the
// plain-language description and one acknowledge button (data-action="intruder-ok"). The frame is
// still: game time is frozen while the alert is up, and a second animated feed behind the popup
// would only burn a second drawCctv per frame (the WAR-ROOM card keeps animating underneath).
// The popup is one-shot per camera event key: main.js only opens it on first detection, and
// Esc / backdrop acknowledge it the same way. It never reveals anything the camera cannot see.

import { t } from '../i18n.js';
import { fmtHM } from '../util.js';
import { icon, esc } from './dom.js';
import { drawCctv, getCanvasTheme } from './charts.js';

function safeT(key, params) {
  if (!key) return '';
  const s = t(key, params);
  return s === key ? '' : s;
}

export function createIntruderAlert(modalRoot) {
  let isOpen = false;
  let keyHandler = null;
  let lastFocus = null;

  /** One snapshot frame of the real CAM-01 scene at the frozen game clock (no animation loop). */
  function startDraw(state) {
    const canvas = modalRoot.querySelector('.intruder-canvas');
    if (!canvas) return;
    drawCctv(canvas, state, 0, getCanvasTheme(), 'AUTO');
  }

  function render(state, camEv) {
    if (!modalRoot || !state || !camEv) return false;
    const clock = Number.isFinite(state.clockMin) ? state.clockMin : 0;
    modalRoot.innerHTML = `
      <div class="modal-backdrop intruder-backdrop is-warn" data-action="modal-backdrop">
        <div class="modal intruder-modal" role="dialog" aria-modal="true" aria-labelledby="intruderTitle" tabindex="-1" data-intruder-key="${esc(String(camEv.key || ''))}">
          <div class="intruder-head">
            <div class="intruder-head-main">
              <div class="intruder-kicker"><span class="intruder-kicker-dot"></span>${esc(t('intruder.kicker'))}</div>
              <div class="intruder-title" id="intruderTitle"><span class="intruder-title-ico">${icon('warn')}</span><span>${esc(t('war.cam.event.intruder'))}</span></div>
            </div>
            <div class="intruder-clock">${icon('clock')}<span>${esc(t('decision.canvas.clock', { day: Math.floor(clock / 1440) + 1, hm: fmtHM(clock) }))}</span></div>
          </div>
          <div class="intruder-canvas-wrap"><canvas class="intruder-canvas" role="img" aria-label="${esc(safeT('intruder.canvasLabel'))}"></canvas></div>
          <div class="intruder-desc">${esc(t('intruder.desc'))}</div>
          <div class="modal-actions intruder-actions">
            <button type="button" class="btn btn-primary" data-action="intruder-ok">${esc(t('intruder.ack'))}</button>
          </div>
        </div>
      </div>`;
    startDraw(state);
    return true;
  }

  function bindKeys() {
    keyHandler = (e) => {
      if (!isOpen || e.key !== 'Tab') return; // Esc / backdrop closing stays with main.js
      const modal = modalRoot.querySelector('.intruder-modal');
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
    const modal = modalRoot.querySelector('.intruder-modal');
    try {
      if (modal) modal.focus({ preventScroll: true });
    } catch {
      /* focus options unsupported */
    }
  }

  function open(state, camEv) {
    if (!modalRoot) return false;
    const firstOpen = !isOpen;
    if (firstOpen) lastFocus = document.activeElement;
    isOpen = true;
    if (!render(state, camEv)) {
      isOpen = false;
      return false;
    }
    if (firstOpen || !keyHandler) {
      bindKeys();
      document.body.classList.add('has-intruder-modal');
    }
    focusDialog();
    return true;
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    if (keyHandler) document.removeEventListener('keydown', keyHandler, true);
    keyHandler = null;
    if (modalRoot) modalRoot.innerHTML = '';
    document.body.classList.remove('has-intruder-modal');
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
