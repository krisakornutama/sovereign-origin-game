// src/rationale.js — S17c: "why?" explainers. Pure, Node-safe: every number is interpolated from the
// live state/seed (backup hour, watchdog cadence, rule-02 thresholds, water tank, AI power/RAM/VRAM,
// rule capacity) so the text can never drift from the real mechanics.

import { t } from './i18n.js';
import { dayOf, fmtHM } from './util.js';
import { aiUsage } from './ai.js';
import { ruleCapacity } from './rules.js';
import { isNeutralSeasonFx, seasonFxFor } from './simulation.js';
import { seasonForDay } from './weather.js';

export const WHY_IDS = ['backup', 'water', 'ainode', 'rules', 'season'];

function num(v, digits = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(digits) : '–';
}

/** Collect the live facts used by every explainer. */
export function whyFacts(state, seed) {
  const C = (seed && seed.constants) || {};
  const ops = state.ops || {};
  const drill = ops.restoreDrill || {};
  const bk = ops.lastBackup || null;
  const rules = state.rules || [];
  const r2 = rules.find((r) => r.id === 'rule-02');
  const conds = (r2 && r2.conditions) || [];
  const acts = (r2 && r2.actions) || [];
  const soil = conds.find((c) => c.metric === 'SOIL_MOISTURE');
  const batt = conds.find((c) => c.metric === 'BATT_SOC');
  const pump = acts.find((a) => a.type === 'SET_RELAY' && a.target === 'WATER_PUMP');
  const plots = (state.farm && state.farm.plots) || [];
  const water = (state.farm && state.farm.water) || {};
  const usage = aiUsage(state, seed);
  const solarLv = state.operator && state.operator.skills && state.operator.skills.solar ? state.operator.skills.solar.lv : 1;
  const bkOk = !!(bk && bk.status === 'OK' && bk.clock != null);
  const bkFailed = !!(bk && bk.status !== 'OK' && bk.status !== 'NONE' && bk.clock != null);
  // S70: current season + its live simulation multipliers (the same table simulation.js applies)
  const seasonDay = dayOf(state.clockMin);
  const seasonId = seasonForDay(seasonDay).id;
  const seasonFx = seasonFxFor(seasonId, seed);
  return {
    backupHour: C.backupHour != null ? C.backupHour : 3,
    watchdogMin: C.watchdogEveryGameMin != null ? C.watchdogEveryGameMin : 60,
    watchdogChecks: ops.watchdogChecks || 0,
    lastWatchdog: ops.lastWatchdogClock == null ? '–' : `D${dayOf(ops.lastWatchdogClock)} ${fmtHM(ops.lastWatchdogClock)}`,
    backupState: bkOk ? 'ok' : bkFailed ? 'failed' : 'none',
    drillVerified: !!drill.verified,
    soilBelow: soil ? NumOr(soil.value, 35) : 35,
    battAbove: batt ? NumOr(batt.value, 40) : 40,
    pumpMin: pump ? NumOr(pump.durationMin, 30) : 30,
    r2On: !!(r2 && r2.on),
    driestPct: plots.length ? Math.min(...plots.map((p) => NumOr(p.moisture, 0))) : 0,
    tankL: NumOr(water.tankL, 0),
    tankCapL: NumOr(water.capacityL, 0),
    aiRunning: !!usage.running,
    aiTier: usage.tier ? usage.tier.label : (state.ai && state.ai.label) || '–',
    aiBaseW: NumOr(usage.basePowerW, 0),
    aiDrawW: NumOr(usage.drawW, 0),
    aiRam: usage.ramGB,
    aiRamMax: usage.ramMaxGB,
    aiVram: usage.vramGB,
    aiVramMax: usage.vramMaxGB,
    solarLv: NumOr(solarLv, 1),
    rulesUsed: rules.length,
    rulesCap: ruleCapacity(state),
    seasonDay,
    seasonId,
    seasonFx,
    seasonNeutral: isNeutralSeasonFx(seasonFx),
  };
}

function NumOr(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

const WHY_TITLE_KEY = { backup: 'backup', water: 'water', ainode: 'ai', rules: 'rules', season: 'season' };

export function whyTitle(id) {
  return t(`why.${WHY_TITLE_KEY[id] || id}.title`);
}

/** Localized explainer lines for one card (empty array for an unknown id). */
export function whyLines(id, state, seed) {
  const f = whyFacts(state, seed);
  if (id === 'backup') {
    const st = f.backupState === 'ok' ? t('why.state.ok') : f.backupState === 'failed' ? t('why.state.failed') : t('why.state.none');
    const dr = f.drillVerified ? t('why.state.verified') : t('why.state.notVerified');
    return [
      t('why.backup.l1', { hour: f.backupHour }),
      t('why.backup.l2', { wd: f.watchdogMin, checks: f.watchdogChecks, lastWd: f.lastWatchdog }),
      t('why.backup.l3'),
      t('why.backup.now', { st, dr }),
    ];
  }
  if (id === 'water') {
    return [
      t('why.water.l1'),
      t('why.water.l2', {
        state: f.r2On ? t('why.state.on') : t('why.state.off'),
        pump: f.pumpMin,
        soil: num(f.soilBelow),
        batt: num(f.battAbove),
      }),
      t('why.water.l3', { dry: num(f.driestPct, 0), tank: f.tankL.toFixed(0), cap: f.tankCapL.toFixed(0) }),
    ];
  }
  if (id === 'ainode') {
    return [
      t('why.ai.l1', {
        tier: f.aiTier,
        baseW: num(f.aiBaseW),
        drawW: num(f.aiDrawW),
        state: f.aiRunning ? t('why.state.running') : t('why.state.paused'),
      }),
      t('why.ai.l2', {
        ram: f.aiRam.toFixed(1),
        ramMax: num(f.aiRamMax),
        vram: f.aiVram.toFixed(1),
        vramMax: num(f.aiVramMax),
      }),
    ];
  }
  if (id === 'rules') {
    return [t('why.rules.l1'), t('why.rules.l2', { lv: f.solarLv, used: f.rulesUsed, cap: f.rulesCap })];
  }
  if (id === 'season') {
    const fx = f.seasonFx;
    const mult = (v) => Number(v).toFixed(2).replace(/0$/, '');
    const signed = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;
    const lines = [
      t('why.season.l1', {
        season: t(`season.${f.seasonId}`),
        day: f.seasonDay,
        solar: mult(fx.solar),
        pct: Math.round(fx.solar * 100),
      }),
      t('why.season.l2', { ambient: signed(fx.ambientC), load: mult(fx.freezerLoad) }),
      t('why.season.l3', { rain: mult(fx.rainWater), dry: mult(fx.soilDry) }),
    ];
    if (f.seasonNeutral) lines.push(t('why.season.l4'));
    return lines;
  }
  return [];
}
