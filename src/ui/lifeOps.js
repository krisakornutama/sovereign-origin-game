// src/ui/lifeOps.js — LIFE & OPS tab: operator wellbeing (HP / stamina / focus / stress /
// sleep debt + REST / MEDITATE / STUDY), system operations (containers, watchdog, backup,
// restore drill), skill matrix and AI node summary.

import { t, getLang, alertText } from '../i18n.js';
import { clamp, dayOf, fmtHM, formatSeedInt } from '../util.js';
import { CONTAINER_ORDER } from '../ops.js';
import { isOperationallyImpaired } from '../events.js';
import { SKILL_MAX_LEVEL, STUDY_MIN_FOCUS, STUDY_MIN_STAMINA, studyAvailability, wellbeingPreview } from '../simulation.js';
import { ACHIEVEMENTS, achievementStars, isUnlocked, unlockedCount } from '../achievements.js';
import { icon, esc, statusClass, levelClass } from './dom.js';
import { arcGaugeSvg, drawArcGauge, ARC_SPECS } from './dataviz.js';
import { renderWhy } from './why.js';
import { dailyGoal } from '../returnHook.js';
import { operatorSignal } from '../outcomes.js';

const SKILLS = ['solar', 'soil', 'cold', 'crisis'];
const SKILL_ICON = { solar: 'energy', soil: 'farm', cold: 'snow', crisis: 'critical' };

export function createLifeOps(container, ctx) {
  const { seed } = ctx;
  container.innerHTML = `
    <section class="card life-card">
      <div class="card-head">
        <div class="card-head-main">
          <div class="card-title">${t('life.wellbeing.title')}</div>
          <div class="card-sub">${t('life.wellbeing.sub')}</div>
        </div>
        <div class="card-tools"><span class="chip is-amber stress-signal hidden" data-b="stressSignal" role="status">–</span><span class="life-arc" data-b="stressArc" title="${esc(t('life.stress'))}">${arcGaugeSvg()}<b class="life-arc-val" data-b="stressArcVal">–</b></span></div>
      </div>
      <div class="card-body">
        <div class="life-goal" data-b="dailyGoal" role="note">
          <span class="life-goal-label" data-b="goalLabel"></span>
          <span class="life-goal-text" data-b="goalText"></span>
          <span class="life-goal-done hidden" data-b="goalDone"></span>
        </div>
        <div class="meter-row">
          <span class="meter-label">${t('life.hp')}</span>
          <div class="bar"><div class="bar-fill is-emerald" data-b="mHpBar" style="width:0%"></div><i class="bar-ghost" data-b="ghostHp"></i></div>
          <span class="meter-val" data-b="mHpVal">–</span>
        </div>
        <div class="meter-row">
          <span class="meter-label">${t('life.stamina')}</span>
          <div class="bar"><div class="bar-fill is-cyan" data-b="mStamBar" style="width:0%"></div><i class="bar-ghost" data-b="ghostStamina"></i></div>
          <span class="meter-val" data-b="mStamVal">–</span>
        </div>
        <div class="meter-row">
          <span class="meter-label">${t('life.focus')}</span>
          <div class="bar"><div class="bar-fill is-steel" data-b="mFocusBar" style="width:0%"></div></div>
          <span class="meter-val" data-b="mFocusVal">–</span>
        </div>
        <div class="meter-row">
          <span class="meter-label">${t('life.stress')}</span>
          <div class="bar"><div class="bar-fill is-amber" data-b="mStressBar" style="width:0%"></div><i class="bar-ghost" data-b="ghostStress"></i></div>
          <span class="meter-val" data-b="mStressVal">–</span>
        </div>
        <div class="meter-row">
          <span class="meter-label">${t('life.sleep')}</span>
          <div class="bar"><div class="bar-fill is-cyan" data-b="mSleepBar" style="width:0%"></div><i class="bar-ghost" data-b="ghostSleep"></i></div>
          <span class="meter-val" data-b="mSleepVal">–</span>
        </div>
        <div class="act-row">
          <button class="btn btn-primary btn-sm" data-action="rest" data-preview="rest">${icon('clock')}${t('life.act.rest')}</button>
          <button class="btn btn-cyan btn-sm" data-action="meditate" data-preview="meditate">${icon('activity')}${t('life.act.meditate')}</button>
          <button class="btn btn-amber btn-sm" data-action="study" data-preview="study" data-b="studyBtn">${icon('book')}<span data-b="studyBtnLabel">${t('life.act.study')}</span></button>
        </div>
        <button class="btn btn-ghost btn-sm btn-block senses-open" data-action="open-senses" data-b="sensesBtn">${icon('focus')}${t('life.act.senses')}</button>
        <button class="btn btn-ghost btn-sm btn-block senses-open" data-action="open-routine" data-kind="auto" data-b="routineBtn">${icon('home')}${t('life.act.routine')}</button>
        <div class="act-preview hidden" data-b="actPreview" role="status" aria-live="polite"></div>
        <div class="life-hint c-amber hidden" data-b="lifeImpaired">${t('life.impaired')}</div>
        <div class="life-hint" data-b="studyHint">${t('life.wellbeing.hint')}</div>
      </div>
    </section>

    <section class="card card--secondary life-card">
      <div class="card-head">
        <div class="card-head-main">
          <div class="card-title">${t('life.ops.title')}</div>
          <div class="card-sub">${t('life.ops.sub')}</div>
        </div>
        <div class="card-tools">${icon('shield')}</div>
      </div>
      <div class="card-body">
        <div class="cont-grid">
          ${CONTAINER_ORDER.map(
            (c) => `
          <div class="cont-tile">
            <span class="cont-name">${c}</span>
            <span class="cont-status" data-c="ops-${c}">–</span>
          </div>`
          ).join('')}
        </div>
        <div class="life-split">
          <div>
            <div class="life-kv"><span>${t('life.ops.uptime')}</span><b data-b="opsUptime">–</b></div>
            <div class="life-kv"><span>${t('life.ops.sysHealth')}</span><b data-b="opsHealth">–</b></div>
          </div>
          <div>
            <div class="life-kv"><span>${t('life.ops.watchdog')}</span><b data-b="opsWatchdog">–</b></div>
            <div class="life-kv"><span>${t('life.ops.backup')}</span><b data-b="opsBackup">–</b></div>
            <div class="life-hint" data-b="backupHint"></div>
          </div>
        </div>
        <div class="life-kv"><span>${t('life.ops.drill')}</span><b data-b="opsDrill">–</b></div>
        <button class="btn btn-cyan btn-sm btn-block" data-action="run-drill" data-b="drillBtn">${icon('rotate')}${t('life.ops.runDrill')}</button>
        <div class="life-hint" data-b="drillHint">${t('life.ops.drillHint')}</div>
        <div class="why-slot" data-b="whyBackup"></div>
      </div>
    </section>

    <section class="card card--secondary life-card">
      <div class="card-head">
        <div class="card-head-main">
          <div class="card-title">${t('life.skills.title')}</div>
          <div class="card-sub" data-b="skillsSub">–</div>
        </div>
        <div class="card-tools">${icon('activity')}</div>
      </div>
      <div class="card-body">
        ${SKILLS.map(
          (key) => `
        <div class="skill-row">
          <span class="skill-name">${icon(SKILL_ICON[key])} ${t(`skill.${key}`)}</span>
          <div class="bar"><div class="bar-fill" data-b="skBar-${key}" style="width:0%"></div></div>
          <span class="skill-lv" data-b="skLv-${key}">–</span>
        </div>`
        ).join('')}
        <div class="life-split" style="margin-top:4px">
          <div class="life-kv"><span>${t('life.skills.xp')}</span><b data-b="opXp">–</b></div>
          <div class="life-kv"><span>${t('life.skills.level')}</span><b data-b="opLevel">–</b></div>
        </div>
        <div class="life-hint">${t('life.skills.hint')}</div>
        <div class="study-log-wrap">
          <span class="mini-label">${t('life.log.title')}</span>
          <div class="study-log" data-b="studyLog"></div>
        </div>
      </div>
    </section>

    <section class="card card--secondary life-card">
      <div class="card-head">
        <div class="card-head-main">
          <div class="card-title">${t('life.node.title')}</div>
          <div class="card-sub">${t('life.node.sub')}</div>
        </div>
        <div class="card-tools">${icon('cpu')}</div>
      </div>
      <div class="card-body">
        <div class="life-split">
          <div>
            <div class="life-kv"><span>${t('life.node.tier')}</span><b data-b="lnTier">–</b></div>
            <div class="life-kv"><span>${t('life.node.acc')}</span><b data-b="lnAcc">–</b></div>
          </div>
          <div>
            <div class="life-kv"><span>${t('life.node.vram')}</span><b data-b="lnVram">–</b></div>
            <div class="life-kv"><span>${t('life.node.ram')}</span><b data-b="lnRam">–</b></div>
          </div>
        </div>
        <div class="runway-note" data-b="lnState">–</div>
        <button class="btn btn-sm btn-block" data-action="goto-tab" data-tab="ai">${icon('ai')}${t('life.node.open')}</button>
        <div class="life-hint">${t('ai.node.hint')}</div>
      </div>
    </section>

    <section class="card life-card life-settings-card">
      <div class="card-head">
        <div class="card-head-main">
          <div class="card-title">${t('life.settings.title')}</div>
          <div class="card-sub">${t('life.settings.sub')}</div>
        </div>
        <div class="card-tools">${icon('sliders')}</div>
      </div>
      <div class="card-body">
        <div class="life-kv"><span>${t('life.settings.seed')}</span><b data-b="setSeed">–</b></div>
        <div class="set-audio" role="group" aria-label="${t('life.settings.audio')}">
          <label class="set-row" for="set-volume">
            <span class="set-label">${t('life.settings.volume')}</span>
            <input class="set-range" id="set-volume" type="range" min="0" max="100" step="5" value="70" data-input="volume" aria-label="${t('life.settings.volume')}" />
            <b class="set-val" data-b="setVolVal">70%</b>
          </label>
          <label class="set-row" for="set-sfx">
            <span class="set-label">${t('life.settings.sfxVolume')}</span>
            <input class="set-range" id="set-sfx" type="range" min="0" max="100" step="5" value="100" data-input="sfxVolume" aria-label="${t('life.settings.sfxVolume')}" />
            <b class="set-val" data-b="setSfxVal">100%</b>
          </label>
          <label class="set-row" for="set-music">
            <span class="set-label">${t('life.settings.musicVolume')}</span>
            <input class="set-range" id="set-music" type="range" min="0" max="100" step="5" value="100" data-input="musicVolume" aria-label="${t('life.settings.musicVolume')}" />
            <b class="set-val" data-b="setMusicVal">100%</b>
          </label>
          <label class="set-row" for="set-ambience">
            <span class="set-label">${t('life.settings.ambienceVolume')}</span>
            <input class="set-range" id="set-ambience" type="range" min="0" max="100" step="5" value="100" data-input="ambienceVolume" aria-label="${t('life.settings.ambienceVolume')}" />
            <b class="set-val" data-b="setAmbVal">100%</b>
          </label>
        </div>
        <div class="set-row set-row-sound">
          <span class="set-label">${t('life.settings.soundTest')}</span>
          <div class="set-sound-grid">
            ${['siren', 'intruder', 'thunder', 'storm', 'wind', 'rain']
              .map((k) => `<button class="btn btn-xs btn-cyan" data-action="test-sound" data-sound="${k}">${t(`life.soundtest.${k}`)}</button>`)
              .join('')}
          </div>
        </div>
        <div class="set-row">
          <span class="set-label">${t('life.settings.motion')}</span>
          <button class="btn btn-sm set-toggle" data-action="toggle-reduce-motion" data-b="setMotionBtn" aria-pressed="false">–</button>
        </div>
        <div class="set-row">
          <span class="set-label">${t('life.settings.autoLights')}</span>
          <button class="btn btn-sm set-toggle" data-action="toggle-auto-lights" data-b="setAutoLightsBtn" aria-pressed="false">–</button>
        </div>
        <div class="set-save-row">
          <button class="btn btn-sm btn-cyan" data-action="export-save">${icon('download')}${t('life.settings.export')}</button>
          <button class="btn btn-sm" data-action="import-save">${icon('upload')}${t('life.settings.import')}</button>
          <button class="btn btn-sm" data-action="restart-tutorial">${icon('book')}${t('life.settings.tutorial')}</button>
          <input type="file" data-input="import-save" accept=".json,application/json" hidden />
        </div>
        <div class="life-hint">${t('life.settings.hint')}</div>
      </div>
    </section>

    <section class="card card--secondary life-card">
      <div class="card-head">
        <div class="card-head-main">
          <div class="card-title">${t('life.ach.title')}</div>
          <div class="card-sub" data-b="achSub">–</div>
        </div>
        <div class="card-tools">${icon('trophy')}</div>
      </div>
      <div class="card-body">
        <div class="ach-list" data-b="achList">
          ${ACHIEVEMENTS.map((a) => {
            const stars = achievementStars(a);
            const tierLabel = t(`ach.tier.${a.tier}`);
            return `<div class="ach-item" data-ach="${a.id}" title="${esc(`${t(`ach.${a.id}.desc`)} · ${tierLabel}`)}"><span class="ach-medal is-${esc(a.tier)}">${icon(a.icon)}</span><span class="ach-name">${esc(t(`ach.${a.id}.name`))}</span><span class="ach-stars" aria-label="${esc(tierLabel)}">${'★'.repeat(stars)}</span></div>`;
          }).join('')}
        </div>
      </div>
    </section>
  `;

  const $ = (s) => container.querySelector(s);
  const refs = {
    mHpBar: $('[data-b="mHpBar"]'),
    mHpVal: $('[data-b="mHpVal"]'),
    ghostHp: $('[data-b="ghostHp"]'),
    mStamBar: $('[data-b="mStamBar"]'),
    mStamVal: $('[data-b="mStamVal"]'),
    ghostStamina: $('[data-b="ghostStamina"]'),
    mFocusBar: $('[data-b="mFocusBar"]'),
    mFocusVal: $('[data-b="mFocusVal"]'),
    mStressBar: $('[data-b="mStressBar"]'),
    mStressVal: $('[data-b="mStressVal"]'),
    ghostStress: $('[data-b="ghostStress"]'),
    stressSignal: $('[data-b="stressSignal"]'),
    stressArc: $('[data-b="stressArc"]'),
    stressArcVal: $('[data-b="stressArcVal"]'),
    mSleepBar: $('[data-b="mSleepBar"]'),
    mSleepVal: $('[data-b="mSleepVal"]'),
    ghostSleep: $('[data-b="ghostSleep"]'),
    actPreview: $('[data-b="actPreview"]'),
    studyBtn: $('[data-b="studyBtn"]'),
    studyBtnLabel: $('[data-b="studyBtnLabel"]'),
    studyHint: $('[data-b="studyHint"]'),
    lifeImpaired: $('[data-b="lifeImpaired"]'),
    dailyGoal: $('[data-b="dailyGoal"]'),
    goalLabel: $('[data-b="goalLabel"]'),
    goalText: $('[data-b="goalText"]'),
    goalDone: $('[data-b="goalDone"]'),
    studyLog: $('[data-b="studyLog"]'),
    opsUptime: $('[data-b="opsUptime"]'),
    opsHealth: $('[data-b="opsHealth"]'),
    opsWatchdog: $('[data-b="opsWatchdog"]'),
    opsBackup: $('[data-b="opsBackup"]'),
    opsDrill: $('[data-b="opsDrill"]'),
    drillBtn: $('[data-b="drillBtn"]'),
    drillHint: $('[data-b="drillHint"]'),
    backupHint: $('[data-b="backupHint"]'),
    whyBackup: $('[data-b="whyBackup"]'),
    skillsSub: $('[data-b="skillsSub"]'),
    opXp: $('[data-b="opXp"]'),
    opLevel: $('[data-b="opLevel"]'),
    lnTier: $('[data-b="lnTier"]'),
    lnAcc: $('[data-b="lnAcc"]'),
    lnVram: $('[data-b="lnVram"]'),
    lnRam: $('[data-b="lnRam"]'),
    lnState: $('[data-b="lnState"]'),
    setSeed: $('[data-b="setSeed"]'),
    setVol: $('[data-input="volume"]'),
    setVolVal: $('[data-b="setVolVal"]'),
    setSfx: $('[data-input="sfxVolume"]'),
    setSfxVal: $('[data-b="setSfxVal"]'),
    setMusic: $('[data-input="musicVolume"]'),
    setMusicVal: $('[data-b="setMusicVal"]'),
    setAmb: $('[data-input="ambienceVolume"]'),
    setAmbVal: $('[data-b="setAmbVal"]'),
    setMotionBtn: $('[data-b="setMotionBtn"]'),
    setAutoLightsBtn: $('[data-b="setAutoLightsBtn"]'),
    achSub: $('[data-b="achSub"]'),
  };
  const achRefs = {};
  for (const def of ACHIEVEMENTS) {
    achRefs[def.id] = container.querySelector(`[data-ach="${def.id}"]`);
    if (achRefs[def.id] && def.tier) achRefs[def.id].classList.add(`is-${def.tier}`);
  }
  const contRefs = {};
  for (const c of CONTAINER_ORDER) contRefs[c] = container.querySelector(`[data-c="ops-${c}"]`);
  const skillRefs = {};
  for (const key of SKILLS) {
    skillRefs[key] = {
      bar: container.querySelector(`[data-b="skBar-${key}"]`),
      lv: container.querySelector(`[data-b="skLv-${key}"]`),
    };
  }

  // S15a: hover/focus preview — ghost bars on HP/STAMINA/STRESS/SLEEP + a live tooltip line.
  let latestState = null;
  let previewAction = null;
  const previewBtns = Array.from(container.querySelectorAll('[data-preview]'));

  function signed(n, digits = 0) {
    const v = digits ? Number(n).toFixed(digits) : Math.round(n);
    const num = Number(v);
    return `${num > 0 ? '+' : ''}${v}`;
  }

  function previewText(state, action) {
    const pv = wellbeingPreview(state, action);
    if (!pv) return '';
    const time = fmtHM(state.clockMin + pv.minutes);
    if (action === 'rest') {
      return t('life.preview.rest', {
        time,
        stress: signed(pv.stressDelta),
        stamina: signed(pv.staminaDelta),
        hp: signed(pv.hpDelta),
        sleep: signed(pv.sleepDelta, 1),
      });
    }
    if (action === 'meditate') {
      return t('life.preview.meditate', {
        time,
        stress: signed(pv.stressDelta),
        stamina: signed(pv.staminaDelta),
        hp: signed(pv.hpDelta),
      });
    }
    const base = t('life.preview.study', {
      time,
      pts: pv.skillPoints,
      xp: pv.xp,
      stamina: signed(pv.staminaDelta),
    });
    return pv.ok ? base : `${base} · ${t('life.preview.locked')}`;
  }

  function setGhost(el, pct, good) {
    if (!el) return;
    if (pct == null) {
      el.style.width = '0%';
      el.className = 'bar-ghost';
      return;
    }
    el.style.width = `${clamp(pct, 0, 100).toFixed(0)}%`;
    el.className = `bar-ghost ${good ? 'is-good' : 'is-cost'}`;
  }

  function renderPreview() {
    if (!latestState || !previewAction) {
      refs.actPreview.classList.add('hidden');
      refs.actPreview.textContent = '';
      setGhost(refs.ghostHp, null);
      setGhost(refs.ghostStamina, null);
      setGhost(refs.ghostStress, null);
      setGhost(refs.ghostSleep, null);
      return;
    }
    const o = latestState.operator;
    const pv = wellbeingPreview(latestState, previewAction);
    if (!pv) return;
    refs.actPreview.textContent = previewText(latestState, previewAction);
    refs.actPreview.classList.remove('hidden');
    setGhost(refs.ghostHp, pv.hpDelta !== 0 ? (pv.hpAfter / o.maxHp) * 100 : null, pv.hpDelta > 0);
    setGhost(refs.ghostStamina, pv.staminaDelta !== 0 ? pv.staminaAfter : null, pv.staminaDelta > 0);
    setGhost(refs.ghostStress, pv.stressDelta !== 0 ? pv.stressAfter : null, pv.stressDelta < 0);
    setGhost(refs.ghostSleep, pv.sleepDelta !== 0 ? (pv.sleepAfter / 10) * 100 : null, pv.sleepDelta < 0);
  }

  for (const btn of previewBtns) {
    const action = btn.dataset.preview;
    btn.addEventListener('mouseenter', () => {
      previewAction = action;
      renderPreview();
    });
    btn.addEventListener('mouseleave', () => {
      if (previewAction === action) {
        previewAction = null;
        renderPreview();
      }
    });
    btn.addEventListener('focus', () => {
      previewAction = action;
      renderPreview();
    });
    btn.addEventListener('blur', () => {
      if (previewAction === action) {
        previewAction = null;
        renderPreview();
      }
    });
  }

  function setBar(el, pct, cls) {
    el.style.width = `${clamp(pct, 0, 100).toFixed(0)}%`;
    el.className = `bar-fill ${cls}`;
  }

  let lastLogSig = '';
  function renderStudyLog(state) {
    const entries = (state.activityLog || []).slice(0, 4);
    const sig = entries.map((e) => `${e.id}:${e.titleParams?.pct ?? ''}:${e.titleParams?.lv ?? ''}`).join('|') + `|${getLang()}`;
    if (sig === lastLogSig) return;
    lastLogSig = sig;
    if (!entries.length) {
      refs.studyLog.innerHTML = `<div class="life-hint">${esc(t('life.log.empty'))}</div>`;
      return;
    }
    refs.studyLog.innerHTML = entries
      .map((e) => `<div class="log-row"><span class="log-when">D${dayOf(e.created_at)} ${fmtHM(e.created_at)}</span><span class="log-text">${esc(alertText(e, state))}</span></div>`)
      .join('');
  }

  function update(state) {
    latestState = state;
    const o = state.operator;
    const ops = state.ops;

    // ── wellbeing ──
    const hpPct = (o.hp / o.maxHp) * 100;
    setBar(refs.mHpBar, hpPct, levelClass(hpPct, 55, 30));
    refs.mHpVal.textContent = `${Math.round(o.hp)}/${o.maxHp}`;
    setBar(refs.mStamBar, o.stamina, levelClass(o.stamina, 40, 20));
    refs.mStamVal.textContent = `${Math.round(o.stamina)}%`;
    setBar(refs.mFocusBar, o.focus, levelClass(o.focus, 40, 20));
    refs.mFocusVal.textContent = `${Math.round(o.focus)}%`;
    setBar(refs.mStressBar, o.stress, o.stress >= 70 ? 'is-crimson' : o.stress >= 45 ? 'is-amber' : 'is-emerald');
    refs.mStressVal.textContent = `${Math.round(o.stress)}%${o.stress >= 70 ? ' ⚠' : ''}`;
    refs.mStressVal.className = `meter-val ${o.stress >= 70 ? 'c-crimson' : ''}`;
    refs.mStressVal.title = o.stress >= 70 ? t('life.stressWarn') : '';
    // S74: high-stress signal on the operator card (warn >= 45%, high >= 70% or sleep debt > 4 h).
    const sig = operatorSignal(state);
    refs.stressSignal.textContent = sig.key ? t(sig.key, sig.params) : '';
    refs.stressSignal.className = `chip stress-signal ${sig.level === 'high' ? 'is-crimson' : 'is-amber'}${sig.key ? ' is-pulse' : ''}${sig.key ? '' : ' hidden'}`;
    refs.stressSignal.classList.toggle('hidden', !sig.key);
    refs.stressSignal.dataset.level = sig.level;
    refs.stressSignal.dataset.stress = String(sig.stress);
    const stressTone = o.stress >= 70 ? 'crimson' : o.stress >= 45 ? 'amber' : 'emerald';
    drawArcGauge(refs.stressArc, o.stress, { ...ARC_SPECS.stress, tone: stressTone });
    refs.stressArcVal.textContent = String(Math.round(o.stress));
    setBar(refs.mSleepBar, (o.sleepDebtH / 10) * 100, o.sleepDebtH >= 5 ? 'is-crimson' : o.sleepDebtH >= 2.5 ? 'is-amber' : 'is-cyan');
    refs.mSleepVal.textContent = t('life.sleepVal', { h: o.sleepDebtH.toFixed(1) });

    // STUDY guard: lock the button with a concrete reason + game-time cooldown countdown
    const avail = studyAvailability(state);
    let studyHint = t('life.wellbeing.hint');
    let studyLabel = t('life.act.study');
    if (!avail.ok) {
      if (avail.reason === 'cooldown') {
        const m = Math.max(1, Math.ceil(avail.cooldownMin));
        studyHint = t('life.study.cooldown', { m });
        studyLabel = t('life.act.studyCooldown', { m });
      } else if (avail.reason === 'stamina') {
        studyHint = t('life.study.lowStamina', { min: STUDY_MIN_STAMINA });
      } else if (avail.reason === 'focus') {
        studyHint = t('life.study.lowFocus', { min: STUDY_MIN_FOCUS });
      } else if (avail.reason === 'maxed') {
        studyHint = t('life.study.maxed');
      }
    }
    refs.studyBtn.disabled = !avail.ok;
    refs.studyBtn.classList.toggle('is-disabled', !avail.ok);
    refs.studyBtn.title = `${previewText(state, 'study')} — ${studyHint}`;
    refs.studyBtnLabel.textContent = studyLabel;
    refs.studyHint.textContent = studyHint;
    refs.studyHint.title = studyHint;
    for (const btn of previewBtns) {
      if (btn.dataset.preview !== 'study') btn.title = previewText(state, btn.dataset.preview);
    }
    if (previewAction) renderPreview();

    // Impaired operator (stress > 70 or sleep debt > 4h): repair work takes 40% longer, focus drops.
    refs.lifeImpaired.classList.toggle('hidden', !isOperationallyImpaired(state));

    // S60: one goal for today — derived from the live state, never saved, done badge follows the check.
    const goal = dailyGoal(state);
    if (goal) {
      refs.dailyGoal.classList.remove('hidden');
      refs.dailyGoal.dataset.goal = goal.id;
      refs.dailyGoal.classList.toggle('is-done', !!goal.done);
      refs.goalLabel.textContent = t('goal.label');
      refs.goalText.textContent = t(goal.key, { target: goal.target });
      refs.goalDone.textContent = t('goal.done');
      refs.goalDone.classList.toggle('hidden', !goal.done);
    } else {
      refs.dailyGoal.classList.add('hidden');
    }

    // ── system ops ──
    for (const c of CONTAINER_ORDER) {
      const st = ops.containers[c].status;
      const el = contRefs[c];
      if (el.textContent !== st) el.textContent = st;
      el.className = `cont-status ${statusClass(st)}`;
    }
    refs.opsUptime.textContent = `${ops.uptimePct.toFixed(2)}%`;
    refs.opsHealth.textContent = `${ops.sysHealthPct}%`;
    refs.opsHealth.className = ops.sysHealthPct >= 80 ? 'c-emerald' : ops.sysHealthPct >= 55 ? 'c-amber' : 'c-crimson';
    refs.opsWatchdog.textContent = ops.lastWatchdogClock == null
      ? t('life.ops.watchdogNone', { n: ops.watchdogChecks })
      : t('life.ops.watchdogVal', { n: ops.watchdogChecks, hm: fmtHM(ops.lastWatchdogClock) });
    const bk = ops.lastBackup;
    if (bk && bk.status !== 'NONE' && bk.clock != null) {
      refs.opsBackup.textContent = t('life.ops.backupVal', { day: bk.day, status: bk.status });
      refs.opsBackup.className = bk.status === 'OK' ? 'c-emerald' : 'c-crimson';
    } else {
      refs.opsBackup.textContent = t('life.ops.backupNone');
      refs.opsBackup.className = 'dim';
    }
    const drill = ops.restoreDrill;
    refs.opsDrill.textContent = drill.verified ? t('life.ops.verified') : t('life.ops.notVerified');
    refs.opsDrill.className = drill.verified ? 'c-emerald' : 'c-amber';
    const today = dayOf(state.clockMin);
    const drilledToday = drill.lastDrillDay === today;
    // S38: explain a failed backup and show when the next 03:00 attempt is due; the drill hint
    // says exactly why it is blocked instead of a generic "needs a successful backup".
    const bkHour = seed && seed.constants && seed.constants.backupHour != null ? seed.constants.backupHour : 3;
    const nextBkDay = state.clockMin % 1440 < bkHour * 60 ? today : today + 1;
    const backupOk = !!(bk && bk.status === 'OK');
    if (refs.backupHint) {
      if (bk && bk.status === 'FAILED') {
        refs.backupHint.textContent = t('life.ops.backupFail', {
          why: t(`life.ops.backupReason.${bk.reason || 'unknown'}`),
          day: bk.day,
          day2: nextBkDay,
        });
        refs.backupHint.className = 'life-hint c-crimson';
      } else {
        refs.backupHint.textContent = t('life.ops.backupNext', { day: nextBkDay });
        refs.backupHint.className = 'life-hint';
      }
    }
    refs.drillBtn.classList.toggle('is-disabled', drilledToday);
    refs.drillHint.textContent = drilledToday
      ? t('life.ops.drillDone', { day: today })
      : !backupOk
        ? t('life.ops.drillNeedsBackup', { day: nextBkDay })
        : t('life.ops.drillHint');
    renderWhy(refs.whyBackup, 'backup', state, seed);

    // ── skills ──
    refs.skillsSub.textContent = t('life.skills.sub', { xp: o.xp, lv: o.level });
    for (const key of SKILLS) {
      const s = o.skills[key];
      const maxed = s.lv >= SKILL_MAX_LEVEL;
      const pct = maxed ? 100 : s.pct;
      skillRefs[key].bar.style.width = `${clamp(pct, 0, 100).toFixed(0)}%`;
      skillRefs[key].bar.className = `bar-fill ${maxed ? 'is-emerald' : pct >= 66 ? 'is-cyan' : pct >= 33 ? 'is-steel' : 'is-amber'}`;
      skillRefs[key].lv.textContent = maxed ? t('life.skills.max') : t('life.skills.lv', { lv: s.lv });
      skillRefs[key].lv.className = `skill-lv ${maxed ? 'c-emerald' : ''}`;
    }
    refs.opXp.textContent = String(o.xp);
    refs.opLevel.textContent = String(o.level);
    renderStudyLog(state);

    // ── AI node summary ──
    const ai = state.ai;
    const relay = state.energy.relays.AI_NODE;
    const inv = state.energy.inverter;
    const running = !!(relay && relay.on && !inv.blackout);
    const reservedTag = t('ai.gauges.reserved');
    refs.lnTier.textContent = ai.label;
    refs.lnAcc.textContent = `${Math.round(ai.accuracy * 100)}%`;
    refs.lnVram.textContent = running ? `${ai.vramGB.toFixed(1)} GB` : `0.0 GB · ${reservedTag}`;
    refs.lnRam.textContent = running ? `${ai.ramGB.toFixed(1)} GB` : `0.0 GB · ${reservedTag}`;
    refs.lnState.textContent = running
      ? t('life.node.relayOn', { w: Math.round(relay.drawW || relay.watts) })
      : t('life.node.relayOff');
    refs.lnState.className = `runway-note ${running ? '' : 'is-warn'}`;

    // ── settings (seed / volume / motion) ──
    refs.setSeed.textContent = formatSeedInt(state.meta && state.meta.worldSeed);
    refs.setSeed.title = t('life.settings.seedHint');
    const volPct = Math.round((Number.isFinite(state.settings.volume) ? state.settings.volume : 0.7) * 100);
    if (Number(refs.setVol.value) !== volPct) refs.setVol.value = String(volPct);
    refs.setVolVal.textContent = `${volPct}%`;
    // S27/S52: SFX + music + ambience sliders (0..100, default 100%).
    const sfxPct = Math.round((Number.isFinite(state.settings.sfxVolume) ? state.settings.sfxVolume : 1) * 100);
    if (Number(refs.setSfx.value) !== sfxPct) refs.setSfx.value = String(sfxPct);
    refs.setSfxVal.textContent = `${sfxPct}%`;
    const musicPct = Math.round((Number.isFinite(state.settings.musicVolume) ? state.settings.musicVolume : 1) * 100);
    if (Number(refs.setMusic.value) !== musicPct) refs.setMusic.value = String(musicPct);
    refs.setMusicVal.textContent = `${musicPct}%`;
    const ambPct = Math.round((Number.isFinite(state.settings.ambienceVolume) ? state.settings.ambienceVolume : 1) * 100);
    if (Number(refs.setAmb.value) !== ambPct) refs.setAmb.value = String(ambPct);
    refs.setAmbVal.textContent = `${ambPct}%`;
    const rm = !!state.settings.reduceMotion;
    refs.setMotionBtn.textContent = rm ? t('life.settings.motionOn') : t('life.settings.motionOff');
    refs.setMotionBtn.classList.toggle('is-on', rm);
    refs.setMotionBtn.setAttribute('aria-pressed', rm ? 'true' : 'false');
    const al = !!state.settings.autoLights;
    refs.setAutoLightsBtn.textContent = al ? t('life.settings.motionOn') : t('life.settings.motionOff');
    refs.setAutoLightsBtn.classList.toggle('is-on', al);
    refs.setAutoLightsBtn.setAttribute('aria-pressed', al ? 'true' : 'false');

    // ── achievements (global store across runs) ──
    const ach = (ctx.getAchievements && ctx.getAchievements()) || { unlocked: {} };
    refs.achSub.textContent = t('life.ach.sub', { n: unlockedCount(ach), total: ACHIEVEMENTS.length });
    for (const def of ACHIEVEMENTS) {
      const el = achRefs[def.id];
      if (el) el.classList.toggle('is-unlocked', isUnlocked(ach, def.id));
    }
  }

  return { update };
}
