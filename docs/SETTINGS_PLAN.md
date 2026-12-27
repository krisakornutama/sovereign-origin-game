# แผนงาน: ระบบตั้งค่า (Settings System) — เสียง · ขนาดหน้าจอ · การเข้าถึง · ข้อมูลเซฟ

> เอกสารวางแผนเท่านั้น (ยังไม่แก้โค้ดเกม) — จัดทำ 2026-12-26 ต่อจาก `feat(s47)` (`004923e`)
> ขอบเขต: รวมการตั้งค่าที่กระจัดกระจายอยู่ให้เป็นระบบเดียว, เพิ่มตัวเลือกหน้าจอ/ขนาด, เสียง, และตัวเลือกอื่น ๆ ที่เกี่ยวกับเกม โดยไม่แตะ logic/สมดุล/state และไม่ bump `SAVE_VERSION` (คง 1)
>
> **อัปเดต 2026-12-26 (หลัง S52):** เจ้าของตอบ 3 ข้อแรก (4 ช่องเสียง · ปุ่มบน topbar + popover แบบไม่หยุดเวลา · แก้ QA/เทสต์เดิมได้) และ S52 ส่งมอบส่วนเสียงไปแล้ว: แยก `musicBus`/`ambienceBus` จริง + `settings.musicVolume`/`ambienceVolume` (เลิกใช้ `bgmVolume`, hydrate เซฟเดิมย้ายค่าให้ทั้งสองช่อง) + สไลเดอร์ 4 ตัวใน LIFE ▸ SYSTEM SETTINGS + ปุ่ม sliders บน topbar เปิด `#mixer-pop` — ส่วนที่เหลือของแผนนี้ (global prefs `prefs.v1`, modal SETTINGS, display/fullscreen/zoom, accessibility, คำถามข้อ 4–6) **ยังไม่เริ่ม**; ข้อความด้านล่างเก็บไว้เป็นบันทึกแผน ณ วันที่เขียน (จึงยังพูดถึง `bgmVolume`/3 บัส)

---

## 1. สถานะปัจจุบัน (จากโค้ดจริง)

| ส่วน | มีอยู่วันนี้ | ไฟล์/คีย์ |
|---|---|---|
| Title screen | แผง inline: ภาษา TH/EN, เปิด-ปิดเสียง, reduce motion | `index.html` `[data-b="titlePanel"]`, `src/ui/title.js` |
| Topbar | ปุ่ม mute, TH/EN, กลับหน้า title, About | `src/ui/shell.js` (`toggle-mute`, `set-lang`, `open-title`, `open-about`) |
| LIFE ▸ SYSTEM SETTINGS | seed, สไลเดอร์ 3 ตัว (master 70% / SFX 100% / BGM 100%), TEST SOUND 6 ปุ่ม, reduce motion, auto lights, export/import save, replay tutorial, hint | `src/ui/lifeOps.js` (`.life-settings-card`) |
| ตั้งค่าที่อยู่ใน state | `lang`, `muted`, `speed`, `ruleEditorOpen`, `presetsOpen`, `aiReportAuto`, `volume`, `sfxVolume`, `bgmVolume`, `reduceMotion`, `autoLights`, `warView` | `src/state.js` `DEFAULT_SETTINGS` (อยู่ในไฟล์เซฟ `save.settings`) |
| Audio | 3 บัส: `master` (ค่าเริ่มต้น 0.7), `sfxBus` (SFX/ไซเรน/ฟ้าผ่า), `bgmBus` (เปียโน/ambience/ฝน/ลม) + `setVolume/setSfxVolume/setBgmVolume`, mute ชนะทุกอย่าง | `src/audio.js` |
| Reduce motion | `html[data-reduce-motion]` + CSS/TL + ปิด ambience looping + ตรึงอนิเมชัน Canvas | `src/main.js`, `styles/*`, `src/audio.js` |
| Auto lights | `settings.autoLights` (symbiosis: LIGHTS เปิด 18:00 ปิด 06:00) | `src/simulation.js`, `src/main.js` |
| Desktop (Electron) | หน้าต่าง 1440×900, min 1024×640, F11 fullscreen, ไม่จำขนาด/ตำแหน่ง/zoom, ไม่มีเมนูตั้งค่า | `desktop/src/main.cjs` |
| Web display | ไม่มีปุ่ม fullscreen/zoom/UI scale; พึ่ง browser zoom; layout รองรับ 1280/1440/1920 (breakpoint 1180/1360/1800) | `styles/layout.css` |
| New game / import | Carry over เฉพาะ lang, muted, volume, sfx, bgm, reduceMotion, autoLights; `aiReportAuto`, `warView` รีเซ็ต | `src/main.js` `confirmNewGame`, `importSaveText` |
| QA ที่ผูกกับ UI/ค่าเดิม | `qa:mixer` (สไลเดอร์ใน `#tab-life` + save.settings), `qa:s15f` (TEST SOUND), `qa:title` (แผง title), `qa:s15g`/`qa:unlock` (mute), `qa:layout` (1280/1440/1920) | `scripts/qa/*.mjs` |

### ช่องว่างที่เห็น
1. **กระจายหลายที่** — Title, topbar, LIFE card, AI tab (`aiReportAuto`), ไม่มีหน้าตั้งค่ากลางและไม่มีปุ่ม gear บน topbar
2. **ค่า device ปนกับค่า run** — ภาษา/เสียง/motion อยู่ในไฟล์เซฟรอบนั้น ๆ ทำให้ย้ายเครื่อง/New Game/import แล้วพฤติกรรมคาดเดายาก (มี `keep` บางฟิลด์เท่านั้น)
3. **หน้าจอ/ขนาด** — ไม่มี fullscreen/zoom/UI scale ในหน้าเว็บ; Electron ไม่จำขนาดหน้าต่าง/zoom; ยังไม่เคย QA ที่ 1024×640 (min ของ Electron) หรือ DPI 125–150%
4. **เสียง** — ยังไม่มีป้าย % ในหน้าตั้งค่ากลาง, ไม่มี shortcut mute, ไม่มีตัวเลือกแยก alarm/ambience; test sound อยู่ที่เดียวแต่ไม่sync กับแผง title
5. **การเข้าถึง/อื่น ๆ** — reduce motion มีแล้ว แต่ยังไม่มี reduce flashes/high-contrast/text size/keyboard controls reference/reset settings; ยังไม่ได้ตัดสินใจว่า `autoLights`/`aiReportAuto` ควรอยู่ในหน้าตั้งค่าหลักหรือแท็บเดิม

---

## 2. หลักการออกแบบ

1. **Two layers, zero schema bump**
   - **Global prefs** (`sovereign-origin-os.prefs.v1` ใน localStorage / ไฟล์ผ่าน adapter ของ desktop): lang, muted, master/sfx/bgm, reduceMotion, display (fullscreen, zoom/UI scale), accessibility, controls — เป็นของเครื่อง/ผู้เล่น ไม่ผูกกับรอบ
   - **Run settings** (ยังอยู่ใน `save.settings`, `SAVE_VERSION = 1`): `speed`, `autoLights`, `aiReportAuto`, `warView`, `ruleEditorOpen`, `presetsOpen` — สิ่งที่ผูกกับรอบ/state
   - **Mirror เพื่อความเข้ากันได้:** ค่า device ที่เคยอยู่ใน `save.settings` ยังเขียนลงเซฟเหมือนเดิม (lang, muted, volume, sfxVolume, bgmVolume, reduceMotion, autoLights) เพื่อให้ `qa:mixer`, `qa:s17e`, tests เดิม และเซฟเก่าอ่านได้; เวลาโหลดให้ prefs ของเครื่องมาก่อนแล้ว fallback จาก `save.settings`
   - **Migration:** ไม่มี prefs → seed จาก `save.settings` ของเซฟล่าสุด; ไม่มีเซฟ → ใช้ `DEFAULT_SETTINGS`; ค่าเสีย/clamp ด้วย hydrate เดิม; รองรับ JSON เสียโดยไม่ทำให้ boot ล้ม
2. **UI เดียว แต่ไม่ทำ QA เดิมพัง**
   - Modal **SETTINGS** เดียว (`#modal-root`, `modalKind = 'settings'`) เปิดจาก gear บน topbar และปุ่ม SETTINGS บน title; ใช้ action เดิม (`set-lang`, `toggle-mute`, `toggle-reduce-motion`, `test-sound`, `data-input="volume|sfxVolume|bgmVolume"`) และเพิ่ม action ใหม่เป็น prefix `settings-*`
   - LIFE card เหลือสรุป + ปุ่ม "OPEN SETTINGS" (seed, export/import, replay tutorial ยังอยู่) — ถ้าอนุมัติทางเลือก A
   - ทุกข้อความ TH/EN ผ่าน `src/i18n.js`; ไม่มี hardcode; modal ต้องหยุดเวลาเหมือน modal อื่น (`modalPaused`) หรือระบุให้ชัด (แนะนำหยุดเวลา) และไม่ซ้อน modal
3. **ไม่แตะ:** logic/สมดุล/state, `SAVE_VERSION`, tabs/audio assets ใหม่, WebGL/raster, dependency ใหม่, endings
4. **ทุกฟีเจอร์มี test + QA รันซ้ำได้** และรายงานตามจริง

---

## 3. โครงสร้าง UI ที่เสนอ: modal "SETTINGS"

```
┌─ SETTINGS ─────────────────────────────────────────────┐
│ [ AUDIO ] [ DISPLAY ] [ GAMEPLAY ] [ DATA ]            │  ← แท็บ/ส่วนใน modal เดียว
├────────────────────────────────────────────────────────┤
│ AUDIO                                                  │
│  ภาษา: [TH] [EN]                                       │
│  เปิดเสียง: [ON/OFF]            (mirror topbar)        │
│  เสียงโดยรวม   ───────●──── 70%                        │
│  เสียงเอ็ฟเฟ็กต์ ───────●──── 100%                     │
│  เสียงพื้นหลัง  ───────●──── 100%                     │
│  TEST SOUND: [ไซเรน] [บุกรุก] [ฟ้าผ่า] [พายุ] [ลม] [ฝน] │
│                                                        │
│ DISPLAY                                                │
│  เต็มจอ: [ON/OFF]  (Electron F11 / Web Fullscreen API) │
│  ขนาด UI: [100%] [110%] [125%] [150%]  (desktop)      │
│  บันทึกขนาด/ตำแหน่งหน้าต่าง (desktop, อัตโนมัติ)         │
│  ความละเอียดที่รองรับ: 1024×640 · 1280×800 · 1440×900 · 1920×1080 │
│                                                        │
│ GAMEPLAY                                               │
│  Reduce motion: ON/OFF                                 │
│  ไฟอัตโนมัติ 18:00–06:00: ON/OFF                       │
│  เปิด AI REPORT อัตโนมัติ: ON/OFF                      │
│                                                        │
│ DATA                                                   │
│  Export Save · Import Save · Replay Tutorial           │
│  Reset Settings (คืนค่าโรงงาน) · (อนาคต) Reset Run     │
│  แสดง seed / save version / ขนาดไฟล์                   │
└────────────────────────────────────────────────────────┘
```

ทางเลือก UI (ให้เจ้าของเลือก):
- **A (แนะนำ):** modal เดียวเป็นศูนย์กลาง; title เปิด modal เดียวกัน; LIFE card เหลือปุ่มเปิด + seed/export/import; **ต้องอัปเดต QA เดิม** (`qa:title`, `qa:mixer`, `qa:s15f`, `qa:audio-unlock`, `qa:tutorial`) ให้คลิกผ่าน modal
- **B (เสี่ยงน้อยกว่า):** คงการ์ด LIFE + แผง title inline เดิมทั้งหมด แล้วเพิ่ม modal ใหม่เป็นทางเข้าที่สอง (เนื้อหาซ้ำกับของเดิม) — ไม่ต้องแก้ QA เดิมมาก แต่มี UI ซ้ำสองที่
- **C:** คงแผง title เดิม แล้วย้ายเฉพาะสไลเดอร์/ปุ่มจาก LIFE เข้า modal ใหม่

---

## 4. รายการตั้งค่าและที่เก็บ

| หมวด | การตั้งค่า | Default | เก็บที่ | มีผลกับ |
|---|---|---|---|---|
| Audio | `lang` th/en | th | prefs + mirror save | i18n ทั้งเกม (title + shell) |
| Audio | `muted` | false | prefs + mirror | master mute (ทุกเสียง) |
| Audio | `volume` | 0.7 | prefs + mirror | master gain |
| Audio | `sfxVolume` | 1 | prefs + mirror | sfxBus (คลิก/แจ้งเตือน/ไซเรน/ฟ้าผ่า) |
| Audio | `bgmVolume` | 1 | prefs + mirror | bgmBus (เปียโน/ambience/ฝน/ลม) |
| Audio | `testSound` | – | ไม่เก็บ | เล่นเสียงทดสอบ 6 ชนิด |
| Display | `fullscreen` | false | prefs (desktop เขียน window state) | Electron `setFullScreen` / Fullscreen API |
| Display | `uiScale` | 100 | prefs | Electron `setZoomFactor` (web: ปิดหรือ fallback `zoom` หลังทดสอบ) |
| Display | window bounds | 1440×900 | Electron userData JSON | เปิดหน้าต่างครั้งถัดไป (ตรวจว่าอยู่ในจอ) |
| Display | `prefersReducedMotion` | OS | ไม่เก็บ | ค่าเริ่มต้น reduce motion ถ้า prefs ยังไม่มี |
| Gameplay | `reduceMotion` | false | prefs + mirror | CSS/Canvas/audio/anim |
| Gameplay | `autoLights` | false | save (+ mirror) | simulation LIGHTS 18:00–06:00 |
| Gameplay | `aiReportAuto` | true | save | auto-open AI report |
| Gameplay | `speed` | 1 | save | ความเร็วเกม (คงเป็น run state) |
| Gameplay | `warView` | ops | save | มุมมอง WAR-ROOM |
| Accessibility (เฟสถัดไป) | reduce flashes / high contrast / text size | ปิด/100% | prefs | CSS/Canvas token |
| Data | export/import save | – | ไฟล์ JSON | เซฟทั้งก้อน |
| Data | reset settings | – | ล้าง prefs (ไม่ลบเซฟ) | คืนค่าเริ่มต้น |
| Data | replay tutorial | – | tutorial state | เริ่มสอนใหม่ |

**กติกา import/export:** export รวม `save.settings` เหมือนเดิม; ตอน import ให้ prefs ของเครื่อง (เสียง/ภาษา/จอ) ชนะค่าที่มากับไฟล์ แต่ค่า run (`autoLights`, `aiReportAuto`, `warView`) มาจากไฟล์ — ต้องมี toast/ข้อความบอกถ้าเปลี่ยน

---

## 5. แผนดำเนินการเป็นเฟส

### Phase 1 — Foundation + Settings modal (S48)
- `src/settingsPrefs.js` (pure module, Node-safe): `PREFS_KEY`, `DEFAULT_PREFS`, `loadPrefs(storage)`, `savePrefs(storage, prefs)`, `mergePrefs(...)`, `clampPrefs`, `prefsFromSettings(state.settings)`, `applyPrefsToState(state, prefs)`; injectable storage เพื่อ test
- `src/store.js` / `src/state.js`: คง `DEFAULT_SETTINGS` และ hydrate เดิม; เพิ่ม hydrate/merge ที่ไม่ bump `SAVE_VERSION`; mirror ค่า device ลง `save.settings` ทุกครั้งที่เปลี่ยน
- `src/main.js`: โหลด prefs ก่อน title/boot, ใช้ prefs ตั้ง audio/ภาษา/motion ตั้งแต่ก่อนเริ่มเกม; เพิ่ม actions `openSettings`, `resetSettings`, `setUiScale/fullscreen` (ถ้าเฟส 2 พร้อม), คง action เดิมทั้งหมด; `confirmNewGame`/`importSaveText` ใช้ prefs เป็นตัวตั้ง
- `src/ui/settings.js` (ใหม่) + `#modal-root`: modal เดียว, หยุดเวลา (`modalPaused`), focus trap, Esc/backdrop, reduce-motion, i18n ครบ
- `src/ui/shell.js`: ปุ่ม gear `data-action="open-settings"` (aria-label/title)
- `src/ui/title.js` / `src/ui/lifeOps.js`: ต่อปุ่มเข้าสู่ modal (ตามทางเลือก UI ที่เลือก)
- `sw.js` PRECACHE + `scripts/check.mjs` อัปเดต
- Tests/QA:
  - `tests/settingsPrefs.test.mjs` (defaults/clamp, corrupt JSON, migrate จาก save, mirror, pure/ไม่แตะ DOM)
  - `scripts/qa/run-settings.mjs` (`qa:settings`): เปิดจาก title + ในเกม, ทุก control มีผลจริง, save.settings/prefs ตรงกัน, reload ยังอยู่, New Game ยังอยู่, import/export semantics, reset settings, layout 1024×640 / 1280×800 / 1440×900 / 1920×1080, focus/Esc, no console errors
  - อัปเดต `qa:title`, `qa:mixer`, `qa:s15f`, `qa:audio-unlock`, `qa:tutorial` ตาม selector ใหม่ (ถ้าทางเลือก A)

### Phase 2 — Display / ขนาดหน้าจอ (S49)
- **Web:** ปุ่มเต็มจอ (Fullscreen API, ซ่อน/ปิดถ้าไม่รองรับ), แสดง zoom/browser hint; QA responsive addition ที่ **1024×640** (ต่ำสุดที่ Electron อนุญาต)
- **Electron (`desktop/src/main.cjs` + `preload.cjs`):** เก็บ window bounds/maximized/fullscreen/zoom ลง `<userData>/window-state.json` (zero-dep), ตรวจ bounds กับ `screen.getAllDisplays()` ก่อนใช้; IPC `settings:getDisplay` / `settings:applyDisplay`; F11 เดิมทำงานคู่กับปุ่มใน modal; UI scale ผ่าน `webContents.setZoomFactor` (100–150%)
- **ตรวจ Canvas/กราฟ** หลัง zoom: DPR/ขนาด canvas ยังคม, chart/camera QA ผ่าน; pointer coordinates ถูกต้อง
- **QA:** `qa:settings` เพิ่ม checks display; `qa:layout` เพิ่ม 1024×640 (และ 1440×900 ที่ browser zoom 125% ถ้า fallback ใช้ได้); `desktop` smoke test (ถ้ารัน Electron ได้ในเครื่อง) + `desktop/test/*.test.cjs`
- **ความเสี่ยง:** `css zoom`/`setZoomFactor` กระทบ layout 1280/1440 — ถ้าพบ overflow ให้จำกัด zoom ไว้ที่ Electron อย่างเดียวและรายงานข้อจำกัด

### Phase 3 — Audio polish (S50)
- ป้าย % ต่อสไลเดอร์ + ปุ่ม mute ใน modal sync กับ topbar/title
- Keyboard shortcut: `M` = mute (ไม่ชนกับ input/ช่องพิมพ์), แสดงใน Controls hint
- (ทางเลือก — ต้องอนุมัติ) แยก bus `alarmBus` (ไซเรน/แจ้งเตือน) หรือ `ambienceBus` (ฝน/ลม) — ต้องแก้ `src/audio.js`, `tests/audioMixer.test.mjs`, `qa:mixer`, `qa:s15f`; ถ้าไม่ต้องการ คง 3 บัสเดิม
- (ทางเลือก) visual sound cue / subtitle สำหรับผู้เล่นที่ไม่ได้ยินเสียง (ลดการพึ่งพาเสียงอย่างเดียว)

### Phase 4 — Accessibility / อื่น ๆ (S51, ถ้าอนุมัติ)
- Reduce flashes (ลด/ปิด lightning flash + crisis flash), High contrast / colorblind-safe accent, Text size (S/M/L ผ่าน token), Controls reference (คีย์ลัด/เกมแพด)
- Reset Settings / Reset Run แยกกันชัดเจน + confirm modal เดิม
- แต่ละอย่างมี test/QA และภาพ `.qa/s51-*.png`

---

## 6. QA matrix & เกณฑ์ผ่าน (ทุกเฟส)

- `npm test`, `npm run check`, `npm run sim` (เลข sim ต้องไม่เปลี่ยน)
- `qa:settings` (ใหม่), `qa:layout`, `qa:title`, `qa:mixer`, `qa:s15f`, `qa:audio-unlock`, `qa:tutorial`
- Regression CAM/หน้าจอ: `qa:cam`, `qa:s46`, `qa:s44`, `qa:s15c`, `qa:s16a`, `qa:s16b`, `qa:s16c`, `qa:s16d`, `qa:s18b`, `qa:s41`, `qa:s42`
- ขนาด: 1024×640 (ใหม่), 1280×800, 1440×900, 1920×1080; DPI 125–150% (อย่างน้อยจำลองด้วย browser zoom)
- เกณฑ์: ไม่มี page scroll/overflow, ไม่มี console error, ค่า persist ครบ, save เก่า hydrate ได้, `SAVE_VERSION` ยัง 1, sim เปลี่ยนเลขไม่ได้

## 7. ความเสี่ยง / ทางเลือก
- **R1:** ย้ายสไลเดอร์ออกจาก LIFE card ทำให้ `qa:mixer`/`qa:s15f` พังชั่วคราว → แก้ selector ในสคริปต์ QA พร้อมอัปเดต test (`tests/audioMixer.test.mjs`, `tests/s15f.test.mjs`) และคง action/คีย์เดิม
- **R2:** แยก prefs ออกจาก save อาจทำให้ QA ที่อ่าน `save.settings` เห็นค่าไม่ตรง → บังคับ **mirror ลง save.settings เสมอ** (ทั้ง slider/lang/mute/motion/autoLights)
- **R3:** UI zoom กระทบ layout/Canvas → ทำเฉพาะ Electron ก่อน; web ทำ fullscreen อย่างเดียว; QA ทุก breakpoint
- **R4:** `qa:s16c` มี flake visitor timeout เดิม, `qa:s18a` known 24/25 popup 1px — ไม่เกี่ยวกับงานนี้; รายงานตามจริงถ้าเจอ
- **R5:** Desktop Electron build/test อาจไม่สามารถรันในเครื่อง agent → ถ้ารันไม่ได้ ให้รายงานว่าไม่ได้ทดสอบจริงและแยก QA เฉพาะ web

## 8. สิ่งที่ยังไม่ทำในแผนนี้
- ไม่ bump `SAVE_VERSION`, ไม่แก้ logic/สมดุล/state, ไม่เพิ่ม dependency, ไม่เพิ่มไฟล์เสียง/ภาพ raster, ไม่เพิ่มแท็บ/ending, ไม่แตะ CAM scene (s47)
- ไม่ย้าย `speed`/`warView`/`ruleEditorOpen`/`presetsOpen` ออกจาก `save.settings` ในเฟสแรก (เป็น run/UI state)

## 9. คำถามที่ต้องให้เจ้าของตัดสินใจก่อนเริ่มโค้ด
1. **การเก็บค่า:** A) global prefs + mirror ลง save (แนะนำ) / B) คงใน `save.settings` ที่เดียว
2. **UI:** A) modal เดียว + topbar gear (แนะนำ, อัปเดต QA เดิม) / B) คง UI เดิมแล้วเพิ่ม modal ทางเข้าที่สอง / C) ย้ายเฉพาะสไลเดอร์เข้า modal
3. **ขนาดหน้าจอ:** A) fullscreen + Electron zoom + จำขนาดหน้าต่าง + QA 1024×640/DPI (แนะนำ) / B) fullscreen + responsive เท่านั้น / C) A + mobile layout
4. **เสียง:** A) คง 3 บัส + % + shortcut M (แนะนำ) / B) เพิ่มบัส alarm/ambience แยก
5. **ทำถึงเฟสไหนก่อน:** Phase 1 → Phase 2 → (รอตรวจ) Phase 3/4; และต้องการ accessibility ข้อไหนเพิ่ม (reduce flashes / high contrast / text size / controls reference)
6. **สิทธิ์แก้ QA เดิม:** ยืนยันให้แก้ selector ใน `scripts/qa/run-*.mjs` และ `tests/` ที่ผูกกับตำแหน่ง UI เดิมได้ (ตรรกะเกมไม่เปลี่ยน)

> เมื่อเจ้าของตอบแล้ว จะเริ่ม Phase 1 ตามคิวงาน, เขียน DEVLOG/STATUS/QUEUE, commit + push ตามกฎทุกครั้ง
