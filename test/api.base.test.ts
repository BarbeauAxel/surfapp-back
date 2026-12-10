import { env } from 'cloudflare:workers'
import { beforeAll, describe, expect, it } from 'vitest'
import { app } from '../src/server'
import { call } from './http'
import { seedReference } from './helpers'

const get = (path: string, init?: RequestInit) => app.request(path, init, env)

describe('socle API', () => {
  beforeAll(seedReference)

  it('GET /api/health : état, attribution Open-Meteo', async () => {
    const res = await get('/api/health')
    expect(res.status).toBe(200)
    const body = (await res.json()) as any
    expect(body.status).toBe('ok')
    expect(body.attribution.license).toBe('CC BY 4.0')
    expect(body.attribution.url).toContain('open-meteo.com')
    expect(body.spotCount).toBeGreaterThan(90)
    expect(body.forecastsUpdatedAt).toBeNull()
  })

  it('GET /api/regions : 8 régions avec spotCount', async () => {
    const body = (await (await get('/api/regions')).json()) as any[]
    expect(body).toHaveLength(8)
    expect(body.reduce((n, r) => n + r.spotCount, 0)).toBeGreaterThan(90)
    expect(body.find((r) => r.id === 'bretagne')).toMatchObject({
      facade: 'atlantique',
      latitude: 47.99,
    })
  })

  it('GET /api/regions/nearest : Nantes → Pays de la Loire, position invalide → 400', async () => {
    const ok = (await (
      await get('/api/regions/nearest?lat=47.22&lon=-1.55')
    ).json()) as any
    expect(ok.id).toBe('pays-de-la-loire')
    const biarritz = (await (
      await get('/api/regions/nearest?lat=43.48&lon=-1.56')
    ).json()) as any
    expect(biarritz.id).toBe('pays-basque')
    const bad = await get('/api/regions/nearest?lat=abc&lon=1')
    expect(bad.status).toBe(400)
    expect(((await bad.json()) as any).error.code).toBe('validation')
  })

  it('erreurs uniformes : 404 route inconnue', async () => {
    const res = await get('/api/nope')
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({
      error: { code: 'introuvable', message: 'Route introuvable.' },
    })
  })

  it('CORS : origine autorisée acceptée, autre refusée', async () => {
    const ok = await get('/api/health', {
      headers: { Origin: 'https://surfapp-front.pages.dev' },
    })
    expect(ok.headers.get('access-control-allow-origin')).toBe(
      'https://surfapp-front.pages.dev',
    )
    const local = await get('/api/health', {
      headers: { Origin: 'http://localhost:5173' },
    })
    expect(local.headers.get('access-control-allow-origin')).toBe('http://localhost:5173')
    const ko = await get('/api/health', { headers: { Origin: 'https://evil.example' } })
    expect(ko.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('en-têtes de sécurité de base', async () => {
    const res = await get('/api/health')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('x-frame-options')).toBeTruthy()
  })

  it('corps trop volumineux : 413', async () => {
    const res = await get('/api/regions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': '999999' },
      body: 'x'.repeat(40_000),
    })
    expect(res.status).toBe(413)
  })

  it('OpenAPI : document exposé avec les routes déclarées', async () => {
    const doc = (await (await get('/api/openapi.json')).json()) as any
    expect(doc.openapi).toMatch(/^3\./)
    expect(doc.paths['/api/regions']).toBeDefined()
    expect(doc.components.securitySchemes.bearerAuth.scheme).toBe('bearer')
  })
})

describe('route d’exploitation /api/admin/ingest', () => {
  it('404 tant que ADMIN_TOKEN n’est pas défini, 401 si mauvais jeton, absente d’OpenAPI', async () => {
    const off = await call('POST', '/api/admin/ingest')
    expect(off.status).toBe(404)
    const bad = await call('POST', '/api/admin/ingest', {
      env: { ADMIN_TOKEN: 'secret-test' },
      headers: { 'X-Admin-Token': 'autre' },
    })
    expect(bad.status).toBe(401)
    const doc = (await (await get('/api/openapi.json')).json()) as any
    expect(Object.keys(doc.paths).some((p) => p.includes('admin'))).toBe(false)
  })
})
