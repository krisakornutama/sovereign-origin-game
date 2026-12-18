# DEVLOG — Sovereign Origin OS (game)

> บันทึกการพัฒนาแบบ append-only: เพิ่มรายการใหม่บนสุดเสมอ (ตาม `AGENTS.md`)

## 2026-12-18 — Minimal Industrial Console UI (theme tokens + Canvas Theme Bridge + copy sweep)

**คิวงาน:** เลือกเส้นทาง Minimal Industrial Console UI — รวมสีใน `styles/tokens.css`, Canvas Theme Bridge, ตัดม่วง/glow/radius/pill, tabular-nums, กวาด copy TH/EN, ตรวจ 1440×900 + 1280×800 (ห้ามแก้สูตรฟิสิกส์/state/logic วิกฤต)

**Commit:** UI commit ถัดจาก `7adf520` (push ขึ้น `origin/main` แล้ว)

**ทำอะไร:**
- `styles/tokens.css` เขียนใหม่: พาเลต neutral ดำ–เทา–ขาวนวล (`--obsidian #0b0d0f`, `--panel #111416`, `--line`), สีสถานะเฉพาะจุด (เขียว/Steel Cyan/เหลืองอำพัน/แดง), ตัวแปร `--chart-*`/`--cam-*` สำหรับ Canvas, ตัดม่วง/glow/เงา, `--radius: 2px`, ฟอนต์ system stack ออฟไลน์ล้วน, `font-variant-numeric: tabular-nums` ที่ body
- `styles/components.css`, `layout.css`, `crisis.css`: พื้นผิวแบน ไม่มี gradient ฟุ้ง/glow/box-shadow, radius 0–2px, `.chip` เลิก pill, toggle/bar/switch แบบฮาร์ดแวร์, rail active เป็นเส้น steel 2px, ไม่มี hex นอก `tokens.css`
- Canvas Theme Bridge: `src/ui/charts.js` อ่าน `--chart-*`/`--cam-*` ผ่าน `readTheme()`/`getCanvasTheme()` + helper `withA()` (ไม่มี hex/rgba literal ในไฟล์), `drawCctv(canvas, state, nowMs, theme)` รับ theme จาก `warRoom.js` (`getCanvasTheme()`), ลบ shadowBlur และ inline `rgba()` ใน `energy.js` (ใช้ `.sv-grid-line`)
- `src/ui/ai.js`, `lifeOps.js`, `dom.js`: เลิกใช้ `is-violet` → `is-steel`
- `src/i18n.js`: กวาดคำ dev/AI (`PREVIEW/state จำลอง/oscillation`, `PHASE 3`, `SYSTEM NOMINAL`, `TELEMETRY`, `REAL-TIME`, `VISION AI`, `REAL POWER DRAW` ฯลฯ) เป็นภาษาคนคุมระบบ TH/EN; ตรวจไม่พบอักษรภาษาอื่นหลุด; favicon ใน `index.html` เปลี่ยนเป็นสี neutral
- เพิ่ม/ปรับ line-height และขนาดตัวอักษรไทยที่เล็กเกิน (rule name, plot row, ตาราง, label) กันตัวอักษรซ้อนทับ; `--text-faint` เป็น `#808a93` ให้ contrast ≥ 4.5

**หลักฐาน:** `npm test` 56/56 (exit 0); `npm run check` 121/121; `.qa/run-layout.mjs` 6 แท็บ × 1440×900/1920×1080/1280×800 `docOK=true` ทุกช่อง `outViewport`/`clipped` ว่าง, `errors: []`; `.qa/contrast.mjs` (ข้อความในแท็บ 6 แท็บ × 2 ขนาด) `lowContrast=0`; `.qa/run-p4.mjs`, `.qa/run-p2.mjs`, `.qa/run-p3.mjs` ผ่าน `errors: []`; `grep -rnE '#[0-9a-fA-F]{3,8}' src/ui/*.js` → ไม่พบ; ตรวจภาพ `.qa/1440-*.png`, `.qa/1280-*.png` และซумภาพไทย `.qa/zoom-*.png`

**ปัญหาที่พบ:** ตัวอักษรไทยซ้อน/ถูกตัดในตารางแปลงและชื่อกฎเมื่อ line-height ต่ำและ font-size เล็ก — แก้ด้วย line-height 1.5+ และเพิ่มขนาดขั้นต่ำ 9.5–10px; กล้อง daytime ยังใช้ palette ตาม token ใหม่ (ไม่มี hardcode)

**ต่อไป:** ตรวจภาพ EN เพิ่มถ้าต้องการ และ push เมื่อผู้ใช้สั่ง

## 2026-12-18 — Steam launch checklist (docs only)

**คิวงาน:** ทำ checklist สำหรับลงขาย Steam (store assets, trailer, build/แพ็กเกจ, privacy/rating, AGPL-3.0) โดยไม่แก้โค้ดเกม

**Commit:** `ab8bda2` (checklist) + `7adf520` (โน้ต ownership)

**ทำอะไร:**
- เพิ่ม `docs/STEAM_LAUNCH_CHECKLIST.md`: สถานะปัจจุบัน (ยังไม่พร้อมขาย), onboarding/timeline ของ Steam Direct + Coming Soon + review, รายการ store asset ขนาดต่าง ๆ + ข้อความร้าน + Content Survey/AI disclosure, trailer, build Windows packaging (Electron/Tauri/Steamworks SDK) + SteamPipe, privacy policy/rating, AGPL-3.0 obligations (source offer, prominent notice, DRM, SDK compatibility), pre-launch QA และลำดับการทำงาน
- อ้างอิง Steamworks docs (Steam Direct, Coming Soon, Review Process, Content Survey) และ GNU AGPL-3.0 FAQ; ระบุว่าไม่ใช่คำแนะนำทางกฎหมาย
- เติมหมายเหตุรอบตรวจ: (1) เปลี่ยน `localStorage` → save file JSON ใน `userData` ผ่าน save adapter ก่อนปล่อยบิลด์ Electron/Tauri เพื่อกันเซฟหายและรองรับ Steam Cloud ภายหลัง, (2) ยืนยันสถานะเจ้าของโค้ด/dependency (sole copyright vs third-party AGPL) + ทางเลือก DRM-free ไม่ใส่ SteamStub สำหรับ v1.0, (3) checklist offline 100% ไม่พึ่ง CDN, ทดสอบความอ่านง่าย 1280×800 และตรวจสเปกภาพ/เวลาล่าสุดใน Steamworks Partner ก่อนผลิตจริง

**หลักฐาน:** ไฟล์ `docs/STEAM_LAUNCH_CHECKLIST.md` ถูกสร้าง/อัปเดตแล้ว; `git status` ก่อน commit มีแค่ `docs/` + `DEVLOG.md` — ไม่มีการแก้ `src/`, `styles/`, `index.html` หรือ tests; ไม่ได้รัน test/sim ใหม่เพราะไม่แตะโค้ดเกม
- โน้ตเพิ่มหลังรีวิว `ab8bda2`: เพิ่ม subtask ในหัวข้อ ownership ให้ตรวจที่มาของ `seed/knowledge` (เขียนเองทั้งหมดหรือมี third-party ปน) ก่อนระบุ sole copyright vs third-party AGPL ใน license audit

**ปัญหาที่พบ:** ไม่มี

**ต่อไป:** ตัดสินใจ AGPL/Steamworks SDK + เลือก Electron/Tauri, ทำ privacy policy + About/Source link ในเกม, สร้าง build Windows, store assets และ trailer ตามลำดับในเอกสาร

## 2026-12-18 — Phase 4: Balance หลายกลยุทธ์, คีย์ลัด, TH/EN ครบ, README + GitHub Pages

**คิวงาน:** Phase 4 — balance 90 วันหลายกลยุทธ์, คีย์ลัด 1–6/Space, ตรวจ TH/EN ครบทุกข้อความ, README + GitHub Pages

**Commit:** _(รอ commit/push — งานยังอยู่บน working tree)_; commit ล่าสุดบน `origin/main` คือ `8495d50`

**ทำอะไร:**
- `scripts/balance-sim.mjs`: เพิ่มกลยุทธ์ `farmer` (farm/crisis/wellbeing care แบบ steward แต่ไม่ shed โหลดและไม่ศึกษา) รวม 4 กลยุทธ์; อัปเดต help/usage
- `src/main.js`: เพิ่ม guard `e.repeat`, `Ctrl/Cmd/Alt` และ `Shift` (ตัวเลข) ในคีย์ลัด `1–6`/`Space`; ตั้งภาษา + ข้อความ boot จาก saved language ก่อนโหลด seed
- TH/EN: `src/ui/farm.js` ใช้ `farm.zone` (`Zone A` ใน EN), `src/ui/warRoom.js` ใช้ `t('war.clock.standby')`, `src/ui/energy.js` aria-label ปุ่มลบกฎใช้ `rule.editor.delete`, `index.html` boot text เปลี่ยนเป็น JS-driven `t('boot.loading')`, `styles/components.css` ขยาย label/hint Rule Editor เป็น 9px + contrast ขึ้น
- `scripts/check.mjs`: REQUIRED ไฟล์ P3/DEVLOG/tests, placeholder parity TH/EN, Thai leak scan, sim checks 4 กลยุทธ์
- `README.md`: เขียนใหม่ทั้งไฟล์ให้ตรงกับ P1–P4, ตัวเลข balance, controls, layout, QA, hosting, provenance
- QA script ใหม่ `.qa/run-p4.mjs` (gitignored)

**หลักฐาน (คำสั่งที่รัน + ผลจริง):**
- `npm test` → `tests 56, pass 56, fail 0` (exit 0)
- `npm run check` → `check: 121/121 passed`, `ALL CHECKS PASSED` (exit 0)
- `npm run sim` → idle 5.1d BURNOUT, steward 89.8/90 victory (runway 57.0d, 0 blackout), farmer 75.6d STARVATION (13 blackouts, 22.7°C, 110989 kcal spoiled), careless 2.5d BURNOUT; `PASS — finite state, no exceptions`
- หลาย seed (`--seed 1,7,12345,424242,999`): steward victory 89.75d ทุก seed (runway 55.4–57.2d), farmer defeat 55.2–83.3d ทุก seed, idle 5.7–6.5d, careless 2.6–2.7d
- `.qa/run-p4.mjs`: `TABS ["1=command","2=energy","3=farm","4=warroom","5=ai","6=life"]`; `SPACE {s0:"1",s1:"0",s2:"1",toggled:true}`; `SPACE_REPEAT {afterHold:"0",singleToggle:true}`; `INPUT_GUARD {tab:"energy",speed:"0",focused:"name",guarded:true}`; EN scan 6 แท็บ `rawKeys [] bad [] thai []`; `BOOT_EN {lang:"en",dataLang:"en",bootSub:"Booting subsystems…"}`; `errors: []`
- `.qa/run-p3.mjs` ผ่าน (AI/Rule Editor), `.qa/run-layout.mjs` 6 แท็บ × 1440/1920/1280 ไม่ล้นจอ `errors: []`
- GitHub Pages: Actions run ล่าสุด `head_sha 8495d50` conclusion `success`; `curl -sI https://krisakornutama.github.io/sovereign-origin-game/` → `HTTP/1.1 200 OK`
- ดูภาพ `.qa/p4-1440-command-en.png` แล้ว: COMMAND tab โหมด EN แสดงข้อความอังกฤษครบ ไม่มีคีย์ดิบ

**ปัญหาที่พบ:**
- EN scan รอบแรกพบ `โซน A` หลุดใน FARM (มาจาก seed `location`) → แปลงเป็น `Zone A` ด้วยคีย์ `farm.zone` แล้ว scan สะอาด
- `check.mjs` รอบแรก fail Thai leak ที่ `index.html` boot text → ย้ายข้อความ boot ไปตั้งจาก `t('boot.loading')` ใน main.js หลังอ่าน saved language
- ยังไม่ได้ทดสอบเสียงด้วยหูฟังเหมือนเดิม

**ต่อไป:**
- commit + push Phase 4 (รวม README, DEVLOG, QUEUE, STATUS) แล้วตรวจ GitHub Actions + หน้าเว็บรอบใหม่
- ถ้าต้องการ polish เพิ่ม: ตรวจ responsive ที่แคบกว่า 1280 หรือรอ feedback จากเจ้าของ

## 2026-12-18 — Phase 3: AI Node จริง, Rule Editor, Simulation Preview และเสียง 6 กลุ่ม

**คิวงาน:** Phase 3 — AI Node จริง (คิวงาน Forecasting/Diagnosis/Rule Suggest/Log Audit, VRAM/RAM/วัตต์จริง), Rule Editor เพิ่ม–ลบกฎ, Simulation Preview กัน oscillation และเสียงครบ 6 กลุ่ม พร้อมเทสต์และ QA

**Commit:** `5b83ef7` (`feat(p3): add AI job queue, rule editor with oscillation preview, and full sound groups`) — push ขึ้น `origin/main` แล้ว; บันทึก devlog นี้ตามหลังใน commit แยก

**ทำอะไร:**
- เพิ่ม `src/ai.js` (logic ล้วน ไม่ผูก DOM): 4 งาน `forecast` 60m/xp8, `diagnose` 120m/xp10, `ruleSuggest` 150m/xp12, `audit` 45m/xp6; `MAX_AI_QUEUE=3` (1 active + 3 pending); `defaultAiState`, `aiUsage`/`aiNodePowerW` (ไฟ base tier + ส่วนเพิ่มตามงาน, RAM 12 GB, VRAM 8 GB), `queueAiJob` (ต้อง AI_NODE on และไม่ blackout), `cancelAiJob`, `stepAi` (หยุดเมื่อรีเลย์ปิด/ไฟดับ), `completeJob` เขียน `state.ai.results` + `stats.aiJobs` + XP + activity/alert, `suggestionToRule`
- ผูกกับเกม: `src/state.js` ใช้ `defaultAiState(tier)`, `stats.aiJobs`, `settings.ruleEditorOpen`, `hydrateState` ซ่อม `ai.queue/active/results`; `src/simulation.js` `stepEnergy` ใช้ `aiNodePowerW` และ `stepMinute` เรียก `stepAi`; `src/ops.js` `memMiB` ใช้ RAM จาก `aiUsage`
- Rule Editor: `src/rules.js` เพิ่ม `ruleCapacity` (solar lv<3 = 4, ≥3 = 8, ≥6 = 12), `normalizeCustomSpec`, `addRule`, `removeRule` (ลบได้เฉพาะ custom, seed rule แค่ปิด); `src/ui/energy.js` เพิ่มช่องกฎ n/max, ฟอร์มสร้างกฎ, ปุ่ม PREVIEW 3H, ปุ่ม CREATE, ปุ่มลบ custom; `src/rulePreview.js` โคลน state รัน `stepMinute` 180 นาที นับ fires/toggles และธง oscillation เมื่อ relay toggle ≥4 หรือ fires ≥8
- AI tab: `src/ui/ai.js` ใช้ `aiUsage` แสดงเกจ VRAM/RAM/ACC จริง, ปุ่ม RUN/CANCEL, progress bar, ผลลัพธ์ล่าสุด (forecast/diagnosis/audit) และปุ่ม ADD RULE จาก suggestion
- เสียง: `src/audio.js` เพิ่ม `jobDone`, `countdown`, `freezerSiren`, `setAmbience('day'|'night'|'storm')`; `src/main.js` เพิ่ม audio hooks (BACKUP_OK→backupArpeggio, CRISIS critical→siren, FREEZER_CRIT→freezerSiren, AI_JOB→jobDone, countdown ≤5 นาที, ambience ตามเวลา/อากาศ) และ actions ใหม่ทั้งหมด
- `src/i18n.js` เพิ่มคีย์ TH/EN ครบ; `scripts/check.mjs` เพิ่ม dynamic families; `styles/components.css` เพิ่ม CSS ของ Rule Editor/คิว AI; อัปเดต `QUEUE.md`, `STATUS.md`
- เทสต์ใหม่: `tests/ai.test.mjs` (9 tests), `tests/ruleEditor.test.mjs` (5 tests), `tests/audio.test.mjs` (1 test)

**หลักฐาน (คำสั่งที่รัน + ผลจริง):**
- `npm test` → `tests 56, pass 56, fail 0` (exit 0)
- `npm run check` → `check: 108/108 passed`, `ALL CHECKS PASSED` (exit 0)
- `npm run sim` → steward `89.8/90` victory, runway `57.0d`, blackout `0`, crises `119`; `PASS — finite state, no exceptions` (exit 0)
- `.qa/run-p3.mjs` → AI audit (2/45 นาที) รันจบ: `AI_RUNNING {active:true, vram:"5.2 / 8.0 GB", ram:"6.8 / 12 GB", draw:"311W"}`; `AI_DONE` แสดงผล `LATEST RESULTS ตรวจ 0 alert · ระงับ 0 · warn 0 · crit 0`; Rule Editor: `Sim 180 นาที: ทำงาน 0 ครั้ง · toggles 0 — เสถียร`, สร้างกฎแล้ว `rows 4→5` มีปุ่มลบ, ลบแล้วกลับเป็น `4`; `DOC 1440x900 scrollY 0`; `errors: []`
- `.qa/run-layout.mjs` → 6 แท็บ × 1440×900 / 1920×1080 / 1280×800: `docOK=true` ทุกช่อง, `errors: []`
- `.qa/run-p2.mjs` → crash/storm/blight/log/confirm pause ผ่าน, `doc [1440,900] out []`, `errors: []`
- ตรวจภาพ `.qa/p3-1440-rule-editor.png`, `.qa/p3-1440-ai-results.png`: ปุ่ม PREVIEW/CREATE และผล preview แสดงครบในกรอบการ์ด (ไม่ถูกตัด)
- ตรวจ git: `git ls-tree -r --name-only HEAD` ไม่มี `.qa/`, `screenshots/`, `node_modules/`, `dist/`; `git ls-remote origin refs/heads/main` = `5b83ef7c84123df932be77bbe7452db049b8b075`

**ปัญหาที่พบ:**
- ครั้งแรกเทสต์ AI ล้ม 4 ข้อ เพราะ `aiUsage` ไม่ได้คืน `baseRam`/`baseVram`, ค่า RAM ทศนิยมไม่ถูกปัด (`6.800000000000001`), event activity อยู่ใน `e.activity.kind` ไม่ใช่ `e.kind`, และ `audit.total` นับ alert ก่อน alert ของตัวเองจะถูก push — แก้โค้ด/เทสต์แล้วผ่าน 56/56
- เทสต์ oscillation ของ preview: กฎ SET_RELAY 1 นาทีทำให้ relay toggle สุทธิ 1 ครั้ง (ปิดแล้วเปิดใหม่ใน tick เดียวกัน) แต่ถูกจับด้วยเงื่อนไข fires ≥8 — ปรับ assertion ให้ตรงพฤติกรรมจริง
- ภาพ Rule Editor รอบแรกปุ่ม PREVIEW/CREATE ถูกตัด خارجการ์ด — แก้ CSS ให้ `.rules-list` เลื่อนภายในและ editor ตรึงอยู่ด้านล่าง
- ยังไม่ได้ตรวจเสียงจริงด้วยหูฟัง: ตรวจได้แค่ว่า `AudioEngine` ไม่ throw ใน Node และหน้าเว็บไม่มี console error

**ต่อไป:**
- Phase 4 — Balance & Polish: balance 90 วันหลายกลยุทธ์, ตรวจ 1440×900/1920×1080/1280 ทุกแท็บ, TH/EN ครบ, คีย์ลัด, README + GitHub Pages
- เพิ่ม `DEVLOG.md`/`WORK-QUEUE.md` ให้ตรงกับ `AGENTS.md` สำหรับงานรอบถัดไป (repo นี้เดิมใช้ `QUEUE.md`/`STATUS.md`)
