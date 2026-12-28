// src/ui/command.js — COMMAND tab: KPI tiles, 24h SOC/load trend, quick relay override,
// 3-day forecast, alert feed (live from state.alerts) and rotating field manual card.

import { t, alertText, getLang, fmtNum, effectListText, directiveName } from '../i18n.js';
import { dayOf, fmtHM, fmtW, MIN_PER_DAY } from '../util.js';
import { computeRunway } from '../simulation.js';
import { alertFeedAlerts } from '../alerts.js';
import { forecastCardRows } from '../weather.js';
import { getDirectiveDef, directiveProgress, directiveEffects } from '../directives.js';
import { nextMilestone, milestoneRewardEffects } from '../milestones.js';
import { chartStats, drawSocLoadChart } from './charts.js';
import { icon, weatherIcon, esc, fmtKcalShort } from './dom.js';
import { animateNumber } from './motion.js';
import { arcGaugeSvg, drawArcGauge, ARC_SPECS } from './dataviz.js';
import { CYBER_DEFENSES } from '../cyber.js';
import { incidentWavePreview } from '../incidentZero.js';
import { freezerView } from '../outcomes.js';

const RELAY_KEYS = ['FREEZER', 'WATER_PUMP', 'AI_NODE', 'CAMERAS', 'LIGHTS'];

export function createCommand(container, ctx) {
  const { seed, actions } = ctx;

  container.innerHTML = `
    <div class="cmd-left">
      <section class="card incident-guide hidden" data-b="incidentGuide" role="status" aria-live="polite">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('incident.guide.title')}</div>
            <div class="card-sub" data-b="incidentGuideText">–</div>
          </div>
          <div class="card-tools"><span class="chip is-crimson is-pulse" data-b="incidentGuideClock">–</span></div>
        </div>
        <div class="card-body incident-guide-body">
          <div class="incident-guide-waves mono" data-b="incidentGuideWaves">–</div>
          <div class="incident-guide-actions">
            <button class="btn btn-primary btn-sm" data-action="cyber-enable-all" data-b="incidentGuideFix">${t('incident.guide.fixAll')}</button>
            <button class="btn btn-ghost btn-sm" data-action="incident-guide" data-b="incidentGuideGo">${t('incident.guide.go')}</button>
          </div>
        </div>
      </section>
      <div class="cmd-kpis">
        <div class="kpi has-arc" data-b="kpiRunway">
          <div class="kpi-label"><span>${t('cmd.kpi.runway')}</span>${icon('target')}</div>
          <div class="kpi-value-row"><span class="kpi-value" data-b="kpiRunwayVal">–</span><span class="kpi-unit">${t('top.dayUnit')}</span></div>
          <div class="kpi-sub" data-b="kpiRunwaySub"></div>
          <span class="kpi-arc" data-b="kpiRunwayArc">${arcGaugeSvg()}</span>
        </div>
        <div class="kpi has-arc" data-b="kpiBatt">
          <div class="kpi-label"><span>${t('cmd.kpi.battery')}</span>${icon('battery')}</div>
          <div class="kpi-value-row"><span class="kpi-value" data-b="kpiBattVal">–</span><span class="kpi-unit">%</span></div>
          <div class="kpi-sub" data-b="kpiBattSub"></div>
          <span class="kpi-arc" data-b="kpiBattArc">${arcGaugeSvg()}</span>
        </div>
        <div class="kpi" data-b="kpiFreezer">
          <div class="kpi-label"><span>${t('cmd.kpi.freezer')}</span>${icon('snow')}</div>
          <div class="kpi-value-row"><span class="kpi-value" data-b="kpiFreezerVal">–</span><span class="kpi-unit">°C</span></div>
          <div class="kpi-sub" data-b="kpiFreezerSub"></div>
        </div>
        <div class="kpi" data-b="kpiCont">
          <div class="kpi-label"><span>${t('cmd.kpi.containers')}</span>${icon('layers')}</div>
          <div class="kpi-value-row"><span class="kpi-value" data-b="kpiContVal">–</span><span class="kpi-unit" data-b="kpiContUnit">/4</span></div>
          <div class="kpi-sub" data-b="kpiContSub"></div>
        </div>
      </div>

      <section class="card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('cmd.chart.title')}</div>
            <div class="card-sub">${t('cmd.chart.sub')}</div>
          </div>
          <div class="card-tools">
            <span class="legend is-emerald"><i></i>${t('cmd.chart.soc')}</span>
            <span class="legend is-cyan"><i></i>${t('cmd.chart.load')}</span>
          </div>
        </div>
        <div class="card-body chart-body">
          <div class="chart-wrap"><canvas data-b="socChart"></canvas></div>
        </div>
        <div class="card-foot">
          <div class="chart-stat"><span>${t('cmd.stat.net')}</span><b data-b="statNet">–</b></div>
          <div class="chart-stat"><span>${t('cmd.stat.peakSolar')}</span><b data-b="statPeakSolar">–</b></div>
          <div class="chart-stat"><span>${t('cmd.stat.peakLoad')}</span><b data-b="statPeakLoad">–</b></div>
        </div>
      </section>

      <div class="cmd-bottom">
        <section class="card">
          <div class="card-head">
            <div class="card-head-main">
              <div class="card-title">${t('cmd.override.title')}</div>
              <div class="card-sub">${t('cmd.override.sub')}</div>
            </div>
            <div class="card-tools"><span class="chip" data-b="ovHint">–</span></div>
          </div>
          <div class="card-body">
            <div class="ov-grid">
              ${RELAY_KEYS.map(
                (key) => `
              <button class="ov-btn" data-action="toggle-relay" data-key="${key}" data-b="ov-${key}">
                <span class="ov-top"><span class="ov-name">${t(`energy.relay.${key}`)}</span><span class="ov-state" data-b="ovState-${key}">–</span></span>
                <span class="ov-sub" data-b="ovSub-${key}">–</span>
              </button>`
              ).join('')}
              <button class="ov-btn is-amber is-override" data-action="set-override" data-b="ovOverride">
                <span class="ov-top"><span class="ov-name">${t('cmd.override.manual')}</span><span class="ov-state" data-b="ovOverrideState">–</span></span>
                <span class="ov-sub">${t('cmd.override.manualSub')}</span>
              </button>
            </div>
          </div>
        </section>

        <section class="card card--secondary">
          <div class="card-head">
            <div class="card-head-main">
              <div class="card-title">${t('cmd.forecast.title')}</div>
              <div class="card-sub">${t('cmd.forecast.sub')}</div>
            </div>
            <div class="card-tools"><span class="chip fc-now" data-b="fcNow">–</span></div>
          </div>
          <div class="card-body">
            <div class="fc-grid" data-b="fcGrid"></div>
          </div>
        </section>
      </div>
    </div>

    <div class="cmd-right">
      <section class="card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('cmd.feed.title')}</div>
            <div class="card-sub">${t('cmd.feed.sub')}</div>
          </div>
          <div class="card-tools"><span class="chip" data-b="feedCount">0</span></div>
        </div>
        <div class="card-body" data-b="feedBody"><div class="alert-list" data-b="feedList"></div></div>
      </section>

      <section class="card card--secondary dir-card" data-b="dirCard">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('directive.title')}</div>
            <div class="card-sub">${t('directive.sub')}</div>
          </div>
          <div class="card-tools"><span class="chip" data-b="dirChip">–</span>${icon('target')}</div>
        </div>
        <div class="card-body"><div class="dir-body" data-b="dirBody"></div></div>
      </section>

      <section class="card card--secondary know-card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('cmd.knowledge.title')}</div>
            <div class="card-sub">${t('cmd.knowledge.sub')}</div>
          </div>
          <div class="card-tools">${icon('book')}</div>
        </div>
        <div class="card-body">
          <div class="know-title" data-b="knowTitle"></div>
          <div class="know-text" data-b="knowText"></div>
          <div class="know-src" data-b="knowSrc"></div>
        </div>
      </section>
    </div>
  `;

  const $ = (s) => container.querySelector(s);
  const refs = {
    kpiRunway: $('[data-b="kpiRunway"]'),
    kpiRunwayVal: $('[data-b="kpiRunwayVal"]'),
    kpiRunwaySub: $('[data-b="kpiRunwaySub"]'),
    kpiRunwayArc: $('[data-b="kpiRunwayArc"]'),
    kpiBatt: $('[data-b="kpiBatt"]'),
    kpiBattVal: $('[data-b="kpiBattVal"]'),
    kpiBattSub: $('[data-b="kpiBattSub"]'),
    kpiBattArc: $('[data-b="kpiBattArc"]'),
    kpiFreezer: $('[data-b="kpiFreezer"]'),
    kpiFreezerVal: $('[data-b="kpiFreezerVal"]'),
    kpiFreezerSub: $('[data-b="kpiFreezerSub"]'),
    kpiCont: $('[data-b="kpiCont"]'),
    kpiContVal: $('[data-b="kpiContVal"]'),
    kpiContUnit: $('[data-b="kpiContUnit"]'),
    kpiContSub: $('[data-b="kpiContSub"]'),
    socChart: $('[data-b="socChart"]'),
    statNet: $('[data-b="statNet"]'),
    statPeakSolar: $('[data-b="statPeakSolar"]'),
    statPeakLoad: $('[data-b="statPeakLoad"]'),
    ovHint: $('[data-b="ovHint"]'),
    ovOverride: $('[data-b="ovOverride"]'),
    ovOverrideState: $('[data-b="ovOverrideState"]'),
    fcGrid: $('[data-b="fcGrid"]'),
    fcNow: $('[data-b="fcNow"]'),
    feedCount: $('[data-b="feedCount"]'),
    feedBody: $('[data-b="feedBody"]'),
    feedList: $('[data-b="feedList"]'),
    knowTitle: $('[data-b="knowTitle"]'),
    knowText: $('[data-b="knowText"]'),
    knowSrc: $('[data-b="knowSrc"]'),
    dirCard: $('[data-b="dirCard"]'),
    dirChip: $('[data-b="dirChip"]'),
    dirBody: $('[data-b="dirBody"]'),
    incidentGuide: $('[data-b="incidentGuide"]'),
    incidentGuideText: $('[data-b="incidentGuideText"]'),
    incidentGuideClock: $('[data-b="incidentGuideClock"]'),
    incidentGuideWaves: $('[data-b="incidentGuideWaves"]'),
    incidentGuideFix: $('[data-b="incidentGuideFix"]'),
  };
  const ovRefs = {};
  for (const key of RELAY_KEYS) {
    ovRefs[key] = {
      btn: $(`[data-b="ov-${key}"]`),
      state: $(`[data-b="ovState-${key}"]`),
      sub: $(`[data-b="ovSub-${key}"]`),
    };
  }

  const lang = () => getLang();
  let lastChartKey = '';
  let lastFeedSig = '';
  let lastFcSig = '';
  let lastNowSig = '';
  let lastKnowIdx = -1;
  let lastKnowLang = '';
  let lastDirSig = '';
  let lastIncidentSig = '';
  const knowledge = (seed && seed.knowledge) || [];

  function setKpiClass(el, cls) {
    el.className = `kpi ${el.querySelector('.kpi-arc') ? 'has-arc ' : ''}${cls}`;
  }

  function renderFeed(state) {
    const alerts = alertFeedAlerts(state);
    const sig = `${alerts.length}|${alerts[0]?.id || ''}|${alerts[alerts.length - 1]?.id || ''}|${lang()}`;
    if (sig === lastFeedSig) return;
    lastFeedSig = sig;
    refs.feedCount.textContent = String(alerts.length);
    if (!alerts.length) {
      refs.feedList.innerHTML = `<div class="empty">${icon('inbox')}<span>${esc(t('cmd.feed.empty'))}</span></div>`;
      return;
    }
    refs.feedList.innerHTML = alerts
      .slice(0, 24)
      .map((a) => {
        const sent = a.suppressed ? `<span class="alert-supp">${esc(t('common.suppressed'))}</span>` : `<span class="alert-sent">${esc(t('common.sent'))}</span>`;
        return `
        <div class="alert-row sev-${a.severity}">
          <div class="alert-when"><b>D${dayOf(a.created_at)}</b>${fmtHM(a.created_at)}</div>
          <div class="alert-main">
            <div class="alert-title">${esc(alertText(a, state))}</div>
            <div class="alert-meta">
              <span class="ch-badge ${a.channel}">${esc(a.channel)}</span>
              ${sent}
              <span>· ${esc(a.source || 'sim')}</span>
            </div>
          </div>
        </div>`;
      })
      .join('');
  }

  function renderForecast(seedData, state) {
    const fc = forecastCardRows(state);
    const sig = fc.map((d) => `${d.day}:${d.weather}:${d.hiC}:${d.loC}:${d.daybreak ? 'b' : d.offset}`).join('|') + '|' + lang() + '|' + Math.floor(state.clockMin / 360);
    if (sig === lastFcSig) return;
    lastFcSig = sig;
    const nowKey = `${state.weather.current}|${Math.round(state.weather.tempC)}|${lang()}`;
    if (nowKey !== lastNowSig) {
      lastNowSig = nowKey;
      refs.fcNow.textContent = t('cmd.forecast.now', {
        weather: t(`weather.${state.weather.current}`),
        temp: Math.round(state.weather.tempC),
      });
      refs.fcNow.title = t('cmd.forecast.nowHint');
    }
    const factors = seedData.constants.weatherSolarFactor;
    refs.fcGrid.innerHTML = fc
      .map((d) => {
        const pct = Math.round((factors[d.weather] ?? 1) * 100);
        const label = d.offset === 0
          ? t('cmd.forecast.daybreak')
          : d.offset === 1
            ? t('cmd.forecast.tomorrow')
            : t('cmd.forecast.inDays', { n: d.offset });
        const cls = pct >= 70 ? 'is-emerald' : pct >= 35 ? 'is-amber' : 'is-crimson';
        return `
        <div class="fc-day${d.offset === 0 ? ' is-daybreak' : ''}">
          <div class="fc-top">
            <span class="fc-daylabel">${esc(label)} · D${d.day}</span>
            <span class="wx-${d.weather}">${weatherIcon(d.weather)}</span>
          </div>
          <div class="fc-name wx-${d.weather}">${esc(t(`weather.${d.weather}`))}</div>
          <div class="fc-temp">${d.hiC}° <small>/ ${d.loC}°C</small></div>
          <div class="fc-solar"><div class="bar"><div class="bar-fill ${cls}" style="width:${pct}%"></div></div><span>${esc(t('cmd.forecast.solar', { p: pct }))}</span></div>
        </div>`;
      })
      .join('');
  }

  // ── S15d: Base Directives card (opt-in contracts; DOM is only rebuilt when the contract changes) ──
  function dirFxText(def, ok) {
    return effectListText(directiveEffects(def, ok).map((e) => ({ k: e.k, v: !ok && e.k !== 'stress' ? -e.v : e.v })));
  }

  function dirGoalText(def) {
    const g = def.goal;
    const target = g.kind === 'food_delta' ? fmtNum(g.target) : g.target;
    return t(`directive.${def.id}.goal`, { target, days: def.days });
  }

  function dirProgText(def, p) {
    const g = def.goal;
    const pr = p || { current: 0, target: g.target || 0, frac: 0, breached: false };
    if (g.kind === 'no_blackout' || g.kind === 'no_breach') {
      return pr.breached ? t('directive.prog.breached', { cur: Math.abs(pr.current) }) : t('directive.prog.clear');
    }
    if (g.kind === 'food_delta') {
      const cur = `${pr.current > 0 ? '+' : ''}${fmtNum(pr.current)}`;
      return t('directive.prog.food_delta', { cur, target: fmtNum(g.target) });
    }
    if (g.kind === 'stress_cap') return t('directive.prog.stress_cap', { cur: pr.current, target: g.target });
    return t('directive.prog.count', { cur: pr.current, target: pr.target });
  }

  function dirTimeText(state, d) {
    const clock = state.clockMin;
    if (d.active) {
      const rem = Math.max(0, d.active.deadlineClock - clock);
      return t('directive.remaining', { d: Math.floor(rem / 1440), h: Math.floor((rem % 1440) / 60) });
    }
    if (d.offer) return t('directive.offerLeft', { m: Math.max(0, Math.ceil((d.offer.expiresClock - clock))) });
    return '';
  }

  function renderDirectives(state) {
    const d = state.directives && typeof state.directives === 'object'
      ? state.directives
      : { active: null, offer: null, history: [], nextOfferDay: 10 };
    const activeDef = d.active ? getDirectiveDef(d.active.defId) : null;
    const offerDef = d.offer ? getDirectiveDef(d.offer.defId) : null;
    const prog = activeDef ? directiveProgress(state, d.active) : null;
    const last = d.history && d.history[0];
    const kind = activeDef ? 'active' : offerDef ? 'offer' : 'idle';
    // S42: the card also shows the next mid-game milestone so the 90-day run has shorter goals.
    const nextMs = nextMilestone(state);
    const msReward = nextMs ? effectListText(milestoneRewardEffects(nextMs)) : '';
    let msHtml;
    if (nextMs) {
      const tip = msReward ? `${t('directive.reward')}: ${msReward}` : '';
      msHtml = '<div class="dir-ms" data-b="dirMilestone" title="' + esc(tip) + '"><b>' + esc(t('milestone.next', { day: nextMs.day })) + '</b> ' + esc(t(`milestone.${nextMs.id}.name`)) + ' — ' + esc(t(`milestone.${nextMs.id}.goal`)) + '</div>';
    } else {
      msHtml = `<div class="dir-ms is-done" data-b="dirMilestone">${esc(t('milestone.allDone'))}</div>`;
    }
    const sig = (kind === 'active'
      ? `active|${d.active.id}|${lang()}|${prog ? `${prog.current}|${prog.breached}|${prog.frac}` : ''}`
      : kind === 'offer'
        ? `offer|${d.offer.id}|${lang()}`
        : `idle|${lang()}|${d.nextOfferDay}|${last ? `${last.id}:${last.result}` : ''}`) + `|ms:${nextMs ? nextMs.id : 'none'}`;
    if (sig === lastDirSig) {
      const el = refs.dirBody.querySelector('[data-b="dirTime"]');
      if (el) {
        const txt = dirTimeText(state, d);
        if (el.textContent !== txt) el.textContent = txt;
      }
      return;
    }
    lastDirSig = sig;

    if (kind === 'offer') {
      refs.dirChip.textContent = t('directive.chip.offer');
      refs.dirChip.className = 'chip is-amber';
      refs.dirBody.innerHTML = `
        <div class="dir-head"><b class="dir-name">${esc(directiveName(offerDef.id))}</b><span class="dir-time" data-b="dirTime"></span></div>
        <div class="dir-goal">${esc(dirGoalText(offerDef))}</div>
        <div class="dir-meta">
          <span class="dir-fx is-good"><em>${esc(t('directive.reward'))}</em> ${esc(dirFxText(offerDef, true))}</span>
          <span class="dir-fx is-bad"><em>${esc(t('directive.penalty'))}</em> ${esc(dirFxText(offerDef, false))}</span>
        </div>
        <div class="dir-actions">
          <button type="button" class="dir-btn is-accept" data-action="directive-accept" data-b="dirAccept">${esc(t('directive.accept'))}</button>
          <button type="button" class="dir-btn" data-action="directive-decline" data-b="dirDecline">${esc(t('directive.decline'))}</button>
        </div>${msHtml}`;
    } else if (kind === 'active') {
      const pct = Math.round(clamp01(prog ? prog.frac : 0) * 100);
      const bad = !!(prog && prog.breached);
      refs.dirChip.textContent = t('directive.chip.active');
      refs.dirChip.className = `chip ${bad ? 'is-crimson' : 'is-emerald'}`;
      refs.dirBody.innerHTML = `
        <div class="dir-head"><b class="dir-name">${esc(directiveName(activeDef.id))}</b><span class="dir-time" data-b="dirTime"></span></div>
        <div class="dir-goal">${esc(dirGoalText(activeDef))}</div>
        <div class="dir-bar${bad ? ' is-bad' : ''}"><i style="width:${pct}%"></i></div>
        <div class="dir-prog"><span>${esc(dirProgText(activeDef, prog))}</span><b>${pct}%</b></div>
        <div class="dir-meta">
          <span class="dir-fx is-good"><em>${esc(t('directive.reward'))}</em> ${esc(dirFxText(activeDef, true))}</span>
          <span class="dir-fx is-bad"><em>${esc(t('directive.penalty'))}</em> ${esc(dirFxText(activeDef, false))}</span>
        </div>${msHtml}`;
    } else {
      const nextDay = Math.max(10, Number(d.nextOfferDay) || 10);
      refs.dirChip.textContent = t('directive.chip.idle');
      refs.dirChip.className = 'chip';
      const lastTxt = last && getDirectiveDef(last.defId)
        ? t('directive.lastResult', { name: directiveName(last.defId), result: t(`directive.result.${last.result}`) })
        : '';
      const tone = last && last.result === 'completed' ? ' is-good' : last && last.result === 'failed' ? ' is-bad' : '';
      refs.dirBody.innerHTML = `<div class="dir-idle">${esc(t('directive.idle', { day: nextDay }))}</div>${lastTxt ? `<div class="dir-last${tone}">${esc(lastTxt)}</div>` : ''}${msHtml}`;
    }
    const el = refs.dirBody.querySelector('[data-b="dirTime"]');
    if (el) el.textContent = dirTimeText(state, d);
  }

  function clamp01(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
  }

  function todayKey(state) {
    return String(dayOf(state.clockMin));
  }

  function update(state) {
    const food = state.food;
    const E = state.energy;
    const B = E.battery;
    const inv = E.inverter;
    const F = state.freezer;
    const ops = state.ops;

    // ── S38: INCIDENT ZERO guided prompt (visible while the opening attack is active) ──
    const inc = state.incident || { status: 'idle' };
    const guideOn = inc.status === 'active';
    const def = (state.cyber && state.cyber.defenses) || {};
    const defOn = CYBER_DEFENSES.filter((id) => !!def[id]).length;
    const incLeft = guideOn ? Math.max(0, Math.ceil((inc.deadlineClock || 0) - state.clockMin)) : 0;
    const waveList = guideOn
      ? incidentWavePreview(def)
          .map((w) => `${t(`cyber.preset.${w.attackId}`)} ${w.stopped ? '✓' : '✗'}`)
          .join(' · ')
      : '';
    const guideSig = `${guideOn}|${defOn}|${incLeft}|${waveList}|${lang()}`;
    if (guideSig !== lastIncidentSig) {
      lastIncidentSig = guideSig;
      if (refs.incidentGuide) refs.incidentGuide.classList.toggle('hidden', !guideOn);
      if (guideOn && refs.incidentGuide) {
        refs.incidentGuideText.textContent = t('incident.guide.body', { on: defOn, total: CYBER_DEFENSES.length });
        refs.incidentGuideClock.textContent = t('incident.guide.left', { m: incLeft });
        refs.incidentGuideWaves.textContent = waveList;
        refs.incidentGuideFix.disabled = defOn >= CYBER_DEFENSES.length;
        refs.incidentGuideFix.classList.toggle('is-disabled', defOn >= CYBER_DEFENSES.length);
      }
    }

    // ── KPI: runway ──
    const runway = computeRunway(state);
    animateNumber(refs.kpiRunwayVal, runway, (v) => `${v.toFixed(1)}`);
    const runwayTone = runway < 7 ? 'crimson' : runway < 14 ? 'amber' : 'emerald';
    setKpiClass(refs.kpiRunway, `is-${runwayTone}`);
    refs.kpiRunwaySub.textContent = `${fmtKcalShort(food.kcalDry)} + ${fmtKcalShort(food.kcalFresh)} kcal`;
    drawArcGauge(refs.kpiRunwayArc, runway, { ...ARC_SPECS.runway, tone: runwayTone });

    // ── KPI: battery ──
    animateNumber(refs.kpiBattVal, B.soc, (v) => `${Math.round(v)}`);
    const battTone = inv.blackout || B.soc < 20 ? 'crimson' : B.soc < 40 ? 'amber' : 'emerald';
    setKpiClass(refs.kpiBatt, inv.blackout || B.soc < 20 ? 'is-crimson' : B.soc < 35 ? 'is-amber' : E.netW > 20 ? 'is-emerald' : 'is-cyan');
    refs.kpiBattSub.textContent = `${Math.round(E.solarW)}W ☀ · ${Math.round(inv.loadW)}W ⚡ · ${E.netW >= 0 ? '+' : ''}${Math.round(E.netW)}W`;
    drawArcGauge(refs.kpiBattArc, B.soc, { ...ARC_SPECS.soc, tone: battTone });

    // ── KPI: freezer ──
    animateNumber(refs.kpiFreezerVal, F.tempC, (v) => v.toFixed(1));
    setKpiClass(refs.kpiFreezer, F.tempC > F.criticalC ? 'is-crimson' : F.tempC > F.spoilC ? 'is-amber' : F.cooling ? 'is-cyan' : 'is-emerald');
    // S74: melting status on the freezer KPI (same read-only view as the FARM card).
    const fv = freezerView(state);
    refs.kpiFreezer.dataset.melting = fv.melting ? '1' : '0';
    refs.kpiFreezer.dataset.tone = fv.tone;
    refs.kpiFreezerSub.textContent = `${fv.melting ? t('farm.cold.melting') : F.cooling ? t('common.cooling') : t('common.idle')} · ${Math.round(F.ambientC)}°C`;

    // ── KPI: containers ──
    const cs = ops.containers;
    const healthy = ['API', 'DB', 'EMQX', 'VISION'].filter((k) => !['WARN', 'DOWN'].includes(cs[k].status)).length;
    animateNumber(refs.kpiContVal, healthy, (v) => String(Math.round(v)));
    refs.kpiContUnit.textContent = '/4';
    const worstDown = Object.values(cs).some((c) => c.status === 'DOWN');
    const worstWarn = Object.values(cs).some((c) => c.status === 'WARN');
    setKpiClass(refs.kpiCont, worstDown ? 'is-crimson' : worstWarn ? 'is-amber' : 'is-emerald');
    refs.kpiContSub.textContent = t('cmd.kpi.uptime', { u: ops.uptimePct });

    // ── chart ──
    const st = chartStats(E.history || []);
    refs.statNet.textContent = `${st.netKWh >= 0 ? '+' : ''}${st.netKWh.toFixed(1)} kWh`;
    refs.statNet.className = st.netKWh >= 0 ? 'c-emerald' : 'c-amber';
    refs.statPeakSolar.textContent = fmtW(st.peakSolar);
    refs.statPeakLoad.textContent = fmtW(st.peakLoad);
    const rect = refs.socChart.getBoundingClientRect();
    const chartKey = `${state.clockMin}|${Math.round(rect.width)}x${Math.round(rect.height)}|${lang()}`;
    if (rect.width > 40 && chartKey !== lastChartKey) {
      lastChartKey = chartKey;
      drawSocLoadChart(refs.socChart, E.history || [], state);
    }

    // ── quick override buttons ──
    const guard = E.relayGuard || {};
    let lockedCount = 0;
    for (const key of RELAY_KEYS) {
      const r = E.relays[key];
      const o = ovRefs[key];
      if (!r || !o.btn) continue;
      const locked = (guard.lockedUntil?.[key] ?? -1) > state.clockMin;
      if (locked) lockedCount += 1;
      o.btn.classList.toggle('is-on', r.on && !locked);
      o.btn.classList.toggle('is-locked', locked);
      o.state.textContent = locked ? t('energy.relayLocked') : r.on ? t('common.on') : t('common.off');
      const w = r.on ? (key === 'FREEZER' && !F.cooling ? 0 : r.drawW || r.watts) : 0;
      o.sub.textContent = locked
        ? `LOCK · ${Math.max(0, Math.round((guard.lockedUntil?.[key] ?? 0) - state.clockMin))}m`
        : `${Math.round(w)}W${r.on && inv.blackout ? ' · ' + t('energy.blackout') : ''}`;
    }
    refs.ovOverride.classList.toggle('is-on', !!inv.manualOverride);
    refs.ovOverrideState.textContent = inv.manualOverride ? t('common.on') : t('common.off');
    refs.ovHint.textContent = lockedCount ? `${lockedCount} ${t('energy.relayLocked')}` : inv.blackout ? t('energy.blackout') : t('status.ACTIVE');
    refs.ovHint.className = `chip ${lockedCount || inv.blackout ? 'is-crimson' : 'is-emerald'}`;

    // ── forecast + feed + directives ──
    renderForecast(seed, state);
    renderFeed(state);
    renderDirectives(state);

    // ── field manual ──
    if (knowledge.length) {
      const idx = Math.floor(state.clockMin / 360) % knowledge.length;
      if (idx !== lastKnowIdx || lang() !== lastKnowLang) {
        lastKnowIdx = idx;
        lastKnowLang = lang();
        const k = knowledge[idx];
        refs.knowTitle.textContent = k.title[lang()] || k.title.en || k.title.th;
        refs.knowText.textContent = k.text[lang()] || k.text.en || k.text.th;
        refs.knowSrc.textContent = String(k.source || k.id).replace(/knowledge\/knowledge\//g, 'knowledge/');
      }
    }
  }

  return { update };
}
