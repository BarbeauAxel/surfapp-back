import fp from './forecast-points.json' with { type: 'json' }
import { seedRegions } from './regions.ts'
import { seedSpots } from './spots.ts'
import { offsetPoint } from '../src/lib/geo.ts'

export { seedRegions, seedSpots }

const points = fp as Record<string, { lat: number; lon: number }>

/** Point de prévision : valeur vérifiée (forecast-points.json), sinon 0,02° au large. */
export function forecastPoint(s: (typeof seedSpots)[number]) {
  return points[s.id] ?? offsetPoint(s.lat, s.lon, s.facingDeg, 0.02)
}
