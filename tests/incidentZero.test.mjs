// tests/incidentZero.test.mjs — S6 "Incident Zero" opening demo: arming on a new game,
// live wave preview, real-pipeline resolution, S5 penalties on breached waves, reward on a
// full block, skip, deadline tick, hydration and zero impact on default sims/balance.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INCIDENT_ZERO_DURATION_MIN,
  INCIDENT_ZERO_REWARD_XP,
  INCIDENT_ZERO_WAVES,
  armIncidentZero,
  defaultIncidentState,
  hydrateIncident,
  incidentRealSecondsLeft,
  incidentWavePreview,
  resolveIncidentZero,
  skipIncidentZero,
  stepIncidentZero,
} from '../src/incidentZero.js';
import { stepCyberThreat } from '../src/cyberImpact.js';
import { createInitialState, hydrateState } from '../src/state.js';
import { loadSeed } from '../src/seed.js';
import { stepMinute } from '../src/simulation.js';

const seed = await loadSeed();
const ALL_ON = { waf: true, canonical: true, param: true, rateLimit: true, hmac: true };
const ALL_OFF = { waf: false, canonical: false, param: false, rateLimit: false, hmac: false };

function fresh(opts = {}) {
  const st = createInitialState(seed, opts);
  st.settings.speed = 0;
  return st;
}

test('plain createInitialState is unchanged: idle incident + full defense stack', () => {
  const st = fresh();
  assert.deepEqual(st.incident, defaultIncidentState());
  assert.deepEqual(st.cyber.defenses, ALL_ON);
  assert.equal(st.stats.incidentZeroWins, 0);
  assert.equal(st.stats.incidentZeroLost, 0);
  assert.equal(st.stats.incidentZeroSkipped, 0);
  assert.equal(st.alerts.some((a) => String(a.titleKey).startsWith('alert.incident_zero')), false);
});

test('new-game option arms Incident Zero: active, cold-start defenses, 240-minute deadline, alert', () => {
  const st = fresh({ incidentZero: true });
  assert.equal(st.incident.id, 'incident_zero');
  assert.equal(st.incident.status, 'active');
  assert.equal(st.incident.startedClock, 360);
  assert.equal(st.incident.deadlineClock, 360 + INCIDENT_ZERO_DURATION_MIN);
  assert.deepEqual(st.cyber.defenses, ALL_OFF, 'every defense layer starts off');
  const al = st.alerts[0];
  assert.equal(al.titleKey, 'alert.incident_zero_start');
  assert.equal(al.severity, 'critical');
  assert.equal(al.source, 'cyber');
  assert.equal(INCIDENT_ZERO_WAVES.map((w) => w.attackId).join(','), 'traversal,sqli,forged,burst');
});

test('wave preview maps each wave to the real layer that stops it', () => {
  const allOff = incidentWavePreview(ALL_OFF);
  assert.deepEqual(allOff.map((w) => w.stopped), [false, false, false, false]);
  assert.deepEqual(incidentWavePreview(ALL_ON).map((w) => w.stopped), [true, true, true, true]);
  const one = (id) => {
    const d = { ...ALL_OFF, [id]: true };
    return incidentWavePreview(d).map((w) => w.stopped);
  };
  assert.deepEqual(one('canonical'), [true, false, false, false], 'canonical stops traversal');
  assert.deepEqual(one('waf'), [false, true, false, false], 'WAF stops sqli');
  assert.deepEqual(one('param'), [false, true, false, false], 'parameterization neutralizes sqli');
  assert.deepEqual(one('hmac'), [false, false, true, false], 'HMAC stops the forged command');
  assert.deepEqual(one('rateLimit'), [false, false, false, true], 'rate limit stops the burst');
  const sqli = incidentWavePreview({ ...ALL_OFF, param: true })[1];
  assert.equal(sqli.verdict, 'neutralized');
  assert.equal(sqli.layer, 'param');
});

test('all layers on → INTERCEPT blocks 4/4: reward XP, no losses, won alert + toast', () => {
  const st = fresh({ incidentZero: true });
  Object.assign(st.cyber.defenses, ALL_ON);
  const xp0 = st.operator.xp;
  const dry0 = st.food.kcalDry;
  const water0 = st.farm.water.tankL;
  const relays0 = Object.entries(st.energy.relays).map(([k, r]) => `${k}:${r.on}`).join(',');
  const evs = [];
  const res = resolveIncidentZero(st, seed, evs);
  assert.equal(st.incident.status, 'won');
  assert.equal(st.incident.resolvedClock, st.clockMin);
  assert.equal(res.blockedCount, 4);
  assert.equal(res.total, 4);
  assert.ok(res.waves.every((w) => w.blocked && w.effect === null));
  assert.deepEqual(res.waves.map((w) => w.attackId), ['traversal', 'sqli', 'forged', 'burst']);
  assert.equal(st.operator.xp, xp0 + INCIDENT_ZERO_REWARD_XP);
  assert.equal(st.stats.incidentZeroWins, 1);
  assert.equal(st.stats.incidentZeroLost, 0);
  assert.equal(st.stats.cyberBreaches, 0);
  assert.equal(st.food.kcalDry, dry0);
  assert.equal(st.farm.water.tankL, water0);
  assert.equal(Object.entries(st.energy.relays).map(([k, r]) => `${k}:${r.on}`).join(','), relays0);
  assert.equal(st.crisis.effects.relayRestore.length, 0);
  assert.equal(st.alerts[0].titleKey, 'alert.incident_zero_won');
  assert.deepEqual(st.alerts[0].titleParams, { blocked: 4, total: 4 });
  assert.ok(evs.some((e) => e.type === 'toast' && e.code === 'incident_zero_won' && e.params.blocked === 4 && e.params.total === 4 && e.tone === 'info'));
  assert.ok(evs.some((e) => e.type === 'alert'));
  // resolving twice is a no-op
  assert.equal(resolveIncidentZero(st, seed, []), null);
});

test('all layers off → the attack lands: 4 real S5 penalties, lost alert + toast', () => {
  const st = fresh({ incidentZero: true });
  const dry0 = st.food.kcalDry;
  const water0 = st.farm.water.tankL;
  const stress0 = st.operator.stress;
  const evs = [];
  const res = resolveIncidentZero(st, seed, evs);
  assert.equal(st.incident.status, 'lost');
  assert.equal(res.blockedCount, 0);
  assert.equal(res.total, 4);
  assert.deepEqual(res.waves.map((w) => w.blocked), [false, false, false, false]);
  assert.deepEqual(res.waves.map((w) => w.effect && w.effect.type), ['exfil', 'tamper', 'command', 'flood']);
  assert.equal(st.farm.water.tankL, water0 - res.waves[0].effect.value);
  assert.equal(res.waves[0].effect.value, Math.min(150, water0));
  assert.equal(st.food.kcalDry, dry0 - res.waves[1].effect.value);
  assert.equal(st.cyber.threat.breaches, 4);
  assert.equal(st.stats.cyberBreaches, 4);
  assert.equal(st.stats.incidentZeroLost, 1);
  assert.equal(st.stats.incidentZeroWins, 0);
  assert.ok(Object.values(st.energy.relays).every((r) => r.on === false), 'forged command cuts every ON relay');
  assert.ok(st.crisis.effects.relayRestore.length >= 1);
  assert.ok(st.operator.stress > stress0);
  assert.equal(st.alerts.filter((a) => a.titleKey === 'alert.cyber_breach').length, 4);
  assert.ok(st.alerts.some((a) => a.titleKey === 'alert.incident_zero_lost' && a.titleParams.breach === 4 && a.titleParams.total === 4));
  assert.ok(evs.some((e) => e.type === 'toast' && e.code === 'incident_zero_lost' && e.params.breach === 4 && e.tone === 'warn'));
});

test('partial defense: missing rate limit only → 3/4 blocked, burst alone breaches', () => {
  const st = fresh({ incidentZero: true });
  Object.assign(st.cyber.defenses, ALL_ON, { rateLimit: false });
  const soc0 = st.energy.battery.soc;
  const dry0 = st.food.kcalDry;
  const res = resolveIncidentZero(st, seed, []);
  assert.equal(st.incident.status, 'lost');
  assert.equal(res.blockedCount, 3);
  assert.deepEqual(res.waves.map((w) => w.blocked), [true, true, true, false]);
  assert.equal(res.waves[3].effect.type, 'flood');
  assert.ok(st.energy.battery.soc < soc0);
  assert.equal(st.food.kcalDry, dry0, 'blocked waves leave food untouched');
  assert.equal(st.crisis.effects.relayRestore.length, 0, 'forged wave was blocked by HMAC → relays stay on');
});

test('WAF off + parameterization on still counts the SQLi wave as stopped (neutralized)', () => {
  const st = fresh({ incidentZero: true });
  Object.assign(st.cyber.defenses, ALL_ON, { waf: false, param: true });
  const res = resolveIncidentZero(st, seed, []);
  assert.equal(st.incident.status, 'won');
  assert.equal(res.waves[1].blocked, true);
  assert.equal(res.waves[1].verdict, 'neutralized');
  assert.equal(res.waves[1].layer, 'param');
});

test('skipIncidentZero: no reward, no penalty, defenses stay as they are', () => {
  const st = fresh({ incidentZero: true });
  const dry0 = st.food.kcalDry;
  const xp0 = st.operator.xp;
  assert.equal(skipIncidentZero(st, seed, []), true);
  assert.equal(st.incident.status, 'skipped');
  assert.equal(st.incident.resolvedClock, st.clockMin);
  assert.equal(st.incident.result, null);
  assert.equal(st.stats.incidentZeroSkipped, 1);
  assert.equal(st.food.kcalDry, dry0);
  assert.equal(st.operator.xp, xp0);
  assert.deepEqual(st.cyber.defenses, ALL_OFF);
  assert.equal(skipIncidentZero(st, seed, []), false, 'cannot skip twice');
  assert.equal(resolveIncidentZero(st, seed, []), null, 'cannot intercept after skipping');
});

test('stepIncidentZero + stepMinute: the attack only lands at the deadline, and wins when layers are on', () => {
  // Waiting past the deadline with all layers off → automatic loss with real damage.
  const loss = fresh({ incidentZero: true });
  for (let i = 0; i < INCIDENT_ZERO_DURATION_MIN - 1; i++) stepMinute(loss, seed);
  assert.equal(loss.incident.status, 'active', 'still active one minute before the deadline');
  assert.equal(stepIncidentZero(loss, seed, []), null);
  const evs = [];
  for (let i = 0; i < 8 && loss.incident.status === 'active'; i++) {
    const ev = stepMinute(loss, seed);
    for (const e of ev) evs.push(e);
  }
  assert.equal(loss.incident.status, 'lost');
  assert.equal(loss.stats.incidentZeroLost, 1);
  assert.equal(loss.cyber.threat.breaches, 4);
  assert.ok(evs.some((e) => e.type === 'toast' && e.code === 'incident_zero_lost'));

  // Enabling all layers before the deadline → automatic win, no breach.
  const win = fresh({ incidentZero: true });
  Object.assign(win.cyber.defenses, ALL_ON);
  let guard = 0;
  while (win.incident.status === 'active' && guard < INCIDENT_ZERO_DURATION_MIN + 10) {
    stepMinute(win, seed);
    guard += 1;
  }
  assert.equal(win.incident.status, 'won');
  assert.equal(win.incident.resolvedClock, 360 + INCIDENT_ZERO_DURATION_MIN);
  assert.equal(win.stats.incidentZeroWins, 1);
  assert.equal(win.cyber.threat.breaches, 0);
  assert.equal(win.stats.cyberBreaches, 0);
  assert.equal(win.alerts.some((a) => a.titleKey === 'alert.incident_zero_lost'), false);
  assert.equal(win.alerts.some((a) => a.titleKey === 'alert.incident_zero_won'), true);
});

test('hourly random attacks are paused while Incident Zero is active', () => {
  const st = fresh({ incidentZero: true });
  st.clockMin = 420;
  const r = stepCyberThreat(st, seed, []);
  assert.equal(r, null);
  assert.equal(st.cyber.threat.blocked, 0);
  assert.equal(st.cyber.threat.breaches, 0);
  // once the incident is over (won/lost/skipped) the hourly roll resumes
  skipIncidentZero(st, seed, []);
  let rolled = 0;
  for (let h = 0; h < 48; h++) {
    st.clockMin = 420 + h * 60;
    if (stepCyberThreat(st, seed, [])) rolled += 1;
  }
  assert.ok(rolled >= 1, 'at posture F the hourly roll resumes after the incident ends');
});

test('hydrateIncident: round-trip, old/empty saves idle, hostile data sanitized, active deadline repaired', () => {
  const freshCycle = defaultIncidentState();
  assert.deepEqual(hydrateIncident(undefined), freshCycle);
  assert.deepEqual(hydrateIncident('junk'), freshCycle);
  assert.deepEqual(hydrateIncident({ id: 'other', status: 'won' }), freshCycle);

  const st = fresh({ incidentZero: true });
  Object.assign(st.cyber.defenses, ALL_ON);
  resolveIncidentZero(st, seed, []);
  const round = hydrateIncident(JSON.parse(JSON.stringify(st.incident)));
  assert.deepEqual(round, st.incident);

  const repaired = hydrateIncident({ id: 'incident_zero', status: 'active', startedClock: 400, deadlineClock: null });
  assert.equal(repaired.deadlineClock, 400 + INCIDENT_ZERO_DURATION_MIN);

  const evil = {
    id: 'incident_zero',
    status: 'won',
    startedClock: -4,
    deadlineClock: 1e15,
    resolvedClock: 'x',
    seq: -2,
    result: {
      blockedCount: 99,
      waves: [
        { attackId: 'sqli', blocked: 1, verdict: 'weird', layer: 'x'.repeat(40), code: 'y', effect: { type: 'nope', value: 5 } },
        { attackId: 'bogus', blocked: true },
        { attackId: 'burst', blocked: false, verdict: 'allowed', layer: 'origin', code: 'burst_passed', effect: { type: 'flood', value: 5, extra: 5, detail: 7 } },
      ],
      extra: 'drop',
    },
    junk: true,
  };
  const clean = hydrateIncident(evil);
  assert.equal(clean.startedClock, 0);
  assert.equal(clean.deadlineClock, 1e9);
  assert.equal(clean.resolvedClock, null);
  assert.equal(clean.seq, 0);
  assert.equal(clean.junk, undefined);
  assert.equal(clean.result.total, 2, 'bogus wave removed');
  assert.equal(clean.result.blockedCount, 2, 'clamped to the surviving waves (2)');
  assert.deepEqual(clean.result.waves[0], { attackId: 'sqli', blocked: true, verdict: 'blocked', layer: 'x'.repeat(16), code: 'y', effect: null });
  assert.deepEqual(clean.result.waves[1].effect, { type: 'flood', value: 5, extra: 5, detail: '' });

  const noResult = hydrateIncident({ id: 'incident_zero', status: 'won' });
  assert.equal(noResult.status, 'idle', 'won without a result falls back to idle');
});

test('hydrateState: old saves get an idle incident; an armed active save round-trips intact', () => {
  const st = fresh({ incidentZero: true });
  const raw = JSON.parse(JSON.stringify(st));
  delete raw.incident;
  const old = hydrateState(raw, seed);
  assert.deepEqual(old.incident, defaultIncidentState());
  assert.equal(old.stats.incidentZeroWins, 0);
  const ev = stepMinute(old, seed);
  assert.ok(Array.isArray(ev));

  const round = hydrateState(JSON.parse(JSON.stringify(st)), seed);
  assert.deepEqual(round.incident, st.incident);
  assert.deepEqual(round.cyber.defenses, ALL_OFF);
});

test('real-time helper: 240 game minutes at 1× is ~67 seconds (10-minute demo pacing)', () => {
  assert.equal(incidentRealSecondsLeft(360, 600, 280), 67.2);
  assert.equal(incidentRealSecondsLeft(650, 600, 280), 0);
  const st = fresh({ incidentZero: true });
  assert.equal(armIncidentZero(st, seed, []).status, 'active', 'arm is idempotent-ish: re-arms an active incident');
});

test('default sims (no incidentZero option) never trigger Incident Zero and keep balance numbers', () => {
  const st = fresh();
  for (let i = 0; i < 2 * 1440; i++) stepMinute(st, seed);
  assert.equal(st.incident.status, 'idle');
  assert.equal(st.stats.incidentZeroWins, 0);
  assert.equal(st.stats.incidentZeroLost, 0);
  assert.equal(st.stats.cyberBreaches, 0);
  assert.equal(st.alerts.some((a) => String(a.titleKey).startsWith('alert.incident_zero')), false);
});
