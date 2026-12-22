# CAM-01 VISION ASSIST — ข้อเสนอออกแบบระบบวิเคราะห์ภาพจากกล้อง

> สถานะ: **ข้อเสนอเพื่อขออนุมัติ — ยังไม่เริ่มโค้ด**
> ที่มา: คำขอเจ้าของ 2026-12-22 — "คลิกที่กล้องแล้วมีกรอบสี่เหลี่ยมล้อมตัวละครหรือสิ่งของ พร้อมบอกว่าเป็นอะไรและมีอะไรให้ทำได้บ้าง โดยใช้ Canvas 2D ล้วนและไม่ทำให้สมดุลเกมเสีย"
> ข้อจำกัดเดิม: vanilla ES Modules, runtime 0 dependency, ไม่มีไฟล์ภาพ/วิดีโอ/โมเดลภายนอก, TH/EN ผ่าน `t()`, 1440×900 ไม่ล้นหน้า, `SAVE_VERSION = 1`, `npm run sim` / `npm run sim:s16` ตัวเลขเดิม
> เอกสารนี้ไม่แตะโค้ดเกม — เป็นการออกแบบก่อนตัดสินใจลงมือ

---

## 1. สรุปสั้น

- **หนึ่งคลิกบนภาพกล้อง = วิเคราะห์ทันที** ไม่ต้องเปิดโหมดแยก: คลิกใกล้คน/สิ่งของ → กรอบสี่เหลี่ยมล็อกเป้านั้น + ป้ายชื่อ + คำอธิบายจาก state จริง + ปุ่มสิ่งที่ทำได้
- **ทุกอย่างที่เห็นเป็น Canvas 2D**: กรอบ, มุมกรอบ, เส้นสแกน, ป้ายชื่อ, แถบปุ่มวาดใน Canvas เดียวกับ CAM-01 (ไม่มี `<img>`, SVG, DOM overlay หรือ graphic library)
- **ไม่ใช่ AI จริงในเชิงเทคนิค**: เป็น "Vision Assist" ของเกมที่อ่านโมเดลฉากเดียวกับที่ใช้วาดภาพ (deterministic ตาม `worldSeed` + `clockMin`) ไม่มี ML, ไม่มี network, ไม่มีกล้องจริง — ข้อความในเกมจึงต้องไม่คุยว่าเป็นโมเดลจริง และตัวเลขความมั่นใจต้องมาจากค่าที่คำนวณได้จริง
- **ไม่แตะสมดุล**: ปุ่มทุกปุ่มเป็น **อ่าน/ดู/ไปแท็บที่เกี่ยวข้อง** เท่านั้น ไม่มีปุ่มที่แก้ state, ไม่มีรางวัล/โทษ/XP/คูลดาวน์/การตรวจจับใหม่, ไม่มี field ใหม่ใน save, ไม่เรียกฟังก์ชันใน `simulation.js` / `rules.js` / `homeEvents.js` / `visitors.js`
- **ไม่สปอยล์ข้อมูลที่ซ่อน**: ไม่แสดงเจตนาของผู้มาเยือน (`benign/neutral/hostile`), ไม่บอก variant ของคนเคาะประตู (`neighbor/stranger/thief`), ไม่เฉลย night egg ว่าเป็นอะไร — ใช้ข้อความ "ตรวจไม่ชัด" แทน

---

## 2. ประสบการณ์ผู้เล่น (User Flow)

1. อยู่ที่ `WAR-ROOM ▸ OPERATIONS` ที่การ์ด CAM-01 (ภาพสดหรือกำลังเล่น CLIP)
2. เห็นข้อความสั้น ๆ มุมล่างของภาพ: **"คลิกที่คนหรือสิ่งของเพื่อวิเคราะห์"** (เฉพาะเมื่อกล้องมีสัญญาณ)
3. **คลิก/แตะ** บนCanvas:
   - ใกล้เป้าหมาย (คน, สัตว์, โรงเรือน, ถังน้ำ, โรงยาม, แปลงปลูก, ประตู) → เลือกเป้านั้นทันที
   - พื้นที่ว่าง → แสดงกรอบสแกนเล็ก ๆ + ข้อความ "ไม่พบวัตถุที่ตรวจได้ในจุดนี้" แล้วหายเองใน ~1.2 วินาที
4. เมื่อเลือกเป้าแล้วจะเห็น:
   - **กรอบสี่เหลี่ยม** รอบเป้า (มุมหนาแบบ HUD) + เส้นสแกนบาง ๆ วิ่งผ่าน (ตัดเมื่อ reduce-motion)
   - **ป้ายชื่อ** เหนือกรอบ เช่น `โรงเรือน · ปลูกอยู่ 4 แปลง`
   - **แถวคำอธิบาย** ใต้กรอบหรือใน dock ล่างภาพ 1–2 บรรทัด ( interpolate จาก state จริง)
   - **ปุ่มสิ่งที่ทำได้** สูงสุด 3 ปุ่ม + ปุ่มปิด:
     - `ไปที่ FARM` / `ไปที่ ENERGY` (สลับแท็บด้วย `setTab` เดิม)
     - `ดูการ์ดตัดสินใจ` (เฉพาะเมื่อมีผู้มาเยือนรออยู่จริง — เลื่อนไปที่การ์ด DECISION MATRIX เดิม)
     - `ปิดการวิเคราะห์ (Esc)`
   - เป้าที่ไม่มีคำสั่งอื่น (คนเดินผ่าน, ผู้สังเกตการณ์, เงาลึกลับ) → มีแค่ `ปิดการวิเคราะห์` และคำอธิบายว่าทำอะไรได้/ไม่ได้
5. การเปลี่ยนเป้า: คลิกเป้าอื่น = เปลี่ยนกรอบ; คลิกเป้าเดิมซ้ำ / คลิกว่าง / กด `Esc` = ปิดกรอบ
6. กรณีเป้าหาย: ถ้าคนในภาพเดินออกนอกจอหรือเหตุการณ์จบ → กรอบค้างที่ตำแหน่งสุดท้าย ~1 วินาที พร้อมข้อความ "เป้าหลุดจากภาพ" แล้วล้างเอง
7. กรณีกล้องไม่มีสัญญาณ (CAMERAS ปิด / blackout): คลิกแล้วไม่วิเคราะห์ แสดงข้อความ "ไม่มีสัญญาณกล้อง — วิเคราะห์ไม่ได้"
8. ระหว่างเล่น `▶ CLIP` หรือคลิปตอนผู้มาเยือนถึงประตู: วิเคราะห์จาก **เหตุการณ์ที่กำลังเล่นอยู่** (ใช้ `camEvent` ชุดเดียวกับที่วาด) ไม่ใช่เหตุการณ์สดข้างหลัง
9. ปิดแท็บ/เปลี่ยนแท็บ/เริ่มเกมใหม่/รีโหลด → สถานะการวิเคราะห์หายเอง (ไม่บันทึกลง save)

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
| `src/cameraVision.js` (ใหม่, pure, Node-safe) | `visionTargets(state, worldSeed, clockMin, ctx)` → รายการ target `{id, kind, labelKey, descKey, descParams, bbox (scene px), anchor, confidence, status, actions, selected?}`; `hitTestVision(targets, point, pad)`, `visionActionAllowed(action, state)`, `projectRect/point` | ❌ อ่าน state อย่างเดียว |
| `src/camera.js` (แก้เล็ก) | เพิ่ม pure `camViewParams(w, h, motion, t)` (คืน `{zoom, roll, panX, panY, shx, shy, tx, ty}`) + `camProject`/`camUnproject` — แยกสูตร transform ที่ `drawCctv` ใช้อยู่ให้เป็นแหล่งเดียว | ❌ ไม่แตะ schedule/motion/detect |
| `src/ui/charts.js` (แก้เล็ก) | `drawCctv` ใช้ `camViewParams` (ตัวเลข transform เดิม) + เรียก `drawVisionOverlay(ctx, w, h, vision)` หลังวาดฉาก/เหตุการณ์/egg (ก่อน DOM overlay เดิม) | ❌ paint เท่านั้น |
| `src/ui/warRoom.js` | เก็บ state โลคัล `vision` (โหมด, target ที่เลือก, transient miss) — ไม่ผูกกับ state เกม; ฟัง `click`/`pointerdown` ที่ `.cctv-wrap` (ไม่ใช่ปุ่ม); ส่งเข้า `drawCctv` ทาง `opt.vision`; เคลียร์เมื่อเปลี่ยนแท็บ/กล้องดับ/reason; ปุ่มที่วาดใน Canvas ใช้ hit-test ใน handler เดียวกัน | ❌ ไม่เขียน state |
| `src/main.js` | action ใหม่ `visionGo(tab)` / `visionCard()` / `visionClose()` — เรียก `setTab` เดิมหรือเลื่อนโฟกัสการ์ดเดิม; ไม่เรียกฟังก์ชัน sim | ❌ |
| `src/i18n.js` | key `vision.*` TH/EN (ชื่อเป้า, คำอธิบาย, ปุ่ม, ข้อความว่าง/ไม่มีสัญญาณ) | ❌ |
| `styles/components.css` | เฉพาะ `.cctv-wrap { touch-action: manipulation; cursor: crosshair; }` และ `.cctv-canvas:focus-visible` ถ้าจำเป็น; กรอบ/ปุ่มวาดใน Canvas ทั้งหมด | ❌ |
| `tests/cameraVision.test.mjs`, `scripts/qa/run-s18b.mjs`, `scripts/check.mjs` `[40]` | unit + browser QA + source guard | — |

**ทางเลือก cooperative:** ถ้าเจ้าของต้องการให้ผูกกับ container `VISION` (จะวิเคราะห์ได้เมื่อ `state.ops.containers.VISION.status === 'ACTIVE'`) ทำได้โดยเพิ่มเงื่อนไขเดียวใน `visionTargets` และแสดงสถานะ "VISION OFFLINE" — แต่ค่าตั้งต้นที่เสนอคือ **วิเคราะห์ได้เมื่อกล้องมีสัญญาณเท่านั้น** เพื่อไม่ให้เกิดผลข้างเคียงกับสมดุล/ops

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

### 4.3 Confidence / "AI" อย่างซื่อสัตย์

- วัตถุคงที่: `confidence: 1` → แสดงป้าย `OBJECT` (ไม่ต้องมี %)
- คนที่กำลังเคลื่อนไหว: `confidence = clamp(0.55 + 0.44 × camDetect(ev), 0, 1)` (เช่น detect 1 → 99%, detect 0.3 → 68%) — ตัวเลขมาจาก `camDetect` จริง ไม่สุ่ม
- night egg: `confidence` คงที่ 0.35–0.55 ตามชนิด แต่แสดงข้อความ "ตรวจไม่ชัด" และไม่เปิดเผยชนิด
- ถ้า `camEvent` ไม่มี detect (0) → ไม่มี target คนนั้น (ไม่วาดกรอบ)
- ข้อความในป้าย: `ชื่อเป้า · confidence` เฉพาะคน; วัตถุคงที่แสดง `OBJECT · OK`
- ในเอกสาร/ร้านค้า/UI ห้ามเรียกว่า "AI ตรวจจับจริง" — ใช้ชื่อ **CAM-01 VISION ASSIST** และคำอธิบาย "ระบบวิเคราะห์ภาพในเกม (Canvas 2D) จากโมเดลฉากเดียวกับกล้อง"

### 4.4 การวาด overlay (Canvas 2D ล้วน)

- **กรอบเป้า**: 4 มุมหนา 2px + เส้นขอบบาง alpha 0.35; สีตามชนิด:
  - สิ่งของ/สถานที่: `T.box` / cyan (`--cyan-2`)
  - คนทั่วไป (passerby/visitor/observer/worker): amber (`--amber-2`)
  - ผู้บุกรุก: crimson (`--crimson-2`)
  - เงาลึกลับ: steel/dim + dashed
- **เส้นสแกน**: เส้นบางวิ่งบน→ล่างในกรอบเป็นเวลา 1.2 วิ แล้วหยุด (ไม่วนตลอดเพื่อไม่ให้เปลือง CPU; reduce-motion = ไม่มี)
- **ป้ายชื่อ**: กล่องพื้นหลัง `rgba(5,11,24,0.82)` ขอบบาง มุมบนซ้ายของกรอบ; ชื่อไทย/อังกฤษตามภาษา; ตัดข้อความยาวเกินด้วย `…`; ถ้ากรอบชิดขอบบน ให้ป้ายอยู่ใต้กรอบ
- **Dock คำอธิบาย + ปุ่ม** (ล่างซ้ายของ Canvas, เหนือแถบ HUD ล่าง):
  - บรรทัดคำอธิบาย 1–2 บรรทัด (ตัดคำด้วย `measureText`)
  - ปุ่มสูง 24px ระยะห่าง 6px: `[ไปที่ FARM] [ดูการ์ดตัดสินใจ] [ปิด (Esc)]`
  - ปุ่มที่ hover/active วาดขอบสว่าง; ขนาดปุ่มต้องพอแตะ (≥ 24px สูง, กว้างตามข้อความ + 16px)
  - ถ้าพื้นที่ภาพแคบ (< 520px) ลดปุ่มเหลือเฉพาะข้อความสั้น/ไอคอน+ข้อความ
- **Hit-test ปุ่ม**: เก็บ `dockButtons[]` (screen rect + action id) ไว้ใน state โลคัลของ warRoom; `click` ตรวจปุ่มก่อน target; ถ้าไม่โดนปุ่มจึงตรวจ target
- **Accessibility**: Canvas ได้ `role="img"`/`aria-label` อัปเดตข้อความสรุปเมื่อเลือก; เพิ่ม `<div class="sr-only" aria-live="polite">` บอกชื่อเป้า/คำอธิบาย; ปุ่มแอ็กชันมี DOM คู่ที่มองไม่เห็น (`.sr-only`, focusable) หรือใช้คีย์ `1–3` / `Esc` — ทั้งหมดเพื่อให้ keyboard/screen reader ใช้ได้โดยภาพยังเป็น Canvas ล้วน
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
| `goFarm` | เปลี่ยนไปแท็บ FARM | `actions.goto('farm')` → `setTab` เดิม | ❌ (แค่ UI tab) |
| `goEnergy` | เปลี่ยนไปแท็บ ENERGY | `actions.goto('energy')` | ❌ |
| `focusCard` | เลื่อนการ์ด DECISION MATRIX เข้ามาในจอ + ไฮไลต์ขอบชั่วคราว (ไม่เปลี่ยนข้อมูล) | `element.scrollIntoView` + class ชั่วคราว; ถ้าไม่มีผู้มาเยือนจริง ปุ่มไม่แสดง | ❌ |
| `close` | ปิดกรอบ/โหมดวิเคราะห์ | state โลคัลใน `warRoom.js` | ❌ |

- **ไม่มี** ปุ่ม "ส่งคนไปจับ", "เปิดไฟ", "ยิงไซเรน", "สแกนหาเพิ่ม", "รับรางวัล", "บันทึกเบาะแส" — ทั้งหมดนี้จะไปแตะ state/สมดุล จึงตัดออกจาก v1
- ปุ่ม `goFarm`/`goEnergy` ต้องเคารพ tutorial tab lock เดิม: ถ้าแท็บเป้าหมายถูก veil อยู่ ให้ `enabled: false` + ข้อความ `vision.locked` (ไม่ฝ่า `setTab` ที่ return เงียบ)
- ระหว่างมี crisis banner หรือ modal เปิดอยู่: ผู้ใช้คลิก Canvas ไม่ได้อยู่แล้ว (banner เป็น DOM เหนือจอ/modal บัง) — ไม่ต้องมี logic พิเศษ
- ถ้าผู้ใช้กดปุ่มไปแท็บอื่น: `warRoom` ถูกลบออกจากหน้าจอ (`activeTab` เปลี่ยน) → ล้าง selection ใน `destroy`/`update` ครั้งถัดไป; กลับมา WAR-ROOM เริ่มที่ไม่มีกรอบ

---

## 6. การรับประกันว่าไม่กระทบสมดุล

1. **ไม่มี state/save ใหม่**: `state` ไม่มี field `vision*`; `SAVE_VERSION` ยัง `1`; ไม่มี `serialize/hydrate` change; รีโหลดแล้วไม่มีสถานะค้าง
2. **อ่านอย่างเดียว**: `src/cameraVision.js` import ได้แค่ค่าคงที่/ฟังก์ชัน pure จาก `camera.js` (`camEventPoint`, `camDetect`, `nightEggAt`, `activeVisitor`? — ถ้า import `visitors.js` ให้ใช้แค่ `activeVisitor` ซึ่งอ่าน state) และใช้ `homePorchLightsOn` (pure) เท่านั้น; ห้าม import `simulation.js`/`rules.js`/`cyberImpact.js`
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
- static targets: โรงเรือน/ถังน้ำ/โรงยาม/แปลงปลูก/ประตู ปรากฏเมื่อกล้องมีสัญญาณ; ไม่ปรากฏเมื่อ `cameraLive(state) === false`
- live figure: เลือกเวลาที่ `camEventAt` เป็น `visitor`/`intruder`/`observer`/`passerby` → target ตรงชนิด, `sceneRect` ขยับตาม `progress`; detect ต่ำกว่า 0.06 → ไม่มี target
- clip: ส่ง `camEvent` ของ CLIP → ตำแหน่งอิง progress ของคลิป ไม่ใช่ live
- night egg: target `obj_egg` ปรากฏช่วงเวลา egg, ป้ายเป็น uncertain, ไม่มีคำว่า eyes/lamp/figure ใน label/desc keys
- hit-test: จุดกลางถังน้ำ → `obj_tank`; จุดกลางคนที่ทับโรงเรือน → คน (พื้นที่เล็กกว่า); จุดว่าง → null; ทดสอบซ้ำหลัง `camProject/camUnproject` รอบ pan/zoom/roll ว่าจุดยังตรงเป้าเดิม
- privacy: object ของ `person_visitor` ไม่มี `intent`/`visitorId`/`trait`; object ของ `obj_egg` ไม่มี `eggKind`
- actions: ทุก action เป็น one of `goFarm|goEnergy|focusCard|close`; `focusCard` แสดงเฉพาะเมื่อ `activeVisitor(state)`; `goFarm` disabled เมื่อ tutorial ล็อกแท็บ (ใช้ `isTutorialTabLocked` หรือตรวจจาก tutorial เดิม)
- immutability: `deepEqual` state ก่อน/หลังเรียก helper; ไม่มี field ใหม่ใน state; `SAVE_VERSION === 1`
- i18n: key `vision.*` ทุกตัวมี TH/EN, ไม่มี `{param}` ค้าง, TH มีอักษรไทย, EN ไม่มีอักษรไทย (ตาม `s16d` pattern)

### 7.2 Browser QA — `scripts/qa/run-s18b.mjs` (`qa:s18b`, port 9386)

- boot save ตั้งเวลาที่มี Scheduled visitor/intruder และเปิด CAMERAS, ปิด crisis/tutorial
- เปิด WAR-ROOM ▸ OPERATIONS; ตรวจว่ามี hint; **คลิก Canvas ที่พิกัดของโรงเรือน** → มีกรอบ/ป้าย `โรงเรือน` + dock ปุ่ม `ไปที่ FARM`; screenshot `.qa/s18b-1440-greenhouse.png`
- **คลิกที่พิกัดของ figure** (คำนวณจาก `camEventPoint` + `camProject` ใน unit หรือใช้ `canvas.dataset.cam*` + helper) → เลือกคน, ป้ายเป็น `ผู้มาเยือน`/`ผู้บุกรุก`, มี/ไม่มีปุ่ม `ดูการ์ดตัดสินใจ` ตามจริง; screenshot `.qa/s18b-1440-person.png`
- กดปุ่ม `ไปที่ FARM` (hit-test พิกัดปุ่มที่วาด) → active tab เป็น `farm`; กลับ WAR-ROOM แล้วกรอบต้องหาย
- คลิกว่าง → transient miss ปรากฏแล้วหาย; กด `Esc` → ปิดกรอบ
- เปลี่ยนโหมดกล้อง (`AUTO→NIGHT VISION→PATROL`) แล้วคลิกเป้าเดิม → กรอบยังตรงกับภาพ (พิกัดที่คำนวณจาก transform ใหม่)
- กด `▶ CLIP` → วิเคราะห์เป้าในคลิปได้, ไม่มี target ของเหตุการณ์สดซ้อน
- ปิด CAMERAS relay → คลิกแล้วขึ้นข้อความไม่มีสัญญาณ ไม่มีกรอบ
- reduce-motion: ภาพ/กรอบนิ่ง (pixel hash ของ overlay ไม่เปลี่ยนใน 400ms); EN: ป้าย/ปุ่ม/คำอธิบายเป็นอังกฤษทั้งหมด; 1280×800 + 1440×900 + 1920×1080: ไม่มีหน้าเลื่อน, Dock ไม่ทับ HUD/ปุ่มกล้อง; `errors: []`
- regression: `qa:cam` ผ่าน (ภาพกล้องเดิมไม่เสีย), `qa:s16b`/`qa:s16c`/`qa:s16d` ผ่าน, `qa:layout` ผ่าน

### 7.3 Check — `scripts/check.mjs` `[40]`

- source guard: `cameraVision.js` ไม่มี `Math.random|Date.now|performance.now` ในโหมดคำนวณ, ไม่มี `state.* =`, ไม่ import `simulation/rules/events`
- `charts.js` เรียก `drawVisionOverlay` และใช้ `camViewParams` ร่วม; `warRoom.js` มี listener/`opt.vision`; `main.js` มี action `visionGo` ฯลฯ
- `sw.js` PRECACHE มี `./src/cameraVision.js`; `package.json` มี `qa:s18b`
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

## 10. คำถาม/ทางเลือกให้เจ้าของตัดสิน

1. **ชื่อและสถานะ "AI"** — แนะนำชื่อ `CAM-01 VISION ASSIST` และระบุชัดในเกมว่าเป็น "การวิเคราะห์ภาพในเกม" ไม่ใช่ AI จริง; ถ้าต้องการคำว่า AI ในชื่อ เช่น `AI VISION` ทำได้ แต่ต้องยอมรับว่ามันไม่ใช่โมเดลจริง (ไม่มีการประมวลผลภาพ)
2. **ขอบเขตปุ่ม** — แนะนำ v1 มีแค่ดูข้อมูล/ไปแท็บ/ดูการ์ด/ปิด (ไม่แตะสมดุล); ถ้าต้องการปุ่มที่มีผลจริง เช่น "ส่งคนไปตรวจรั้ว" จะกลายเป็นฟีเจอร์เกมplayใหม่ ต้องมี sprint แยก + balance probe
3. **ผูกกับ container VISION ไหม** — แนะนำไม่ผูก (วิเคราะห์ได้ทุกเมื่อที่กล้องมีสัญญาณ) เพื่อไม่เพิ่มเงื่อนไขกับ ops; ถ้าต้องการสมจริง ค่อยเพิ่ม condition `ops.containers.VISION.status === 'ACTIVE'`
4. **ตำแหน่ง Dock** — แนะนำ dock ล่างซ้ายใน Canvas + ปุ่มสูง 24px; ทางเลือกคือแถบ DOM ใต้ Canvas (อ่านง่ายกว่าแต่ไม่ใช่ Canvas ล้วน) — ข้อเสนอหลักยังเป็น Canvas ล้วน
5. **การเปิดวิเคราะห์** — แนะนำ "คลิกที่Canvas = เลือกทันที" (ไม่ต้องมีปุ่มเปิดโหมด); ถ้าต้องการปุ่ม `🔍 ANALYZE` แยกก่อนแล้วค่อยคลิกเป้า เพิ่ม 1 ขั้นแต่ลดการคลิกพลาดได้

> อนุมัติข้อ 1–4 แล้วเริ่ม S18b-1 ได้ทันที; หากต้องการแค่ดีไซน์ก่อน เอกสารนี้คือจุดส่งต่อ
