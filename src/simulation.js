// src/simulation.js — game physics: 1 tick = 1 game minute. Pure logic (no DOM), Node-testable.
//
// SIM LAYER: every formula in this file is the game's simulation layer. Field names that
// mirror sovereign-origin tables (Relay, EnergyReading, FarmPlot, FarmSoilReading, CompostBatch,
// LivestockGroup, AlertEvent...) keep the upstream naming; simulation-only fields use game* or
// are documented here. Real upstream constants come from data/seed/sovereign-origin.seed.json.

import { aiNodePowerW, stepAi } from './ai.js';
import { clearAlert, pushActivity, pushAlert } from './alerts.js';
import { clearRelayRestore, stepEvents } from './events.js';
import { stepCyberThreat } from './cyberImpact.js';
import { stepCyberAi } from './cyberAi.js';
import { stepCyberSignal } from './cyberSignal.js';
import { stepIncidentZero } from './incidentZero.js';
import { stepDirectives } from './directives.js';
import { stepMilestones } from './milestones.js';
import { stepHomeEvents } from './homeEvents.js';
import { stepVisitors } from './visitors.js';
import { stepOutpostEvents } from './outpostEvents.js';
import { pendingDecision } from './decisionMatrix.js'; // S41: timed events must stop REST/MEDITATE/STUDY
import { plotName } from './i18n.js';
import { stepOriginStory, cropDeathCause, spoilageCause } from './originStory.js'; // Scope M: archive beats + loss causes
import { stepStoryBeats } from './storyBeats.js'; // P1: story layer beats (feed-only, flags + evidence, no balance effect)
import { computeRunwayDays, stepOps } from './ops.js';
import { diversionCapacityW, evaluateRules, worstContainerStatus } from './rules.js';
import { seasonForDay, stepWeather } from './weather.js';
import { addOperatorXp, clamp, dayOf, hourOf, isDaylightClock, minuteOfDay, round } from './util.js';
import { difficultyMods } from './difficulty.js';

const FALLBACK_TIER = { id: '8B', label: 'LOCAL 8B', gamePowerW: 230, gameRamGB: 6.4, gameVramGB: 4.8, gameAccuracy: 0.86 };

// SIM LAYER: STUDY balance + skill ceilings (all four skills share the same curve).
export const SKILL_MAX_LEVEL = 10;
export const STUDY_MIN_STAMINA = 20;
export const STUDY_MIN_FOCUS = 25;
export const STUDY_COOLDOWN_MIN = 90;

/** Skill points needed to clear the current level (LV 1 = 100, +25 per level up to LV 10 = 325). */
export function skillPctForNextLevel(lv) {
  const level = Math.max(1, Math.min(SKILL_MAX_LEVEL, Number(lv) || 1));
  return 100 + (level - 1) * 25;
}

/** Why STUDY can or cannot run right now (UI lock reason + pure guard in studySkill). */
export function studyAvailability(state) {
  const o = state && state.operator;
  if (!o) return { ok: false, reason: 'stamina', cooldownMin: 0 };
  const until = Number(o.studyCooldownUntil) || 0;
  if (until > state.clockMin) return { ok: false, reason: 'cooldown', cooldownMin: until - state.clockMin };
  if (o.stamina < STUDY_MIN_STAMINA) return { ok: false, reason: 'stamina', cooldownMin: 0 };
  if (o.focus < STUDY_MIN_FOCUS) return { ok: false, reason: 'focus', cooldownMin: 0 };
  const skills = o.skills || {};
  const allMax = ['solar', 'soil', 'cold', 'crisis'].every((k) => !skills[k] || skills[k].lv >= SKILL_MAX_LEVEL);
  if (allMax) return { ok: false, reason: 'maxed', cooldownMin: 0 };
  return { ok: true, reason: null, cooldownMin: 0 };
}

// ─────────────────────────────────────────────────────────────────────────────
// S70: seasonal effects (SIM LAYER). Every factor defaults to its neutral value (×1.0, ambient +0)
// so an unknown season, an all-neutral override or `seed.constants.seasonFx = {}` reproduces the
// pre-S70 baseline exactly. `early_dry` (days 1-12, the onboarding window) is neutral on purpose;
// the plan-fixed solar factors are monsoon 0.8 / storm_season 0.75 / heat_wave 1.05.
// ─────────────────────────────────────────────────────────────────────────────
export const SEASON_FX_KEYS = ['solar', 'freezerLoad', 'ambientC', 'rainWater', 'soilDry'];
export const NEUTRAL_SEASON_FX = Object.freeze({ solar: 1, freezerLoad: 1, ambientC: 0, rainWater: 1, soilDry: 1 });
export const SEASON_FX = Object.freeze({
  early_dry: Object.freeze({ solar: 1, freezerLoad: 1, ambientC: 0, rainWater: 1, soilDry: 1 }),
  dry_heat: Object.freeze({ solar: 1, freezerLoad: 1.03, ambientC: 1, rainWater: 1, soilDry: 1.05 }),
  monsoon: Object.freeze({ solar: 0.8, freezerLoad: 1, ambientC: 0, rainWater: 1.3, soilDry: 0.92 }),
  storm_season: Object.freeze({ solar: 0.75, freezerLoad: 1, ambientC: -0.5, rainWater: 1.45, soilDry: 0.88 }),
  heat_wave: Object.freeze({ solar: 1.05, freezerLoad: 1.1, ambientC: 2, rainWater: 1, soilDry: 1.15 }),
  late_monsoon: Object.freeze({ solar: 1, freezerLoad: 1, ambientC: 0, rainWater: 1.25, soilDry: 0.92 }),
});

/**
 * Resolve the seasonal multipliers for a season id. By default the built-in SEASON_FX table is used;
 * `seed.constants.seasonFx` can replace it with a custom table (or `{}` / `null` for all-neutral =
 * the old baseline). Missing / non-finite fields fall back to the neutral value.
 */
export function seasonFxFor(seasonId, seed) {
  const C = (seed && seed.constants) || {};
  const table = C.seasonFx === undefined ? SEASON_FX : C.seasonFx;
  const row = table && typeof table === 'object' && Object.prototype.hasOwnProperty.call(table, seasonId) ? table[seasonId] : null;
  const out = { ...NEUTRAL_SEASON_FX };
  if (row && typeof row === 'object') {
    for (const k of SEASON_FX_KEYS) {
      const v = Number(row[k]);
      if (Number.isFinite(v)) out[k] = v;
    }
  }
  return out;
}

/** True when a modifier set is exactly the neutral baseline (×1.0, ambient +0). */
export function isNeutralSeasonFx(fx) {
  return !!fx && SEASON_FX_KEYS.every((k) => fx[k] === NEUTRAL_SEASON_FX[k]);
}

export function getAiTier(seed, tierId) {
  return (seed.aiTiers || []).find((t) => t.id === tierId) || (seed.aiTiers || [])[0] || FALLBACK_TIER;
}

/** Ideal PV output (W) at a fractional hour — bell curve 06:00–18:00, 0 at night, peak solarPeakW at noon. */
export function solarIdealW(hour, C) {
  const s = C.solarWindow.startHour;
  const e = C.solarWindow.endHour;
  if (hour <= s || hour >= e) return 0;
  return C.solarPeakW * Math.pow(Math.sin((Math.PI * (hour - s)) / (e - s)), 1.2);
}

/** Raw PV output including the weather multiplier and the seasonal solar factor (before MPPT efficiency). */
export function solarRawW(hour, weather, C, solarFx = 1) {
  const factor = C.weatherSolarFactor[weather] ?? 1;
  return solarIdealW(hour, C) * factor * solarFx;
}

export function computeFocus(state) {
  const o = state.operator;
  return clamp(0.62 * o.stamina + 0.35 * (100 - o.stress) - o.sleepDebtH * 6, 5, 100);
}

export function computeRunway(state) {
  return computeRunwayDays(state);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tick sections
// ─────────────────────────────────────────────────────────────────────────────

function stepEnergy(state, seed, wx, events) {
  const C = seed.constants;
  const E = state.energy;
  const B = E.battery;
  const relays = E.relays;
  const hour = hourOf(state.clockMin);
  const blackout = E.inverter.blackout;
  const tier = getAiTier(seed, state.ai.tier);

  // PV + MPPT (S70: seasonal solar factor; 1.0 = pre-S70 baseline)
  const fx = seasonFxFor(wx.season, seed);
  const solarW = solarRawW(hour, wx.weather, C, fx.solar);
  let mpptW = solarW * C.mpptEfficiency;
  // Crisis effect: Battery Thermal "shade" throttles midday charging for a while.
  const crisisFx = state.crisis && state.crisis.effects;
  const chargeThrottle = !!(crisisFx && crisisFx.chargeThrottleUntil > state.clockMin);
  if (chargeThrottle) mpptW *= 0.4;

  // Freezer thermostat (hysteresis idleStop..idleStart). Compressor only draws power when cooling.
  const F = state.freezer;
  const fr = relays.FREEZER;
  let cooling = !!F.cooling;
  if (!fr || !fr.on || blackout) cooling = false;
  else if (cooling && F.tempC <= C.freezer.idleStopC) cooling = false;
  else if (!cooling && F.tempC >= C.freezer.idleStartC) cooling = true;
  F.cooling = cooling;

  // Loads: effective = relay ON and inverter has power
  let loadW = 0;
  for (const [key, r] of Object.entries(relays)) {
    if (!r.on || blackout) {
      r.effectiveOn = false;
      r.drawW = 0;
      continue;
    }
    r.effectiveOn = true;
    let w = r.watts;
    if (key === 'AI_NODE') {
      // Phase 3: base tier wattage + active AI job surcharge (paused jobs draw only base)
      w = aiNodePowerW(state, seed);
      r.watts = w;
    }
    if (key === 'FREEZER') w = cooling ? (r.nominalWatts ?? r.watts) * fx.freezerLoad : 0;
    r.drawW = w;
    loadW += w;
  }

  // Net power and surplus diversion (only when the battery is full and a diversion rule is enabled)
  let netW = mpptW - loadW;
  let diversionW = 0;
  let curtailedW = 0;
  const surplusAvail = B.soc >= 99.95 && netW > 0 ? netW : 0;
  const divCap = diversionCapacityW(state);
  if (divCap > 0 && surplusAvail > 0) {
    diversionW = Math.min(divCap, surplusAvail);
    netW -= diversionW;
  }

  // Integrate battery energy: dSOC% = (netW / 60 Wh per min) / capacityWh * 100.
  // Charge current that would push SOC past 100% is curtailed, so battery current is 0 at full.
  const sohFactor = Math.max(0.5, B.soh / 100);
  const capacityWh = C.energyCapacityKwh * 1000 * sohFactor;
  const dSoc = (netW / 60 / capacityWh) * 100;
  const nextSoc = B.soc + dSoc;
  if (nextSoc > 100 && netW > 0) {
    curtailedW = Math.min(netW, ((nextSoc - 100) / 100) * capacityWh * 60);
    netW = Math.max(0, netW - curtailedW);
    if (netW < 1e-6) netW = 0;
  }
  B.soc = clamp(nextSoc, 0, 100);

  // Manual override wears the cells when held below the cut-off
  if (E.inverter.manualOverride && B.soc < C.blackoutSocPct) {
    B.soh = Math.max(60, B.soh - 0.006);
  }

  // Blackout state machine
  if (!E.inverter.blackout && B.soc < C.blackoutSocPct && !E.inverter.manualOverride) {
    E.inverter.blackout = true;
    E.inverter.online = false;
    state.stats.blackouts += 1;
    pushAlert(state, events, {
      key: 'INVERTER_BLACKOUT',
      severity: 'critical',
      channel: 'TELEGRAM',
      titleKey: 'alert.blackout',
      titleParams: { soc: round(B.soc, 1) },
      cooldownMin: 60,
    });
  } else if (E.inverter.blackout && B.soc >= C.blackoutRecoverySocPct) {
    E.inverter.blackout = false;
    E.inverter.online = true;
    clearAlert(state, 'INVERTER_BLACKOUT');
    pushAlert(state, events, {
      key: `INVERTER_RESTORE:${Math.floor(state.clockMin / 60)}`,
      severity: 'info',
      channel: 'TELEGRAM',
      titleKey: 'alert.restored',
      titleParams: { soc: round(B.soc, 1) },
      cooldownMin: 0,
    });
  }

  // Electrical telemetry
  B.voltage = 44 + 8 * (B.soc / 100);
  B.currentA = netW / B.voltage;
  const battCrisis = state.crisis && state.crisis.active && state.crisis.active.id === 'battery_thermal';
  const eqTemp = 18 + 0.4 * wx.tempC + 4 * (solarW / C.solarPeakW) + 4 * Math.min(1, Math.abs(netW) / 1200) + (E.inverter.manualOverride ? 6 : 0) + (battCrisis ? 2 : 0);
  B.tempC = clamp(B.tempC + (eqTemp - B.tempC) * 0.012, 5, 70);

  E.solarW = solarW;
  E.mpptW = mpptW;
  E.netW = netW;
  E.curtailedW = curtailedW;
  E.pvVoltage = mpptW > 5 ? 74 + 8 * (mpptW / C.solarPeakW) : 0;
  E.pvCurrent = E.pvVoltage > 0 ? mpptW / E.pvVoltage : 0;
  E.inverter.loadW = loadW;
  E.inverter.surplusW = surplusAvail;
  E.inverter.diversionW = diversionW;

  // Battery alerts
  if (B.soc < C.blackoutSocPct + 5) {
    pushAlert(state, events, {
      key: 'BATT_CRITICAL',
      severity: 'critical',
      channel: 'TELEGRAM',
      titleKey: 'alert.batt_critical',
      titleParams: { soc: round(B.soc, 1) },
      cooldownMin: 90,
    });
  } else if (B.soc >= C.blackoutSocPct + 10) {
    clearAlert(state, 'BATT_CRITICAL');
  }
  if (B.soc < 25) {
    pushAlert(state, events, {
      key: 'BATT_LOW',
      severity: 'warn',
      channel: 'LINE',
      titleKey: 'alert.batt_low',
      titleParams: { soc: round(B.soc, 1) },
      cooldownMin: 180,
    });
  } else if (B.soc >= 30) {
    clearAlert(state, 'BATT_LOW');
  }
  if (B.tempC > C.batteryHotC) {
    pushAlert(state, events, {
      key: 'BATT_HOT',
      severity: 'warn',
      channel: 'LINE',
      titleKey: 'alert.batt_hot',
      titleParams: { temp: round(B.tempC, 1) },
      cooldownMin: 120,
    });
  } else if (B.tempC < C.batteryHotC - 3) {
    clearAlert(state, 'BATT_HOT');
  }

  // Counters for fail states
  if (B.soc <= 0.01) state.counters.batteryZeroMin += 1;
  else state.counters.batteryZeroMin = 0;
  if (E.inverter.blackout) state.counters.blackoutMin += 1;
}

function stepFreezer(state, seed, wx, events) {
  const C = seed.constants;
  const F = state.freezer;
  const activeCrisis = state.crisis && state.crisis.active ? state.crisis.active.id : null;
  const fx = seasonFxFor(wx.season, seed);
  const ambient = wx.tempC + 1.5 + fx.ambientC + (activeCrisis === 'thermal_spike' ? 5 : 0);
  F.ambientC = ambient;
  const coolBoost = !!(state.crisis && state.crisis.effects && state.crisis.effects.coolBoostUntil > state.clockMin);
  const coolRate = C.freezer.coolRatePerMin * (coolBoost ? 1.6 : 1);
  const dT = C.freezer.kLossPerMin * (ambient - F.tempC) - (F.cooling ? coolRate * Math.max(0, F.tempC - C.freezer.coolTowardC) : 0);
  F.tempC = clamp(F.tempC + dT, -2, Math.max(ambient, 45));

  if (F.tempC > C.freezer.criticalC) {
    pushAlert(state, events, {
      key: 'FREEZER_CRIT',
      severity: 'critical',
      channel: 'TELEGRAM',
      titleKey: 'alert.freezer_critical',
      titleParams: { temp: round(F.tempC, 1), cause: spoilageCause(state) },
      cooldownMin: 60,
    });
  } else if (F.tempC > C.freezer.spoilC) {
    pushAlert(state, events, {
      key: 'FREEZER_WARN',
      severity: 'warn',
      channel: 'LINE',
      titleKey: 'alert.freezer_warn',
      titleParams: { temp: round(F.tempC, 1), cause: spoilageCause(state) },
      cooldownMin: 90,
    });
  }
  if (F.tempC < C.freezer.criticalC - 2) clearAlert(state, 'FREEZER_CRIT');
  if (F.tempC < C.freezer.spoilC - 2) clearAlert(state, 'FREEZER_WARN');

  if (F.tempC > C.freezer.criticalC) state.counters.freezerOver12Min += 1;
  else state.counters.freezerOver12Min = 0;
}

function stepFood(state, seed, events) {
  const C = seed.constants;
  const F = state.freezer;
  const food = state.food;

  // Spoilage only when the freezer is above the 8°C threshold
  if (F.tempC > C.freezer.spoilC) {
    const lambda = C.freezer.spoilageLambdaPerMinPerC * (F.tempC - C.freezer.spoilC) * difficultyMods(state.difficulty).spoilage;
    const lost = food.kcalFresh * (1 - Math.exp(-lambda));
    if (lost > 0) {
      food.kcalFresh = Math.max(0, food.kcalFresh - lost);
      food.spoiledTotalKcal += lost;
      state.stats.spoiledKcal += lost;
    }
    food.spoilageRate = clamp(1 - Math.exp(-lambda * 1440), 0, 1);
  } else {
    food.spoilageRate = 0;
  }

  // Operator eats: 50% fresh / 50% dry when both are available
  const need = food.dailyBurnKcal / 1440;
  const fromFresh = Math.min(food.kcalFresh, need * 0.5);
  food.kcalFresh -= fromFresh;
  let rest = need - fromFresh;
  const fromDry = Math.min(food.kcalDry, rest);
  food.kcalDry -= fromDry;
  rest -= fromDry;
  if (rest > 0) {
    const moreFresh = Math.min(food.kcalFresh, rest);
    food.kcalFresh -= moreFresh;
    rest -= moreFresh;
  }
  if (rest > 1e-6) food.shortfallToday = (food.shortfallToday || 0) + rest;

  const runway = computeRunwayDays(state);
  if (runway < 0.02) state.counters.zeroFoodMin += 1;
  else state.counters.zeroFoodMin = 0;

  if (runway < C.runwayCriticalDays) {
    pushAlert(state, events, {
      key: 'FOOD_CRITICAL',
      severity: 'critical',
      channel: 'TELEGRAM',
      titleKey: 'alert.food_critical',
      titleParams: { days: round(runway, 1) },
      cooldownMin: 180,
    });
  } else {
    if (runway >= C.runwayCriticalDays + 3) clearAlert(state, 'FOOD_CRITICAL');
    if (runway < C.runwayWarnDays) {
      pushAlert(state, events, {
        key: 'FOOD_LOW',
        severity: 'warn',
        channel: 'LINE',
        titleKey: 'alert.food_low',
        titleParams: { days: round(runway, 1) },
        cooldownMin: 240,
      });
    } else if (runway >= C.runwayWarnDays + 4) {
      clearAlert(state, 'FOOD_LOW');
    }
  }
  if (runway < 0.02) {
    pushAlert(state, events, {
      key: 'STARVATION',
      severity: 'critical',
      channel: 'TELEGRAM',
      titleKey: 'alert.starvation',
      cooldownMin: 360,
    });
  }
}

function stepLivestock(state, seed, wx, events) {
  const L = state.farm.livestock;
  L.tempC = wx.tempC + 1;

  // Feed
  L.feedKg = Math.max(0, L.feedKg - L.feedPerDayKg / 1440);
  if (L.feedKg <= 0.001) {
    pushAlert(state, events, {
      key: 'FEED_EMPTY',
      severity: 'warn',
      channel: 'LINE',
      titleKey: 'alert.feed_empty',
      cooldownMin: 360,
    });
  } else if (L.feedKg > 1) {
    clearAlert(state, 'FEED_EMPTY');
  }

  // Stress drifts toward a target driven by heat and feed
  let target = 12;
  if (L.tempC > 33) target += (L.tempC - 33) * 5;
  if (L.feedKg <= 0) target += 35;
  L.stress = clamp(L.stress + (clamp(target, 0, 100) - L.stress) * 0.0025, 0, 100);

  // Egg production (kcal enters fresh storage continuously)
  if (L.feedKg > 0 && L.stress < 60) {
    const heatFactor = L.tempC > 35 ? 0.7 : 1;
    const eggsPerMin = (L.eggsPerDay * (1 - L.stress / 150) * heatFactor) / 1440;
    L.eggsToday += eggsPerMin;
    state.food.kcalFresh += eggsPerMin * L.kcalPerEgg;
    state.stats.eggsProduced += eggsPerMin;
  }
}

function stepCompost(state, seed, events) {
  const c = state.farm.compost;
  c.wasteKg = Math.min(60, c.wasteKg + 0.45 / 1440);
  const b = c.batch;
  if (b && b.progressDays < b.totalDays) {
    b.progressDays = Math.min(b.totalDays, b.progressDays + 1 / 1440);
    if (b.progressDays >= b.totalDays) {
      b.status = 'ready';
      pushAlert(state, events, {
        key: `COMPOST_READY:${b.id}`,
        severity: 'info',
        channel: 'DISCORD',
        titleKey: 'alert.compost_ready',
        cooldownMin: 0,
      });
    } else {
      b.status = b.progressDays < b.totalDays * 0.4 ? 'active' : 'curing';
    }
  }
}

function stepFarm(state, seed, wx, hour, events) {
  const farm = state.farm;
  const relays = state.energy.relays;
  const blackout = state.energy.inverter.blackout;
  const sun = Math.max(0, Math.sin((Math.PI * (hour - 6)) / 12));

  // Rain refills the tank and wets the soil (S70: seasonal rain factor, 1.0 = pre-S70 baseline)
  const fx = seasonFxFor(wx.season, seed);
  const rainRefill = ({ HEAVY_RAIN: 1.8, STORM: 3.0, CLOUDY: 0.1, SUNNY: 0 }[wx.weather] || 0) * fx.rainWater;
  farm.water.tankL = clamp(farm.water.tankL + rainRefill, 0, farm.water.capacityL);

  // SIM LAYER: evapotranspiration minus rain input, with field-capacity drainage so heavy
  // storms never drown the beds (equilibrium ≈ 84% moisture).
  const rainIn = ({ HEAVY_RAIN: 0.004, STORM: 0.0065, CLOUDY: 0.0005, SUNNY: 0 }[wx.weather] || 0) * fx.rainWater;
  const FIELD_CAPACITY = 84;
  for (const plot of farm.plots) {
    const evap = (0.0022 + 0.0038 * sun * (wx.tempC / 28)) * (plot.thirst || 1) * (plot.status === 'growing' ? 1 : 0.75) * fx.soilDry;
    let m = plot.moisture - evap + rainIn;
    if (m > FIELD_CAPACITY) m -= Math.min(m - FIELD_CAPACITY, 0.02); // excess drains / leaches away
    plot.moisture = clamp(m, 0, 96);
  }

  // Water pump irrigation (300 W from the inverter, water from the tank).
  // SIM LAYER: the pump only tops up beds below 80% and stops at 80% (never over-waters wet
  // beds): +0.9%/min for up to 30 min. Rule-02 fires when the driest bed drops under 35%.
  const pumpOn = relays.WATER_PUMP.on && !blackout;
  if (pumpOn) {
    if (farm.water.tankL > 0.01) {
      let draw = 0;
      for (const plot of farm.plots) {
        if (plot.moisture < 80) {
          plot.moisture = Math.min(80, plot.moisture + 0.9);
          draw += 0.55;
        }
      }
      farm.water.tankL = Math.max(0, farm.water.tankL - draw);
      clearAlert(state, 'TANK_EMPTY');
    } else {
      pushAlert(state, events, {
        key: 'TANK_EMPTY',
        severity: 'warn',
        channel: 'LINE',
        titleKey: 'alert.tank_empty',
        cooldownMin: 120,
      });
    }
  } else if (farm.water.tankL > 5) {
    clearAlert(state, 'TANK_EMPTY');
  }

  // Crop growth, nutrient consumption, health
  const blightPlot = state.crisis && state.crisis.active && state.crisis.active.id === 'blight_outbreak'
    ? state.crisis.active.meta && state.crisis.active.meta.plotId
    : null;
  for (const plot of farm.plots) {
    if (plot.dead) continue;
    if (plot.status === 'growing') {
      // Blight Outbreak: the infected bed keeps losing health until the player responds (or it times out).
      if (blightPlot && plot.id === blightPlot) plot.health = Math.max(0, plot.health - 0.04);
      const m = plot.moisture;
      let comfort;
      if (m < 28) comfort = 0.1; // severe drought — crop dies within ~1.5 days unless watered
      else if (m < 40) comfort = 0.55; // dry — slow growth
      else if (m <= 84) comfort = 1; // optimal band
      else if (m <= 90) comfort = 0.55; // wet
      else comfort = 0.15; // waterlogged

      const npk = Math.min(plot.n, plot.p, plot.k);
      const npkFactor = npk >= 30 ? 1 : npk >= 15 ? 0.8 : 0.55;
      const healthFactor = 0.45 + 0.55 * (plot.health / 100);
      const rate = (100 / (plot.growDays * 1440)) * comfort * npkFactor * healthFactor;
      plot.growth = clamp(plot.growth + rate, 0, 100);

      // SIM LAYER: nutrient draw at full comfort ≈ N 0.65 / P 0.36 / K 0.50 points per day
      plot.n = Math.max(0, plot.n - 0.00045 * comfort);
      plot.p = Math.max(0, plot.p - 0.00025 * comfort);
      plot.k = Math.max(0, plot.k - 0.00035 * comfort);

      if (comfort >= 0.9 && npkFactor >= 0.8) plot.health = Math.min(100, plot.health + 0.02);
      else if (comfort <= 0.15) plot.health = Math.max(0, plot.health - 0.06);
      else if (comfort < 0.9) plot.health = Math.max(0, plot.health - 0.005);
      else if (npkFactor < 0.8) plot.health = Math.max(0, plot.health - 0.004);

      if (plot.health <= 0) {
        plot.dead = true;
        plot.status = 'fallow';
        plot.growth = 0;
        state.stats.cropsLost += 1;
        pushAlert(state, events, {
          key: `CROP_DIED:${plot.id}:${Math.floor(state.clockMin / 1440)}`,
          severity: 'critical',
          channel: 'TELEGRAM',
          titleKey: 'alert.crop_died',
          titleParams: { plot: plot.id, cause: cropDeathCause(plot, state) },
          cooldownMin: 0,
        });
      } else if (plot.growth >= 100) {
        plot.growth = 100;
        plot.status = 'ready';
        pushAlert(state, events, {
          key: `CROP_READY:${plot.id}:${Math.floor(state.clockMin / 1440)}`,
          severity: 'info',
          channel: 'DISCORD',
          titleKey: 'alert.crop_ready',
          titleParams: { plot: plot.id },
          cooldownMin: 0,
        });
        // S41: crop-ready is also a one-shot toast (the alert feed alone was easy to miss).
        events.push({ type: 'toast', code: 'crop_ready', tone: 'info', params: { plot: plotName(plot.id, state) } });
      }
    } else if (plot.status === 'ready') {
      if (plot.moisture > 92 || plot.moisture < 20) plot.health = clamp(plot.health - 0.02, 0, 100);
      if (plot.health <= 0) {
        plot.dead = true;
        plot.status = 'fallow';
        plot.growth = 0;
        state.stats.cropsLost += 1;
        // Scope M: a ready crop dying used to be silent — give it the same short in-world reason.
        pushAlert(state, events, {
          key: `CROP_ROTTED:${plot.id}:${Math.floor(state.clockMin / 1440)}`,
          severity: 'critical',
          channel: 'TELEGRAM',
          titleKey: 'alert.crop_rot',
          titleParams: { plot: plot.id, cause: cropDeathCause(plot, state) },
          cooldownMin: 0,
        });
      }
    }
  }

  // Soil dryness alert (driest active plot)
  const active = farm.plots.filter((p) => !p.dead && p.status !== 'fallow');
  const minM = active.length ? Math.min(...active.map((p) => p.moisture)) : 100;
  if (minM < 30) {
    pushAlert(state, events, {
      key: 'SOIL_DRY',
      severity: 'warn',
      channel: 'LINE',
      titleKey: 'alert.soil_dry',
      titleParams: { moisture: Math.round(minM) },
      cooldownMin: 180,
    });
  } else if (minM >= 38) {
    clearAlert(state, 'SOIL_DRY');
  }

  stepLivestock(state, seed, wx, events);
  stepCompost(state, seed, events);
}

function stepOperator(state, seed, hour, events) {
  const o = state.operator;
  const asleep = hour >= 22 || hour < 6;

  // Stress: creeps while awake, recovers overnight, spikes under crisis conditions
  let dStress = asleep ? -0.012 : 0.0035 * difficultyMods(state.difficulty).stress;
  if (state.energy.inverter.blackout) dStress += 0.025;
  if (state.freezer.tempC > seed.constants.freezer.criticalC) dStress += 0.02;
  if (o.sleepDebtH > 4) dStress += 0.012;
  o.stress = clamp(o.stress + dStress, 0, 100);

  // Stamina
  if (asleep) o.stamina = clamp(o.stamina + 0.02, 0, 100);
  else o.stamina = clamp(o.stamina - 0.008, 0, 100);

  // Sleep debt: +0.25 h per awake hour, −0.15 h per night hour (net ≈ +3.6 h/day without REST)
  if (!asleep) o.sleepDebtH = Math.min(16, o.sleepDebtH + 0.25 / 60);
  else o.sleepDebtH = Math.max(0, o.sleepDebtH - 0.15 / 60);

  // HP
  if (o.stress > 85) o.hp = clamp(o.hp - 0.01, 0, o.maxHp);
  else if (o.hp < o.maxHp) o.hp = clamp(o.hp + (asleep ? 0.004 : 0.002), 0, o.maxHp);
  if (o.sleepDebtH > 8 && o.stress > 70) o.hp = clamp(o.hp - 0.004, 0, o.maxHp);

  o.focus = computeFocus(state);

  if (o.stress >= 99.5) state.counters.stress100Min += 1;
  else if (o.stress < 95) state.counters.stress100Min = 0;

  if (o.stress > 85) {
    pushAlert(state, events, {
      key: 'BURNOUT_RISK',
      severity: 'warn',
      channel: 'LINE',
      titleKey: 'alert.burnout_risk',
      titleParams: { stress: Math.round(o.stress) },
      cooldownMin: 120,
    });
  } else if (o.stress < 75) {
    clearAlert(state, 'BURNOUT_RISK');
  }
}

function updateHistory(state, seed, clock) {
  const every = seed.constants.sim.historySampleEveryGameMin;
  const max = seed.constants.sim.historySamples;
  if (((clock % every) + every) % every !== 0) return;
  const h = state.energy.history;
  h.push({
    t: clock,
    solarW: Math.round(state.energy.solarW),
    loadW: Math.round(state.energy.inverter.loadW),
    soc: round(state.energy.battery.soc, 1),
    freezerC: round(state.freezer.tempC, 2),
  });
  if (h.length > max) h.splice(0, h.length - max);
}

function dailyRollover(state) {
  state.stats.daysCompleted = dayOf(state.clockMin) - 1;
  state.stats.eggsYesterday = round(state.farm.livestock.eggsToday, 1);
  state.farm.livestock.eggsToday = 0;
  state.food.shortfallToday = 0;
  // if a crop is still sitting "ready" for a whole day, remember it in stats (no mechanical effect)
  state.stats.readyPlots = state.farm.plots.filter((p) => p.status === 'ready' && !p.dead).length;
}

/**
 * S28: what still blocks Day-90 victory — null when every criterion is met.
 * Criteria (unchanged): runway >= victoryMinRunwayDays, every container OK (ACTIVE/IDLE count as OK)
 * and operator HP > 0. Returns the measured values so the Day-90 modal can name what is missing.
 */
export function day90Shortfall(state, seed) {
  const C = seed.constants;
  const runwayRaw = computeRunwayDays(state);
  const runway = Math.round(runwayRaw * 10) / 10;
  const minRunway = C.victoryMinRunwayDays;
  const containers = Object.entries(state.ops.containers)
    .map(([name, c]) => ({ name, status: typeof c === 'string' ? c : c && c.status }))
    .filter((c) => !['OK', 'ACTIVE', 'IDLE'].includes(c.status));
  const hp = Math.round(Math.max(0, state.operator.hp) * 10) / 10;
  const reasons = [];
  if (runwayRaw < minRunway) reasons.push('runway');
  if (worstContainerStatus(state) !== 'OK') reasons.push('containers');
  if (!(state.operator.hp > 0)) reasons.push('hp');
  return reasons.length ? { runway, minRunway, containers, hp, reasons } : null;
}

function checkEndConditions(state, seed, events) {
  if (state.status !== 'playing') return;
  const C = seed.constants;
  const c = state.counters;

  // Victory: survive the full 90-day arc with runway >= 30 days, containers OK and HP > 0
  // (skipped in Endless mode, where the run continues past Day 90 and only defeat can end it)
  if (!state.endless && state.clockMin >= C.victoryDay * 1440) {
    if (!day90Shortfall(state, seed)) {
      state.status = 'victory';
      state.stats.victories = (state.stats.victories || 0) + 1;
      events.push({ type: 'system', code: 'victory' });
      return;
    }
  }

  let reason = null;
  if (c.zeroFoodMin >= 1440) reason = 'STARVATION';
  else if (state.operator.hp <= 0) reason = 'COLLAPSED';
  else if (c.stress100Min >= 720) reason = 'BURNOUT';
  else if (c.batteryZeroMin >= 360 && c.freezerOver12Min >= 360) reason = 'SYSTEM_COLLAPSE';
  if (reason) {
    state.status = 'defeat';
    state.defeatReason = reason;
    events.push({ type: 'system', code: 'defeat', reason });
    return;
  }

  // S28: alive at Day 90 but not secured yet — tell the player ONCE what is missing (instead of
  // continuing in silence forever). Victory still fires on any later tick once the gap closes.
  if (!state.endless && state.clockMin >= C.victoryDay * 1440 && !state.day90Seen) {
    const shortfall = day90Shortfall(state, seed);
    if (shortfall) {
      state.day90Seen = true;
      events.push({ type: 'system', code: 'day90', shortfall });
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Public tick API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * AUTO LIGHTS: true when the clock is outside the daylight window (18:00-06:00).
 * Uses the same daylight boundary as the CAM visuals (isDaylightClock: 06:00-18:00).
 */
export function autoLightsWantOn(clockMin) {
  return !isDaylightClock(clockMin);
}

/**
 * AUTO LIGHTS: switch the LIGHTS relay to match night/day right now (by 'auto', bypasses the
 * manual anti-chatter guard). Returns the events array (relay event -> relay click).
 */
export function applyAutoLights(state, seed, events = []) {
  if (!state || !state.settings || !state.settings.autoLights) return events;
  const relay = state.energy && state.energy.relays && state.energy.relays.LIGHTS;
  if (!relay) return events;
  const want = autoLightsWantOn(state.clockMin);
  if (relay.on === want) return events;
  const res = setRelay(state, seed, 'LIGHTS', want, 'auto');
  if (res && Array.isArray(res.events)) for (const e of res.events) events.push(e);
  return events;
}

/** AUTO LIGHTS: flip the relay only at the night/day boundary (18:00 on, 06:00 off). */
function stepAutoLights(state, seed, events) {
  if (!state || !state.settings || !state.settings.autoLights) return;
  // Play-test fix: a fresh run starts at 06:00 with the night's LIGHTS still on, so its very first tick
  // never crosses the 06:00 boundary. Settle that one case (new run, first tick, daylight, lamp on);
  // later ticks stay boundary-only and never fight a manual toggle.
  const firstTick = !!(state.stats && state.stats.ticks === 1);
  const boundary = autoLightsWantOn(state.clockMin) !== autoLightsWantOn(state.clockMin - 1);
  if (!boundary && !(firstTick && !autoLightsWantOn(state.clockMin))) return;
  applyAutoLights(state, seed, events);
}

/** Advance the simulation by one game minute. Returns emitted events. */
export function stepMinute(state, seed) {
  const events = [];
  if (state.status !== 'playing') return events;

  state.clockMin += 1;
  state.stats.ticks += 1;
  const clock = state.clockMin;
  const minute = minuteOfDay(clock);
  const hour = minute / 60;

  const wx = stepWeather(state, seed, events);
  stepEnergy(state, seed, wx, events);
  stepFreezer(state, seed, wx, events);
  stepFood(state, seed, events);
  stepFarm(state, seed, wx, hour, events);
  stepOperator(state, seed, hour, events);
  stepAutoLights(state, seed, events); // setting-gated: LIGHTS on at 18:00, off at 06:00
  evaluateRules(state, seed, events);
  stepAi(state, seed, events);
  stepOps(state, seed, events);
  stepEvents(state, seed, events);
  stepIncidentZero(state, seed, events);
  stepCyberThreat(state, seed, events);
  stepDirectives(state, seed, events); // S15d: opt-in contracts — no-op unless the player accepted one
  stepMilestones(state, seed, events); // S42: mid-game milestones (Day 20 / 40 / 60)
  stepHomeEvents(state, seed, events); // S16b: knock at the door + water leak (pure, deterministic; tam-stop while a crisis is active)
  stepVisitors(state, seed, events); // S16c: visitors with intent + clues + trust (pure; timeout is a no-op, so headless sims stay neutral)
  stepOutpostEvents(state, seed, events); // S20: outpost side events (pure; timeout is neutral, so headless sims stay unchanged)
  stepCyberAi(state, seed, events); // S15e: Cyber AI monitor — no-op in MANUAL (default)
  stepCyberSignal(state, seed, events); // S23: AI SIGNAL budget — daily digest + near-miss warning (feed-only)
  stepOriginStory(state, seed, events); // Scope M: The Origin Will — predecessor archive beats (feed-only, one per tick)
  stepStoryBeats(state, seed, events); // P1: story layer — at most one quiet beat per day (feed-only, flags + evidence only)
  updateHistory(state, seed, clock);
  if (minute === 0) dailyRollover(state);
  checkEndConditions(state, seed, events);
  return events;
}

/** Advance N game minutes (used by REST / MEDITATION / STUDY and headless sims). */
export function advanceMinutes(state, seed, n) {
  const events = [];
  for (let i = 0; i < n; i++) {
    if (state.status !== 'playing') break;
    const ev = stepMinute(state, seed);
    for (const e of ev) events.push(e);
  }
  return events;
}

/**
 * S41: true when the operator has something that must pop up now — the DECISION MATRIX
 * situation (crisis / home leak / visitor / outpost) or the dedicated KNOCK popup.
 * REST / MEDITATE / STUDY stop at that minute so a time jump never lets a timed event
 * expire unseen (S40 playtest: sensor_drift timed out 3x, knock 4x during REST 6H).
 */
export function isWaitingForOperator(state) {
  if (!state || state.status !== 'playing') return false;
  if (pendingDecision(state)) return true;
  const h = state.home && state.home.event;
  return !!(h && h.kind === 'knock' && h.step === 'decide');
}

/** S41: advance minute by minute, but stop as soon as something waits for the operator. */
function advanceWellbeing(state, seed, n) {
  const events = [];
  let minutes = 0;
  for (; minutes < n; minutes += 1) {
    if (state.status !== 'playing') break;
    if (isWaitingForOperator(state)) break;
    for (const e of stepMinute(state, seed)) events.push(e);
  }
  return { events, minutes };
}

/**
 * Build a plausible 24h history ending exactly at the current clock + SOC, so the 24H chart
 * is meaningful on Day 1 before a full day has actually been simulated.
 * Uses the same solar/load shapes with a zero-mean net-power deviation (SOC ends at its start value).
 */
export function buildInitialHistory(state, seed) {
  const C = seed.constants;
  const step = C.sim.historySampleEveryGameMin;
  const n = C.sim.historySamples; // 145 samples → 144 intervals = 24h
  const end = state.clockMin;
  const start = end - (n - 1) * step;
  const net = [];
  const solar = [];
  const load = [];
  for (let i = 0; i < n; i++) {
    const t = start + i * step;
    const h = hourOf(t);
    const s = solarIdealW(h, C) * 0.9 * seasonFxFor(seasonForDay(dayOf(t)).id, seed).solar; // yesterday was mostly sunny
    const base = 430 + 140 * Math.exp(-((h - 8.5) ** 2) / 6) + 190 * Math.exp(-((h - 20) ** 2) / 8) + 70 * Math.exp(-((h - 13) ** 2) / 10);
    const l = base * (s > 0 ? 1.05 : 0.85);
    const mppt = s * C.mpptEfficiency;
    solar.push(Math.round(s));
    load.push(Math.round(l));
    net.push(mppt - l);
  }
  const mean = net.reduce((a, b) => a + b, 0) / net.length;
  const capacityWh = C.energyCapacityKwh * 1000;
  let soc = 0;
  const socks = [0];
  for (let i = 0; i < n - 1; i++) {
    soc += ((net[i] - mean) / 60 / capacityWh) * 100;
    socks.push(soc);
  }
  const offset = state.energy.battery.soc - socks[n - 1];
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({
      t: start + i * step,
      solarW: solar[i],
      loadW: load[i],
      soc: round(clamp(offset + socks[i], 8, 99), 1),
      freezerC: 3.8,
    });
  }
  state.energy.history = out;
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// Player actions (mutate state, return events / {ok, reason, events})
// ─────────────────────────────────────────────────────────────────────────────

/** Set a relay ON/OFF. Manual toggles pass the anti-chatter guard (min interval + rapid-command lock). */
export function setRelay(state, seed, key, on, by = 'manual') {
  const events = [];
  const C = seed.constants;
  const relay = state.energy.relays[key];
  if (!relay) return { ok: false, reason: 'unknown', events };
  on = !!on;
  if (relay.on === on) return { ok: true, events };

  if (by === 'manual') {
    const g = state.energy.relayGuard;
    const clock = state.clockMin;
    if ((g.lockedUntil[key] ?? -1) > clock) return { ok: false, reason: 'locked', events };
    const last = g.lastToggleClock[key];
    if (last != null && clock - last < C.relayGuard.gameMinIntervalMin) {
      // SIM LAYER: the upstream real-time window (lockWindowMsReal = 60 s) is mapped to 60 game-min here.
      const lockWindowMin = C.relayGuard.gameLockWindowMin ?? 60;
      const arr = (g.attempts[key] || []).filter((t) => clock - t <= lockWindowMin);
      arr.push(clock);
      g.attempts[key] = arr;
      if (arr.length >= C.relayGuard.lockThreshold) {
        g.lockedUntil[key] = clock + C.relayGuard.gameLockDurationMin;
        g.attempts[key] = [];
        return { ok: false, reason: 'locked', events };
      }
      return { ok: false, reason: 'cooldown', events };
    }
    g.lastToggleClock[key] = clock;
    g.attempts[key] = [];
  }

  relay.on = on;
  clearRelayRestore(state, key); // S44: explicit command supersedes a pending crisis restore
  if (key === 'AI_NODE') {
    const tier = getAiTier(seed, state.ai.tier);
    relay.watts = tier.gamePowerW;
  }
  state.stats.relayToggles += 1;
  events.push({ type: 'relay', key, on, by });
  return { ok: true, events };
}

export function toggleRelay(state, seed, key) {
  const relay = state.energy.relays[key];
  if (!relay) return { ok: false, reason: 'unknown', events: [] };
  return setRelay(state, seed, key, !relay.on, 'manual');
}

/** MANUAL OVERRIDE: keep the inverter alive below 10% SOC (costs battery SoH). */
export function setManualOverride(state, seed, on) {
  const events = [];
  const E = state.energy;
  const C = seed.constants;
  on = !!on;
  if (E.inverter.manualOverride === on) return events;
  E.inverter.manualOverride = on;
  if (on) {
    if (E.inverter.blackout) {
      E.inverter.blackout = false;
      E.inverter.online = true;
      clearAlert(state, 'INVERTER_BLACKOUT');
    }
    pushAlert(state, events, {
      key: `OVERRIDE_ON:${Math.floor(state.clockMin / 120)}`,
      severity: 'warn',
      channel: 'LINE',
      titleKey: 'alert.override_on',
      titleParams: { soc: round(E.battery.soc, 1) },
      cooldownMin: 0,
    });
  } else {
    pushAlert(state, events, {
      key: `OVERRIDE_OFF:${Math.floor(state.clockMin / 120)}`,
      severity: 'info',
      channel: 'LINE',
      titleKey: 'alert.override_off',
      cooldownMin: 0,
    });
    if (E.battery.soc < C.blackoutRecoverySocPct) {
      E.inverter.blackout = true;
      E.inverter.online = false;
      pushAlert(state, events, {
        key: 'INVERTER_BLACKOUT',
        severity: 'critical',
        channel: 'TELEGRAM',
        titleKey: 'alert.blackout',
        titleParams: { soc: round(E.battery.soc, 1) },
        cooldownMin: 60,
      });
    }
  }
  return events;
}

/** Select the local AI model tier (3B / 8B / 14B). Changes AI_NODE wattage + RAM footprint immediately. */
export function setAiTier(state, seed, tierId) {
  const tier = (seed.aiTiers || []).find((t) => t.id === tierId);
  if (!tier) return [];
  state.ai.tier = tier.id;
  state.ai.label = tier.label;
  state.ai.vramGB = tier.gameVramGB;
  state.ai.ramGB = tier.gameRamGB;
  state.ai.accuracy = tier.gameAccuracy;
  if (state.energy.relays.AI_NODE) state.energy.relays.AI_NODE.watts = tier.gamePowerW;
  return [{ type: 'sound', name: 'click' }];
}

function gainSkill(state, key, amount, events) {
  const s = state.operator.skills[key];
  if (!s) return { gainedPct: 0, levelUps: 0 };
  if (s.lv >= SKILL_MAX_LEVEL) {
    s.lv = SKILL_MAX_LEVEL;
    s.pct = 100;
    return { gainedPct: 0, levelUps: 0 };
  }
  s.pct = clamp(Number(s.pct) || 0, 0, 100);
  let remaining = Math.max(0, amount);
  let gainedPct = 0;
  let levelUps = 0;
  while (remaining > 1e-9 && s.lv < SKILL_MAX_LEVEL) {
    const need = skillPctForNextLevel(s.lv);
    const pointsToLevel = ((100 - s.pct) / 100) * need;
    if (remaining >= pointsToLevel - 1e-9) {
      remaining -= pointsToLevel;
      gainedPct += 100 - s.pct;
      s.pct = 0;
      s.lv += 1;
      levelUps += 1;
      events.push({ type: 'system', code: 'level_up', skill: key, level: s.lv });
    } else {
      const dp = (remaining / need) * 100;
      s.pct += dp;
      gainedPct += dp;
      remaining = 0;
    }
  }
  if (s.lv >= SKILL_MAX_LEVEL) {
    s.lv = SKILL_MAX_LEVEL;
    s.pct = 100;
  } else {
    s.pct = clamp(s.pct, 0, 100);
  }
  return { gainedPct, levelUps };
}

/** Harvest a ready plot → fresh kcal into storage, plot becomes fallow. */
export function harvestPlot(state, seed, plotId) {
  const events = [];
  const plot = state.farm.plots.find((p) => p.id === plotId);
  if (!plot || plot.dead || plot.status !== 'ready') return events;
  const npk = Math.min(plot.n, plot.p, plot.k);
  const factor = (0.55 + 0.45 * (plot.health / 100)) * (0.8 + 0.2 * clamp(npk / 60, 0, 1));
  const kcal = Math.round(plot.yieldKcal * factor);
  state.food.kcalFresh += kcal;
  state.stats.harvests += 1;
  state.stats.harvestedKcal += kcal;
  plot.status = 'fallow';
  plot.growth = 0;
  plot.health = 70;
  plot.harvestedClock = state.clockMin;
  plot.lastYieldKcal = kcal;
  addOperatorXp(state, 20, events);
  gainSkill(state, 'soil', 5, events);
  pushAlert(state, events, {
    key: `HARVEST:${plot.id}:${state.clockMin}`,
    severity: 'info',
    channel: 'DISCORD',
    titleKey: 'alert.harvest_ok',
    titleParams: { plot: plot.id, kcal },
    cooldownMin: 0,
  });
  return events;
}

/** Replant a fallow / harvested / dead plot. */
export function replantPlot(state, seed, plotId) {
  const events = [];
  const plot = state.farm.plots.find((p) => p.id === plotId);
  if (!plot || (plot.status === 'growing' && !plot.dead)) return events;
  plot.status = 'growing';
  plot.growth = 0;
  plot.dead = false;
  plot.health = 75;
  plot.plantedClock = state.clockMin;
  plot.lastYieldKcal = null;
  pushAlert(state, events, {
    key: `REPLANT:${plot.id}:${Math.floor(state.clockMin / 30)}`,
    severity: 'info',
    channel: 'DISCORD',
    titleKey: 'alert.replanted',
    titleParams: { plot: plot.id },
    cooldownMin: 0,
  });
  return events;
}

/** Apply the ready compost batch to a plot: +25 N/P/K and +8 health. */
export function applyCompost(state, seed, plotId) {
  const events = [];
  const c = state.farm.compost;
  const b = c.batch;
  const plot = state.farm.plots.find((p) => p.id === plotId);
  if (!plot) return [{ type: 'toast', code: 'compost_not_ready' }];
  if (!b || b.status !== 'ready') return [{ type: 'toast', code: 'compost_not_ready' }];
  plot.n = Math.min(100, plot.n + 25);
  plot.p = Math.min(100, plot.p + 25);
  plot.k = Math.min(100, plot.k + 25);
  if (!plot.dead) plot.health = Math.min(100, plot.health + 8);
  c.batch = null;
  state.stats.compostApplied += 1;
  addOperatorXp(state, 12, events);
  gainSkill(state, 'soil', 4, events);
  pushAlert(state, events, {
    key: `COMPOST_APPLIED:${plot.id}:${state.clockMin}`,
    severity: 'info',
    channel: 'DISCORD',
    titleKey: 'alert.compost_applied',
    titleParams: { plot: plot.id },
    cooldownMin: 0,
  });
  return events;
}

/** Start a new hot-compost batch (needs >= 5 kg kitchen/coop waste). */
export function startCompostBatch(state, seed) {
  const events = [];
  const c = state.farm.compost;
  if (c.batch) return [{ type: 'toast', code: 'compost_busy' }];
  if (c.wasteKg < 5) return [{ type: 'toast', code: 'compost_no_waste' }];
  c.wasteKg -= 5;
  c.batch = {
    id: `batch-${state.clockMin}`,
    method: 'hot',
    status: 'active',
    inputKg: 12,
    outputKg: 6,
    progressDays: 0,
    totalDays: 18,
    startedDay: dayOf(state.clockMin),
    npkEstimate: { n: 2.1, p: 1.4, k: 1.8 },
  };
  pushAlert(state, events, {
    key: `COMPOST_STARTED:${state.clockMin}`,
    severity: 'info',
    channel: 'DISCORD',
    titleKey: 'alert.compost_started',
    cooldownMin: 0,
  });
  return events;
}

/** Trade 3,200 kcal of dry stores for 10 kg of chicken feed. */
export function buyFeed(state, seed) {
  const events = [];
  const L = state.farm.livestock;
  const cost = 3200;
  if (L.feedKg > L.feedMaxKg - 10) return [{ type: 'toast', code: 'feed_full' }];
  if (state.food.kcalDry < cost) return [{ type: 'toast', code: 'no_food_to_trade' }];
  state.food.kcalDry -= cost;
  L.feedKg = Math.min(L.feedMaxKg, L.feedKg + 10);
  // S39: visible feedback for a successful purchase (the coop number alone was easy to miss).
  events.push({ type: 'toast', code: 'feed_bought', params: { kg: 10 }, tone: 'info' });
  pushAlert(state, events, {
    key: `FEED_BOUGHT:${state.clockMin}`,
    severity: 'info',
    channel: 'SYSTEM',
    titleKey: 'alert.feed_bought',
    titleParams: { kg: 10 },
    cooldownMin: 0,
  });
  return events;
}

// ── Wellbeing actions (Phase 1 basic effects; Phase 2 formalises stress/sleep rules) ──

/**
 * S15a: shared constants for the three wellbeing actions. Both the actions below and
 * `wellbeingPreview` read these so the hover preview can never drift from the real effect.
 * Negative `stamina`/`sleepDebtH` means the action costs that resource.
 */
export const WELLBEING_ACTIONS = {
  rest: { minutes: 360, stress: 38, stamina: 34, hp: 6, sleepDebtH: 5.5 },
  meditate: { minutes: 20, stress: 12, stamina: 4, hp: 1, sleepDebtH: 0 },
  study: { minutes: 45, stress: 0, stamina: 3, hp: 0, sleepDebtH: 0 },
};

/** Pure, side-effect-free preview of a wellbeing action for hover/tooltips. */
export function wellbeingPreview(state, action) {
  const def = WELLBEING_ACTIONS[action];
  if (!def || !state || !state.operator) return null;
  const o = state.operator;
  const stressAfter = clamp(o.stress - def.stress, 0, 100);
  const staminaAfter = clamp(o.stamina + (action === 'study' ? -def.stamina : def.stamina), 0, 100);
  const hpAfter = clamp(o.hp + def.hp, 0, o.maxHp);
  const sleepAfter = Math.max(0, (o.sleepDebtH || 0) - def.sleepDebtH);
  const out = {
    action,
    ok: true,
    minutes: def.minutes,
    hours: def.minutes / 60,
    stressDelta: stressAfter - o.stress,
    staminaDelta: staminaAfter - o.stamina,
    hpDelta: hpAfter - o.hp,
    sleepDelta: sleepAfter - (o.sleepDebtH || 0),
    stressAfter,
    staminaAfter,
    hpAfter,
    sleepAfter,
  };
  if (action === 'study') {
    const avail = studyAvailability(state);
    out.ok = avail.ok;
    out.reason = avail.reason || null;
    out.cooldownMin = avail.cooldownMin || 0;
    out.skillPoints = avail.ok ? 16 : 0;
    out.xp = avail.ok ? 10 : 0;
  }
  return out;
}

/** REST 6H — time passes 6 game hours, then stamina/stress/sleep debt recover.
 *  S41: when a situation pops up mid-rest (crisis / knock / leak / visitor / outpost) the clock
 *  stops at that minute so the popup is shown while the deadline is still live. Recovery is
 *  scaled to the minutes actually rested and the rest is not logged as completed. */
export function rest6h(state, seed) {
  if (state.status !== 'playing') return [];
  const def = WELLBEING_ACTIONS.rest;
  const { events, minutes } = advanceWellbeing(state, seed, def.minutes);
  if (state.status !== 'playing' || minutes === 0) return events;
  const o = state.operator;
  const frac = minutes / def.minutes;
  const part = (v, unit = 1) => Math.round(v * frac * unit) / unit;
  o.stamina = clamp(o.stamina + part(def.stamina), 0, 100);
  o.stress = clamp(o.stress - part(def.stress), 0, 100);
  o.sleepDebtH = Math.max(0, Math.round((o.sleepDebtH - part(def.sleepDebtH, 10)) * 10) / 10);
  o.hp = clamp(o.hp + part(def.hp), 0, o.maxHp);
  o.focus = computeFocus(state);
  if (minutes >= def.minutes) {
    pushAlert(state, events, {
      key: `RESTED:${Math.floor(state.clockMin / 60)}`,
      severity: 'info',
      channel: 'SYSTEM',
      titleKey: 'alert.rested',
      cooldownMin: 0,
    });
  } else {
    events.push({ type: 'toast', code: 'wellbeing_woken', tone: 'warn', params: { m: minutes } });
  }
  return events;
}

/** MEDITATION — 20 game minutes, −12 stress. S41: stops early when something needs the operator. */
export function meditate(state, seed) {
  if (state.status !== 'playing') return [];
  const def = WELLBEING_ACTIONS.meditate;
  const { events, minutes } = advanceWellbeing(state, seed, def.minutes);
  if (state.status !== 'playing' || minutes === 0) return events;
  const o = state.operator;
  const frac = minutes / def.minutes;
  const part = (v) => Math.round(v * frac);
  o.stress = clamp(o.stress - part(def.stress), 0, 100);
  o.stamina = clamp(o.stamina + part(def.stamina), 0, 100);
  o.hp = clamp(o.hp + part(def.hp), 0, o.maxHp);
  o.focus = computeFocus(state);
  if (minutes >= def.minutes) {
    pushAlert(state, events, {
      key: `MEDITATED:${Math.floor(state.clockMin / 60)}`,
      severity: 'info',
      channel: 'SYSTEM',
      titleKey: 'alert.meditated',
      cooldownMin: 0,
    });
  } else {
    events.push({ type: 'toast', code: 'wellbeing_woken', tone: 'warn', params: { m: minutes } });
  }
  return events;
}

/** Manual watering for one growing bed: +12% moisture (cap 84), uses 6 L from the tank. */
export function waterPlot(state, seed, plotId) {
  const plot = state.farm.plots.find((p) => p.id === plotId);
  if (!plot || plot.dead || plot.status !== 'growing') return [];
  if (plot.moisture >= 80) return [{ type: 'toast', code: 'water_full' }];
  const water = state.farm.water;
  if (water.tankL < 6) return [{ type: 'toast', code: 'water_no_water' }];
  const moistureBefore = plot.moisture;
  plot.moisture = clamp(plot.moisture + 12, 0, 84);
  water.tankL = Math.max(0, water.tankL - 6);
  state.operator.stamina = clamp(state.operator.stamina - 1, 0, 100);
  // S17b: feedback event for the real UI (water pour sound + droplets + moisture glide).
  // Pure simulation callers (balance-sim) ignore the event list, so the numbers stay identical.
  return [{ type: 'water', plotId: plot.id, moistureBefore, moistureAfter: plot.moisture, liters: 6 }];
}

/** STUDY SKILL — 45 game minutes, +16 skill points on the lowest-level skill. */
export function studySkill(state, seed) {
  if (state.status !== 'playing') return [];
  const avail = studyAvailability(state);
  if (!avail.ok) return [{ type: 'toast', code: `study_${avail.reason}`, reason: avail.reason }];
  const def = WELLBEING_ACTIONS.study;
  const { events, minutes } = advanceWellbeing(state, seed, def.minutes);
  if (state.status !== 'playing') return events;
  if (minutes < def.minutes) {
    // S41: interrupted by a situation that needs the operator — no skill points, no cooldown.
    events.push({ type: 'toast', code: 'study_interrupted', tone: 'warn' });
    return events;
  }
  const order = ['solar', 'soil', 'cold', 'crisis'];
  const skills = state.operator.skills;
  let key = order[0];
  for (const k of order) {
    if (skills[k].lv < skills[key].lv || (skills[k].lv === skills[key].lv && skills[k].pct < skills[key].pct)) key = k;
  }
  const gained = gainSkill(state, key, 16, events);
  state.operator.stamina = clamp(state.operator.stamina - def.stamina, 0, 100);
  addOperatorXp(state, 10, events);
  state.operator.studyCooldownUntil = state.clockMin + STUDY_COOLDOWN_MIN;
  state.operator.focus = computeFocus(state);
  pushActivity(state, events, {
    key: `STUDIED:${state.clockMin}`,
    kind: 'study',
    titleKey: 'activity.studied',
    titleParams: { skill: key, pct: Math.max(1, Math.round(gained.gainedPct)), lv: skills[key].lv },
  });
  return events;
}
