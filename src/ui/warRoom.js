// src/ui/warRoom.js — WAR-ROOM tab: crisis banner (calm / watch / critical), sub-view switch
// (OPERATIONS = live CCTV + alert fanout + decision matrix; CYBER DEFENSE = Sentinel Grid,
// live-fire attack range, IDS telemetry, Web Crypto lab) bound to real state.

import { t, alertText, getLang, plotName, hasKey, effectListText } from '../i18n.js';
import { dayOf, fmtHM, isDaylightClock } from '../util.js';
import { alertFeedAlerts, isAlertActive } from '../alerts.js';
import { choiceAvailability, getCrisisEvent } from '../events.js';
import { computeRunway } from '../simulation.js';
import { computePosture } from '../cyber.js';
import { camEventAt, camTicker, cameraLive, camLastClip, camUnproject } from '../camera.js';
import { aiNodeRunning } from '../ai.js';
import { hitTestVision } from '../cameraVision.js';
import { homeChoices, LEAK_FIX_XP, LEAK_RATE_FULL, LEAK_RATE_VALVE } from '../homeEvents.js';
import { repairProgress, visitorTiming, knockTiming, cancelledVisits, cancelledKnocks } from '../outcomes.js';
import { outpostChoices } from '../outpostEvents.js';
import { activeVisitor, visitorCluesSeen, VISITOR_CLIP_MS, VISITOR_CHOICES } from '../visitors.js';
import { knockNarrative, visitorNarrative, knockMemory, visitorMemory } from '../originStory.js'; // Scope M: context narrative (signal → motive → echo) + S63 memory
import { peopleTalk } from '../originStory.js'; // S71: one line picked by weather / season / memory
import { drawCctv, getCanvasTheme, nextCamMode, effectiveCamMode } from './charts.js';
import { CAMERAS, cameraById } from '../cameras.js'; // P4C: perimeter camera registry (multi-camera picker)
import { reducedMotion } from './motion.js';
import { icon, esc } from './dom.js';
import { createCyber } from './cyber.js';

const CRIT_KEYS = ['INVERTER_BLACKOUT', 'FREEZER_CRIT', 'FOOD_CRITICAL', 'BATT_CRITICAL'];
const WATCH_KEYS = ['FREEZER_WARN', 'FOOD_LOW', 'BATT_LOW', 'BATT_HOT', 'SOIL_DRY', 'TANK_EMPTY', 'FEED_EMPTY', 'BURNOUT_RISK', 'EMQX_WARN'];
const CHOICE_ICONS = {
  shed: 'power',
  override: 'energy',
  ride: 'play',
  cool: 'snow',
  vent: 'activity',
  accept: 'warn',
  restart: 'rotate',
  rollback: 'db',
  manual: 'wrench',
  shade: 'sun',
  ignore: 'clock',
};
// S16b: decision-card icons for the home-event choices.
const HOME_ICONS = {
  open: 'energy',
  talk: 'shield',
  ignore: 'clock',
  attend: 'wrench',
  shutoff: 'energy',
  ignore_leak: 'clock',
  trace: 'activity',
  rush: 'play',
  valve: 'rotate',
  plug_wet: 'wrench',
  patch: 'wrench',
  tape: 'wrench',
  test: 'shield',
  skip: 'play',
  // S20: outpost side-event choices
  feed: 'farm',
  water: 'drop',
  shoo: 'arrow',
  leave: 'clock',
  tie: 'wrench',
  weight: 'layers',
  clean: 'rotate',
  tap: 'wrench',
  answer: 'radio',
  listen: 'user',
  off: 'mute',
};

function postureTone(score) {
  return score >= 90 ? 'emerald' : score >= 65 ? 'cyan' : score >= 45 ? 'amber' : 'crimson';
}

export function createWarRoom(container, ctx) {
  const { seed, audio } = ctx;
  const C = seed.constants;
  const play = (name) => {
    if (audio && typeof audio.play === 'function') audio.play(name);
  };

  container.innerHTML = `
    <div class="crisis-banner" data-b="banner">
      <span class="crisis-pulse"></span>
      <div class="crisis-main">
        <div class="crisis-title" data-b="bannerTitle">–</div>
        <div class="crisis-detail" data-b="bannerDetail">–</div>
      </div>
      <div class="crisis-clock" data-b="bannerClock">STANDBY</div>
    </div>

    <div class="war-subnav" role="tablist" aria-label="${esc(t('war.view.label'))}">
      <button type="button" class="war-view-btn is-active" role="tab" aria-selected="true" data-action="set-war-view" data-view="ops" data-b="viewBtnOps">
        ${icon('warroom')}<span class="wvb-main">${esc(t('war.view.ops'))}</span><em class="wvb-hint">${esc(t('war.view.opsHint'))}</em>
      </button>
      <button type="button" class="war-view-btn" role="tab" aria-selected="false" data-action="set-war-view" data-view="cyber" data-b="viewBtnCyber">
        ${icon('shield')}<span class="wvb-main">${esc(t('war.view.cyber'))}</span><em class="wvb-hint">${esc(t('war.view.cyberHint'))}</em>
      </button>
      <span class="war-subnav-spacer"></span>
      <button type="button" class="chip war-cyber-mini is-emerald" data-action="set-war-view" data-view="cyber" data-b="cyberMini" title="${esc(t('war.view.cyberHint'))}">–</button>
    </div>

    <div class="war-view war-view-ops" data-b="opsView">
      <div class="war-body">
        <div class="war-left">
          <section class="card cctv-card">
            <div class="card-head">
              <div class="card-head-main">
                <div class="card-title">${t('war.cctv.title')}</div>
                <div class="card-sub" data-b="cctvSub">${t('war.cctv.sub')}</div>
              </div>
              <div class="card-tools"><span class="chip cam-event-chip hidden" data-b="camEventChip"></span><button type="button" class="chip cam-play-btn" data-action="cam-playback" data-b="camPlayBtn" title="${esc(t('war.cam.playback.title'))}">${esc(t('war.cam.playback.btn'))}</button><button type="button" class="chip cam-mode-btn" data-action="cam-mode" data-b="camModeBtn" title="${esc(t('war.cctv.camBtnTitle'))}">AUTO</button><span class="chip is-emerald" data-b="camChip"><span class="dot"></span><span data-b="camChipText">LIVE</span></span></div>
            </div>
            <div class="card-body">
              <div class="cctv-wrap" data-b="cctvWrap">
                <canvas data-b="cctv" role="img" tabindex="0" aria-label="${esc(t('vision.canvasLabel'))}"></canvas>
                <div class="cctv-scan"></div>
                <div class="cctv-vignette"></div>
                <div class="cctv-corner tl"></div>
                <div class="cctv-corner tr"></div>
                <div class="cctv-corner bl"></div>
                <div class="cctv-corner br"></div>
                <div class="cctv-hud tl" data-b="cctvClock">CAM-01 · DAY 01 06:00</div>
                <div class="cctv-hud tr is-rec" data-b="cctvRec">REC</div>
                <div class="cctv-hud bl" data-b="cctvMode">${t('war.cctv.ir')}</div>
                <div class="cctv-hud br" data-b="cctvVision">–</div>
                <div class="cam-picker" data-b="camPicker" role="tablist" aria-label="${esc(t('war.cam.pick'))}"></div>
                <div class="cctv-hud bc" data-b="cctvZone">–</div>
                <input type="range" class="clip-seek hidden" data-b="clipSeek" min="0" max="1000" step="1" value="0" hidden aria-label="${esc(t('war.cam.playback.seek'))}" title="${esc(t('war.cam.playback.seek'))}" />
                <div class="cctv-clipdesc hidden" data-b="clipDesc"></div>
                <div class="cctv-msg hidden" data-b="cctvMsg"><b>${t('war.cctv.noSignal')}</b><span>${t('war.cctv.offSub')}</span></div>
                <div class="vision-flash hidden" data-b="visionFlash" role="status"></div>
              </div>
            </div>
          </section>

          <div class="war-metrics">
            <div class="metric-tile">
              <span class="mini-label">${t('war.metric.power')}</span>
              <span class="mini-value" data-b="mPower">–</span>
              <span class="life-hint" data-b="mPowerSub"></span>
            </div>
            <div class="metric-tile">
              <span class="mini-label">${t('war.metric.runway')}</span>
              <span class="mini-value c-emerald" data-b="mRunway">–</span>
              <span class="life-hint">${t('war.metric.runwaySub')}</span>
            </div>
            <div class="metric-tile">
              <span class="mini-label">${t('war.metric.health')}</span>
              <span class="mini-value" data-b="mHealth">–</span>
              <span class="life-hint" data-b="mHealthSub"></span>
            </div>
          </div>
          <div class="cam-ticker" data-b="camTicker" aria-live="off"></div>
        </div>

        <div class="war-right">
          <section class="card card--secondary">
            <div class="card-head">
              <div class="card-head-main">
                <div class="card-title">${t('war.fanout.title')}</div>
                <div class="card-sub">${t('war.fanout.sub')}</div>
              </div>
              <div class="card-tools"><span class="chip" data-b="fanCount">0</span></div>
            </div>
            <div class="card-body"><div class="alert-list" data-b="fanList"></div></div>
          </section>

          <section class="card">
            <div class="card-head">
              <div class="card-head-main">
                <div class="card-title">${t('war.matrix.title')}</div>
                <div class="card-sub">${t('war.matrix.sub')}</div>
              </div>
              <div class="card-tools"><span class="chip" data-b="dmChip">–</span>${icon('shield')}</div>
            </div>
            <div class="card-body">
              <div class="dm-body" data-b="dmBody"></div>
              <div class="dm-note" data-b="dmNote">${t('war.matrix.note')}</div>
            </div>
          </section>

          <section class="card crisis-log-card">
            <div class="card-head">
              <div class="card-head-main">
                <div class="card-title">${t('war.log.title')}</div>
                <div class="card-sub">${t('war.log.sub')}</div>
              </div>
              <div class="card-tools"><span class="chip" data-b="logCount">0</span>${icon('clock')}</div>
            </div>
            <div class="card-body">
              <div class="crisis-log" data-b="crisisLog"></div>
            </div>
          </section>
        </div>
      </div>
    </div>

    <div class="vision-toast hidden" data-b="visionToast" role="status" aria-live="polite">
      <div class="vision-toast-head"><span class="vision-toast-dot"></span><b data-b="visionToastTitle">${esc(t('vision.toast.title'))}</b></div>
      <div class="vision-toast-body" data-b="visionToastBody">${esc(t('vision.toast.body'))}</div>
      <div class="vision-toast-actions">
        <button type="button" class="vision-toast-arm" data-b="visionToastArm">${esc(t('vision.toast.arm'))}</button>
        <button type="button" class="vision-toast-close" data-b="visionToastClose" aria-label="${esc(t('vision.toast.close'))}" title="${esc(t('vision.toast.close'))}">×</button>
      </div>
    </div>
    <div class="sr-only vision-live" data-b="visionLive" aria-live="polite"></div>

    <div class="war-view war-view-cyber hidden" data-b="cyberView"></div>
  `;

  const $ = (s) => container.querySelector(s);
  const refs = {
    banner: $('[data-b="banner"]'),
    bannerTitle: $('[data-b="bannerTitle"]'),
    bannerDetail: $('[data-b="bannerDetail"]'),
    bannerClock: $('[data-b="bannerClock"]'),
    viewBtnOps: $('[data-b="viewBtnOps"]'),
    viewBtnCyber: $('[data-b="viewBtnCyber"]'),
    cyberMini: $('[data-b="cyberMini"]'),
    opsView: $('[data-b="opsView"]'),
    cyberView: $('[data-b="cyberView"]'),
    dmChip: $('[data-b="dmChip"]'),
    dmBody: $('[data-b="dmBody"]'),
    dmNote: $('[data-b="dmNote"]'),
    camChip: $('[data-b="camChip"]'),
    camChipText: $('[data-b="camChipText"]'),
    camEventChip: $('[data-b="camEventChip"]'),
    camTicker: $('[data-b="camTicker"]'),
    cctv: $('[data-b="cctv"]'),
    cctvWrap: $('[data-b="cctvWrap"]'),
    camModeBtn: $('[data-b="camModeBtn"]'),
    camPlayBtn: $('[data-b="camPlayBtn"]'),
    clipSeek: $('[data-b="clipSeek"]'),
    cctvClock: $('[data-b="cctvClock"]'),
    cctvSub: $('[data-b="cctvSub"]'),
    cctvMode: $('[data-b="cctvMode"]'),
    cctvRec: $('[data-b="cctvRec"]'),
    cctvVision: $('[data-b="cctvVision"]'),
    camPicker: $('[data-b="camPicker"]'),
    cctvZone: $('[data-b="cctvZone"]'),
    clipDesc: $('[data-b="clipDesc"]'),
    cctvMsg: $('[data-b="cctvMsg"]'),
    mPower: $('[data-b="mPower"]'),
    mPowerSub: $('[data-b="mPowerSub"]'),
    mRunway: $('[data-b="mRunway"]'),
    mHealth: $('[data-b="mHealth"]'),
    mHealthSub: $('[data-b="mHealthSub"]'),
    fanCount: $('[data-b="fanCount"]'),
    fanList: $('[data-b="fanList"]'),
    logCount: $('[data-b="logCount"]'),
    crisisLog: $('[data-b="crisisLog"]'),
    visionToast: $('[data-b="visionToast"]'),
    visionToastBody: $('[data-b="visionToastBody"]'),
    visionToastArm: $('[data-b="visionToastArm"]'),
    visionToastClose: $('[data-b="visionToastClose"]'),
    visionFlash: $('[data-b="visionFlash"]'),
    visionLive: $('[data-b="visionLive"]'),
  };

  const cyber = createCyber(refs.cyberView, ctx);

  let lastFanSig = '';
  let lastBannerKey = '';
  let lastMatrixSig = '';
  let lastLogSig = '';
  let lastViewSig = '';
  let lastCamSig = '';
  let camMode = 'AUTO';
  // P4C: selected perimeter camera (view-only, never saved) + the picker's last render signature.
  let camId = 'CAM-01';
  let lastCamPickSig = '';
  function renderCamPicker() {
    const cur = cameraById(camId);
    camId = cur.id;
    const sig = `${getLang()}|${camId}`;
    if (sig === lastCamPickSig || !refs.camPicker) return;
    lastCamPickSig = sig;
    refs.camPicker.innerHTML = CAMERAS.map((c) => {
      const on = c.id === cur.id;
      const name = `${c.id} · ${t(`cam.zone.${c.zone}`)}`;
      return `<button type="button" class="cam-pick-btn${on ? ' is-active' : ''}" role="tab" aria-selected="${on ? 'true' : 'false'}" data-action="pick-camera" data-cam="${esc(c.id)}" title="${esc(name)}" aria-label="${esc(name)}">${esc(c.id.slice(-2))}</button>`;
    }).join('');
  }
  // S16a: ▶ CLIP playback state (view-only, never saved) — replays the latest finished event.
  let lastClip = null;
  let camPlaying = false;
  let camPlayT0 = 0;
  // S16c: arrival clip playback for the active visitor stay (view-only, never saved).
  let visitorPlaying = false;
  let visitorPlayT0 = 0;
  let lastVisitorPlayId = '';
  let lastClipDescSig = '';
  // S20: clip scrubber state (view-only, never saved).
  // clipPosP = progress at clipPosT0; while dragging the slider we hold at clipScrubP.
  let clipPosP = 0;
  let clipPosT0 = 0;
  let clipDragging = false;
  let clipScrubP = 0;

  // ── S18b: AI VISION (view-only UI state; never written into the game state or save) ──
  const vision = {
    armed: false,
    selectedId: null,
    selectedAt: 0,
    hover: null,
    miss: null,
    layout: null,
    lastSelected: null,
  };
  let toastTimer = 0;
  let flashTimer = 0;
  let focusTimer = 0;
  let lastToastSig = '';

  const inRect = (p, r) => !!(r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  const canvasPoint = (ev) => {
    const rect = refs.cctv.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  };
  const readyNow = (state) => !!(state && cameraLive(state) && aiNodeRunning(state));

  function flashMessage(key) {
    if (!refs.visionFlash) return;
    refs.visionFlash.textContent = t(key);
    refs.visionFlash.dataset.key = key;
    refs.visionFlash.classList.remove('hidden');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => refs.visionFlash && refs.visionFlash.classList.add('hidden'), 1500);
  }

  function hideVisionToast() {
    clearTimeout(toastTimer);
    if (refs.visionToast) refs.visionToast.classList.add('hidden');
  }

  function syncVisionToast(state) {
    if (!refs.visionToast || refs.visionToast.classList.contains('hidden')) return;
    placeVisionToast();
    const ready = readyNow(state);
    const sig = `${getLang()}|${ready}|${cameraLive(state)}`;
    if (sig === lastToastSig) return;
    lastToastSig = sig;
    refs.visionToastBody.textContent = t(ready ? 'vision.toast.body' : 'vision.toast.off');
    refs.visionToastArm.disabled = !ready;
    refs.visionToastArm.classList.toggle('is-disabled', !ready);
  }

  /** Keep the notification below any shell toast currently stacked in the top-right corner. */
  function placeVisionToast() {
    if (!refs.visionToast) return;
    const topH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 52;
    const root = document.getElementById('toast-root');
    const stack = root ? Math.max(0, Math.round(root.getBoundingClientRect().height)) : 0;
    refs.visionToast.style.top = `${topH + 10 + stack + (stack ? 6 : 0)}px`;
  }

  function showVisionToast(state) {
    if (!refs.visionToast || !cameraLive(state)) return;
    lastToastSig = '';
    refs.visionToast.classList.remove('hidden');
    syncVisionToast(state);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideVisionToast, 9000);
  }

  function resetVision() {
    vision.armed = false;
    vision.selectedId = null;
    vision.selectedAt = 0;
    vision.hover = null;
    vision.miss = null;
    vision.lastSelected = null;
    if (refs.cctv) refs.cctv.style.cursor = '';
  }

  function armVision(state) {
    if (!readyNow(state)) {
      flashMessage(cameraLive(state) ? 'vision.msg.aiOff' : 'vision.msg.noSignal');
      return false;
    }
    vision.armed = true;
    vision.selectedId = null;
    vision.selectedAt = 0;
    hideVisionToast();
    return true;
  }

  function announce(tg) {
    if (!refs.cctv) return;
    if (!tg) {
      refs.cctv.setAttribute('aria-label', t('vision.canvasLabel'));
      if (refs.visionLive) refs.visionLive.textContent = '';
      return;
    }
    const name = t(tg.labelKey);
    const desc = t(tg.descKey, tg.descParams);
    refs.cctv.setAttribute('aria-label', `${t('vision.canvasLabel')} — ${name}`);
    if (refs.visionLive) refs.visionLive.textContent = `${name}. ${desc}`;
  }

  function focusDecisionCard() {
    const card = refs.dmBody && refs.dmBody.closest('.card');
    if (!card) return;
    card.classList.add('is-vision-focus');
    try {
      card.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
    } catch {
      /* older engines: no options object */
    }
    clearTimeout(focusTimer);
    focusTimer = setTimeout(() => card.classList.remove('is-vision-focus'), 1800);
  }

  function activateVisionAction(id, tab, state) {
    if (id === 'goFarm' || id === 'goEnergy') {
      const target = tab || (id === 'goFarm' ? 'farm' : 'energy');
      if (ctx.actions && typeof ctx.actions.visionGo === 'function') ctx.actions.visionGo(target);
      return;
    }
    if (id === 'focusCard') {
      if (!activeVisitor(state)) {
        flashMessage('vision.msg.locked');
        return;
      }
      focusDecisionCard();
      if (ctx.actions && typeof ctx.actions.visionFocusCard === 'function') ctx.actions.visionFocusCard();
      return;
    }
    // close
    resetVision();
    if (ctx.actions && typeof ctx.actions.visionClose === 'function') ctx.actions.visionClose();
  }

  function onCanvasClick(ev) {
    const state = ctx.getState && ctx.getState();
    if (!state || !refs.cctv) return;
    const p = canvasPoint(ev);
    const L = vision.layout;
    // 1) ANALYZE bar (must be pressed before a target can be picked — owner answer #5)
    if (L && inRect(p, L.bar)) {
      if (vision.armed) {
        resetVision();
        play('click');
      } else if (armVision(state)) {
        play('click');
      }
      return;
    }
    // 2) dock buttons
    if (L) {
      const btn = L.buttons.find((b) => inRect(p, b));
      if (btn) {
        if (!btn.enabled) {
          flashMessage('vision.msg.locked');
          audio.play('warn');
          return;
        }
        play('click');
        activateVisionAction(btn.id, btn.tab, state);
        return;
      }
      if (inRect(p, L.panel)) return; // panel background swallows the click
    }
    // 3) nothing to analyze when the model or camera is offline
    if (!readyNow(state)) {
      vision.miss = { x: p.x, y: p.y, at: performance.now(), key: cameraLive(state) ? 'vision.msg.aiOff' : 'vision.msg.noSignal' };
      flashMessage(cameraLive(state) ? 'vision.msg.aiOff' : 'vision.msg.noSignal');
      return;
    }
    // 4) idle canvas: prompt for the ANALYZE bar instead of selecting
    if (!vision.armed) {
      flashMessage('vision.msg.armFirst');
      return;
    }
    // 5) armed: pick / unpick the target under the cursor
    const tg = L && L.view ? hitTestVision(L.targets, camUnproject(p, L.view), 18) : null;
    if (!tg) {
      vision.miss = { x: p.x, y: p.y, at: performance.now(), key: 'vision.msg.miss' };
      audio.play('info');
      return;
    }
    if (tg.id === vision.selectedId) {
      vision.selectedId = null;
      announce(null);
      audio.play('click');
      return;
    }
    vision.selectedId = tg.id;
    vision.selectedAt = performance.now();
    vision.miss = null;
    announce(tg);
    audio.play('click');
  }

  function onCanvasMove(ev) {
    if (!refs.cctv) return;
    const L = vision.layout;
    let hover = null;
    if (L) {
      const p = canvasPoint(ev);
      if (inRect(p, L.bar)) hover = { type: 'bar' };
      else {
        const btn = L.buttons.find((b) => inRect(p, b));
        if (btn) hover = { type: 'button', id: btn.id };
        else if (vision.armed && L.view) {
          const tg = hitTestVision(L.targets, camUnproject(p, L.view), 18);
          if (tg) hover = { type: 'target', id: tg.id };
        }
      }
    }
    vision.hover = hover;
    refs.cctv.style.cursor = hover ? 'pointer' : vision.armed ? 'crosshair' : '';
  }

  function onCanvasLeave() {
    vision.hover = null;
  }

  function onCanvasKey(ev) {
    const state = ctx.getState && ctx.getState();
    if (!state) return;
    if (ev.key === 'Enter') {
      if (!vision.armed) {
        if (armVision(state)) {
          play('click');
          ev.preventDefault();
        }
      }
      return;
    }
    if (!vision.armed) return;
    const list = (vision.layout && vision.layout.targets) || [];
    if ((ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') && list.length) {
      ev.preventDefault();
      let idx = list.findIndex((x) => x.id === vision.selectedId);
      idx = ev.key === 'ArrowRight' ? (idx + 1) % list.length : idx <= 0 ? list.length - 1 : idx - 1;
      const tg = list[idx];
      vision.selectedId = tg.id;
      vision.selectedAt = performance.now();
      vision.miss = null;
      announce(tg);
      return;
    }
    if (ev.key === 'Escape') {
      ev.preventDefault();
      resetVision();
    }
  }

  if (refs.cctv) {
    refs.cctv.addEventListener('click', onCanvasClick);
    refs.cctv.addEventListener('pointermove', onCanvasMove);
    refs.cctv.addEventListener('pointerleave', onCanvasLeave);
    refs.cctv.addEventListener('keydown', onCanvasKey);
  }
  if (refs.visionToastArm) {
    refs.visionToastArm.addEventListener('click', () => {
      const state = ctx.getState && ctx.getState();
      if (!state) return;
      if (armVision(state)) audio.play('click');
    });
  }
  if (refs.visionToastClose) refs.visionToastClose.addEventListener('click', hideVisionToast);
  if (refs.clipSeek) {
    refs.clipSeek.addEventListener('pointerdown', onClipPointerDown);
    refs.clipSeek.addEventListener('input', onClipInput);
    refs.clipSeek.addEventListener('pointerup', onClipDragEnd);
    refs.clipSeek.addEventListener('pointercancel', onClipDragEnd);
    refs.clipSeek.addEventListener('change', onClipChange);
  }

  function renderCrisisLog(state) {
    const entries = (state.crisis && Array.isArray(state.crisis.log) && state.crisis.log) || [];
    const sig = `${entries.length}|${entries[0] ? entries[0].id : ''}|${getLang()}`;
    if (sig === lastLogSig) return;
    lastLogSig = sig;
    refs.logCount.textContent = String(entries.length);
    refs.logCount.className = `chip ${entries.length ? 'is-amber' : ''}`;
    if (!entries.length) {
      refs.crisisLog.innerHTML = `<div class="empty">${icon('inbox')}<span>${esc(t('war.log.empty'))}</span></div>`;
      return;
    }
    refs.crisisLog.innerHTML = entries
      .map((e) => {
        const evName = hasEv(e.event) ? t(`crisis.${e.event}.name`) : String(e.event);
        const chKey = `crisis.${e.event}.choice.${e.choice}`;
        const choiceLabel = hasKey(chKey) ? t(chKey) : String(e.choice);
        const auto = e.timeout ? ` · ${t('war.log.timeout')}` : '';
        const target = e.container ? ` · ${e.container}` : e.plotId ? ` · ${plotName(e.plotId, state)}` : '';
        const fx = effectListText(e.effects); // S15d: numeric + structural consequences of the choice
        return `<div class="log-row">
          <span class="log-when">D${dayOf(e.resolvedClock)} ${fmtHM(e.resolvedClock)}</span>
          <span class="log-text"><b>${esc(evName)}</b> → ${esc(choiceLabel)}${esc(target)}${esc(auto)}${fx ? `<span class="log-fx">${esc(fx)}</span>` : ''}</span>
        </div>`;
      })
      .join('');
  }

  function hasEv(id) {
    return !!getCrisisEvent(id);
  }

  function crisisDesc(state, ev, active) {
    const meta = (active && active.meta) || {};
    const params = {
      container: meta.container || '—',
      plot: meta.plotId ? plotName(meta.plotId, state) : '—',
    };
    return t(`crisis.${ev.id}.desc`, params);
  }

  // S16b: localized description of the active home event (knock / leak step).
  function homeDesc(state, h) {
    const rem = Math.max(0, Math.ceil(h.deadlineClock - state.clockMin));
    if (h.kind === 'knock') return t('home.knock.decide.desc', { m: rem });
    const parts = (state.home && state.home.parts) || 0;
    if (h.step === 'decide') return t('home.leak.decide.desc', { m: rem, parts });
    if (h.step === 'locate') return t('home.leak.locate.desc', { m: rem, parts });
    if (h.step === 'isolate') return t('home.leak.isolate.desc', { m: rem, parts });
    if (h.step === 'patch') return t(parts > 0 ? 'home.leak.patch.desc' : 'home.leak.patch.descNoParts', { m: rem, parts });
    if (h.step === 'test') return t('home.leak.test.desc', { m: rem, parts, xp: LEAK_FIX_XP });
    if (h.step === 'working') return t('home.leak.leakNote', { rate: (h.valveClosed ? LEAK_RATE_VALVE : LEAK_RATE_FULL).toFixed(2) });
    return '';
  }

  // S16b: the DECISION MATRIX card shows the active home event when no crisis is running.
  function renderHomeCard(state, h) {
    const rem = Math.max(0, Math.ceil(h.deadlineClock - state.clockMin));
    refs.dmChip.textContent = h.step === 'working' ? t('home.leak.workingChip', { m: rem }) : t('war.crisis.timeLeft', { m: rem });
    refs.dmChip.className = `chip is-${h.kind === 'knock' ? 'crimson' : 'amber'} is-pulse`;
    const stepLabel = t(`home.step.${h.step === 'working' ? h.task || 'patch' : h.step}`);
    // Scope M: a knock at the door explains itself from the real porch light / weather (never the hidden variant).
    const narrHtml =
      h.kind === 'knock' && h.step === 'decide'
        ? (() => {
            const narr = knockNarrative(state, h);
            return `<div class="dm-narr" data-b="dmNarr">
              <p class="dm-narr-line is-signal">${esc(t(narr.signalKey))}</p>
              <p class="dm-narr-line is-motive">${esc(t(narr.motiveKey))}</p>
              <p class="dm-narr-line is-echo">${esc(t(narr.echoKey))}</p>
            </div>`;
          })()
        : '';
    let body = '';
    if (h.step === 'working') {
      // S74: repair progress + elapsed/total minutes (derived from stepDoneClock / LEAK_STEP_MIN).
      const rp = repairProgress(state);
      const pct = rp ? rp.pct : 0;
      const ptxt = rp
        ? t('home.work.progress', { step: stepLabel, elapsed: rp.elapsedMin, total: rp.totalMin, m: rp.remainMin })
        : t('home.leak.working', { step: stepLabel, m: rem });
      body = `<div class="dm-idle home-working" data-b="homeWork" data-task="${esc(rp ? rp.task : '')}" data-pct="${pct}" data-elapsed="${rp ? rp.elapsedMin : 0}" data-total="${rp ? rp.totalMin : 0}" data-remain="${rp ? rp.remainMin : rem}">${icon('clock')}<span>${esc(ptxt)}</span></div>` +
        `<div class="home-progress" data-b="homeProgress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><div class="bar"><div class="bar-fill is-cyan" style="width:${pct}%"></div></div></div>`;
    } else {
      const choices = homeChoices(state)
        .map((c) => {
          const icoName = HOME_ICONS[c.id] || 'arrow';
          const hint = c.ok ? '' : t(c.reason === 'need_parts' ? 'home.needParts' : 'home.busy');
          return `
          <button class="dm-btn ${c.ok ? '' : 'is-disabled'}" data-action="home-choice" data-id="${esc(c.id)}" ${c.ok ? '' : 'disabled'} title="${esc(hint || t('war.crisis.resolve'))}">
            <span class="dm-ico">${icon(icoName)}</span>
            <span class="dm-text"><span class="dm-t">${esc(t(`home.choice.${c.id}`))}</span>${hint ? `<span class="dm-s">${esc(hint)}</span>` : ''}</span>
          </button>`;
        })
        .join('');
      body = `<div class="dm-grid">${choices}</div>`;
    }
    // S63: earlier knocks at the front door (answered vs not answered) — never the hidden variant.
    const kmem = h.kind === 'knock' && h.step === 'decide' ? knockMemory(state) : null;
    const memHtml = kmem && kmem.key ? `<div class="dm-memory" data-b="dmMemory" data-kind="knock" data-n="${kmem.knocks}" data-a="${kmem.answered}" data-i="${kmem.ignored}">${icon('user')}<span><b>${esc(t('memory.label'))}</b> ${esc(t(kmem.key, kmem.params))}</span></div>` : '';
    // S71: what is said behind the door — picked from real weather, season and knock memory.
    const ktalk = h.kind === 'knock' && h.step === 'decide' ? peopleTalk(state, 'knock', h) : null;
    const talkHtml = ktalk && ktalk.key ? `<div class="dm-talk" data-b="peopleTalk" data-who="knock" data-mem="${esc(ktalk.memory)}" data-ctx="${esc(ktalk.ctx)}" data-season="${esc(ktalk.season)}" data-wx="${esc(ktalk.weather)}">${icon('user')}<span><b>${esc(t('talk.label'))}</b> ${esc(t(ktalk.key, ktalk.params))}</span></div>` : '';
    // S71b: why this knock is late (heavy-rain delay) — from the live knock schedule row.
    const ktim = knockTiming(state);
    const ktimHtml = ktim && ktim.delayMin > 0 ? `<div class="dm-timing" data-b="knockTiming" data-delay="${ktim.delayMin}" data-base="${ktim.baseStartMin}">${icon('clock')}<span><b>${esc(t('timing.label'))}</b> ${esc(t('home.timing.delay', { m: ktim.delayMin, base: fmtHM(ktim.baseStartMin) }))}</span></div>` : '';
    refs.dmBody.innerHTML = `
      <div class="dm-event">
        <div class="dm-event-name">${esc(t(`home.${h.kind}.name`))} <span class="dm-event-step">· ${esc(stepLabel)}</span></div>
        <div class="dm-event-desc">${esc(homeDesc(state, h))}</div>
        ${narrHtml}
        ${memHtml}
        ${talkHtml}
        ${ktimHtml}
      </div>
      ${body}`;
  }

  // S20: the DECISION MATRIX card shows the active outpost side event when no crisis / home / visitor runs.
  function renderOutpostCard(state, oe) {
    const rem = Math.max(0, Math.ceil(oe.deadlineClock - state.clockMin));
    refs.dmChip.textContent = t('war.crisis.timeLeft', { m: rem });
    refs.dmChip.className = 'chip is-cyan is-pulse';
    const choices = outpostChoices(state)
      .map((c) => {
        const icoName = HOME_ICONS[c.id] || 'arrow';
        return `
          <button class="dm-btn" data-action="outpost-choice" data-id="${esc(c.id)}" title="${esc(t('war.crisis.resolve'))}">
            <span class="dm-ico">${icon(icoName)}</span>
            <span class="dm-text"><span class="dm-t">${esc(t(`outpost.choice.${c.id}`))}</span></span>
          </button>`;
      })
      .join('');
    refs.dmBody.innerHTML = `
      <div class="dm-event dm-outpost" data-kind="${esc(oe.kind)}" data-cat="${esc(oe.category)}">
        <div class="dm-event-name">${esc(t(`outpost.${oe.kind}.name`))} <span class="dm-event-step">· ${esc(t(`outpost.cat.${oe.category}`))}</span></div>
        <div class="dm-event-desc">${esc(t(`outpost.${oe.kind}.desc`, { m: rem }))}</div>
      </div>
      <div class="dm-grid">${choices}</div>`;
  }

  // S16c: localized description of the active visitor (trait is visible; intent stays hidden).
  function visitorDesc(state, stay) {
    const rem = Math.max(0, Math.ceil(stay.deadlineClock - state.clockMin));
    if (stay.viewed) {
      const clues = stay.clues.map((c) => t(`visitor.clue.${c.id}.short`)).join(' · ');
      return t('visitor.banner.detailSeen', { clues, m: rem });
    }
    return t('visitor.banner.detail', { m: rem });
  }

  // S16c: the DECISION MATRIX card shows a visitor waiting at the gate when no crisis / home event runs.
  function renderVisitorCard(state, stay) {
    const rem = Math.max(0, Math.ceil(stay.deadlineClock - state.clockMin));
    const camOn = cameraLive(state);
    const name = t(`visitor.persona.${stay.visitorId}.name`);
    const trait = t(`visitor.trait.${stay.trait}`);
    const flags = [];
    if (stay.rare) flags.push(t('visitor.card.rare'));
    if (stay.return) flags.push(t('visitor.card.return'));
    refs.dmChip.textContent = t('war.crisis.timeLeft', { m: rem });
    refs.dmChip.className = 'chip is-amber is-pulse';
    const cluesHtml = stay.viewed
      ? `<div class="dm-clues" data-b="dmClues">${stay.clues
          .map((c) => `<span class="dm-clue" data-clue="${esc(c.id)}">${icon(c.id === 'feed' ? 'layers' : c.id === 'help' ? 'user' : 'warroom')}${esc(t(`visitor.clue.${c.id}`))}</span>`)
          .join('')}</div>`
      : `<div class="dm-clue-hint" data-b="dmClueHint">${esc(t(camOn ? 'visitor.card.unseen' : 'visitor.card.camOff'))}</div>`;
    const clipLabel = visitorPlaying ? t('visitor.clip.stop') : stay.viewed ? t('visitor.clip.again') : t('visitor.clip.btn');
    // Scope M: signal → motive → price → echo, all from the visible trait / real weather / light state.
    const vnarr = visitorNarrative(state, stay);
    const vnarrHtml = `<div class="dm-narr" data-b="dmNarr">
        <p class="dm-narr-line is-signal">${esc(t(vnarr.signalKey, { name }))}</p>
        <p class="dm-narr-line is-motive">${esc(t(vnarr.motiveKey))}</p>
        <p class="dm-narr-line is-price">${esc(t(vnarr.priceKey))}</p>
        <p class="dm-narr-line is-echo">${esc(t(vnarr.echoKey))}</p>
      </div>`;
    // S63: what this visitor remembers of the operator — from the existing met / refused / trust maps.
    const vmem = visitorMemory(state, stay.visitorId);
    const vmemHtml = vmem.key ? `<div class="dm-memory" data-b="dmMemory" data-kind="visitor" data-met="${vmem.met}" data-refused="${vmem.refused}" data-trust="${vmem.trust}">${icon('user')}<span><b>${esc(t('memory.label'))}</b> ${esc(t(vmem.key, vmem.params))}</span></div>` : '';
    // S71: what the visitor says — picked from real weather, season and visitor memory.
    const vtalk = peopleTalk(state, 'visitor', stay);
    const vtalkHtml = vtalk.key ? `<div class="dm-talk" data-b="peopleTalk" data-who="visitor" data-mem="${esc(vtalk.memory)}" data-ctx="${esc(vtalk.ctx)}" data-season="${esc(vtalk.season)}" data-wx="${esc(vtalk.weather)}">${icon('user')}<span><b>${esc(t('talk.label'))}</b> ${esc(t(vtalk.key, vtalk.params))}</span></div>` : '';
    // S71b: why this visitor is here at this minute (heavy-rain delay / persona habit) — from the schedule row.
    const vtim = visitorTiming(state);
    let vtimHtml = '';
    if (vtim && (vtim.delayMin > 0 || vtim.personaShiftMin)) {
      const base = fmtHM(vtim.baseStartMin);
      const bits = [];
      if (vtim.delayMin > 0) bits.push(t('visitor.timing.delay', { m: vtim.delayMin, base }));
      if (vtim.personaShiftMin) bits.push(t('visitor.timing.persona', { d: (vtim.personaShiftMin > 0 ? '+' : '') + vtim.personaShiftMin, base }));
      vtimHtml = `<div class="dm-timing" data-b="visitorTiming" data-delay="${vtim.delayMin}" data-persona="${vtim.personaShiftMin}" data-base="${vtim.baseStartMin}">${icon('clock')}<span><b>${esc(t('timing.label'))}</b> ${esc(bits.join(' · '))}</span></div>`;
    }
    const clipBtn = `<button type="button" class="dm-btn dm-clip-btn${visitorPlaying ? ' is-playing' : ''}${camOn ? '' : ' is-disabled'}" data-action="visitor-clip" data-b="dmClipBtn" ${camOn ? '' : 'disabled'} title="${esc(t(camOn ? 'visitor.clip.title' : 'visitor.clip.camOff'))}">
        <span class="dm-ico">${icon(visitorPlaying ? 'play' : 'warroom')}</span>
        <span class="dm-text"><span class="dm-t">${esc(clipLabel)}</span><span class="dm-s">${esc(t(camOn ? 'visitor.clip.sub' : 'visitor.clip.camOff'))}</span></span>
      </button>`;
    const choices = VISITOR_CHOICES.map((id) => {
      const icoName = id === 'greet' ? 'user' : 'x';
      const tone = id === 'greet' ? ' is-accept' : '';
      return `<button type="button" class="dm-btn dm-visitor-btn${tone}" data-action="visitor-choice" data-id="${esc(id)}" title="${esc(t('war.crisis.resolve'))}">
          <span class="dm-ico">${icon(icoName)}</span>
          <span class="dm-text"><span class="dm-t">${esc(t(`visitor.choice.${id}`))}</span><span class="dm-s">${esc(t(`visitor.choice.${id}Sub`))}</span></span>
        </button>`;
    }).join('');
    refs.dmBody.innerHTML = `
      <div class="dm-event dm-visitor" data-visitor="${esc(stay.visitorId)}" data-trait="${esc(stay.trait)}" data-viewed="${stay.viewed ? '1' : '0'}" data-return="${stay.return ? '1' : '0'}" data-rare="${stay.rare ? '1' : '0'}">
        <div class="dm-event-name">${esc(name)} <span class="dm-event-step">· ${esc(trait)}${flags.map((f) => ` · ${esc(f)}`).join('')}</span></div>
        <div class="dm-event-desc">${esc(t('visitor.card.desc', { m: rem }))}</div>
        ${vnarrHtml}
        ${vmemHtml}
        ${vtalkHtml}
        ${vtimHtml}
        ${cluesHtml}
      </div>
      <div class="dm-actions">${clipBtn}</div>
      <div class="dm-grid">${choices}</div>`;
  }

  function computeBanner(state) {
    const active = state.crisis && state.crisis.active;
    if (active) {
      const ev = getCrisisEvent(active.id);
      if (ev) {
        const level = ev.severity === 'critical' ? 'critical' : 'watch';
        const rem = Math.max(0, Math.ceil(active.deadlineClock - state.clockMin));
        return {
          level,
          title: t(`crisis.${ev.id}.name`),
          detail: crisisDesc(state, ev, active),
          clock: t('war.crisis.timeLeft', { m: rem }),
        };
      }
    }
    // S16b: a home event (knock / leak) sits on the banner as WATCH while no crisis is active.
    const home = state.home && state.home.event;
    if (home) {
      const rem = Math.max(0, Math.ceil(home.deadlineClock - state.clockMin));
      return {
        level: 'watch',
        title: t(`home.${home.kind}.name`),
        detail: homeDesc(state, home),
        clock: t('war.crisis.timeLeft', { m: rem }),
      };
    }
    // S16c: a visitor waiting at the gate sits under home events on the banner as WATCH.
    const stay = activeVisitor(state);
    if (stay) {
      const rem = Math.max(0, Math.ceil(stay.deadlineClock - state.clockMin));
      return {
        level: 'watch',
        title: t('visitor.banner.title', { name: t(`visitor.persona.${stay.visitorId}.name`) }),
        detail: visitorDesc(state, stay),
        clock: t('war.crisis.timeLeft', { m: rem }),
      };
    }
    // S20: a side event around the outpost sits under home events and visitors on the banner.
    const oe = state.outpost && state.outpost.event;
    if (oe) {
      const rem = Math.max(0, Math.ceil(oe.deadlineClock - state.clockMin));
      return {
        level: 'watch',
        title: t(`outpost.${oe.kind}.name`),
        detail: t(`outpost.${oe.kind}.desc`, { m: rem }),
        clock: t('war.crisis.timeLeft', { m: rem }),
      };
    }
    const inv = state.energy.inverter;
    const runway = computeRunway(state);
    const crit = inv.blackout || CRIT_KEYS.some((k) => isAlertActive(state, k, 360)) || runway < 2;
    const watch = !crit && (WATCH_KEYS.some((k) => isAlertActive(state, k, 360)) || state.weather.current === 'STORM');
    const level = crit ? 'critical' : watch ? 'watch' : 'clear';

    // most recent REAL alert whose condition is still latched (training log never drives the banner)
    let detail = '';
    for (const a of alertFeedAlerts(state)) {
      const st = state.alertState[a.event_key];
      if (st && st.active && state.clockMin - a.created_at <= 360) {
        detail = alertText(a, state);
        break;
      }
    }
    if (!detail) detail = t('war.banner.clearDetail');
    const title =
      level === 'critical' ? t('war.banner.critical') : level === 'watch' ? t('war.banner.watch') : t('war.banner.clear');
    const clock = level === 'critical' ? t('war.clock.crisis') : level === 'watch' ? t('war.clock.watch') : t('war.clock.standby');
    return { level, detail, title, clock };
  }

  function renderMatrix(state) {
    const active = state.crisis && state.crisis.active;
    const queueLen = (state.crisis && state.crisis.queue && state.crisis.queue.length) || 0;
    const clock = state.clockMin;
    const rem = active ? Math.max(0, Math.ceil(active.deadlineClock - clock)) : 0;
    const ev = active ? getCrisisEvent(active.id) : null;
    const home = !active ? state.home && state.home.event : null;
    const homeSig = home
      ? `|home:${home.id}|${home.step}|${home.task || ''}|${Math.max(0, Math.ceil(home.deadlineClock - clock))}|${state.home.parts}`
      : '';
    const stay = !active && !home ? activeVisitor(state) : null;
    const staySig = stay
      ? `|vis:${stay.id}|${stay.viewed ? 1 : 0}|${stay.return ? 1 : 0}|${Math.max(0, Math.ceil(stay.deadlineClock - clock))}|${cameraLive(state) ? 1 : 0}|${visitorPlaying ? 1 : 0}`
      : '';
    const oe = !active && !home && !stay ? state.outpost && state.outpost.event : null;
    const outSig = oe ? `|out:${oe.id}|${oe.category}|${Math.max(0, Math.ceil(oe.deadlineClock - clock))}` : '';
    // S26: the idle card also lists the latest home-event results — repaint when the log changes.
    const homeLog = !active && state.home && Array.isArray(state.home.log) ? state.home.log : [];
    const logSig = homeLog.length ? `|log:${homeLog.length}:${homeLog[0].id}:${homeLog[0].resolvedClock}` : '';
    // S71b: a knock cancelled by storm / heavy rain leaves a note on the standby card.
    const ckn = !active && !home && !stay && !oe ? cancelledKnocks((state.meta && state.meta.worldSeed) || 0, clock, 1, 1) : [];
    const cknSig = ckn.length ? `|ckn:${ckn[0].day}:${ckn[0].baseStartMin}:${ckn[0].reason}` : '';
    const sig = active
      ? `${getLang()}|${active.id}|${rem}|${(active.meta && active.meta.container) || ''}|${state.ops.restoreDrill.verified ? 1 : 0}|${queueLen}`
      : `${getLang()}|idle|${queueLen}${homeSig}${staySig}${outSig}${logSig}${cknSig}`;
    if (sig === lastMatrixSig) return;
    lastMatrixSig = sig;

    refs.dmNote.textContent = t('war.matrix.note');
    if (!active || !ev) {
      if (home) {
        renderHomeCard(state, home);
        return;
      }
      if (stay) {
        renderVisitorCard(state, stay);
        return;
      }
      if (oe) {
        renderOutpostCard(state, oe);
        return;
      }
      refs.dmChip.textContent = queueLen ? t('war.crisis.queued', { n: queueLen }) : t('war.clock.standby');
      refs.dmChip.className = `chip ${queueLen ? 'is-amber' : ''}`;
      // S26: latest home results (knock outcomes / leak resolutions) under the standby line.
      const logRows = homeLog.slice(0, 3)
        .map((e) => {
          const ocKey = e.outcome && hasKey(`home.outcome.${e.outcome}`) ? `home.outcome.${e.outcome}` : '';
          const chKey = e.choice && hasKey(`home.choice.${e.choice}`) ? `home.choice.${e.choice}` : '';
          const label = ocKey ? t(ocKey) : chKey ? t(chKey) : String(e.choice || '—');
          const fx = effectListText(e.effects);
          return `<div class="dm-log-row${e.outcome === 'killed' ? ' is-fatal' : ''}" data-b="dmLogRow">
            <span class="dm-log-time">${esc(fmtHM(e.resolvedClock))}</span>
            <span class="dm-log-text"><b>${esc(label)}</b>${fx ? `<span> · ${esc(fx)}</span>` : ''}</span>
          </div>`;
        })
        .join('');
      const logHtml = logRows
        ? `<div class="dm-log" data-b="dmLog"><div class="dm-log-title">${esc(t('war.home.logTitle'))}</div>${logRows}</div>`
        : '';
      const cknRow = ckn.length ? `<div class="dm-timing" data-b="knockCancelled" data-reason="${esc(ckn[0].reason)}" data-day="${ckn[0].day}">${icon('clock')}<span><b>${esc(t('timing.label'))}</b> ${esc(t(`home.knock.cancelled.${ckn[0].reason}`))}</span></div>` : '';
      refs.dmBody.innerHTML = `${logHtml}${cknRow}<div class="dm-idle">${icon('shield')}<span>${esc(t('war.matrix.idle'))}</span></div>`;
      return;
    }

    refs.dmChip.textContent = t('war.crisis.timeLeft', { m: rem });
    refs.dmChip.className = `chip is-${ev.severity === 'critical' ? 'crimson' : 'amber'} is-pulse`;
    const choices = (ev.choices || [])
      .map((c) => {
        const avail = choiceAvailability(state, active, c.id);
        const unavailable = !avail.ok;
        const icoName = CHOICE_ICONS[c.id] || 'arrow';
        const hint = unavailable ? t(avail.reason === 'no_compost' ? 'war.matrix.needCompost' : 'war.matrix.needVerified') : '';
        return `
          <button class="dm-btn ${unavailable ? 'is-disabled' : ''}" data-action="crisis-choice" data-id="${esc(c.id)}" ${unavailable ? 'disabled' : ''} title="${esc(hint)}${esc(hint ? '' : t('war.crisis.resolve'))}">
            <span class="dm-ico">${icon(icoName)}</span>
            <span class="dm-text"><span class="dm-t">${esc(t(`crisis.${ev.id}.choice.${c.id}`))}</span>${unavailable ? `<span class="dm-s">${esc(hint)}</span>` : ''}</span>
          </button>`;
      })
      .join('');
    refs.dmBody.innerHTML = `
      <div class="dm-event">
        <div class="dm-event-name">${esc(t(`crisis.${ev.id}.name`))}</div>
        <div class="dm-event-desc">${esc(crisisDesc(state, ev, active))}</div>
      </div>
      <div class="dm-grid">${choices}</div>`;
  }

  function updateBanner(state) {
    const b = computeBanner(state);
    const level = b.level;
    const detail = b.detail;
    const title = b.level && b.title ? b.title : level === 'critical' ? t('war.banner.critical') : level === 'watch' ? t('war.banner.watch') : t('war.banner.clear');
    const clock = b.level && b.clock ? b.clock : level === 'critical' ? t('war.clock.crisis') : level === 'watch' ? t('war.clock.watch') : t('war.clock.standby');
    const key = `${level}|${detail}|${title}|${clock}|${getLang()}`;
    if (key === lastBannerKey) return;
    lastBannerKey = key;
    refs.banner.className = `crisis-banner ${level === 'critical' ? 'is-critical' : level === 'watch' ? 'is-watch' : ''}`;
    refs.bannerTitle.textContent = title;
    refs.bannerDetail.textContent = detail;
    refs.bannerClock.textContent = clock;
  }

  function renderFanout(state) {
    const all = alertFeedAlerts(state);
    const alerts = all.slice(0, 14);
    const sig = `${all.length}|${alerts[0]?.id || ''}|${alerts[alerts.length - 1]?.id || ''}|${getLang()}`;
    if (sig === lastFanSig) return;
    lastFanSig = sig;
    refs.fanCount.textContent = String(all.length);
    if (!alerts.length) {
      refs.fanList.innerHTML = `<div class="empty">${icon('inbox')}<span>${esc(t('war.fanout.empty'))}</span></div>`;
      return;
    }
    refs.fanList.innerHTML = alerts
      .map((a) => {
        const sent = a.suppressed
          ? `<span class="alert-supp">${esc(t('common.suppressed'))}</span>`
          : `<span class="alert-sent">${esc(t('common.sent'))}</span>`;
        return `
        <div class="alert-row sev-${a.severity}">
          <div class="alert-when"><b>D${dayOf(a.created_at)}</b>${fmtHM(a.created_at)}</div>
          <div class="alert-main">
            <div class="alert-title">${esc(alertText(a, state))}</div>
            <div class="alert-meta">
              <span class="ch-badge ${a.channel}">${esc(a.channel)}</span>
              ${sent}
              <span>· ${esc(a.event_key)}</span>
            </div>
          </div>
        </div>`;
      })
      .join('');
  }

  /**
   * S15c: CAM-01 event chip + camera log ticker. Both come from the pure deterministic
   * schedule in src/camera.js (worldSeed + clock) — nothing is persisted or simulated here.
   */
  function renderCamLog(state) {
    const live = cameraLive(state);
    const ws = (state.meta && state.meta.worldSeed) || 0;
    const clock = state.clockMin;
    const ev = live ? camEventAt(ws, clock) : null;
    const done = camTicker(ws, clock, 4);
    // S71b: cancelled visits (storm / heavy rain past cutoff) join the ticker with their reason.
    const canc = cancelledVisits(ws, clock, 2, 2);
    const doneRows = done.map((e) => ({ ...e, cancelled: false })).concat(
      canc.map((c) => ({ id: `cancel:${c.day}:${c.baseStartMin}`, kind: 'visitor', day: c.day, startMin: c.baseStartMin, endMin: c.endMin, startAbs: (c.day - 1) * 1440 + c.baseStartMin, endAbs: c.endAbs, cancelled: true, reason: c.reason }))
    ).sort((a, b) => b.endAbs - a.endAbs).slice(0, 4);
    const sig = `${getLang()}|${live ? 1 : 0}|${clock}|${ev ? ev.id : ''}|${doneRows.map((e) => `${e.id}:${e.cancelled ? e.reason : e.weatherShift || ''}`).join(',')}`;
    if (sig === lastCamSig) return;
    lastCamSig = sig;

    if (ev) {
      refs.camEventChip.className = `chip cam-event-chip is-${ev.kind === 'intruder' ? 'crimson' : 'amber'} is-pulse`;
      refs.camEventChip.textContent = t(`war.cam.event.${ev.kind}`);
      refs.camEventChip.dataset.kind = ev.kind;
      refs.camEventChip.classList.remove('hidden');
    } else {
      refs.camEventChip.className = 'chip cam-event-chip hidden';
      refs.camEventChip.textContent = '';
      delete refs.camEventChip.dataset.kind;
    }

    const rows = [];
    if (ev) {
      rows.push(
        `<span class="cam-tick is-live ${ev.kind === 'intruder' ? 'is-intruder' : 'is-amber'}" data-kind="${esc(ev.kind)}"><i class="cam-tick-dot"></i>${esc(t('war.cam.ticker.live'))} · <b>${esc(t(`war.cam.event.${ev.kind}`))}</b></span>`
      );
    }
    for (const e of doneRows) {
      if (rows.length >= 4) break;
      const delayed = !e.cancelled && e.kind === 'visitor' && e.weatherShift === 'heavy_rain';
      const note = e.cancelled
        ? `<span class="cam-tick-note is-cancelled" data-cancelled="${esc(e.reason)}">${esc(t(e.reason === 'storm' ? 'war.cam.ticker.cancelled' : 'war.cam.ticker.cancelledHeavy'))}</span>`
        : delayed ? `<span class="cam-tick-note" data-delay="45">${esc(t('war.cam.ticker.delayed', { m: 45 }))}</span>` : '';
      const attrs = `${e.kind === 'intruder' ? ' is-intruder' : ''}${e.cancelled ? ' is-cancelled' : ''}`;
      rows.push(`<span class="cam-tick${attrs}" data-kind="${esc(e.kind)}"${e.cancelled ? ` data-cancelled="${esc(e.reason)}"` : ''}${delayed ? ' data-delay="45"' : ''}><em>D${e.day} ${fmtHM((e.day - 1) * 1440 + e.startMin)}</em><b>${esc(t(`war.cam.event.${e.kind}`))}</b>${note}</span>`);
    }
    const label = `<span class="cam-tick-label">${esc(t('war.cam.log'))}</span>`;
    refs.camTicker.innerHTML = label + (rows.length ? rows.join('') : `<span class="cam-tick is-empty">${esc(t('war.cam.ticker.empty'))}</span>`);
  }

  /** Toggle OPERATIONS / CYBER DEFENSE sub-view + live posture chip on the switch. */
  function updateView(state) {
    const view = state.settings.warView === 'cyber' ? 'cyber' : 'ops';
    const posture = computePosture(state.cyber && state.cyber.defenses);
    const sig = `${getLang()}|${view}|${posture.grade}|${posture.score}`;
    if (sig === lastViewSig) return;
    lastViewSig = sig;
    refs.opsView.classList.toggle('hidden', view !== 'ops');
    refs.cyberView.classList.toggle('hidden', view !== 'cyber');
    container.dataset.warView = view;
    for (const [btn, id] of [[refs.viewBtnOps, 'ops'], [refs.viewBtnCyber, 'cyber']]) {
      const on = view === id;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    refs.cyberMini.textContent = t('war.subnav.cyberMini', { grade: posture.grade, score: posture.score });
    refs.cyberMini.className = `chip war-cyber-mini is-${postureTone(posture.score)}`;
  }

  function update(state) {
    const E = state.energy;
    const B = E.battery;
    const inv = E.inverter;
    const ops = state.ops;
    const camOn = E.relays.CAMERAS.on && !inv.blackout;

    updateView(state);
    updateBanner(state);

    // ── S18b: drop the vision selection/mode whenever analysis becomes impossible ──
    if (!readyNow(state)) resetVision();
    if (state.settings.warView === 'cyber') hideVisionToast();
    else syncVisionToast(state);

    // ── CCTV HUD ──
    refs.camChip.className = `chip ${camOn ? 'is-emerald is-pulse' : 'is-crimson'}`;
    refs.camChipText.textContent = camOn ? t('war.cctv.live') : t('war.cctv.standby');
    renderCamPicker();
    const camCur = cameraById(camId);
    refs.cctvClock.textContent = `${camCur.id} · DAY ${String(dayOf(state.clockMin)).padStart(2, '0')} ${fmtHM(state.clockMin)}`;
    if (refs.cctvZone) refs.cctvZone.textContent = `${camCur.id} · ${t(`cam.zone.${camCur.zone}`)}`;
    const daylight = isDaylightClock(state.clockMin);
    const effMode = effectiveCamMode(camMode, daylight);
    lastClip = camOn ? camLastClip((state.meta && state.meta.worldSeed) || 0, state.clockMin) : null;
    if (!lastClip) camPlaying = false;
    // S16c: active visitor stay + its arrival clip playback (view-only state, never saved).
    const stayNow = activeVisitor(state);
    if (stayNow && stayNow.id !== lastVisitorPlayId) {
      lastVisitorPlayId = stayNow.id;
      visitorPlaying = false;
    }
    if (!stayNow || !camOn) visitorPlaying = false;
    const visitorClipOn = visitorPlaying && !!stayNow && camOn;
    const anyPlayback = (camPlaying && !!lastClip) || visitorClipOn;
    const subKey =
      effMode === 'THERMAL'
        ? 'war.cctv.subThermal'
        : effMode === 'NV'
          ? 'war.cctv.subNight'
          : effMode === 'PATROL'
            ? 'war.cctv.subPatrol'
            : daylight
              ? 'war.cctv.subDay'
              : 'war.cctv.subNight';
    refs.cctvSub.textContent = t(visitorClipOn ? 'war.cctv.subVisitorClip' : camPlaying && lastClip ? 'war.cctv.subPlayback' : subKey);
    refs.camModeBtn.textContent = t(`war.cctv.camMode.${camMode.toLowerCase()}`);
    refs.camModeBtn.dataset.camMode = camMode;
    refs.cctvWrap.dataset.camMode = effMode;
    if (document.documentElement.dataset.camMode !== effMode) document.documentElement.dataset.camMode = effMode;
    refs.cctvWrap.classList.toggle('is-playback', anyPlayback);
    refs.cctvWrap.classList.toggle('is-visitor-clip', visitorClipOn);
    // S20: show the scrubber whenever a clip is replaying; hide it on live view.
    if (refs.clipSeek) {
      refs.clipSeek.hidden = !anyPlayback;
      refs.clipSeek.classList.toggle('hidden', !anyPlayback);
      refs.clipSeek.setAttribute('aria-label', t('war.cam.playback.seek'));
      refs.clipSeek.title = t('war.cam.playback.seek');
    }
    const crisisId = state.crisis && state.crisis.active ? state.crisis.active.id : null;
    const clipWhen = lastClip ? `D${lastClip.day} ${fmtHM((lastClip.day - 1) * 1440 + lastClip.startMin)}` : '';
    const clipKind = lastClip ? t(`war.cam.event.${lastClip.kind}`) : '';
    const stayWhen = stayNow ? `D${stayNow.day} ${fmtHM(stayNow.startClock)}` : '';
    refs.cctvMode.textContent = visitorClipOn && stayNow
      ? t('war.cctv.modeVisitorClip', { when: stayWhen })
      : camPlaying && lastClip
      ? t('war.cctv.modePlayback', { when: clipWhen, kind: clipKind })
      : crisisId
        ? t(`war.cctv.modeCrisis.${crisisId}`)
        : effMode === 'THERMAL'
          ? t('war.cctv.modeThermal')
          : effMode === 'NV'
            ? t('war.cctv.modeNight')
            : effMode === 'PATROL'
              ? t('war.cctv.modePatrol')
              : t('war.cctv.modeDay');
    refs.cctvMode.classList.toggle('is-alert', !!crisisId && !anyPlayback);
    refs.camPlayBtn.textContent = t(camPlaying ? 'war.cam.playback.stop' : 'war.cam.playback.btn');
    refs.camPlayBtn.className = `chip cam-play-btn${camPlaying ? ' is-active is-amber' : ''}${lastClip ? '' : ' is-off'}`;
    refs.camPlayBtn.dataset.clip = lastClip ? lastClip.kind : '';
    refs.camPlayBtn.dataset.playing = camPlaying ? '1' : '0';
    refs.cctvRec.textContent = camOn ? t('war.cctv.rec') : t('war.cctv.noSignal');
    refs.cctvRec.classList.toggle('is-rec', camOn);
    refs.cctvVision.textContent = t('war.cctv.vision', {
      s: t(ops.containers.VISION.status === 'ACTIVE' ? 'status.ACTIVE' : 'status.IDLE'),
    });
    // S16c: clip description overlay (DOM) — only once the arrival clip was actually reviewed.
    const showDesc = !!(stayNow && stayNow.viewed && camOn);
    refs.clipDesc.classList.toggle('hidden', !showDesc);
    const descSig = showDesc ? `${getLang()}|${stayNow.id}|${visitorCluesSeen(stayNow).join(',')}` : '';
    if (descSig !== lastClipDescSig) {
      lastClipDescSig = descSig;
      if (showDesc) {
        refs.clipDesc.innerHTML =
          `<b>${esc(t('war.cctv.clipDesc'))}</b>` +
          stayNow.clues.map((c) => `<span data-clue="${esc(c.id)}">${esc(t(`visitor.clue.${c.id}`))}</span>`).join('');
        refs.clipDesc.dataset.visitor = stayNow.visitorId;
        refs.clipDesc.dataset.clues = visitorCluesSeen(stayNow).join(',');
      } else {
        refs.clipDesc.innerHTML = '';
        delete refs.clipDesc.dataset.visitor;
        delete refs.clipDesc.dataset.clues;
      }
    }
    refs.cctvMsg.classList.toggle('hidden', camOn);

    // ── metrics ──
    if (inv.blackout) {
      refs.mPower.textContent = t('war.metric.powerBlackout');
      refs.mPower.className = 'mini-value c-crimson';
      refs.mPowerSub.textContent = t('war.metric.powerSafeSub', { soc: Math.round(B.soc) });
    } else if (E.netW < -1) {
      const capWh = C.energyCapacityKwh * 1000 * (B.soh / 100);
      const hours = Math.max(0, ((B.soc - C.blackoutSocPct) / 100) * capWh / -E.netW);
      const h = Math.floor(hours);
      const m = Math.round((hours - h) * 60);
      refs.mPower.textContent = t('war.metric.powerHm', { h, m });
      refs.mPower.className = `mini-value ${hours < 2 ? 'c-crimson' : hours < 6 ? 'c-amber' : 'c-cyan'}`;
      refs.mPowerSub.textContent = t('war.metric.powerSub', { w: Math.round(-E.netW) });
    } else {
      refs.mPower.textContent = t('war.metric.powerSafe');
      refs.mPower.className = `mini-value ${E.netW > 20 ? 'c-emerald' : 'c-cyan'}`;
      refs.mPowerSub.textContent = t('war.metric.powerSafeSub', { soc: Math.round(B.soc) });
    }
    const runway = computeRunway(state);
    refs.mRunway.textContent = `${runway.toFixed(1)}d`;
    refs.mRunway.className = `mini-value ${runway < 7 ? 'c-crimson' : runway < 14 ? 'c-amber' : 'c-emerald'}`;
    refs.mHealth.textContent = `${ops.sysHealthPct}%`;
    refs.mHealth.className = `mini-value ${ops.sysHealthPct >= 80 ? 'c-emerald' : ops.sysHealthPct >= 55 ? 'c-amber' : 'c-crimson'}`;
    refs.mHealthSub.textContent = t('war.metric.healthSub', { u: ops.uptimePct });

    // ── decision matrix + fanout + crisis log ──
    renderMatrix(state);
    renderFanout(state);
    renderCrisisLog(state);
    renderCamLog(state);

    // ── cyber-defense sub-view (DOM refs stay cached while hidden) ──
    cyber.update(state);
  }

  /** Per-animation-frame hook: CCTV on OPERATIONS, procedural Sentinel Grid on CYBER DEFENSE. */
  function frame(state, nowMs) {
    if (state.settings.warView === 'cyber') {
      cyber.frame(state, nowMs);
      return;
    }
    const rect = refs.cctv.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;
    // S16a: ▶ CLIP — replay the latest finished event in the same canvas (loop, ~3–9 s real time).
    // S16c: a visitor's arrival clip takes priority while it is being played (loops ~3.6 s).
    const opt = { vision, cam: camId }; // P4C: paint the selected camera's vantage
    const stay = activeVisitor(state);
    let clipProgress = null;
    if (visitorPlaying && stay && cameraLive(state)) {
      // S20: the scrubber sets clipPosP / clipPosT0; reduced motion holds the frame until scrubbed.
      const progress = clipProgressAt(VISITOR_CLIP_MS, nowMs);
      clipProgress = progress;
      const ev = {
        id: stay.id,
        kind: 'visitor',
        day: stay.day,
        startMin: stay.startMin,
        endMin: stay.endMin,
        durMin: stay.durMin,
        rare: stay.rare,
        visitorId: stay.visitorId,
        trait: stay.trait,
        intent: stay.intent,
        clues: stay.clues,
        return: stay.return,
        startAbs: (stay.day - 1) * 1440 + stay.startMin,
        endAbs: (stay.day - 1) * 1440 + stay.endMin,
      };
      opt.clip = { ev, progress };
    } else if (camPlaying && lastClip) {
      const span = Math.max(1, lastClip.endMin - lastClip.startMin);
      const playMs = Math.max(3200, Math.min(9000, span * 260));
      const progress = clipProgressAt(playMs, nowMs);
      clipProgress = progress;
      opt.clip = { ev: lastClip, progress: progress };
    }
    syncClipSlider(clipProgress);
    drawCctv(refs.cctv, state, nowMs, getCanvasTheme(), camMode, opt);
  }

  // ── S20: clip scrubber helpers (view-only UI state) ──
  function resetClipPos() {
    clipPosP = reducedMotion() ? 0.55 : 0;
    clipPosT0 = performance.now();
    clipScrubP = clipPosP;
    clipDragging = false;
  }

  function clipProgressAt(playMs, nowMs) {
    if (clipDragging) return Math.max(0, Math.min(1, clipScrubP));
    const p = reducedMotion() ? clipPosP : clipPosP + Math.max(0, nowMs - clipPosT0) / Math.max(1, playMs);
    return ((p % 1) + 1) % 1;
  }

  function syncClipSlider(progress) {
    const el = refs.clipSeek;
    if (!el) return;
    const on = typeof progress === 'number' && Number.isFinite(progress);
    if (!on) {
      if (!el.hidden) el.hidden = true;
      el.classList.add('hidden');
      return;
    }
    if (el.hidden) el.hidden = false;
    el.classList.remove('hidden');
    const p = Math.max(0, Math.min(1, progress));
    if (!clipDragging) el.value = String(Math.round(p * 1000));
    el.style.setProperty('--p', `${(p * 100).toFixed(1)}%`);
    el.setAttribute('aria-valuetext', t('war.cam.playback.seekPct', { p: Math.round(p * 100) }));
  }

  function sliderProgress() {
    return Math.max(0, Math.min(1, Number(refs.clipSeek && refs.clipSeek.value) / 1000 || 0));
  }

  function onClipPointerDown() {
    clipDragging = true;
    clipScrubP = sliderProgress();
  }

  function onClipInput() {
    const p = sliderProgress();
    clipScrubP = p;
    if (!clipDragging) {
      clipPosP = p;
      clipPosT0 = performance.now();
    }
    if (refs.clipSeek) refs.clipSeek.style.setProperty('--p', `${(p * 100).toFixed(1)}%`);
  }

  function onClipDragEnd() {
    if (!clipDragging) return;
    clipDragging = false;
    clipPosP = clipScrubP;
    clipPosT0 = performance.now();
  }

  function onClipChange() {
    // change fires on release (mouse / touch) or right after keyboard / track clicks; it always commits.
    clipDragging = false;
    const p = sliderProgress();
    clipPosP = p;
    clipPosT0 = performance.now();
    clipScrubP = p;
  }

  return {
    update,
    frame,
    /** S18b: entering WAR-ROOM opens the AI VISION toast (if the camera feed is live). */
    onEnter(state) {
      resetVision();
      showVisionToast(state);
    },
    /** S18b: leaving WAR-ROOM clears the local analysis state and dismisses the toast. */
    onLeave() {
      resetVision();
      hideVisionToast();
    },
    /** S18b QA/debug: the exact bar/buttons/targets/view the last frame drew (read-only snapshot). */
    visionLayout() {
      return vision.layout;
    },
    cycleCamMode() {
      camMode = nextCamMode(camMode);
    },
    /** P4C: switch the live feed to another perimeter camera (view-only, never saved). */
    pickCamera(id) {
      const next = cameraById(id).id;
      if (next === camId) return false;
      camId = next;
      return true;
    },
    cycleCamPlayback() {
      if (!lastClip) return false;
      visitorPlaying = false;
      camPlaying = !camPlaying;
      camPlayT0 = performance.now();
      if (camPlaying) resetClipPos();
      return true;
    },
    /** S16c: start / stop the active visitor's arrival clip. Returns 'play' | 'stop' | 'none'. */
    cycleVisitorClip(state) {
      const stay = activeVisitor(state);
      if (!stay || !cameraLive(state)) return 'none';
      if (visitorPlaying) {
        visitorPlaying = false;
        return 'stop';
      }
      camPlaying = false;
      visitorPlaying = true;
      visitorPlayT0 = performance.now();
      resetClipPos();
      return 'play';
    },
  };
}
