import { env } from 'cloudflare:workers'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import marine from './fixtures/marine.json'
import weather from './fixtures/weather.json'
import { runIngest } from '../src/ingest/run'
import { marineUrl, parseSeries, weatherUrl } from '../src/ingest/openmeteo'
import { seedReference } from './helpers'

// Les fixtures sont de vraies réponses Open-Meteo enregistrées le 10/12/2026 pour les 3 premiers spots (par id).
const NOW = Date.parse('2026-12-10T12:00:00Z')
const fixtureFetch =
  (calls: string[] = []) =>
  async (url: string) => {
    calls.push(url)
    const body = url.includes('marine-api') ? marine : weather
    return new Response(JSON.stringify(body), { status: 200 })
  }

const count = async (t: string) =>
  (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>())!.n

describe('ingestion Open-Meteo', () => {
  beforeAll(seedReference)
  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM forecasts'),
      env.DB.prepare('DELETE FROM spot_scores'),
      env.DB.prepare('DELETE FROM tide_extremes'),
      env.DB.prepare(
        'UPDATE ingest_state SET cursor = 0, last_error = NULL, last_success_at = NULL',
      ),
    ])
  })

  it('construit des URL multi-coordonnées avec les bonnes variables', () => {
    const pts = [
      { lat: 46.5, lon: -1.9 },
      { lat: 43.6, lon: -1.5 },
    ]
    const m = marineUrl(pts)
    expect(m).toContain('latitude=46.5,43.6')
    expect(m).toContain('longitude=-1.9,-1.5')
    expect(m).toContain('swell_wave_period')
    expect(m).toContain('sea_level_height_msl')
    expect(m).toContain('cell_selection=sea')
    expect(weatherUrl(pts)).toContain('wind_speed_unit=kmh')
    expect(weatherUrl(pts)).toContain('wind_gusts_10m')
  })

  it('un seul appel marine et un seul appel météo pour tout le lot', async () => {
    const calls: string[] = []
    const r = await runIngest(env, {
      fetcher: fixtureFetch(calls),
      now: NOW,
      batchSize: 3,
    })
    expect(r.ok).toBe(true)
    expect(calls).toHaveLength(2)
  })

  it('stocke prévisions, scores et marées pour le lot et avance le curseur', async () => {
    const r = await runIngest(env, { fetcher: fixtureFetch(), now: NOW, batchSize: 3 })
    expect(r.spots).toEqual(['almanarre', 'avalanche-guethary', 'bidart-plage'])
    expect(await count('forecasts')).toBeGreaterThan(30)
    expect(await count('spot_scores')).toBeGreaterThan(30)
    // Créneaux de 3 h uniquement.
    const hours = await env.DB.prepare('SELECT DISTINCT time FROM spot_scores').all<{
      time: number
    }>()
    for (const h of hours.results)
      expect([5, 8, 11, 14, 17, 20]).toContain(new Date(h.time).getUTCHours())
    const tides = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM tide_extremes WHERE spot_id='bidart-plage'",
    ).first<{ n: number }>()
    expect(tides!.n).toBeGreaterThan(10)
    const med = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM tide_extremes WHERE spot_id='almanarre'",
    ).first<{ n: number }>()
    expect(med!.n).toBeGreaterThanOrEqual(0)
    const st = await env.DB.prepare(
      'SELECT cursor, last_error FROM ingest_state WHERE id = 1',
    ).first<{ cursor: number; last_error: string | null }>()
    expect(st!.cursor).toBe(3)
    expect(st!.last_error).toBeNull()
  })

  it('les scores sont dans [0, 10] avec 2 à 4 raisons JSON', async () => {
    await runIngest(env, { fetcher: fixtureFetch(), now: NOW, batchSize: 3 })
    const rows = await env.DB.prepare(
      'SELECT score, quality, reasons FROM spot_scores',
    ).all<{ score: number; quality: string; reasons: string }>()
    for (const r of rows.results) {
      expect(r.score).toBeGreaterThanOrEqual(0)
      expect(r.score).toBeLessThanOrEqual(10)
      const reasons = JSON.parse(r.reasons) as unknown[]
      expect(reasons.length).toBeGreaterThanOrEqual(2)
      expect(reasons.length).toBeLessThanOrEqual(4)
    }
  })

  it('est idempotent (mêmes lignes en le rejouant sur le même lot)', async () => {
    await runIngest(env, { fetcher: fixtureFetch(), now: NOW, batchSize: 3 })
    const n = await count('forecasts')
    await env.DB.prepare('UPDATE ingest_state SET cursor = 0').run()
    await runIngest(env, { fetcher: fixtureFetch(), now: NOW, batchSize: 3 })
    expect(await count('forecasts')).toBe(n)
  })

  it('purge les heures passées de plus de 24 h', async () => {
    await env.DB.prepare(
      "INSERT INTO forecasts (spot_id, time, fetched_at) VALUES ('almanarre', ?, 0)",
    )
      .bind(NOW - 48 * 3_600_000)
      .run()
    await runIngest(env, { fetcher: fixtureFetch(), now: NOW, batchSize: 3 })
    const old = await env.DB.prepare('SELECT COUNT(*) AS n FROM forecasts WHERE time < ?')
      .bind(NOW - 24 * 3_600_000)
      .first<{ n: number }>()
    expect(old!.n).toBe(0)
  })

  it('ne plante pas si Open-Meteo est en erreur : anciennes données conservées, erreur notée', async () => {
    await runIngest(env, { fetcher: fixtureFetch(), now: NOW, batchSize: 3 })
    const n = await count('spot_scores')
    await env.DB.prepare('UPDATE ingest_state SET cursor = 0').run()
    const r = await runIngest(env, {
      fetcher: async () => new Response('boom', { status: 500 }),
      now: NOW + 600_000,
      batchSize: 3,
    })
    expect(r.ok).toBe(false)
    expect(await count('spot_scores')).toBe(n)
    const st = await env.DB.prepare(
      'SELECT cursor, last_error FROM ingest_state WHERE id = 1',
    ).first<{ cursor: number; last_error: string }>()
    expect(st!.last_error).toContain('500')
    expect(st!.cursor).toBe(0)
  })

  it('ne plante pas sur un délai dépassé ou une réponse invalide', async () => {
    const timeout = await runIngest(env, {
      fetcher: async () => {
        throw new DOMException('timeout', 'TimeoutError')
      },
      now: NOW,
    })
    expect(timeout.ok).toBe(false)
    const bad = await runIngest(env, {
      fetcher: async () => new Response('{"foo":1}'),
      now: NOW,
    })
    expect(bad.ok).toBe(false)
  })

  it('round-robin : le curseur reboucle sur tous les spots', async () => {
    const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM spots').first<{
      n: number
    }>())!.n
    await env.DB.prepare('UPDATE ingest_state SET cursor = ?')
      .bind(total - 1)
      .run()
    const r = await runIngest(env, { fetcher: fixtureFetch(), now: NOW, batchSize: 3 })
    expect(r.spots).toHaveLength(3)
    expect(r.spots[1]).toBe('almanarre')
    const st = await env.DB.prepare(
      'SELECT cursor FROM ingest_state WHERE id = 1',
    ).first<{ cursor: number }>()
    expect(st!.cursor).toBe(2)
  })

  it('parseSeries accepte un objet (un seul point)', () => {
    const one = parseSeries((marine as unknown[])[0], 1, ['wave_height'])
    expect(one).toHaveLength(1)
    expect(one[0]!.times.length).toBe(192)
  })
})
