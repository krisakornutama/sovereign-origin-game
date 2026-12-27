# แผนพัฒนาต่อ — OUTPOST 90 หลัง S52 (2026-12-27)

> สถานะตั้งต้น: `main` = `bb9a69e` (`feat(s52)` มิกเซอร์ 4 ช่อง + ปุ่ม sliders บน topbar) ขึ้น live ที่ <https://krisakornutama.github.io/sovereign-origin-game/> แล้ว (GitHub Pages run `52122176909` success)
> เจ้าของยืนยันวันที่ 2026-12-27 ว่า **"ผมได้ยินเสียงแล้ว"** — ปิดข้อจำกัดเดิมที่ผ่านมา agent ตรวจเสียงได้แค่ค่า gain/AnalyserNode (การจูนสมดุลเสียงละเอียดยังต้องอาศัยหูเจ้าของเป็นหลัก)
> เอกสารนี้เป็น **แผนเท่านั้น (ยังไม่แก้โค้ด)** — ทุกรอบที่ลงมือต้องผ่านกฎใน `AGENTS.md`: `npm test` + `npm run check` + `npm run sim` + `npm run sim:s16` (เลขเดิม), QA `errors: []`, `SAVE_VERSION = 1`, ข้อความ TH/EN ผ่าน `t()`, 1440×900 ไม่ล้น, commit + push + อัปเดต `QUEUE.md` / `STATUS.md` / `DEVLOG.md`
> เอกสารที่เกี่ยวข้อง: `docs/SETTINGS_PLAN.md` (แผนตั้งค่า S48 — ยังใช้ได้กับ S54–S56), `docs/steam/STEAM_PLAN.md`, `docs/STEAM_LAUNCH_CHECKLIST.md`

---

## 0. สรุปสถานะก่อนวางแผน

| ด้าน | สถานะ ณ `bb9a69e` |
|---|---|
| ตัวเกม (เว็บ) | ✅ เล่นครบ 90 วัน, 6 แท็บ, วิกฤต/ผู้มาเยือน/ผู้บุกรุก, CYBER DEFENSE + Incident Zero, CAM-01 isometric + AI VISION, tutorial, TH/EN |
| เสียง | ✅ 4 ช่อง (master/SFX/music/ambience) + topbar popover + สไลเดอร์ใน LIFE & OPS + เทสต์เสียง 6 แบบ + ธรรมชาติกลางแจ้ง; เจ้าของได้ยินเสียงจริงแล้ว |
| ตั้งค่า | 🟡 มีสไลเดอร์เสียง/ภาษา/mute/reduce-motion/auto-lights กระจายใน title, topbar, LIFE & OPS; ยังไม่มี prefs กลาง, modal SETTINGS, fullscreen/zoom, accessibility (แผนอยู่ใน `docs/SETTINGS_PLAN.md`) |
| คุณภาพ/QA | 🟡 `npm test` 515/515, `check` 884/884, sim/sim:s16 คงเดิม, QA ใหม่/ที่แก้ผ่านหมด — แต่มี QA เก่าตกค้างที่ HEAD อยู่ 4 ตัว (ส่วนใหญ่เป็นสคริปต์ค้างจากฟีเจอร์ใหม่ ไม่ใช่บั๊กเกม ดู S53) |
| Steam | 🔴 ติดอยู่ที่เจ้าของ/ภายนอก: บัญชี Steamworks, ค่า Steam Direct 100 USD, ภาษี/ธนาคาร, ตรวจ AGPL โดยทนาย, trailer, ข้อความร้าน/ราคา/EA-vs-1.0, AI disclosure (S3a/S3b packaging ทำไว้บางส่วนแล้ว) |

**ข้อสรุป:** งานฝั่งเกมที่ทำต่อได้ทันทีและคุ้มที่สุดคือ (1) เก็บฐาน QA ให้เขียวสะอาด → (2) ทำระบบตั้งค่าให้ครบตามแผน S48 (modal + prefs + จอ + accessibility) → (3) เก็บรายละเอียดเสียง/เนื้อหาเชิงลึกถ้าเจ้าของต้องการ; ส่วน Steam รอการตัดสินใจ/ทรัพยากรของเจ้าของเป็นหลัก

---

## 1. งานที่ลงมือได้ทันที (ไม่ต้องรออะไร)

### S53 — เก็บฐาน QA ให้เขียวทั้งชุด (แนะนำทำก่อน — เล็ก เร็ว ได้ผลชัด)

**ทำไม:** ก่อนขยับ UI ใหญ่ (S54 modal) ควรมี baseline ที่ทุกชุดผ่านจริง จะได้แยก "ของเดิมพัง/สคริปต์ค้าง" กับ "ของใหม่พัง" ได้ชัด — รอบ S52 พบว่า `qa:s1`, `qa:s2`, `qa:s15b`, `qa:s17e` ตกที่ HEAD เดิม (ทดสอบด้วย `git stash` แล้ว) และ `qa:s15h`/`qa:s15j` เคย flake ครั้งเดียว

**ขอบเขต (แก้เฉพาะ `scripts/qa/*`, เพิ่ม/แก้ docs — ไม่แตะ logic เกม เว้นพบบั๊กจริงค่อยแก้พร้อม test):**
- `run-s2.mjs`: About modal มี 4 หัวข้อแล้ว (เพิ่ม `about.prologue.h` "ปฐมบท — เจตจำนงต้นกำเนิด" / "Prologue — The Origin Will" + ปุ่ม `open-prologue` ซึ่งกลายเป็นปุ่มแรกใน modal) → อัปเดต `TH`/`EN` heads, จำนวน paragraph, และลำดับ focus/gamepad ring ให้ตรง UI ปัจจุบัน; ตรวจ SW `controller`/precache/offline ที่ flake — รอ `navigator.serviceWorker.ready` + `controller` ให้แน่นอนก่อนวัด (ห้ามเปลี่ยนชื่อ cache `sovereign-origin-os-v1` หรือวิธี precache)
- `run-s1.mjs`: ข้อ "live unlock toast shown + badge highlighted" — ตรวจว่าเป็น stale expectation หรือ timing ของ milestone toast แล้วทำให้ deterministic
- `run-s15b.mjs`: popup ผู้มาเยือน (S22/S26 หยุดเวลา) แทรกระหว่างวัด REST/MEDITATE → ปิด/acknowledge popup ตาม flow จริงก่อนวัด (แบบเดียวกับที่ `run-s15b`/`run-s18a` เคยแก้ตอน S26) หรือตรึงสถานะผู้มาเยือนในฉากทดสอบ
- `run-s15h.mjs`: click peak เกิน 0.5 เพราะ timer นก S36 (สุ่มทุก 3–8 วิ) แทรกช่วงวัด 120ms → ตัดเสียงนก/ambience ก่อนวัดคลิก (อยู่ใน QA เท่านั้น)
- `run-s17e.mjs`: fail เดิมช่วง crisis เพราะ S22 decision popup หยุดเวลา → ปิด popup ก่อนตรวจเวลา
- อัปเดตรายการ QA มาตรฐานใน `QUEUE.md`/`STATUS.md` ให้รวม `qa:mixer` และ `qa:mixer-popover`

**DoD:** ทั้ง 6 สคริปต์ผ่านครบโดยรันซ้ำ 2 รอบติดกัน, `errors: []` ทุกชุด, `npm test` / `check` / `sim` / `sim:s16` เท่าเดิม, ไม่แตะ `src/` (ถ้าพบ real bug ให้แยกเป็น fix commit พร้อม test)

**ความเสี่ยง:** ต่ำ — ถ้าเจอว่าบางข้อเป็นบั๊กเกมจริง (เช่น SW ไม่คุมหน้าในบางจังหวะ) ให้แก้ที่ต้นเหตุและรายงานตรง ๆ

---

### S54 — Settings Phase 1: global prefs + modal SETTINGS (ต่อจาก `docs/SETTINGS_PLAN.md` S48)

**ต้องรอคำตอบข้อ 2–3 ด้านล่าง (แนะนำ A/A)**

**ขอบเขต:**
- `src/settingsPrefs.js` (pure, Node-safe): `PREFS_KEY = 'sovereign-origin-os.prefs.v1'`, `DEFAULT_PREFS`, `loadPrefs/savePrefs/mergePrefs/clampPrefs/prefsFromSettings/applyPrefsToState`, injectable storage; ค่า: `lang`, `muted`, `volume`, `sfxVolume`, `musicVolume`, `ambienceVolume`, `reduceMotion` (+ ช่องว่างไว้ให้ display/accessibility ใน S55–S56)
- **ไม่ bump `SAVE_VERSION` (คง 1) และไม่เปลี่ยน save key:** ค่า device ยัง mirror ลง `save.settings` ทุกครั้งที่เปลี่ยน; hydrate ไม่มี prefs → seed จาก `save.settings` ของเซฟล่าสุด, ไม่มีเซฟ → `DEFAULT_PREFS`, JSON เสีย/ค่าเกิน → clamp ไม่ทำ boot ล้ม
- `src/ui/settings.js` (ใหม่) — modal เดียว (`.modal` เดิม, หยุดเวลา, focus trap, Esc/backdrop, reduce-motion, TH/EN ผ่าน `t()`): กลุ่ม AUDIO (4 สไลเดอร์ + mute + ปุ่ม TEST SOUND เดิม), GAMEPLAY (ภาษา, reduce motion, auto lights, replay tutorial), DATA (export/import, reset settings โดยไม่ลบเซฟ); ส่วน DISPLAY/ACCESSIBILITY ใส่ใน S55–S56
- `src/ui/shell.js`: ปุ่ม gear `data-action="open-settings"` บน topbar (aria-label/title) → เปิด modal; ปุ่มใน title panel เปิด modal เดียวกัน
- LIFE ▸ SYSTEM SETTINGS คงอยู่และ sync ค่าเดียวกัน (สไลเดอร์ 4 ตัว + ทดสอบเสียง) — ถ้าเลือกทาง B/C ในคำถามข้อ 3 ให้ปรับตามนั้น
- `src/main.js`: โหลด prefs ก่อน title/boot, actions `open-settings`/`reset-settings`/`set-lang`/`toggle-mute` ใช้ร่วมกันทุกทาง, `confirmNewGame`/`importSaveText` ใช้ prefs เป็นตัวตั้ง (prefs เครื่องชนะค่าที่มากับไฟล์เฉพาะ device; run settings มาจากไฟล์)
- `sw.js` PRECACHE + `scripts/check.mjs` + tests `tests/settingsPrefs.test.mjs` + QA ใหม่ `scripts/qa/run-settings.mjs` (`qa:settings`); อัปเดต `qa:title`, `qa:mixer`, `qa:mixer-popover`, `qa:s15f`, `qa:audio-unlock` ตาม selector ใหม่ (เจ้าของอนุมัติแก้ QA เดิมแล้ว)

**DoD:** `npm test` / `check` / `sim` / `sim:s16` ผ่าน (sim เลขเดิม), `qa:settings` ผ่านครบ (เปิดจาก title + ในเกม, ทุก control มีผลจริง, prefs/save ตรงกัน, reload/New Game/import/reset, layout 1024×640 / 1280×800 / 1440×900 / 1920×1080, focus/Esc), QA เดิมที่แตะไม่พัง, ภาพ `.qa/s54-*.png` ตรวจด้วยตา

**ข้อจำกัดที่ต้องรายงาน:** agent ฟังเสียงเองไม่ได้ (วัดค่า + เจ้าของฟัง), Electron รันในเครื่อง agent อาจไม่ได้ (ถ้ารันไม่ได้ให้รายงานว่าทดสอบเฉพาะ web)

---

### S55 — Settings Phase 2: Display / ขนาดหน้าจอ

**ต้องรอคำตอบข้อ 4 ด้านล่าง (แนะนำ A)**

**ขอบเขต:**
- **Web:** ปุ่มเต็มจอ (Fullscreen API — ซ่อนถ้าไม่รองรับ), คำใบ้ zoom ของเบราว์เซอร์; QA responsive เพิ่ม **1024×640** (ต่ำสุดของ Electron) + 1366×768
- **Electron (`desktop/src/main.cjs` + `preload.cjs`):** จำ window bounds/maximized/fullscreen/zoom ลง `<userData>/window-state.json` (zero-dep), ตรวจ bounds กับ `screen.getAllDisplays()` ก่อนใช้, IPC `settings:getDisplay` / `settings:applyDisplay`, UI scale ผ่าน `setZoomFactor` 100–150% (จำกัดเฉพาะ Electron ถ้าเว็บทำแล้ว layout พัง), F11 เดิมยังทำงาน
- `desktop/test/*.test.cjs` + `npm run smoke` (ถ้ารัน Electron ได้); `qa:layout` เพิ่ม 1024×640; ตรวจ Canvas/กราฟ/pointer หลัง zoom

**DoD:** layout docOK ทุกขนาดรวม 1024×640, `qa:settings` ส่วน display ผ่าน, smoke `ok:true` (หรือรายงานว่าเครื่อง agent รันไม่ได้), `SAVE_VERSION` คง 1, sim คงเดิม

**ความเสี่ยง (ตาม `SETTINGS_PLAN.md` §7):** `css zoom`/`setZoomFactor` กระทบ breakpoint 1180/1360/1800 → ถ้าพบ overflow ให้ทำ zoom เฉพาะ Electron และรายงาน

---

### S56 — Settings Phase 4: Accessibility & controls

**ต้องรอคำตอบข้อ 5 ด้านล่าง (เลือกได้หลายข้อ)**

**ขอบเขต (แล้วแต่เจ้าของเลือก):**
- **Reduce flashes:** ลด/ปิด lightning flash, crisis flash, toast/modal backdrop flash (เคารพทั้ง OS reduce-motion และสวิตช์ในเกม)
- **High contrast / colorblind-safe accent:** token ชุด contrast สูง (ไม่แตะชื่อ token เดิมใน `styles/tokens.css`)
- **Text size S/M/L:** ผ่าน token/scale กลาง — ต้องตรวจ layout 1024×640–1920×1080 ไม่ล้น
- **Controls reference:** หน้ารวมคีย์ลัด (`1–6`, `Space`, `Esc`, `M` mute ฯลฯ) + ปุ่มเกมแพดใน modal (เป็นเอกสารในเกม ไม่ใช่ overlay)
- **Reset settings / Reset run** แยกกันชัดเจน + confirm modal เดิม
- ทุกอย่างมี test/QA + ภาพ `.qa/s56-*.png`

**DoD:** แต่ละข้อมี test + QA, `qa:layout` ผ่านทุกขนาด (รวม 1024×640), reduce-motion/flash ไม่ทำ layout กระโดด, sim คงเดิม

---

### S57 — Audio polish รอบ 2 (เล็ก — ต่อจาก `SETTINGS_PLAN.md` Phase 3)

**ไม่ต้องรอคำตอบ (ทำได้เลยหลัง S54 หรือแทรกก่อนก็ได้):**
- คีย์ลัด `M` = mute (ไม่ทำงานขณะพิมพ์ใน input/textarea/contenteditable), แสดงใน Controls hint / modal; sync กับปุ่ม mute ทุกที่
- (ถ้าเจ้าของต้องการหลังฟังจริง) ปรับสมดุลค่าเริ่มต้น music/ambience/SFX ตามที่เจ้าของบอก — ค่า default เดิม master 0.7, category 1.0; ถ้าเปลี่ยนต้องอัปเดต `qa:mixer`/`qa:mixer-popover` และรายงานว่าเป็นค่าตั้งใจ
- (ทางเลือก) sound caption/subtitle สั้น ๆ สำหรับเหตุการณ์สำคัญ (ฟ้าร้อง/ไซเรน/ผู้บุกรุก) ในกรอบ accessibility

**DoD:** `qa:s15g` / `qa:unlock` / `qa:mixer` / `qa:mixer-popover` ผ่านครบ, test ปุ่ม M ใหม่, `errors: []`

---

## 2. งานที่ต้องให้เจ้าของตัดสินใจหรือใช้ทรัพยากรภายนอก

### S58 — เนื้อหาเชิงลึกสำหรับ Day 10–90 (ถ้าต้องการ — ใหญ่กว่า S53–S57)

**ข้อควรรู้:** การเพิ่มเหตุการณ์/ผลลัพธ์ที่มีผลต่อ state จะทำให้เลข `npm run sim` / `sim:s16` เปลี่ยน — ต้องทำ balance probe ใหม่และยอมรับ baseline ใหม่โดยเจ้าของ (ไม่ใช่ความผิดพลาด)
- **S58a (ไม่กระทบ sim):** ความหลากหลายด้านเรื่องเล่า/บรรยากาศ — archive/บันทึกในเกมเพิ่ม, คำพูดตัวละคร/ผู้มาเยือนหลายแบบ, ข้อความ victory/defeat หลายสำนวน, เว็บ easter egg เพิ่ม (เช่น night eggs ใน CAM-01)
- **S58b (กระทบ sim — ต้องมี balance probe):** Crisis/Outpost event เพิ่ม, ทางเลือก DECISION MATRIX ที่มีผลต่างกันจริง, เงื่อนไข victory/defeat เสริม, เป้าหมาย Day 27 challenge ที่มีอยู่แล้วต่อยอด
- (ไม่แนะนำตอนนี้) WebGL backdrop — ยังไม่จำเป็น, Canvas 2D พอ

### Steam M4 → M5 — ภายนอก (agent ทำแทนไม่ได้ทั้งหมด)

| งาน | ใครทำ | สถานะ/ต้องทำ |
|---|---|---|
| สมัคร Steamworks + จ่าย Steam Direct 100 USD + tax/bank | เจ้าของ | ยังไม่เริ่ม (มีคู่มือ `docs/steam/STEAMWORKS_ONBOARDING_TH.md`) |
| ตรวจ AGPL-3.0 / สัญญากับทนาย | เจ้าของ | ยังไม่เริ่ม — สำคัญที่สุดก่อนขาย |
| อัปโหลด build ผ่าน SteamPipe + Build Review | เจ้าของ (มี template + `desktop/` packaging แล้ว) | ต้องมี App ID/Depot ID — ทดสอบติดตั้ง NSIS บนเครื่องนี้ผ่านแล้ว |
| Trailer 60–90 วิ (OBS/ffmpeg) | เจ้าของ/ทีม | ยังไม่มีวิดีโอ — มี storyboard ใน `docs/steam/STEAM_PLAN.md` |
| ข้อความร้าน/ราคา/EA-vs-1.0/AI disclosure | เจ้าของอนุมัติ | agent ร่างไว้ใน `docs/steam/store/STORE_PAGE.md` แล้ว รอเจ้าของเซ็น |
| ภาพร้าน capsule/logo/icon/screenshot | agent เตรียม SVG/สคริปต์ได้ | มี źródกลาง `docs/steam/store/svg/` + `scripts/qa/shots.mjs` |

---

## 3. ลำดับที่แนะนำ

| รอบ | เฟส | ต้องรอคำตอบ? | ขนาด | ผลลัพธ์ |
|---|---|---|---|---|
| 1 | **S53** เก็บ QA ให้เขียว | ไม่ | เล็ก | ทุก QA ผ่านจริงบน HEAD — baseline น่าเชื่อถือก่อนแก้ UI ใหญ่ |
| 2 | **S54** Settings modal + prefs กลาง | ข้อ 2–3 | กลาง | หน้าตั้งค่ากลางจาก topbar/title, ค่าเครื่องไม่หายข้ามเซฟ/New Game |
| 3 | **S55** จอ/Fullscreen/Electron zoom | ข้อ 4 | กลาง | เล่นเต็มจอ/ปรับขนาดได้, จำขนาดหน้าต่างบนเดสก์ท็อป |
| 4 | **S56** Accessibility/controls | ข้อ 5 | กลาง | reduce flashes / contrast / text size / controls reference |
| 5 | **S57** Audio polish (M = mute ฯลฯ) | ไม่ | เล็ก | shortcut + ปรับตามที่เจ้าของฟัง |
| 6 | **S58** เนื้อหาเชิงลึก | ข้อ 6 | ใหญ่ | เล่นซ้ำได้หลากหลายขึ้น (ถ้าต้องการ) |
| คู่ขนาน | Steam M4/M5 | เจ้าของ/ภายนอก | — | เปิด Steamworks, ตรวจกฎหมาย, trailer, ข้อความร้าน |

> ถ้าเจ้าของไม่ตอบรายละเอียด ให้ใช้ตัวเลือกที่แนะนำ (A) ของทุกข้อได้เลย — S54 ทำต่อได้ทันทีหลัง S53

---

## 4. คำถามให้เจ้าของตอบ (ตอบสั้น ๆ ได้ เช่น "1 โอเค, 2A, 3A, 4A, 5 …")

1. **ลำดับ:** เริ่มจาก S53 (เก็บ QA ให้เขียว) → S54 → S55 → S56 → S57 ตามตาราง ข้างบนไหม? (หรืออยากข้ามไป S54 เลย / อยากทำ S58 เนื้อหาก่อน)
2. **การเก็บค่าตั้งค่า (S54):** A) global prefs `sovereign-origin-os.prefs.v1` + mirror ลง `save.settings` (แนะนำ — ค่าเสียง/ภาษา/motion ติดเครื่อง ข้าม New Game/import) / B) คงใน `save.settings` ที่เดียว
3. **UI ตั้งค่า (S54):** A) modal SETTINGS เดียว + ปุ่ม gear บน topbar (แนะนำ; LIFE ▸ SYSTEM SETTINGS ยังเหลือสไลเดอร์ทดสอบเสียงได้) / B) คง UI เดิมทุกอย่าง + เพิ่มปุ่มเปิด modal ทางเข้าที่สอง / C) ย้ายสไลเดอร์เสียงไป modal อย่างเดียว (LIFE เหลือปุ่มทดสอบเสียง)
4. **ขนาดหน้าจอ (S55):** A) fullscreen + Electron zoom/จำขนาดหน้าต่าง + QA 1024×640/DPI (แนะนำ) / B) fullscreen + responsive เท่านั้น / C) A + mobile layout
5. **Accessibility (S56 — เลือกได้หลายข้อ):** reduce flashes / high contrast (colorblind-safe) / text size S–M–L / controls reference (คีย์ลัด+เกมแพด) / reset settings แยกจาก reset run — หรือ "เอาทั้งหมด"
6. **เนื้อหาเชิงลึก (S58) และเสียง:** อยากให้ทำ S58 เลยไหม (a เล่าเรื่องไม่กระทบ sim / b gameplay ต้อง rebalance) — และหลังได้ยินเสียงแล้วมีช่องไหน (ดนตรี/บรรยากาศ/เอ็ฟเฟ็กต์/โดยรวม) ที่อยากปรับระดับอีกไหม?
7. **Steam:** ช่วงนี้เจ้าของจะเริ่ม Steamworks (สมัคร/จ่าย/ทนาย) เอง หรือให้ agent เตรียมเอกสาร/asset ฝั่งที่ทำได้ก่อน (trailer storyboard, รูปครบชุด, ตรวจ store copy)?
