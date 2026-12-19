// desktop/src/main.cjs — Electron main process for Sovereign Origin OS.
//
// Wrapper-only code: the game itself stays zero-dependency vanilla ES Modules under ../src and
// ../index.html. This process serves those files over a privileged custom scheme
// (`app://sovereign-origin/`), opens one hardened BrowserWindow, and answers the synchronous
// save-store / platform-bridge calls made by preload.cjs:
//
//   save file  -> <userData>/sovereign-origin-save.json   (desktop/src/filestore.cjs)
//   platform   -> window.SovereignPlatform v1             (desktop/src/steam.cjs, opt-in SDK)
//
// Security: contextIsolation + sandbox + no nodeIntegration, no remote content, external links
// open in the system browser (http/https only), in-app navigation is restricted to the app
// origin, webviews are blocked. Single instance unless running `--smoke`.
//
// Smoke test (automated, headless-friendly): `npm run smoke` boots the real app with a throwaway
// userData folder, waits for the game to hide its boot screen, clicks a UI control that forces a
// save, checks the JSON file on disk and prints `SMOKE_RESULT {...}`.
'use strict';

const { app, BrowserWindow, Menu, ipcMain, protocol, shell } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createFileStore, SAVE_KEY } = require('./filestore.cjs');
const { createPlatformAdapter } = require('./steam.cjs');
const { createHandlers, bindIpc } = require('./bridge.cjs');
const { APP_SCHEME, APP_HOST, APP_ORIGIN, APP_URL, mimeFor, resolveAppPath } = require('./protocol.cjs');

const APP_NAME = 'Sovereign Origin OS';
const APP_ID = 'com.sovereignorigin.os';
const APP_VERSION = require('../package.json').version;
const IS_SMOKE = process.argv.includes('--smoke') || process.env.SOVEREIGN_SMOKE === '1';
const IS_DEV = !app.isPackaged && !IS_SMOKE;
const SMOKE_DIR = IS_SMOKE ? path.join(os.tmpdir(), `sovereign-origin-smoke-${process.pid}`) : null;
// Optional file path for the smoke result (packaged Windows GUI apps may not attach to a console).
const SMOKE_OUT = process.env.SOVEREIGN_SMOKE_OUT || null;

let mainWindow = null;
let store = null;
let platform = null;

if (IS_SMOKE) {
  app.disableHardwareAcceleration();
  app.setPath('userData', SMOKE_DIR);
}

app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

// Must run before `app.whenReady()`: `standard` + `secure` gives the origin normal web storage,
// fetch and CSP `'self'` semantics.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
]);

if (!IS_SMOKE && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    const webRoot = resolveWebRoot();
    store = createFileStore(path.join(app.getPath('userData'), 'sovereign-origin-save.json'));
    const appId = Number.parseInt(process.env.SOVEREIGN_STEAM_APP_ID || '', 10);
    platform = createPlatformAdapter({
      appId: Number.isFinite(appId) && appId > 0 ? appId : 0,
      log: (msg) => console.warn('[sovereign]', msg),
    });
    bindIpc(
      ipcMain,
      createHandlers({ store, platform, version: APP_VERSION, onQuit: () => app.quit() }),
      (msg) => console.warn('[sovereign]', msg)
    );
    installProtocol(webRoot);
    createWindow(webRoot);
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow(webRoot);
    });
  });
}

/** Built icon from `npm run icon` (desktop/build/icon.ico, gitignored); undefined in dev before build. */
function windowIconPath() {
  const candidates = [
    path.join(__dirname, '..', 'build', 'icon.ico'),
    process.resourcesPath ? path.join(process.resourcesPath, 'icon.ico') : null,
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      /* try next */
    }
  }
  return undefined;
}

/**
 * Repo root during development (files edited in place), or the copied `desktop/web/` artifact
 * (created by `npm run sync`) when packaged. `SOVEREIGN_WEB_ROOT` overrides both for QA.
 */
function resolveWebRoot() {
  const candidates = [
    process.env.SOVEREIGN_WEB_ROOT,
    IS_DEV ? path.resolve(__dirname, '..', '..') : null,
    process.resourcesPath ? path.join(process.resourcesPath, 'web') : null, // packaged extraResources
    path.join(app.getAppPath(), 'web'),
    path.resolve(__dirname, '..', 'web'),
  ].filter(Boolean);
  for (const dir of candidates) {
    try {
      if (fs.existsSync(path.join(dir, 'index.html'))) return path.resolve(dir);
    } catch {
      /* try next candidate */
    }
  }
  return path.resolve(__dirname, '..', '..');
}

function installProtocol(webRoot) {
  protocol.handle(APP_SCHEME, async (request) => {
    const filePath = resolveAppPath(webRoot, request.url);
    if (!filePath) return notFound();
    try {
      const data = await fs.promises.readFile(filePath);
      return new Response(data, {
        status: 200,
        headers: { 'content-type': mimeFor(filePath), 'cache-control': 'no-store' },
      });
    } catch {
      return notFound();
    }
  });
}

function notFound() {
  return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

function createWindow(webRoot) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    useContentSize: true,
    show: false,
    backgroundColor: '#0a0d12',
    title: APP_NAME,
    icon: windowIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!IS_SMOKE) mainWindow.show();
  });

  // target="_blank" links in the About modal open in the real browser; nothing opens a new window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') shell.openExternal(url);
    } catch {
      /* ignore malformed url */
    }
    return { action: 'deny' };
  });

  // Keep the window on the bundled game; external navigation is refused.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    let sameApp = false;
    try {
      const parsed = new URL(url);
      sameApp = parsed.protocol === `${APP_SCHEME}:` && parsed.hostname === APP_HOST;
    } catch {
      sameApp = false;
    }
    if (!sameApp) event.preventDefault();
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    } else if (IS_DEV && input.key === 'F12') {
      event.preventDefault();
      mainWindow.webContents.toggleDevTools();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(APP_URL);
  if (IS_SMOKE) runSmoke();
  return mainWindow;
}

/** Automated smoke run: see the header comment. Prints one `SMOKE_RESULT` JSON line. */
function runSmoke() {
  const wc = mainWindow.webContents;
  const finish = (result) => {
    console.log(`SMOKE_RESULT ${JSON.stringify(result)}`);
    if (SMOKE_OUT) {
      try {
        fs.writeFileSync(SMOKE_OUT, JSON.stringify(result));
      } catch {
        /* best-effort for packaged GUI runs */
      }
    }
    if (SMOKE_DIR) {
      try {
        fs.rmSync(SMOKE_DIR, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
    app.exit(result.ok ? 0 : 1);
  };
  const consoleErrors = [];
  wc.on('console-message', (...args) => {
    // Electron ≥ 37 passes a details object; older signatures pass (event, level, message).
    const first = args[0];
    const level = first && typeof first === 'object' && 'level' in first ? first.level : args[1];
    const message = first && typeof first === 'object' && 'message' in first ? first.message : args[2];
    if (level === 'error' || level === 3) consoleErrors.push(String(message));
  });
  wc.once('did-finish-load', async () => {
    try {
      const deadline = Date.now() + 20000;
      let booted = false;
      while (Date.now() < deadline) {
        booted = await wc.executeJavaScript(`document.getElementById('boot')?.classList.contains('hidden') === true`);
        if (booted) break;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      // Click a real control that calls saveNow() → saveState() → window.SovereignStorage → IPC → file.
      const probe = await wc.executeJavaScript(`(async () => {
        const clickSave = document.querySelector('[data-action="set-speed"][data-speed="1"]');
        if (clickSave) clickSave.click();
        await new Promise((resolve) => setTimeout(resolve, 150));
        const p = window.SovereignPlatform || null;
        const s = window.SovereignStorage || null;
        let setOk = false;
        let getOk = null;
        let rmOk = false;
        try {
          setOk = !!s && s.setItem('sovereign-origin-os.smoke-probe', 'ok') === true;
          getOk = s ? s.getItem('sovereign-origin-os.smoke-probe') : null;
          rmOk = !!s && s.removeItem('sovereign-origin-os.smoke-probe') === true;
        } catch (err) {
          getOk = String(err);
        }
        return {
          url: location.href,
          origin: location.origin,
          platform: p ? p.name : null,
          platformApi: p && typeof p.ready === 'function' && typeof p.unlockAchievement === 'function' && typeof p.setStat === 'function' && typeof p.quit === 'function',
          storageApi: !!s && typeof s.getItem === 'function' && typeof s.setItem === 'function' && typeof s.removeItem === 'function',
          setOk,
          getOk,
          rmOk,
          unlocked: p ? p.unlockAchievement('custom_rule') : false,
          stat: p ? p.setStat('harvests', 1) : false,
          booted: document.getElementById('boot')?.classList.contains('hidden') === true,
          saveClicked: !!clickSave,
          title: document.title,
          lang: document.documentElement.lang,
        };
      })()`);
      const savedRaw = store.get(SAVE_KEY);
      let saveFile = { present: !!savedRaw };
      try {
        const parsed = savedRaw ? JSON.parse(savedRaw) : null;
        saveFile = {
          present: !!parsed,
          saveVersion: parsed?.meta?.saveVersion,
          worldSeed: parsed?.meta?.worldSeed,
          lang: parsed?.settings?.lang,
          speed: parsed?.settings?.speed,
          clockMin: parsed?.clockMin,
          relayKeys: parsed?.energy?.relays ? Object.keys(parsed.energy.relays).length : 0,
        };
      } catch {
        saveFile = { present: true, parseError: true };
      }
      const ok =
        probe.booted === true &&
        probe.origin === APP_ORIGIN &&
        probe.platform === platform.name &&
        probe.platformApi === true &&
        probe.storageApi === true &&
        probe.setOk === true &&
        probe.getOk === 'ok' &&
        probe.rmOk === true &&
        probe.saveClicked === true &&
        consoleErrors.length === 0 &&
        saveFile.present === true &&
        saveFile.saveVersion === 1 &&
        Number.isFinite(saveFile.worldSeed) &&
        saveFile.speed === 1 &&
        platform.active === false; // no SDK installed in the default / CI path
      finish({ ok, ...probe, consoleErrors, saveFile, platformActive: platform.active, storeFile: path.basename(store.filePath), appVersion: APP_VERSION, packaged: app.isPackaged });
    } catch (err) {
      finish({ ok: false, error: String((err && err.stack) || err) });
    }
  });
}
