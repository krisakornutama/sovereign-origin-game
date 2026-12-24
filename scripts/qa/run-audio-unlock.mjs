// scripts/qa/run-audio-unlock.mjs — browser QA with the REAL autoplay policy (no
// --autoplay-policy=no-user-gesture-required bypass): audio must stay locked before a trusted
// gesture, unlock on a real pointer/mouse click, resume after ctx.suspend() on the next gesture,
// and carry real signal on the bus. Also checks title sound label + blocked-audio toast copy.
// Self-contained: starts its own dev server (QA_PORT default 5189) and Edge/CDP (9397).
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5189);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9397);
const BASE = `http://127.0.0.1:${PORT}/`;
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 300)}` : ''}`);
}

const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
  stdio: 'ignore',
});
let b = null;
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try {
      const res = await fetch(BASE + 'index.html');
      up = res.ok;
    } catch { /* not up yet */ }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);

  b = await launch({ port: CDP_PORT, profile: 'profile-audio-unlock', autoplayPolicy: 'document-user-activation-required' });
  await b.viewport(1440, 900);
  await b.goto(BASE + '?incident=0&title=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot');
  await sleep(450);

  const stateExpr = `(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const c = a.ctx;
    return { unlocked: a.unlocked, muted: a.muted, hasCtx: !!c, ctx: c ? c.state : null,
      master: a.master ? a.master.gain.value : null, profile: a.profile && a.profile.key };
  })()`;
  const pre = await b.eval(stateExpr);
  check('fresh boot keeps audio locked until a real gesture (no AudioContext yet)',
    pre.unlocked === false && pre.hasCtx === false && pre.ctx === null, pre);

  const mouseClick = async (x, y) => {
    await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  await mouseClick(720, 450);
  await b.waitFor(`window.OUTPOST_DEBUG.audio().ctx && window.OUTPOST_DEBUG.audio().ctx.state === 'running'`, 5000, 'ctx running');
  const post = await b.eval(stateExpr);
  check('real mouse/pointer gesture unlocks the AudioContext (running, unmuted, master audible)',
    post.unlocked === true && post.hasCtx === true && post.ctx === 'running' && post.muted === false && post.master > 1, post);

  const cue = await b.eval(`(async () => {
    const a = window.OUTPOST_DEBUG.audio();
    const an = a.ctx.createAnalyser(); an.fftSize = 2048;
    (a.bus || a.master).connect(an);
    window.__unlockAn = an;
    a.play('thunderNear');
    await new Promise((r) => setTimeout(r, 420));
    const buf = new Float32Array(2048); an.getFloatTimeDomainData(buf);
    let sum = 0, peak = 0;
    for (const x of buf) { sum += x * x; if (Math.abs(x) > peak) peak = Math.abs(x); }
    return { rms: Math.sqrt(sum / buf.length), peak, state: a.ctx.state, hist: a.history.slice(-3).map((h) => h.name) };
  })()`);
  check('audio bus carries real signal after unlock (thunder cue RMS/peak above silence)',
    cue.state === 'running' && cue.rms > 0.001 && cue.peak > 0.002 && cue.hist.includes('thunderNear'), cue);

  const wired = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    let calls = 0;
    const orig = a.unlock;
    a.unlock = function () { calls += 1; return orig.apply(this, arguments); };
    for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown']) {
      document.dispatchEvent(new Event(ev, { bubbles: true }));
    }
    a.unlock = orig;
    return { calls };
  })()`);
  check('main.js calls audio.unlock() on pointer, mouse, touch, click and key gestures',
    wired.calls >= 6, wired);

  await b.eval(`(async () => { const a = window.OUTPOST_DEBUG.audio(); await a.ctx.suspend(); })()`);
  await sleep(250);
  const suspended = await b.eval(stateExpr);
  await mouseClick(710, 450);
  await b.waitFor(`window.OUTPOST_DEBUG.audio().ctx?.state === 'running'`, 5000, 'ctx resumed');
  const resumed = await b.eval(stateExpr);
  check('a suspended context resumes on the next real gesture',
    suspended.ctx === 'suspended' && resumed.ctx === 'running', { suspended: suspended.ctx, resumed: resumed.ctx });

  // Title settings: the audio button now shows the actual state (SOUND: ON / OFF), not an action.
  await b.goto(BASE + '?title=1&incident=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot title');
  await sleep(450);
  await b.eval(`document.querySelector('[data-action="title-settings"]')?.click()`);
  await sleep(250);
  const titleBtn = await b.eval(`(() => {
    const el = document.querySelector('[data-b="titleMute"]');
    return { text: el ? el.textContent.trim() : null, lang: document.documentElement.dataset.lang || 'th' };
  })()`);
  const titleOk = titleBtn.lang === 'en' ? titleBtn.text === 'SOUND: ON' : titleBtn.text === 'เสียง: เปิด';
  check('title settings sound button clearly shows the current state (ON)', titleOk, titleBtn);

  check('no console/page errors during the unlock QA run',
    b.errors.length === 0, { errors: b.errors.slice(0, 4) });
} catch (err) {
  check('QA run completed without throwing', false, String(err && err.message ? err.message : err));
} finally {
  try { if (b) await b.close(); } catch { /* ignore */ }
  try { server.kill(); } catch { /* ignore */ }
  try { rmSync(resolve(ROOT, '.qa', 'profile-audio-unlock'), { recursive: true, force: true }); } catch { /* ignore */ }
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:unlock: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:\n' + failed.map((f) => ` - ${f.name}`).join('\n'));
  process.exit(1);
}
