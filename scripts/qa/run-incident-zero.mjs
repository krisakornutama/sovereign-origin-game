// scripts/qa/run-incident-zero.mjs — S6 browser QA: the "Incident Zero" opening demo.
// Fresh new game → Incident Zero is active with all defense layers off → the player opens
// WAR-ROOM ▸ CYBER DEFENSE, sees the 4 wave chips turn green as layers go on, and presses
// INTERCEPT. Covers both outcomes (all off = real S5 losses; all on = 4/4 blocked + XP),
// SKIP, persistence across reload and layout fit at 1440×900 / 1280×800.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-incident-zero.mjs`.

import { launch, sleep } from './cdp.mjs';

const BASE = process.env.QA_URL || 'http://localhost:5173/';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 240)}` : ''}`);
}

const b = await launch({ port: 9339, profile: 'profile-s6' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const vText = (sel) => b.eval(`(document.querySelector(${JSON.stringify('[data-b="cyberView"] ' + sel)})?.textContent || '').replace(/\\s+/g, ' ').trim()`);
  const cyVisible = () => b.eval(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"]') && !document.querySelector('[data-b="cyberView"]').classList.contains('hidden')`);

  async function freshBoot() {
    // Leave the app (so its pagehide autosave cannot write back), wipe storage, then open a brand-new game.
    await b.goto(BASE + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
    await b.goto(BASE + '?tutorial=0');
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot fresh');
    await sleep(200);
    // S13: a fresh run opens on the title screen — press NEW GAME like a real player.
    const titleUp = await b.eval(`!document.getElementById('title')?.classList.contains('hidden')`);
    if (titleUp) {
      await b.click('[data-action="title-start"]');
      await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup panel');
      await b.click('[data-action="title-setup-start"]');
      await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title dismissed');
      // S37: the prologue pauses the run and blocks saves until it is dismissed; skip it like a player.
      await b.waitFor(`(() => { const p = document.getElementById('prologue'); return !!p && !p.classList.contains('hidden'); })()`, 5000, 'prologue auto-show');
      await b.click('[data-b="prologueSkip"]');
      await b.waitFor(`document.getElementById('prologue')?.classList.contains('hidden') === true`, 5000, 'prologue skipped');
      await sleep(150);
    }
    // Pausing the clock persists the fresh run right away (autosave would otherwise wait ~10 s).
    await b.click('[data-action="set-speed"][data-speed="0"]');
    await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.incident && s.incident.status === 'active' && s.incident.startedClock === 360); })()`, 5000, 'fresh save');
    await sleep(120);
  }

  async function openCyber() {
    await b.click('[data-action="set-tab"][data-tab="warroom"]');
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] .war-subnav')`, 5000, 'war subnav');
    await b.click('.war-view-btn[data-view="cyber"]');
    await b.waitFor(`document.querySelector('#stage .tab.is-active')?.dataset.warView === 'cyber' && !document.querySelector('[data-b="cyberView"]').classList.contains('hidden')`, 5000, 'cyber view');
    await sleep(250);
  }
  async function setDef(id, on) {
    const s = await getSave();
    if (!!s.cyber.defenses[id] === !!on) return;
    await b.click(`[data-action="cyber-toggle"][data-id="${id}"]`);
    await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.defenses[${JSON.stringify(id)}] === ${!!on}); })()`, 3000, `defense ${id}=${on}`);
    await sleep(140);
  }
  const waveChips = () => b.eval(`[...document.querySelectorAll('[data-b="cyberView"] [data-b="incidentWaves"] .incident-wave')].map((el) => ({ cls: el.className.replace('incident-wave ', ''), txt: el.textContent.replace(/\\s+/g, ' ').trim() }))`);
  const toastsText = () => b.eval(`[...document.querySelectorAll('#toast-root .toast')].map((el) => (el.textContent || '').trim()).join(' | ')`);
  async function waitNoToasts(timeout = 5000) {
    try {
      await b.waitFor(`document.querySelectorAll('#toast-root .toast').length === 0`, timeout, 'toasts cleared');
    } catch {
      /* non-fatal */
    }
  }
  const layout = () => b.eval(`(() => {
    const view = document.querySelector('#stage .tab.is-active .war-view-cyber');
    const de = document.documentElement;
    const fire = view.querySelector('.fire-card');
    const strip = view.querySelector('[data-b="incidentStrip"]');
    const r = (el) => { const q = el.getBoundingClientRect(); return { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom) }; };
    const fr = r(fire); const sr = strip ? r(strip) : null;
    const inside = (a, p) => a.l >= p.l - 1 && a.r <= p.r + 1 && a.t >= p.t - 1 && a.b <= p.b + 1;
    return {
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      stripIn: sr ? inside(sr, fr) : false,
      clipped: [fire, view.querySelector('.posture-card')].filter((c) => c.scrollHeight > c.clientHeight + 4 || c.scrollWidth > c.clientWidth + 4).map((c) => c.className),
      stripH: sr ? sr.b - sr.t : 0,
    };
  })()`);

  // ── A. fresh boot: armed, cold start, message shown ──────────────────────────
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await freshBoot();
  const s0 = await getSave();
  const defs0 = Object.values(s0.cyber.defenses);
  check('fresh new game starts Incident Zero active with every defense layer OFF (cold start)', s0.incident.status === 'active' && s0.incident.startedClock === 360 && s0.incident.deadlineClock === 600 && defs0.every((v) => v === false), JSON.stringify({ st: s0.incident, defs: s0.cyber.defenses }));
  check('incoming-attack alert is in the real alert feed', (s0.alerts[0] || {}).titleKey === 'alert.incident_zero_start' && s0.alerts[0].severity === 'critical', JSON.stringify(s0.alerts[0] || {}));
  const bootToast = await toastsText();
  check('boot shows the Incident Zero guidance toast', bootToast.includes('INCIDENT ZERO') && bootToast.includes('WAR-ROOM'), bootToast);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(150);
  await waitNoToasts(4000);

  // ── B. losing path: intercept with every layer off → real S5 losses ─────────
  const dryBefore = s0.food.kcalDry;
  const waterBefore = s0.farm.water.tankL;
  const stressBefore = s0.operator.stress;
  const relaysOnBefore = Object.keys(s0.energy.relays).filter((k) => s0.energy.relays[k].on);
  await openCyber();
  const strip0 = await b.eval(`(() => {
    const q = (s) => document.querySelector('[data-b="cyberView"] ' + s);
    const st = q('[data-b="incidentStrip"]');
    return {
      hidden: st.classList.contains('hidden'), active: st.classList.contains('is-active'),
      text: (q('[data-b="incidentText"]')?.textContent || '').trim(),
      clock: (q('[data-b="incidentClock"]')?.textContent || '').trim(),
      goDisabled: q('[data-b="incidentGo"]')?.disabled, skipDisabled: q('[data-b="incidentSkip"]')?.disabled,
      goText: (q('[data-b="incidentGo"]')?.textContent || '').trim(),
    };
  })()`);
  check('cyber view shows the active Incident Zero strip: 0/5 layers, countdown, intercept + skip enabled', !strip0.hidden && strip0.active && strip0.text.includes('0/5') && /เหลือ\s+\d+\s+ชม/.test(strip0.clock) && strip0.goDisabled === false && strip0.skipDisabled === false, JSON.stringify(strip0));
  const chips0 = await waveChips();
  check('4 wave chips all read "will breach" while every layer is off', chips0.length === 4 && chips0.every((c) => c.cls === 'is-bad' && c.txt.includes('จะทะลุ')), JSON.stringify(chips0));
  const layA = await layout();
  check('1440×900: active strip fits inside the live-fire card with no clipping / page scroll', layA.doc.sw <= layA.doc.cw + 1 && layA.doc.sh <= layA.doc.ch + 1 && layA.stripIn && layA.clipped.length === 0, JSON.stringify(layA));

  await b.click('[data-action="incident-intercept"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.incident && s.incident.status === 'lost'); })()`, 5000, 'incident lost');
  await sleep(220);
  const sLost = await getSave();
  const lostText = await vText('[data-b="incidentText"]');
  const lostClock = await vText('[data-b="incidentClock"]');
  const chipsLost = await waveChips();
  const lostToast = await toastsText();
  check('INTERCEPT with 0 layers → lost: result says 4 of 4 breached', sLost.incident.status === 'lost' && sLost.incident.result.blockedCount === 0 && sLost.incident.result.total === 4 && lostText.includes('ทะลุ 4 จาก 4') && lostClock === '—', `${lostText} | ${lostClock}`);
  check('real S5 losses applied: water −150 L, dry food −8%, stress up, relays cut, 4 breaches logged', Math.abs(sLost.farm.water.tankL - (waterBefore - 150)) < 0.01 && sLost.food.kcalDry < dryBefore && sLost.operator.stress > stressBefore && Object.values(sLost.energy.relays).every((r) => r.on === false) && sLost.cyber.threat.breaches === 4 && sLost.stats.incidentZeroLost === 1 && relaysOnBefore.length >= 1, JSON.stringify({ water: sLost.farm.water.tankL, dry: Math.round(sLost.food.kcalDry), stress: sLost.operator.stress, breaches: sLost.cyber.threat.breaches, relaysOn: relaysOnBefore.length }));
  check('result UI: strip switches to lost style, buttons disabled, wave chips show the real outcome', chipsLost.length === 4 && chipsLost.every((c) => c.cls === 'is-bad') && (await b.eval(`document.querySelector('[data-b="cyberView"] [data-b="incidentStrip"]').classList.contains('is-lost')`)) && (await b.eval(`document.querySelector('[data-b="cyberView"] [data-b="incidentGo"]').disabled === true`)), JSON.stringify(chipsLost));
  check('lost toast + critical incident alert are shown', lostToast.includes('INCIDENT ZERO') && (sLost.alerts[0] || {}).titleKey === 'alert.incident_zero_lost', `${lostToast} | ${(sLost.alerts[0] || {}).titleKey}`);

  // ── C. reload keeps the resolved incident ────────────────────────────────────
  await b.reload();
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
  await sleep(250);
  await openCyber();
  const sReload = await getSave();
  const reloadText = await vText('[data-b="incidentText"]');
  check('reload keeps the lost incident, its result and the lost UI', sReload.incident.status === 'lost' && sReload.incident.result.blockedCount === 0 && reloadText.includes('ทะลุ 4 จาก 4') && (await b.eval(`document.querySelector('[data-b="cyberView"] [data-b="incidentStrip"]').classList.contains('is-lost')`)), `${sReload.incident.status} | ${reloadText}`);

  // ── D. winning path: fresh game → enable all 5 layers → 4/4 blocked ─────────
  await freshBoot();
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(120);
  await waitNoToasts(3500);
  const sWin0 = await getSave();
  await openCyber();
  const seen = [];
  for (const id of ['canonical', 'waf', 'param', 'hmac', 'rateLimit']) {
    await setDef(id, true);
    seen.push({ id, chips: (await waveChips()).map((c) => c.cls) });
  }
  const chipsAll = await waveChips();
  const winText0 = await vText('[data-b="incidentText"]');
  check('as layers go on, wave chips flip green one by one (canonical→traversal, waf/param→sqli, hmac→forged, rateLimit→burst)', seen[0].chips[0].includes('is-ok') && seen[1].chips[1].includes('is-ok') && seen[3].chips[2].includes('is-ok') && seen[4].chips[3].includes('is-ok') && chipsAll.every((c) => c.cls === 'is-ok'), JSON.stringify(seen.map((x) => x.chips)));
  check('strip text shows 5/5 layers on before intercepting', winText0.includes('5/5') && chipsAll.every((c) => c.txt.includes('กันได้')), winText0);
  const xp0 = sWin0.operator.xp;
  await b.click('[data-action="incident-intercept"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.incident && s.incident.status === 'won'); })()`, 5000, 'incident won');
  await sleep(220);
  const sWon = await getSave();
  const wonText = await vText('[data-b="incidentText"]');
  const wonToast = await toastsText();
  check('INTERCEPT with all 5 layers → won: 4/4 blocked, +40 XP, zero losses', sWon.incident.status === 'won' && sWon.incident.result.blockedCount === 4 && sWon.operator.xp === xp0 + 40 && sWon.stats.incidentZeroWins === 1 && sWon.food.kcalDry > sWin0.food.kcalDry * 0.8 && sWon.farm.water.tankL === sWin0.farm.water.tankL && sWon.cyber.threat.breaches === 0 && Object.values(sWon.energy.relays).some((r) => r.on === true), JSON.stringify({ b: sWon.incident.result.blockedCount, xp: sWon.operator.xp, xp0, breaches: sWon.cyber.threat.breaches }));
  check('won UI + toast: "บล็อกได้ครบ 4/4", strip is-won, buttons disabled', wonText.includes('บล็อกได้ครบ 4/4') && wonToast.includes('INCIDENT ZERO') && (await b.eval(`document.querySelector('[data-b="cyberView"] [data-b="incidentStrip"]').classList.contains('is-won')`)) && (await b.eval(`document.querySelector('[data-b="cyberView"] [data-b="incidentGo"]').disabled === true`)), `${wonText} | ${wonToast}`);
  check('won alert is in the feed (and no incident-zero-lost alert exists)', (sWon.alerts[0] || {}).titleKey === 'alert.incident_zero_won' && !sWon.alerts.some((a) => a.titleKey === 'alert.incident_zero_lost'), (sWon.alerts[0] || {}).titleKey);

  // ── E. layout with the strip visible at 1280×800 ─────────────────────────────
  await b.viewport(1280, 800);
  await sleep(260);
  const layB = await layout();
  check('1280×800: strip fits inside the live-fire card with no clipping / page scroll', layB.doc.sw <= layB.doc.cw + 1 && layB.doc.sh <= layB.doc.ch + 1 && layB.stripIn && layB.clipped.length === 0, JSON.stringify(layB));
  await b.viewport(1440, 900);

  // ── F. skip path on a third fresh game ──────────────────────────────────────
  await freshBoot();
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(120);
  const sSkip0 = await getSave();
  await openCyber();
  await b.click('[data-action="incident-skip"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.incident && s.incident.status === 'skipped'); })()`, 5000, 'incident skipped');
  await sleep(200);
  const sSkipped = await getSave();
  const stripHidden = await b.eval(`document.querySelector('[data-b="cyberView"] [data-b="incidentStrip"]').classList.contains('hidden')`);
  check('SKIP closes the demo: status skipped, strip hidden, no reward and no losses', sSkipped.incident.status === 'skipped' && sSkipped.stats.incidentZeroSkipped === 1 && stripHidden && sSkipped.food.kcalDry === sSkip0.food.kcalDry && sSkipped.farm.water.tankL === sSkip0.farm.water.tankL && sSkipped.operator.xp === sSkip0.operator.xp && sSkipped.cyber.threat.breaches === 0, JSON.stringify({ st: sSkipped.incident.status, hidden: stripHidden }));

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole Incident Zero run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nincident zero QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 300)}` : ''}`);
  process.exitCode = 1;
}
