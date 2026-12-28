// src/ui/sceneLayer.js — S59a/S59b: full-screen overlay for OUTPOST LIFE.
// Two modes share #scene-layer (markup in index.html, paint in styles/scenes.css):
//  • 'senses' (S59a): eyes-closed listening — 3 rounds listen → ask → feedback → done. The game
//    loop pauses while isOpen() is true; Esc / Close / gamepad B leave; no fail, no score, no
//    state change. All copy goes via t().
//  • 'routine' (S59b): daily-life scene (WAKE/SHOWER/KITCHEN/GARDEN/NIGHT) — beats auto-advance,
//    click / Space / Next skips ahead, Esc closes; the loop pauses while it plays; no state change.

import { t } from '../i18n.js';
import { icon, esc } from './dom.js';
import { buildSensesPlan, SENSES_PREROLL_MS } from '../scenes/engine.js';
import { buildRoutine } from '../scenes/life.js';

export function createSceneLayer(root, deps = {}) {
  const play = typeof deps.play === 'function' ? deps.play : () => {};
  const isMuted = typeof deps.isMuted === 'function' ? deps.isMuted : () => false;
  const onFinish = typeof deps.onFinish === 'function' ? deps.onFinish : () => {};

  let open = false;
  let mode = null; // 'senses' | 'routine'
  let plan = null; // senses plan
  let routine = null; // routine plan
  let roundIdx = 0;
  let beatIdx = 0;
  let phase = 'idle'; // senses: 'listen' | 'ask' | 'feedback' | 'done' | 'idle'; routine: 'beat'
  let correct = 0;
  let timers = [];
  let lastFocus = null;
  let finished = false; // S59 Phase 3: reached the end (done card / last beat) — onFinish fires on close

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

  /** Header, step counter, timer bar, muted note and Close button label for the current state. */
  function paint() {
    if (!root || (!plan && !routine)) return;
    const isRoutine = mode === 'routine';
    setText('sceneKicker', t(isRoutine ? 'scene.life.kicker' : 'scene.senses.kicker'));
    setText('sceneTitle', t(isRoutine ? `scene.life.${routine.id}.title` : 'scene.senses.title'));
    setText('sceneDesc', t(isRoutine ? 'scene.life.desc' : 'scene.senses.desc'));
    const total = isRoutine ? routine.beats.length : plan.rounds.length;
    const idx = isRoutine ? beatIdx : roundIdx;
    const atEnd = isRoutine ? beatIdx >= total - 1 : phase === 'done';
    setText('sceneStep', !isRoutine && phase === 'done' ? '' : `${idx + 1} / ${total}`);
    const note = el('sceneNote');
    if (note) {
      const muted = !!isMuted();
      note.textContent = muted ? t('scene.senses.muted') : '';
      note.classList.toggle('hidden', !muted);
    }
    const close = el('sceneClose');
    if (close) {
      const label = atEnd ? t('scene.senses.close') : t(isRoutine ? 'scene.life.close' : 'scene.senses.quit');
      if (close.textContent !== label) close.textContent = label;
      close.classList.toggle('btn-primary', atEnd);
      close.classList.toggle('btn-ghost', !atEnd);
    }
    root.dataset.mode = mode;
    root.dataset.phase = isRoutine ? 'beat' : phase;
    if (isRoutine) {
      root.dataset.scene = routine.id;
      root.dataset.beat = String(beatIdx + 1);
      delete root.dataset.round;
    } else {
      root.dataset.scene = 'senses';
      if (phase === 'done') delete root.dataset.round;
      else root.dataset.round = String(roundIdx + 1);
      delete root.dataset.beat;
    }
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

  function resetTimerBar() {
    const bar = el('sceneTimerBar');
    if (!bar) return;
    bar.style.transition = 'none';
    bar.style.width = '0%';
  }

  // ── senses (S59a) ──────────────────────────────────────────────────────────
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
    if (!open || mode !== 'senses' || !plan) return;
    phase = 'listen';
    paint();
    renderListen();
    const r = plan.rounds[roundIdx];
    const base = plan.prerollMs || SENSES_PREROLL_MS;
    const preroll = reduced() ? Math.min(base, 350) : base;
    startTimerBar(plan.listenMs);
    later(() => {
      if (open && mode === 'senses' && phase === 'listen') play(r.cue);
    }, preroll);
    later(() => {
      if (open && mode === 'senses' && phase === 'listen') askRound();
    }, plan.listenMs);
  }

  function askRound() {
    if (!open || mode !== 'senses') return;
    phase = 'ask';
    paint();
    renderAsk();
  }

  function finish() {
    clearTimers();
    finished = true;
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

  /** Answer the current senses round (id of one of the three options). Returns false when ignored. */
  function answer(id) {
    if (!open || mode !== 'senses' || phase !== 'ask' || !plan) return false;
    const r = plan.rounds[roundIdx];
    if (!r || !r.options.some((o) => o.id === id)) return false;
    phase = 'feedback';
    if (id === r.answer) correct += 1;
    play('click');
    paint();
    renderFeedback(id);
    const fbMs = plan.feedbackMs;
    later(() => {
      if (!open || mode !== 'senses' || phase !== 'feedback') return;
      if (roundIdx + 1 < plan.rounds.length) {
        roundIdx += 1;
        startRound();
      } else {
        finish();
      }
    }, fbMs);
    return true;
  }

  // ── routine (S59b) ─────────────────────────────────────────────────────────
  function renderBeat() {
    const stage = el('sceneStage');
    if (!stage || !routine) return;
    const b = routine.beats[beatIdx];
    const vars = { ...(b.params || {}) };
    if (vars.weatherKey) {
      vars.weather = t(vars.weatherKey);
      delete vars.weatherKey;
    }
    const text = t(b.key, vars);
    const note = b.note && b.note.key ? t(b.note.key, b.note.params || {}) : '';
    const note2 = b.note2 && b.note2.key ? t(b.note2.key, b.note2.params || {}) : '';
    const isLast = beatIdx >= routine.beats.length - 1;
    stage.innerHTML = `<div class="scene-beat${b.recap ? ' is-recap' : ''}" data-b="sceneBeat"><div class="scene-beat-text" data-b="beatText" role="status">${esc(text)}</div>${note ? `<div class="scene-beat-note" data-b="beatNote">${esc(note)}</div>` : ''}${note2 ? `<div class="scene-beat-note" data-b="beatNote2">${esc(note2)}</div>` : ''}<div class="scene-beat-dots" aria-hidden="true">${routine.beats
      .map((_, i) => `<i class="${i <= beatIdx ? 'is-on' : ''}"></i>`)
      .join('')}</div><button type="button" class="btn btn-ghost btn-sm scene-beat-next" data-action="routine-next" data-b="routineNext">${esc(isLast ? t('scene.senses.close') : t('scene.life.next'))}</button></div>`;
  }

  function showBeat() {
    clearTimers();
    if (!open || mode !== 'routine' || !routine) return;
    const b = routine.beats[beatIdx];
    phase = 'beat';
    if (beatIdx >= routine.beats.length - 1) finished = true;
    paint();
    renderBeat();
    for (const cue of b.cues) play(cue);
    startTimerBar(b.holdMs);
    const at = beatIdx;
    later(() => {
      if (open && mode === 'routine' && beatIdx === at) advanceBeat();
    }, b.holdMs);
  }

  function advanceBeat() {
    if (!open || mode !== 'routine' || !routine) return false;
    if (beatIdx + 1 < routine.beats.length) {
      beatIdx += 1;
      showBeat();
      return true;
    }
    close();
    return false;
  }

  // ── open / close ───────────────────────────────────────────────────────────
  function showRoot() {
    open = true;
    lastFocus = typeof document !== 'undefined' ? document.activeElement : null;
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
  }

  function openSenses(state, opts = {}) {
    if (!root || open || !state) return false;
    mode = 'senses';
    routine = null;
    beatIdx = 0;
    plan = buildSensesPlan(state, {
      salt: opts.salt,
      rounds: opts.rounds,
      listenMs: opts.listenMs,
      feedbackMs: opts.feedbackMs,
    });
    roundIdx = 0;
    correct = 0;
    finished = false;
    phase = 'idle';
    showRoot();
    root.dataset.salt = String(plan.salt);
    root.dataset.rounds = String(plan.rounds.length);
    root.dataset.listenMs = String(plan.listenMs);
    delete root.dataset.beat;
    paint();
    startRound();
    return true;
  }

  function openRoutine(state, sceneId, opts = {}) {
    if (!root || open || !state) return false;
    mode = 'routine';
    plan = null;
    routine = buildRoutine(state, { id: sceneId, holdMs: opts.holdMs });
    beatIdx = 0;
    correct = 0;
    finished = false;
    phase = 'beat';
    showRoot();
    root.dataset.routine = routine.id;
    delete root.dataset.salt;
    delete root.dataset.rounds;
    delete root.dataset.listenMs;
    showBeat();
    return true;
  }

  function close() {
    if (!open || !root) return false;
    const info = finished ? { mode, id: routine ? routine.id : 'senses' } : null;
    clearTimers();
    open = false;
    mode = null;
    plan = null;
    routine = null;
    phase = 'idle';
    roundIdx = 0;
    beatIdx = 0;
    correct = 0;
    root.classList.add('hidden');
    root.setAttribute('aria-hidden', 'true');
    delete root.dataset.phase;
    delete root.dataset.round;
    delete root.dataset.salt;
    delete root.dataset.rounds;
    delete root.dataset.listenMs;
    delete root.dataset.mode;
    delete root.dataset.scene;
    delete root.dataset.beat;
    delete root.dataset.routine;
    const stage = el('sceneStage');
    if (stage) stage.innerHTML = '';
    resetTimerBar();
    try {
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
    } catch {
      /* element gone */
    }
    lastFocus = null;
    finished = false;
    if (info) onFinish(info);
    return true;
  }

  return {
    isOpen: () => open,
    mode: () => mode,
    isRoutine: () => mode === 'routine',
    phase: () => phase,
    round: () => roundIdx,
    beat: () => beatIdx,
    correct: () => correct,
    plan: () => plan,
    routinePlan: () => routine,
    openSenses,
    openRoutine,
    nextBeat: advanceBeat,
    answer,
    close,
  };
}
