# Steam Launch Checklist — Sovereign Origin OS

> อัปเดต: 2026-12-18 · อ้างอิง commit ล่าสุด `ffa3580`
> เอกสารนี้เป็น checklist วางแผนขายบน Steam **ยังไม่แก้โค้ดเกม** และไม่ใช่คำแนะนำทางกฎหมาย — ประเด็น AGPL/สัญญา ควรให้ทนายตรวจซ้ำก่อนเซ็น
> แหล่งอ้างอิงหลัก: Steamworks Documentation (Steam Direct, Coming Soon, Review Process, Content Survey, Store Assets), GNU AGPL-3.0 text/FAQ

---

## 0. สรุปสถานะตอนนี้ (ยังไม่พร้อมขาย)

| ด้าน | สถานะ | หมายเหตุ |
|---|---|---|
| ตัวเกม (เว็บ) | ✅ พร้อมเป็นเดโม | 6 แท็บ, วิกฤต 8 เหตุการณ์, AI Node, Rule Editor, เสียง 6 กลุ่ม, `npm test` 56/56, `npm run check` 121/121 |
| Balance | ✅ | idle/careless/farmer แพ้, steward ชนะ 90 วัน (หลาย seed) |
| Build สำหรับ Steam | ❌ ยังไม่มี | ยังเป็น static web ล้วน ยังไม่มีตัวห่อ Windows/.exe หรือ Steam depot |
| Store assets | ❌ ยังไม่มี | ยังไม่มี capsule / logo / library art / screenshot ชุดขาย |
| Trailer | ❌ ยังไม่มี | ยังไม่มีวิดีโอ |
| Privacy / Rating | ❌ ยังไม่มี | ยังไม่มี privacy policy page และยังไม่ได้กรอก Content Survey |
| AGPL / Notices ในตัวเกม | ⚠️ ยังไม่ครบ | มี `LICENSE` + repo public แล้ว แต่ยังไม่มีปุ่ม/หน้า "About / Source code / License" ในเกม |

**กรอบเวลาแนะนำ:** จาก "เกมเสร็จ" ถึง "กดขายได้" เผื่อ **6–8 สัปดาห์ขึ้นไป** (รวมคิวรีวิว Steam, Coming Soon ≥ 2 สัปดาห์ และเวลาเตรียม asset/build)

---

## 1. Steamworks Onboarding & Timeline

- [ ] สมัคร Steamworks แล้วเซ็น Steam Distribution Agreement + กรอกข้อมูลบริษัท/บุคคล, tax interview, bank account
- [ ] จ่ายค่า **Steam Direct** (ค่าธรรมเนียมต่อเกม 100 USD — ตรวจยอดและเงื่อนไขคืนเงินใน Steamworks อีกครั้ง)
- [ ] ยืนยันเวลาเว้นระยะหลังจ่ายค่าแอป: เอกสาร Steamworks ระบุ **21 วัน** (หน้า Steam Direct บางรอบระบุให้เผื่อ ~30 วัน — เช็กในบัญชีจริงก่อนตั้งวันวางขาย)
- [ ] สร้าง App ใน Steamworks ตั้งชื่อเกม, developer/publisher, ประเภท, ภาษา (Thai, English)
- [ ] เตรียม Store Presence → ส่งรีวิว (Valve ใช้เวลา **3–5 วันทำการ** แนะนำเผื่อ **7 วันทำการ**)
- [ ] เมื่อ Store ผ่าน → เปิดหน้า **Coming Soon** สาธารณะ **อย่างน้อย 2 สัปดาห์** ก่อนขาย (ห้ามเปลี่ยนวันวางขายใน 2 สัปดาห์สุดท้าย)
- [ ] อัปโหลด build ผ่าน SteamPipe → ส่ง **Build Review** (ปกติ 3–5 วันทำการ; ช่วงที่คิวยาวอาจถึง ~12 วันทำการ — ตรวจสถานะใน Steamworks)
- [ ] กรอกราคา/regional pricing, ตรวจ release checklist ใน Steamworks ให้ครบ
- [ ] กด **Release** เอง (เกมไม่ปล่อยอัตโนมัติตามวัน)

---

## 2. Store Assets (รูปภาพ + ข้อความ)

### 2.1 รูปภาพขั้นต่ำ (ตรวจขนาดล่าสุดใน Steamworks Assets อีกครั้ง)

- [ ] Header capsule — **920×430**
- [ ] Small capsule — **462×174**
- [ ] Main capsule — **1232×706**
- [ ] Vertical capsule — **748×896**
- [ ] Library capsule — **600×900**
- [ ] Library header — **920×430**
- [ ] Library hero — **3840×1240** (PNG, artwork ล้วน ไม่มีข้อความ/โลโก้)
- [ ] Library logo — PNG พื้นหลังโปร่งใส กว้าง 1280px และ/หรือสูง 720px
- [ ] Shortcut icon — **256×256** (ICO/PNG)
- [ ] App icon — **184×184**
- [ ] Page background — **1438×810** (optional)
- [ ] Event cover — **800×450** + Event header — **1920×622** (ถ้าจะจัด activity/event)
- [ ] **ตรวจสเปกขนาดภาพ/ระยะเวลาล่าสุดในหน้า Steamworks Partner ก่อนผลิตจริง** — ขนาดในเอกสารนี้เป็นค่าอ้างอิง ณ 2026-12-18; Steam อาจเปลี่ยนได้ ให้เช็กหน้า Steamworks Assets/Graphical Assets และ Coming Soon/Review Process ล่าสุดก่อนสั่งทำภาพหรือตั้งวันเปิดตัว
- [ ] **Screenshots อย่างน้อย 5 ภาพ** — 1920×1080 ขึ้นไป, 16:9, เป็นภาพ gameplay จริง (ไม่ใช่ mockup/art/ข้อความล้วน)
  - [ ] COMMAND (TH) — KPI + กราฟ + feed
  - [ ] ENERGY + Rule Editor เปิด (TH)
  - [ ] FARM (TH)
  - [ ] WAR-ROOM มีวิกฤต + CAM-01 overlay (TH)
  - [ ] AI tab มีคิวงานรัน + results (TH/EN อย่างละชุด)
  - [ ] LIFE & OPS (TH)
  - หมายเหตุ: ภาพ QA ปัจจุบันอยู่ใน `.qa/` (gitignored) ต้อง capture ใหม่แบบไม่มี dev artifact และตั้งชื่อไฟล์ให้ชัด

### 2.2 ข้อความหน้าร้าน

- [ ] ชื่อเกม + tagline สั้น (ไทย/อังกฤษ)
- [ ] Short description (~300 ตัวอักษร)
- [ ] About This Game: จุดขาย, 6 แท็บ, วิกฤต 8 แบบ, AI Node, Rule Editor + Preview, 90 วัน, TH/EN, offline
- [ ] Feature list / bullet points ตรงกับเกมจริง (ห้ามเคลมเกิน)
- [ ] ภาษา: Thai (default), English — ตรงกับที่เกมรองรับจริง
- [ ] System requirements: Windows 10/11 x64, RAM, พื้นที่ดิสก์, ไม่ต้องใช้ GPU แรง (เป็น 2D DOM/Canvas/SVG)
- [ ] Tag/Genre: Simulation, Strategy, Survival, Management, Indie, Singleplayer
- [ ] Links: เว็บเดโม, GitHub repo (source), ลิงก์ privacy policy
- [ ] นโยบาย Early Access: ระบุให้ชัดว่าจะขายแบบ Early Access หรือ 1.0 (ถ้า EA ต้องมีคำอธิบายแผนอัปเดต)
- [ ] Pricing + regional pricing + launch discount (ถ้ามี)
- [ ] **Content Survey** (ต้องกรอกก่อนส่งรีวิว) — ดูข้อ 5 เรื่อง AI disclosure ด้วย

---

## 3. Trailer

- [ ] ความยาว **30–90 วินาที** (แนะนำ ~60 วิ), 1080p 60fps, H.264 MP4
- [ ] เปิดด้วย gameplay จริงใน **5–10 วินาทีแรก** (มีภาพวิกฤต/กล้อง/กราฟให้เห็นทันที)
- [ ] โชว์ loop หลัก: จัดการไฟ → ตู้แช่ → ฟาร์ม → วิกฤต WAR-ROOM → AI/Rule Editor → รอดถึง Day 90
- [ ] มีข้อความ TH/EN สั้น ๆ (อ่านง่ายบนมือถือ) + แสดงชื่อเกมตอนท้าย
- [ ] ไม่มี spoiler ฉากจบ, ไม่มีภาพที่ทำให้เข้าใจผิด
- [ ] เสียงประกอบ/ดนตรี: ถ้าใช้ AI สร้างหรือ asset จากบุคคลที่สาม ให้บันทึกสิทธิ์/ licentie และ disclose ตาม Content Survey
- [ ] อัปโหลดผ่าน Steamworks (หรือ YouTube แล้วผูกกับ store page) + ตรวจความละเอียดหลัง encode
- [ ] เก็บไฟล์ต้นฉบับ (project/ซับ/enable captions) ไว้ใน repo แยกหรือ cloud

---

## 4. Build / Package (Windows)

- [x] เลือกวิธีห่อ static web → desktop: **Electron** (ตัดสิน S3a 2026-12-18; `desktop/` แพ็กเกจแยก, pin `electron@45.8.2`; ยังไม่ทำ installer — ต้องรวม license Electron/Chromium + `LICENSE` ในตัวติดตั้ง)
  - [x] **Electron** — ได้ runtime Chromium เดียวกันทุกเครื่อง; ใช้ `app://sovereign-origin/` scheme แทน `file://`; save เป็นไฟล์ JSON ผ่าน preload shim (`window.SovereignStorage`) ไม่ได้พึ่ง `localStorage` โดยตรงแล้ว
  - [ ] **Tauri** — ไม่เลือกสำหรับ v1.0 (ประเมินใหม่หลัง launch ถ้าต้องการลดขนาด)
  - ทางเลือก: ใช้ Steamworks `steamwebhelper`/overlay ไม่ได้ทำแอป standalone — ไม่แนะนำเป็นแพ็กเกจขาย
- [ ] ตัดสินใจเรื่อง **Steamworks SDK** (โน้มเอียง v1.0 DRM-free ไม่ผูก SDK):
  - [ ] ถ้าต้องการ Achievements / Cloud Save / Overlay → ต้องผูก SDK (ตรวจประเด็น AGPL ข้อ 6 ก่อน); mapping เตรียมไว้แล้วใน `desktop/src/steam.cjs` (opt-in, ยังไม่ทดสอบกับ Steam client จริง)
  - [ ] ถ้ายังไม่ทำAchievements → ส่ง build เวอร์ชันแรกโดยไม่ผูก SDK ได้ (เกมเล่นได้ครบอยู่แล้ว)
- [x] สร้าง build script (npm script แยก) ให้ build ซ้ำได้จาก source ที่เปิดเผย (AGPL ต้องให้ source ที่ build ได้) — `desktop/scripts/sync-web.mjs` (`npm run sync`) + `icon`/`prep`/`package*`/`smoke`/`manifest`/`steampipe`; packaging config `desktop/electron-builder.yml` + `run-builder.mjs` (cache/temp → `E:\SovereignBuild`) แล้ว (S3b, `d8a49a9`/`9ea9659`)
- [x] **Save adapter ก่อนปล่อยบิลด์ Electron/Tauri (สำคัญ):** `desktop/src/filestore.cjs` — `<userData>/sovereign-origin-save.json` atomic, allowlist, migration จาก `localStorage` เดิม (`sovereign-origin-os.save.v1` + `achievements.v1`), corrupt → `.corrupt-<ts>`; ทดสอบ reload/migration/corrupt แล้ว (S3a); Steam Cloud ยังไม่เปิด
- [x] **DRM-free สำหรับ v1.0:** ไม่ใส่ SteamStub/Steam DRM (ไม่ผูก DRM wrapper กับไฟล์เกม) — สอดคล้องกับ AGPL และลดปัญหาการรัน/แจกจ่าย; ถ้าจะเพิ่ม DRM ภายหลังต้องตรวจ AGPL ก่อน (S3a ไม่ได้ใส่ DRM ใด ๆ)
- [x] Windows icon `.ico`, ชื่อแอป, version info, publisher, install path, uninstaller — ทำแล้ว (S3b `d8a49a9`): `.ico` สร้างจาก `assets/icon.svg` ตอน build, ProductName/FileVersion 0.1.0/CompanyName/LegalCopyright, NSIS guided installer เลือกโฟลเดอร์ติดตั้งได้ + uninstaller (เก็บ save); ทดสอบติดตั้ง/ถอนเงียบบนเครื่องนี้ผ่าน (`9ea9659`), build ยัง unsigned
- [ ] เปิด **Steam DRM แบบไม่บังคับ** หรือปิด (ดูข้อ 6 เรื่อง AGPL — แนะนำให้ปิด DRM)
- [ ] ทดสอบ:
  - [ ] ติดตั้งใหม่บนเครื่องสะอาด / Windows user ใหม่ (ทดสอบติดตั้ง/ถอน/offline-smoke บนเครื่องนี้ผ่านแล้ว — ยังไม่ได้เครื่องสะอาดแยก)
  - [ ] รันออฟไลน์ (Steam offline mode)
  - [ ] Save/load ใน Electron (localStorage อยู่รอดหลังปิด/เปิด, อัปเดตไม่ลบ save เก่า)
  - [ ] Alt+Tab, F11/fullscreen, ความละเอียด 1280×800 / 1440×900 / 1920×1080, DPI 125–150%
  - [ ] Keyboard 1–6 / Space, ภาษา TH/EN, เสียง (ทดสอบด้วยหูฟังจริงก่อนขาย)
  - [ ] Steam Overlay (ถ้าเปิด), cloud sync (ถ้ามี), uninstall
- [ ] SteamPipe:
  - [x] เตรียม `app_build.vdf` / `depot_build.vdf` templates + `upload.ps1.template` + `npm run steampipe` (`docs/steam/steampipe/`, `9ea9659`); launch option ต้องตั้งเป็น `Sovereign Origin OS.exe`
  - [ ] ตั้ง Depot (Windows x64) + launch option `Sovereign Origin OS.exe` จริงใน Steamworks (ต้องมี App ID/Depot ID)
  - [ ] อัปโหลดด้วย `steamcmd` + ตรวจ branch `default` และ build id
  - [ ] ตั้ง build review (`Set Build Live`/ส่งตรวจ) และตรวจว่า build ตรงกับ source tag ที่จะ release
- [ ] เก็บ artifact: installer/zip, SHA-256, build log, source tag `vX.Y.Z` — `release/SHA256SUMS.txt` + `release/release-manifest.json` สร้างได้แล้ว (`npm run manifest`); ยังต้องสร้าง tag ตอน release จริง

---

## 5. Privacy / Data / Rating

- [ ] **Privacy Policy page** (URL สาธารณะ) ระบุ:
  - [ ] เกมไม่เก็บข้อมูลส่วนตัว, ไม่มีบัญชีผู้ใช้, ไม่มี analytics/telemetry/ad SDK, ไม่ส่งข้อมูลออก network
  - [ ] Save เก็บใน `localStorage` บนเครื่องผู้เล่นเท่านั้น (ใน Electron เก็บใน userData ของแอป)
  - [ ] เว็บเดโม GitHub Pages: โฮสต์อาจเก็บ access log ตามนโยบาย GitHub; Steam client เก็บข้อมูลตามนโยบาย Valve
  - [ ] ช่องทางติดต่อ (อีเมล/ฟอร์ม) สำหรับคำถามข้อมูลส่วนตัว
  - [ ] วันที่อัปเดต + เวอร์ชัน
- [ ] ถ้ามีเว็บไซต์/เดโม: ลิงก์ privacy policy จากหน้าร้าน Steam และจาก About ในเกม
- [ ] **Content Survey / Age Rating** ใน Steamworks:
  - [ ] ตอบคำถามเนื้อหา: ไม่มี violence/gore, sex, drugs, gambling, profanity; มีความกดดันเรื่องเอาชีวิตรอด/burnout (describe truthfully)
  - [ ] ตรวจ rating ที่ Steam แสดงตามคำตอบ + ข้อกำหนดภูมิภาค (เช่น USK, Brazil, Korea) ถ้า Steam จัดการให้
  - [ ] **AI disclosure**:
    - [ ] ตัวเกม: "AI Node" เป็น simulation ไม่ได้สร้าง content แบบ generative — ระบุในคำอธิบายตามจริง
    - [ ] ระหว่างพัฒนา: ถ้าใช้ AI ช่วยเขียนโค้ด/ภาพ/เสียง/วิดีโอ/ข้อความในร้านค้า ต้อง disclose ในหัวข้อ Pre-Generated ของ Content Survey (นโยบาย Steam ตั้งแต่ 2024)
    - [ ] หลีกเลี่ยงการใช้ภาพ AI ที่เลียนสไตล์/ตัวละครที่มีลิขสิทธิ์ และเก็บหลักฐานสิทธิ์ asset ทุกชิ้น
- [ ] EULA / ข้อตกลงผู้ใช้: ใช้ AGPL-3.0 เป็นหลัก (ดูข้อ 6) ไม่เพิ่มข้อห้ามที่ขัดกับ AGPL

---

## 6. AGPL-3.0 Checklist (สำคัญที่สุดก่อนขาย)

> เกมนี้เป็น **AGPL-3.0-only** (ดู `LICENSE`) และข้อมูล seed/knowledge มาจาก `krisakornutama/sovereign-origin` (AGPL-3.0)
> AGPL **อนุญาตให้ขาย** ได้ แต่ผู้ซื้อได้รับสิทธิ์ตาม AGPL เดิม

- [ ] **ยืนยันสถานะความเป็นเจ้าของโค้ด/dependency ก่อนขาย:** ตรวจว่าใครเป็นเจ้าของลิขสิทธิ์แต่ละส่วน — โค้ดที่เขียนเอง (sole copyright holder) vs ส่วนที่มาจาก third-party AGPL (เช่น `sovereign-origin` seed/knowledge, runtime Electron/Tauri) — บันทึกเป็นตาราง ownership/dependency + license ให้ชัด และคง `LICENSE` + attribution ไว้
  - [ ] **โน้ตตรวจเพิ่ม (ownership ของ `seed/knowledge`):** ก่อนระบุในตารางว่าเป็น third-party AGPL ให้ตรวจที่มาแต่ละรายการก่อน — เนื้อหา `data/seed/sovereign-origin.seed.json` (`knowledge[]`, `relays[]`, `farmPlots[]`) และ `sovereign-origin` repo เป็นงานที่เจ้าของโปรเจกต์เขียนเอง หรือมีข้อความ/ข้อมูลจากบุคคลที่สามปนอยู่ (ดู commit author, เอกสารอ้างอิงใน `knowledge/*.txt`, และ license ของ upstream) แล้วจึงระบุสถานะ sole copyright holder vs third-party AGPL ให้ตรงความจริง
- [ ] **ทางเลือก DRM-free สำหรับ v1.0:** เลือกไม่ใส่ SteamStub/Steam DRM และไม่ผูก Steamworks SDK ถ้ายังไม่จำเป็น — ประกาศให้ชัดใน release notes ว่า v1.0 เป็น DRM-free
- [ ] ไม่เพิ่มข้อจำกัดซ้อน เช่น DRM/EULA ที่ห้ามคัดลอก, ห้ามแก้, ห้ามแจก source — AGPL §10/§11 ห้าม additional restrictions
- [ ] **Source offer สำหรับ build ที่ขาย**:
  - [ ] tag source บน GitHub ตรงกับ build ที่อัปโหลด Steam (เช่น `v1.0.0`) + เปิด public repo
  - [ ] แนบ/ลิงก์ source archive (หรือเขียนคำเสนอ source 3 ปี) ในช่องทางที่ผู้ซื้อเห็นชัด
  - [ ] ให้ source ที่ "preferred form" รวม build scripts/installer config ที่ใช้สร้าง binary นั้น
  - [ ] ถ้าแก้โค้ดหลัง deploy บนเว็บ (GitHub Pages) ต้องอัปเดต source เว็บด้วย (AGPL §13 network users)
- [ ] **Prominent notice ในตัว game/หน้าร้าน**:
  - [ ] เพิ่มหน้า "About / License / Source code" ในเกม (ยังไม่มี — งานโค้ดรอบถัดไป) แสดง copyright, AGPL-3.0, ไม่มี warranty, ลิงก์ source + license
  - [ ] ใส่ลิงก์ source + `LICENSE` ใน README ที่แจกกับ build, หน้าร้าน Steam และ privacy/legal page
  - [ ] ถ้าใช้ Electron/Tauri: รวม license ของ runtime (Electron: `LICENSE`, `LICENSES.chromium.html`; Tauri: license assets) ในตัวติดตั้ง
  - [ ] ระบุวันที่/เครื่องหมายว่า modified ตาม AGPL §5(a) ถ้ามีการดัดแปลงไฟล์ต้นฉบับ
- [ ] **Steamworks SDK + AGPL** (ต้องตรวจกับทนาย/ผู้เชี่ยวชาญ):
  - [ ] Steamworks SDK เป็น proprietary ของ Valve — การ link เข้ากับโค้ด AGPL อาจทำให้เกิดคำถามเรื่องการแจก source รวม/ข้อจำกัด และอาจขัดกับเป้าหมาย AGPL
  - [ ] ทางเลือกปลอดภัยกว่า: ขายเวอร์ชันแรก**ไม่ผูก Steamworks SDK** (ไม่ทำ achievements/cloud ในตัวเกม) หรือแยกส่วน integration ให้ชัดและปรึกษา Valve/ทนายก่อน
  - [ ] Steam DRM (ถ้าใช้) ต้องไม่กีดกันสิทธิ์ตาม AGPL — แนะนำ **ไม่เปิด Steam DRM**
- [ ] ตรวจ asset/เสียง/ฟอนต์: เกมนี้ไม่มีภาพ raster, ไม่มี dependency runtime, เสียงสังเคราะห์ด้วย Web Audio — ถ้าเพิ่ม asset ใหม่ต้องมี license ที่เข้ากันได้กับ AGPL (ไม่ใช้ CC-BY-NC/ND, ระวัง CC-BY-SA เวอร์ชันเก่า)
- [ ] เก็บหลักฐาน: commit hash, tag, archive hash, ลิงก์ source ที่ใส่ในร้าน, วันที่เผยแพร่
- [ ] จำไว้ว่า: ผู้ซื้อมีสิทธิ์แจกต่อ/ขายต่อ/ดัดแปลงงานได้ตาม AGPL — โมเดลรายได้จึงควรเป็น "ขายสำเนา/ความสะดวก/สนับสนุน" ไม่ใช่การควบคุมการคัดลอก

---

## 7. Pre-Launch QA & Launch Day

- [ ] Playtest จริง 90 วัน (หรืออย่างน้อย Day 1–30) โดยคนที่ไม่ใช่นักพัฒนา + จด bug
- [ ] ทดสอบเสียงจริงด้วยหูฟัง/ลำโพง, Mute, autoplay หลังคลิกครั้งแรก
- [ ] ทดสอบ TH/EN ทุกหน้า, ตัวเลข/วันที่, คีย์ลัด 1–6/Space, modal pause
- [ ] **ตรวจฟอนต์/asset ออฟไลน์ 100% ไม่พึ่ง CDN:** ไม่มีฟอนต์/ภาพ/สคริปต์/สไตล์จากภายนอก (ปัจจุบันใช้ system fonts, ไม่มี `<img>`, ไม่มี dependency runtime — ให้คงข้อนี้ไว้และตรวจใน build wrapper ว่ามี request ออกเน็ตหรือไม่)
- [ ] **ทดสอบความอ่านง่ายที่ 1280×800:** ตัวอักษร/ปุ่ม/label ฟอร์ม Rule Editor และตารางยังอ่านได้ ไม่ล้นจอ (QA เดิมผ่านที่ 1440×900/1920×1080/1280×800 — ให้ตรวจซ้ำบนบิลด์ Windows จริงก่อนขาย)
- [ ] ตรวจ save migration จากเวอร์ชันเดโม/เวอร์ชันก่อน
- [ ] ทดสอบ performance บนเครื่องสเปกต่ำสุด (CPU/GPU อ่อน, จอ 1366×768)
- [ ] Press kit: logo, capsule, screenshot ชุด 1920×1080, trailer link, fact sheet, ข้อมูลติดต่อ
- [ ] ตั้ง Community Hub, ศูนย์ช่วยเหลือ/FAQ, ช่องทางรายงาน bug
- [ ] หน้าเว็บเดโม/README อัปเดตว่ามีขายบน Steam + ลิงก์ store page
- [ ] วางแผน patch แรก: source tag ใหม่ทุก release, อัปเดต source offer, changelog
- [ ] หลังขาย: ติดตามรีวิว/บั๊ก, เตรียม hotfix build branch ใน Steamworks

---

## 8. ลำดับที่แนะนำ (ทำตามนี้ประหยัดเวลา)

1. เคลียร์ AGPL/legal (ข้อ 6) + ตัดสินใจว่าจะใช้ Electron/Tauri และจะผูก Steamworks SDK หรือไม่
2. ทำ privacy policy + legal/About page ในเกม (ต้องใช้ทั้งเว็บและ build)
3. สร้าง build Windows + ทดสอบ offline/save/เสียง + SteamPipe depot
4. ทำ store assets (capsule/library/logo/icon) + screenshot 5+ + เขียนข้อความร้าน
5. อัด trailer 60 วิ
6. สมัคร Steamworks + จ่ายค่าแอป + กรอก Content Survey (รวม AI disclosure และ rating)
7. ส่ง Store Presence → ผ่าน → เปิด Coming Soon ≥ 2 สัปดาห์
8. ส่ง Build Review → ผ่าน → ตั้งราคา → กด Release
