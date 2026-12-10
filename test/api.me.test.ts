import { env } from 'cloudflare:workers'
import { beforeAll, describe, expect, it } from 'vitest'
import { call, signUp } from './http'
import { seedReference } from './helpers'

describe('profil /api/me', () => {
  beforeAll(seedReference)

  it('PATCH : profil, niveau, zone et préférences ; lieu de référence = centre de la région', async () => {
    const { token } = await signUp()
    const r = await call('PATCH', '/api/me', {
      token,
      json: {
        firstName: 'Camille',
        level: 'intermediaire',
        age: 28,
        heightCm: 178,
        weightKg: 74,
        surfingSince: '1-3-ans',
        preferences: {
          homeRegionId: 'pays-de-la-loire',
          maxDistanceKm: 80,
          notifications: true,
        },
      },
    })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({
      firstName: 'Camille',
      level: 'intermediaire',
      age: 28,
      heightCm: 178,
      weightKg: 74,
      surfingSince: '1-3-ans',
      onboarded: true,
      preferences: {
        homeRegionId: 'pays-de-la-loire',
        maxDistanceKm: 80,
        notifications: true,
        homeLatitude: 46.5,
        homeLongitude: -1.79,
      },
    })
    const me = await call('GET', '/api/me', { token })
    expect(me.body.firstName).toBe('Camille')
  })

  it('PATCH partiel : les autres champs sont conservés', async () => {
    const { token } = await signUp()
    await call('PATCH', '/api/me', { token, json: { weightKg: 70, level: 'confirme' } })
    const r = await call('PATCH', '/api/me', { token, json: { heightCm: 180 } })
    expect(r.body).toMatchObject({ weightKg: 70, heightCm: 180, level: 'confirme' })
  })

  it('PATCH : position précise et région inconnue', async () => {
    const { token } = await signUp()
    const ok = await call('PATCH', '/api/me', {
      token,
      json: {
        preferences: {
          homeRegionId: 'bretagne',
          homeLatitude: 48.39,
          homeLongitude: -4.49,
          homeLabel: 'Brest',
        },
      },
    })
    expect(ok.body.preferences).toMatchObject({ homeLatitude: 48.39, homeLabel: 'Brest' })
    const bad = await call('PATCH', '/api/me', {
      token,
      json: { preferences: { homeRegionId: 'atlantide' } },
    })
    expect(bad.status).toBe(400)
    expect(bad.body.error.code).toBe('region_inconnue')
    const half = await call('PATCH', '/api/me', {
      token,
      json: { preferences: { homeLatitude: 48 } },
    })
    expect(half.status).toBe(400)
  })

  it('PATCH : validation des bornes', async () => {
    const { token } = await signUp()
    for (const json of [
      { age: 3 },
      { heightCm: 20 },
      { weightKg: 500 },
      { level: 'dieu' },
      { preferences: { maxDistanceKm: -1 } },
    ]) {
      const r = await call('PATCH', '/api/me', { token, json })
      expect(r.status).toBe(400)
      expect(r.body.error.message).toContain('Données invalides')
    }
  })

  it('le lieu de référence personnalise distanceKm et aboveLevel sur /api/spots', async () => {
    const { token } = await signUp()
    await call('PATCH', '/api/me', {
      token,
      json: { level: 'debutant', preferences: { homeRegionId: 'landes' } },
    })
    const spots = await call('GET', '/api/spots?regionId=landes', { token })
    const g = spots.body.find((s: any) => s.id === 'la-graviere')
    expect(g.distanceKm).toBeLessThan(5)
    expect(g.aboveLevel).toBe(true)
  })

  it('DELETE : supprime le compte et toutes ses données (RGPD)', async () => {
    const { token, user, email } = await signUp()
    await call('PATCH', '/api/me', {
      token,
      json: { weightKg: 70, level: 'intermediaire' },
    })
    await call('POST', '/api/boards', {
      token,
      json: { name: 'Fish', type: 'fish', volumeL: 32 },
    })
    await call('PUT', '/api/me/favorites/la-torche', { token })
    await call('POST', '/api/sessions', {
      token,
      json: { spotId: 'la-torche', durationMin: 60 },
    })
    expect((await call('DELETE', '/api/me', { token })).status).toBe(204)
    expect((await call('GET', '/api/me', { token })).status).toBe(401)
    for (const t of [
      'users',
      'auth_identities',
      'sessions',
      'boards',
      'favorites',
      'surf_sessions',
      'user_quests',
      'user_badges',
      'login_tickets',
    ]) {
      const col = t === 'users' ? 'id' : 'user_id'
      const n = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE ${col} = ?`)
        .bind(user.id)
        .first<any>()
      expect(n.n, t).toBe(0)
    }
    const ch = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM email_challenges WHERE email = ?',
    )
      .bind(email)
      .first<any>()
    expect(ch.n).toBe(0)
  })
})
