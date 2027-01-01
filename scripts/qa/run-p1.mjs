// scripts/qa/run-p1.mjs — P1 browser QA: hybrid story layer in the real app (1440x900).
//
// Uses the fresh save's own random worldSeed (read from the live state / save, never hardcoded) and
// the pure storyBeats.js helpers to know which beat is planned on which day for THIS seed.
// Checks:
//   A. fresh boot: fresh worldSeed read, story defaults in save, SAVE_VERSION 1
//   B. beat 1 (first_morning) fires in the real loop at its planned minute: flag, evidence, quiet
//      info alert (source story, channel SYSTEM, sent true), no popup / no toast for the story beat
//   C. COMMAND feed paints it as one quiet "OUTPOST LOG" row with source story; page fits 1440x900
//   D. beat 2 fires on its planned day >= day1 + 2 (pacing: one per day, min gap 2 days)
//   E. feed shows both logs; no stacked popups (#modal-root never > 1)
//   F. visitor hook through the real DECISION UI (turn away): gateStyle guarded +1, flags, clue evidence
//   G. save carries story flags/evidence/gateStyle at SAVE_VERSION 1 (beats never reset on load)
//   H. reload: fired beat days survive, ticking does not refire or reset; feed still shows 2 logs
//   I. legacy save without `story` at Day 60: hydrates defaults, marks 12 expired windows missed
//      silently on tick, zero story alerts/evidence, no OUTPOST LOG in the feed
//   J. no page errors
// Screenshots: .qa/p1-*.png. Self-contained: dev server (QA_PORT 5217) + browser/CDP (9417).
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import {
  STORY_BEATS,
  STORY_MIN_GAP_DAYS,
  beatPlanDay,
  getStoryBeat,
} from '../../src/storyBeats.js';
import { visitorSchedule } from '../../src/visitors.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5217);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9417);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const QUERY = '?incident=0&title=0&tutorial=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail !== '' && detail != null ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 420)}` : ''}`);
}

setLang('th');
const TH_LOG = 'บันทึกฐาน';
const TH_TITLE1 = t('alert.story.first_morning');

const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
  stdio: 'ignore',
});
let b = null;
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try {
      up = (await fetch(BASE + 'index.html')).ok;
    } catch {
      /* not up yet */
    }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);

  b = await launch({ port: CDP_PORT, profile: 'profile-p1' });
  await b.viewport(1440, 900);

  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const flushSave = () => b.eval(`(() => { try { window.dispatchEvent(new Event('beforeunload')); return true; } catch { return false; } })()`);
  const boot = async (label) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + label);
    await sleep(320);
  };
  const openTab = async (tab) => {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 6000, 'tab ' + tab);
    await sleep(280);
  };
  const speed = async (n) => {
    await b.click(`[data-action="set-speed"][data-speed="${n}"]`);
    await sleep(120);
  };
  const mut = (body) => b.eval(`(() => { const s = window.OUTPOST_DEBUG.state(); ${body}; return true; })()`);
  const stateInfo = () => b.eval(`(() => {
    const s = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.state();
    if (!s) return null;
    const st = s.story || {};
    const gs = st.gateStyle || {};
    return {
      clockMin: s.clockMin, speed: s.settings && s.settings.speed, status: s.status,
      worldSeed: s.meta && s.meta.worldSeed, saveVersion: s.meta && s.meta.saveVersion,
      flags: { ...(st.flags || {}) },
      evidence: (st.evidenceLog || []).map((e) => ({ id: e.id, kind: e.kind, source: e.source, key: e.key, day: e.day, clock: e.clock })),
      gate: { counts: { ...(gs.counts || {}) }, tone: gs.tone || '' },
      storyAlerts: (s.alerts || []).filter((a) => a.source === 'story').map((a) => ({
        key: a.event_key, titleKey: a.titleKey, severity: a.severity, channel: a.channel, sent: a.sent, suppressed: a.suppressed, created_at: a.created_at,
      })),
      modalCount: document.querySelectorAll('#modal-root > *').length,
      modalStoryText: Array.from(document.querySelectorAll('#modal-root > *')).some((el) => (el.textContent || '').includes(${JSON.stringify(TH_LOG)})),
      storyToasts: Array.from(document.querySelectorAll('.toast')).filter((el) => (el.textContent || '').includes(${JSON.stringify(TH_LOG)})).map((el) => el.textContent.trim()),
      alertsTotal: (s.alerts || []).length,
    };
  })()`);
  const feedInfo = () => b.eval(`(() => {
    const list = document.querySelector('[data-b="feedList"]');
    const de = document.documentElement;
    const rows = list ? Array.from(list.querySelectorAll('.alert-row')).map((r) => ({
      title: ((r.querySelector('.alert-title') || {}).textContent || '').trim(),
      meta: ((r.querySelector('.alert-meta') || {}).textContent || '').replace(/\\s+/g, ' ').trim(),
      cls: r.className,
    })) : [];
    return {
      hasList: !!list,
      count: rows.length,
      storyRows: rows.filter((r) => r.meta.includes('story') && r.meta.includes('SYSTEM')).map((r) => ({ title: r.title, meta: r.meta })),
      logRows: rows.filter((r) => r.title.includes(${JSON.stringify(TH_LOG)})).length,
      scroll: { sw: de.scrollWidth, cw: de.clientWidth, sh: de.scrollHeight, ch: de.clientHeight },
      feedScroll: list ? { sh: list.scrollHeight, ch: list.clientHeight } : null,
    };
  })()`);

  // ── A. fresh boot ────────────────────────────────────────────────────────────
  await b.goto(BASE + QUERY);
  await boot('first');
  await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
  await b.goto(BASE + QUERY);
  await boot('fresh');
  await speed(0);
  await sleep(220);
  const ws = await b.eval(`(() => { const s = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.state(); return s ? (s.meta && s.meta.worldSeed) : null; })()`);
  check('A0. fresh random worldSeed is available from the live state', Number.isFinite(Number(ws)), { ws });
  await flushSave();
  const freshSave = await getSave();
  const freshInfo = await stateInfo();
  check(
    'A. fresh save carries its own worldSeed, SAVE_VERSION 1 and the default story shape (flags {}, empty evidence, neutral gate)',
    !!freshSave && freshSave.meta && freshSave.meta.saveVersion === 1 && freshSave.meta.worldSeed === ws &&
      !!freshSave.story && Object.keys(freshSave.story.flags || {}).length === 0 && (freshSave.story.evidenceLog || []).length === 0 &&
      freshSave.story.gateStyle && freshSave.story.gateStyle.tone === 'neutral' &&
      freshInfo.saveVersion === 1 && freshInfo.worldSeed === ws &&
      freshInfo.gate.counts.open === 0 && freshInfo.gate.counts.guarded === 0 && freshInfo.gate.counts.closed === 0,
    { ws, saveVersion: freshSave && freshSave.meta && freshSave.meta.saveVersion, gate: freshInfo.gate, modalCount: freshInfo.modalCount }
  );

  // ── B. beat 1 (first_morning) fires in the real loop ────────────────────────
  const b1 = getStoryBeat('first_morning');
  const day1 = beatPlanDay(b1, ws);
  const clock1 = (day1 - 1) * 1440 + b1.fireMin;
  await mut(`
    s.clockMin = ${clock1 - 4}; s.settings.speed = 0; s.status = 'playing';
    s.energy.battery.soc = 62; s.energy.inverter.blackout = false;
    s.operator.stress = Math.min(s.operator.stress, 35); s.operator.hp = Math.max(s.operator.hp, 80);
    if (s.crisis) { s.crisis.active = null; if (s.crisis.queue) s.crisis.queue = []; }
    if (s.home) s.home.event = null; if (s.visitors) s.visitors.event = null; if (s.outpost) s.outpost.event = null;
  `);
  const modalBeforeA = (await stateInfo()).modalCount;
  await speed(4);
  await b.waitFor(`window.OUTPOST_DEBUG.state().story.flags.beat_first_morning === ${day1}`, 9000, 'first_morning beat');
  await speed(0);
  await sleep(260);
  const infoA = await stateInfo();
  const evA = infoA.evidence.find((e) => e.id === 'beat:first_morning');
  const alA = infoA.storyAlerts.find((a) => a.key === 'STORY:first_morning');
  check(
    'B. first_morning fires at its planned minute (feed-only): flag=day, evidence log, quiet info alert, counters, no popup/toast',
    infoA.flags.beat_first_morning === day1 && infoA.flags.story_last_beat_day === day1 && infoA.flags.story_beats_fired === 1 &&
      !!evA && evA.kind === 'log' && evA.source === 'story' && evA.key === 'story.evidence.first_morning' && evA.day === day1 &&
      !!alA && alA.titleKey === 'alert.story.first_morning' && alA.severity === 'info' && alA.channel === 'SYSTEM' && alA.sent === true && alA.suppressed === null && alA.created_at === clock1 &&
      infoA.modalCount <= modalBeforeA && !infoA.modalStoryText && infoA.storyToasts.length === 0,
    { day1, flag: infoA.flags.beat_first_morning, evA, alA, modals: infoA.modalCount, beforeModal: modalBeforeA, storyToasts: infoA.storyToasts }
  );

  // ── C. COMMAND feed paints the quiet log row + layout fits 1440×900 ─────────
  await openTab('command');
  await sleep(300);
  const feedA = await feedInfo();
  await b.shot('p1-feed-story');
  check(
    'C. COMMAND feed shows one quiet "OUTPOST LOG" row (SYSTEM · story, info style) and the page fits 1440×900 without scrolling',
    feedA.hasList && feedA.logRows === 1 && feedA.storyRows.length === 1 && feedA.storyRows[0].title === TH_TITLE1 &&
      feedA.storyRows[0].meta.includes('SYSTEM') && feedA.storyRows[0].meta.includes('· story') &&
      feedA.scroll.sw <= feedA.scroll.cw + 1 && feedA.scroll.sh <= feedA.scroll.ch + 1,
    { logRows: feedA.logRows, storyRows: feedA.storyRows, scroll: feedA.scroll }
  );

  // ── D. beat 2 fires on its planned day with min gap >= 2 ─────────────────────
  const cands = ['first_harvest', 'first_crisis', 'stored_light', 'first_compost', 'cold_chain']
    .map((id) => getStoryBeat(id))
    .filter((d) => beatPlanDay(d, ws) >= day1 + STORY_MIN_GAP_DAYS)
    .sort((a, c) => beatPlanDay(a, ws) - beatPlanDay(c, ws) || a.ord - c.ord);
  const b2 = cands[0];
  if (!b2) throw new Error('no second beat candidate fits the gap for this seed');
  const day2 = beatPlanDay(b2, ws);
  const clock2 = (day2 - 1) * 1440 + b2.fireMin;
  const cond2 = {
    first_harvest: 's.stats.harvests = Math.max(1, s.stats.harvests);',
    first_crisis: 's.stats.crises = Math.max(1, s.stats.crises);',
    stored_light: 's.energy.battery.soc = 76; s.energy.inverter.blackout = false;',
    first_compost: 's.stats.compostApplied = Math.max(1, s.stats.compostApplied);',
    cold_chain: 's.energy.relays.FREEZER.on = true; s.freezer.tempC = Math.min(s.freezer.tempC, s.freezer.spoilC - 2);',
  }[b2.id];
  await mut(`
    s.clockMin = ${clock2 - 4}; s.settings.speed = 0; s.status = 'playing';
    s.energy.battery.soc = Math.max(s.energy.battery.soc, 62); s.energy.inverter.blackout = false;
    s.operator.stress = Math.min(s.operator.stress, 35); s.operator.hp = Math.max(s.operator.hp, 80);
    if (s.crisis) { s.crisis.active = null; if (s.crisis.queue) s.crisis.queue = []; }
    if (s.home) s.home.event = null; if (s.visitors) s.visitors.event = null; if (s.outpost) s.outpost.event = null;
    ${cond2}
  `);
  await speed(4);
  await b.waitFor(`window.OUTPOST_DEBUG.state().story.flags[${JSON.stringify(`beat_${b2.id}`)}] === ${day2}`, 9000, 'beat ' + b2.id);
  await speed(0);
  await sleep(260);
  const infoB = await stateInfo();
  const evB = infoB.evidence.find((e) => e.id === `beat:${b2.id}`);
  const alB = infoB.storyAlerts.find((a) => a.key === `STORY:${b2.id}`);
  check(
    'D. second beat fires on its planned day (pacing: gap >= 2 days, one per day) with its own flag, evidence and quiet alert',
    day2 - day1 >= STORY_MIN_GAP_DAYS && infoB.flags[`beat_${b2.id}`] === day2 && infoB.flags.story_beats_fired === 2 &&
      infoB.flags.story_last_beat_day === day2 && !!evB && evB.source === 'story' && evB.key === `story.evidence.${b2.id}` &&
      !!alB && alB.titleKey === `alert.story.${b2.id}` && alB.severity === 'info' && alB.created_at === clock2 &&
      infoB.storyAlerts.length === 2 && infoB.evidence.filter((e) => e.source === 'story').length === 2,
    { beat: b2.id, day1, day2, gap: day2 - day1, flag: infoB.flags[`beat_${b2.id}`], evB, alB }
  );

  // ── E. feed shows both logs; no stacked popups ──────────────────────────────
  await sleep(300);
  const feedB = await feedInfo();
  const infoB2 = await stateInfo();
  await b.shot('p1-feed-two-beats');
  check(
    'E. feed shows both OUTPOST LOG rows (info severity) and no story beat ever stacked a popup or toast',
    feedB.logRows === 2 && feedB.storyRows.length === 2 && infoB2.modalCount <= 1 && !infoB2.modalStoryText && infoB2.storyToasts.length === 0,
    { logRows: feedB.logRows, storyRows: feedB.storyRows.map((r) => r.title), modals: infoB2.modalCount, storyToasts: infoB2.storyToasts }
  );

  // ── F. visitor hook through the real DECISION UI (turn away → guarded) ──────
  let vRow = null;
  let vDay = 0;
  for (let d = day2 + 1; d <= day2 + 14 && !vRow; d++) {
    const rows = visitorSchedule(ws, d);
    if (rows && rows.length) {
      vRow = rows[0];
      vDay = d;
    }
  }
  if (!vRow) throw new Error('no visitor row in the next 14 days for this seed');
  const clockV = (vDay - 1) * 1440 + vRow.startMin + 5;
  const fixture = {
    id: vRow.id,
    visitorId: vRow.visitorId,
    trait: vRow.trait,
    intent: vRow.intent,
    rare: !!vRow.rare,
    day: vDay,
    startClock: clockV,
    deadlineClock: clockV + 60,
    startMin: vRow.startMin,
    endMin: vRow.endMin,
    durMin: vRow.durMin,
    clues: (vRow.clues || []).map((c) => ({ id: c.id, at: c.at })),
    viewed: false,
    return: false,
    stage: 0,
  };
  await mut(`
    s.clockMin = ${clockV}; s.settings.speed = 0; s.status = 'playing';
    if (s.crisis) { s.crisis.active = null; if (s.crisis.queue) s.crisis.queue = []; }
    if (s.home) s.home.event = null; if (s.outpost) s.outpost.event = null;
    s.visitors.event = ${JSON.stringify(fixture)};
  `);
  await flushSave();
  await b.goto(BASE + QUERY);
  await boot('visitor fixture');
  await openTab('warroom');
  await sleep(350);
  const modalBeforeF = await b.eval(`document.querySelectorAll('#modal-root > *').length`);
  const clicked = await b.eval(`(() => {
    const sel = '[data-action="visitor-choice"][data-id="turn_away"]';
    const modal = document.querySelector('#modal-root ' + sel);
    const card = document.querySelector('#stage ' + sel);
    const el = modal || card;
    if (!el) return { ok: false, modal: false, card: false };
    el.click();
    return { ok: true, modal: !!modal, card: !!card };
  })()`);
  await b.waitFor(`window.OUTPOST_DEBUG.state().visitors.event === null`, 5000, 'visitor resolved');
  await sleep(280);
  const infoF = await stateInfo();
  const clueIds = (vRow.clues || []).map((c) => c.id);
  const clueEv = infoF.evidence.filter((e) => e.source === 'visitor');
  const cluesOk = clueIds.length >= 1 && clueIds.every((id) => {
    const e = clueEv.find((x) => x.id === `clue:${vRow.visitorId}:${id}`);
    return !!e && e.kind === 'clue' && e.key === `story.evidence.clue_${id}`;
  });
  await b.shot('p1-gate-guarded');
  check(
    'F. visitor turn-away via the real card: gateStyle guarded +1 (tone guarded), visitor_count=1, turned_away flag, clue evidence deduped, single-layer modal',
    clicked.ok && infoF.gate.counts.guarded === 1 && infoF.gate.tone === 'guarded' && infoF.gate.counts.open === 0 && infoF.gate.counts.closed === 0 &&
      infoF.flags.visitor_count === 1 && infoF.flags.turned_away_visitor === true && !infoF.flags.greeted_visitor &&
      cluesOk && infoF.modalCount <= Math.max(modalBeforeF, 1),
    { clicked, gate: infoF.gate, flags: { visitor_count: infoF.flags.visitor_count, turned_away_visitor: infoF.flags.turned_away_visitor }, visitorId: vRow.visitorId, clueIds, clueEv, modals: infoF.modalCount, modalBeforeF }
  );

  // ── G. save persists story state at SAVE_VERSION 1 ──────────────────────────
  await flushSave();
  await sleep(180);
  const saveG = await getSave();
  const sStory = (saveG && saveG.story) || {};
  const sFlags = sStory.flags || {};
  const sEv = sStory.evidenceLog || [];
  check(
    'G. save persists story flags/evidence/gateStyle at SAVE_VERSION 1 (beat days kept, no reset)',
    !!saveG && saveG.meta.saveVersion === 1 && saveG.meta.worldSeed === ws &&
      sFlags.beat_first_morning === day1 && sFlags[`beat_${b2.id}`] === day2 && sFlags.story_beats_fired === 2 && sFlags.turned_away_visitor === true &&
      sStory.gateStyle && sStory.gateStyle.counts.guarded === 1 && sStory.gateStyle.tone === 'guarded' &&
      sEv.some((e) => e.id === 'beat:first_morning') && sEv.some((e) => e.id === `beat:${b2.id}`) && cluesOk &&
      clueIds.every((id) => sEv.some((e) => e.id === `clue:${vRow.visitorId}:${id}`)),
    { saveVersion: saveG && saveG.meta && saveG.meta.saveVersion, beat1: sFlags.beat_first_morning, beat2: sFlags[`beat_${b2.id}`], fired: sFlags.story_beats_fired, gate: sStory.gateStyle, ev: sEv.length }
  );

  // ── H. reload: progress survives, ticking does not refire or reset ──────────
  await b.goto(BASE + QUERY);
  await boot('persist reload');
  await openTab('command');
  await sleep(320);
  const infoH0 = await stateInfo();
  const feedH0 = await feedInfo();
  const clockH0 = infoH0.clockMin;
  await speed(4);
  await sleep(1400);
  await speed(0);
  await sleep(260);
  const infoH1 = await stateInfo();
  const feedH1 = await feedInfo();
  await b.shot('p1-reload-feed');
  check(
    'H. after reload the fired beat days/evidence/gate survive and ticking neither refires nor resets them; feed still shows 2 OUTPOST LOG rows',
    infoH0.flags.beat_first_morning === day1 && infoH0.flags[`beat_${b2.id}`] === day2 && infoH0.flags.story_beats_fired === 2 &&
      infoH0.gate.tone === 'guarded' && infoH0.gate.counts.guarded === 1 &&
      infoH0.storyAlerts.length === 2 && feedH0.logRows === 2 &&
      infoH1.clockMin > clockH0 && infoH1.flags.beat_first_morning === day1 && infoH1.flags[`beat_${b2.id}`] === day2 &&
      infoH1.flags.story_beats_fired === 2 && infoH1.storyAlerts.length === 2 &&
      infoH1.evidence.filter((e) => e.source === 'story').length === 2 && feedH1.logRows === 2,
    { clockH0, clockH1: infoH1.clockMin, fired: infoH1.flags.story_beats_fired, storyAlerts: infoH1.storyAlerts.length, logRows: feedH1.logRows, feedStoryRows: feedH1.storyRows }
  );

  // ── I. legacy save (no story field) at Day 60: silent hydrate, no burst ─────
  const legacy = JSON.parse(JSON.stringify(await getSave()));
  delete legacy.story;
  legacy.status = 'playing';
  legacy.defeatReason = '';
  legacy.clockMin = 59 * 1440 + 600; // Day 60 10:00
  legacy.settings.speed = 0;
  legacy.alerts = (legacy.alerts || []).filter((a) => a.source !== 'story');
  if (legacy.crisis) {
    legacy.crisis.active = null;
    if (legacy.crisis.queue) legacy.crisis.queue = [];
  }
  if (legacy.visitors) legacy.visitors.event = null;
  if (legacy.home) legacy.home.event = null;
  if (legacy.outpost) legacy.outpost.event = null;
  // Leave the game page first: navigating away fires beforeunload → saveNow(), which would overwrite
  // the legacy fixture with the live in-memory state. Writing from a neutral same-origin page avoids that.
  await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
  await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(legacy))}); return true; } catch { return false; } })()`);
  await b.goto(BASE + QUERY);
  await boot('legacy reload');
  await speed(4);
  await sleep(1400);
  await speed(0);
  await sleep(280);
  const infoI = await stateInfo();
  const legacyDay60 = 59 * 1440 + 600;
  const expired = STORY_BEATS.filter((d) => (d.closeDay - 1) * 1440 + d.fireMin < legacyDay60);
  const pending = STORY_BEATS.filter((d) => (d.closeDay - 1) * 1440 + d.fireMin >= legacyDay60);
  const missedOk = expired.length === 12 && expired.every((d) => infoI.flags[`beat_${d.id}`] === 0);
  const pendingOk = pending.length === 2 && pending.every((d) => infoI.flags[`beat_${d.id}`] === undefined);
  await openTab('command');
  await sleep(300);
  const feedI = await feedInfo();
  await flushSave();
  const saveI = await getSave();
  await b.shot('p1-legacy-silent');
  check(
    'I. legacy save without story hydrates defaults at Day 60, marks 12 expired windows missed silently, zero story alerts/evidence/feed rows (no burst)',
    missedOk && pendingOk && infoI.storyAlerts.length === 0 && infoI.evidence.length === 0 && infoI.flags.story_beats_fired === undefined &&
      infoI.flags.story_last_beat_day === undefined && feedI.logRows === 0 && feedI.storyRows.length === 0 &&
      !!saveI && saveI.meta.saveVersion === 1 && !!saveI.story && saveI.meta.worldSeed === ws,
    { expired: expired.length, pending: pending.map((d) => d.id), missedOk, pendingOk, storyAlerts: infoI.storyAlerts.length, evidence: infoI.evidence.length, fired: infoI.flags.story_beats_fired, feedLogRows: feedI.logRows, saveVersion: saveI && saveI.meta && saveI.meta.saveVersion }
  );

  // ── J. errors ───────────────────────────────────────────────────────────────
  const errs = (b.errors || []).filter((e) => !/favicon/.test(e));
  check('J. no page errors (errors: [])', errs.length === 0, { errors: errs });
} catch (err) {
  check('run completed without throwing', false, String(err && err.stack ? err.stack : err));
  console.error(err);
} finally {
  try {
    if (b && b.close) await b.close();
  } catch {
    /* ignore */
  }
  try {
    server.kill();
  } catch {
    /* ignore */
  }
}

const failed = results.filter((r) => !r.ok);
const passed = results.length - failed.length;
console.log('');
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(`  - ${f.name}`);
}
console.log(`P1 QA: ${passed}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
