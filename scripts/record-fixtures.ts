// Enregistre de vraies réponses Open-Meteo pour 3 spots (tests). Usage : node scripts/record-fixtures.ts
import { writeFileSync } from 'node:fs'
import { forecastPoint, seedSpots } from '../seed/index.ts'
import { marineUrl, weatherUrl } from '../src/ingest/openmeteo.ts'

const ids = [...seedSpots]
  .map((s) => s.id)
  .sort()
  .slice(0, 3)
const points = ids.map((id) => {
  const f = forecastPoint(seedSpots.find((s) => s.id === id)!)
  return { lat: f.lat, lon: f.lon }
})
const get = async (u: string) => (await fetch(u)).json()
writeFileSync('test/fixtures/marine.json', JSON.stringify(await get(marineUrl(points))))
writeFileSync('test/fixtures/weather.json', JSON.stringify(await get(weatherUrl(points))))
console.log('fixtures pour', ids.join(', '), 'enregistrées le', new Date().toISOString())
