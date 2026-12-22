# CAM-01 VISION ASSIST — ข้อเสนอออกแบบระบบวิเคราะห์ภาพจากกล้อง

> สถานะ: **อนุมัติแล้ว — กำลังดำเนินการ S18b (owner answers 2026-12-22)**
> ที่มา: คำขอเจ้าของ 2026-12-22 — "คลิกที่กล้องแล้วมีกรอบสี่เหลี่ยมล้อมตัวละครหรือสิ่งของ พร้อมบอกว่าเป็นอะไรและมีอะไรให้ทำได้บ้าง โดยใช้ Canvas 2D ล้วนและไม่ทำให้สมดุลเกมเสีย"
> ข้อจำกัดเดิม: vanilla ES Modules, runtime 0 dependency, ไม่มีไฟล์ภาพ/วิดีโอ/โมเดลภายนอก, TH/EN ผ่าน `t()`, 1440×900 ไม่ล้นหน้า, `SAVE_VERSION = 1`, `npm run sim` / `npm run sim:s16` ตัวเลขเดิม
> **คำตอบเจ้าของที่ล็อกแล้ว (2026-12-22):**
> 1. **ไม่ใช่ AI จริง แต่ต้องดูเหมือน AI** — ใช้ชื่อ/หน้าตาแบบ `AI VISION` (กรอบ HUD, ค่า confidence %, สแกนไลน์) แต่ในเอกสาร/คำอธิบายระบบระบุชัดว่าเป็นการวิเคราะห์ในเกมด้วย Canvas 2D ไม่มี ML/network
> 2. **ทางเข้าเปิดแบบ notification/toast ของเดสก์ท็อปมุมขวาบน** — แจ้งเตือน `AI VISION · CAM-01` พร้อมปุ่ม `ANALYZE` เมื่อเข้าหน้า WAR-ROOM (พร้อมกล้อง) และมีแถบ `ANALYZE` ในภาพให้กดเข้าโหมดวิเคราะห์ได้ตลอด
> 3. **วิเคราะห์ได้เฉพาะเมื่อโมเดล AI ทำงานอยู่** — ต้องมีทั้งสัญญาณกล้อง (`cameraLive`) และ AI Node ทำงาน (`aiNodeRunning`: รีเลย์ `AI_NODE` เปิด + ไม่ blackout) ถ้า AI ปิด แจ้งเตือนจะบอกว่าปิดอยู่และกดวิเคราะห์ไม่ได้
> 4. **Dock ยืนยันอยู่ล่างซ้ายใน Canvas** — คำอธิบาย + ปุ่มทั้งหมดวาดใน Canvas เดียวกับ CAM-01
> 5. **ต้องกดแถบ `ANALYZE` ก่อน แล้วจึงคลิกเป้า** — ไม่วิเคราะห์จากการคลิก Canvas ตรง ๆ ในโหมด idle; หลังกด `ANALYZE` (จากแถบใน Canvas หรือปุ่มบน toast) จึงคลิกคน/สิ่งของเพื่อเลือกเป้าได้

---

## 1. สรุปสั้น

- **ผู้เล่นกดแถบ `ANALYZE` ก่อน → แล้วคลิกคน/สิ่งของในภาพ = วิเคราะห์เป้านั้น** ได้กรอบสี่เหลี่ยม + ป้ายชื่อ + ค่า confidence + คำอธิบายจาก state จริง + dock ปุ่มสิ่งที่ทำได้ (สูงสุด 3 ปุ่ม + ปิด)
- **ทุกอย่างที่เห็นเป็น Canvas 2D**: กรอบ, มุมกรอบ, เส้นสแกน, ป้ายชื่อ, แถบ ANALYZE, dock คำอธิบายและปุ่ม วาดใน Canvas เดียวกับ CAM-01 (ไม่มี `<img>`, SVG overlay หรือ graphic library) — มีเพียง toast แจ้งเตือนทางเข้าและปุ่ม accessibility ที่เป็น DOM
- **ดูเหมือน AI แต่ไม่ใช่ AI จริงในเชิงเทคนิค**: ใช้ชื่อ `AI VISION` และรูปแบบ HUD แบบ AI ตามคำตอบเจ้าของ แต่เบื้องหลังคือ "Vision Assist" ที่อ่านโมเดลฉากเดียวกับที่ใช้วาดภาพ (deterministic ตาม `worldSeed` + `clockMin`) ไม่มี ML, ไม่มี network, ไม่มีกล้องจริง — ตัวเลขความมั่นใจมาจากค่าที่คำนวณได้จริง (ดู §4.3) และเอกสาร/สื่อร้านค้าต้องไม่กล่าวอ้างว่าเป็นโมเดลตรวจจับจริง
- **ไม่แตะสมดุล**: ปุ่มทุกปุ่มเป็น **อ่าน/ดู/ไปแท็บที่เกี่ยวข้อง** เท่านั้น ไม่มีปุ่มที่แก้ state, ไม่มีรางวัล/โทษ/XP/คูลดาวน์/การตรวจจับใหม่, ไม่มี field ใหม่ใน save, ไม่เรียกฟังก์ชันใน `simulation.js` / `rules.js` / `homeEvents.js` / `visitors.js`
- **ไม่สปอยล์ข้อมูลที่ซ่อน**: ไม่แสดงเจตนาของผู้มาเยือน (`benign/neutral/hostile`), ไม่บอก variant ของคนเคาะประตู (`neighbor/stranger/thief`), ไม่เฉลย night egg ว่าเป็นอะไร — ใช้ข้อความ "ตรวจไม่ชัด" แทน

---

## 2. ประสบการณ์ผู้เล่น (User Flow) — ตามคำตอบเจ้าของ 5 ข้อ

1. อยู่ที่ `WAR-ROOM ▸ OPERATIONS` ที่การ์ด CAM-01 (ภาพสดหรือกำลังเล่น CLIP) — ต้องมีสัญญาณกล้อง (`CAMERAS` เปิด และไม่ blackout)
2. **ทางเข้าแบบ notification/toast มุมขวาบน**: เมื่อเข้าหน้า WAR-ROOM ระบบเด้งการ์ดแจ้งเตือนสไตล์เดสก์ท็อปที่มุมขวาบนของจอ (`AI VISION · CAM-01` + ข้อความ + ปุ่ม `ANALYZE` + ปุ่มปิด) แล้วหายเองใน ~9 วินาที
   - ถ้า AI Node ทำงานอยู่ (`aiNodeRunning`) → ข้อความ "พร้อมสแกนภาพจากกล้อง" และปุ่ม `ANALYZE` กดได้
   - ถ้า AI ปิดอยู่ → ข้อความ "โมเดล AI ปิดอยู่ — เปิดรีเลย์ AI_NODE เพื่อวิเคราะห์ภาพ" และปุ่ม `ANALYZE` กดไม่ได้
   - ปิด toast แล้วยังเข้าโหมดวิเคราะห์ได้จาก **แถบ `ANALYZE` ใน Canvas** ซึ่งอยู่ตลอดเมื่อกล้อง + AI พร้อม
3. **แถบ `ANALYZE` ใน Canvas (ตรงกลางด้านบนของภาพ)**: ในโหมด idle แสดง `◉ ANALYZE · วิเคราะห์ภาพ` — **ต้องคลิก/แตะแถบนี้ก่อน** (หรือกดปุ่ม `ANALYZE` บน toast) จึงเข้าสู่โหมดเลือกเป้า แถบจะเปลี่ยนเป็น `◉ ANALYZE · คลิกคนหรือสิ่งของในภาพ`
4. **คลิก/แตะเป้าในภาพขณะอยู่ในโหมดเลือกเป้า**:
   - ใกล้เป้าหมาย (คน, สัตว์, โรงเรือน, ถังน้ำ, โรงยาม, แปลงปลูก, ประตู) → เลือกเป้านั้นทันที
   - พื้นที่ว่าง → แสดงกรอบสแกนเล็ก ๆ + ข้อความ "ไม่พบวัตถุที่ตรวจได้ในจุดนี้" แล้วหายเองใน ~1.2 วินาที
   - คลิก Canvas ตอนยังไม่กดแถบ `ANALYZE` → ไม่เลือกเป้า (อาจแสดงข้อความสั้น ๆ ว่าให้กดแถบ ANALYZE ก่อน)
5. เมื่อเลือกเป้าแล้วจะเห็น:
   - **กรอบสี่เหลี่ยม** รอบเป้า (มุมหนาแบบ HUD) + เส้นสแกนบาง ๆ วิ่งผ่านครั้งเดียวใน 1.2 วิ (ตัดเมื่อ reduce-motion)
   - **ป้ายชื่อ + tag แบบ AI** เหนือกรอบ เช่น `โรงเรือน` + `OBJECT · OK`, `ผู้มาเยือน` + `PERSON · 87%`, `เงาที่ตรวจไม่ชัด` + `UNCERTAIN · 42%`
   - **Dock ล่างซ้ายใน Canvas**: ชื่อเป้า + แถวคำอธิบาย 1–2 บรรทัด ( interpolate จาก state จริง) + **ปุ่มสิ่งที่ทำได้** สูงสุด 3 ปุ่ม + ปุ่มปิด:
     - `ไปที่ FARM` / `ไปที่ ENERGY` (สลับแท็บด้วย `setTab` เดิม)
     - `ดูการ์ดตัดสินใจ` (เฉพาะเมื่อมีผู้มาเยือนรออยู่จริง — เลื่อนไปที่การ์ด DECISION MATRIX เดิม)
     - `ปิด (Esc)`
   - เป้าที่ไม่มีคำสั่งอื่น (คนเดินผ่าน, ผู้สังเกตการณ์, เงาลึกลับ) → มีแค่ `ปิด (Esc)` และคำอธิบายว่าทำอะไรได้/ไม่ได้
6. **การเปลี่ยน/ปิดเป้า**: หลังกด ANALYZE แล้ว คลิกเป้าอื่น = เปลี่ยนกรอบ; คลิกเป้าเดิมซ้ำ = ยกเลิกเป้านั้น (ยังอยู่ในโหมดเลือกเป้า); คลิกว่าง = transient miss; `ปิด (Esc)` / กด `Esc` = ออกจากโหมดเลือกเป้าและล้างกรอบ (แถบ ANALYZE กลับเป็น idle)
7. กรณีเป้าหาย: ถ้าคนในภาพเดินออกนอกจอหรือเหตุการณ์จบ → กรอบค้างที่ตำแหน่งสุดท้าย ~1 วินาที พร้อมข้อความ "เป้าหลุดจากภาพ" แล้วล้างเอง
8. กรณีกล้องไม่มีสัญญาณ (CAMERAS ปิด / blackout): ไม่มีแถบ ANALYZE, คลิกแล้วไม่วิเคราะห์ แสดงข้อความ "ไม่มีสัญญาณกล้อง — วิเคราะห์ไม่ได้"
9. กรณี AI ปิด (AI_NODE ปิด / blackout): ไม่มีแถบ ANALYZE และไม่มีเป้าให้เลือก, toast แจ้งว่า AI ปิดอยู่, คลิกแล้วแสดงข้อความ "โมเดล AI ปิดอยู่ — วิเคราะห์ไม่ได้"
10. ระหว่างเล่น `▶ CLIP` หรือคลิปตอนผู้มาเยือนถึงประตู: วิเคราะห์จาก **เหตุการณ์ที่กำลังเล่นอยู่** (ใช้ `camEvent` ชุดเดียวกับที่วาด) ไม่ใช่เหตุการณ์สดข้างหลัง; ไม่มี target ของเหตุการณ์สด/egg ซ้อน
11. ปิดแท็บ/เปลี่ยนแท็บ/เริ่มเกมใหม่/รีโหลด → สถานะการวิเคราะห์หายเอง (ไม่บันทึกลง save); กลับเข้า WAR-ROOM จะมี toast เด้งใหม่ถ้ากล้องมีสัญญาณ

---

## 3. สิ่งที่ตรวจได้ (Target Catalog)

พิกัดทั้งหมดอิงเฟรมภาพ CAM-01: `horizon = 0.52h`, `span = 0.48h` (ค่าเดียวกับ `paintCamStatic` / `drawCctv`) ตำแหน่งวัตถุคงที่อิงสัดส่วน `w,h`; ตำแหน่งคนอิง `camEventPoint(kind, progress)` จาก `src/camera.js`

### 3.1 คน (เคลื่อนที่)

| id | ตรวจเมื่อ | ป้ายชื่อ (TH / EN) | ที่มาของตำแหน่ง | คำอธิบายจาก state จริง | ปุ่มที่ให้ |
|---|---|---|---|---|---|
| `person_worker` | `sky.hour` 06:00–22:00 (เวลาที่คนงานอยู่ในฉาก) | คนงานเดินแปลง / Field worker | สูตรเดียวกับ worker ใน `drawCctv` (x = 0.30 + 0.09·sin(t·0.14), y = horizon + 0.42span) | "เดินตรวจแปลงตอนกลางวัน — เป็นภาพจำลองจากกล้อง" | ปิด |
| `person_passerby` | `camEvent.kind === 'passerby'` และ `camDetect(ev) > 0.06` | คนเดินผ่าน / Passerby | `camEventPoint('passerby', p)` | "เดินผ่านถนนด้านนอก — ไม่เข้ามาในเขตฐาน" | ปิด |
| `person_visitor` | `camEvent.kind === 'visitor'` และ detect > 0.06 | ผู้มาเยือน / Visitor | `camEventPoint('visitor', p)` | "ยืนอยู่ที่ประตู — ดูท่าทีได้จากคลิป/การ์ดคำตัดสินใจ" (ไม่บอกเจตนา/ชื่อ persona ถ้ายังไม่เปิดคลิป) | `ดูการ์ดตัดสินใจ` ถ้า `activeVisitor(state)` ตรงกับเหตุการณ์นี้; ปิด |
| `person_observer` | `camEvent.kind === 'observer'` และ detect > 0.06 | ผู้สังเกตการณ์ / Observer | `camEventPoint('observer', p)` | "ยืนมองอยู่ที่รั้วห่าง ๆ — ยังไม่เข้ามาในเขต" | ปิด |
| `person_intruder` | `camEvent.kind === 'intruder'` และ detect > 0.06 | ผู้บุกรุก / Intruder | `camEventPoint('intruder', p)` | "เคลื่อนไหวข้ามแปลงปลูก — CAM-01 แจ้งเตือนแล้ว" | ปิด |

- ระหว่าง `▶ CLIP` / arrival clip ให้ใช้ `camEvent` ของคลิป (`progress` ตามเวลาคลิป) → กรอบวิ่งตามภาพที่เห็นจริง
- ไม่มี targeted "operator" แยกจาก worker; ไม่ระบุชื่อ persona (`mae`, `somsak`, …) หรือ trait ในกล่องวิเคราะห์ เพราะข้อมูลนั้นอยู่ในกลไกผู้มาเยือนอยู่แล้ว

### 3.2 สิ่งของ/สถานที่ (คงที่)

| id | กรอบอ้างอิง (normalized 0..1 ของเฟรม) | ป้ายชื่อ | คำอธิบายจาก state จริง | ปุ่มที่ให้ |
|---|---|---|---|---|
| `obj_greenhouse` | x 0.13–0.40, y 0.568–0.718 | โรงเรือน / Greenhouse | "โรงเรือนปลูกผัก · มีแปลงที่ปลูกอยู่ {n} แปลง" (นับ `farm.plots` ที่ไม่ dead/fallow) | `ไปที่ FARM` |
| `obj_tank` | x 0.66–0.76, y 0.549–0.709 | ถังน้ำ / Water tank | "ถังน้ำหลัก · เหลือ {tankL}/{capacityL} L" | `ไปที่ FARM` |
| `obj_shed` | x 0.81–0.96, y 0.55–0.80 (รวมหลังคา) | โรงยาม / Guard shed | "โรงยามและไฟสนาม · ไฟหน้าบ้าน {เปิด/ปิด}" (ใช้ `homePorchLightsOn` เดิม) | `ไปที่ ENERGY` |
| `obj_beds` | ซ้าย x 0.05–0.42, y 0.62–0.90; ขวา x 0.58–0.95, y 0.62–0.90 | แปลงปลูก / Crop beds | "แปลงปลูก · ความชื้นเฉลี่ย {avg}% · พร้อมเก็บ {n} แปลง" (ค่าจาก `farm.plots`) | `ไปที่ FARM` |
| `obj_gate` | x 0.45–0.55, y 0.52–0.63 | ประตูหน้า / Front gate | ถ้ามีผู้มาเยือนรอ: "มีผู้มาเยือนรออยู่ที่ประตู · เหลือเวลา {m} นาที"; ไม่มี: "ประตูหน้าและทางเข้า · ไม่มีใครรออยู่" | `ดูการ์ดตัดสินใจ` ถ้ามี `activeVisitor(state)`; ปิด |
| `obj_livestock` | วงรีรอบจุด `targets` ที่ `drawCctv` สร้าง (1–4 จุดตาม `state.livestock.quantity`) | เป้าหมายฝูงสัตว์ / Livestock target | "ฝูงสัตว์ {quantity} ตัว · กล้องติดตาม {n} จุด" | `ไปที่ FARM` |
| `obj_egg` | กรอบ 0.045w × 0.08h รอบ `nightEggAt` | เงาที่ตรวจไม่ชัด / Unclear shape | "กล้องยืนยันไม่ได้ว่าเป็นอะไร — เป็นเพียงเงาที่ขอบเขตการมองเห็น" (ไม่บอกว่าเป็น eyes/lamp/figure) | ปิด |

> หมายเหตุ: `obj_beds` แยกซ้าย/ขวาเป็นคนละ target ในโค้ด (id `obj_bed_l`, `obj_bed_r`) เพื่อให้กรอบชี้ถูกฝั่งที่คลิก แต่ใช้คำอธิบายและปุ่มเดียวกัน

### 3.3 กติกาการเลือกเป้าเมื่อคลิก

1. แปลงพิกัดคลิก (client) → canvas pixel → **scene pixel** ด้วย inverse transform ของกล้อง (ข้อ 4.2)
2. หา target ที่กรอบ (หลัง project เป็น screen) ครอบจุดคลิก หรือระยะถึงกึ่งกลาง ≤ รัศมีที่กำหนด; ถ้าหลายตัวทับกัน เลือกตัวที่พื้นที่กรอบเล็กที่สุด (สิ่งที่เล็กกว่า/เฉพาะเจาะจงกว่า เช่น คนที่ยืนหน้าโรงเรือน ชนะโรงเรือน)
3. ถ้าไม่โดนกรอบใดเลย ให้ตรวจระยะถึง anchor ≤ 18 px (touch: 26 px) → เลือกเป้าที่ใกล้สุด
4. ไม่มีเป้าใกล้ → แสดง "ไม่พบวัตถุ" ชั่วคราว

---

## 4. สถาปัตยกรรมและคณิตศาสตร์

### 4.1 ไฟล์/โมดูลที่เสนอ (ยังไม่สร้าง)

| ไฟล์ | หน้าที่ | แตะ state/save? |
|---|---|---|
| `src/cameraVision.js` (ใหม่, pure, Node-safe) | `visionReady(state)` = `cameraLive(state) && aiNodeRunning(state)`; `visionTargets(state, { w, h, t, clip })` → รายการ target `{id, kind, labelKey, descKey, descParams, sceneRect, anchor, confidence, actions}`; `hitTestVision(targets, point, pad)`, `visionActionAllowed(action, state)` | ❌ อ่าน state อย่างเดียว |
| `src/camera.js` (แก้เล็ก) | เพิ่ม pure `camViewParams(w, h, motion, t)` (คืน `{w, h, zoom, roll, panX, panY, shx, shy}`) + `camProject(point, view)`/`camUnproject(point, view)` — แยกสูตร transform ที่ `drawCctv` ใช้อยู่ให้เป็นแหล่งเดียว | ❌ ไม่แตะ schedule/motion/detect |
| `src/ui/charts.js` (แก้เล็ก) | `drawCctv` ใช้ `camViewParams` (ตัวเลข transform เดิม) + เรียก `drawVisionOverlay(ctx, w, h, vis, targets, view, T, nowMs, clipOn, rm)` หลังวาดฉาก/เหตุการณ์/egg (ก่อน crisis overlay) — วาดกรอบ/ป้าย/แถบ ANALYZE/dock/ปุ่ม/transient miss ทั้งหมด และเขียน layout ล่าสุดลง `vis.layout` ให้ warRoom ใช้ hit-test | ❌ paint เท่านั้น |
| `src/ui/warRoom.js` | เก็บ state โลคัล `vision` (`armed`, `selectedId`, `hover`, `miss`, `selectedAt`, `toastOpen`, `layout`) — ไม่ผูกกับ state เกม; toast มุมขวาบน (DOM) + ฟัง `click`/`pointermove`/`keydown` ที่ Canvas; ส่งเข้า `drawCctv` ทาง `opt.vision`; เคลียร์เมื่อออกแท็บ/กล้องดับ/AI ดับ/เปลี่ยน playback; `onEnter` เปิด toast; `focusDecisionCard()` เลื่อน/ไฮไลต์การ์ด | ❌ ไม่เขียน state |
| `src/main.js` | `setTab` แจ้ง `onLeave`/`onEnter` ของโมดูล; action ใหม่ `visionGo(tab)` / `visionFocusCard()` / `visionClose()` + dispatch `vision-go`/`vision-focus-card`/`vision-close` — เรียก `setTab` เดิมหรือเลื่อนโฟกัสการ์ดเดิม; ไม่เรียกฟังก์ชัน sim | ❌ |
| `src/i18n.js` | key `vision.*` TH/EN (toast, แถบ ANALYZE, ชื่อเป้า, คำอธิบาย, tag, ปุ่ม, ข้อความว่าง/ไม่มีสัญญาณ/AI ปิด) | ❌ |
| `styles/components.css` | `.cctv-wrap canvas { touch-action: manipulation; }`, focus-visible ring, `.vision-toast*` (มุมขวาบน), `.vision-flash`, `.vision-live`/`.sr-only`, `.card.is-vision-focus` highlight; กรอบ/ปุ่มใน Canvas ทั้งหมด | ❌ |
| `tests/cameraVision.test.mjs`, `scripts/qa/run-s18b.mjs`, `scripts/check.mjs` `[40]` | unit + browser QA + source guard | — |

**ไม่ผูกกับ container `VISION`:** เงื่อนไขการวิเคราะห์คือ **กล้องมีสัญญาณ + AI Node ทำงาน (`aiNodeRunning`)** ตามคำตอบเจ้าของข้อ 3; สถานะ container `ops.containers.VISION` ยังใช้แสดงผลเดิมเท่านั้น ไม่ถูกแก้/ไม่ถูกนำมาเป็นเงื่อนไขเพิ่ม

### 4.2 พิกัดและ transform

`drawCctv` ใช้ลำดับ transform นี้ (ดูก่อน `paint`):

```text
translate(w/2, h/2)
rotate(roll)
scale(zoom, zoom)
translate(-w/2 + (panX + shx)·w, -h/2 + (panY + shy)·h)
```

โดย `shx = sin(t·31.7)·shake`, `shy = cos(t·27.3)·shake·0.7` และ motion มาจาก `camMotion({t, mode, daylight, storm, event: camEvent, reduced, seed})`

- **Scene → screen** (สำหรับวาดกรอบ): `camProject(sx, sy)` ใช้ transform ด้านบนตามลำดับ
- **Screen → scene** (สำหรับคลิก):
  1. `dx = px - w/2`, `dy = py - h/2`
  2. `ux = cos(roll)·dx + sin(roll)·dy`, `uy = -sin(roll)·dx + cos(roll)·dy`
  3. `qx = ux/zoom`, `qy = uy/zoom`
  4. `sx = qx + w/2 - (panX + shx)·w`, `sy = qy + h/2 - (panY + shy)·h`
- ทั้งสองฝั่งใช้ `camMotion` ชุดเดียวกับที่วาดเฟรมนั้น (pass `motion` เข้า `drawCctv` เพิ่มจาก `opt.vision`) เพื่อไม่ให้กรอบคลาดจากภาพตอน pan/zoom/roll/PATROL
- reduce-motion: `camMotion` คืน `panX=0, panY=0, zoom=1.04, roll=0, shake=0` อยู่แล้ว → กรอบนิ่งและตรงกับภาพ
- hit-test ทำใน **scene space** (กรอบ target เป็น scene px/normalized) หรือ project กรอบเป็น screen แล้วทดสอบ — แนะนำ scene space เพื่อให้ป้าย/กรอบที่วาดกับจุดคลิกใช้ตัวเลขชุดเดียว

### 4.3 Confidence / "AI" อย่างซื่อสัตย์ (ดูเหมือน AI ตามคำตอบเจ้าของข้อ 1)

- วัตถุคงที่: `confidence: 1` → tag `OBJECT · OK`
- คนงานในฉาก (walking worker): `confidence: 0.92` คงที่ (เป็นภาพจำลองที่รู้ตำแหน่งแน่นอน) → tag `PERSON · 92%`
- คนที่กำลังเคลื่อนไหว (passerby/visitor/observer/intruder): `confidence = clamp(0.55 + 0.44 × camDetect(ev), 0, 1)` (เช่น detect 1 → 99%, detect 0.3 → 68%) — ตัวเลขมาจาก `camDetect` จริง ไม่สุ่ม; ถ้า `camDetect ≤ 0.06` → ไม่มี target คนนั้น
- night egg: `confidence` คงที่ 0.35–0.55 ตามชนิด แต่ tag เป็น `UNCERTAIN · {p}%` + label "เงาที่ตรวจไม่ชัด" และไม่เปิดเผยชนิด/คำว่า eyes/lamp/figure ใน target object
- ข้อความในป้าย: `ชื่อเป้า` (ซ้าย) + tag ชนิด/confidence (ขวา) — หัวตู้ Dock ใช้ `AI VISION · {ชื่อเป้า}`
- **ชื่อที่แสดงในเกม:** `AI VISION` / `AI VISION · CAM-01` (ให้ความรู้สึกว่าเป็น AI ตามคำตอบเจ้าของ) แต่เอกสาร หน้าเว็บ/store copy และข้อความช่วยเหลือต้องระบุว่าเป็น "ระบบวิเคราะห์ภาพในเกม (Canvas 2D) จากโมเดลฉากเดียวกับกล้อง" ไม่ใช่โมเดล ML จริง

### 4.4 การวาด overlay (Canvas 2D ล้วน)

- **แถบ ANALYZE** (ตรงกลางด้านบนของ Canvas, เหนือฉาก): กล่อง 26px สูง พื้นหลัง navy alpha 0.86; idle = `◉ ANALYZE · วิเคราะห์ภาพ` (ขอบสว่างปานกลาง), armed = `◉ ANALYZE · คลิกคนหรือสิ่งของในภาพ` (ขอบสว่าง + filled accent); ต้องคลิกแถบนี้ก่อนจึงเลือกเป้าได้ (หรือปุ่ม ANALYZE บน toast)
- **กรอบเป้า**: 4 มุมหนา 2px + เส้นขอบบาง alpha 0.35; สีตามชนิด:
  - สิ่งของ/สถานที่: cyan (`T.cyberCyan`)
  - คนทั่วไป (passerby/visitor/observer/worker): amber (`T.cyberAmber`)
  - ผู้บุกรุก: crimson (`T.cyberCrimson`)
  - เงาลึกลับ: steel/dim + dashed
- **เส้นสแกน**: เส้นบางวิ่งบน→ล่างในกรอบเป็นเวลา 1.2 วิ แล้วหยุด (ไม่วนตลอดเพื่อไม่ให้เปลือง CPU; reduce-motion = ไม่มี)
- **ป้ายชื่อ + tag**: กล่องพื้นหลัง `rgba(5,11,24,0.86)` ขอบบาง มุมบนซ้ายของกรอบ; ชื่อไทย/อังกฤษตามภาษา; ตัดข้อความยาวเกินด้วย `…`; ถ้าชิดขอบบนให้ป้ายอยู่ใต้กรอบ
- **Dock คำอธิบาย + ปุ่ม** (ล่างซ้ายของ Canvas, เหนือแถบ HUD ล่าง และเหนือแถบ playback เมื่อเล่น CLIP):
  - หัวข้อ `AI VISION · {ชื่อเป้า}` + คำอธิบาย 1–2 บรรทัด (ตัดคำด้วย `measureText`)
  - ปุ่มสูง 24px ระยะห่าง 6px: `[ไปที่ FARM] [ดูการ์ดตัดสินใจ] [ปิด (Esc)]`
  - ปุ่มที่ hover/active วาดขอบสว่าง; ขนาดปุ่มต้องพอแตะ (≥ 24px สูง, กว้างตามข้อความ + 16px)
  - ถ้าพื้นที่ภาพแคบ (< 520px) ลด padding/gap ของปุ่มอัตโนมัติ
  - ถ้าเป้าหายจากภาพ: กรอบค้างที่ตำแหน่ง snapshot สุดท้าย ~1 วินาที + `เป้าหลุดจากภาพ` / `TARGET LOST` แล้วล้าง selection (โหมด armed ยังอยู่)
- **Hit-test ปุ่ม/แถบ**: `drawVisionOverlay` เขียน `vis.layout = { bar, buttons[], panel, targets, view, selectedId }` (screen rect + action) ให้ `warRoom` ใช้; `click` ตรวจแถบ ANALYZE ก่อน → ปุ่ม Dock → target (ผ่าน `camUnproject` + `hitTestVision`); transient miss วาดเป็น reticle + ข้อความแล้วหายใน 1.2 วิ
- **Accessibility**: Canvas มี `role="img"` + `aria-label` (อัปเดตข้อความสรุปเมื่อเลือก) + `tabindex="0"`; `<div class="sr-only vision-live" aria-live="polite">` บอกชื่อเป้า/คำอธิบาย; คีย์ลัด (โฟกัสที่ Canvas): `Enter` = เปิดโหมด ANALYZE, `←/→` = วนเป้า, `Esc` = ปิด — ภาพยังเป็น Canvas ล้วน; ปุ่ม Dock ใช้เมาส์/แตะ (เข้าถึงด้วย screen reader ผ่าน live region)
- **เสียง**: ใช้ `audio.play('click')` เดิมตอนเลือก/กดปุ่ม (ไม่เพิ่ม cue ใหม่ → ไม่แตะ `MOODED_SFX`/audio checks)

### 4.5 ตัวอย่าง shape ข้อมูล (pure)

```js
// scene px อ้างอิง w×h ของ Canvas จริง (ไม่ผูก DOM)
{
  id: 'obj_tank',
  kind: 'object',              // 'object' | 'person' | 'uncertain'
  labelKey: 'vision.kind.tank',
  descKey: 'vision.desc.tank',
  descParams: { l: 812, cap: 1000 }, // ค่าจริงจาก state.farm.water
  sceneRect: { x: 0.66 * w, y: 0.549 * h, w: 0.10 * w, h: 0.16 * h },
  anchor: { x: 0.71 * w, y: 0.63 * h },
  confidence: 1,
  actions: [{ id: 'goFarm', labelKey: 'vision.act.farm', enabled: true, tab: 'farm' }],
}
```

`visionTargets()` ต้องคืนค่าเดิมทุกครั้งสำหรับ input เดิม (pure, deterministic) — ห้ามใช้ `Math.random()` / `performance.now()` / `Date.now()` ภายใน; เวลาวาด (`t`) ส่งเข้ามาเป็นพารามิเตอร์

---

## 5. รายการ action และเส้นทางเชื่อมต่อ

| action id | ทำอะไร | เรียกอะไรเดิม | เปลี่ยน state? |
|---|---|---|---|
| `goFarm` | เปลี่ยนไปแท็บ FARM | `actions.visionGo('farm')` → `setTab` เดิม | ❌ (แค่ UI tab) |
| `goEnergy` | เปลี่ยนไปแท็บ ENERGY | `actions.visionGo('energy')` | ❌ |
| `focusCard` | เลื่อนการ์ด DECISION MATRIX เข้ามาในจอ + ไฮไลต์ขอบชั่วคราว (ไม่เปลี่ยนข้อมูล) | `actions.visionFocusCard()` → `element.scrollIntoView` + class ชั่วคราว; ถ้าไม่มีผู้มาเยือนจริง ปุ่มไม่แสดง | ❌ |
| `close` | ปิดกรอบ/โหมดวิเคราะห์ | `actions.visionClose()` / state โลคัลใน `warRoom.js` | ❌ |

- **ไม่มี** ปุ่ม "ส่งคนไปจับ", "เปิดไฟ", "ยิงไซเรน", "สแกนหาเพิ่ม", "รับรางวัล", "บันทึกเบาะแส" — ทั้งหมดนี้จะไปแตะ state/สมดุล จึงตัดออกจาก v1
- ปุ่ม `goFarm`/`goEnergy` ต้องเคารพ tutorial tab lock เดิม: ถ้าแท็บเป้าหมายถูก veil อยู่ ให้ `enabled: false` + ข้อความ `vision.msg.locked` (ไม่ฝ่า `setTab` ที่ return เงียบ); `actions.visionGo` ตรวจซ้ำอีกชั้น
- ระหว่างมี crisis banner หรือ modal เปิดอยู่: ผู้ใช้คลิก Canvas ไม่ได้อยู่แล้ว (banner เป็น DOM เหนือจอ/modal บัง) — ไม่ต้องมี logic พิเศษ
- ถ้าผู้ใช้กดปุ่มไปแท็บอื่น: `setTab` เรียก `modules[oldTab].onLeave()` → `warRoom` ล้าง armed/selection/miss/toast; กลับมา WAR-ROOM `onEnter` เปิด toast ใหม่ถ้ากล้องมีสัญญาณ

---

## 6. การรับประกันว่าไม่กระทบสมดุล

1. **ไม่มี state/save ใหม่**: `state` ไม่มี field `vision*`; `SAVE_VERSION` ยัง `1`; ไม่มี `serialize/hydrate` change; รีโหลดแล้วไม่มีสถานะค้าง
2. **อ่านอย่างเดียว**: `src/cameraVision.js` import ได้แค่ฟังก์ชัน pure/อ่าน state จาก `camera.js` (`camDetect`, `camEventAt`, `camEventPoint`, `nightEggAt`, `cameraLive`), `ai.js` (`aiNodeRunning`), `homeEvents.js` (`homePorchLightsOn`), `visitors.js` (`activeVisitor`) และ `tutorial.js` (`isTutorialTabLocked`) เท่านั้น; ห้าม import `simulation.js`/`rules.js`/`cyberImpact.js` — โมดูลนี้ห้ามเขียน state/save และห้ามมี `Math.random`/`Date.now`/`performance.now`
3. **ไม่แตะ sim/balance script**: ไม่แก้ `scripts/balance-sim.mjs`, `scripts/balance-s16.mjs`; `npm run sim` และ `npm run sim:s16` ต้องได้เลขเดิมทุกตัว
4. **ไม่แตะ logic กล้องเดิม**: `camSchedule`, `camEventAt`, `camMotion`, `camDetect`, `camTicker`, `camLastClip`, `nightEggAt`, `floodlit`, `cameraLive` คงค่า/พฤติกรรมเดิม; ที่เพิ่มคือ helper แปลงพิกัดและ overlay ที่อ่านผลเท่านั้น
5. **ไม่แตะของที่ห้ามแตะ**: `DAWN_SLOTS`, `dawnCue`, `periodOf`, `PIANO_VOICINGS`, `MOODED_SFX`, `moodSfx`, `mixProfile`, `pickThunder`
6. **ไม่เพิ่มเสียง/แอนิเมชันที่กินทรัพยากร**: overlay วาดเฉพาะเมื่อมี selection/การวิเคราะห์ จบใน 1 เฟรม; reduce-motion ตัด animation ทั้งหมด; ไม่มี loop/RAF แยก
7. **ไม่เปิดเผยข้อมูลลับของเกม**: ไม่มี `intent`, `variant`, trait, `heat`/`trust` ใน target object; ป้าย/คำอธิบายใช้เฉพาะข้อมูลที่ผู้เล่นเห็นได้จากหน้าจออยู่แล้ว + ค่าที่อ่านจาก state (น้ำ/แปลง/ประชากร/ไฟ)
8. **ด่านตรวจอัตโนมัติ**: unit test ทำ `deepEqual(state ก่อน, state หลัง)` หลังเรียก `visionTargets`/`hitTest`/ทุก action; source check ตรวจว่า `cameraVision.js` ไม่มี `Math.random`, `Date.now`, `state.` assignment, ไม่ import sim

---

## 7. แผนทดสอบ / QA

### 7.1 Unit — `tests/cameraVision.test.mjs`

- deterministic: `visionTargets` คืนค่าเดิมสำหรับ `(worldSeed, clockMin, mode, clip)` เดิม; ไม่ใช้เวลาจริง
- readiness: ต้องมีทั้ง `cameraLive(state)` และ `aiNodeRunning(state)`; ปิด CAMERAS / blackout / ปิด AI_NODE → target ว่างและไม่มีแถบ ANALYZE
- static targets: โรงเรือน/ถังน้ำ/โรงยาม/แปลงปลูก/ประตู/สัตว์ ปรากฏเมื่อพร้อม; ไม่ปรากฏเมื่อ `cameraLive(state) === false` หรือ AI ปิด
- live figure: เลือกเวลาที่ `camEventAt` เป็น `visitor`/`intruder`/`observer`/`passerby` → target ตรงชนิด, `sceneRect` ขยับตาม `progress`; detect ต่ำกว่า 0.06 → ไม่มี target
- clip: ส่ง `camEvent` ของ CLIP → ตำแหน่งอิง progress ของคลิป ไม่ใช่ live; ไม่มี target ของเหตุการณ์สด/egg ซ้อน
- night egg: target `obj_egg` ปรากฏช่วงเวลา egg, ป้ายเป็น uncertain, ไม่มีคำว่า eyes/lamp/figure/eggKind ใน target/label/desc keys
- hit-test: จุดกลางถังน้ำ → `obj_tank`; จุดกลางคนที่ทับโรงเรือน → คน (พื้นที่เล็กกว่า); จุดว่าง → null; ทดสอบซ้ำหลัง `camProject/camUnproject` รอบ pan/zoom/roll ว่าจุดยังตรงเป้าเดิม
- privacy: object ของ `person_visitor` ไม่มี `intent`/`visitorId`/`trait`; object ของ `obj_egg` ไม่มี `eggKind`
- actions: ทุก action เป็น one of `goFarm|goEnergy|focusCard|close`; `focusCard` แสดงเฉพาะเมื่อ `activeVisitor(state)`; `goFarm` disabled เมื่อ tutorial ล็อกแท็บ (ใช้ `isTutorialTabLocked` หรือตรวจจาก tutorial เดิม)
- immutability: `deepEqual` state ก่อน/หลังเรียก helper; ไม่มี field ใหม่ใน state; `SAVE_VERSION === 1`
- i18n: key `vision.*` ทุกตัวมี TH/EN, ไม่มี `{param}` ค้าง, TH มีอักษรไทย, EN ไม่มีอักษรไทย (ตาม `s16d` pattern)

### 7.2 Browser QA — `scripts/qa/run-s18b.mjs` (`qa:s18b`, port 9386)

- boot save ตั้งเวลาที่มี Scheduled visitor/intruder และเปิด CAMERAS + AI_NODE, ปิด crisis/tutorial
- เปิด WAR-ROOM ▸ OPERATIONS → **toast มุมขวาบน** ปรากฏพร้อมปุ่ม `ANALYZE`; กดปุ่มบน toast → Canvas เข้าโหมด armed (แถบ ANALYZE เปลี่ยนข้อความ)
- **คลิก Canvas ที่พิกัดของโรงเรือน** → มีกรอบ/ป้าย `โรงเรือน` + dock ปุ่ม `ไปที่ FARM`; screenshot `.qa/s18b-1440-greenhouse.png`
- **คลิกที่พิกัดของ figure** (คำนวณจาก `camEventPoint` + `camProject`) → เลือกคน, ป้ายเป็น `ผู้มาเยือน`/`ผู้บุกรุก`, มี/ไม่มีปุ่ม `ดูการ์ดตัดสินใจ` ตามจริง; screenshot `.qa/s18b-1440-person.png`
- กดปุ่ม `ไปที่ FARM` (hit-test พิกัดปุ่มที่วาด) → active tab เป็น `farm`; กลับ WAR-ROOM แล้วกรอบ/toast ต้องเริ่มใหม่, toast เด้งอีกครั้ง
- **คลิก Canvas ก่อนกด ANALYZE** → ต้องไม่เลือกเป้า (มี transient hint); กดแถบ ANALYZE ใน Canvas (พิกัดจาก dataset/layout) → จึงเลือกได้
- คลิกว่าง → transient miss ปรากฏแล้วหาย; กด `Esc` → ปิดกรอบและโหมด armed
- เปลี่ยนโหมดกล้อง (`AUTO→NIGHT VISION→PATROL`) แล้วคลิกเป้าเดิม → กรอบยังตรงกับภาพ (พิกัดที่คำนวณจาก transform ใหม่)
- กด `▶ CLIP` → วิเคราะห์เป้าในคลิปได้, ไม่มี target ของเหตุการณ์สดซ้อน
- ปิด CAMERAS relay → ไม่มีแถบ ANALYZE, คลิกแล้วขึ้นข้อความไม่มีสัญญาณ ไม่มีกรอบ
- ปิด AI_NODE relay → toast บอก AI ปิด, ไม่มีแถบ ANALYZE/target, คลิกแล้วขึ้นข้อความ AI ปิด
- reduce-motion: ภาพ/กรอบนิ่ง (pixel hash ของ overlay ไม่เปลี่ยนใน 400ms); EN: toast/แถบ/ป้าย/ปุ่ม/คำอธิบายเป็นอังกฤษทั้งหมด; 1280×800 + 1440×900 + 1920×1080: ไม่มีหน้าเลื่อน, Dock ไม่ทับ HUD/ปุ่มกล้อง; `errors: []`
- regression: `qa:cam` ผ่าน (ภาพกล้องเดิมไม่เสีย), `qa:s16b`/`qa:s16c`/`qa:s16d` ผ่าน, `qa:s18a` ผ่าน, `qa:layout` ผ่าน

### 7.3 Check — `scripts/check.mjs` `[40]`

- source guard: `cameraVision.js` ไม่มี `Math.random|Date.now|performance.now`, ไม่มี `state.* =`, ไม่ import `simulation/rules/cyberImpact`; ใช้ `aiNodeRunning` เป็นเงื่อนไข AI
- `charts.js` เรียก `drawVisionOverlay` และใช้ `camViewParams` ร่วม; `warRoom.js` มี toast/Canvas listener/`opt.vision`; `main.js` มี action `visionGo`/`visionFocusCard`/`visionClose` + `onLeave`/`onEnter`
- `sw.js` PRECACHE มี `./src/cameraVision.js`; `package.json` มี `qa:s18b`; `tests/cameraVision.test.mjs` + `scripts/qa/run-s18b.mjs` มีอยู่
- canonical sim untouched (`balance-sim.mjs`/`balance-s16.mjs`)

---

## 8. ไฟล์ที่ต้องแก้เมื่อเริ่มทำ (ประเมิน)

| ไฟล์ | การเปลี่ยนแปลง | ความเสี่ยง |
|---|---|---|
| `src/cameraVision.js` (ใหม่) | model + hit-test + action allowlist | ต่ำ (pure) |
| `src/camera.js` | เพิ่ม `camViewParams`, `camProject`, `camUnproject` (ไม่แตะ logic เดิม) | ต่ำ–กลาง (ต้องมี unit เทียบค่า transform เดิม) |
| `src/ui/charts.js` | ใช้ helper transform + `drawVisionOverlay` (วาดเฉพาะเมื่อมี `opt.vision`) | กลาง (แตะ painter กล้อง ต้องรัน `qa:cam`) |
| `src/ui/warRoom.js` | local `vision` state, pointer handler, ส่ง `opt.vision`, sync กับ `drawCctv` (ใน `frame`/`update`) | กลาง |
| `src/main.js` | `visionGo`/`visionFocusCard` actions + dispatch | ต่ำ |
| `src/i18n.js` | `vision.*` TH/EN | ต่ำ |
| `styles/components.css` | cursor/touch-action/focus ring | ต่ำ |
| `tests/cameraVision.test.mjs`, `scripts/qa/run-s18b.mjs`, `scripts/check.mjs`, `package.json`, `sw.js` | tests/QA/check/precache/script | ต่ำ |

**ไม่แตะ:** `src/simulation.js`, `src/rules.js`, `src/homeEvents.js`, `src/visitors.js`, `src/state.js`, `src/cyber*.js`, `scripts/balance-*.mjs`, `styles/tokens.css`, `audio.js`

---

## 9. ลำดับการทำที่เสนอ (S18b)

1. **S18b-1 (pure + test):** `cameraVision.js` + helper transform ใน `camera.js` + unit tests (ยังไม่วาด overlay) → `npm test`, `check` ผ่าน
2. **S18b-2 (paint + click):** `drawVisionOverlay` ใน `charts.js`, pointer/hit-test ใน `warRoom.js`, ปุ่ม go-tab/focus-card/close
3. **S18b-3 (QA + docs):** `qa:s18b` + `qa:cam` regression + ภาพ 3 ขนาด + DEVLOG/QUEUE/STATUS + push

ประเมิน: 1 รอบทำงาน (ประมาณ 1 sprint ย่อย) — ถ้าต้องการเล็กลง ทำเฉพาะ static object + live people โดยยังไม่รองรับ CLIP/night egg ก่อนก็ได้ (ตัด `opt.vision` บางส่วน)

---

## 10. คำตอบเจ้าของ (ล็อกแล้ว 2026-12-22)

1. **ชื่อและสถานะ "AI"** — ไม่ใช่ AI จริง แต่ต้องดูเหมือน AI → ใช้ `AI VISION` / `AI VISION · CAM-01` ใน UI และ HUD; เอกสาร/สื่อร้านค้าระบุว่าเป็นการวิเคราะห์ภาพในเกม (Canvas 2D) จากโมเดลฉากเดียวกับกล้อง ไม่มี ML/network
2. **ทางเข้า** — เปิดแบบ notification/toast ของเดสก์ท็อปที่ **มุมขวาบน** พร้อมปุ่ม `ANALYZE`; มีแถบ `ANALYZE` ใน Canvas เป็นทางเข้าถาวร
3. **เงื่อนไขวิเคราะห์** — เฉพาะเมื่อ **โมเดล AI ทำงานอยู่** (`aiNodeRunning`) และกล้องมีสัญญาณ; AI ปิด = วิเคราะห์ไม่ได้ (toast/ข้อความแจ้ง)
4. **ตำแหน่ง Dock** — **ล่างซ้ายใน Canvas** ตามที่เจ้าของยืนยัน; ปุ่มสูง 24px
5. **ขั้นตอนเปิดวิเคราะห์** — **กดแถบ `ANALYZE` ก่อน แล้วจึงคลิกเป้า**; ไม่วิเคราะห์จากการคลิก Canvas ตรง ๆ ใน idle

> ข้อ 1–5 ถูกล็อกและนำไปใช้ใน S18b แล้ว; หากต้องการเพิ่มปุ่มที่มีผลต่อเกมจริง (เช่น ส่งคนไปตรวจรั้ว) ต้องเป็น sprint แยก + balance probe
