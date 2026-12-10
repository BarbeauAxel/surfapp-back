import { env } from 'cloudflare:workers'
import { beforeAll, describe, expect, it } from 'vitest'
import { AT, seedWithForecasts } from './fixtures'
import { call, uniqueEmail } from './http'

// Parcours complet d'un nouveau surfeur, de la connexion à la suppression du compte.
describe('parcours complet', () => {
  beforeAll(seedWithForecasts)

  it('inscription → onboarding → spots → favori → planche → session → progression → suppression', async () => {
    const email = uniqueEmail('parcours')
    // 1. Connexion par e-mail
    const start = await call('POST', '/api/auth/email/start', {
      json: { email },
      ip: '198.51.100.99',
    })
    const { token, user } = (
      await call('POST', '/api/auth/email/verify', {
        json: { email, code: start.body.devCode },
      })
    ).body
    expect(user.onboarded).toBe(false)

    // 2. Onboarding
    const me = await call('PATCH', '/api/me', {
      token,
      json: {
        firstName: 'Camille',
        level: 'intermediaire',
        age: 28,
        heightCm: 178,
        weightKg: 74,
        surfingSince: '1-3-ans',
        preferences: {
          homeRegionId: 'pays-basque',
          maxDistanceKm: 60,
          notifications: false,
        },
      },
    })
    expect(me.body.onboarded).toBe(true)

    // 3. Spots de ma zone, triés par distance, avec niveau et favori
    const spots = await call(
      'GET',
      `/api/spots?regionId=pays-basque&sort=distance&at=${AT}`,
      { token },
    )
    expect(spots.body[0].distanceKm).toBeLessThanOrEqual(spots.body[1].distanceKm)
    expect(spots.body.find((s: any) => s.id === 'bidart-plage')).toMatchObject({
      aboveLevel: true,
      score: expect.any(Number),
    })
    await call('PUT', '/api/me/favorites/bidart-plage', { token })
    expect(
      (await call('GET', `/api/spots/bidart-plage?at=${AT}`, { token })).body.favorite,
    ).toBe(true)

    // 4. Planches : la première est principale ; classement pour un spot
    const mid = (
      await call('POST', '/api/boards', {
        token,
        json: { name: "Mid 7'2", type: 'mid-length', volumeL: 48 },
      })
    ).body
    expect(mid.isMain).toBe(true)
    const fish = (
      await call('POST', '/api/boards', {
        token,
        json: { name: "Fish 5'10", type: 'fish', volumeL: 34, isMain: true },
      })
    ).body
    const boards = (await call('GET', '/api/boards', { token })).body
    expect(boards.map((b: any) => [b.name, b.isMain])).toEqual([
      ["Fish 5'10", true],
      ["Mid 7'2", false],
    ])
    const ranking = await call('GET', `/api/spots/bidart-plage/board-ranking?at=${AT}`, {
      token,
    })
    expect(ranking.body.items.map((i: any) => i.boardId).sort()).toEqual(
      [fish.id, mid.id].sort(),
    )

    // 5. Session → XP → progression
    const s = await call('POST', '/api/sessions', {
      token,
      json: {
        spotId: 'les-dunes',
        boardId: mid.id,
        startedAt: new Date(Date.now() - 3_600_000).toISOString(),
        durationMin: 75,
        rating: 5,
      },
    })
    expect(s.status).toBe(201)
    expect(s.body.xpAwarded).toBeGreaterThan(40)
    const progress = (await call('GET', '/api/progress', { token })).body
    expect(progress.xp).toBe(s.body.xpAwarded)
    expect(progress.streakWeeks).toBe(1)

    // 6. Déconnexion puis reconnexion : mêmes données
    await env.DB.prepare('DELETE FROM rate_limits').run()
    await call('POST', '/api/auth/logout', { token })
    const start2 = await call('POST', '/api/auth/email/start', {
      json: { email },
      ip: '198.51.100.98',
    })
    const again = await call('POST', '/api/auth/email/verify', {
      json: { email, code: start2.body.devCode },
    })
    expect(again.body.user.id).toBe(user.id)
    expect(again.body.user.streakWeeks).toBe(1)

    // 7. Suppression du compte : plus rien
    expect((await call('DELETE', '/api/me', { token: again.body.token })).status).toBe(
      204,
    )
    for (const t of [
      'boards',
      'favorites',
      'surf_sessions',
      'sessions',
      'auth_identities',
    ])
      expect(
        (
          await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`)
            .bind(user.id)
            .first<any>()
        ).n,
      ).toBe(0)
  })
})
