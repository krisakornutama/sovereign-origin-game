# DEVLOG — Sovereign Origin OS (game)

> บันทึกการพัฒนาแบบ append-only: เพิ่มรายการใหม่บนสุดเสมอ (ตาม `AGENTS.md`)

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
