// src/ui/farm.js — FARM tab: cultivation plots table, survival runway gauge, poultry coop,
// compost & water, cold chain / stores. All values are read live from state each tick.

import { t, getLang, plotName } from '../i18n.js';
import { clamp } from '../util.js';
import { computeRunway } from '../simulation.js';
import { icon, esc, fmtKcal, levelClass } from './dom.js';
import { renderWhy } from './why.js';
import { drawFreezerChart } from './charts.js';
import { freezerView, pantryItems } from '../outcomes.js';

const GAUGE_R = 46;
const GAUGE_C = 2 * Math.PI * GAUGE_R;
const KEEP = 120;

export function createFarm(container, ctx) {
  const { seed } = ctx;
  const C = seed.constants;
  let lastPantrySig = '';
  let lastColdChartSig = '';

  container.innerHTML = `
    <div class="farm-top">
      <section class="card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('farm.plots.title')}</div>
            <div class="card-sub" data-b="plotsSub"></div>
          </div>
          <div class="card-tools"><span class="chip is-emerald" data-b="plotsChip">0</span></div>
        </div>
        <div class="card-body flush" data-b="plotsBody">
          <div class="plots-head">
            <span>${t('farm.col.bed')}</span>
            <span>${t('farm.col.moisture')}</span>
            <span>${t('farm.col.npk')}</span>
            <span>${t('farm.col.growth')}</span>
            <span>${t('farm.col.health')}</span>
            <span style="text-align:right">${t('farm.col.action')}</span>
          </div>
          <div data-b="plotList"></div>
          <div class="farm-water-legend" data-b="waterLegend"></div>
        </div>
      </section>

      <section class="card card--secondary">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('farm.runway.title')}</div>
            <div class="card-sub">${t('farm.runway.sub')}</div>
          </div>
          <div class="card-tools">${icon('target')}</div>
        </div>
        <div class="card-body">
          <div class="runway-wrap">
            <div class="runway-gauge">
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle class="rg-track" cx="60" cy="60" r="${GAUGE_R}"/>
                <circle class="rg-arc" data-b="rgArc" cx="60" cy="60" r="${GAUGE_R}" transform="rotate(-90 60 60)" stroke-dasharray="${GAUGE_C.toFixed(2)}" stroke-dashoffset="${GAUGE_C.toFixed(2)}" style="stroke: var(--emerald)"/>
              </svg>
              <div class="gauge-center">
                <span class="gauge-value c-emerald" data-b="rgValue">–</span>
                <span class="gauge-unit">${t('farm.runway.unit')}</span>
              </div>
            </div>
            <div class="runway-stats">
              <div class="rs-row"><span class="rs-label">${t('farm.runway.dry')}</span><span class="rs-val" data-b="rsDry">–</span></div>
              <div class="rs-row"><span class="rs-label">${t('farm.runway.fresh')}</span><span class="rs-val" data-b="rsFresh">–</span></div>
              <div class="rs-row"><span class="rs-label">${t('farm.runway.spoilage')}</span><span class="rs-val" data-b="rsSpoil">–</span></div>
              <div class="rs-row"><span class="rs-label">${t('farm.runway.burn')}</span><span class="rs-val" data-b="rsBurn">–</span></div>
              <div class="runway-note" data-b="rsNote"></div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <div class="farm-bottom">
      <section class="card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('farm.coop.title')}</div>
            <div class="card-sub" data-b="coopSub"></div>
          </div>
          <div class="card-tools">${icon('farm')}</div>
        </div>
        <div class="card-body col">
          <div class="mini-grid">
            <div class="mini-tile">
              <span class="mini-label">${t('farm.coop.eggs')}</span>
              <span class="mini-value" data-b="coopEggs">–</span>
            </div>
            <div class="mini-tile">
              <span class="mini-label">${t('farm.coop.feed')}</span>
              <span class="mini-value" data-b="coopFeed">–</span>
              <div class="bar thin"><div class="bar-fill is-amber" data-b="coopFeedBar" style="width:0%"></div></div>
            </div>
            <div class="mini-tile">
              <span class="mini-label">${t('farm.coop.stress')}</span>
              <span class="mini-value" data-b="coopStress">–</span>
              <div class="bar thin"><div class="bar-fill" data-b="coopStressBar" style="width:0%"></div></div>
            </div>
            <div class="mini-tile">
              <span class="mini-label">${t('farm.coop.temp')}</span>
              <span class="mini-value" data-b="coopTemp">–</span>
            </div>
          </div>
          <button class="btn btn-amber btn-sm btn-block" data-action="buy-feed" data-b="buyFeedBtn">${t('farm.coop.buy')}</button>
          <div class="life-hint">${t('farm.coop.note')}</div>
        </div>
      </section>

      <section class="card card--secondary">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('farm.compost.title')}</div>
            <div class="card-sub">${t('farm.compost.sub')}</div>
          </div>
          <div class="card-tools"><span class="chip" data-b="compostChip">–</span></div>
        </div>
        <div class="card-body col">
          <span class="mini-label">${t('farm.compost.batch')}</span>
          <div class="big-temp-row">
            <span class="mini-value" data-b="compostStatus" style="font-size:17px">–</span>
            <span class="life-hint" data-b="compostLeft"></span>
          </div>
          <div class="bar thick"><div class="bar-fill is-emerald" data-b="compostBar" style="width:0%"></div></div>
          <div class="life-kv"><span>${t('farm.compost.waste')}</span><b data-b="compostWaste">–</b></div>
          <div class="life-kv"><span>${t('farm.water.tank')}</span><b data-b="waterTank">–</b></div>
          <div class="bar thin"><div class="bar-fill is-cyan" data-b="waterBar" style="width:0%"></div></div>
          <div class="life-kv"><span>${t('farm.water.pump')}</span><b data-b="pumpState">–</b></div>
          <button class="btn btn-primary btn-sm btn-block" data-action="start-compost" data-b="compostBtn">${t('farm.compost.start')}</button>
          <div class="why-slot" data-b="whyWater"></div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('farm.cold.title')}</div>
            <div class="card-sub">${t('farm.cold.sub')}</div>
          </div>
          <div class="card-tools"><span class="chip" data-b="coldChip">–</span><span class="chip is-amber is-pulse hidden" data-b="coldMelt">–</span></div>
        </div>
        <div class="card-body col">
          <div class="big-temp-row">
            <span class="big-temp" data-b="coldTemp">–<small>°C</small></span>
            <div class="big-temp-side">
              <span class="sv-state" data-b="coldStatus" style="font-size:10px">–</span>
              <span class="life-hint" data-b="coldAmbient"></span>
            </div>
          </div>
          <div class="thermo" data-b="thermo">
            <div class="bar-fill" data-b="thermoFill" style="width:0%"></div>
            <div class="thermo-tick" style="left:50%"><span>8°</span></div>
            <div class="thermo-tick" style="left:75%"><span>12°</span></div>
          </div>
          <div class="mini-grid">
            <div class="mini-tile">
              <span class="mini-label">${t('farm.cold.dry')}</span>
              <span class="mini-value" data-b="coldDry" style="font-size:13px">–</span>
            </div>
            <div class="mini-tile">
              <span class="mini-label">${t('farm.cold.fresh')}</span>
              <span class="mini-value" data-b="coldFresh" style="font-size:13px">–</span>
            </div>
            <div class="mini-tile">
              <span class="mini-label">${t('farm.cold.spoilRate')}</span>
              <span class="mini-value" data-b="coldSpoilRate" style="font-size:13px">–</span>
            </div>
            <div class="mini-tile">
              <span class="mini-label">${t('farm.cold.spoiled')}</span>
              <span class="mini-value" data-b="coldSpoiled" style="font-size:13px">–</span>
            </div>
          </div>
          <div class="cold-chart-wrap"><canvas data-b="coldChart" role="img" aria-label="${esc(t('farm.cold.chart'))}"></canvas></div>
          <div class="pantry" data-b="pantry">
            <div class="pantry-head"><b>${esc(t('farm.pantry.title'))}</b><span class="life-hint">${esc(t('farm.pantry.sub'))}</span></div>
            <ul class="pantry-list" data-b="pantryList"></ul>
          </div>
          <div class="why-slot" data-b="whySeason"></div>
        </div>
      </section>
    </div>
  `;

  const $ = (s) => container.querySelector(s);
  const refs = {
    plotsSub: $('[data-b="plotsSub"]'),
    plotsChip: $('[data-b="plotsChip"]'),
    plotList: $('[data-b="plotList"]'),
    waterLegend: $('[data-b="waterLegend"]'),
    rgArc: $('[data-b="rgArc"]'),
    rgValue: $('[data-b="rgValue"]'),
    rsDry: $('[data-b="rsDry"]'),
    rsFresh: $('[data-b="rsFresh"]'),
    rsSpoil: $('[data-b="rsSpoil"]'),
    rsBurn: $('[data-b="rsBurn"]'),
    rsNote: $('[data-b="rsNote"]'),
    coopSub: $('[data-b="coopSub"]'),
    coopEggs: $('[data-b="coopEggs"]'),
    coopFeed: $('[data-b="coopFeed"]'),
    coopFeedBar: $('[data-b="coopFeedBar"]'),
    coopStress: $('[data-b="coopStress"]'),
    coopStressBar: $('[data-b="coopStressBar"]'),
    coopTemp: $('[data-b="coopTemp"]'),
    compostChip: $('[data-b="compostChip"]'),
    compostStatus: $('[data-b="compostStatus"]'),
    compostLeft: $('[data-b="compostLeft"]'),
    compostBar: $('[data-b="compostBar"]'),
    compostWaste: $('[data-b="compostWaste"]'),
    waterTank: $('[data-b="waterTank"]'),
    waterBar: $('[data-b="waterBar"]'),
    pumpState: $('[data-b="pumpState"]'),
    whyWater: $('[data-b="whyWater"]'),
    whySeason: $('[data-b="whySeason"]'),
    compostBtn: $('[data-b="compostBtn"]'),
    coldChip: $('[data-b="coldChip"]'),
    coldMelt: $('[data-b="coldMelt"]'),
    coldChart: $('[data-b="coldChart"]'),
    pantryList: $('[data-b="pantryList"]'),
    pantry: $('[data-b="pantry"]'),
    coldTemp: $('[data-b="coldTemp"]'),
    coldStatus: $('[data-b="coldStatus"]'),
    coldAmbient: $('[data-b="coldAmbient"]'),
    thermoFill: $('[data-b="thermoFill"]'),
    coldDry: $('[data-b="coldDry"]'),
    coldFresh: $('[data-b="coldFresh"]'),
    coldSpoilRate: $('[data-b="coldSpoilRate"]'),
    coldSpoiled: $('[data-b="coldSpoiled"]'),
  };

  let lastPlotsSig = '';
  const lang = () => getLang();

  function plotAction(plot, compostReady, state) {
    const id = esc(plot.id);
    const compost = compostReady
      ? `<button class="btn btn-xs btn-ghost" data-action="apply-compost" data-id="${id}" title="${esc(t('farm.compostApply'))}">+${esc(t('farm.compostApply'))}</button>`
      : '';
    if (plot.dead) {
      return `<button class="btn btn-xs btn-danger" data-action="replant" data-id="${id}">${esc(t('farm.replant'))}</button>`;
    }
    if (plot.status === 'ready') {
      return `${compost}<button class="btn btn-xs btn-primary" data-action="harvest" data-id="${id}">${esc(t('farm.harvest'))}</button>`;
    }
    if (plot.status === 'fallow') {
      return `${compost}<button class="btn btn-xs" data-action="replant" data-id="${id}">${esc(t('farm.replant'))}</button>`;
    }
    // growing: real manage buttons only — remaining time lives in the GROWTH cell
    const wet = plot.moisture >= 80;
    const tankOk = state.farm.water.tankL >= 6;
    const canWater = tankOk && !wet;
    const waterTitle = wet
      ? t('farm.waterFullTitle')
      : !tankOk
        ? t('farm.waterNoWaterTitle')
        : t('farm.waterHint');
    const water = `<button class="btn btn-xs btn-cyan" data-action="water" data-id="${id}" ${canWater ? '' : 'disabled'} title="${esc(waterTitle)}" aria-label="${esc(t('farm.waterAria', { name: lang() === 'th' ? plot.name : plot.nameEn || plot.name }))}">${esc(t('farm.waterBtn'))}</button>`;
    return `${water}${compost}`;
  }

  function renderPlots(state) {
    const plots = state.farm.plots;
    const compostReady = !!(state.farm.compost.batch && state.farm.compost.batch.status === 'ready');
    const sig =
      plots
        .map(
          (p) =>
            `${p.id}:${p.status}:${p.dead ? 1 : 0}:${Math.round(p.growth)}:${Math.round(p.moisture)}:${Math.round(p.n)}:${Math.round(p.p)}:${Math.round(p.k)}:${Math.round(p.health)}`
        )
        .join('|') +
      `|${compostReady ? 1 : 0}|${Math.round(state.farm.water.tankL)}|${lang()}|${plots.length}`;
    if (sig === lastPlotsSig) return;
    lastPlotsSig = sig;

    const readyCount = plots.filter((p) => p.status === 'ready' && !p.dead).length;
    refs.plotsSub.textContent = t('farm.plots.sub', { n: plots.length });
    refs.plotsChip.textContent = readyCount ? `${readyCount} ${t('farm.readyShort')}` : `${plots.length}`;
    refs.plotsChip.className = `chip ${readyCount ? 'is-emerald is-pulse' : ''}`;

    refs.plotList.innerHTML = plots
      .map((p) => {
        const name = lang() === 'th' ? p.name : p.nameEn || p.name;
        const m = clamp(p.moisture, 0, 100);
        const g = clamp(p.growth, 0, 100);
        const h = clamp(p.health, 0, 100);
        const mCls = m < 30 ? 'is-amber' : m > 88 ? 'is-cyan' : 'is-emerald';
        const gCls = p.status === 'ready' ? 'is-emerald' : p.dead ? 'is-crimson' : 'is-cyan';
        const hCls = levelClass(h, 55, 30);
        const rowCls = p.dead ? 'is-dead' : p.status === 'ready' ? 'is-ready' : '';
        const growing = p.status === 'growing' && !p.dead;
        const left = Math.max(1, Math.ceil(((100 - g) / 100) * p.growDays));
        const eta = growing ? `<div class="plot-eta">${esc(t('farm.readyIn', { d: left }))}</div>` : '';
        return `
        <div class="plot-row ${rowCls}" data-plot="${esc(p.id)}">
          <div>
            <div class="plot-name">${esc(name)}</div>
            <div class="plot-sub">${esc(t('farm.bedSub', { loc: `${t('farm.zone')} ${String(p.location || '').trim().split(' ').pop() || ''}`, area: p.areaSqm, ph: Number(p.ph).toFixed(1) }))}</div>
          </div>
          <div class="plot-barcell">
            <div class="bar thin"><div class="bar-fill ${mCls}" style="width:${m.toFixed(0)}%"></div></div>
            <span class="plot-num">${Math.round(m)}%</span>
          </div>
          <div class="plot-npk">N <b>${Math.round(p.n)}</b> P <b>${Math.round(p.p)}</b> K <b>${Math.round(p.k)}</b></div>
          <div class="plot-growth">
            <div class="plot-barcell">
              <div class="bar thin"><div class="bar-fill ${gCls}" style="width:${g.toFixed(0)}%"></div></div>
              <span class="plot-num">${Math.round(g)}%</span>
            </div>
            ${eta}
          </div>
          <div class="plot-barcell plot-health">
            <div class="bar thin"><div class="bar-fill ${hCls}" style="width:${h.toFixed(0)}%"></div></div>
            <span class="plot-num">${Math.round(h)}</span>
          </div>
          <div class="plot-action">${plotAction(p, compostReady, state)}</div>
        </div>`;
      })
      .join('');
  }

  function update(state) {
    const food = state.food;
    const F = state.freezer;
    const L = state.farm.livestock;
    const cp = state.farm.compost;
    const water = state.farm.water;
    const inv = state.energy.inverter;

    // ── plots ──
    renderPlots(state);
    // S39: in-line explanation for disabled WATER buttons (wet beds / low tank).
    const growing = state.farm.plots.filter((p) => p.status === 'growing' && !p.dead);
    const tankOk = state.farm.water.tankL >= 6;
    let legendText = t('farm.water.legend');
    if (growing.length) {
      const ready = growing.filter((p) => p.moisture < 80 && tankOk).length;
      if (!tankOk) legendText = t('farm.water.legendNoWater', { l: Math.round(state.farm.water.tankL) });
      else if (ready === 0) legendText = t('farm.water.legendWet', { min: Math.round(Math.min(...growing.map((p) => p.moisture))) });
      else legendText = `${t('farm.water.legend')} · ${t('farm.water.legendReady', { n: ready })}`;
    }
    if (refs.waterLegend && refs.waterLegend.textContent !== legendText) refs.waterLegend.textContent = legendText;

    // ── runway ──
    const runway = computeRunway(state);
    const frac = clamp(runway / 45, 0, 1);
    refs.rgArc.setAttribute('stroke-dashoffset', (GAUGE_C * (1 - frac)).toFixed(2));
    const tone = runway < 7 ? 'crimson' : runway < 14 ? 'amber' : 'emerald';
    refs.rgArc.style.stroke = `var(--${tone})`;
    refs.rgValue.textContent = runway.toFixed(1);
    refs.rgValue.className = `gauge-value c-${tone}`;
    refs.rsDry.textContent = fmtKcal(food.kcalDry);
    refs.rsFresh.textContent = fmtKcal(food.kcalFresh);
    const spoilPct = (food.spoilageRate || 0) * 100;
    refs.rsSpoil.textContent = `${spoilPct.toFixed(1)}%`;
    refs.rsSpoil.className = `rs-val ${spoilPct > 0 ? 'c-amber' : ''}`;
    refs.rsBurn.textContent = fmtKcal(food.dailyBurnKcal);
    const noteCls = runway < C.runwayCriticalDays ? 'is-crit' : runway < C.runwayWarnDays ? 'is-warn' : '';
    const noteText =
      runway < C.runwayCriticalDays
        ? t('farm.runway.crit')
        : runway < C.runwayWarnDays
          ? t('farm.runway.warn')
          : t('farm.runway.ok');
    refs.rsNote.className = `runway-note ${noteCls}`;
    refs.rsNote.textContent = noteText;
    refs.rsNote.title = t('farm.runway.goal');

    // ── coop ──
    refs.coopSub.textContent = t('farm.coop.sub', { n: L.quantity, code: L.code });
    refs.coopEggs.innerHTML = `${Math.round(L.eggsToday)} <small>· ${Math.round(L.eggsToday * L.kcalPerEgg)} kcal</small>`;
    refs.coopFeed.innerHTML = `${L.feedKg.toFixed(1)} <small>/ ${L.feedMaxKg} kg</small>`;
    const feedPct = clamp((L.feedKg / L.feedMaxKg) * 100, 0, 100);
    refs.coopFeedBar.style.width = `${feedPct}%`;
    refs.coopFeedBar.className = `bar-fill ${L.feedKg < 3 ? 'is-crimson' : L.feedKg < 10 ? 'is-amber' : 'is-emerald'}`;
    refs.coopStress.textContent = `${Math.round(L.stress)}%`;
    refs.coopStressBar.style.width = `${clamp(L.stress, 0, 100)}%`;
    refs.coopStressBar.className = `bar-fill ${L.stress > 60 ? 'is-crimson' : L.stress > 35 ? 'is-amber' : 'is-emerald'}`;
    refs.coopTemp.innerHTML = `${Math.round(L.tempC)}<small>°C</small>`;

    // ── compost & water ──
    const b = cp.batch;
    if (b) {
      const stKey = b.status === 'ready' ? 'stReady' : b.status === 'curing' ? 'stCuring' : 'stActive';
      refs.compostStatus.textContent = t(`farm.compost.${stKey}`);
      refs.compostStatus.className = `mini-value ${b.status === 'ready' ? 'c-emerald' : 'c-cyan'}`;
      const left = Math.max(0, b.totalDays - b.progressDays);
      refs.compostLeft.textContent = b.status === 'ready' ? t('farm.compost.ready') : t('farm.compost.daysLeft', { d: Math.ceil(left) });
      refs.compostBar.style.width = `${clamp((b.progressDays / b.totalDays) * 100, 0, 100)}%`;
      refs.compostBar.className = `bar-fill ${b.status === 'ready' ? 'is-emerald' : b.status === 'curing' ? 'is-amber' : 'is-cyan'}`;
      refs.compostChip.textContent = t(`farm.compost.${stKey}`);
      refs.compostChip.className = `chip ${b.status === 'ready' ? 'is-emerald' : 'is-cyan'}`;
      refs.compostBtn.classList.add('hidden');
      refs.compostBtn.disabled = true; // S41: real disabled state, not only a CSS class
    } else {
      refs.compostStatus.textContent = t('farm.compost.none');
      refs.compostStatus.className = 'mini-value dim';
      refs.compostLeft.textContent = '';
      refs.compostBar.style.width = '0%';
      refs.compostChip.textContent = t('status.NONE');
      refs.compostChip.className = 'chip';
      refs.compostBtn.classList.remove('hidden');
      refs.compostBtn.disabled = cp.wasteKg < 5; // S41: blocks keyboard + programmatic clicks too
      refs.compostBtn.classList.toggle('is-disabled', cp.wasteKg < 5);
    }
    refs.compostWaste.textContent = `${cp.wasteKg.toFixed(1)} kg`;
    refs.waterTank.textContent = t('farm.water.tankVal', { l: Math.round(water.tankL), cap: water.capacityL });
    refs.waterBar.style.width = `${clamp((water.tankL / water.capacityL) * 100, 0, 100)}%`;
    refs.waterBar.className = `bar-fill ${water.tankL < 80 ? 'is-crimson' : water.tankL < 250 ? 'is-amber' : 'is-cyan'}`;
    const pump = state.energy.relays.WATER_PUMP;
    const pumpOn = pump && pump.on && !inv.blackout;
    refs.pumpState.textContent = pumpOn ? t('status.ACTIVE') : t('status.IDLE');
    refs.pumpState.className = pumpOn ? 'c-cyan' : 'dim';
    renderWhy(refs.whyWater, 'water', state, seed);
    renderWhy(refs.whySeason, 'season', state, seed);

    // ── cold chain ──
    const temp = F.tempC;
    const coldState = temp > F.criticalC ? 'crit' : temp > F.spoilC ? 'warn' : 'safe';
    refs.coldTemp.innerHTML = `${temp.toFixed(1)}<small>°C</small>`;
    refs.coldTemp.className = `big-temp ${coldState === 'crit' ? 'c-crimson' : coldState === 'warn' ? 'c-amber' : temp < 5.5 ? 'c-cyan' : 'c-emerald'}`;
    refs.coldStatus.textContent =
      coldState === 'crit' ? t('farm.cold.crit') : coldState === 'warn' ? t('farm.cold.warn') : t('farm.cold.safe');
    refs.coldStatus.setAttribute('class', `sv-state ${coldState === 'crit' ? 'c-crimson' : coldState === 'warn' ? 'c-amber' : 'c-emerald'}`);
    refs.coldStatus.style.fontSize = '10px';
    refs.coldAmbient.textContent = t('farm.cold.ambient', { t: Math.round(F.ambientC) });
    // S74: melting status + temperature graph + per-item pantry ledger (all read-only views).
    const fv = freezerView(state);
    const melting = fv.melting;
    refs.coldChip.textContent = F.cooling ? t('common.cooling') : t('common.idle');
    refs.coldChip.className = `chip ${F.cooling ? 'is-cyan is-pulse' : ''}`;
    refs.coldMelt.textContent = t('farm.cold.meltingChip');
    refs.coldMelt.className = `chip ${fv.tone === 'crit' ? 'is-crimson' : 'is-amber'} is-pulse`;
    refs.coldMelt.classList.toggle('hidden', !melting);
    refs.coldStatus.dataset.melting = melting ? '1' : '0';
    refs.coldStatus.dataset.tone = fv.tone;
    if (melting) {
      refs.coldStatus.textContent = t('farm.cold.melting');
      refs.coldStatus.setAttribute('class', `sv-state ${fv.tone === 'crit' ? 'c-crimson' : 'c-amber'}`);
    }
    const pantrySig = `${state.clockMin | 0}|${Math.round(F.tempC * 10)}|${Math.round(food.kcalDry)}|${Math.round(food.kcalFresh)}|${(food.spoilageRate || 0).toFixed(4)}|${getLang()}`;
    if (pantrySig !== lastPantrySig) {
      lastPantrySig = pantrySig;
      const items = pantryItems(state);
      refs.pantryList.innerHTML = items
        .map((it) => {
          const tone = it.status === 'critical' || it.status === 'spoiling' ? 'is-amber' : it.status === 'empty' ? 'is-dim' : 'is-emerald';
          const loss = it.lossPerDayKcal > 0 ? `<span class="pantry-loss">${esc(t('food.lossPerDay', { k: it.lossPerDayKcal }))}</span>` : '';
          return `<li class="pantry-row" data-pantry-item="${esc(it.id)}" data-kind="${esc(it.kind)}" data-status="${esc(it.status)}" data-kcal="${it.kcal}" data-loss="${it.lossPerDayKcal}">` +
            `<span class="pantry-name">${esc(t(it.nameKey))}</span>` +
            `<span class="pantry-kcal">${fmtKcal(it.kcal)}</span>` +
            `<span class="chip pantry-chip ${tone}">${esc(t(it.statusKey))}</span>${loss}</li>`;
        })
        .join('');
      refs.pantry.dataset.items = String(items.length);
      refs.pantry.dataset.melting = melting ? '1' : '0';
    }
    const chartRect = refs.coldChart.getBoundingClientRect();
    const chartSig = `${state.clockMin | 0}|${Math.round(chartRect.width)}x${Math.round(chartRect.height)}|${getLang()}`;
    if (chartRect.width > 40 && chartSig !== lastColdChartSig) {
      lastColdChartSig = chartSig;
      drawFreezerChart(refs.coldChart, state.energy.history || [], state);
    }
    const thermoPct = clamp((temp / 16) * 100, 0, 100);
    refs.thermoFill.style.width = `${thermoPct}%`;
    refs.thermoFill.className = `bar-fill ${coldState === 'crit' ? 'is-crimson' : coldState === 'warn' ? 'is-amber' : 'is-cyan'}`;
    refs.coldDry.textContent = fmtKcal(food.kcalDry);
    refs.coldFresh.textContent = fmtKcal(food.kcalFresh);
    refs.coldSpoilRate.textContent = `${spoilPct.toFixed(2)}% / d`;
    refs.coldSpoilRate.className = `mini-value ${spoilPct > 0 ? 'c-amber' : ''}`;
    refs.coldSpoiled.textContent = fmtKcal(food.spoiledTotalKcal || 0);
    refs.coldSpoiled.className = `mini-value ${(food.spoiledTotalKcal || 0) > 0 ? 'c-crimson' : ''}`;
  }

  return { update };
}
