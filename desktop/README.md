# Sovereign Origin OS — Desktop Wrapper (S3)

Electron wrapper for the finished web game. It lives entirely under `desktop/` so the game
itself keeps its rules: vanilla HTML/CSS/JS ES Modules, **zero runtime dependencies**, **no build
step**, no raster images. The wrapper adds one devDependency (`electron`) and nothing else.

Status: **skeleton + Windows x64 packaging shipped** (`npm run smoke` boots the real Electron app;
`npm run package` builds a portable exe and an NSIS installer, both smoke-tested packaged).
Still open before a sellable Windows build: clean-machine install test, SteamPipe upload, live
Steamworks integration in a Steam client, Steam Cloud decision and legal sign-off (see
`docs/steam/STEAM_PLAN.md` §3 M3).

## Run

```bash
cd desktop
npm install          # downloads Electron (the only dependency; node_modules is gitignored)
npm start            # dev run: serves the repo root over app://sovereign-origin/
npm run smoke        # automated boot check → prints SMOKE_RESULT {...}, exits 0/1
npm test             # pure Node unit tests (filestore, steam mapping, bridge, protocol, icon pack)
npm run sync         # copies the static game into desktop/web/ for packaging (gitignored)
npm run icon         # renders assets/icon.svg → build/icon.ico + icon.png (gitignored)
npm run prep         # icon + sync (runs automatically before package*)
npm run package:dir      # unpacked release/win-unpacked/ folder (fastest check)
npm run package:portable # release/Sovereign-Origin-OS-0.1.0-win-x64-portable.exe
npm run package:nsis     # release/Sovereign-Origin-OS-0.1.0-win-x64-setup.exe
npm run package          # both installer + portable, then writes the release manifest
npm run manifest         # release/SHA256SUMS.txt + release-manifest.json from built exes
npm run steampipe -- --app-id <APP_ID> --depot-id <DEPOT_ID>  # stage SteamPipe VDFs in release/steampipe/
```

`package*` scripts run through `scripts/run-builder.mjs`, which points electron-builder cache and
temp at `E:\SovereignBuild` by default (`cache\electron`, `cache\electron-builder`, `tmp`; override
with `SOVEREIGN_BUILD_DIR`) so builds never fill the system drive.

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
> `src/main.js` mirrors the 8 progress counters through `platformSetStat` (`src/platformStats.js`,
> keys match `STAT_NAMES` here) at boot and whenever a counter changes; on the web / without the
> SDK these calls are a no-op. A live Steam client test is still pending (S3b external part).

## Steam Cloud (not enabled yet)

If enabled later, point Steam Auto-Cloud at the `userData` save file
(`sovereign-origin-save.json`, Windows: `%APPDATA%/Sovereign Origin OS/`). The file is written
synchronously on every save (debounced autosave + `beforeunload`), so the renderer's
`beforeunload` save lands before the window closes. Decide Auto-Cloud vs. explicit
`RemoteStorage` calls together with the legal review; nothing is configured in Steamworks yet.

## Packaging (Windows x64 — config + build working, S3b partial)

`npm run package` (or `:dir` / `:portable` / `:nsis`) runs `npm run prep` (icon + web sync) and then
`electron-builder` (`desktop/electron-builder.yml`, pinned `electron-builder@26.18.0` devDependency).
Generated output under `desktop/build/`, `desktop/web/` and `desktop/release/` is gitignored; no
raster asset is committed.

- **Icon at build time** — `scripts/make-icon.cjs` runs inside Electron, draws `assets/icon.svg` into
  an HTML canvas at 256/128/64/48/32/16 px and packs the PNGs into a multi-size `.ico`
  (`scripts/icon-pack.cjs`, pure zero-dependency container writer). `main.cjs` passes
  `build/icon.ico` to `BrowserWindow` when present.
- **App metadata** — `appId com.sovereignorigin.os`, productName `Sovereign Origin OS`, version
  `0.1.0` (from `package.json`), author/copyright `Sovereign Origin OS Contributors`; the packaged
  exe reports ProductName / FileVersion / CompanyName / LegalCopyright / FileDescription.
- **Installed resources** — `resources/web/` (synced game; read via `process.resourcesPath/web`),
  `resources/LICENSE`, `resources/LICENSES.chromium.html`; app code in `resources/app.asar`.
- **Targets** — `release/win-unpacked/` folder, portable exe
  (`Sovereign-Origin-OS-0.1.0-win-x64-portable.exe`, ~111 MB) and NSIS setup
  (`Sovereign-Origin-OS-0.1.0-win-x64-setup.exe`, ~122 MB). NSIS is a guided installer
  (`oneClick: false`, choose install folder, desktop + start-menu shortcuts, uninstaller keeps
  `%APPDATA%\Sovereign Origin OS\sovereign-origin-save.json` with `deleteAppDataOnUninstall: false`).
- **Packaged smoke** — `SOVEREIGN_SMOKE_OUT=<file> "Sovereign Origin OS.exe" --smoke` (or the portable
  exe) writes the same `SMOKE_RESULT` JSON; built exe and portable exe both returned `ok:true`
  with `packaged:true`, save file in a temp userData, `consoleErrors: []`.
- **Portable disk note** — the portable wrapper extracts ~365 MB into `%TEMP%` before launch; it
  needs free space on the system drive (a full C: drive makes it exit without starting). For local
  QA, point `TEMP`/`TMP` at `E:\SovereignBuild\tmp` before launching it.
- **Release manifest** — `npm run manifest` (also chained after `npm run package`) writes
  `release/SHA256SUMS.txt` and `release/release-manifest.json` (version, git commit + dirty flag,
  toolchain versions, timestamp, size + SHA-256 per artifact).
- **SteamPipe staging** — `docs/steam/steampipe/*.template` holds `app_build.vdf`,
  `depot_build.vdf` and `upload.ps1` with `<APP_ID>` / `<DEPOT_ID>` / `<STEAM_USERNAME>` placeholders;
  `npm run steampipe` renders them into `release/steampipe/` with the depot content root pointing at
  `release/win-unpacked/`. Nothing is uploaded without a Steamworks account. Onboarding steps for the
  owner are in `docs/steam/STEAMWORKS_ONBOARDING_TH.md`.
- **NSIS install test (this machine, controlled)** — silent install to `E:\SovereignBuild\install-test`
  succeeded (exit 0): exe + uninstaller + `resources\{web,LICENSE,LICENSES.chromium.html}` present,
  desktop/start-menu shortcuts created, installed exe `--smoke` returned `ok:true packaged:true`,
  silent uninstall (exit 0) removed the app folder, shortcuts and HKCU uninstall entry while keeping
  data under `%APPDATA%\Sovereign Origin OS`. Not a clean-machine test (this PC has Node). For local
  QA, point `TEMP`/`TMP` at `E:\SovereignBuild\tmp` before launching it.


Still external / not done here: code signing certificate (builds are unsigned), real install +
offline test on a clean machine, SteamPipe depot upload/build review, Steamworks live test and
Steam Cloud decision (after legal sign-off).

## Files

```
desktop/package.json        private wrapper package (electron pinned in devDependencies)
desktop/scripts/sync-web.mjs  copy index/manifest/sw/assets/styles/src/data (+LICENSE/README) → desktop/web/
desktop/scripts/build-env.mjs  pure cache/temp root helpers (default E:\SovereignBuild)
desktop/scripts/run-builder.mjs  electron-builder launcher using the E: cache/temp env
desktop/scripts/release-manifest.mjs  SHA256SUMS.txt + release-manifest.json writer
desktop/scripts/steampipe.mjs  SteamPipe VDF/upload template renderer (placeholders → IDs)
desktop/scripts/icon-pack.cjs  pure ICO container packer
desktop/scripts/make-icon.cjs  renders assets/icon.svg → build/icon.ico (runs in Electron)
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
