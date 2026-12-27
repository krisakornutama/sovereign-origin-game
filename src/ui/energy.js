// src/ui/energy.js — ENERGY tab: live SVG power-flow schematic (PV → MPPT → battery ↔ inverter →
// bus → 5 relays), IF–THEN automation rule list, and 24h Solar vs Load chart.

import { t, getLang, ruleLabelForId, targetLabel } from '../i18n.js';
import { clamp, fmtW } from '../util.js';
import { renderWhy } from './why.js';
import {
  ruleRemainingMin,
  getMetric,
  addRule,
  normalizeCustomSpec,
  ruleCapacity,
  NUMERIC_METRICS,
  RULE_OPS,
  RULE_RELAY_TARGETS,
  RULE_ACTION_TYPES,
  RULE_PRESETS,
  hasPresetRule,
} from '../rules.js';
import { previewRule } from '../rulePreview.js';
import { chartStats, drawPowerChart, getCanvasTheme } from './charts.js';
import { drawPowerFlow } from './dataviz.js';
import { icon, esc } from './dom.js';

const RELAY_KEYS = ['FREEZER', 'WATER_PUMP', 'AI_NODE', 'CAMERAS', 'LIGHTS'];

function relaySub(key, relay) {
  if (key === 'AI_NODE') return t('energy.relaySub.AI_NODE', { w: Math.round(relay.watts) });
  return t(`energy.relaySub.${key}`);
}

function condText(c) {
  const label = t(`metric.${c.metric}`);
  const val = typeof c.value === 'number' ? String(c.value) : String(c.value);
  return `${label} ${c.op} ${val}`;
}

function actionText(a) {
  switch (a.type) {
    case 'SHED_LOAD':
      return `SHED_LOAD ${targetLabel(a.target)}`;
    case 'SET_RELAY':
      return `SET_RELAY ${targetLabel(a.target)} ${String(a.value || 'ON').toUpperCase()}${a.durationMin ? ` · ${a.durationMin}m` : ''}`;
    case 'SEND_ALERT':
      return `SEND_ALERT ${String(a.severity || 'warn').toUpperCase()} → ${a.channel || 'TELEGRAM'}`;
    case 'ENABLE_DIVERSION_LOAD':
      return `${t('action.ENABLE_DIVERSION_LOAD')} ${targetLabel(a.target)}${a.maxW ? ` · ${a.maxW}W` : ''}`;
    default:
      return `${a.type}${a.target ? ' ' + targetLabel(a.target) : ''}`;
  }
}

export function createEnergy(container, ctx) {
  const { seed } = ctx;
  const C = seed.constants;

  // ── static SVG schematic markup (dynamic values bound via data-b) ──
  const relayRows = RELAY_KEYS.map((key, i) => {
    const y = 14 + i * 42;
    const mid = y + 18;
    return `
      <line class="stub-line" data-b="stub-${key}" x1="788" y1="${mid}" x2="820" y2="${mid}"/>
      <g class="relay-row" data-action="toggle-relay" data-key="${key}" data-b="row-${key}" tabindex="0" role="button">
        <rect class="rr-bg" x="820" y="${y}" width="444" height="36" rx="8"/>
        <circle class="rr-dot" cx="838" cy="${mid}" r="4"/>
        <text class="rr-name" x="852" y="${y + 15}">${esc(t(`energy.relay.${key}`))}</text>
        <text class="rr-sub" x="852" y="${y + 28}">${esc(relaySub(key, { watts: 0 }))}</text>
        <text class="rr-watt" data-b="watt-${key}" x="1186" y="${y + 22}" text-anchor="end">0W</text>
        <rect class="rr-pill" x="1198" y="${y + 8}" width="52" height="20" rx="10"/>
        <text class="rr-state" data-b="state-${key}" x="1224" y="${y + 22}" text-anchor="middle">OFF</text>
      </g>`;
  }).join('');

  const cells = Array.from({ length: 6 }, (_, i) => {
    const x = 374 + i * 33;
    return `
      <rect class="cell-bg" x="${x}" y="88" width="29" height="12" rx="2.5"/>
      <rect class="cell-fill" data-fill="${i}" x="${x}" y="88" width="0" height="12" rx="2.5"/>`;
  }).join('');

  const schematicSvg = `
    <svg class="schematic-svg" viewBox="0 0 1280 236" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(t('energy.flow.title'))}">
      <defs>
        <pattern id="svGrid" width="32" height="32" patternUnits="userSpaceOnUse">
          <path class="sv-grid-line" d="M 32 0 L 0 0 0 32" fill="none" stroke-width="1"/>
        </pattern>
      </defs>
      <rect x="0" y="0" width="1280" height="236" fill="url(#svGrid)" opacity="0.55"/>
      <text class="sv-cap" x="16" y="10">${esc(t('energy.generation'))}</text>
      <text class="sv-cap" x="360" y="10">${esc(t('energy.storage'))}</text>
      <text class="sv-cap" x="820" y="10">${esc(t('energy.distribution'))}</text>

      <!-- wires -->
      <path class="wire w-solar" data-b="wireSolarA" d="M 200 82 H 212"/>
      <path class="wire w-solar" data-b="wireSolarB" d="M 346 82 H 360"/>
      <path class="wire w-batt" data-b="wireBatt" d="M 574 82 H 588"/>
      <path class="wire w-load" data-b="wireLoad" d="M 744 82 H 788"/>
      <line class="bus-line" data-b="busLine" x1="788" y1="32" x2="788" y2="200"/>
      ${relayRows}

      <!-- solar -->
      <rect class="node-box n-solar" x="16" y="26" width="184" height="112" rx="10"/>
      <text class="sv-title" x="30" y="46">${esc(t('energy.solar'))}</text>
      <text class="sv-big" data-b="svSolar" x="30" y="82">0 W</text>
      <text class="sv-sub" data-b="svPv" x="30" y="101">0V · 0.0A</text>
      <rect class="cell-bg" x="30" y="116" width="156" height="6" rx="3"/>
      <rect class="cell-fill" data-b="svSolarBar" x="30" y="116" width="0" height="6" rx="3"/>

      <!-- mppt -->
      <rect class="node-box n-mppt" x="212" y="44" width="134" height="76" rx="10"/>
      <text class="sv-title" x="279" y="66" text-anchor="middle">${esc(t('energy.mppt'))}</text>
      <text class="sv-mid" data-b="svMppt" x="279" y="88" text-anchor="middle">0 W</text>
      <text class="sv-sub" x="279" y="105" text-anchor="middle">${esc(t('energy.mpptSub'))}</text>

      <!-- battery -->
      <rect class="node-box n-batt" x="360" y="26" width="214" height="132" rx="10"/>
      <text class="sv-title" data-b="svBattTitle" x="374" y="46">LiFePO4 · 48V · 5 kWh</text>
      <text class="sv-big c-emerald" data-b="svSoc" x="374" y="78">58%</text>
      ${cells}
      <text class="sv-sub" data-b="svBattMeta" x="374" y="118">28.5°C · SoH 100%</text>
      <text class="sv-state" data-b="svBattFlow" x="374" y="142">FLOAT</text>

      <!-- inverter -->
      <rect class="node-box n-inv" data-b="invBox" x="588" y="26" width="156" height="112" rx="10"/>
      <text class="sv-title" data-b="svInvTitle" x="602" y="46">INVERTER 3.5kW</text>
      <text class="sv-big c-cyan" data-b="svLoad" x="602" y="81">0 W</text>
      <text class="sv-sub" data-b="svInvMeta" x="602" y="101">NET 0W</text>
      <text class="sv-state" data-b="svInvState" x="602" y="122">ONLINE</text>

      <text class="sv-legend" x="16" y="231">${esc(t('energy.footerLeft', { kwh: C.energyCapacityKwh }))}</text>
      <text class="sv-legend" x="1264" y="231" text-anchor="end">${esc(t('energy.footerRight'))}</text>
    </svg>`;

  container.innerHTML = `
    <section class="card">
      <div class="card-head">
        <div class="card-head-main">
          <div class="card-title">${t('energy.flow.title')}</div>
          <div class="card-sub">${t('energy.flow.sub')}</div>
        </div>
        <div class="card-tools">
          <span class="chip is-emerald" data-b="invChip"><span class="dot"></span><span data-b="invChipText">ONLINE</span></span>
        </div>
      </div>
      <div class="schematic-wrap" data-b="schematicWrap">${schematicSvg}<canvas class="flow-canvas" data-b="flowCanvas" aria-hidden="true"></canvas></div>
    </section>

    <div class="energy-bottom">
      <section class="card rules-card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('energy.rules.title')}</div>
            <div class="card-sub" data-b="rulesSub"></div>
          </div>
          <div class="card-tools">
            <span class="chip" data-b="ruleSlots">0/4</span>
            <span class="chip" data-b="rulesChip">0</span>
          </div>
        </div>
        <div class="card-body">
          <div class="rules-list" data-b="rulesList"></div>
          <div class="rule-presets" data-b="rulePresets" hidden></div>
          <div class="rule-actions">
            <button class="btn btn-ghost btn-sm rule-add" data-action="toggle-rule-editor">${t('rule.add')}</button>
            <button class="btn btn-ghost btn-sm rule-presets-btn" data-action="toggle-presets" data-b="presetsBtn" aria-expanded="false">${t('rule.presets.btn')}</button>
          </div>
          <div class="rule-editor" data-b="ruleEditor" hidden>
            <div class="rule-editor-title">${t('rule.editor.title')}</div>
            <input class="rule-input rule-input-wide" data-f="name" type="text" maxlength="48" placeholder="${esc(t('rule.editor.name'))}" />
            <div class="rule-form-row">
              <span class="rule-kw">${t('rule.editor.when')}</span>
              <select class="rule-input" data-f="metric1">
                ${NUMERIC_METRICS.map((m) => `<option value="${m}">${esc(t(`metric.${m}`))}</option>`).join('')}
              </select>
              <select class="rule-input rule-input-op" data-f="op1">
                ${RULE_OPS.map((o) => `<option value="${o}">${o}</option>`).join('')}
              </select>
              <input class="rule-input rule-input-num" data-f="val1" type="number" step="any" value="30" />
            </div>
            <div class="rule-form-row">
              <select class="rule-input rule-input-op" data-f="join">
                <option value="AND">AND</option>
                <option value="OR">OR</option>
              </select>
              <select class="rule-input" data-f="metric2">
                <option value="NONE">${esc(t('rule.editor.optNone'))}</option>
                ${NUMERIC_METRICS.map((m) => `<option value="${m}">${esc(t(`metric.${m}`))}</option>`).join('')}
              </select>
              <select class="rule-input rule-input-op" data-f="op2">
                ${RULE_OPS.map((o) => `<option value="${o}">${o}</option>`).join('')}
              </select>
              <input class="rule-input rule-input-num" data-f="val2" type="number" step="any" value="0" />
            </div>
            <div class="rule-form-row">
              <span class="rule-kw">${t('rule.editor.then')}</span>
              <select class="rule-input" data-f="actionType">
                ${RULE_ACTION_TYPES.map((a) => `<option value="${a}">${esc(t(`action.${a}`))}</option>`).join('')}
              </select>
              <select class="rule-input" data-f="target">
                ${RULE_RELAY_TARGETS.map((k) => `<option value="${k}">${esc(targetLabel(k))}</option>`).join('')}
              </select>
            </div>
            <div class="rule-form-row">
              <label class="rule-lbl">${t('rule.editor.duration')}<input class="rule-input rule-input-num" data-f="duration" type="number" min="1" max="720" value="30" /></label>
              <label class="rule-lbl">${t('rule.editor.severity')}
                <select class="rule-input" data-f="severity">
                  <option value="info">${esc(t('rule.sev.info'))}</option>
                  <option value="warn" selected>${esc(t('rule.sev.warn'))}</option>
                  <option value="critical">${esc(t('rule.sev.critical'))}</option>
                </select>
              </label>
              <label class="rule-lbl">${t('rule.editor.maxw')}<input class="rule-input rule-input-num" data-f="maxW" type="number" min="100" max="2000" step="50" value="600" /></label>
            </div>
            <div class="rule-editor-hint">${esc(t('rule.editor.hint'))}</div>
            <div class="rule-editor-actions">
              <button class="btn btn-ghost btn-sm" data-action="preview-rule">${t('rule.editor.preview')}</button>
              <button class="btn btn-primary btn-sm" data-action="create-rule">${t('rule.editor.create')}</button>
              <button class="btn btn-ghost btn-sm" data-action="close-rule-editor" data-b="ruleEditorClose">${t('rule.editor.close')}</button>
            </div>
            <div class="rule-preview" data-b="rulePreview"></div>
          </div>
          <div class="why-slot" data-b="whyRules"></div>
        </div>
      </section>

      <section class="card card--secondary">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('energy.chart.title')}</div>
            <div class="card-sub">${t('energy.chart.sub')}</div>
          </div>
          <div class="card-tools">
            <span class="legend is-amber"><i></i>${t('energy.chart.solar')}</span>
            <span class="legend is-cyan"><i></i>${t('energy.chart.load')}</span>
            <span class="legend is-emerald"><i></i>SOC</span>
          </div>
        </div>
        <div class="card-body chart-body">
          <div class="chart-wrap"><canvas data-b="powerChart"></canvas></div>
        </div>
        <div class="card-foot">
          <div class="chart-stat"><span>${t('cmd.stat.net')}</span><b data-b="eStatNet">–</b></div>
          <div class="chart-stat"><span>${t('cmd.stat.peakSolar')}</span><b data-b="eStatPeakSolar">–</b></div>
          <div class="chart-stat"><span>${t('cmd.stat.peakLoad')}</span><b data-b="eStatPeakLoad">–</b></div>
        </div>
      </section>
    </div>
  `;

  const $ = (s) => container.querySelector(s);
  const refs = {
    invChip: $('[data-b="invChip"]'),
    invChipText: $('[data-b="invChipText"]'),
    svSolar: $('[data-b="svSolar"]'),
    svPv: $('[data-b="svPv"]'),
    svSolarBar: $('[data-b="svSolarBar"]'),
    svMppt: $('[data-b="svMppt"]'),
    svBattTitle: $('[data-b="svBattTitle"]'),
    svSoc: $('[data-b="svSoc"]'),
    svBattMeta: $('[data-b="svBattMeta"]'),
    svBattFlow: $('[data-b="svBattFlow"]'),
    invBox: $('[data-b="invBox"]'),
    svInvTitle: $('[data-b="svInvTitle"]'),
    svLoad: $('[data-b="svLoad"]'),
    svInvMeta: $('[data-b="svInvMeta"]'),
    svInvState: $('[data-b="svInvState"]'),
    wireSolarA: $('[data-b="wireSolarA"]'),
    wireSolarB: $('[data-b="wireSolarB"]'),
    wireBatt: $('[data-b="wireBatt"]'),
    wireLoad: $('[data-b="wireLoad"]'),
    busLine: $('[data-b="busLine"]'),
    cells: Array.from(container.querySelectorAll('[data-fill]')),
    rulesSub: $('[data-b="rulesSub"]'),
    rulesChip: $('[data-b="rulesChip"]'),
    ruleSlots: $('[data-b="ruleSlots"]'),
    ruleEditor: $('[data-b="ruleEditor"]'),
    rulePresets: $('[data-b="rulePresets"]'),
    presetsBtn: $('[data-b="presetsBtn"]'),
    rulePreview: $('[data-b="rulePreview"]'),
    rulesList: $('[data-b="rulesList"]'),
    whyRules: $('[data-b="whyRules"]'),
    powerChart: $('[data-b="powerChart"]'),
    eStatNet: $('[data-b="eStatNet"]'),
    eStatPeakSolar: $('[data-b="eStatPeakSolar"]'),
    eStatPeakLoad: $('[data-b="eStatPeakLoad"]'),
    flowCanvas: $('[data-b="flowCanvas"]'),
    schematicSvg: $('.schematic-svg'),
  };
  const relayRefs = {};
  for (const key of RELAY_KEYS) {
    relayRefs[key] = {
      row: $(`[data-b="row-${key}"]`),
      watt: $(`[data-b="watt-${key}"]`),
      state: $(`[data-b="state-${key}"]`),
      stub: $(`[data-b="stub-${key}"]`),
      sub: $(`[data-b="row-${key}"] .rr-sub`),
    };
  }

  let lastRulesSig = '';
  let lastPresetsSig = '';
  let lastChartKey = '';
  let lastPreview = null;
  let lastPreviewKey = '';

  function readSpec() {
    const v = (name) => {
      const el = container.querySelector(`[data-f="${name}"]`);
      return el ? el.value : '';
    };
    const conditions = [{ metric: v('metric1'), op: v('op1'), value: Number(v('val1')) }];
    if (v('metric2') && v('metric2') !== 'NONE') {
      conditions.push({ metric: v('metric2'), op: v('op2'), value: Number(v('val2')) });
    }
    return {
      name: v('name'),
      join: v('join'),
      conditions,
      action: {
        type: v('actionType'),
        target: v('target'),
        durationMin: Number(v('duration')),
        severity: v('severity'),
        maxW: Number(v('maxW')),
      },
    };
  }

  function renderPreview() {
    if (!refs.rulePreview) return;
    const key = lastPreview ? `${getLang()}|${lastPreview.msgKey}|${JSON.stringify(lastPreview.params || {})}` : 'none';
    if (key === lastPreviewKey) return;
    lastPreviewKey = key;
    if (!lastPreview) {
      refs.rulePreview.textContent = '';
      refs.rulePreview.className = 'rule-preview';
      return;
    }
    refs.rulePreview.textContent = t(lastPreview.msgKey, lastPreview.params || {});
    refs.rulePreview.className = `rule-preview ${lastPreview.ok ? 'is-ok' : 'is-bad'}`;
  }

  function previewRuleForm() {
    const state = ctx.getState ? ctx.getState() : null;
    if (!state) return;
    const spec = readSpec();
    const res = previewRule(state, seed, spec, 180);
    if (!res.ok) {
      lastPreview = { ok: false, msgKey: 'toast.rule_bad', params: {} };
    } else {
      const totalToggles = Object.values(res.toggles).reduce((a, b) => a + b, 0);
      lastPreview = res.oscillation
        ? { ok: false, msgKey: 'rule.preview.osc', params: { t: totalToggles } }
        : { ok: true, msgKey: 'rule.preview.result', params: { m: res.minutes, f: res.fires, t: totalToggles } };
    }
    renderPreview();
    return lastPreview;
  }

  function submitRule() {
    const state = ctx.getState ? ctx.getState() : null;
    if (!state) return { ok: false, reason: 'bad_spec' };
    const spec = readSpec();
    const built = normalizeCustomSpec(state, spec);
    if (!built.ok) return built;
    const sim = previewRule(state, seed, spec, 120);
    if (sim.ok && sim.oscillation) return { ok: false, reason: 'oscillation' };
    const res = addRule(state, spec);
    if (res.ok) {
      state.settings.ruleEditorOpen = false;
      lastPreview = null;
      lastPreviewKey = '';
    }
    return res;
  }

  function renderRules(state) {
    const rules = state.rules || [];
    const clock = state.clockMin;
    const timed = rules.some((r) => r.runtime && r.runtime.untilClock != null && r.runtime.untilClock > clock);
    const sig = rules
      .map((r) => {
        const rt = r.runtime || {};
        return `${r.id}:${r.enabled ? 1 : 0}:${rt.diverting ? 1 : 0}:${rt.untilClock ?? ''}:${rt.lastFiredClock ?? ''}:${rt.alertLatched ? 1 : 0}`;
      })
      .join('|') + `|${getLang()}|${timed ? clock : ''}`;
    if (sig === lastRulesSig) return;
    lastRulesSig = sig;

    const enabledCount = rules.filter((r) => r.enabled).length;
    refs.rulesSub.textContent = t('energy.rules.sub', { n: enabledCount, total: rules.length });
    refs.rulesChip.textContent = `${enabledCount}/${rules.length}`;
    refs.rulesChip.className = `chip ${enabledCount === rules.length ? 'is-emerald' : 'is-amber'}`;
    const cap = ruleCapacity(state);
    refs.ruleSlots.textContent = t('rule.slots', { n: rules.length, max: cap });
    refs.ruleSlots.className = `chip ${rules.length >= cap ? 'is-amber' : 'is-cyan'}`;

    refs.rulesList.innerHTML = rules
      .map((rule, idx) => {
        const rt = rule.runtime || {};
        const remain = ruleRemainingMin(state, rule);
        const isTimed = rule.enabled && remain > 0;
        const isDiverting = rule.enabled && !!rt.diverting;
        let stateText = t('energy.rules.stateIdle');
        let stateCls = 'rule-state';
        if (!rule.enabled) {
          stateText = t('energy.rules.stateOff');
        } else if (isTimed) {
          stateText = t('energy.rules.timedLeft', { m: remain });
          stateCls = 'rule-state is-timed';
        } else if (isDiverting) {
          stateText = t('energy.rules.stateActive');
          stateCls = 'rule-state is-active';
        }
        const conds = (rule.conditions || [])
          .map((c) => `<span class="rule-tok">${esc(condText(c))}</span>`)
          .join(`<span class="rule-kw join">${esc(rule.join || 'AND')}</span>`);
        const acts = (rule.actions || [])
          .map((a) => `<span class="rule-tok act">${esc(actionText(a))}</span>`)
          .join(' ');
        const live = rule.enabled && (isTimed || isDiverting || rt.alertLatched);
        return `
        <div class="rule-row ${rule.enabled ? '' : 'is-off'} ${live ? 'is-active' : ''}">
          <span class="rule-index">${String(idx + 1).padStart(2, '0')}</span>
          <div>
            <div class="rule-name">${rule.custom ? `<span class="rule-custom-tag">${esc(rule.presetId ? t('rule.presets.tag') : t('rule.editor.custom'))}</span>` : ''}${esc(ruleLabelForId(rule.id, state))}<span class="${stateCls}">${esc(stateText)}</span></div>
            <div class="rule-expr">
              <span class="rule-kw">${esc(t('energy.rules.if'))}</span>${conds}
              <span class="rule-kw then">${esc(t('energy.rules.then'))}</span>${acts}
            </div>
          </div>
          <div class="rule-row-tools">
            ${rule.custom ? `<button class="btn btn-ghost btn-xs rule-del" data-action="delete-rule" data-id="${esc(rule.id)}" aria-label="${esc(t('rule.editor.delete'))} ${esc(ruleLabelForId(rule.id, state))}">✕</button>` : ''}
            <button class="toggle ${rule.enabled ? 'is-on' : ''}" data-action="toggle-rule" data-id="${esc(rule.id)}" aria-label="${esc(ruleLabelForId(rule.id, state))}"></button>
          </div>
        </div>`;
      })
      .join('');
  }

  // S17d: preset library panel — grouped rows with name, plain-language desc, IF → THEN, and ADD/ADDED/SLOTS FULL.
  function renderPresets(state) {
    if (!refs.rulePresets) return;
    const rules = state.rules || [];
    const cap = ruleCapacity(state);
    const sig = `${getLang()}|${rules.map((r) => r.presetId || '').join(',')}|${rules.length}|${cap}`;
    if (sig !== lastPresetsSig) {
      lastPresetsSig = sig;
      const full = rules.length >= cap;
      const head = `<div class="preset-head"><span>${esc(t('rule.presets.title'))}</span><span class="preset-hint">${esc(t('rule.presets.hint'))}</span></div>`;
      const groups = ['power', 'farm', 'cold', 'operator']
        .map((cat) => {
          const list = RULE_PRESETS.filter((p) => p.cat === cat);
          if (!list.length) return '';
          const rows = list
            .map((p) => {
              const added = hasPresetRule(state, p.id);
              const name = t(p.nameKey);
              const conds = p.conditions.map((c) => `<span class="rule-tok">${esc(condText(c))}</span>`).join(` <span class="rule-kw join">${esc(p.join)}</span> `);
              const acts = p.actions.map((a) => `<span class="rule-tok act">${esc(actionText(a))}</span>`).join(' ');
              let ctl;
              if (added) ctl = `<span class="chip is-emerald preset-status">${esc(t('rule.presets.added'))}</span>`;
              else if (full) ctl = `<span class="chip is-amber preset-status">${esc(t('rule.presets.full'))}</span>`;
              else ctl = `<button class="btn btn-cyan btn-xs preset-add" data-action="add-preset" data-id="${esc(p.id)}" aria-label="${esc(t('rule.presets.ariaAdd', { name }))}">${esc(t('rule.presets.add'))}</button>`;
              return `<div class="preset-row" data-preset="${esc(p.id)}"><div class="preset-main"><div class="preset-name">${esc(name)}</div><div class="preset-desc">${esc(t(p.descKey))}</div><div class="rule-expr"><span class="rule-kw">${esc(t('energy.rules.if'))}</span> ${conds} <span class="rule-kw then">${esc(t('energy.rules.then'))}</span> ${acts}</div></div>${ctl}</div>`;
            })
            .join('');
          return `<div class="preset-group" data-cat="${cat}"><div class="preset-cat">${esc(t(`rule.presets.cat.${cat}`))}</div>${rows}</div>`;
        })
        .join('');
      refs.rulePresets.innerHTML = head + groups;
    }
    const open = !!state.settings.presetsOpen;
    refs.rulePresets.hidden = !open;
    if (refs.presetsBtn) {
      refs.presetsBtn.classList.toggle('is-on', open);
      refs.presetsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
  }

  function update(state) {
    const E = state.energy;
    const B = E.battery;
    const inv = E.inverter;
    const C = seed.constants;

    // ── header chip ──
    const chipState = inv.blackout ? 'crimson' : inv.manualOverride ? 'amber' : 'emerald';
    refs.invChip.className = `chip is-${chipState}`;
    refs.invChipText.textContent = inv.blackout
      ? t('energy.blackout')
      : inv.manualOverride
        ? t('energy.overrideOn')
        : t('energy.online');

    // ── solar ──
    refs.svSolar.textContent = `${Math.round(E.solarW)} W`;
    refs.svPv.textContent = `${Math.round(E.pvVoltage)}V · ${E.pvCurrent.toFixed(1)}A`;
    refs.svSolarBar.setAttribute('width', (clamp(E.solarW / C.solarPeakW, 0, 1) * 156).toFixed(1));
    refs.svMppt.textContent = `${Math.round(E.mpptW)} W`;

    // ── battery ──
    refs.svBattTitle.textContent = t('energy.battery', { kwh: C.energyCapacityKwh });
    refs.svSoc.textContent = `${Math.round(B.soc)}%`;
    refs.svSoc.setAttribute('class', `sv-big ${B.soc < 20 ? 'c-crimson' : B.soc < 40 ? 'c-amber' : 'c-emerald'}`);
    const fillCls = B.soc < 20 ? 'cell-fill is-low' : B.soc < 45 ? 'cell-fill is-mid' : 'cell-fill';
    refs.cells.forEach((cell, i) => {
      const f = clamp((B.soc / 100) * 6 - i, 0, 1);
      cell.setAttribute('width', (29 * f).toFixed(1));
      cell.setAttribute('class', fillCls);
    });
    refs.svBattMeta.textContent = t('energy.battMeta', { temp: B.tempC.toFixed(1), soh: Math.round(B.soh) });
    const full = B.soc >= 99.95;
    const flow = inv.blackout
      ? { text: t('energy.blackout'), cls: 'sv-state c-crimson' }
      : full && E.netW >= -5
        ? { text: t('energy.battFloatCurtailed'), cls: 'sv-state c-dim' }
        : E.netW > 5
          ? { text: t('energy.battCharge', { w: Math.round(E.netW) }), cls: 'sv-state c-cyan' }
          : E.netW < -5
            ? { text: t('energy.battDischarge', { w: Math.round(-E.netW) }), cls: 'sv-state c-amber' }
            : { text: t('energy.battFloat'), cls: 'sv-state c-dim' };
    refs.svBattFlow.textContent = flow.text;
    refs.svBattFlow.setAttribute('class', flow.cls);

    // ── inverter ──
    refs.svInvTitle.textContent = t('energy.inverter', { kw: inv.ratingKw });
    refs.svLoad.textContent = `${Math.round(inv.loadW)} W`;
    refs.svInvMeta.textContent = t('energy.invMeta', {
      net: `${E.netW >= 0 ? '+' : ''}${Math.round(E.netW)}W`,
      div: Math.round(inv.diversionW),
    });
    const invStateText = inv.blackout ? t('energy.blackout') : inv.manualOverride ? t('energy.overrideOn') : t('energy.online');
    refs.svInvState.textContent = invStateText;
    refs.svInvState.setAttribute('class', `sv-state ${inv.blackout ? 'c-crimson' : inv.manualOverride ? 'c-amber' : 'c-cyan'}`);
    refs.invBox.setAttribute('class', `node-box n-inv${inv.blackout ? ' is-blackout' : inv.manualOverride ? ' is-override' : ''}`);

    // ── wires ──
    const solarLive = E.mpptW > 5;
    refs.wireSolarA.classList.toggle('is-live', solarLive);
    refs.wireSolarB.classList.toggle('is-live', solarLive);
    refs.wireBatt.classList.toggle('is-live', !inv.blackout && Math.abs(E.netW) > 5);
    refs.wireLoad.classList.toggle('is-live', !inv.blackout && inv.loadW > 0);
    refs.busLine.classList.toggle('is-live', !inv.blackout && inv.loadW > 0);

    // ── relays ──
    const guard = E.relayGuard || {};
    for (const key of RELAY_KEYS) {
      const r = E.relays[key];
      const rr = relayRefs[key];
      if (!r || !rr.row) continue;
      const locked = (guard.lockedUntil?.[key] ?? -1) > state.clockMin;
      const ineffective = r.on && inv.blackout;
      rr.row.classList.toggle('is-on', r.on && !ineffective);
      rr.row.classList.toggle('is-ineffective', r.on && !!inv.blackout);
      rr.row.classList.toggle('is-locked', locked);
      const w = r.on && !inv.blackout ? (key === 'FREEZER' && !state.freezer.cooling ? 0 : r.drawW || r.watts) : 0;
      rr.watt.textContent = `${Math.round(w)}W`;
      rr.state.textContent = locked ? t('energy.relayLocked') : r.on ? t('common.on') : t('common.off');
      rr.stub.classList.toggle('is-live', r.effectiveOn && r.drawW > 0);
      if (key === 'AI_NODE') rr.sub.textContent = relaySub(key, r);
    }

    // ── rules ──
    renderRules(state);
    renderPresets(state);
    if (refs.ruleEditor) refs.ruleEditor.hidden = !state.settings.ruleEditorOpen;
    renderPreview();
    renderWhy(refs.whyRules, 'rules', state, seed);

    // ── chart ──
    const st = chartStats(E.history || []);
    refs.eStatNet.textContent = `${st.netKWh >= 0 ? '+' : ''}${st.netKWh.toFixed(1)} kWh`;
    refs.eStatNet.className = st.netKWh >= 0 ? 'c-emerald' : 'c-amber';
    refs.eStatPeakSolar.textContent = fmtW(st.peakSolar);
    refs.eStatPeakLoad.textContent = fmtW(st.peakLoad);
    const rect = refs.powerChart.getBoundingClientRect();
    const key = `${state.clockMin}|${Math.round(rect.width)}x${Math.round(rect.height)}|${getLang()}`;
    if (rect.width > 40 && key !== lastChartKey) {
      lastChartKey = key;
      drawPowerChart(refs.powerChart, E.history || [], state);
    }
  }

  // S11: power-flow particles over the SVG schematic — main.js only calls frame() for the active tab.
  function frame(state, nowMs) {
    const cv = refs.flowCanvas;
    const svg = refs.schematicSvg;
    if (!cv || !svg) return;
    const cr = cv.getBoundingClientRect();
    if (cr.width < 60 || cr.height < 40) return;
    const sr = svg.getBoundingClientRect();
    const geom = { w: cr.width, h: cr.height, svgW: sr.width, svgH: sr.height, offX: sr.left - cr.left, offY: sr.top - cr.top };
    drawPowerFlow(cv, state, geom, nowMs, getCanvasTheme());
  }

  return { update, submitRule, previewRuleForm, frame };
}
