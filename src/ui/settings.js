// src/ui/settings.js — S54: SETTINGS modal body (browser-only UI, pure string builders).
// One central place for the device-wide options: AUDIO (4-channel mixer sliders, sound on/off,
// test sounds), GAMEPLAY (language, reduce motion, auto lights, replay tutorial) and DATA
// (seed, export / import, reset settings without deleting the save). DISPLAY (S55) and
// ACCESSIBILITY (S56) will be added as further groups. All labels go through t(); the modal
// shell (open/close, pause, Esc, backdrop, focus) is the existing #modal-root layer.

import { t } from '../i18n.js';
import { icon, esc } from './dom.js';
import { formatSeedInt } from '../util.js';

export const AUDIO_ROWS = [
  { input: 'volume', dflt: 0.7, labelKey: 'life.settings.volume' },
  { input: 'sfxVolume', dflt: 1, labelKey: 'life.settings.sfxVolume' },
  { input: 'musicVolume', dflt: 1, labelKey: 'life.settings.musicVolume' },
  { input: 'ambienceVolume', dflt: 1, labelKey: 'life.settings.ambienceVolume' },
];

export const SOUND_KEYS = ['siren', 'intruder', 'thunder', 'storm', 'wind', 'rain'];

const pctOf = (settings, key, dflt) => {
  const raw = settings ? settings[key] : undefined;
  return Math.round((Number.isFinite(raw) ? raw : dflt) * 100);
};

const onOff = (on) => (on ? t('life.settings.motionOn') : t('life.settings.motionOff'));

/** Markup injected into shell.openModal({ extraHtml }) while modalKind === 'settings'. */
export function settingsHtml(state) {
  const st = (state && state.settings) || {};
  const lang = st.lang === 'en' ? 'en' : 'th';
  const seed =
    state && state.meta && Number.isFinite(state.meta.worldSeed) ? formatSeedInt(state.meta.worldSeed) : '—';
  // S59c: calm console is a device pref rendered on <html data-density="calm">.
  const calm = typeof document !== 'undefined' && !!document.documentElement && document.documentElement.dataset.density === 'calm';
  return `
  <div class="settings" data-b="settingsRoot">
    <section class="settings-group" data-group="audio" aria-label="${esc(t('life.settings.audio'))}">
      <h3 class="settings-h">${esc(t('life.settings.audio'))}</h3>
      ${AUDIO_ROWS.map((r) => {
        const pct = pctOf(st, r.input, r.dflt);
        return `
      <label class="set-row" for="settings-${r.input}">
        <span class="set-label">${esc(t(r.labelKey))}</span>
        <input class="set-range" id="settings-${r.input}" type="range" min="0" max="100" step="5" value="${pct}" data-input="${r.input}" data-b="settings-input-${r.input}" aria-label="${esc(t(r.labelKey))}" />
        <b class="set-val" data-b="settings-val-${r.input}">${pct}%</b>
      </label>`;
      }).join('')}
      <div class="set-row">
        <span class="set-label">${esc(t('settings.muteRow'))}</span>
        <button class="btn btn-sm set-toggle${st.muted ? '' : ' is-on'}" data-action="toggle-mute" data-b="settings-b-mute" aria-pressed="${st.muted ? 'false' : 'true'}">${onOff(!st.muted)}</button>
      </div>
      <div class="set-row set-row-sound">
        <span class="set-label">${esc(t('life.settings.soundTest'))}</span>
        <div class="set-sound-grid">
          ${SOUND_KEYS.map(
            (k) => `<button class="btn btn-xs btn-cyan" data-action="test-sound" data-sound="${k}">${esc(t(`life.soundtest.${k}`))}</button>`
          ).join('')}
        </div>
      </div>
    </section>
    <section class="settings-group" data-group="gameplay" aria-label="${esc(t('settings.game.h'))}">
      <h3 class="settings-h">${esc(t('settings.game.h'))}</h3>
      <div class="set-row">
        <span class="set-label">${esc(t('top.lang'))}</span>
        <span class="speed-group lang-group settings-lang" role="group" aria-label="${esc(t('top.lang'))}">
          <button class="speed-btn${lang === 'th' ? ' is-active' : ''}" data-action="set-lang" data-lang="th" aria-pressed="${lang === 'th' ? 'true' : 'false'}">TH</button>
          <button class="speed-btn${lang === 'en' ? ' is-active' : ''}" data-action="set-lang" data-lang="en" aria-pressed="${lang === 'en' ? 'true' : 'false'}">EN</button>
        </span>
      </div>
      <div class="set-row">
        <span class="set-label">${esc(t('life.settings.motion'))}</span>
        <button class="btn btn-sm set-toggle${st.reduceMotion ? ' is-on' : ''}" data-action="toggle-reduce-motion" data-b="settings-b-motion" aria-pressed="${st.reduceMotion ? 'true' : 'false'}">${onOff(!!st.reduceMotion)}</button>
      </div>
      <div class="set-row">
        <span class="set-label">${esc(t('life.settings.autoLights'))}</span>
        <button class="btn btn-sm set-toggle${st.autoLights ? ' is-on' : ''}" data-action="toggle-auto-lights" data-b="settings-b-autolights" aria-pressed="${st.autoLights ? 'true' : 'false'}">${onOff(!!st.autoLights)}</button>
      </div>
      <div class="set-row">
        <span class="set-label">${esc(t('settings.calmRow'))}</span>
        <button class="btn btn-sm set-toggle${calm ? ' is-on' : ''}" data-action="toggle-density" data-b="settings-b-density" aria-pressed="${calm ? 'true' : 'false'}">${onOff(calm)}</button>
      </div>
      <div class="set-row">
        <span class="set-label">${esc(t('life.settings.tutorial'))}</span>
        <button class="btn btn-sm settings-tutorial" data-action="restart-tutorial">${icon('book')}${esc(t('life.settings.tutorial'))}</button>
      </div>
    </section>
    <section class="settings-group" data-group="data" aria-label="${esc(t('settings.data.h'))}">
      <h3 class="settings-h">${esc(t('settings.data.h'))}</h3>
      <div class="life-kv"><span>${esc(t('life.settings.seed'))}</span><b data-b="settings-seed">${esc(seed)}</b></div>
      <div class="set-row">
        <span class="set-label">${esc(t('settings.saveRow'))}</span>
        <div class="set-save-row settings-save-row">
          <button class="btn btn-sm btn-cyan" data-action="export-save">${icon('download')}${esc(t('life.settings.export'))}</button>
          <button class="btn btn-sm" data-action="import-save">${icon('upload')}${esc(t('life.settings.import'))}</button>
        </div>
      </div>
      <div class="set-row">
        <span class="set-label">${esc(t('settings.resetRow'))}</span>
        <button class="btn btn-sm btn-danger settings-reset" data-action="reset-settings">${esc(t('settings.reset'))}</button>
      </div>
      <div class="life-hint">${esc(t('settings.resetHint'))}</div>
    </section>
  </div>`;
}

/** Update the live modal in place (slider values/readouts, toggle labels, language buttons, seed). */
export function syncSettingsUi(root, state) {
  if (!root) return;
  const st = (state && state.settings) || {};
  const lang = st.lang === 'en' ? 'en' : 'th';
  for (const r of AUDIO_ROWS) {
    const pct = pctOf(st, r.input, r.dflt);
    const input = root.querySelector(`[data-b="settings-input-${r.input}"]`);
    if (input && Number(input.value) !== pct) input.value = String(pct);
    const val = root.querySelector(`[data-b="settings-val-${r.input}"]`);
    if (val && val.textContent !== `${pct}%`) val.textContent = `${pct}%`;
  }
  const toggle = (key, on) => {
    const el = root.querySelector(`[data-b="settings-b-${key}"]`);
    if (!el) return;
    const txt = onOff(!!on);
    if (el.textContent !== txt) el.textContent = txt;
    el.classList.toggle('is-on', !!on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  };
  toggle('mute', !st.muted);
  toggle('motion', !!st.reduceMotion);
  toggle('autolights', !!st.autoLights);
  toggle('density', typeof document !== 'undefined' && !!document.documentElement && document.documentElement.dataset.density === 'calm');
  for (const btn of root.querySelectorAll('[data-action="set-lang"]')) {
    const on = btn.dataset.lang === lang;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  const seed = root.querySelector('[data-b="settings-seed"]');
  if (seed && state && state.meta && Number.isFinite(state.meta.worldSeed)) {
    seed.textContent = formatSeedInt(state.meta.worldSeed);
  }
}
