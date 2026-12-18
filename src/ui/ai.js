// src/ui/ai.js — AI tab: local model tiers (3B / 8B / 14B) bound to the real AI_NODE relay
// wattage, resource gauges, Phase-3 job queue preview and AI node power control.

import { t, getLang } from '../i18n.js';
import { getAiTier } from '../simulation.js';
import { clamp } from '../util.js';
import { icon, esc } from './dom.js';

const RAM_DEVICE_GB = 12;
const VRAM_DEVICE_GB = 8.0;

const JOBS = [
  { id: 'forecast', icon: 'sun', nameKey: 'ai.queue.forecast', subKey: 'ai.queue.forecastSub', wFactor: 0.45, min: 12, accDelta: 0, cls: 'is-emerald' },
  { id: 'diagnose', icon: 'farm', nameKey: 'ai.queue.diagnose', subKey: 'ai.queue.diagnoseSub', wFactor: 0.8, min: 20, accDelta: -0.02, cls: 'is-cyan' },
  { id: 'ruleSuggest', icon: 'activity', nameKey: 'ai.queue.ruleSuggest', subKey: 'ai.queue.ruleSuggestSub', wFactor: 0.9, min: 25, accDelta: -0.04, cls: 'is-violet' },
  { id: 'audit', icon: 'search', nameKey: 'ai.queue.audit', subKey: 'ai.queue.auditSub', wFactor: 0.35, min: 8, accDelta: 0.01, cls: 'is-amber' },
];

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
      <section class="card">
        <div class="card-head">
          <div class="card-head-main">
            <div class="card-title">${t('ai.queue.title')}</div>
            <div class="card-sub">${t('ai.queue.sub')}</div>
          </div>
          <div class="card-tools"><span class="chip is-violet">${t('ai.queue.phase3')}</span></div>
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
    queueList: $('[data-b="queueList"]'),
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

  function renderQueue(tier) {
    const sig = `${tier.id}|${getLang()}`;
    if (sig === lastQueueSig) return;
    lastQueueSig = sig;
    refs.queueList.innerHTML = JOBS.map((j) => {
      const w = Math.round(tier.gamePowerW * j.wFactor);
      const acc = Math.round(clamp(tier.gameAccuracy + j.accDelta, 0, 1) * 100);
      return `
      <div class="queue-row is-disabled">
        <span class="queue-ico">${icon(j.icon)}</span>
        <div class="queue-main">
          <div class="queue-name">${esc(t(j.nameKey))}</div>
          <div class="queue-meta">${esc(t(j.subKey))} · ${esc(t('ai.queue.meta', { w, m: j.min, acc }))}</div>
        </div>
        <span class="chip is-violet">${esc(t('ai.queue.phase3'))}</span>
      </div>`;
    }).join('');
  }

  function update(state) {
    const ai = state.ai;
    const tier = getAiTier(seed, ai.tier);
    const relay = state.energy.relays.AI_NODE;
    const inv = state.energy.inverter;
    const running = !!(relay && relay.on && !inv.blackout);

    for (const tr of tiers) {
      const btn = tierBtns[tr.id];
      if (btn) btn.classList.toggle('is-active', tr.id === ai.tier);
    }
    refs.tierChip.className = `chip ${running ? 'is-cyan is-pulse' : 'is-amber'}`;
    refs.tierChip.textContent = running ? t('ai.tiers.nodeOn') : t('ai.tiers.nodeOff');

    // gauges: when AI_NODE is OFF (0W), show real usage 0 GB and mark the tier footprint RESERVED
    const reservedTag = t('ai.gauges.reserved');
    const vramUsed = running ? ai.vramGB : 0;
    const ramUsed = running ? ai.ramGB : 0;
    const vramPct = clamp((vramUsed / VRAM_DEVICE_GB) * 100, 0, 100);
    const ramPct = clamp((ramUsed / RAM_DEVICE_GB) * 100, 0, 100);
    const accPct = clamp(ai.accuracy * 100, 0, 100);
    refs.gVram.style.width = `${vramPct.toFixed(0)}%`;
    refs.gVram.classList.toggle('is-off', !running);
    refs.gVramVal.textContent = `${vramUsed.toFixed(1)} / ${VRAM_DEVICE_GB.toFixed(1)} GB`;
    refs.gVramVal.classList.toggle('is-reserved', !running);
    refs.gVramLabel.textContent = running ? t('ai.gauges.vram') : `${t('ai.gauges.vram')} · ${reservedTag}`;
    refs.gRam.style.width = `${ramPct.toFixed(0)}%`;
    refs.gRam.classList.toggle('is-off', !running);
    refs.gRamVal.textContent = `${ramUsed.toFixed(1)} / ${RAM_DEVICE_GB} GB`;
    refs.gRamVal.classList.toggle('is-reserved', !running);
    refs.gRamLabel.textContent = running ? t('ai.gauges.ram') : `${t('ai.gauges.ram')} · ${reservedTag}`;
    refs.gAcc.style.width = `${accPct.toFixed(0)}%`;
    refs.gAccVal.textContent = `${Math.round(accPct)}%`;

    renderQueue(tier);

    // node control
    const draw = running ? relay.drawW || tier.gamePowerW : 0;
    refs.nodeChip.className = `chip ${running ? 'is-emerald is-pulse' : ''}`;
    refs.nodeChipText.textContent = running ? t('ai.node.running') : t('ai.node.poweredOff');
    refs.nodeTier.textContent = tier.label;
    refs.nodeDraw.textContent = `${Math.round(draw)}W`;
    refs.nodeDraw.className = `mini-value ${running ? 'c-cyan' : 'dim'}`;
    refs.nodeState.textContent = running ? t('ai.node.running') : t('ai.node.poweredOff');
    refs.nodeState.className = `mini-value ${running ? 'c-emerald' : 'c-amber'}`;
    refs.nodeState.style.fontSize = '14px';
    refs.nodeRated.textContent = `${tier.gamePowerW}W`;
  }

  return { update };
}
