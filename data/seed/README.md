# Seed snapshot — provenance

`sovereign-origin.seed.json` is a **schema-faithful snapshot** extracted from the main project so the game can run fully offline (GitHub Pages, no backend).

| Field | Value |
|---|---|
| Source repo | <https://github.com/krisakornutama/sovereign-origin> |
| Source ref | `main` @ `1fe0ae231ffc0eaae7ceed8beaf012bbacdad0df` |
| Source release | `v1.3.10` (2026-11-14) |
| Extracted | 2026-12-18 |
| License | AGPL-3.0-only (same as source) |

## What comes from where

| Snapshot key | Source in `sovereign-origin` |
|---|---|
| `schema.*` | `sovereign-os/core-api/prisma/schema.prisma` — field lists copied 1:1 (models: Relay, RelaySchedule, EnergyReading, EnergyThreshold, AutomationRule, AlertEvent, FarmPlot, FarmSoilReading, CompostBatch, LivestockGroup, LivestockClimateLog, VisionRule, VisionAlert, SkillMatrix, CrisisMode) |
| `constants.energyCapacityKwh`, `constants.energyMetrics` | `sovereign-os/core-api/src/services/energy.service.ts` (`ENERGY_CAPACITY_KWH` default `'5'`, `ENERGY_METRICS`) |
| `constants.relayGuard` | `sovereign-os/core-api/src/services/relay-guard.service.ts` (3 s min interval, 10 rapid commands / 60 s → 10 min lock) |
| `constants.backupStaleAfterHours`, `backupHour` | `docs/modules/backup.md` (26 h freshness threshold) + daily backup at 03:00 |
| `knowledge[]` | `sovereign-os/core-api/knowledge/knowledge/01-agriculture-soil.txt`, `02-water-management.txt`, `03-energy-offgrid.txt`, `04-emergency-disaster.txt`, `compost-hot.md` |
| `relays[]`, `farmPlots[]`, `livestockGroups[]` | Shaped after `Relay`, `FarmPlot`, `LivestockGroup` rows (e.g. `scripts/seed/seed-farm-demo.sql`); names/crops are rewritten as Thai smallholder examples because the upstream demo seed is large-farm demo data |
| `energyThresholds[]`, `automationRules[]` | Shaped after `EnergyThreshold` / `AutomationRule` (`metric`, `condition`, `threshold`, `enabled`, `is_default`); `game*` fields carry the richer IF–THEN rule format the game needs |

## What is NOT from the database

Everything prefixed `game*` and every formula in `src/simulation.js` (freezer drift, spoilage, crop growth, animal stress, Survival Runway, HP/Stress/Sleep Debt, solar bell curve) is the **simulation layer** added by this game. The production schema has no freezer, no crop-growth clock and no operator wellbeing — those live only here.

## Game-layer balance values (SIM LAYER — tuned for the 90-day loop)

These keys are **not** upstream DB values. They were tuned with `node scripts/balance-sim.mjs --trace` so that a careful steward wins Day 90 while idle / careless runs fail (see `QUEUE.md` Decision Log D12):

| Key | Value | Why |
|---|---|---|
| `farmPlots[].gameYieldKcal` | A 10,000 · B 13,000 · C 5,000 · D 24,000 · E 12,000 | With the 2,200 kcal/day operator burn and the 5-plot rotation, the old yields (~140 kcal/day peak) were structurally unwinnable. These give a full rotation ≈ 64,000 kcal per cycle, so a steward who harvests/replants/composts reaches Day 90 with Runway ≥ 30 days; a careless run still starves. |
| `constants.freezer.coolRatePerMin` | `0.1` °C/min toward `coolTowardC = 2` | The old `0.06` made compressor cooling almost equal to ambient warming near 3.2 °C, so the thermostat never crossed its stop point and the compressor ran ~88% of the day. At `0.1` the duty cycle is ~45% (≈ 12 min on / 14 min off in hot weather), which keeps the 5 kWh battery sustainable on sunny days and tight on storms. |
| `constants.freezer.idleStopC / idleStartC / targetC / spoilC / criticalC` | `3.2 / 4.2 / 4.0 / 8 / 12` | Hysteresis band; spoilage starts > 8 °C and runs fast > 12 °C. |
| `farmPlots[].gameStartGrowthPct`, `gameGrowDays`, `gameThirst` | per plot | Staggered planting so harvests arrive one bed at a time. |
| `relays[].gameWatts` | 120 / 300 / 280 / 45 / 80 W | FREEZER / WATER_PUMP / AI_NODE / CAMERAS / LIGHTS. AI_NODE wattage is overridden by the selected tier at runtime: 3B 180 W, 8B 230 W, 14B 280 W (`aiTiers[].gamePowerW`). |

Water balance (`stepFarm`): rain input 0.004–0.0065 %/min, field-capacity drainage above 84%, pump tops beds below 80% up to 80% at +0.9%/min — so storms cannot drown beds and manual watering cannot over-water them.

## Refreshing the snapshot

The snapshot is intentionally hand-curated and small (single JSON, no build step). If `sovereign-origin` changes schema and you want to re-sync:

```bash
git clone --depth 1 --filter=blob:none --sparse https://github.com/krisakornutama/sovereign-origin.git /tmp/sovereign-origin
git -C /tmp/sovereign-origin sparse-checkout set sovereign-os/core-api/prisma sovereign-os/core-api/knowledge docs/modules scripts/seed
# then update data/seed/sovereign-origin.seed.json + meta.sourceRef
```
