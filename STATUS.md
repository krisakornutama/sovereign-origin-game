# STATUS — Sovereign Origin OS (game)

> อัปเดตล่าสุด: 2026-12-19 (Sprint S10 CAM-01 Layered World: pseudo-3D multi-layer perimeter camera driven by real clock/weather/crisis with DAY/NV/THERMAL modes + offscreen layer cache, `qa:cam` 13/13, frame ~1.2 ms at 1440×900; check 332/332, test 155/155, sim unchanged.)
> สถานะปัจจุบัน: **P1 = ✅ · P2 = ✅ (8/8) · P3 = ✅ · P4 = ✅ · Minimal Industrial Console UI = ✅ · Steam S1 = ✅ · Steam S2 = ✅ · Steam S3a (wrapper skeleton) = ✅ · Sprint S4 (cyber defense) = ✅ · Sprint S5 (cyber consequences) = ✅ · Sprint S6 (Incident Zero) = ✅ · Sprint S7 (Obsidian Depth graphics) = ✅ · Sprint S8 (Cyber Depth 3D layer) = ✅ · Sprint S9 (Motion System) = ✅ · Sprint S10 (CAM-01 Layered World) = ✅** — งานทั้งหมดถูก push ขึ้น `origin/main` แล้ว (S4 = `bb9369f`; S5 = commit `feat(s5)` ถัดจาก `bb9369f`); **S3b ค้าง** (installer/icon/SteamPipe, Steamworks live/Cloud) → M4 store presence → M5 launch

## TL;DR สำหรับ agent คนถัดไป

1. อ่าน `QUEUE.md` (กฎเหล็ก: ทุกเฟสต้อง commit + push + อัปเดตคิว) และแผนเชิงพาณิชย์ `docs/steam/STEAM_PLAN.md` + `docs/STEAM_LAUNCH_CHECKLIST.md`
2. งานที่ต้องทำต่อ: **Steam S3b (installer Windows + Steamworks live/Cloud หลังปรึกษาทนาย) → M4 store presence (assets/trailer/ข้อความร้าน/public privacy URL + Coming Soon) → M5 launch** (ดูหัวข้อ "Next up" ด้านล่าง + `desktop/README.md`)
3. รัน: `npm run dev` → http://localhost:5173 · `npm test` (123) · `npm run sim` · `npm run check` (250) · `npm run qa:cyber` / `qa:s2` / `qa:s1` / `qa:layout` (ต้องเปิด dev server + มี Chrome) · `cd desktop && npm install && npm run smoke` (Electron; `SMOKE_RESULT ok:true`)

## สิ่งที่ทำเสร็จแล้ว

- [x] สร้าง GitHub repo ใหม่ `krisakornutama/sovereign-origin-game` (public, AGPL-3.0-only) + GitHub Actions `pages.yml` (test → check → deploy Pages)
- [x] `QUEUE.md` คิวหลัก + กฎ push ทุกเฟส, Decision Log D1–D13, `AGENTS.md`, seed snapshot + provenance
- [x] **P1–P4:** เกมเล่นจบได้ 6 แท็บ (COMMAND, ENERGY, FARM, WAR-ROOM, AI, LIFE & OPS), วิกฤต 8 เหตุการณ์, AI Node 4 งาน, Rule Editor + preview กัน oscillation, เสียง 6 กลุ่ม, TH/EN ครบ, balance 4 กลยุทธ์
- [x] **Minimal Industrial Console UI:** theme tokens ใหม่ + Canvas Theme Bridge, คอนทราสต์ผ่านทุกข้อความ 1440/1280
- [x] **Steam S1 (platform-ready core):** `src/achievements.js` (20 รายการ, global store แยกคีย์, toast), `src/platform.js` (`window.SovereignPlatform` v1), seed สุ่มทุก New Game + แสดงใน LIFE & OPS/end modal, settings `volume` + `reduceMotion`, การ์ด SYSTEM SETTINGS + ACHIEVEMENTS (LIFE & OPS 3×2)
- [x] `docs/steam/STEAM_PLAN.md` (แผน M0–M5, ตัวเลือก wrapper Electron, pricing, AGPL/DRM stance, bridge contract, QA matrix, marketing calendar) + `docs/STEAM_LAUNCH_CHECKLIST.md`
- [x] **Steam S2 (web release polish):** `src/saveio.js` (export/import JSON envelope `sovereign-origin-save` v1 ตรวจด้วย `hydrateState`/`hydrateAchievements` + merge achievements), `src/version.js` + `src/ui/about.js` (About / Privacy / License modal หยุดเวลา, TH/EN), `manifest.webmanifest` + `assets/icon.svg` + `sw.js` (cache `sovereign-origin-os-v1` 39 รายการ, stale-while-revalidate) + CSP meta 11 directive, `src/gamepad.js` (standard mapping: A/B/START/LB/RB/D-pad + focus ring), QA harness ใน `scripts/qa/` (`cdp.mjs`, `run-layout/s1/s2.mjs`)
- [x] **Steam S3a (desktop wrapper skeleton):** `desktop/` แยกแพ็กเกจ (Electron `45.8.2` เป็น devDependency เดียว + lockfile, root ยัง zero-dep), `src/main.cjs` (scheme `app://sovereign-origin/` standard+secure, `resolveAppPath` กัน traversal, `contextIsolation:true` + `sandbox:true` + `nodeIntegration:false`, single instance), `src/preload.cjs` (ฉีด `window.SovereignPlatform` v1 + `window.SovereignStorage`), `src/filestore.cjs` (save JSON ใน `userData`, atomic, migration จาก legacy `localStorage`, corrupt → `.corrupt-<ts>`), `src/steam.cjs` (20 ids → `ACH_*`, stats → `STAT_*`, opt-in `steamworks.js` adapter), `src/bridge.cjs` + `src/protocol.cjs`, `scripts/sync-web.mjs`, `npm run smoke` ผ่านจริง; `src/store.js`/`src/achievements.js` เลือก `window.SovereignStorage` ก่อน `localStorage`
- [x] **Sprint S4 (cyber defense module):** WAR-ROOM sub-view ใหม่ `CYBER DEFENSE` (คง Shell 6 แท็บ) — `src/cyber.js` ไปป์ไลน์คำขอ HTTP จริง 5 ชั้น (rate limit 5/8s, canonical path, WAF signature, parameterization, HMAC-SHA256 + nonce replay guard) พร้อม `verdict`/layer chain/incidents/counters; IDS corpus 28 แถว + precision/recall/F1/FPR/accuracy จากเซนเซอร์จริง; Web Crypto lab PBKDF2 100,000 + AES-256-GCM (AAD + tamper test + fingerprint); 8 attack presets, 5 honest toggles + weighted posture A–F, signed command workflow (SIGN/SEND/TAMPER/REPLAY), Canvas 2D Sentinel Grid, `styles/cyber.css` ธีม cyan futuristics; persist ใน `state.cyber` + `settings.warView`; TH/EN ครบ; `tests/cyber.test.mjs` 25 + `scripts/qa/run-cyber.mjs` 130
- [x] **Sprint S5 (cyber-defense consequences):** `src/cyberImpact.js` — attacks that reach the origin cost real dry food / water / relays / containers / battery, hourly deterministic threat roll (`stepCyberThreat`), live-fire breach penalties (`applyBenchBreach`); `tests/cyberImpact.test.mjs` 18, `scripts/qa/run-cyber-impact.mjs` 19
- [x] **Sprint S6 (Incident Zero demo):** `src/incidentZero.js` — `armIncidentZero` (new game from the UI only: `state.incident` active, all 5 defense layers off, deadline +240 game minutes, critical alert), `resolveIncidentZero` (4 waves traversal/sqli/forged/burst judged by the real `simulateAttack`, breached waves call `applyCyberBreach` with real S5 losses, 4/4 blocked → +40 XP + `stats.incidentZeroWins`), `skipIncidentZero`, `stepIncidentZero` (auto-resolve at the deadline inside `stepMinute`), `hydrateIncident`; `stepCyberThreat` pauses while the incident is active; UI: Incident Zero strip in the live-fire card (status, live countdown, INTERCEPT / SKIP buttons, 4 green/red wave chips), toast params/tone, `?incident=0` bypass; `tests/incidentZero.test.mjs` 14, `scripts/qa/run-incident-zero.mjs` 19, check section `[13]`; `npm test` 155/155 · `check` 277/277 · sim numbers unchanged · `qa:incident` 19/19 · all older QA still green
- [x] **Sprint S7 (Obsidian Depth graphics):** `styles/fx.css` (new, paint-only, no url()): ambient grid + glow backdrop behind card gaps, translucent glass top bar / rail / bottom strip with luminous gradient line, active rail tab glow, card depth gradient + corner light + hover glow (cyber corners reset cleanly), new boot overlay, cyber header light sweep that respects reduced-motion (system + in-game); `src/ui/sentinel.js`: vanishing-point floor deck, hex data streams on both margins, two tilted orbital arcs around the core (still driven by real verdicts / defenses); `index.html` links fx.css after cyber.css, `sw.js` PRECACHE 46, `scripts/check.mjs` section `[14]`; no game logic / balance / layout changes; `npm test` 155/155 · `check` 289/289 · sim unchanged · all QA green · screenshots reviewed
- [x] **Sprint S10 (CAM-01 Layered World):** `src/ui/charts.js` `drawCctv` upgraded to a Canvas 2D pseudo-3D multi-layer scene: time-driven sky/sun/moon/stars (`camSky`, `camPalette`), two mountain ridges + depth fog, perspective crop beds / greenhouse / water tank / guard shed / fence, shadows moving with the real sun, weather clouds / fog / rain / lightning, light shafts, herd-sized moving targets + operator (06:00–22:00), crisis overlays; static layers cached offscreen (`CAM_CACHE`); camera modes AUTO/DAY/NV/THERMAL via `[data-action="cam-mode"]` (view-only, not saved); reduce-motion freezes the scene; `styles/tokens.css` `--cam-*` S10 tokens; i18n TH/EN; `scripts/check.mjs` section `[17]`; `scripts/qa/run-cam.mjs` 13 checks + screenshots `.qa/cam-*.png`; fixed flaky waitFor in `qa:cyber-depth`; no game logic / balance / state / save / layout changes; `npm test` 155/155 · `check` 332/332 · sim unchanged · `qa:cam` 13/13 · all older QA green
- [x] **Sprint S9 (Motion System):** `src/ui/motion.js` (new, Node-safe): `animateNumber`/`easeOutCubic`/`tweenValue`/`reducedMotion`; motion tokens `--m-fast/base/slow/chart` + `--ease-out` in `styles/tokens.css`, `.bar-fill` uses them; topbar (`shell.js`), COMMAND KPI (`command.js`) and cyber posture/HUD score (`cyber.js`) tween toward real state values; COMMAND + ENERGY 24h charts draw in once on first paint (`charts.js`, clip + scan head, rAF until done); reduce-motion (in-game switch or OS) snaps numbers, skips draw-in and disables CSS transitions; `sw.js` PRECACHE 48; `scripts/check.mjs` section `[16]`; `scripts/qa/run-motion.mjs` 10 checks; no game logic / balance / state / layout changes; `npm test` 155/155 · `check` 316/316 · sim unchanged · `qa:motion` 10/10 · all older QA green
- [x] **Sprint S8 (Cyber Depth 3D layer):** `src/ui/cyberDepth.js` (new, Canvas 2D pseudo-3D, no WebGL/raster): perspective tunnel behind the CYBER DEFENSE bento, 5 depth gates in pipeline order coloured emerald/crimson by the real defense toggles, ambient packets, real live-fire verdict pulses that stop at their blocking gate (or flash crimson if allowed), pointer parallax, frozen-but-pointer-aware under reduce-motion; `src/ui/cyber.js` mounts `<canvas class="cyber-depth">` + pointer handlers; `styles/cyber.css` layers it at z-index 0 with translucent blurred cards; `sw.js` PRECACHE 47; `scripts/check.mjs` section `[15]`; `scripts/qa/run-cyber-depth.mjs` 10 checks; no game logic / balance / state changes; `npm test` 155/155 · `check` 300/300 · sim unchanged · `qa:cyber-depth` 10/10 · all older QA green

## Steam S3a — เสร็จแล้ว (2026-12-18)

- [x] ตัดสินใจ wrapper: Electron (pin `45.8.2`) ใน `desktop/` แยกจาก root zero-dep gameplay + `package-lock.json`
- [x] `app://sovereign-origin/` scheme (standard + secure) เสิร์ฟไฟล์จาก repo root (dev) / `desktop/web` (packaged / `npm run sync`) ผ่าน `resolveAppPath()`; service worker ถูกข้ามอัตโนมัติ (ไม่ใช่ http/https)
- [x] Window แข็ง: `contextIsolation:true`, `sandbox:true`, `nodeIntegration:false`, `setWindowOpenHandler` deny + เปิดลิงก์นอกด้วย `shell.openExternal`, จำกัด `will-navigate` ใน origin, กัน webview, single instance lock, F11 fullscreen
- [x] `window.SovereignStorage` synchronous shim (allowlist `sovereign-origin-os.*`) → IPC sync → main เขียน `<userData>/sovereign-origin-save.json` (atomic tmp+rename); `src/store.js` + `src/achievements.js` ใช้ shim ก่อน `localStorage` โดยเว็บไม่เปลี่ยน
- [x] Migration: ครั้งแรก (ไม่มีไฟล์/unreadable) ดึง `sovereign-origin-os.save.v1` + `sovereign-origin-os.achievements.v1` จาก legacy `localStorage`; ไฟล์เสียถูกเก็บเป็น `.corrupt-<ts>` แล้วเริ่มใหม่; `hydrateState()`/`saveio` ทำงานเดิม
- [x] `window.SovereignPlatform` v1 (`name`, `ready`, `unlockAchievement`, `setStat`, `quit`) — default name `desktop`; เป็น `steam` เฉพาะเมื่อ `SOVEREIGN_STEAM_APP_ID` + ติดตั้ง `steamworks.js` เอง (ไม่ประกาศ dependency, ไม่อยู่ใน repo; ปรึกษาทนายก่อน)
- [x] Tests: `desktop/test/filestore.test.cjs`, `steam.test.cjs`, `bridge.test.cjs` (14) + `tests/desktopStorage.test.mjs` (4); root `npm test` รันทั้ง `tests/*.test.mjs` และ `desktop/test/*.test.cjs`; `scripts/check.mjs` group 10

## Sprint S4 — Cyber Defense Module (เสร็จแล้ว 2026-12-19)

> Commit: `feat(s4)` ถัดจาก `2cac90c` (push ขึ้น `origin/main` แล้ว) · โมดูลอยู่ในแท็บ WAR-ROOM เป็น sub-view `CYBER DEFENSE` (ไม่เพิ่มแท็บ — คง Shell 6 แท็บ)

- [x] **ไปป์ไลน์จริง (`src/cyber.js`, Node-safe):** `parseRequest` → `checkRateLimit` (5/8,000 ms) → `canonicalizePath` (percent-decode ซ้ำ + normalize `..`) → `wafScan` (SQLi/XSS/CMDi/proto/traversal) → `param` (neutralize `param_bound`) → `verifyCommandAuth` (HMAC-SHA256, skew 60 s, nonce cache 64, secret จาก `worldSeed`); ผลลัพธ์มี `verdict allowed|blocked|neutralized`, HTTP status, code, layer chain (`pass|block|neutralize|off|skip|na`), counters แยกชั้น + incidents cap 32
- [x] **8 พรีเซ็ตโจมตี:** clean, traversal (double-encoded), sqli, xss, cmdi, proto, forged (zero signature), burst ×12 — ทุกปุ่มยิงผ่าน pipeline จริงและบันทึกผล
- [x] **5 defense toggles จริง + posture:** WAF 25, canonical 20, param 20, rateLimit 15, hmac 20 → 100/A, 75/B, 55/C, 80/B, 85/B, 0/F; ปิดแล้วผลเปลี่ยนจริง (เช่น WAF off + param on → SQLi ถูก neutralize; ปิดทั้งคู่ → ผ่าน; hmac off → forged/replay ผ่าน)
- [x] **IDS telemetry:** corpus 28 แถว (14 attack `a01–a14`, 14 benign) + `computeIdsMetrics`; เต็ม TP 14 / FP 2 / FN 0 / TN 12 → precision 87.5%, recall 100%, F1 93.3%, FPR 14.3%, accuracy 92.9%; WAF off → TP 4/FN 10; canonical off → TP 12/FN 2 (`a10`,`a11`); ปิดทั้งคู่ → TP 0/FN 14 accuracy 50%; RUN SWEEP บันทึก `lastSweep` + counter
- [x] **Web Crypto lab จริง:** PBKDF2-HMAC-SHA256 100,000 → AES-256-GCM (salt 16B/IV 12B/key 32B/AAD), ตรวจ decrypt round-trip + tamper rejection + SHA-256 fingerprint; เก็บเฉพาะสรุป (ไม่เก็บรหัสผ่าน/plaintext); ตรวจซ้ำด้วย `node:crypto` ใน QA
- [x] **Signed command workflow:** SIGN สร้าง `POST /api/commands` + timestamp + nonce + sig; SEND SIGNED ผ่าน `auth_ok`; REPLAY → 401 `auth_replay`; TAMPER → 401 `auth_bad_signature` (ไม่กิน nonce); ปุ่ม disable จนกว่าจะมี `lastCommand` และ persist ข้าม reload
- [x] **UI/ภาพลักษณ์ futuristics:** `src/ui/cyber.js` Bento 5 การ์ด (Sentinel Grid, Defense Posture, Live-Fire Range, IDS Telemetry, Web Crypto Lab + Command), `src/ui/sentinel.js` Canvas 2D radar/HUD, `styles/cyber.css` cyan HUD + scanline/glow/มุมตัด + responsive 1280/1440/1920; sub-nav ใน WAR-ROOM + chip เกรด; `settings.warView` persist
- [x] **TH/EN + a11y:** คีย์ใหม่ครบทุกข้อความ, `aria-checked`/`aria-selected`, EN ไม่มีอักษรไทยหลุด, toast/เสียง/save ครบ
- [x] **Tests/QA:** `tests/cyber.test.mjs` 25 (pipeline, toggles, burst, replay/tamper/stale, IDS, crypto, posture/hydrate), `scripts/qa/run-cyber.mjs` 130 checks (UI จริง + ตรวจ crypto/HMAC ซ้ำด้วย `node:crypto` + layout 3 ขนาด TH/EN + reload persistence)
- **หลักฐาน:** `npm test` **123/123** (12 ไฟล์ root 109 + desktop 14) · `npm run check` **250/250** · `npm run sim` PASS · `npm run qa:cyber` **130/130** (`errors: []`) · `npm run qa:layout` 18/18 `docOK=true` · `npm run qa:s1` **26/26** · `npm run qa:s2` **59/59** · ภาพ `.qa/cyber-1440.png`, `cyber-1440-en.png`, `cyber-1280.png`, `cyber-1920.png`, `cyber-1440-reloaded.png`

## กำลังทำ / ค้าง (Steam S3b → M4 → M5 ตาม `docs/steam/STEAM_PLAN.md` §3)

- [ ] **S3b** installer Windows x64 + icon (สร้างจาก `assets/icon.svg` ตอน package, ไม่เก็บ raster ใน repo) + version info + electron-builder/Forge config + `LICENSE`/`LICENSES.chromium.html`
- [ ] **S3b** ทดสอบติดตั้ง/เล่น/ออฟไลน์บนเครื่องสะอาด + SteamPipe depot
- [ ] **S3b** Steamworks live (achievement ขึ้นใน Steam client จริง) + ตัดสินใจ Steam Cloud (Auto-Cloud ชี้ `sovereign-origin-save.json`) — หลังปรึกษาทนาย; v1.0 DRM-free
- [ ] **M4 (Steam store presence)** store assets (capsule/logo/icon/screenshot ≥5 1920×1080/trailer 60–90 วิ) + ข้อความร้าน TH/EN + public privacy policy URL + Content Survey + Coming Soon ≥ 2 สัปดาห์
- [ ] **M5** Build Review → ตั้งราคา/regional → เปิดขาย → ตามรีวิว/hotfix

## Next up (เรียงลำดับ)

1. **S3b:** packaging Windows (installer + icon + version info) → Smoke บนเครื่องสะอาด + SteamPipe; Steamworks live/Cloud หลังปรึกษาทนาย
2. **M4:** store assets + trailer + ข้อความร้าน + public privacy policy URL + Coming Soon
3. **M5:** Build Review → ตั้งราคา → เปิดขาย (กด Release เอง)

## อัปเดต 2026-12-19 — Sprint S5: ผลของ CYBER DEFENSE ต่อเกมจริง

- เพิ่ม `src/cyberImpact.js`: โจมตี 7 แบบ (`sqli/xss/cmdi/traversal/proto/forged/burst`) ประเมินซิงก์ตามกฎไปป์ไลน์จริง; `stepCyberThreat` สุ่มรายชั่วโมงเกมแบบ deterministic (`mix32(worldSeed, clock)`) ด้วยโอกาส 2% (posture 100) ถึง 27% (posture 0); โดนบล็อกไม่เสียหาย/ไม่ alert, ทะลุ → ลงโทษจริง
- บทลงโทษ: อาหารแห้ง −8% (cap 12,000 kcal) · น้ำในแทงก์ −≤150 L · stress +14 · รีเลย์ FREEZER ปิด 90 นาทีเกม · คอนเทนเนอร์ DB/API ล่ม 60 นาที · คำสั่งปลอมตัดรีเลย์ทุกตัว 45 นาที (ไม่มีตัวเปิด → แบต −5%) · burst แบต −5% + stress +5; alert critical `alert.cyber_breach`
- ปุ่มในแท็บ (SEND/BURST/SEND SIGNED/TAMPER/REPLAY) ที่คำขอทะลุถึง origin ลงโทษทันที + toast + บรรทัด "ผลต่อเกม" ในผล live-fire; การ์ด posture มีชิป "ทะลุ N" + บรรทัด "กันได้ N · ทะลุ N · เสี่ยง X%/ชม." (tooltip ล่าสุด + ความเสียหายสะสม)
- ตรวจแล้ว: `npm test` **141/141** (เพิ่ม 18), `npm run check` **262/262**, `npm run sim` PASS เลขเดิมทุกตัว, `npm run qa:cyber-impact` **19/19** (`errors: []`), `npm run qa:cyber` **130/130**, `npm run qa:layout` 18/18 `docOK=true` `errors: []`; ข้อจำกัด: หลัง reload บรรทัด "ผลต่อเกม" ใน live-fire หายไปจนกว่าจะยิงใหม่ (ความเสียหาย/threat log อยู่ครบ)

## อัปเดต 2026-12-19 — Sprint S6: Incident Zero (เดโม 10 นาทีแรก)

- **เดโม:** new game จาก UI (หรือ boot ที่ไม่มีเซฟ) เริ่มด้วย Incident Zero active — แนวป้องกันปิดทั้ง 5 ชั้น, deadline 240 นาทีเกม (06:00→10:00 ≈ 67 วินาทีจริงที่ 1×), แจ้งเตือน critical + toast ชี้ไปที่ WAR-ROOM ▸ CYBER DEFENSE
- **ตัดสินด้วยของจริง:** 4 คลื่น `traversal` (canonical) · `sqli` (WAF หรือ param) · `forged` (HMAC) · `burst` (rateLimit) ผ่าน `simulateAttack` ตัวเดียวกับเกม; คลื่นที่ทะลุเรียก `applyCyberBreach` → น้ำ −150 L, อาหารแห้ง −8%, รีเลย์ถูกตัด + restore timer, แบตลด, stress ขึ้น, breach log; บล็อกครบ 4/4 → +40 XP, alert/toast ผ่าน
- **UI:** แถบใน `.fire-body` ของการ์ด live-fire (tag, ข้อความ, นับถอยหลัง, ปุ่ม INTERCEPT/SKIP, wave chips เขียว/แดงอัปเดตตามแนวป้องกันจริง), รองรับ 1440×900 และ 1280×800 ไม่ล้น; ชนะ/แพ้แล้วปุ่มปิด strip เปลี่ยนสีและค้างผลข้าม reload
- **ไม่กระทบของเดิม:** `createInitialState(seed)` ยัง idle + ป้องกันครบ 5 ชั้น; sim/balance เลขเดิมทุกตัว; `?incident=0` ปิดเดโมสำหรับ QA/เทสต์ (QA เดิม 5 ไฟล์ต่อ query นี้); `stepCyberThreat` หยุดสุ่มระหว่าง incident active
- **ตัวเลข:** `npm test` 155/155 · `npm run check` 277/277 · `npm run sim` PASS (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `qa:incident` 19/19 (`errors: []`) · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:layout` 18/18 · `qa:s1` 26/26 · `qa:s2` 59/59

## อัปเดต 2026-12-19 — Sprint S7: Obsidian Depth (กราฟิกล้ำขึ้นทั้งเกม)

- **ภาพรวม:** เพิ่ม `styles/fx.css` เป็นเลเยอร์ paint-only ทับธีม Minimal Industrial Console เดิม — backdrop grid 44px + แสง cyan/violet/emerald เรืองเบา ๆ, topbar/rail/bottombar แบบกระจกโปร่งแสง + เส้น gradient เรืองแสง, การ์ดมี gradient 2 ชั้น + inner highlight + corner light + hover glow, ปุ่ม/แท็บ active มี glow, หน้าจอ boot มี grid backdrop + spinner เรืองแสง
- **Sentinel Grid:** Canvas 2D มีมิติขึ้น — พื้น perspective (vanishing point), ตัวเลข hex ไหลสองขอบ, วงโคจรเอียง 3D สองวงรอบ core; ยังผูกกับค่าจริง (posture/defenses/verdict) และเคารพ `motion=false` + reduced-motion
- **Cyber view:** การ์ดเงาลึกขึ้น + light sweep บนหัวการ์ด (ปิดเมื่อ reduce motion) — ไม่แตะ corner เดิม/กริด bento
- **ไม่กระทบของเดิม:** ไม่แก้ logic เกม/สมดุล, `createInitialState(seed)` เดิม, sim เลขเดิมทุกตัว; layout 1440×900 / 1920×1080 / 1280×800 ยัง `docOK=true` ไม่มี overflow ใหม่
- **เดโมป้องกันไซเบอร์ของจริง (มีอยู่แล้ว):** S4 live-fire attack range (ส่ง HTTP request จริงผ่านไปป์ไลน์ 5 ชั้น + toggles + IDS + Web Crypto lab), S5 ผลจริงต่อทรัพยากร, S6 Incident Zero 4 คลื่น + INTERCEPT
- **ตัวเลข:** `npm test` 155/155 · `npm run check` 289/289 · `npm run sim` PASS (idle 5.1 · steward 89.8/90 · farmer 75.6/110,989 · careless 2.5) · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:s1` 26/26 · `qa:s2` 59/59
- **แผนต่อไป (graphs/Steam):** store assets/trailer/screenshots (M4) → cinematic boot → 3D depth layer ของ cyber view → S3b → Launch

## อัปเดต 2026-12-19 — Sprint S10: CAM-01 Layered World (ฉาก pseudo-3D หลายชั้นตามเวลา/อากาศจริง)

- **ฉาก (`src/ui/charts.js`):** `drawCctv` วาดหลายชั้น — ท้องฟ้าตามเวลาจริง (`camSky` + `camPalette`), ดาว/ดวงอาทิตย์/ดวงจันทร์, เทือกเขา 2 ชั้น + depth fog, แปลงผัก/โรงเรือน/ถังน้ำ/โรงยาม/รั้ว perspective, เงาเคลื่อนตามดวงอาทิตย์จริง, เมฆ/หมอก/ฝน/ฟ้าผ่าตาม `weather.current`, light shafts, เป้าหมายตามจำนวนฝูงจริง + คนงานเวลา 06:00–22:00
- **โหมดกล้อง:** ปุ่ม `cam-mode` ใน CAM-01 วน `AUTO → DAY → NV → THERMAL` (AUTO เลือก DAY/NV ตามนาฬิกาจริง); เป็น view-only ไม่เก็บใน state/save
- **ประสิทธิภาพ:** ชั้นนิ่งแคชใน offscreen canvas (`CAM_CACHE`) แล้ว blit ทุกเฟรม; frame time 1440×900 ≈ 1.18 ms เฉลี่ย (max 2.67 ms) — งบ < 6 ms
- **reduce-motion:** ตรึงเวลา/เฟรม/noise → ภาพนิ่งสนิท (checksum เท่ากันข้าม 500 ms) แต่ยังวาดครบทุกชั้น
- **โทเคน/i18n:** `styles/tokens.css` เพิ่ม `--cam-*` S10 (ท้องฟ้า 4 ช่วง, เขา, หมอก, อาคาร, thermal), `src/i18n.js` เพิ่มข้อความ TH/EN ของโหมดกล้อง
- **ไม่กระทบของเดิม:** ไม่แก้ logic/สมดุล/state/save/layout; `npm run sim` เลขเดิม; layout 1440×900 + 1280×800 ไม่ล้น
- **ตัวเลข:** `npm test` 155/155 · `npm run check` 332/332 · `npm run sim` PASS (idle 5.1 · steward 89.8/90 · farmer 75.6/110,989 · careless 2.5) · `qa:cam` 13/13 (`errors: []`) · `qa:motion` 10/10 · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:s1` 26/26 · `qa:s2` 59/59
- **ภาพ:** `.qa/cam-day.png`, `.qa/cam-mode-nv.png`, `.qa/cam-mode-thermal.png`, `.qa/cam-storm.png`, `.qa/cam-crisis.png`, `.qa/cam-sunny.png`

## อัปเดต 2026-12-19 — Sprint S9: Motion System (animation ที่ผูกค่าจริง + เคารพ reduce-motion)

- **Motion tokens:** `styles/tokens.css` — `--m-fast 120ms`, `--m-base 220ms`, `--m-slow 420ms`, `--m-chart 620ms`, `--ease-out`, `--ease-in-out`; `.bar-fill` ใช้ `width var(--m-slow) var(--ease-out)`
- **Helper:** `src/ui/motion.js` — `animateNumber(el, value, format, opts)` (tween จากค่าเดิมไปหาค่าจริง, target เดิม = no-op, reduce-motion = snap, เก็บ `data-motion-target/value/state`), `easeOutCubic()`, `tweenValue()`, `reducedMotion()` (attr ในเกม + `prefers-reduced-motion`)
- **ผูกค่าจริง:** topbar (`shell.js`: runway/batt/hp/stress), COMMAND KPI (`command.js`: runway/batt/freezer/containers), cyber posture score + HUD score (`cyber.js`)
- **กราฟ:** `charts.js` — `drawPowerChart` (ENERGY) + `drawSocLoadChart` (COMMAND) ทำ draw-in ครั้งแรกที่เห็น (clip `pw * rev.p` + scan head, rAF จนจบ), reduce-motion = วาดเต็มทันที
- **Reduce-motion:** ปุ่มใน LIFE & OPS → ตัวเลข snap, กราฟไม่มี draw-in, CSS transition ปิด (computed ≈ 0), ค่าคงอยู่หลัง reload
- **ไม่กระทบของเดิม:** ไม่แก้ logic/สมดุล/state/save/layout; `npm run sim` เลขเดิม, layout 1440×900 ไม่ล้น
- **ตัวเลข:** `npm test` 155/155 · `npm run check` 316/316 · `npm run sim` PASS (idle 5.1 · steward 89.8/90 · farmer 75.6/110,989 · careless 2.5) · `qa:motion` 10/10 (`errors: []`) · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:s1` 26/26 · `qa:s2` 59/59

## อัปเดต 2026-12-19 — Sprint S8: Cyber Depth 3D Layer (ความลึก pseudo-3D ของหน้า CYBER DEFENSE)

- **ฉาก:** `src/ui/cyberDepth.js` — Canvas 2D วาดอุโมงค์ perspective (rails 4 เส้น + กรอบ 10 ชั้นไหลเข้าหากล้อง), แพ็กเก็ต ambient 26 ตัว, haze ที่จุดรวมสายตา; วาดอยู่หลังการ์ด bento (`z-index:0; pointer-events:none`) การ์ด cyber โปร่งแสง ~0.84–0.88 + blur 2.5px เห็นฉากลึกผ่านการ์ด
- **ด่าน 5 ชั้น:** `rateLimit → canonical → waf → param → hmac` เรียงตามความลึก — เขียวเมื่อเปิด / แดงเส้นประเมื่อปิด (อ่าน `state.cyber.defenses` จริง) มีกรอบใน + corner ticks + ป้ายชื่อ
- **ผูก verdict จริง:** ยิงจริงจากสนามยิง → pulse วิ่งจากด้านไกล หยุดที่ด่านที่บล็อก (blocked/neutralized) พร้อมวงกระแทก + ประกาย; ถ้า allowed ทะลุถึงระนาบหน้ากลายเป็น ripple แดง; burst = 4 pulse
- **ต้อง-pointer/motion:** parallax ตาม pointer (`pointermove`/`pointerleave`), sway เบา ๆ; reduce-motion → ภาพนิ่งสนิทแต่ยังขยับกล้องตาม pointer; ไม่ใช้ WebGL/asset
- **ไม่กระทบของเดิม:** ไม่แก้ logic/สมดุล/state/save; `npm run sim` เลขเดิม, layout 1440×900 / 1280×800 ไม่ล้น
- **ตัวเลข:** `npm test` 155/155 · `npm run check` 300/300 · `npm run sim` PASS (idle 5.1 · steward 89.8/90 · farmer 75.6/110,989 · careless 2.5) · `qa:cyber-depth` 10/10 (`errors: []`) · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:s1` 26/26 · `qa:s2` 59/59

## 2026-12-19 — แผนพัฒนากราฟิก S9–S13 (ทิศทาง "ล้ำ" ของเกมแนว diegetic OS)

- **เอกสาร:** `docs/steam/GRAPHICS_PLAN.md` — หลักคิด (depth, motion ผูกค่าจริง, data-drama, hero view ต่อแท็บ, cinematic identity, อ่านง่ายก่อน) + 5 สปรินต์พร้อมขอบเขต/DoD/ความเสี่ยง/ลำดับ
- **ลำดับแนะนำ:** S9 Motion System → S10 CAM-01 Layered World (⭐ ภาพจำของเกม) → S11 Data-viz Depth (กราฟเรืองแสง + power-flow + arc gauge) → S12 Cinematic Boot + Title → S13 Steam Store Kit & Trailer (ต้องใช้บัญชี/เครื่องมือภายนอกบางส่วน)
- **ทางเลือก:** S14 WebGL backdrop — ยังไม่แนะนำ, ทำต่อเมื่อ S9–S12 จบและผ่านตัววัด performance
- **ไม่แตะ:** logic/สมดุล/state/layout; ยังคง zero-dep/zero-raster ใน runtime
- **สถานะ:** วางแผนเท่านั้น ยังไม่เริ่มโค้ด S9 — ดูคิวใน `QUEUE.md`

## ตัวเลข/การตัดสินใจล่าสุด (Sprint S4)

- ดู Decision Log D1–D22 ใน `QUEUE.md`; AGPL-3.0-only · DRM-free ไม่ใส่ SteamStub · Steamworks SDK ไม่อยู่ในเกม/ไม่ใช่ dependency (bridged ผ่าน `window.SovereignPlatform`) · wrapper = Electron ใน `desktop/` แยกแพ็กเกจ · โมดูลไซเบอร์อยู่ใน WAR-ROOM sub-view (ไม่เพิ่มแท็บ)
- ล่าสุด: `npm test` **123/123** (12 ไฟล์ root 109 + desktop 14), `npm run check` **250/250**, `npm run sim` PASS (idle 5.1d BURNOUT, steward 89.8/90 victory runway 57.0d 0 blackout, farmer 75.6d STARVATION, careless 2.5d BURNOUT), `npm run qa:cyber` **130/130** (`errors: []`; ตรวจ crypto/HMAC ซ้ำด้วย `node:crypto`, layout 1440/1280/1920 TH/EN, reload persistence), regression `run-s2.mjs` **59/59**, `run-s1.mjs` **26/26**, `run-layout.mjs` 18/18 `docOK=true`, `errors: []`

## อัปเดต 2026-12-18 — แก้ปัญหา 8 จุด (QA ผ่าน)

- แยก Activity / Study Log (`state.activityLog`) ออกจาก Alert Feed/Fanout/WAR-ROOM banner; กรอง `STUDIED:` legacy ใน `alertFeedAlerts()`
- STUDY ล็อกเมื่อ STAMINA < 20 / FOCUS < 25 / cooldown 90 นาทีเกม / สกิลเต็ม; operator level = `floor(xp/200)+1`; 4 สกิลยืดถึง LV 10 (แต้มต่อขั้น 100 + 25×(lv−1))
- ENERGY: แกน Y กราฟ 1 ตำแหน่ง (`0.0–2.5kW`), แบตเต็มแสดง `0W (FLOAT / CURTAILED)`, ส่วนเกินเข้า Water Heater เฉพาะ rule-04, ลด padding การ์ด AUTOMATION RULES
- กราฟ LOAD ใช้ moving average 7 จุด (COMMAND + ENERGY); FARM จัดคอลัมน์ growth/health/action ตรงหัวข้อ + ปุ่ม WATER จริง + `ไข่วันนี้` เป็นจำนวนเต็ม
- AI: ตอน AI_NODE OFF หลอดหรี่ + `RESERVED` + 0.0 GB; WAR-ROOM กล้อง DAYLIGHT/NIGHT VISION ตามเวลาเกม; Field Manual path normalize `knowledge/`
- ตรวจแล้ว: `npm test` 27/27, `npm run check` 108/108, `.qa/run-layout.mjs` 6 แท็บ × 1440/1920/1280 ไม่มี console error และไม่ล้นจอ; commit เป็น checkpoint แล้ว (push ขึ้น origin/main แล้วเป็น `aef3f97`)

## อัปเดต 2026-12-18 — Phase 2 P2.1–P2.6 (4 เหตุการณ์หลัก)

**แผนที่อนุมัติและลงมือ:** P2.1 crisis engine → P2.2 Decision Matrix + countdown → P2.3 เอฟเฟกต์ 4 เหตุการณ์ (Storm Outage, Thermal Spike, Service Crash, Battery Thermal Alert) → P2.4 ตัวคูณ stress/sleep + confirm modal → P2.5 ops/LIFE & OPS → P2.6 tests + sim + QA

- `src/events.js`: `stepEvents()` ตรวจวิกฤตรายชั่วโมงเกม (deterministic จาก `meta.worldSeed`), `startCrisis()` / `resolveCrisis()`, `state.crisis = { active, queue (cap 2), cooldowns (24h ต่อเหตุการณ์), log (cap 20), effects }`; timeout ใช้ `defaultChoice` อัตโนมัติ
- Service Crash: ทำให้ `API` หรือ `DB` เป็น `DOWN` จริง; `rollback` ใช้ได้เฉพาะเมื่อมี Verified Backup; มี `manual` ซ่อมมือ (~90m) เป็นทางสำรองเสมอ ไม่ติดล็อก
- เอฟเฟกต์: shed ตัดรีเลย์ชั่วคราวแล้วคืนอัตโนมัติ, cooling boost, charge throttle (mppt ×0.4), ambient +5°C ระหว่าง thermal spike, battery eqTemp +2°C ระหว่าง battery thermal
- Stress > 70 หรือ Sleep Debt > 4h: `computeFocus` ลดอยู่แล้ว + เวลาซ่อมนานขึ้น ×1.4 + แสดง `life.impaired` ใน LIFE & OPS; Manual Override ON ต้องยืนยันผ่าน `modalKind='confirm'` และ modal ที่เปิดอยู่หยุดเวลาเกม (`loop` ไม่เดิน tick)
- WAR-ROOM: Decision Matrix แสดงชื่อ/คำอธิบายเหตุการณ์ + ตัวเลือก + นับถอยหลัง; กล้อง CAM-01 มี overlay ตามวิกฤต (storm แดง+ฝน, thermal heat haze, crash glitch, battery thermal แดง)
- `hydrateState` เติม/ซ่อม `crisis.*` และ `energy.battery.tempC` สำหรับ save เก่า
- ตรวจแล้ว: `npm test` 36/36, `npm run check` 108/108, `npm run sim` 90 วัน steward victory (runway ~43.8d, 0 blackouts, crises 69), QA 6 แท็บ 1440/900/1280 ไม่มี console error; `.qa/run-p2.mjs` ยืนยัน active crisis ล้นจอ 0, เลือก manual แล้วจบวิกฤต, confirm modal หยุดเวลา (06:01→06:01) แล้วเดินต่อหลังยืนยัน
- ยังไม่ทำรอบนี้: 4 เหตุการณ์ที่เหลือ (Perimeter Breach, Sensor Drift, Supply Freeze, Blight Outbreak)

## อัปเดต 2026-12-18 — Phase 4 เสร็จ (balance หลายกลยุทธ์, คีย์ลัด, TH/EN ครบ, README + Pages)

- `scripts/balance-sim.mjs`: เพิ่มกลยุทธ์ `farmer` (ดูแลฟาร์ม/วิกฤต/พักผ่อนเหมือน steward แต่ไม่จัดการโหลดและไม่ศึกษา) → 4 กลยุทธ์; default seed 90 วัน: idle defeat 5.1d BURNOUT, careless defeat 2.5d BURNOUT, farmer defeat 75.6d STARVATION (13 blackouts, freezer 22.7°C, 110,989 kcal spoiled), steward victory 89.8/90 (runway 57.0d, 0 blackout); seeds 1/7/12345/424242/999: steward victory ทุกครั้ง, farmer defeat ทุกครั้ง (55.2–83.3d)
- `src/main.js`: คีย์ลัด `1–6` / `Space` เดิมมีอยู่แล้ว เพิ่ม guard `e.repeat`, `Ctrl/Cmd/Alt`, `Shift` กับตัวเลข, `preventDefault`; boot ตั้งภาษาและข้อความ boot ตาม save ก่อนโหลด seed
- TH/EN: แก้ `src/ui/farm.js` แสดง `Zone A` ใน EN (ใช้ `farm.zone`), `src/ui/warRoom.js` ใช้ `t('war.clock.standby')` แทน `'STANDBY'` ดิบ, `src/ui/energy.js` aria-label ปุ่มลบกฎใช้ i18n (`rule.editor.delete`); `index.html` boot text ไม่ hardcode ไทยแล้ว (JS ตั้งจาก `t('boot.loading')`)
- `styles/components.css`: ปรับ label/ hint ฟอร์ม Rule Editor เป็น 9px + สี `--text-dim` ให้อ่านง่ายขึ้น (คงไม่ล้น 1440×900)
- `scripts/check.mjs`: เพิ่ม REQUIRED ไฟล์ P3/DEVLOG/tests, ตรวจ placeholder TH/EN ตรงกันทุกคีย์, ตรวจไม่มี Thai hardcode นอก i18n/seeded data, อัปเดต sim checks เป็น 4 กลยุทธ์ (`check: 121/121`)
- `README.md`: เขียนใหม่ครอบคลุมฟีเจอร์ P1–P4, ตัวเลข balance จริง, controls, project layout, QA, hosting/Pages, licence
- GitHub Pages: workflow ล่าสุด success ที่ `8495d50`, `HEAD` ตรง `origin/main`, เว็บ live HTTP 200 — push รอบถัดไปจะ deploy อัตโนมัติ
- ตรวจแล้ว: `npm test` 56/56, `npm run check` 121/121, `npm run sim` PASS (4 กลยุทธ์), `.qa/run-p4.mjs`: TABS 1–6 ถูก, SPACE 1→0→1, Space hold toggle เดียว, typing guard ผ่าน, EN scan 6 แท็บ `rawKeys [] bad [] thai []`, BOOT_EN `lang=en bootSub="Booting subsystems…"`, errors 0; `.qa/run-p3.mjs` และ `.qa/run-layout.mjs` ยังผ่าน ไม่มี console error

## อัปเดต 2026-12-18 — Phase 3 เสร็จ (AI Node จริง + Rule Editor + Preview + เสียง 6 กลุ่ม)

- `src/ai.js` (ใหม่): `AI_JOBS` 4 งาน (forecast 60m/xp8, diagnose 120m/xp10, ruleSuggest 150m/xp12, audit 45m/xp6), `MAX_AI_QUEUE=3`, `defaultAiState`, `aiUsage`/`aiNodePowerW` (base tier + active job surcharge W), `queueAiJob` (ต้อง AI_NODE on + ไม่ blackout), `cancelAiJob`, `stepAi` (หยุดเมื่อรีเลย์ปิด/ไฟดับ), `completeJob` เขียน `state.ai.results` + `stats.aiJobs` + XP + activity/alert
- `src/simulation.js`: `stepEnergy` ใช้ `aiNodePowerW(state, seed)` แทน `tier.gamePowerW`; `stepMinute` เรียก `stepAi` หลัง `evaluateRules`; `src/ops.js` `memMiB` ใช้ RAM จาก `aiUsage`
- `src/rules.js`: `ruleCapacity` (solar lv<3=4, ≥3=8, ≥6=12), `normalizeCustomSpec`, `addRule`, `removeRule` (เฉพาะ custom; seed rule toggle off เท่านั้น), id `rule-custom-N`; `src/rulePreview.js`: `previewRule` โคลน state + รัน `stepMinute` 180 นาที, นับ fires/toggles, oscillation เมื่อ relay toggle ≥4 หรือ fires ≥8
- UI: `src/ui/energy.js` เพิ่มช่องกฎ `n/max` + ฟอร์ม Rule Editor (ชื่อ, เงื่อนไข 1–2, AND/OR, คำสั่ง 4 แบบ, PREVIEW 3H, CREATE, ลบ custom) — rules list เลื่อนได้เมื่อ editor เปิด; `src/ui/ai.js` เกจ VRAM/RAM/ACC จาก `aiUsage`, คิว RUN/CANCEL + progress, ผลลัพธ์ล่าสุด (forecast/diagnosis/audit) + ปุ่ม ADD RULE ให้ suggestion
- `src/main.js`: actions `toggleRuleEditor/createRule/previewRuleForm/deleteRule/aiRunJob/aiCancelJob/aiAddSuggestion`; audio hooks (BACKUP_OK→backupArpeggio, CRISIS critical→siren, `FREEZER_CRIT`→freezerSiren, `AI_JOB`→jobDone, countdown ≤5 นาที, ambience day/night/storm) + `ctx.getState`
- `src/audio.js`: เพิ่ม `jobDone`, `countdown`, `freezerSiren`, `setAmbience('day'|'night'|'storm')` ปรับ gain/frequency ของ ambience bed
- `src/state.js`: `ai` ใช้ `defaultAiState(tier)`, `stats.aiJobs`, `settings.ruleEditorOpen`, `hydrateState` ซ่อม `ai.queue/active/results` + settings
- ตรวจแล้ว: `npm test` 56/56 (เพิ่ม `tests/ai.test.mjs`, `tests/ruleEditor.test.mjs`, `tests/audio.test.mjs`), `npm run check` 108/108, `npm run sim` 90 วัน steward 89.8/90 victory (runway 57.0d, 0 blackout); QA `.qa/run-layout.mjs` 6 แท็บ × 1440/1920/1280 ไม่ล้นจอ, `.qa/run-p2.mjs` ผ่าน, `.qa/run-p3.mjs` ยืนยัน AI audit รันจบ + results, Rule Editor preview/create/delete, เอกสาร 1440×900 พอดี, console error 0

## อัปเดต 2026-12-18 — Phase 2 ครบ 8 เหตุการณ์ (ปิดเฟส 2)

- **Perimeter Breach** (กลางคืน 00:00–05:00 ฤดู dry_heat/heat_wave/late_monsoon): เปิดไฟ LIGHTS หรือ CAMERAS บังคับ 240 นาที แล้วคืนสถานะเดิม; ignore = ไม่ทำอะไร
- **Sensor Drift** (ฤดู monsoon/early_dry): ค่า `SOIL_MOISTURE` ที่ rule engine อ่านสูงกว่าจริง +8% จนถึง 180 นาที หรือจนกว่าจะ recalibrate (ได้ XP +8); ignore ปล่อยให้หมดเอง
- **Supply Freeze** (storm_season/late_monsoon): ration ลด `dailyBurnKcal` 15% เป็นเวลา 7 วันแล้วคืนค่าเดิม; trade แลกอาหารแห้ง 2,000 kcal เป็นอาหารไก่ 8 กก.; forage เพิ่มอาหารแห้ง 3,600 kcal แต่ stamina −18, stress +8
- **Blight Outbreak** (monsoon/late_monsoon และมีแปลงกำลังโต): เลือกแปลงเป้าหมายแบบ deterministic, ระหว่างวิกฤตแปลงเสีย health −0.04/นาที; isolate health −6, compost ใช้ปุ๋ยหมักพร้อมใช้ (+10 NPK, +8 health, ปุ่มปิดถ้าไม่มี), burn ทำให้แปลงเป็น fallow + นับ cropsLost
- CAM-01 overlay เพิ่ม 4 แบบตามวิกฤต; i18n TH/EN ครบ; `hydrateState` รองรับ `effects.sensorDriftUntil` และ `effects.diet`
- ตรวจแล้ว: `npm test` 41/41, `npm run check` 108/108, `npm run sim` 90 วัน steward victory (runway 57.0d, 0 blackout, crises 119, ไม่มี NaN); QA 6 แท็บ 1440×900 ไม่ล้นจอ ไม่มี console error; `.qa/run-p2.mjs` ยืนยัน blight แสดงชื่อแปลง + ปุ่ม compost ปิดพร้อมเหตุผล

## อัปเดต 2026-12-18 — Minimal Industrial Console UI (เสร็จ + push แล้ว)

- ธีมใหม่ใน `styles/tokens.css`: neutral ดำ–เทา–ขาวนวล ~90%, สีสถานะเฉพาะจุด (เขียว/Steel Cyan/อำพัน/แดง), ตัดม่วง/glow/gradient ฟุ้ง/radius ใหญ่/pill, `--radius: 2px`, `tabular-nums` ทั้งระบบ, ฟอนต์ system ออฟไลน์ 100%
- Canvas Theme Bridge: `src/ui/charts.js` อ่าน `--chart-*`/`--cam-*` ผ่าน `readTheme()`/`getCanvasTheme()` + `withA()` ไม่มี hex/rgba literal ใน `src/ui/*.js`; `warRoom.js` ส่ง theme ให้ `drawCctv()`; `energy.js` ใช้คลาส `.sv-grid-line`
- `components.css`, `layout.css`, `crisis.css` เขียนใหม่แบบแบน คม; ไม่มี hex นอก `tokens.css`; `ai.js`/`lifeOps.js`/`dom.js` เลิกใช้ `is-violet`
- `src/i18n.js`: กวาดคำ dev/AI เป็นภาษาคนคุมระบบ TH/EN (ไม่พบอักษรภาษาอื่นหลุด), favicon เปลี่ยนเป็นสี neutral
- ปรับ line-height/ขนาดตัวอักษรไทยกันซ้อนทับ; contrast ผ่านทุกข้อความใน 6 แท็บ
- หลักฐาน: `npm test` 56/56, `npm run check` 121/121, layout 6 แท็บ × 1440/1920/1280 `docOK=true` `errors: []`, contrast `lowContrast=0` ทั้ง 1440×900 และ 1280×800, `.qa/run-p2/p3/p4.mjs` ผ่าน, ตรวจภาพ `.qa/1440-*.png`, `.qa/1280-*.png`, `.qa/zoom-*.png`
- ไฟล์ที่แก้: `styles/tokens.css`, `styles/components.css`, `styles/layout.css`, `styles/crisis.css`, `src/ui/charts.js`, `src/ui/warRoom.js`, `src/ui/energy.js`, `src/ui/ai.js`, `src/ui/lifeOps.js`, `src/ui/dom.js`, `src/i18n.js`, `index.html`, `DEVLOG.md`, `STATUS.md`, `QUEUE.md`

## อัปเดต 2026-12-18 — Steam Sprint S1 เสร็จ (Achievements + Platform Bridge + Random Seed + Settings)

> Commit: `feat(s1)` ถัดจาก `4acc348` (push ขึ้น `origin/main` แล้ว) · แผนเต็ม: `docs/steam/STEAM_PLAN.md`

- **Achievements 20 รายการ** (`src/achievements.js`, ใหม่): predicate ล้วนบน state/stat จริง (`first_harvest`, `harvests_10`, `victory`, `perfect_victory`, `endless`, `day_7`, `day_30`, `day_60`, `rule_first_fire`, `rule_fires_25`, `custom_rule`, `ai_first_job`, `ai_jobs_5`, `drill_verified`, `compost_first`, `eggs_24`, `crisis_first`, `crisis_10`, `blackout_free_30`, `max_skill`); store แยกคีย์ `sovereign-origin-os.achievements.v1` (ไม่ถูกล้างตอน New Game), `hydrateAchievements` ตัด id แปลกปลอม, storage พังไม่ทำให้เกมพัง; `stats.victories` นับใน `simulation.js` เมื่อชนะ
- **Toast + เสียง:** ปลดล็อกสด → `t('ach.unlocked', {name})` + `audio.play('jobDone')`; boot ทำ retro-grant แบบเงียบสำหรับ save เก่า; `checkAchievements()` เรียกจาก `refresh()`
- **Platform bridge** (`src/platform.js`, ใหม่): `window.SovereignPlatform` v1 (`ready`, `unlockAchievement`, `setStat`, `quit`) — on web เป็น no-op; กัน exception จาก wrapper พัง; `platformReady({saveVersion, lang, runSeed})` เรียกครั้งเดียวตอน boot, `unlockAchievement(id)` mirror ทุก unlock; ตัวเกมไม่ import Steamworks SDK
- **Random seed ต่อรอบ:** `randomSeedInt()` (crypto ถ้ามี ไม่งั้น Math.random, ไม่เป็น 0) + `formatSeedInt()` (`0x0050C0A1`); New Game ได้ seed ใหม่ทุกครั้ง → อากาศ/วิกฤต/สุ่มเหตุการณ์ต่างกัน; แสดง `RUN SEED` ในการ์ด SYSTEM SETTINGS และ `SEED 0x…` ใน end modal; reload แล้วได้ seed เดิม
- **Settings:** `DEFAULT_SETTINGS = { lang, muted, speed, ruleEditorOpen, volume: 0.7, reduceMotion: false }`; `AudioEngine.setVolume()` + `BASE_GAIN` (gain = `0.55 × volume`, mute ชนะ); `reduceMotion` ตั้ง `html[data-reduce-motion="on"]` → CSS override ปิด animation/transition (`styles/tokens.css`); New Game เก็บ `lang/muted/volume/reduceMotion` (speed reset เป็น 1)
- **LIFE & OPS:** เปลี่ยนเป็น 3 คอลัมน์ × 2 แถว 6 การ์ด — Wellbeing, System Ops, Skill Matrix, AI Node, **System Settings** (seed/volume slider/reduce motion), **Achievements** (20 badges, ไอคอน+ชื่อ, tooltip คำอธิบาย, สีตาม tier bronze/silver/gold); `hydrateState` ซ่อม `settings` ที่ขาด/ผิด (clamp volume 0–1)
- **i18n:** คีย์ใหม่ TH/EN ครบ (`life.settings.*`, `life.ach.*`, `ach.unlocked`, `modal.stat.seed`, `ach.<id>.name/.desc` ×20); `modal.confirm.desc` ระบุ seed สุ่มใหม่
- **Check:** `scripts/check.mjs` เพิ่ม REQUIRED (`src/achievements.js`, `src/platform.js`, `tests/achievements.test.mjs`, `docs/steam/STEAM_PLAN.md`) + ตรวจว่าทุก achievement id มีคีย์ name/desc
- **ไฟล์ที่แก้:** ใหม่ `src/achievements.js`, `src/platform.js`, `tests/achievements.test.mjs`, `docs/steam/STEAM_PLAN.md`; แก้ `src/util.js`, `src/state.js`, `src/simulation.js`, `src/audio.js`, `src/main.js`, `src/ui/lifeOps.js`, `src/ui/dom.js`, `src/i18n.js`, `styles/tokens.css`, `styles/layout.css`, `styles/components.css`, `scripts/check.mjs`, `STATUS.md`, `QUEUE.md`, `DEVLOG.md`
- **หลักฐาน:** `npm test` **65/65** (8 ไฟล์ รวม `tests/achievements.test.mjs`), `npm run check` **126/126**, `npm run sim` PASS (idle 5.1d BURNOUT, steward 89.8/90 victory runway 57.0d 0 blackout, farmer 75.6d STARVATION, careless 2.5d BURNOUT), `.qa/run-s1.mjs` **26/26** (fresh seed `0x…` ไม่ใช่ `0x0050C0A1`; volume 45% + reduce motion ON ข้าม reload; `0.18s → 1e-06s`; victory modal 7 stats มี `SEED 0x0BADF00D`; retro-grant เงียบ `first_harvest`; live unlock 7/20 (`victory`, `perfect_victory`, `day_7/30/60`, `blackout_free_30`); New Game เปลี่ยน seed `0x0BADF00D → 0x82D44E01` คง 7/20 + settings; สร้าง custom rule → `custom_rule` 8/20 + badge + toast; EN LIFE ไม่มีไทย/คีย์ดิบ/ล้น; bridge ได้ `ready({apiVersion:1,saveVersion:1,lang:"th",runSeed})` + `unlock drill_verified`; `errors: []`), `.qa/run-layout.mjs` 6 แท็บ × 1440/1920/1280 `docOK=true` `errors: []` (LIFE overflow เดิมหายแล้ว; ที่เหลือเป็นของเดิม farm `thermo-tick`, energy text 1920); ตรวจภาพ `.qa/1440-life.png`, `.qa/1280-life.png`, `.qa/s1-1440-life-unlocked.png`, `.qa/s1-1440-life-en.png` — คลีน ไม่ทับ/ไม่ตัด
- **ต่อไป (S2):** save export/import → PWA + CSP → gamepad/Steam Deck → About/Privacy/License → commit QA harness; ต่อ S3 Electron wrapper + save file adapter + Steamworks mapping (ดู `docs/steam/STEAM_PLAN.md` §3)

## อัปเดต 2026-12-18 — Steam Sprint S2 เสร็จ (PWA/CSP/ออฟไลน์, Save Export/Import, About, Gamepad, QA Harness)

> Commit: `feat(s2)` ถัดจาก `2adaa70` (push ขึ้น `origin/main` แล้ว) · แผนเต็ม: `docs/steam/STEAM_PLAN.md`

- **Save export/import (`src/saveio.js`, ใหม่):** `EXPORT_FORMAT='sovereign-origin-save'`, `EXPORT_VERSION=1`; `buildExport`/`serializeExport` สร้าง `{format, formatVersion, appVersion, exportedAt, save, achievements}`; `exportFileName` → `sovereign-origin-save-0x<SEED>-dayNN.json`; `parseImport` รับ envelope หรือ bare run save, validate ผ่าน `hydrateState`/`hydrateAchievements` (error `empty|json|format|formatVersion|newer|invalid`), `mergeAchievements` รวม unlock เก่า+ใหม่; ปุ่ม EXPORT SAVE / IMPORT SAVE + hidden file input ในการ์ด SYSTEM SETTINGS (`src/ui/lifeOps.js`, `src/ui/dom.js` ไอคอน download/upload); ไฟล์ผิด → toast `toast.save_import_bad` + state/localStorage เดิมไม่เปลี่ยน
- **PWA + CSP:** `manifest.webmanifest` (standalone, `start_url`/`scope` relative `./`, icon SVG `assets/icon.svg`), `sw.js` cache `sovereign-origin-os-v1` 39 รายการ (index, manifest, icon, seed, 4 CSS, 20 `src/*.js`, 10 `src/ui/*.js`) แบบ stale-while-revalidate + navigate fallback + uncached offline → 503; ลงทะเบียนเฉพาะ http/https; `index.html` เพิ่ม CSP meta 11 directive (`default-src 'self'` … `worker-src 'self'`; `style-src 'self' 'unsafe-inline'`), `theme-color` `#0b0d0f`, manifest link
- **About / Privacy / License modal (`src/ui/about.js`, `src/version.js`, ใหม่):** ปุ่ม info บน top bar → modal 3 หัวข้อ (เกม/controls, ข้อมูลและความเป็นส่วนตัว, สัญญาอนุญาตและซอร์สโค้ด), meta เวอร์ชัน `0.1.0` + platform `web`, ลิงก์ source / `LICENSE` / upstream เปิดแท็บใหม่ `noopener noreferrer`; เปิด modal แล้วเวลาเกมหยุด, ปิดแล้วเดินต่อ; TH/EN ครบ; พอดี 1440×900 และ 1280×800 ไม่มี scroll ใน modal
- **Gamepad / Steam Deck (`src/gamepad.js`, ใหม่):** `readGamepadActions`/`createGamepadNav` poll ต่อ frame; standard mapping A=ยืนยัน (ครั้งแรกแบบไม่มีโฟกัส = โชว์ ring `.is-gp-focus` ก่อน, ครั้งถัดไปคลิก), B=ปิด modal/ล้าง ring, START=pause, LB/RB=สลับแท็บวน, D-pad/left stick=เลือกปุ่มควบคุมที่ใกล้ที่สุดตามทิศ (deadzone 0.55, repeat 420/130ms); ล้าง ring เมื่อเปลี่ยนแท็บ/`buildUI`; toast `toast.gamepad_connected`
- **QA harness เข้า repo (`scripts/qa/`, ใหม่):** `cdp.mjs` (zero-dep Chrome DevTools Protocol driver, รองรับ flattened session สำหรับ SW target), `run-layout.mjs`, `run-s1.mjs`, `run-s2.mjs` (S2 full browser QA 59 checks); artifact ทั้งหมด (profile, screenshot, download) อยู่ `.qa/` ที่ gitignore; เพิ่ม `npm run qa:layout|qa:s1|qa:s2`
- **Check:** `scripts/check.mjs` เพิ่ม group 9 (manifest/PWA/SW PRECACHE/CSP/S2 wiring) + REQUIRED ไฟล์ใหม่ + tests ใหม่ → 176 checks; สแกน literal `t()`/`hasKey()` ใน `scripts/` รวม QA scripts ด้วย
- **หลักฐาน (รันจริง):**
  - `npm test` **80/80** (10 ไฟล์; เพิ่ม `tests/saveio.test.mjs` 7 + `tests/gamepad.test.mjs` 8)
  - `npm run check` **176/176** `ALL CHECKS PASSED`
  - `npm run sim` PASS (idle 5.1d BURNOUT · steward 89.8/90 victory runway 57.0d 0 blackout · farmer 75.6d STARVATION · careless 2.5d BURNOUT)
  - `scripts/qa/run-s2.mjs` **59/59**, `errors: []` (CSP violations 0): manifest served `application/manifest+json` + installable, CSP 11 directive, SW activated + controller, cache 39 entries, clock เดินก่อนเปิด About → About หยุดเวลา (06:04 → 06:04) → ปิดแล้วเดินต่อ, TH/EN heads+meta+links, พอดี 1440/1280, Esc ปิด, สร้าง custom rule ปลด `custom_rule` สด, ตั้ง volume 45% + pause, export `sovereign-origin-save-0x<SEED>-day01.json` (envelope ถูกต้อง), fresh run (seed ใหม่, EN, 70%, 1/20 คงอยู่, ไม่มี custom rule), import คืน seed/clock/settings/rule/TH + toast, invalid file → toast + storage/state เท่าเดิม, fake pad: LB/RB วนแท็บ, ring REST→MEDITATE, A meditate (clock +20, stress 22→10, stamina 83.8→87.7), B ล้าง ring, A ใน About โฟกัสลิงก์ก่อนไม่เปิดลิงก์, D-pad ลงถึง Close + A ปิด, B ปิด modal, START pause 0→1→0, offline reload boots จาก SW + cached manifest/icon 200 + uncached probe 503, กลับออนไลน์ได้
  - `scripts/qa/run-s1.mjs` **26/26**, `errors: []`
  - `scripts/qa/run-layout.mjs` 6 แท็บ × 1440/1920/1280 `docOK=true`, `errors: []` (เหลือเฉพาะของเดิม: farm `thermo-tick`, energy text @1920)
  - ตรวจภาพ `.qa/s2-1440-about-th.png`, `.qa/s2-1440-about-en.png`, `.qa/s2-1280-about-en.png`, `.qa/s2-1440-life-save.png`, `.qa/s2-1440-offline-life.png` — คลีน ไม่ทับ/ไม่ตัด
- **Problems ที่เจอ (ฝั่ง QA ไม่ใช่บั๊กเกม):** `Network.emulateNetworkConditions` บน page ไม่คลุม fetch ของ service worker → attach SW target (`Target.attachToTarget` flatten + sessionId) แล้ว emulate offline ที่ SW ด้วย; `rules[i].name` เป็น object `{th,en}`; New Game trigger อยู่ใน end modal เท่านั้น → จำลอง fresh run ด้วยการลบ `SAVE_KEY` ตอนเริ่ม document ถัดไปผ่าน init script (คง `ACH_KEY`); MEDITATE ขยับ 20 นาทีเกม (ไม่ใช่ 1200); probe 503 โดยตั้งใจทำให้มี browser network error 1 รายการ → กรองเฉพาะ URL นั้นใน console-error check
- **ไฟล์ที่แก้/เพิ่ม:** ใหม่ `src/saveio.js`, `src/gamepad.js`, `src/version.js`, `src/ui/about.js`, `manifest.webmanifest`, `assets/icon.svg`, `sw.js`, `tests/saveio.test.mjs`, `tests/gamepad.test.mjs`, `scripts/qa/*`; แก้ `index.html`, `src/i18n.js`, `src/main.js`, `src/ui/dom.js`, `src/ui/lifeOps.js`, `src/ui/shell.js`, `styles/components.css`, `scripts/check.mjs`, `package.json`, `docs/steam/STEAM_PLAN.md`, `README.md`, `STATUS.md`, `QUEUE.md`, `DEVLOG.md`
- **ต่อไป (S3):** Electron wrapper skeleton (`desktop/`) + `preload` ฉีด `window.SovereignPlatform` + save adapter ไฟล์ JSON (`userData`) + Steamworks mapping (ปรึกษาทนายก่อนผูก SDK; v1.0 DRM-free)
