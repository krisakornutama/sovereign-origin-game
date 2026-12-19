# S14 — Steam Store Page Copy (TH / EN) + Trailer Storyboard

> เอกสารร่างข้อความหน้าร้านและสตอรีบอร์ดตัวอย่าง — ยังไม่ใช่ข้อความที่ส่งเข้า Steamworks
> ทุกข้อความต้องตรงกับเกมจริง (ดูรายการฟีเจอร์ท้ายไฟล์); ห้ามเพิ่มเคลมที่ยังไม่มีในเกม
> รูปภาพประกอบ: `docs/steam/store/svg/` (master) + `store-assets/` (เรนเดอร์/ภาพถ่ายจริงจาก `npm run qa:shots`)

## 1. ชื่อเกมและคำโปรย

| ฟิลด์ | ไทย (ค่าเริ่มต้น) | English |
| --- | --- | --- |
| ชื่อเกม | OUTPOST 90 | OUTPOST 90 |
| ชื่อระบบปฏิบัติการในเกม | Sovereign Origin OS | Sovereign Origin OS |
| คำโปรยสั้น (tagline) | เอาชีวิตรอด 90 วันในฐานโดดเดี่ยว — ผ่านหน้าจอระบบปฏิบัติการ | Survive 90 days at a remote outpost — through a diegetic OS |
| คำโปรยรอง | Diegetic Survival Simulation | Diegetic Survival Simulation |

## 2. Short Description (~300 ตัวอักษร)

**ไทย:**
> OUTPOST 90 — เกมเอาชีวิตรอด 90 วันผ่านหน้าจอ Sovereign Origin OS: บริหารพลังงานโซลาร์และแบตเตอรี่ ตู้แช่เย็น ฟาร์ม ปศุสัตว์ ระบบแจ้งเตือน และ AI Node ในเครื่อง ฝ่าวิกฤต 8 แบบ พร้อม Rule Engine ที่คุณตั้งกฎเอง ออฟไลน์ล้วน ไทย/อังกฤษ

**English:**
> OUTPOST 90 is a diegetic OS survival simulation: manage solar and battery power, the cold chain, farm beds and livestock, alert fanout and a local AI Node through eight crises. Build your own alert rules and survive 90 days. Fully offline, TH/EN.

## 3. About This Game

### ไทย

**OUTPOST 90 — คุณคือผู้ควบคุมฐานวิจัยโดดเดี่ยว — และหน้าจอนี้คือทุกสิ่งทุกอย่างที่คุณมี**

OUTPOST 90 คือเกมบริหารเอาชีวิตรอดที่เล่าเรื่องผ่าน Sovereign Origin OS ระบบปฏิบัติการสมมติบนจอคุณ ทุกกราฟ แผนผัง กล้อง และตัวเลข watts ถูกวาดสดจากสถานะเกมจริง ไม่มีภาพตัดต่อ

**6 แท็บในเชลล์เดียว**
- **COMMAND** — ภาพรวม 24 ชั่วโมง: แบตเตอรี่ โหลด พยากรณ์ 3 วัน กระแสแจ้งเตือน และคู่มือภาคสนาม
- **ENERGY** — ผังโซลาร์/แบตเตอรี่/อินเวอร์เตอร์/รีเลย์ 5 ตัว พร้อม Rule Engine: ตั้งเงื่อนไขเอง เลือกเป้าหมาย ดูตัวอย่างก่อนใช้ และติดตามผลในคิวงาน
- **FARM** — แปลงปลูก ปศุสัตว์ ปุ๋ยหมัก และห่วงโซ่ความเย็นในตู้แช่แข็งที่ต้องคุมอุณหภูมิไม่ให้อาหารเน่าเสีย
- **WAR-ROOM** — กล้อง CAM-01 แบบหลายชั้น, ระบบแจ้งเตือนหลายช่องทาง (LINE/Telegram/Discord/เสียง/SMS จำลอง), และ **CYBER DEFENSE**: Sentinel Grid, IDS telemetry, Web Crypto lab, คำสั่ง signed/replay/tamper
- **AI NODE** — โมเดลในเครื่องสามระดับ (3B / 8B / 14B) พร้อมคิวงานจริง (พยากรณ์ วินิจฉัย เสนอกฎ ตรวจระบบ) ที่กินไฟและ VRAM จริง
- **LIFE & OPS** — สุขภาพ ความเครียด พลังงาน และทักษะผู้ควบคุม, สถาปัตยกรรมระบบ, backup/restore drill, ส่งออก/นำเข้าเซฟ และบันทึกความสำเร็จ

**วิกฤต 8 แบบ — และ INCIDENT ZERO**
พายุไฟดับ ไฟกระชากในตู้แช่ การล่มของบริการ เซ็นเซอร์เพี้ยน ระบบจ่ายอาหารติดขัด โรคพืช ฯลฯ ทุกวิกฤตบังคับให้เลือกหนทางภายใต้ข้อมูลที่มี — และรอบแรกของการเล่นจะเปิดด้วย Incident Zero ที่ไต่ระดับจากเหตุสุดวิสัยไปสู่ Cyber Defense

**ออกแบบมาให้เล่นซ้ำและเล่นจริงจัง**
- 90 วันจบรอบ (Victory/Day 90) + Endless หลังจบ
- 4 ระดับความยาก: Easy / Normal / Hard / Extreme
- บทช่วยสอนแบบ spotlight ที่เริ่มอัตโนมัติในรอบใหม่ (ข้ามได้)
- ความสำเร็จ 20 รายการ, ภาพรวมรายงานจบรอบ 7 ตัวชี้วัด, ธีม Holographic Command
- รองรับคีย์บอร์ด (1–6, Space, Esc) และเกมแพด (A/B/START, LB/RB, D-pad)
- ไทย (ค่าเริ่มต้น) และอังกฤษ สลับได้ทันที
- ออฟไลน์ 100% ไม่มี telemetry ไม่มีบัญชีผู้ใช้ เซฟอยู่ในเครื่องคุณ

**ใช้เอนจินอะไร?** ไม่ใช้เอนจินเชิงพาณิชย์ — ตัวเกมเป็น HTML/CSS/JS ล้วน (ES Modules, ไม่มี dependency) รันอยู่บน Electron สำหรับ Windows และมีเดโมเว็บให้ลองเล่น

ซอร์สโค้ดเปิดเผยภายใต้ **AGPL-3.0-only** — ตรวจ แก้ไข และเผยแพร่ต่อได้ภายใต้เงื่อนไขเดียวกัน

### English

**OUTPOST 90 — you are the solo operator of a remote research outpost — and this screen is all you have.**

OUTPOST 90 is a diegetic survival-management game told through Sovereign Origin OS, a simulated desktop OS. Every chart, schematic, camera view and watt reading is drawn live from real game state. No faked telemetry.

**Six tabs in one shell**
- **COMMAND** — 24h overview: battery, load, 3-day forecast, live alert feed and field manual
- **ENERGY** — solar / battery / inverter / relay schematic with a Rule Engine: write conditions, pick targets, preview before arming, track rule fires
- **FARM** — crop beds, livestock, compost and the freezer cold chain that keeps food from spoiling
- **WAR-ROOM** — layered CAM-01 camera, multi-channel alert fanout (LINE/Telegram/Discord/audio/SMS, simulated) and **CYBER DEFENSE**: Sentinel Grid, IDS telemetry, a Web Crypto lab and signed/replay/tamper commands
- **AI NODE** — three local-model tiers (3B / 8B / 14B) with a real job queue (forecast, diagnose, rule suggest, audit) that costs real power and VRAM
- **LIFE & OPS** — operator health, stress, stamina and skills; systems stack; backup / restore drill; save export-import; achievements

**Eight crises — and Incident Zero**
Storm outages, freezer thermal spikes, service crashes, sensor drift, supply freezes, crop blight and more. Every crisis forces a choice under incomplete information — and your first run opens with Incident Zero, ramping from cold-start failure to Cyber Defense.

**Built to replay and master**
- 90-day runs (Victory on Day 90) plus Endless after the win
- Four difficulty tiers: Easy / Normal / Hard / Extreme
- Automatic spotlight tutorial on new runs (skippable)
- 20 achievements, a 7-stat end-of-run report, Holographic Command theme
- Keyboard (1–6, Space, Esc) and gamepad (A/B/START, LB/RB, D-pad)
- Thai (default) and English, switchable instantly
- 100% offline, no telemetry, no accounts, saves stay on your device

**Engine?** No commercial engine — the game is vanilla HTML/CSS/JS (ES Modules, zero runtime dependencies), wrapped with Electron for Windows, with a playable web demo.

Source code is open under **AGPL-3.0-only** — inspect, modify and redistribute under the same terms.

## 4. Feature Bullets (ใช้ในหน้าร้าน — ห้ามเกินจริง)

- Diegetic OS shell: 6 tabs, all charts/cameras drawn live from real state
- Solar + battery + 5 relays + custom alert rules with preview and cooldowns
- Cold chain, farm beds, livestock, compost and spoilage simulation
- 8 crisis events with branching responses, 4 difficulty tiers, Endless mode
- CYBER DEFENSE: Sentinel Grid, IDS telemetry, Web Crypto lab
- Local AI Node tiers (3B/8B/14B) with real watt/VRAM cost and job queue
- 20 achievements, save export/import, offline PWA + Windows desktop app
- Thai and English throughout; keyboard and gamepad support

## 5. System Requirements (Windows)

- **OS:** Windows 10/11 x64
- **Processor:** Dual-core 2 GHz or better
- **Memory:** 4 GB RAM
- **Graphics:** No dedicated GPU required (DOM/Canvas 2D/SVG)
- **Storage:** ~400 MB available (Electron runtime included)
- **Input:** Keyboard and mouse; gamepad optional
- **Network:** Not required after download (offline)

## 6. Tags / Genre / Links

- Genre: Simulation, Strategy, Survival, Management, Indie
- Tags: Singleplayer, Simulation, Management, Survival, Strategy, Indie, 2D, Dark, Sci-fi, Offline
- Languages: Thai (default), English
- Website / demo: `https://krisakornutama.github.io/sovereign-origin-game/`
- Source: `https://github.com/krisakornutama/sovereign-origin-game`
- Privacy policy: `https://krisakornutama.github.io/sovereign-origin-game/privacy.html`
- License: AGPL-3.0-only — `https://github.com/krisakornutama/sovereign-origin-game/blob/main/LICENSE`
- Pricing: ดู `docs/steam/STEAM_PLAN.md` §5 ($4.99 แนะนำ; ตรวจ regional/launch discount เองก่อนขาย)
- Early Access: ไม่ใช่ EA — วางแผนวางขายเป็น 1.0 (ยังต้องยืนยันกับเจ้าของ)

## 7. Content Survey / AI Disclosure Notes

- ไม่มีเนื้อหารุนแรง, เพศ, สารเสพติด, การพนัน หรือการสื่อสารระหว่างผู้เล่น
- ไม่เก็บข้อมูลส่วนตัว/telemetry (ดู `privacy.html`)
- **AI disclosure:** ภาพ capsule/logo และข้อความร้านบางส่วนผลิตโดยนักพัฒนาด้วยเครื่องมือ AI-assisted; "AI Node" ในเกมเป็นแบบจำลองภายในเครื่อง ไม่ได้เชื่อมโมเดลภายนอก; ไม่มี asset ลิขสิทธิ์ของบุคคลที่สาม
- ตรวจแบบฟอร์ม Content Survey จริงใน Steamworks ก่อนส่ง (ข้อความนี้เป็นบันทึกช่วยจำ ไม่ใช่คำตอบที่ส่งแล้ว)

## 8. Trailer Storyboard (60–75 วินาที, 1080p60, H.264 MP4)

> เป้าหมาย: เปิดด้วย gameplay จริงใน 5–10 วินาทีแรก, อ่านข้อความบนมือถือได้, ไม่สปอยล์ฉากจบ
> สถานะ: **ร่าง** — ยังไม่ได้อัด/ตัดต่อ (เครื่อง build ไม่มี ffmpeg; ต้องใช้ OBS/โปรแกรมตัดต่อหรือติดตั้ง ffmpeg)

| เวลา | ภาพ (แหล่งที่มา) | ข้อความจอ (TH / EN) | เสียง |
| --- | --- | --- | --- |
| 0:00–0:03 | `08-warroom-crisis.png` → WAR-ROOM crisis banner + CAM-01 | — | siren เบา ๆ + base synth |
| 0:03–0:08 | `05-cyber-defense.png` Sentinel Grid + IDS telemetry (slow push-in) | — | pulse + bass drop เบา |
| 0:08–0:14 | `01-command.png` ไล่ hover KPI / กราฟ 24 ชม. | "ทุกตัวเลขคือสถานะจริง" / "Every number is real state" | music หลักเริ่ม |
| 0:14–0:21 | `02-energy.png` schematic + Rule Engine toggle + flow | "ควบคุมพลังงานและกฎแจ้งเตือน" / "Command power and alert rules" | click/relay clicks |
| 0:21–0:28 | `03-farm.png` + `07-life-ops.png` (cut) | "ห่วงโซ่ความเย็น ฟาร์ม และผู้ควบคุม" / "Cold chain, farm and operator" | ambience ฟาร์ม/ลม |
| 0:28–0:35 | `04-warroom-ops.png` CAM-01 multi-layer | "กล้องหลายชั้นและการแจ้งเตือนหลายช่องทาง" / "Layered cameras. Multi-channel alerts." | alert chimes |
| 0:35–0:42 | `06-ai-node.png` job queue + VRAM/power | "AI Node ในเครื่อง 3 ระดับ" / "Local AI Node — 3B / 8B / 14B" | synth swell |
| 0:42–0:50 | `09-incident-zero.png` opening + crisis choice overlay | "8 วิกฤต Incident Zero" / "8 crises. Incident Zero." | tension hit |
| 0:50–0:57 | `10-title.png` + logo | "OUTPOST 90" · "survive 90 days" | music resolve |
| 0:57–1:00 | `main_capsule_1232x706.png` หรือ logo บนพื้นเข้ม + CTA | "วางจำหน่ายบน Steam — เพิ่มใน Wishlist" / "Coming to Steam — Wishlist now" | tail + room tone |

**บันทึกการผลิต:**
- บันทึกจากเกมจริงที่ 1920×1080, 60fps; หลีกเลี่ยง cursor กระพริบและ artifact ของ devtools
- ใช้ข้อความ TH/EN คู่กันหรือตัดแยกสองเวอร์ชัน (Steam รองรับวิดีโอเดียว — แนะนำข้อความอังกฤษหลัก + ไทยรอง)
- ดนตรี/เสียง: ใช้ synth ในตัวเกม (`src/audio.js`) หรือ asset ที่มีสิทธิ์ชัดเจน; บันทึก license/disclosure ตาม checklist
- เก็บไฟล์โปรเจกต์/ซับ/สคริปต์ไว้ใน repo แยกหรือ cloud (ไม่ commit ไฟล์วิดีโอลง repo เกม)
- อัปโหลดผ่าน Steamworks หรือ YouTube แล้วผูกกับหน้าร้าน; ตรวจคุณภาพหลัง encode

## 9. Checklist ที่ยังค้างหลังเอกสารนี้

- [ ] อัด/ตัดต่อ trailer จริง + ตรวจด้วยตา
- [ ] ตรวจข้อความกับเจ้าของ (ชื่อ, ราคา, EA/1.0, ข้อความ AI disclosure)
- [ ] กรอก Store Page ใน Steamworks (ต้องมี App ID) + Content Survey + Tags
- [ ] เปลี่ยน Coming Soon → เปิดขายหลัง Build Review ผ่าน
