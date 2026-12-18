# คิวหลัก — Sovereign Origin OS (เกม)

> **Repo เกม:** <https://github.com/krisakornutama/sovereign-origin-game>
> **ฐานข้อมูล/schema อ้างอิง:** <https://github.com/krisakornutama/sovereign-origin> · `main` @ `1fe0ae2` (v1.3.10, 2026-12-14) · AGPL-3.0
> **สเปกเกม:** ข้อความออกแบบของเจ้าของโปรเจกต์ (Sovereign Origin OS — Diegetic OS Simulation / Survival Management)

---

## กฎเหล็ก (บังคับทุกเฟส — ห้ามข้าม)

1. **ทุกเฟสที่พัฒนาเสร็จ ต้อง `git commit` + `git push origin main` ขึ้น GitHub ทันที ก่อนปิดงาน** — เพื่อให้ agent ตัวอื่น (หรือคนอื่น) โคลนแล้วทำงานต่อได้ทันทีหากโควตาของ agent ปัจจุบันหมด
2. **อัปเดต `QUEUE.md` (ไฟล์นี้) + `STATUS.md` ทุกครั้งที่จบเฟสหรือจบงานก้อนใหญ่** แล้ว commit รวมกับงานรอบนั้นหรือ commit ตามหลังทันที — สถานะในคิวต้องตรงกับ `main` ล่าสุดเสมอ
3. **ห้ามทิ้งงานค้างในเครื่องโดยไม่ push** — ถ้าโควตาใกล้หมด ให้หยุดที่จุดที่โค้ดยังรัน/เทสต์ยังผ่าน เขียนสรุปในหัวข้อ "Handoff" ท้ายคิว แล้ว push ทันที
4. **ทุกเฟสต้องมี "ด่านผ่าน" (Definition of Done) ที่ตรวจซ้ำได้** — ระบุในคิวว่าตรวจอย่างไร ผ่านหรือไม่ผ่าน
5. **append-only** — ห้ามลบประวัติในหัวข้อ "บันทึกการส่งมอบ" ให้เพิ่มต่อท้ายเสมอ
6. **รูปแบบ commit:** `feat|fix|docs|test|chore(scope): สรุปสั้น ๆ` (เช่น `feat(p1): energy schematic + relay toggles`) — ระบุเลขเฟส (`p1`, `p2`, ...) ด้วยถ้าเกี่ยวกับเฟสไหน

---

## สถานะเฟส

| เฟส | ขอบเขต | สถานะ | DoD | หลักฐาน |
|---|---|---|---|---|
| **P1 — Playable Skeleton** | OS Shell ถาวร, Time loop `PAUSE/1X/2X/4X`, แท็บ `COMMAND` + `ENERGY` + `FARM` เต็ม, แท็บ `WAR-ROOM`/`AI`/`LIFE & OPS` เป็นโครงพร้อมปุ่มพื้นฐาน, Rule Engine 4 กฎตั้งต้น, `localStorage` autosave, i18n TH/EN | 🟡 กำลังทำ | ดูข้อ "เฟส 1" ด้านล่าง | — |
| **P2 — Crisis & Ops Loop** | `WAR-ROOM` (Canvas CCTV thermal + Alert Fanout + Countdown + Decision matrix), Crisis Event Deck 8 เหตุการณ์, Watchdog ทุก 1 ชม.เกม, Backup 03:00 + Restore Drill, Wellbeing/Skills เต็ม, เงื่อนไขชนะ/แพ้ครบ | ⬜ ยังไม่เริ่ม | เล่นถึง Day 30 และเกิดเงื่อนไขชนะ/แพ้ได้จริง | — |
| **P3 — AI Node & Soundscape** | แท็บ `AI` เต็ม (3B/8B/14B + คิวงานที่กินวัตต์/RAM จริง), Rule Editor เพิ่ม–ลบ + Simulation Preview กัน oscillation, `audio.js` ครบ 6 กลุ่มเสียง + ปุ่ม Mute | ✅ เสร็จ | คิวงาน AI จริง + VRAM/RAM/วัตต์ตามงาน, Rule Editor 4→8→12 ช่อง + PREVIEW 3 ชม.จับ oscillation, เสียง 6 กลุ่ม + ambience day/night/storm, เทสต์/check/sim/QA ผ่าน | `tests/ai.test.mjs`, `tests/ruleEditor.test.mjs`, `tests/audio.test.mjs`, `.qa/run-p3.mjs` |
| **UI — Minimal Industrial Console** | ธีม industrial ใน `styles/tokens.css`, Canvas Theme Bridge, ตัดม่วง/glow/pill, `tabular-nums`, กวาด copy TH/EN, QA 1440×900 + 1280×800 | ✅ เสร็จ (push แล้ว) | test/check ผ่าน, layout 6 แท็บ 3 ขนาด docOK, contrast 0 ต่ำ, ไม่มี hex ใน `src/ui/` | `npm test` 56/56, `npm run check` 121/121, `.qa/run-layout.mjs`, `.qa/contrast.mjs`, `.qa/run-p2/p3/p4.mjs` |
| **P4 — Balance & Polish** | Balance Day 1–90, ตรวจสกรีนช็อต 1440×900 + 1920×1080, คีย์ลัด `1–6`/`Space`, โหมด TH/EN ครบทุกข้อความ, Deploy GitHub Pages | ✅ เสร็จ (push แล้ว `ffa3580`) | sim 4 กลยุทธ์ × หลาย seed, คีย์ลัด + input/repeat guard ผ่าน QA, EN scan 6 แท็บไม่มีคีย์ดิบ/ไทยหลุด, README อัปเดต, Pages live 200 (workflow success) | `npm test` 56/56, `npm run check` 121/121, `npm run sim`, `.qa/run-p4.mjs` |

---

## งานด่วน — Next up สำหรับ agent คนถัดไป

> อ่าน `AGENTS.md` → `STATUS.md` → ไฟล์นี้ → `git log --oneline -15` แล้วเริ่มจากหัวข้อแรกที่ยัง `[ ]` ในเฟสที่สถานะไม่ใช่ ✅

1. ทำ **เฟส 1** ให้ครบทุกข้อและผ่านด่านผ่าน (ถ้า P1 เป็น ✅ แล้ว ให้ข้ามไปเริ่มเฟส 2 ข้อแรก)
2. ทุกครั้งที่จบงานก้อนใหญ่: รัน `npm test` + `npm run check` → commit → push → อัปเดต `QUEUE.md`/`STATUS.md` → push อีกครั้ง (หรือ commit รวม)
3. รายงาน URL ของ GitHub Pages: <https://krisakornutama.github.io/sovereign-origin-game/>

---

## เฟส 1 — Playable Skeleton

**ด่านผ่าน (DoD):** เปิดเกมแล้วปล่อยเวลาเดินจริง — แบตฯ ลด/ชาร์จตามแดดและสภาพอากาศจริง, สับรีเลย์ตู้แช่ OFF แล้วอุณหภูมิพุ่งข้าม 8°C จนอาหารสดเน่าได้จริง (Runway ลด), กฎ IF–THEN ทำงานเอง, รีเฟรชหน้าแล้ว state กลับมาที่เดิมจาก `localStorage`, หน้าจอ 1440×900 พอดีโดยไม่ต้องเลื่อนแนวตั้ง

- [ ] โครงไฟล์ตามสเปก (`index.html`, `styles/tokens.css|layout.css|crisis.css`, `src/main.js|state.js|simulation.js|rules.js|events.js|ops.js|audio.js`, `src/ui/*.js`)
- [ ] Seed snapshot จาก schema จริงของ `sovereign-origin` (`data/seed/sovereign-origin.seed.json` + provenance)
- [ ] OS Shell ถาวร: Top Status Bar (ชื่อ OS, DAY/HH:MM, อากาศ+อุณหภูมิ, RUNWAY, BATT%, HP, STRESS, ปุ่ม `[PAUSE][1X][2X][4X]`, ปุ่ม Mute, สลับ TH/EN), Left Sidebar Rail 6 แท็บ + จุดแจ้งเตือน, Bottom Container Strip (`API`, `DB`, `EMQX`, `MEM`, `SYS HEALTH`, `AUTO-RECOVERY`)
- [ ] Time Loop: tick = 1 นาทีในเกม, 1X = 1 วันเกม ≈ 6–8 นาทีจริง, `PAUSE/1X/2X/4X`, คีย์ลัด `Space`
- [ ] สภาพอากาศ 4 แบบ (`SUNNY=1.0`, `CLOUDY=0.55`, `HEAVY_RAIN=0.20`, `STORM=0.08`) + พยากรณ์ 3 วัน + อุณหภูมิรายวัน
- [ ] `ENERGY`: SVG Power Flow (Solar 2.2kW → MPPT → LiFePO4 48V → Inverter 3.5kW → 5 รีเลย์), สวิตช์รีเลย์จริง, กราฟ 24 ชม. Solar vs Load บน Canvas 2D, Rule Engine 4 กฎตั้งต้น (เปิด/ปิดได้), Manual Override (SOC < 10%)
- [ ] `COMMAND`: 4 KPI (Runway, Battery, Freezer, Containers), กราฟแนวโน้ม 24 ชม., Feed แจ้งเตือน, Quick Override, พยากรณ์อากาศ 3 วัน
- [ ] `FARM`: แปลงปลูก 5 แปลง (ความชื้น, NPK, ระยะโต, สุขภาพ), เล้าไก่ (ไข่/อาหาร/ความเครียด), ปุ๋ยหมัก, ตู้แช่/คลังอาหาร (`Freezer °C`, ของสด/แห้ง, spoilage > 8°C), เกจ Survival Runway
- [ ] `WAR-ROOM`, `AI`, `LIFE & OPS`: โครงหน้าตาตรงธีม + ค่าที่ผูกกับ state จริง + ปุ่มพื้นฐาน (เต็มในเฟส 2/3)
- [ ] `audio.js` stub ทำงานได้ (ปุ่ม Mute) — เสียงรีเลย์/แจ้งเตือน/Ambience พื้นฐาน
- [ ] `localStorage` autosave + โหลดกลับ + `NEW GAME`
- [ ] Unit tests (node --test) ของ simulation/rules + `npm run sim` headless 90 วันไม่มี NaN/ค่าเพี้ยน
- [ ] สกรีนช็อตตรวจ 1440×900 (ไม่ล้นแนวตั้ง) และ 1920×1080
- [ ] GitHub Pages deploy ผ่าน Actions

## เฟส 2 — Crisis & Ops Loop

> **สถานะ 2026-12-18:** P2.1–P2.6 ครบทั้ง 8 เหตุการณ์ (Storm Outage, Perimeter Breach, Thermal Spike, Sensor Drift, Service Crash, Supply Freeze, Blight Outbreak, Battery Thermal Alert)
>
> **แผนที่ลงมือ (ทำแล้ว):** P2.1 `stepEvents`/state.crisis/queue cap 2 → P2.2 Decision Matrix + countdown + timeout fallback → P2.3 เอฟเฟกต์ 4 เหตุการณ์ (relay restore, cool boost, charge throttle, container DOWN/restore) → P2.4 ผลของ stress>70 / sleepDebt>4h ต่อเวลาซ่อม (+40%) + confirm modal ที่หยุดเวลา → P2.5 ต่อ container DOWN เข้า LIFE & OPS / sys health / backup → P2.6 `tests/events.test.mjs` + sim 90 วัน + QA 1440×900

- [x] Crisis Event Deck 8 เหตุการณ์ — ครบ 8/8 (Storm Outage, Perimeter Breach, Thermal Spike, Sensor Drift, Service Crash, Supply Freeze, Blight Outbreak, Battery Thermal Alert) + เงื่อนไขสุ่มเกิดตามฤดูกาล/เวลา/สภาพอากาศ
- [x] `WAR-ROOM`: แบนเนอร์วิกฤต, Vision AI Camera Feed บน Canvas 2D (thermal/night vision + bounding box + radar + ฝน + เอฟเฟกต์ตามวิกฤต), Alert Fanout (`TELEGRAM`/`LINE`/`DISCORD`), Decision Matrix 2–3 ทางเลือก + Countdown ต่อเหตุการณ์
- [x] `ops.js`: Watchdog ทุก 1 ชม.เกม ตรวจ `API`, `DB`, `EMQX`, `VISION AI`; Auto-Backup เวลา `03:00` (ไฟดับ/DB ค้าง = FAILED); `RUN RESTORE DRILL` → บัฟ Verified Backup
- [x] `LIFE & OPS` เต็ม: Wellbeing (Stamina/HP, Focus, Stress, Sleep Debt) + `[REST 6H]` `[MEDITATION]` `[STUDY SKILL]`, Skills 4 สาย + XP/เลเวล, container tiles จริง, uptime, backup freshness
- [x] ตัวคูณ Stress/Sleep Debt: `Stress > 70` หรือ `Sleep Debt > 4h` → Focus ลด, เวลาซ่อมนานขึ้น +40%, คำสั่งสำคัญ (Manual Override) ต้องยืนยันซ้ำ
- [x] Fail states ครบ 3 เงื่อนไข + Victory ครบ 90 วัน (`Runway >= 30`, containers ครบ, `HP > 0`) + Endless Mode
- [x] Alert dedupe/cooldown แบบ `AlertEvent.event_key` + `sent`/`suppressed`

## เฟส 3 — AI Node & Soundscape

- [x] แท็บ `AI`: เลือก `3B / 8B / 14B`, คิวงาน (`Forecasting`, `Crop Diagnosis`, `Auto-Rule Suggest`, `Log Audit`), เกจ VRAM/RAM, วัตต์ไฟจริง (ผูกกับรีเลย์ `AI_NODE`), `adviceAccuracy` — `src/ai.js` คิว 1 active + 3 pending, งานกินไฟ base×wFactor และ RAM/VRAM เพิ่มจริง melalui `aiUsage`, หยุดเมื่อ AI_NODE ปิด/ไฟดับ, ผลลัพธ์ forecast/diagnosis/suggestions/audit เขียนลง state + XP + activity/alert, ปุ่ม RUN/CANCEL/ADD RULE
- [x] Rule Editor เพิ่ม/แก้/ลบเองได้ (AND/OR, เงื่อนไข/คำสั่งครบตามสเปก) + ขยายช่องกฎ 4→8→12 ตามสกิล `SOLAR & IOT` — ฟอร์มใน ENERGY (ชื่อ, 1–2 เงื่อนไข, AND/OR, 4 คำสั่ง), ลบได้เฉพาะ custom, `normalizeCustomSpec` ตรวจความถูกต้องครบ, capacity ตาม solar lv
- [x] Simulation Preview ตรวจจับ oscillation (อิงแนวคิด `relay-guard` ของ repo จริง) — `src/rulePreview.js` โคลน state รัน `stepMinute` 180 นาที, นับ rule fires + relay toggles, ธง oscillation เมื่อ toggle ≥4 หรือ fires ≥8; ปุ่ม PREVIEW แสดงผล และ CREATE ปฏิเสธกฎที่ oscillation
- [x] `audio.js` ครบ 6 กลุ่ม: Ambience, คลิกรีเลย์, Info/Warn/Critical, ไซเรนตู้แช่/นับถอยหลัง, ฝน/ฟ้าร้อง, Backup/Level Up — เพิ่ม `jobDone`, `countdown`, `freezerSiren`, `setAmbience(day/night/storm)` ตามเวลา/อากาศ, hooks ใน main (BACKUP_OK→backupArpeggio, CRISIS critical→siren, countdown ≤5 นาที, AI job→jobDone)
- [x] DoD 2026-12-18: `npm test` 56/56, `npm run check` 108/108, `npm run sim` 90 วัน steward victory (runway 57.0d, 0 blackout), QA 6 แท็บ 1440/1920/1280 ไม่ล้นจอ/no console error; `.qa/run-p3.mjs` ยืนยัน AI job audit (2/45 นาที) จบจริง + results แสดง, Rule Editor preview/create/delete ผ่าน, เอกสาร 1440×900 พอดี

## เฟส 4 — Balance & Polish

- [x] Headless balance 90 วัน หลายกลยุทธ์ (idle / steward / farmer / careless) — default seed: idle defeat Day 5.1 (BURNOUT), careless Day 2.5 (cold chain), farmer Day 75.6 (STARVATION, 13 blackouts, ~111k kcal spoiled), steward victory Day 90 (runway 57.0d, 0 blackout); หลาย seed (1, 7, 12345, 424242, 999) steward victory ทุกครั้ง farmer แพ้ทุกครั้ง — ตัวเลขสมดุลแล้ว ไม่ต้องปรับ mechanic
- [x] ตรวจ 1440×900 + 1920×1080 ทุกแท็บ + responsive 1280 — `.qa/run-layout.mjs` 6 แท็บ × 3 ขนาด `docOK=true`, `errors: []`; แก้ label ฟอร์ม Rule Editor เป็น 9px + contrast ขึ้น, view ภาพ `/qa/p4-1440-command-en.png`
- [x] TH/EN ครบทุกข้อความ — แก้ Thai leak ในโหมด EN (`farm plot location` เป็น Zone A, `warRoom STANDBY`, `delete rule aria-label`), boot screen ตามภาษาที่บันทึก (`Booting subsystems…`), `check.mjs` เพิ่ม placeholder parity + Thai leak scan; EN scan 6 แท็บ `rawKeys [] bad [] thai []`
- [x] คีย์ลัด `1–6` สลับแท็บ, `Space` หยุดเวลา, ปุ่ม mute — มีอยู่แล้ว + เพิ่ม guard `e.repeat`/modifier/shift, กันชน input/select/button; `.qa/run-p4.mjs`: TABS 1–6 ถูกต้อง, SPACE 1→0→1, hold Space toggle เดียว, พิมพ์ในช่อง name ไม่เปลี่ยนแท็บ/ความเร็ว
- [x] README สมบูรณ์ + ลิงก์กลับ `sovereign-origin` + Deploy GitHub Pages — rewrite README ครอบคลุม P1–P4, ตัวเลขจริง, โครงสร้าง, QA, hosting; `.github/workflows/pages.yml` ทำงานสำเร็จล่าสุดที่ `8495d50`, เว็บ live HTTP 200 (deploy รอบใหม่อัตโนมัติเมื่อ push)

---

## การตัดสินใจที่ล็อกแล้ว (Decision Log)

| # | เรื่อง | ข้อสรุป | เหตุผล |
|---|---|---|---|
| D1 | Watchdog | ตรวจ **ทุก 1 ชม.ในเกม** (ไม่ใช่ทุก 30 วิเกม) | สเปกเขียนขัดกันเอง; 1 ชม.เกมตรงกับ uptime/สถานะรายชั่วโมงในหน้า LIFE & OPS และไม่ถี่จนสแปม |
| D2 | เวอร์ชันอ้างอิง | `sovereign-origin` v1.3.10 (`main` @ `1fe0ae2`) | สเปกเขียน v1.2.0 CE แต่ latest คือ v1.3.10 |
| D3 | แนวทาง "ใช้ฐานข้อมูล" | **A: Seed Snapshot** — schema-faithful JSON ใน `data/seed/` เกมรันออฟไลน์บน Pages; โหมด live bridge (B) เป็นงานเสริมภายหลัง | ไม่ต้องมี backend, deploy ฟรี, โครงเดียวกับ Prisma จริง |
| D4 | แบตเตอรี่ | `ENERGY_CAPACITY_KWH=5.0` kWh (ค่า default จาก `energy.service.ts` จริง), Inverter ตัดที่ SOC < 10%, กลับมาจ่ายไฟที่ 12% | ตรงกับค่าจริงใน repo |
| D5 | รีเลย์ 5 ช่อง | `FREEZER 120W`, `WATER_PUMP 300W`, `AI_NODE 180–280W` (ตาม tier), `CAMERAS 45W`, `LIGHTS 80W`; ตู้แช่มี thermostat ในตัว (คอมเพรสเซอร์กิน 120W เมื่อทำงาน) | ตามสเปก + สมจริงขึ้น |
| D6 | รูปแบบตู้แช่ | เปิด → เข้าใกล้ 4.0°C; ปิด/ไฟดับ → `dT = k_loss*(T_amb − T)`; > 8°C เริ่มเน่า, > 12°C เน่าเร็ว | ตามสเปก |
| D7 | ไลเซนส์ | AGPL-3.0-only | repo หลักเป็น AGPL-3.0 และเราใช้ schema/ข้อมูล/แนวคิดจากมัน |
| D8 | ไม่อนุญาต dependency | runtime 0 dependency (Vanilla ES Modules), dev ใช้แค่ Node built-ins (`node --test`) | โหลดไว, Deploy Pages ง่าย, agent แก้ไฟล์ตรง ๆ ได้ |
| D9 | ภาษา | TH เป็นค่าเริ่มต้น, EN สลับได้จากปุ่มบน Top Bar; ข้อความทั้งหมดผ่าน `t()` ใน `src/i18n.js` | สเปกกำหนด |
| D10 | ข้อมูลอาหาร | อาหารสด (`kcalFresh`) เน่าเมื่อตู้แช่ > 8°C; อาหารแห้ง (`kcalDry`) ไม่เน่า; คนกิน 2,200 kcal/วัน; `Runway = (kcalDry + kcalFresh × (1 − spoilageRate)) / dailyBurn` | ตามสูตรในสเปก + แยกคลังแห้ง/สด |

---

## แผนที่ไฟล์ (สรุป — รายละเอียดใน `AGENTS.md`)

```
index.html            Shell ถาวร
styles/               tokens.css · layout.css · components.css · crisis.css
data/seed/            sovereign-origin.seed.json (schema + seed + knowledge จาก repo จริง)
src/                  main.js · state.js · simulation.js · rules.js · events.js · ops.js · audio.js · i18n.js · store.js
src/ui/               shell.js · command.js · energy.js · farm.js · warRoom.js · ai.js · lifeOps.js · charts.js · dom.js
tests/                simulation.test.mjs · rules.test.mjs · state.test.mjs
scripts/              serve.mjs · balance-sim.mjs · check.mjs
.github/workflows/    pages.yml (deploy GitHub Pages อัตโนมัติเมื่อ push main)
```

## คำสั่งที่ใช้บ่อย

```bash
npm run dev     # เสิร์ฟที่ http://localhost:5173 (static, zero-dep)
npm test        # unit tests (node --test)
npm run sim     # headless 90 วัน พิมพ์สรุปสมดุล
npm run check   # ตรวจโครงสร้างไฟล์ + tests + sim sanity
```

---

## Handoff — ขั้นตอนเมื่อโควตากำลังจะหมด

1. หยุดที่จุดที่โค้ดยังรันได้ (ถ้าจำเป็นให้ revert บางส่วนที่ยังไม่เสร็จ หรือซ่อนหลัง flag `PREVIEW`)
2. อัปเดต `STATUS.md` (สถานะล่าสุด, สิ่งที่ทำเสร็จ, สิ่งที่ค้าง, ขั้นตอนถัดไปแบบเป็นข้อ ๆ) และติ๊ก `[x]` ในไฟล์นี้เท่าที่ทำเสร็จจริง
3. เพิ่มบรรทัดใน "บันทึกการส่งมอบ" (วันที่, commit, สรุป, ผู้ทำ)
4. `git add -A && git commit -m "chore(pN): handoff — <สรุป>" && git push origin main`
5. ตรวจว่า `git status` สะอาดและ `origin/main` ตรงกับ `HEAD` (`git log --oneline -1 origin/main`)

---

## บันทึกการส่งมอบ (append-only)

| วันที่ | Commit | เฟส | สรุป | ผู้ทำ |
|---|---|---|---|---|
| 2026-12-18 | _(initial)_ | scaffold | สร้าง repo ใหม่ `sovereign-origin-game`, วางคิวหลัก/กฎ push ทุกเฟส, AGENTS.md, seed snapshot | DeepSeek V4.1 Flash (opencode) |
| 2026-12-18 | `aef3f97` | p1-fix | แก้ปัญหา 8 จุด: Activity/Study Log แยกจาก Alert Feed, STUDY lock/cooldown/XP level/skill LV10, กราฟ LOAD smooth + แกน Y, FLOAT/CURTAILED + rule-04, ตาราง CULTIVATION PLOTS + ปุ่ม WATER, AI OFF = 0 GB/RESERVED, Field Manual path, กล้อง DAYLIGHT/NIGHT VISION, ไข่วันนี้จำนวนเต็ม; npm test + check + QA 6 แท็บ 1440×900 ผ่าน (push ขึ้น origin/main แล้ว) | Freebuff |
| 2026-12-18 | _(รอ commit)_ | p3 | Phase 3: AI Node จริง (`src/ai.js` คิวงาน 4 แบบ + ไฟ/RAM/VRAM จริง + ผลลัพธ์/XP), Rule Editor เพิ่ม-ลบ + ช่องกฎ 4→8→12, Simulation Preview 180 นาทีกัน oscillation (`src/rulePreview.js`), เสียงครบ 6 กลุ่ม + ambience day/night/storm; `npm test` 56/56, `npm run check` 108/108, `npm run sim` steward 90 วัน victory, QA 6 แท็บ 3 ขนาด + `.qa/run-p3.mjs` ผ่าน ไม่มี console error | Freebuff |
| 2026-12-18 | `e5784c3` | p2 | Phase 2 P2.1–P2.6 (4 เหตุการณ์หลัก): crisis engine + queue cap 2 + timeout fallback, WAR-ROOM decision matrix ต่อเหตุการณ์ + countdown, CAM-01 เอฟเฟกต์ตามวิกฤต, Service Crash มี manual repair สำรอง ไม่ล็อก, stress>70/sleepDebt>4h → ซ่อม +40%, confirm modal หยุดเวลา, hydrateState รองรับ crisis/battery.tempC; หลักฐาน: `npm test` 36/36, `npm run check` 108/108, `npm run sim` 90 วัน steward victory (crises 69), QA 6 แท็บ 1440×900 ไม่มี console error | Freebuff |
| 2026-12-18 | UI commit ถัดจาก `7adf520` | ui | Minimal Industrial Console UI: tokens ใหม่ + Canvas Theme Bridge (charts/warRoom อ่าน CSS vars), ตัดม่วง/glow/radius/pill, tabular-nums, กวาด copy TH/EN, fix ตัวอักษรไทยซ้อน; test 56/56, check 121/121, layout 6 แท็บ 1440/1920/1280 docOK errors [], contrast 0 ต่ำ (1440×900 + 1280×800), p2/p3/p4 ผ่าน | Freebuff |
