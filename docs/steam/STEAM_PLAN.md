# Steam Commercial Release Plan — Sovereign Origin OS

> เจ้าของแผน: Project Manager (AI) · เริ่ม: 2026-12-18 · สถานะ: **Sprint S2 เสร็จ (commit `feat(s2)`) — ถัดไป S3 Desktop wrapper**
> เอกสารประกอบ: `docs/STEAM_LAUNCH_CHECKLIST.md` (checklist ลงลึกทุกขั้นตอน), `QUEUE.md` (คิวงาน), `STATUS.md` (สถานะล่าสุด)
> เป้าหมาย: นำเกมเว็บ static ที่เสร็จแล้ว (P1–P4 + Minimal Industrial Console UI) ขึ้นขายบน **Steam** แบบเชิงพาณิชย์ โดยคงข้อจำกัดหลักของเกม — vanilla HTML/CSS/JS ES Modules, runtime 0 dependency, ไม่มี build step สำหรับตัวเกม, ไม่มีภาพ raster ในเกม

---

## 1. Positioning & ขอบเขตสินค้า

- **ชื่อชั่วคราว:** Sovereign Origin OS
- **แนว:** Diegetic survival-management simulation (dashboard OS ในเกม) — จัดการพลังงานโซลาร์/แบตเตอรี่, ห้องเย็น, ฟาร์ม/ปศุสัตว์, ระบบแจ้งเตือน/วิกฤต 8 แบบ, AI Node และสุขภาวะผู้ควบคุม ภายใน 90 วัน
- **จุดขาย:** ทุกกราฟ/กล้อง/แผนผังวาดสดจาก state จริง (Canvas/SVG) · ระบบกฎอัตโนมัติที่ผู้เล่นเขียนเอง + preview · วิกฤตที่ต้องตัดสินใจใน WAR-ROOM · TH/EN ครบ · ออฟไลน์ 100%
- **แพลตฟอร์ม:** Windows x64 (Steam) + เว็บเดโมเดิมบน GitHub Pages (live)
- **ภาษา:** ไทย (ค่าเริ่มต้น) + อังกฤษ
- **AGT / DRM:** **DRM-free** (ไม่ใส่ SteamStub/Steam DRM) และ **ไม่ผูก Steamworks SDK เข้ากับโค้ดเกมโดยตรง** ใน v1.0 — ดู §6
- **ราคาเป้าหมาย (เสนอ):** $4.99–$6.99 (ดู §5)

## 2. สถานะปัจจุบัน เทียบกับสิ่งที่ต้องมีก่อนขาย

| ด้าน | สถานะ | หมายเหตุ |
|---|---|---|
| ตัวเกม (6 แท็บ, วิกฤต 8 แบบ, AI, Rule Editor, audio) | ✅ | `npm test` 56/56, `npm run check` 121/121 ที่ baseline `4acc348` |
| Achievements + platform bridge | ✅ S1 | `src/achievements.js` (20 รายการ), `src/platform.js` (`window.SovereignPlatform` v1), toast + การ์ดใน LIFE & OPS |
| Random seed ต่อรอบ | ✅ S1 | `randomSeedInt()` ทุก New Game, แสดง `RUN SEED` + ใน end modal (อากาศ/วิกฤต/สุ่มเหตุการณ์ต่างกันทุกครั้ง) |
| Settings (volume / reduce motion) | ✅ S1 | การ์ด SYSTEM SETTINGS, persist ใน save, `AudioEngine.setVolume`, `data-reduce-motion` |
| เอกสารแผน/ร้านค้า | ✅ S1 | เอกสารนี้ + `docs/STEAM_LAUNCH_CHECKLIST.md` |
| Save export/import | ✅ S2 | `src/saveio.js`: envelope `sovereign-origin-save` v1 + รับ bare save, ตรวจด้วย `hydrateState`/`hydrateAchievements`, ไฟล์เสียไม่แตะ state |
| PWA + CSP | ✅ S2 | `manifest.webmanifest` + SVG icon, `sw.js` cache `sovereign-origin-os-v1` 39 รายการ (stale-while-revalidate), CSP meta 11 directive; ออฟไลน์ reload ได้ |
| Gamepad / Steam Deck | ✅ S2 | `src/gamepad.js` standard mapping: A ยืนยัน · B ถอยกลับ/ปิด modal · START pause · LB/RB สลับแท็บ · D-pad/อนาล็อกโฟกัส (ring `.is-gp-focus`), ทดสอบ 1280×800 |
| About / Privacy / License modal | ✅ S2 | ปุ่ม info บน top bar (`src/ui/about.js`, `src/version.js`): หยุดเวลา, ลิงก์ source/LICENSE/upstream, TH/EN |
| Privacy policy URL สาธารณะ | ⏳ S4 | ทำตอน store page ให้ตรงกับข้อมูลของ wrapper/Steam (ในเกมมีข้อความ privacy ใน About แล้ว) |
| Wrapper เดสก์ท็อป (`.exe`) | ⏳ S3 | ยังไม่มี — แนะนำ Electron |
| Store assets / trailer | ⏳ S4 | capsule/logo/screenshot/trailer ยังไม่มี |
| Steamworks account/depot | ⏳ S4–S5 | ยังไม่เริ่ม |

## 3. Milestones (ลำดับส่งมอบ)

### M0 — Baseline (เสร็จก่อนหน้า)
- P1–P4 + Minimal Industrial Console UI pushed ที่ `origin/main` (baseline `4acc348`)

### M1 — S1: Platform-ready game core ✅ (2026-12-18)
- [x] `src/achievements.js`: 20 achievements, predicate จาก stat/state จริง, global store แยกคีย์ `sovereign-origin-os.achievements.v1` (ไม่ถูกล้างตอน New Game), toast + เสียง
- [x] `src/platform.js`: bridge `window.SovereignPlatform` v1 (`ready`, `unlockAchievement`, `setStat`, `quit`) แบบ no-op บนเว็บ, กัน exception
- [x] seed สุ่มต่อ New Game + แสดงใน LIFE & OPS และ end modal
- [x] settings: `volume` (0–1, ผูก master gain `0.55 × volume`), `reduceMotion` (ปิด animation/transition ผ่าน `html[data-reduce-motion="on"]`)
- [x] `simulate`: นับ `stats.victories` เมื่อชนะ
- [x] i18n TH/EN ครบทุกคีย์ใหม่ + `check.mjs` ตรวจ achievement key ทุกตัว
- [x] tests `tests/achievements.test.mjs`
- **Exit criteria:** `npm test` ผ่าน, `npm run check` ผ่าน, layout 6 แท็บ × 3 ขนาดไม่ล้นจอ, ไม่มี console error

### M2 — S2: Web release polish ✅ (2026-12-18)
- [x] Save export/import: `src/saveio.js` — export envelope `{format:'sovereign-origin-save', formatVersion:1, appVersion, exportedAt, save, achievements}` ดาวน์โหลดเป็น `sovereign-origin-save-0x<SEED>-dayNN.json`; import รับได้ทั้ง envelope และ bare save, validate ผ่าน `hydrateState()`/`hydrateAchievements()`, merge achievements (ไม่ลบของเดิม), ไฟล์ผิดรูปแบบ → toast + state เดิมไม่เปลี่ยน
- [x] PWA: `manifest.webmanifest` (standalone, relative `./`), `assets/icon.svg` (vector), `sw.js` precache 39 รายการใน cache `sovereign-origin-os-v1` + stale-while-revalidate, CSP meta 11 directive (`default-src 'self'` … `worker-src 'self'`), ลงทะเบียน SW เฉพาะ http/https; offline reload ผ่าน SW, request ที่ไม่ถูก cache → 503
- [x] Gamepad API + Steam Deck: `src/gamepad.js` (`readGamepadActions`, `createGamepadNav`) poll ต่อ animation frame — standard mapping A=ยืนยัน, B=ถอยกลับ/ปิด modal, START=pause, LB/RB=สลับแท็บ (วน), D-pad/left stick=เลื่อนโฟกัสแบบทิศทาง (deadzone 0.55, repeat 420/130ms), ring `.is-gp-focus` และ A ครั้งแรกใน modal แค่เลื่อนโฟกัสก่อน; ทดสอบ 1280×800
- [x] About / Data & Privacy / License modal ในเกม: ปุ่ม info บน top bar → `src/ui/about.js` + `src/version.js` (`APP_VERSION` ตรง `package.json`, `SOURCE_URL`, `LICENSE_URL`, `UPSTREAM_URL`), หยุดเวลาเกมขณะเปิด, ลิงก์เปิดแท็บใหม่ `noopener noreferrer`, TH/EN ครบ, พอดี 1440×900 + 1280×800; หน้า privacy สาธารณะย้ายไป M4 ตอน store page
- [x] `STATUS.md` หัวไฟล์ตรงสถานะ + QA harness เข้า repo ที่ `scripts/qa/` (`cdp.mjs` zero-dep CDP driver, `run-layout.mjs`, `run-s1.mjs`, `run-s2.mjs`); artifact (profile/ภาพ/ดาวน์โหลด) อยู่ `.qa/` ซึ่ง gitignore
- **Exit criteria:** `npm test` **80/80** (10 ไฟล์) · `npm run check` **176/176** · `npm run sim` PASS · `scripts/qa/run-s2.mjs` **59/59** · `scripts/qa/run-s1.mjs` **26/26** · layout 6 แท็บ × 1440/1920/1280 `docOK=true`, `errors: []` · offline reload + cache 39 รายการ · CSP violations 0 · export→mutate→import round-trip ผ่าน

### M3 — S3: Desktop wrapper + Steamworks integration ⬜ (ถัดไป)
- [ ] ตัดสินใจ wrapper ครั้งสุดท้าย: **Electron (แนะนำ)** vs Tauri — ดู §4 (เริ่ม skeleton ด้วย Electron ได้ทันที)
- [ ] โครง `desktop/` แยก build script (ไม่แตะ artifact เว็บ), preload สร้าง `window.SovereignPlatform` ก่อน `main.js`
- [ ] Save adapter ไฟล์ JSON (`userData`) + migration จาก `localStorage` เดิม
- [ ] Steamworks: achievements mapping (`ach.*` → API name), stats mapping, Cloud Save (ถ้าเลือกใช้)
- [ ] installer + icon + version info + SteamPipe depot
- **Exit criteria:** build Windows เครื่องสะอาดติดตั้ง/เล่น/ออฟไลน์ผ่าน, achievement ขึ้นใน Steam client

### M4 — S4: Store presence
- [ ] ข้อความร้าน TH/EN, capsule/logo/icon, screenshot 1920×1080 ≥5, trailer 60–90 วิ
- [ ] Privacy policy URL + content survey (รวม AI disclosure) + tag/genre
- [ ] หน้า Coming Soon ≥ 2 สัปดาห์ก่อนขาย

### M5 — S5: Launch
- [ ] Build Review ผ่าน → ตั้งราคา/regional → เปิดขาย (กด Release เอง)
- [ ] Launch announcement, ติดตามรีวิว/bug, hotfix branch พร้อม

## 4. Wrapper Decision (Electron vs Tauri)

| เกณฑ์ | Electron | Tauri |
|---|---|---|
| ความเสี่ยง localStorage/save | ใช้ Chromium เดิม → พฤติกรรมตรงกับเว็บที่สุด | WebView2 ต่างเวอร์ชัน/สถานะ localStorage ตาม Windows |
| Web Audio / Canvas | Chromium ตรงกันทุกเครื่อง | ขึ้นกับ WebView2 runtime |
| ขนาด/แรม | ใหญ่กว่า (~80–120 MB) | เล็กกว่า (~10 MB) |
| Steamworks SDK | ทำได้ผ่าน native module/preload | ทำได้ผ่าน Rust |
| AGPL license รวม | ต้องรวม `LICENSE` Electron + `LICENSES.chromium.html` | ต้องรวม license ของ Tauri/WebView2 |

**คำแนะนำ:** เริ่มด้วย **Electron** เพราะเป็น static game ที่พึ่ง Canvas/WebAudio/DOM และ save ผ่าน `localStorage` — Electron ให้ runtime เดียวกันทุกเครื่อง ลดความเสี่ยง save หาย/หน้าตาเพี้ยน; ยอมรับขนาดไฟล์ที่ใหญ่ขึ้นเพื่อความเสถียรก่อนขาย (ประเมิน Tauri ใหม่หลัง v1.0 ถ้าต้องการลดขนาด)
**Deadline ตัดสินใจ:** ก่อนเริ่ม S3 (หลัง S2 ปิด) — S2 ปิดแล้ว 2026-12-18; เริ่ม S3 ด้วย Electron skeleton ก่อน

## 5. Pricing & Regional Strategy

- **Tier:** เกม Indie simulation ขนาดเล็ก–กลาง; ราคาแนะนำ **$4.99** (launch discount 10–15% ช่วงแรก) หรือ **$6.99** ถ้าใส่ content เพิ่ม (Endless + achievements + daily/seed challenge)
- **Regional:** ใช้ Steam suggested regional pricing เป็นฐาน; ตรวจ Thailand, SEA, Brazil, China, CIS อีกครั้ง — ตั้งราคาให้ไม่ต่ำกว่าขั้นต่ำ regional ของ Valve
- **Discount:** อย่าเกิน 15% ในเดือนแรก; เข้า Steam Next Fest ด้วย demo ก่อน launch
- **Bundle/ soundtrack:** ยังไม่มี soundtrack ขาย (เสียงสังเคราะห์) — พิจารณา "Supporter" เฉพาะเมื่อมี content เพิ่มจริงเท่านั้น

## 6. AGPL-3.0, DRM & Legal Stance

- โค้ดเกมเป็น **AGPL-3.0-only**; ผู้ซื้อได้สิทธิ์ตาม AGPL — รายได้มาจาก "ขายสำเนา/ความสะดวก/ซัพพอร์ต" ไม่ใช่การควบคุมการคัดลอก
- **ไม่ใส่ Steam DRM/SteamStub** และไม่เพิ่มข้อจำกัดซ้อน (AGPL §10/§11 ห้าม additional restrictions)
- **ไม่ผูก Steamworks SDK เข้ากับโค้ดเกมโดยตรงใน v1.0:** ตัวเกม static artifact ต้อง build/รันได้เองจาก source ที่เปิดเผย; การเชื่อม platform ทำผ่าน **`window.SovereignPlatform`** ที่ wrapper เป็นผู้ฉีด
  - ถ้า wrapper จะเรียก Steamworks SDK (achievements/stats/cloud) ให้แยกเป็น process/preload adapter และบันทึกในตาราง ownership/dependency + ปรึกษาทนายก่อนCommercial release
  - ทางเลือกปลอดภัยที่สุด: v1.0 ขาย DRM-free ก่อน แล้วค่อยเปิด Steam integration เสริม (achievements ในเกมยังทำงานได้เองผ่าน localStorage)
- **Source offer:** tag `vX.Y.Z` บน GitHub public ต้องตรงกับ build ที่ขาย; README + About page ต้องมีลิงก์ source + `LICENSE`; ถ้า deploy เว็บPages แก้ต้องอัปเดต source ด้วย (AGPL §13)
- **Privacy:** เกมไม่เก็บ telemetry/บัญชี/ไม่เรียก network; save อยู่ในเครื่องเท่านั้น — ต้องมีหน้า Privacy policy สาธารณะก่อนส่งรีวิว
- **License ของ wrapper:** Electron = MIT + Chromium licenses ต้องแนบในตัวติดตั้ง; ตรวจ asset ที่เพิ่มใหม่ทุกชิ้นว่าเข้ากันได้กับ AGPL

## 7. Platform Bridge Contract (v1)

Wrapper เดสก์ท็อปฉีด object นี้ **ก่อน** `src/main.js` ทำงาน (เช่น `contextBridge.exposeInMainWorld` / `preload`):

```js
window.SovereignPlatform = {
  name: 'steam', // หรือ 'web' / ชื่อ wrapper
  ready(info),               // info = { apiVersion: 1, saveVersion, lang, runSeed } — เรียกครั้งเดียวตอน boot
  unlockAchievement(id),     // id ตรงกับ ACHIEVEMENTS[].id ใน src/achievements.js → คืน true เมื่อรับ
  setStat(key, value),       // optional: mirror progress counters → คืน true เมื่อรับ
  quit(),                    // optional: ให้ wrapper ปิดเกม (Future: ปุ่ม Quit ในเกม)
};
```

- บนเว็บ (`window.SovereignPlatform` ไม่มี) ทุกฟังก์ชันใน `src/platform.js` เป็น no-op — เกมไม่พึ่ง wrapper
- เกม unlock achievement ในเครื่องก่อนเสมอ (localStorage) แล้วจึง mirror ผ่าน bridge; ถ้า wrapper ล้ม เกมไม่พัง
- **Achievement ids (20):** `first_harvest`, `harvests_10`, `victory`, `perfect_victory`, `endless`, `day_7`, `day_30`, `day_60`, `rule_first_fire`, `rule_fires_25`, `custom_rule`, `ai_first_job`, `ai_jobs_5`, `drill_verified`, `compost_first`, `eggs_24`, `crisis_first`, `crisis_10`, `blackout_free_30`, `max_skill`
- เงื่อนไข unlock อยู่ใน predicate ใน `src/achievements.js` — เป็น single source of truth; เวลาเพิ่ม achievement ใหม่ให้เพิ่มในลิสต์ + i18n `ach.<id>.name/.desc` (check.mjs บังคับ)

## 8. Save Data & Compatibility

- Save run อยู่ที่ `localStorage['sovereign-origin-os.save.v1']`, `SAVE_VERSION = 1`, hydrate ซ่อมฟิลด์ใหม่ให้อัตโนมัติ
- Achievements แยกคีย์ `sovereign-origin-os.achievements.v1` (global, รอดจาก New Game)
- Settings ใหม่อยู่ใน `state.settings`: `volume` (0–1, default 0.7), `reduceMotion` (bool, default false) — save เก่าจะถูกเติมค่า default
- **S2 (ทำแล้ว):** export/import JSON (`src/saveio.js`) — envelope `{format:'sovereign-origin-save', formatVersion:1, appVersion, exportedAt, save, achievements}` รับ bare run save ได้ด้วย; ตรวจ/repaired ผ่าน `hydrateState` + `hydrateAchievements`; error code `empty|json|format|formatVersion|newer|invalid`; `mergeAchievements` รวม unlock เก่า+ใหม่ (เก็บ stamp เดิมถ้ามี); ชื่อไฟล์ `sovereign-origin-save-0x<SEED>-dayNN.json`
- **S2 (ทำแล้ว):** PWA — `manifest.webmanifest`, `assets/icon.svg`, `sw.js` (cache `sovereign-origin-os-v1` 39 รายการ, stale-while-revalidate, uncached offline → 503, navigate → `index.html`), CSP meta ใน `index.html` 11 directive (`style-src 'self' 'unsafe-inline'` เพราะ inline style attribute; ไม่มี `unsafe-eval`, ไม่มี external origin)
- **S3:** wrapper ย้าย save เป็นไฟล์ JSON ใน `userData` พร้อม migration จาก `localStorage` (ใช้ `buildExport`/`parseImport` ใน `src/saveio.js` เป็นฐาน) และรองรับ Steam Cloud ภายหลัง

## 9. QA Matrix (ก่อนขายทุก milestone)

| ด้าน | เกณฑ์ผ่าน |
|---|---|
| ความละเอียด | 1280×800, 1440×900, 1920×1080 ทุก 6 แท็บ: `docOK=true`, ไม่ clip, ไม่ overflow, contrast ผ่าน |
| ภาษา | TH (default) + EN ทุกคีย์, `check.mjs` ผ่าน, ไม่มี Thai hardcode นอก i18n |
| Achievements | ปลดล็อกถูกเงื่อนไข, persist ข้าม New Game/รีโหลด, toast ครั้งเดียว, platform bridge ถูกเรียก |
| Seed | New Game ได้ seed ใหม่ทุกครั้ง, แสดงใน LIFE & OPS + modal, รีโหลดได้ seed เดิม |
| Settings | volume เปลี่ยนแล้วมีผลกับ master gain + persist; reduce motion ปิด animation + persist |
| Audio | Mute ชนะ volume, autoplay ต้องมี user gesture, ไม่ throw ใน Node |
| Save | reload ต่อเนื่อง, save เก่า hydrate ได้, corrupt JSON ไม่ crash, export→import round-trip คืน seed/clock/settings/rules, ไฟล์ผิดไม่แตะ state (ผ่าน S2) |
| Controller/Deck | standard gamepad: A ยืนยัน · B ปิด/ถอย · START pause · LB/RB สลับแท็บ · D-pad/อนาล็อกเลื่อน ring, ตัวอักษรอ่านได้ที่ 1280×800 (ผ่าน S2 ด้วย fake pad CDP) |
| Offline | PWA: reload ออฟไลน์จาก SW cache 39 รายการ, uncached → 503, ไม่มี request ออกนอก origin; wrapper: ตรวจใน Electron build (S3) |
| Performance | 60fps บนเครื่องสเปกต่ำสุด (CPU อ่อน), ไม่มี memory leak จาก RAF/interval |

## 10. Marketing Calendar (หลัง M3 เริ่ม)

- **T-8 สัปดาห์:** หน้า Steam Coming Soon + wishlist, ประกาศในคอมมูนิตี้/โซเชียล, โพสต์ devlog
- **T-6:** ปล่อยเว็บเดโมเวอร์ชัน S2 (มี export/import, PWA, เกมแพด) + trailer draft
- **T-4:** Steam Next Fest (demo build = เว็บ/desktop demo), เก็บ feedback + wishlist
- **T-2:** trailer final, press kit, ส่งรีวิว/key ให้ creator เล็ก ๆ
- **T-0:** Launch + launch discount 10–15%, โพสต์ launch announcement, ติดตามรีวิว
- **T+2:** patch แรกจาก feedback, อัปเดต source tag/คู่มือ

## 11. Risks & Mitigations

| ความเสี่ยง | ผลกระทบ | มาตรการ |
|---|---|---|
| AGPL + Steamworks SDK มีข้อสงสัยทางกฎหมาย | สูง | v1.0 DRM-free ไม่ผูก SDK; bridge แยก; ปรึกษาทนายก่อนเพิ่ม integration |
| Save หายเมื่อเปลี่ยน runtime (Electron/Tauri) | สูง | S3 save adapter เป็นไฟล์ + migration; ทดสอบก่อนขาย |
| Store review/Coming Soon ใช้เวลา | กลาง | เริ่ม Steamworks onboarding ตั้งแต่ S3; เผื่อ 6–8 สัปดาห์ |
| เนื้อหา/กราฟิกน้อยสำหรับหน้าร้าน | กลาง | ใช้ screenshot gameplay จริง + trailer ที่เน้นวิกฤต/กล้อง/กราฟ; ทำ capsule ให้ชัด |
| ตัวเกมผูกกับ localStorage ใน WebView | กลาง | เลือก Electron ก่อน; ทดสอบ offline/อัปเดต |
| ขอบเขตบวม (feature creep) | กลาง | S1/S2 จำกัดเฉพาะตามแผน; เพิ่ม content หลัง launch |

## 12. Sprint S1 — Deliverables & Files

- ใหม่: `src/achievements.js`, `src/platform.js`, `tests/achievements.test.mjs`, `docs/steam/STEAM_PLAN.md`
- แก้: `src/util.js` (`randomSeedInt`, `formatSeedInt`), `src/state.js` (`DEFAULT_SETTINGS`, `stats.victories`, hydrate), `src/simulation.js` (นับ victories), `src/audio.js` (`setVolume`, `BASE_GAIN`), `src/main.js` (wire achievements/seed/settings/platform), `src/ui/lifeOps.js` (การ์ด Settings + Achievements), `src/ui/dom.js` (ไอคอน), `src/i18n.js` (คีย์ใหม่ TH/EN), `styles/tokens.css` / `layout.css` / `components.css`, `scripts/check.mjs`, `STATUS.md`, `QUEUE.md`, `DEVLOG.md`

## 13. Sprint S2 — Deliverables & Files

- ใหม่: `src/saveio.js`, `src/gamepad.js`, `src/version.js`, `src/ui/about.js`, `manifest.webmanifest`, `assets/icon.svg`, `sw.js`, `tests/saveio.test.mjs` (7 tests), `tests/gamepad.test.mjs` (8 tests), `scripts/qa/cdp.mjs`, `scripts/qa/run-layout.mjs`, `scripts/qa/run-s1.mjs`, `scripts/qa/run-s2.mjs`
- แก้: `index.html` (manifest link, CSP, theme-color), `src/i18n.js` (`about.*`, `life.settings.*`, `toast.save_*`, `toast.gamepad_connected`, `top.about`), `src/ui/dom.js` (`download`, `upload`), `src/ui/lifeOps.js` (ปุ่ม EXPORT/IMPORT + hidden file input), `src/ui/shell.js` (ปุ่ม About บน top bar), `src/main.js` (export/import, About modal, gamepad poll + focus ring, SW register), `styles/components.css` (`.set-save-row`, `.about*`, `.is-gp-focus`), `scripts/check.mjs` (group 9 PWA/CSP/S2 wiring), `package.json` (`qa:layout`, `qa:s1`, `qa:s2`), `README.md`, `STATUS.md`, `QUEUE.md`, `DEVLOG.md`
- **หลักฐาน:** `npm test` **80/80** · `npm run check` **176/176** · `npm run sim` PASS (idle 5.1d, steward 89.8/90 victory runway 57.0d 0 blackout, farmer 75.6d, careless 2.5d) · `scripts/qa/run-s2.mjs` **59/59** (PWA/CSP/SW 39 cache, About TH/EN + หยุดเวลา + พอดี 1440/1280, export→fresh run→import round-trip, invalid import, fake gamepad A/B/LB/RB/START/D-pad, offline reload + probe 503, CSP violations 0, console errors 0) · `scripts/qa/run-s1.mjs` **26/26** · `scripts/qa/run-layout.mjs` 6 แท็บ × 3 ขนาด `docOK=true`, `errors: []`

**Sprint ถัดไป (เรียงลำดับ):**
1. **S3** Electron wrapper skeleton (`desktop/`) + `preload` ฉีด `window.SovereignPlatform` + save file adapter (`userData`, ใช้ `src/saveio.js`) + Steamworks mapping (ปรึกษาทนายก่อนผูก SDK)
2. **S4** Store assets + trailer + ข้อความร้าน + public privacy policy URL + Coming Soon
3. **S5** Steamworks onboarding / build review / ตั้งราคา / เปิดขาย
