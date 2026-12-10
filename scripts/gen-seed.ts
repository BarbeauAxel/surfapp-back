// Génère seed/seed.sql (idempotent : upsert, sans toucher à `verified`) et
// docs/spots-a-valider.md. Usage : node scripts/gen-seed.ts
import { writeFileSync } from 'node:fs'
import { forecastPoint, seedRegions, seedSpots } from '../seed/index.ts'

const q = (v: string | number | boolean | null | undefined) =>
  v === null || v === undefined
    ? 'NULL'
    : typeof v === 'boolean'
      ? v
        ? '1'
        : '0'
      : typeof v === 'number'
        ? String(v)
        : `'${v.replaceAll("'", "''")}'`

const lines: string[] = ['-- Généré par scripts/gen-seed.ts : ne pas éditer à la main.']
for (const r of seedRegions)
  lines.push(
    `INSERT INTO regions (id, name, facade, lat, lon) VALUES (${[r.id, r.name, r.facade, r.lat, r.lon].map(q).join(', ')}) ON CONFLICT(id) DO UPDATE SET name=excluded.name, facade=excluded.facade, lat=excluded.lat, lon=excluded.lon;`,
  )
const cols = `id, name, town, region_id, lat, lon, forecast_lat, forecast_lon, facing_deg, swell_window_min_deg, swell_window_max_deg, break_type, difficulty, beginner_friendly, ideal_tide, ideal_tide_move, tide_negligible, verified, notes`
const set = cols
  .split(', ')
  .filter((c) => c !== 'id' && c !== 'verified')
  .map((c) => `${c}=excluded.${c}`)
  .join(', ')
for (const s of seedSpots) {
  const f = forecastPoint(s)
  const v = [
    s.id,
    s.name,
    s.town,
    s.regionId,
    s.lat,
    s.lon,
    f.lat,
    f.lon,
    s.facingDeg,
    s.swellWindowMinDeg,
    s.swellWindowMaxDeg,
    s.breakType,
    s.difficulty,
    s.beginnerFriendly,
    s.idealTide,
    s.idealTideMove,
    s.tideNegligible,
    false,
    s.notes ?? null,
  ]
  lines.push(
    `INSERT INTO spots (${cols}) VALUES (${v.map(q).join(', ')}) ON CONFLICT(id) DO UPDATE SET ${set};`,
  )
}
lines.push('INSERT OR IGNORE INTO ingest_state (id, cursor) VALUES (1, 0);')
writeFileSync('seed/seed.sql', lines.join('\n') + '\n')

const tideLabel = (t: string, m: string) =>
  ({ low: 'basse', mid: 'mi-marée', high: 'haute', all: 'toutes' })[t]! +
  (m === 'rising' ? ' montante' : m === 'falling' ? ' descendante' : '')
const diffLabel = ['', '1 – facile', '2 – modéré', '3 – difficile', '4 – expert']
let md = `# Spots à valider

Généré par \`scripts/gen-seed.ts\` — ${seedSpots.length} spots, **tous \`verified = false\`**.
Données rédigées de mémoire (connaissances générales), sans import depuis une base tierce : coordonnées à ~1 km près, orientations et marées à confirmer sur le terrain.
Colonnes : orientation = direction (°) vers laquelle la plage fait face ; confiance = ma confiance dans les valeurs (haute / moyenne / basse).

Pour valider un spot : \`UPDATE spots SET verified = 1 WHERE id = '…'\` (le seed n'écrase jamais ce champ).

`
for (const r of seedRegions) {
  const rs = seedSpots.filter((s) => s.regionId === r.id)
  md += `## ${r.name} (${rs.length})\n\n| id | Spot | Commune | Lat, lon | Orientation | Fenêtre de houle | Marée idéale | Difficulté | Confiance |\n|---|---|---|---|---|---|---|---|---|\n`
  for (const s of rs)
    md += `| ${s.id} | ${s.name} | ${s.town} | ${s.lat}, ${s.lon} | ${s.facingDeg}° | ${s.swellWindowMinDeg}°–${s.swellWindowMaxDeg}° | ${s.tideNegligible ? 'négligeable' : tideLabel(s.idealTide, s.idealTideMove)} | ${diffLabel[s.difficulty]}${s.beginnerFriendly ? ' (débutant OK)' : ''} | ${s.confidence} |\n`
  md += '\n'
}
writeFileSync('docs/spots-a-valider.md', md)
console.log('seed.sql et spots-a-valider.md générés')
