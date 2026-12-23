// tests/s15e.test.mjs — S15e: Cyber AI monitor (MANUAL default / opt-in AUTO), plain-language
// alerts, decision log, player override, save hydration and unchanged manual baseline.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, hydrateState } from '../src/state.js';
import { loadSeed } from '../src/seed.js';
import { stepMinute } from '../src/simulation.js';
import {
  CYBER_AI_LOG_MAX,
  CYBER_AI_REVIEW_MIN,
  defaultCyberAiState,
  defaultCyberState,
  hydrateCyber,
  hydrateCyberAi,
} from '../src/cyber.js';
import { CYBER_AI_SIGNAL_COOLDOWN } from '../src/cyberSignal.js';
import { simulateAttack } from '../src/cyberImpact.js';
import { cyberAiStatus, overrideCyberAi, setCyberAiMode, stepCyberAi } from '../src/cyberAi.js';
import { alertText, getLang, hasKey, setLang, t } from '../src/i18n.js';

const seed = await loadSeed();
const ALL_ON = { waf: true, canonical: true, param: true, rateLimit: true, hmac: true };

function fresh(opts = {}) {
  const st = createInitialState(seed, opts);
  st.settings.speed = 0;
  return st;
}

/** Simulate one real breach already recorded by stepCyberThreat (S5 shape). */
function recordBreach(st, attackId = 'sqli', source = 'auto') {
  const atClock = st.clockMin;
  st.cyber.threat.breaches += 1;
  st.cyber.threat.lastBreachClock = atClock;
  st.cyber.threat.log.unshift({
    atClock,
    attackId,
    kind: attackId,
    breached: true,
    layer: 'origin',
    code: 'ok',
    source,
    effect: { type: 'tamper', value: 0, extra: 0, detail: 'test' },
  });
  return atClock;
}

test('s15e: fresh state ships the MANUAL monitor block; old saves hydrate to MANUAL', () => {
  const st = fresh();
  assert.deepEqual(st.cyber.ai, defaultCyberAiState());
  assert.equal(st.cyber.ai.mode, 'manual');
  assert.deepEqual(hydrateCyberAi(undefined), defaultCyberAiState());
  assert.deepEqual(hydrateCyberAi('garbage'), defaultCyberAiState());

  // Saves written before S15e have no `ai` key → MANUAL, zero side effects.
  const legacy = JSON.parse(JSON.stringify(st.cyber));
  delete legacy.ai;
  const restored = hydrateCyber(legacy);
  assert.deepEqual(restored.ai, defaultCyberAiState());
  assert.deepEqual(restored.defenses, JSON.parse(JSON.stringify(legacy.defenses)));

  // Full-state old save (strip ai) → hydrateState re-adds MANUAL.
  const raw = JSON.parse(JSON.stringify(st));
  delete raw.cyber.ai;
  const restoredState = hydrateState(raw);
  assert.equal(restoredState.cyber.ai.mode, 'manual');
  assert.deepEqual(restoredState.cyber.defenses, raw.cyber.defenses);

  // AUTO state round-trips through hydrateCyber.
  setCyberAiMode(st, 'auto');
  assert.deepEqual(hydrateCyber(JSON.parse(JSON.stringify(st.cyber))), st.cyber);
});

test('s15e: hostile / tampered monitor blocks are sanitized', () => {
  const out = hydrateCyberAi(
    {
      mode: 'overclocked',
      seenBreaches: -50,
      pending: { attackId: 'nope', atClock: 1, dueClock: 2, layers: ['waf'] },
      lastFix: { atClock: -1, attackId: 'sqli', layers: ['waf'] },
      decisions: [
        { atClock: 5, kind: 'fix', attackId: 'sqli', layers: ['waf', 'waf', 'bogus'] },
        { atClock: 4, kind: 'bogus', attackId: 'sqli', layers: [] },
        null,
        { atClock: -9, kind: 'propose', attackId: 'evil', layers: 'x' },
      ],
    },
    3
  );
  assert.equal(out.mode, 'manual');
  assert.equal(out.seenBreaches, 0);
  assert.equal(out.pending, null);
  assert.equal(out.lastFix, null);
  assert.deepEqual(out.decisions, [
    { atClock: 5, kind: 'fix', attackId: 'sqli', layers: ['waf'] },
    { atClock: 0, kind: 'propose', attackId: null, layers: [] },
  ]);

  // MANUAL never keeps pending/lastFix, even if a tampered save carries them.
  const manual = hydrateCyberAi({ mode: 'manual', pending: { attackId: 'sqli', atClock: 1, dueClock: 2, layers: ['waf'] }, lastFix: { atClock: 1, attackId: 'sqli', layers: ['waf'] } });
  assert.equal(manual.pending, null);
  assert.equal(manual.lastFix, null);

  // Decision log is capped.
  const many = Array.from({ length: CYBER_AI_LOG_MAX + 10 }, (_, i) => ({ atClock: i, kind: 'propose', attackId: 'sqli', layers: ['waf'] }));
  assert.equal(hydrateCyberAi({ mode: 'auto', decisions: many }).decisions.length, CYBER_AI_LOG_MAX);

  // Pending survives only in AUTO and only with a valid attack + finite clocks.
  const auto = hydrateCyberAi({ mode: 'auto', pending: { attackId: 'sqli', atClock: 100, dueClock: 120, layers: ['param', 'bogus'], source: 'bench' } });
  assert.deepEqual(auto.pending, { attackId: 'sqli', atClock: 100, dueClock: 120, layers: ['param'], source: 'bench' });
  assert.equal(hydrateCyberAi({ mode: 'auto', pending: { attackId: 'sqli', atClock: 100, dueClock: 80, layers: ['waf'] } }).pending, null);
});

test('s15e: MANUAL is inert — breaches never flip a switch, log a decision or send an alert', () => {
  const st = fresh();
  st.cyber.defenses.waf = false;
  st.cyber.defenses.param = false;
  recordBreach(st, 'sqli');
  const alarmsBefore = st.alerts.length;
  const events = [];

  // During the whole review window plus a day of game minutes.
  for (let i = 0; i < CYBER_AI_REVIEW_MIN + 120; i += 1) {
    st.clockMin += 1;
    const r = stepCyberAi(st, seed, events);
    assert.equal(r, null);
  }
  assert.equal(st.cyber.defenses.waf, false);
  assert.equal(st.cyber.defenses.param, false);
  assert.equal(st.cyber.ai.mode, 'manual');
  assert.equal(st.cyber.ai.pending, null);
  assert.equal(st.cyber.ai.lastFix, null);
  assert.deepEqual(st.cyber.ai.decisions, []);
  assert.equal(st.alerts.length, alarmsBefore);
  assert.equal(events.length, 0);

  // Not playing / missing state → still a safe no-op.
  const paused = fresh();
  paused.status = 'defeat';
  recordBreach(paused, 'sqli');
  assert.equal(stepCyberAi(paused, seed, []), null);
  assert.equal(stepCyberAi(null, seed, []), null);
  assert.equal(stepCyberAi({}, seed, []), null);
});

test('s15e: AUTO opens a 20-minute review after a breach, then re-enables exactly the missing stoppers', () => {
  const st = fresh();
  st.clockMin = 600;
  st.cyber.defenses.waf = false;
  st.cyber.defenses.param = false;
  const modeRes = setCyberAiMode(st, 'auto');
  assert.deepEqual({ ok: modeRes.ok, changed: modeRes.changed, mode: modeRes.mode }, { ok: true, changed: true, mode: 'auto' });

  // Switching mode is a pure state change: no alerts, no defense flips.
  assert.equal(st.alerts.length, 0);
  assert.equal(st.cyber.defenses.waf, false);
  assert.equal(st.cyber.defenses.param, false);

  recordBreach(st, 'sqli');
  const events = [];
  const proposed = stepCyberAi(st, seed, events);
  assert.equal(proposed.kind, 'propose');
  assert.deepEqual(proposed.layers, ['waf', 'param']);
  assert.deepEqual(st.cyber.ai.pending, {
    attackId: 'sqli',
    atClock: 600,
    dueClock: 600 + CYBER_AI_REVIEW_MIN,
    layers: ['waf', 'param'],
    source: 'auto',
  });
  assert.deepEqual(st.cyber.ai.decisions[0], { atClock: 600, kind: 'propose', attackId: 'sqli', layers: ['waf', 'param'] });
  // Still hands-off during the review window.
  assert.equal(st.cyber.defenses.waf, false);
  assert.equal(st.cyber.defenses.param, false);
  const a0 = st.alerts[0];
  assert.equal(a0.titleKey, 'alert.cyber_ai_propose');
  assert.equal(a0.severity, 'info');
  assert.equal(a0.channel, 'TELEGRAM');
  assert.equal(a0.source, 'cyber_ai');
  assert.deepEqual(a0.titleParams, { kind: 'sqli', layers: ['waf', 'param'], minutes: CYBER_AI_REVIEW_MIN, source: 'auto' });
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'alert');

  // No new breach, one minute before the deadline → nothing happens.
  st.clockMin = 600 + CYBER_AI_REVIEW_MIN - 1;
  assert.equal(stepCyberAi(st, seed, events), null);
  assert.equal(st.cyber.defenses.waf, false);
  const status = cyberAiStatus(st);
  assert.equal(status.pending.remainingMin, 1);

  // Deadline reached → fix.
  st.clockMin = 600 + CYBER_AI_REVIEW_MIN;
  const fixed = stepCyberAi(st, seed, events);
  assert.equal(fixed.kind, 'fix');
  assert.deepEqual(fixed.layers, ['waf', 'param']);
  assert.equal(st.cyber.defenses.waf, true);
  assert.equal(st.cyber.defenses.param, true);
  assert.equal(st.cyber.defenses.canonical, true);
  assert.equal(st.cyber.defenses.rateLimit, true);
  assert.equal(st.cyber.defenses.hmac, true);
  assert.equal(st.cyber.ai.pending, null);
  assert.deepEqual(st.cyber.ai.lastFix, { atClock: 620, attackId: 'sqli', layers: ['waf', 'param'] });
  assert.deepEqual(st.cyber.ai.decisions[0], { atClock: 620, kind: 'fix', attackId: 'sqli', layers: ['waf', 'param'] });
  const a1 = st.alerts[0];
  assert.equal(a1.titleKey, 'alert.cyber_ai_fix');
  assert.equal(a1.channel, 'TELEGRAM');
  assert.equal(a1.source, 'cyber_ai');
  assert.equal(events.length, 2);

  // The real attack pipeline now blocks SQLi again.
  assert.equal(simulateAttack(st.cyber.defenses, 'sqli').breach, false);
  // And the monitor goes quiet until the next breach.
  assert.equal(stepCyberAi(st, seed, events), null);
  assert.equal(stepCyberAi(st, seed, events), null);

  // Repeated mode set is a no-op.
  assert.deepEqual(setCyberAiMode(st, 'auto'), { ok: true, changed: false, mode: 'auto', pendingCanceled: false });
  assert.deepEqual(setCyberAiMode(st, 'warp'), { ok: false, reason: 'bad_mode' });
});

test('s15e: entering AUTO ignores old breaches; a manual fix before the deadline logs CHECKED (clear)', () => {
  const st = fresh();
  st.cyber.defenses.waf = false;
  // Breach happened while MANUAL.
  recordBreach(st, 'sqli');
  assert.equal(stepCyberAi(st, seed, []), null);
  setCyberAiMode(st, 'auto');
  // The old breach is never re-litigated.
  assert.equal(stepCyberAi(st, seed, []), null);
  assert.equal(st.cyber.ai.pending, null);
  assert.deepEqual(st.cyber.ai.decisions, []);

  // New breach opens a review; player re-enables the layers by hand before the deadline.
  recordBreach(st, 'sqli');
  const proposed = stepCyberAi(st, seed, []);
  assert.equal(proposed.kind, 'propose');
  assert.deepEqual(proposed.layers, ['waf']);

  st.cyber.defenses.waf = true;
  st.clockMin += CYBER_AI_REVIEW_MIN;
  const cleared = stepCyberAi(st, seed, []);
  assert.equal(cleared.kind, 'clear');
  assert.deepEqual(cleared.layers, []);
  assert.equal(st.cyber.ai.pending, null);
  assert.equal(st.cyber.defenses.waf, true);
  assert.deepEqual(st.cyber.ai.lastFix, null);
  assert.deepEqual(st.cyber.ai.decisions[0], { atClock: st.clockMin, kind: 'clear', attackId: 'sqli', layers: [] });
  // `clear` does not add another alert.
  assert.equal(st.alerts.length, 1);
});

test('s15e: OVERRIDE stops the AI, reverts the layers it switched on and hands control back to MANUAL', () => {
  const st = fresh();
  st.clockMin = 900;
  st.cyber.defenses.waf = false;
  st.cyber.defenses.param = false;
  // Not possible while MANUAL.
  assert.equal(overrideCyberAi(st).ok, false);
  assert.equal(st.cyber.ai.mode, 'manual');

  setCyberAiMode(st, 'auto');
  recordBreach(st, 'sqli');
  stepCyberAi(st, seed, []);
  assert.equal(cyberAiStatus(st).pending.layers.join(','), 'waf,param');

  // Override during the review window: pending canceled, no layers were changed yet.
  const early = overrideCyberAi(st);
  assert.equal(early.ok, true);
  assert.equal(st.cyber.ai.mode, 'manual');
  assert.equal(st.cyber.ai.pending, null);
  assert.deepEqual(early.reverted, []);
  assert.equal(st.cyber.defenses.waf, false);
  assert.equal(st.cyber.defenses.param, false);
  assert.equal(st.cyber.ai.decisions[0].kind, 'override');
  assert.deepEqual(st.cyber.ai.decisions[0].layers, []);
  // Now manual again → the monitor is inert.
  assert.equal(stepCyberAi(st, seed, []), null);
  assert.equal(overrideCyberAi(st).ok, false);

  // Second round: let the AI fix, then override. (S23: move past the propose cooldown so
  // the same cause may announce a fresh review — the budget only silences repeats.)
  st.clockMin = 900 + CYBER_AI_SIGNAL_COOLDOWN + 1;
  setCyberAiMode(st, 'auto');
  recordBreach(st, 'sqli');
  stepCyberAi(st, seed, []);
  st.clockMin += CYBER_AI_REVIEW_MIN;
  stepCyberAi(st, seed, []);
  assert.equal(st.cyber.defenses.waf, true);
  assert.equal(st.cyber.defenses.param, true);
  // The player already switched another layer off; override must not touch it.
  st.cyber.defenses.hmac = false;

  const late = overrideCyberAi(st);
  assert.equal(late.ok, true);
  assert.deepEqual(late.layers, ['waf', 'param']);
  assert.equal(st.cyber.ai.mode, 'manual');
  assert.equal(st.cyber.defenses.waf, false);
  assert.equal(st.cyber.defenses.param, false);
  assert.equal(st.cyber.defenses.hmac, false);
  assert.equal(st.cyber.defenses.canonical, true);
  assert.equal(st.cyber.defenses.rateLimit, true);
  assert.equal(st.cyber.ai.lastFix, null);
  assert.deepEqual(st.cyber.ai.decisions[0], { atClock: st.clockMin, kind: 'override', attackId: 'sqli', layers: ['waf', 'param'] });

  // If a layer was already switched off by the player after the fix, override only reverts the
  // ones still ON (never silently re-enables anything else).
  setCyberAiMode(st, 'auto');
  st.cyber.defenses = { ...ALL_ON, hmac: false };
  recordBreach(st, 'forged');
  stepCyberAi(st, seed, []);
  st.clockMin += CYBER_AI_REVIEW_MIN;
  stepCyberAi(st, seed, []);
  assert.equal(st.cyber.defenses.hmac, true);
  st.cyber.defenses.hmac = false; // player flipped it off manually
  const third = overrideCyberAi(st);
  assert.deepEqual(third.reverted, []);
  assert.equal(st.cyber.defenses.hmac, false);
});

test('s15e: switching AUTO → MANUAL cancels a pending review (logged as CANCELED)', () => {
  const st = fresh();
  st.cyber.defenses.waf = false;
  setCyberAiMode(st, 'auto');
  recordBreach(st, 'sqli');
  stepCyberAi(st, seed, []);
  st.clockMin += 5;
  const res = setCyberAiMode(st, 'manual');
  assert.equal(res.ok, true);
  assert.equal(res.changed, true);
  assert.equal(res.pendingCanceled, true);
  assert.equal(st.cyber.ai.pending, null);
  assert.equal(st.cyber.ai.mode, 'manual');
  assert.equal(st.cyber.defenses.waf, false);
  assert.deepEqual(st.cyber.ai.decisions[0], { atClock: st.clockMin, kind: 'cancel', attackId: 'sqli', layers: ['waf'] });
  // Deadline passes with no AI action in MANUAL.
  st.clockMin += CYBER_AI_REVIEW_MIN;
  assert.equal(stepCyberAi(st, seed, []), null);
  assert.equal(st.cyber.defenses.waf, false);
});

test('s15e: AUTO never blames layers that are already ON; unknown attacks are ignored', () => {
  const st = fresh();
  st.cyber.defenses.waf = false;
  setCyberAiMode(st, 'auto');
  // Breach of an attack whose stoppers are ON (e.g. caused by a bench script, not a missing layer).
  st.cyber.threat.breaches += 1;
  st.cyber.threat.log.unshift({ atClock: st.clockMin, attackId: 'sqli', breached: true, source: 'bench' });
  st.cyber.defenses.waf = true;
  st.cyber.defenses.param = true;
  assert.equal(stepCyberAi(st, seed, []), null);
  assert.equal(st.cyber.ai.pending, null);
  assert.equal(st.cyber.ai.seenBreaches, 1);

  // Garbage log entry → nothing.
  st.cyber.threat.breaches += 1;
  st.cyber.threat.log.unshift({ atClock: st.clockMin, attackId: 'bogus', breached: true });
  assert.equal(stepCyberAi(st, seed, []), null);
  assert.equal(st.cyber.ai.pending, null);
});

test('s15e: MANUAL baseline stepMinute is unchanged; AUTO recovers via the real hourly loop', () => {
  // Baseline: same defenses, same seed, same start → identical manual run with or without the
  // monitor code path (AI block stays MANUAL and never fires).
  const run = (auto) => {
    const st = fresh({ clockMin: 360 });
    for (const id of Object.keys(st.cyber.defenses)) st.cyber.defenses[id] = false;
    if (auto) setCyberAiMode(st, 'auto');
    const seen = new Set();
    for (let i = 0; i < 60 * 26 && st.status === 'playing'; i += 1) {
      const ev = stepMinute(st, seed);
      for (const e of ev || []) {
        // S23: the AI observer also emits feed-only signal alerts (digest/exposure); only
        // the real monitor decisions count for this manual-baseline assertion.
        if (e.type === 'alert' && e.alert && e.alert.source === 'cyber_ai' && String(e.alert.titleKey).startsWith('alert.cyber_ai_')) seen.add(e.alert.titleKey);
      }
    }
    return { st, seen };
  };

  const manual = run(false);
  assert.equal(manual.st.cyber.ai.mode, 'manual');
  assert.deepEqual(manual.st.cyber.ai.decisions, []);
  assert.equal(manual.seen.size, 0);
  assert.ok(manual.st.cyber.threat.breaches >= 1, 'all layers off → real breaches occur');
  for (const id of Object.keys(manual.st.cyber.defenses)) {
    assert.equal(manual.st.cyber.defenses[id], false, `MANUAL leaves ${id} exactly as the player set it`);
  }

  const auto = run(true);
  assert.equal(auto.st.cyber.ai.mode, 'auto');
  assert.ok(auto.st.cyber.ai.decisions.length >= 1, 'AUTO logged decisions during the live simulation');
  assert.ok(auto.st.cyber.ai.decisions.some((d) => d.kind === 'fix'), 'AUTO re-enabled at least one missing layer');
  assert.ok(auto.seen.has('alert.cyber_ai_propose') && auto.seen.has('alert.cyber_ai_fix'), 'plain-language alerts reached the event stream');
  assert.ok(Object.values(auto.st.cyber.defenses).some((v) => v === true), 'AUTO restored real protection');
  // The manual run and auto run diverge only because AUTO opted in.
  assert.notDeepEqual(auto.st.cyber.defenses, manual.st.cyber.defenses);
});

test('s15e: TH/EN copy exists and alertText resolves AI alerts in plain language (both languages)', () => {
  const keys = [
    'cyber.ai.aria', 'cyber.ai.title', 'cyber.ai.manual', 'cyber.ai.auto', 'cyber.ai.modeAria',
    'cyber.ai.chipManual', 'cyber.ai.chipAuto', 'cyber.ai.chipPending', 'cyber.ai.override', 'cyber.ai.overrideHint',
    'cyber.ai.logTitle', 'cyber.ai.logEmpty', 'cyber.ai.statusManual', 'cyber.ai.statusAuto', 'cyber.ai.statusPending',
    'cyber.ai.statusFixed', 'cyber.ai.row.propose', 'cyber.ai.row.fix', 'cyber.ai.row.clear',
    'cyber.ai.row.override', 'cyber.ai.row.overrideNone', 'cyber.ai.row.cancel',
    'cyber.ai.tag.propose', 'cyber.ai.tag.fix', 'cyber.ai.tag.clear', 'cyber.ai.tag.override', 'cyber.ai.tag.cancel',
    'alert.cyber_ai_propose', 'alert.cyber_ai_fix',
    'toast.cyber_ai_on', 'toast.cyber_ai_off', 'toast.cyber_ai_override', 'toast.cyber_ai_override_none',
  ];
  for (const k of keys) assert.ok(hasKey(k), `missing i18n key ${k}`);

  const prev = getLang();
  try {
    for (const lang of ['th', 'en']) {
      setLang(lang);
      const layers = [t('cyber.layer.waf'), t('cyber.layer.param')].join(' + ');
      const attack = t('cyber.kind.sqli');
      const propose = alertText({ titleKey: 'alert.cyber_ai_propose', titleParams: { kind: 'sqli', layers: ['waf', 'param'], minutes: 20, source: 'auto' } }, {});
      const fix = alertText({ titleKey: 'alert.cyber_ai_fix', titleParams: { kind: 'sqli', layers: ['waf', 'param'], minutes: 20, source: 'auto' } }, {});
      for (const [txt, raw] of [[propose, 'alert.cyber_ai_propose'], [fix, 'alert.cyber_ai_fix']]) {
        assert.ok(!txt.includes(raw), `${lang}: title key left untranslated`);
        assert.ok(!txt.includes('{'), `${lang}: placeholder left in "${txt}"`);
        assert.ok(txt.includes(attack), `${lang}: attack name missing in "${txt}"`);
        assert.ok(txt.includes(layers), `${lang}: layer names missing in "${txt}"`);
      }
      assert.ok(propose.includes('20'), 'review window minutes shown');
      // Row copy interpolates layers/minutes without leftover placeholders.
      for (const k of ['cyber.ai.row.propose', 'cyber.ai.row.fix', 'cyber.ai.row.override', 'cyber.ai.row.cancel']) {
        const txt = t(k, { layers, min: 20 });
        assert.ok(!txt.includes('{'), `${lang}: placeholder left in ${k}`);
        assert.ok(txt.includes(layers), `${lang}: layer names missing in ${k}`);
      }
      assert.ok(!t('cyber.ai.row.clear').includes('{'));
      assert.ok(!t('cyber.ai.row.overrideNone').includes('{'));
    }
  } finally {
    setLang(prev);
  }
});
