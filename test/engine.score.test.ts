import { describe, expect, it } from 'vitest'
import {
  exposureFactor,
  qualityOf,
  scoreSpot,
  windModifier,
  windRelation,
  windowDistance,
  type Conditions,
  type SpotGeo,
} from '../src/engine'

// Beach break atlantique orienté plein ouest, marée idéale mi-marée montante.
const west: SpotGeo = {
  facingDeg: 270,
  swellWindowMinDeg: 220,
  swellWindowMaxDeg: 320,
  difficulty: 2,
  beginnerFriendly: true,
  idealTide: 'mid',
  idealTideMove: 'rising',
  tideNegligible: false,
}
const base: Conditions = {
  swellHeight: 1.5,
  swellPeriod: 11,
  swellDirection: 270,
  windSpeed: 12,
  windDirection: 90, // est = offshore pour un spot orienté ouest
  tide: { level: 0.5, move: 'rising' },
}
const score = (o: Partial<Conditions> = {}, spot: SpotGeo = west) =>
  scoreSpot(spot, { ...base, ...o })

describe('score de spot v0', () => {
  it('relation de vent : offshore, side, onshore', () => {
    expect(windRelation(west, 90)).toBe('offshore')
    expect(windRelation(west, 180)).toBe('side')
    expect(windRelation(west, 270)).toBe('onshore')
  })

  it('offshore léger bat onshore fort à houle égale', () => {
    const off = score({ windDirection: 90, windSpeed: 12 })
    const on = score({ windDirection: 270, windSpeed: 35 })
    expect(off.score).toBeGreaterThan(on.score + 3)
    expect(off.windRelation).toBe('offshore')
    expect(on.windRelation).toBe('onshore')
  })

  it('vent faible : peu d’effet quelle que soit la direction', () => {
    expect(windModifier('onshore', 3)).toBeGreaterThanOrEqual(0)
    expect(windModifier('offshore', 3)).toBe(windModifier('onshore', 3))
  })

  it('offshore très fort perd son bonus', () => {
    expect(windModifier('offshore', 60)).toBeLessThan(windModifier('offshore', 15))
  })

  it('houle dans la fenêtre : exposition = 1 et taille effective = hauteur', () => {
    expect(exposureFactor(west, 270)).toBe(1)
    const r = score()
    expect(r.effectiveWaveMin).toBeLessThan(1.5)
    expect(r.effectiveWaveMax).toBeGreaterThan(1.5)
  })

  it('houle hors fenêtre : exposition réduite, puis nulle à l’opposé', () => {
    const f = exposureFactor(west, 350) // 30° hors fenêtre
    expect(f).toBeGreaterThan(0)
    expect(f).toBeLessThan(1)
    expect(exposureFactor(west, 90)).toBe(0)
    const r = score({ swellDirection: 90 })
    expect(r.effectiveWaveMax).toBe(0)
    expect(r.quality).toBe('poor')
    expect(r.reasons.some((x) => !x.positive && x.text.includes('mal orientée'))).toBe(
      true,
    )
  })

  it('fenêtre passant par le nord', () => {
    expect(windowDistance(10, 300, 40)).toBe(0)
    expect(windowDistance(350, 300, 40)).toBe(0)
    expect(windowDistance(100, 300, 40)).toBe(60)
  })

  it('Méditerranée : la marée est ignorée', () => {
    const med: SpotGeo = { ...west, tideNegligible: true }
    const a = score({ tide: { level: 0.5, move: 'rising' } }, med)
    const b = score({ tide: { level: 1, move: 'falling' } }, med)
    expect(a.score).toBe(b.score)
    expect(a.reasons.some((r) => r.text.includes('Marée'))).toBe(false)
  })

  it('marée idéale : bonus par rapport à une marée défavorable', () => {
    const good = score({ tide: { level: 0.5, move: 'rising' }, swellHeight: 1.0 })
    const bad = score({ tide: { level: 1, move: 'falling' }, swellHeight: 1.0 })
    expect(good.score).toBeGreaterThan(bad.score)
    expect(bad.reasons.some((r) => !r.positive && r.text.includes('Marée'))).toBe(true)
  })

  it('une houle longue vaut plus qu’une houle courte de même hauteur', () => {
    expect(score({ swellPeriod: 14 }).score).toBeGreaterThan(
      score({ swellPeriod: 6 }).score,
    )
  })

  it('mer plate : le vent ne sauve pas le score', () => {
    const r = score({ swellHeight: 0.1, windSpeed: 15 })
    expect(r.score).toBeLessThan(3)
    expect(r.quality).toBe('poor')
  })

  it('belles conditions : bon ou très bon, 2 à 4 raisons, majorité positives', () => {
    const r = score()
    expect(['good', 'great']).toContain(r.quality)
    expect(r.reasons.length).toBeGreaterThanOrEqual(2)
    expect(r.reasons.length).toBeLessThanOrEqual(4)
    expect(r.reasons.filter((x) => x.positive).length).toBeGreaterThanOrEqual(2)
    expect(r.reasons.some((x) => x.text.startsWith("Houle d'ouest"))).toBe(true)
  })

  it('onshore fort : raison négative explicite', () => {
    const r = score({ windDirection: 270, windSpeed: 35 })
    expect(r.reasons.some((x) => !x.positive && x.text.includes('onshore fort'))).toBe(
      true,
    )
  })

  it('score borné 0–10 et seuils de qualité', () => {
    const huge = score({ swellHeight: 8 })
    expect(huge.score).toBeLessThanOrEqual(10)
    expect(huge.score).toBeGreaterThanOrEqual(0)
    expect(qualityOf(3.9)).toBe('poor')
    expect(qualityOf(4)).toBe('ok')
    expect(qualityOf(6)).toBe('good')
    expect(qualityOf(8)).toBe('great')
  })
})
