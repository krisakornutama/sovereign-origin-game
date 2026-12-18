// scripts/qa/run-cyber-impact.mjs — S5 browser QA: cyber-defense results change the real game.
// Drives the real UI: turn layers off → fire an attack preset → the game loses dry food /
// relays / containers; blocked requests cost nothing; the impact line, breach chip, toast,
// alert feed and saved state all show it and survive a reload.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-cyber-impact.mjs`.

import { launch, sleep } from './cdp.mjs';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 240)}` : ''}`);
}

const b = await launch({ port: 9338, profile: 'profile-s5' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const cySel = (sel) => `[data-b="cyberView"] ${sel}`;
  const vText = (sel) => b.eval(`(document.querySelector(${JSON.stringify(cySel(sel))})?.textContent || '').replace(/\\s+/g, ' ').trim()`);
  const toastsText = () => b.eval(`[...document.querySelectorAll('#toast-root .toast')].map((el) => (el.textContent || '').trim()).join(' | ')`);

  async function setDef(id, on) {
    const s = await getSave();
    if (!!s.cyber.defenses[id] === !!on) return;
    await b.click(`[data-action="cyber-toggle"][data-id="${id}"]`);
    await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.defenses[${JSON.stringify(id)}] === ${!!on}); })()`, 3000, `defense ${id}=${on}`);
    await sleep(140);
  }
  async function resetRate() {
    await b.click('[data-action="cyber-reset-rate"]');
    await sleep(90);
  }
  async function sendPreset(id) {
    await resetRate();
    await b.click(`[data-action="cyber-preset"][data-id="${id}"]`);
    await sleep(60);
    const before = await getSave();
    const req0 = before.cyber.counters.requests;
    await b.click('[data-action="cyber-send"]');
    await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.counters.requests > ${req0}); })()`, 5000, `request via ${id}`);
    await sleep(160);
    return getSave();
  }

  // ── fresh boot at 1440×900, paused clock, WAR-ROOM ▸ CYBER DEFENSE ────────────
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
  await b.reload();
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot fresh');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(120);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] .war-subnav')`, 5000, 'war subnav');
  await b.click('.war-view-btn[data-view="cyber"]');
  await b.waitFor(`document.querySelector('#stage .tab.is-active')?.dataset.warView === 'cyber' && !document.querySelector('[data-b="cyberView"]').classList.contains('hidden')`, 5000, 'cyber view');
  await sleep(250);

  // ── A. initial impact line ────────────────────────────────────────────────────
  const s0 = await getSave();
  check('fresh save has zero threat counters and an empty threat log', s0.cyber.threat.blocked === 0 && s0.cyber.threat.breaches === 0 && Array.isArray(s0.cyber.threat.log) && s0.cyber.threat.log.length === 0, JSON.stringify(s0.cyber.threat));
  const line0 = await vText('[data-b="impactLine"]');
  const chip0 = await vText('[data-b="breachChip"]');
  check('posture card shows the impact line + breach chip (TH: risk 2%/hr at grade A)', line0 === 'กันได้ 0 · ทะลุ 0 · เสี่ยง 2%/ชม.' && chip0 === 'ทะลุ 0', `${line0} | ${chip0}`);

  // ── B. blocked SQLi costs the game nothing ────────────────────────────────────
  const dryBeforeBlock = s0.food.kcalDry;
  const sBlocked = await sendPreset('sqli');
  check('SQLi with WAF+param on is blocked and leaves dry food untouched', sBlocked.cyber.lastResult.verdict === 'blocked' && sBlocked.cyber.lastResult.code === 'waf_sqli' && sBlocked.food.kcalDry === dryBeforeBlock && sBlocked.cyber.threat.breaches === 0, JSON.stringify({ v: sBlocked.cyber.lastResult.verdict, dry: sBlocked.food.kcalDry, before: dryBeforeBlock }));

  // ── C. WAF + param off → SQLi reaches the origin → real dry-food loss ─────────
  await setDef('waf', false);
  await setDef('param', false);
  const line1 = await vText('[data-b="impactLine"]');
  check('impact line follows the posture: 3 layers off? no — 55/C shows risk 13.3%/hr', line1 === 'กันได้ 0 · ทะลุ 0 · เสี่ยง 13.3%/ชม.', line1);
  const beforeAtk = await getSave();
  const expectLoss = Math.min(Math.round(((beforeAtk.food.kcalDry * 0.08) / 10)) * 10, 12000);
  const sAtk = await sendPreset('sqli');
  check('allowed SQLi is a bench breach: verdict allowed, threat.breaches + log(source bench)', sAtk.cyber.lastResult.verdict === 'allowed' && sAtk.cyber.threat.breaches === 1 && sAtk.cyber.threat.log[0].source === 'bench' && sAtk.cyber.threat.log[0].attackId === 'sqli' && sAtk.cyber.threat.log[0].breached === true, JSON.stringify(sAtk.cyber.threat.log[0]));
  check('real resource loss: dry food drops by 8% (rounded to 10, cap 12000)', sAtk.food.kcalDry === beforeAtk.food.kcalDry - expectLoss && sAtk.cyber.threat.loss.kcal === expectLoss && sAtk.stats.cyberBreaches === 1 && sAtk.stats.cyberLossKcal === expectLoss, JSON.stringify({ before: beforeAtk.food.kcalDry, after: sAtk.food.kcalDry, expectLoss }));
  const a0 = sAtk.alerts[0] || {};
  check('a critical cyber alert is added to the real alert feed', a0.titleKey === 'alert.cyber_breach' && a0.severity === 'critical' && a0.source === 'cyber', JSON.stringify({ k: a0.titleKey, sev: a0.severity }));
  const toastText = await toastsText();
  check('toast warns that the request reached the backend with the real effect', toastText.includes('คำขอทะลุถึงระบบหลังบ้าน') && toastText.includes(String(expectLoss)), toastText);
  const fireImpact = await vText('[data-b="fireResult"] .fr-impact');
  check('live-fire result shows the game effect line', fireImpact.includes('ผลต่อเกม:') && fireImpact.includes(String(expectLoss)) && fireImpact.includes('kcal'), fireImpact);
  const line2 = await vText('[data-b="impactLine"]');
  const chip2 = await vText('[data-b="breachChip"]');
  check('impact line + breach chip update in place after the breach', line2.includes('ทะลุ 1') && line2.includes('13.3%/ชม.') && chip2 === 'ทะลุ 1', `${line2} | ${chip2}`);
  const title2 = await b.eval(`document.querySelector('[data-b="cyberView"] [data-b="impactLine"]')?.title || ''`);
  check('impact tooltip tells the last breach, its effect and the cumulative loss', title2.includes('ทะลุล่าสุด') && title2.includes('SQL') && title2.includes(String(expectLoss)) && title2.includes('ความเสียหายสะสม'), title2);

  // ── D. restore WAF+param → same SQLi is blocked again, no extra loss ─────────
  await setDef('waf', true);
  await setDef('param', true);
  const before2 = await getSave();
  const sBlocked2 = await sendPreset('sqli');
  check('after re-enabling the layers SQLi is blocked again and nothing else is lost', sBlocked2.cyber.lastResult.verdict === 'blocked' && sBlocked2.food.kcalDry === before2.food.kcalDry && sBlocked2.cyber.threat.breaches === 1, JSON.stringify({ v: sBlocked2.cyber.lastResult.verdict, dry: sBlocked2.food.kcalDry }));

  // ── E. HMAC off → a forged command reaches the origin → relays cut ──────────
  await setDef('hmac', false);
  const beforeForged = await getSave();
  const onRelays = Object.keys(beforeForged.energy.relays).filter((k) => beforeForged.energy.relays[k].on);
  const sForged = await sendPreset('forged');
  const allOff = Object.keys(sForged.energy.relays).every((k) => sForged.energy.relays[k].on === false);
  check('with HMAC off a forged command breaches: every ON relay is forced off + restore timers queued', sForged.cyber.lastResult.verdict === 'allowed' && sForged.cyber.threat.breaches === 2 && allOff && sForged.crisis.effects.relayRestore.length === onRelays.length && sForged.cyber.threat.log[0].effect.type === 'command', JSON.stringify({ breaches: sForged.cyber.threat.breaches, relaysOff: allOff, restore: sForged.crisis.effects.relayRestore.length, on: onRelays.length }));
  await setDef('hmac', true);

  // ── F. reload keeps the damage + the impact UI ───────────────────────────────
  const beforeReload = await getSave();
  await b.reload();
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
  await sleep(250);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`document.querySelector('#stage .tab.is-active[data-tab="warroom"]') && !document.querySelector('[data-b="cyberView"]').classList.contains('hidden')`, 6000, 'cyber view after reload');
  await sleep(300);
  const afterReload = await getSave();
  const chipR = await vText('[data-b="breachChip"]');
  const lineR = await vText('[data-b="impactLine"]');
  check('reload persists food loss, breaches, threat log and relay restore timers', afterReload.food.kcalDry === beforeReload.food.kcalDry && afterReload.cyber.threat.breaches === 2 && afterReload.cyber.threat.log.length === beforeReload.cyber.threat.log.length && afterReload.crisis.effects.relayRestore.length === beforeReload.crisis.effects.relayRestore.length, JSON.stringify({ dry: afterReload.food.kcalDry, breaches: afterReload.cyber.threat.breaches, restore: afterReload.crisis.effects.relayRestore.length }));
  check('reload restores the breach chip + impact line', chipR === 'ทะลุ 2' && lineR === 'กันได้ 0 · ทะลุ 2 · เสี่ยง 2%/ชม.', `${chipR} | ${lineR}`);

  // ── G. layout with the impact line + effect line visible (1440 / 1280) ──────
  // The saved lastResult does not keep the live breach flag, so trigger one fresh breach here.
  await setDef('hmac', false);
  const sLive = await sendPreset('forged');
  await setDef('hmac', true);
  const liveImpact = await vText('[data-b="fireResult"] .fr-impact');
  check('a fresh bench breach after reload shows the effect line again (relays off → battery drain fallback)', sLive.cyber.threat.breaches === 3 && liveImpact.includes('ผลต่อเกม:') && (liveImpact.includes('รีเลย์') || liveImpact.includes('แบตเตอรี่')), liveImpact);
  const layout = () => b.eval(`(() => {
    const view = document.querySelector('#stage .tab.is-active .war-view-cyber');
    const de = document.documentElement;
    const post = view.querySelector('.posture-card');
    const fire = view.querySelector('.fire-card');
    const line = view.querySelector('[data-b="impactLine"]');
    const imp = view.querySelector('.fr-impact');
    const r = (el) => { const q = el.getBoundingClientRect(); return { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom) }; };
    const inside = (a, p) => a.l >= p.l - 1 && a.r <= p.r + 1 && a.t >= p.t - 1 && a.b <= p.b + 1;
    const pr = r(post); const fr = r(fire);
    return {
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      lineIn: line ? inside(r(line), pr) : false, impIn: imp ? inside(r(imp), fr) : false,
      clipped: [post, fire].filter((c) => c.scrollHeight > c.clientHeight + 4 || c.scrollWidth > c.clientWidth + 4).map((c) => c.className),
      line: line ? line.textContent.trim() : '', imp: imp ? imp.textContent.trim() : '',
    };
  })()`);
  const L1 = await layout();
  check('1440×900: impact line inside posture card, effect line inside fire card, no page scroll / clipping', L1.doc.sw <= L1.doc.cw + 1 && L1.doc.sh <= L1.doc.ch + 1 && L1.lineIn && L1.impIn && L1.clipped.length === 0, JSON.stringify(L1));
  await b.viewport(1280, 800);
  await sleep(250);
  const L2 = await layout();
  check('1280×800: impact line + effect line still fit inside their cards with no page scroll', L2.doc.sw <= L2.doc.cw + 1 && L2.doc.sh <= L2.doc.ch + 1 && L2.lineIn && L2.impIn && L2.clipped.length === 0, JSON.stringify(L2));

  check('no console errors / uncaught exceptions during the whole impact run', b.errors.length === 0, JSON.stringify(b.errors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\ncyber impact QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 300)}` : ''}`);
  process.exitCode = 1;
}
