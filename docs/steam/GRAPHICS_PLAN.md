# GRAPHICS_PLAN — แผนพัฒนากราฟิกให้ "ล้ำ" (S9–S14)

> เป้าหมาย: ทำให้ **OUTPOST 90** (ผ่านหน้าจอ Sovereign Origin OS) ดูเป็นศูนย์บัญชาการดิจิทัลระดับพรีเมียมบน Steam
> โดยยังคงข้อจำกัดของ repo: vanilla HTML/CSS/JS, zero-dep, zero-raster ใน runtime, offline-first, CSP `'self'`, เล่นได้ที่ 1280×800–1920×1080 และ **ไม่แตะ logic / สมดุล / state**
> เอกสารที่เกี่ยวข้อง: `docs/steam/STEAM_PLAN.md` (แผนร้านค้า M0–M5), `QUEUE.md` (คิวงาน), `DEVLOG.md`

---

## 1. เกมแนวนี้ "ล้ำ" แบบไหน

OUTPOST 90 (ผ่านหน้าจอ Sovereign Origin OS) เป็นเกม **survival management ผ่านหน้าจอ OS ของระบบจริง** (diegetic OS simulation) — ผู้เล่นไม่ได้ดูตัวละครเดิน แต่ดู *ระบบ* ทำงานผ่านแดชบอร์ด
ดังนั้นความล้ำที่เหมาะกับแนวนี้ไม่ใช่โมเดล 3D คนสมจริง แต่คือ **"ศูนย์บัญชาการ Sci-Fi ที่มีชีวิต"** ซึ่งขายภาพได้จาก screenshot เดียว:

1. **Depth (มีมิติ)** — ทุกหน้าจอมีเลเยอร์หน้า/กลาง/หลัง: การ์ดลอยเหนือฉากหลัง holographic, เงา/แสงบอกระยะ, parallax เบา ๆ ตามเมาส์
2. **Motion with meaning (ขยับเพราะมีเหตุ)** — animation ทุกตัวต้องผูกกับค่าจริง (ไฟไหลตามวัตต์จริง, pulse ตาม verdict จริง, แจ้งเตือนกระพริบตาม severity จริง) ไม่ใช่ของประดับ
3. **Data drama (ข้อมูลเป็นพระเอก)** — กราฟ/เกจ/แผนภาพการไหลของพลังงานต้อง "สวยจนอยากแคปหน้าจอ": เส้นเรืองแสง, หัวเส้นวิ่ง, พื้นที่ไล่สี, ตัวเลขไหลตามจริง
4. **One hero view per tab** — แต่ละแท็บมี "ภาพจำ" หนึ่งอย่าง: COMMAND = กราฟ 24 ชม. + แผนภาพพลังงาน, WAR-ROOM = กล้อง CAM-01, CYBER = Sentinel Grid + อุโมงค์ 3D (S8), ENERGY = power-flow, LIFE = operator dashboard
5. **Cinematic identity (แบรนด์)** — boot sequence, โลโก้, ตัวอักษร, จังหวะเสียง/ภาพ ที่จำได้ว่าเป็นเกมนี้
6. **Readability first** — ล้ำแต่ต้องอ่านง่าย: contrast ผ่าน, ตัวเลข tabular, ไม่รก, เคารพ `prefers-reduced-motion` + ตั้งค่า REDUCE MOTION ในเกม

**Reference vibe (ไม่ลอก):** หน้าจอควบคุมสถานีอวกาศ/ศูนย์ข้อมูล sci-fi ในภาพยนตร์ — พื้นหลังดำลึก, เส้น cyan/emerald เรืองแสง, grid perspective, HUD มุมตัด, glassmorphism บาง ๆ

**ข้อห้าม:** ไม่เพิ่ม dependency, ไม่ใช้ภาพ raster ใน runtime, ไม่ใช้ WebGL เว้นแต่พิสูจน์ว่าจำเป็น (ดู S14), ไม่เปลี่ยน layout หลัก/สมดุล/state, ทุกสปรินต์ต้องมี QA ตรวจซ้ำได้ + ผ่าน `qa:layout` 3 ขนาด

---

## 2. สปรินต์ที่เสนอ (ลำดับที่แนะนำ)

### S9 — Motion System ("Holographic OS")
- **ทำอะไร:** ชุด motion tokens กลาง (`--m-fast 120ms`, `--m-base 220ms`, `--m-slow 420ms`, easing เดียวกัน) + คลาส transition ของแท็บ/การ์ด/ปุ่ม; ตัวเลข KPI เคานต์ขึ้นเมื่อเปลี่ยนค่า; กราฟวาดเส้นจากซ้าย (draw-in) ครั้งแรกที่เห็น; progress bar/เกจไหลนุ่ม; alert/toast เข้า–ออกมีจังหวะ; ชาร์ต/hover crosshair นุ่ม; CRT scan sweep เบาเฉพาะหัวข้อสำคัญ
- **เทคนิค:** CSS transforms/opacity เท่านั้น (ไม่ขยับ layout), `requestAnimationFrame` เลขเคานต์ผูกกับ state จริง
- **DoD:** motion token ถูกใช้ทุก animation, `reduceMotion` = ไม่มี animation (trivial duration), `qa:layout` docOK ทุกขนาด, `npm test`/`check` เขียว, QA ใหม่ `qa:motion` ตรวจว่าเลข/graph เปลี่ยนตาม state จริงและ motion ปิดได้
- **ความเสี่ยง:** ต่ำ; ระวัง layout shift และ CPU บนเครื่องต่ำ → จำกัด animation พร้อมกัน ≤ ~20 องค์ประกอบ

### S10 — CAM-01 Layered World (hero view ของ WAR-ROOM) ⭐ ผลกระทบภาพสูงสุด
- **ทำอะไร:** อัปเกรด `src/ui/charts.js` (CAM-01) จากภาพ 2D แบนเป็น **ฉาก pseudo-3D หลายชั้น**: ท้องฟ้า gradient ไล่ตามเวลาจริง + ดาว/เมฆ, เทือกเขาชั้นไกลมีหมอก depth fog, โรงเรือน/แปลงผัก/รั้ว/ถังน้ำหลายระยะ, เงาเคลื่อนตามดวงอาทิตย์, ฝน/สายฟ้า/หมอกตามอากาศจริง, light shafts จากดวงอาทิตย์, โหมด DAYLIGHT / NIGHT VISION / THERMAL (สลับตามสถานะหรือปุ่ม) พร้อม bloom/scanline/noise เบา ๆ; เป้าหมาย/คนงานเคลื่อนที่แบบ deterministic ตาม event จริง
- **เทคนิค:** Canvas 2D multi-layer + parallax ตามเวลา, offscreen layer cache (วาดเทือกเขา/พื้นหลังครั้งเดียว), palette จาก `tokens.css` (Canvas Theme Bridge) — ยัง zero-raster
- **DoD:** 30fps step คงที่, frame time < ~6ms ที่ 1440×900 (วัดใน QA), 3 โหมดถ่าย screenshot ได้, QA `qa:cam` ตรวจว่าเวลา/อากาศ/วิกฤตเปลี่ยนภาพจริง, `qa:layout` ไม่ล้น, reduce-motion = ฉากนิ่ง
- **ความเสี่ยง:** กลาง–สูง (งานวาดเยอะ) → แยก cache + วาดเฉพาะเมื่อ visible; ถ้าเกินเวลา ตัดโหมด THERMAL ไป S10b

- **สถานะ S10 ✅ + S45 (2026-12-25):** ส่งมอบ S10 (`qa:cam` 13/13) และต่อยอด S45 — `paintCamStatic` ใน `src/ui/charts.js`: ภูเขา 3 ชั้นผสมหมอก, แถวต้นไม้/ต้นตาล, พื้นดิน+แปลงผักมีต้นพืช, ถนนร่องล้อ, เรือนกระจก/ถังน้ำ/โรงยามมีปริมาตรและเงา, กรอบหน้าฉากหญ้าดำ; Canvas 2D ล้วน (ไม่มี WebGL/raster), frame avg 1.36–2.34 ms / max 1.52–2.65 ms, `qa:layout` 18/18, ภาพ `.qa/s45/*`

### S11 — Data-viz Depth (กราฟ/เกจ/แผนภาพการไหล) ✅ (2026-12-19, `feat(s11)`)
- **ทำอะไร:** (1) กราฟ 24 ชม.: พื้นที่ไล่สีใต้เส้น, เส้นเรืองแสง, จุดหัวเส้น pulsing, crosshair ตามเมาส์แสดงค่าจริง, แถบเหตุการณ์ (crisis/blackout) เป็น marker บนแกนเวลา (2) **Power-flow diagram** แท็บ ENERGY: solar → charge controller → battery → loads → grid เป็นแผนภาพโหนด/เส้นที่ animated particles วิ่งตามค่ากำลัง Watt จริง (ทิศทาง/ความเร็ว/สีตามสถานะ) (3) เกจแบบวงโค้ง (arc gauge) สำหรับ SOC/RUNWAY/STRESS ในหน้า COMMAND/LIFE — วาดด้วย Canvas2D/SVG, ตัวเลขtabular
- **เทคนิค:** Canvas2D + SVG, ค่าทั้งหมดจาก state
- **DoD:** ตัวเลขในภาพ = ตัวเลขใน state (QA เทียบ), reduce-motion หยุด particles, layout 3 ขนาดผ่าน, screenshot อย่างน้อย 3 ภาพ
- **ความเสี่ยง:** กลาง; การคำนวณพลังงานต้องใช้ค่าที่มีอยู่ (ห้ามเพิ่ม state ใหม่ ถ้าจำเป็นให้ derive จากของเดิม)
- **สถานะ ✅ (2026-12-19, `feat(s11)`):** ส่งมอบแล้ว — `src/ui/dataviz.js` (`glowStroke`, `chartMarkers` จาก crisis/blackout จริง, hover crosshair + tooltip ตาม sample จริง, `flowEdges`/`drawPowerFlow` particles ตาม Watt จริง + reduce-motion นิ่ง, `drawArcGauge` SVG 270° สำหรับ RUNWAY/SOC/STRESS), `energy.js` overlay `flow-canvas` บน SVG เดิม + `frame()` เฉพาะแท็บ ENERGY, `qa:dataviz` 26/26 (`errors: []`), `check` 354/354, sim เลขเดิม; ภาพ `.qa/dataviz-*.png` (รวม 1280×800 และ 1920×1080)

### S12 — Holographic Command (theme overhaul ทั้งเกม) ✅ (2026-12-19, `feat(s12)`)
- **ทำอะไร:** ยกระดับภาพรวมทั้งเกมให้เป็น "ศูนย์บัญชาการ holographic" ตามที่ผู้ใช้ขอให้ล้ำกว่าเดิมชัดเจน: (1) พาเลต deep-space navy glass + สีสถานะนีออน (cyan/emerald/amber/crimson/violet) + เงาเรืองแสง + radius 10/6px ใน `styles/tokens.css` โดยคงชื่อ token เดิมและอัปเดต `--chart-*`/`--cam-*` (2) เลเยอร์ `styles/holo.css` แบบ CSS gradient/shadow ล้วน: backdrop ออโรรา + ดาว + orbital grid, perspective deck grid, CRT scanline/vignette overlay, topbar/rail/bottombar กระจกเบลอพร้อมเส้นไฟวิ่ง, สีประจำแท็บ 6 สี (rail + stage corner brackets), การ์ดกระจกขอบ gradient + HUD corner brackets + หัวการ์ดออโรรา, KPI hero tiles, ปุ่ม/chip/toggle/แถบ/rule editor/ตาราง/กราฟ/แผนภาพ ENERGY/แจ้งเตือน/modals/toasts แบบนีออน, boot overlay แบบ cinematic (grid pulse + sweep line + halo spinner + gradient title) (3) คืนรูปการ์ด CYBER DEFENSE แบบมุมตัด (angular HUD) ไม่ให้ทับด้วยการ์ดมน (4) reduce-motion (OS + ในเกม) หยุด animation ใหม่ทั้งหมด
- **เทคนิค:** CSS paint-only ทั้งหมด (ไม่มี `url()`, ไม่มี raster/ฟอนต์/ไลบรารีภายนอก), token refresh + override layer โหลดหลัง `fx.css`; ไม่แตะ layout/โครงสร้าง DOM/logic/สมดุล/state/save schema
- **DoD:** `qa:holo` ตรวจ computed styles จริง (glass, gradient border, rail accent 6 สี, stage bracket tint ตามแท็บ, KPI, ปุ่ม/แผนภาพ ENERGY, CCTV/crisis banner, modal, CYBER angular preserved, boot overlay), reduce-motion หยุด `body::before`/`#app::before`/`#topbar::after`/`#boot::before/after`, ทุกแท็บพอดี 1440×900 / 1920×1080 / 1280×800, save ไม่เปลี่ยน, `errors: []`; ภาพหน้าจอ `.qa/holo-*.png` ตรวจด้วยตา
- **ความเสี่ยง:** ต่ำ–กลาง; CSS override อาจกระทบ layout/contrast หรือทับสไตล์ cyber → คุมด้วย `qa:layout` + `qa:holo` + `qa:cyber*` + ตรวจภาพจริง
- **สถานะ ✅ (2026-12-19, `feat(s12)`):** ส่งมอบแล้ว — `styles/holo.css` (ใหม่), `styles/tokens.css` (Holographic Command palette), `index.html` link หลัง `fx.css`, `sw.js` PRECACHE 50, `package.json` `qa:holo`, `scripts/qa/run-holo.mjs` 25 checks (`errors: []`), `scripts/check.mjs` ส่วน `[19]`; แก้บั๊ก rendering S8 (`src/ui/cyberDepth.js` ล้าง in-flight verdict pulses ทันทีเมื่อ reduce-motion เปิด เพื่อให้เฟรมนิ่งจริง); `qa:holo` 25/25 · `check` 371/371 · sim เลขเดิม · `qa:layout` 18/18 · regression เขียวทั้งหมด; ภาพ `.qa/holo-*.png` (1440/1920/1280 ทุกแท็บ, about, cyber, boot, reduced)

### S13 — Cinematic Boot + Title Screen (เดิมเป็น S12 ในแผนแรก — เลื่อนหลังเพิ่ม S12 Holographic Command) ✅ (2026-12-19, `feat(s13)`)
- **ทำอะไร:** boot sequence ~1.5–2.5 วินาที (ข้ามได้ด้วยคลิก/ปุ่ม): โลโก้ SVG วาดเส้น, grid sweep, บรรทัด system-check วิ่ง, ตัวอักษรโหลด, เสียง synth สั้น; หน้า Title/New Game overlay (เมื่อเปิดเกมครั้งแรกหรือกดเมนู): ฉากหลังเป็น silhouette ของ compound + แสงเรือง + ชื่อเกม + ปุ่ม NEW GAME / CONTINUE / SETTINGS
- **เทคนิค:** CSS/Canvas2D + SVG, ทำงานคู่กับ boot เดิม (ไม่เพิ่มเวลาโหลดจริง), เคารพ reduce-motion (ข้ามไปเลย)
- **DoD:** boot จบ < 2.5 วิ และข้ามได้, QA ตรวจว่าไม่บล็อกการเริ่มเกม, `qa:s2` (PWA offline) ยังผ่าน, screenshot 2 ภาพ (boot/title)
- **ความเสี่ยง:** กลาง; ระวัง boot ค้างระหว่าง QA → ต้องมี timeout/ข้ามอัตโนมัติ
- **สถานะ ✅ (2026-12-19, `feat(s13)`):** ส่งมอบแล้ว — `src/ui/bootIntro.js` (boot 1.65 วิ, 5 บรรทัด TH/EN, ข้ามได้ทุก input, reduce-motion ข้ามทันที, hard cap กันค้าง), `src/ui/title.js` + `styles/title.css` (`#title` gate z-150: silhouette compound วาดเส้น, ชื่อเกม gradient, NEW GAME / CONTINUE / SETTINGS inline + TH/EN/mute/reduce-motion), `index.html`, `src/main.js` (`?title=1/0`, pause loop ระหว่าง gate, Esc resume, Toast Incident Zero รอหลัง gate), `src/ui/shell.js` ปุ่ม home/title, `src/audio.js` chime `'boot'`, `src/i18n.js`, `sw.js` PRECACHE 53, `tests/intro.test.mjs` 5, `scripts/check.mjs` `[20]` (404/404), `scripts/qa/run-title.mjs` 23/23 (`errors: []`); `qa:s2` offline 59/59, layout 3 ขนาด, save ไม่เปลี่ยน; ภาพ `.qa/title-*.png`

### S14 — Steam Store Kit & Trailer Pipeline (ต้องใช้เครื่องมือ/บัญชีภายนอกบางส่วน · เดิมเป็น S13)
- **ทำอะไร:** (1) `scripts/qa/shots.mjs` ถ่าย screenshot 1920×1080 ชุดขายร้านค้าแบบ deterministic (ตั้ง state/เวลา/วิกฤตผ่าน seed/flag เฉพาะ QA โดยไม่แตะ logic): ≥5 ภาพ (COMMAND, ENERGY flow, WAR-ROOM CAM, CYBER DEFENSE, Incident Zero) + ภาพประกอบ/แคปชัน (2) Capsule/Logo/Icon master เป็น SVG แล้ว export PNG (สคริปต์ render) — commit เฉพาะไฟล์ store ใน `docs/steam/store/` (ไม่เข้า runtime) (3) Trailer 60–90 วิ: บันทึกวิดีโอ gameplay (มี recording tool อยู่แล้ว) + title cards + music/synth (4) ข้อความร้าน TH/EN, Coming Soon ≥2 สัปดาห์, Content Survey, Privacy URL
- **DoD:** ไฟล์ครบตาม Steam checklist (`docs/STEAM_LAUNCH_CHECKLIST.md`), capsule ผ่านขนาด Steam, trailer มีไฟล์ + storyboard, screenshots ตรงกับเกมจริง
- **ความเสี่ยง:** ต้องใช้บัญชี Steamworks + เครื่องมือตัดต่อ/ออกแบบ; งานนอกโค้ดเกม
- **สถานะ ◐ (2026-12-20, `feat(s14)` + `docs(s14)`):** ทำได้แล้ว — capsule/logo/icon 12 ชิ้น (`scripts/store/art.mjs` → `docs/steam/store/svg/*.svg` master + `npm run store:assets` เรนเดอร์ 12/12), screenshot 10 ภาพ 1920×1080 จากเกมจริง (`scripts/qa/store-state.mjs` + `shots.mjs`, `npm run qa:shots` 10/10, `errors: []`), `privacy.html` + `PRIVACY_URL`/About link, `docs/steam/store/README.md`, ข้อความร้าน TH/EN + trailer storyboard (`docs/steam/store/STORE_PAGE.md`); คงค้าง: อัด/ตัดต่อ trailer จริง + ตรวจข้อความกับเจ้าของ + ขั้นตอน Steamworks/Coming Soon; `check` `[23]` = 505/505

### S15 (ทางเลือก / หลัง S9–S13) — WebGL Vector Backdrop
- shader เบา ๆ สำหรับพื้นหลังหน้า Title/Cyber (wave/grid glow) เฉพาะเมื่อ S9–S13 เสร็จและมีตัววัด performance ยืนยัน; **ไม่แนะนำตอนนี้** เพราะเสี่ยง driver/headless QA + เพิ่มความซับซ้อนโดยไม่จำเป็น — Canvas2D pseudo-3D พอแล้วสำหรับสไตล์นี้

---

## 3. ลำดับและเหตุผล

| ลำดับ | สปรินต์ | ผลต่อ screenshot/Steam | แรง | ความเสี่ยง |
|---|---|---|---|---|
| 1 | S9 Motion System | ปานกลาง (ทำให้ทุกจอ "มีชีวิต") | ต่ำ | ต่ำ |
| 2 | S10 CAM-01 Layered World | สูงมาก (ภาพจำของเกม) | สูง | กลาง–สูง |
| 3 | S11 Data-viz Depth ✅ | สูง (พลังงาน/กราฟ คือหัวใจ management sim) | กลาง | กลาง |
| 4 | S12 Holographic Command ✅ | สูงมาก (เปลี่ยนภาพรวมทั้งเกมเป็น deep-space glass + neon HUD) | กลาง | ต่ำ–กลาง |
| 5 | S13 Cinematic Boot/Title ✅ | สูง (ความประทับใจแรก) | กลาง | กลาง |
| 6 | S14 Store Kit & Trailer ◐ (capsule/screenshot/privacy ✅) | สูงสุดต่อยอดขาย | กลาง (นอกโค้ด) | ภายนอก |
| (opt) | S15 WebGL backdrop | ต่ำ–กลาง | สูง | สูง |

**ข้อแนะนำ:** S9 → S10 → S11 → S12 → S13 ส่งมอบแล้ว 2026-12-19 (จบแผนกราฟิกฝั่งเกม); ขั้นถัดไปคือตรวจเกม/ภาพรวมรอบสุดท้าย; S14 (Store Kit & Trailer) ต้องมีบัญชี Steamworks และศิลป์หลัก (capsule) — บางส่วนทำล่วงหน้าได้ แต่ผู้ใช้สั่งพักงานร้านค้า/แพ็กเกจจนกว่าเกมและกราฟิกจะเสร็จ

---

## 4. เกณฑ์ตรวจรับร่วม (ทุกสปรินต์กราฟิก)
- `npm test`, `npm run check`, `npm run sim` ผ่าน และ **เลข sim ไม่เปลี่ยน** (ไม่แตะสมดุล)
- `npm run qa:layout` 18/18 `docOK=true` ที่ 1440×900 / 1920×1080 / 1280×800
- QA เฉพาะสปรินต์ผ่าน + `errors: []`
- `reduceMotion` (ระบบ + ในเกม) ปิด animation ทั้งหมด
- ภาพหน้าจอจริงจาก CDP ถูกตรวจด้วยตา (screenshot) ก่อนปิดงาน
- อัปเดต `QUEUE.md`, `STATUS.md`, `DEVLOG.md` + commit + push ตามกฎ

## 5. สิ่งที่ "ไม่ทำ" ในแผนนี้
- ไม่เปลี่ยนสไตล์เป็น realistic 3D / ไม่มีตัวละคร 3D เดิน (นอก scope 1.0 ตาม `GOALS.md`)
- ไม่เพิ่มไลบรารี/ฟอนต์ภายนอก/ภาพ raster ใน runtime
- ไม่เปลี่ยน layout หลัก, ไม่เปลี่ยน logic/สมดุล/state/save
- ไม่ทำ WebGL จนกว่า S9–S13 จะจบและผ่านตัววัด performance
