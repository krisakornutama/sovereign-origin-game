# STATUS — Sovereign Origin OS (game)

> อัปเดตล่าสุด: 2026-12-18 (Minimal Industrial Console UI + push ขึ้น GitHub แล้ว)
> สถานะปัจจุบัน: **P1 = ✅ · P2 = ✅ (8/8) · P3 = ✅ · P4 = ✅ · Minimal Industrial Console UI = ✅** — งานทั้งหมดถูก push ขึ้น `origin/main` แล้ว (Phase 4 `ffa3580`, checklist `ab8bda2`, ownership note `7adf520`, UI commit ล่าสุด)

## TL;DR สำหรับ agent คนถัดไป

1. อ่าน `QUEUE.md` (กฎเหล็ก: ทุกเฟสต้อง commit + push + อัปเดตคิว)
2. งานที่ต้องทำต่อ: ดูหัวข้อ "Next up" ด้านล่าง
3. รัน: `npm run dev` → http://localhost:5173 · `npm test` · `npm run sim` · `npm run check`

## สิ่งที่ทำเสร็จแล้ว

- [x] สร้าง GitHub repo ใหม่ `krisakornutama/sovereign-origin-game` (public, AGPL-3.0)
- [x] `QUEUE.md` คิวหลัก + กฎ push ทุกเฟส, Decision Log D1–D10, เฟส 1–4 แบบติ๊กได้
- [x] `AGENTS.md` คู่มือ agent รับช่วง, `data/seed/sovereign-origin.seed.json` + provenance
- [x] GitHub Actions `pages.yml` (test → check → deploy Pages)

## กำลังทำ / ค้าง

- [ ] `src/` ทั้งหมดของเฟส 1 (state, simulation, rules, weather, audio, i18n, store, ui/*)
- [ ] `index.html` + `styles/*`
- [ ] `tests/*` + `scripts/serve.mjs`, `scripts/balance-sim.mjs`, `scripts/check.mjs`
- [ ] README + LICENSE (คัดลอกจาก repo หลักแล้ว)

## Next up (เรียงลำดับ)

1. เขียน `src/state.js`, `src/weather.js`, `src/seed.js`, `src/simulation.js`, `src/rules.js`, `src/ops.js`, `src/events.js`
2. เขียน `tests/` + `scripts/balance-sim.mjs` แล้วรันเทสต์/ซิมให้ผ่าน
3. เขียน `index.html`, `styles/`, `src/i18n.js`, `src/audio.js`, `src/store.js`, `src/ui/*`, `src/main.js`
4. เปิดเบราว์เซอร์ตรวจ 1440×900 + 1920×1080 ทุกแท็บ (screenshot), แก้ overflow/visual
5. อัปเดต QUEUE/STATUS, push, ตรวจ GitHub Actions + Pages URL ใช้งานได้

## ตัวเลข/การตัดสินใจล่าสุด

- ดู Decision Log D1–D10 ใน `QUEUE.md`

## อัปเดต 2026-12-18 — แก้ปัญหา 8 จุด (QA ผ่าน)

- แยก Activity / Study Log (`state.activityLog`) ออกจาก Alert Feed/Fanout/WAR-ROOM banner; กรอง `STUDIED:` legacy ใน `alertFeedAlerts()`
- STUDY ล็อกเมื่อ STAMINA < 20 / FOCUS < 25 / cooldown 90 นาทีเกม / สกิลเต็ม; operator level = `floor(xp/200)+1`; 4 สกิลยืดถึง LV 10 (แต้มต่อขั้น 100 + 25×(lv−1))
- ENERGY: แกน Y กราฟ 1 ตำแหน่ง (`0.0–2.5kW`), แบตเต็มแสดง `0W (FLOAT / CURTAILED)`, ส่วนเกินเข้า Water Heater เฉพาะ rule-04, ลด padding การ์ด AUTOMATION RULES
- กราฟ LOAD ใช้ moving average 7 จุด (COMMAND + ENERGY); FARM จัดคอลัมน์ growth/health/action ตรงหัวข้อ + ปุ่ม WATER จริง + `ไข่วันนี้` เป็นจำนวนเต็ม
- AI: ตอน AI_NODE OFF หลอดหรี่ + `RESERVED` + 0.0 GB; WAR-ROOM กล้อง DAYLIGHT/NIGHT VISION ตามเวลาเกม; Field Manual path normalize `knowledge/`
- ตรวจแล้ว: `npm test` 27/27, `npm run check` 108/108, `.qa/run-layout.mjs` 6 แท็บ × 1440/1920/1280 ไม่มี console error และไม่ล้นจอ; commit เป็น checkpoint แล้ว (push ขึ้น origin/main แล้วเป็น `aef3f97`)

## อัปเดต 2026-12-18 — Phase 2 P2.1–P2.6 (4 เหตุการณ์หลัก)

**แผนที่อนุมัติและลงมือ:** P2.1 crisis engine → P2.2 Decision Matrix + countdown → P2.3 เอฟเฟกต์ 4 เหตุการณ์ (Storm Outage, Thermal Spike, Service Crash, Battery Thermal Alert) → P2.4 ตัวคูณ stress/sleep + confirm modal → P2.5 ops/LIFE & OPS → P2.6 tests + sim + QA

- `src/events.js`: `stepEvents()` ตรวจวิกฤตรายชั่วโมงเกม (deterministic จาก `meta.worldSeed`), `startCrisis()` / `resolveCrisis()`, `state.crisis = { active, queue (cap 2), cooldowns (24h ต่อเหตุการณ์), log (cap 20), effects }`; timeout ใช้ `defaultChoice` อัตโนมัติ
- Service Crash: ทำให้ `API` หรือ `DB` เป็น `DOWN` จริง; `rollback` ใช้ได้เฉพาะเมื่อมี Verified Backup; มี `manual` ซ่อมมือ (~90m) เป็นทางสำรองเสมอ ไม่ติดล็อก
- เอฟเฟกต์: shed ตัดรีเลย์ชั่วคราวแล้วคืนอัตโนมัติ, cooling boost, charge throttle (mppt ×0.4), ambient +5°C ระหว่าง thermal spike, battery eqTemp +2°C ระหว่าง battery thermal
- Stress > 70 หรือ Sleep Debt > 4h: `computeFocus` ลดอยู่แล้ว + เวลาซ่อมนานขึ้น ×1.4 + แสดง `life.impaired` ใน LIFE & OPS; Manual Override ON ต้องยืนยันผ่าน `modalKind='confirm'` และ modal ที่เปิดอยู่หยุดเวลาเกม (`loop` ไม่เดิน tick)
- WAR-ROOM: Decision Matrix แสดงชื่อ/คำอธิบายเหตุการณ์ + ตัวเลือก + นับถอยหลัง; กล้อง CAM-01 มี overlay ตามวิกฤต (storm แดง+ฝน, thermal heat haze, crash glitch, battery thermal แดง)
- `hydrateState` เติม/ซ่อม `crisis.*` และ `energy.battery.tempC` สำหรับ save เก่า
- ตรวจแล้ว: `npm test` 36/36, `npm run check` 108/108, `npm run sim` 90 วัน steward victory (runway ~43.8d, 0 blackouts, crises 69), QA 6 แท็บ 1440/900/1280 ไม่มี console error; `.qa/run-p2.mjs` ยืนยัน active crisis ล้นจอ 0, เลือก manual แล้วจบวิกฤต, confirm modal หยุดเวลา (06:01→06:01) แล้วเดินต่อหลังยืนยัน
- ยังไม่ทำรอบนี้: 4 เหตุการณ์ที่เหลือ (Perimeter Breach, Sensor Drift, Supply Freeze, Blight Outbreak)

## อัปเดต 2026-12-18 — Phase 4 เสร็จ (balance หลายกลยุทธ์, คีย์ลัด, TH/EN ครบ, README + Pages)

- `scripts/balance-sim.mjs`: เพิ่มกลยุทธ์ `farmer` (ดูแลฟาร์ม/วิกฤต/พักผ่อนเหมือน steward แต่ไม่จัดการโหลดและไม่ศึกษา) → 4 กลยุทธ์; default seed 90 วัน: idle defeat 5.1d BURNOUT, careless defeat 2.5d BURNOUT, farmer defeat 75.6d STARVATION (13 blackouts, freezer 22.7°C, 110,989 kcal spoiled), steward victory 89.8/90 (runway 57.0d, 0 blackout); seeds 1/7/12345/424242/999: steward victory ทุกครั้ง, farmer defeat ทุกครั้ง (55.2–83.3d)
- `src/main.js`: คีย์ลัด `1–6` / `Space` เดิมมีอยู่แล้ว เพิ่ม guard `e.repeat`, `Ctrl/Cmd/Alt`, `Shift` กับตัวเลข, `preventDefault`; boot ตั้งภาษาและข้อความ boot ตาม save ก่อนโหลด seed
- TH/EN: แก้ `src/ui/farm.js` แสดง `Zone A` ใน EN (ใช้ `farm.zone`), `src/ui/warRoom.js` ใช้ `t('war.clock.standby')` แทน `'STANDBY'` ดิบ, `src/ui/energy.js` aria-label ปุ่มลบกฎใช้ i18n (`rule.editor.delete`); `index.html` boot text ไม่ hardcode ไทยแล้ว (JS ตั้งจาก `t('boot.loading')`)
- `styles/components.css`: ปรับ label/ hint ฟอร์ม Rule Editor เป็น 9px + สี `--text-dim` ให้อ่านง่ายขึ้น (คงไม่ล้น 1440×900)
- `scripts/check.mjs`: เพิ่ม REQUIRED ไฟล์ P3/DEVLOG/tests, ตรวจ placeholder TH/EN ตรงกันทุกคีย์, ตรวจไม่มี Thai hardcode นอก i18n/seeded data, อัปเดต sim checks เป็น 4 กลยุทธ์ (`check: 121/121`)
- `README.md`: เขียนใหม่ครอบคลุมฟีเจอร์ P1–P4, ตัวเลข balance จริง, controls, project layout, QA, hosting/Pages, licence
- GitHub Pages: workflow ล่าสุด success ที่ `8495d50`, `HEAD` ตรง `origin/main`, เว็บ live HTTP 200 — push รอบถัดไปจะ deploy อัตโนมัติ
- ตรวจแล้ว: `npm test` 56/56, `npm run check` 121/121, `npm run sim` PASS (4 กลยุทธ์), `.qa/run-p4.mjs`: TABS 1–6 ถูก, SPACE 1→0→1, Space hold toggle เดียว, typing guard ผ่าน, EN scan 6 แท็บ `rawKeys [] bad [] thai []`, BOOT_EN `lang=en bootSub="Booting subsystems…"`, errors 0; `.qa/run-p3.mjs` และ `.qa/run-layout.mjs` ยังผ่าน ไม่มี console error

## อัปเดต 2026-12-18 — Phase 3 เสร็จ (AI Node จริง + Rule Editor + Preview + เสียง 6 กลุ่ม)

- `src/ai.js` (ใหม่): `AI_JOBS` 4 งาน (forecast 60m/xp8, diagnose 120m/xp10, ruleSuggest 150m/xp12, audit 45m/xp6), `MAX_AI_QUEUE=3`, `defaultAiState`, `aiUsage`/`aiNodePowerW` (base tier + active job surcharge W), `queueAiJob` (ต้อง AI_NODE on + ไม่ blackout), `cancelAiJob`, `stepAi` (หยุดเมื่อรีเลย์ปิด/ไฟดับ), `completeJob` เขียน `state.ai.results` + `stats.aiJobs` + XP + activity/alert
- `src/simulation.js`: `stepEnergy` ใช้ `aiNodePowerW(state, seed)` แทน `tier.gamePowerW`; `stepMinute` เรียก `stepAi` หลัง `evaluateRules`; `src/ops.js` `memMiB` ใช้ RAM จาก `aiUsage`
- `src/rules.js`: `ruleCapacity` (solar lv<3=4, ≥3=8, ≥6=12), `normalizeCustomSpec`, `addRule`, `removeRule` (เฉพาะ custom; seed rule toggle off เท่านั้น), id `rule-custom-N`; `src/rulePreview.js`: `previewRule` โคลน state + รัน `stepMinute` 180 นาที, นับ fires/toggles, oscillation เมื่อ relay toggle ≥4 หรือ fires ≥8
- UI: `src/ui/energy.js` เพิ่มช่องกฎ `n/max` + ฟอร์ม Rule Editor (ชื่อ, เงื่อนไข 1–2, AND/OR, คำสั่ง 4 แบบ, PREVIEW 3H, CREATE, ลบ custom) — rules list เลื่อนได้เมื่อ editor เปิด; `src/ui/ai.js` เกจ VRAM/RAM/ACC จาก `aiUsage`, คิว RUN/CANCEL + progress, ผลลัพธ์ล่าสุด (forecast/diagnosis/audit) + ปุ่ม ADD RULE ให้ suggestion
- `src/main.js`: actions `toggleRuleEditor/createRule/previewRuleForm/deleteRule/aiRunJob/aiCancelJob/aiAddSuggestion`; audio hooks (BACKUP_OK→backupArpeggio, CRISIS critical→siren, `FREEZER_CRIT`→freezerSiren, `AI_JOB`→jobDone, countdown ≤5 นาที, ambience day/night/storm) + `ctx.getState`
- `src/audio.js`: เพิ่ม `jobDone`, `countdown`, `freezerSiren`, `setAmbience('day'|'night'|'storm')` ปรับ gain/frequency ของ ambience bed
- `src/state.js`: `ai` ใช้ `defaultAiState(tier)`, `stats.aiJobs`, `settings.ruleEditorOpen`, `hydrateState` ซ่อม `ai.queue/active/results` + settings
- ตรวจแล้ว: `npm test` 56/56 (เพิ่ม `tests/ai.test.mjs`, `tests/ruleEditor.test.mjs`, `tests/audio.test.mjs`), `npm run check` 108/108, `npm run sim` 90 วัน steward 89.8/90 victory (runway 57.0d, 0 blackout); QA `.qa/run-layout.mjs` 6 แท็บ × 1440/1920/1280 ไม่ล้นจอ, `.qa/run-p2.mjs` ผ่าน, `.qa/run-p3.mjs` ยืนยัน AI audit รันจบ + results, Rule Editor preview/create/delete, เอกสาร 1440×900 พอดี, console error 0

## อัปเดต 2026-12-18 — Phase 2 ครบ 8 เหตุการณ์ (ปิดเฟส 2)

- **Perimeter Breach** (กลางคืน 00:00–05:00 ฤดู dry_heat/heat_wave/late_monsoon): เปิดไฟ LIGHTS หรือ CAMERAS บังคับ 240 นาที แล้วคืนสถานะเดิม; ignore = ไม่ทำอะไร
- **Sensor Drift** (ฤดู monsoon/early_dry): ค่า `SOIL_MOISTURE` ที่ rule engine อ่านสูงกว่าจริง +8% จนถึง 180 นาที หรือจนกว่าจะ recalibrate (ได้ XP +8); ignore ปล่อยให้หมดเอง
- **Supply Freeze** (storm_season/late_monsoon): ration ลด `dailyBurnKcal` 15% เป็นเวลา 7 วันแล้วคืนค่าเดิม; trade แลกอาหารแห้ง 2,000 kcal เป็นอาหารไก่ 8 กก.; forage เพิ่มอาหารแห้ง 3,600 kcal แต่ stamina −18, stress +8
- **Blight Outbreak** (monsoon/late_monsoon และมีแปลงกำลังโต): เลือกแปลงเป้าหมายแบบ deterministic, ระหว่างวิกฤตแปลงเสีย health −0.04/นาที; isolate health −6, compost ใช้ปุ๋ยหมักพร้อมใช้ (+10 NPK, +8 health, ปุ่มปิดถ้าไม่มี), burn ทำให้แปลงเป็น fallow + นับ cropsLost
- CAM-01 overlay เพิ่ม 4 แบบตามวิกฤต; i18n TH/EN ครบ; `hydrateState` รองรับ `effects.sensorDriftUntil` และ `effects.diet`
- ตรวจแล้ว: `npm test` 41/41, `npm run check` 108/108, `npm run sim` 90 วัน steward victory (runway 57.0d, 0 blackout, crises 119, ไม่มี NaN); QA 6 แท็บ 1440×900 ไม่ล้นจอ ไม่มี console error; `.qa/run-p2.mjs` ยืนยัน blight แสดงชื่อแปลง + ปุ่ม compost ปิดพร้อมเหตุผล

## อัปเดต 2026-12-18 — Minimal Industrial Console UI (เสร็จ + push แล้ว)

- ธีมใหม่ใน `styles/tokens.css`: neutral ดำ–เทา–ขาวนวล ~90%, สีสถานะเฉพาะจุด (เขียว/Steel Cyan/อำพัน/แดง), ตัดม่วง/glow/gradient ฟุ้ง/radius ใหญ่/pill, `--radius: 2px`, `tabular-nums` ทั้งระบบ, ฟอนต์ system ออฟไลน์ 100%
- Canvas Theme Bridge: `src/ui/charts.js` อ่าน `--chart-*`/`--cam-*` ผ่าน `readTheme()`/`getCanvasTheme()` + `withA()` ไม่มี hex/rgba literal ใน `src/ui/*.js`; `warRoom.js` ส่ง theme ให้ `drawCctv()`; `energy.js` ใช้คลาส `.sv-grid-line`
- `components.css`, `layout.css`, `crisis.css` เขียนใหม่แบบแบน คม; ไม่มี hex นอก `tokens.css`; `ai.js`/`lifeOps.js`/`dom.js` เลิกใช้ `is-violet`
- `src/i18n.js`: กวาดคำ dev/AI เป็นภาษาคนคุมระบบ TH/EN (ไม่พบอักษรภาษาอื่นหลุด), favicon เปลี่ยนเป็นสี neutral
- ปรับ line-height/ขนาดตัวอักษรไทยกันซ้อนทับ; contrast ผ่านทุกข้อความใน 6 แท็บ
- หลักฐาน: `npm test` 56/56, `npm run check` 121/121, layout 6 แท็บ × 1440/1920/1280 `docOK=true` `errors: []`, contrast `lowContrast=0` ทั้ง 1440×900 และ 1280×800, `.qa/run-p2/p3/p4.mjs` ผ่าน, ตรวจภาพ `.qa/1440-*.png`, `.qa/1280-*.png`, `.qa/zoom-*.png`
- ไฟล์ที่แก้: `styles/tokens.css`, `styles/components.css`, `styles/layout.css`, `styles/crisis.css`, `src/ui/charts.js`, `src/ui/warRoom.js`, `src/ui/energy.js`, `src/ui/ai.js`, `src/ui/lifeOps.js`, `src/ui/dom.js`, `src/i18n.js`, `index.html`, `DEVLOG.md`, `STATUS.md`, `QUEUE.md`
