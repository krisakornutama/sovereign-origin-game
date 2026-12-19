# Steam Commercial Release Plan — OUTPOST 90 (Sovereign Origin OS)

> เจ้าของแผน: Project Manager (AI) · เริ่ม: 2026-12-18 · อัปเดต: 2026-12-19 · สถานะ: **Sprint S4 (Cyber Defense Module + Futuristic HUD) เสร็จ (commit `feat(s4)` ถัดจาก `2cac90c`) — ถัดไป S3b (installer/SteamPipe/live SDK — external) → M4 store presence → M5 launch**
> เอกสารประกอบ: `docs/STEAM_LAUNCH_CHECKLIST.md` (checklist ลงลึกทุกขั้นตอน), `QUEUE.md` (คิวงาน), `STATUS.md` (สถานะล่าสุด)
> เป้าหมาย: นำเกมเว็บ static ที่เสร็จแล้ว (P1–P4 + Minimal Industrial Console UI) ขึ้นขายบน **Steam** แบบเชิงพาณิชย์ โดยคงข้อจำกัดหลักของเกม — vanilla HTML/CSS/JS ES Modules, runtime 0 dependency, ไม่มี build step สำหรับตัวเกม, ไม่มีภาพ raster ในเกม

---

## 1. Positioning & ขอบเขตสินค้า

- **ชื่อเกม:** OUTPOST 90 (ยืนยัน 2026-12-20; เดิม Sovereign Origin OS) — **Sovereign Origin OS** ใช้เป็นชื่อระบบปฏิบัติการสมมติในเกม
- **แนว:** Diegetic survival-management simulation (dashboard OS ในเกม) — จัดการพลังงานโซลาร์/แบตเตอรี่, ห้องเย็น, ฟาร์ม/ปศุสัตว์, ระบบแจ้งเตือน/วิกฤต 8 แบบ, AI Node และสุขภาวะผู้ควบคุม ภายใน 90 วัน
- **จุดขาย:** ทุกกราฟ/กล้อง/แผนผังวาดสดจาก state จริง (Canvas/SVG) · ระบบกฎอัตโนมัติที่ผู้เล่นเขียนเอง + preview · วิกฤตที่ต้องตัดสินใจใน WAR-ROOM · **CYBER DEFENSE module ใน WAR-ROOM** — ไปป์ไลน์ป้องกัน HTTP จริง 5 ชั้น (WAF/canonical/parameterization/rate limit/HMAC + replay guard), IDS telemetry จาก corpus จริง, ห้องทดลอง Web Crypto (PBKDF2 + AES-256-GCM) และ command signing ที่ตรวจสอบได้จริง · HUD futuristics cyan · TH/EN ครบ · ออฟไลน์ 100%
- **แพลตฟอร์ม:** Windows x64 (Steam) + เว็บเดโมเดิมบน GitHub Pages (live)
- **ภาษา:** ไทย (ค่าเริ่มต้น) + อังกฤษ
- **AGT / DRM:** **DRM-free** (ไม่ใส่ SteamStub/Steam DRM) และ **ไม่ผูก Steamworks SDK เข้ากับโค้ดเกมโดยตรง** ใน v1.0 — ดู §6
- **ราคาเป้าหมาย (เสนอ):** $4.99–$6.99 (ดู §5)

## 2. สถานะปัจจุบัน เทียบกับสิ่งที่ต้องมีก่อนขาย

| ด้าน | สถานะ | หมายเหตุ |
|---|---|---|
| ตัวเกม (6 แท็บ, วิกฤต 8 แบบ, AI, Rule Editor, audio) | ✅ | `npm test` 123/123 (15 ไฟล์: root 12 ไฟล์ 109 + desktop 3 ไฟล์ 14), `npm run check` 250/250 หลัง Sprint S4 |
| **โมดูลป้องกันไซเบอร์ + HUD futuristics (Sprint S4)** | ✅ S4 | WAR-ROOM sub-view `CYBER DEFENSE` (คง Shell 6 แท็บ): `src/cyber.js` ไปป์ไลน์ 5 ชั้นจริง + IDS 28 แถว + Web Crypto PBKDF2/AES-256-GCM + HMAC command replay guard, `src/ui/cyber.js` + `src/ui/sentinel.js` + `styles/cyber.css`, 상태ใน `state.cyber`, `settings.warView`; `npm run qa:cyber` 130/130 ตรวจ crypto/HMAC ซ้ำด้วย `node:crypto`; ดู §3 Sprint S4 |
| Achievements + platform bridge | ✅ S1 | `src/achievements.js` (20 รายการ), `src/platform.js` (`window.SovereignPlatform` v1), toast + การ์ดใน LIFE & OPS |
| Random seed ต่อรอบ | ✅ S1 | `randomSeedInt()` ทุก New Game, แสดง `RUN SEED` + ใน end modal (อากาศ/วิกฤต/สุ่มเหตุการณ์ต่างกันทุกครั้ง) |
| Settings (volume / reduce motion) | ✅ S1 | การ์ด SYSTEM SETTINGS, persist ใน save, `AudioEngine.setVolume`, `data-reduce-motion` |
| เอกสารแผน/ร้านค้า | ✅ S1 | เอกสารนี้ + `docs/STEAM_LAUNCH_CHECKLIST.md` |
| Save export/import | ✅ S2 | `src/saveio.js`: envelope `sovereign-origin-save` v1 + รับ bare save, ตรวจด้วย `hydrateState`/`hydrateAchievements`, ไฟล์เสียไม่แตะ state |
| PWA + CSP | ✅ S2 | `manifest.webmanifest` + SVG icon, `sw.js` cache `sovereign-origin-os-v1` 39 รายการ (stale-while-revalidate), CSP meta 11 directive; ออฟไลน์ reload ได้ |
| Gamepad / Steam Deck | ✅ S2 | `src/gamepad.js` standard mapping: A ยืนยัน · B ถอยกลับ/ปิด modal · START pause · LB/RB สลับแท็บ · D-pad/อนาล็อกโฟกัส (ring `.is-gp-focus`), ทดสอบ 1280×800 |
| About / Privacy / License modal | ✅ S2 | ปุ่ม info บน top bar (`src/ui/about.js`, `src/version.js`): หยุดเวลา, ลิงก์ source/LICENSE/upstream, TH/EN |
| Privacy policy URL สาธารณะ | ⏳ S4 | ทำตอน store page ให้ตรงกับข้อมูลของ wrapper/Steam (ในเกมมีข้อความ privacy ใน About แล้ว) |
| Wrapper เดสก์ท็อป — skeleton + smoke | ✅ S3a | `desktop/` (Electron `45.8.2` pin, แพ็กเกจแยก, root zero-dep): scheme `app://sovereign-origin/` + hardened window + preload ฉีด `window.SovereignPlatform`/`SovereignStorage`; `npm run smoke` `ok:true` |
| Save adapter ไฟล์ JSON (`userData`) | ✅ S3a | `desktop/src/filestore.cjs`: `<userData>/sovereign-origin-save.json` atomic, allowlist, migration จาก legacy `localStorage`, corrupt → `.corrupt-<ts>`; `defaultStorage()` เลือก shim ก่อน |
| Steamworks mapping (opt-in, ไม่ผูก SDK) | ✅ S3a | `desktop/src/steam.cjs`: 20 ids → `ACH_*`, 8 stats → `STAT_*`, adapter ห่อ `steamworks.js`-style client; เปิดเมื่อ `SOVEREIGN_STEAM_APP_ID` + `steamworks.js` ติดตั้งเอง; ไม่มีใน package.json |
| Steamworks live + Steam Cloud | ⏳ S3b | ต้องมี Steamworks account/App ID + ติดตั้ง SDK + ปรึกษาทนายก่อน; ยังไม่ทดสอบใน Steam client จริง; Cloud ยังไม่ตัดสิน (Auto-Cloud ชี้ `sovereign-origin-save.json`) |
| Wrapper เดสก์ท็อป — installer + icon | 🟡 S3b (packaging ✅ / SteamPipe ⬜) | electron-builder config + build-time `.ico` + metadata + LICENSE/LICENSES.chromium.html ทำแล้ว (`d8a49a9`, portable + NSIS build + packaged smoke ผ่าน); ยังไม่ทดสอบติดตั้งบนเครื่องสะอาด/SteamPipe |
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

### M3 — S3: Desktop wrapper + Steamworks integration — S3a ✅ / S3b ⬜ (S3a 2026-12-18, commit `feat(s3)`)
- [x] ตัดสินใจ wrapper: **Electron** (`45.8.2` pin, devDependency เดียวใน `desktop/package.json` + lockfile; root ยัง zero-dep) — ดู §4
- [x] โครง `desktop/` แยกจาก artifact เว็บ (`src/main.cjs`, `preload.cjs`, `filestore.cjs`, `steam.cjs`, `bridge.cjs`, `protocol.cjs`, `scripts/sync-web.mjs`, `test/`, `README.md`); scheme `app://sovereign-origin/` standard+secure + hardened window (`contextIsolation`, `sandbox`, no `nodeIntegration`, single instance, ลิงก์นอกเปิด browser, จำกัด navigation)
- [x] preload สร้าง `window.SovereignPlatform` (ชื่อ `desktop` เป็นค่าเริ่มต้น) + `window.SovereignStorage` ก่อน `main.js`
- [x] Save adapter ไฟล์ JSON (`<userData>/sovereign-origin-save.json`, atomic tmp+rename, allowlist) + migration จาก `localStorage` เดิม (`save.v1`, `achievements.v1`) + corrupt backup `.corrupt-<ts>`; `src/store.js`/`src/achievements.js` เลือก shim ก่อน
- [x] Steamworks mapping แบบ opt-in: 20 achievement ids → `ACH_*`, 8 stats → `STAT_*`, adapter ห่อ `steamworks.js`-style client; ไม่ประกาศ dependency/ไม่ผูก SDK (v1.0 DRM-free)
- [x] `npm run smoke`: boot Electron จริง (hidden window, temp `userData`), save ผ่าน UI click ลงไฟล์จริง, probe shim/platform, `consoleErrors: []` → `ok:true` ทั้ง dev root และ `desktop/web` ที่ sync แล้ว
- [x] **S3b (packaging, `d8a49a9`)** installer Windows x64 + icon (สร้าง `.ico` จาก `assets/icon.svg` ตอน package, ไม่เก็บ raster ใน repo) + version info + electron-builder config + แนบ `LICENSE`/`LICENSES.chromium.html` — build portable + NSIS จริง, packaged smoke ผ่าน
- [x] **S3b (Phase A, `9ea9659`)** build cache/temp → `E:\SovereignBuild`, ทดสอบติดตั้ง/ถอน NSIS บนเครื่องนี้ (smoke `ok:true packaged:true`, save ไม่ถูกลบ), release manifest (`SHA256SUMS.txt` + `release-manifest.json`), คู่มือ `STEAMWORKS_ONBOARDING_TH.md` + SteamPipe templates/renderer
- [ ] **S3b** ทดสอบติดตั้ง/เล่น/ออฟไลน์บนเครื่องสะอาดแยก (คนละเครื่อง/VM) + อัปโหลด SteamPipe depot + Build Review (ต้องมีบัญชี Steamworks/App ID/Depot ID + `steamcmd`)
- [ ] **S3b** Steamworks live (achievement ขึ้นใน Steam client จริง) + ตัดสินใจ Steam Cloud (Auto-Cloud ชี้ `sovereign-origin-save.json`) — หลังปรึกษาทนาย; v1.0 DRM-free
- **Exit criteria S3a:** `npm test` **98/98** (14 ไฟล์) · `npm run check` **221/221** · `npm run smoke` `ok:true` ×2 · เว็บ regression `run-s2` 59/59, `run-s1` 26/26, layout `errors: []`
- **Exit criteria S3b (ยังไม่ผ่าน):** build Windows เครื่องสะอาดติดตั้ง/เล่น/ออฟไลน์ผ่าน, achievement ขึ้นใน Steam client จริง

### Sprint S4 — Cyber Defense Module + Futuristic HUD ✅ (2026-12-19, commit `feat(s4)` ถัดจาก `2cac90c`)

> หมายเหตุ: "Sprint S4" คือฟีเจอร์ป้องกันไซเบอร์/ภาพลักษณ์ futuristics (คนละอย่างกับ M4 Store Presence) — ทำก่อนเพื่อเพิ่มจุดขายและความแข็งแรงของผลิตภัณฑ์ก่อนออกหน้าร้าน

- [x] `src/cyber.js` (Node-safe, zero-dep): `CYBER_DEFENSES` 5 ชั้น (`waf` 25, `canonical` 20, `param` 20, `rateLimit` 15, `hmac` 20) → `computePosture` 100/A · 75/B · 55/C · 80/B · 85/B · 0/F; `state.cyber` + `hydrateCyber`
- [x] ไปป์ไลน์จริง `processRequest`: parse 400 → rate limit 429 (5/8s) → canonical traversal 403 → WAF signatures 403 (`sqli/xss/cmdi/proto/traversal`) → parameterization neutralize 200 `param_bound` → HMAC command auth 401/200 (`auth_ok|auth_missing|auth_bad_signature|auth_replay|auth_stale`); verdict, layer chain, counters ต่อชั้น, incidents cap 32
- [x] Attack presets 8 (`clean,traversal,sqli,xss,cmdi,proto,forged,burst`) + `runBurst` 12 คำขอ + RESET RATE; honest toggles เปลี่ยนผลจริงทุกชั้น
- [x] IDS telemetry: corpus 28 แถว (14 attack + 14 benign), metrics จากเซนเซอร์จริง (เต็ม TP 14 / FP 2 / FN 0 / TN 12 → P 87.5%, R 100%, F1 93.3%, FPR 14.3%, Acc 92.9%; trap FP `b04`,`b08`), RUN SWEEP บันทึก `lastSweep`
- [x] Web Crypto lab: PBKDF2-HMAC-SHA256 100,000 → AES-256-GCM + AAD, decrypt round-trip, tamper rejection, SHA-256 fingerprint; sanitize storage; QA ตรวจซ้ำด้วย `node:crypto`
- [x] Signed command workflow: SIGN → SEND SIGNED → REPLAY (401 `auth_replay`) / TAMPER (401 `auth_bad_signature`), secret จาก `worldSeed`, skew 60 s, nonce cache 64, persist ข้าม reload
- [x] UI futuristics: `src/ui/cyber.js` bento 5 การ์ด, `src/ui/sentinel.js` Canvas 2D Sentinel Grid, `styles/cyber.css` cyan HUD, tokens `--cyber-*` + theme bridge, WAR-ROOM sub-nav + chip เกรด (`warView` persist), responsive 1280/1440/1920; TH/EN ครบ; no raster
- **Exit criteria:** `npm test` **123/123** · `npm run check` **250/250** · `npm run sim` PASS · `npm run qa:cyber` **130/130** (`errors: []`) · regression `qa:layout` 18/18 `docOK=true`, `qa:s1` 26/26, `qa:s2` 59/59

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
**สถานะการตัดสินใจ:** **เลือก Electron แล้ว (2026-12-18, S3a)** — pin `electron@45.8.2` เป็น devDependency เดียวใน `desktop/package.json` + `desktop/package-lock.json`; root `package.json` ยัง zero-dep; `desktop/web/` และ `desktop/node_modules/` อยู่ใน `.gitignore`; ประเมิน Tauri ใหม่หลัง v1.0 ถ้าต้องการลดขนาด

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
- **S3a (ทำแล้ว):** wrapper = Electron ใน `desktop/` แยกแพ็กเกจ; save เป็นไฟล์ JSON เดียว `<userData>/sovereign-origin-save.json` = `{version:1, updatedAt, values:{[key]: string}}` (Windows: `%APPDATA%\Sovereign Origin OS\sovereign-origin-save.json`), ค่าเป็น string ดิบเหมือน `localStorage` จึงใช้ `hydrateState()`/`saveio` เดิมได้ทั้งหมด; เขียน atomic (tmp + rename); allowlist คีย์ `sovereign-origin-os.*` (≤160); ครั้งแรก (ไม่มีไฟล์/ไฟล์อ่านไม่ได้) ดึง `sovereign-origin-os.save.v1` + `sovereign-origin-os.achievements.v1` จาก legacy `localStorage` (ไฟล์ที่มีอยู่ชนะ); ไฟล์เสียถูก rename เป็น `.corrupt-<timestamp>` แล้วเริ่มใหม่; renderer อ่าน/เขียนผ่าน `window.SovereignStorage` (sync IPC → main เป็นด่านเดียวที่แตะไฟล์)
- **S3b (ยังค้าง):** Steam Cloud (Auto-Cloud ชี้ไฟล์เดียวกัน หรือ explicit `RemoteStorage`) — ตัดสินพร้อมปรึกษาทนาย; ยังไม่ตั้งค่าใน Steamworks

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
| Offline | PWA: reload ออฟไลน์จาก SW cache 39 รายการ, uncached → 503, ไม่มี request ออกนอก origin; wrapper: service worker ถูกข้าม (origin `app:`), เกม boot จากไฟล์ในเครื่อง — `npm run smoke` ยืนยัน boot + save ใน Electron จริง (S3a); ทดสอบ offline เต็มรูปแบบบนเครื่องสะอาดใน S3b |
| Desktop wrapper | `cd desktop && npm test` (14) + `npm run smoke` → `ok:true`, origin `app://sovereign-origin`, platform `desktop`, `consoleErrors: []`, save file parse ได้ `saveVersion:1` (S3a); Steamworks live/Cloud ใน S3b |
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

## 14. Sprint S3a — Deliverables & Files

- ใหม่: `desktop/package.json`, `desktop/package-lock.json`, `desktop/.gitignore`, `desktop/README.md`, `desktop/src/main.cjs`, `desktop/src/preload.cjs`, `desktop/src/filestore.cjs`, `desktop/src/steam.cjs`, `desktop/src/bridge.cjs`, `desktop/src/protocol.cjs`, `desktop/scripts/sync-web.mjs`, `desktop/test/filestore.test.cjs` (6), `desktop/test/steam.test.cjs` (5), `desktop/test/bridge.test.cjs` (3), `tests/desktopStorage.test.mjs` (4)
- แก้: `src/store.js` (`defaultStorage()` เลือก `window.SovereignStorage` ก่อน `localStorage`), `src/achievements.js` (ใช้ `defaultStorage()`), `package.json` (`test` รัน `tests/*.test.mjs` + `desktop/test/*.test.cjs`), `scripts/check.mjs` (REQUIRED + group 10 desktop wrapper, 221 checks), `QUEUE.md` (S3a/S3b, D18–D21, file map, commands, delivery log), `STATUS.md`, `README.md`, `DEVLOG.md`
- **หลักฐาน:** `npm test` **98/98** (14 ไฟล์: root 84 + desktop 14) · `npm run check` **221/221** · `npm run sim` PASS (idle 5.1d, steward 89.8/90 victory runway 57.0d, farmer 75.6d, careless 2.5d) · `desktop`: `npm install` 13 packages, `electron` `v45.8.2`, `npm run smoke` → `SMOKE_RESULT ok:true` (dev root และ `desktop/web` หลัง `npm run sync` 42 ไฟล์; origin `app://sovereign-origin`, platform `desktop`, `platformApi`/`storageApi`/`setOk`/`getOk:"ok"`/`rmOk`, `saveFile.present:true` `saveVersion:1` `relayKeys:5`, `consoleErrors: []`, `platformActive:false`) · เว็บ regression: `run-s2` **59/59** (`errors: []`, CSP violations 0), `run-s1` **26/26** (`errors: []`), `run-layout` `errors: []`
- **ปัญหาที่พบ/แก้ใน Sprint:** URL parser normalize `..`/`%2e%2e` ก่อนถึง handler → ทดสอบ traversal ด้วย `..%2f`/`%2e%2e%2f` (decode แล้วหลุด root ถ้าไม่ตรวจ containment); `createRequire(import.meta.url)` ใน `scripts/check.mjs` อ้าง `scripts/` → ใช้ `join(ROOT, ...)`; Electron binary ดาวน์โหลด lazily ตอนรันครั้งแรก; `console-message` signature ต่างตามเวอร์ชัน Electron → รองรับทั้ง object และ positional; `platform:quit` เป็น async ไม่มี `returnValue`

## 15. Sprint S4 — Deliverables & Files

- ใหม่: `src/cyber.js` (ไปป์ไลน์/IDS/crypto lab/HMAC — Node-safe), `src/ui/cyber.js` (bento 5 การ์ด + `frame`), `src/ui/sentinel.js` (Canvas 2D Sentinel Grid), `styles/cyber.css` (cyan HUD futuristics + responsive), `tests/cyber.test.mjs` (25 tests), `scripts/qa/run-cyber.mjs` (browser QA 130 checks)
- แก้: `src/state.js` (`DEFAULT_SETTINGS.warView='ops'`, `cyber: defaultCyberState()`, hydrate `warView` + `raw.cyber = hydrateCyber(raw.cyber)`), `src/main.js` (actions `set-war-view`, `cyber-toggle`, `cyber-preset`, `cyber-reset-rate`, `cyber-send`, `cyber-burst`, `cyber-sign`, `cyber-send-signed`, `cyber-tamper`, `cyber-replay`, `cyber-run-lab`, `cyber-sweep` + toasts/audio/saveNow), `src/ui/warRoom.js` (sub-nav `opsView`/`cyberView`, `cyberMini`, `frame` routing, `isDaylightClock` import กลับ), `src/ui/charts.js` (`THEME_VARS` เพิ่ม `--cyber-*`), `src/ui/dom.js` (ไอคอน `key`, `terminal`, `radar`), `src/i18n.js` (คีย์ TH/EN `war.view.*`, `war.subnav.cyberMini`, `cyber.*`, `toast.cyber_*`), `styles/tokens.css` (`--cyber-*`), `styles/layout.css` (แท็บ WAR-ROOM 3 แถว + `.war-view`), `index.html` (ลิงก์ `styles/cyber.css`), `sw.js` (PRECACHE 39 → 43), `scripts/check.mjs` (REQUIRED + dynamic families + ส่วน `[11]` S4 wiring → 250 checks), `package.json` (`qa:cyber`), `QUEUE.md` (Sprint S4, D22–D24, file map, delivery log), `STATUS.md`, `DEVLOG.md`, `README.md`, `docs/STEAM_LAUNCH_CHECKLIST.md`, เอกสารนี้ (§15 + Sprint S4 §3)
- **หลักฐาน:** `npm test` **123/123** (12 root 109 + desktop 14) · `npm run check` **250/250** · `npm run sim` PASS · `npm run qa:cyber` **130/130** (`errors: []`; crypto/HMAC ตรวจซ้ำด้วย `node:crypto`; layout 1440×900 / 1280×800 / 1920×1080 ทั้ง TH/EN, `doc` ไม่ล้น, การ์ด 5 ใบใน view, canvas วาดจริง, ไม่มี clipped/overflow; reload คง `warView:cyber`, counters, lab, lastCommand, nonce cache) · regression `qa:layout` 18/18 `docOK=true`, `qa:s1` 26/26, `qa:s2` 59/59
- **ปัญหาที่แก้:** import `isDaylightClock` ขาดใน `warRoom.js` (boot error — smoke จับ); `data-action` ปุ่ม lab ไม่ตรง (`cyber-lab` → `cyber-run-lab`); semantics `skip` vs `na` ของชั้นที่ไม่ถูกประเมิน; burst preset รัน 12 คำขออัตโนมัติและ feed cap 12 แถวล่าสุด; เวลา crypto เป็นทศนิยม; ตรวจ sanitize ของ lab จากรายการคีย์จริง

**Sprint ถัดไป (เรียงลำดับ):**
1. **S3b (external):** installer Windows x64 + icon + version info + SteamPipe depot + ทดสอบเครื่องสะอาด; Steamworks live/Cloud (ต้องมี App ID/SDK + ปรึกษาทนาย; v1.0 DRM-free)
2. **M4:** Store assets + trailer + ข้อความร้าน TH/EN + public privacy policy URL + Coming Soon (≥ 2 สัปดาห์)
3. **M5:** Steamworks onboarding / Build Review / ตั้งราคา / เปิดขาย
