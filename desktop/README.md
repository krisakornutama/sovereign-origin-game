# Sovereign Origin OS — Desktop Wrapper (S3)

Electron wrapper for the finished web game. It lives entirely under `desktop/` so the game
itself keeps its rules: vanilla HTML/CSS/JS ES Modules, **zero runtime dependencies**, **no build
step**, no raster images. The wrapper adds one devDependency (`electron`) and nothing else.

Status: **skeleton shipped and smoke-tested** (`npm run smoke` boots the real Electron app).
Still open before a sellable Windows build: installer/packaging config + icon, live Steamworks
integration in a Steam client, Steam Cloud decision, clean-machine install test and legal
sign-off (see `docs/steam/STEAM_PLAN.md` §3 M3).

## Run

```bash
cd desktop
npm install          # downloads Electron (the only dependency; node_modules is gitignored)
npm start            # dev run: serves the repo root over app://sovereign-origin/
npm run smoke        # automated boot check → prints SMOKE_RESULT {...}, exits 0/1
npm test             # pure Node unit tests (filestore, steam mapping, bridge, protocol)
npm run sync         # copies the static game into desktop/web/ for packaging (gitignored)
```

Root commands: `npm test` also runs `desktop/test/*.test.cjs`; `npm run check` group 10 verifies
the wrapper wiring and runs the desktop tests.

## What the wrapper does

- **Custom scheme instead of `file://`** — `main.cjs` registers `app://sovereign-origin/` as a
  `standard + secure` scheme and serves files from the web root (repo root in dev,
  `desktop/web/` when packaged, or `SOVEREIGN_WEB_ROOT` for QA). That gives the game a normal
  origin, so CSP `'self'`, ES modules and DOM storage behave like the web build. The service
  worker is skipped automatically because it only registers on `http:`/`https:`.
  `resolveAppPath()` rejects other schemes/hosts, NUL, backslashes and any path that escapes the
  web root (including `%2e%2e%2f` traversal).
- **Hardened window** — `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`,
  `webSecurity: true`, no menu, single-instance lock. `target="_blank"` links (About modal) open
  in the system browser; in-app navigation is restricted to the app origin; webviews are blocked.
  `F11` toggles fullscreen (`F12` DevTools only in unpackaged dev runs).
- **Save store in `userData`** — `window.SovereignStorage` (preload) is a synchronous
  `getItem/setItem/removeItem` shim for `sovereign-origin-os.*` keys. Main keeps the values in
  `<userData>/sovereign-origin-save.json` (atomic tmp+rename write; values are the same raw JSON
  strings `localStorage` held). `src/store.js` and `src/achievements.js` prefer this shim when it
  exists and fall back to `localStorage` on the web, so `hydrateState()` repair and
  `src/saveio.js` export/import keep working unchanged.
  Windows path: `%APPDATA%\Sovereign Origin OS\sovereign-origin-save.json`.
  - First run migrates `sovereign-origin-os.save.v1` and
    `sovereign-origin-os.achievements.v1` from the renderer's legacy `localStorage` if present.
  - A corrupt file is preserved as `sovereign-origin-save.json.corrupt-<timestamp>` and replaced
    with an empty store (then legacy migration runs, if any); the game never crashes on load.
- **Platform bridge v1** — preload exposes `window.SovereignPlatform`
  (`name`, `ready(info)`, `unlockAchievement(id)`, `setStat(key, value)`, `quit()`) before
  `src/main.js` runs. Without Steamworks the name is `desktop` and unlock/stat calls return
  `false`; the game's local unlocks are unaffected.

## Steamworks adapter (opt-in, not bundled)

`desktop/src/steam.cjs` maps the 20 achievement ids to Steam API names
(`first_harvest` → `ACH_FIRST_HARVEST`, …) and progress counters to `STAT_*` names, wrapping a
`steamworks.js`-style client (`init(appId)`, `achievement.activate(name)`,
`stats.setInt(name, value)`, `stats.store()`). It is **not** a declared dependency and does
nothing unless both are true:

1. `SOVEREIGN_STEAM_APP_ID=<your numeric app id>` is set in the environment; and
2. `steamworks.js` has been installed in `desktop/` (plus its native binary for Windows x64).

```bash
cd desktop
npm install --no-save steamworks.js      # only after the legal check below
set SOVEREIGN_STEAM_APP_ID=1234567       # PowerShell: $env:SOVEREIGN_STEAM_APP_ID = "1234567"
npm start
```

If the SDK is missing, `init()` returns null or Steam is not running, the adapter logs a warning
and degrades to `desktop`. `unlockAchievement` only accepts ids from the game's catalogue and
`setStat` only accepts mapped numeric counters (rounded, clamped at 0).

> **Legal / AGPL gate (v1.0):** the project is AGPL-3.0-only and ships DRM-free — no Steam DRM
> or SteamStub. Keep the Steamworks SDK out of the game core and out of committed files; consult
> a lawyer before shipping any Steamworks-linked build. Achievements work offline without it.
> `main.js` does not yet call `platformSetStat`; the helper and wrapper mapping are ready for a
> later stats/Cloud milestone.

## Steam Cloud (not enabled yet)

If enabled later, point Steam Auto-Cloud at the `userData` save file
(`sovereign-origin-save.json`, Windows: `%APPDATA%/Sovereign Origin OS/`). The file is written
synchronously on every save (debounced autosave + `beforeunload`), so the renderer's
`beforeunload` save lands before the window closes. Decide Auto-Cloud vs. explicit
`RemoteStorage` calls together with the legal review; nothing is configured in Steamworks yet.

## Packaging (next step, not done)

No installer or packaging config is committed yet. The intended path is `npm run sync` followed
by electron-builder / Electron Forge for Windows x64 (NSIS installer + portable folder under
SteamPipe), with:

- app id `com.sovereignorigin.os`, product name `Sovereign Origin OS`, version synced with
  `desktop/package.json` (`0.1.0`);
- `web/` shipped as an extra resource (read by `resolveWebRoot()`) plus `LICENSE` and Electron's
  own license files (`LICENSES.chromium.html`) in the installed tree;
- a Windows `.ico`/PNG icon generated at packaging time from `assets/icon.svg` (kept out of the
  repo so the no-raster rule stays intact);
- a clean-machine install test (no Node, offline) and a Steam client test of the achievements.

## Files

```
desktop/package.json        private wrapper package (electron pinned in devDependencies)
desktop/scripts/sync-web.mjs  copy index/manifest/sw/assets/styles/src/data (+LICENSE/README) → desktop/web/
desktop/src/main.cjs        Electron main: app:// protocol, hardened window, IPC wiring, --smoke
desktop/src/preload.cjs     sandboxed preload: window.SovereignStorage + window.SovereignPlatform
desktop/src/filestore.cjs   atomic JSON file store + legacy migration + corrupt-file recovery
desktop/src/steam.cjs       achievement/stat name maps + opt-in steamworks.js-style adapter
desktop/src/bridge.cjs      IPC channel handlers (createHandlers / bindIpc), Electron-free
desktop/src/protocol.cjs    app:// URL → file path containment + MIME types
desktop/test/*.test.cjs     node --test suites (filestore, steam, bridge + protocol)
```

Smoke output (window is kept hidden; a throwaway `userData` folder is created and removed):

```json
{"ok":true,"url":"app://sovereign-origin/index.html","origin":"app://sovereign-origin","platform":"desktop","platformApi":true,"storageApi":true,"setOk":true,"getOk":"ok","rmOk":true,"booted":true,"saveClicked":true,"consoleErrors":[],"saveFile":{"present":true,"saveVersion":1,"worldSeed":1915032469,"lang":"th","speed":1,"clockMin":361,"relayKeys":5},"platformActive":false,"storeFile":"sovereign-origin-save.json"}
```
