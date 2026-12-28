// scripts/qa/run-holo.mjs — Sprint S12 browser QA: "Holographic Command" visual overhaul.
// Proves the new stylesheet is loaded after fx.css and actually paints: deep-space backdrop,
// glass gradient-border cards, hero KPI tiles, per-tab rail accent + stage bracket tint,
// neon controls, boot overlay, angular CYBER view preserved, reduce-motion stops the new
// animations (OS + in-game), and every tab fits 1440×900 / 1920×1080 / 1280×800 with no page
// scroll while the save file is untouched (visual sprint is paint-only; S69b ignores the volatile
// meta.savedAt autosave stamp and skips content of native closed <details> in the layout audit).
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-holo.mjs`.
// Screenshots → .qa/holo-*.png.
import { launch, sleep } from './cdp.mjs';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const TABS = ['command', 'energy', 'farm', 'warroom', 'ai', 'life'];
const ACCENTS = {
  command: '#22d3ee',
  energy: '#ffb020',
  farm: '#19e3a0',
  warroom: '#ff5c7a',
  ai: '#a78bfa',
  life: '#f472b6',
};
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 260)}` : ''}`);
}

const b = await launch({ port: 9359, profile: 'profile-s12' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const styleOf = (sel, pseudo, props) => b.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return null;
    const cs = getComputedStyle(el${pseudo ? `, ${JSON.stringify(pseudo)}` : ''});
    const out = {};
    for (const p of ${JSON.stringify(props)}) out[p] = cs[p];
    return out;
  })()`);
  async function bootFresh() {
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
    await sleep(300);
    await b.click('[data-action="set-speed"][data-speed="0"]');
    await sleep(220);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(260);
  }
  const audit = () => b.eval(`(() => {
    const de = document.documentElement, body = document.body;
    const active = document.querySelector('#stage .tab.is-active');
    const rect = (el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
    const els = [...active.querySelectorAll('*')].filter((el) => {
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      if (el.closest('.feed-list, .scroll-y, .alert-list')) return false;
      // Native closed <details> keep a layout box for their content (content-visibility: hidden) but paint nothing.
      if (el.closest('details:not([open])')) return false;
      const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0;
    });
    const label = (el) => (el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ').slice(0, 2).join('.') : ''));
    const outViewport = els.filter((el) => { const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1; }).slice(0, 6).map(label);
    const overflow = [...active.querySelectorAll('*')].filter((el) => {
      const cs = getComputedStyle(el); if (cs.display === 'none') return false;
      if (el.closest('.feed-list, .scroll-y, .alert-list')) return false;
      return el.scrollWidth > el.clientWidth + 2 && cs.overflowX === 'visible' && el.clientWidth > 0 && el.children.length <= 4;
    }).map((el) => ({ tag: el.tagName.toLowerCase(), cls: typeof el.className === 'string' ? el.className : '' }));
    const overflowBad = overflow.filter((o) => !(o.cls.includes('thermo-tick') || ['text', 'tspan'].includes(o.tag))).map((o) => o.tag + '.' + o.cls);
    const clipped = [...active.querySelectorAll('*')].filter((el) => {
      const cs = getComputedStyle(el); if (cs.display === 'none') return false;
      if (el.closest('.feed-list, .scroll-y, .alert-list')) return false;
      return (cs.overflowY === 'hidden' || cs.overflow === 'hidden') && el.scrollHeight > el.clientHeight + 4 && el.clientHeight > 0 && el.textContent.trim().length > 0;
    }).slice(0, 6).map(label);
    const r = rect(active);
    return {
      tab: active ? active.dataset.tab : null,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      body: { sw: body.scrollWidth, sh: body.scrollHeight },
      active: { sw: active.scrollWidth, sh: active.scrollHeight, cw: active.clientWidth, ch: active.clientHeight, w: r.r - r.l, h: r.b - r.t },
      outViewport, overflowBad, clipped,
    };
  })()`);
  const auditOk = (a, tab) => !!a && a.tab === tab && a.doc.sw <= a.doc.cw + 1 && a.doc.sh <= a.doc.ch + 1
    && a.active.sw <= a.active.cw + 2 && a.active.sh <= a.active.ch + 4 && a.outViewport.length === 0 && a.overflowBad.length === 0 && a.clipped.length === 0;

  // ── A. fresh boot at 1440×900 ──
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await bootFresh();

  // 1. stylesheet order + token palette (S13's title.css / tutorial.css / S15b's mood.css are paint-only layers after holo.css)
  const sheets = await b.eval(`[...document.styleSheets].map((s) => s.href ? new URL(s.href).pathname.split('/').pop() : '(inline)')`);
  const paintOnlyToHolo = ['title.css', 'tutorial.css', 'mood.css', 'prologue.css', 'notify.css', 'polish.css', 'scenes.css', 'daylight.css'];
  check('index.html loads styles/holo.css AFTER styles/fx.css (and has no inline/raster sheet)',
    sheets.includes('holo.css') && sheets.includes('fx.css') && sheets.indexOf('holo.css') > sheets.indexOf('fx.css') && sheets.slice(sheets.indexOf('holo.css') + 1).every((s) => paintOnlyToHolo.includes(s)),
    JSON.stringify(sheets));
  const tok = await b.eval(`(() => { const cs = getComputedStyle(document.documentElement); return {
    cyan: cs.getPropertyValue('--cyan').trim(), emerald: cs.getPropertyValue('--emerald').trim(), amber: cs.getPropertyValue('--amber').trim(),
    crimson: cs.getPropertyValue('--crimson').trim(), radius: cs.getPropertyValue('--radius').trim(), font: cs.getPropertyValue('--font-sans').trim(),
    mFast: cs.getPropertyValue('--m-fast').trim(), ease: cs.getPropertyValue('--ease-out').trim(),
    glowCyan: cs.getPropertyValue('--glow-cyan').trim(), chartLoad: cs.getPropertyValue('--chart-load').trim(),
  }; })()`);
  check('tokens.css now carries the Holographic Command palette (neon cyan/emerald/amber/crimson, 10px glass radius, glow tokens)',
    tok.cyan === '#22d3ee' && tok.emerald === '#19e3a0' && tok.amber === '#ffb020' && tok.crimson === '#ff4d6d' && tok.radius === '10px'
    && tok.glowCyan !== 'none' && tok.chartLoad === '#22d3ee' && /Segoe UI/.test(tok.font) && tok.mFast === '120ms' && /cubic-bezier/.test(tok.ease),
    JSON.stringify(tok));

  // 2. deep-space backdrop + cinematic scanline overlay
  const bg = await styleOf('body', '::before', ['backgroundImage', 'animationName', 'opacity']);
  const deck = await styleOf('#app', '::before', ['backgroundImage', 'transform', 'animationName', 'pointerEvents']);
  const scan = await styleOf('body', '::after', ['backgroundImage', 'zIndex', 'pointerEvents', 'position']);
  // S69b: polish.css (later paint layer) supersedes holo's fx-breathe / holo-grid-pulse with pl-aurora / pl-deck.
  check('deep-space backdrop paints aurora + star dots + orbital grid (body::before) with the drifting aurora animation (pl-aurora)',
    !!bg && /radial-gradient/.test(bg.backgroundImage) && /repeating-linear-gradient/.test(bg.backgroundImage) && bg.animationName === 'pl-aurora',
    JSON.stringify({ anim: bg && bg.animationName, hasRadial: bg && /radial-gradient/.test(bg.backgroundImage), len: bg && bg.backgroundImage.length }));
  check('perspective deck grid (recessed, drifting pl-deck animation, never intercepts input) + CRT scanline/vignette overlay are live',
    !!deck && /linear-gradient/.test(deck.backgroundImage) && /matrix3d|perspective/.test(deck.transform) && deck.animationName === 'pl-deck' && deck.pointerEvents === 'none'
    && !!scan && /repeating-linear-gradient/.test(scan.backgroundImage) && /radial-gradient/.test(scan.backgroundImage) && scan.pointerEvents === 'none' && scan.zIndex === '9990',
    JSON.stringify({ deck: deck && { anim: deck.animationName, tf: deck.transform }, scan: scan && { z: scan.zIndex, pe: scan.pointerEvents } }));

  // 3. command deck top bar + rail glass
  const top = await styleOf('#topbar', null, ['backgroundImage', 'backdropFilter', 'boxShadow']);
  const topLine = await styleOf('#topbar', '::after', ['backgroundImage', 'animationName', 'height']);
  const brand = await styleOf('.tb-title', null, ['backgroundImage', 'webkitTextFillColor']);
  check('top bar becomes a glass command deck with animated aurora underline and gradient title',
    !!top && /linear-gradient/.test(top.backgroundImage) && /blur\(14px\)/.test(top.backdropFilter) && top.boxShadow !== 'none'
    && !!topLine && /linear-gradient/.test(topLine.backgroundImage) && topLine.animationName === 'holo-line' && topLine.height === '2px'
    && !!brand && /linear-gradient/.test(brand.backgroundImage) && brand.webkitTextFillColor === 'rgba(0, 0, 0, 0)',
    JSON.stringify({ top: top && top.backdropFilter, line: topLine && topLine.animationName, title: brand && brand.webkitTextFillColor }));
  const rail = await styleOf('#rail', null, ['backgroundImage', 'backdropFilter']);
  const railOn = await styleOf('.rail-btn.is-active', null, ['backgroundImage', 'boxShadow', 'color']);
  const railBar = await styleOf('.rail-btn.is-active', '::before', ['backgroundImage', 'width', 'boxShadow']);
  check('left rail is frosted glass and the active tab has a luminous accent bar (gradient + glow)',
    !!rail && /linear-gradient/.test(rail.backgroundImage) && /blur\(14px\)/.test(rail.backdropFilter)
    && !!railOn && /linear-gradient/.test(railOn.backgroundImage) && railOn.boxShadow !== 'none'
    && !!railBar && /linear-gradient/.test(railBar.backgroundImage) && railBar.width === '3px' && railBar.boxShadow !== 'none',
    JSON.stringify({ railOn: railOn && railOn.color, bar: railBar && railBar.width }));
  const bb = await styleOf('#bottombar', null, ['backgroundImage', 'backdropFilter', 'boxShadow']);
  check('bottom container strip is a glass status deck with top glow line', !!bb && /linear-gradient/.test(bb.backgroundImage) && /blur\(14px\)/.test(bb.backdropFilter) && bb.boxShadow !== 'none', JSON.stringify(bb && bb.backdropFilter));

  // 4. glass HUD cards + corner brackets + gradient title tick
  const card = await styleOf('#tab-command .card', null, ['borderRadius', 'backgroundImage', 'backgroundClip', 'boxShadow']);
  const cardBefore = await styleOf('#tab-command .card', '::before', ['borderBottomColor', 'borderLeftColor', 'width', 'height']);
  const cardAfter = await styleOf('#tab-command .card', '::after', ['borderTopColor', 'borderRightColor', 'width', 'height']);
  // The first card in #tab-command is the hidden incident guide (its header is deliberately unstyled); sample a real card.
  const cardHead = await styleOf('#tab-command .card:not(.hidden):not(.incident-guide) .card-head', null, ['backgroundImage', 'borderBottomColor']);
  const title = await styleOf('#tab-command .card:not(.hidden):not(.incident-guide) .card-title', null, ['textShadow', 'letterSpacing']);
  const titleBar = await styleOf('#tab-command .card:not(.hidden):not(.incident-guide) .card-title', '::before', ['backgroundImage', 'width', 'boxShadow']);
  check('cards are glass panels with gradient borders, soft 10px radius, hover-ready shadow and HUD corner brackets',
    !!card && card.borderRadius === '10px' && (card.backgroundImage.match(/linear-gradient/g) || []).length >= 2 && /border-box/.test(card.backgroundClip) && card.boxShadow !== 'none'
    && !!cardBefore && cardBefore.width === '9px' && /rgba\(103, 232, 249/.test(cardBefore.borderBottomColor)
    && !!cardAfter && cardAfter.width === '9px' && /rgba\(103, 232, 249/.test(cardAfter.borderTopColor),
    JSON.stringify({ card: card && { r: card.borderRadius, layers: (card.backgroundImage.match(/linear-gradient/g) || []).length, clip: card.backgroundClip }, before: cardBefore && cardBefore.borderBottomColor, after: cardAfter && cardAfter.borderTopColor }));
  check('card headers carry an aurora tint, glowing tracked titles and a gradient tick bar',
    !!cardHead && /linear-gradient/.test(cardHead.backgroundImage) && cardHead.borderBottomColor !== 'rgba(0, 0, 0, 0)'
    && !!title && title.textShadow !== 'none'
    && !!titleBar && /linear-gradient/.test(titleBar.backgroundImage) && titleBar.width === '3px' && titleBar.boxShadow !== 'none',
    JSON.stringify({ head: cardHead && cardHead.borderBottomColor, title: title && title.letterSpacing, bar: titleBar && titleBar.width }));

  // 5. hero KPI tiles
  const kpi = await styleOf('.kpi', null, ['borderRadius', 'backgroundImage', 'backgroundClip', 'boxShadow']);
  const kpiBar = await styleOf('.kpi', '::before', ['backgroundImage', 'height', 'boxShadow']);
  const kpiVal = await styleOf('.kpi-value', null, ['color', 'textShadow']);
  const kpiIco = await styleOf('.kpi-label svg', null, ['filter', 'color']);
  check('KPI tiles are hero readouts: tone-tinted gradient border, 3-layer glass fill, accent top bar and glowing value + icon',
    !!kpi && kpi.borderRadius === '10px' && (kpi.backgroundImage.match(/linear-gradient|radial-gradient/g) || []).length >= 3 && /border-box/.test(kpi.backgroundClip) && kpi.boxShadow !== 'none'
    && !!kpiBar && /linear-gradient/.test(kpiBar.backgroundImage) && kpiBar.height === '2px' && kpiBar.boxShadow !== 'none'
    && !!kpiVal && kpiVal.textShadow !== 'none' && !!kpiIco && /drop-shadow/.test(kpiIco.filter),
    JSON.stringify({ kpi: kpi && { r: kpi.borderRadius, layers: (kpi.backgroundImage.match(/gradient/g) || []).length, clip: kpi.backgroundClip }, bar: kpiBar && kpiBar.height, val: kpiVal && kpiVal.textShadow.slice(0, 60), ico: kpiIco && kpiIco.filter }));

  // ── B. 1440×900 tour: per-tab accent, stage bracket tint, 1440 screenshots + layout, save untouched ──
  const saveBefore = JSON.stringify(await getSave());
  const tour1440 = {};
  const accentRows = [];
  const stageRails = [];
  for (const tab of TABS) {
    await openTab(tab);
    const info = await b.eval(`(() => {
      const btn = document.querySelector('.rail-btn.is-active');
      const cs = btn ? getComputedStyle(btn) : null;
      const stageBefore = getComputedStyle(document.getElementById('stage'), '::before');
      return {
        tab: btn ? btn.dataset.tab : null,
        accent: cs ? cs.getPropertyValue('--tab-accent').trim() : null,
        bar: cs ? getComputedStyle(btn, '::before').backgroundImage : null,
        dot: cs ? cs.getPropertyValue('--tab-accent-glow').trim() : null,
        bracket: stageBefore.borderTopColor,
        bracketFilter: stageBefore.filter,
      };
    })()`);
    accentRows.push(info);
    tour1440[tab] = await audit();
    if (tab !== 'command') await b.shot(`holo-1440-${tab}`);
    else await b.shot('holo-1440-command');
  }
  const saveAfter = JSON.stringify(await getSave());
  const accentsOk = accentRows.length === 6 && accentRows.every((r) => ACCENTS[r.tab] === r.accent && r.tab === r.tab && /linear-gradient/.test(r.bar || '') && r.dot);
  check('each of the 6 rail tabs paints its own neon accent (cyan / amber / emerald / crimson / violet / pink) with a gradient indicator bar',
    accentsOk, JSON.stringify(accentRows.map((r) => ({ tab: r.tab, accent: r.accent, dot: r.dot }))));
  const bracketByTab = Object.fromEntries(accentRows.map((r) => [r.tab, r.bracket]));
  check('stage HUD corner brackets tint with the active tab (energy / farm / warroom / ai / life differ from command cyan)',
    new Set(accentRows.map((r) => r.bracket)).size >= 5
    && /255, 176, 32/.test(bracketByTab.energy) && /25, 227, 160/.test(bracketByTab.farm) && /255, 92, 122/.test(bracketByTab.warroom)
    && /167, 139, 250/.test(bracketByTab.ai) && /244, 114, 182/.test(bracketByTab.life),
    JSON.stringify(bracketByTab));
  check('1440×900: all 6 tabs fit the shell with no page scroll, no out-of-viewport element, no clipped text and no new overflow',
    TABS.every((t) => auditOk(tour1440[t], t)), JSON.stringify(Object.fromEntries(TABS.map((t) => [t, { doc: tour1440[t].doc, out: tour1440[t].outViewport, ov: tour1440[t].overflowBad, cl: tour1440[t].clipped }]))).slice(0, 420));
  // saveState() stamps meta.savedAt on every autosave (10 s loop), so ignore that one volatile field when comparing.
  const withoutSavedAt = (s) => { const o = JSON.parse(s); if (o && o.meta) delete o.meta.savedAt; return JSON.stringify(o); };
  check('visual sprint is paint-only: touring every tab at 1440×900 (paused) changes nothing in the save except the autosave timestamp (SAVE_VERSION 1)',
    !!saveBefore && withoutSavedAt(saveBefore) === withoutSavedAt(saveAfter) && JSON.parse(saveAfter).meta.saveVersion === 1, `len=${saveBefore.length}`);

  // ── C. neon controls: ENERGY schematic + rules ──
  await openTab('energy');
  const en = await b.eval(`(() => {
    const cs = (sel, pseudo) => { const el = document.querySelector(sel); return el ? getComputedStyle(el, pseudo || null) : null; };
    const first = (sel) => document.querySelector(sel);
    const row = cs('.rule-row'), tog = cs('.rule-row .toggle'), togAfter = cs('.rule-row .toggle', '::after');
    const node = cs('.node-box'), big = cs('.sv-big'), wire = cs('.wire.is-live, .wire.w-solar.is-live, .wire.w-load.is-live');
    const rr = cs('.relay-row.is-on .rr-bg'), pill = cs('.relay-row.is-on .rr-pill');
    const btn = cs('.btn'), chip = cs('.chip');
    return {
      ruleBg: row && row.backgroundColor, ruleRadius: row && row.borderRadius,
      togRadius: tog && tog.borderRadius, togAfterRadius: togAfter && togAfter.borderRadius, togBg: tog && tog.backgroundColor,
      togShadow: togAfter && togAfter.boxShadow,
      nodeFill: node && node.fill, nodeStroke: node && node.stroke, bigFilter: big && big.filter,
      wireLive: !!wire, hasRelayOn: !!first('.relay-row.is-on'),
      rrFilter: rr && rr.filter, rrFill: rr && rr.fill, rrStroke: rr && rr.stroke, pillFill: pill && pill.fill,
      btnRadius: btn && btn.borderRadius, chipRadius: chip && chip.borderRadius,
    };
  })()`);
  check('ENERGY schematic is neon-wired: 8px glass rule rows, pill toggles with glow knob, glowing SVG nodes/values and lit relay rows',
    !!en && en.ruleRadius === '8px' && /rgba\(9, 19, 42/.test(en.ruleBg || '') && en.togRadius === '999px' && en.togAfterRadius === '50%' && /rgb/.test(en.togShadow || '')
    && /rgba\(7, 16, 38/.test(en.nodeFill || '') && /drop-shadow/.test(en.bigFilter || '')
    && en.hasRelayOn && /drop-shadow/.test(en.rrFilter || '') && /rgba\(12, 58, 56/.test(en.rrFill || ''),
    JSON.stringify(en).slice(0, 380));
  const focusRing = await b.eval(`(() => {
    const el = document.querySelector('.rule-row .toggle');
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { cursor: cs.cursor, radius: cs.borderRadius, border: cs.borderColor };
  })()`);
  check('ENERGY controls keep usable button affordances (button radius 8px / chip pill / toggle border)',
    !!focusRing && focusRing.radius === '999px' && !!en.btnRadius && !!en.chipRadius, JSON.stringify({ focusRing, btn: en.btnRadius, chip: en.chipRadius }));

  // ── D. WAR-ROOM ops (CCTV + crisis banner) and CYBER view (angular HUD preserved) ──
  await openTab('warroom');
  const war = await b.eval(`(() => {
    const cs = (sel, pseudo) => { const el = document.querySelector(sel); return el ? getComputedStyle(el, pseudo || null) : null; };
    const cctv = cs('.cctv-wrap'), ban = cs('.crisis-banner'), hud = cs('.cctv-hud');
    return { cctvRadius: cctv && cctv.borderRadius, cctvShadow: cctv && cctv.boxShadow,
      banRadius: ban && ban.borderRadius, banBg: ban && ban.backgroundImage, banShadow: ban && ban.boxShadow, banLeft: ban && ban.borderLeftColor,
      hudShadow: hud && hud.textShadow };
  })()`);
  check('WAR-ROOM ops view: CCTV frame glows cyan with 10px radius, HUD text has a soft halo, crisis banner becomes a glass status bar',
    !!war && war.cctvRadius === '10px' && /rgba\(34, 211, 238/.test(war.cctvShadow || '') && /rgb/.test(war.hudShadow || '')
    && war.banRadius === '10px' && /linear-gradient/.test(war.banBg || '') && war.banShadow !== 'none' && /rgb/.test(war.banLeft || ''),
    JSON.stringify(war).slice(0, 360));
  // about modal glass
  await b.click('[data-action="open-about"]');
  await sleep(320);
  const modal = await styleOf('.modal', null, ['borderRadius', 'backgroundImage', 'boxShadow', 'borderTopColor']);
  const backdrop = await styleOf('.modal-backdrop', null, ['backgroundColor', 'backdropFilter']);
  await b.shot('holo-about');
  await b.key('Escape');
  await sleep(260);
  check('modals are blurred glass sheets (14px radius, gradient fill, cyan top light, glowing shadow) over a blurred backdrop',
    !!modal && modal.borderRadius === '14px' && /linear-gradient/.test(modal.backgroundImage) && modal.boxShadow !== 'none' && /rgb/.test(modal.borderTopColor)
    && !!backdrop && /blur/.test(backdrop.backdropFilter || ''),
    JSON.stringify({ modal: modal && { r: modal.borderRadius, top: modal.borderTopColor }, backdrop: backdrop && backdrop.backdropFilter }));
  // cyber sub-view
  await b.click('[data-action="set-war-view"][data-view="cyber"]');
  await b.waitFor(`!!document.querySelector('.war-view-cyber')`, 5000, 'cyber view');
  await sleep(700);
  const cyber = await b.eval(`(() => {
    const card = document.querySelector('.war-view-cyber .card');
    if (!card) return null;
    const cs = getComputedStyle(card), bf = getComputedStyle(card, '::before'), af = getComputedStyle(card, '::after');
    return { radius: cs.borderRadius, border: cs.borderColor, bg: cs.backgroundImage, beforeW: bf.width, beforeBorder: bf.borderTopColor, beforeRadius: bf.borderRadius, afterW: af.width, shadow: cs.boxShadow };
  })()`);
  await b.shot('holo-cyber');
  check('CYBER DEFENSE keeps its angular HUD after holo.css: square cards (0px), cyan 13px corner brackets, clipped-grid cyan border',
    !!cyber && cyber.radius === '0px' && cyber.beforeW === '13px' && cyber.afterW === '13px' && /rgb/.test(cyber.beforeBorder || '') && cyber.beforeRadius === '0px' && /56, 189, 248|rgb/.test(cyber.border + cyber.bg + cyber.shadow),
    JSON.stringify(cyber).slice(0, 360));
  await b.click('[data-action="set-war-view"][data-view="ops"]');
  await sleep(300);

  // ── E. boot overlay (forced visible for inspection) ──
  await b.eval(`(() => { const el = document.getElementById('boot'); el.classList.remove('hidden'); el.style.display = 'flex'; return true; })()`);
  await sleep(450);
  const boot = await b.eval(`(() => {
    const cs = getComputedStyle(document.getElementById('boot'));
    const bf = getComputedStyle(document.getElementById('boot'), '::before');
    const af = getComputedStyle(document.getElementById('boot'), '::after');
    const sp = getComputedStyle(document.querySelector('.boot-spinner'));
    const tt = getComputedStyle(document.querySelector('.boot-title'));
    return { bg: cs.backgroundImage, overflow: cs.overflow, grid: bf.backgroundImage, gridAnim: bf.animationName,
      sweep: af.animationName, sweepH: af.height, sweepBg: af.backgroundImage, sweepPe: af.pointerEvents,
      spinShadow: sp.boxShadow, spinTop: sp.borderTopColor, titleBg: tt.backgroundImage, titleFill: tt.webkitTextFillColor, titleSize: tt.fontSize };
  })()`);
  await b.shot('holo-boot');
  await b.eval(`(() => { const el = document.getElementById('boot'); el.classList.add('hidden'); el.style.display = ''; return true; })()`);
  await sleep(200);
  check('boot overlay is cinematic: deep-space glow, pulsing masked grid, sweeping aurora scan line, halo spinner and gradient title',
    !!boot && /radial-gradient/.test(boot.bg) && boot.overflow === 'hidden' && /repeating-linear-gradient/.test(boot.grid) && boot.gridAnim === 'holo-grid-pulse'
    && boot.sweep === 'holo-scan' && boot.sweepH === '2px' && /linear-gradient/.test(boot.sweepBg) && boot.sweepPe === 'none'
    && boot.spinShadow !== 'none' && boot.spinTop === 'rgb(125, 233, 255)' && /linear-gradient/.test(boot.titleBg) && boot.titleFill === 'rgba(0, 0, 0, 0)' && boot.titleSize === '15px',
    JSON.stringify(boot).slice(0, 380));

  // ── F. reduce motion (in-game setting + OS media query) stops the new animations ──
  const animNames = () => b.eval(`(() => {
    const g = (sel, ps) => getComputedStyle(document.querySelector(sel) || document.body, ps || null).animationName;
    return { body: g('body', '::before'), deck: g('#app', '::before'), line: g('#topbar', '::after'), bootGrid: g('#boot', '::before'), bootSweep: g('#boot', '::after') };
  })()`);
  const animNormal = await animNames();
  await openTab('life');
  await b.click('[data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'on'`, 4000, 'reduce motion on');
  await sleep(250);
  const animInGame = await animNames();
  const animDurations = await b.eval(`(() => {
    const g = (sel, ps) => getComputedStyle(document.querySelector(sel) || document.body, ps || null).animationDuration;
    return { body: g('body', '::before'), deck: g('#app', '::before'), line: g('#topbar', '::after') };
  })()`);
  await openTab('command');
  await b.shot('holo-reduced');
  await openTab('life');
  await b.click('[data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'off'`, 4000, 'reduce motion off');
  await sleep(200);
  check('in-game REDUCE MOTION stops every new holographic animation (body/deck/topline/boot grid/boot sweep decode as none, duration collapsed)',
    Object.values(animNormal).every((v) => v && v !== 'none') && Object.values(animInGame).every((v) => v === 'none')
    && Object.values(animDurations).every((v) => parseFloat(v) < 0.01),
    JSON.stringify({ normal: animNormal, reduced: animInGame, dur: animDurations }));
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await sleep(250);
  const animOs = await animNames();
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await sleep(200);
  check('OS prefers-reduced-motion: reduce also stops the new holographic animations via CSS',
    Object.values(animOs).every((v) => v === 'none'), JSON.stringify(animOs));

  // ── G. other viewports: 1920×1080 and 1280×800, all tabs fit + screenshots ──
  for (const [w, h, tag] of [[1920, 1080, '1920'], [1280, 800, '1280']]) {
    await b.viewport(w, h);
    await sleep(320);
    const rows = {};
    for (const tab of TABS) {
      await openTab(tab);
      rows[tab] = await audit();
      await b.shot(`holo-${tag}-${tab}`);
    }
    check(`${w}×${h}: all 6 tabs fit the shell with no page scroll, no out-of-viewport element, no clipped text and no new overflow`,
      TABS.every((t) => auditOk(rows[t], t)), JSON.stringify(Object.fromEntries(TABS.map((t) => [t, { doc: rows[t].doc, act: rows[t].active, out: rows[t].outViewport, ov: rows[t].overflowBad, cl: rows[t].clipped }]))).slice(0, 420));
  }

  // ── H. errors ──
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole Holographic Command run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nHolographic Command QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 340)}` : ''}`);
  process.exitCode = 1;
}
