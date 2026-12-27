// src/ui/sceneLayer.js — S59a: full-screen "OUTPOST LIFE ▸ SENSES" overlay (eyes-closed listening).
// Browser-only controller for #scene-layer (markup in index.html, paint in styles/scenes.css).
// Three rounds: listen to a real outpost sound (played through the existing AudioEngine), then
// pick what you heard (3 labels, no fail, no score, no state change). The game loop pauses while
// isOpen() is true; Esc / the Close button / gamepad B leave at any time. All copy goes via t().

import { t } from '../i18n.js';
import { icon, esc } from './dom.js';
import { buildSensesPlan, SENSES_PREROLL_MS } from '../scenes/engine.js';

export function createSceneLayer(root, deps = {}) {
  const play = typeof deps.play === 'function' ? deps.play : () => {};
  const isMuted = typeof deps.isMuted === 'function' ? deps.isMuted : () => false;

  let open = false;
  let plan = null;
  let roundIdx = 0;
  let phase = 'idle'; // 'listen' | 'ask' | 'feedback' | 'done'
  let correct = 0;
  let timers = [];
  let lastFocus = null;

  const el = (name) => (root ? root.querySelector(`[data-b="${name}"]`) : null);
  const reduced = () => {
    try {
      if (typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset.reduceMotion === 'on') return true;
      return !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  };
  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers = [];
  }
  function later(fn, ms) {
    const id = setTimeout(() => {
      timers = timers.filter((x) => x !== id);
      fn();
    }, ms);
    timers.push(id);
  }
  function setText(name, text) {
    const n = el(name);
    if (n && n.textContent !== text) n.textContent = text;
  }

  /** Header, step counter, timer bar, muted note and Close button label for the current phase. */
  function paint() {
    if (!root || !plan) return;
    setText('sceneKicker', t('scene.senses.kicker'));
    setText('sceneTitle', t('scene.senses.title'));
    setText('sceneDesc', t('scene.senses.desc'));
    setText('sceneStep', phase === 'done' ? '' : `${roundIdx + 1} / ${plan.rounds.length}`);
    const note = el('sceneNote');
    if (note) {
      const muted = !!isMuted();
      note.textContent = muted ? t('scene.senses.muted') : '';
      note.classList.toggle('hidden', !muted);
    }
    const close = el('sceneClose');
    if (close) {
      const done = phase === 'done';
      const label = done ? t('scene.senses.close') : t('scene.senses.quit');
      if (close.textContent !== label) close.textContent = label;
      close.classList.toggle('btn-primary', done);
      close.classList.toggle('btn-ghost', !done);
    }
    root.dataset.phase = phase;
    if (phase === 'done') delete root.dataset.round;
    else root.dataset.round = String(roundIdx + 1);
  }

  function startTimerBar(durMs) {
    const bar = el('sceneTimerBar');
    if (!bar) return;
    bar.style.transition = 'none';
    bar.style.width = '0%';
    if (reduced()) {
      bar.style.width = '100%';
      return;
    }
    void bar.offsetWidth; // reflow so the transition restarts cleanly
    bar.style.transition = `width ${durMs}ms linear`;
    bar.style.width = '100%';
  }

  function renderListen() {
    const stage = el('sceneStage');
    if (!stage) return;
    stage.innerHTML = `<div class="scene-listen"><span class="scene-rings" aria-hidden="true"><i></i><i></i><i></i></span><b class="scene-listen-label">${esc(t('scene.senses.listen'))}</b></div>`;
  }

  function renderAsk() {
    const stage = el('sceneStage');
    if (!stage || !plan) return;
    const r = plan.rounds[roundIdx];
    stage.innerHTML = `<div class="scene-ask"><div class="scene-q">${esc(t('scene.senses.ask'))}</div><div class="scene-opts">${r.options
      .map(
        (o, i) =>
          `<button type="button" class="btn btn-sm scene-opt" data-action="senses-answer" data-id="${esc(o.id)}" data-b="senses-opt-${i}">${esc(t(o.labelKey))}</button>`
      )
      .join('')}</div></div>`;
    const first = stage.querySelector('[data-b="senses-opt-0"]');
    if (first) {
      try {
        first.focus({ preventScroll: true });
      } catch {
        first.focus();
      }
    }
  }

  function renderFeedback(chosenId) {
    const stage = el('sceneStage');
    if (!stage || !plan) return;
    const r = plan.rounds[roundIdx];
    const ok = chosenId === r.answer;
    const text = ok ? t('scene.senses.correct', { name: t(r.labelKey) }) : t('scene.senses.wrong', { name: t(r.labelKey) });
    stage.innerHTML = `<div class="scene-fb ${ok ? 'is-ok' : 'is-miss'}" data-b="sceneFb" role="status">${icon(ok ? 'check' : 'info')}<span>${esc(text)}</span></div>`;
  }

  function renderDone() {
    const stage = el('sceneStage');
    if (!stage) return;
    const total = plan ? plan.rounds.length : 0;
    stage.innerHTML = `<div class="scene-done" data-b="sceneDone"><div class="scene-done-title">${esc(t('scene.senses.doneTitle'))}</div><div class="scene-done-sub" data-b="sceneDoneSub">${esc(t('scene.senses.doneSub', { n: correct, total }))}</div></div>`;
  }

  function startRound() {
    clearTimers();
    if (!open || !plan) return;
    phase = 'listen';
    paint();
    renderListen();
    const r = plan.rounds[roundIdx];
    const base = plan.prerollMs || SENSES_PREROLL_MS;
    const preroll = reduced() ? Math.min(base, 350) : base;
    startTimerBar(plan.listenMs);
    later(() => {
      if (open && phase === 'listen') play(r.cue);
    }, preroll);
    later(() => {
      if (open && phase === 'listen') askRound();
    }, plan.listenMs);
  }

  function askRound() {
    if (!open) return;
    phase = 'ask';
    paint();
    renderAsk();
  }

  function finish() {
    clearTimers();
    phase = 'done';
    paint();
    renderDone();
    const close = el('sceneClose');
    if (close) {
      try {
        close.focus({ preventScroll: true });
      } catch {
        close.focus();
      }
    }
  }

  /** Answer the current round (id of one of the three options). Returns false when ignored. */
  function answer(id) {
    if (!open || phase !== 'ask' || !plan) return false;
    const r = plan.rounds[roundIdx];
    if (!r || !r.options.some((o) => o.id === id)) return false;
    phase = 'feedback';
    if (id === r.answer) correct += 1;
    play('click');
    paint();
    renderFeedback(id);
    const fbMs = plan.feedbackMs;
    later(() => {
      if (!open || phase !== 'feedback') return;
      if (roundIdx + 1 < plan.rounds.length) {
        roundIdx += 1;
        startRound();
      } else {
        finish();
      }
    }, fbMs);
    return true;
  }

  function openSenses(state, opts = {}) {
    if (!root || open || !state) return false;
    plan = buildSensesPlan(state, {
      salt: opts.salt,
      rounds: opts.rounds,
      listenMs: opts.listenMs,
      feedbackMs: opts.feedbackMs,
    });
    open = true;
    roundIdx = 0;
    correct = 0;
    phase = 'idle';
    lastFocus = typeof document !== 'undefined' ? document.activeElement : null;
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
    root.dataset.salt = String(plan.salt);
    root.dataset.rounds = String(plan.rounds.length);
    root.dataset.listenMs = String(plan.listenMs);
    paint();
    startRound();
    return true;
  }

  function close() {
    if (!open || !root) return false;
    clearTimers();
    open = false;
    plan = null;
    phase = 'idle';
    roundIdx = 0;
    correct = 0;
    root.classList.add('hidden');
    root.setAttribute('aria-hidden', 'true');
    delete root.dataset.phase;
    delete root.dataset.round;
    delete root.dataset.salt;
    delete root.dataset.rounds;
    delete root.dataset.listenMs;
    const stage = el('sceneStage');
    if (stage) stage.innerHTML = '';
    const bar = el('sceneTimerBar');
    if (bar) {
      bar.style.transition = 'none';
      bar.style.width = '0%';
    }
    try {
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
    } catch {
      /* element gone */
    }
    lastFocus = null;
    return true;
  }

  return {
    isOpen: () => open,
    phase: () => phase,
    round: () => roundIdx,
    correct: () => correct,
    plan: () => plan,
    openSenses,
    answer,
    close,
  };
}
