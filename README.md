# SOVEREIGN ORIGIN OS — Diegetic OS Survival Simulation

> **Play now:** <https://krisakornutama.github.io/sovereign-origin-game/>
> **Main project / data source:** <https://github.com/krisakornutama/sovereign-origin> · `main` @ `1fe0ae2` (v1.3.10)

A browser game that pretends to be the operating system of an off-grid smallholder homestead. You are the operator of a solar + LiFePO4 microgrid, five raised farm beds, a layer coop, a chest freezer full of the food you eat, a local AI node, and a tiny set of containers that hold the whole thing together. Keep the cold chain alive, keep the batteries above the cut-off, keep yourself from burning out, survive 8 kinds of crisis, and reach **Day 90** with a Survival Runway of at least 30 days.

Everything is **Vanilla HTML + CSS + JavaScript (ES Modules)**, **zero runtime dependencies**, **no framework**, **no build step**. Every chart, schematic and camera feed is drawn live from simulation state with SVG / Canvas 2D / DOM — there are no PNG/JPG sprites or fake chart images in the repo.

---

## ภาษาไทย (สรุป)

**Sovereign Origin OS** คือเกมจำลองการอยู่รอดในรูปแบบ "ระบบปฏิบัติการสมมติ" — คุณดูแลระบบไฟโซลาร์ + แบตเตอรี่ LiFePO4, แปลงปลูก 5 แปลง, เล้าไก่, ตู้แช่อาหาร, AI Node และคอนเทนเนอร์ ให้อยู่รอดถึง **วันที่ 90** โดยมี Food Runway เหลืออย่างน้อย 30 วัน

- 6 แท็บเต็ม: `COMMAND`, `ENERGY`, `FARM`, `WAR-ROOM`, `AI`, `LIFE & OPS` — ทุกค่าผูกกับ state จริง
- **วิกฤต 8 เหตุการณ์** (Storm Outage, Perimeter Breach, Thermal Spike, Sensor Drift, Service Crash, Supply Freeze, Blight Outbreak, Battery Thermal) พร้อม Decision Matrix, Countdown, Crisis Log และกล้อง CAM-01 เปลี่ยนตามวิกฤต
- **AI Node จริง**: เลือกโมเดล 3B/8B/14B, คิวงาน Forecasting / Crop Diagnosis / Auto-Rule Suggest / Log Audit ที่กินไฟและ RAM/VRAM จริง หยุดเมื่อรีเลย์ AI_NODE ปิด
- **Rule Editor**: สร้าง/ลบกฎเองได้ (1–2 เงื่อนไข AND/OR + คำสั่ง 4 แบบ), ช่องกฎ 4→8→12 ตามสกิล SOLAR & IOT, **Simulation Preview 3 ชม.** จับ oscillation ก่อนสร้างกฎ
- **เสียง 6 กลุ่ม** สังเคราะห์ด้วย Web Audio API (UI/รีเลย์, แจ้งเตือน, วิกฤต/ไซเรน/นับถอยหลัง, ฝน/ฟ้าร้อง, Backup/Level Up/งาน AI เสร็จ, Ambience day/night/storm) + ปุ่ม Mute
- ภาษาไทยเป็นค่าเริ่มต้น สลับ TH/EN ได้จากปุ่มบนแถบด้านบน (ทุกข้อความผ่าน `src/i18n.js`)
- บันทึกอัตโนมัติลง `localStorage` (คีย์ `sovereign-origin-os.save.v1`), **ส่งออก/นำเข้าเซฟเป็นไฟล์ JSON ได้** (`sovereign-origin-save` v1 ผ่านการตรวจ `hydrateState`/`hydrateAchievements`), ทำงานออฟไลน์ได้เต็มที่ (PWA manifest + service worker cache 39 รายการ + CSP), ไม่มี dependency, ไม่มีขั้นตอน build
- **เกมแพด / Steam Deck:** standard mapping — A ยืนยัน · B ปิด/ถอย · START pause · LB/RB สลับแท็บ · D-pad/อนาล็อกเลื่อนโฟกัสที่มี ring `.is-gp-focus`
- **About / ข้อมูลและความเป็นส่วนตัว / สัญญาอนุญาต:** ปุ่ม info บน top bar → modal (หยุดเวลาเกม, ลิงก์ source/LICENSE/upstream, TH/EN)
- ข้อมูล seed/schema มาจากโปรเจกต์ `sovereign-origin` (v1.3.10) แบบ snapshot — ดูที่มาที่ [`data/seed/README.md`](data/seed/README.md)

---

## Quick start

Requires **Node.js ≥ 20** (no `npm install` — there are no dependencies).

```bash
npm run dev        # zero-dep static server → http://localhost:5173  (PORT=xxxx to override)
npm test           # 80 unit tests (node --test): simulation, rules, crisis, AI, audio, state/save/i18n, save I/O, gamepad
npm run sim        # headless 90-day balance run: idle / steward / farmer / careless
npm run check      # structure, zero deps, no raster images, TH/EN parity, PWA/CSP wiring, seed sanity, tests, sim sanity
```

Browser QA (needs `npm run dev` running and Chrome/Edge installed; screenshots, downloads and profiles are written to the gitignored `.qa/` folder):

```bash
npm run qa:layout  # 6 tabs × 1440×900 / 1920×1080 / 1280×800 overflow + screenshot audit
npm run qa:s1      # random seed, settings persistence, achievements, platform bridge
npm run qa:s2      # PWA/CSP/SW cache, About modal, export/import round-trip, gamepad, offline reload
```

The QA scripts target `http://localhost:5173/` by default (set `QA_URL` to target another origin).

Useful simulation flags:

```bash
node scripts/balance-sim.mjs --quick                        # 10-day smoke run (used by `npm run check`)
node scripts/balance-sim.mjs --strategy steward --trace     # day-by-day trace of the careful policy
node scripts/balance-sim.mjs --strategy farmer --days 90    # casual player without load discipline
node scripts/balance-sim.mjs --days 30 --seed 12345 --json  # custom horizon / RNG seed, machine readable
```

### Current 90-day balance snapshot (default seed)

| Strategy | Result | What it does | Outcome |
|---|---|---|---|
| `idle` | defeat (BURNOUT) ≈ Day 5.1 | touches nothing | never sleeps or rests |
| `careless` | defeat (BURNOUT) ≈ Day 2.5 | freezer off from Day 1 | > 12 °C, cold chain collapses, food spoils |
| `farmer` | defeat (STARVATION) ≈ Day 75.6 | farms, feeds, treats crises, rests — but no load discipline and no studying | 13 blackouts, freezer peaks 22.7 °C, ~111k kcal spoiled |
| `steward` | **victory** at Day 90 | full care: crops, compost, feed, drill, wellbeing, study + load discipline | 0 blackouts, 0 spoiled kcal, Runway ≈ 57 days |

The spread is the design lesson: caring for crops and yourself is not enough — you also need to manage loads (lights/cameras at night and before bad weather) and keep studying. Results vary with `--seed`; `steward` wins and `farmer` loses on multi-seed checks, while `idle` and `careless` fail early on every seed.

## Controls

- `Space` — pause / resume time (ignored while typing in a text field or when a button has focus so it can activate normally)
- `1`–`6` — switch tabs (COMMAND, ENERGY, FARM, WAR-ROOM, AI, LIFE & OPS)
- `Esc` — close the active modal
- Top bar — speed `PAUSE / 1X / 2X / 4X`, Mute, language TH ⇄ EN, About / Privacy / License (info button)
- Click any relay row or quick-override tile to toggle the real relay (subject to the anti-chatter guard)
- **Gamepad (standard mapping / Steam Deck):** A confirm (first press on a screen or modal only shows the focus ring), B back / close modal / clear ring, START pause / resume, LB / RB previous / next tab (wraps), D-pad or left stick move the focus ring to the nearest control in that direction. The LIFE & OPS tab has **EXPORT SAVE** / **IMPORT SAVE** (JSON) next to the seed, volume and reduce-motion settings.

## Features (Phase 1–3, Phase 4 polish)

- **Persistent OS shell** — Top Status Bar (title, DAY / HH:MM, weather + temperature, RUNWAY, BATT%, HP, STRESS, speed controls, Mute, TH/EN), left rail with 6 tabs and alert dots, Bento stage, bottom container strip (API, DB, EMQX, VISION, MEM, WATCHDOG, SYS HEALTH %, AUTO-RECOVERY). Fits **1440×900 with no page scroll**; also checked at 1920×1080 and 1280 wide.
- **Time loop** — 1 tick = 1 game minute. At `1X`, one game day takes ≈ 6.7 real minutes (280 ms per game minute); `2X` / `4X` scale that up. Modal dialogs (confirm/end) pause the simulation clock.
- **Weather** — 4 deterministic, seeded weather types (`SUNNY` 1.0, `CLOUDY` 0.55, `HEAVY_RAIN` 0.20, `STORM` 0.08 solar factor) with daily hi/lo temperatures and a 3-day forecast.
- **COMMAND** — four KPI cards (Runway, Battery, Freezer, Containers), 24 h trend charts (solar vs load, SOC, freezer temperature), live alert feed, quick relay overrides, 3-day forecast, knowledge cards sourced from the upstream `knowledge/` articles.
- **ENERGY** — SVG power-flow schematic (Solar 2.2 kW → MPPT → LiFePO4 48 V 5.0 kWh → Inverter 3.5 kW → 5 relays), live relay switches with anti-chatter guard (2 game-min cooldown, 10 rapid toggles → 10 game-min lock), 24 h Solar vs Load Canvas chart, Rule Engine, **Rule Editor** (add/delete custom rules, 4→8→12 slots with SOLAR & IOT level, 1–2 conditions AND/OR, 4 action types, **3 h Simulation Preview** that flags oscillation before a rule can be added), manual override below the 10% SOC cut-off, surplus diversion to a water heater when SOC > 95%.
- **FARM** — 5 plots with moisture / NPK / growth / health, water tank and pump, layer coop (12 hens: feed, stress, eggs), hot-compost batch loop, freezer temperature with spoilage above 8 °C, dry + fresh stores, and the Survival Runway gauge.
- **WAR-ROOM** — 8 crisis events with Decision Matrix choices, countdown timer, timeout fallback (default choice), Crisis Log history, Canvas CAM-01 with thermal/night vision and per-crisis overlays, alert fanout log (`TELEGRAM` / `LINE` / `DISCORD`).
- **AI** — local model tiers 3B / 8B / 14B bound to the real `AI_NODE` relay; real job queue (1 active + 3 pending) for Nightly Forecast, Crop Diagnosis, Auto-Rule Suggest and Log Audit; real VRAM / RAM / watt gauges (base tier + active-job surcharge); results feed the game (forecast, at-risk plots, rule suggestions you can add with one click, alert audit); jobs pause when `AI_NODE` is off or in a blackout.
- **LIFE & OPS** — wellbeing gauges (Stamina, HP, Focus, Stress, Sleep Debt), REST 6H / MEDITATE / STUDY actions that consume game time, 4 skills with XP/levels (SOLAR & IOT unlocks more rule slots), container tiles, watchdog every game hour, auto-backup at 03:00, restore drill with Verified Backup, stress/sleep impairment modifiers.
- **Audio** — Web Audio API synthesised sounds in 6 groups: UI click & relay, info/warn/critical chimes, crisis siren/countdown/freezer siren, rain & thunder, backup arpeggio/level-up/AI job done, and an ambience bed that follows day/night/storm. Mute persists in the save.
- **Autosave** — `localStorage` snapshot (debounced + on unload) with hydration guards and save repair for older saves, `NEW GAME` confirm modal, end-game modal (victory / defeat) with Endless Mode.
- **Save export / import** — LIFE & OPS → SYSTEM SETTINGS → `EXPORT SAVE` downloads `sovereign-origin-save-0x<SEED>-dayNN.json`, an envelope holding the run save, the global achievement unlocks, app version and timestamp (`format: "sovereign-origin-save"`, `formatVersion: 1`). `IMPORT SAVE` accepts that envelope or a bare run save, validates it through `hydrateState()` / `hydrateAchievements()`, merges achievements with the local ones and rebuilds the UI. Invalid or newer-format files are rejected with a toast and leave the current run untouched.
- **PWA & offline-first** — `manifest.webmanifest` (standalone, vector `assets/icon.svg`), a Content-Security-Policy meta tag (self-only, 11 directives, no `unsafe-eval`), and `sw.js` precaching 39 entries in `sovereign-origin-os-v1` with stale-while-revalidate. Reloading offline still boots the whole game from cache; uncached requests fail cleanly with 503. The service worker is registered only over http/https.
- **About / Data & Privacy / License modal** — the top-bar info button opens a TH/EN modal (pauses the simulation clock while open) with controls, a plain-language privacy statement (no telemetry, accounts or external network requests), and links to the public source repository, the AGPL-3.0 license text and the upstream `sovereign-origin` project.
- **Gamepad / Steam Deck** — a standard-mapping gamepad polled once per animation frame: A confirm, B back, START pause, LB/RB tab cycling, D-pad / left stick spatial focus navigation with a `.is-gp-focus` ring. Focused controls are activated with a real click, so the same buttons drive the relays, Rule Editor and modals. Verified against 1280×800 (Deck resolution) and 1440×900.

## How the simulation works

- **Energy:** PV follows a bell curve between 06:00 and 18:00 scaled by the weather factor and MPPT efficiency; the inverter feeds the relays and charges/drains the 5.0 kWh LFP battery; below **10% SOC** the inverter blacks out (all loads drop) and recovers at **12%** — or hold **Manual Override** to keep going at the cost of battery health. The AI node draws tier base watts plus a per-job surcharge.
- **Freezer:** thermostat hysteresis 3.2–4.2 °C targeting 4.0 °C; compressor draws 120 W only while cooling, ~45% duty cycle; above **8 °C** fresh food starts to spoil, above **12 °C** it spoils fast and stress rises.
- **Farm:** each bed has moisture, health and N-P-K. Rain and pump water fight evapotranspiration with field-capacity drainage at 84% so beds cannot drown. Growth slows when too dry or too wet; nutrients deplete with growth and are replenished by compost. Harvest adds fresh kcal to the freezer; replant and keep the rotation going.
- **Rule engine:** 4 seed rules evaluated every minute — IF–THEN with AND/OR, timed relay actions, alert latching and a surplus-diversion load:
  1. `BATT_SOC < 25` → shed `AI_NODE`
  2. `SOIL_MOISTURE < 35 AND BATT_SOC > 40` → run `WATER_PUMP` for 30 min
  3. `FREEZER_TEMP > 8` → send an alert
  4. `BATT_SOC > 95` → divert surplus to `WATER_HEATER` up to 600 W (disabled by default)
- **Crisis loop:** `stepEvents` checks for a crisis every game hour (seeded, seasonal); an active crisis shows 2–3 choices with real effects (relay restore, cooling boost, charge throttle, container restart, ration, isolation, etc.). If the countdown reaches 0 the default choice is applied automatically. Service Crash always offers a manual repair fallback, so the game cannot dead-lock. Stress > 70 or Sleep Debt > 4 h slows repairs by ×1.4.
- **Operator:** awake hours build sleep debt and stress; resting 6 h, meditating and studying recover them. Sleep debt > 4 h or sustained stress near 99.5 leads to burnout (defeat). Food runway is `(kcalDry + kcalFresh × (1 − spoilageRate)) / 2200 kcal/day`.
- **Ops:** watchdog every game hour, auto-backup at 03:00, restore drill once per day when the last backup is OK, EMQX brown-out during blackouts.

## Project layout

```
index.html              persistent shell (top bar, rail, stage with 6 tab sections, bottom strip),
                        CSP meta, manifest link, theme-color
manifest.webmanifest    PWA manifest (standalone, relative ./ scope, SVG icon)
sw.js                   service worker — precache 39 entries, stale-while-revalidate, offline fallback
assets/icon.svg         vector app icon (no raster)
styles/
  tokens.css            colours, fonts, spacing, radii, reduce-motion override
  layout.css            shell grid, bento grid, responsive breakpoints
  components.css        cards, buttons, toggles, gauges, bars, feed, rule editor, settings/save row, modal, toast, about, gamepad ring
  crisis.css            alert/crisis border modes, scanline, animations
src/
  main.js               boot, timer loop, keybindings, autosave, action wiring, modals, gamepad polling, SW registration
  state.js              createInitialState(seed), hydrateState(), summarizeRun()
  simulation.js         stepMinute(state, seed) + all actions (pure, Node-safe)
  rules.js              rule engine, custom rule builder/validation, rule capacity
  rulePreview.js        3h cloned-state simulation + oscillation detection
  ai.js                 local AI node: job queue, real usage, results, suggestions
  weather.js            deterministic per-day weather + 3-day forecast
  ops.js                container health, watchdog, backup, restore drill, sys health
  events.js             crisis event deck (8 events) + scheduler/resolver
  audio.js              Web Audio API synth (6 sound groups) + mute + ambience
  achievements.js       20 achievements, predicates, global store, toast copy keys
  platform.js           window.SovereignPlatform bridge v1 (no-op on the web)
  saveio.js             save export envelope, import validation, achievement merge, filename
  gamepad.js            pure standard-gamepad → UI action mapping + poller
  version.js            APP_VERSION + public source / license / upstream URLs
  i18n.js               TH/EN dictionary + t(), setLang, alertText, formatters
  store.js              injectable localStorage wrapper
  seed.js  alerts.js  util.js
  ui/                   dom.js charts.js shell.js command.js energy.js farm.js
                        warRoom.js ai.js lifeOps.js about.js
data/seed/              sovereign-origin.seed.json + provenance/balance notes
scripts/                serve.mjs (dev server) · balance-sim.mjs · check.mjs
scripts/qa/             cdp.mjs (zero-dep CDP driver) · run-layout.mjs · run-s1.mjs · run-s2.mjs
tests/                  simulation · rules · state · events · ai · ruleEditor · audio · achievements · saveio · gamepad
.github/workflows/      pages.yml — test → check → deploy GitHub Pages
.qa/                    gitignored QA artifacts (browser profiles, screenshots, downloads)
QUEUE.md / STATUS.md    phase checklist, decision log, delivery log, handoff state
DEVLOG.md               append-only development log (newest first)
AGENTS.md               collaboration rules
```

## QA

- **Balance:** `npm run sim` runs idle / steward / farmer / careless for 90 days and fails on any non-finite value or exception. `--seed` and `--days` vary the run; `--json` gives machine-readable output. Current default-seed snapshot: idle defeat Day 5.1 (BURNOUT), careless defeat Day 2.5, farmer defeat Day 75.6 (STARVATION), steward victory at Day 90 (Runway ≈57 days, 0 blackouts).
- **Unit tests:** `npm test` (80 tests in 10 files) covers simulation, rule engine, crisis events, AI node, rule editor preview, audio safety, state/save/i18n, save I/O (export/import validation, achievement merge) and gamepad mapping.
- **Structure & i18n:** `npm run check` (176 checks) validates required files, zero dependencies, no raster images, TH/EN dictionary shape, placeholder parity, every literal/dynamic i18n key, no hardcoded Thai outside the dictionary/seeded data, PWA manifest / service worker precache / CSP wiring, seed sanity, tests and a 10-day headless balance run.
- **Browser QA:** zero-dependency CDP scripts in `scripts/qa/` drive headless Chrome/Edge (start `npm run dev` first): `run-layout.mjs` (6 tabs × 3 viewport sizes, overflow + screenshot audit), `run-s1.mjs` (random seed, settings, achievements, platform bridge), `run-s2.mjs` (manifest/CSP/SW cache, About modal TH/EN, export → fresh run → import round-trip, invalid import rejection, fake gamepad navigation, offline reload). Profiles, exports and screenshots go to the gitignored `.qa/` folder. All three suites pass with zero console errors and zero CSP violations.

## Hosting / deploy

There is no build step: the repository **is** the artifact. `.github/workflows/pages.yml` runs `npm test` and `npm run check` on every push to `main` and then publishes the tree to GitHub Pages at <https://krisakornutama.github.io/sovereign-origin-game/>. To host elsewhere, copy the static files (excluding `tests/`, `scripts/`, `.git/`, `.qa/`) to any static host; `scripts/serve.mjs` works locally as a minimal zero-dependency server. The service worker and installable PWA features activate over http(s) (or localhost); everything still runs over `file://` without them.

## Data provenance & licence

- Schema, seed shapes, energy constants, relay-guard thresholds, backup policy and the five knowledge articles come from [`krisakornutama/sovereign-origin`](https://github.com/krisakornutama/sovereign-origin) v1.3.10 (`main` @ `1fe0ae231ffc0eaae7ceed8beaf012bbacdad0df`). See [`data/seed/README.md`](data/seed/README.md) for the exact mapping and for which `game*` values are simulation-layer tuning.
- All simulation formulas (freezer drift, spoilage, crop growth, animal stress, operator wellbeing, solar curve) are original to this game and documented in code with `SIM LAYER:` comments where they extend the upstream data.
- Licence: **AGPL-3.0-only** — see [`LICENSE`](LICENSE).

## Contributing / continuing the project

Read `AGENTS.md`, `STATUS.md`, `QUEUE.md` and `DEVLOG.md` first. The workflow requires a short work queue before edits, evidence-backed tests/QA, and a commit + push to `main` with updated docs so another agent can pick up immediately.
