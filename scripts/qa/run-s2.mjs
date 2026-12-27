// scripts/qa/run-s2.mjs — Sprint S2 browser QA: PWA shell (manifest, CSP, service worker cache),
// About / Privacy / License modal (TH/EN, pauses the clock, fits 1440 + 1280), JSON save
// export → New Game mutation → import round-trip (+ invalid file rejection), standard gamepad
// navigation over a fake pad and an offline reload.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s2.mjs`.
// Profiles, downloads and screenshots land in the gitignored .qa/ folder.
import { readdirSync, readFileSync, writeFileSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { APP_VERSION, SOURCE_URL, LICENSE_URL, UPSTREAM_URL, PRIVACY_URL } from '../../src/version.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const ACH_KEY = 'sovereign-origin-os.achievements.v1';
const CACHE_NAME = 'sovereign-origin-os-v1';
const QA_DIR = resolve(fileURLToPath(new URL('../../.qa', import.meta.url)));
const DL_DIR = join(QA_DIR, 'downloads');
const INVALID_PATH = join(QA_DIR, 's2-invalid.json');

// Expected copy is written out literally so the QA does not grade the app against itself.
const TH = {
  aboutTitle: 'เกี่ยวกับเกม',
  aboutClose: 'ปิด',
  meta: ['เวอร์ชัน 0.1.0', 'แพลตฟอร์ม web'],
  heads: ['เกม', 'ปฐมบท — เจตจำนงต้นกำเนิด', 'ข้อมูลและความเป็นส่วนตัว', 'สัญญาอนุญาตและซอร์สโค้ด'],
  prologueBtn: 'เล่นปฐมบทอีกครั้ง',
  links: ['นโยบายความเป็นส่วนตัว (เว็บ)', 'ซอร์สโค้ดบน GitHub', 'ข้อความสัญญาอนุญาต AGPL-3.0', 'โปรเจกต์ต้นทาง sovereign-origin'],
  toastExported: 'ดาวน์โหลดไฟล์เซฟแล้ว',
  toastImported: 'นำเข้าเซฟแล้ว',
  toastBadSave: 'ไฟล์เซฟไม่ถูกต้อง',
  toastGamepad: 'เชื่อมต่อเกมแพดแล้ว',
  ruleDesigner: 'นักออกแบบกฎ',
  autosaveHint: 'บันทึกอัตโนมัติ',
};
const EN = {
  aboutTitle: 'About',
  aboutClose: 'Close',
  meta: ['Version 0.1.0', 'Platform web'],
  heads: ['The game', 'Prologue — The Origin Will', 'Data and privacy', 'License and source'],
  prologueBtn: 'Replay the prologue',
  links: ['Privacy policy (web)', 'Source code on GitHub', 'AGPL-3.0 license text', 'Upstream project sovereign-origin'],
};
const LINK_HREFS = [PRIVACY_URL, SOURCE_URL, LICENSE_URL, UPSTREAM_URL];
const THAI_RE = /[\u0E00-\u0E7F]/;
const RAW_KEY_RE = /\b(?:about|life|toast|ach|top|modal)\.[A-Za-z][A-Za-z0-9_.]*/;

const results = [];
const safe = (v) => String(v).replace(/[^\x20-\x7E]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const shown = detail ? safe(String(detail).length > 260 ? String(detail).slice(0, 260) + '…' : detail) : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${shown ? ` — ${shown}` : ''}`);
}

// ── page-side snippets ────────────────────────────────────────────────────────
const toastsExpr = `[...document.querySelectorAll('#toast-root .toast')].map((el) => (el.textContent || '').replace(/\\s+/g, ' ').trim())`;
const ringExpr = `(() => {
  const els = [...document.querySelectorAll('.is-gp-focus')];
  return {
    count: els.length,
    items: els.map((el) => ({
      tag: el.tagName.toLowerCase(),
      action: el.dataset ? el.dataset.action || null : null,
      inModal: !!el.closest('#modal-root'),
      inTab: (el.closest('.tab.is-active') || {}).dataset ? el.closest('.tab.is-active').dataset.tab : null,
      label: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 48),
      href: el.getAttribute ? el.getAttribute('href') : null,
    })),
  };
})()`;
const ABOUT_INFO_EXPR = `(() => {
  const modal = document.querySelector('#modal-root .modal');
  if (!modal) return null;
  const txt = (el) => (el ? (el.textContent || '').replace(/\\s+/g, ' ').trim() : '');
  const r = modal.getBoundingClientRect();
  const all = [...modal.querySelectorAll('*')].filter((el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; });
  const overflowers = all.filter((el) => { const cs = getComputedStyle(el); return el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2 && cs.overflowX === 'visible'; })
    .slice(0, 8).map((el) => el.tagName.toLowerCase() + '.' + String(el.className || '').split(' ')[0] + ' sw=' + el.scrollWidth + ' cw=' + el.clientWidth);
  const de = document.documentElement;
  return {
    kicker: txt(modal.querySelector('.modal-kicker')),
    title: txt(modal.querySelector('.modal-title')),
    closeLabel: txt(modal.querySelector('.modal-actions [data-action="close-modal"]')),
    meta: [...modal.querySelectorAll('.about-meta span')].map(txt),
    heads: [...modal.querySelectorAll('.about-sec h3')].map(txt),
    prologueBtn: txt(modal.querySelector('[data-action="open-prologue"]')),
    paras: [...modal.querySelectorAll('.about-sec p:not(.about-links)')].map(txt),
    links: [...modal.querySelectorAll('.about-links a')].map((a) => ({ href: a.getAttribute('href'), text: txt(a), target: a.getAttribute('target'), rel: a.getAttribute('rel') || '' })),
    text: txt(modal),
    rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) },
    doc: { sw: de.scrollWidth, sh: de.scrollHeight, vw: innerWidth, vh: innerHeight },
    fits: r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
    noScroll: modal.scrollHeight <= modal.clientHeight + 1 && modal.scrollWidth <= modal.clientWidth + 1,
    overflowers,
  };
})()`;

// ── helpers ───────────────────────────────────────────────────────────────────
const b = await launch({ port: 9336, profile: 'profile-s2' });

async function waitTrue(expr, timeout = 6000) {
  try {
    await b.waitFor(expr, timeout, 'cond');
    return true;
  } catch {
    return false;
  }
}
const toasts = () => b.eval(toastsExpr);
const activeTab = () => b.eval(`document.querySelector('#stage .tab.is-active')?.dataset.tab || null`);
const textOf = (sel) => b.eval(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);

// S53: headless software rendering can drop the page to ~6 fps while a blurred modal is open
// (measured 100–330 ms frames), so a fixed 110 ms hold could fall entirely between two animation
// frames and the once-per-frame gamepad poller never saw the press. Hold the button (and then the
// release) until at least k animation frames have actually run.
const waitFrames = (k) =>
  b.eval(`new Promise((res) => { let c = 0; const f = () => { if (++c >= ${k}) res(true); else requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => res(false), 2000); })`);

async function padTap(index, hold = 110, gap = 200) {
  await b.eval(`window.__padBtn(${index}, true)`);
  await sleep(hold);
  await waitFrames(3);
  await b.eval(`window.__padBtn(${index}, false)`);
  await sleep(gap);
  await waitFrames(2);
}

async function setInputFile(selector, filePath) {
  const { root } = await b.send('DOM.getDocument', { depth: 1 });
  const { nodeId } = await b.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  if (!nodeId) throw new Error(`file input not found: ${selector}`);
  await b.send('DOM.setFileInputFiles', { files: [filePath], nodeId });
}

const PAD = { A: 0, B: 1, LB: 4, RB: 5, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

const cspSeen = [];
let swSession = null;
let swAuto = null;
// S53: flattened auto-attach hands us a session to the page's service worker whenever Chrome
// exposes one (Target.getTargets does not always list it), so the offline probe can block the
// SW's own network fetch for the probe URL.
b.on('Target.attachedToTarget', (p) => {
  const ti = (p && p.targetInfo) || {};
  if (!swAuto && ti.type === 'service_worker' && /\/sw\.js(\?|$)/.test(ti.url || '')) swAuto = p.sessionId;
});
try {
  await b.send('DOM.enable');
  await b.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await b.send('Network.enable');
  await b.viewport(1440, 900);
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  const injCsp = await b.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__cspViolations = []; document.addEventListener('securitypolicyviolation', function (e) { window.__cspViolations.push((e.violatedDirective || '') + ' ' + (e.blockedURI || '')); });`,
  });

  // ── A. clean profile → fresh boot + PWA shell ──────────────────────────────
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (initial)');
  await b.eval(`(async () => {
    try { localStorage.clear(); sessionStorage.clear(); } catch {}
    try { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.unregister())); } catch {}
    for (let i = 0; i < 3; i++) {
      try { const names = await caches.keys(); await Promise.all(names.map((n) => caches.delete(n))); } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    return true;
  })()`);
  // Wipe storage again at the start of the next document (beforeunload of the old page may re-save).
  const injFresh = await b.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.removeItem(${JSON.stringify(SAVE_KEY)}); localStorage.removeItem(${JSON.stringify(ACH_KEY)}); } catch (e) {}`,
  });
  await b.reload();
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (fresh)');
  await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injFresh.identifier });

  // S53: wait for the WHOLE precache. sw.js installs with cache.addAll(PRECACHE) and claims the
  // page while the cache is still filling, so checking only "cache exists" could read a partial
  // cache. Count the './' entries in the served sw.js and require the cache to hold that many.
  const swWait = `(async () => {
    if (!('serviceWorker' in navigator)) return false;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || !reg.active || reg.active.state !== 'activated' || !navigator.serviceWorker.controller) return false;
    const names = await caches.keys();
    if (!names.includes(${JSON.stringify(CACHE_NAME)})) return false;
    let want = 0;
    try {
      const txt = await (await fetch('sw.js', { cache: 'no-store' })).text();
      const a = txt.indexOf('const PRECACHE');
      const bEnd = txt.indexOf('];', a);
      if (a >= 0 && bEnd > a) want = txt.slice(a, bEnd).split("'./").length - 1;
    } catch { /* keep want = 0 → only existence is checked */ }
    const c = await caches.open(${JSON.stringify(CACHE_NAME)});
    const count = (await c.keys()).length;
    return count >= Math.max(1, want) ? count : false;
  })()`;
  let swOk = await waitTrue(swWait, 30000);
  if (!swOk) {
    // S53: the first install can die mid-way (the clean-profile cleanup unregisters it while
    // cache.addAll is still running). Run the cleanup once more, reload and wait again.
    await b.eval(`(async () => {
      try { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.unregister())); } catch {}
      for (let i = 0; i < 3; i++) {
        try { const names = await caches.keys(); await Promise.all(names.map((n) => caches.delete(n))); } catch {}
        await new Promise((r) => setTimeout(r, 150));
      }
      return true;
    })()`);
    await b.reload();
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (sw retry)');
    swOk = await waitTrue(swWait, 30000);
  }

  const shellInfo = await b.eval(`(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    const cspMeta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    const theme = document.querySelector('meta[name="theme-color"]');
    const reg = ('serviceWorker' in navigator) ? await navigator.serviceWorker.getRegistration() : null;
    const cacheNames = ('caches' in window) ? await caches.keys() : [];
    let cacheCount = 0;
    let cachePaths = [];
    if (cacheNames.includes(${JSON.stringify(CACHE_NAME)})) {
      const c = await caches.open(${JSON.stringify(CACHE_NAME)});
      const ks = await c.keys();
      cacheCount = ks.length;
      cachePaths = ks.map((r) => new URL(r.url).pathname);
    }
    let manifest = null;
    try {
      const res = await fetch('./manifest.webmanifest');
      manifest = { status: res.status, type: res.headers.get('content-type') || '', body: await res.json() };
    } catch (e) { manifest = { error: String(e) }; }
    return {
      href: link ? link.getAttribute('href') : null,
      csp: cspMeta ? cspMeta.getAttribute('content') : '',
      theme: theme ? theme.getAttribute('content') : null,
      lang: document.documentElement.lang,
      tabs: document.querySelectorAll('#stage .tab').length,
      controller: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
      swState: reg && reg.active ? reg.active.state : null,
      cacheNames, cacheCount, cachePaths,
      manifest,
    };
  })()`);
  let swType = '';
  let swStatus = 0;
  try {
    const swRes = await fetch(BASE.replace(/\?.*$/, '') + 'sw.js');
    swStatus = swRes.status;
    swType = swRes.headers.get('content-type') || '';
  } catch (e) {
    swType = 'fetch error: ' + e.message;
  }
  console.log('SHELL', JSON.stringify({ swOk, lang: shellInfo.lang, cacheCount: shellInfo.cacheCount, controller: shellInfo.controller, swState: shellInfo.swState, manifestStatus: shellInfo.manifest?.status, manifestType: shellInfo.manifest?.type, swStatus, swType }));

  const mf = shellInfo.manifest || {};
  const mBody = mf.body || {};
  check('manifest is linked from index.html and served', shellInfo.href === './manifest.webmanifest' && mf.status === 200 && /manifest\+json/.test(mf.type || ''), JSON.stringify({ href: shellInfo.href, status: mf.status, type: mf.type }));
  check(
    'manifest describes an installable standalone app with the SVG icon',
    mBody.name === 'OUTPOST 90' &&
      mBody.short_name === 'OUTPOST 90' &&
      mBody.display === 'standalone' &&
      mBody.start_url === './' &&
      mBody.scope === './' &&
      mBody.theme_color === '#0b0d0f' &&
      mBody.background_color === '#0b0d0f' &&
      Array.isArray(mBody.icons) &&
      mBody.icons.length === 1 &&
      mBody.icons[0].src === './assets/icon.svg' &&
      mBody.icons[0].sizes === 'any' &&
      mBody.icons[0].type === 'image/svg+xml',
    JSON.stringify(mBody).slice(0, 240)
  );
  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
  ];
  const missingCsp = cspDirectives.filter((d) => !String(shellInfo.csp || '').includes(d));
  check('CSP meta carries every locked-down directive', missingCsp.length === 0, missingCsp.join(' | ') || shellInfo.csp);
  check('theme-color meta is the Obsidian surface', shellInfo.theme === '#0b0d0f' && shellInfo.lang === 'th' && shellInfo.tabs === 6, JSON.stringify({ theme: shellInfo.theme, lang: shellInfo.lang, tabs: shellInfo.tabs }));
  check('sw.js is served as JavaScript with a relative registration', swStatus === 200 && /javascript/.test(swType), `${swStatus} ${swType}`);
  check('service worker is activated and controls the page', shellInfo.controller === true && shellInfo.swState === 'activated', JSON.stringify({ controller: shellInfo.controller, swState: shellInfo.swState }));
  const cachePaths = shellInfo.cachePaths || [];
  const mustHave = ['/', '/index.html', '/manifest.webmanifest', '/assets/icon.svg', '/src/main.js', '/src/saveio.js', '/src/gamepad.js', '/src/ui/about.js', '/data/seed/sovereign-origin.seed.json'];
  const cacheMiss = mustHave.filter((p) => !cachePaths.includes(p));
  check(`precache holds ${shellInfo.cacheCount} entries (>= 39) incl. every S2 module`, shellInfo.cacheNames.includes(CACHE_NAME) && shellInfo.cacheCount >= 39 && cacheMiss.length === 0, JSON.stringify({ names: shellInfo.cacheNames, count: shellInfo.cacheCount, missing: cacheMiss }));

  // ── B. About modal: clock pause, TH content, links, fit ────────────────────
  const runA = await textOf('[data-b="hm"]');
  await sleep(900);
  const runB = await textOf('[data-b="hm"]');
  check('sim clock runs at 1× before opening About', runA !== runB, `${runA} → ${runB}`);

  await b.click('[data-action="open-about"]');
  await sleep(280);
  const hmA = await textOf('[data-b="hm"]');
  await sleep(1250);
  const hmB = await textOf('[data-b="hm"]');
  const aboutTh = await b.eval(ABOUT_INFO_EXPR);
  if (aboutTh) await b.shot('s2-1440-about-th');

  check('About modal opens from the top bar with title + close in TH', !!aboutTh && aboutTh.title === TH.aboutTitle && aboutTh.kicker === 'SOVEREIGN ORIGIN OS' && aboutTh.closeLabel === TH.aboutClose, JSON.stringify({ title: aboutTh?.title, kicker: aboutTh?.kicker, close: aboutTh?.closeLabel }));
  check('About meta shows version 0.1.0 and platform web', !!aboutTh && aboutTh.meta.length === 2 && aboutTh.meta[0] === TH.meta[0] && aboutTh.meta[1] === TH.meta[1], JSON.stringify(aboutTh?.meta));
  check('About TH sections: game / prologue / privacy / license', !!aboutTh && JSON.stringify(aboutTh.heads) === JSON.stringify(TH.heads) && aboutTh.prologueBtn === TH.prologueBtn && aboutTh.paras.length === 6 && aboutTh.text.includes('AGPL-3.0-only') && aboutTh.text.includes('90 วัน') && THAI_RE.test(aboutTh.text), JSON.stringify({ heads: aboutTh?.heads, prologueBtn: aboutTh?.prologueBtn, paras: aboutTh?.paras?.length }));
  const thLinks = aboutTh ? aboutTh.links : [];
  check(
    'About links point at privacy / source / AGPL text / upstream (new tab, noopener)',
    thLinks.length === 4 &&
      thLinks.every((l, i) => l.href === LINK_HREFS[i] && l.text === TH.links[i] && l.target === '_blank' && /noopener/.test(l.rel) && /noreferrer/.test(l.rel)),
    JSON.stringify(thLinks.map((l) => [l.href, l.target, l.rel]))
  );
  check('About TH has no raw i18n keys or undefined values', !!aboutTh && !RAW_KEY_RE.test(aboutTh.text) && !/undefined|null/.test(aboutTh.text), (aboutTh?.text || '').slice(0, 160));
  check(
    'About fits 1440×900 with no modal scroll or overflow',
    !!aboutTh && aboutTh.doc.vw === 1440 && aboutTh.doc.vh === 900 && aboutTh.fits && aboutTh.noScroll && aboutTh.overflowers.length === 0 && aboutTh.doc.sw <= aboutTh.doc.vw && aboutTh.doc.sh <= aboutTh.doc.vh,
    JSON.stringify({ rect: aboutTh?.rect, noScroll: aboutTh?.noScroll, overflowers: aboutTh?.overflowers, doc: aboutTh?.doc })
  );
  check('About modal pauses the simulation clock', hmA === hmB, `${hmA} → ${hmB} over 1.25s`);

  await b.click('#modal-root [data-action="close-modal"]');
  await sleep(1000);
  const hmC = await textOf('[data-b="hm"]');
  const modalGone = await b.eval(`!document.querySelector('#modal-root .modal')`);
  check('Close button dismisses About and the clock resumes', modalGone && hmC !== hmB, `closed=${modalGone} hm ${hmB} → ${hmC}`);

  // ── B2. About in EN at 1440 and 1280, Esc closes ───────────────────────────
  await b.click('[data-action="set-lang"][data-lang="en"]');
  await sleep(420);
  await b.click('[data-action="open-about"]');
  await sleep(280);
  const aboutEn = await b.eval(ABOUT_INFO_EXPR);
  if (aboutEn) await b.shot('s2-1440-about-en');
  check('About modal switches to EN', !!aboutEn && aboutEn.title === EN.aboutTitle && aboutEn.closeLabel === EN.aboutClose && JSON.stringify(aboutEn.meta) === JSON.stringify(EN.meta) && JSON.stringify(aboutEn.heads) === JSON.stringify(EN.heads) && aboutEn.prologueBtn === EN.prologueBtn, JSON.stringify({ title: aboutEn?.title, meta: aboutEn?.meta, heads: aboutEn?.heads, prologueBtn: aboutEn?.prologueBtn }));
  const enLinks = aboutEn ? aboutEn.links : [];
  check('About EN links keep the same URLs with EN labels', enLinks.length === 4 && enLinks.every((l, i) => l.href === LINK_HREFS[i] && l.text === EN.links[i] && l.target === '_blank'), JSON.stringify(enLinks.map((l) => [l.text, l.href])));
  check(
    'About EN: no Thai, no raw keys, mentions 90 days + AGPL-3.0-only',
    !!aboutEn && !THAI_RE.test(aboutEn.text) && !RAW_KEY_RE.test(aboutEn.text) && !/undefined|null/.test(aboutEn.text) && aboutEn.text.includes('90 days') && aboutEn.text.includes('AGPL-3.0-only'),
    (aboutEn?.text || '').slice(0, 160)
  );
  check(
    'About EN fits 1440×900 with no modal scroll or overflow',
    !!aboutEn && aboutEn.doc.vw === 1440 && aboutEn.doc.vh === 900 && aboutEn.fits && aboutEn.noScroll && aboutEn.overflowers.length === 0 && aboutEn.doc.sw <= aboutEn.doc.vw && aboutEn.doc.sh <= aboutEn.doc.vh,
    JSON.stringify({ rect: aboutEn?.rect, noScroll: aboutEn?.noScroll, overflowers: aboutEn?.overflowers })
  );

  await b.viewport(1280, 800);
  await sleep(320);
  const aboutEn1280 = await b.eval(ABOUT_INFO_EXPR);
  if (aboutEn1280) await b.shot('s2-1280-about-en');
  check(
    'About EN fits 1280×800 with no modal scroll or overflow',
    !!aboutEn1280 && aboutEn1280.doc.vw === 1280 && aboutEn1280.doc.vh === 800 && aboutEn1280.fits && aboutEn1280.noScroll && aboutEn1280.overflowers.length === 0 && aboutEn1280.doc.sw <= aboutEn1280.doc.vw && aboutEn1280.doc.sh <= aboutEn1280.doc.vh,
    JSON.stringify({ rect: aboutEn1280?.rect, noScroll: aboutEn1280?.noScroll, overflowers: aboutEn1280?.overflowers })
  );

  await b.viewport(1440, 900);
  await sleep(260);
  await b.key('Escape', 'Escape');
  await sleep(280);
  const escClosed = await b.eval(`!document.querySelector('#modal-root .modal')`);
  check('Escape closes the About modal', escClosed);

  await b.click('[data-action="set-lang"][data-lang="th"]');
  await sleep(420);
  const langBack = await b.eval(`document.documentElement.lang === 'th' && document.documentElement.dataset.lang === 'th'`);
  check('language switches back to TH', langBack);

  // ── C. unlock custom_rule, volume 45%, pause, export the save ──────────────
  await b.click('[data-action="set-tab"][data-tab="energy"]');
  await sleep(350);
  await b.click('[data-action="toggle-rule-editor"]');
  await sleep(300);
  await b.eval(`(() => {
    const set = (f, v) => { const el = document.querySelector('[data-f="' + f + '"]'); if (el) { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); } };
    set('name', 'QA S2 rule');
    set('metric1', 'BATT_SOC'); set('op1', '<'); set('val1', '30');
    set('metric2', 'NONE'); set('actionType', 'SHED_LOAD'); set('target', 'LIGHTS');
  })()`);
  await b.click('[data-action="create-rule"]');
  await sleep(550);
  const ruleStore = await b.eval(`(() => ({ ach: JSON.parse(localStorage.getItem(${JSON.stringify(ACH_KEY)}) || '{}').unlocked || {}, toastList: ${toastsExpr} }))()`);
  check(
    'creating a custom rule unlocks custom_rule live with a toast',
    Object.keys(ruleStore.ach).length === 1 && Number.isFinite(ruleStore.ach.custom_rule) && ruleStore.toastList.some((t) => t.includes(TH.ruleDesigner)),
    JSON.stringify({ ach: ruleStore.ach, toastList: ruleStore.toastList })
  );

  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(450);
  await b.eval(`(() => { const el = document.querySelector('#tab-life [data-input="volume"]'); el.value = '45'; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(200);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(320);

  const preExport = await b.eval(`(() => {
    const saved = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}');
    return {
      seedText: document.querySelector('[data-b="setSeed"]')?.textContent,
      dayText: document.querySelector('[data-b="day"]')?.textContent,
      hm: document.querySelector('[data-b="hm"]')?.textContent,
      vol: document.querySelector('[data-b="setVolVal"]')?.textContent,
      slider: document.querySelector('#tab-life [data-input="volume"]')?.value,
      ach: document.querySelector('[data-b="achSub"]')?.textContent,
      customRuleMarked: !!document.querySelector('#tab-life .ach-item.is-unlocked[data-ach="custom_rule"]'),
      activeTab: document.querySelector('#stage .tab.is-active')?.dataset.tab,
      worldSeed: saved.meta?.worldSeed, clockMin: saved.clockMin,
      speed: saved.settings?.speed, lang: saved.settings?.lang, savedVol: saved.settings?.volume,
      rules: (saved.rules || []).map((r) => (r.name && (r.name.en || r.name.th)) || ''),
    };
  })()`);
  console.log('PRE_EXPORT', JSON.stringify(preExport));
  check(
    'LIFE settings + achievements reflect the prepared run (TH, 45%, paused, 1/20)',
    preExport.vol === '45%' && preExport.slider === '45' && preExport.savedVol === 0.45 && preExport.ach === '1/20 UNLOCKED' && preExport.customRuleMarked && preExport.speed === 0 && preExport.lang === 'th' && preExport.activeTab === 'life' && preExport.dayText === 'DAY 01' && preExport.rules.includes('QA S2 rule'),
    JSON.stringify(preExport)
  );

  await waitTrue(`document.querySelectorAll('#toast-root .toast').length === 0`, 8000);
  await b.shot('s2-1440-life-save');

  rmSync(DL_DIR, { recursive: true, force: true });
  mkdirSync(DL_DIR, { recursive: true });
  let dlMode = null;
  try {
    await b.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL_DIR, eventsEnabled: true });
    dlMode = 'Browser';
  } catch (e) {
    await b.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL_DIR });
    dlMode = 'Page';
  }
  await b.click('[data-action="export-save"]');
  const dayNum = String(Math.floor(preExport.clockMin / 1440) + 1).padStart(2, '0');
  const expectName = `sovereign-origin-save-${preExport.seedText}-day${dayNum}.json`;
  let exportedFile = null;
  {
    const t0 = Date.now();
    for (;;) {
      const names = existsSync(DL_DIR) ? readdirSync(DL_DIR) : [];
      const pending = names.filter((n) => n.endsWith('.crdownload'));
      const done = names.filter((n) => n.endsWith('.json'));
      if (!pending.length && done.length) {
        exportedFile = done[0];
        break;
      }
      if (Date.now() - t0 > 7000) break;
      await sleep(120);
    }
  }
  const exportToasts = await toasts();
  const exportPath = exportedFile ? join(DL_DIR, exportedFile) : null;
  let exportText = '';
  let exported = null;
  if (exportPath) {
    exportText = readFileSync(exportPath, 'utf8');
    try {
      exported = JSON.parse(exportText);
    } catch {
      exported = null;
    }
  }
  check('EXPORT SAVE downloads a JSON file', !!exportedFile, `mode=${dlMode} files=${JSON.stringify(existsSync(DL_DIR) ? readdirSync(DL_DIR) : [])}`);
  check('export filename is sovereign-origin-save-<seed>-dayNN.json', exportedFile === expectName, `got ${exportedFile} expected ${expectName}`);
  check('export shows the downloaded toast', exportToasts.some((t) => t.includes(TH.toastExported)), JSON.stringify(exportToasts));

  const exAch = exported && exported.achievements && exported.achievements.unlocked ? exported.achievements.unlocked : {};
  const expWorldSeed = Number(exported && exported.save && exported.save.meta ? exported.save.meta.worldSeed : NaN);
  const uiSeedInt = parseInt(String(preExport.seedText || '').slice(2), 16);
  check(
    'export envelope carries format, version, app version, timestamp and achievements',
    !!exported &&
      exported.format === 'sovereign-origin-save' &&
      exported.formatVersion === 1 &&
      exported.appVersion === APP_VERSION &&
      typeof exported.exportedAt === 'string' &&
      Math.abs(Date.now() - Date.parse(exported.exportedAt)) < 120000 &&
      Object.keys(exAch).length === 1 &&
      Number.isFinite(exAch.custom_rule),
    JSON.stringify(exported ? { format: exported.format, formatVersion: exported.formatVersion, appVersion: exported.appVersion, exportedAt: exported.exportedAt, ach: exAch } : null)
  );
  check(
    'exported save holds the paused TH run (seed, clock, 45% volume, custom rule)',
    !!exported &&
      exported.save &&
      exported.save.meta &&
      exported.save.meta.saveVersion === 1 &&
      expWorldSeed === uiSeedInt &&
      exported.save.clockMin === preExport.clockMin &&
      exported.save.settings &&
      exported.save.settings.volume === 0.45 &&
      exported.save.settings.lang === 'th' &&
      exported.save.settings.speed === 0 &&
      Array.isArray(exported.save.rules) &&
      exported.save.rules.some((r) => r.name && (r.name.en || r.name.th) === 'QA S2 rule'),
    JSON.stringify(exported ? { seed: expWorldSeed, uiSeedInt, clockMin: exported.save?.clockMin, settings: exported.save?.settings, rules: (exported.save?.rules || []).map((r) => (r.name && (r.name.en || r.name.th)) || '') } : null)
  );

  // ── D. mutate the live run: fresh save without the old run (new random seed,
  //    default settings), global achievements kept + EN + volume 70% ──────────
  // (New Game itself only opens from the end-of-run modal; wiping SAVE_KEY at the next
  //  document start gives the same fresh-run boot while ACH_KEY survives in localStorage.)
  const injWipeSave = await b.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.removeItem(${JSON.stringify(SAVE_KEY)}); } catch (e) {}`,
  });
  await b.reload();
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (fresh no save)');
  await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injWipeSave.identifier });
  await sleep(300);
  await b.click('[data-action="set-lang"][data-lang="en"]');
  await sleep(460);
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(360);
  await b.eval(`(() => { const el = document.querySelector('#tab-life [data-input="volume"]'); if (el) { el.value = '70'; el.dispatchEvent(new Event('input', { bubbles: true })); } })()`);
  await sleep(260);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(260);
  const mutated = await b.eval(`(() => {
    const saved = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}');
    const act = document.querySelector('#stage .tab.is-active');
    return {
      seedText: document.querySelector('[data-b="setSeed"]')?.textContent,
      dayText: document.querySelector('[data-b="day"]')?.textContent,
      hm: document.querySelector('[data-b="hm"]')?.textContent,
      vol: document.querySelector('[data-b="setVolVal"]')?.textContent,
      ach: document.querySelector('[data-b="achSub"]')?.textContent,
      customRuleCount: (saved.rules || []).filter((r) => r.name && (r.name.en || r.name.th) === 'QA S2 rule').length,
      lang: document.documentElement.lang, dataLang: document.documentElement.dataset.lang,
      savedLang: saved.settings?.lang, savedVol: saved.settings?.volume, savedSpeed: saved.settings?.speed,
      worldSeed: saved.meta?.worldSeed, clockMin: saved.clockMin,
      activeTab: act ? act.dataset.tab : null,
      achInStore: Object.keys(JSON.parse(localStorage.getItem(${JSON.stringify(ACH_KEY)}) || '{}').unlocked || {}),
      modalOpen: !!document.querySelector('#modal-root .modal'),
    };
  })()`);
  console.log('MUTATED', JSON.stringify(mutated));
  check('fresh run after wiping the save boots a new random day-1 run (fresh rules, achievements kept)', mutated.modalOpen === false && mutated.dayText === 'DAY 01' && mutated.seedText !== preExport.seedText && Number.isFinite(mutated.worldSeed) && mutated.worldSeed !== expWorldSeed && mutated.clockMin < 420 && mutated.customRuleCount === 0, JSON.stringify({ before: preExport.seedText, after: mutated.seedText, clockMin: mutated.clockMin, customRuleCount: mutated.customRuleCount }));
  check('mutated run is EN at 70% volume, paused, still 1/20 unlocked on LIFE', mutated.lang === 'en' && mutated.dataLang === 'en' && mutated.savedLang === 'en' && mutated.vol === '70%' && mutated.savedVol === 0.7 && mutated.savedSpeed === 0 && mutated.ach === '1/20 UNLOCKED' && mutated.achInStore.includes('custom_rule') && mutated.activeTab === 'life', JSON.stringify(mutated));

  // ── E. import the exported file → run, settings, language, achievements back ──
  // S54: language + volume are device-wide prefs now. Put this device back to TH + 45% (the
  // export's device values) before importing, so the expectations below stay literal; the
  // "device prefs win over the file" rule is covered by scripts/qa/run-settings.mjs.
  await b.click('[data-action="set-lang"][data-lang="th"]');
  await sleep(460);
  await b.eval(`(() => { const el = document.querySelector('#tab-life [data-input="volume"]'); if (el) { el.value = '45'; el.dispatchEvent(new Event('input', { bubbles: true })); } })()`);
  await sleep(300);
  const devPrefs = await b.eval(`(() => { try { const p = JSON.parse(localStorage.getItem('sovereign-origin-os.prefs.v1') || 'null'); return p ? { lang: p.lang, volume: p.volume, hasSpeed: Object.prototype.hasOwnProperty.call(p, 'speed') } : null; } catch { return null; } })()`);
  check('S54 device prefs follow the topbar/life controls (th, 0.45) and do not store the run speed', devPrefs && devPrefs.lang === 'th' && devPrefs.volume === 0.45 && devPrefs.hasSpeed === false, JSON.stringify(devPrefs));
  const importedOk = exportPath
    ? await (async () => {
        await setInputFile('input[data-input="import-save"]', exportPath);
        return waitTrue(
          `(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}'); return !!(s.meta && s.meta.worldSeed === ${Number.isFinite(expWorldSeed) ? expWorldSeed : -1} && s.settings && s.settings.lang === 'th' && s.settings.volume === 0.45 && s.clockMin === ${preExport.clockMin}); } catch { return false; } })()`,
          6000
        );
      })()
    : false;
  await sleep(380);
  const afterImport = await b.eval(`(() => {
    const saved = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}');
    const act = document.querySelector('#stage .tab.is-active');
    const actText = act ? (act.innerText || '') : '';
    return {
      seedText: document.querySelector('[data-b="setSeed"]')?.textContent,
      dayText: document.querySelector('[data-b="day"]')?.textContent,
      hm: document.querySelector('[data-b="hm"]')?.textContent,
      vol: document.querySelector('[data-b="setVolVal"]')?.textContent,
      slider: document.querySelector('#tab-life [data-input="volume"]')?.value,
      ach: document.querySelector('[data-b="achSub"]')?.textContent,
      lang: document.documentElement.lang, dataLang: document.documentElement.dataset.lang,
      savedLang: saved.settings?.lang, savedVol: saved.settings?.volume, savedSpeed: saved.settings?.speed,
      savedMotion: saved.settings?.reduceMotion,
      worldSeed: saved.meta?.worldSeed, clockMin: saved.clockMin,
      rules: (saved.rules || []).map((r) => (r.name && (r.name.en || r.name.th)) || ''),
      achStore: Object.keys(JSON.parse(localStorage.getItem(${JSON.stringify(ACH_KEY)}) || '{}').unlocked || {}),
      modalOpen: !!document.querySelector('#modal-root .modal'),
      activeTab: act ? act.dataset.tab : null,
      rawKeys: (actText.match(/\\b(?:life|about|toast|ach|top|modal)\\.[A-Za-z][A-Za-z0-9_.]*/g) || []).slice(0, 4),
      thaiChars: (actText.match(/[\\u0E00-\\u0E7F]/g) || []).length,
      hasAutosaveHint: actText.includes(${JSON.stringify(TH.autosaveHint)}),
      toastList: ${toastsExpr},
    };
  })()`);
  console.log('AFTER_IMPORT', JSON.stringify({ ...afterImport, toastList: afterImport.toastList.map(safe) }));
  check(
    'IMPORT SAVE restores the exported run (seed, clock, day, 45% volume, TH, paused)',
    importedOk &&
      afterImport.seedText === preExport.seedText &&
      afterImport.worldSeed === expWorldSeed &&
      afterImport.clockMin === preExport.clockMin &&
      afterImport.dayText === preExport.dayText &&
      afterImport.hm === preExport.hm &&
      afterImport.vol === '45%' &&
      afterImport.slider === '45' &&
      afterImport.savedVol === 0.45 &&
      afterImport.savedSpeed === 0 &&
      afterImport.lang === 'th' &&
      afterImport.dataLang === 'th' &&
      afterImport.savedLang === 'th',
    JSON.stringify({ importedOk, seed: afterImport.seedText, clockMin: afterImport.clockMin, hm: afterImport.hm, vol: afterImport.vol, lang: afterImport.savedLang, speed: afterImport.savedSpeed })
  );
  check(
    'imported run brings its custom rule and keeps global achievements (1/20)',
    afterImport.rules.includes('QA S2 rule') && afterImport.achStore.includes('custom_rule') && afterImport.ach === '1/20 UNLOCKED',
    JSON.stringify({ rules: afterImport.rules, achStore: afterImport.achStore, ach: afterImport.ach })
  );
  check(
    'import re-renders the LIFE tab in TH, closes modals and toasts success',
    afterImport.activeTab === 'life' && afterImport.modalOpen === false && afterImport.rawKeys.length === 0 && afterImport.thaiChars > 0 && afterImport.hasAutosaveHint && afterImport.toastList.some((t) => t.includes(TH.toastImported)),
    JSON.stringify({ activeTab: afterImport.activeTab, modalOpen: afterImport.modalOpen, rawKeys: afterImport.rawKeys, thaiChars: afterImport.thaiChars, hasAutosaveHint: afterImport.hasAutosaveHint, toastList: afterImport.toastList.map(safe) })
  );

  // ── F. invalid import file → error toast, nothing changes ──────────────────
  writeFileSync(INVALID_PATH, JSON.stringify({ format: 'some-other-game', formatVersion: 1, save: { meta: { saveVersion: 1 } } }), 'utf8');
  const rawBeforeBad = await b.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)})`);
  const rawAchBeforeBad = await b.eval(`localStorage.getItem(${JSON.stringify(ACH_KEY)})`);
  await setInputFile('input[data-input="import-save"]', INVALID_PATH);
  await sleep(750);
  const afterBad = await b.eval(`(() => ({
    rawSave: localStorage.getItem(${JSON.stringify(SAVE_KEY)}),
    rawAch: localStorage.getItem(${JSON.stringify(ACH_KEY)}),
    seedText: document.querySelector('[data-b="setSeed"]')?.textContent,
    vol: document.querySelector('[data-b="setVolVal"]')?.textContent,
    hm: document.querySelector('[data-b="hm"]')?.textContent,
    modalOpen: !!document.querySelector('#modal-root .modal'),
    toastList: ${toastsExpr},
  }))()`);
  check(
    'invalid import file shows the bad-save toast and leaves state + storage untouched',
    afterBad.toastList.some((t) => t.includes(TH.toastBadSave)) && afterBad.rawSave === rawBeforeBad && afterBad.rawAch === rawAchBeforeBad && afterBad.seedText === preExport.seedText && afterBad.vol === '45%' && afterBad.hm === preExport.hm && afterBad.modalOpen === false,
    JSON.stringify({ toastList: afterBad.toastList.map(safe), sameSave: afterBad.rawSave === rawBeforeBad, sameAch: afterBad.rawAch === rawAchBeforeBad, seed: afterBad.seedText, vol: afterBad.vol, hm: afterBad.hm })
  );

  // ── G. standard gamepad navigation over a fake pad ─────────────────────────
  await b.eval(`(() => {
    window.__fakePad = {
      id: 'QA Fake Standard Gamepad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(),
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    window.__padBtn = (i, on) => {
      window.__fakePad.buttons[i] = { pressed: !!on, touched: !!on, value: on ? 1 : 0 };
      window.__fakePad.timestamp = performance.now();
    };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.__fakePad] });
    window.dispatchEvent(new Event('gamepadconnected'));
    return true;
  })()`);
  await sleep(320);
  const padState = await b.eval(`(() => ({ hasOwn: Object.prototype.hasOwnProperty.call(navigator, 'getGamepads'), firstIsFake: navigator.getGamepads()[0] === window.__fakePad, toastList: ${toastsExpr} }))()`);
  check('fake pad is polled through navigator.getGamepads', padState.hasOwn && padState.firstIsFake, JSON.stringify({ hasOwn: padState.hasOwn, firstIsFake: padState.firstIsFake }));
  check('gamepadconnected shows the controller hint toast', padState.toastList.some((t) => t.includes(TH.toastGamepad)), JSON.stringify(padState.toastList.map(safe)));

  const tabStart = await activeTab();
  await padTap(PAD.RB);
  const tabRB1 = await activeTab();
  await padTap(PAD.RB);
  const tabRB2 = await activeTab();
  await padTap(PAD.LB);
  const tabLB1 = await activeTab();
  await padTap(PAD.LB);
  const tabLB2 = await activeTab();
  check('RB cycles to the next tab and wraps (life → command → energy)', tabStart === 'life' && tabRB1 === 'command' && tabRB2 === 'energy', `${tabStart} → ${tabRB1} → ${tabRB2}`);
  check('LB cycles to the previous tab and wraps (energy → command → life)', tabLB1 === 'command' && tabLB2 === 'life', `${tabRB2} → ${tabLB1} → ${tabLB2}`);

  const ringAfterTabs = await b.eval(`document.querySelectorAll('.is-gp-focus').length`);
  check('switching tabs clears any gamepad focus ring', ringAfterTabs === 0, `ring=${ringAfterTabs}`);

  await padTap(PAD.RIGHT);
  const ring1 = await b.eval(ringExpr);
  await padTap(PAD.RIGHT);
  const ring2 = await b.eval(ringExpr);
  console.log('RING', JSON.stringify({ ring1, ring2 }));
  check('first D-pad press reveals the focus ring on the first LIFE control (REST)', ring1.count === 1 && ring1.items[0].action === 'rest' && ring1.items[0].inTab === 'life', JSON.stringify(ring1));
  check('D-pad right moves the ring to MEDITATE without triggering it', ring2.count === 1 && ring2.items[0].action === 'meditate' && ring2.items[0].inTab === 'life', JSON.stringify(ring2));

  const preMed = await b.eval(`(() => {
    const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}');
    return { clockMin: s.clockMin, stress: s.operator?.stress, stamina: s.operator?.stamina, speed: s.settings?.speed, stressText: document.querySelector('[data-b="mStressVal"]')?.textContent, hm: document.querySelector('[data-b="hm"]')?.textContent };
  })()`);
  await padTap(PAD.A, 110, 450);
  const postMed = await b.eval(`(() => {
    const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}');
    return { clockMin: s.clockMin, stress: s.operator?.stress, stamina: s.operator?.stamina, speed: s.settings?.speed, stressText: document.querySelector('[data-b="mStressVal"]')?.textContent, hm: document.querySelector('[data-b="hm"]')?.textContent };
  })()`);
  console.log('MEDITATE', JSON.stringify({ preMed, postMed }));
  check(
    'A activates the focused control (MEDITATE: +20 game-min, stress −12, stamina up)',
    preMed.speed === 0 && postMed.speed === 0 && postMed.clockMin - preMed.clockMin === 20 && postMed.stress <= preMed.stress - 11.5 && postMed.stamina >= preMed.stamina,
    JSON.stringify({ clockDelta: postMed.clockMin - preMed.clockMin, stress: [preMed.stress, postMed.stress], stamina: [preMed.stamina, postMed.stamina], speed: [preMed.speed, postMed.speed] })
  );
  check(
    'MEDITATE refreshes the LIFE wellbeing meter and clock',
    preMed.stressText !== postMed.stressText && parseInt(postMed.stressText, 10) <= parseInt(preMed.stressText, 10) - 8 && preMed.hm !== postMed.hm,
    `${safe(preMed.stressText)} → ${safe(postMed.stressText)}, ${preMed.hm} → ${postMed.hm}`
  );

  await padTap(PAD.B);
  const ring3 = await b.eval(ringExpr);
  const afterB = await b.eval(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}'); return { clockMin: s.clockMin, speed: s.settings?.speed }; })()`);
  check('B clears the focus ring outside a modal without changing state', ring3.count === 0 && afterB.clockMin === postMed.clockMin && afterB.speed === 0, JSON.stringify({ ring: ring3.count, afterB }));

  // A inside the About modal: first press only reveals the ring, d-pad reaches Close, A activates it.
  await b.click('[data-action="open-about"]');
  await sleep(300);
  await padTap(PAD.A);
  const ringA1 = await b.eval(ringExpr);
  const modalAfterA1 = await b.eval(`!!document.querySelector('#modal-root .modal')`);
  const prologueAfterA1 = await b.eval(`!!document.getElementById('prologue') && !document.getElementById('prologue').classList.contains('hidden')`);
  check(
    'first A in a modal only focuses its first control (the Prologue button, not activated)',
    modalAfterA1 && ringA1.count === 1 && ringA1.items[0].inModal && ringA1.items[0].tag === 'button' && ringA1.items[0].action === 'open-prologue' && prologueAfterA1 === false,
    JSON.stringify({ modalAfterA1, ringA1, prologueAfterA1 })
  );
  // S53: the About modal now starts with the Prologue button; from there DOWN walks the links
  // (privacy → source) and reaches Close in 3 presses (the row-flow puts Close under the links).
  let closeReached = false;
  const ringTrail = [];
  for (let i = 0; i < 6 && !closeReached; i++) {
    await padTap(PAD.DOWN);
    const r = await b.eval(ringExpr);
    const item = r.items[0] || {};
    ringTrail.push(item.action || item.tag || null);
    if (r.count === 1 && item.action === 'close-modal' && item.inModal) closeReached = true;
  }
  if (!closeReached) {
    await b.click('#modal-root [data-action="close-modal"]');
    await sleep(250);
  } else {
    await padTap(PAD.A);
  }
  const modalAfterA2 = await b.eval(`!!document.querySelector('#modal-root .modal')`);
  check('D-pad down moves the ring to Close and A activates it', closeReached && !modalAfterA2, JSON.stringify({ ringTrail, modalAfterA2 }));

  // B closes an open modal.
  await b.click('[data-action="open-about"]');
  await sleep(300);
  const modalOpenBeforeB = await b.eval(`!!document.querySelector('#modal-root .modal')`);
  await padTap(PAD.B);
  const modalAfterB = await b.eval(`!!document.querySelector('#modal-root .modal')`);
  check('B closes an open modal', modalOpenBeforeB && !modalAfterB, JSON.stringify({ modalOpenBeforeB, modalAfterB }));

  // START toggles pause.
  await sleep(200);
  const speedExpr = `(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}'); return { speed: s.settings?.speed, active: document.querySelector('.speed-btn[data-speed].is-active')?.dataset.speed || null }; })()`;
  const preStart = await b.eval(speedExpr);
  await padTap(PAD.START, 110, 280);
  const afterStart1 = await b.eval(speedExpr);
  await padTap(PAD.START, 110, 280);
  const afterStart2 = await b.eval(speedExpr);
  check(
    'START toggles pause (0 → 1 → 0) and updates the speed buttons + save',
    preStart.speed === 0 && preStart.active === '0' && afterStart1.speed === 1 && afterStart1.active === '1' && afterStart2.speed === 0 && afterStart2.active === '0',
    JSON.stringify({ preStart, afterStart1, afterStart2 })
  );

  // Remove the fake pad → native Gamepad API is back.
  const restored = await b.eval(`(() => {
    delete navigator.getGamepads;
    const own = Object.prototype.hasOwnProperty.call(navigator, 'getGamepads');
    const fn = typeof navigator.getGamepads === 'function';
    delete window.__fakePad;
    delete window.__padBtn;
    let connected = -1;
    try { connected = (navigator.getGamepads() || []).filter((p) => p && p.connected).length; } catch (e) { connected = 'err'; }
    return { own, fn, connected };
  })()`);
  check('fake pad removed → native navigator.getGamepads restored', restored.own === false && restored.fn === true && restored.connected === 0, JSON.stringify(restored));
  await sleep(280);

  // ── H. offline reload via the service worker + save integrity ──────────────
  cspSeen.push(...(await b.eval(`window.__cspViolations || []`)));

  const offlineSnap = await b.eval(`(() => {
    const saved = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}');
    return {
      seedText: document.querySelector('[data-b="setSeed"]')?.textContent,
      dayText: document.querySelector('[data-b="day"]')?.textContent,
      hm: document.querySelector('[data-b="hm"]')?.textContent,
      vol: document.querySelector('[data-b="setVolVal"]')?.textContent,
      ach: document.querySelector('[data-b="achSub"]')?.textContent,
      worldSeed: saved.meta?.worldSeed, clockMin: saved.clockMin,
      lang: saved.settings?.lang, savedVol: saved.settings?.volume, speed: saved.settings?.speed,
      rules: (saved.rules || []).length,
      achStore: Object.keys(JSON.parse(localStorage.getItem(${JSON.stringify(ACH_KEY)}) || '{}').unlocked || {}).sort(),
    };
  })()`);
  console.log('OFFLINE_SNAP', JSON.stringify(offlineSnap));

  // Chrome's Network.emulateNetworkConditions on the page does not reach the service worker's
  // own fetches. S53: emulating it on the SW target did not either (the probe reached the dev
  // server and got 404), so block the probe URL inside the SW session: the SW fetch handler then
  // sees a failed network request and must answer its offline 503 (sw.js is unchanged).
  try {
    const { targetInfos = [] } = await b.send('Target.getTargets');
    const swTarget = targetInfos.find((t) => t.type === 'service_worker' && /\/sw\.js(\?|$)/.test(t.url));
    if (swTarget) {
      const att = await b.send('Target.attachToTarget', { targetId: swTarget.targetId, flatten: true });
      swSession = att.sessionId;
    }
  } catch (e) {
    console.log('SW_ATTACH_ERR', String((e && e.message) || e));
  }
  if (!swSession && swAuto) swSession = swAuto;
  if (swSession) {
    try {
      await b.send('Network.enable', {}, swSession);
      await b.send('Network.setBlockedURLs', { urls: ['*qa-offline-probe*'] }, swSession);
    } catch (e) {
      console.log('SW_BLOCK_ERR', String((e && e.message) || e));
    }
  }
  console.log('SW_SESSION', swSession ? 'attached' : 'none');

  await b.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  if (swSession) {
    await b.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }, swSession);
  }
  await sleep(280);
  const onlineFlag = await b.eval(`navigator.onLine`);
  await b.reload();
  const bootOffline = await waitTrue(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000);
  await sleep(300);
  const offProbe = await b.eval(`(async () => {
    let probe = null; let manifest = null; let icon = null;
    try { const r = await fetch('./qa-offline-probe.json'); probe = r.status; } catch (e) { probe = 'err:' + (e && e.message ? e.message : String(e)); }
    try { const r = await fetch('./manifest.webmanifest'); manifest = r.status; } catch (e) { manifest = 'err:' + (e && e.message ? e.message : String(e)); }
    try { const r = await fetch('./assets/icon.svg'); icon = r.status; } catch (e) { icon = 'err:' + (e && e.message ? e.message : String(e)); }
    const names = ('caches' in window) ? await caches.keys() : [];
    return { probe, manifest, icon, controller: !!(navigator.serviceWorker && navigator.serviceWorker.controller), cacheNames: names, onLine: navigator.onLine, lang: document.documentElement.lang };
  })()`);
  console.log('OFFLINE_PROBE', JSON.stringify(offProbe));

  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(420);
  const offlineAfter = await b.eval(`(() => {
    const saved = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}');
    return {
      bootHidden: document.getElementById('boot')?.classList.contains('hidden') === true,
      seedText: document.querySelector('[data-b="setSeed"]')?.textContent,
      dayText: document.querySelector('[data-b="day"]')?.textContent,
      hm: document.querySelector('[data-b="hm"]')?.textContent,
      vol: document.querySelector('[data-b="setVolVal"]')?.textContent,
      ach: document.querySelector('[data-b="achSub"]')?.textContent,
      lang: saved.settings?.lang, dataLang: document.documentElement.lang,
      worldSeed: saved.meta?.worldSeed, clockMin: saved.clockMin, savedVol: saved.settings?.volume, speed: saved.settings?.speed,
      rules: (saved.rules || []).length,
      modalOpen: !!document.querySelector('#modal-root .modal'),
    };
  })()`);
  await b.click('[data-action="set-tab"][data-tab="energy"]');
  await sleep(380);
  const offlineEnergy = await b.eval(`(() => { const act = document.querySelector('#stage .tab.is-active'); return { tab: act ? act.dataset.tab : null, hasRule: act ? (act.innerText || '').includes('QA S2 rule') : false }; })()`);
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(360);
  await b.shot('s2-1440-offline-life');

  check('going offline is visible to the page', onlineFlag === false && offProbe.onLine === false, `before=${onlineFlag} after=${offProbe.onLine}`);
  check('offline reload boots from the service worker cache', bootOffline && offlineAfter.bootHidden && offProbe.controller === true && offProbe.cacheNames.includes(CACHE_NAME), JSON.stringify({ bootOffline, controller: offProbe.controller, caches: offProbe.cacheNames }));
  check('offline: uncached requests fail through the SW (503) while cached assets still answer 200', offProbe.probe === 503 && offProbe.manifest === 200 && offProbe.icon === 200, JSON.stringify({ probe: offProbe.probe, manifest: offProbe.manifest, icon: offProbe.icon }));
  check(
    'offline reload restores the same run from localStorage (seed, clock, settings, achievements)',
    offlineAfter.seedText === offlineSnap.seedText &&
      offlineAfter.dayText === offlineSnap.dayText &&
      offlineAfter.hm === offlineSnap.hm &&
      offlineAfter.vol === offlineSnap.vol &&
      offlineAfter.ach === offlineSnap.ach &&
      offlineAfter.worldSeed === offlineSnap.worldSeed &&
      offlineAfter.clockMin === offlineSnap.clockMin &&
      offlineAfter.lang === offlineSnap.lang &&
      offlineAfter.savedVol === offlineSnap.savedVol &&
      offlineAfter.speed === offlineSnap.speed &&
      offlineAfter.rules === offlineSnap.rules &&
      offlineAfter.modalOpen === false &&
      offlineAfter.dataLang === 'th',
    JSON.stringify({ offlineAfter, offlineSnap })
  );
  check('offline: the UI still switches tabs and lists the custom rule', offlineEnergy.tab === 'energy' && offlineEnergy.hasRule === true, JSON.stringify(offlineEnergy));

  // Back online.
  await b.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  if (swSession) {
    try {
      await b.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, swSession);
      await b.send('Network.setBlockedURLs', { urls: [] }, swSession);
    } catch { /* ignore */ }
  }
  await sleep(420);
  const backOnline = await b.eval(`(async () => { let m = null; try { const r = await fetch('./manifest.webmanifest'); m = r.status; } catch (e) { m = 'err'; } return { onLine: navigator.onLine, manifest: m }; })()`);
  check('network comes back online cleanly', backOnline.onLine === true && backOnline.manifest === 200, JSON.stringify(backOnline));

  cspSeen.push(...(await b.eval(`window.__cspViolations || []`)));
  await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injCsp.identifier });

  check('no Content-Security-Policy violations during the whole session', cspSeen.length === 0, JSON.stringify(cspSeen.slice(0, 6)));
  // The deliberate offline probe logs one browser network error (503 for qa-offline-probe.json);
  // every other console error / exception must be empty.
  const unexpectedErrors = b.errors.filter((e) => !/qa-offline-probe\.json/.test(e));
  check('no console errors or uncaught exceptions during the whole session (besides the intentional offline 503 probe)', unexpectedErrors.length === 0, JSON.stringify(unexpectedErrors.slice(0, 6)));

  const failed = results.filter((r) => !r.ok);
  console.log(`S2 QA: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exitCode = 1;
} catch (err) {
  console.error('S2 QA crashed:', err && err.stack ? err.stack : err);
  console.error('errors so far:', JSON.stringify(b.errors.slice(0, 8)));
  process.exitCode = 1;
} finally {
  try {
    await b.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  } catch {
    /* ignore */
  }
  if (swSession) {
    try {
      await b.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, swSession);
    } catch {
      /* ignore */
    }
  }
  await b.close();
}
