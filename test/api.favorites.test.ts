import { beforeAll, describe, expect, it } from 'vitest'
import { call, signUp } from './http'
import { seedReference } from './helpers'

const fav = async (token: string, regionId = 'bretagne') =>
  (await call('GET', `/api/spots?regionId=${regionId}`, { token })).body
    .filter((s: any) => s.favorite)
    .map((s: any) => s.id)

describe('favoris', () => {
  beforeAll(seedReference)

  it('PUT et DELETE sont idempotents ; favorite apparaît dans SpotSummary', async () => {
    const { token } = await signUp()
    expect(await fav(token)).toEqual([])
    expect((await call('PUT', '/api/me/favorites/la-torche', { token })).status).toBe(204)
    expect((await call('PUT', '/api/me/favorites/la-torche', { token })).status).toBe(204)
    expect(await fav(token)).toEqual(['la-torche'])
    const detail = await call('GET', '/api/spots/la-torche', { token })
    expect(detail.body.favorite).toBe(true)
    expect((await call('DELETE', '/api/me/favorites/la-torche', { token })).status).toBe(
      204,
    )
    expect((await call('DELETE', '/api/me/favorites/la-torche', { token })).status).toBe(
      204,
    )
    expect(await fav(token)).toEqual([])
  })

  it('spot inconnu : 404 ; sans jeton : 401', async () => {
    const { token } = await signUp()
    expect((await call('PUT', '/api/me/favorites/inconnu', { token })).status).toBe(404)
    expect((await call('PUT', '/api/me/favorites/la-torche')).status).toBe(401)
    expect((await call('DELETE', '/api/me/favorites/la-torche')).status).toBe(401)
  })

  it('les favoris d’un utilisateur sont invisibles et intouchables pour un autre', async () => {
    const alice = await signUp()
    const bob = await signUp()
    await call('PUT', '/api/me/favorites/la-torche', { token: alice.token })
    expect(await fav(bob.token)).toEqual([])
    // Le DELETE de Bob n'affecte que ses propres favoris (il n'en a pas) : ceux d'Alice restent.
    await call('DELETE', '/api/me/favorites/la-torche', { token: bob.token })
    expect(await fav(alice.token)).toEqual(['la-torche'])
    // Anonyme : jamais de favori
    const anon = await call('GET', '/api/spots?regionId=bretagne')
    expect(anon.body.some((s: any) => s.favorite)).toBe(false)
  })
})
