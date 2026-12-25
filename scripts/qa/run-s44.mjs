// scripts/qa/run-s44.mjs — S44 browser QA (1440×900, real app).
//   1) battery_thermal popup is reachable in the UI after the 40→37°C threshold fix:
//      copy shows 37°C, SHADE resolves, −2°C, 240-min charge throttle recorded.
//   2) storm_outage SHED turns the pump off and schedules its 180-min restore; rule-02
//      re-enabling the pump clears that pending restore (no pump resurrection).
// Usage: npm run dev (or QA_URL), then `npm run qa:s44`. Screenshots → .qa/s44-*.png.
import { launch, sleep } from './cdp.mjs';
import { loadSeed } from '../../src/seed.js';
import { hydrateState } from '../../src/state.js';
import { startCrisis } from '../../src/events.js';

const ROOT = process.env.QA_URL || 'http://localhost:5173/';
const SAVE = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${String(detail).replace(/\s+/g, ' ').slice(0, 340)}` : ''}`);
}

const seed = await loadSeed();
const b = await launch({ port: 9397, profile: 'profile-s44' });
const out = {};
try {
  await b.viewport(1440, 900);
  const boot = () => b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  const save = () => b.eval(`(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE)}) || 'null'); } catch { return null; } })()`);
  const pause = async () => { await b.click('[data-action="set-speed"][data-speed="0"]'); await sleep(140); };
  const play = async () => { await b.click('[data-action="set-speed"][data-speed="1"]'); await sleep(140); };
  const dayClock = (day, minOfDay = 0) => (day - 1) * 1440 + minOfDay;

  await b.goto(ROOT + 'manifest.webmanifest');
  await b.eval('localStorage.clear()');
  await b.goto(ROOT);
  await boot();
  await sleep(1000);
  await b.click('[data-action="title-start"]');
  await sleep(250);
  await b.click('[data-action="title-setup-start"]');
  await sleep(900);
  await b.eval(`(() => { const btn = document.querySelector('#prologue [data-action="prologue-skip"]'); if (btn) btn.click(); })()`);
  await sleep(700);
  await b.click('[data-action="set-tab"][data-tab="command"]');
  await pause();
  await sleep(200);
  const fresh = await save();
  check('S44 setup: fresh run saved and paused on COMMAND',
    !!fresh && fresh.status === 'playing', JSON.stringify({ clock: fresh && fresh.clockMin, status: fresh && fresh.status }));

  const inject = async (mut) => {
    const base = JSON.parse(JSON.stringify(await save()));
    const st = hydrateState(base, seed);
    mut(st);
    const n = JSON.stringify(st);
    await b.goto(ROOT + 'manifest.webmanifest');
    await b.eval(`localStorage.setItem(${JSON.stringify(SAVE)}, ${JSON.stringify(n)})`);
    await b.goto(ROOT + '?prologue=0&tutorial=0');
    await boot();
    await sleep(500);
  };
  const clearEvents = (s) => {
    s.crisis.active = null;
    if (s.crisis.queue) s.crisis.queue = [];
    if (s.crisis.log) s.crisis.log = [];
    s.crisis.effects.relayRestore = [];
    s.home.event = null;
    s.home.log = [];
    if (s.visitors) s.visitors.event = null;
    if (s.outpost) s.outpost.event = null;
    s.energy.inverter.blackout = false;
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    s.alerts = [];
    s.alertState = {};
    s.directives = { active: null, offer: null, history: [], nextOfferDay: 99, completed: 0, failed: 0, declined: 0, expired: 0 };
    return s;
  };
  const popupInfo = () => b.eval(`(() => {
    const m = document.querySelector('#modal-root .modal');
    if (!m) return { open: false };
    const btns = [...m.querySelectorAll('[data-choice-id]')].map((el) => ({ id: el.dataset.choiceId, label: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60) }));
    return { open: true, text: (m.textContent || '').replace(/\\s+/g, ' ').slice(0, 500), btns };
  })()`);

  // ── 1. battery_thermal popup at 37°C threshold ──
  await inject((s) => {
    clearEvents(s);
    s.clockMin = dayClock(60, 12 * 60);
    s.settings.speed = 0;
    s.energy.battery.soc = 80;
    s.energy.battery.tempC = 39.3;
    s.crisis.effects.chargeThrottleUntil = 0;
    s.weather.current = 'SUNNY';
    s.weather.tempC = 38;
    startCrisis(s, seed, 'battery_thermal', []);
    return s;
  });
  await b.click('[data-action="set-tab"][data-tab="command"]');
  await pause();
  let popup = null;
  try { await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 4000, 'battery_thermal popup'); } catch { /* handled below */ }
  await sleep(350);
  popup = await popupInfo();
  await b.shot('s44-battery-thermal-1440');
  const ids = (popup.btns || []).map((x) => x.id).sort();
  check('S44 battery_thermal popup: opens at Day 60, copy says 37°C, choices shed/shade/ignore',
    popup.open === true && popup.text.includes('37°C') && ids.join(',') === 'ignore,shade,shed' && !/\{|\bcrisis\./.test(popup.text),
    JSON.stringify(popup).slice(0, 460));

  const beforeShade = await save();
  const clicked = await b.eval(`(() => { const el = document.querySelector('#modal-root [data-choice-id="shade"]'); if (!el) return false; el.click(); return true; })()`);
  await sleep(800);
  const afterShade = await save();
  out.shade = afterShade && {
    clicked, active: afterShade.crisis.active,
    beforeTemp: beforeShade && beforeShade.energy.battery.tempC, afterTemp: afterShade.energy.battery.tempC,
    clock: afterShade.clockMin, throttleUntil: afterShade.crisis.effects.chargeThrottleUntil,
    log: (afterShade.crisis.log || []).slice(0, 1).map((e) => ({ event: e.event, choice: e.choice, codes: (e.effects || []).map((x) => x.code) })),
    modalOpen: await b.eval(`!!document.querySelector('#modal-root .modal')`),
  };
  await b.shot('s44-battery-thermal-resolved-1440');
  check('S44 battery_thermal SHADE: crisis resolves, battery −2°C, 240-min charge throttle recorded, modal closed',
    !!out.shade && out.shade.active === null && out.shade.modalOpen === false
    && Math.abs((out.shade.afterTemp - out.shade.beforeTemp) + 2) < 0.05
    && out.shade.throttleUntil >= out.shade.clock + 235 && out.shade.throttleUntil <= out.shade.clock + 245
    && out.shade.log.length >= 1 && out.shade.log[0].event === 'battery_thermal' && out.shade.log[0].choice === 'shade'
    && out.shade.log[0].codes.includes('charge_throttle'),
    JSON.stringify(out.shade).slice(0, 460));

  // ── 2. storm_outage SHED + rule-02 re-enable clears pending restore ──
  await inject((s) => {
    clearEvents(s);
    s.incident.status = 'skipped'; // isolate from the scheduled Incident Zero scripted waves
    s.incident.deadlineClock = null;
    s.clockMin = dayClock(15, 10 * 60 + 7); // avoid the hourly cyber roll at :00 during the rule-02 check
    s.settings.speed = 0;
    s.energy.battery.soc = 80;
    s.energy.relays.WATER_PUMP.on = true;
    s.energy.relays.LIGHTS.on = true;
    s.energy.relays.CAMERAS.on = true;
    for (const p of s.farm.plots) { p.dead = false; p.status = 'growing'; p.moisture = 60; }
    startCrisis(s, seed, 'storm_outage', []);
    return s;
  });
  await b.click('[data-action="set-tab"][data-tab="command"]');
  await pause();
  let storm = null;
  try { await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 4000, 'storm_outage popup'); } catch { /* handled below */ }
  await sleep(350);
  storm = await popupInfo();
  const stormIds = (storm.btns || []).map((x) => x.id);
  check('S44 storm_outage popup: opens with shed choice',
    storm.open === true && stormIds.includes('shed'), JSON.stringify(storm).slice(0, 320));
  await b.eval(`(() => { const el = document.querySelector('#modal-root [data-choice-id="shed"]'); if (el) el.click(); })()`);
  await sleep(800);
  const afterShed = await save();
  const restoreAfterShed = (afterShed.crisis.effects.relayRestore || []).filter((e) => e.key === 'WATER_PUMP');
  check('S44 storm_outage SHED: pump off, pending 180-min pump restore queued',
    afterShed.energy.relays.WATER_PUMP.on === false && restoreAfterShed.length === 1
    && restoreAfterShed[0].on === true && restoreAfterShed[0].untilClock >= afterShed.clockMin + 170,
    JSON.stringify({ pump: afterShed.energy.relays.WATER_PUMP.on, restore: afterShed.crisis.effects.relayRestore, clock: afterShed.clockMin }).slice(0, 420));

  // Drive rule-02: dry soil + healthy battery → WATER_PUMP ON (30 min); restore must be cleared.
  await inject((s) => {
    s.settings.speed = 0;
    for (const p of s.farm.plots) { p.dead = false; p.status = 'growing'; p.moisture = 20; }
    s.energy.battery.soc = 80;
    return s;
  });
  await pause();
  await play();
  // Autosave only flushes every 10 s real time (or on pause), so polling localStorage during play
  // missed the 30-game-min pump window. Let the rule tick (~1 game min at 1x = 280 ms), then pause
  // (set-speed calls saveNow) and assert on the persisted state.
  await sleep(1600);
  await pause();
  await sleep(250);
  const afterRule = await save();
  const ruleFired = !!(afterRule && afterRule.energy.relays.WATER_PUMP.on && afterRule.rules
    && afterRule.rules.find((x) => x.id === 'rule-02' && x.runtime && x.runtime.untilClock != null));
  const r2 = afterRule && afterRule.rules && afterRule.rules.find((r) => r.id === 'rule-02');
  out.rule = {
    ruleFired,
    pump: afterRule && afterRule.energy.relays.WATER_PUMP.on,
    pumpRestore: ((afterRule && afterRule.crisis.effects.relayRestore) || []).filter((e) => e.key === 'WATER_PUMP'),
    allRestore: (afterRule && afterRule.crisis.effects.relayRestore) || [],
    r2Until: r2 && r2.runtime && r2.runtime.untilClock,
    clock: afterRule && afterRule.clockMin,
    cyberLog: afterRule && afterRule.cyber && afterRule.cyber.threat && (afterRule.cyber.threat.log || []).slice(0, 2),
    incident: afterRule && afterRule.incident && afterRule.incident.status,
  };
  await b.shot('s44-storm-rule-1440');
  check('S44 rule-02 re-enables pump: pending pump restore is cleared, other relays keep theirs',
    out.rule.ruleFired === true && out.rule.pump === true && out.rule.r2Until != null
    && out.rule.pumpRestore.length === 0 && out.rule.allRestore.some((e) => e.key === 'LIGHTS'),
    JSON.stringify(out.rule).slice(0, 1100));

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no app console errors during the S44 QA run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 4)).slice(0, 400));
  console.log(`\nS44 QA: ${results.filter((r) => r.ok).length}/${results.length} passed`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
} catch (err) {
  console.error('QA S44 crashed:', err && err.stack ? err.stack : err);
  try { console.error('errors:', JSON.stringify(b.errors.slice(0, 8))); } catch { /* ignore */ }
  process.exitCode = 1;
} finally {
  await b.close();
}
