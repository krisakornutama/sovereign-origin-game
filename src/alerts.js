// src/alerts.js — alert fanout log modelled after sovereign-origin `AlertEvent`
// shape: { id, created_at, severity, event_key, title, detail, sent, suppressed, source }
// In the game `created_at` is the absolute game clock (minutes) and title/detail are
// i18n keys + params (translated at render time).

export const MAX_ALERTS = 40;
export const MAX_ACTIVITY = 40;

/** Activity / Study Log entries live outside the alert fanout. */
export function pushActivity(state, events, opts) {
  const { key, kind = 'study', titleKey, titleParams = {} } = opts;
  if (!Array.isArray(state.activityLog)) state.activityLog = [];
  const clock = state.clockMin;
  const entry = {
    id: `${key}@${clock}#${state.activityLog.length}`,
    created_at: clock,
    kind,
    event_key: key,
    titleKey,
    titleParams,
  };
  state.activityLog.unshift(entry);
  if (state.activityLog.length > MAX_ACTIVITY) state.activityLog.length = MAX_ACTIVITY;
  if (events) events.push({ type: 'activity', activity: entry });
  return entry;
}

/** True for skill-training entries; these are never real alerts (also filters legacy saves). */
export function isTrainingAlert(alert) {
  if (!alert) return false;
  return alert.source === 'training' || alert.titleKey === 'alert.studied' || String(alert.event_key || '').startsWith('STUDIED:');
}

/** Real alerts only: system, farm and crisis notifications for COMMAND feed / WAR-ROOM. */
export function alertFeedAlerts(state) {
  return (state?.alerts || []).filter((a) => !isTrainingAlert(a));
}

/** Default fanout channel by severity (mirrors the WAR-ROOM mockup: TELEGRAM / LINE / DISCORD). */
export function defaultChannel(severity) {
  if (severity === 'critical') return 'TELEGRAM';
  if (severity === 'warn') return 'LINE';
  return 'DISCORD';
}

/**
 * Push an alert into state.alerts with event_key dedupe/cooldown semantics.
 * Returns the alert object or null when suppressed by cooldown.
 */
export function pushAlert(state, events, opts) {
  const {
    key,
    severity = 'info',
    channel,
    titleKey,
    titleParams = {},
    source = 'sim',
    cooldownMin = 60,
    force = false,
  } = opts;
  const clock = state.clockMin;
  let st = state.alertState[key];
  if (!st) {
    st = { lastSentClock: -1e9, active: false };
    state.alertState[key] = st;
  }
  if (!force && st.active && clock - st.lastSentClock < cooldownMin) return null;
  st.active = true;
  st.lastSentClock = clock;

  const mqttDown = state.ops && state.ops.containers && state.ops.containers.EMQX
    ? state.ops.containers.EMQX.status === 'DOWN'
    : false;
  const alert = {
    id: `${key}@${clock}#${state.stats.alertsSent}`,
    created_at: clock,
    severity,
    event_key: key,
    titleKey,
    titleParams,
    channel: channel || defaultChannel(severity),
    sent: force ? true : !mqttDown,
    suppressed: force ? null : mqttDown ? 'mqtt_down' : null,
    source,
  };
  state.alerts.unshift(alert);
  if (state.alerts.length > MAX_ALERTS) state.alerts.length = MAX_ALERTS;
  state.stats.alertsSent += 1;
  if (events) events.push({ type: 'alert', alert });
  return alert;
}

/** Mark the condition behind an event_key as cleared, so the next occurrence alerts immediately. */
export function clearAlert(state, key) {
  const st = state.alertState[key];
  if (st) st.active = false;
}

/** True while the condition was seen within maxAgeMin game minutes. */
export function isAlertActive(state, key, maxAgeMin = 360) {
  const st = state.alertState[key];
  return !!(st && st.active && state.clockMin - st.lastSentClock <= maxAgeMin);
}

/** Count of currently latched warn/critical alert keys (for badges / sys health). */
export function activeAlertKeys(state, maxAgeMin = 240) {
  const out = [];
  for (const [key, st] of Object.entries(state.alertState)) {
    if (st.active && state.clockMin - st.lastSentClock <= maxAgeMin) out.push(key);
  }
  return out;
}

/** Normalise a severity label from the seed ('warning' -> 'warn'). */
export function normSeverity(s) {
  if (s === 'warning' || s === 'warn') return 'warn';
  if (s === 'critical') return 'critical';
  return 'info';
}
