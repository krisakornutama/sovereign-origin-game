# AGENTS.md — คู่มือสำหรับ agent ที่มารับช่วงต่อ

โปรเจกต์นี้ถูกออกแบบมาให้ agent ตัวใหม่ (หรือคนใหม่) **โคลนแล้วทำงานต่อได้ทันที** โดยไม่ต้องถามบริบทเพิ่ม

## 0. อ่านก่อนลงมือ (เรียงตามลำดับ)

1. `QUEUE.md` — **คิวหลัก + กฎเหล็ก**: ทุกเฟสต้อง push ขึ้น GitHub และอัปเดตคิว/สถานะก่อนจบงาน
2. `STATUS.md` — สถานะล่าสุด: ทำอะไรเสร็จแล้ว, อะไรค้าง, ขั้นตอนถัดไป
3. `git log --oneline -15` — ดูว่ามี commit อะไรล่าสุด
4. `data/seed/README.md` — ที่มาของข้อมูล (schema/seed/knowledge จาก `sovereign-origin` v1.3.10)

## 1. กฎเหล็ก (สรุป — ฉบับเต็มอยู่ใน `QUEUE.md`)

- **ห้ามจบงานโดยไม่ push** — ทุกเฟส/งานก้อนใหญ่ ต้อง `git commit` + `git push origin main`
- อัปเดต `QUEUE.md` (ติ๊ก `[x]`, เพิ่มบรรทัดใน "บันทึกการส่งมอบ") และ `STATUS.md` ทุกครั้งที่จบงาน
- ถ้าโควตาใกล้หมด: หยุดที่โค้ดยังรันได้ → เขียน Handoff ใน `STATUS.md` + `QUEUE.md` → commit → push → ตรวจ `git status` และ `origin/main`
- Commit message: `feat|fix|docs|test|chore(pN): สรุปสั้น ๆ`

## 2. ข้อจำกัดด้านผลิตภัณฑ์ (ห้ามฝ่าฝืน)

- **Vanilla HTML + CSS + JavaScript (ES Modules) เท่านั้น** — runtime 0 dependency, ไม่มี framework, ไม่มี build step, ไม่มีขั้นตอน compile
- **ห้ามใช้ภาพ PNG/JPG ภายนอกเป็นกราฟิกเกมหรือเป็นกราฟปลอม** — ทุกกราฟ/แผนผัง/หน้าจอกล้องต้องวาดด้วย SVG / Canvas 2D / DOM และผูกกับค่าจริงใน `state` · **ข้อยกเว้นเดียวที่เจ้าของอนุมัติ (2027-01-02, งาน P4I): `assets/art/house.png`** = บ้าน 3D ตัวจริงจากโปรเจกต์ Sovereign ใช้ในฉากกล้อง — `scripts/check.mjs` `RASTER_ALLOW` ยอมไฟล์นี้เท่านั้น ห้ามเพิ่ม raster อื่นโดยไม่ได้รับอนุมัติ
- ตัวเลข telemetry ใช้ฟอนต์ monospace, ข้อความบรรยายใช้ sans-serif ที่อ่านง่าย
- ธีมสี (Holographic Command — S12, ดู `styles/tokens.css`): deep-space navy glass `#05070F` / panel `#081124`, เส้นขอบ `#1F3560`, สีสถานะนีออน Emerald `#19E3A0`, Cyan `#22D3EE`, Amber `#FFB020`, Crimson `#FF4D6D`, Violet `#A78BFA`, radius 10/6px + glow tokens; ชื่อ token เดิม (`--obsidian`, `--panel`, `--emerald`, `--cyan`, `--amber`, `--crimson`, `--cam-*`, `--cyber-*`, `--m-*`) ต้องคงไว้
- โครง Shell ถาวร 4 ส่วน: Top Status Bar / Left Sidebar Rail 6 แท็บ / Center Bento Stage / Bottom Container Strip — **ไม่เปิดป๊อปอัปซ้อนหลายชั้น** (ยกเว้นแบนเนอร์วิกฤตใน `WAR-ROOM`, modal จบเกม/ยืนยัน New Game, **AI REPORT modal** และ **KNOCK DECISION popup** (เหตุการณ์คนเคาะประตู — ชั้นเดียว ไม่ซ้อน, หยุดเวลา, ปิดแล้วเดินต่อที่ความเร็วเดิม) และ **DECISION MATRIX popup** (สถานการณ์ปัจจุบัน + ทางเลือกตอบโต้ — ชั้นเดียว ไม่ซ้อน, หยุดเวลา, ปิดแล้วเดินต่อที่ความเร็วเดิม) และ **CAM-01 INTRUDER ALERT popup** (กล้องเห็นผู้บุกรุกสด — ชั้นเดียว ไม่ซ้อน, หยุดเวลา, กดรับทราบแล้วเดินต่อที่ความเร็วเดิม) และ **KNOCK RESULT popup** (ผลลัพธ์จริงของการเคาะประตู — ชั้นเดียว ไม่ซ้อน, หยุดเวลาจนกว่าจะกดรับทราบ) และ **The Origin Will prologue overlay** (`#prologue` z-165 — ปฐมบทครั้งแรกต่อเซฟ/เล่นซ้ำ, ชั้นเดียว ไม่ซ้อน, หยุดเวลา))
- ต้องพอดีจอ **1440×900 โดยไม่เลื่อนแนวตั้ง** (แนวตั้งเลื่อนได้เฉพาะในการ์ด feed/คิว); รองรับ 1280 และ 1920×1080
- ข้อความผู้ใช้ทุกข้อความผ่าน `t('key')` ใน `src/i18n.js` (TH ค่าเริ่มต้น, EN สลับได้) — ห้าม hardcode ข้อความไทย/อังกฤษในไฟล์ UI ยกเว้นชื่อเฉพาะ/สูตร
- ข้อมูลจริงจาก `sovereign-origin` ต้องไม่ถูกบิดเบือน: ฟิลด์ที่มาจาก DB จริงให้คงชื่อตาม seed; ฟิลด์/สูตรที่เป็นของเกมใช้ prefix `game*` หรือคอมเมนต์ `SIM LAYER:` กำกับ

## 3. รัน / ทดสอบ

```bash
npm run dev      # static server zero-dep → http://localhost:5173
npm test         # node --test tests/*.test.mjs
npm run sim      # headless 90 วัน (สถิติสมดุล + ตรวจ NaN)
npm run check    # ตรวจโครงสร้างไฟล์ที่สเปกบังคับ + tests + sim sanity
npm run qa:holo  # browser QA S12 (ต้องมี dev server + Chrome; ภาพ → .qa/)
npm run qa:title # browser QA S13 boot cinematic + title gate (ต้องมี dev server + Chrome)
```

ต้องมี Node.js ≥ 20 (ไม่ต้อง `npm install` — ไม่มี dependency)

## 4. สถาปัตยกรรม

```
index.html            Shell ถาวร + mounts ของทุกแท็บ (แท็บถูกสร้างโดย src/ui/*)
styles/tokens.css     ตัวแปรสี ฟอนต์ spacing z-index
styles/layout.css     Shell grid (top bar / rail / stage / bottom strip) + Bento grid + responsive
styles/components.css การ์ด, ปุ่ม, toggle, gauge, bar, feed, modal, toast
styles/crisis.css     โหมดวิกฤต (ขอบจอ amber/crimson, scanline/grain, แอนิเมชัน alert)
styles/cyber.css      HUD เฉพาะมุมมอง CYBER DEFENSE (การ์ดมุมตัด/คลิปมุม)
styles/fx.css         เลเยอร์ depth เดิม (S7) — backdrop grid, glass chrome, card light
styles/holo.css       Holographic Command (S12) — paint-only layer โหลดหลัง fx.css (aurora/deck grid/CRT, glass, neon accents, HUD cards, boot, ปิด animation เมื่อ reduce-motion)
styles/title.css      Cinematic Boot + Title Screen (S13) — paint-only layer โหลดหลัง holo.css (boot emblem/log/bar, #title overlay z-150, silhouette draw, ปิด animation เมื่อ reduce-motion)
styles/prologue.css   The Origin Will prologue overlay (Scope M) — paint-only layer, #prologue z-165 (เหนือ title, ใต้ toast/modal), reduce-motion kill switch + narrative blocks
src/main.js           Boot, RAF/timer loop, keybindings, autosave, ผูก event จาก simulation → UI/audio
src/state.js          SAVE key/version, createInitialState(seed), serialize/hydrate, helpers (format)
src/simulation.js     ฟิสิกส์หลัก: tick 1 นาทีเกม → stepMinute(state, seed) → events[]
src/rules.js          Rule Engine: evaluateRules(state, seed, clockMin, events), toggleRule, describeRule, preview
src/weather.js        ตารางอากาศรายวัน deterministic ต่อ seed: genDayWeather, getWeatherAt, getForecast
src/food.js           คลังอาหาร: consume, spoilage, runway (อาจรวมใน simulation.js ก็ได้ — ดูของจริง)
src/events.js         (P1 stub) นิยาม Crisis Event Deck 8 เหตุการณ์ + โครง scheduler (P2 เติม logic)
src/ops.js            (P1 stub) container/watchdog/backup — P2 เติม; P1 แค่คำนวณ sysHealth/uptime ประกอบ UI
src/audio.js          Web Audio API synth: click, info/warn/critical, siren, rain/thunder, arpeggio, ambience + Mute
src/originStory.js    The Origin Will (Scope M) — prologue frames, archive beats, knock/visitor narrative, loss causes (pure, Node-safe)
src/i18n.js           พจนานุกรม TH/EN + t(), setLang, interpolate {x}
src/store.js          localStorage load/save/clear (injectable storage สำหรับเทสต์)
src/ui/dom.js         helper ย่อย: el(), html escape, format numbers
src/ui/charts.js      Canvas 2D: DPR handling, line/area chart (solar vs load), sparkline, grid/axis
src/ui/shell.js       Top bar, rail, bottom strip, KPI chips, speed buttons, alert badges, toast
src/ui/command.js     แท็บ COMMAND
src/ui/energy.js      แท็บ ENERGY (SVG schematic + relay list + rule engine + 24h chart)
src/ui/farm.js        แท็บ FARM (plots + coop + compost + freezer/storage + runway gauge)
src/ui/warRoom.js     แท็บ WAR-ROOM (P1: CCTV canvas standby + alert fanout จาก state.alerts จริง)
src/ui/ai.js          แท็บ AI (P1: โครง + เลือก tier ที่ผูกกับ watts จริงของ AI_NODE)
src/ui/lifeOps.js     แท็บ LIFE & OPS (P1: โครง + gauges/ปุ่มพื้นฐานที่มีผลจริงระดับหนึ่ง)
src/ui/bootIntro.js   Cinematic boot sequence (S13) — planBootSteps (pure) + playBootIntro (skip ได้, reduce-motion ข้าม, hard cap)
src/ui/title.js       Title screen gate (S13) — show/hide/renderTitle/syncTitle; รอบใหม่เปิด gate, ?title=0/1 บังคับ, sim หยุดขณะเปิด
src/ui/prologue.js    The Origin Will prologue overlay controller (Scope M) — typewriter, complete-then-advance, skip-all, focus trap, reduce-motion, gamepad
tests/                node --test
scripts/              serve.mjs · balance-sim.mjs · check.mjs
data/seed/            snapshot ข้อมูลจาก sovereign-origin (ดู README ในโฟลเดอร์)
```

### หลักการเขียนโค้ด

- `simulation.js`, `rules.js`, `weather.js`, `ops.js`, `events.js` ต้อง import ได้ใน Node ล้วน (ห้ามแตะ `document`/`window`/`localStorage` ที่ top-level) เพื่อให้ `tests/` และ `scripts/balance-sim.mjs` ใช้ได้
- UI modules: export `render(container, ctx)` และ `update(container, ctx)` (หรือสไตล์เดียวกันทั้งโปรเจกต์ — ดู `src/ui/energy.js` เป็นตัวอย่างอ้างอิง) โดย `ctx = { state, seed, t, lang, actions }`
- การแก้ state จาก UI ให้เรียกผ่าน `actions` ที่ `main.js` ส่งมา (เช่น `actions.toggleRelay(key)`, `actions.setRelay(key, on, by)`, `actions.toggleRule(id)`, `actions.harvest(plotId)`, `actions.applyCompost(plotId)`, `actions.startCompost()`, `actions.buyFeed()`, `actions.setSpeed(n)`, `actions.setLang('th'|'en')`, `actions.setAiTier('3B'|'8B'|'14B')`, `actions.toggleMute()`, `actions.rest()`, `actions.meditate()`, `actions.study()`, `actions.setOverride(bool)`, `actions.newGame()`) — ฟังก์ชันเหล่านี้เป็น pure logic อยู่ใน `simulation.js`/`rules.js` และคืน `events[]` ให้ `main.js` เล่นเสียง/เด้ง toast
- `stepMinute(state, seed)` คืน `events[]` ชนิด: `{type:'alert', alert}`, `{type:'sound', name}`, `{type:'relay', key, on, by}`, `{type:'system', code, ...}` — UI ไม่ควรคำนวณกฎเกมเอง นอกจากการแสดงผล
- `state.alerts` ใช้โครงเดียวกับ `AlertEvent` ของจริง: `{ id, created_at (game clock นาที), severity: 'critical'|'warn'|'info', event_key, titleKey/params (สำหรับ i18n) , channel, sent, suppressed, source }`

## 5. ข้อมูล (state) — ภาพรวม

ดูรายละเอียดจริงใน `src/state.js` (`createInitialState`) — ฟิลด์หลัก:

- `seed` (ทั้ง object จาก `data/seed/sovereign-origin.seed.json`, โหลดผ่าน `src/seed.js`)
- `settings { lang, muted, speed }`, `rng` (state ของ mulberry32), `clockMin` (นาทีนับจาก Day 1 00:00; เริ่ม 360 = 06:00), `status: 'playing'|'victory'|'defeat'`, `defeatReason`
- `weather { schedule[], current, tempC }`, `forecast[3]`
- `energy { battery { capacityKWh, soc, soh, tempC, voltage, currentA }, inverter { online, blackout, manualOverride, ratingKw, loadW, surplusW, diversionW }, solarW, mpptW, netW, relays { FREEZER|WATER_PUMP|AI_NODE|CAMERAS|LIGHTS: { on, watts } }, relayGuard { lastToggleClock{}, lockedUntil{} }, history[] }`
- `freezer { tempC, cooling, targetC, ... }`, `farm { plots[], livestock{}, compost{}, water { tankL, capacityL } }`, `food { kcalDry, kcalFresh, dailyBurnKcal, spoilageRate, spoiledTotalKcal }`
- `operator { hp, maxHp, stress, focus, stamina, sleepDebtH, xp, level, skills{solar,soil,cold,crisis} }`
- `ai { tier: '3B'|'8B'|'14B', queue: [], vramGB, ramGB, accuracy }`, `ops { containers{API,DB,EMQX,VISION}, uptimePct, lastBackup, restoreDrill, watchdogChecks, sysHealthPct, autoRecovery }`
- `rules[]` (จาก seed + runtime), `alerts[]` (ใหม่สุดอยู่ท้ายหรือต้น — ดูโค้ดจริง), `alertState { [key]: { lastSentClock, active } }`, `counters { ... }`, `stats { ... }`
- `meta { saveVersion, createdAt, savedAt, ticksLived, seedRef }`

## 6. นิยาม "เสร็จ" ของแต่ละงาน

- โค้ดรันบน `npm run dev` โดยไม่มี console error
- `npm test` และ `npm run check` ผ่าน
- ถ้าเป็นงาน UI: ตรวจด้วยเบราว์เซอร์ที่ 1440×900 ว่า Shell ไม่ล้นแนวตั้ง และทุกแท็บที่แตะแสดงค่าตรงกับ state
- อัปเดต `QUEUE.md` + `STATUS.md` + push

## 7. การ deploy

- GitHub Pages ผ่าน `.github/workflows/pages.yml` (push `main` → test → check → deploy)
- URL: <https://krisakornutama.github.io/sovereign-origin-game/>
- ไม่มีขั้นตอน build — artifact คือทั้ง repo (ไฟล์ static ทั้งหมด) ระวังอย่าให้มีไฟล์ secret หลุดเข้า repo

## 8. ลิงก์อ้างอิง

- โปรเจกต์หลัก: <https://github.com/krisakornutama/sovereign-origin> (v1.3.10, AGPL-3.0)
- เอกสารโมดูลที่เกี่ยวข้อง: `docs/modules/energy.md`, `farm.md`, `compost.md`, `livestock.md`, `war-room.md`, `crisis.md`, `backup.md`, `health.md`, `skillmatrix.md`, `automation.md`, `relay.md`, `vision.md`, `lifestyle.md`
- โค้ดจริงที่ใช้เป็นแนวทาง: `sovereign-os/core-api/src/services/energy.service.ts` (`ENERGY_METRICS`, `ENERGY_CAPACITY_KWH`, `hoursRemaining`), `power-guard.service.ts` (`evaluateBatteryRisk`), `relay-guard.service.ts` (anti-chatter)
