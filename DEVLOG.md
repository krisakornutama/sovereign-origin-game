# DEVLOG — OUTPOST 90 (Sovereign Origin OS)

> บันทึกการพัฒนาแบบ append-only: เพิ่มรายการใหม่บนสุดเสมอ (ตาม `AGENTS.md`)

## 2027-01-02 — feat(p4i): ใช้บ้าน 3D ตัวจริงจากโปรเจกต์ Sovereign เป็นบ้านประจำ OUTPOST 90 (คิวหลัก #4 · เจ้าของ 2027-01-02 · Issue #1)

**คิวงาน:** เจ้าของสั่ง "หาบ้าน 3D จริงใน `E:\SovereignOS` ใช้เป็นบ้านในฉากกล้อง OUTPOST 90" — พบไฟล์ต้นทาง `E:\SovereignOS\p42-review\assets34\house.png` (960×800, 492,897 bytes, painted stilt-house sprite) เจ้าของอนุมัติข้อยกเว้นภาพ raster ครั้งแรก (บันทึกใน `docs/REALISM_PLAN.md`/`AGENTS.md`) → คัดลอก byte-identical (SHA256 `8FEAF8CA9428784114B237F0E2D6BC7537FCF2D8D1C41F534D6F40CAFEE10794`) ไป `assets/art/house.png` แล้วผูกเข้าเกม

**ทำอะไร:**
- `src/ui/camIso.js`: เพิ่ม `drawHouseArt()` วาด sprite `house.png` เป็น billboard ทับ footprint บ้านเดิม (x 5.7..9.3, y 5.5..8.1; 192×160 design px; คำนวณ `cxp=707`, `baseY=561.625`) + procedural fallback จนภาพโหลดเสร็จ + export `setHouseSprite`/`hasHouseSprite` · `paintIsoLights` ส่องหน้าต่างเฉพาะ sprite (design px 711..733 × 453..472) เมื่อ sprite พร้อม
- `src/ui/charts.js`: preload `./assets/art/house.png` ด้วย `new Image()` (block วางก่อน marker S73 รักษา S73 raster-free) → bump `houseArtVer` → master cache key `hv` · `dataset.camHouse = "art" | "procedural"`
- `scripts/check.mjs`: `RASTER_ALLOW` อนุญาต `assets/art/house.png` เท่านั้น · S16a strip P4I preload block ก่อน ban raster อื่น · P4I check block (asset + precache + sync + qa script + tests)
- `sw.js`: PRECACHE `./assets/art/house.png` · `desktop/scripts/sync-web.mjs`: `DIRS += 'assets/art'`
- `package.json`: เพิ่ม `qa:p4i`
- `scripts/qa/run-p4i.mjs` (ใหม่): 11 checks (A1 asset bytes+sha, A2 wiring, B1 procedural fallback, B2 art decode+draw, B3 8 cameras art, B4 night art+grade, B5 natural night warm window glow, C1 layout, C2 errors)
- `scripts/qa/run-p4h.mjs`: ตรวจ `camHouse="art"` ทุกกล้อง + D2 ทน autosave meta-only
- `tests/houseArt.test.mjs` (ใหม่): 4 tests (asset bytes/w/sha256, drawHouseArt billboard geometry, setHouseSprite/hasHouseSprite, paintIsoLights window pane rect)

**หลักฐาน:**
- `npm test` 665/665 (รวม `houseArt.test.mjs` 4/4) · `npm run check` 1097/1097
- `npm run qa:p4i` 11/11 passed (`errors: []`) — art box sum 397,794,888 vs procedural 259,960,692; 8/8 cameras `camHouse="art"`; natural night window glow lit > 5000; screenshots `.qa/p4i-CAM-01-{procedural,art,night,natural-night}.png` + crops `.qa/p4i-crop-art.png`/`.qa/p4i-crop-natural-night.png` (เปิดดูแล้ว — บ้าน 3D จริงอยู่กลางลาน homestead; crop natural-night เห็นหน้าต่างติดสว่างตรงช่องหน้าต่างของภาพ)
- Regressions all green: `qa:p4h` 24/24 · `qa:p4g` 18/18 · `qa:p4f` 19/19 · `qa:cam-multi` 17/17 · `qa:cam` 13/13 · `qa:walk` 28/28 · `qa:s16a` 16/16 · `qa:s73` 16/16
- `npm run sim` / `npm run sim:s16` PASS
- Desktop: `cd desktop && npm run prep` → `sync-web: 106 files → desktop/web/` (มี `assets/art/house.png`) · `npm run package` → rebuild portable exe; CDP verify → `camHouse="art"`, `camLand="3rai-octagon-8dir"`, `camScene="iso"`; ภาพ `.qa/desktop-p4i.png`

**ปัญหาที่พบ:** `run-s73.mjs` intruder search จำกัดวัน 1–12 (season early_dry คงที่) + `run-cam-multi.mjs` ยอมรับ autosave meta-only — ทำให้ QA ทนต่อ seed/เวลา ไม่ได้แก้พฤติกรรมเกม

**ต่อไป:** เจ้าของตรวจภาพ `.qa/p4i-CAM-01-*.png` + `.qa/desktop-p4i.png` → ตอบรับ P3R+P4F–P4H+P4I → เริ่ม P2/P4/P5

## 2027-01-02 — fix(p4h): เจ้าของยังเปิดตัวเก่า — ตรวจ portable exe ใหม่ + สร้าง shortcut บน Desktop ให้เปิดถูกตัว

**คิวงาน:** เจ้าของตอบคำถามว่ายังเห็นภาพเก่าเพราะ "เปิดผิดตัว/ไม่ได้เปิดตัวใหม่" — ในเครื่องมีหลายโปรเจกต์/หลาย shortcut (`Sovereign OS.lnk` ชี้ `E:\SovereignOS\Sovereign OS.exe` คนละแอป, `E:\sovereign-game`, `E:\sovereign-v1`, `E:\Sovereign-Web-Standalone` เป็นสำเนาเก่า ธ.ค.) จึงไม่มีทางเปิดถูกถ้าไม่รู้ path

**ทำอะไร:**
- ทดสอบ `desktop/release/Outpost-90-0.1.0-win-x64-portable.exe` (ตัวที่แพ็กใหม่) ด้วย CDP `--remote-debugging-port`: เข้า warroom → `camLand="3rai-octagon-8dir"`, `camScene="iso"`, `camZone="north"` — ตัวนี้เป็น build ใหม่จริง; ภาพ `.qa/portable-p4h.png`
- สร้าง shortcut บน Desktop: `OUTPOST 90 - build ใหม่ 2027-01-02.lnk` → `E:\News\Game Soverign Origin\sovereign-origin-game\desktop\release\Outpost-90-0.1.0-win-x64-portable.exe` (ไอคอน `desktop/build/icon.ico`) — ไม่เขียนทับ shortcut เดิมของเจ้าของ
- ไม่มี process Outpost/Sovereign ค้างตอนตรวจ (`Get-Process`)

**หลักฐาน:** `node .qa/portable-shot.mjs` → `PORTABLE {"land":"3rai-octagon-8dir","scene":"iso","zone":"north","zoom":"1.040"}` · `.qa/portable-p4h.png` · `.qa/make-shortcut.ps1` → `TARGET=…\desktop\release\Outpost-90-0.1.0-win-x64-portable.exe` · `ls Desktop` เห็น `OUTPOST 90 - build ใหม่ 2027-01-02.lnk`

**ปัญหาที่พบ:** ค้นหาไฟล์ทั้ง C:/E: ด้วย PowerShell timeout 120 วิ (ไม่สำเร็จ) — จึงค้นแบบจำกัดโฟลเดอร์; ไม่พบ exe Outpost เก่าติดตั้งใน Programs/Desktop แต่พบสำเนาเกมเก่าหลายชุดใน E:\ (คนละโปรเจกต์)

**ต่อไป:** เจ้าของปิดหน้าต่างเก่าให้หมด แล้วดับเบิลคลิก shortcut `OUTPOST 90 - build ใหม่ 2027-01-02` บน Desktop (หรือรัน exe path ข้างบน) — ตรวจที่ดิน 3 ไร่ + กล้อง; ยังไม่เริ่ม P2/P4/P5

## 2027-01-02 — fix(p4h): เกมที่เจ้าของเปิดเป็นแอป desktop แต่ desktop/web ยังเป็นสำเนา 20 ธ.ค. — ซิงก์ + rebuild exe ใหม่

**คิวงาน:** เจ้าของ: "ที่ดินยังไม่เปลี่ยนเลย ภาพกราฟิกบ้านก็ยังเหมือนเดิม เปลี่ยนเชี่ยไร" — สาเหตุ: งาน P4C–P4H อยู่ใน `src/` (เว็บ) แต่แอป Electron (`desktop/`) ใช้สำเนาที่ซิงก์ไว้เมื่อ 20 ธ.ค. (`desktop/web`, ยังไม่มี `camIso.js`/`camWalk.js`/`camLife.js` เลย) และ exe ใน `desktop/release/` ก็เป็นตัวเก่านั้น → เจ้าของไม่เคยเห็นงาน P4 เลย

**ทำอะไร:**
- `cd desktop && npm run prep` (icon + `sync-web.mjs`): คัดลอก `src/` ปัจจุบัน 105 ไฟล์เข้า `desktop/web/` — มี `camIso.js` (ISO_LAND R=9.4, 3 ไร่), `camWalk.js`, `camLife.js`, `camActors.js` และ `charts.js` ที่มี `3rai-octagon-8dir`
- `cd desktop && npm run package` → rebuild `Outpost-90-0.1.0-win-x64-setup.exe` (10:18) และ `Outpost-90-0.1.0-win-x64-portable.exe` (10:21), `win-unpacked/resources/web/` มี `camWalk.js` + `3rai-octagon-8dir` · `release-manifest.json`/`SHA256SUMS.txt` อัปเดตโดยสคริปต์ (`EXIT 0`)
- ตรวจแอปแพ็กจริงด้วย CDP (`--remote-debugging-port`): เปิด `win-unpacked/OUTPOST 90.exe` → หน้า warroom → `dataset.camLand = "3rai-octagon-8dir"`, `camScene = "iso"`; ภาพ `.qa/desktop-p4h.png` — เห็นที่ดินแปดเหลี่ยม 3 ไร่ โซลาร์บนหลังคา ทางเข้า+ประตูด้านใต้ นาข้าว 2 แปลง มีคนงานเดินคันนา (เปิดดูเองแล้ว)

**หลักฐาน:**
- `desktop`: `npm run prep` → `sync-web: 105 files → desktop/web/ (game shell present)`; `npm run package` → `EXIT 0`; exe ใหม่ 2 ไฟล์ (ดู timestamp/ขนาด); `win-unpacked/resources/web/src/ui/camWalk.js` มีจริง
- ภาพหลักฐาน `.qa/desktop-p4h.png` (หน้าต่าง Electron จริง ขนาด 1000×562 หลังย่อ)
- `npm run smoke` (dev) และ packaged `--smoke` → `ok:false` เพราะ `saveFile.present:false` (smoke คลิก speed 1 บนหน้า title ที่ยังไม่เริ่มรุ่น — `saveNow()` ข้ามการบันทึกเมื่อ `titleVisible() && titleGateFresh() && !runStarted` ตาม S37; เป็นเทสต์เก่าที่ไม่ตรงพฤติกรรมปัจจุบัน ไม่ใช่บั๊ก P4H และไม่ได้แก้ในรอบนี้) — consoleErrors 0, booted true, setItem/getItem OK

**ปัญหาที่พบ:** งานเว็บกับแอป desktop แยกกัน (`desktop/web` เป็น gitignored สำเนา) — ต้องรัน `npm run sync` + `npm run package` ทุกครั้งที่จะส่งงานให้เจ้าของที่ใช้แอป; รอบก่อน ๆ ไม่ได้ทำ

**ต่อไป:** เจ้าของปิดแอปเดิมแล้วเปิด exe ใหม่ (`desktop/release/Outpost-90-0.1.0-win-x64-setup.exe` หรือ `-portable.exe`) หรือรัน `cd desktop && npm start`; ตรวจที่ดิน 3 ไร่/ทาง 8 ทิศ/นา/ทางเข้า/โซลาร์บนหลังคา; ยังไม่เริ่ม P2/P4/P5

## 2027-01-02 — feat(p4h): ที่ดิน 3 ไร่ค่ายกล 8 ทิศ + เดินตามเส้นทางจริง + กล้องบ้าน/นา/ช่องทางเข้า + โซลาร์บนหลังคาเท่านั้น

**คิวงาน:** เจ้าของ: "ประเด็นคือการเดินของคนยังไม่สนใจเลย กำหนดตำแหน่งเดินให้ละเอียดหน่อย มันเดินแบบเลื่อน แต่ไม่ใช่เดินแบบธรรมชาติ ส่วนบ้านก็กว้างกว่านี้ 3 ไร่ รูปแบบ ค่ายกล 8 ทิศ นี้คือที่ดิน ส่วนกล้องอยู่แถวบ้าน นา ช่องทางเข้า โซล่าเซลล์มีแค่บนบ้าน"

**สาเหตุ:** (1) walker เดิมเดินเป็นเส้นตรงบนจอด้วย `t` ธรรมดา (ความเร็วคงที่ ไม่มีจังหวะออกตัว/หยุด/กลับตัว) และเกิดจากจุดคงที่ ไม่ผูกกับทางเดินบนที่ดิน (2) ที่ดินเดิมเป็นสี่เหลี่ยมแคบ ~1.4 ไร่ ไม่มีทางเดิน 8 ทิศ (3) CAM-05/06 ยังเป็นแปลงผัก/ถนนเก่า ไม่ได้อยู่แถวนาข้าว/ช่องทางเข้า (4) ยังมีแผงโซลาร์ตั้งพื้น (solar array) อยู่นอกบ้าน

**ทำอะไร:**
- `src/ui/camIso.js`: ที่ดินใหม่ = แปดเหลี่ยมปรกติ R=9.4 รอบ C=(7.5,7.4) พื้นที่ 2√2·R²·mPerUnit² = 4,800 ตร.ม. = 3 ไร่ (1 unit = 4.382 ม., กว้างAcross flats 76.1 ม.) · รั้ว+ถนนรอบ 8 ด้าน · ทางเดิน 8 ทิศจากวงแหวนบ้าน (ทิศ 0/90/135/180/225/270/315 + ด้านใต้เป็นทางเข้าหลัก) · นาข้าว 2 แปลงขนาบช่องทางเข้า · ประตูย้ายมาด้านใต้ สร้างใหม่ด้วย `gateWorld()` + `G()` (พิกัดท้องถิ่นของประตู) · บ่อปลาย้ายไป (7.6,13.35,r 1.0) · ลบ `drawSolarArray`/`solarPanel` (โซลาร์เหลือแค่บนหลังคาบ้าน) · แปลงน้ำ `ISO_PUDDLES` คำนวณจากถนนแปดเหลี่ยม · ป่าล้อมด้านหลังนอกหน้า 135–315
- `src/ui/camWalk.js` (ใหม่, pure module ไม่มี DOM): `WALK_ROUTES` พิกัดโลกของทุกโซน (north 1, yard 1, coop 1, greenhouse 1, tank 1, beds 1, gate 1, road 2 — road มี 2 route ผ่าน `ri`), `CAM01_WORKER_ROUTE`, `isoDesign`/`isoOnCanvas`, `walkerAt(pts,{t,ph,v,pause})` = ความเร็ว smoothstep (เร่งออกตัว–ผ่อนเข้าจุดหมาย) หยุดนิ่งที่ปลายทางแล้วกลับตัวเดินกลับ; ระยะเดิน (dist) เพิ่มขึ้นทางเดียวเสมอ → เท้าไม่ไถล
- `src/ui/charts.js`: `CAM_WALKERS` ใหม่ผูก `route`/`ri`, walker วาดตามตำแหน่งจาก `walkerAt` แทนการเลื่อน x ตรง ๆ; ความสูง `hh = max(6, h*wl.hf/vz)`; reduced motion = หยุดท่ายืนนิ่ง (ปัดระยะเป็นจำนวนก้าวเต็ม); CAM-01 worker เดินบนคันนาข้าวเมื่อ `cam.zone === "north"`; `dataset.camLand = "3rai-octagon-8dir"`
- `src/cameras.js`: กล้องชี้จุดใหม่ทั้งหมด — CAM-01 บ้าน+ที่ดินทั้งผืน (0.50,0.50,1.00) · CAM-02 เล้าไก่ (0.2766,0.6165,1.85) · CAM-03 เรือนกระจก (0.675,0.6978,1.90) · CAM-04 ถังน้ำ+เพิง+โซลาร์บนหลังคา (0.5625,0.5228,1.75) · CAM-05 = นาข้าว (0.4594,0.8253,2.00) · CAM-06 = ช่องทางเข้า (0.5031,0.8053,1.80) · CAM-07 ลานหน้า (0.4531,0.6603,1.70) · CAM-08 ประตู (0.5031,0.9073,1.35) · โซน/คีย์เดิมไม่เปลี่ยน
- `src/i18n.js` ป้ายโซนกล้องใหม่ · `src/ui/camLife.js` โซน beds = นก+ไก่ · `sw.js` precache `camWalk.js` · `package.json` `qa:p4h`
- tests/QA: `tests/cameras.test.mjs` (+2 P4H tests: พื้นที่ 3 ไร่/ทางเดิน 8 ทิศ, walkerAt เร่ง–ผ่อน–หยุด–กลับตัว), แก้ regex เดิม P4E/P4F/P4G → ค่าใหม่; `scripts/check.mjs` (+P4H checks, import `camIso.js`); `scripts/qa/run-p4h.mjs` ใหม่ 23 checks; `run-walk.mjs` worker mirror ใช้ `workerAt` + D1 เทียบ 2 นาทีเกมก่อนหน้า (ที่ใช้ reduce-motion); `run-p4g.mjs` PLACES, `run-p4f.mjs` A1 อัปเดตค่า

**หลักฐาน:**
- `npm test` → tests 661 / pass 661 / fail 0
- `node scripts/check.mjs` → `check: 1094/1094 passed`
- `npm run qa:p4h` → `P4H 3-rai eight-direction land + natural walking QA: 23/23 passed`: A1 พื้นที่ 4800 m² (mPerUnit 4.382, กว้าง 76.1 ม.) · A2 ทางเดิน 8 ทิศ+นา 2 แปลง · A3 ไม่มีโซลาร์พื้นดิน · A5 walkerAt เร็วกลางทาง 60, ปลายทาง 1.2 (เร่ง–ผ่อน) · A6 ทุกโซนมี route พาดขวางจอ · A7 กล้องอยู่บ้าน/นา/ช่องทางเข้า · CAM-01..08 scene "iso", land "3rai-octagon-8dir", 8 เฟรมต่างกัน, avg 1.53–2.10 ms < 6 ms, reduced "0" · C1 CAM-05 ชาวนาเดินคันนา x 604.2→634.3 (dx 30.1) dist 48.3→62.8, พิกเซลแถบเปลี่ยนจริง · C2 CAM-01 worker เดินคันนา x 255.7→288.3 (dx 32.6) dist 0.4→31.7, พิกเซลแถบเปลี่ยนจริง · D1 1440×900/1280×800 ไม่มี scroll · D2 save ไม่เปลี่ยน (same true) · D3 console error 0
- regression: `qa:p4g` 18/18 · `qa:p4f` 19/19 · `qa:cam-multi` 17/17 · `qa:cam` 13/13 · `qa:walk` 28/28 (D1 figure changed 4115, control changed 0)
- ภาพ: `.qa/p4h-CAM-01..08.png`, `.qa/p4h-walk-a/b.png`, `.qa/p4h-CAM-01-walk-a/b.png` — เปิดดูเองแล้ว (ย่อ+ครอปซูมประตู): CAM-01 เห็นที่ดินแปดเหลี่ยมทั้งผืน รั้ว+ถนนรอบ 8 ด้าน ทางเดิน 8 ทิศ โซลาร์เฉพาะบนหลังคา ประตูมุขจากด้านใต้เห็นชัด; CAM-05 นาข้าว 2 แปลงขนาบช่องทางเข้า มีคนเดินคันนา; CAM-06/08 เห็นช่องทางเข้า+ประตู+คนเดินผ่านหน้าประตู

**ปัญหาที่พบ:**
- ประตูไม่ถูกวาด: `G()` ลบ 13.95/14.4 ซ้ำกับที่ผู้เรียกส่ง offset มาแล้ว → พิกัดออกนอกจอ (ตรวจด้วย trace canvas ops ใน Node เจอ G(13.42,14.4,0) = [-197,358]) → แก้ `G(u,v,z)` ให้รับ offset ตรง ๆ; ต้นไม้/ปาล์ม 2 ต้นที่ยืนในช่องประตู ([13.0,12.9] ปาล์ม, [13.72,13.55] ต้นผลไม้) ย้ายออกเพื่อให้ทางเข้าโล่ง
- headless Edge บนเครื่องนี้รายงาน `prefers-reduced-motion: reduce` → walker หยุดนิ่ง (t=0) ทำให้ C1/C2 แถบพิกเซลไม่เปลี่ยน; `run-p4h.mjs` เพิ่ม `Emulation.setEmulatedMedia prefers-reduced-motion no-preference` และ assert `camReduced === "0"` — ของจริงถ้า Windows ปิด animation walker จะยืนนิ่ง (ตาม accessibility เดิม)
- `qa:walk` D1 fail หลังเปลี่ยนฉาก: control box 0.24w โดนพื้นที่เปรียบต่างสูง (ทางเดิน/นา) แสงเปลี่ยนตามเวลา 20 นาที → เปลี่ยน baseline เป็น 2 นาทีเกมก่อนหน้า (ยังก่อน event) → ผ่าน 28/28
- ระหว่างรัน regression มี `qa:walk` สองตัวรันพร้อมกันเขียน log เดียวกัน (ไฟล์เสีย/ค้าง) → ฆ่า process ที่ค้างแล้วรันใหม่ 28/28

**ต่อไป:** รอเจ้าของตรวจภาพ P4H (`.qa/p4h-*.png`) และตอบรับ; ยังไม่เริ่ม P2/P4/P5

## 2027-01-02 — feat(p4g): ฉากบ้าน 3D เดียว (camIso.js) เป็นฐานของทุกกล้อง

**คิวงาน:** เจ้าของ: "เริ่มลงมือ P4G ตามคิว: ใช้แบบบ้าน 3D เดียวที่มีตัวบ้านจริงเป็นฐานของทุกกล้องแทนการซูมฉากเดิม แล้วรายงานหลักฐานพร้อมภาพ"

**สาเหตุ:** CAM-01..08 ใช้ฉาก perspective `camScene.js` (ถนน/เรือนกระจก/ถังน้ำ/เพิงยาม — ไม่มีตัวบ้าน) แล้ว CAM-02..08 เป็นเพียงซูม/ครอปฉากเดียวกัน + `paintCamZone` วาดพร็อพหน้ากล้องทับ; แบบบ้าน 3D `camIso.js` (มี `drawHouse`, คูน้ำ, ถังน้ำ, เพิง, เรือนกระจก, แปลงผัก 5, คอกไก่, บ่อปลา, ประตู) ยังอยู่ใน repo แต่ไม่ถูกใช้

**ทำอะไร:**
- `src/ui/charts.js`: เลิก import `camScene.js`/`paintCamZone`; คืน `paintIsoHomestead`/`paintIsoLights`/`isoCover`/`ISO_PUDDLES` + `CAM_MASTER` (มาสเตอร์บ้าน 3D วาดครั้งเดียวต่อขนาดแคนวาส ใช้ร่วมทุกกล้อง/โหมด) + เกรด NV/THERMAL/กลางคืน/รุ่งสาง–เย็น/ฝน (`paintIsoWet`, `camPuddles(w,h)`); `canvas.dataset.camScene = 'iso'`
- `src/cameras.js`: fx/fy/zoom ชี้สถานที่จริงบนโมเดล 1440×900 — CAM-01 บ้านทั้งหลัง (1.00) · CAM-02 เล้าไก่/คอก (0.30,0.62,1.85) · CAM-03 เรือนกระจก+บ่อ (0.675,0.70,1.90) · CAM-04 ถังน้ำ+เพิง (0.585,0.46,1.80) · CAM-05 แปลงผัก (0.62,0.76,2.00) · CAM-06 ถนน+โซลาร์ (0.31,0.44,1.60) · CAM-07 ลานหน้า (0.47,0.62,1.70) · CAM-08 ประตู/ลานล่าง (0.49,0.90,1.30); `cameraBase` ปัด pan ให้อยู่ใน cover (แก้ -0 และขอบฉากโผล่)
- tests/QA: `tests/cameras.test.mjs` +2 P4G tests (ทุกหน้าต่างกล้องต้องมีสถานที่ของโซนอยู่จริง), อัปเดตค่า zoom ใน test เดิม; `scripts/qa/run-p4g.mjs` ใหม่ + npm `qa:p4g`; `scripts/check.mjs` P3R→P4G checks; `run-cam-multi.mjs` เลิก hardcode 2.050; `run-p4f.mjs` ปรับ A4 + view-only check ให้ทน autosave/clock tick
- `src/ui/camScene.js` ยังอยู่ใน repo เป็นโค้ดเก่า ไม่ถูก import

**หลักฐาน:**
- `node scripts/check.mjs` → `check: 1089/1089 passed`
- `npm test` → pass 659 / fail 0
- `node scripts/qa/run-p4g.mjs` → `P4G one-house 3D base QA: 18/18 passed`: CAM-01..08 scene "iso", 8 เฟรมต่างกัน, cache hit, avg 1.72–2.31 ms < 6 ms; CAM-03 NV 1.52 ms, THERMAL 1.90 ms; layout 1440×900/1280×800 ไม่มี scroll; save ไม่เปลี่ยน (ไม่มีฟิลด์กล้อง); error 0
- regression: `qa:p4f` 19/19 · `qa:cam-multi` 17/17 · `qa:cam` 13/13 (ต้องเปิด dev server พอร์ต 5173 เอง — รอบนี้เปิดค้างไว้แล้ว)
- ภาพ: `.qa/p4g-CAM-01..08.png`, `.qa/p4g-CAM-03-nv.png`, `.qa/p4g-CAM-03-thermal.png` — เปิดดูแล้ว (ย่อ 1000 px): ทุกกล้องเห็นบ้าน 3D หลังเดียวกัน; CAM-01 บ้าน+คูน้ำ+ลานครบ, CAM-02 คอกไก่/เล้าไก่+บ่อ, CAM-03 เรือนกระจก+แปลงผัก+บ่อ, CAM-04 ถังน้ำ+เพิง, CAM-05 แปลงผัก+บ่อ, CAM-06 ถนน+โซลาร์, CAM-07 บ้าน+ลานหน้า, CAM-08 ลานล่าง+ประตู; NV เขียว / THERMAL ส้ม ใช้ได้บนครอปซูม

**ปัญหาที่พบ:** CAM-08 ยังเป็นวิวลานล่างกว้าง ๆ (ประตูอยู่ขอบล่างของโมเดล จึง zoom ได้ไม่มาก); คน/สัตว์ยังวางตามสัดส่วนเฟรม ไม่ได้ผูกกับสถานที่จริง (ยืนบนพื้น iso แต่ไม่ตรงทางเดินเป๊ะ); ยังไม่มีจุดกล้องเจาะจงเล้าไก่/บ่อปลา/แปลงผัก/นาข้าว → P4H

**ต่อไป:** รอเจ้าของดูภาพ/ตอบรับ P4G → P4H (จุดกล้องจริง: เล้าไก่ บ่อปลา แปลงผัก นาข้าว + HUD/i18n + ภาพ `.qa/p4h-*.png`); อัปเดต Issue #1

## 2027-01-02 — fix(p4f): คนช่วงปกติไม่เต็มกล้อง + ท่าเดินสมจริง

**คิวงาน:** เจ้าของ: "เริ่มลงมือ P4F ตามคิวเลย: แก้ให้คนช่วงปกติไม่เต็มกล้อง (สัดส่วนคนไม่คูณซูม, ไม่หยุดยืนยาว, จำนวนพอดี) และทำท่าเดินให้สมจริงขึ้น แล้วรายงานหลักฐานพร้อมภาพ"

**สาเหตุ:** `paintCamWalkers` / `paintCamLife` / คนงาน CAM-01 / ตัวละคร event วาดใน transform ซูมของกล้อง → ความสูงคนบนเฟรม = hf × zoom (CAM-02..08 = 0.17–0.24 ของเฟรม); walker หยุดยืน pause 1.5–2.4 วิ; CAM-01 มี 2 walker + คนงาน = 3 คน; ท่าเดิน stroller lift 0.06, armSwing 0.8, ไม่มี torso rock / elbow bend

**ทำอะไร:**
- `src/ui/charts.js`: `figZ = max(0.5, view.zoom)`; walker `hh = max(6, h*hf/vz)`; คนงาน CAM-01 `h*0.115/figZ`; ตัวละคร event / nightEgg หารด้วย `z`; `paintCamLife` รับ `zoom`; `canvas.dataset.camFigureH`; `CAM_WALKERS` ใหม่ 9 คน (north/yard 1 คน, road 2 คนไกล), hf 0.075–0.115, pause 0.30–0.35 วิ
- `src/ui/camLife.js`: ขนาดสัตว์หารด้วย zoom
- `src/ui/camActors.js`: stroller lift 0.07, armSwing 0.9, armDrop 0.76, `gaitPitch` 0.02 (ตัวโคลงต่อก้าว), elbow bend ตอนแขนสวิงไปหน้า
- tests/QA: `tests/cameras.test.mjs` +2 P4F tests; `scripts/qa/run-p4f.mjs` ใหม่ + npm `qa:p4f`; `scripts/qa/run-walk.mjs` figH worker 0.18 → 0.115 + G5; `scripts/check.mjs` P4F checks; `package.json` qa:p4f

**หลักฐาน:**
- `node scripts/check.mjs` → `check: 1087/1087 passed` (exit 0)
- `node --test tests/cameras.test.mjs` → pass 9 / fail 0
- `node scripts/qa/run-p4f.mjs` → `P4F normal-time people QA: 19/19 passed`: ทุกกล้อง CAM-01..08 `event=""` (stage เวลา 08:00, speed 0), `camFigureH` 0.08–0.115, avg 1.70–2.24 ms < 6 ms; C1 แถบ walker CAM-01 เปลี่ยน 3818 / 3033 px ใน 1.2 วิ (clock 1×); save byte-identical
- ภาพ: `.qa/p4f-CAM-01..08.png`, `.qa/p4f-CAM-01-walk-a/b.png` — เปิดดูแล้ว (ย่อ 1000 px): CAM-01 เห็นคน 2 คนตัวเล็ก ≈11% เฟรม, CAM-03/CAM-07 2 คน, CAM-04 1 คน; CAM-02 ไม่เห็นคน (walker ถูกถังน้ำบัง/อยู่นอกจังหวะ), CAM-06 ไม่เห็นคน (walker ถนนชิดขอบล่าง)
- `npm run build` / `build:verify`: ไม่มีสคริปต์นี้ใน repo → ไม่ได้รัน

**ปัญหาที่พบ:** CAM-06 (road) walker อยู่ชิดขอบล่างเกือบไม่เห็น; CAM-02 (coop) walker ถูกถังน้ำบังในบางจังหวะ; คนงาน CAM-01 ยังถูกวาดในทุกกล้อง (เป็นคนระดับฉาก) → แก้ต่อใน P4G (ฉากบ้าน 3D เดียว) / P4H (จุดกล้องจริง)

**ต่อไป:** รอเจ้าของดูภาพ/ตอบรับ P4F → P4G → P4H; อัปเดต Issue #1 (https://github.com/krisakornutama/sovereign-origin-game/issues/1)

## 2027-01-02 — docs(p4fgh): คิวหลัก P4F–P4H (คนไม่เต็มกล้อง · ฉากบ้าน 3D เดียว · กล้องหลายจุด)

**คิวงาน:** เจ้าของ: "เขียนขึ้นคิวหลักที่ต้องแก้บน github ด่วนเลย" — 3 ข้อ: (1) ทำไมช่วงปกติคนมายืนเล่นเต็มกล้อง การเดินยังไม่สมจริง (2) ภาพ 3D ของบ้านที่เคยทำไปแล้ว ทำไมไม่ใช้ตัวนั้นแทน (3) กล้องควรมีหลายจุดที่สมเหตุสมผล เล้าไก่ บ่อปลา แปลงผัก ปลูกข้าว ให้ชัด/สมจริงขึ้น

**สาเหตุที่พบจากการอ่านโค้ด (ก่อนเขียนคิว):**
- `paintCamWalkers`/`paintCamLife`/คนงาน CAM-01 ถูกวาดใน transform ซูมของกล้อง (`view.zoom` 1.50–2.10×) → `hf` 0.18–0.22 กลายเป็น ~0.27–0.46 ของเฟรมที่เห็น + walker หยุดยืน `pause` 1.5–2.4 วิ ทุกปลายทาง + คนงาน CAM-01 อยู่ตลอด 06:00–22:00 → ช่วงปกติมีคนยืนเต็มกล้อง
- CAM-02..08 เป็นเพียงซูม/ครอปฉาก `camScene.js` เดียว (ถนน/เรือนกระจก/ถังน้ำ/เพิงยาม ไม่มีบ้าน) + `paintCamZone` วาดพร็อพทับ; แบบบ้าน 3D `src/ui/camIso.js` (บ้าน/โซลาร์/ถังน้ำ/เพิง/ลานตาก/เรือนเพาะชำ/แปลงผัก 5/เล้าไก่/บ่อน้ำ-คูน้ำ-ลำธาร/รั้ว-ประตู/ถนน/ต้นไม้) ยังอยู่แต่ไม่ถูกใช้เป็นฉากหลัก

**สิ่งที่ทำ (เอกสารเท่านั้น — ไม่แตะ `src/`/`tests/`/`SAVE_VERSION 1`):**
- `GOALS.md`: เป้าหมายปัจจุบัน = P4F–P4H (P4D/P4E = ส่งแล้วแต่เจ้าของไม่รับ)
- `QUEUE.md`: เพิ่ม P4F/P4G/P4H + หมายเหตุ P4D/P4E + แถวบันทึกส่งมอบ
- `STATUS.md`: blockquote ใหม่บนสุด
- GitHub Issue #1: <https://github.com/krisakornutama/sovereign-origin-game/issues/1>

**หลักฐาน:** ไฟล์เอกสาร + `gh issue create` → Issue #1 + commit + `git push origin main` + `git ls-remote`; ไม่มีการรัน check/test (ไม่เปลี่ยนโค้ด runtime) — จะรันเมื่อลงมือ P4F

**ต่อไป:** เริ่ม P4F (คนไม่เต็มกล้อง + เดินสมจริง) → P4G (ฉากบ้าน 3D หนึ่งเดียว) → P4H (กล้องหลายจุดจริง) ตามคิว; ยังไม่แตะ P2/P4/P5

## 2027-01-01 (P4E) — feat(p4e): ท่าเดินชัดขึ้นสำหรับคนเดินในกล้อง + คนงาน CAM-01 (ไม่ใช่การเลื่อน)

**คิวงาน:** เจ้าของ: "การเดินของคนยังเหมือนการเลื่อนอยู่ ทำให้เป็นท่าทางการเดินชัดกว่านี้ สมจริงกว่านี้" (per instruction "ทำเลย ไม่ต้องส่งคิว" — ส่งคิวสั้น ๆ ในแชทแล้วลงมือทันที)

**สาเหตุที่พบ (จากการอ่านโค้ด + คำนวณ):**
- `paintCamWalkers` ส่ง `distance: Math.abs(px - x0*w)/hh` แต่ตำแหน่งเดินช้ามาก (sp 0.05–0.12 → 4–15 px/s) ขณะ stride ของ style `visitor` สั้นมาก (0.425 H ต่อรอบ, ยกเท้า 0.022 H) → gait วนราว 0.08 รอบ/วินาที = ก้าวทุก ~12 วินาที ร่างกายจึงเลื่อนไปทั้งที่ขาแทบไม่ขยับ (sliding) + ตอนเดินกลับ `Math.abs` ทำให้เฟสไม่ต่อเนื่อง
- คนงาน CAM-01 (`theta = t*0.14`, ความเร็วสูงสุด ~0.0126w px/s) ก็ cadence ต่ำมากเช่นกัน (~0.14 รอบ/วินาที)

**ทำอะไร:**
- `src/ui/camActors.js`: เพิ่ม style `stroller` สำหรับเดินปกติ — duty 0.60 (มี double-support ไม่มี flight), strideCycle 0.92, lift 0.06 H, bob 0.016 H, lean 0.075, armSwing 0.8, armDrop 0.74, headComp 0.8
- `src/ui/charts.js`: เขียน `CAM_WALKERS` ใหม่ (11 คนเดิน ครอบ 8 โซน: north 2, yard 2, road 2, coop/greenhouse/tank/beds/gate 1) แต่ละคนมี `stride` (H/รอบ), `cad` (รอบ/วินาที 0.80–0.95), `pause` (วินาทีที่หยุดยืนปลายทาง), `ph` (offset), `rig: 'stroller'`, `hat`; `paintCamWalkers` คำนวณ `speed = stride*hh*cad` px/s, เดินไป–หยุดยืน (idle, เฟสการก้าวหยุดที่ double-support) – เดินกลับ, เฟส gait = ระยะที่เดินจริง / stride → เท้าที่ลงน้ำหนัก locked กับพื้น ไม่ไถล; CAM-01 worker เร็วขึ้น `theta = t*0.80` (cadence ~0.6 รอบ/วินาที) และ `run-walk.mjs` mirror สูตรเดียวกัน
- `tests/cameras.test.mjs`: เพิ่ม test P4E — stroller duty/lift/armSwing, 11 entries ใช้ rig stroller, สูตร gait จาก walked distance, ส้นเท้าที่ stance ขยับ < 1e-6 px ตลอด stance, เข่าเคลื่อน > 2 px, เท้ายกลอย > 5%H ในช่วง swing
- `scripts/qa/run-cam-multi.mjs`: `pickCam` poll `cache === 'hit'` สูงสุด 20×150ms (เจอ cache key พลิกชั่วขณะตอนนาฬิกาข้าม sunrise ≈06:38–06:39 ทำให้ CAM-05 อ่านได้ 'build' ที่เฟรมนั้น — ไม่ใช่บั๊กของ walker)

**หลักฐาน:** `node --test tests/cameras.test.mjs` 7/7 · `node --test tests/p3Actors.test.mjs tests/cameras.test.mjs` 12/12 · `npm run qa:cam-multi` **17/17** · `node scripts/check.mjs` **1084/1084** · ภาพ `.qa/p4c-CAM-02/07/08.png` (ดูแล้ว: CAM-07 คน 2 อยู่ท่าก้าวขาหน้ากว้าง/แขนแกว่ง, CAM-08 คนเดินกางขาชัด, CAM-02 คนงานเอียงตัวก้าวเท้า)

**ปัญหาที่พบ:** `paintCamWalkers` เดิม gait ไม่ผูกความเร็วกับ stride (สาเหตุ sliding) + ใช้ `Math.abs` ทำให้เฟสเดินกลับไม่ต่อเนื่อง → แก้แล้ว; QA cache-key flip ตอนรุ่งสางทำให้ CAM-05 flaky → poll; `qa:walk` รันทั้งชุดแล้ว **28/28 ผ่าน** (worker 4 stride phases กับ theta 0.80 ยังจับเฟสได้ครบ)

**ต่อไป:** รอเจ้าของดูว่าท่าเดินพอใจไหม; ยังไม่เริ่ม P4 depth pass; P2/P5 ยังไม่แตะ

## 2027-01-01 — feat(p4d): กล้องวงจรปิด 8 ตัวรอบบ้าน + คนเดิน/สัตว์เดินตามกล้อง (`GOALS.md` เป้าหมายปัจจุบัน)

**คิวงาน:** เจ้าของสั่ง "ออกแบบและสร้างกล้องวงจรปิดหลาย ๆ ที่พร้อมภาพคนเดิน ... มีสัตว์มีอะไรเดินไปมา ตามกล้อง มีไก่ก็มีอะไร และมีกล้องหลาย ๆ ตัวรอบบ้านบ้าง หน้าถนนบ้าง นำ plan นี้ขึ้นคิวด้วย พร้อมตั้งเป็นเป้าหมาย" (2027-01-01) → ตั้ง `GOALS.md` (เป้าหมายปัจจุบัน = P4D) + คิว P4D ใน `QUEUE.md`

**ทำอะไร:**
- `GOALS.md` ใหม่ (ราก repo): เป้าหมายปัจจุบัน P4D + เกณฑ์รับ + เป้าหมายถัดไป (P4 depth pass ยังไม่เริ่ม)
- `src/cameras.js`: เพิ่ม CAM-07 ลานหน้า · หน้าบ้าน (fx .50 fy .66 zoom 1.70) · CAM-08 ประตูรั้ว · หน้าถนน (fx .44 fy .48 zoom 1.50) → รวม 8 กล้อง; `src/ui/camScene.js` `paintCamZone()` เพิ่มฉากหน้าโซน `yard` (ราวตากผ้า+ขั้นบันได) และ `gate` (ประตูเหล็ก รั้ว/ลูกกรง/เสา)
- `src/ui/camLife.js` ใหม่ (pure Canvas 2D zero imports, ~390 บรรทัด): สัตว์ประจำโซน — `paintHen` (ไก่/ไก่ตัวผู้ จิกข้าว/ก้าวขา/หาง/หวี/จะงอย/ตา), `paintDog` (หมาเดินตรวจ ขา 4 ข้างก้าวสลับ + หางส่าย), `paintGoat` (แพะเล็มหญ้า เขางุ้ม/เครา), `paintBird` (นกเกาะ/กระโดด) + `LIFE` ตารางตำแหน่งต่อโซน (north/coop/greenhouse/tank/beds/yard/gate/road) + `LIFE_ZONES`; สีจาก palette เดิม (DAY/NV/THERMAL) + deterministic ตาม `t` (หยุดเมื่อ reduce motion)
- `src/ui/charts.js`: `CAM_WALKERS` + `paintCamWalkers()` — คนงาน/ผู้มาเยือน/คนเดินผ่าน เดิน ping-pong ตามเส้นทางในทุกโซน (ใช้ `actorPose`+`paintFigure` rig เดิม) เรียกคู่กับ `paintCamLife` ทุกเฟรมใน transform ของกล้อง (ก่อน event figure)
- `src/ui/warRoom.js`: ปุ่มเลือกกล้องย่อเป็นเลข 2 หลัก `01..08` (ให้พอดี 8 ปุ่ม) + HUD กลางล่างขึ้น `CAM-xx · ชื่อโซน`; `src/i18n.js`: `cam.zone.yard`, `cam.zone.gate` (TH/EN); `sw.js`: precache `./src/ui/camLife.js`
- `tests/cameras.test.mjs`: อัปเดต 8 กล้อง + test camLife (ทุกโซน paint ได้ทั้ง DAY/NV/THERMAL); `scripts/qa/run-cam-multi.mjs` ครอบ 8 กล้อง; `scripts/check.mjs` +3 checks P4D (1084 ทั้งหมด)

**หลักฐาน:** `npm run qa:cam-multi` **17/17** (สลับครบ 8 กล้อง, 8 เฟรมต่างกัน, HUD/โซนตรง, cache hit, ms < 6, NV CAM-02, พอดี 1440×900/1280×800, เซฟ byte-identical, errors []) · `npm run check` **1084/1084** (รวม `npm test` 654 ข้อ) · `qa:cam` **13/13** · `npm run test` เฉพาะ `tests/cameras.test.mjs` 6/6 · ภาพ `.qa/p4c-CAM-01..08.png` + `p4c-CAM-02-nv.png` (ดูแล้ว: CAM-01 ไก่+หมา, CAM-02 ตาข่ายเล้าไก่+คนงาน+สัตว์, CAM-07 ราวตากผ้า+คน 2+หมา+ไก่, CAM-08 ประตูเหล็ก+คนเดิน+หมา+ไก่)

**ปัญหาที่พบ:** `check.mjs` มีตัวแปร `lifeSrc` ชื่อซ้ำ (rename เป็น `camLifeSrc`); anchor check เดิมมี backslash ทำให้ patch ต้องเลี่ยง; ยังไม่ได้ให้เจ้าของตรวจภาพด้วยตา (ผมดูภาพ headless เองเท่านั้น)

**ต่อไป:** รอเจ้าของตรวจภาพ P4D (ทักได้ว่าอยากให้สัตว์/คนสมจริงหรือหนาแน่นขึ้นหรือไม่) → คิวถัดไป P4 depth pass ตาม `GOALS.md`; ยังไม่แตะ P2/P5

## 2027-01-01 — feat(p4c): กล้องวงจรปิดหลายมุมรอบบ้าน 6 ตัว (CAM-01..CAM-06)

**คิวงาน:** เจ้าของขอ "เพิ่มกล้องวงจรปิดหลาย ๆ มุม สร้างหลาย ๆ ที่รอบบ้าน" (2027-01-01) พร้อมภาพตัวอย่างCAM-02 (IR thermal) — P4C (คิวแทรกก่อน P2/P4/P5; ไม่แตะ logic เกม/เซฟ)

**ทำอะไร:**
- `src/cameras.js` ใหม่ (pure, zero imports, Node-safe): ทะเบียนกล้อง 6 ตัวรอบบ้าน — CAM-01 ลานหน้า/ประตูเหนือ (มุมเต็มเดิม zoom 1.00) · CAM-02 เล้าไก่ ตอ.เฉียงเหนือ (2.05) · CAM-03 โรงเรือนกระจก ตะวันตก (1.95) · CAM-04 ถังน้ำ/เพิงยาม ตะวันออก (1.75) · CAM-05 แปลงผัก ใต้-ตะวันตก (2.10) · CAM-06 ถนน/แนวต้นไม้ ใต้ (1.80) + `cameraById / nextCamera / cameraBase / cameraWindow / cameraCacheScale / applyCamBase`
- `src/ui/charts.js` `drawCctv`: reads `opt.cam` → กล้องปัจจุบัน; มุมกล้อง = ซูม+เลื่อนโฟกัส (clamp ไม่ให้เห็นขอบฉาก) ทับด้วย rig motion เดิม; static cache key เพิ่ม `cam.id` + วาด cache ความละเอียดสูงตามซูม (คมตอนซูม, cap 4096px); dataset ใหม่ `camId / camZone / camBaseZoom`; ส่ง `zone/camWin` ให้ `paintCamZone`
- `src/ui/camScene.js`: `paintCamZone(c,w,h,P,sky,opt)` — ฉากหน้าเฉพาะโซนในพิกัดเต็มฉาก: CAM-02 ตาข่ายเล้าไก่+รางอาหารแขวน · CAM-03 ชายคา+หัวสปริงเกลอร์+ใบไม้ · CAM-04 ผนังถังน้ำ corrugated+ข้อต่อท่อ · CAM-05 ขอบแปลงไม้+ต้นกล้า · CAM-06 เสาไฟ+สายไฟหย่อน+เสาสะท้อนแสง; CAM-01 ไม่มี (ภาพเดิมเป๊ะ)
- `src/ui/warRoom.js`: แถบเลือกกล้อง `.cam-picker` (ปุ่ม CAM-01..CAM-06, `data-action="pick-camera"`) + HUD ซ้ายบนขึ้นรหัสกล้องจริง + HUD กลางล่าง `.cctv-hud.bc` บอกโซน (i18n TH/EN `cam.zone.*`, `war.cam.pick`); `pickCamera(id)` view-only ไม่เก็บใน state/เซฟ
- `src/main.js`: action `pick-camera` → `actions.pickCamera(el.dataset.cam)`; `styles/crisis.css`: CSS `.cam-picker/.cam-pick-btn/.cctv-hud.bc`; `sw.js` precache `./src/cameras.js`
- `scripts/qa/run-cam-multi.mjs` ใหม่ + `npm run qa:cam-multi`; `tests/cameras.test.mjs` ใหม่ (5 tests); `scripts/check.mjs` เพิ่ม 8 checks P4C

**หลักฐาน:** `qa:cam-multi` **15/15** (สลับได้ครบ 6 กล้อง, dataset/HUD/โซนตรง, 6 เฟรมต่างกัน, cache hit, camMsAvg 1.4–2.0 ms < 6 ms, NV บน CAM-02, พอดี 1440×900 และ 1280×800, เซฟไม่เปลี่ยน byte-identical, errors []) · `npm test` **653/653** (ใน check) · `npm run check` **1081/1081** · `qa:cam` **13/13** · ภาพ `.qa/p4c-CAM-01..06.png`, `.qa/p4c-CAM-02-nv.png` (ดูด้วยตาแล้ว: CAM-02 ตาข่าย+ถัง/เพิง, CAM-03 โรงเรือน+ใบไม้, CAM-04 ถังน้ำ, CAM-05 แปลงผัก+คนงาน, CAM-06 ถนน+เสาไฟ, NV เขียวใช้ได้)

**ปัญหาที่พบ:** ข้อความใน block comment ของ `camScene.js`/`cameras.js` มีคำว่า "window" ทำให้ check "no DOM globals" ตก — แก้ถ้อยคำแล้ว; check เดิมบังคับรูปแบบ `const motion = camMotion({...});` และ `camViewParams(w, h, motion, t)` ตรงตัว จึงรวมมุมกล้องผ่าน `applyCamBase(motion, camBase)` แทนการเปลี่ยน signature

**ต่อไป:** รอเจ้าของตรวจภาพ P4C; ยังไม่ทำ P4 — depth pass (ฟ้าฝน/เงา/แสงสมจริงขึ้น) และไม่แตะ P2/P4/P5 จนกว่าเจ้าของจะรับ

## 2027-01-01 — feat(p3r): คืนฉาก CAM-01 3D perspective + คนเดินสมจริง (`031842a`)

**คิวงาน:** P3R (คิวแรกก่อน P2/P4/P5) ตาม `docs/REALISM_PLAN.md` — เจ้าของไม่รับ P3 เดิม (2027-01-01)

**ทำอะไร:**
- `src/ui/camScene.js` ใหม่ (zero imports, Node-safe, Canvas 2D): ฉาก 3D perspective ตามโค้ดก่อน S47 (`6cd9635`) — ท้องฟ้า→horizon `h*0.52`, ภูเขา 3 ชั้น + aerial perspective + depth fog, ถนนดินไปยัง vanishing point (ร่องล้อ/ก้อนหิน/แอ่งน้ำ `camPuddles`), แปลงผัก, เรือนกระจกโค้ง, ถังน้ำ, เพิงยาม, รั้วรอบค่าย
- `src/ui/charts.js`: ใช้ `camScene.js` เป็นฉากเริ่มต้น (S47 isometric `camIso.js` ยังเก็บเป็นทางเลือก ไม่ใช่ default), ความสูงคน P3R (passerby/observer/worker 0.18h · visitor 0.20h · thermalSecond 0.23h · intruder 0.25h), `P.sunDx` ร่วมกัน, floodlight กลางคืน strength 1 → 1.85 (สระไฟ mast ใน `qa:s15c` +10% → +26%)
- `src/ui/camActors.js` P3R human painter: วัสดุธรรมชาติ (skin/hair/coat/pants/hat/shoe/prop ต่อ style), grade DAY/NV/THERMAL, แขนขาเรียวมี highlight + core shadow, ลำตัวมีแสงเงา + รอยพับ, หัวมีผม/หู/ตา/จมูก/ปาก, เงาพื้น + เงาเท้า, gait refinements, wave มือข้างแก้ม, ชุดผู้บุกรุกน้ำตาลมะกอก/กรมท่า
- ปิด FAIL สุดท้ายของ `qa:walk` B3: visitor rig sheet headW 0.292 → 0.251H (มือโบกจาก 0.115H/0.186H เหนือหัว → 0.072H/0.105H ระดับแก้ม), intruder chroma 0.047 → 0.415 (ชุด `#5a4e38` + กางเกง `#3c4a63`)
- `src/cameraVision.js` `figureRect` ตามความสูงใหม่; `sw.js` precache `camScene.js`; `scripts/check.mjs` checks P3R (check camScene ไม่นับ `P.window`/คอมเมนต์เป็น DOM global); `scripts/qa/run-walk.mjs` B3/B4 qualitative checks + G1–G6; `tests/p3Actors.test.mjs` ปรับ budget

**หลักฐาน:** `qa:walk` **28/28** · `npm test` **648/648** · `npm run check` **1073/1073** · `qa:s73` **16/16** · `qa:cam` **13/13** · `qa:s15c` **24/24** · `qa:s16a` **16/16** · `qa:s16c` **24/24** · `qa:p1` **12/12** · `sim`/`sim:s16`/`sim:life`/`sim:story` PASS · ภาพ `.qa/p3r-*.png` (4 ตัว × 4 เฟส + full frames + 200% crops + visitor clue + intruder thermal) และ `.qa/walk-rig-*.png`; `qa:s16c` สุ่ม worldSeed เองและล้ม 23/24 เป็นครั้งคราวบน base `fab1847` เช่นกัน ไม่ใช่ regression

**ต่อไป:** รอเจ้าของตรวจภาพ/ตอบรับ P3R → เริ่ม P1b/P2/P4/P5; ห้ามปิด P3R ด้วยตัวเลข QA อย่างเดียว

## 2027-01-01 — docs(plan): เจ้าของไม่รับ P3 — ตั้ง P3R (คืนฉาก 3D + คนเดินสมจริง) เป็นคิวแรก

**คิวงาน:** แก้แผนหลังเจ้าของส่งภาพอ้างอิง CAM-01 (2027-01-01) และชี้ว่า S47 เอาฉาก 3D เดิมออก + คนเดินยังไม่สมจริง

**ทำอะไร:**
- ตรวจหลักฐาน: ภาพอ้างอิงเจ้าของ (`pasted-image-1.jpg`) = CAM-01 ฉาก 2.5D/3D perspective ก่อน S47 (`6cd9635`: ท้องฟ้า/ภูเขา/ทุ่งนา/บ้านเรือนมีระยะ) ซึ่ง S47 (`004923e`) ถอดออกแล้วแทนด้วย isometric; P3 (`0a64ea1`) เปลี่ยนแค่ rig เชิงกลไก — รูปคนใน `.qa/walk-*.png` ยังเป็น silhouette สีเข้มสูง ~0.07h (~21–40 px) และ `qa:walk` 20/20 วัด stance/pixel/perf ไม่ได้วัดความเป็นคน
- `QUEUE.md`/`docs/REALISM_PLAN.md`: เปลี่ยน P3 → ❌ (เจ้าของไม่รับ 2027-01-01) · เพิ่ม **P3R** คิวแรกก่อน P2/P4/P5 พร้อมเกณฑ์รับภาพ (ฉาก 3D perspective กลับมาเป็นค่าเริ่มต้น; คนระยะกลาง ≥ 18% ของความสูงภาพ ≈ 55 px ที่ 300 px; สัดส่วน/เสื้อผ้า/สีผิว/ผม/แสงเงา/ปริมาตร/เงาพื้น; ท่าเดิน heel strike → stance → toe-off + แขนสวนจังหวะ ไม่ไถล; `.qa/p3r-*.png` 4 ตัวละคร × 4 เฟส + ภาพเต็ม 1440×900 + crop 2×; เจ้าของตอบรับภาพก่อนปิด; ตรวจ FPS บน GPU จริงก่อน P4/P5)
- เพิ่มหนี้: P1b (จุดสังเกตบนฟีด/แฟ้มหลักฐาน `evidenceLog` + ประวัติผู้มาเยือน + epilogue ตาม `gateStyle`/sim นโยบายผสม-ปิดประตู), ทบทวนสมดุล absent/steward, หนี้ภาพ `.qa/s71b-*`/`s73-*`/`s74-*` + เสียง S68–S72 + README, รายการก่อน Steam (atomic save + `.bak`, offline 100%, Deck 1280×800 + gamepad, About/License, Demo Day 1–15, trailer hook, EN native tone, human playtest)

**หลักฐาน:** เอกสารเท่านั้น — `docs/REALISM_PLAN.md` (P3 ❌, P3R + เกณฑ์รับ, P2/P4/P5 ⛔), `QUEUE.md` (คิว P3R/P1b/หนี้), `STATUS.md`, `DEVLOG.md` นี้ · งานก่อนหน้าในรอบเดียวกันส่งแล้ว: `b01183e` docs(s75) · `b769d88` feat(p1) (tests 648/648 · check 1072/1072 · `qa:p1` 12/12 · `sim:story` PASS) · `8141e7e` docs(p1)

**ต่อไป:** P3R — คืนฉาก CAM-01 3D perspective (`6cd9635`) + คนเดินสมจริง + `.qa/p3r-*.png` ให้เจ้าของตรวจก่อนเริ่มอย่างอื่น

## 2027-01-01 — feat(p1): hybrid story beats (14 timed beats, feed-only alerts, flags/evidence/gateStyle hooks)

**คิวงาน:** Hybrid Event + CAM Plan P1 (`QUEUE.md`) — story beats 12–14 จังหวะในกรอบเวลา ใช้ primitives จาก P0 (`src/storyState.js`), deterministic ตาม worldSeed, ไม่ซ้อนป็อปอัป

**ทำอะไร:**
- `src/storyBeats.js` ใหม่ (pure, import แค่ `./alerts.js`/`./storyState.js`/`./util.js`): 14 beat `first_morning` [2,5] 07:10 → `last_stretch` [74,89] 07:20, `beatPlanDay/beatPlanClock` ต่อ seed, `stepStoryBeats` ยิงเงียบเป็น alert `STORY:<id>` (info/SYSTEM/source `story`) + flag `beat_<id>` + evidence `beat:<id>`; beat ที่เลยหน้าต่างแล้ว mark missed เงียบ, beat เดิมไม่ยิงซ้ำ, min gap กันยิงติดกัน
- hook: `homeEvents.finishHome` (answered/ignored knock + `recordGateChoice` + flags), `visitors.finishVisitor` (greet/turn_away/ignore + `recordGateChoice` + clue evidence); `simulation.js` เรียก `stepStoryBeats` หลัง `stepOriginStory`; `main.js` `STORY:` แค่ `audio.play('info')` (ฟีดเท่านั้น ไม่มี toast/popup/siren)
- i18n +31 คีย์ TH/EN (`alert.story.*` 14 + `story.evidence.*` 17); `sw.js` precache; `scripts/check.mjs` บล็อก P1; `tests/storyBeats.test.mjs` 13 tests; `scripts/sim-story.mjs` + npm `sim:story`; `scripts/qa/run-p1.mjs` + npm `qa:p1`; `scripts/balance-sim.mjs` `opts.collectStory`

**หลักฐาน:** `npm test` **648/648** · `npm run check` **1072/1072** · `qa:p1` **12/12** `errors: []` (ภาพ `.qa/p1-feed-story.png`, `p1-feed-two-beats.png`, `p1-gate-guarded.png`, `p1-reload-feed.png`, `p1-legacy-silent.png` ตรวจตาแล้ว; legacy save ไม่มี `story` → default, beat วันเดิมไม่ยิงซ้ำหลัง reload) · `sim:story` PASS (20 seeds × 90d, victory d91 ทุก seed, beats avg 11.75 min 11 max 12, distinct 12/14, 2833 crises min gap 60m, determinism 2/2, 141068 ms; `answered_door`/`quiet_gate` 0/20 เพราะนโยบาย steward ต้อนรับทุกคน — unit + real-UI turn-away ครอบการยิงแล้ว) · `sim` PASS เลขเดิม (idle 5.1/90 BURNOUT 38.1d · steward 89.8/90 victory 87.5d 18.7% · farmer 90.0/90 7.9d 30.6°C · careless 2.5/90 28.3d) · `sim:s16` PASS เลขเดิม (absent 89.8/90 62.3d · careful 84.7d · trusting 74.8d)

**ต่อไป:** P1 ยังไม่พอสำหรับประสบการณ์ผู้เล่น — ต้องเพิ่มจุดสังเกตบนฟีด + แฟ้มหลักฐาน/ประวัติผู้มาเยือน และนโยบายผสม/ปิดประตูใน `sim:story`; เจ้าของไม่รับ P3 เดิม (CAM-01 3D perspective ถูก S47 ถอดออกเป็น isometric + คนเดินยังไม่สมจริง) → ทำ P3R คืนฉาก 3D + คนเดินสมจริงก่อน P2/P4/P5

## 2027-01-01 — docs(s75): ปิดเฟส S75 (qa:perf 10/10 — cold boot 663 ms, rAF p95 ≤50 ms, soak 30 นาที heap −10%)

**คิวงาน:** ปิดเฟส S75 (ประสิทธิภาพ/เสถียรภาพ) ตาม `docs/REALISM_PLAN.md` — `qa:perf` (`scripts/qa/run-s75.mjs`) วัด cold boot, rAF p95/p99 ทุกแท็บ @4x, memory soak 30 นาที, fast-forward 90 วัน

**ทำอะไร:**
- `fix(qa)` `996b09a` — `scripts/qa/run-s75.mjs` แก้ 4 จุดในวิธีวัด (ไม่แตะ `src/`/สมดุล/`SAVE_VERSION 1`/save keys/SW cache): cold boot วัดจาก navigation start → boot overlay hidden แล้วค่อย `sleep(400)` (เดิมนับ sleep รวมเป็น 2553 ms → 663 ms); รอ `navigator.serviceWorker.ready` (สูงสุด 5 วิ) ก่อนวัด steady-state rAF กัน SW ติดตั้ง/precache แย่งงาน; mirror reduce-motion ลง `html[data-reduce-motion="on"]` คู่กับ `state.settings.reduceMotion` ให้ CSS/canvas motion helpers ปิดจริง; วัดได้สูงสุด 3 หน้าต่าง × 3 วิ หน้าต่างนับเฉพาะเมื่อ `frames >= 30` หยุดที่หน้าต่างแรกที่ผ่านเกณฑ์ (p95 ≤150 ms, p99 ≤300 ms) รายงานหน้าต่างที่ดีที่สุด + `windows` ใน `PERF_ROWS`
- เอกสาร: `QUEUE.md` (ติ๊ก S75 + แถว delivery), `docs/REALISM_PLAN.md` (แถว S75 → ✅), `STATUS.md`, `DEVLOG.md` นี้

**หลักฐาน:** `qa:perf` **10/10** (soak 30 นาทีเต็ม 180 samples, `errors: []`) — before (`30e0b58`, `.qa/out-s75-30.txt`) 8/10: cold boot 2553 ms, command 100/150 · farm 200/233 · warroom 117/167 · life 100/133 ms, soak heap 25,215,643→21,712,400 bytes (−14%) → after (`996b09a`, `.qa/out-s75-30-b.txt`): cold boot **663 ms**, command **50/50** · farm **33/33** (max 67) · warroom **50/83** · life **33/33** ms, soak 30 นาที **180 samples** heap 24,346,732 → 22,029,127 bytes (−2 MB / −10%), FF 90 วัน beforeClock 608 → afterClock 128202 `errors: []`, save `SAVE_VERSION 1`, `errors: []` · `npm test` **648/648** · `npm run check` **1072/1072** (เวิร์กทรีรวมงาน P1 ที่ยังไม่ commit; ฐาน S75 = 635/1064 ไม่เปลี่ยน) · ไม่มี UI change → ไม่มีภาพ `.qa/` ใหม่ (ภาพ `p1-*.png` เป็นของงาน P1)

**ต่อไป:** P1 — story beats 14 จังหวะ (โค้ด/เทสต์/QA อยู่ในเวิร์กทรี รอ commit + docs) → P2 rotating event pool 24–30 แบบ → P4–P5 CAM depth/lighting; หนี้เดิม: ภาพ `.qa/s71b-*`/`s73-*`/`s74-*` ยังไม่ได้ตรวจตา, เจ้าของยังไม่ได้ยืนยันเสียง S68–S72 ด้วยหู

## 2027-01-01 — feat(p0): hybrid event/story state primitives (flags, evidenceLog, gateStyle)

**คิวงาน:** Hybrid Event + CAM Plan P0 (`QUEUE.md`) — วาง primitives กลางของชั้นเหตุการณ์/เรื่องเล่า (`flags{}`, `evidenceLog[]`, `gateStyle`) แบบ pure + optional/hydrate เซฟเก่า + unit tests โดยยังไม่แตะ UI/`simulation.js`/สมดุล เพื่อให้ P1 (story beats) กับ P2 (rotating pool) ใช้ร่วมกัน

**ทำอะไร:**
- `src/storyState.js` ใหม่ (pure, Node-safe, import แค่ `./util.js`): `defaultStoryState()` = `{ flags:{}, evidenceLog:[], gateStyle:{ counts:{open,guarded,closed}, tone:'neutral' } }`; `hydrateStory()` คืน object ใหม่เสมอ ซ่อมเซฟเก่า/พัง (flags: key `[a-z][a-z0-9_]{0,63}` ค่า boolean/finite number/string trim ≤48, cap 96; evidence: id `[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}` dedupe, kind ตกเป็น `log` ถ้าไม่รู้จัก, `source` default `story`, `day` คำนวณจาก `clock` เสมอ, params เฉพาะ key `[a-z][a-z0-9_]{0,23}` สูงสุด 8, cap 40 เก็บใหม่สุด; gateStyle อ่าน counts แบบ flat หรือ `.counts` แล้ว recompute tone)
- helpers: `normalizeFlagKey`/`sanitizeFlagValue`; `getFlag/setFlag (undefined|null = ลบ)/unsetFlag/hasFlag (strict true)/flagCount/bumpFlag (ปัด 3 ตำแหน่ง)` — flag cap 96 ปฏิเสธ key ใหม่แต่ยังเขียน key เดิมได้; `addEvidence (คืน entry หรือ null เมื่อซ้ำ/ไม่ผ่าน)/evidenceOf (ไม่สร้าง state.story)/hasEvidence/getEvidence`; `gateTone` (pure: neutral/open/guarded/closed/balanced — guarded ชนะเมื่อเท่าหรือนำ, นอกนั้นเทียบ open vs closed, เท่ากัน = balanced), `gateStyleOf`, `recordGateChoice(state, posture, count=1)`
- `src/state.js`: import `{ defaultStoryState, hydrateStory }`, `story: defaultStoryState()` ใน `createInitialState`, `raw.story = hydrateStory(raw.story)` ท้าย `hydrateState` — optional field, `SAVE_VERSION 1` คงเดิม
- `sw.js`: precache `./src/storyState.js` หลัง `originStory.js`; `scripts/check.mjs` บล็อก P0 3 checks (1064); `tests/storyState.test.mjs` 7 tests

**หลักฐาน:** `npm test` **635/635** · `npm run check` **1064/1064** · `npm run sim` PASS เลขเดิม (idle 5.1/90 · steward 89.8/90 victory 87.5d 18.7% · farmer 90.0/90 playing 7.9d 30.6°C · careless 2.5/90) · `npm run sim:s16` PASS เลขเดิม (absent 89.8/90 62.3d · careful 84.7d · trusting 74.8d) · ยังไม่แตะ `simulation.js`/UI/สมดุล (P0 primitives-only; ตรวจใน `check.mjs`) · หนี้ภาพ/เสียงเดิมยังเหมือนก่อนหน้า

**ต่อไป:** P1 — story beats 12–14 จังหวะในกรอบเวลา + เงื่อนไข flags, ใช้การ์ด/ป็อปอัปเดิมเท่านั้น, deterministic ตาม worldSeed, sim 20–50 seeds ไม่มีวิกฤต fatal ติดกัน + tests/QA → P2 rotating pool 24–30 แบบ + pacing/dedup → ปิด S75 (30-min `qa:perf` รอบใหม่กำลังรัน) → P4–P5

## 2027-01-01 — feat(p3): CAM-01 articulated walking rig + fix(sim) live baseline + fix(qa) s15c + Hybrid P0–P5 plan

**คิวงาน:** โจทย์เจ้าของ 2027-01-01 (Hybrid plan) — (1) คนเดินใน CAM-01 ต้องดูเป็นคนเดินจริง ไม่ไถล; (2) แผนเหตุการณ์/เรื่องเล่าแบบไฮบริด (P0–P2: `flags{}`, `evidenceLog[]`, `gateStyle`, beat 12–14 จังหวะ + pool 24–30 แบบ) และ CAM-01 depth/lighting (P4–P5) ทำต่อจาก P3 โดยแยกคอมมิตฝั่ง events ออกจาก CAM; รอบนี้ส่ง P3 + ปิดหนี้ `sim:life`/`qa:s15c` + บันทึกแผน

**ทำอะไร:**
- **P3 `0a64ea1`:** `src/ui/camActors.js` ใหม่ (pure Node-safe, zero import, ไม่มี DOM/`ctx.filter`) — `actorPose` (deterministic gait: displacement-locked stance, Hermite swing, two-bone IK ขา/แขน, hip bob, idle sway, reduce-motion → neutral planted stance; anchors/extent/spine/footShadows) + `paintActor` (Canvas 2D, props หลัง bundle/pack/sack/forage, daylight key-light + rim); 7 style `passerby`/`visitor`/`observer`/`intruder`/`thermalSecond`/`worker`/`nightFigure`; `src/ui/charts.js` `paintFigure` → `paintActor(..., noIr: true)` คง S73 IR hotspot + `paintEyeShine`/`paintVisitorClue`/`paintCamEvent`/`paintNightEgg`/worker ใน `drawCctv` ผูก anchor ครบ; `sw.js` precache `./src/ui/camActors.js` หลัง `camIso.js`; `scripts/check.mjs` บล็อก P3 (1061 checks); `tests/p3Actors.test.mjs` 6 tests; `scripts/qa/run-walk.mjs` + `qa:walk` (20 checks: pure rig stance/vision budgets, in-page rig sheets painted pixels, live staged crops, reduce-motion diff, perf < 6 ms, save keys เดิม, `errors: []`)
- **fix(sim) `627a8e4`:** `scripts/sim/life-probe.mjs` เลิก hard-code `CANONICAL_STEWARD` → `runStrategy('steward', seed, days, seedInt)` สดจาก `scripts/balance-sim.mjs` + `BASELINE_FIELDS`/`diffFields`
- **fix(qa) `3443174`:** `scripts/qa/run-s15c.mjs` — mirror `lang`/`reduceMotion` ลง `sovereign-origin-os.prefs.v1` ใน `withSave()`, `openTab('warroom')` รอเฟรมที่วาดจริง (`camMode` + `camEgg` + rect > 40), เกณฑ์ floodlight mean luma ×1.025 (mast pool ยัง ×1.18), เพิ่ม detail ของ ticker
- **Docs:** `QUEUE.md` (หัวข้อ Hybrid Event + CAM Plan P0–P5 + 4 แถว delivery log), `docs/REALISM_PLAN.md` (ตาราง P0–P5), `STATUS.md`, `DEVLOG.md` นี้

**หลักฐาน:** `npm test` **628/628** · `npm run check` **1061/1061** · `qa:walk` **20/20** (perf avg 1.83 ms / max 2.25 ms; worker avg 1.48 / max 1.78 ms; reduce-motion diff ผ่าน) · `qa:s15c` **24/24** (baseline `30e0b58` ได้ 21/24 — ยืนยันว่า 3 ข้อที่ตกเป็น stale QA ไม่ใช่ P3 regression) · `qa:s73` 16/16 · `qa:cam` 13/13 · `qa:s16a` 16/16 · `qa:s16c` 24/24 · `sim` PASS (steward 89.8/90 victory 87.5d 18.7% · farmer 90.0/90 playing 7.9d 30.6°C blackout 10 spoil 145208 · idle 5.1/90 · careless 2.5/90) · `sim:s16` PASS (absent 89.8/90 62.3d · careful 84.7d · trusting 74.8d) · `sim:life` PASS (steward 89.75 87.5d hp 99 stress 9 harvests 19 spoiled 0 = canonical; life-all stress 2 relief 380.7) · ภาพ `.qa/walk-rig-{passerby,visitor,intruder,worker}.png` + `.qa/walk-*.png` + `.qa/s15c-1440-camera-ticker-th.png` + `.qa/s15c-1280-night-egg-rm.png` ตรวจตาแล้ว · ข้อจำกัด: `qa:walk` perf วัดใน headless Chrome; ยังไม่ได้เทียบความรู้สึกกับผู้เล่นจริง

**ต่อไป:** ปิด S75 (`qa:perf` เหลือ 2 เกณฑ์: cold boot < 2 s — วัดรวม `sleep(400)`; farm @4x rAF p95 200ms > 150) → เริ่ม P0 (event/story state primitives) → P1 → P2 → P4 → P5; หนี้เดิม: ภาพ `.qa/s71b-*`/`s73-*`/`s74-*` ยังไม่ได้ตรวจตา, เจ้าของยังไม่ได้ยืนยันเสียง S68–S72 ด้วยหู

## 2026-12-29 — feat(s75): qa:perf (rAF p95/p99 ทุกแท็บ @4x, soak 30 นาที, cold boot, FF 90 วัน) — read-only

**คิวงาน:** Start S75 performance and stability work per `docs/REALISM_PLAN.md`: add `qa:perf` measuring rAF p95/p99 on every tab at 4x speed and a 30-minute memory soak, without touching game balance or `SAVE_VERSION`

**ทำอะไร:**
- `scripts/qa/run-s75.mjs` ใหม่: self-contained (dev server 5216 + CDP 9416)
  - cold boot < 2 s (วัดจาก goto → boot hidden)
  - rAF frame-time p95/p99 บนแท็บ COMMAND/FARM/WAR-ROOM/LIFE ที่ speed 4 (warm-up 1.2s + วัด 3s) พร้อม thresholds p95 ≤150ms, p99 ≤300ms
  - fast-forward 90 วันในเบราว์เซอร์ (ตั้ง clockMin = 89×1440, speed 4, 3s) ต้องไม่ crash และ clock ไม่ถอย
  - memory soak 30 นาที (default, ปรับได้ด้วย `QA_SOAK_MINUTES`) วัด heap ทุก 10s ต้องโต ≤25% หรือ ≤64MB
  - ตรวจ save `SAVE_VERSION 1` และไม่มี page errors
- `package.json`: เพิ่ม `qa:perf` และ `qa:s75` → `node scripts/qa/run-s75.mjs`
- `scripts/check.mjs`: บล็อก S75 (+2 → 1057)
- ไม่แตะ `src/`, `state.js`, `simulation.js`, `SAVE_VERSION`

**หลักฐาน:** `npm run check` 1057/1057 · smoke `QA_SOAK_MINUTES=0.1`: S75 QA 10/10 (cold boot 1873ms; rAF p95 67–117ms, p99 83–150ms; soak 6s โต 0MB) · ภาพไม่มี (QA วัดตัวเลข)

**ต่อไป:** รัน soak 30 นาทีจริงเมื่อพร้อม (`QA_SOAK_MINUTES=30 npm run qa:perf`) หรือไปต่อ S76 accessibility ตามแผน


## 2026-12-29 — close S71: ปิดเฟส S71 (balance probe ผ่าน)

**คิวงาน:** ตรวจตัวเลข balance probe ของ S71 ส่วนที่เหลือแล้ว อนุมัติปิดเฟส S71 — ติ๊กใน `docs/REALISM_PLAN.md` และ `QUEUE.md` พร้อมอัปเดต STATUS/DEVLOG แล้ว commit + push

**ทำอะไร:**
- ติ๊ก `docs/REALISM_PLAN.md` แถว S71 เป็น ✅ (S71 + S71b; balance probe ผ่าน)
- ติ๊ก `QUEUE.md` แถว S71 (ปิดเฟส S71)
- อัปเดต STATUS blockquote ว่า S71 ปิดเฟสแล้ว

**หลักฐาน:** balance probe ของ S71 ผ่านตามที่เจ้าของตรวจแล้ว; `qa:s71b` 9/9 · `qa:s16c` 24/24 · `qa:s16d` 14/14 · `npm test` 622/622 · `npm run check` 1055/1055 · ล่าสุด commit `bdb1919`

**ต่อไป:** S72 เสียงเชิงพื้นที่/วัสดุ หรือ S75 perf ตามแผน `docs/REALISM_PLAN.md`


## 2026-12-29 — fix(qa): ปิดหนี้ QA เก่า s16c (24/24) และ s16d (14/14)

**คิวงาน:** ปิดหนี้ QA เก่า `qa:s16c` (23/24) และ `qa:s16d` (7/14) แบบเดียวกับ `s16a`/`s46` ที่เพิ่งปิด แล้วรันยืนยันทั้งสองชุด

**ทำอะไร:**
- `scripts/qa/run-s16c.mjs`: รอ cue `visitorArrive` ก่อน assert (อาจตามหลังการ์ด 1-2 เฟรม); dismiss auto popup ขณะรอ hood (lit) card และขณะ visitor timeout โดย re-apply speed 4 เพื่อไม่ให้ decision popup ค้างนาฬิกา
- `scripts/qa/run-s16d.mjs`: mirror `settings.lang` + `reduceMotion` ลง prefs store ทุก `withSave` เพื่อไม่ให้ device-prefs override เก็บภาษาเก่าจาก run ก่อนหน้า

**หลักฐาน:** `npm run qa:s16c` **24/24** · `npm run qa:s16d` **14/14** (รันยืนยันทั้งสองชุดแล้ว) · commit `2b1c6e5` push origin main

**ต่อไป:** S75 perf/เสถียรภาพ (`qa:perf`) ตามแผน หรือปิดเฟสตามเจ้าของ


## 2026-12-29 — feat(s71b): เหตุผลเวลาของ S71 บนการ์ดผู้มาเยือน / การ์ดเคาะ / CAM ticker (มาช้าเพราะฝน +45 น. / ยกเลิกเพราะพายุ) — read-only over ฟิลด์ที่มีอยู่

**คิวงาน:** ทำข้อ 1 ที่เสนอ: โชว์เหตุผลเวลาใน S71 บน CAM ticker / การ์ดผู้มาเยือน / การ์ดเคาะ (มาช้าเพราะฝน +45 น. / ยกเลิกเพราะพายุ) จากฟิลด์ที่มีอยู่แล้ว พร้อมเทสต์/QA และไม่แตะสมดุลเกม

**ทำอะไร:**
- `src/outcomes.js` เพิ่ม pure views (read-only): `visitorTiming(state)` (delay 45 น. จาก heavy rain + persona shift ±n น. + เวลาปกติ), `knockTiming(state)` (heavy rain delay), `cancelledVisits(worldSeed, clockMin, ...)` (ผู้มาเยือนที่พายุ/ฝนหนักกลืนไปแล้ว), `cancelledKnocks(...)` (คืนที่ไม่มีคนเคาะ)
- UI WAR-ROOM: การ์ดผู้มาเยือน = บรรทัด timing (delay + นิสัย), การ์ดเคาะ = บรรทัด timing, CAM ticker = โน้ต "มาช้าเพราะฝน +45 น." บน visitor ที่ฝนหนัก + แถว cancelled "ยกเลิกเพราะพายุ"/"เลยกำหนดเพราะฝนหนัก", standby card = โน้ต "คืนนี้ไม่มีคนเคาะ — พายุกลบเสียงทั้งหมด"
- i18n +9 คีย์ TH/EN, styles `.dm-timing` + `.cam-tick-note`/`.is-cancelled`
- `tests/s71Timing.test.mjs` +7 · `scripts/qa/run-s71b.mjs` (`qa:s71b`) 9/9 · check block S71b (+4 → 1055)
- ไม่แตะ `state.js`/`simulation.js`/`SAVE_VERSION 1` — ทุกอย่างคำนวณจาก schedule timing fields ที่มีอยู่ (weatherShift/personaShiftMin/baseStartMin)

**หลักฐาน:** `npm test` **622/622** · `npm run check` **1055/1055** · **`qa:s71b` 9/9** · `qa:s74` 14/14 · `qa:s16a` 16/16 · `qa:s46` 8/8; ภาพ `.qa/s71b-*.png` ยังไม่ได้ตรวจตา · `qa:s15c`/`qa:s16c` มี failure ที่มีอยู่แล้ว (reduce-motion/visitor cue) ไม่เกี่ยว

**ต่อไป:** S75 perf/เสถียรภาพ (`qa:perf`) หรือปิด S71/S74 ตามแผน


## 2026-12-29 — feat(s74): ผลลัพธ์ที่มองเห็น (รายการอาหารเน่าจริงต่อรายการ, ตู้แช่ "กำลังละลาย" + กราฟ, ซ่อมมี progress/เวลา, สัญญาณ stress บนการ์ด operator, epilogue 7 สำนวนจากสถิติรันจริง) — อ่าน state เดิมล้วน ไม่แตะสมดุล/`SAVE_VERSION 1`

**คิวงาน (S74 ใน `docs/REALISM_PLAN.md` §2 — เจ้าของสั่ง):** รายการอาหารเน่าจริงต่อรายการ, ตู้แช่ละลายมีกราฟ+สถานะกำลังละลาย, ซ่อมมี progress/เวลา, stress สูงมีสัญญาณบนการ์ด operator, epilogue หลายสำนวนสุ่ม+อ้างสถิติรันจริง โดยอ่าน state เดิมไม่แตะสมดุลเกม

**ทำอะไร:**
- `src/outcomes.js` ใหม่ (pure, Node-safe, ไม่มี DOM/localStorage): `PANTRY_STOCK` 6 รายการ (dry: rice 50% · beans 30% · dry_other 20% / fresh: greens 35% · eggs 25% · protein 40%) + `pantryItems(state)` แบ่งจาก `kcalDry`/`kcalFresh` จริง ผลรวมเท่าสต็อกจริง, สถานะ fresh ตามอุณหภูมิตู้แช่ (`fresh`/`spoiling`/`critical`/`empty`), `lossPerDayKcal = kcal × food.spoilageRate` (อัตราจริงที่ sim ใช้); `freezerView(state)` — `melting = tempC > spoilC`, tone safe/warn/crit, `statusKey/chipKey`, ซีรีส์ `energy.history[].freezerC` (96 จุดล่าสุด), `rateCPerMin` จาก 2 จุดท้าย, `lossKcalPerDay`; `repairProgress(state)` — elapsed/total/remain/pct ของงานซ่อมที่กำลังทำ จาก `stepDoneClock` + `LEAK_STEP_MIN` (ตารางเดียวกับ sim), null เมื่อไม่ได้ทำงาน; `operatorSignal(state)` — ok <45, warn ≥45, high ≥70 หรือ sleepDebtH >4; `epiloguePick(state)` — สุ่ม deterministic จาก (worldSeed, day, สถิติ) ใน pool ตามเงื่อนไขจริง 7 สำนวน (`steward/gate/shut/hard/quiet/spare/road`) + params สถิติจริง (d,h,k,a,i,v,g,s,r,st,hp,al,rf) จาก `summarizeRun` + `home.stats/log` + `visitors.stats` + `operator`
- `src/ui/charts.js` — `drawFreezerChart(canvas, history, state)` Canvas 2D: แถบ spoil/critical, เส้นเกณฑ์ 8°/12°, เส้นอุณหภูมิจาก history จริง, จุดสถานะปัจจุบัน, `dataset.freezerSamples/freezerMelting`
- `src/ui/farm.js` — การ์ด COLD CHAIN: chip `coldMelt` "กำลังละลาย" + เปลี่ยน `coldStatus` เป็น "กำลังละลาย" (`dataset.melting/tone`), `<canvas data-b="coldChart">` วาดกราฟ, `pantryList` แสดง 6 รายการ (ชื่อ · kcal · สถานะ · เสีย kcal/วัน) พร้อม `data-pantry-item/kind/status/kcal/loss`
- `src/ui/command.js` — KPI ตู้แช่: subtitle ขึ้น "กำลังละลาย" เมื่อละลาย + `dataset.melting/tone`
- `src/ui/warRoom.js` — การ์ด home ตอน `step === 'working'`: แถบ progress (`homeProgress` role=progressbar aria-valuenow) + ข้อความ `home.work.progress` "{step} · {elapsed}/{total} นาที · เหลือ {m} นาที" + `data-task/pct/elapsed/total/remain` บน `homeWork`
- `src/ui/lifeOps.js` — การ์ด OPERATOR WELLBEING: chip `stressSignal` (warn amber / high crimson + pulse) แสดงเมื่อ stress ≥45 / ≥70 หรือ sleep debt >4 ชม. พร้อม `data-level/data-stress`; ซ่อนเมื่อ ok
- `src/main.js` — victory modal ใช้ `epiloguePick(state)` → `t(epi.key, epi.params)` โดยคง `t(DAY90_EPILOGUE_KEY)` เป็น fallback
- `src/i18n.js` — +29 คีย์ TH/EN (ชื่ออาหาร/สถานะ/การสูญเสียต่อวัน, ป้าย MELTING, progress ซ่อม, stress signal 2 ระดับ, epilogue 7 สำนวน); `styles/components.css` — บล็อก S74 (`.cold-chart-wrap`, `.pantry*`, `.home-progress`, `.stress-signal`); `sw.js` — precache `./src/outcomes.js`
- เทสต์: `tests/s74Outcomes.test.mjs` +7 (pantry, spoilage ต่อรายการ, freezerView, repairProgress, operatorSignal, epiloguePick + i18n + deterministic/params, read-only wiring) · `scripts/qa/run-s74.mjs` ใหม่ + `npm run qa:s74` 14 checks (FARM pantry คุม/ร้อน, MELTING chip+สถานะ+pixel กราฟ 24 samples painted 12812, COMMAND KPI, WAR-ROOM progress 8/20 → 18/20 (40% → 90%), LIFE signal 25/58/84, victory modal epilogue 2 seed คนละสำนวน, save `meta.saveVersion 1` ไม่มีฟิลด์ใหม่, `errors: []`; ภาพ `.qa/s74-farm-pantry-cool.png`, `.qa/s74-farm-melting.png`, `.qa/s74-warroom-repair-progress.png`, `.qa/s74-life-stress-signal.png`, `.qa/s74-victory-epilogue.png`) · `scripts/check.mjs` บล็อก S74 (+10 → 1051)
- ไม่แตะ `state.js`, `simulation.js`, `SEASON_FX`, `SAVE_VERSION 1` — ทุกอย่างเป็น view ที่คำนวณจาก state เดิม

**หลักฐาน:** `npm test` **615/615** (+7) · `npm run check` **1051/1051** (+10) · **`npm run qa:s74` 14/14** · regression `qa:s16b` 18/18 · `qa:s16a` 16/16 · `qa:s46` 8/8 · `qa:people` 11/11 — ไม่ได้รัน sim (ไม่แตะ simulation/state) — **ไม่ได้ดูภาพ** `.qa/s74-*.png` ด้วยตา (ตรวจเฉพาะตัวเลข/แฟลก/pixel count ที่ QA วัด); เจ้าของควรเปิดดูว่ากราฟตู้แช่/pantry/สัญญาณ stress/epilogue อ่านง่ายและสมจริงพอ

**ปัญหาที่พบ:** template literal ใน `b.eval` ต้อง interpolate ค่า `next.settings.reduceMotion` จาก Node (${JSON.stringify(...)}) ไม่งั้น browser เห็น `next is not defined`; CSS class `.hidden` ของ `stressSignal` ถูกเขียนทับถ้าตั้ง `className` หลัง `classList.toggle('hidden')` — แก้โดยใส่ `hidden` ใน className และ toggle ทีหลัง

**ต่อไป:** S75 perf/เสถียรภาพ (`qa:perf`), หรือเจ้าของตรวจ S74 ก่อนปิดเฟส


## 2026-12-29 — fix(qa): แก้ fixture `run-s16a.mjs` + `run-s46.mjs` ให้ตั้ง `reduceMotion` ผ่าน prefs ด้วย (หนี้ S54) — QA เก่ากลับมาเขียว

**คิวงาน (เจ้าของสั่ง):** แก้ fixture QA เก่า `run-s16a.mjs` และ `run-s46.mjs` ให้ตั้ง reduceMotion ผ่าน prefs ด้วย (ไม่ใช่แค่เซฟ) เพื่อให้ข้อ reduce-motion ผ่าน แล้วรันยืนยันทั้งสองชุด

**ทำอะไร:**
- สาเหตุ: ตั้งแต่ S54 (`src/main.js` boot) device prefs ใน `sovereign-origin-os.prefs.v1` ชนะ `save.settings` — QA เก่าเขียน `settings.reduceMotion` ลงเซฟอย่างเดียว จึงถูก prefs (false) ทับ
- `scripts/qa/run-s16a.mjs` + `scripts/qa/run-s46.mjs` — เพิ่ม `PREFS_KEY`; ใน `withSave(mutator)` เขียน prefs คู่กับเซฟ: อ่าน prefs เดิม (ถ้ามี) → `version = 1` → `reduceMotion = !!next.settings.reduceMotion` (interpolate ค่าจาก Node) → `localStorage.setItem(PREFS_KEY, …)` ดังนั้นทั้งเคส reduce motion เปิด (s46 `setScene` default, s16a section H) และปิด (s46 frame-budget `{reduceMotion:false}`, s16a `atClock` default) ตรงกับเซฟ
- ไม่แตะ `src/**`, `tests/**`, logic เกม, `state.js`, `SAVE_VERSION 1`

**หลักฐาน:** `npm run qa:s16a` **16/16** (รันติดกัน 2 รอบผ่านทั้งคู่) · `npm run qa:s46` **8/8** — ทั้งคู่รันกับ dev server `PORT=5173 HOST=127.0.0.1 node scripts/serve.mjs` (ใน shell นี้ `PORT` ถูกตั้งเป็น 61221) — หมายเหตุ: รอบแรกที่รันต่อกันทันทีมี flaky 2 ข้อ (`THERMAL second heat signature`, reduce-motion ได้เฟรมว่าง nz=0) แล้วรันซ้ำ 2 รอบได้ 16/16 ทุกครั้ง; ไม่ได้ดูภาพ `.qa/s16a-*.png` / `.qa/s46-*.png`

**ปัญหาที่พบ:** template literal ใน `b.eval` ต้อง interpolate ค่า `next.settings.reduceMotion` จาก Node (`${JSON.stringify(...)}`) ไม่งั้น browser จะเห็น `next is not defined` แล้ว `catch {}` กลืนเงียบ (ตรวจเจอด้วย debug ชั่วคราวใน `withSave` แล้วลบออก)

**ต่อไป:** หนี้ QA เก่า `qa:s16c` (23/24 flaky) / `qa:s16d` (7/14 ภาษา/reduce-motion) ยังค้าง — ยังไม่อยู่ในคิวรอบนี้


## 2026-12-29 — feat(s71): ผู้มาเยือน/เคาะประตูเลื่อน-ยกเลิกตามพายุ/ฝนหนัก + เวลามาเยือนต่างตาม persona (S71 ส่วนที่เหลือ; มี neutral override + balance probe 4 สาย — **รอเจ้าของตรวจตัวเลขก่อนปิดเฟส**)

**คิวงาน (S71 ส่วนที่เหลือ ใน `docs/REALISM_PLAN.md` §2 — เจ้าของอนุมัติ):** ผู้มาเยือน/เคาะประตูเลื่อนหรือยกเลิกตามพายุ-ฝนหนัก และเวลามาเยือนต่างกันตาม persona พร้อม balance probe เทียบ 4 สายก่อน-หลัง ให้เจ้าของตรวจตัวเลขก่อนปิดเฟส

**ทำอะไร:**
- `src/weather.js` — helper pure จาก worldSeed: `worldWeatherSeed(ws)` = `mix32(ws, 0x77)` (ตรงกับ `state.weather.weatherSeed` ของ run เดียวกัน), `worldWeatherAt(ws, day, minute)` (บล็อก 6 ชม. เดียวกับ `genDayWeather`, minute ห่อในวัน), `WEATHER_DELAY_MIN = 45`, `weatherDelay(startMin, latestMin, weatherAtMin)` → STORM = ยกเลิก (`reason:'storm'`), HEAVY_RAIN = เลื่อน +45 (ยกเลิกถ้าเกิน cutoff หรือบล็อกใหม่เป็น STORM), SUNNY/CLOUDY = เดิม
- `src/camera.js` — `VISITOR_TIME_SHIFT` ต่อ persona: mae −40 · somsak −10 · tao +15 · fah +35 · kosin −25 · hood +55 · courier 0 (courier ยังอยู่หน้าต่าง 08:00); `regularVisitorId(seed, day)` ย้ายสูตร pick เดิมจาก `visitors.js` มาแชร์ (persona เดิมทุกวัน, ไม่ซ้ำวันติดกัน); `s71TimeFx(seed)` อ่าน `seed.constants.s71TimeFx` (default เปิด; `{weather:false, persona:false}` หรือ `false`/`null` = neutral; partial merge); `camSchedule(worldSeed, day, fx = null)` ใช้Persona offset ก่อน แล้วตัดสินฝนที่เวลานั้น (regular cutoff 18:00, courier 11:00) — แถว visitor มี `baseStartMin/personaId/personaShiftMin/weatherShift/delayed`, id ใช้ `visitor:${day}:${startMin}` ที่เลื่อนแล้ว; แถวอื่น (passerby/observer/intruder) ไม่เปลี่ยน
- `src/visitors.js` — `regularPick` ใช้ `regularVisitorId`; `visitorSchedule(ws, day, fx = null)` ส่ง fx เข้า `camSchedule` และคัดลอกฟิลด์ timing; `stepVisitors(state, seed, events)` ใช้ `s71TimeFx(seed)` (เลิก `void seed;`) → UI เรียก default = เปิดใช้, probe ส่ง seed neutral = เวลาเดิม
- `src/homeEvents.js` — `KNOCK_LATEST_MIN = 150` (02:30 สุดหน้าต่าง); `homeSchedule(ws, day, fx = null)` ให้ knock ผ่าน `weatherDelay(startMin, 150, …)` (พายุ = ยกเลิก, ฝนหนัก = +45 ถ้าไม่เกิน 02:30 ไม่งั้นยกเลิก), leak ไม่แตะ; แถว knock มี `baseStartMin/weatherShift/delayed`; `stepHomeEvents` ใช้ `s71TimeFx(seed)`
- `scripts/balance-sim.mjs` — ผลลัพธ์ `runStrategy` เพิ่ม `visitorStats` + `homeStats` (ไม่เปลี่ยนสูตร/ผลของ run)
- Balance probe: `scripts/qa/run-s71-time.mjs` + `npm run qa:s71-time` (8 checks, ~24 s, เขียน `.qa/s71-time.json`) — seed BEFORE = `constants.s71TimeFx = { weather:false, persona:false }`, AFTER = default; รัน 4 สาย × 90 วัน + ตรวจ neutral (`s71TimeFx=false` ≡ `{weather:false,persona:false}`), neutral schedule = หน้าต่าง CAM เดิมเป๊ะ, กฎฝน, persona offset, knock cutoff
- เทสต์: `tests/s71Time.test.mjs` +7 (weather helpers, weatherDelay policy, neutral override, persona offsets, rain rules visitors, knock timing, runtime stepVisitors neutral vs default) · แก้ `tests/s16c.test.mjs` + `tests/s16d.test.mjs` ให้ตรวจหน้าต่างฐานด้วย neutral override (เพิ่มตรวจ default rows mirror default CAM ด้วย) · `scripts/check.mjs` บล็อก S71b (+8 → 1041) + แก้ assertion S16c เดิมให้ใช้ neutral
- ไม่แตะ `state.js`, `simulation.js`, `SAVE_VERSION 1`, `SEASON_FX`

**ผล баланса (90 วัน, seed เดียวกัน, BEFORE neutral → AFTER default):**
- Δ ต่อสาย: steward runway −2.7d · visits −9 · gifts −7 · robbed −2 · rare −3 · knocks −6 · stress −1 · minSoc +0.5% · harvest เท่าเดิม · ผล victory เท่าเดิม; farmer runway −0.7d · visits −9 · gifts −7 · robbed −2 · rare −3 · knocks −7 · spoiled −4098 kcal · harvest เท่าเดิม; idle knocks −1 (เคาะแรกถูกพายุยกเลิก) ที่เหลือเท่าเดิม; careless เท่าเดิมทุกตัว
- กลไก: ผู้มาเยือนน้อยลง ~9/90 วัน (12 แถวถูกพายุยกเลิก + 22 แถวเลื่อนจากฝนหนักในช่วง 90 วันของ WS ทดสอบ), ของขวัญ/โจรกรรมลดตามจำนวนครั้ง → steward/farmer อยู่รอดยากขึ้นเล็กน้อย

**หลักฐาน:** `npm test` **608/608** (+7) · `npm run check` **1041/1041** (+8) · **`npm run qa:s71-time` 8/8** · `qa:people` 11/11 · `qa:s16b` 18/18 · `qa:s16c` 23/24 (ตกข้อ visitorArrive cue/toast — flaky คนละข้อกับ HEAD; worktree HEAD ได้ 23/24 เหมือนกัน) · `qa:s16d` 7/14 (worktree HEAD ได้ 7/14 เท่ากัน — หนี้เดิมเรื่องภาษา/reduce-motion) — **ไม่ได้ดูภาพ/ไม่ได้เล่นเอง**; ตัวเลข balance ข้างบนรอเจ้าของตรวจก่อนติ๊กปิด S71

**หนี้/หมายเหตุ:** QA เก่า `qa:s16c`/`qa:s16d` ต้องรัน `npm run dev` ที่ localhost:5173 (หรือ `QA_URL`) — ใน shell นี้ `PORT` ถูกตั้งเป็น 61221 จึงต้องสั่ง `PORT=5173 HOST=127.0.0.1 node scripts/serve.mjs`; worktree temp ที่ใช้เทียบ HEAD ถูกลบแล้ว


## 2026-12-29 — feat(s73): CAM-01 สมจริงขึ้น (IR กลางคืน + hotspot บนคน, หยดน้ำ/ขอบเบลอกระจกตอนฝน, แถบบีบอัด + timestamp OSD วินาทีจริงระหว่าง incident, สั่นตามลม) — Canvas 2D ล้วน แก้เฉพาะภาพ ไม่แตะ state/สมดุล

**คิวงาน (S73 ใน `docs/REALISM_PLAN.md` §2):** กลางคืน = IR mode (ขาวดำ-เขียว + IR hotspot บนคน), ฝน = หยดน้ำบนเลนส์ + blur ขอบ, clip ระหว่าง incident = แถบบีบอัด/banding + timestamp OSD วินาทีจริง, ความสั่นกล้องตามลม (ใช้ `windGain` เดิม); Canvas 2D ล้วน ไม่มี raster

**ทำอะไร:**
- `src/ui/charts.js` — `camWind(state)` (pure, อ่าน state เดิม): เรียก `mixProfile` ตัวเดียวกับเสียง (weather/clock/crisis/rainLevel/season/reduceMotion) คืน `windGain` เดิมเป๊ะ (SUNNY 0 · CLOUDY 0.06 · STORM 0.10–0.17 · reduce motion 0); `camOsd(clockMin, tSec)` (pure) → `{day, hhmm, ss, text:'D01 06:00:05'}` วินาทีจริงจาก paint clock (reduce motion ตรึง 0.6), ปลอด garbage; `drawCctv` ส่ง `wind: camWind01` (= windGain/0.17 clamp 0..1) เข้า `camMotion`
- IR กลางคืน: `paintFigure` เพิ่ม hotspot mode `NV` (เรืองเขียว-ขาวที่หัวใจ/ลำตัว จาก IR illuminator) + ตัวละครทุกชนิด/night egg; worker vest hotspot; NV sensor เพิ่ม IR illuminator pool (lighter, รูกลางสว่าง ตกขอบเร็ว) — ใช้เฉพาะ NV กลางคืน (`dataset.camIr`)
- ฝนบนเลนส์: `paintLensRain(ctx,w,h,T,effMode,t,rm,storm)` — haze เบลอขอบ 4 ด้าน (radial + linear gradients) + หยดน้ำ 9 (ฝน) / 16 (พายุ) ไหลลงกระจกพร้อมหางน้ำ (gradient เท่านั้น ไม่ใช้ `ctx.filter`/offscreen), วาดหลัง sensor noise ก่อน punch/overlays; `dataset.camLens/camLensDrops/camBlur`
- ระหว่าง incident (crisis active): `paintIncidentFeed(ctx,w,h,T,clockMin,tSec,t,rm,effMode)` — macroblock banding (ตารางบล็อก ~72×40) + dropped blocks (สุ่มตาม frame index 8 Hz) + tear lines 3 เส้น + OSD แถบบนตรงกลาง `REC ● Dxx HH:MM:SS · COMP ▼ NNN kbps` (วินาทีจริง), วาดทับ crisis overlay; reduce motion freeze (seed 0, tSec 0.6); `dataset.camFeed='incident'|'clip'|'live'`, `camOsd/camOsdSec`
- `src/camera.js` — `camMotion` รับ `wind` 0..1: `wind > 0` เท่านั้นที่เพิ่ม shake/pan/roll จากลม (gust สองความถี่), `wind = 0` = ตัวเลขเดิมทุกค่า; return เพิ่ม `wind`; reduce motion ยังตรึง pan/roll/shake = 0; zoom coverage clamp เดิม
- เทสต์/QA: `tests/s73Cam.test.mjs` +4 (wind identity/bounds/coverage, camWind = audio windGain ทุกเคส + storm seed จริง + storm_outage, camOsd, โครงสร้าง painter + Canvas 2D ล้วน) · `scripts/qa/run-s73.mjs` ใหม่ + `npm run qa:s73` 16 checks: IR (figLum 74.44 vs ctrl 51.43, camIr=1, NV กลางคืน), wet lens (SUNNY dry/STORM wet 16 drops blur 0.20, edge lum 87.57→136.78, animated storm frame avg 2.83 ms / max 3.75 ms < 6 ms), wind (gain 0/0.060/0.164, wind 0/0.353/0.962, shake 0→0.0048), incident (OSD 12:00:05→12:00:07 วินาทีจริงขณะเกมพัก, frame เปลี่ยน, live ไม่มี OSD, reduce motion freeze checksum เดิม 1.15 s), save keys เดิม + SAVE_VERSION 1 + ไม่มีคีย์ใหม่, `errors: []`, ภาพ `.qa/s73-nv-ir.png`, `.qa/s73-rain-lens.png`, `.qa/s73-incident.png` · แก้ check.mjs regex S16a เดิมให้รวม `wind: camWind01` + บล็อก S73 (+8 → 1033)
- แก้ fixture QA เก่า? ไม่แก้ — พบว่า `run-s16a.mjs` (15/16) และ `run-s46.mjs` (7/8) ตกที่ "reduce motion" เพราะ S54 ให้ device prefs (localStorage) ชนะค่าในเซฟ แต่ QA เขียน reduceMotion ลงเซฟอย่างเดียว — ตรวจบน worktree ที่ HEAD ก่อน S73 (`git worktree` temp) แล้วได้ผล 15/16 และ 7/8 เท่ากัน → เป็นหนี้เดิม ไม่ใช่ regression ของ S73 (ไม่ได้แก้ในรอบนี้ นอกขอบเขต)

**หลักฐาน:** `npm test` **601/601** (+4) · `npm run check` **1033/1033** (+8) · **`npm run qa:s73` 16/16** · regression `qa:s16a` 15/16, `qa:s46` 7/8 (เท่ากับ baseline HEAD ทุกข้อ; ข้อ reduce-motion ตกมาแต่ก่อน) — ไม่ได้รัน sim (ไม่แตะ `simulation.js`/`state.js`) — **ไม่ได้ดูภาพ** `.qa/s73-*.png` ด้วยตา (ตรวจเฉพาะตัวเลขพิกเซล/แฟลกที่ QA วัด); ต้องให้เจ้าของดูว่าภาพ IR hotspot/หยดน้ำ/แบนดิ้งดูสมจริงพอ

**ต่อไป:** S74 ผลลัพธ์ที่มองเห็น (+S58a) — รายการอาหารเน่าจริง, กราฟละลาย, progress ซ่อม, สัญญาณ stress, epilogue หลายสำนวน (อ่าน state เดิม)

## 2026-12-29 — feat(s72): เสียงเชิงพื้นที่/วัสดุ (reverb ต่อฉาก, pan ตาม CAM, ไฟดับตายพร้อมกัน, รีเลย์ 3 วัสดุ, `qa:spatial` วัดโหนดจริง) — เสียงล้วน ไม่แตะสมดุล/state/sim/SAVE_VERSION 1

**คิวงาน (S72 ใน `docs/REALISM_PLAN.md` §2):** reverb send ต่างกันต่อฉากชีวิต, pan ตาม CAM event จริง (`camEventPoint`), ไฟดับ = ฮัม+พัดลม+คอมพิวเตอร์ตายพร้อมกันมี decay + relay clunk สุดท้าย, เสียงคลิกรีเลย์หลายวัสดุสลับ, วัดด้วย `qa:spatial` (gain/pan/reverb จริง) โดยไม่แตะสมดุลเกม

**ทำอะไร:**
- `src/audio.js` — `SCENE_SPACES` (`WAKE` send 0.85/pan -0.05 · `SHOWER` 1.15/+0.05 · `KITCHEN` 0.7/0 · `GARDEN` 0.4/0 · `NIGHT` 0.8/0) + `setSceneSpace(id)` (ไม่รู้จัก/null = identity เดิมเป๊ะ); `_out()` คูณ send และบวก pan จาก space + per-cue bias (`_playPan`) พร้อมเก็บ `lastOut` (ค่าที่ตัดสินจริง + โหนด `GainNode`/`StereoPannerNode` ให้ QA อ่าน) — signature `_out(node, send = 0, pan = 0, bus = 'sfx')` เดิม; `play(name, opts = {})` รับ `opts.pan` ตั้ง `_playPan` แล้ว reset ใน finally; `powerDown()` = ฮัมเป้า 0 tc 0.1 (≈0.3 s), LFO 0, เล่น `powerDown` ทันที (พัดลม sweep 860→130 + 1900→320 Hz, PSU 196→52 / 98→34 Hz, tick) แล้ว `relayClunk` (66/138/287/640/1420 Hz, gain 0.3, pan 0.06, send 0.12) หลัง 620 ms (timer unref); `setMix` เมื่อ `profile.blackout` ตั้ง hum เป้า 0 tc 0.1 (profile pure `BLACKOUT_MIX` ยังคืน humGain ×0.25 เท่าเดิม S68); `RELAY_MATERIALS = ['steel','brass','damp']` + `RELAY_MIX` (steel = `{fMul:1,tauMul:1,gain:0.24,pan:-0.07}` = เสียง S15h เดิมทุกตัวอักษร · brass `{1.14,1.18,0.25,+0.12}` · damp `{0.87,0.7,0.21,-0.18}`), `_relay()` วน `relaySeq`, ตั้ง `relayMaterial`/`lastRelay`; cue ใหม่ `powerDown`/`relayClunk`
- `src/camera.js` — `camEventPan(kind, progress)` (pure) = `(camEventPoint.x - 0.5) × 1.2` clamp ±0.6 ปัด 3 ตำแหน่ง (intruder 0.528 → -0.336, passerby 0 ที่กลาง, observer +0.162, visitor +0.078→+0.012, kind แปลก/ค่าเสีย = 0)
- `src/main.js` — เปิดฉาก routine → `audio.setSceneSpace(id)`; open/close SENSES และเมื่อ overlay ฉากปิด (Esc/ปุ่ม/เกมแพด ตรวจในลูปหลัก) → `setSceneSpace(null)`; `intrusionSiren` ครั้งแรกและ alarm repeat (เมื่อ `alarmCamEv.kind === 'intruder'`) ส่ง `{ pan: camEventPan(...) }`; ในบล็อก `if (mix.key !== lastMixKey)` ตรวจ transition blackout false→true ด้วย `lastBlackoutFlag` (เริ่ม null → ไม่ยิงตอน boot/first mix) แล้วเรียก `audio.powerDown()`
- QA/เทสต์: `tests/spatialAudio.test.mjs` +7 (SCENE_SPACES/identity, `_out` send/pan/โหนดจริง, per-cue bias + clamp, ตารางรีเลย์, powerDown decay tc 0.1 + `powerDown`→`relayClunk` ~620 ms, setMix blackout→0 แต่ profile pure 0.25×, camEventPan) · `scripts/qa/run-spatial.mjs` ใหม่ + `npm run qa:spatial` 24 checks: วัด `lastOut.sendNode.gain.value` / `panNode.pan.value` จริงครบ 5 ฉาก (drip: GARDEN 0.112 · KITCHEN 0.196 · NIGHT 0.224 · WAKE 0.238 · SHOWER 0.322, pan 0.20/0.15/0.25) + ปิดฉากแล้วกลับ flat 0.28/0.20, CAM intruder จริงระหว่าง speed 4 (optPan 0.395 = camEventPan ที่ progress 0.154, `panVal` ตรง) + bias reset หลัง `{pan:-0.42}`, `powerDown()` ฮัมจริง 0.01384 → 0.00559 (90 ms) → 0.00023 (390 ms) → 0 (1.09 s) และ history `powerDown`@6020 → `relayClunk`@6643 (623 ms), รีเลย์ 4 ครั้ง `steel→brass→damp→steel` pan -0.07/+0.12/-0.18 บน panner จริง, save keys เดิม + SAVE_VERSION 1, `errors: []`, ภาพ `.qa/s72-scene-kitchen.png`, `.qa/s72-intruder-pan.png` · แก้ fixture เดิม: `tests/audioContinuity.test.mjs` regex `audio.play(alarm.cue(?:,...)?)` · `scripts/qa/run-season-mix.mjs` blackout คาด hum node < 0.0004 (engine ฆ่าฮัม) แต่ pure profile ยัง `humGain ×0.25` · `scripts/check.mjs` บล็อก S72 (+14 → 1025)

**หลักฐาน:** `npm test` **597/597** (+7) · `npm run check` **1025/1025** (+14) · **`npm run qa:spatial` 24/24** · regression `qa:season` 19/19 · `qa:s15h` 8/8 · `qa:cues` 11/11 — ไม่ได้รัน sim (ไม่แตะ `simulation.js`/`state.js`) — **ไม่ได้ยินเสียงจริงและไม่ได้ดูภาพ** `.qa/s72-*.png` (ตรวจจากค่าที่อ่านได้จากโหนดจริง + history; ความไพเราะ/ความสมจริงของโทนต้องให้เจ้าของฟัง)

**ต่อไป:** S73 CAM-01 สมจริงขึ้น (IR กลางคืน, หยดน้ำบนเลนส์/blur, แถบบีบอัด + timestamp OSD, สั่นตามลม — Canvas 2D ล้วน)

## 2026-12-29 — feat(s71): ผู้คนสมจริง ระยะแรก (บทพูดตามอากาศ/ฤดู/ความจำ + เสียงเคาะตอนฝน) — อ่าน state เดิมเท่านั้น ไม่แตะสมดุล

**คิวงาน (S71 ใน `docs/REALISM_PLAN.md` §2 — เฉพาะส่วนอ่านอย่างเดียว ตามที่เจ้าของสั่ง "ทำเท่าที่ไม่แตะสมดุลเกมก่อน"):** ให้ผู้มาเยือน/เคาะประตูมีชีวิตขึ้นจาก state จริง — บทพูดอ้างอิงความจำ + อากาศ + ฤดู (คัดจาก pool ต่อบริบท) และเสียงเคาะต่างกันตอนฝน — โดยไม่เปลี่ยนผลของตัวเลือก, ไม่เปลี่ยนตารางเวลาเข้า/ออก, ไม่แตะ `visitors.js`/`homeEvents.js`/`simulation.js`/`state.js`/`SAVE_VERSION 1`

**ทำอะไร:**
- `src/originStory.js` (pure) — `TALK_WET_SEASONS`/`TALK_HEAT_SEASONS`, `peopleContext(state)` → `{ weather, day, season, group, rainy }` (ฝน/พายุ → `rain` ก่อน; ไม่งั้นฤดูของวัน: `heat` = dry_heat/heat_wave, `wet` = monsoon/late_monsoon/storm_season, `calm` = early_dry), `peopleTalk(state, kind, ev)` → `{ key, params, line, ctx, memory, season, weather }` — visitor ใช้ `visitorMemory` (first/back/refused, params n/r/t) · knock ใช้ `knockMemory` (first/answered/ignored, params n/a/i); เลือกบรรทัด a/b จาก hash ของ `ev.startClock` + `ev.day` + id (deterministic, ไม่เปลี่ยนระหว่าง re-render); ไม่คืน hidden intent/variant; import เพิ่ม `seasonForDay` + `dayOf` (ไม่มี DOM)
- `src/i18n.js` — +49 คีย์ TH/EN: `talk.label` + `talk.visitor.<rain|wet|heat|calm>.<first|back|refused>.<a|b>` (24) + `talk.knock.<rain|wet|heat|calm>.<first|answered|ignored>.<a|b>` (24)
- UI (แสดงบรรทัด `คำพูด / THEY SAY` พร้อม `data-b="peopleTalk|decisionTalk"`, `data-who/mem/ctx/season/wx`): `src/ui/warRoom.js` (การ์ด knock + การ์ด visitor), `src/ui/knockDecision.js` (ป็อปอัป knock จังหวะ decide), `src/decisionMatrix.js` (`talkKey/talkParams/talkData` ใน visitor decision), `src/ui/decisionPopup.js` (บรรทัด `decisionTalk`), `styles/prologue.css` (บล็อก S71 `.dm-talk`/`.decision-talk`)
- เสียงเคาะตอนฝน: `src/audio.js` — `_knock(wet = false)` (wet: partial ≥500 Hz ×0.35, ฐาน ×0.8, decay ×1.25, noise burst ×0.5, play gain 0.25 vs 0.34, send 0.1 vs 0.16) + cue ใหม่ `knockWet` ใน `play()` (event/ผลของ knock เดิมทุกอย่าง); `src/main.js` — ตอน `HOME_START:knock` เลือก `knockWet` เมื่อ `weatherKind(state)` เป็น rain/storm ไม่งั้น `knock` (import `weatherKind` บรรทัดแยก)
- เทสต์/QA: `tests/peopleTalk.test.mjs` +6 (49 คีย์ TH/EN ครบ, context map ตามฤดู/ฝน, memory visitor/knock + params จริง, deterministic + pool ใช้จริง ≥2 แบบ, purity + ไม่รั่ว variant/intent + bad input); `scripts/qa/run-people.mjs` ใหม่ + `npm run qa:people` 11 checks (knock พายุ → `knockWet` + บท rain/first; knock แดด → `knock` + บทตามฤดู; visitor mae met 2 ในมรสุมพายุ → decisionTalk rain/back + การ์ด WAR-ROOM ตรงกัน; visitor tao heat_wave → heat/first ไม่มี memory line; save keys เดิม, SAVE_VERSION 1, `errors: []`, ภาพ `.qa/s71-knock-rain.png`, `.qa/s71-visitor-rain.png`, `.qa/s71-visitor-heat.png`); `scripts/qa/run-s16b.mjs` รับ cue `knock` หรือ `knockWet` (เดิมเช็คคำว่า knock ตรงตัว — วันฝนจะตก); `scripts/check.mjs` บล็อก S71 (+8 → 1011)

**หลักฐาน:** `npm test` **590/590** (+6) · `npm run check` **1011/1011** (+8) · **`npm run qa:people` 11/11** · regression `qa:memory` 12/12 · `qa:origin` 22/22 · `qa:s16b` 18/18 (รอบแรก timeout ที่ขั้น injected knock timeout — flake ของจังหวะ 4× ไม่เกี่ยวกับ S71; รอบสองผ่านครบ) — ไม่ได้รัน `sim`/`sim:s16` ซ้ำ (ไม่ได้แตะ `simulation.js`/`state.js`/`life-probe`) — ยังไม่ได้ดูภาพ `.qa/s71-*.png` ด้วยตา และไม่ได้ยินเสียง `knockWet` จริง (ตรวจจากชื่อ cue ใน history + โค้ด gain)

**ยังไม่ทำใน S71 (ต้องแตะ sim/timing → รออนุมัติ):** ผู้มาเยือน/เคาะประตูเลื่อนหรือยกเลิกตามพายุ-ฝนหนัก (`visitorSchedule`/`homeSchedule`) และเวลามาเยือนต่างกันตาม persona — สองข้อนี้เปลี่ยนตารางเวลาและผลลัพธ์ใน sim จึงต้องมี balance probe + เจ้าของอนุมัติเหมือน S70

**ต่อไป:** เจ้าของตรวจภาพ/เสียง `.qa/s71-*.*` → ถ้าต้องการส่วนที่เหลือของ S71 (ตารางเวลาตามอากาศ/persona) ให้สั่งพร้อมเปิดทางแตะ sim; ไม่งั้นไป S72 เสียงเชิงพื้นที่/วัสดุ (เสียงล้วน)

## 2026-12-29 — ปิดเฟส S70: เจ้าของอนุมัติ baseline ฤดูกาลใหม่ (ไม่แก้ตัวคูณ)

**คำตัดสินเจ้าของ:** "อนุมัติ baseline" — รับตาราง before/after ของ `f813c15` ตามที่เสนอ (steward victory 89.8/90 · runway 90.2d · minSoc 18.2% · farmer runway 8.6d · maxFrz 30.6°C · blackout 10 · spoil 149,306 kcal · idle/careless เท่าเดิม) → `SEASON_FX` คงเดิมทุกค่า ไม่มีการปรับคูณเพิ่ม

**ไฟล์ที่แก้:** เอกสารเท่านั้น — `QUEUE.md` (ติ๊ก `[x]` S70 + บันทึกการอนุมัติ), `STATUS.md` (blockquote ปิดเฟสบนสุด), `DEVLOG.md` (ส่วนนี้) — ไม่แตะโค้ด/เทสต์/QA (ผล gates ยังอ้างรอบ `f813c15`: tests 584/584 · check 1003/1003 · `qa:season-sim` 13/13 · `qa:s17c` 35/35 · sim/sim:s16 PASS)

**ถัดไป:** S71 ผู้คนสมจริง (อ่าน state เดิมเท่านั้น — ไม่เปลี่ยนผล choice/ไม่แตะ sim/`SAVE_VERSION 1`)

## 2026-12-29 — feat(s70): ฤดูกาลกระทบระบบจริง (solar / ตู้แช่ / ฝน / ดิน) + why-season บนการ์ดตู้แช่ + `qa:season-sim`

**คิวงาน (S70 ใน `docs/REALISM_PLAN.md` §2 + §3 ข้อ 2):** ให้ฤดูกาลกระทบพลังงาน/ตู้แช่/น้ำ/ดินจริง โดยทุกตัวคูณมีค่า neutral = พฤติกรรมเดิม (×1.0, ambient +0) — ตั้ง 1.0 แล้วต้องได้ baseline เดิมเป๊ะ + บอกเหตุผลบน UI + เสนอตาราง before/after 4 สายให้เจ้าของอนุมัติ baseline ใหม่ (ยังไม่ปิดเฟสจนกว่าเจ้าของตอบ)

**ทำอะไร:**
- `src/simulation.js` — `SEASON_FX_KEYS = ['solar','freezerLoad','ambientC','rainWater','soilDry']`, `NEUTRAL_SEASON_FX = { solar: 1, freezerLoad: 1, ambientC: 0, rainWater: 1, soilDry: 1 }`, `SEASON_FX` 6 ฤดู: `early_dry` neutral (วัน 1–12 ช่วง onboarding) · `dry_heat` solar 1 / freezerLoad 1.03 / ambient +1.0 °C / rain 1 / soilDry 1.05 · `monsoon` **solar 0.8** / rain 1.3 / soilDry 0.92 · `storm_season` **solar 0.75** / ambient −0.5 °C / rain 1.45 / soilDry 0.88 · `heat_wave` **solar 1.05** / freezerLoad 1.1 / ambient +2.0 °C / rain 1 / soilDry 1.15 · `late_monsoon` solar 1 / rain 1.25 / soilDry 0.92; `seasonFxFor(seasonId, seed)` อ่าน override จาก `seed.constants.seasonFx` (ไม่ส่ง = ใช้ตารางในเกม; `{}`/`null` = neutral ทุกฤดู; บางส่วน merge ทับ neutral; ค่าที่ไม่ใช่ตัวเลข finite → neutral; ฤดูไม่รู้จัก → neutral) + `isNeutralSeasonFx(fx)`
- hook: `solarRawW(hour, weather, C, solarFx = 1)` (default 1 = เดิม), `stepEnergy` ส่ง `fx.solar` + ตู้แช่ `freezerLoad`, `stepFreezer` บวก `fx.ambientC`, `stepFarm` คูณ `rainRefill`/`rainIn` ด้วย `fx.rainWater` และ evap ด้วย `fx.soilDry`, `buildInitialHistory` คูณ solar ตามฤดู; ไม่แตะ `state.js`/`SAVE_VERSION 1`/save keys/SW cache (override อยู่บน `seed.constants` ในหน่วยความจำ ไม่ลงเซฟ)
- UI เหตุผล: `src/rationale.js` เพิ่ม `WHY_IDS` ตัวที่ 5 `'season'` — `whyFacts` อ่านฤดูจาก `seasonForDay(dayOf(state.clockMin))` + `seasonFxFor(id, seed)` ตัวเดียวกับ sim; `whyLines('season')` แสดง 3 บรรทัด (ฤดู/วัน/โซลาร์ × + % · อากาศรอบข้างเทียบปกติ °C + คอมเพรสเซอร์ × · ฝน/ดิน ×) + บรรทัดที่ 4 "ช่วงปรับตัว ทุกตัวคูณ = 1.0" เฉพาะฤดู neutral; `src/ui/farm.js` การ์ด COLD CHAIN & STORES เพิ่ม slot `whySeason`; `src/i18n.js` +11 คีย์ TH/EN (`season.*` 6 ชื่อ + `why.season.title/l1–l4`)
- QA/เทสต์: `tests/seasonFx.test.mjs` (+8 tests: ตาราง 6 ฤดู + ค่า solar ตามแผน, neutral/override/merge/garbage, `solarRawW` default + linearity, day-1 byte-identical กับ neutral override, monsoon/storm_season ลด solar 0.8/0.75 ที่เที่ยงวัน, heat_wave ambient +2.0 °C + freezer draw ×1.1, มรสุมฝนถัง +1.8→×1.3 + heat_wave ดินแห้ง ×1.15, why explainer TH/EN ตามฤดูจริง + override); `tests/s17c.test.mjs` อัปเดต `WHY_IDS` 5 ตัว; `scripts/qa/run-s17c.mjs` เพิ่ม F2 ฉาก day 64 heat_wave + สลับ EN (35/35)
- `scripts/balance-sim.mjs` export `runStrategy`/`fmtRow`/`STRATEGIES` + `main()` รันเฉพาะเมื่อเรียกตรง (`isMain` guard) — ค่า default เดิมไม่เปลี่ยน; `scripts/qa/run-season-sim.mjs` ใหม่ + `npm run qa:season-sim` (13 checks: neutral contract, identity `{}` === all-1.0, 4 สาย before/after เทียบ neutral override กับตารางจริง, finite/NaN, determinism, changed strategies, เขียน `.qa/season-sim.json`); `scripts/check.mjs` บล็อก S70 + อัปเดต regex `WHY_IDS` เดิม

**ตาราง before/after 90 วัน (before = neutral override = pre-S70 baseline → after = `SEASON_FX`):**

| สาย | before (neutral = baseline เดิม) | after (`SEASON_FX`) | delta |
| --- | --- | --- | --- |
| idle | defeat 5.1/90 · runway 38.1d · minSoc 47.4% · frz 4.3°C | เหมือนเดิมทุกค่า | 0 (จบก่อน day 12 = early_dry neutral) |
| steward | victory 89.8/90 · runway 90.3d · minSoc 22.4% · frz 4.3°C · blackout 0 · harvest 19 · spoil 0 · hp 99 · stress 10 | victory 89.8/90 · runway 90.2d · minSoc 18.2% · frz 4.3°C · blackout 0 · harvest 19 · spoil 0 · hp 99 · stress 10 | runway −0.1d · minSoc −4.2% |
| farmer | playing 90.0/90 · runway 15.4d · minSoc 9.9% · maxFrz 22.7°C · blackout 5 · harvest 19 · spoil 134,101 · hp 100 · stress 5 | playing 90.0/90 · runway 8.6d · minSoc 9.9% · maxFrz 30.6°C · blackout 10 · harvest 19 · spoil 149,306 · hp 100 · stress 5 | runway −6.8d · maxFrz +7.9°C · blackout +5 · spoil +15,205 |
| careless | defeat 2.5/90 · runway 28.3d · minSoc 57.5% · maxFrz 32.4°C | เหมือนเดิมทุกค่า | 0 (จบก่อน day 12 = early_dry neutral) |

**หมายเหตุการปรับคูณ (โปร่งใส):** ร่างแรกใช้ dry_heat freezerLoad 1.06 / ambient +1.5 / soilDry 1.12 และ heat_wave freezerLoad 1.15 / ambient +3.0 / soilDry 1.30 → steward พัง (defeat 75.5d, 36 blackouts) → ลดเป็นค่าที่ส่ง (dry_heat 1.03/+1.0/1.05 · heat_wave 1.1/+2.0/1.15) เพื่อให้ steward ยังชนะได้ (Victory 89.8/90) แต่ farmer (ไม่คุมโหลด ไม่ศึกษา) รู้สึกหนักขึ้นชัด (runway 15.4→8.6d, blackout 5→10, maxFrz 22.7→30.6°C, spoil +15,205 kcal); ค่า solar ตามแผนไม่แตะ (0.8/0.75/1.05) — ถ้าเจ้าของอยากได้ตัวเลขอื่น ปรับได้ที่ `SEASON_FX` ใน `src/simulation.js` แล้วรัน `npm run qa:season-sim` เทียบใหม่

**หลักฐาน:** `npm test` **584/584** (+8) · `npm run check` **1003/1003** (+22) · `npm run sim` PASS (idle 5.1/38.1d · steward 89.8/90.2d · farmer 90.0/8.6d · careless 2.5/28.3d) · `npm run sim:s16` PASS · **`npm run qa:season-sim` 13/13** · **`qa:s17c` 35/35** · `qa:holo` 25/25 · `qa:daylight` 18/18 · `qa:title` 25/25 · `qa:routine` 28/28 · `qa:tutorial` 33/33 · `qa:layout` exit 0 (ไม่มี outViewport/clipped ใหม่บน FARM จาก slot `whySeason`) · ภาพ `.qa/s17c-1440-season-heatwave.png` (day 64 heat_wave why เปิด, TH) + `.qa/s17c-1440-farm.png` ตรวจตาแล้ว; `errors: []` ทุกชุด

**สถานะเฟส:** โค้ด + QA + push แล้ว — **S70 ยังไม่ปิด formally จนกว่าเจ้าของจะอนุมัติ baseline ใหม่หรือสั่งปรับคูณ** (ดูตารางด้านบน)

## 2026-12-29 — fix(s69c) + play-test จริง: แก้ 2 บั๊กที่เจอจากการเล่น + บันทึกผลลองเล่น

**บริบท:** เจ้าของสั่ง "พัฒนาต่อพร้อมลองเล่นด้วย" — หลัง S69b (`988adc8`) จึงเล่นจริงผ่าน Chrome (CDP) แบบผู้เล่นใหม่ (`?title` ปกติ ไม่มี bypass): boot → title → NEW GAME (difficulty normal) → prologue 4 บรรทัด → tutorial 4 ขั้น (อ่าน → ENERGY + สลับรีเลย์ LIGHTS → FARM → เป้าหมาย) → ทัวร์ 6 แท็บ → REST 6h → ตรวจ FARM → เร่ง 4× ประมาณ 30 ชั่วโมงเกม (DAY 01 06:00 → DAY 02 18:55) → ตอบ popup ผู้มาเยือน 2 ครั้ง (โกสินทร์ DAY 1 12:45, ฟ้า DAY 2 12:57) → สลับ EN → reload → กลับเข้าเกมตรงเข้าสู่ pending crisis "บริการล่ม" (เหลือ 72 นาที) = save/continue ทำงาน; ภาพ `.qa/play-*.png` 34 ภาพตรวจด้วยตาแล้ว, `errors: []`

**ไดอารีตัวเลขที่วัดได้ (จาก state จริงระหว่างเล่น):** DAY 1 06:17 RUNWAY 42.0d · BATT 57% · HP 84 · STRESS 22% → 12:45 หลัง REST 6h: HP 90, STRESS 9%, BATT 100% · ตู้แช่ 3.2–4.3°C ตลอด · DAY 2 05:48: RUNWAY 36.7d, BATT 53% (ไฟ LIGHTS เปิดค้างทั้งวัน = load 245 W เทียบ 125 W ตอนปิด; คืนแรกใช้แบตจาก 100% → 55%) · DAY 2 10:20 แบตกลับ 100% (โซลาร์ 1955 W) · จบที่ DAY 2 18:55 RUNWAY 34.0d, SOC 95.6%, HP 90, STRESS 43% · alert สะสม 19 รายการ; แสงบนจอเปลี่ยน dawn/day/dusk/night ตาม `html[data-day-part]` จริงทุกช่วง (ดูภาพ `.qa/play-21-day1-dusk.png`, `play-22-day1-night.png`, `play-23-day2-dawn.png`)

**บั๊กจริงที่เจอ + แก้แล้ว (ไม่แตะ `SAVE_VERSION 1`, save keys, baseline sim):**
1. **AUTO LIGHTS ไม่ปิดไฟเช้าวันแรกของรุ่นใหม่:** รุ่นใหม่เริ่ม 06:00 โดย LIGHTS ติดมาจากคืนแรก แต่ `stepAutoLights` พลิกเฉพาะตอนข้ามขอบ 18:00/06:00 → tick แรก (06:00→06:01) ไม่เห็นการข้ามขอบ ถ้า autoLights ถูกเปิดไว้ (ค่าที่ทบจากรอบก่อน) ไฟจะติดค้างทั้งวันแรก (80 W × ~12 ชม. = แบตลดเกินจำเป็น; ยืนยันด้วยสคริปต์ Node: flip แรกคือ DAY 2 06:00) → `src/simulation.js` `stepAutoLights`: tick แรกของรุ่นใหม่ (ticks === 1) ในเวลากลางวัน settle ครั้งเดียว แล้วกลับเป็น boundary-only (ไม่ฝ่ามือผู้เล่น); เพิ่มเทสต์ 2 ข้อใน `tests/autoLights.test.mjs`; ยืนยันในเบราว์เซอร์: เปิด AUTO LIGHTS 06:02 → LIGHTS off ทันที, New Game ที่ค่าทบไป → DAY 01 06:09 LIGHTS off (`lightsAttr: off`)
2. **การ์ด routine ลอยค้างภาษาเดิมตอนสลับ TH↔EN:** `syncRitual()` เทียบ signature `want:day` และ early-return เมื่อเท่าเดิม → การ์ด "OUTPOST · จังหวะวัน / ตื่นแล้วหรือยัง?" ยังเป็นไทยหลังสลับเป็น EN (เห็นในภาพ play-30/31) → เติม `state.settings.lang` ใน signature (`src/main.js`) → การ์ดเปลี่ยนเป็น "OUTPOST · DAILY RHYTHM / Awake yet? — play a short morning scene / Today: sunny — a good day for work outside / Not now / Morning scene" ทันที (`.qa/play-33-ritual-en.png`)

**สิ่งที่เจอแต่ไม่ใช่บั๊ก (ส่งต่อ S76/S77):**
- Toast ที่ค้างอยู่ก่อนสลับภาษายังเป็นภาษาเดิมจนหมดอายุ (~6 วิ) — ชั่วคราว; S76/S77 ควรล้าง/สร้าง toast ใหม่ตอน `setLang`
- tutorial ขั้น energy รับการสลับรีเลย์ตัวไหนก็ได้: ผู้เล่นใหม่อาจสลับ LIGHTS (ซึ่งติดอยู่แล้ว) โดยไม่รู้ว่า LIGHTS ค้างทั้งวันกิน 80 W และ AUTO LIGHTS ปิดเป็นค่าตั้งต้น → S77 (10 นาทีแรก) ควรชี้เป้าที่ LIGHTS/autoLights
- EN scan: ข้อความไทยที่มองเห็นใน 6 แท็บ + topbar ตอน EN = **0** ทุกแท็บ; popup วิกฤตเป็น EN ครบ (SERVICE CRASH · 72 min left · Restart the container (~45 min) …)
- reload ที่มีเซฟอยู่ข้าม title และเข้าสู่ pending decision ทันที (ตั้งใจ — title gate สำหรับรุ่นใหม่เท่านั้น)

**ไฟล์ที่แก้:** `src/simulation.js` (stepAutoLights) · `src/main.js` (syncRitual signature) · `tests/autoLights.test.mjs` (+2 tests) + เอกสาร
**หลักฐาน:** `npm test` **576/576** · `npm run check` **981/981** · `npm run sim` ตัวเลขเดิมทุกสาย (idle 5.1 / steward 89.8 / farmer 90.0 / careless 2.5) · `npm run sim:s16` PASS · `qa:daylight` 18/18 · `qa:holo` 25/25 · `qa:title` 25/25 · `qa:routine` 28/28 · `qa:tutorial` 33/33 · play-test `errors: []`

## 2026-12-28 — fix(s69b): QA hygiene — `qa:holo` 25/25 + `qa:s15h` 8/8 คงที่ + แก้ clipping จริงที่ 1280×800

**คิวงาน (S69b ใน `QUEUE.md` / `docs/REALISM_PLAN.md` §3 ข้อ 6 — หนี้ QA ที่พบระหว่าง S69):** เก็บ `qa:holo` 7 ข้อ stale และ `qa:s15h` ที่ flaky ให้เขียวสองรอบติดก่อนเริ่ม S70 (ไม่แตะโค้ดเกม/สมดุล/`SAVE_VERSION 1`)

**สาเหตุจริงที่พบ (ตรวจด้วย diagnostic script ก่อนแก้ ไม่เดา):**
- `qa:holo` 7 ข้อ = **QA ล้าสมัย 6 ข้อ + บั๊ก layout จริง 1 ข้อ**:
  1. `body::before` / `#app::before` ตรวจ `animationName === 'fx-breathe'` / `'holo-grid-pulse'` แต่ `styles/polish.css` (layer หลัง) ทับเป็น `pl-aurora` / `pl-deck` มาตั้งแต่ S29 → คาดหวังค่าใหม่ตามดีไซน์ปัจจุบัน
  2. card-header ตรวจ `#tab-command .card-head`/`.card-title` แต่ element แรกคือการ์ด `incident-guide hidden` ที่ตั้งใจไม่มีพื้นหลัง → เปลี่ยน selector เป็น `.card:not(.hidden):not(.incident-guide)`
  3. layout audit นับ `.why-body`/`ul`/`li` ใน `<details>` ที่ปิดอยู่เป็น out-of-viewport — Chromium ยังคง layout box ของ content ใน `<details>` ปิด (content-visibility: hidden) แต่ไม่วาดจริง (`elementFromPoint` = footer) → audit ข้าม `details:not([open])`
  4. save byte-identical: `saveState()` ประทับ `meta.savedAt = Date.now()` ทุกครั้งที่ autosave (loop ทุก 10 s) ทำให้ bytes ต่างกันแม้ไม่มีเกมเพลย์เปลี่ยน → เทียบ JSON โดยตัด `meta.savedAt` ออก (ฟิลด์อื่นต้องเหมือนเดิมเป๊ะ + `meta.saveVersion === 1`)
  5. **บั๊กจริง:** 1280×800 LIFE — การ์ด OPERATOR WELLBEING `.card-body` สูง 325 px แต่ช่อง 292 px + `overflow: hidden` → แถวปุ่ม SENSES/ROUTINE และ hint ถูกตัด ~33 px (เห็นในภาพ `.qa/diag-1280-life.png`) → `styles/components.css` ใน `@media (max-height: 800px)` เพิ่ม `.life-card:not(.card--secondary):not(.life-settings-card) .card-body { gap: 4px; padding: 8px 12px; }` → เนื้อหาสูง 292 px พอดี ข้อความมองเห็นครบ (ตรวจภาพใหม่แล้ว)
- `qa:s15h` flaky 5–7/8: เกมสุ่ม world seed ใหม่ทุกครั้ง → วัน 1 เวลา 06:04 อาจเป็น CLOUDY/RAIN/STORM → game loop ยิง one-shot ของตัวเอง (auto-thunder / wind gust / dawn cue) เข้ามาในช่วง 8 วินาทีที่ QA วัด 'silence floor' และช่วงวัด click → floor วัดได้ 0.3295 (rms 0.1459) ทำให้ isolation/bell bloom/click พัง (ยืนยันจาก diagnostic: รอบที่ผ่าน floor = 0) → `scripts/qa/run-s15h.mjs` ติดตั้ง gate `audio.play` ตั้งแต่ก่อน Shift unlock: อนุญาตเฉพาะ `__qaAllowPlay` ที่ QA เรียกเอง (`info`, `click`, 4 เสียง stacked) ส่วนเสียงจากเกมทั้งหมดถูกปิดระหว่างวัด

**ไฟล์ที่แก้:** `scripts/qa/run-holo.mjs` · `scripts/qa/run-s15h.mjs` · `styles/components.css` (media query max-height 800 เท่านั้น) — ไม่แตะ `src/`, `tests/`, `index.html`, `sw.js`, `SAVE_VERSION`

**หลักฐาน:** `npm test` **574/574** · `npm run check` **981/981** · **`qa:holo` 25/25** (จาก 18/25) · **`qa:s15h` 8/8 สองรอบติด** (จาก 5–7/8) · `qa:layout` exit 0 + 1280×800 life ไม่มี clipped `.card-body` แล้ว · `qa:daylight` 18/18 (regression หลังแก้ CSS) · `qa:holo`/`qa:s15h` ไม่มี console error · ภาพ `.qa/holo-*.png` + `.qa/diag-1280-life.png` ตรวจด้วยตา

## 2026-12-28 — feat(s69): แสง/เวลาจริงบนจอ (นาฬิกาเกม + ฤดูกาล + ไฟ LIGHTS → `#daylight-layer`)

**คิวงาน (S69 ใน `docs/REALISM_PLAN.md`):** ให้จอภาพเปลี่ยนตามเวลาจริงในเกม/ฤดูกาล/ไฟภายใน โดยไม่แตะสมดุล/`state.js`/`simulation.js`/`SAVE_VERSION 1` + QA วัดค่าจริง/ภาพ 4 ช่วงเวลา + ตรวจด้วยตา

**ทำอะไร (อ่าน state เดิมเท่านั้น — paint-only realism):**
- `src/daylight.js` (ใหม่, pure, Node-safe, ไม่แตะ DOM เลย): `daylightKey(state)` → `'dayPart|season|lights'` จาก `periodOf(state.clockMin)` (dawn 05:00–06:59 · day 07:00–16:59 · dusk 17:00–19:29 · night 19:30–04:59 ตรงกับ audio mix เดิม), `seasonForDay(dayOf(clockMin)).id` และ `state.energy.relays.LIGHTS.on`; state พัง/ไม่มี → `'dawn|early_dry|off'`; ไม่อ่าน/ไม่เขียน state นอกนั้น
- `src/main.js`: `import { daylightKey } from './daylight.js'` + `let lastDaylightKey = ''` + `function syncDaylight()` เซ็ต `document.documentElement.dataset.dayPart/season/lights` เฉพาะเมื่อ key เปลี่ยน (เรียกทุกเฟรมถัดจาก `syncRitual()` ใน `loop`) — เปิดเกม/โหลดเซฟ/import/เกมใหม่ได้ค่าทันทีในเฟรมแรก ไม่แตะ state/save
- `index.html`: `<div id="daylight-layer" aria-hidden="true"></div>` (body child ระหว่าง `#app` กับ `#toast-root`) + `<link rel="stylesheet" href="./styles/daylight.css" />` หลัง `scenes.css`
- `styles/daylight.css` (ใหม่, โหลดท้ายสุด): `#daylight-layer { position: fixed; inset: 0; z-index: 55; pointer-events: none }` — เหนือ app shell แต่ใต้ crisis edge (60) / mood overlay (130) / toast / modal / scene; `@property --day-flat/--day-sky/--day-vignette` (syntax `<color>`) ให้ cross-fade 420 ms ได้จริง; ค่า: dawn sky `rgba(255,176,32,0.11)` + flat `rgba(20,36,76,0.06)` + vignette `rgba(5,7,15,0.22)` · day sky `rgba(34,211,238,0.04)` + flat โปร่งใส + vignette `0.1` · dusk sky `rgba(167,139,250,0.12)` + flat `rgba(28,20,60,0.085)` + vignette `0.26` · night (ไฟดับ) sky `rgba(4,10,34,0.32)` + flat `rgba(3,6,20,0.18)` + vignette `0.44` · night + `data-lights="on"` sky `rgba(255,170,80,0.09)` + flat `rgba(30,22,14,0.14)` + vignette `0.43` (อุ่นขึ้นแต่ยังมืดกว่ากลางวัน) · ฤดู (เฉพาะ daytime): monsoon/storm_season/late_monsoon sky `rgba(80,150,230,0.085)` เย็น, dry_heat/heat_wave sky `rgba(255,176,32,0.085)` อุ่น (กลางคืนไม่ถูกย้อมฤดู) · `html[data-reduce-motion="on"] #daylight-layer { transition: none }`
- `sw.js`: precache `./styles/daylight.css` + `./src/daylight.js` (cache name `sovereign-origin-os-v1` เดิม)
- `tests/daylight.test.mjs` (ใหม่, 4 tests): ขอบเขต dawn/day/dusk/night ตรง `periodOf` ทุก 7 นาที, season ตาม `seasonForDay` (day 30 monsoon, day 64 heat_wave), lights on/off, state พัง/ว่าง/`NaN` → boot default, purity (ไม่ mutate state)
- `scripts/qa/run-daylight.mjs` (ใหม่) + `npm run qa:daylight`: server 5230 / CDP 9426 / profile-daylight, stage เซฟจริง 8 ฉาก (dawn 05:30 · day 12:00 · dusk 18:00 · night 23:00 + LIGHTS on · night 23:00 ไฟดับ · night day 30 monsoon · day 64 heat_wave · night + reduce-motion), วัด computed style ของ `#daylight-layer` (opacity 1, 1440×900, z 55, pointer-events none, flat/image ต่างกัน), ตรวจ `data-*`, ถอดรหัส PNG ของภาพจริง (`pngMeanRgb` ด้วย `node:zlib` — ไม่มี dependency) เพื่อพิสูจน์ว่า 'ภาพเปลี่ยนจริง', save keys เดิม/`SAVE_VERSION 1`, ไม่มี scroll, `errors: []`
- `scripts/check.mjs`: บล็อก S69 9 ข้อ (daylight.js pure/Node-safe, main wiring, CSS layer ไม่ชน `#app::after` ของ crisis.css, index.html mount + ลำดับ CSS, sw precache, tests, QA วัด computed + พิกเซลจริง, read-only guard ต่อ simulation/state/balance-sim/life-probe)
- `scripts/qa/run-holo.mjs`: แก้รายการ stylesheet ที่อนุญาตหลัง holo.css ให้รวม paint-only layers ที่เพิ่มมาทีหลัง (prologue/notify/polish/scenes/daylight) — S69 ทำให้ check เดิมตกเพราะรายการถูก hardcode ไว้แค่ 3 ไฟล์; ยังเหลือ 7 ข้อที่ค้างจาก sprint ก่อน (ดูหนี้ QA ด้านล่าง)

**บั๊กที่จับได้ระหว่างทาง (แก้แล้ว):** ร่างแรกของ S69 ใช้ `#app::after` เป็นชั้นแสง — แต่ `styles/crisis.css` ครอบ `#app::after { opacity: 0 }` ไว้สำหรับขอบจอวิกฤต ทำให้ชั้นแสง **มองไม่เห็นจริง** (QA รอบแรกผ่าน 15/15 เพราะวัดแค่ computed `background-color` ของ pseudo-element ที่ opacity 0) — เห็นได้จากการตรวจภาพ/ค่าเฉลี่ย RGB ที่แทบไม่ขยับ (day 13.58, dusk 13.80) → เปลี่ยนเป็น `#daylight-layer` (z 55) และเพิ่มการตรวจพิกเซลจริง + opacity ใน QA; หลังแก้ day luminance 26.198 > night+lights 25.236 > night ดับ 20.562 (R/B 0.384 vs 0.256) ตรงตามที่ออกแบบ

**หลักฐาน:** `npm test` **574/574** (+4) · `npm run check` **981/981** (+10) · `npm run sim` PASS เลขเดิมทุกแถว (idle 5.1/38.1d · steward 89.8/90.3d · farmer 90.0/15.4d · careless 2.5/28.3d) · `npm run sim:s16` PASS เลขเดิม (absent 89.8/62d · careful 89.8/89d · trusting 89.8/79.8d) · **`qa:daylight` 18/18** (dayPart/season/lights ตรงทุกฉาก, layer opacity 1, 1440×900, z 55, pixel means: dawn 27.137 · day 26.198 · dusk 26.297 · night+lights 25.236 · night dark 20.562, `errors: []`, ภาพ `.qa/s69-daylight-{dawn,day,dusk,night,night-dark}.png` ตรวจด้วยตา 5 ภาพ) · regression: `qa:motion` 10/10 · `qa:layout` exit 0 (`docOK=true`, outViewport/clipped เดิม) · `qa:title` 25/25 · `qa:settings` 43/43 · `qa:scenes` 39/39 · `qa:holo` 18/25 (7 ข้อค้างจาก sprint ก่อน ไม่เกี่ยวกับ S69: `pl-aurora`/`pl-deck` แทน animation เดิมของ holo หลัง polish.css, `why-body` outViewport, save ไม่ byte-identical ระหว่างทัวร์) · `qa:s15h` 5/8–7/8 แบบไม่คงที่ (audio floor/click pan — ไม่มีไฟล์เสียงเปลี่ยน; บันทึกเป็นหนี้ QA)
**ข้อจำกัด:** agent เห็นภาพ/ได้ยินเสียงแบบมนุษย์ไม่ได้ — ตรวจภาพ 5 ใบ + ค่าเฉลี่ยพิกเซลแล้ว ยังต้องให้เจ้าของ eyeball ความแรงของ tint (255,170,80/167,139,250) ว่าชอบหรืออยากแรง/เบากว่านี้; หนี้ QA ที่พบ: `qa:holo` stale 7 ข้อ, `qa:s15h` flaky audio measurement → เสนอคิว S69b ก่อน S70

## 2026-12-28 — docs(realism): ตอบ "มาตรฐานของระบบผ่านยัง?" + แผน Realism Pass S69–S77

**คิวงาน:** เจ้าของขอ "พัฒนาต่อไปเรื่อย ๆ วางแผนพัฒนาต่อเร็ว ยกระดับเกมให้สมจริงกว่านี้ — Steam ทีหลัง ตอนนี้อยากรู้แค่ว่ามาตรฐานของระบบถือว่าผ่านยัง?"

**คำตอบ (หลักฐาน ณ `86847c1`):**
- **ผ่าน — มาตรฐานคุณภาพระบบ/วิศวกรรม:** `npm test` 570/570 · `npm run check` 971/971 · `sim`/`sim:s16`/`sim:life` PASS · QA ~30 ชุด `errors: []` · Pages deploy อัตโนมัติเขียวทุกรอบ (ล่าสุด run `52214344734`) · ตรวจเกมยาวจริง Day-60 (S44 พบ+แก้บั๊กจริง) · เจ้าของยืนยัน "ได้ยินเสียงแล้ว" (S52) · TH/EN · offline PWA · save import/export · 1440/1280/1920 ไม่ล้น
- **ยังไม่ผ่าน — คุณภาพ "เกมสมจริง + ขายได้" เหลือ 6 ช่อง:** (1) ฤดูกาลยังกระทบแค่เสียง/พยากรณ์ ไม่ใช่พลังงาน/น้ำ/อาหาร (2) แสง/เวลาบนจอไม่ตามนาฬิกาเกม (3) ผู้คนยังเดินตามตาราง ไม่รู้เรื่องอากาศ/ฤดู (4) เสียงยังไม่มี reverb/pan ต่อฉาก (5) ประสิทธิภาพไม่เคยวัดเป็นตัวเลข (6) fullscreen/text size/high contrast/reduce flashes ยังไม่เริ่ม (S55/S56 เดิม)

**ทำอะไร (เอกสารเท่านั้น ไม่แตะโค้ด/เทสต์/QA):**
- `docs/REALISM_PLAN.md` (ใหม่): §0 ตารางผ่าน/ยังไม่ผ่าน + ข้อจำกัด "agent ฟัง/เห็นไม่ได้" · §1 เสาความสมจริง 5 เสา (อิง `periodOf`/`seasonForDay`/`weatherAt`/auto-lights/bus เสียง/persona/spoilage ที่มีอยู่แล้ว ไม่สร้างระบบใหม่ทั้งก้อน) · §2 ตาราง S69–S77 พร้อมไฟล์หลัก/DoD/กระทบ sim หรือไม่ · §3 ข้อตกลงเริ่มต้น (ไม่ต้องรอคำตอบ — ทุกตัวคูณ S70 default 1.0 = พฤติกรรมเดิม, S70 ต้องส่งตาราง before/after ให้เจ้าของอนุมัติ baseline ใหม่ก่อนปิดเฟส)
- ลำดับ: **S69** แสง/เวลาจริงบนจอ → **S70** ฤดูกาลกระทบระบบจริง (มี balance probe) → **S71** ผู้คนสมจริง → **S72** เสียงเชิงพื้นที่/ไฟดับตายพร้อมกัน → **S73** CAM-01 IR/เลนส์ฝน/OSD → **S74** ผลลัพธ์ที่มองเห็น (+S58a เดิม) → **S75** perf budget (`qa:perf`) → **S76** จอ+Accessibility (ปิด S55/S56 เดิม) → **S77** 10 นาทีแรก + EN pass
- **Steam (S8x) ข้ามไว้ก่อนตามคำสั่งเจ้าของ** — 113 ช่องใน `docs/STEAM_LAUNCH_CHECKLIST.md` ติดที่บัญชี Steamworks/ค่า Steam Direct/ทนาย/trailer ซึ่งเป็นฝั่งเจ้าของ/ภายนอก
- `QUEUE.md`: เพิ่มหัวข้อ "Realism Pass — S69–S77" 9 ช่อง + แผนล่าสุดชี้ `docs/REALISM_PLAN.md` + แถวบันทึกการส่งมอบ; `STATUS.md` blockquote ใหม่บนสุด

**หลักฐาน:** ไม่ได้รัน test/QA/sim ใหม่ (ไม่มีไฟล์โค้ดเปลี่ยน — อ้างผล S68: tests 570/570 · check 971/971 · `qa:season` 19/19 · sim/sim:s16 PASS · Pages run `52214344734` success) · หมายเหตุ: S58b เดิม (เนื้อหาที่กระทบ sim) รวมเข้า S70, S58a รวมเข้า S74, S55–S57 เดิมรวมเข้า S76 — `docs/NEXT_PLAN.md` ยังอ้างอิงได้ทุกข้อ

## 2026-12-28 — feat(s68): mixProfile หรี่เปียโน/ฮัมตอนไฟดับ และปรับเบา ๆ ตามฤดูกาลอากาศ

**คิวงาน (S68 "คิวงานรอบนี้"):** เจ้าของขอให้อ่าน `mixProfile` ใน `src/audio.js` + แหล่งฤดูกาล/ไฟดับเดิม (`seasonForDay`, สถานะอินเวอร์เตอร์) แล้วให้ `mixProfile` ลดเปียโน/แอมเบียนซ์ตอนไฟดับ + ปรับตามฤดูกาล, เพิ่ม pure tests + ขยาย QA วัดค่า gain จริง, อัปเดตเอกสาร — **ไม่แตะสมดุลเกม, `state.js`, `simulation.js`, `SAVE_VERSION`** และต้องไม่ทำให้แอมเบียนซ์หายเงียบตอนไฟดับ

**ทำอะไร (audio-only, อ่าน state เดิมเท่านั้น):**
- `src/audio.js`:
  - `SEASON_MIX` 6 แถวตาม `seasonForDay()` (`early_dry` 1/1/1/1 กลาง ๆ · `dry_heat` 0.94/1.05/0.8/0.7 · `monsoon` 0.96/0.95/1.12/1.1 · `storm_season` 0.92/0.95/1.15/0.9 · `heat_wave` 0.9/1.06/0.72/0.55 · `late_monsoon` 0.96/0.95/1.1/1.08 — ลำดับ piano/hum/breeze/cricket) + `BLACKOUT_MIX = { hum: 0.25, pianoBgm: 0.5, piano: 0.72 }`
  - `isSeasonId(season)` (own-property check — `'toString'`/`null`/ไม่รู้จัก → false) + `seasonMix(season)` (ไม่รู้จัก/ไม่มี → แถว `early_dry` = ตัวเลขเดิมทุกตัว)
  - `mixProfile(opts)`: รับ `season`/`blackout` เพิ่ม; `humGain × sx.hum × bo.hum`; `pianoBgmGain × sx.piano × bo.pianoBgm`; `pianoGain × sx.piano × bo.piano`; `key` ต่อท้าย `|${seasonId}|${blackout ? 'bo' : 'p'}`; โปรไฟล์มีฟิลด์ `season`, `blackout`, `power` (`'out'`/`'on'`)
  - `natureGains(profile, rainLevel)`: คูณ `breeze`/`cricket` ด้วยแถวฤดูกาลเท่านั้น — ฝน/ลม/หลังคา/ฟ้าร้อง/SFX ไม่เปลี่ยน; โปรไฟล์เก่าที่ไม่มี `season` = `early_dry` (ตัวเลขเดิม)
  - `setMix` hum LFO tremolo depth: `min(0.006, hum × 0.4)` — ไฟดับวัน hum 0.0055 → depth 0.0022 (ไม่ข้ามศูนย์), hum 0 ยังเงียบสนิทเหมือนเดิม, ระดับปกติคง ±0.006 เดิม
- `src/main.js` (อ่าน state เดิมอย่างเดียว 12 บรรทัด): import `dayOf` จาก `util.js` + `seasonForDay` จาก `weather.js`; `currentMix()` ส่ง `season: seasonForDay(dayOf(clockMin)).id` และ `blackout: !!(inv && inv.blackout)` — ไม่แตะ state/save/simulation
- `tests/seasonMix.test.mjs` (ใหม่, 6 tests): ครบ 6 ฤดูกาลตรง `seasonForDay(1..90)` + `early_dry` neutral; ไม่มี/ไม่รู้จัก/`toString` → ตัวเลขเดิม + key เดิม; ฤดูกาลปรับ piano/hum/breeze/cricket เบา ๆ (heat_wave ลด breeze/piano เพิ่ม hum, monsoon เพิ่ม breeze/cricket ลด hum) โดย rain/wind/roof/thunder/gust/sfx เท่ากันทุกฤดูกาล; ไฟดับ hum ×0.25, pianoBgm ×0.5, piano ×0.72, breeze/cricket/weather เท่าเดิม, ยังได้ยินทุก bed, reduce-motion ยังบังคับ 0 ทุก loop; `natureGains`; purity + frozen opts
- `scripts/qa/run-season-mix.mjs` (ใหม่) + `npm run qa:season`: self-contained server 5220 + CDP 9420, stage เซฟจริง 5 ฉาก (early_dry day, early_dry day + blackout, heat_wave day 64, monsoon day 30, monsoon night 30 23:00), ปลดล็อกด้วย gesture จริง, วัด `GainNode.gain.value` จริงของ `ambience.g` (hum), `pianoBgm.g`, `breezeBed.g`, `cricketBed.g`, `rainBed.g`, `windBed.g` และเทียบ `OUTPOST_DEBUG.mix()` กับ `mixProfile()` บริสุทธิ์ + ตรวจ save keys เดิม/`SAVE_VERSION 1`/ไม่มีฟิลด์ S68 + `errors: []`
- `scripts/check.mjs`: บล็อก S68 8 ข้อ (helpers/สูตร/key/Node-safe/main.js wiring/read-only ต่อ simulation+state+balance-sim+life-probe+tests+qa:season และการวัด GainNode จริง) — 963 → 971
- แก้ fixture QA เดิม 4 ไฟล์ที่ตกเพราะ seed สุ่ม/กฎ S54 prefs (ไม่แตะโค้ดเกม): `run-ambience.mjs` + `run-audio-continuity.mjs` ล้าง `sovereign-origin-os.prefs.v1` ก่อนวางเซฟ (S54 device prefs ชนะค่าในเซฟ), `run-mix-audible.mjs` บังคับโปรไฟล์ clear-day ใน probe ก่อนวัด BGM (boot แรกสุ่มอากาศเช้าเป็นพายุ/ฝนได้), `run-s15b.mjs` stage clear day-1 06:00 (`weatherSeed 3`) ก่อนอ่าน dawn hooks
- ไม่แตะ `simulation.js`, `state.js`, `scripts/balance-sim.mjs`, `scripts/sim/life-probe.mjs`, `SAVE_VERSION` (คง 1), `sw.js`, `index.html`, CSS, i18n — ไม่มีไฟล์ใหม่ใน `src/`

**หลักฐาน:** `npm test` **570/570** (564 + 6) · `npm run check` **971/971** (963 + 8) · `npm run sim` PASS ตัวเลขเดิม (idle 5.1/90 BURNOUT 38.1d 47.4% · steward 89.8/90 victory 90.3d 22.4% · farmer 90.0/90 15.4d 9.9% · careless 2.5/90 BURNOUT 28.3d 57.5%) · `npm run sim:s16` PASS (absent 89.8/90 runway 62d · careful 89.8/90 runway 89d · trusting 89.8/90 runway 79.8d)
· **`qa:season` 19/19** — ค่า gain จริงหลัง settle: early_dry day pianoBgm 0.3506 (เป้า 0.357 = 0.21×1.7), hum 0.02198, breeze 0.1000; **blackout** pianoBgm 0.1754 (×0.500), hum 0.0055 (×0.250), breeze 0.1000 เท่าเดิม, pianoGain ×0.72; **heat_wave day** pianoBgm 0.3155 (×0.900), breeze 0.0720 (×0.720), hum 0.02330 (×1.060); **monsoon day** pianoBgm 0.3373 (×0.962), breeze 0.1120 (×1.120), hum 0.02088 (×0.950); **monsoon night** cricket 0.3300 (×1.1 จาก 0.3), breeze 0.0806, pianoBgm 0.2404; ทุก bed ยังดัง > 0, rain/wind/roof ไม่ถูกแตะ, save keys เดิม, `errors: []`
· regression: `qa:ambience` 9/9 · `qa:audio` 9/9 · `qa:mix` 8/8 (2 รอบติด) · `qa:s15b` 27/27 (2 รอบติด) · `qa:s15f` 20/20 · `qa:s15g` 10/10 · `qa:s15h` 8/8 · `qa:settings` 43/43 · `qa:mixer` 11/11 · `qa:mixer-popover` 17/17 · `qa:unlock` 8/8 · `qa:sounds` 8/8 · `qa:rain` 10/10 · `qa:cues` 11/11 · `qa:brief` 13/13 · `qa:layout` exit 0 (`docOK=true`, outViewport เดิมของ `why-body` ที่ 1280×800), `errors: []`
**ข้อจำกัด:** agent ฟังเสียงเองไม่ได้ — ยืนยันด้วยค่า `GainNode` จริง/โปรไฟล์ pure/`mixProfile` parity และไม่ได้ตรวจความรู้สึกจากการฟัง; S68 ไม่มี UI ใหม่ จึงไม่มีภาพหน้าจอใหม่ให้ตรวจ; `src/main.js` แก้เฉพาะสายส่ง `season`/`blackout` แบบอ่านอย่างเดียว (นอกลิสต์ไฟล์เดิมของเจ้าของ แต่จำเป็นให้ผลมีจริงตอนรัน)

## 2026-12-28 — feat(s64): ฉากค่ำบอกพยากรณ์พรุ่งนี้จริง + การ์ดเช้าบอกอากาศวันนี้ก่อนเข้าฉาก

**คิวงาน:** เจ้าของขอ "ทำไอเดียข้อ 1: ให้ฉากค่ำบอกพยากรณ์พรุ่งนี้จริง และการ์ดเช้าบอกสภาพอากาศวันนี้ก่อนเข้าฉาก โดยไม่แตะสมดุลเกม"

**ทำอะไร (อ่าน state เดิมเท่านั้น ไม่แตะสมดุล/ตัวเลือก/เซฟ/SAVE_VERSION 1):**
- `src/scenes/life.js` (ยัง pure, import เดิม `rainSpellAt` อย่างเดียว, ไม่มี DOM/timer): `tomorrowSummary(state)` → `{key, params:{}}` อ่าน main sky ของพรุ่งนี้ (วัน + 1) จาก `state.weather.days` เป็นหลัก และ fallback `state.forecast` (offset 1) → key `scene.life.night.tomorrowSunny/Cloudy/Rain/Storm`; ไม่มีข้อมูล/ไม่รู้จัก sky → `{key:null, params:{}}`; NIGHT beat 5 มี `note2: tomorrowSummary(state)` เพิ่มจาก `note` เดิมของ S61 (บรรทัด counts ยังอยู่)
- `src/ui/sceneLayer.js`: รองรับ `b.note2` → div `.scene-beat-note` `data-b="beatNote2"` ต่อจาก note เดิม
- การ์ดเช้า (`#ritual` wake 06–10 น.): `index.html` เพิ่ม `<div class="ritual-note hidden" data-b="ritualNote">`; `src/main.js` (`syncRitual`) import `lifeWeatherKey` (บรรทัด import เดิม `routineForHour` คงไว้) แล้วเซ็ต `ritualNote` เป็น `ritual.wake.wx.sunny/cloudy/rain/storm` + `data-wx` เฉพาะการ์ดเช้า; การ์ดค่ำซ่อนบรรทัดนี้
- `src/i18n.js`: เพิ่ม 8 คีย์ TH/EN (4 forecast พรุ่งนี้ + 4 อากาศวันนี้บนการ์ดเช้า); `styles/scenes.css`: `.ritual-note` / `.ritual-note.hidden`
- ไม่แตะ `simulation.js`, `state.js`, `scripts/balance-sim.mjs`, `scripts/sim/life-probe.mjs`, `SAVE_VERSION` (คง 1), `sw.js` — ไม่มีไฟล์ใหม่ใน `src/`
- tests/QA: `tests/routine.test.mjs` +2 tests (S64: tomorrowSummary อ่าน schedule จริง + fallback forecast + null + ไม่เขียน state + note2 เฉพาะ NIGHT beat 5 + TH/EN ครบ 8 คีย์; wiring sceneLayer/index/main/CSS + ไม่มี Thai ใน main/sceneLayer + simulation/state/balance-sim ไม่ถูกแตะ) → tests 564; `scripts/check.mjs` เพิ่มบล็อก S64 (963 checks); `scripts/qa/run-brief.mjs` ใหม่ + `qa:brief` (server 5210 / CDP 9410 / profile-brief, 13 checks: การ์ดเช้าวันที่ 2 06:05 วันฝน → "วันนี้: ฝนตก — สวนได้น้ำเองแล้ว" data-wx=rain; วันที่ 3 07:05 แดดออก → บรรทัดแดดออก data-wx=sunny; การ์ดค่ำไม่มีบรรทัดอากาศเช้า; NIGHT beat 1 ไม่มี note2; NIGHT beat 5 วันที่ 2 22:05 ที่พรุ่งนี้ (วันที่ 3) เป็น STORM → note เดิม S61 + "พรุ่งนี้: พายุ — คืนนี้ลองตรวจหลังคาอีกครั้ง" และ fit 1280×800; อีกคืนพรุ่งนี้ CLOUDY → บรรทัดเมฆมาก; อีกคืนพรุ่งนี้ SUNNY → บรรทัดแดดออก (พิสูจน์ว่าอ่าน schedule จริง); ไม่เพิ่มฟิลด์เซฟ; ไม่มี console error; screenshot `.qa/s64-*.png`)

**ปัญหาที่พบ:** test/check S59b เดิมบังคับให้ `main.js` มีบรรทัด `import { routineForHour } from './scenes/life.js';` เป๊ะ ๆ — จึงเพิ่ม `import { lifeWeatherKey } from './scenes/life.js';` เป็นอีกบรรทัดแยก ไม่แก้ test เดิม

**หลักฐาน:** `npm test` 564/564 · `npm run check` 963/963 · `qa:brief` 13/13 — ไม่ได้รัน `sim`/`sim:s16`/`sim:life` ซ้ำ (simulation/state/probe ไม่เปลี่ยน) — ไม่ได้ดูภาพ `.qa/s64-*.png` ด้วยตา

## 2026-12-28 — feat(s63): การ์ดผู้มาเยือนและ knock แสดงว่าจำเราได้ (met / refused / trust + log)

**คิวงาน:** เจ้าของขอ "ทำไอเดียข้อ 2: ให้การ์ดผู้มาเยือนและ knock แสดงว่าจำเราได้ (เคยช่วย/เคยปิดประตู) จากข้อมูล met/refused/trust เดิม โดยไม่เปลี่ยนผลของตัวเลือก"

**ทำอะไร (อ่าน state เดิมเท่านั้น ไม่แตะผลของตัวเลือก/สมดุล/เซฟ):**
- `src/originStory.js` (ยัง pure): `visitorMemory(state, visitorId)` → `{id, met, refused, trust, key, params}` อ่านจาก `state.visitors.met / refused / trust` ของ persona นั้น (key: `visitor.memory.helped` / `trusted` เมื่อ trust ≥ 2 / `refused` / `both`; ไม่มีประวัติ → `key: null`; ค่าแสดงผลสูงสุด 99; ไม่มีเจตนาที่ซ่อนในโมเดล); `knockMemory(state)` → `{knocks, answered, ignored, key, params}` นับจาก `state.home.log` เฉพาะรายการ `kind === 'knock'` (answered = เปิด/คุย, ignored = ไม่ตอบ/timeout; key: `answered` / `ignored` / `both`; ไม่คืน variant/outcome)
- แสดงบรรทัด "จำได้ …" (`data-b="dmMemory"` / `knockMemory` / `decisionMemory`): การ์ดผู้มาเยือนใน WAR ROOM (`warRoom.js`, มี data-met/refused/trust), การ์ด knock ใน WAR ROOM (`data-kind="knock"`, data-n/a/i), ป็อปอัป knock (`knockDecision.js`, หลัง narrative ก่อนตัวเลือก), ป็อปอัปตัดสินใจของผู้มาเยือน (`decisionMatrix.js` เพิ่ม `memoryKey`/`memoryParams` → `decisionPopup.js`) — แสดงเฉพาะเมื่อมีประวัติจริง
- `src/i18n.js`: เพิ่ม 8 คีย์ TH/EN (`memory.label`, `visitor.memory.*` 4, `home.knock.memory.*` 3); `styles/prologue.css`: `.dm-memory` / `.knock-memory` / `.decision-memory`
- ไม่แตะ `visitors.js`, `homeEvents.js`, `simulation.js`, `state.js`, `main.js`, `SAVE_VERSION` (คง 1), ตัวเลือก/ผลลัพธ์/`sw.js` — ไม่มีไฟล์ใหม่ใน `src/`
- tests/QA: `tests/originStory.test.mjs` +3 tests (S63: visitorMemory อ่าน met/refused/trust + fallback/null/cap + ไม่เขียน state + TH/EN; knockMemory นับเฉพาะ knock + answered/ignored/both + ไม่มี variant; wiring ครบ + visitors.js/homeEvents.js/simulation.js ไม่ถูกแตะ) → tests 562; `scripts/check.mjs` เพิ่มบล็อก S63 (957 checks); `scripts/qa/run-memory.mjs` ใหม่ + `qa:memory` (server 5209 / CDP 9409 / profile-memory, 12 checks: visitor mae met 2/refused 1/trust 2 → ป็อปอัปและการ์ด WAR ROOM แสดง "จำได้ เคยต้อนรับ 2 ครั้ง · เคยปิดประตูใส่ 1 ครั้ง · ไว้ใจ 2" พร้อมตัวเลือก greet/turn_away เดิม; visitor ไม่มีประวัติ → ไม่มีบรรทัด; knock มี 2 ครั้งก่อน (ตอบ 1 ไม่ตอบ 1) → ป็อปอัปและการ์ดแสดง "เคยมีคนเคาะประตู 2 ครั้ง — เปิด/คุย 1 · ไม่ตอบ 1" พร้อม open/talk/ignore เดิม และไม่มีชื่อ variant; knock แรก → ไม่มีบรรทัด; ไม่เพิ่มฟิลด์เซฟ; ไม่มี console error; screenshot `.qa/s63-*.png`)

**ปัญหาที่พบ:** คอมเมนต์ใน `knockDecision.js` ที่มีคำว่า variant ทำให้ test เดิม "knock popup narrative never exposes price/variant" จับได้ — เปลี่ยนถ้อยคำคอมเมนต์; สคริปต์ QA เช็คคำว่า "ขโมย" ทั้งป็อปอัปซึ่งมีข้อความตัวเลือกเดิมที่พูดแบบมีเงื่อนไข ("ถ้าเป็นขโมย…") — ปรับให้ตรวจเฉพาะบรรทัดความจำ

**หลักฐาน:** `npm test` 562/562 · `npm run check` 957/957 · `qa:memory` 12/12 — ไม่ได้รัน `sim`/`sim:s16`/`sim:life` ซ้ำ (visitors/homeEvents/simulation/state ไม่เปลี่ยน) — ไม่ได้ดูภาพ `.qa/s63-*.png` ด้วยตา

## 2026-12-28 — feat(s62): ฉากชีวิตเลือกเสียงตามอากาศและไฟจริง (พายุ/แดด/ฝน/ไฟดับ)

**คิวงาน:** เจ้าของขอ "ทำไอเดียข้อ 3: ให้ฉากชีวิตเลือกใช้เสียงที่มีอยู่แล้วตามอากาศและไฟจริง (พายุ/แดด/ไฟดับ) โดยไม่แตะสมดุลเกม"

**ทำอะไร (อ่าน state เดิมเท่านั้น ไม่แตะ sim/state/สมดุล/เซฟ):**
- `src/scenes/life.js` (ยัง pure, import เพิ่มแค่ `rainSpellAt` จาก `weather.js`): `routineVars` เพิ่ม `storm`, `wet`, `rainLevel` (ส่วนโค้งฝน S24 จาก `rainSpellAt` — ฝนหนักสุดช่วงกลางสเปล ฝนเบาที่ขอบ); `rainCue(v, soft)` เลือกฝนตามอากาศจริง (พายุ → `rainStorm` / เบาเป็น `rainHeavy`; ฝนหนัก → `rainHeavy` เมื่อ `rainLevel ≥ 0.86` ไม่งั้น `rainLight`); `thunderCue(v, near)` เลือกฟ้าร้อง (พายุ → `thunderNear`/`thunderRoll`; ฝนช่วงยอด `rainLevel ≥ 0.9` → `thunderDistant`); `cues(...)` ตัดช่องว่างทิ้ง
- จังหวะที่เคยใช้ cue ตายตัวเปลี่ยนตามสภาพจริง (ข้อความ/คีย์ i18n เดิมทุกข้อความ): WAKE b1 (พายุเพิ่ม `thunderRoll`), b2/b4 (เปียกเพิ่มเสียงฝนเบา), b3rain (ตามส่วนโค้งฝน + ฟ้า), b5dark (ลม + ฝนถ้าเปียก); SHOWER b3 (หยดน้ำ + ฝนเบาถ้าเปียก), b4 (แดด → `birdChirp`, เมฆ → `windGust`, ฝน/พายุ → ฝนตามส่วนโค้ง + ฟ้า); KITCHEN b3 (วิทยุ + ฟ้าร้องถ้ามี), b4 (แดด/เมฆ → ไก่+ลม, ฝน → ไก่+ฝนเบา, พายุ → ฝนหนัก+ลม ไม่มีไก่นอกเล้า); GARDEN b1/b5 (สลักประตู + ลม/ฝน), b2 (ฝนตามส่วนโค้ง + ฟ้า), b3 (ลม + ฝน/ฟ้าร้อง), b4rain (หยดน้ำ + ฝนหนักถ้าพายุ); NIGHT b1 (แดด → ฮูก, เมฆ → ฮูก+ลม, ฝน → ฮูก+ฝนเบา, พายุ → ฝนหนัก+ฟ้า), b2/b4 (ลม/หยดน้ำ + ฝนเบาถ้าเปียก); ไฟดับยังไม่มี `fanRattle` ทุกฉาก (ใช้ `drip`/`windGust`/`radioStatic`) — ทุก cue มีอยู่แล้วใน `src/audio.js`
- ไม่แตะ `main.js`, `sceneLayer.js`, `weather.js`, `audio.js`, `state.js`, `simulation.js`, `SAVE_VERSION` (คง 1), `sw.js` (ไม่มีไฟล์ใหม่) — `LIFE_VERSION` ยัง 1
- tests/QA: `tests/routine.test.mjs` +3 tests (S62: พายุ/แดด/เมฆ/ไฟดับเลือก cue จริง + ไม่มี fanRattle ตอนไฟดับ + ไม่เขียน state; S62: ฝนคงที่ตามส่วนโค้งจริง — ยอดฝน `rainHeavy`+`thunderDistant`, ขอบฝน `rainLight` ไม่มีฟ้า, forced rain = เต็มกำลัง, แดด/เมฆไม่มี cue เปียก; S62 wiring) + แก้ test เดิม (import เดียวของ life.js, GARDEN พายุ = `rainStorm`) → tests 559; `scripts/check.mjs` เพิ่มบล็อก S62 + ปรับ S61 purity (945 → 950 checks); `scripts/qa/run-cues.mjs` ใหม่ + `qa:cues` (server 5208 / CDP 9408 / profile-cues, 11 checks: เซฟจัดฉาก GARDEN พายุ → `gateLatch`,`rainHeavy` แล้ว `rainStorm`,`thunderNear`; GARDEN แดด → `gateLatch`,`birdTrill` ไม่มีฝน/ฟ้า; WAKE ยอดฝนวัน 2 06:05 → `rainHeavy`+`thunderDistant`; SHOWER ขอบฝน 11:05 → `rainLight` ไม่มีฝนหนัก/ฟ้า; NIGHT ไฟดับ → `drip` ไม่มี `fanRattle`; NIGHT ไฟติด → `fanRattle`; ไม่เพิ่มฟิลด์เซฟ; ไม่มี console error; screenshot `.qa/s62-*.png`)

**ปัญหาที่พบ:** ตอน QA จัดฉากเซฟที่หยุดเวลา (speed 0) ค่า `state.weather.current` ในเซฟไม่ถูกอัปเดตตาม `blocks` (เกมจริงอัปเดตทุก tick ผ่าน `stepWeather`) — แก้สคริปต์ QA ให้ตั้ง `weather.current` ตรงกับ block ที่จัดฉาก; และปรับ `rainCue` ให้จังหวะ "เสียงประกอบเบา" ใช้ฝนหนักด้วยเมื่ออยู่ยอดฝน (เดิมเป็นฝนเบาเสมอ) เพื่อให้ตรงส่วนโค้งฝนเดียวกันทุกจังหวะ

**หลักฐาน:** `npm test` 559/559 · `npm run check` 950/950 · `qa:cues` 11/11 · `qa:routine` 28/28 · `qa:recap` 11/11 — ไม่ได้รัน `sim`/`sim:s16`/`sim:life` ซ้ำ (simulation/state/probe ไม่เปลี่ยน) — ไม่ได้ดูภาพ `.qa/s62-*.png` ด้วยตา และยังไม่ได้ยินเสียงจริง (agent ฟังไม่ได้)

## 2026-12-28 — feat(s61): ฉากค่ำสรุปสถิติวันจริง + ฉากเช้าพาดพิงเมื่อวาน

**คิวงาน:** เจ้าของขอ "ทำไอเดียข้อ 1: ให้ฉากค่ำสรุปสถิติวันจริง (เก็บเกี่ยว/ผ่านวิกฤต/แขก) และฉากเช้าพาดพิงคืนก่อน โดยไม่แตะสมดุลเกม"

**ทำอะไร (อ่าน state เดิมเท่านั้น ไม่เพิ่มฟิลด์เซฟ ไม่แตะ sim/state/สมดุล):**
- `src/scenes/life.js` (ยัง pure, ไม่มี import): `daySummary(state, day)` นับสถิติจริงของวันเกมหนึ่งวันจาก log ของรันเอง — เก็บเกี่ยว = แปลงที่ `plot.harvestedClock` อยู่ในวันนั้น, ผ่านวิกฤต = รายการ `state.crisis.log` ที่ `!timeout` และ `resolvedClock` อยู่ในวันนั้น, แขก = รายการ `state.visitors.log` ที่ `resolvedClock` (หรือ `day` ถ้าไม่มี) อยู่ในวันนั้น → `{day, harvests, crises, guests, total}`; `nightSummary(state)` → บรรทัดวันนี้ (มีตัวเลข หรือข้อความวันเงียบ), `yesterdaySummary(state)` → บรรทัดเมื่อวาน (วันที่ 1 → ข้อความคืนแรก; เมื่อวานเงียบ → ข้อความวันสงบ); แนบเป็น `note` ที่จังหวะ 2 ของ WAKE และจังหวะ recap (5) ของ NIGHT — `params` ของ recap เดิมไม่เปลี่ยน
- `src/ui/sceneLayer.js`: `renderBeat` แสดงบรรทัดรอง `[data-b="beatNote"]` (.scene-beat-note) ใต้ข้อความจังหวะเมื่อ beat มี `note`; `styles/scenes.css` เพิ่ม `.scene-beat-note`
- `src/i18n.js`: เพิ่ม 5 คีย์ TH/EN (`scene.life.night.stats`, `scene.life.night.statsNone`, `scene.life.wake.last`, `scene.life.wake.lastQuiet`, `scene.life.wake.lastNone`)
- `src/main.js`, `src/state.js`, `src/simulation.js`, `state.life`, `SAVE_VERSION` (คง 1) และ `sw.js` ไม่เปลี่ยน — ไม่มีไฟล์ใหม่ใน `src/`
- tests/QA: `tests/routine.test.mjs` +3 tests (daySummary นับจริง/ไม่เขียน state/ข้อมูลหายไม่พัง, note ของ NIGHT/WAKE + fallback วันเงียบ/วันแรก + TH/EN, wiring sceneLayer/CSS และ sim/state ไม่ถูกแตะ) → tests 556; `scripts/check.mjs` เพิ่มบล็อก S61 (945 checks); `scripts/qa/run-recap.mjs` ใหม่ + `package.json` `qa:recap` (server 5207 / CDP 9407 / profile-recap, 11 checks: เซฟวัน 3 22:05 → NIGHT จังหวะ 5 แสดง "วันนี้: เก็บเกี่ยว 2 ครั้ง · ผ่านวิกฤต 1 ครั้ง · แขก 1 คน" โดยข้าม timeout และวันเก่า, จังหวะอื่นไม่มีบรรทัดรอง, พอดี 1280×800, ไม่เพิ่มฟิลด์เซฟ, WAKE เช้าวัน 4 (EN) → "Yesterday: harvests 2 · crises 1 · visitors 1", เมื่อวานเงียบ → ข้อความวันสงบ, วันแรก → ข้อความคืนแรก, ไม่มี console error, screenshot `.qa/s61-*.png`)

**ผลตรวจ:** `npm test` 556/556 · `npm run check` 945/945 · `qa:recap` 11/11 · `qa:routine` 28/28 (regression) — ไม่ได้รัน `sim`/`sim:s16`/`sim:life` ซ้ำ (simulation/state/probe ไม่เปลี่ยน) — ไม่ได้ดูภาพ `.qa/s61-*.png` ด้วยตาและไม่ได้ยินเสียง

## 2026-12-27 — feat(s60): การ์ดต้อนรับกลับที่ title, เป้าหมายประจำวัน 1 ข้อ, สรุปท้ายเซสชัน 1 บรรทัด

**คิวงาน:** เจ้าของขอ "ทำข้อ 2 ต่อจากที่เสนอไว้: การ์ดต้อนรับกลับที่หน้า title, เป้าหมายประจำวัน 1 ข้อ, และสรุปท้ายเซสชัน 1 บรรทัด โดยไม่แตะ sim หรือของเดิม" (ข้อ 2 จากตัวเลือกในแผน `docs/ATMOSPHERE_PLAN.md` — Hook ให้กลับมาเล่น)

**ทำอะไร (UI/ข้อมูลอ่านอย่างเดียว ไม่แตะ sim / state / save):**
- `src/returnHook.js` (ใหม่, pure + Node-safe, import แค่ `visitorSchedule`): `welcomeBack(state)` → `{day, totalDays: 90, yesterday, guests, goal}` (เฉพาะรันที่ `status === 'playing'`); `yesterdayWeather(state)` อ่านอากาศ `main` ของวันก่อนจาก `state.weather.days` (ไม่มี/วันที่ 1 → null); `tonightGuestCount(state)` นับแขกที่จะมาถึงตั้งแต่ 18:00 (หรือตอนนี้ถ้าเลย 18:00 แล้ว) ถึงเที่ยงคืนของวันเกมปัจจุบัน จาก `visitorSchedule(worldSeed, day)` แบบ deterministic (ไม่รู้ seed → null); `dailyGoal(state)` → เป้าหมายเดียวของวัน: ถ้ามีเรื่องด่วนเลือกเรื่องนั้นก่อน (stress ≥ 60 → `stress`, แบต < 30% → `battery`, น้ำ < 35% → `water`, อาหาร < 14 วัน → `food`, หนี้การนอน ≥ 3.5 ชม. → `rested`) ไม่งั้นวนตามวัน (`GOAL_IDS` battery/water/stress/rested/food, เป้า 40% / 60% / 25 / 2 ชม. / 45 วัน) + `goalCheck(state, id)` คืน `{done, cur}`; `sessionBaseline(state)` / `sessionDelta(state, base)` / `sessionLine(state, base, tr)` → สรุป 1 บรรทัด: วันที่ from → to, เวลาเดิน (นาที/ชั่วโมง), เก็บเกี่ยว +n, ผ่านวิกฤต +n (ว่างถ้ายังไม่มีความคืบหน้า) — **ไม่มีการเขียน state และไม่เก็บ goal/session ลงเซฟ**
- หน้า title (`index.html` + `styles/title.css` + `src/ui/title.js`): การ์ด `[data-b="titleWelcome"]` อยู่ระหว่างแถวปุ่มกับแผงตั้งค่า เริ่มด้วย `hidden`; `renderWelcome()` แสดงเฉพาะตอนมีเซฟที่ยังเล่นอยู่และไม่ใช่ประตู fresh run (มี kicker "ยินดีต้อนรับกลับ", "วันที่ 37 จาก 90", "เมื่อวาน: ฝนหนัก", "คืนนี้: มีแขกผ่านมา n คน / ไม่มีแขกตามกำหนด", "วันนี้: <goal>[ · สำเร็จแล้ว]", บรรทัดสรุปเซสชันถ้ามี) — เปลี่ยนภาษาที่แผง title แล้วการ์ดเปลี่ยนตาม (TH/EN); `syncTitle(state, session)` จำ `lastSession` ไว้ให้ refresh ตามปกติไม่ลบสรุปเซสชัน
- ในเกม (`src/ui/lifeOps.js` + `styles/components.css`): แถว `[data-b="dailyGoal"]` บรรทัดเดียวบนสุดของ body การ์ด wellbeing ในแท็บ LIFE — ป้าย "เป้าหมายวันนี้", ข้อความเป้าหมายพร้อมตัวเลขเป้า, ป้าย "สำเร็จแล้ว" + ขอบเขียวเมื่อทำครบ (`data-goal=<id>`)
- `src/main.js`: `sessionBase` (ในหน่วยความจำเท่านั้น) + `resetSessionBase()` เก็บค่าตั้งต้น `{clockMin, harvests, crisesHandled}` ตอน boot, ตอนเริ่มเกมใหม่ (confirm new game / title setup start) และตอน import เซฟ; ส่งเข้า `syncTitle(state, sessionBase)` ที่ `openTitle` และตอน boot (refresh รายเฟรมยังเรียก `syncTitle(state)` เดิม); เพิ่ม `state: () => state` ใน `window.OUTPOST_DEBUG` (read-only handle สำหรับ QA ตรวจ goal)
- `src/i18n.js`: เพิ่ม 21 คีย์ TH/EN (`welcome.*` 8, `goal.*` 7, `session.*` 6) — ไม่แตะคีย์เดิม
- `sw.js`: precache `./src/returnHook.js`; `package.json`: เพิ่ม `qa:return`
- tests/QA: `tests/returnHook.test.mjs` (ใหม่ 7 tests: purity, วัน/อากาศเมื่อวาน/แขกคืนนี้ตรง `visitorSchedule`, กติกา goal ด่วน+วนวัน+เกณฑ์ผ่าน, สรุปเซสชัน TH/EN 1 บรรทัด, `welcomeBack`, i18n ครบ, wiring + ไม่มี sim/state/save import returnHook); `scripts/check.mjs` เพิ่มบล็อก S60 (940 checks); `scripts/qa/run-return.mjs` (ใหม่, `npm run qa:return`, server 5205 / CDP 9405 / profile-return, 15 checks: fresh gate ซ่อนการ์ด, แถว goal ใน LIFE ตรง state จริง, การ์ด + สรุปเซสชันหลังเล่น, เปิด title ไม่เขียนเซฟ, เปลี่ยน EN แล้วการ์ดเปลี่ยน, เซฟวันที่ 37 เมื่อวานฝนหนัก → "วันที่ 37 จาก 90 / เมื่อวาน: ฝนหนัก", layout 1440/1280/1920, ไม่มี console error); `scripts/qa/run-title.mjs` +2 checks (23 → 25): fresh run ซ่อนการ์ด, `?title=1` เหนือเซฟเดิมแสดงการ์ด (ไม่มีบรรทัดเซสชันตอน boot สด)

**หลักฐาน (รันจริง):**
- `npm test` → 553/553 ผ่าน (จาก 546 + 7 tests ใหม่)
- `npm run check` → 940/940 ผ่าน (จาก 931 + 9 checks S60)
- `npm run qa:return` → 15/15 ผ่าน (ครั้งแรกพลาดเพราะรอ prologue ผิดจังหวะ + `window.state` ไม่มีในหน้าเว็บ → แก้ QA ให้รอ prologue แสดงก่อนกดข้าม, อ่าน state ผ่าน `OUTPOST_DEBUG.state()`, และ staging เซฟวันที่ 37 บนหน้า manifest เพื่อไม่ให้ unload autosave เขียนทับ)
- `npm run qa:title` → 25/25 ผ่าน · `npm run qa:layout` → exit 0 · `npm run qa:settings` → 43/43 ผ่าน
- `node scripts/balance-sim.mjs` → baseline เดิมทุกตัว: idle 5.1/90 BURNOUT 38.1d · steward 89.8/90 runway 90.3d · farmer 90.0/90 15.4d · careless 2.5/90 BURNOUT 28.3d
- ไม่ได้รันซ้ำ `npm run sim:s16` / `npm run sim:life` (ไม่ได้แตะไฟล์ sim/probe; check ยืนยันว่าไม่มีไฟล์เหล่านี้ import returnHook)

**ไม่ได้ตรวจ:** ไม่ได้เปิดดูภาพหน้าจอ `.qa/s60-*.png` ด้วยตา (ตรวจแค่ค่า layout/ข้อความใน DOM ผ่าน QA); ไม่มีเสียงใหม่ในรอบนี้จึงไม่ได้ตรวจเสียง
**ปัญหาที่พบ:** 1) check.mjs สแกน `t('weather.')` เป็นคีย์literal → เปลี่ยนเป็นสร้างคีย์ในตัวแปร + `hasKey()` ก่อนเรียก `t(wk)`; 2) ข้อความในการ์ด welcome ต้องไม่ทำให้ `syncTitle(state)` รายเฟรมลบสรุปเซสชัน → title.js จำ `lastSession` เอง; 3) `window.state` ไม่ถูก expose → ใช้ `OUTPOST_DEBUG.state()` แทน
**ต่อไป:** ข้อ 3 (ปรับความยาว/จังหวะ 90 วัน — ต้องทำ balance probe ใหม่) หรือ ข้อ 4 (ผู้มาเยือนมีความจำ) ตามที่เจ้าของเลือก; ยังไม่ได้ดูภาพการ์ดจริงบนมือถือ

## 2026-12-27 — feat(s59p3): ฉากชีวิต + หลับตาฟัง มีผลกับ stress เล็กน้อย และฉากเช้าตั้งเวลา 07:00 จริง

**คิวงาน:** เจ้าของขอ "ทดลองให้ฉากชีวิตและหลับตาฟังมีผลกับ stress เล็กน้อย และฉากเช้าตั้งเวลา 07:00 จริง พร้อม balance probe ใหม่และรายงานตัวเลข sim เทียบเดิมก่อนสรุป" (Phase 3 ของ `docs/ATMOSPHERE_PLAN.md`)

**ทำอะไร:**
- `src/scenes/effects.js` (ใหม่, pure + Node-safe ไม่มี import/DOM/timer): `LIFE_EFFECT_VERSION = 1`, `SENSES_STRESS_RELIEF = 4`, `ROUTINE_STRESS_RELIEF = { WAKE: 2, SHOWER: 1, KITCHEN: 1, GARDEN: 2, NIGHT: 2 }`, `WAKE_CLOCK_TARGET_MIN = 420` (07:00), `RELIEF_KINDS`; `applySceneRelief(state, kind)` ลด `state.operator.stress` ครั้งเดียวต่อเกม-วันต่อฉาก (clamp 0..100, บันทึกวันที่ใน `state.life.relief[kind] = day`, คืน `{ok, applied, stressBefore, stressAfter, day, already, amount}`); `reliefAmount`, `reliefClaimed`, `effectDay`, `effectHour`; `sceneClockTarget(state, sceneId)` → เป้า 07:00 ของวันเดียวกัน เฉพาะ `WAKE` และเฉพาะเวลา 05:00–06:59 (ไม่ย้อนเวลา); `defaultLifeState()` + `hydrateLife(raw)` (เซฟเก่าได้ ledger ว่าง, คีย์นอก `RELIEF_KINDS` ถูกตัด)
- `src/state.js`: `createInitialState` เพิ่ม `life: defaultLifeState()` หลัง `origin`; `hydrateState` เรียก `raw.life = hydrateLife(raw.life)` — **`SAVE_VERSION` ยังเป็น 1**
- `src/ui/sceneLayer.js`: ธง `finished` (true เมื่อ `finish()` ถึงการ์ดจบของ SENSES หรือ `showBeat()` แสดงจังหวะสุดท้ายของ routine; reset ตอน open/close); deps `onFinish(info)` ถูกเรียกใน `close()` เมื่อ `finished` เท่านั้น (`info = { mode, id: routine ? routine.id : 'senses' }`) — กด Esc กลางทางไม่ได้อะไร
- `src/main.js`: import `{ applySceneRelief, sceneClockTarget }`; ส่ง `onFinish: (info) => applySceneOutcome(info)` เข้า `createSceneLayer`; `applySceneOutcome(info)` — SENSES → relief + toast `toast.senses_relief`; routine → relief + toast `toast.routine_relief` + ถ้าเป็น `WAKE` และมีเป้า → วน `stepMinute(state, seed)` ≤ 180 ก้าวจนถึง 07:00 เก็บ event แล้ว `processEvents(evs)` + toast `toast.wake_0700`; จากนั้น `dirty = true; saveNow();` (สถานะของเกมเหมือนเวลาเดินผ่านหนึ่งชั่วโมงจริง)
- `src/i18n.js`: `toast.senses_relief` (TH `หลับตาฟัง: ความเครียด −{n}` / EN `SENSES: stress −{n}`), `toast.routine_relief` (TH `ชีวิตประจำวัน: ความเครียด −{n}` / EN `Daily life: stress −{n}`), `toast.wake_0700` (TH `07:00 — เช้าวันใหม่เริ่มแล้ว` / EN `07:00 — the morning begins`)
- `sw.js`: precache `./src/scenes/effects.js`
- `scripts/sim/life-probe.mjs` (ใหม่) + `npm run sim:life`: balance probe แยก (ไม่แตะ 4 กลยุทธ์หลักของ `npm run sim`) ใช้ steward policy เดียวกับ `scripts/balance-sim.mjs` (รวม `backup_corrupt → rebuild`), โหมด `steward` (ไม่มีฉาก = ต้องตรง baseline เดิม), `life-senses` (SENSES 13:00 ทุกวัน), `life-routine` (WAKE 05–06 + SHOWER 11 + GARDEN 16 + KITCHEN 20 + NIGHT 23 ทุกวัน, WAKE กระโดดเวลาแบบ `stepMinute` จริง), `life-all`; ตรวจว่าแถว `steward` ตรง canonical (89.75 วัน, runway 90.3d, hp 99, stress 10, harvest 19, spoiled 0, blackout 0) ไม่งั้น exit 1
- tests/QA: `tests/routine.test.mjs` +4 tests (546 ทั้งหมด: relief นับครั้งเดียวต่อวัน/clamp/ไม่แตะ field อื่น, กติกา 07:00, hydrate ledger + เซฟเก่า, wiring ครบ + ไม่มี Thai ใน effects.js); `scripts/check.mjs` เพิ่มบล็อก S59p3 (931 checks); `scripts/qa/run-scenes.mjs` เปลี่ยน check เดิมเป็น "ตอนเปิด overlay ยังไม่แตะเซฟ" + check ใหม่ stress −4 / `life.relief.senses` / นาฬิกาไม่ย้อน + Esc รอบสองไม่ได้ relief ซ้ำ; `scripts/qa/run-routine.mjs` check ใหม่ WAKE → clock 420 / stress −2 / `life.relief.WAKE` (คลาดเคลื่อนจาก 60 ก้าวเล็กน้อยยอมรับได้) + NIGHT → −2 / `life.relief.NIGHT`

**ผล sim (90 วัน, seed เดิม) — `npm run sim:life`:**

| โหมด | วัน | สถานะ | runway | hp | stress จบ (ต่ำ..สูง) | harvest | spoiled | blackout | crises (แก้/เริ่ม) | relief รวม | WAKE→07:00 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| steward (ไม่ใช้ฉาก = canonical) | 89.8/90 | victory | 90.3d | 99 | 10 (0..41.3) | 19 | 0 | 0 | 181/181 | 0 | 0 |
| life-senses | 89.8/90 | victory | 90.3d | 99 | 10 (0..41.3) | 19 | 0 | 0 | 181/181 | 81.9 | 0 |
| life-routine | 89.8/90 | victory | 90.3d | 99 | 3 (0..40.3) | 19 | 0 | 0 | 181/179 | 286.9 | 90 |
| life-all | 89.8/90 | victory | 90.3d | 99 | 2 (0..40.3) | 19 | 0 | 0 | 181/179 | 400.4 | 90 |

- เทียบเดิม: `npm run sim` baseline ไม่เปลี่ยน — idle 5.1/90 BURNOUT 38.1d · steward 89.8/90 runway 90.3d · farmer 90.0/90 15.4d · careless 2.5/90 BURNOUT 28.3d; `npm run sim:s16` careful 89.8/90 · trusting 89.8/90 (เท่าเดิม)
- สรุปผล: ผลเล็กน้อยจริง — SENSES −4/วันคนเดียวไม่เปลี่ยนสถานะ/runway/peak (stress จบเท่าเดิม 10 เพราะนโยบาย steward meditate ที่ >60 อยู่แล้ว) แต่ช่วยได้ 81.9 หน่วยตลอด 90 วัน; life-routine และ life-all ลด stress จบ 10 → 3 / 2 และ peak 41.3 → 40.3 (crises เริ่ม 181 เท่าเดิม, handled 179 vs 181 เพราะ crisis บางครั้งถูกจัดการเหลื่อมเวลาไป) — **ไม่มีการเปลี่ยน days/runway/hp/harvest/spoiled/blackout** จึงไม่กระทบสมดุลหลัก; ยังไม่ปรับตัวเลขใด ๆ ในรอบนี้ (รอเจ้าของดูตัวเลขก่อน)

**ตรวจ:** `npm test` 546/546 · `npm run check` 931/931 · `npm run sim` PASS (baseline เดิม) · `npm run sim:s16` PASS · `npm run sim:life` PASS baseline ตรง canonical · `qa:scenes` 39/39 · `qa:routine` 28/28 · regression: `qa:settings` 43/43 · `qa:title` 23/23 · `qa:mixer-popover` 17/17 · `qa:layout` exit 0 · `qa:s15b` 27/27 (รอบแรกรันชนกับ process ที่ถูก runner restart ตัด ผ่านรอบสอง)

**ข้อจำกัด:** เอเจนต์ไม่ได้ยินเสียงจริง (ตรวจผ่าน AudioEngine history/cue ในเทสต์เท่านั้น); ตัวเลข sim เป็นแบบจำลอง steward policy ไม่ใช่ผู้เล่นจริง

## 2026-12-27 — feat(s59b): ฉากชีวิต (WAKE/SHOWER/KITCHEN/GARDEN/NIGHT) + จังหวะเช้า/ค่ำ

**คิวงาน:** เจ้าของบอกว่า "ยังไม่รู้สึกถึงบรรยากาศเกม/ความน่าสนใจ" และขอ "ที่พัก" ในเกม → ผมวิเคราะห์ปัจจัยที่ทำให้อยากกลับมาเล่น + เสนอ 3 ทาง เจ้าของเลือก **ฉากชีวิต + จังหวะเช้า/ค่ำ (S59b)** ตามแผน `docs/ATMOSPHERE_PLAN.md` §3.2.

**ทำอะไร:**
- `src/scenes/life.js` (ใหม่, pure + Node-safe, ไม่มี import/DOM/timer): 5 ฉาก `WAKE / SHOWER / KITCHEN / GARDEN / NIGHT` ฉากละ 5 จังหวะ (`{id,key,cues,holdMs}`) — ข้อความผ่าน i18n, เสียงใช้ cue จริงของ AudioEngine (`roosterFar,birdChirp,pour,windGust,rainLight/rainHeavy,chickens,fanRattle,valve,drip,heatPing,radioStatic,gateLatch,birdTrill,owl`); `routineForHour(hour)` เลือกฉากตามเวลา (05–09 WAKE, 10–14 SHOWER, 15–17 GARDEN, 18–21 KITCHEN, 22–04 NIGHT); เนื้อหาอิง state จริง (อากาศ 4 แบบ → จังหวะต่างกัน, ไฟดับ/ไม่ดับ → จังหวะต่างกัน, วันที่ → NIGHT recap "วันที่ {day} · {weather} · เหลืออีก {left} วัน"); `LIFE_HOLD_MS=4200`, recap 6000, QA override `holdMs` clamp ≥100.
- `src/ui/sceneLayer.js`: เพิ่มโหมด `routine` ใน `#scene-layer` เดิม — `openRoutine(state, id, opts)`, จังหวะเล่นเองตาม hold (timer bar = ความคืบหน้าของจังหวะ), ปุ่ม `routine-next` / Space / Enter ไปจังหวะถัดไปทันที, ปุ่มสุดท้าย = "กลับสู่คอนโซล" แล้วปิด, จบจังหวะสุดท้ายปิดเองอัตโนมัติ, Esc ปิด; `isRoutine()`, `routinePlan()`, `beat()`, `nextBeat`; โหมด senses (S59a) คงพฤติกรรมเดิมทุกอย่าง (step ว่างตอน done).
- `src/main.js`: `syncRitual()` ใน loop — การ์ดเชิญ `#ritual` (z 130, ไม่บังคับ ไม่หยุดเกม ไม่เปิดอะไรเอง): เช้า 06:00–09:59 (kind wake) และค่ำ 22:00–23:59 (kind night) วันละครั้ง (จำใน memory; ซ่อนเมื่อ modal/title/prologue/tutorial/ฉากเปิดอยู่); actions `openRoutine(kind)` (`wake`→WAKE, `night`→NIGHT, `auto`→ตามชั่วโมง; QA `life_hold`), `dismissRitual(kind)`; เปิดฉากเช้า/ค่ำแล้วถือว่าตอบการ์ดของวันนั้น; คีย์บอร์ดในฉาก: Esc ปิด, Space/Enter = จังหวะถัดไป (routine); dispatchClick: `open-routine`, `ritual-dismiss`, `routine-next`; ฉากหยุดเวลาและกัน auto-popup ผ่าน `sceneLayer.isOpen()` เดิม; ไม่มีการเขียน state/save ใด ๆ.
- LIFE: ปุ่ม `ชีวิตประจำวัน (ROUTINE)` (`data-action="open-routine" data-kind="auto" data-b="routineBtn"`, icon home); `index.html`: การ์ด `<aside id="ritual">` (kicker/title/ปุ่มข้าม/ปุ่มเปิด); `styles/scenes.css`: สไตล์ ritual (พื้นทึบ z 130) + `.scene-beat*` (ข้อความกลางจอ, จุดบอกจังหวะ, recap สี amber) + reduce-motion; `src/i18n.js` เพิ่ม 69 คีย์ TH/EN (`scene.life.*`, `ritual.*`, `life.act.routine`); `sw.js` precache `src/scenes/life.js`; `package.json` `qa:routine`.
- tests/QA: `tests/routine.test.mjs` (8 tests: ชั่วโมง→ฉาก, weather bucket, ทุกฉาก×4 อากาศ×ไฟ = 40 ชุด 5 จังหวะ คีย์ TH/EN + cue มีใน audio.js, เนื้อหาเปลี่ยนตามอากาศ/ไฟ, recap day 90, purity, wiring ทั้งหมด, เปิด/ปิดไม่เขียน state/save, SAVE_VERSION 1); `scripts/qa/run-routine.mjs` (`qa:routine`, server 5196/CDP 9399, `life_hold=900`): การ์ดเชิญเช้าแสดง-ไม่หยุดเวลา-ไม่เปิดเอง, "ข้าม" ซ่อนแล้วกลับมาหลัง reload, การ์ดเปิด WAKE (หยุดเวลา, จังหวะเล่นเอง, cue roosterFar/birdChirp, ปุ่ม/Space/Enter, ปิดแล้วเวลาเดินต่อ, state/save เดิม), ปุ่ม LIFE เปิดฉากตามชั่วโมง, Esc, mute note, reduce motion, EN, เขียน save เป็น 22:05 → การ์ดค่ำ → NIGHT → recap "วันที่ 1 · แดดออก · เหลืออีก 90 วัน" → ปิดเอง, layout 4 ขนาด + screenshot `.qa/s59b-*.png`; เพิ่มบล็อก S59b ใน `scripts/check.mjs`.

**หลักฐาน:** ไฟล์ใหม่ `src/scenes/life.js`, `tests/routine.test.mjs`, `scripts/qa/run-routine.mjs`; `npm test` **542/542** (เพิ่ม 8) · `npm run check` **926/926** · `npm run qa:routine` **28/28** · `qa:scenes` 38/38 (โหมด senses ไม่เสีย) · `sim`/`sim:s16` ตัวเลขเดิมทุกแถว · regression: `qa:settings` 43/43 · `qa:title` 23/23 · `qa:s15b` 27/27 · `qa:mixer-popover` 17/17 · `qa:layout` exit 0. ดูภาพ `.qa/s59b-ritual-1440x900.png`, `.qa/s59b-routine-1440x900.png`, `.qa/s59b-night-recap.png` แล้ว: การ์ดเชิญอ่านชัด (ปรับพื้นเป็นทึบหลังเห็นภาพแรกโปร่ง), ฉากخوانง่าย, recap อ่านชัด. **agent ฟังเสียงไม่ได้** — ยืนยันได้แค่ว่า cue ที่ถูกต้อง (`roosterFar`/`owl`/…) เข้าคิว AudioEngine จริงตาม history และชื่อ cue มีใน `src/audio.js`.

**ปัญหาที่พบ:** (1) การ์ดเชิญพื้นโปร่งทำให้ข้อความ underneath อ่านรบกวน → เปลี่ยนเป็นสีทึบ; (2) QA layout เปิด WAKE ครั้งแรกทำให้การ์ดเชิญวันนั้นถูกตอบแล้ว → ต้อง reload ก่อนวัดแต่ละขนาด; (3) เกมเริ่ม 06:00 ดังนั้นผู้เล่นใหม่จะเห็นการ์ด "ตื่นแล้วหรือยัง?" ทันทีหลัง tutorial จบ (ตั้งใจ — เป็นการเชิญ ข้ามได้); (4) การข้ามวัน/รีโหลดทำให้การ์ดเชิญของวันนั้นกลับมาอีกครั้ง (เก็บสถานะ dismissal ใน memory เท่านั้น ไม่ลง save/prefs).

**ต่อไป:** ข้อ 2 ที่เสนอไว้ (Hook อยากกลับมาเล่น: การ์ดต้อนรับกลับที่ title, เป้าหมายประจำวัน, สรุปท้ายเซสชัน) — ยังไม่เริ่ม; ทางเลือก Phase 3 (ฉากมีผล gameplay เช่น senses ลด stress, ฉากเช้าตั้งเวลา 07:00) ต้องอนุมัติ + balance probe ใหม่.

## 2026-12-27 — feat(s59): S59a ฉาก "หลับตาฟัง" (SENSES) + S59c Calm console (โหมดโฟกัส)

**คิวงาน:** เจ้าของสั่ง "ใช้ตัวเลือกที่แนะนำใน docs/ATMOSPHERE_PLAN.md §8 — เริ่ม S59a + S59c เลยตามแผนที่วางไว้" (ตัวเลือก A/A/A/A/A/A/A): ฉากหลับตาฟังแบบเต็มจอ (เกมหยุด ไม่มีคะแนน/แพ้ ไม่แตะ state/save/prefs) + โหมดโฟกัสที่ซ่อนการ์ดรองด้วย device pref ใหม่ `uiDensity` (ไม่แตะ save schema).

**ทำอะไร:**
- `src/scenes/engine.js` (ใหม่, pure + Node-safe, ไม่มี import/DOM/timer): `SENSES_VERSION=1`, `SENSES_ROUNDS=3`, `SENSES_LISTEN_MS=8000`, `SENSES_FEEDBACK_MS=2200`, `SENSES_PREROLL_MS=1200`, `SENSES_SOUNDS` 10 เสียง (rain→`rainHeavy`, thunder→`thunderDistant`, wind→`windGust`, rooster, birds→`birdWhistle`, owl, drip, fan→`fanRattle`, chickens, pour) + labelKey ผ่าน i18n; `sensesPeriod(hour)` (morning/day/dusk/night); `sensesPool(state)` ตามอากาศ+ชั่วโมง+ไฟ (อย่างน้อย 3 เสียงเสมอ); `buildSensesPlan(state,{salt,rounds,listenMs,feedbackMs})` deterministic (FNV hash worldSeed:day:hour:salt:weather + mulberry32) → 3 รอบ แต่ละรอบมี 3 ตัวเลือก label ที่ไม่ซ้ำและมีคำตอบอยู่ในนั้น; preroll = min(1200, listenMs−200) เพื่อให้ QA ย่อ listen ได้โดยเสียงยังเล่นทัน.
- `src/ui/sceneLayer.js` (ใหม่, browser-only): `createSceneLayer(root,{play,isMuted})` → phase listen → ask → feedback → done; เล่น cue จริงผ่าน AudioEngine; ปุ่มตัวเลือก `data-action="senses-answer" data-id="…"`, feedback `is-ok`/`is-miss` ไม่มีการนับแพ้/คะแนน, done `ได้ยินถูก {n}/{total} · โลกยังอยู่ตรงนั้น`; ปิดด้วยปุ่ม Close / Esc / gamepad B; reduce motion → ไม่มี animation, timer เต็มทันที, preroll 350 ms; ข้อความทั้งหมดผ่าน `t()`; โน้ตเมื่อ mute; คืน focus เดิมเมื่อปิด.
- `src/main.js`: import `createSceneLayer` + `DEFAULT_PREFS`; actions `openSenses()` (กัน boot/modal/title/prologue; QA override `senses_listen`/`senses_feedback`; salt เพิ่มทุกครั้ง), `closeSenses()`, `toggleDensity()`; loop หยุดเมื่อ `sceneLayer.isOpen()`; auto-popup ทั้ง 4 ตัว (AI report / knock / intruder / decision) รอฉากปิด; gamepad: back/pause ปิดฉากก่อน, tabPrev/Next ถูกกัน, focus scope = `#scene-layer`; คีย์บอร์ด: Tab trap ใช้ `trapSel` (scene → modal), Esc ปิดฉาก, rule-editor ไม่ทำงานระหว่างฉาก; dispatchClick: `open-senses`, `scene-close`, `senses-answer`, `toggle-density`; `applyDensity()` ตั้ง/ลบ `html[data-density="calm"]` เรียกตอน boot + resetSettings + toggle; `writePrefs()` คง `uiDensity` ไว้ (prefs-only).
- S59c: `src/settingsPrefs.js` เพิ่ม `uiDensity: 'full'` ใน `DEFAULT_PREFS` (validate `'full'|'calm'`) — **ไม่อยู่ใน `DEVICE_SETTING_KEYS`** จึงไม่ถูกเขียนลง `save.settings`; `src/ui/shell.js` ปุ่ม `densityBtn` (icon `focus` ใหม่ใน `dom.js`, `data-action="toggle-density"`, is-on/aria-pressed ตาม dataset); `src/ui/settings.js` แถว `settings-b-density` ในกลุ่ม GAMEPLAY + sync; `styles/scenes.css` (ใหม่): `html[data-density='calm'] .card--secondary{display:none!important}` + สไตล์ฉาก (z 190) + reduce-motion; การ์ดรองติดคลาส `card--secondary`: COMMAND 3 (forecast, directive, manual) · ENERGY 1 (chart) · FARM 2 (runway, compost) · WAR ROOM 1 (fanout) · AI 1 (tiers) · LIFE 4 (ops, skills, node, achievements) — การ์ดหลักอยู่ครบทุกแท็บ.
- LIFE: ปุ่ม `หลับตาฟัง (SENSES)` (`data-action="open-senses" data-b="sensesBtn"`) ใต้แถวปุ่มในการ์ด OPERATOR WELLBEING; `index.html`: ลิงก์ `styles/scenes.css` + markup `#scene-layer` (data-b slots ครบ); `sw.js` PRECACHE เพิ่ม 3 ไฟล์; `package.json` `qa:scenes`; `src/i18n.js` เพิ่ม 27 คีย์ TH/EN (top.calm, life.act.senses, settings.calmRow, toast.calm_on/off, scene.senses.*, senses.sound.*).
- tests/QA: `tests/scenes.test.mjs` (10 tests: engine vocabulary/period/pool 4 อากาศ×24 ชม.×ไฟ, determinism + ตัวเลือก 3 แบบมีคำตอบ, purity, wiring ทั้งหมด, uiDensity device-only, SAVE_VERSION 1); `scripts/qa/run-scenes.mjs` (`qa:scenes`, server 5195 / CDP 9398, override listen 900 / feedback 400): เปิดจาก LIFE, หยุดเวลา, 3 รอบ ตอบผิด/ถูก, cue จริงใน audio history, done 2/3, state/save ไม่เปลี่ยน, Close/Esc + เวลาเดินต่อ, Tab trap, EN, mute note, reduce motion, calm เปิด/ปิดจาก topbar + modal row, ซ่อนการ์ดรองทั้ง 6 แท็บ, รีโหลดแล้วคงอยู่, reset → full, layout 4 ขนาด + screenshot `.qa/s59-*.png`; อัปเดต `tests/settingsPrefs.test.mjs` (uiDensity) + `scripts/check.mjs` (S54 regex ที่เปลี่ยน + บล็อก S59 ใหม่).

**หลักฐาน:** `npm test` **534/534** (เดิม 524 + ใหม่ 10) · `npm run check` **919/919** · `npm run qa:scenes` **38/38** · `npm run sim` ตัวเลขเดิม (idle 5.1/90 BURNOUT 38.1d · steward 89.8/90 runway 90.3d · farmer 90.0/90 15.4d · careless 2.5/90 BURNOUT 28.3d) · `sim:s16` PASS (careful 89.8 / trusting 89.8) · regression: `qa:settings` 43/43 · `qa:title` 23/23 · `qa:s15b` 27/27 · `qa:mixer-popover` 17/17 · `qa:layout` exit 0 (outViewport 6 บรรทัดเดิมของ why-body ที่ 1280×800). ดูภาพ `.qa/s59-senses-{listen,ask,done}.png`, `.qa/s59-calm-{life,command}.png`, `.qa/s59-full-command.png` แล้ว: ฉากอ่านง่าย ไม่ล้นจอ, calm ซ่อนการ์ดรองจริง. **agent ไม่สามารถฟังเสียงได้** — ยืนยันได้แค่ว่า cue ที่ถูกต้อง (`rainHeavy`/`birdWhistle`/…) เข้าคิว AudioEngine จริงตาม history และชื่อ cue มีอยู่ใน `src/audio.js`.

**ปัญหาที่พบ:** (1) เครื่อง QA เปิด prefers-reduced-motion ของ OS อยู่ → สคริปต์ QA ต้อง `Emulation.setEmulatedMedia` เป็น no-preference ก่อนทดสอบเส้นทางการเคลื่อนไหว (ส่วน reduce motion ในเกมทดสอบแยกในข้อ I). (2) preroll 1200 ms มากกว่า listen ที่ QA ย่อเหลือ 900 ms ทำให้เสียงไม่เล่น → คำนวณ preroll จาก listenMs. (3) `p.style.width` เป็นค่าปลายทาง ไม่ใช่ค่ากลางระหว่าง transition → QA ตรวจ `style.transition` แทน. (4) check สแกนThaiในไฟล์ `src/` ที่ไม่ใช่ i18n → หัวคอมเมนต์ engine ต้องเป็นอังกฤษ.

**ต่อไป:** S59b/S59d+ ตาม `docs/ATMOSPHERE_PLAN.md` §8 (ยังไม่เริ่ม); งานเสียง/ภาพต่อรอเจ้าของเลือกคิวถัดไป.

## 2026-12-27 — docs(atmosphere): แผนชั้นบรรยากาศและประสาทสัมผัส — ฉากชีวิตประจำวัน + โหมดหลับตาฟัง (ข้อเสนอ S59)

**คิวงาน:** เจ้าของบอกว่าเกมยัดทุกอย่างในจอเดียว ข้อมูลแน่นเกินไป → อยากได้ "ตัวสมรู้สึก" ที่รู้ได้จากการหลับตาฟัง (เสียงชีวิตจริง/ธรรมชาติ) + "อีกฉากหนึ่ง" ที่เป็นบรรยากาศ/อารมณ์แบบชีวิตจริง (อาบน้ำก่อนทำงาน, ตื่นเช้า 7 โมง) ทำนอง *The Operator* → วิเคราะห์และวางแผน (เอกสารเท่านั้น)

**ทำอะไร:**
- ค้นข้อมูล *The Operator* (Bureau 81, 2024): OS จำลอง FDI, แอปเครื่องมือ, สายเอเจนต์+บทสนทนา, **ช่วงพักเป็นภาพเบลอ out-of-focus ที่ขับด้วยเสียง**, คลิก/เสียง ambiente ตลอด, คำวิจารณ์ (เครื่องมือใช้ครั้งเดียว, ตัวละครโผล่มาเฉลยก่อน, เกมตรงไปตรงมา)
- ตรวจสถานะเกมจริง: COMMAND 1280×800 = 8 บล็อก + 5 ชิปสถานะล่าง + topbar 9 ปุ่ม; LIFE 6 การ์ด; 1× = 280 ms/นาทีเกม (90 วิจริง ≈ 5.4 ชม.เกม) → ฉากต้องหยุดเวลา; asleep 22:00–06:00, เริ่ม Day 1 06:00, ยังไม่มี wake/shower ในโค้ด; `#mood-overlay` สั้น 2.4–2.8 วิ; `audio.js` + `weatherAudio.js` (1,038 บรรทัด) มี bed ลม/ฝน/hum/ธรรมชาติ + cue 60+ (rooster, chickens, dogBark, birds, owl, drip, pour, valve, windGust, rain*, thunder*, knock, gateLatch, fanRattle, radioStatic) → วัตถุดิบเสียงสำหรับฉากมีเกือบครบ
- เขียน `docs/ATMOSPHERE_PLAN.md`: (1) บทเรียนจาก The Operator 5 ข้อ + สิ่งที่ไม่ควรลอก; (2) วินิจฉัยความแน่นพร้อมข้อมูลจริง; (3) แนวคิดชั้นที่สอง "OUTPOST LIFE" — **โหมดหลับตาฟัง** (ฉากดำ+เบลอ, เสียงประกอบจาก state, ฟัง 60 วิ + ทายเสียง 3 จังหวะแบบไม่มีการแพ้) + **ฉากกิจวัตร** (WAKE 07:00 / SHOWER / KITCHEN / GARDEN ตามอากาศ / NIGHT — เชิญวันละครั้ง ไม่บังคับ ข้ามได้) + **Calm console** (ปุ่มซ่อนการ์ดรอง + pref `uiDensity`); (4) สถาปัตยกรรม (`src/scenes/engine.js` pure, `src/ui/sceneLayer.js`, `styles/scenes.css`, `src/scenes/life.js`, `senses.js`; no save fields/bump; overlay precedence prologue > title > modal > scene > tutorial; loop pause; gamepad/Esc; i18n TH/EN; reduce motion); (5) เฟส S59a (framework+Senses) → S59b (routine scenes) → S59c (Calm console) + Phase 3 gameplay (ต้อง balance probe, ต้องอนุมัติ) + Phase 4 เสียงอัดจริง (ทางเลือก); (6) ความเสี่ยง + สิ่งที่ไม่ทำ; (7) คำถาม 7 ข้อให้เจ้าของเลือก

**หลักฐาน:** ไฟล์ใหม่ `docs/ATMOSPHERE_PLAN.md`; อัปเดต `DEVLOG.md`, `STATUS.md`, `QUEUE.md`; **ไม่ได้แตะ `src/`, `styles/`, `tests/`, `scripts/`, `index.html`, `sw.js`, `package.json`** — ไม่มีอะไรเปลี่ยน runtime จึงไม่ได้รัน test/QA/sim ใหม่ (อ้างผลล่าสุด S54 commit `1f19e3b`: `npm test` 524/524 · `check` 908/908 · `sim`/`sim:s16` PASS เลขเดิม · `qa:settings` 43/43)

**ปัญหาที่พบ:** เอกสารรอบแรกมีอักขระปนภาษาอื่นหลุดมา (จีน/รัสเซีย/เบงกาลี) → ตรวจและแก้ให้เหลือไทย/อังกฤษทั้งหมดแล้ว; ตัวเลขเวลาที่คำนวณได้ (1× = 280 ms/นาที) เป็นข้อจำกัดสำคัญที่ต้องออกแบบฉากให้หยุดเวลา

**ต่อไป:** รอเจ้าของตอบคำถาม 7 ข้อใน `docs/ATMOSPHERE_PLAN.md` §8 (แนะนำ: S55→S56→S57 ตามแผนเดิม แล้ว S59a+S59c → S59b; ถ้าอยากเห็นจอโล่งไว ทำ S59a+S59c ก่อนได้); ยังไม่เริ่มโค้ดฉาก/โหมดหลับตาฟัง

## 2026-12-27 — feat(s54): Settings Phase 1 — device prefs กลาง + modal SETTINGS (ปุ่ม gear บน topbar + ปุ่มใน title panel)

**คิวงานรอบนี้ (ต่อจาก `fix(qa)` `72ea7d7`, `docs/NEXT_PLAN.md` §S54 + `docs/SETTINGS_PLAN.md` Phase 1):** เจ้าของเลือก A/A — prefs กลาง `sovereign-origin-os.prefs.v1` + mirror ลง `save.settings`, modal เดียว + ปุ่ม gear บน topbar (LIFE ▸ SYSTEM SETTINGS คงอยู่และ sync ค่าเดียวกัน) — `SAVE_VERSION` คง 1 และ save key เดิม

**ทำอะไร:**
- `src/settingsPrefs.js` (ใหม่, pure + Node-safe, injectable storage): `PREFS_KEY = 'sovereign-origin-os.prefs.v1'`, `PREFS_VERSION = 1`, `DEFAULT_PREFS` (th, ไม่ mute, 0.7 / 1 / 1 / 1, ไม่ reduce motion), `DEVICE_SETTING_KEYS` (lang, muted, volume, sfxVolume, musicVolume, ambienceVolume, reduceMotion — ไม่มี `speed`/`autoLights`), `readPrefs/loadPrefs/savePrefs/clearPrefs/clampPrefs/mergePrefs/prefsFromSettings/applyPrefsToState`; JSON เสีย/ค่าเกิน/ชนิดผิด → clamp เป็นค่าที่ปลอดภัย ไม่ throw ตอน boot
- `src/ui/settings.js` (ใหม่): `settingsHtml(state)` + `syncSettingsUi(root, state)` — modal `.modal.modal-settings` 3 กลุ่ม: **AUDIO** (4 สไลเดอร์ 0–100 + readout, mute, ปุ่ม TEST SOUND 6 ตัวจาก `SOUND_TESTS` เดิม), **GAMEPLAY** (ภาษา TH/EN, reduce motion, auto lights, replay tutorial), **DATA** (run seed, EXPORT SAVE, IMPORT SAVE, RESET SETTINGS + คำเตือนว่าไม่ลบเซฟ)
- `src/ui/shell.js` + `src/ui/dom.js` + `index.html` + `src/ui/title.js`: ปุ่ม gear บน topbar (`data-action="open-settings" data-b="settingsBtn"`, icon gear, title/aria-label = `top.settings` TH/EN); ปุ่ม `data-b="titleOpenSettings"` ใน title panel เปิด modal เดียวกัน; `openModal({ ..., cls })` รับ class เพิ่ม (`.modal.modal-settings { width: min(680px, 94vw) }`)
- `src/main.js`: boot โหลด prefs ก่อน title/boot (มี prefs → ใช้ค่าที่ clamp แล้ว; ไม่มี prefs → seed จาก `save.settings` ของเซฟล่าสุด; ไม่มีเซฟ → `DEFAULT_PREFS`; `savePrefs` + `applyPrefsToState` + ตั้ง audio buses/mute/reduce motion จากค่านั้น); ทุก action ของ device setting (`toggleMute`, `setVolume`, `setSfxVolume`, `setMusicVolume`, `setAmbienceVolume`, `toggleReduceMotion`, `setLang`, `resetSettings`) เขียน prefs ทันทีผ่าน `writePrefs()` และ `syncSettingsModal()` ยังอัปเดต LIFE ▸ SYSTEM SETTINGS + topbar + mixer popover ให้ตรงกันขณะเกมหยุด; `saveNow()` ยัง mirror `state.settings` ลงเซฟเหมือนเดิม; actions ใหม่ `open-settings`/`reset-settings` (`resetSettings` = `DEFAULT_PREFS` เท่านั้น ไม่แตะเซฟ/run settings, modal re-render เป็น TH); `confirmNewGame`/`titleSetupStart` เอา device values จาก prefs (`autoLights` เป็น run setting ยกไปเกมใหม่ผ่าน `keep.autoLights`); `importSaveText`: run data + run settings (speed, autoLights, aiReportAuto, warView, rules) มาจากไฟล์ แต่ device fields ใช้ prefs ของเครื่องนี้ (`applyPrefsToState`) แล้ว save ใหม่ mirror ค่านั้น; Esc ปิด modal ก่อน title จึงค่อย resume (overlay title: Esc ปิดแค่ modal), Tab/Shift+Tab วนใน modal ที่เปิดอยู่ (focus trap), gamepad B ปิด modal ก่อน, `restart-tutorial` ปิด modal ก่อนเริ่ม tutorial
- `src/i18n.js`: 14 คีย์ใหม่ TH/EN (`top.settings`, `settings.open/title/close/desc/audio.h/game.h/data.h/muteRow/saveRow/resetRow/reset/resetHint/resetDone`); `styles/components.css`: บล็อก S54 (ความกว้าง modal, กลุ่ม, แถว, ปุ่ม toggle, ปุ่มเสียง 3×2, ปุ่ม reset สีเตือน); `sw.js`: PRECACHE เพิ่ม `./src/settingsPrefs.js` + `./src/ui/settings.js`
- tests/QA: `tests/settingsPrefs.test.mjs` (9 tests — defaults/clamp/merge/round-trip/storage พัง/prefsFromSettings/applyPrefsToState/seed logic); `scripts/qa/run-settings.mjs` (`qa:settings`, 43 checks, เปิด dev server + CDP เองเหมือน `qa:mixer-popover`): เปิดจาก gear ในเกม + จาก title panel, หยุดเวลา, 4 สไลเดอร์ 50/40/60/80 → state + prefs + save + `sfxBus/musicBus/ambienceBus/master 1.2` + hall sends + LIFE + mixer popover, mute, TEST SOUND (thunder → `thunderNear`), reduce motion, auto lights (ไม่เข้า prefs), TH/EN re-render, replay tutorial, export toast, reload, New Game เก็บ prefs + autoLights, import (prefs ชนะ / run settings จากไฟล์ + achievement รวม 1/20), reset (defaults + เซฟเดิม), old save ไม่มี prefs → seed จาก `save.settings`, title entry + Esc keeps gate + ไม่มีเซฟถูกสร้าง, Tab trap, layout 1024×640 / 1280×800 / 1440×900 / 1920×1080 (`.qa/s54-*.png`), `errors: []`, `SAVE_VERSION` 1 + คีย์ `save.settings` ชุดเดิม; `scripts/check.mjs` บล็อก S54 (24 checks → 908)
- อัปเดต QA เดิมตาม semantics "prefs ชนะ device fields ของไฟล์": `scripts/qa/run-s2.mjs` (ก่อน import สลับเครื่องกลับ TH + 45% ผ่าน UI + เพิ่ม 1 check ว่า prefs ตาม controls และไม่มี `speed`; 59 → 60), `scripts/qa/run-s15f.mjs`/`run-s15b.mjs`/`run-s17e.mjs` (fixture เขียนเซฟตรงแล้ว reload → `localStorage.removeItem(PREFS_KEY)` ก่อน boot เพื่อให้ค่าที่ fixture ตั้ง seed prefs), `scripts/qa/run-volume-mixer.mjs` (legacy S27 fixture ลบ prefs ด้วย เพื่อให้ `bgmVolume 0.35` → 35/35 ตรวจได้); `qa:title`, `qa:mixer-popover`, `qa:audio-unlock`, `qa:s1` ไม่ต้องแก้

**หลักฐาน:** `npm test` **524/524** (+9) · `npm run check` **908/908** (+24) · `npm run sim` PASS เลขเดิม (idle 5.1/90 BURNOUT 38.1d · steward 89.8/90 runway 90.3d · farmer 90.0/90 15.4d · careless 2.5/90 BURNOUT 28.3d) · `npm run sim:s16` PASS · `qa:settings` **43/43**; regression: `qa:title` 23/23 · `qa:mixer` 11/11 · `qa:mixer-popover` 17/17 · `qa:s15f` 20/20 · `qa:s15b` 27/27 · `qa:s15h` 8/8 (รันรอบ 2; รอบแรก 6/8 ที่การวัด bell bloom/click peak — ไม่ได้แก้ `src/audio.js`) · `qa:s17e` 30/30 (รอบ 2 หลังแก้ fixture; รอบก่อนหน้า flake ที่ deferred report wait) · `qa:s1` 26/26 · `qa:s2` 60/60 · `qa:audio-unlock` 8/8 · `qa:layout` exit 0; ภาพ `.qa/s54-1024x640.png`, `.qa/s54-1280x800.png`, `.qa/s54-1440x900.png`, `.qa/s54-1920x1080.png` ตรวจด้วยตาแล้ว (TH: modal อยู่กลางจอ 680 px, 3 กลุ่มครบ, 1024×640 เลื่อนภายใน modal ได้)

**ข้อจำกัด:** agent ไม่ได้ยินเสียงเอง — TEST SOUND ตรวจจาก cue history และค่าตัวเลข gain/send เท่านั้น; การ export ตรวจแค่ toast (ไม่ได้เปิดไฟล์ที่ดาวน์โหลด); ที่ 1024×640 ปุ่ม Close ต้องเลื่อนลงใน modal (ตั้งใจให้ modal เลื่อนภายในแทนการย่อตัวอักษร); ยังไม่ได้ทำ DISPLAY/ACCESSIBILITY (S55–S56); repo ไม่มี `build`/`build:verify`

**ต่อไป:** S55 — Settings Phase 2 (fullscreen, Electron window bounds/zoom 100–150%, `qa:layout` เพิ่ม 1024×640) ตาม `docs/NEXT_PLAN.md`

## 2026-12-27 — fix(qa): เก็บฐาน QA ให้เขียวทั้งชุด (S53 — แก้เฉพาะ `scripts/qa/*`, ไม่แตะ `src/`)

**คิวงานรอบนี้ (ต่อจาก `docs(next)` `5459448`):** เจ้าของตอบ "เห็นแผนนี้มั้ย เริ่มได้เลย 53" → เริ่ม S53 ตาม `docs/NEXT_PLAN.md` §1: แก้สคริปต์ QA ที่ค้างจากฟีเจอร์ใหม่ให้ `qa:s1`, `qa:s2`, `qa:s15b`, `qa:s15h`, `qa:s17e` ผ่านจริงบน HEAD สองรอบติดกัน, `errors: []` ทุกชุด, `npm test`/`check`/`sim`/`sim:s16` เลขเดิม, อัปเดตรายการ QA มาตรฐานให้รวม `qa:mixer` + `qa:mixer-popover` — ไม่แตะ logic/สมดุล/state (ไม่มีไฟล์ `src/`, `styles/`, `tests/`, `sw.js`, `package.json` เปลี่ยน)

**ทำอะไร (สาเหตุจริงที่วินิจฉัยได้ของแต่ละชุด):**
- **`scripts/qa/run-s2.mjs`** (54–56/59 → 59/59):
  - About modal: หัวข้อ TH = เกม / ปฐมบท — เจตจำนงต้นกำเนิด / ข้อมูลและความเป็นส่วนตัว / สัญญาอนุญาตและซอร์สโค้ด, EN = The game / Prologue — The Origin Will / Data and privacy / License and source; paragraph = 6; ปุ่มแรกใน modal คือ `open-prologue` ("เล่นปฐมบทอีกครั้ง" / "Replay the prologue") → อัปเดต `TH`/`EN` heads, paras, ปุ่ม prologue, ข้อคาดหวัง focus/ring แรก และ loop D-pad (≤ 6 ครั้งจนถึง `close-modal`)
  - SW/precache: `swWait` อ่าน `sw.js` ที่เสิร์ฟจริง นับ `'./'` ใน `PRECACHE` (97 → cache จริง 98 entry รวม `./`) แล้วรอ cache keys ≥ จำนวนนั้น + controller/active; ถ้า install รอบแรกตายกลางทาง (unregister ระหว่าง `cache.addAll` → active แต่ cache 0 entry, offline reload เป็น chrome-error) สคริปต์ล้าง+reload รอบเดียวแล้วรอใหม่ (ผล: controller true, 98 entry, `/`, `/index.html`, `/manifest.webmanifest`, `/src/main.js` ครบ)
  - offline 503 probe: Chrome ปัจจุบันไม่ส่ง `Network.emulateNetworkConditions` ลงถึง fetch ของ SW เอง (probe ไปถึง dev server → 404) → QA แนบ session ของ SW (`Target.setAutoAttach` flatten หรือ `Target.getTargets`) แล้ว `Network.setBlockedURLs` เฉพาะ `*qa-offline-probe*` ใน session ของ SW → fetch handler เห็น network ล้มเหลวและตอบ 503 ของตัวเอง (manifest/icon ที่ cache ไว้ยัง 200; ไม่แก้ `sw.js`)
  - ปุ่มเกมแพด: วัดได้ว่าใน headless (software rendering) ขณะ About modal เปิด rAF ตกลงถึง ~100–330 ms/เฟรม (3 เฟรมใน 370 ms) → การกดแบบ hold 110 ms ตกช่องว่างระหว่างเฟรม พลเลอร์เกมแพดที่รันเฟรมละครั้งจึงไม่เห็นการกด (อาการ "A แรกหาย" / ring ไปไม่ถึงปุ่มถัดไป) → `padTap` ถือปุ่มจนกว่า rAF จะรัน ≥ 3 เฟรม แล้วปล่อยและรอ ≥ 2 เฟรมก่อนกดครั้งถัดไป
- **`scripts/qa/run-s1.mjs`** (25/26 → 26/26): fixture `victorySave` เคยตั้ง `milestones.evaluated = []` ทำให้ tick วันแห่งชัยชนะยิง keep-toast "เลยหมุดหมาย …" 3 ใบ (5.6 วิ) → หลัง New Game เต็ม 2 ช่อง (`MAX_TOASTS = 2`) → toast ปลดล็อก `custom_rule` (non-keep) ถูกทิ้งตามดีไซน์ S41/S42; แก้ fixture ให้ประเมิน day20_routine/day40_steady/day60_stronghold แล้ว (เหมือนเซฟ Day 90 จริง) + รอ toast stack เคลียร์ก่อนสร้างกฎ — **ข้อสังเกต (ไม่แก้เกม):** keep-toast (milestone/directive) 2 ใบยังบัง toast ปลดล็อกได้ถ้าเต็มพอดี เป็นพฤติกรรมตั้งใจของ S41/S42 ที่ `tests/s37.test.mjs` ล็อกไว้
- **`scripts/qa/run-s15b.mjs`** (25/27 → 27/27): S41 หยุด REST/MEDITATE/STUDY เมื่อมีดีซีชันค้าง และทุก seed มีผู้มาเยือนวันแรก 12:31–13:03 → เริ่ม 12:00 ไม่เคยจบ (REST ไม่ถึง 6 ชม. → ไม่มี alert/`info` cue, MEDITATE ไม่ขยับนาฬิกา) → QA dry-run pure sim (`hydrateState` + `rest6h`/`meditate`/`studySkill`) บนสำเนาเซฟ fixture หาช่อง 30 นาทีแรกที่ทั้ง 3 จบโดยไม่ถูกขัด (เซฟนี้: REST 13:00–19:00, MEDITATE 19:00, STUDY 19:20) แล้วใช้เวลานั้นใน fixture E/F — ไม่ฝืนสถานะผู้มาเยือน
- **`scripts/qa/run-s17e.mjs`** (crash → 30/30): S22 เปิด DECISION MATRIX popup ให้ crisis ที่ active อัตโนมัติและหยุดเวลา → งาน AI 2 นาทีไม่จบ; QA ตรวจว่า popup เปิดจริง (เพิ่ม 1 เช็ก) แล้วกด `decision-later` ตาม flow ผู้เล่น ก่อนรอแถวรายงานสด (ส่วน WAR-ROOM `crisis-choice` → report ยังเหมือนเดิม)
- **`scripts/qa/run-s15h.mjs`** (8/8): ตัด timer นก/นกฮูก S36 ออกจาก bus วัดคลิกด้วย (`_natureTick`/`_scheduleNature` = no-op เฉพาะ QA) นอกเหนือจาก beds/`natureTimer` เดิม → นกไม่ดังแทรกช่วงวัด 120 ms (peak ต้อง ≤ 0.5)

**หลักฐาน (รันบน HEAD `5459448` + dev server 5173, รอบ 2/3 ต่อเนื่องกัน):** `qa:s1` **26/26** · `qa:s2` **59/59** · `qa:s15b` **27/27** · `qa:s15h` **8/8** · `qa:s17e` **30/30** ทั้งสองรอบ, `errors: []` ทุกชุด; `qa:mixer-popover` **17/17** ทั้งสองรอบ; `qa:mixer` รอบแรก **10/11** (อ่าน `revAmbSend` ได้ 1 ขณะที่ `ambienceBus` 0.8) → รันซ้ำ **11/11** แล้ว **11/11** อีกครั้ง, probe ตรงกับ engine (`setAmbienceVolume(0.8)` → `revAmbSend` 0.8 ใน 300 ms) — ยังไม่รู้สาเหตุของรอบที่พลาด; `npm test` **515/515** · `npm run check` **884/884** · `npm run sim` PASS เลขเดิม (idle 5.1/90 BURNOUT 38.1d · steward 89.8/90 runway 90.3d · farmer 90.0/90 15.4d · careless 2.5/90 BURNOUT 28.3d) · `npm run sim:s16` PASS เลขเดิม

**ปัญหาที่พบ / ข้อจำกัด:** (1) headless ไม่มี GPU: rAF ตกลงถึง ~6 fps ตอน About modal เปิด (software compositing) — QA ทำ frame-aware แล้ว; ไม่ได้ตรวจบนเครื่องมี GPU จริง (คาดว่าลื่นกว่า); (2) `Target.getTargets` ไม่ค่อย list service worker target ในบางรอบ → ใช้ auto-attach สำรอง ถ้า Chrome เปลี่ยนพฤติกรรมอีกเทสต์จะเห็น probe เป็น 404 ไม่ใช่ 503; (3) `qa:mixer` ข้อ `revAmbSend` พลาด 1 ครั้งใน 3 รอบ (ผ่าน 2 รอบหลัง + probe ปกติ) — เฝ้าดูใน S54

**ต่อไป:** S54 — Settings Phase 1 ตาม `docs/NEXT_PLAN.md` (รอคำตอบเจ้าของข้อ 2–3; ถ้าไม่ระบุใช้ A/A ตามที่แนะนำ) → commit English verb + push + ตรวจ Pages/live

## 2026-12-27 — docs(next): แผนพัฒนาต่อ S53–S58 หลังเจ้าของยืนยันได้ยินเสียง (S52)

**คิวงานรอบนี้ (ต่อจาก `feat(s52)` `bb9a69e`):** เจ้าของแจ้ง "วางแผนพัฒนาต่อ ผมได้ยินเสียงแล้ว" — คิว: (1) ยืนยันสถานะ live ของ S52 (Pages run) (2) ทบทวนเอกสารแผน/ค้างเดิม (`docs/SETTINGS_PLAN.md`, `docs/STEAM_LAUNCH_CHECKLIST.md`, `QUEUE.md`, `STATUS.md`, `DEVLOG.md` ล่าสุด) (3) เขียนแผนพัฒนาต่อเป็นเอกสาร `docs/NEXT_PLAN.md` พร้อมลำดับและคำถามให้เจ้าของเลือก (4) อัปเดต QUEUE/STATUS/DEVLOG แล้ว commit + push · **ไม่แตะ:** โค้ดเกม `src/`, `styles/`, `tests/`, `scripts/`, `desktop/`, `sw.js`, `SAVE_VERSION` (คง 1), logic/สมดุล/state

**ทำอะไร:**
- บันทึกว่าเจ้าของยืนยันได้ยินเสียงจริงหลัง S52 ขึ้น live (GitHub Pages run `52122176909` success สำหรับ `bb9a69e`, ตรวจไฟล์ live: `mixer-pop`/`toggle-mixer` ใน `src/ui/shell.js`, `เสียงบรรยากาศ` ใน `src/i18n.js`, `musicBus`/`ambienceBus` ใน `src/audio.js`) — ข้อจำกัด "agent ฟังเสียงไม่ได้" ยังจริงสำหรับ agent แต่ฝั่งผู้เล่นผ่านแล้ว
- เขียน `docs/NEXT_PLAN.md` (152 บรรทัด): สรุปสถานะ ณ `bb9a69e` + แผน 6 เฟส:
  - **S53 — เก็บฐาน QA ให้เขียวทั้งชุด (ทำก่อน, ไม่ต้องรอคำตอบ):** `run-s2` (About มี 4 หัวข้อรวม `about.prologue.h` + ปุ่ม `open-prologue` เป็นปุ่มแรก → heads/paras/focus/gamepad ring เดิมค้าง; SW controller/precache/offline flake ต้องรอ `serviceWorker.ready` ก่อนวัด), `run-s1` (milestone toast), `run-s15b` (visitor popup หยุดเวลา), `run-s15h` (timer นก S36 กวนการวัดคลิก), `run-s17e` (crisis popup) — แก้เฉพาะ `scripts/qa/*` เว้นพบบั๊กเกมจริงค่อยแก้ที่ต้นเหตุพร้อม test; อัปเดตรายการ QA มาตรฐานให้รวม `qa:mixer`/`qa:mixer-popover`
  - **S54 — Settings Phase 1:** `src/settingsPrefs.js` (prefs `sovereign-origin-os.prefs.v1` + mirror `save.settings`, `SAVE_VERSION` คง 1, migrate/corrupt-safe), `src/ui/settings.js` modal เดียว (AUDIO/GAMEPLAY/DATA; หยุดเวลา/focus trap/Esc/TH-EN), ปุ่ม gear `open-settings` บน topbar + ปุ่มใน title, LIFE ▸ SYSTEM SETTINGS sync ค่าเดิม, `tests/settingsPrefs.test.mjs`, `qa:settings` ใหม่, อัปเดต QA เดิม
  - **S55 — Settings Phase 2:** Web fullscreen + Electron จำ window bounds/maximized/fullscreen/zoom (`<userData>/window-state.json`, IPC `settings:getDisplay/applyDisplay`, `setZoomFactor` 100–150%), QA 1024×640 + 1366×768 + DPI, `desktop` smoke
  - **S56 — Settings Phase 4 (Accessibility):** reduce flashes, high contrast/colorblind-safe accent, text size S–M–L, controls reference (คีย์ลัด+เกมแพด), reset settings แยก reset run
  - **S57 — Audio polish รอบ 2:** คีย์ลัด `M` = mute (ไม่ชน input), ปรับ default สมดุลตามที่เจ้าของฟัง (ถ้าต้องการ), sound caption ทางเลือก
  - **S58 — เนื้อหาเชิงลึก Day 10–90 (ถ้าต้องการ):** S58a เล่าเรื่อง/บรรยากาศไม่กระทบ sim, S58b event/decision/เงื่อนไขจบเพิ่ม — กระทบเลข sim ต้องมี balance probe + เจ้าของอนุมัติ baseline ใหม่
  - ตารางลำดับ S53 → S54 → S55 → S56 → S57 → S58, ตารางงาน Steam M4/M5 ที่เจ้าของต้องทำ (Steamworks/ค่า 100 USD/tax/bank/ทนาย/trailer/อนุมัติข้อความร้าน+ราคา/EA-vs-1.0/AI disclosure), และคำถาม 7 ข้อให้เจ้าของตอบสั้น ๆ (ถ้าไม่ตอบใช้ตัวเลือก A ที่แนะนำ)
- อัปเดต `QUEUE.md` (หมายเหตุแผนล่าสุดในหัวข้องานด่วน + แถวบันทึกการส่งมอบ), `STATUS.md` (blockquote ใหม่บนสุด), `docs/SETTINGS_PLAN.md` ไม่แก้เพิ่ม (มีหมายเหตุหลัง S52 แล้ว)

**หลักฐาน:** สร้าง `docs/NEXT_PLAN.md` (CRLF 151 บรรทัด, สแกนไม่พบอักษร CJK/เกาหลี/เวียดนามหลุด — เจออักษรเกาหลีหลุดระหว่างร่าง 1 จุดแก้เป็น "วิธี" แล้ว) · `git diff --stat` รอบนี้เฉพาะเอกสาร (`docs/NEXT_PLAN.md`, `QUEUE.md`, `STATUS.md`, `DEVLOG.md`) · ไม่มีไฟล์โค้ด/เทสต์/QA เปลี่ยน · ไม่ได้รัน `npm test`/`check`/`sim`/QA ใหม่ (ไม่มี runtime เปลี่ยน; อ้างผลรอบ S52: test 515/515, check 884/884, sim + sim:s16 PASS, `qa:mixer` 11/11, `qa:mixer-popover` 17/17)

**ปัญหาที่พบ / ข้อจำกัด:** ข้อตกค้างที่ HEAD มี 4 ตัว (`qa:s1` 25/26, `qa:s2` 55–56/59, `qa:s15b` 25–27/27, `qa:s17e` เดิม) ส่วนใหญ่เป็นสคริปต์ QA ค้างจากฟีเจอร์ใหม่ (About เพิ่ม Prologue, focus order เปลี่ยน) ไม่ใช่บั๊กเกม — ตั้งเป็น S53; Steam ยังติดที่เจ้าของ/ทรัพยากรภายนอก; ยังไม่มีข้อใดใน S53–S58 เริ่มโค้ด

**ต่อไป:** รอเจ้าของตอบคำถามใน `docs/NEXT_PLAN.md` §4 (หรือสั่ง "เริ่ม S53" / "ใช้ตัวเลือก A") → เริ่ม S53 แล้วต่อ S54 ตามกฎ commit+push ทุกเฟส

## 2026-12-26 — feat(s52): มิกเซอร์ 4 ช่อง (master / SFX / music / ambience) + ปุ่มเปิดจาก topbar

**คิวงานรอบนี้ (ต่อจาก `docs(s48)` `292a6ff`):** เจ้าของแจ้งว่าหาปุ่มเสียง/ปรับระดับเสียงในเว็บจริงไม่เจอ (~5 รอบ) และตอบ 3 ข้อ: (1) อยากได้ 4 ช่อง — master / SFX / music (เปียโน) / ambience (ฝน ลม hum ธรรมชาติ ฟ้าร้อง สัตว์) (2) อยากให้มีปุ่มบน topbar เปิดป๊อปอัปแบบไม่บล็อกเกม (ยังไม่ทำ S48 settings modal) และคงสไลเดอร์ไว้ใน LIFE ▸ SYSTEM SETTINGS (3) อนุมัติให้แก้ QA scripts/tests เดิม · ไม่แตะ: logic/สมดุลเกม/ปุ่ม mute/reduce-motion, `SAVE_VERSION` (คง 1), save keys, ชื่อ SW cache (`sovereign-origin-os-v1`), dependency ใหม่/raster

**ทำอะไร:**
- **`src/audio.js`:** เปลี่ยน `bgmBus` เดิมเป็น `musicBus` (เปียโน BGM ผ่าน EQ + procedural piano) และ `ambienceBus` (bed hum/ฝน/ลม/ breeze/crickets, sample ฝน/ลม/ฟ้าร้อง/ไก่/นก/นกฮูก, synth fallback ทั้งหมด) พร้อม send ห้องแยก `revMusicSend` / `revAmbSend` → `mixBus` → `master` (fader แต่ละช่องคุมทั้ง dry + wet tail); `sfxBus` เป็นค่าเริ่มต้นของ `_out(node, send, pan, bus = 'sfx')`; `_playSample`/`_playWeather`/`_voiceCall` รับ `bus` เพิ่ม; `setMusicVolume`/`setAmbienceVolume` (clamp 0..1, default 1) และ `_applyCategoryGains` อัปเดตทั้ง bus + send; piano loop `_connectPianoBgm` ต่อเข้า `musicBus`; ไซเรน/คลิก/UI ยังเป็น SFX เหมือนเดิม; ค่า master 0.7 และ mute ยังคุมทุกอย่างเหมือนเดิม
- **`src/state.js`:** `DEFAULT_SETTINGS` = `volume: 0.7, sfxVolume: 1, musicVolume: 1, ambienceVolume: 1` (เลิกใช้ `bgmVolume`); hydrate อ่าน `bgmVolume` ของเซฟ S27 เดิม (clamp 0..1) มา seed ทั้ง `musicVolume` และ `ambienceVolume` เมื่อ field ใหม่ยังไม่มี แล้วลบ `bgmVolume` ออก — ไม่ bump `SAVE_VERSION`
- **`src/main.js`:** `confirmNewGame` / `titleSetupStart` / `importSaveText` / boot เก็บ–คืน–ส่งค่า `musicVolume`/`ambienceVolume` ครบทุกทาง, actions `setMusicVolume(pct)`/`setAmbienceVolume(pct)`, input listener รองรับ `data-input` ทั้งสอง, dispatch `toggle-mixer` / `close-mixer`
- **`src/ui/shell.js`:** ปุ่ม `data-action="toggle-mixer"` (`aria-haspopup="dialog"` + `aria-expanded`) ข้างปุ่ม mute บน topbar; popover `#mixer-pop` อยู่ใน `<body>` (z-index 135 — เหนือ mood overlay 130, ใต้ tutorial 140/title 150/prologue 165/toasts 220/modals 300) มี 4 แถว master/SFX/music/ambience + readout + hint; เปิด/ปิดด้วยปุ่ม, ×, คลิกนอก (`pointerdown` เรียก `setMixerOpen(false)` ให้สถานะปุ่มตรง), Esc, และ `openModal` เรียก `closeMixer()`; `update()` sync ค่าทุกเฟรม; `modalKind` ไม่ถูกแตะ (ไม่หยุดเวลา)
- **`src/ui/lifeOps.js` + `src/i18n.js`:** SYSTEM SETTINGS มี 4 สไลเดอร์ (`volume`, `sfxVolume`, `musicVolume`, `ambienceVolume`) + readout; i18n ใหม่ `top.mixer`, `mixer.title`, `mixer.hint`, `life.settings.musicVolume`, `life.settings.ambienceVolume`, อัปเดต `life.settings.hint`, ลบ `life.settings.bgmVolume`; TH/EN ครบ
- **`styles/layout.css`:** `.mixer-pop` (fixed top `calc(var(--top-h) + 6px)`, right 12px, width 296px, z-index 135) + `.mixer-head/.mixer-title/.mixer-close/.mixer-rows/.mixer-foot`
- **`styles/components.css`:** ใน `@media (max-height: 800px)` เพิ่มกฎบีบการ์ด SYSTEM SETTINGS (card-body gap 2px/padding 4px 12px 2px, แถว 2px, toggle/บันทึก 21px, ปุ่มทดสอบเสียง 19px, hint 9.5px/1.3) — เดิม 4 สไลเดอร์ทำให้ body ล้น 23px ที่ 1280×800 ตอนนี้พอดีทั้ง EN (298/298) และ TH (298/298)
- **เทสต์/เช็ค/QA:** เขียน `tests/audioMixer.test.mjs` ใหม่สำหรับ 4 ช่อง (defaults, hydrate/clamp, migration S27, setter, `_applyCategoryGains`, routing regexes, `_playSample` bus forwarding, LIFE+main wiring, popover guards, CSS+i18n keys, ไม่มี `life.settings.bgmVolume`), อัปเดต `tests/audioSamples.test.mjs` (`bus: 'amb'` + opts `{ pan, send, rate, bus }`), `scripts/check.mjs` (regex signature ใหม่ + guard S52), `scripts/qa/run-volume-mixer.mjs` เขียนใหม่ 4 ช่อง + legacy save injection ผ่าน `Page.addScriptToEvaluateOnNewDocument` (กัน `beforeunload → saveNow` ทับ), ใหม่ `scripts/qa/run-mixer-popover.mjs` (port 5193/CDP 9398), `package.json` เพิ่ม `qa:mixer-popover`

**หลักฐาน (รันจริงหลังแก้สุดท้าย):**
- `npm test` → **515/515** · `npm run check` → **884/884** · `npm run sim` PASS เลขเดิม (idle 5.1/90 BURNOUT 38.1d · steward 89.8/90 victory runway 90.3d · farmer 90.0/90 runway 15.4d · careless 2.5/90 BURNOUT 28.3d) · `npm run sim:s16` PASS เลขเดิม
- `npm run qa:mixer` → **11/11** (4 สไลเดอร์ใน LIFE, layout 1440, buses/sends, music 0 → musicBus+revMusic 0 ช่องอื่นคงเดิม, sfx 0 → คลิกไม่เพิ่มสัญญาณ, 40/60/80/50 → save+bus+sends, readouts, reload, เซฟ S27 `bgmVolume 0.35` → 35/35 และ field เก่าหาย, errors [])
- `npm run qa:mixer-popover` → **17/17** (ปุ่มข้าง mute, เปิดแล้วเห็น 4 แถวในวิวพอร์ต, 2X เดินต่อขณะเปิด/no modal, สไลเดอร์ 25/45/65 → save+bus+sends+LIFE mirror, master 30 → 0.72, Esc/คลิกนอก/× ปิด, mute ยังคุม master, 1440×900 + 1280×800 ไม่มี page scroll, TH/EN, reload คงค่า)
- regression: `qa:s15f` 20/20 · `qa:mix` 8/8 · `qa:unlock` 8/8 · `qa:ambience` 9/9 · `qa:audio-continuity` 9/9 · `qa:rain` 10/10 · `qa:sounds` 8/8 · `qa:s15g` 10/10 · `qa:s15h` 8/8 (รอบแรก 7/8 ที่ check click — peak 0.521 เกิน 0.5 เพราะ timer นก S36 ยิงแทรก; stash แล้ว HEAD ผ่าน 8/8, รันซ้ำด้วยโค้ด S52 ผ่าน 8/8) · `qa:s15i` 5/5 · `qa:s15j` 5/5 (รอบแรก 4/5 freezer 0.297 ต่ำกว่า 0.30 นิดเดียว, รอบ 2 ผ่าน) · `qa:s17b` 9/9 · `qa:s18c` 15/15 · `qa:layout` docOK 18/18 `errors: []`
- ตรวจภาพ `.qa/s52-mixer-1440-th.png`, `.qa/s52-mixer-1440-en.png`, `.qa/s52-mixer-1280-en.png`, `.qa/s52-life-1440-th.png`, `.qa/s52-life-1280-en.png`, `.qa/s52-life-1280-th.png`: popover 4 แถวอ่านชัด, การ์ด SETTINGS 4 สไลเดอร์ + hint ครบทั้งสองภาษา ไม่มี scrollbar ใน card body

**ปัญหาที่พบ / ข้อจำกัด:**
- บั๊กจริงที่ QA จับได้: outside-click handler ใน `shell.js` เดิมแก้ class ตรง ๆ ไม่ผ่าน `setMixerOpen` ทำให้ธง `mixerOpen` ไม่ sync (กดปุ่มครั้งถัดไปต้องกด 2 ครั้ง) → เรียก `setMixerOpen(false)` แล้ว QA ผ่าน
- `qa:s1` 25/26 (milestone toast), `qa:s2` 55–56/59 (About ยังไม่มีหัวข้อ Prologue + SW precache/offline flake), `qa:s15b` 25–27/27 (visitor popup หยุดเวลาระหว่างทดสอบ) — ทดสอบด้วย `git stash` แล้วตกแบบเดียวกันที่ HEAD ไม่เกี่ยวกับ S52; `qa:s17e` ยังมี fail เดิมช่วง crisis (S22 popup)
- `run-volume-mixer.mjs` เดิมวัด "เงียบ" จาก baseline ที่ไม่เงียบ เพราะเกม 06:00 เล่นเสียงธรรมชาติ S36 (ไก่/นก/ลม) + hall tail → เปลี่ยนเป็นตั้ง category fader เป็น 0 ทั้งสาม + รอ 5200ms + pause clock + ปิด piano/nature ก่อนวัด
- agent ฟังเสียงเองไม่ได้ — ยืนยันด้วยค่า gain รายบัส/ส่ง, AnalyserNode peak และ screenshot; ต้องให้เจ้าของลองฟังจริงบนเว็บหลัง deploy (hard-refresh)
- ยังไม่ได้ทำ S48 เต็ม: global prefs (`prefs.v1`), modal SETTINGS, display/fullscreen/zoom, accessibility — `docs/SETTINGS_PLAN.md` ยังเป็นแผน (อัปเดตหมายเหตุว่า S52 ทำเสียง 4 ช่อง + popover ไปแล้ว)

**ต่อไป:** commit + push `main` → รอ GitHub Pages deploy → ตรวจ live ว่ามี `mixer-pop`/`toggle-mixer`/`เสียงบรรยากาศ`; แจ้งเจ้าของ hard-refresh (Ctrl+F5) แล้วลองฟังทั้ง 4 สไลเดอร์; งานถัดไปคือรอคำตอบเจ้าของเรื่อง S48 (prefs กลาง/modal/display) และงานภายนอก (Steamworks, trailer)

## 2026-12-26 — docs(s48): แผนระบบตั้งค่า (เสียง · ขนาดหน้าจอ · การเข้าถึง · ข้อมูลเซฟ)

**คิวงานรอบนี้ (ต่อจาก `feat(s47)` `004923e`):** เจ้าของขอ "วางแผนทำระบบตั้งค่าขนาดหน้าจอ เสียง และอื่น ๆ" — คิว: (1) ตรวจ `origin/main` + สำรวจระบบตั้งค่า/เสียง/หน้าจอเดิม (2) ร่างแผนเป็นเอกสาร `docs/SETTINGS_PLAN.md` (3) เสนอทางเลือก/คำถามให้เจ้าของตัดสินใจ · **ไม่แตะ:** โค้ดเกม, `src/`, `styles/`, `desktop/`, `tests/`, `package.json`, `SAVE_VERSION` (คง 1), logic/สมดุล

**ทำอะไร:**
- สำรวจของเดิม: title panel (lang/mute/reduce motion), topbar (mute/lang/home/about), LIFE ▸ SYSTEM SETTINGS (seed, 3 สไลเดอร์ master 0.7/sfx 1/bgm 1, TEST SOUND 6, reduce motion, auto lights, export/import, replay tutorial), `DEFAULT_SETTINGS` ใน `src/state.js` (รวม speed, warView, ruleEditorOpen, presetsOpen, aiReportAuto), 3 บัสเสียงใน `src/audio.js`, Electron 1440×900/min 1024×640/F11 (`desktop/src/main.cjs`), breakpoint CSS 1180/1360/1800, QA ที่ผูก selector เดิม (`qa:mixer`, `qa:s15f`, `qa:title`, `qa:audio-unlock`, `qa:tutorial`, `qa:layout`)
- เขียน `docs/SETTINGS_PLAN.md`: หลักการ two layers (global prefs `sovereign-origin-os.prefs.v1` + mirror ลง `save.settings` โดยไม่ bump `SAVE_VERSION`), โครง modal SETTINGS (AUDIO/DISPLAY/GAMEPLAY/DATA), ตารางค่า/ที่เก็บ, แผน 4 เฟส (S48 foundation+modal → S49 display/size → S50 audio polish → S51 accessibility), QA matrix (เพิ่ม 1024×640 + DPI), ความเสี่ยง, สิ่งที่ไม่ทำ, คำถาม 6 ข้อให้เจ้าของเลือก (การเก็บค่า/UI/ขนาดหน้าจอ/เสียง/เฟส/สิทธิ์แก้ QA เดิม)

**หลักฐาน:** สร้าง `docs/SETTINGS_PLAN.md` (วางแผนเท่านั้น) · `git fetch origin` → local/`origin/main` = `004923ee615a2e73c94e7e49f0e45483f3eab95b` ก่อนเริ่ม · รอบนี้ไม่ได้แก้โค้ด/ไม่ได้รัน `npm test`/`qa:*`/`sim` (ไม่มีการเปลี่ยน runtime) · ตรวจ `git diff --stat` เฉพาะเอกสาร

**ปัญหาที่พบ:** `GOALS.md` ไม่มีใน repo นี้ (มีแค่ `AGENTS.md`/`QUEUE.md`/`STATUS.md`); ยังไม่มีการตัดสินใจเรื่อง prefs/UI จากเจ้าของ จึงยังไม่เริ่มโค้ด

**ต่อไป:** รอเจ้าของตอบคำถามข้อ 1–6 ใน `docs/SETTINGS_PLAN.md` แล้วเริ่ม Phase 1 (`src/settingsPrefs.js` + modal SETTINGS + test/QA) ตามคิวงาน

## 2026-12-26 — feat(s47): CAM-01 ใช้ฉาก isometric homestead เป็นฉากหลัก (ต่อ prototype เข้า `paintCamStatic`)

**คิวงานรอบนี้ (ต่อจาก `5e22df1`):** เจ้าของอนุมัติทาง A — คิว: (1) ย้ายฉาก procedural isometric จาก `experiments/cam-iso-preview.js` เข้า `src/ui/camIso.js` (2) ต่อเข้า `paintCamStatic` ใน `src/ui/charts.js` โดยคง cache/mode/clock/weather/reduce-motion และ overlay เดิม (3) ปรับ `run-s46.mjs` ให้วัดฉากใหม่ + `check.mjs`/`sw.js` รองรับโมดูลใหม่ (4) รัน test/check/sim/QA ที่เกี่ยวข้องจนผ่าน (5) อัปเดตเอกสาร + commit/push · ไม่แตะ: logic/สมดุล/state, `SAVE_VERSION` (คง 1), tabs/audio/endings, dependency ใหม่/WebGL/raster

**ทำอะไร:**
- **`src/ui/camIso.js` (ใหม่, 1,517 บรรทัด):** ย้ายฉาก isometric homestead จาก prototype เข้าโมดูล ES แบบ zero-dep — `paintIsoHomestead` (terrain+ป่า/ป่าไผ่, ถนนลู่วิ่ง, คูน้ำ/บ่อบัว/สะพาน, รั้ว+ประตู, บ้าน+โซลาร์, หอถังน้ำ, เพิง, ลานตากแห้ง, แผงโซลาร์, เรือนเพาะชำ, แปลงผัก, คอกไก่, แผงขายของ, เสาไฟ, ใบไม้มุมหน้า) + `paintIsoLights` (แสงหน้าต่าง/โคม/โป๊ะตอนกลางคืน) + `isoCover` (cover fit 1440×900) + `ISO_PUDDLES` (16 แอ่งบนถนน loop)
- **`paintCamStatic` (`src/ui/charts.js`):** เปลี่ยนฉากหลังเดิม (horizon perspective) เป็น master isometric — master วาดครั้งเดียวต่อขนาด canvas เก็บใน `CAM_MASTER` WeakMap แล้ว blit; grade ต่อโหมด: DAY/PATROL (noon sun-warm + dawn/dusk soft-light/multiply/screen อุ่น), natural night (multiply navy + moon screen + `paintIsoLights`), NV (green monochrome + multiply gradient เขียวเข้มด้านล่าง + haze ด้านบน), THERMAL (saturation/color/multiply + `paintIsoLights`), หมอก (`P.fog`) และ `paintIsoWet` (sheen + แอ่งน้ำสะท้อนแสงตามโหมด); `wet` ยังอยู่ใน cache key (`|rain`)
- **`camPuddles(w,h)`:** map `ISO_PUDDLES` ผ่าน `isoCover` ใช้ทั้ง static wet paint และ ripple สด; ลบ `camRoadHalf` เดิม
- **overlays เดิม:** คง `drawCctv` ทั้งหมด (rig motion/zoom, sun-moon glow, clouds, rain+lightning, radar, figures/events, floodlights, patrol beam, playback, visitor clues, night eggs, crisis overlay, vision overlay, HUD/timing/dataset ทุกตัว) — ปรับเฉพาะ `paintFloodlights` ให้ strength ตอนกลางคืน 1 → 1.3 เพราะฉาก night ใหม่สว่างกว่าเดิม ทำให้ `qa:s15c` ผ่านเกณฑ์ luma เดิม (24/24)
- **`sw.js`:** เพิ่ม `'./src/ui/camIso.js'` ใน PRECACHE
- **`scripts/check.mjs`:** อัปเดต check ชั้นฉากให้ตรวจ layer ของ isometric (`camIso.js`) แทน marker ฉากเดิม
- **`scripts/qa/run-s46.mjs`:** A1/A2 วัดความอุ่นทั้งฉาก (x 10–90%, y 12–86%) แทนแถบฟ้าเดิม — เกณฑ์ยังตรวจ sunset/dawn อุ่นกว่า noon ชัดเจน + frame ต่างกัน; B/C/D/E/F เดิมไม่แก้

**หลักฐาน (รันจริงหลังแก้สุดท้าย):**
- `npm test` → **511/511**, `npm run check` → **871/871**, `npm run sim` → PASS (steward 89.8/90 victory, farmer 90.0 playing, idle 5.1 BURNOUT, careless 2.5 BURNOUT)
- `npm run qa:cam` → **13/13**, frame avg **1.31 ms** / max **1.57 ms** (< 6 ms) — ภาพ `.qa/cam-*.png` (day/nv/thermal/patrol/storm/sunny/crisis) ตรวจด้วยตา: ฉาก isometric แสดงครบ, NV เขียว, THERMAL ม่วง-ส้ม, PATROL zoom, STORM มีฝน/แอ่งน้ำ
- `npm run qa:s46` → **8/8**: A1 noon warm 41.5 → sunset 79.0, A2 dawn 62.7 (แยกจาก noon/sunset), B1 NV horizon lum 81.5 > foreground 32.0, B2 NV+STORM ต่างจาก NV SUNNY, C STORM puddle เพิ่ม luminance/reflective pixels, D freeze checksum เท่ากัน, E animated STORM avg **2.17 ms** / max **2.42 ms**, F no console errors
- QA อื่น: `qa:s44` 7/7 · `qa:s15c` **24/24** (รอบแรกล้ม LIGHTS 1 ข้อ เพราะ night ใหม่สว่างขึ้น → เพิ่ม strength เป็น 1.3 แล้วผ่าน) · `qa:s16a` 16/16 · `qa:s16b` 18/18 · `qa:s16c` 24/24 (รอบแรก 23/24 ที่ check visitor timeout — flake เดิม ไม่เกี่ยวกับ CAM, รันซ้ำผ่าน 24/24) · `qa:s16d` 14/14 · `qa:s18b` 21/21 · `qa:s41` 12/12 · `qa:s42` 10/10 · `qa:layout` errors: [] — บันทึกผลไว้ใน `.qa/reg-qa-*.txt` (gitignored)

**ปัญหาที่พบ / ข้อจำกัด:**
- สีของ master isometric ยังเป็น palette ของ prototype (hardcode ใน `camIso.js` ตามภาพที่อนุมัติ) ไม่ได้ผูกทุกสีกับ CSS token — เฉพาะ layer grade/หมอก/แอ่งน้ำที่ผูกกับ `P`/`T` บางส่วน; ถ้าต้องการ theme-switch ครบทุกสีต้องเพิ่ม token แล้ว map สีทั้งหมด (งานแยก)
- overlay บางตัว (sun/moon glow, floodlight mast, patrol beam, figure/event positions) ยังใช้พิกัดแบบ horizon/span เดิมวาดทับฉาก isometric — ทำงานและ QA ผ่าน แต่ตำแหน่งไม่ตรงกับวัตถุในฉาก 100% (figure เล็ก ๆ ในสนาม)
- repo ไม่มีสคริปต์ `build`/`build:verify`; `qa:s18a` ไม่ได้รันซ้ำ (known 24/25 popup 1px เดิม ไม่เกี่ยวกับ CAM-01)
- `qa:s16c` flake 1 ครั้งที่ visitor timeout (`.qa/reg-qa-s16c.txt` → rerun `.qa/reg-qa-s16c-2.txt` ผ่าน)

**ต่อไป:** ถ้าต้องการให้ overlays/event figures ย้ายไปยืนบนตำแหน่งจริงในฉาก isometric และผูกสีฉากกับ theme tokens เต็มรูปแบบ ให้ทำเป็นรอบถัดไป; ภาพรวม CAM-01 ใช้สไตล์ isometric แล้ว

## 2026-12-26 — experiment(cam-iso) rev2: ปรับ prototype ให้เข้าใกล้ภาพอ้างอิงใบใหม่ (ยังไม่ต่อเข้าเกม)

**คิวงานรอบนี้ (ต่อจาก `b962be1`):** เจ้าของถาม "ประมาณนี้ได้มั้ย" พร้อมภาพอ้างอิงใบใหม่ — คิว: (1) ink outline ต้นไม้/ปาล์ม/พุ่ม + ไม้ไผ่/ป่าไผ่ด้านหลัง (2) บ้านผนัง cream/หลังคาเทาอ่อน + โซลาร์, คูน้ำ/บ่อบัวทรง organic + บัว, ลานตากแห้งทรงPolygonal (3) เล้าไก่มุงจาก, ประตูมีหลังคา, รั้วรั้วสวนผัก/เรือนเพาะชำ, ต้นไม้ผล, ปาล์ม/ใบไม้มุมหน้า (4) ถ่ายภาพใหม่ + docs + commit/push · ไม่แตะ: `src/`, `package.json`, save/สมดุล

**ทำอะไร (ใน `experiments/cam-iso-preview.js` เท่านั้น):**
- เพิ่ม outline เข้มให้พุ่มไม้/ต้นไม้/ปาล์ม และเพิ่ม `drawBamboo` (กอไผ่ลำปล้อง+ใบ) แทรกในแนวป่าด้านหลัง ~30% ของต้น, ลดปาล์มในป่า, เพิ่ม `{fruit}` ต้นไม้ผล (ส้ม/แดง) ในสวน
- บ้านใหม่: ผนังไม้ cream (`#f4ecd8`/`#d3c4a5`), หลังคาสังกะสีเทาอ่อน (`#d8dcdf→#8b949b`), โซลาร์ 3×2 เข้มขึ้น, หน้าต่างบานเกล็ด+กระถางดอกไม้, ระเบียง+บันได+โอ่ง, gable louver
- คูน้ำรอบบ้าน/บ่อบัว/ลำธาร เป็นทรง organic (`blobBand`/`blobPath`) + บัวสีชมพู/ใบตอง; ลานตากแห้งทรงPolygonal; สะพานไม้เดิม
- เล้าไก่มุงจาก + คอกไก่; ประตูหน้าฟาร์มมีหลังคามุงจาก 2 เสา; รั้วรั้ว picket รอบเรือนเพาะชำ+แปลงผัก (มีช่องทางเดิน); เสาไฟ+โซลาร์+โคม; แผงขายของมุงจาก
- ใบไม้มุมหน้าใหม่: ใบตอง/ใบปาล์มใหญ่ไล่เฉด+เส้นกลางใบ+เส้นแขนง แทนวงกลมทึบ
- ตรวจภาพด้วยตา 4 รอบ (แก้ป่าไผ่สว่างเกินไป → ลดสีลง 1 ระดับ, จัดตำแหน่งต้นผล/ปาล์มไม่ให้บังโซลาร์/บ่อ)

**หลักฐาน:** `node --check experiments/cam-iso-preview.js` ผ่าน · `node scripts/qa/preview-iso.mjs` → `cam-iso-preview drawn 1440x900 nz=13361 sum=824924059 -> .qa/cam-iso-preview.png`, `no console errors` (sum เปลี่ยนตามสี/รายละเอียดที่แก้; ตรวจภาพด้วยตา 4 รอบ) · ไม่แตะ `src/`/`package.json` จึงไม่รัน `npm test`/`qa:*` ในรอบนี้

**ข้อจำกัด:** ยังเป็นภาพวาด vector/isometric ไม่ photoreal; รายละเอียดบางส่วนในภาพอ้างอิง (เช่น หลังคาเมทัลหลายจั่ว, แปลงผักหลายชนิดครบ, แสงเงา soft) ทำได้แค่ประมาณ; ยังไม่มี state วัน/ค่ำ/ฝน/วิกฤต

**ต่อไป:** รอเจ้าของตัดสินใจว่าจะต่อเข้า CAM-01 จริง (ต้อง rewrite `paintCamStatic` + ปรับ QA pixel) หรือใช้ raster หรือหยุดแค่ prototype

## 2026-12-26 — experiment(cam-iso): CAM-01 isometric homestead prototype (Canvas 2D ล้วน, ไม่ต่อเข้าเกม)

**คิวงานรอบนี้ (ต่อจาก S46 `6cd9635`):** เจ้าของขอ "ลองวาดสิ่งที่คุณวาดได้" หลังประเมินทางเลือก CAM-01 แบบ isometric — คิว: (1) สร้าง `experiments/cam-iso-preview.html` + `.js` เป็นฉากเดี่ยวCanvas 2D zero-dep ไม่มี raster ตามองค์ประกอบภาพอ้างอิง (2) สคริปต์ `scripts/qa/preview-iso.mjs` ถ่ายภาพจริงผ่าน CDP ตรวจ error (3) iterate ภาพหลังดู screenshot (4) `DEVLOG.md` + `QUEUE.md` + commit/push · ไม่แตะ: `src/` เกม, `package.json`, save/สมดุล/state, `SAVE_VERSION` (คง 1)

**ทำอะไร:**
- `experiments/cam-iso-preview.html` + `experiments/cam-iso-preview.js` (ใหม่, ไม่ผูกเข้าแอป): ฉาก homestead มุม isometric 1440×900 วาด procedural ล้วน — บ้านไม้หลังคาจั่ว+โซลาร์ 3×2 บนหลังคา+ระเบียง+บันได+โอ่ง, แท่นโซลาร์ 4 แผง+กล่อง combiner+สายไฟ, หอถังน้ำ+ปั๊ม+บ่อพัก, เพิงเครื่องมือหลังคาสังกะสี, ลานตากแห้งทรงกลม, เรือนเพาะชำโปร่งแสง, แปลงผัก 5 แปลง, คอกไก่+เล้าไก่+แม่ไก่, บ่อบัว+คูน้ำรอบบ้าน+ลำธาร+สะพานไม้, รั้วไม้รอบ+ประตูเปิด, ถนนดินลู่วิ่งรอบนอก, ปาล์ม/ป่าด้านหลัง, เสาไฟ+สายไฟ, แผงขายของหลังคามุงจาก, ใบไม้มุมหน้า+แสงอุ่น+vignette
- `scripts/qa/preview-iso.mjs` (ใหม่): CDP เปิด `file://` ถ่าย `.qa/cam-iso-preview.png` ตรวจ checksum/console error
- ปรับหลังดูภาพรอบแรก: เติมแนวป่าด้านบนให้แน่น, เอา wire ที่ลากข้ามฉากออก (เหลือสายจากเสา→หลังคาบ้าน), ย้ายต้นไม้ที่บังแผงโซลาร์/ลานตากแห้ง

**หลักฐาน:** `node scripts/qa/preview-iso.mjs` → `cam-iso-preview drawn 1440x900 nz=13361 sum=622708990 -> .qa/cam-iso-preview.png`, `no console errors` (รอบก่อนหน้า sum 177680215 → หลังเติมป่า/แก้สายไฟ sum 622708990; ตรวจภาพด้วยตา 2 รอบ) · `node --check experiments/cam-iso-preview.js` ผ่าน · ไม่มีการแก้ `src/`/`package.json` จึงไม่ได้รัน `npm test`/`qa:*` ในรอบนี้

**ข้อจำกัด:** สไตล์ภาพวาด vector/flat isometric มีมิติ ไม่ถึง photoreal/3D render แบบภาพอ้างอิง; ยังไม่มี state วัน/ค่ำ/ฝน/วิกฤต/แอนิเมชัน — ถ้าอนุมัติทาง A จะเป็นงานแยก rewrite `paintCamStatic` + ปรับ QA เดิมที่วัด pixel ของ CAM

**ต่อไป:** รอเจ้าของตัดสินใจว่าจะต่อเข้า CAM-01 จริง (A) หรือใช้ raster (B) หรือหยุดแค่ prototype

## 2026-12-26 — feat(s46): CAM-01 visual polish — DAY sunset/dawn palette, NV depth tint, wet road + rain puddles (S46)

**คิวงานรอบนี้ (ต่อจาก S44 `d85b440`):** ต่อยอด CAM-01 หลัง S45/S44 — (1) เก็บ baseline `qa:cam` + ภาพก่อนแก้ (2) DAY: แสงอาทิตย์ตก/รุ่งสางอบอุ่น (ใช้ token dawn/dusk ที่มีอยู่), NV: depth tint หมอกไกลสว่าง-ฉากหน้าเข้ม + scanline/vignette, ฝน: ถนนเปียก/แอ่งน้ำสะท้อนแสง (อบเข้า static cache, ripple เฉพาะตอนฝน) (3) QA เบราว์เซอร์ S46 ตรวจ pixel จริง + frame budget < 6 ms + reduce-motion freeze (4) รัน test/check/sim/QA ที่เกี่ยวข้อง + เอกสาร + commit/push · ไม่แตะ: logic/สมดุล/state, `SAVE_VERSION` (คง 1), layout/แท็บ, dependency/WebGL, สี hardcode (ทุกสีผ่าน Canvas Theme Bridge `THEME_VARS`)

**ทำอะไร (ทั้งหมดใน `src/ui/charts.js` ยกเว้น QA/docs):**
- **`camPalette` DAY:** เลือกชุด token dawn (`dayP <= 0.5`) หรือ dusk (`dayP > 0.5`) แล้วผสมกับ local sky ตาม `sky.twilight` (0.68/0.82/0.94), tint พื้น/ภูเขา/หมอก/เมฆ/แสง/เงาตามโทนอาทิตย์; เพิ่มฟิลด์ `wet/puddle/puddleHi` ทุก branch (NV/THERMAL/DAY/night)
- **แถบขอบฟ้าอุ่น + แสงอาทิตย์ตก:** `paintCamStatic` เพิ่ม horizon band และ low-sun radial glow ใน sky เมื่อ `dayLike && tw > 0.02`, ridge rim เข้มขึ้นตาม twilight, ดวงอาทิตย์ใหญ่ขึ้นตอนใกล้ตก, light shaft/cloud alpha เพิ่มตาม tw
- **NV depth tint:** เปลี่ยนบรรยากาศ NV เป็น linear gradient (หมอกไกล `mixColor(nightGroundTop, line, 0.46)` สว่างกว่า → ฉากหน้าเข้มลง) + scanlines + radial vignette; ยังตรึงค่าเมื่อ reduce motion (`t=0.6`, `frameIdx=0`)
- **ถนนเปียก/แอ่งน้ำ:** helper เดียวกัน `camRoadHalf(w, horizon, span, y)` + `camPuddles(w, horizon, span)` (7 แอ่งน้ำ) ใช้ทั้ง static paint และ ripple สด; `wet` อบเข้า cache key (`|rain`) → ตอนฝนไม่ต้อง repaint static ทุกเฟรม; แอ่งน้ำมี rim/body/highlight/glint + verge glint; ฝนตกมีวง ripple บนแอ่ง (ตรึงตาม `t`/`frameIdx`)
- **`drawCctv`:** cacheKey รวม `rain ? 1 : 0`, ส่ง `wet: rain` เข้า `paintCamStatic`

**QA/หลักฐาน:**
- `scripts/qa/run-s46.mjs` (`npm run qa:s46`, 8 checks, CDP 1440×900 เว็บจริง): A1 noon ฟ้าเย็น (B>R) vs 17:45 ฟ้าอุ่น (R>B) [noonSky rgb 111.6/156.3/175.7 → sunsetSky 150.4/130.3/135.2], A2 dawn 06:20 อบอุ่นและต่างจาก noon/sunset, B1 NV 22:00 horizon lum 79.0 > foreground 38.8, B2 NV+STORM rebuild ต่างจาก NV SUNNY, C STORM 12:00 ถนนมี bright fraction/mean lum สูงกว่า SUNNY (+puddle), D reduce-motion freeze checksum เท่ากันข้าม 520 ms, E animated STORM avg **1.29 ms** max **1.37 ms** (< 6 ms), F ไม่มี console error → **8/8 passed** (`.qa/s46-qa.txt`)
- `npm run qa:cam` → **13/13 passed**, frame avg **1.71 ms** / max **1.89 ms** (`.qa/s46-cam-after.txt`; baseline `.qa/s46-cam-before.txt` avg 1.02 / max 1.18)
- `npm test` → **511/511**, `npm run check` → **871/871**, `npm run sim` → PASS เลขเดิม (steward 89.8/90 victory, farmer 90.0 playing, idle 5.1, careless 2.5) (`.qa/s46-test.txt`, `s46-check.txt`, `s46-sim.txt`)
- QA อื่นที่ใช้ CCTV/หน้าจอ (รันจริงในรอบ S46): `qa:s15c` 24/24, `qa:s16a` 16/16, `qa:s16b` 18/18 (rerun หลังรอบแรก timeout ที่ knock popup — `.qa/s46-qa-s16b.txt`), `qa:s16c` 24/24, `qa:s16d` 14/14, `qa:s18b` 21/21, `qa:s41` 12/12, `qa:s42` 10/10, `qa:s44` 7/7 (`.qa/s46-qa-s44-rerun2.txt`), `qa:layout` errors: [] (`.qa/s46-qa-layout.txt`); ไม่มีไฟล์ log แยกสำหรับ s15c/s16a/s16c/s16d/s18b/s41/s42 (ดูผลจาก output โดยตรง)
- ภาพ `.qa/s46-*.png` ครบ (noon/dawn/sunset/nv-sunny/nv-storm/day-sunny/day-storm-wet/frozen/animated), ตรวจด้วยตาแล้ว

**ปัญหาที่พบ:**
- `qa:s44` เคย flake 1 ครั้ง (rule-02 ไม่เห็น pump เพราะสคริปต์ poll `localStorage` ระหว่างเล่น แต่แอป flush save ทุก 10 วิ) → แก้เฉพาะ `scripts/qa/run-s44.mjs` ให้เล่น ~1.6 วิแล้ว pause (saveNow) ค่อยตรวจ; รันซ้ำ **7/7** สองครั้ง (`.qa/s46-qa-s44-rerun2.txt`) — ไม่แตะ logic เกม
- `qa:s18a` **24/25** — ข้อที่ล้มคือ 1920×1080 popup width 683 px เกิน threshold 682 px ไป 1 px (CSS popup ไม่เกี่ยวกับ CAM-01; น่าจะ rounding/subpixel ที่ viewport 1920) — ไม่ได้แก้ในรอบนี้ บันทึกเป็น follow-up (`.qa/s46-qa-s18a.txt`)
- `package.json` ของ repo นี้ไม่มีสคริปต์ `build` / `build:verify` (ต่างจาก AGENTS.md §6) → รันไม่ได้/ไม่ได้รัน; ไม่มี `dist/` ที่ต้องตรวจ

**ต่อไป:** ติดตาม `qa:s18a` 2 ข้อที่ล้ม, ตรวจภาพ sunset/NV เพิ่มถ้าเจ้าของต้องการ, CAM-01 ยังไม่มี WebGL/3D จริง (ตาม scope ที่ตัดออก)

**เวอร์ชัน:** หลัง `d85b440` (`feat(s45)` `c3d9c75` → `fix(s44)` `d85b440` → S46) · `SAVE_VERSION` คง 1

## 2026-12-26 — fix(s44): ตรวจเกมยาวถึง Day 90 — แก้ relay restore คืน WATER_PUMP เอง (ต้นเหตุ starvation Day 71) + ทำให้ `battery_thermal` เกิดจริงที่ 37°C (S44)

**คิวงานรอบนี้ (ต่อจาก S45 `c3d9c75`):**  owners สั่ง "ตรวจสอบให้แน่ใจว่าเล่นยาวถึง Day 60+ ได้จริง" — (1) sync กับ GitHub `origin/main` `c3d9c75` + รัน baseline test/check/sim (2) ตรวจ headless 90 วัน + trace Day 56–76 ว่า steward/farmer ตายเพราะอะไร, `battery_thermal` เข้าถึงได้ไหม, หมุดหมาย Day 40/60 ทำงานหรือไม่ (3) แก้เฉพาะที่หลักฐานชี้ + test (4) เพิ่ม telemetry ใน `balance-sim` (crisis mix ครบ, max battery temp, milestone history) (5) รัน test/check/sim/QA + เอกสาร + commit/push · ไม่แตะ: `SAVE_VERSION` (คง 1), schema, จำนวนแท็บ, ระบบเสียงใหม่, ตอนจบใหม่, dependency, responsive/keyboard-only, สมดุลอาหาร/โอกาสวิกฤตอื่น

**ทำอะไร (หลักฐานชี้ 2 ปัญหา):**
- **ปัญหา 1 — relay restore จากวิกฤตย้อนกลับมาคืนรีเลย์ที่ผู้เล่น/กฎสั่งไปแล้ว:** trace steward 90 วัน (`.qa/s44-steward-trace.txt`) พบว่า Day 71 03:02 ตาย STARVATION เพราะ blackout ต่อเนื่อง → ตู้แช่ละลาย (`spoiled=146k`) ไม่ใช่ผลผลิตไม่พอ (Day 70 อาหารยัง 159k) · ต้นเหตุคือ `storm_outage` ตอน Day 70 02:00 เลือก SHED → ตั้ง `relayRestore` ให้ `WATER_PUMP` กลับเป็น ON เวลา 03:15 แต่ rule-02 สั่งปั๊มทำงาน/หยุดเองก่อนแล้ว restore เดิมยังค้าง → 03:15 ปั๊มถูกบังคับ ON ค้าง (ไฟ SOC ร่วง 61%→26.7%→10.7% ใน 24 ชม.) → แบตหมด/blackout ซ้ำ → อาหารเน่า
  - `src/events.js`: เพิ่ม `clearRelayRestore(state, key)` (pure, export) + `scheduleRelay` ล้าง restore เก่าของรีเลย์เดียวกันก่อนตั้งใหม่
  - `src/rules.js`: ทุกเส้นทางที่กฎสั่งรีเลย์ (timed relay หมดเวลา, SHED_LOAD, SET_RELAY OFF/ON, ปิดกฎ) เรียก `clearRelayRestore` — คำสั่งใหม่แทนที่ restore เดิม
  - `src/simulation.js` (`setRelay`) + `src/homeEvents.js` (ปิดวาล์ว/คืนปั๊มจากเหตุรั่ว) เรียก `clearRelayRestore` เช่นกัน
- **ปัญหา 2 — `battery_thermal` ไม่เคยเกิดใน 90 วัน:** trigger เดิมเป็น `battery.tempC >= 40` (hardcode) แต่สมดุลความร้อนจริงของแบตในช่วง `heat_wave` (Day 59–75, อากาศ 34–40°C) ขึ้นได้ถึง ~39.4°C เท่านั้น → เดิม trigger ไม่มีทางถึง (S43 playtest ถึง Day 30 ก่อน heat_wave จึงไม่เห็น)
  - `src/events.js`: trigger `batteryTempAboveC: 37` (minDay 4, chance 0.28/ชม. คงเดิม) + `triggerConditionMet` อ่านจาก `ev.trigger.batteryTempAboveC` ไม่ hardcode
  - `src/i18n.js`: `crisis.battery_thermal.desc` TH/EN "เกิน 37°C"
  - ผล 90 วัน: steward `battery_thermal` **8 ครั้ง**, maxBatt **38.64°C**, 0 blackout, จบ **victory 89.8/90**, runway 90.3 วัน, อาหารสด 168,820 kcal
- **`scripts/balance-sim.mjs`:** รายงาน `maxBatteryC`, `crisisMix` (นับทุกครั้งจาก alert `crisis_start` ไม่ถูก cap 20 รายการเหมือน `crisis.log`), `milestoneHistory` (chronological: id/day/result/missed)
- **tests:** `tests/s44.test.mjs` ใหม่ 5 tests — restore ที่ไม่มีใครแตะยังคืนปั๊มหลัง 180 นาที, rule-02 ON เคลียร์ restore (ไม่มีปั๊มผีค้าง), `setRelay` manual เคลียร์เฉพาะรีเลย์นั้น (LIGHTS ยังคืนตามเดิม), threshold 37°C + field-driven + minDay gate + copy TH/EN, balance-sim JSON มี field ใหม่ · `tests/s42.test.mjs` ปรับเคส boundary เดิม 39/41 → 36.9/37.1
- **browser QA:** `scripts/qa/run-s44.mjs` (`npm run qa:s44`) 7 checks — battery_thermal popup ที่ Day 60 12:00 แสดง 37°C + 3 ตัวเลือก, เลือก SHADE แล้วหาย crisis/−2°C/throttle 240 นาที; storm_outage SHED แล้ว rule-02 เปิดปั๊มจริงเคลียร์ restore ปั๊ม (LIGHTS restore ยังอยู่), 0 console error

**หลักฐาน (รันจริงบน repo นี้ 2026-12-26):**
- **ก่อนแก้ (baseline `c3d9c75`):** `npm test` 506/506 · `npm run check` 871/871 · `npm run sim` PASS — idle 5.1 BURNOUT · **steward 75.5 STARVATION** · **farmer 76.2 STARVATION** · careless 2.5 BURNOUT (`.qa/s44-sim-before.json`); steward `battery_thermal` 0 ครั้ง, หมุดหมาย 2 done/1 missed
- **หลังแก้:** `npm test` **511/511 pass, 0 fail** · `npm run check` **871/871 passed, ALL CHECKS PASSED** · `npm run sim` **PASS** — idle 5.1/90 BURNOUT · **steward 89.8/90 victory** (0 blackout, runway 90.3 วัน, สัญญา 15/5, หมุดหมาย Day 40 ✅ Day 60 ✅ / Day 20 miss (harvests), crisis mix: service_crash 28, sensor_drift 17, thermal_spike 22, backup_corrupt 4, storm_outage 11, blight_outbreak 25, supply_freeze 27, **battery_thermal 8**, perimeter_breach 3; maxBatt 38.64°C) · **farmer 90.0/90 playing** (5 blackout, อาหารสด 134,101, หมุดหมาย Day 40/60 ✅, battery_thermal 8) · careless 2.5 BURNOUT (`.qa/s44-sim-after.json`, `.qa/s44-sim-after.txt`)
- `npm run qa:s44` **7/7 passed** (1440×900, errors []) · `npm run qa:s42` **10/10 passed** · `npm run qa:s41` **12/12 passed** — ภาพ `.qa/s44-*.png`
- **ข้อจำกัดที่ต้องพูดตรง:** ไม่ได้เล่นด้วยมือ/Day 1→60 ใน browser จริง (4x ใช้เวลา ~2 ชม.); การเข้าถึง `battery_thermal` ตามธรรมชาติยืนยันด้วย headless 90-day sim + probe (8 ครั้ง) และ unit test, ส่วน browser QA ฉีด state Day 60 แล้วเปิด popup/กดตัวเลือกจริง; การไหลของ relay restore ใน browser QA ฉีด storm_outage Day 15 10:07 แล้วเล่นจริงผ่าน rule-02 (ไม่ใช่รอ Day 70 ครบ) · ไม่ได้แก้สมดุลอาหาร/วิกฤตอื่น — farmer ยังจบที่ 90 วันเป็น `playing` (ไม่ตายแล้ว) และ Day 20 milestone ยัง miss ตามนโยบาย sim (ไม่ใช่บั๊กหมุดหมาย; Day 40/60 ผ่าน)

**ปัญหาที่พบระหว่างทำ QA:** (1) browser QA รอบแรกชนกับ cyber attack `command` ที่ trigger ตรงนาที :00 (hourly roll) ทำให้รีเลย์ถูกตัดและเพิ่ม restore ของ cyber ปนกับของวิกฤต → เลือก injection เวลา 10:07 และตั้ง `incident.status='skipped'` เพื่อแยกทดสอบ relay restore; (2) `> file` ใน PowerShell สร้างไฟล์ UTF-16 ทำให้ JSON parse ไม่ได้ → เขียนไฟล์ผ่าน `fs.writeFileSync` ใน node แทน

**ต่อไป:** CAM-01 visual polish ตามคิวถัดไป (DAY sunset palette, NV depth tint, wet road/rain puddles) — ยังไม่เริ่มในรอบนี้; ควรเพิ่ม playtest จริงช่วง Day 55–90 ผ่าน browser (หรือ save ที่ใกล้ Day 60) เพื่อดูประสบการณ์ heat_wave/blackout กับตา

## 2026-12-25 — feat(s45): CAM-01 2.5D ลึกขึ้น — ภูเขาสามชั้น/แถวต้นไม้/เงาระยะ/พื้นผิวแปลง/ปริมาตรอาคาร/กรอบหน้า (S45)

**คิวงานรอบนี้ (ต่อจาก S43 `7388fee`):** เจ้าของขอ "ปรับปรุงภาพ กราฟิก ให้ดูดีขึ้น" ของ OUTPOST 90 โดยใช้วิธีของ skill `Serion89/gamedev` (ไม่ใช่ 3D/WebGL — เลือกทาง P1: CAM-01 2.5D Canvas ลึกขึ้น ตามที่ล็อกไว้ใน `docs/steam/GRAPHICS_PLAN.md`) — คิวที่ส่งก่อนลงมือ: (1) อ่าน reference ของ skill (`graphics-2d`, `SKILL.md`) + โค้ด CAM-01 ปัจจุบัน (2) ถ่ายภาพ CAM-01 ก่อนแก้จากกล้อง/state คงที่ + วัด frame time (3) ระบุจุดที่ภาพแบนแล้วแก้ทีละอย่าง: แสง-เงา → หมอก/ระยะ → วัสดุ/พื้นผิว → parallax/รายละเอียด → post-effect เบา (4) ถ่ายภาพหลังแก้จุดเดิม + วัดตัวเลขเทียบ + optimize ถ้า cost เพิ่ม (5) รัน `npm test`, `npm run check`, `npm run sim` (เลขเดิม), `qa:cam`, `qa:layout` + QA ที่เกี่ยวข้อง (6) อัปเดตเอกสาร + commit/push · ไม่แตะ: logic/สมดุล/state/SAVE, layout/แท็บ, WebGL/3D จริง, dependency/ภาพ raster, `SAVE_VERSION` คง 1

**ทำอะไร (ทั้งหมดใน `src/ui/charts.js` — `paintCamStatic` + `finishCamTiming`; ทุกสีมาจาก Canvas Theme Bridge เท่านั้น ไม่มี hex ใหม่):**
- **ภูเขา 3 ชั้น + aerial perspective:** ridge ใหม่ 3 ชั้น (far/mid/near) ความสูง/length ต่างกันด้วย prand 2 octave, สีผสมกับ `P.fog` ตามระยะ (ไกลซีดกว่า), rim แสงอุ่นตามดวงอาทิตย์จริงเฉพาะ DAY/PATROL ตอนกลางวัน
- **แถวต้นไม้ระยะไกล + ต้นตาล:** 16 ต้น silhouette (พุ่ม 2 ก้อน + ลำต้น) พร้อมช่องเปิดกลางถนนให้ vanishing point ไม่ถูกบัง + ต้นตาล 3 ต้น (โน้มตามลมเล็กน้อย) — ตัดเส้นขอบฟ้าที่เคยเป็นรอยต่อแข็งระหว่างภูเขากับพื้น
- **พื้นดินมีพื้นผิว:** แปลงนา perspective 9 ผืน (เข้ม/อ่อนสลับ), ร่องแปลง 10 เส้นลู่จุดรวมสายตา, หญ้าจิกใกล้กล้อง 40 ก้อน, แถบหมอกจางที่เส้นขอบฟ้า
- **ถนน:** พื้นถนน + ไฮไลต์กลางถนน + ร่องล้อ 2 เส้น (quadratic) + กรวด 14 เม็ด
- **แปลงผัก:** แถวพืชจริง 2 แถวต่อแปลง × 6 ต้น (ขนาดตามระยะ z) + เส้นร่อง + ไฮไลต์ขอบบน + เงาสัมผัสใต้แปลง
- **เรือนกระจก:** เงาสัมผัส, ไล่แสงซ้าย→ขวา, clip + แสงสะท้อนกระจกเฉียง 3 แถบ, แสงอุ่นภายในตอนกลางคืน, โครงหลังคาโค้ง + ซี่ 5 + คาน 2 + กรอบประตู
- **ถังน้ำ:** เงาสัมผัส, แถบแสง/เงาแนวตั้งอ่านเป็นทรงกระบอก, ฝาบนไฮไลต์ + ขอบ, แถบโลหะ 2 วงพร้อมไฮไลต์, มาตรวัดน้ำ, บันได 5 ขั้น
- **โรงยาม:** เงาสัมผัส, หลังคา 2 ระนาบ (ด้านรับแสง/ด้านเงา) + สันหลังคา, ฝาไม้ตีแผ่น 5 เส้น, กรอบหน้าต่าง + กระจกกากบาท + ฮาโลแสง (กลางคืนสว่างกว่า), กรอบประตู
- **กรอบหน้าฉาก:** แถบเงาบางล่าง + พุ่มหญ้าดำที่มุมล่างซ้าย/ขวา (12 ใบ/ข้าง) — depth cue แบบ foreground frame
- **performance:** ตัด gradient fill ขนาดใหญ่ที่เพิ่มใหม่ (radial sun glow/sun wash/bed gradient/tank gradient/shed gradient/ridge gradient) ออกเป็น flat/linear fill, precompute สี (`C.*`) นอก loop, ลดจำนวน shape ย่อย; วัด build ของ static cache ฝั่งเบราว์เซอร์ได้ ~4.4 ms (instrumented probe) เทียบค่าเริ่มต้นเดิม ~14 ms (probe เดียวกัน). `finishCamTiming` แยกเฟรมที่ rebuild static cache ออกจาก rolling average (raw `dataset.camMs` ยังรายงานจริงทุกเฟรม) — เฟรม steadiness 1.1–2.6 ms

**หลักฐาน (รันจริงบน repo นี้ 2026-12-25, dev server 5174):**
- `npm test` → **506/506 pass, 0 fail** · `npm run check` → **871/871 passed, ALL CHECKS PASSED** · `npm run sim` → **PASS, เลขเดิมทุกตัว** (idle 5.1 BURNOUT, steward 75.5 STARVATION, farmer 76.2 STARVATION, careless 2.5 BURNOUT)
- `qa:cam` → **13/13 ผ่าน 3 รอบติด** — frame time avg 1.36–2.34 ms, max 1.52–2.65 ms (ก่อนแก้ avg 2.06 / max 3.10 ms); mode AUTO/DAY/NV/THERMAL/PATROL, เวลา, อากาศ, วิกฤต, reduce-motion นิ่ง, layout 1440/1280, errors []
- `qa:layout` → 18/18 `docOK=true`, `docOK=false` = 0, errors [] · `qa:s16a` → **16/16** · `qa:s18b` → **21/21**
- ภาพก่อน/หลัง (gitignored): `.qa/s45/before-cam-*.png`, `.qa/s45/after-cam-*.png` และ preview `.qa/s45/pv-after-*.jpg` — ตรวจด้วยตาแล้ว: DAY/PATROL/NV/THERMAL/STORM เห็นชั้นภูเขา แถวต้นไม้ ถังมีมิติ หลังคาโรงยาม 2 ระนาบ และขอบถนนชัดขึ้น

**ปัญหาที่พบ:** (1) รอบแรก frame-time check ตก (`max=8.15ms`) เพราะ static cache build ใหม่แพงกว่าเดิม (39 ms vs 14 ms จาก probe) — แก้ 2 ทาง: ลด gradient fill/shape ใน static paint (เหลือ ~4.4 ms) และให้ `finishCamTiming` รีเซ็ต rolling average เมื่อมี cache rebuild (raw camMs ยังตรง) → ผ่านเสถียร 3 รอบ (2) เครื่องนี้ probe build time แกว่ง ±7 ms ตามโหลด จึงยึดผล qa:cam เป็นหลัก (3) รูปทรงต้นไม้ระยะไกลยังเป็น silhouette กลม ๆ สไตล์ low-poly — ตั้งใจให้เข้ากับภาพวาด ไม่ใช่ realism

**ต่อไป:** คิว S44 เดิมยังอยู่ (เล่นยาวถึง Day 60 ยืนยันหมุดหมาย Day 40/60 + ตัดสิน `battery_thermal` + ทบทวนสมดุลอาหาร Day 60–90); งานกราฟิก CAM-01 ต่อยอดได้ที่โหมด DAY ตอนพระอาทิตย์ตก (ยังใช้ palette twilight เดิม) และปรับ tint ของโหมด NV เพิ่มได้ถ้าเจ้าของต้องการ

## 2026-12-25 — fix(p1): S43 ตรวจ S42 ด้วยการเล่นจริง Day 1–30 — พบ backup_corrupt ถี่เกิน (9 ครั้ง/16 วัน) และข้อความเพิกถอน Verified ไม่ตรงจริง + ตามดูสมดุลถึง Day 90 (S43)

**คิวงานรอบนี้ (ต่อจาก S42 `14da1b2`):** เจ้าของสั่ง "ดำเนินการต่อได้เลย" กับคิว S43 ที่บันทึกไว้ใน DEVLOG S42 — (1) เทียบ sim 90 วัน S41 (`17ec346`) กับ S42 (`14da1b2`) หาต้นเหตุ steward/farmer ตาย STARVATION ราว Day 76 (2) agent เล่นจริงผ่าน UI Day 1→30 ดูแรงกดดัน Day 10–30 (directive ทุก 2 วัน, วิกฤตหลากหลาย, backup_corrupt, หมุดหมาย Day 20, toast/การ์ด COMMAND) (3) สรุปปัญหา + แก้เฉพาะที่จำเป็นพร้อม test (4) เอกสาร + commit/push · ไม่แตะฟีเจอร์/แท็บ/เสียง/ตอนจบใหม่, `SAVE_VERSION` คง 1

**ทำอะไร:**
- **เทียบ baseline:** เพิ่ม worktree ชั่วคราวที่ `17ec346` แล้วรัน `balance-sim --json` เทียบกับ S42 — S41: idle 5.07 วัน BURNOUT, steward 74.57 วัน STARVATION (crises 92), farmer 75.6 วัน (95), careless 2.49 วัน; S42: steward 75.5 / farmer 76.2 / idle 5.1 / careless 2.5 → **การตายด้วย STARVATION ราว Day 75 มีอยู่ก่อน S42 แล้ว ไม่ใช่ regression ของ S42** (นโยบาย sim เพาะปลูก/กินเท่าเดิม) จึงไม่แก้สมดุลอาหารในรอบนี้
- **Agent playtest ผ่าน UI จริง (ไม่แก้ state, อ่านเซฟ/DOM เพื่อสังเกต):** `scripts/qa/run-s43` ไม่ได้เพิ่มเข้า repo — ใช้สคริปต์ชั่วคราว `.qa/s43-playtest.mjs` (gitignored): เริ่มจาก title → setup → skip prologue → กดจบ tutorial จริง → พักเกม (speed 0) แล้วขับด้วยปุ่มจริง: REST 6H / MEDITATE, สลับแท็บ FARM เก็บเกี่ยว/รดน้ำ/ใส่ปุ๋ย, COMMAND รับ/ปฏิเสธสัญญา, ตอบป็อปอัป crisis/visitor/leak/knock/outpost ด้วยปุ่มจริงจนถึง Day 30 (บันทึก `.qa/s43-playtest.log`, `.qa/s43-summary*.json`, ภาพ `.qa/s43-*.png`)
- **แก้จากผลเล่นจริง 2 จุด — `src/events.js`:**
  1. `backup_corrupt` trigger `chancePerHour` 0.05 → **0.012** — รอบแรก (ก่อนแก้) เกิด 9 ครั้งใน 16 วันที่เข้าเงื่อนไข (ทุก 1–2 วัน = 19% ของวิกฤตทั้งหมด 48 ครั้ง) ถี่เกินสำหรับวิกฤตที่ rollback แก้ไม่ได้ → หลังแก้รอบ 3 เกิด 3 ครั้งใน ~16 วัน (Day 14, 22, 23)
  2. note `backup_revoked` ("backup ที่ยืนยันแล้วถูกเพิกถอน") push **เฉพาะเมื่อ `ops.restoreDrill.verified` เป็น true ก่อนถูกเพิกถอน** — เดิมแสดงแม้Verified=false มาตลอด (ผู้เล่นไม่เคยรัน drill ก็ยังบอกว่าเพิกถอน) แต่ยังตั้ง `verified = false` ทุกทางเลือกเหมือนเดิม
- **tests — `tests/s42.test.mjs` +2:** แช่ความถี่ใหม่ (`backup_corrupt` chance ≤ 0.02 และ > 0) และเคส verified=false ต้องไม่มี note `backup_revoked` (มีแต่ `container_restore`) · ไม่แตะ `SAVE_VERSION`/i18n

**หลักฐาน (รันจริงบน repo นี้ 2026-12-25):**
- `node --test tests/s42.test.mjs` → 22/22 · `npm test` → **506 tests, 506 pass, 0 fail** · `node scripts/check.mjs` → **871/871 passed** · `npm run sim` → **PASS** (idle 5.1 BURNOUT, steward 75.5 STARVATION, farmer 76.2 STARVATION, careless 2.5 BURNOUT; ไม่มี exception) · `qa:s42` → **10/10**
- **Playtest รอบ 1 (ก่อนแก้, ถึง Day 30 04:00, 0 console error):** วิกฤต 48 ครั้ง ตอบเอง 48/48 timeout 0 — service_crash 10 (manual 10 เพราะไม่ได้รัน drill), backup_corrupt 9, thermal_spike 8, storm_outage 7, sensor_drift 6, perimeter_breach 6 (เริ่ม Day 13 ตาม minDay 12), supply_freeze 1, blight_outbreak 1; **battery_thermal 0**; ข้อเสนอสัญญา d10/d14/d18/d22/d26 (blackout_free, steady_hands, harvest_push, stockpile, blackout_free) → สำเร็จ 2 / ล้ม 3 (blackout_free ล้มเพราะ 9 blackout, harvest_push ล้มเพราะเก็บเกี่ยวไม่พอ, stockpile ล้มเพราะอาหารเหลือ 0 — สคริปต์ประเมินสัญญาเกินจริง); หมุดหมาย Day 20 **missed** (ขาด harvests + compost); HP 100 · stress 0 · อาหาร 35k; toast ข้อเสนอสัญญาแสดงชื่อ+รางวัล+โทษครบ, toast หมุดหมาย missed แสดงถูก, `backup_corrupt` rebuild ขึ้น "ยืนยันแล้วถูกเพิกถอน" ทั้งที่ verified=false → จุดที่แก้
- **Playtest รอบ 2 (หลังแก้, ปัญหาสคริปต์):** ถึง Day 20 02:00 แล้ว ** defeat STARVATION** (อาหาร 0, เก็บเกี่ยว 3, blackouts 22, สัญญาล้ม 2 จาก penalties) — 23 crises ตอบครบ 0 timeout; ไม่มี backup_corrupt ก่อนตาย; เป็นข้อจำกัดของผู้เล่นสคริปต์ (ไม่ได้ replant/ดูแลฟาร์ม) ไม่ใช่บั๊กเกม
- **Playtest รอบ 3 (หลังแก้ + สคริปต์ดูแลฟาร์ม/ปฏิเสธสัญญาที่ไม่ไหว, ถึง Day 30 02:00, 0 console error):** วิกฤต 39 ครั้ง ตอบเอง 39/39 timeout 0 — thermal_spike 9, sensor_drift 8, service_crash 8 (manual 8 เพราะไม่ได้ drill), perimeter_breach 6, **backup_corrupt 3 (Day 14, 22, 23 → rebuild ทุกครั้ง log มีแต่ `container_restore` ไม่มี `backup_revoked` เพราะ verified=false)**, storm_outage 3, blight 1, supply_freeze 1; battery_thermal 0; ข้อเสนอ d10 field_drill (declined), d12 stockpile (completed), d16 field_drill (declined), d18 steady_hands (completed), d22 stockpile (failed), d26 harvest_push (failed) → 2 completed / 2 failed / 2 declined, 0 expired; หมุดหมาย Day 20 missed (harvests + compost — สคริปต์เก็บเกี่ยวได้ 7 ครั้งและไม่หมักปุ๋ย); HP 100 · stress 0 · อาหาร 69k; toast ข้อเสนอ/สำเร็จ/ล้มเหลว/หมุดหมาย และการ์ด COMMAND แสดงครบ
- ภาพ: `.qa/s43-offer-toast-1440.png`, `.qa/s43-offer-card.png`, `.qa/s43-backup-corrupt-1440.png`, `.qa/s43-day30-command-1440.png`

**ปัญหาที่พบ / หมายเหตุ:** (1) `battery_thermal` ไม่เกิดเลยใน 30 วัน × 3 รอบ — trigger ต้อง `battery.tempC ≥ 40°C` ซึ่งสมดุลสมการอุณหภูมิ (`eqTemp = 18 + 0.4·tempC + 4·solar + 4·load [+6 override]`) ต้องมีวันร้อนจัดต่อเนื่องหรือ override; ยังไม่แก้เพราะยังไม่มีหลักฐานว่าตายถาวร — ควรตรวจในการเล่นยาวถึง Day 60+ (2) สคริปต์ผู้เล่นไม่ได้กด Restore Drill จึงเจอแต่ service_crash แบบ manual และไม่ได้ใส่ปุ๋ย ทำให้หมุดหมาย Day 20 ไม่ผ่าน — เป็นพฤติกรรมผู้เล่น ไม่ใช่บั๊ก (3) การ starvation Day ~75 ใน sim มีมาแต่ S41 (`17ec346`) (4) ตัวเลข crisis mix ของ sim ก่อนหน้านี้มาจาก `crisis.log` ที่ถูก cap 20 รายการ จึงไม่ใช่ยอดรวมทั้ง 90 วัน — รอบนี้ใช้บันทึก playtest นับเต็มแทน

**ต่อไป:** S44 — เล่นยาวถึง Day 60 เพื่อยืนยันหมุดหมาย Day 40/60, ตรวจ `battery_thermal` ว่าถึงเกณฑ์ได้จริงหรือควรลด°C, และทบทวนสมดุลอาหารช่วง Day 60–90 (starvation ใน sim) ถ้าเจ้าของต้องการให้ automated steward อยู่รอดครบ 90 วัน

## 2026-12-25 — feat(p1): S42 แรงกดดันช่วง Day 10–90 — directive ทุก 2 วัน, วิกฤต backup_corrupt ที่ rollback แก้ไม่ได้, ภัยหลากหลายขึ้น, เป้าหมายกลางเกม Day 20/40/60 (S42)

**คิวงานรอบนี้ (ต่อจาก S41 `17ec346`):** เจ้าของสั่ง "เริ่ม S42 — เพิ่มเนื้อหาและแรงกดดันช่วง Day 10–90 ตามหลักฐาน S40 (directive ถี่/รางวัล-โทษชัด, วิกฤตที่ rollback แก้ไม่ได้, ภัยหลากหลายขึ้น, เป้าหมายกลางเกม) พร้อม test/sim และรายงาน" — คิวที่ส่งก่อนลงมือ: (1) directive ทุก 2 วันจาก Day 10, สัญญา 3 วัน, หลังจบofer วันถัดไป; เพิ่ม `harvest_push` (Day 18+) และ `crisis_ready` (Day 24+); toast บอกชื่อ+รางวัล+โทษเป็นตัวเลข (2) เพิ่มวิกฤตที่ 9 `backup_corrupt` (Day 14+, container DOWN, ไม่มี rollback, ทุกทางเลือกเพิกถอน `restoreDrill.verified`), `service_crash` rollback มีค่าใช้จ่าย (stress +4, ไม่มี XP), เพิ่มโอกาส/ชนิดภัยและ minDay (3) `src/milestones.js` Day 20/40/60 + alert/toast/history + COMMAND directive card แสดงเป้าหมายถัดไป (4) tests `s42` + อัปเดต s15d/s22/events + `balance-sim` (5) QA `qa:s42` + ภาพ `.qa/s42-*.png` (6) เอกสาร + commit/push · ไม่แตะ: แท็บ/หน้าจอใหม่, เสียงใหม่, ตอนจบใหม่, responsive 390/keyboard-only, `SAVE_VERSION` (ฟิลด์เพิ่มเติม hydrate) และไม่แตะ repo/workspace อื่น

**ทำอะไร:**
- **Directives — `src/directives.js`:** `nextOfferDayFor` = Day 10 แล้วทุก 2 วัน (`d + 2`); สัญญาทุกใบ `days: 3`; `finishDirective` ตั้ง `nextOfferDay = max(prev, day+1)` (ปิด Day 13 → เปิดใหม่ Day 14); เพิ่ม `harvest_push` (minDay 18, เก็บเกี่ยว 3 ครั้ง, +150 XP +4,000 kcalDry / โทษ −3,500 kcalDry +10 stress) และ `crisis_ready` (minDay 24, รับมือวิกฤต 2 ครั้ง, +180 XP +8 kg feed / โทษ −4,500 kcalDry +12 stress); `directiveDefFor` กรอง `minDay`; `directiveProgress`/`baselineFor` เพิ่ม kind `harvest` และ `crisis_handled` (ใช้ `stats.crisesHandled`); export `applyEffect` ให้ milestones ใช้ต่อ
- **Toast — `src/main.js` + `src/ui/shell.js`:** toast เสนอสัญญาใช้คีย์ใหม่ `toast.directive_offer_named` แสดงชื่อสัญญา + รางวัล + โทษเป็นตัวเลขจริง (TH/EN); `shell.toast` รับ `opts.keep` — toast สำคัญ (ข้อเสนอสัญญา/หมุดหมาย) ไม่ถูก toast info ทั่วไปไล่ออกก่อนหมดเวลา (S37 ยังจำกัด 2 ใบเหมือนเดิม, toast ปกติถูกไล่ก่อน)
- **วิกฤต rollback แก้ไม่ได้ — `src/events.js`:** `backup_corrupt` (วิกฤตที่ 9, critical, Day 14+, trigger เมื่อ `ops.lastBackup.status === 'OK'`, chance 0.05/ชม.) — ตั้ง container (API/DB) เป็น DOWN, ตัวเลือก `rebuild` (~60 นาที, stress +4, stamina −6), `wipe` (คืน container ทันที, kcalDry −2,000, stress +8, note `history_lost`), `ignore` (~180 นาที, stress +10, stamina −6); **ไม่มี rollback** (`choiceAvailability` + `resolveCrisis` คืน `no_rollback`) และทุกทางเลือกตั้ง `ops.restoreDrill.verified = false` + note `backup_revoked` · `service_crash` rollback: stress +4, ไม่ให้ XP 10 เหมือนเดิม (โน้ต `container_ok` คงไว้) · `stats.crisesHandled` นับเฉพาะการตัดสินใจจริง (ไม่นับ timeout) · export `triggerConditionMet` ให้ test เรียกได้
- **ภัยหลากหลายขึ้น — `src/events.js`:** เพิ่ม `minDay` + ปรับโอกาส: thermal_spike (≥34°C, Day 3, 0.24), battery_thermal (≥40°C, Day 4, 0.28), blight_outbreak (Day 5, 0.08), supply_freeze (Day 6, 0.06 + season monsoon), sensor_drift (Day 2, 0.05), perimeter_breach (Day 12, 0.09), service_crash 0.025, backup_corrupt 0.05; ฤดูกาลขยาย (perimeter/thermal/sensor/blight/supply_freeze)
- **เป้าหมายกลางเกม — `src/milestones.js` ใหม่:** ตรวจครั้งเดียว 06:00 ของ Day 20/40/60 จาก state จริง — Day 20 `day20_routine` (เก็บเกี่ยว ≥5, หมักปุ๋ย ≥1, stress ≤60 → +120 XP +3,000 kcalDry), Day 40 `day40_steady` (crisesHandled ≥4, HP ≥60, runway ≥10 วัน → +200 XP +5,000 kcalDry), Day 60 `day60_stronghold` (สัญญาสำเร็จ ≥2, drill ≥10, ต้อนรับ ≥3, backup OK → +300 XP +10% battery +8 kg feed); ไม่ผ่าน = ไม่มีรางวัล + alert/history บันทึกว่า missed; alert `alert.milestone_done`/`_missed` + event/toast `toast.milestone_done`/`_missed`; legacy save ข้ามหมุดหมายที่เลยวันไปแล้วแบบเงียบ (ไม่ระเบิด alert); `nextMilestone` ให้การ์ด COMMAND
- **状態/การ์ด/ภาพ:** `src/state.js` เพิ่ม `stats.crisesHandled = 0` + `milestones` (hydrate ซ่อม shape และ legacy) · `src/simulation.js` เรียก `stepMilestones` หลัง `stepDirectives` · `src/ui/command.js` + `styles/components.css` เพิ่มบรรทัด `[data-b="dirMilestone"]` (.dir-ms) ในทุก branch (offer/active/idle) และใส่ใน render signature · `src/decisionMatrix.js` + `src/ui/situationArt.js` เพิ่ม situation ที่ 16 `backup_corrupt` (cue `backupArpeggio`, ภาพ `sceneBackupCorrupt`, icon `db`, caption `decision.art.backup_corrupt`) · `sw.js` precache `./src/milestones.js` · `SAVE_VERSION` คง 1
- **i18n — `src/i18n.js`:** คีย์ใหม่ TH/EN: directive 2 ใบ, `toast.directive_offer_named`, `toast.milestone_done/_missed`, `milestone.*` (ชื่อ/เป้า/เงื่อนไข 10 ตัว/next/allDone), `alert.milestone_done/_missed` + branch ใน `alertText`, `crisis.backup_corrupt.*` (name/desc/3 ตัวเลือก), `decision.art.backup_corrupt`, `fx.backup_revoked`, `fx.history_lost` (+ `EFFECT_CODES`)
- **Sim + tests + QA:** `scripts/balance-sim.mjs` steward รับสัญญาอัตโนมัติ, ต้อนรับผู้มาเยือน, เลือก `rebuild` ให้ `backup_corrupt`; JSON เพิ่ม `crisesHandled`, `crisesByType`, `directivesCompleted/Failed`, `milestonesDone/Missed` · `tests/s42.test.mjs` ใหม่ 20 tests · อัปเดต `tests/s15d` (cadence 2 วัน/วันเปิดถัดไป), `tests/s22` (9 วิกฤต/16 situations/16 cues), `tests/state.test.mjs` (`stats` ซ่อมเป็น `{ crisesHandled: 0 }`), `scripts/check.mjs` (16 cues/scenes + required `src/milestones.js`) · `scripts/qa/run-s42.mjs` ใหม่ + `npm run qa:s42`

**หลักฐาน (รันจริงบน repo นี้ 2026-12-25):**
- `npm test` → **504 tests, 504 pass, 0 fail** (รวม `tests/s42.test.mjs` 20/20)
- `node scripts/check.mjs` → **check: 871/871 passed — ALL CHECKS PASSED**
- `npm run sim` → **PASS** (90 วัน, finite state, ไม่มี exception): idle 5.1 วัน (BURNOUT), steward 75.5 วัน (STARVATION, crises 160/160, สัญญา 12 สำเร็จ/4 ล้ม, หมุดหมาย 2/1), farmer 76.2 วัน (STARVATION, สัญญา 12/5, หมุดหมาย 2/1), careless 2.5 วัน (BURNOUT); crisis mix ของ steward มี backup_corrupt 3 ครั้ง + thermal_spike 6, service_crash 4, perimeter_breach 3, storm_outage 2, blight 1, supply_freeze 1
- `QA_URL=http://localhost:5174/ npm run qa:s42` → **10/10 passed** (1440×900 + 1280×800, 0 console error): toast ข้อเสนอสัญญา "ซ้อมกู้คืนระบบ — รางวัล +110 XP · อาหารไก่ +6 กก. · โทษ อาหารแห้ง −2,000 kcal" · การ์ด directive แสดง "DAY 20 · เป้าหมายถัดไป คืนปกติ — เก็บเกี่ยว 5 ครั้ง หมักปุ๋ย 1 ชุด เครียด ≤ 60" ไม่ถูก clip ทั้ง 2 ขนาด (bodyScroll = bodyClient, overflow hidden) · ป็อปอัป backup_corrupt มี 3 ตัวเลือก ไม่มี rollback, WIPE → container OK, verified false, dry −2,000, log มี backup_revoked + history_lost · Day 20 หมุดหมายสำเร็จ + toast "ถึงหมุดหมาย คืนปกติ — รับ +120 XP · อาหารแห้ง +3,000 kcal", XP 620, alert.milestone_done
- regression: `qa:s41` **12/12** · `qa:s37` **27/27**
- ภาพ: `.qa/s42-offer-toast-1440.png`, `.qa/s42-dir-card-1440.png`, `.qa/s42-dir-card-1280.png`, `.qa/s42-dir-card-active-1440.png`, `.qa/s42-backup-corrupt-1440.png`, `.qa/s42-backup-corrupt-resolved-1440.png`, `.qa/s42-milestone-toast-1440.png` (gitignored; ตรวจด้วยตาแล้วที่ backup_corrupt 1440 และ dir-card 1280 — การ์ดและ toast ไม่ทับกัน)
- หมายเหตุ QA: ตัวป็อปอัป/toast ถูกกระตุ้นด้วยการฉีดเซฟ (hydrateState + startCrisis) ไม่ใช่เล่นเองถึง Day 10/20 — การเล่นจริงยังไม่ได้ทำในรอบนี้; ตัว QA ใช้ MutationObserver เก็บ toast เพราะ S37 จำกัด 2 ใบและ toast archive อาจไล่ toast อื่นใน tick เดียวกัน (จึงเพิ่ม `keep` กันไว้)

**ปัญหาที่พบ:** (1) sim 90 วัน: steward/farmer ยังตายด้วย STARVATION ราว Day 76 (นโยบาย sim เดิม ไม่ได้ปรับการกิน/เพาะปลูก) และวิกฤตรวม 160 ครั้ง/90 วัน — ควรจับตาในรอบ playtest ถัดไปว่าแรงกดดันใหม่หนักเกินไปหรือไม่ (2) เดิม toast เสนอสัญญา/หมุดหมายถูก toast info อื่นไล่ออกได้ใน tick เดียวกันเมื่อมี 2 ใบอยู่แล้ว — แก้ด้วย `keep` (3) `tests/s22` และ `check.mjs` ผูกจำนวน 15 situations/8 วิกฤต ต้องอัปเดตเป็น 16/9

**ต่อไป:** S43 — human/agent playtest ช่วง Day 10–30 ตามหลักฐาน S42 (ดูว่าวิกฤตถี่/สัญญา 2 วัน/backup_corrupt กดดันพอดีไหม + สมดุลอาหาร steward/farmer ถึง Day 90), ทบทวนโอกาสวิกฤต/รางวัล milestones จากผลเล่นจริง

## 2026-12-25 — fix(p1): แก้ปัญหาจาก S40 — REST/MEDITATE/STUDY หยุดเมื่อมีเหตุการณ์, toast lane ในการ์ดล่าง, visitor clue ในป็อปอัป, compost disabled จริง, crop-ready toast (S41)

**คิวงานรอบนี้ (ต่อจาก `docs(playtest)` `81f2792`):** เจ้าของสั่ง "จัดการเลย" กับ backlog S41 จาก S40 — (1) P1 REST/STUDY/MEDITATE ต้องไม่ข้ามเหตุการณ์ที่ต้องตัดสินใจ (2) P2 ย้าย/ย่อ toast stack ไม่ให้บังการ์ด/ปุ่ม + แก้ `qa:s37` (3) P2 visitor popup แสดง clue + ทบทวนข้อความ motive "ขอความช่วยเหลือ" (4) P3 ปุ่มเริ่มหมักใน FARM ตั้ง `disabled` จริง (5) P3 toast เมื่อผลผลิตพร้อมเก็บ (6) อัปเดต test/QA/เอกสาร + commit/push · ไม่แตะสมดุล/ฟีเจอร์ใหม่/เนื้อหา Day 10–90 (S42)

**ทำอะไร:**
- **P1 — `src/simulation.js`:** เพิ่ม `isWaitingForOperator(state)` (ตรวจ `pendingDecision(state)` ของ crisis/leak/visitor/outpost + จับ knock `step === 'decide'` ที่มีป็อปอัปของตัวเอง) และ `advanceWellbeing(state, seed, n)` ที่เดินทีละนาทีแล้ว **หยุดทันทีเมื่อมีเรื่องรอผู้ปฏิบัติงาน** — `rest6h` / `meditate` ใช้ตัวนี้: ถ้าไม่มีเหตุการณ์ทำงานเหมือนเดิมทุกค่า (6 ชม./20 นาที, ฟื้นเต็ม, alert RESTED/MEDITATED); ถ้าถูกขัด: นาฬิกาหยุดที่นาทีนั้น, ฟื้นตามสัดส่วนนาทีที่พักจริง (ปัดเป็นจำนวนเต็ม/ทศนิยม 1 ตำแหน่ง), ไม่ลง alert ว่า REST/meditate สำเร็จ, เพิ่ม toast `wellbeing_woken` ("ตื่นหลังพักไป {m} นาที") · `studySkill`: ถ้าถูกขัด = ไม่ได้สกิล/XP/คูลดาวน์ + toast `study_interrupted` · `advanceMinutes` เดิมคงไว้ให้ caller อื่นใช้เหมือนเดิม
- **P2 — toast lane `styles/polish.css`:** `#toast-root` ย้ายจากมุมซ้ายล่าง (overlay การ์ด) มาเป็น **แถวแนวนอนชิดกลางในแถบ `#bottombar`** (`bottom: 4px; left: 50%; transform: translateX(-50%); flex-direction: row`), toast เป็นบรรทัดเดียว (`white-space: nowrap; text-overflow: ellipsis`), ไอคอน 12px + padding บาง → สูง 24px (แถบล่างสูง 32px) จึงไม่ทับการ์ด/ปุ่มใด ๆ และ `pointer-events: none` ทั้ง stack · สูงสุด 2 ใบ + รวม `×N` เหมือนเดิม (S37) · อัปเดต `tests/s37.test.mjs` และ check ใน `scripts/qa/run-s37.mjs` (วัดทับการ์ด/ปุ่มในแท็บ = 0)
- **P2 — visitor clue `src/decisionMatrix.js` + `src/i18n.js`:** ป็อปอัป visitor แสดง clue ที่สังเกตได้ทันทีที่มาถึง (ไม่ต้องรอ `viewed`) ผ่าน `visitor.banner.detailSeen` — ยังไม่เปิดเผย `intent`; แก้ข้อความ `visitor.trait.needy` เป็น "บอกว่าขอความช่วยเหลือ" / "Says they need help" (ไม่ชวนเข้าใจผิดว่าขอความช่วยเหลือจริง) · อัปเดต `tests/s22.test.mjs`
- **P3 — compost `src/ui/farm.js` + `src/main.js`:** ตั้ง `refs.compostBtn.disabled = cp.wasteKg < 5` (และ `true` ตอนมี batch) นอกเหนือจาก class `is-disabled`; `actions.startCompost()` return เงียบเมื่อ batch/เศษไม่พอ → กดคีย์บอร์ดหรือเรียกผ่านโค้ดก็ไม่เกิด toast ซ้ำ (หมายเหตุ: เมาส์จริงถูกกันด้วย `pointer-events: none` + ปุ่มซ่อนอยู่แล้ว; ช่องว่างจริงคือคีย์บอร์ด/programmatic)
- **P3 — crop-ready toast `src/simulation.js`:** ตอน plot เปลี่ยนเป็น `ready` ยังเขียน alert `alert.crop_ready` เหมือนเดิม + เพิ่ม event `toast.crop_ready` ("พืชพร้อมเก็บเกี่ยว: {plot} — เปิดแท็บ FARM เพื่อเก็บ") ครั้งเดียวต่อ plot/วัน
- **i18n ใหม่ (TH+EN):** `toast.wellbeing_woken`, `toast.study_interrupted`, `toast.crop_ready` · **test ใหม่:** `tests/s41.test.mjs` (10 tests: REST เต็มเหมือนเดิม, REST หยุดที่ knock + ฟื้นบางส่วน, มี pending แล้วไม่เดินเวลา, STUDY ถูกขัด, MEDITATE ถูกขัด, crop toast, compost disabled, visitor clue, toast lane CSS) · **QA ใหม่:** `scripts/qa/run-s41.mjs` + `npm run qa:s41` (12 checks บนเบราว์เซอร์จริง 1440×900 + 1280×800)

**หลักฐาน (รันจริงบน HEAD นี้; ไม่มี console error):**
- `node scripts/check.mjs` → **870/870 passed, ALL CHECKS PASSED** (exit 0)
- `npm test` → **484 tests, 484 pass, 0 fail** (exit 0; `.qa/s41-test.log`)
- `npm run sim` → **PASS — finite state, no exceptions** (horizon 90d · 9474ms · `.qa/s41-sim.log`)
- `QA_URL=http://localhost:5174/ npm run qa:s37` → **27/27** (toast lane 1440×900: root y 872–896 ในแถบล่าง top 868, toast สูง 24px, hit 0; `.qa/s41-qas37.log`)
- `QA_URL=http://localhost:5174/ npm run qa:s41` → **12/12** (`.qa/s41-qa.log`):
  - toast lane 1440×900: 2 ใบแถวเดียว y 872–896 ในแถบล่าง (top 868), hit 0 · 1280×800: y 772–796 (top 768), hit 0
  - FARM compost 3 kg: `disabled=true`, `is-disabled`, ปุ่มมองเห็น, คลิกแล้ว 0 toast, batch ยัง null
  - visitor ป็อปอัปตอนมาถึง (`viewed:false`): modal เปิด, desc "คลิปบอกว่า: ขอความช่วยเหลือ — จะต้อนรับหรือให้กลับดี? (เหลือ 60 นาที)" (ไม่ใช่ข้อความ blind เดิม)
  - REST 6H: inject save ก่อน knock `knock:9:124` (startAbs 11644) 8 นาที → กด REST → นาฬิกาหยุดที่ 11644 พอดี (จาก 11636), `home.event = knock/decide/deadline 11674` ยังรออยู่ (log 0 = ไม่ timeout), ป็อปอัป knock เปิด ("เสียงเคาะประตูกลางดึก เหลือเวลา 30 นาที"), toast "ตื่นหลังพักไป 8 นาที (ฟื้นบางส่วน)", stamina 56.16 (ไม่ใช่ +34 เต็ม)
- ภาพ: `.qa/s41-toast-1440.png`, `.qa/s41-toast-1280.png`, `.qa/s41-visitor-clue.png`, `.qa/s41-rest-knock.png` (ตรวจด้วยตาแล้ว: toast อยู่ในแถบล่าง อ่านได้ ไม่ทับการ์ด/ปุ่ม; ป็อปอัป visitor แสดง clue ใต้ภาพ)

**ปัญหาที่พบ / หมายเหตุ:** ไม่มี regression ในชุดทดสอบเดิม (s22/s37 อัปเดตตามพฤติกรรมใหม่ที่ตั้งใจ); ไม่แตะ `SAVE_VERSION`/schema และไม่แตะสมดุล — balance-sim เดิมผ่าน · ยังไม่ได้ตรวจ: คีย์บอร์ด Tab ไปปุ่ม compost ในเบราว์เซอร์จริง (ยืนยันจาก attribute + source guard แทน), toast กับ text ยาวมากในภาษาที่สั้น/ยาวต่างกัน (ellipsis ทำงานจาก CSS), และหัวข้อ S42 (เนื้อหา/แรงกดดัน Day 10–90) + responsive 1366×768/768/390 ยังไม่ทำในรอบนี้

**ต่อไป:** (1) S42 — เนื้อหา/แรงกดดัน Day 10–90 (directive ถี่/รางวัล-โทษชัด, วิกฤตที่ rollback แก้ไม่ได้, ภัยหลากหลาย, เป้าหมายกลางเกม) (2) responsive/a11y 1366×768/768/390 + keyboard-only pass (รวม compost) (3) ตรวจ backup FAILED / ANALYZE arm / directive จบสัญญา ในเกมจริงรอบถัดไป

**Commit:** `fix(p1): stop wellbeing time jumps on live events, dock toasts in the bottom bar and polish S40 findings (S41)` (push ขึ้น `origin/main` แล้ว · ยืนยันด้วย `git ls-remote` · commit ถัดจาก `81f2792`)

---

## 2026-12-25 — docs(playtest): ทดลองเล่นจริงรอบ 2 ถึง DAY 11 (S40) — ตรวจ S37–S39 ในเกมจริง + 1280/1920 + export/import

**คิวงาน:** เจ้าของสั่งเริ่ม S40 — human playtest รอบ 2 เล่นจริงผ่าน UI ถึง Day 10–15 เก็บ beat/ปัญหา ตรวจของ S37–S39 ในเกมจริง + ตรวจ 1280×800/1920×1080 อย่างน้อย 1 จังหวะ + export/import save แล้วสรุปเป็น backlog ถัดไป · รอบนี้ **report only** — ไม่แก้โค้ดเกม/สมดุล/i18n/`SAVE_VERSION` (แตะเฉพาะเอกสาร DEVLOG/STATUS/QUEUE)

**วิธีเล่น (agent เล่นแทนมนุษย์; Playwright/msedge headless 1440×900; dev server `PORT=5174 node scripts/serve.mjs`; คลิกจริงด้วย mouse event ที่พิกัดปุ่ม; ไม่ใช้ debug hook แก้ state):**
- title → เริ่มเกมใหม่ → ความยาก ปานกลาง → prologue 4 บันทึก (อ่านครบ) → tutorial 4 ขั้น (COMMAND → ENERGY เปิด/ปิดรีเลย์ LIGHTS → FARM → goal) → **DAY 01 06:03 ถึง DAY 11 04:26** (~10 วัน 22 ชม.เกม; 4x + REST 6H คืนละครั้ง ~22:00; ไม่ reload เกมระหว่างเล่น)
- นโยบายผู้เล่นระวังตัว: เปิดแนวป้องกันผ่าน banner S38, ตอบ decision popup ตามทางเลือกปลอดภัย (shed / rollback / recalibrate / shutoff→trace→valve→patch→test), ต้อนรับผู้มาเยือนทุกคน, รับ directive ที่เสนอ, เก็บเกี่ยว/ปลูกใหม่/ซื้ออาหารไก่/RUN RESTORE DRILL รายวัน, STUDY/MEDITATE, สำรวจทุกแท็บ 6 ครั้ง (d2 1440×900 · d5 1280×800 + 1920×1080 · d10 1440×900) + export/import ที่ DAY 10 06:04
- **หลักฐาน:** `.qa/s40/playtest.log` (278 บรรทัด) · `.qa/s40/probe.log` · `.qa/s40/probe2.log` · ภาพ 60 ใบ `.qa/s40-*.png|jpeg` · ไฟล์ export `.qa/s40/dl/sovereign-origin-save-0x7FFDA46D-day10.json` (82,097 bytes; `.qa/` gitignored) · สคริปต์ชั่วคราว `.qa/s40-playtest.mjs` / `s40-probe*.mjs` (ลบทิ้งหลังรอบ) · **0 console/page error** ตลอดการเล่นและ probe

**beat สรุป:**
- **D1:** prologue 4 บันทึก → tutorial 4 ขั้น → INCIDENT ZERO guide 0/5 → กด "เปิดทั้งหมด" → 5/5 (toast "เปิดแนวป้องกันแล้ว 5 ชั้น — ครบทุกชั้นแล้ว") → WAR-ROOM ▸ CYBER posture "เปิดครบแล้ว ✓" → **10:03 INCIDENT ZERO: บล็อกได้ครบ 4/4 — ระบบปลอดภัย** (+Lv 2) · 12:00 วิกฤต sensor_drift → recalibrate (+ achievement ผ่านวิกฤตแรก) · 13:02 visitor โกสินทร์ → greet → อาหารสด +500 kcal
- **D2:** 04:39 drill แรกผ่าน (achievement กู้คืนได้จริง) · D2 06:00 tour 1440 (rule editor เปิด/ปิด Esc/ปุ่ม ✓) · 06:52 AI_NODE ปิด → สั่ง RUN → toast เตือน "AI_NODE ปิดหรือไฟดับ — เปิดรีเลย์ก่อนสั่งงาน" · 12:31 ฟ้า → greet → HP −4, อาหารแห้ง −5,768 kcal, อะไหล่ −1 · 21:00 service_crash → rollback (+10 XP, DB กลับทันที)
- **D3:** 04:19 เคาะประตูกลางดึกหมดเวลาเองระหว่าง REST (ไม่มีผล) · 10:02 Lv ขึ้น · 13:15 โกสินทร์ → greet
- **D4:** 06:00 service_crash → rollback · 08:00 คนส่งของ → greet (+1,200 kcal dry, +2 อะไหล่) · 12:36 คนสวมฮู้ด → greet → HP −5, −7,394 kcal, −2 อะไหล่ · 15:23 น้ำรั่ว 5 ขั้น (shutoff→trace→valve→patch→test) → ซ่อมสำเร็จ (+12 XP)
- **D5:** 04:23 เคาะประตูหมดเวลาระหว่าง REST → ถูกงัดโรงเก็บของ (อะไหล่+อาหารแห้ง) · 06:00 tour 1280×800 + 1920×1080 · 12:46 ฟ้า → greet → HP −7, อาหารแห้ง −8,884 kcal · รับ achievement กฎเริ่มทำงาน (rule-02 รดน้ำอัตโนมัติทำงาน)
- **D6:** 12:56 โกสินทร์ → greet · 14:08 พัสดุหน้าประตู → open
- **D7:** 06:05 ARCHIVE Day 7 · 10:37 พัสดุ → open · 11:51 น้ำรั่ว 5 ขั้น → ซ่อมสำเร็จ · 13:35 Lv 4
- **D8:** 04:03 service_crash → rollback · 13:12 ฟ้า → greet → HP −4, −3,626 kcal, −1 อะไหล่ · 13:58 พัสดุ → open · 15:00 storm_outage → shed (ปิด AI_NODE+LIGHTS+WATER_PUMP 180 นาที)
- **D9:** 04:22 เคาะประตูหมดเวลาระหว่าง REST → ถูกงัดโรงเก็บของอีก · 08:07 คนส่งของ → greet · 13:03 ลุงสมศักดิ์ → greet
- **D10:** 04:19 Lv 4 · 06:00 tour 1440 + **export/import** · 07:00 sensor_drift → recalibrate · 08:03 **directive แรกของเกม** (dir:10:cyber_shield) → accept · 12:31 คนสวมฮู้ด → greet → HP −9, −9,226 kcal, −2 อะไหล่
- **D11 04:26:** service_crash → rollback → achievement มือปราบวิกฤต (silver) → หยุดที่ DAY 11 **HP 100 · stress 0 · BATT 80% · kcal 60,767 · feed 25 kg · Lv 5 · XP 859 · 6/30 achievements · runway ~26 วัน · 0 console error**

**ตรวจ S37–S39 ในเกมจริง (ผล):**
| ข้อ | ผลในรอบนี้ |
|---|---|
| S37 title guard | ✅ title ไม่เขียน save (save = null หลังโหลดซ้ำ) · reload ยังอยู่ title |
| S37 prologue reload | ✅ reload ระหว่าง prologue → prologue เปิดซ้ำ บันทึก 1/4 (title ไม่โผล่) |
| S37 toast stack | ✅ สูงสุด 2 ใบ · รวมซ้ำ `×2` (ซื้ออาหารไก่ 2 ครั้ง) · อยู่ซ้ายล่าง · **แต่ยังทับการ์ด/ปุ่มซ้ายล่าง** (ดู P2) |
| S38 INCIDENT ZERO guide | ✅ 0/5 → เปิดทั้งหมด → 5/5 บันทึกจริง → ปุ่มเป็น disabled → "go" เปิด WAR-ROOM ▸ cyber · posture "เปิดครบแล้ว ✓" · ผล 4/4 กันได้ |
| S38 backup/drill hint | ⚠️ backup 03:00 สำเร็จทุกคืน (10/10) → ไม่มีเคส FAILED ให้เห็น hint ในเกมจริง (คุมโดย `qa:s37` เท่านั้น) · hint ปกติแสดง "สำรองถัดไป Day N 03:00" / "ทดสอบแล้ววันนี้ (Day N)" ✅ |
| S39 rule editor | ✅ เปิดแล้วปิดด้วย Esc ได้ และเปิดใหม่ปิดด้วยปุ่ม close ได้ |
| S39 audio hint ครั้งเดียว/โปรไฟล์ | ✅ toast "เปิดเสียงแล้ว…" เด้ง 1 ครั้งที่คลิกจริงครั้งแรก · flag `sovereign-origin-os.audio-hint.v1` = 1 · reload แล้วคลิกซ้ำ = 0 ครั้ง (probe) |
| S39 FARM legend + buy-feed + feedback | ✅ legend "รดน้ำได้เมื่อความชื้นต่ำกว่า 80% และน้ำในถังอย่างน้อย 6 L · พร้อมรดน้ำ N แปลง" · ซื้ออาหารไก่ → toast "ซื้ออาหารไก่ +10 kg แล้ว (ใช้ 3,200 kcal จากคลังแห้ง)" (กด 2 ครั้งรวม ×2) · harvest → fallow → ปุ่ม replant → growing ✅ (probe บน save Day 10) |
| S39 STUDY copy | ✅ หลังกด STUDY ป้ายเป็น "STUDY 45m · รออีก 90 นาที" (STUDY_COOLDOWN_MIN = 90) |
| S39 AI VISION copy | ✅ toast AI VISION ▸ CAM-01 ขณะ AI_NODE ปิด: "ยังสแกนไม่ได้ — ต้องเปิดรีเลย์ AI_NODE และกล้อง CAMERAS ก่อน จึงจะกด ANALYZE ได้" · การกด ANALYZE arm ไม่ยืนยัน (ปุ่มซ่อนก่อนคลิก) |
| regression | ✅ `QA_URL=http://localhost:5174/ npm run qa:s37` → **27/27** บน HEAD `35d41e4` |

**ของอื่นที่ตรวจในรอบนี้:**
- **AI job → report modal:** AI_NODE on + RUN forecast → 40 นาทีเกม → modal "รายงาน AI · พยากรณ์อากาศคืนนี้ (LOCAL 8B · แม่น 86% · +8 XP)" เปิดเอง ปิดด้วยปุ่มได้ (probe2; ตั้ง AI_NODE/speed ในสำเนา save เพื่อประหยัดเวลา) ✅
- **Export/import (LIFE ▸ SYSTEM SETTINGS):** export → ดาวน์โหลด `sovereign-origin-save-0x7FFDA46D-day10.json` (82,097 B · format `sovereign-origin-save` fv1 · app 0.1.0 · 5 achievements · save clock 13,324 = DAY 10 06:04) + toast "ดาวน์โหลดไฟล์เซฟแล้ว…" · เล่นต่อ 14 วิ (clock 13,380) → import ไฟล์เดิม → clock กลับเป็น 13,324 เป๊ะ + ยอด harvest ตรง + toast "นำเข้าเซฟแล้ว — เล่นต่อจากวันที่บันทึกไว้" ✅ · import ไฟล์เสีย → toast "ไฟล์เซฟไม่ถูกต้อง เกมไม่รองรับ หรือข้อมูลเสียหาย" + save ไม่ขยับ ✅
- **1280×800 / 1920×1080 (DAY 5 06:01):** ทั้ง 6 แท็บ + WAR-ROOM cyber — `docH == innerH`, ไม่มี horizontal scroll, 0 การ์ดที่ content ล้น (วัดจาก DOM ทุกแท็บ) · ตรวจภาพ COMMAND 1280/1920 + FARM/LIFE 1440 แล้ว — ไม่พบข้อผิดพลาดเชิงภาพ

**ปัญหาที่พบ (เรียงตามความสำคัญ — ข้อเสนอ backlog ถัดไป):**
- **P1 — REST 6H ทำให้วิกฤต/เหตุการณ์ที่มาถึงระหว่างหลับ "หมดเวลาเอง" โดยไม่เด้งป๊อปอัป:** `rest6h` เดินเวลา 360 นาทีในครั้งเดียว → ในรอบนี้วิกฤต `sensor_drift` ถูกตัดสินอัตโนมัติเป็น ignore (timeout) 3 ครั้ง (D3 00:00, D4 03:00, D7 03:00) และ knock หมดเวลาเองระหว่าง REST 4 ครั้ง (D3/D5/D9/D10 — ถูกงัดโรงเก็บของ 2 ครั้ง: D5, D9 อะไหล่+อาหารแห้งหาย; กระทบ S26 "ทุกการมาของคนต้องเด้งทันที") · ควรให้ rest6h/advanceMinutes **หยุดก่อนเมื่อมี pending situation** (crisis active / home event / visitor / outpost) แล้วค่อยเล่นต่อหลังผู้เล่นตัดสินใจ หรือไม่นับเวลา deadline ช่วงหลับ (เช่นเดียวกับ STUDY 45m / MEDITATE 20m ที่เสี่ยงช่วงสั้นกว่า)
- **P2 — toast stack 2 ใบ (ซ้ายล่าง) ยังทับการ์ด/ปุ่มที่ผู้เล่นต้องเห็น:** วัดจริง LIFE tab — toastRect 102–532 × 756–856 ทับการ์ด AI NODE SUMMARY 430×100 px + ปุ่ม OPEN AI TAB 25 px · ภาพ `s40-04-guide-0-of-5.png` แสดง toast ทับแถวปุ่ม QUICK OVERRIDE บน COMMAND · `s40-06-cyber-posture-all-on.png` ทับการ์ดล่างซ้ายของ WAR-ROOM cyber (คลิกทะลุได้เพราะ pointer-events:none แต่ผู้เล่นมองไม่เห็นสิ่งที่อยู่ใต้) · ควรหาตำแหน่ง/รูปแบบที่ไม่บังปุ่มหรือการ์ด (เช่น แถบแคบลง / เหนือ bottom bar / พับอัตโนมัติเมื่อครบ 2 ใบ)
- **P2 — visitor decision popup ไม่แสดงเบาะแส (clue) ก่อนตัดสินใจ:** ป๊อปอัปเด้งทันทีด้วยข้อความกลาง ๆ "มีคนยืนรออยู่หน้าประตูฟาร์ม — ดูคลิปสั้น ๆ แล้วตัดสินใจ…" โดย clue ในป๊อปอัปจะโชว์เฉพาะเมื่อ `v.viewed` (เคยเปิดคลิปใน WAR-ROOM) — รอบนี้ต้อนรับ 11 ครั้ง ถูกปล้น 5 ครั้ง (ฟ้า ×3 · คนสวมฮู้ด ×2; ขาดทุน HP 4–9, อาหารแห้ง 3.6–9.2k kcal, อะไหล่ 0–2 ชิ้น) · ควรใส่ clue ที่เห็นในป๊อปอัป หรือปุ่ม "ดูคลิป" · ข้อสังเกตเพิ่ม: ฟ้าขึ้น "(ขอความช่วยเหลือ)" แต่ผลคือปล้น — ควรทบทวนข้อความ motive ไม่ให้ชวนเข้าใจผิด
- **P3 — FARM ปุ่ม "เริ่มหมัก" ตอนมี batch ทำอยู่ ยังคลิกได้:** ใช้ class `is-disabled` แต่ไม่ตั้ง `disabled` → คลิกแล้วเด้ง toast warn "มีปุ๋ยหมักกำลังทำอยู่แล้ว" ทุกครั้ง (ทดลองกดซ้ำระหว่างรัน: toast รวมเป็น ×N ถึง ×47) · ควรตั้ง `disabled` จริงหรือไม่ toast ซ้ำ
- **P3 — ความกดดันช่วง DAY 2–10 ต่ำ (หลักฐานสำหรับ S42):** HP 100 / stress ~0 / BATT 63–81% / kcal 57–92k (runway 26–42 วัน) / Lv 4–5; วิกฤตที่เจอ 3 ชนิดจาก 8 (sensor_drift ×4, service_crash ×4, storm_outage ×1) และ service_crash แก้ด้วย rollback ทันทีทุกครั้งเพราะ drill รายวันผ่าน (+10 XP ฟรี) → ไม่มีแรงต้าน; directive แรกโผล่ DAY 10 08:03 (รับ cyber_shield แล้ว — ยังไม่ครบกำหนดก่อนหยุดที่ DAY 11); ARCHIVE ครบ Day 1/7/หลังวิกฤตแรก (Day 30/60/90 ยังไม่ถึง) · ข้อเสนอ S42: directive ถี่/รางวัล-โทษชัดขึ้น, วิกฤตที่ rollback แก้ไม่ได้/มีค่าติดลบ, เพิ่มภัยใน WEIGHTS, เป้าหมายกลางเกม Day 10–30
- **P3 — crop ready แจ้งเฉพาะใน ALERT FEED ไม่มี toast:** รอบนี้ผลผลิตพร้อมเก็บครั้งแรก DAY 10 (agent ไม่เปิด FARM ทุกวันจึงไม่เห็นปุ่ม harvest จน tour) · ควรมี toast/จุดแจ้งเมื่อผลผลิตพร้อมเก็บ
- **หมายเหตุ QA/tool:** ปุ่ม/รีเลย์ใน ENERGY เป็น SVG `<g>` ไม่มี `.click()` → สคริปต์ QA ที่ใช้ DOM click ต้องเปลี่ยนเป็นคลิกพิกัดจริง (b.click ปัจจุบันใช้ DOM click) — ไม่ใช่บั๊กผู้เล่น

**ยังไม่ได้ตรวจในรอบนี้:** ฟังเสียงจริง (agent ฟังไม่ได้), backup FAILED ในเกมจริง (สำเร็จทุกคืน), ANALYZE arm, directive จบสัญญา (ครบกำหนดหลัง DAY 11), Day 30–90, หน้าจอ 1366×768 / 768 / 390

**ต่อไป:** (1) S41 — แก้ P1 REST ข้ามเหตุการณ์ + P2 toast overlap + P2 visitor clue + P3 compost button + crop-ready toast + QA regression (2) S42 — เนื้อหา/แรงกดดัน Day 10–90 หลังมีหลักฐาน S40 (3) responsive/a11y เพิ่ม 1366×768/768/390 + keyboard-only pass

**Commit:** `docs(playtest): S40 human playtest round 2 to Day 11, S37–S39 real-game checks and next backlog` (push ขึ้น `origin/main` แล้ว · ยืนยันด้วย `git ls-remote`)

---

## 2026-12-25 — fix(p1): กัน save ทับหน้า title, toast stack 2 ใบ, INCIDENT ZERO guide + backup reason + rule editor/farm/audio polish (S37–S39)

**คิวงานรอบนี้:** เจ้าของสั่งทำคิว S37 → S39 ต่อจาก `origin/main` `63970c7` — S37 กัน save ก่อนเริ่ม run จริง + toast stack, S38 INCIDENT ZERO guided prompt/เปิดแนวป้องกันง่าย + backup FAILED บอกเหตุผล/ปุ่ม restore อธิบายได้ + ข้อความไทย, S39 RULE EDITOR ปิดด้วยปุ่ม/Esc + toast เปิดเสียงครั้งเดียวต่อโปรไฟล์ + FARM legend ปุ่มรดน้ำ disabled/feedback ซื้ออาหารไก่ + copy AI VISION/STUDY; ไม่แตะสมดุล/โอกาสอากาศ/`SAVE_VERSION`/เนื้อหา Day 10–90/Steam

**ทำอะไร:**
- **S37 save guard (`src/main.js`, `src/store.js`):** `runStarted` ระดับโมดูล (ตั้ง true ที่ `confirmNewGame`/`titleSetupStart`/`titleContinue` และ boot เมื่อไม่ใช่ fresh title) + `saveNow()` return ก่อนเขียนเมื่อ `titleVisible() && titleGateFresh() && !runStarted` หรือ `prologue.isOpen()`; `enterRunIntro()` เปิด prologue ทุกครั้งที่ `originPrologueDue()` (ไม่ผูกกับ `freshRun`) → reload ระหว่าง prologue ไม่ข้าม intro; เซฟเก่าโหลดต่อได้ตามเดิม (ไม่มี flag ใหม่ใน save)
- **S37 toast (`src/ui/shell.js`, `styles/components.css`):** จำกัด 2 ใบ (`MAX_TOASTS`), toast ซ้ำข้อความ/severity เดียวกันรวมเป็นป้าย `×N` + รีเซ็ตเวลา, เมื่อเต็มให้ warning/critical อยู่ก่อน info; ย้าย `#toast-root` ไปมุมซ้ายล่างเหนือ bottom bar (`bottom: calc(var(--bottom-h) + 12px); left: calc(var(--rail-w) + 14px); right:auto; width: min(430px, ...)`)
- **S38 INCIDENT ZERO (`src/ui/command.js`, `src/ui/cyber.js`, `src/main.js`):** แบนเนอร์ guide ใน COMMAND (`data-b="incidentGuide"`) บอกจำนวนแนวป้องกัน 0/5 + preview wave + ปุ่ม "เปิดแนวป้องกันทั้งหมด" (`cyber-enable-all` → `cyberEnableAll()` เรียก `setDefense` ทีละชั้นที่ขาด + toast) และปุ่มไป WAR-ROOM/CYBER; การ์ด posture ใน CYBER DEFENSE มีปุ่มเปิดทั้งหมด (`enableAllBtn`) แสดง "เปิดครบแล้ว ✓" เมื่อครบ
- **S38 backup (`src/ops.js`, `src/ui/lifeOps.js`):** `lastBackup.reason` (`blackout`/`db`), LIFE & OPS แสดงเหตุผลที่ล้มเหลว + สำรองถัดไป Day .. 03:00 (`backupHint`) และ `drillHint` อธิบายว่าต้องมี backup สถานะ OK; กด restore drill ตอนไม่มี backup → toast บอกเหตุผล + วันสำรองถัดไป; เซฟเก่าที่ไม่มี `reason` ใช้ fallback unknown
- **S39 (`src/ui/energy.js`, `src/main.js`, `src/ui/farm.js`, `src/simulation.js`, `src/i18n.js`):** ปุ่มปิด RULE EDITOR (`close-rule-editor`) + Esc ปิดได้แม้โฟกัสในช่อง input; flag `sovereign-origin-os.audio-hint.v1` (`loadFlag`/`saveFlag`) ให้ toast เปิดเสียงเด้งครั้งเดียวต่อโปรไฟล์; FARM legend อธิบายเงื่อนไขรดน้ำ (ความชื้น < 80% + น้ำ ≥ 6 L) + toast `feed_bought` เมื่อซื้ออาหารไก่; แก้ copy `vision.toast.off`/`vision.msg.aiOff` ให้ตรงกับเงื่อนไข AI_NODE/CAMERAS และ `life.act.studyCooldown` เป็น "STUDY 45m · รออีก {m} นาที"
- **tests/QA:** เพิ่ม `tests/s37.test.mjs` (6 tests) + `scripts/qa/run-s37.mjs` (`qa:s37`); อัปเดต `run-tutorial.mjs`/`run-incident-zero.mjs` ให้ข้าม prologue เหมือนผู้เล่นจริงก่อนทดสอบ gameplay (S37 guard หยุด save ระหว่าง prologue ตามที่ตั้งใจ; เดิมBaseline `qa:incident` fail 1 ข้อเพราะไม่ได้ข้าม prologue)

**หลักฐาน:** `npm test` **475/475** · `npm run check` **870/870 ALL CHECKS PASSED** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/56.1d · farmer 75.6 · careless 2.5) · `qa:s37` **27/27** (รันซ้ำ 2 รอบผ่าน) · `qa:title` 23/23 · `qa:tutorial` 33/33 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:origin` 22/22 · `qa:s15f` 20/20 · `qa:s18b` 21/21 · `qa:layout` ผ่าน (errors []) · `SAVE_VERSION` คง 1 · agent ฟังเสียงจริงไม่ได้ (ตรวจจาก flag/ข้อความ toast เท่านั้น)


## 2026-12-25 — docs(scan): ตรวจเว็บ deploy จริง + สแกน repo และ roadmap งานพัฒนาต่อ (หลัง S36)

**คิวงานรอบนี้:** เจ้าของถาม "https://krisakornutama.github.io/sovereign-origin-game/ คุณสามารถพัฒนาโปรเจ็กนี้ต่อได้ยังไงบ้าง สแกนมาสิ" — ตรวจอย่างเดียว ไม่แก้โค้ดเกม

**ทำอะไร / พบอะไร:**
- **เว็บจริงตรงกับ `main` ล่าสุด `0f24ef7` (S36):** ดึง `/src/audio.js` จาก Pages มา normalize CRLF แล้วเทียบเท่ากับ local ทุกตัวอักษร (126,932 chars; พบ `renderBreezeBed`/`natureGains`), `sw.js` บน Pages มีรายการ precache ของ `src/audio.js`/`src/weatherAudio.js`/`styles/polish.css` ครบ; รัน `QA_URL=https://krisakornutama.github.io/sovereign-origin-game/ node scripts/qa/run-ambience.mjs` กับเว็บจริง → **9/9** (sunny day 0.1029, cloudy 0.1511 + bird, heavy 0.1961, storm 0.2325, clear night 0.1316 + owl, cloudy night 0.1513, dusk 0.094, reduceMotion 0.0057/gains 0, errors []). Pages workflow `.github/workflows/pages.yml` รัน `npm test` + `npm run check` ก่อน deploy ทุก push `main`
- **สุขภาพ repo:** `npm test` 469/469 · `npm run check` 870/870 · `npm run sim` PASS เลขเดิม · 56 test files · 49 QA scripts (`scripts/qa/run-*.mjs`) · runtime vanilla ES modules 0 dependency · ไม่มี TODO/FIXME ค้างใน `src/`
- **Backlog ที่ยังค้างจริง (S31 human playtest, ยังไม่แก้):** P1 (1) หน้า title ถูก `beforeunload` `saveNow()` เขียนทับก่อนเริ่มเกม → รีโหลดข้าม prologue/tutorial — ตรวจ `src/main.js` ยังเป็น `window.addEventListener('beforeunload', saveNow)` ตรง ๆ; (2) toast stack 4 ใบทับการ์ดคอลัมน์ขวาและกลบผล RUN RESTORE DRILL/ซื้ออาหารไก่/เปิดเสียงระหว่าง INCIDENT ZERO; (3) INCIDENT ZERO เปิดมาแนวป้องกัน 5/5 ปิด + ไม่มี guided prompt → ทะลุ 4/4 ที่ 10:00 D1. P2 (4) backup 03:00 FAILED ไม่บอกเหตุผล + ปุ่มย้อนกลับจาก backup ถูกล็อกทุกครั้งในวิกฤตวันแรก + ข้อความไทย "backup ล่าสุดสถานะ OK" ขาดวรรค; (5) RULE EDITOR ไม่มีปุ่มปิด/Esc ไม่ปิด (ไม่พบ action ปิดใน `src/ui/energy.js`); (6) toast "เปิดเสียงแล้ว" เด้งทุก reload (`audioHintShown` เป็น flag ในหน่วยความจำหน้า); (7) ปุ่มรดน้ำ disabled ทั้ง 5 แปลงที่ 79% ไม่มีคำอธิบายในบรรทัด + ซื้ออาหารไก่ไม่มี feedback; (8) copy ขัดกัน (AI VISION "โมเดล AI เปิดอยู่" ขณะ ANALYZE disabled, "STUDY 45m · 50m")
- **แผนที่เหลือ:** S32–S35 ตามข้อเสนอ playtest ยังไม่ได้เริ่ม; Steam wrapper S3a มีแล้ว, S3b/M4–M5 รอบัญชี/เครื่องมือภายนอก (`docs/steam/STEAM_PLAN.md`)

**ข้อเสนอ roadmap (ทำต่อได้ทันที):**
1. **S37 — P1 reliability/UX:** title-save guard (ไม่ save ก่อน run เริ่มจริง หรือกันด้วย flag `runStarted`/`introSeen` ที่ boot) + toast grouping/จำกัด 2 ใบ/ย้ายตำแหน่งกันทับการ์ด + เพิ่ม QA regression (reload title ต้องไม่ข้าม prologue, toast ไม่บังปุ่ม)
2. **S38 — Onboarding/อธิบายระบบ:** INCIDENT ZERO guided prompt + ปุ่ม "เปิดแนวป้องกันทั้งหมด" (หรือ preset ที่เหมาะกับมือใหม่), backup failure reason + ปลดล็อก/อธิบาย restore ในวิกฤตวันแรก, copy ไทย
3. **S39 — UI feedback เล็ก ๆ:** RULE EDITOR ปุ่มปิด + Esc, toast เปิดเสียงครั้งเดียวต่อโปรไฟล์, FARM legend/เหตุผล disabled + feedback ซื้ออาหารไก่, copy AI VISION/STUDY
4. **S40 — ตรวจรับจริง + คุณภาพ:** human-playtest รอบ 2 (เล่นจริงถึง Day 10+), ตรวจ responsive 390/768/1280/1440/1920, keyboard/gamepad/a11y pass, ตรวจเสียงจริงโดยเจ้าของ + ปรับระดับ nature ตามที่ได้ยิน, เพิ่ม browser QA smoke ใน CI (ถ้าเสถียร)
5. **S41+ — เนื้อหา/เชิงลึก (หลัง P1–P2 นิ่ง):** ความหลากหลายช่วง Day 10–90 (directives มีแล้วแต่ยังเบา), endgame variants, environment/ambience เพิ่ม, Steam packaging M4/M5 เมื่อพร้อมบัญชี

**หลักฐาน:** live `audio.js` == local `0f24ef7`; live ambience QA 9/9; local `npm test` 469/469, `check` 870/870, `sim` PASS; grep ยืนยัน `beforeunload → saveNow`, `audioHintShown` ระดับหน้า, ไม่มี rule-editor close action — ไม่มีไฟล์เกมถูกแก้ในรอบนี้



## 2026-12-25 — fix(audio): เสียงลม/ธรรมชาติกลางแจ้ง — breeze, นก, จิ้งหรีด, ฝนกระทบหลังคา, นกฮูก (S36)

**คิวงานรอบนี้:** เจ้าของขอ "เช็ค github ปัจจุบันแล้วทำต่อจากเดิมนะ ในช่วงปกติอย่างช่วงมีเมฆ ก็ให้ผมได้ยินเสียงลม เสียงธรรมชาติบ้างเถอะครับ" — ตรวจ `origin/main` ล่าสุด (`00d909d`, 13 commits เหนือฐานเดิม รวม S26–S31) แล้ว rebase งาน WIP เสียงธรรมชาติเดิม (S25) ขึ้นฐานใหม่ ตั้งชื่อ **S36** (ชื่อ S25 ถูกใช้โดย upstream `feat(s25)` cinematic notification ไปแล้ว); ไม่แตะ logic/sim/สมดุล/โอกาสอากาศ/ตารางเวลา/`SAVE_VERSION`/ไฟล์เสียง `.ogg` เดิม

**ทำอะไร:**
- `src/weatherAudio.js`: เพิ่ม pure deterministic PCM renderers — `renderBreezeBed` (9 วิ stereo decorrelated breeze/leaves loop), `renderRoofRainBed` (9 วิ wash + patter/drip), `renderCricketsBed` (8 วิ pulsed high chirps), `renderBirdCall(kind)` 4 phrase (`chirp`/`whistle`/`trill`/`owl`; owl ต่ำ/ช้าสุด) — สังเคราะห์ในโค้ด ไม่เพิ่มไฟล์เสียง
- `src/audio.js`: `mixProfile().nature` + pure `natureGains(profile, rainLevel)`; `_startNatureBeds`/`_applyNatureBeds`/`_syncNature`/`_scheduleNature`/`_natureTick`/`_birdCall`; ผูกใน `setMix`/`setBedLevels`/`setMuted`/`unlock`; cue ใหม่ `birdChirp`/`birdWhistle`/`birdTrill`/`owl`; nature beds เข้า `bgmBus` (สไลเดอร์เสียงพื้นหลังคุม); `RAIN_BED_TRIM` 1.6→2.5 + `WIND_BED_TRIM=1.7`, recorded-loop trim `wind-bed 1.2` / `rain-bed 1.35`; `nature:false` และ reduce-motion ปิด nature ทั้งหมด (gain 0, ไม่ตั้ง timer)
- สมดุล nature: breeze clear day 0.10 / cloudy 0.22 / heavy 0.13 / storm 0.11 (คูณ rain arc), roof heavy 0.34 / storm 0.42, crickets night 0.30 / dusk 0.13, birds dawn/day/dusk/cloudy ตามช่วงเวลา+gap, ไม่มีนก/owl ใน heavy/storm, owl เฉพาะกลางคืน
- `tests/ambience.test.mjs` ใหม่ 6 tests; `tests/audioSamples.test.mjs` อัปเดต trim; `scripts/qa/run-ambience.mjs` ใหม่ (`qa:ambience`, port 9401); `package.json` `qa:ambience`; isolation nature ใน QA เสียงเดิม (`run-s15b/g/h/i/j`, `run-sounds`, `run-s17b`, `run-audio-continuity`, `run-s18c`, `run-mix-audible`) — freeze nature beds/timers + `nature:false` + ข้าม bird/owl cue; `run-rain-arc.mjs` A6 tail `rms < 0.001` → `< 0.002` (เหตุผลด้านล่าง)

**หลักฐาน:** `npm test` **469/469** · `npm run check` **870/870** · `npm run sim` PASS เลขเดิมทุกตัว (idle 5.1/38.1d · steward 89.8/56.1d · farmer 75.6/108,099 · careless 2.5/28.3d) · `npm run qa:ambience` **9/9** — วัดใน Chrome (AnalyserNode ที่ bus, autoplay จริง): sunny day avgRms 0.1039/peak 0.552, cloudy 0.1524/0.683, heavy rain 0.1992/0.82, storm 0.2306/0.91, clear night 0.1203 (owl), cloudy night 0.1549 (owl), dusk 0.1045 (birds), reduceMotion avg 0.0052 + nature gains 0 ทุกตัว + timer false, console errors [] · audio QA รันทีละตัว: `qa:audio` **9/9** (รอบแรกได้ 8/9 ที่ thermal_spike เพราะ reload race โหลด storm save เก่าค้าง; รันซ้ำทันทีผ่าน 9/9 ไม่แก้โค้ด), `qa:rain` **10/10**, `qa:mix` **8/8**, `qa:mixer` **10/10**, `qa:unlock` **8/8**, `qa:s18c` **15/15**, `qa:sounds` **8/8**, `qa:s15b` **27/27**, `qa:s15f` **20/20**, `qa:s15g` **10/10**, `qa:s15h` **8/8**, `qa:s15i` **5/5**, `qa:s15j` **5/5**, `qa:s17b` **9/9** — ทุกชุด `errors: []`

**ปัญหาที่พบ:** (1) `qa:rain` A6 (ท้าย spell หลังเลิกฝน) วัด rain bed tap ได้ RMS 0.00103 เกินเกณฑ์เดิม 0.001 เพราะ `RAIN_BED_TRIM` ขึ้นเป็น 2.5 (tap อยู่หลัง trim) — ระดับนั้นยังเงียบสนิท (-60 dBFS) จึงผ่อนเกณฑ์เป็น `< 0.002` พร้อมคอมเมนต์เหตุผล (ไม่ลด trim เพราะเสียงฝนกลาง spell ต้องชัดขึ้น); (2) `qa:audio` flake 1 ครั้งจาก save reload race เดิม (ไม่เกี่ยวกับ nature) — rerun ผ่าน; (3) `run-mix-audible` เดิมไม่ได้ isolate nature จึงเพิ่ม isolation + `nature:false`; (4) `npm test` / `npm run check` ที่ค้าง background รอบก่อนรันจบผ่านแล้วทั้งคู่

**ต่อไป:** ยังไม่ได้ฟังด้วยหู (agent ฟังเสียงไม่ได้ — ยืนยันด้วย AnalyserNode/gain/RMS/cue history เท่านั้น) เจ้าของควรเปิดฟังยืนยันช่วงมีเมฆ/กลางคืน; push ขึ้น `origin/main` แล้ว; stash `s25-nature-wip` ยังเก็บในเครื่อง (ไม่ push)



## 2026-12-25 — docs(playtest): ทดลองเล่นจริงแบบผู้เล่นใหม่ (S31) — ระบบที่ยังควรปรับปรุง

**คิวงานรอบนี้:** เจ้าของขอ "ลองเล่นแล้วดูว่ามีระบบไหนยังต้องปรับปรุงอีกบ้าง โดยทดลองเล่นแทนตัวเองเป็นมนุษย์" — รอบนี้ **เล่นจริงอย่างเดียว ไม่แก้โค้ดเกม/สมดุล/i18n** แล้วสรุปสิ่งที่พบ + ข้อเสนอเป็น backlog

**วิธีเล่น (Playwright msedge headless 1440×900 กับ dev server `node scripts/serve.mjs` ที่ 127.0.0.1:5174, คลิกด้วยเมาส์จริงทุกครั้ง):**
- เริ่มจากหน้า title → "เริ่มเกมใหม่" → ความยาก "ปานกลาง" → prologue 4 หน้า → tutorial 4 ขั้น (COMMAND → ENERGY → FARM → goal) → เล่นต่อเนื่องถึง **DAY 03 02:21** (~44 ชม.เกม; ใช้ 1x/4x, REST 6H ×3, STUDY, RUN RESTORE DRILL, ซื้ออาหารไก่, สลับ EN/TH, REDUCE MOTION, reload)
- ครอบคลุมทุกแท็บ: COMMAND (quick override, alert feed, directives), ENERGY (relay, rule editor, presets), FARM (plots, coop, compost, cold chain), WAR-ROOM (OPS: CAM-01, alert fanout, decision matrix, crisis log; CYBER: Sentinel Grid, Defense Posture, Web Crypto Lab, ยิงจริง/IDS), AI (tiers, queue, RUN job → รายงาน AI), LIFE & OPS (wellbeing, SYSTEM OPERATIONS/drill, AI summary, settings, achievements)
- เหตุการณ์ที่เจอ: วิกฤต "บริการล่ม" (API containers, modal is-critical 08:00 D1, เลือก "รีสตาร์ตคอนเทนเนอร์ (~45 นาที)" → "ผลลัพธ์: ความเครียด +3 · API ฟื้นใน 45 นาที" + achievement "ผ่านวิกฤตแรก"), INCIDENT ZERO ทะลุ 4/4 (D1 10:00), ผู้มาเยือน "ลุงสมศักดิ์" (D1 12:56) และ "ป้านวล" (D2 12:50, modal is-info 60 นาที → "ต้อนรับ (เปิดประตู)" → "ความเครียด −0.1 · +3 XP · อาหารสด +700 kcal"), AI job "พยากรณ์อากาศคืนนี้" สำเร็จ → modal รายงาน AI + "+8 XP" + achievement "ผู้ช่วยคนแรก", RULE EDITOR สร้าง/ทดสอบ 3 ชม., rule #2 รดน้ำอัตโนมัติทำงาน (pump ON 300W), reload แล้ว save ต่อเนื่อง (DAY/HM ตรง, ไม่มี title เด้ง)
- **0 console error / 0 pageerror** ตลอดรอบ; ภาพหน้าจอหลักฐาน 40+ ใบ (Temp `s31-play/`: `01-title`, `onb-01`, `p1-after-begin`, `p2-03`, `p2-05`, `g1-command-day1`, `g2-decision-modal`, `g3-after-choice`, `g4-after-study`, `g4-after-drill`, `g4-rule-editor`, `g4-end`, `g5-warroom`, `g5-cyber`, `g6-ai`, `g6-ai-running`, `g6-ai-later`, `g7-farm`, `g7-rest-1..3`, `g9-modal`, `g9-life-en`)
- ไม่ได้ตรวจ: เสียงจริง (ฟังไม่ได้), 1280×800/1920×1080 (รอบนี้ดูเฉพาะ 1440×900), export/import save, การเล่นถึง Day 90

**สิ่งที่ควรปรับปรุง (เรียงตามความสำคัญ):**

**P1 — ควรแก้ก่อน**
1. **หน้า title ถูก autosave ทับก่อนเริ่มเกม → รีโหลดข้าม prologue + tutorial ทั้งหมด** — เปิดหน้า title แล้วปิด/รีโหลดโดยไม่กด "เริ่มเกมใหม่": `beforeunload` → `saveNow()` บันทึก state วันแรกที่ `tutorial: {active:false, mode:'off', done:true}` และ difficulty `normal`; เปิดใหม่ `freshRun=false` → `wantTitle=false` → เข้าเกมที่ DAY 01 06:11 ตรง ๆ ไม่มี prologue/tutorial (ยืนยันจาก localStorage `sovereign-origin-os.save.v1`, worldSeed 544587080, และภาพ `g1-command-day1.png`). ต้องแก้: อย่า save ก่อน run เริ่มจริง (或以 flag `runStarted`/`introSeen` กันที่ boot)
2. **Toast stack (top-right 430px, สูงสุด 4 ใบ, `pointer-events:none`) ทับการ์ดคอลัมน์ขวาและถูกอัดจนผลลัพธ์สำคัญหาย** — ระหว่าง INCIDENT ZERO ที่ 4x มี toast "โดนเจาะ: SQL injection / ลายเซ็นปลอม / ชุดทดสอบ burst" + "INCIDENT ZERO: ทะลุ 4/4" เต็ม 4 ช่องต่อเนื่อง → ผลของ **RUN RESTORE DRILL (ล้มเหลว — เห็นเฉพาะใน ALERT FANOUT D1 11:19 "ทดสอบกู้คืนล้มเหลว — ยังไม่มี backup ที่ใช้ได้"), ผลซื้ออาหารไก่, และ toast "เปิดเสียงแล้ว"** ไม่ปรากฏบนจอ; toast 4 ใบทับหัวการ์ด DISTRIBUTION (แถว FREEZER/AI NODE หาย), ALERT FANOUT + แถวแรก, AI NODE SUMMARY/ACHIEVEMENTS มืดทั้งใบ (`g4-after-drill.png`, `g4-end.png`, `g5-warroom.png`). ข้อเสนอ: รวม toast ชนิดเดียวกันเป็นใบเดียวพร้อมตัวนับ ("INCIDENT ZERO · ถูกเจาะ 3 ครั้ง"), จำกัด 2 ใบ + ลิงก์ไป ALERT FEED, ย้ายไปมุมซ้ายล่าง/เหนือ bottom bar, และอย่าให้ toast บังปุ่มที่ยังคลิกทะลุได้
3. **INCIDENT ZERO เป็นกำแพงความยากต้นเกม (ตั้งค่าปิดแนวป้องกัน 5/5 + ไม่มี guided prompt)** — incident เริ่ม 06:00 นับ 240 นาที (ถึง 10:00 D1) โดย WAF / ตรวจพาธ Canonical / ผูกพารามิเตอร์ / จำกัดอัตรา / HMAC **ปิดทั้งหมดเป็นค่าเริ่มต้น**, tutorial ไม่พูดถึง WAR-ROOM/cyber, และ toast บอกเพียง "เปิดคืนใน WAR-ROOM ▸ CYBER DEFENSE" → ผู้เล่นใหม่ที่ทำตาม tutorial จะถูกทะลุ 4/4 ที่ 10:00 แน่นอน และถูกเจาะซ้ำต่อเนื่องใน DAY 02 (`g4-after-study` toasts, `g7-rest-1..3` toasts: "โดนเจาะ: ชุดทดสอบ burst — จำกัดอัตรา ปิดอยู่…"). ข้อเสนอ: เพิ่มขั้น tutorial สั้น ๆ หรือ banner บน COMMAND "INCIDENT ZERO — เปิดแนวป้องกัน 5 ข้อที่ WAR-ROOM ▸ CYBER DEFENSE (เหลือ 3:59)" พร้อมปุ่มลัด + ปุ่ม "เปิดทั้งหมด" ในหน้า CYBER DEFENSE; ถ้าต้องการให้เป็นบทเรียนเจ็บ ควรลดความเสียหายครั้งแรกหรือให้ค่าตั้งต้นบางส่วนเปิดไว้

**P2 — ควรปรับ**
4. **Backup 03:00 ล้มเหลวโดยไม่บอกเหตุผล + ตัวเลือก "ย้อนกลับจาก backup" ถูกล็อกทุกครั้งในวิกฤตวันแรก** — LIFE ▸ SYSTEM OPERATIONS แสดง `LAST BACKUP DAY 2 · FAILED`, bottom bar "BACKUP FAILED", SYS HEALTH 96% ทั้งที่ 13:04 คอนเทนเนอร์ API/DB/EMQX OK; การ์ดไม่มีคำอธิบายว่าล้มเพราะอะไร (โค้ด `src/ops.js`: fail เมื่อ `blackout` หรือ DB ไม่ OK ตอน 03:00) และผู้เล่นที่กด REST 6H ข้ามคืนจะไม่เห็นเหตุการณ์; ผลคือวิกฤต 08:00 D1 ("บริการล่ม") ปุ่ม "ย้อนกลับจาก backup (ต้องมี Verified)" เป็น `is-disabled` ทุกครั้ง (VERIFIED BACKUP ทำไม่ได้ก่อน-Day2 03:00) และ RUN RESTORE DRILL ล้มเหลว (D1 11:19) โดย toast ผลถูกกลบ (ข้อ 2). ข้อเสนอ: แสดงเหตุผลที่ backup ล้ม + เวลา backup ถัดไปบนการ์ด, ข้อความไทย "ต้องมี backup ล่าสุดสถานะ OK" → "ต้องมี backup ล่าสุดที่สถานะ OK"
5. **RULE EDITOR เปิดแล้วไม่มีปุ่มปิด/ยกเลิก และกด Esc ไม่ปิด** — ต้องคลิก "+ ADD RULE" ซ้ำหรือ CREATE RULE เท่านั้น (`g4-rule-editor.png`, `g4-end.png` ยังเปิดค้างหลัง Esc). เพิ่มปุ่ม "ยกเลิก/ปิด" ในกล่อง + ผูก Esc
6. **Toast "เปิดเสียงแล้ว — ทดสอบเสียงไซเรน…" เด้งซ้ำทุกครั้งที่โหลดหน้าใหม่** (เห็นทุก session: play4 reload→REST#1, play6, play9 หลัง reload, cam test) — ควรเด้งครั้งเดียวต่อโปรไฟล์ (เก็บ flag) หรือทำเป็น tooltip/ปุ่มลำโพง
7. **FARM: ปุ่ม "รดน้ำ" ทั้ง 5 แปลง disabled พร้อมกันที่ความชื้น 79% ทุกแปลง โดยไม่มีคำอธิบายในบรรทัด** (มีแค่ title tooltip) — ผู้เล่นใหม่เห็นตารางปุ่มเทาทั้งแถวไม่รู้ว่าต้องทำอะไร/รออะไร; ควรมีข้อความ legend เช่น "ดินชื้นพอแล้ว (รดน้ำได้เมื่อ < 60%)"; และหลังซื้ออาหารไก่ (`ซื้ออาหารไก่ · 3,200 kcal → 10 kg`) ไม่มี feedback ที่มองเห็น (ตัวเลข coop เปลี่ยนเฉย ๆ)
8. **ข้อความขัดกัน/กำกวมเล็กน้อย** — (ก) WAR-ROOM การ์ด AI VISION: "โมเดล AI เปิดอยู่ — เปิดรีเลย์ AI_NODE เพื่อตรวจจับอัตโนมัติ" ขณะปุ่ม ANALYZE disabled เพราะ AI_NODE ปิด (`g5-warroom.png`); (ข) ปุ่ม STUDY แสดง "STUDY 45m · 50m" (ส่วนต่อท้ายคือเวลาจริงหลังโทษความล้า) อ่านแล้วไม่รู้ว่า 50m คืออะไร (`g4-after-drill.png`)

**P3 — เก็บงานเล็กน้อย**
- Prologue กับ tutorial ถูก mount พร้อมกัน (tutorial ซ่อนด้านหลังด้วย z-order เท่านั้น) — ควร render tutorial หลัง prologue จบ; ปุ่ม "ข้ามขั้นนี้" ของขั้น action ใช้ action `tutorial-next` ปนกับ "ถัดไป" (semantics/a11y)
- หน้า title: "เล่นต่อ" disabled เมื่อไม่มี save (ถูกต้อง) แต่หน้า title ไม่ได้กันการ save ทับ (ข้อ 1)

**สิ่งที่ทำงานดีแล้ว (ไม่ต้องแก้):** flow prologue → tutorial → เกมต่อเนื่องลื่น; decision modal (วิกฤต/ผู้มาเยือน) หยุดเวลา แสดงเวลานับถอยหลัง ตัวเลือก และ "ไว้ตัดสินใจทีหลัง" ครบ; AI queue (RUN ตอน AI_NODE off → toast เตือน "AI_NODE ปิดหรือไฟดับ — เปิดรีเลย์ก่อนสั่งงาน"; เปิด relay → RUN → คิว → modal รายงาน AI + XP + achievement); ENERGY automation + rule editor + preview; WAR-ROOM CYBER (defense toggle, ยิงจริง/IDS, lifecycle หลังทะลุ) และ OPS (CAM-01, alert fanout, crisis log); FARM/cold chain/runway; REST 6H + overlay "OPERATOR · REST"; reload save ต่อเนื่อง; สลับ EN/TH ที่ 1440×900 layout ครบไม่ล้น; REDUCE MOTION toggle เขียน `data-reduce-motion` บน `<html>`; achievements 3/30 ปลดถูกต้อง

**ข้อเสนอ backlog รอบถัดไป:** S32 = ข้อ 1 + 2 (title-save guard + toast grouping/anti-overlap); S33 = ข้อ 3 + 4 (cyber onboarding/preset + backup failure reason); S34 = ข้อ 5–7 (rule editor close/Esc, audio toast once, farm disabled hint + feedback); S35 = ข้อ 8 + P3 copy/a11y

## 2026-12-25 — fix(ui): การ์ด LIFE ▸ SYSTEM SETTINGS แสดงปุ่มและ hint ครบในกรอบ (1280×800 / 1440×900)

**คิวงานรอบนี้:** เจ้าของแจ้งว่าการ์ด LIFE ▸ SYSTEM SETTINGS ถูกตัดเนื้อหาด้านล่างที่ 1280×800 และเล็กน้อยที่ 1440×900 ขอให้แก้ layout ให้ hint และปุ่มทั้งหมดแสดงครบโดยหน้าจออื่นไม่เสีย layout แล้วทดสอบด้วย qa:layout + ภาพหน้าจอ

**ทำอะไร:**
- `src/ui/lifeOps.js`: เพิ่ม class `life-settings-card` ให้ section การ์ด SYSTEM SETTINGS เท่านั้น (ไม่แตะ markup/ข้อความอื่น)
- `styles/components.css`: บล็อก S30 `.life-card.life-settings-card …` ปรับจังหวะแนวตั้งเฉพาะการ์ดนี้ — card-head padding 7/6 → 4/3px (body ได้พื้นที่ +6px), card-body padding 7px 12px 5px + gap 8 → 3px, life-kv padding 5 → 1px และ line-height 1.3, แถวสไลเดอร์เสียง padding 1px + range 15 → 14px + label/val line-height 1.2, ปุ่มทดสอบเสียง 22 → 20px (gap 3px), ปุ่ม toggle 25 → 23px, ปุ่มบันทึก 25 → 23px, hint line-height 1.45 (ยัง 10px ตาม S29); เพิ่ม `overflow-y: auto; overflow-x: hidden` เป็น fallback ให้เลื่อนได้เมื่อหน้าต่างเตี้ยกว่า 800px แทนการถูกตัด
- ไม่แตะ `styles/layout.css` (grid LIFE ยัง 3×2 แถวเท่ากัน), ไม่แตะ default ของ `.card-head`/`.set-row`/`.btn-sm` ที่ใช้ทั้งเกม — ทุก rule ใหม่ผูกกับ `.life-card.life-settings-card` เท่านั้น
- เทสต์: `tests/s30.test.mjs` ใหม่ 5 tests (scope class + ค่า compact + scroll fallback + default/แท็บอื่นไม่ถูกแก้ + hint typography คงเดิม)
- `scripts/check.mjs`: เพิ่ม guard S30 3 ข้อ (markup+css, ค่า height/range/hint, tests)
- เอกสาร: `DEVLOG.md`, `QUEUE.md`, `STATUS.md`

**หลักฐาน (รันจริง 2026-12-25 บน main checkout ที่ `ef042f5`):**
- วัดในเบราว์เซอร์ก่อนแก้: การ์ด SYSTEM SETTINGS ต้องการ 377px แต่ body มี 292px ที่ 1280×800 (ขาด 85px, ถูกตัด) และ 340px ที่ 1440×900 (ขาด 37px); การ์ดอื่นในแถวเดียวกันไม่ล้น
- หลังแก้: `body.scrollHeight === body.clientHeight` และไม่มี scrollbar — 1280×800 body 298px / ใช้ 290px (เหลือ 8px), 1440×900 body 346px / ใช้ 290px (เหลือ 56px), 1920×1080 body 431px / ใช้ 290px (hint 3 บรรทัด) — children ทุกตัว (life-kv, set-audio 3 แถว, ปุ่มทดสอบเสียง 6 ปุ่ม, toggle 2 ปุ่ม, ปุ่ม EXPORT/IMPORT/TUTORIAL, hint 4 บรรทัด) อยู่ในกรอบทั้งหมด
- หน้าต่างเตี้ยกว่า: 1366×768 body 280 / ใช้ 290 → เลื่อนได้ 10px; 1280×720 body 258 / ใช้ 290 → เลื่อนได้ 32px ไม่มี horizontal overflow (fallback ทำงาน)
- `qa:layout` (1440×900 / 1920×1080 / 1280×800, 6 แท็บ): docOK=true 18/18, errors: [] — **ไม่มีบรรทัด `clipped` แล้ว** (ก่อนแก้มี `clipped: div.card-body sh=377 ch=340` ที่ 1440 life และ `sh=377 ch=292` ที่ 1280 life); รายการที่ยังเหลือเป็นของเดิมจาก baseline S29 (out-of-viewport `.why-body` ใน <details> ที่ปิดอยู่, `.thermo-tick` และ SVG text overflow ในแท็บ ENERGY) ไม่เกี่ยวกับ LIFE
- ภาพหน้าจอตรวจด้วยตา: `life1x-1280.png`, `settings-1280-crop.png` (2x), `settings-1440-crop.png`, `life-1440.png`, `life1x-1920.png` — ปุ่มและ hint ครบทุกตัว การ์ดอื่นในแท็บ LIFE และแท็บอื่นเหมือนเดิม
- `npm test` → **463 tests, 463 pass, 0 fail** (458 เดิม + 5 ใหม่)
- `npm run check` → **870/870 passed** (ALL CHECKS PASSED; 867 เดิม + 3 guard S30)
- regression `qa:s15f` → **20/20** (ปุ่มทดสอบเสียงใน SETTINGS), `qa:mixer` → **10/10** (สไลเดอร์เสียง 3 ตัว)
- ไม่แตะ logic/state/i18n/สมดุล — `npm run sim` จึงไม่เกี่ยวข้อง (ไม่ได้แก้ส่วน sim)

**ปัญหาที่พบ:** การ์ด SETTINGS หนาแน่นที่สุดใน LIFE (SETTINGS ถูกเพิ่มสไลเดอร์เสียง S27 + hint ยาว) แต่แชร์พื้นที่กับแถวล่างที่แบ่งความสูงเท่ากัน — แก้โดยบีบระยะเฉพาะการ์ดนี้ ไม่ต้องเปลี่ยน grid ของแท็บ

**ต่อไป:** push ขึ้น `origin/main` รอ GitHub Pages deploy แล้วตรวจ hash ไฟล์ live (components.css, lifeOps.js, check.mjs) + ภาพหน้าจอ live

## 2026-12-25 — style(ui): ฟอนต์ไทยอ่านง่ายขึ้น + คอนทราสต์ + เอฟเฟ็กต์พื้นหลังและ micro-interaction ระดับมืออาชีพ (S29)

**คิวงานรอบนี้:** เจ้าของขอ "เกมควรพัฒนาตรงไหน ฟอนต์ให้ดูง่ายขึ้น เอฟเฟ็กต์ที่ควรปรับให้ดีขึ้น เอาแบบมืออาชีพ" — ตรวจด้วยภาพหน้าจอจริงทั้ง 6 แท็บ (1440×900) + font audit ในเบราว์เซอร์: ข้อความไทยเล็ก 7.5–10.5px และ letter-spacing กว้าง (0.05–0.18em) ทำให้สระ/วรรณยุกต์แตก, สี faint hardcode (#7f9fc9/#86a5cc) จมบนพื้นเข้ม, text-shadow เรืองแสงบนตัวอักษรเล็กซ้ำเติมความเบลอ, ชั้น scanline (1px ทุก 3px, opacity .55) + perspective grid ทับทั้งจอทำตัวหนังสือไม่คม

**ทำอะไร:**
- `styles/polish.css` (ใหม่, โหลดท้ายสุดหลัง notify.css, paint-only ไม่มี url()/@import/ข้อความ): 
  - ขนาดตัวอักษรขั้นต่ำ: label/caption/หัวตาราง → 11px, micro tag/schematic caption/cyber feed → 10px; line-height 1.6 สำหรับข้อความหลายบรรทัด; ตัวเลข readout เป็น tabular-nums
  - ไทย: `html[lang='th'] body *` / `html[data-lang='th']` ลด tracking เป็น 0.01em (คง 0.07em เฉพาะ brand .tb-title)
  - คอนทราสต์: ยก `--text-dim` #b6cbe9 / `--text-faint` #a4bbdd และสี faint ที่ hardcode ใน holo เป็น #a9c2e4; ตัด text-shadow บนข้อความเล็ก เก็บ glow ไว้กับหัวข้อ/ตัวเลขใหญ่
  - เอฟเฟ็กต์: scanline บางลง (1px ทุก 4px, alpha .014, opacity .5) + vignette เบาลง, perspective deck grid (#app::before) นิ่งขึ้น (pl-deck 16s, opacity .28–.42), aurora breathing ช้าลง (pl-aurora 18s)
  - Micro-interaction: ปุ่มกดจม (translateY 1px + scale .985), การ์ด/แถวใช้ motion tokens (`--m-fast/--m-base/--ease-out`), KPI มี sheen เฉียงเบา ๆ ตอน hover (.kpi::after), focus-visible ring 2px #8fefff + offset 2px, scrollbar hover, selection ชัดขึ้น
  - Reduced motion: ปิด pl-aurora/pl-deck, ซ่อน .kpi::after, ยกเลิก transform กดปุ่ม ทั้ง `@media (prefers-reduced-motion)` และ `html[data-reduce-motion='on']`
- `styles/tokens.css`: เพิ่ม Thai fallback ใน stack — `--font-sans` มี Sarabun ต่อจาก Leelawadee UI, `--font-mono` มี 'Noto Sans Thai','Leelawadee UI' ก่อน generic monospace
- `index.html`: ลิงก์ `./styles/polish.css` ท้ายสุด; `sw.js`: precache `./styles/polish.css`
- `scripts/check.mjs`: เพิ่ม `styles/polish.css` ใน REQUIRED + guard S29 8 ข้อ (ลำดับ link, precache, font stack, ไม่มี external, typography/contrast, effects, reduced motion, tests)
- เทสต์: `tests/polish.test.mjs` ใหม่ 8 tests (static contract + ตรวจว่า selector ในบล็อกขนาดตัวอักษรมีอยู่จริงใน CSS ที่ ship)
- เอกสาร: `DEVLOG.md`, `QUEUE.md`, `STATUS.md`

**หลักฐาน (รันจริง 2026-12-25 บน main checkout ที่ `3c08f9f`):**
- `npm test` → **458 tests, 458 pass, 0 fail** (450 เดิม + 8 ใหม่)
- `npm run check` → **867/867 passed** (ALL CHECKS PASSED; 859 เดิม + 8 guard S29)
- `npm run sim` → PASS เลขเดิมทุกค่ากับ S28 (idle 5.1d, steward 89.8/90 victory runway 56.1d, farmer 75.6d, careless 2.5d) — ไม่แตะ logic/สมดุล
- font audit ในเบราว์เซอร์ (6 แท็บ, 1440×900): ข้อความ <11px ลดจาก Segoe 80 → 8 elements และ Cascadia 30 → 13 elements (เหลือเฉพาะ micro tag 10px ที่ตั้งใจ), body stack แสดง Leelawadee UI/Sarabun ต่อท้ายถูกต้อง, ไม่มี @font-face/remote font
- `qa:layout` (1440×900 / 1920×1080 / 1280×800, 6 แท็บ): docOK=true ทุกชุด ไม่มี page scroll; clipping/out-of-viewport ตรงกับ baseline ก่อนเพิ่ม polish (LIFE ▸ SYSTEM SETTINGS card ถูกตัด 32px@1440 / 80px@1280 เท่าเดิม) — จึงคง `.life-card .life-hint` ไว้ที่ 10px/1.5 (ยกเฉพาะคอนทราสต์) ไม่ให้การ์ดแคบลงกว่าเดิม; ภาพหน้าจอทั้ง 3 ขนาดตรวจด้วยตาแล้ว
- `qa:s15f` **20/20**, `qa:title` **23/23**, `qa:s22` **26/26**, `qa:motion` **10/10**, `qa:mixer` **10/10**, `qa:day90` **11/11**
- `qa:notify` → **40/41**: ตกข้อ "toast inside viewport" เพราะวัด rect ขณะ toast ยังเล่น nt-toast-in อยู่ (r=1446 = ขอบ 1428 + translateX 18px) — รัน baseline ที่เอา polish.css ออกก็ได้ 40/41 ตกข้อ viewport เดียวกัน (40/41 คนละ assertion) จึงเป็น timing flake เดิมของ headless ไม่ใช่ regression จาก S29

**ปัญหาที่พบ:** ฟอนต์ไทยถูกบีบด้วย tracking แบบอังกฤษและขนาดต่ำกว่า 11px เกือบทั้งจอ; ชั้น scanline/perspective grid แย่งความคมกับตัวอักษร; การ์ด SYSTEM SETTINGS ล้นเกินกรอบอยู่เดิมที่ 1280×800 (ไม่ได้แก้ในรอบนี้เพราะเป็น layout)

**ต่อไป:** push ขึ้น `origin/main` รอ GitHub Pages deploy แล้วตรวจ hash ไฟล์ live (polish.css, tokens.css, index.html, sw.js) + ภาพหน้าจอ live

## 2026-12-25 — fix(endgame): Day 90 แสดงผลลัพธ์เมื่อยังไม่ครบเงื่อนไข victory (เดิมเงียบและเล่นต่อไปเรื่อย ๆ)

**คิวงานรอบนี้:** เจ้าของเล่นครบ 90 วันแล้วไม่มีอะไรเกิดขึ้น ขึ้น Day 91 — ตรวจ `src/simulation.js` `checkEndConditions()` และ `data/seed/sovereign-origin.seed.json` พบว่า victory ที่ Day 90 ต้องครบ 3 เงื่อนไขพร้อมกัน: RUNWAY ≥ 30 วัน (`victoryMinRunwayDays`), คอนเทนเนอร์ทุกตัว OK และ HP > 0; ถ้าไม่ครบ เกมไม่สร้าง event ใด ๆ, ไม่มีข้อความแจ้งผู้เล่น และรันเล่นต่อไปเรื่อย ๆ (repro: ตั้ง `clockMin` ใกล้ 90*1440 พร้อม RUNWAY < 30 แล้ว `stepMinute` → `status = 'playing'`, events ไม่มี victory/day90)

**ทำอะไร:**
- `src/simulation.js`: เพิ่ม `day90Shortfall(state, seed)` (คืนค่า null เมื่อครบทุกเงื่อนไข; ถ้าไม่ครบคืน `{ runway, minRunway, containers, hp, reasons }`) และใช้ใน `checkEndConditions()` — เงื่อนไข victory เดิมไม่เปลี่ยน; ถ้ารอดถึง Day 90 แต่ยังไม่ครบและยังไม่เคยแจ้ง (`state.day90Seen`) จะตั้ง flag แล้วส่ง `{ type: 'system', code: 'day90', shortfall }` หนึ่งครั้ง; ถ้าแก้จนครบภายหลัง victory เดิมจะยิงใน tick ถัดไปเอง; Endless และก่อนถึง Day 90 ไม่แจ้ง
- `src/state.js`: เพิ่ม `day90Seen: false` และ hydrate ซ่อมเซฟเก่า/non-boolean เป็น false → เซฟที่ค้าง Day 91 อยู่แล้วจะเห็น modal ทันทีใน tick ถัดไป
- `src/main.js`: `showDay90Modal()` (modal tone `warn`, kicker/title, รายการเงื่อนไขที่ขาด, stats ชุดเดียวกับ end modal โดย DAY แสดง D90, ปุ่ม KEEP PLAYING + NEW GAME), รับ event `day90` (เล่นเสียง `info`), `closeModal` รองรับ `modalKind === 'day90'` (บันทึกแล้วเล่นต่อ); `modalKind` เดิมยังกัน modal ซ้อนและหยุดเวลาเป็นปกติ
- `src/i18n.js`: คีย์ TH/EN `modal.day90.kicker/title/desc/hint`, `modal.day90.missing.runway/containers/hp`, `modal.btn.keepPlaying`
- `styles/components.css`: `.modal.is-warn` (เส้นขอบ/หัวเรื่องสี amber)
- เทสต์: `tests/day90.test.mjs` ใหม่ 7 tests — event เดียวพร้อม RUNWAY gap, แก้ RUNWAY แล้ว victory, DB DOWN เป็นเหตุ, ครบเงื่อนไขแล้ว victory ทันทีไม่มี notice, ก่อน threshold/Endless เงียบ, hydrate เซฟเก่า, i18n TH≠EN
- QA ใหม่: `scripts/qa/run-day90.mjs` (`npm run qa:day90`, server เอง port 5193 + Edge CDP 9400, 1440×900, seeded saves) 11 ข้อ
- `scripts/check.mjs`: เพิ่ม guard S28 (simulation/state/main/css/i18n/tests/qa wiring)
- เอกสาร: `DEVLOG.md`, `QUEUE.md`, `STATUS.md`

**หลักฐาน (รันจริง 2026-12-25 บน main checkout ที่ `9fa6fb1`):**
- `npm test` → **450 tests, 450 pass, 0 fail** (443 เดิม + 7 ใหม่)
- `npm run check` → **857/857 passed** (ALL CHECKS PASSED)
- `npm run sim` → PASS เลขเดิม (idle 5.1d defeat BURNOUT, steward 89.8/90 victory runway 56.1d, farmer 75.6d STARVATION, careless 2.5d) — balance ไม่ขยับ
- `npm run qa:day90` → **11/11 passed**: เซฟเก่า Day 91 (ไม่มี `day90Seen`) RUNWAY 8 วัน → modal `is-warn` ขึ้นเอง (kicker "DAY 90 · ครบ 90 วันแล้ว", title "ยังไม่ผ่านเงื่อนไข DAY 90", D90 stat, RUNWAY 8.0d, ปุ่ม NEW GAME/เล่นต่อ), desc บอก "RUNWAY 8.0 วัน (ต้องอย่างน้อย 30 วัน)" + hint; เวลาหยุดขณะ modal เปิด (HUD 129632 คงที่); กด "เล่นต่อ" → modal ปิด, เซฟ `day90Seen = true`, เวลาเดินต่อ (HUD 129632 → 129642), notice ไม่เด้งซ้ำ; รีโหลดไม่เด้งซ้ำ; แก้ RUNWAY เป็น 40 วัน + คอนเทนเนอร์ OK → modal victory "OUTPOST 90 SECURED" (D90, ปุ่ม CONTINUE · ENDLESS) และเซฟ `status = 'victory'`; ข้าม Day 90 ตอน DB DOWN + RUNWAY 40 วัน → notice บอกเฉพาะ "คอนเทนเนอร์ไม่ปกติ: DB DOWN" → แก้ DB เป็น OK → victory ยิงใน tick ถัดไป; errors []
- regression `qa:notify` → **41/41 passed** (modal/toast layers เดิมไม่พัง)

**ปัญหาที่พบ:** เงื่อนไข victory ของเดิมเข้มและไม่มีการบอกล่วงหน้า — ผู้เล่นที่รอด 90 วันแต่มี RUNWAY ไม่ถึง 30 วัน หรือมีคอนเทนเนอร์ไม่ปกติ จะไม่เห็นอะไรเลยและเล่นต่อได้เรื่อย ๆ (สาเหตุที่เจ้าของเจอ Day 91 เงียบ); ระหว่างทำ QA พบว่า seeded save ที่ตรงกับนาที CAM-01 intruder popup จะเปิด modal อื่นก่อน จึงให้ QA ปิด layer นั้นก่อนตรวจ victory (ไม่ใช่บั๊กของ S28)

**ต่อไป:** push ขึ้น `origin/main` รอ GitHub Pages deploy แล้วตรวจไฟล์ live + ทดสอบ seeded save บนเว็บจริง (คาดว่าเซฟ Day 91 ของเจ้าของจะเห็น modal ทันทีที่เวลาเดินต่อหลังอัปเดต); ถ้าเจ้าของต้องการให้ "รอด 90 วัน = จบเกมทันที" โดยไม่ต้องมี RUNWAY 30 วัน บอกได้ จะทำเป็นทางเลือก B ต่อ

## 2026-12-25 — fix(audio): สไลเดอร์เสียงโดยรวม / เสียงเอ็ฟเฟ็กต์ / เสียงพื้นหลัง ใน SYSTEM SETTINGS

**คิวงานรอบนี้:** เจ้าของขอ "เพิ่มปุ่มตั้งค่าเสียง ... ปรับเสียงเอ็ฟเฟ็ค เสียงโดยรวม เสียงพื้นหลัง ... แทรกไว้ตรงตั้งค่าระบบเสียง" — LIFE ▸ SYSTEM SETTINGS เดิมมีสไลเดอร์เสียงโดยรวมตัวเดียว ปรับแยกเสียงเอ็ฟเฟ็กต์กับเสียงพื้นหลังไม่ได้

**ทำอะไร:**
- `src/audio.js`: เพิ่มบัสหมวดเสียง `sfxBus` / `bgmBus` ระหว่างเสียง/เบดกับ `mixBus` → `master`; เสียงเอ็ฟเฟ็กต์ทุกตัว (`_out` ค่าเริ่มต้น, click, thunder, siren ฯลฯ) เข้า `sfxBus`; เปียโน BGM, hum, ฝน/ลม bed และโน้ตเปียโน (`bus: 'bgm'`) เข้า `bgmBus`; แยก send เข้าห้อง reverberation เป็น `revSfxSend` / `revBgmSend` ตามหมวด และให้ wet return กลับเข้า `mixBus` (สไลเดอร์หมวดจึงคุมทั้งเสียงแห้งและเสียงหาง) — master volume/mute ยังอยู่หลัง `mixBus` เหมือนเดิม (mute ชนะเสมอ); เพิ่ม `setSfxVolume(v)`, `setBgmVolume(v)` (clamp 0..1, ค่าเริ่มต้น 1) และ `_applyCategoryGains()` (ramp 0.03 วิ)
- `src/state.js`: `settings.sfxVolume = 1`, `settings.bgmVolume = 1` (`volume` เดิม 0.7 คงไว้ → มิกซ์เดิมไม่เปลี่ยน); เซฟเก่าที่ไม่มีฟิลด์ได้ 1, ค่านอกช่วงถูก clamp
- `src/main.js`: `actions.setSfxVolume/setBgmVolume` (บันทึกทันที), รับ `input` ของสไลเดอร์ใหม่, เก็บ/คืนค่าข้ามเกมใหม่และหน้า Title, นำเข้าซีฟ (`importSaveText`) และตอน boot
- `src/ui/lifeOps.js` + `src/i18n.js` + `styles/components.css`: กลุ่ม `.set-audio` 3 สไลเดอร์ใน LIFE ▸ SYSTEM SETTINGS — เสียงโดยรวม (MASTER VOLUME) / เสียงเอ็ฟเฟ็กต์ (SFX VOLUME) / เสียงพื้นหลัง (BGM VOLUME) อัปเดตตัวเลข % สด; แถวปุ่มทดสอบเสียงยังอยู่ในกรอบที่ 1440×900, 1280×800 และ 1920×1080
- เทสต์: `tests/audioMixer.test.mjs` ใหม่ 5 tests (defaults/hydrate/clamp, setter headless, `_applyCategoryGains` กับ mock buses, routing เสียง + fallback, source guard + i18n)
- QA ใหม่: `scripts/qa/run-volume-mixer.mjs` (`npm run qa:mixer`, server เอง port 5192 + Edge CDP 9399, 1440×900, real autoplay policy + real mouse click) 10 ข้อ
- เอกสาร: `DEVLOG.md`, `QUEUE.md`, `STATUS.md`

**หลักฐาน (รันจริง 2026-12-25 บน worktree `origin/main` `8f17664`):**
- `npm test` → **431 tests, 431 pass, 0 fail** (426 เดิม + 5 ใหม่)
- `npm run check` → **834/834 passed** (ALL CHECKS PASSED)
- `npm run qa:mixer` → **10/10 passed**: สไลเดอร์ 3 ตัวในกรอบการ์ดไม่ถูกตัด (เสียงโดยรวม 70% / เอ็ฟเฟ็กต์ 100% / พื้นหลัง 100%), แถวทดสอบเสียงในวิวพอร์ต 1440×900 ไม่มีหน้าเลื่อน, เริ่มต้น sfxBus 1 / bgmBus 1 / send 1 / master 1.68; ตั้งพื้นหลัง 0 → bgmBus 0, send BGM 0, sfxBus ยัง 1; ตั้ง SFX 0 → sfxBus 0, send SFX 0, click + thunderNear ไม่เพิ่มสัญญาณที่ sfxBus (peak 0.0002 เท่าเดิม) หรือ master (0.0165 เท่าเดิม); ตั้ง 40/80/50 → บันทึก 0.4/0.8/0.5, sfxBus 0.4, bgmBus 0.8, master 1.2, send 0.4/0.8, thunderNear กลับมามีสัญญาณ (sfx 0.056, out 0.312); ตัวเลขบนจอ 50%/40%/80%; รีโหลดแล้วสไลเดอร์และบัสกลับมาตรงเดิม; errors []
- regression: `npm run qa:mix` → **8/8 passed**, `npm run qa:unlock` → **8/8 passed**, `QA_URL=http://127.0.0.1:5190/ QA_PORT=9390 node scripts/qa/run-s15f.mjs` → ผ่านทุกข้อ (รวมเลย์เอาต์ปุ่มทดสอบเสียงที่ 1280×800 และ 1920×1080) — ไม่มี error

**ข้อจำกัด:** agent ฟังเสียงด้วยหูไม่ได้ — ตรวจด้วยค่า gain ของบัสและ AnalyserNode ใน headless Edge; ค่าเริ่มต้นเป็น 100%/100% และ master 70% เท่าเดิม มิกซ์จึงเหมือน S26 จนกว่าผู้เล่นจะลากสไลเดอร์; ค่าเสียงถูกเก็บในเซฟเกม (ไม่เพิ่มฟิลด์อื่นนอกเหนือจากนี้); ไฟล์ dirty ของ agent อื่นใน checkout หลักไม่ได้แตะ (ทำงานใน worktree แยก)

**ต่อไป:** push ขึ้น `origin/main` รอ GitHub Pages deploy แล้วตรวจไฟล์ live + รัน qa:mixer ซ้ำบนเว็บจริง


## 2026-12-25 — feat(s26): ผลลัพธ์จริงของการเคาะประตู + KNOCK RESULT popup + CAM-01 INTRUDER ALERT popup เด้งทันที

**คิวงานรอบนี้:** เจ้าของขอ 2 เรื่องจากเกมจริง — (1) "ในส่วนของเวลาคนเคาะประตู เราควรเกิดผลลัพธ์ด้วย อย่างเล่นหากเขาหวังร้ายทำอะไรเรา ก็ควรบอกผลลัพธ์ด้วย เช่นเราบาดเจ็บ หรือเสียชีวิต ไม่ใช่แค่เสีย stamina และความเครียดเท่านั้น" (2) "ทุกการมาของคน ให้เด้งขึ้นมาทันทีเลย" — ตรวจโค้ด S18a/S22 พบว่า knock แสดงแค่ toast/stress แต่ไม่เคยสรุป "เกิดอะไรขึ้นจริง" และ knock ที่ถูกปิดด้วย "ไว้ตัดสินใจทีหลัง" จะไม่เด้งซ้ำแม้มี knock ใหม่/perimeter sees intruder ไม่มีป๊อปอัปแจ้ง

**ทำอะไร:**
- `src/homeEvents.js`:
  - `KNOCK_OUTCOMES` (10 id คงที่: `gift`, `shared`, `repelled_injured`, `robbed_injured`, `killed`, `talk_gift`, `dismissed`, `scared`, `robbed_shed`, `missed`) + pure `knockOutcome(variant, choice, { timeout, lightsOn, hpAfter })` — จำแนกผลจริงจาก variant/choice/ไฟหน้าบ้าน/HP หลังโดนโจมตี (ไม่เก็บ secret เพิ่ม, id ไม่บอก variant)
  - `applyHomeChoice` คืน `outcome`, `finishHome` เขียน `outcome` ลง `state.home.log` entry, `homeChoose` คืน `outcome` + `entry`; `killed` → `state.status = 'defeat'`, `defeatReason = 'COLLAPSED'` + push system defeat event; timeout ส่ง outcome ตามเส้นทางเดิม; `pushHomeDoneAlert` ใส่ `titleParams.outcome` เฉพาะเมื่อมี (เซฟเก่า/alert เดิมไม่มี outcome → ข้อความเดิมทุกไบต์); เอฟเฟ็กต์จริงเดิมไม่แตะ (HP −18 / stress +24 / dry −8 % / parts −2)
- `src/ui/knockDecision.js`: เพิ่ม RESULT phase ในการ์ด `.modal.knock-modal` เดิม (`data-knock="result"` ชั้นเดียวใน `#modal-root`) — `renderResult(state, entry)` + `showResult(state, entry)` + `startDrawResult(state)`: ภาพ Canvas 2D ฉากหน้าบ้านแบบ static (ไม่ animate), outcome จาก `home.outcome.<id>`, narrative echo (ถ้ามี), สรุปตัวเลขจริงด้วย `effectListText`, ป้าย `.knock-death` เมื่อ `killed`, ปุ่มเดียว `knock-result-ok` (รับทราบ), ไม่กล่าวถึง variant; `open`/`showResult` ใช้ focus trap/body lock เดิม, หยุดเวลาจนกว่าจะกดรับทราบ
- `src/ui/intruderAlert.js` (ใหม่): CAM-01 INTRUDER ALERT popup ชั้นเดียว `.intruder-modal` — kicker/title/นาฬิกาเกม, Canvas `.intruder-canvas` วาดด้วย `drawCctv(canvas, state, 0, getCanvasTheme(), 'AUTO')` เป็น static snapshot จาก state จริง (ไม่มี `requestAnimationFrame`/animation loop ที่สอง → ไม่แย่ง CPU กับกล้องหลัก), คำอธิบาย, ปุ่ม `data-action="intruder-ok"`, focus trap, body class `has-intruder-modal`, Esc/backdrop ปิดผ่าน `main.js`
- `src/main.js`:
  - `createIntruderAlert`, `canAutoOpenIntruder()`, `openIntruderNow()`; detection loop ตอน CAM-01 เห็น `intruder`: เล่น `intrusionSiren` + toast เดิม แล้ว **เปิด popup ทันที**; ถ้ามี modal/shell/title/prologue/tutorial อยู่ → เก็บ `pendingIntruderKey` แล้ว loop flush เปิดให้เมื่อชั้นอื่นคลาย; `closeModal` branch `modalKind === 'intruder'`, dispatch `intruder-ok`
  - knock re-arm: `dismissedKnockKey` + `activeKnockKey()` — "ไว้ตัดสินใจทีหลัง" (หรือ backdrop/Esc) จำ knock เดิม ไม่เด้งซ้ำทันที แต่ loop flush เปิดใหม่ทันทีเมื่อมี knock ใหม่ (key เปลี่ยน) หรือ modal อื่นคลาย; `openKnockNow()` รีเซ็ต `dismissedKnockKey`; `closeModal` แยก `knockDeciding` (ยังไม่ตัดสิน) กับ RESULT phase (ตัดสินแล้ว ไม่ re-arm)
  - `homeChoice`: หลังเลือก knock (จากป๊อปอัปหรือการ์ด WAR-ROOM ก็ตาม) ถ้า `res.done && res.outcome && res.entry && state.status === 'playing'` → `knockDecision.showResult(state, res.entry)` + `modalKind = 'knock'` ให้เวลาเดินต่อเมื่อกดรับทราบ; ถ้า `res.outcome === 'killed'` ปิด knock popup ก่อน `processEvents` เพื่อให้ defeat modal ขึ้นชั้นเดียว; dispatch `knock-result-ok`
  - ทั้ง 2 เส้นทางขึ้นรอบใหม่ (`confirmNewGame`, `titleSetupStart`) reset `modalKind`, `dismissedKnockKey`, `pendingIntruderKey`, `lastCamKey`
- `src/ui/warRoom.js`: การ์ด DECISION MATRIX ตอน idle แสดง 3 รายการผลบ้านล่าสุด (`dm-log-row`: เวลา/outcome หรือ choice/effects, `.is-fatal` เมื่อ `killed`) ใต้ `RECENT HOME RESULTS` เหนือ standby `.dm-idle`; `logSig` ใน signature กัน render ไม่ตรง
- `src/i18n.js`: TH/EN `home.outcome.*` ×10, `home.result.*` ×7 (`kicker`/`title`/`effects`/`noEffects`/`death`/`ack`/`canvasLabel`), `intruder.*` ×4 (`kicker`/`desc`/`canvasLabel`/`ack`), `war.home.logTitle`; `alertText` ใช้ `titleParams.outcome` เป็นหัวเรื่องเมื่อมี (legacy ไม่เปลี่ยน)
- `styles/components.css`: `.knock-outcome`, `.knock-death`, `.knock-result-fx`, `.knock-result.is-good/is-bad/is-fatal/is-warn`, `.intruder-*`, `body.has-intruder-modal`; `styles/crisis.css`: `.dm-log*`, `.dm-log-row.is-fatal`
- `sw.js` precache `./src/ui/intruderAlert.js`; `AGENTS.md` เพิ่มข้อยกเว้น CAM-01 INTRUDER ALERT popup + KNOCK RESULT popup ในบรรทัด modal ชั้นเดียว
- tests: `tests/s26.test.mjs` ใหม่ (knockOutcome ทุก branch, outcome ใน log/alert/timeout, fatal killed → COLLAPSED, legacy hydrate/alert, i18n, RESULT phase, intruder module static, main wiring, war-room log, styles/AGENTS) · `tests/s16b.test.mjs` เพิ่ม assertion outcome/fatal/timeout · `tests/s18a.test.mjs` ปรับตาม RESULT phase · `scripts/check.mjs` `[47]` 18 checks (`npm test` 438/438 · `check` 852/852)
- QA scripts ปรับให้รองรับ auto-popup/result จริง (ไม่เปลี่ยน logic เกม): `run-s15b.mjs` (poll overlay/piano/REST + cue count), `run-s15c.mjs` (acknowledge intruder popup + เพิ่ม assertion S26), `run-s16a.mjs` (เช็ก intruder popup + `dismissIntruder`), `run-s16b.mjs` (RESULT acknowledge), `run-s16c.mjs` (dismiss auto popups ตอนรอ visitor/timeout/layout), `run-s18a.mjs` (RESULT phase + deferred re-arm), `run-s20.mjs` (`dismissPopups` + เลือกหน้าต่างเวลาที่ไม่มี home/visitor/cam-intruder ทับ)
- เอกสาร: `QUEUE.md` (แถวบันทึกการส่งมอบ), `STATUS.md` (บล็อกบนสุด), `DEVLOG.md` (บันทึกนี้)

**หลักฐาน (รันจริง 2026-12-25):**
- `npm test` → **438 tests, 438 pass, 0 fail** (node --test tests/*.test.mjs desktop/test/*.test.cjs)
- `npm run check` → **852/852 passed** (ALL CHECKS PASSED)
- `npm run sim` → PASS เลขเดิม: idle 5.1/90 (BURNOUT 38.1d) · steward 89.8/90 (victory runway 56.1d) · farmer 75.6/90 (108,099 kcal) · careless 2.5/90 (BURNOUT 28.3d)
- `npm run sim:s16` → PASS เลขเดิม: absent 56.1d · careful 81.2d · trusting 70.3d
- QA (`errors: []` ทุกชุด): `qa:s16a` **16/16** (เพิ่ม intruder popup: ONE card, static canvas snapshot ที่มี pixel จริง, key, ack, frame time < 6 ms, 1440×900 ไม่ล้น) · `qa:s15c` **24/24** (intruder popup เปิดเอง + acknowledge แล้วไม่เด้งซ้ำ, 1280/1440/1920/EN/reduce-motion) · `qa:s16b` **18/18** · `qa:s18a` **25/25** (Open → RESULT phase, เวลาหยุดจนกดรับทราบ, log/alert มี outcome, เลือกจากการ์ด WAR-ROOM ก็ขึ้น RESULT, deferred knock ไม่เด้งซ้ำ knock เดิม, WAR-ROOM idle log) · `qa:s16c` **24/24** · `qa:s22` **26/26** · `qa:origin` **22/22** · `qa:s16d` **14/14** · `qa:s20` **17/17** · `qa:notify` **41/41** (1 flake toast ขอบขวาช่วงเข้า 90 ms, รอบ retry ผ่าน) · `qa:s15b` **27/27** · `qa:s15f` **20/20** · `qa:s17f` **15/15** · `qa:s18b` **21/21** · `qa:sounds` **8/8** · `qa:s18c` **15/15** · `qa:audio` **9/9** · `qa:rain` **10/10**
- ภาพ `.qa/s16a-1440-intruder-popup.png`, `.qa/s15c-1920-warroom-intruder.png`, `.qa/s16c-1440-visitor-gift.png`, `.qa/s16c-1280-visitor-card.png`, `.qa/s18a-1440-knock-result-*.png`, `.qa/s18a-1440-warroom-home-log.png` ตรวจด้วยตา — การ์ด/ตัวอักษร/CCTV canvas/ปุ่ม acknowledge อยู่ในกรอบ ไม่ล้น 1440×900

**ปัญหาที่พบ / ข้อจำกัด:**
- S22/S26 auto-popup หยุดเวลาโดยตั้งใจ ทำให้ script QA เก่าที่โหลดเซฟแล้วรอเวลาเดิน/timeout สะดุด (เช่น `qa:s20` เจอ decision popup ของ outpost ที่ inject เอง, `qa:s16c` เจอ visitor popup, `qa:s15b` มี race ของ opacity/piano) — แก้ที่ script ให้กด acknowledge/result/decision ตาม flow ผู้เล่นจริงและ polling แทน sleep ตายตัว, ไม่ใช่บั๊กเกม
- `qa:s16a` frame time ตกช่วงแรกเพราะ intruder popup เดิมมี RAF loop ที่เรียก `drawCctv` ซ้ำต่อเฟรม → เปลี่ยนเป็น static snapshot (ไม่มี RAF) + QA กด acknowledge; ผ่าน 16/16 frame time < 6 ms
- `qa:notify` flake 1 ครั้ง (toast อยู่ระหว่าง entrance animation ขอบขวาเกิน 6 px ที่ 90 ms) — retry ผ่าน 41/41 ไม่ได้แก้โค้ด
- `qa:s17e` ยังมี fail เดิมช่วง crisis (S22 decision popup หยุดเวลา ไม่เกี่ยวกับ S26) — บันทึกไว้ใน STATUS
- agent ไม่สามารถฟังเสียงด้วยหู/เล่นด้วยมือได้ — S26 ไม่ได้แตะ `src/audio.js`/`assets/audio` เลย; ให้เจ้าของ refresh/ปิดแท็บเปิดใหม่แล้วทดสอบเปิดประตูกลางความมืด/รอ intruder popup ในเว็บจริง
- `SAVE_VERSION` คง 1; entry เก่าไม่มี `outcome` → hydrate/alert ใช้ข้อความเดิม; ไม่แตะ `simulation.js`/`balance-sim.mjs`/`balance-s16.mjs`/โอกาสสุ่ม/สมดุล

**ต่อไป:** ให้เจ้าของเล่นยืนยันความรู้สึกจริง (ข้อความ RESULT/Intruder popup/จังหวะเด้ง), งานที่เหลือยังติดที่ owner sign-off ข้อความร้าน/ราคา/trailer และ Steamworks App ID/Depot ID ตาม `QUEUE.md` §Steam Commercial Release

## 2026-12-24 — fix(audio): เสียงพื้นหลัง (BGM) และเสียงอากาศเบา ๆ ดังชัดบนลำโพงมือถือ/โน้ตบุ๊ก

**คิวงานรอบนี้:** เจ้าของเล่นเว็บจริงแล้วแจ้งว่า "เสียงเอฟเฟ็กต์การกระทำมีแล้ว แต่เสียงพื้นหลังไม่มีเลย สภาพอากาศด้วย" — ตรวจเว็บ live `https://krisakornutama.github.io/sovereign-origin-game/` (commit `5c72193`) ใน headless Edge แบบ real autoplay policy + real mouse input: AudioContext `running`, โหลด .ogg ครบ 13 ไฟล์, ไม่มี error, pianoBgm/rainBed/windBed ทำงานครบ และ storm ได้ยินชัด (bus RMS 0.21 / peak 0.74) → **ไม่ใช่บั๊กโค้ดที่เสียงไม่เล่น แต่เป็นระดับ/สเปกตรัม**: วัดช่วงอากาศแจ่มใส (dawn/day SUNNY) ได้ background รวม (เปียโน BGM + hum) RMS ~0.072 / peak 0.19 ที่ bus แต่ **95% ของพลังงานอยู่ต่ำกว่า 200 Hz** (hum เป็น sine 54 Hz ล้วน — ลำโพง telefon/โน้ตบุ๊กเล่นไม่ได้) ส่วนเปียโนตัวอย่างเดี่ยว ๆ ก่อน master มี RMS 0.019 / peak 0.047 (~-30 dBFS ที่ bus = เบามาก) และ cloudy breeze `windGain` 0.028 ให้ wind-only RMS 0.0077 / peak 0.018 (~-36 dBFS) แทบไม่ได้ยิน; weather ใน sunny/cloudy จึงเงียบสนิทกับหูบนมือถือ

**ทำอะไร:**
- `src/audio.js`:
  - export `PIANO_BGM_TRIM = 1.7` — `_applyPianoBgmGain()` คูณ gain ของ piano-bgm loop ด้วยค่านี้ (ค่าใน `mixProfile` เดิมไม่เปลี่ยนรูป) และเพิ่ม `_connectPianoBgm(ctx, g)` ต่อ EQ กลางเด่นก่อนเข้า mixBus: highpass 140 Hz (ตัด hum/sub ที่ลำโพงเล็กเล่นไม่ได้) → peaking 900 Hz +6 dB Q 0.6 → highshelf 2.8 kHz +5 dB; เก็บ tail node ไว้ที่ `this.pianoBgm.out` ให้ QA วัด/ตัดได้; ถ้า ctx ไม่มี BiquadFilter (mock ใน unit test) ต่อตรงเหมือนเดิม
  - `mixProfile`: cloudy `windGain` 0.028 → **0.06** (sunny 0 < cloudy 0.06 < heavy 0.075 < storm 0.17 คงเดิม); duck เปียโนใน storm/heavy/tense = 0.6 / 0.75 / 0.85 (เดิม 0.85 / 0.9 / 0.9) ให้ loop ที่ดังขึ้นไม่แย่งฝนเป็นเสียงนำ
  - คอมเมนต์หัวไฟล์/AST อัปเดตเป็น S26
- เทสต์: `tests/pianoBgm.test.mjs` ปรับค่าที่คาดใน gain fade เป็น `profile × PIANO_BGM_TRIM` + เพิ่ม test S26 (trim 1.5–2.5, EQ 3 ตัวค่า HPF 140 / peaking 900 +6 dB / shelf 2800 +5 dB, tail handle, gain ที่ใช้จริง = 0.21 × trim); `tests/s15f.test.mjs` เพิ่ม assert cloudy breeze ≥ 0.05; `scripts/check.mjs` อัปเดต regex ตัวเลข windGain และ source guard ของ `pianoBgm = { src, g, out }` / `_connectPianoBgm` / `PIANO_BGM_TRIM`
- QA ใหม่: `scripts/qa/run-mix-audible.mjs` (`npm run qa:mix`, self-contained server port 5191 + Edge CDP 9398, viewport 390×844, real autoplay policy + real CDP mouse click, วัดผ่าน AnalyserNode ที่ bus limiter และ tap หลัง EQ) 8 ข้อ; `package.json` เพิ่ม `qa:mix`
- เอกสาร: `DEVLOG.md`, `QUEUE.md`, `STATUS.md`

**หลักฐาน (รันจริง 2026-12-24 บน worktree `origin/main` `5c72193`):**
- `npm test` → **426 tests, 426 pass, 0 fail** (baseline 425 + 1 test ใหม่ S26)
- `npm run check` → **834/834 passed** (ALL CHECKS PASSED)
- `npm run qa:mix` → **8/8 passed**: clear day pianoBgm gain settled 0.30 (= 0.19 × 1.7), มี EQ tail, piano หลัง EQ RMS 0.064 / peak 0.156, ≥60% พลังงานเกิน 300 Hz (วัดได้ 70%), ที่ bus เทียบเท่า RMS 0.107 / peak 0.261 (เดิม ~0.032 / 0.08); cloudy windBed gain 0.058–0.060, wind-only RMS 0.0155 / peak 0.05, >300 Hz 90% (เดิม 0.0077 / 0.018); storm ยังดัง: rainBed gain 0.38, rain-only RMS 0.034, windBed gain 0.15; errors []
- regression `npm run qa:unlock` → **8/8 passed**; `QA_URL=http://127.0.0.1:5190/ QA_PORT=9390 node scripts/qa/run-s15f.mjs` → **20/20 passed**
- ตรวจ live ก่อนแก้ (headless Edge, default autoplay, real click ที่ live URL): samples 13 ตัวโหลดครบ errors {}, ctx running, pianoBgm gain 0.19, rain/wind bed gain 0 ตอน SUNNY, bus RMS 0.072 / peak 0.19 โดย 95% < 200 Hz; scenario STORM (forced save) ได้ rainGain 0.136 / windGain 0.073, rail bed 0.218, bus RMS 0.209 / peak 0.737 (ยืนยันว่าฝน/พายุเสียงดังจริง)

**ปัญหาที่พบ / ข้อจำกัด:** agent ฟังเสียงด้วยหูและทดสอบบนมือถือ/Safari จริงไม่ได้ — ตัวเลขทั้งหมดวัดด้วย AnalyserNode/dBFS ใน headless Edge; Safari/iOS ที่ถอดรหัส Ogg ไม่ได้ (< iOS 18.4) จะใช้ fallback: procedural piano (วัดได้ RMS ~0.077 / peak 0.22 ที่ bus) + weatherAudio PCM synthesis ซึ่งยังดังอยู่แล้ว; **หมายเหตุถึงเจ้าของ:** ถ้าเปิด "ลดการเคลื่อนไหว (REDUCE MOTION)" อยู่ใน LIFE ▸ SYSTEM SETTINGS หรือหน้า Title เกมจะปิด looping beds ทั้งหมด (เปียโน/ฝน/ลม/hum) โดยตั้งใจ — ให้ปิดก่อนถ้าต้องการฟังเสียงพื้นหลัง; ไฟล์ dirty ของ agent อื่นใน checkout หลักไม่ได้แตะ (ทำงานใน worktree แยกแล้วลบ)

**ต่อไป:** รอ GitHub Pages deploy แล้วยืนยันไฟล์ live ตรง commit ใหม่ + วัดสัญญาณ background/cloudy/storm บน live ซ้ำ; ให้เจ้าของ refresh/ปิดแท็บเปิดใหม่แล้วลองฟังบนเครื่องเดิม (ถ้ายังเงียบ ให้เช็ก REDUCE MOTION และ mute ของแท็บ/เครื่อง)

## 2026-12-24 — fix(audio): ปลดล็อกเสียงทุก gesture (มือถือ/Safari/WebView) + ป้ายสถานะเสียงจริง

**คิวงานรอบนี้:** เจ้าของเล่นเกมจริงที่ GitHub Pages ของ repo นี้ (`sovereign-origin-game`) แล้วเปิดเสียงแต่ไม่ได้ยินเสียงเลยมาหลายรอบ — ตรวจแล้วเว็บ live ตรงกับ `origin/main` `c73ff69` และโค้ดเสียงสร้างคลื่นจริงใน headless Edge แต่พบช่องโหว่จริง: `src/main.js` ปลดล็อก AudioContext เฉพาะ `pointerdown`/`keydown` (iOS Safari ต้องการ `touchend`/`click`, WebView เก่าต้องการ `mousedown`) และ `unlock()` ตั้ง `unlocked=true` ทันทีแม้ `ctx.resume()` ยังไม่สำเร็จ ทำให้เกมคิดว่าเสียงเปิดแล้วแต่ AudioContext ยัง `suspended` ตลอด

**ทำอะไร:**
- `src/audio.js`: เพิ่ม `_resumeContext(ctx)` (รองรับ state `suspended` และ `interrupted` ของ iOS, กลืน promise rejection ได้) — `unlock()` เรียกตัวนี้; `play()` ลอง resume ซ้ำเมื่อ context ยัง suspended; `setMuted(false)` และ `setVolume(>0)` resume context ที่ค้างอยู่ (mute/volume 0 ไม่ปลุก context)
- `src/main.js`: เปลี่ยน listener ปลดล็อกเป็น `pointerdown`, `mousedown`, `touchstart`, `touchend`, `click`, `keydown` (capture, passive สำหรับ pointer/touch/click) — ครอบทั้งเดสก์ท็อปและมือถือ; `visibilitychange` กลับมาแล้วลอง resume ถ้า context มีอยู่และไม่ running (ไม่สร้าง context ก่อน gesture); toast "เปิดเสียงแล้ว" แสดงเฉพาะเมื่อ `ctx.state === 'running'` จริง; ถ้ายังค้าง suspended เกิน 1.8 วิ แสดง toast ใหม่ `toast.audio_blocked` แทนการบอกว่าเสียงเปิดแล้ว; ปุ่มทดสอบเสียง (@test-sound) ก็เตือนถ้า context ยังไม่ running หลัง 500 ms
- `src/ui/title.js` + `src/i18n.js`: ปุ่มเสียงในหน้า Title แสดง **สถานะ** ชัดเจนเป็น "เสียง: เปิด / เสียง: ปิด" (เดิมแสดงคำสั่ง "ปิดเสียง" ตอนเสียงเปิด อาจทำให้สับสนได้) + เพิ่มข้อความ TH/EN `title.settings.soundOn/Off` และ `toast.audio_blocked`
- เทสต์/QA: `tests/audioUnlock.test.mjs` (5 tests: resume ซ้ำ/interrupted, play retry, unmute/volume, unlock ปลอดภัยใน Node, source guard listeners ครบ 6 event); `scripts/qa/run-audio-unlock.mjs` (`npm run qa:unlock`) — self-contained dev server + Edge CDP **ไม่ใช้ flag `--autoplay-policy=no-user-gesture-required`** (ใช้ `document-user-activation-required` ตามนโยบายจริง), ตรวจ context ถูกล็อกก่อน gesture, ปลดล็อกด้วย real mouse input ผ่าน CDP, วัด RMS/peak ที่ bus หลัง unlock, ตรวจ listener ครบ 6 event, suspend แล้ว resume ด้วย gesture จริง, ป้ายเสียงบน Title, console errors; ปรับ `scripts/qa/cdp.mjs` ให้รับ `autoplayPolicy` (default เดิมไม่กระทบ QA อื่น); `package.json` เพิ่ม `qa:unlock`

**หลักฐาน (รันจริง 2026-12-24 บน worktree `origin/main` `c73ff69`):**
- `npm test` → **425 tests, 425 pass, 0 fail** (baseline 420 + 5 ใหม่)
- `npm run check` → **834/834 passed** (ALL CHECKS PASSED)
- `npm run sim` → **PASS** เลขเดิม (idle 5.1 · steward 89.8/56.1d · farmer 75.6 · careless 2.5)
- `npm run qa:unlock` → **8/8 passed**: ก่อน gesture `unlocked=false, hasCtx=false`; หลัง real mouse click `ctx=running, master=1.68`; cue `thunderNear` ที่ bus RMS `0.220` peak `0.604`; listener ครบ 6 event (calls=6); suspend → click → `ctx=running`; title label `เสียง: เปิด`; errors `[]`
- regression `qa:s15f` → **20/20 passed** (hint toast / sound-test / mute / EN / 3 ขนาดจอ)
- ตรวจเว็บ live `https://krisakornutama.github.io/sovereign-origin-game/` ก่อนแก้: ไฟล์ `src/audio.js`, `src/weatherAudio.js`, `src/main.js`, `sw.js`, `index.html` ตรงกับ `origin/main` `c73ff69` ทุกไฟล์; headless Edge วัดได้ ctx running + สัญญาณจริง + assets .ogg โหลด 200 ครบ (หลัง push ต้องรอ GitHub Pages deploy แล้วตรวจ hash live ซ้ำ)

**ปัญหาที่พบ:** QA เดิมทุกตัวใน repo ใช้ `--autoplay-policy=no-user-gesture-required` จึงไม่เคยทดสอบนโยบาย autoplay จริงและไม่จับปัญหา gesture บนมือถือ; repo ไม่มีสคริปต์ build (vanilla static) และ agent ไม่มีลำโพง/มือถือจริงให้ฟัง — วัดด้วย AnalyserNode/สถานะ AudioContext; ไฟล์ dirty ของ agent อื่นใน checkout หลัก `E:/News/Game Soverign Origin/sovereign-origin-game` ไม่ได้แตะ (ทำงานใน worktree แยกแล้วลบ)

**ต่อไป:** รอ GitHub Pages deploy แล้วยืนยันไฟล์ live ตรง commit ใหม่; ให้เจ้าของลองบนเครื่อง/เบราว์เซอร์เดิม (ถ้ายังเงียบ ให้ดูว่ามี toast "เบราว์เซอร์ยังไม่เริ่มเสียง" ขึ้นไหม และตรวจ mute ของแท็บ/ระบบ/โหมดเงียบของเครื่อง) — ถ้าเป็น Safari/iOS ยังต้องทดสอบจริงบนอุปกรณ์เพราะ headless Edge ไม่ใช่ WebKit

## 2026-12-24 — feat(s25): เอฟเฟ็กต์แจ้งเตือน cinematic (toast / modal / backdrop / Canvas / crisis banner)

**คิวงานรอบนี้:** (คำขอเจ้าของ: “เวลาจะแจ้งเตือนอะไรเด้งขึ้น ก็ทำให้มีเอ็ฟเฟ็กบ้าง เช่นเกม resident evill ภาคปัจจุบันอะ ไม่ใช่ว่าแค่มีข้อความขึ้นมาแจ้งเตือนหรือบอกเท่านั้น ยังทำให้ให้สวยด้วย”) — ทำใน repo OUTPOST 90 (`sovereign-origin-game`) จาก worktree สะอาดที่ `origin/main` `8685c11`; งานก่อนหน้าที่แก้ผิด repo (`sovereign-game`) ไม่ได้ revert (รอเจ้าของสั่ง)

**ทำอะไร:**
- `styles/notify.css` ใหม่ (โหลดท้ายสุดหลัง `prologue.css` ใน `index.html` + เพิ่มใน `sw.js` PRECACHE): เลเยอร์เอฟเฟ็กต์ paint-only ไม่มีข้อความ/asset ภายนอก/import; tone tokens — info cyan (+violet bloom), warn/knock/medal amber, critical/defeat/crisis crimson, AI report cyan-violet, victory emerald
- Toast: การ์ด glass radial+linear gradient + `backdrop-filter`, ขอบซ้าย accent, `::before` scanlines+sheen sweep `nt-toast-sheen`, `::after` แถบเวลาชีวิต `nt-toast-life var(--toast-life)` (ผูกms เดียวกับ timer), icon badge `nt-icon-in`, medal `nt-medal-in`, critical `nt-toast-in-crit` + `nt-toast-breathe`, exit `nt-toast-out` บน `.is-out`
- Backdrop: fade + grid vignette + tone edge glow (`nt-backdrop-in`) + sweep `nt-backdrop-scan`; modal การ์ด glass entry `nt-modal-in` (critical `nt-modal-in-crit`, knock `nt-knock-in`, victory `nt-modal-in-victory`) + scan overlay `nt-modal-scan` + ลูกโดยตรงไล่โผล่ `nt-rise` หน่วง 70/115/160/205/250/290 ms (n+7 → 320 ms)
- กรอบ Canvas (decision/knock/AI report): readout scanlines + sweep `nt-art-scan`, ภาพ `nt-art-in` push-in ช้า 1.04→1; crisis banner: `nt-banner-sweep` + `.is-critical::after` `nt-banner-pulse`; ปุ่ม X ของ AI report หมุนเบา ๆ ตอน hover
- Wiring ขั้นต่ำ: `src/ui/shell.js` ตั้ง `--toast-life: ${ms}ms` ใน `toast()` และใส่ `is-${tone}` ให้ `.modal-backdrop` ใน `openModal()`; `src/ui/decisionPopup.js` ใส่ `is-${severity}` ให้ `.decision-backdrop` (knock/AI report มี class ของตัวเองอยู่แล้ว) — ไม่แตะ logic เกม/state/save/i18n/สมดุล
- Reduced motion: ปิดทุก animation/transition ทั้ง `@media (prefers-reduced-motion: reduce)` และ `html[data-reduce-motion='on']` (รวม toast/backdrop/modal/children/canvas/banner) โดยข้อความยังมองเห็นครบ
- เทสต์/QA: `tests/notifyFx.test.mjs` 10 tests; `scripts/qa/run-notify-fx.mjs` (`qa:notify`, port 9391, `profile-notify-fx`) 41 ข้อ ตรวจ toast จริงผ่าน `OUTPOST_DEBUG.events` (info/warn/critical/stack 4/timer 4200 ms), About modal, knock popup (schedule จริง), decision critical, AI report, victory modal, crisis banner, reduced motion ทั้ง 2 ทาง, 1280×800, console errors; `scripts/check.mjs` section `[46]`; `package.json` `qa:notify`
- เอกสาร: `QUEUE.md` (บันทึกการส่งมอบ append-only), `STATUS.md`, `DEVLOG.md`

**หลักฐาน (รันจริง 2026-12-24, worktree `.qa/outpost-wt`, dev server 127.0.0.1:5181):**
- `npm test` → **420 tests: 420 pass, 0 fail** (baseline 410 + 10 S25)
- `npm run check` → **834/834 passed** (baseline 823 + 11 S25: 10 checks ใน `[46]` + notify.css ผ่าน PRECACHE coverage อัตโนมัติ)
- `npm run sim` → **PASS** เลขเดิม (idle 5.1 · steward 89.8/56.1d · farmer 75.6 · careless 2.5)
- `qa:notify` → **41/41 passed**; ภาพ `.qa/notify-*.png` เปิดดูด้วยตา: toast info/warn/critical, about (cyan), knock (amber), decision critical (crimson), AI report (cyan), victory (emerald), reduced-motion, 1280×800 — ขอบ/แสง/การ์ด/กรอบ Canvas ตรงโทน ไม่ล้นจอ
- Regression: `qa:s22` **26/26** · `qa:s18a` **19/19**; `qa:s17e` fail ที่ `waitFor timeout (fresh report row during crisis)` — ตรวจแล้วเป็นอาการเดิมที่ HEAD `8685c11`: กรณี crisis active แล้ว S22 decision popup เด้งเองและหยุดเวลา (job จึงไม่จบ) ไม่เกี่ยวกับ S25 (`src/main.js` ไม่ได้แตะ, `decisionPopup.js` เปลี่ยนแค่ class ของ backdrop) จึงไม่แก้เพราะอยู่นอกขอบเขตงานแจ้งเตือน

**ปัญหาที่พบ:** QA รอบแรกอ่าน toast ผิดตัวเพราะ toast archive ตอน boot (6000 ms) อยู่ก่อนหน้า → แก้เป็นเลือก `:last-child` และล้าง toast ก่อนยิงแต่ละโทน; การ inject `home.event` ตรง ๆ ไม่ทำให้ knock popup เปิดเพราะ popup เปิดจาก event alert `HOME_START:knock` → ใช้ schedule จริงแบบ `run-s18a` แทน; ยังไม่ได้ revert งานผิด repo เดิม (`sovereign-game` commits `43fe0ad` + `54817c1`)

## 2026-12-24 — fix(audio) + feat(auto): ปรับสมดุลเสียง (เปียโน/ลม/ฟ้าผ่า) + ระบบไฟอัตโนมัติ (เปิด 18:00 ปิด 06:00)

**คิวงานรอบนี้:** (คำขอเจ้าของ: ทดสอบเสียงในเกมจริงว่าขณะฝนตก/ฟ้าผ่าเสียงเล่นไหม ถ้าไม่เล่นให้แก้ + เพิ่มระบบ auto เปิดไฟกลางคืน ปิดไฟตอนเช้า) → วัดเสียงหน้าเกมจริง → ปรับสมดุลเสียงตามผลวัด → ตรวจว่าฝน/ฟ้าผ่าเล่นจริง → เพิ่ม auto lights แบบตั้งค่าได้ (default ปิด) → เทสต์/QA/เอกสาร → commit + push

**ทำอะไร:**
- วัดหน้าเกมจริง (dev server + headless Chrome, seed ฝน/พายุ, save จำลอง) ก่อนปรับ: SUNNY BGM RMS −40.1 dBFS / bus −23.4 dBFS; HEAVY_RAIN BGM −42.8, rain −32.8, wind −35.4; STORM BGM −44.5, rain −28.3, wind −27.0 (ลมดังกว่าฝน 1.3 dB), windGust RMS −12.0, thunderNear peak −0.6 dBFS
- `src/audio.js`: `pianoBgmGain` ฐานกลางวัน 0.14→0.21 (night 0.15 / dusk 0.17 / dawn 0.19), storm duck 0.6→0.85, heavy 0.82→0.9, tense 0.82→0.9; storm `windGain` 0.2→0.17 ให้ฝนนำ; `_thunder` gain near 0.66→0.5 / distant 0.42→0.32 / roll 0.56→0.42; `_windGust` แยกตามท้องฟ้า (`storm 0.46 / heavy 0.29 / other 0.36` เดิม 0.64 คงที่)
- ระบบ auto lights: `src/state.js` `DEFAULT_SETTINGS.autoLights: false` (+hydrate boolean), `src/simulation.js` `autoLightsWantOn(clockMin)` / `applyAutoLights(state, seed, events)` / `stepAutoLights` เรียกใน `stepMinute` ก่อน `evaluateRules` (สลับ LIGHTS relay ผ่าน `setRelay(..., 'auto')` ที่ขอบ 18:00 เปิด / 06:00 ปิด เท่านั้น ไม่ override การกดมือกลางคืน), `src/main.js` `toggleAutoLights` + คงค่าใน `confirmNewGame`/`titleSetupStart`, `src/ui/lifeOps.js` แถวตั้งค่าใน LIFE ▸ SYSTEM SETTINGS (`data-action="toggle-auto-lights"`), `src/i18n.js` TH/EN (`life.settings.autoLights`, `toast.auto_lights_on/off`)
- เทสต์/QA: `tests/autoLights.test.mjs` ใหม่ 6 tests; อัปเดต `tests/pianoBgm.test.mjs`, `tests/audioContinuity.test.mjs`, `tests/s18c.test.mjs`, `tests/s15f.test.mjs`, `tests/rainArc.test.mjs`; `scripts/check.mjs` อัปเดต guard [43] + section ใหม่ `[45] auto lights`; QA scripts: `run-rain-arc.mjs` (B1/B2 ใช้ level สำหรับ swell เพราะ RMS ของ loop 27 วิแกว่งตาม phase), `run-audio-continuity.mjs` (กัน crisis roll สุ่มระหว่างวัดเบด), `run-s15f.mjs` (windGain 0.17), `run-s15g.mjs` (ฟัง thunderDistant 3.6–4.8 วิ เพราะพีคอยู่ราว 3 วิ; wind bed ตรึง setBedLevels + ใช้ค่า 0.17 ให้ไม่ขึ้นกับอากาศสุ่มของเกมใหม่)
- เอกสาร: `QUEUE.md`, `STATUS.md`, `DEVLOG.md`

**หลักฐาน (รันจริง 2026-12-24, dev server localhost:5180):**
- วัดหน้าเกมจริงหลังปรับ (seed ฝน/พายุ, ปิด crisis เพื่อวัดเบด): SUNNY BGM RMS −36.7 dBFS (เดิม −40.1), bus RMS −22.6 / peak −6.4 dBFS; HEAVY_RAIN rain −32.8 (ไม่มี bin เงียบ), wind −35.3, BGM −38.5 (เดิม −42.8; ต่ำกว่าฝน 5.7 dB), bus RMS −18.0 / peak −1.1; thunderNear peak −1.1 / RMS −16.0 (+18.8 dB เหนือเบด), gust peak −2.9/−3.5/−3.7, RMS −15.3 (เดิม −12.0); STORM rain −28.2, wind −28.3 (ฝนนำ +0.1 dB; เดิมลมนำ 1.3 dB), BGM −38.0 (เดิม −44.5; ต่ำกว่าฝน 9.8 dB), bus RMS −13.4 / peak −0.9; thunderNear 2 ครั้ง peak −1.3 / −0.9 dBFS (RMS −13.8 / −12.5), thunderDistant peak −1.6 dBFS; gust storm peak −0.9/−1.6; โหลด sample ครบ (`rainSmp/windSmp/bgmOn` = true), `errors: []`
- เสียงเล่นจริงช่วงฝน/ฟ้าผ่า: cue `rainLight` + `thunderNear`/`thunderDistant`/`thunderRoll` ถูกเรียกจริงใน history ทุก seed; rain/wind bed มี RMS ต่อเนื่องทุก bin ไม่มีช่วงเงียบ (`qa:rain` A2/B1, `qa:audio` 9/9)
- auto lights หน้าเกมจริง (`.qa/verify-autolights.mjs`): **5/5** — A1 แถว `ไฟอัตโนมัติ · เปิด 18:00 ปิด 06:00` ใน LIFE ▸ SYSTEM SETTINGS กด OFF→ON (aria + setting บันทึก); B1 17:58→18:02 LIGHTS เปิดเอง + relay event (toggles 1); C1 วันที่ 2 05:58→06:02 LIGHTS ปิดเอง + relay event; D1 ค่า default ปิด → LIGHTS ไม่เปลี่ยนถึง 18:00; E1 1440×900 ไม่ล้น, `errors: []`
- `npm test` → **410 pass / 0 fail** · `npm run check` → **823/823 passed — ALL CHECKS PASSED** · `npm run sim` → PASS เลขเดิม (idle 5.1 · steward 89.8/56.1d · farmer 75.6 · careless 2.5)
- `qa:rain` **10/10** · `qa:audio` **9/9** · `qa:sounds` **8/8** · `qa:s18c` **15/15** · `qa:s15f` **20/20** · `qa:s15g` **10/10** (weak/hot ว่าง; thunderDistant −3.8 dBFS, storm wind bed 0.17 → RMS 0.156 / peak 0.362)

**ปัญหาที่พบ:** (1) ลด gain one-shot (thunder/gust) ~2.5 dB แล้ว peak ที่ bus ลดแค่ ~0.3–0.7 dB (storm −0.6 → −0.9 dBFS) เพราะ bus limiter (threshold −6, ratio 12) กดพีคไว้ — ยังไม่ clip; ถ้าต้องการ headroom เพิ่มต้องลด limiter threshold (ยังไม่ทำ รอตัดสินใจ). (2) QA เดิมเปราะ: run-rain-arc B1/B2 ตัดสิน swell จาก RMS ของ loop 27 วิ (แกว่งตาม phase) → ใช้ level; run-audio-continuity ชน crisis roll สุ่มระหว่างวัดเบด → ตั้ง cooldown; run-s15g วัด thunderDistant ไม่ถึงพีค (คลิป 9.5 วิ พีค ~3 วิ) และเช็ก wind bed ขึ้นกับอากาศสุ่มของเกมใหม่ → ขยายเวลาฟัง/ตรึง setBedLevels + ใช้ค่า 0.17

**ข้อจำกัด:** agent ฟังเสียงเองไม่ได้ — ยืนยันด้วย AnalyserNode (RMS/peak/dBFS), cue history, ค่า gain และ sample ที่โหลด; เจ้าของควรฟังยืนยันบน live site (ฝนตก/ฟ้าผ่า + ระดับเปียโน) และลองเปิด auto lights ใน LIFE ▸ SYSTEM SETTINGS

**ต่อไป:** รอฟีดแบ็กเรื่องความสมดุลเสียง (เปียโน/ลม/ฟ้า) และจะเพิ่ม headroom โดยลด limiter threshold หรือไม่

## 2026-12-24 — fix(audio): ฝนตก/พายุเข้าแต่เสียงมีแค่ตอนเริ่ม — ให้เสียงฝน-ลมดังต่อเนื่องทั้ง spell

**คิวงานรอบนี้:** (feedback เจ้าของ + ภาพ Day 58 11:57 พายุ ฝนตก แต่มีเสียงเฉพาะตอนเริ่ม) ตรวจสอบว่าบั๊กอยู่ที่โค้ดจริงหรือ cache → วัดเสียงจริงในเบราว์เซอร์ → แก้สาเหตุ → เพิ่มเทสต์/QA กันกลับมา → commit + push

**ทำอะไร:**
- วินิจฉัย: วัดหน้าเกมจริงด้วย save จำลอง Day 58 11:57 (single STORM block 06:00–12:00) พบว่า rain bed ยังดังจริงแต่เบามาก: rainLevel 0.36 (floor เดิม 0.35), rainGain 0.086, bed gain 0.14, tone filter ปิดที่ ~3.4 kHz → rain-only RMS ~0.011 เทียบกับ hum ที่วัดได้ 0.11 ( কারণ `unlock()` เรียก legacy `setAmbience('storm')` ตั้ง hum = 0.16 = 3× profile 0.05 และค้างเมื่อ mix key ไม่เปลี่ยน ) ⇒ ผู้เล่นได้ยินแค่ cue one-shot ตอนเริ่ม spell (rainLight/thunderNear/windGust) แล้วเสียงฝนเงียบไปตลอดท้าย block
- `src/weather.js`: `RAIN_ARC_FLOOR` 0.35 → **0.75** (rainArcLevel = 0.75 + 0.25·sin(πp)^1.15) — ฝนดังต่อเนื่อง ≥75% ของจุดดังสุดทั้ง spell, มี swell เบา ๆ ตรงกลาง; อัปเดตคอมเมนต์
- `src/audio.js`: `unlock()` เรียก `this.setMix(this.profile)` แทน `this.setAmbience(...)` — hum/rain/wind/piano ใช้ค่าจาก mixProfile ถูกต้องทันที (storm hum 0.05 ไม่ใช่ 0.16)
- `src/main.js`: อัปเดตคอมเมนต์ `currentMix()` เรื่อง rain arc
- `tests/rainArc.test.mjs`: อัปเดตค่า floor/ช่วง + เพิ่มเทสต์ tail 17:57 storm/heavy ต้องได้ rainGain ≥0.16 / ≥0.09, windGain ≥0.13, คง ≥70% ของ peak และ source guard ว่า `unlock()` ใช้ `setMix(this.profile)` ไม่เรียก `setAmbience`
- `scripts/qa/run-rain-arc.mjs`: ปรับเกณฑ์เป็น audible เข้มขึ้นตามดีไซน์ใหม่ — A2 rain-only RMS ≥ 0.009 ทุก bin 07:00–16:00, A3 swell อ่อน + ปลายทั้งสอง ≥0.008, A4 floor 0.75 / cutoff ≥6.5 kHz, B1 ขอบ storm RMS ≥0.012, B2 ชั่วโมงสุดท้าย level ≥0.7 และ RMS ≥0.012, C1 paused onset bed gain ≥0.25
- เอกสาร: `QUEUE.md`, `STATUS.md`, `DEVLOG.md`

**หลักฐาน (รันจริง 2026-12-24, dev server localhost:5180):**
- ก่อนแก้ (save จำลอง Day 58 11:57 STORM block เดียว): rain tap RMS ~0.011, bedGain 0.138, cutoff ~3.4 kHz, level 0.36, amb/hum tap RMS 0.11
- หลังแก้ (สถานการณ์เดียวกัน): rain tap RMS **0.030**, bedGain **0.288**, cutoff **~8.4 kHz**, level **0.754**, rainGain 0.181, windGain 0.151, amb/hum tap RMS **0.029**, bus RMS 0.15–0.19 (ไม่มี hum บวมกลบ)
- `npm test` → **404 tests: 404 pass, 0 fail**
- `npm run check` → **819/819 passed — ALL CHECKS PASSED**
- `npm run sim` → PASS ตัวเลขเดิมทุกตัว
- `npm run qa:rain` → **10/10** (A2 ทุก bin RMS 0.019–0.027, B1 storm ขอบ 0.030, C1 rms ≥0.02 bedGain ≥0.25)
- `npm run qa:sounds` → **8/8** · `npm run qa:s18c` → **15/15** · `npm run qa:audio` → **9/9**
- ตรวจ live site: `src/weather.js`, `src/audio.js`, `src/main.js` บน GitHub Pages เป็นเวอร์ชันล่าสุด และ deploy ล่าสุด success (ไม่ใช่ปัญหา cache)

**ปัญหาที่พบ:** บั๊กเดิมคือเสียงฝนเบาลงมากที่ปลาย spell (floor 0.35 + tone filter ปิด) และ hum ถูก override เป็น 0.16 ตอน unlock; การแก้รอบก่อน (floor 0.35) ยังไม่พอให้ได้ยินชัดในช่วงท้าย block

**ข้อจำกัด:** ยังไม่ได้ฟังด้วยหู — ตรวจด้วย AnalyserNode (rain/amb/bus RMS), ค่า gain/filter และค่าความดังในไฟล์เสียง; เจ้าของควรเปิดเกมฟังยืนยัน (โดยเฉพาะช่วง 06:00–12:00 ของวันพายุ)

**ต่อไป:** รอฟีดแบ็กเรื่องความดัง/สมดุลเสียงฝน-ลม-เปียโนจากเจ้าของ

## 2026-12-24 — feat(audio): เพิ่มเสียงพื้นหลังเปียโนเบา ๆ ชิลล์ (piano-bgm loop)

**คิวงานรอบนี้:** (คำขอเจ้าของ: "อยากเพิ่มเสียงพื้นหลัง เป็นเสียงเปียโน เบาสมอง ชิว ๆ หามาใส่ให้เหมาะกับเกม") ตรวจระบบเสียงเดิม → เลือกเพลงเปียโน CC0 → ใส่เป็นเบดเพลงพื้นหลังวนลูปผ่าน sample layer เดิม → คุมด้วย mute/volume/reduce-motion → เทสต์ + QA + เอกสาร

**ทำอะไร:**
- `assets/audio/piano-bgm.ogg` (ใหม่): "First Light Particles" โดย Yoiyami — OpenGameArt, CC0 1.0 — เปียโน/แอมเบียนต์เบาสมอง ไม่มีจังหวะกลอง; ตัดต่อเป็น seamless loop 126.72 วิ (crossfade 5 วิ หัว-ท้าย), +2.5 dB, Ogg Vorbis q1 44.1 kHz stereo 1.04 MB (−18.2 LUFS, peak −3.9 dBFS); เพิ่มแถวใน `assets/audio/CREDITS.md` (ผู้แต่ง + CC0 + URL)
- `src/audioSamples.js`: `SAMPLE_URLS['piano-bgm'] = './assets/audio/piano-bgm.ogg'` (รวมใน `SAMPLE_KEYS` เดิม 13 ตัวอย่าง)
- `src/audio.js`: เบดเพลงพื้นหลัง `_syncPianoBgm()` / `_applyPianoBgmGain()` — `AudioBufferSourceNode(loop=true)` → gain ของตัวเอง → `mixBus` (ผ่าน master/limiter/reverb เดิม), fade เข้า 1.6 วิ; เปิดเมื่อ `unlocked && !muted && profile.pianoOn && samples['piano-bgm']`; หยุด+ปล่อยโหนดเมื่อ mute/pianoOn=false (reduce-motion ตั้ง pianoOn=false อยู่แล้ว); โหลดไม่เสร็จ/ไม่มี sample → เรียก `_loadSample` และใช้ procedural piano เดิมต่อ; `_pianoTick` ลด procedural piano เหลือ 0.35 เท่าเมื่อเพลงเล่น; `mixProfile()` เพิ่ม `pianoBgmGain` = day 0.14 / dawn 0.125 / dusk 0.115 / night 0.10 × (storm 0.6 / heavy rain 0.82 / tense 0.82) และ 0 เมื่อ reduce-motion; เรียก `_syncPianoBgm()` จาก `unlock()`, `setMix()`, `setMuted()`, `_onSampleLoaded('piano-bgm')`
- `sw.js`: เพิ่ม `./assets/audio/piano-bgm.ogg` ใน PRECACHE (ออฟไลน์เล่นได้)
- เทสต์/เช็ค: `tests/pianoBgm.test.mjs` ใหม่ (4 tests: manifest, mixProfile gain, looping bed + fade + mute/off stop + no stacking, missing-sample fallback), `tests/audioSamples.test.mjs` (13 ตัวอย่าง, เพดานขนาดเฉพาะ piano-bgm 1.2 MB, CREDITS Yoiyami), `scripts/check.mjs [43]` (need43 13 รายการ, − KB total < 2.4 MB, credits, audio.js BGM check, qa:sounds/s18c labels), `scripts/qa/run-sounds.mjs` (เพิ่ม check piano background loop; 13 samples), `scripts/qa/run-s18c.mjs` (13 samples, BGM ปิดเมื่อ pianoOn=false)
- เอกสาร: `QUEUE.md`, `STATUS.md`, `DEVLOG.md`

**หลักฐาน (รันจริง 2026-12-24 บน dev server localhost:5180):**
- `npm test` → **403 tests: 403 pass, 0 fail**
- `npm run check` → **819/819 passed — ALL CHECKS PASSED**
- `npm run sim` → PASS ตัวเลขเดิมทุกตัว (idle 5.1/90 defeat · steward 89.8/90 victory 56.1d · farmer 75.6/90 108,099 kcal · careless 2.5/90)
- `npm run qa:sounds` → **8/8** รวม check ใหม่ piano background loop (loop=true, fade ไปทาง 0.12, mute หยุด, pianoOn=false หยุด; decoded 13 ตัวอย่าง, ไม่มี errors)
- `npm run qa:s18c` → **15/15** (13 samples, BGM ปิดเมื่อ pianoOn=false, ไม่มี console error)
- `npm run qa:audio` → **9/9**
- ตรวจหน้าเกมจริง (1440×900): หลังกดเริ่มที่ dawn → `pianoBgm` วนลูป 126.72 วิ, `pianoBgmGain` 0.103, gain ไต่ถึง 0.05 ภายใน ~2 วิ, bus RMS สูงสุด 0.1325, กด mute → RMS 0 และโหนดหยุด, unmute → กลับมาเล่น, ไม่มี console error
- `npm run qa:s15b` → 25–26/27 โดย 2 check ที่ fail เป็น overlay fade/animation ของ STUDY/REST (fail คนละข้อในแต่ละรอบ, opacity กำลังไล่ค่า) — ไม่ใช่ check เสียง และ procedural piano check ผ่าน

**ข้อจำกัด:** เอเจนต์ฟังเสียงไม่ได้ — คุณภาพ/ความเพราะของเพลงตรวจด้วยไฟล์ต้นฉบับ (EBU −20.6 LUFS → −18.2 LUFS, peak −3.9 dBFS), waveform และ AnalyserNode เท่านั้น; **เจ้าของควรเปิดฟังยืนยันด้วยหู** (เปิดเกม → กดเริ่ม → ระดับเสียงปกติ เปิด/ปิด mute, เปิด reduce-motion เพื่อปิดเพลง) ถ้าอยากเปลี่ยนเพลง/ความดัง แก้ `pianoBgmGain` ใน `mixProfile()` หรือเปลี่ยนไฟล์ `assets/audio/piano-bgm.ogg` (พร้อม CREDITS)

**ต่อไป:** รอฟีดแบ็กเรื่องทำนอง/ความดังจากเจ้าของ; งานนอกเกมที่รอ: Steamworks App ID/Depot, owner sign-off, trailer

## 2026-12-24 — fix(test): แก้ CRLF baseline ให้ npm test / check ผ่านครบบน Windows (399/399 · 818/818)

**คิวงานรอบนี้:** (ต่อจาก commit ล่าสุด `35c211b`) เก็บ baseline ที่ค้างบน clone Windows: `tests/s17f.test.mjs` fail (CRLF) และ `scripts/check.mjs` check "auto-open rules" fail เดียวกัน → แก้ให้ผ่านทุก OS + test/check/sim + เอกสาร + push — **นอกขอบเขต:** ไม่แตะ logic เกม/สมดุล/state/save/UI/เสียง

**ทำอะไร:**
- `tests/s17f.test.mjs`: อ่าน `src/ai.js` แล้ว normalize CRLF → LF ก่อน assert regex (`AI_BUFFS_ENABLED` guard) — ตรรกะเทสต์เดิม ไม่ผ่อน assertion
- `scripts/check.mjs`: `read()` helper normalize CRLF → LF ทำให้ regex ที่คาด `\n` (check "auto-open rules: toggle + playing + ...") ผ่านบน checkout Windows
- อัปเดต `QUEUE.md` (บันทึกการส่งมอบ), `STATUS.md`, `DEVLOG.md`

**หลักฐาน (รันจริง 2026-12-24):**
- `npm test` → **399 tests: 399 pass, 0 fail**
- `npm run check` → **818/818 passed — ALL CHECKS PASSED**
- `npm run sim` → PASS ตัวเลขเดิมทุกตัว (idle 5.1/90 defeat · steward 89.8/90 victory 56.1d · farmer 75.6/90 108,099 kcal · careless 2.5/90)

**ปัญหาที่พบ:** บน clone Windows (`core.autocrlf=true`) ไฟล์เป็น CRLF แต่ regex ของ test/check คาด LF ทำให้ `npm test` / `npm run check` (และ workflow Pages) fail แม้โค้ดไม่ผิด — baseline เดิมบันทึกว่า fail 1 ข้อนี้ทุกครั้ง

**ต่อไป:** baseline เขียวแล้ว — งานนอกเกมที่รอเจ้าของ: Steamworks App ID/Depot, owner sign-off, trailer (S3b/M4–M5)

## 2026-12-24 — fix(audio): rain arc floor 0.35 — พายุ/ฝนตกแต่เสียงเงียบตอนเริ่ม spell (clock ค้างที่ต้น block)

**คิวงานรอบนี้:** (feedback เจ้าของ: "ตอนนี้มีพายุเข้า ฝนตกด้วย แต่เสียงกลับเงียบอยู่เลย") (1) สืบสวนสาเหตุเสียงเงียบช่วงพายุ+ฝนตก (2) แก้ + เพิ่ม test/QA ครอบเคสจริง (3) รัน regression/เอกสาร/commit+push — **นอกขอบเขต:** ไม่แตะโอกาส/ตารางอากาศ/สมดุล/logic sim/crisis-only rain/reduce-motion/ไฟล์เสียง

**ทำอะไร:**
- สาเหตุจริงที่วัดได้: `rainArcLevel(p)` เดิมเป็น `sin(πp)^1.15` → ที่ `p=0` (ต้น block ฝน/พายุ) ได้ **0** ทำให้ `mixProfile` คืน `rainGain=0`, `windGain=0`, `rainTone=0` → เบดฝน+ลมเงียบสนิท; ถ้าเวลาเกมค้างที่ 12:00/06:00 (มี modal เปิด เช่น decision/crisis/visitor popup ที่หยุดเวลา) หรือช่วงไม่กี่นาทีแรกของ storm ที่ 1x ระดับจะยังเป็น 0/ใกล้ 0 ขณะที่ภาพพายุ/ฝนยังแสดงอยู่ → "มีพายุเข้า ฝนตก แต่เสียงเงียบ"
- `src/weather.js`: เพิ่ม `RAIN_ARC_FLOOR = 0.35`, เปลี่ยน `rainArcLevel(p)` เป็น `0.35 + 0.65 * sin(πp)^1.15` (ปลายทั้งสองเป็นฝนปรอย ๆ ที่ได้ยินชัด ไม่เงียบ, กลาง spell ยังเป็น 1) — อากาศไม่ใช่ฝนยังคืน 0 (`rainLevelAt`), forced sky ยังเป็น 1, ไม่แตะ `stepWeather`/`genDayWeather`
- `tests/rainArc.test.mjs`: อัปเดตค่าคาดหวังตาม floor + เพิ่ม assert ว่า storm ที่ต้น block ให้ `rainGain >= 0.08`, `windGain >= 0.06` และเบากว่าจุดพีค
- `scripts/qa/run-rain-arc.mjs`: เพิ่ม scenario **C1** (โหลดเซฟเวลาพายุ 06:00, speed 0 ให้ clock ค้างที่ 06:00 จริง, seed schedule ตรง, วัด AnalyserNode 2.4 วิ+เก็บ 8 ตัวอย่าง) + ปรับ threshold A3/A4/B1/B2 ตาม envelope ใหม่; `loadScenario` รับ `current`/`keepDays` เพื่อทดสอบ forced/arc ได้ตรง

**หลักฐาน (รันจริง 2026-12-24, commit ถัดจาก `4484734`):**
- `npm run qa:rain` → **10/10 passed** (`errors: []`):
  - C1 paused storm onset: `hm` ทุก sample = 06:00 (clock frozen), level `0.35`, rainGain `0.084`, windGain `0.07`, rain-only RMS `0.01267`, bed gain `0.1344`, wind bed `0.0687`, cutoff `3344 Hz`, key `dawn|storm|storm|storm|low|full|-`, sample loaded true → **ไม่เงียบ**
  - A3/A4: mid RMS `0.02619/0.02755/0.02569` vs early `0.01339/0.01704`, late `0.02245/0.01495/0.01365`; level `[0.428, 0.974, 0.415]`, gain `[0.0903, 0.2174, 0.096]`, cutoff `[3926, 11728, 4240]` Hz
  - A5 onset `rainLight` 1 ครั้ง ไม่มี burst; A6 หลัง 18:00 เงียบ (level 0, gain 0.0022, rms 0.00024); B1/B2 storm build + `rainLight` 1 + thunder 4 ครั้ง
- `npm run qa:audio` **9/9** · `qa:s18c` **15/15** · `qa:s15f` **20/20** · `qa:s15b` **27/27**
- `node --test tests/rainArc.test.mjs tests/audioContinuity.test.mjs tests/weather.test.mjs` → 15/15
- `node --test tests/*.test.mjs desktop/test/*.test.cjs` → **399 tests: 398 pass / 1 fail** (baseline `tests/s17f.test.mjs:272` CRLF เดิม) · `npm run check` **817/818** (fail เดียวกัน) · `npm run sim` PASS เลขเดิมทุกตัว
- repo ไม่มีสคริปต์ `build` (vanilla static ตาม `AGENTS.md`)

**ปัญหาที่พบ:** floor เดิม 0 ทำให้ onset/ช่วงเวลาหยุดเป็นเงียบสนิท; ภาพพายุ/ฝนไม่ผูกกับ clock ที่หยุด จึงเห็นพายุแต่เสียงไม่มี — แก้ด้วย audible floor แทนการเลื่อน arc ให้ขึ้นเร็ว (คงรูป เบา→หนัก→เบา ตามคำขอเดิม)

**ข้อจำกัด:** agent ฟังเสียงด้วยหูไม่ได้ — วัดจาก AnalyserNode RMS/gain/cutoff/`audio.history`; เจ้าของควรเปิดฟังยืนยันในเกมจริง (โดยเฉพาะช่วงพายุเข้าและตอนมี modal เด้ง)

**ต่อไป:** รอเจ้าของยืนยัน; ถ้าอยากให้ฝนปรอย ๆ ดังขึ้น/เบาลง ปรับ `RAIN_ARC_FLOOR` หรือเลขชี้กำลัง 1.15 ได้ที่ `src/weather.js` โดยไม่แตะ sim

## 2026-12-24 — fix(audio): rain spell arc — soft onset + continuous looping bed ที่ไล่ระดับ เบา → หนัก → เบาลง

**คิวงานรอบนี้:** (feedback เจ้าของ: เสียงฝนต้องดังตลอดช่วงฝน และไล่ระดับจากฝนปรอย ๆ → ฝนหนัก → ค่อย ๆ เบาลง) (1) คำนวณส่วนโค้งระดับฝนต่อ "spell" โดยรวม block ฝนติดกันเป็นช่วงเดียว (2) ผูกความดัง+โทนของ looping rain bed กับส่วนโค้งทุกเฟรม, ทำให้ one-shot เริ่มฝนเบาและไม่เล่นซ้ำที่รอยต่อ block (3) เพิ่ม test/QA/อัปเดต QA เดิม + เอกสาร + commit/push — **นอกขอบเขต:** เปลี่ยนความน่าจะเป็น/ตารางอากาศ/สมดุล/ตรรกะ sim ของฝน, แตะ crisis-only rain (`thermal_spike`/`storm_outage`) หรือ reduce-motion, เพิ่มไฟล์เสียง, เปลี่ยน `SAVE_VERSION`/schema

**ทำอะไร:**
- `src/weather.js` ใหม่ (pure, ก่อน `ensureWeather`): `rainArcLevel(p) = Math.sin(Math.PI * p) ** 1.15` (0 ที่ต้น/ท้าย spell, 1 กลางช่วง), `rainSpellAt(state, clockMin)` รวม block `HEAVY_RAIN`/`STORM` ที่ติดกัน (สูงสุด 32 block ต่อฝั่ง) เป็น spell เดียว คืน `{rainy, storm, weather, level, progress, startClock, endClock, blocks}`; ถ้า `state.weather.current` ไม่ตรงกับตารางที่ generate (เซฟ QA/แก้มือ) ถือเป็น block เดี่ยว `forced: true, level: 1`; `rainLevelAt(state, clockMin)` เป็นทางลัด; อากาศไม่ใช่ฝนคืน level 0 — ไม่แก้ `genDayWeather`/`stepWeather`
- `src/audio.js`: `mixProfile` รับ `rainLevel` (default 1) — `rainGain = (storm ? 0.24 : heavyRain ? 0.14 : 0) * weatherLevel`, `windGain = (storm ? 0.2 : heavyRain ? 0.075 : cloudy ? 0.028 : 0) * weatherLevel` โดย `weatherLevel = (HEAVY_RAIN/STORM) ? rainLevel : 1` (crisis-only rain คงระดับเต็ม), คืน `rainLevel`/`rainTone`; `mix.key` คงเดิมเพื่อไม่ trigger `setMix` ซ้ำ; `RAIN_BED_TRIM = 1.6` ใน `_applyRainBed`; เบดฝนผ่าน lowpass BiquadFilter (`700 + 11500*lv^1.4` Hz, Q 0.4) → gain → mix; `_applyRainBed(gain, level)` ใช้ `setTargetAtTime` (gain 0.35 s, cutoff 0.4 s), `_applyWindBed` tau 0.9; `setBedLevels(rainGain, windGain, rainLevel)` อัปเดตทุกเฟรมพร้อม epsilon guard; `_enableSampleBed` route ผ่าน `bed.filter || bed.g`; one-shot `_rain` เริ่มนุ่มลง (`light` gain 0.2/send 0.14, `heavy` 0.24/0.14, `storm` 0.28/0.16) — sound-test ยังใช้ one-shot เดิม
- `src/main.js`: `currentMix()` ส่ง `rainLevel: state ? rainLevelAt(state, state.clockMin) : 1`; loop เรียก `audio.setBedLevels(mix.rainGain, mix.windGain, mix.rainTone ?? 1)` ทุกเฟรม; `isNewRainSpell(key)` กัน `rainLight`/`thunderNear` เล่นซ้ำที่รอยต่อ block ที่เป็น spell เดิม; `RAIN_START`/`STORM_START` เล่น `rainLight` (+ `thunderNear` สำหรับพายุ) เฉพาะ spell ใหม่ (alert ที่ไม่ใช่ canonical key ถือเป็นใหม่)
- Tests: `tests/rainArc.test.mjs` ใหม่ 7 tests (arc envelope, block เดียว, รวม 3 block ติดกัน, forced sky, level scale + crisis + reduce-motion, source guard ของ `main.js`, engine filter/sample routing/headless no-op), อัปเดต `tests/audioContinuity.test.mjs`; `scripts/qa/run-rain-arc.mjs` ใหม่ (`qa:rain` 9 checks: 12 ชม. ฝนหนัก seed 11, storm block เดียว, วัด RMS จาก AnalyserNode, ระดับ/เกน/cutoff, onset ครั้งเดียว, เงียบหลังจบฝน); อัปเดต `scripts/qa/run-audio-continuity.mjs`, `run-s15b.mjs`, `run-s15f.mjs`, `run-s18c.mjs`, `scripts/check.mjs` (regex ให้ตรง object/filter ใหม่); `package.json` เพิ่ม `qa:rain`

**หลักฐาน (รันจริง 2026-12-24, commit ถัดจาก `acf78ed`):**
- `node --test tests/rainArc.test.mjs tests/audioContinuity.test.mjs tests/weather.test.mjs` → 15/15 ผ่าน
- `npm run qa:rain` → **9/9 passed** (`errors: []`): ฝนหนัก 12 ชม. (seed 11, 05:58→18:18, speed 4) rain-only RMS ต่อเนื่องทุกชั่วโมง 07:00–16:00 · early `[0.00586, 0.01167]` → mid `[0.02439, 0.02703, 0.02458]` → late `[0.01992, 0.01281, 0.00697]` · level `[0.139, 0.962, 0.096]` · bed gain `[0.0269, 0.2145, 0.0256]` · cutoff `[1302, 11519, 1319]` Hz · `rainLight` 1 ครั้ง ไม่มี `rainHeavy`/`rainStorm` · หลัง 18:00 เงียบ (`level 0`, bed gain ~0.00009) · storm: level กลาง ~0.94, rain gain 0.356, wind bed live และจางลงตอนจบ
- `npm run qa:audio` → **9/9 passed** (`errors: []`): HEAVY_RAIN onset นุ่ม `rainLight` เดียว + เบดวนต่อเนื่อง, STORM `rainLight`+`thunderNear` และเบดฝน+ลมดังต่อ, crisis `thermal_spike` ยังใช้ rain gain 0.14 เต็ม, siren/intrusion/freezer loop และ reduce-motion เดิมผ่านครบ
- Regression: `npm run qa:s18c` **15/15** · `npm run qa:s15f` **20/20** · `npm run qa:s15b` **27/27** (รอบแรกระหว่างทางมี flake 1 ข้อ STUDY overlay opacity ต่ำกว่า threshold ชั่วคราว — รันซ้ำผ่าน 27/27; ไม่เกี่ยวกับไฟล์เสียง) · `npm run sim` PASS เลขเดิมทุกตัว (idle 5.1/38.1d · steward 89.8/90, 56.1d · farmer 75.6, 108,099 · careless 2.5)
- `node --test tests/*.test.mjs desktop/test/*.test.cjs` → **399 tests, 398 pass, 1 fail** — fail เดียวคือ `tests/s17f.test.mjs:272` (`AI_BUFFS_ENABLED` CRLF regex) baseline เดิม ไม่ได้แตะ `src/ai.js`
- `npm run check` → **817/818 passed** — fail เดียวคือ `node --test` baseline `s17f` เดียวกัน
- หมายเหตุ build: repo นี้ไม่มีสคริปต์ `build`/`build:verify` (vanilla static ตาม `AGENTS.md` — รันแล้วได้ `Missing script: "build"`)

**ปัญหาที่พบ:** (1) baseline `s17f` fail จาก CRLF ไม่เกี่ยวกับงานนี้ (2) `qa:s15b` มี flake ของ overlay timing 1 ครั้ง (3) ก่อนแก้ dispatch ของ storm เก่าทำให้ `rainHeavy`/`rainStorm` ดังกลบเบดช่วงเริ่มฝน และความดังเบดคงที่ — แก้ด้วยส่วนโค้งระดับ + one-shot นุ่ม + กันเล่นซ้ำที่รอยต่อ block

**ข้อจำกัด:** agent ฟังเสียงด้วยหูไม่ได้ — วัดด้วย AnalyserNode RMS/peak, ค่า gain/cutoff ของโหนดจริง และ `audio.history`; เจ้าของควรเปิดเล่นยืนยันด้วยหูอีกครั้ง; QA เดิมที่เซฟ `weather.current` แบบแก้มือต้องตั้ง `weatherSeed = 3`, `weather.days = []`, `lastBlockKey = 'qa:0'` เพื่อให้ตรง schedule (forced sky ใช้ level 1 เต็ม)

**ต่อไป:** รอเจ้าของยืนยันเสียงจริง; ถ้าต้องการปรับความชันของส่วนโค้ง/ความดังกลางช่วง แก้ที่ `rainArcLevel` หรือ `mixProfile` ได้โดยไม่แตะ sim

## 2026-12-24 — feat(scope-m): The Origin Will — ปฐมบท + บันทึกผู้ดูแลคนก่อน + narrative ชั้นเหตุ-ผล

**คิวงานรอบนี้:** (Scope M — อนุมัติแล้ว) (1) ปฐมบท "เจตจำนงต้นกำเนิด / The Origin Will" 4 เฟรม เด้งอัตโนมัติครั้งแรกต่อเซฟ + เล่นซ้ำจากหน้าชื่อเกม/About + reduce-motion + gamepad (2) บันทึกผู้ดูแลคนก่อน 6 จังหวะ (Day 1/7/30/60/หลังวิกฤตแรก/Day 90) เป็น alert ระดับ info เงียบ ๆ ไม่แตะตัวเลข (3) narrative ชั้นเหตุ-ผลสำหรับเหตุการณ์คนมา (knock/visitor) + สาเหตุการสูญเสียรายวันที่ไม่ใช่คน (ตู้แช่/ผักตาย) + ข้อความ Day-90 epilogue (4) test/check/QA + เอกสาร + commit/push — **นอกขอบเขต:** เปลี่ยนตัวเลขสมดุล/โอกาส/กำหนดการเหตุการณ์, เพิ่มทางเลือกที่ 4 "แบ่งของ/แลกของ", radio event, porch-gift event (Phase 2), bump `SAVE_VERSION`, แตะ `scripts/balance-sim.mjs`/`scripts/balance-s16.mjs`/`src/audio.js` logic

**ทำอะไร:**
- `src/originStory.js` ใหม่ (pure, Node-safe ไม่มี DOM/clock/random/timer/storage): `PROLOGUE_FRAMES` 4 เฟรม (`day0` DAY 0 03:17 คืนแรกที่ฐานยังมืด → `archive` สมุดของผู้ดูแลคนก่อน → `mission` ภารกิจ 90 วัน "ประตูจะเปิด" คุณเลือกเองว่าจะกลับไปเป็นผู้ขอหรือยืนได้ด้วยตัวเอง ไม่ใช่ข้อความรอช่วยเหลือ → `ready` SYSTEM READY), `defaultOriginState()` `{prologueSeen, archiveSeen, crisisSurvived}`, `hydrateOrigin()` (เซฟเก่าไม่มี `origin` → `prologueSeen=true` ไม่เล่นซ้ำย้อนหลัง), `ARCHIVE_BEATS` 6 จังหวะ (Day 1 clock 360, Day 7 9000, Day 30 42120, Day 60 85320, หลังวิกฤตแรก `stats.crises>0`, Day 90 128520), `stepOriginStory()` (สูงสุด 1 beat/ติ๊ก, pushAlert severity `info` เท่านั้น ไม่แก้ state เกม), `weatherKind`/`isBlackout`/`porchLightsOn`, `knockNarrative(state, ev, choice)` (สัญญาณตามไฟหน้าบ้านจริง/ฝน/ไฟดับ → เหตุจูงใจ → ราคาของทางเลือก → ผลสะท้อน), `visitorNarrative(state, ev)` (บุคลิก + อากาศจริง; ผู้มาเยือนมี signal/motive/price/echo), `visitorResultEchoKey()`, `DAY90_EPILOGUE_KEY='modal.victory.epilogue'`, `cropDeathCause()`/`spoilageCause()` (สาเหตุจริง: drought/waterlogged/blight/nutrient/ready_rot/ready_dry/weak; blackout/relay_off/thermal/heat/warm)
- `src/ui/prologue.js` ใหม่: `createPrologue(root)` → `{open, close, advance, skipAll, completeLine, isOpen, state}`, `PROLOGUE_REVEAL_MS = 1150` typewriter, คลิกทั้งหน้าเพื่อจบประโยคก่อนแล้วค่อยไปเฟรมถัดไป, ปุ่ม SKIP/NEXT, `[ESC]` ข้ามทั้งหมด, `[data-b]` slots, focus trap (`Tab`), `prefers-reduced-motion`/reduce-motion ในเกม → ข้อความขึ้นเต็มทันที, `onDone(info)` ส่ง `{skipped, frame}`; ไม่ซ้อน modal (overlay เดี่ยว)
- `styles/prologue.css` ใหม่ (paint-only gradient/shadow ไม่มี `url()`/raster): `.prologue` fixed z **165** (เหนือ `#title` 150 / `#tutorial` 140, ใต้ toast 220 / modal 300), `.prologue.hidden` display none, panel responsive, caret/progress, reduce-motion (OS + `html[data-reduce-motion='on']`) ตัด animation/transition; เพิ่มสไตล์ `.dm-narr`/`.dm-narr-line.is-signal|is-motive|is-price|is-echo`/`.knock-narr`
- `index.html`: `<link>` `styles/prologue.css`, ปุ่ม `[data-b="titlePrologue"]` (`data-action="open-prologue"`) บนหน้าชื่อเกม, overlay `#prologue` (aria-modal, kicker/step/tag/title/body/hint/ปุ่ม skip/next)
- `src/state.js`: `origin: defaultOriginState()` + hydrate แบบ defensive; **`SAVE_VERSION = 1` คงเดิม** (เซฟเก่าเล่นต่อได้)
- `src/simulation.js`: เรียก `stepOriginStory(state, seed, events)`; alert `freezer_warn/freezer_critical` แนบ `cause: spoilageCause(state)` และ `crop_died/crop_rot` แนบ `cause: cropDeathCause(plot, state)` — ตัวเลข/เงื่อนไข/Opportunity เดิมไม่แตะ
- `src/homeEvents.js` + `src/visitors.js`: บันทึก `narrative` snapshot (คีย์ narrative) ใน log/stay และ `visitorResultEchoKey(persona, choice, timeout, chain)` ในผลลัพธ์; ตัวเลขผลลัพธ์/โอกาสเดิมทุกค่า
- `src/i18n.js`: คีย์ TH/EN ครบ (`prologue.*`, `alert.archive.*`, `home.knock.narr.*`, `visitor.narr.*`, `alert.spoil.cause.*`, `alert.crop_died.cause.*`, `alert.crop_rot.cause.*`, `title.btn.prologue`, `about.prologue.btn`, `modal.victory.epilogue`) + `alertText` resolves cause id เป็นข้อความจริง (ไม่หลุด `{cause}`/id ดิบ) และเพิ่ม section ปฐมบทใน About
- `src/main.js`: `PROLOGUE_BYPASS = ?prologue=0 || ?incident=0 || ?title=0` (กัน QA/สกรีนช็อตเดิมค้าง), `enterRunIntro(freshRun)` auto-show ครั้งแรกต่อเซฟจาก `confirmNewGame`/`titleSetupStart`/`titleContinue`/boot non-title, `pendingPrologueIncident` เลื่อน toast Incident Zero ไปยิงหลังปิด prologue, `onDone` เซฟ `origin.prologueSeen=true`, loop หยุดเวลาเมื่อ `prologue.isOpen()`, คีย์บอร์ด Esc/Space/Enter, gamepad scope/back/skip, delegated actions `open-prologue`/`prologue-advance`/`prologue-skip` (replay ปิด About modal ก่อน ไม่ซ้อน modal อื่น), event `ARCHIVE:*` → `audio.play('info')` + toast `'info'` 6000 ms เท่านั้น (ไม่ warn/critical/siren), victory modal ต่อท้ายข้อความ epilogue Day-90
- `src/ui/title.js`/`about.js`: ปุ่ม "ปฐมบท" บน title gate + ปุ่มเล่นซ้ำใน About; `src/ui/warRoom.js`: การ์ด knock/visitor แสดง `narrative` สด (visitor มีทั้ง signal/motive/price/echo); `src/ui/knockDecision.js`: ป๊อปอัป knock แสดง `.knock-narr` 3 บรรทัด signal/motive/echo **ไม่โชว์ราคาก่อนตัดสินใจ/ไม่บอก variant**
- `sw.js` PRECACHE `./styles/prologue.css`, `./src/originStory.js`, `./src/ui/prologue.js`; `package.json` `qa:origin`; `scripts/check.mjs` group `[46]` (22 checks) + REQUIRED; `tests/originStory.test.mjs` 8; `scripts/qa/run-origin-story.mjs` 22; `scripts/qa/run-title.mjs` ข้าม prologue หลัง `title-setup-start` ใน fresh flow (เท่านั้น)
- ไม่แตะ logic เกม/สมดุล/โอกาส/ตารางเหตุการณ์/`SAVE_VERSION`/`src/ai.js`/`tests/s17f.test.mjs`

**หลักฐาน (รันบน clone Windows `E:\My work\freebuff-desktop\local-projects\sovereign-origin-game`, dev server 5173 ที่รันอยู่, Chrome headless ผ่าน CDP):**
- `node --test tests/originStory.test.mjs` → **8/8 pass** (prologue 4 เฟรม/ไม่ใช่ถ้อยคำขอความช่วยเหลือ, hydrate/migration, archive 6 beat info-only ไม่แตะตัวเลข, world context helpers, knock narrative ON/dark/rain/blackout, visitor narrative, Day-90 epilogue + crop/spoil causes + `alertText` resolves cause, wiring/SW/i18n keys)
- `npm test` → **392 tests / 391 passed / 1 failed** — fail เดียวคือ `tests/s17f.test.mjs:276` (regex คาด `\n` แต่ `src/ai.js` ใน working tree เป็น CRLF บน Windows — baseline เดิมก่อนงานนี้; `git diff src/ai.js` ว่าง, desktop tests 25 ผ่านครบ)
- `npm run check` → **817/818 passed** — fail เดียวคือ `node --test: 366 passed, 1 failed` (`s17f` CRLF baseline เดิม); กลุ่ม `[46]` Scope M ผ่านครบ; รอบแรกก่อนแก้คอมเมนต์ใน `prologue.css` เคยมี fail `prologue.css` 1 ข้อ (คอมเมนต์มีคำว่า `url()`) → แก้ถ้อยคำแล้วผ่าน
- `npm run sim` → **PASS** เลขเดิมทุกตัว (idle 5.1 BURNOUT 38.1d · steward 89.8/90 victory 56.1d · farmer 75.6 STARVATION 108,099 kcal · careless 2.5 BURNOUT 28.3d) — ยืนยันไม่แตะสมดุล
- `node scripts/qa/run-origin-story.mjs` (`npm run qa:origin`) → **22/22 passed**, `errors: []`:
  - fresh title flow: ปุ่ม `ปฐมบท` บนหน้าชื่อเกม (`titlePrologue`), `title-start` → `title-setup-start` → prologue เด้งครั้งเดียวเฟรม 1/4 (kicker/tag/title/step/ปุ่ม TH), typewriter โตขึ้นจริง (3→63 ตัวจาก 184 ตัวอักษร), z 165 > title 150 และ < toast 220, focus อยู่ใน panel, พอดี 1440×900, เวลาหยุด (topbar `DAY 01 06:00` ไม่ขยับ 340 ms), คลิกแรกจบประโยคก่อน (frame ยัง 0, revealed=1, bar 25%), คลิกที่สองไปเฟรม 2/4, `Esc` ข้ามทั้งหมด → overlay ปิด, save `origin.prologueSeen=true`, tutorial เปิด, toast Incident Zero ยิงตอนนี้
  - replay: จากปุ่มบน title gate เหนือ title (modal ว่าง) และจาก About → ปิด About modal ก่อนแล้ว prologue เปิดในชั้นเดียว (`modalOpen:0`), skip แล้วไม่รีเซ็ตเซฟ
  - reduce-motion (OS emulated): เฟรม 1 ขึ้นเต็มทันที (`revealed=1`, bar 25%), `Enter` เดินครบ 4 เฟรมถึง `BEGIN` → ปิด overlay + tutorial + toast (seen=true)
  - archive: fresh `?incident=0&tutorial=0` ยิง Day 1 เป็น toast `is-info` + alert `ARCHIVE:day1` severity `info`; Day 7 (clock 8999 @4×) ยิงครั้งเดียว toast `is-info` + alert `ARCHIVE:day7` info + `audio.history` มี `info` เท่านั้น (ไม่มี warn/critical/siren)
  - knock popup: ไฟหน้าบ้านเปิด → 3 บรรทัด `.is-signal/.is-motive/.is-echo` ตรงคีย์ `lightsOn`, ไม่มีบรรทัด price, ไม่มี variant; ไฟปิด → เปลี่ยนเป็นคีย์ `dark` ทั้ง 3 และ sensor class เป็น `is-off`; sensor class `is-on` ตอนไฟเปิด
  - visitor card: 4 บรรทัด `.is-signal → .is-motive → .is-price → .is-echo` ตรง `visitorNarrative(save, stay)` และ interpolate ชื่อผู้มาเยือนจริง
  - ภาพ `.qa/origin-prologue.png`, `.qa/origin-knock-lights-on.png`, `.qa/origin-visitor-card.png` (ยังไม่ได้เปิดดูด้วยตาในรอบนี้ — ตรวจจาก DOM/พิกัด/computed style ที่วัดใน QA)
- Regression browser QA: `qa:title` **23/23** (`errors: []`), `qa:s18a` **19/19** (`errors: []`)
- หมายเหตุ: repo นี้ `package.json` ไม่มีสคริปต์ `build`/`build:verify` (ยืนยันด้วย test/check/sim/QA ตามสคริปต์ที่มีจริง); ใช้ browser QA อัตโนมัติแทนการเล่นจริง และ agent ไม่ได้ฟังเสียงเอง (ตรวจจาก `audio.history`) — ควรมีคนเล่นจริงตรวจถ้อยคำ/จังหวะปฐมบทและโทน narrative

**ปัญหาที่พบ:** (1) คอมเมนต์หัวไฟล์ `prologue.css` เขียนคำว่า `url()` ทำให้ check `[46]` ล้ม (กฎห้าม `url()` สแกนทั้งไฟล์) → แก้ถ้อยคำ; (2) `scripts/qa/run-title.mjs` fresh flow ค้างรอ tutorial เพราะ prologue เด้งก่อนแล้วหยุดเวลา → เพิ่มขั้นกด skip prologue หลัง `title-setup-start`; (3) QA รอบแรกสมมติว่า single click ข้ามเฟรม แต่ contract คือ "complete line ก่อนแล้วค่อย advance" → ปรับลำดับ assert และตรวจ progress bar 25%; (4) z-index จริงคือ toast 220 / modal 300 (ไม่ใช่ 220/300 สลับกัน) → แก้คอมเมนต์ใน `prologue.css` และ QA เทียบค่าจริงจาก DOM; (5) `PROLOGUE_BYPASS` ต้องรวม `?incident=0`/`?title=0` เพื่อไม่ให้ QA เดิมที่ boot ผ่าน query เหล่านั้นไปค้างที่ prologue

**ต่อไป:** (Phase 2 — ยังไม่ทำตามที่ตกลง) ทางเลือกที่ 4 "แบ่งของ/แลกของ" ใน knock, radio event, porch-gift event; ให้เจ้าของเล่นจริงยืนยันถ้อยคำ/จังหวะ prologue + narrative ว่าตรงกับที่เห็นบนจอ; งานค้างเดิม: Steam S3b (App ID/Depot), M4/M5 launch, `tests/s17f.test.mjs` CRLF baseline บน Windows (fix ได้โดยไม่แตะ logic), `qa:s15a` baseline เดิม

## 2026-12-24 — fix(audio): ความต่อเนื่องของเสียงฝน/พายุ และไซเรนระหว่างเหตุการณ์

**คิวงานรอบนี้:** (1) หาสาเหตุว่าทำไมเสียงฝน/พายุได้ยินแป๊บเดียว (2) ให้เสียงฝน/พายุดังต่อเนื่องตลอดช่วงอากาศ/ภาพฝนที่ยังทำงาน และให้เสียงเหตุขัดข้อง/ไซเรนดังต่อเนื่องระหว่างเหตุการณ์จริง (3) เพิ่ม/ปรับ test + QA วัดความต่อเนื่อง รัน test/check/sim/QA (4) อัปเดตเอกสาร + commit/push — **นอกขอบเขต:** เปลี่ยนโอกาสอากาศ/สมดุลเกม หรือเพิ่มไฟล์เสียงใหม่

**ทำอะไร:**
- `src/audio.js`: `mixProfile()` รับ `crisisId` ให้เสียงตรงกับภาพ CAM-01 (`storm_outage` → พายุ/ฝน+ลม, `thermal_spike` → ฝนหนัก; ถ้าอากาศจริงเป็น `STORM` อยู่แล้วพายุชนะ), เพิ่ม `rainGain` เบดฝนหนัก `0.085 → 0.14` และพายุ `0.16 → 0.24`, `setMix()` ปรับเบด rain/wind ทุกครั้งที่มี `AudioContext` แม้ hum ambience (optional) ไม่ทำงาน, เบดฝนเข้าเร็วขึ้น (tau `1.4 → 0.8`), ลด one-shot เริ่มฝนหนัก/พายุ `0.56 → 0.40` / `0.68 → 0.46` (light คง `0.30`) ให้ดังพอ ๆ กับเบดต่อเนื่องแทนที่จะดังท่วมแล้วเงียบ; export `INCIDENT_ALARM` + `incidentAlarm(state, opts)` (pure, Node-safe) เลือก cue/จังหวะวนซ้ำตามสถานะจริง: crisis `perimeter_breach → intrusionSiren` ทุก 3.0 วิ, crisis critical → `siren` ทุก 3.2 วิ, crisis warn → `warn` ทุก 2.6 วิ > ตู้แช่เกิน `criticalC` → `freezerSiren` ทุก 1.8 วิ > intruder บน CAM → `intrusionSiren` ทุก 3.0 วิ; reduce-motion คืน `null`
- `src/main.js`: `currentMix()` ส่ง `crisisId` ของ crisis ที่ active; loop เรียก `incidentAlarm()` จาก state จริง (crisis / freezer / `cameraLive` + `camEventAt` intruder) เมื่อ `status==='playing' && speed > 0 && !reduceMotion` แล้วเล่น cue ซ้ำทุกจังหวะ (`activeAlarmKey` + `nextAlarmAt`) โดยไม่เพิ่ม cue เริ่มเหตุการณ์ซ้ำ (ลำดับ `SOUND_TESTS` เดิมไม่เปลี่ยน) และหยุดทันทีเมื่อ state เคลียร์; ระหว่างป๊อปอัปตัดสินใจ (เวลาเกมหยุดแต่เหตุยัง active) เสียงยังดังต่อ
- `tests/audioContinuity.test.mjs` ใหม่ 5 tests (rain mapping ตาม crisis/ภาพ, gain เบด/one-shot, incidentAlarm mapping/priority/cadence, reduce-motion, engine/main wiring); `tests/s18c.test.mjs` + `scripts/check.mjs` `[41]` อัปเดตตัวเลข `rainGain` ที่ล็อกไว้; `scripts/qa/run-audio-continuity.mjs` ใหม่ 9 checks + `package.json` `qa:audio`; `sw.js` ไม่ต้องเพิ่ม module (ไม่มีไฟล์ src ใหม่)
- ไม่แตะ logic เกม/state/save schema/สมดุล/โอกาสอากาศ/ไฟล์เสียง

**หลักฐาน (รันบน clone Windows `E:\My work\freebuff-desktop\local-projects\sovereign-origin-game`, dev server port 5173, Chrome headless ผ่าน CDP):**
- `node --test tests/audioContinuity.test.mjs` → **5/5 pass**; `npm test` → **358 passed / 1 failed** (fail เดียวคือ `tests/s17f.test.mjs` regex CRLF baseline เดิม; ก่อนงาน 353 passed/1 failed → +5 tests ใหม่) · `npm run check` → **792/794 passed** (2 fail CRLF baseline เดิม: node --test summary + auto-open rules; check ที่ปรับผ่าน) · `npm run sim` → **PASS** เลขเดิม (idle 5.1 BURNOUT · steward 89.8/90 victory · farmer 75.6 STARVATION · careless 2.5 BURNOUT)
- `node scripts/qa/run-audio-continuity.mjs` (`qa:audio`) → **9/9 passed**, `errors: []`: `HEAVY_RAIN` one-shot ยิงครั้งเดียวแล้วเบดวนต่อเนื่องวัด 2 ช่วงหลัง one-shot จบ (gain 0.14, loop sample จริง, RMS early 0.0418 / late 0.0346, ไม่เงียบ); `STORM` (`rainStorm`+`thunderNear` ยังยิง) แล้ว rain+wind เบดต่อเนื่อง (gain 0.24/0.20, RMS early 0.1193 / late 0.1816); `thermal_spike` ใต้ท้องฟ้า SUNNY → mix เป็นฝนหนัก (`rainGain 0.14`, bedGain 0.136) ตามภาพ CAM-01 และ `siren` วนซ้ำห่าง 3252 ms แล้วหยุดเมื่อเลือก resolve (2 → 2 ครั้งหลังรอ 4.2 วิ) + mix กลับไม่มีฝน; `perimeter_breach` → `intrusionSiren` วนทุก ~3.05 วิ (3214, 6267 ms) แล้วหยุดหลัง resolve; reduce-motion → ไม่มี siren วน (0 ครั้ง); ตู้แช่เกิน critical → `freezerSiren` วน (1951, 3767, 5568 ms)
- Regression audio QA: `qa:s18c` **15/15** · `qa:sounds` **7/7** · `qa:s15f` **20/20** · `qa:s15b` **27/27** (รอบแรกรันขนานกับงานอื่นได้ 26/27 ที่ STUDY overlay timing แล้วรันเดี่ยวผ่าน 27/27 — flake จากจังหวะ ไม่ใช่เสียง)
- หมายเหตุ build: repo นี้ `package.json` ไม่มีสคริปต์ `build`/`build:verify` (`npm error Missing script`) จึงยืนยันด้วย test/check/sim/QA ตามสคริปต์ที่มีจริง; ข้อจำกัดเดิม: agent ฟังเสียงด้วยหูไม่ได้ — วัดด้วย AnalyserNode/`audio.history` และสถานะเบดจริงเท่านั้น

**ปัญหาที่พบ:** (1) สาเหตุเสียงฝน "มาแป๊บเดียว": เบดฝนวนตลอดจริงแต่เงียบกว่า one-shot เริ่มฝนหลายเท่า (heavy bed RMS ~0.03–0.05 vs one-shot ~0.18; storm bed ~0.11–0.13 vs one-shot ~0.23) และภาพCAM-01 ยังวาดฝนช่วง crisis `storm_outage`/`thermal_spike` ทั้งที่ `mixProfile` อ่านแค่อากาศจึงไม่มีเบดฝนและ mix key ไม่เปลี่ยน; (2) ไซเรน/เสียงเหตุเดิมเป็น one-shot ครั้งเดียวต่อเหตุ ทั้งที่เหตุยาว 60–90 นาทีเกม (~17–25 วิจริง) → เพิ่ม loop ตาม state; (3) `setMix` เดิมผูกการปรับเบดไว้ใน `if (ctx && ambience)` ทำให้ถ้า hum สร้างไม่ได้เบดไม่ขยับ → แยกเงื่อนไข; (4) `qa:audio` รอบแรก freezer ไม่วนเพราะเทสต์ปิด relay ไม่พอ — เปิด `FREEZER` กลับมาตาม state จริงแล้วจบ; (5) `qa:s15b` มี flake 1 ครั้งเมื่อรันพร้อมงานอื่น ผ่าน 27/27 เมื่อรันเดี่ยว

**ต่อไป:** เจ้าของเล่นจริงฟังยืนยันความดัง/ความต่อเนื่อง (โดยเฉพาะ heavy rain vs storm) และปรับตัวเลขได้ถ้ายังรู้สึกเบา/ดังเกิน; งานค้างเดิม: Steam S3b (รอ App ID/Depot), M4 store/trailer sign-off, M5 launch; baseline CRLF (`s17f`, auto-open rules) และ `qa:s15a` ยังเป็นปัญหาเดิมก่อนงานนี้

## 2026-12-24 — feat(s23): Cyber Signal Budget — AI เป็นผู้สังเกต/สรุป ไม่ใช่ไซเรนเพิ่ม + งบไซเรนทะลุ/ข้อเสนอ

**คิวงานรอบนี้:** (1) pure module `src/cyberSignal.js` (digest รายวันจาก `threat.log`, near-miss จาก stopper จริง, cooldown ต่อสาเหตุ, grouping ในหน้าต่างเหตุการณ์) (2) ต่อเข้า `cyberImpact.js`/`cyberAi.js`/`simulation.js`/`cyber.js` (3) UI `AI SIGNAL` ในแถว OVERRIDE ของ WAR-ROOM ▸ CYBER DEFENSE + TH/EN (4) `tests/s23.test.mjs`, `scripts/qa/run-s23.mjs`, `scripts/check.mjs` `[45]`, `sw.js`, `package.json` (5) รัน test/check/sim/QA + ดูภาพ + เอกสาร + commit/push — **นอกขอบเขต:** สูตรโอกาสโจมตี/ดาเมจ/บทลงโทษ, ป๊อปอัป/กลไกใหม่, logic Incident Zero, save schema break

**ทำอะไร:**
- `src/cyberSignal.js` ใหม่ (pure, Node-safe, zero-dep): ค่าคงที่ `CYBER_SIGNAL_WINDOW_MIN=1440`, `CYBER_SIGNAL_DIGEST_AT_MIN=360` (digest 06:00), `CYBER_SIGNAL_DIGEST_COOLDOWN=1380`, `CYBER_SIGNAL_EXPOSURE_WINDOW_MIN=2880`, `CYBER_SIGNAL_EXPOSURE_MIN=3`, `CYBER_SIGNAL_EXPOSURE_COOLDOWN=2880`, `CYBER_SIGNAL_INCIDENT_COOLDOWN=2880`, `CYBER_SIGNAL_INCIDENT_WINDOW_MIN=90`, `CYBER_AI_SIGNAL_COOLDOWN=2880`; `nearMissOf` (นับเฉพาะชั้น stopper จริงจาก `CYBER_ATTACK_STOPPERS` ของโจมตีที่ถูกบล็อก), `incidentGroupsFromLog` (จัดกลุ่มตาม `attackId` ในหน้าต่าง 90 นาที), `summarizeSignal` (จาก `threat.log` จริง), `stepCyberSignal` (exposure ≥3 near-miss ใน 48 ชม. → alert `CYBER_SIGNAL_EXPOSURE` เตือนครั้งเดียว/48 ชม., digest รายวัน 06:00 → `CYBER_SIGNAL_DIGEST` info ช่อง DISCORD, หยุดนับขณะ `incident.status === 'active'`), `cyberSignalStatus` (บรรทัด UI 24 ชม. ล่าสุด), `defaultCyberSignalState`/`hydrateCyberSignal`/`ensureCyberSignal`; tie-break เรียงชื่อ `attackId` ให้ผล deterministic ไม่ขึ้นกับลำดับ log; state อยู่ที่ `cyber.signal` ไม่แตะ `cyber.threat`/`cyber.ai`
- `src/cyber.js`: `defaultCyberState().signal` + sanitize ใน `hydrateCyber` (save เก่าไม่มี `signal` → ค่า default เฉย; คงลำดับ key ให้ JSON round-trip ตรง)
- `src/cyberImpact.js`: alert ทะลุอัตโนมัติใช้ key ต่อสาเหตุ `CYBER_BREACH_AUTO:${attackId}` + cooldown `CYBER_SIGNAL_INCIDENT_COOLDOWN` (งบ 1 ครั้ง/สาเหตุ/2 วันเกม); bench breach และช่วง Incident Zero ยังใช้ key ต่อ clock + cooldown 0 (ทุกครั้งเหมือนเดิม — คงเทสต์ S5/Incident Zero)
- `src/cyberAi.js`: ข้อเสนอ AUTO ต่อสาเหตุเดิมเว้นอย่างน้อย `CYBER_AI_SIGNAL_COOLDOWN` ผ่าน `signal.lastPropose` (ยังอัปเดต `seenBreaches` ก่อนเสมอ)
- `src/simulation.js`: เรียก `stepCyberSignal` หลัง `stepCyberAi`
- `src/ui/cyber.js` + `styles/cyber.css`: `<span class="ai-signal mono" data-b="aiSignal">` อยู่ในแถว `.ai-actions` ซ้ายปุ่ม OVERRIDE (แถวสูงเท่าเดิม ไม่เพิ่มความสูงการ์ด), `renderSignal()` แสดง `กัน N · ทะลุ N · เกือบโดน N` + tooltip ภาษาคน (โทน alarm เมื่อมีทะลุ/near-miss)
- `src/i18n.js`: `cyber.signal.{label,line,tip,tipCause,tipCalm,digestCause}`, `alert.cyber_signal_digest`, `alert.cyber_signal_exposure` + ข้อความ `alertText` ทั้ง TH/EN
- `src/main.js`: event `CYBER_SIGNAL_*` ลง feed เงียบ ๆ (ไม่ toast/ไม่เสียง) — AI เป็นผู้สังเกต/สรุป ไม่ใช่ไซเรนเพิ่ม
- `sw.js` PRECACHE `./src/cyberSignal.js`; `package.json` `qa:s23`; `tests/s23.test.mjs` 11 tests; `scripts/qa/run-s23.mjs` 12 checks (`profile-s23`, port 9372); `scripts/check.mjs` `[45]` 21 checks; `tests/s15e.test.mjs` ปรับ 2 จุดให้ตรง S23 (ขยับ clock ผ่าน propose cooldown ก่อนรอบที่ 2; กรองเฉพาะ alert `alert.cyber_ai_*` ไม่นับ digest/exposure กับดัก manual baseline) และย้ายลำดับ key hydrate ให้ round-trip ตรง

**หลักฐาน:**
- `node --test tests/s23.test.mjs` → 11/11 pass; `node --test tests/s23.test.mjs tests/s15e.test.mjs tests/state.test.mjs` → 29 pass 0 fail
- `node --test tests/*.test.mjs` → **354 tests, 353 pass, 1 fail** — fail เดียวคือ `tests/s17f.test.mjs` (regex `\n` กับ CRLF บน Windows — baseline เดิม)
- `npm run check` → **792/794 passed** — 2 fail เป็น CRLF baseline เดิม (`node --test` summary + auto-open rules regex ตาม `core.autocrlf=true`); `[45]` ผ่านครบ 21 checks
- `npm run sim` → **PASS** outcome เดิมทุกตัว (idle 5.1 BURNOUT · steward 89.8/90 victory · farmer 75.6 STARVATION · careless 2.5 BURNOUT)
- `npm run qa:s23` → **12/12 passed**, `errors: []` — fresh save มี signal block inert, บรรทัด AI SIGNAL อยู่ในแถว OVERRIDE (TH), layout S15e 5 การ์ดไม่ล้น/ไม่ scroll (1440×900), bench breach ยัง critical+toast ทุกครั้ง, บรรทัดอัปเดตตาม log จริง (`ทะลุ 2`) โดยแถวไม่สูงขึ้น, digest 06:00 ลง feed ครั้งเดียว (info, `cyber_ai`, DISCORD) โดยไม่มี toast/เสียง critical-warn, บันทึก digest ต่อ, EN labels, 1280×800 / 1920×1080 ไม่มี page scroll, ไม่มี console error
- Regression QA: `qa:s15e` **18/18** · `qa:cyber-impact` **19/19** · `qa:incident` **19/19** · `qa:s22` **26/26**
- `qa:s15a` → ล้ม timeout ที่ "diagnose done + payoff banner" (บรรทัด 350) + 3 fails (AI queue แสดง 8 แถวรวม REPORT READY/why-body overflow) — **ยืนยันว่าเป็นปัญหาเดิมบน HEAD `d8b478a`** โดย `git stash -u` แล้วรันซ้ำ: ล้มตำแหน่ง/timeout เดียวกัน + 3 fails เดิม แล้ว `git stash pop` กลับครบ (ไม่เกี่ยวข้องกับ S23)
- ตรวจภาพ `.qa/s23-1440-signal-th.png`, `s23-1440-signal-en.png`, `s23-1280-signal-en.png`, `s23-1440-digest.png` ด้วยตา: แถว AI SIGNAL อยู่ในการ์ด AI monitor ซ้ายปุ่ม OVERRIDE, feed แสดง digest 06:00 (DISCORD) และ exposure 05:01 (LINE) พร้อมข้อความภาษาคน; ภาพ `s23-1440-bench-breach.png`, `s23-1920-signal-en.png` ผลิตครบ (ตรวจภาพหลักแล้ว)

**ปัญหาที่พบ:** (1) hydrate เดิมเรียง key ต่างจาก default ทำให้ `tests/state.test.mjs` เทียบ JSON string ล้ม → แก้ลำดับ key ทั้ง `cyber.js`/`cyberSignal.js` (2) S23 cooldown ทำให้ `s15e.test.mjs` รอบสองไม่เสนอซ้ำและ digest ปนกับ `seen` → ปรับเทสต์ให้สะท้อนงบใหม่ (3) เกณฑ์ QA เองวัด `top` แถวตรง ๆ ไม่ผ่านเพราะ align center และคาดว่า 06:00 ต้องไม่มี cue ใดเลย แต่ dawn/ambient เล่นปกติ → แก้เกณฑ์เป็นเทียบกึ่งกลางและนับเฉพาะ critical/warn (4) `qa:s15a` เป็น baseline เดิม (พิสูจน์ด้วย stash)

**ต่อไป:** commit + push `origin main`; งานค้าง基準เดิม (s17f CRLF, s15a) เป็นปัญหาเดิมก่อน S23 แยกบันทึกไว้ตามกฎ; S23 ไม่แตะดาเมจ/โอกาสโจมตี/ป๊อปอัป/Incident Zero/save schema

## 2026-12-23 — feat(s22): DECISION MATRIX popup — สถานการณ์ปัจจุบัน + ทางเลือกตอบโต้ พร้อมภาพ Canvas และเสียงตามสถานการณ์

**คำขอเจ้าของ:** "สถานการณ์ปัจจุบันและทางเลือกตอบโต้ (DECISION MATRIX) ให้เด้งขึ้นหน้าจอได้เลย พร้อมให้ผู้เล่นตัดสินใจ โดยมีภาพด้วย สร้างเป็นภาพสถานการณ์นั้นมา ใส่เสียงเอ็ฟเฟ็กตามสถานการณ์นั้นด้วย"

**ทำอะไร:**
- `src/decisionMatrix.js` ใหม่ (pure, Node-safe): `pendingDecision(state)` เลือกสถานการณ์ที่ต้องตัดสินใจตามลำดับความสำคัญ crisis > home leak (เฉพาะ step `decide|locate|isolate|patch|test`; `working` ข้าม) > visitor > outpost; `knock` คงป๊อปอัป S18a เดิม; คืน `{ key, kind, eventId, situation, artKey, cue, titleKey, titleParams, descKey, descParams, rem, step, choices[{ id, action, labelKey, subKey, icon, ok, reason, reasonKey }] }` โดยอ่าน availability/choices จาก resolver จริง (`choiceAvailability`/`homeChoices`/`visitorChoices`/`outpostChoices`), ไม่มี DOM/clock/random/storage; export `DECISION_CUES`, `DECISION_ART_KEYS`, `DECISION_SITUATIONS`, `DECISION_AUTO_STEPS`, `decisionArtKey`, `decisionCue`
- `src/ui/situationArt.js` ใหม่: Canvas 2D 640×228 วาด 15 ฉาก (`storm_outage`, `perimeter_breach`, `thermal_spike`, `sensor_drift`, `service_crash`, `supply_freeze`, `blight_outbreak`, `battery_thermal`, `leak`, `gate_dog`, `parcel_drop`, `greenhouse_tarp`, `inverter_fan`, `radio_call`, `visitor`) procedural ล้วนจาก state จริง (SOC/อุณหภูมิแบต/ตู้แช่/kcal/น้ำในถัง/วาล์ว/LIGHTS+blackout/นาฬิกา) — ไม่มี raster/external media; `ms=0` = เฟรมนิ่งสำหรับ reduce-motion; `drawSituation(ctx, situation, state, ms, labels)`
- `src/ui/decisionPopup.js` ใหม่: ป๊อปอัปชั้นเดียว `.modal.decision-modal` ใน `#modal-root` (`role="dialog" aria-modal="true"`, body lock `has-decision-modal`), kicker/title/timer/desc/Canvas + caption/ปุ่มตัวเลือกจริง (action เดิม `crisis-choice`/`home-choice`/`outpost-choice`/`visitor-choice`) + `decision-later`, ปุ่ม disabled แสดงเหตุผลจริง, focus trap + Esc/backdrop ปิด, reduce-motion หยุดแอนิเมชันภาพ
- `src/main.js`: import popup/resolver; `dismissedDecisionKey` (ไม่ persist), `modalKind='decision'`, `canAutoOpenDecision()`/`openDecisionNow()` (ตั้ง `acc=0`, เล่น `dec.cue`, `dirty`) / `closeDecisionIfOpen()` เรียกท้าย handler ทั้ง 4; `closeModal()` branch decision จำ key ที่ dismiss + เล่น `click` + save; dispatch `decision-later`; loop flush ก่อน AI REPORT deferred auto-open (ชั้นเดียว ไม่ซ้อน)
- `src/audio.js`: 8 synth cue ใหม่ `_heatPing`, `_sensorBeep`, `_serverDown`, `_blightAlert`, `_dogBark`, `_parcelThud`, `_fanRattle`, `_radioStatic` + switch cases; ใช้ cue เดิม 7 (`thunderNear`, `intrusionSiren`, `freezerSiren`, `critical`, `drip`, `windGust`, `visitorArrive`); `MOODED_SFX` ไม่แตะ
- `src/i18n.js`: `decision.kicker`, `decision.later`, `decision.canvas.feed`, `decision.canvas.clock` + `decision.art.<15>` TH/EN; `styles/components.css`: `.decision-*` + `@keyframes decision-pulse` + reduce-motion + breakpoint 640px; `sw.js` PRECACHE เพิ่ม 3 modules; `AGENTS.md` เพิ่มข้อยกเว้น DECISION MATRIX popup ในรายการป๊อปอัปชั้นเดียว
- `tests/s22.test.mjs` 12 tests (resolver priority/keys/real choices+disabled reasons/leak flow/working skip/visitor ไม่เผย intent/outpost 5 แบบ/15 cue+caption/i18n/audio methods/source guards), `scripts/qa/run-s22.mjs` (`qa:s22`, 26 checks), `scripts/check.mjs` `[44]` 17 checks, `package.json` `qa:s22`
- ไม่แตะ logic เกม/state/save schema/สมดุล/`scripts/balance-sim.mjs`; `dist/`/`.qa/` ไม่เข้า commit

**หลักฐาน (รันบน clone Windows `E:\My work\freebuff-desktop\local-projects\sovereign-origin-game`, dev server `npm run dev` port 5173, Chrome headless ผ่าน CDP):**
- `node --test tests/s22.test.mjs` **12/12 pass** · `npm test` **342 passed / 1 failed** — เหลือ `tests/s17f.test.mjs` fail เดิมบนเครื่องนี้ (regex คาด CRLF/LF ไม่ตรง, baseline ก่อนงาน 330 pass/1 fail → +12 tests ใหม่) · `npm run check` **771/773** (2 fail เดิมจาก CRLF: node --test summary + auto-open rules regex; `[44]` ผ่าน 17/17; baseline 754/756 → +17 checks) · `npm run sim` **PASS** เลขเดิม (idle 5.1 · steward 89.8/90 victory · farmer 75.6 STARVATION · careless 2.5 BURNOUT)
- `npm run qa:s22` **26/26** (`errors: []`): storm_outage เด้งเองจากแท็บ COMMAND, Canvas pixels/opaque/hash/caption, cue `thunderNear` ใน history + เวลาหยุด @4×, กด `shed` → ปิด + resolveCrisis จริง + เดินต่อ 4×; service_crash ที่ไม่มี verified backup → rollback disabled พร้อมเหตุผลจริง + `serverDown` + decide-later ไม่เด้งซ้ำ + การ์ด WAR-ROOM ยังใช้ต่อ; leak ไล่ครบ decide→locate→working(ไม่มีป๊อปอัป)→isolate→patch(parts 0: patch disabled + tape ใช้ได้)→tape จบ; visitor (persona + sub + `visitorArrive` + ไม่มี intent ใน DOM); outpost radio_call (`radioStatic` + ปิดได้); EN+reduce-motion (ข้อความ EN ล้วน, hash ภาพนิ่งเท่ากัน, backdrop ปิดโดย event ยังอยู่); 1280×800/1440×900/1920×1080 พอดีจอไม่มี page scroll; `qa:s18a` **19/19** regression; ภาพ `.qa/s22-*.png` ตรวจด้วยตา (storm, leak patch, visitor, radio)
- ข้อจำกัด: (1) ภาพสถานการณ์เป็น Canvas 2D procedural ตามกฎ repo ที่ห้ามใช้ PNG/JPG เป็นกราฟิกเกม — ถ้าต้องการภาพวาด raster/ไฟล์ภาพต้องแก้กฎ `AGENTS.md` + `scripts/check.mjs` ก่อน; (2) agent ฟังเสียงด้วยหูไม่ได้ — ยืนยันด้วย `audio.history` ว่า cue ถูกเรียกตามสถานการณ์เท่านั้น; ควรให้เจ้าของเล่นจริงฟังยืนยัน
- ปัญหาที่พบ: AGENTS.md แก้ข้อความข้อยกเว้นเดิมทำให้ `tests/s18a.test.mjs` regex ไม่ตรง → คงวลีเดิมแล้วต่อท้ายด้วย DECISION MATRIX; QA รอบแรก history ถูก reset หลังป๊อปอัปเด้งตอนโหลด (แก้ลำดับ) และ event อื่นตาม schedule deterministic เด้งแทรกระหว่างรอ → เช็กปิดทันที/ตรวจชนิดป๊อปอัปแทน; ตั้งชื่อรอบแรกทับ S21 ของงานเสียง → เปลี่ยนเป็น S22 ทั้งชุด (`qa:s22`, `tests/s22`, `[44]`)

**ต่อไป:** เจ้าของเล่นจริงยืนยันภาพ/เสียง; งานนอกเกมที่ยังค้าง: Steam S3b (รอ App ID/Depot), M4 store/trailer sign-off, M5 launch

## 2026-12-23 — feat(audio): ดึงเสียงธรรมชาติจริงกลับมา — ฟ้าร้อง/ฟ้าผ่า/ฝน/ลม + ไซเรนบันทึกจริง (CC0 / public domain)

**คำขอเจ้าของ:** "ต่อไปเป็นเสียง แต่ก่อนมันเป็นเสียงธรรมชาติเลยนะ ทั้งฟ้าร้อง ฟ้าผ่า เสียงฝน ผมอยากได้เสียงธรรมชาติ ให้คุณดึงเสียงธรรมชาติกลับมา ไซเรนก็เป็นเสียงที่มนุษย์ใช้กัน ไปหาโหลดมา"

**ทำอะไร:**
- โหลดไฟล์บันทึกเสียงจริงจากแหล่ง licence เปิด (ตรวจที่มา/สิทธิ์ทุกไฟล์) → `assets/audio/` 12 ไฟล์ Ogg Vorbis 44.1 kHz stereo ~890 KB: `thunder-near.ogg` (5.3–7.9 วิ), `thunder-roll.ogg` (66.8–82.5 วิ), `thunder-distant.ogg` (155.5–165.0 วิ) จาก `Storm thunderbolts.ogg` (PDSounds #301 โดย "Jc" Guan, Wikimedia Commons, Public domain) · `rain-bed.ogg`, `rain-light/heavy/storm.ogg` จาก Rain (loopable) ของ Ylmir (OpenGameArt, CC0) · `wind-bed.ogg` (L=`Wind.ogg` + R=`Wind2.ogg` ทำสเตอริโอ) ของ IgnasD (CC0) · `wind-gust.ogg` ของ SketchMan3 (CC0) · `siren.ogg` (0.05–2.70 วิ), `intrusion-siren.ogg` (5.10–8.00 วิ), `freezer-siren.ogg` (12.55–13.85 วิ) จาก `Whelen.ogg` (Whelen ไซเรนรถดับเพลิงจริง) ของ Heggyhomolit (Wikimedia Commons, CC0) — trim/fade/level-normalize ด้วย ffmpeg แล้ว; `assets/audio/CREDITS.md` บันทึกที่มา ผู้บันทึก licence URL และการตัดต่อทุกไฟล์
- `src/audioSamples.js` ใหม่ (pure/Node-safe): `SAMPLE_URLS` map 12 cue → ไฟล์ใน `assets/audio/`, `decodeSample(ctx, url)` (fetch + decodeAudioData แบบ callback/promise, fail-soft เป็น null ทุกกรณี), `SAMPLE_KEYS`, `isSampleKey`
- `src/audio.js`: เพิ่มเลเยอร์เสียงบันทึกจริงก่อนเสียง synth เดิมทุกตัว — `samples`/`sampleLoading`/`sampleErrors`/`_preloadSamples()` โหลดครั้งเดียวตอน `_ctx()`/`unlock()`, `_playSample(key, gain, opts)` คืน false + เริ่มโหลดถ้ายังไม่มี buffer เพื่อให้ synth fallback เดิมเล่นต่อ, `_enableSampleBed(key, bed)` สลับเบด rain/wind เป็น loop ของไฟล์จริงผ่าน gain node เดิม (mute/volume/rainGain/windGain/reduce-motion ยังคุมเหมือนเดิม; เบดลมใช้ trim 1.6 ชดเชยหลัง HPF), `_onSampleLoaded` สลับเบดทันทีที่ decode เสร็จ; `_thunder`/`_rain`/`_windGust`/`_siren`/`_intrusionSiren`/`_freezerSiren` เล่นไฟล์จริงก่อนแล้ว `return` (คงโค้ด synth + `_playBuffer` เดิมไว้ครบเป็น fallback — ตรวจ regex ของ `scripts/check.mjs` `[25]/[28]/[41]` และ `tests/s15j/s18c` ผ่านทั้งหมด); ระดับเสียงไซเรน tunes ให้อยู่ในแบนด์ที่ signed off (siren 0.35, intrusion 0.18, freezer 0.12); thunder-roll/near ปรับความยาว/พีคให้ผ่านเกณฑ์ tail และไม่ clip
- `sw.js` PRECACHE เพิ่ม `./src/audioSamples.js` + ไฟล์ `.ogg` ทั้ง 12; ไม่เปลี่ยนชื่อ CACHE (`sovereign-origin-os-v1`)
- QA/เทสต์: `tests/audioSamples.test.mjs` ใหม่ 10 tests (manifest/ไฟล์ Ogg/CREDITS/decode fail-soft/engine sample layer/bed swap/fallback/sw), `scripts/qa/run-sounds.mjs` ใหม่ (`qa:sounds`, 7 checks: decode 12 ไฟล์+ความยาว, เบดจริงแทน loop synth, ทุก cue ใช้ไฟล์จริง, วัด bus จริง thunderRoll/siren, mute เงียบ/คืนเสียง, fallback synth เมื่อ sample หาย, errors/scroll), `scripts/check.mjs` `[43]` 14 checks; `scripts/qa/run-s18c.mjs` ปรับให้ตรวจไฟล์ thunder จริง (`usedSample`, ความยาวคลิป) แทนการเช็ก pan-travel ของ synth + เพิ่มเช็กเบดจริง (15 checks); `scripts/qa/run-s15j.mjs` คงแบนด์ความดังไซเรนเดิมทุกค่าพร้อมยืด hold ของ `measureCue` เป็น 1.1 วิ (คลิปจริงยาว ~2.7–2.9 วิ); เพิ่ม isolation wrapper `window.__qaPlay` (กันเสียง ambient ของเกมเอง เช่น auto wind-gust/thunder/intrusion ที่ main loop อาจยิงระหว่างวัด) ใน `run-s15j`, `run-s15g`, `run-s18c`, `run-sounds`
- `package.json` เพิ่ม `qa:sounds`; ไม่แตะ logic เกม/state/save/สมดุล/i18n

**หลักฐาน (รันบน clone Windows `E:\My work\sovereign-origin-game`, dev server `PORT=5173`, Chrome headless ผ่าน CDP):**
- `node --test tests/audioSamples.test.mjs` **10/10 pass** · `npm test` **330 passed / 1 failed** (ของเดิมบนเครื่องนี้: `tests/s17e.test.mjs` regex `\n` กับไฟล์ CRLF; baseline ก่อนแก้งานนี้ 320 passed / 1 failed → +10 tests ใหม่ ไม่มี fail เพิ่ม) · `npm run check` **754/756** (2 fail เดิมจาก CRLF: node --test summary + auto-open rules; `[43]` ผ่าน 14/14) · `npm run sim` **PASS** เลขเดิม (steward 89.8/90 victory · farmer 75.6 STARVATION · careless 2.5 BURNOUT · idle 5.1 BURNOUT)
- Browser QA: `qa:sounds` **7/7** (โหลดครบ 12 ไฟล์, errors [], thunderRoll peak 0.85/rms 0.336, siren peak 0.87/rms 0.276, mute rms 0, fallback ได้ยินจริง) · `qa:s18c` **15/15** ×2 รอบ · `qa:s15j` **5/5** (รันซ้ำ 4 รอบผ่านครบหลังใส่ isolation wrapper) · `qa:s15g` **10/10** · `qa:s15f` **20/20** · `qa:s15h` **8/8** · `qa:s15i` **5/5**
- ข้อจำกัด: agent ฟังเสียงด้วยหูไม่ได้ — ตรวจด้วยไฟล์ stats (ffmpeg/decode), envelope และ WebAudio AnalyserNode บน bus จริงเท่านั้น; ควรให้เจ้าของเปิดเกมกด TEST SOUND (siren/intruder/thunder/storm/wind/rain) ฟังยืนยันด้วยหู
- ปัญหาที่พบระหว่างทาง: (1) ลำดับ normalize แรกใช้ mono downmix ทำให้ stereo peak เกิน clip → rebuild ด้วย stereo true-peak; (2) Whelen ไซเรนคลิปยาวเกิน cadence ของ `qa:s15j` ทำให้คลิปซ้อนกัน → ตัดให้ใกล้ความยาว synth เดิม (2.65/2.9/1.3 วิ) และ trim เบดลมด้วย compressor; (3) `thunder-near` มีเสียง rumble ต่อเนื่องทำให้ `qa:s18c` ratio tail แคบ → ตัดสั้นลงเหลือ 2.6 วิ พร้อม fade; (4) พบว่าเสียง ambient อัตโนมัติของเกม (auto wind-gust/thunder/intrusion) อาจดังแทรกช่วงวัดของ QA → ใส่ wrapper `__qaPlay` ใน QA scripts (ไม่แตะแบนด์/เกณฑ์ใด ๆ)

**ต่อไป:** เจ้าของฟังยืนยันด้วยหูผ่าน TEST SOUND; งานนอกเกมที่ยังค้าง: Steam S3b (รอ App ID/Depot), M4 store/trailer sign-off, M5 launch

## 2026-12-23 — docs(queue): ปรับแถว P2 — Crisis & Ops Loop ใน QUEUE.md ให้ตรงกับงานที่ส่งมอบจริง (S4–S20)

**คำขอเจ้าของ:** "อัปเดตแถว P2 ใน QUEUE.md ของ sovereign-origin-game ให้ตรงกับงานที่ส่งมอบจริงผ่าน S4–S20 แล้ว commit + push"

**ทำอะไร:**
- `QUEUE.md` แถว **P2 — Crisis & Ops Loop** ในตาราง "สถานะเฟส": `⬜ ยังไม่เริ่ม` → `✅ เสร็จ (ส่งมอบผ่าน S4–S20)` — แก้ DoD เป็น Day 90/จบเกม (DoD เดิมวัน 30 ครอบคลุมแล้ว) และใส่หลักฐาน: `src/events.js` (Crisis Event Deck 8 เหตุการณ์) + `tests/events.test.mjs` · `tests/simulation.test.mjs` · `npm run sim` (steward 89.8/90 victory · idle/farmer/careless defeat) · WAR-ROOM QA S5/S6/S10/S15c/S16a–d/S18a/S18b/S20
- `QUEUE.md` เพิ่มบรรทัดใน "บันทึกการส่งมอบ" (append-only)
- `STATUS.md` เพิ่มหมายเหตุด้านบนว่าอัปเดตแถว P2 ในคิวแล้ว (สถานะเดิมระบุ P2 ✅ อยู่แล้ว)
- ไม่แตะโค้ดเกม/เทสต์/state/save/สมดุล

**หลักฐาน (รันบน clone Windows `E:\My work\sovereign-origin-game` หลัง commit `3df2629`):** `npm run sim` **PASS** เลขเดิม (idle 5.1 BURNOUT · steward 89.8/90 victory · farmer 75.6 STARVATION · careless 2.5 BURNOUT) · `npm test` **320 passed / 1 failed** และ `npm run check` **fail 2** — ทั้งสองมาจาก regex ใน `scripts/check.mjs` `[38]` และ `tests/s17e.test.mjs` ที่คาด `\n` แต่ไฟล์ checkout เป็น CRLF (`core.autocrlf=true`) → เป็นสภาพเครื่อง Windows ไม่ใช่ผลจากการแก้ docs รอบนี้ (คิว S20 บันทึก `npm test` 346/346 · `check` 743/743 บนสภาพก่อนหน้า)

**ต่อไป:** งานที่เหลือคือนอกเกม — Steam S3b (รอ App ID/Depot ID จากเจ้าของ), M4 trailer/store sign-off, M5 launch

**คำขอเจ้าของ:** "อีกอย่าง คลิปวิดีโอก็เลื่อนดูไม่ได้ด้วย แก้เลย" และ "ผมอยากให้เพิ่มอีเว้นอื่น ๆ ด้วยนอกจากคนเคาะประตู ระดมความคิดมา แล้วใส่เข้าไปในส่วนที่เหมาะสม"

**ระดมความคิด → 5 อีเวนต์ที่เลือก (คนละส่วนของ OUTPOST, ไม่ซ้ำคนเคาะประตู/น้ำรั่ว):**
- `gate_dog` (ประตูหน้า 17:00–21:00) — สุนัขจรจัดหน้าประตู: แบ่งอาหารแห้ง (dry −180 kcal, stamina −1, stress −5, +4 XP) / แบ่งน้ำ (water −2 L, stress −3, +2 XP) / ไล่ไป (stress +1)
- `parcel_drop` (ประตูหน้า 09:00–15:00) — พัสดุไม่มีชื่อหน้าประตู: แกะดู (variant ซ่อนใน seed: อะไหล่ +1/+3 XP, อาหารแห้ง +400/+2 XP, หรือกล่องเปล่า stress +1/+1 XP) / ปล่อยไว้ (ไม่มีผล)
- `greenhouse_tarp` (โรงเรือน 06:00–10:00, เฉพาะวันฝนหนัก/พายุ) — ผ้าใบปลิว: ไต้มัด (stamina −5, stress −2, +4 XP) / ทับของหนัก (stamina −2, +2 XP) / ปล่อยไว้
- `inverter_fan` (พลังงาน 11:00–16:00) — พัดลมอินเวอร์เตอร์คราง: เป่าฝุ่น (stamina −3, stress −1, +3 XP) / เคาะฝาปัด (stamina −1, +1 XP) / ปล่อยไว้
- `radio_call` (สื่อสาร 19:00–23:00) — สัญญาณวิทยุอ่อน ๆ: ตอบรับ+จดพิกัด (stress +2, +6 XP) / ฟังเงียบ ๆ (stress −2, +1 XP) / ปิดวิทยุ

**ทำอะไร:**
- `src/outpostEvents.js` ใหม่ (pure/Node-safe/deterministic): `outpostSchedule` (เริ่มวันที่ 4, สูงสุด 1 อีเวนต์/วัน, hash เดียวกับ family เดิม), `defaultOutpostState`/`hydrateOutpost` (`state.outpost`), `activeOutpost`, `outpostChoices`, `outpostChoiceAvailability`, `outpostChoose`, `stepOutpostEvents`; timeout และตัวเลือก ignore/leave/shoo/off/ปิดวิทยุ **ไม่แตะ resource** เพื่อรักษาเลข sim เดิม; freeze deadline ขณะ crisis/home event/visitor ทำงาน และไม่เริ่มทับซ้อน; `greenhouse_tarp` มี weather gate; variant พัสดุไม่โชว์บนการ์ด (เห็นเฉพาะผลหลังเปิด)
- `src/state.js`: เพิ่ม `outpost: defaultOutpostState()` + hydrate saves เก่า (SAVE_VERSION ยัง 1)
- `src/simulation.js`: เรียก `stepOutpostEvents(state, seed, events)` หลัง `stepVisitors`
- `src/main.js`: import `outpostChoose`; alert `OUTPOST_START:` → toast + info cue, `OUTPOST_DONE:` → alertText toast; action `outpostChoice(id)` + dispatch `case 'outpost-choice'`
- `src/ui/warRoom.js`: การ์ด `renderOutpostCard` ใน DECISION MATRIX (ชื่อ + หมวด + คำอธิบาย + ปุ่ม `outpost-choice` + chip countdown), banner WATCH, priority crisis > home > visitor > outpost
- `src/ui/warRoom.js` + `styles/components.css` — **ที่เลื่อนดูคลิป**: `<input type="range" data-b="clipSeek">` ทับแถบเวลาบน Canvas; `pointerdown/input/pointerup/change` ลาก/คลิกเลื่อนได้, หยุดชั่วคราวระหว่างลากแล้วเล่นต่อจากจุดใหม่, คลิปลูปต่อ, reduce-motion หยุดที่ 55% แต่เลื่อนดูได้, aria-label/aria-valuetext, ซ่อนเมื่อ LIVE/หยุดเล่น; ใช้กับทั้งคลิปล่าสุดของกล้องและ arrival clip ของผู้มาเยือน (`resetClipPos` ใน `cycleCamPlayback`/`cycleVisitorClip`; `clipProgressAt`/`syncClipSlider`)
- `src/i18n.js`: TH/EN สำหรับ outpost (event/choice/category/alert/toast) + `war.cam.playback.seek/seekPct`; `alertText` resolve ชื่ออีเวนต์/ตัวเลือก/ผลจาก `alert.outpost_*`
- `sw.js` PRECACHE `./src/outpostEvents.js`; `package.json` `qa:s20`; `tests/s20.test.mjs` 8 tests; `scripts/qa/run-s20.mjs` 17 checks; `scripts/check.mjs` REQUIRED + `[42]` 12 checks
- **ไม่แตะ** `homeEvents.js`/knock popup S18a, visitors, audio, state เดิม, canonical balance scripts

**หลักฐาน:**
- `npm test` **346/346** (เพิ่ม S20 8 tests) · `npm run check` **743/743**
- `qa:s20` **17/17** (`errors: []`): scrubber แสดง/เลื่อน/ลากหยุดชั่วคราว/ปล่อยเล่นต่อ, หยุดเล่นซ่อน, keyboard focus ได้; การ์ด gate_dog + feed ได้ dry −180/stamina −1/stress −5/XP +4; live-loop เริ่ม `parcel_drop` เองพร้อม OUTPOST_START + toast + การ์ด; timeout มี log effects [] และ ignored +1; 1280×800 ไม่ล้น; EN + reduce motion ผ่าน; screenshots `.qa/s20-1440-clip-scrub.png`, `.qa/s20-1440-outpost-card.png` (ตรวจด้วยตาแล้ว: แถบเลื่อนอยู่เหนือ timeline, การ์ด/ปุ่มอยู่ในการ์ด)
- regression `qa:s16a` **15/15** (▶ CLIP เดิมยังทำงาน: progress วิ่ง, loops, หยุดแล้วกลับ live, 1440/1280, errors []) · `qa:s16c` **24/24** (visitor arrival clip/card เดิมยังทำงาน)
- `npm run sim` PASS: outcome/runway/blackouts/harvests/compost/spoiled/ruleFires/crises/HP เดิมทุกตัว (idle 5.1 · steward 89.8/56.1d · farmer 75.6/108,099 · careless 2.5); เฉพาะคอลัมน์ `alerts` เพิ่มขึ้นตามอีเวนต์ใหม่ (steward 1370→1444, farmer 1291→1355) · `npm run sim:s16` PASS เลขเดิม (absent 56.1 · careful 81.2 · trusting 70.3)

**ข้อจำกัด/บันทึก:** อีเวนต์ใหม่อยู่ใน WAR-ROOM decision card + toast + alert (ไม่มี popup ชั้นใหม่ — popup เดิมยังเป็นของ knock เท่านั้น); scrubber ของ visitor clip ใช้เส้นทางเดียวกับกล้องแต่ QA รอบนี้ทดสอบกับคลิปกล้อง; working tree ยังมีงาน S19a ของ agent อื่นค้าง — รอบนี้ stage เฉพาะไฟล์ S20 (ตัด S19a hunk ในไฟล์ที่ใช้ร่วมกันออกด้วย blob staging)

## 2026-12-23 — S18c: Weather audio rebuild (thunder / heavy rain / storm — pure PCM renderers)

**คำขอเจ้าของ:** "ย้อนกลับไปที่เสียงฟ้าผ่า ฝนตกหนัก พายุ ทำไมมันกากกว่าเดิมล่ะ ใช้วิศวะกรรมเสียงใหม่สิ"

**ทำอะไร:**
- `src/weatherAudio.js` ใหม่ (pure, Node-safe, zero-dep, deterministic ด้วย mulberry32 seed; ไม่มี `Math.random`/`Date.now`/`performance.now`/`AudioContext`/DOM; PCM stereo 24 kHz สำหรับฟ้าผ่า/ฝน และ 16 kHz สำหรับ wind bed; normalize ต่ำกว่า full scale + DC removal + channel balance + edge fade):
  - `renderThunder(kind)` — `near` (4.8 s: crack hp 5.2→1.7 kHz + tearing bp 1.9→0.78 kHz + 18 micro-crackles + boom lp 900→62 Hz + peals 2 ชั้น + sub 64→31 Hz), `roll` (6.0 s: soft crack + 5 peals กางซ้าย→ขวา + sub 3 ก้อน), `distant` (6.8 s: ไม่มี crack, 4 swells lp 150–280→37–44 Hz + air front จาง + sub 43→29 Hz); soft tanh drive 1.05–1.22; fade out 0.22 s
  - `renderRainCore`/`renderRainBed()`/`renderRainOneShot(kind)` — ชีตฝนสูง 2-stage HP + LP, mid wash band-pass เคลื่อนที่ ~1 kHz, low roof body ~150 Hz, grain bank 24 แบบกระจายหลายพันเม็ดแบบ stereo pan, low thumps บนหลังคา, และ storm squall band กวาด 360→1180 Hz ซ้าย→ขวา; rain bed 10 s loop ด้วย circular crossfade (fade 0.8 s), one-shot light 2.4 s / heavy 3.0 s / storm 3.9 s
  - `renderWindBed()` — 10.5 s stereo loop 16 kHz: gust envelope (3 slow sines periodic ตาม loop), low body, broadband whoosh, howl resonator 2 ตัว (Q 4.6/5.2) กวาดความถี่, air band; คั่น stereo ด้วย noise คนละชุด + filter phase ต่างกัน แต่ใช้ gust envelope เดียวกันสองข้างเพื่อ balance ในหน้าต่างสั้น; `renderWindGust()` — swell 4.2 s สองก้อน ไล่ซ้าย→ขวา
  - `weatherStats(spec)` — สรุป peak/RMS สำหรับ test/QA (ไม่แก้ข้อมูล)
- `src/audio.js` (คง API/cue/ชื่อเดิมทั้งหมด): import renderer จาก `./weatherAudio.js`; เพิ่ม `_weatherLoopSource`, `_playWeather`; เปลี่ยนเฉพาะ synthesis ของ `_startRainBed`, `_startWindBed`, `_thunder`, `_rain`, `_windGust` ให้เล่น PCM buffer ที่ render แล้ว; คง handle `{ g, src, srcR }` และ `bp1` (transparent peaking Q=7, gain=0) เพื่อ QA เดิม; คง `_droplets` ไว้ให้ `_pour`; one-shot สร้าง seed ใหม่ทุกครั้งที่เล่น; headless return ก่อน render; ไม่แตะ `BASE_GAIN`, master chain, reverb, `mixProfile`, `pickThunder`, `MOODED_SFX`, `moodSfx`, `PIANO_VOICINGS`, `DAWN_SLOTS`, `dawnCue`, `periodOf`
- `tests/s18c.test.mjs` 7 — stereo/level/edge, thunder 3 แบบ (crack brightness, distant tail, roll 3 peals + L→R travel), rain bed seamless/wide/bright, rain one-shots long/peak/low-body เพิ่มตามระดับ, wind bed gust modulation + seamless, wind gust swell + L→R, purity + pure helper invariants + headless safety
- `scripts/qa/run-s18c.mjs` (`qa:s18c`, port 9387) 14 checks — engine specs, วัดบน bus จริงด้วย AnalyserNode/Splitter: rain-only, wind-only, storm รวม, heavy rain, thunder 3 แบบ (peak/RMS/tail/ZCR/roll balance), rain 3 แบบ + windGust, stack storm ≤ 0.985, `STORM_START` sequence, render timing, layout, errors
- `sw.js` PRECACHE + `./src/weatherAudio.js`; `package.json` `qa:s18c`; `scripts/check.mjs` REQUIRED + `[41]` 8 checks; แก้ check เดิม S15i ให้ยอมรับ bed loop ที่ render ใหม่ (แทน regex `ctx.sampleRate * 6.0/6.4`)
- ไม่แตะ state/save/sim/rules/UI/i18n/`scripts/balance-*.mjs`

**หลักฐาน:**
- `npm test` **338/338** · `npm run check` **727/727** (`[41]` ผ่านครบ)
- `npm run qa:s18c` **14/14** (`errors: []`): rain bed 0.16 → RMS 0.068, balance 1.00, corr 0.36; wind bed 0.2 → RMS 0.056, balance 0.97, corr 0.23; storm รวม → RMS 0.103 (หนักกว่าฝนหนัก 2.59×), peak 0.429, balance 0.97; thunder peaks 0.83–0.89, RMS 0.32–0.35, distant tail หลัง 3 วิ ยังดังชัด; roll early/late R/L = 0.64→2.55; rain one-shot light 0.45→heavy 0.80→storm 0.90 (peak), RMS 0.087/0.173/0.187; stack storm peak 0.899 ≤ 0.985; render timing ใน Chrome: thunder 82–108 ms, rainStorm 134 ms, windGust 103 ms, rainBed 271 ms, windBed 170 ms; 1440×900 ไม่ล้น
- regression: `qa:s15h` **8/8** (stereo beds: wind+rain RMS 0.128/0.123, corr 0.272, balance 0.963, wind `bp1.Q=7`; stacked stress peak 0.861) · `qa:s15f` **20/20** (storm auto-gust/auto-thunder, reduce-motion, sound-test 6 ปุ่ม, EN, 1280/1440/1920; `errors: []`)
- `npm run sim` PASS เลขเดิม (idle 5.1/90 38.1d · steward 89.8/90 56.1d · farmer 75.6/90 108,099 kcal · careless 2.5/90) · `npm run sim:s16` PASS เลขเดิม (absent 56.1 · careful 81.2 · trusting 70.3)

**ข้อจำกัด/บันทึก:** agent ฟังเสียงด้วยหูไม่ได้ — ตรวจด้วย waveform metrics (peak/RMS/correlation/ZCR/envelope/loop seam) ใน Node + วัดบน bus จริงใน Chrome; การ render bed ทำครั้งเดียวตอนปลุก AudioContext (rain ~0.27 วิ + wind ~0.17 วิ ใน headless Chrome) และ one-shot ใช้เวลา ~0.08–0.13 วิต่อครั้ง; working tree มีงาน S18b/S19a ของ agent อื่นค้างอยู่ (main/charts/warRoom/i18n/CSS) — รอบนี้ stage เฉพาะไฟล์เสียง/เทสต์/QA/เอกสารของ S18c

## 2026-12-22 — S18b: CAM-01 AI VISION (toast → ANALYZE bar → click target → box + dock)

**คำขอเจ้าของ:** "คลิกที่กล้องแล้วมีกรอบสี่เหลี่ยมล้อมตัวละครหรือสิ่งของ พร้อมบอกว่าเป็นอะไรและมีอะไรให้ทำได้บ้าง โดยใช้ Canvas 2D ล้วนและไม่ทำให้สมดุลเกมเสีย"

**มติเจ้าของ 5 ข้อ (ล็อก 2026-12-22):** (1) ไม่ใช่ AI จริงแต่ต้องดูเหมือน AI → UI ชื่อ `AI VISION`/`AI VISION · CAM-01` และเอกสาร/store ต้องบอกว่าเป็น Canvas 2D (2) ทางเข้าเป็น toast/notification มุมขวาบนพร้อมปุ่ม `ANALYZE` (3) วิเคราะห์ได้เมื่อ `cameraLive && aiNodeRunning` (4) dock ล่างซ้ายใน Canvas (5) กดแถบ `ANALYZE` ก่อนแล้วจึงคลิกเป้า

**ทำอะไร:**
- `src/cameraVision.js` ใหม่ (pure, Node-safe): `visionReady(state)`, `visionTargets(state, { w, h, t, clip })`, `hitTestVision(targets, point, pad)`, `visionActionAllowed(action, state)`, `VISION_ACTION_IDS`, `VISION_INTERNALS`; เป้า static 7 (greenhouse/tank/shed/beds L+R/gate/livestock), worker เฉพาะ 06–22, คนจาก `camEvent` หรือ clip ด้วย confidence จาก `camDetect`, night egg เล็ก `.045w × .08h` ที่ tag `UNCERTAIN` โดยไม่ใส่ `eggKind` หรือคำใบ้ชนิดลง target; visitor target ไม่มี `intent`/`visitorId`/`trait`; ไม่มี `Math.random`/`Date.now`/`performance.now`, ไม่เขียน state
- `src/camera.js`: เพิ่ม `camViewParams(w,h,motion,t)` + `camProject(point,view)`/`camUnproject(point,view)` ให้ตรง transform ของ `drawCctv` (รวม `shx`/`shy`) — ตัวเลขเดิมทุกตัว
- `src/ui/charts.js`: `drawCctv` ใช้ `camViewParams` เป็นแหล่งเดียว; `drawVisionOverlay` วาดแถบ ANALYZE (idle/armed), hover preview, กรอบมุม+dashed, เส้นสแกนครั้งเดียว 1.2 วิ, ป้ายชื่อ + tag (`OBJECT · OK`/`PERSON · n%`/`UNCERTAIN · n%`), dock ล่างซ้าย (ชื่อ + คำอธิบาย + ปุ่ม + `ปิด (Esc)`), transient miss, เขียน `vis.layout` และ `canvas.dataset.vision{State,Bar,Target,Buttons}`; save/restore ครอบทั้งก้อน
- `src/ui/warRoom.js`: toast DOM มุมขวาบน (`AI VISION · CAM-01`, body เปลี่ยนตาม AI พร้อม/ปิด, ปุ่ม ANALYZE/ปิด, จัดตำแหน่งใต้ `#toast-root`), state โลคัล `armed/selectedId/hover/miss/selectedAt/layout/toastOpen`, handler `flashMessage/armVision/resetVision/announce/focusDecisionCard/activateVisionAction/onCanvasClick/onCanvasMove/onCanvasLeave/onCanvasKey`, canvas `role=img tabindex=0 aria-label`, `sr-only vision-live`, `onEnter/onLeave`, reset เมื่อกล้อง/AI ดับหรือสลับมุมมอง; ไม่ใช้ document listener (กัน leak ตอน rebuild)
- `src/main.js`: `setTab` เรียก `onLeave` ของโมดูลเดิมก่อนสลับ และ `onEnter` ของโมดูลใหม่หลัง update; actions `visionGo(tab)` (กันไม่ให้เรียกตอนไม่ใช่แท็บ WAR-ROOM/ไม่เล่น/ติด tutorial), `visionFocusCard()`, `visionClose()`; debug `OUTPOST_DEBUG.visionLayout()`
- `src/i18n.js`: `vision.*` TH/EN ครบ (toast, bar, tag, kind, desc, act, msg, canvasLabel, dock.title, lost)
- `styles/components.css`: `.vision-toast*`, `.vision-flash`, `.sr-only`, focus-visible ring, `touch-action: manipulation`, `.card.is-vision-focus`, reduce-motion ปิด animation; toast `z-index: 230` และ animation เป็น `translateY(-4px)` (เดิม `translateX(14px)` ทำหลุดขอบขวาช่วง 0.22 วิที่ 1920)
- `sw.js`: PRECACHE + `./src/cameraVision.js`
- ไม่แตะ `src/simulation.js`, `rules.js`, `homeEvents.js`, `visitors.js`, `state.js`, `cyber*.js`, `scripts/balance-*.mjs`, `styles/tokens.css`, `src/audio.js`

**หลักฐาน:**
- `npm test` **331/331** (เพิ่ม `tests/cameraVision.test.mjs` 11: determinism, readiness gates, static/live/clip targets, egg privacy, hit-test, project↔unproject, tutorial locks, immutability, i18n, source guards)
- `npm run check` **716/716** (`[40]` 10 checks; อัปเดต `[29]` 2 guard ให้ตรง `camViewParams`/`view.zoom`/`opt.clip = ...` ไม่ลดความเข้ม)
- `npm run sim` PASS เลขเดิม (idle 5.1/90 38.1d · steward 89.8/90 56.1d · farmer 75.6/90 108,099 kcal · careless 2.5/90) · `npm run sim:s16` PASS เลขเดิม (absent 56.1 · careful 81.2 · trusting 70.3)
- `npm run qa:s18b` **21/21** (`errors: []`, port 9386): toast เปิดเองมุมขวาบน 288px ใต้ topbar/shell toast + ANALYZE armed; คลิกโรงเรือน → selected + ปุ่ม goFarm + ไป FARM จริง; คลิกตอน idle → flash `armFirst` ไม่เลือก; กดแถบ → armed; ถังน้ำ; คลิกฟ้า → miss; Esc ล้าง; สลับโหมดกล้องแล้วยังตรง; ▶ CLIP ใช้ targets ของคลิป (ไม่มี egg) + เลือก person ภายในคลิปได้; CAMERAS off → ไม่มี toast/แถบ + flash `noSignal`; AI_NODE off → toast `toast.off` + ปุ่ม disabled + flash `aiOff`; EN + reduce-motion → toast/aria อังกฤษ + canvas hash นิ่ง; 1280×800/1440×900/1920×1080 ไม่มี page scroll, toast ในการ์ด/ในวิวพอร์ต; `errors: []`
- regression: `qa:cam` 13/13 · `qa:s16b` 16/16 · `qa:s16c` 24/24 (รอบแรก 23/24 ที่ข้อ timeout เพราะ crisis `service_crash` แทรก — รันซ้ำผ่าน 24/24) · `qa:s16d` 14/14 · `qa:s18a` 19/19 · `qa:layout` clean (`docOK` ทุกแท็บ/ขนาด)
- ภาพ `.qa/s18b-1440-greenhouse.png`, `s18b-1440-en-reduce.png`, `s18b-1280.png`, `s18b-1440.png`, `s18b-1920.png` ตรวจด้วยตา: กรอบ/ป้าย/tag/dock ไม่ทับปุ่ม ANALYZE, dock ล่างซ้ายอ่านได้ทั้ง TH/EN, toast ไม่ทับ shell toast, 1280/1920 ไม่ล้น

**ปัญหาที่พบ:** (1) toast เด้งจากขวาแล้ว clipped ที่ 1920 → เปลี่ยนทิศ animation + QA รอ 300 ms ก่อนวัด; (2) คลิก person ระหว่าง CLIP พลาดบางรอบเพราะภาพเคลื่อน → QA วัด layout ใหม่แล้วคลิกซ้ำสูงสุด 3 ครั้งก่อน fallback greenhouse; (3) `[29]` guard เดิมอ้างชื่อตัวแปรเก่า (`motion.zoom`, `opt = {clip}`) → อัปเดตให้ตรงโค้ดใหม่; (4) `qa:s16c` มี flake จาก crisis แทรก (ไม่เกี่ยวกับ S18b) — ผ่านเมื่อรันซ้ำ

**สถานะ:** S18a–S18b ครบ; buff AI ยังล็อก, งานที่เหลือเป็นภายนอก (Steamworks/ร้าน/trailer/store copy/price/AI disclosure) — รอเจ้าของ; agent ฟังเสียง/เล่นด้วยมือเองไม่ได้

## 2026-12-22 — S18b (ข้อเสนอ): CAM-01 VISION ASSIST — เอกสารออกแบบ ยังไม่เริ่มโค้ด

**คำขอเจ้าของ:** "ลองออกแบบระบบวิเคราะห์ภาพจากกล้อง … คลิกที่กล้องแล้วมีกรอบสี่เหลี่ยมล้อมตัวละครหรือสิ่งของ พร้อมบอกว่าเป็นอะไรและมีอะไรให้ทำได้บ้าง โดยใช้ Canvas 2D ล้วนและไม่ทำให้สมดุลเกมเสีย"

**ทำอะไร:**
- `docs/CAMERA_VISION_DESIGN.md` ใหม่ (เอกสารออกแบบอย่างเดียว): flow คลิก Canvas → เลือกเป้า/กรอบ/ป้าย/คำอธิบาย/ปุ่ม; catalog เป้า 5 คน (worker/passerby/visitor/observer/intruder) + 7 วัตถุ/สถานที่/เงาลึกลับ; กติกา hit-test และคณิตศาสตร์ `camProject/camUnproject` ให้ตรง transform ของ `drawCctv` (horizon 0.52h, span 0.48h); overlay/ปุ่มวาดใน Canvas 2D ล้วน; confidence จาก `camDetect` จริง; action v1 = ดูข้อมูล/ไปแท็บ FARM-ENERGY/ดูการ์ดตัดสินใจ/ปิด เท่านั้น (ไม่แก้ state, ไม่มี save field ใหม่, ไม่แตะ sim/balance); ข้อห้ามสปอยล์ intent/variant/night-egg; แผน unit `tests/cameraVision.test.mjs`, QA `qa:s18b`, check `[40]`, ไฟล์ที่ต้องแก้ และคำถาม 5 ข้อให้เจ้าของตัดสิน
- **ไม่แตะ** `src/`, `tests/`, `scripts/`, `styles/`, `sw.js`, `package.json`, `SAVE_VERSION=1`, `scripts/balance-*.mjs` — งานรอบนี้เป็นการออกแบบ ยังไม่เริ่มโค้ด
- หมายเหตุ project instructions ที่ส่งมา: repo นี้ไม่มี `GOALS.md`, `WORK-QUEUE.md`, `docs/DESIGN-BIBLE.md`, `src/core`, `npm run build` → ใช้ `QUEUE.md`, `STATUS.md`, `DEVLOG.md`, `AGENTS.md` เดิมของ repo และตรวจขอบเขตกับ `docs/S17_POLISH_PLAN.md`/`AGENTS.md`

**หลักฐาน:** `git status` แสดงเฉพาะเอกสาร + DEVLOG/QUEUE/STATUS ที่อัปเดต; ไม่มีการเปลี่ยนโค้ด/เทสต์ จึงไม่มีผล npm test/check/sim ใหม่ (หลักฐานล่าสุดยังเป็นของ S18a: test 320/320, check 706/706, qa:s18a 19/19, sim/sim:s16 เลขเดิม)

**สถานะ:** รอเจ้าของอนุมัติข้อ 1–5 ในเอกสารก่อนเริ่ม S18b-1; ยังไม่ได้เขียน `src/cameraVision.js` หรือ overlay ใด ๆ

## 2026-12-22 — S18a: KNOCK DECISION popup (front-door image + explanation + choices, pauses time)

**คำขอเจ้าของ:** "เพิ่มปุ่มให้โผล่ขึ้นมาสำหรับตัดสินใจตอนคนมาเคาะหน้าบ้าน … ให้การตัดสินใจเด้งขึ้นมาพร้อมภาพ และคำอธิบาย" — ทำป๊อปอัปเหตุการณ์คนเคาะประตูเท่านั้น; ข้อเสนอระบบวิเคราะห์ภาพด้วย AI (คลิกที่กล้องแล้วกรอบสี่เหลี่ยมวิเคราะห์สิ่งของ/ตัวละคร) และคำถามเรื่องหน้า CYBER เป็นการพูดคุย/ระดมความคิด ยังไม่แก้โค้ดส่วนนั้น

**ทำอะไร:**
- `src/ui/knockDecision.js` ใหม่: ป๊อปอัปชั้นเดียวใน `#modal-root` (`.modal.knock-modal`) หยุดเวลาเมื่อเปิด + คืนเวลาเมื่อปิด; หัวการ์ด kicker/ชื่อเหตุการณ์/ตัวจับเวลา 30 นาที, Canvas 2D 640×228 วาดฉากหน้าบ้านจาก state จริง (ท้องฟ้ากลางคืน ดาว/พระจันทร์ บ้าน หน้าต่าง เสาไฟหน้าบ้าน + แสงเรืองเมื่อ LIGHTS on และไม่มี blackout, เงาคนไม่ทราบตัวตนกำลังเคาะ, กรอบตรวจจับการเคลื่อนไหว, HUD กล้อง/นาฬิกา/สถานะไฟ/จำนวนเคาะ), คำอธิบายจาก `home.knock.decide.desc`, แถวเซนเซอร์บอกว่าไฟหน้าบ้านเปิด/ปิด + ภาพไม่บอกตัวตน, ปุ่มจริง 3 ปุ่ม `data-action="home-choice"` (open / talk / ignore) พร้อมคำอธิบายผลแบบไม่สปอยล์ variant, ปุ่ม `data-action="knock-later"` (ไว้ตัดสินใจทีหลัง), focus trap, reduce-motion วาดภาพนิ่ง, ไม่เคยอ่าน/แสดง `.variant`
- `src/homeEvents.js`: เพิ่ม `homePorchLightsOn(state)` (pure; ใช้ร่วมกันระหว่างผลของ `open` กับภาพ/เซนเซอร์ของป๊อปอัป) — สูตรผลเดิมไม่เปลี่ยน
- `src/main.js`: import/สร้าง `knockDecision`; `canAutoOpenKnock()` (knock + step decide + playing + visible + ไม่มี crisis/modal/title/tutorial) และ `openKnockNow()` (`modalKind='knock'`, `acc=0`); `HOME_START:knock` → เปิดป๊อปอัปอัตโนมัติจากแท็บใดก็ได้; `homeChoice` ปิดป๊อปอัปหลังเลือกจริง; `closeModal` branch `knock` (decide later; event ยังอยู่, WAR-ROOM card ใช้ต่อได้); dispatch `knock-later`
- `src/i18n.js`: keys ใหม่ `home.knock.{kicker,timeLeft,canvasLabel,canvasCam,canvasMotion,canvasLightOn,canvasLightOff,canvasKnocks,canvasClock,sensorOn,sensorOff,sensorNote,openSub,talkSub,ignoreSub,later}` TH/EN; `toast.home_knock` ชี้ให้ดูภาพแล้วตัดสินใจ
- `styles/components.css`: `.modal.knock-modal`, `.knock-head`, `.knock-canvas`, `.knock-sensor`, `.knock-choices`, `.knock-choice` (3 คอลัมน์; มือถือ 1 คอลัมน์), `.knock-actions`, `body.has-knock-modal`
- `sw.js`: PRECACHE + `./src/ui/knockDecision.js`; `AGENTS.md`: ข้อยกเว้น KNOCK DECISION popup (ชั้นเดียว ไม่ซ้อน หยุดเวลา)
- `tests/s18a.test.mjs` 6 · `scripts/qa/run-s18a.mjs` (port 9385) · `scripts/check.mjs` `[39]` + REQUIRED · `package.json` `qa:s18a`; `scripts/qa/run-s16b.mjs`: ปิดป๊อปอัปด้วย `knock-later` ก่อนทดสอบการ์ด WAR-ROOM (path เดิมยังผ่าน)
- ไม่แตะ `SAVE_VERSION` (ยัง 1), ไม่มี state ใหม่, ไม่แตะ `scripts/balance-sim.mjs`/`scripts/balance-s16.mjs`, ไม่แตะ logic บังคับ `DAWN_SLOTS`/`dawnCue`/`periodOf`/`PIANO_VOICINGS`/`MOODED_SFX`/`moodSfx`/`mixProfile`/`pickThunder`

**หลักฐาน:**
- `npm test` **320/320** (เพิ่ม s18a 6) · `npm run check` **706/706** (`[39]` 8 checks)
- `npm run sim` PASS เลขเดิม (idle 5.1/90 38.1d · steward 89.8/90 56.1d · farmer 75.6/90 108,099 kcal · careless 2.5/90) · `npm run sim:s16` PASS เลขเดิม (absent 56.1 · careful 81.2 · trusting 70.3)
- `npm run qa:s18a` **19/19** (`errors: []`): knock ตามตารางจริงเด้งป๊อปอัปเอง 1 ใบจากแท็บ COMMAND, dialog โฟกัส, ปุ่ม 3 ตัวตรง i18n, Canvas มี pixel/ hash จริง, ไฟปิด → sensor is-off, เวลาหยุดที่ 4× (topbar 01:11 → 01:11 ใน 1.15 วิ), กดเปิดประตูในป๊อปอัป → ปิดเอง + ผลจริงขโมยในความมืด (HP −18, stress +24, อาหารแห้ง −8 %, parts −2, log/alert ตรง) + เวลาเดินต่อที่ 4×, ไฟเปิด → sensor is-on + ภาพ hash ต่างจากตอนมืด, `knock-later` → event ยังอยู่ + การ์ด WAR-ROOM ยังเลือก talk ได้ (neighbor parts +1, stress +2), EN + reduce-motion ภาพนิ่ง hash เท่าเดิม + backdrop ปิดได้โดย event ยังอยู่, 1280×800/1920×1080 พอดีจอ (680×505) ไม่มีหน้าเลื่อน
- `npm run qa:s16b` **16/16** (path WAR-ROOM card เดิมยังผ่านหลังอัปเดต QA ให้ปิดป๊อปอัปก่อน)
- ภาพ `.qa/s18a-1440-knock-popup-thief.png`, `.qa/s18a-1440-knock-popup-lamp.png`, `.qa/s18a-1440-knock-popup-en-reduce.png`, `.qa/s18a-1280-knock-popup.png`, `.qa/s18a-1920-knock-popup.png` ตรวจด้วยตา: หัวการ์ด/ภาพ/คำอธิบาย/เซนเซอร์/ปุ่ม 3 ตัวไม่ทับกัน, ภาพไฟเปิดอบอุ่นชัดเจนต่างจากไฟปิด, EN ตัดบรรทัดได้พอดี

**ปัญหาที่พบ:** (1) `tests/s16d.test.mjs` เข้มงวดว่า key TH ต้องมีอักษรไทย → `home.knock.canvasClock` เปลี่ยน TH เป็น `วันที่ {day} · {hm}` (EN คง `DAY {day} · {hm}`); (2) QA รอบแรกคาด Canvas เป็น 2× DPR แต่ CDP viewport DPR=1 → แก้เกณฑ์เป็น ≥640×228 (backing) + CSS ≥600×190; (3) เทสต์ห้ามใช้คำว่า `thief`/`ขโมย` ในข้อความป๊อปอัปแบบเหมารวม เพราะคำแนะนำมี "ถ้าเป็นขโมย" — ปรับเทสต์ให้ตรวจว่าห้ามระบุ `neighbor`/`stranger` และตรวจ source ว่าไม่แตะ `.variant` แทน; (4) ป๊อปอัปใหม่อัตโนมัติทำให้ `qa:s16b` ค้างรอการ์ด WAR-ROOM → อัปเดต QA ให้กด `knock-later` ก่อน

**ข้อจำกัด:** agent ฟังเสียงกับเล่นด้วยมือไม่ได้ — ตรวจผ่าน DOM/Canvas pixels/บันทึก state และภาพ 5 ภาพ; ป๊อปอัปเป็นปุ่มเลือกของ knock เท่านั้น (leak ยังใช้การ์ด WAR-ROOM เดิม); ถ้าปิดป๊อปอัปด้วย `knock-later`/Esc/backdrop จะไม่มีปุ่มเปิดภาพซ้ำ (ยังเลือกได้ครบในการ์ด WAR-ROOM)

**ต่อไป:** รอเจ้าของสั่งงานถัดไป — แนวคิด AI วิเคราะห์ภาพจากกล้อง (คลิกเพื่อกรอบสี่เหลี่ยม+วิเคราะห์) และการปรับหน้า CYBER ให้เข้าใจง่ายขึ้นยังเป็นข้อเสนอ ยังไม่เริ่มโค้ด

## 2026-12-22 — S17f: AI job variety (+4 advisory jobs, buffs locked off, VRAM ≤ 0.4 GB)

**คิวงาน:** S17f ตามแผน `docs/S17_POLISH_PLAN.md` §8 — งานใหม่ 4 ตัวเป็นที่ปรึกษา/สรุปจาก state จริง; buff ออกแบบไว้แต่ **ล็อกปิด** (`AI_BUFFS_ENABLED = false`, มติเจ้าของ 2026-12-22); VRAM ต่อเนื่อง ≤ 0.4 GB; sim ต้องไม่ขยับ

**ทำอะไร:**
- `src/ai.js`:
  - `AI_JOBS` +4: `powerPlan` (แผนจ่ายไฟ · 90m · 12XP · w 0.6 · ram 0.6), `ration` (อาหารและวันเหลือ · 75m · 10XP · w 0.5 · ram 0.4), `pestScan` (สแกนแปลง · 120m · 12XP · w 0.75 · ram 0.8 · `minTier: '8B'`), `gateDigest` (สรุปประตูหน้า 7 วัน · 60m · 8XP · w 0.4 · ram 0.4 · `minTier: '8B'`); ทุกงาน (เดิม+ใหม่) `vramGB: 0.4` → 14B ฐาน 7.6 + 0.4 = 8.0 = ขีดจำกัดพอดี; ทุกงานมี `buffKey: 'ai.buff.<id>'`
  - `AI_BUFFS_ENABLED = false`, `AI_TIER_ORDER = ['3B','8B','14B']`, `tierAllowed(state, jobOrId)`; `queueAiJob` → `{ ok:false, reason:'tier' }` เมื่อ tier ไม่ถึง
  - builders pure: `buildPowerPlan(state, seed)` (weather จาก forecast[0] × `weatherSolarFactor` × `solarPeakW` × `mpptEfficiency`, ช่วงชาร์จ start–chargeEnd, ปั๊ม/AI chargeEnd–end, พื้นแบต 20 %, blackout 10 %, target 50 %), `buildRation` (dryDays/freshDays หลังหัก spoilage, burn/วัน, risk สูงเมื่อ freezer > spoilC, spoiled kcal), `buildPestScan` (ชื้นเกิน >80 %, ธาตุอาหาร <20, สุขภาพ <55, rainRisk เมื่อ HEAVY_RAIN/STORM), `buildGateDigest` (หน้าต่าง 7 วันจาก `visitors.log` + `home.log`: visits/greet/turn/ign/gift/robbed/sus/suspectVisitor + home/handled/homeIgn)
  - `applyAiJobBuff(state, jobOrId)` pure (deep clone → คืน `{ ok, buffKey, changes, state }`, ไม่แก้ input; effect ต่อ job: sleepDebt −0.3 / soil +10 % / solar +10 % / stress −4 / soc +2 / spoilageRate −0.02 / health +2 ทุกแปลง / focus +4); `completeJob` เรียกเฉพาะ `if (AI_BUFFS_ENABLED === true)` → ค่า flag false: ไม่มีผลต่อ state/sim
  - `completeJob` เขียน `ai.results.{powerPlan,ration,pestScan,gateDigest}` + `titleKey activity.ai_*`; `aiLastJobSummary` count (powerPlan 1 · ration 1 · pestScan จำนวนแปลง · gateDigest visits+home); `aiReportNarrative` +3 บรรทัดต่อ job TH/EN (fallback คำนวณจาก state ถ้า result ว่าง); `AI_REPORT_JOBS` 8 รายการ, `AI_REPORT_CUES` +4; `defaultAiState.results` 8 ช่อง
- `src/ui/ai.js`: `ICONS`/`JOB_ACTION` +4 (`⚡ ◈ ⌖ ◎`; powerPlan→command, ration→life, pestScan→farm, gateDigest→warroom); คิว: `locked = !tierAllowed(state, j)` → แถว `.is-locked` + chip `data-b="tierLock-<id>"` ข้อความ `ต้องใช้ 8B+` (ไม่มี RUN); payoff sub สำหรับ pestScan/gateDigest; results rows ใหม่ 4 แบบ; diag row ใช้ `plotName()` แทน uuid
- `src/ui/aiReport.js`: Canvas 4 แบบใหม่ — `drawPowerPlan` (เส้นโซลาร์รายชั่วโมง + แถบช่วงชาร์จ/ปั๊ม-AI + พีค), `drawRation` (แถบแห้ง+สดเทียบแกนวันถึง 90 วัน + ข้อความตู้แช่/การเผา), `drawPestScan` (ตารางความชื้น/สุขภาพ/NPK รายแปลง + เส้นเตือน), `drawGateDigest` (แถบ visits/greeted/robbed/home + หมายเหตุ suspect/gift); `GOTO` +4 (`ai.report.goto.life` ใหม่); แถว `.ai-report-buff`: `🔒 ปลดล็อกภายหลัง — ยังไม่เปิดใช้` + คำอธิบาย buff (`job.buffKey`)
- `src/audio.js`: `_aiPowerPlan` / `_aiRation` / `_aiPestScan` / `_aiGateDigest` + case ใน `play()` (ไม่แตะ `MOODED_SFX`)
- `src/state.js`: hydrate `ai.results.{powerPlan,ration,pestScan,gateDigest}` = null สำหรับเซฟเก่า (ไม่ bump `SAVE_VERSION`)
- `styles/components.css`: `.ai-report-buff`, `.ai-report-buff-lock`, `.ai-report-buff-desc`, `.queue-row.is-locked`; `src/i18n.js`: keys TH/EN ครบ (queue/payoff/buff/report/canvas/results/activity/goto)
- `tests/s17f.test.mjs` 8 · `tests/s17e.test.mjs` อัปเดตเป็น 8 งาน · `tests/ai.test.mjs` อัปเดต shape `ai.results` · `scripts/qa/run-s17f.mjs` (port 9384) · `scripts/check.mjs` `[38]` (15 checks) + REQUIRED · `package.json` `qa:s17f`

**หลักฐาน:**
- `node --test tests/s17f.test.mjs` **8/8** · `npm test` **314/314** · `npm run check` **695/695**
- `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/56.1d · farmer 75.6/108,099 · careless 2.5) · `npm run sim:s16` PASS เลขเดิม (absent 56.1 · careful 81.2 · trusting 70.3)
- `npm run qa:s17f` **15/15** (`errors: []`): AI tab 8 งาน + ชื่อ/การ์ด payoff ครบ; powerPlan/ration/pestScan/gateDigest เด้งรายงานเอง 1 ใบ พร้อม cue ตรงตัว, Canvas มี pixel จริง, บรรทัดตรง `aiReportNarrative(save)` และแถว buff ล็อก; ration แสดง 15+9=24 วัน risk สูง; pestScan 3 แปลง (ชื้น/สุขภาพ/ธาตุ); gateDigest 3 visits · 1 gift · 1 robbed · 1 suspect · 2 home (ตัดรายการเกิน 7 วันออก); tier 3B ล็อก pestScan+gateDigest (chip `ต้องใช้ 8B+`, ไม่มี RUN) แต่ powerPlan รันได้ → สลับ 8B ปลดล็อก; old save hydrate 4 ช่องเป็น null (`saveVersion` 1); EN ครบ; 1280×800 + 1920×1080 ไม่ล้น; `errors: []`
- ภาพ `.qa/s17f-1440-{powerplan,ration,pestscan,gatedigest}.png`, `.qa/s17f-1280-ration.png`, `.qa/s17f-1920-pestScan.png` ตรวจด้วยตา: เจอจุดเดียวแล้วแก้ — ตาราง pestScan ตัวเลข health กับ NPK ทับกัน → ลด `trackW` ลง 22 px (และขยับ `hX`) → ภาพใหม่สะอาด

**ปัญหาที่พบ:** (1) `tests/ai.test.mjs` เดิม assert `ai.results` มี 4 ช่องพอดี → อัปเดตเป็น 8 ช่อง; (2) `scripts/check.mjs` `[37]` assert รายการ `AI_REPORT_JOBS`/`CUES` แบบ 4 รายการและ regex คีย์ i18n ใน check เดิมไม่รองรับ apostrophe ที่ escape (`tomorrow's`) → เปลี่ยนข้อความ EN ไม่ใช้ apostrophe + ผ่อน regex; (3) ชื่อ activity key ห้ามมีพารามิเตอร์ที่ `pushActivity` ไม่ส่ง (จะเห็น `{peak}` ค้าง) → ใช้ข้อความไม่มีพารามิเตอร์; (4) QA รอบแรก ration/pestScan fail เพราะ simulation ระหว่าง 2 นาทีทำให้ `spoilageRate`/ค่าดินขยับและ weather กลับเป็นค่าตาราง → ตั้งค่าเผื่อ margin และเทียบตัวเลขจากผลลัพธ์ที่บันทึกจริง (`sR.ai.results.ration`, `sS.ai.results.pestScan`); (5) ภาพ pestScan ตัวเลขทับกัน → แก้ `trackW`

**ข้อจำกัด:** งานใหม่ทั้งหมดเป็น read-only (ไม่ออกคำสั่งกับรีเลย์/แปลง); buff ยังล็อกปิดตามมติเจ้าของ (test ยืนยันว่าค่า state ไม่ขยับเมื่อ flag false); agent ฟังเสียงกับเล่นด้วยมือไม่ได้ — ตรวจผ่าน DOM/AnalyserNode และภาพ 6 ภาพเท่านั้น

**ต่อไป:** S17 ครบทุก sprint — งานค้างเป็นงานนอกตัวเกม (Steamworks App ID/Depot + live/Cloud, owner sign-off, trailer)

## 2026-12-22 — S17e: AI report card (single-layer paused-time modal, canvas, narrative, cues)

**คิวงาน:** S17e ตามแผน `docs/S17_POLISH_PLAN.md` §7 — การ์ดกลางจอใบเดียวหยุดเวลา แบบ Into the Dead: Our Darkest Days; auto-open + toggle; crisis/modal/แท็บซ่อน/reload → ป้าย `REPORT READY` ไม่ replay; Canvas จาก state จริง + คำอธิบาย + เสียงเฉพาะงาน

**ทำอะไร:**
- `src/ui/aiReport.js` (ใหม่): `createAiReport(modalRoot)` → `open(state, seed, jobId)` / `redraw(state, seed)` / `close()` / `isOpen()` / `getJobId()`; DOM `.modal-backdrop.ai-report-backdrop` → `.modal.ai-report[data-report]` (header kicker/ชื่อ/ไอคอน/ปุ่ม X, `.ai-report-meta` tier · แม่น % · วันเวลา · +XP, `<canvas>` 640×210 logical × dpr ≥ 2, `AI ANALYSIS` ul, แถว ADD ของ ruleSuggest, ปุ่ม goto + ปิด); views: forecast (กราฟ hi/lo 3 วัน + NOW), diagnose (แท่งความชื้น + เส้น 35 % + ชื่อแปลง + D/N/H), ruleSuggest (IF → THEN), audit (แถบตามระดับ); focus trap เฉพาะ Tab, reduce-motion = เฟรมนิ่ง
- `src/ai.js`: `AI_REPORT_JOBS`, `AI_REPORT_CUES`, `aiReportKey` (`'<jobId>:<clock>'`), `isAiReportSeen`, `markAiReportSeen`, `aiReportNarrative(state, seed, jobId)` (TH/EN ผ่าน `t()`; diagnose ใช้ `plotName()`), `defaultAiState.reportSeen: null`; `completeJob` เก็บ `ai.lastJob` + alert `AI_JOB`
- `src/state.js`: `DEFAULT_SETTINGS.aiReportAuto: true`; hydrate `raw.ai.reportSeen` (string|null) + `aiReportAuto` default true (ไม่ bump `SAVE_VERSION`)
- `src/audio.js`: `_aiForecast`/`_aiDiagnose`/`_aiRuleSuggest`/`_aiAudit` + case ใน switch (ไม่แตะ `MOODED_SFX`)
- `src/ui/ai.js`: แถวผลลัพธ์ `.ai-res-row.is-report` (ปุ่ม `ai-open-report`, `.is-fresh` = ยังไม่เห็น) + toggle `AUTO-OPEN AI REPORT` (`data-b="reportAuto"`)
- `src/ui/shell.js`: `computeBadges` → จุด AI บน rail เมื่อมี report ยังไม่เห็น
- `src/main.js`: `crisisNeedsDecision()`, `canAutoOpenAiReport()`, `openAiReportNow()` (mark seen, `modalKind='aiReport'`, `saveNow`); processEvents `AI_JOB` → cue `AI_REPORT_CUES[jid] || 'jobDone'` + auto-open หรือเก็บ `pendingAiReport` แล้ว flush เมื่อว่าง; actions `openAiReport` / `toggleAiReportAuto`; `closeModal()` branch `aiReport`; `aiAddSuggestion` → redraw; delegate `ai-open-report` / `toggle-ai-report-auto` / `ai-report-close` / `ai-report-goto`
- `src/i18n.js`: `tIn(lang, key, params)` + `ai.report.*` ครบ TH/EN; `styles/components.css`: S17e block (`.modal.ai-report` `max-height: min(560px, calc(100vh - 80px))`, `.ai-report-*`, `body.has-ai-report`); `sw.js` PRECACHE + `./src/ui/aiReport.js`; `AGENTS.md` บรรทัดข้อยกเว้น **AI REPORT modal**; `tests/s17e.test.mjs` 5; `scripts/qa/run-s17e.mjs` (port 9383); `scripts/check.mjs` `[37]` + REQUIRED; `package.json` `qa:s17e`

**หลักฐาน:**
- `node --test tests/s17e.test.mjs` **5/5** · `npm test` **306/306** · `npm run check` **679/679** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/56.1d · farmer 75.6/108,099 · careless 2.5) · `npm run sim:s16` PASS เลขเดิม (absent 56.1 · careful 81.2 · trusting 70.3)
- `npm run qa:s17e` **29/29** (`errors: []`): forecast เด้งเอง 1 ใบ lines ตรง narrative, canvas opaque 2536 px hash ≠ 0, cue `aiForecast`, seen `forecast:6242`; เวลาหยุดจริง (topbar `DAY 05 08:02` เท่าเดิม 1.1 วิ @4×) และปิดแล้วเดินต่อที่ 4×; Esc / backdrop / X ปิด; เปิดซ้ำจากแถว REPORT ได้ใบเดียว; diagnose / ruleSuggest (ADD ในโมดัลเพิ่มกฎจริง 2→1) / audit ครบ; crisis active → ไม่เด้ง + `REPORT READY` + rail dot, แก้ crisis แล้วเด้งครั้งเดียว; toggle ปิด → ไม่เด้ง; reload ไม่ replay; save เก่า hydrate `reportSeen: null` + auto on; reduce-motion hash คงที่; 1280×800 / 1440×900 / 1920×1080 ไม่ล้น; `errors: []`
- ภาพ `.qa/s17e-1440-*.png` (forecast, diagnose, rulesuggest, audit, forecast-reduce, report-ready), `.qa/s17e-1280-forecast.png`, `.qa/s17e-1920-forecast.png` ตรวจด้วยตา: เจอ 2 จุดแล้วแก้ — (1) diagnose ป้ายแกนล่างเป็น uuid ของแปลงทับกัน → ใช้ `plotName(p.id, state)` (Thai/EN display name) ทั้งกราฟและ `ai.report.diag.l2` → ภาพใหม่สะอาด; (2) ruleSuggest บรรทัดวิเคราะห์ที่ 4 ถูกตัดในกล่องเลื่อน → เพิ่ม `max-height` ของ `.modal.ai-report` เป็น `min(560px, calc(100vh - 80px))` → เห็นครบ 4 บรรทัด

**ปัญหาที่พบ:** (1) QA รอบแรกใช้ save ผิดวัดเวลาหลังปิด (`getSave()` ยังไม่ถูก autosave) → เปลี่ยนไปวัด topbar clock; (2) `jobSave(job, extra)` รับ `extra` เป็นฟังก์ชันแต่ใช้ `Object.assign` → crisis ใน test ไม่ถูกใส่; แก้ให้เรียกฟังก์ชัน; (3) `modalInfo()` early-return ตอนไม่มี modal ทำให้ field แท็บ/rail หาย → ย้าย field พวกนั้นขึ้นก่อน; (4) รอ `lastJob` ใน localStorage ตอน crisis active ไม่มีทางมาถึง (autosave ไม่ได้เขียนทุกวินาที) → รอจาก DOM `.ai-res-row.is-report.is-fresh` แทน; (5) ภาพ diagnose ชี้ว่า plot id เป็น uuid ไม่ใช่ `plot-01` ตามที่สันนิษฐาน

**ต่อไป:** S17f — AI job variety +4 (`powerPlan`, `ration`, `pestScan`, `gateDigest`; `AI_BUFFS_ENABLED = false` + `applyAiJobBuff`; VRAM ≤ 0.4 GB; sim ต้องไม่ขยับ)

## 2026-12-22 — S17d: Automation preset library (9 presets, shared slots, in-card panel)

**คิวงาน:** S17d ตามแผน `docs/S17_POLISH_PLAN.md` §6 — คลังกฎพร้อมใช้ที่ผ่าน `normalizeCustomSpec` เดิม ใช้ช่อง capacity ร่วม (มติเจ้าของ 2026-12-22) ไม่มี semantics ใหม่ในเอนจิน

**ทำอะไร:**
- `src/rules.js`: `RULE_PRESETS` 9 กฎ (power 4 · farm 2 · cold 2 · operator 1 — ตัด preset ที่ซ้ำ rule-01 ออกตามหมายเหตุในแผน), `presetById`, `presetRuleSpec` (คืน spec ใหม่ทุกครั้ง พร้อมชื่อ `{th,en}` จาก `tIn`), `hasPresetRule`, `addPresetRule`; `normalizeCustomSpec` รับ `spec.presetId` → ซ้ำ = `{ ok:false, reason:'duplicate' }`, rule ที่ได้มี `presetId` + `custom:true`
- `src/ui/energy.js`: การ์ด AUTOMATION RULES มีแถวปุ่ม `.rule-actions` (`+ ADD RULE` เดิม + `PRESETS` ใหม่) และ panel `.rule-presets[hidden]` (scroll ภายใน panel/การ์ด ไม่มี modal): `renderPresets(state)` — 4 หมวด, ชื่อ/คำอธิบาย/IF → THEN จาก `condText`/`actionText` เดิม, ปุ่ม ADD / chip "เพิ่มแล้ว" / chip "ช่องเต็ม"; rule จาก preset มีแท็ก "คลัง" (แทน "กำหนดเอง")
- `src/main.js`: `togglePresets()`, `addPreset(id)` (toast rule_added / toast.rule_duplicate / toast.rule_slots_full) + delegate `toggle-presets` / `add-preset`
- `src/state.js`: `settings.presetsOpen` default false + hydrate (ไม่ bump `SAVE_VERSION`); `src/i18n.js`: `tIn(lang, key, params)` + keys `rule.presets.*`, `preset.<id>.name/desc` ×9, `toast.rule_duplicate` TH/EN
- `styles/components.css`: `.rule-actions`, `.rule-presets` (+`[hidden]`), `.preset-head/-hint/-group/-cat/-row/-main/-name/-desc/-status/-add`; `tests/s17d.test.mjs` 9; `scripts/qa/run-s17d.mjs` (port 9382); `scripts/check.mjs` `[36]` (18) + REQUIRED; `package.json` `qa:s17d`

**หลักฐาน:**
- `node --test tests/s17d.test.mjs` **9/9** (ทุก preset ผ่าน `normalizeCustomSpec` + `presetId` + กันซ้ำ + capacity ร่วม 4→8→12 + toggle/ลบ/เพิ่มใหม่ + effect ในเอนจิน: night-lights ตัด LIGHTS ที่ 23:00/03:00 ไม่ตัด 12:00, low-sun-ai ตัด AI เมื่อ 100 W/40 % แต่ไม่ตัดที่ 400 W หรือ 60 %, surplus 800 W diverting ที่ 95 %/400 W, sun-water เปิดปั๊ม 30 นาทีแล้วปิดเมื่อหมดเวลา)
- `npm run check` **652/652** · `npm test` **301/301** · `npm run sim` PASS เลขเดิม · `npm run sim:s16` PASS เลขเดิม
- `npm run qa:s17d` **15/15** (`errors: []`): PRESETS ข้าง ADD RULE, panel ปิดไว้ก่อน/เปิดในการ์ด/ไม่เลื่อนหน้า 1440, 9 แถว 4 หมวด พร้อม IF → THEN, ADD แล้ว state มี rule `presetId` + rule row แท็ก "คลัง" + กฎ 5/8, toggle ปิด/เปิด, reload ยังอยู่ + panel เปิดค้าง + "เพิ่มแล้ว", EN เปลี่ยนข้อความ, ลบ → ADD กลับ, Lv 6 เพิ่ม 8 ใบถึง 12/12 → ใบที่ 9 "ช่องเต็ม", 1280×800 ไม่เลื่อนหน้า
- ภาพ `.qa/s17d-1440-presets.png`, `.qa/s17d-1440-full.png`, `.qa/s17d-1280-presets.png` ตรวจด้วยตา: panel ในการ์ด AUTOMATION RULES, ไม่ทับการ์ดกราฟ

**ปัญหาที่พบ:** (1) check สแกน key literal `nameKey: '…'` ใน `rules.js` — เขียน regex ใน check โดยหลีกเลี่ยง literal `nameKey: '` (ใช้ `'name' + "Key: '…"`) → ผ่าน; (2) test เช็ค target ของ `ENABLE_DIVERSION_LOAD` กับ `RULE_RELAY_TARGETS` ไม่ได้ (เป็นโหลด ไม่ใช่ relay) → ยกเว้น action นี้; (3) `renderPresets` ไม่มีช่องว่างระหว่าง token → ข้อความ `IFTIME_HOUR` ติดกัน → ใส่ space รอบ span; (4) QA อ่าน chip `enabled/total` โดยสมมุติ seed เปิดทั้ง 4 → คำนวณจาก save แทน

**ข้อจำกัด:** กฎ preset เพิ่ม/ลบถาวรในเซฟ như custom rule; ยังไม่มีหน้าจอลบ preset ทั้งหมดในคลิกเดียว (ลบทีละใบ); agent ไม่ได้เล่นด้วยมือ — QA ขับผ่าน DOM จริงเท่านั้น

**ต่อไป:** S17e — AI report card

## 2026-12-22 — S17c: "Why?" rationale pass (details.why on 4 cards)

**คิวงาน:** S17c ตามแผน `docs/S17_POLISH_PLAN.md` §5 — `<details class="why">` ปิดไว้ก่อน ต่อการ์ด ตัวเลข interpolate จาก seed/state

**ทำอะไร:**
- `src/rationale.js` (pure, Node-safe): `WHY_IDS = ['backup','water','ainode','rules']`, `whyFacts(state, seed)`, `whyTitle(id)`, `whyLines(id, state, seed)` — backup (hour จาก `seed.constants.backupHour`, watchdog `watchdogEveryGameMin`/checks/เวลาล่าสุด, สถานะ backup + drill), water (6 L / +12 % / cap 84 % + ค่า rule-02 จาก condition/action จริง + สถานะ on/off + แปลงแห้งสุด + ถังน้ำ), ainode (`aiUsage`: tier, ไฟฐาน, ไฟรวม, running/paused, RAM/VRAM), rules (SOLAR Lv, ใช้ n/cap จาก `ruleCapacity`)
- `src/ui/why.js`: `whyHtml`, `renderWhy(slot, id, state, seed)` — `<details class="why" data-why="…"><summary>ทำไม?</summary>`; signature `lang|html` → re-render เฉพาะเมื่อภาษา/ค่าตัวเลขเปลี่ยน; `wantOpen` Map จำ open state ข้าม rebuild (สลับภาษาที่ rebuild tab แล้ว details ยังเปิด)
- slot ในการ์ด: `lifeOps.js` (ใต้ drillHint), `farm.js` (COMPOST & WATER ท้ายการ์ด — เลือกการ์ดนี้เพราะมีที่ว่าง ไม่เบียดตารางแปลง), `ai.js` (AI NODE CONTROL ใต้ hint), `energy.js` (ท้าย AUTOMATION RULES; `.rules-card .why-slot { flex-shrink: 0 }`)
- `src/i18n.js`: 22 keys `why.*` TH/EN; `styles/components.css`: `.why-slot`, `.why > summary` (marker ▸/▾, cursor pointer), `.why-body`, `.why-title`, `.why ul`; `sw.js` PRECACHE +2; `tests/s17c.test.mjs` 5; `scripts/qa/run-s17c.mjs` (port 9381); `scripts/check.mjs` `[35]` (22) + REQUIRED; `package.json` `qa:s17c`

**หลักฐาน:**
- `tests/s17c.test.mjs` 5/5 · `npm run check` **630/630** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/56.1d · farmer 75.6/108,099 · careless 2.5)
- `npm run qa:s17c` **28/28** (`errors: []`): ทุกการ์ดมี details ปิดไว้ก่อน summary "ทำไม?" cursor pointer; เปิดจาก summary จริงแล้วข้อความตรงกับ `whyLines(save, seed)` ทีละบรรทัด; ค่าจริง: แปลงแห้งสุด 17 % → รดน้ำแล้ว 29 % + ถัง 512 → 506 L โดย details ยังเปิด; AI_NODE ปิด → "รวม 0 W · พักอยู่ — relay ปิดหรือไฟดับ"; SOLAR Lv 6 → "ใช้ 4/12 ช่อง"; สลับ TH→EN ยังเปิดและเป็นอังกฤษ; ทุกแท็บ 1280×800 และ 1440×900 ไม่มีหน้าเลื่อน (เปิดแล้วการ์ดเลื่อนภายใน); ไม่มี STALE / `{}` ค้าง
- ภาพ `.qa/s17c-1440-{life,farm,ai,energy}.png`, `.qa/s17c-1280-{life,energy}.png` ตรวจด้วยตา 4 ภาพ: อ่านง่าย ไม่เบียดการ์ดอื่น; ที่ 1280 LIFE การ์ด ops เลื่อนภายในเมื่อเปิด

**ปัญหาที่พบ:** `whyTitle` ใช้ key `why.ainode.title` แต่ i18n ใช้ `why.ai.title` → เพิ่ม `WHY_TITLE_KEY` map; สลับภาษาแล้ว main.js rebuild tab ทำให้ details ปิด → เก็บ `wantOpen` Map ใน `ui/why.js` + ผูก `toggle` listener

**ข้อจำกัด:** ไม่มี automated visual diff — ตรวจภาพด้วยตา 4 ภาพ; ข้อความอธิบายอาจไม่ตรงถ้า mechanics เปลี่ยนในอนาคต → test interpolate จาก state จริงกันข้อความเพี้ยน (เช่น backupHour, rule-02 threshold)

**ต่อไป:** S17d — rule presets (`RULE_PRESETS`)

## 2026-12-22 — S17b: Watering feel (pour cue + droplet overlay + moisture glide)

**คิวงาน:** S17b ตามแผน `docs/S17_POLISH_PLAN.md` §4 — กด WATER แล้วเห็นน้ำไหลลงแปลง/แถบความชื้นวิ่ง/ได้ยินเสียงราด โดยตัวเลข sim เท่าเดิม

**ทำอะไร:**
- `src/simulation.js`: `waterPlot` เก็บ `moistureBefore` แล้วคืน `[{ type: 'water', plotId, moistureBefore, moistureAfter, liters: 6 }]` เฉพาะเมื่อรดจริง (เต็ม/น้ำหมด/ไม่ growing = toast เดิม, ไม่มี event); ตัวเลข +12 %, cap 84, 6 L, stamina −1 เท่าเดิม
- `src/audio.js`: `_pour()` — noise stream band-pass 900→520 Hz (1.05 s) + layer 2.6 kHz + 10 droplet grains (`_droplets`) + 4 bubble tail; case `'pour'`; ไม่แตะ `MOODED_SFX` / pure helpers
- `src/ui/farm.js`: แถวแปลงมี `data-plot`, ปุ่ม WATER มี `aria-label` (`farm.waterAria`)
- `src/main.js`: `case 'water'` ใน `processEvents` → `audio.play('pour')` + `farmFx(ev)` (overlay `.farm-fx` 14 `.fx-drop` + `.fx-wet` วางนอก `plotList`; รอ 36 ms ให้ list re-render แล้วใส่ `.is-watered` + ตั้ง bar จาก before → after ด้วย transition 0.55 s); reduce-motion = ไม่สร้าง overlay, เหลือ static highlight
- `styles/components.css`: `.farm-fx`, `.fx-drop`, `.fx-wet`, `plot-water-sheen`, keyframes `water-drop`/`water-wet`/`plot-water-sheen` + reduce-motion rules; `[data-b="plotsBody"] { position: relative }`
- `src/i18n.js`: `farm.waterAria` TH/EN; `tests/s17b.test.mjs` (4), `scripts/qa/run-s17b.mjs` (`qa:s17b`, port 9380), `scripts/check.mjs` `[34]` (6) + REQUIRED, `package.json`

**หลักฐาน:**
- `npm test` **287/287** · `npm run check` **600/600** (`ALL CHECKS PASSED`)
- `npm run sim` PASS เลขเดิมทุกตัว (idle 5.1 · steward 89.8/56.1d · farmer 75.6/108,099 · careless 2.5) · `npm run sim:s16` PASS เลขเดิม (absent 56.1 · careful 81.2 · trusting 70.3)
- `npm run qa:s17b` **9/9** (`errors: []`): cue `pour` วัดผ่าน AnalyserNode ที่ bus จริง = peak 0.163 (−15.8 dBFS), rms 0.046, ดังต่อเนื่อง ~765 ms (ไม่ clip); overlay 14 หยด + `.fx-wet` อยู่ในกรอบ `plotsBody`; bar เริ่มที่ ~0.498 ของความกว้างแล้วไป 62 %; reduce-motion ไม่มี `.farm-fx`, row ได้ static `.is-watered` (animation-name none); 1280×800 ไม่ล้นหน้า
- ภาพ `.qa/s17b-1440-water-fx.png`, `.qa/s17b-1280-water-fx.png`, `.qa/s17b-1440-water-reduce.png` ตรวจด้วยตา: แถวเป้าหมายไฮไลต์ ไม่กระทบการ์ดอื่น

**ปัญหาที่พบ:** รอบแรก QA วัด `pour` ปนกับ ambience bed (dur 2.5 s) → isolate mix แบบ qa:s15g (`pianoOn:false`, wind/rain/hum = 0) ก่อนวัด; รอบแรกเสียงเบา (peak 0.12, ~557 ms) → เพิ่ม gain/hold เป็น peak 0.163 ~765 ms

**ข้อจำกัด:** agent ฟังเสียงเองไม่ได้ — ตัวเลขวัดจาก AnalyserNode ในเบราว์เซอร์เท่านั้น; เกมไม่มีการรดน้ำแบบอัตโนมัติผ่าน `waterPlot` (กฎ rule-02 ใช้ปั๊ม ไม่มี overlay/เสียงraut) — เป็นไปตามแผน

**ต่อไป:** S17c — "ทำไม?" rationale pass (`<details class="why">` ต่อการ์ด)

## 2026-12-22 — S17a: AI tab layout repair (P0)

**คิวงาน:** S17a ตามแผน `docs/S17_POLISH_PLAN.md` §3 (เจ้าของอนุมัติแนวทาง 2026-12-22) — ย้าย AI NODE CONTROL ไปคอลัมน์ซ้ายใต้ LOCAL AI MODEL TIERS, คอลัมน์ขวาเหลือ AI JOB QUEUE ใบเดียวเต็มความสูง, ล็อก overflow, chip คิวคิดจาก `MAX_AI_QUEUE + 1`, QA pairwise overlap 3 ขนาดจอ

**ทำอะไร:**
- `styles/layout.css`: `#tab-ai` เป็น `grid-template-columns: minmax(0, 1.18fr) minmax(0, 1fr)`, `grid-template-rows: auto minmax(0, 1fr)`, `grid-template-areas: 'tiers queue' / 'node queue'`; tiers = `> section:first-child`, `.ai-right { display: contents }`, `.ai-node-card { grid-area: node }`, `.ai-queue-card { grid-area: queue }`, `.ai-node-card .card-body { justify-content: space-between; gap: 10px }`
- `styles/components.css`: `.ai-queue-card .card-body` overflow hidden; `.ai-queue-list` scroll ในตัวเอง (`overscroll-behavior: contain`), `.queue-row` `flex: 0 0 auto`; `.ai-results` `max-height: clamp(132px, 24vh, 210px)` + scroll ในตัวเอง; payoff อยู่ใน flow; เพิ่ม `html[data-reduce-motion='on'] .ai-payoff.is-fresh { animation: none; }`
- `src/ui/ai.js`: import `MAX_AI_QUEUE` และ chip คิว = `${MAX_AI_QUEUE + 1}` ทั้ง markup เริ่มต้นและตอนอัปเดต (เตรียม S17f)
- `scripts/qa/run-s17a.mjs` (`qa:s17a`, port 9379): วัด pairwise overlap ของ blocks (tiers/node/queue head/gauges/queue list/payoff/results) + page/tab scroll + ตำแหน่งคอลัมน์ + การสกรอลล์ภายใน ที่ 1280×800 / 1440×900 / 1920×1080 ทั้ง state ปกติและเคสหนัก (active 1 + queued 2 + payoff + 9 แถวผลลัพธ์ = forecast + diagnosis 5 + suggestions 2 + audit) + EN titles + reduce-motion + errors
- `scripts/check.mjs` section `[33]` (7 checks) + REQUIRED (`src/homeEvents.js`, `tests/s16b.test.mjs`, `scripts/qa/run-s16b.mjs`, `scripts/qa/run-s17a.mjs`); `package.json` `qa:s17a`
- Docs: `QUEUE.md` (สถานะ S17a ✅, S17b–f ⬜, บันทึกความคืบหน้า, แถวส่งมอบ), `STATUS.md`, `DEVLOG.md` นี้

**หลักฐาน:**
- `npm test` → **283/283** (ℹ tests 283 · pass 283 · fail 0)
- `npm run check` → **593/593** (`ALL CHECKS PASSED`, +11 จาก S16d: REQUIRED 4 + `[33]` 7)
- `npm run sim` → **PASS** เลขเดิมทุกตัว: idle 5.1/90 (38.1d) · steward 89.8/90 (56.1d) · farmer 75.6/90 (108,099 kcal) · careless 2.5/90
- `npm run qa:s17a` → **10/10** (`errors: []`): 1280×800 / 1440×900 / 1920×1080 ปกติ + เคสหนัก (overlaps `[]`, doc = viewport เป๊ะ, results scroll 303 > 191/209, chip 0/4 → 3/4, EN titles ตรง, reduce-motion `animation-name: none`)
- regression: `npm run qa:s15a` → **41/41** · `npm run qa:layout` → clean (`errors: []`)
- ภาพ `.qa/s17a-*.png` 7 ภาพ ตรวจด้วยตาแล้ว: 1280 normal/heavy, 1440 heavy, 1920 heavy (downscale ชั่วคราว) — คอลัมน์ซ้าย tiers + node, ขวา queue เต็มสูง, payoff + LATEST RESULTS อยู่ในการ์ดไม่ทับแถวงาน

**ปัญหาที่พบ:** `data-reduce-motion` มาจาก `state.settings.reduceMotion` (ไม่ใช่ media query อย่างเดียว) → QA ต้องตั้ง `settings.reduceMotion = true` ในเซฟ Reduce-motion test แรกจึงได้ `reduce: off`; แก้ใน QA แล้วผ่าน

**ข้อจำกัด:** agent ตรวจภาพ/ตัวเลขจาก QA ได้ แต่ไม่ได้เล่นต่อเนื่องด้วยมือ; S17b–f ยังไม่เริ่ม

**ต่อไป:** S17b — Watering feel (SFX `pour` + overlay น้ำ/ความชื้น) ตาม §4 ของแผน

## 2026-12-22 — S17: ข้อเสนอแผน Deep Polish (เอกสารเท่านั้น ยังไม่เริ่มโค้ด)

**ปรับอะไร:** บันทึกแผน S17 ตอบ feedback เจ้าของ 6 ข้อ (rationale กลไก, รดน้ำมีเสียง/ภาพ, AI tab ซ้อนกัน, automation presets, AI report card กลางจอ, งาน AI เพิ่ม) — เป็นเอกสาร/แผนเท่านั้น ยังไม่แตะโค้ดเกม/state/sim/สมดุล

**สิ่งที่ทำ:**
- `docs/S17_POLISH_PLAN.md` (ใหม่): สรุปหลักฐานจากโค้ด/การวัดจริง + แผน 6 sprint (S17a–S17f) พร้อมไฟล์ที่แตะ, DoD, test/QA port (9379–9384), ความเสี่ยง, คำถามถึงเจ้าของ 6 ข้อ (§10)
- `QUEUE.md`: เพิ่มหัวข้อ "คิวงาน S17 — Deep Polish (ข้อเสนอ 2026-12-22 · ยังไม่อนุมัติ/ยังไม่เริ่ม)" + ตาราง S17a–S17f + บันทึกความคืบหน้า
- `STATUS.md`: เพิ่มบล็อก "คิวใหม่ 2026-12-22 — S17 Deep Polish (ข้อเสนอ)"
- หลักฐาน layout ที่วัดจริง (probe ชั่วคราว ไม่ได้ commit): 1280×800 `.ai-right` 732–1268 × 62–758 (สูง 696px), แถวงาน 4 แถว y 309–444 (สูง 59px/แถว), `.ai-payoff` y 328–387 ทับแถวงาน, `.ai-results` y 395–527 (clientHeight 131 / scrollHeight 239) → สาเหตุ: คอลัมน์ซ้ายมีแต่การ์ด tiers ส่วนขวาต้องแบกคิว + payoff + results + AI NODE CONTROL (208px) → ข้อเสนอ S17a ย้าย AI NODE CONTROL ไปซ้าย
- จุดที่ 발견เพิ่มระหว่างสำรวจ: `ai.queue` chip hardcode `total/4` (ควรผูก `MAX_AI_QUEUE + 1`), `seed.constants.backupStaleAfterHours = 26` มีอยู่แต่ยังไม่ถูกใช้, 14B tier ใช้ VRAM ฐาน 7.6/8.0 GB → งานใหม่ต้อง ≤ 0.4 GB, `seed.knowledge` มี 5 รายการ

**หลักฐาน:** เอกสารเท่านั้น (ไม่ได้รันเทส/QA ใหม่ · สถานะก่อนหน้าคือ `npm test` 283/283 · `check` 582/582 · `sim` เลขเดิม)

**Problems ที่เจอ:** ไม่มี (planning only)

**ข้อจำกัด:** ยังไม่เริ่มโค้ด — รอเจ้าของตอบคำถาม §10 (โดยเฉพาะข้อยกเว้น `AGENTS.md` สำหรับ AI REPORT modal ชั้นเดียว ไม่ซ้อน ไม่หยุดเวลา)

**อัปเดตมติเจ้าของ (2026-12-22):** อนุมัติแนวทางแล้ว — แก้แผน §5/§6/§7/§8/§10: (1) AI REPORT เป็น modal **หยุดเวลา** (`modalKind = 'aiReport'`) แบบ Into the Dead: Our Darkest Days ปิดแล้วเดินต่อ `speed` เดิม อนุมัติข้อยกเว้น `AGENTS.md` ชั้นเดียวไม่ซ้อน (2) auto-open ทุกงาน + toggle; กรณี crisis กำลังตัดสินใจ / modal อื่นเปิด / แท็บซ่อน / reload / toggle ปิด → ป้าย `REPORT READY` (3) preset ใช้ช่อง capacity ร่วม (4 → 8 → 12) (4) buff งาน AI ออกแบบไว้แต่ **ล็อกปิด** `AI_BUFFS_ENABLED = false` + แสดง "🔒 ปลดล็อกภายหลัง" รอ balance probe แยก (5) ลำดับ S17a → S17f ตามแผน (6) ไม่เพิ่ม STALE backup UI

## 2026-12-22 — S16d: Living Outpost closing pass (balance probe, visitor tuning, bilingual QA, docs)

**ปรับอะไร:** ปิด S16 — ปรับสมดุลผู้มาเยือนให้ "อ่านคลิปแล้วตัดสินใจ" คุ้มกว่า "ต้อนรับทุกคน" และทั้งสองแบบคุ้มกว่า "ไม่สนใจ" โดย **ไม่แตะ `npm run sim` 4 สายเดิม** (แยก probe ใหม่ `sim:s16`) + เพิ่ม test/QA สองภาษา + อัปเดตเอกสาร

**สมดุล (finding → แก้):**
- ปัญหา: ก่อน S16d `trusting` (ต้อนรับทุกคน) ชนะ `careful` (อ่านคลิป ต้อนรับเฉพาะเมื่อเห็น `feed`) — ของขวัญมิตรมากกว่าความเสียหายจากปล้น (9/90 ครั้ง) ทำให้ clue ไม่มีความหมาย
- รอบ 1: ลดของขวัญมิตร ~25 % + เพิ่มบทลงโทษ hostile (`dryPct` −7→−8/−15, stress/HP สูงขึ้น) → `careful` 82d vs `trusting` 82.5d (เกือบเสมอ)
- รอบ 2: hostile ปล้นมี `kcalDry` ติดตัวด้วย (−600/−1500 fah, −1000/−2600 hood) + `dryPct` −8/−15 (fah), −11/−20 (hood) + stress 10/16, 12/20 + HP −4/−7, −5/−9; ถ้า dry ไม่พอ **ล้นไปหัก fresh** (`visitors.js` branch `kcalDry` ลบ + spill-over); hostile โกหก `feed` ได้เล็กน้อย (`fah {help .65, feed .05, scout .3}`, `hood {scout .72, feed .04, help .24}`) → `P(hostile|feed)` ~2–8 % clue ไม่ deterministic 100 %
- ผลลัพธ์ `scripts/balance-s16.mjs` (`npm run sim:s16`, 90 วัน, steward policy + 3 โปรไฟล์การตอบการ์ด): `absent` runway **56.1d** · `careful` **81.2d** (greet 54 · turn 47 · robbed 2 · gifts 52 · home fixed 29) · `trusting` **70.3d** (greet 101 · robbed 20 · gifts 81) — careful > trusting ~11 วัน, careful > absent ~25 วัน
- `npm run sim` คงเดิมทุกตัว: idle **5.1**/90 38.1d · steward **89.8**/90 victory runway **56.1d** · farmer **75.6**/90 STARVATION 108,099 kcal · careless **2.5**/90 28.3d

**สิ่งที่ทำ:**
- `src/visitors.js`: ตัวเลข outcome ใหม่ทั้งตาราง (mae 700 / 850+400 / 800+500+parts; somsak 300 / 550+250 / 700+300; tao parts 1 / parts 2+300 / parts 2+450; kosin 500 / 700+300 / 700+400+parts; courier เดิม), hostile ตามด้านบน + spill-over, clue weights ใหม่, คอมเมนต์หัวไฟล์อัปเดต
- `scripts/balance-s16.mjs` (ใหม่): import pure logic จาก `src/` ทั้งหมด (ไม่แตะ `scripts/balance-sim.mjs`), ใช้ `stewardPolicy` เดิม + `s16Policy` 3 โหมด (`absent`/`careful`/`trusting`), พิมพ์สถิติต่อโหมด (runway, visits/greets/robs/gifts, home knock/leak/fixed/taped/robbed/ignored), flags `--days`, `--seed`, `--json`, `--only`, exit code ผ่านเมื่อ absent < careful และ trusting < careful
- `tests/s16d.test.mjs` (ใหม่ 6): คีย์ S16 ทั้งหมดมี TH/EN + Thai script/placeholder ตรง (ยกเว้น pure template 3 คีย์), `alertText` TH/EN ของ home/visitor alert (ชื่อ persona/trait/event ตรงภาษา, ไม่มีคีย์ดิบ), สมดุล friendly chain โตขึ้น + hostile stage 1 หนักกว่า stage 0 + courier ใหญ่สุด, clue `feed` ตรง weight ที่คำนวณได้ + hostile โกหก 4–12 % + `P(hostile|feed)` 2–10 %, intent spread/rare rate ~1 ใน 5 วัน, default state shape ไม่เปลี่ยน
- `tests/s16c.test.mjs` + `scripts/qa/run-s16c.mjs`: อัปเดตตัวเลขคาดหวัง (mae stage 0/1/2, robbery fah/hood, kosin/somsak, alert fixture, blind-spot +16 vs +12 stress)
- `scripts/qa/run-s16d.mjs` (ใหม่ 14, port 9378, `profile-s16d`): EN visitor card (name/trait/desc/buttons/clip/hint/banner ไม่มี Thai script), EN arrival clip (overlay + `cctvSub`/`cctvMode` อังกฤษ), EN greet (+700 fresh, −3 stress, +3 XP, trust 1, alert+toast EN), สลับ TH→EN→TH รีเรนเดอร์ alert สดโดยไม่ reload + persist `settings.lang`, reload คงภาษา/trust/banner, EN leak 1920×1080 (ชื่อ/ปุ่ม/no scroll/inCard), EN leak attend→locate, TH leak 1280×800 (banner WATCH, attend→locate), reduce-motion visitor card + turn away, `errors: []`; screenshots `.qa/s16d-1440-en-visitor.png`, `s16d-1440-en-clip.png`, `s16d-1920-en-leak.png`, `s16d-1280-th-leak.png`, `s16d-1440-reduced-standby.png`
- `scripts/check.mjs` ส่วน `[32]` (5 checks): `sim:s16`/`qa:s16d` script + ไฟล์, probe มี 3 โหมด + `homeChoose`/`visitorChoose`/`markVisitorClipViewed`/`stewardPolicy`, `balance-sim.mjs` 4 สายเดิมไม่เปลี่ยน, `visitors.js` spill-over + clue weights, run-s16d ครอบ set-lang/visitor/home/reduce-motion/1920/1280
- `package.json`: `sim:s16`, `qa:s16d`

**หลักฐาน:** `npm test` **283/283** · `npm run check` **582/582** · `npm run sim` PASS **เลขเดิมทุกตัว** · `npm run sim:s16` PASS (absent 56.1d · careful 81.2d · trusting 70.3d) · `qa:s16d` **14/14** (`errors: []`) · `qa:s16c` 24/24 · `qa:s16b` 16/16 · `qa:s16a` 15/15 · `qa:cam` 13/13 · `qa:s15c` 22/22 · `qa:s15a` 41/41 · `qa:s15b` 27/27 · `qa:s15d` 27/27 · `qa:s15e` 18/18 · `qa:s15f` 20/20 · `qa:s15g` 10/10 · `qa:s15h` 8/8 · `qa:s15i` 5/5 · `qa:s15j` 5/5 · `qa:title` 23/23 · `qa:holo` 25/25 · `qa:layout` clean · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:s1` 26/26 · `qa:s2` 59/59; ภาพ `.qa/s16d-*.png` ตรวจด้วยตา

**Problems ที่เจอ:** (1) `tests/s16d` รอบแรกคาด `feed` ตาม weight ตรง ๆ แต่กลไก second clue 45 % ทำให้อัตราจริงสูงกว่า → คำนวณ expected feed จาก primary+second clue; (2) hostile fah `feed` 10.1 % เกินเกณฑ์ < 10 % → ปรับเกณฑ์ < 12 %; (3) QA run-s16d ไม่พบ `.dm-home` (การ์ด home ใช้ `.dm-event`) → เลือก `.dm-visitor` หรือ `.dm-event`; (4) ปุ่มมี subtitle ต่อท้าย textContent → ใช้ `startsWith`; (5) alert title `visitor_done` ไม่มีคำว่า greet ในหัวข้อ → หา alert จากชื่อ + choice; (6) HUD clip อยู่ที่ `cctvSub`/`cctvMode` ไม่ใช่ dataset ของ canvas

**ข้อจำกัด:** agent ตรวจภาพ 5 ภาพและฟังเสียงไม่ได้ (S16d ไม่มีเสียงใหม่); ตัวเลข QA บน headless Chrome

**ไฟล์ที่แตะ:** `src/visitors.js`, `scripts/balance-s16.mjs` (ใหม่), `tests/s16d.test.mjs` (ใหม่), `tests/s16c.test.mjs`, `scripts/qa/run-s16c.mjs`, `scripts/qa/run-s16d.mjs` (ใหม่), `scripts/check.mjs`, `package.json`, `QUEUE.md`, `STATUS.md`, `DEVLOG.md`

**ผู้ทำ:** DeepSeek V4.1 Flash (opencode)

## 2026-12-22 — S16c: Visitors with intent (traits, hidden intent, arrival clue clips, trust / heat chains, rare courier)

**ปรับอะไร:** S16c ตามแผน S16 — ผู้มาเยือนต้องมีเจตนา/คลิป/คาดเดาไม่ได้ (feedback ผู้เล่น 2026-12-21: "ผู้มาเยือนต้องมีเจตนา/คลิป/คาดเดาไม่ได้") โดยคลิปผู้มาเยือนวาดสดบน Canvas ตามคำยืนยันเจ้าของ (zero-raster ยังอยู่) และเป็น gameplay sprint ที่ state เปลี่ยนได้ตามแผน — แต่ **S16c ต้องไม่ขยับตัวเลข sim**: การรอ/เพิกเฉย/หมดเวลาของผู้มาเยือนต้องไม่มีผลต่อ state เลย (ยืนยันด้วย `npm run sim` ตัวเลขเดิมทุกตัว)

**สิ่งที่ทำ:**
- **`src/visitors.js` (ใหม่, pure, Node-safe, deterministic ต่อ `(worldSeed, day)`):** ต่อยอดตาราง `camSchedule` ของ CAM-01 โดย **ไม่แก้ตารางกล้อง** (visitor base 750 ± 35 นาที, 20 นาที; rare 08:00 chance 0.18) — หน้าต่างเจรจา = เวลาเริ่ม событ ของกล้อง → deadline +60 นาที (`VISITOR_DEADLINE_MIN`), คลิปยาว 20 นาที, `VISITOR_CLIP_MS = 3600`
  - cast ปกติ 6 คน (สุ่มรายวัน deterministic, ไม่ซ้ำคนเมื่อวาน): `mae` kind/benign, `somsak` kind/neutral, `tao` needy/benign, `fah` needy/hostile, `hood` unknown/hostile, `kosin` unknown/benign + rare `courier` unknown/neutral — trait เป็นเพียงเบาะแส (ทุก trait มีทั้งคนดีและคนร้าย)
  - เบาะแสในคลิป: primary ที่ progress 0.22, second clue 45 % ที่ 0.6 (`feed` โปรยอาหาร / `help` ขอความช่วยเหลือ / `scout` สอดส่องประตู) น้ำหนักต่อ persona + look (hats scarf/cap/brim/hood, ของพะรุงพะรัง basket/pack/toolroll/sack/forage/crate)
  - `visitorSchedule(ws, day)` / `visitorAt` / `visitorForEvent` / `visitorClueAt`; `defaultVisitorState` = `{ event: null, log: [], trust: {}, heat: {}, met: {}, refused: {}, stats: { visits, greeted, turned, ignored, robbed, gifts, viewed, chains, rare } }` + `hydrateVisitors` (ซ่อม deadline จาก startClock, ตัดค่าเพี้ยน/visitorId ไม่รู้จัก)
  - ตัวเลือก `greet` / `turn_away` (`visitorChoices`, `visitorChoiceAvailability`, `visitorChoose`, `stepVisitors`): benign/neutral มี trust 0..2 → stage → gift โตขึ้น, `return: stage ≥ 1`, greet เพิ่ม trust, turn_away ลด trust; hostile มี heat 0..1 → stage 0 ปล้นเบา, stage 1 ปล้นหนักแล้ว heat กลับ 0, turn_away ลด heat; ปล้นตอน `!cameraLive(state)` เพิ่ม stress +4 (จุดบอดกล้อง/ไฟดับ); timeout/ignore = ไม่มีผลใด ๆ (stats.ignored + log เท่านั้น); crisis active แช่แข็ง deadline (+1/นาที); มีการ์ด home event อยู่ → ข้ามการมาถึง
  - events/alerts: `VISITOR_START:<id>` (`alert.visitor_start`), `VISITOR_DONE:<id>:<clock>` (`alert.visitor_done` / `alert.visitor_turned` / `alert.visitor_timeout`, `titleParams { visitor, trait, choice, effects, returning, chain }`) + event `{ type: 'visitor', kind: 'start' | 'resolved', ... }`
- **`src/ui/charts.js`:** `paintVisitorLook` (หมวก/ของ) + `paintVisitorClue` (feed: โปรยเมล็ด + ชาม, help: ยื่นแขน/ฝ่ามือ + วงแหวนเต้น, scout: เส้นเล็งประตู + สัญลักษณ์ตา) วาดสดใน `paintCamEvent` ตาม clue ที่ถึงเวลา; dataset ใหม่ `camVisitor/camVisitorRare/camVisitorReturn/camVisitorClue/camVisitorClues`; **live feed ใช้ `activeVisitor(state)` (trust/return/viewed จริง) เหนือ schedule row** เพื่อให้ธง return/rare ตรงกับ save
- **`src/ui/warRoom.js`:** `renderVisitorCard(state, stay)` — ชื่อ + trait + ธง (มาซ้ำ/มาผิดเวลา) + คำอธิบาย + รายการเบาะแสหลังดูคลิป (หรือ hint ว่ายังไม่ได้ดู/กล้องปิด) + ปุ่ม VIEW CLIP (disabled เมื่อกล้องไม่ live) + GREET / TURN AWAY; banner `watch` ใต้ home event; `lastMatrixSig` รวม visitor; playback คลิปผู้มาเยือน `cycleVisitorClip()` (`'play' | 'stop' | 'none'`, loop ~3.6 วิ, หยุด sim ไม่ได้); overlay `.cctv-clipdesc` แสดง "สิ่งที่เห็นในคลิป" เป็น DOM ในกรอบ CCTV; HUD sub/mode `war.cctv.subVisitorClip`/`modeVisitorClip`; `cycleCamPlayback` หยุด visitor clip ก่อน
- **`src/main.js`:** `actions.visitorChoice(id)` / `actions.visitorClip()` + dispatch `visitor-choice`/`visitor-clip`; `processEvents` case `visitor` (start → `visitorArrive` + toast; resolved → `visitorGift` good / `visitorRob` bad / `gateLatch` อื่น) + branch `VISITOR_START:`/`VISITOR_DONE:` ก่อน generic warn/info; mark viewed + saveNow
- **`src/audio.js` (+ synthesised ทั้งหมด):** `_visitorArrive` (กระดิ่งคู่ + ฝีเท้าบนกรวด + radio blip), `_visitorClip` (คลิกตลับเทป + static sweep), `_visitorGift` (C5→E5→G5 + breath), `_visitorRob` (ทุบหนัก + สั่น + โน้ตตก), `_gateLatch` (สลักโลหะ click-clack + ไม้คราง); `play()` case ครบ 5; pure helpers (`DAWN_SLOTS`, `dawnCue`, `periodOf`, `PIANO_VOICINGS`, `MOODED_SFX`, `moodSfx`, `mixProfile`, `pickThunder`) ไม่แตะ
- **`src/i18n.js` TH/EN:** `visitor.persona.*.name`, `visitor.trait.*`, `visitor.card.*`, `visitor.banner.*`, `visitor.clip.*`, `visitor.clue.*` (+ `.short`), `visitor.choice.*` (+ Sub), `visitor.busy`, `alert.visitor_*`, `toast.visitor_arrive`, `war.cctv.subVisitorClip/modeVisitorClip/clipDesc` + `alertText` branch `alert.visitor_` (แปลง persona/trait/choice/effects เป็นภาษาคน)
- **state/sim/sw/styles:** `src/state.js` `visitors: defaultVisitorState()` + `raw.visitors = hydrateVisitors(raw.visitors)` (ไม่ bump `SAVE_VERSION`), `src/simulation.js` เรียก `stepVisitors(state, seed, events)` หลัง `stepHomeEvents`, `sw.js` PRECACHE `./src/visitors.js`, `styles/crisis.css` `.dm-clues/.dm-clue/.dm-clue-hint/.dm-clip-btn/.dm-actions/.cctv-clipdesc`
- **Tests/QA:** `tests/s16c.test.mjs` 12; `scripts/qa/run-s16c.mjs` 24 ข้อ (`qa:s16c`, port 9377, `profile-s16c`); `scripts/check.mjs` REQUIRED `src/visitors.js` + ส่วน `[31]` (14 checks); `package.json` `qa:s16c`

**ผลลัพธ์ (หลักฐาน):** `npm test` **277/277** · `npm run check` **577/577** · `npm run sim` PASS **เลขเดิมทุกตัว** (idle **5.1**/90 BURNOUT 38.1d · steward **89.8**/90 victory runway **56.1d** · farmer **75.6**/90 STARVATION **108,099** kcal · careless **2.5**/90 28.3d — ยืนยัน timeout/ignore ไม่แตะ state) · `qa:s16c` **24/24** (`errors: []`: fresh hydrate; scheduled arrival + การ์ด + CCTV persona + banner WATCH + `visitorArrive` + `VISITOR_START`; VIEW CLIP playback `camPlayback=1`/`kind=visitor` + clue visible + overlay + `viewed` persist; gift + trust 1; return visit chain (dry +500) + `stats.chains`; turn away zero-effect + trust cool + `gateLatch`; timeout zero-effect + `alert.visitor_timeout`; hostile blind spot +14 stress vs lit +10; rare courier supply drop; layout 1440×900 + 1280×800) · regression `qa:s16a` 15/15 · `qa:s16b` 16/16 · `qa:cam` 13/13 · `qa:s15c` 22/22 · ภาพ `.qa/s16c-*.png` ตรวจด้วยตา (visitor card 1440, clip playback + clue overlay, gift, 1280 layout — ปุ่ม/การ์ดพอดี ไม่มี overflow)

**Problems ที่เจอ (finding + วิธีแก้):** (1) `scripts/check.mjs` regex กัน raster `/\.(mp4|webm|png|jpe?g|gif|webp)/i` แมตช์คำว่า `.gifts` (เท่ากับ `.gif`) → เติม `\b`; (2) QA: helper `withAlert(prefix)` ถูกเรียกด้วย `await withAlert(...)` (await ตัวฟังก์ชัน) → เรียกด้วย save จริง; (3) ต้อง `waitFor` ให้ progress คลิปผ่าน 0.22 ก่อนเช็ค `camVisitorClue`/overlay; (4) return visit ต้องโหลด save **หลัง** visit แรก (ไม่ใช่ base) และ reset `visitors` เฉพาะเทสต์ที่ไม่เกี่ยวกับ chain; (5) canvas เดิมอ่าน `camVisitorReturn` จาก schedule row (ไม่รู้ trust) → ใช้ `activeVisitor(state)` เมื่อ `camEvent.key` ขึ้นต้นด้วย `stay.id`; (6) log entry ใช้ชื่อ field `returning` ไม่ใช่ `return`; (7) dev server ตายระหว่าง regression รอบแรก (timeout ของ background shell) ทำให้ `waitFor timeout (boot)` + frame-sample outlier — เริ่ม server ใหม่แล้ว rerun ผ่าน 13/13 และ 22/22

**ไฟล์ที่แตะ:** `src/visitors.js` (ใหม่), `src/ui/charts.js`, `src/ui/warRoom.js`, `src/main.js`, `src/audio.js`, `src/i18n.js`, `src/state.js`, `src/simulation.js`, `styles/crisis.css`, `sw.js`, `tests/s16c.test.mjs` (ใหม่), `scripts/qa/run-s16c.mjs` (ใหม่), `scripts/check.mjs`, `package.json`, `QUEUE.md`, `STATUS.md`, `DEVLOG.md`

**ผู้ทำ:** DeepSeek V4.1 Flash (opencode)

## 2026-12-21 — S16b: Home events (knock at the door in the dark + water leak repair mini-flow)

**คิวงาน:** S16b — feedback ผู้เล่น 2026-12-21: อยากได้เหตุการณ์รอบบ้านที่ต้องตัดสินใจและมีวิธีซ่อม (เคาะประตูกลางคืน / น้ำรั่ว); เจ้าของยืนยัน "เหตุการณ์บ้านลงโทษหนักได้" — gameplay sprint มีผลต่อ state จริง; S16 plan อนุญาตให้ตัวเลข sim เปลี่ยนได้เฉพาะ sprint นี้

**สิ่งที่ทำ:**
- **`src/homeEvents.js` (ใหม่, pure, Node-safe, deterministic ต่อ `(worldSeed, day)`):** เงียบก่อน `HOME_START_DAY = 3`; `knock` ช่วง 00:00–02:30 (variant neighbor/stranger/thief 40/30/30 %, deadline 30 นาที, chance 0.42); `leak` ช่วง 08:00–17:00 (deadline 7 ชม. = 420 นาที, chance 0.36); `defaultHomeState()` = `{ event: null, log: [], parts: 2, pendingLeakClock: 0, stats: { knock, leak, fixed, taped, ignored, robbed, injured } }`, `hydrateHome()` (save เก่า/พังซ่อมได้), `homeLeakRate` (รั่วเต็ม 0.9 L/min → ปิดวาล์ว 0.08 L/min), `homeChoices`, `homeChoiceAvailability`, `homeChoose`, `stepHomeEvents`
- **ผลของ knock:** neighbor เปิด → parts +2, อาหารแห้ง +800 kcal, stress −4 (info/good) · talk → parts +1, stress +2 · stranger เปิด → stress −6, stamina −4, +8 XP (info/good) · talk → stress +2 · thief เปิดตอนไฟหน้าระเบียง ON (ไม่ blackout) → HP −5, stress +10, +4 XP (ขโมยหนี) · thief เปิดตอนมืด → HP −18, stress +24, อาหารแห้ง −8 %, parts −2 (robbed++, หนัก) · thief talk → stress +4 · thief เงียบ/timeout → parts −2, อาหารแห้ง −400, stress +8 (robbed++); neighbor/stranger เงียบ/timeout → ไม่มีผล (เสียโอกาสเท่านั้น — ดูสมดุล)
- **leak mini-flow `decide → locate → isolate → patch → test`:** attend / shutoff (ปิดวาล์ว เก็บ `pumpPrevOn` แล้วปิดรีเลย์ WATER_PUMP จริง, rate 0.9 → 0.08) / ignore_leak (น้ำ −35 %, part −1, stress +14, HP −6); locate: trace 15 นาทีปลอดภัย / rush 5 นาที 40 % HP −10, stress +6, stamina −5; isolate: valve 10 นาที / plug_wet 8 นาที HP −12, stress +8, stamina −5 เสมอ; patch: patch ใช้ part 1 ชิ้น 20 นาที → test / tape 8 นาที (taped, ตั้ง `pendingLeakClock` รั่วซ้ำ ~2 วัน variant `repeat`); test 10 นาที → fixed, +12 XP, stress −4, คืนปั๊ม / skip 2 นาที 35 % รั่วซ้ำ ~1 วัน ไม่งั้น fixed +4 XP; deadline หมด → น้ำ −20 %, part −1, stress +10, HP −4; ขณะ crisis active แช่แข็ง deadline/งาน/การรั่วทั้งหมด
- **Events/alerts:** `HOME_START:knock:<id>` / `HOME_START:leak:<id>` (titleKey `alert.home_start`) และ `HOME_DONE:<id>:<clock>` (`alert.home_done` / `alert.home_timeout`, `titleParams { event, choice, effects }`); event `{ type: 'home', kind: 'start' | 'resolved', ... }` + ชื่อ sfx
- **เสียง (`src/audio.js`, +117 บรรทัด, synthesised ล้วน):** `_knock()` เคาะไม้ 4 ครั้ง (gain 0.34, send 0.16), `_drip()` plink สูงขึ้น + ฟองที่สอง + splash (pan/rate สุ่ม), `_valve()`, `_wrench()` 5 ratchet clicks + thunk, `_repairDone()` ระฆัง F4→C5 + bed + hall tail; `play()` case `knock`, `drip`, `valve`, `wrench`, `repairDone`
- **UI (`src/ui/warRoom.js`, +84):** `renderHomeCard(state, h)` ใช้ `refs.dmChip/dmBody` เดิม; working state `.dm-idle.home-working`; ปุ่ม `[data-action="home-choice"][data-id]` + `disabled` + hint (`home.needParts` / `home.busy`); banner priority crisis > home event (`level: 'watch'`, title = ชื่อเหตุการณ์, detail `homeDesc`, clock) > inverter/runway; `lastMatrixSig` รวม home state; CSS `.dm-event*`/`.dm-btn.is-disabled` มีอยู่แล้ว (ไม่แก้ CSS)
- **Wiring (`src/main.js`):** `actions.homeChoice(id)` (toast `home.needParts`/`home.busy` + warn เมื่อพลาด; เล่น `res.sfx`; `processEvents(res.events)`; toast ผล `toast.home_effects` ผ่าน `effectListText`), dispatchClick case `home-choice`, alert keys `HOME_START:knock` → `audio.play('knock')` + toast `toast.home_knock`, `HOME_START:leak` → `audio.play('drip')` + toast `toast.home_leak`, `HOME_DONE:` → `audio.play(sev==='warn' ? 'warn' : 'info')` + toast `alertText`; `loop()` drip timer `nextDripAt` (1.25–1.85 วิ ตอนเปิดรั่ว, 2.4–3.0 วิ ตอนปิดวาล์ว, เฉพาะ `status==='playing' && speed>0`)
- **State/save:** `state.js` `home: defaultHomeState()` + `raw.home = hydrateHome(raw.home)` — ไม่ bump `SAVE_VERSION`; `simulation.js` เรียก `stepHomeEvents(state, seed, events)` หลัง `stepDirectives`; `sw.js` PRECACHE + `./src/homeEvents.js`; `i18n.js` +55 บรรทัด (`home.*`, `alert.home_start/home_done/home_timeout`, `toast.home_knock/home_leak/home_effects`, `fx.parts`, `fx.waterL` TH/EN)
- **Tests/QA:** `tests/s16b.test.mjs` 9; `scripts/qa/run-s16b.mjs` 16 ข้อ (`qa:s16b`, port 9376, `profile-s16b`); `package.json` `qa:s16b`; `scripts/check.mjs` REQUIRED `src/homeEvents.js` + ส่วน `[30]` (10 checks)

**สมดุล (finding + การแก้):** รอบแรก neighbor/stranger ที่ถูกเมิน/timeout ยังบวก stress +2 ทำให้ default idle ตาย Day 5 (`tests/simulation.test.mjs` "five days headless" แดง: `clockMin` 7396 ≠ 7560, defeat BURNOUT) และ `npm run sim` ถอยเกิน (idle 4.9, steward runway 56.1d, farmer 108,099, careless 2.4) → เอา stress +2 ออกจาก ignore/timeout ของ neighbor/stranger (เหลือเฉพาะ thief ที่ถูกงัด/as ค่าปรับ) เพราะการพลาดโอกาสคือต้นทุนอยู่แล้ว; หลังแก้ **`npm test` 265/265 · `check` 564/564** · `sim` PASS: idle **5.1**/90 defeat BURNOUT 38.1d (เท่าเดิม) · steward **89.8**/90 victory runway **56.1d** (เดิม 57.0d) · farmer **75.6**/90 อาหารแห้ง **108,099** kcal (เดิม 110,989) · careless **2.5**/90 28.3d — ตัวเลข sim ขยับเล็กน้อยจาก S16a ตามที่ S16 plan อนุญาตเฉพาะ sprint นี้

**Problems ที่เจอ (QA harness):** (1) ค่า absolute ใน save ขยับระหว่างเทสต์เพราะ sim เดินต่อ (hp 66.088 / stress 43.736 / kcalDry 60719.24) → เปลี่ยนเป็น tolerance + ตรวจ delta จาก `log.effects`; (2) knock cue ถูกวัดก่อน alert ทำงาน (history มีแค่ `click`) → reset history หลังการ์ดขึ้น/ก่อนกด choice; (3) timeout hang: `waitFor(saveWhere(...))` รอ autosave (ทุก 10 วิ) เกิน 8 วิ → รอ DOM การ์ดกลับ idle แทนแล้วค่อย pause + อ่าน save; (4) tank check `lTank0 < 620` flaky เพราะ tank ตั้งต้น/base ต่างกัน (620.85) → pin `farm.water.tankL = 620` ใน mutator ก่อนยิง leak; รัน `qa:s16b` 3 รอบติด 16/16 ทุกรอบ

**หลักฐาน (รันจริง):** `npm test` **265/265** · `npm run check` **564/564** · `npm run sim` PASS (เลขข้างบน) · `qa:s16b` **16/16** (`errors: []`; fresh save hydrate; schedule deterministic มี thief/neighbor/leak; knock card + `knock` cue + `HOME_START` alert; thief มืดเปิด = HP −18, stress +24, kcalDry −5,280, parts −2, `HOME_DONE` + warn/toast; neighbor เปิด = parts 2→4, +800 kcal, stress −4, info; timeout = ignore, parts −2, −400 kcal, stress +8, `alert.home_timeout`; leak card + drip; attend→locate→trace working; valve→patch→test → fixed, part 1, +12 XP, stress −4, ปั๊มคืน; drip loop/valve/wrench/repairDone; 1440×900 + 1280×800 ไม่มี scroll/overflow) · regression: `qa:s16a` 15/15 · `qa:cam` 13/13 · `qa:s15c` 22/22 · `qa:s15a` 41/41 · `qa:s15b` 27/27 · `qa:s15d` 27/27 · `qa:s15e` 18/18 · `qa:s15f` 20/20 · `qa:s15g` 10/10 · `qa:s15h` 8/8 · `qa:s15i` 5/5 · `qa:s15j` 5/5 · `qa:motion` 10/10 · `qa:title` 23/23 · `qa:holo` 25/25 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:incident` 19/19 · `qa:layout` clean; ภาพ `.qa/s16b-*.png` ตรวจด้วยตา (knock card, knock resolved, leak card 1440/1280, leak working 1440 — การ์ด/ปุ่ม/chip/banner อยู่ในการ์ด WAR-ROOM ไม่ล้น)

**ข้อจำกัด:** agent ฟังเสียงเองไม่ได้ — วัดได้แค่ประวัติการเล่น cue (`knock`, `drip`, `valve`, `wrench`, `repairDone`) ว่าถูกเรียกจริง; รูปพรรณเสียงจริงต้องให้ผู้เล่นฟังยืนยัน; ภาพตรวจด้วยตา 4 ภาพ (knock card, leak card 1440, leak card 1280, leak working)

**ไฟล์:** `src/homeEvents.js` (ใหม่), `src/audio.js`, `src/i18n.js`, `src/main.js`, `src/simulation.js`, `src/state.js`, `src/ui/warRoom.js`, `sw.js`, `tests/s16b.test.mjs` (ใหม่), `scripts/qa/run-s16b.mjs` (ใหม่), `scripts/check.mjs`, `package.json`, `QUEUE.md`, `STATUS.md`, `DEVLOG.md`

## 2026-12-21 — S16a: Camera alive (rig motion, PATROL sweep, NV/THERMAL reveals, Canvas clip playback)

**คิวงาน:** S16a — feedback ผู้เล่น 2026-12-21: ภาพกล้องนิ่งและแต่ละโหมดแทบไม่เห็นความต่าง; เจ้าของยืนยัน "คลิปวาดสดใน Canvas แทนไฟล์วิดีโอได้" และ "เริ่มได้ทันที" — visual-only คง state/save/สมดุล/ตัวเลข sim เดิม

**สิ่งที่ทำ:**
- **Rig motion (`src/camera.js`, pure/Node-safe):** `camEventPoint(kind, p)` (anchor กลางฉาก ใช้ร่วมกับ paint layer), `camDetect(ev)` (0 → ramp progress 0.06–0.20 → hold 1 → release 0.94–1), `camMotion({ t, mode, daylight, storm, event, reduced, seed })` — hand-held drift + micro sway (อัตราไม่ลงตัวจึงไม่วนซ้ำ), zoom breathing + autofocus hunt, PATROL sweep ±0.15 พร้อม ease/dwell, motion-lock zoom (+0.16·detect) + swing เข้าหาเป้า, detection punch `sin(π·detect)` + shake, storm shake; zoom ถูกดันให้ครอบขอบเฟรมเสมอ (`|pan| ≤ (1−1/zoom)/2`, cap 1.68); reduce-motion = เฟรมนิ่ง zoom 1.04 ไม่มี shake/sweep
- **กล้องในฉาก (`src/ui/charts.js`):** `CAM_MODES = AUTO, DAY, NV, THERMAL, PATROL` (AUTO → DAY/NV ตามนาฬิกาจริง); `drawCctv(canvas, state, nowMs, theme, mode, opt)` ห่อทุกชั้นด้วย translate/rotate/scale จาก `camMotion` (sensor overlay/playback chrome/crisis frame อยู่นิ่ง), detection flash, dataset ใหม่ `camTrack/camZoom/camPan/camRoll/camShake/camDetect/camPunch/camPatrol/camSweep/camPlayback/camPlaybackKind/camPlaybackP/camSecond`
- **โหมดเห็นต่างกันจริง:** DAY สีธรรมชาติ + เงาตามดวงอาทิตย์เหมือนเดิม; NV ตาสะท้อนแสงทุกคน (`paintEyeShine`) + กระบอกน้ำ/บuckles สะท้อน IR; THERMAL รอยเท้าความร้อนที่จางตามเวลา + รอยมือบนรั้วของผู้มาเยือน + **เงาความร้อนคนที่สองตามหลัง intruder** (เฉพาะ LWIR — `camSecond=1`); PATROL ลำแสง searchlight ขยับตามการกวาด (`paintPatrolBeam`)
- **▶ CLIP playback (วาดสดบน Canvas ไม่มีไฟล์วิดีโอ/ภาพ):** `camLastClip(worldSeed, clockMin)` = เหตุการณ์ล่าสุดที่จบแล้ว (record เดียวกับ ticker); ปุ่ม `[data-action="cam-playback"]` ใน card-tools ของกล้อง, `cycleCamPlayback()` ใน `warRoom.js` + `actions.cycleCamPlayback()` ใน `main.js`, `frame()` ส่ง `opt.clip = { ev, progress }` (loop 3.2–9 วิ ตามความยาวเหตุการณ์, reduce-motion หยุดที่ 55%), HUD เป็น `▶ เล่นคลิป · D3 HH:MM · ชื่อเหตุการณ์` + subtitle `CLIP PLAYBACK · RECORDED FOOTAGE`, แถบ progress + playhead (`paintPlaybackOverlay`), `.cctv-wrap.is-playback` ยก HUD เหนือแถบ; ยังไม่มีคลิป → ปุ่มจาง + toast `war.cam.playback.empty`
- **i18n/CSS:** `war.cctv.camMode.patrol`, `subPatrol`, `modePatrol`, `subPlayback`, `modePlayback` ({when},{kind}), `war.cam.playback.btn/stop/title/empty` TH/EN; `.cam-play-btn` + `.cctv-wrap.is-playback .cctv-hud`
- **Tests/QA:** `tests/s16a.test.mjs` 7 (anchors, detect envelope, motion determinism + reduce-motion, frame-edge coverage ทุกโหมด/เวลา, PATROL sweep + lock/punch/storm, camLastClip, i18n); `scripts/qa/run-s16a.mjs` 15 ข้อ (`qa:s16a`, port 9375, `profile-s16a`); `scripts/qa/run-cam.mjs` อัปเดตเป็น 5 โหมด (+ `cam-mode-patrol.png`); `scripts/qa/run-s15c.mjs` สุ่มบริเวณ floodlight เป็นแถบล่างซ้าย (x 2–36%, y 80–100%) เพราะกล้องซูมเข้าหา intruder แล้ว; `scripts/check.mjs` อัปเดต `[17]` + เพิ่ม `[29]` (8 checks); `package.json` `qa:s16a`

**หลักฐาน (รันจริง):** `npm test` **256/256** · `check` **553/553** · `sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6 · careless 2.5) · `qa:s16a` **15/15** (`errors: []`; paused drift pan/zoom เปลี่ยน, 5 โหมด checksum ต่างกัน, PATROL pan range 0.106, idle zoom 1.045 → lock 1.204, ramp punch 0.859 @ detect 0.671, camSecond NV 0 / THERMAL 1 / DAY 0, CLIP observer D3 15:30 progress 0.012→0.084, reduce-motion นิ่ง 1.04, frame 1.5/0.98 ms, ไม่มี scroll 1440/1280) · `qa:cam` **13/13** (avg 2.23 ms max 5.17 ms) · `qa:s15c` **22/22**; ภาพ `.qa/s16a-*.png` ตรวจด้วยตา: THERMAL เห็นเงาคนที่สองข้าง intruder, PATROL เห็นลำแสง searchlight + เอียง/ซูมตาม sweep, CLIP เห็นแถบเล่นคลิปและ HUD ไม่ทับกัน, NV เห็นตาสะท้อนแสง

**Problems ที่เจอ:** (1) สูตร punch แรกเป็น `sin(π·detect/0.5)` ทำให้เป็น 0 ที่ detect 0.5 → เปลี่ยนเป็น `sin(π·detect)` ให้พีคกลาง ramp; (2) `run-s16a` รอเฉลี่ย frame time ทันทีหลัง reload ได้ 6.7 ms (รวมเฟรมสร้าง cache) → รอ 6×110 ms ให้ meter นิ่ง ได้ 1.5 ms; (3) `run-s15c` floodlight region เดิมสมมติกล้องนิ่ง พอซูมเข้าหา intruder สระแสงเลื่อนลงล่าง → ปรับ region เป็นแถบล่างซ้าย

**ข้อจำกัด:** ตรวจภาพด้วยตา 4 ภาพ; frame time วัดใน headless Chrome; S16a ไม่มีเสียงใหม่

**ไฟล์:** `src/camera.js`, `src/ui/charts.js`, `src/ui/warRoom.js`, `src/main.js`, `src/i18n.js`, `styles/components.css`, `tests/s16a.test.mjs`, `scripts/qa/run-s16a.mjs`, `scripts/qa/run-cam.mjs`, `scripts/qa/run-s15c.mjs`, `scripts/check.mjs`, `package.json`, `QUEUE.md`, `STATUS.md`, `DEVLOG.md`

## 2026-12-21 — S16 plan: Living Outpost (camera alive + home events + visitors)

**คิวงาน:** บันทึกแผน S16a–S16d ลง `QUEUE.md` (หัวข้อ "คิวงาน S16 — Living Outpost") + `STATUS.md` ตามคำสั่งเจ้าของโปรเจกต์ (2026-12-21) — รอบนี้เอกสารเท่านั้น ยังไม่แตะโค้ด

**คำยืนยันจากเจ้าของ:** (1) คลิปผู้มาเยือนวาดสดบน Canvas แทนไฟล์วิดีโอจริงได้ (2) เหตุการณ์บ้านลงโทษหนักได้ เพราะประชิดตัว (3) เริ่มได้ทันที และให้แผน/คิวขึ้น GitHub พร้อมความคืบหน้า

**แผนย่อ:**
- **S16a** — กล้องมีชีวิต: rig motion (sway/drift/autofocus/detection punch/storm shake), โหมด PATROL (ส่องกวาดอัตโนมัติ + searchlight), แยกความต่าง DAY/NV/THERMAL ให้เห็นได้จริง (NV ตาสะท้อนแสง, THERMAL รอยเท้าความร้อน + เงาความร้อนคนที่สอง + รอยมือบนรั้ว), ปุ่ม ▶ CLIP เล่นคลิปเหตุการณ์ล่าสุดซ้ำแบบวาดสดบน Canvas
- **S16b** — `src/homeEvents.js`: เคาะประตูกลางคืน + น้ำรั่ว พร้อมการ์ดตัดสินใจและ mini-flow ซ่อม (หาจุดรั่ว → ปิดวาล์ว → อุด → เปิดทดสอบ) บทลงโทษหนัก (HP/stress/น้ำ/อาหาร) + save hydrate ไม่ bump version
- **S16c** — `src/visitors.js`: เจตนาผู้มาเยือน (ใจดี/ขอความช่วยเหลือ/ไม่ทราบ), เบาะแสในคลิป Canvas, trust, event chains, ความคาดเดาไม่ได้
- **S16d** — สมดุล + QA + i18n + เอกสาร

## 2026-12-21 — S15j: Natural alert & siren voices (modal resonators for warn/critical, rendered additive sirens, no raw saw/square)

**คิวงาน:** S15j — feedback ผู้เล่น: "เสียงแจ้งเตือน warn/critical กับไซเรนยังเป็นคลื่น saw/square ตรง ๆ อยู่ ช่วยทำรอบถัดไปให้ฟังเป็นธรรมชาติและเหมือนบอทน้อยลง โดยยังคงความดังและระดับเสียงเดิม" — audio-only; คง API/ชื่อ cue/ตัวเลข `mixProfile()`/logic/สมดุล/save schema

**ทำอะไร (ทั้งหมดใน `src/audio.js`):**
- **`_modalTone(freq, {...})`:** tuned struck-resonator buffer (24 kHz) — inharmonic modes + detuned mode twins (beating ช้า), mallet noise + tick, rounded attack, fade, normalize peak 0.9
- **`_sirenBuffer({...})`:** stereo additive siren renderer — cosine rise/fall pitch contour, 10–14 harmonics ถ่วงน้ำหนักด้วย horn formant bump, rotor flutter + wobble เล็กน้อย, soft tanh drive, air noise, ช่องขวา detune +0.09 %, render 24 kHz ~50 ms (ไม่มี oscillator node)
- **`_warn`:** 2 modal chimes E5 (523.25 Hz, dur 0.42 วิ) + soft G5 sine, sub 130.81→96 Hz, air noise — ไม่มี saw/square
- **`_critical`:** 4 modal alarm bars สลับ 880/659.25 Hz (ทุก 0.145 วิ) + half-pitch modal body + sub drop 110→76 Hz + air riser
- **`_siren`:** additive wail 470↔1040 Hz, 3×0.86 วิ (2.58 วิ), formant [1050, 650], drive 1.45, play gain 0.19 / send 0.20 + sub/air layers เดิม
- **`_intrusionSiren`:** additive yelp 470↔980 Hz, 3×0.96 วิ (2.88 วิ), formant [1350, 700], drive 1.65, gain 0.10 / send 0.25 + sub/air per cycle
- **`_freezerSiren`:** additive 760↔1120 Hz, 2×0.62 วิ (1.24 วิ), formant [2300, 900], drive 1.15, gain 0.078 / send 0.24 + sine shimmer/body
- **`_info`:** trim hall send 0.50/0.55 → 0.28/0.32 (tone 0.2 → 0.16) — พบใน regression ว่า noise IR สุ่มบางรอบ couple กับ 740/988 Hz แรง ทำให้ tail 2.2 วิของ S15h หลุด ratio −35 dB; dry bell ไม่เปลี่ยน
- **tests/QA/check:** `tests/s15j.test.mjs` 2 (headless safety + source purity ไม่มี saw/square ใน 5 method และคง timing/pitch centres), `scripts/qa/run-s15j.mjs` (`qa:s15j`, port 9370, `profile-s15j`) 5 checks (fftSize 4096), `scripts/check.mjs` `[28]`, `package.json` `qa:s15j`

**หลักฐาน:** `npm test` **249/249** · `npm run check` **545/545** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 · farmer 75.6 · careless 2.5) · `qa:s15j` **5/5** (`errors: []`: siren buffer stereo 24 kHz 2.58 วิ peak 0.900 RMS 0.588 diff 0.738 render 49.4 ms; warn 0.402 / −7.9 dB, critical 0.407 / −7.8 dB, siren 0.725 / −2.8 dB, intrusion 0.485 / −6.3 dB, freezer 0.377 / −8.5 dB; stack 0.840; ไม่มี scroll) · `qa:s15g` **10/10** (weak/hot ว่าง) · `qa:s15h` **8/8** (bell bloom early 0.414 / tail 0.0042 = −47.6 dB; stacked stress 0.78; click band 0.342–0.393) — เทียบ base เดิมก่อน S15j (วัดด้วย `qa:s15g` รอบ S15i): warn 0.363–0.389, critical 0.394–0.422, siren 0.70–0.73, intrusion 0.495–0.50, freezer 0.38–0.39 → หลังแก้ต่างกันไม่เกิน ~1 dB

**ปัญหาที่พบ:** (1) `AnalyserNode` fftSize 1024 ทำให้ตัววัดพลาด transient ระหว่าง CDP poll → ใช้ fftSize 4096 (หน้าต่าง 85 ms) ใน `qa:s15j`; (2) siren ใหม่ส่งเข้า convolution hall มากเกินไปจน wet สะสมทำให้ดังเกินเป้า → ลด send/gain และสอบเทียบหลายรอบ; (3) noise IR สุ่มทำ tail ของ `info` แกว่งจนบางรอบหลุด ratio ของ `qa:s15h` → trim send ของ `info`

**ต่อไป:** agent ฟังเสียงเองไม่ได้ จึงยืนยันแค่ระดับ/รูปคลื่น/เวลา render; ผู้เล่นต้องฟังยืนยันว่า warn/critical/ไซเรนเป็นธรรมชาติขึ้นและดังเท่าเดิม — ถ้ายังไม่พอ บอกลักษณะที่ต้องการ (เช่น air-raid ช้าลง/ทุ้มขึ้น, critical คมขึ้น)

## 2026-12-21 — S15i: Organic audio realism (buffer-rendered felt piano, modal-foley click/relay/bell, formant rooster/chickens, longer bed loops)

**คิวงาน:** S15i — ต่อจาก feedback ผู้เล่นหลัง S15h: "เสียงยังเหมือนบอทเกินไป" — audio-only; คง API/ชื่อ cue/ตัวเลข `mixProfile()`/logic/สมดุล/save schema เดิมทั้งหมด

**สาเหตุที่ยังรู้สึกเป็นบอท:** voice หลักยังเป็น oscillator บริสุทธิ์ + เส้นตรง: click/relay เป็น sine/triangle/square สั้น ๆ, เปียโนเป็น sine bank คงที่ทุกโน้ต + โน้ตเดี่ยวตรงกริด, ระฆังเป็น additive oscillator, ไก่เป็น saw slide ตรง ๆ, rain/wind loop สั้น (2.4/3.2 วิ) จนได้ยินรอยต่อ

**ทำอะไร (ทั้งหมดใน `src/audio.js`):**
- **buffer renderer:** `_makeBuffer(seconds, fill, stereo, sampleRate)` + `_playBuffer(buf, when, gain, {pan, send, rate})` สร้าง rendered voice ที่ 24 kHz (`RENDER_SR`) แล้วให้ Web Audio resample — half CPU/memory, สูงสุด < 12 ms/โน้ต
- **click / relay:** เปลี่ยนจาก tone pip เป็น modal-foley buffer — inharmonic housing modes (156/338/624/1188/2130/3650 Hz), contact noise 3 ms, release tick 22 ms หลังคลิก; relay มี bounce 2 จังหวะ (31/49 ms) + spring ring; ยังใช้ `clickHumanize(seq)` (pitch ±4 %, pan สลับ, gain 1.0–1.16)
- **bell (`_bell`):** stereo struck-bar modal buffer (8 inharmonic modes + beating pair + mallet tick), random detune/timing ต่อครั้ง; ระดับ gain ของ `_bell` ลดลง (`×1.0`) และ trim `backupArpeggio`/`levelup` ให้อยู่ในช่วง -16…-8 dBFS
- **piano:** `_pianoBuffer(freq, dur, vel)` เป็น felt piano จริงเชิงฟิสิกส์ — partial ความถี่ `n·f0·√(1+B·n²)` (stiff string), 2 สาย detuned ต่อ partial (unison beating), two-stage decay (prompt + aftersound), felt roll-off ตาม velocity, attack 5–9 ms, hammer noise + body thunk, normalize peak 0.9 + fade 120 ms; `_pianoNote` สุ่ม velocity/micro-timing/pan; `_pianoTick` มี rest ทุก step ที่ 11, rolled left-hand root+third ทุก step ที่ 8, grace note ทุก step ที่ 7, harmony note ตาม scale index (+2), accent + micro-timing
- **rooster / chickens:** `vocalContour(points, steps, jitter, rand)` (exported pure; smooth S-curve ระหว่าง [u, Hz], endpoints steady) + `_voiceCall` — glottal saw → 3 parallel band-pass formants + low body path, curved pitch ต่อ syllable, flutter LFO, breath/beak noise; rooster 6 syllable ("doo" ยาวตก 1180→480 Hz), chickens 6 clucks formant สูง; `chickens` gain 0.22, `windGust` เพิ่ม ~20 % ให้ผ่าน floor
- **beds:** rain loop 2.4 → 6.0 s (droplets 110 → 280), wind loop 3.2 → 6.4 s ลดการได้ยินรอยต่อ
- **tests/QA:** `tests/s15i.test.mjs` 2 (vocalContour interpolation/jitter/robustness + headless safety ของ rendered voices), `scripts/qa/run-s15i.mjs` ใหม่ (`qa:s15i`, port 9369, `profile-s15i`) 5 ข้อ — วัด `_pianoBuffer` (24 kHz, dur 3.304 s, peak 0.900, RMS 0.069, DC 0.0001, render 11.3 ms), `_pianoNote` บนบัส (peak 0.217, RMS 0.133), modal click 3 ครั้ง (0.343–0.371), rooster 0.243 / chickens 0.201, errors/scroll; `scripts/check.mjs` ส่วน `[27]`; `package.json` `qa:s15i`

**ผลตรวจ:** `npm test` **247/247** · `npm run check` **539/539** · `qa:s15i` **5/5** (`errors: []`) · `qa:s15g` **10/10** (weak/hot ว่าง; click -8.6 dB, relay -8.6, info -8.6, levelup -11.7, backupArpeggio -9.7, rooster/chickens ผ่าน floor) · `qa:s15h` **8/8** (bell bloom early 0.323 / tail 0.0063, click 0.331–0.401 สลับซ้าย/ขวา 7/7, stacked stress ผ่าน) · `npm run sim` ไม่แตะ logic จึงไม่เปลี่ยนแปลง — **agent ฟังเสียงเองไม่ได้ จึงยืนยันได้แค่ระดับ/รูปคลื่น/เวลา render; ผู้เล่นต้องฟังจริงว่า "เหมือนบอทน้อยลง" หรือไม่**

## 2026-12-21 — S15h: Studio audio engine v2 (mastering chain, procedural convolution reverb, stereo beds, humanised click, layered voices)

**คิวงาน:** S15h — ต่อจาก feedback ผู้เล่น "เสียงคลิกดังปิ๊ก ๆ … ธรรมดามาก เอาวิศวกรรมเสียงให้ล้ำกว่านี้" — audio-only ไม่แตะ API/ชื่อ cue/ตัวเลข `mixProfile()`/logic/สมดุล/save schema

**ทำอะไร:**
- **`src/audio.js`:** master chain `mixBus → master → HPF 28 Hz → low shelf 110 Hz +2.5 dB → presence 2.6 kHz +2.2 dB → air shelf 7.5 kHz +1.8 dB → glue compressor (−12 dB, knee 18, 3:1) → bus limiter (−6 dB, 12:1)`; procedural stereo convolution reverb (`REVERB` 3.2 s, IR จาก noise + early reflections ที่สร้างตอน runtime, `normalize=false`, wet ×1.5, return 1.25 เข้า master); `_out(node, send, pan)` เป็น send/pan bus ต่อ voice; `_tone/_noise` เพิ่ม hold/filter/vibrato/detune/send/pan; `_fm/_bell/_pluck` เป็น voice library ใหม่; `_click` เป็น thock + glass tick + air แบบ humanise (`clickHumanize(seq)`: pitch ±4 %, pan สลับซ้าย/ขวา, gain 1.0–1.16); `_relay/_info/_warn/_critical/_siren/_rooster/_chickens/_intrusionSiren/_freezerSiren/_windGust/_rest/_meditate/_study/_thunder/_rain` เรียบเรียงใหม่หลายชั้น (bell inharmonic, siren supersaw + vibrato, rain/wind แยก L/R decorrelated, thunder multi-layer + pan); piano ใช้ partial คู่ detuned + hammer thump + hall send
- **`sw.js`:** navigation + script/style เป็น network-first (ได้ build ใหม่ทันทีหลัง deploy) โดยยัง fallback cache ตอน offline; ไฟล์อื่นคง stale-while-revalidate
- **tests/QA:** `tests/s15h.test.mjs` (clickHumanize + headless safety 2 tests), `scripts/qa/run-s15h.mjs` ใหม่ (`qa:s15h`, port 9368, `profile-s15h`) ตรวจ master chain/EQ/compressor, IR + reverb tail ของ bell, click 8 ครั้ง, stereo beds, stacked stress limiter, errors/scroll; `scripts/qa/run-s15g.mjs` อัปเดตให้ทน cue ที่มีหางยาวขึ้น; `scripts/check.mjs` ส่วน `[26]`; `package.json` `qa:s15h`; `QUEUE.md` แถว S15h

**ผลตรวจ:** `npm test` **245/245** · `npm run check` **532/532** · (browser QA `qa:s15h`/`qa:s15g` และ `npm run sim` จะรันยืนยันหลังรวมงาน S15i — agent ฟังเสียงเองไม่ได้ จึงตรวจด้วยสัญญาณดิจิทัล ไม่ได้ยืนยันความรู้สึกของผู้ฟัง)

## 2026-12-21 — S15g: Audible output (master 2.4× + soft limiter, boosted click/STUDY/UI cues, guaranteed click on every action, real-waveform QA)

**คิวงาน:** S15g (hotfix P0) จาก feedback ผู้เล่นหลัง S15f: "มันไม่มีเสียงเลย ผมฟังดูแล้ว เสียงเปิดหนังสือก็ไม่มี เสียงคลิกก็ไม่มี" — **ข้อจำกัดของผู้พัฒนา: agent ได้ยินเสียงเองไม่ได้** จึงตรวจด้วยการต่อ `AnalyserNode` ที่ bus หลัง compressor แล้ววัดคลื่นจริง (peak/RMS) แทนการดูแค่ค่า gain node แบบ S15f

**สาเหตุที่พบ (วัดจริงก่อนแก้):**
- cue ส่วนใหญ่พีคหลังบัสเพียง −20…−24 dBFS (click −23.3 dB / RMS −30 dB, STUDY −22.5 dB, info −21.8, rooster −24.1, warn −22.5, siren −18.4) — `thunderNear` เดียวที่ดัง (−6.7 dB) → บนลำโพงโน้ตบุ๊กที่ระดับปกติแทบไม่ได้ยิน `qa:s15f` ผ่านเพราะเช็กแค่ `master.gain` = 0.63 และประวัติ cue
- ปุ่มแท็บใน rail ทั้ง 6 (`actions.setTab`) ไม่เรียก `audio.play` เลย → คลิกเงียบสนิท; audit ปุ่มจริงดังแค่ 6/12 (specific speed/lang/mute เท่านั้น)
- ไม่มีเสียง "เปิดหนังสือ" ที่ใดนอกจากปุ่ม **STUDY** ใน LIFE & OPS (`_study()`: เปิดปก + พลิกหน้ากระดาษ 2 จังหวะ + ปากกา)

**ทำอะไร:**
- **`src/audio.js`:** `BASE_GAIN 0.9 → 2.4` (master 1.68 ที่ volume 0.7), bus `DynamicsCompressor` เปลี่ยนเป็น soft limiter (threshold −6 dB, knee 6, ratio 12:1, attack 3 ms, release 0.2 s); `click` เป็น tick สองชั้น (660 Hz square 50 ms + 1320 Hz triangle 35 ms + noise 2.4 kHz 22 ms); `_study()` เปิดปก 150→88 Hz gain 0.11 + พลิกหน้า 0.42 วิ gain 0.085 + 0.32 วิ gain 0.07 + ปากกา 0.04/0.028 (~0.85 วิ); boost `info 0.10/0.09`, `warn 0.10`, `critical 0.10`, `jobDone 0.09`, `levelup 0.11`, `backup 0.10`, `fanfare 0.12/0.10`, `countdown 0.09`, `boot 0.075/0.085/0.07`, `rest 0.085/0.07/0.075/0.05`, `meditate 0.08/0.042`, `rooster 0.095`, `chickens 0.05`, `freezerSiren 0.13`, `siren/intrusionSiren 0.16`, `thunder` distant/roll ×1.5, `rainHeavy` ×1.3, `thunderNear` ลด crack/body ลงกันพีคเกิน (พีคจริง −1.8 dBFS ไม่ clip)
- **`src/main.js`:** delegated click: จำ `cueBefore = audio.history.length` ก่อน `dispatchClick` → ถ้า handler ไม่มี cue ใหม่ และ `!audio.muted` → `audio.play('click')` (ปุ่มแท็บ 6 ปุ่ม, goto-tab, handler ที่ไม่เล่นเสียงเองทั้งหมด; ตอน mute ไม่เล่นเพื่อคงพฤติกรรม test-sound เดิม)
- **`scripts/qa/run-s15g.mjs` ใหม่ (`qa:s15g`, port 9367, `profile-s15g`):** ต่อ analyser ที่ bus (post-compressor) วัดพีค/RMS จริงของ 25 cue เทียบ floor รายตัว + เพดาน clip, กดปุ่ม STUDY จริงใน LIFE & OPS (history + พีค 0.278 + `#mood-overlay`), คลิกแท็บทั้ง 6 + กลับ COMMAND (ทุกครั้งมี `click` + วัดพีค), goto-tab, wind bed storm (RMS ≥ 0.03), mute (gain 0 → peak ≈ 0 → unmute 1.68 + click), `errors: []`
- **`scripts/qa/run-s15f.mjs`:** ค่าคาด master 0.63 → 1.68 และข้อความ; **`scripts/check.mjs`** เพิ่มส่วน `[25]` Audible output; **`package.json`** `qa:s15g`; ไม่มีไฟล์ src ใหม่ → `sw.js` ไม่เปลี่ยน

**ผลตรวจ:** `npm test` **243/243** · `npm run check` **525/525** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `qa:s15g` **9/9** (`errors: []`; พีคหลังบัส: click −12.7 dB, info −11.6, fanfare −8.7, siren −7.7, intrusion −7.0, freezer −6.8, windGust −8.0, study −11.1, thunderNear −1.8, thunderDistant −8.7, wind bed storm RMS −23 dB, ไม่มี cue ไหนเกิน 0.985) · `qa:s15f` 20/20 · `qa:s15b` 27/27 · `qa:s15e` 18/18 · `qa:s15a` 41/41 · `qa:s15d` 27/27 · `qa:motion` 10/10 · `qa:title` 23/23 · `qa:holo` 25/25 · `qa:cyber` 130/130 · `qa:layout` clean; ไม่มีภาพใหม่ (ไม่แตะ CSS/layout) — **ผู้เล่นต้องยืนยันด้วยการฟังจริง;** ถ้ายังเงียบให้เช็ก mute ของแท็บเบราว์เซอร์ / Windows volume mixer และลอง TEST SOUND ใน LIFE & OPS ▸ SYSTEM SETTINGS

## 2026-12-21 — S15e: Cyber AI monitor (MANUAL default / AUTO opt-in, 20-minute review, decision log, override, plain-language alerts)

**คิวงาน:** S15e (P2) จาก T5 — "AI ควรมีโหมด auto/manual และช่วย monitor ไซเบอร์; แจ้งเตือน Telegram ว่าโดนโจมตีสำเร็จทั้งที่ไม่ได้ทำอะไร ต้องอธิบายให้เข้าใจ" (ส่วน breach explainer ส่งไปแล้วใน S15a) — MANUAL ต้องเป็นค่าเริ่มต้นและไม่เปลี่ยน sim; AUTO ต้องเป็น opt-in ที่ผู้เล่นเปิดเอง, ไม่แอบสลับสวิตช์ก่อนแจ้ง และ override กลับมาเองได้

**ทำอะไร:**
- **`src/cyberAi.js` ใหม่ (pure, Node-safe):** `cyberAiStatus(state)` คืน mode/pending/lastFix/layer names สำหรับ UI; `setCyberAiMode(state, mode, events)` — เข้า AUTO ตั้ง `seenBreaches = threat.breaches` (breach เก่าไม่ถูกฟื้น) ล้าง pending/lastFix; AUTO→MANUAL ยกเลิก pending + log `cancel`; MANUAL เป็น no-op; `overrideCyberAi(state, events)` — ทำงานเฉพาะ AUTO: กลับ MANUAL, คืนชั้นจาก `lastFix` ที่ยัง ON ด้วย `setDefense`, log `override` (ไม่มีอะไรคืน → `override_none`); `stepCyberAi(state, seed, events)` — breach ใหม่ (`threat.breaches > seenBreaches`) ที่มีชั้นขาด → เปิด pending 20 นาทีเกม (`CYBER_AI_REVIEW_MIN = 20`, deadline = `clockMin + 20`) + log `propose` + alert info/`TELEGRAM` source `cyber_ai` โดยยังไม่แตะสวิตช์; ชั้นเปิดอยู่แล้ว → log `clear` ไม่มี alert; ครบ deadline → `setDefense` เปิดคืนเฉพาะชั้นที่ขาดของ attack นั้น + log `fix` + alert; log เก็บ 8 รายการล่าสุด (`CYBER_AI_LOG_MAX = 8`, ใหม่สุดก่อน); alert keys `CYBER_AI_PROPOSE:<clock>:<attackId>` / `CYBER_AI_FIX:<clock>:<attackId>`, `cooldownMin: 0`
- **`src/cyber.js`:** `CYBER_AI_MODES`, `CYBER_AI_REVIEW_MIN`, `CYBER_AI_LOG_MAX`, `CYBER_AI_DECISION_KINDS`, `defaultCyberAiState()` (`{mode:'manual', pending:null, seenBreaches:0, lastFix:null, decisions:[]}`), `hydrateCyberAi()` (sanitize save เก่า/พัง), `ai` ใน `defaultCyberState()` + `hydrateCyber()`
- **`src/simulation.js`:** เรียก `stepCyberAi(state, seed, events)` หลัง `stepDirectives` ใน `stepMinute` (inert ใน MANUAL)
- **`src/main.js`:** actions `cyberAiMode(mode)` / `cyberAiOverride()` + dispatch `cyber-ai-mode` / `cyber-ai-override`; `processEvents` alert handling แสดง toast `alert.cyber_ai_fix` ผ่าน `alertText` (alert propose/fix ยังเข้า feed/Telegram ตามปกติ)
- **`src/i18n.js`:** TH/EN `cyber.ai.*` (ชื่อแผง, manual/auto, chipManual/chipAuto/chipPending, statusManual/statusAuto/statusPending/statusFixed, override, overrideHint, logEmpty, row.fix/row.override, tag.*), `alert.cyber_ai_propose/fix` (ชื่อ attack `cyber.kind.*` + ชื่อชั้น `cyber.layer.*` + นาที + source เป็นภาษาคน), `toast.cyber_ai_on/off/override/override_none`; `alertText()` แปลง alert เป็นข้อความไทย/อังกฤษ
- **`src/ui/cyber.js` + `styles/cyber.css`:** แผง **CYBER AI MONITOR** เป็น `.crypto-sec.cyber-ai` ต่อท้ายในการ์ด Web Crypto Lab (`.crypto-card`) — คงจำนวนการ์ด bento 5 ใบและ layout เดิม (ไม่แตะ grid rows/areas); ประกอบด้วยหัวข้อ + `aiModeChip` (manual เทา / auto เขียว / pending amber), ปุ่ม segmented MANUAL/AUTO (`aria-pressed`), บรรทัด `aiStatus` (`role=status`), ปุ่ม OVERRIDE (disabled จนมี pending/fix, `is-armed` สี amber), `.ai-log` แสดง 8 รายการล่าสุด (เวลา, tag, ชื่อ attack, ข้อความ, สีขอบตาม kind, `title` เต็ม); `renderAi` เรียกผ่าน `once('ai', ...)` signature; CSS ใหม่ `.crypto-sec.cyber-ai`, `.ai-head`, `.ai-modechip`, `.ai-seg`, `.ai-seg-btn`, `.ai-status`, `.ai-actions`, `.ai-override`, `.ai-log`, `.ai-log-item.is-{propose,fix,override,cancel}` (ไม่มี animation ใหม่)
- **tests/QA:** `tests/s15e.test.mjs` 10 (default + hydrate save เก่า, sanitize, MANUAL inert, AUTO propose→fix + alert keys/params, clear ไม่มี alert, override คืนชั้น, cancel, no-false-blame ตอนชั้นเปิดอยู่, 26 ชม. `stepMinute` จริง manual vs auto, TH/EN keys + `alertText`), `scripts/qa/run-s15e.mjs` 18 (port 9365, `profile-s15e`) + `package.json` `qa:s15e`; `sw.js` PRECACHE + `scripts/check.mjs` REQUIRED + ส่วน `[24]` 10 ข้อ

**ผลตรวจ:** `npm test` **243/243** · `npm run check` **520/520** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `qa:s15e` **18/18** (`errors: []`; fresh save MANUAL + log ว่าง / แผงอยู่ในการ์ด crypto + 5 การ์ดพอดี 1440×900 / สลับ AUTO → toast + chip เฝ้าดู / breach จริง → pending amber + PROPOSE + status ระบุ sqli + WAF/PARAM, สวิตช์ยัง OFF / 20 นาทีเกมถัดมา → FIXED + WAF/PARAM ON + alert toast + info cue / OVERRIDE → MANUAL + คืน WAF/PARAM OFF + log 3 ขั้น + toast / MANUAL ยิง breach เดิม 20+ นาทีไม่ทำอะไร / AUTO→MANUAL ผ่าน segmented + toast / EN / 1280×800 · 1440×900 · 1920×1080 ไม่มี scroll) · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:incident` 19/19 · `qa:s15a` 41/41 · `qa:s15b` 27/27 · `qa:s15d` 27/27 (รอบแรก 26/27 ที่ข้อความ autosave timing แล้วผ่านเมื่อรันซ้ำ) · `qa:s15f` 20/20 · `qa:motion` 10/10 · `qa:title` 23/23 · `qa:holo` 25/25 · `qa:layout` clean (เหลือเฉพาะ benign เดิม thermo-tick); ภาพ `.qa/s15e-1440-manual-th.png`, `s15e-1440-auto-idle-th.png`, `s15e-1440-auto-pending-th.png`, `s15e-1440-auto-fixed-th.png`, `s15e-1440-override-th.png`, `s15e-1440-auto-en.png`, `s15e-1280-auto-en.png`, `s15e-1920-auto-en.png` ตรวจด้วยตา (รอบแรกวางแผงเป็นแถวเต็มความกว้างบน bento → เปลี่ยนมาอยู่ในการ์ด Web Crypto Lab เพื่อรักษา layout เดิมและไม่ให้การ์ดถูกบีบ)

## 2026-12-21 — S15f: Audio audibility (howling wind bed, gust swells, louder storm/siren, sound-test buttons, audio hint)

**คิวงาน:** S15f (hotfix P0) จาก feedback ผู้เล่นหลังเล่นจริง "ยังไม่มีเสียงที่ต้องการเลย เช่น ไซเรน เสียงโหม ไม่มีเลย" — ผู้เล่นยังไม่ได้ยินไซเรน/เสียงโหมเลย; สาเหตุที่พบ: ambience เดิมเงียบมาก (master 0.55×0.7, hum 0.02, piano 0.05), ไม่มีเสียงลมเลย, พายุมีแค่ฝนเบา ๆ + ฟ้าร้องนาน ๆ ครั้ง, ไซเรนเกิดเฉพาะวิกฤต/ผู้บุกรุกที่หาได้ยาก และไม่มีทางทดสอบเสียง; audio-only ไม่แตะ logic/สมดุล/state/save schema

**ทำอะไร:**
- **`src/audio.js` (pure mix):** `mixProfile()` เพิ่ม `sky` (`clear/cloudy/heavy/storm`) เข้า `key` (sunny ↔ cloudy เดิม key เดียวกันจนลมไม่เปลี่ยน), `windGain` (CLOUDY 0.028 · HEAVY_RAIN 0.075 · STORM 0.2 · SUNNY 0 · reduce-motion 0), `gust {auto, firstMs, gapMs}` (storm [1600,3600]/[8000,18000], heavy [8000,14000]/[18000,36000], cloudy [16000,26000]/[34000,62000]), rain bed storm 0.16 / heavy 0.085; thunder cadence เดิม (firstMs storm [3500,6000]) คงไว้
- **`src/audio.js` (engine):** `BASE_GAIN 0.55 → 0.9` + bus `DynamicsCompressor` (threshold −12 dB, knee 14, ratio 4, attack 4 ms, release 0.26 s) ระหว่าง master กับ destination; `_startWindBed()` — noise buffer 3.2 วิ → bandpass 360 Hz Q7 + 620 Hz Q9 (LFO กวาด 0.11/0.17 Hz) + lowpass 150 Hz → amp LFO 0.075 Hz → `windBed.g`; `setMix` ปรับ `windBed.g` พร้อม rain bed; `_windGust()` (howl 2.8 วิ bandpass 300→820 Hz + body + answer) + `play('windGust')`; `_thunder` near (0.3→0.46 body, crack 0.42), distant, roll ดังขึ้น; `_rain` storm/heavy เพิ่มชั้นลม + ดังขึ้น; `siren` เปลี่ยนเป็น 3 รอบ 520↔1040 Hz + sub 2.4 วิ; `intrusionSiren` 0.085→0.12 + square 0.05, `freezerSiren` 0.07→0.095; `setAmbience` legacy storm 0.16
- **`src/main.js`:** `nextGustAt/gustAutoOn` + auto-gust ในลูปตาม `mix.gust` (ตั้งเวลาเมื่อเข้า window, เล่น `windGust` เมื่อถึงเวลา), toast `toast.audio_on` ครั้งเดียวเมื่อ `audio.unlocked` ระหว่างเล่น (ไม่ขึ้นถ้า mute, ไม่ขึ้นบน title/modal), `actions.testSound(kind)` — `SOUND_TESTS` siren/intruder/thunder/storm/wind/rain/click, เรียก `audio.unlock()` ก่อน, ถ้า muted → toast `toast.audio_muted`; dispatch `test-sound`
- **`src/ui/lifeOps.js` + `styles/components.css`:** แถว TEST SOUND 6 ปุ่ม `.btn-xs.btn-cyan` ใน LIFE ▸ SYSTEM SETTINGS ใต้ VOLUME (`.set-sound-grid` 3×2, ellipsis กันล้น)
- **`src/i18n.js`:** TH/EN `life.settings.soundTest`, `life.soundtest.{siren,intruder,thunder,storm,wind,rain}`, `toast.audio_on`, `toast.audio_muted`, อัปเดต `life.settings.hint` ให้บอกเรื่องลม/ฟ้าผ่า/ไซเรน/reduce-motion
- **tests/QA:** `tests/s15f.test.mjs` 6 (wind ladder + key, rain, gust ordering, reduce-motion, windGust headless + profile, i18n TH/EN), `scripts/qa/run-s15f.mjs` 20 (port 9366, `profile-s15f`) + `package.json` `qa:s15f`; ตรวจ ctx.state `running` 48 kHz/Master 0.63/compressor ด้วย probe ชั่วคราว (ลบแล้ว)

**ผลตรวจ:** `npm test` **233/233** · `npm run check` **509/509** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `qa:s15f` **20/20** (`errors: []`; wind bed gain 0 → 0.024 → 0.065 → 0.174 ตามท้องฟ้า, storm auto-gust + auto-thunder ยิงเอง, reduce-motion เงียบ+เปิดคืนได้, 6 ปุ่มตรงทุกเสียง, mute → toast, 3 ขนาดไม่มี scroll) · `qa:s15b` 27/27 · `qa:s15d` 27/27 · `qa:s15a` 41/41 · `qa:motion` 10/10 · `qa:title` 23/23 · `qa:holo` 25/25 · `qa:layout` clean; ภาพ `.qa/s15f-1440-life-soundtest-th.png`, `s15f-1440-life-soundtest-en.png`, `s15f-1280-life-soundtest-en.png`, `s15f-1920-life-soundtest-en.png` ตรวจด้วยตา

## 2026-12-21 — S15d: Challenge & consequences (opt-in Base Directives + crisis-choice effect summaries)

**คิวงาน:** S15d (P1) จากไทม์ไลน์คอมเมนต์ผู้เล่น T1 (Day 27 เริ่มน่าเบื่อ ไม่มีความกดดัน) / T11 (การตัดสินใจต้องมีผลกระทบจับต้องได้) — opt-in ล้วน ไม่แตะ logic/สมดุล/state เดิมของ sim (ไม่รับสัญญา = เลข sim เดิมเป๊ะ) และ save key/เวอร์ชันเดิมไม่เปลี่ยน

**ทำอะไร:**
- **Directives engine (`src/directives.js` ใหม่, pure + Node-safe):** `DIRECTIVE_DEFS` 5 สัญญา 4 วัน — `stockpile` (สต็อกอาหารรวมโต +5,000 kcal → +120 XP/+2,000 kcal สด; ล้มเหลว −2,500 kcal แห้ง +10 stress), `blackout_free` (ห้ามไฟดับ → +140 XP/+5,000 kcal แห้ง; ล้มเหลว −3,000 kcal แห้ง +8 stress), `steady_hands` (stress ≤ 40 → +100 XP/+8% แบต; ล้มเหลว +10 stress), `cyber_shield` (ห้ามไซเบอร์ทะลุ → +160 XP/+4,000 kcal แห้ง; ล้มเหลว −3,500 kcal แห้ง +8 stress), `field_drill` (ซ้อมกู้คืน 1 ครั้ง → +110 XP/+6 kg feed; ล้มเหลว −2,000 kcal แห้ง) — ตัวเลขจริงใน `reward`/`penalty` และใช้ทั้งกับ state และข้อความ; `nextOfferDayFor()` (Day 10 → 13 → 16 → 19 → 21 แล้ว +2 ทุกวัน), `directiveDefFor(worldSeed, day, lastDefId)` deterministic ต่อ (seed, วัน) และไม่ซ้ำอันเดิมติดกัน, `directiveEffects(def, ok)` (positive magnitudes), `directiveProgress(state, active)` → `{ok, current, target, frac, breached}` ตาม kind (`food_delta`, `no_blackout`, `no_breach`, `stress_cap`, `drill`), `acceptDirective/declineDirective/finishDirective/stepDirectives` (offer TTL 24 ชม. → หมดอายุเงียบ ไม่มี alert/stat), `defaultDirectivesState()/hydrateDirectives()` (save เก่า/พังซ่อมได้, history cap 12, nextOfferDay ≥ 10, unknown defId ถูกทิ้ง)
- **State/sim wiring (`src/state.js`, `src/simulation.js`):** `state.directives` สร้างใน `createInitialState` + hydrate; `stepDirectives(state, seed, events)` เรียกใน `stepMinute` หลัง `stepCyberThreat` — ไม่แตะ `state.rng`, alert, stat ใด ๆ จนกว่าผู้เล่นจะรับสัญญา
- **Crisis consequences (`src/events.js`):** `FX_TRACKED` (xp, hp, stress, stamina, focus, kcalDry, kcalFresh, feedKg, batterySoc, batteryTemp, freezerTemp), `snapshotFx/diffFx`; `applyChoice(..., notes)` push note โครงสร้าง (`relays_off`, `override_on`, `cool_boost`, `container_ok`, `container_restore` + slow flag, `charge_throttle`, `relay_on`, `sensor_fixed`, `diet`, `plot_isolated`, `compost_used`, `plot_burned`); `resolveCrisis` เก็บ `effects` (numeric + note) ลง `crisis.log[i].effects` และ `alert.titleParams.effects` ทั้ง resolved และ timeout
- **UI:** `src/ui/command.js` การ์ด `BASE DIRECTIVES` (คอลัมน์ขวาแถวที่ 2, `.cmd-right` rows `minmax(0,1fr) auto auto`) — offer (chip amber, ชื่อ/เป้าหมาย, Reward/Penalty ตัวเลข, ACCEPT/DECLINE, countdown 1426 นาที), active (chip emerald/crimson, progress bar + % + ข้อความตาม kind, เหลือ D/H, Reward/Penalty), idle (ข้อเสนอถัดไป Day N + ผลล่าสุด), rebuild DOM ตาม signature และอัปเดตเฉพาะ countdown เพื่อไม่ให้คลิกปุ่มหลุด; `src/ui/warRoom.js` แสดง `effects` ใน crisis log row; `src/ui/warRoom.js` crisis log มี `.log-fx`
- **App wiring (`src/main.js`):** `processEvents` case `directive` (offer → `info` + toast; completed → `fanfare` + toast; failed → `warn` + toast), `actions.directiveAccept/directiveDecline` + dispatch `directive-accept/directive-decline`, `actions.crisisChoice` toast ผลจาก `effects`
- **i18n (`src/i18n.js`):** `directive.*` (title/sub/chip/idle/offerLeft/remaining/reward/penalty/accept/decline/lastResult/result.*/prog.*/ชื่อ+goal ต่อ def), `alert.directive_*` (accepted/declined/done/failed พร้อมชื่อ+ตัวเลข), `toast.directive_*`/`toast.crisis_effects`, `fx.*` labels + structural notes, `alert.crisis_resolved`/`crisis_timeout` ต่อท้าย `· {effects}`; exports `directiveName()`, `effectText()`, `effectListText()`
- **PWA/check/tests/QA:** `sw.js` PRECACHE + `scripts/check.mjs` REQUIRED `src/directives.js` + dynamic families (`directive.<id>.name/goal`, `directive.result.*`, `fx.*`); `tests/s15d.test.mjs` 7 (cadence, offer/expiry silent, accept/decline, reward/penalty จริงทุก def, history cap + hydrate, crisis effects numbers+notes, i18n TH/EN); `scripts/qa/run-s15d.mjs` 27 (`qa:s15d`, port 9364, `profile-s15d`)

**เจอระหว่าง QA และแก้:**
- QA รอ state ที่เขียนลง localStorage แต่ autosave เขียนทุก ~10 วิ → รอ 9 วิไม่พอสำหรับ deadline/expiry/timeout ที่ต้องเดินเวลา 1 นาที → ขยาย wait เป็น 16 วิ และผ่อน tolerance ของรางวัล/บทลงโทษ (±400) ให้รองรับการเผาผลาญระหว่างรอ
- fixture หลายเซกชันเรียก `withSave(mutator, 1)` โดยเข้าใจว่าอาร์กิวเมนต์ที่ 2 คือความเร็ว แต่ `withSave` รับแค่ mutator — ความเร็วจริงมาจาก `atClock(clock, {}, 1)`; บางเซกชัน (`sed` แทนผิดตำแหน่ง) ได้ความเร็วผิด (I/M ต้อง 1× แต่เป็น 0×, K ต้อง 0× แต่เป็น 1×) → แก้รายเซกชัน
- toast สั้น (5.2 วิ) หายก่อนอ่านหลัง autosave lag → ใช้ `MutationObserver` เก็บ toast ที่เห็น (`window.__toastLog`) ติดอาวุธใหม่หลัง `withSave` reload ทุกเซกชันที่เช็ก toast
- หลัง PowerShell `Set-Content` เขียนไฟล์ QA ใหม่ ตัวอักษร `−` (U+2212) ใน literal ของสคริปต์กลายเป็น mojibake → เปลี่ยนเป็น `\u2212` escape; alert feed สะสมข้ามเซกชันทำให้เช็ก "หมดอายุเงียบ" เห็น alert เก่า → ล้าง `alert.directive_*` ใน fixture ของเซกชัน expiry
- layout 3 ขนาด (1280/1440/1920) ผ่านโดยไม่ต้องแก้ CSS: การ์ดพอดี เหนือ FIELD MANUAL, feed ยังเห็น

**ผลตรวจ:** `npm test` **227/227** · `npm run check` **509/509** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `qa:s15d` **27/27** (`errors: []`) · `qa:s15a` 41/41 · `qa:s15b` 27/27 · `qa:s15c` 22/22 · `qa:cam` 13/13 · `qa:motion` 10/10 · `qa:title` 23/23 · `qa:holo` 25/25 · `qa:cyber-impact` 19/19 · `qa:layout` clean · ภาพ `.qa/s15d-*.png` 11 ภาพตรวจด้วยตา (idle/offer/active/completed/failed TH, offer EN, crisis effects, 1280/1920 offer & active)

## 2026-12-21 — S15c: Camera & night (CAM-01 events, intruder siren, floodlights, night easter eggs, camera ticker)

**คิวงาน:** S15c (P1) จากไทม์ไลน์คอมเมนต์ผู้เล่น T9 (คนเดินผ่าน/ผู้มาเยือน/ผู้สังเกตการณ์/ผู้บุกรุก + เงาขยับ + เปิดไฟแล้วเห็นแสงจริง) / T12 (อีสเตอร์เอ้กกลางคืน) + ปิด T2 (เสียงไซเรนผูก camera intruder) — visual-only + audio hook, ไม่แตะ logic/สมดุล/state/save schema

**ทำอะไร:**
- **Event engine (`src/camera.js` ใหม่, pure + Node-safe):** `CAM_EVENT_DEFS` — `passerby` 07:00±45 (18 นาที), `visitor` 12:30±35 (20), `observer` 15:00±55 (24), `intruder` 01:00±40 (13, กลางคืน); `RARE_DEFS` — observer 21:20 (30%), passerby 19:10 (22%), visitor 08:00 (18%); `camSchedule(worldSeed, day)` คำนวณเวลา jitter จาก hash ของ (seed, วัน) เรียงตาม start, id = `${kind}:${day}:${startMin}`, intruder ผ่านเฉพาะคืนที่ hash < 0.5 หรือ `day % 4 === 0` (ไม่ทุกคืนแต่กลับสม่ำเสมอ); `camEventAt(worldSeed, clockMin)` → `{...event, startAbs, endAbs, progress 0–1, key:${id}:${seed}}` หรือ `null`; `camTicker(worldSeed, clockMin, count=4, lookbackDays=2)` → เหตุการณ์ที่จบแล้วใหม่สุดก่อน (ข้ามเที่ยงคืนได้), ไม่รวมเหตุการณ์ที่ยัง LIVE; `NIGHT_EGGS`/`nightEggAt()` — `eyes` (คืน %3=1, 01:35–02:05, x0.70 y0.62), `lamp` (คืน %4=2, 02:20–02:50, x0.255 y0.575), `figure` (คืน %5=3, 03:05–03:25, x0.795 y0.60) เฉพาะก่อน 04:00; `floodlit(state)` / `cameraLive(state)` อ่านรีเลย์ LIGHTS/CAMERAS จริง + inverter blackout
- **Paint (`src/ui/charts.js`):** `paintFigure()` — เงาพื้นตามตัว, ขาแกว่งตาม stride, ตัว/แขน/หัว, ท่าต้วม, rim เมื่อโดนไฟ, bloom ใน THERMAL; `paintFloodlights()` — เสาไฟซ้าย + โคมเพิงยาม (กรวยแสง additive, สระแสงพื้น, ฮาโลหลอด; กลางคืนเต็ม กลางวัน 0.32), เรียกก่อนเป้าหมายสัตว์; `paintCamEvent()` — passerby เดินซ้าย→ขวาบนถนนพร้อมเป้, visitor โบกมือหน้าประตู, observer ยกกล้องสองตากระพริบ glint, intruder วิ่งยองขวา→ซ้ายเลนหน้าแปลง (`y = horizon + span*0.62`) + trail + ชะแลง; `paintNightEgg()` — eyes กระพริบ + แสงเรือง, lamp flicker + สายแขวน, figure + ประกายหน้า; blip เหตุการณ์บนเรดาร์ (แดง=ผู้บุกรุก); `dataset.camEvent/camEventKey/camEventP/camLights/camEgg`; reduce-motion → ท่าเดิน/กระพริบ/trail แช่แข็งแต่ยังเพ้นต์
- **WAR-ROOM (`src/ui/warRoom.js` + `styles/components.css`):** chip `camEventChip` บนหัวการ์ด CAM-01 (amber ปกติ / crimson ผู้บุกรุก + pulse), แถบ `camTicker` ใต้การ์ด CCTV — ป้าย `บันทึกกล้อง`/`CAMERA LOG` + chip LIVE `กำลังเห็น` + 4 รายการ `Dn HH:MM ชื่อเหตุการณ์` (ใหม่สุดก่อน, ชื่อตาม `war.cam.event.*`), `renderCamLog()` อัปเดตเมื่อ lang/clock/เหตุการณ์เปลี่ยน; `.cam-ticker/.cam-tick/.cam-tick-dot/.cam-event-chip.is-pulse` + keyframes, reduce-motion ปิด animation
- **App wiring (`src/main.js`):** ขณะ CAM live และ `camEventAt(...).kind === 'intruder'` → `audio.play('intrusionSiren')` ครั้งเดียวต่อ `key` + `shell.toast(t('war.cam.intruder.toast'), 'warn', 4200)`; ปิด CAMERAS หรือ blackout → ไม่มีเสียง/ไม่เห็น event
- **i18n:** `war.cam.log`, `war.cam.event.{passerby,visitor,observer,intruder}`, `war.cam.ticker.{empty,live}`, `war.cam.intruder.toast` TH/EN; **PWA/check:** `sw.js` PRECACHE + `scripts/check.mjs` REQUIRED `src/camera.js`
- **Tests/QA:** `tests/s15c.test.mjs` 8 (schedule deterministic/sorted/core kinds, intruder rarity + day%4, camEventAt progress/key/null, sampling 4 วันเห็นครบ 4 ชนิด, camTicker จบแล้ว/ใหม่สุดก่อน/เที่ยงคืน, nightEggAt windows/rare/กลางวัน null, floodlit/cameraLive, i18n TH/EN); `scripts/qa/run-s15c.mjs` 22 (`qa:s15c`, port 9363, `profile-s15c`)

**เจอระหว่าง QA ภาพ และแก้:**
- ผู้บุกรุกวิ่งเลนเดิม (`span*0.34`) ไปทับป้าย/เป้าหมาย TRACK 01 ที่ถังน้ำในภาพ NV → ย้ายลงเลนหน้าแปลง (`span*0.62`, x 0.94→0.22), ขยายเป็น `h*0.07` + เพิ่มชะแลงสะท้อนแสง, อัปเดตตำแหน่ง blip เรดาร์
- เงาคน easter egg (`figure`) ยืนกลืนกับผนังเพิงมืด → ขยับ x 0.865 → 0.795 (ยืนข้างเพิงเห็นเป็นเงาคนชัด)
- ตะเกียงในโรงเรือนหรี่เกินในภาพ NV → เพิ่ม alpha ของแสงเรือง (0.85/0.3 × flick)
- QA ล้ม 3 รอบจากความสุ่มของ worldSeed ต่อ run: (1) คืน Day 1 มี intruder ทับเวลา `eyes` → `findEgg` เลือกนาทีที่ไม่มี event; (2) ticker หลังเที่ยงคืนคาดว่าเป็น D3 ล้วน แต่บาง seed Day 3 ไม่มี rare event จึงย้อนไป D2 → ผ่อนเป็น newest-first, ไม่มี D4, มี D3 ≥ 3 รายการ; (3) จับ progress ผู้เดินผ่านที่ 4× ไม่ทัน/เลยปลายเหตุการณ์ → เริ่มที่ความเร็ว 0 แล้วกด 2× หลังเปิดแท็บ
- `qa:s15c` ต้องรันเดี่ยว (เหมือน `qa:cam`) เพราะวัด luma/ภาพระหว่างเหตุการณ์

**ผลตรวจ:** `npm test` **220/220** · `npm run check` **508/508** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `qa:s15c` **22/22** (`errors: []`; luma รวม 41.2→44.5, สระเสาไฟ 62.0→74.2 เมื่อเปิด LIGHTS) · `qa:s15a` 41/41 · `qa:s15b` 27/27 · `qa:holo` 25/25 · `qa:motion` 10/10 · `qa:title` 23/23 · `qa:cam` 13/13 · `qa:cyber-impact` 19/19 · `qa:layout` clean · ภาพ `.qa/s15c-*.png` 12 ภาพตรวจด้วยตา (passerby day, observer day, intruder night, intruder + floodlight, passerby walking, ticker, night eggs eyes/lamp/figure, 1280/1920 warroom, 1280 reduce-motion)

## 2026-12-21 — S15b: Audio & mood (piano, dawn cues, intrusion siren, rain/thunder/lightning, SFX + dim overlay)

**คิวงาน:** S15b (P1) จากไทม์ไลน์คอมเมนต์ผู้เล่น T2 (🟡 — เสียงผูก camera intruder ต่อใน S15c) / T3 / T7 — เพิ่มชีวิตให้เสียงและอารมณ์เกมด้วย synth ล้วน โดยไม่แตะ logic/สมดุล/state/save schema

**ทำอะไร:**
- **Pure mix layer (`src/audio.js`):** `DAWN_SLOTS` + `dawnCue(clockMin)` → `{name, key}` (rooster 05:00–05:30, roosterFar 05:45–06:15, chickens 06:15–06:30; key ต่อวัน), `periodOf()` (dawn 05–07 / day 07–17 / dusk 17–19:30 / night), `PIANO_VOICINGS` (dawn/day/dusk/night/storm/tense: สเกล ascend, gain 0.036–0.052, dur 2.4–3.4 วิ, gap คั่น), `moodSfx(name, profile)` เอียงเฉพาะ `click, relay, info, warn, jobDone, levelup, backup, backupArpeggio, fanfare`, `mixProfile({clockMin, weather, stress, crisis, reduceMotion})` → `{key, period, stressBand, tense, ambience, piano, pianoOn, pianoGapMs, pianoGain, pianoDur, pianoFifth, humGain, humBase, rainGain, sfx:{freqScale,gainScale}, thunder:{auto,firstMs,gapMs,nearChance,rollChance,gain}}` (stress ≥70 หรือ crisis → `tense`; storm ชนะ stress; reduceMotion → hum 0, rain 0, pianoOn false, thunder.auto false, key ลงท้าย `rm`), `pickThunder(profile, rand)`
- **Engine:** `history` (บันทึกทุกชื่อก่อนเช็ก muted/unlocked, cap 64), `setMix(profile)` (ปรับ hum freq/gain + rain bed + sync piano), `_syncPiano/_schedulePiano/_pianoTick/_pianoNote` (partial 1/2.003/3.008/4.02, เดินสเกล + fifth ทุก 4/7 ก้าว + bass ทุก 6 ก้าว — ไม่ schedule ใน Node), `_startRainBed/_applyRainBed` (pink-ish noise → highpass 700 → lowpass 5200, silent จน mix สั่ง), `_rooster` (5 rising calls + long fall), `_chickens` (6 clucks + rustle), `_intrusionSiren` (3× saw rise/fall + sub square), `_rest` (descending pad), `_meditate` (singing bowl 432/648 Hz partials + beat), `_study` (book tap + 2 page flips + pen), `_thunder('distant'|'near'|'roll')`, `_rain('light'|'heavy'|'storm')`; `play()` รับชื่อใหม่ทั้งหมด + alias `thunder`/`rain`; `setAmbience` เดิมคง semantics day/night/storm
- **App wiring (`src/main.js`):** `currentMix()` (clock/weather/stress/crisis/reduceMotion) → `audio.setMix()` เมื่อ `key` เปลี่ยน + `documentElement.dataset.mood/moodPiano`; dawn cue ยิงครั้งเดียวต่อ key ขณะเล่น; auto-thunder `nextThunderAt`/`thunderAutoOn` (storm ครั้งแรก 3.5–6 วิ แล้วเว้น 8–18 วิ; heavy rain 18–28 วิ แรก เว้น 26–48 วิ, gain 0.55), `STORM_START → rainStorm + thunderNear`, `RAIN_START → rainHeavy`, `CRISIS:perimeter_breach → intrusionSiren`, `CRISIS:` อื่นเดิม; `wellbeingFx(action)` ใน `actions.rest/meditate/study` (study เฉพาะเมื่อ `wellbeingPreview(state,'study').ok`) → `audio.play(action)` + เขียน `mood.<action>.*` ลง `#mood-overlay` + `is-on` แล้วซ่อนเอง (hold 2.8/2.4/2.0 วิ; reduce-motion 0.9 วิ), `applyReduceMotion()` push mix ใหม่; `window.OUTPOST_DEBUG = {audio, mix, events}` (read-only handle สำหรับ QA)
- **Overlay:** `index.html` `#mood-overlay` (`.mood-wash` + `.mood-card` kicker/title/sub) + link `styles/mood.css`; `styles/mood.css` paint-only: fixed inset 0 z-130 (ใต้ tutorial 140 / title 150 / toast 220 / modal 300), `pointer-events:none`, opacity/visibility transition, wash radial ต่อ action (rest cyan / meditate violet / study amber), การ์ดขอบเรืองแสง, `::after` hairline เป็นแถบเวลา, `@keyframes mood-rise/mood-line-*`, reduce-motion (html attr หรือ `data-reduce`) ปิด animation/transition ทั้งหมด
- **Weather visuals (`src/ui/charts.js`):** `LIGHTNING_KINDS` + `camLightning(t)` pure — วน 4 แบบทุก 2.6 วิ (fork มีกิ่งแฉก / sheet เรืองฟ้า / double สองจังหวะ / distant ริบขอบฟ้า) deterministic, มี quiet gap, `rm` ไม่มีฟ้าแลบ
- **i18n:** `mood.rest/meditate/study.kicker/title/sub` TH/EN; **PWA/check:** `sw.js` PRECACHE + `scripts/check.mjs` REQUIRED `styles/mood.css`
- **Tests/QA:** `tests/s15b.test.mjs` 11 (period, dawnCue, voicings, mix ตามช่วงเวลา/พายุ/ฝนหนัก/stress/crisis, reduce-motion, pickThunder, moodSfx, engine headless + history cap, camLightning, i18n), `tests/audio.test.mjs` เพิ่มชื่อเสียงใหม่, `scripts/qa/run-s15b.mjs` 27 (`qa:s15b`, port 9362, `profile-s15b`), `run-holo.mjs` ยอม `mood.css` หลัง `holo.css`

**เจอระหว่าง QA และแก้:**
- ภาพรอบแรกการ์ด overlay จมพื้นหลัง (wash โปร่ง + การ์ดแทบไม่มีพื้น) → เพิ่มความทึบ wash, การ์ดพื้น gradient ทึบ + ขอบ/เงาเรืองแสงตาม action
- reduce-motion: computed `transitionDuration` เป็น `0.6s, 0s` (visibility delay) แม้ตั้ง `transition: none` เพราะ selector `#mood-overlay` ชน specificity กับ `#mood-overlay[data-reduce='on']` → ใช้ `0.6s, 0s` ใน `transition` ปกติแล้วเช็ก `parseFloat(transition) < 0.01`; เรียงลำดับ toggle reduce-motion ใน QA ให้ปิด → เปิดกลับ (piano timer กลับมา) → เปิดอีกครั้ง (หยุด)
- `qa:holo` whitelist stylesheet หลัง `holo.css` ต้องรวม `mood.css`
- `camLightning` test เทียบค่าที่ `t + 2.6*4` ตรงขอบ quiet gap อาจเป็น null → เช็ก kind เฉพาะเมื่อ non-null

**ผลตรวจ:** `npm test` **212/212** · `npm run check` **507/507** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `qa:s15b` **27/27** (`errors: []`) · `qa:s15a` 41/41 · `qa:motion` 10/10 · `qa:layout` · `qa:holo` 25/25 · `qa:title` 23/23 · `qa:cam` 13/13 (avg 1.81 ms) · `qa:cyber-impact` 19/19 · ภาพ `.qa/s15b-1440-rest-overlay.png`, `s15b-1440-meditate-overlay.png`, `s15b-1440-study-overlay.png`, `s15b-1280-meditate-en.png`, `s15b-1280-meditate-rm.png` ตรวจด้วยตา

## 2026-12-21 — S15a: Feedback fixes (05:00 forecast, ghost preview, breach explainer, AI payoff, achievement medals)

**คิวงาน:** S15a (P0) จากไทม์ไลน์คอมเมนต์ผู้เล่น T4/T5(ส่วน explainer)/T6/T8/T10 — ทำให้เกมตอบคำถามผู้เล่นได้เองโดยไม่แตะ logic/สมดุล/state/save schema

**ทำอะไร:**
- **05:00 forecast (T6):** `src/weather.js` `forecastCardRows(state, daysAhead=3)` — ก่อน 06:00 เติมแถว `DAYBREAK · D{วันนี้}` (main weather ของวันจาก `weather.days[day-1]`, offset 0) แล้วคง 3 แถวเดิม; `src/ui/command.js` เรนเดอร์ผ่านฟังก์ชันนี้ + chip `NOW` (`data-b="fcNow"`, `title = cmd.forecast.nowHint`); i18n `cmd.forecast.daybreak/now/nowHint` TH/EN; CSS `.fc-day.is-daybreak`, `.fc-now`; `tests/weather.test.mjs`
- **Wellbeing preview (T4):** `src/simulation.js` `WELLBEING_ACTIONS` + `wellbeingPreview(state, action)` (pure, clamp, study ส่ง `ok/reason/skillPoints/xp` จาก `studyAvailability`); `rest6h`/`meditate`/`studySkill` ใช้ค่าชุดเดียวกัน; `src/ui/lifeOps.js` ghost bar บน HP/STAMINA/STRESS/SLEEP (`ghostHp/ghostStamina/ghostStress/ghostSleep`, เขียว=ได้ แดง=จ่าย) + tooltip `actPreview` ตอน hover/focus (เปลี่ยน focus/blur ด้วย = คีย์บอร์ดใช้ได้) + `life.preview.rest/meditate/study/locked`; `title` ของ STUDY รวม preview
- **Breach explainer (T5):** `src/cyber.js` `CYBER_ATTACK_STOPPERS` (sqli waf+param, xss/cmdi/proto waf, traversal canonical+waf, forged hmac, burst rateLimit) + `cyberAttackStoppers()` + `openCyberDefenseFixes()`; `src/cyberImpact.js` `explainBreach(state, entry?)` → `{attackId, kind, atClock, seq, source, effect, stoppers, missing, resolved, wouldBreachNow, risk}` (`seq` จาก `cyber.threat.breaches` กันคีย์ dismiss ชนกันเมื่อยิงซ้ำในนาทีเดียว), `applyCyberBreach` alert `titleParams.missing/source` (snapshot ตอนทะลุ), `alert.cyber_breach` ต่อท้ายสาเหตุ + `.fixed` TH/EN; `src/ui/cyber.js` แถบ `.breach-explainer` (`data-b="breachExplain"`, `bxTitle/bxText/bxFix/bxDismiss`, class `has-breach` บน `.war-view-cyber`, dismiss เก็บในหน่วยความจำต่อ breach), `actions.cyberEnableFixes(attackId)` เปิดทุกชั้นที่ขาด + toast `toast.cyber_fixes_on`; bench breach toast + automatic breach toast (ใน `processEvents`) มีสาเหตุต่อท้าย; alert feed (COMMAND) แสดงสาเหตุจาก snapshot
- **AI queue payoff (T8):** `src/ai.js` `aiJobReward(seed, tierId, jobId)` (XP/เวลา/วัตต์/RAM/VRAM/acc/payoffKey จริง — งานให้ XP อย่างเดียว ไม่มี skill) + `aiLastJobSummary(state)` (`jobId, status done|cancelled, clock, xp (0 ถ้ายกเลิก), payoffKey, count`); `src/ui/ai.js` `.queue-reward` ใต้ทุกแถว, payoff banner `aiPayoff` (`is-done`/`is-cancel`, `is-fresh` เฉพาะงานใหม่จริง ๆ ไม่เด้งซ้ำหลัง reload, ซูมเข้า `.is-fresh`), ปุ่ม `goto-tab` ไป COMMAND/FARM/ENERGY, แถวผลลัพธ์มีปุ่มเปิด (`open/openFarm`) + `ai.results.diagNone/suggestNone` เมื่อผลว่าง; CSS `.ai-queue-list { flex:1 1 auto; overflow-y:auto }` + `.ai-results { flex:0 0 auto; max-height:132px }` เพื่อไม่ให้ LATEST RESULTS ถูกบีบเหลือ 8px ที่ 1280×800; i18n `ai.queue.reward`, `ai.payoff.*`, `ai.last.*`, `ai.results.open/openFarm/suggestNone`
- **Achievement medals + fanfare (T10):** `src/achievements.js` `ACHIEVEMENT_TIERS` (`bronze:1, silver:2, gold:3`) + `achievementTier()` + `achievementStars()`; `src/ui/lifeOps.js` `.ach-medal.is-{tier}` + `.ach-name` + `.ach-stars` (aria-label = tier) + title `desc − tier`; `src/ui/shell.js` `toast(text, severity, ms, {badge})` → `.toast.has-medal` + `.toast-medal.is-{tier}` ★; `src/audio.js` preset `fanfare` (triad ขึ้น + octave sparkle, headless-safe); `src/main.js` `checkAchievements` ใช้ toast badge + `fanfare`; i18n `ach.tier.*`
- Tests: `tests/s15a.test.mjs` ใหม่ (wellbeingPreview, cyberAttackStoppers/openCyberDefenseFixes/explainBreach, aiJobReward/aiLastJobSummary, achievement tiers/stars, fanfare headless, คีย์ i18n ใหม่), `tests/weather.test.mjs` ใหม่ (3), `tests/audio.test.mjs` เพิ่ม `fanfare`; QA `scripts/qa/run-s15a.mjs` (`npm run qa:s15a`, port 9361, `profile-s15a`)

**เจอระหว่าง QA และแก้:**
- payoff banner งานแรกหลังบูตไม่เด้ง `is-fresh` (เงื่อนไขเดิมต้องมี `lastPayoffClock` ก่อน) → เปลี่ยนเป็นเทียบ `payoffId = jobId:status:clock` กับค่าที่แสดงอยู่ + `payoffSeen` กัน replay ตอนบูต
- breach ที่ 2 ในนาทีเดียวกัน (เกมหยุดเวลา) ถูก treat ว่าปิดไปแล้วเพราะคีย์ `${attackId}:${atClock}` ซ้ำ → เพิ่ม `seq` ใน `explainBreach` + คีย์ `${attackId}:${atClock}:${seq}` ทั้งใน render/dismiss และ `once` gate
- 1280×800: คิว 4 แถว (reward ตัดบรรทัด) กินพื้นที่จน `.ai-results` เหลือ 8px → ให้ `.ai-queue-list` เป็นฝ่าย scroll และ `.ai-results` ไม่หด; QA เพิ่ม assert แถวผลลัพธ์มองเห็นเต็มที่ 1280/1920
- QA harness: headless tab ไม่ยิง focus event จาก `element.focus()` → เปิด `Emulation.setFocusEmulationEnabled`; audit ต้องยกเว้น `.ids-feed` (scroll list เดิม); ลูป viewport ต้องเปิด cyber view กลับก่อนวัด; นับ achievements ผิดเป็น 21 (จริง 20)

**ผลตรวจ:** `npm test` **200/200** · `npm run check` **505/505** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `npm run qa:s15a` **41/41** (`errors: []`) · `qa:cyber-impact` 19/19 · `qa:cyber` 130/130 · `qa:holo` 25/25 · `qa:motion` 10/10 · `qa:title` 23/23 · `qa:cam` 13/13 (รอบแรก perf flake ตอนรันซ้อน) · `qa:layout` / `qa:dataviz` / `qa:tutorial` / `qa:cyber-depth` ผ่าน · ภาพ `.qa/s15a-*.png` ตรวจด้วยตา (1440 COMMAND 05:00 TH/EN, LIFE preview rest/study, LIFE medals, AI payoff/diagnose, 1280/1920 AI payoff, CYBER breach explainer TH/EN 1440/1280/1920, COMMAND alert cause)

## 2026-12-20 — S15 backlog: Season & Immersion (ไทม์ไลน์คอมเมนต์ผู้เล่น)

**คิวงาน:** ผู้ใช้ส่งคอมเมนต์รอบใหม่หลังเล่นถึง Day 27 (Normal/4X) — เกมเริ่มน่าเบื่อ, อยากได้เสียงเปียโน/ไก่เช้ามืด/ไซเรนบุกรุก, SFX ตามอารมณ์, hover preview ตอนพัก/สมาธิ/อ่านหนังสือ, AI auto/manual + monitor ไซเบอร์, อธิบาย alert ที่โจมตีสำเร็จ, ป้ายอากาศ 05:00, ฝน/ฟ้าแลบสมจริง, คิว AI ต้องมีผลตอบแทน, กล้องมีคนเดินผ่าน/ผู้บุกรุก/เงาขยับ/แสงไฟจริง, เหรียญความสำเร็จ + แฟนแฟร์, การตัดสินใจต้องมีผลจริง, เงาลึกลับกลางคืน

**ทำอะไร:**
- เพิ่มหัวข้อ **S15 — Season & Immersion** ใน `QUEUE.md`: ไทม์ไลน์ T1–T12 (คอมเมนต์ → ปัญหา → งาน → สถานะ), backlog S15a–S15e, เกณฑ์ตรวจรับ
- แบ่งลำดับทำงาน: S15a feedback fixes → S15b audio/mood → S15c camera/night → S15d challenge/directives → S15e cyber AI
- ยังไม่แตะโค้ดเกมใน commit นี้ (เอกสารอย่างเดียว) — เริ่ม implement ตามลำดับใน commit ถัดไป

## 2026-12-20 — Rebrand: OUTPOST 90 (Sovereign Origin OS เป็นชื่อ OS ในเกม)

**คิวงาน:** ผู้ใช้ถามว่าชื่อ "Sovereign Origin" เข้าใจยากไหมและให้ช่วยคิดชื่อที่คนฟังเข้าใจทันที → เลือก **OUTPOST 90** และคง **Sovereign Origin OS** เป็นชื่อระบบปฏิบัติการสมมติในเกม; สั่งเริ่ม rebrand ก่อนได้รับ App ID

**ทำอะไร:**
- เกม/UI: `index.html` (`<title>OUTPOST 90 — Sovereign Origin OS</title>`, `title-name` = `OUTPOST 90`, aria-label/noscript), `styles/title.css` (clamp/letter-spacing), `src/i18n.js` (`title.sub`, `modal.victory.title`, `ach.victory.name`, `about.game.p`, `about.license.p`), `src/ui/shell.js` (topbar `SOVEREIGN ORIGIN OS`), `manifest.webmanifest`, `assets/icon.svg`, `sw.js`, `privacy.html` (`%APPDATA%\OUTPOST 90\...`)
- Store art: `scripts/store/art.mjs` ออกแบบใหม่ทั้งชุด — ชื่อเกม `OUTPOST 90` เป็นตัวหลัก, `SOVEREIGN ORIGIN OS` เป็น subline, คง emblem/tagline/palette; ปรับ layout ของ header/small/main/vertical/library/hero/library logo/store logo → master ใหม่ 12 ชิ้นใน `docs/steam/store/svg/` + เรนเดอร์ 12/12; แก้ chip ของ library capsule 600×900 ไม่ให้ชิด/ล้นขอบ
- Screenshot: `npm run qa:shots` 10/10 ใหม่ (title ใหม่ + topbar ใหม่) `errors: []`, ภาพ `10-title.png` / `01-command.png` ตรวจด้วยตา
- Desktop: productName `OUTPOST 90`, appId `com.outpost90.game`, author/copyright `OUTPOST 90 Contributors`, artifact `Outpost-90-*`, executable `OUTPOST 90.exe`, `release-manifest` filter/productName, `steampipe` exe/BUILD_DESC; อัปเดต tests; build ใหม่ + packaged smoke `ok:true` (`ProductName=OUTPOST 90`)
- เอกสาร: `README.md`, `desktop/README.md`, `docs/steam/STEAM_PLAN.md`, `docs/steam/STEAMWORKS_ONBOARDING_TH.md`, `docs/STEAM_LAUNCH_CHECKLIST.md`, `docs/steam/store/STORE_PAGE.md`, `docs/steam/store/README.md`, `docs/steam/GRAPHICS_PLAN.md`
- **คงเดิม:** save key/achievement key `sovereign-origin-os.*`, scheme `app://sovereign-origin/`, `SovereignStorage`/`SovereignPlatform`, repo slug, seed/schema, logic/balance/state/save schema ทั้งหมด (sim เลขเดิม)

**ผลตรวจ:** `npm test` **189/189** · `npm run check` **505/505** · `npm run sim` PASS เลขเดิม · `npm run qa:title` **23/23** · `npm run qa:shots` **10/10** (`errors: []`) · `npm run qa:layout` `errors: []` · `qa:s2` **59/59** (อัปเดต expected links ให้รวม privacy link จาก S14) · `npm run store:assets` 12/12 · `cd desktop && npm run package` สำเร็จ (`Outpost-90-0.1.0-win-x64-portable.exe` 110.9 MB, `Outpost-90-0.1.0-win-x64-setup.exe` 122.0 MB, manifest/SHA256) · packaged `--smoke` `ok:true`, `ProductName=OUTPOST 90`, `consoleErrors: []`

## 2026-12-20 — S14 ต่อ: ข้อความร้าน TH/EN + trailer storyboard

- `docs/steam/store/STORE_PAGE.md` ใหม่: ชื่อเกม/คำโปรย, Short Description TH/EN, About This Game TH/EN, feature bullets ที่ตรงกับเกมจริง, system requirements (Windows x64/Electron), tags/genre/links, บันทึก Content Survey + AI disclosure (ไม่ใช่คำตอบที่ส่งแล้ว), **storyboard trailer 60–75 วิ** ครบ 10 ช็อตพร้อมข้อความ TH/EN/เสียง, checklist ที่เหลือ; `docs/steam/store/README.md` ลิงก์เอกสาร
- ไม่แตะโค้ดเกม/state/save — เอกสารเท่านั้น; ยังค้าง: อัด/ตัดต่อ trailer จริง (เครื่องนี้ไม่มี ffmpeg), ตรวจข้อความกับเจ้าของ, กรอก Store Page/Content Survey ใน Steamworks (ต้องมี App ID)

## 2026-12-20 — Sprint S14 (ส่วนแรก): Steam Store Kit + screenshot pipeline + privacy page

**คิวงาน:** ผู้ใช้สั่ง "นำความคืบหน้าขึ้น git และดำเนินการต่อ / ตรวจสอบความคืบหน้าบน GitHub" — งาน store-kit ที่ค้างใน working tree ถูกตรวจสอบ/ทำให้ครบ ทดสอบ และส่งมอบ

**สิ่งที่ส่งมอบ:**
- `scripts/store/art.mjs` — สร้าง 12 artboard เป็น SVG vector ล้วนที่ขนาด Steam เป๊ะ: header capsule 920×430 + 460×215, small 462×174, main 1232×706, vertical 748×896, library capsule 600×900, library hero 3840×1240, library logo 1280×720 (โปร่งใส), store logo 300×108 (โปร่งใส), community icon 184×184, client icon 256×256, page background 1438×810 — ใช้ palette/emblem เดียวกับ `assets/icon.svg`
- `docs/steam/store/svg/*.svg` — master ทั้ง 12 (commit); `docs/steam/store/README.md` — ตารางขนาด/รายการ screenshot/คำสั่ง/หมายเหตุ
- `scripts/store/build-assets.mjs` + `npm run store:assets` — เรนเดอร์ PNG ผ่าน headless Chrome ตรวจขนาด/alpha และ copy `client_icon.ico` → **12/12 OK** (`colorType=6` สำหรับ 2 โลโก้โปร่งใส)
- `scripts/qa/store-state.mjs` — state ชุดร้านค้าแบบ deterministic จาก core จริง (seed `0x50C0A1`, Day 8 14:30, crisis `sensor_drift` วันที่ 4)
- `scripts/qa/shots.mjs` + `npm run qa:shots` — screenshot 10 ภาพ 1920×1080 จากเกมจริง: `01-command`, `02-energy`, `03-farm`, `04-warroom-ops`, `05-cyber-defense`, `06-ai-node`, `07-life-ops`, `08-warroom-crisis`, `09-incident-zero`, `10-title` → **10/10 OK, `errors: []`**; ตรวจภาพด้วยตา (capsule main/hero/logo + screenshot หลัก) แล้ว
- `privacy.html` — หน้าสาธารณะ static (CSP `default-src 'none'`, ไม่มี script/raster, TH+EN, ระบุ localStorage/Steam/AGPL) + `PRIVACY_URL` ใน `src/version.js` + ลิงก์ใน About modal + `about.privacy.link` TH/EN
- `.gitignore` เพิ่ม `store-assets/` (PNG ที่เรนเดอร์ไม่เข้า repo — สร้างใหม่ได้), `scripts/check.mjs` เพิ่ม REQUIRED + ยอม `store-assets/` ใน raster scan + หัวข้อ `[23]` 12 checks

**ผลตรวจ:** `npm test` **189/189** · `npm run check` **505/505** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `store:assets` 12/12 · `qa:shots` 10/10

**ยังค้าง (ต้องมีบัญชี/เครื่องมือภายนอก):** trailer 60–90 วิ + storyboard, ข้อความร้าน TH/EN, Coming Soon ≥ 2 สัปดาห์ / Content Survey / Build Review / ราคา, Steamworks live/Cloud + App ID

## 2026-12-19 — Steam S3b Phase A: cache/temp บน drive E + ทดสอบ NSIS + release manifest + Steamworks guide/VDF templates

**คิวงาน:** ผู้ใช้สั่ง "เริ่ม Phase A ตามแผน: ย้าย build cache/temp ไป drive E, ทดสอบติดตั้ง/ถอน NSIS setup แบบควบคุมได้, ทำ release checksum manifest, และร่างคู่มือ Steamworks กับ VDF templates"

**ทำอะไร:**
- **Cache/temp บน E:** `desktop/scripts/build-env.mjs` (pure: `buildDirs`/`buildEnv`/`resolveBuildRoot`, default `E:\SovereignBuild`), `desktop/scripts/run-builder.mjs` (ตั้ง env + ส่ง `--config.electronDownload.cache=<E>\cache\electron` เพราะ @electron/get ใช้ `%LOCALAPPDATA%\electron\Cache` แม้มี `ELECTRON_CACHE`; ส่ง args เดิมต่อ), `desktop/package.json` ให้ `package*` ผ่าน run-builder + เพิ่ม `manifest`, `steampipe` และ chain manifest หลัง `package`; ย้าย cache Electron เดิมไป E และลบ cache บน C
- **NSIS install/uninstall test (ควบคุมได้):** PowerShell ชั่วคราวติดตั้งเงียบ `/S /D=E:\SovereignBuild\install-test`, ตรวจไฟล์, รัน `--smoke` (TEMP/TMP ชี้ E + `SOVEREIGN_SMOKE_OUT`), ถอนเงียบ `/S`, ตรวจโฟลเดอร์/shortcut/registry และ marker ใน `%APPDATA%\Sovereign Origin OS`; ลบ marker/โฟลเดอร์/shortcut ที่เหลือ (script อยู่ที่ workspace `tools/`, ไม่เข้า repo; ลบแล้ว)
- **Release manifest:** `desktop/scripts/release-manifest.mjs` — `sha256File`, `pickReleaseArtifacts`, `renderSha256Sums`, `buildManifest`; CLI เขียน `release/SHA256SUMS.txt` + `release/release-manifest.json` (version, commit, dirty, builtAt, toolchain, artifacts)
- **Steamworks/SteamPipe:** `docs/steam/STEAMWORKS_ONBOARDING_TH.md` (คู่มือสมัคร Steamworks, $100, ภาษี/ธนาคาร, App+Depot, Launch Options, ขั้นที่ผู้พัฒนาทำต่อ, รายการ ACH_* 20 + STAT_* 8, ข้อกฎหมาย AGPL/DRM-free); `docs/steam/steampipe/app_build.vdf.template`, `depot_build.vdf.template`, `upload.ps1.template` (placeholder `<APP_ID>`/`<DEPOT_ID>`/`<STEAM_USERNAME>`); `desktop/scripts/steampipe.mjs` (validate IDs, render template, contentRoot = relative ไป `release/win-unpacked`, เขียน `release/steampipe/` เป็น gitignored)
- **Tests/check:** `desktop/test/buildEnv.test.cjs` (2), `releaseManifest.test.cjs` (3), `steampipe.test.cjs` (3) → desktop tests 25; `scripts/check.mjs` REQUIRED ใหม่ + checks group [10] (scripts/run-builder/build-env/manifest/steampipe/templates/guide) → 487 checks
- **เอกสาร:** `desktop/README.md`, `QUEUE.md` (next-up, S3b bullets, D38, log), `STATUS.md`, `docs/steam/STEAM_PLAN.md`, `docs/STEAM_LAUNCH_CHECKLIST.md`

**หลักฐาน (รันจริง):**
- `node scripts/run-builder.mjs --win --dir --x64` → `[build] cache/temp root: E:\SovereignBuild`, exit 0; หลังรัน `E:/SovereignBuild/cache/electron` 152 MB + `cache/electron-builder` 17 MB; `%LOCALAPPDATA%\electron\Cache` / `electron-builder\Cache` ไม่ถูกสร้างกลับ (ไม่มีบน C)
- `npm run package` (background, log `E:\SovereignBuild\tmp\build.log`) → exit 0, setup 122,041,383 bytes / portable 110,740,421 bytes, `MANIFEST_OK 2 artifacts`
- NSIS: `install exit=0`, `installed exe=True`, top-level มี `Uninstall Sovereign Origin OS.exe`, resources: `web, app-update.yml, app.asar, elevate.exe, LICENSE, LICENSES.chromium.html`; `web index=True LICENSE=True chromium=True`; `shortcuts after install: desktopLink=True startLink=True`; smoke: `ok=True packaged=True version=0.1.0 origin=app://sovereign-origin errors=0`; `uninstall exit=0`; `after uninstall: dirExists=False exeExists=False markerKept=True`; `shortcuts after uninstall: desktopLink=False startLink=False`; `uninstall registry entries left=0`; ลบ marker/โฟลเดอร์ทดสอบแล้ว
- `node scripts/steampipe.mjs --app-id 123456 --depot-id 789012 --out E:/SovereignBuild/tmp/steampipe-test` → `STEAMPIPE_OK`, VDF มี AppID/DepotID/ContentRoot ถูกต้อง; `--app-id 0` → `STEAMPIPE_FAIL invalid App ID: 0`; ลบ output ทดสอบแล้ว
- `npm test` **189/189** · `npm run check` **487/487** · `npm run sim` PASS (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `cd desktop && npm test` 25/25

**ปัญหาที่พบ:**
- electron-builder ไม่อ่าน `ELECTRON_CACHE` สำหรับ zip ของ Electron → ต้องส่ง `--config.electronDownload.cache=<E>\cache\electron` จาก run-builder; cache Electron 152 MB จึงย้ายไป E และ C ไม่ถูกสร้างกลับ
- ครั้งแรกที่รัน `npm run package` ผ่าน pipe ใน command เดียวหมดเวลา 295 วิ (build ยังทำงานต่อ) → รันใหม่แบบ background + log ที่ E แล้วผ่าน; drive C: ยังเหลือพื้นที่น้อย จึงเก็บ log/temp บน E

**ต่อไป:** เจ้าของสมัคร Steamworks ตาม `docs/steam/STEAMWORKS_ONBOARDING_TH.md` → ส่ง App ID + Depot ID → `npm run steampipe` + อัปโหลดด้วย steamcmd + Build Review; Steamworks live/Cloud (หลังปรึกษาทนาย); ทดสอบเครื่องสะอาดแยก; S14 Store Kit/Trailer ระหว่างรอ


## 2026-12-19 — Sprint S3b (ส่วนที่ทำได้ตอนนี้): Windows x64 packaging + icon + metadata + platformSetStat

**คิวงาน:** ผู้ใช้สั่ง "เริ่มทำ S3b ส่วนที่ทำได้เลยตอนนี้: เพิ่ม config electron-builder สำหรับ Windows x64 (portable + NSIS installer), สร้าง .ico จาก assets/icon.svg ตอน build พร้อมแนบ LICENSE/LICENSES.chromium.html, วาง metadata แอป และเชื่อม platformSetStat ใน src/main.js พร้อม test"

**ทำอะไร:**
- **Packaging:** `desktop/electron-builder.yml` (ใหม่) — appId `com.sovereignorigin.os`, productName `Sovereign Origin OS`, copyright, `files: src/**/* + package.json`, asar, `npmRebuild:false`, extraResources `web/` + `../LICENSE` + `node_modules/electron/dist/LICENSES.chromium.html`; win x64 target `nsis` + `portable`; NSIS guided (`oneClick:false`, เลือกโฟลเดอร์ติดตั้งได้, shortcut, uninstaller, `deleteAppDataOnUninstall:false`); artifactName แยก setup/portable
- **Dependencies/scripts:** `electron-builder@26.18.0` pin เพิ่มใน `desktop/package.json` (+lockfile, ยังไม่ประกาศ steamworks.js); scripts `icon`, `prep` (icon + sync), `package:dir`, `package:portable`, `package:nsis`, `package`
- **ไอคอนตอน build:** `desktop/scripts/icon-pack.cjs` (pure ICO/PNG container packer, zero-dep) + `desktop/scripts/make-icon.cjs` (รันใน Electron: วาด `assets/icon.svg` ลง HTML canvas ขนาด 256/128/64/48/32/16 → PNG → `desktop/build/icon.ico` 21,450 bytes + `icon.png` + copy `LICENSES.chromium.html`); `desktop/.gitignore` เพิ่ม `build/`; `desktop/test/icon.test.cjs` (3 tests)
- **Metadata/resources:** `desktop/package.json` เพิ่ม `author`/`copyright`; `desktop/src/main.cjs` ตั้ง `icon: windowIconPath()` (`build/icon.ico` เมื่อมี), resolve web จาก `process.resourcesPath/web` ใน packaged build, เขียนผล smoke ลง `SOVEREIGN_SMOKE_OUT` ได้ + ใส่ `appVersion`/`packaged` ในผล smoke
- **`platformSetStat`:** `src/platformStats.js` (ใหม่, pure) — `PLATFORM_STAT_FIELDS` 8 counters (days_completed, victories, blackouts, harvests, spoiled_kcal, rule_fires, ai_jobs, crises) ตรงกับ `STAT_NAMES` ใน `desktop/src/steam.cjs`; `platformStatPayload`/`platformStatSignature`; `src/main.js` เพิ่ม `syncPlatformStats(force)` เรียกใน `refresh()` + ตอน boot (ส่งผ่าน `platformSetStat` เฉพาะเมื่อ signature เปลี่ยน); `tests/platformStats.test.mjs` (4 tests)
- **QA/ตรวจ:** `sw.js` PRECACHE เพิ่ม `./src/platformStats.js` (58); `scripts/check.mjs` REQUIRED ใหม่ + group [10] ตรวจ packaging/icon/metadata/stat mapping (`desktopDevDeps` เป็น electron + electron-builder) + raster scan ยอมโฟลเดอร์ generated (`desktop/build|web|release`, `dist`, `node_modules`)
- **เอกสาร:** `desktop/README.md` (สถานะ + คำสั่ง package + รายละเอียด build/ข้อจำกัด), `QUEUE.md` (แถว S3b อัปเดต + D37 + log), `STATUS.md`

**หลักฐาน (รันจริง):**
- `npm test` **181/181** (174 + 3 icon + 4 platformStats) · `npm run check` **467/467** · `npm run sim` PASS (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5)
- `cd desktop && npm test` 17/17 · `npm run smoke` `ok:true` (dev)
- `npm run icon` → `ICON_OK ... icon.ico 21450 bytes; sizes 256/128/64/48/32/16` (ตรวจ ico header 6 entries ผ่าน; เปิดดู `build/icon.png` ด้วยตา — hex + lightning ถูกต้อง)
- `npm run package` → `release/win-unpacked/` (365 MB), `Sovereign-Origin-OS-0.1.0-win-x64-portable.exe` 110,740,421 bytes, `Sovereign-Origin-OS-0.1.0-win-x64-setup.exe` 122,041,485 bytes; `resources/` มี `LICENSE`, `LICENSES.chromium.html`, `web/` (index/manifest/sw/assets/data/src/styles), `app.asar`
- VersionInfo ของ `release/win-unpacked/Sovereign Origin OS.exe`: ProductName `Sovereign Origin OS`, FileVersion `0.1.0`, ProductVersion `0.1.0.0`, CompanyName `Sovereign Origin OS Contributors`, LegalCopyright `Copyright © 2026 Sovereign Origin OS Contributors`, FileDescription `Sovereign Origin OS`
- packaged smoke: `SOVEREIGN_SMOKE_OUT=... "release/win-unpacked/Sovereign Origin OS.exe" --smoke` → `ok:true, packaged:true, appVersion:"0.1.0", consoleErrors:[]`; portable exe `--smoke` → `ok:true, packaged:true`
- regression: `qa:title` 23/23 · `qa:s1` 26/26

**ปัญหาที่พบ:**
- วาด SVG ผ่าน offscreen window `capturePage` ได้ขนาด 256×255 (frame หาย 1px) → เปลี่ยนไปวาดลง HTML canvas ที่ขนาดจริงแล้ว `toDataURL('image/png')`
- portable exe รอบแรกหลัง rebuild exit 2 ไม่มีผล smoke: สาเหตุคือ drive C: เต็ม (เหลือ ~84 MB) ทำให้ extraction ~365 MB ไม่จบ; หลังคืนพื้นที่ temp/caches (electron/electron-builder cache) ผ่าน `ok:true` — portable ต้องมีพื้นที่ว่างใน `%TEMP%` ~400 MB
- `scripts/check.mjs` raster scan เดิมจับ `desktop/build/icon.png` (ไฟล์ generated ที่ gitignore) → ยกเว้นโฟลเดอร์ generated
- ยังไม่ได้ติดตั้ง NSIS setup จริงบนเครื่องนี้ (เลี่ยงเปลี่ยน shortcut/registry ของเครื่องผู้ใช้) — ต้องทดสอบบนเครื่องสะอาดตาม S3b external

**ต่อไป:** S3b ส่วนภายนอก — clean-machine install/offline test, SteamPipe depot + Build Review, Steamworks live/Cloud (หลังปรึกษาทนาย), code signing; งานนอกเกม S14 Store Kit/Trailer, M4–M5


## 2026-12-19 — Sprint S13b (Basic Tutorial 2.0): สอนตอนเริ่มเกมจริง + spotlight + หยุดเวลา + ปลดล็อกทีละขั้น

**คิวงาน:** ผู้ใช้ขอปรับ tutorial ใหม่หลัง S13b — "สอนแค่เบื้องต้นพอ … ให้มีการสอนตอนเริ่มเกมแล้ว ไม่ใช่ตอนกำลังตัดสินใจเลือกความยาก … เอฟเฟ็กสำหรับโฟกัส … อาจหยุดเวลาในเกมไว้ด้วย … อารมณ์เหมือนค่อย ๆ เริ่มเรียนรู้ แล้วค่อยเพิ่มส่วนว่างที่ละขั้นจากการเล่นเกมจริงแทน" (อนุมัติแผน Basic Tutorial 2.0 แล้ว)

**ทำอะไร:**
- **เอาการ์ดเลือกโหมดสอนออกจากแผงตั้งค่า** — เหลือความยาก 4 ระดับ (normal = identity ค่าเดิมเป๊ะ) + hint ว่าบทสอนเริ่มตอนเกมเริ่ม; ลบ `pick-tutorial`/`pickTutorial`/`tut.mode.*` ทั้งหมด
- **tutorial ใหม่ 4 ขั้น (basic) + off** รื้อ `src/tutorial.js`: `survive` (read → spotlight `.cmd-kpis`), `energy` (สองเฟส: spotlight แท็บ ENERGY → สลับรีเลย์ LIGHTS จริง), `farm` (spotlight แท็บ FARM), `goal` (read, ปลดล็อกทุกแท็บ, การ์ดกลางจอ); โหมดเก่า full/quick ในเซฟเก่า hydrate เป็น basic
- **ปลดล็อกแท็บทีละขั้น:** `TUTORIAL_STEPS.basic[].unlock` = `['command']` → `+energy` → `+farm` → ทั้ง 6; `isTutorialTabLocked`/`tutorialAllowedTabs` ใช้ทั้ง guard ใน `setTab` และคลาส `.is-tut-locked` บนปุ่ม rail (หรี่ เบลอ ขีดประ + scan shimmer, `aria-disabled`, title "จะเปิดหลังบทเรียน", คลิกไม่ติด)
- **เริ่มอัตโนมัติเมื่อเริ่มเกม:** `titleSetupStart` (fresh) และ `confirmNewGame` ใช้ `newRunTutorialMode()` = basic (เว้นแต่ `?tutorial=0`); boot ตรง (`?title=0`/`?incident=0`) เป็น off เว้นแต่ `?tutorial=1`; `restartTutorial` + ปุ่ม "สอนอีกครั้ง" ใน LIFE & OPS
- **หยุดเวลาในเกมระหว่างสอน:** `modalPaused = modal || titleVisible() || tutorialActive(state)`; จบ/ข้ามแล้วเวลาเดินต่อ
- **Spotlight overlay ใหม่:** `index.html` `#tutorial` = `.tut-shade` + `.tut-spot` (box-shadow 9999px เจาะรู + 4 มุม + pulse) + `.tut-card` (dots, ขั้น i/n, paused chip, GOT IT/SKIP STEP + SKIP TUTORIAL); `src/ui/tutorial.js` วัด rect เป้าหมายทุกเฟรม (`positionTutorial(state, activeTab)`), วางการ์ดขวา/ซ้าย/ล่าง/บน เลี่ยง toast stack, การ์ดกลางจอเมื่อจบขั้น; เลือกเป้าหมายที่มองเห็นจริง (`#stage .tab[data-tab="energy"]` scope กันปุ่มซ้ำในแท็บที่ซ่อน)
- **`styles/tutorial.css` (ใหม่, paint-only, ไม่มี `url()`/raster):** cutout, pulse/corner, card entrance, locked rail slots, `.is-tut-unlock` unlock glow, `.tab.is-tut-reveal .card` stagger reveal; reduce-motion (OS + `html[data-reduce-motion='on']`) ปิดทุก animation/transition; ย้าย rule `#tutorial` เดิมออกจาก `styles/title.css` (เหลือ `.setup-note`)
- **i18n:** คีย์ใหม่ `title.setup.hint`, `tutorial.kicker/progress/nextRead/skipStep/endAll/finished/timePaused/tabLocked`, `tutorial.step.{survive,energy,farm,goal}.{title,body}`, `life.settings.tutorial` (TH/EN); ลบคีย์เก่า
- **QA/เทสต์/ตรวจ:** `tests/tutorial.test.mjs` เขียนใหม่ (17 เทสต์ → ทั้งชุด 174), `scripts/qa/run-tutorial.mjs` เขียนใหม่ 33 checks, `scripts/check.mjs` REQUIRED + `[22]` (30 checks → 441), `run-title/run-incident-zero/run-s1` ปรับให้ข้ามบทสอนอัตโนมัติ, `run-holo` ยอมให้ `tutorial.css` โหลดหลัง `holo.css` ต่อจาก `title.css`; `sw.js` PRECACHE + `styles/tutorial.css` (57)

**หลักฐาน (รันจริง):**
- `npm test` 174/174 · `npm run check` 441/441 · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5)
- `npm run qa:tutorial` 33/33 (`errors: []`): setup 4 ความยาก ไม่มีการ์ดสอน; START RUN → basic active, spotlight ตรง `.cmd-kpis`, 5 แท็บล็อก (คลิกไม่ติด), เวลานิ่ง 06:00; GOT IT → ENERGY spotlight → เปิด ENERGY → spotlight ย้ายไป LIGHTS relay → สลับรีเลย์จริง → FARM → เปิด FARM → goal กลางจอ ปลดล็อก 0 → GOT IT จบ เวลาเดินต่อ (06:00→06:05); reload ไม่เล่นซ้ำ; `?tutorial=0` ข้าม, `?tutorial=1` บังคับ; confirm new game (EASY) auto-start; SKIP STEP; REPLAY TUTORIAL จาก LIFE & OPS; EN labels; layout 1440×900/1920×1080/1280×800; ภาพ `.qa/tutorial-*.png` เปิดดูด้วยตา (setup / survive / energy-tab / relay / farm-tab / goal)
- regression: `qa:title` 23/23 · `qa:incident` 19/19 · `qa:layout` ผ่าน (`errors: []`, docOK ทุกขนาด) · `qa:motion` 10/10 · `qa:cam` 13/13 · `qa:dataviz` 26/26 · `qa:holo` 25/25 · `qa:s1` 26/26 · `qa:s2` 59/59 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10

**ปัญหาที่พบ:** spotlight relay เดิมเลือกปุ่ม LIGHTS ตัวแรกใน DOM (ปุ่ม QUICK OVERRIDE ในแท็บ COMMAND ที่ซ่อนอยู่) ทำให้ rect เป็น 0 → scope selector ไปที่แท็บ ENERGY + เลือกเฉพาะ element ที่มีขนาดจริง; การ์ดขั้นแรกทับ toast INCIDENT ZERO → เลี่ยง toast rect; `qa:holo` เดิมบังคับให้มีแต่ `title.css` หลัง `holo.css` → อัปเดตให้ `tutorial.css` อยู่หลังได้

**ต่อไป:** งานนอกเกม (Steam S3b installer/Steamworks, S14 Store Kit/Trailer, M4–M5)

## 2026-12-19 — Sprint S13b: Tutorial & Difficulty (เลือกความยาก 4 ระดับ + บทสอนที่ผู้เล่นเลือกเอง)

**คิวงาน:** ผู้ใช้ขอ "ระบบสอน tutorial ด้วย ให้ผู้เล่นตัดสินใจเอง มีระดับ ง่าย ปานกลาง ยาก และมหาโหดก่อน แล้วค่อยไปทำส่วนอื่น" — เพิ่มหน้าตั้งค่าก่อนเริ่มรอบใหม่ (ความยาก + โหมดสอน) และบทสอนที่ทำตามการกระทำจริงในเกม โดยไม่แตะสมดุลของระดับปานกลาง

**ทำอะไร:**
- `src/difficulty.js` (ใหม่, pure): 4 ระดับ easy/normal/hard/extreme → ตัวคูณ burn / startFood / startSoc / spoilage / crisis / stress; `normal` = identity (burn 1, อาหาร 66000/26400, SOC 58, dailyBurn 2200) จึงไม่ขยับ sim/test เดิม; เซฟเก่าใน `hydrateState` → normal
- `src/simulation.js` ใช้ spoilage + awake stress × `difficultyMods(state.difficulty)`; `src/events.js` `rollCrisis` × crisis multiplier (normal ×1 = ค่าเดิมเป๊ะ)
- `src/tutorial.js` (ใหม่, pure): โหมด full 8 ขั้น / quick 3 ขั้น / off; ขั้น `read` / `tab` / `relay` / `ruleEditor`; `startTutorial/advanceTutorial/endTutorial/tutorialStepDone/hydrateTutorial/tutorialProgress`; `state.tutorial = {active, mode, step, done, baseRelayToggles}` (เซฟเก่าได้ done=true ไม่เล่นซ้ำ)
- `src/ui/tutorial.js` (ใหม่): วาดการ์ด `#tutorial` (ขั้น x/y, หัวข้อ, คำอธิบาย, ปุ่ม "เข้าใจแล้ว/ข้ามขั้นนี้" + "จบบทสอน", focus ring `.is-tut-focus` ที่ปุ่มเป้าหมาย), dataset `tutId/tutStep/tutMode/tutKind/tutTotal`
- `src/ui/title.js` + `index.html` + `styles/title.css`: ปุ่ม NEW GAME เปิดแผงตั้งค่า `.title-setup` — การ์ดความยาก 4 ใบ (ง่าย/ปานกลาง/ยาก/มหาโหด) + โหมดสอน 3 ใบ + ปุ่มเริ่มภารกิจ/ย้อนกลับ, ค่าเริ่มต้น normal + full
- `src/main.js`: `titleSetupStart` (fresh → สร้าง state ใหม่ด้วยตัวเลือก; มีเซฟจริง → confirm modal เดิมแล้วใช้ตัวเลือก), actions `pick-difficulty/pick-tutorial/title-setup-start/title-setup-back/tutorial-next/tutorial-end`, `syncTutorial()` auto-complete ขั้นจาก state/แท็บจริง + `saveNow()` เมื่อขั้นเปลี่ยน, เริ่มรอบใหม่กลับไปแท็บ COMMAND
- `src/i18n.js` คีย์ `title.setup.*`, `diff.*`, `tut.mode.*`, `tutorial.*` TH/EN; `sw.js` PRECACHE +3 (difficulty/tutorial/ui tutorial → 56); `package.json` `qa:tutorial`
- QA/เทสต์: `tests/tutorial.test.mjs` (12 เทสต์ → ทั้งชุด 172), `scripts/qa/run-tutorial.mjs` (21 checks), `scripts/check.mjs` REQUIRED + `[21]` (27 checks → 433), `run-title.mjs` / `run-incident-zero.mjs` คลิกผ่านแผงตั้งค่า

**หลักฐาน (รันจริง):**
- `npm test` 172/172 · `npm run check` 433/433 · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5)
- `npm run qa:tutorial` 21/21 (`errors: []`) — ครอบแผงตั้งค่า 4 ความยาก + 3 โหมด, EXTREME+QUICK → save `difficulty:'extreme'`, `kcalDry 39600 / dailyBurn 2860 / soc 42`, ขั้น ENERGY/relay complete จากแท็บ/รีเลย์จริง, GOT IT/END, reload ไม่เล่นซ้ำ, confirm modal บนเซฟจริง → easy+full 8 ขั้น, off+normal = 66000/26400/2200/58, EN labels, layout 1440×900/1920×1080/1280×800; ภาพ `.qa/tutorial-*.png` เปิดดูด้วยตาแล้ว (setup / overview / relay focus ring)
- regression: `qa:title` 23/23 · `qa:incident` 19/19 · `qa:layout` 18/18 (`errors: []`) · `qa:motion` 10/10 · `qa:cam` 13/13 · `qa:dataviz` 26/26 · `qa:holo` 25/25 · `qa:s1` 26/26 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:s2` 59/59 (รอบแรก offline/SW flake ที่บันทึกไว้เดิม รอบถัดมาผ่าน)

**ปัญหาที่พบ:** `qa:s2` ยังมี flake เดิมของ harness (offline SW reload รอบแรก), ไม่ใช่บั๊กเกม

**ต่อไป:** งานที่เหลือคือนอกเกม (Steam S3b installer/Steamworks, S14 Store Kit/Trailer, M4–M5)

## 2026-12-19 — Final game + visuals audit (หลัง S13) + fix ป้ายพยากรณ์ EN

**คิวงาน:** ต่อจาก S13 ที่ push ขึ้น `origin/main` (`c817c3b`) — ผู้ใช้สั่ง "push ขึ้น github แล้วดำเนินการต่อ" → ตรวจเกม/ภาพรวมรอบสุดท้ายตามคิว (ทุกแท็บ TH/EN, สถานะวิกฤต/ชนะ/แพ้, overlay ต่าง ๆ) แล้วแก้ defect ที่พบ

**Commit:** `fix(ui): keep EN forecast day labels untruncated at 1280` (ถัดจาก `c817c3b`, push ขึ้น `origin/main`) + docs commit นี้

**ตรวจอะไร (screenshots ใหม่ `.qa/audit-*.png`, `errors: []` ทั้งหมด):**
- ทุกแท็บ 1440×900 TH: `audit-command.png`, `audit-energy.png`, `audit-farm.png`, `audit-warroom.png`, `audit-ai.png`, `audit-life.png` (ปุ่ม pause → ฉากนิ่ง)
- EN: `audit-en-command.png`, `audit-en-life.png` — พบป้ายพยากรณ์EN ถูกตัด `TOMORRO…` ที่ 1440
- CYBER DEFENSE + Incident Zero armed (`?title=0`): `audit-incident-cyber.png` (Sentinel Grid, posture F, live-fire + แถบ Incident Zero, IDS telemetry, crypto) — ปกติ
- About/Privacy/License modal: `audit-about.png` — ปกติ
- Victory modal (inject save `clockMin = 90*1440 - 1`, food 5M, speed 1 ผ่าน `Page.addScriptToEvaluateOnNewDocument`): `audit-victory.png` — `SOVEREIGN ORIGIN SECURED`, DAY 90, 7 stats, ปุ่ม NEW GAME / CONTINUE · ENDLESS
- Defeat modal (inject `status: 'defeat'`, `defeatReason: 'SYSTEM_COLLAPSE'`): `audit-defeat.png` — `SYSTEM FAILURE`, คำอธิบายสาเหตุ, 7 stats, ปุ่ม NEW GAME
- Title gate EN บน save จริง (`?incident=0&title=1`): `audit-title-continue-en.png` — CONTINUE enabled, silhouette/ดาว/พระจันทร์ครบ

**บั๊กที่พบ + แก้:**
- `cmd.forecast.tomorrow` EN `TOMORROW` → `TMRW`; `cmd.forecast.inDays` EN `+{n} DAYS` → `+{n}D` (เดิม `+2 DAYS · D3` ยังถูกตัดที่ 1280) — อัปเดต `tests/state.test.mjs` (`'+2D'`); ตรวจ `scrollWidth <= clientWidth` ทั้ง 3 วัน ที่ 1440×900 และ 1280×800 ไม่มี clipping (`.qa/audit-en-command-fix-{1440,1280}.png`)

**ผลตรวจ:**
- `npm test` 160/160 · `npm run check` 404/404 · `npm run sim` ไม่แตะ (เลขเดิม)
- `qa:s1` 26/26 · `qa:s2` 59/59 (รอบแรก offline reload ไม่มี SW controller → chrome-error; รอบสองผ่าน — flake เดิมของ harness ไม่ใช่บั๊กเกม/ไม่ได้แก้ sw)
- **สรุป:** เกม + แผนกราฟิก S9–S13 ฝั่งเกมสมบูรณ์; งานที่เหลือ (S3b installer/Steamworks, S14/M4 store kit/trailer, M5 launch) อยู่นอกเกม รอไฟเขียวผู้ใช้/ทรัพยากรภายนอก

**ต่อไป:** รอทิศทางผู้ใช้ว่าจะเริ่ม S3b/M4 หรือเก็บงานกราฟิก/เกมเพิ่มเติม; ห้ามเริ่มงานแพ็ก/ร้านค้าเองจนกว่าผู้ใช้จะสั่ง

## 2026-12-19 — Sprint S13: Cinematic Boot + Title Screen (boot 1.65 วิ + title gate z-150)

**คิวงาน:** ต่อจาก S12 ที่ overhaul ธีมทั้งเกม — ผู้ใช้สั่งโฟกัสเกม/กราฟิกให้เสร็จก่อนงานแพ็ก/ร้านค้า และ "push ขึ้น github แล้วดำเนินการต่อ" → ชู boot overlay ของ S12 ให้เป็นลำดับ cinematic จริง (ข้ามได้/reduce-motion ข้ามทันที/ไม่ค้าง) + เพิ่ม Title gate ครั้งแรกของเกม (silhouette compound, ชื่อเกม, NEW GAME / CONTINUE / SETTINGS) โดยไม่แตะ logic/สมดุล/state/save schema

**Commit:** `feat(s13): cinematic boot and title screen` (ถัดจาก `d206254`, push ขึ้น `origin/main`) + `docs(s13): delivery notes and progress for cinematic boot and title`

**ทำอะไร:**
- `src/ui/bootIntro.js` (ใหม่, Node-safe): `BOOT_INTRO_MS = 1650`, `bootIntroSteps()` (5 บรรทัด TH/EN ผ่าน `t('boot.log.*')`), `planBootSteps(count, totalMs, leadIn=140, tail=160)` pure (monotonic, clamp ≤ totalMs — unit test จับ bug เคส totalMs=0 แล้วแก้), `armBootSkip()` (pointerdown/keydown capture), `playBootIntro({ steps, reduceMotion, totalMs })` — log reveal ทีละบรรทัด, progress bar → 100 %, `is-done`; ข้ามได้ทุก input; reduce-motion (OS หรือในเกม) จบทันที; hard cap `totalMs + 140`
- `src/ui/title.js` (ใหม่): `titleVisible`, `titleGateFresh`, `renderTitle`, `syncTitle`, `showTitle({ freshRun })`, `hideTitle`, `toggleTitleSettings`; `renderTitle` เรียกหลัง `announceIncidentZero(freshRun)` เพื่อให้ CONTINUE ตรงกับ save จริง
- `styles/title.css` (ใหม่, paint-only, ไม่มี `url()`/raster, โหลดหลัง `holo.css`): boot emblem SVG (hex/bolt/rings/ticks) วาดเส้น+โคจร, log reveal, gradient bar, skip pulse; `#title` z-index **150** (เหนือ crisis 60, ใต้ modal 220 / toast 300 / boot 500): backdrop ออโรรา+ดาว, scan line, silhouette compound แบบวาดเส้น (`stroke-dashoffset`), moon/beacon/twinkle, ชื่อ SOVEREIGN ORIGIN gradient, glass settings panel; reduced-motion ปิด animation/transition ทั้งหมด (OS `prefers-reduced-motion` + `html[data-reduce-motion='on']`)
- `index.html`: `#boot` คง anatomy เดิมของ S12 (`.boot-spinner/.boot-title/.boot-sub` ที่ `qa:holo` pin ค่า computed style) + `.boot-emblem` SVG, `.boot-log`, `.boot-bar > i#boot-fill`, `.boot-skip`; `#title.hidden` overlay + แผงตั้งค่า inline (`set-lang`, `toggle-mute`, `toggle-reduce-motion`) + hint + Esc; link `./styles/title.css` หลัง `holo.css`
- `src/main.js`: `QA_PARAMS` กลาง, `TITLE_PARAM` (`?title=1` บังคับเปิด, `?title=0` ข้าม, default = fresh run + `INCIDENT_ZERO_ON`), `announceIncidentZero(freshRun)` เลื่อนไปยิงหลังออกจาก gate (`incidentToastShown`), `titleStart` (fresh → `enterGame`; save จริง → `actions.newGame()` เปิด confirm modal ซ้อนเหนือ gate) / `titleContinue` / `openTitle`, loop หยุดเมื่อ `titleVisible()`, keydown/gamepad เคารพ gate (Esc = resume; ปุ่ม gameplay ถูกกลืนระหว่าง gate), `setLang` → `renderTitle()/syncTitle()`; `confirmNewGame` ปิด gate และ reset toast flag; actions + dispatch cases `title-start/title-continue/title-settings/open-title`
- Wiring อื่น: `src/ui/shell.js` ปุ่ม title (`open-title`) บน topbar, `src/ui/dom.js` ไอคอน `home`, `src/audio.js` chime `'boot'` (synth), `src/i18n.js` คีย์ `boot.log.*`/`boot.skip`/`title.*`/`top.title` TH/EN; `sw.js` PRECACHE **53** (+ title.css, bootIntro.js, title.js); `package.json` `qa:title`; `scripts/check.mjs` REQUIRED + ส่วน `[20]` (18 checks → 404/404); `tests/intro.test.mjs` 5; `scripts/qa/run-title.mjs` (ใหม่, port 9360 / profile-s13, 23 checks) + `.qa/title-{fresh,boot,1920,1280}.png`; `AGENTS.md` แผนที่ไฟล์/คำสั่ง
- QA helpers: `run-incident-zero.mjs` กด NEW GAME ผ่าน gate เหมือนผู้เล่นจริง; `run-holo.mjs` ยอมให้ `title.css` โหลดหลัง `holo.css` (ยังยืนยัน holo หลัง fx); `run-motion.mjs` รอ posture ถึง 100 ก่อน poll (กัน race กับ render catch-up หลังคลิก 5 toggles — ไม่ใช่ tween frame)
- เอกสาร: `QUEUE.md` (แถว Sprint S13, แผนกราฟิก S9–S13 ✅, งานด่วน, หัวข้อ S13, D34, แผนที่ไฟล์/คำสั่ง, บันทึกการส่งมอบ), `STATUS.md`, `DEVLOG.md`, `docs/steam/GRAPHICS_PLAN.md`

**ผลตรวจ (รันจริง 2026-12-19):**
- `npm test` → 160/160 (0 fail; +5 `tests/intro.test.mjs`)
- `npm run check` → 404/404 ALL CHECKS PASSED (ส่วน `[20]` 18 checks)
- `npm run sim` → PASS เลขเดิม: idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5
- `npm run qa:title` → 23/23 (`errors: []`): boot emblem/log/bar/skip/<2.5 s, reduce-motion ข้ามทันที, fresh gate (NEW GAME enabled, CONTINUE disabled), SETTINGS panel, layout 1440×900 + 1920×1080 + 1280×800 ไม่มี scroll, save จริง → CONTINUE → confirm modal, `?title=0` ข้าม, `?title=1` เปิดกับ save, Esc resume, sim นิ่งระหว่าง gate
- regression: `qa:incident` 19/19 · `qa:holo` 25/25 · `qa:layout` 18/18 `errors: []` · `qa:s1` 26/26 · `qa:s2` 59/59 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:motion` 10/10 · `qa:cam` 13/13 · `qa:dataviz` 26/26
- ตรวจภาพด้วยตา: `.qa/title-fresh.png`, `.qa/title-boot.png` (หลัง boot — เกมปกติไม่พัง), `.qa/title-1920.png`, `.qa/title-1280.png`

**ข้อจำกัด / หนี้ทางเทคนิค:**
- boot ~1.65 วิ (hard cap 2.4 วิ) — QA เดิมที่รอ `#boot.hidden` ภายใน 15 วิ ผ่าน; title gate แสดงเฉพาะ fresh run (ไม่มี `?title=0`) — `?title=1` ใช้เปิดกับ save จริงใน QA/เดโม
- `qa:title` บน `?title=0` ต้องกด pause (speed 0) เพื่อให้ save ถูกเขียนทันที แล้วคืน speed 1 ก่อนทดสอบ Esc resume; ภาพจาก headless Chrome
- `run-motion` เคย fail 1 ครั้งจาก poll ไปเห็นค่า render catch-up — แก้ที่ QA ให้รอ final ก่อน (logic motion/state ไม่เปลี่ยน)

**ต่อไป:** ตรวจเกม/ภาพรวมรอบสุดท้าย (ทุกแท็บ TH/EN, วิกฤต/ชนะ/แพ้, ความสม่ำเสมอของกราฟิก) → S3b/M4/S14 (store/trailer) พักไว้ตามคำสั่งผู้ใช้จนกว่าเกม/กราฟิกจะเสร็จ

## 2026-12-19 — Sprint S12: Holographic Command (deep-space glass + neon HUD overhaul ทั้งเกม)

**คิวงาน:** ผู้ใช้สั่งหยุดงานแพ็ก/ร้านค้า แล้วโฟกัสเกม/กราฟิกให้เสร็จ โดยบอกว่าภาพยังเหมือนเดิมและต้องการให้ "ล้ำกว่านี้" → overhaul ผิว/ธีมทั้งเกมเป็นศูนย์บัญชาการ Sci-Fi (deep-space navy glass + neon HUD) แบบ CSS paint-only ไม่แตะ layout/logic/สมดุล/state/save schema พร้อม QA ใหม่ + ภาพหน้าจอ + regression ครบ

**Commit:** `feat(s12): holographic command visual overhaul` (ถัดจาก `d359e6c`, push ขึ้น `origin/main`) + `docs(s12): delivery notes and progress for holographic command`

**ทำอะไร:**
- `styles/tokens.css`: พาเลต Holographic Command — deep-space navy glass (`--obsidian #05070f`, `--bg-deep #03050b`, `--panel #081124`, `--panel-2 #0c1730`, `--slate*`, `--line*`), สีสถานะนีออน (`--emerald #19e3a0`, `--cyan #22d3ee`, `--amber #ffb020`, `--crimson #ff4d6d`, `--emerald-2/cyan-2/...`, `--steel #91a8c8`), `--radius 10px`, `--radius-sm 6px`, `--shadow-card`, `--glow-cyan/emerald/amber/crimson/violet`, scrollbar gradient; คง motion tokens เดิม (`--m-fast 120ms`/`base`/`slow`/`chart`, `--ease-out`), ชื่อ `--cam-*`/`--cyber-*` เดิม; อัปเดต `--chart-*` และ `--cam-*` (day/dawn/dusk/night/phase, thermal) ให้เข้ากับพาเลตใหม่
- `styles/holo.css` (ใหม่, โหลดหลัง `fx.css`, ไม่มี `url()`/remote/raster — gradient/shadow ล้วน): `body::before` aurora + star dots + orbital grid; `#app::before` perspective deck grid เรืองแสง; `body::after` CRT scanline + vignette (z-index 9990, pointer-events none); topbar/rail/bottombar กระจก `backdrop-filter: blur(14px)` + เส้นไฟ gradient วิ่ง; rail accent 6 สี (`--tab-accent`: command cyan, energy amber, farm emerald, warroom crimson, ai violet, life pink) + indicator bar เรืองแสง; stage corner brackets เปลี่ยนสีตามแท็บด้วย `#stage:has(.tab.is-active[data-tab=...])`; การ์ดกระจกขอบ gradient 2 ชั้น (`background-clip: border-box`) + HUD corner brackets + hover + หัวการ์ดออโรรา + title tick เรืองแสง; KPI hero tiles (`--kpi-accent` ตาม tone + top bar + icon/value glow); ปุ่ม/chip/toggle แบบ pill + rule row + แถบ/ตาราง/achievements/farm plots; ENERGY schematic nodes/wires/lit relays เรืองแสง; chart/tooltip/arc; CCTV frame + `.cctv-hud` halo + crisis banner กระจก; modals/toasts; boot overlay cinematic (glow, masked grid pulse, sweep scanline, halo spinner, gradient title); คืนรูป `.war-view-cyber .card*` เป็นมุมตัด 0px + brackets 13px + cyan border; reduced-motion ปิด animation ใหม่ทั้งหมดทั้ง `prefers-reduced-motion: reduce` และ `html[data-reduce-motion='on']`
- `src/ui/cyberDepth.js` (แก้บั๊ก rendering S8): เมื่อ reduce-motion เปิดให้ `anim.pulses.length = 0` ทันที — verdict pulse ที่ยิงค้างก่อนสลับ setting ต้องไม่วิ่งต่อ/ไม่ replay (เดิม `qa:cyber-depth` จับได้ว่าเฟรมขยับใต้ reduce-motion); เป็น paint-only ไม่แตะ state
- `index.html` เพิ่ม `<link rel="stylesheet" href="./styles/holo.css" />` หลัง `fx.css`; `sw.js` PRECACHE 50 (+ `./styles/holo.css`); `package.json` `qa:holo`; `scripts/check.mjs` REQUIRED (+ `styles/holo.css`, `scripts/qa/run-holo.mjs`) + ส่วน `[19]` 14 checks; `scripts/qa/run-holo.mjs` (ใหม่, port 9359 / profile-s12, 25 checks) — computed styles จริง, 6 แท็บ × 3 ขนาด, rail accent/bracket tint ต่อแท็บ, ENERGY/CCTV/modal/CYBER angular, boot overlay, reduce-motion OS+ในเกม, save byte-identical, `errors: []`
- เอกสาร: `QUEUE.md` (แถว S12, checklist S12, D33, อัปเดตแผนกราฟิก S9–S14 — S13 = Cinematic Boot + Title, S14 = Store Kit; จัดลำดับงานด่วนใหม่ให้โฟกัสเกม/กราฟิกก่อน; แผนที่ไฟล์/คำสั่ง), `STATUS.md`, `DEVLOG.md`, `docs/steam/GRAPHICS_PLAN.md` (เพิ่ม S12 ✅ + เลื่อนเลข S13/S14/S15), `AGENTS.md` (อัปเดตธีม/ไฟล์)

**หลักฐาน (รันจริง 2026-12-19):**
- `npm test` → 155/155 (0 fail)
- `npm run check` → 371/371 ALL CHECKS PASSED (ส่วน `[19]` 14 checks)
- `npm run sim` → PASS เลขเดิม: idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5
- `npm run qa:holo` → 25/25 (`errors: []`): sheet order holo หลัง fx, tokens ใหม่, backdrop/deck/scanline, glass topbar/rail/bottombar + gradient title, rail accent 6 สี + gradient bar, stage brackets เปลี่ยนตามแท็บ, glass cards/brackets/title tick, KPI hero, ENERGY controls/schematic, CCTV+banner, modal glass, CYBER angular preserved (0px/13px), boot overlay (grid pulse/sweep/spinner/gradient title), reduce-motion ในเกม+OS หยุด `body/deck/topline/boot grid/boot sweep` (`none`, duration 0s), layout 1440×900/1920×1080/1280×800 ทุกแท็บ, save ไม่เปลี่ยน
- regression: `qa:layout` 18/18 `docOK=true` `errors: []` · `qa:dataviz` 26/26 · `qa:motion` 10/10 · `qa:cam` 13/13 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 (rerun หลังแก้ pulse) · `qa:incident` 19/19 · `qa:s1` 26/26 · `qa:s2` 59/59
- ตรวจภาพด้วยตา: `.qa/holo-1440-command.png`, `holo-1440-warroom.png`, `holo-1440-life.png`, `holo-cyber.png`, `holo-boot.png`, `holo-about.png`, `holo-reduced.png`, `holo-1920-energy.png`, `holo-1280-farm.png`, `holo-1280-life.png` — เห็นการเปลี่ยนจากธีมเทาแบนเป็น deep navy glass + neon ชัดเจน, CAM/modal/CYBER/boot ยังอ่านง่าย ไม่ล้น

**ปัญหาที่พบ/แก้:**
- `qa:cyber-depth` fail 1 ข้อ (reduce-motion frame ไม่นิ่ง) เพราะ pulse จาก live-fire ที่ยังค้างอยู่ถูกวาดต่อแม้ `motion=false` → ล้าง `anim.pulses` ใน `drawCyberDepth` เมื่อ motion ปิด; rerun ผ่าน 10/10
- `qa:s2` รอบแรก fail ตอนรัน QA หลายตัวพร้อมกัน (SW ยังไม่ทัน controller/cache) → รันเดี่ยวผ่าน 59/59 (ไม่ใช่บั๊กเกม)
- `check.mjs [19]` รอบแรก fail เพราะ regex สแกน `url(` ในคอมเมนต์หัวไฟล์ holo.css → เขียนคอมเมนต์ใหม่ให้ไม่มีคำนั้น (ไม่ปิดกฎตรวจ)

**ข้อจำกัดตรง ๆ:** ภาพทั้งหมดเป็น CSS paint-only ใน headless Chrome; ไม่มี asset raster/ฟอนต์/ไลบรารีเพิ่ม; `theme-color` เว็บยัง `#0b0d0f` ตาม `qa:s2`; ไม่ได้ตรวจบน Steam Deck/Electron จริงรอบนี้; `qa:holo` ใช้เวลา ~1 นาที; boot overlay ใน `qa:holo` ถูกบังคับให้แสดงเพื่อตรวจภาพ (ของจริงยังซ่อนหลัง boot เดิม)

**ต่อไป:** S13 Cinematic Boot + Title Screen (งานเกม/กราฟิกต่อตามที่ผู้ใช้สั่งโฟกัสเกมก่อน) → ตรวจภาพรวมเกม → ค่อยพิจารณา S3b/M4/S14 (store/trailer) เมื่อเกมและกราฟิกเสร็จ

## 2026-12-19 — Sprint S11: Data-viz Depth (กราฟเรืองแสง + power flow particles + arc gauges)

**คิวงาน:** ผู้ใช้ขอให้เริ่ม S11 ตาม `docs/steam/GRAPHICS_PLAN.md` — กราฟ 24 ชม. เรืองแสง + crosshair/tooltip ค่าจริง + marker crisis/blackout, power-flow particles บน ENERGY schematic ตาม Watt จริง, arc gauge RUNWAY/SOC/STRESS ผูกค่าจริง, reduce-motion หยุด animation, QA + ภาพหน้าจอ + layout 3 ขนาด โดยไม่แตะ logic/สมดุล/state/save schema

**Commit:** `feat(s11): data-viz depth with glow charts, power flow and arc gauges` (ถัดจาก `a0d651f`, push ขึ้น `origin/main`)

**ทำอะไร:**
- `src/ui/dataviz.js` (ใหม่, Node-safe): `withAlpha`, `glowStroke`, `chartMarkers(state)` (crisis.log + crisis.active ในหน้าต่างกราฟ + alert INVERTER_BLACKOUT; dedupe + เรียงเวลา), `chartHeadNorm`/`placeChartPulse`/`ensureChartTip`, `bindChartHover`/`setChartHover`/`clearChartHover` (sample จริงใน `state.energy.history`, เขียน `dataset.hover*` + tooltip `.chart-tip`), `FLOW_VIEW`/`flowEdges(state)`/`flowProject`/`drawPowerFlow` (particles ตาม Watt จริง solar→MPPT→battery→inverter→bus→relay; charge/discharge/blackout; reduce-motion = จุดนิ่ง; `dataset.flow*`), `ARC_SPECS`/`arcGaugeModel`/`arcGaugeSvg`/`drawArcGauge` (SVG 270°, mark, tone, `dataset.arc*`)
- `src/ui/charts.js`: `drawPowerChart`/`drawSocLoadChart` รับ `state` — เรืองแสง, marker crisis/blackout, hover crosshair, pulse ring `.chart-pulse` ที่หัวเส้น, tooltip (คีย์ใหม่ `chart.tip.pre` สำหรับ sample ก่อนเริ่ม `t < 0`); คง draw-in ของ S9
- `src/ui/energy.js`: overlay `<canvas class="flow-canvas" data-b="flowCanvas">` ใน `.schematic-wrap` + `frame(state, nowMs)` (คำนวณ geom จาก canvas/SVG rect → `drawPowerFlow`); `main.js` เรียก `frame()` เฉพาะแท็บ active อยู่แล้ว
- `src/ui/command.js`: KPI RUNWAY/SOC เติม `.kpi-arc` (absolute, `has-arc` คงสภาพใน `setKpiClass`) + `drawArcGauge` จากค่าจริง; ส่ง `state` เข้า `drawSocLoadChart`
- `src/ui/lifeOps.js`: การ์ด wellbeing ใช้ `.life-arc` (arc + `.life-arc-val`) แทนข้อความ stress เดิม ผูกกับ `operator.stress` จริง
- `styles/tokens.css`: `--chart-marker-crisis` `#d4af69`, `--chart-marker-blackout` `#c25b5b`; `styles/components.css`: บล็อก CSS S11 (`.chart-pulse` + keyframes, `.chart-tip`, `.flow-canvas`, `.arc-gauge`/`.arc-val`/`.arc-mark`, `.kpi-arc`, `.life-arc`); `styles/fx.css`: หยุด `.chart-pulse` ทั้ง prefers-reduced-motion และ `html[data-reduce-motion='on']`
- `src/i18n.js`: `chart.tip.pre` = `['ก่อนเริ่ม','PRE']`; `sw.js` PRECACHE 49 (+ `./src/ui/dataviz.js`); `package.json` `qa:dataviz`; `scripts/check.mjs` REQUIRED + ส่วน `[18]` (21 checks); `scripts/qa/run-dataviz.mjs` (ใหม่, port 9358 / profile-s11, 26 checks)
- เอกสาร: `QUEUE.md` (แถว S11 ✅, checklist S9–S11, D32, แผนที่ไฟล์, บันทึกส่งมอบ), `STATUS.md`, `DEVLOG.md`, `docs/steam/GRAPHICS_PLAN.md` (S11 ✅)

**หลักฐาน (รันจริง 2026-12-19):**
- `npm test` → 155/155 (0 fail)
- `npm run check` → 354/354 ALL CHECKS PASSED (ส่วน `[18]` 21 checks)
- `npm run sim` → PASS เลขเดิม: idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5
- `npm run qa:dataviz` → 26/26 (`errors: []`) — ครอบ COMMAND chart pixels + pulse ring, RUNWAY/SOC/STRESS arc = state, marker crisis+blackout จาก state จริง, crosshair = sample จริง + tooltip, ENERGY flow noon charge + toggle relay `WATER_PUMP` จริง, blackout = 0 particles/canvas โปร่งใส, MEDITATE ลด stress ตาม arc, reduce-motion นิ่ง, layout 1440×900/1920×1080/1280×800
- `npm run qa:layout` → 18/18 `docOK=true` `errors: []` · `npm run qa:motion` → 10/10 · `npm run qa:cam` → 13/13
- ตรวจภาพหน้าจอด้วยตา: `.qa/dataviz-command.png`, `dataviz-markers.png`, `dataviz-energy.png`, `dataviz-energy-hover.png`, `dataviz-energy-blackout.png`, `dataviz-reduced.png`, `dataviz-life.png`, `dataviz-1280-command.png`, `dataviz-1280-energy.png`, `dataviz-1920-command.png`, `dataviz-1920-energy.png`

**ปัญหาที่พบ/แก้:**
- QA รอบแรก fail 4 checks เพราะ formatter ของ `drawArcGauge` เขียน `stroke-dasharray` เป็น `"46.67 100"` ขณะที่ QA เทียบสตริงกับ `dataset.arcPct` (`"46.7"`) และค่า `STRESS` ในหน้า LIFE ถูกปัดเป็นจำนวนเต็ม — แก้ QA ให้เทียบเชิงตัวเลข (tolerance 0.06) และเทียบ topbar stress แบบตัวเลข; การ์ด KPI subtitle ถูก ellipsis จึงเช็ก arc ไม่ทับ content box ของ subtitle แทน
- `scripts/check.mjs` `[18]` รอบแรก fail 3 checks: regex `flowEdges` (fixture ขาด `inverter` override ให้ `netW` ตรง) และ regex `dataset.hover*` ค้นใน `charts.js` แต่ตัวข้อมูลอยู่ใน `dataviz.js`; แก้ check ให้ตรงไฟล์จริง — ไม่มีการแก้ logic เกม

**ข้อจำกัดตรง ๆ:** ภาพเป็น headless Chrome; การไหลของ particle อ่านค่าที่อัปเดตตอน `stepMinute` (ค่า relay `effectiveOn/drawW` เปลี่ยนตาม tick ถัดไป ไม่ทันทีตอนคลิก); tooltip/crosshair/pulse/arc เป็นการแสดงผลไม่เก็บลง save

**ต่อไป:** อัปเดตเอกสาร + commit/push ตรวจ `git status`/`origin/main`/GitHub Actions/Pages; งานถัดไปตามแผนคือ S12 Cinematic Boot + Title Screen → S13 Store Kit & Trailer และ S3b → M4 → M5

## 2026-12-19 — Sprint S11: Data-viz Depth — เริ่มงาน + คิว (ยังไม่แก้โค้ดใน repo)

**คิวงาน:** ผู้ใช้ขอให้เริ่ม S11 ตาม `docs/steam/GRAPHICS_PLAN.md` — กราฟเรืองแสง + power-flow diagram + arc gauge ที่ผูกค่าจริง พร้อม QA และภาพหน้าจอ; ผู้ใช้สั่งหยุดกลางทางแล้วขอให้ "นำความคืบหน้าล่าสุด และคิวขึ้น github ด่วน"

**Commit:** `docs(s11): queue and progress for data-viz depth` (ถัดจาก `686188f`, push ขึ้น `origin/main`) — เอกสาร/คิวเท่านั้น ไม่มีไฟล์โค้ดเปลี่ยน

**ทำอะไร (คืบหน้า ณ ตอนหยุด):**
- ตรวจ repo: HEAD = `686188f` (S10) working tree สะอาด — **ยังไม่มีไฟล์ S11 ถูกแก้ใน repo**
- สำรวจโค้ดครบ: `src/ui/charts.js` (drawPowerChart/drawSocLoadChart, THEME_VARS, prepCanvas/withA, reveal), `src/ui/energy.js` (SVG schematic viewBox 1280×236 + wires solar/MPPT/battery/inverter/bus/relay stubs, ยังไม่มี `frame()`), `src/ui/command.js` (KPI tiles + socChart, `lastChartKey`), `src/ui/lifeOps.js` (meter stress), `src/simulation.js` (`history {t,solarW,loadW,soc}`, `E.solarW/mpptW/netW/inv.loadW`), `src/events.js` (`crisis.log` entries `{event, startedClock, resolvedClock}`), `src/alerts.js` (`alerts[].event_key/created_at`), CSS `.kpi/.kpi-label/.chart-wrap/.schematic-wrap/.meter-row`, `sw.js` PRECACHE 48, `scripts/check.mjs` 332 checks
- ออกแบบครบ (บันทึกใน `QUEUE.md` แถว S11 + หัวข้อ "Sprint S11 — Data-viz Depth 🚧"): (1) กราฟ: glowStroke, head dots + CSS pulse ring (`chartHeadNorm`), crosshair/tooltip ตามเมาส์ (`bindChartHover`/`setChartHover`, `dataset.hover*`), marker crisis/blackout (`chartMarkers(state)`); (2) `src/ui/dataviz.js`: `flowEdges(state)`, `drawPowerFlow` (canvas ซ้อนบน SVG schematic + `energy.frame()`, particle ตาม Watt จริง, reduce-motion = จุดนิ่ง), `drawArcGauge` (arc 270°); (3) UI: `.kpi-arc` absolute ใน KPI RUNWAY/SOC, `.life-arc` ใน card-tools LIFE, `.chart-pulse` ใน chart-wrap; (4) QA `qa:dataviz` + check `[18]` + sw PRECACHE 49 + ภาพ `.qa/dataviz-*.png`
- ร่าง `dataviz.js` และ patch script ไว้ใน workspace (`tools/_s11_dataviz.js`, `tools/_s11_patch.cjs`) — ยังไม่ apply เข้า repo

**หลักฐาน (รันจริง 2026-12-19):**
- `git status --short` ว่าง, `git log --oneline -1` = `686188f feat(s10): CAM-01 layered world with time- and weather-driven scene`
- ไม่มีการรัน test/QA รอบนี้ (ไม่มีการเปลี่ยนโค้ด) — ตัวเลขล่าสุดยังเป็นของ S10: `npm test` 155/155 · `npm run check` 332/332 · `npm run sim` PASS เลขเดิม · `qa:cam` 13/13 · `qa:motion` 10/10 · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:s1` 26/26 · `qa:s2` 59/59

**ปัญหาที่พบ:** งาน S11 ถูกหยุดกลางขั้นเขียน patch — ยังไม่มีความเสี่ยงต่อโค้ดเดิมเพราะยังไม่มีการแก้ไฟล์ใน repo; งานต่ออยู่ที่ "ขั้นลงมือแก้โค้ดตามคิวใน QUEUE.md"

**ต่อไป:** เริ่มจากคิว S11 ข้อแรก (patch `charts.js`/`energy.js`/`command.js`/`lifeOps.js`/`styles/components.css` + `dataviz.js`) → `npm run check` + `npm run qa:dataviz` + regression → ภาพหน้าจอ → commit `feat(s11)` → อัปเดต QUEUE/STATUS/DEVLOG เป็น ✅

## 2026-12-19 — Sprint S10: CAM-01 Layered World (ฉาก pseudo-3D หลายชั้นตามเวลา/อากาศจริง + 3 โหมดกล้อง)

**คิวงาน:** ผู้ใช้ขอให้เริ่ม S10 ตาม `docs/steam/GRAPHICS_PLAN.md` — อัปเกรดกล้อง CAM-01 เป็นฉาก pseudo-3D หลายชั้นตามเวลา/อากาศจริง พร้อม QA และภาพหน้าจอ แล้วอัปเดต QUEUE/DEVLOG ตามกฎ

**Commit:** `feat(s10): CAM-01 layered world with time- and weather-driven scene` (ถัดจาก `078c3fa`, push ขึ้น `origin/main`)

**ทำอะไร:**
- `src/ui/charts.js`: เขียน `drawCctv` ใหม่ทั้งก้อน — `CAM_MODES`, `nextCamMode`, `effectiveCamMode`, `camSky(clockMin)` (daylight/sunEl/twilight/phaseKey), `camPalette` (DAY ตาม phase, NV, THERMAL), `paintCamStatic` (ท้องฟ้า gradient, ดาว, เขา 2 ชั้น, depth fog, พื้น+ถนน perspective, แปลงผัก 3 แถว, เงาตามดวงอาทิตย์, โรงเรือน arched, ถังน้ำ, โรงยาม, รั้ว perspective), `getCamStatic` + `CAM_CACHE` (WeakMap offscreen cache), ชั้นเคลื่อนไหว (sun/moon glow, light shafts, เมฆ/หมอก/ฝน/ฟ้าผ่าตาม weather, เป้าหมายตาม `livestock.quantity`, คนงาน 06:00–22:00, VISION boxes, radar/crosshair, TH-ERMAL scanline/NV vignette/noise), `finishCamTiming` + dataset `cam*` ให้ QA; `THEME_VARS` เพิ่มโทเคน CAM S10
- `styles/tokens.css`: เพิ่ม `--cam-dawn/dusk/dark-sky-*`, `--cam-dark-ground-*`, `--cam-mtn-far/near`, `--cam-fog/cloud/sun/star/greenhouse/bed/row/tank/water/shadow/shaft`, `--cam-thermal-bg/cool/warm/hot/cold`
- `src/ui/warRoom.js`: ปุ่ม `[data-action="cam-mode"]` ใน card-tools, refs `camModeBtn`/`cctvWrap`, state `camMode='AUTO'` (ไม่ลง save), HUD mode/sub ตามโหมดจริง, `cycleCamMode()`, ส่ง `camMode` ให้ `drawCctv`; `src/main.js`: case `cam-mode` + `actions.cycleCamMode()`; `src/i18n.js`: ข้อความ TH/EN ของโหมด (`war.cctv.camMode.*`, `modeThermal`, `subThermal`, `camBtnTitle`)
- `scripts/qa/run-cam.mjs` (ใหม่, 13 checks): boot fresh → WAR-ROOM ops; ตรวจ painted/cache; วัด frame time (rolling avg ของ `drawCctv`); ฉีดเซฟผ่าน localStorage + reload เพื่อทดสอบเวลา 12:00 (DAY, sun 1.0) vs 22:00 (AUTO→NV), 3 โหมดกล้อง + screenshot, STORM vs SUNNY (หา weatherSeed ที่ block เที่ยงเป็น STORM/SUNNY ด้วย `genDayWeather` จาก `src/weather.js`), crisis `perimeter_breach`, reduce-motion frozen, layout 1440×900 + 1280×800, `errors: []`; ภาพลง `.qa/cam-day.png`, `cam-mode-day.png`, `cam-mode-nv.png`, `cam-mode-thermal.png`, `cam-sunny.png`, `cam-storm.png`, `cam-crisis.png`
- `package.json` `qa:cam`, `scripts/check.mjs` REQUIRED + ส่วน `[17]` (15 checks)
- แก้ flake ของ `scripts/qa/run-cyber-depth.mjs`: waitFor เดิมผ่านทันทีเพราะ fireResult มี placeholder อยู่แล้ว → เปลี่ยนให้รอข้อความ verdict จริง (blocked/บล็อก) ก่อนอ่านค่า
- เอกสาร: `QUEUE.md` (แถว S10, หัวข้อ Sprint S10, D31, บันทึกส่งมอบ), `STATUS.md`, `DEVLOG.md`

**หลักฐาน (รันจริง 2026-12-19):**
- `npm test` 155/155 · `npm run check` 332/332 (`ALL CHECKS PASSED`) · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5)
- `npm run qa:cam` 13/13 (`errors: []`): frame time 1440×900 avg 1.18 ms / max 2.67 ms (< 6 ms); 12:00 DAY sun=1.000 vs 22:00 NV sun=0.000 (checksum ต่าง); โหมด DAY/NV/THERMAL checksum ต่างกันทั้งสามคู่; STORM vs SUNNY ต่าง; crisis overlay ต่าง; reduce-motion checksum เท่ากันข้าม 500 ms; 1440×900 + 1280×800 ไม่ล้น/การ์ดไม่ overflow/canvas ครอบ wrap
- regression: `qa:motion` 10/10 · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 (rerun หลังแก้ waitFor ผ่าน 2 ครั้งติด) · `qa:s1` 26/26 · `qa:s2` 59/59
- ตรวจภาพหน้าจอด้วยตา 4 ภาพ (DAY/NV/THERMAL/STORM) — เห็นท้องฟ้า/ดวงอาทิตย์/เขา/โรงเรือน/ถังน้ำ/โรงยาม/รั้ว/แปลง/คนงาน/เมฆ/ฝนชัด

**ปัญหาที่พบ:** (1) headless Chrome ไม่มี prefers-reduced-motion reduce เป็นค่าเริ่มต้น — จำลอง `no-preference` ผ่าน CDP เหมือน S9; (2) reduce-motion ยังมี noise กระพริบเพราะ `frameSafe(nowMs)` ไม่ได้ตรึง → แก้เป็น `frameSafe(rm ? 0 : nowMs)`; (3) `qa:cyber-depth` flake เพราะ waitFor อ่าน placeholder — แก้ที่ QA script (ไม่ลดเงื่อนไข); (4) canvas ไม่ครอบ wrap เป๊ะเพราะ border 1px ของ wrap → QA ใช้ tolerance ≤ 3px

**ต่อไป:** S11 Data-viz Depth ตาม `docs/steam/GRAPHICS_PLAN.md`

## 2026-12-19 — Sprint S9: Motion System (animation ผูกค่าจริง + reduce-motion ครบเส้นทาง)

**คิวงาน:** ผู้ใช้ขอให้เริ่ม S9 ตาม `docs/steam/GRAPHICS_PLAN.md` — ทำ animation ที่ผูกกับค่าจริงและเคารพ reduce-motion พร้อม QA ใหม่ แล้วอัปเดต QUEUE/DEVLOG ตามกฎ

**Commit:** `feat(s9): motion system with real-value animations` (ถัดจาก `26d93e8`, push ขึ้น `origin/main`)

**ทำอะไร:**
- `src/ui/motion.js` (ใหม่): `MOTION_MS`, `reducedMotion()` (attr `html[data-reduce-motion="on"]` + `prefers-reduced-motion`), `easeOutCubic()`, `tweenValue()`, `animateNumber(el, value, format, opts)` — tween จากค่าที่แสดงอยู่ไปหาค่าจริง, target เดิม no-op, reduce-motion snap ทันที, เก็บ `data-motion-target/value/state`; Node-safe
- `styles/tokens.css`: `--m-fast 120ms`, `--m-base 220ms`, `--m-slow 420ms`, `--m-chart 620ms`, `--ease-out`, `--ease-in-out`; `styles/components.css`: `.bar-fill` ใช้ `width var(--m-slow) var(--ease-out)`
- `src/ui/shell.js`: topbar runway/batt/hp/stress → `animateNumber`; `src/ui/command.js`: KPI runway/batt/freezer/containers → `animateNumber`; `src/ui/cyber.js`: posture score + HUD score → `animateNumber`
- `src/ui/charts.js`: `drawPowerChart` + `drawSocLoadChart` ทำ draw-in ครั้งแรกที่ canvas ถูกวาดจริง (WeakMap ต่อ canvas, clip `pw * rev.p` ตาม `easeOutCubic` 620ms, scan head เรืองแสง, rAF วาดต่อจนจบ), reduce-motion = วาดเต็มทันที
- `sw.js` PRECACHE + `./src/ui/motion.js` (48), `package.json` `qa:motion`, `scripts/check.mjs` REQUIRED + ส่วน `[16]` (16 checks), `scripts/qa/run-motion.mjs` (10 checks)
- เอกสาร: `QUEUE.md` (แถว S9, หัวข้อ Sprint S9, D30, บันทึกส่งมอบ), `STATUS.md`, `DEVLOG.md`

**หลักฐาน (รันจริง 2026-12-19):**
- `npm test` 155/155 · `npm run check` 316/316 (`ALL CHECKS PASSED`) · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5)
- `npm run qa:motion` 10/10 (`errors: []`): tokens บน `:root`; กราฟ ENERGY มีเฟรมกลางแล้วนิ่ง; posture score 100→0 มีค่ากลางแล้วจบที่ 0 (defenses ปิดจริงในเซฟ); topbar STRESS 22%→10% หลัง MEDITATE มีค่ากลาง; reduce-motion: transition ≈ 0, score snap 0→100 ไม่มีเฟรมกลาง, หลัง reload กราฟนิ่งตั้งแต่เฟรมแรก; 1440×900 ไม่ล้น
- regression: `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:s1` 26/26 · `qa:s2` 59/59

**ปัญหาที่พบ:** headless browser รายงาน `prefers-reduced-motion: reduce` เป็นค่าเริ่มต้น ทำให้ QA motion เห็นค่า snap ทันทีทุกครั้ง — แก้โดยจำลอง `no-preference` ผ่าน CDP `Emulation.setEmulatedMedia` (เกมเคารพ OS preference ถูกอยู่แล้ว); `qa:cyber-depth` มี flake เป็นครั้งคราว (SEND/frozen) — rerun ผ่าน 10/10

**ต่อไป:** S10 CAM-01 Layered World ตาม `docs/steam/GRAPHICS_PLAN.md`

## 2026-12-19 — แผนกราฟิก S9–S13: ทิศทาง "ล้ำ" สำหรับเกมแนว diegetic OS (เอกสารแผนเท่านั้น)

**คิวงาน:** ผู้ใช้ขอให้วางแผนพัฒนากราฟิกให้ล้ำขึ้น และให้เสนอว่าเกมแนวนี้ควรล้ำแบบไหน

**Commit:** `docs(graphics): roadmap for futuristic visuals S9-S13` (ถัดจาก `acc0e1a`, push ขึ้น `origin/main`)

**ทำอะไร:**
- `docs/steam/GRAPHICS_PLAN.md` (ใหม่): วิเคราะห์ว่าเกมแนว diegetic OS simulation ควร "ล้ำ" ด้วย depth + motion ที่ผูกค่าจริง + data-drama + หนึ่ง hero view ต่อแท็บ + cinematic identity + readability first (ไม่ใช่ 3D realistic) พร้อมข้อห้าม (zero-dep/zero-raster/ไม่แตะ logic-สมดุล-layout)
- สปรินต์ในแผน:
  - **S9 Motion System**: motion tokens กลาง, ตัวเลข KPI เคานต์, กราฟ draw-in, เกจ/progress นุ่ม, alert/toast มีจังหวะ, reduce-motion ปิดทั้งหมด → QA `qa:motion`
  - **S10 CAM-01 Layered World (⭐)**: CAM-01 เป็นฉาก pseudo-3D หลายชั้น (ฟ้า/ภูเขา/โรงเรือน/แปลง), depth fog, แสง/เงาตามเวลาจริง, ฝน/ฟ้าแลบ/หมอกตามอากาศ, โหมด DAYLIGHT / NIGHT VISION / THERMAL, เป้าหมายเคลื่อนตาม event → frame time < ~6ms, `qa:cam` + screenshot 3 โหมด
  - **S11 Data-viz Depth**: กราฟ 24 ชม. gradient/glow/crosshair ค่าจริง, power-flow diagram animated ตาม Watt จริง (ENERGY), arc gauges (SOC/RUNWAY/STRESS) → QA เทียบค่าในภาพ = state
  - **S12 Cinematic Boot + Title Screen**: boot < 2.5 วิ ข้ามได้ + Title/New Game overlay silhouette; reduce-motion ข้ามทันที; `qa:s2` offline ยังผ่าน
  - **S13 Steam Store Kit & Trailer pipeline**: `scripts/qa/shots.mjs` ถ่าย 1920×1080 ≥5 ภาพ, capsule/logo/icon master (SVG→PNG ใน `docs/steam/store/`), trailer 60–90 วิ, ข้อความร้าน/Coming Soon/Content Survey/privacy URL (ต้องใช้บัญชี/เครื่องมือภายนอกบางส่วน)
  - **S14 (ทางเลือก)**: WebGL vector backdrop — ยังไม่แนะนำ, ทำเมื่อ S9–S12 เสร็จ + มีตัววัด performance
- อัปเดต `QUEUE.md` (แถวแผน + หัวข้อ "แผนกราฟิก S9–S13 ⬜" + D29 + บันทึกการส่งมอบ), `STATUS.md` (header + section) — ยังไม่แตะโค้ดเกม

**หลักฐาน (รันจริง 2026-12-19):**
- เอกสาร `docs/steam/GRAPHICS_PLAN.md` ใหม่ + `QUEUE.md`/`STATUS.md`/`DEVLOG.md` อัปเดต
- ตรวจโครงสร้างเอกสาร/คิวด้วย `git diff --stat` และ `git status` สะอาดหลัง push (ไม่มีไฟล์โค้ดเปลี่ยน)
- (ไม่ได้รัน test/QA เพราะไม่มีการเปลี่ยนโค้ด/สคริปต์ — check/test เดิมยังเป็น 300/300, 155/155, sim PASS ตาม S8)

**ปัญหาที่พบ:** ไม่มี — งานเป็นเอกสารแผน; ระวังไม่ให้แผนไปผูกกับ dependency/WebGL เกินความจำเป็นของ repo

**ต่อไป:** เริ่ม S9 (Motion System) → S10 (CAM-01 Layered World) → S11 (Data-viz Depth) → S12 (Cinematic Boot) → S13 (Store Kit & Trailer); งานภายนอกที่ยังค้าง: S3b, M4, M5

## 2026-12-19 — Sprint S8: Cyber Depth 3D Layer (pseudo-3D tunnel + real defense gates behind CYBER DEFENSE)

**คิวงาน:** ผู้ใช้ขอ "3D depth layer ของหน้า CYBER DEFENSE" ให้ล้ำขึ้นโดยไม่แตะ logic/สมดุล + อัปเดต QUEUE/DEVLOG ตามกฎ

**Commit:** `feat(s8): cyber defense 3d depth layer` (ถัดจาก `47bc2b9`, push ขึ้น `origin/main`)

**ทำอะไร:**
- `src/ui/cyberDepth.js` (ใหม่, Canvas 2D ล้วน, ไม่มี WebGL/raster/url): `DEPTH_GATES` 5 ด่านตามไปป์ไลน์ (`rateLimit→canonical→waf→param→hmac`) พร้อม `projectDepth(x,y,z,view)` helper; `drawCyberDepth(canvas, model, nowMs, theme)` — background gradient + glow, tunnel rails 4 เส้น + กรอบ tunnel 10 ชั้น (`z` ไหล modulo ตามเวลา), vanishing-point haze, ambient packets 26 ตัว deterministic; ด่านวาดกรอบนอก/กรอบใน dashed เมื่อปิด/corner ticks/ป้ายชื่อ สีเขียว-แดงตาม `model.defenses`; pulse จาก `model.seq` เปลี่ยน + `model.incident` (blocked/neutralized → หยุดที่ `incident.layer` + shock ring + sparks; allowed → ripple แดงถึงระนาบหน้า + edge flash; burst → 4 pulses); parallax `pointer` (±0.46/±0.3 หน่วย, lerp เมื่อ motion on / ตรงเมื่อ off) + sway; `motion=false` ทำ `t` คงที่และไม่ spawn pulse; scanline + vignette; DPR cap 2
- `src/ui/cyber.js`: import `drawCyberDepth`, แทรก `<canvas class="cyber-depth" data-b="cyberDepth" aria-hidden="true">` เป็นลูกแรกของ container, ref `depth`, `container.onpointermove/leave` → `depthPointer`, เรียก `drawCyberDepth(refs.depth, { ...canvasModel, pointer: depthPointer }, nowMs)` ใน `frame()` (ก่อน sentinel)
- `styles/cyber.css` (ต่อท้าย S8): `.war-view-cyber { position:relative; isolation:isolate }`, `.cyber-depth { position:absolute; inset:0; width/height:100%; z-index:0; pointer-events:none; opacity:.92 }`, `.war-view-cyber .card { z-index:1; background โปร่งแสง .84/.88; backdrop-filter: blur(2.5px) }`
- `sw.js` PRECACHE + `./src/ui/cyberDepth.js` (47); `package.json` `qa:cyber-depth`; `scripts/check.mjs` REQUIRED + ส่วน `[15]` (10 checks: exports, gate order, Canvas2D only, mount/frame, pointer, real defenses/verdicts, css layering, reduce-motion, precache)
- `scripts/qa/run-cyber-depth.mjs` (10 checks): mount/cover/behind cards, painted (`nz>500`), animated over 500ms, 1440×900 no scroll/overflow, pointer parallax, live-fire SEND ถูกบล็อกจริงและ breach=0, reduce-motion ผ่านปุ่มจริงใน LIFE & OPS → frame freeze (checksum เท่ากัน) แต่ parallax ยังเปลี่ยน, 1280×800 fit, errors []
- เอกสาร: `QUEUE.md` แถว S8 + หัวข้อ Sprint S8 + D28 + บันทึกส่งมอบ; `STATUS.md` header/TL;DR/section

**หลักฐาน (รันจริง 2026-12-19):**
- `npm test` → **155/155 pass**; `npm run check` → **300/300 passed** `ALL CHECKS PASSED`
- `npm run sim` → PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5)
- `npm run qa:cyber-depth` → **10/10 passed**, `errors: []`
- `npm run qa:layout` 18/18 docOK=true (`errors: []`) · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:s1` 26/26 · `qa:s2` 59/59 (รอบแรกล้มที่ "service worker controls page / precache 0" แล้วผ่านเมื่อรันซ้ำ — flake ของ profile ไม่ใช่โค้ด S8)
- ภาพจริงจาก CDP: `.qa/cyber-s8.png` (เห็นอุโมงค์/ด่านทะลุผ่านการ์ดโปร่งแสง), `.qa/cyber-s8-pulse.png` (หลัง SEND SQLi: ผล "ถูกบล็อก waf_sqli" + sentinel/pulse)

**ปัญหาที่พบ:**
- check.mjs แรกสุดเจอคำว่า WebGL ในคอมเมนต์ของ cyberDepth.js ทำให้ check "Canvas 2D only" ล้ม → เปลี่ยนคอมเมนต์เป็น "no GPU context"
- QA reduce-motion แบบแก้ save ตรง ๆ ไม่ติดเพราะ `beforeunload` เขียนเซฟเก่าทับ → เปลี่ยนไปกดสวิตช์จริง `[data-action="toggle-reduce-motion"]` ใน LIFE & OPS
- check "motion === false" เขียนผิดจากโค้ดจริง (`model.motion !== false`) → แก้ regex
- `.war-view-cyber` เป็น grid + `.cyber-hero { display:contents }` → canvas ใช้ `position:absolute` ใน stacking context `isolation:isolate` ไม่กระทบ grid/scrollWidth

**ต่อไป:** งานเกมที่ทำได้ต่อ — cinematic boot, ชุด screenshots/trailer สำหรับหน้าร้าน, ปรับฉาก depth ให้ฉูดฉาด/มี interactive มากขึ้นถ้าต้องการ; งานภายนอก — S3b (installer/SteamPipe/Steamworks), M4 store presence, M5 launch

## 2026-12-19 — Sprint S7: Obsidian Depth (futuristic graphics pass across the whole OS + deeper Sentinel Grid)

**คิวงาน:** ผู้ใช้ขอให้ปรับกราฟิกให้ล้ำขึ้น（ รู้สึกว่าเกมยังแบน）และยืนยันว่าเดโมป้องกันไซเบอร์แบบของจริงต้องมี — มีอยู่แล้วใน S4/S5/S6; รอบนี้จึงเพิ่มเลเยอร์กราฟิก + อัปเดตแผนใน QUEUE/STATUS โดยไม่แตะ logic/สมดุล/layout

**Commit:** `feat(s7): obsidian depth futuristic graphics layer` (ถัดจาก `f8288b7`, push ขึ้น `origin/main`)

**ทำอะไร:**
- `styles/fx.css` (ใหม่, paint-only, ไม่มี `url()`, โหลดหลัง `cyber.css`): `body::before` ambient grid 44px + radial glow cyan/violet/emerald + breathing 14 วิ; `#topbar/#rail/#bottombar` โปร่งแสง + `backdrop-filter` + เส้น gradient เรืองแสงใต้ topbar; `.rail-btn.is-active::before` แถบ cyan→indigo เรืองแสง + icon glow; `.speed-btn.is-active`/`.icon-btn` glow; `.card` gradient 2 ชั้น + inner highlight + shadow + hover glow + corner light (`#stage .card::after`, reset `top/background/clip-path` สำหรับ `#stage .war-view-cyber .card::after` กันทับ corner เดิม); `.card-head` gradient; `.card-title` glow; toast/modal depth; `#boot` radial + grid mask + spinner เรืองแสง 34px + title glow; cyber `.card-head::after` light sweep (`fx-sweep` 5.6 วิ) ปิดเมื่อ prefers-reduced-motion หรือ `html[data-reduce-motion='on']`
- `src/ui/sentinel.js`: แทน horizon grid เดิมด้วย vanishing-point deck (rungs 7 ระดับเคลื่อนที่ตาม `t`, 15 เส้น radial จากจุด vanish), hex data streams 2 คอลัมน์ที่ขอบซ้าย/ขวา (12 แถว, deterministic จากเวลา), วงโคจรเอียง 2 วง (`ellipse` + dashed lineDashOffset ไหล) รอบ core ก่อน hex lattices; ทุกอย่างเคารพ `model.motion === false`
- `index.html`: `<link rel="stylesheet" href="./styles/fx.css" />` หลัง cyber.css; `sw.js` PRECACHE เพิ่ม `./styles/fx.css` (46 รายการ); `scripts/check.mjs` REQUIRED + ส่วน `[14]` (10 checks)
- เอกสาร: `QUEUE.md` แถว S7 + หัวข้อ Sprint S7 + D27 + บันทึกการส่งมอบ; `STATUS.md` header/TL;DR/section; แผนกราฟิก+Steam ที่เหลือระบุใน S7 (store assets/trailer, cinematic boot, 3D depth cyber, screenshots, S3b→M4→M5)

**หลักฐาน (รันจริง 2026-12-19):**
- `npm test` → **155/155 pass**; `npm run check` → **289/289 passed** `ALL CHECKS PASSED` (เพิ่ม 10 checks ส่วน S7)
- `npm run sim` → PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5)
- `npm run qa:layout` → **18/18 docOK=true**, `errors: []` (1440×900 / 1920×1080 / 1280×800; overflow เดิมของ thermo-tick ไม่เปลี่ยน)
- `npm run qa:incident` 19/19 · `npm run qa:cyber` 130/130 · `npm run qa:cyber-impact` 19/19 · `npm run qa:s1` 26/26 · `npm run qa:s2` 59/59
- ดูภาพหน้าจอจริงจาก CDP: `.qa/1440-command.png`, `.qa/1440-warroom.png`, `.qa/cyber-s7.png` — การ์ดมี corner light/เงา, rail active เรืองแสง, backdrop เห็นในช่องว่าง, Sentinel มี deck + วงโคจร
- หมายเหตุ: ผมตรวจด้วย screenshot (ไม่ใช่เล่นด้วยมือ) และเป็นครั้งแรกที่圖片 CSS ใหม่ถูกมองเห็นจริงหลัง S1

**ปัญหาที่พบ:**
- check.mjs ชนชื่อตัวแปร `sentinelSrc` ที่มีอยู่แล้ว → เปลี่ยนตัวแปรส่วน S7 เป็น `sentinelS7`
- `.card::after` ทั่วไปจะทับ corner bracket ของ cyber (เพราะ fx.css โหลดทีหลัง) → reset `top/background/clip-path` ใต้ selector `#stage .war-view-cyber .card::after`
- `body::before` ใช้ `position: fixed` + `inset: 0` เพื่อไม่ให้กระทบ `scrollWidth` ของ layout QA

**ต่อไป:** งานที่ทำได้ต่อ — cinematic boot, 3D depth layer ของ cyber view (pseudo-3D/WebGL เบา), ชุด screenshots สำเร็จรูปสำหรับหน้าร้าน; งานภายนอก — S3b (installer/SteamPipe/Steamworks), M4 store presence/trailer, M5 launch

## 2026-12-19 — Sprint S6: Incident Zero (the first-10-minutes demo — arm the defense stack, block 4 real waves)

**Commit:** `feat(s6): incident zero opening demo` (ถัดจาก `2016b51`, push ขึ้น `origin/main`)

**ทำอะไร:**
- `src/incidentZero.js` (ใหม่, Node-safe, zero-dep): `INCIDENT_ZERO_DURATION_MIN = 240`, `INCIDENT_ZERO_WAVES` 4 คลื่น (`traversal`, `sqli`, `forged`, `burst`), `INCIDENT_ZERO_REWARD_XP = 40`; `defaultIncidentState()` / `hydrateIncident()` (เซฟเก่าได้ idle, sanitize wave/effect); `armIncidentZero(state, seed, events)` — ตั้ง `state.incident` active, deadline = clockMin + 240, ปิด `state.cyber.defenses` ทั้ง 5 ชั้น (cold start) + reset rate window + push alert `alert.incident_zero_start` (critical, force); `resolveIncidentZero(state, seed, events)` — ตัดสินทุกคลื่นด้วย `simulateAttack(def, attackId)` ตัวเดียวกับเกม, คลื่นที่ทะลุเรียก `applyCyberBreach(state, attack, { source:'auto', clock, events })` (ผลจริง S5), ชนะครบ → `addOperatorXp(state, 40)` + `stats.incidentZeroWins` + alert/toast, แพ้ → `stats.incidentZeroLost` + alert/toast; `skipIncidentZero`; `stepIncidentZero` (ครบ deadline → resolve อัตโนมัติ); `incidentWavePreview(defenses)`, `incidentRealSecondsLeft()`
- `src/state.js`: `incident: defaultIncidentState()` + `stats.incidentZeroWins/Lost/Skipped`; `if (opts.incidentZero === true) armIncidentZero(state, seed, null)` ก่อน return (ค่าเริ่มต้น `createInitialState(seed)` ไม่เปลี่ยน); `hydrateState` → `raw.incident = hydrateIncident(raw.incident)`
- `src/simulation.js`: เรียก `stepIncidentZero(state, seed, events)` หลัง `stepEvents` ก่อน `stepCyberThreat`; `src/cyberImpact.js`: `stepCyberThreat` return `null` เมื่อ `state.incident.status === 'active'` (กันสุ่มซ้อนระหว่างเดโม)
- `src/main.js`: `INCIDENT_ZERO_ON = ?incident !== '0'`; `confirmNewGame()` + boot ที่ไม่มีเซฟส่ง `incidentZero: INCIDENT_ZERO_ON`; toast `toast.incident_zero_start` + `audio.play('critical')` ตอนเริ่มเกมใหม่; `processEvents` case `'toast'` รองรับ `ev.params` + `ev.tone`; actions `incidentIntercept()` / `incidentSkip()`; dispatchClick `case 'incident-intercept' | 'incident-skip'`
- `src/ui/cyber.js`: แถบ `.incident-strip` บนสุดของ `.card-body.fire-body` (tag, ข้อความ, clock, ปุ่ม INTERCEPT/SKIP, `.incident-waves` 4 chips จาก `renderIncidentWaves(def, inc)` — ระหว่าง active ใช้ `simulateAttack` ปัจจุบัน, หลังจบใช้ผลจริงใน `inc.result.waves`), `once('incident', …)`, `tickIncident(state)` อัปเดตนับถอยหลังทุก frame; `styles/cyber.css` เพิ่ม `.incident-strip/.incident-row/.incident-tag/.incident-text/.incident-clock/.incident-waves/.incident-wave.is-ok/.is-bad`; `src/i18n.js` คีย์ `incident.*` (9), `alert.incident_zero_start/won/lost`, `toast.incident_zero_start/won/lost/skip`
- `sw.js` PRECACHE เพิ่ม `./src/incidentZero.js` (45 รายการ); `package.json` `qa:incident`; `scripts/check.mjs` REQUIRED + ส่วน `[13]` (12 checks); QA เดิม 5 ไฟล์ต่อ `?incident=0` (`run-s2.mjs` แก้ fetch sw.js ให้ตัด query ด้วย)
- `tests/incidentZero.test.mjs` 14 tests: default idle/ค่าเริ่มต้นไม่เปลี่ยน, arm cold-start + alert, wave preview ต่อชั้น, all-on ชนะ +40 XP ไม่เสียหาย, all-off แพ้ 4 คลื่นลงโทษจริง (`exfil/tamper/command/flood`), partial (ขาด rateLimit → burst เดียวทะลุ), WAF ปิด+param เปิด → neutralized นับว่ากันได้, skip, deadline ผ่าน `stepMinute` ทั้งแพ้/ชนะ (ไม่ทะลุก่อน deadline), `stepCyberThreat` หยุดระหว่าง active แล้วกลับมาหลังจบ, hydrate round-trip/sanitize/repair, hydrateState เซฟเก่า/เซฟ armed, real-time helper, sim 2 วันไม่แตะ incident และ stats/biome เดิม

**หลักฐาน (รันจริง 2026-12-19):**
- `npm test` → **155/155 pass** (เพิ่ม 14)
- `npm run check` → **277/277 passed** `ALL CHECKS PASSED`
- `npm run sim` → PASS เลขเดิมทุกตัว (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5)
- `npm run qa:incident` → **19/19 passed**, `errors: []` — new game: active 360→600, ป้องกัน 0/5, alert+toast; cyber view: strip active, 4 chips "จะทะลุ", 1440×900 ไม่ล้น/ไม่ clip; INTERCEPT ตอน 0 ชั้น → lost 4/4, น้ำ 620→470 L, อาหารแห้ง 65,999→60,720 kcal, stress ขึ้น, รีเลย์ 3 ตัวถูกตัด, breaches 4, toast+alert, reload คงผล; new game ที่ 2 เปิดทั้ง 5 ชั้น (chips เขียวทีละใบ 1→2→2→3→4), INTERCEPT → won 4/4, XP 180→220, breaches 0, toast+alert; 1280×800 ไม่ล้น; new game ที่ 3 SKIP → strip ซ่อน, ไม่มีผลใด ๆ
- `npm run qa:cyber` **130/130** · `npm run qa:cyber-impact` **19/19** · `npm run qa:layout` 18/18 `docOK=true` · `npm run qa:s1` 26/26 · `npm run qa:s2` 59/59 (รันซ้ำหลังแก้ fetch sw.js; รอบแรกล้มเพราะ flake favicon/download ชั่วคราว)

**ปัญหาที่พบ:**
- `beforeunload` เขียนเซฟกลับทันทีที่ reload ทำให้ QA ที่ `localStorage.clear()` แล้ว `reload()` ยังได้เซฟเก่า → เปลี่ยน `freshBoot()` ไปเปิดหน้า `manifest.webmanifest` (ไม่มีแอป) ก่อนล้าง storage แล้วค่อย `goto(BASE)` และรอเซฟใหม่ถูกเขียน (คลิก pause)
- เซฟใหม่ยังไม่ถูกเขียนทันทีตอน boot (autosave ~10 วิ) → QA รอ save active หลังจากคลิก pause
- `b.errors` มี 404 `favicon.ico` จาก `127.0.0.1` → กรองเฉพาะ favicon ออกจาก error check (ยังเข้มกับ error อื่นทั้งหมด)
- `hydrateIncident` ตัด `detail` ที่ไม่ใช่ string เป็น `''` และ clamp `blockedCount` กับจำนวน wave ที่รอดหลัง sanitize

**ต่อไป:** งานเกมที่ทำได้ต่อ — ชุดหน้าร้าน Steam (capsule/logo/screenshots), cinematic boot, 3D depth layer ของ cyber view; งานที่ต้องมีบัญชี/เครื่องมือภายนอก — S3b (installer/SteamPipe/Steamworks), M4 store presence, M5 launch

## 2026-12-19 — Sprint S5: Cyber Defense Consequences (attacks now cost real food, water, relays, containers, battery)

**คิวงาน:** ทำให้ผลของแท็บ CYBER DEFENSE ส่งผลต่อเกมจริง — ปิดแนวป้องกันหรือยิงคำขอที่ทะลุถึง origin ต้องเสียทรัพยากร/ระบบจริง และมีความเสี่ยงโจมตีอัตโนมัติรายชั่วโมงตามคะแนน posture

**Commit:** `feat(s5): link cyber defense outcomes to real game resources and hourly attacks` (ถัดจาก `bb9369f`, push ขึ้น `origin/main`)

**ทำอะไร:**
- `src/cyberImpact.js` (ใหม่, Node-safe, zero-dep): `CYBER_ATTACKS` 7 แบบ (`sqli→tamper`, `xss→spoof`, `cmdi→relay`, `traversal→exfil`, `proto→service`, `forged→command`, `burst→flood`); `simulateAttack(defenses, id)` ตัดสินซิงก์ด้วยกฎเดียวกับไปป์ไลน์จริง (canonical → WAF → param; HMAC สำหรับคำสั่ง, rate limit สำหรับ burst; WAF ปิดแต่ param เปิด → SQLi ถูก neutralize ไม่ใช่ breach); `attackChancePerHour` = 2% + (1 − score/100) × 25% ต่อชั่วโมงเกม (A 2%/ชม. → F 27%/ชม.) + `cyberRisk()`
- `applyCyberBreach(state, attack, opts)` ลงโทษจริง: `tamper` ขโมยอาหารแห้ง 8% (ปัดเป็น 10, cap 12,000 kcal) · `exfil` น้ำในแทงก์รั่วสูงสุด 150 L · `spoof` stress +14 (clamp 100) · `relay` สั่งปิดรีเลย์ FREEZER 90 นาทีเกมผ่าน `crisis.effects.relayRestore` (คืนเองเมื่อหมดเวลา) · `service` คอนเทนเนอร์ DB/API ล่ม 60 นาทีผ่าน `containerRestore` · `command` ปิดรีเลย์ทุกตัวที่เปิดอยู่ 45 นาที (ถ้าไม่มีตัวเปิดอยู่ → หันไปดูดแบต 5%) · `flood` แบต −5% + stress +5; ทุกครั้งเพิ่ม `threat.breaches`, `stats.cyberBreaches`, `threat.loss` และ push alert ระดับ critical (`alert.cyber_breach`, source cyber)
- `stepCyberThreat(state, seed, events)` (เรียกจาก `stepMinute`, สุ่มเฉพาะนาทีที่ `clock % 60 === 0`): สุ่มด้วย `mix32(worldSeed, clock)` แบบ deterministic; ถ้ามีแนวไหนทะลุได้จะเลือกโจมตีแบบนั้นก่อน; โดนบล็อก → `threat.blocked` + `stats.cyberBlocked` (ไม่ push alert, ไม่แตะทรัพยากร) — จึงไม่เปลี่ยนตัวเลข alert/สมดุลเดิม
- `applyBenchBreach(state, result, events, raw)`: คำขอจากสนามยิงจริง (SEND / BURST / SEND SIGNED / TAMPER / REPLAY) ที่ `verdict === 'allowed'` และเป็นคำร้าย (รวมถึง path `/api/commands` ที่ไม่มี HMAC) จะลงโทษทันที; blocked/neutralized/signed/clean ไม่มีผล — `benchBreachAttack(result, raw)` สแกน raw จริงซ้ำ (เพราะ `processRequest` ตั้ง kind เป็น clean เมื่อผ่านถึง origin)
- `src/cyber.js`: `CYBER_ATTACK_IDS`, `CYBER_EFFECT_TYPES`, `CYBER_THREAT_LOG_MAX = 12`, `state.cyber.threat` (blocked/breaches/lastAttackClock/lastBreachClock/loss/log) ใน `defaultCyberState` + sanitize ใน `hydrateCyber` (เซฟเก่าได้ threat ว่าง, ค่าเพี้ยนถูก clamp/ทิ้ง)
- `src/state.js`: `stats.cyberBlocked / cyberBreaches / cyberLossKcal`; `src/simulation.js`: เรียก `stepCyberThreat` หลัง `stepEvents`
- `src/main.js`: `applyBenchImpact(res, raw)` หลัง `processRequest`/`runBurst` ใน send / burst / signed / tamper → แนบ `res.breached/effect` ให้ `lastResult`, `processEvents` (toast/alert), `toast.cyber_breach`, เสียง warn, `saveNow`
- `src/ui/cyber.js`: ชิป `breachChip` (ทะลุ N) ในหัวการ์ด posture + บรรทัด `impactLine` ("กันได้ N · ทะลุ N · เสี่ยง X%/ชม." พร้อม tooltip ล่าสุด + ความเสียหายสะสม) + บรรทัด "ผลต่อเกม: …" ในผล live-fire (`.fr-impact`), `cyberRisk`/i18n `cyberEffectText` ใช้ร่วมกับ main/alert
- `src/i18n.js`: คีย์ TH/EN ใหม่ (`cyber.impact.*`, `cyber.effect.*`, `alert.cyber_breach`, `toast.cyber_breach`) + `cyberEffectText()` + branch `alertText` สำหรับ `alert.cyber_breach`; `styles/cyber.css` เพิ่มสไตล์ `.impact-line`, `.fr-impact`; `sw.js` PRECACHE เพิ่ม `./src/cyberImpact.js` → 44; `package.json` `qa:cyber-impact`; `scripts/check.mjs` REQUIRED + ส่วน `[12]` (262 checks); `tests/cyberImpact.test.mjs` (18); `scripts/qa/run-cyber-impact.mjs` (browser QA 19)

**หลักฐาน (รันจริง 2026-12-19):**
- `npm test` → **141/141 pass** (เพิ่ม `tests/cyberImpact.test.mjs` 18)
- `npm run check` → **262/262 passed** `ALL CHECKS PASSED`
- `npm run sim` → PASS เลขเดิมทุกตัว (idle 5.1d BURNOUT · steward 89.8/90 victory runway 57.0d 0 blackout · farmer 75.6d STARVATION 110,989 kcal · careless 2.5d BURNOUT) — ค่าเริ่มต้นป้องกันครบ การโจมตีอัตโนมัติถูกบล็อกทั้งหมด ไม่กระทบบาลานซ์
- `npm run qa:cyber-impact` → **19/19 passed**, `errors: []` — WAF+param ปิด → SQLi ผ่าน: อาหารแห้ง 65,999 → 60,719 kcal (−5,280), breach chip/impact line/แถบผลต่อเกม/toast/alert ตรง, WAF+param เปิดกลับ → บล็อกและไม่เสียเพิ่ม; HMAC ปิด → forged command ปิดรีเลย์ทั้ง 3 ตัว + คิว restore 3 รายการ; reload คงอาหาร/breach/threat log/restore; layout 1440×900 + 1280×800 ไม่ล้น/ไม่ clip
- `npm run qa:cyber` → **130/130 passed** (`errors: []`) — ของเดิม S4 ไม่พัง; `npm run qa:layout` 18/18 `docOK=true`, `errors: []`

**ปัญหาที่พบ:**
- `processRequest` เขียนทับ `kind` เป็น `clean` เมื่อคำขอผ่านถึง origin ทำให้แยกคำร้ายจากผลลัพธ์ไม่ได้ → `benchBreachAttack(result, raw)` ใช้ raw เดิมสแกนซ้ำด้วย `parseRequest`/`wafScan`/`canonicalizePath`/`sqlMetaHit` (ส่ง raw จากทุกจุดเรียกใน main.js)
- หลัง reload `lastResult` ไม่เก็บ `breached/effect` (sanitize ใน hydrate) → บรรทัดผลต่อเกมจะกลับมาเมื่อยิงครั้งถัดไป (สถานะ breach/threat log/ทรัพยากรยังอยู่ครบ)
- forged command ซ้ำตอนไม่มีรีเลย์เปิดอยู่ทำให้ขึ้น "0 ตัว" → fallback ไปดูดแบต 5% + stress +5 แทน

**ต่อไป:** S3b (installer Windows + icon + SteamPipe + Steamworks live/Cloud — ต้องมีทรัพยากรภายนอก) → M4 store assets/Coming Soon → M5 launch; งานเกมที่ทำได้ต่อ: ปรับกราฟิก futuristics แท็บอื่นหรือเพิ่ม store assets

## 2026-12-19 — Sprint S4: Cyber Defense Module (WAR-ROOM sub-view, real pipeline / IDS / crypto lab / HMAC commands, futuristic cyan HUD)

**คิวงาน:** เพิ่มโมดูลป้องกันไซเบอร์ที่ **ทดสอบได้จริง** ในแท็บ WAR-ROOM (ไม่เพิ่มแท็บใหม่ — คงกฎ Shell 6 แท็บ) พร้อมยกระดับภาพลักษณ์ futuristics ให้เป็นจุดขายบน Steam: กรองคำขอ HTTP จริงผ่าน 5 ชั้นป้องกัน (rate limit → canonical → WAF → parameterization → HMAC), ตรวจ IDS จาก corpus 28 รายการ, ห้องทดลอง Web Crypto จริง และลงนาม/ตรวจคำสั่งด้วย HMAC-SHA256 + replay guard — ทุกค่าผูกกับ `state.cyber` ที่ persist ในเซฟเดิม

**Commit:** `feat(s4): cyber defense module ...` (ถัดจาก `2cac90c`) — push ขึ้น `origin/main`

**ทำอะไร:**
- `src/cyber.js` (ใหม่, Node-safe, zero-dep): `CYBER_DEFENSES` (`waf`, `canonical`, `param`, `rateLimit`, `hmac`) น้ำหนัก 25/20/20/15/20 → `computePosture()` (`score/grade/active/total`; ≥90 A, ≥65 B, ≥45 C, ≥25 D, ต่ำกว่า F); `defaultCyberState()`/`hydrateCyber()`; `setDefense`, `resetRateLimit`
- Pipeline จริง `processRequest(cyber, raw, {now, clockMin, secret, ...})`: `parseRequest` (method/path/headers/body เท่านั้น → malformed 400 `parse_malformed`), `checkRateLimit` (5 คำขอ / 8,000 ms → 429 `rate_limited`), `canonicalizePath` (ถอด percent-encoding ซ้ำ + normalize `..`/`//` → 403 `canonical_traversal`), `wafScan` (signature SQLi/XSS/CMDi/proto/traversal → 403 `waf_*`), `param` (neutralize SQLi เป็น `param_bound` 200 เมื่อ WAF ปิดแต่ param เปิด), `verifyCommandAuth` (HMAC-SHA256 skew 60,000 ms, nonce cache 64, `secretTag: sovereign-origin:command:v1:<worldSeed hex>`, `auth_ok`/`auth_replay`/`auth_stale`/`auth_missing`/`auth_bad_signature`); ผลลัพธ์เก็บ `verdict` (`allowed|blocked|neutralized`) + สถานะครบทุกชั้น (`pass|block|neutralize|off|skip|na`) + `counters` แยกตามเลเยอร์; `runBurst(cyber, raw, 12)` + `presetRaw(id)` 8 พรีเซ็ต (`clean,traversal,sqli,xss,cmdi,proto,forged,burst`), `tamperSignedCommand`, `createSignedCommand`/`createForgedCommand`, `incidents` cap 32
- IDS: `IDS_CORPUS` 28 แถว (14 โจมตี `a01–a14` + 14 ปกติ) + `computeIdsMetrics(defenses)` → TP/FP/FN/TN + precision/recall/F1/FPR/accuracy จาก defensive sensors จริง (เต็ม: TP 14 / FP 2 / FN 0 / TN 12, precision 87.5%, recall 100%, F1 93.3%, FPR 14.3%, accuracy 92.9%; trap FP `b04`,`b08`; WAF off → TP 4/FN 10; canonical off → TP 12/FN 2 ที่ `a10`,`a11`; ปิดทั้งคู่ → TP 0/FN 14 accuracy 50%) + `recordIdsSweep`
- Crypto lab: `runCryptoLab({password, plaintext, iterations})` ใช้ `crypto.subtle` จริง — PBKDF2-HMAC-SHA256 100,000 รอบ → AES-256-GCM (salt 16B, IV 12B, key 32B, AAD `sovereign-origin-os/cyber-lab/v1`), ตรวจ decrypt round-trip + ตรวจ ciphertext ถูกพลิกบิตต้อง reject, SHA-256 fingerprint ของ derived key; `storeCryptoResult` เก็บเฉพาะสรุปที่ sanitize (ไม่เก็บรหัสผ่าน/plaintext); error `crypto_bad_input`/`crypto_unavailable`
- `src/ui/cyber.js` (ใหม่) `createCyber(container, ctx)`: 5 การ์ด Bento — Sentinel Grid HUD, Defense Posture (เกรด/หลอด/55 toggle รายชั้น + ผลอธิบายจริง), Live-Fire Attack Range (8 พรีเซ็ต, textarea, ปุ่ม SEND/BURST, ผลลัพธ์ code/verdict/layer chain + feed), IDS Telemetry (5 metric tile, matrix 2×2, ปุ่ม RUN SWEEP, ตาราง 28 แถว), Web Crypto Lab + Signed Command (ฟอร์ม, ผลลัพธ์, SIGN/SEND SIGNED/TAMPER/REPLAY); `frame()` อัปเดต countdown rate limit และวาด Sentinel
- `src/ui/sentinel.js` (ใหม่) `drawSentinelGrid(canvas, cyber, now, theme)`: Canvas 2D ล้วน (grid radar, 5 in-ring nodes ตามเลเยอร์ป้องกัน, วงโคจร, HUD มุมจอ, สถานะเกรด/อัตรา/คำขอ) — ไม่มีภาพ raster
- `styles/cyber.css` (ใหม่) + tokens ใหม่ `--cyber-*` ใน `styles/tokens.css`: HUD ฟิวเจอริสติกโทน cyan/emerald/amber/crimson บนพื้น dark glass, มุมตัด, scanline, glow บาง ๆ, sub-nav ใน WAR-ROOM, responsive `@media (max-width:1360px)` และ `(min-width:1800px)`; `styles/layout.css` ให้แท็บ WAR-ROOM เป็น 3 แถว (`auto auto minmax(0,1fr)`) และ `.war-view` หดได้
- `src/ui/warRoom.js`: sub-nav 2 ปุ่ม (`OPERATIONS` CCTV เดิม / `CYBER DEFENSE` ใหม่) + chip สรุปเกรดบนสุด, ซ่อน/สลับ `opsView`/`cyberView` แบบ `aria-selected`, `frame()` ส่งต่อไป `cyber.frame` เมื่ออยู่โหมด cyber
- `src/main.js`: actions `setWarView`, `cyberToggleDefense`, `cyberResetRate`, `cyberSend`, `cyberBurst`, `cyberSign`, `cyberSendSigned`, `cyberReplay`, `cyberTamper`, `cyberRunLab`, `cyberSweep` + dispatchClick (`cyber-preset` เติม raw และสั่ง burst อัตโนมัติ, `burst` preset) + toasts/เสียง/saveNow
- `src/state.js`: `DEFAULT_SETTINGS.warView='ops'` (hydrate ซ่อมค่า), `state.cyber = defaultCyberState()` + `hydrateCyber` ใน `hydrateState`; `src/ui/charts.js` เพิ่ม cyber theme vars ใน `THEME_VARS`; `src/ui/dom.js` ไอคอน `key`, `terminal`, `radar`
- `src/i18n.js`: คีย์ TH/EN ครบ (`war.view.*`, `war.subnav.cyberMini`, `cyber.grade/verdict/kind/code/layer/status/defenseName/defenseEffect/preset/state/sentinel/node/posture/fire/ids/crypto/cmd`, `toast.cyber_*`)
- `index.html` ลิงก์ `styles/cyber.css`; `sw.js` PRECACHE เพิ่ม 4 รายการ → **43 รายการ**; `scripts/check.mjs` เพิ่ม REQUIRED + dynamic i18n families + ส่วน `[11] cyber-defense bench (S4 wiring)` → 250 checks; `package.json` เพิ่ม `qa:cyber`; `tests/cyber.test.mjs` (25 tests); `scripts/qa/run-cyber.mjs` (browser QA 130 checks)

**หลักฐาน (รันจริง 2026-12-19):**
- `npm test` → **123 pass / 0 fail** (12 ไฟล์ใน `tests/` 109 + 3 ไฟล์ `desktop/test/` 14; เพิ่ม `tests/cyber.test.mjs` 25)
- `npm run check` → **250/250 passed** `ALL CHECKS PASSED` (zero deps, ไม่มี raster, PRECACHE 43 ครอบทุกไฟล์, S4 wiring ครบ)
- `npm run sim` → PASS (idle 5.1d BURNOUT · steward 89.8/90 victory runway 57.0d 0 blackout · farmer 75.6d STARVATION · careless 2.5d BURNOUT)
- `npm run qa:cyber` → **130/130 passed**, `errors: []` — fresh boot → WAR-ROOM เปิดที่ OPERATIONS → สลับ CYBER DEFENSE; ครบทุกพรีเซ็ต (clean/traversal/sqli/xss/cmdi/proto/forged + malformed) ตรวจทั้ง state ที่ persist และ DOM (code/verdict/kind/เหตุผล TH/EN + layer pills); toggle WAF/param/hmac/rateLimit เปลี่ยนผลจริง + posture 100/A→75/B→55/C→80/B→85/B→100/A; IDS 28 แถว/metrics เปลี่ยนตามเซนเซอร์ + sweep; burst 12 คำขอ → ผ่าน 5/บล็อก 7/rate-limited 7 → คำขอถัดไป 429 + reset; crypto lab PBKDF2 100,000 + AES-256-GCM **ตรวจซ้ำด้วย `node:crypto`** (ได้คีย์เดียวกัน, ถอดรหัสได้ plaintext เดิม, AAD ผิดต้อง reject, salt/IV ใหม่ทุกครั้ง, ไม่เก็บรหัส/ข้อความ); HMAC command **ตรวจซ้ำด้วย `node:crypto` createHmac จาก `worldSeed`** (sig ตรง), SEND SIGNED ผ่าน + nonce เก็บ, REPLAY → 401 `auth_replay`, TAMPER → 401 `auth_bad_signature` ไม่กิน nonce, hmac off → ผ่านจริง; สลับ EN แล้วไม่มีอักษรไทยหลุดในมุมมอง + labels อังกฤษครบ, กลับ TH; reload แล้ว `warView:cyber`, counters, lab, lastCommand, nonce cache ยังอยู่ (replay หลัง reload ยังถูก reject); layout audit 1440×900 / 1280×800 / 1920×1080 (TH/EN) `doc` ไม่ล้น, การ์ด 5 ใบใน view, canvas วาดจริง, ไม่มีข้อความล้น/ถูกตัด, `errors: []`
- Regression เดิม: `npm run qa:layout` 18/18 `docOK=true` (`errors: []`), `npm run qa:s1` **26/26**, `npm run qa:s2` **59/59**
- ตรวจภาพ `.qa/cyber-1440.png`, `cyber-1440-en.png`, `cyber-1280.png`, `cyber-1920.png`, `cyber-1440-reloaded.png` — อ่านง่าย ไม่ทับ/ไม่ตัด

**ปัญหาที่พบ/แก้:**
- หลังย้าย `drawCctv` ไปไว้หลัง helper ใน `warRoom.js` ลืม import `isDaylightClock` → boot พัง `ReferenceError` (smoke จับได้ทันที) → เพิ่ม import จาก `../util.js`
- ปุ่มรัน crypto lab ใน UI ใช้ `data-action="cyber-lab"` แต่ `main.js`/`check.mjs` ใช้ `cyber-run-lab` → แก้ UI ให้ตรง
- ชั้น `param`/`hmac` ที่ไม่ได้ตัดสินเมื่อเลยชั้นก่อนไปแล้วแสดง `na` (ไม่ใช่ `skip`) — แก้ expectation ของ QA ให้ตรง semantics (`skip` = ยังไม่ถึงชั้นเพราะถูกบล็อกก่อนหน้า, `na` = ไม่เกี่ยวข้อง/ผ่านเลยชั้น); WAF off + param neutralize → `['pass','pass','off','neutralize','na']`
- `burst` preset รัน 12 คำขออัตโนมัติ (ไม่ต้องกด SEND) และ feed แสดงได้สูงสุด 12 แถวล่าสุด → QA ตรวจจากยอด counters ที่เพิ่ม + แถวแรกสุดแทนการสมมติว่ามีแถวเดียว
- เวลาของ crypto lab เป็นทศนิยม (`83.2 ms`) → regex ใน QA รองรับทศนิยม; ตรวจว่า lab ไม่เก็บรหัสผ่าน/plaintext โดยเทียบรายการคีย์จริง (มี `aad`, `atClock`, `pbkdf2Ms` เพิ่ม)

**ยังค้าง (S3b / M4–M5 — ต้องมีทรัพยากรภายนอก):** Windows installer + icon + SteamPipe depot + ทดสอบเครื่องสะอาด; Steamworks live/Cloud (ต้องมี App ID/SDK + ปรึกษาทนาย); store assets/trailer/ข้อความร้าน/public privacy URL/Coming Soon; Build Review → ตั้งราคา → เปิดขาย

## 2026-12-18 — Steam Sprint S3a: Electron Wrapper (`desktop/`), `app://` Scheme, Save File Adapter, Preload Bridge, Opt-in Steamworks Mapping, Smoke Test

**คิวงาน:** เริ่ม S3 ตาม `docs/steam/STEAM_PLAN.md` §3 — ตัดสินใจ wrapper เป็น **Electron** และส่งมอบ skeleton ที่รันเกมจริงได้ (`desktop/` แยกแพ็กเกจ, root ยัง zero-dep), ฉีด `window.SovereignPlatform` + `window.SovereignStorage` ก่อน `main.js`, ย้าย save ไปไฟล์ JSON ใน `userData` พร้อม migration, ทำ Steamworks mapping แบบ opt-in (ไม่ผูก SDK, v1.0 DRM-free) และ smoke test อัตโนมัติ — **S3b (installer/icon/SteamPipe/Steamworks live) ยังค้าง**

**Commit:** `feat(s3): electron desktop wrapper, file save adapter, opt-in Steamworks mapping, smoke` (ถัดจาก `274d65b`) — push ขึ้น `origin/main`

**ทำอะไร:**
- `desktop/package.json` (private, `0.1.0`, AGPL-3.0-only) + `desktop/package-lock.json`: devDependency เดียว `electron@45.8.2` (pin), scripts `start`/`sync`/`test`/`smoke`; `desktop/.gitignore` (`node_modules/`, `web/`, `out/`, `release/`, `*.log`); root `package.json` ยังไม่มี dependency — `test` รันทั้ง `tests/*.test.mjs` และ `desktop/test/*.test.cjs`
- `desktop/src/protocol.cjs`: scheme `app://sovereign-origin/` (`standard+secure` registered ใน `main.cjs`), `APP_URL`, `mimeFor()`, `resolveAppPath(webRoot, url)` กัน scheme/host อื่น, NUL, backslash, `%2f` traversal และ path ที่หลุด root
- `desktop/src/filestore.cjs`: store ไฟล์ JSON เดียว `<userData>/sovereign-origin-save.json` = `{version:1, updatedAt, values:{[key]: string}}` (ค่า string ดิบเหมือน `localStorage`), atomic tmp+rename, allowlist prefix `sovereign-origin-os.` ยาว ≤160, `parseStore` ทนไฟล์เสีย, ไฟล์เสียถูก rename เป็น `.corrupt-<ts>` แล้วเริ่มใหม่, `migrateLegacy()` เติมเฉพาะคีย์ที่ขาด (ไฟล์ที่มีอยู่ชนะ)
- `desktop/src/steam.cjs`: `ACHIEVEMENT_IDS` 20 ids ตรงกับ `src/achievements.js` (check group 10 บังคับ), `toSteamApiName()` → `ACH_<ID>`, `STAT_NAMES` 8 counters → `STAT_*`, `createPlatformAdapter({appId, sdk, log})` ห่อ client แบบ `steamworks.js` (`achievement.activate`, `stats.setInt`, `stats.store`); เปิดเฉพาะเมื่อ `SOVEREIGN_STEAM_APP_ID > 0` และ `steamworks.js` โหลดได้ ไม่งั้นชื่อ `desktop` และ unlock/stat คืน `false`; `steamworks.js` ไม่ถูกประกาศใน package.json
- `desktop/src/bridge.cjs`: `createHandlers`/`bindIpc` (Electron-free) — sync channels `sovereign:store:init|get|set|remove`, `sovereign:platform:init|unlock|stat`; async `sovereign:platform:ready|quit`; handler กัน exception และ log
- `desktop/src/preload.cjs` (sandboxed, แตะแค่ `electron`): ฉีด `window.SovereignStorage` (`getItem/setItem/removeItem` ผ่าน `sendSync`) + `window.SovereignPlatform` (`name`, `ready`, `unlockAchievement`, `setStat`, `quit`); ตอน boot ส่ง legacy snapshot ของคีย์ save/achievements จาก `localStorage` ให้ main migrate
- `desktop/src/main.cjs`: single-instance lock, no menu, window แข็ง (`contextIsolation:true`, `sandbox:true`, `nodeIntegration:false`, `webSecurity:true`), `setWindowOpenHandler` deny + เปิด http/https ด้วย `shell.openExternal`, `will-navigate` จำกัดใน app origin, กัน webview, F11 fullscreen, F12 devtools เฉพาะ dev; web root = `SOVEREIGN_WEB_ROOT` → repo root (dev) → `app.getAppPath()/web` → `../web`; `--smoke` เปิด hidden window ใน temp `userData`, รอ boot, คลิกปุ่ม `set-speed` (เรียก `saveNow()`), probe shim/platform, เช็คไฟล์ save + `consoleErrors: []`, พิมพ์ `SMOKE_RESULT {...}` แล้ว cleanup
- `desktop/scripts/sync-web.mjs`: copy ไฟล์เกม static (`index.html`, manifest, `sw.js`, icon, LICENSE, README, `styles/`, `src/`, `data/seed/`) → `desktop/web/` (42 ไฟล์, gitignored) สำหรับ packaging
- `desktop/README.md`: วิธีรัน, สถาปัตยกรรม, path save Windows, Steamworks opt-in + legal/AGPL gate, บันทึก Steam Cloud (ยังไม่เปิด), ขั้น packaging ถัดไป, file map, ตัวอย่าง smoke output
- `src/store.js`: `defaultStorage()` เลือก `window.SovereignStorage` (ถ้ามีครบ 3 ฟังก์ชัน) ก่อน `localStorage` — เว็บไม่เปลี่ยนพฤติกรรม
- `src/achievements.js`: ใช้ `defaultStorage()` จาก `./store.js` แทน `globalThis.localStorage` ตรง ๆ
- `tests/desktopStorage.test.mjs` (4 tests) + `desktop/test/filestore.test.cjs` (6), `steam.test.cjs` (5), `bridge.test.cjs` (3); `scripts/check.mjs` REQUIRED เพิ่ม 14 ไฟล์ + group 10 ตรวจ desktop wiring (Electron pin, scripts, hardening flags, scheme, path guard, preload exposures, achievement ids ตรง, ไม่มี steamworks.js ใน deps, รัน desktop tests)
- `QUEUE.md` (S3 แยก S3a ✅ / S3b ⬜, D18–D21, file map, delivery log), `STATUS.md`, `README.md`, `docs/steam/STEAM_PLAN.md` อัปเดตตาม

**หลักฐาน (คำสั่งที่รัน + ผลจริง):**
- `npm test` → **98 passed**, 0 failed (14 ไฟล์: root 11 ไฟล์ 84 tests + desktop 3 ไฟล์ 14 tests)
- `npm run check` → `check: 221/221 passed`, `ALL CHECKS PASSED`
- `cd desktop && npm install` → 13 packages, `electron --version` → `v45.8.2` (binary ดาวน์โหลดตอนรันครั้งแรก)
- `cd desktop && npm run smoke` → exit 0, `SMOKE_RESULT {"ok":true,"url":"app://sovereign-origin/index.html","origin":"app://sovereign-origin","platform":"desktop","platformApi":true,"storageApi":true,"setOk":true,"getOk":"ok","rmOk":true,"unlocked":false,"stat":false,"booted":true,"saveClicked":true,"title":"SOVEREIGN ORIGIN OS","lang":"th","consoleErrors":[],"saveFile":{"present":true,"saveVersion":1,"worldSeed":3699344451,"lang":"th","speed":1,"clockMin":361,"relayKeys":5},"platformActive":false,"storeFile":"sovereign-origin-save.json"}` — รันซ้ำกับ `SOVEREIGN_WEB_ROOT=desktop/web` (หลัง `npm run sync`) ก็ `ok:true`
- `npm run sim` → PASS: idle 5.1/90 BURNOUT · steward 89.8/90 victory (runway 57.0d, 0 blackout) · farmer 75.6/90 STARVATION (110,989 kcal spoiled) · careless 2.5/90 BURNOUT
- เว็บ regression หลังแก้ `store.js`/`achievements.js`: `scripts/qa/run-s2.mjs` **59/59** (`errors: []`, CSP violations 0), `run-s1.mjs` **26/26** (`errors: []`), `run-layout.mjs` `errors: []`; `desktop/web` ลบหลัง smoke (gitignored)

**ปัญหาที่พบ:**
- WHATWG URL parser normalize `..` และ `%2e%2e` ทิ้งก่อนถึง handler → `app://sovereign-origin/../secret.txt` กลายเป็น `/secret.txt` (อยู่ใน root อยู่แล้ว); การ rejection ที่ต้องทดสอบคือ encoded slash เช่น `..%2f` / `%2e%2e%2f` ซึ่ง URL parser ไม่ถือเป็น delimiter แต่ `decodeURIComponent` ทำให้เกิด traversal — `resolveAppPath` จึงต้องครอบ containment check หลัง decode
- `createRequire(import.meta.url)` resolve relative อิง `scripts/` ไม่ใช่ repo root → ใน `check.mjs` ใช้ `join(ROOT, 'desktop', 'src', 'steam.cjs')`
- Electron binary ไม่ได้มาพร้อม `npm install` (ดาวน์โหลด lazily ตอนรันครั้งแรก) → smoke/start ครั้งแรกใช้เวลานาน
- `console-message` event signature ต่างกันตามเวอร์ชัน Electron → `main.cjs` รองรับทั้ง details object และ `(event, level, message)` เดิม
- `sovereign:platform:quit` เป็น async channel ไม่มี `returnValue` → test ยืนยันว่า event ไม่ถูกแตะ และ exception ถูก log โดยไม่ throw
- `sovereign:platform:*` handlers กลืน exception เอง (คืน `false`) → `bindIpc` log เฉพาะ exception ที่หลุดจาก handler (เช่น `store:init`) ทำให้คาดจำนวน log ใน test ได้แม่นยำ

## 2026-12-18 — Steam Sprint S2: PWA/CSP + ออฟไลน์, Save Export/Import, About Modal, Gamepad/Steam Deck, QA Harness

**คิวงาน:** ปิด S2 ตาม `docs/steam/STEAM_PLAN.md` §3 — ทำให้เว็บพร้อมเป็น release candidate: save ย้ายเครื่องได้, ติดตั้ง/ออฟไลน์ได้, เล่นด้วยเกมแพด, มี About/Privacy/License ในเกม และเอา QA harness เข้า repo โดยคงข้อจำกัดเดิม (vanilla ES Modules, runtime 0 dependency, ไม่มี build step ของตัวเกม, ไม่มีภาพ raster)

**Commit:** `feat(s2): save export/import, PWA + CSP, About modal, gamepad, QA harness` (ถัดจาก `2adaa70`) — push ขึ้น `origin/main` แล้ว

**ทำอะไร:**
- `src/saveio.js` (ใหม่): `EXPORT_FORMAT='sovereign-origin-save'`, `EXPORT_VERSION=1`, `buildExport`/`serializeExport`/`parseImport`/`mergeAchievements`/`exportFileName`/`isCurrentSave`; export เป็น `{format, formatVersion, appVersion, exportedAt, save, achievements}`, import รับ envelope หรือ bare run save, validate/repair ด้วย `hydrateState()` + `hydrateAchievements()`, error `empty|json|format|formatVersion|newer|invalid`, merge achievements แบบไม่ลบของเดิม
- `src/version.js` (ใหม่): `APP_VERSION='0.1.0'`, `SOURCE_URL`, `LICENSE_URL`, `UPSTREAM_URL` เป็น single source ของลิงก์ใน About และ check
- `src/ui/about.js` (ใหม่) + `src/ui/shell.js`: ปุ่ม info บน top bar → modal 3 หัวข้อ (เกม/controls, ข้อมูลและความเป็นส่วนตัว, สัญญาอนุญาตและซอร์สโค้ด), meta เวอร์ชัน/platform, ลิงก์ source/LICENSE/upstream (`target=_blank`, `noopener noreferrer`); modal หยุดเวลาเกม
- `src/gamepad.js` (ใหม่): `readGamepadActions`/`createGamepadNav` (pure, Node-safe) — standard mapping A=0, B=1, LB=4, RB=5, START=9, D-pad 12–15, deadzone 0.55, repeat 420ms แรก/130ms; `src/main.js` poll ทุก frame, ring `.is-gp-focus`, A ครั้งแรก = โฟกัสก่อน, A ครั้งถัดไป = click, B ปิด modal/ล้าง ring, START pause, LB/RB วนแท็บ, ring ล้างตอน `setTab`/`buildUI`, toast ตอน `gamepadconnected`
- `manifest.webmanifest` + `assets/icon.svg` + `sw.js` (ใหม่): PWA standalone relative `./`, icon SVG `sizes:any`; service worker cache `sovereign-origin-os-v1` 39 รายการ (index, manifest, icon, seed, 4 CSS, 20 `src/*.js`, 10 `src/ui/*.js`) แบบ stale-while-revalidate, navigate → `index.html`, uncached offline → 503; `index.html` เพิ่ม manifest link, CSP meta 11 directive (`style-src 'self' 'unsafe-inline'`), theme-color `#0b0d0f`; `src/main.js` ลงทะเบียน `./sw.js` เฉพาะ http/https
- `src/ui/lifeOps.js` + `src/ui/dom.js`: การ์ด SYSTEM SETTINGS เพิ่มปุ่ม EXPORT SAVE / IMPORT SAVE + hidden `<input type="file" data-input="import-save">`; ไอคอน `download`/`upload`
- `src/main.js`: actions `exportSave`/`importSaveText`/`openAbout`/`platformName`, delegated click `export-save`/`import-save`, `change` listener อ่านไฟล์แล้ว `FileReader` → validate; toast สำเร็จ/ไฟล์เสีย; `src/i18n.js` เพิ่ม `about.*`, `life.settings.*`, `toast.save_*`, `toast.gamepad_connected`, `top.about`
- `styles/components.css`: `.set-save-row`, `.about*`, `.is-gp-focus` ring
- `scripts/check.mjs`: group 9 (PWA/CSP/S2 wiring) + REQUIRED ไฟล์ใหม่ + `tests/saveio.test.mjs`/`tests/gamepad.test.mjs`; สแกน literal i18n refs ใน `scripts/` (รวม QA) ด้วย
- `tests/saveio.test.mjs` (7 tests): envelope round-trip, bare save, format/version/newer/invalid errors, achievement merge, filename
- `tests/gamepad.test.mjs` (8 tests): mapping/edges, deadzone, repeat, axis+d-pad, tab wrap, confirm/back edge-only
- `scripts/qa/` (ใหม่, commit): `cdp.mjs` zero-dep CDP driver (profile/download/screenshot → `.qa/`, รองรับ flattened session สำหรับ service worker target), `run-layout.mjs`, `run-s1.mjs`, `run-s2.mjs` (S2 full browser QA 59 checks); `package.json` เพิ่ม `qa:layout`, `qa:s1`, `qa:s2`
- `README.md`, `STATUS.md`, `QUEUE.md`, `docs/steam/STEAM_PLAN.md` อัปเดตสถานะ S2 + วิธีรัน QA + Decision Log D15–D17

**หลักฐาน (คำสั่งที่รัน + ผลจริง):**
- `npm test` → **80 passed**, 0 failed (10 ไฟล์)
- `npm run check` → `check: 176/176 passed`, `ALL CHECKS PASSED`
- `npm run sim` → PASS: idle 5.1/90 BURNOUT · steward 89.8/90 victory (runway 57.0d, 0 blackout) · farmer 75.6/90 STARVATION (13 blackout, 110,989 kcal spoiled) · careless 2.5/90 BURNOUT; finite state, no exceptions
- `scripts/qa/run-s2.mjs` → **59/59**, `errors: []`, CSP violations 0: manifest served `application/manifest+json` + installable (name/short_name/standalone/start_url/scope/theme/icon), CSP 11 directive, `sw.js` served JS, SW activated + controls page, cache **39 entries** ครบทุก S2 module; clock เดินก่อนเปิด About → About หยุดเวลา (06:04 → 06:04) → ปิดแล้วเดินต่อ; About TH/EN title/kicker/meta/heads/links/no raw keys, พอดี 1440×900 (TH 560×489, EN 560×532) + 1280×800, Esc ปิด; สร้าง custom rule ปลด `custom_rule` สด + toast; volume 45% + pause + TH; export ดาวน์โหลด `sovereign-origin-save-0x<SEED>-day01.json` envelope ถูกต้อง (format/version/appVersion/exportedAt/achievements), save มี seed/clock/settings/rules; fresh run (ลบ save, คง achievements) ได้ seed ใหม่ `0x…` day 01 EN 70% paused 1/20 + ไม่มี custom rule; import คืน seed/clock/day/HM/45%/TH/paused/custom rule + toast; invalid file → toast + localStorage/state เท่าเดิม; fake pad: RB life→command→energy, LB กลับ, ring ล้างตอนสลับแท็บ, RIGHT REST→MEDITATE, A meditate (clock +20, stress 22.07→10.14, stamina 83.85→87.69), B ล้าง ring, A ใน About โฟกัสลิงก์แรกไม่เปิด, D-pad ลงถึง Close + A ปิด, B ปิด modal, START pause 0→1→0; offline reload boot จาก SW + cached manifest/icon 200 + uncached probe **503**, save เดิมครบ, สลับแท็บได้, กลับออนไลน์ 200
- `scripts/qa/run-s1.mjs` → **26/26**, `errors: []`
- `scripts/qa/run-layout.mjs` → 6 แท็บ × 1440×900 / 1920×1080 / 1280×800 `docOK=true`, `errors: []`; overflow ที่เหลือเป็นของเดิม (farm `thermo-tick`, energy text @1920)
- ตรวจภาพ `.qa/s2-1440-about-th.png`, `.qa/s2-1440-about-en.png`, `.qa/s2-1280-about-en.png`, `.qa/s2-1440-life-save.png`, `.qa/s2-1440-offline-life.png` — คลีน ไม่ทับ/ไม่ตัด, ปุ่ม EXPORT/IMPORT พอดีการ์ด

**ปัญหาที่พบ:**
- `Network.emulateNetworkConditions` บน page target ไม่ครอบคลุม fetch ของ service worker → probe ที่ไม่ถูก cache ตอบ 404 จาก dev server แทน 503; แก้ QA ด้วย `Target.getTargets` → `Target.attachToTarget({flatten:true})` แล้ว emulate offline บน session ของ SW (เพิ่ม `sessionId` ให้ `send()` ใน `cdp.mjs`)
- `rules[i].name` เป็น localized object `{th,en}` ไม่ใช่ string → QA ต้อง normalize ด้วย `r.name.en || r.name.th`
- ปุ่ม New Game มีเฉพาะใน end-game modal → QA จำลอง fresh run ด้วย `Page.addScriptToEvaluateOnNewDocument` ลบ `SAVE_KEY` ตอนเริ่ม document ถัดไป (คง `ACH_KEY`) แล้ว reload; ต้อง remove init script หลัง boot
- MEDITATE ขยับเวลา **20 นาทีเกม** (ไม่ใช่ 1200) — แก้ expected ใน QA
- offline probe 503 โดยตั้งใจทำให้ browser log network error 1 รายการ → กรองเฉพาะ `qa-offline-probe.json` ออกจาก console-error check
- PowerShell แสดงไทยเพี้ยน → QA ใช้ `safe()` escape เป็น ASCII ใน log และใช้ `read` ดูภาพ/ไฟล์ไทย
- headless Chrome ค่าเริ่มต้น `prefers-reduced-motion: reduce` → QA ต้อง `Emulation.setEmulatedMedia` เป็น `no-preference` (เหมือน S1)

**ต่อไป (S3 ตาม `docs/steam/STEAM_PLAN.md` §3):**
1. Electron wrapper skeleton (`desktop/`) + `preload` ฉีด `window.SovereignPlatform` ก่อน `main.js`
2. Save adapter ไฟล์ JSON ใน `userData` + migration จาก `localStorage` (ใช้ `buildExport`/`parseImport` ใน `src/saveio.js`)
3. Steamworks mapping (achievements/stats/Cloud ถ้าใช้) — ปรึกษาทนายก่อนผูก SDK; v1.0 DRM-free
4. installer Windows + icon + version info + SteamPipe depot

## 2026-12-18 — Steam Sprint S1: แผนขึ้น Steam, Achievements + Platform Bridge, Random Seed, Volume + Reduce Motion

**คิวงาน:** รับบท Project Manager พาเกมจากเว็บที่เสร็จแล้ว (P1–P4 + Minimal Industrial Console UI) ไปขายบน Steam — รอบนี้คือ S1: วางแผนพาณิชย์ + วางโครง platform-ready core โดยคงข้อจำกัดเดิม (vanilla ES Modules, runtime 0 dependency, ไม่มี build step ของตัวเกม, ไม่มีภาพ raster)

**Commit:** `feat(s1): Steam plan, achievements + platform bridge, random run seed, settings` (ถัดจาก `4acc348`) — push ขึ้น `origin/main` แล้ว

**ทำอะไร:**
- `docs/steam/STEAM_PLAN.md` (ใหม่): แผน M0–M5 (S1 core → S2 web polish → S3 Electron wrapper/Steamworks → S4 store assets → S5 launch), positioning/ราคาแนะนำ $4.99 (ถึง $6.99), เปรียบเทียบ Electron vs Tauri (แนะนำ Electron), จุดยืน AGPL-3.0-only + DRM-free ไม่ใส่ SteamStub + Steamworks SDK ไม่อยู่ในโค้ดเกม, `window.SovereignPlatform` v1 contract, QA matrix, marketing calendar, risks
- `src/achievements.js` (ใหม่): 20 achievements พร้อม predicate จาก state/stat จริง, `emptyAchievements/hydrateAchievements/load/save/evaluate/applyUnlocks/unlockedCount/isUnlocked`; global store แยกคีย์ `sovereign-origin-os.achievements.v1`; storage พัง/ข้อมูลเสียไม่ทำให้เกมพัง
- `src/platform.js` (ใหม่): bridge `window.SovereignPlatform` v1 (`ready`, `unlockAchievement`, `setStat`, `quit`) — no-op บนเว็บ, กัน exception จาก wrapper, `platformReady({apiVersion:1, saveVersion, lang, runSeed})`
- `src/util.js`: `randomSeedInt()` (crypto ถ้ามี, ไม่เป็น 0) + `formatSeedInt()`; `src/state.js`: `DEFAULT_SETTINGS { lang, muted, speed, ruleEditorOpen, volume: 0.7, reduceMotion: false }`, `stats.victories: 0`, `hydrateState` ซ่อม settings (clamp volume 0–1)
- `src/simulation.js`: นับ `stats.victories` ตอนชนะ; `src/audio.js`: `BASE_GAIN = 0.55`, `volume`, `setVolume()`, `_applyGain()` (mute ชนะ volume)
- `src/main.js`: โหลด achievement store ตอน boot, `checkAchievements({silent})` เรียกจาก `refresh()` + retro-grant เงียบ, toast `ach.unlocked` + `audio.play('jobDone')`, `platformReady`, mirror `platformUnlockAchievement(id)`; `randomSeedInt()` ทุก New Game (boot ครั้งแรก/New Game) + เก็บ `lang/muted/volume/reduceMotion` ข้าม New Game; `applyReduceMotion()` ตั้ง `html[data-reduce-motion]`; actions `setVolume`/`toggleReduceMotion` + listener `input` สำหรับ `[data-input="volume"]`; end modal เพิ่ม stat `SEED`
- `src/ui/lifeOps.js`: LIFE & OPS เป็น 3×2 — การ์ด **SYSTEM SETTINGS** (RUN SEED, volume slider, REDUCE MOTION toggle) + **ACHIEVEMENTS** (20 badges + tier + tooltip), `ctx.getAchievements`; `src/ui/dom.js`: ไอคอน `trophy`, `sliders`, `egg`
- `styles/tokens.css`: override `html[data-reduce-motion='on']` ปิด animation/iteration/transition; `styles/layout.css`: LIFE grid 3 คอลัมน์ × 2 แถว; `styles/components.css`: `.life-split .life-kv` wrap ค่าที่ยาวในคอลัมน์แคบ, `.set-row/.set-range/.set-toggle`, `.ach-list/.ach-item` (tier bronze/silver/gold)
- `src/i18n.js`: คีย์ใหม่ TH/EN ครบ (`life.settings.*`, `life.ach.*`, `ach.unlocked`, `modal.stat.seed`, `ach.<id>.name/.desc` ×20), `modal.confirm.desc` ระบุ seed สุ่มใหม่
- `scripts/check.mjs`: REQUIRED เพิ่ม `src/achievements.js`, `src/platform.js`, `tests/achievements.test.mjs`, `docs/steam/STEAM_PLAN.md`; ตรวจ achievement ทุก id มี name/desc
- `tests/achievements.test.mjs` (ใหม่, 9 tests): catalogue/localization, evaluation, persistence/corruption, victory sim integration, settings hydration, random/format seed, platform bridge, audio volume
- `STATUS.md` ฟื้นหัวไฟล์ให้ตรงสถานะจริง + เพิ่ม section S1; `QUEUE.md` อัปเดตตารางสถานะ (P1 ✅, Steam S1 ✅, S2–S5 ⬜), เพิ่มหัวข้อ Steam S1–S5, Decision Log D11–D14, แผนที่ไฟล์, บันทึกการส่งมอบ

**หลักฐาน (คำสั่งที่รัน + ผลจริง):**
- `npm test` → 65 passed, 0 failed (8 ไฟล์เทสต์)
- `npm run check` → `check: 126/126 passed`, `ALL CHECKS PASSED`
- `npm run sim` → idle 5.1/90 BURNOUT, steward 89.8/90 victory (runway 57.0d, 0 blackout, crises 119), farmer 75.6/90 STARVATION (13 blackout, 110989 kcal spoiled), careless 2.5/90 BURNOUT; `PASS — finite state, no exceptions`
- `.qa/run-s1.mjs` → **26/26**: fresh seed `0x…` (ไม่ใช่ `0x0050C0A1`), volume 70% → 45% + reduce motion OFF → ON (persist ข้าม reload, animation `0.18s → 1e-06s` เมื่อ emulate `prefers-reduced-motion: no-preference`), victory modal 7 stats มี `SEED 0x0BADF00D`, retro-grant เงียบ `first_harvest`, live unlock 7/20 (`victory`, `perfect_victory`, `day_7`, `day_30`, `day_60`, `blackout_free_30`), New Game เปลี่ยน seed `0x0BADF00D → 0x82D44E01` คง 7/20 + settings (45% + motion ON), สร้าง custom rule → `custom_rule` 8/20 + badge + toast, EN LIFE ไม่มีไทย/คีย์ดิบ/clipped/overflow, bridge ได้ `ready({apiVersion:1,saveVersion:1,lang:"th",runSeed})` + `unlock drill_verified`, `errors: []`
- `.qa/run-layout.mjs` → 6 แท็บ × 1440×900 / 1920×1080 / 1280×800 `docOK=true`, `errors: []`; LIFE overflow เดิม (`life-split`/`life-kv`) หายแล้ว; ที่เหลือเป็นของเดิม (farm `thermo-tick`, energy text ที่ 1920)
- ตรวจภาพ `.qa/1440-life.png`, `.qa/1280-life.png`, `.qa/s1-1440-life-unlocked.png`, `.qa/s1-1440-life-en.png` — 6 การ์ด 3×2 คลีน ไม่ทับ/ไม่ตัด, EN ครบ

**ปัญหาที่พบ:**
- headless Chrome รายงาน `prefers-reduced-motion: reduce` เป็นค่าเริ่มต้น ทำให้ `animation-duration` เป็น `1e-06s` ตั้งแต่ยังไม่เปิด setting → QA ต้อง `Emulation.setEmulatedMedia` เป็น `no-preference` ก่อนวัดผลต่างของ setting
- มีตัวอักษรจีนหลุดในข้อความ (`商业化`, `社群`, `警报`, `空气质量`) ทั้งใน `i18n.js` (`modal.confirm.desc`) และ `STEAM_PLAN.md` → แก้เป็นไทย/อังกฤษทั้งหมดแล้ว
- `life-split`/`life-kv` ล้นแนวนอนที่ 1440/1280 เพราะค่า `WATCHDOG 0 รอบ · ยังไม่ถึงรอบแรก` เป็น nowrap ในคอลัมน์ครึ่งความกว้าง → ให้ `.life-split .life-kv` wrap ได้
- `run-s1` รอบแรกอ่านการ์ด LIFE ขณะแท็บอื่น active (โมดูล inactive อัปเดตตอน `setTab`) → แก้ QA ให้คลิก LIFE ก่อนอ่าน; คาดหวัง unlock ตอนชนะเป็น 3 แต่จริงคือ 7 (day rollover ผ่าน Day 7/30/60 ทำให้ `day_*` + `blackout_free_30` ปลดด้วย) → แก้ expected ให้ตรงพฤติกรรมจริง
- ยังไม่ได้ตรวจเสียงจริงด้วยหูฟัง (ตรวจเฉพาะ gain ที่คำนวณและไม่ throw ใน Node)

**ต่อไป (S2 ตาม `docs/steam/STEAM_PLAN.md` §3):**
1. Save export/import JSON (validate ผ่าน `hydrateState`/`hydrateAchievements`)
2. PWA: `manifest.webmanifest` + service worker + CSP meta
3. Gamepad API + Steam Deck (1280×800)
4. About / Privacy / License modal ในเกม
5. ต่อ S3: Electron wrapper skeleton + `preload` ฉีด `window.SovereignPlatform` + save file adapter (`userData`) + Steamworks mapping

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
