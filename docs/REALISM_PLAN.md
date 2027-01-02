# แผน Realism Pass — OUTPOST 90 (S69–S77 · 2026-12-28)

> โจทย์เจ้าของ 2026-12-28: **"พัฒนาต่อไปเรื่อย ๆ วางแผนพัฒนาต่อเร็ว ยกระดับเกมนี้ให้สมจริงกว่านี้ — เรื่องนำเข้า Steam ทีหลัง"**
> เอกสารนี้ตอบ 2 คำถาม: (0) มาตรฐานของระบบ ณ `86847c1` ผ่านหรือยัง (1) ทำอะไรต่ออย่างไรให้ "สมจริงขึ้น" เร็วที่สุด
> กฎเหล็กเดิมใช้ทุกเฟส: vanilla ES Modules / 0 dependency / ไม่มีภาพ raster ในเกม (**ข้อยกเว้นเดียวที่เจ้าของอนุมัติ 2027-01-02: `assets/art/house.png` — บ้าน 3D ตัวจริงจากโปรเจกต์ Sovereign, งาน P4I**; `check.mjs` `RASTER_ALLOW` ยอมไฟล์เดียว) / `SAVE_VERSION` คง 1 / ทุกเฟส `npm test` + `check` + `sim` + `sim:s16` + QA `errors: []` + commit + push + Pages เขียว
> เอกสารที่เกี่ยว: `docs/NEXT_PLAN.md` (S53–S58 — S53/S54 ทำแล้ว, S55–S57 ย้ายมาเป็น S76, S58a รวมเข้า S74, S58b รวมเข้า S70/S71), `docs/ATMOSPHERE_PLAN.md` (ทำถึง Phase 3), `docs/STEAM_LAUNCH_CHECKLIST.md` (ข้ามไว้ก่อน)

---

## 0. คำตอบสั้น: "มาตรฐานของระบบผมถือว่าผ่านยัง?"

**มาตรฐานคุณภาพระบบ/วิศวกรรม (ระบบนิ่ง ตรวจซ้ำได้ ไม่พัง) = ผ่านแล้ว** — แต่ **มาตรฐาน "เกมสมจริง + ขายได้" ยังไม่ผ่าน 100%** เหลือ 6 ช่องหลัก (ตารางขวา) ซึ่งทั้งหมดอยู่ในแผน S69–S77 ด้านล่าง

| ✅ ผ่านแล้ว (หลักฐานจริง ณ `86847c1`) | 🔴 ยังไม่ผ่าน (ช่องที่ต้องปิด) |
|---|---|
| ความเสถียร: tests **570/570** · check **971/971** · `sim`/`sim:s16`/`sim:life` PASS · QA ~30 ชุด `errors: []` · Pages deploy อัตโนมัติเขียวทุกรอบ | **ความสมจริงของโลกเกม:** ฤดูกาลยังกระทบแค่เสียง/พยากรณ์ — ยังไม่กระทบพลังงาน/น้ำ/อาหารจริง (S70) |
| เล่นจบได้จริง: 90 วัน ชนะ/แพ้ครบ, Endless, 20 achievements, save import/export, offline PWA, TH/EN เต็มระบบ | **แสง/เวลาบนหน้าจอ:** Shell ยังสว่างเท่ากันทุกช่วงเวลา ไม่ตามนาฬิกาเกม (S69) |
| ตรวจเกมยาวจริง: S44 longrun Day-60 พบ+แก้บั๊กจริง, สมดุล 4 สาย (idle/steward/farmer/careless) มีตัวเลขกำกับ | **ผู้คนยังเป็น "ตาราง":** ผู้มาเยือน/เคาะประตูไม่รู้เรื่องอากาศ/ฤดู/ความจำเต็มรูปแบบ (S71) |
| เสียง: เจ้าของยืนยัน "ได้ยินเสียงแล้ว" (S52) + 13 ตัวอย่างจริง CC0 + มิกเซอร์ 4 ช่อง + วัด GainNode จริงทุกเฟส | **เสียงเชิงพื้นที่:** ยังไม่มี reverb/pan ต่อฉาก, ไฟดับยังไม่ "ตายพร้อมกัน" แบบเครื่องใช้ไฟจริง (S72) |
| จอ: 1440×900 ไม่ล้น + 1280 + 1920 ตรวจทุกเฟส, reduce-motion ทุกชั้น, CAM-01 isometric 2.5D | **ประสิทธิภาพยังไม่มีตัวเลข:** ยังไม่เคยวัด rAF p95 / memory soak / cold boot (S75) |
| กระบวนการทีม: agent คนใหม่ clone ต่อได้ทันที (AGENTS.md + QUEUE + STATUS + DEVLOG + 73 scripts) | **จอ/Accessibility ชุดเต็ม:** fullscreen/จำขนาดหน้าต่าง, text size, high contrast, reduce flashes ยังไม่เริ่ม (S76 = S55/S56 เดิม) |

> ข้อจำกัดที่ต้องพูดตรง ๆ: agent **ฟัง/เห็น/รู้สึกไม่ได้** — ทุกเฟสจึงพิสูจน์ด้วยตัวเลข (GainNode, AnalyserNode, DOM, ภาพ `.qa/*.png` ให้เจ้าของตรวจตา) และความ "สมจริง" ขั้นสุดท้ายต้องมีเจ้าของฟัง/ดูยืนยัน

---

## 1. เสาความสมจริง 5 เสา (อิงโค้ดที่มีอยู่จริง — ไม่สร้างระบบใหม่ทั้งก้อน)

1. **เวลา/ฤดูมีผลกับทุกอย่างบนจอ** — เกมมี `periodOf()` (dawn/day/dusk/night), `seasonForDay()` (6 ฤดู), `weatherAt()`, auto-lights อยู่แล้ว → ต้องมองเห็นได้ที่ Shell/การ์ด/เสียง/CAM พร้อมกัน
2. **ฟิสิกส์บ้านเดิมเข้มขึ้น** — แบต/ตู้แช่/น้ำ/ดินมีอยู่แล้ว → ให้ฤดูกาลและอุณหภูมิแวดล้อมดันตัวเลขจริง + UI บอก "ทำไม" ด้วย `rationale.js` เดิม
3. **ผู้คนเป็นคน** — มี persona/intent/trust/log อยู่แล้ว → ให้พวกเขารู้เรื่องฝน ฤดู ความจำ และเวลา
4. **เสียงอธิบายพื้นที่** — มี bus music/ambience/sfx + room send แล้ว → ต่อยอดเป็น reverb/pan ต่อฉาก + เครื่องใช้ไฟตายพร้อมกันตอนไฟดับ
5. **ผลลัพธ์มองเห็น** — spoilage/ซ่อม/stress มี state จริง → ให้เห็นเป็นภาพ/รายการ ไม่ใช่แค่ตัวเลข

---

## 2. เฟส S69–S77 (รอบละ 1 ก้อน, เรียงตามลำดับทำจริง)

| เฟส | ขอบเขตหลัก | ไฟล์หลัก | กระทบ sim? |
|---|---|---|---|
| **S69** ✅ ส่งแล้ว 2026-12-28 (commit `feat(s69)`) — แสง/เวลาจริง | `html[data-day-part][data-season]` บน `<html>` จาก `periodOf`/`seasonForDay` ทุกเฟรมที่ key เปลี่ยน; CSS vars: tint กระจก/scanline/vignette/ความสว่าง panel + สีเรืองไฟ topbar ตามช่วงเวลา; ฤดูเปลี่ยนโทน accent เล็กน้อย (monsoon อมฟ้า, heat_wave อมอำพัน); ไฟอัตโนมัติเดิม (`autoLights`) sync กับ data-day-part; reduce-motion = เปลี่ยนแบบ crossfade สั้น ไม่มี animation วน | `styles/holo.css`/`tokens.css`, `src/main.js` (set attribute), `src/ui/shell.js` | ❌ อ่านอย่างเดียว |
| **S70** ฤดูกาลกระทบระบบ | ใน `simulation.js`: solar curve คูณตามฤดู (monsoon 0.8 / storm_season 0.75 / heat_wave 1.05), load ตู้แช่ + ambient temp ฤดู, ฝนสะสมน้ำปลูก, ดินแห้งเร็วขึ้นตอน heat; **ตัวคูณทุกตัวต้องมีค่า default ให้ baseline เดิมเมื่อตั้งที่ 1.0** + QA `qa:season-sim` ตาราง before/after 4 สาย; ท้ายเฟสส่งตารางเปรียบเทียบให้เจ้าของตรวจ (ยอมรับ baseline ใหม่หรือสั่งปรับคูณชดเชย) | `src/simulation.js`, `src/ui/*` (rationale), `scripts/balance-sim.mjs` | ⚠️ มี — ต้อง balance probe + ผู้เจ้าของตรวจตัวเลขท้ายเฟส |
| **S71** ผู้คนสมจริง | ผู้มาเยือน/เคาะประตู: เลื่อน/ยกเลิกตามพายุ-ฝนหนัก (`weatherAt`), เสียงเคาะต่างกันตอนฝน (เปียก/เบา), บทพูดอ้างอิง `visitorMemory` + อากาศ + ฤดู (คัดจาก pool ต่อบริบท), เวลามาเยือนต่างกันตาม persona; **ไม่เปลี่ยนผล choice/exchange rate** (อ่านอย่างเดียว → ไม่กระทบ sim) | `src/visitors.js`, `src/homeEvents.js`, `src/originStory.js`, `src/audio.js` | 🟡 ส่วนที่เหลือทำแล้ว 2026-12-29 (persona timing + ฝนเลื่อน/ยกเลิก + `s71TimeFx` neutral + `qa:s71-time` 8/8) — รอเจ้าของตรวจ balance probe ก่อนปิดเฟส | ✅ ส่งแล้ว 2026-12-29 (S71 + S71b — timing reason บนการ์ดผู้มาเยือน/เคาะ/CAM ticker; `qa:s71b` 9/9, tests 622, check 1055) |
| **S72** เสียงเชิงพื้นที่/วัสดุ | reverb send ต่างกันต่อฉากชีวิต (KITCHEN/GARDEN/ในบ้าน), pan ตาม CAM event จริง (`camEventPoint`), ไฟดับ = ฮัม+พัดลม+คอมพิวเตอร์ "ตายพร้อมกัน" มี decay 0.3 s + เสียง relay clunk สุดท้าย, เสียงคลิกรีเลย์ 2–3 วัสดุสลับ (กันความซ้ำจำเจ), วัดด้วย `qa:spatial` (gain/pan/reverb จริง) | `src/audio.js`, `src/main.js` | ✅ ส่งแล้ว 2026-12-29 (เสียงล้วน) |
| **S73** CAM-01 สมจริงขึ้น | กลางคืน = IR mode (ขาวดำ-เขียว + IR hotspot บนคน), ฝน = หยดน้ำบนเลนส์ + blur ขอบ, clip ระหว่าง incident = แถบบีบอัด/banding + timestamp OSD วินาทีจริง, ความสั่นกล้องตามลม (ใช้ `windGain` เดิม); Canvas 2D ล้วน ไม่มี raster | `src/ui/camIso.js`, `src/ui/charts.js` | ✅ ส่งแล้ว 2026-12-29 |
| **S74** ผลลัพธ์ที่มองเห็น (+S58a) | รายการอาหารเน่าจริงต่อรายการ, ตู้แช่ละลาย = กราฟอุณหภูมิ + สถานะ "กำลังละลาย", ซ่อมมี progress/เวลาที่เหลือ, stress สูง = สัญญาณบนการ์ด operator (สั่น/กระพริบตาม reduce-motion), epilogue ชนะ/แพ้ 3–4 สำนวนสุ่ม + อ้างสถิติรันจริง | `src/ui/farm.js`, `src/ui/lifeOps.js`, `src/originStory.js`, i18n | ❌ อ่าน state เดิม |
| **S75** ประสิทธิภาพ/เสถียรภาพ — ✅ ส่งแล้ว 2026-12-31 (`30e0b58` + `996b09a`) | `qa:perf` (`scripts/qa/run-s75.mjs`) **10/10**: cold boot **663 ms** (< 2 s) · rAF p95/p99 @4x = command 50/50 · farm 33/33 (max 67) · warroom 50/83 · life 33/33 ms · soak 30 นาที 180 samples heap 24.3→22.0 MB (−10%) · FF 90 วัน 608→128202 `errors: []` · `SAVE_VERSION 1`; before (`30e0b58`) 8/10 (boot 2553 ms, farm 200/233) — แก้วิธีวัด 4 จุด (boot ไม่นับ sleep, รอ SW ready, mirror `data-reduce-motion`, retry window ≥30 frames) ไม่พบ hotspot ในเกม จึงไม่แตะ `src/`/`SAVE_VERSION 1`/save keys/SW cache | `scripts/qa/run-s75.mjs`, `package.json` (`qa:perf`) | ❌ อ่านอย่างเดียว |
| **S76** จอ + Accessibility (ปิด S55/S56 เดิม) | fullscreen API + จำขนาด/zoom บน Electron (`desktop/`), text size S/M/L (CSS var `--ui-scale`), high-contrast mode, reduce flashes (ปิด crisis scanline/กระพริบ), controls reference modal (คีย์ลัด+เกมแพด), reset settings แยกจาก reset run; QA ขยาย `qa:settings` | `src/ui/settings.js`, `src/settingsPrefs.js`, `styles/*`, `desktop/*` | ❌ (prefs ใหม่ไม่แตะ save) |
| **S77** 10 นาทีแรก + EN pass | title → prologue → tutorial → Incident Zero ไหลต่อเนื่อง + สอนระบบใหม่ของ S69–S70 (ฤดู/แสง), ตรวจ EN ทั้งเกม (Thai-leak scan + ภาพ EN ทุกแท็บ), เก็บภาพ `.qa/s77-*` ให้เจ้าของตรวจตา | `src/ui/bootIntro.js`, `src/ui/title.js`, `src/incidentZero.js`, i18n | ❌ |

### Hybrid Event + CAM Plan P0–P5 (โจทย์เจ้าของ 2026-12-31)

> แยกงานเหตุการณ์/เรื่องเล่า (P0 → P1 → P2) จากงาน CAM-01 (P3 → P4 → P5) คนละคอมมิต; ทุกเฟสยังคงกฎเหล็กเดิม (vanilla, 0 dependency, Canvas 2D ล้วน, `SAVE_VERSION 1`, ฟิลด์ใหม่ optional/hydrate default, ไม่ซ้อนป็อปอัป, ทุกเฟรม < 6 ms, QA `errors: []` + ภาพตรวจตา)

| เฟส | สถานะ | ขอบเขต / หลักฐาน |
|---|---|---|
| **P0** | ✅ ส่งแล้ว 2026-12-31 (`b280908`) | `src/storyState.js` (pure, Node-safe, import แค่ `./util.js`): `defaultStoryState`/`hydrateStory` (optional `state.story` — flags{}, evidenceLog[], gateStyle{counts,tone}; cap flags 96 · evidence 40 · params 8; ซ่อมเซฟเก่าได้) + `getFlag/setFlag/unsetFlag/hasFlag/flagCount/bumpFlag` · `addEvidence/evidenceOf/hasEvidence/getEvidence` · `gateTone/gateStyleOf/recordGateChoice`; `state.js` createInitialState + hydrateState ต่อสาย, `sw.js` precache, `check.mjs` P0 3 checks, `tests/storyState.test.mjs` 7/7 — tests 635/635 · check 1064/1064 · sim/sim:s16 PASS เลขเดิม (ไม่แตะ `simulation.js`/UI) |
| **P1** | ✅ ส่งแล้ว 2027-01-01 (`b769d88`) | `src/storyBeats.js` (pure) — 14 beat ในกรอบวัน+เวลา (D2–89) ยิงผ่าน alert `STORY:<id>` ฟีดอย่างเดียว ไม่มีป็อปอัป/toast; hook `homeEvents.finishHome` / `visitors.finishVisitor` บันทึก flags + evidenceLog + gateStyle; i18n +31 คีย์ TH/EN; `tests/storyBeats.test.mjs` 13 · `qa:p1` 12/12 `errors: []` (ภาพ `.qa/p1-*.png` ตรวจตาแล้ว) · `sim:story` PASS (20×90d, avg 11.75, distinct 12/14, determinism 2/2, 2833 crises min gap 60m) · tests 648/648 · check 1072/1072 · `sim`/`sim:s16` PASS เลขเดิม — หมายเหตุ: `answered_door`/`quiet_gate` ไม่ยิงใน steward sim (ครอบด้วย unit + real-UI turn-away) ต้องเพิ่มนโยบายผสม/ปิดประตู |
| **P2** | ⛔ รอหลัง P3R | Rotating event pool 24–30 แบบ + pacing/dedup + ผูก flags/evidence; ไม่ซ้อนป็อปอัป; ตรวจ 20–50 seeds + QA (เริ่มได้หลังเจ้าของรับภาพ P3R) |
| **P3** | ❌ เจ้าของไม่รับ (2027-01-01) — เคยส่ง `0a64ea1` | CAM-01 articulated walking rig: `src/ui/camActors.js` (pure Node-safe, zero imports) + `charts.js` ผูก 7 style (`passerby`/`visitor`/`observer`/`intruder`/`thermalSecond`/`worker`/`nightFigure`), stance lock + Hermite swing + two-bone IK + hip bob + idle sway + reduce-motion neutral; `qa:walk` 20/20 (avg 1.83 ms / max 2.25 ms), regression `qa:s73` 16/16 · `qa:cam` 13/13 · `qa:s15c` 24/24 · `qa:s16a` 16/16 · `qa:s16c` 24/24 · tests 628/628 · check 1061/1061 · sim/sim:s16/sim:life PASS — **เหตุที่ไม่รับ:** S47 (`004923e`) ถอดฉาก 3D perspective เดิม (`6cd9635` ตามภาพอ้างอิงเจ้าของ) ออกเป็น isometric และรูปคนในฟีดยังเป็น silhouette สีเข้มเล็ก ~0.07h; QA วัด stance/pixel/perf แต่ไม่ได้วัด "ดูเป็นคนจริง" |
| **P3R** | 🟡 ส่งแล้ว 2027-01-01 (`031842a`) — **รอเจ้าของตรวจภาพ/ตอบรับ** | **คืนฉาก CAM-01 3D perspective + คนเดินสมจริง** ตามภาพอ้างอิงเจ้าของ 2027-01-01 (ภาพเกมก่อน S47 = `6cd9635`): ฉากท้องฟ้า/ภูเขา/ทุ่งนา/บ้านเรือนมีระยะ + vanishing point, ตัวละครอ่านเป็นคนได้ที่ขนาดภาพจริง (เสื้อผ้า/สีผิว/ผม/แสงเงา/ปริมาตร/เงาพื้น), ท่าเดินจริงไม่ไถล; Canvas 2D ล้วน, 0 dependency, < 6 ms/เฟรม; เกณฑ์รับรองด้านล่าง · **ส่งมอบ 2027-01-01 (`031842a`):** `src/ui/camScene.js` ฉาก 3D perspective เดิมก่อน S47 · `charts.js` ฉาก 3D เป็นค่าเริ่มต้น + คนสูง 0.18–0.25h + floodlight กลางคืนสว่างขึ้น · `camActors.js` P3R human painter (วัสดุธรรมชาติ/แสงเงา/เงาพื้น/wave ระดับแก้ม/ชุดผู้บุกรุกมีสีจริง) · `cameraVision.js` `figureRect` ตามความสูงใหม่ · ภาพ `.qa/p3r-*.png` 4 ตัว × 4 เฟส + full 1440×900 + 200% crop (16 ไฟล์ incl. `p3r-visitor-clue`, `p3r-intruder-thermal`) · `qa:walk` 28/28 · tests 648/648 · check 1073/1073 · `qa:s73` 16/16 · `qa:cam` 13/13 · `qa:s15c` 24/24 · `qa:s16a` 16/16 · `qa:s16c` 24/24 · `qa:p1` 12/12 · sim ทุกตัว PASS · **ยังไม่ปิดจนกว่าเจ้าของตอบรับ** |
| **P4** | ⛔ รอหลัง P3R | CAM-01 depth pass — ต่อยอดฉาก 3D perspective ที่คืนใน P3R (Canvas 2D, แยกไฟล์, งบ < 6 ms/เฟรม) + tests/QA |
| **P5** | ⛔ รอหลัง P3R | CAM-01 lighting/signature pass — แสง/เงา/คืน-ฝน เข้ากับ S69/S73 บนฉาก 3D perspective โดยไม่แตะ event semantics + ภาพ `.qa/` ตรวจตา + regression |

**เกณฑ์รับ P3R (เจ้าของตรวจภาพเอง — ห้ามปิดด้วยตัวเลข QA อย่างเดียว):**

1. **ฉาก 3D กลับมาเป็นค่าเริ่มต้น:** CAM-01 ต้องเป็นฉาก 3D perspective ตามภาพอ้างอิงของเจ้าของ (2027-01-01) ซึ่งคือโค้ดก่อน S47 (`6cd9635`) — ท้องฟ้า/ภูเขา/ทุ่งนา/สิ่งปลูกสร้างมีระยะใกล้-ไกลและ vanishing point; คืนเป็นโมดูลแยก (`src/ui/camScene.js` หรือชื่อใกล้เคียง) พร้อมคงฟีเจอร์จริง S69/S73 (เวลา/ฤดู/ฝน/IR/ไฟ) และ event semantics; isometric เดิมเก็บเป็นทางเลือกได้แต่ห้ามเป็นค่าเริ่มต้น
2. **คนเดินสมจริง:** ที่ภาพเต็ม 1440×900 และซูม 200% ต้องอ่านเป็น "คน" ทันที — สัดส่วนหัว-ลำตัว-แขน-ขา, เสื้อผ้า/สีผิว/ผม, แสงเงา/ปริมาตร, เงาบนพื้น, ความสูงตามระยะ perspective (คนระยะกลาง ≥ 18% ของความสูงภาพ ≈ 55 px ที่ภาพสูง 300 px; ปัจจุบันราว 21–40 px), ท่าเดิน heel strike → stance → toe-off + แขนสวนจังหวะ, ไม่ไถล, ไม่ใช่ silhouette สีเดียว
3. **หลักฐานภาพ:** `.qa/p3r-*.png` อย่างน้อย 4 ตัวละคร (ผ่านไป-ผู้มาเยือน-ผู้บุกรุก-คนงาน) × 4 เฟส gait + ภาพเต็มหน้าจอ 1440×900 + crop 2× ให้เจ้าของตรวจ; `qa:walk` ต้องวัด painted pixels เชิงคุณภาพ (ชั้นสี/ความสูง/เงา/สัดส่วน) ไม่ใช่แค่ ink coverage
4. **ประสิทธิภาพ/รีเกรสชัน:** warroom @4x rAF p95 < 6 ms ต่อเฟรม (Canvas 2D), `qa:s73`/`qa:cam`/`qa:s15c`/`qa:s16a`/`qa:s16c` ผ่าน, `SAVE_VERSION 1`, `errors: []`; ตรวจ FPS บนเครื่องจริง/Electron ที่ใช้ GPU ด้วยตาเจ้าของก่อนเริ่ม P4/P5
5. **ห้ามเริ่ม P2/P4/P5 จนกว่าเจ้าของตอบรับภาพ P3R** — ถ้าเจ้าของไม่รับรอบไหน ให้แก้ภาพแล้วส่งใหม่ ไม่ปิดเฟสด้วย tests อย่างเดียว

### หนี้/ข้อเสนอที่เพิ่มเข้าแผนจากข้อวิจารณ์ 2027-01-01

- **P1 visibility + หลักฐาน:** เพิ่มจุดสังเกตให้ alert `STORY:<id>` บนฟีด (ไม่ซ้อนป็อปอัป), หน้า/แผง "แฟ้มหลักฐาน" (`evidenceLog`) + ประวัติ/ความจำผู้มาเยือน + `gateStyle`, ให้ epilogue อ้าง flags/evidence/gateStyle จริง, เพิ่มนโยบายผสม/ปิดประตูใน `sim:story` ให้ `answered_door`/`quiet_gate` ยิงในลูป 90 วัน (P1b — หลัง P3R)
- **ทบทวนสมดุล:** ตรวจ `absent`/`steward` ใน `sim`/`sim:s16` ว่าชนะง่ายเกินไปหรือไม่ (เทียบ farmer/careless) พร้อมเหตุผลเชิงธีม "อยู่รอดไปเพื่อใคร" — ต้องรายงาน before/after ให้เจ้าของอนุมัติก่อนเปลี่ยน baseline
- **ประสิทธิภาพจริง:** ตัวเลข rAF จาก headless (`warroom` p95 50/83 ms) ต้องยืนยันบนเครื่องจริง/Electron GPU ก่อนเพิ่ม P4/P5; ถ้าเกินงบให้แก้ก่อน
- **ปิดหนี้สายตา/เสียง:** ตรวจภาพ `.qa/s71b-*`, `s73-*`, `s74-*` เพิ่ม; เจ้าของยืนยันเสียง S68–S72 ด้วยหูจริง; อัปเดต `README.md` ที่ยังเก่า
- **ก่อน Steam (S8x):** atomic save (`*.tmp` → rename) + `.bak` ย้อนกลับได้, ตรวจ offline 100% (ฟอนต์ใน `desktop/` ครบ), รองรับ Steam Deck 1280×800 + gamepad focus ring, หน้า About/License/Source Offer (AGPL-3.0), Demo Build Day 1–15, hook 10 วินาทีสำหรับ trailer, English native tone pass, human playtest 3–5 คนหลัง P2 และหลัง S77

### Steam (S8x) — ข้ามไว้ก่อนตามคำสั่งเจ้าของ
ทุกอย่างใน `docs/STEAM_LAUNCH_CHECKLIST.md` (113 ช่องเปิด) ติดที่บัญชี Steamworks/ค่าธรรมเนียม/ทนาย/trailer = เจ้าของ/ภายนอก — agent เตรียม asset/เอกสารส่วนที่ทำได้ไปแล้ว (S1–S3b, S14, store copy ร่างไว้) เมื่อเจ้าของพร้อมค่อยเริ่ม M4/M5

---

## 3. ข้อตกลงเริ่มต้น (ไม่ต้องรอคำตอบ — ใช้ค่าเริ่มต้นได้ทันที)

1. **ลำดับ:** S69 → S70 → S71 → S72 → S73 → S74 → S75 → S76 → S77 (เฟสไหนเจอบั๊กจริง ให้แก้เป็น fix commit พร้อม test แล้วไปต่อ)
2. **S70 กระทบ sim:** ออกแบบให้ทุกตัวคูณมีค่า 1.0 = พฤติกรรมเดิม; ท้ายเฟสรายงานตาราง before/after 4 สาย + ให้เจ้าของอนุมัติ baseline ใหม่ (หรือสั่งปรับคูณ) ก่อนปิดเฟส — ไม่ปล่อยผ่านเงียบ ๆ
3. **ไม่แตะ:** `SAVE_VERSION`, save key, SW cache name, ธีมสี tokens เดิม, โครง Shell 4 ส่วน, กฎ 6 แท็บ — ความสมจริงต้องมาจาก layer บนของระบบเดิม
4. **ทุกเฟส** ต้องมี QA วัดค่าจริง + ภาพ `.qa/` ใหม่ที่เจ้าของดูได้ + ผลรวม `errors: []` + push ก่อนจบงาน
5. **ถ้าโควตาใกล้หมดกลางเฟส:** หยุดที่จุดเทสต์ยังเขียว → Handoff ใน `STATUS.md` → push ทันที (กฎเหล็กข้อ 3)
6. **หนี้ QA ที่พบระหว่าง S69 (คิว S69b แทรกก่อน S70):** `qa:holo` ยัง stale 7 ข้อเทียบโค้ดปัจจุบัน (`polish.css` ทับ animation `holo.css`, `why-body` นอกจอที่ 1280/1440/1920, save ไม่ byte-identical ระหว่างทัวร์) และ `qa:s15h` วัด audio floor/click pan ไม่คงที่ 5–7/8 — ต้องเก็บให้เขียวสองรอบติดก่อนเริ่ม S70 เพื่อไม่ให้หนี้ทับถม; บทเรียน S69: QA ของ layer ภาพต้องตรวจ `opacity` + พิกเซลจากภาพจริง ไม่ใช่แค่ computed background (ร่างแรก `#app::after` ชน `crisis.css` opacity 0 → มองไม่เห็น) — **✅ S69b แก้แล้ว 2026-12-28:** `qa:holo` 25/25 · `qa:s15h` 8/8 ×2 · พบบั๊กจริง 1280×800 LIFE clipping และแก้ใน `components.css` (`max-height: 800px`) · บทเรียนเพิ่ม: QA ต้อง isolate จาก random seed (gate `audio.play`) และไม่นับ content ของ `<details>` ปิด/`meta.savedAt` เป็นการเปลี่ยนเกม
