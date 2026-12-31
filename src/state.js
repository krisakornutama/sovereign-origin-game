// src/state.js — Single Source of Truth: initial state factory, save versioning, hydration.
// Field names for seeded entities follow sovereign-origin Prisma models; `game*`/SIM fields
// are documented in QUEUE.md (Decision Log) and simulation.js.

import { defaultAiState, MAX_AI_QUEUE, getAiJob } from './ai.js';
import { defaultCrisisState, MAX_CRISIS_QUEUE, MAX_CRISIS_LOG, getCrisisEvent, IMPLEMENTED_EVENTS } from './events.js';
import { normalizeRules } from './rules.js';
import { defaultCyberState, hydrateCyber } from './cyber.js';
import { defaultIncidentState, hydrateIncident, armIncidentZero } from './incidentZero.js';
import { buildInitialHistory, computeFocus, getAiTier } from './simulation.js';
import { ensureWeather, getForecast, weatherAt } from './weather.js';
import { dayOf, levelForXp, mix32, round } from './util.js';
import { DEFAULT_DIFFICULTY, dailyBurnFor, difficultyMods, normalizeDifficulty, startingFoodKcal } from './difficulty.js';
import { defaultTutorial, hydrateTutorial, startTutorial } from './tutorial.js';
import { defaultDirectivesState, hydrateDirectives } from './directives.js';
import { defaultMilestonesState, hydrateMilestones } from './milestones.js';
import { defaultHomeState, hydrateHome } from './homeEvents.js';
import { defaultVisitorState, hydrateVisitors } from './visitors.js';
import { defaultOutpostState, hydrateOutpost } from './outpostEvents.js';
import { defaultOriginState, hydrateOrigin } from './originStory.js';
import { defaultLifeState, hydrateLife } from './scenes/effects.js';
import { defaultStoryState, hydrateStory } from './storyState.js';

export const SAVE_KEY = 'sovereign-origin-os.save.v1';
export const SAVE_VERSION = 1;
export const DEFAULT_SEED_INT = 0x50c0a1;

/** Default player settings; hydrated saves are repaired against these. */
export const DEFAULT_SETTINGS = Object.freeze({
  lang: 'th',
  muted: false,
  speed: 1,
  ruleEditorOpen: false,
  presetsOpen: false,
  aiReportAuto: true,
  volume: 0.7,
  // S27/S52: SYSTEM SETTINGS audio mixer — effect sounds / background music / outdoor ambience (0..1).
  // S27 saves only had the combined bgmVolume; hydrateState seeds both new faders from it.
  sfxVolume: 1,
  musicVolume: 1,
  ambienceVolume: 1,
  reduceMotion: false,
  autoLights: false,
  warView: 'ops',
});

/**
 * Create a brand-new game state from the seed snapshot.
 * @param {object} seed parsed data/seed/sovereign-origin.seed.json
 * @param {{ seedInt?: number, clockMin?: number, now?: number }} [opts]
 */
export function createInitialState(seed, opts = {}) {
  const C = seed.constants;
  const seedInt = (opts.seedInt ?? DEFAULT_SEED_INT) >>> 0;
  const clockMin = opts.clockMin ?? 360; // Day 1 06:00
  const startEpoch = opts.now ?? null;

  // ── relays (Prisma Relay shape + game watts) ──
  const relays = {};
  for (const r of seed.relays) {
    relays[r.relayKey] = {
      key: r.relayKey,
      id: r.id,
      node_id: r.node_id,
      label: r.label,
      on: r.state === 1,
      nominalWatts: r.gameWatts,
      watts: r.gameWatts,
      drawW: 0,
      effectiveOn: false,
    };
  }

  // ── farm plots (FarmPlot + FarmSoilReading) ──
  const soilByPlot = {};
  for (const s of seed.farmSoilReadings || []) soilByPlot[s.plot_id] = s;
  const plots = seed.farmPlots.map((p, i) => {
    const s = soilByPlot[p.id] || {};
    const growth = p.gameStartGrowthPct ?? 0;
    return {
      id: p.id,
      name: p.name,
      nameEn: p.gameNameEn || p.name,
      location: p.location,
      crop: p.crop,
      cropEn: p.gameCropEn || p.crop,
      areaSqm: p.area_sqm,
      category: p.category,
      status: p.status || 'growing',
      growDays: p.gameGrowDays || 20,
      yieldKcal: p.gameYieldKcal || 5000,
      thirst: p.gameThirst || 1,
      growth,
      moisture: s.moisture_pct ?? 55,
      n: s.n ?? 50,
      p: s.p ?? 45,
      k: s.k ?? 50,
      ph: s.ph ?? 6.3,
      ec: s.ec ?? 1.4,
      health: 86 + ((i * 3) % 9),
      dead: false,
      plantedClock: clockMin - Math.round((p.gameGrowDays || 20) * 1440 * (growth / 100)),
      harvestedClock: null,
      lastYieldKcal: null,
    };
  });

  // ── livestock (LivestockGroup) ──
  const lg = seed.livestockGroups[0];
  const livestock = {
    id: lg.id,
    code: lg.code,
    name: lg.name,
    nameEn: lg.gameNameEn || lg.name,
    species: lg.species,
    quantity: lg.quantity,
    houseCode: lg.houseCode,
    status: lg.status,
    feedKg: lg.gameFeedKg,
    feedMaxKg: lg.gameFeedMaxKg,
    feedPerDayKg: lg.gameFeedPerDayKg,
    eggsPerDay: lg.gameEggsPerDay,
    kcalPerEgg: lg.gameKcalPerEgg,
    stress: lg.gameStress,
    eggsToday: 0,
    tempC: 28,
  };

  // ── compost (CompostBatch) ──
  const cb = seed.compostBatch;
  const compost = {
    wasteKg: cb.gameWasteKg ?? 7,
    batch: cb
      ? {
          id: cb.id,
          method: cb.method,
          status: cb.status,
          inputKg: cb.inputKg,
          outputKg: cb.outputKg,
          progressDays: cb.gameProgressDays ?? 0,
          totalDays: cb.gameTotalDays ?? 18,
          startedDay: 1,
          npkEstimate: cb.npkEstimate,
        }
      : null,
  };

  const tier = getAiTier(seed, '8B');

  const state = {
    meta: {
      saveVersion: SAVE_VERSION,
      seedRef: seed.meta?.sourceRef || 'unknown',
      worldSeed: seedInt,
      createdAt: startEpoch,
      savedAt: null,
    },
    settings: { ...DEFAULT_SETTINGS },
    rng: mix32(seedInt, 0x1234),
    clockMin,
    status: 'playing',
    defeatReason: null,
    endless: false,
    day90Seen: false, // S28: Day-90 "not secured yet" modal already shown for this run
    difficulty: DEFAULT_DIFFICULTY,

    weather: {
      weatherSeed: mix32(seedInt, 0x77),
      days: [],
      current: 'SUNNY',
      main: 'SUNNY',
      tempC: 27,
      lastBlockKey: null,
    },
    forecast: [],

    energy: {
      battery: {
        capacityKWh: C.energyCapacityKwh,
        soc: 58,
        soh: 100,
        tempC: 28.5,
        voltage: 48,
        currentA: 0,
      },
      inverter: {
        ratingKw: C.inverterRatingKw,
        online: true,
        blackout: false,
        manualOverride: false,
        loadW: 0,
        surplusW: 0,
        diversionW: 0,
      },
      solarW: 0,
      mpptW: 0,
      netW: 0,
      curtailedW: 0,
      pvVoltage: 0,
      pvCurrent: 0,
      relays,
      relayGuard: { lastToggleClock: {}, lockedUntil: {}, attempts: {} },
      history: [],
    },

    freezer: {
      tempC: 4.0,
      cooling: false,
      ambientC: 27,
      targetC: C.freezer.targetC,
      spoilC: C.freezer.spoilC,
      criticalC: C.freezer.criticalC,
    },

    farm: {
      plots,
      livestock,
      compost,
      water: { tankL: 620, capacityL: 1000 },
    },

    food: {
      kcalDry: 66000,
      kcalFresh: 26400,
      dailyBurnKcal: C.dailyBurnKcal,
      spoilageRate: 0,
      spoiledTotalKcal: 0,
      shortfallToday: 0,
    },

    operator: {
      hp: 84,
      maxHp: 100,
      stress: 22,
      focus: 76,
      stamina: 84,
      sleepDebtH: 0.2,
      xp: 180,
      level: levelForXp(180),
      studyCooldownUntil: 0,
      skills: {
        solar: { lv: 3, pct: 72 },
        soil: { lv: 2, pct: 48 },
        cold: { lv: 2, pct: 55 },
        crisis: { lv: 1, pct: 20 },
      },
    },

    ai: defaultAiState(tier),

    ops: {
      containers: {
        API: { status: 'OK' },
        DB: { status: 'OK' },
        EMQX: { status: 'OK' },
        VISION: { status: 'IDLE' },
      },
      uptimePct: 99.8,
      baseTicks: 1300,
      downtimeMin: 2.5,
      lastBackup: { day: 0, clock: null, status: 'NONE' },
      restoreDrill: { lastDrillDay: null, verified: false, lastDrillClock: null },
      watchdogChecks: 0,
      lastWatchdogClock: null,
      sysHealthPct: 98,
      autoRecovery: 'ACTIVE',
      memMiB: 372,
    },

    rules: normalizeRules(seed.automationRules),
    alerts: [],
    activityLog: [],
    alertState: {},

    counters: {
      zeroFoodMin: 0,
      stress100Min: 0,
      batteryZeroMin: 0,
      freezerOver12Min: 0,
      blackoutMin: 0,
    },

    stats: {
      ticks: 0,
      alertsSent: 0,
      relayToggles: 0,
      ruleFires: 0,
      blackouts: 0,
      harvests: 0,
      harvestedKcal: 0,
      spoiledKcal: 0,
      eggsProduced: 0,
      eggsYesterday: 0,
      cropsLost: 0,
      compostApplied: 0,
      drills: 0,
      daysCompleted: 0,
      readyPlots: 0,
      crises: 0,
      crisesHandled: 0,
      aiJobs: 0,
      victories: 0,
      cyberBlocked: 0,
      cyberBreaches: 0,
      cyberLossKcal: 0,
      incidentZeroWins: 0,
      incidentZeroLost: 0,
      incidentZeroSkipped: 0,
    },

    crisis: defaultCrisisState(),
    cyber: defaultCyberState(),
    incident: defaultIncidentState(),
    tutorial: defaultTutorial(),
    // S15d: base directives (opt-in contracts) — empty & idle until the player accepts one.
    directives: defaultDirectivesState(),
    // S42: mid-game milestones (Day 20 / 40 / 60) — nothing evaluated at boot.
    milestones: defaultMilestonesState(),
    // S16b: home events (knock at the door / water leak) — idle, 2 spare parts, no log.
    home: defaultHomeState(),
    // S16c: visitors with intent (traits, hidden intent, clue clips, trust / heat) — idle at boot.
    visitors: defaultVisitorState(),
    // S20: outpost side events (gate dog, parcel, tarp, inverter fan, radio call) — idle at boot.
    outpost: defaultOutpostState(),
    // Scope M: The Origin Will — prologue seen flag + predecessor archive beats read so far.
    origin: defaultOriginState(),
    // S59 Phase 3: daily stress-relief ledger for OUTPOST LIFE scenes (once per scene per game day).
    life: defaultLifeState(),
    // P0: hybrid event/story primitives — flags, evidenceLog, gateStyle (idle at boot; optional field).
    story: defaultStoryState(),
  };

  // Sprint S13b: difficulty tier (normal = identity defaults) + player-chosen tutorial.
  state.difficulty = normalizeDifficulty(opts.difficulty);
  const dm = difficultyMods(state.difficulty);
  const startFood = startingFoodKcal(state.difficulty);
  state.food.kcalDry = startFood.kcalDry;
  state.food.kcalFresh = startFood.kcalFresh;
  state.food.dailyBurnKcal = dailyBurnFor(state.difficulty, C.dailyBurnKcal);
  state.energy.battery.soc = dm.startSoc;
  if (opts.tutorialMode !== undefined) startTutorial(state, opts.tutorialMode);

  // Weather schedule + first forecast, without emitting alerts
  ensureWeather(state, seed);
  const w = weatherAt(state, clockMin);
  state.weather.current = w.weather;
  state.weather.main = w.main;
  state.weather.tempC = w.tempC;
  state.weather.lastBlockKey = `${dayOf(clockMin)}:${w.block}`;
  state.forecast = getForecast(state);
  state.operator.focus = computeFocus(state);

  // Day-1 24H chart history (cosmetic pre-roll ending at the current SOC)
  buildInitialHistory(state, seed);

  // Sprint S6: the opening demo arms only when the caller asks for it (the UI new-game flow),
  // so headless sims, balance tests and plain createInitialState(seed) keep the S4/S5 defaults.
  if (opts.incidentZero === true) armIncidentZero(state, seed, null);

  return state;
}

/** Validate + return a saved state, or null when it is missing/incompatible. */
export function hydrateState(raw, seed) {
  if (!raw || typeof raw !== 'object') return null;
  if (!raw.meta || raw.meta.saveVersion !== SAVE_VERSION) return null;
  if (typeof raw.clockMin !== 'number' || !raw.energy || !raw.farm || !raw.operator || !Array.isArray(raw.rules)) return null;
  // defensive fills for forward-compatible optional fields
  if (!Array.isArray(raw.alerts)) raw.alerts = [];
  if (!raw.alertState) raw.alertState = {};
  // Phase 3 AI node fields: queue cap, active job, results
  if (!raw.ai) raw.ai = {};
  if (typeof raw.ai.reportSeen !== 'string') raw.ai.reportSeen = null; // S17e: old saves have no reportSeen
  if (!Array.isArray(raw.ai.queue)) raw.ai.queue = [];
  raw.ai.queue = raw.ai.queue.filter((q) => q && getAiJob(q.jobId)).slice(0, MAX_AI_QUEUE);
  if (raw.ai.active && !getAiJob(raw.ai.active.jobId)) raw.ai.active = null;
  if (raw.ai.active && (!Number.isFinite(raw.ai.active.remainingMin) || !Number.isFinite(raw.ai.active.totalMin) || raw.ai.active.totalMin <= 0)) raw.ai.active = null;
  if (!raw.ai.results || typeof raw.ai.results !== 'object') {
    raw.ai.results = { forecast: null, diagnosis: [], suggestions: [], audit: null, powerPlan: null, ration: null, pestScan: null, gateDigest: null };
  }
  if (!Array.isArray(raw.ai.results.diagnosis)) raw.ai.results.diagnosis = [];
  if (!Array.isArray(raw.ai.results.suggestions)) raw.ai.results.suggestions = [];
  if (!raw.ai.results.forecast) raw.ai.results.forecast = null;
  if (!raw.ai.results.audit) raw.ai.results.audit = null;
  // S17f: advisory job results (old saves have none → null)
  if (raw.ai.results.powerPlan === undefined) raw.ai.results.powerPlan = null;
  if (raw.ai.results.ration === undefined) raw.ai.results.ration = null;
  if (raw.ai.results.pestScan === undefined) raw.ai.results.pestScan = null;
  if (raw.ai.results.gateDigest === undefined) raw.ai.results.gateDigest = null;
  if (!raw.stats) raw.stats = {};
  if (!Number.isFinite(raw.stats.crisesHandled)) raw.stats.crisesHandled = 0;
  if (!Array.isArray(raw.activityLog)) raw.activityLog = [];
  if (!Number.isFinite(raw.operator.studyCooldownUntil)) raw.operator.studyCooldownUntil = 0;
  if (!Number.isFinite(raw.energy.curtailedW)) raw.energy.curtailedW = 0;
  // Battery temperature is part of the Phase 2 thermal-crisis checks; fill it for old saves.
  if (!raw.energy.battery) raw.energy.battery = {};
  if (!Number.isFinite(raw.energy.battery.tempC)) raw.energy.battery.tempC = 28.5;
  if (!Number.isFinite(raw.energy.battery.soc)) raw.energy.battery.soc = 58;
  if (!Number.isFinite(raw.energy.battery.soh)) raw.energy.battery.soh = 100;
  if (!raw.energy.inverter) raw.energy.inverter = {};
  if (!raw.stats) raw.stats = {};
  // Sprint S13b: difficulty + tutorial (legacy saves → normal / finished tutorial).
  raw.difficulty = normalizeDifficulty(raw.difficulty);
  raw.tutorial = hydrateTutorial(raw.tutorial);
  // S28: legacy saves (including runs already past Day 90) get day90Seen = false so the Day-90
  // result modal appears once on the next tick instead of the run continuing in silence.
  if (typeof raw.day90Seen !== 'boolean') raw.day90Seen = false;
  // Phase 2 crisis state: fill / validate every new field for saves created before P2.
  if (!raw.crisis || typeof raw.crisis !== 'object') raw.crisis = defaultCrisisState();
  const cr = raw.crisis;
  if (cr.active && (!cr.active.id || !IMPLEMENTED_EVENTS.has(cr.active.id) || !getCrisisEvent(cr.active.id))) cr.active = null;
  if (cr.active && !Number.isFinite(cr.active.deadlineClock)) cr.active = null;
  if (!Array.isArray(cr.queue)) cr.queue = [];
  cr.queue = cr.queue.filter((q) => q && IMPLEMENTED_EVENTS.has(q.id)).slice(0, MAX_CRISIS_QUEUE);
  if (!cr.cooldowns || typeof cr.cooldowns !== 'object') cr.cooldowns = {};
  if (!Array.isArray(cr.log)) cr.log = [];
  if (cr.log.length > MAX_CRISIS_LOG) cr.log.length = MAX_CRISIS_LOG;
  if (!cr.effects || typeof cr.effects !== 'object') cr.effects = defaultCrisisState().effects;
  const fxDef = defaultCrisisState().effects;
  if (!Array.isArray(cr.effects.relayRestore)) cr.effects.relayRestore = [];
  if (!Array.isArray(cr.effects.containerRestore)) cr.effects.containerRestore = [];
  if (!Number.isFinite(cr.effects.chargeThrottleUntil)) cr.effects.chargeThrottleUntil = fxDef.chargeThrottleUntil;
  if (!Number.isFinite(cr.effects.coolBoostUntil)) cr.effects.coolBoostUntil = fxDef.coolBoostUntil;
  if (!Number.isFinite(cr.effects.sensorDriftUntil)) cr.effects.sensorDriftUntil = fxDef.sensorDriftUntil;
  if (cr.effects.diet && (!Number.isFinite(cr.effects.diet.untilClock) || !Number.isFinite(cr.effects.diet.kcal))) cr.effects.diet = null;
  if (cr.effects.diet === undefined) cr.effects.diet = null;
  // Keep old saves' LEVEL consistent with XP (e.g. XP 880 was stuck at LV 1).
  raw.operator.level = levelForXp(raw.operator.xp);
  if (!raw.settings || typeof raw.settings !== 'object') raw.settings = { ...DEFAULT_SETTINGS };
  if (![0, 1, 2, 4].includes(raw.settings.speed)) raw.settings.speed = 1;
  if (!['th', 'en'].includes(raw.settings.lang)) raw.settings.lang = 'th';
  if (typeof raw.settings.ruleEditorOpen !== 'boolean') raw.settings.ruleEditorOpen = false;
  if (typeof raw.settings.presetsOpen !== 'boolean') raw.settings.presetsOpen = false;
  if (typeof raw.settings.aiReportAuto !== 'boolean') raw.settings.aiReportAuto = true;
  if (!Number.isFinite(raw.settings.volume)) raw.settings.volume = DEFAULT_SETTINGS.volume;
  raw.settings.volume = Math.min(1, Math.max(0, raw.settings.volume));
  // S27/S52: older saves get full SFX / music / ambience volumes; invalid values are clamped to 0..1.
  // S27 saves only had the combined bgmVolume — it seeds BOTH new faders so a saved 30% background
  // level keeps its perceived loudness instead of snapping back to 100% (no SAVE_VERSION bump).
  if (!Number.isFinite(raw.settings.sfxVolume)) raw.settings.sfxVolume = DEFAULT_SETTINGS.sfxVolume;
  raw.settings.sfxVolume = Math.min(1, Math.max(0, raw.settings.sfxVolume));
  const legacyBgm = Number.isFinite(raw.settings.bgmVolume) ? Math.min(1, Math.max(0, raw.settings.bgmVolume)) : null;
  if (!Number.isFinite(raw.settings.musicVolume)) raw.settings.musicVolume = legacyBgm ?? DEFAULT_SETTINGS.musicVolume;
  if (!Number.isFinite(raw.settings.ambienceVolume)) raw.settings.ambienceVolume = legacyBgm ?? DEFAULT_SETTINGS.ambienceVolume;
  raw.settings.musicVolume = Math.min(1, Math.max(0, raw.settings.musicVolume));
  raw.settings.ambienceVolume = Math.min(1, Math.max(0, raw.settings.ambienceVolume));
  delete raw.settings.bgmVolume; // S52: replaced by musicVolume + ambienceVolume
  if (typeof raw.settings.reduceMotion !== 'boolean') raw.settings.reduceMotion = false;
  if (typeof raw.settings.autoLights !== 'boolean') raw.settings.autoLights = false;
  if (raw.settings.warView !== 'cyber' && raw.settings.warView !== 'ops') raw.settings.warView = 'ops';
  // S4 cyber-defense bench: rebuilt field-by-field so older saves hydrate with all defenses on.
  raw.cyber = hydrateCyber(raw.cyber);
  // S6 Incident Zero: older saves get an idle block; active deadlines are repaired.
  raw.incident = hydrateIncident(raw.incident);
  // S15d: base directives (legacy saves get the idle schedule starting Day 10).
  raw.directives = hydrateDirectives(raw.directives);
  // S42: mid-game milestones — legacy saves skip milestones whose day already passed quietly.
  raw.milestones = hydrateMilestones(raw.milestones, {
    legacy: !(raw.milestones && typeof raw.milestones === 'object'),
    clockMin: raw.clockMin,
  });
  // S16b: home events (legacy saves get idle home state with 2 spare parts).
  raw.home = hydrateHome(raw.home);
  // S16c: visitors (legacy saves get an idle visitor state with empty trust maps).
  raw.visitors = hydrateVisitors(raw.visitors);
  // S20: outpost side events (legacy saves get an idle outpost state).
  raw.outpost = hydrateOutpost(raw.outpost);
  // Scope M: The Origin Will — legacy saves (no origin field) never auto-show the prologue
  // and every archive beat whose time already passed is marked read, so an old save never
  // bursts six logs at once. Fresh saves keep prologueSeen = false.
  raw.origin = hydrateOrigin(raw.origin, {
    legacy: !(raw.origin && typeof raw.origin === 'object'),
    clockMin: raw.clockMin,
    crises: raw.stats && raw.stats.crises,
  });
  // S59 Phase 3: life-scene relief ledger (old saves → empty ledger; SAVE_VERSION stays 1).
  raw.life = hydrateLife(raw.life);
  // P0: hybrid event/story primitives — old saves get idle flags / evidenceLog / gateStyle.
  raw.story = hydrateStory(raw.story);
  return raw;
}

/** Short human-readable summary used in the end-of-game modal. */
export function summarizeRun(state) {
  const runway = (state.food.kcalDry + state.food.kcalFresh * (1 - state.food.spoilageRate)) / state.food.dailyBurnKcal;
  return {
    day: dayOf(state.clockMin),
    runwayDays: round(runway, 1),
    harvests: state.stats.harvests || 0,
    ruleFires: state.stats.ruleFires || 0,
    alertsSent: state.stats.alertsSent || 0,
    spoilagePct: Math.round((state.stats.spoiledKcal / Math.max(1, state.stats.spoiledKcal + state.food.kcalFresh + state.food.kcalDry)) * 100),
  };
}
