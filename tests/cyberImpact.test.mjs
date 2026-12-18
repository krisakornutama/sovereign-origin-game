// tests/cyberImpact.test.mjs — S5: cyber-defense consequences are real game state changes.
// Covers: risk curve, sync attack assessment (mirrors the real pipeline), penalty engine
// (food / water / stress / relays / containers / battery), bench breaches, hourly
// deterministic background attacks, save hydration and no-regression with full defenses.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CYBER_ATTACKS,
  CYBER_BASE_RISK,
  CYBER_EXPOSURE_RISK,
  applyBenchBreach,
  applyCyberBreach,
  attackChancePerHour,
  benchBreachAttack,
  cyberRisk,
  simulateAttack,
  stepCyberThreat,
} from '../src/cyberImpact.js';
import {
  CYBER_ATTACK_IDS,
  CYBER_EFFECT_TYPES,
  CYBER_THREAT_LOG_MAX,
  COMMAND_PATH,
  defaultCyberState,
  hydrateCyber,
  presetRaw,
} from '../src/cyber.js';
import { createInitialState, hydrateState } from '../src/state.js';
import { loadSeed } from '../src/seed.js';
import { stepMinute } from '../src/simulation.js';
import { defaultCrisisState } from '../src/events.js';
import { alertText } from '../src/i18n.js';

const seed = await loadSeed();
const ALL_ON = { waf: true, canonical: true, param: true, rateLimit: true, hmac: true };
const ALL_OFF = { waf: false, canonical: false, param: false, rateLimit: false, hmac: false };

function fresh(opts = {}) {
  const st = createInitialState(seed, opts);
  st.settings.speed = 0;
  return st;
}
function freshCyber(defenses) {
  const c = defaultCyberState();
  if (defenses) Object.assign(c.defenses, defenses);
  return c;
}

test('attack catalogue matches the shared cyber constants', () => {
  assert.deepEqual(CYBER_ATTACKS.map((a) => a.id), [...CYBER_ATTACK_IDS]);
  for (const a of CYBER_ATTACKS) assert.ok(CYBER_EFFECT_TYPES.includes(a.effect), a.effect);
  assert.equal(CYBER_ATTACKS.length, 7);
});

test('attack risk rises as the defense posture drops', () => {
  assert.equal(attackChancePerHour(ALL_ON), CYBER_BASE_RISK);
  assert.equal(attackChancePerHour(ALL_OFF), Math.round((CYBER_BASE_RISK + CYBER_EXPOSURE_RISK) * 10000) / 10000);
  const a = attackChancePerHour({ ...ALL_ON, rateLimit: false }); // 85/B
  const b = attackChancePerHour({ ...ALL_ON, hmac: false }); // 80/B
  const c = attackChancePerHour({ ...ALL_ON, waf: false, hmac: false }); // 55/C
  assert.ok(a < c && b < c, 'score 55 is riskier than score 85/80');
  assert.ok(a >= CYBER_BASE_RISK);
  const r = cyberRisk(ALL_ON);
  assert.deepEqual(
    { score: r.score, grade: r.grade, active: r.active, total: r.total, perHourPct: r.perHourPct },
    { score: 100, grade: 'A', active: 5, total: 5, perHourPct: 2 }
  );
  assert.ok(cyberRisk(ALL_OFF).perHourPct > cyberRisk({ ...ALL_ON, param: false }).perHourPct);
});

test('simulateAttack: full defenses block every catalogue attack', () => {
  for (const a of CYBER_ATTACKS) {
    const r = simulateAttack(ALL_ON, a.id);
    assert.equal(r.breach, false, a.id);
    assert.ok(['blocked', 'neutralized'].includes(r.verdict), a.id);
  }
  assert.equal(simulateAttack(ALL_ON, 'sqli').layer, 'waf');
  assert.equal(simulateAttack(ALL_ON, 'traversal').layer, 'canonical');
  assert.equal(simulateAttack(ALL_ON, 'forged').layer, 'hmac');
  assert.equal(simulateAttack(ALL_ON, 'burst').layer, 'rateLimit');
  assert.equal(simulateAttack(ALL_ON, 'nope'), null);
});

test('simulateAttack: each disabled layer opens its own attack path', () => {
  // WAF off + param on → SQLi neutralized, never a breach
  let r = simulateAttack({ ...ALL_ON, waf: false }, 'sqli');
  assert.equal(r.breach, false);
  assert.equal(r.verdict, 'neutralized');
  assert.equal(r.layer, 'param');
  // WAF off + param off → SQLi breach (tamper)
  r = simulateAttack({ ...ALL_ON, waf: false, param: false }, 'sqli');
  assert.equal(r.breach, true);
  // WAF off → xss / cmdi / proto pass
  for (const id of ['xss', 'cmdi', 'proto']) assert.equal(simulateAttack({ ...ALL_ON, waf: false }, id).breach, true, id);
  // canonical off → double-encoded traversal evades the shallow WAF
  r = simulateAttack({ ...ALL_ON, canonical: false }, 'traversal');
  assert.equal(r.breach, true);
  // hmac off → forged command passes
  r = simulateAttack({ ...ALL_ON, hmac: false }, 'forged');
  assert.equal(r.breach, true);
  // rateLimit off → burst passes
  r = simulateAttack({ ...ALL_ON, rateLimit: false }, 'burst');
  assert.equal(r.breach, true);
  assert.equal(r.code, 'burst_passed');
});

test('applyCyberBreach: SQLi tamper steals 8% dry food (rounded to 10, capped) and raises an alert', () => {
  const st = fresh();
  const dry0 = st.food.kcalDry;
  const evs = [];
  const res = applyCyberBreach(st, CYBER_ATTACKS.find((a) => a.id === 'sqli'), { source: 'auto', events: evs });
  const expect = Math.min(Math.round(((dry0 * 0.08) / 10)) * 10, 12000);
  assert.equal(res.ok, true);
  assert.equal(res.effect.type, 'tamper');
  assert.equal(res.effect.value, expect);
  assert.equal(st.food.kcalDry, dry0 - expect);
  assert.equal(st.cyber.threat.breaches, 1);
  assert.equal(st.cyber.threat.loss.kcal, expect);
  assert.equal(st.stats.cyberBreaches, 1);
  assert.equal(st.stats.cyberLossKcal, expect);
  assert.equal(st.cyber.threat.lastBreachClock, st.clockMin);
  const log = st.cyber.threat.log[0];
  assert.equal(log.attackId, 'sqli');
  assert.equal(log.breached, true);
  assert.equal(log.source, 'auto');
  const alert = st.alerts[0];
  assert.equal(alert.titleKey, 'alert.cyber_breach');
  assert.equal(alert.severity, 'critical');
  assert.equal(alert.source, 'cyber');
  assert.ok(evs.some((e) => e.type === 'alert'));
  const txt = alertText(alert, st);
  assert.ok(txt.includes(String(expect)), txt);
  assert.ok(txt.includes('SQL injection') || txt.includes('SQL'), txt);
  // tamper is capped at 12,000 kcal even with a huge stock
  st.food.kcalDry = 1e7;
  const res2 = applyCyberBreach(st, CYBER_ATTACKS.find((a) => a.id === 'sqli'), { source: 'auto' });
  assert.equal(res2.effect.value, 12000);
});

test('applyCyberBreach: exfil drains water (max 150 L), spoof raises stress, flood drains battery', () => {
  const st = fresh();
  const w0 = st.farm.water.tankL;
  let r = applyCyberBreach(st, CYBER_ATTACKS.find((a) => a.id === 'traversal'));
  assert.equal(r.effect.type, 'exfil');
  assert.equal(r.effect.value, Math.min(150, w0));
  assert.equal(st.farm.water.tankL, w0 - r.effect.value);
  assert.equal(st.cyber.threat.loss.waterL, r.effect.value);

  const s0 = st.operator.stress;
  r = applyCyberBreach(st, CYBER_ATTACKS.find((a) => a.id === 'xss'));
  assert.equal(r.effect.type, 'spoof');
  assert.equal(st.operator.stress, Math.min(100, s0 + 14));
  st.operator.stress = 99;
  applyCyberBreach(st, CYBER_ATTACKS.find((a) => a.id === 'xss'));
  assert.equal(st.operator.stress, 100, 'stress is clamped to 100');

  const soc0 = st.energy.battery.soc;
  r = applyCyberBreach(st, CYBER_ATTACKS.find((a) => a.id === 'burst'));
  assert.equal(r.effect.type, 'flood');
  assert.equal(r.effect.value, 5);
  assert.equal(st.energy.battery.soc, Math.max(0, Math.round((soc0 - 5) * 10) / 10));
});

test('applyCyberBreach: cmdi forces the FREEZER relay off for 90 min, then restores it', () => {
  const st = fresh({ clockMin: 600 });
  st.energy.relays.FREEZER.on = true;
  const r = applyCyberBreach(st, CYBER_ATTACKS.find((a) => a.id === 'cmdi'));
  assert.equal(r.effect.type, 'relay');
  assert.equal(r.effect.detail, 'FREEZER');
  assert.equal(r.effect.value, 90);
  assert.equal(st.energy.relays.FREEZER.on, false);
  const fx = st.crisis.effects.relayRestore;
  assert.equal(fx.length, 1);
  assert.deepEqual(fx[0], { key: 'FREEZER', on: true, untilClock: 690 });
  // walking the clock past the restore time turns it back on (real event tick)
  st.clockMin = 690;
  stepMinute(st, seed);
  assert.equal(st.energy.relays.FREEZER.on, true, 'restore timer re-enables the relay');
});

test('applyCyberBreach: proto knocks a container DOWN for 60 min; forged command cuts all ON relays for 45 min', () => {
  const st = fresh({ clockMin: 300 });
  const r = applyCyberBreach(st, CYBER_ATTACKS.find((a) => a.id === 'proto'));
  assert.equal(r.effect.type, 'service');
  assert.equal(r.effect.detail, 'DB');
  assert.equal(st.ops.containers.DB.status, 'DOWN');
  const fx = st.crisis.effects.containerRestore;
  assert.equal(fx.length, 1);
  assert.equal(fx[0].untilClock, 360);
  assert.equal(fx[0].name, 'DB');

  const st2 = fresh({ clockMin: 300 });
  const onKeys = Object.keys(st2.energy.relays).filter((k) => st2.energy.relays[k].on);
  assert.ok(onKeys.length >= 2);
  const r2 = applyCyberBreach(st2, CYBER_ATTACKS.find((a) => a.id === 'forged'));
  assert.equal(r2.effect.type, 'command');
  assert.equal(r2.effect.value, 45);
  assert.equal(r2.effect.detail, String(onKeys.length));
  assert.ok(Object.values(st2.energy.relays).every((r3) => r3.on === false), 'all relays are off');
  assert.equal(st2.crisis.effects.relayRestore.length, onKeys.length);
  assert.ok(st2.crisis.effects.relayRestore.every((e) => e.on === true && e.untilClock === 345));
});

test('applyCyberBreach survives a state without crisis effects (legacy shape)', () => {
  const st = fresh({ clockMin: 120 });
  st.crisis = undefined;
  const r = applyCyberBreach(st, CYBER_ATTACKS.find((a) => a.id === 'cmdi'));
  assert.equal(r.ok, true);
  assert.equal(Array.isArray(st.crisis.effects.relayRestore), true);
  assert.equal(st.crisis.effects.relayRestore.length, 1);
});

test('benchBreachAttack: only malicious allowed results map to attacks', () => {
  assert.equal(benchBreachAttack(null), null);
  assert.equal(benchBreachAttack({ verdict: 'blocked', kind: 'sqli' }), null);
  assert.equal(benchBreachAttack({ verdict: 'neutralized', kind: 'sqli', code: 'param_bound' }), null);
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'clean', path: '/api/health' }), null);
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'signed', path: COMMAND_PATH }), null);
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'sqli' }).id, 'sqli');
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'xss' }).id, 'xss');
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'cmdi' }).id, 'cmdi');
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'proto' }).id, 'proto');
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'traversal' }).id, 'traversal');
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'replay', path: COMMAND_PATH }).id, 'forged');
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'clean', path: COMMAND_PATH }).id, 'forged');
  // processRequest reports kind 'clean' for allowed requests → the raw request is re-scanned
  const hit = (raw, path) => benchBreachAttack({ verdict: 'allowed', kind: 'clean', path }, raw);
  assert.equal(hit(presetRaw('sqli'), '/api/search').id, 'sqli');
  assert.equal(hit(presetRaw('xss'), '/api/profile').id, 'xss');
  assert.equal(hit(presetRaw('cmdi'), '/api/diag').id, 'cmdi');
  assert.equal(hit(presetRaw('proto'), '/api/profile').id, 'proto');
  assert.equal(hit(presetRaw('traversal'), '/files').id, 'traversal');
  assert.equal(hit(presetRaw('clean'), '/api/health'), null);
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'clean', path: '/api/health' }, 'GET /api/health HTTP/1.1\nHost: api.sovereign.local'), null);
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'clean', path: '/api/search' }, "GET /api/search?q=O%27Brien HTTP/1.1\nHost: api.sovereign.local"), null, 'a benign apostrophe name is not a breach');
  assert.equal(benchBreachAttack({ verdict: 'allowed', kind: 'burst' }).id, 'burst');
});

test('forged command with no relay left ON falls back to a battery drain (never a free pass)', () => {
  const st = fresh({ clockMin: 300 });
  for (const k of Object.keys(st.energy.relays)) st.energy.relays[k].on = false;
  const soc0 = st.energy.battery.soc;
  const r = applyCyberBreach(st, CYBER_ATTACKS.find((a) => a.id === 'forged'));
  assert.equal(r.effect.type, 'flood');
  assert.equal(r.effect.value, 5);
  assert.equal(st.energy.battery.soc, Math.max(0, Math.round((soc0 - 5) * 10) / 10));
  assert.equal(st.crisis.effects.relayRestore.length, 0);
  assert.equal(st.cyber.threat.log[0].effect.type, 'flood');
});

test('applyBenchBreach punishes an allowed bench request and ignores blocked/neutralized ones', () => {
  const st = fresh();
  const dry0 = st.food.kcalDry;
  assert.equal(applyBenchBreach(st, { verdict: 'blocked', kind: 'sqli' }, []), null);
  assert.equal(applyBenchBreach(st, { verdict: 'neutralized', kind: 'sqli' }, []), null);
  assert.equal(st.food.kcalDry, dry0);
  assert.equal(st.cyber.threat.breaches, 0);

  const evs = [];
  const res = applyBenchBreach(st, { verdict: 'allowed', kind: 'sqli', path: '/api/search' }, evs);
  assert.equal(res.ok, true);
  assert.ok(st.food.kcalDry < dry0);
  assert.equal(st.cyber.threat.log[0].source, 'bench');
  assert.equal(st.cyber.threat.log[0].attackId, 'sqli');
  assert.ok(evs.length >= 1);

  // forged-looking command path with clean kind (hmac off) → command breach
  const st2 = fresh();
  st2.cyber.defenses.hmac = false;
  const res2 = applyBenchBreach(st2, { verdict: 'allowed', kind: 'clean', path: COMMAND_PATH, canonicalPath: COMMAND_PATH }, []);
  assert.equal(res2.attackId, 'forged');
  assert.equal(st2.cyber.threat.log[0].breached, true);
});

test('stepCyberThreat: hourly only, deterministic, and full defenses never get breached', () => {
  const st = fresh();
  assert.equal(stepCyberThreat(st, seed, []), null, 'not on an hourly tick');
  st.clockMin = 660;
  const a = stepCyberThreat(st, seed, []);
  const st2 = fresh({ clockMin: 660 });
  const b = stepCyberThreat(st2, seed, []);
  assert.deepEqual(a, b, 'same worldSeed + clock → same outcome');
  assert.equal(st.cyber.threat.breaches, 0);

  // full defenses over 5 game days: attacks may happen but never breach, and no alert is raised
  const run = fresh();
  const dry0 = run.food.kcalDry;
  const alerts0 = run.stats.alertsSent;
  for (let i = 0; i < 5 * 1440; i++) stepMinute(run, seed);
  assert.equal(run.cyber.threat.breaches, 0);
  assert.equal(run.stats.cyberBreaches, 0);
  assert.equal(run.stats.cyberLossKcal, 0);
  assert.ok(run.cyber.threat.blocked >= 1, 'at least one background attack rolled in 5 days');
  assert.equal(run.stats.cyberBlocked, run.cyber.threat.blocked);
  assert.equal(run.cyber.threat.lastBreachClock, null);
  assert.ok(run.cyber.threat.log.length >= 1 && run.cyber.threat.log.every((e) => e.breached === false && e.effect === null));
  assert.ok(run.cyber.threat.log.length <= CYBER_THREAT_LOG_MAX);
  assert.ok(run.food.kcalDry > 0 && dry0 > 0 && run.stats.alertsSent >= alerts0);
});

test('stepCyberThreat: all defenses off → real breaches, losses, alerts and relay downtime', () => {
  const st = fresh();
  Object.assign(st.cyber.defenses, ALL_OFF);
  st.status = 'playing';
  let breaches = 0;
  let attacks = 0;
  for (let i = 0; i < 3 * 1440; i++) {
    const before = st.cyber.threat.breaches;
    stepMinute(st, seed);
    if (st.cyber.threat.breaches > before) breaches += 1;
    if (st.status !== 'playing') break;
  }
  attacks = st.cyber.threat.breaches + st.cyber.threat.blocked;
  assert.ok(attacks >= 8, `3 days at posture 0 should roll many attacks (got ${attacks})`);
  assert.ok(breaches >= 4, `3 days with every defense off should breach several times (got ${breaches})`);
  assert.equal(st.stats.cyberBreaches, breaches);
  const loss = st.cyber.threat.loss;
  assert.ok(loss.kcal + loss.waterL + loss.socPct > 0, 'at least one resource was lost');
  assert.ok(st.alerts.some((a) => a.titleKey === 'alert.cyber_breach' && a.severity === 'critical'));
  assert.ok(st.cyber.threat.lastAttackClock >= 1440);
});

test('stepCyberThreat: a single disabled layer leads to a matching breach of that layer', () => {
  const st = fresh({ clockMin: 60 });
  st.cyber.defenses = { ...ALL_ON, hmac: false };
  let forged = 0;
  for (let h = 0; h < 24 * 10; h++) {
    st.clockMin = 60 + h * 60;
    const r = stepCyberThreat(st, seed, []);
    if (r && r.breached && r.attack === 'forged') forged += 1;
  }
  assert.ok(forged >= 1, 'with HMAC off an automatic forged command breaches at least once in 10 days');
  const forgedLog = st.cyber.threat.log.filter((e) => e.breached && e.attackId === 'forged');
  assert.ok(forgedLog.length >= 1);
});

test('threat state hydrates from old saves and sanitizes hostile input', () => {
  const st = fresh();
  assert.deepEqual(st.cyber.threat, { blocked: 0, breaches: 0, lastAttackClock: null, lastBreachClock: null, loss: { kcal: 0, waterL: 0, socPct: 0 }, log: [] });
  const round = hydrateCyber(JSON.parse(JSON.stringify(st.cyber)));
  assert.deepEqual(round, st.cyber);

  const evil = {
    defenses: ALL_ON,
    threat: {
      blocked: -5,
      breaches: 1e12,
      lastAttackClock: 'x',
      lastBreachClock: -3,
      loss: { kcal: -9, waterL: 1.7, socPct: 1e15, bogus: 5 },
      log: [
        { atClock: 2, attackId: 'xss', kind: 'bogus', breached: 1, layer: 'nope', code: 'nope', source: 'weird', effect: { type: 'nope', value: 1 } },
        { atClock: 1, attackId: 'bogus', kind: 'sqli', breached: true },
        ...Array.from({ length: 30 }, (_, i) => ({ atClock: i, attackId: 'sqli', kind: 'sqli', breached: true, layer: 'origin', code: 'ok', source: 'bench', effect: { type: 'tamper', value: 50, extra: 0, detail: '' } })),
      ],
      extra: 'drop',
    },
  };
  const clean = hydrateCyber(evil);
  assert.equal(clean.threat.blocked, 0);
  assert.equal(clean.threat.breaches, 1e9);
  assert.equal(clean.threat.lastAttackClock, null);
  assert.equal(clean.threat.lastBreachClock, null);
  assert.deepEqual(clean.threat.loss, { kcal: 0, waterL: 1, socPct: 1e9 });
  assert.equal(clean.threat.log.length, CYBER_THREAT_LOG_MAX - 1, '12 input rows minus the dropped bogus attackId');
  assert.ok(clean.threat.log.every((e) => e.attackId !== 'bogus'));
  const x = clean.threat.log.find((e) => e.attackId === 'xss');
  assert.deepEqual(
    { kind: x.kind, breached: x.breached, layer: x.layer, code: x.code, source: x.source, effect: x.effect },
    { kind: 'clean', breached: true, layer: 'origin', code: 'ok', source: 'auto', effect: null }
  );
  assert.equal(clean.threat.extra, undefined);
});

test('old saves (no cyber.threat, no cyber stats) hydrate and keep playing', () => {
  const st = fresh();
  const oldSave = JSON.parse(JSON.stringify(st));
  delete oldSave.cyber.threat;
  delete oldSave.stats.cyberBlocked;
  delete oldSave.stats.cyberBreaches;
  delete oldSave.stats.cyberLossKcal;
  const hydrated = hydrateState(oldSave, seed);
  assert.deepEqual(hydrated.cyber.threat, freshCyber().threat);
  assert.equal(hydrated.stats.cyberBreaches, undefined);
  const ev = stepMinute(hydrated, seed);
  assert.ok(Array.isArray(ev));
  assert.equal(hydrated.cyber.threat.breaches, 0);
});

test('default full-defense run keeps the S4 balance results unchanged', () => {
  // Under full defense cyber never steals/drains in the default game.
  const st = fresh();
  const dry0 = st.food.kcalDry;
  const water0 = st.farm.water.tankL;
  const soc0 = st.energy.battery.soc;
  for (let d = 0; d < 2; d++) for (let m = 0; m < 1440; m++) stepMinute(st, seed);
  assert.equal(st.stats.cyberBreaches, 0);
  assert.equal(st.cyber.threat.breaches, 0);
  assert.equal(st.cyber.threat.loss.kcal + st.cyber.threat.loss.waterL + st.cyber.threat.loss.socPct, 0);
  assert.ok(st.food.kcalDry > dry0 * 0.5 && water0 > 0 && Number.isFinite(soc0));
  assert.equal(st.crisis.effects.relayRestore.filter((e) => e.key === 'FREEZER').length, 0);
});
