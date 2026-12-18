// src/events.js — Crisis Event Deck (Phase 1 data stub; scheduling + effects land in Phase 2).
// The 8 events named in the design spec are declared here so Phase 2 can wire them up
// without re-defining the deck. Pure data + a no-op hook that keeps the tick order stable.

export const CRISIS_EVENTS = [
  {
    id: 'storm_outage',
    name: { th: 'พายุตัดไฟ', en: 'Storm Outage' },
    season: ['storm_season', 'monsoon'],
    severity: 'critical',
    trigger: { kind: 'weather', weather: 'STORM', chancePerHour: 0.18 },
    choices: [
      { id: 'shed', label: { th: 'ตัดโหลดทั้งหมดยกเว้นตู้แช่', en: 'Shed everything except freezer' } },
      { id: 'override', label: { th: 'เปิด Manual Override ยืดเวลา', en: 'Hold Manual Override to stretch runtime' } },
      { id: 'ride', label: { th: 'ปล่อยให้ไฟดับ', en: 'Ride the blackout' } },
    ],
  },
  {
    id: 'perimeter_breach',
    name: { th: 'พบการบุกรุกรอบรั้ว', en: 'Perimeter Breach' },
    season: ['dry_heat', 'heat_wave', 'late_monsoon'],
    severity: 'warn',
    trigger: { kind: 'night', hourFrom: 0, hourTo: 5, chancePerHour: 0.05 },
    choices: [
      { id: 'lights', label: { th: 'เปิดไฟ floodlight ทั้งคืน', en: 'Floodlights on all night (+80W)' } },
      { id: 'cameras', label: { th: 'ส่องกล้อง + AI ตรวจ', en: 'Sweep cameras + AI vision (+45W)' } },
      { id: 'ignore', label: { th: 'ไม่ทำอะไร', en: 'Ignore the motion' } },
    ],
  },
  {
    id: 'thermal_spike',
    name: { th: 'อุณหภูมิพุ่งฉับพลัน', en: 'Thermal Spike' },
    season: ['heat_wave', 'dry_heat'],
    severity: 'critical',
    trigger: { kind: 'day', hourFrom: 11, hourTo: 16, tempAboveC: 36, chancePerHour: 0.2 },
    choices: [
      { id: 'cool', label: { th: 'เพิ่มรอบทำความเย็น (120W นาน 3 ชม.)', en: 'Overdrive cooling (120W for 3h)' } },
      { id: 'storm', label: { th: 'เปิดพายุฝนเทียม/ระบายอากาศ', en: 'Ventilate manually' } },
      { id: 'accept', label: { th: 'ยอมรับความเสี่ยง', en: 'Accept the risk' } },
    ],
  },
  {
    id: 'sensor_drift',
    name: { th: 'เซนเซอร์คลาดเคลื่อน', en: 'Sensor Drift' },
    season: ['monsoon', 'early_dry'],
    severity: 'warn',
    trigger: { kind: 'random', chancePerHour: 0.04 },
    choices: [
      { id: 'recalibrate', label: { th: 'สอบเทียบใหม่ (ใช้เวลา 45 นาที)', en: 'Recalibrate (takes 45 min)' } },
      { id: 'ignore', label: { th: 'อ่านค่าดิบต่อ', en: 'Keep raw readings' } },
    ],
  },
  {
    id: 'service_crash',
    name: { th: 'บริการล่ม', en: 'Service Crash' },
    season: ['any'],
    severity: 'critical',
    trigger: { kind: 'random', chancePerHour: 0.035 },
    choices: [
      { id: 'restart', label: { th: 'รีสตาร์ตคอนเทนเนอร์', en: 'Restart the container' } },
      { id: 'rollback', label: { th: 'ย้อนกลับจาก backup (ต้องมี Verified)', en: 'Restore from backup (needs Verified)' } },
      { id: 'ignore', label: { th: 'ปล่อยไว้ก่อน', en: 'Leave it down' } },
    ],
  },
  {
    id: 'supply_freeze',
    name: { th: 'เสบียงถูกตัด', en: 'Supply Freeze' },
    season: ['storm_season', 'flood'],
    severity: 'warn',
    trigger: { kind: 'random', chancePerHour: 0.03 },
    choices: [
      { id: 'ration', label: { th: 'ลดปันส่วนอาหาร 7 วัน', en: 'Ration food for 7 days' } },
      { id: 'trade', label: { th: 'แลกอาหารแห้งกับอาหารไก่', en: 'Trade dry stores for feed' } },
      { id: 'hunt', label: { th: 'ออกหาอาหารป่า', en: 'Forage outside' } },
    ],
  },
  {
    id: 'blight_outbreak',
    name: { th: 'โรคพืชระบาด', en: 'Blight Outbreak' },
    season: ['monsoon', 'late_monsoon'],
    severity: 'warn',
    trigger: { kind: 'farm', humidityHigh: true, chancePerHour: 0.035 },
    choices: [
      { id: 'isolate', label: { th: 'กักแปลงที่ติดเชื้อ', en: 'Isolate the infected bed' } },
      { id: 'compost', label: { th: 'ใช้ปุ๋ยหมักเร่งฟื้นฟู', en: 'Apply compost to boost health' } },
      { id: 'burn', label: { th: 'เผาทำลายพืชที่ติดเชื้อ', en: 'Burn the infected crop' } },
    ],
  },
  {
    id: 'battery_thermal',
    name: { th: 'แบตเตอรี่ร้อนเกิน', en: 'Battery Thermal Alert' },
    season: ['heat_wave'],
    severity: 'critical',
    trigger: { kind: 'state', batteryTempAboveC: 42, chancePerHour: 0.25 },
    choices: [
      { id: 'shed', label: { th: 'ตัดโหลดเพื่อลดกระแสไฟ', en: 'Shed load to cut current' } },
      { id: 'shade', label: { th: 'ลดการชาร์จกลางแดด', en: 'Throttle midday charging' } },
      { id: 'ignore', label: { th: 'เฝ้าดูต่อ', en: 'Keep monitoring' } },
    ],
  },
];

/** Phase 2 entry point: no-op in Phase 1. Returns an active crisis event or null. */
export function stepEvents(_state, _seed, _events) {
  return null;
}

export function getCrisisEvent(id) {
  return CRISIS_EVENTS.find((e) => e.id === id) || null;
}
