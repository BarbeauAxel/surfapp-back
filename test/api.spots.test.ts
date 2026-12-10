import { env } from 'cloudflare:workers'
import { beforeAll, describe, expect, it } from 'vitest'
import { app } from '../src/server'
import { AT, SCORED, seedWithForecasts } from './fixtures'

const get = async (path: string) => {
  const res = await app.request(path, undefined, env)
  return { res, body: (await res.json()) as any }
}

describe('GET /api/spots', () => {
  beforeAll(seedWithForecasts)

  it('renvoie tous les spots, ceux sans prévision ont un score nul et passent après', async () => {
    const { body } = await get(`/api/spots?at=${AT}`)
    expect(body.length).toBeGreaterThan(90)
    const scored = body.filter((s: any) => s.score !== null)
    expect(scored.map((s: any) => s.id).sort()).toEqual(SCORED)
    expect(body.slice(0, 3).every((s: any) => s.score !== null)).toBe(true)
    for (let i = 1; i < 3; i++)
      expect(body[i - 1].score).toBeGreaterThanOrEqual(body[i].score)
    const s = scored[0]
    expect(s.score).toBeGreaterThanOrEqual(0)
    expect(s.score).toBeLessThanOrEqual(10)
    expect(['poor', 'ok', 'good', 'great']).toContain(s.quality)
    expect(s.waveMin).toBeLessThanOrEqual(s.waveMax)
    expect(['offshore', 'side', 'onshore']).toContain(s.wind)
    expect(s.favorite).toBe(false)
    expect(s.distanceKm).toBeNull()
  })

  it('filtre par région', async () => {
    const { body } = await get('/api/spots?regionId=pays-basque')
    expect(body.length).toBeGreaterThan(5)
    expect(body.every((s: any) => s.regionId === 'pays-basque')).toBe(true)
    expect((await get('/api/spots?regionId=inconnue')).body).toEqual([])
  })

  it('recherche sans casse ni accents, sur le nom et la commune', async () => {
    const a = await get('/api/spots?query=etretat')
    expect(a.body.map((s: any) => s.id)).toContain('etretat')
    const b = await get('/api/spots?query=' + encodeURIComponent('BRÉTIGNOLLES'))
    expect(b.body.length).toBeGreaterThanOrEqual(2)
    expect(b.body.every((s: any) => s.town.includes('Brétignolles'))).toBe(true)
    const c = await get('/api/spots?query=hossegor')
    expect(c.body.map((s: any) => s.id)).toContain('la-graviere')
  })

  it('tri par distance depuis lat/lon, en km', async () => {
    const { body } = await get('/api/spots?sort=distance&lat=43.48&lon=-1.56')
    expect(body[0].distanceKm).toBeLessThan(5)
    for (let i = 1; i < body.length; i++)
      expect(body[i].distanceKm).toBeGreaterThanOrEqual(body[i - 1].distanceKm)
    const med = body.find((s: any) => s.id === 'almanarre')
    expect(med.distanceKm).toBeGreaterThan(600)
  })

  it('niveau en paramètre : aboveLevel pour un débutant sur un spot non débutant', async () => {
    const { body } = await get('/api/spots?level=debutant&regionId=landes')
    const graviere = body.find((s: any) => s.id === 'la-graviere')
    expect(graviere.aboveLevel).toBe(true)
    const prevent = body.find((s: any) => s.id === 'le-prevent')
    expect(prevent.aboveLevel).toBe(false)
    const none = (await get('/api/spots?regionId=landes')).body
    expect(none.every((s: any) => s.aboveLevel === false)).toBe(true)
  })

  it('paramètres invalides : 400 uniforme', async () => {
    const { res, body } = await get('/api/spots?sort=hasard')
    expect(res.status).toBe(400)
    expect(body.error.code).toBe('validation')
    expect((await get('/api/spots?at=hier')).res.status).toBe(400)
  })

  it('jeton invalide : 401', async () => {
    const res = await app.request(
      '/api/spots',
      { headers: { Authorization: 'Bearer abcdefghijklmnopqrstuvwxyz' } },
      env,
    )
    expect(res.status).toBe(401)
  })
})

describe('GET /api/spots/{id}', () => {
  beforeAll(seedWithForecasts)

  it('404 si le spot est inconnu', async () => {
    const { res, body } = await get('/api/spots/nexiste-pas')
    expect(res.status).toBe(404)
    expect(body.error.code).toBe('introuvable')
  })

  it('détail complet pour un spot atlantique avec marée', async () => {
    const { res, body } = await get(`/api/spots/bidart-plage?at=${AT}`)
    expect(res.status).toBe(200)
    expect(body).toMatchObject({ id: 'bidart-plage', breakType: 'Beach break' })
    expect(body.reasons.length).toBeGreaterThanOrEqual(2)
    expect(body.reasons.length).toBeLessThanOrEqual(4)
    expect(body.swellHeight).toBeGreaterThan(0)
    expect(body.swellPeriod).toBeGreaterThan(0)
    expect(body.swellDirection).toMatch(/^[A-Z]/)
    expect(body.windSpeed).not.toBeNull()
    expect(body.waterTemp).toBeGreaterThan(5)
    expect(body.wetsuit).toContain('Combi')
    expect(body.forecast.length).toBeGreaterThanOrEqual(5)
    expect(body.forecast[0].label).toBe('Auj.')
    expect(body.forecast[0].slots[0]).toMatchObject({
      hour: expect.stringMatching(/^\d+h$/),
    })
    expect(body.tide.negligible).toBe(false)
    expect(body.tide.extremes.length).toBeGreaterThanOrEqual(3)
    expect(body.tide.lowTime).toMatch(/^\d\d:\d\d$/)
    expect(body.tide.coefficient).toBeNull()
    expect(body.tide.idealWindow).toBe('mi-marée')
    expect(body.forecastAt).toBe('2026-12-10T11:00:00.000Z')
    // Sans profil : conseil de location
    expect(body.bestBoard.boardId).toBe('rental')
  })

  it('Méditerranée : marée négligeable, pas de fenêtre', async () => {
    const { body } = await get(`/api/spots/almanarre?at=${AT}`)
    expect(body.tide).toMatchObject({
      negligible: true,
      idealStart: '',
      idealEnd: '',
      extremes: [],
    })
  })

  it('spot sans prévision : détail valide avec valeurs nulles', async () => {
    const { res, body } = await get('/api/spots/la-torche')
    expect(res.status).toBe(200)
    expect(body.score).toBeNull()
    expect(body.forecast).toEqual([])
    expect(body.forecastAt).toBeNull()
  })
})
