// src/main.js — boot, fixed-step game loop, delegated actions, keyboard shortcuts,
// autosave, and the bridge from simulation events → UI toasts/audio/modals.

import { loadSeed } from './seed.js';
import { loadRaw, saveState, clearSave, loadFlag, saveFlag, AUDIO_HINT_KEY } from './store.js';
import { createInitialState, hydrateState, summarizeRun } from './state.js';
import { setLang, t, hasKey, alertText, cyberEffectText, effectListText, directiveName } from './i18n.js';
import {
  stepMinute,
  toggleRelay,
  applyAutoLights,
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
  wellbeingPreview,
  day90Shortfall,
} from './simulation.js';
import { addRule, addPresetRule, removeRule, setRuleEnabled } from './rules.js';
import { previewRule } from './rulePreview.js';
import { queueAiJob, cancelAiJob, suggestionToRule, aiReportKey, isAiReportSeen, markAiReportSeen, AI_REPORT_CUES, AI_REPORT_JOBS } from './ai.js';
import { createAiReport } from './ui/aiReport.js';
import { createKnockDecision } from './ui/knockDecision.js';
import { createDecisionPopup } from './ui/decisionPopup.js';
import { createIntruderAlert } from './ui/intruderAlert.js';
import { pendingDecision } from './decisionMatrix.js';
import { resolveCrisis } from './events.js';
import { acceptDirective, declineDirective, getDirectiveDef, directiveEffects } from './directives.js';
import { homeChoose } from './homeEvents.js';
import { outpostChoose } from './outpostEvents.js';
import { visitorChoose, markVisitorClipViewed, activeVisitor } from './visitors.js';
import { runRestoreDrill } from './ops.js';
import {
  CYBER_DEFENSES,
  CYBER_PRESET_IDS,
  commandSecret,
  createSignedCommand,
  openCyberDefenseFixes,
  presetRaw,
  processRequest,
  recordIdsSweep,
  resetRateLimit,
  runBurst,
  runCryptoLab,
  setDefense,
  storeCryptoResult,
  tamperSignedCommand,
} from './cyber.js';
import { applyBenchBreach } from './cyberImpact.js';
import { setCyberAiMode, overrideCyberAi } from './cyberAi.js';
import { resolveIncidentZero, skipIncidentZero } from './incidentZero.js';
import { randomSeedInt, formatSeedInt, dayOf } from './util.js';
import { rainLevelAt, rainSpellAt } from './weather.js';
import { seasonForDay } from './weather.js';
import { AudioEngine, mixProfile, dawnCue, pickThunder, incidentAlarm } from './audio.js';
import { camEventAt, cameraLive } from './camera.js';
import { camEventPan } from './camera.js';
import {
  achievementDef,
  achievementStars,
  achievementTier,
  emptyAchievements,
  evaluateAchievements,
  applyUnlocks,
  loadAchievements,
  saveAchievements,
} from './achievements.js';
import { platformReady, platformSetStat, platformUnlockAchievement, platformName } from './platform.js';
import { platformStatPayload, platformStatSignature } from './platformStats.js';
import { APP_VERSION } from './version.js';
import { serializeExport, parseImport, mergeAchievements, exportFileName } from './saveio.js';
import { createGamepadNav } from './gamepad.js';
import { aboutHtml } from './ui/about.js';
import { settingsHtml, syncSettingsUi } from './ui/settings.js';
import { readPrefs, loadPrefs, savePrefs, clampPrefs, prefsFromSettings, applyPrefsToState, DEFAULT_PREFS } from './settingsPrefs.js';
import { createShell, TABS } from './ui/shell.js';
import { createCommand } from './ui/command.js';
import { createEnergy } from './ui/energy.js';
import { createFarm } from './ui/farm.js';
import { createWarRoom } from './ui/warRoom.js';
import { createAi } from './ui/ai.js';
import { createLifeOps } from './ui/lifeOps.js';
import { playBootIntro, bootIntroSteps } from './ui/bootIntro.js';
import { showTitle, hideTitle, titleVisible, titleGateFresh, renderTitle, syncTitle, toggleTitleSettings, showTitleSetup, hideTitleSetup, renderTitleSetup } from './ui/title.js';
import { hideTutorialPanel, positionTutorial, renderTutorial, tutorialPanelVisible } from './ui/tutorial.js';
import { normalizeDifficulty } from './difficulty.js';
import { advanceTutorial, currentTutorialStep, endTutorial, isTutorialTabLocked, startTutorial, tutorialActive, tutorialAllowedTabs, tutorialStepDone } from './tutorial.js';
import { esc } from './ui/dom.js';
import { createPrologue } from './ui/prologue.js';
import { createSceneLayer } from './ui/sceneLayer.js';
import { routineForHour } from './scenes/life.js';
import { lifeWeatherKey } from './scenes/life.js';
import { applySceneRelief, sceneClockTarget } from './scenes/effects.js';
import { DAY90_EPILOGUE_KEY } from './originStory.js';
import { epiloguePick } from './outcomes.js'; // S74: epilogue variants from real run stats
import { weatherKind } from './originStory.js';
import { daylightKey } from './daylight.js';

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
let prefs = null; // S54: per-device prefs (localStorage, mirrored into state.settings / save.settings)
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
// Sprint S6: ?incident=0 disables the Incident Zero opening demo (QA / screenshot runs).
// Sprint S13: ?title=1 forces the title screen, ?title=0 skips it; without a param the
// title gate shows only on a fresh run (no save) so returning players land in the OS.
const QA_PARAMS = new URLSearchParams(window.location.search);
const INCIDENT_ZERO_ON = QA_PARAMS.get('incident') !== '0';
const TITLE_PARAM = QA_PARAMS.get('title');
// Scope M: bypass the auto-shown Origin Will prologue for QA / screenshot runs. Explicit
// ?prologue=0, or the older run-intro bypass flags ?incident=0 / ?title=0 (fresh QA boots).
const PROLOGUE_BYPASS = QA_PARAMS.get('prologue') === '0' || QA_PARAMS.get('incident') === '0' || TITLE_PARAM === '0';
// Sprint S13b: ?tutorial=0 skips the basic tutorial (QA / screenshots), ?tutorial=1 forces it
// on direct boots; normal fresh runs via the title setup start it automatically.
const TUTORIAL_PARAM = QA_PARAMS.get('tutorial');
let booted = false;
let lastCountdownKey = '';
// S15b audio state (audio-only; never persisted): mix signature, dawn cue key, auto-thunder timer.
let lastMixKey = '';
let lastBlackoutFlag = null; // S72: last applied inverter blackout (drives the power-down audio cue)
let sceneSpaceId = null; // S72: OUTPOST LIFE scene whose space (reverb/pan) the engine is in
let lastDawnKey = '';
let lastDaylightKey = ''; // S69: html[data-day-part|season|lights] mirror key (read-only realism)
let nextThunderAt = 0;
let thunderAutoOn = false;
// Audio continuity: repeating incident alarm state (crisis siren / freezer / CAM intruder).
let activeAlarmKey = '';
let nextAlarmAt = 0;
// S15f audio state (audio-only): auto-gust timer + one-time "sound is on" hint flag.
let nextGustAt = 0;
let gustAutoOn = false;
// S16b audio state: water-leak drip timer (ms, real time).
let nextDripAt = 0;
let audioHintShown = false;
let runStarted = false; // S37: true once a real run started (title gate / prologue must not be skipped by a save)
let audioBlockedHintShown = false;
let audioBlockedSince = 0;
const SOUND_TESTS = {
  siren: ['siren'],
  intruder: ['intrusionSiren'],
  thunder: ['thunderNear'],
  storm: ['rainStorm', 'windGust', 'thunderNear'],
  wind: ['windGust'],
  rain: ['rainHeavy'],
  click: ['click'],
};
let moodFxTimer = 0;
let lastCamKey = '';
let modalKind = null; // 'end' | 'confirm' | 'about' | 'settings' | 'aiReport' | 'knock' | 'decision' | 'intruder' | null — end/confirm cannot be dismissed without a choice
// S17e: single-layer AI REPORT modal controller + deferred auto-open key (crisis / hidden tab only; never persisted)
const aiReport = createAiReport(typeof document !== 'undefined' ? document.getElementById('modal-root') : null);
// S18a: single-layer KNOCK DECISION popup (pauses time while the player looks at the scene)
const knockDecision = createKnockDecision(typeof document !== 'undefined' ? document.getElementById('modal-root') : null);
const decisionPopup = createDecisionPopup(typeof document !== 'undefined' ? document.getElementById('modal-root') : null);
// S26: single-layer CAM-01 INTRUDER ALERT popup (pops the moment the live camera sees an intruder)
const intruderAlert = createIntruderAlert(typeof document !== 'undefined' ? document.getElementById('modal-root') : null);
// Scope M: "The Origin Will" prologue overlay (pauses time while open).
const prologue = createPrologue(typeof document !== 'undefined' ? document.getElementById('prologue') : null);
// S59a: OUTPOST LIFE ▸ SENSES overlay (eyes-closed listening; pauses the loop while open).
const sceneLayer = createSceneLayer(typeof document !== 'undefined' ? document.getElementById('scene-layer') : null, {
  play: (cue) => {
    if (audio) audio.play(cue);
  },
  isMuted: () => !!(state && state.settings && state.settings.muted),
  onFinish: (info) => applySceneOutcome(info),
});
let sensesSalt = 0; // varies the session plan within the same game-hour
let ritualDismissed = { wake: 0, night: 0 }; // S59b: day number the morning / evening invite was opened or skipped
let ritualShown = ''; // S59b: last invite painted on #ritual (signature; avoids DOM writes every frame)
let pendingPrologueIncident = false; // defer the Incident Zero opening toast until the prologue closes
let dismissedDecisionKey = null; // S22: signature of the situation the player closed with "decide later"
let dismissedKnockKey = null; // S26: signature of the knock the player sent back with "decide later" (a new knock re-arms the popup)
let pendingIntruderKey = null; // S26: cam event key waiting for its intruder popup while another layer is up
let pendingAiReport = null;
let pendingConfirm = null; // { action, args } re-run after the player confirms an important command
let achievementStore = emptyAchievements(); // global unlocks (localStorage key, survives New Game)
const gamepadNav = createGamepadNav(); // standard gamepad → UI actions, polled once per frame
let gamepadFocusEl = null; // element carrying the .is-gp-focus ring (DOM focus stays where the player left it)
let bootFreshRun = false; // S13: the title gate needs to know whether the staged run is brand new
let incidentToastShown = false; // S13: the Incident Zero opening toast fires once, after the title gate
let pendingNewGame = { difficulty: 'normal' }; // S13b: player-picked difficulty from the title setup panel
let lastPlatformStatSig = ''; // last mirrored progress-stat signature (avoids redundant bridge calls)
let lastTutKey = ''; // last tutorial step + tab the reveal animation ran for
let lastTutTab = '';
let tutRevealTimer = 0;

/** Tutorial mode for a new run: basic by default, off with ?tutorial=0. */
function newRunTutorialMode() {
  return TUTORIAL_PARAM === '0' ? 'off' : 'basic';
}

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

// ── S17e: AI REPORT modal flow ────────────────────────────────────────────────
function crisisNeedsDecision() {
  return !!(state && state.crisis && state.crisis.active);
}

/** Auto-open rules (owner decision 2026-12-22): playing, visible, no other modal, no active crisis, toggle on. */
function canAutoOpenAiReport() {
  return !!(
    state &&
    state.settings &&
    state.settings.aiReportAuto &&
    state.status === 'playing' &&
    !crisisNeedsDecision() &&
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible' &&
    !(shell && shell.isModalOpen()) &&
    !modalKind &&
    !sceneLayer.isOpen() &&
    !titleVisible() &&
    !prologue.isOpen()
  );
}

/** Open the report for the last finished job: marks it seen, pauses time via modalKind, saves. */
function openAiReportNow() {
  if (!state || !aiReport || !shell) return false;
  const key = aiReportKey(state);
  const jobId = state.ai && state.ai.lastJob ? state.ai.lastJob.jobId : null;
  if (!key || !jobId || !AI_REPORT_JOBS.includes(jobId)) return false;
  if (aiReport.isOpen()) return false; // single layer: never stack a second report
  const ok = aiReport.open(state, seed, jobId);
  if (!ok) return false;
  markAiReportSeen(state, key);
  pendingAiReport = null;
  modalKind = 'aiReport';
  dirty = true;
  saveNow();
  return true;
}

// ── S18a: KNOCK DECISION popup ────────────────────────────────────────────────
/** Auto-open only when a knock is waiting, the run is playing/visible, and no other layer is up. */
function canAutoOpenKnock() {
  const ev = state && state.home && state.home.event;
  return !!(
    ev &&
    ev.kind === 'knock' &&
    ev.step === 'decide' &&
    state.status === 'playing' &&
    !crisisNeedsDecision() &&
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible' &&
    !(shell && shell.isModalOpen()) &&
    !modalKind &&
    !sceneLayer.isOpen() &&
    !titleVisible() &&
    !prologue.isOpen() &&
    !tutorialActive(state)
  );
}

/** Stable key of the active knock decision (id + start minute) for the deferred auto-open. */
function activeKnockKey() {
  const ev = state && state.home && state.home.event;
  return ev && ev.kind === 'knock' && ev.step === 'decide' ? `${ev.id}:${ev.startClock}` : null;
}

/** Open the popup and pause time at the knock minute; closing resumes at the same speed. */
function openKnockNow() {
  if (!canAutoOpenKnock() || !knockDecision) return false;
  if (!knockDecision.open(state)) return false;
  dismissedKnockKey = null; // S26: the knock is on screen again — re-arming starts from scratch
  modalKind = 'knock';
  acc = 0;
  dirty = true;
  return true;
}

// ── S26: CAM-01 INTRUDER ALERT popup ──────────────────────────────────────────
/** Auto-open only while the run is playing/visible and no other layer is up. */
function canAutoOpenIntruder() {
  return !!(
    state &&
    state.status === 'playing' &&
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible' &&
    !(shell && shell.isModalOpen()) &&
    !modalKind &&
    !sceneLayer.isOpen() &&
    !titleVisible() &&
    !prologue.isOpen() &&
    !tutorialActive(state)
  );
}

/** Open the intruder popup for the live cam event; the siren/toast stay with the detection block. */
function openIntruderNow() {
  if (!intruderAlert || !canAutoOpenIntruder()) return false;
  const ev = cameraLive(state) ? camEventAt(state.meta.worldSeed, state.clockMin) : null;
  if (!ev || ev.kind !== 'intruder') return false;
  if (!intruderAlert.open(state, ev)) return false;
  pendingIntruderKey = null; // one-shot per cam event key
  modalKind = 'intruder';
  acc = 0;
  dirty = true;
  return true;
}

// ── S22: DECISION MATRIX popup (crisis / home leak / visitor / outpost) ───────
/** Auto-open only when a decision is pending, the run is playing/visible, and no other layer is up. */
function canAutoOpenDecision() {
  return !!(
    state &&
    state.status === 'playing' &&
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible' &&
    !(shell && shell.isModalOpen()) &&
    !modalKind &&
    !sceneLayer.isOpen() &&
    !titleVisible() &&
    !prologue.isOpen() &&
    !tutorialActive(state)
  );
}

/** Open the DECISION MATRIX popup with the situation's sound cue; closing resumes at the same speed. */
function openDecisionNow() {
  const dec = state ? pendingDecision(state) : null;
  if (!dec || !decisionPopup) return false;
  if (!canAutoOpenDecision()) return false;
  if (!decisionPopup.open(state, dec)) return false;
  modalKind = 'decision';
  acc = 0;
  if (audio) audio.play(dec.cue);
  dirty = true;
  return true;
}

/** A real choice made inside the popup closes it; the loop re-opens the next actionable step. */
function closeDecisionIfOpen() {
  if (modalKind === 'decision' && decisionPopup && decisionPopup.isOpen()) {
    decisionPopup.close();
    modalKind = null;
    dismissedDecisionKey = null;
    dirty = true;
  }
}

// ── persistence ────────────────────────────────────────────────────────────────
function saveNow() {
  if (!state) return;
  // S37: a fresh run staged behind the title gate is not a real run yet, and an open prologue is
  // not finished — saving there let beforeunload/autosave overwrite the save and skip the intro.
  if (titleVisible() && titleGateFresh() && !runStarted) return;
  if (prologue.isOpen()) return;
  saveState(state);
}

// ── S54: device prefs ↔ state mirror ↔ SETTINGS modal ─────────────────────────
/** Mirror state.settings device fields into the global prefs store (localStorage). */
function writePrefs() {
  if (!state) return null;
  const next = prefsFromSettings(state.settings);
  next.uiDensity = prefs && prefs.uiDensity ? prefs.uiDensity : DEFAULT_PREFS.uiDensity;
  prefs = clampPrefs(next);
  savePrefs(prefs);
  return prefs;
}

/** Refresh the open SETTINGS modal in place (slider values / readouts, toggles, language). */
function syncSettingsModal() {
  if (!shell || !state) return;
  if (modalKind === 'settings') syncSettingsUi(document.querySelector('#modal-root [data-b="settingsRoot"]'), state);
  // S54: keep the other places that show the same values in step while the modal pauses the loop:
  // LIFE ▸ SYSTEM SETTINGS (sliders, readouts, toggles) and the topbar + mixer popover.
  if (modules.life && modules.life.update) modules.life.update(state);
  shell.update(state);
}

/** (Re)render the SETTINGS modal — also re-run after a language switch or a settings reset. */
function openSettingsModal() {
  if (!shell || !state) return;
  modalKind = 'settings';
  shell.openModal({
    kicker: 'SOVEREIGN ORIGIN OS',
    title: t('settings.title'),
    desc: t('settings.desc'),
    extraHtml: settingsHtml(state),
    actions: [{ label: t('settings.close'), action: 'close-modal', kind: 'btn-primary' }],
    cls: 'modal-settings',
  });
  syncSettingsModal();
}

// ── Scope M: "The Origin Will" prologue ────────────────────
function originPrologueDue() {
  return !!(state && state.origin && state.origin.prologueSeen !== true && !PROLOGUE_BYPASS);
}

/** Open the overlay (the loop pauses via prologue.isOpen()); onDone marks this save as seen. */
function openPrologueNow() {
  if (!prologue || prologue.isOpen()) return false;
  return prologue.open({
    reduceMotion: !!(state && state.settings && state.settings.reduceMotion),
    onDone: (info) => {
      if (state && state.origin) {
        state.origin.prologueSeen = true;
        dirty = true;
        saveNow();
      }
      if (info && !info.skipped && audio) audio.play('info');
      // A fresh run defers the Incident Zero opening toast until the prologue closes.
      if (pendingPrologueIncident) {
        pendingPrologueIncident = false;
        announceIncidentZero(true);
      }
      if (shell) refresh();
    },
  });
}

/** Fresh-run entry: auto-show the prologue once per save (never over the title or a modal). */
function enterRunIntro(freshRun) {
  const blocked = titleVisible() || modalKind || (shell && shell.isModalOpen());
  // S37: show the prologue whenever this save has not seen it yet (also after a reload that
  // happened while the prologue was open), so an early save can never skip the intro.
  if (originPrologueDue() && !prologue.isOpen() && !blocked) {
    pendingPrologueIncident = !!freshRun;
    if (openPrologueNow()) return;
    pendingPrologueIncident = false;
  }
  announceIncidentZero(freshRun);
}

// ── UI build / refresh ─────────────────────────────────────────────────────────
function buildUI() {
  const lang = state.settings.lang;
  document.documentElement.lang = lang;
  document.documentElement.dataset.lang = lang;
  setGamepadFocus(null);

  shell = createShell({ actions });
  modules = {};
  const ctx = { seed, actions, audio, getState: () => state, getAchievements: () => achievementStore };
  for (const tab of TABS) {
    const section = document.getElementById(`tab-${tab.id}`);
    if (!section || !TAB_FACTORIES[tab.id]) continue;
    modules[tab.id] = TAB_FACTORIES[tab.id](section, ctx);
  }
  shell.setActiveTab(activeTab);
  refresh();
}

/** Toggle a root-level class hook so CSS can neutralise motion/animations. */
function applyReduceMotion() {
  const on = !!(state && state.settings && state.settings.reduceMotion);
  document.documentElement.dataset.reduceMotion = on ? 'on' : 'off';
  // S15b: reduce-motion also stops the looping audio beds (piano, rain, hum, auto-thunder).
  if (audio && state) audio.setMix(currentMix());
}

/** S59c: calm console — device pref uiDensity ('full' | 'calm') drives html[data-density]. */
function applyDensity() {
  const calm = !!(prefs && prefs.uiDensity === 'calm');
  if (calm) document.documentElement.dataset.density = 'calm';
  else delete document.documentElement.dataset.density;
  if (shell && state) shell.update(state);
}

/** S59b: day number of the run (1-based, same as the state day counter). */
function ritualDay() {
  return state && Number.isFinite(state.clockMin) ? Math.floor(state.clockMin / 1440) + 1 : 0;
}
/** S59b: silence today's invite for `kind` ('wake' | 'night'). */
function markRitual(kind) {
  if (state && Number.isFinite(state.clockMin)) ritualDismissed[kind === 'night' ? 'night' : 'wake'] = ritualDay();
}
/**
 * S59b: the daily rhythm invite — morning 06:00–09:59 (morning scene) and night 22:00–23:59
 * (day recap scene). It is only an invitation: it never pauses the game and never opens a scene
 * by itself. Hidden whenever another layer (modal / title / prologue / tutorial / scene) is up.
 */
function syncRitual() {
  const el = typeof document !== 'undefined' ? document.getElementById('ritual') : null;
  if (!el || !booted || !state) return;
  let want = null;
  if (
    state.status === 'playing' &&
    shell &&
    !shell.isModalOpen() &&
    !modalKind &&
    !titleVisible() &&
    !prologue.isOpen() &&
    !tutorialActive(state) &&
    !sceneLayer.isOpen()
  ) {
    const hour = Math.floor((((state.clockMin % 1440) + 1440) % 1440) / 60);
    const day = ritualDay();
    if (hour >= 6 && hour < 10 && ritualDismissed.wake !== day) want = 'wake';
    else if (hour >= 22 && ritualDismissed.night !== day) want = 'night';
  }
  // Play-test fix: include the language in the signature so a visible invite card repaints on TH<->EN.
  const sig = want ? `${want}:${ritualDay()}:${state.settings.lang}` : '';
  if (sig === ritualShown) return;
  ritualShown = sig;
  el.classList.toggle('hidden', !want);
  if (!want) return;
  el.dataset.kind = want;
  const openBtn = el.querySelector('[data-b="ritualOpen"]');
  const dismissBtn = el.querySelector('[data-b="ritualDismiss"]');
  const kicker = el.querySelector('[data-b="ritualKicker"]');
  const title = el.querySelector('[data-b="ritualTitle"]');
  if (kicker) kicker.textContent = t('ritual.kicker');
  if (title) title.textContent = t(want === 'wake' ? 'ritual.wake.title' : 'ritual.night.title');
  // S64: the morning invite card names today's real sky before the morning scene opens.
  const rnote = el.querySelector('[data-b="ritualNote"]');
  if (rnote) {
    const wx = want === 'wake' ? lifeWeatherKey(state) : '';
    if (wx) rnote.dataset.wx = wx;
    else delete rnote.dataset.wx;
    rnote.textContent = wx ? t(`ritual.wake.wx.${wx}`) : '';
    rnote.classList.toggle('hidden', !wx);
  }
  if (openBtn) {
    openBtn.dataset.kind = want;
    openBtn.textContent = t(want === 'wake' ? 'ritual.wake.open' : 'ritual.night.open');
  }
  if (dismissBtn) {
    dismissBtn.dataset.kind = want;
    dismissBtn.textContent = t('ritual.dismiss');
  }
}

/**
 * S69: diegetic daylight — mirror the game clock's day part, the weather season of the current
 * day and the interior LIGHTS relay onto <html data-day-part data-season data-lights> (read-only
 * realism; styles/daylight.css paints the ambience from them). Pure key compare, one DOM write
 * only when the audible-visible world actually changed.
 */
function syncDaylight() {
  const root = typeof document !== 'undefined' ? document.documentElement : null;
  if (!root || !booted || !state) return;
  const key = daylightKey(state);
  if (key === lastDaylightKey) return;
  lastDaylightKey = key;
  const parts = key.split('|');
  root.dataset.dayPart = parts[0];
  root.dataset.season = parts[1];
  root.dataset.lights = parts[2];
}

/** S60: in-memory baseline of the current play session (for the one-line end-of-session summary). */
let sessionBase = null;
function resetSessionBase() {
  sessionBase = state
    ? {
        clockMin: Number.isFinite(state.clockMin) ? state.clockMin : 0,
        harvests: (state.stats && Number(state.stats.harvests)) || 0,
        crisesHandled: (state.stats && Number(state.stats.crisesHandled)) || 0,
      }
    : null;
}

/**
 * S59 Phase 3: small gameplay outcome of a FINISHED scene (Esc before the end gives nothing).
 * SENSES −4 stress once per game day; each routine scene −1..−2 once per game day; finishing
 * WAKE at 05:00–06:59 moves the clock to 07:00 by stepping the simulation minute by minute
 * (the state ends up exactly as if that hour had passed normally).
 */
function applySceneOutcome(info) {
  if (!state || state.status !== 'playing' || !info) return;
  if (info.mode === 'senses') {
    const r = applySceneRelief(state, 'senses');
    if (r.applied > 0 && shell) shell.toast(t('toast.senses_relief', { n: Math.round(r.applied) }), 'info');
    dirty = true;
    saveNow();
    return;
  }
  if (info.mode === 'routine') {
    const r = applySceneRelief(state, info.id);
    if (r.applied > 0 && shell) shell.toast(t('toast.routine_relief', { n: Math.round(r.applied * 10) / 10 }), 'info');
    if (info.id === 'WAKE') {
      const target = sceneClockTarget(state, 'WAKE');
      if (target != null) {
        const evs = [];
        let steps = 0;
        while (state.status === 'playing' && state.clockMin < target && steps < 180) {
          const ev = stepMinute(state, seed);
          if (ev.length) evs.push(...ev);
          steps += 1;
        }
        if (evs.length) processEvents(evs);
        if (shell) shell.toast(t('toast.wake_0700'), 'info');
      }
    }
    dirty = true;
    saveNow();
  }
}

/** S15b/S68: the audible mood at this moment (pure; clock, weather, stress, crisis, reduce-motion, season, blackout). */
function currentMix() {
  const active = state && state.crisis && state.crisis.active ? state.crisis.active : null;
  const clockMin = state ? state.clockMin : 360;
  const inv = state && state.energy && state.energy.inverter ? state.energy.inverter : null;
  return mixProfile({
    clockMin,
    weather: state && state.weather ? state.weather.current : 'SUNNY',
    stress: state && state.operator ? state.operator.stress : 0,
    crisis: !!active,
    crisisId: active ? active.id : null,
    reduceMotion: !!(state && state.settings && state.settings.reduceMotion),
    // S24: continuous rain arc across the whole rainy spell — strong from start to end, mild swell mid-spell (0 when not raining).
    rainLevel: state ? rainLevelAt(state, state.clockMin) : 1,
    // S68: mood-only reads — the season of the current day and the inverter blackout flag.
    season: seasonForDay(dayOf(clockMin)).id,
    blackout: !!(inv && inv.blackout),
  });
}

/**
 * S15b: REST / MEDITATE / STUDY feedback — a one-shot SFX plus a transient dim overlay
 * (#mood-overlay) that fades out on its own. Purely cosmetic: no game state is touched.
 */
// ── S17b: watering feedback — droplets over the watered bed, sheen on the row, moisture bar glides before → after ──
let farmFxTimer = 0;
function farmFx(ev) {
  if (!ev || !ev.plotId) return;
  const plotsBody = document.querySelector('#tab-farm [data-b="plotsBody"]');
  const row0 = document.querySelector(`#tab-farm .plot-row[data-plot="${ev.plotId}"]`);
  if (!plotsBody || !row0) return;
  const br = plotsBody.getBoundingClientRect();
  const rr = row0.getBoundingClientRect();
  if (rr.width < 4 || rr.height < 4 || br.width < 4) return; // farm tab hidden — the pour sound still plays
  const rm = !!(state && state.settings && state.settings.reduceMotion);
  const top = Math.round(rr.top - br.top);
  const h = Math.round(rr.height);
  if (!rm) {
    const old = plotsBody.querySelector('.farm-fx');
    if (old) old.remove();
    const fx = document.createElement('div');
    fx.className = 'farm-fx';
    fx.setAttribute('aria-hidden', 'true');
    fx.style.top = `${top}px`;
    fx.style.height = `${h}px`;
    const wet = document.createElement('span');
    wet.className = 'fx-wet';
    fx.appendChild(wet);
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('span');
      s.className = 'fx-drop';
      s.style.left = `${4 + Math.random() * 92}%`;
      s.style.setProperty('--dx', `${(Math.random() * 8 - 4).toFixed(1)}px`);
      s.style.setProperty('--fall', `${Math.max(18, h - 6 + Math.random() * 8).toFixed(0)}px`);
      s.style.animationDelay = `${(Math.random() * 0.3).toFixed(2)}s`;
      s.style.animationDuration = `${(0.5 + Math.random() * 0.28).toFixed(2)}s`;
      s.style.opacity = '0';
      fx.appendChild(s);
    }
    plotsBody.appendChild(fx);
    clearTimeout(farmFxTimer);
    farmFxTimer = setTimeout(() => { if (fx.parentNode) fx.remove(); }, 1150);
  }
  // The plot list re-renders right after the action: wait for that render, then animate the new row.
  setTimeout(() => {
    const row = document.querySelector(`#tab-farm .plot-row[data-plot="${ev.plotId}"]`);
    if (!row) return;
    row.classList.add('is-watered');
    setTimeout(() => row.classList.remove('is-watered'), 900);
    if (rm) return;
    const cell = row.querySelector('.plot-barcell .bar-fill');
    if (!cell) return;
    const clampPct = (v) => `${Math.max(0, Math.min(100, Number(v) || 0)).toFixed(0)}%`;
    const wBefore = clampPct(ev.moistureBefore);
    const wAfter = clampPct(ev.moistureAfter);
    cell.style.transition = 'none';
    cell.style.width = wBefore;
    void cell.offsetWidth;
    cell.style.transition = 'width 0.55s cubic-bezier(.2,.7,.3,1)';
    requestAnimationFrame(() => { cell.style.width = wAfter; });
  }, 36);
}

function wellbeingFx(action) {
  if (!action) return;
  if (audio) audio.play(action);
  const el = document.getElementById('mood-overlay');
  if (!el) return;
  const kickerKey = `mood.${action}.kicker`;
  const titleKey = `mood.${action}.title`;
  const subKey = `mood.${action}.sub`;
  const k = el.querySelector('[data-b="moodKicker"]');
  const ti = el.querySelector('[data-b="moodTitle"]');
  const su = el.querySelector('[data-b="moodSub"]');
  if (k) k.textContent = t(kickerKey);
  if (ti) ti.textContent = t(titleKey);
  if (su) su.textContent = t(subKey);
  const rm = !!(state && state.settings && state.settings.reduceMotion);
  el.dataset.action = action;
  el.dataset.reduce = rm ? 'on' : 'off';
  el.classList.remove('is-rest', 'is-meditate', 'is-study', 'is-leaving');
  el.classList.add(`is-${action}`, 'is-on');
  if (moodFxTimer) clearTimeout(moodFxTimer);
  // Reduce motion: a short static dim (no breathing animation); otherwise a longer soft fade.
  const holdMs = rm ? 900 : action === 'rest' ? 2800 : action === 'meditate' ? 2400 : 2000;
  moodFxTimer = setTimeout(() => {
    moodFxTimer = 0;
    el.classList.remove('is-on');
    el.classList.add('is-leaving');
    setTimeout(() => el.classList.remove('is-leaving'), 700);
  }, holdMs);
}

/**
 * Evaluate achievements against the live state, persist new unlocks globally, mirror them to
 * the optional platform bridge and toast each one. `silent` retro-grants without toasts (boot).
 */
function checkAchievements({ silent = false } = {}) {
  if (!state || !achievementStore) return [];
  const newly = evaluateAchievements(state, achievementStore);
  if (!newly.length) return [];
  applyUnlocks(achievementStore, newly, state.clockMin ?? 0);
  saveAchievements(achievementStore);
  for (const id of newly) {
    platformUnlockAchievement(id);
    if (!silent && shell) {
      const def = achievementDef(id);
      const tier = achievementTier(def);
      const tierLabel = hasKey(`ach.tier.${tier}`) ? t(`ach.tier.${tier}`) : tier;
      const name = hasKey(`ach.${id}.name`) ? t(`ach.${id}.name`) : id;
      shell.toast(t('ach.unlocked', { name }), 'info', 5200, {
        badge: { tier, stars: achievementStars(def), label: tierLabel },
      });
    }
  }
  if (!silent && audio) audio.play('fanfare');
  dirty = true;
  return newly;
}

/** Mirror progress counters to an optional platform wrapper; only when a counter changed. */
function syncPlatformStats(force = false) {
  if (!state || !state.stats) return;
  const sig = platformStatSignature(state);
  if (!force && sig === lastPlatformStatSig) return;
  lastPlatformStatSig = sig;
  for (const { key, value } of platformStatPayload(state)) platformSetStat(key, value);
}

function refresh() {
  if (!shell || !state) return;
  checkAchievements();
  syncPlatformStats();
  shell.update(state);
  const mod = modules[activeTab];
  if (mod) mod.update(state);
  if (titleVisible()) syncTitle(state);
  syncTutorial();
}

function updateAll() {
  if (!state) return;
  if (shell) shell.update(state);
  for (const id of Object.keys(modules)) modules[id].update(state);
}

function setTab(id) {
  if (!TAB_FACTORIES[id] || id === activeTab) return;
  if (state && isTutorialTabLocked(state, id)) return; // S13b: veiled until its tutorial step unlocks it
  const prev = modules[activeTab];
  if (prev && typeof prev.onLeave === 'function') prev.onLeave(state);
  activeTab = id;
  setGamepadFocus(null);
  if (shell) shell.setActiveTab(id);
  const mod = modules[id];
  if (mod) mod.update(state);
  if (mod && typeof mod.onEnter === 'function') mod.onEnter(state);
  dirty = true;
}

/** S13b: drive the basic tutorial (spotlight + slowed unlocks) from the live state.
 *  Real actions (opening ENERGY, toggling a relay, opening FARM) advance steps; the
 *  player may skip a step or end the whole tutorial at any time. */
function syncTutorial() {
  if (!state) return;
  const tut = state.tutorial;
  if (!tut || !tut.active) {
    if (tutorialPanelVisible()) hideTutorialPanel();
    resetTutorialRail();
    document.body.classList.remove('is-tut-active');
    lastTutKey = '';
    lastTutTab = '';
    return;
  }
  let guard = 0;
  let changed = false;
  for (;;) {
    const step = currentTutorialStep(state);
    if (!step || step.kind === 'read' || !tutorialStepDone(step, state, activeTab)) break;
    if (guard++ > 10) break;
    const res = advanceTutorial(state);
    changed = true;
    dirty = true;
    if (res.finished && shell) shell.toast(t('tutorial.finished'), 'info');
  }
  const step = currentTutorialStep(state);
  if (!step) {
    if (tutorialPanelVisible()) hideTutorialPanel();
    resetTutorialRail();
    document.body.classList.remove('is-tut-active');
    lastTutKey = '';
    lastTutTab = '';
  } else {
    renderTutorial(state, activeTab);
    updateTutorialRail();
    const key = `${tut.step}:${step.id}:${activeTab}`;
    if (key !== lastTutKey || activeTab !== lastTutTab) {
      lastTutKey = key;
      lastTutTab = activeTab;
      const section = document.querySelector(`#stage .tab[data-tab="${activeTab}"]`);
      if (section) {
        section.classList.remove('is-tut-reveal');
        void section.offsetWidth;
        section.classList.add('is-tut-reveal');
        clearTimeout(tutRevealTimer);
        tutRevealTimer = setTimeout(() => section.classList.remove('is-tut-reveal'), 900);
      }
    }
  }
  if (changed && booted) saveNow();
}

/** Veil rail tabs a later tutorial step has not unlocked yet (holographic blank slots). */
function updateTutorialRail() {
  const allowed = tutorialAllowedTabs(state);
  for (const btn of document.querySelectorAll('#rail .rail-btn[data-tab]')) {
    const id = btn.dataset.tab;
    const locked = !allowed.includes(id);
    const wasLocked = btn.classList.contains('is-tut-locked');
    if (locked) {
      if (!btn.dataset.tutTitle) btn.dataset.tutTitle = btn.title || '';
      btn.classList.add('is-tut-locked');
      btn.setAttribute('aria-disabled', 'true');
      btn.title = t('tutorial.tabLocked');
    } else {
      if (wasLocked) {
        btn.classList.remove('is-tut-locked', 'is-tut-unlock');
        void btn.offsetWidth;
        btn.classList.add('is-tut-unlock');
        setTimeout(() => btn.classList.remove('is-tut-unlock'), 900);
      }
      btn.setAttribute('aria-disabled', 'false');
      if (btn.dataset.tutTitle) {
        btn.title = btn.dataset.tutTitle;
        delete btn.dataset.tutTitle;
      }
    }
  }
}

function resetTutorialRail() {
  if (typeof document === 'undefined') return;
  for (const btn of document.querySelectorAll('#rail .rail-btn[data-tab]')) {
    btn.classList.remove('is-tut-locked', 'is-tut-unlock');
    btn.setAttribute('aria-disabled', 'false');
    if (btn.dataset.tutTitle) {
      btn.title = btn.dataset.tutTitle;
      delete btn.dataset.tutTitle;
    }
  }
  for (const sec of document.querySelectorAll('#stage .tab.is-tut-reveal')) sec.classList.remove('is-tut-reveal');
  clearTimeout(tutRevealTimer);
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
    { label: t('modal.stat.seed'), value: formatSeedInt(state.meta && state.meta.worldSeed) },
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
      // S74: epilogue variant picked from the real run stats (falls back to the classic line).
      desc: (() => {
        const epi = epiloguePick(state);
        const line = epi && epi.key && hasKey(epi.key) ? t(epi.key, epi.params) : hasKey(DAY90_EPILOGUE_KEY) ? t(DAY90_EPILOGUE_KEY) : '';
        return line ? `${t('modal.victory.desc')} ${line}` : t('modal.victory.desc');
      })(),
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

/**
 * S28: Day-90 result when the run is alive but not yet secured (runway < 30 days or a container
 * is not healthy). Names exactly what is missing; playing on lets the normal victory fire once
 * the gap closes. Shown once per run (state.day90Seen); backdrop / Esc / PLAY ON just closes it.
 */
function showDay90Modal() {
  if (!shell || !state || state.status !== 'playing') return;
  const gap = day90Shortfall(state, seed);
  if (!gap) return;
  modalKind = 'day90';
  const s = summarizeRun(state);
  const shownDay = Math.min(s.day, seed.constants.victoryDay);
  const missing = [];
  if (gap.reasons.includes('runway')) missing.push(t('modal.day90.missing.runway', { cur: gap.runway.toFixed(1), min: gap.minRunway }));
  if (gap.reasons.includes('containers')) missing.push(t('modal.day90.missing.containers', { list: gap.containers.map((c) => `${c.name} ${c.status}`).join(', ') }));
  if (gap.reasons.includes('hp')) missing.push(t('modal.day90.missing.hp', { hp: gap.hp }));
  const stats = [
    { label: t('modal.stat.day'), value: `D${shownDay}`, cls: 'c-cyan' },
    { label: t('modal.stat.seed'), value: formatSeedInt(state.meta && state.meta.worldSeed) },
    { label: t('modal.stat.runway'), value: `${s.runwayDays.toFixed(1)}d`, cls: gap.reasons.includes('runway') ? 'c-crimson' : 'c-emerald' },
    { label: t('modal.stat.harvests'), value: String(s.harvests) },
    { label: t('modal.stat.ruleFires'), value: String(s.ruleFires) },
    { label: t('modal.stat.alerts'), value: String(s.alertsSent) },
    { label: t('modal.stat.spoil'), value: `${s.spoilagePct}%`, cls: s.spoilagePct > 0 ? 'c-amber' : 'c-emerald' },
  ];
  shell.openModal({
    kicker: t('modal.day90.kicker'),
    title: t('modal.day90.title'),
    desc: `${t('modal.day90.desc')} ${missing.join(' · ')}. ${t('modal.day90.hint')}`,
    tone: 'warn',
    stats,
    actions: [
      { label: t('modal.btn.newGame'), action: 'new-game', kind: 'btn-ghost' },
      { label: t('modal.btn.keepPlaying'), action: 'close-modal', kind: 'btn-primary' },
    ],
  });
}

/** S15a: localized layer labels for breach toasts ("WAF + PARAM BINDING"). */
function cyberLayerNames(ids) {
  return (Array.isArray(ids) ? ids : [])
    .map((id) => (hasKey(`cyber.layer.${id}`) ? t(`cyber.layer.${id}`) : String(id)))
    .join(' + ');
}

// ── simulation events → audio / toasts / modals ────────────────────────────────
/**
 * S24: true when a RAIN_START / STORM_START alert opens a NEW rainy spell. Real schedule
 * alerts carry the canonical `${day}:${block}` key; when the same rainy spell already started
 * in an earlier block (e.g. HEAVY_RAIN -> STORM -> HEAVY_RAIN) the arc simply keeps building,
 * so the soft first-drop cue must not replay. Synthesized/QA alerts without the canonical key
 * always count as a new spell.
 */
function isNewRainSpell(key) {
  const clock = state ? state.clockMin : 0;
  const block = Math.floor(clock / 360);
  const blockStart = block * 360;
  const blockKey = `${Math.floor(block / 4) + 1}:${block % 4}`;
  const suffix = String(key || '').split(':').slice(1).join(':');
  if (suffix !== blockKey) return true;
  const sp = rainSpellAt(state, clock);
  return !(sp.rainy && sp.startClock < blockStart);
}

function processEvents(events) {
  if (!events || !events.length) return;
  dirty = true;
  for (const ev of events) {
    switch (ev.type) {
      case 'alert': {
        const sev = ev.alert?.severity || 'info';
        const key = ev.alert?.event_key || '';
        if (key.startsWith('HOME_START:knock')) {
          // S16b: somebody is at the door in the dark — wooden knocks + a toast pointing at WAR-ROOM.
          // S71: in rain / storm the door is soaked — the same knock plays softer and duller ('knockWet').
          const doorWx = state ? weatherKind(state) : 'sunny';
          audio.play(doorWx === 'rain' || doorWx === 'storm' ? 'knockWet' : 'knock');
          if (shell) shell.toast(t('toast.home_knock'), 'warn', 5600);
          // S18a: pop the decision card with the front-door view; WAR-ROOM card stays as fallback.
          if (canAutoOpenKnock()) openKnockNow();
        } else if (key.startsWith('HOME_START:leak')) {
          audio.play('drip');
          if (shell) shell.toast(t('toast.home_leak'), 'warn', 5600);
        } else if (key.startsWith('HOME_DONE:')) {
          audio.play(sev === 'warn' ? 'warn' : 'info');
          if (shell) shell.toast(alertText(ev.alert, state), sev === 'warn' ? 'warn' : 'info', 5600);
        } else if (key.startsWith('VISITOR_START:')) {
          // S16c: sound + toast are handled by the matching `visitor` start event below.
        } else if (key.startsWith('VISITOR_DONE:')) {
          if (shell) shell.toast(alertText(ev.alert, state), sev === 'warn' ? 'warn' : 'info', 5600);
        } else if (key.startsWith('OUTPOST_START:')) {
          // S20: side event around the outpost — info toast pointing at the WAR-ROOM card.
          const oeId = ev.alert && ev.alert.titleParams ? ev.alert.titleParams.event : '';
          audio.play('info');
          if (shell) shell.toast(t('toast.outpost_start', { event: t(`outpost.${oeId}.name`) }), 'info', 5200);
        } else if (key.startsWith('OUTPOST_DONE:')) {
          audio.play(sev === 'warn' ? 'warn' : 'info');
          if (shell) shell.toast(alertText(ev.alert, state), 'info', 5600);
        } else if (key.startsWith('STORM_START')) {
          // S24: storm front = near thunder crack; only a NEW rainy spell gets the soft first-drop
          // swell (a storm block inside an ongoing rainy spell just keeps building the same arc).
          if (isNewRainSpell(key)) audio.play('rainLight');
          audio.play('thunderNear');
        } else if (key.startsWith('RAIN_START')) {
          if (isNewRainSpell(key)) audio.play('rainLight');
        }
        else if (key.startsWith('BACKUP_OK')) audio.play('backupArpeggio');
        else if (key.startsWith('CRISIS:perimeter_breach')) audio.play('intrusionSiren'); // S15b: someone at the fence
        else if (key.startsWith('CRISIS:')) audio.play(sev === 'critical' ? 'siren' : 'warn');
        else if (key.startsWith('FREEZER_CRIT')) audio.play('freezerSiren');
        else if (key.startsWith('AI_JOB')) {
          // S17e: per-job report cue (jobDone stays the fallback), then auto-open the report card or defer it.
          const jid = ev.alert && ev.alert.titleParams ? ev.alert.titleParams.job : null;
          audio.play((jid && AI_REPORT_CUES[jid]) || 'jobDone');
          const rKey = aiReportKey(state);
          if (rKey && !isAiReportSeen(state, rKey)) {
            if (canAutoOpenAiReport()) openAiReportNow();
            else pendingAiReport = rKey;
          }
        }
        else if (key.startsWith('CYBER_SIGNAL_')) {
          // S23: AI SIGNAL alerts (daily digest / near-miss exposure) are feed-only —
          // the player reads them in the alert feed, they never beep or toast.
        } else if (key.startsWith('ARCHIVE:')) {
          // Scope M: predecessor archive beats are quiet info entries — never siren/warn.
          audio.play('info');
          if (shell) shell.toast(alertText(ev.alert, state), 'info', 6000);
        } else if (key.startsWith('STORY:')) {
          // P1: story-layer beats are quiet feed-only records — never a popup, toast or siren.
          audio.play('info');
        } else if (sev === 'critical') {
          const now = performance.now();
          if (now - lastCritSound > 1500) {
            lastCritSound = now;
            audio.play('critical');
          }
        } else if (sev === 'warn') audio.play('warn');
        else audio.play('info');
        // S15a: an automatic breach explains itself in the toast (which layer is OFF + where to fix it).
        if (ev.alert && ev.alert.titleKey === 'alert.cyber_breach' && ev.alert.titleParams?.source !== 'bench' && shell) {
          const p = ev.alert.titleParams || {};
          const attack = hasKey(`cyber.kind.${p.kind}`) ? t(`cyber.kind.${p.kind}`) : String(p.kind || '');
          const layers = cyberLayerNames(p.missing);
          shell.toast(
            layers
              ? t('toast.cyber_breach_cause', { attack, layers })
              : t('toast.cyber_breach_cause_generic', { attack }),
            'critical',
            6500
          );
        }
        // S15e: the AI monitor announces its fix in the same plain language as its alert.
        if (ev.alert && ev.alert.titleKey === 'alert.cyber_ai_fix' && shell) {
          shell.toast(alertText(ev.alert, state), 'info', 6500);
        }
        break;
      }
      // S42: mid-game milestones — done pays a real reward, missed costs nothing but the reward.
      case 'milestone': {
        const name = t(`milestone.${ev.id}.name`);
        if (ev.kind === 'done') {
          audio.play('fanfare');
          if (shell) shell.toast(t('toast.milestone_done', { name, gains: effectListText(ev.gains) || '—' }), 'info', 6500, { keep: true });
        } else {
          audio.play('warn');
          if (shell) shell.toast(t('toast.milestone_missed', { name }), 'warn', 5600, { keep: true });
        }
        break;
      }
      case 'relay':
        audio.play('relay');
        break;
      // S15d: opt-in Base Directives — offer / accepted / declined / expired / completed / failed.
      case 'directive': {
        if (ev.kind === 'offer') {
          audio.play('info');
          if (shell) {
            const def = getDirectiveDef(ev.defId);
            if (def) {
              // S42: name the contract and show the real reward / penalty numbers right in the toast.
              const fx = (ok) => effectListText(directiveEffects(def, ok).map((e) => ({ k: e.k, v: !ok && e.k !== 'stress' ? -e.v : e.v })));
              shell.toast(t('toast.directive_offer_named', { name: directiveName(ev.defId), reward: fx(true), penalty: fx(false) }), 'info', 6500, { keep: true });
            } else {
              shell.toast(t('toast.directive_offer'), 'info', 5200);
            }
          }
        } else if (ev.kind === 'completed') {
          audio.play('fanfare');
          if (shell) shell.toast(t('toast.directive_done', { directive: directiveName(ev.defId), gains: effectListText(ev.gains) || '—' }), 'info', 5200);
        } else if (ev.kind === 'failed') {
          audio.play('warn');
          if (shell) shell.toast(t('toast.directive_failed', { directive: directiveName(ev.defId), losses: effectListText(ev.losses) || '—' }), 'warn', 5200);
        }
        break;
      }
      // S16c: opt-in visitors with intent — arrival sound/toast, gift / robbery / gate latch on resolution.
      case 'visitor': {
        const vkey = `visitor.persona.${ev.visitorId}.name`;
        const vName = hasKey(vkey) ? t(vkey) : String(ev.visitorId || '');
        if (ev.kind === 'start') {
          audio.play('visitorArrive');
          if (shell) shell.toast(t('toast.visitor_arrive', { name: vName }), 'info', 5600);
        } else if (ev.kind === 'resolved') {
          if (ev.tone === 'good') audio.play('visitorGift');
          else if (ev.tone === 'bad') audio.play('visitorRob');
          else audio.play('gateLatch');
        }
        break;
      }
      case 'water':
        // S17b: real watering feedback (only emitted when waterPlot() really watered the bed)
        audio.play('pour');
        farmFx(ev);
        break;
      case 'sound':
        audio.play(ev.name);
        break;
      case 'toast': {
        const k = `toast.${ev.code}`;
        if (shell) shell.toast(hasKey(k) ? t(k, ev.params || {}) : String(ev.code), ev.tone || 'warn');
        audio.play(ev.tone === 'info' ? 'info' : 'warn');
        break;
      }
      case 'system': {
        if (ev.code === 'victory') {
          audio.play('backupArpeggio');
          showEndModal();
        } else if (ev.code === 'day90') {
          audio.play('info');
          showDay90Modal();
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

// ── gamepad navigation (standard mapping, polled once per frame) ─────────────
function gamepadFocusables() {
  // Scope M: the prologue overlay captures gamepad focus while it is open.
  const prologueRoot = document.getElementById('prologue');
  const modalRoot = document.getElementById('modal-root');
  const modalOpen = !!(modalRoot && modalRoot.firstElementChild);
  // The S13 title gate captures gamepad focus while it is open.
  const scope = prologue.isOpen()
    ? prologueRoot
    : sceneLayer.isOpen()
      ? document.getElementById('scene-layer')
      : titleVisible()
        ? document.getElementById('title')
        : modalOpen
          ? modalRoot
          : document.querySelector('.tab.is-active');
  if (!scope) return [];
  const nodes = Array.from(scope.querySelectorAll('button, [role="button"], a[href]'));
  return nodes.filter((el) => {
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    if (el.classList.contains('is-disabled') || el.closest('.hidden')) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  });
}

function setGamepadFocus(el) {
  if (gamepadFocusEl && gamepadFocusEl !== el) gamepadFocusEl.classList.remove('is-gp-focus');
  gamepadFocusEl = el || null;
  if (!gamepadFocusEl) return;
  gamepadFocusEl.classList.add('is-gp-focus');
  try {
    gamepadFocusEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  } catch {
    /* scrollIntoView options unsupported */
  }
}

/** Move the gamepad focus ring to the nearest visible control in a direction. */
function moveGamepadFocus(dir) {
  const items = gamepadFocusables();
  if (!items.length) return;
  const cur = gamepadFocusEl && items.includes(gamepadFocusEl) ? gamepadFocusEl : null;
  if (!cur) {
    setGamepadFocus(items[0]);
    return;
  }
  const cr = cur.getBoundingClientRect();
  const cx = cr.left + cr.width / 2;
  const cy = cr.top + cr.height / 2;
  let best = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect();
    const dx = r.left + r.width / 2 - cx;
    const dy = r.top + r.height / 2 - cy;
    let primary;
    let secondary;
    if (dir === 'right') {
      if (dx <= 4) continue;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (dir === 'left') {
      if (dx >= -4) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (dir === 'down') {
      if (dy <= 4) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else {
      if (dy >= -4) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    }
    const score = primary + secondary * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (best) setGamepadFocus(best);
}

function handleGamepadAction(act) {
  if (!booted || !state || !shell) return;
  const modalOpen = shell.isModalOpen();
  const titleOpen = titleVisible();
  const prologueOpen = prologue.isOpen();
  const sceneOpen = sceneLayer.isOpen();
  switch (act) {
    case 'confirm': {
      if (prologueOpen) {
        // Prologue: A / confirm advances (or activates the focused SKIP button).
        if (gamepadFocusEl && gamepadFocusEl.dataset && gamepadFocusEl.dataset.action === 'prologue-skip') prologue.skipAll();
        else prologue.advance();
        audio.play('click');
        return;
      }
      const items = gamepadFocusables();
      if (!items.length) return;
      const target = gamepadFocusEl && items.includes(gamepadFocusEl) ? gamepadFocusEl : null;
      if (!target) {
        // First press reveals the ring on the first control; the next A activates it.
        setGamepadFocus(items[0]);
        audio.play('click');
        return;
      }
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      break;
    }
    case 'back':
      // S54/S59a: an overlay (senses scene / modal) closes before the title gate resumes.
      if (prologueOpen) prologue.skipAll();
      else if (sceneOpen) actions.closeSenses();
      else if (modalOpen) actions.closeModal();
      else if (titleOpen) actions.titleContinue();
      else setGamepadFocus(null);
      break;
    case 'pause':
      if (prologueOpen) prologue.skipAll();
      else if (sceneOpen) actions.closeSenses();
      else if (modalOpen) actions.closeModal();
      else if (titleOpen) actions.titleContinue();
      else actions.togglePause();
      break;
    case 'tabPrev':
    case 'tabNext': {
      if (modalOpen || titleOpen || prologueOpen || sceneOpen) return;
      const ids = TABS.map((tb) => tb.id);
      const i = ids.indexOf(activeTab);
      const next = ids[(i + (act === 'tabNext' ? 1 : ids.length - 1)) % ids.length];
      actions.setTab(next);
      audio.play('click');
      break;
    }
    case 'up':
    case 'down':
    case 'left':
    case 'right':
      moveGamepadFocus(act);
      break;
    default:
      break;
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
  // S54: device fields come from the global prefs (the same values mirrored in state.settings);
  // autoLights stays a run setting carried over from the previous run.
  const keep = { ...(prefs || loadPrefs()), autoLights: state.settings.autoLights };
  clearSave();
  // Every new run gets a fresh random 32-bit world seed → different weather + event RNG arc.
  state = createInitialState(seed, {
    seedInt: randomSeedInt(),
    incidentZero: INCIDENT_ZERO_ON,
    difficulty: pendingNewGame.difficulty,
    tutorialMode: newRunTutorialMode(),
  });
  state.settings.lang = keep.lang;
  state.settings.muted = keep.muted;
  state.settings.volume = keep.volume;
  state.settings.sfxVolume = keep.sfxVolume;
  state.settings.musicVolume = keep.musicVolume;
  state.settings.ambienceVolume = keep.ambienceVolume;
  state.settings.reduceMotion = keep.reduceMotion;
  state.settings.autoLights = keep.autoLights;
  state.settings.speed = 1;
  setLang(keep.lang);
  audio.setMuted(keep.muted);
  audio.setVolume(keep.volume);
  audio.setSfxVolume(keep.sfxVolume);
  audio.setMusicVolume(keep.musicVolume);
  audio.setAmbienceVolume(keep.ambienceVolume);
  applyReduceMotion();
  lastSpeed = 1;
  acc = 0;
  activeTab = 'command'; // S13b: a new run always opens on COMMAND
  modalKind = null;
  dismissedKnockKey = null; // S26: popup re-arm state belongs to the old run
  pendingIntruderKey = null;
  lastCamKey = '';
  // S13: a NEW GAME confirmed from the title gate closes the gate with the fresh run.
  titleVisible() && hideTitle();
  incidentToastShown = false;
  if (shell) shell.closeModal();
  buildUI();
  renderTitle();
  runStarted = true;
  saveNow();
  audio.play('click');
  resetSessionBase();
  // Scope M: fresh run — show the Origin Will prologue first (Incident Zero toast waits for it).
  enterRunIntro(true);
}

// ── S13 title gate ──────────────────────────────────────────────────────────────
/** Fire the Incident Zero opening toast once the player has actually entered the OS. */
function announceIncidentZero(freshRun) {
  if (incidentToastShown || !freshRun || !state || !state.incident || state.incident.status !== 'active') return;
  incidentToastShown = true;
  if (shell) shell.toast(t('toast.incident_zero_start'), 'warn');
  audio.play('critical');
}

/** Title ▸ NEW GAME: opens the S13b difficulty panel; the basic tutorial starts with the run. */
function titleStart() {
  if (!booted || !state) return;
  audio.play('click');
  showTitleSetup();
  renderTitleSetup(pendingNewGame);
}

/** Title ▸ setup ▸ START RUN: fresh staged run restarts with the chosen options; a real run confirms the erase first. */
function titleSetupStart() {
  if (!booted || !state) return;
  if (!titleGateFresh()) {
    hideTitleSetup();
    actions.newGame(); // confirm modal stacks above the title gate (z 220 > 150)
    return;
  }
  // S54: device fields come from the global prefs (the same values mirrored in state.settings);
  // autoLights stays a run setting carried over from the previous run.
  const keep = { ...(prefs || loadPrefs()), autoLights: state.settings.autoLights };
  clearSave();
  state = createInitialState(seed, {
    seedInt: randomSeedInt(),
    incidentZero: INCIDENT_ZERO_ON,
    difficulty: pendingNewGame.difficulty,
    tutorialMode: newRunTutorialMode(),
  });
  state.settings.lang = keep.lang;
  state.settings.muted = keep.muted;
  state.settings.volume = keep.volume;
  state.settings.sfxVolume = keep.sfxVolume;
  state.settings.musicVolume = keep.musicVolume;
  state.settings.ambienceVolume = keep.ambienceVolume;
  state.settings.reduceMotion = keep.reduceMotion;
  state.settings.autoLights = keep.autoLights;
  state.settings.speed = 1;
  setLang(keep.lang);
  audio.setMuted(keep.muted);
  audio.setVolume(keep.volume);
  audio.setSfxVolume(keep.sfxVolume);
  audio.setMusicVolume(keep.musicVolume);
  audio.setAmbienceVolume(keep.ambienceVolume);
  applyReduceMotion();
  lastSpeed = 1;
  acc = 0;
  activeTab = 'command'; // S13b: a new run always opens on COMMAND
  modalKind = null;
  dismissedKnockKey = null; // S26: popup re-arm state belongs to the old run
  pendingIntruderKey = null;
  lastCamKey = '';
  hideTitleSetup();
  hideTitle();
  incidentToastShown = false;
  buildUI();
  renderTitle();
  runStarted = true;
  saveNow();
  audio.play('boot');
  resetSessionBase();
  // Scope M: fresh run — show the Origin Will prologue first (Incident Zero toast waits for it).
  enterRunIntro(true);
  dirty = true;
}

/** Title ▸ CONTINUE (or Esc): resume the staged run. */
function titleContinue() {
  if (!booted || !state) return;
  runStarted = true;
  hideTitle();
  audio.play('click');
  enterRunIntro(bootFreshRun);
  dirty = true;
}

/** Topbar ▸ Title screen: pause the live run behind the gate. */
function openTitle() {
  if (!booted || !state || modalKind) return;
  audio.play('click');
  showTitle({ freshRun: false });
  syncTitle(state, sessionBase); // S60: welcome card + one-line session summary
}

// ── S4 cyber-defense bench helpers ───────────────────────────────────────────
function cyberInputValue(name, fallback) {
  const el = document.querySelector(`[data-input="${name}"]`);
  return el && typeof el.value === 'string' ? el.value : fallback;
}

/** Re-send the latest signed command (first use passes, a later use is rejected as a replay). */
async function submitLastSignedCommand() {
  if (!state || !state.cyber.lastCommand) return;
  const s = state;
  const res = await processRequest(s.cyber, s.cyber.lastCommand.raw, {
    now: Date.now(),
    clockMin: s.clockMin,
    secret: commandSecret(s.meta.worldSeed),
  });
  if (s !== state) return;
  const impact = applyBenchImpact(res, s.cyber.lastCommand.raw);
  if (shell && res.code === 'auth_replay') shell.toast(t('toast.cyber_replay'), 'info');
  if (shell && res.code === 'auth_stale') shell.toast(t('toast.cyber_stale'), 'warn');
  audio.play(res.verdict === 'blocked' || impact ? 'warn' : 'click');
  dirty = true;
  saveNow();
}

/**
 * S5: a bench request that reached the origin applies its real penalty to the game
 * (dry food, water, stress, relays, containers, battery) and tells the player.
 */
function applyBenchImpact(res, raw) {
  if (!state || !res) return null;
  const evs = [];
  const impact = applyBenchBreach(state, res, evs, raw);
  if (!impact || !impact.ok) return null;
  res.breached = true;
  res.effect = impact.effect;
  if (evs.length) processEvents(evs);
  if (shell) {
    const attack = hasKey(`cyber.kind.${impact.attackId}`) ? t(`cyber.kind.${impact.attackId}`) : String(impact.attackId || '');
    const layers = cyberLayerNames(openCyberDefenseFixes(state.cyber.defenses, impact.attackId));
    const base = t('toast.cyber_breach', { effect: cyberEffectText(impact.effect) });
    shell.toast(
      layers
        ? `${base} · ${t('toast.cyber_breach_cause', { attack, layers })}`
        : base,
      'warn',
      6000
    );
  }
  return impact;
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
    writePrefs();
    syncSettingsModal();
    saveNow();
  },
  setVolume(pct) {
    const n = Math.max(0, Math.min(100, Number(pct)));
    if (!Number.isFinite(n)) return;
    state.settings.volume = Math.round(n) / 100;
    if (audio) audio.setVolume(state.settings.volume);
    dirty = true;
    writePrefs();
    syncSettingsModal();
    saveNow();
  },
  /** S27: effect sounds (clicks, alerts, sirens, weather one-shots) from the SFX slider. */
  setSfxVolume(pct) {
    const n = Math.max(0, Math.min(100, Number(pct)));
    if (!Number.isFinite(n)) return;
    state.settings.sfxVolume = Math.round(n) / 100;
    if (audio) audio.setSfxVolume(state.settings.sfxVolume);
    dirty = true;
    writePrefs();
    syncSettingsModal();
    saveNow();
  },
  /** S52: background music (piano BGM loop + procedural piano) from the music slider. */
  setMusicVolume(pct) {
    const n = Math.max(0, Math.min(100, Number(pct)));
    if (!Number.isFinite(n)) return;
    state.settings.musicVolume = Math.round(n) / 100;
    if (audio) audio.setMusicVolume(state.settings.musicVolume);
    dirty = true;
    writePrefs();
    syncSettingsModal();
    saveNow();
  },
  /** S52: outdoor ambience (hum, rain/wind/nature beds, thunder, dawn wildlife) from the ambience slider. */
  setAmbienceVolume(pct) {
    const n = Math.max(0, Math.min(100, Number(pct)));
    if (!Number.isFinite(n)) return;
    state.settings.ambienceVolume = Math.round(n) / 100;
    if (audio) audio.setAmbienceVolume(state.settings.ambienceVolume);
    dirty = true;
    writePrefs();
    syncSettingsModal();
    saveNow();
  },
  /**
   * S15f: play one of the sound-test cues from SYSTEM SETTINGS (siren / intruder / thunder /
   * storm / wind / rain / click). Audio-only: unlocks the context, plays, and if the game is
   * muted tells the player so instead of failing silently.
   */
  testSound(kind) {
    const list = SOUND_TESTS[kind] || SOUND_TESTS.click;
    if (!audio) return;
    audio.unlock();
    if (state.settings.muted) {
      if (shell) shell.toast(t('toast.audio_muted'), 'warn', 4200);
      return;
    }
    for (const name of list) audio.play(name);
    // Browser can leave the context suspended (blocked autoplay / silent mode): tell the player
    // instead of failing silently, once per session.
    setTimeout(() => {
      if (!audio || !audio.ctx || audio.ctx.state === 'running' || audioBlockedHintShown) return;
      audioBlockedHintShown = true;
      if (shell) shell.toast(t('toast.audio_blocked'), 'warn', 6200);
    }, 500);
  },
  toggleReduceMotion() {
    state.settings.reduceMotion = !state.settings.reduceMotion;
    applyReduceMotion();
    audio.play('click');
    dirty = true;
    writePrefs();
    syncSettingsModal();
    saveNow();
  },
  /** Auto lights: LIGHTS relay on at 18:00, off at 06:00. Applying it now gives instant feedback. */
  toggleAutoLights() {
    state.settings.autoLights = !state.settings.autoLights;
    const ev = [];
    applyAutoLights(state, seed, ev);
    if (ev.length) processEvents(ev);
    audio.play('click');
    if (shell) shell.toast(t(state.settings.autoLights ? 'toast.auto_lights_on' : 'toast.auto_lights_off'), 'info', 4200);
    dirty = true;
    syncSettingsModal();
    saveNow();
  },
  exportSave() {
    if (!state) return;
    audio.play('click');
    try {
      const text = serializeExport(state, achievementStore, { appVersion: APP_VERSION });
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = exportFileName(state);
      a.hidden = true;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      if (shell) shell.toast(t('toast.save_exported'), 'info');
    } catch {
      if (shell) shell.toast(t('toast.save_export_failed'), 'warn');
      audio.play('warn');
    }
  },
  importSavePick() {
    const input = document.querySelector('[data-input="import-save"]');
    if (input) {
      input.value = '';
      input.click();
    }
    audio.play('click');
  },
  async importSaveText(text) {
    const res = parseImport(text, seed);
    if (!res.ok) {
      if (shell) shell.toast(t('toast.save_import_bad'), 'warn');
      audio.play('warn');
      return false;
    }
    state = res.state;
    if (state.status === 'victory' && state.endless) state.status = 'playing';
    // S54: device prefs of THIS machine win over the file's device fields (language, mute, the
    // four audio faders, reduce motion); run settings (autoLights, aiReportAuto, speed…) come from the file.
    if (!prefs) prefs = loadPrefs();
    applyPrefsToState(state, prefs);
    setLang(state.settings.lang || 'th');
    achievementStore = mergeAchievements(achievementStore, res.achievements);
    saveAchievements(achievementStore);
    if (audio) {
      audio.setMuted(!!state.settings.muted);
      audio.setVolume(Number.isFinite(state.settings.volume) ? state.settings.volume : 0.7);
      audio.setSfxVolume(Number.isFinite(state.settings.sfxVolume) ? state.settings.sfxVolume : 1);
      audio.setMusicVolume(Number.isFinite(state.settings.musicVolume) ? state.settings.musicVolume : 1);
      audio.setAmbienceVolume(Number.isFinite(state.settings.ambienceVolume) ? state.settings.ambienceVolume : 1);
    }
    applyReduceMotion();
    lastSpeed = state.settings.speed > 0 ? state.settings.speed : 1;
    acc = 0;
    modalKind = null;
    if (shell) shell.closeModal();
    buildUI();
    updateAll();
    resetSessionBase();
    saveNow();
    if (state.status !== 'playing') showEndModal();
    if (shell) shell.toast(t('toast.save_imported'), 'info');
    audio.play('jobDone');
    return true;
  },
  /** S54: open the SETTINGS modal (topbar gear / title panel button). Never stacks over a modal. */
  openSettings() {
    if (!shell || !state || !booted) return;
    if (modalKind) return;
    audio.play('click');
    openSettingsModal();
  },
  /** S54: restore every device option to DEFAULT_PREFS — the save / run progress is NOT touched. */
  resetSettings() {
    if (!state) return;
    prefs = clampPrefs({});
    savePrefs(prefs);
    applyPrefsToState(state, prefs);
    setLang(prefs.lang);
    if (audio) {
      audio.setMuted(prefs.muted);
      audio.setVolume(prefs.volume);
      audio.setSfxVolume(prefs.sfxVolume);
      audio.setMusicVolume(prefs.musicVolume);
      audio.setAmbienceVolume(prefs.ambienceVolume);
    }
    applyReduceMotion();
    applyDensity();
    buildUI();
    renderTitle();
    syncTitle(state, sessionBase);
    saveNow();
    if (modalKind === 'settings') openSettingsModal(); // rebuild the open modal in the reset language
    if (shell) shell.toast(t('settings.resetDone'), 'info');
    audio.play('click');
  },
  /** S59a: open the eyes-closed listening overlay from LIFE (never over a modal / title / prologue). */
  openSenses() {
    if (!sceneLayer || sceneLayer.isOpen()) return;
    if (!booted || !state || !shell || modalKind || shell.isModalOpen() || titleVisible() || prologue.isOpen()) return;
    if (typeof shell.closeMixer === 'function') shell.closeMixer();
    const qaListen = Number(QA_PARAMS.get('senses_listen'));
    const qaFeedback = Number(QA_PARAMS.get('senses_feedback'));
    const ok = sceneLayer.openSenses(state, {
      salt: sensesSalt++,
      listenMs: Number.isFinite(qaListen) && qaListen >= 100 ? qaListen : undefined,
      feedbackMs: Number.isFinite(qaFeedback) && qaFeedback >= 100 ? qaFeedback : undefined,
    });
    if (!ok) return;
    setGamepadFocus(null);
    // S72: SENSES stays in the flat open space (no scene reverb / room offset).
    if (audio) audio.setSceneSpace(null);
    sceneSpaceId = null;
    audio.play('click');
    dirty = true;
  },
  /** S59a: leave the senses overlay (Esc / Close / gamepad B). The run state is untouched. */
  closeSenses() {
    if (!sceneLayer || !sceneLayer.isOpen()) return;
    sceneLayer.close();
    if (audio) audio.setSceneSpace(null);
    sceneSpaceId = null;
    audio.play('click');
    dirty = true;
  },
  /** S59b: open a routine scene (WAKE / SHOWER / KITCHEN / GARDEN / NIGHT). kind 'wake' | 'night' pins one. */
  openRoutine(kind) {
    if (!sceneLayer || sceneLayer.isOpen()) return false;
    if (!booted || !state || !shell || modalKind || shell.isModalOpen() || titleVisible() || prologue.isOpen() || tutorialActive(state)) return false;
    if (typeof shell.closeMixer === 'function') shell.closeMixer();
    const hour = Math.floor((((state.clockMin % 1440) + 1440) % 1440) / 60);
    const id = kind === 'wake' ? 'WAKE' : kind === 'night' ? 'NIGHT' : routineForHour(hour);
    const qaHold = Number(QA_PARAMS.get('life_hold'));
    const ok = sceneLayer.openRoutine(state, id, { holdMs: Number.isFinite(qaHold) && qaHold >= 100 ? qaHold : undefined });
    if (!ok) return false;
    // S72: every routine scene has its own space — hall send multiplier + small room pan offset.
    if (audio) audio.setSceneSpace(id);
    sceneSpaceId = id;
    if (id === 'WAKE') markRitual('wake');
    if (id === 'NIGHT') markRitual('night');
    setGamepadFocus(null);
    audio.play('click');
    dirty = true;
    syncRitual();
    return true;
  },
  /** S59b: "Not now" on the invite card — the same invite returns tomorrow. */
  dismissRitual(kind) {
    markRitual(kind === 'night' ? 'night' : 'wake');
    syncRitual();
    audio.play('click');
  },
  /** S59c: calm console toggle (device pref; only the prefs blob and html[data-density] change). */
  toggleDensity() {
    if (!prefs) prefs = loadPrefs();
    const next = prefs.uiDensity === 'calm' ? 'full' : 'calm';
    prefs = clampPrefs({ ...prefs, uiDensity: next });
    savePrefs(prefs);
    applyDensity();
    syncSettingsModal();
    if (shell) shell.toast(t(next === 'calm' ? 'toast.calm_on' : 'toast.calm_off'), 'info');
    audio.play('click');
  },
  openAbout() {
    if (!shell) return;
    audio.play('click');
    modalKind = 'about';
    shell.openModal({
      kicker: t('about.kicker'),
      title: t('about.title'),
      extraHtml: aboutHtml({ version: APP_VERSION, platform: platformName() }),
      actions: [{ label: t('about.close'), action: 'close-modal', kind: 'btn-primary' }],
    });
  },
  /** Scope M: replay the Origin Will prologue from the title gate or the About modal. */
  openPrologue() {
    if (!prologue || prologue.isOpen()) return;
    // Single UI layer: replay closes the About modal first; never stack over live decisions.
    if (shell && shell.isModalOpen()) {
      if (modalKind !== 'about') return;
      shell.closeModal();
      modalKind = null;
    }
    audio.play('click');
    openPrologueNow();
  },
  setLang(lang) {
    if (!['th', 'en'].includes(lang) || state.settings.lang === lang) return;
    state.settings.lang = lang;
    setLang(lang);
    audio.play('click');
    buildUI();
    renderTitle();
    syncTitle(state, sessionBase);
    writePrefs();
    saveNow();
    if (modalKind === 'settings') openSettingsModal(); // rebuild the open modal in the new language
  },
  titleStart() {
    titleStart();
  },
  titleContinue() {
    titleContinue();
  },
  openTitle() {
    openTitle();
  },
  titleSetupStart() {
    titleSetupStart();
  },
  titleSetupBack() {
    hideTitleSetup();
    renderTitleSetup(pendingNewGame);
    audio.play('click');
  },
  pickDifficulty(id) {
    pendingNewGame.difficulty = normalizeDifficulty(id);
    renderTitleSetup(pendingNewGame);
    audio.play('click');
  },
  restartTutorial() {
    if (!state) return;
    if (modalKind === 'settings') {
      // S54: replay tutorial from the SETTINGS modal → close it so the tutorial overlay is visible.
      if (shell) shell.closeModal();
      modalKind = null;
    }
    startTutorial(state, 'basic');
    activeTab = 'command';
    if (shell) shell.setActiveTab('command');
    lastTutKey = '';
    lastTutTab = '';
    audio.play('click');
    dirty = true;
    refresh();
    saveNow();
  },
  tutorialNext() {
    if (!state || !state.tutorial || !state.tutorial.active) return;
    if (!currentTutorialStep(state)) return;
    const res = advanceTutorial(state);
    if (res.finished && shell) shell.toast(t('tutorial.finished'), 'info');
    audio.play('click');
    syncTutorial();
    dirty = true;
    saveNow();
  },
  tutorialEnd() {
    if (!state || !state.tutorial || !state.tutorial.active) return;
    endTutorial(state);
    if (shell) shell.toast(t('tutorial.finished'), 'info');
    syncTutorial();
    audio.play('click');
    dirty = true;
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
  toggleRuleEditor() {
    state.settings.ruleEditorOpen = !state.settings.ruleEditorOpen;
    audio.play('click');
    dirty = true;
  },
  closeRuleEditor() {
    if (!state || !state.settings.ruleEditorOpen) return;
    state.settings.ruleEditorOpen = false;
    audio.play('click');
    dirty = true;
    saveNow();
  },
  togglePresets() {
    state.settings.presetsOpen = !state.settings.presetsOpen;
    audio.play('click');
    dirty = true;
  },
  addPreset(id) {
    const res = addPresetRule(state, id);
    dirty = true;
    if (!res.ok) {
      const k = `toast.rule_${res.reason}`;
      if (shell) shell.toast(hasKey(k) ? t(k) : t('toast.rule_bad'), 'warn');
      audio.play('warn');
      return;
    }
    if (shell) shell.toast(t('toast.rule_added'), 'info');
    audio.play('relay');
    saveNow();
  },
  createRule() {
    const mod = modules.energy;
    if (!mod || !mod.submitRule) return;
    const res = mod.submitRule();
    if (!res) return;
    dirty = true;
    if (!res.ok) {
      const k = `toast.rule_${res.reason}`;
      if (shell) shell.toast(hasKey(k) ? t(k) : t('toast.rule_bad'), 'warn');
      audio.play('warn');
      return;
    }
    if (shell) shell.toast(t('toast.rule_added'), 'info');
    audio.play('relay');
    saveNow();
  },
  previewRuleForm() {
    const mod = modules.energy;
    if (mod && mod.previewRuleForm) mod.previewRuleForm();
    audio.play('click');
    dirty = true;
  },
  deleteRule(id) {
    const res = removeRule(state, id);
    dirty = true;
    if (!res.ok) {
      const k = `toast.rule_${res.reason}`;
      if (shell) shell.toast(hasKey(k) ? t(k) : res.reason, 'warn');
      audio.play('warn');
      return;
    }
    processEvents(res.events);
    if (shell) shell.toast(t('toast.rule_deleted'), 'info');
    audio.play('relay');
    saveNow();
  },
  aiRunJob(id) {
    const res = queueAiJob(state, seed, id);
    dirty = true;
    if (!res.ok) {
      const k = `toast.ai_${res.reason}`;
      if (shell) shell.toast(hasKey(k) ? t(k) : res.reason, 'warn');
      audio.play('warn');
      return;
    }
    if (shell) shell.toast(t('toast.ai_job_queued'), 'info');
    audio.play('click');
    saveNow();
  },
  aiCancelJob() {
    const res = cancelAiJob(state);
    if (!res.ok) return;
    if (shell) shell.toast(t('toast.ai_cancelled'), 'info');
    audio.play('click');
    dirty = true;
    saveNow();
  },
  aiAddSuggestion(idx) {
    const n = Number(idx);
    const sug = suggestionToRule(state, seed, n);
    if (!sug.ok) {
      if (shell) shell.toast(t('toast.ai_suggestion_missing'), 'warn');
      audio.play('warn');
      return;
    }
    const res = addRule(state, sug.spec);
    dirty = true;
    if (!res.ok) {
      const k = `toast.rule_${res.reason}`;
      if (shell) shell.toast(hasKey(k) ? t(k) : t('toast.rule_bad'), 'warn');
      audio.play('warn');
      return;
    }
    sug.remove();
    if (shell) shell.toast(t('toast.ai_suggestion_added'), 'info');
    audio.play('relay');
    if (modalKind === 'aiReport' && aiReport.isOpen()) aiReport.redraw(state, seed); // S17e: report card stays in sync
    saveNow();
  },
  openAiReport() {
    if (modalKind) return;
    audio.play('click');
    openAiReportNow();
  },
  toggleAiReportAuto() {
    state.settings.aiReportAuto = !state.settings.aiReportAuto;
    if (!state.settings.aiReportAuto) pendingAiReport = null;
    audio.play('click');
    dirty = true;
    saveNow();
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
    const c = state && state.farm && state.farm.compost;
    if (!c || c.batch || c.wasteKg < 5) return; // S41: disabled button — never spam the warn toast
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
    if (state.status !== 'playing') return;
    processEvents(rest6h(state, seed));
    wellbeingFx('rest'); // S15b: rest pad + dim overlay (audio/visual only)
    dirty = true;
    saveNow();
  },
  meditate() {
    if (state.status !== 'playing') return;
    processEvents(meditate(state, seed));
    wellbeingFx('meditate'); // S15b: singing bowl + dim overlay
    dirty = true;
    saveNow();
  },
  study() {
    const willStudy = state.status === 'playing' && !!(wellbeingPreview(state, 'study') || {}).ok;
    processEvents(studySkill(state, seed));
    if (willStudy) wellbeingFx('study'); // S15b: book-open SFX + dim overlay (only when the study really runs)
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
    // S15d: show the numeric consequences of the choice right away (same list stored in the alert/log).
    const logEntry = state.crisis && state.crisis.log && state.crisis.log[0];
    const fxTxt = effectListText(logEntry && logEntry.effects);
    if (fxTxt && shell) shell.toast(t('toast.crisis_effects', { effects: fxTxt }), 'info', 5200);
    dirty = true;
    saveNow();
    // S22: a choice made inside the DECISION MATRIX popup closes it (time resumes at the same speed).
    closeDecisionIfOpen();
  },
  // ── S15d: Base Directives (opt-in contracts) ─────────────────────────────────
  directiveAccept() {
    if (!state || state.status !== 'playing') return;
    const res = acceptDirective(state, seed);
    processEvents(res.events);
    if (!res.ok && shell) shell.toast(t('toast.directive_none'), 'warn');
    audio.play(res.ok ? 'click' : 'warn');
    dirty = true;
    saveNow();
  },
  directiveDecline() {
    if (!state || state.status !== 'playing') return;
    const res = declineDirective(state, seed);
    processEvents(res.events);
    if (!res.ok && shell) shell.toast(t('toast.directive_none'), 'warn');
    audio.play(res.ok ? 'click' : 'warn');
    dirty = true;
    saveNow();
  },
  // ── S16b: home events (knock at the door in the dark / water leak + repair steps) ──
  homeChoice(id) {
    if (!state || state.status !== 'playing') return;
    const res = homeChoose(state, seed, id);
    if (!res.ok) {
      if (shell) shell.toast(t(res.reason === 'need_parts' ? 'home.needParts' : 'home.busy'), 'warn');
      audio.play('warn');
      return;
    }
    if (res.sfx) audio.play(res.sfx);
    const wasKnockOpen = modalKind === 'knock' && knockDecision && knockDecision.isOpen();
    // S26: a fatal knock (`killed`) closes the popup first so the end-of-run modal stands alone.
    if (res.outcome === 'killed' && wasKnockOpen) {
      knockDecision.close();
      modalKind = null;
    }
    processEvents(res.events); // HOME_DONE toast (with the named outcome) + defeat event → end modal
    const fxTxt = effectListText(res.effects);
    if (res.done && fxTxt && shell) shell.toast(t('toast.home_effects', { effects: fxTxt }), res.tone === 'bad' ? 'warn' : 'info', 5600);
    dirty = true;
    saveNow();
    if (res.done && res.outcome && res.entry && state.status === 'playing') {
      // S26: every resolved knock ends on the RESULT phase — whether the choice was made in the
      // popup or on the WAR-ROOM card. Time stays paused until the player acknowledges.
      if (knockDecision.showResult(state, res.entry)) {
        modalKind = 'knock';
        acc = 0;
        dirty = true;
      }
    } else if (modalKind === 'knock' && knockDecision && knockDecision.isOpen()) {
      knockDecision.close();
      modalKind = null;
      dirty = true;
    }
    closeDecisionIfOpen();
  },
  // ── S20: outpost side events (gate dog, parcel, tarp, inverter fan, radio call) ──
  outpostChoice(id) {
    if (!state || state.status !== 'playing') return;
    const res = outpostChoose(state, seed, id);
    if (!res.ok) {
      if (shell) shell.toast(t('home.busy'), 'warn');
      audio.play('warn');
      return;
    }
    if (res.sfx) audio.play(res.sfx);
    processEvents(res.events);
    const fxTxt = effectListText(res.effects);
    if (res.done && fxTxt && shell) shell.toast(t('toast.home_effects', { effects: fxTxt }), res.tone === 'bad' ? 'warn' : 'info', 5600);
    dirty = true;
    saveNow();
    closeDecisionIfOpen();
  },
  // ── S16c: visitors with intent (greet / turn away + arrival clip review) ──
  visitorChoice(id) {
    if (!state || state.status !== 'playing') return;
    const res = visitorChoose(state, seed, id);
    if (!res.ok) {
      if (shell) shell.toast(t('visitor.busy'), 'warn');
      audio.play('warn');
      return;
    }
    audio.play('click');
    processEvents(res.events); // toast (alert) + visitorGift / visitorRob / gateLatch (visitor resolved)
    dirty = true;
    saveNow();
    closeDecisionIfOpen();
  },
  visitorClip() {
    if (!state || state.status !== 'playing') return;
    const stay = activeVisitor(state);
    if (!stay) return;
    const mod = modules.warroom;
    const r = mod && mod.cycleVisitorClip ? mod.cycleVisitorClip(state) : 'none';
    if (r === 'none') {
      audio.play('warn');
      if (shell) shell.toast(t('visitor.clip.camOff'), 'warn', 3600);
      return;
    }
    if (r === 'play') {
      if (markVisitorClipViewed(state)) dirty = true;
      audio.play('visitorClip');
      saveNow();
    } else {
      audio.play('click');
    }
    updateAll();
  },
  goto(tab) {
    setTab(tab);
    audio.play('click');
  },
  // ── S18b: AI VISION actions (view-only: change tab / focus the card / close) ──
  visionGo(tab) {
    if (!state || state.status !== 'playing') return false;
    const dest = tab === 'energy' ? 'energy' : tab === 'farm' ? 'farm' : null;
    if (!dest || isTutorialTabLocked(state, dest) || dest === activeTab) return false;
    setTab(dest);
    audio.play('click');
    return true;
  },
  visionFocusCard() {
    return !!(state && activeVisitor(state));
  },
  visionClose() {
    const canvas = document.querySelector('#tab-warroom [data-b="cctv"]');
    if (canvas && typeof canvas.blur === 'function') canvas.blur();
    return true;
  },
  // ── S4 cyber-defense bench (WAR-ROOM ▸ CYBER DEFENSE) ──────────────────────
  setWarView(view) {
    if (!state || !['ops', 'cyber'].includes(view) || state.settings.warView === view) return;
    state.settings.warView = view;
    audio.play('click');
    dirty = true;
    saveNow();
  },
  cycleCamMode() {
    const mod = modules.warroom;
    if (mod && mod.cycleCamMode) {
      mod.cycleCamMode();
      audio.play('click');
      updateAll();
    }
  },
  // P4C: switch the CCTV card to another perimeter camera (view-only; never touches state/save).
  pickCamera(id) {
    const mod = modules.warroom;
    if (mod && mod.pickCamera) {
      mod.pickCamera(id);
      audio.play('click');
      updateAll();
    }
  },
  cycleCamPlayback() {
    const mod = modules.warroom;
    if (mod && mod.cycleCamPlayback) {
      const ok = mod.cycleCamPlayback();
      audio.play('click');
      updateAll();
      return ok;
    }
    return false;
  },
  cyberToggleDefense(id) {
    if (!state || !CYBER_DEFENSES.includes(id)) return;
    const on = !state.cyber.defenses[id];
    setDefense(state.cyber, id, on);
    audio.play(on ? 'click' : 'warn');
    dirty = true;
    saveNow();
  },
  // S38: one-click "enable all defenses" for new players (also used by the COMMAND incident guide).
  cyberEnableAll() {
    if (!state || !state.cyber || !state.cyber.defenses) return;
    let changed = 0;
    for (const id of CYBER_DEFENSES) {
      if (!state.cyber.defenses[id]) {
        setDefense(state.cyber, id, true);
        changed += 1;
      }
    }
    audio.play(changed ? 'relay' : 'click');
    if (shell) shell.toast(t(changed ? 'toast.cyber_enable_all' : 'toast.cyber_all_on', { n: changed }), 'info', 4600);
    dirty = true;
    saveNow();
  },
  incidentGuide() {
    if (!state) return;
    if (state.settings.warView !== 'cyber') state.settings.warView = 'cyber';
    if (activeTab === 'warroom') {
      const mod = modules.warroom;
      if (mod && mod.update) mod.update(state);
    } else {
      setTab('warroom');
    }
    audio.play('click');
    dirty = true;
    saveNow();
  },
  // S15e: Cyber AI monitor — MANUAL / AUTO mode + player override.
  cyberAiMode(mode) {
    if (!state || !state.cyber) return;
    const res = setCyberAiMode(state, mode);
    if (!res.ok || !res.changed) return;
    audio.play(mode === 'auto' ? 'info' : 'click');
    if (shell) shell.toast(t(mode === 'auto' ? 'toast.cyber_ai_on' : 'toast.cyber_ai_off'), mode === 'auto' ? 'info' : 'warn', 5600);
    dirty = true;
    saveNow();
  },
  cyberAiOverride() {
    if (!state || !state.cyber) return;
    const res = overrideCyberAi(state);
    if (!res.ok) return;
    audio.play('click');
    if (shell) {
      const layers = cyberLayerNames(res.reverted);
      shell.toast(t(layers ? 'toast.cyber_ai_override' : 'toast.cyber_ai_override_none', { layers }), 'warn', 5600);
    }
    dirty = true;
    saveNow();
  },
  /** S15a: the breach explainer's one-click fix — re-enable every layer that stops this attack. */
  cyberEnableFixes(attackId) {
    if (!state || !state.cyber) return;
    const ids = openCyberDefenseFixes(state.cyber.defenses, attackId);
    if (!ids.length) return;
    for (const id of ids) {
      if (CYBER_DEFENSES.includes(id)) setDefense(state.cyber, id, true);
    }
    audio.play('click');
    if (shell) shell.toast(t('toast.cyber_fixes_on', { layers: cyberLayerNames(ids) }), 'info');
    dirty = true;
    saveNow();
  },
  cyberResetRate() {
    if (!state) return;
    resetRateLimit(state.cyber);
    audio.play('click');
    if (shell) shell.toast(t('toast.cyber_rate_reset'), 'info');
    dirty = true;
    saveNow();
  },
  async cyberSend() {
    if (!state) return;
    const s = state;
    const raw = cyberInputValue('cyber-raw', presetRaw('clean'));
    const res = await processRequest(s.cyber, raw, {
      now: Date.now(),
      clockMin: s.clockMin,
      secret: commandSecret(s.meta.worldSeed),
    });
    if (s !== state) return;
    const impact = applyBenchImpact(res, raw);
    audio.play(res.verdict === 'blocked' || impact ? 'warn' : res.verdict === 'neutralized' ? 'info' : 'click');
    dirty = true;
    saveNow();
  },
  async cyberBurst() {
    if (!state) return;
    const s = state;
    const raw = cyberInputValue('cyber-raw', presetRaw('burst'));
    const { summary } = await runBurst(s.cyber, raw, 12, {
      now: Date.now(),
      clockMin: s.clockMin,
      secret: commandSecret(s.meta.worldSeed),
    });
    if (s !== state) return;
    const impact = applyBenchImpact(summary, raw);
    const limited = summary.burst.rateLimited;
    if (shell) {
      shell.toast(
        t('toast.cyber_burst', { pass: summary.burst.passed, total: summary.burst.total, limited }),
        limited > 0 ? 'info' : 'warn'
      );
    }
    audio.play(impact ? 'warn' : limited > 0 ? 'info' : 'warn');
    dirty = true;
    saveNow();
  },
  async cyberSign() {
    if (!state) return;
    const s = state;
    const typed = cyberInputValue('cyber-cmd', '').trim().slice(0, 96);
    const command = typed || 'RELAY_FREEZER_ON';
    const signed = await createSignedCommand({ secret: commandSecret(s.meta.worldSeed), now: Date.now(), command });
    if (s !== state) return;
    if (!signed.ok) {
      if (shell) shell.toast(t('toast.cyber_crypto_unavailable'), 'warn');
      audio.play('warn');
      return;
    }
    s.cyber.lastCommand = {
      raw: signed.raw,
      body: signed.body,
      method: signed.method,
      path: signed.path,
      ts: signed.ts,
      nonce: signed.nonce,
      sig: signed.sig,
      command: signed.command,
    };
    s.cyber.counters.commandsSigned += 1;
    audio.play('click');
    dirty = true;
    saveNow();
  },
  async cyberSendSigned() {
    await submitLastSignedCommand();
  },
  async cyberReplay() {
    await submitLastSignedCommand();
  },
  async cyberTamper() {
    if (!state || !state.cyber.lastCommand) return;
    const s = state;
    const raw = tamperSignedCommand(s.cyber.lastCommand);
    if (raw == null) return;
    const res = await processRequest(s.cyber, raw, {
      now: Date.now(),
      clockMin: s.clockMin,
      secret: commandSecret(s.meta.worldSeed),
    });
    if (s !== state) return;
    applyBenchImpact(res, raw);
    audio.play('warn');
    if (res.verdict === 'blocked' && shell) shell.toast(t('toast.cyber_tamper', { code: res.code }), 'info');
    dirty = true;
    saveNow();
  },
  async cyberRunLab() {
    if (!state) return;
    const s = state;
    const password = cyberInputValue('cyber-pass', '');
    const plaintext = cyberInputValue('cyber-msg', '');
    const res = await runCryptoLab({ password, plaintext });
    if (s !== state) return;
    if (!res.ok) {
      const k = res.code === 'crypto_bad_input' ? 'toast.cyber_lab_bad' : 'toast.cyber_crypto_unavailable';
      if (shell) shell.toast(t(k), 'warn');
      audio.play('warn');
      return;
    }
    storeCryptoResult(s.cyber, res, s.clockMin);
    const verified = res.decryptOk && res.tamperRejected;
    if (shell) shell.toast(t(verified ? 'toast.cyber_lab_ok' : 'toast.cyber_lab_warn'), verified ? 'info' : 'warn');
    audio.play(verified ? 'jobDone' : 'warn');
    dirty = true;
    saveNow();
  },
  cyberSweep() {
    if (!state) return;
    const m = recordIdsSweep(state.cyber, state.clockMin);
    if (shell) shell.toast(t('toast.cyber_sweep', { tp: m.tp, fp: m.fp, fn: m.fn, tn: m.tn }), 'info');
    audio.play('click');
    dirty = true;
    saveNow();
  },
  incidentIntercept() {
    if (!state || !state.incident || state.incident.status !== 'active') return;
    const evs = [];
    const res = resolveIncidentZero(state, seed, evs);
    if (evs.length) processEvents(evs);
    if (res && res.blockedCount === res.total) audio.play('backupArpeggio');
    dirty = true;
    saveNow();
  },
  incidentSkip() {
    if (!state || !state.incident || state.incident.status !== 'active') return;
    if (!skipIncidentZero(state, seed, [])) return;
    if (shell) shell.toast(t('toast.incident_zero_skip'), 'info');
    audio.play('click');
    dirty = true;
    saveNow();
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
    // S26: is the knock itself still waiting for a decision? (a decide-later dismissal is remembered;
    // the RESULT phase belongs to an already-resolved knock and is never re-armed)
    const knockDeciding = !!(state && state.home && state.home.event && state.home.event.kind === 'knock' && state.home.event.step === 'decide');
    if (modalKind === 'confirm') {
      // Cancel returns to the end-of-run modal (the run is still over).
      shell.closeModal();
      modalKind = null;
      if (state && state.status !== 'playing') showEndModal();
    } else if (modalKind === 'end') {
      // Backdrop / Esc must not leave a finished run without any way to start over.
      return;
    } else if (modalKind === 'aiReport') {
      // S17e: close the report; game time resumes at the same speed (speed was never changed).
      aiReport.close();
      modalKind = null;
      audio.play('click');
      dirty = true;
      saveNow();
    } else if (modalKind === 'knock') {
      // S18a/S26: decide later — remember the knock so the deferred auto-open does not pop straight back.
      if (knockDeciding) dismissedKnockKey = activeKnockKey();
      knockDecision.close();
      modalKind = null;
      audio.play('click');
      dirty = true;
      saveNow();
    } else if (modalKind === 'intruder') {
      // S26: acknowledge the CAM-01 alert.
      intruderAlert.close();
      modalKind = null;
      audio.play('click');
      dirty = true;
      saveNow();
    } else if (modalKind === 'decision') {
      // S22: decide later — remember the dismissed situation so it does not pop straight back,
      // while the WAR-ROOM card stays available; a new step / new situation has a new key.
      const cur = state ? pendingDecision(state) : null;
      dismissedDecisionKey = cur ? cur.key : null;
      decisionPopup.close();
      modalKind = null;
      audio.play('click');
      dirty = true;
      saveNow();
    } else if (modalKind === 'day90') {
      // S28: keep playing past Day 90 — the run continues and victory fires once the gap closes.
      shell.closeModal();
      modalKind = null;
      audio.play('click');
      dirty = true;
      saveNow();
    } else {
      shell.closeModal();
      modalKind = null;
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
    case 'toggle-mixer': // S52: top-bar audio mixer popover (non-blocking)
      if (shell) shell.toggleMixer();
      break;
    case 'close-mixer':
      if (shell) shell.closeMixer();
      break;
    case 'open-settings': // S54: SETTINGS modal (topbar gear / title panel)
      actions.openSettings();
      break;
    case 'reset-settings':
      actions.resetSettings();
      break;
    case 'open-senses': // S59a: OUTPOST LIFE ▸ SENSES (eyes-closed listening)
      actions.openSenses();
      break;
    case 'scene-close':
      actions.closeSenses();
      break;
    case 'senses-answer':
      sceneLayer.answer(el.dataset.id);
      break;
    case 'open-routine': // S59b: routine scene (kind wake / night / auto by hour)
      actions.openRoutine(el.dataset.kind || 'auto');
      break;
    case 'ritual-dismiss':
      actions.dismissRitual(el.dataset.kind || 'wake');
      break;
    case 'routine-next':
      sceneLayer.nextBeat();
      break;
    case 'toggle-density': // S59c: calm console
      actions.toggleDensity();
      break;
    case 'toggle-reduce-motion':
      actions.toggleReduceMotion();
      break;
    case 'toggle-auto-lights':
      actions.toggleAutoLights();
      break;
    case 'test-sound':
      actions.testSound(el.dataset.sound);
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
    case 'toggle-rule-editor':
      actions.toggleRuleEditor();
      break;
    case 'close-rule-editor':
      actions.closeRuleEditor();
      break;
    case 'toggle-presets':
      actions.togglePresets();
      break;
    case 'add-preset':
      actions.addPreset(el.dataset.id);
      break;
    case 'create-rule':
      actions.createRule();
      break;
    case 'preview-rule':
      actions.previewRuleForm();
      break;
    case 'delete-rule':
      actions.deleteRule(el.dataset.id);
      break;
    case 'ai-open-report':
      actions.openAiReport();
      break;
    case 'toggle-ai-report-auto':
      actions.toggleAiReportAuto();
      break;
    case 'ai-report-close':
      actions.closeModal();
      break;
    case 'knock-later':
      actions.closeModal();
      break;
    case 'knock-result-ok':
      actions.closeModal();
      break;
    case 'intruder-ok':
      actions.closeModal();
      break;
    case 'decision-later':
      actions.closeModal();
      break;
    case 'ai-report-goto':
      actions.closeModal();
      if (el.dataset.tab) actions.setTab(el.dataset.tab);
      break;
    case 'ai-run-job':
      actions.aiRunJob(el.dataset.id);
      break;
    case 'ai-cancel-job':
      actions.aiCancelJob();
      break;
    case 'ai-add-suggestion':
      actions.aiAddSuggestion(el.dataset.idx);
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
    case 'home-choice':
      actions.homeChoice(el.dataset.id);
      break;
    case 'outpost-choice':
      actions.outpostChoice(el.dataset.id);
      break;
    case 'visitor-choice':
      actions.visitorChoice(el.dataset.id);
      break;
    case 'visitor-clip':
      actions.visitorClip();
      break;
    case 'directive-accept':
      actions.directiveAccept();
      break;
    case 'directive-decline':
      actions.directiveDecline();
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
    case 'export-save':
      actions.exportSave();
      break;
    case 'import-save':
      actions.importSavePick();
      break;
    case 'open-about':
      actions.openAbout();
      break;
    case 'open-prologue':
      actions.openPrologue();
      break;
    case 'prologue-advance':
      if (prologue.isOpen()) prologue.advance();
      break;
    case 'prologue-skip':
      if (prologue.isOpen()) prologue.skipAll();
      break;
    case 'open-title':
      actions.openTitle();
      break;
    case 'title-start':
      actions.titleStart();
      break;
    case 'title-continue':
      actions.titleContinue();
      break;
    case 'title-settings':
      if (toggleTitleSettings()) audio.play('click');
      break;
    case 'title-setup-start':
      actions.titleSetupStart();
      break;
    case 'title-setup-back':
      actions.titleSetupBack();
      break;
    case 'pick-difficulty':
      actions.pickDifficulty(el.dataset.difficulty);
      break;
    case 'restart-tutorial':
      actions.restartTutorial();
      break;
    case 'tutorial-next':
      actions.tutorialNext();
      break;
    case 'tutorial-end':
      actions.tutorialEnd();
      break;
    case 'set-war-view':
      actions.setWarView(el.dataset.view);
      break;
    case 'cam-mode':
      actions.cycleCamMode();
      break;
    case 'pick-camera':
      actions.pickCamera(el.dataset.cam);
      break;
    case 'cam-playback':
      if (!actions.cycleCamPlayback() && shell) shell.toast(t('war.cam.playback.empty'), 'info', 2800);
      break;
    case 'cyber-toggle':
      actions.cyberToggleDefense(el.dataset.id);
      break;
    case 'cyber-enable-all':
      actions.cyberEnableAll();
      break;
    case 'incident-guide':
      actions.incidentGuide();
      break;
    case 'cyber-ai-mode':
      actions.cyberAiMode(el.dataset.mode);
      break;
    case 'cyber-ai-override':
      actions.cyberAiOverride();
      break;
    case 'cyber-reset-rate':
      actions.cyberResetRate();
      break;
    case 'cyber-preset': {
      const id = el.dataset.id;
      if (!state || !CYBER_PRESET_IDS.includes(id)) break;
      const ta = document.querySelector('[data-input="cyber-raw"]');
      if (ta) ta.value = presetRaw(id, { now: Date.now() });
      document.querySelectorAll('[data-action="cyber-preset"]').forEach((b) => b.classList.toggle('is-active', b === el));
      audio.play('click');
      if (id === 'burst') actions.cyberBurst();
      break;
    }
    case 'cyber-send':
      actions.cyberSend();
      break;
    case 'cyber-burst':
      actions.cyberBurst();
      break;
    case 'cyber-sign':
      actions.cyberSign();
      break;
    case 'cyber-send-signed':
      actions.cyberSendSigned();
      break;
    case 'cyber-tamper':
      actions.cyberTamper();
      break;
    case 'cyber-replay':
      actions.cyberReplay();
      break;
    case 'cyber-run-lab':
      actions.cyberRunLab();
      break;
    case 'cyber-sweep':
      actions.cyberSweep();
      break;
    case 'incident-intercept':
      actions.incidentIntercept();
      break;
    case 'incident-skip':
      actions.incidentSkip();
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
  const cueBefore = audio ? audio.history.length : 0;
  dispatchClick(action, el);
  // S15g: guarantee an audible click for every UI action. Several handlers (tab rail, goto-tab,
  // card toggles...) update state without calling audio.play, so those clicks used to be silent.
  if (audio && !audio.muted && audio.history.length === cueBefore) audio.play('click');
});

document.addEventListener('input', (e) => {
  if (!booted) return;
  const el = e.target && e.target.closest ? e.target.closest('[data-input]') : null;
  if (!el) return;
  if (el.dataset.input === 'volume') actions.setVolume(el.value);
  else if (el.dataset.input === 'sfxVolume') actions.setSfxVolume(el.value);
  else if (el.dataset.input === 'musicVolume') actions.setMusicVolume(el.value);
  else if (el.dataset.input === 'ambienceVolume') actions.setAmbienceVolume(el.value);
});

document.addEventListener('change', (e) => {
  if (!booted) return;
  const el = e.target && e.target.closest ? e.target.closest('[data-input="import-save"]') : null;
  if (!el) return;
  const file = el.files && el.files[0];
  el.value = '';
  if (!file) return;
  const fail = () => {
    if (shell) shell.toast(t('toast.save_import_bad'), 'warn');
    audio.play('warn');
  };
  if (typeof file.text === 'function') {
    file.text().then((text) => actions.importSaveText(text)).catch(fail);
  } else {
    const reader = new FileReader();
    reader.onload = () => actions.importSaveText(String(reader.result || ''));
    reader.onerror = fail;
    reader.readAsText(file);
  }
});

window.addEventListener('gamepadconnected', () => {
  if (!booted || !shell) return;
  shell.toast(t('toast.gamepad_connected'), 'info', 5200);
});
window.addEventListener('gamepaddisconnected', () => {
  setGamepadFocus(null);
  gamepadNav.reset();
});

document.addEventListener('keydown', (e) => {
  if (!booted) return;
  // S54/S59a: keep keyboard focus inside the open layer (senses overlay first, then a modal).
  const trapSel = sceneLayer.isOpen() ? '#scene-layer' : shell && shell.isModalOpen() ? '#modal-root' : null;
  if (e.key === 'Tab' && trapSel) {
    const items = Array.from(
      document.querySelectorAll(`${trapSel} button, ${trapSel} a[href], ${trapSel} input, ${trapSel} select, ${trapSel} textarea`)
    ).filter((el) => !el.disabled && !el.hidden && el.getClientRects().length > 0);
    if (items.length) {
      e.preventDefault();
      const i = items.indexOf(document.activeElement);
      const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : i < 0 || i >= items.length - 1 ? 0 : i + 1;
      try {
        items[next].focus({ preventScroll: true });
      } catch {
        items[next].focus();
      }
    }
    return;
  }
  const target = e.target;
  const isTyping = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
  if (isTyping) return;
  // Leave browser/OS shortcuts (Ctrl+R, Cmd+1, Alt+Tab…) alone and ignore key auto-repeat.
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.repeat) return;

  // S39: Esc closes the RULE EDITOR (also while a field inside the editor has focus).
  if (
    e.key === 'Escape' &&
    booted &&
    state &&
    state.settings &&
    state.settings.ruleEditorOpen &&
    !titleVisible() &&
    !prologue.isOpen() &&
    !(shell && shell.isModalOpen()) &&
    !sceneLayer.isOpen()
  ) {
    e.preventDefault();
    actions.closeRuleEditor();
    return;
  }

  // Scope M: the Origin Will prologue owns the keyboard while open.
  // Esc = skip all; Space / Enter = complete the current line then advance (or finish).
  if (prologue.isOpen()) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      prologue.skipAll();
      return;
    }
    if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter' || e.code === 'Space') {
      const onBtn = target && target.closest && target.closest('#prologue button');
      if (onBtn) return; // let the focused prologue button activate itself
      e.preventDefault();
      prologue.advance();
    }
    return;
  }

  // S59a/S59b: the scene overlay owns the keyboard while open (Tab is handled above; Esc leaves;
  // in a routine scene Space / Enter goes to the next beat).
  if (sceneLayer.isOpen()) {
    if (e.key === 'Escape') {
      e.preventDefault();
      actions.closeSenses();
    } else if (sceneLayer.isRoutine() && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      sceneLayer.nextBeat();
    }
    return;
  }

  if (e.key === 'Escape') {
    // S54: a modal opened over the title gate (e.g. SETTINGS) closes first; Esc on the bare title resumes.
    if (shell && shell.isModalOpen()) {
      actions.closeModal();
      e.preventDefault();
      return;
    }
    if (titleVisible()) {
      actions.titleContinue();
      e.preventDefault();
    }
    return;
  }
  // The S13 title gate swallows gameplay shortcuts (Space / 1–6) while it is open.
  if (titleVisible()) return;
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
  if (e.key >= '1' && e.key <= '6' && !e.shiftKey) {
    const tab = TABS[Number(e.key) - 1];
    if (tab) {
      actions.setTab(tab.id);
      e.preventDefault();
    }
  }
});

function unlockAudio() {
  if (audio) audio.unlock();
}
// Browsers differ on which event counts as a user gesture (iOS Safari needs touchend/click, older
// WebViews need mousedown). Listen to every one so audio unlocks on phones as well as desktop.
for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown']) {
  document.addEventListener(ev, unlockAudio, { capture: true, passive: ev !== 'keydown' });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveNow();
  else if (audio && audio.ctx && audio.ctx.state !== 'running') audio.unlock();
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

  // Standard gamepad → confirm / back / pause / tabs / d-pad focus (no-op without a pad).
  try {
    if (typeof navigator.getGamepads === 'function') {
      const acts = gamepadNav.poll(navigator.getGamepads(), now);
      for (const act of acts) handleGamepadAction(act);
    }
  } catch {
    /* Gamepad API unavailable (permissions / insecure context) */
  }

  syncRitual(); // S59b: morning / evening invite card (invitation only, never auto-opens)
  syncDaylight(); // S69: html[data-day-part|season|lights] — diegetic daylight, read-only

  // Any open modal (confirm dialogs included) or the S13 title gate pauses the
  // simulation so timers/countdowns cannot run out.
  // S13b: the basic tutorial freezes game time while it is open (player reads / acts).
  const modalPaused = !!(shell && shell.isModalOpen()) || titleVisible() || tutorialActive(state) || prologue.isOpen() || sceneLayer.isOpen();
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

  // S22: flush the DECISION MATRIX popup — auto-open a new pending situation, re-arm when the
  // situation clears (or advances to a new step, which gets a new key).
  if (state) {
    const decNow = pendingDecision(state);
    if (!decNow) dismissedDecisionKey = null;
    else if (decNow.key !== dismissedDecisionKey && canAutoOpenDecision()) openDecisionNow();
  }

  // S26: flush the KNOCK popup — a knock the player sent back with "decide later" pops up again
  // as soon as no other layer is up (every arrival of a person must surface immediately).
  if (state) {
    const kNow = activeKnockKey();
    if (!kNow) dismissedKnockKey = null;
    else if (kNow !== dismissedKnockKey && canAutoOpenKnock()) openKnockNow();
  }

  // S26: flush a deferred CAM-01 INTRUDER ALERT popup (waits for another layer to clear).
  if (pendingIntruderKey && state) {
    const cur = cameraLive(state) ? camEventAt(state.meta.worldSeed, state.clockMin) : null;
    if (!cur || cur.kind !== 'intruder' || cur.key !== pendingIntruderKey) pendingIntruderKey = null;
    else openIntruderNow();
  }

  // S17e: flush a deferred AI report auto-open (waits for crisis / hidden tab / another modal to clear).
  if (pendingAiReport) {
    const pKey = aiReportKey(state);
    if (!state.settings.aiReportAuto || !pKey || pKey !== pendingAiReport) pendingAiReport = null;
    else if (canAutoOpenAiReport()) openAiReportNow();
  }

  if (dirty) {
    dirty = false;
    refresh();
  }

  // S72: leave the scene space as soon as the routine overlay closes (Esc / Close / gamepad B).
  if (audio && sceneSpaceId && !sceneLayer.isOpen()) {
    audio.setSceneSpace(null);
    sceneSpaceId = null;
  }

  // S15b audio hooks: mood-aware mix (piano/rain/hum/SFX tilt), dawn cues, auto-thunder, countdown.
  if (audio) {
    const mix = currentMix();
    if (mix.key !== lastMixKey) {
      lastMixKey = mix.key;
      audio.setMix(mix);
      // S72: a live switch into inverter blackout plays the power-down cue once (never on the first mix).
      const boNow = !!mix.blackout;
      if (lastBlackoutFlag === null) lastBlackoutFlag = boNow;
      else if (boNow && !lastBlackoutFlag) audio.powerDown();
      lastBlackoutFlag = boNow;
      // Entering an auto-thunder window (storm / heavy rain): first rumble soon, then a random cadence.
      if (mix.thunder.auto) {
        if (!thunderAutoOn) {
          thunderAutoOn = true;
          const f = mix.thunder.firstMs;
          nextThunderAt = now + f[0] + Math.random() * Math.max(0, f[1] - f[0]);
        }
      } else {
        thunderAutoOn = false;
        nextThunderAt = 0;
      }
      // S15f: gust swells follow the wind bed (cloudy breeze / heavy rain / storm).
      if (mix.gust && mix.gust.auto) {
        if (!gustAutoOn) {
          gustAutoOn = true;
          const gf = mix.gust.firstMs;
          nextGustAt = now + gf[0] + Math.random() * Math.max(0, gf[1] - gf[0]);
        }
      } else {
        gustAutoOn = false;
        nextGustAt = 0;
      }
      document.documentElement.dataset.mood = mix.period;
      document.documentElement.dataset.moodPiano = mix.piano;
    }
    // S24: rain / wind beds glide with the spell arc every frame (no-op when the mix key changed,
    // because setMix just applied the same values).
    if (typeof audio.setBedLevels === 'function') audio.setBedLevels(mix.rainGain, mix.windGain, mix.rainTone ?? 1);
    if (state.status === 'playing' && !modalPaused) {
      // S15f: once sound is actually running in-game, say so once and point at the sound tests.
      // If the browser still keeps the AudioContext suspended after a gesture, warn instead of
      // claiming sound is on (blocked autoplay, muted tab or device silent mode).
      if (!audioHintShown && audio.unlocked && !audio.muted && !titleVisible()) {
        if (audio.ctx && audio.ctx.state === 'running') {
          audioHintShown = true;
          saveFlag(AUDIO_HINT_KEY, true);
          audioBlockedSince = 0;
          if (shell) shell.toast(t('toast.audio_on'), 'info', 5600);
        } else if (!audioBlockedHintShown) {
          if (!audioBlockedSince) audioBlockedSince = performance.now();
          else if (performance.now() - audioBlockedSince > 1800) {
            audioBlockedHintShown = true;
            if (shell) shell.toast(t('toast.audio_blocked'), 'warn', 6200);
          }
        }
      }
      const cue = dawnCue(state.clockMin);
      if (cue && cue.key !== lastDawnKey) {
        lastDawnKey = cue.key;
        audio.play(cue.name);
      }
      // S15c: an intruder seen on CAM-01 (relay on, no blackout) sounds the intrusion siren once.
      const camEv = cameraLive(state) ? camEventAt(state.meta.worldSeed, state.clockMin) : null;
      if (camEv && camEv.kind === 'intruder' && camEv.key !== lastCamKey) {
        lastCamKey = camEv.key;
        // S72: the siren sits where the intruder is on the CAM-01 picture (camEventPan).
        audio.play('intrusionSiren', { pan: camEventPan(camEv.kind, camEv.progress) });
        if (shell) shell.toast(t('war.cam.intruder.toast'), 'warn', 4200);
        // S26: pop the CAM-01 alert right away; while another layer is up, defer it to the loop flush.
        if (!openIntruderNow()) pendingIntruderKey = camEv.key;
      }
      if (mix.thunder.auto && now >= nextThunderAt) {
        const name = pickThunder(mix);
        if (name) audio.play(name);
        const g = mix.thunder.gapMs;
        nextThunderAt = now + g[0] + Math.random() * Math.max(0, g[1] - g[0]);
      }
      if (mix.gust && mix.gust.auto && now >= nextGustAt) {
        audio.play('windGust');
        const gg = mix.gust.gapMs;
        nextGustAt = now + gg[0] + Math.random() * Math.max(0, gg[1] - gg[0]);
      }
    }
    // Audio continuity: while an incident is really active (crisis / freezer over critical / CAM
    // intruder) keep its alarm sounding on the incident's cadence; silence once the state clears.
    const alarmCamEv = cameraLive(state) ? camEventAt(state.meta.worldSeed, state.clockMin) : null;
    const alarmCamKey = alarmCamEv && alarmCamEv.kind === 'intruder' ? alarmCamEv.key : null;
    const alarm = state.status === 'playing' && state.settings.speed > 0 && !state.settings.reduceMotion
      ? incidentAlarm(state, { camIntruderKey: alarmCamKey })
      : null;
    if (alarm) {
      if (alarm.key !== activeAlarmKey) {
        activeAlarmKey = alarm.key;
        // The start alert already played the first cue; the next repeat follows after one cadence.
        nextAlarmAt = now + alarm.repeatMs;
      } else if (now >= nextAlarmAt) {
        // S72: a repeated CAM intruder alarm keeps the intruder's live stereo pan.
        const alarmPan = alarm.cue === 'intrusionSiren' && alarmCamEv && alarmCamEv.kind === 'intruder' ? camEventPan(alarmCamEv.kind, alarmCamEv.progress) : 0;
        audio.play(alarm.cue, alarmPan ? { pan: alarmPan } : undefined);
        nextAlarmAt = now + alarm.repeatMs;
      }
    } else {
      activeAlarmKey = '';
      nextAlarmAt = 0;
    }
    const act = state.crisis && state.crisis.active;
    if (act) {
      const rem = Math.max(0, Math.ceil(act.deadlineClock - state.clockMin));
      const cKey = `${act.id}:${rem}`;
      if (cKey !== lastCountdownKey) {
        lastCountdownKey = cKey;
        if (state.status === 'playing' && state.settings.speed > 0 && rem <= 5 && rem >= 1) audio.play('countdown');
      }
    }
    // S16b: water leak — the drip keeps tapping while the leak is open (slower after the valve is closed).
    const hEv = state.home && state.home.event;
    if (hEv && hEv.kind === 'leak' && state.status === 'playing' && state.settings.speed > 0 && now >= nextDripAt) {
      audio.play('drip');
      const base = hEv.valveClosed ? 2400 : 1250;
      nextDripAt = now + base + Math.random() * 600;
    }
  }

  const mod = modules[activeTab];
  if (mod && mod.frame) mod.frame(state, now);
  if (tutorialActive(state)) positionTutorial(state, activeTab);

  if (now - lastAutosave > 10000) {
    lastAutosave = now;
    saveNow();
  }
}

// ── service worker (offline-first PWA; skipped on file:// for desktop wrappers) ──
function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return;
  try {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('[sovereign-origin] service worker registration failed', err);
    });
  } catch {
    /* registration blocked */
  }
}

// ── boot ───────────────────────────────────────────────────────────────────────
async function boot() {
  const bootEl = document.getElementById('boot');
  // Apply the saved language before anything else so even the boot screen is localized.
  try {
    // S54: device prefs (localStorage) decide the boot language first; older installs fall back to the save.
    const earlyPrefs = readPrefs();
    const early = loadRaw();
    const earlyLang =
      earlyPrefs && (earlyPrefs.lang === 'en' || earlyPrefs.lang === 'th')
        ? earlyPrefs.lang
        : early && early.settings && early.settings.lang === 'en'
          ? 'en'
          : 'th';
    setLang(earlyLang);
    document.documentElement.lang = earlyLang;
    document.documentElement.dataset.lang = earlyLang;
  } catch {
    /* ignore corrupted storage before hydration */
  }
  const bootSubEarly = document.getElementById('boot-sub');
  if (bootSubEarly) bootSubEarly.textContent = t('boot.loading');
  try {
    seed = await loadSeed();
    realMsPerMin = seed.constants?.sim?.realMsPerGameMinAt1x || 280;
    const raw = loadRaw();
    let freshRun = false;
    state = hydrateState(raw, seed);
    if (!state) {
      state = createInitialState(seed, {
        seedInt: randomSeedInt(),
        incidentZero: INCIDENT_ZERO_ON,
        tutorialMode: TUTORIAL_PARAM === '1' ? 'basic' : 'off',
      });
      freshRun = true;
    }
    // S54: device prefs (localStorage) win over the save's device fields. First boot with a save
    // seeds them from that save; a fresh install starts from DEFAULT_PREFS (SAVE_VERSION stays 1).
    const storedPrefs = readPrefs();
    if (storedPrefs) prefs = clampPrefs(storedPrefs);
    else {
      prefs = prefsFromSettings(state.settings);
      savePrefs(prefs);
    }
    applyPrefsToState(state, prefs);
    setLang(state.settings.lang || 'th');
    audio = new AudioEngine();
    audio.setVolume(Number.isFinite(state.settings.volume) ? state.settings.volume : 0.7);
    audio.setSfxVolume(Number.isFinite(state.settings.sfxVolume) ? state.settings.sfxVolume : 1);
    audio.setMusicVolume(Number.isFinite(state.settings.musicVolume) ? state.settings.musicVolume : 1);
    audio.setAmbienceVolume(Number.isFinite(state.settings.ambienceVolume) ? state.settings.ambienceVolume : 1);
    audio.setMuted(!!state.settings.muted);
    applyReduceMotion();
    applyDensity();
    lastSpeed = state.settings.speed > 0 ? state.settings.speed : 1;
    if (state.status === 'victory' && state.endless) state.status = 'playing';

    // Global achievement store (survives New Game) + optional wrapper bridge. Retro-grant
    // anything an older save already qualifies for without spamming boot toasts.
    achievementStore = loadAchievements();
    audioHintShown = loadFlag(AUDIO_HINT_KEY);
    lastPlatformStatSig = '';
    platformReady({ saveVersion: state.meta.saveVersion, lang: state.settings.lang, runSeed: state.meta.worldSeed });
    checkAchievements({ silent: true });
    syncPlatformStats(true);

    buildUI();
    // S15b: read-only debug handle for QA (audio cue history, current mix profile, event → audio bridge).
    window.OUTPOST_DEBUG = Object.freeze({
      audio: () => audio,
      state: () => state, // S60: read-only QA access to the live state (goal done checks)
      mix: () => (state ? currentMix() : null),
      events: (list) => {
        if (Array.isArray(list)) processEvents(list);
      },
      visionLayout: () =>
        modules.warroom && typeof modules.warroom.visionLayout === 'function' ? modules.warroom.visionLayout() : null,
    });
    booted = true;
    resetSessionBase();
    updateAll();
    if (state.status !== 'playing') showEndModal();
    // S13 cinematic boot: reveal the system-check log for ~1.7 s (click / any key skips,
    // reduce motion resolves instantly). The real boot work above is already done.
    await playBootIntro({
      bootEl,
      steps: bootIntroSteps(),
      reduceMotion: !!(state.settings && state.settings.reduceMotion),
      audio,
    });
    if (bootEl) bootEl.classList.add('hidden');
    // S13 title gate: fresh runs (no save, no ?incident=0) open on the title screen;
    // ?title=1 forces it, ?title=0 skips it. The loop pauses while the gate is open.
    bootFreshRun = !!freshRun;
    const wantTitle =
      TITLE_PARAM === '1' ||
      (TITLE_PARAM !== '0' && freshRun && INCIDENT_ZERO_ON && state.status === 'playing' && !modalKind);
    runStarted = !(wantTitle && freshRun);
    if (wantTitle) {
      showTitle({ freshRun });
      syncTitle(state, sessionBase); // S60: baseline captured at boot (fresh gate hides the card)
    } else {
      // Scope M: fresh non-title boots show the prologue first (Incident Zero toast waits).
      enterRunIntro(freshRun);
    }
    lastAutosave = performance.now();
    requestAnimationFrame(loop);
    registerServiceWorker();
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
