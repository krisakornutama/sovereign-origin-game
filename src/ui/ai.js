// src/ui/ai.js — AI tab: local model tiers (3B / 8B / 14B) bound to the real AI_NODE relay,
// real VRAM/RAM/watt gauges, Phase-3 job queue with RUN/CANCEL, and latest job results.

import { t, getLang } from '../i18n.js';
import { getAiTier } from '../simulation.js';
import { aiUsage, aiJobProgress, AI_JOBS, AI_RAM_DEVICE_GB, AI_VRAM_DEVICE_GB } from '../ai.js';
import { clamp } from '../util.js';
import { esc } from './dom.js';

const ICONS = { forecast: '☀', diagnose: '❖', ruleSuggest: '⚙', audit: '⌕' };

export function createAi(container, ctx) {
  const { seed } = ctx;
  const tiers = seed.aiTiers || [];

  container.innerHTML = `
    <section class="card">
      <div class="card-head">
        <div class="card-head-main">
          <div class="card-title">${t('ai.tiers.title')}</div>
          <div class="card-sub">${t('ai.tiers.sub')}</div>
        </div>
        <div class="card-tools"><span class="chip" data-b="tierChip">–</span></div>
      </div>
      <div class="card-body">
        <div class="tiers">
          ${tiers
            .map(
              (tier) => `
          <button class="tier-card" data-action="set-ai-tier" data-id="${esc(tier.id)}" data-b="tier-${esc(tier.id)}">
            <div>
              <div class="tier-name">${esc(tier.label)}</div>
              <div class="tier-desc">${esc(t(`ai.tierDesc.${tier.id}`))}</div>
            </div>
            <span class="tier-radio"></span>
            <div class="tier-stats">
              <span class="tier-stat">${t('ai.stat.power')} <b>${tier.gamePowerW}W</b></span>
              <span class="tier-stat">${t('ai.stat.ram')} <b>${tier.gameRamGB.toFixed(1)} GB</b></span>
              <span class="tier-stat">${t('ai.stat.vram')} <b>${tier.gameVramGB.toFixed(1)} GB</b></span>
              <span class="tier-stat">${t('ai.stat.acc')} <b>${Math.round(tier.gameAccuracy * 100)}%</b></span>
            </div>
          </button>`
            )
            .join('')}
        </div>
      </div>
    </section>

    <div class="ai-right">
      <section class="card ai-queue-card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('ai.queue.title')}</div>
            <div class="card-sub">${t('ai.queue.sub')}</div>
          </div>
          <div class="card-tools"><span class="chip is-violet" data-b="queueChip">0/4</span></div>
        </div>
        <div class="card-body">
          <div class="ai-gauges">
            <div class="ai-gauge-row">
              <span class="mini-label" data-b="gVramLabel">${t('ai.gauges.vram')}</span>
              <div class="bar"><div class="bar-fill is-violet" data-b="gVram" style="width:0%"></div></div>
              <span class="plot-num" data-b="gVramVal">–</span>
            </div>
            <div class="ai-gauge-row">
              <span class="mini-label" data-b="gRamLabel">${t('ai.gauges.ram')}</span>
              <div class="bar"><div class="bar-fill is-cyan" data-b="gRam" style="width:0%"></div></div>
              <span class="plot-num" data-b="gRamVal">–</span>
            </div>
            <div class="ai-gauge-row">
              <span class="mini-label">${t('ai.gauges.acc')}</span>
              <div class="bar"><div class="bar-fill is-emerald" data-b="gAcc" style="width:0%"></div></div>
              <span class="plot-num" data-b="gAccVal">–</span>
            </div>
          </div>
          <div data-b="queueList"></div>
          <div class="ai-results" data-b="aiResults"></div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('ai.node.title')}</div>
            <div class="card-sub">${t('ai.node.sub')}</div>
          </div>
          <div class="card-tools"><span class="chip" data-b="nodeChip"><span class="dot"></span><span data-b="nodeChipText">–</span></span></div>
        </div>
        <div class="card-body col">
          <div class="mini-grid">
            <div class="mini-tile">
              <span class="mini-label">${t('ai.node.tier')}</span>
              <span class="mini-value" data-b="nodeTier" style="font-size:14px">–</span>
            </div>
            <div class="mini-tile">
              <span class="mini-label">${t('ai.node.draw')}</span>
              <span class="mini-value" data-b="nodeDraw">–</span>
            </div>
            <div class="mini-tile">
              <span class="mini-label">${t('ai.node.state')}</span>
              <span class="mini-value" data-b="nodeState" style="font-size:14px">–</span>
            </div>
            <div class="mini-tile">
              <span class="mini-label">${t('ai.stat.power')}</span>
              <span class="mini-value" data-b="nodeRated">–</span>
            </div>
          </div>
          <button class="btn btn-cyan btn-sm btn-block" data-action="toggle-relay" data-key="AI_NODE">${t('ai.node.toggle')}</button>
          <div class="life-hint">${t('ai.node.hint')}</div>
        </div>
      </section>
    </div>
  `;

  const $ = (s) => container.querySelector(s);
  const refs = {
    tierChip: $('[data-b="tierChip"]'),
    gVram: $('[data-b="gVram"]'),
    gVramVal: $('[data-b="gVramVal"]'),
    gVramLabel: $('[data-b="gVramLabel"]'),
    gRam: $('[data-b="gRam"]'),
    gRamVal: $('[data-b="gRamVal"]'),
    gRamLabel: $('[data-b="gRamLabel"]'),
    gAcc: $('[data-b="gAcc"]'),
    gAccVal: $('[data-b="gAccVal"]'),
    queueChip: $('[data-b="queueChip"]'),
    queueList: $('[data-b="queueList"]'),
    aiResults: $('[data-b="aiResults"]'),
    nodeChip: $('[data-b="nodeChip"]'),
    nodeChipText: $('[data-b="nodeChipText"]'),
    nodeTier: $('[data-b="nodeTier"]'),
    nodeDraw: $('[data-b="nodeDraw"]'),
    nodeState: $('[data-b="nodeState"]'),
    nodeRated: $('[data-b="nodeRated"]'),
  };
  const tierBtns = {};
  for (const tier of tiers) tierBtns[tier.id] = $(`[data-b="tier-${tier.id}"]`);

  let lastQueueSig = '';
  let lastResultsSig = '';

  function renderQueue(state, tier, usage) {
    const ai = state.ai;
    const activeJobId = ai.active ? ai.active.jobId : '';
    const queueSig = ai.queue.map((q) => q.jobId).join(',');
    const sig = `${tier.id}|${usage.running ? 1 : 0}|${activeJobId}|${ai.active ? ai.active.remainingMin : ''}|${queueSig}|${getLang()}`;
    if (sig === lastQueueSig) return;
    lastQueueSig = sig;

    const total = (ai.active ? 1 : 0) + ai.queue.length;
    refs.queueChip.textContent = `${total}/4`;

    refs.queueList.innerHTML = AI_JOBS.map((j) => {
      const w = Math.round(tier.gamePowerW * j.wFactor);
      const acc = Math.round(clamp(tier.gameAccuracy + j.accDelta, 0, 1) * 100);
      const isActive = activeJobId === j.id;
      const queued = ai.queue.filter((q) => q.jobId === j.id).length;
      const meta = t('ai.queue.meta', { w, m: j.durationMin, acc });
      let right;
      if (isActive) {
        const pct = Math.round(aiJobProgress(state) * 100);
        const rem = Math.max(0, Math.ceil(ai.active.remainingMin));
        right = `
          <div class="queue-active">
            <div class="queue-prog"><div class="queue-prog-fill" style="width:${pct}%"></div></div>
            <div class="queue-active-meta"><span>${esc(t('ai.queue.progress', { m: rem }))}</span>
              <button class="btn btn-ghost btn-xs" data-action="ai-cancel-job">${esc(t('ai.queue.cancel'))}</button>
            </div>
          </div>`;
      } else {
        right = `
          <div class="queue-actions">
            ${queued ? `<span class="chip is-cyan">${esc(t('ai.queue.queued'))}${queued > 1 ? ` ×${queued}` : ''}</span>` : ''}
            <button class="btn btn-cyan btn-xs" data-action="ai-run-job" data-id="${esc(j.id)}">${esc(t('ai.queue.run'))}</button>
          </div>`;
      }
      return `
      <div class="queue-row ${isActive ? 'is-active' : ''} ${usage.running ? '' : 'is-off'}">
        <span class="queue-ico">${ICONS[j.id] || '◆'}</span>
        <div class="queue-main">
          <div class="queue-name">${esc(t(j.nameKey))}${isActive ? ` <span class="chip is-violet is-pulse">${esc(t('ai.queue.running'))}</span>` : ''}</div>
          <div class="queue-meta">${esc(t(j.subKey))} · ${esc(meta)}</div>
        </div>
        ${right}
      </div>`;
    }).join('');
  }

  function renderResults(state) {
    const res = (state.ai && state.ai.results) || {};
    const sig = `${getLang()}|${JSON.stringify(res)}`;
    if (sig === lastResultsSig) return;
    lastResultsSig = sig;
    const lines = [];
    if (res.forecast) {
      const f = res.forecast;
      const wLabel = f.weather ? t(`weather.${f.weather}`) : '–';
      lines.push(
        `<div class="ai-res-row is-emerald">${esc(
          t('ai.results.forecast', { day: f.day ?? '–', weather: wLabel, lo: f.loC ?? '–', hi: f.hiC ?? '–', acc: Math.round((f.accuracy || 0) * 100) })
        )}</div>`
      );
    }
    if (res.diagnosis && res.diagnosis.length) {
      for (const p of res.diagnosis) {
        const issues = (p.issues || []).map((i) => t(`ai.issue.${i}`)).join(', ');
        lines.push(`<div class="ai-res-row is-amber">${esc(t('ai.results.diag', { plot: `#${p.plotId}`, issues }))}</div>`);
      }
    }
    if (res.suggestions && res.suggestions.length) {
      res.suggestions.forEach((s, idx) => {
        const nm = s.name && typeof s.name === 'object' ? (getLang() === 'th' ? s.name.th : s.name.en) : String(s.name || '');
        lines.push(`
          <div class="ai-res-row is-violet">
            <span>${esc(t('ai.results.suggest', { name: nm }))}</span>
            <button class="btn btn-ghost btn-xs" data-action="ai-add-suggestion" data-idx="${idx}">${esc(t('ai.results.add'))}</button>
          </div>`);
      });
    }
    if (res.audit) {
      const a = res.audit;
      lines.push(
        `<div class="ai-res-row is-cyan">${esc(
          t('ai.results.audit', { total: a.total, suppressed: a.suppressed, warns: a.warns, crits: a.crits })
        )}</div>`
      );
    }
    if (res.forecast && res.diagnosis && res.diagnosis.length === 0 && !(res.suggestions && res.suggestions.length) && res.audit) {
      // keep audit visible; nothing extra
    }
    refs.aiResults.innerHTML = `
      <div class="ai-res-title">${esc(t('ai.results.title'))}</div>
      ${lines.length ? lines.join('') : `<div class="ai-res-empty">${esc(t('ai.results.empty'))}</div>`}
      ${res.diagnosis && res.diagnosis.length === 0 && res.forecast === null && !(res.suggestions && res.suggestions.length) && !res.audit ? '' : ''}
    `;
  }

  function update(state) {
    const ai = state.ai;
    const tier = getAiTier(seed, ai.tier);
    const usage = aiUsage(state, seed);

    for (const tr of tiers) {
      const btn = tierBtns[tr.id];
      if (btn) btn.classList.toggle('is-active', tr.id === ai.tier);
    }
    refs.tierChip.className = `chip ${usage.running ? 'is-cyan is-pulse' : 'is-amber'}`;
    refs.tierChip.textContent = usage.running ? t('ai.tiers.nodeOn') : t('ai.tiers.nodeOff');

    // gauges: real tier + active-job usage; when AI_NODE is OFF (0W), show 0 GB and mark RESERVED
    const reservedTag = t('ai.gauges.reserved');
    const vramPct = clamp((usage.vramGB / AI_VRAM_DEVICE_GB) * 100, 0, 100);
    const ramPct = clamp((usage.ramGB / AI_RAM_DEVICE_GB) * 100, 0, 100);
    const accPct = clamp(usage.accuracy * 100, 0, 100);
    refs.gVram.style.width = `${vramPct.toFixed(0)}%`;
    refs.gVram.classList.toggle('is-off', !usage.running);
    refs.gVramVal.textContent = `${usage.vramGB.toFixed(1)} / ${AI_VRAM_DEVICE_GB.toFixed(1)} GB`;
    refs.gVramVal.classList.toggle('is-reserved', !usage.running);
    refs.gVramLabel.textContent = usage.running ? t('ai.gauges.vram') : `${t('ai.gauges.vram')} · ${reservedTag}`;
    refs.gRam.style.width = `${ramPct.toFixed(0)}%`;
    refs.gRam.classList.toggle('is-off', !usage.running);
    refs.gRamVal.textContent = `${usage.ramGB.toFixed(1)} / ${AI_RAM_DEVICE_GB} GB`;
    refs.gRamVal.classList.toggle('is-reserved', !usage.running);
    refs.gRamLabel.textContent = usage.running ? t('ai.gauges.ram') : `${t('ai.gauges.ram')} · ${reservedTag}`;
    refs.gAcc.style.width = `${accPct.toFixed(0)}%`;
    refs.gAccVal.textContent = `${Math.round(accPct)}%`;

    renderQueue(state, tier, usage);
    renderResults(state);

    // node control
    const draw = usage.drawW;
    refs.nodeChip.className = `chip ${usage.running ? 'is-emerald is-pulse' : ''}`;
    refs.nodeChipText.textContent = usage.running ? t('ai.node.running') : t('ai.node.poweredOff');
    refs.nodeTier.textContent = tier.label;
    refs.nodeDraw.textContent = `${Math.round(draw)}W`;
    refs.nodeDraw.className = `mini-value ${usage.running ? 'c-cyan' : 'dim'}`;
    refs.nodeState.textContent = usage.running ? t('ai.node.running') : t('ai.node.poweredOff');
    refs.nodeState.className = `mini-value ${usage.running ? 'c-emerald' : 'c-amber'}`;
    refs.nodeState.style.fontSize = '14px';
    refs.nodeRated.textContent = `${tier.gamePowerW}W`;
  }

  return { update };
}
