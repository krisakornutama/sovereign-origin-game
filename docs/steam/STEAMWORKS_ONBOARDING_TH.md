# คู่มือ Steamworks + SteamPipe (ภาษาไทย) — OUTPOST 90

> เอกสารนี้สำหรับเจ้าของโปรเจกต์ อ่านแบบไม่ต้องรู้เรื่อง Steam มาก่อน
> อัปเดต: 2026-12-19 · สถานะ: **ยังไม่ได้สร้างบัญชี Steamworks** — ทำขั้นที่ 1–3 ด้วยตัวเอง แล้วส่ง **App ID** ให้ผู้พัฒนาเพื่อทำขั้นที่ 4–7 ต่อ

---

## 0. สรุประบบของ Steam (สั้น ๆ)

- **Steamworks** = เว็บหลังบ้านของนักพัฒนา ใช้สร้างหน้าเกม ร้านค้า และส่งไฟล์เกม (ฟรีสมัคร แต่มีค่าธรรมเนียม👇)
- **App ID** = เลขประจำเกมของเรา (Steam ออกให้ตอนสร้างแอป) — ใช้ผูก achievement, cloud, SteamPipe
- **Depot** = ถังเก็บไฟล์เกมจริง (คนละถังกับหน้า App) ซื้อเกมแล้ว Steam จะโหลดไฟล์จาก depot ลงเครื่อง
  - เกมนี้ใช้ 1 depot: **Windows x64** ภายในคือโฟลเดอร์ `desktop/release/win-unpacked/` (ไม่ใช่ไฟล์ setup/portable)
- **SteamPipe** = ระบบส่งไฟล์ขึ้น depot ผ่านโปรแกรม `steamcmd` (ฟรี) แล้วค่อยกด **Build Review** ให้ Valve ตรวจก่อนขึ้นจริง
- **Steam Cloud** = เซฟเกมข้ามเครื่อง (ยังไม่เปิด; ผู้พัฒนาจะตัดสินใจแบบ Auto-Cloud ชี้ `sovereign-origin-save.json` หลังปรึกษาทนาย)

---

## 1. เตรียมตัวก่อนสมัคร (ใช้เวลา ~30–60 นาที)

1. **บัญชี Steam ส่วนตัว** ที่ซื้อเกมแล้ว (ไม่ต้องมีเกมขาย)
2. **อีเมล** ที่ใช้งานได้ + **เบอร์โทร** และ **Steam Guard Mobile Authenticator** บนมือถือ (ใช้ยืนยันตัวตนและขอรหัสตอนอัปโหลด)
3. **ค่าธรรมเนียม Steamworks 100 USD** (จ่ายครั้งเดียวต่อแอป ผ่านหน้าสมัคร; คืนได้เมื่อขายถึงเป้า $1,000 ตามเงื่อนไขของ Valve)
4. **ข้อมูลสำหรับภาษี (US tax interview)**: ชื่อ-ที่อยู่, เลขบัตรประชาชน/Passthrough, ประเทศ
   - ไทยมักกรอกเป็น **individual** หรือนิติบุคคล (ขึ้นกับว่าขายในนามใคร); ระบบطلب W-8BEN (บุคคล) / W-8BEN-E (นิติบุคคล)
5. **ข้อมูลธนาคารรับเงิน**: ชื่อบัญชี, เลขบัญชี, Swift/BIC, ชื่อธนาคาร · และข้อมูลผู้รับผลประโยชน์ (individual)
6. **ข้อมูลหน้าร้านเบื้องหลัง** (ระบบจะขอระหว่างสร้าง App): ชื่อเกม, ประเภท, ภาษาอังกฤษเป็นหลัก

> อย่าให้รหัสผ่าน/2FA/ข้อมูลภาษีกับผู้พัฒนา — ทำขั้นนี้เองในเบราว์เซอร์ของคุณเท่านั้น

---

## 2. สมัคร Steamworks

1. เปิด <https://partner.steamgames.com> → **Sign in** ด้วยบัญชี Steam
2. กรอกแบบฟอร์มสมัคร (ข้อมูลบริษัท/บุคคล, ที่อยู่, เบอร์โทร, ภาษี)
3. จ่ายค่าธรรมเนียม $100 ตามหน้าจอ (บัตรเครดิต/เดบิต) — หลังจ่ายแล้วบัญชีจะยังมีสถานะรอตรวจเอกสารบางกรณี ระบบแจ้งทางอีเมล
4. ตั้ง **Steam Guard Mobile Authenticator** และเปิด **Two-factor** ในบัญชี Steam
5. ติดตามสถานะการยืนยันตัวตน/ภาษีในหน้า Steamworks จนขึ้นว่า **Ready / Tax interview complete**

---

## 3. สร้าง App + Depot (หลังอนุมัติบัญชี)

1. Steamworks → **Games & Applications** → **Create New Application**
   - ชื่อ: `OUTPOST 90` (Sovereign Origin OS เป็นชื่อ OS ในเกม; เปลี่ยนใน Steamworks ได้ก่อน launch)
   - ประเภท: **Game**
   - ระบบจะออก **App ID** ตัวเลข เช่น `1234567`
2. เข้าแอป → **SteamPipe → Depots** → **Create New Depot**
   - ตั้งชื่อ `OUTPOST 90 Windows x64`
   - ผูก Operating System: **Windows**
   - ระบบจะออก **Depot ID** ตัวเลข เช่น `1234568`
3. ตั้ง **Launch Options** (SteamPipe → Installation → Launch Options)
   - Executable: `OUTPOST 90.exe`
   - OS: Windows · 32-bit? **ไม่ต้อง** (เป็น x64)
4. **ส่งข้อมูลกลับมาให้ผู้พัฒนา:** `App ID` + `Depot ID`

> Achievement/Stats ยังไม่ต้องสร้างเอง — รายการพร้อมแล้ว 20 achievement (`ACH_*`) + 8 stats (`STAT_*`) ผู้พัฒนาจะใส่ให้ตรงกับ `desktop/src/steam.cjs`

---

## 4. สิ่งที่ผู้พัฒนาทำต่อทันทีเมื่อได้ App ID + Depot ID

1. รัน `cd desktop && npm run package` → ได้ `release/win-unpacked/`, setup, portable, `SHA256SUMS.txt`, `release-manifest.json`
2. รัน `cd desktop && npm run steampipe -- --app-id <APP_ID> --depot-id <DEPOT_ID>`
   → สร้าง `release/steampipe/app_build.vdf`, `depot_build.vdf`, `upload.ps1` จาก template ใน `docs/steam/steampipe/`
3. ใน `upload.ps1` เปลี่ยน `<STEAM_USERNAME>` เป็นชื่อบัญชี Steam ของคุณ แล้วรันด้วย `steamcmd` (คุณกรอกรหัส Steam Guard เอง)
   - ติดตั้ง `steamcmd`: ดาวน์โหลดจาก <https://developer.valvesoftware.com/wiki/SteamCMD> วางไว้ที่ เช่น `C:\steamcmd\steamcmd.exe` แล้วตั้ง `STEAMCMD` เป็น path นั้น
   - ถ้าต้องการรันด้วยตัวเอง: `powershell -ExecutionPolicy Bypass -File release\steampipe\upload.ps1`
4. ตรวจใน Steamworks → SteamPipe → Builds ว่า build ขึ้นสถานะ **OK** → ตั้งเป็น branch `default`
5. สร้าง Achievements 20 รายการ + Stats 8 รายการใน Steamworks ให้ชื่อตรงกับ `ACH_*` / `STAT_*`
6. ติดตั้ง `steamworks.js` ใน `desktop/` (หลังปรึกษาทนายเรื่อง AGPL) + ตั้ง `SOVEREIGN_STEAM_APP_ID` → ทดสอบ achievement/stat ใน Steam client จริง
7. ส่ง **Build Review** (Valve ตรวจ ~3–5 วันทำการ; ช่วงคิวยาวถึง ~12 วัน)
8. ตั้ง **Steam Cloud** (Auto-Cloud ชี้ `sovereign-origin-save.json`) เมื่อตัดสินใจร่วมกับทนาย
9. ก่อนขาย: หน้าคู่มือร้าน, ราคา/regional, Coming Soon ≥ 2 สัปดาห์, Privacy policy URL, Content survey (รวม AI disclosure) → กด **Release** เอง

---

## 5. Achievement / Stat ที่ต้องมีใน Steamworks

**Achievements (20)** — API name = `ACH_` + id ตัวพิมพ์ใหญ่:

`ACH_FIRST_HARVEST`, `ACH_HARVESTS_10`, `ACH_VICTORY`, `ACH_PERFECT_VICTORY`, `ACH_ENDLESS`,
`ACH_DAY_7`, `ACH_DAY_30`, `ACH_DAY_60`, `ACH_RULE_FIRST_FIRE`, `ACH_RULE_FIRES_25`,
`ACH_CUSTOM_RULE`, `ACH_AI_FIRST_JOB`, `ACH_AI_JOBS_5`, `ACH_DRILL_VERIFIED`, `ACH_COMPOST_FIRST`,
`ACH_EGGS_24`, `ACH_CRISIS_FIRST`, `ACH_CRISIS_10`, `ACH_BLACKOUT_FREE_30`, `ACH_MAX_SKILL`

**Stats (8)** — API name = `STAT_*` (integer):

`STAT_DAYS_COMPLETED`, `STAT_VICTORIES`, `STAT_BLACKOUTS`, `STAT_HARVESTS`,
`STAT_SPOILED_KCAL`, `STAT_RULE_FIRES`, `STAT_AI_JOBS`, `STAT_CRISES`

---

## 6. ข้อควรรู้ด้านกฎหมาย/ค่าใช้จ่าย

- เกมเป็น **AGPL-3.0-only** และขายแบบ **DRM-free** — **ไม่ใส่ Steam DRM/SteamStub**
- **Steamworks SDK ไม่ผูกเข้าโค้ดเกมหลัก**; wrapper (`desktop/`) เป็นคนเรียกผ่าน `window.SovereignPlatform` และต้อง **ปรึกษาทนายก่อน** ส่ง build ที่ผูก SDK
- ตัวเกมยังเล่น/ปลด achievement ได้เองแบบออฟไลน์โดยไม่ต้องมี SDK
- ค่าธรรมเนียม Steamworks $100 ต่อแอป, Valve หักส่วนแบ่งตามข้อตกลง (ดูใน Steamworks)
- build ปัจจุบัน **unsigned** (ยังไม่มีใบรับรอง code signing) — Windows SmartScreen อาจเตือนตอนเปิดครั้งแรก (ไม่ใช่ไวรัส; ตรวจ hash ใน `SHA256SUMS.txt` ได้)
- ไฟล์ VDF ใน `docs/steam/steampipe/` เป็นเพียง **template** ยังไม่มี App ID/Depot ID จริงอยู่ใน repo
