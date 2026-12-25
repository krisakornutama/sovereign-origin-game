// src/ops.js — System Ops: containers, watchdog, 03:00 backup, restore drill (Phase 1 subset)
// Phase 1 models: EMQX brownout on blackout, Vision follows CAMERAS relay, watchdog every
// game hour (Decision D1), daily 03:00 backup (OK / FAILED) and the Restore Drill buff.
// Phase 2 extends this with real Service Crash / DB corruption crisis events.

import { aiUsage } from './ai.js';
import { pushAlert, clearAlert } from './alerts.js';
import { worstContainerStatus } from './rules.js';
import { addOperatorXp, clamp, dayOf, minuteOfDay, round } from './util.js';

export const CONTAINER_ORDER = ['API', 'DB', 'EMQX', 'VISION'];

export function computeRunwayDays(state) {
  const f = state.food;
  return Math.max(0, (f.kcalDry + f.kcalFresh * (1 - f.spoilageRate)) / f.dailyBurnKcal);
}

/** Composite system health 5..100 — drives the bottom strip SYS HEALTH %. */
export function computeSysHealth(state, seed) {
  const C = seed.constants;
  const e = state.energy;
  const f = state.freezer;
  const ops = state.ops;
  let h = 100;
  if (e.inverter.blackout) h -= 22;
  if (f.tempC > C.freezer.criticalC) h -= 14;
  else if (f.tempC > C.freezer.spoilC) h -= 6;
  const worst = worstContainerStatus(state);
  if (worst === 'DOWN') h -= 18;
  else if (worst === 'WARN') h -= 5;
  const runway = computeRunwayDays(state);
  if (runway < C.runwayCriticalDays) h -= 10;
  else if (runway < C.runwayWarnDays) h -= 4;
  if (state.operator.stress > 80) h -= 5;
  if (state.operator.hp < 30) h -= 6;
  if (ops.lastBackup && ops.lastBackup.status === 'FAILED' && ops.lastBackup.day === dayOf(state.clockMin)) h -= 4;
  return clamp(Math.round(h), 5, 100);
}

/** Per-tick ops update. */
export function stepOps(state, seed, events) {
  const C = seed.constants;
  const clock = state.clockMin;
  const minute = minuteOfDay(clock);
  const day = dayOf(clock);
  const ops = state.ops;
  const blackout = state.energy.inverter.blackout;

  // EMQX (MQTT broker) browns out while the inverter is in blackout — the router/UPS only holds ~30 min.
  const wantEmqx = blackout ? 'WARN' : 'OK';
  if (ops.containers.EMQX.status !== wantEmqx) {
    ops.containers.EMQX.status = wantEmqx;
    if (wantEmqx === 'WARN') {
      pushAlert(state, events, {
        key: `EMQX_WARN:${Math.floor(clock / 180)}`,
        severity: 'warn',
        channel: 'DISCORD',
        titleKey: 'alert.emqx_brownout',
        source: 'ops',
        cooldownMin: 0,
      });
    } else {
      pushAlert(state, events, {
        key: `EMQX_OK:${Math.floor(clock / 180)}`,
        severity: 'info',
        channel: 'DISCORD',
        titleKey: 'alert.emqx_restored',
        source: 'ops',
        cooldownMin: 0,
      });
    }
  }

  // Vision AI follows the CAMERAS relay + inverter power
  ops.containers.VISION.status = state.energy.relays.CAMERAS.on && !blackout ? 'ACTIVE' : 'IDLE';

  // Watchdog heartbeat: every game hour (Decision D1)
  if (minute % C.watchdogEveryGameMin === 0) {
    ops.watchdogChecks += 1;
    ops.lastWatchdogClock = clock;
  }

  // 03:00 auto-backup
  if (minute === C.backupHour * 60) {
    const ok = !blackout && ops.containers.DB.status === 'OK';
    // S38: keep why the backup failed so the LIFE card can explain it instead of a bare FAILED.
    const reason = ok ? null : blackout ? 'blackout' : 'db';
    ops.lastBackup = { day, clock, status: ok ? 'OK' : 'FAILED', reason };
    if (ok) {
      pushAlert(state, events, {
        key: `BACKUP_OK:${day}`,
        severity: 'info',
        channel: 'SYSTEM',
        titleKey: 'alert.backup_ok',
        titleParams: { day },
        source: 'ops',
        cooldownMin: 0,
      });
    } else {
      pushAlert(state, events, {
        key: `BACKUP_FAIL:${day}`,
        severity: 'warn',
        channel: 'SYSTEM',
        titleKey: 'alert.backup_failed',
        titleParams: { day },
        source: 'ops',
        cooldownMin: 0,
      });
    }
  }

  if (blackout) ops.downtimeMin += 1;
  ops.uptimePct = round(100 * (1 - ops.downtimeMin / (ops.baseTicks + state.stats.ticks)), 2);
  ops.sysHealthPct = computeSysHealth(state, seed);

  // MEM footprint (MiB) shown in the bottom strip — AI node RAM follows tier + active job
  const usage = aiUsage(state, seed);
  let mem = 372;
  if (usage.running) mem += Math.round(usage.ramGB * 190);
  if (blackout) mem -= 60;
  ops.memMiB = Math.max(120, mem);
}

/**
 * RUN RESTORE DRILL — requires a successful latest backup; unlocks the "Verified Backup" buff.
 * Phase 1: sets the flag + XP. Phase 2: the flag removes the 3-day data-loss penalty on DB crashes.
 */
export function runRestoreDrill(state, seed) {
  const events = [];
  const ops = state.ops;
  const day = dayOf(state.clockMin);
  if (ops.restoreDrill.lastDrillDay === day) {
    events.push({ type: 'toast', code: 'drill_today' });
    return events;
  }
  if (ops.lastBackup.status !== 'OK') {
    // S38: explain the block on screen too (before this only an alert fired, easy to miss).
    const C = seed && seed.constants ? seed.constants : {};
    const backupHour = C.backupHour != null ? C.backupHour : 3;
    const nextDay = state.clockMin % 1440 < backupHour * 60 ? day : day + 1;
    events.push({ type: 'toast', code: 'drill_no_backup', params: { day: nextDay }, tone: 'warn' });
    pushAlert(state, events, {
      key: `DRILL_FAIL:${day}`,
      severity: 'warn',
      channel: 'SYSTEM',
      titleKey: 'alert.drill_failed',
      source: 'ops',
      cooldownMin: 0,
    });
    return events;
  }
  ops.restoreDrill = { lastDrillDay: day, verified: true, lastDrillClock: state.clockMin };
  state.stats.drills += 1;
  addOperatorXp(state, 30, events);
  pushAlert(state, events, {
    key: `DRILL_OK:${day}`,
    severity: 'info',
    channel: 'SYSTEM',
    titleKey: 'alert.drill_ok',
    titleParams: { day },
    source: 'ops',
    cooldownMin: 0,
  });
  return events;
}

/** Clears transient warn alerts tied to ops when conditions recover (used by Phase 2). */
export function clearOpsAlert(state, key) {
  clearAlert(state, key);
}
