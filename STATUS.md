# STATUS — Sovereign Origin OS (game)

> อัปเดตล่าสุด: 2026-12-18 (ระหว่างเริ่มเฟส 1)
> สถานะปัจจุบัน: **P1 = 🟡 กำลังทำ** — scaffold + seed snapshot พร้อม, กำลังเขียน core simulation และ UI

## TL;DR สำหรับ agent คนถัดไป

1. อ่าน `QUEUE.md` (กฎเหล็ก: ทุกเฟสต้อง commit + push + อัปเดตคิว)
2. งานที่ต้องทำต่อ: ดูหัวข้อ "Next up" ด้านล่าง
3. รัน: `npm run dev` → http://localhost:5173 · `npm test` · `npm run sim` · `npm run check`

## สิ่งที่ทำเสร็จแล้ว

- [x] สร้าง GitHub repo ใหม่ `krisakornutama/sovereign-origin-game` (public, AGPL-3.0)
- [x] `QUEUE.md` คิวหลัก + กฎ push ทุกเฟส, Decision Log D1–D10, เฟส 1–4 แบบติ๊กได้
- [x] `AGENTS.md` คู่มือ agent รับช่วง, `data/seed/sovereign-origin.seed.json` + provenance
- [x] GitHub Actions `pages.yml` (test → check → deploy Pages)

## กำลังทำ / ค้าง

- [ ] `src/` ทั้งหมดของเฟส 1 (state, simulation, rules, weather, audio, i18n, store, ui/*)
- [ ] `index.html` + `styles/*`
- [ ] `tests/*` + `scripts/serve.mjs`, `scripts/balance-sim.mjs`, `scripts/check.mjs`
- [ ] README + LICENSE (คัดลอกจาก repo หลักแล้ว)

## Next up (เรียงลำดับ)

1. เขียน `src/state.js`, `src/weather.js`, `src/seed.js`, `src/simulation.js`, `src/rules.js`, `src/ops.js`, `src/events.js`
2. เขียน `tests/` + `scripts/balance-sim.mjs` แล้วรันเทสต์/ซิมให้ผ่าน
3. เขียน `index.html`, `styles/`, `src/i18n.js`, `src/audio.js`, `src/store.js`, `src/ui/*`, `src/main.js`
4. เปิดเบราว์เซอร์ตรวจ 1440×900 + 1920×1080 ทุกแท็บ (screenshot), แก้ overflow/visual
5. อัปเดต QUEUE/STATUS, push, ตรวจ GitHub Actions + Pages URL ใช้งานได้

## ตัวเลข/การตัดสินใจล่าสุด

- ดู Decision Log D1–D10 ใน `QUEUE.md`
