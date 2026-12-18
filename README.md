# SOVEREIGN ORIGIN OS — Diegetic OS Survival Simulation

> **Play now:** <https://krisakornutama.github.io/sovereign-origin-game/>
> **Main project / data source:** <https://github.com/krisakornutama/sovereign-origin> · `main` @ `1fe0ae2` (v1.3.10)

A browser game that pretends to be the operating system of an off-grid smallholder homestead. You are the operator of a solar + LiFePO4 microgrid, five raised farm beds, a layer coop, a chest freezer full of the food you eat, a local AI node, and a tiny set of containers that hold the whole thing together. Keep the cold chain alive, keep the batteries above the cut-off, keep yourself from burning out, and reach **Day 90** with a Survival Runway of at least 30 days.

Everything is **Vanilla HTML + CSS + JavaScript (ES Modules)**, **zero runtime dependencies**, **no framework**, **no build step**. Every chart, schematic and camera feed is drawn live from simulation state with SVG / Canvas 2D / DOM — no PNG/JPG sprites or fake chart images exist in the repo.

---

## ภาษาไทย (สรุป)

**Sovereign Origin OS** คือเกมจำลองการอยู่รอดในรูปแบบ "ระบบปฏิบัติการสมมติ" — คุณดูแลระบบไฟโซลาร์ + แบตเตอรี่ LiFePO4, แปลงปลูก 5 แปลง, เล้าไก่, ตู้แช่อาหาร, AI Node และคอนเทนเนอร์ต่าง ๆ ให้อยู่รอดถึง **วันที่ 90** โดยมี Food Runway เหลืออย่างน้อย 30 วัน

- ธีมมืด Obsidian/Slate Glass, ตัวเลข telemetry เป็น monospace, ทุกกราฟวาดสดจาก state จริง
- 6 แท็บ: `COMMAND`, `ENERGY`, `FARM`, `WAR-ROOM`, `AI`, `LIFE & OPS` (เฟส 1: สามแท็บแรกเต็ม, ที่เหลือเป็นโครงที่ผูกค่าจริง + ปุ่มพื้นฐาน)
- ภาษาไทยเป็นค่าเริ่มต้น สลับ TH/EN ได้จากปุ่มบนแถบด้านบน
- บันทึกอัตโนมัติลง `localStorage` (คีย์ `sovereign-origin-os.save.v1`)
- ทำงานออฟไลน์ได้เต็มที่หลังเปิดครั้งแรก (ทุกอย่างเป็นไฟล์ static), ไม่มี dependency, ไม่มีขั้นตอน build
- ข้อมูล seed/schema มาจากโปรเจกต์ `sovereign-origin` (v1.3.10) แบบ snapshot — ดูที่มาที่ [`data/seed/README.md`](data/seed/README.md)

```bash
npm run dev      # เปิดเซิร์ฟเวอร์ทดลองที่ http://localhost:5173
npm test         # unit tests (node --test)
npm run sim      # จำลอง 90 วันแบบ headless (สมดุล + ตรวจ NaN)
npm run check    # ตรวจโครงสร้าง/ข้อจำกัด + tests + sim sanity
```

---

## Features (Phase 1 — Playable Skeleton)

- **Persistent OS shell** — Top Status Bar (title, DAY / HH:MM, weather + temperature, RUNWAY, BATT%, HP, STRESS, `[PAUSE][1X][2X][4X]`, Mute, TH/EN), left rail with 6 tabs and alert dots, Bento stage, bottom container strip (API, DB, EMQX, VISION, MEM, WATCHDOG, SYS HEALTH %, AUTO-RECOVERY). Fits **1440×900 with no page scroll**; also checked at 1920×1080 and 1280 wide.
- **Time loop** — 1 tick = 1 game minute. At `1X`, one game day takes ≈ 6.7 real minutes (280 ms per game minute); `2X` / `4X` scale that up; `Space` pauses/resumes.
- **Weather** — 4 deterministic, seeded weather types (`SUNNY` 1.0, `CLOUDY` 0.55, `HEAVY_RAIN` 0.20, `STORM` 0.08 solar factor) with daily hi/lo temperatures and a 3-day forecast.
- **COMMAND** — four KPI cards (Runway, Battery, Freezer, Containers), 24 h trend charts (solar vs load, SOC, freezer temperature), live alert feed, quick relay overrides, 3-day forecast, knowledge cards sourced from the upstream `knowledge/` articles.
- **ENERGY** — SVG power-flow schematic (Solar 2.2 kW → MPPT → LiFePO4 48 V 5.0 kWh → Inverter 3.5 kW → 5 relays), live relay switches with anti-chatter guard (2 game-min cooldown, 10 rapid toggles → 10 game-min lock), 24 h Solar vs Load Canvas chart, **Rule Engine with the 4 default rules** (enable/disable each), manual override below the 10% SOC cut-off, surplus diversion to a water heater when SOC > 95% and rule-04 is enabled.
- **FARM** — 5 plots with moisture / NPK / growth / health, water tank and pump, layer coop (12 hens: feed, stress, eggs), hot-compost batch loop, freezer temperature with spoilage above 8 °C, dry + fresh stores, and the Survival Runway gauge.
- **WAR-ROOM / AI / LIFE & OPS** — themed Phase 1 structures with live-bound values: Canvas CCTV standby with real overlay, alert fanout log from real `AlertEvent`s, AI tier picker (3B / 8B / 14B — changes `AI_NODE` wattage immediately), operator wellbeing gauges and working REST / MEDITATE / STUDY actions, container tiles, restore-drill button, watchdog + backup status.
- **Audio stub** — Web Audio API synthesised clicks, relay thunks, info/warn/critical chimes, sirens, rain/thunder and ambience; Mute toggle persists in the save.
- **Autosave** — `localStorage` snapshot (debounced + on unload) with hydration guards, `NEW GAME` confirm modal, end-game modal (victory / defeat) with Endless Mode.

## Quick start

Requires **Node.js ≥ 20** (no `npm install` — there are no dependencies).

```bash
npm run dev        # zero-dep static server → http://localhost:5173  (PORT=xxxx to override)
npm test           # 27 unit tests (node --test) for simulation, rule engine, state/save/i18n
npm run sim        # headless 90-day balance run: idle / steward / careless strategies
npm run check      # required files, zero deps, no raster images, i18n coverage, seed sanity, tests, sim sanity
```

Useful simulation flags:

```bash
node scripts/balance-sim.mjs --quick                       # 10-day smoke run (used by `npm run check`)
node scripts/balance-sim.mjs --strategy steward --trace    # day-by-day trace of the careful policy
node scripts/balance-sim.mjs --days 30 --seed 12345 --json # custom horizon / RNG seed, machine readable
```

Current 90-day balance snapshot:

| Strategy | Result | Notes |
|---|---|---|
| `idle` | defeat (BURNOUT) ≈ Day 6.8 | never sleeps, never manages stress |
| `steward` | **victory** at Day 90 | ≈ 19 harvests, 0 spoiled kcal, 0 blackouts, Runway ≈ 44 days |
| `careless` | defeat (BURNOUT) ≈ Day 2.7 | freezer off → > 12 °C → cold chain collapses, food spoils |

## Controls

- `Space` — pause / resume time
- `1`–`6` — switch tabs (COMMAND, ENERGY, FARM, WAR-ROOM, AI, LIFE & OPS)
- Top bar — speed `PAUSE / 1X / 2X / 4X`, Mute, language TH ⇄ EN
- Click any relay row or quick-override tile to toggle the real relay (subject to the anti-chatter guard)

## How the simulation works

- **Energy:** PV follows a bell curve between 06:00 and 18:00 scaled by the weather factor and MPPT efficiency; the inverter feeds the relays and charges/drains the 5.0 kWh LFP battery; below **10% SOC** the inverter blacks out (all loads drop) and recovers at **12%** — or hold **Manual Override** to keep going at the cost of battery health.
- **Freezer:** thermostat hysteresis 3.2–4.2 °C targeting 4.0 °C; compressor draws 120 W only while cooling, ~45% duty cycle; above **8 °C** fresh food starts to spoil, above **12 °C** it spoils fast and stress rises.
- **Farm:** each bed has moisture, health and N-P-K. Rain and pump water fight evapotranspiration with field-capacity drainage at 84% so beds cannot drown. Growth slows when too dry or too wet; nutrients deplete with growth and are replenished by compost. Harvest adds fresh kcal to the freezer; replant and keep the rotation going.
- **Rule engine:** 4 seed rules evaluated every minute — IF–THEN with AND/OR, timed relay actions, alert latching and a surplus-diversion load:
  1. `BATT_SOC < 25` → shed `AI_NODE`
  2. `SOIL_MOISTURE < 35 AND BATT_SOC > 40` → run `WATER_PUMP` for 30 min
  3. `FREEZER_TEMP > 8` → send an alert
  4. `BATT_SOC > 95` → divert surplus to `WATER_HEATER` up to 600 W (disabled by default)
- **Operator:** awake hours build sleep debt and stress; resting 6 h, meditating and studying recover them. Sleep debt > 4 h or sustained stress near 99.5 leads to burnout (defeat). Food runway is `(kcalDry + kcalFresh × (1 − spoilageRate)) / 2200 kcal/day`.
- **Ops:** watchdog every game hour, auto-backup at 03:00, restore drill once per day when the last backup is OK, EMQX brown-out during blackouts.

## Project layout

```
index.html              persistent shell (top bar, rail, stage with 6 tab sections, bottom strip)
styles/
  tokens.css            colours, fonts, spacing, radii
  layout.css            shell grid, bento grid, responsive breakpoints
  components.css        cards, buttons, toggles, gauges, bars, feed, modal, toast
  crisis.css            alert/crisis border modes, scanline, animations
src/
  main.js               boot, timer loop, keybindings, autosave, action wiring
  state.js              createInitialState(seed), hydrateState(), summarizeRun()
  simulation.js         stepMinute(state, seed) + all actions (pure, Node-safe)
  rules.js              rule engine: evaluateRules, setRuleEnabled, diversionCapacityW
  weather.js            deterministic per-day weather + 3-day forecast
  ops.js                container health, watchdog, backup, restore drill, sys health
  events.js             crisis event deck data (Phase 2 hooks)
  audio.js              Web Audio API synth + mute
  i18n.js               TH/EN dictionary + t(), setLang, alertText, formatters
  store.js              injectable localStorage wrapper
  seed.js  alerts.js  util.js
  ui/                   dom.js charts.js shell.js command.js energy.js farm.js
                        warRoom.js ai.js lifeOps.js
data/seed/              sovereign-origin.seed.json + provenance/balance notes
scripts/                serve.mjs (dev server) · balance-sim.mjs · check.mjs
tests/                  simulation.test.mjs · rules.test.mjs · state.test.mjs
.github/workflows/      pages.yml — test → check → deploy GitHub Pages
QUEUE.md                phase checklist, rules, decision log, delivery log
STATUS.md / AGENTS.md   handoff docs for the next agent/contributor
```

## Hosting / deploy

There is no build step: the repository **is** the artifact. `.github/workflows/pages.yml` runs `npm test` and `npm run check` on every push to `main` and then publishes the tree to GitHub Pages. To host elsewhere, copy the static files (excluding `tests/`, `scripts/`, `.git/`) to any static host; `scripts/serve.mjs` works locally as a minimal zero-dependency server.

## Data provenance & licence

- Schema, seed shapes, energy constants, relay-guard thresholds, backup policy and the five knowledge articles come from [`krisakornutama/sovereign-origin`](https://github.com/krisakornutama/sovereign-origin) v1.3.10 (`main` @ `1fe0ae231ffc0eaae7ceed8beaf012bbacdad0df`). See [`data/seed/README.md`](data/seed/README.md) for the exact mapping and for which `game*` values are simulation-layer tuning.
- All simulation formulas (freezer drift, spoilage, crop growth, animal stress, operator wellbeing, solar curve) are original to this game and documented in code with `SIM LAYER:` comments where they extend the upstream data.
- Licence: **AGPL-3.0-only** — see [`LICENSE`](LICENSE).

## Contributing / continuing the project

Read `AGENTS.md`, `STATUS.md` and `QUEUE.md` first. The queue rules require every phase to be committed and pushed to `main` with `QUEUE.md` / `STATUS.md` updated so another agent can pick up immediately.
