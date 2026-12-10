import { env } from 'cloudflare:workers'
import { beforeAll, describe, expect, it } from 'vitest'
import { AT, seedWithForecasts } from './fixtures'
import { call, signUp } from './http'

const slot = (iso: string) => Date.parse(iso)

async function putScore(
  spotId: string,
  iso: string,
  score: number,
  min = 0.8,
  max = 1.0,
) {
  await env.DB.prepare(
    `INSERT OR REPLACE INTO spot_scores (spot_id, time, score, quality, effective_wave_min, effective_wave_max, wind_relation, reasons, computed_at)
     VALUES (?, ?, ?, 'good', ?, ?, 'offshore', '[]', 0)`,
  )
    .bind(spotId, slot(iso), score, min, max)
    .run()
}

async function profile(level: string, region: string, weightKg = 70) {
  const u = await signUp()
  await call('PATCH', '/api/me', {
    token: u.token,
    json: {
      level,
      age: 30,
      heightCm: 175,
      weightKg,
      preferences: { homeRegionId: region },
    },
  })
  return u
}

describe('meilleur choix', () => {
  beforeAll(async () => {
    await seedWithForecasts()
    for (const t of ['2026-12-10T11:00:00Z', '2026-12-10T14:00:00Z']) {
      await putScore('la-sauzaie', t, 9.5) // difficulté 3 : au-dessus d'un intermédiaire
      await putScore('sauveterre', t, 6.5)
      await putScore('l-aubraie', t, 7.2)
      await putScore('la-barre', t, 9.9, 1.0, 1.4) // Pays basque, loin de la Vendée
    }
  })

  it('exige un jeton', async () => {
    expect((await call('GET', `/api/spots/best-choice?at=${AT}`)).status).toBe(401)
  })

  it('intermédiaire en Vendée : meilleur score parmi les spots à son niveau et à portée', async () => {
    const { token } = await profile('intermediaire', 'pays-de-la-loire')
    const r = await call('GET', `/api/spots/best-choice?at=${AT}`, { token })
    expect(r.status).toBe(200)
    expect(r.body.spot.id).toBe('l-aubraie') // pas la Sauzaie (au-dessus), pas La Barre (trop loin)
    expect(r.body.spot.aboveLevel).toBe(false)
    expect(r.body.spot.distanceKm).toBeLessThan(100)
    expect(['rising', 'falling', 'high', 'low']).toContain(r.body.tideState)
    expect(r.body.boardName).toContain('à louer') // pas encore de planche
  })

  it('confirmé : la Sauzaie devient possible', async () => {
    const { token } = await profile('confirme', 'pays-de-la-loire')
    expect(
      (await call('GET', `/api/spots/best-choice?at=${AT}`, { token })).body.spot.id,
    ).toBe('la-sauzaie')
  })

  it('la distance maximale restreint le choix', async () => {
    const { token } = await profile('expert', 'pays-de-la-loire')
    expect(
      (await call('GET', `/api/spots/best-choice?at=${AT}`, { token })).body.spot.id,
    ).toBe('la-sauzaie')
    await call('PATCH', '/api/me', {
      token,
      json: { preferences: { homeRegionId: 'pays-basque', maxDistanceKm: 300 } },
    })
    expect(
      (await call('GET', `/api/spots/best-choice?at=${AT}`, { token })).body.spot.id,
    ).toBe('la-barre')
  })

  it('débutant sur spots non adaptés : jamais de recommandation (404)', async () => {
    const { token } = await profile('debutant', 'pays-basque')
    const r = await call('GET', `/api/spots/best-choice?at=${AT}`, { token })
    expect(r.status).toBe(404)
    expect(r.body.error.message).toContain('niveau')
  })

  it('utilise la planche de l’utilisateur quand il en a une', async () => {
    const { token } = await profile('intermediaire', 'pays-de-la-loire', 75)
    await call('POST', '/api/boards', {
      token,
      json: { name: "Mid 7'2", type: 'mid-length', volumeL: 52 },
    })
    const r = await call('GET', `/api/spots/best-choice?at=${AT}`, { token })
    expect(r.body.boardName).toBe("Mid 7'2")
    expect(r.body.boardHint).toMatch(/52 L · \d+ %/)
  })

  it('la nuit : retombe sur le prochain créneau de jour', async () => {
    const { token } = await profile('intermediaire', 'pays-de-la-loire')
    const r = await call('GET', '/api/spots/best-choice?at=2026-12-10T22:00:00Z', {
      token,
    })
    expect(r.status).toBe(404)
  })
})

describe('classement des planches', () => {
  beforeAll(seedWithForecasts)

  it('classe les planches de l’utilisateur pour les conditions du spot', async () => {
    const { token } = await profile('intermediaire', 'pays-basque', 75)
    for (const b of [
      { name: 'Mousse 8’0', type: 'mousse', volumeL: 56 },
      { name: 'Fish 5’10', type: 'fish', volumeL: 36 },
      { name: 'Shortboard 6’0', type: 'shortboard', volumeL: 30 },
    ])
      await call('POST', '/api/boards', { token, json: b })
    const r = await call('GET', `/api/spots/bidart-plage/board-ranking?at=${AT}`, {
      token,
    })
    expect(r.status).toBe(200)
    expect(r.body.context).toMatchObject({ spotName: 'Plage centrale de Bidart' })
    expect(r.body.context.periodLabel).toMatch(/^Aujourd'hui · \d+h–\d+h$/)
    expect(r.body.items).toHaveLength(3)
    const pcts = r.body.items.map((i: any) => i.matchPct)
    expect([...pcts].sort((a, b) => b - a)).toEqual(pcts)
    expect(r.body.items[0].why.length).toBeGreaterThan(20)
  })

  it('sans planche : conseil de location', async () => {
    const { token } = await profile('debutant', 'pays-basque', 70)
    const r = await call('GET', `/api/spots/bidart-plage/board-ranking?at=${AT}`, {
      token,
    })
    expect(r.body.items).toHaveLength(1)
    expect(r.body.items[0].boardId).toBe('rental')
  })

  it('spot inconnu : 404 ; spot sans prévision : 404 ; sans jeton : 401', async () => {
    const { token } = await profile('debutant', 'pays-basque')
    expect(
      (await call('GET', `/api/spots/nexiste-pas/board-ranking?at=${AT}`, { token }))
        .status,
    ).toBe(404)
    expect(
      (await call('GET', `/api/spots/la-torche/board-ranking?at=${AT}`, { token }))
        .status,
    ).toBe(404)
    expect(
      (await call('GET', `/api/spots/bidart-plage/board-ranking?at=${AT}`)).status,
    ).toBe(401)
  })
})
