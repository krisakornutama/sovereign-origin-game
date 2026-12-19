// scripts/qa/run-dataviz.mjs — Sprint S11 browser QA: Data-viz Depth.
// Verifies charts glow + paint from real history, the mouse crosshair snaps to the real
// sample and fills dataset.hover* / tooltip, crisis + blackout markers come from real
// state.crisis / state.alerts, ENERGY power-flow particles move with the real relay watts
// (and stop on a real blackout), RUNWAY / SOC / STRESS arc gauges follow real state
// (MEDITATE lowers STRESS), reduce motion freezes particles + pulse, layout fits
// 1440×900 / 1920×1080 / 1280×800 with no page scroll. Screenshots → .qa/dataviz-*.png.
import { launch, sleep } from './cdp.mjs';
import { genDayWeather, weatherAt } from '../../src/weather.js';
import { buildInitialHistory } from '../../src/simulation.js';
import { loadSeed } from '../../src/seed.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 260)}` : ''}`);
}

const SEED = await loadSeed();
const b = await launch({ port: 9358, profile: 'profile-s11' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const txt = (sel) => b.eval(`(document.querySelector(${JSON.stringify(sel)})?.textContent || '').replace(/\\s+/g, ' ').trim()`);
  const dayStartOf = (clockMin) => clockMin - (((clockMin % 1440) + 1440) % 1440);
  const weatherSeedFor = (wanted) => {
    for (let ws = 1; ws < 4000; ws++) {
      const d = genDayWeather(ws, 1);
      if (d.blocks[1] === wanted) return ws;
    }
    return null;
  };
  const dayForWeather = (s, ws) => {
    const clock = s.clockMin;
    s.weather.weatherSeed = ws;
    s.weather.days = [];
    for (let d = 1; d <= 5; d++) s.weather.days.push(genDayWeather(ws, d));
    const w = weatherAt(s, clock);
    s.weather.current = w.weather;
    s.weather.tempC = w.tempC;
    s.weather.main = w.main;
    s.weather.lastBlockKey = `${w.day}:${w.block}`;
    return s;
  };
  async function bootFresh() {
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
    await sleep(250);
    await b.click('[data-action="set-speed"][data-speed="0"]');
    await sleep(200);
  }
  async function withSave(mutator, url = BASE) {
    const save = await getSave();
    if (!save) throw new Error('no save to mutate');
    const next = mutator(JSON.parse(JSON.stringify(save)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch {} return true; })()`);
    await b.goto(url);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(300);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(250);
  }
  const canvasStats = (sel) => b.eval(`(() => {
    const c = document.querySelector(${JSON.stringify(sel)});
    if (!c || !c.width || !c.height) return null;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0, nz = 0;
    for (let i = 0; i < d.length; i += 4 * 5) {
      sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3]) % 1000000007;
      if (d[i + 3] > 0) nz += 1;
    }
    const r = c.getBoundingClientRect();
    return { sum, nz, w: c.width, h: c.height, cssW: Math.round(r.width), cssH: Math.round(r.height), ds: Object.assign({}, c.dataset) };
  })()`);
  const flowStats = () => b.eval(`(() => {
    const c = document.querySelector('[data-b="flowCanvas"]');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const wrap = c.parentElement.getBoundingClientRect();
    const svg = document.querySelector('.schematic-svg')?.getBoundingClientRect();
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0, nz = 0;
    for (let i = 0; i < d.length; i += 4 * 5) {
      sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3]) % 1000000007;
      if (d[i + 3] > 0) nz += 1;
    }
    return {
      sum, nz, w: c.width, h: c.height, cssW: Math.round(r.width), cssH: Math.round(r.height),
      covers: Math.abs(r.width - wrap.width) <= 3 && Math.abs(r.height - wrap.height) <= 3,
      svgW: svg ? Math.round(svg.width) : 0, svgH: svg ? Math.round(svg.height) : 0,
      pointerEvents: getComputedStyle(c).pointerEvents,
      ds: Object.assign({}, c.dataset),
    };
  })()`);
  // Dispatch a real pointermove at a fraction of the canvas width; the chart must snap to the
  // nearest REAL history sample.
  const hoverCanvas = (sel, frac) => b.eval(`(() => {
    const c = document.querySelector(${JSON.stringify(sel)});
    if (!c) return null;
    const r = c.getBoundingClientRect();
    c.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, clientX: r.left + r.width * ${frac}, clientY: r.top + r.height * 0.5, pointerId: 1, pointerType: 'mouse',
    }));
    const wrap = c.parentElement;
    const tip = wrap.querySelector('.chart-tip');
    const tipRect = tip ? tip.getBoundingClientRect() : null;
    const wrapRect = wrap.getBoundingClientRect();
    return {
      cssW: Math.round(r.width), cssH: Math.round(r.height),
      ds: Object.assign({}, c.dataset),
      tipOn: !!tip && tip.classList.contains('is-on'),
      tipText: tip ? tip.textContent.replace(/\\s+/g, ' ').trim() : '',
      tipInWrap: !!tipRect && tipRect.left >= wrapRect.left - 1 && tipRect.right <= wrapRect.right + 1 && tipRect.width > 40,
    };
  })()`);
  const leaveCanvas = (sel) => b.eval(`(() => {
    const c = document.querySelector(${JSON.stringify(sel)});
    if (!c) return null;
    c.dispatchEvent(new PointerEvent('pointerleave'));
    const tip = c.parentElement.querySelector('.chart-tip');
    return { active: c.dataset.hoverActive || null, tipOn: !!tip && tip.classList.contains('is-on'), tipText: tip ? tip.textContent.trim() : '' };
  })()`);
  // Expected real sample for a pointer at x = frac * canvasWidth (padL / padR are the chart's real pads).
  const expectedHover = (history, cssW, frac, padL, padR) => {
    const pw = cssW - padL - padR;
    const t0 = history[0].t, t1 = history[history.length - 1].t;
    const localX = Math.max(padL, Math.min(padL + pw, cssW * frac));
    const targetT = t0 + ((localX - padL) / Math.max(1, pw)) * (t1 - t0);
    let idx = 0, best = Infinity;
    for (let i = 0; i < history.length; i++) {
      const d = Math.abs(history[i].t - targetT);
      if (d < best) { best = d; idx = i; }
    }
    const s = history[idx];
    const px = padL + ((s.t - t0) / Math.max(1, t1 - t0)) * pw;
    return { idx, sample: s, px };
  };
  const hoverMatches = (h, history, frac, padL, padR) => {
    if (!h || !h.ds) return { ok: false, why: 'no hover data' };
    const exp = expectedHover(history, h.cssW, frac, padL, padR);
    const s = exp.sample;
    const ok = h.ds.hoverActive === '1' && h.ds.hoverIndex === String(exp.idx) && Number(h.ds.hoverT) === s.t
      && Number(h.ds.hoverSolarW) === s.solarW && Number(h.ds.hoverLoadW) === s.loadW && Number(h.ds.hoverSoc) === s.soc
      && Math.abs(Number(h.ds.hoverX) - exp.px) <= 0.2 && h.tipOn && h.tipInWrap
      && h.tipText.includes(`${Math.round(s.solarW)} W`) && h.tipText.includes(`${Math.round(s.loadW)} W`) && h.tipText.includes(`${Number(s.soc).toFixed(1)}%`);
    return { ok, exp, why: JSON.stringify({ ds: h.ds, exp: { idx: exp.idx, t: s.t, solarW: s.solarW, loadW: s.loadW, soc: s.soc, px: exp.px }, tip: h.tipText, tipOn: h.tipOn, tipInWrap: h.tipInWrap }) };
  };

  // ── A. default boot at 1440×900: glowing COMMAND chart, pulse ring, RUNWAY/SOC arcs ──
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await bootFresh();
  await sleep(950);
  const save0 = await getSave();
  const cmd0 = await b.eval(`(() => {
    function info(sel) {
      const el = document.querySelector(sel);
      const svg = el && el.querySelector('svg.arc-gauge');
      if (!svg) return null;
      const tile = svg.closest('.kpi');
      const tr = tile ? tile.getBoundingClientRect() : null;
      const sr = svg.getBoundingClientRect();
      return {
        ds: Object.assign({}, svg.dataset),
        dash: svg.querySelector('.arc-val')?.getAttribute('stroke-dasharray') || null,
        markOpacity: svg.querySelector('.arc-mark')?.getAttribute('opacity') || null,
        inside: !!tr && sr.left >= tr.left - 1 && sr.right <= tr.right + 1 && sr.top >= tr.top - 1 && sr.bottom <= tr.bottom + 1 && sr.width > 10 && sr.height > 10,
        pos: getComputedStyle(el).position,
        valueText: tile ? (tile.querySelector('.kpi-value')?.textContent || '').trim() : '',
        toneClass: tile ? tile.className : '',
      };
    }
    const wrap = document.querySelector('#tab-command .chart-wrap');
    const pulse = wrap ? wrap.querySelector('.chart-pulse') : null;
    const wr = wrap ? wrap.getBoundingClientRect() : null;
    const pr = pulse ? pulse.getBoundingClientRect() : null;
    return {
      runway: info('[data-b="kpiRunwayArc"]'),
      batt: info('[data-b="kpiBattArc"]'),
      pulse: pulse ? {
        left: parseFloat(pulse.style.left), top: parseFloat(pulse.style.top),
        headX: pulse.dataset.headX, headY: pulse.dataset.headY,
        anim: getComputedStyle(pulse).animationName,
        cx: pr.left - wr.left + pr.width / 2, cy: pr.top - wr.top + pr.height / 2,
      } : null,
      wrapW: wr ? wr.width : 0, wrapH: wr ? wr.height : 0,
    };
  })()`);
  const cmdChart0 = await canvasStats('#tab-command [data-b="socChart"]');
  await b.shot('dataviz-command');
  const soc0 = save0.energy.battery.soc;
  const runwayVal0 = parseFloat(cmd0.runway?.valueText || 'NaN');
  const runwayPct0 = (Math.max(0, Math.min(90, runwayVal0)) / 90) * 100;
  check('COMMAND 24H chart paints glowing series from real history (pixels non-empty, theme-sized backing store)',
    !!cmdChart0 && cmdChart0.nz > 500 && cmdChart0.w > 300 && cmdChart0.cssW > 250 && cmdChart0.ds.hoverActive === undefined, JSON.stringify(cmdChart0 && { nz: cmdChart0.nz, w: cmdChart0.w, h: cmdChart0.h, ds: cmdChart0.ds }).slice(0, 300));
  check('RUNWAY arc gauge is bound to real state (0–90d max, 7d mark, inside the KPI tile, matches the KPI number)',
    !!cmd0.runway && cmd0.runway.pos === 'absolute' && cmd0.runway.ds.arcMax === '90' && cmd0.runway.ds.arcMark === '7'
    && cmd0.runway.inside && Number.isFinite(runwayVal0)
    && Math.abs(parseFloat(cmd0.runway.ds.arcValue) - runwayVal0) < 0.06
    && Math.abs(parseFloat(cmd0.runway.ds.arcPct) - runwayPct0) < 0.15
    && Math.abs(parseFloat(cmd0.runway.dash) - parseFloat(cmd0.runway.ds.arcPct)) < 0.06 && /\s100$/.test(cmd0.runway.dash || '')
    && cmd0.runway.toneClass.includes(`is-${cmd0.runway.ds.arcTone}`) && cmd0.runway.markOpacity === '1',
    JSON.stringify({ runway: cmd0.runway, kpi: runwayVal0 }).slice(0, 340));
  check('SOC arc gauge is bound to real battery SOC (0–100% max, 10% mark, inside the KPI tile, matches the battery KPI)',
    !!cmd0.batt && cmd0.batt.pos === 'absolute' && cmd0.batt.ds.arcMax === '100' && cmd0.batt.ds.arcMark === '10'
    && cmd0.batt.inside && Math.abs(parseFloat(cmd0.batt.ds.arcValue) - soc0) < 0.06
    && Math.abs(parseFloat(cmd0.batt.ds.arcPct) - Math.max(0, Math.min(100, soc0))) < 0.06
    && cmd0.batt.valueText === String(Math.round(soc0))
    && Math.abs(parseFloat(cmd0.batt.dash) - parseFloat(cmd0.batt.ds.arcPct)) < 0.06 && /\s100$/.test(cmd0.batt.dash || '') && cmd0.batt.markOpacity === '1',
    JSON.stringify({ batt: cmd0.batt, soc0 }).slice(0, 340));
  check('chart head pulse ring (.chart-pulse) sits at the real latest SOC sample (normalised position matches history)',
    (() => {
      if (!cmd0.pulse) return false;
      const w = cmd0.wrapW, h = cmd0.wrapH;
      const expX = ((w - 40) / w) * 100;
      const expY = ((12 + (h - 34) * (1 - soc0 / 100)) / h) * 100;
      return cmd0.pulse.anim === 'chart-pulse'
        && Math.abs(cmd0.pulse.left - expX) < 0.8 && Math.abs(cmd0.pulse.top - expY) < 1.2
        && Math.abs(cmd0.pulse.cx - (expX / 100) * w) < 4 && Math.abs(cmd0.pulse.cy - (expY / 100) * h) < 4
        && Number(cmd0.pulse.headX) > 0.5 && Number(cmd0.pulse.headY) > 0 && Number(cmd0.pulse.headY) < 1;
    })(), JSON.stringify({ pulse: cmd0.pulse, w: cmd0.wrapW, h: cmd0.wrapH, soc0 }));

  // hover on COMMAND chart → real sample + tooltip
  const cmdHover = await hoverCanvas('#tab-command [data-b="socChart"]', 0.8);
  const cmdHoverRes = hoverMatches(cmdHover, save0.energy.history, 0.8, 38, 40);
  const cmdHoverPx = await canvasStats('#tab-command [data-b="socChart"]');
  const cmdLeave = await leaveCanvas('#tab-command [data-b="socChart"]');
  const cmdLeavePx = await canvasStats('#tab-command [data-b="socChart"]');
  check('COMMAND chart crosshair snaps to the REAL history sample under the mouse (dataset.hover* + tooltip, pixels change, clears on leave)',
    cmdHoverRes.ok && !!cmdHoverPx && cmdHoverPx.sum !== cmdChart0.sum && !!cmdLeavePx && cmdLeavePx.sum === cmdChart0.sum
    && cmdLeave.active === null && cmdLeave.tipOn === false && cmdLeave.tipText === '',
    `${cmdHoverRes.why} | leave=${JSON.stringify(cmdLeave)}`.slice(0, 360));

  // ── B. crisis + blackout markers come from real state.crisis / state.alerts ──
  await withSave((s) => {
    const h = s.energy.history;
    const t1 = h[h.length - 1].t;
    const tc = t1 - 240, tb = t1 - 120;
    s.crisis.log = [{ id: 'qa-crisis-marker', event: 'storm_outage', choice: 'manual', startedClock: tc, resolvedClock: tc + 15, timeout: false, container: null, plotId: null }];
    s.crisis.active = null;
    s.alerts = [
      { id: `INVERTER_BLACKOUT@${tb}#qa`, created_at: tb, severity: 'critical', event_key: 'INVERTER_BLACKOUT', titleKey: 'alert.blackout', titleParams: {}, channel: 'PUSH', sent: true, suppressed: null, source: 'sim' },
      ...(s.alerts || []),
    ];
    s.settings.speed = 0;
    return s;
  });
  await sleep(900);
  const cmdMark = await canvasStats('#tab-command [data-b="socChart"]');
  const cmdMarkKinds = (cmdMark.ds.markerKinds || '').split(',').filter(Boolean);
  check('COMMAND chart draws BOTH marker kinds from real state: crisis (crisis.log) + blackout (INVERTER_BLACKOUT alert) and the image changes',
    cmdMark.ds.markers === '2' && cmdMark.ds.markerCrisis === '1' && cmdMark.ds.markerBlackout === '1'
    && cmdMarkKinds.includes('crisis') && cmdMarkKinds.includes('blackout') && cmdMark.nz > 500 && cmdMark.sum !== cmdChart0.sum,
    JSON.stringify({ markers: cmdMark.ds.markers, kinds: cmdMark.ds.markerKinds, crisis: cmdMark.ds.markerCrisis, blackout: cmdMark.ds.markerBlackout, sum: cmdMark.sum, base: cmdChart0.sum }));
  await openTab('energy');
  await sleep(850);
  const enMark = await canvasStats('#tab-energy [data-b="powerChart"]');
  await b.shot('dataviz-markers');
  check('ENERGY power chart draws the same real crisis + blackout markers (2 kinds, pixels non-empty)',
    enMark && enMark.nz > 500 && enMark.ds.markers === '2' && enMark.ds.markerCrisis === '1' && enMark.ds.markerBlackout === '1'
    && /crisis/.test(enMark.ds.markerKinds || '') && /blackout/.test(enMark.ds.markerKinds || ''),
    JSON.stringify(enMark && { ds: enMark.ds, nz: enMark.nz }).slice(0, 300));

  // ── C. noon sunny state → real power flow on ENERGY, hover, then relay toggle ──
  const wsSunny = weatherSeedFor('SUNNY');
  await withSave((s) => {
    s.clockMin = dayStartOf(s.clockMin) + 12 * 60;
    dayForWeather(s, wsSunny);
    s.settings.speed = 0;
    s.status = 'playing';
    s.crisis.log = [];
    s.crisis.active = null;
    s.alerts = [];
    s.energy.battery.soc = 70;
    s.energy.battery.soh = 100;
    s.energy.battery.tempC = 28.5;
    s.energy.inverter.blackout = false;
    s.energy.inverter.online = true;
    s.energy.inverter.manualOverride = false;
    for (const k of Object.keys(s.energy.relays || {})) {
      const r = s.energy.relays[k];
      if (r) r.on = (k === 'FREEZER' || k === 'CAMERAS' || k === 'LIGHTS');
    }
    s.energy.relayGuard = { lastToggleClock: {}, lockedUntil: {}, attempts: {} };
    buildInitialHistory(s, SEED);
    return s;
  });
  await openTab('energy');
  await b.waitFor(`!!document.querySelector('[data-b="flowCanvas"]')?.dataset.flowMode`, 5000, 'flow first frame');
  // let the real simulation tick a few minutes at 12:00 so every value comes from stepMinute()
  await b.click('[data-action="set-speed"][data-speed="4"]');
  await sleep(600);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(800);
  const saveN = await getSave();
  const flowA = await flowStats();
  await sleep(380);
  const flowB = await flowStats();
  const flowIdsA = (flowA.ds.flowEdges || '').split(',').filter(Boolean);
  check('ENERGY flow canvas is overlaid on the existing SVG schematic (covers wrap, pointer-events none, 1280×236 viewBox mapped)',
    flowA.covers && flowA.pointerEvents === 'none' && flowA.cssW > 100 && flowA.cssH > 60 && flowA.svgW > 100 && flowA.svgH > 40,
    JSON.stringify({ covers: flowA.covers, pe: flowA.pointerEvents, flow: [flowA.cssW, flowA.cssH], svg: [flowA.svgW, flowA.svgH] }));
  check('power-flow particles reflect the real noon state: solar → MPPT → battery (charge) → inverter → bus → live relays, moving over time',
    saveN.clockMin > 720 && saveN.energy.solarW > 100 && saveN.energy.netW > 5
    && flowA.ds.flowMode === 'charge' && flowA.ds.flowReduced === '0'
    && ['solar-mppt', 'mppt-batt', 'batt-inv', 'inv-bus', 'bus', 'relay-CAMERAS', 'relay-LIGHTS'].every((id) => flowIdsA.includes(id))
    && !flowIdsA.includes('relay-WATER_PUMP') && /batt-inv:\d+:-1/.test(flowA.ds.flowWatts || '')
    && Number(flowA.ds.flowParticles) > 0 && flowA.nz > 20 && flowA.sum !== flowB.sum,
    JSON.stringify({ clock: saveN.clockMin, solarW: Math.round(saveN.energy.solarW), netW: Math.round(saveN.energy.netW), mode: flowA.ds.flowMode, edges: flowA.ds.flowEdges, parts: flowA.ds.flowParticles, nz: flowA.nz, a: flowA.sum, b: flowB.sum }).slice(0, 380));
  // hover on the ENERGY power chart
  const enHover = await hoverCanvas('#tab-energy [data-b="powerChart"]', 0.55);
  const enHoverRes = hoverMatches(enHover, saveN.energy.history, 0.55, 42, 36);
  const enHoverPx = await canvasStats('#tab-energy [data-b="powerChart"]');
  await b.shot('dataviz-energy-hover');
  const enLeave = await leaveCanvas('#tab-energy [data-b="powerChart"]');
  const enCleanPx = await canvasStats('#tab-energy [data-b="powerChart"]');
  check('ENERGY power chart crosshair snaps to the REAL sample (solar/load/SOC in dataset.hover* + tooltip), draws in its own pixels, clears on leave',
    enHoverRes.ok && !!enHoverPx && !!enCleanPx && enHoverPx.sum !== enCleanPx.sum
    && enLeave.active === null && enLeave.tipOn === false && enLeave.tipText === '',
    `${enHoverRes.why} | leave=${JSON.stringify(enLeave)} | px=${enHoverPx?.sum}/${enCleanPx?.sum}`.slice(0, 380));
  await b.shot('dataviz-energy');
  // toggle the real WATER_PUMP relay (300 W) and let the simulation recompute
  const partsBefore = Number(flowA.ds.flowParticles);
  await b.click('[data-b="ov-WATER_PUMP"]');
  await sleep(180);
  await b.click('[data-action="set-speed"][data-speed="4"]');
  await sleep(700);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(500);
  const saveR = await getSave();
  const flowR = await flowStats();
  const rp = saveR.energy.relays.WATER_PUMP;
  const flowIdsR = (flowR.ds.flowEdges || '').split(',').filter(Boolean);
  check('toggling the real WATER_PUMP relay changes the flow: new relay-WATER_PUMP edge, real drawW in dataset, more particles',
    rp.on === true && rp.effectiveOn === true && rp.drawW > 0
    && flowIdsR.includes('relay-WATER_PUMP') && (flowR.ds.flowWatts || '').includes(`relay-WATER_PUMP:${Math.round(rp.drawW)}:1`)
    && Number(flowR.ds.flowParticles) > partsBefore && flowR.sum !== flowA.sum && flowR.nz > 20,
    JSON.stringify({ relay: { on: rp.on, eff: rp.effectiveOn, drawW: rp.drawW }, before: { parts: partsBefore, edges: flowA.ds.flowEdges }, after: { parts: flowR.ds.flowParticles, edges: flowR.ds.flowEdges, watts: flowR.ds.flowWatts } }).slice(0, 380));

  // ── D. real inverter blackout → zero particles ──
  await withSave((s) => {
    s.clockMin = dayStartOf(s.clockMin) + 12 * 60;
    s.settings.speed = 0;
    s.energy.inverter.blackout = true;
    s.energy.inverter.online = false;
    s.energy.inverter.loadW = 0;
    s.energy.inverter.diversionW = 0;
    s.energy.solarW = 0;
    s.energy.mpptW = 0;
    s.energy.netW = 0;
    s.energy.battery.soc = 7.5;
    for (const k of Object.keys(s.energy.relays || {})) {
      const r = s.energy.relays[k];
      if (r) { r.effectiveOn = false; r.drawW = 0; }
    }
    return s;
  });
  await openTab('energy');
  await b.waitFor(`!!document.querySelector('[data-b="flowCanvas"]')?.dataset.flowMode`, 5000, 'flow blackout frame');
  await sleep(450);
  const flowOff = await flowStats();
  await b.shot('dataviz-energy-blackout');
  check('real inverter blackout stops every particle (flowMode=blackout, 0 particles, overlay canvas fully transparent, empty edge list)',
    flowOff.ds.flowMode === 'blackout' && flowOff.ds.flowParticles === '0' && flowOff.ds.flowEdges === '' && flowOff.ds.flowLoops === '0' && flowOff.nz === 0,
    JSON.stringify({ mode: flowOff.ds.flowMode, parts: flowOff.ds.flowParticles, edges: flowOff.ds.flowEdges, nz: flowOff.nz, sum: flowOff.sum }).slice(0, 300));

  // ── E. STRESS arc on LIFE is bound to real stress; MEDITATE lowers it ──
  await bootFresh();
  await openTab('life');
  await sleep(900);
  const life0 = await b.eval(`(() => {
    const wrap = document.querySelector('[data-b="stressArc"]');
    const svg = wrap ? wrap.querySelector('svg.arc-gauge') : null;
    if (!svg) return null;
    const card = wrap.closest('.life-card');
    const tools = wrap.closest('.card-tools');
    const cr = card.getBoundingClientRect(), tr = tools.getBoundingClientRect(), sr = wrap.getBoundingClientRect();
    return {
      ds: Object.assign({}, svg.dataset),
      valText: (wrap.querySelector('.life-arc-val')?.textContent || '').trim(),
      topStress: (document.querySelector('[data-b="stress"]')?.textContent || '').trim(),
      inCard: sr.width > 10 && sr.left >= cr.left - 1 && sr.right <= cr.right + 1 && sr.top >= cr.top - 1 && sr.bottom <= cr.bottom + 1,
      inTools: !!tools && sr.left >= tr.left - 1 && sr.right <= tr.right + 1 && sr.top >= tr.top - 1 && sr.bottom <= tr.bottom + 1,
      dash: svg.querySelector('.arc-val')?.getAttribute('stroke-dasharray') || null,
      markOpacity: svg.querySelector('.arc-mark')?.getAttribute('opacity') || null,
    };
  })()`);
  const saveE0 = await getSave();
  const stress0 = saveE0.operator.stress;
  await b.click('[data-action="meditate"]');
  await b.waitFor(`(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null')?.operator?.stress < ${stress0}; } catch { return false; } })()`, 6000, 'meditate save');
  await sleep(750);
  const saveE1 = await getSave();
  const stress1 = saveE1.operator.stress;
  const life1 = await b.eval(`(() => {
    const wrap = document.querySelector('[data-b="stressArc"]');
    const svg = wrap ? wrap.querySelector('svg.arc-gauge') : null;
    return svg ? {
      ds: Object.assign({}, svg.dataset),
      valText: (wrap.querySelector('.life-arc-val')?.textContent || '').trim(),
      topStress: (document.querySelector('[data-b="stress"]')?.textContent || '').trim(),
      dash: svg.querySelector('.arc-val')?.getAttribute('stroke-dasharray') || null,
    } : null;
  })()`);
  await b.shot('dataviz-life');
  check('LIFE STRESS arc (.life-arc inside the wellbeing card-tools) is bound to real operator stress (0–100, mark 70)',
    !!life0 && life0.inCard && life0.inTools && life0.ds.arcMax === '100' && life0.ds.arcMark === '70'
    && Math.abs(parseFloat(life0.ds.arcValue) - stress0) < 0.06 && Math.abs(parseFloat(life0.ds.arcPct) - stress0) < 0.06
    && life0.valText === String(Math.round(stress0)) && parseFloat(life0.topStress) === Math.round(stress0) && life0.markOpacity === '1',
    JSON.stringify({ life0, stress0 }).slice(0, 340));
  check('MEDITATE lowers the real stress and the STRESS arc follows it (value, pct, dash, label + top bar all agree)',
    stress1 < stress0 && !!life1 && Math.abs(parseFloat(life1.ds.arcValue) - stress1) < 0.06
    && Math.abs(parseFloat(life1.ds.arcPct) - stress1) < 0.06 && parseFloat(life1.ds.arcPct) < parseFloat(life0.ds.arcPct)
    && life1.valText === String(Math.round(stress1)) && parseFloat(life1.topStress) === Math.round(stress1)
    && Math.abs(parseFloat(life1.dash) - parseFloat(life1.ds.arcPct)) < 0.06 && /\s100$/.test(life1.dash || ''),
    JSON.stringify({ stress0, stress1, arc0: life0 && life0.ds, arc1: life1 && life1.ds, val1: life1 && life1.valText }).slice(0, 360));

  // ── F. reduce motion: particles static, pulse ring animation stopped, chart frozen ──
  await b.click('[data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'on'`, 4000, 'reduce motion on');
  await sleep(200);
  await openTab('energy');
  await b.waitFor(`!!document.querySelector('[data-b="flowCanvas"]')?.dataset.flowMode`, 5000, 'flow reduced frame');
  await sleep(500);
  const rmFlowA = await flowStats();
  await sleep(650);
  const rmFlowB = await flowStats();
  const rmChartA = await canvasStats('#tab-energy [data-b="powerChart"]');
  await sleep(450);
  const rmChartB = await canvasStats('#tab-energy [data-b="powerChart"]');
  const rmCss = await b.eval(`(() => {
    const pulse = document.querySelector('#tab-energy .chart-wrap .chart-pulse');
    const cs = pulse ? getComputedStyle(pulse) : null;
    return { anim: cs ? cs.animationName : null, dur: cs ? cs.animationDuration : null, hasPulse: !!pulse };
  })()`);
  await b.shot('dataviz-reduced');
  check('reduce motion ON: flow particles stay as static dots (identical pixel checksum across 650 ms, still visible, flowReduced=1)',
    rmFlowA.ds.flowReduced === '1' && rmFlowB.ds.flowReduced === '1' && Number(rmFlowA.ds.flowParticles) > 0
    && rmFlowA.sum === rmFlowB.sum && rmFlowA.nz > 20 && rmFlowA.nz === rmFlowB.nz,
    JSON.stringify({ reduced: rmFlowA.ds.flowReduced, parts: rmFlowA.ds.flowParticles, a: rmFlowA.sum, b: rmFlowB.sum, nz: rmFlowA.nz }).slice(0, 300));
  check('reduce motion ON: chart is static (pixels unchanged) and the pulse ring animation is disabled by CSS',
    rmChartA.sum === rmChartB.sum && rmChartA.nz > 500 && rmCss.hasPulse && rmCss.anim === 'none',
    JSON.stringify({ a: rmChartA.sum, b: rmChartB.sum, css: rmCss }));
  // toggle reduce motion back off for layout checks
  await openTab('life');
  await b.click('[data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'off'`, 4000, 'reduce motion off');
  await sleep(200);

  // ── G. layout: 1440×900, 1920×1080, 1280×800 (no page scroll, arcs inside tiles, flow covers wrap) ──
  const layout = () => b.eval(`(() => {
    const de = document.documentElement;
    const active = document.querySelector('#stage .tab.is-active');
    const rectOf = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
    const inside = (a, b) => !!a && !!b && a.l >= b.l - 1 && a.r <= b.r + 1 && a.t >= b.t - 1 && a.b <= b.b + 1;
    const overlap = (a, b) => !!a && !!b && Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2;
    const out = { tab: active ? active.dataset.tab : null, doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight } };
    if (out.tab === 'command') {
      const tileR = rectOf(document.querySelector('[data-b="kpiRunway"]')), tileB = rectOf(document.querySelector('[data-b="kpiBatt"]'));
      const arcR = rectOf(document.querySelector('[data-b="kpiRunwayArc"] svg')), arcB = rectOf(document.querySelector('[data-b="kpiBattArc"] svg'));
      const valR = rectOf(document.querySelector('[data-b="kpiRunwayVal"]')), valB = rectOf(document.querySelector('[data-b="kpiBattVal"]'));
      const subContent = (el) => {
        const r = rectOf(el);
        if (!r) return null;
        const cs = getComputedStyle(el);
        return { ...r, contentRight: Math.round(r.r - parseFloat(cs.paddingRight || '0')) };
      };
      const subR = subContent(document.querySelector('[data-b="kpiRunwaySub"]')), subB = subContent(document.querySelector('[data-b="kpiBattSub"]'));
      const wrap = rectOf(document.querySelector('#tab-command .chart-wrap')), cv = rectOf(document.querySelector('#tab-command [data-b="socChart"]'));
      out.runway = { inside: inside(arcR, tileR), overlapVal: overlap(arcR, valR), clearSub: !!arcR && !!subR && arcR.l >= subR.contentRight - 1 };
      out.batt = { inside: inside(arcB, tileB), overlapVal: overlap(arcB, valB), clearSub: !!arcB && !!subB && arcB.l >= subB.contentRight - 1 };
      out.chartCovers = !!wrap && !!cv && Math.abs(wrap.w - cv.w) <= 3 && Math.abs(wrap.h - cv.h) <= 3;
    }
    if (out.tab === 'energy') {
      const wrap = rectOf(document.querySelector('[data-b="schematicWrap"]')), flow = rectOf(document.querySelector('[data-b="flowCanvas"]')), svg = rectOf(document.querySelector('.schematic-svg'));
      const chartWrap = rectOf(document.querySelector('#tab-energy .chart-wrap')), chartCv = rectOf(document.querySelector('#tab-energy [data-b="powerChart"]'));
      out.flowCovers = !!wrap && !!flow && Math.abs(wrap.w - flow.w) <= 3 && Math.abs(wrap.h - flow.h) <= 3 && inside(flow, wrap);
      out.flowSize = flow ? { w: flow.w, h: flow.h } : null;
      out.svgSize = svg ? { w: svg.w, h: svg.h } : null;
      out.chartCovers = !!chartWrap && !!chartCv && Math.abs(chartWrap.w - chartCv.w) <= 3 && Math.abs(chartWrap.h - chartCv.h) <= 3;
    }
    if (out.tab === 'life') {
      const card = rectOf(document.querySelector('[data-b="stressArc"]')?.closest('.life-card')), tools = rectOf(document.querySelector('[data-b="stressArc"]')?.closest('.card-tools'));
      const arc = rectOf(document.querySelector('[data-b="stressArc"]')), svgA = rectOf(document.querySelector('[data-b="stressArc"] svg'));
      out.lifeArc = { insideCard: inside(arc, card), insideTools: inside(arc, tools), visible: !!arc && arc.w > 10 && arc.h > 10 && !!svgA && svgA.w > 10 && svgA.h > 10 };
    }
    return out;
  })()`);
  const docOk = (l) => l.doc.sw <= l.doc.cw + 1 && l.doc.sh <= l.doc.ch + 1;
  const layoutReport = {};
  for (const [w, h, tag] of [[1440, 900, '1440'], [1920, 1080, '1920'], [1280, 800, '1280']]) {
    await b.viewport(w, h);
    await sleep(350);
    await openTab('command');
    await sleep(450);
    const lc = await layout();
    if (tag !== '1440') await b.shot(`dataviz-${tag}-command`);
    await openTab('energy');
    await sleep(450);
    const le = await layout();
    if (tag !== '1440') await b.shot(`dataviz-${tag}-energy`);
    await openTab('life');
    await sleep(450);
    const ll = await layout();
    layoutReport[tag] = { lc, le, ll };
    check(`${w}×${h}: COMMAND fits with no page scroll, RUNWAY/SOC arcs stay inside the KPI tiles and clear of the text, chart canvas covers wrap`,
      docOk(lc) && lc.tab === 'command' && lc.runway.inside && !lc.runway.overlapVal && lc.runway.clearSub && lc.batt.inside && !lc.batt.overlapVal && lc.batt.clearSub && lc.chartCovers,
      JSON.stringify({ doc: lc.doc, runway: lc.runway, batt: lc.batt, chartCovers: lc.chartCovers }));
    check(`${w}×${h}: ENERGY fits with no page scroll, flow canvas covers the schematic wrap, chart canvas covers wrap`,
      docOk(le) && le.tab === 'energy' && le.flowCovers && le.chartCovers,
      JSON.stringify({ doc: le.doc, flowCovers: le.flowCovers, flow: le.flowSize, svg: le.svgSize, chartCovers: le.chartCovers }));
    check(`${w}×${h}: LIFE fits with no page scroll and the STRESS arc stays inside the card-tools`,
      docOk(ll) && ll.tab === 'life' && ll.lifeArc.insideCard && ll.lifeArc.insideTools && ll.lifeArc.visible,
      JSON.stringify({ doc: ll.doc, lifeArc: ll.lifeArc }));
  }

  // ── H. errors ──
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole data-viz run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nData-viz QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 320)}` : ''}`);
  process.exitCode = 1;
}
