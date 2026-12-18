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

## Refreshing the snapshot

The snapshot is intentionally hand-curated and small (single JSON, no build step). If `sovereign-origin` changes schema and you want to re-sync:

```bash
git clone --depth 1 --filter=blob:none --sparse https://github.com/krisakornutama/sovereign-origin.git /tmp/sovereign-origin
git -C /tmp/sovereign-origin sparse-checkout set sovereign-os/core-api/prisma sovereign-os/core-api/knowledge docs/modules scripts/seed
# then update data/seed/sovereign-origin.seed.json + meta.sourceRef
```
