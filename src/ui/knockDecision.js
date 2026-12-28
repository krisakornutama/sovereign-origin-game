// src/ui/knockDecision.js — S18a: single-layer KNOCK DECISION popup.
// When someone knocks at the front door, this card opens in the existing #modal-root layer
// while game time is paused (main.js sets modalKind = 'knock'; the loop already stops while
// the modal layer is open). It shows a Canvas 2D view of the front door drawn from the real
// state (porch light, blackout, clock), the plain-language description, the three real choices
// (open / talk / ignore, wired to homeChoose through data-action="home-choice"), and a
// "decide later" button that closes the popup so the WAR-ROOM card stays available.
// The popup never reveals the hidden knock variant. Closes via choice, later, Esc or backdrop,
// restores focus, and draws one static frame for reduce-motion users.

import { t, hasKey, effectListText } from '../i18n.js';
import { fmtHM, clamp } from '../util.js';
import { homePorchLightsOn } from '../homeEvents.js';
import { knockNarrative, knockMemory } from '../originStory.js';
import { peopleTalk } from '../originStory.js'; // S71: line picked by weather / season / memory
import { icon, esc } from './dom.js';
import { getCanvasTheme } from './charts.js';

const MONO = '"Cascadia Mono", "SF Mono", Consolas, "Courier New", monospace';
const W = 640;
const H = 228;
const CHOICES = [
  { id: 'open', icon: 'energy' },
  { id: 'talk', icon: 'shield' },
  { id: 'ignore', icon: 'clock' },
];
// S26: accent tone of the result card per named outcome (ids from homeEvents.knockOutcome)
const TONE_BY_OUTCOME = {
  gift: 'good',
  shared: 'good',
  talk_gift: 'good',
  repelled_injured: 'bad',
  robbed_injured: 'bad',
  robbed_shed: 'bad',
  killed: 'fatal',
  scared: 'info',
  dismissed: 'info',
  missed: 'info',
};

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const STARS = Array.from({ length: 34 }, (_, i) => ({
  x: 8 + hash(i * 3.17 + 1.3) * (W - 16),
  y: 8 + hash(i * 7.31 + 2.7) * 118,
  r: 0.5 + hash(i * 5.3 + 4.1) * 1.0,
  a: 0.2 + hash(i * 9.1 + 6.7) * 0.55,
}));

function colors() {
  let th = {};
  try {
    th = getCanvasTheme() || {};
  } catch {
    th = {};
  }
  return {
    amber: th.solar || '#ffb020',
    cyan: th.load || '#38d4ff',
    crimson: th.danger || '#ff4d6d',
    emerald: th.soc || '#2ee6a6',
    steel: '#6f8fc7',
    text: '#d7e6fb',
    dim: '#8aa6cc',
  };
}

function txt(ctx, s, x, y, o = {}) {
  ctx.font = `${o.weight || 600} ${o.size || 10}px ${MONO}`;
  ctx.fillStyle = o.color || '#d7e6fb';
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.base || 'alphabetic';
  ctx.fillText(String(s), x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + k);
  ctx.lineTo(x + w, y + h - k);
  ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
  ctx.lineTo(x + k, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - k);
  ctx.lineTo(x, y + k);
  ctx.quadraticCurveTo(x, y, x + k, y);
  ctx.closePath();
}

/** Front-door scene: house facade, door, porch light and an anonymous figure knocking. */
function drawScene(ctx, state, ms, labels) {
  const c = colors();
  const lightsOn = homePorchLightsOn(state);
  const blackout = !!(state && state.energy && state.energy.inverter && state.energy.inverter.blackout);
  const pulse = ms > 0 ? 0.55 + 0.45 * Math.sin(ms / 110) : 0.85;

  // night sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#050b1c');
  sky.addColorStop(0.62, '#0a1732');
  sky.addColorStop(1, '#071224');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  for (const s of STARS) {
    ctx.fillStyle = `rgba(190, 214, 255, ${s.a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // moon + soft glow
  const moon = ctx.createRadialGradient(72, 44, 8, 72, 44, 60);
  moon.addColorStop(0, 'rgba(150, 185, 255, 0.22)');
  moon.addColorStop(1, 'rgba(150, 185, 255, 0)');
  ctx.fillStyle = moon;
  ctx.fillRect(0, 0, 150, 120);
  ctx.fillStyle = '#dce9ff';
  ctx.beginPath();
  ctx.arc(72, 44, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(120, 150, 210, 0.35)';
  ctx.beginPath();
  ctx.arc(67, 40, 3, 0, Math.PI * 2);
  ctx.arc(77, 49, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // distant treeline
  ctx.fillStyle = '#071226';
  ctx.beginPath();
  ctx.moveTo(0, 158);
  for (let x = 0; x <= W; x += 40) {
    const h = 18 + hash(x * 0.37 + 2.1) * 30;
    ctx.lineTo(x + 20, 158 - h);
    ctx.lineTo(x + 40, 158);
  }
  ctx.lineTo(W, 178);
  ctx.lineTo(0, 178);
  ctx.closePath();
  ctx.fill();

  // ground
  const ground = ctx.createLinearGradient(0, 194, 0, H);
  ground.addColorStop(0, '#0a1932');
  ground.addColorStop(1, '#040a16');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 194, W, H - 194);
  ctx.strokeStyle = 'rgba(60, 100, 160, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 194.5);
  ctx.lineTo(W, 194.5);
  ctx.stroke();

  // fence posts (left)
  ctx.strokeStyle = 'rgba(55, 90, 148, 0.55)';
  ctx.lineWidth = 2;
  for (let x = 18; x < 150; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 176);
    ctx.lineTo(x, 196);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(8, 181);
  ctx.lineTo(150, 181);
  ctx.moveTo(8, 190);
  ctx.lineTo(150, 190);
  ctx.stroke();

  // house wall
  const wall = ctx.createLinearGradient(0, 50, 0, 194);
  wall.addColorStop(0, '#0d2040');
  wall.addColorStop(1, '#08152b');
  ctx.fillStyle = wall;
  ctx.fillRect(150, 56, 412, 138);
  // fake siding lines
  ctx.strokeStyle = 'rgba(70, 112, 175, 0.16)';
  ctx.lineWidth = 1;
  for (let y = 74; y < 194; y += 20) {
    ctx.beginPath();
    ctx.moveTo(150, y + 0.5);
    ctx.lineTo(562, y + 0.5);
    ctx.stroke();
  }
  // roof eave + wall edges
  ctx.fillStyle = '#06101f';
  ctx.fillRect(136, 46, 440, 11);
  ctx.strokeStyle = 'rgba(86, 132, 200, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(150.5, 56.5, 411, 137);
  ctx.beginPath();
  ctx.moveTo(136, 46.5);
  ctx.lineTo(576, 46.5);
  ctx.stroke();

  // window (left): warm interior glow unless there is a blackout
  ctx.fillStyle = '#071228';
  roundRect(ctx, 182, 84, 78, 68, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(110, 150, 215, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const win = ctx.createLinearGradient(0, 88, 0, 148);
  if (blackout) {
    win.addColorStop(0, 'rgba(20, 36, 66, 0.95)');
    win.addColorStop(1, 'rgba(9, 18, 36, 0.95)');
  } else {
    win.addColorStop(0, 'rgba(255, 196, 92, 0.55)');
    win.addColorStop(1, 'rgba(196, 112, 46, 0.3)');
  }
  ctx.fillStyle = win;
  ctx.fillRect(186, 88, 70, 60);
  // curtains + mullions
  ctx.fillStyle = 'rgba(7, 16, 34, 0.58)';
  ctx.beginPath();
  ctx.moveTo(186, 88);
  ctx.lineTo(203, 88);
  ctx.quadraticCurveTo(196, 118, 186, 148);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(256, 88);
  ctx.lineTo(239, 88);
  ctx.quadraticCurveTo(246, 118, 256, 148);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(7, 16, 34, 0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(221, 88);
  ctx.lineTo(221, 148);
  ctx.moveTo(186, 118);
  ctx.lineTo(256, 118);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(110, 150, 215, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(186.5, 88.5, 69, 59);

  // door frame + door
  ctx.fillStyle = '#061225';
  ctx.fillRect(290, 70, 112, 124);
  ctx.strokeStyle = lightsOn ? 'rgba(255, 190, 92, 0.65)' : 'rgba(88, 130, 196, 0.62)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(290.5, 70.5, 111, 123);
  const door = ctx.createLinearGradient(300, 0, 392, 0);
  if (lightsOn) {
    door.addColorStop(0, '#43301f');
    door.addColorStop(0.55, '#5a3d22');
    door.addColorStop(1, '#3b2a1c');
  } else {
    door.addColorStop(0, '#132a4d');
    door.addColorStop(0.55, '#1a345d');
    door.addColorStop(1, '#102442');
  }
  ctx.fillStyle = door;
  ctx.fillRect(298, 78, 96, 116);
  ctx.strokeStyle = lightsOn ? 'rgba(255, 200, 115, 0.34)' : 'rgba(100, 142, 205, 0.32)';
  ctx.lineWidth = 1;
  ctx.strokeRect(298.5, 78.5, 95, 115);
  // door panels
  for (const [px, py, pw, ph] of [
    [308, 88, 34, 40],
    [350, 88, 34, 40],
    [308, 136, 34, 44],
    [350, 136, 34, 44],
  ]) {
    ctx.strokeStyle = lightsOn ? 'rgba(40, 24, 12, 0.55)' : 'rgba(6, 16, 34, 0.62)';
    ctx.strokeRect(px + 0.5, py + 0.5, pw, ph);
  }
  // handle
  ctx.fillStyle = lightsOn ? '#ffd27a' : '#86a8d8';
  ctx.beginPath();
  ctx.arc(385, 140, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = lightsOn ? '#ffd27a' : '#86a8d8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(385, 140);
  ctx.lineTo(377, 141);
  ctx.stroke();

  // porch step + mat
  ctx.fillStyle = '#10213f';
  ctx.fillRect(274, 194, 144, 8);
  ctx.fillStyle = '#0a1830';
  ctx.fillRect(264, 202, 164, 6);
  ctx.strokeStyle = 'rgba(95, 136, 200, 0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(274, 194.5);
  ctx.lineTo(418, 194.5);
  ctx.moveTo(264, 202.5);
  ctx.lineTo(428, 202.5);
  ctx.stroke();

  // porch lamp fixture (right of the door)
  const lampX = 446;
  const lampY = 82;
  ctx.fillStyle = '#0a1830';
  ctx.fillRect(lampX - 4, lampY - 12, 8, 12);
  ctx.fillStyle = lightsOn ? '#ffd37a' : '#31445f';
  ctx.beginPath();
  ctx.arc(lampX, lampY, 6, 0, Math.PI * 2);
  ctx.fill();
  if (lightsOn) {
    const lamp = ctx.createRadialGradient(lampX, lampY, 4, lampX, lampY, 128);
    lamp.addColorStop(0, 'rgba(255, 190, 86, 0.4)');
    lamp.addColorStop(0.45, 'rgba(255, 176, 60, 0.16)');
    lamp.addColorStop(1, 'rgba(255, 176, 60, 0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(lampX - 136, lampY - 128, 272, 240);
  }

  // anonymous figure at the door (never the hidden variant)
  const rim = lightsOn ? 'rgba(255, 198, 104, 0.8)' : 'rgba(104, 148, 214, 0.72)';
  // coat / body silhouette
  ctx.fillStyle = '#02060e';
  ctx.beginPath();
  ctx.moveTo(320, 194);
  ctx.lineTo(326, 136);
  ctx.quadraticCurveTo(330, 112, 344, 106);
  ctx.lineTo(358, 108);
  ctx.quadraticCurveTo(370, 116, 374, 138);
  ctx.lineTo(380, 194);
  ctx.closePath();
  ctx.fill();
  // head
  ctx.beginPath();
  ctx.arc(345, 87, 13, 0, Math.PI * 2);
  ctx.fill();
  // raised arm + fist at the door (knocking)
  ctx.strokeStyle = '#02060e';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(359, 120);
  ctx.lineTo(378, 130);
  ctx.lineTo(385, 109);
  ctx.stroke();
  ctx.fillStyle = '#02060e';
  ctx.beginPath();
  ctx.arc(386, 107, 6.4, 0, Math.PI * 2);
  ctx.fill();
  // rim light on the side facing the lamp
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(345, 87, 13, -1.35, 0.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(358, 108);
  ctx.quadraticCurveTo(370, 116, 374, 138);
  ctx.lineTo(380, 192);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(363, 116);
  ctx.lineTo(378, 125);
  ctx.lineTo(384, 108);
  ctx.stroke();

  // knock arcs beside the fist
  ctx.strokeStyle = c.amber;
  for (let i = 0; i < 3; i++) {
    const r = 9 + i * 6;
    ctx.globalAlpha = clamp((0.85 - i * 0.22) * pulse, 0, 1);
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(392, 102, r, -0.62, 0.62);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // motion-detection bracket around the figure (sensor view, not an identity scan)
  const bx = 306;
  const by = 68;
  const bw = 94;
  const bh = 132;
  ctx.strokeStyle = c.amber;
  ctx.globalAlpha = 0.86;
  ctx.lineWidth = 1.7;
  const bl = 11;
  for (const [cx, cy, dx, dy] of [
    [bx, by, 1, 1],
    [bx + bw, by, -1, 1],
    [bx, by + bh, 1, -1],
    [bx + bw, by + bh, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * bl, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * bl);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  txt(ctx, labels.motion, bx, by - 6, { size: 8.5, color: c.amber, weight: 700 });
  // slow scan line inside the bracket (static frame under reduce motion)
  if (ms > 0) {
    const sy = by + ((ms / 12) % bh);
    const scan = ctx.createLinearGradient(0, sy - 12, 0, sy + 2);
    scan.addColorStop(0, 'rgba(56, 212, 255, 0)');
    scan.addColorStop(1, 'rgba(56, 212, 255, 0.16)');
    ctx.fillStyle = scan;
    ctx.fillRect(bx, sy - 12, bw, 14);
  }

  // HUD strip + labels
  ctx.fillStyle = 'rgba(3, 8, 18, 0.72)';
  ctx.fillRect(0, H - 20, W, 20);
  ctx.strokeStyle = 'rgba(72, 110, 170, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, H - 20.5);
  ctx.lineTo(W, H - 20.5);
  ctx.stroke();
  txt(ctx, labels.cam, 12, 18, { size: 9.5, color: c.dim, weight: 700 });
  txt(ctx, labels.clock, W - 12, 18, { size: 9.5, color: c.dim, weight: 700, align: 'right' });
  txt(ctx, lightsOn ? labels.lightOn : labels.lightOff, 12, H - 6, { size: 9.5, color: lightsOn ? c.amber : c.steel, weight: 700 });
  txt(ctx, labels.knocks, W - 12, H - 6, { size: 9.5, color: c.dim, weight: 700, align: 'right' });
  if (lightsOn) {
    ctx.fillStyle = c.amber;
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.arc(6, H - 9.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function choiceSubKey(id) {
  return `home.knock.${id}Sub`;
}

export function createKnockDecision(modalRoot) {
  let isOpen = false;
  let rafId = 0;
  let keyHandler = null;
  let lastFocus = null;

  function isReduced(state) {
    if (state && state.settings && state.settings.reduceMotion) return true;
    return !!document.documentElement && document.documentElement.getAttribute('data-reduce-motion') === 'on';
  }

  function stopAnim() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function startDraw(state) {
    stopAnim();
    const canvas = modalRoot.querySelector('.knock-canvas');
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const clock = Number.isFinite(state.clockMin) ? state.clockMin : 0;
    const labels = {
      cam: t('home.knock.canvasCam'),
      motion: t('home.knock.canvasMotion'),
      lightOn: t('home.knock.canvasLightOn'),
      lightOff: t('home.knock.canvasLightOff'),
      knocks: t('home.knock.canvasKnocks'),
      clock: t('home.knock.canvasClock', { day: Math.floor(clock / 1440) + 1, hm: fmtHM(clock) }),
    };
    const drawAt = (ms) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      drawScene(ctx, state, ms, labels);
    };
    drawAt(0);
    if (!isReduced(state)) {
      const t0 = performance.now();
      const tick = (now) => {
        drawAt(now - t0);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }
  }

  function render(state) {
    const ev = state && state.home && state.home.event;
    if (!modalRoot || !ev || ev.kind !== 'knock' || ev.step !== 'decide') return false;
    const rem = Math.max(0, Math.ceil(ev.deadlineClock - state.clockMin));
    const lightsOn = homePorchLightsOn(state);
    // Scope M: signal → motive → echo from the real porch light / weather; never the hidden variant or price.
    const narr = knockNarrative(state, ev);
    const narrHtml = `<div class="dm-narr knock-narr" data-b="knockNarr">
            <p class="dm-narr-line is-signal">${esc(t(narr.signalKey))}</p>
            <p class="dm-narr-line is-motive">${esc(t(narr.motiveKey))}</p>
            <p class="dm-narr-line is-echo">${esc(t(narr.echoKey))}</p>
          </div>`;
    // S63: how the outpost remembers earlier knocks (answered vs not answered) — never the hidden identity.
    const kmem = knockMemory(state);
    const memHtml = kmem.key ? `<div class="dm-memory knock-memory" data-b="knockMemory" data-n="${kmem.knocks}" data-a="${kmem.answered}" data-i="${kmem.ignored}">${icon('user')}<span><b>${esc(t('memory.label'))}</b> ${esc(t(kmem.key, kmem.params))}</span></div>` : '';
    // S71: what is said behind the door — picked from real weather, season and knock memory.
    const ktalk = peopleTalk(state, 'knock', ev);
    const talkHtml = ktalk.key ? `<div class="dm-talk knock-talk" data-b="peopleTalk" data-who="knock" data-mem="${esc(ktalk.memory)}" data-ctx="${esc(ktalk.ctx)}" data-season="${esc(ktalk.season)}" data-wx="${esc(ktalk.weather)}">${icon('user')}<span><b>${esc(t('talk.label'))}</b> ${esc(t(ktalk.key, ktalk.params))}</span></div>` : '';
    const choices = CHOICES.map((ch) => {
      const label = t(`home.choice.${ch.id}`);
      const sub = t(choiceSubKey(ch.id));
      return `<button type="button" class="knock-choice is-${esc(ch.id)}" data-action="home-choice" data-id="${esc(ch.id)}" title="${esc(label)}">
          <span class="knock-choice-head"><span class="knock-choice-ico">${icon(ch.icon)}</span><span class="knock-choice-t">${esc(label)}</span></span>
          <span class="knock-choice-s">${esc(sub)}</span>
        </button>`;
    }).join('');
    modalRoot.innerHTML = `
      <div class="modal-backdrop knock-backdrop" data-action="modal-backdrop">
        <div class="modal knock-modal" role="dialog" aria-modal="true" aria-labelledby="knockTitle" tabindex="-1" data-knock="decide">
          <div class="knock-head">
            <div class="knock-head-main">
              <div class="knock-kicker">${esc(t('home.knock.kicker'))}</div>
              <div class="knock-title" id="knockTitle"><span class="knock-title-ico">${icon('home')}</span><span>${esc(t('home.knock.name'))}</span></div>
            </div>
            <div class="knock-clock">${icon('clock')}<span>${esc(t('home.knock.timeLeft', { m: rem }))}</span></div>
          </div>
          <div class="knock-canvas-wrap"><canvas class="knock-canvas" role="img" aria-label="${esc(t('home.knock.canvasLabel'))}"></canvas></div>
          <div class="knock-desc">${esc(t('home.knock.decide.desc', { m: rem }))}</div>
          ${narrHtml}
          ${memHtml}
          ${talkHtml}
          <div class="knock-sensor ${lightsOn ? 'is-on' : 'is-off'}">${icon(lightsOn ? 'sun' : 'lock')}<div><b>${esc(t(lightsOn ? 'home.knock.sensorOn' : 'home.knock.sensorOff'))}</b><span>${esc(t('home.knock.sensorNote'))}</span></div></div>
          <div class="knock-choices">${choices}</div>
          <div class="modal-actions knock-actions">
            <button type="button" class="btn btn-ghost" data-action="knock-later">${esc(t('home.knock.later'))}</button>
          </div>
        </div>
      </div>`;
    startDraw(state);
    return true;
  }

  // S26: static after-the-fact frame for the result phase (no animation — the event is over).
  function startDrawResult(state) {
    stopAnim();
    const canvas = modalRoot.querySelector('.knock-canvas');
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const clock = Number.isFinite(state.clockMin) ? state.clockMin : 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawScene(ctx, state, 0, {
      cam: t('home.knock.canvasCam'),
      motion: t('home.knock.canvasMotion'),
      lightOn: t('home.knock.canvasLightOn'),
      lightOff: t('home.knock.canvasLightOff'),
      knocks: t('home.knock.canvasKnocks'),
      clock: t('home.knock.canvasClock', { day: Math.floor(clock / 1440) + 1, hm: fmtHM(clock) }),
    });
  }

  // S26: RESULT phase — what actually happened at the door. Same single layer (.knock-modal),
  // data-knock="result": the named outcome, the narrative echo, the real numeric effects and
  // one acknowledge button. Stays open until the player acknowledges (or Esc / backdrop).
  // The hidden variant is never named here — the outcome text comes from i18n by stable id.
  function renderResult(state, entry) {
    if (!modalRoot || !entry || entry.kind !== 'knock') return false;
    const outcome = entry.outcome || '';
    const ocKey = outcome && hasKey(`home.outcome.${outcome}`) ? `home.outcome.${outcome}` : '';
    const outcomeTxt = ocKey ? t(ocKey) : (entry.choice && hasKey(`home.choice.${entry.choice}`) ? t(`home.choice.${entry.choice}`) : '');
    const fatal = outcome === 'killed';
    const tone = TONE_BY_OUTCOME[outcome] || (entry.timeout ? 'warn' : 'info');
    const fx = effectListText(entry.effects);
    const narr = entry.narrative || null;
    const narrHtml = narr && narr.signalKey && narr.echoKey
      ? `<div class="dm-narr knock-narr" data-b="knockNarr">
          <p class="dm-narr-line is-signal">${esc(t(narr.signalKey))}</p>
          <p class="dm-narr-line is-echo">${esc(t(narr.echoKey))}</p>
        </div>`
      : '';
    modalRoot.innerHTML = `
      <div class="modal-backdrop knock-backdrop" data-action="modal-backdrop">
        <div class="modal knock-modal knock-result is-${esc(tone)}" role="dialog" aria-modal="true" aria-labelledby="knockResultTitle" tabindex="-1" data-knock="result">
          <div class="knock-head">
            <div class="knock-head-main">
              <div class="knock-kicker">${esc(t('home.result.kicker'))}</div>
              <div class="knock-title" id="knockResultTitle"><span class="knock-title-ico">${icon(fatal ? 'warn' : 'home')}</span><span>${esc(t('home.result.title'))}</span></div>
            </div>
            <div class="knock-clock">${icon('clock')}<span>${esc(t('home.knock.canvasClock', { day: Math.floor(state.clockMin / 1440) + 1, hm: fmtHM(state.clockMin) }))}</span></div>
          </div>
          <div class="knock-canvas-wrap"><canvas class="knock-canvas" role="img" aria-label="${esc(t('home.result.canvasLabel'))}"></canvas></div>
          <div class="knock-outcome" data-b="knockOutcome">${esc(outcomeTxt)}</div>
          ${fatal ? `<div class="knock-death">${icon('warn')}<span>${esc(t('home.result.death'))}</span></div>` : ''}
          ${narrHtml}
          <div class="knock-result-fx" data-b="knockFx"><b>${esc(t('home.result.effects'))}</b><span>${esc(fx || t('home.result.noEffects'))}</span></div>
          <div class="modal-actions knock-actions">
            <button type="button" class="btn btn-primary" data-action="knock-result-ok">${esc(t('home.result.ack'))}</button>
          </div>
        </div>
      </div>`;
    startDrawResult(state);
    return true;
  }

  /** S26: swap the popup to the result phase for a resolved knock log entry. */
  function showResult(state, entry) {
    if (!modalRoot) return false;
    const firstOpen = !isOpen;
    if (firstOpen) lastFocus = document.activeElement;
    isOpen = true;
    stopAnim();
    if (!renderResult(state, entry)) {
      isOpen = false;
      return false;
    }
    if (firstOpen || !keyHandler) {
      bindKeys();
      document.body.classList.add('has-knock-modal');
    }
    focusDialog();
    return true;
  }

  function bindKeys() {
    keyHandler = (e) => {
      if (!isOpen || e.key !== 'Tab') return; // Esc / backdrop closing stays with main.js
      const modal = modalRoot.querySelector('.knock-modal');
      if (!modal) return;
      const items = [...modal.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.getBoundingClientRect().width > 0);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !modal.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || active === modal)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', keyHandler, true);
  }

  function focusDialog() {
    const modal = modalRoot.querySelector('.knock-modal');
    try {
      if (modal) modal.focus({ preventScroll: true });
    } catch {
      /* focus options unsupported */
    }
  }

  function open(state) {
    if (!modalRoot) return false;
    const firstOpen = !isOpen;
    if (firstOpen) lastFocus = document.activeElement;
    isOpen = true;
    if (!render(state)) {
      isOpen = false;
      return false;
    }
    if (firstOpen) {
      bindKeys();
      document.body.classList.add('has-knock-modal');
    }
    focusDialog();
    return true;
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    stopAnim();
    if (keyHandler) document.removeEventListener('keydown', keyHandler, true);
    keyHandler = null;
    if (modalRoot) modalRoot.innerHTML = '';
    document.body.classList.remove('has-knock-modal');
    const f = lastFocus;
    lastFocus = null;
    try {
      if (f && f.isConnected && typeof f.focus === 'function') f.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }

  return { open, close, isOpen: () => isOpen, showResult };
}
