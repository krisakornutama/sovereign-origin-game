// src/i18n.js — TH/EN dictionaries + t(). TH is the default language.
// Every user-facing string lives here as [th, en]. `alertText(alert, state)` resolves
// alert title keys + special params (plot id → localized plot name, rule id → rule name).

let currentLang = 'th';

export function setLang(lang) {
  currentLang = lang === 'en' ? 'en' : 'th';
  return currentLang;
}
export function getLang() {
  return currentLang;
}

const DICT = {
  // ── Tabs / pages ───────────────────────────────────────────────
  'tab.command': ['COMMAND', 'COMMAND'],
  'tab.energy': ['ENERGY', 'ENERGY'],
  'tab.farm': ['FARM', 'FARM'],
  'tab.warroom': ['WAR-ROOM', 'WAR-ROOM'],
  'tab.ai': ['AI', 'AI'],
  'tab.life': ['LIFE & OPS', 'LIFE & OPS'],
  'tab.command.hint': ['ศูนย์บัญชาการ', 'Command center'],
  'tab.energy.hint': ['พลังงานและรีเลย์', 'Power & relays'],
  'tab.farm.hint': ['อาหารและฟาร์ม', 'Food & farm'],
  'tab.warroom.hint': ['กล้องและวิกฤต', 'Vision & crisis'],
  'tab.ai.hint': ['โมเดล AI ในเครื่อง', 'Local AI node'],
  'tab.life.hint': ['ผู้ปฏิบัติงานและระบบ', 'Operator & ops'],

  // ── Boot ───────────────────────────────────────────────────────
  'boot.title': ['SOVEREIGN ORIGIN OS', 'SOVEREIGN ORIGIN OS'],
  'boot.loading': ['กำลังปลุกระบบ…', 'Booting subsystems…'],
  'boot.fail': ['โหลดเกมไม่สำเร็จ — ตรวจ console', 'Failed to boot — check the console'],

  // ── Top bar ────────────────────────────────────────────────────
  'top.dayN': ['DAY {n}', 'DAY {n}'],
  'top.runway': ['RUNWAY', 'RUNWAY'],
  'top.batt': ['BATT', 'BATT'],
  'top.hp': ['HP', 'HP'],
  'top.stress': ['STRESS', 'STRESS'],
  'top.pause': ['PAUSE', 'PAUSE'],
  'top.mute': ['ปิดเสียง', 'Mute'],
  'top.unmute': ['เปิดเสียง', 'Unmute'],
  'top.lang': ['ภาษา', 'Language'],
  'top.dayUnit': ['ว.', 'd'],
  'weather.SUNNY': ['แดดจัด', 'SUNNY'],
  'weather.CLOUDY': ['มีเมฆ', 'CLOUDY'],
  'weather.HEAVY_RAIN': ['ฝนหนัก', 'HEAVY RAIN'],
  'weather.STORM': ['พายุ', 'STORM'],

  // ── Bottom strip ───────────────────────────────────────────────
  'bb.mem': ['MEM', 'MEM'],
  'bb.syshealth': ['SYS HEALTH', 'SYS HEALTH'],
  'bb.auto': ['AUTO-RECOVERY', 'AUTO-RECOVERY'],
  'bb.watchdog': ['WATCHDOG', 'WATCHDOG'],
  'bb.backup': ['BACKUP', 'BACKUP'],
  'status.OK': ['OK', 'OK'],
  'status.WARN': ['WARN', 'WARN'],
  'status.DOWN': ['DOWN', 'DOWN'],
  'status.ACTIVE': ['ACTIVE', 'ACTIVE'],
  'status.IDLE': ['IDLE', 'IDLE'],
  'status.NONE': ['NONE', 'NONE'],
  'status.FAILED': ['FAILED', 'FAILED'],

  // ── Common ─────────────────────────────────────────────────────
  'common.on': ['ON', 'ON'],
  'common.off': ['OFF', 'OFF'],
  'common.cooling': ['กำลังทำความเย็น', 'COOLING'],
  'common.idle': ['พักคอมเพรสเซอร์', 'IDLE'],
  'common.charging': ['กำลังชาร์จ', 'CHARGING'],
  'common.discharging': ['กำลังจ่ายไฟ', 'DISCHARGING'],
  'common.float': ['แบตเต็ม / ไม่มีโหลดสุทธิ', 'FLOAT'],
  'flow.charging': ['charging', 'charging'],
  'flow.discharging': ['discharging', 'discharging'],
  'flow.float': ['float', 'float'],
  'common.ready': ['พร้อมเก็บ', 'READY'],
  'common.growing': ['กำลังโต', 'GROWING'],
  'common.fallow': ['ว่าง', 'FALLOW'],
  'common.dead': ['ตาย', 'DEAD'],
  'common.sent': ['SENT', 'SENT'],
  'common.suppressed': ['SUPPRESSED', 'SUPPRESSED'],

  // ── Toasts ─────────────────────────────────────────────────────
  'toast.relay_cooldown': ['รีเลย์เพิ่งสับ — เว้นอย่างน้อย 2 นาทีเกม (anti-chatter)', 'Relay toggled too fast — wait 2 game-min (anti-chatter)'],
  'toast.relay_locked': ['รีเลย์ถูกล็อก 10 นาทีเกม — สับถี่เกินไป', 'Relay locked for 10 game-min — too many rapid toggles'],
  'toast.relay_unknown': ['ไม่พบรีเลย์นี้', 'Unknown relay'],
  'toast.phase2': ['ฟีเจอร์นี้อยู่ในเฟส 2 (Crisis & Ops Loop) — กำลังจะมา', 'This unlocks in Phase 2 (Crisis & Ops Loop)'],
  'toast.phase3': ['Rule Editor อยู่ในเฟส 3 — กำลังจะมา', 'Rule Editor unlocks in Phase 3'],
  'toast.drill_today': ['ทดสอบกู้คืนไปแล้ววันนี้ — ลองใหม่พรุ่งนี้', 'Restore drill already run today — try again tomorrow'],
  'toast.compost_not_ready': ['ปุ๋ยหมักยังไม่พร้อมใช้', 'Compost batch is not ready yet'],
  'toast.compost_busy': ['มีปุ๋ยหมักกำลังทำอยู่แล้ว', 'A compost batch is already in progress'],
  'toast.compost_no_waste': ['เศษอินทรีย์ไม่พอ (ต้องมีอย่างน้อย 5 กก.)', 'Not enough organic waste (need at least 5 kg)'],
  'toast.feed_full': ['โรงอาหารไก่เกือบเต็มแล้ว', 'The feed bin is almost full'],
  'toast.no_food_to_trade': ['อาหารแห้งไม่พอแลกซื้อ (ต้องใช้ 3,200 kcal)', 'Not enough dry food to trade (need 3,200 kcal)'],
  'toast.level_up': ['เลเวลอัป! ทักษะ {skill}', 'Level up! {skill}'],
  'toast.operator_level_up': ['เลเวลผู้ปฏิบัติงานเพิ่มเป็น LV {lv}!', 'Operator level up — now LV {lv}!'],
  'toast.study_cooldown': ['เพิ่งฝึกไป — รอคูลดาวน์ตามเวลาเกมก่อน', 'Just studied — wait for the game-time cooldown'],
  'toast.study_stamina': ['STAMINA ต่ำเกินไป — พักผ่อนก่อนจึงจะ STUDY ได้', 'Stamina too low — rest before studying'],
  'toast.study_focus': ['FOCUS ต่ำเกินไป — พักหรือทำสมาธิก่อน STUDY', 'Focus too low — rest or meditate before studying'],
  'toast.study_maxed': ['ทักษะทั้ง 4 สายถึงเลเวลสูงสุดแล้ว', 'All four skills are already at max level'],
  'toast.water_full': ['แปลงนี้ชุ่มน้ำพอแล้ว', 'This bed already has enough moisture'],
  'toast.water_no_water': ['น้ำในถังไม่พอ (ต้องใช้ 6 ลิตร)', 'Not enough water in the tank (needs 6 L)'],
  'toast.ai_node_off': ['AI_NODE ปิดหรือไฟดับ — เปิดรีเลย์ก่อนสั่งงาน', 'AI_NODE is off or in blackout — turn the relay on first'],
  'toast.ai_full': ['คิว AI เต็มแล้ว (สูงสุด 4 งานรวมงานที่รัน)', 'AI queue is full (max 4 jobs including the running one)'],
  'toast.ai_unknown': ['ไม่พบงาน AI นี้', 'Unknown AI job'],
  'toast.ai_cancelled': ['ยกเลิกงาน AI แล้ว', 'AI job cancelled'],
  'toast.ai_job_queued': ['เพิ่มงาน AI เข้าคิวแล้ว', 'AI job added to the queue'],
  'toast.ai_suggestion_added': ['เพิ่มกฎจากข้อเสนอ AI แล้ว', 'Rule from AI suggestion added'],
  'toast.ai_suggestion_missing': ['ไม่พบข้อเสนอ AI นี้', 'AI suggestion not found'],
  'toast.rule_added': ['เพิ่มกฎใหม่แล้ว', 'New rule added'],
  'toast.rule_deleted': ['ลบกฎแล้ว', 'Rule deleted'],
  'toast.rule_slots_full': ['ช่องกฎเต็มแล้ว — ฝึก SOLAR & IOT เพื่อเพิ่มช่อง', 'Rule slots are full — train SOLAR & IOT to unlock more'],
  'toast.rule_not_custom': ['กฎตั้งต้นลบไม่ได้ — ปิดสวิตช์แทนได้', 'Default rules cannot be deleted — toggle them off instead'],
  'toast.rule_bad': ['ข้อมูลกฎไม่ครบหรือไม่ถูกต้อง', 'Rule input is incomplete or invalid'],
  'toast.rule_oscillation': ['ตรวจพบ oscillation — ยังไม่เพิ่มกฎ ลองปรับเงื่อนไข', 'Oscillation detected — rule not added; adjust the conditions'],

  // ── COMMAND ────────────────────────────────────────────────────
  'cmd.kpi.runway': ['SURVIVAL RUNWAY', 'SURVIVAL RUNWAY'],
  'cmd.kpi.battery': ['BATTERY', 'BATTERY'],
  'cmd.kpi.freezer': ['FREEZER', 'FREEZER'],
  'cmd.kpi.containers': ['CONTAINERS', 'CONTAINERS'],
  'cmd.kpi.uptime': ['UPTIME {u}%', 'UPTIME {u}%'],
  'cmd.chart.title': ['24H TREND · SOC & LOAD', '24H TREND · SOC & LOAD'],
  'cmd.chart.sub': ['ROLLING 24H WINDOW · 10-MIN SAMPLES', 'ROLLING 24H WINDOW · 10-MIN SAMPLES'],
  'cmd.chart.soc': ['BATT SOC', 'BATT SOC'],
  'cmd.chart.load': ['LOAD', 'LOAD'],
  'cmd.stat.net': ['NET ENERGY', 'NET ENERGY'],
  'cmd.stat.peakSolar': ['PEAK SOLAR', 'PEAK SOLAR'],
  'cmd.stat.peakLoad': ['PEAK LOAD', 'PEAK LOAD'],
  'cmd.override.title': ['QUICK OVERRIDE', 'QUICK OVERRIDE'],
  'cmd.override.sub': ['MANUAL RELAY CONTROL · CLICK TO TOGGLE', 'MANUAL RELAY CONTROL · CLICK TO TOGGLE'],
  'cmd.override.manual': ['OVERRIDE', 'OVERRIDE'],
  'cmd.override.manualSub': ['Keep ON below 10% SOC', 'Keep ON below 10% SOC'],
  'cmd.feed.title': ['ALERT FEED', 'ALERT FEED'],
  'cmd.feed.sub': ['FANOUT LOG · TELEGRAM / LINE / DISCORD', 'FANOUT LOG · TELEGRAM / LINE / DISCORD'],
  'cmd.feed.empty': ['ยังไม่มีการแจ้งเตือน — ทุกระบบปกติ', 'No alerts yet — all systems nominal'],
  'cmd.forecast.title': ['3-DAY FORECAST', '3-DAY FORECAST'],
  'cmd.forecast.sub': ['SOLAR YIELD INDEX', 'SOLAR YIELD INDEX'],
  'cmd.forecast.tomorrow': ['พรุ่งนี้', 'TOMORROW'],
  'cmd.forecast.inDays': ['อีก {n} วัน', '+{n} DAYS'],
  'cmd.forecast.solar': ['SOLAR {p}%', 'SOLAR {p}%'],
  'cmd.knowledge.title': ['FIELD MANUAL', 'FIELD MANUAL'],
  'cmd.knowledge.sub': ['จาก knowledge ของ sovereign-origin', 'FROM THE SOVEREIGN-ORIGIN KNOWLEDGE BASE'],

  // ── ENERGY ─────────────────────────────────────────────────────
  'energy.flow.title': ['POWER FLOW SCHEMATIC', 'POWER FLOW SCHEMATIC'],
  'energy.flow.sub': ['REAL-TIME · 2.2kWp PV · LiFePO4 48V · 3.5kW HYBRID INVERTER', 'REAL-TIME · 2.2kWp PV · LiFePO4 48V · 3.5kW HYBRID INVERTER'],
  'energy.generation': ['GENERATION', 'GENERATION'],
  'energy.storage': ['STORAGE', 'STORAGE'],
  'energy.distribution': ['DISTRIBUTION', 'DISTRIBUTION'],
  'energy.solar': ['SOLAR ARRAY', 'SOLAR ARRAY'],
  'energy.mppt': ['MPPT', 'MPPT'],
  'energy.mpptSub': ['EFF 97%', 'EFF 97%'],
  'energy.battery': ['LiFePO4 · 48V · {kwh} kWh', 'LiFePO4 · 48V · {kwh} kWh'],
  'energy.inverter': ['INVERTER {kw}kW', 'INVERTER {kw}kW'],
  'energy.online': ['ONLINE', 'ONLINE'],
  'energy.blackout': ['BLACKOUT', 'BLACKOUT'],
  'energy.overrideOn': ['OVERRIDE', 'OVERRIDE'],
  'energy.battCharge': ['▲ ชาร์จ {w}W', '▲ CHARGING {w}W'],
  'energy.battDischarge': ['▼ จ่ายไฟ {w}W', '▼ DISCHARGE {w}W'],
  'energy.battFloat': ['■ แบตเต็ม — ไม่มีโหลดสุทธิ', '■ FLOAT — NO NET LOAD'],
  'energy.battFloatCurtailed': ['0W (FLOAT / CURTAILED)', '0W (FLOAT / CURTAILED)'],
  'energy.battMeta': ['{temp}°C · SoH {soh}%', '{temp}°C · SoH {soh}%'],
  'energy.invMeta': ['NET {net} · HEATER {div}W', 'NET {net} · HEATER {div}W'],
  'energy.invLoad': ['LOAD', 'LOAD'],
  'energy.footerLeft': ['PV 2.2kWp · 48V LiFePO4 {kwh}kWh · 3.5kW HYBRID INVERTER', 'PV 2.2kWp · 48V LiFePO4 {kwh}kWh · 3.5kW HYBRID INVERTER'],
  'energy.footerRight': ['คลิกรีเลย์เพื่อสับ · ตัวกันสั่น: เว้น 2 นาทีเกม, ล็อก 10 นาทีถ้าสับถี่', 'CLICK A RELAY TO TOGGLE · ANTI-CHATTER: 2-MIN COOLDOWN, 10-MIN LOCK ON RAPID TOGGLES'],
  'energy.relay.FREEZER': ['FREEZER', 'FREEZER'],
  'energy.relay.WATER_PUMP': ['WATER PUMP', 'WATER PUMP'],
  'energy.relay.AI_NODE': ['AI NODE', 'AI NODE'],
  'energy.relay.CAMERAS': ['CAMERAS', 'CAMERAS'],
  'energy.relay.LIGHTS': ['LIGHTS', 'LIGHTS'],
  'energy.relaySub.FREEZER': ['THERMOSTAT 3.2–4.2°C', 'THERMOSTAT 3.2–4.2°C'],
  'energy.relaySub.WATER_PUMP': ['IRRIGATION · 300W', 'IRRIGATION · 300W'],
  'energy.relaySub.AI_NODE': ['LOCAL LLM · {w}W', 'LOCAL LLM · {w}W'],
  'energy.relaySub.CAMERAS': ['VISION AI · 45W', 'VISION AI · 45W'],
  'energy.relaySub.LIGHTS': ['PERIMETER LED · 80W', 'PERIMETER LED · 80W'],
  'energy.relayLocked': ['LOCK', 'LOCK'],
  'energy.rules.title': ['AUTOMATION RULES', 'AUTOMATION RULES'],
  'energy.rules.sub': ['IF–THEN ENGINE · {n} ENABLED / {total}', 'IF–THEN ENGINE · {n} ENABLED / {total}'],
  'energy.rules.if': ['IF', 'IF'],
  'energy.rules.then': ['THEN', 'THEN'],
  'energy.rules.add': ['+ ADD NEW AUTOMATION RULE', '+ ADD NEW AUTOMATION RULE'],
  'energy.rules.stateActive': ['ACTIVE', 'ACTIVE'],
  'energy.rules.stateIdle': ['IDLE', 'IDLE'],
  'energy.rules.stateOff': ['OFF', 'OFF'],
  'energy.rules.timedLeft': ['เหลือ {m} นาที', '{m}m left'],
  'energy.chart.title': ['24H SOLAR VS LOAD', '24H SOLAR VS LOAD'],
  'energy.chart.sub': ['5-MIN TELEMETRY · ROLLING 24H WINDOW', '5-MIN TELEMETRY · ROLLING 24H WINDOW'],
  'energy.chart.solar': ['SOLAR', 'SOLAR'],
  'energy.chart.load': ['LOAD', 'LOAD'],
  'metric.BATT_SOC': ['BATT_SOC', 'BATT_SOC'],
  'metric.SOIL_MOISTURE': ['SOIL_MOISTURE', 'SOIL_MOISTURE'],
  'metric.FREEZER_TEMP': ['FREEZER_TEMP', 'FREEZER_TEMP'],
  'metric.SOLAR_W': ['SOLAR_W', 'SOLAR_W'],
  'metric.TIME_HOUR': ['TIME_HOUR', 'TIME_HOUR'],
  'metric.WEATHER': ['WEATHER', 'WEATHER'],
  'metric.STRESS': ['STRESS', 'STRESS'],
  'metric.CONTAINER_STATUS': ['CONTAINER_STATUS', 'CONTAINER_STATUS'],
  'rule.rule-01.name': ['ตัด AI Node เมื่อแบตต่ำ', 'Shed AI Node on low battery'],
  'rule.rule-02.name': ['รดน้ำอัตโนมัติเมื่อดินแห้ง', 'Auto-irrigate when soil is dry'],
  'rule.rule-03.name': ['แจ้งเตือนตู้แช่ร้อนเกิน 8°C', 'Alert when freezer exceeds 8°C'],
  'rule.rule-04.name': ['ระบายไฟส่วนเกินไป Water Heater', 'Divert surplus power to water heater'],
  'rule.slots': ['กฎ {n}/{max}', 'RULES {n}/{max}'],
  'rule.add': ['+ ADD RULE', '+ ADD RULE'],
  'rule.editor.title': ['RULE EDITOR', 'RULE EDITOR'],
  'rule.editor.name': ['ชื่อกฎ (ไม่บังคับ)', 'Rule name (optional)'],
  'rule.editor.when': ['IF', 'IF'],
  'rule.editor.then': ['THEN', 'THEN'],
  'rule.editor.join': ['AND / OR', 'AND / OR'],
  'rule.editor.cond2': ['เงื่อนไข 2', 'Condition 2'],
  'rule.editor.target': ['เป้าหมาย', 'Target'],
  'rule.editor.duration': ['เวลา (นาที)', 'Duration (min)'],
  'rule.editor.severity': ['ระดับแจ้งเตือน', 'Severity'],
  'rule.editor.maxw': ['กำลังไฟสูงสุด (W)', 'Max watts'],
  'rule.editor.optNone': ['— ไม่ใช้ —', '— none —'],
  'rule.editor.create': ['CREATE RULE', 'CREATE RULE'],
  'rule.editor.preview': ['PREVIEW 3H', 'PREVIEW 3H'],
  'rule.editor.close': ['CLOSE', 'CLOSE'],
  'rule.editor.hint': ['เลือกเงื่อนไข 1–2 ข้อ (AND/OR) และคำสั่ง 1 อย่าง — PREVIEW รันบน state จำลอง 3 ชม. เพื่อจับ oscillation', 'Pick 1–2 conditions (AND/OR) and one action — PREVIEW runs 3h on a cloned state to catch oscillation'],
  'rule.editor.custom': ['CUSTOM', 'CUSTOM'],
  'rule.editor.delete': ['ลบกฎนี้', 'Delete this rule'],
  'rule.preview.result': ['Sim {m} นาที: ทำงาน {f} ครั้ง · toggles {t} — เสถียร', 'Sim {m} min: fired {f} · toggles {t} — stable'],
  'rule.preview.osc': ['ตรวจพบ oscillation (toggles {t}) — ปรับเงื่อนไขก่อนสร้าง', 'Oscillation detected (toggles {t}) — adjust the conditions first'],
  'rule.sev.info': ['INFO', 'INFO'],
  'rule.sev.warn': ['WARN', 'WARN'],
  'rule.sev.critical': ['CRITICAL', 'CRITICAL'],
  'action.SHED_LOAD': ['SHED_LOAD', 'SHED_LOAD'],
  'action.SET_RELAY': ['SET_RELAY', 'SET_RELAY'],
  'action.SEND_ALERT': ['SEND_ALERT', 'SEND_ALERT'],
  'action.ENABLE_DIVERSION_LOAD': ['DIVERSION_LOAD', 'DIVERSION_LOAD'],
  'action.RUN_BACKUP_NOW': ['RUN_BACKUP_NOW', 'RUN_BACKUP_NOW'],
  'action.RESTART_CONTAINER': ['RESTART_CONTAINER', 'RESTART_CONTAINER'],
  'target.WATER_HEATER': ['WATER HEATER', 'WATER HEATER'],
  'channel.TELEGRAM': ['TELEGRAM', 'TELEGRAM'],
  'channel.LINE': ['LINE', 'LINE'],
  'channel.DISCORD': ['DISCORD', 'DISCORD'],
  'channel.SYSTEM': ['SYSTEM', 'SYSTEM'],

  // ── FARM ───────────────────────────────────────────────────────
  'farm.plots.title': ['CULTIVATION PLOTS', 'CULTIVATION PLOTS'],
  'farm.plots.sub': ['{n} BEDS · LIVE SOIL TELEMETRY', '{n} BEDS · LIVE SOIL TELEMETRY'],
  'farm.col.bed': ['แปลง / พืช', 'BED / CROP'],
  'farm.col.moisture': ['ความชื้น', 'MOISTURE'],
  'farm.col.npk': ['NPK', 'NPK'],
  'farm.col.growth': ['การเติบโต', 'GROWTH'],
  'farm.col.health': ['สุขภาพ', 'HEALTH'],
  'farm.col.action': ['จัดการ', 'ACTION'],
  'farm.harvest': ['เก็บเกี่ยว', 'HARVEST'],
  'farm.replant': ['ปลูกใหม่', 'REPLANT'],
  'farm.compostApply': ['ใส่ปุ๋ย', 'COMPOST'],
  'farm.waterBtn': ['รดน้ำ', 'WATER'],
  'farm.waterHint': ['รดน้ำแปลงนี้ +12% ความชื้น (ใช้ 6 ลิตร)', 'Water this bed +12% moisture (uses 6 L)'],
  'farm.waterFullTitle': ['ความชื้น ≥ 80% — ไม่ต้องรดเพิ่ม', 'Moisture ≥ 80% — no need to water'],
  'farm.waterNoWaterTitle': ['น้ำในถังไม่พอ (ต้องใช้ 6 ลิตร)', 'Not enough water in the tank (needs 6 L)'],
  'farm.readyIn': ['~{d} วัน', '~{d}d'],
  'farm.zone': ['โซน', 'Zone'],
  'farm.bedSub': ['{loc} · {area} m² · pH {ph}', '{loc} · {area} m² · pH {ph}'],
  'farm.readyShort': ['พร้อม', 'READY'],
  'farm.runway.title': ['SURVIVAL RUNWAY', 'SURVIVAL RUNWAY'],
  'farm.runway.sub': ['KCAL BALANCE · 2,200 KCAL/DAY', 'KCAL BALANCE · 2,200 KCAL/DAY'],
  'farm.runway.unit': ['DAYS', 'DAYS'],
  'farm.runway.dry': ['อาหารแห้ง', 'DRY STORES'],
  'farm.runway.fresh': ['อาหารสด', 'FRESH STORES'],
  'farm.runway.spoilage': ['อัตราการเน่า', 'SPOILAGE RATE'],
  'farm.runway.burn': ['เผาผลาญ/วัน', 'DAILY BURN'],
  'farm.runway.goal': ['เป้าหมาย Day 90: เหลือ RUNWAY ≥ 30 วัน', 'Day 90 goal: finish with RUNWAY ≥ 30 days'],
  'farm.runway.warn': ['อาหารเหลือน้อย — รีบเก็บเกี่ยวหรือปลูกเพิ่ม', 'Food running low — harvest ready beds soon'],
  'farm.runway.crit': ['อาหารวิกฤต! เสี่ยงอดอาหาร', 'Food critical — starvation risk'],
  'farm.runway.ok': ['อาหารเพียงพอ — เดินหน้าตามแผน', 'Stores healthy — keep the loop running'],
  'farm.coop.title': ['POULTRY COOP', 'POULTRY COOP'],
  'farm.coop.sub': ['{n} LAYERS · {code}', '{n} LAYERS · {code}'],
  'farm.coop.eggs': ['ไข่วันนี้', 'EGGS TODAY'],
  'farm.coop.feed': ['อาหารไก่', 'FEED'],
  'farm.coop.stress': ['ความเครียด', 'STRESS'],
  'farm.coop.temp': ['อุณหภูมิเล้า', 'COOP TEMP'],
  'farm.coop.buy': ['ซื้ออาหารไก่ · 3,200 kcal → 10 kg', 'BUY FEED · 3,200 kcal → 10 kg'],
  'farm.coop.note': ['แลกอาหารแห้ง 3,200 kcal เป็นอาหารไก่ 10 กก.', 'Trade 3,200 kcal of dry stores for 10 kg of feed'],
  'farm.compost.title': ['COMPOST & WATER', 'COMPOST & WATER'],
  'farm.compost.sub': ['HOT COMPOST · 18 DAYS · C:N 25–30:1', 'HOT COMPOST · 18 DAYS · C:N 25–30:1'],
  'farm.compost.batch': ['ชุดหมักปัจจุบัน', 'ACTIVE BATCH'],
  'farm.compost.ready': ['พร้อมใช้ — กดใส่ปุ๋ยที่แถวแปลง', 'READY — apply from a plot row'],
  'farm.compost.none': ['ไม่มีชุดหมัก', 'NO ACTIVE BATCH'],
  'farm.compost.start': ['เริ่มหมักชุดใหม่ (ใช้เศษ 5 กก.)', 'START NEW BATCH (uses 5 kg waste)'],
  'farm.compost.waste': ['เศษอินทรีย์', 'ORGANIC WASTE'],
  'farm.compost.daysLeft': ['เหลืออีก ~{d} วัน', '~{d} days left'],
  'farm.compost.stActive': ['กำลังหมัก', 'ACTIVE'],
  'farm.compost.stCuring': ['บ่ม', 'CURING'],
  'farm.compost.stReady': ['พร้อมใช้', 'READY'],
  'farm.water.tank': ['ถังน้ำ', 'WATER TANK'],
  'farm.water.tankVal': ['{l} / {cap} L', '{l} / {cap} L'],
  'farm.water.pump': ['ปั๊มน้ำ', 'PUMP'],
  'farm.cold.title': ['COLD CHAIN & STORES', 'COLD CHAIN & STORES'],
  'farm.cold.sub': ['FREEZER THERMOSTAT 3.2–4.2°C · SPOIL > 8°C', 'FREEZER THERMOSTAT 3.2–4.2°C · SPOIL > 8°C'],
  'farm.cold.freezer': ['FREEZER', 'FREEZER'],
  'farm.cold.target': ['เป้าหมาย {t}°C', 'TARGET {t}°C'],
  'farm.cold.dry': ['อาหารแห้ง', 'DRY STORES'],
  'farm.cold.fresh': ['อาหารสด', 'FRESH STORES'],
  'farm.cold.spoilRate': ['เน่า/วัน', 'SPOIL RATE / DAY'],
  'farm.cold.spoiled': ['เน่าไปแล้ว', 'TOTAL SPOILED'],
  'farm.cold.safe': ['≤ 8°C — ปลอดภัย', '≤ 8°C — SAFE'],
  'farm.cold.warn': ['> 8°C — อาหารสดเริ่มเน่า', '> 8°C — SPOILAGE'],
  'farm.cold.crit': ['> 12°C — เน่าเร็วมาก', '> 12°C — CRITICAL SPOILAGE'],
  'farm.cold.ambient': ['รอบตู้ {t}°C', 'AMBIENT {t}°C'],

  // ── WAR-ROOM ───────────────────────────────────────────────────
  'war.banner.clear': ['ALL QUIET — NO ACTIVE CRISIS', 'ALL QUIET — NO ACTIVE CRISIS'],
  'war.banner.watch': ['WATCH — CONDITIONS DEGRADING', 'WATCH — CONDITIONS DEGRADING'],
  'war.banner.critical': ['CRISIS ACTIVE — ACTION REQUIRED', 'CRISIS ACTIVE — ACTION REQUIRED'],
  'war.banner.clearDetail': ['ทุก subsystem ทำงานปกติ — เฝ้าระวังต่อ', 'All subsystems nominal — monitoring continues'],
  'war.clock.standby': ['STANDBY', 'STANDBY'],
  'war.clock.watch': ['WATCH', 'WATCH'],
  'war.clock.crisis': ['CRISIS', 'CRISIS'],
  'war.cctv.title': ['VISION AI · CAM-01', 'VISION AI · CAM-01'],
  'war.cctv.sub': ['PERIMETER NORTH · NIGHT VISION · IR 850nm', 'PERIMETER NORTH · NIGHT VISION · IR 850nm'],
  'war.cctv.subDay': ['PERIMETER NORTH · DAYLIGHT · 30 FPS · H.265', 'PERIMETER NORTH · DAYLIGHT · 30 FPS · H.265'],
  'war.cctv.subNight': ['PERIMETER NORTH · NIGHT VISION · IR 850nm', 'PERIMETER NORTH · NIGHT VISION · IR 850nm'],
  'war.cctv.live': ['LIVE', 'LIVE'],
  'war.cctv.standby': ['STANDBY', 'STANDBY'],
  'war.cctv.noSignal': ['NO SIGNAL', 'NO SIGNAL'],
  'war.cctv.offSub': ['รีเลย์ CAMERAS ปิดอยู่ หรืออินเวอร์เตอร์ไฟดับ', 'CAMERAS relay is OFF, or the inverter is in blackout'],
  'war.cctv.rec': ['REC', 'REC'],
  'war.cctv.ir': ['IR 850nm · 30 FPS · H.265', 'IR 850nm · 30 FPS · H.265'],
  'war.cctv.modeDay': ['DAYLIGHT · 30 FPS · H.265', 'DAYLIGHT · 30 FPS · H.265'],
  'war.cctv.modeNight': ['NIGHT VISION · IR 850nm · 30 FPS · H.265', 'NIGHT VISION · IR 850nm · 30 FPS · H.265'],
  'war.cctv.vision': ['VISION AI: {s}', 'VISION AI: {s}'],
  'war.cctv.modeCrisis.storm_outage': ['ALERT · STORM OUTAGE · LOW LIGHT', 'ALERT · STORM OUTAGE · LOW LIGHT'],
  'war.cctv.modeCrisis.thermal_spike': ['ALERT · THERMAL SPIKE · HEAT HAZE', 'ALERT · THERMAL SPIKE · HEAT HAZE'],
  'war.cctv.modeCrisis.service_crash': ['ALERT · SERVICE CRASH · SIGNAL DEGRADED', 'ALERT · SERVICE CRASH · SIGNAL DEGRADED'],
  'war.cctv.modeCrisis.battery_thermal': ['ALERT · BATTERY THERMAL · OVERHEAT', 'ALERT · BATTERY THERMAL · OVERHEAT'],
  'war.cctv.modeCrisis.perimeter_breach': ['ALERT · PERIMETER BREACH · MOTION', 'ALERT · PERIMETER BREACH · MOTION'],
  'war.cctv.modeCrisis.sensor_drift': ['WARN · SENSOR DRIFT · READINGS UNSYNCED', 'WARN · SENSOR DRIFT · READINGS UNSYNCED'],
  'war.cctv.modeCrisis.supply_freeze': ['WARN · SUPPLY FREEZE · STORES HELD', 'WARN · SUPPLY FREEZE · STORES HELD'],
  'war.cctv.modeCrisis.blight_outbreak': ['WARN · BLIGHT OUTBREAK · CROP WATCH', 'WARN · BLIGHT OUTBREAK · CROP WATCH'],

  // ── Crisis events ──────────────────────────────────────────────
  'crisis.storm_outage.name': ['พายุตัดไฟ', 'STORM OUTAGE'],
  'crisis.storm_outage.desc': ['พายุเข้าและแรงดันไฟตก — เลือกวิธีรับมือก่อนเวลาหมด', 'Storm front is cutting power — choose how to respond before time runs out'],
  'crisis.storm_outage.choice.shed': ['ตัดโหลดทั้งหมดยกเว้นตู้แช่', 'Shed everything except freezer'],
  'crisis.storm_outage.choice.override': ['เปิด Manual Override ยืดเวลา', 'Hold Manual Override to stretch runtime'],
  'crisis.storm_outage.choice.ride': ['ปล่อยให้ไฟดับ', 'Ride the blackout'],
  'crisis.thermal_spike.name': ['อุณหภูมิพุ่งฉับพลัน', 'THERMAL SPIKE'],
  'crisis.thermal_spike.desc': ['อากาศร้อนจัดทำให้ตู้แช่และแบตร้อนขึ้น — เร่งระบายความร้อนหรือยอมรับความเสี่ยง', 'Extreme heat is pushing the freezer and battery up — boost cooling or accept the risk'],
  'crisis.thermal_spike.choice.cool': ['เพิ่มรอบทำความเย็น (120W นาน 3 ชม.)', 'Overdrive cooling (120W for 3h)'],
  'crisis.thermal_spike.choice.vent': ['ระบายอากาศด้วยมือ', 'Ventilate manually'],
  'crisis.thermal_spike.choice.accept': ['ยอมรับความเสี่ยง', 'Accept the risk'],
  'crisis.service_crash.name': ['บริการล่ม', 'SERVICE CRASH'],
  'crisis.service_crash.desc': ['คอนเทนเนอร์ {container} หยุดทำงาน — เลือกวิธีกู้คืน', 'Container {container} is down — choose a recovery path'],
  'crisis.service_crash.choice.restart': ['รีสตาร์ตคอนเทนเนอร์ (~45 นาที)', 'Restart the container (~45 min)'],
  'crisis.service_crash.choice.rollback': ['ย้อนกลับจาก backup (ต้องมี Verified)', 'Restore from backup (needs Verified)'],
  'crisis.service_crash.choice.manual': ['ซ่อมมือ (~90 นาที ไม่ต้องมี Verified)', 'Manual repair (~90 min, no Verified needed)'],
  'crisis.battery_thermal.name': ['แบตเตอรี่ร้อนเกิน', 'BATTERY THERMAL ALERT'],
  'crisis.battery_thermal.desc': ['อุณหภูมิแบตเกิน 42°C — ลดกระแสไฟหรือลดการชาร์จกลางแดด', 'Battery temperature above 42°C — cut current or throttle midday charging'],
  'crisis.battery_thermal.choice.shed': ['ตัดโหลดเพื่อลดกระแสไฟ', 'Shed load to cut current'],
  'crisis.battery_thermal.choice.shade': ['ลดการชาร์จกลางแดด', 'Throttle midday charging'],
  'crisis.battery_thermal.choice.ignore': ['เฝ้าดูต่อ', 'Keep monitoring'],
  'crisis.perimeter_breach.name': ['พบการบุกรุกรอบรั้ว', 'PERIMETER BREACH'],
  'crisis.perimeter_breach.desc': ['เซนเซอร์จับความเคลื่อนไหวกลางดึก — เปิดไฟหรือส่องกล้องตรวจ', 'Motion detected at the fence after dark — light it up or sweep the cameras'],
  'crisis.perimeter_breach.choice.lights': ['เปิดไฟ floodlight ทั้งคืน (240 นาที)', 'Floodlights on all night (240 min)'],
  'crisis.perimeter_breach.choice.cameras': ['ส่องกล้อง + AI ตรวจ (240 นาที)', 'Sweep cameras + AI vision (240 min)'],
  'crisis.perimeter_breach.choice.ignore': ['ไม่ทำอะไร', 'Ignore the motion'],
  'crisis.sensor_drift.name': ['เซนเซอร์คลาดเคลื่อน', 'SENSOR DRIFT'],
  'crisis.sensor_drift.desc': ['ค่าดินอ่านสูงกว่าจริง 8% — กฎรดน้ำอัตโนมัติอาจไม่ทำงาน จนกว่าจะสอบเทียบ', 'Soil readings are 8% high — the auto-irrigation rule may not fire until recalibrated'],
  'crisis.sensor_drift.choice.recalibrate': ['สอบเทียบใหม่ (45 นาที)', 'Recalibrate (45 min)'],
  'crisis.sensor_drift.choice.ignore': ['อ่านค่าดิบต่อ', 'Keep raw readings'],
  'crisis.supply_freeze.name': ['เสบียงถูกตัด', 'SUPPLY FREEZE'],
  'crisis.supply_freeze.desc': ['เส้นทางเสบียงถูกตัด — ลดปันส่วน แลกอาหารไก่ หรือออกหาอาหาร', 'Supply route cut — ration food, trade feed, or forage outside'],
  'crisis.supply_freeze.choice.ration': ['ลดปันส่วนอาหาร 7 วัน (-15% kcal)', 'Ration food for 7 days (-15% kcal)'],
  'crisis.supply_freeze.choice.trade': ['แลกอาหารแห้ง 2,000 kcal เป็นอาหารไก่ 8 กก.', 'Trade 2,000 kcal dry stores for 8 kg feed'],
  'crisis.supply_freeze.choice.forage': ['ออกหาอาหารป่า (+3,600 kcal, เสีย stamina)', 'Forage outside (+3,600 kcal, costs stamina)'],
  'crisis.blight_outbreak.name': ['โรคพืชระบาด', 'BLIGHT OUTBREAK'],
  'crisis.blight_outbreak.desc': ['พบโรคพืชที่ {plot} — ถ้าไม่จัดการ แปลงนี้จะเสีย health ต่อเนื่อง', 'Blight found in {plot} — without action the bed keeps losing health'],
  'crisis.blight_outbreak.choice.isolate': ['กักแปลงที่ติดเชื้อ (health -6)', 'Isolate the infected bed (health -6)'],
  'crisis.blight_outbreak.choice.compost': ['ใช้ปุ๋ยหมักเร่งฟื้นฟู (+8 health, ใช้ปุ๋ย 1 ชุด)', 'Apply ready compost to boost health (+8 health, uses 1 batch)'],
  'crisis.blight_outbreak.choice.burn': ['เผาทำลายพืชที่ติดเชื้อ (เสียแปลง)', 'Burn the infected crop (loses the bed)'],
  'war.fanout.title': ['ALERT FANOUT', 'ALERT FANOUT'],
  'war.fanout.sub': ['EVENT_KEY + COOLDOWN · SENT / SUPPRESSED', 'EVENT_KEY + COOLDOWN · SENT / SUPPRESSED'],
  'war.fanout.empty': ['ยังไม่มี alert ในระบบ', 'No alerts in the fanout log yet'],
  'war.log.title': ['CRISIS LOG', 'CRISIS LOG'],
  'war.log.sub': ['ประวัติวิกฤตและการตัดสินใจ', 'Incident history and decisions'],
  'war.log.empty': ['ยังไม่มีวิกฤตในรอบนี้', 'No incidents yet this run'],
  'war.log.timeout': ['อัตโนมัติ (หมดเวลา)', 'AUTO (timeout)'],
  'war.matrix.title': ['DECISION MATRIX', 'DECISION MATRIX'],
  'war.matrix.sub': ['สถานการณ์ปัจจุบันและทางเลือกตอบโต้', 'Current incident and response options'],
  'war.matrix.idle': ['ไม่มีวิกฤต — ระบบเฝ้าระวังทำงานอยู่', 'No active incident — monitoring continues'],
  'war.matrix.note': ['เลือกได้ครั้งเดียว — หมดเวลาจะใช้แผนสำรองอัตโนมัติ', 'One choice per incident — timeout applies the fallback automatically'],
  'war.matrix.needVerified': ['ต้องมี VERIFIED BACKUP ก่อน (RUN RESTORE DRILL)', 'Needs VERIFIED BACKUP first (RUN RESTORE DRILL)'],
  'war.matrix.needCompost': ['ต้องมีปุ๋ยหมักที่พร้อมใช้ก่อน', 'Needs a ready compost batch first'],
  'war.crisis.timeLeft': ['เหลือ {m} นาที', '{m} min left'],
  'war.crisis.queued': ['คิววิกฤต: {n}', 'Crisis queue: {n}'],
  'war.crisis.resolve': ['RESOLVE', 'RESOLVE'],
  'war.metric.power': ['TIME TO POWER FAILURE', 'TIME TO POWER FAILURE'],
  'war.metric.powerSafe': ['SAFE', 'SAFE'],
  'war.metric.powerBlackout': ['BLACKOUT', 'BLACKOUT'],
  'war.metric.powerHm': ['~{h} ชม. {m} นาที', '~{h}h {m}m'],
  'war.metric.powerSub': ['@ {w}W สุทธิ ถึง SOC 10%', '@ {w}W net to SOC 10%'],
  'war.metric.powerSafeSub': ['ไม่มีการคายประจุ — แบต {soc}%', 'Not discharging — battery {soc}%'],
  'war.metric.runway': ['SURVIVAL RUNWAY', 'SURVIVAL RUNWAY'],
  'war.metric.runwaySub': ['อาหารแห้ง + สด', 'dry + fresh stores'],
  'war.metric.health': ['SYS HEALTH', 'SYS HEALTH'],
  'war.metric.healthSub': ['uptime {u}%', 'uptime {u}%'],

  // ── AI ─────────────────────────────────────────────────────────
  'ai.tiers.title': ['LOCAL AI MODEL TIERS', 'LOCAL AI MODEL TIERS'],
  'ai.tiers.sub': ['เลือกแล้ววัตต์ของรีเลย์ AI_NODE เปลี่ยนทันที', 'Pick a tier — AI_NODE relay wattage changes immediately'],
  'ai.tiers.nodeOn': ['AI_NODE ON', 'AI_NODE ON'],
  'ai.tiers.nodeOff': ['AI_NODE OFF', 'AI_NODE OFF'],
  'ai.tierDesc.3B': ['เร็วและประหยัด — เหมาะกับงาน forecasting เบา ๆ', 'Fast & frugal — light forecasting tasks'],
  'ai.tierDesc.8B': ['สมดุล — crop diagnosis และ rule suggestion ทั่วไป', 'Balanced — crop diagnosis and rule suggestions'],
  'ai.tierDesc.14B': ['แม่นสุด — วางแผนซับซ้อน กินไฟและ RAM สูง', 'Most accurate — complex planning, heavy RAM & power'],
  'ai.stat.power': ['POWER', 'POWER'],
  'ai.stat.ram': ['RAM', 'RAM'],
  'ai.stat.vram': ['VRAM', 'VRAM'],
  'ai.stat.acc': ['ACCURACY', 'ACCURACY'],
  'ai.node.title': ['AI NODE CONTROL', 'AI NODE CONTROL'],
  'ai.node.sub': ['LOCAL INFERENCE · REAL POWER DRAW', 'LOCAL INFERENCE · REAL POWER DRAW'],
  'ai.node.tier': ['ACTIVE TIER', 'ACTIVE TIER'],
  'ai.node.draw': ['DRAW NOW', 'DRAW NOW'],
  'ai.node.state': ['RELAY STATE', 'RELAY STATE'],
  'ai.node.running': ['RUNNING', 'RUNNING'],
  'ai.node.poweredOff': ['POWERED OFF', 'POWERED OFF'],
  'ai.node.toggle': ['TOGGLE AI_NODE RELAY', 'TOGGLE AI_NODE RELAY'],
  'ai.node.hint': ['ปิดรีเลย์ AI_NODE = ประหยัดไฟทันที แต่คิว AI หยุดทำงาน', 'Turning AI_NODE off saves power immediately, but queued AI jobs stop'],
  'ai.queue.title': ['AI JOB QUEUE', 'AI JOB QUEUE'],
  'ai.queue.sub': ['คิวงานจริง · กินไฟและ RAM ตามงานที่รัน · หยุดเมื่อ AI_NODE ปิด', 'Real job queue · draws power and RAM while running · pauses when AI_NODE is off'],
  'ai.queue.forecast': ['Nightly Forecast', 'Nightly Forecast'],
  'ai.queue.forecastSub': ['สรุปอากาศ + แนะนำแผนวันพรุ่งนี้', 'Weather digest + tomorrow plan'],
  'ai.queue.diagnose': ['Crop Diagnosis', 'Crop Diagnosis'],
  'ai.queue.diagnoseSub': ['คัดแปลงที่เสี่ยงจากค่าดินและความชื้น', 'Flag at-risk beds from soil telemetry'],
  'ai.queue.ruleSuggest': ['Auto-Rule Suggest', 'Auto-Rule Suggest'],
  'ai.queue.ruleSuggestSub': ['เสนอ IF–THEN ใหม่จากพฤติกรรมใช้ไฟ', 'Propose new IF–THEN rules from usage patterns'],
  'ai.queue.audit': ['Log Audit', 'Log Audit'],
  'ai.queue.auditSub': ['ตรวจ alert ที่ถูกระงับและความผิดปกติ', 'Review suppressed alerts & anomalies'],
  'ai.queue.phase3': ['PHASE 3', 'PHASE 3'],
  'ai.queue.meta': ['~{w}W · ~{m} นาที · แม่น {acc}%', '~{w}W · ~{m} min · {acc}% acc'],
  'ai.queue.empty': ['คิวจ้าง — ไม่มีงาน', 'Queue idle — no jobs'],
  'ai.gauges.vram': ['VRAM', 'VRAM'],
  'ai.gauges.ram': ['RAM', 'RAM'],
  'ai.gauges.acc': ['ACCURACY', 'ACCURACY'],
  'ai.gauges.reserved': ['RESERVED', 'RESERVED'],
  'ai.queue.run': ['RUN', 'RUN'],
  'ai.queue.running': ['RUNNING', 'RUNNING'],
  'ai.queue.queued': ['QUEUED', 'QUEUED'],
  'ai.queue.cancel': ['CANCEL', 'CANCEL'],
  'ai.queue.progress': ['เหลือ {m} นาที', '{m} min left'],
  'ai.queue.jobAcc': ['แม่น {acc}%', '{acc}% acc'],
  'ai.results.title': ['LATEST RESULTS', 'LATEST RESULTS'],
  'ai.results.empty': ['ยังไม่มีผลลัพธ์ — กด RUN ที่งานใดงานหนึ่ง', 'No results yet — press RUN on any job'],
  'ai.results.forecast': ['พยากรณ์ Day {day}: {weather} {lo}–{hi}°C · แม่น {acc}%', 'Forecast Day {day}: {weather} {lo}–{hi}°C · {acc}% acc'],
  'ai.results.diag': ['{plot}: {issues}', '{plot}: {issues}'],
  'ai.results.diagNone': ['ไม่พบแปลงเสี่ยงจากค่าดินและความชื้น', 'No at-risk beds from soil and moisture data'],
  'ai.results.suggest': ['ข้อเสนอ: {name}', 'Suggestion: {name}'],
  'ai.results.add': ['ADD RULE', 'ADD RULE'],
  'ai.results.audit': ['ตรวจ {total} alert · ระงับ {suppressed} · warn {warns} · crit {crits}', 'Audited {total} alerts · suppressed {suppressed} · warn {warns} · crit {crits}'],
  'ai.issue.dry': ['ดินแห้ง', 'dry'],
  'ai.issue.wet': ['น้ำเกิน', 'wet'],
  'ai.issue.nutrient': ['ธาตุอาหารต่ำ', 'low nutrients'],
  'ai.issue.health': ['สุขภาพต่ำ', 'low health'],
  'alert.ai_job_done': ['งาน AI เสร็จแล้ว: {job}', 'AI job finished: {job}'],
  'activity.ai_done': ['งาน AI เสร็จ: {job} (แม่น {acc}%)', 'AI job done: {job} ({acc}% acc)'],
  'activity.ai_forecast': ['AI พยากรณ์ Day {day}: {weather} {lo}–{hi}°C (แม่น {acc}%)', 'AI forecast Day {day}: {weather} {lo}–{hi}°C ({acc}% acc)'],
  'activity.ai_diagnose': ['AI ตรวจแปลง: พบ {n} แปลงเสี่ยง', 'AI diagnosis: {n} beds at risk'],
  'activity.ai_suggest': ['AI เสนอกฎใหม่ {n} ข้อ', 'AI suggested {n} new rules'],
  'activity.ai_audit': ['AI ตรวจ log: {total} รายการ · ถูกระงับ {suppressed}', 'AI log audit: {total} entries · {suppressed} suppressed'],

  // ── LIFE & OPS ─────────────────────────────────────────────────
  'life.wellbeing.title': ['OPERATOR WELLBEING', 'OPERATOR WELLBEING'],
  'life.wellbeing.sub': ['HP · STAMINA · FOCUS · STRESS · SLEEP DEBT', 'HP · STAMINA · FOCUS · STRESS · SLEEP DEBT'],
  'life.hp': ['HP', 'HP'],
  'life.stamina': ['STAMINA', 'STAMINA'],
  'life.focus': ['FOCUS', 'FOCUS'],
  'life.stress': ['STRESS', 'STRESS'],
  'life.sleep': ['SLEEP DEBT', 'SLEEP DEBT'],
  'life.sleepVal': ['{h} ชม.', '{h} h'],
  'life.act.rest': ['REST 6H', 'REST 6H'],
  'life.act.meditate': ['MEDITATE 20m', 'MEDITATE 20m'],
  'life.act.study': ['STUDY 45m', 'STUDY 45m'],
  'life.act.studyCooldown': ['STUDY 45m · {m}m', 'STUDY 45m · {m}m'],
  'life.wellbeing.hint': ['REST = 6 ชม. · MEDITATE = 20 นาที · STUDY = 45 นาที (สกิลต่ำสุด +16 แต้ม · ต้อง STAMINA ≥ 20% และ FOCUS ≥ 25% · คูลดาวน์ 90 นาทีเกม)', 'REST 6h · MEDITATE 20m · STUDY 45m (+16 pts lowest skill · needs STAMINA ≥ 20% and FOCUS ≥ 25% · 90 game-min cooldown)'],
  'life.study.cooldown': ['คูลดาวน์ STUDY อีก {m} นาทีเกม', 'STUDY cooldown: {m} game-min left'],
  'life.study.lowStamina': ['STAMINA ต่ำกว่า {min}% — ต้องพักก่อน STUDY', 'STAMINA below {min}% — rest before STUDY'],
  'life.study.lowFocus': ['FOCUS ต่ำกว่า {min}% — ต้องพักหรือทำสมาธิก่อน STUDY', 'FOCUS below {min}% — rest or meditate before STUDY'],
  'life.study.maxed': ['ทักษะทั้ง 4 สายถึงเลเวลสูงสุดแล้ว', 'All four skills are at max level'],
  'life.log.title': ['ACTIVITY / STUDY LOG', 'ACTIVITY / STUDY LOG'],
  'life.log.empty': ['ยังไม่มีกิจกรรมการฝึก — กด STUDY เพื่อเริ่มบันทึก', 'No training activity yet — press STUDY to start the log'],
  'life.stressWarn': ['สูง — โฟกัสลดลง ควรพัก', 'HIGH — focus penalty, rest soon'],
  'life.ops.title': ['SYSTEM OPERATIONS', 'SYSTEM OPERATIONS'],
  'life.ops.sub': ['CONTAINERS · WATCHDOG · BACKUP 03:00 · RESTORE DRILL', 'CONTAINERS · WATCHDOG · BACKUP 03:00 · RESTORE DRILL'],
  'life.ops.uptime': ['UPTIME', 'UPTIME'],
  'life.ops.watchdog': ['WATCHDOG', 'WATCHDOG'],
  'life.ops.watchdogVal': ['{n} รอบ · ล่าสุด {hm}', '{n} checks · last {hm}'],
  'life.ops.watchdogNone': ['{n} รอบ · ยังไม่ถึงรอบแรก', '{n} checks · none yet'],
  'life.ops.backup': ['LAST BACKUP', 'LAST BACKUP'],
  'life.ops.backupNone': ['ยังไม่มี', 'NONE YET'],
  'life.ops.backupVal': ['Day {day} · {status}', 'DAY {day} · {status}'],
  'life.ops.drill': ['RESTORE DRILL', 'RESTORE DRILL'],
  'life.ops.verified': ['VERIFIED ✓', 'VERIFIED ✓'],
  'life.ops.notVerified': ['NOT VERIFIED', 'NOT VERIFIED'],
  'life.ops.runDrill': ['RUN RESTORE DRILL', 'RUN RESTORE DRILL'],
  'life.ops.drillHint': ['ต้องมี backup ล่าสุดสถานะ OK — สำเร็จได้ Verified Backup buff + 30 XP (วันละครั้ง)', 'Needs a successful latest backup — grants Verified Backup buff + 30 XP (once per day)'],
  'life.ops.drillDone': ['ทดสอบแล้ววันนี้ (Day {day})', 'Drilled today (Day {day})'],
  'life.ops.sysHealth': ['SYS HEALTH', 'SYS HEALTH'],
  'life.skills.title': ['SKILL MATRIX', 'SKILL MATRIX'],
  'life.skills.sub': ['XP {xp} · LEVEL {lv} · ฝึกได้จากปุ่ม STUDY และงานประจำวัน', 'XP {xp} · LEVEL {lv} · trained via STUDY and daily work'],
  'life.skills.xp': ['XP', 'XP'],
  'life.skills.level': ['LEVEL', 'LEVEL'],
  'skill.solar': ['SOLAR & IOT', 'SOLAR & IOT'],
  'skill.soil': ['SOIL & COMPOST', 'SOIL & COMPOST'],
  'skill.cold': ['COLD CHAIN', 'COLD CHAIN'],
  'skill.crisis': ['CRISIS MANAGEMENT', 'CRISIS MANAGEMENT'],
  'life.skills.lv': ['LV {lv}', 'LV {lv}'],
  'life.skills.max': ['MAX', 'MAX'],
  'life.skills.hint': ['XP ได้จากเก็บเกี่ยว (+20), ใส่ปุ๋ย (+12), ทดสอบกู้คืน (+30) และ STUDY (+10) · แต่ละสกิลไปได้ถึง LV 10', 'Earn XP from harvesting (+20), compost (+12), restore drill (+30) and STUDY (+10) · each skill caps at LV 10'],
  'life.node.title': ['AI NODE SUMMARY', 'AI NODE SUMMARY'],
  'life.node.sub': ['POWER + MODEL STATUS', 'POWER + MODEL STATUS'],
  'life.node.open': ['OPEN AI TAB', 'OPEN AI TAB'],
  'life.node.relayOn': ['AI_NODE relay ON — กำลังกินไฟ {w}W', 'AI_NODE relay ON — drawing {w}W'],
  'life.node.relayOff': ['AI_NODE relay OFF — 0W', 'AI_NODE relay OFF — 0W'],
  'life.node.acc': ['ACCURACY', 'ACCURACY'],
  'life.node.vram': ['VRAM', 'VRAM'],
  'life.node.ram': ['RAM', 'RAM'],
  'life.node.tier': ['ACTIVE TIER', 'ACTIVE TIER'],

  // ── Alerts ─────────────────────────────────────────────────────
  'alert.storm_start': ['พายุเข้า — Day {day} (แดดเหลือ 8%)', 'Storm front — Day {day} (solar at 8%)'],
  'alert.rain_start': ['ฝนหนักเริ่มตก — Day {day}', 'Heavy rain starting — Day {day}'],
  'alert.blackout': ['ไฟดับ! แบตเหลือ {soc}% — อินเวอร์เตอร์ตัดการจ่ายไฟ', 'BLACKOUT — battery {soc}%, inverter cut the load'],
  'alert.restored': ['อินเวอร์เตอร์กลับมาจ่ายไฟ — แบต {soc}%', 'Inverter restored — battery {soc}%'],
  'alert.batt_low': ['แบตเตอรี่ต่ำ {soc}% — ควรตัดโหลดที่ไม่จำเป็น', 'Battery low {soc}% — consider shedding non-critical loads'],
  'alert.batt_critical': ['แบตวิกฤต {soc}% — ไฟดับในไม่ช้า', 'Battery critical {soc}% — blackout imminent'],
  'alert.batt_hot': ['แบตเตอรี่ร้อน {temp}°C — เกิน 45°C เสี่ยงเสื่อมสภาพ', 'Battery hot {temp}°C — above 45°C accelerates wear'],
  'alert.freezer_warn': ['ตู้แช่อุ่น {temp}°C — อาหารสดเสี่ยงเน่า (เกิน 8°C)', 'Freezer warming {temp}°C — fresh food at risk (> 8°C)'],
  'alert.freezer_critical': ['ตู้แช่วิกฤต {temp}°C — อาหารสดกำลังเน่าเสีย', 'Freezer critical {temp}°C — fresh stores are spoiling'],
  'alert.food_low': ['อาหารเหลือน้อย — RUNWAY {days} วัน', 'Food running low — RUNWAY {days} days'],
  'alert.food_critical': ['อาหารวิกฤต — RUNWAY {days} วัน', 'Food critical — RUNWAY {days} days'],
  'alert.starvation': ['อาหารหมด! ขาดแคลอรี — ต้องหาแหล่งอาหารทันที', 'STARVATION — zero calories, find food now'],
  'alert.soil_dry': ['ดินแห้ง {moisture}% — เปิดปั๊มน้ำหรือรอฝน', 'Soil dry {moisture}% — irrigate or wait for rain'],
  'alert.tank_empty': ['ถังน้ำหมด — ปั๊มน้ำทำงานโดยไม่มีน้ำ', 'Water tank empty — pump is running dry'],
  'alert.feed_empty': ['อาหารไก่หมด — ไข่จะหยุดออก', 'Chicken feed empty — egg production will stop'],
  'alert.crop_ready': ['พืชพร้อมเก็บเกี่ยว: {plot}', 'Crop ready to harvest: {plot}'],
  'alert.crop_died': ['พืชตายแล้ว: {plot}', 'Crop died: {plot}'],
  'alert.compost_ready': ['ปุ๋ยหมักพร้อมใช้ — ใส่ให้แปลงได้เลย', 'Compost batch ready — apply it to a bed'],
  'alert.backup_ok': ['สำรองข้อมูลประจำวันสำเร็จ — Day {day} 03:00', 'Nightly backup OK — Day {day} 03:00'],
  'alert.backup_failed': ['สำรองข้อมูลล้มเหลว — Day {day} (ไฟดับหรือ DB มีปัญหา)', 'Backup FAILED — Day {day} (blackout or DB issue)'],
  'alert.drill_ok': ['ทดสอบกู้คืนสำเร็จ — Day {day}: Verified Backup buff', 'Restore drill OK — Day {day}: Verified Backup buff'],
  'alert.drill_failed': ['ทดสอบกู้คืนล้มเหลว — ยังไม่มี backup ที่ใช้ได้', 'Restore drill FAILED — no usable backup yet'],
  'alert.override_on': ['เปิด Manual Override — จ่ายไฟต่อที่ SOC {soc}% (แบตเสื่อมเร็วขึ้น)', 'Manual Override ON — holding power at SOC {soc}% (battery wear up)'],
  'alert.override_off': ['ปิด Manual Override — กลับสู่จุดตัด 10%', 'Manual Override OFF — back to the 10% cut-off'],
  'alert.rule_fired': ['กฎทำงาน: {rule} → {action}', 'Rule fired: {rule} → {action}'],
  'alert.rule_alert': ['กฎแจ้งเตือน: {rule} — {metric} = {value}', 'Rule alert: {rule} — {metric} = {value}'],
  'alert.emqx_brownout': ['EMQX ไฟเลี้ยงไม่พอ — MQTT ขาดช่วง (alert อาจไม่ถูกส่ง)', 'EMQX brownout — MQTT down, alerts may be suppressed'],
  'alert.emqx_restored': ['EMQX กลับมาทำงานปกติ', 'EMQX broker restored'],
  'alert.burnout_risk': ['ความเครียด {stress}% — เสี่ยง Burnout ควรพักผ่อน', 'Stress {stress}% — burnout risk, rest soon'],
  'alert.harvest_ok': ['เก็บเกี่ยว {plot} ได้ {kcal} kcal (เข้าคลังอาหารสด)', 'Harvested {plot}: +{kcal} kcal into fresh stores'],
  'alert.replanted': ['ปลูกใหม่แล้ว: {plot}', 'Replanted: {plot}'],
  'alert.compost_applied': ['ใส่ปุ๋ยหมักที่ {plot}: +25 NPK, +8 health', 'Compost applied to {plot}: +25 NPK, +8 health'],
  'alert.compost_started': ['เริ่มหมักปุ๋ยชุดใหม่ — ใช้เศษอินทรีย์ 5 กก.', 'Started a new compost batch — used 5 kg organic waste'],
  'alert.feed_bought': ['ซื้ออาหารไก่ {kg} กก. — แลกกับอาหารแห้ง 3,200 kcal', 'Bought {kg} kg chicken feed — traded 3,200 kcal dry stores'],
  'alert.rested': ['พักผ่อน 6 ชม. — Stamina และ HP ฟื้นตัว', 'Rested 6h — stamina and HP recovered'],
  'alert.meditated': ['ทำสมาธิ 20 นาที — ความเครียดลดลง 12', 'Meditated 20m — stress down 12'],
  'alert.studied': ['ฝึกทักษะ {skill} +16%', 'Studied {skill} +16%'],
  'activity.studied': ['ฝึกทักษะ {skill} +{pct}% → LV {lv}', 'Studied {skill} +{pct}% → LV {lv}'],
  'alert.crisis_start': ['วิกฤต: {event} — ต้องตัดสินใจ', 'Crisis: {event} — decision required'],
  'alert.crisis_resolved': ['จัดการวิกฤต {event} แล้ว — {choice}', 'Crisis resolved: {event} — {choice}'],
  'alert.crisis_timeout': ['วิกฤต {event} หมดเวลา — ใช้แผนสำรอง: {choice}', 'Crisis {event} timed out — fallback: {choice}'],

  // ── End-game modal ─────────────────────────────────────────────
  'defeat.STARVATION': ['อดอาหาร — แคลอรีหมดติดต่อกัน 24 ชม.', 'STARVATION — zero calories for 24 straight hours'],
  'defeat.COLLAPSED': ['ร่างพัง — HP ถึง 0', 'COLLAPSE — HP reached zero'],
  'defeat.BURNOUT': ['Burnout — ความเครียดถึงขีดสุดนานเกินไป', 'BURNOUT — stress stayed maxed too long'],
  'defeat.SYSTEM_COLLAPSE': ['ระบบล่ม — แบตหมดและตู้แช่ร้อนเกิน 12°C นานเกินไป', 'SYSTEM COLLAPSE — battery dead and freezer above 12°C too long'],
  'modal.defeat.kicker': ['RUN TERMINATED', 'RUN TERMINATED'],
  'modal.defeat.title': ['SYSTEM FAILURE', 'SYSTEM FAILURE'],
  'modal.defeat.desc': ['คุณไปไม่รอดถึง Day 90 — ดูสาเหตุแล้วเริ่มใหม่ได้เลย', 'You did not make Day 90 — study the cause and try again.'],
  'modal.victory.kicker': ['DAY 90 · MISSION COMPLETE', 'DAY 90 · MISSION COMPLETE'],
  'modal.victory.title': ['SOVEREIGN ORIGIN SECURED', 'SOVEREIGN ORIGIN SECURED'],
  'modal.victory.desc': ['คุณรอดครบ 90 วันด้วย RUNWAY ≥ 30 วัน คอนเทนเนอร์ทั้งหมดปกติ และ HP ยังเหลือ', 'You survived all 90 days with RUNWAY ≥ 30 days, every container healthy and HP remaining.'],
  'modal.stat.day': ['DAY', 'DAY'],
  'modal.stat.runway': ['RUNWAY', 'RUNWAY'],
  'modal.stat.harvests': ['HARVESTS', 'HARVESTS'],
  'modal.stat.ruleFires': ['RULE FIRES', 'RULE FIRES'],
  'modal.stat.alerts': ['ALERTS', 'ALERTS'],
  'modal.stat.spoil': ['SPOILED', 'SPOILED'],
  'modal.btn.newGame': ['NEW GAME', 'NEW GAME'],
  'modal.btn.endless': ['CONTINUE · ENDLESS', 'CONTINUE · ENDLESS'],
  'modal.btn.cancel': ['CANCEL', 'CANCEL'],
  'modal.confirm.title': ['START A NEW RUN?', 'START A NEW RUN?'],
  'modal.confirm.desc': ['ความคืบหน้าปัจจุบันจะถูกลบออกจากเครื่องนี้ และเริ่มใหม่ที่ Day 1 06:00', 'Current progress will be erased from this device and reset to Day 1, 06:00.'],
  'modal.confirm.btn': ['ERASE & RESTART', 'ERASE & RESTART'],
  'modal.confirm.override.title': ['เปิด MANUAL OVERRIDE?', 'ENABLE MANUAL OVERRIDE?'],
  'modal.confirm.override.desc': ['การจ่ายไฟต่อที่ SOC ต่ำกว่า 10% จะทำให้แบตเตอรี่เสื่อมเร็วขึ้น — ต้องการยืนยันก่อนเปิด', 'Holding power below 10% SOC wears the battery faster — confirm before enabling'],
  'modal.confirm.override.btn': ['ENABLE OVERRIDE', 'ENABLE OVERRIDE'],
  'life.impaired': ['STRESS > 70% หรือ SLEEP DEBT > 4 ชม. — FOCUS ลดลง และงานซ่อมนานขึ้น 40%', 'Stress > 70% or sleep debt > 4h — focus drops and repair work takes 40% longer'],
};

export function hasKey(key) {
  return Object.prototype.hasOwnProperty.call(DICT, key);
}

/** Translate a key with optional {param} interpolation. Falls back to the key itself. */
export function t(key, params) {
  const entry = DICT[key];
  let s = entry ? entry[currentLang === 'th' ? 0 : 1] : key;
  if (params) {
    for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v ?? ''));
  }
  return s;
}

/** Thousands-separated number (telemetry style, always en-US digits). */
export function fmtNum(n, digits = 0) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '–';
  return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function ruleName(ruleId) {
  const k = `rule.${ruleId}.name`;
  return hasKey(k) ? t(k) : String(ruleId);
}

/** Localized rule label: custom rules carry their own TH/EN name, seed rules use i18n. */
export function ruleLabelForId(ruleId, state) {
  const rule = state && Array.isArray(state.rules) ? state.rules.find((r) => r.id === ruleId) : null;
  if (rule && rule.name && typeof rule.name === 'object') {
    return currentLang === 'th' ? rule.name.th || rule.name.en || ruleId : rule.name.en || rule.name.th || ruleId;
  }
  return ruleName(ruleId);
}

/** Human label for a relay / action target key. */
export function targetLabel(target) {
  if (!target) return '';
  const rk = `energy.relay.${target}`;
  if (hasKey(rk)) return t(rk);
  const tk = `target.${target}`;
  return hasKey(tk) ? t(tk) : String(target);
}

export function plotName(plotId, state) {
  const plots = state && state.farm && state.farm.plots;
  const p = plots && plots.find((x) => x.id === plotId);
  if (!p) return String(plotId);
  return currentLang === 'th' ? p.name : (p.nameEn || p.name);
}

/**
 * Render an alert object (see src/alerts.js) into a localized sentence.
 * Resolves rule ids, plot ids, relay/target keys, skills and units.
 */
export function alertText(alert, state) {
  if (!alert) return '';
  const key = alert.titleKey || '';
  const p = alert.titleParams || {};
  if (!hasKey(key)) return alert.event_key || key;

  if (key === 'alert.rule_fired') {
    const rule = ruleLabelForId(p.rule, state);
    let act = t(`action.${p.action}`);
    if (p.action === 'SET_RELAY') {
      const dur = p.value ? ` · ${t('energy.rules.timedLeft', { m: p.value })}` : '';
      act = `${act} ${targetLabel(p.target)}${dur}`;
    } else {
      if (p.target) act += ` ${targetLabel(p.target)}`;
      if (p.value !== '' && p.value != null) act += ` (${p.value}%)`;
    }
    return t(key, { rule, action: act });
  }

  if (key === 'alert.rule_alert') {
    const rule = ruleLabelForId(p.rule, state);
    const metric = hasKey(`metric.${p.metric}`) ? t(`metric.${p.metric}`) : String(p.metric);
    return t(key, { rule, metric, value: p.value });
  }

  if (p.event) {
    const evName = hasKey(`crisis.${p.event}.name`) ? t(`crisis.${p.event}.name`) : String(p.event);
    const chName = p.choice && hasKey(`crisis.${p.event}.choice.${p.choice}`) ? t(`crisis.${p.event}.choice.${p.choice}`) : (p.choice || '');
    return t(key, { ...p, event: evName, choice: chName });
  }
  if (p.job && hasKey(`ai.queue.${p.job}`)) {
    return t(key, { ...p, job: t(`ai.queue.${p.job}`) });
  }
  if (p.plot) {
    return t(key, { ...p, plot: plotName(p.plot, state), kcal: fmtNum(p.kcal), kg: fmtNum(p.kg) });
  }
  if (p.skill) {
    return t(key, { ...p, skill: hasKey(`skill.${p.skill}`) ? t(`skill.${p.skill}`) : p.skill });
  }
  return t(key, p);
}

export default DICT;
