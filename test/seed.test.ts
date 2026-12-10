import { env } from 'cloudflare:workers'
import { beforeAll, describe, expect, it } from 'vitest'
import { seedRegions, seedSpots } from '../seed'
import { seedReference } from './helpers'

describe('seed', () => {
  beforeAll(seedReference)

  it('insère toutes les régions et tous les spots, non vérifiés', async () => {
    const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM regions').first<{
      n: number
    }>()
    const s = await env.DB.prepare(
      'SELECT COUNT(*) AS n, SUM(verified) AS v FROM spots',
    ).first<{ n: number; v: number }>()
    expect(r?.n).toBe(seedRegions.length)
    expect(s?.n).toBe(seedSpots.length)
    expect(s?.v).toBe(0)
  })

  it('est idempotent et conserve verified', async () => {
    await env.DB.prepare("UPDATE spots SET verified = 1 WHERE id = 'la-torche'").run()
    await seedReference()
    const v = await env.DB.prepare(
      "SELECT verified FROM spots WHERE id = 'la-torche'",
    ).first<{ verified: number }>()
    expect(v?.verified).toBe(1)
  })

  it('a des données cohérentes', () => {
    expect(seedSpots.length).toBeGreaterThanOrEqual(90)
    expect(new Set(seedSpots.map((s) => s.id)).size).toBe(seedSpots.length)
    for (const s of seedSpots) {
      expect(seedRegions.some((r) => r.id === s.regionId)).toBe(true)
      expect(s.facingDeg).toBeGreaterThanOrEqual(0)
      expect(s.facingDeg).toBeLessThan(360)
    }
  })
})
