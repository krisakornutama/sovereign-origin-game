# S17 — Deep Polish (ข้อเสนอแผน / ยังไม่เริ่มโค้ด)

> ที่มา: feedback เจ้าของ 2026-12-22 หลังปิด S16 — (1) กลไกหลายอย่างไม่มีคำอธิบาย "ทำไม" (เช่น ทำไม backup ต้องรันทุกวัน), (2) รดน้ำต้นไม้ยังกดแล้วขึ้นผลทันที ไม่มีเสียง/ภาพประกอบ, (3) หน้า AI มีการ์ดซ้อนทับกันช่วง "พยากรณ์วันนี้ → ตรวจบันทึกแจ้งเตือน" และอยากย้าย AI NODE CONTROL ไปฝั่งซ้ายคู่กับ LOCAL AI MODEL TIERS, (4) อยากได้ preset กฎอัตโนมัติให้เลือกเยอะ ๆ โดยยังสร้างกฎเองได้, (5) ผลงาน AI ควรเด้งเป็นการ์ดกลางจอ มีภาพจริง + คำอธิบายจากโมเดล + เสียงประกอบ, (6) อยากได้ชนิดงาน AI เพิ่ม
> สถานะ: **ข้อเสนอเพื่อขออนุมัติ** — เอกสารนี้ยังไม่แตะโค้ดเกม/state/sim/สมดุล
> ข้อจำกัดเดิมทั้งหมดยังมีผล: vanilla ES Modules, runtime 0 dependency, ไม่มีไฟล์ภาพ/วิดีโอ/เสียงภายนอก, TH/EN ผ่าน `t()`, 1440×900 ไม่เลื่อนหน้า, save key/`SAVE_VERSION = 1` ไม่เปลี่ยน, pure audio helpers + `MOODED_SFX` ไม่แตะ, `npm run sim` 4 สายต้องคงเลขเดิม

---

## 1. ภาพรวมสิ่งที่เจอจากโค้ดจริง (ก่อนวางแผน)

| # | ข้อ | หลักฐานในโค้ด/ภาพ |
|---|---|---|
| 1 | AI tab ซ้อนกันจริง | ที่ 1280×800 วัดได้ `.ai-right` สูง 696px แต่การ์ดคิวต้องบรรจุ head + gauges + 4 แถวงาน (แถวละ 59px = 236px) + แบนเนอร์ payoff 59px + `.ai-results` (สูงสุด 132px แต่ `scrollHeight` 239px) → แบนเนอร์ payoff อยู่ที่ y 328–387 ทับแถวงานที่ y 315–444 และผลลัพธ์ถูกบีบจนต้องสกรอลล์ในกล่องเตี้ย |
| 2 | ฝั่งซ้ายเปล่าเยอะ | คอลัมน์ซ้ายมีแต่การ์ด LOCAL AI MODEL TIERS (สูงจริงไม่มาก) แต่กินพื้นที่เต็มคอลัมน์ ส่วน AI NODE CONTROL (สูง ~208px) ไปต่อท้ายคิวทางขวา → ภาระทั้งหมดกองขวา = ต้นเหตุการซ้อน |
| 3 | รดน้ำไม่มี feedback | `waterPlot()` เพิ่มความชื้น +12 (cap 84) ใช้ 6 L แล้วคืน event แค่ toast; `main.js` `actions.water()` ไม่มีเสียง/แอนิเมชันใด ๆ |
| 4 | กลไกไม่มีคำอธิบาย | `ops.js` backup รันนาทีที่ `C.backupHour * 60` (03:00) วันละครั้ง, ล้มเหลวถ้า blackout หรือ DB ไม่ OK; `runRestoreDrill` ต้องมี backup ล่าสุด OK และให้ Verified Backup (ใช้ปลดล็อกตัวเลือก rollback ใน crisis `service_crash` ตาม `events.js`) — แต่ UI แสดงแค่ตัวเลข ไม่มี "ทำไม" |
| 5 | กฎมีแค่ 4 ต้นแบบ + ตัวสร้างเอง | `seed.automationRules` 4 กฎ (shed AI / รดน้ำอัตโนมัติ / เตือนตู้แช่ / ระบายไฟส่วนเกิน) + editor สร้างเอง 1 action / ไม่เกิน 2 เงื่อนไข, capacity 4 → 8 → 12 ตาม SOLAR & IOT lv 3 / 6 |
| 6 | ผล AI เป็น текстовыеแถวเล็ก ๆ | `aiLastJobSummary` + `ai.results` แสดงเป็นแถวใน `.ai-results` (สูงสุด 132px) + payoff banner + เสียง `jobDone` เสียงเดียวทุกงาน |
| 7 | งาน AI มี 4 ชนิด | `AI_JOBS`: forecast / diagnose / ruleSuggest / audit; `completeJob()` เขียนผลลง `ai.results` 4 กุญแจ |

---

## 2. ลำดับ sprint ที่เสนอ

| Sprint | ชื่อ | แก้อะไร | แตะ state/sim? | ความเสี่ยง |
|---|---|---|---|---|
| **S17a** | AI tab layout repair (P0) | ย้าย AI NODE CONTROL ไปซ้าย + ล็อกไม่ให้การ์ดทับกัน + คิวสกรอลล์ในตัวเอง | ไม่แตะ (UI/CSS) | ต่ำ |
| **S17b** | Watering feel | เสียงรดน้ำสังเคราะห์ใหม่ + เอฟเฟกต์น้ำ/ดิน/แถบความชื้น | เพิ่ม event `water` (ไม่เปลี่ยนตัวเลข) | ต่ำ–กลาง |
| **S17c** | "ทำไม?" rationale pass | คำอธิบายกลไกที่ยังไม่มีเหตุผล รองรับ TH/EN และผูกค่าจริง | ไม่แตะ | ต่ำ |
| **S17d** | Automation preset library | คลัง preset ~10 กฎพร้อมใช้ + กันซ้ำ + คง editor เดิม | ไม่แตะ sim (กฎเป็น opt-in) | กลาง |
| **S17e** | AI report card | ผลงาน AI เด้งการ์ดกลางจอ: ภาพ Canvas + คำอธิบาย + เสียงเฉพาะงาน | เพิ่ม field เล็กน้อย (ไม่ bump save) | กลาง (ต้องอนุมัติข้อยกเว้น modal) |
| **S17f** | AI job variety | เพิ่มงาน AI 4 ชนิด + ต่อเข้ารายงาน S17e | เพิ่มผลลัพธ์/งาน (ไม่แตะ sim) | กลาง |

ลำดับบังคับ: **S17a → S17e → S17f** (การ์ดรายงานต้องมีที่วางก่อนเพิ่มงาน) และ **S17a ก่อนทุกอย่าง** เพราะเป็น bug ที่ผู้เล่นเจอทันที; S17b/S17c/S17d แทรกได้ตามความพร้อม

---

## 3. S17a — AI tab layout repair (P0)

**เป้าหมาย:** ที่ 1280×800 / 1440×900 / 1920×1080 ไม่มีการ์ดทับกัน และไม่ต้องเลื่อนหน้าเว็บ

**วิธีทำ**
1. ห่อคอลัมน์ซ้ายเป็น `.ai-left` (grid rows `auto minmax(0, 1fr)` หรือ flex column) = การ์ด LOCAL AI MODEL TIERS + การ์ด AI NODE CONTROL ตามที่เจ้าของเสนอ
2. คอลัมน์ขวาเหลือการ์ด AI JOB QUEUE ใบเดียว เต็มความสูง (`grid-template-rows: minmax(0, 1fr)`) → คืนพื้นที่ให้ gauges + 4 แถวงาน + payoff + results
3. ล็อกการล้น: `.ai-queue-card .card-body { overflow: hidden }`, `.ai-queue-list { min-height: 0; overflow-y: auto; overscroll-behavior: contain }`, `.queue-row { flex: 0 0 auto }`, `.ai-results { flex: 0 1 auto; overflow-y: auto; max-height: clamp(120px, 22vh, 200px) }` — แบนเนอร์ payoff/ผลลัพธ์อยู่ใน flow ปกติ ไม่ absolute
4. เปลี่ยน chip `0/4` ให้คิดจาก `MAX_AI_QUEUE + 1` (เตรียมรับ S17f ที่งานจะมี 8 ชนิด)
5. เพิ่ม caption สั้น ๆ ในการ์ดซ้ายว่า "โมเดล + โหนดอยู่ในคอลัมน์นี้" ถ้าจำเป็น (i18n)

**DoD**
- QA pairwise intersection: ทุกบล็อกที่มองเห็นใน `#tab-ai` (tiers / node / queue head / gauges / แต่ละแถว / payoff / results) ต้องไม่ทับกันที่ 3 ขนาดจอ + ไม่มี `document.scrollHeight > clientHeight`
- ทดสอบเคสหนัก: มีงาน active + คิว 1 + payoff + ผลลัพธ์ยาว (forecast + diagnosis 5 แถว + suggestions 2 + audit) — คิวสกรอลล์ในตัวเอง ไม่ดันการ์ดอื่น
- TH/EN, reduce-motion, `errors: []`, `npm test`/`check` ผ่าน, `npm run sim` เลขเดิม
- ภาพ `.qa/s17a-*.png` ตรวจด้วยตา 3 ขนาด

**ไฟล์:** `src/ui/ai.js`, `styles/layout.css`, `styles/components.css`, `src/i18n.js` (ถ้าเพิ่ม caption), `scripts/qa/run-s17a.mjs` (port 9379), `scripts/check.mjs`

---

## 4. S17b — Watering: เสียงรดน้ำจริง + เอฟเฟกต์เห็นได้

**สิ่งที่ผู้เล่นจะได้:** กด WATER แล้วเห็นน้ำไหลลงแปลง + ดินเข้มขึ้น + แถบความชื้นไต่ขึ้น + ได้ยินเสียงน้ำราด (ไม่ใช่แค่ toast)

**Sim:** `waterPlot()` คงตัวเลขเดิม (+12 %, cap 84, 6 L) แต่คืน event เพิ่ม `{ type: 'water', plotId, moistureBefore, moistureAfter, liters: 6 }` **เฉพาะเมื่อรดสำเร็จจริง** — กรณี `water_full` / `water_no_water` ไม่มี event (ไม่มีเสียง/แอนิเมชันหลอก)

**เสียง:** cue ใหม่ `pour` สังเคราะห์ใน `src/audio.js` (noise stream ผ่าน band-pass + droplet grains + bubble tail ~0.9–1.1 วิ) เพิ่ม case ใน `play()` + `_pour()` — **ไม่แตะ** `DAWN_SLOTS`, `dawnCue`, `periodOf`, `PIANO_VOICINGS`, `MOODED_SFX`, `moodSfx`, `mixProfile`, `pickThunder`; เพิ่ม check ว่า key ของ `MOODED_SFX` ไม่เปลี่ยน

**ภาพ:** `src/ui/farm.js` ให้แต่ละแถวแปลงมี id; `main.js` เรียก `farmFx(id, before, after)` คล้าย `wellbeingFx()`:
- ชั้น overlay นอก `<tbody>` (กันการ re-render ราย tick ลบแอนิเมชัน) วางทับแถวเป้าหมาย: หยดน้ำ ~12–16 หยด gravity + กระเด็น + เงาเปียกบนแถว
- แถบความชื้นวิ่งจาก before → after + flash emerald/cyan 1 ครั้ง
- reduce-motion: ตัดหยดน้ำ เหลือ pulse + ตัวเลขเปลี่ยนทันที
- ไม่เพิ่มป๊อปอัป/ไม่เลื่อนหน้า

**DoD**
- unit: `waterPlot` คืน event ครั้งเดียวเมื่อสำเร็จ, ไม่คืน event เมื่อเต็ม/น้ำหมด, ตัวเลข state เท่าเดิม
- audio QA: วัดพีค/ความยาว cue `pour` ด้วย AnalyserNode (แบบ s15g) และยืนยัน `MOODED_SFX` ไม่เปลี่ยน
- QA เบราว์เซอร์: กด WATER จริง → overlay ปรากฏ + แถบขยับ + ค่าใน state ตรง, reduce-motion, 1280/1440, `errors: []`, ภาพ `.qa/s17b-*.png` (จับระหว่างแอนิเมชัน)
- `npm run sim` ต้องไม่ขยับ (event ใหม่ไม่ถูกใช้ใน sim)

**ไฟล์:** `src/simulation.js` (event), `src/main.js` (fx bridge), `src/ui/farm.js`, `src/audio.js`, `styles/farm.css` หรือ `components.css`, `src/i18n.js` (hint/aria), `tests/s17b.test.mjs`, `scripts/qa/run-s17b.mjs` (port 9380), `check.mjs`

---

## 5. S17c — "ทำไม?" rationale pass (คำอธิบายกลไกที่ยังไม่มี)

**รูปแบบ UI ที่เสนอ:** ใช้ `<details class="why">` (native, ไม่ต้องมี JS state) ต่อการ์ด — ปิดไว้เป็นค่าเริ่มต้น, เปิดได้ทีละอัน, ข้อความ 2–4 บรรทัด, ตัวเลขทั้งหมด interpolate จาก state/seed (ไม่ hardcode) เพื่อไม่ให้คำอธิบายเพี้ยนเมื่อสมดุลเปลี่ยน

**ชุดแรกที่ควรมี (ผูกกับโค้ดจริง)**

| กลไก | คำถามที่ตอบ | ข้อเท็จจริงที่ใช้อ้าง |
|---|---|---|
| Backup 03:00 | ทำไมวันละครั้ง ทำไมต้อง 03:00 ทำไม fail | `C.backupHour = 3`; สำเร็จเมื่อไม่มี blackout และ DB = OK; ล้มเหลวแล้วต้องรอรอบพรุ่งนี้; `C.backupStaleAfterHours = 26` (มีใน seed แต่ยังไม่ถูกใช้ — ใช้แสดง STALE ได้) |
| Restore Drill | ทำไมต้อง drill ทำไมวันละครั้ง | `runRestoreDrill` ต้องมี `lastBackup.status === 'OK'`, วันละครั้ง, ให้ Verified Backup; Verified ใช้ปลดล็อกตัวเลือก rollback ใน crisis `service_crash` |
| Watchdog | มันตรวจอะไร | heartbeat ทุก `C.watchdogEveryGameMin = 60` นาทีเกม + จำนวนครั้งที่ตรวจ |
| รดน้ำ/ความชื้น | +12 % คืออะไร 6 L มาจากไหน ดินแห้งเมื่อไร | `waterPlot` +12 cap 84, 6 L; กฎ auto-irrigate (rule-02) ที่ SOIL_MOISTURE < 35 % และ BATT > 40 % → ปั๊ม 30 นาที; crisis sensor drift อ่านสูงกว่าจริง 8 % |
| AI node | ทำไม tier กินไฟต่างกัน ทำไมต้องเปิด relay | 180/230/280 W ฐาน + งานเพิ่มตาม `wFactor`; RAM 12 GB / VRAM 8 GB; relay ปิดหรือ blackout = งานหยุดชั่วคราว |
| Rule capacity | ทำไมเพิ่มช่องไม่ได้ | 4 → 8 → 12 ตาม SOLAR & IOT lv 3 / 6 (แสดงเลเวลปัจจุบัน) |

**มติเจ้าของ (2026-12-22):** ข้อมูลในเกมเยอะอยู่แล้ว → **ไม่เพิ่มสถานะ STALE แยกต่างหาก** (`backupStaleAfterHours = 26` คงไว้เฉย ๆ ไม่ใช้) และไม่เพิ่มกล่องคำอธิบายใหม่หลายกล่อง — เน้นอธิบายสั้น ๆ เฉพาะจุดที่ผู้เล่น "ไม่รู้ทำไม" จริง ๆ (backup 03:00 + Restore Drill ในกล่องเดียวกัน, รดน้ำ/ความชื้น, AI node, rule capacity) โดยเสียบเป็น `<details>` ปิดไว้

**DoD**
- test i18n: ทุก key มี TH/EN ครบ, ข้อความ interpolate ตรงค่าจริง (เช่น เลข 3, 12, 6, 35)
- เปิด `details` แล้วหน้าไม่ล้นที่ 1440×900 และ 1280×800 (การ์ดมี scroll ภายใน)
- คำอธิบายห้ามกล่าวอ้างผลที่ sim ไม่ได้คำนวณ (เช่น "backup ทำให้กู้ข้อมูลได้ X วัน" ถ้าโค้ดไม่ได้ทำ) — จุดที่พูดได้จริง: backup วันละครั้งที่ 03:00, ล้มเหลวถ้า blackout/DB ไม่ OK, Restore Drill ต้องมี backup ล่าสุด OK + ได้ Verified Backup ซึ่งปลดล็อกตัวเลือก rollback ใน crisis `service_crash`
- QA เปิด/ปิด explainer TH/EN, reload, reduce-motion, `errors: []`, ภาพตรวจด้วยตา

**ไฟล์:** `styles/components.css` (`.why`), `src/ui/lifeOps.js`, `src/ui/farm.js`, `src/ui/energy.js`, `src/ui/ai.js`, `src/i18n.js`, `tests/s17c.test.mjs`, `scripts/qa/run-s17c.mjs` (port 9381), `check.mjs`

---

## 6. S17d — Automation preset library (คลังกฎพร้อมใช้)

**หลักการ:** preset ทุกตัวต้องผ่าน `normalizeCustomSpec()` เดิม → ไม่มี semantics ใหม่ใน rule engine, **ใช้ช่อง capacity เดียวกัน (4 → 8 → 12 ตาม SOLAR & IOT lv 3 / 6) — มติเจ้าของ 2026-12-22: ใช้ช่องร่วมกัน ไม่แยกช่อง**, default seed 4 กฎไม่เปลี่ยน, กฎที่ผู้เล่นเพิ่มยังลบ/ปิดได้เหมือน custom rule

**ของใหม่ใน `src/rules.js`**
- `export const RULE_PRESETS = [...]` พร้อม `{ id, cat, nameKey, descKey, join, conditions, actions, minSkillLv?, recommended? }`
- `presetRuleSpec(state, presetId)` แปลงเป็น spec ให้ `addRule()`
- `hasPresetRule(state, presetId)` / `rule.presetId` สำหรับกันเพิ่มซ้ำ (ซ้ำ = toast `rule_duplicate`, capacity เต็ม = toast `rule_slots_full` เดิม)
- ปรับ `normalizeCustomSpec` ให้รับ `presetId` ได้ (ไม่กระทบ custom เดิม)

**ชุด preset เสนอ (~10 กฎ, ทั้งหมดเขียนได้ด้วยเอนจินปัจจุบัน: ≤2 เงื่อนไข, 1 action)**

| หมวด | กฎ | IF | THEN |
|---|---|---|---|
| Power | ปิดไฟกลางคืน | `TIME_HOUR >= 22 OR TIME_HOUR < 6` | `SHED_LOAD LIGHTS` |
| Power | แดดน้อยตัด AI ก่อน | `SOLAR_W < 150 AND BATT_SOC < 50` | `SHED_LOAD AI_NODE` |
| Power | แบตวิกฤตตัดกล้อง | `BATT_SOC < 15` | `SHED_LOAD CAMERAS` |
| Power | กันแบตต่ำตัด AI | `BATT_SOC < 25` | `SHED_LOAD AI_NODE` |
| Power | ระบายไฟส่วนเกิน (เบา) | `BATT_SOC > 90 AND SOLAR_W > 300` | `ENABLE_DIVERSION_LOAD 800W` |
| Farm | รดน้ำด้วยแดดล้วน | `SOLAR_W > 250 AND SOIL_MOISTURE < 45` | `SET_RELAY WATER_PUMP 30m` |
| Farm | รดน้ำเช้าก่อนแดดร้อน | `TIME_HOUR >= 5 AND TIME_HOUR < 6` | `SET_RELAY WATER_PUMP 30m` |
| Cold | เตือนตู้แช่เริ่มอุ่น | `FREEZER_TEMP > 6` | `SEND_ALERT warn TELEGRAM` |
| Cold | เตือนแบตเหลือน้อย | `BATT_SOC < 30` | `SEND_ALERT warn LINE` |
| Operator | เตือนเมื่อเครียดหนัก | `STRESS > 70` | `SEND_ALERT warn LINE` |

> หมายเหตุ: seed มี rule-01/02/03/04 อยู่แล้ว — preset ที่ทับซ้อนจะไม่ถูกใส่ในคลัง หรือแสดงป้าย "มีอยู่ในระบบแล้ว" เพื่อไม่ให้ผู้เล่นสับสน
> **มติเจ้าของ 2026-12-22:** ใช้ช่อง capacity ร่วมกับกฎที่สร้างเอง (ไม่แยกช่อง) — การเพิ่ม preset จึงนับเป็น 1 ช่องเหมือนกฎทั่วไป

**UI (`src/ui/energy.js`)**
- การ์ด AUTOMATION RULES: เพิ่มปุ่ม `PRESETS` คู่กับ `+ ADD RULE` เดิม (ไม่แทนกัน)
- กดแล้วเปิด panel ภายในการด์เดียว (scroll ภายใน, ไม่เพิ่ม modal):จัดกลุ่มตามหมวด, แต่ละแถวมีชื่อ, ประโยค IF → THEN ภาษาคน (ใช้ label metric/action เดิม), ปุ่ม ADD / สถานะ "เพิ่มแล้ว" / "ช่องเต็ม"
- คง editor สร้างเองทั้งหมด (ชื่อ, 2 เงื่อนไข, AND/OR, action) ไม่แตะ

**DoD**
- unit: ทุก preset ผ่าน `normalizeCustomSpec` บน state สด; เพิ่มจริงแล้วมี `presetId`; เพิ่มซ้ำถูกปฏิเสธ; capacity เต็มถูกปฏิเสธ; ปิด/ลบได้
- unit effect: preset ปิดไฟกลางคืนตัด LIGHTS ที่ 23:00, preset แดดน้อยตัด AI ที่ SOLAR ต่ำ, preset ระบายไฟทำงานที่ SOC สูง — ทดสอบบน state แยก ไม่แตะ `balance-sim.mjs`
- i18n TH/EN ครบทุก preset; QA เพิ่ม preset จาก UI, เห็นแถวใหม่, toggle, reload แล้วยังอยู่, กดซ้ำไม่ได้, ช่องเต็มแจ้งถูก, 1440/1280, `errors: []`
- `npm run sim` เลขเดิม (กฎใหม่เป็น opt-in; ต้องยืนยันว่า default ไม่ถูกเพิ่มอัตโนมัติ)

**ไฟล์:** `src/rules.js`, `src/ui/energy.js`, `src/main.js` (action + toast), `src/i18n.js`, `styles/components.css`, `tests/s17d.test.mjs`, `scripts/qa/run-s17d.mjs` (port 9382), `check.mjs`

---

## 7. S17e — AI report card (ผลงาน AI เด้งกลางจอ + ภาพ + คำอธิบาย + เสียง)

**ประสบการณ์เป้าหมาย (มติเจ้าของ 2026-12-22 — แบบ Into the Dead: Our Darkest Days):** งาน AI เสร็จ → **หยุดเวลาเกม** แล้วเด้งการ์ดกลางจอใบเดียว: ภาพจริงวาดจาก state (เช่นหน้าพยากรณ์อากาศ), คำอธิบายภาษาคนว่ากำลังเกิดอะไร/ผลลัพธ์คืออะไร (ตัวเลขจริง), ปุ่มตัดสินใจ/ไปต่อ (เปิด FARM/ENERGY/COMMAND, เพิ่มกฎ, ปิด), เสียงเฉพาะงาน; ปิดแล้ว **เวลาเดินต่อที่ความเร็วเดิม** (จำ `speed` ก่อนหยุด)

**Modal exception (อนุมัติแล้วโดยมติเจ้าของ):** การ์ดนี้เป็น modal ชนิดที่ 3 ของเกม (ต่อจาก end modal / confirm modal) แบบ **ชั้นเดียว ไม่ซ้อน**:
- ใช้ `modalKind = 'aiReport'` → loop หลักหยุด tick ตามกลไกเดิม (`if (!booted || !state || modalKind) return`) = **หยุดเวลา**
- เปิดได้ทีละใบ; งานถัดไปจะไม่จบระหว่างเปิดการ์ด เพราะเวลาไม่เดิน → ไม่มีโอกาสซ้อน/แทนที่
- อัปเดต `AGENTS.md` ให้ระบุข้อยกเว้น "AI REPORT modal (ชั้นเดียว, หยุดเวลา, ปิดแล้วเดินต่อ)"
- ปิดได้ด้วยปุ่ม, Esc, หรือคลิกพื้นหลัง (ยกเว้นระหว่างมี crisis ตัดสินใจ? — ดู ниже) แล้วคืน focus

**Auto-open: เด้งทุกงาน + toggle (มติเจ้าของ) และ "บางกรณี" ที่ไม่เด้งอัตโนมัติ (เสนอ)**
- Toggle `AUTO-OPEN AI REPORT` ในแท็บ AI (เก็บ `settings.aiReportAuto`, default เปิด; save เก่าไม่มี → เปิด)
- เด้งอัตโนมัติเมื่อ: `aiReportAuto` เปิด, เกมสถานะ playing, ไม่มี modal อื่น (`modalKind == null`), **ไม่มี crisis ที่ต้องตัดสินใจอยู่** (`crisis.active` ว่าง), แท็บ/หน้าต่างกำลังแสดงผลอยู่ (`document.visibilityState === 'visible'`)
- **กรณีพิเศษที่ไม่เด้ง แต่ตั้งป้าย `REPORT READY` ในแถวผลลัพธ์แทน** (ผู้เล่นกดเปิดเองได้): (a) งานจบระหว่างมี crisis banner/end-confirm modal เปิดอยู่ → เก็บคิว แล้วเด้งทันทีที่วิกฤตจบ (ครั้งเดียว), (b) งานจบตอนแท็บเบราว์เซอร์ถูกซ่อน/หน้าต่างไม่ focus → ไม่แย่งความสนใจ, (c) หลัง reload/โหลดเซฟ: งานที่จบก่อนหน้าไม่ replay (กัน `ai.reportSeen = '<jobId>:<clock>'`), (d) ผู้เล่นปิด toggle ไว้ — ผลยังอยู่ใน `.ai-results` และกดดูย้อนหลังได้เสมอ
- เหตุผลที่ crisis ไม่เด้งทับ: crisis เป็นช่วงตัดสินใจที่มี deadline และมี banner อยู่แล้ว การเด้งทับจะทำให้ผู้เล่นเสียเวลา/สับสน

**โครงสร้าง**
- `src/ui/aiReport.js` (ใหม่): `openAiReport(state, seed, jobId)`, `render`, `close`, focus trap, Esc/backdrop, คืน focus; ใช้ `#modal-root` ที่มีอยู่ ไม่เพิ่ม container ซ้อน
- trigger: จบงานสด (event ตอน tick) → เปิด; **ไม่เล่นซ้ำหลัง reload** (เก็บ `ai.reportSeen = '<jobId>:<clock>'`; ถ้าไม่มี field ถือว่า null)
- ระหว่างเปิดการ์ด เวลาเกมหยุด (จำ `speed` เดิมไว้คืนตอนปิด) → ไม่มีงานใหม่จบซ้อน; ถ้ามี crisis เริ่มระหว่างที่การ์ดเปิดอยู่ (ไม่ควรเกิดเพราะเวลาไม่เดิน) ให้ปิดการ์ดแล้วไปต่อ crisis ก่อน
- ปิดแล้วเปิดดูย้อนหลังได้จากแถวผลลัพธ์ใน `.ai-results` (ปุ่ม REPORT) — เปิดย้อนหลังก็หยุดเวลาเช่นกัน
- ป้าย `REPORT READY`: badge บนแถวผลลัพธ์ + chip ที่หัวแท็บ AI (เหมือน alert badge) เมื่อมีรายงานที่ยังไม่เปิด

**เนื้อหาการ์ด (720×520 สูงสุด, ย่อที่ 1280×800, ไม่เลื่อนหน้า)**
1. Header: ชื่องาน + ไอคอน, tier + accuracy %, เวลา D/HH:MM, +XP
2. Visual Canvas 2D (วาดจาก state จริง, reduce-motion = เฟรมนิ่ง):
   - forecast → ฟ้า 3 วัน + เส้นอุณหภูมิ hi/lo + ตำแหน่ง "ตอนนี้" (ใช้ `weather.js`)
   - diagnose → แท่งความชื้น 5 แปลง + เส้นเตือน 35 % + ป้ายปัญหา dry/nutrient/health
   - ruleSuggest → การ์ด IF/THEN พร้อมปุ่ม ADD (ใช้ preset/engine เดิม)
   - audit → แท่งสัดส่วน critical/warn/info/suppressed จาก `state.alerts`
3. AI ANALYSIS: 2–4 ประโยค templated จากตัวเลขจริง (TH/EN) — ห้ามกล่าวอ้างผลที่ sim ไม่ได้ทำ
4. ปุ่ม: ไปแท็บที่เกี่ยวข้อง + ปิด

**เสียง:** cue เฉพาะงาน (`aiForecast`, `aiDiagnose`, `aiRuleSuggest`, `aiAudit`) สังเคราะห์ใหม่; คง `jobDone` เป็น fallback; ระดับเสียง calibrated แบบ s15g; **ไม่แตะ `MOODED_SFX`/pure helpers**

**DoD**
- test: narrative/ตัวเลขตรง state, ทุก key TH/EN, save hydration (`ai.reportSeen` ไม่มีก็ได้), ไม่ replay หลัง reload
- QA: บังคับงานจบผ่าน UI จริง → การ์ดขึ้น + **เวลาเกมหยุดจริง** (`clockMin` ไม่ขยับระหว่างเปิด) + ปิดแล้วเดินต่อด้วย `speed` เดิม, Canvas ไม่ว่าง (สุ่ม pixel), ข้อความ TH/EN, ปิดได้ 3 ทาง, crisis active → ไม่เด้งแต่มีป้าย REPORT READY, toggle ปิด → ไม่เด้ง, reload ไม่ replay, reduce-motion, 1280/1440/1920, `errors: []`, ภาพตรวจด้วยตา
- `npm run sim` เลขเดิม (view-only + หยุดเวลาเฉพาะตอนเปิดการ์ด)

**ไฟล์:** `src/ui/aiReport.js` (ใหม่), `src/ai.js` (narrative pure fn), `src/main.js`, `src/ui/ai.js`, `src/audio.js`, `index.html` (ถ้าต้องมี mount), `styles/components.css` หรือ `styles/ai-report.css`, `sw.js` (PRECACHE), `src/state.js` (hydrate), `src/i18n.js`, `tests/s17e.test.mjs`, `scripts/qa/run-s17e.mjs` (port 9383), `check.mjs`, `AGENTS.md` (ถ้าอนุมัติ)

---

## 8. S17f — AI job variety (+4 งาน)

**หลักการ:** งานใหม่ทุกตัวเป็น "ที่ปรึกษา/สรุปข้อมูลจาก state จริง" — **ไม่ให้ buff/แก้ state อัตโนมัติ** ใน sprint นี้ เพื่อคง `npm run sim` และกันสมดุลพัง
**มติเจ้าของ 2026-12-22 (buff):** "เพิ่มบัฟได้ แต่ว่าล็อกเอาไว้ก่อน ยังไม่เปิดให้ใช้ รอพัฒนาไปไกลกว่านี้ก่อน" → ออกแบบช่อง buff ไว้ครบแต่ **ล็อกปิด**:
- `AI_BUFFS_ENABLED = false` (ค่าคงที่ใน `src/ai.js`) + descriptor `buff` ต่อ job (เช่น `powerPlan` → ลดไฟ/gain เล็ก ๆ ในอนาคต) แสดงเป็นการ์ดในรายงานเป็นแถว "🔒 ปลดล็อกภายหลัง — ยังไม่เปิดใช้" (i18n)
- `applyAiJobBuff(state, job)` เขียนไว้เป็น pure fn แต่ `completeJob()` เรียกเฉพาะเมื่อ `AI_BUFFS_ENABLED === true` → ตอนนี้ค่าคงที่ false: ไม่มีผลต่อ state/sim เลย
- test: flag ปิด → buff ไม่ถูกใช้ (state เท่าเดิมเป๊ะ), flag เปิด (ทดสอบโดยไม่แก้ค่าจริง) → ฟังก์ชันทำงาน; `scripts/check.mjs` ล็อกว่า `AI_BUFFS_ENABLED` ต้องเป็น `false` จนกว่าจะมี sprint balance แยก (ถ้าจะเปิดในอนาคตต้องมี balance probe + อัปเดต check/test/เอกสาร)

| งานใหม่ | ได้อะไร | แหล่งข้อมูลจริง | เวลา / XP / VRAM |
|---|---|---|---|
| `powerPlan` — Power Dispatch | แผนใช้ไฟพรุ่งนี้: ช่วงชาร์จ, ช่วงที่ควรเดินปั๊ม/AI, พื้นแบตที่ควรเหลือ | `state.energy` (soc, solar history), `state.forecast`, `seed.constants` | 90 นาที / 12 XP / 0.4 GB |
| `ration` — Food & Runway | แยก runway อาหารแห้ง vs สด, ความเสี่ยงเสื่อมคุณภาพ, คำแนะนำบริโภค | `state.food`, `state.freezer`, `weather` | 75 นาที / 10 XP / 0.4 GB |
| `pestScan` — Crop Sweep | คัดแปลงที่เสี่ยง (ชื้นเกิน/โภชนาการต่ำ/สุขภาพตก) + เหตุผล + สั่งไป FARM | `state.farm.plots`, soil readings, อากาศ | 120 นาที / 12 XP / 0.4 GB |
| `gateDigest` — Gate Watch | สรุปผู้มาเยือน/เหตุการณ์บ้าน 7 วัน: กี่ครั้ง, ใครน่าสงสัย, ของขวัญ/ปล้น | `state.visitors.log`, `state.home.log` (S16) | 60 นาที / 8 XP / 0.4 GB |

- ถ้าต้องการ progression: 2 งานล็อกขั้นต่ำ `8B` (`pestScan`, `gateDigest`) พร้อม chip "ต้องใช้ 8B+" — ต้องเพิ่ม `minTier` ใน `queueAiJob` + UI disabled + test
- **ข้อจำกัด VRAM:** 14B ใช้ฐาน 7.6/8.0 GB → งานใหม่ต้อง ≤ 0.4 GB ต่อเนื่อง ไม่งั้น `clamp` ทำให้ตัวเลขไม่ตรงความจริง
- ต่อครบทุกจุด: `AI_JOBS`, `aiJobReward` payoff key, `aiLastJobSummary` count, `JOB_ACTION` + `ICONS` ใน `src/ui/ai.js`, `completeJob()` เขียน `ai.results`, report card (S17e) รองรับ visual/narrative, `state.js` hydrate, i18n, `sw.js` (ถ้ามีไฟล์ใหม่)
- คิว 8 ชนิด: ใช้ list สกรอลล์จากการแก้ S17a; อาจเพิ่ม filter chip `ALL / POWER / FARM / LOG` ถ้าที่ว่างพอ (ประเมินตอนทำจริง)

**DoD**
- unit: ทุกงานมี `getAiJob`, queue → เดินจนจบ (fast-forward) ได้ผลจริง + XP + `stats.aiJobs` + `lastJob`; payoff key มี TH/EN; tier gate ทำงาน; 14B ไม่ clamp VRAM
- QA: รันงานใหม่ 1 ตัวผ่าน UI → เห็นในคิว, เสร็จแล้วการ์ดรายงานขึ้นพร้อมภาพ/คำอธิบาย/เสียง, 1280/1440, `errors: []`
- `npm run sim` และ `npm run sim:s16` เลขเดิม (งาน AI ไม่ถูกเรียกใน sim)
- ภาพ `.qa/s17f-*.png` ตรวจด้วยตา

**ไฟล์:** `src/ai.js`, `src/ui/ai.js`, `src/ui/aiReport.js`, `src/main.js`, `src/state.js`, `src/i18n.js`, `src/audio.js`, `sw.js`, `tests/s17f.test.mjs`, `scripts/qa/run-s17f.mjs` (port 9384), `check.mjs`

---

## 9. งานข้าม sprint / มาตรฐานส่งมอบ

- ทุก sprint: `npm test` + `npm run check` + `npm run sim` (+ `sim:s16` ถ้าแตะ visitors) + QA ชุดตัวเอง + regression ที่เกี่ยวข้อง, ภาพ `.qa/` ตรวจด้วยตา, TH/EN, reduce-motion, 1280/1440/1920
- `scripts/check.mjs`: เพิ่ม section ใหม่ `[33]` ขึ้นไป (ไฟล์/สคริปต์/คีย์ i18n/การไม่แตะ pure helpers/การไม่แตะ 4 สาย sim)
- `package.json`: `qa:s17a` … `qa:s17f`
- `sw.js`: PRECACHE ไฟล์ใหม่ (`src/ui/aiReport.js` ฯลฯ) และ bump เฉพาะรายการไฟล์ ไม่เปลี่ยนชื่อ cache `sovereign-origin-os-v1`
- Docs: `QUEUE.md` (คิว + บันทึกความคืบหน้า + ตารางส่งมอบ), `STATUS.md` (header/progress/TL;DR), `DEVLOG.md` (append-only บนสุด) ทุกครั้งที่ปิด sprint
- Commit message: `feat(s17a)` … `feat(s17f)` ตามลำดับ; งานเอกสารแผนนี้ใช้ `docs(s17)`
- ห้ามแตะ: save key, `SAVE_VERSION`, `DAWN_SLOTS`, `dawnCue`, `periodOf`, `PIANO_VOICINGS`, `MOODED_SFX`, `moodSfx`, `mixProfile`, `pickThunder`, `scripts/balance-sim.mjs`

---

## 10. มติเจ้าของ 2026-12-22 (สรุป — ล็อกใช้เป็นข้อกำหนด)

1. **AI REPORT card = modal หยุดเวลา** แบบ Into the Dead: Our Darkest Days — เด้งเป็นภาพ/คำอธิบายว่ากำลังเกิดอะไร + ผลลัพธ์ แล้วหยุดเวลาให้ผู้เล่นอ่าน/ตัดสินใจ; ปิดแล้วเวลาเดินต่อที่ความเร็วเดิม → อนุมัติข้อยกเว้น `AGENTS.md` แบบชั้นเดียว ไม่ซ้อน (ดู §7)
2. **Auto-open:** เด้งทุกงานที่จบ + toggle; "บางกรณี" ที่ไม่เด้งอัตโนมัติให้ใช้ REPORT READY badge แทน: crisis กำลังตัดสินใจอยู่, modal อื่นเปิดอยู่, แท็บ/หน้าต่างถูกซ่อน, reload/โหลดเซฟ (ห้าม replay), toggle ปิด (ดูรายละเอียด §7)
3. **Preset capacity:** ใช้ช่อง capacity เดียวกันกับกฎที่สร้างเอง (4 → 8 → 12) — ไม่แยกช่อง
4. **Buff ของงาน AI:** ออกแบบ/ใส่ descriptor ไว้ได้ แต่ **ล็อกปิด** (`AI_BUFFS_ENABLED = false`, แสดง "🔒 ปลดล็อกภายหลัง") — รอเจ้าของสั่งเปิดในอนาคตพร้อม balance probe แยก; S17 ห้ามมีผลต่อ state/sim
5. **ลำดับ:** ตามแผนเดิม S17a → S17b → S17c → S17d → S17e → S17f
6. **STALE backup (26 ชม.):** **ไม่เพิ่ม UI/สถานะใหม่** เพราะข้อมูลในเกมเยอะอยู่แล้ว และ backup มีความสำคัญจริงเฉพาะในฐานะเงื่อนไขของ Restore Drill → Verified Backup → ตัวเลือก rollback ใน crisis `service_crash`; คำอธิบายใน S17c จะพูดแค่ "ทำไม/เมื่อไรล้มเหลว/ได้อะไร" ไม่เพิ่มสถานะ STALE

> สถานะ: เจ้าของอนุมัติแนวทางแล้ว (2026-12-22) — เริ่มลงมือ S17a ได้ทันที
