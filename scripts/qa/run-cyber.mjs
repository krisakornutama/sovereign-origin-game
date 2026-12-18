// scripts/qa/run-cyber.mjs — S4 browser QA: WAR-ROOM ▸ CYBER DEFENSE bench end-to-end.
// Exercises the real pipeline through the UI (paste/preset → SEND), honest defense toggles,
// rate-limit burst, real Web Crypto PBKDF2 + AES-256-GCM (output cross-checked against
// node:crypto), HMAC-SHA256 command signing + replay/tamper rejection, IDS metrics, TH/EN
// switch, persistence across reload and layout fit at 1440x900 / 1280x800 / 1920x1080.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-cyber.mjs`.
// Profiles and screenshots land in the gitignored .qa/ folder.
import { createDecipheriv, createHash, createHmac, pbkdf2Sync } from 'node:crypto';
import { launch, sleep } from './cdp.mjs';
import { commandSecret, CYBER_CRYPTO } from '../../src/cyber.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const THAI_RE = /[\u0E00-\u0E7F]/;
const HEX64 = /^[0-9a-f]{64}$/;

const results = [];
const safe = (v) => String(v).replace(/[^\x20-\x7E]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  const shown = text ? safe(text.length > 240 ? text.slice(0, 240) + '…' : text) : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${shown ? ` — ${shown}` : ''}`);
}
const section = (s) => console.log(`\n── ${s} ──`);

const b = await launch({ port: 9337, profile: 'profile-s4' });
try {
  // ── page-side helpers ──────────────────────────────────────────────────────
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const getCyber = () => b.eval(`(() => { const s = ${saveExpr}; return s && s.cyber ? s.cyber : null; })()`);
  const reqCount = async () => {
    const c = await getCyber();
    return c ? c.counters.requests : 0;
  };
  const cyberSel = (sel) => `[data-b="cyberView"] ${sel}`;
  const vText = (sel) =>
    b.eval(`(document.querySelector(${JSON.stringify(cyberSel(sel))})?.textContent || '').replace(/\\s+/g, ' ').trim()`);
  const vAttr = (sel, name) => b.eval(`document.querySelector(${JSON.stringify(cyberSel(sel))})?.getAttribute(${JSON.stringify(name)}) ?? null`);
  const toastsExpr = `[...document.querySelectorAll('#toast-root .toast')].map((el) => (el.textContent || '').replace(/\\s+/g, ' ').trim())`;
  const toasts = () => b.eval(toastsExpr);
  const hasToast = (sub) => b.eval(`[...document.querySelectorAll('#toast-root .toast')].some((el) => (el.textContent || '').includes(${JSON.stringify(sub)}))`);

  async function waitToast(sub, timeout = 2500) {
    try {
      await b.waitFor(`[...document.querySelectorAll('#toast-root .toast')].some((el) => (el.textContent || '').includes(${JSON.stringify(sub)}))`, timeout, `toast ${sub}`);
      return true;
    } catch {
      return false;
    }
  }
  async function waitNoToasts(timeout = 6000) {
    try {
      await b.waitFor(`document.querySelectorAll('#toast-root .toast').length === 0`, timeout, 'toasts cleared');
    } catch {
      /* non-fatal */
    }
  }
  async function setInput(name, value) {
    await b.eval(`(() => { const el = document.querySelector('[data-input="${name}"]'); if (!el) return false; el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(40);
  }

  /** Click something that fires one request through the pipeline; wait for the persisted counter. */
  async function clickWaitReq(selector, delta = 1, timeout = 6000) {
    const before = await reqCount();
    await b.click(selector);
    await b.waitFor(
      `(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.counters.requests >= ${before + delta}); })()`,
      timeout,
      `requests +${delta} via ${selector}`
    );
    await sleep(110);
    return getCyber();
  }
  async function resetRate() {
    await b.click('[data-action="cyber-reset-rate"]');
    await b.waitFor(
      `(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.rate && s.cyber.rate.count === 0); })()`,
      3000,
      'rate reset'
    );
    await sleep(70);
  }
  async function sendPreset(id) {
    await resetRate();
    await b.click(`[data-action="cyber-preset"][data-id="${id}"]`);
    await sleep(45);
    const c = await clickWaitReq('[data-action="cyber-send"]', 1);
    return c.lastResult;
  }
  async function sendRaw(raw) {
    await resetRate();
    await setInput('cyber-raw', raw);
    const c = await clickWaitReq('[data-action="cyber-send"]', 1);
    return c.lastResult;
  }
  async function setDef(id, on) {
    const c = await getCyber();
    if (!!c.defenses[id] === !!on) return;
    await b.click(`[data-action="cyber-toggle"][data-id="${id}"]`);
    await b.waitFor(
      `(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.defenses[${JSON.stringify(id)}] === ${!!on}); })()`,
      3000,
      `defense ${id}=${on}`
    );
    await sleep(150);
  }
  async function waitPosture(score, grade) {
    await b.waitFor(
      `document.querySelector('[data-b="cyberView"] [data-b="postureScore"]')?.textContent === ${JSON.stringify(String(score))} && document.querySelector('[data-b="cyberView"] [data-b="postureGrade"]')?.textContent === ${JSON.stringify(grade)}`,
      3000,
      `posture ${score}/${grade}`
    );
    await sleep(60);
  }
  const layerPillStatuses = () =>
    b.eval(`[...document.querySelectorAll('[data-b="cyberView"] .fr-chain .layer-pill')].map((el) => ((el.className || '').match(/st-([a-z]+)/) || [])[1] || '')`);
  const idsNums = () =>
    b.eval(`(() => {
      const q = (s) => document.querySelector('[data-b="cyberView"] ' + s);
      const num = (s) => Number((q(s)?.textContent || '').trim());
      return {
        tp: num('[data-b="idsMatrix"] .is-tp b'), fp: num('[data-b="idsMatrix"] .is-fp b'),
        fn: num('[data-b="idsMatrix"] .is-fn b'), tn: num('[data-b="idsMatrix"] .is-tn b'),
        tiles: [...document.querySelectorAll('[data-b="cyberView"] [data-b="idsMetrics"] .ids-tile')].map((el) => ({ k: (el.querySelector('span')?.textContent || '').trim(), v: (el.querySelector('b')?.textContent || '').trim() })),
        rows: document.querySelectorAll('[data-b="cyberView"] [data-b="idsFeed"] .id-row').length,
        fnIds: [...document.querySelectorAll('[data-b="cyberView"] [data-b="idsFeed"] .id-row.is-fn .id-id')].map((el) => el.textContent.trim()),
        fpIds: [...document.querySelectorAll('[data-b="cyberView"] [data-b="idsFeed"] .id-row.is-fp .id-id')].map((el) => el.textContent.trim()),
        sweepChip: (q('[data-b="idsSweepChip"]')?.textContent || '').trim(),
        sweepInfo: (q('[data-b="idsSweepInfo"]')?.textContent || '').trim(),
      };
    })()`);
  async function waitIds(tp, fp, fn, tn) {
    await b.waitFor(
      `(() => { const m = document.querySelector('[data-b="cyberView"] [data-b="idsMatrix"]'); if (!m) return false; const n = (s) => (m.querySelector(s)?.textContent || '').trim(); return n('.is-tp b') === '${tp}' && n('.is-fp b') === '${fp}' && n('.is-fn b') === '${fn}' && n('.is-tn b') === '${tn}'; })()`,
      3000,
      `ids ${tp}/${fp}/${fn}/${tn}`
    );
    await sleep(60);
    return idsNums();
  }

  // Layout audit for the cyber sub-view at the current viewport.
  const auditExpr = `(() => {
    const de = document.documentElement;
    const active = document.querySelector('#stage .tab.is-active');
    const view = active && active.querySelector('.war-view-cyber');
    if (!view) return { error: 'no active cyber view' };
    const skipSel = '.cyber-feed, .ids-feed, .feed-list, .scroll-y, .alert-list, textarea';
    const vis = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; };
    const rect = (el) => { const q = el.getBoundingClientRect(); return { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom), w: Math.round(q.width), h: Math.round(q.height) }; };
    const viewR = rect(view);
    const cards = [...view.querySelectorAll('.card')].filter(vis).map((el) => ({ cls: el.className, ...rect(el) }));
    const all = [...view.querySelectorAll('*')].filter(vis).filter((el) => !el.closest(skipSel) && !el.classList.contains('sentinel-scan') && !el.classList.contains('sentinel-vignette'));
    const nameOf = (el) => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '');
    const outViewport = all.filter((el) => { const q = el.getBoundingClientRect(); return q.right > innerWidth + 1 || q.bottom > innerHeight + 1 || q.left < -1 || q.top < -1; }).slice(0, 8).map((el) => nameOf(el) + ' ' + JSON.stringify(rect(el)));
    const overflowers = all.filter((el) => {
      if (el.closest('.sentinel-wrap')) return false;
      const cs = getComputedStyle(el);
      return el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2 && cs.overflowX === 'visible';
    }).slice(0, 8).map((el) => nameOf(el) + ' sw=' + el.scrollWidth + ' cw=' + el.clientWidth);
    const clipped = all.filter((el) => {
      if (el.closest('.sentinel-wrap')) return false;
      if (el.children.length > 3) return false;
      const cs = getComputedStyle(el);
      if (cs.overflowY !== 'hidden' && cs.overflow !== 'hidden') return false;
      return el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 4 && (el.textContent || '').trim().length > 0;
    }).slice(0, 8).map((el) => nameOf(el) + ' sh=' + el.scrollHeight + ' ch=' + el.clientHeight);
    const canvas = view.querySelector('canvas');
    const cr = canvas ? rect(canvas) : null;
    let painted = 0;
    if (canvas) {
      try { const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; for (let i = 0; i < d.length; i += 401) if (d[i] || d[i + 1] || d[i + 2] || d[i + 3]) painted++; } catch (e) { painted = -1; }
    }
    const stage = rect(document.getElementById('stage'));
    return {
      vw: innerWidth, vh: innerHeight,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight, scrollY: window.scrollY },
      body: { sw: document.body.scrollWidth, sh: document.body.scrollHeight },
      stage, view: viewR, cards, outViewport, overflowers, clipped,
      canvas: canvas ? { ...cr, painted } : null,
    };
  })()`;

  async function audit(tag, w, h, shot = true) {
    await b.viewport(w, h);
    await sleep(420);
    const m = await b.eval(auditExpr);
    if (m.error) {
      check(`${tag}: cyber view visible for layout audit`, false, m.error);
      return;
    }
    const docOk = m.doc.sw <= m.vw && m.doc.sh <= m.vh && m.doc.cw <= m.vw && m.doc.ch <= m.vh && m.doc.scrollY === 0;
    const stageOk = m.stage.l >= -1 && m.stage.t >= -1 && m.stage.r <= m.vw + 1 && m.stage.b <= m.vh + 1;
    const cardsOk = m.cards.length === 5 && m.cards.every((c) => c.l >= m.view.l - 1 && c.r <= m.view.r + 1 && c.t >= m.view.t - 1 && c.b <= m.view.b + 1 && c.w > 80 && c.h > 60);
    const canvasOk = !!m.canvas && m.canvas.w >= 60 && m.canvas.h >= 50 && m.canvas.painted > 50;
    const clean = m.outViewport.length === 0 && m.overflowers.length === 0 && m.clipped.length === 0;
    check(`${tag}: no page scroll / fits ${w}×${h}`, docOk && stageOk, `doc=${m.doc.sw}x${m.doc.sh} viewport=${m.vw}x${m.vh} scrollY=${m.doc.scrollY} stage=${JSON.stringify(m.stage)}`);
    check(`${tag}: 5 bento cards inside active view`, cardsOk, JSON.stringify(m.cards.map((c) => [c.cls.split(' ')[1], c.l, c.t, c.w, c.h])));
    check(`${tag}: Sentinel Grid canvas drawn inside its card`, canvasOk, JSON.stringify(m.canvas));
    check(`${tag}: no card text out of viewport / overflowing / clipped`, clean, JSON.stringify({ out: m.outViewport, over: m.overflowers, clipped: m.clipped }).slice(0, 600));
    if (shot) await b.shot(`cyber-${tag}`);
  }

  // ── A. boot + WAR-ROOM sub-view switch ─────────────────────────────────────
  section('A. boot + WAR-ROOM sub-view switch');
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
  await sleep(200);

  const subnav0 = await b.eval(`(() => {
    const tab = document.querySelector('#stage .tab.is-active');
    const ops = tab.querySelector('[data-b="opsView"]');
    const cy = tab.querySelector('[data-b="cyberView"]');
    return {
      warView: tab.dataset.warView || '', opsHidden: ops.classList.contains('hidden'), cyberHidden: cy.classList.contains('hidden'),
      opsBtns: tab.querySelectorAll('.war-view-btn').length, btnOpsActive: tab.querySelector('[data-view="ops"]').classList.contains('is-active'),
      opsTitle: tab.querySelector('[data-view="ops"] .wvb-main')?.textContent.trim(), cyberTitle: tab.querySelector('[data-view="cyber"] .wvb-main')?.textContent.trim(),
      opsHint: tab.querySelector('[data-view="ops"] .wvb-hint')?.textContent.trim(), cyberHint: tab.querySelector('[data-view="cyber"] .wvb-hint')?.textContent.trim(),
      mini: tab.querySelector('[data-b="cyberMini"]')?.textContent.trim() || '',
    };
  })()`);
  check('WAR-ROOM opens on OPERATIONS with cyber view hidden', subnav0.warView === 'ops' && !subnav0.opsHidden && subnav0.cyberHidden && subnav0.opsBtns === 2 && subnav0.btnOpsActive, JSON.stringify(subnav0));
  check('sub-view switch is labelled in Thai with hints (TH default)', subnav0.opsTitle === 'ปฏิบัติการ' && subnav0.cyberTitle === 'ป้องกันไซเบอร์' && subnav0.opsHint.includes('CCTV') && subnav0.cyberHint.includes('Sentinel Grid'), JSON.stringify(subnav0));
  check('posture chip on the switch reads real default grade A · 100/100', subnav0.mini === 'เกรด A · 100/100', subnav0.mini);

  await b.click('.war-view-btn[data-view="cyber"]');
  await b.waitFor(`document.querySelector('#stage .tab.is-active')?.dataset.warView === 'cyber' && !document.querySelector('[data-b="cyberView"]').classList.contains('hidden')`, 5000, 'cyber view visible');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.settings && s.settings.warView === 'cyber'); })()`, 3000, 'warView persisted');
  await sleep(300);

  const switched = await b.eval(`(() => {
    const tab = document.querySelector('#stage .tab.is-active');
    const cy = tab.querySelector('[data-b="cyberView"]');
    const ops = tab.querySelector('[data-b="opsView"]');
    return {
      warView: tab.dataset.warView, opsHidden: ops.classList.contains('hidden'), cyberHidden: cy.classList.contains('hidden'),
      opsSelected: tab.querySelector('[data-view="ops"]').getAttribute('aria-selected'), cyberSelected: tab.querySelector('[data-view="cyber"]').getAttribute('aria-selected'),
      opsActive: tab.querySelector('[data-view="ops"]').classList.contains('is-active'), cyberActive: tab.querySelector('[data-view="cyber"]').classList.contains('is-active'),
      tabs: tab.querySelectorAll('.war-view-cyber .card').length,
      titles: [...cy.querySelectorAll('.card-title')].map((e) => e.textContent.trim()),
      presets: [...cy.querySelectorAll('[data-action="cyber-preset"]')].map((e) => e.textContent.trim()),
      defRows: cy.querySelectorAll('.defense-row').length,
      defTogglesOn: cy.querySelectorAll('.defense-row .toggle.is-on').length,
    };
  })()`);
  check('clicking CYBER DEFENSE swaps the sub-view in place (ops hidden, cyber shown, aria-selected)', switched.warView === 'cyber' && switched.opsHidden && !switched.cyberHidden && switched.opsSelected === 'false' && switched.cyberSelected === 'true' && switched.cyberActive && !switched.opsActive, JSON.stringify(switched).slice(0, 300));
  check('cyber bento renders 5 cards (Sentinel, posture, fire, IDS, crypto)', switched.tabs === 5 && switched.titles.length === 5, JSON.stringify(switched.titles));
  check('8 attack presets + 5 defense toggles are rendered on by default', switched.presets.length === 8 && switched.presets[0] === 'สะอาด' && switched.defRows === 5 && switched.defTogglesOn === 5, JSON.stringify({ presets: switched.presets, rows: switched.defRows, on: switched.defTogglesOn }));

  const init = await b.eval(`(() => {
    const q = (s) => document.querySelector('[data-b="cyberView"] ' + s);
    const c = q('canvas');
    return {
      posture: [q('[data-b="postureScore"]').textContent.trim(), q('[data-b="postureGrade"]').textContent.trim(), q('[data-b="postureChip"]').textContent.trim(), q('[data-b="postureState"]').textContent.trim(), q('[data-b="postureBar"]').style.width],
      hudScore: q('[data-b="hudScore"]').textContent.trim(), hudCounters: q('[data-b="hudCounters"]').textContent.trim(),
      labEmpty: q('[data-b="labOut"]').textContent.trim(), cmdEmpty: q('[data-b="cmdOut"]').textContent.trim(),
      cmdDisabled: [...document.querySelectorAll('[data-b="cyberView"] [data-action="cyber-send-signed"], [data-b="cyberView"] [data-action="cyber-tamper"], [data-b="cyberView"] [data-action="cyber-replay"]')].map((e) => e.disabled),
      canvas: { w: Math.round(c.getBoundingClientRect().width), h: Math.round(c.getBoundingClientRect().height), bw: c.width, bh: c.height },
    };
  })()`);
  check('default posture is 100 / grade A / 5 of 5 layers active and bound to the HUD', init.posture[0] === '100' && init.posture[1] === 'A' && init.posture[2] === 'เกรด A — แข็งแกร่ง' && init.posture[3] === 'เปิด 5/5 ชั้น' && init.posture[4] === '100%' && init.hudScore === '100/100' && init.hudCounters === 'REQ 0 · ผ่าน 0 · บล็อก 0 · SAFE 0', JSON.stringify(init.posture) + ' | ' + init.hudCounters);
  check('empty crypto lab / command slots show guidance and action buttons start disabled', init.labEmpty.length > 10 && init.cmdEmpty.length > 5 && init.cmdDisabled.every(Boolean), JSON.stringify({ lab: init.labEmpty.slice(0, 40), cmd: init.cmdEmpty.slice(0, 40), dis: init.cmdDisabled }));
  check('Sentinel Grid canvas has non-zero backing store', init.canvas.w >= 200 && init.canvas.h >= 150 && init.canvas.bw >= 200 && init.canvas.bh >= 150, JSON.stringify(init.canvas));

  await waitNoToasts(1500);
  await audit('1440', 1440, 900);

  // ── B. live-fire presets through the real pipeline ─────────────────────────
  section('B. live-fire range: every preset hits the right validation layer');
  const CASE_TONE = { allowed: 'is-emerald', neutralized: 'is-amber', blocked: 'is-crimson' };
  const TH_VERDICT = { allowed: 'ผ่านถึงปลายทาง', blocked: 'ถูกบล็อก', neutralized: 'ถูกทำให้ปลอดภัย' };
  const CASES = [
    ['clean', 'allowed', 200, 'origin', 'ok', 'clean', ['pass', 'pass', 'pass', 'pass', 'na'], 'คำขอปกติ'],
    ['traversal', 'blocked', 403, 'canonical', 'canonical_traversal', 'traversal', ['pass', 'block', 'skip', 'skip', 'skip'], 'ย้อนพาธไดเรกทอรี'],
    ['sqli', 'blocked', 403, 'waf', 'waf_sqli', 'sqli', ['pass', 'pass', 'block', 'skip', 'skip'], 'SQL injection'],
    ['xss', 'blocked', 403, 'waf', 'waf_xss', 'xss', ['pass', 'pass', 'block', 'skip', 'skip'], 'Cross-site scripting'],
    ['cmdi', 'blocked', 403, 'waf', 'waf_cmdi', 'cmdi', ['pass', 'pass', 'block', 'skip', 'skip'], 'แทรกคำสั่งเชลล์'],
    ['proto', 'blocked', 403, 'waf', 'waf_proto', 'proto', ['pass', 'pass', 'block', 'skip', 'skip'], 'Prototype pollution'],
    ['forged', 'blocked', 401, 'hmac', 'auth_bad_signature', 'forged', ['pass', 'pass', 'pass', 'pass', 'block'], 'ลายเซ็นปลอม'],
  ];
  for (const [id, verdict, status, layer, code, kind, layers, kindLabel] of CASES) {
    const res = await sendPreset(id);
    const pills = await layerPillStatuses();
    const dom = {
      code: await vText('.fr-code'),
      badge: await vText('.verdict-badge'),
      badgeCls: await vAttr('.verdict-badge', 'class'),
      kind: await vText('.fr-kind'),
      reason: await vText('.fr-reason'),
      raw: await b.eval(`document.querySelector('[data-input="cyber-raw"]').value`),
    };
    const stateOk = res && res.verdict === verdict && res.status === status && res.layer === layer && res.code === code && res.kind === kind;
    check(`preset ${id.toUpperCase()} → ${verdict} ${status} at ${layer} (${code})`, stateOk, JSON.stringify(res && { verdict: res.verdict, status: res.status, layer: res.layer, code: res.code, kind: res.kind }));
    const domOk = dom.code === code && dom.badge === TH_VERDICT[verdict] && dom.badgeCls.includes(CASE_TONE[verdict]) && dom.kind === kindLabel && dom.reason.length > 4 && dom.raw.length > 10;
    check(`preset ${id.toUpperCase()} result panel shows code, verdict badge, kind and TH reason from state`, domOk, JSON.stringify({ code: dom.code, badge: dom.badge, cls: dom.badgeCls, kind: dom.kind }));
    check(`preset ${id.toUpperCase()} layer chain renders ${layers.join('→')}`, JSON.stringify(pills) === JSON.stringify(layers), JSON.stringify(pills));
  }

  const mal = await sendRaw('NOT A REQUEST');
  const malPills = await layerPillStatuses();
  check('malformed raw request is rejected at parse (400 parse_malformed) before any defense runs', mal.verdict === 'blocked' && mal.status === 400 && mal.layer === 'parse' && mal.code === 'parse_malformed' && mal.kind === 'malformed' && JSON.stringify(malPills) === JSON.stringify(['skip', 'skip', 'skip', 'skip', 'skip']), JSON.stringify({ verdict: mal.verdict, status: mal.status, layer: mal.layer, code: mal.code, pills: malPills }));

  const cAfter = await getCyber();
  check('counters after 8 live-fire requests: 1 passed / 7 blocked with per-layer attribution', cAfter.counters.requests === 8 && cAfter.counters.passed === 1 && cAfter.counters.blocked === 7 && cAfter.counters.byLayer.parse === 1 && cAfter.counters.byLayer.canonical === 1 && cAfter.counters.byLayer.waf === 4 && cAfter.counters.byLayer.hmac === 1 && cAfter.counters.neutralized === 0, JSON.stringify(cAfter.counters));

  // ── C. honest defense toggles + posture ────────────────────────────────────
  section('C. defense toggles change real outcomes + weighted posture');
  await setDef('waf', false);
  await waitPosture(75, 'B');
  const wafOffDom = await b.eval(`(() => { const v = document.querySelector('[data-b="cyberView"]'); return { chip: v.querySelector('[data-b="postureChip"]').textContent.trim(), defRow: v.querySelector('[data-b="def-waf"]').className, toggle: v.querySelector('[data-b="toggle-waf"]').getAttribute('aria-checked'), state: v.querySelector('[data-b="defState-waf"]').textContent.trim(), active: v.querySelector('[data-b="activeChip"]').textContent.trim(), bar: v.querySelector('[data-b="postureBar"]').style.width, mini: document.querySelector('.tab.is-active [data-b="cyberMini"]').textContent.trim() }; })()`);
  check('WAF off → posture 75 / grade B / 4 of 5 layers, row marked off, mini chip updated', wafOffDom.chip === 'เกรด B — แน่นหนา' && wafOffDom.defRow.includes('is-off') && wafOffDom.toggle === 'false' && wafOffDom.state === 'ปิด' && wafOffDom.active === '4/5' && wafOffDom.bar === '75%' && wafOffDom.mini === 'เกรด B · 75/100', JSON.stringify(wafOffDom));

  let r = await sendPreset('sqli');
  check('WAF off + parameterization on → SQLi neutralized 200 param_bound at param (never executed)', r.verdict === 'neutralized' && r.status === 200 && r.layer === 'param' && r.code === 'param_bound' && r.kind === 'sqli' && JSON.stringify(await layerPillStatuses()) === JSON.stringify(['pass', 'pass', 'off', 'neutralize', 'na']), JSON.stringify({ verdict: r.verdict, status: r.status, layer: r.layer, code: r.code, pills: await layerPillStatuses() }));
  check('neutralized verdict renders amber SAFE badge and param_bound reason', (await vText('.verdict-badge')) === 'ถูกทำให้ปลอดภัย' && (await vAttr('.verdict-badge', 'class')).includes('is-amber') && (await vText('.fr-reason')).includes('ผูกเป็นข้อมูล'), JSON.stringify({ badge: await vText('.verdict-badge'), reason: await vText('.fr-reason') }));

  await setDef('param', false);
  await waitPosture(55, 'C');
  r = await sendPreset('sqli');
  check('WAF off + param off → SQLi now passes (allowed 200 at origin) — the weakness is honest', r.verdict === 'allowed' && r.status === 200 && r.layer === 'origin' && r.code === 'ok', JSON.stringify({ verdict: r.verdict, status: r.status, layer: r.layer, code: r.code }));

  await setDef('waf', true);
  await setDef('param', true);
  await waitPosture(100, 'A');
  check('re-enabling WAF + param restores posture 100 / grade A', (await vText('[data-b="postureGrade"]')) === 'A' && (await vText('[data-b="activeChip"]')) === '5/5');

  // ── D. IDS telemetry over the 28-request corpus ────────────────────────────
  section('D. IDS telemetry: metrics follow active sensors');
  let ids = await waitIds(14, 2, 0, 12);
  const tileMap = Object.fromEntries(ids.tiles.map((t) => [t.k, t.v]));
  check('full defense: 28 rows, TP 14 / FP 2 / FN 0 / TN 12', ids.rows === 28 && ids.tp === 14 && ids.fp === 2 && ids.fn === 0 && ids.tn === 12, JSON.stringify({ tp: ids.tp, fp: ids.fp, fn: ids.fn, tn: ids.tn, rows: ids.rows }));
  check('full defense metrics: precision 87.5% · recall 100.0% · F1 93.3% · FPR 14.3% · accuracy 92.9%', tileMap.PRECISION === '87.5%' && tileMap.RECALL === '100.0%' && tileMap.F1 === '93.3%' && tileMap.FPR === '14.3%' && tileMap.ACCURACY === '92.9%', JSON.stringify(tileMap));
  check('false positives are the documented shallow-WAF traps b04 + b08', JSON.stringify(ids.fpIds) === JSON.stringify(['b04', 'b08']), JSON.stringify(ids.fpIds));
  check('sweep chip starts at zero and says not yet swept', ids.sweepChip === 'สแกนแล้ว 0' && ids.sweepInfo === 'ยังไม่เคยสแกน', JSON.stringify({ chip: ids.sweepChip, info: ids.sweepInfo }));

  await b.click('[data-action="cyber-sweep"]');
  const sweepToast = await waitToast('สแกน IDS: TP 14 · FP 2 · FN 0 · TN 12');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.counters.sweeps === 1 && s.cyber.lastSweep); })()`, 3000, 'sweep recorded');
  await sleep(150);
  const sw = (await getCyber()).lastSweep;
  ids = await idsNums();
  check('RUN SWEEP records lastSweep (TP 14 / FP 2 / FN 0 / TN 12 of 28) + sweep counter + toast', sw.tp === 14 && sw.fp === 2 && sw.fn === 0 && sw.tn === 12 && sw.total === 28 && ids.sweepChip === 'สแกนแล้ว 1' && ids.sweepInfo.startsWith('สแกนล่าสุด'), JSON.stringify(sw));
  check('sweep toast summarises TP/FP/FN/TN from the sweep result', sweepToast, JSON.stringify(await toasts()));

  await setDef('waf', false);
  ids = await waitIds(4, 0, 10, 14);
  check('WAF off (canonical on): only 4 traversals caught → TP 4 / FP 0 / FN 10 / TN 14, precision 100%', ids.tp === 4 && ids.fp === 0 && ids.fn === 10 && ids.tn === 14 && ids.tiles[0].v === '100.0%' && ids.tiles[3].v === '0.0%', JSON.stringify({ tp: ids.tp, fp: ids.fp, fn: ids.fn, tn: ids.tn, tiles: ids.tiles }));

  await setDef('canonical', false);
  ids = await waitIds(0, 0, 14, 14);
  const noneTiles = Object.fromEntries(ids.tiles.map((t) => [t.k, t.v]));
  check('WAF + canonical off: TP 0 / FP 0 / FN 14 / TN 14 → precision/recall/F1 0%, accuracy 50.0%', ids.tp === 0 && ids.fn === 14 && ids.fp === 0 && ids.tn === 14 && noneTiles.PRECISION === '0.0%' && noneTiles.RECALL === '0.0%' && noneTiles.F1 === '0.0%' && noneTiles.ACCURACY === '50.0%' && ids.rows === 28, JSON.stringify({ noneTiles, rows: ids.rows }));

  await setDef('waf', true);
  ids = await waitIds(12, 2, 2, 12);
  check('canonical off, WAF on: TP 12 / FP 2 / FN 2 — double-encoded traversal a10 + a11 evade the shallow WAF', ids.tp === 12 && ids.fp === 2 && ids.fn === 2 && ids.tn === 12 && JSON.stringify(ids.fnIds) === JSON.stringify(['a10', 'a11']), JSON.stringify({ ids: [ids.tp, ids.fp, ids.fn, ids.tn], fnIds: ids.fnIds }));

  r = await sendPreset('traversal');
  check('canonical off → double-encoded traversal preset passes (allowed 200)', r.verdict === 'allowed' && r.status === 200 && r.layer === 'origin' && r.code === 'ok', JSON.stringify({ verdict: r.verdict, status: r.status, layer: r.layer, code: r.code }));
  r = await sendRaw('GET /files/..%2f..%2f..%2fetc%2fpasswd HTTP/1.1');
  check('canonical off, WAF on → single-encoded ../ traversal still blocked 403 waf_traversal at WAF', r.verdict === 'blocked' && r.status === 403 && r.layer === 'waf' && r.code === 'waf_traversal', JSON.stringify({ verdict: r.verdict, status: r.status, layer: r.layer, code: r.code }));

  await setDef('canonical', true);
  await waitPosture(100, 'A');
  ids = await waitIds(14, 2, 0, 12);
  check('restoring canonical brings IDS back to TP 14 / FP 2 / FN 0 / TN 12', ids.tp === 14 && ids.fp === 2 && ids.fn === 0 && ids.tn === 12);

  // ── E. rate limiter + 12-request burst ──────────────────────────────────────
  section('E. rate limiter: 5 per 8 s window, 12-request burst');
  await resetRate();
  const beforeBurst = (await getCyber()).counters;
  await b.click('[data-action="cyber-preset"][data-id="burst"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.counters.requests >= ${beforeBurst.requests + 12}); })()`, 8000, 'burst 12 requests');
  await sleep(160);
  const cBurst = await getCyber();
  const burstRes = cBurst.lastResult;
  const burstDelta = {
    requests: cBurst.counters.requests - beforeBurst.requests,
    passed: cBurst.counters.passed - beforeBurst.passed,
    blocked: cBurst.counters.blocked - beforeBurst.blocked,
    rateLimit: cBurst.counters.byLayer.rateLimit - beforeBurst.byLayer.rateLimit,
  };
  check('BURST preset auto-fires 12 requests → summary 5 passed + 7 rate-limited 429 at rateLimit', burstRes.kind === 'burst' && burstRes.verdict === 'blocked' && burstRes.status === 429 && burstRes.code === 'rate_limited' && burstRes.layer === 'rateLimit' && JSON.stringify(burstRes.burst) === JSON.stringify({ total: 12, passed: 5, blocked: 7, rateLimited: 7 }), JSON.stringify(burstRes.burst) + ' ' + JSON.stringify({ verdict: burstRes.verdict, status: burstRes.status, code: burstRes.code, layer: burstRes.layer }));
  check('burst counters move by +12 requests, +5 passed, +7 blocked (all at rateLimit)', burstDelta.requests === 12 && burstDelta.passed === 5 && burstDelta.blocked === 7 && burstDelta.rateLimit === 7, JSON.stringify(burstDelta));
  const burstDom = {
    code: await vText('.fr-code'), kind: await vText('.fr-kind'), extra: await vText('.fr-extra'), reason: await vText('.fr-reason'),
    chip: await vText('[data-b="rateChip"]'), chipCls: await vAttr('[data-b="rateChip"]', 'class'), hudRate: await vText('[data-b="hudRate"]'),
    feed: await b.eval(`document.querySelectorAll('[data-b="cyberView"] [data-b="fireFeed"] .feed-row').length`),
    firstFeed: await b.eval(`(() => { const row = document.querySelector('[data-b="cyberView"] [data-b="fireFeed"] .feed-row'); return row ? row.textContent.replace(/\\s+/g, ' ').trim() : ''; })()`),
    incident: (await getCyber()).incidents[0],
  };
  check('burst result panel shows 429 rate_limited, Burst 5/12 line and amber/crimson feed row', burstDom.code === 'rate_limited' && burstDom.kind === 'ชุดทดสอบ burst' && burstDom.extra === 'Burst: ผ่าน 5/12 · บล็อก 7 · ติด rate limit 7' && burstDom.reason.includes('เกิน 5 คำขอ'), JSON.stringify({ code: burstDom.code, kind: burstDom.kind, extra: burstDom.extra, reason: burstDom.reason }));
  check('burst records one newest summary incident and the live-fire feed shows it first', burstDom.feed >= 1 && burstDom.feed <= 14 && burstDom.incident && burstDom.incident.kind === 'burst' && burstDom.incident.code === 'rate_limited' && burstDom.incident.status === 429 && burstDom.firstFeed.includes('ชุดทดสอบ burst') && burstDom.firstFeed.includes('/api/health') && burstDom.firstFeed.includes('429'), JSON.stringify({ feed: burstDom.feed, first: burstDom.firstFeed, inc: burstDom.incident && { seq: burstDom.incident.seq, kind: burstDom.incident.kind, code: burstDom.incident.code, status: burstDom.incident.status } }));
  check('rate chip + Sentinel HUD show the saturated 5/5 window with live countdown', burstDom.chip === 'อัตรา 5/5' && burstDom.chipCls.includes('is-crimson') && burstDom.chipCls.includes('is-pulse') && /^อัตรา 5\/5 · รีเซ็ตใน \d+\.\ds$/.test(burstDom.hudRate), JSON.stringify({ chip: burstDom.chip, cls: burstDom.chipCls, hud: burstDom.hudRate }));
  check('burst toast appears', await waitToast('Burst: ผ่าน 5/12 · ถูกจำกัดอัตรา 7'), JSON.stringify(await toasts()));

  // no reset: the very next request inside the window is limited too
  const afterBurstCount = (await getCyber()).counters;
  const limited = await clickWaitReq('[data-action="cyber-send"]', 1);
  r = limited.lastResult;
  check('next request inside the same window is blocked 429 rate_limited at rateLimit (kind rate)', r.verdict === 'blocked' && r.status === 429 && r.layer === 'rateLimit' && r.code === 'rate_limited' && r.kind === 'rate' && limited.counters.passed === afterBurstCount.passed && limited.counters.byLayer.rateLimit === afterBurstCount.byLayer.rateLimit + 1, JSON.stringify({ code: r.code, status: r.status, layer: r.layer, kind: r.kind }));

  await resetRate();
  const chipReset = { chip: await vText('[data-b="rateChip"]'), cls: await vAttr('[data-b="rateChip"]', 'class') };
  check('RESET RATE clears the persisted window → chip back to 0/5, not pulsing', chipReset.chip === 'อัตรา 0/5' && !chipReset.cls.includes('is-crimson') && !chipReset.cls.includes('is-pulse'), JSON.stringify(chipReset));

  await setDef('rateLimit', false);
  await waitPosture(85, 'B');
  await resetRate();
  const beforeOpen = (await getCyber()).counters;
  await b.click('[data-action="cyber-preset"][data-id="burst"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.counters.requests >= ${beforeOpen.requests + 12}); })()`, 8000, 'open burst');
  await sleep(150);
  const openC = await getCyber();
  r = openC.lastResult;
  check('rate limiter off → 12-request burst passes all 12 (allowed, burst_passed) — honest toggle', r.verdict === 'allowed' && r.status === 200 && r.layer === 'origin' && r.code === 'burst_passed' && JSON.stringify(r.burst) === JSON.stringify({ total: 12, passed: 12, blocked: 0, rateLimited: 0 }) && openC.counters.byLayer.rateLimit === beforeOpen.byLayer.rateLimit, JSON.stringify({ burst: r.burst, code: r.code, status: r.status }));
  await setDef('rateLimit', true);
  await waitPosture(100, 'A');
  await resetRate();

  // ── F. Web Crypto lab (PBKDF2-HMAC-SHA256 + AES-256-GCM) ───────────────────
  section('F. Web Crypto lab: real PBKDF2 + AES-256-GCM, verified independently');
  const pass = 'sovereign-origin';
  const msg = 'cold-chain:sealed:4.0C';
  await setInput('cyber-pass', pass);
  await setInput('cyber-msg', msg);
  await b.click('[data-action="cyber-run-lab"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.counters.cryptoRuns === 1 && s.cyber.lab); })()`, 8000, 'crypto run 1');
  await sleep(160);
  const lab1 = (await getCyber()).lab;
  check('lab stores a real 100,000-iteration PBKDF2 + AES-256-GCM result (32B key, 16B salt, 12B IV, 16B tag)', lab1.iterations === 100000 && HEX64.test(lab1.derivedHex) && /^[0-9a-f]{32}$/.test(lab1.saltHex) && /^[0-9a-f]{24}$/.test(lab1.ivHex) && HEX64.test(lab1.fingerprintHex) && /^[0-9a-f]{32}$/.test(lab1.tagHex) && lab1.cipherHex.length === Buffer.byteLength(msg, 'utf8') * 2 && lab1.decryptOk === true && lab1.tamperRejected === true, JSON.stringify({ it: lab1.iterations, salt: lab1.saltHex.length, iv: lab1.ivHex.length, key: lab1.derivedHex.length, ct: lab1.cipherHex.length, tag: lab1.tagHex.length, fp: lab1.fingerprintHex.length, ok: lab1.decryptOk, tamper: lab1.tamperRejected, ms: lab1.elapsedMs }));
  const refKey = pbkdf2Sync(pass, Buffer.from(lab1.saltHex, 'hex'), 100000, 32, 'sha256');
  check('node:crypto independently derives the same 256-bit key from the displayed salt', refKey.toString('hex') === lab1.derivedHex, `ref=${refKey.toString('hex').slice(0, 16)}… lab=${lab1.derivedHex.slice(0, 16)}…`);
  check('SHA-256 fingerprint equals sha256(derived key) computed in Node', createHash('sha256').update(refKey).digest('hex') === lab1.fingerprintHex, lab1.fingerprintHex.slice(0, 24) + '…');
  let decOk = false;
  let decText = '';
  let aadBound = false;
  try {
    const d = createDecipheriv('aes-256-gcm', refKey, Buffer.from(lab1.ivHex, 'hex'));
    d.setAAD(Buffer.from(CYBER_CRYPTO.aad, 'utf8'));
    d.setAuthTag(Buffer.from(lab1.tagHex, 'hex'));
    decText = Buffer.concat([d.update(Buffer.from(lab1.cipherHex, 'hex')), d.final()]).toString('utf8');
    decOk = true;
  } catch (e) {
    decText = String(e.message);
  }
  try {
    const wrong = createDecipheriv('aes-256-gcm', refKey, Buffer.from(lab1.ivHex, 'hex'));
    wrong.setAAD(Buffer.from('wrong-aad', 'utf8'));
    wrong.setAuthTag(Buffer.from(lab1.tagHex, 'hex'));
    wrong.update(Buffer.from(lab1.cipherHex, 'hex'));
    wrong.final();
  } catch {
    aadBound = true;
  }
  check('Node AES-256-GCM decrypts the saved ciphertext/tag with the lab AAD back to the original plaintext', decOk && decText === msg, JSON.stringify({ ok: decOk, text: decText.slice(0, 40) }));
  check('AAD is cryptographically bound (decrypt with wrong AAD fails authentication)', aadBound);
  check('lab never persists the passphrase or plaintext (only sanitized summary fields)', lab1.password === undefined && lab1.plaintext === undefined && !JSON.stringify(lab1).includes(msg) && JSON.stringify(Object.keys(lab1).sort()) === JSON.stringify(['aad', 'atClock', 'cipherHex', 'decryptOk', 'derivedHex', 'elapsedMs', 'fingerprintHex', 'ivHex', 'iterations', 'pbkdf2Ms', 'saltHex', 'tagHex', 'tamperRejected'].sort()), Object.keys(lab1).join(','));

  const labDom = await b.eval(`(() => { const v = document.querySelector('[data-b="cyberView"]'); return { badges: [...v.querySelectorAll('[data-b="labBadges"] .crypto-badge')].map((e) => ({ cls: e.className, text: e.textContent.replace(/\\s+/g, ' ').trim() })), rows: [...v.querySelectorAll('[data-b="labOut"] .co-row')].map((r) => ({ k: r.querySelector('.co-k').textContent.trim(), v: r.querySelector('.co-v').textContent.replace(/\\s+/g, ' ').trim() })) }; })()`);
  check('lab panel shows two green verification badges + PBKDF2 100,000 + timing', labDom.badges.length === 3 && labDom.badges[0].cls.includes('is-ok') && labDom.badges[1].cls.includes('is-ok') && labDom.badges[0].text.includes('ถอดรหัสคืนค่าตรง') && labDom.badges[1].text.includes('ปฏิเสธ ciphertext ที่ถูกแก้บิต') && labDom.badges[2].text.includes('PBKDF2 100,000') && /ใช้เวลา \d+(?:\.\d+)? ms/.test(labDom.badges[2].text), JSON.stringify(labDom.badges));
  check('lab panel renders key, salt/IV, cipher/tag and fingerprint rows from state', labDom.rows.length === 4 && labDom.rows[0].v === lab1.derivedHex && labDom.rows[1].v === `${lab1.saltHex} · ${lab1.ivHex}` && labDom.rows[2].v === `${lab1.cipherHex} · ${lab1.tagHex}` && labDom.rows[3].v === lab1.fingerprintHex, JSON.stringify(labDom.rows.map((x) => [x.k, x.v.length])));

  // invalid input is refused honestly
  await setInput('cyber-pass', '');
  await b.click('[data-action="cyber-run-lab"]');
  const badLabToast = await waitToast('ต้องกรอกรหัสผ่านและข้อความ');
  await sleep(160);
  const afterBad = await getCyber();
  check('empty passphrase is rejected with a warning toast; cryptoRuns and the previous lab output stay unchanged', badLabToast && afterBad.counters.cryptoRuns === 1 && afterBad.lab.saltHex === lab1.saltHex, JSON.stringify({ toast: badLabToast, runs: afterBad.counters.cryptoRuns }));

  await setInput('cyber-pass', pass);
  await b.click('[data-action="cyber-run-lab"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.counters.cryptoRuns === 2); })()`, 8000, 'crypto run 2');
  await sleep(160);
  const lab2 = (await getCyber()).lab;
  check('second run uses a fresh random salt + IV (non-deterministic ciphertext), still verifies', lab2.saltHex !== lab1.saltHex && lab2.ivHex !== lab1.ivHex && lab2.cipherHex !== lab1.cipherHex && lab2.decryptOk === true && lab2.tamperRejected === true && (await vText('[data-b="labOut"]')).includes(lab2.derivedHex), JSON.stringify({ salt1: lab1.saltHex.slice(0, 8), salt2: lab2.saltHex.slice(0, 8), runs: 2 }));

  // ── G. HMAC-signed commands, replay + tamper rejection ─────────────────────
  section('G. HMAC-SHA256 command signing: send, replay, tamper, honest toggle');
  await resetRate();
  await setInput('cyber-cmd', 'RELAY_FREEZER_ON');
  const preSign = await getCyber();
  await b.click('[data-action="cyber-sign"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.lastCommand && s.cyber.counters.commandsSigned === ${preSign.counters.commandsSigned + 1}); })()`, 5000, 'signed command');
  await sleep(160);
  let cSign = await getCyber();
  const cmd1 = cSign.lastCommand;
  check('SIGN creates POST /api/commands with fresh timestamp, nonce and 64-hex HMAC signature', cmd1 && cmd1.method === 'POST' && cmd1.path === '/api/commands' && cmd1.body === '{"command":"RELAY_FREEZER_ON"}' && cmd1.raw.startsWith('POST /api/commands HTTP/1.1') && cmd1.raw.includes(cmd1.sig) && HEX64.test(cmd1.sig) && /^[0-9a-f]{16,64}$/.test(cmd1.nonce) && Math.abs(Date.now() - cmd1.ts) < 5000 && cSign.counters.commandsSigned === preSign.counters.commandsSigned + 1 && cSign.counters.requests === preSign.counters.requests, JSON.stringify({ method: cmd1.method, path: cmd1.path, body: cmd1.body, nonce: cmd1.nonce, sig: cmd1.sig.slice(0, 16) + '…', signed: cSign.counters.commandsSigned }));
  const worldSeed = (await getSave()).meta.worldSeed;
  const expectSig = createHmac('sha256', commandSecret(worldSeed)).update(`POST\n/api/commands\n${cmd1.ts}\n${cmd1.nonce}\n${cmd1.body}`).digest('hex');
  check('node:crypto reproduces the HMAC-SHA256 from the save worldSeed key (real crypto, not fake)', expectSig === cmd1.sig, `expected=${expectSig.slice(0, 16)}… got=${cmd1.sig.slice(0, 16)}…`);

  const cmdDom1 = await b.eval(`(() => { const v = document.querySelector('[data-b="cyberView"]'); return { rows: [...v.querySelectorAll('[data-b="cmdOut"] .co-row')].map((r) => r.querySelector('.co-v').textContent.replace(/\\s+/g, ' ').trim()), disabled: [...v.querySelectorAll('[data-action="cyber-send-signed"], [data-action="cyber-tamper"], [data-action="cyber-replay"]')].map((e) => e.disabled), secret: v.querySelector('[data-b="cmdSecret"]').textContent.trim() }; })()`);
  check('signed command panel renders nonce/ts, body, signature, nonce-cache state; buttons enable; demo-key note visible', cmdDom1.rows.length === 4 && cmdDom1.rows[0].includes(cmd1.nonce) && cmdDom1.rows[1] === cmd1.body && cmdDom1.rows[2] === cmd1.sig && cmdDom1.rows[3].includes(`เก็บ ${cSign.nonces.length} รายการ`) && cmdDom1.disabled.every((d) => d === false) && cmdDom1.secret.includes('worldSeed') && cmdDom1.secret.includes('เดโม'), JSON.stringify({ rows: cmdDom1.rows.map((x) => x.slice(0, 36)), dis: cmdDom1.disabled }));

  const noncesBefore = cSign.nonces.length;
  let cAfterSend = await clickWaitReq('[data-action="cyber-send-signed"]', 1);
  r = cAfterSend.lastResult;
  check('SEND SIGNED → allowed 200 auth_ok at origin, HMAC layer passes, nonce is stored', r.verdict === 'allowed' && r.status === 200 && r.layer === 'origin' && r.code === 'auth_ok' && r.kind === 'signed' && cAfterSend.nonces.length === noncesBefore + 1 && cAfterSend.nonces.some((n) => n.n === cmd1.nonce) && JSON.stringify(r.layers.map((l) => `${l.id}:${l.status}`)) === JSON.stringify(['rateLimit:pass', 'canonical:pass', 'waf:pass', 'param:pass', 'hmac:pass']), JSON.stringify({ res: { v: r.verdict, s: r.status, c: r.code, k: r.kind }, nonces: cAfterSend.nonces.length }));

  let cReplay = await clickWaitReq('[data-action="cyber-replay"]', 1);
  r = cReplay.lastResult;
  const replayToast = await waitToast('เกราะกัน replay');
  check('REPLAY of the same signed command → blocked 401 auth_replay at hmac, nonce cache unchanged', r.verdict === 'blocked' && r.status === 401 && r.layer === 'hmac' && r.code === 'auth_replay' && r.kind === 'replay' && cReplay.nonces.length === noncesBefore + 1, JSON.stringify({ v: r.verdict, s: r.status, l: r.layer, c: r.code, k: r.kind }));
  check('replay triggers the replay toast and crimson verdict badge; chain shows hmac block', replayToast && (await vText('.verdict-badge')) === 'ถูกบล็อก' && JSON.stringify(await layerPillStatuses()) === JSON.stringify(['pass', 'pass', 'pass', 'pass', 'block']), JSON.stringify({ toast: replayToast, pills: await layerPillStatuses() }));

  // sign a second command, then tamper with its body before sending
  await b.click('[data-action="cyber-sign"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.counters.commandsSigned === ${preSign.counters.commandsSigned + 2} && s.cyber.lastCommand && s.cyber.lastCommand.nonce !== ${JSON.stringify(cmd1.nonce)}); })()`, 5000, 'second signed command');
  await sleep(140);
  const cmd2 = (await getCyber()).lastCommand;
  check('second SIGN rotates to a new nonce and timestamp', cmd2.nonce !== cmd1.nonce && HEX64.test(cmd2.sig) && cmd2.sig !== cmd1.sig && cmd2.ts >= cmd1.ts, JSON.stringify({ n1: cmd1.nonce, n2: cmd2.nonce, ts: [cmd1.ts, cmd2.ts] }));

  await resetRate();
  let cTamper = await clickWaitReq('[data-action="cyber-tamper"]', 1);
  r = cTamper.lastResult;
  const tamperToast = await waitToast('เนื้อหาถูกแก้');
  check('TAMPER alters the body but keeps the signature → blocked 401 auth_bad_signature (forged), nonce not consumed', r.verdict === 'blocked' && r.status === 401 && r.layer === 'hmac' && r.code === 'auth_bad_signature' && r.kind === 'forged' && !cTamper.nonces.some((n) => n.n === cmd2.nonce) && cTamper.lastCommand.sig === cmd2.sig, JSON.stringify({ v: r.verdict, s: r.status, c: r.code, k: r.kind, consumed: cTamper.nonces.some((n) => n.n === cmd2.nonce) }));
  check('tamper toast names the failing HMAC check', tamperToast && (await toasts()).some((x) => x.includes('auth_bad_signature')), JSON.stringify(await toasts()));

  // HMAC defense off → forged + replayed commands pass (honest toggle)
  await setDef('hmac', false);
  await waitPosture(80, 'B');
  r = await sendPreset('forged');
  check('hmac off → FORGED preset (zero signature) is allowed 200 at origin; hmac layer marked off', r.verdict === 'allowed' && r.status === 200 && r.layer === 'origin' && r.code === 'ok' && JSON.stringify(await layerPillStatuses()) === JSON.stringify(['pass', 'pass', 'pass', 'pass', 'off']), JSON.stringify({ v: r.verdict, s: r.status, c: r.code, pills: await layerPillStatuses() }));
  await resetRate();
  const lenBeforeOffReplay = (await getCyber()).nonces.length;
  let cOffReplay = await clickWaitReq('[data-action="cyber-replay"]', 1);
  r = cOffReplay.lastResult;
  check('hmac off → replaying the old signed command passes too (replay guard disabled with the layer)', r.verdict === 'allowed' && r.status === 200 && r.layer === 'origin' && r.code === 'ok' && cOffReplay.nonces.length === lenBeforeOffReplay, JSON.stringify({ v: r.verdict, s: r.status, c: r.code }));
  await setDef('hmac', true);
  await waitPosture(100, 'A');

  // hmac back on: cmd2 was never accepted, so its first use passes and the second is a replay
  await resetRate();
  let cCmd2 = await clickWaitReq('[data-action="cyber-replay"]', 1);
  r = cCmd2.lastResult;
  check('hmac back on: cmd2 first use (via REPLAY button) now passes auth_ok and consumes its nonce', r.verdict === 'allowed' && r.status === 200 && r.layer === 'origin' && r.code === 'auth_ok' && r.kind === 'signed' && cCmd2.nonces.some((n) => n.n === cmd2.nonce), JSON.stringify({ v: r.verdict, s: r.status, c: r.code, k: r.kind }));
  await resetRate();
  let cCmd2Again = await clickWaitReq('[data-action="cyber-replay"]', 1);
  r = cCmd2Again.lastResult;
  check('and a second use of cmd2 is rejected 401 auth_replay', r.verdict === 'blocked' && r.status === 401 && r.layer === 'hmac' && r.code === 'auth_replay' && r.kind === 'replay', JSON.stringify({ v: r.verdict, s: r.status, c: r.code, k: r.kind }));

  // snapshot before language switch + reload
  await resetRate();
  await waitNoToasts(1500);
  const snap = await getCyber();
  const snapSave = await getSave();
  const snapDom = {
    hudCounters: await vText('[data-b="hudCounters"]'),
    matrix: await idsNums(),
    sweepChip: await vText('[data-b="idsSweepChip"]'),
    labHas: (await vText('[data-b="labOut"]')).includes(snap.lab.derivedHex),
    cmdHas: (await vText('[data-b="cmdOut"]')).includes(snap.lastCommand.sig),
  };
  const expectedHud = `REQ ${snap.counters.requests} · ผ่าน ${snap.counters.passed} · บล็อก ${snap.counters.blocked} · SAFE ${snap.counters.neutralized}`;
  check('HUD counter line + matrix are bound to persisted counters before reload', snapDom.hudCounters === expectedHud && snapDom.labHas && snapDom.cmdHas && snapDom.matrix.tp === 14 && snapDom.sweepChip === `สแกนแล้ว ${snap.counters.sweeps}`, JSON.stringify({ expect: expectedHud, got: snapDom.hudCounters, sweeps: snap.counters.sweeps }));

  // ── H. TH/EN switch + responsive layout audits ─────────────────────────────
  section('H. TH ⇄ EN switch and layout fit at 1440×900 / 1280×800 / 1920×1080');
  await b.click('[data-action="set-lang"][data-lang="en"]');
  await b.waitFor(`document.documentElement.lang === 'en' && document.querySelector('#stage .tab.is-active[data-tab="warroom"] .war-view-btn[data-view="cyber"] .wvb-main')?.textContent.trim() === 'CYBER DEFENSE'`, 5000, 'EN rebuild');
  await sleep(260);
  const en = await b.eval(`(() => {
    const tab = document.querySelector('#stage .tab.is-active');
    const view = tab.querySelector('[data-b="cyberView"]');
    const sub = tab.querySelector('.war-subnav');
    const cy = document.querySelector('[data-b="cyberView"]');
    return {
      warView: tab.dataset.warView || '', cyberHidden: view.classList.contains('hidden'),
      subText: sub.innerText, viewText: view.innerText,
      titles: [...view.querySelectorAll('.card-title')].map((e) => e.textContent.trim()),
      btnOps: tab.querySelector('[data-view="ops"] .wvb-main')?.textContent.trim(), btnCyber: tab.querySelector('[data-view="cyber"] .wvb-main')?.textContent.trim(),
      mini: tab.querySelector('[data-b="cyberMini"]')?.textContent.trim(),
      posture: [cy.querySelector('[data-b="postureScore"]').textContent.trim(), cy.querySelector('[data-b="postureGrade"]').textContent.trim()],
      code: cy.querySelector('.fr-code')?.textContent.trim(), badge: cy.querySelector('.verdict-badge')?.textContent.trim(), kind: cy.querySelector('.fr-kind')?.textContent.trim(), reason: cy.querySelector('.fr-reason')?.textContent.trim(),
      pillLabels: [...cy.querySelectorAll('.fr-chain .layer-pill')].map((e) => e.childNodes[1]?.textContent?.trim() || e.textContent.replace(/PASS|BLOCK|SKIP|OFF|SAFE/g, '').trim()),
      defWaf: cy.querySelector('[data-b="def-waf"] b')?.textContent.trim(), defWafState: cy.querySelector('[data-b="defState-waf"]')?.textContent.trim(),
      ids: [...cy.querySelectorAll('.ids-tile')].map((e) => (e.querySelector('span')?.textContent || '').trim() + '=' + (e.querySelector('b')?.textContent || '').trim()),
      labBtn: cy.querySelector('[data-action="cyber-run-lab"]')?.textContent.replace(/\\s+/g, ' ').trim(), sweepBtn: cy.querySelector('[data-action="cyber-sweep"]')?.textContent.replace(/\\s+/g, ' ').trim(),
    };
  })()`);
  check('EN rebuild keeps WAR-ROOM active on the cyber sub-view (persisted warView)', en.warView === 'cyber' && en.cyberHidden === false && en.btnOps === 'OPERATIONS' && en.btnCyber === 'CYBER DEFENSE', JSON.stringify({ warView: en.warView, hidden: en.cyberHidden, ops: en.btnOps, cyber: en.btnCyber }));
  check('EN card titles + controls are translated', JSON.stringify(en.titles) === JSON.stringify(['SENTINEL GRID', 'DEFENSE POSTURE', 'LIVE-FIRE ATTACK RANGE', 'IDS TELEMETRY', 'WEB CRYPTO LAB']) && en.defWaf === 'WAF Signature Guard' && en.defWafState === 'ON' && en.labBtn.startsWith('SEAL + TAMPER TEST') && en.sweepBtn.startsWith('RUN SWEEP') && en.mini === 'GRADE A · 100/100', JSON.stringify({ titles: en.titles, waf: en.defWaf, mini: en.mini, lab: en.labBtn }));
  check('EN persisted result + chain pills are translated (no TH left in result panel)', en.code === 'auth_replay' && en.badge === 'BLOCKED' && en.kind === 'REPLAYED COMMAND' && en.reason === 'This nonce was already used' && en.pillLabels.includes('RATE') && en.pillLabels.includes('CANONICAL') && en.pillLabels.includes('HMAC'), JSON.stringify({ code: en.code, badge: en.badge, kind: en.kind, reason: en.reason, pills: en.pillLabels }));
  check('EN metrics labels: PRECISION 87.5% / RECALL 100.0% / F1 93.3% / FPR 14.3% / ACCURACY 92.9%', JSON.stringify(en.ids) === JSON.stringify(['PRECISION=87.5%', 'RECALL=100.0%', 'F1=93.3%', 'FPR=14.3%', 'ACCURACY=92.9%']), JSON.stringify(en.ids));
  check('no Thai characters remain in the EN cyber view or sub-view switch', !THAI_RE.test(en.subText) && !THAI_RE.test(en.viewText), JSON.stringify({ sub: THAI_RE.test(en.subText), view: THAI_RE.test(en.viewText) }));

  await waitNoToasts(1500);
  await audit('1440-en', 1440, 900);
  await audit('1280-en', 1280, 800);
  await audit('1920-en', 1920, 1080);
  await b.viewport(1440, 900);
  await sleep(200);

  await b.click('[data-action="set-lang"][data-lang="th"]');
  await b.waitFor(`document.documentElement.lang === 'th' && document.querySelector('#stage .tab.is-active[data-tab="warroom"] .war-view-btn[data-view="cyber"] .wvb-main')?.textContent.trim() === 'ป้องกันไซเบอร์'`, 5000, 'TH rebuild');
  await sleep(260);
  const thBack = { warView: await b.eval(`document.querySelector('#stage .tab.is-active').dataset.warView || ''`), code: await vText('.fr-code'), state: await b.eval(`document.querySelector('[data-b="cyberView"] [data-b="defState-waf"]')?.textContent.trim()`) };
  check('switching back to TH restores Thai labels and the same persisted state', thBack.warView === 'cyber' && thBack.code === 'auth_replay' && thBack.state === 'เปิด', JSON.stringify(thBack));

  await waitNoToasts(1500);
  await audit('1440', 1440, 900);

  // snapshot for reload check (after language rebuilds; state unchanged)
  const beforeReload = await getCyber();

  // ── I. persistence across reload ───────────────────────────────────────────
  section('I. persistence across reload (warView, counters, lab, lastCommand, nonce cache)');
  await b.viewport(1440, 900);
  await b.reload();
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot after reload');
  await sleep(250);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`document.querySelector('#stage .tab.is-active[data-tab="warroom"] .war-subnav') && document.querySelector('#stage .tab.is-active')?.dataset.warView === 'cyber'`, 5000, 'warroom cyber after reload');
  await sleep(420);

  const afterReload = await b.eval(`(() => {
    const tab = document.querySelector('#stage .tab.is-active');
    const v = tab.querySelector('[data-b="cyberView"]');
    const c = v.querySelector('canvas');
    return {
      tab: tab.dataset.tab || '', warView: tab.dataset.warView || '', opsHidden: tab.querySelector('[data-b="opsView"]').classList.contains('hidden'), cyberHidden: v.classList.contains('hidden'),
      hudCounters: v.querySelector('[data-b="hudCounters"]').textContent.trim(),
      matrix: ['.is-tp b', '.is-fp b', '.is-fn b', '.is-tn b'].map((s) => v.querySelector('[data-b="idsMatrix"] ' + s).textContent.trim()),
      sweepChip: v.querySelector('[data-b="idsSweepChip"]').textContent.trim(),
      labRows: v.querySelectorAll('[data-b="labOut"] .co-row').length, cmdRows: v.querySelectorAll('[data-b="cmdOut"] .co-row').length,
      resultCode: v.querySelector('.fr-code')?.textContent.trim(), badge: v.querySelector('.verdict-badge')?.textContent.trim(),
      disabled: [...v.querySelectorAll('[data-action="cyber-send-signed"], [data-action="cyber-tamper"], [data-action="cyber-replay"]')].map((e) => e.disabled),
      canvas: { w: Math.round(c.getBoundingClientRect().width), h: Math.round(c.getBoundingClientRect().height) },
      mini: tab.querySelector('[data-b="cyberMini"]').textContent.trim(),
    };
  })()`);
  const rc = await getCyber();
  const expectedReloadHud = `REQ ${beforeReload.counters.requests} · ผ่าน ${beforeReload.counters.passed} · บล็อก ${beforeReload.counters.blocked} · SAFE ${beforeReload.counters.neutralized}`;
  check('reload keeps WAR-ROOM on CYBER DEFENSE without re-clicking the switch (warView persisted)', afterReload.tab === 'warroom' && afterReload.warView === 'cyber' && afterReload.opsHidden && !afterReload.cyberHidden, JSON.stringify({ tab: afterReload.tab, warView: afterReload.warView, opsHidden: afterReload.opsHidden, cyberHidden: afterReload.cyberHidden }));
  check('reload restores counters, HUD line, IDS matrix, sweep chip and posture mini chip', rc.counters.requests === beforeReload.counters.requests && rc.counters.passed === beforeReload.counters.passed && rc.counters.blocked === beforeReload.counters.blocked && rc.counters.neutralized === beforeReload.counters.neutralized && afterReload.hudCounters === expectedReloadHud && JSON.stringify(afterReload.matrix) === JSON.stringify(['14', '2', '0', '12']) && afterReload.sweepChip === `สแกนแล้ว ${beforeReload.counters.sweeps}` && afterReload.mini === 'เกรด A · 100/100', JSON.stringify({ hud: afterReload.hudCounters, expect: expectedReloadHud, matrix: afterReload.matrix, sweep: afterReload.sweepChip }));
  check('reload restores crypto lab output and signed command (inputs are not persisted, outputs are)', afterReload.labRows === 4 && afterReload.cmdRows === 4 && rc.lab.derivedHex === beforeReload.lab.derivedHex && rc.lab.saltHex === beforeReload.lab.saltHex && rc.lastCommand.sig === beforeReload.lastCommand.sig && rc.lastCommand.nonce === beforeReload.lastCommand.nonce && afterReload.disabled.every((d) => d === false), JSON.stringify({ labRows: afterReload.labRows, cmdRows: afterReload.cmdRows, sigSame: rc.lastCommand.sig === beforeReload.lastCommand.sig, dis: afterReload.disabled }));
  check('reload restores nonce cache and last result (auth_replay shown before any new action)', rc.nonces.length === beforeReload.nonces.length && rc.nonces.some((n) => n.n === beforeReload.lastCommand.nonce) && afterReload.resultCode === 'auth_replay' && afterReload.badge === 'ถูกบล็อก', JSON.stringify({ nonces: rc.nonces.length, before: beforeReload.nonces.length, code: afterReload.resultCode }));

  const replayAfterReload = await clickWaitReq('[data-action="cyber-replay"]', 1);
  r = replayAfterReload.lastResult;
  check('replaying the persisted command right after reload is still rejected 401 auth_replay (replay guard survives reload)', r.verdict === 'blocked' && r.status === 401 && r.layer === 'hmac' && r.code === 'auth_replay' && r.kind === 'replay', JSON.stringify({ v: r.verdict, s: r.status, c: r.code, l: r.layer }));

  await waitNoToasts(2500);
  await audit('1440-reloaded', 1440, 900);
  await audit('1280', 1280, 800);
  await audit('1920', 1920, 1080);
  await b.viewport(1440, 900);
  await sleep(150);
  await waitNoToasts(1200);
  await audit('1440-final', 1440, 900);

  // ── J. console health ──────────────────────────────────────────────────────
  section('J. console health');
  check('no console errors / uncaught exceptions during the whole cyber bench run', b.errors.length === 0, JSON.stringify(b.errors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\ncyber QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${safe(String(f.detail).slice(0, 300))}` : ''}`);
  process.exitCode = 1;
}
