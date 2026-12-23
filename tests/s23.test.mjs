// tests/s23.test.mjs — S23: Cyber Signal Budget. The AI observer summarizes cyber noise
// instead of piling on alerts: one feed-only daily digest at 06:00, at most one near-miss
// warning per ~2 game days, per-cause auto breach alert cooldown (bench + Incident Zero
// waves keep every alert) and an AUTO-monitor propose cooldown. Signal state lives in
// state.cyber.signal (old saves hydrate to the inert default); attack chances, penalties
// and the threat log shape are untouched.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, hydrateState } from '../src/state.js';
import { loadSeed } from '../src/seed.js';
import { defaultCyberState, hydrateCyber } from '../src/cyber.js';
import {
  CYBER_AI_SIGNAL_COOLDOWN,
  CYBER_SIGNAL_DIGEST_AT_MIN,
  CYBER_SIGNAL_EXPOSURE_MIN,
  CYBER_SIGNAL_EXPOSURE_COOLDOWN,
  CYBER_SIGNAL_EXPOSURE_WINDOW_MIN,
  CYBER_SIGNAL_INCIDENT_COOLDOWN,
  CYBER_SIGNAL_INCIDENT_WINDOW_MIN,
  CYBER_SIGNAL_WINDOW_MIN,
  defaultCyberSignalState,
  cyberSignalStatus,
  ensureCyberSignal,
  hydrateCyberSignal,
  incidentGroupsFromLog,
  nearMissOf,
  stepCyberSignal,
  summarizeSignal,
} from '../src/cyberSignal.js';
import { applyCyberBreach, CYBER_ATTACKS } from '../src/cyberImpact.js';
import { setCyberAiMode, stepCyberAi } from '../src/cyberAi.js';
import { stepMinute } from '../src/simulation.js';
import { alertText, getLang, hasKey, setLang, t } from '../src/i18n.js';

const seed = await loadSeed();

function fresh(opts = {}) {
  const st = createInitialState(seed, opts);
  st.settings.speed = 0;
  return st;
}

/** Push a synthetic row into the threat log (newest first, S5 shape). */
function logRow(st, row) {
  st.cyber.threat.log.unshift({ atClock: st.clockMin, source: 'auto', effect: null, ...row });
}

function breach(st, attackId, { clock = null, source = 'auto', events = [] } = {}) {
  if (clock !== null) st.clockMin = clock;
  return applyCyberBreach(st, CYBER_ATTACKS.find((a) => a.id === attackId), { source, events });
}

test('s23: fresh state ships the signal block; old saves hydrate to the inert default', () => {
  const st = fresh();
  assert.deepEqual(st.cyber.signal, defaultCyberSignalState());
  assert.deepEqual(hydrateCyberSignal(undefined), defaultCyberSignalState());
  assert.deepEqual(hydrateCyberSignal('garbage'), defaultCyberSignalState());

  // Legacy cyber block (no signal) → hydrateCyber re-adds the default.
  const legacy = JSON.parse(JSON.stringify(st.cyber));
  delete legacy.signal;
  assert.deepEqual(hydrateCyber(legacy).signal, defaultCyberSignalState());

  // Full state round-trips (same guarantee s15e asserts for the `ai` block).
  assert.deepEqual(hydrateCyber(JSON.parse(JSON.stringify(st.cyber))), st.cyber);
  const raw = JSON.parse(JSON.stringify(st));
  delete raw.cyber.signal;
  assert.deepEqual(hydrateState(raw, seed).cyber.signal, defaultCyberSignalState());

  // ensureCyberSignal self-heals a live state without touching the rest.
  const cyber2 = JSON.parse(JSON.stringify(st.cyber));
  delete cyber2.signal;
  cyber2.defenses.waf = false;
  const sig = ensureCyberSignal(cyber2);
  assert.deepEqual(sig, defaultCyberSignalState());
  assert.equal(cyber2.defenses.waf, false);
  // Hostile values are sanitized in place.
  sig.lastPropose = { attackId: 'evil', atClock: -3 };
  sig.exposureCause = 'nuclear';
  sig.lastDigestBlocked = -9;
  ensureCyberSignal(cyber2);
  assert.equal(cyber2.signal.lastPropose, null);
  assert.equal(cyber2.signal.exposureCause, null);
  assert.equal(cyber2.signal.lastDigestBlocked, 0);
});

test('s23: near-miss counts only real stoppers; parse/origin/unknown never count', () => {
  assert.equal(nearMissOf({ attackId: 'sqli', breached: false, layer: 'waf' }), 'waf');
  assert.equal(nearMissOf({ attackId: 'sqli', breached: false, layer: 'param' }), 'param');
  assert.equal(nearMissOf({ attackId: 'traversal', breached: false, layer: 'canonical' }), 'canonical');
  assert.equal(nearMissOf({ attackId: 'forged', breached: false, layer: 'hmac' }), 'hmac');
  assert.equal(nearMissOf({ attackId: 'burst', breached: false, layer: 'rateLimit' }), 'rateLimit');
  assert.equal(nearMissOf({ attackId: 'xss', breached: false, layer: 'canonical' }), null); // not a stopper of xss
  assert.equal(nearMissOf({ attackId: 'sqli', breached: false, layer: 'parse' }), null);
  assert.equal(nearMissOf({ attackId: 'sqli', breached: true, layer: 'waf' }), null);
  assert.equal(nearMissOf({ attackId: 'bogus', breached: false, layer: 'waf' }), null);
  assert.equal(nearMissOf(null), null);
});

test('s23: summarizeSignal + incident grouping roll the log up by cause + window', () => {
  const st = fresh({ clockMin: 800 });
  logRow(st, { atClock: 780, attackId: 'sqli', breached: false, layer: 'waf', code: 'waf_sqli' });
  logRow(st, { atClock: 760, attackId: 'xss', breached: false, layer: 'waf', code: 'waf_xss' });
  logRow(st, { atClock: 740, attackId: 'sqli', breached: true, layer: 'origin', code: 'ok', effect: { type: 'tamper' } });
  logRow(st, { atClock: 700, attackId: 'sqli', breached: true, layer: 'origin', code: 'ok', effect: { type: 'tamper' } });
  logRow(st, { atClock: 660, attackId: 'sqli', breached: true, layer: 'origin', code: 'ok', effect: { type: 'tamper' } });
  logRow(st, { atClock: 620, attackId: 'xss', breached: false, layer: 'parse', code: 'parse_malformed' });
  const s = summarizeSignal(st.cyber, 800);
  assert.equal(s.blocked, 3); // 2 real-stopper blocks + 1 parse (parse never counts as near-miss)
  assert.equal(s.breaches, 3);
  assert.equal(s.nearMiss, 2);
  assert.equal(s.topCause, 'sqli');
  assert.equal(s.topNearMiss, 'sqli');
  // sqli breaches at 660/700/740 chain into one incident (gaps ≤ 90); nothing else chains.
  assert.deepEqual(s.incidents, [{ attackId: 'sqli', count: 3, from: 660, to: 740 }]);

  // Same rows, but a chain broken by a gap wider than the window splits into two incidents.
  const groups = incidentGroupsFromLog([
    { attackId: 'sqli', breached: true, atClock: 0 },
    { attackId: 'sqli', breached: true, atClock: CYBER_SIGNAL_INCIDENT_WINDOW_MIN },
    { attackId: 'sqli', breached: true, atClock: CYBER_SIGNAL_INCIDENT_WINDOW_MIN * 2 + 1 },
  ]);
  assert.deepEqual(groups, [
    { attackId: 'sqli', count: 2, from: 0, to: CYBER_SIGNAL_INCIDENT_WINDOW_MIN },
    { attackId: 'sqli', count: 1, from: CYBER_SIGNAL_INCIDENT_WINDOW_MIN * 2 + 1, to: CYBER_SIGNAL_INCIDENT_WINDOW_MIN * 2 + 1 },
  ]);
  assert.deepEqual(incidentGroupsFromLog('garbage'), []);

  const status = cyberSignalStatus(st);
  assert.equal(status.blocked, 3);
  assert.equal(status.breaches, 3);
  assert.equal(status.nearMiss, 2);
  assert.equal(status.topCause, 'sqli');
  assert.equal(status.lastDigestClock, null);
});

test('s23: digest fires only at 06:00, rolls up the day, and re-arms the next morning', () => {
  const st = fresh({ clockMin: 1000 });
  st.status = 'playing';
  logRow(st, { attackId: 'sqli', breached: false, layer: 'waf', code: 'waf_sqli' });
  logRow(st, { attackId: 'sqli', breached: false, layer: 'param', code: 'param_bound' });
  logRow(st, { attackId: 'forged', breached: true, layer: 'origin', code: 'ok', effect: { type: 'command' } });
  const quiet = [];
  for (const c of [1001, 1200, 1439, 1440, 1799, 2160 - 1]) {
    st.clockMin = c;
    assert.equal(stepCyberSignal(st, seed, quiet), null);
  }
  assert.equal(st.alerts.length, 0);

  st.clockMin = 1800; // day 2, 06:00
  const evs = [];
  const r = stepCyberSignal(st, seed, evs);
  assert.equal(r.kind, 'digest');
  assert.equal(r.blocked, 2);
  assert.equal(r.breaches, 1);
  assert.equal(r.nearMiss, 2);
  assert.equal(r.topCause, 'forged');
  assert.equal(st.alerts.length, 1);
  const a = st.alerts[0];
  assert.equal(a.titleKey, 'alert.cyber_signal_digest');
  assert.equal(a.severity, 'info');
  assert.equal(a.source, 'cyber_ai');
  assert.equal(a.channel, 'DISCORD');
  assert.equal(a.sent, true);
  assert.equal(a.suppressed, null);
  assert.equal(evs.length, 1);
  assert.equal(st.cyber.signal.lastDigestClock, 1800);
  assert.equal(st.cyber.signal.lastDigestBlocked, 2);
  assert.equal(st.cyber.signal.lastDigestBreaches, 1);
  assert.equal(st.cyber.signal.lastDigestNear, 2);

  // Same morning cannot double-fire; the next 06:00 re-arms (from the last digest).
  st.clockMin = 1801;
  assert.equal(stepCyberSignal(st, seed, []), null);
  assert.equal(st.alerts.length, 1);
  st.clockMin = 3240; // day 3, 06:00
  const r2 = stepCyberSignal(st, seed, []);
  assert.equal(r2.kind, 'digest');
  assert.equal(r2.blocked, 0); // nothing new since the last digest
  assert.equal(st.alerts.length, 2);
});

test('s23: not playing / missing cyber / Incident Zero active keep the signal quiet', () => {
  const st = fresh({ clockMin: 1700 });
  st.status = 'defeat';
  assert.equal(stepCyberSignal(st, seed, []), null);
  assert.equal(stepCyberSignal(null, seed, []), null);
  assert.equal(stepCyberSignal({}, seed, []), null);

  st.status = 'playing';
  st.incident.status = 'active';
  st.cyber.threat.log = [
    { atClock: 1650, attackId: 'sqli', breached: false, layer: 'waf', source: 'auto', effect: null },
    { atClock: 1620, attackId: 'sqli', breached: false, layer: 'waf', source: 'auto', effect: null },
    { atClock: 1590, attackId: 'sqli', breached: false, layer: 'waf', source: 'auto', effect: null },
  ];
  assert.equal(stepCyberSignal(st, seed, []), null); // exposure gated while Incident Zero runs
  st.incident.status = 'idle';
  const r = stepCyberSignal(st, seed, []);
  assert.equal(r.kind, 'exposure');
});

test('s23: near-miss exposure warns once per cooldown and only above the threshold', () => {
  const st = fresh({ clockMin: 2000 });
  st.status = 'playing';
  const mkLog = (n, gap) => {
    st.cyber.threat.log = [];
    for (let i = 0; i < n; i += 1) {
      logRow(st, { atClock: st.clockMin - i * gap, attackId: 'traversal', breached: false, layer: 'canonical', code: 'canonical_traversal' });
    }
  };

  mkLog(CYBER_SIGNAL_EXPOSURE_MIN - 1, 120);
  assert.equal(stepCyberSignal(st, seed, []), null); // 2 near-misses → quiet
  assert.equal(st.alerts.length, 0);

  mkLog(CYBER_SIGNAL_EXPOSURE_MIN, 120);
  const evs = [];
  const r = stepCyberSignal(st, seed, evs);
  assert.equal(r.kind, 'exposure');
  assert.equal(r.attackId, 'traversal');
  assert.equal(r.layer, 'canonical');
  assert.equal(st.alerts.length, 1);
  const a = st.alerts[0];
  assert.equal(a.titleKey, 'alert.cyber_signal_exposure');
  assert.equal(a.severity, 'warn');
  assert.equal(a.source, 'cyber_ai');
  assert.equal(a.channel, 'LINE');
  assert.deepEqual(a.titleParams, { attack: 'traversal', layer: 'canonical', n: CYBER_SIGNAL_EXPOSURE_MIN });

  // Cooldown: more near-misses right after stay quiet for ~2 game days.
  mkLog(CYBER_SIGNAL_EXPOSURE_MIN + 2, 30);
  st.clockMin = 2000 + CYBER_SIGNAL_EXPOSURE_COOLDOWN - 1;
  assert.equal(stepCyberSignal(st, seed, []), null);
  assert.equal(st.alerts.length, 1);
  // Fresh near-misses inside the new window → the warning re-arms after the cooldown.
  st.clockMin = 2000 + CYBER_SIGNAL_EXPOSURE_COOLDOWN;
  mkLog(CYBER_SIGNAL_EXPOSURE_MIN, 60);
  const r2 = stepCyberSignal(st, seed, []);
  assert.equal(r2.kind, 'exposure');
  assert.equal(st.alerts.length, 2);

  // Old near-misses outside the window stop counting.
  st.cyber.signal.lastExposureClock = null;
  st.cyber.threat.log = [{ atClock: st.clockMin - CYBER_SIGNAL_EXPOSURE_WINDOW_MIN - 1, attackId: 'traversal', breached: false, layer: 'canonical', source: 'auto', effect: null }];
  st.cyber.threat.log.push({ atClock: st.clockMin - CYBER_SIGNAL_EXPOSURE_WINDOW_MIN - 10, attackId: 'traversal', breached: false, layer: 'canonical', source: 'auto', effect: null });
  st.cyber.threat.log.push({ atClock: st.clockMin - CYBER_SIGNAL_EXPOSURE_WINDOW_MIN - 20, attackId: 'traversal', breached: false, layer: 'canonical', source: 'auto', effect: null });
  assert.equal(stepCyberSignal(st, seed, []), null);
});

test('s23: auto breach alerts are budgeted per cause; bench + Incident Zero alert every time', () => {
  const st = fresh({ clockMin: 600 });
  st.status = 'playing';

  // First automatic breach of a cause → critical alert (unchanged payload).
  breach(st, 'sqli', { clock: 600, source: 'auto' });
  assert.equal(st.alerts.length, 1);
  assert.equal(st.alerts[0].titleKey, 'alert.cyber_breach');
  assert.equal(st.alerts[0].severity, 'critical');
  assert.equal(st.alerts[0].source, 'cyber');
  assert.equal(st.alerts[0].event_key, 'CYBER_BREACH_AUTO:sqli');

  // Repeat breach of the same cause inside the cooldown: still loses resources and logs,
  // but the alert is suppressed (this is the noise the budget removes).
  const breachesBefore = st.cyber.threat.breaches;
  breach(st, 'sqli', { clock: 700, source: 'auto' });
  assert.equal(st.cyber.threat.breaches, breachesBefore + 1);
  assert.equal(st.alerts.length, 1);

  // A different cause still alerts.
  breach(st, 'forged', { clock: 800, source: 'auto' });
  assert.equal(st.alerts.length, 2);
  assert.equal(st.alerts[0].event_key, 'CYBER_BREACH_AUTO:forged');

  // After the cooldown the same cause alerts again.
  breach(st, 'sqli', { clock: 600 + CYBER_SIGNAL_INCIDENT_COOLDOWN + 1, source: 'auto' });
  assert.equal(st.alerts.length, 3);

  // Bench breaches keep their every-time alert with the per-clock key (QA S5 contract).
  breach(st, 'sqli', { clock: 600 + CYBER_SIGNAL_INCIDENT_COOLDOWN + 2, source: 'bench' });
  breach(st, 'sqli', { clock: 600 + CYBER_SIGNAL_INCIDENT_COOLDOWN + 3, source: 'bench' });
  assert.equal(st.alerts.length, 5);
  assert.equal(st.alerts[0].event_key.startsWith('CYBER_BREACH:'), true);
  assert.equal(st.alerts[1].event_key.startsWith('CYBER_BREACH:'), true);
  assert.equal(st.alerts[0].titleParams.source, 'bench');
  assert.equal(st.alerts[1].titleParams.source, 'bench');

  // Incident Zero waves: scripted waves alert every time even inside the cooldown.
  st.incident.status = 'active';
  breach(st, 'sqli', { clock: 600 + CYBER_SIGNAL_INCIDENT_COOLDOWN + 4, source: 'auto' });
  breach(st, 'sqli', { clock: 600 + CYBER_SIGNAL_INCIDENT_COOLDOWN + 5, source: 'auto' });
  assert.equal(st.alerts.length, 7);
  assert.equal(st.alerts[1].titleParams.source, 'auto');
  st.incident.status = 'idle';
});

test('s23: the AUTO monitor proposes a cause at most once per cooldown; MANUAL stays inert', () => {
  const st = fresh({ clockMin: 600 });
  st.status = 'playing';
  st.cyber.defenses.waf = false;
  st.cyber.defenses.param = false;
  setCyberAiMode(st, 'auto');

  breach(st, 'sqli', { clock: 600, source: 'auto' });
  assert.equal(stepCyberAi(st, seed, []).kind, 'propose');
  assert.deepEqual(st.cyber.signal.lastPropose, { attackId: 'sqli', atClock: 600 });

  // Let the review finish, then turn the layers back OFF (a fresh breach of the same cause).
  st.clockMin = 620;
  assert.equal(stepCyberAi(st, seed, []).kind, 'fix');
  st.cyber.defenses.waf = false;
  st.cyber.defenses.param = false;
  breach(st, 'sqli', { clock: 700, source: 'auto' });
  st.cyber.ai.pending = null;
  assert.equal(stepCyberAi(st, seed, []), null); // budgeted: no new propose for the same cause
  assert.deepEqual(st.cyber.ai.decisions.map((d) => d.kind), ['fix', 'propose']);

  // After the cooldown the monitor proposes again.
  breach(st, 'sqli', { clock: 600 + CYBER_AI_SIGNAL_COOLDOWN, source: 'auto' });
  const r = stepCyberAi(st, seed, []);
  assert.equal(r.kind, 'propose');
  assert.deepEqual(st.cyber.signal.lastPropose, { attackId: 'sqli', atClock: 600 + CYBER_AI_SIGNAL_COOLDOWN });

  // A different cause is never blocked by the sqli cooldown.
  st.cyber.ai.pending = null;
  st.cyber.defenses.hmac = false;
  breach(st, 'forged', { clock: 600 + CYBER_AI_SIGNAL_COOLDOWN + 5, source: 'auto' });
  assert.equal(stepCyberAi(st, seed, []).kind, 'propose');
  assert.equal(st.cyber.ai.pending.attackId, 'forged');

  // MANUAL never writes the propose stamp.
  const m = fresh({ clockMin: 900 });
  m.cyber.defenses.waf = false;
  breach(m, 'sqli', { clock: 900, source: 'auto' });
  assert.equal(stepCyberAi(m, seed, []), null);
  assert.equal(m.cyber.signal.lastPropose, null);
});

test('s23: stepMinute wiring — a day of play emits at most one digest and zero breaches alerts when everything is on', () => {
  const st = fresh({ clockMin: 360 });
  st.status = 'playing';
  st.settings.speed = 0;
  const digests = [];
  const cyberAlerts = [];
  for (let i = 0; i < CYBER_SIGNAL_WINDOW_MIN * 2; i += 1) {
    const before = st.alerts.length;
    stepMinute(st, seed);
    if (st.status !== 'playing') break;
    for (const a of st.alerts.slice(0, st.alerts.length - before)) {
      if (a.titleKey === 'alert.cyber_signal_digest') digests.push(a);
      if (a.source === 'cyber') cyberAlerts.push(a);
    }
  }
  // Full defenses: attacks may be blocked but never breach → zero cyber alerts.
  assert.equal(cyberAlerts.length, 0);
  // Exactly one digest per 06:00 (2 days → 2 digests).
  assert.equal(digests.length, 2);
  assert.deepEqual(digests.map((a) => a.source), ['cyber_ai', 'cyber_ai']);
  assert.ok(st.cyber.signal.lastDigestClock >= CYBER_SIGNAL_WINDOW_MIN + CYBER_SIGNAL_DIGEST_AT_MIN);
});

test('s23: TH/EN copy exists and alertText resolves the signal alerts (no placeholders left)', () => {
  for (const k of [
    'cyber.signal.label', 'cyber.signal.line', 'cyber.signal.tip', 'cyber.signal.tipCause', 'cyber.signal.tipCalm',
    'cyber.signal.digestCause', 'alert.cyber_signal_digest', 'alert.cyber_signal_exposure',
  ]) assert.ok(hasKey(k), `missing i18n key ${k}`);

  const prev = getLang();
  try {
    for (const lang of ['th', 'en']) {
      setLang(lang);
      const digest = alertText(
        { titleKey: 'alert.cyber_signal_digest', titleParams: { blocked: 5, breaches: 1, near: 3, attack: 'sqli' } },
        {}
      );
      assert.ok(!digest.includes('{') && !digest.includes('alert.cyber_signal'), `${lang}: digest left raw`);
      const digestCalm = alertText({ titleKey: 'alert.cyber_signal_digest', titleParams: { blocked: 0, breaches: 0, near: 0, attack: null } }, {});
      assert.ok(!digestCalm.includes('{'), `${lang}: calm digest left a placeholder`);
      const exposure = alertText(
        { titleKey: 'alert.cyber_signal_exposure', titleParams: { attack: 'traversal', layer: 'canonical', n: 3 } },
        {}
      );
      assert.ok(!exposure.includes('{') && !exposure.includes('alert.cyber_signal'), `${lang}: exposure left raw`);
      const line = t('cyber.signal.line', { blocked: 5, breaches: 1, near: 3 });
      assert.ok(!line.includes('{'), `${lang}: signal line left a placeholder`);
      const tip = t('cyber.signal.tip', { blocked: 5, breaches: 1, near: 3, cause: t('cyber.signal.tipCause', { attack: t('cyber.kind.sqli') }) });
      assert.ok(!tip.includes('{'), `${lang}: signal tip left a placeholder`);
    }
  } finally {
    setLang(prev);
  }
});

test('s23: the signal budget leaves the baseline threat/penalty behaviour untouched', () => {
  // Same deterministic hourly roll as S5: full defenses block everything, zero losses.
  const st = fresh({ clockMin: 60 });
  st.status = 'playing';
  const dry0 = st.food.kcalDry;
  for (let h = 0; h < 48; h += 1) {
    st.clockMin = 60 + h * 60;
    const r = stepMinute(st, seed);
    void r;
  }
  assert.equal(st.cyber.threat.breaches, 0);
  assert.equal(st.cyber.threat.loss.kcal, 0); // no cyber loss (operator burn is not cyber)
  assert.equal(st.stats.cyberLossKcal || 0, 0);
  assert.ok(st.food.kcalDry <= dry0 && st.cyber.threat.breaches === 0);
  void dry0;
  assert.equal(defaultCyberState().threat.log.length, 0); // threat shape untouched
});
