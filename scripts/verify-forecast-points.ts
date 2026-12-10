// Vérifie que l'API marine Open-Meteo renvoie des valeurs au point de prévision de chaque
// spot ; sinon décale le point vers le large. Écrit seed/forecast-points.json.
// Usage : node scripts/verify-forecast-points.ts
import { writeFileSync } from 'node:fs'
import { seedSpots } from '../seed/spots.ts'
import { offsetPoint } from '../src/lib/geo.ts'

const STEP = 0.02
const MAX_SHIFTS = 6
type P = {
  lat: number
  lon: number
  shifts: number
  ok: boolean
  cell?: [number, number]
}
const points: Record<string, P> = {}
for (const s of seedSpots) {
  const p = offsetPoint(s.lat, s.lon, s.facingDeg, STEP)
  points[s.id] = { ...p, shifts: 0, ok: false }
}

async function check(ids: string[]) {
  const lat = ids.map((i) => points[i]!.lat).join(',')
  const lon = ids.map((i) => points[i]!.lon).join(',')
  const url = `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height,swell_wave_height&forecast_days=1&timezone=UTC&cell_selection=sea`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} ${await res.text()}`)
  const json = (await res.json()) as any
  const arr = Array.isArray(json) ? json : [json]
  arr.forEach((r: any, i: number) => {
    const p = points[ids[i]!]!
    const vals: (number | null)[] = r.hourly?.wave_height ?? []
    p.ok = vals.length > 0 && vals.every((v) => v !== null)
    p.cell = [r.latitude, r.longitude]
  })
}

let pending = seedSpots.map((s) => s.id)
for (let round = 0; round <= MAX_SHIFTS && pending.length; round++) {
  for (let i = 0; i < pending.length; i += 25) await check(pending.slice(i, i + 25))
  const failed = pending.filter((id) => !points[id]!.ok)
  for (const id of failed) {
    const s = seedSpots.find((x) => x.id === id)!
    const p = points[id]!
    p.shifts++
    Object.assign(p, offsetPoint(p.lat, p.lon, s.facingDeg, STEP))
  }
  pending = failed
}
for (const id of pending) console.warn('Aucune valeur pour', id)
const out: Record<string, { lat: number; lon: number; shifts: number; ok: boolean }> = {}
for (const [id, p] of Object.entries(points))
  out[id] = { lat: p.lat, lon: p.lon, shifts: p.shifts, ok: p.ok }
writeFileSync('seed/forecast-points.json', JSON.stringify(out, null, 1) + '\n')
const shifted = Object.entries(out).filter(([, p]) => p.shifts > 0)
console.log(
  `${seedSpots.length} spots, ${shifted.length} décalés, ${pending.length} sans données`,
)
for (const [id, p] of shifted) console.log(`  ${id}: décalé ${p.shifts}× (ok=${p.ok})`)
