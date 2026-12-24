// scripts/qa/cdp.mjs — minimal zero-dep Chrome DevTools Protocol driver for local browser QA.
// Profiles, downloads and screenshots are written to the repo's gitignored .qa/ folder.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = resolve(fileURLToPath(new URL('../../.qa', import.meta.url)));
mkdirSync(HERE, { recursive: true });
const CHROME =
  [
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].find((p) => existsSync(p)) || 'chrome.exe';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ port = 9333, profile = 'profile', autoplayPolicy = 'no-user-gesture-required' } = {}) {
  const dir = join(HERE, profile);
  if (existsSync(dir)) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* ignore locked */ }
  }
  mkdirSync(dir, { recursive: true });
  const proc = spawn(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      `--autoplay-policy=${autoplayPolicy}`,
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${dir}`,
      '--window-size=1440,900',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );
  let targets = null;
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page) { targets = page; break; }
    } catch { /* not up yet */ }
    await sleep(100);
  }
  if (!targets) throw new Error('chrome did not expose a page target');
  const ws = new WebSocket(targets.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  let seq = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(`${msg.error.message} (${msg.error.code})`));
      else res(msg.result);
    } else if (msg.method) {
      for (const fn of listeners.get(msg.method) || []) fn(msg.params);
    }
  });
  // Optional sessionId routes the command to a flattened child target (e.g. a service worker).
  const send = (method, params = {}, sessionId) =>
    new Promise((res, rej) => {
      const id = ++seq;
      pending.set(id, { res, rej });
      const msg = { id, method, params };
      if (sessionId) msg.sessionId = sessionId;
      ws.send(JSON.stringify(msg));
    });
  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, []);
    listeners.get(method).push(fn);
  };

  const logs = [];
  const errors = [];
  on('Runtime.consoleAPICalled', (p) => {
    const text = p.args.map((a) => a.value ?? a.description ?? '').join(' ');
    logs.push({ type: p.type, text });
    if (p.type === 'error') errors.push(`console.error: ${text}`);
  });
  on('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails;
    errors.push(`exception: ${d.exception?.description || d.text}`);
  });
  on('Log.entryAdded', (p) => {
    if (p.entry.level === 'error') errors.push(`log: ${p.entry.text} ${p.entry.url || ''}`);
  });
  const onLoad = [];
  on('Page.loadEventFired', () => { for (const fn of onLoad.splice(0)) fn(); });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');

  const api = {
    send, on, logs, errors, proc,
    async viewport(width, height, dpr = 1) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false });
    },
    async goto(url) {
      const loaded = new Promise((res) => onLoad.push(res));
      await send('Page.navigate', { url });
      await Promise.race([loaded, sleep(8000)]);
    },
    async reload() {
      const loaded = new Promise((res) => onLoad.push(res));
      await send('Page.reload', { ignoreCache: true });
      await Promise.race([loaded, sleep(8000)]);
    },
    async eval(script) {
      const r = await send('Runtime.evaluate', { expression: script, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) {
        throw new Error(`eval failed: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\n${script.slice(0, 200)}`);
      }
      return r.result.value;
    },
    async waitFor(script, timeoutMs = 10000, label = '') {
      const t0 = Date.now();
      for (;;) {
        let v;
        try { v = await api.eval(script); } catch (e) { v = undefined; }
        if (v) return v;
        if (Date.now() - t0 > timeoutMs) throw new Error(`waitFor timeout (${label || script.slice(0, 80)})`);
        await sleep(80);
      }
    },
    async shot(name, format = 'png', quality = 85) {
      const params = { format, captureBeyondViewport: false };
      if (format !== 'png') params.quality = quality;
      const r = await send('Page.captureScreenshot', params);
      const file = join(HERE, `${name}.${format}`);
      writeFileSync(file, Buffer.from(r.data, 'base64'));
      return file;
    },
    async click(selector) {
      const okClick = await api.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; if (typeof el.click === 'function') el.click(); else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return true; })()`);
      if (!okClick) throw new Error(`click: selector not found: ${selector}`);
    },
    async clickText(selector, text) {
      const okClick = await api.eval(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find(x => (x.innerText || '').includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`);
      if (!okClick) throw new Error(`clickText: not found: ${selector} ~ ${text}`);
    },
    async key(key, code = key) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code });
    },
    async close() {
      try { ws.close(); } catch { /* ignore */ }
      try { proc.kill(); } catch { /* ignore */ }
    },
  };
  return api;
}
