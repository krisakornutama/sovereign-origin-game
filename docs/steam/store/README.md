# S14 — Steam Store Kit

ชุดภาพและข้อความสำหรับหน้าร้าน Steam ของ **OUTPOST 90** (Sovereign Origin OS) — ทุกต้นฉบับเป็น SVG/DOM ที่สร้างจากสคริปต์ในโปรเจกต์ ไม่มีภาพ raster จากภายนอก

## หลักการ

- **ต้นฉบับ (commit):** `docs/steam/store/svg/*.svg` — vector ล้วน, สร้างโดย `scripts/store/art.mjs`
- **ไฟล์เรนเดอร์ (ไม่ commit):** `store-assets/capsules/*.png`, `store-assets/screenshots/*.png` — สร้างใหม่ได้ทุกเมื่อด้วยคำสั่งด้านล่าง (อยู่ใน `.gitignore`)
- **Screenshot:** ถ่ายจากเกมจริงด้วย headless Chrome (CDP) ที่ 1920×1080 โดยใช้ state ที่รันจาก core simulation จริง (seed คงที่ `0x50C0A1`) — ไม่มีภาพตัดต่อหรือกราฟปลอม

## คำสั่ง

```bash
npm run store:assets   # SVG masters → PNG (ต้องมี Chrome + desktop/build/icon.ico)
npm run qa:shots       # screenshot 1920×1080 จากเกมจริง (ต้องเปิด npm run dev ก่อน)
```

`npm run store:assets` เขียนทับ SVG ใน `docs/steam/store/svg/` และเรนเดอร์ PNG ลง `store-assets/capsules/`
`npm run qa:shots` เขียน `store-assets/screenshots/*.png` (กำหนดโฟลเดอร์อื่นได้ด้วย `STORE_OUT=<dir>`)

## Capsule / Logo / Icon (ขนาดตามที่ Steam กำหนด)

| ไฟล์ master | ขนาด (px) | ใช้ที่ |
| --- | --- | --- |
| `header_capsule_920x430.svg` | 920×430 | Header capsule |
| `header_capsule_460x215.svg` | 460×215 | Header capsule (เล็ก) |
| `small_capsule_462x174.svg` | 462×174 | Small capsule |
| `main_capsule_1232x706.svg` | 1232×706 | Main capsule |
| `vertical_capsule_748x896.svg` | 748×896 | Vertical capsule |
| `library_capsule_600x900.svg` | 600×900 | Library capsule |
| `library_hero_3840x1240.svg` | 3840×1240 | Library hero |
| `library_logo_1280x720.svg` | 1280×720 | Library logo (โปร่งใส) |
| `store_logo_300x108.svg` | 300×108 | Store logo (โปร่งใส) |
| `page_background_1438x810.svg` | 1438×810 | Store page background |
| `community_icon_184x184.svg` | 184×184 | Community icon |
| `client_icon_256x256.svg` | 256×256 | Client icon (ต้นแบบของ `client_icon.ico`) |

## Screenshot (1920×1080)

| ไฟล์ | ฉาก |
| --- | --- |
| `01-command.png` | COMMAND — ภาพรวมวันที่ 8 (กราฟพยากรณ์/แจ้งเตือนจริง) |
| `02-energy.png` | ENERGY — ผังโซลาร์/แบตเตอรี่/รีเลย์ |
| `03-farm.png` | FARM — แปลงปลูก/ปศุสัตว์/ตู้แช่แข็ง |
| `04-warroom-ops.png` | WAR-ROOM — CAM-01 + alert fanout |
| `05-cyber-defense.png` | CYBER DEFENSE — Sentinel Grid |
| `06-ai-node.png` | AI NODE — tier/คิวงาน/VRAM |
| `07-life-ops.png` | LIFE & OPS — สุขภาวะผู้ควบคุม |
| `08-warroom-crisis.png` | WAR-ROOM — วิกฤตที่กำลังเกิดขึ้น |
| `09-incident-zero.png` | Incident Zero — เปิดเกมครั้งแรก |
| `10-title.png` | Title screen |

## ข้อความร้าน / หน้าร้าน

- ข้อความ TH/EN ในเกมและ About modal อ้างนโยบายได้ที่ `privacy.html` (public URL: `https://krisakornutama.github.io/sovereign-origin-game/privacy.html`)
- Privacy URL ต้องตรงกับ `PRIVACY_URL` ใน `src/version.js`
- Checklist ก่อนเปิดร้าน: Coming Soon ≥ 2 สัปดาห์, Content Survey, ราคา/regional, Build Review — ดู `docs/steam/STEAM_PLAN.md`

## หมายเหตุ

- ไฟล์ PNG ทั้งหมดเป็น artifact ที่สร้างใหม่ได้ — ห้ามแก้ด้วยมือแล้ว commit
- ห้ามใส่ raster จากภายนอกหรือภาพที่ไม่ได้มาจากเกมจริงลงในชุดนี้
- ข้อความร้าน TH/EN + trailer storyboard: ดู `STORE_PAGE.md` ในโฟลเดอร์นี้
