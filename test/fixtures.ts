import { env } from 'cloudflare:workers'
import { runIngest } from '../src/ingest/run'
import marine from './fixtures/marine.json'
import weather from './fixtures/weather.json'
import { seedReference } from './helpers'

/** Date de référence des fixtures (réponses Open-Meteo réelles enregistrées le 10/12/2026). */
export const FIXTURE_NOW = Date.parse('2026-12-10T12:00:00Z')
export const AT = '2026-12-10T11:00:00Z'
/** Les 3 spots couverts par les fixtures (3 premiers ids par ordre alphabétique). */
export const SCORED = ['almanarre', 'avalanche-guethary', 'bidart-plage']

export const fixtureFetch = async (url: string) =>
  new Response(JSON.stringify(url.includes('marine-api') ? marine : weather))

/** Référence + prévisions des 3 premiers spots. */
export async function seedWithForecasts() {
  await seedReference()
  await env.DB.prepare('UPDATE ingest_state SET cursor = 0').run()
  const r = await runIngest(env, {
    fetcher: fixtureFetch,
    now: FIXTURE_NOW,
    batchSize: 3,
  })
  if (!r.ok) throw new Error(`ingestion de test échouée : ${r.error}`)
}
