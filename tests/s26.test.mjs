// tests/s26.test.mjs — S26: knock real outcomes + KNOCK RESULT phase + CAM-01 INTRUDER ALERT popup.
// Pure logic: knockOutcome classifier over every branch, outcome persisted on the log entry,
// fatal knock → defeat, timeout outcomes, legacy saves without `outcome` stay unchanged, i18n
// TH/EN coverage, and source guards that keep both popups single-layer and hidden-variant-safe.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState } from '../src/state.js';
import {
  KNOCK_OUTCOMES,
  knockOutcome,
  homeSchedule,
  defaultHomeState,
  hydrateHome,
  homeChoose,
  stepHomeEvents,
} from '../src/homeEvents.js';
import { setLang, t, hasKey, alertText } from '../src/i18n.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const seed = await loadSeed();
const mkState = (seedInt = 0x52601) => createInitialState(seed, { seedInt });
const findEvent = (ws, kind, variant) => {
  for (let d = 3; d <= 400; d++) {
    const s = homeSchedule(ws, d).find((e) => e.kind === kind && (!variant || e.variant === variant));
    if (s) return s;
  }
  return null;
};

/** Start the scheduled knock for (ws, variant) on a fresh state at its exact start minute. */
function startKnock(ws, variant, tweak = null) {
  const st = mkState();
  st.meta.worldSeed = ws;
  st.home = defaultHomeState();
  st.crisis.active = null;
  if (st.crisis.queue) st.crisis.queue = [];
  st.energy.inverter.blackout = false;
  st.energy.relays.LIGHTS.on = false;
  if (tweak) tweak(st);
  const s = findEvent(ws, 'knock', variant);
  assert.ok(s, `knock/${variant} is scheduled for seed ${ws}`);
  st.clockMin = s.startAbs;
  const events = [];
  stepHomeEvents(st, seed, events);
  assert.ok(st.home.event && st.home.event.kind === 'knock', 'knock became active');
  return { st, sched: s };
}

test('s26: knockOutcome classifies every branch into a stable named id', () => {
  assert.deepEqual(new Set(KNOCK_OUTCOMES).size, KNOCK_OUTCOMES.length, 'outcome ids are unique');
  // open
  assert.equal(knockOutcome('neighbor', 'open', { hpAfter: 84 }), 'gift');
  assert.equal(knockOutcome('stranger', 'open', { hpAfter: 84 }), 'shared');
  assert.equal(knockOutcome('thief', 'open', { lightsOn: true, hpAfter: 84 }), 'repelled_injured');
  assert.equal(knockOutcome('thief', 'open', { lightsOn: false, hpAfter: 84 }), 'robbed_injured');
  assert.equal(knockOutcome('thief', 'open', { lightsOn: true, hpAfter: 0 }), 'killed', 'a shove can be fatal at 1 HP too');
  assert.equal(knockOutcome('thief', 'open', { lightsOn: false, hpAfter: 0 }), 'killed');
  assert.equal(knockOutcome('unknown', 'open', { hpAfter: 10 }), 'shared', 'invalid variant falls back safely');
  // talk
  assert.equal(knockOutcome('neighbor', 'talk', {}), 'talk_gift');
  assert.equal(knockOutcome('thief', 'talk', {}), 'scared');
  assert.equal(knockOutcome('stranger', 'talk', {}), 'dismissed');
  // ignore / timeout
  assert.equal(knockOutcome('thief', 'ignore', {}), 'robbed_shed');
  assert.equal(knockOutcome('thief', 'open', { timeout: true, hpAfter: 84 }), 'robbed_shed', 'timeout counts as ignore');
  assert.equal(knockOutcome('neighbor', 'ignore', {}), 'missed');
  assert.equal(knockOutcome('stranger', 'ignore', { timeout: true }), 'missed');
});

test('s26: every knock resolution carries its named outcome on the returned entry and the log', () => {
  // neighbor + open → gift (parts +2, dry +800, stress −4)
  let { st } = startKnock(5150, 'neighbor', (s) => { s.energy.relays.LIGHTS.on = false; });
  let res = homeChoose(st, seed, 'open');
  assert.equal(res.ok, true);
  assert.equal(res.done, true);
  assert.equal(res.outcome, 'gift');
  assert.ok(res.entry, 'homeChoose returns the log entry');
  assert.equal(res.entry.outcome, 'gift');
  assert.equal(st.home.log[0].outcome, 'gift');
  assert.ok(res.events.some((e) => e.type === 'alert' && e.alert.titleParams && e.alert.titleParams.outcome === 'gift'), 'HOME_DONE alert carries the outcome');

  // thief + open in the dark → robbed_injured
  ({ st } = startKnock(5151, 'thief', (s) => { s.energy.relays.LIGHTS.on = false; }));
  res = homeChoose(st, seed, 'open');
  assert.equal(res.outcome, 'robbed_injured');
  assert.equal(st.home.log[0].outcome, 'robbed_injured');

  // thief + open with the light on → repelled_injured
  ({ st } = startKnock(5151, 'thief', (s) => { s.energy.relays.LIGHTS.on = true; }));
  res = homeChoose(st, seed, 'open');
  assert.equal(res.outcome, 'repelled_injured');

  // thief + talk → scared; neighbor + talk → talk_gift; stranger + open → shared
  ({ st } = startKnock(5151, 'thief'));
  assert.equal(homeChoose(st, seed, 'talk').outcome, 'scared');
  ({ st } = startKnock(5150, 'neighbor'));
  assert.equal(homeChoose(st, seed, 'talk').outcome, 'talk_gift');
  ({ st } = startKnock(5152, 'stranger'));
  res = homeChoose(st, seed, 'open');
  assert.equal(res.outcome, 'shared');
  assert.equal(res.entry.outcome, 'shared');
});

test('s26: opening the door in the dark at low HP kills the operator — defeat COLLAPSED + system event', () => {
  const { st } = startKnock(5151, 'thief', (s) => {
    s.energy.relays.LIGHTS.on = false;
    s.operator.hp = 10; // the −18 beating empties the last HP
  });
  const res = homeChoose(st, seed, 'open');
  assert.equal(res.outcome, 'killed');
  assert.equal(res.entry.outcome, 'killed');
  assert.equal(st.operator.hp, 0);
  assert.equal(st.status, 'defeat');
  assert.equal(st.defeatReason, 'COLLAPSED');
  assert.ok(res.events.some((e) => e.type === 'system' && e.code === 'defeat' && e.reason === 'COLLAPSED'), 'system defeat event pushed');
  // a shove with the light on can also be fatal when only 1–5 HP remain
  const lit = startKnock(5151, 'thief', (s) => {
    s.energy.relays.LIGHTS.on = true;
    s.operator.hp = 4;
  });
  const litRes = homeChoose(lit.st, seed, 'open');
  assert.equal(litRes.outcome, 'killed');
  assert.equal(lit.st.status, 'defeat');
});

test('s26: knock timeout resolves into robbed_shed / missed and passes the outcome through the log', () => {
  const { st } = startKnock(5160, 'thief');
  st.clockMin = st.home.event.deadlineClock;
  const out = [];
  stepHomeEvents(st, seed, out);
  assert.equal(st.home.event, null);
  assert.equal(st.home.log[0].choice, 'ignore');
  assert.equal(st.home.log[0].timeout, true);
  assert.equal(st.home.log[0].outcome, 'robbed_shed');
  assert.ok(out.some((e) => e.type === 'alert' && e.alert.titleParams && e.alert.titleParams.outcome === 'robbed_shed'), 'timeout alert carries the outcome');

  const nb = startKnock(5161, 'neighbor');
  nb.st.clockMin = nb.st.home.event.deadlineClock;
  const out2 = [];
  stepHomeEvents(nb.st, seed, out2);
  assert.equal(nb.st.home.log[0].outcome, 'missed');
  assert.equal(nb.st.status, 'playing', 'silence never kills');
});

test('s26: leak entries and legacy saves keep working without an outcome (hydrate + alert fallback)', () => {
  // a legacy knock log entry without `outcome` hydrates untouched
  const legacy = hydrateHome({ parts: 2, log: [{ id: 'knock:5:120', kind: 'knock', variant: 'thief', choice: 'open', startedClock: 120, resolvedClock: 128, timeout: false, effects: [{ k: 'hp', v: -18 }], narrative: null }] });
  assert.equal(legacy.log.length, 1);
  assert.equal(legacy.log[0].outcome, undefined, 'legacy entries keep their shape (UI falls back to the choice label)');
  // fresh leak state: outcome stays null on the entry
  const st = mkState();
  st.meta.worldSeed = 52601;
  st.home = defaultHomeState();
  st.crisis.active = null;
  st.energy.inverter.blackout = false;
  const sched = findEvent(52601, 'leak', null);
  st.clockMin = sched.startAbs;
  st.energy.relays.WATER_PUMP.on = false;
  stepHomeEvents(st, seed, []);
  const res = homeChoose(st, seed, 'ignore_leak');
  assert.equal(res.done, true);
  assert.equal(res.outcome, null, 'leak resolutions have no knock outcome');
  assert.equal(st.home.log[0].outcome, null);
  assert.ok(res.entry, 'entry still returned for leaks');
});

test('s26: alertText headlines the named outcome only when the alert carries one (legacy output unchanged)', () => {
  setLang('th');
  const legacyAlert = {
    event_key: 'HOME_DONE:knock:5:120',
    titleKey: 'alert.home_done',
    titleParams: { event: 'knock', choice: 'open', effects: [{ k: 'hp', v: -18 }, { k: 'waterL', v: -120 }] },
  };
  const legacyTh = alertText(legacyAlert, null);
  setLang('en');
  const legacyEn = alertText(legacyAlert, null);
  setLang('th');
  assert.ok(legacyTh.includes(t('home.choice.open')), `legacy TH alert keeps the plain choice label: ${legacyTh}`);
  assert.ok(legacyTh.includes('18') && legacyTh.includes('120'), 'legacy TH effects listed');
  assert.ok(legacyEn.includes('120'), 'legacy EN alert unchanged');

  setLang('th');
  const ocAlert = {
    event_key: 'HOME_DONE:knock:5:121',
    titleKey: 'alert.home_done',
    titleParams: { event: 'knock', choice: 'open', outcome: 'robbed_injured', effects: [{ k: 'hp', v: -18 }] },
  };
  const ocTh = alertText(ocAlert, null);
  setLang('en');
  const ocEn = alertText(ocAlert, null);
  setLang('th');
  const ocNameTh = t('home.outcome.robbed_injured');
  setLang('en');
  const ocNameEn = t('home.outcome.robbed_injured');
  setLang('th');
  assert.ok(ocTh.includes(ocNameTh), `TH alert uses the outcome text: ${ocTh}`);
  assert.ok(ocEn.includes(ocNameEn), `EN alert uses the outcome text: ${ocEn}`);
  assert.ok(ocTh.includes('18'), 'effects still listed');
  assert.ok(!ocTh.includes(t('home.choice.open')), 'plain choice label replaced by the outcome');
});

test('s26: i18n — outcome/result/intruder keys exist in TH + EN, filled, distinct, without raw params', () => {
  for (const id of KNOCK_OUTCOMES) assert.ok(hasKey(`home.outcome.${id}`), `home.outcome.${id} exists`);
  const keys = [
    ...KNOCK_OUTCOMES.map((id) => `home.outcome.${id}`),
    'home.result.kicker', 'home.result.title', 'home.result.effects', 'home.result.noEffects',
    'home.result.death', 'home.result.ack', 'home.result.canvasLabel',
    'intruder.kicker', 'intruder.desc', 'intruder.canvasLabel', 'intruder.ack', 'war.home.logTitle',
  ];
  for (const k of keys) {
    assert.equal(hasKey(k), true, `${k} exists`);
    setLang('th');
    const th = t(k, { m: 12, day: 4, hm: '00:42', v: -18 });
    setLang('en');
    const en = t(k, { m: 12, day: 4, hm: '00:42', v: -18 });
    assert.ok(th.length > 3 && en.length > 3, `${k} TH/EN filled`);
    assert.ok(!/[{}]/.test(th) && !/[{}]/.test(en), `${k} params replaced`);
    assert.notEqual(th, en, `${k} has a real translation`);
  }
  setLang('th');
});

test('s26: KNOCK RESULT phase — same single layer, acknowledge action, no variant leak', () => {
  const src = read('src/ui/knockDecision.js');
  assert.match(src, /function renderResult\(state, entry\)/);
  assert.match(src, /function showResult\(state, entry\)/);
  assert.match(src, /data-knock="result"/);
  assert.match(src, /data-action="knock-result-ok"/);
  assert.match(src, /home\.outcome\.\$\{outcome\}/);
  assert.match(src, /effectListText\(entry\.effects\)/);
  assert.match(src, /home\.result\.death/);
  assert.match(src, /home\.result\.ack/);
  assert.match(src, /role="dialog" aria-modal="true"/);
  assert.ok(!/\.variant\b/.test(src), 'result phase never reads the hidden knock variant');
  assert.ok(!/neighbor|stranger|thief/i.test(src), 'result phase source never names a hidden variant');
  assert.ok(!/priceKey/.test(src), 'result phase never renders a pre-choice price');
  // still one layer: the decide phase and its guards stay intact
  assert.match(src, /data-knock="decide"/);
  assert.match(src, /data-action="knock-later"/);
});

test('s26: CAM-01 INTRUDER ALERT module — single layer, real CCTV canvas, acknowledge, no raster', () => {
  assert.ok(existsSync(join(ROOT, 'src/ui/intruderAlert.js')), 'src/ui/intruderAlert.js exists');
  const src = read('src/ui/intruderAlert.js');
  assert.match(src, /export function createIntruderAlert\(modalRoot\)/);
  assert.match(src, /drawCctv\(canvas, state, 0, getCanvasTheme\(\), 'AUTO'\)/);
  assert.match(src, /data-action="intruder-ok"/);
  assert.match(src, /role="dialog" aria-modal="true"/);
  assert.match(src, /addEventListener\('keydown', keyHandler, true\)/);
  assert.match(src, /e\.key !== 'Tab'/);
  assert.ok(!/requestAnimationFrame/.test(src), 'intruder popup draws one static snapshot frame (no second animated drawCctv loop)');
  assert.match(src, /has-intruder-modal/);
  assert.match(src, /intruder\.kicker/);
  assert.match(src, /intruder\.desc/);
  assert.match(src, /intruder\.ack/);
  assert.ok(!/neighbor|stranger|thief/i.test(src), 'intruder popup never names a knock variant');
  assert.ok(!/\.png|\.jpg|<img|new Image|createElement\('video'\)/.test(src), 'intruder popup stays Canvas 2D (no raster)');
});

test('s26: main wiring — deferred knock auto-open, result phase, fatal close-first, intruder popup + resets', () => {
  const m = read('src/main.js');
  assert.match(m, /import \{ createIntruderAlert \} from '\.\/ui\/intruderAlert\.js';/);
  assert.match(m, /const intruderAlert = createIntruderAlert\(/);
  assert.match(m, /let dismissedKnockKey = null;/);
  assert.match(m, /let pendingIntruderKey = null;/);
  assert.match(m, /function activeKnockKey\(\)/);
  assert.match(m, /const kNow = activeKnockKey\(\);/);
  assert.match(m, /kNow !== dismissedKnockKey && canAutoOpenKnock\(\)\) openKnockNow\(\)/, 'loop flush re-opens a deferred knock');
  assert.match(m, /if \(knockDeciding\) dismissedKnockKey = activeKnockKey\(\);/, 'decide-later remembers the knock');
  assert.match(m, /knockDecision\.showResult\(state, res\.entry\)/, 'every knock choice ends on the result phase');
  assert.match(m, /if \(res\.outcome === 'killed' && wasKnockOpen\) \{[\s\S]{0,120}knockDecision\.close\(\);[\s\S]{0,60}modalKind = null;/, 'fatal knock closes the popup before the end modal');
  assert.match(m, /function canAutoOpenIntruder\(\)/);
  assert.match(m, /function openIntruderNow\(\)/);
  assert.match(m, /modalKind = 'intruder';/);
  assert.match(m, /pendingIntruderKey = camEv\.key;/, 'deferred while another layer is up');
  assert.match(m, /else if \(modalKind === 'intruder'\) \{[\s\S]{0,80}intruderAlert\.close\(\);[\s\S]{0,60}modalKind = null;/);
  assert.match(m, /case 'intruder-ok':\s+actions\.closeModal\(\);/);
  assert.match(m, /case 'knock-result-ok':\s+actions\.closeModal\(\);/);
  assert.equal((m.match(/dismissedKnockKey = null; \/\/ S26: popup re-arm state belongs to the old run/g) || []).length, 2, 'both new-run paths reset the knock re-arm key');
  assert.match(m, /pendingIntruderKey = null;\s+lastCamKey = '';/, 'new run resets the intruder popup state');
});

test('s26: war-room idle log, styles, precache, AGENTS exception and adapted QA scripts', () => {
  const wr = read('src/ui/warRoom.js');
  assert.match(wr, /war\.home\.logTitle/);
  assert.match(wr, /home\.outcome\.\$\{e\.outcome\}/);
  assert.match(wr, /dm-log-row/);
  assert.match(wr, /dm-idle/, 'the standby line stays for the QA cardInfo probe');
  const cr = read('styles/crisis.css');
  assert.match(cr, /\.dm-log \{/);
  assert.match(cr, /\.dm-log-row \{/);
  assert.match(cr, /\.dm-log-row\.is-fatal/);
  const css = read('styles/components.css');
  assert.match(css, /\.knock-outcome \{/);
  assert.match(css, /\.knock-death \{/);
  assert.match(css, /\.knock-result-fx \{/);
  assert.match(css, /\.modal\.intruder-modal \{/);
  assert.match(css, /\.intruder-canvas \{/);
  assert.match(css, /body\.has-intruder-modal \{/);
  const sw = read('sw.js');
  assert.match(sw, /'\.\/src\/ui\/intruderAlert\.js'/);
  const agents = read('AGENTS.md');
  assert.match(agents, /CAM-01 INTRUDER ALERT popup/);
  assert.match(agents, /KNOCK RESULT popup/);
  assert.match(agents, /AI REPORT modal\*\* และ \*\*KNOCK DECISION popup\*\*/);
  assert.ok(existsSync(join(ROOT, 'tests/s26.test.mjs')));
  const qa18a = read('scripts/qa/run-s18a.mjs');
  assert.match(qa18a, /knock-result-ok/);
  assert.match(qa18a, /data-knock="result"/);
  assert.match(qa18a, /home\.outcome/);
  const qa15c = read('scripts/qa/run-s15c.mjs');
  assert.match(qa15c, /intruder-ok/);
  assert.match(qa15c, /intruder-modal/);
  const check = read('scripts/check.mjs');
  assert.match(check, /\[47\] knock real outcomes \+ result phase \+ CAM-01 intruder alert \(S26\)/);
});
