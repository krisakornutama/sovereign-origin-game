// src/ai.js — Phase 3 local AI Node: real job queue bound to the AI_NODE relay,
// real power / RAM / VRAM draw, and job results that feed the rest of the game.
// Pure logic: no DOM, Node-testable.

import { pushActivity, pushAlert } from './alerts.js';
import { clamp, mix32, round } from './util.js';
import { t, getLang, plotName } from './i18n.js';
import { ruleCapacity } from './rules.js';

export const AI_JOBS = [
  {
    id: 'forecast',
    icon: 'sun',
    nameKey: 'ai.queue.forecast',
    subKey: 'ai.queue.forecastSub',
    durationMin: 60,
    wFactor: 0.45,
    ramGB: 0.4,
    vramGB: 0.4,
    accDelta: 0,
    xp: 8,
    skill: 'solar',
  },
  {
    id: 'diagnose',
    icon: 'farm',
    nameKey: 'ai.queue.diagnose',
    subKey: 'ai.queue.diagnoseSub',
    durationMin: 120,
    wFactor: 0.8,
    ramGB: 0.8,
    vramGB: 0.4,
    accDelta: -0.02,
    xp: 10,
    skill: 'soil',
  },
  {
    id: 'ruleSuggest',
    icon: 'activity',
    nameKey: 'ai.queue.ruleSuggest',
    subKey: 'ai.queue.ruleSuggestSub',
    durationMin: 150,
    wFactor: 0.9,
    ramGB: 1.2,
    vramGB: 0.4,
    accDelta: -0.04,
    xp: 12,
    skill: 'solar',
  },
  {
    id: 'audit',
    icon: 'search',
    nameKey: 'ai.queue.audit',
    subKey: 'ai.queue.auditSub',
    durationMin: 45,
    wFactor: 0.35,
    ramGB: 0.4,
    vramGB: 0.4,
    accDelta: 0.01,
    xp: 6,
    skill: 'crisis',
  },
];

export const MAX_AI_QUEUE = 3;
export const AI_RAM_DEVICE_GB = 12;
export const AI_VRAM_DEVICE_GB = 8.0;

export function getAiJob(id) {
  return AI_JOBS.find((j) => j.id === id) || null;
}

export function defaultAiState(tier) {
  return {
    tier: tier.id,
    label: tier.label,
    vramGB: tier.gameVramGB,
    ramGB: tier.gameRamGB,
    vramMaxGB: AI_VRAM_DEVICE_GB,
    accuracy: tier.gameAccuracy,
    queue: [],
    active: null,
    results: { forecast: null, diagnosis: [], suggestions: [], audit: null },
    lastJob: null,
    reportSeen: null, // S17e: `${jobId}:${clock}` of the last report the player has already seen (no replay after reload)
  };
}

/** Tier row for the selected ai.tier id (kept local so this module has no cycle with simulation). */
export function tierFor(seed, tierId) {
  return (seed.aiTiers || []).find((x) => x.id === tierId) || (seed.aiTiers || [])[0] || null;
}

/** True when the node can actually run inference right now. */
export function aiNodeRunning(state) {
  const relay = state.energy && state.energy.relays && state.energy.relays.AI_NODE;
  const inv = state.energy && state.energy.inverter;
  return !!(relay && relay.on && inv && !inv.blackout);
}

/** Current real resource usage of the AI node (base tier + active job). */
export function aiUsage(state, seed) {
  const ai = state.ai || {};
  const tier = tierFor(seed, ai.tier);
  const running = aiNodeRunning(state);
  const job = ai.active ? getAiJob(ai.active.jobId) : null;
  const basePowerW = tier ? tier.gamePowerW : 280;
  const baseRam = tier ? tier.gameRamGB : 9.6;
  const baseVram = tier ? tier.gameVramGB : 7.6;
  const extraW = job ? Math.round(basePowerW * job.wFactor) : 0;
  const extraRam = job ? job.ramGB : 0;
  const extraVram = job ? job.vramGB : 0;
  const drawW = running ? basePowerW + extraW : 0;
  const ramGB = running ? round(clamp(baseRam + extraRam, 0, AI_RAM_DEVICE_GB), 2) : 0;
  const vramGB = running ? round(clamp(baseVram + extraVram, 0, AI_VRAM_DEVICE_GB), 2) : 0;
  return {
    running,
    tier,
    job,
    basePowerW,
    baseRam,
    baseVram,
    extraW,
    drawW,
    ramGB,
    vramGB,
    ramMaxGB: AI_RAM_DEVICE_GB,
    vramMaxGB: AI_VRAM_DEVICE_GB,
    accuracy: tier ? tier.gameAccuracy : 0.86,
  };
}

/** Watts that the AI_NODE relay should draw this tick (consumed by stepEnergy). */
export function aiNodePowerW(state, seed) {
  return aiUsage(state, seed).drawW;
}

/** Add a job to the queue (or start it immediately when idle). */
export function queueAiJob(state, seed, jobId) {
  const job = getAiJob(jobId);
  if (!job) return { ok: false, reason: 'unknown' };
  const ai = state.ai;
  if (!Array.isArray(ai.queue)) ai.queue = [];
  if (!aiNodeRunning(state)) return { ok: false, reason: 'node_off' };
  if (ai.active || ai.queue.length) {
    if (ai.queue.length + (ai.active ? 1 : 0) >= MAX_AI_QUEUE + 1) return { ok: false, reason: 'full' };
  }
  if (!ai.active) {
    ai.active = { jobId: job.id, remainingMin: job.durationMin, totalMin: job.durationMin, startedClock: state.clockMin };
  } else {
    ai.queue.push({ jobId: job.id, remainingMin: job.durationMin, totalMin: job.durationMin });
  }
  return { ok: true, job };
}

/** Cancel the active job (next queued job starts on the next tick). */
export function cancelAiJob(state) {
  const ai = state.ai;
  if (!ai.active) return { ok: false, reason: 'idle' };
  ai.lastJob = { jobId: ai.active.jobId, status: 'cancelled', clock: state.clockMin };
  ai.active = null;
  return { ok: true };
}

/**
 * S15a: real payoff a job returns when it completes (XP + the result artefact it writes).
 * Pure preview for the queue UI/tests; mirrors completeJob without touching state.
 */
export function aiJobReward(seed, tierId, jobId) {
  const job = getAiJob(jobId);
  if (!job) return null;
  const tier = tierFor(seed, tierId);
  const baseW = tier ? tier.gamePowerW : 280;
  const baseAcc = tier ? tier.gameAccuracy : 0.86;
  return {
    jobId: job.id,
    xp: job.xp,
    durationMin: job.durationMin,
    extraW: Math.round(baseW * job.wFactor),
    ramGB: job.ramGB,
    vramGB: job.vramGB,
    acc: clamp(baseAcc + job.accDelta, 0, 1),
    payoffKey: `ai.payoff.${job.id}`,
  };
}

/**
 * S15a: summarize the last finished/cancelled job for the payoff banner.
 * Returns null before any job has run; never mutates. `count` is the number of result
 * rows the job produced (forecast=1, audit=alerts checked, etc.).
 */
export function aiLastJobSummary(state) {
  const ai = state && state.ai;
  const lj = ai && ai.lastJob;
  if (!lj || !lj.jobId) return null;
  const job = getAiJob(lj.jobId);
  if (!job) return null;
  const cancelled = lj.status === 'cancelled';
  const res = ai.results || {};
  const out = {
    jobId: job.id,
    status: cancelled ? 'cancelled' : 'done',
    clock: Number.isFinite(lj.clock) ? lj.clock : null,
    xp: cancelled ? 0 : job.xp,
    payoffKey: `ai.payoff.${job.id}`,
    count: 0,
  };
  if (cancelled) return out;
  if (job.id === 'forecast' && res.forecast) out.count = 1;
  else if (job.id === 'diagnose') out.count = Array.isArray(res.diagnosis) ? res.diagnosis.length : 0;
  else if (job.id === 'ruleSuggest') out.count = Array.isArray(res.suggestions) ? res.suggestions.length : 0;
  else if (job.id === 'audit' && res.audit) out.count = res.audit.total || 0;
  return out;
}

function pickAtRiskPlots(state) {
  const out = [];
  for (const p of state.farm.plots) {
    if (p.dead || p.status === 'fallow') continue;
    const issues = [];
    if (p.moisture < 35) issues.push('dry');
    else if (p.moisture > 88) issues.push('wet');
    const npk = Math.min(p.n, p.p, p.k);
    if (npk < 20) issues.push('nutrient');
    if (p.health < 55) issues.push('health');
    if (issues.length) out.push({ plotId: p.id, issues, score: issues.length });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}

function buildRuleSuggestion(state, seed) {
  const tier = tierFor(seed, state.ai.tier);
  const baseAcc = tier ? tier.gameAccuracy : 0.86;
  const job = getAiJob('ruleSuggest');
  const acc = clamp(baseAcc + (job ? job.accDelta : 0), 0, 1);
  const suggestions = [];
  const hasRule = (metric, target, type) =>
    state.rules.some((r) => r.conditions && r.conditions.some((c) => c.metric === metric) && r.actions && r.actions.some((a) => a.type === type && (!target || a.target === target)));
  if (state.energy.battery.tempC > 40 && !hasRule('FREEZER_TEMP', null, 'SEND_ALERT')) {
    suggestions.push({
      id: `sug-${state.clockMin}-1`,
      name: { th: 'แจ้งเตือนตู้แช่ร้อน', en: 'Alert when freezer is warm' },
      join: 'AND',
      conditions: [{ metric: 'FREEZER_TEMP', op: '>', value: 8 }],
      actions: [{ type: 'SEND_ALERT', severity: 'warn', channel: 'TELEGRAM' }],
      acc,
    });
  }
  if (state.operator.stress > 55 && !hasRule('STRESS', null, 'SEND_ALERT')) {
    suggestions.push({
      id: `sug-${state.clockMin}-2`,
      name: { th: 'เตือนเมื่อเครียดสูง', en: 'Warn when stress is high' },
      join: 'AND',
      conditions: [{ metric: 'STRESS', op: '>', value: 70 }],
      actions: [{ type: 'SEND_ALERT', severity: 'warn', channel: 'LINE' }],
      acc,
    });
  }
  if (!hasRule('BATT_SOC', 'LIGHTS', 'SHED_LOAD')) {
    suggestions.push({
      id: `sug-${state.clockMin}-3`,
      name: { th: 'ตัดไฟ Lights เมื่อแบตต่ำ', en: 'Shed lights on low battery' },
      join: 'AND',
      conditions: [{ metric: 'BATT_SOC', op: '<', value: 30 }],
      actions: [{ type: 'SHED_LOAD', target: 'LIGHTS' }],
      acc,
    });
  }
  return suggestions.slice(0, 2);
}

/** Finish the active job: compute a real result from current state and emit events. */
function completeJob(state, seed, job, events) {
  const ai = state.ai;
  const clock = state.clockMin;
  const tier = tierFor(seed, state.ai.tier);
  const acc = clamp((tier ? tier.gameAccuracy : 0.86) + job.accDelta, 0, 1);
  ai.results = ai.results || { forecast: null, diagnosis: [], suggestions: [], audit: null };

  let titleKey = 'activity.ai_done';
  if (job.id === 'forecast') {
    const f = state.forecast && state.forecast[0];
    ai.results.forecast = {
      atClock: clock,
      day: f ? f.day : null,
      weather: f ? f.weather : null,
      hiC: f ? f.hiC : null,
      loC: f ? f.loC : null,
      accuracy: acc,
    };
    titleKey = 'activity.ai_forecast';
  } else if (job.id === 'diagnose') {
    ai.results.diagnosis = pickAtRiskPlots(state);
    titleKey = 'activity.ai_diagnose';
  } else if (job.id === 'ruleSuggest') {
    ai.results.suggestions = buildRuleSuggestion(state, seed);
    titleKey = 'activity.ai_suggest';
  } else if (job.id === 'audit') {
    const alerts = state.alerts || [];
    const suppressed = alerts.filter((a) => a.suppressed).length;
    const warns = alerts.filter((a) => a.severity === 'warn').length;
    const crits = alerts.filter((a) => a.severity === 'critical').length;
    ai.results.audit = { atClock: clock, total: alerts.length, suppressed, warns, crits, accuracy: acc };
    titleKey = 'activity.ai_audit';
  }

  ai.lastJob = { jobId: job.id, status: 'done', clock };
  state.stats.aiJobs = (state.stats.aiJobs || 0) + 1;
  state.stats.ruleFires = state.stats.ruleFires || 0;

  // XP + skill on completion (reuse the game's level curve via direct fields to avoid a cycle
  // with simulation.js; addOperatorXp is re-exported through the caller? keep local math).
  const o = state.operator;
  if (o) {
    o.xp = Math.max(0, (o.xp || 0) + (job.xp || 0));
    o.level = Math.floor(o.xp / 200) + 1;
  }

  pushActivity(state, events, {
    key: `AI:${job.id}:${clock}`,
    kind: 'ai',
    titleKey,
    titleParams: { job: job.id, acc: Math.round(acc * 100) },
  });
  pushAlert(state, events, {
    key: `AI_JOB:${job.id}:${Math.floor(clock / 60)}`,
    severity: 'info',
    channel: 'DISCORD',
    titleKey: 'alert.ai_job_done',
    titleParams: { job: job.id },
    source: 'ai',
    cooldownMin: 0,
  });
  ai.active = null;
}

/** Per-minute AI tick: progress the active job only while the node is powered. */
export function stepAi(state, seed, events) {
  const ai = state.ai;
  if (!ai) return;
  if (!Array.isArray(ai.queue)) ai.queue = [];
  // Promote the next queued job when idle
  if (!ai.active && ai.queue.length) {
    const nxt = ai.queue.shift();
    ai.active = { jobId: nxt.jobId, remainingMin: nxt.remainingMin, totalMin: nxt.totalMin, startedClock: state.clockMin };
  }
  if (!ai.active) return;
  if (!aiNodeRunning(state)) return; // relay off or blackout → job pauses, no power drawn
  const job = getAiJob(ai.active.jobId);
  if (!job) {
    ai.active = null;
    return;
  }
  ai.active.remainingMin -= 1;
  if (ai.active.remainingMin <= 0) completeJob(state, seed, job, events);
}

/** Add an AI rule suggestion into the live rule list (from the AI tab button). */
export function suggestionToRule(state, seed, index) {
  const ai = state.ai;
  const list = (ai.results && ai.results.suggestions) || [];
  const sug = list[index];
  if (!sug) return { ok: false, reason: 'missing' };
  return { ok: true, spec: sug, remove: () => list.splice(index, 1) };
}

export function aiJobProgress(state) {
  const a = state.ai && state.ai.active;
  if (!a) return 0;
  return clamp(1 - a.remainingMin / Math.max(1, a.totalMin), 0, 1);
}

/** Deterministic tiny jitter helper for UI that needs stable ids (kept for tests). */
export function aiJobHash(state, jobId) {
  return mix32(state.meta?.worldSeed >>> 0 || 0, (state.clockMin | 0) ^ (jobId ? jobId.length : 0));
}

// ── S17e: AI report card helpers (pure, Node-testable) ────────────────────────
export const AI_REPORT_JOBS = ['forecast', 'diagnose', 'ruleSuggest', 'audit'];
export const AI_REPORT_CUES = { forecast: 'aiForecast', diagnose: 'aiDiagnose', ruleSuggest: 'aiRuleSuggest', audit: 'aiAudit' };

/** Identity of the report for the last finished job: `<jobId>:<clock>`; null when there is none. */
export function aiReportKey(state) {
  const lj = state && state.ai && state.ai.lastJob;
  if (!lj || !lj.jobId || lj.status !== 'done' || !Number.isFinite(lj.clock)) return null;
  if (!AI_REPORT_JOBS.includes(lj.jobId)) return null;
  return `${lj.jobId}:${lj.clock}`;
}

export function isAiReportSeen(state, key) {
  return !!(state && state.ai && key && state.ai.reportSeen === key);
}

export function markAiReportSeen(state, key) {
  if (state && state.ai) state.ai.reportSeen = key || null;
}

function repNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : '–';
}

/**
 * S17e: plain-language narrative for the report card. Every number comes from the live state/result
 * of the job; the text never claims an effect the simulation does not apply (jobs read, they don't act).
 * Returns null for an unknown job id.
 */
export function aiReportNarrative(state, seed, jobId) {
  const job = getAiJob(jobId);
  if (!job || !AI_REPORT_JOBS.includes(jobId)) return null;
  const ai = (state && state.ai) || {};
  const res = ai.results || {};
  const tier = tierFor(seed, ai.tier);
  const acc = Math.round(clamp((tier ? tier.gameAccuracy : 0.86) + job.accDelta, 0, 1) * 100);
  const lines = [];
  const wLabel = (w) => (w ? t(`weather.${w}`) : '–');

  if (jobId === 'forecast') {
    const f = res.forecast || {};
    lines.push(t('ai.report.forecast.l1', { day: f.day ?? '–', weather: wLabel(f.weather), hi: repNum(f.hiC), lo: repNum(f.loC), acc }));
    const fc = state.forecast || [];
    const next = [];
    for (const d of fc) {
      if (next.length >= 2) break;
      if (f.day != null && d.day === f.day) continue;
      next.push(`${t('ai.report.dayShort', { day: d.day })} ${wLabel(d.weather)} ${repNum(d.hiC)}°/${repNum(d.loC)}°`);
    }
    lines.push(next.length ? t('ai.report.forecast.l2', { days: next.join(' · ') }) : t('ai.report.forecast.l2none'));
    const cur = state.weather || {};
    lines.push(t('ai.report.forecast.l3', { t: repNum(cur.tempC), w: wLabel(cur.current) }));
  } else if (jobId === 'diagnose') {
    const plots = ((state.farm && state.farm.plots) || []).filter((p) => !p.dead && p.status !== 'fallow');
    const dry = plots.filter((p) => p.moisture < 35).length;
    const nut = plots.filter((p) => Math.min(p.n, p.p, p.k) < 20).length;
    const hp = plots.filter((p) => p.health < 55).length;
    const diag = Array.isArray(res.diagnosis) ? res.diagnosis : [];
    lines.push(diag.length ? t('ai.report.diag.l1', { n: diag.length, total: plots.length }) : t('ai.report.diag.l1none', { total: plots.length }));
    if (diag.length) {
      const top = diag.slice(0, 3).map((p) => `${plotName(p.plotId, state)} ${(p.issues || []).map((i) => t(`ai.issue.${i}`)).join(', ')}`).join(' · ');
      lines.push(t('ai.report.diag.l2', { list: top }));
    }
    lines.push(t('ai.report.diag.l3', { dry, nut, hp }));
  } else if (jobId === 'ruleSuggest') {
    const sug = Array.isArray(res.suggestions) ? res.suggestions : [];
    const rules = state.rules || [];
    lines.push(sug.length ? t('ai.report.suggest.l1', { n: sug.length, acc }) : t('ai.report.suggest.l1none'));
    for (const s of sug.slice(0, 2)) {
      const nm = s.name && typeof s.name === 'object' ? (getLang() === 'th' ? s.name.th : s.name.en) : String(s.name || '');
      lines.push(t('ai.report.suggest.item', { name: nm }));
    }
    lines.push(t('ai.report.suggest.l3', { used: rules.length, cap: ruleCapacity(state) }));
  } else if (jobId === 'audit') {
    const a = res.audit || {};
    lines.push(t('ai.report.audit.l1', { total: a.total ?? 0, acc }));
    lines.push(t('ai.report.audit.l2', { crits: a.crits ?? 0, warns: a.warns ?? 0 }));
    lines.push(t('ai.report.audit.l3', { suppressed: a.suppressed ?? 0 }));
  }
  return { jobId, nameKey: job.nameKey, icon: job.icon, tier: tier ? tier.label : '–', acc, xp: job.xp, lines };
}

export { round };
