// src/main.js — boot, fixed-step game loop, delegated actions, keyboard shortcuts,
// autosave, and the bridge from simulation events → UI toasts/audio/modals.

import { loadSeed } from './seed.js';
import { loadRaw, saveState, clearSave } from './store.js';
import { createInitialState, hydrateState, summarizeRun } from './state.js';
import { setLang, t, hasKey } from './i18n.js';
import {
  stepMinute,
  toggleRelay,
  setManualOverride,
  setAiTier,
  harvestPlot,
  replantPlot,
  applyCompost,
  startCompostBatch,
  buyFeed,
  rest6h,
  meditate,
  studySkill,
  waterPlot,
} from './simulation.js';
import { setRuleEnabled } from './rules.js';
import { resolveCrisis } from './events.js';
import { runRestoreDrill } from './ops.js';
import { AudioEngine } from './audio.js';
import { createShell, TABS } from './ui/shell.js';
import { createCommand } from './ui/command.js';
import { createEnergy } from './ui/energy.js';
import { createFarm } from './ui/farm.js';
import { createWarRoom } from './ui/warRoom.js';
import { createAi } from './ui/ai.js';
import { createLifeOps } from './ui/lifeOps.js';
import { esc } from './ui/dom.js';

const TAB_FACTORIES = {
  command: createCommand,
  energy: createEnergy,
  farm: createFarm,
  warroom: createWarRoom,
  ai: createAi,
  life: createLifeOps,
};

let seed = null;
let state = null;
let shell = null;
let audio = null;
let modules = {};
let activeTab = 'command';
let dirty = true;
let lastSpeed = 1;
let acc = 0;
let lastFrame = 0;
let lastAutosave = 0;
let lastCritSound = 0;
let realMsPerMin = 280;
let booted = false;
let modalKind = null; // 'end' | 'confirm' | null — the end-of-run modal cannot be dismissed without a choice
let pendingConfirm = null; // { action, args } re-run after the player confirms an important command

function openConfirm({ titleKey, descKey, confirmLabelKey, confirmAction, confirmArgs = [] }) {
  if (!shell) return;
  modalKind = 'confirm';
  pendingConfirm = { action: confirmAction, args: confirmArgs };
  shell.openModal({
    kicker: t('modal.defeat.kicker'),
    title: t(titleKey),
    desc: t(descKey),
    tone: 'critical',
    actions: [
      { label: t('modal.btn.cancel'), action: 'close-modal', kind: 'btn-ghost' },
      { label: t(confirmLabelKey), action: 'confirm-pending', kind: 'btn-primary' },
    ],
  });
}

// ── persistence ────────────────────────────────────────────────────────────────
function saveNow() {
  if (!state) return;
  saveState(state);
}

// ── UI build / refresh ─────────────────────────────────────────────────────────
function buildUI() {
  const lang = state.settings.lang;
  document.documentElement.lang = lang;
  document.documentElement.dataset.lang = lang;

  shell = createShell({ actions });
  modules = {};
  const ctx = { seed, actions, audio };
  for (const tab of TABS) {
    const section = document.getElementById(`tab-${tab.id}`);
    if (!section || !TAB_FACTORIES[tab.id]) continue;
    modules[tab.id] = TAB_FACTORIES[tab.id](section, ctx);
  }
  shell.setActiveTab(activeTab);
  refresh();
}

function refresh() {
  if (!shell || !state) return;
  shell.update(state);
  const mod = modules[activeTab];
  if (mod) mod.update(state);
}

function updateAll() {
  if (!state) return;
  if (shell) shell.update(state);
  for (const id of Object.keys(modules)) modules[id].update(state);
}

function setTab(id) {
  if (!TAB_FACTORIES[id] || id === activeTab) return;
  activeTab = id;
  if (shell) shell.setActiveTab(id);
  const mod = modules[id];
  if (mod) mod.update(state);
  dirty = true;
}

// ── end-game modal ─────────────────────────────────────────────────────────────
function showEndModal() {
  if (!shell) return;
  modalKind = 'end';
  const s = summarizeRun(state);
  // Victory fires at the first tick after 90 full days (00:00 of Day 91); the run is still "Day 90".
  const shownDay = state.status === 'victory' ? Math.min(s.day, seed.constants.victoryDay) : s.day;
  const stats = [
    { label: t('modal.stat.day'), value: `D${shownDay}`, cls: 'c-cyan' },
    { label: t('modal.stat.runway'), value: `${s.runwayDays.toFixed(1)}d`, cls: s.runwayDays >= 30 ? 'c-emerald' : s.runwayDays < 7 ? 'c-crimson' : 'c-amber' },
    { label: t('modal.stat.harvests'), value: String(s.harvests) },
    { label: t('modal.stat.ruleFires'), value: String(s.ruleFires) },
    { label: t('modal.stat.alerts'), value: String(s.alertsSent) },
    { label: t('modal.stat.spoil'), value: `${s.spoilagePct}%`, cls: s.spoilagePct > 0 ? 'c-amber' : 'c-emerald' },
  ];
  if (state.status === 'victory') {
    shell.openModal({
      kicker: t('modal.victory.kicker'),
      title: t('modal.victory.title'),
      desc: t('modal.victory.desc'),
      tone: 'victory',
      stats,
      actions: [
        { label: t('modal.btn.newGame'), action: 'new-game', kind: 'btn-ghost' },
        { label: t('modal.btn.endless'), action: 'endless', kind: 'btn-primary' },
      ],
    });
  } else if (state.status === 'defeat') {
    const reason = state.defeatReason || 'SYSTEM_COLLAPSE';
    shell.openModal({
      kicker: t('modal.defeat.kicker'),
      title: t('modal.defeat.title'),
      desc: `${t(`defeat.${reason}`)} — ${t('modal.defeat.desc')}`,
      tone: 'critical',
      stats,
      actions: [{ label: t('modal.btn.newGame'), action: 'new-game', kind: 'btn-danger' }],
    });
  }
}

// ── simulation events → audio / toasts / modals ────────────────────────────────
function processEvents(events) {
  if (!events || !events.length) return;
  dirty = true;
  for (const ev of events) {
    switch (ev.type) {
      case 'alert': {
        const sev = ev.alert?.severity || 'info';
        const key = ev.alert?.event_key || '';
        if (key.startsWith('STORM_START')) audio.play('thunder');
        else if (key.startsWith('RAIN_START')) audio.play('rain');
        else if (sev === 'critical') {
          const now = performance.now();
          if (now - lastCritSound > 1500) {
            lastCritSound = now;
            audio.play('critical');
          }
        } else if (sev === 'warn') audio.play('warn');
        else audio.play('info');
        break;
      }
      case 'relay':
        audio.play('relay');
        break;
      case 'sound':
        audio.play(ev.name);
        break;
      case 'toast': {
        const k = `toast.${ev.code}`;
        if (shell) shell.toast(hasKey(k) ? t(k) : String(ev.code), 'warn');
        audio.play('warn');
        break;
      }
      case 'system': {
        if (ev.code === 'victory') {
          audio.play('backupArpeggio');
          showEndModal();
        } else if (ev.code === 'defeat') {
          audio.play('critical');
          showEndModal();
        } else if (ev.code === 'level_up') {
          audio.play('levelup');
          if (shell) shell.toast(t('toast.level_up', { skill: hasKey(`skill.${ev.skill}`) ? t(`skill.${ev.skill}`) : ev.skill }), 'info');
        } else if (ev.code === 'operator_level_up') {
          audio.play('levelup');
          if (shell) shell.toast(t('toast.operator_level_up', { lv: ev.level }), 'info');
        }
        break;
      }
      default:
        break;
    }
  }
}

// ── actions (delegated from data-action attributes) ────────────────────────────
function togglePause() {
  if (state.settings.speed === 0) {
    state.settings.speed = lastSpeed || 1;
  } else {
    lastSpeed = state.settings.speed;
    state.settings.speed = 0;
  }
  audio.play('click');
  dirty = true;
}

function confirmNewGame() {
  const keepLang = state.settings.lang;
  const keepMuted = state.settings.muted;
  clearSave();
  state = createInitialState(seed);
  state.settings.lang = keepLang;
  state.settings.muted = keepMuted;
  state.settings.speed = 1;
  setLang(keepLang);
  audio.setMuted(keepMuted);
  lastSpeed = 1;
  acc = 0;
  modalKind = null;
  if (shell) shell.closeModal();
  buildUI();
  saveNow();
  audio.play('click');
}

const actions = {
  setSpeed(v) {
    const n = Number(v);
    if (![0, 1, 2, 4].includes(n)) return;
    if (n > 0) lastSpeed = n;
    state.settings.speed = n;
    audio.play('click');
    dirty = true;
    saveNow();
  },
  togglePause() {
    togglePause();
    saveNow();
  },
  toggleMute() {
    state.settings.muted = !state.settings.muted;
    audio.setMuted(state.settings.muted);
    audio.play('click');
    dirty = true;
    saveNow();
  },
  setLang(lang) {
    if (!['th', 'en'].includes(lang) || state.settings.lang === lang) return;
    state.settings.lang = lang;
    setLang(lang);
    audio.play('click');
    buildUI();
    saveNow();
  },
  setTab(id) {
    setTab(id);
  },
  toggleRelay(key) {
    const res = toggleRelay(state, seed, key);
    if (!res.ok) {
      const k = `toast.relay_${res.reason}`;
      if (shell) shell.toast(hasKey(k) ? t(k) : res.reason, 'warn');
      audio.play('warn');
      if (res.reason === 'locked' || res.reason === 'cooldown') {
        // attempts were recorded; still refresh lock hints
        shell.update(state);
      }
      return;
    }
    processEvents(res.events);
    dirty = true;
    saveNow();
  },
  setOverride(bypassConfirm = false) {
    const on = !state.energy.inverter.manualOverride;
    if (on && !bypassConfirm) {
      audio.play('click');
      openConfirm({
        titleKey: 'modal.confirm.override.title',
        descKey: 'modal.confirm.override.desc',
        confirmLabelKey: 'modal.confirm.override.btn',
        confirmAction: 'setOverride',
        confirmArgs: [true],
      });
      return;
    }
    pendingConfirm = null;
    modalKind = null;
    if (shell) shell.closeModal();
    const ev = setManualOverride(state, seed, on);
    audio.play('relay');
    processEvents(ev);
    dirty = true;
    saveNow();
  },
  toggleRule(id) {
    const rule = state.rules.find((r) => r.id === id);
    if (!rule) return;
    const ev = setRuleEnabled(state, rule.id, !rule.enabled);
    audio.play('relay');
    processEvents(ev);
    dirty = true;
    saveNow();
  },
  addRule() {
    if (shell) shell.toast(t('toast.phase3'), 'info');
    audio.play('click');
  },
  harvest(id) {
    processEvents(harvestPlot(state, seed, id));
    dirty = true;
    saveNow();
  },
  replant(id) {
    processEvents(replantPlot(state, seed, id));
    dirty = true;
    saveNow();
  },
  applyCompost(id) {
    processEvents(applyCompost(state, seed, id));
    dirty = true;
    saveNow();
  },
  startCompost() {
    processEvents(startCompostBatch(state, seed));
    dirty = true;
    saveNow();
  },
  buyFeed() {
    processEvents(buyFeed(state, seed));
    dirty = true;
    saveNow();
  },
  setAiTier(id) {
    processEvents(setAiTier(state, seed, id));
    dirty = true;
    saveNow();
  },
  rest() {
    processEvents(rest6h(state, seed));
    dirty = true;
    saveNow();
  },
  meditate() {
    processEvents(meditate(state, seed));
    dirty = true;
    saveNow();
  },
  study() {
    processEvents(studySkill(state, seed));
    dirty = true;
    saveNow();
  },
  water(id) {
    processEvents(waterPlot(state, seed, id));
    dirty = true;
    saveNow();
  },
  runDrill() {
    processEvents(runRestoreDrill(state, seed));
    dirty = true;
    saveNow();
  },
  crisisChoice(id) {
    const res = resolveCrisis(state, seed, id);
    if (!res.ok) {
      if (shell) shell.toast(t('war.matrix.needVerified'), 'warn');
      audio.play('warn');
      return;
    }
    audio.play('click');
    processEvents(res.events);
    dirty = true;
    saveNow();
  },
  goto(tab) {
    setTab(tab);
    audio.play('click');
  },
  newGame() {
    if (!shell) return;
    audio.play('click');
    modalKind = 'confirm';
    shell.openModal({
      kicker: t('modal.defeat.kicker'),
      title: t('modal.confirm.title'),
      desc: t('modal.confirm.desc'),
      tone: 'critical',
      actions: [
        { label: t('modal.btn.cancel'), action: 'close-modal', kind: 'btn-ghost' },
        { label: t('modal.confirm.btn'), action: 'confirm-new-game', kind: 'btn-danger' },
      ],
    });
  },
  closeModal() {
    if (!shell) return;
    pendingConfirm = null;
    if (modalKind === 'confirm') {
      // Cancel returns to the end-of-run modal (the run is still over).
      shell.closeModal();
      modalKind = null;
      if (state && state.status !== 'playing') showEndModal();
    } else if (modalKind === 'end') {
      // Backdrop / Esc must not leave a finished run without any way to start over.
      return;
    } else {
      shell.closeModal();
    }
  },
  confirmNewGame() {
    confirmNewGame();
  },
  confirmPending() {
    const p = pendingConfirm;
    pendingConfirm = null;
    modalKind = null;
    if (shell) shell.closeModal();
    if (!p) return;
    if (typeof actions[p.action] === 'function') actions[p.action](...(p.args || []));
  },
  endless() {
    state.endless = true;
    state.status = 'playing';
    state.defeatReason = null;
    acc = 0;
    modalKind = null;
    if (shell) shell.closeModal();
    audio.play('levelup');
    dirty = true;
    saveNow();
  },
};

function dispatchClick(action, el) {
  switch (action) {
    case 'set-speed':
      actions.setSpeed(el.dataset.speed);
      break;
    case 'toggle-mute':
      actions.toggleMute();
      break;
    case 'set-lang':
      actions.setLang(el.dataset.lang);
      break;
    case 'set-tab':
      actions.setTab(el.dataset.tab);
      break;
    case 'goto-tab':
      actions.goto(el.dataset.tab);
      break;
    case 'toggle-relay':
      actions.toggleRelay(el.dataset.key);
      break;
    case 'set-override':
      actions.setOverride();
      break;
    case 'toggle-rule':
      actions.toggleRule(el.dataset.id);
      break;
    case 'add-rule':
      actions.addRule();
      break;
    case 'harvest':
      actions.harvest(el.dataset.id);
      break;
    case 'replant':
      actions.replant(el.dataset.id);
      break;
    case 'apply-compost':
      actions.applyCompost(el.dataset.id);
      break;
    case 'start-compost':
      actions.startCompost();
      break;
    case 'buy-feed':
      actions.buyFeed();
      break;
    case 'set-ai-tier':
      actions.setAiTier(el.dataset.id);
      break;
    case 'rest':
      actions.rest();
      break;
    case 'meditate':
      actions.meditate();
      break;
    case 'study':
      actions.study();
      break;
    case 'water':
      actions.water(el.dataset.id);
      break;
    case 'run-drill':
      actions.runDrill();
      break;
    case 'crisis-choice':
      actions.crisisChoice(el.dataset.id);
      break;
    case 'confirm-pending':
      actions.confirmPending();
      break;
    case 'new-game':
      actions.newGame();
      break;
    case 'close-modal':
      actions.closeModal();
      break;
    case 'confirm-new-game':
      actions.confirmNewGame();
      break;
    case 'endless':
      actions.endless();
      break;
    default:
      break;
  }
}

// ── event wiring ───────────────────────────────────────────────────────────────
document.addEventListener('click', (e) => {
  const el = e.target.closest ? e.target.closest('[data-action]') : null;
  if (!el || !booted) return;
  const action = el.dataset.action;
  if (action === 'modal-backdrop') {
    if (e.target === el) actions.closeModal();
    return;
  }
  dispatchClick(action, el);
});

document.addEventListener('keydown', (e) => {
  if (!booted) return;
  const target = e.target;
  const isTyping = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
  if (isTyping) return;

  if (e.key === 'Escape') {
    if (shell && shell.isModalOpen()) {
      actions.closeModal();
      e.preventDefault();
    }
    return;
  }
  if (shell && shell.isModalOpen()) return;

  // SVG relay rows are focusable role=button
  if ((e.key === 'Enter' || e.key === ' ') && target && target.closest && target.closest('.relay-row')) {
    e.preventDefault();
    actions.toggleRelay(target.closest('.relay-row').dataset.key);
    return;
  }
  if (e.code === 'Space') {
    if (target && target.tagName === 'BUTTON') return; // let the focused button activate
    e.preventDefault();
    actions.togglePause();
    return;
  }
  if (e.key >= '1' && e.key <= '6' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const tab = TABS[Number(e.key) - 1];
    if (tab) actions.setTab(tab.id);
  }
});

function unlockAudio() {
  if (audio) audio.unlock();
}
document.addEventListener('pointerdown', unlockAudio, { capture: true });
document.addEventListener('keydown', unlockAudio, { capture: true });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveNow();
  lastFrame = 0;
});
window.addEventListener('beforeunload', saveNow);
window.addEventListener('resize', () => {
  dirty = true;
});

// ── fixed-step loop ────────────────────────────────────────────────────────────
function loop(now) {
  requestAnimationFrame(loop);
  if (!booted || !state) return;
  const dt = lastFrame ? Math.min(500, now - lastFrame) : 0;
  lastFrame = now;

  // Any open modal (confirm dialogs included) pauses the simulation so timers/countdowns cannot run out.
  const modalPaused = !!(shell && shell.isModalOpen());
  if (state.status === 'playing' && state.settings.speed > 0 && !modalPaused) {
    acc += dt * state.settings.speed;
    let steps = 0;
    while (acc >= realMsPerMin && steps < 60) {
      acc -= realMsPerMin;
      steps += 1;
      const ev = stepMinute(state, seed);
      if (ev.length) processEvents(ev);
      if (state.status !== 'playing') {
        acc = 0;
        break;
      }
    }
    if (acc > realMsPerMin * 4) acc = realMsPerMin;
    if (steps > 0) dirty = true;
  } else {
    acc = 0;
  }

  if (dirty) {
    dirty = false;
    refresh();
  }

  const mod = modules[activeTab];
  if (mod && mod.frame) mod.frame(state, now);

  if (now - lastAutosave > 10000) {
    lastAutosave = now;
    saveNow();
  }
}

// ── boot ───────────────────────────────────────────────────────────────────────
async function boot() {
  const bootEl = document.getElementById('boot');
  try {
    seed = await loadSeed();
    realMsPerMin = seed.constants?.sim?.realMsPerGameMinAt1x || 280;
    const raw = loadRaw();
    state = hydrateState(raw, seed);
    if (!state) state = createInitialState(seed);
    setLang(state.settings.lang || 'th');
    audio = new AudioEngine();
    audio.setMuted(!!state.settings.muted);
    lastSpeed = state.settings.speed > 0 ? state.settings.speed : 1;
    if (state.status === 'victory' && state.endless) state.status = 'playing';

    buildUI();
    booted = true;
    updateAll();
    if (state.status !== 'playing') showEndModal();
    if (bootEl) bootEl.classList.add('hidden');
    lastAutosave = performance.now();
    requestAnimationFrame(loop);
  } catch (err) {
    console.error('[sovereign-origin] boot failed', err);
    if (bootEl) {
      const title = bootEl.querySelector('.boot-title');
      const sub = bootEl.querySelector('.boot-sub');
      if (title) title.textContent = t('boot.fail');
      if (sub) sub.innerHTML = `<code style="color:#fca5a5">${esc(err && err.message ? err.message : String(err))}</code>`;
    }
  }
}

boot();
