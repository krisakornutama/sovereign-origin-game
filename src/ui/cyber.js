// src/ui/cyber.js — WAR-ROOM ▸ CYBER DEFENSE view: Sentinel Grid (Canvas 2D), hardening
// controls, live-fire attack range, IDS telemetry and the Web Crypto command bench.
// Every number shown comes from state.cyber / real pipeline verdicts; nothing is faked.

import { t, getLang, cyberEffectText } from '../i18n.js';
import { fmtHM, dayOf } from '../util.js';
import { icon, esc } from './dom.js';
import { drawSentinelGrid } from './sentinel.js';
import { drawCyberDepth } from './cyberDepth.js';
import { animateNumber } from './motion.js';
import {
  CYBER_AI_REVIEW_MIN,
  CYBER_DEFENSES,
  CYBER_PRESET_IDS,
  computeIdsMetrics,
  computePosture,
  presetRaw,
  rateSnapshot,
} from '../cyber.js';
import { cyberRisk, explainBreach, simulateAttack } from '../cyberImpact.js';
import { cyberAiStatus } from '../cyberAi.js';
import { cyberSignalStatus } from '../cyberSignal.js';
import { INCIDENT_ZERO_WAVES } from '../incidentZero.js';

const GRADE_KEY = { A: 'cyber.grade.A', B: 'cyber.grade.B', C: 'cyber.grade.C', D: 'cyber.grade.D', F: 'cyber.grade.F' };
const VERDICT_KEY = { allowed: 'cyber.verdict.allowed', blocked: 'cyber.verdict.blocked', neutralized: 'cyber.verdict.neutralized' };
const KIND_KEY = {
  clean: 'cyber.kind.clean',
  traversal: 'cyber.kind.traversal',
  sqli: 'cyber.kind.sqli',
  xss: 'cyber.kind.xss',
  cmdi: 'cyber.kind.cmdi',
  proto: 'cyber.kind.proto',
  crlf: 'cyber.kind.crlf',
  malformed: 'cyber.kind.malformed',
  forged: 'cyber.kind.forged',
  replay: 'cyber.kind.replay',
  stale: 'cyber.kind.stale',
  signed: 'cyber.kind.signed',
  rate: 'cyber.kind.rate',
  burst: 'cyber.kind.burst',
  sweep: 'cyber.kind.sweep',
};
const KIND_TONE = {
  clean: 'emerald',
  signed: 'emerald',
  sqli: 'crimson',
  xss: 'crimson',
  cmdi: 'crimson',
  proto: 'crimson',
  traversal: 'crimson',
  crlf: 'crimson',
  malformed: 'amber',
  forged: 'amber',
  replay: 'amber',
  stale: 'amber',
  rate: 'amber',
  burst: 'amber',
  sweep: 'cyan',
};
const CODE_KEY = {
  ok: 'cyber.code.ok',
  auth_ok: 'cyber.code.auth_ok',
  parse_malformed: 'cyber.code.parse_malformed',
  parse_bad_encoding: 'cyber.code.parse_bad_encoding',
  parse_oversized: 'cyber.code.parse_oversized',
  rate_limited: 'cyber.code.rate_limited',
  burst_passed: 'cyber.code.burst_passed',
  canonical_traversal: 'cyber.code.canonical_traversal',
  canonical_control: 'cyber.code.canonical_control',
  canonical_bad_encoding: 'cyber.code.canonical_bad_encoding',
  canonical_overlong: 'cyber.code.canonical_overlong',
  waf_sqli: 'cyber.code.waf_sqli',
  waf_xss: 'cyber.code.waf_xss',
  waf_cmdi: 'cyber.code.waf_cmdi',
  waf_traversal: 'cyber.code.waf_traversal',
  waf_proto: 'cyber.code.waf_proto',
  waf_crlf: 'cyber.code.waf_crlf',
  param_bound: 'cyber.code.param_bound',
  auth_missing: 'cyber.code.auth_missing',
  auth_bad_signature: 'cyber.code.auth_bad_signature',
  auth_stale: 'cyber.code.auth_stale',
  auth_replay: 'cyber.code.auth_replay',
  crypto_unavailable: 'cyber.code.crypto_unavailable',
  crypto_bad_input: 'cyber.code.crypto_bad_input',
};
const LAYER_KEY = {
  parse: 'cyber.layer.parse',
  rateLimit: 'cyber.layer.rateLimit',
  canonical: 'cyber.layer.canonical',
  waf: 'cyber.layer.waf',
  param: 'cyber.layer.param',
  hmac: 'cyber.layer.hmac',
  origin: 'cyber.layer.origin',
};
const LAYER_STATUS_KEY = {
  pending: 'cyber.status.pending',
  pass: 'cyber.status.pass',
  block: 'cyber.status.block',
  neutralize: 'cyber.status.neutralize',
  off: 'cyber.status.off',
  skip: 'cyber.status.skip',
  na: 'cyber.status.na',
};
const DEFENSE_NAME_KEY = {
  waf: 'cyber.defenseName.waf',
  canonical: 'cyber.defenseName.canonical',
  param: 'cyber.defenseName.param',
  rateLimit: 'cyber.defenseName.rateLimit',
  hmac: 'cyber.defenseName.hmac',
};
const DEFENSE_EFFECT_KEY = {
  waf: 'cyber.defenseEffect.waf',
  canonical: 'cyber.defenseEffect.canonical',
  param: 'cyber.defenseEffect.param',
  rateLimit: 'cyber.defenseEffect.rateLimit',
  hmac: 'cyber.defenseEffect.hmac',
};
const PRESET_KEY = {
  clean: 'cyber.preset.clean',
  traversal: 'cyber.preset.traversal',
  sqli: 'cyber.preset.sqli',
  xss: 'cyber.preset.xss',
  cmdi: 'cyber.preset.cmdi',
  proto: 'cyber.preset.proto',
  forged: 'cyber.preset.forged',
  burst: 'cyber.preset.burst',
};

function gradeTone(score) {
  if (score >= 90) return 'emerald';
  if (score >= 65) return 'cyan';
  if (score >= 45) return 'amber';
  return 'crimson';
}

const WAVE_NAME = {
  traversal: 'cyber.kind.traversal',
  sqli: 'cyber.kind.sqli',
  forged: 'cyber.kind.forged',
  burst: 'cyber.kind.burst',
};

function renderIncidentWaves(def, inc) {
  const done = inc && (inc.status === 'won' || inc.status === 'lost') && inc.result && Array.isArray(inc.result.waves);
  return INCIDENT_ZERO_WAVES.map((w) => {
    let stopped;
    if (done) {
      const row = inc.result.waves.find((r) => r.attackId === w.attackId);
      stopped = row ? !!row.blocked : false;
    } else {
      const v = simulateAttack(def, w.attackId);
      stopped = !v || !v.breach;
    }
    const name = t(WAVE_NAME[w.attackId] || 'cyber.kind.clean');
    const st = t(stopped ? 'incident.waveBlocked' : 'incident.waveBreach');
    return `<span class="incident-wave ${stopped ? 'is-ok' : 'is-bad'}" title="${esc(name)} · ${esc(st)}"><i></i>${esc(name)}<b>${esc(st)}</b></span>`;
  }).join('');
}

const tKey = (map, id, fallback) => t(map[id] || fallback);
const pct = (v) => `${(Math.max(0, Math.min(1, Number(v) || 0)) * 100).toFixed(1)}%`;
const pad3 = (n) => String(Math.max(0, Math.trunc(Number(n) || 0))).padStart(3, '0');

function renderFireResult(res) {
  if (!res) {
    return `<div class="fire-empty">${icon('shield')}<span>${esc(t('cyber.fire.empty'))}</span></div>`;
  }
  const tone = res.verdict === 'blocked' ? 'crimson' : res.verdict === 'neutralized' ? 'amber' : 'emerald';
  const kind = KIND_KEY[res.kind] ? t(KIND_KEY[res.kind]) : String(res.kind || '');
  const codeKey = CODE_KEY[res.code] ? t(CODE_KEY[res.code]) : String(res.code || '');
  const layers = (Array.isArray(res.layers) ? res.layers : [])
    .map((l) => {
      const label = tKey(LAYER_KEY, l.id, 'cyber.layer.parse');
      const st = LAYER_STATUS_KEY[l.status] ? t(LAYER_STATUS_KEY[l.status]) : String(l.status || '');
      return `<span class="layer-pill st-${esc(l.status)}" title="${esc(label)} · ${esc(st)}"><i></i>${esc(label)}<b>${esc(st)}</b></span>`;
    })
    .join('<span class="layer-sep">›</span>');
  const impact = res.breached && res.effect
    ? `<div class="fr-impact">${icon('shield')}<span>${esc(t('cyber.impact.fire', { effect: cyberEffectText(res.effect) }))}</span></div>`
    : '';
  const extra = res.burst
    ? t('cyber.fire.burstLine', {
        passed: res.burst.passed,
        total: res.burst.total,
        blocked: res.burst.blocked,
        limited: res.burst.rateLimited,
      })
    : t('cyber.fire.layerAt', {
        layer: tKey(LAYER_KEY, res.layer, 'cyber.layer.origin'),
        path: res.canonicalPath || '—',
      });
  return `
    <div class="fr-top">
      <span class="verdict-badge is-${tone}">${esc(tKey(VERDICT_KEY, res.verdict, 'cyber.verdict.allowed'))}</span>
      <span class="fr-code mono">${esc(res.code)}</span>
      <span class="chip fr-kind tone-${KIND_TONE[res.kind] || 'cyan'}">${esc(kind)}</span>
      <span class="fr-ms mono">${esc(String(res.elapsedMs ?? 0))} ms</span>
    </div>
    <div class="fr-reason" title="${esc(codeKey)}">${esc(codeKey)}</div>
    ${impact}
    <div class="fr-extra mono" title="${esc(extra)}">${esc(extra)}</div>
    <div class="fr-chain">${layers}</div>`;
}

function renderFireFeed(incidents) {
  if (!incidents.length) return '';
  return incidents
    .slice(0, 14)
    .map((inc) => {
      const tone = inc.verdict === 'blocked' ? 'crimson' : inc.verdict === 'neutralized' ? 'amber' : 'emerald';
      return `<div class="feed-row">
        <span class="fr-seq mono">#${pad3(inc.seq)}</span>
        <span class="fr-fkind tone-${KIND_TONE[inc.kind] || 'cyan'}">${esc(tKey(KIND_KEY, inc.kind, 'cyber.kind.clean'))}</span>
        <span class="fr-method mono">${esc(inc.method || '—')}</span>
        <span class="fr-path mono" title="${esc(inc.path)}">${esc(inc.path)}</span>
        <span class="fr-status mono c-${tone}">${esc(String(inc.status))}</span>
        <span class="fr-time mono">${esc(fmtHM(inc.atClock))}</span>
      </div>`;
    })
    .join('');
}

export function createCyber(container, ctx) {
  const defRows = CYBER_DEFENSES.map((id) => {
    const name = t(DEFENSE_NAME_KEY[id]);
    const effect = t(DEFENSE_EFFECT_KEY[id]);
    return `
      <div class="defense-row" data-b="def-${id}">
        <button type="button" class="toggle is-on" role="switch" aria-checked="true" aria-label="${esc(name)}" data-action="cyber-toggle" data-id="${id}" data-b="toggle-${id}"></button>
        <div class="defense-text" title="${esc(effect)}">
          <b>${esc(name)}</b>
          <span>${esc(effect)}</span>
        </div>
        <span class="defense-state mono is-on" data-b="defState-${id}">${esc(t('cyber.state.on'))}</span>
      </div>`;
  }).join('');

  container.innerHTML = `
    <canvas class="cyber-depth" data-b="cyberDepth" aria-hidden="true"></canvas>
    <div class="breach-explainer hidden" data-b="breachExplain" role="status" aria-live="polite">
      <span class="bx-ico">${icon('shield')}</span>
      <div class="bx-main">
        <div class="bx-title" data-b="bxTitle"></div>
        <div class="bx-text" data-b="bxText"></div>
      </div>
      <div class="bx-actions">
        <button type="button" class="btn btn-cyan btn-xs" data-b="bxFix"></button>
        <button type="button" class="btn btn-ghost btn-xs" data-b="bxDismiss"></button>
      </div>
    </div>
    <div class="cyber-hero">
      <section class="card sentinel-card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${esc(t('cyber.sentinel.title'))}</div>
            <div class="card-sub">${esc(t('cyber.sentinel.sub'))}</div>
          </div>
          <div class="card-tools">
            <span class="chip is-cyan is-pulse" data-b="threatChip"><span class="dot"></span><span data-b="threatText">–</span></span>
            <span class="cyber-head-ico">${icon('radar')}</span>
          </div>
        </div>
        <div class="sentinel-wrap">
          <canvas data-b="sentinel"></canvas>
          <div class="sentinel-scan"></div>
          <div class="sentinel-vignette"></div>
          <span class="sentinel-corner tl"></span><span class="sentinel-corner tr"></span>
          <span class="sentinel-corner bl"></span><span class="sentinel-corner br"></span>
          <div class="sentinel-hud tl"><span>${esc(t('cyber.sentinel.hud'))}</span></div>
          <div class="sentinel-hud tr"><span>${esc(t('cyber.posture.score'))}</span><b data-b="hudScore">–</b></div>
          <div class="sentinel-hud bl" data-b="hudCounters">–</div>
          <div class="sentinel-hud br" data-b="hudRate">–</div>
        </div>
      </section>

      <section class="card posture-card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${esc(t('cyber.posture.title'))}</div>
            <div class="card-sub">${esc(t('cyber.posture.sub'))}</div>
          </div>
          <div class="card-tools">
            <span class="chip is-cyan" data-b="activeChip">–</span>
            <span class="chip is-emerald" data-b="postureChip">–</span>
            <span class="chip" data-b="breachChip">–</span>
          </div>
        </div>
        <div class="card-body posture-body">
          <div class="posture-top">
            <div class="posture-grade is-emerald" data-b="postureGrade">A</div>
            <div class="posture-meta">
              <div class="posture-score">
                <b data-b="postureScore">100</b><span class="posture-max">/100</span>
                <i class="posture-state" data-b="postureState">–</i>
              </div>
              <div class="bar"><div class="bar-fill is-emerald" data-b="postureBar" style="width: 100%"></div></div>
            </div>
          </div>
          <div class="posture-list">${defRows}</div>
          <div class="posture-actions">
            <button type="button" class="btn btn-cyan btn-xs" data-action="cyber-enable-all" data-b="enableAllBtn">${esc(t('cyber.defense.enableAll'))}</button>
          </div>
          <div class="impact-line mono" data-b="impactLine">–</div>
        </div>
      </section>
    </div>

    <div class="cyber-row">
      <section class="card fire-card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${esc(t('cyber.fire.title'))}</div>
            <div class="card-sub">${esc(t('cyber.fire.sub'))}</div>
          </div>
          <div class="card-tools">
            <span class="chip" data-b="rateChip">RATE 0/5</span>
            <span class="cyber-head-ico">${icon('terminal')}</span>
          </div>
        </div>
        <div class="card-body fire-body">
          <div class="incident-strip hidden" data-b="incidentStrip">
            <div class="incident-row">
              <span class="incident-tag" data-b="incidentTag">${esc(t('incident.zero'))}</span>
              <span class="incident-text" data-b="incidentText">–</span>
              <span class="incident-clock mono" data-b="incidentClock">–</span>
              <button type="button" class="btn btn-sm incident-go" data-action="incident-intercept" data-b="incidentGo">${esc(t('incident.go'))}</button>
              <button type="button" class="btn btn-ghost btn-sm incident-skip" data-action="incident-skip" data-b="incidentSkip">${esc(t('incident.skip'))}</button>
            </div>
            <div class="incident-waves" data-b="incidentWaves"></div>
          </div>
          <div class="preset-row">
            ${CYBER_PRESET_IDS.map(
              (id) =>
                `<button type="button" class="cyber-pbtn${id === 'clean' ? ' is-active' : ''}" data-action="cyber-preset" data-id="${id}">${esc(t(PRESET_KEY[id]))}</button>`
            ).join('')}
          </div>
          <textarea class="cyber-raw mono" data-input="cyber-raw" rows="3" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="${esc(t('cyber.fire.rawLabel'))}">${esc(presetRaw('clean'))}</textarea>
          <div class="fire-actions">
            <button type="button" class="btn btn-cyan btn-sm" data-action="cyber-send">${icon('energy')}${esc(t('cyber.fire.send'))}</button>
            <button type="button" class="btn btn-sm" data-action="cyber-burst">${icon('activity')}${esc(t('cyber.fire.burst'))}</button>
            <button type="button" class="btn btn-ghost btn-sm fire-reset" data-action="cyber-reset-rate">${esc(t('cyber.fire.resetRate'))}</button>
          </div>
          <div class="fire-note" title="${esc(t('cyber.fire.note'))}">${esc(t('cyber.fire.note'))}</div>
          <div class="fire-result" data-b="fireResult"></div>
          <div class="cyber-feed" data-b="fireFeed"></div>
        </div>
      </section>

      <section class="card ids-card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${esc(t('cyber.ids.title'))}</div>
            <div class="card-sub">${esc(t('cyber.ids.sub'))}</div>
          </div>
          <div class="card-tools">
            <span class="chip" data-b="idsSweepChip">SWEEPS 0</span>
            <span class="cyber-head-ico">${icon('radar')}</span>
          </div>
        </div>
        <div class="card-body ids-body">
          <div class="ids-metrics" data-b="idsMetrics"></div>
          <div class="ids-matrix" data-b="idsMatrix"></div>
          <div class="ids-actions">
            <button type="button" class="btn btn-cyan btn-sm" data-action="cyber-sweep">${icon('radar')}${esc(t('cyber.ids.sweep'))}</button>
            <span class="ids-sweep-info mono" data-b="idsSweepInfo"></span>
          </div>
          <div class="ids-feed" data-b="idsFeed"></div>
        </div>
      </section>

      <section class="card crypto-card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${esc(t('cyber.crypto.title'))}</div>
            <div class="card-sub">${esc(t('cyber.crypto.sub'))}</div>
          </div>
          <div class="card-tools">
            <span class="cyber-head-ico">${icon('key')}</span>
          </div>
        </div>
        <div class="card-body crypto-body">
          <div class="crypto-sec">
            <div class="crypto-sec-head">
              <span class="crypto-sec-title">${esc(t('cyber.crypto.sealTitle'))}</span>
              <span class="crypto-sec-hint" title="${esc(t('cyber.crypto.sealHint'))}">${esc(t('cyber.crypto.sealHint'))}</span>
            </div>
            <div class="crypto-inputs">
              <input class="cyber-input mono" data-input="cyber-pass" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="sovereign-origin" placeholder="${esc(t('cyber.crypto.passPh'))}" aria-label="${esc(t('cyber.crypto.passPh'))}" />
              <input class="cyber-input mono" data-input="cyber-msg" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="cold-chain:sealed:4.0C" placeholder="${esc(t('cyber.crypto.msgPh'))}" aria-label="${esc(t('cyber.crypto.msgPh'))}" />
              <button type="button" class="btn btn-sm crypto-run" data-action="cyber-run-lab">${icon('lock')}${esc(t('cyber.crypto.run'))}</button>
            </div>
            <div class="crypto-badges" data-b="labBadges"></div>
            <div class="crypto-out" data-b="labOut"></div>
          </div>

          <div class="crypto-sec">
            <div class="crypto-sec-head">
              <span class="crypto-sec-title">${esc(t('cyber.cmd.title'))}</span>
              <span class="crypto-sec-hint" title="${esc(t('cyber.cmd.hint'))}">${esc(t('cyber.cmd.hint'))}</span>
            </div>
            <div class="crypto-inputs cmd">
              <input class="cyber-input mono" data-input="cyber-cmd" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="RELAY_FREEZER_ON" placeholder="${esc(t('cyber.cmd.ph'))}" aria-label="${esc(t('cyber.cmd.ph'))}" />
              <button type="button" class="btn btn-sm crypto-run" data-action="cyber-sign">${icon('key')}${esc(t('cyber.cmd.sign'))}</button>
            </div>
            <div class="cmd-actions">
              <button type="button" class="btn btn-cyan btn-sm" data-action="cyber-send-signed" disabled>${esc(t('cyber.cmd.send'))}</button>
              <button type="button" class="btn btn-sm" data-action="cyber-tamper" disabled>${esc(t('cyber.cmd.tamper'))}</button>
              <button type="button" class="btn btn-sm" data-action="cyber-replay" disabled>${esc(t('cyber.cmd.replay'))}</button>
            </div>
            <div class="crypto-out" data-b="cmdOut"></div>
            <div class="crypto-secret" data-b="cmdSecret">${esc(t('cyber.cmd.secretNote'))}</div>
          </div>

          <div class="crypto-sec cyber-ai" data-b="aiStrip" aria-label="${esc(t('cyber.ai.aria'))}">
            <div class="ai-head">
              <span class="crypto-sec-title ai-title"><span class="ai-ico">${icon('cpu')}</span>${esc(t('cyber.ai.title'))}</span>
              <span class="ai-modechip is-manual" data-b="aiModeChip">–</span>
              <div class="ai-seg" role="group" aria-label="${esc(t('cyber.ai.modeAria'))}">
                <button type="button" class="ai-seg-btn" data-action="cyber-ai-mode" data-mode="manual" data-b="aiManual" aria-pressed="true">${esc(t('cyber.ai.manual'))}</button>
                <button type="button" class="ai-seg-btn" data-action="cyber-ai-mode" data-mode="auto" data-b="aiAuto" aria-pressed="false">${esc(t('cyber.ai.auto'))}</button>
              </div>
            </div>
            <div class="ai-status" data-b="aiStatus" role="status" aria-live="polite">–</div>
            <div class="ai-actions">
              <span class="ai-signal mono" data-b="aiSignal" role="status" aria-label="${esc(t('cyber.signal.label'))}"></span>
              <button type="button" class="btn btn-xs ai-override" data-action="cyber-ai-override" data-b="aiOverride" title="${esc(t('cyber.ai.overrideHint'))}" disabled>${esc(t('cyber.ai.override'))}</button>
            </div>
            <div class="ai-log" data-b="aiLog" role="log" aria-label="${esc(t('cyber.ai.logTitle'))}"></div>
          </div>
        </div>
      </section>
    </div>`;

  const $ = (s) => container.querySelector(s);
  const refs = {
    breachExplain: $('[data-b="breachExplain"]'),
    bxTitle: $('[data-b="bxTitle"]'),
    bxText: $('[data-b="bxText"]'),
    bxFix: $('[data-b="bxFix"]'),
    bxDismiss: $('[data-b="bxDismiss"]'),
    aiStrip: $('[data-b="aiStrip"]'),
    aiModeChip: $('[data-b="aiModeChip"]'),
    aiManual: $('[data-b="aiManual"]'),
    aiAuto: $('[data-b="aiAuto"]'),
    aiStatus: $('[data-b="aiStatus"]'),
    aiSignal: $('[data-b="aiSignal"]'),
    aiOverride: $('[data-b="aiOverride"]'),
    aiLog: $('[data-b="aiLog"]'),
    threatChip: $('[data-b="threatChip"]'),
    threatText: $('[data-b="threatText"]'),
    sentinel: $('[data-b="sentinel"]'),
    depth: $('[data-b="cyberDepth"]'),
    hudScore: $('[data-b="hudScore"]'),
    hudCounters: $('[data-b="hudCounters"]'),
    hudRate: $('[data-b="hudRate"]'),
    postureGrade: $('[data-b="postureGrade"]'),
    postureScore: $('[data-b="postureScore"]'),
    postureBar: $('[data-b="postureBar"]'),
    postureState: $('[data-b="postureState"]'),
    postureChip: $('[data-b="postureChip"]'),
    activeChip: $('[data-b="activeChip"]'),
    breachChip: $('[data-b="breachChip"]'),
    impactLine: $('[data-b="impactLine"]'),
    enableAllBtn: $('[data-b="enableAllBtn"]'),
    incidentStrip: $('[data-b="incidentStrip"]'),
    incidentText: $('[data-b="incidentText"]'),
    incidentClock: $('[data-b="incidentClock"]'),
    incidentWaves: $('[data-b="incidentWaves"]'),
    incidentGo: $('[data-b="incidentGo"]'),
    incidentSkip: $('[data-b="incidentSkip"]'),
    defs: {},
    rateChip: $('[data-b="rateChip"]'),
    fireResult: $('[data-b="fireResult"]'),
    fireFeed: $('[data-b="fireFeed"]'),
    idsSweepChip: $('[data-b="idsSweepChip"]'),
    idsMetrics: $('[data-b="idsMetrics"]'),
    idsMatrix: $('[data-b="idsMatrix"]'),
    idsSweepInfo: $('[data-b="idsSweepInfo"]'),
    idsFeed: $('[data-b="idsFeed"]'),
    labBadges: $('[data-b="labBadges"]'),
    labOut: $('[data-b="labOut"]'),
    cmdOut: $('[data-b="cmdOut"]'),
    btnSendSigned: $('[data-action="cyber-send-signed"]'),
    btnTamper: $('[data-action="cyber-tamper"]'),
    btnReplay: $('[data-action="cyber-replay"]'),
  };
  for (const id of CYBER_DEFENSES) {
    refs.defs[id] = {
      row: $(`[data-b="def-${id}"]`),
      toggle: $(`[data-b="toggle-${id}"]`),
      state: $(`[data-b="defState-${id}"]`),
    };
  }

  let lastSig = {};
  const once = (name, sig, fn) => {
    if (lastSig[name] === sig) return;
    lastSig[name] = sig;
    fn();
  };
  let canvasModel = null;

  // S15a: inline breach explainer ("why did this attack get through?"). Local dismiss only;
  // a newer breach gets a new key and re-opens the strip. Nothing here changes game state.
  let latestState = null;
  let explainNow = null;
  let dismissedBreachKey = null;
  const breachKey = (ex) => (ex ? `${ex.attackId}:${ex.atClock}:${ex.seq ?? 0}` : null);
  const layerNames = (ids) => (ids || []).map((id) => tKey(LAYER_KEY, id, 'cyber.layer.origin')).join(' + ');
  function renderExplain() {
    const ex = explainNow;
    const key = breachKey(ex);
    const show = !!(ex && ex.missing.length > 0 && key !== dismissedBreachKey);
    refs.breachExplain.classList.toggle('hidden', !show);
    if (refs.breachExplain.parentElement) refs.breachExplain.parentElement.classList.toggle('has-breach', show);
    if (!show) return;
    const attack = KIND_KEY[ex.attackId] ? t(KIND_KEY[ex.attackId]) : String(ex.attackId || '');
    const layers = layerNames(ex.missing);
    const time = ex.atClock != null ? fmtHM(ex.atClock) : '—';
    refs.bxTitle.textContent = `${t('cyber.explain.title')} · ${attack} · ${t('cyber.explain.time', { time })}`;
    refs.bxText.textContent = `${t(ex.source === 'bench' ? 'cyber.explain.bench' : 'cyber.explain.auto')} ${t('cyber.explain.why', {
      layers,
      attack,
      effect: cyberEffectText(ex.effect),
    })}`;
    refs.bxFix.textContent = t('cyber.explain.fix', { layers });
    refs.bxDismiss.textContent = t('cyber.explain.dismiss');
  }
  refs.bxFix.addEventListener('click', () => {
    if (!explainNow || !explainNow.missing.length) return;
    if (ctx.actions && typeof ctx.actions.cyberEnableFixes === 'function') {
      ctx.actions.cyberEnableFixes(explainNow.attackId);
    }
    // hide right away even if the parent update loop is throttled
    explainNow = null;
    renderExplain();
  });
  refs.bxDismiss.addEventListener('click', () => {
    if (!explainNow) return;
    dismissedBreachKey = breachKey(explainNow);
    renderExplain();
  });

  // S15e: Cyber AI monitor strip (MANUAL / AUTO + plain-language decision log). Read-only.
  function kindName(id) {
    return KIND_KEY[id] ? t(KIND_KEY[id]) : String(id || '—');
  }
  function aiLogRow(d) {
    const tag = t(`cyber.ai.tag.${d.kind}`);
    const layers = layerNames(d.layers) || '—';
    let key = `cyber.ai.row.${d.kind}`;
    if (d.kind === 'override' && !d.layers.length) key = 'cyber.ai.row.overrideNone';
    const text = t(key, { layers, min: CYBER_AI_REVIEW_MIN });
    return { tag, text, attack: d.attackId ? kindName(d.attackId) : '' };
  }
  function renderAi(state) {
    const st = cyberAiStatus(state);
    const isAuto = st.mode === 'auto';
    const pending = st.pending;
    let statusKey = 'cyber.ai.statusManual';
    let statusParams = {};
    if (isAuto && pending) {
      statusKey = 'cyber.ai.statusPending';
      statusParams = { attack: kindName(pending.attackId), layers: layerNames(pending.layers) || '—', min: pending.remainingMin };
    } else if (isAuto && st.lastFix) {
      statusKey = 'cyber.ai.statusFixed';
      statusParams = { layers: layerNames(st.lastFix.layers) || '—' };
    } else if (isAuto) {
      statusKey = 'cyber.ai.statusAuto';
      statusParams = { min: CYBER_AI_REVIEW_MIN };
    }
    const status = t(statusKey, statusParams);
    refs.aiStrip.classList.toggle('is-auto', isAuto);
    refs.aiStrip.classList.toggle('is-pending', !!(isAuto && pending));
    const [chipText, chipCls] = !isAuto
      ? [t('cyber.ai.chipManual'), 'is-manual']
      : pending
        ? [t('cyber.ai.chipPending', { min: pending.remainingMin }), 'is-pending']
        : [t('cyber.ai.chipAuto'), 'is-auto'];
    refs.aiModeChip.textContent = chipText;
    refs.aiModeChip.className = `ai-modechip ${chipCls}`;
    refs.aiManual.setAttribute('aria-pressed', isAuto ? 'false' : 'true');
    refs.aiAuto.setAttribute('aria-pressed', isAuto ? 'true' : 'false');
    refs.aiManual.classList.toggle('is-active', !isAuto);
    refs.aiAuto.classList.toggle('is-active', isAuto);
    refs.aiStatus.textContent = status;
    refs.aiStatus.title = status;
    const canOverride = isAuto && (!!pending || !!st.lastFix);
    refs.aiOverride.disabled = !canOverride;
    refs.aiOverride.classList.toggle('is-armed', canOverride);
    refs.aiLog.innerHTML = st.decisions.length
      ? st.decisions
          .map((d) => {
            const row = aiLogRow(d);
            const full = `${fmtHM(d.atClock)} · ${row.tag}${row.attack ? ` · ${row.attack}` : ''} · ${row.text}`;
            return `<div class="ai-log-item is-${d.kind}" title="${esc(full)}"><i class="mono">${esc(fmtHM(d.atClock))}</i><b>${esc(row.tag)}</b>${
              row.attack ? `<em>${esc(row.attack)}</em>` : ''
            }<span>${esc(row.text)}</span></div>`;
          })
          .join('')
      : `<span class="ai-log-empty">${esc(t('cyber.ai.logEmpty'))}</span>`;
  }

  // S23: AI SIGNAL — one observer line in the OVERRIDE row (no extra strip height).
  function renderSignal(state) {
    if (!refs.aiSignal) return;
    const sig = cyberSignalStatus(state);
    const lang = getLang();
    const key = `${lang}|${sig.blocked}|${sig.breaches}|${sig.nearMiss}|${sig.topCause || ''}|${sig.topNearMiss || ''}`;
    once('aiSignal', key, () => {
      const line = t('cyber.signal.line', { blocked: sig.blocked, breaches: sig.breaches, near: sig.nearMiss });
      refs.aiSignal.textContent = line;
      const cause = sig.topCause
        ? t('cyber.signal.tipCause', { attack: kindName(sig.topCause) })
        : t('cyber.signal.tipCalm');
      const tip = t('cyber.signal.tip', { blocked: sig.blocked, breaches: sig.breaches, near: sig.nearMiss, cause });
      refs.aiSignal.title = tip;
      refs.aiSignal.classList.toggle('is-alarm', sig.breaches > 0);
    });
  }

  function renderIds(cyber) {
    const m = computeIdsMetrics(cyber.defenses);
    const tiles = [
      ['cyber.ids.metricPrecision', m.precision],
      ['cyber.ids.metricRecall', m.recall],
      ['cyber.ids.metricF1', m.f1],
      ['cyber.ids.metricFpr', m.fpr],
      ['cyber.ids.metricAccuracy', m.accuracy],
    ];
    refs.idsMetrics.innerHTML = tiles
      .map(([k, v], i) => {
        const tone = i === 3 ? (v <= 0.05 ? 'emerald' : v <= 0.2 ? 'amber' : 'crimson') : v >= 0.9 ? 'emerald' : v >= 0.7 ? 'amber' : 'crimson';
        return `<div class="ids-tile is-${tone}"><span>${esc(t(k))}</span><b>${pct(v)}</b></div>`;
      })
      .join('');
    refs.idsMatrix.innerHTML = `
      <div class="ids-cell is-tp" title="${esc(t('cyber.ids.tpHint'))}"><b>${m.tp}</b><span>${esc(t('cyber.ids.tp'))}</span></div>
      <div class="ids-cell is-fp" title="${esc(t('cyber.ids.fpHint'))}"><b>${m.fp}</b><span>${esc(t('cyber.ids.fp'))}</span></div>
      <div class="ids-cell is-fn" title="${esc(t('cyber.ids.fnHint'))}"><b>${m.fn}</b><span>${esc(t('cyber.ids.fn'))}</span></div>
      <div class="ids-cell is-tn" title="${esc(t('cyber.ids.tnHint'))}"><b>${m.tn}</b><span>${esc(t('cyber.ids.tn'))}</span></div>`;
    const sweeps = cyber.counters.sweeps || 0;
    refs.idsSweepChip.textContent = t('cyber.ids.sweepsChip', { n: sweeps });
    refs.idsSweepChip.className = `chip ${sweeps > 0 ? 'is-cyan' : ''}`;
    const sw = cyber.lastSweep;
    refs.idsSweepInfo.textContent = sw ? t('cyber.ids.lastSweep', { time: fmtHM(sw.atClock) }) : t('cyber.ids.neverSwept');
    refs.idsSweepInfo.title = t('cyber.ids.note', { total: m.total, tp: m.tp, fp: m.fp, fn: m.fn, tn: m.tn });
    refs.idsFeed.innerHTML = m.rows
      .map((r) => {
        const attack = r.label === 'attack';
        const outcome = attack ? (r.detected ? 'tp' : 'fn') : r.detected ? 'fp' : 'tn';
        const kind = r.detected && r.hit ? r.hit : r.kind;
        return `<div class="id-row is-${outcome} ${attack ? 'attack' : 'benign'}">
          <span class="id-id">${esc(r.id)}</span>
          <span class="id-label">${esc(t(attack ? 'cyber.ids.attack' : 'cyber.ids.benign'))}</span>
          <span class="id-kind">${esc(tKey(KIND_KEY, kind, 'cyber.kind.clean'))}</span>
          <span class="id-out">${outcome.toUpperCase()}</span>
        </div>`;
      })
      .join('');
  }

  function renderLab(lab) {
    if (!lab || !lab.derivedHex) {
      refs.labBadges.innerHTML = '';
      refs.labOut.innerHTML = `<div class="crypto-empty">${icon('lock')}<span>${esc(t('cyber.crypto.empty'))}</span></div>`;
      return;
    }
    refs.labBadges.innerHTML = `
      <span class="crypto-badge ${lab.decryptOk ? 'is-ok' : 'is-bad'}">${lab.decryptOk ? '✓' : '✕'} ${esc(t('cyber.crypto.ok'))}</span>
      <span class="crypto-badge ${lab.tamperRejected ? 'is-ok' : 'is-bad'}">${lab.tamperRejected ? '✓' : '✕'} ${esc(t('cyber.crypto.tamper'))}</span>
      <span class="crypto-badge is-dim">PBKDF2 ${lab.iterations.toLocaleString('en-US')} · ${esc(t('cyber.crypto.ms', { ms: lab.elapsedMs }))}</span>`;
    const rows = [
      [t('cyber.crypto.lblKey'), `<b>${esc(lab.derivedHex)}</b>`],
      [t('cyber.crypto.lblSaltIv'), `${esc(lab.saltHex)} · ${esc(lab.ivHex)}`],
      [t('cyber.crypto.lblCtTag'), `${esc(lab.cipherHex)} · ${esc(lab.tagHex)}`],
      [t('cyber.crypto.lblFp'), esc(lab.fingerprintHex)],
    ];
    refs.labOut.innerHTML = rows
      .map(([k, v]) => `<div class="co-row"><span class="co-k">${esc(k)}</span><span class="co-v">${v}</span></div>`)
      .join('');
  }

  function renderCmd(cmd, nonces, hmacOn) {
    if (!cmd) return `<div class="crypto-empty">${icon('key')}<span>${esc(t('cyber.cmd.empty'))}</span></div>`;
    const rows = [
      [t('cyber.cmd.lblNonce'), `${esc(cmd.nonce)} · ${esc(t('cyber.cmd.lblTs'))} ${esc(String(cmd.ts))}`],
      [t('cyber.cmd.lblBody'), esc(cmd.body)],
      [t('cyber.cmd.lblSig'), `<b>${esc(cmd.sig)}</b>`],
      [t('cyber.cmd.lblCache'), esc(t('cyber.cmd.cache', { n: nonces, state: t(hmacOn ? 'cyber.state.on' : 'cyber.state.off') }))],
    ];
    return rows.map(([k, v]) => `<div class="co-row"><span class="co-k">${esc(k)}</span><span class="co-v">${v}</span></div>`).join('');
  }

  function update(state) {
    latestState = state;
    const cyber = state.cyber;
    const def = cyber.defenses || {};
    const lang = getLang();
    const posture = computePosture(def);
    const tone = gradeTone(posture.score);
    const gradeKey = GRADE_KEY[posture.grade] || GRADE_KEY.F;
    const defSig = CYBER_DEFENSES.map((id) => (def[id] ? '1' : '0')).join('');
    const c = cyber.counters;

    // ── posture + hardening rows ──
    once('posture', `${lang}|${defSig}|${posture.score}`, () => {
      refs.postureGrade.textContent = posture.grade;
      refs.postureGrade.className = `posture-grade is-${tone}`;
      animateNumber(refs.postureScore, posture.score, (v) => String(Math.round(v)));
      refs.postureBar.style.width = `${posture.score}%`;
      refs.postureBar.className = `bar-fill is-${tone}`;
      refs.postureState.textContent = t('cyber.posture.active', { active: posture.active, total: posture.total });
      refs.postureChip.textContent = t(gradeKey);
      refs.postureChip.className = `chip is-${tone}`;
      refs.activeChip.textContent = `${posture.active}/${posture.total}`;
      refs.threatText.textContent = t(gradeKey);
      refs.threatChip.className = `chip is-${tone}${posture.score >= 90 ? ' is-pulse' : ''}`;
      for (const id of CYBER_DEFENSES) {
        const on = !!def[id];
        const r = refs.defs[id];
        r.row.classList.toggle('is-off', !on);
        r.toggle.classList.toggle('is-on', on);
        r.toggle.setAttribute('aria-checked', on ? 'true' : 'false');
        r.state.textContent = t(on ? 'cyber.state.on' : 'cyber.state.off');
        r.state.className = `defense-state mono ${on ? 'is-on' : 'is-off'}`;
      }
      if (refs.enableAllBtn) {
        const allOn = posture.active >= posture.total;
        refs.enableAllBtn.disabled = allOn;
        refs.enableAllBtn.classList.toggle('is-disabled', allOn);
        refs.enableAllBtn.textContent = t(allOn ? 'cyber.defense.allOn' : 'cyber.defense.enableAll');
      }
    });

    // ── S5: real game impact of the cyber defense (blocked / breached / risk + last event) ──
    const th = cyber.threat || { blocked: 0, breaches: 0, log: [], loss: { kcal: 0, waterL: 0, socPct: 0 } };
    const risk = cyberRisk(def);
    const riskTxt = String(risk.perHourPct);
    const lastTh = th.log[0];
    once('impact', `${lang}|${th.blocked}|${th.breaches}|${riskTxt}|${lastTh ? `${lastTh.atClock}:${lastTh.source}:${lastTh.attackId}:${lastTh.breached}` : 'none'}`, () => {
      refs.breachChip.textContent = t('cyber.impact.breachChip', { n: th.breaches });
      refs.breachChip.className = `chip ${th.breaches > 0 ? 'is-crimson is-pulse' : 'is-emerald'}`;
      refs.impactLine.textContent = t('cyber.impact.line', { blocked: th.blocked, breaches: th.breaches, risk: riskTxt });
      let tip = t('cyber.impact.none');
      if (lastTh) {
        const aName = KIND_KEY[lastTh.attackId] ? t(KIND_KEY[lastTh.attackId]) : lastTh.attackId;
        const when = fmtHM(lastTh.atClock);
        tip = lastTh.breached
          ? t('cyber.impact.lastBreach', { attack: aName, time: when, effect: cyberEffectText(lastTh.effect) })
          : t('cyber.impact.lastBlocked', { attack: aName, time: when });
      }
      tip += ` · ${t('cyber.impact.loss', { kcal: th.loss.kcal, water: th.loss.waterL, soc: th.loss.socPct })}`;
      refs.impactLine.title = tip;
    });

    // ── S15a: breach explainer strip (re-render when breach or defenses change) ──
    explainNow = explainBreach(state);
    once('explain', `${lang}|${explainNow ? `${explainNow.attackId}:${explainNow.atClock}:${explainNow.seq ?? 0}:${explainNow.missing.join(',')}` : 'none'}`, () => {
      renderExplain();
    });

    // ── S15e: Cyber AI monitor strip (mode, pending review, decision log) ──
    const ai = cyberAiStatus(state);
    const aiSig = `${lang}|${ai.mode}|${
      ai.pending ? `${ai.pending.attackId}:${ai.pending.remainingMin}:${ai.pending.layers.join(',')}` : 'x'
    }|${ai.lastFix ? `${ai.lastFix.atClock}:${ai.lastFix.layers.join(',')}` : 'x'}|${ai.decisions
      .map((d) => `${d.atClock}:${d.kind}:${d.attackId || ''}:${d.layers.join('+')}`)
      .join(';')}`;
    once('ai', aiSig, () => renderAi(state));
    renderSignal(state);

    // ── sentinel HUD counters + rate window ──
    once('hudScore', `${posture.score}|${lang}`, () => {
      animateNumber(refs.hudScore, posture.score, (v) => `${Math.round(v)}/100`);
    });
    once('hudCounters', `${lang}|${c.requests}|${c.passed}|${c.blocked}|${c.neutralized}`, () => {
      refs.hudCounters.textContent = t('cyber.sentinel.counters', {
        req: c.requests,
        pass: c.passed,
        block: c.blocked,
        neut: c.neutralized,
      });
    });
    const rate = rateSnapshot(cyber, Date.now());
    const rateSec = Math.ceil(rate.resetInMs / 100) / 10;
    once('hudRate', `${lang}|${rate.count}|${rate.max}|${rate.count > 0 ? rateSec : 0}`, () => {
      refs.hudRate.textContent =
        rate.count > 0
          ? t('cyber.sentinel.rate', { count: rate.count, max: rate.max, s: rateSec.toFixed(1) })
          : t('cyber.sentinel.rateIdle', { max: rate.max });
    });
    once('rateChip', `${lang}|${rate.count}|${rate.max}`, () => {
      refs.rateChip.textContent = t('cyber.fire.rateChip', { count: rate.count, max: rate.max });
      refs.rateChip.className = rate.count >= rate.max ? 'chip is-crimson is-pulse' : rate.count > 0 ? 'chip is-amber' : 'chip';
    });

    // ── S6: Incident Zero strip (opening attack — intercept / skip / live wave chips) ──
    const inc = state.incident || { status: 'idle' };
    const onLayers = CYBER_DEFENSES.filter((id) => !!def[id]).length;
    const incShown = inc.status === 'active' || inc.status === 'won' || inc.status === 'lost';
    const incRes = inc.result ? `${inc.result.blockedCount}:${inc.result.total}` : 'x';
    once('incident', `${lang}|${inc.status}|${onLayers}|${incRes}`, () => {
      refs.incidentStrip.classList.toggle('hidden', !incShown);
      refs.incidentStrip.classList.toggle('is-active', inc.status === 'active');
      refs.incidentStrip.classList.toggle('is-won', inc.status === 'won');
      refs.incidentStrip.classList.toggle('is-lost', inc.status === 'lost');
      refs.incidentGo.disabled = inc.status !== 'active';
      refs.incidentSkip.disabled = inc.status !== 'active';
      if (!incShown) {
        refs.incidentWaves.innerHTML = '';
        return;
      }
      if (inc.status === 'active') {
        refs.incidentText.textContent = t('incident.active', { on: onLayers, total: CYBER_DEFENSES.length });
      } else if (inc.status === 'won') {
        const r = inc.result || { blockedCount: 0, total: INCIDENT_ZERO_WAVES.length };
        refs.incidentText.textContent = t('incident.won', { blocked: r.blockedCount, total: r.total });
        refs.incidentClock.textContent = '—';
      } else {
        const r = inc.result || { blockedCount: 0, total: INCIDENT_ZERO_WAVES.length };
        refs.incidentText.textContent = t('incident.lost', { breach: r.total - r.blockedCount, total: r.total });
        refs.incidentClock.textContent = '—';
      }
      refs.incidentWaves.innerHTML = renderIncidentWaves(def, inc);
    });

    // ── live-fire result + incident feed ──
    const res = cyber.lastResult;
    const resSig = `${lang}|${cyber.seq}|${
      res
        ? [res.verdict, res.status, res.layer, res.code, res.kind, res.path, res.canonicalPath, res.method, res.elapsedMs, res.burst ? `${res.burst.total}:${res.burst.passed}:${res.burst.blocked}:${res.burst.rateLimited}` : '', res.breached ? `B:${res.effect ? res.effect.type : ''}` : ''].join('~')
        : 'none'
    }`;
    once('fireResult', resSig, () => {
      refs.fireResult.innerHTML = renderFireResult(res);
    });
    const incs = Array.isArray(cyber.incidents) ? cyber.incidents : [];
    once('fireFeed', `${lang}|${incs.length}|${cyber.seq}|${incs[0]?.code || ''}`, () => {
      refs.fireFeed.innerHTML = renderFireFeed(incs);
    });

    // ── IDS telemetry (metrics are deterministic from the active sensors) ──
    const idsSig = `${lang}|${defSig}|${c.sweeps}|${cyber.lastSweep ? `${cyber.lastSweep.atClock}:${cyber.lastSweep.tp}:${cyber.lastSweep.fp}` : 'x'}`;
    once('ids', idsSig, () => renderIds(cyber));

    // ── crypto lab + command signing ──
    const labSig = `${lang}|${cyber.lab ? JSON.stringify(cyber.lab) : 'none'}`;
    once('lab', labSig, () => renderLab(cyber.lab));
    const cmd = cyber.lastCommand;
    const hmacOn = !!def.hmac;
    const cmdSig = `${lang}|${c.commandsSigned}|${cyber.nonces.length}|${hmacOn ? 1 : 0}|${cmd ? [cmd.ts, cmd.nonce, cmd.body, cmd.sig].join('~') : 'none'}`;
    once('cmd', cmdSig, () => {
      refs.btnSendSigned.disabled = !cmd;
      refs.btnTamper.disabled = !cmd;
      refs.btnReplay.disabled = !cmd;
      refs.cmdOut.innerHTML = renderCmd(cmd, cyber.nonces.length, hmacOn);
    });

    // ── canvas model for the Sentinel Grid ──
    canvasModel = {
      posture,
      defenses: def,
      seq: cyber.seq || 0,
      incident: incs[0] || null,
      motion: state.settings.reduceMotion !== true,
      labels: {
        core: t('cyber.sentinel.core'),
        nodes: [t('cyber.node.edge'), t('cyber.node.api'), t('cyber.node.db'), t('cyber.node.ai'), t('cyber.node.bak')],
      },
    };
  }

  let lastHudRate = '';
  let lastRateChip = '';

  /** Live countdown for the fixed 8 s rate window (called per frame while visible). */
  function tickRate(state) {
    const rate = rateSnapshot(state.cyber, Date.now());
    const rateSec = Math.ceil(rate.resetInMs / 100) / 10;
    const hudKey = rate.count > 0 ? `${rate.count}|${rate.max}|${rateSec.toFixed(1)}` : `idle|${rate.max}`;
    if (hudKey !== lastHudRate) {
      lastHudRate = hudKey;
      refs.hudRate.textContent =
        rate.count > 0
          ? t('cyber.sentinel.rate', { count: rate.count, max: rate.max, s: rateSec.toFixed(1) })
          : t('cyber.sentinel.rateIdle', { max: rate.max });
    }
    const chipKey = `${rate.count}|${rate.max}|${getLang()}`;
    if (chipKey !== lastRateChip) {
      lastRateChip = chipKey;
      refs.rateChip.textContent = t('cyber.fire.rateChip', { count: rate.count, max: rate.max });
      refs.rateChip.className = rate.count >= rate.max ? 'chip is-crimson is-pulse' : rate.count > 0 ? 'chip is-amber' : 'chip';
    }
  }

  let lastIncClock = '';
  /** Live countdown for the Incident Zero deadline (called per frame while visible). */
  function tickIncident(state) {
    const inc = state.incident;
    if (!inc || inc.status !== 'active') return;
    const remain = Math.max(0, (inc.deadlineClock || 0) - state.clockMin);
    const h = Math.floor(remain / 60);
    const m = String(Math.floor(remain % 60)).padStart(2, '0');
    const key = `${h}:${m}|${getLang()}`;
    if (key === lastIncClock) return;
    lastIncClock = key;
    refs.incidentClock.textContent = t('incident.timer', { h, m });
  }

  // ── S8: pointer parallax for the 3D depth layer (paint-only; does not touch state) ──
  const depthPointer = { x: 0, y: 0 };
  container.onpointermove = (e) => {
    const r = container.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    depthPointer.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    depthPointer.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
  };
  container.onpointerleave = () => {
    depthPointer.x = 0;
    depthPointer.y = 0;
  };

  /** Per-animation-frame hook: only draws while the cyber sub-view is visible. */
  function frame(state, nowMs) {
    if (!canvasModel) return;
    if (!state.cyber || state.settings.warView !== 'cyber') return;
    tickRate(state);
    tickIncident(state);
    if (refs.depth) drawCyberDepth(refs.depth, { ...canvasModel, pointer: depthPointer }, nowMs);
    drawSentinelGrid(refs.sentinel, canvasModel, nowMs);
  }

  return { update, frame };
}
