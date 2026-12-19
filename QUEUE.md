# คิวหลัก — Sovereign Origin OS (เกม)

> **Repo เกม:** <https://github.com/krisakornutama/sovereign-origin-game>
> **ฐานข้อมูล/schema อ้างอิง:** <https://github.com/krisakornutama/sovereign-origin> · `main` @ `1fe0ae2` (v1.3.10, 2026-12-14) · AGPL-3.0
> **สเปกเกม:** ข้อความออกแบบของเจ้าของโปรเจกต์ (Sovereign Origin OS — Diegetic OS Simulation / Survival Management)

---

## กฎเหล็ก (บังคับทุกเฟส — ห้ามข้าม)

1. **ทุกเฟสที่พัฒนาเสร็จ ต้อง `git commit` + `git push origin main` ขึ้น GitHub ทันที ก่อนปิดงาน** — เพื่อให้ agent ตัวอื่น (หรือคนอื่น) โคลนแล้วทำงานต่อได้ทันทีหากโควตาของ agent ปัจจุบันหมด
2. **อัปเดต `QUEUE.md` (ไฟล์นี้) + `STATUS.md` ทุกครั้งที่จบเฟสหรือจบงานก้อนใหญ่** แล้ว commit รวมกับงานรอบนั้นหรือ commit ตามหลังทันที — สถานะในคิวต้องตรงกับ `main` ล่าสุดเสมอ
3. **ห้ามทิ้งงานค้างในเครื่องโดยไม่ push** — ถ้าโควตาใกล้หมด ให้หยุดที่จุดที่โค้ดยังรัน/เทสต์ยังผ่าน เขียนสรุปในหัวข้อ "Handoff" ท้ายคิว แล้ว push ทันที
4. **ทุกเฟสต้องมี "ด่านผ่าน" (Definition of Done) ที่ตรวจซ้ำได้** — ระบุในคิวว่าตรวจอย่างไร ผ่านหรือไม่ผ่าน
5. **append-only** — ห้ามลบประวัติในหัวข้อ "บันทึกการส่งมอบ" ให้เพิ่มต่อท้ายเสมอ
6. **รูปแบบ commit:** `feat|fix|docs|test|chore(scope): สรุปสั้น ๆ` (เช่น `feat(p1): energy schematic + relay toggles`) — ระบุเลขเฟส (`p1`, `p2`, ...) ด้วยถ้าเกี่ยวกับเฟสไหน

---

## สถานะเฟส

| เฟส | ขอบเขต | สถานะ | DoD | หลักฐาน |
|---|---|---|---|---|
| **P1 — Playable Skeleton** | OS Shell ถาวร, Time loop `PAUSE/1X/2X/4X`, แท็บ `COMMAND` + `ENERGY` + `FARM` เต็ม, แท็บ `WAR-ROOM`/`AI`/`LIFE & OPS` เป็นโครงพร้อมปุ่มพื้นฐาน, Rule Engine 4 กฎตั้งต้น, `localStorage` autosave, i18n TH/EN | ✅ เสร็จ | Shell ครบ 4 ส่วน, กฎ IF–THEN ทำงาน, รีเฟรชแล้ว state เดิม, 1440×900 ไม่ล้น | `tests/simulation.test.mjs`, `tests/rules.test.mjs`, `tests/state.test.mjs`, `.qa/run-layout.mjs` |
| **P2 — Crisis & Ops Loop** | `WAR-ROOM` (Canvas CCTV thermal + Alert Fanout + Countdown + Decision matrix), Crisis Event Deck 8 เหตุการณ์, Watchdog ทุก 1 ชม.เกม, Backup 03:00 + Restore Drill, Wellbeing/Skills เต็ม, เงื่อนไขชนะ/แพ้ครบ | ⬜ ยังไม่เริ่ม | เล่นถึง Day 30 และเกิดเงื่อนไขชนะ/แพ้ได้จริง | — |
| **P3 — AI Node & Soundscape** | แท็บ `AI` เต็ม (3B/8B/14B + คิวงานที่กินวัตต์/RAM จริง), Rule Editor เพิ่ม–ลบ + Simulation Preview กัน oscillation, `audio.js` ครบ 6 กลุ่มเสียง + ปุ่ม Mute | ✅ เสร็จ | คิวงาน AI จริง + VRAM/RAM/วัตต์ตามงาน, Rule Editor 4→8→12 ช่อง + PREVIEW 3 ชม.จับ oscillation, เสียง 6 กลุ่ม + ambience day/night/storm, เทสต์/check/sim/QA ผ่าน | `tests/ai.test.mjs`, `tests/ruleEditor.test.mjs`, `tests/audio.test.mjs`, `.qa/run-p3.mjs` |
| **UI — Minimal Industrial Console** | ธีม industrial ใน `styles/tokens.css`, Canvas Theme Bridge, ตัดม่วง/glow/pill, `tabular-nums`, กวาด copy TH/EN, QA 1440×900 + 1280×800 | ✅ เสร็จ (push แล้ว) | test/check ผ่าน, layout 6 แท็บ 3 ขนาด docOK, contrast 0 ต่ำ, ไม่มี hex ใน `src/ui/` | `npm test` 56/56, `npm run check` 121/121, `.qa/run-layout.mjs`, `.qa/contrast.mjs`, `.qa/run-p2/p3/p4.mjs` |
| **P4 — Balance & Polish** | Balance Day 1–90, ตรวจสกรีนช็อต 1440×900 + 1920×1080, คีย์ลัด `1–6`/`Space`, โหมด TH/EN ครบทุกข้อความ, Deploy GitHub Pages | ✅ เสร็จ (push แล้ว `ffa3580`) | sim 4 กลยุทธ์ × หลาย seed, คีย์ลัด + input/repeat guard ผ่าน QA, EN scan 6 แท็บไม่มีคีย์ดิบ/ไทยหลุด, README อัปเดต, Pages live 200 (workflow success) | `npm test` 56/56, `npm run check` 121/121, `npm run sim`, `.qa/run-p4.mjs` |
| **Steam — S1 Platform-ready Core** | Achievement 20 รายการ (global store), `window.SovereignPlatform` bridge v1, random seed ต่อ New Game, settings volume + reduce motion, แผนเชิงพาณิชย์ `docs/steam/STEAM_PLAN.md` | ✅ เสร็จ (S1 commit ถัดจาก `4acc348`) | test/check/sim/QA ผ่าน, LIFE & OPS 3×2 ไม่ล้น, bridge ได้ `ready` + `unlock`, seed ใหม่ทุก New Game + persist, settings persist ข้าม reload/New Game | `tests/achievements.test.mjs`, `npm test` 65/65, `npm run check` 126/126, `.qa/run-s1.mjs` 26/26, `.qa/run-layout.mjs` |
| **Steam — S2 Web Release Polish** | Save export/import JSON, PWA (`manifest.webmanifest` + `sw.js` + CSP), gamepad/Steam Deck, About/Privacy/License modal, QA harness ใน `scripts/qa/` | ✅ เสร็จ (S2 commit ถัดจาก `2adaa70`) | test/check/sim/QA ผ่าน, export→fresh run→import round-trip, invalid import ไม่แตะ state, service worker ออฟไลน์ reload ได้, gamepad A/B/START/LB/RB/D-pad ทำงาน, About หยุดเวลา + พอดี 1440/1280 | `tests/saveio.test.mjs`, `tests/gamepad.test.mjs`, `npm test` 80/80, `npm run check` 176/176, `scripts/qa/run-s2.mjs` 59/59, `scripts/qa/run-s1.mjs` 26/26, `scripts/qa/run-layout.mjs` |
| **Steam — S3a Desktop Wrapper Skeleton** | Electron ใน `desktop/` แยกแพ็กเกจ (root ยัง zero-dep), scheme `app://sovereign-origin/` + hardened window, preload ฉีด `window.SovereignPlatform` v1 + `window.SovereignStorage`, save adapter JSON ใน `userData` + migration จาก `localStorage` + corrupt backup, Steamworks mapping แบบ opt-in (ไม่ผูก SDK), `npm run smoke` | ✅ เสร็จ (S3a commit `feat(s3)` ถัดจาก `274d65b`) | `npm test` 98/98 (14 ไฟล์), `npm run check` 221/221, `npm run smoke` `ok:true` ทั้ง dev root และ `desktop/web` ที่ sync แล้ว (origin `app://sovereign-origin`, platform `desktop`, save file เขียนจริง, `consoleErrors: []`); เว็บ regression: S2 59/59, S1 26/26, layout `errors: []` | `desktop/test/*.test.cjs`, `tests/desktopStorage.test.mjs`, `npm run check` group 10 |
| **Sprint S4 — Cyber Defense Module (real protection + futuristic HUD)** | WAR-ROOM sub-view `CYBER DEFENSE` (คง Shell 6 แท็บ): `src/cyber.js` ไปป์ไลน์ HTTP จริง 5 ชั้น (rate limit 5/8s → canonical → WAF → param → HMAC + nonce replay guard), 8 attack presets, 5 honest toggles + weighted posture, IDS corpus 28 แถว + metrics, Web Crypto lab PBKDF2 100k + AES-256-GCM, signed command workflow, Sentinel Grid Canvas 2D, `styles/cyber.css` ธีม cyan HUD, TH/EN | ✅ เสร็จ (S4 commit `feat(s4)` ถัดจาก `2cac90c`) | `npm test` 123/123 · `npm run check` 250/250 · `npm run sim` PASS · `npm run qa:cyber` 130/130 (`errors: []`), 130 checks ครอบ pipeline/verdict, toggles, IDS, burst 429, crypto + HMAC ตรวจซ้ำด้วย `node:crypto`, TH/EN, reload persistence, layout 1440×900/1280×800/1920×1080 | `tests/cyber.test.mjs` (25), `scripts/qa/run-cyber.mjs`, `.qa/cyber-*.png` |
| **Sprint S5 — Cyber Defense Consequences (game impact)** | ผลจากแท็บ CYBER DEFENSE ส่งผลต่อเกมจริง: `src/cyberImpact.js` (โจมตี 7 แบบ, ประเมินซิงก์ตามไปป์ไลน์จริง, ความเสี่ยงตาม posture 2–27%/ชม.), `stepCyberThreat` รายชั่วโมงแบบ deterministic, บทลงโทษจริง (อาหารแห้ง 8%/cap 12k, น้ำ 150 L, stress, รีเลย์ FREEZER 90 นาที, คอนเทนเนอร์ 60 นาที, คำสั่งปลอมตัดรีเลย์ 45 นาที, แบต 5%), bench breach จาก SEND/BURST/SIGNED/TAMPER/REPLAY, UI impact line + breach chip + "ผลต่อเกม", alert critical, TH/EN | ✅ เสร็จ (S5 commit `feat(s5)` ถัดจาก `bb9369f`) | `npm test` 141/141 · `npm run check` 262/262 · `npm run sim` PASS เลขเดิม · `npm run qa:cyber-impact` 19/19 (`errors: []`) · `npm run qa:cyber` 130/130 · layout 18/18 `docOK` | `tests/cyberImpact.test.mjs` (18), `scripts/qa/run-cyber-impact.mjs`, `src/cyberImpact.js` |
| **Sprint S6 — Incident Zero (10-minute opening demo)** | เดโมเปิดเกม: new game ใหม่เริ่มด้วย `state.incident` active + แนวป้องกัน cold-start ปิดทั้ง 5 ชั้น, deadline 240 นาทีเกม (06:00→10:00), การโจมตี 4 คลื่น (`traversal`/`sqli`/`forged`/`burst`) ตัดสินด้วย `simulateAttack` จริง, คลื่นที่ทะลุลงโทษจริงผ่าน `applyCyberBreach` (S5), บล็อกครบ → +40 XP + `stats.incidentZeroWins`, ข้ามได้, ปุ่ม `INTERCEPT` ในแถบ incident ของการ์ด live-fire, `?incident=0` ปิดเดโมสำหรับ QA/เทสต์; i18n TH/EN, `sw.js` cache 45 | ✅ เสร็จ (S6 commit `feat(s6)` ถัดจาก `2016b51`) | `npm test` 155/155 · `npm run check` 277/277 · `npm run sim` PASS เลขเดิมทุกตัว · `npm run qa:incident` 19/19 (`errors: []`) ครอบ cold-start, lost (น้ำ −150 L, อาหารแห้ง −8%, รีเลย์ถูกตัด, 4 breaches), reload, won (+40 XP, 4/4), 1280×800 ไม่ล้น, skip · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:layout` 18/18 · `qa:s1` 26/26 · `qa:s2` 59/59 | `src/incidentZero.js`, `tests/incidentZero.test.mjs`, `scripts/qa/run-incident-zero.mjs`, `scripts/check.mjs` ส่วน `[13]` |
| **Sprint S7 — Obsidian Depth (futuristic graphics pass + plan update)** | ยกระดับกราฟิกทั้งเกมให้ล้ำขึ้นโดยไม่แตะ layout: `styles/fx.css` (ambient grid/glow backdrop, topbar/rail/bottombar แบบกระจกเรืองแสง, การ์ดมีมิติ + corner light + hover glow, ปุ่ม/แท็บ active glow, boot overlay ใหม่, cyber header light sweep ที่เคารพ reduced-motion), `src/ui/sentinel.js` เพิ่มมิติ Canvas: vanishing-point deck, hex data streams สองข้าง, วงโคจรเอียง 3D รอบ core — ยังผูกกับ verdict จริง; `index.html` + `sw.js` (cache 46) + `scripts/check.mjs` ส่วน `[14]` | ✅ เสร็จ (S7 commit `feat(s7)` ถัดจาก `f8288b7`) | `npm test` 155/155 · `npm run check` 289/289 · `npm run sim` PASS เลขเดิม · `qa:layout` 18/18 `docOK=true` `errors: []` (1440×900 / 1920×1080 / 1280×800) · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:s1` 26/26 · `qa:s2` 59/59; ตรวจภาพหน้าจอจริง `.qa/1440-command.png`, `.qa/1440-warroom.png`, `.qa/cyber-s7.png` | `styles/fx.css`, `src/ui/sentinel.js`, `scripts/check.mjs` ส่วน `[14]` |
| **Sprint S8 — Cyber Depth 3D Layer** | เลเยอร์ pseudo-3D หลังการ์ด CYBER DEFENSE (Canvas 2D ไม่ใช้ WebGL/raster): อุโมงค์ perspective ไหลเข้าหากล้อง, ด่านป้องกัน 5 ชั้นลอยตามแกนความลึก (เขียว=เปิด/แดง=ปิด ตาม toggle จริง), แพ็กเก็ต ambient, pulse จาก verdict จริง (หยุดที่ด่านที่บล็อก หรือ ripple แดงถ้าทะลุ), parallax ตาม pointer, respect reduce-motion; การ์ด cyber โปร่งแสง + blur เล็กน้อย; ไม่แตะ logic/สมดุล/state | ✅ เสร็จ (S8 commit `feat(s8)` ถัดจาก `47bc2b9`) | `npm test` 155/155 · `npm run check` 300/300 · `npm run sim` PASS เลขเดิม · `npm run qa:cyber-depth` 10/10 (`errors: []`) ครอบ mounted/painted/animated/parallax/live-fire/reduce-motion frozen/1440×900/1280×800 · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:s1` 26/26 · `qa:s2` 59/59; ตรวจภาพ `.qa/cyber-s8.png`, `.qa/cyber-s8-pulse.png` | `src/ui/cyberDepth.js`, `scripts/qa/run-cyber-depth.mjs`, `scripts/check.mjs` ส่วน `[15]` |
| **Sprint S9 — Motion System** | motion tokens กลางใน `styles/tokens.css` (`--m-fast 120ms`, `--m-base 220ms`, `--m-slow 420ms`, `--m-chart 620ms`, `--ease-out`), `src/ui/motion.js` (`animateNumber`/`easeOutCubic`/`reducedMotion`), ตัวเลข topbar + COMMAND KPI + cyber posture/HUD score tween ไปหาค่าจริงจาก state, กราฟ 24 ชม. (COMMAND + ENERGY) draw-in ครั้งแรกที่เห็น, progress bar ใช้ token กลาง, reduce-motion (OS หรือปุ่มใน LIFE & OPS) = ค่าจบ/ภาพนิ่งทันที; ไม่แตะ logic/สมดุล/state/layout | ✅ เสร็จ (S9 commit `feat(s9)` ถัดจาก `26d93e8`) | `npm test` 155/155 · `npm run check` 316/316 · `npm run sim` PASS เลขเดิม · `npm run qa:motion` 10/10 (`errors: []`) ครอบ tokens/animateNumber tween จริง/กราฟ draw-in/reduce-motion snap+frozen/1440×900 · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:s1` 26/26 · `qa:s2` 59/59 | `src/ui/motion.js`, `scripts/qa/run-motion.mjs`, `scripts/check.mjs` ส่วน `[16]` |
| **Sprint S10 — CAM-01 Layered World** | อัปเกรดกล้อง CAM-01 (`src/ui/charts.js` `drawCctv`) เป็นฉาก pseudo-3D หลายชั้น Canvas 2D ล้วน: ท้องฟ้าไล่ตามเวลาจริง (รุ่งเช้า/กลางวัน/พลบ/กลางคืน) + ดวงอาทิตย์/ดวงจันทร์/ดาว, เทือกเขา 2 ชั้น + depth fog, โรงเรือน/แปลงผัก/ถังน้ำ/โรงยาม/รั้ว perspective, เงาเคลื่อนตามดวงอาทิตย์จริง, เมฆ/หมอก/ฝน/ฟ้าผ่าตามอากาศจริง, light shafts, เป้าหมาย (จำนวนตามฝูงจริง) + คนงานเดินแปลง, โหมดกล้อง AUTO / DAYLIGHT / NIGHT VISION / THERMAL (ปุ่มสลับใน CAM-01), offscreen cache ชั้นนิ่ง, reduce-motion = ฉากนิ่ง; ไม่แตะ logic/สมดุล/state/save/layout | ✅ เสร็จ (S10 commit `feat(s10)` ถัดจาก `078c3fa`) | `npm test` 155/155 · `npm run check` 332/332 · `npm run sim` PASS เลขเดิม · `npm run qa:cam` 13/13 (`errors: []`) ครอบ mounted/painted/cache, frame time avg 1.18ms max 2.67ms (< 6ms), เวลา 12:00 DAY vs 22:00 NV, 3 โหมดภาพต่างกัน, STORM vs SUNNY, crisis overlay, reduce-motion นิ่ง, 1440×900 + 1280×800; ภาพ `.qa/cam-day.png`, `.qa/cam-mode-nv.png`, `.qa/cam-mode-thermal.png`, `.qa/cam-storm.png`, `.qa/cam-crisis.png` · `qa:motion` 10/10 · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:s1` 26/26 · `qa:s2` 59/59 | `src/ui/charts.js`, `src/ui/warRoom.js`, `src/main.js`, `styles/tokens.css`, `src/i18n.js`, `scripts/qa/run-cam.mjs`, `scripts/check.mjs` ส่วน `[17]` |
| **Sprint S11 — Data-viz Depth** | กราฟ 24 ชม. เรืองแสง + หัวเส้น pulsing + crosshair ตามเมาส์โชว์ค่าจริง + marker crisis/blackout; power-flow particles บน ENERGY schematic ตาม Watt จริง (solar → MPPT → battery → inverter → bus → relays); arc gauge (SOC/RUNWAY ที่ COMMAND, STRESS ที่ LIFE) ผูกค่าจริง; reduce-motion หยุด particles/pulse; ไม่แตะ logic/สมดุล/state/save schema | 🚧 กำลังทำ (เริ่มแล้ว 2026-12-19 ถัดจาก S10 `686188f`) | สำรวจโค้ด/ออกแบบเสร็จ: `charts.js` (drawPowerChart/drawSocLoadChart), `energy.js` (SVG schematic + ยังไม่มี frame hook), `command.js` (KPI tiles + socChart), `lifeOps.js` (stress meter), `simulation.js` (history `{t,solarW,loadW,soc}`, `E.solarW/mpptW/netW/inv.loadW`, relays), `crisis.log` + `alerts` (marker); ร่าง `src/ui/dataviz.js` (`flowEdges`/`drawPowerFlow`/`drawArcGauge`) ไว้ใน workspace แล้ว — **ยังไม่แก้ไฟล์ใน repo**; ยังไม่รัน test/QA | `src/ui/dataviz.js` (planned), `src/ui/charts.js`, `src/ui/energy.js`, `src/ui/command.js`, `src/ui/lifeOps.js`, `styles/components.css`, `sw.js`, `scripts/check.mjs` `[18]`, `scripts/qa/run-dataviz.mjs` |
| **แผนกราฟิก S9–S13 (S9–S10 ✅ · S11 🚧 · S12–S13 ⬜)** | แผนพัฒนากราฟิกให้ล้ำตามแนว diegetic OS: **S9** Motion System (motion tokens, ตัวเลข/graph animation, reduce-motion), **S10** CAM-01 Layered World (hero view: ฉาก pseudo-3D หลายชั้น + อากาศ/เวลา/โหมดกล้องจริง), **S11** Data-viz Depth (กราฟเรืองแสง + power-flow diagram + arc gauges), **S12** Cinematic Boot + Title Screen, **S13** Steam Store Kit & Trailer pipeline; รายละเอียด/DoD/ความเสี่ยงใน `docs/steam/GRAPHICS_PLAN.md` | 🟡 กำลังทำ (S9–S10 ✅ · S11 🚧 กำลังทำ) | เอกสารแผนครบ 5 สปรินต์ พร้อมลำดับ/เกณฑ์ตรวจรับร่วม; ยังไม่มีโค้ด/QA ของ S9–S13 | `docs/steam/GRAPHICS_PLAN.md` |
| **Steam — S3b + M4–M5** | S3b installer Windows + icon + SteamPipe depot + Steamworks live/Cloud (หลังปรึกษาทนาย), M4 store assets/trailer + ข้อความร้าน + public privacy URL + Coming Soon, M5 launch | ⬜ S3b เหลือเฉพาะที่ต้องมีบัญชี/เครื่องมือภายนอก · M4–M5 ยังไม่เริ่ม | ดู `docs/steam/STEAM_PLAN.md` §3 M3 S3b + M4 + M5 และ `desktop/README.md` | — |

---

## งานด่วน — Next up สำหรับ agent คนถัดไป

> อ่าน `AGENTS.md` → `STATUS.md` → ไฟล์นี้ → `docs/steam/STEAM_PLAN.md` → `git log --oneline -15` แล้วเริ่มจากหัวข้อแรกที่ยัง `[ ]` ในส่วนที่ยังไม่ ✅

1. **Steam S3b (ต้องมีทรัพยากรภายนอก):** installer Windows + icon + SteamPipe depot + ทดสอบเครื่องสะอาด; Steamworks live/Cloud (ต้องมี Steamworks App ID + ติดตั้ง `steamworks.js` + ปรึกษาทนายก่อนผูก SDK; v1.0 DRM-free) — ยังคงสถานะค้างอย่างตรงไปตรงมา
2. **Steam M4 → M5:** store assets (capsule/logo/screenshot/trailer) + ข้อความร้าน TH/EN + public privacy policy URL + Coming Soon ≥ 2 สัปดาห์ → Build Review → ตั้งราคา/regional → เปิดขาย (กด Release เอง)
3. ทุกครั้งที่จบงานก้อนใหญ่: รัน `npm test` + `npm run check` → commit → push → อัปเดต `QUEUE.md`/`STATUS.md`/`DEVLOG.md` → push อีกครั้ง (หรือ commit รวม)
4. รายงาน URL ของ GitHub Pages: <https://krisakornutama.github.io/sovereign-origin-game/> · แผนเต็ม: `docs/steam/STEAM_PLAN.md` · checklist: `docs/STEAM_LAUNCH_CHECKLIST.md`

---

## เฟส 1 — Playable Skeleton

**ด่านผ่าน (DoD):** เปิดเกมแล้วปล่อยเวลาเดินจริง — แบตฯ ลด/ชาร์จตามแดดและสภาพอากาศจริง, สับรีเลย์ตู้แช่ OFF แล้วอุณหภูมิพุ่งข้าม 8°C จนอาหารสดเน่าได้จริง (Runway ลด), กฎ IF–THEN ทำงานเอง, รีเฟรชหน้าแล้ว state กลับมาที่เดิมจาก `localStorage`, หน้าจอ 1440×900 พอดีโดยไม่ต้องเลื่อนแนวตั้ง

- [ ] โครงไฟล์ตามสเปก (`index.html`, `styles/tokens.css|layout.css|crisis.css`, `src/main.js|state.js|simulation.js|rules.js|events.js|ops.js|audio.js`, `src/ui/*.js`)
- [ ] Seed snapshot จาก schema จริงของ `sovereign-origin` (`data/seed/sovereign-origin.seed.json` + provenance)
- [ ] OS Shell ถาวร: Top Status Bar (ชื่อ OS, DAY/HH:MM, อากาศ+อุณหภูมิ, RUNWAY, BATT%, HP, STRESS, ปุ่ม `[PAUSE][1X][2X][4X]`, ปุ่ม Mute, สลับ TH/EN), Left Sidebar Rail 6 แท็บ + จุดแจ้งเตือน, Bottom Container Strip (`API`, `DB`, `EMQX`, `MEM`, `SYS HEALTH`, `AUTO-RECOVERY`)
- [ ] Time Loop: tick = 1 นาทีในเกม, 1X = 1 วันเกม ≈ 6–8 นาทีจริง, `PAUSE/1X/2X/4X`, คีย์ลัด `Space`
- [ ] สภาพอากาศ 4 แบบ (`SUNNY=1.0`, `CLOUDY=0.55`, `HEAVY_RAIN=0.20`, `STORM=0.08`) + พยากรณ์ 3 วัน + อุณหภูมิรายวัน
- [ ] `ENERGY`: SVG Power Flow (Solar 2.2kW → MPPT → LiFePO4 48V → Inverter 3.5kW → 5 รีเลย์), สวิตช์รีเลย์จริง, กราฟ 24 ชม. Solar vs Load บน Canvas 2D, Rule Engine 4 กฎตั้งต้น (เปิด/ปิดได้), Manual Override (SOC < 10%)
- [ ] `COMMAND`: 4 KPI (Runway, Battery, Freezer, Containers), กราฟแนวโน้ม 24 ชม., Feed แจ้งเตือน, Quick Override, พยากรณ์อากาศ 3 วัน
- [ ] `FARM`: แปลงปลูก 5 แปลง (ความชื้น, NPK, ระยะโต, สุขภาพ), เล้าไก่ (ไข่/อาหาร/ความเครียด), ปุ๋ยหมัก, ตู้แช่/คลังอาหาร (`Freezer °C`, ของสด/แห้ง, spoilage > 8°C), เกจ Survival Runway
- [ ] `WAR-ROOM`, `AI`, `LIFE & OPS`: โครงหน้าตาตรงธีม + ค่าที่ผูกกับ state จริง + ปุ่มพื้นฐาน (เต็มในเฟส 2/3)
- [ ] `audio.js` stub ทำงานได้ (ปุ่ม Mute) — เสียงรีเลย์/แจ้งเตือน/Ambience พื้นฐาน
- [ ] `localStorage` autosave + โหลดกลับ + `NEW GAME`
- [ ] Unit tests (node --test) ของ simulation/rules + `npm run sim` headless 90 วันไม่มี NaN/ค่าเพี้ยน
- [ ] สกรีนช็อตตรวจ 1440×900 (ไม่ล้นแนวตั้ง) และ 1920×1080
- [ ] GitHub Pages deploy ผ่าน Actions

## เฟส 2 — Crisis & Ops Loop

> **สถานะ 2026-12-18:** P2.1–P2.6 ครบทั้ง 8 เหตุการณ์ (Storm Outage, Perimeter Breach, Thermal Spike, Sensor Drift, Service Crash, Supply Freeze, Blight Outbreak, Battery Thermal Alert)
>
> **แผนที่ลงมือ (ทำแล้ว):** P2.1 `stepEvents`/state.crisis/queue cap 2 → P2.2 Decision Matrix + countdown + timeout fallback → P2.3 เอฟเฟกต์ 4 เหตุการณ์ (relay restore, cool boost, charge throttle, container DOWN/restore) → P2.4 ผลของ stress>70 / sleepDebt>4h ต่อเวลาซ่อม (+40%) + confirm modal ที่หยุดเวลา → P2.5 ต่อ container DOWN เข้า LIFE & OPS / sys health / backup → P2.6 `tests/events.test.mjs` + sim 90 วัน + QA 1440×900

- [x] Crisis Event Deck 8 เหตุการณ์ — ครบ 8/8 (Storm Outage, Perimeter Breach, Thermal Spike, Sensor Drift, Service Crash, Supply Freeze, Blight Outbreak, Battery Thermal Alert) + เงื่อนไขสุ่มเกิดตามฤดูกาล/เวลา/สภาพอากาศ
- [x] `WAR-ROOM`: แบนเนอร์วิกฤต, Vision AI Camera Feed บน Canvas 2D (thermal/night vision + bounding box + radar + ฝน + เอฟเฟกต์ตามวิกฤต), Alert Fanout (`TELEGRAM`/`LINE`/`DISCORD`), Decision Matrix 2–3 ทางเลือก + Countdown ต่อเหตุการณ์
- [x] `ops.js`: Watchdog ทุก 1 ชม.เกม ตรวจ `API`, `DB`, `EMQX`, `VISION AI`; Auto-Backup เวลา `03:00` (ไฟดับ/DB ค้าง = FAILED); `RUN RESTORE DRILL` → บัฟ Verified Backup
- [x] `LIFE & OPS` เต็ม: Wellbeing (Stamina/HP, Focus, Stress, Sleep Debt) + `[REST 6H]` `[MEDITATION]` `[STUDY SKILL]`, Skills 4 สาย + XP/เลเวล, container tiles จริง, uptime, backup freshness
- [x] ตัวคูณ Stress/Sleep Debt: `Stress > 70` หรือ `Sleep Debt > 4h` → Focus ลด, เวลาซ่อมนานขึ้น +40%, คำสั่งสำคัญ (Manual Override) ต้องยืนยันซ้ำ
- [x] Fail states ครบ 3 เงื่อนไข + Victory ครบ 90 วัน (`Runway >= 30`, containers ครบ, `HP > 0`) + Endless Mode
- [x] Alert dedupe/cooldown แบบ `AlertEvent.event_key` + `sent`/`suppressed`

## เฟส 3 — AI Node & Soundscape

- [x] แท็บ `AI`: เลือก `3B / 8B / 14B`, คิวงาน (`Forecasting`, `Crop Diagnosis`, `Auto-Rule Suggest`, `Log Audit`), เกจ VRAM/RAM, วัตต์ไฟจริง (ผูกกับรีเลย์ `AI_NODE`), `adviceAccuracy` — `src/ai.js` คิว 1 active + 3 pending, งานกินไฟ base×wFactor และ RAM/VRAM เพิ่มจริง melalui `aiUsage`, หยุดเมื่อ AI_NODE ปิด/ไฟดับ, ผลลัพธ์ forecast/diagnosis/suggestions/audit เขียนลง state + XP + activity/alert, ปุ่ม RUN/CANCEL/ADD RULE
- [x] Rule Editor เพิ่ม/แก้/ลบเองได้ (AND/OR, เงื่อนไข/คำสั่งครบตามสเปก) + ขยายช่องกฎ 4→8→12 ตามสกิล `SOLAR & IOT` — ฟอร์มใน ENERGY (ชื่อ, 1–2 เงื่อนไข, AND/OR, 4 คำสั่ง), ลบได้เฉพาะ custom, `normalizeCustomSpec` ตรวจความถูกต้องครบ, capacity ตาม solar lv
- [x] Simulation Preview ตรวจจับ oscillation (อิงแนวคิด `relay-guard` ของ repo จริง) — `src/rulePreview.js` โคลน state รัน `stepMinute` 180 นาที, นับ rule fires + relay toggles, ธง oscillation เมื่อ toggle ≥4 หรือ fires ≥8; ปุ่ม PREVIEW แสดงผล และ CREATE ปฏิเสธกฎที่ oscillation
- [x] `audio.js` ครบ 6 กลุ่ม: Ambience, คลิกรีเลย์, Info/Warn/Critical, ไซเรนตู้แช่/นับถอยหลัง, ฝน/ฟ้าร้อง, Backup/Level Up — เพิ่ม `jobDone`, `countdown`, `freezerSiren`, `setAmbience(day/night/storm)` ตามเวลา/อากาศ, hooks ใน main (BACKUP_OK→backupArpeggio, CRISIS critical→siren, countdown ≤5 นาที, AI job→jobDone)
- [x] DoD 2026-12-18: `npm test` 56/56, `npm run check` 108/108, `npm run sim` 90 วัน steward victory (runway 57.0d, 0 blackout), QA 6 แท็บ 1440/1920/1280 ไม่ล้นจอ/no console error; `.qa/run-p3.mjs` ยืนยัน AI job audit (2/45 นาที) จบจริง + results แสดง, Rule Editor preview/create/delete ผ่าน, เอกสาร 1440×900 พอดี

## เฟส 4 — Balance & Polish

- [x] Headless balance 90 วัน หลายกลยุทธ์ (idle / steward / farmer / careless) — default seed: idle defeat Day 5.1 (BURNOUT), careless Day 2.5 (cold chain), farmer Day 75.6 (STARVATION, 13 blackouts, ~111k kcal spoiled), steward victory Day 90 (runway 57.0d, 0 blackout); หลาย seed (1, 7, 12345, 424242, 999) steward victory ทุกครั้ง farmer แพ้ทุกครั้ง — ตัวเลขสมดุลแล้ว ไม่ต้องปรับ mechanic
- [x] ตรวจ 1440×900 + 1920×1080 ทุกแท็บ + responsive 1280 — `.qa/run-layout.mjs` 6 แท็บ × 3 ขนาด `docOK=true`, `errors: []`; แก้ label ฟอร์ม Rule Editor เป็น 9px + contrast ขึ้น, view ภาพ `/qa/p4-1440-command-en.png`
- [x] TH/EN ครบทุกข้อความ — แก้ Thai leak ในโหมด EN (`farm plot location` เป็น Zone A, `warRoom STANDBY`, `delete rule aria-label`), boot screen ตามภาษาที่บันทึก (`Booting subsystems…`), `check.mjs` เพิ่ม placeholder parity + Thai leak scan; EN scan 6 แท็บ `rawKeys [] bad [] thai []`
- [x] คีย์ลัด `1–6` สลับแท็บ, `Space` หยุดเวลา, ปุ่ม mute — มีอยู่แล้ว + เพิ่ม guard `e.repeat`/modifier/shift, กันชน input/select/button; `.qa/run-p4.mjs`: TABS 1–6 ถูกต้อง, SPACE 1→0→1, hold Space toggle เดียว, พิมพ์ในช่อง name ไม่เปลี่ยนแท็บ/ความเร็ว
- [x] README สมบูรณ์ + ลิงก์กลับ `sovereign-origin` + Deploy GitHub Pages — rewrite README ครอบคลุม P1–P4, ตัวเลขจริง, โครงสร้าง, QA, hosting; `.github/workflows/pages.yml` ทำงานสำเร็จล่าสุดที่ `8495d50`, เว็บ live HTTP 200 (deploy รอบใหม่อัตโนมัติเมื่อ push)

## Steam Commercial Release — แผน M0–M5 (รายละเอียดเต็มใน `docs/steam/STEAM_PLAN.md`)

> เป้าหมาย: นำเกมเว็บ static ขึ้นขายบน Steam โดยคงข้อจำกัดเดิม (vanilla HTML/CSS/JS, runtime 0 dependency, ไม่มี build step ของตัวเกม, ไม่มีภาพ raster ในเกม) · AGPL-3.0-only · **DRM-free** ไม่ใส่ SteamStub · Steamworks SDK อยู่นอกโค้ดเกม (bridged ผ่าน `window.SovereignPlatform` v1) · wrapper แนะนำ **Electron** (ตัดสินใจก่อน S3)

### S1 — Platform-ready core ✅ (2026-12-18, commit `feat(s1)` ถัดจาก `4acc348`)

- [x] `src/achievements.js`: 20 achievements (predicate จาก stat/state จริง), global store แยกคีย์ `sovereign-origin-os.achievements.v1` (รอด New Game), toast + `jobDone`, boot retro-grant แบบเงียบ
- [x] `src/platform.js`: `window.SovereignPlatform` v1 (`ready`, `unlockAchievement`, `setStat`, `quit`) — no-op บนเว็บ, กัน exception, mirror unlock
- [x] seed สุ่ม 32-bit ต่อ New Game (`randomSeedInt`/`formatSeedInt`) + แสดงใน LIFE & OPS และ end modal; ช่วยให้อากาศ/วิกฤตต่างกันทุกครั้ง
- [x] settings: `volume` (0–1 ผูก `BASE_GAIN × volume`, mute ชนะ) + `reduceMotion` (`html[data-reduce-motion="on"]` ปิด animation/transition), persist, New Game เก็บค่า
- [x] LIFE & OPS 3×2: การ์ด SYSTEM SETTINGS + ACHIEVEMENTS (20 badge + tier + tooltip), `stats.victories` นับตอนชนะ
- [x] TH/EN ครบ + `check.mjs` ตรวจ achievement keys + `tests/achievements.test.mjs`
- [x] `docs/steam/STEAM_PLAN.md` (M0–M5, pricing, AGPL stance, bridge contract, QA matrix, marketing calendar)
- **DoD:** `npm test` 65/65 · `npm run check` 126/126 · `npm run sim` PASS · `.qa/run-s1.mjs` 26/26 · layout 6 แท็บ × 3 ขนาด `docOK=true`, `errors: []`

### S2 — Web release polish ✅ (2026-12-18, commit `feat(s2)` ถัดจาก `2adaa70`)

- [x] Save export/import (`src/saveio.js`): envelope `sovereign-origin-save` v1 (`format`, `formatVersion`, `appVersion`, `exportedAt`, `save`, `achievements`) + รับ bare save, ตรวจ/repaired ด้วย `hydrateState`/`hydrateAchievements`, merge achievements, ไฟล์ผิด → toast + state เดิมไม่เปลี่ยน, ชื่อไฟล์ `sovereign-origin-save-0x<SEED>-dayNN.json`
- [x] PWA: `manifest.webmanifest` + `assets/icon.svg` + `sw.js` (cache `sovereign-origin-os-v1` 39 รายการ, stale-while-revalidate, offline uncached → 503) + CSP meta 11 directive (`default-src 'self'` … `worker-src 'self'`)
- [x] Gamepad API + Steam Deck (1280×800): `src/gamepad.js` standard mapping — A ยืนยัน · B ปิด/ถอย · START pause · LB/RB สลับแท็บวน · D-pad/left stick เลื่อน focus ring (deadzone 0.55, repeat 420/130ms)
- [x] About / Privacy / License modal ในเกม (`src/ui/about.js`, `src/version.js`): ปุ่ม info บน top bar, หยุดเวลา, TH/EN, ลิงก์ source/LICENSE/upstream `noopener noreferrer`; หน้า privacy สาธารณะ + URL → S4 ตอน store page
- [x] commit QA harness เข้า `scripts/qa/` (`cdp.mjs`, `run-layout.mjs`, `run-s1.mjs`, `run-s2.mjs`) + `npm run qa:layout|qa:s1|qa:s2`; artifact อยู่ `.qa/` (gitignore)
- **DoD:** `npm test` **80/80** · `npm run check` **176/176** · `npm run sim` PASS · `scripts/qa/run-s2.mjs` **59/59** · `scripts/qa/run-s1.mjs` **26/26** · layout 6 แท็บ × 3 ขนาด `docOK=true`, `errors: []`

### S3 — Desktop wrapper + Steamworks integration — S3a ✅ (2026-12-18, commit `feat(s3)` ถัดจาก `274d65b`) / S3b ⬜

**S3a — shipped:**
- [x] ตัดสินใจ wrapper: **Electron** — pin `electron@45.8.2` เป็น devDependency เดียวใน `desktop/package.json` (+ `package-lock.json`), root `package.json` ยัง zero-dep
- [x] โครง `desktop/` แยกจาก artifact เว็บ: `src/main.cjs` (scheme `app://sovereign-origin/` standard+secure, `resolveAppPath` กัน traversal, `contextIsolation:true` + `sandbox:true` + `nodeIntegration:false`, single instance, no menu, F11, ลิงก์นอกเปิด system browser, กัน webview), `src/preload.cjs`, `src/filestore.cjs`, `src/steam.cjs`, `src/bridge.cjs`, `src/protocol.cjs`, `scripts/sync-web.mjs`, `README.md`
- [x] `preload` ฉีด `window.SovereignPlatform` v1 (`desktop`; `steam` เมื่อเปิด SDK) + `window.SovereignStorage` ก่อน `main.js`; `src/store.js`/`src/achievements.js` เลือก shim ก่อน `localStorage` (เว็บไม่เปลี่ยน)
- [x] Save adapter: `<userData>/sovereign-origin-save.json` (`{version:1, updatedAt, values:{key:string}}`, atomic tmp+rename), migration คีย์ `sovereign-origin-os.save.v1` + `achievements.v1` จาก legacy `localStorage` ครั้งแรก, ไฟล์เสีย → `.corrupt-<ts>` + เริ่มใหม่, allowlist `sovereign-origin-os.*`
- [x] Steamworks mapping (opt-in): 20 ids → `ACH_<ID>`, stats → `STAT_*`, adapter ห่อ client แบบ `steamworks.js`; เปิดเฉพาะเมื่อมี `SOVEREIGN_STEAM_APP_ID` + ติดตั้ง `steamworks.js` เอง (ไม่ประกาศใน package.json / ไม่อยู่ใน repo) — ปรึกษาทนายก่อนผูก SDK
- [x] Tests: `desktop/test/filestore|steam|bridge.test.cjs` (14) + `tests/desktopStorage.test.mjs` (4); root `npm test` รันทั้งสองชุด; `scripts/check.mjs` group 10 (+15 checks รวม REQUIRED 14 ไฟล์)
- [x] Smoke จริง: `cd desktop && npm install && npm run smoke` → `SMOKE_RESULT ok:true` (boot เกมใน Electron จริง, origin `app://sovereign-origin`, save เขียนผ่าน UI click ลงไฟล์จริง, `consoleErrors: []`), ทดสอบซ้ำกับ `desktop/web` ที่ `npm run sync` แล้วก็ผ่าน
- **DoD S3a:** `npm test` **98/98** (14 ไฟล์) · `npm run check` **221/221** · `npm run smoke` `ok:true` (2 แบบ: dev root + synced `desktop/web`) · เว็บ regression: `run-s2` 59/59, `run-s1` 26/26, `run-layout` `errors: []`

**S3b — ยังค้าง (ต้องมีบัญชี/เครื่องมือ/คำปรึกษากฎหมาย):**
- [ ] installer Windows x64 + icon (สร้างจาก `assets/icon.svg` ตอน package — ไม่เก็บ raster ใน repo) + version info + electron-builder/Forge config + แนบ `LICENSE` / `LICENSES.chromium.html`
- [ ] ทดสอบติดตั้ง/เล่น/ออฟไลน์บนเครื่องสะอาด + SteamPipe depot
- [ ] Steamworks live (achievement ขึ้นใน Steam client จริง) + ตัดสินใจ Steam Cloud (Auto-Cloud ชี้ `sovereign-origin-save.json`) — หลังปรึกษาทนาย; v1.0 DRM-free

### Sprint S4 — Cyber Defense Module + Futuristic HUD ✅ (2026-12-19, commit `feat(s4)` ถัดจาก `2cac90c`)

> โมดูลป้องกันไซเบอร์ที่ **ทดสอบได้จริง** อยู่ในแท็บ WAR-ROOM เป็น sub-view `CYBER DEFENSE` (คงกฎ Shell 6 แท็บ — ไม่เพิ่มแท็บ/ไม่ซ้อนป๊อปอัป) · ไฟล์หลัก `src/cyber.js`, `src/ui/cyber.js`, `src/ui/sentinel.js`, `styles/cyber.css`, `tests/cyber.test.mjs`, `scripts/qa/run-cyber.mjs`

- [x] **Core (`src/cyber.js`, Node-safe, zero-dep):** 5 ชั้นป้องกัน `CYBER_DEFENSES` = `waf` 25 · `canonical` 20 · `param` 20 · `rateLimit` 15 · `hmac` 20 → `computePosture()`: 100/A, 75/B, 55/C, 80/B, 85/B, 0/F (≥90 A, ≥65 B, ≥45 C, ≥25 D, ต่ำกว่า F)
- [x] **ไปป์ไลน์คำขอจริง `processRequest`:** parse (`400 parse_malformed`) → rate limit (`429 rate_limited`, 5 คำขอ / 8,000 ms) → canonical path (ถอด percent-encoding ซ้ำ + normalize `..` → `403 canonical_traversal`) → WAF signatures (`403 waf_sqli|waf_xss|waf_cmdi|waf_proto|waf_traversal`) → parameterization (`neutralized 200 param_bound` เมื่อ WAF ปิดแต่ param เปิด) → HMAC command auth (`auth_ok`, `auth_missing`, `auth_bad_signature`, `auth_replay`, `auth_stale`; skew 60,000 ms, nonce cache 64, secret `sovereign-origin:command:v1:<worldSeed hex>`); counter รายชั้น + `incidents` cap 32 + `lastResult`
- [x] **Interactive attack range:** 8 presets (`clean,traversal,sqli,xss,cmdi,proto,forged,burst`), textarea raw request, SEND, BURST ×12 (`runBurst` → summary `burst_passed` หรือ `rate_limited` + burst stats), RESET RATE; ปุ่ม preset เติม raw ให้ผู้เล่นแก้เองได้
- [x] **Honest toggles:** ปิด WAF → SQLi ถูก neutralize ด้วย param (ไม่ execute) หรือผ่านเลยถ้าปิด param ด้วย; ปิด canonical → traversal double-encoded ผ่าน; ปิด rateLimit → burst ผ่าน 12/12; ปิด hmac → forged/replay ผ่าน; คืนค่าแล้วกลับมา 100/A
- [x] **IDS telemetry:** `IDS_CORPUS` 28 แถว (14 โจมตี `a01–a14` + 14 ปกติ), `computeIdsMetrics(defenses)` → TP/FP/FN/TN, precision, recall, F1, FPR, accuracy; เต็ม TP 14 / FP 2 (`b04`,`b08` เป็น trap ของ WAF ตื้น) / FN 0 / TN 12 → 87.5% / 100.0% / 93.3% / 14.3% / 92.9%; WAF off → TP 4/FN 10; canonical off → TP 12/FN 2 (`a10`,`a11`); ปิดทั้งคู่ → TP 0/FN 14 accuracy 50%; RUN SWEEP บันทึก `lastSweep` + `counters.sweeps`
- [x] **Web Crypto lab จริง:** PBKDF2-HMAC-SHA256 100,000 รอบ → AES-256-GCM (salt 16B, IV 12B, key 32B, AAD `sovereign-origin-os/cyber-lab/v1`), decrypt round-trip + tamper rejection + SHA-256 fingerprint ของคีย์; เก็บเฉพาะ summary ที่ sanitize (ไม่เก็บรหัสผ่าน/plaintext), error `crypto_bad_input`/`crypto_unavailable`; QA ตรวจซ้ำด้วย `node:crypto` (pbkdf2Sync/aes-256-gcm/createHmac)
- [x] **Signed command workflow:** SIGN → `POST /api/commands` + ts/nonce/sig (HMAC-SHA256 เหนือ `METHOD\nPATH\nTS\nNONCE\nBODY`), SEND SIGNED → `auth_ok` + nonce stored, REPLAY → `auth_replay`, TAMPER (แก้ body คง sig) → `auth_bad_signature` ไม่กิน nonce; ปุ่มถูก disable จนมี `lastCommand`; persist ข้าม reload
- [x] **Futuristic HUD:** `styles/cyber.css` + `--cyber-*` tokens (cyan/emerald/amber/crimson), clipped corners, scanline/glow, bento 5 การ์ด (`grid-template-areas`), sub-nav WAR-ROOM + chip เกรด (`settings.warView` persist), Sentinel Grid Canvas 2D (`drawSentinelGrid`) วาดจาก state จริง (เกรด/เลเยอร์เปิด/อัตรา/คำขอ), responsive 1280/1440/1920
- [x] **TH/EN ครบ:** คีย์ทั้งหมดใน `src/i18n.js` (grade/verdict/kind/code/layer/status/defenseName/defenseEffect/preset/state/sentinel/node/posture/fire/ids/crypto/cmd/toast) — EN ไม่มีอักษรไทยหลุด
- [x] **Wiring/tests:** `state.cyber` + `hydrateCyber`, `src/main.js` actions/dispatchClick/toasts/audio/saveNow, `warRoom.js` sub-view routing + frame, `index.html` link, `sw.js` PRECACHE 43 รายการ, `scripts/check.mjs` ส่วน `[11]` + dynamic i18n families, `package.json` `qa:cyber`, `scripts/qa/run-cyber.mjs`
- **DoD:** `npm test` **123/123** (25 cyber tests ใหม่) · `npm run check` **250/250** · `npm run sim` PASS · `npm run qa:cyber` **130/130** (`errors: []`) · regression `qa:layout` 18/18 `docOK=true` · `qa:s1` 26/26 · `qa:s2` 59/59

### Sprint S5 — Cyber Defense Consequences ✅ (2026-12-19, commit `feat(s5)` ถัดจาก `bb9369f`)

> แท็บ CYBER DEFENSE ไม่ใช่แค่เดโมอีกต่อไป — ผลการป้องกันและการโจมตีเปลี่ยนทรัพยากร/ระบบจริงของเกม · ไฟล์หลัก `src/cyberImpact.js`, `tests/cyberImpact.test.mjs`, `scripts/qa/run-cyber-impact.mjs`

- [x] **บทลงโทษจริง (`applyCyberBreach`):** `sqli→tamper` อาหารแห้ง −8% (ปัด 10, cap 12,000 kcal) · `traversal→exfil` น้ำในแทงก์ −สูงสุด 150 L · `xss→spoof` stress +14 (clamp 100) · `cmdi→relay` รีเลย์ FREEZER ปิด 90 นาทีเกม (คืนผ่าน `crisis.effects.relayRestore`) · `proto→service` DB/API ล่ม 60 นาที (`containerRestore`) · `forged→command` ตัดรีเลย์ที่เปิดอยู่ทุกตัว 45 นาที (ไม่มีตัวเปิด → แบต −5%) · `burst→flood` แบต −5% + stress +5; ทุก breach เพิ่ม `threat.breaches`, `stats.cyberBreaches`, `threat.loss` + alert critical `alert.cyber_breach`
- [x] **โจมตีอัตโนมัติรายชั่วโมง (`stepCyberThreat` ใน `stepMinute`):** `attackChancePerHour` = 2% + (1 − score/100) × 25% (A 2%/ชม. · C 13.3% · F 27%); สุ่ม `mix32(worldSeed, clock)` deterministic; เลือกแบบที่ทะลุแนวปัจจุบันได้ก่อน; โดนบล็อก → `threat.blocked` + `stats.cyberBlocked` ไม่มี alert/ไม่เสียทรัพยากร (บาลานซ์เดิมไม่เปลี่ยน)
- [x] **สนามยิงจริงลงโทษทันที (`applyBenchBreach`):** SEND / BURST / SEND SIGNED / TAMPER / REPLAY ที่ `allowed` และเป็นคำร้าย → ลงโทษจริง + toast `toast.cyber_breach` + เสียง warn; blocked / neutralized (`param_bound`) / signed / clean ไม่มีผล; `benchBreachAttack(result, raw)` สแกน raw ซ้ำเพื่อชี้ชนิดการโจมตี
- [x] **State/save:** `state.cyber.threat { blocked, breaches, lastAttackClock, lastBreachClock, loss{kcal,waterL,socPct}, log[≤12] }` + sanitize ใน `hydrateCyber` (เซฟเก่าได้ threat ว่าง); `stats.cyberBlocked/cyberBreaches/cyberLossKcal`
- [x] **UI/TH-EN:** หัวการ์ด posture มีชิป `ทะลุ N` (`breachChip`) + บรรทัด `กันได้ N · ทะลุ N · เสี่ยง X%/ชม.` (`impactLine`, tooltip ล่าสุด + ความเสียหายสะสม) + ผล live-fire แสดง "ผลต่อเกม: …" (`.fr-impact`); i18n `cyber.impact.*`, `cyber.effect.*`, `alert.cyber_breach`, `toast.cyber_breach`, `cyberEffectText()` + branch `alertText`; `styles/cyber.css`; `sw.js` PRECACHE 44
- [x] **Tests/QA:** `tests/cyberImpact.test.mjs` 18 tests · `scripts/qa/run-cyber-impact.mjs` 19 checks · `scripts/check.mjs` ส่วน `[12]` → 262 · `package.json` `qa:cyber-impact`
- **DoD:** `npm test` **141/141** · `npm run check` **262/262** · `npm run sim` PASS เลขเดิม · `npm run qa:cyber-impact` **19/19** (`errors: []`) · `npm run qa:cyber` **130/130** · `npm run qa:layout` 18/18 `docOK=true`
- ข้อจำกัดตรง ๆ: หลัง reload `lastResult` ไม่เก็บ `breached/effect` — บรรทัด "ผลต่อเกม" ใน live-fire จะกลับมาเมื่อยิงครั้งถัดไป (ตัวเลข breach/ความเสียหายยังอยู่ครบ)

### Sprint S6 — Incident Zero ✅ (2026-12-19, commit `feat(s6)` ถัดจาก `2016b51`)

> เดโม 10 นาทีแรก: new game จาก UI เริ่มด้วยเหตุการณ์ "Incident Zero" — แนวป้องกันปิดทั้ง 5 ชั้น ผู้เล่นต้องเปิดใน WAR-ROOM ▸ CYBER DEFENSE แล้วกด INTERCEPT ก่อนโจมตีมาถึง (240 นาทีเกม ≈ 67 วินาทีจริงที่ 1×) · ไฟล์หลัก `src/incidentZero.js`, `tests/incidentZero.test.mjs`, `scripts/qa/run-incident-zero.mjs`

- [x] **โมดูล (`src/incidentZero.js`, Node-safe):** `INCIDENT_ZERO_DURATION_MIN = 240`, `INCIDENT_ZERO_WAVES` 4 คลื่น (`traversal` ต้อง canonical · `sqli` ต้อง WAF หรือ param · `forged` ต้อง HMAC · `burst` ต้อง rateLimit), `armIncidentZero` (active + deadline + ปิดแนวป้องกันทั้งหมด + alert critical), `resolveIncidentZero` (ตัดสินทุกคลื่นด้วย `simulateAttack` จริง; คลื่นที่ทะลุเรียก `applyCyberBreach` จริง; ชนะ → +40 XP + `stats.incidentZeroWins` + alert/toast; แพ้ → alert/toast), `skipIncidentZero`, `stepIncidentZero` (ครบ deadline → ตัดสินอัตโนมัติใน `stepMinute`), `hydrateIncident` (เซฟเก่าได้ idle, sanitize wave/effect), `incidentWavePreview`, `incidentRealSecondsLeft`
- [x] **State/sim:** `state.incident { id, status idle|active|won|lost|skipped, startedClock, deadlineClock, resolvedClock, result{ blockedCount, total, waves[] }, seq }`; `state.stats.incidentZeroWins/incidentZeroLost/incidentZeroSkipped`; `createInitialState(seed, { incidentZero: true })` เท่านั้นที่ arm (ค่าเริ่มต้น `createInitialState(seed)` ไม่เปลี่ยน); `stepCyberThreat` หยุดชั่วคราวระหว่าง incident active (กันสุ่มซ้ำซ้อน); `hydrateState` เพิ่ม `hydrateIncident`
- [x] **UI:** แถบ Incident Zero ใน `.card-body.fire-body` (การ์ด live-fire) — tag, ข้อความสถานะ, นับถอยหลัง `เหลือ H ชม. M นาที` (อัปเดตทุก frame), ปุ่ม `INTERCEPT` (`data-action="incident-intercept"`) + `SKIP` (`data-action="incident-skip"`) ปิดเมื่อไม่ active, wave chips 4 ตัวสีเขียว/แดงตาม `simulateAttack` ปัจจุบัน (ผลจริงหลังตัดสิน); toast ตอนเริ่ม/ชนะ/แพ้ (processEvents รองรับ `ev.params` + `ev.tone`), เสียง critical/warn; ธีม crimson/emerald ใน `styles/cyber.css`; `src/i18n.js` คีย์ `incident.*`, `alert.incident_zero_*`, `toast.incident_zero_*`
- [x] **New game flow:** `?incident=0` ปิดเดโม (ใช้ใน QA เดิมทั้ง 5 ไฟล์); `confirmNewGame()` และ boot ที่ไม่มีเซฟส่ง `incidentZero: INCIDENT_ZERO_ON`; `sw.js` cache 45 รายการ; `package.json` `qa:incident`
- [x] **Tests/QA:** `tests/incidentZero.test.mjs` 14 tests · `scripts/qa/run-incident-zero.mjs` 19 checks · `scripts/check.mjs` ส่วน `[13]` + REQUIRED → 277
- **DoD:** `npm test` **155/155** · `npm run check` **277/277** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `qa:incident` **19/19** (`errors: []`) · `qa:cyber` **130/130** · `qa:cyber-impact` **19/19** · `qa:layout` 18/18 `docOK=true` · `qa:s1` 26/26 · `qa:s2` 59/59
- ข้อจำกัดตรง ๆ: เดโมนี้อยู่ใน new game จาก UI เท่านั้น (sim/balance/เทสต์เดิมไม่ขยับ); ไม่มี cinematic/เสียงพากย์เพิ่ม
- ต่อไป (งานเกมที่ทำได้): ชุดหน้าร้าน Steam (capsule/โลโก้/screenshot), cinematic boot, 3D depth layer ของ cyber view; งานภายนอกที่ค้าง: S3b, M4, M5

### Sprint S7 — Obsidian Depth (futuristic graphics pass) ✅ (2026-12-19, commit `feat(s7)` ถัดจาก `f8288b7`)

> ผู้ใช้ขอให้ปรับกราฟิกทั้งเกมให้ล้ำขึ้น（ усилитель ภาพ）+ ยืนยันว่าเดโมป้องกันไซเบอร์แบบของจริงมีอยู่แล้ว (S4 live-fire + S5 ผลจริง + S6 Incident Zero) — รอบนี้จึงเป็น graphical depth layer ล้วน ไม่แตะ logic/สมดุล/layout · ไฟล์หลัก `styles/fx.css`, `src/ui/sentinel.js`

- [x] **Ambient backdrop (`body::before`)**: grid 44px + radial glow cyan/violet/emerald + breathing 14 วิ หลังช่องว่างการ์ด (ไม่ใช้ raster/url())
- [x] **Glass chrome**: `#topbar`/`#rail`/`#bottombar` โปร่งแสง + `backdrop-filter`, เส้นเรืองแสง gradient ใต้ topbar; rail tab active มีแถบ cyan→indigo เรืองแสง + ไอคอน glow; ปุ่ม speed/icon มี glow; toast/modal มี depth
- [x] **Cards**: gradient 2 ชั้น + inner highlight + corner light (ไม่ทับ corner เดิมของ cyber — reset `#stage .war-view-cyber .card::after`), hover glow, `.card-head` gradient + title glow
- [x] **Sentinel Grid depth (`src/ui/sentinel.js`)**: vanishing-point floor deck (rungs เคลื่อนที่ตามเวลา), hex data streams สองขอบซ้าย/ขวา (deterministic), วงโคจรเอียง 3D 2 วงรอบ core (เส้นประไหล), เคารพ `motion=false` + reduced-motion
- [x] **Cyber view**: การ์ดเงาลึกขึ้น, hover border cyan, `.card-head::after` light sweep 5.6 วิ (ปิดเมื่อ prefers-reduced-motion หรือ in-game REDUCE MOTION)
- [x] **Wiring**: `index.html` link `./styles/fx.css` หลัง cyber.css, `sw.js` PRECACHE (+fx.css = 46), `scripts/check.mjs` REQUIRED + ส่วน `[14]` (10 checks)
- **DoD:** `npm test` **155/155** · `npm run check` **289/289** · `npm run sim` PASS เลขเดิม · `qa:layout` **18/18** `docOK=true` `errors: []` · `qa:incident` **19/19** · `qa:cyber` **130/130** · `qa:cyber-impact` **19/19** · `qa:s1` **26/26** · `qa:s2` **59/59** · ตรวจภาพจริง 3 ภาพ (command / warroom ops / cyber defense)
- **แผนกราฟิก/ร้านค้าที่เหลือ (ตามที่ผู้ใช้สั่ง "เพิ่มเข้าไปในแผนเดิม"):** 1) ชุดหน้าร้าน Steam — capsule/logo/icon/screenshots 1920×1080 ≥5 + trailer 60–90 วิ（ ต้องใช้เครื่องมือภายนอก/บัญชี Steamworks) · 2) cinematic boot/Intro sequence แบบ canvas ล้วน · 3) 3D depth layer ของ cyber view (WebGL เบา ๆ หรือ pseudo-3D canvas) · 4) ชุดภาพ screenshots จาก QA อัตโนมัติ (`qa:layout` + cyber shot) สำหรับ Coming Soon · 5) S3b installer/SteamPipe + Steamworks live/Cloud → M4 → M5 launch
- ข้อจำกัดตรง ๆ: CSS ที่เพิ่มเป็น paint-only (ไม่เปลี่ยน layout) — ภาพที่ตรวจคือ screenshot จาก CDP ไม่ใช่การเล่นด้วยมือ; ยังไม่มีภาพ raster/trailer

### Sprint S8 — Cyber Depth 3D Layer ✅ (2026-12-19, commit `feat(s8)` ถัดจาก `47bc2b9`)

> เลเยอร์ความลึกแบบ pseudo-3D ของหน้า CYBER DEFENSE — Canvas 2D ล้วน ไม่ใช้ WebGL/raster/ไลบรารีเพิ่ม และไม่แตะ logic/สมดุล/state · ไฟล์หลัก `src/ui/cyberDepth.js`, `scripts/qa/run-cyber-depth.mjs`

- [x] **ฉาก (`src/ui/cyberDepth.js`)**: background gradient + tunnel rails 4 เส้น + กรอบ tunnel 10 ชั้นไหลเข้าหากล้องตามเวลา, vanishing-point haze, แพ็กเก็ต ambient 26 ตัว; `projectDepth(x,y,z,view)` เป็น pure helper แยกให้เทสต์ได้
- [x] **ด่าน 5 ชั้นตามไปป์ไลน์จริง**: `DEPTH_GATES` เรียง `rateLimit → canonical → waf → param → hmac` ตามแกน z; สีเขียวเมื่อ toggle เปิด / แดงเส้นประเมื่อปิด (อ่าน `model.defenses` จริง), เส้นกรอบใน + corner ticks + ป้ายชื่อ
- [x] **ผูก verdict จริง**: `model.seq` เปลี่ยน → ยิง pulse จากระยะไกล; ถ้า verdict `blocked`/`neutralized` หยุดที่ด่าน (`incident.layer`) แล้วเกิดวงกระแทก + ประกาย; ถ้า `allowed` ทะลุถึงระนาบหน้าแล้ว ripple แดง + edge flash; burst = 4 pulse
- [x] **Parallax + reduced motion**: `pointermove`/`pointerleave` บน container เลื่อนกล้อง ±0.46/±0.3 หน่วย (lerp เมื่อเคลื่อนไหว, ตรงทันทีเมื่อ motion off) + sway เบา ๆ; `motion=false` (จาก `state.settings.reduceMotion`) ทำภาพนิ่งสนิทแต่ยังตอบ pointer; ไม่มี WebGL
- [x] **UI/CSS**: `<canvas class="cyber-depth" data-b="cyberDepth" aria-hidden="true">` เป็นลูกแรกของ `.war-view-cyber` (`position:absolute; inset:0; z-index:0; pointer-events:none`), การ์ด `z-index:1` + โปร่งแสง 0.84–0.88 + `backdrop-filter: blur(2.5px)`, `isolation: isolate`; `src/ui/cyber.js` เรียก `drawCyberDepth(refs.depth, {...canvasModel, pointer: depthPointer}, nowMs)` ใน `frame()`
- [x] **Wiring/ตรวจ**: `sw.js` PRECACHE + `./src/ui/cyberDepth.js` (47), `package.json` `qa:cyber-depth`, `scripts/check.mjs` REQUIRED + ส่วน `[15]` (10 checks), `scripts/qa/run-cyber-depth.mjs` (10 checks)
- **DoD:** `npm test` **155/155** · `npm run check` **300/300** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `qa:cyber-depth` **10/10** `errors: []` · `qa:layout` **18/18** `docOK=true` · `qa:incident` **19/19** · `qa:cyber` **130/130** · `qa:cyber-impact` **19/19** · `qa:s1` **26/26** · `qa:s2` **59/59** (รันซ้ำหลังรอบแรกล้มที่ SW controller ชั่วคราว)
- ข้อจำกัดตรง ๆ: เป็น pseudo-3D ผ่าน Canvas 2D (ไม่ใช่ WebGL/กล้องจริง) — ตรวจภาพด้วย screenshot จาก CDP ไม่ได้เล่นด้วยมือ; ภาพฉากยังเป็นแนว abstract tunnel/gates ตามสไตล์ HUD
- **เหลือในแผนถัดไป:** cinematic boot, ชุด screenshots/trailer ร้านค้า (M4), S3b (installer/SteamPipe/Steamworks), M5 launch

### Sprint S9 — Motion System ✅ (2026-12-19, commit `feat(s9)` ถัดจาก `26d93e8`)

> ระบบ motion กลางที่ผูกกับค่าจริงของ state — ตัวเลขและกราฟเคลื่อนไปหาค่าจริงเสมอ (ไม่ใช่ animation หลอก) และปิดตัวเองทันทีเมื่อผู้เล่นเลือก reduce-motion ทั้งจาก OS และจากปุ่มใน LIFE & OPS; Canvas 2D/CSS ล้วน ไม่มี dependency/WebGL/raster เพิ่ม และไม่แตะ logic/สมดุล/state/save/layout

- [x] **Motion tokens กลาง (`styles/tokens.css`)**: `--m-fast: 120ms`, `--m-base: 220ms`, `--m-slow: 420ms`, `--m-chart: 620ms`, `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-in-out`; `.bar-fill` (`styles/components.css`) เปลี่ยนจาก `width 0.25s linear` เป็น `width var(--m-slow) var(--ease-out)`
- [x] **`src/ui/motion.js` (ใหม่)**: `MOTION_MS`, `reducedMotion()` (เช็ก `html[data-reduce-motion="on"]` + `prefers-reduced-motion: reduce`), `easeOutCubic()`, `tweenValue()`, `animateNumber(el, value, format, opts)` — tween จากค่าที่แสดงอยู่ไปหาค่าจริง, เรียกซ้ำด้วย target เดิม = no-op, target ใหม่ = เริ่มจากค่า live, reduce-motion = snap ทันที; เก็บ `data-motion-target`/`data-motion-value`/`data-motion-state` ให้ QA เทียบกับ state จริงได้; Node-safe (ไม่แตะ DOM ที่ top-level)
- [x] **ตัวเลขผูกค่าจริง**: topbar `shell.js` (runway/batt/hp/stress), COMMAND KPI `command.js` (`kpiRunwayVal`/`kpiBattVal`/`kpiFreezerVal`/`kpiContVal`), cyber `cyber.js` (`postureScore` + `hudScore` ใน `once('posture')`/`once('hudScore')`) — ค่าจบตรงกับ state เสมอ
- [x] **กราฟ draw-in (`src/ui/charts.js`)**: `drawPowerChart` (ENERGY) + `drawSocLoadChart` (COMMAND) — clip ความกว้าง `pw * rev.p` ตาม `easeOutCubic` ใน 620ms ครั้งแรกที่ canvas ถูกวาดจริง (WeakMap ต่อ canvas), มีเส้น scan head เรืองแสง, `requestAnimationFrame` วาดต่อจนจบแล้วหยุด; reduce-motion = วาดเต็มทันที
- [x] **Reduce-motion ครบทั้งเส้นทาง**: ปุ่ม `[data-action="toggle-reduce-motion"]` ใน LIFE & OPS → `html[data-reduce-motion="on"]` → `animateNumber` snap, กราฟไม่มี draw-in, CSS transition ถูกปิดด้วยกฎเดิม (computed `transition-duration` ≈ 0), ค่าที่บันทึกในเซฟคงอยู่หลัง reload
- [x] **Wiring/ตรวจ**: `sw.js` PRECACHE + `./src/ui/motion.js` (48), `package.json` `qa:motion`, `scripts/check.mjs` REQUIRED + ส่วน `[16]` (16 checks), `scripts/qa/run-motion.mjs` (10 checks: tokens, กราฟ ENERGY draw-in มีเฟรมกลางแล้วนิ่ง, posture score 100→0 มีค่ากลางแล้วจบที่ 0, topbar STRESS 22%→10% หลัง MEDITATE มีค่ากลาง, reduce-motion snap ไม่มีเฟรมกลาง, กราฟนิ่งตั้งแต่เฟรมแรกหลัง reload, 1440×900 ไม่ล้น, `errors: []`)
- **DoD:** `npm test` **155/155** · `npm run check` **316/316** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `qa:motion` **10/10** · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:s1` 26/26 · `qa:s2` 59/59
- ข้อจำกัดตรง ๆ: QA ต้องจำลอง `prefers-reduced-motion: no-preference` ผ่าน CDP เพราะ headless browser รายงาน reduce เป็นค่าเริ่มต้น (ซึ่งเกมก็เคารพถูกแล้ว); ยังไม่ได้ตรวจภาพเคลื่อนไหวด้วยตา — ตรวจด้วย checksum ของ canvas และค่าที่ poll จาก DOM
- **เหลือในแผนถัดไป:** S10 CAM-01 Layered World, S11 Data-viz Depth, S12 Cinematic Boot + Title, S13 Steam Store Kit & Trailer, S3b, M4–M5

### Sprint S10 — CAM-01 Layered World ✅ (2026-12-19, commit `feat(s10)` ถัดจาก `078c3fa`)

> อัปเกรดกล้อง CAM-01 ในหน้า WAR-ROOM (OPERATIONS) จากภาพ 2D แบนเป็นฉาก pseudo-3D หลายชั้นที่อ่านค่าจริงจาก state: เวลา (ท้องฟ้า/ดวงอาทิตย์/เงา), อากาศ (เมฆ/หมอก/ฝน/ฟ้าผ่า), ฝูงสัตว์/คนงาน และ crisis — Canvas 2D ล้วน ไม่มี WebGL/raster/dependency เพิ่ม และไม่แตะ logic/สมดุล/state/save/layout

- [x] ** czasu/ท้องฟ้าจริง (`src/ui/charts.js`)**: `camSky(clockMin)` คำนวณ daylight/sun elevation/twilight จากนาฬิกาเกม; `camPalette` ผสมสีจาก token `--cam-*` ตามช่วงเวลา (รุ่งเช้า/กลางวัน/พลบ/กลางคืน) + `THEME_VARS` เพิ่มโทเคน CAM-01 S10 ใน `styles/tokens.css` (ท้องฟ้า 4 ช่วง, เขา, หมอก, โรงเรือน, แปลง, ถังน้ำ, เงา, แสง shafts, thermal)
- [x] **ฉากหลายชั้น**: ท้องฟ้า gradient + ดาว (กลางคืน) → เทือกเขาไกล/ใกล้ 2 ชั้น → depth fog band → พื้นดิน + ถนน perspective → แปลงผัก 3 แถวสองฝั่ง → โรงเรือน arched + ถังน้ำ + โรงยาม + รั้ว perspective; เงาของโรงเรือน/ถังน้ำ/โรงยามเลื่อนตามตำแหน่งดวงอาทิตย์จริง (เช้าเงาไปขวา บ่ายเงาไปซ้าย สั้นลงตอนเที่ยง)
- [x] **อากาศจริง**: เมฆมาก/น้อยตาม `weather.current` (SUNNY 1 → STORM 6) ลอยตามเวลา, หมอกตาม CLOUDY/HEAVY_RAIN/storm/twilight, ฝนตาม HEAVY_RAIN/STORM/thermal_spike, ฟ้าผ่า + flash ใน STORM, light shafts จากดวงอาทิตย์/แสงจันทร์
- [x] **ผูก event จริง**: จำนวนเป้าหมาย (`TRACK`) มาจาก `state.livestock.quantity` (1–4 ตัว) เคลื่อนที่ deterministic, คนงานเดินในแปลงเฉพาะเวลา 06:00–22:00, กล่อง VISION เมื่อ container VISION ACTIVE, radar/crosshair/noise เดิม, crisis overlay เดิมทั้ง 8 ชนิด
- [x] **โหมดกล้อง 4 แบบ (ปุ่ม `[data-action="cam-mode"]` ใน CAM-01)**: `AUTO` (DAYLIGHT เวลากลางวัน / NIGHT VISION เวลากลางคืนตามนาฬิกาจริง) → `DAY` → `NV` → `THERMAL` (LWIR palette จาก token thermal) — เป็น view-only ไม่เก็บลง state/save; HUD `cctvMode`/`cctvSub` และ `refs.cctvWrap.dataset.camMode` ตรงตามโหมด; `warRoom.js` `cycleCamMode()` + `main.js` case `cam-mode` + i18n TH/EN
- [x] **ประสิทธิภาพ + reduce-motion**: ชั้นนิ่ง (ท้องฟ้า/เขา/พื้น/แปลง/สิ่งปลูกสร้าง/รั้ว/เงา) วาดลง offscreen cache (`CAM_CACHE` WeakMap ต่อ canvas, key = ขนาด+โหมด+phase 15 นาที+day/fog) แล้ว `drawImage` ทุกเฟรม; `reducedMotion()` → `t=0.6`, `frameIdx=0`, noise/ฝน/เมฆ/ฟ้าผ่า/เรดาร์/เป้าหมาย/คนงาน/เงาแผ่นฟิล์มทั้งหมดนิ่งสนิท; เก็บ `dataset.camMode/camRequested/camPhase/camHour/camWeather/camCrisis/camSun/camReduced/camCache/camMs/camMsAvg` ให้ QA
- [x] **Wiring/ตรวจ**: `package.json` `qa:cam`, `scripts/check.mjs` REQUIRED + ส่วน `[17]` (15 checks), `scripts/qa/run-cam.mjs` (13 checks) — QA ฉีดเซฟปลอมผ่าน localStorage + reload (path เดียวกับเซฟจริง) เพื่อกำหนดเวลา/อากาศ/crisis แบบ deterministic, เก็บภาพลง `.qa/`; แก้ flake ของ `qa:cyber-depth` (waitFor รอ verdict จริงแทน placeholder ที่ไม่ว่าง)
- **DoD:** `npm test` **155/155** · `npm run check` **332/332** · `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6/110,989 · careless 2.5) · `qa:cam` **13/13** (frame time avg 1.18 ms, max 2.67 ms ที่ 1440×900 < 6 ms) · `qa:motion` 10/10 · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:s1` 26/26 · `qa:s2` 59/59
- ภาพหน้าจอ: `.qa/cam-day.png` (DAY 12:00), `.qa/cam-mode-nv.png` (NV 10:00), `.qa/cam-mode-thermal.png` (THERMAL 10:00), `.qa/cam-storm.png` (STORM 12:00), `.qa/cam-crisis.png` (perimeter_breach), `.qa/cam-sunny.png`
- ข้อจำกัดตรง ๆ: ตรวจภาพด้วยตาเฉพาะ 4 ภาพหลัก (DAY/NV/THERMAL/STORM) ผ่าน preview; frame time วัดใน headless Chrome (rolling average ของ `drawCctv`) ไม่ได้วัดบนเครื่องผู้เล่นจริง; ฉากยังเป็น Canvas 2D pseudo-3D ไม่ใช่ 3D engine
- **เหลือในแผนถัดไป:** S11 Data-viz Depth, S12 Cinematic Boot + Title, S13 Steam Store Kit & Trailer, S3b, M4–M5

### Sprint S11 — Data-viz Depth 🚧 (กำลังทำ 2026-12-19, ต่อจาก S10 `686188f`)

> กราฟ/เกจ/แผนภาพการไหลแบบเรืองแสงที่ผูกค่าจริงจาก state — Canvas2D + SVG เดิม ไม่มี dependency/WebGL เพิ่ม และไม่เพิ่ม state ใหม่

- [x] สำรวจโค้ดและออกแบบ (2026-12-19)
- [ ] **กราฟ 24 ชม. (`src/ui/charts.js`)**: `glowStroke` เส้นเรืองแสง, gradient area เดิม, จุดหัวเส้นเรืองแสง + pulse ring (DOM `.chart-pulse` ตามตำแหน่งจริงจาก `chartHeadNorm`), crosshair + tooltip ตามเมาส์ (`bindChartHover`/`setChartHover`, `dataset.hover*` ค่าจริงจาก sample), marker crisis/blackout (`chartMarkers(state)` จาก `crisis.log`/`crisis.active`/`alerts`)
- [ ] **Power-flow diagram (`src/ui/dataviz.js` + `energy.js`)**: `<canvas class="flow-canvas">` ซ้อนบน SVG schematic เดิม (ไม่รื้อ layout), `flowEdges(state)` → particle วิ่งตามเส้น SVG (solar→MPPT→battery→inverter→bus→relay) ทิศทาง/ความเร็ว/จำนวน/สีตาม Watt จริง, blackout = ไม่มี particle, `energy.frame()` วาดเฉพาะแท็บ ENERGY, `dataset.flow*`
- [ ] **Arc gauge (`drawArcGauge`)**: RUNWAY (max 90 วัน, mark 7 วัน) + SOC (mark 10%) ใน KPI tile COMMAND แบบ absolute (`.kpi-arc`), STRESS ใน card-tools LIFE (`.life-arc`); `dataset.arcValue/arcTone/arcPct`
- [ ] **reduce-motion**: particle เป็นจุดนิ่ง, pulse หยุดด้วยกฎ CSS เดิม, `dataset.flowReduced`
- [ ] **QA/ตรวจ**: `package.json` `qa:dataviz` (`scripts/qa/run-dataviz.mjs`: ค่าในภาพ/pixel = state, crosshair = sample จริง, marker 2 ชนิด, flow เปลี่ยนตาม relay จริง, arc เปลี่ยนตาม MEDITATE, reduce-motion นิ่ง, layout 1440×900/1920×1080/1280×800, ภาพ `.qa/dataviz-*.png`), `scripts/check.mjs` ส่วน `[18]`, `sw.js` PRECACHE + `./src/ui/dataviz.js` (49)
- **คิวถัดไป (ต่อจากนี้ทันที):** เขียน patch `charts.js`/`energy.js`/`command.js`/`lifeOps.js`/`styles/components.css` → รัน `npm run check` + `npm run qa:dataviz` + regression → ภาพหน้าจอ → commit `feat(s11)` → อัปเดต QUEUE/STATUS/DEVLOG เป็น ✅

### แผนกราฟิก S9–S13 — "ล้ำ" แบบศูนย์บัญชาการ Sci-Fi ⬜ (วางแผน 2026-12-19, เริ่มแล้ว S9–S10)

> เอกสารแผนเต็ม: [`docs/steam/GRAPHICS_PLAN.md`](docs/steam/GRAPHICS_PLAN.md) — สรุป "เกมแนวนี้ควรล้ำแบบไหน": depth, motion ที่ผูกกับค่าจริง, data-drama, หนึ่ง hero view ต่อแท็บ, cinematic identity, อ่านง่ายก่อน; ยังคง zero-dep/zero-raster/ไม่แตะ logic-สมดุล- layout

- [ ] **S9 — Motion System ("Holographic OS")**: motion tokens กลาง, ตัวเลข KPI เคานต์, กราฟ draw-in, progress/เกจไหลนุ่ม, alert/toast มีจังหวะ; ปิดด้วย reduce-motion; DoD: QA `qa:motion` + layout ผ่าน
- [ ] **S10 — CAM-01 Layered World ⭐ (ผลกระทบภาพสูงสุด)**: ฉาก pseudo-3D หลายชั้น (ท้องฟ้า/ภูเขา/โรงเรือน/แปลง), depth fog, แสง/เงาตามเวลาจริง, ฝน/ฟ้าแลบ/หมอกตามอากาศ, โหมด DAYLIGHT/NIGHT VISION/THERMAL, เป้าหมายเคลื่อนตาม event; DoD: frame time < ~6ms, `qa:cam` + screenshots 3 โหมด
- [ ] **S11 — Data-viz Depth**: กราฟ 24 ชม. แบบ gradient + glowing + crosshair ค่าจริง, power-flow diagram animated ตาม Watt จริง (ENERGY), arc gauges (SOC/RUNWAY/STRESS); DoD: QA เทียบค่าในภาพ = state
- [ ] **S12 — Cinematic Boot + Title Screen**: boot sequence < 2.5 วิ ข้ามได้, Title/New Game overlay มี silhouette + ชื่อเกม; reduce-motion ข้ามทันที; DoD: `qa:s2` offline ยังผ่าน
- [ ] **S13 — Steam Store Kit & Trailer pipeline** (ต้องใช้บัญชี/เครื่องมือภายนอกบางส่วน): `scripts/qa/shots.mjs` ถ่าย 1920×1080 ≥5 ภาพ, capsule/logo/icon master (SVG→PNG เก็บใน `docs/steam/store/`), trailer 60–90 วิ, ข้อความร้าน/Coming Soon/Content Survey/privacy URL
- [ ] **(ทางเลือก) S14 — WebGL Vector Backdrop**: ยังไม่แนะนำ — ทำต่อเมื่อ S9–S12 เสร็จและมีตัววัด performance; Canvas2D pseudo-3D พอสำหรับสไตล์นี้
- **ลำดับที่แนะนำ:** S9 → S10 → S11 → S12 → S13 (S9–S11 พอให้ได้ screenshots ไปใช้ Coming Soon; S12 ก่อน trailer)
- **เกณฑ์ตรวจรับร่วม:** `npm test`/`check`/`sim` (เลข sim ห้ามเปลี่ยน) · `qa:layout` 18/18 `docOK=true` 3 ขนาด · QA เฉพาะสปรินต์ `errors: []` · reduce-motion ปิด animation ทั้งหมด · ตรวจ screenshot จริง · อัปเดต QUEUE/STATUS/DEVLOG + push
- **ไม่ทำ:** realistic 3D/ตัวละคร 3D, raster หรือไลบรารีใน runtime, เปลี่ยน layout หลัก, เปลี่ยน logic/สมดุล/state

### M4 — Store presence ⬜ · M5 — Launch ⬜

> หมายเหตุ naming: `S4` ใน Sprint S4 ข้างบนคือ **ฟีเจอร์ป้องกันไซเบอร์** ส่วน M4/M5 คือ milestone ร้านค้า/เปิดขายบน Steam ตาม `docs/steam/STEAM_PLAN.md`

- [ ] store assets (capsule/logo/icon/screenshot ≥5/1920×1080/trailer 60–90 วิ), ข้อความร้าน TH/EN, Coming Soon ≥ 2 สัปดาห์, Content Survey + privacy URL
- [ ] Build Review ผ่าน → ตั้งราคา/regional → เปิดขาย (กด Release เอง) → ตามรีวิว/hotfix

---

## การตัดสินใจที่ล็อกแล้ว (Decision Log)

| # | เรื่อง | ข้อสรุป | เหตุผล |
|---|---|---|---|
| D1 | Watchdog | ตรวจ **ทุก 1 ชม.ในเกม** (ไม่ใช่ทุก 30 วิเกม) | สเปกเขียนขัดกันเอง; 1 ชม.เกมตรงกับ uptime/สถานะรายชั่วโมงในหน้า LIFE & OPS และไม่ถี่จนสแปม |
| D2 | เวอร์ชันอ้างอิง | `sovereign-origin` v1.3.10 (`main` @ `1fe0ae2`) | สเปกเขียน v1.2.0 CE แต่ latest คือ v1.3.10 |
| D3 | แนวทาง "ใช้ฐานข้อมูล" | **A: Seed Snapshot** — schema-faithful JSON ใน `data/seed/` เกมรันออฟไลน์บน Pages; โหมด live bridge (B) เป็นงานเสริมภายหลัง | ไม่ต้องมี backend, deploy ฟรี, โครงเดียวกับ Prisma จริง |
| D4 | แบตเตอรี่ | `ENERGY_CAPACITY_KWH=5.0` kWh (ค่า default จาก `energy.service.ts` จริง), Inverter ตัดที่ SOC < 10%, กลับมาจ่ายไฟที่ 12% | ตรงกับค่าจริงใน repo |
| D5 | รีเลย์ 5 ช่อง | `FREEZER 120W`, `WATER_PUMP 300W`, `AI_NODE 180–280W` (ตาม tier), `CAMERAS 45W`, `LIGHTS 80W`; ตู้แช่มี thermostat ในตัว (คอมเพรสเซอร์กิน 120W เมื่อทำงาน) | ตามสเปก + สมจริงขึ้น |
| D6 | รูปแบบตู้แช่ | เปิด → เข้าใกล้ 4.0°C; ปิด/ไฟดับ → `dT = k_loss*(T_amb − T)`; > 8°C เริ่มเน่า, > 12°C เน่าเร็ว | ตามสเปก |
| D7 | ไลเซนส์ | AGPL-3.0-only | repo หลักเป็น AGPL-3.0 และเราใช้ schema/ข้อมูล/แนวคิดจากมัน |
| D8 | ไม่อนุญาต dependency | runtime 0 dependency (Vanilla ES Modules), dev ใช้แค่ Node built-ins (`node --test`) | โหลดไว, Deploy Pages ง่าย, agent แก้ไฟล์ตรง ๆ ได้ |
| D9 | ภาษา | TH เป็นค่าเริ่มต้น, EN สลับได้จากปุ่มบน Top Bar; ข้อความทั้งหมดผ่าน `t()` ใน `src/i18n.js` | สเปกกำหนด |
| D10 | ข้อมูลอาหาร | อาหารสด (`kcalFresh`) เน่าเมื่อตู้แช่ > 8°C; อาหารแห้ง (`kcalDry`) ไม่เน่า; คนกิน 2,200 kcal/วัน; `Runway = (kcalDry + kcalFresh × (1 − spoilageRate)) / dailyBurn` | ตามสูตรในสเปก + แยกคลังแห้ง/สด |
| D11 | Achievement storage | global คีย์ `sovereign-origin-os.achievements.v1` แยกจาก save; unlock ในเครื่องก่อนเสมอแล้วค่อย mirror ผ่าน bridge | ผู้เล่นเก็บความสำเร็จข้ามรอบ; wrapper หาย/พังไม่ทำให้เกมพัง |
| D12 | DRM / Steamworks SDK | v1.0 **DRM-free** ไม่ใส่ SteamStub และไม่ผูก SDK เข้ากับโค้ดเกม; เชื่อมผ่าน `window.SovereignPlatform` v1 ที่ wrapper ฉีด | AGPL-3.0 §10/§11 ห้าม additional restrictions; ตัวเกมต้อง build/รันได้จาก source สาธารณะ |
| D13 | Wrapper เดสก์ท็อป | แนะนำ **Electron** (ตัดสินใจสุดท้ายก่อน S3) | คงพฤติกรรม Canvas/WebAudio/`localStorage` เดียวกับเว็บ ลดความเสี่ยง save หาย; ยอมรับขนาดไฟล์ที่ใหญ่ขึ้น |
| D14 | Run seed | สุ่ม 32-bit ใหม่ทุก New Game (`randomSeedInt`) แสดง `0x` hex; save เก่าได้ `DEFAULT_SEED_INT` | อากาศ/วิกฤต/สุ่มเหตุการณ์ต่างกันทุกรอบ; ใช้ร่วมกับ daily/seed challenge ในอนาคต |
| D15 | PWA / cache | `sw.js` cache `sovereign-origin-os-v1` + stale-while-revalidate; PRECACHE 39 รายการ (index, manifest, icon, seed, CSS, `src/**/*.js` ทั้งหมด) relative paths; uncached offline → 503, navigate → `index.html`; register เฉพาะ http/https; CSP meta 11 directive รวม `style-src 'self' 'unsafe-inline'` | sub-path GitHub Pages ปลอดภัย, เปิด offline ได้จริง, ไม่มี external origin; inline style attribute จำเป็นต่อ UI เดิม |
| D16 | Gamepad | standard mapping: A confirm · B back · START pause · LB/RB tab prev/next (wrap) · D-pad/left stick directional focus; deadzone 0.55, repeat 420ms แรก/130ms; A ครั้งแรกที่ยังไม่มี focus = โชว์ ring `.is-gp-focus` (ไม่คลิก), ครั้งถัดไป dispatch click; ring ล้างเมื่อเปลี่ยนแท็บ/`buildUI` | เล่นด้วย Steam Deck ได้โดยไม่ต้องแก้ UI เดิม; กันกดพลาดตอนเปิด modal |
| D17 | Save export format | envelope `{format:'sovereign-origin-save', formatVersion:1, appVersion, exportedAt, save, achievements}`; import รับ envelope หรือ bare save, validate ด้วย `hydrateState`/`hydrateAchievements`, merge achievements (ไม่แทนที่), error code `empty/json/format/formatVersion/newer/invalid`; ไฟล์ `sovereign-origin-save-0x<SEED>-dayNN.json` | ย้ายเครื่อง/สำรองได้, ตรวจไฟล์เสียก่อนแตะ state, ใช้ต่อเป็น save adapter ของ Electron ใน S3 |
| D18 | Wrapper Electron (S3) | Electron `45.8.2` (pin) ใน `desktop/` แยกแพ็กเกจ + lockfile; root ไม่มี dependency; custom scheme `app://sovereign-origin/` (standard + secure) เสิร์ฟไฟล์จาก web root ผ่าน `resolveAppPath()`; `contextIsolation:true`, `sandbox:true`, `nodeIntegration:false`, single instance, no menu, F11 fullscreen | origin/CSP/ESM/WebAudio เหมือนเว็บ, ไม่ใช้ `file://`, กัน path traversal, แยก dependency ออกจากเกม |
| D19 | Desktop save file | `<userData>/sovereign-origin-save.json` `{version:1, updatedAt, values}` เก็บ string ดิบเหมือน `localStorage`; atomic tmp+rename; allowlist `sovereign-origin-os.*`; corrupt → `.corrupt-<ts>` แล้วเริ่มใหม่; migration คีย์ save + achievements จาก legacy `localStorage` ครั้งแรก (ไฟล์ที่มีอยู่ชนะ) | `src/store.js`/`src/achievements.js` ใช้ `window.SovereignStorage` ก่อน `localStorage` โดยไม่ต้องแก้ `saveio`/`hydrateState`; กันข้อมูลหายและไฟล์เสียทำเกมพัง |
| D20 | Steamworks adapter | `desktop/src/steam.cjs` map 20 achievement ids → `ACH_<ID>` และ stats → `STAT_*`, ห่อ client แบบ `steamworks.js` (`init/achievement.activate/stats.setInt/stats.store`); เปิดใช้เฉพาะเมื่อ `SOVEREIGN_STEAM_APP_ID` + `steamworks.js` ติดตั้งแยก (ไม่ประกาศใน package.json); ไม่มี SDK = `desktop` no-op | คงจุดยืน DRM-free/AGPL ของ v1.0, เทสต์ได้โดยไม่ต้องมี Steam, เปลี่ยนไปใช้ SDK จริงได้โดยไม่แตะโค้ดเกม |
| D21 | Desktop IPC bridge | sync สำหรับ `store:init|get|set|remove` และ `platform:init|unlock|stat`; async สำหรับ `ready`/`quit`; `createHandlers`/`bindIpc` แยก Electron-free; preload (sandbox) ไม่แตะ `fs` | renderer เรียก synchronous เหมือน `localStorage` เดิม; ทดสอบ handler ด้วย Node ได้ตรง ๆ; main เป็นด่านเดียวที่แตะไฟล์ |
| D22 | โมดูลไซเบอร์ (Sprint S4) — ตำแหน่งและไปป์ไลน์ | อยู่ในแท็บ WAR-ROOM เป็น sub-view `CYBER DEFENSE` (`settings.warView: 'ops'\|'cyber'`, default `ops`, hydrate ซ่อมเป็น `ops`); ไปป์ไลน์ 5 ชั้นตามลำดับ `rateLimit → canonical → waf → param → hmac`; state เก็บใน `state.cyber` (save เดิม, key เดิม) | คงกฎ Shell 6 แท็บและไม่ซ้อน modal; เป็นข้อมูล/กลไกจริงที่ผูก state, persist ผ่าน save adapter เดิมได้ทันทีโดยไม่ต้องแก้ store/bridge |
| D23 | นิยาม "demonstrable" ของ S4 | WAF/param/rateLimit/HMAC ทำงานจริงกับ raw HTTP request และคืน verdict (`allowed\|blocked\|neutralized`) + สถานะทุกชั้น; IDS คำนวณจาก corpus 28 แถวด้วยเซนเซอร์จริง; crypto lab ใช้ Web Crypto จริง (PBKDF2 100k + AES-256-GCM + AAD + tamper + fingerprint) ไม่เก็บ secrets; HMAC secret มาจาก `worldSeed` + nonce cache | ผู้เล่น/ผู้ตรวจกดทดสอบเองได้และเห็นผลต่างเมื่อปิดเปิดการป้องกัน; QA ตรวจ crypto/HMAC ซ้ำด้วย `node:crypto` — ไม่ใช่ภาพหลอก |
| D24 | ธีม futuristics S4 | เพิ่ม tokens `--cyber-*` ใน `styles/tokens.css` + Canvas Theme Bridge ใน `src/ui/charts.js`; HUD cyan/emerald/amber/crimson, มุมตัด, scanline/glow, `styles/cyber.css` แยก, Sentinel Grid Canvas 2D ล้วน; ยังไม่มีภาพ raster ใด ๆ | ยกระดับภาพลักษณ์จุดขายบน Steam โดยไม่ฝ่าฝืนข้อจำกัด zero-raster/Canvas-SVG-DOM และไม่รบกวน Minimal Industrial Console ของแท็บอื่น |
| D25 | ผลกระทบเกมของโมดูลไซเบอร์ (Sprint S5) | เฉพาะคำขอที่ **ทะลุถึง origin** (`allowed` + เป็นคำร้าย หรือคำสั่ง `/api/commands` ที่ไม่มี HMAC) จึงลงโทษ; `blocked`/`neutralized`/`signed`/`clean` ไม่มีผล; โจมตีอัตโนมัติสุ่มรายชั่วโมงเกมด้วย `mix32(worldSeed, clock)` โดยโอกาส = 2% + exposure × 25%; บทลงโทษใช้กลไกเดิมของเกม (`crisis.effects.relayRestore`, `containerRestore`, food/water/stress/battery) และไม่ push alert ตอนบล็อก | ผู้เล่นเห็นเหตุ-ผลชัด (ปิดชั้นไหน → โจมตีแบบนั้นทะลุ → เสียของจริง), deterministic/testable, และไม่เปลี่ยนสมดุลเดิมเมื่อป้องกันครบ (sim เลขเดิมทุกตัว) |
| D26 | Incident Zero (Sprint S6) | เป็นเดโมของ new game จาก UI เท่านั้น: สถานะ `state.incident` + แนวป้องกัน cold-start ปิด 5 ชั้น, deadline 240 นาทีเกม, 4 คลื่นตัดสินด้วย `simulateAttack` จริง, ทะลุ → `applyCyberBreach` จริง, ชนะ → +40 XP; `?incident=0` ปิด; `createInitialState(seed)` เปล่า ๆ และ sim เดิมไม่เปลี่ยน | เปิดเกมใหม่แล้วได้ภารกิจชัดเจนใน 10 นาทีแรก โดยไม่แตะสมดุลเดิม |
| D27 | แนวทางกราฟิก S7 (Obsidian Depth) | เพิ่ม depth ด้วย CSS paint-only (`styles/fx.css`) + Canvas Sentinel depth ไม่แตะ grid/layout/สมดุล; ฟีเจอร์ป้องกันไซเบอร์แบบสาธิตของจริงคงเป็น S4 live-fire pipeline + S5 penalties + S6 Incident Zero; ภาพ raster/trailer เก็บไว้ช่วง M4 | ยกระดับความล้ำโดยไม่เสี่ยงพัง QA/สมดุล และคง zero-raster/zero-dep |
| D28 | 3D depth layer ของ cyber view (Sprint S8) | ใช้ Canvas 2D ทำ pseudo-3D (project เองด้วย f/z) แทน WebGL — เลี่ยงปัญหา GPU/driver/headless และคง zero-dep; ฉากอยู่หลังการ์ด bento (`z-index:0`) การ์ดโปร่งแสงเล็กน้อย; ค่าทั้งหมดอ่านจาก `defenses`/`incident` จริง, pointer มีผลแค่กล้องไม่แตะ state | ได้ความล้ำแบบ 3D โดยไม่เสี่ยงพัง QA/สมดุล และไม่เพิ่ม dependency |
| D31 | CAM-01 Layered World (Sprint S10) | ฉาก CAM-01 เป็น Canvas 2D หลายชั้น + offscreen cache ชั้นนิ่ง (`CAM_CACHE`, key ขนาด+โหมด+phase 15 นาที) แทนการวาดทุกอย่างใหม่ทุกเฟรม; สีทั้งหมดจาก token `--cam-*` ผ่าน Canvas Theme Bridge; เวลา/อากาศ/crisis/ฝูงสัตว์อ่านจาก state จริง; โหมดกล้อง (AUTO/DAY/NV/THERMAL) เป็น view-only ไม่เก็บใน state/save; reduce-motion ตรึง `t`/`frameIdx` ให้ภาพนิ่งสนิท | ได้ภาพจำของเกมที่ผูกค่าจริงโดยไม่แตะ logic/สมดุล/state และ frame time ~1–3 ms ใน headless |
| D30 | Motion System (Sprint S9) | ใช้ helper เดียว `animateNumber` + tokens กลาง (`--m-fast/base/slow/chart`, `--ease-out`) กับตัวเลขทุกจุดที่ผูก state จริง (topbar, COMMAND KPI, cyber posture/HUD) และ draw-in กราฟด้วย clip ตาม `easeOutCubic` ครั้งแรกที่เห็น; reduce-motion ใช้ `reducedMotion()` ตัวเดียว (เช็กทั้ง attr ในเกมและ `matchMedia`) → snap/วาดเต็มทันที; ไม่ใช้ library animation และไม่แตะ state | ได้ motion ที่สม่ำเสมอ อ่านค่าจริงได้ และ QA ตรวจได้ด้วย `data-motion-target` + checksum ของ canvas; ไม่เพิ่ม dependency/ความเสี่ยงต่อ sim |
| D29 | แผนกราฟิก S9–S13 (ทิศทาง "ล้ำ") | เกมแนว diegetic OS ควรล้ำด้วย depth + motion ที่ผูกค่าจริง + data-viz + hero view (CAM-01) + cinematic boot แทนการไล่ 3D realistic; ทำ Canvas2D/CSS ก่อน, WebGL เป็นทางเลือกหลังสุด (S14); งานร้านค้า (capsule/trailer) แยกเป็น S13 นอก runtime | ลงทุนกับสิ่งที่เห็นใน screenshot/trailer มากที่สุดโดยไม่แตะ logic/สมดุลและคง zero-dep |

---

## แผนที่ไฟล์ (สรุป — รายละเอียดใน `AGENTS.md`)

```
index.html            Shell ถาวร + CSP meta + manifest link
manifest.webmanifest  PWA manifest (standalone, relative ./)
sw.js                 service worker — precache 39 รายการ + stale-while-revalidate
assets/icon.svg       vector app icon (ไม่มี raster)
styles/               tokens.css · layout.css · components.css · crisis.css · cyber.css (S4 HUD)
data/seed/            sovereign-origin.seed.json (schema + seed + knowledge จาก repo จริง)
src/                  main.js · state.js · simulation.js · rules.js · events.js · ops.js · audio.js · i18n.js · store.js · util.js
                      seed.js · weather.js · food.js · ai.js · rulePreview.js · achievements.js · platform.js
                      saveio.js (export/import JSON) · gamepad.js · version.js · cyber.js (S4 pipeline/IDS/crypto/HMAC — Node-safe)
src/ui/               shell.js · command.js · energy.js · farm.js · warRoom.js (ops/cyber sub-views) · ai.js · lifeOps.js · charts.js · dom.js · about.js
                      cyber.js (S4 bento) · sentinel.js (S4 Canvas 2D Sentinel Grid)
docs/steam/           STEAM_PLAN.md — แผนเชิงพาณิชย์ Steam M0–M5 + Sprint S4, bridge contract, pricing, AGPL stance
docs/                 STEAM_LAUNCH_CHECKLIST.md
tests/                simulation · rules · state · events · ai · ruleEditor · audio · achievements · saveio · gamepad · desktopStorage · cyber (.test.mjs)
scripts/              serve.mjs · balance-sim.mjs · check.mjs
scripts/qa/           cdp.mjs · run-layout.mjs · run-s1.mjs · run-s2.mjs · run-cyber.mjs (browser QA; artifact → .qa/ ที่ gitignore)
desktop/              Electron wrapper (แพ็กเกจแยก, electron เดียวเป็น devDependency; root ยัง zero-dep)
  package.json        start · sync · test · smoke + package-lock.json
  README.md           วิธีรัน/สถาปัตยกรรม/save path/Steamworks opt-in/ข้อจำกัด packaging + legal gate
  src/                main.cjs · preload.cjs · filestore.cjs · steam.cjs · bridge.cjs · protocol.cjs
  scripts/sync-web.mjs  copy เกม static → desktop/web/ (gitignore) สำหรับ packaging
  test/               filestore.test.cjs · steam.test.cjs · bridge.test.cjs (node --test, ไม่ต้องมี Electron)
.github/workflows/    pages.yml (deploy GitHub Pages อัตโนมัติเมื่อ push main)
```

## คำสั่งที่ใช้บ่อย

```bash
npm run dev     # เสิร์ฟที่ http://localhost:5173 (static, zero-dep)
npm test        # unit tests (node --test)
npm run sim     # headless 90 วัน พิมพ์สรุปสมดุล
npm run check   # ตรวจโครงสร้างไฟล์ + tests + sim sanity
npm run qa:cyber # S4 browser QA: WAR-ROOM ▸ CYBER DEFENSE (ต้อง npm run dev + Chrome; 130 checks)
npm run qa:s2   # S2 browser QA (ต้อง npm run dev + Chrome; artifact → .qa/)
# Desktop wrapper (Electron) — แยกใน desktop/
cd desktop && npm install && npm start     # dev run (app://sovereign-origin/)
cd desktop && npm run smoke                # automated boot/save check → SMOKE_RESULT
cd desktop && npm test && npm run sync     # unit tests + copy static game → desktop/web/
```

---

## Handoff — ขั้นตอนเมื่อโควตากำลังจะหมด

1. หยุดที่จุดที่โค้ดยังรันได้ (ถ้าจำเป็นให้ revert บางส่วนที่ยังไม่เสร็จ หรือซ่อนหลัง flag `PREVIEW`)
2. อัปเดต `STATUS.md` (สถานะล่าสุด, สิ่งที่ทำเสร็จ, สิ่งที่ค้าง, ขั้นตอนถัดไปแบบเป็นข้อ ๆ) และติ๊ก `[x]` ในไฟล์นี้เท่าที่ทำเสร็จจริง
3. เพิ่มบรรทัดใน "บันทึกการส่งมอบ" (วันที่, commit, สรุป, ผู้ทำ)
4. `git add -A && git commit -m "chore(pN): handoff — <สรุป>" && git push origin main`
5. ตรวจว่า `git status` สะอาดและ `origin/main` ตรงกับ `HEAD` (`git log --oneline -1 origin/main`)

---

## บันทึกการส่งมอบ (append-only)

| วันที่ | Commit | เฟส | สรุป | ผู้ทำ |
|---|---|---|---|---|
| 2026-12-18 | _(initial)_ | scaffold | สร้าง repo ใหม่ `sovereign-origin-game`, วางคิวหลัก/กฎ push ทุกเฟส, AGENTS.md, seed snapshot | DeepSeek V4.1 Flash (opencode) |
| 2026-12-18 | `aef3f97` | p1-fix | แก้ปัญหา 8 จุด: Activity/Study Log แยกจาก Alert Feed, STUDY lock/cooldown/XP level/skill LV10, กราฟ LOAD smooth + แกน Y, FLOAT/CURTAILED + rule-04, ตาราง CULTIVATION PLOTS + ปุ่ม WATER, AI OFF = 0 GB/RESERVED, Field Manual path, กล้อง DAYLIGHT/NIGHT VISION, ไข่วันนี้จำนวนเต็ม; npm test + check + QA 6 แท็บ 1440×900 ผ่าน (push ขึ้น origin/main แล้ว) | Freebuff |
| 2026-12-18 | _(รอ commit)_ | p3 | Phase 3: AI Node จริง (`src/ai.js` คิวงาน 4 แบบ + ไฟ/RAM/VRAM จริง + ผลลัพธ์/XP), Rule Editor เพิ่ม-ลบ + ช่องกฎ 4→8→12, Simulation Preview 180 นาทีกัน oscillation (`src/rulePreview.js`), เสียงครบ 6 กลุ่ม + ambience day/night/storm; `npm test` 56/56, `npm run check` 108/108, `npm run sim` steward 90 วัน victory, QA 6 แท็บ 3 ขนาด + `.qa/run-p3.mjs` ผ่าน ไม่มี console error | Freebuff |
| 2026-12-18 | `e5784c3` | p2 | Phase 2 P2.1–P2.6 (4 เหตุการณ์หลัก): crisis engine + queue cap 2 + timeout fallback, WAR-ROOM decision matrix ต่อเหตุการณ์ + countdown, CAM-01 เอฟเฟกต์ตามวิกฤต, Service Crash มี manual repair สำรอง ไม่ล็อก, stress>70/sleepDebt>4h → ซ่อม +40%, confirm modal หยุดเวลา, hydrateState รองรับ crisis/battery.tempC; หลักฐาน: `npm test` 36/36, `npm run check` 108/108, `npm run sim` 90 วัน steward victory (crises 69), QA 6 แท็บ 1440×900 ไม่มี console error | Freebuff |
| 2026-12-18 | UI commit ถัดจาก `7adf520` | ui | Minimal Industrial Console UI: tokens ใหม่ + Canvas Theme Bridge (charts/warRoom อ่าน CSS vars), ตัดม่วง/glow/radius/pill, tabular-nums, กวาด copy TH/EN, fix ตัวอักษรไทยซ้อน; test 56/56, check 121/121, layout 6 แท็บ 1440/1920/1280 docOK errors [], contrast 0 ต่ำ (1440×900 + 1280×800), p2/p3/p4 ผ่าน | Freebuff |
| 2026-12-18 | `feat(s1)` ถัดจาก `4acc348` | steam-s1 | Steam S1: แผน `docs/steam/STEAM_PLAN.md` (M0–M5, Electron, pricing, DRM-free/AGPL stance, bridge contract), Achievements 20 รายการ + global store + toast (`src/achievements.js`), platform bridge v1 (`src/platform.js`), random seed ต่อ New Game + แสดงใน LIFE & OPS/end modal, settings volume + reduce motion, LIFE & OPS 3×2 (SYSTEM SETTINGS + ACHIEVEMENTS); `npm test` 65/65, `npm run check` 126/126, `npm run sim` PASS, `.qa/run-s1.mjs` 26/26, `.qa/run-layout.mjs` docOK errors [] | DeepSeek V4.1 Flash (opencode) |
| 2026-12-18 | `feat(s2)` ถัดจาก `2adaa70` | steam-s2 | Steam S2: save export/import JSON + validation (`src/saveio.js`), PWA manifest + `sw.js` cache 39 (stale-while-revalidate, offline) + CSP 11 directive, About/Privacy/License modal (`src/ui/about.js`, `src/version.js`) หยุดเวลา, gamepad/Steam Deck (`src/gamepad.js` + focus ring), QA harness `scripts/qa/` (`cdp.mjs`, `run-layout/s1/s2.mjs`) + `npm run qa:*`; `npm test` 80/80, `npm run check` 176/176, `npm run sim` PASS, `scripts/qa/run-s2.mjs` 59/59, `run-s1.mjs` 26/26, layout 6 แท็บ×3 ขนาด docOK errors [] | DeepSeek V4.1 Flash (opencode) |
| 2026-12-18 | `feat(s3)` ถัดจาก `274d65b` | steam-s3 | Steam S3a: Electron wrapper `desktop/` (Electron 45.8.2 pin, `app://sovereign-origin/` standard+secure, contextIsolation+sandbox+no nodeIntegration), preload ฉีด `window.SovereignPlatform` v1 + `window.SovereignStorage`, save file JSON ใน `userData` + migration/corrupt backup + allowlist, Steamworks mapping แบบ opt-in (ไม่ผูก SDK, DRM-free), `src/store.js`/`src/achievements.js` เลือก shim ก่อน; tests `desktop/test/*.test.cjs` 14 + `tests/desktopStorage.test.mjs` 4; `npm test` 98/98, `npm run check` 221/221, `npm run smoke` `ok:true` (dev root + synced `desktop/web`, `consoleErrors: []`), เว็บ regression S2 59/59, S1 26/26, layout errors []; **S3b ยังค้าง** (installer/icon/SteamPipe, Steamworks live/Cloud หลังปรึกษาทนาย) | DeepSeek V4.1 Flash (opencode) |
| 2026-12-19 | `feat(s4)` ถัดจาก `2cac90c` | sprint-s4-cyber | Sprint S4: โมดูลป้องกันไซเบอร์จริงใน WAR-ROOM sub-view — `src/cyber.js` ไปป์ไลน์ 5 ชั้น (rate limit 5/8s, canonical path, WAF signatures, parameterization, HMAC-SHA256 + nonce replay guard) + verdict/layer chain/incidents, 8 attack presets + burst ×12, 5 honest toggles + weighted posture A–F, IDS corpus 28 แถว (TP14/FP2/FN0/TN12 → P 87.5% R 100% F1 93.3% FPR 14.3% Acc 92.9%), Web Crypto lab PBKDF2 100k + AES-256-GCM (AAD/tamper/fingerprint), signed command workflow; UI `src/ui/cyber.js` + Canvas 2D `src/ui/sentinel.js` + `styles/cyber.css` cyan HUD futuristics, `state.cyber` + `settings.warView` persist, TH/EN ครบ, `sw.js` PRECACHE 43; `npm test` 123/123 (เพิ่ม cyber 25), `npm run check` 250/250, `npm run sim` PASS, `npm run qa:cyber` 130/130 (`errors: []`; ตรวจ crypto/HMAC ซ้ำด้วย `node:crypto`, layout 1440/1280/1920 TH/EN, reload persistence), regression layout 18/18 `docOK=true`, S1 26/26, S2 59/59; ยังค้าง S3b (installer/SteamPipe/Steamworks live/Cloud — external) และ M4–M5 (store/launch) | DeepSeek V4.1 Flash (opencode) |
| 2026-12-19 | `feat(s5)` ถัดจาก `bb9369f` | sprint-s5-cyber-impact | Sprint S5: ผลของ CYBER DEFENSE ต่อเกมจริง — `src/cyberImpact.js` (โจมตี 7 แบบ, `simulateAttack` ซิงก์ตามไปป์ไลน์จริง, `attackChancePerHour` 2% + exposure×25%, `applyCyberBreach` หักอาหารแห้ง 8%/cap 12k · น้ำ ≤150 L · stress · รีเลย์ FREEZER 90 นาที · คอนเทนเนอร์ 60 นาที · คำสั่งปลอมตัดรีเลย์ 45 นาที · แบต 5%, `stepCyberThreat` รายชั่วโมง deterministic ใน `stepMinute`, `applyBenchBreach` ลงโทษคำขอที่ทะลุจากสนามยิง), `state.cyber.threat` + hydrate, stats ใหม่, UI `breachChip`/`impactLine`/`.fr-impact`, i18n TH/EN + `cyberEffectText`, alert critical, sw PRECACHE 44; `tests/cyberImpact.test.mjs` 18, `scripts/qa/run-cyber-impact.mjs` 19, `scripts/check.mjs` 262; `npm test` 141/141, `npm run check` 262/262, `npm run sim` PASS เลขเดิม (idle 5.1 · steward 89.8/90 runway 57.0d · farmer 75.6 · careless 2.5), `qa:cyber-impact` 19/19 `errors: []`, `qa:cyber` 130/130, `qa:layout` 18/18 `docOK=true`; ยังค้าง S3b/M4–M5 (external) | Freebuff (Buffy) |
| 2026-12-19 | `feat(s6)` ถัดจาก `2016b51` | sprint-s6-incident-zero | Sprint S6: เดโม 10 นาทีแรก "Incident Zero" — `src/incidentZero.js` (arm cold-start 5 ชั้นปิด + deadline 240 นาทีเกม, 4 คลื่น traversal/sqli/forged/burst ตัดสินด้วย `simulateAttack` จริง, ทะลุ → `applyCyberBreach` จริง, ครบ → +40 XP + `stats.incidentZeroWins`, skip, auto-resolve ใน `stepMinute`, `hydrateIncident`), state/sim: `state.incident`, stats `incidentZeroWins/Lost/Skipped`, `createInitialState(seed,{incidentZero:true})` เท่านั้น, `stepCyberThreat` หยุดระหว่าง incident active; UI: แถบ incident (tag/ข้อความ/นับถอยหลัง/ปุ่ม INTERCEPT+SKIP/wave chips 4 ตัว), toast params/tone, `?incident=0` ปิดเดโม + QA เดิม 5 ไฟล์ต่อ query; `tests/incidentZero.test.mjs` 14, `scripts/qa/run-incident-zero.mjs` 19, check `[13]`; `npm test` 155/155 · `npm run check` 277/277 · sim PASS เลขเดิม · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:layout` 18/18 `docOK=true` · `qa:s1` 26/26 · `qa:s2` 59/59 | Buffy (Freebuff agent) |
| 2026-12-19 | `feat(s7)` ถัดจาก `f8288b7` | sprint-s7-obsidian-depth | Sprint S7: กราฟิก futuristic ทั้งเกม — `styles/fx.css` (ambient grid/glow backdrop, glass chrome topbar/rail/bottombar, card depth + corner light + hover glow, boot overlay ใหม่, cyber header light sweep เคารพ reduced-motion), `src/ui/sentinel.js` depth (vanishing-point deck, hex data streams, tilted orbital arcs), `index.html` + `sw.js` (46) + `scripts/check.mjs` ส่วน `[14]` (10 checks); เดโมป้องกันไซเบอร์ของจริงคงเดิม (S4/S5/S6); อัปเดตแผนกราฟิก/Steam ในคิว; `npm test` 155/155 · `npm run check` 289/289 · sim PASS เลขเดิม · `qa:layout` 18/18 `docOK=true` · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:s1` 26/26 · `qa:s2` 59/59 | Buffy (Freebuff agent) |
| 2026-12-19 | `feat(s8)` ถัดจาก `47bc2b9` | sprint-s8-cyber-depth | Sprint S8: 3D depth layer หน้า CYBER DEFENSE — `src/ui/cyberDepth.js` (tunnel perspective, ด่าน 5 ชั้นตามไปป์ไลน์จริงสีตาม toggle, ambient packets, pulse จาก verdict จริง, pointer parallax, reduce-motion), `src/ui/cyber.js` (canvas + pointer + frame), `styles/cyber.css` (layering + การ์ดโปร่งแสง), `sw.js` (47), `package.json` `qa:cyber-depth`, `scripts/check.mjs` `[15]`, `scripts/qa/run-cyber-depth.mjs` 10 checks; `npm test` 155/155 · `npm run check` 300/300 · sim PASS เลขเดิม · `qa:cyber-depth` 10/10 · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:s1` 26/26 · `qa:s2` 59/59 | Buffy (Freebuff agent) |
| 2026-12-19 | `docs(graphics)` ถัดจาก `acc0e1a` | graphics-plan | เพิ่มแผนพัฒนากราฟิก S9–S13 — `docs/steam/GRAPHICS_PLAN.md` (ทิศทาง "ล้ำ" ของเกมแนว diegetic OS, 5 สปรินต์: motion system / CAM-01 layered world / data-viz depth / cinematic boot / store kit & trailer, ลำดับ+DoD+ความเสี่ยง+สิ่งที่ไม่ทำ), แถว+หัวข้อแผนใน `QUEUE.md`, D29, `STATUS.md`; ไม่แตะโค้ดเกม | Buffy (Freebuff agent) |
| 2026-12-19 | `feat(s10)` ถัดจาก `078c3fa` | sprint-s10-cam | Sprint S10: CAM-01 Layered World — `src/ui/charts.js` (`drawCctv` ฉาก pseudo-3D หลายชั้น + `camSky`/`camPalette`/`paintCamStatic`/`CAM_CACHE` + โหมด AUTO/DAY/NV/THERMAL + dataset cam*), `src/ui/warRoom.js` (ปุ่ม cam-mode, cycleCamMode, HUD), `src/main.js` (case cam-mode), `styles/tokens.css` (โทเคน CAM S10), `src/i18n.js` (TH/EN), `package.json` `qa:cam`, `scripts/check.mjs` `[17]` (332), `scripts/qa/run-cam.mjs` 13 checks, แก้ waitFor flake ใน `scripts/qa/run-cyber-depth.mjs`; `npm test` 155/155 · `check` 332/332 · sim PASS เลขเดิม · `qa:cam` 13/13 (frame avg 1.18ms max 2.67ms) · `qa:motion` 10/10 · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:s1` 26/26 · `qa:s2` 59/59 | Buffy (Freebuff agent) |
| 2026-12-19 | `feat(s9)` ถัดจาก `26d93e8` | sprint-s9-motion | Sprint S9: Motion System — `src/ui/motion.js` (animateNumber/easeOutCubic/reducedMotion), tokens `--m-fast/base/slow/chart` + `--ease-out` ใน `styles/tokens.css`, `.bar-fill` ใช้ token, topbar/KPI/cyber posture+HUD tween ไปหาค่าจริง, กราฟ COMMAND+ENERGY draw-in ครั้งแรกที่เห็น, `sw.js` (48), `package.json` `qa:motion`, `scripts/check.mjs` `[16]` (316), `scripts/qa/run-motion.mjs` 10 checks; `npm test` 155/155 · `check` 316/316 · sim PASS เลขเดิม · `qa:motion` 10/10 · `qa:layout` 18/18 · `qa:incident` 19/19 · `qa:cyber` 130/130 · `qa:cyber-impact` 19/19 · `qa:cyber-depth` 10/10 · `qa:s1` 26/26 · `qa:s2` 59/59 | Buffy (Freebuff agent) |
