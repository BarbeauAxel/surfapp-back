import { beforeAll, describe, expect, it } from 'vitest'
import { call, signUp } from './http'
import { seedReference } from './helpers'

const fish = {
  name: "Fish 5'10",
  type: 'fish',
  volumeL: 34,
  lengthIn: 70,
  widthIn: 20.5,
  thicknessIn: 2.375,
  fins: 'Twin',
}

describe('planches', () => {
  beforeAll(seedReference)

  it('CRUD : la première planche devient principale', async () => {
    const { token } = await signUp()
    expect((await call('GET', '/api/boards', { token })).body).toEqual([])
    const a = await call('POST', '/api/boards', { token, json: fish })
    expect(a.status).toBe(201)
    expect(a.body).toMatchObject({
      name: "Fish 5'10",
      isMain: true,
      fins: 'Twin',
      volumeL: 34,
    })
    expect(a.body.dimensions).toBe('5\'10" × 20 1/2 × 2 3/8')
    const b = await call('POST', '/api/boards', {
      token,
      json: { name: "Mid 7'2", type: 'mid-length', volumeL: 48 },
    })
    expect(b.body.isMain).toBe(false)
    expect(b.body.dimensions).toBe('')
    const patched = await call('PATCH', `/api/boards/${b.body.id}`, {
      token,
      json: { name: 'Mid renommé', volumeL: 50 },
    })
    expect(patched.body).toMatchObject({
      name: 'Mid renommé',
      volumeL: 50,
      isMain: false,
    })
    const del = await call('DELETE', `/api/boards/${b.body.id}`, { token })
    expect(del.status).toBe(204)
    expect((await call('GET', '/api/boards', { token })).body).toHaveLength(1)
  })

  it('règle de la planche principale : une seule, y compris à la création et à la suppression', async () => {
    const { token } = await signUp()
    const a = (await call('POST', '/api/boards', { token, json: fish })).body
    const b = (await call('POST', '/api/boards', { token, json: { ...fish, name: 'B' } }))
      .body
    const c = (
      await call('POST', '/api/boards', {
        token,
        json: { ...fish, name: 'C', isMain: true },
      })
    ).body
    const mains = async () =>
      (await call('GET', '/api/boards', { token })).body.filter((x: any) => x.isMain)
    expect((await mains()).map((x: any) => x.id)).toEqual([c.id])
    // PATCH isMain: true retire l'ancienne principale
    const p = await call('PATCH', `/api/boards/${a.id}`, {
      token,
      json: { isMain: true },
    })
    expect(p.body.isMain).toBe(true)
    expect((await mains()).map((x: any) => x.id)).toEqual([a.id])
    // la principale est renvoyée en premier
    expect((await call('GET', '/api/boards', { token })).body[0].id).toBe(a.id)
    // impossible de retirer la principale sans en désigner une autre
    expect(
      (await call('PATCH', `/api/boards/${a.id}`, { token, json: { isMain: false } }))
        .status,
    ).toBe(409)
    // supprimer la principale en promeut une autre
    await call('DELETE', `/api/boards/${a.id}`, { token })
    const after = await mains()
    expect(after).toHaveLength(1)
    expect([b.id, c.id]).toContain(after[0].id)
  })

  it('validation : type, volume, nom', async () => {
    const { token } = await signUp()
    for (const json of [
      { ...fish, type: 'canoe' },
      { ...fish, volumeL: 0 },
      { ...fish, name: '' },
      { ...fish, volumeL: 'beaucoup' },
    ]) {
      const r = await call('POST', '/api/boards', { token, json })
      expect(r.status).toBe(400)
    }
  })

  it('accès refusé aux planches d’un autre utilisateur ; planche inconnue : 404', async () => {
    const alice = await signUp()
    const bob = await signUp()
    const board = (await call('POST', '/api/boards', { token: alice.token, json: fish }))
      .body
    const patch = await call('PATCH', `/api/boards/${board.id}`, {
      token: bob.token,
      json: { name: 'volée' },
    })
    expect(patch.status).toBe(403)
    expect(patch.body.error.code).toBe('interdit')
    expect(
      (await call('DELETE', `/api/boards/${board.id}`, { token: bob.token })).status,
    ).toBe(403)
    expect((await call('GET', '/api/boards', { token: bob.token })).body).toEqual([])
    expect((await call('GET', '/api/boards', { token: alice.token })).body[0].name).toBe(
      "Fish 5'10",
    )
    expect(
      (
        await call('PATCH', '/api/boards/inconnue', {
          token: bob.token,
          json: { name: 'x' },
        })
      ).status,
    ).toBe(404)
  })

  it('authentification requise', async () => {
    expect((await call('GET', '/api/boards')).status).toBe(401)
    expect((await call('POST', '/api/boards', { json: fish })).status).toBe(401)
  })
})
