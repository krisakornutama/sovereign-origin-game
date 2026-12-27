// src/ui/shell.js — persistent OS shell: top status bar, left rail, bottom container strip,
// badge computation, toasts and the single modal layer. Updated every frame from main.js.

import { t, fmtNum } from '../i18n.js';
import { dayOf, fmtHM, round, clamp, pad2 } from '../util.js';
import { computeRunway } from '../simulation.js';
import { isAlertActive } from '../alerts.js';
import { icon, weatherIcon, esc, statusClass } from './dom.js';
import { animateNumber } from './motion.js';
import { aiReportKey, isAiReportSeen } from '../ai.js';

export const TABS = [
  { id: 'command', icon: 'command', key: 'tab.command' },
  { id: 'energy', icon: 'energy', key: 'tab.energy' },
  { id: 'farm', icon: 'farm', key: 'tab.farm' },
  { id: 'warroom', icon: 'warroom', key: 'tab.warroom' },
  { id: 'ai', icon: 'ai', key: 'tab.ai' },
  { id: 'life', icon: 'life', key: 'tab.life' },
];

function activePrefix(state, prefix, maxAge = 300) {
  for (const [k, st] of Object.entries(state.alertState || {})) {
    if (st.active && k.startsWith(prefix) && state.clockMin - st.lastSentClock <= maxAge) return true;
  }
  return false;
}

/** Alert dots per tab: { tabId: 'crit' | 'warn' | null }. */
export function computeBadges(state) {
  const b = { command: null, energy: null, farm: null, warroom: null, ai: null, life: null };
  const inv = state.energy.inverter;
  const run = computeRunway(state);
  const spoilC = state.freezer.spoilC;

  if (inv.blackout || isAlertActive(state, 'BATT_CRITICAL')) b.energy = 'crit';
  else if (isAlertActive(state, 'BATT_LOW') || isAlertActive(state, 'BATT_HOT')) b.energy = 'warn';

  if (isAlertActive(state, 'FREEZER_CRIT') || run < 2) b.farm = 'crit';
  else if (
    isAlertActive(state, 'FREEZER_WARN') ||
    state.freezer.tempC > spoilC ||
    isAlertActive(state, 'SOIL_DRY') ||
    isAlertActive(state, 'TANK_EMPTY') ||
    isAlertActive(state, 'FEED_EMPTY') ||
    isAlertActive(state, 'FOOD_LOW') ||
    isAlertActive(state, 'FOOD_CRITICAL')
  ) b.farm = 'warn';

  const crisis = state.crisis && state.crisis.active ? state.crisis.active : null;
  if (crisis && crisis.severity === 'critical') b.warroom = 'crit';
  else if (inv.blackout || isAlertActive(state, 'FREEZER_CRIT') || run < 2) b.warroom = 'crit';
  else if (
    crisis ||
    state.weather.current === 'STORM' ||
    state.ops.containers.EMQX.status === 'WARN' ||
    activePrefix(state, 'STORM_START:') ||
    isAlertActive(state, 'BATT_LOW')
  ) b.warroom = 'warn';

  if (isAlertActive(state, 'BURNOUT_RISK') || activePrefix(state, 'BACKUP_FAIL:') || activePrefix(state, 'DRILL_FAIL:')) b.life = 'warn';
  if (activePrefix(state, 'RULE:rule-01')) b.ai = 'warn';
  // S17e: an unseen AI report also lights the AI rail dot (same badge as an alert dot).
  const reportKey = aiReportKey(state);
  if (reportKey && !isAiReportSeen(state, reportKey)) b.ai = 'warn';

  const crit = Object.values(b).includes('crit');
  const warn = Object.values(b).includes('warn');
  b.command = crit ? 'crit' : warn ? 'warn' : null;
  return b;
}

export function computeMode(state) {
  const inv = state.energy.inverter;
  const run = computeRunway(state);
  const crisis = state.crisis && state.crisis.active ? state.crisis.active : null;
  if (crisis && crisis.severity === 'critical') return 'critical';
  if (inv.blackout || isAlertActive(state, 'FREEZER_CRIT') || isAlertActive(state, 'FOOD_CRITICAL') || run < 2) return 'critical';
  if (state.weather.current === 'STORM') return 'storm';
  if (state.energy.battery.soc < 25 || isAlertActive(state, 'BATT_LOW') || isAlertActive(state, 'FREEZER_WARN')) return 'lowbatt';
  return '';
}

function sevIcon(sev) {
  if (sev === 'critical') return icon('critical');
  if (sev === 'warn') return icon('warn');
  return icon('info');
}

export function createShell({ actions }) {
  const topbar = document.getElementById('topbar');
  const rail = document.getElementById('rail');
  const bottombar = document.getElementById('bottombar');
  const toastRoot = document.getElementById('toast-root');
  const modalRoot = document.getElementById('modal-root');

  const lang = document.documentElement.dataset.lang || 'th';
  const speedLabel = (s) => (s === 0 ? t('top.pause') : `${s}X`);

  topbar.innerHTML = `
    <div class="tb-brand">
      <span class="c-cyan">${icon('logo')}</span>
      <span class="tb-title">SOVEREIGN ORIGIN OS</span>
    </div>
    <div class="tb-sep"></div>
    <div class="tb-clock"><span data-b="day">DAY 01</span> · <span data-b="hm">06:00</span></div>
    <div class="tb-sep"></div>
    <div class="tb-weather">
      <span data-b="wxIcon" class="wx-SUNNY">${icon('sun')}</span>
      <span class="wx-name" data-b="wxName"></span>
      <span class="wx-temp" data-b="wxTemp"></span>
    </div>
    <div class="tb-sep"></div>
    <div class="tb-item"><span class="tb-label">${t('top.runway')}</span><span class="tb-value c-emerald" data-b="runway"></span></div>
    <div class="tb-item"><span class="tb-label">${t('top.batt')}</span><span class="tb-value" data-b="batt"></span></div>
    <div class="tb-item"><span class="tb-label">${t('top.hp')}</span><span class="tb-value" data-b="hp"></span></div>
    <div class="tb-item"><span class="tb-label">${t('top.stress')}</span><span class="tb-value" data-b="stress"></span></div>
    <div class="tb-spacer"></div>
    <div class="speed-group" role="group" aria-label="speed">
      ${[0, 1, 2, 4].map((s) => `<button class="speed-btn" data-action="set-speed" data-speed="${s}">${speedLabel(s)}</button>`).join('')}
    </div>
    <button class="icon-btn" data-action="toggle-mute" data-b="muteBtn" title="${t('top.mute')}">${icon('unmute')}</button>
    <button class="icon-btn" data-action="toggle-mixer" data-b="mixerBtn" title="${t('top.mixer')}" aria-label="${t('top.mixer')}" aria-haspopup="dialog" aria-expanded="false">${icon('sliders')}</button>
    <button class="icon-btn" data-action="toggle-density" data-b="densityBtn" title="${t('top.calm')}" aria-label="${t('top.calm')}" aria-pressed="false">${icon('focus')}</button>
    <button class="icon-btn" data-action="open-settings" data-b="settingsBtn" title="${t('top.settings')}" aria-label="${t('top.settings')}" aria-haspopup="dialog">${icon('gear')}</button>
    <div class="speed-group lang-group" role="group" aria-label="${t('top.lang')}">
      <button class="speed-btn" data-action="set-lang" data-lang="th">TH</button>
      <button class="speed-btn" data-action="set-lang" data-lang="en">EN</button>
    </div>
    <button class="icon-btn" data-action="open-title" data-b="titleBtn" title="${t('top.title')}" aria-label="${t('top.title')}">${icon('home')}</button>
    <button class="icon-btn" data-action="open-about" data-b="aboutBtn" title="${t('top.about')}" aria-label="${t('top.about')}">${icon('info')}</button>
  `;

  rail.innerHTML = TABS.map(
    (tab, i) => `
    <button class="rail-btn" data-action="set-tab" data-tab="${tab.id}" data-b="rail-${tab.id}" title="${t(tab.key)}">
      ${icon(tab.icon)}
      <span class="rail-label">${t(tab.key)}</span>
      <span class="rail-dot" data-b="dot-${tab.id}"></span>
      <span class="rail-key">${i + 1}</span>
    </button>`
  ).join('');

  bottombar.innerHTML = `
    <div class="bb-group">
      ${['API', 'DB', 'EMQX', 'VISION']
        .map(
          (c) =>
            `<span class="bb-item">${icon(c === 'API' ? 'cpu' : c === 'DB' ? 'db' : c === 'EMQX' ? 'radio' : 'warroom')}<b>${c}</b><span class="st" data-c="${c}">–</span></span>`
        )
        .join('')}
    </div>
    <div class="bb-spacer"></div>
    <div class="bb-right">
      <span class="bb-item">${icon('layers')}<span data-b="mem"></span></span>
      <span class="bb-item">${icon('activity')}<span data-b="watchdog"></span></span>
      <span class="bb-strong" data-b="syshealth"></span>
      <span class="bb-item">${icon('shield')}<span data-b="auto"></span></span>
    </div>
  `;

  const body = document.body;
  const toastTimers = new Set();
  const toastMeta = new Map(); // S37: per-toast dismiss timer + repeat counter
  const refs = {
    day: topbar.querySelector('[data-b="day"]'),
    hm: topbar.querySelector('[data-b="hm"]'),
    wxIcon: topbar.querySelector('[data-b="wxIcon"]'),
    wxName: topbar.querySelector('[data-b="wxName"]'),
    wxTemp: topbar.querySelector('[data-b="wxTemp"]'),
    runway: topbar.querySelector('[data-b="runway"]'),
    batt: topbar.querySelector('[data-b="batt"]'),
    hp: topbar.querySelector('[data-b="hp"]'),
    stress: topbar.querySelector('[data-b="stress"]'),
    muteBtn: topbar.querySelector('[data-b="muteBtn"]'),
    mixerBtn: topbar.querySelector('[data-b="mixerBtn"]'),
    densityBtn: topbar.querySelector('[data-b="densityBtn"]'),
    speedBtns: Array.from(topbar.querySelectorAll('.speed-btn[data-speed]')),
    langBtns: Array.from(topbar.querySelectorAll('.lang-btn, .lang-group .speed-btn')),
    railBtns: {},
    dots: {},
    containers: {},
    mem: bottombar.querySelector('[data-b="mem"]'),
    watchdog: bottombar.querySelector('[data-b="watchdog"]'),
    syshealth: bottombar.querySelector('[data-b="syshealth"]'),
    auto: bottombar.querySelector('[data-b="auto"]'),
  };
  for (const tab of TABS) {
    refs.railBtns[tab.id] = rail.querySelector(`[data-b="rail-${tab.id}"]`);
    refs.dots[tab.id] = rail.querySelector(`[data-b="dot-${tab.id}"]`);
  }
  for (const c of ['API', 'DB', 'EMQX', 'VISION']) refs.containers[c] = bottombar.querySelector(`[data-c="${c}"]`);

  let activeTab = 'command';
  let lastBadges = {};
  let lastMute = null;
  let lastCalm = null; // S59c: calm console (device pref uiDensity)

  // ── S52: top-bar audio mixer popover (non-blocking — the game keeps running under it) ──
  // One shared panel in <body> (rebuilt safely when createShell re-runs on language switch / New Game).
  const MIXER_ROWS = [
    { input: 'volume', val: 'mixerMasterVal', key: 'life.settings.volume', dflt: 0.7 },
    { input: 'sfxVolume', val: 'mixerSfxVal', key: 'life.settings.sfxVolume', dflt: 1 },
    { input: 'musicVolume', val: 'mixerMusicVal', key: 'life.settings.musicVolume', dflt: 1 },
    { input: 'ambienceVolume', val: 'mixerAmbVal', key: 'life.settings.ambienceVolume', dflt: 1 },
  ];
  document.getElementById('mixer-pop')?.remove();
  const mixerPop = document.createElement('div');
  mixerPop.id = 'mixer-pop';
  mixerPop.className = 'mixer-pop hidden';
  mixerPop.setAttribute('role', 'dialog');
  mixerPop.setAttribute('aria-label', t('mixer.title'));
  mixerPop.innerHTML = `
    <div class="mixer-head">
      <span class="mixer-title">${t('mixer.title')}</span>
      <button class="icon-btn mixer-close" data-action="close-mixer" title="${t('top.mixer')}" aria-label="${t('top.mixer')}">${icon('x')}</button>
    </div>
    <div class="mixer-rows">
      ${MIXER_ROWS.map(
        (r) => `
      <label class="set-row" for="mixer-${r.input}">
        <span class="set-label">${t(r.key)}</span>
        <input class="set-range" id="mixer-${r.input}" type="range" min="0" max="100" step="5" value="${Math.round(r.dflt * 100)}" data-input="${r.input}" aria-label="${t(r.key)}" />
        <b class="set-val" data-b="${r.val}">${Math.round(r.dflt * 100)}%</b>
      </label>`
      ).join('')}
    </div>
    <div class="mixer-foot">${t('mixer.hint')}</div>
  `;
  document.body.appendChild(mixerPop);
  const mixerRefs = {};
  for (const r of MIXER_ROWS) {
    mixerRefs[r.input] = {
      input: mixerPop.querySelector(`[data-input="${r.input}"]`),
      val: mixerPop.querySelector(`[data-b="${r.val}"]`),
    };
  }
  let mixerOpen = false;
  function setMixerOpen(open) {
    if (!mixerPop) return;
    mixerOpen = !!open;
    mixerPop.classList.toggle('hidden', !mixerOpen);
    refs.mixerBtn?.classList.toggle('is-on', mixerOpen);
    refs.mixerBtn?.setAttribute('aria-expanded', mixerOpen ? 'true' : 'false');
  }
  function closeMixer() {
    setMixerOpen(false);
  }

  function setActiveTab(id) {
    activeTab = id;
    for (const tab of TABS) {
      const btn = refs.railBtns[tab.id];
      if (btn) btn.classList.toggle('is-active', tab.id === id);
      const sec = document.getElementById(`tab-${tab.id}`);
      if (sec) sec.classList.toggle('is-active', tab.id === id);
    }
    const btn = refs.railBtns[id];
    if (btn) btn.setAttribute('aria-current', 'page');
    for (const other of TABS) {
      if (other.id !== id) refs.railBtns[other.id]?.removeAttribute('aria-current');
    }
  }

  function update(state) {
    const day = dayOf(state.clockMin);
    const hm = fmtHM(state.clockMin);
    refs.day.textContent = t('top.dayN', { n: pad2(day) });
    refs.hm.textContent = hm;
    const wx = state.weather.current;
    if (refs.wxIcon.dataset.wx !== wx) {
      refs.wxIcon.dataset.wx = wx;
      refs.wxIcon.innerHTML = weatherIcon(wx);
      refs.wxIcon.className = `wx-${wx}`;
    }
    refs.wxName.textContent = t(`weather.${wx}`);
    refs.wxTemp.textContent = `${Math.round(state.weather.tempC)}°C`;

    const runway = computeRunway(state);
    const C = state.energy.battery;
    const inv = state.energy.inverter;
    animateNumber(refs.runway, runway, (v) => `${v.toFixed(1)}d`);
    refs.runway.className = `tb-value ${runway < 7 ? 'c-crimson' : runway < 14 ? 'c-amber' : 'c-emerald'}`;
    animateNumber(refs.batt, C.soc, (v) => `${Math.round(v)}%`);
    refs.batt.className = `tb-value ${inv.blackout ? 'c-crimson' : C.soc < 20 ? 'c-crimson' : C.soc < 35 ? 'c-amber' : 'c-cyan'}`;
    animateNumber(refs.hp, state.operator.hp, (v) => `${Math.round(v)}`);
    refs.hp.className = `tb-value ${state.operator.hp < 30 ? 'c-crimson' : state.operator.hp < 55 ? 'c-amber' : 'c-emerald'}`;
    animateNumber(refs.stress, state.operator.stress, (v) => `${Math.round(v)}%`);
    refs.stress.className = `tb-value ${state.operator.stress > 80 ? 'c-crimson' : state.operator.stress > 60 ? 'c-amber' : 'c-text'}`;

    for (const btn of refs.speedBtns) btn.classList.toggle('is-active', Number(btn.dataset.speed) === state.settings.speed);
    for (const btn of refs.langBtns) btn.classList.toggle('is-active', btn.dataset.lang === lang);

    if (lastMute !== state.settings.muted) {
      lastMute = state.settings.muted;
      refs.muteBtn.innerHTML = icon(state.settings.muted ? 'mute' : 'unmute');
      refs.muteBtn.classList.toggle('is-off', state.settings.muted);
      refs.muteBtn.title = state.settings.muted ? t('top.unmute') : t('top.mute');
    }

    // S59c: calm console (device pref uiDensity) — the button mirrors the html data attribute.
    if (refs.densityBtn) {
      const calm = !!(typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset.density === 'calm');
      if (lastCalm !== calm) {
        lastCalm = calm;
        refs.densityBtn.classList.toggle('is-on', calm);
        refs.densityBtn.setAttribute('aria-pressed', calm ? 'true' : 'false');
        refs.densityBtn.title = t('top.calm');
      }
    }

    // S52: the mixer popover follows state every frame (New Game / import / language switch included).
    for (const r of MIXER_ROWS) {
      const el = mixerRefs[r.input];
      if (!el || !el.input || !el.val) continue;
      const raw = state.settings[r.input];
      const pct = Math.round((Number.isFinite(raw) ? raw : r.dflt) * 100);
      if (Number(el.input.value) !== pct) el.input.value = String(pct);
      if (el.val.textContent !== `${pct}%`) el.val.textContent = `${pct}%`;
    }

    // badges
    const badges = computeBadges(state);
    for (const tab of TABS) {
      const level = badges[tab.id];
      if (lastBadges[tab.id] !== level) {
        lastBadges[tab.id] = level;
        const btn = refs.railBtns[tab.id];
        btn.classList.toggle('has-alert', !!level);
        btn.classList.toggle('is-crit', level === 'crit');
        refs.dots[tab.id].classList.toggle('is-crit', level === 'crit');
      }
    }

    // bottom strip
    const ops = state.ops;
    for (const c of ['API', 'DB', 'EMQX', 'VISION']) {
      const st = ops.containers[c].status;
      const el = refs.containers[c];
      if (el.dataset.st !== st) {
        el.dataset.st = st;
        el.textContent = t(`status.${st}`);
        el.className = `st ${statusClass(st)}`;
      }
    }
    refs.mem.textContent = `${t('bb.mem')} ${ops.memMiB}MiB`;
    refs.watchdog.textContent = `${t('bb.watchdog')} ${ops.watchdogChecks}`;
    refs.syshealth.textContent = `${t('bb.syshealth')} ${ops.sysHealthPct}%`;
    refs.syshealth.className = `bb-strong ${ops.sysHealthPct >= 80 ? 'c-emerald' : ops.sysHealthPct >= 55 ? 'c-amber' : 'c-crimson'}`;
    const bk = ops.lastBackup && ops.lastBackup.status !== 'NONE' ? ops.lastBackup.status : '';
    refs.auto.textContent = `${t('bb.auto')} ${ops.autoRecovery}${bk ? ` · ${t('bb.backup')} ${bk}` : ''}`;

    // body mode (edge glow)
    const mode = computeMode(state);
    if ((body.dataset.mode || '') !== mode) {
      if (mode) body.dataset.mode = mode;
      else delete body.dataset.mode;
    }
  }

  const MAX_TOASTS = 2; // S37: at most 2 visible so the right column stays readable
  function scheduleDismiss(el, ms) {
    const timer = setTimeout(() => {
      toastTimers.delete(timer);
      toastMeta.delete(el);
      el.classList.add('is-out');
      setTimeout(() => el.remove(), 260);
    }, ms);
    toastTimers.add(timer);
    return timer;
  }

  function toast(text, severity = 'info', ms = 4200, opts = {}) {
    if (!toastRoot) return;
    const badge = opts && opts.badge ? opts.badge : null;
    // S37: a repeated identical toast (no medal) bumps a ×N counter in the newest live toast
    // instead of pushing another copy that hides the cards behind it.
    const live = Array.from(toastRoot.children).filter((c) => !c.classList.contains('is-out'));
    const last = live[live.length - 1];
    if (!badge && last && last.dataset.text === text && last.dataset.severity === severity) {
      const meta = toastMeta.get(last);
      if (meta) {
        meta.count += 1;
        clearTimeout(meta.timer);
        last.style.setProperty('--toast-life', `${ms}ms`);
        const countEl = last.querySelector('.toast-count');
        if (countEl) {
          countEl.textContent = `×${meta.count}`;
          countEl.hidden = false;
        }
        meta.timer = scheduleDismiss(last, ms);
        return;
      }
    }
    // S42: keep toasts (directive offer / milestone) are never evicted by routine info feedback;
    // a keep toast may still evict ordinary ones, and a full row of keep toasts evicts the oldest keep.
    const keep = !!(opts && opts.keep);
    while (toastRoot.children.length >= MAX_TOASTS) {
      // S37: warnings/critical outrank info toasts when the stack is full, so an important
      // notice is not evicted by routine feedback.
      const kids = Array.from(toastRoot.children);
      const pool = keep ? kids : kids.filter((c) => c.dataset.keep !== '1');
      if (!pool.length) break;
      const victim = pool.find((c) => c.dataset.severity !== 'warn' && c.dataset.severity !== 'critical') || pool[0];
      const fm = toastMeta.get(victim);
      if (fm) {
        clearTimeout(fm.timer);
        toastMeta.delete(victim);
      }
      toastRoot.removeChild(victim);
    }
    if (toastRoot.children.length >= MAX_TOASTS) return; // S42: 2 keep toasts already on screen
    const el = document.createElement('div');
    const tier = badge ? (['bronze', 'silver', 'gold'].includes(badge.tier) ? badge.tier : 'bronze') : '';
    const stars = badge ? Math.max(1, Math.min(3, Number(badge.stars) || 1)) : 0;
    el.className = `toast is-${severity}${badge ? ` has-medal is-medal-${tier}` : ''}`;
    el.dataset.text = text;
    el.dataset.severity = severity;
    if (keep) el.dataset.keep = '1';
    // S25: the accent lifetime bar in styles/notify.css follows the same ms as the dismiss timer.
    el.style.setProperty('--toast-life', `${ms}ms`);
    const badgeHtml = badge
      ? `<span class="toast-medal is-${tier}" title="${esc(badge.label || '')}">${'★'.repeat(stars)}</span>`
      : '';
    el.innerHTML = `${sevIcon(severity)}<span class="toast-text">${esc(text)}</span><span class="toast-count" hidden></span>${badgeHtml}`;
    toastRoot.appendChild(el);
    toastMeta.set(el, { count: 1, timer: scheduleDismiss(el, ms) });
  }

  function openModal({ kicker = '', title = '', desc = '', tone = '', stats = [], actions: modalActions = [], extraHtml = '', cls = '' }) {
    if (!modalRoot) return;
    closeMixer(); // S52: a modal layer opens above the popover — put the mixer away
    const statsHtml = stats.length
      ? `<div class="modal-stats">${stats
          .map((s) => `<div class="modal-stat"><span>${esc(s.label)}</span><b class="${s.cls || ''}">${esc(s.value)}</b></div>`)
          .join('')}</div>`
      : '';
    const actionsHtml = modalActions
      .map((a) => {
        const data = Object.entries(a.dataset || {})
          .map(([k, v]) => ` data-${k}="${esc(v)}"`)
          .join('');
        return `<button class="btn ${a.kind || 'btn-ghost'}" data-action="${esc(a.action)}"${data}>${esc(a.label)}</button>`;
      })
      .join('');
    modalRoot.innerHTML = `
      <div class="modal-backdrop${tone ? ` is-${esc(tone)}` : ''}" data-action="modal-backdrop">
        <div class="modal ${tone ? `is-${tone}` : ''}${cls ? ` ${esc(cls)}` : ''}" role="dialog" aria-modal="true">
          ${kicker ? `<div class="modal-kicker">${esc(kicker)}</div>` : ''}
          <div class="modal-title">${esc(title)}</div>
          ${desc ? `<div class="modal-desc">${esc(desc)}</div>` : ''}
          ${extraHtml}
          ${statsHtml}
          ${actionsHtml ? `<div class="modal-actions">${actionsHtml}</div>` : ''}
        </div>
      </div>`;
  }

  function closeModal() {
    if (modalRoot) modalRoot.innerHTML = '';
  }

  function isModalOpen() {
    return !!(modalRoot && modalRoot.firstChild);
  }

  // S52: clicking outside the popover (or pressing Esc) closes it through setMixerOpen so the
  // button state and the internal flag stay in sync. Stale listeners from a rebuilt shell only
  // touch their own (removed) nodes, which is a harmless no-op.
  document.addEventListener('pointerdown', (e) => {
    if (!mixerOpen) return;
    if (e.target && e.target.closest && (e.target.closest('#mixer-pop') || e.target.closest('[data-action="toggle-mixer"]'))) return;
    setMixerOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const pop = document.getElementById('mixer-pop');
    if (pop && !pop.classList.contains('hidden')) closeMixer();
  });

  setActiveTab(activeTab);

  return {
    update,
    setActiveTab,
    getActiveTab: () => activeTab,
    toast,
    openModal,
    closeModal,
    isModalOpen,
    // S52: mixer popover controls (main.js dispatchClick → toggle-mixer / close-mixer).
    toggleMixer: () => setMixerOpen(!mixerOpen),
    closeMixer,
    isMixerOpen: () => mixerOpen,
  };
}
