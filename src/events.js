// src/events.js — Crisis Event Deck + Phase 2 crisis engine.
// Four core events are wired end-to-end in Phase 2 (Storm Outage, Thermal Spike,
// Service Crash, Battery Thermal Alert). The other four stay declared for the next round.
// Pure logic: no DOM, Node-testable. Effects can be inspected in state.crisis.

import { pushAlert } from './alerts.js';
import { seasonForDay } from './weather.js';
import { addOperatorXp, clamp, dayOf, hourOf, mix32, mulberry32, hash32 } from './util.js';
import { difficultyMods } from './difficulty.js';

export const MAX_CRISIS_QUEUE = 2;
export const MAX_CRISIS_LOG = 20;
export const CRISIS_COOLDOWN_MIN = 1440; // 24 game-hours before the same event can fire again
export const CRISIS_IMPAIRED_MULT = 1.4; // repair/response timers +40% when impaired

export const CRISIS_EVENTS = [
  {
    id: 'storm_outage',
    name: { th: 'พายุตัดไฟ', en: 'Storm Outage' },
    season: ['storm_season', 'monsoon'],
    severity: 'critical',
    durationMin: 90,
    defaultChoice: 'ride',
    trigger: { kind: 'weather', weather: 'STORM', chancePerHour: 0.18 },
    choices: [
      { id: 'shed', label: { th: 'ตัดโหลดทั้งหมดยกเว้นตู้แช่', en: 'Shed everything except freezer' } },
      { id: 'override', label: { th: 'เปิด Manual Override ยืดเวลา', en: 'Hold Manual Override to stretch runtime' } },
      { id: 'ride', label: { th: 'ปล่อยให้ไฟดับ', en: 'Ride the blackout' } },
    ],
  },
  {
    id: 'perimeter_breach',
    name: { th: 'พบการบุกรุกรอบรั้ว', en: 'Perimeter Breach' },
    season: ['dry_heat', 'heat_wave', 'late_monsoon'],
    severity: 'warn',
    durationMin: 60,
    defaultChoice: 'ignore',
    trigger: { kind: 'night', hourFrom: 0, hourTo: 5, minDay: 12, chancePerHour: 0.09 },
    choices: [
      { id: 'lights', label: { th: 'เปิดไฟ floodlight ทั้งคืน', en: 'Floodlights on all night (+80W)' } },
      { id: 'cameras', label: { th: 'ส่องกล้อง + AI ตรวจ', en: 'Sweep cameras + AI vision (+45W)' } },
      { id: 'ignore', label: { th: 'ไม่ทำอะไร', en: 'Ignore the motion' } },
    ],
  },
  {
    id: 'thermal_spike',
    name: { th: 'อุณหภูมิพุ่งฉับพลัน', en: 'Thermal Spike' },
    season: ['heat_wave', 'dry_heat'],
    severity: 'critical',
    durationMin: 90,
    defaultChoice: 'accept',
    trigger: { kind: 'day', hourFrom: 11, hourTo: 16, tempAboveC: 34, minDay: 3, chancePerHour: 0.24 },
    choices: [
      { id: 'cool', label: { th: 'เพิ่มรอบทำความเย็น (120W นาน 3 ชม.)', en: 'Overdrive cooling (120W for 3h)' } },
      { id: 'vent', label: { th: 'ระบายอากาศด้วยมือ', en: 'Ventilate manually' } },
      { id: 'accept', label: { th: 'ยอมรับความเสี่ยง', en: 'Accept the risk' } },
    ],
  },
  {
    id: 'sensor_drift',
    name: { th: 'เซนเซอร์คลาดเคลื่อน', en: 'Sensor Drift' },
    season: ['monsoon', 'early_dry'],
    severity: 'warn',
    durationMin: 60,
    defaultChoice: 'ignore',
    trigger: { kind: 'random', minDay: 2, chancePerHour: 0.05 },
    choices: [
      { id: 'recalibrate', label: { th: 'สอบเทียบใหม่ (ใช้เวลา 45 นาที)', en: 'Recalibrate (takes 45 min)' } },
      { id: 'ignore', label: { th: 'อ่านค่าดิบต่อ', en: 'Keep raw readings' } },
    ],
  },
  {
    id: 'service_crash',
    name: { th: 'บริการล่ม', en: 'Service Crash' },
    season: ['any'],
    severity: 'critical',
    durationMin: 75,
    defaultChoice: 'manual',
    trigger: { kind: 'random', chancePerHour: 0.025 },
    choices: [
      { id: 'restart', label: { th: 'รีสตาร์ตคอนเทนเนอร์', en: 'Restart the container' } },
      { id: 'rollback', label: { th: 'ย้อนกลับจาก backup (ต้องมี Verified)', en: 'Restore from backup (needs Verified)' } },
      { id: 'manual', label: { th: 'ซ่อมมือ (ใช้เวลานานขึ้น แต่ไม่ต้องมี Verified)', en: 'Manual repair (slower, no Verified needed)' } },
    ],
  },
  {
    id: 'supply_freeze',
    name: { th: 'เสบียงถูกตัด', en: 'Supply Freeze' },
    season: ['storm_season', 'late_monsoon'],
    severity: 'warn',
    durationMin: 90,
    defaultChoice: 'ration',
    trigger: { kind: 'random', minDay: 6, chancePerHour: 0.06 },
    choices: [
      { id: 'ration', label: { th: 'ลดปันส่วนอาหาร 7 วัน', en: 'Ration food for 7 days' } },
      { id: 'trade', label: { th: 'แลกอาหารแห้งกับอาหารไก่', en: 'Trade dry stores for feed' } },
      { id: 'forage', label: { th: 'ออกหาอาหารป่า', en: 'Forage outside' } },
    ],
  },
  {
    id: 'blight_outbreak',
    name: { th: 'โรคพืชระบาด', en: 'Blight Outbreak' },
    season: ['monsoon', 'late_monsoon'],
    severity: 'warn',
    durationMin: 75,
    defaultChoice: 'isolate',
    trigger: { kind: 'farm', humidityHigh: true, minDay: 5, chancePerHour: 0.08 },
    choices: [
      { id: 'isolate', label: { th: 'กักแปลงที่ติดเชื้อ', en: 'Isolate the infected bed' } },
      { id: 'compost', label: { th: 'ใช้ปุ๋ยหมักเร่งฟื้นฟู', en: 'Apply compost to boost health' } },
      { id: 'burn', label: { th: 'เผาทำลายพืชที่ติดเชื้อ', en: 'Burn the infected crop' } },
    ],
  },
  {
    id: 'battery_thermal',
    name: { th: 'แบตเตอรี่ร้อนเกิน', en: 'Battery Thermal Alert' },
    season: ['heat_wave'],
    severity: 'critical',
    durationMin: 90,
    defaultChoice: 'ignore',
    trigger: { kind: 'state', batteryTempAboveC: 37, minDay: 4, chancePerHour: 0.28 },
    choices: [
      { id: 'shed', label: { th: 'ตัดโหลดเพื่อลดกระแสไฟ', en: 'Shed load to cut current' } },
      { id: 'shade', label: { th: 'ลดการชาร์จกลางแดด', en: 'Throttle midday charging' } },
      { id: 'ignore', label: { th: 'เฝ้าดูต่อ', en: 'Keep monitoring' } },
    ],
  },
  // S42: a backup that cannot be trusted — rollback is not offered; every path revokes the
  // verified restore drill, so the next service crash can no longer be rolled back either.
  {
    id: 'backup_corrupt',
    name: { th: 'ไฟล์สำรองเสียหาย', en: 'Backup Corrupted' },
    season: ['any'],
    severity: 'critical',
    durationMin: 75,
    defaultChoice: 'rebuild',
    trigger: { kind: 'random', minDay: 14, chancePerHour: 0.012 }, // S43: rare (playtest saw 9 in 16 days at 0.05)
    choices: [
      { id: 'rebuild', label: { th: 'สร้าง backup ใหม่ + ซ่อมมือ (~60 นาที)', en: 'Rebuild backup + manual repair (~60 min)' } },
      { id: 'wipe', label: { th: 'ล้างคอนเทนเนอร์แล้วกู้จาก seed (เร็ว แต่เสียข้อมูล)', en: 'Wipe container and reseed (fast, loses data)' } },
      { id: 'ignore', label: { th: 'ปล่อยไว้ก่อน (คอนเทนเนอร์ล่มนานขึ้น)', en: 'Leave it for now (container stays down longer)' } },
    ],
  },
];

/** All crisis events wired end-to-end (S42 adds backup_corrupt as the 9th). */
export const IMPLEMENTED_EVENTS = new Set([
  'storm_outage',
  'perimeter_breach',
  'thermal_spike',
  'sensor_drift',
  'service_crash',
  'supply_freeze',
  'blight_outbreak',
  'battery_thermal',
  'backup_corrupt',
]);

/** Fresh crisis state (also used by hydrateState for old saves). */
export function defaultCrisisState() {
  return {
    active: null,
    queue: [],
    cooldowns: {},
    log: [],
    effects: {
      relayRestore: [],
      containerRestore: [],
      chargeThrottleUntil: 0,
      coolBoostUntil: 0,
      sensorDriftUntil: 0,
      diet: null,
    },
  };
}

export function getCrisisEvent(id) {
  return CRISIS_EVENTS.find((e) => e.id === id) || null;
}

/** Operator impairment: high stress OR sleep debt over 4h slows repair/response work. */
export function isOperationallyImpaired(state) {
  const o = state && state.operator;
  if (!o) return false;
  return o.stress > 70 || o.sleepDebtH > 4;
}

export function triggerConditionMet(state, ev, clock) {
  const hour = hourOf(clock);
  const day = dayOf(clock);
  const minDay = ev.trigger && ev.trigger.minDay;
  if (minDay && day < minDay) return false;
  const season = seasonForDay(day).id;
  switch (ev.id) {
    case 'storm_outage':
      return state.weather.current === 'STORM';
    case 'thermal_spike':
      return hour >= 11 && hour <= 16 && state.weather.tempC >= 34;
    case 'service_crash':
      return true;
    case 'battery_thermal':
      // S44: use the trigger threshold (lowered 40 → 37°C; a 90-day steward run peaked at 39.4°C, so 40 never fired).
      return state.energy.battery.tempC >= (ev.trigger.batteryTempAboveC ?? 40);
    case 'perimeter_breach':
      return hour >= 0 && hour < 5 && ['dry_heat', 'heat_wave', 'late_monsoon'].includes(season);
    case 'sensor_drift':
      return ['monsoon', 'early_dry'].includes(season);
    case 'supply_freeze':
      return ['storm_season', 'late_monsoon', 'monsoon'].includes(season);
    case 'blight_outbreak': {
      if (!['monsoon', 'late_monsoon', 'storm_season'].includes(season)) return false;
      return state.farm.plots.some((p) => !p.dead && p.status === 'growing');
    }
    case 'backup_corrupt': {
      const b = state.ops && state.ops.lastBackup;
      return !!(b && b.status === 'OK');
    }
    default:
      return false;
  }
}

/** Deterministic target bed for Blight Outbreak (wettest growing bed). */
function pickBlightPlot(state, clock) {
  const growing = state.farm.plots.filter((p) => !p.dead && p.status === 'growing');
  if (!growing.length) return null;
  const s = mix32(state.meta?.worldSeed >>> 0 || 0, mix32(clock, 0xb11647));
  return growing[s % growing.length].id;
}

function rollCrisis(state, ev, clock) {
  const chance = Math.min(1, (ev.trigger?.chancePerHour ?? 0.05) * difficultyMods(state.difficulty).crisis);
  const s = mix32(state.meta?.worldSeed >>> 0 || 0, mix32(clock, hash32(ev.id)));
  return mulberry32(s)() < chance;
}

function pickCrashContainer(state, clock) {
  const s = mix32(state.meta?.worldSeed >>> 0 || 0, mix32(clock, 0x5e471ce));
  const apiDown = state.ops.containers.API.status === 'DOWN';
  const dbDown = state.ops.containers.DB.status === 'DOWN';
  if (apiDown && !dbDown) return 'DB';
  if (dbDown && !apiDown) return 'API';
  return s % 2 === 0 ? 'API' : 'DB';
}

/** Start a crisis immediately (exported for tests / force hooks). */
export function startCrisis(state, seed, id, events, queued) {
  const ev = getCrisisEvent(id);
  const C = state.crisis || (state.crisis = defaultCrisisState());
  if (!ev || !IMPLEMENTED_EVENTS.has(id)) return null;
  const clock = state.clockMin;
  const meta = queued?.meta || {};
  if ((id === 'service_crash' || id === 'backup_corrupt') && !meta.container) meta.container = pickCrashContainer(state, clock);
  if (id === 'blight_outbreak' && !meta.plotId) meta.plotId = pickBlightPlot(state, clock);
  if (id === 'sensor_drift') C.effects.sensorDriftUntil = Math.max(C.effects.sensorDriftUntil || 0, clock + 180);
  const durationMin = queued?.durationMin || ev.durationMin || 60;
  C.active = {
    id,
    startedClock: clock,
    deadlineClock: clock + durationMin,
    defaultChoice: ev.defaultChoice || ev.choices[ev.choices.length - 1].id,
    severity: ev.severity || 'warn',
    meta,
  };
  C.cooldowns[id] = clock + CRISIS_COOLDOWN_MIN;
  if ((id === 'service_crash' || id === 'backup_corrupt') && meta.container) {
    const c = state.ops.containers[meta.container];
    if (c && c.status !== 'DOWN') {
      meta.prevStatus = c.status;
      c.status = 'DOWN';
    }
  }
  if (events) {
    pushAlert(state, events, {
      key: `CRISIS:${id}:${Math.floor(clock / 1440)}`,
      severity: ev.severity === 'critical' ? 'critical' : 'warn',
      channel: 'TELEGRAM',
      titleKey: 'alert.crisis_start',
      titleParams: { event: id },
      source: 'crisis',
      cooldownMin: 0,
    });
  }
  return C.active;
}

/** Put a crisis in the queue (or start it immediately). Capped by MAX_CRISIS_QUEUE. */
function enqueueCrisis(state, seed, id, events) {
  const C = state.crisis || (state.crisis = defaultCrisisState());
  if (C.active) {
    if (C.queue.length >= MAX_CRISIS_QUEUE) return false;
    const entry = { id, meta: {} };
    if (id === 'service_crash' || id === 'backup_corrupt') entry.meta.container = pickCrashContainer(state, state.clockMin);
    if (id === 'blight_outbreak') entry.meta.plotId = pickBlightPlot(state, state.clockMin);
    C.queue.push(entry);
    return true;
  }
  return !!startCrisis(state, seed, id, events, null);
}

/**
 * S44: drop pending crisis relay-restore entries for one relay. Called whenever the relay is
 * commanded by someone else (rule, manual toggle, timed crisis action, leak valve): the forced
 * state is already superseded, so an old restore must not switch it back later (the Day-70
 * storm-outage restore used to resurrect WATER_PUMP ON for hours and drain the battery).
 */
export function clearRelayRestore(state, key) {
  const fx = state && state.crisis && state.crisis.effects;
  if (!fx || !Array.isArray(fx.relayRestore) || !key) return 0;
  const before = fx.relayRestore.length;
  fx.relayRestore = fx.relayRestore.filter((e) => e.key !== key);
  return before - fx.relayRestore.length;
}

/** Force a relay to `on` for durationMin, then restore its previous state. */
function scheduleRelay(state, key, on, durationMin) {
  const r = state.energy.relays[key];
  if (!r) return;
  // S44: a new timed crisis command replaces any older pending restore for the same relay.
  clearRelayRestore(state, key);
  if (r.on === on) return;
  const list = state.crisis.effects.relayRestore;
  list.push({ key, on: r.on, untilClock: state.clockMin + durationMin });
  r.on = on;
}

function pushRestore(state, key, durationMin) {
  scheduleRelay(state, key, false, durationMin);
}

function scheduleContainerRestore(state, name, durationMin) {
  const c = state.ops.containers[name];
  if (!c) return;
  const list = state.crisis.effects.containerRestore;
  const existing = list.find((e) => e.name === name);
  if (existing) {
    existing.untilClock = Math.max(existing.untilClock, state.clockMin + durationMin);
    return;
  }
  state.crisis.effects.containerRestore.push({ name, status: 'OK', untilClock: state.clockMin + durationMin });
}

/** Whether a choice can be picked right now (used by the UI and resolveCrisis). */
export function choiceAvailability(state, active, choiceId) {
  if (!active) return { ok: false, reason: 'none' };
  if (active.id === 'backup_corrupt' && choiceId === 'rollback') return { ok: false, reason: 'no_rollback' };
  if (active.id === 'service_crash' && choiceId === 'rollback') {
    const verified = !!(state.ops.restoreDrill && state.ops.restoreDrill.verified);
    if (!verified) return { ok: false, reason: 'not_verified' };
  }
  if (active.id === 'blight_outbreak' && choiceId === 'compost') {
    const b = state.farm.compost && state.farm.compost.batch;
    if (!b || b.status !== 'ready') return { ok: false, reason: 'no_compost' };
  }
  return { ok: true, reason: null };
}

// ── S15d: numeric consequence tracking for crisis choices ────────────────────
// Snapshot the operator / stock / thermal numbers before applyChoice, diff after, and merge
// with explicit structural notes pushed by applyChoice. The result is stored on the crisis log
// entry and on the resolved alert so the player sees real numbers ("−8 stamina · +6 stress").
const FX_TRACKED = [
  ['hp', (s) => s.operator.hp],
  ['stress', (s) => s.operator.stress],
  ['stamina', (s) => s.operator.stamina],
  ['focus', (s) => s.operator.focus],
  ['xp', (s) => s.operator.xp],
  ['kcalDry', (s) => s.food.kcalDry],
  ['kcalFresh', (s) => s.food.kcalFresh],
  ['feedKg', (s) => s.farm.livestock.feedKg],
  ['batterySoc', (s) => s.energy.battery.soc],
  ['batteryTemp', (s) => s.energy.battery.tempC],
  ['freezerTemp', (s) => s.freezer.tempC],
];

function snapshotFx(state) {
  const out = {};
  for (const [k, fn] of FX_TRACKED) out[k] = Number(fn(state)) || 0;
  return out;
}

function diffFx(before, state) {
  const out = [];
  for (const [k, fn] of FX_TRACKED) {
    const a = Number(fn(state)) || 0;
    let d = a - before[k];
    if (!d) continue;
    d = k === 'xp' || k === 'kcalDry' || k === 'kcalFresh' ? Math.round(d) : Math.round(d * 10) / 10;
    if (d) out.push({ k, v: d });
  }
  return out;
}

function applyChoice(state, seed, ev, active, choice, events, notes = []) {
  const clock = state.clockMin;
  const C = state.crisis;
  const impaired = isOperationallyImpaired(state);
  const mul = impaired ? CRISIS_IMPAIRED_MULT : 1;

  if (ev.id === 'storm_outage') {
    if (choice === 'shed') {
      for (const key of ['AI_NODE', 'LIGHTS', 'WATER_PUMP']) pushRestore(state, key, 180);
      notes.push({ code: 'relays_off', keys: ['AI_NODE', 'LIGHTS', 'WATER_PUMP'], min: 180 });
    } else if (choice === 'override') {
      state.energy.inverter.manualOverride = true;
      notes.push({ code: 'override_on' });
      pushAlert(state, events, {
        key: `OVERRIDE_ON:${clock}`,
        severity: 'warn',
        channel: 'SYSTEM',
        titleKey: 'alert.override_on',
        titleParams: { soc: Math.round(state.energy.battery.soc) },
        source: 'crisis',
        cooldownMin: 0,
      });
    }
    return;
  }

  if (ev.id === 'thermal_spike') {
    if (choice === 'cool') {
      C.effects.coolBoostUntil = clock + 180;
      notes.push({ code: 'cool_boost', min: 180 });
    } else if (choice === 'vent') {
      state.freezer.tempC = clamp(state.freezer.tempC - 2, -2, 45);
      state.energy.battery.tempC = clamp(state.energy.battery.tempC - 2, 5, 70);
      state.operator.stamina = clamp(state.operator.stamina - 2, 0, 100);
    }
    return;
  }

  if (ev.id === 'service_crash') {
    const name = active.meta.container;
    if (choice === 'rollback') {
      const c = state.ops.containers[name];
      if (c) c.status = 'OK';
      C.effects.containerRestore = C.effects.containerRestore.filter((e) => e.name !== name);
      // S42: rollback is fast but no longer free — it costs stress and gives no XP.
      state.operator.stress = clamp(state.operator.stress + 4, 0, 100);
      notes.push({ code: 'container_ok', name });
      return;
    }
    const base = choice === 'restart' ? 45 : 90; // manual repair is slower but always available
    const mins = Math.round(base * mul);
    scheduleContainerRestore(state, name, mins);
    notes.push({ code: 'container_restore', name, min: mins, slow: mul > 1 });
    if (choice === 'restart') {
      state.operator.stress = clamp(state.operator.stress + 3, 0, 100);
    } else {
      state.operator.stamina = clamp(state.operator.stamina - 8, 0, 100);
      state.operator.stress = clamp(state.operator.stress + 6, 0, 100);
      state.operator.focus = clamp(state.operator.focus - 2, 5, 100);
    }
    return;
  }

  // S42: backup corruption cannot be rolled back. Every path revokes the verified restore drill.
  if (ev.id === 'backup_corrupt') {
    const name = active.meta.container;
    const revoke = () => {
      // S43: only report a revocation when something verified was actually revoked.
      const wasVerified = !!(state.ops && state.ops.restoreDrill && state.ops.restoreDrill.verified);
      if (state.ops && state.ops.restoreDrill) state.ops.restoreDrill.verified = false;
      if (wasVerified) notes.push({ code: 'backup_revoked' });
    };
    if (choice === 'wipe') {
      const c = state.ops.containers[name];
      if (c) c.status = 'OK';
      C.effects.containerRestore = C.effects.containerRestore.filter((e) => e.name !== name);
      state.food.kcalDry = Math.max(0, state.food.kcalDry - 2000);
      state.operator.stress = clamp(state.operator.stress + 8, 0, 100);
      revoke();
      notes.push({ code: 'container_ok', name });
      notes.push({ code: 'history_lost' });
      return;
    }
    const mins = Math.round((choice === 'ignore' ? 180 : 60) * mul);
    scheduleContainerRestore(state, name, mins);
    state.operator.stress = clamp(state.operator.stress + (choice === 'ignore' ? 10 : 4), 0, 100);
    state.operator.stamina = clamp(state.operator.stamina - 6, 0, 100);
    revoke();
    notes.push({ code: 'container_restore', name, min: mins, slow: mul > 1 });
    return;
  }

  if (ev.id === 'battery_thermal') {
    if (choice === 'shed') {
      for (const key of ['AI_NODE', 'WATER_PUMP', 'LIGHTS']) pushRestore(state, key, 180);
      notes.push({ code: 'relays_off', keys: ['AI_NODE', 'WATER_PUMP', 'LIGHTS'], min: 180 });
    } else if (choice === 'shade') {
      C.effects.chargeThrottleUntil = clock + 240;
      state.energy.battery.tempC = clamp(state.energy.battery.tempC - 2, 5, 70);
      notes.push({ code: 'charge_throttle', min: 240 });
    }
    return;
  }

  if (ev.id === 'perimeter_breach') {
    if (choice === 'lights') {
      scheduleRelay(state, 'LIGHTS', true, 240);
      notes.push({ code: 'relay_on', key: 'LIGHTS', min: 240 });
    } else if (choice === 'cameras') {
      scheduleRelay(state, 'CAMERAS', true, 240);
      state.operator.stamina = clamp(state.operator.stamina - 1, 0, 100);
      notes.push({ code: 'relay_on', key: 'CAMERAS', min: 240 });
    }
    return;
  }

  if (ev.id === 'sensor_drift') {
    if (choice === 'recalibrate') {
      C.effects.sensorDriftUntil = 0;
      state.operator.stamina = clamp(state.operator.stamina - 2, 0, 100);
      addOperatorXp(state, 8, events);
      notes.push({ code: 'sensor_fixed' });
    }
    return;
  }

  if (ev.id === 'supply_freeze') {
    if (choice === 'ration') {
      const existing = C.effects.diet;
      if (existing && existing.untilClock > clock) {
        existing.untilClock = clock + 7 * 1440;
      } else {
        C.effects.diet = { untilClock: clock + 7 * 1440, kcal: state.food.dailyBurnKcal };
        state.food.dailyBurnKcal = Math.round(state.food.dailyBurnKcal * 0.85);
      }
      state.operator.stress = clamp(state.operator.stress + 4, 0, 100);
      notes.push({ code: 'diet', pct: 15, days: 7 });
    } else if (choice === 'trade') {
      const L = state.farm.livestock;
      state.food.kcalDry = Math.max(0, state.food.kcalDry - 2000);
      L.feedKg = Math.min(L.feedMaxKg, L.feedKg + 8);
    } else if (choice === 'forage') {
      state.food.kcalDry += 3600;
      state.operator.stamina = clamp(state.operator.stamina - 18, 0, 100);
      state.operator.stress = clamp(state.operator.stress + 8, 0, 100);
      state.operator.focus = clamp(state.operator.focus - 4, 5, 100);
    }
    return;
  }

  if (ev.id === 'blight_outbreak') {
    const plot = state.farm.plots.find((p) => p.id === active.meta.plotId);
    if (choice === 'isolate') {
      if (plot && !plot.dead) plot.health = clamp(plot.health - 6, 0, 100);
      state.operator.stamina = clamp(state.operator.stamina - 3, 0, 100);
      notes.push({ code: 'plot_isolated' });
    } else if (choice === 'compost') {
      if (plot && !plot.dead) {
        plot.n = Math.min(100, plot.n + 10);
        plot.p = Math.min(100, plot.p + 10);
        plot.k = Math.min(100, plot.k + 10);
        plot.health = Math.min(100, plot.health + 8);
      }
      state.farm.compost.batch = null;
      state.stats.compostApplied = (state.stats.compostApplied || 0) + 1;
      notes.push({ code: 'compost_used' });
    } else if (choice === 'burn') {
      if (plot) {
        plot.status = 'fallow';
        plot.dead = false;
        plot.growth = 0;
        plot.health = 70;
        plot.harvestedClock = clock;
      }
      state.stats.cropsLost = (state.stats.cropsLost || 0) + 1;
      notes.push({ code: 'plot_burned' });
    }
  }
}

/**
 * Resolve the active crisis with a player choice (or the fallback on timeout).
 * Returns { ok, choice, events } and never leaves the run locked.
 */
export function resolveCrisis(state, seed, choiceId, opts = {}) {
  const events = [];
  const C = state && state.crisis;
  const active = C && C.active;
  if (!active) return { ok: false, reason: 'none', choice: null, events };
  const ev = getCrisisEvent(active.id);
  if (!ev) {
    C.active = null;
    return { ok: false, reason: 'unknown', choice: null, events };
  }
  // S42: backup_corrupt has no rollback path — reject the attempt instead of falling back.
  if (active.id === 'backup_corrupt' && choiceId === 'rollback') return { ok: false, reason: 'no_rollback', choice: null, events };
  const valid = (ev.choices || []).map((c) => c.id);
  let choice = valid.includes(choiceId) ? choiceId : active.defaultChoice;
  const avail = choiceAvailability(state, active, choice);
  if (!avail.ok) {
    if (!opts.timeout) return { ok: false, reason: avail.reason, choice: null, events };
    choice = active.defaultChoice;
    if (!choiceAvailability(state, active, choice).ok) choice = 'manual';
  }
  const clock = state.clockMin;
  const fxBefore = snapshotFx(state);
  const fxNotes = [];
  applyChoice(state, seed, ev, active, choice, events, fxNotes);
  const fxEffects = [...diffFx(fxBefore, state), ...fxNotes];
  C.log.unshift({
    id: `${active.id}@${active.startedClock}#${choice}`,
    event: active.id,
    choice,
    startedClock: active.startedClock,
    resolvedClock: clock,
    timeout: !!opts.timeout,
    container: active.meta?.container || null,
    plotId: active.meta?.plotId || null,
    effects: fxEffects,
  });
  if (C.log.length > MAX_CRISIS_LOG) C.log.length = MAX_CRISIS_LOG;
  C.active = null;
  pushAlert(state, events, {
    key: `CRISIS_DONE:${active.id}:${clock}`,
    severity: 'info',
    channel: 'SYSTEM',
    titleKey: opts.timeout ? 'alert.crisis_timeout' : 'alert.crisis_resolved',
    titleParams: { event: active.id, choice, effects: fxEffects },
    source: 'crisis',
    cooldownMin: 0,
  });
  state.stats.crises = (state.stats.crises || 0) + 1;
  if (!opts.timeout) state.stats.crisesHandled = (state.stats.crisesHandled || 0) + 1; // S42 (milestone/contracts)
  return { ok: true, choice, events };
}

/** Per-minute crisis tick: expiry of timed effects, timeout of the active crisis, hourly roll. */
export function stepEvents(state, seed, events) {
  const C = state.crisis || (state.crisis = defaultCrisisState());
  const clock = state.clockMin;
  const fx = C.effects || (C.effects = defaultCrisisState().effects);

  // 1) expired relay / container restores
  if (Array.isArray(fx.relayRestore) && fx.relayRestore.length) {
    fx.relayRestore = fx.relayRestore.filter((e) => {
      if (e.untilClock > clock) return true;
      const r = state.energy.relays[e.key];
      if (r && e.on !== undefined) r.on = !!e.on;
      return false;
    });
  }
  if (Array.isArray(fx.containerRestore) && fx.containerRestore.length) {
    fx.containerRestore = fx.containerRestore.filter((e) => {
      if (e.untilClock > clock) return true;
      const c = state.ops.containers[e.name];
      if (c) c.status = e.status || 'OK';
      return false;
    });
  }

  // 2) active crisis timeout → fallback choice
  if (C.active && clock >= C.active.deadlineClock) {
    const res = resolveCrisis(state, seed, C.active.defaultChoice, { timeout: true });
    for (const e of res.events) if (events) events.push(e);
  }

  // 2b) restore the normal diet after a rationing period ends
  if (fx.diet && clock >= fx.diet.untilClock) {
    if (Number.isFinite(fx.diet.kcal)) state.food.dailyBurnKcal = fx.diet.kcal;
    fx.diet = null;
  }

  // 3) promote the next queued incident when idle
  if (!C.active && Array.isArray(C.queue) && C.queue.length) {
    const next = C.queue.shift();
    startCrisis(state, seed, next.id, events, next);
  }

  // 4) hourly trigger roll (deterministic; at most one event per hour)
  if (clock % 60 === 0 && !C.active && C.queue.length < MAX_CRISIS_QUEUE) {
    for (const ev of CRISIS_EVENTS) {
      if (!IMPLEMENTED_EVENTS.has(ev.id)) continue;
      if ((C.cooldowns[ev.id] || 0) > clock) continue;
      if (!triggerConditionMet(state, ev, clock)) continue;
      if (!rollCrisis(state, ev, clock)) continue;
      enqueueCrisis(state, seed, ev.id, events);
      break;
    }
  }
  return C.active;
}
