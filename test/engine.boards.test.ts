import { describe, expect, it } from 'vitest'
import {
  findTideExtremes,
  idealTideWindow,
  isAboveLevel,
  pickBestChoice,
  rankBoards,
  rentalAdvice,
  tideStateAt,
  volumeFit,
  type BoardInput,
  type SkillLevel,
  type SpotGeo,
  type WaveContext,
} from '../src/engine'

const quiver = (weight: number, level: SkillLevel): BoardInput[] => {
  const v = (m: number) =>
    Math.round(
      weight *
        [0, 1.0, 0.55, 0.42, 0.37][
          ['', 'debutant', 'intermediaire', 'confirme', 'expert'].indexOf(level)
        ]! *
        m,
    )
  return [
    { id: 'foam', name: 'Mousse 8’0', type: 'mousse', volumeL: v(1.15) },
    { id: 'long', name: 'Longboard 9’0', type: 'longboard', volumeL: v(1.7) },
    { id: 'mid', name: 'Mid-length 7’2', type: 'mid-length', volumeL: v(1.25) },
    { id: 'fish', name: 'Fish 5’10', type: 'fish', volumeL: v(1.1) },
    { id: 'short', name: 'Shortboard 6’0', type: 'shortboard', volumeL: v(1) },
    { id: 'gun', name: 'Gun 7’6', type: 'gun', volumeL: v(1) },
  ]
}
const waves = (min: number, max: number, period = 10, above = false): WaveContext => ({
  waveMin: min,
  waveMax: max,
  swellPeriod: period,
  aboveLevel: above,
})
const top = (level: SkillLevel, ctx: WaveContext, w = 75) =>
  rankBoards(quiver(w, level), ctx, { level, weightKg: w })

const spot = (
  difficulty: number,
  beginnerFriendly: boolean,
): Pick<SpotGeo, 'difficulty' | 'beginnerFriendly'> => ({
  difficulty,
  beginnerFriendly,
})

describe('adaptation au niveau', () => {
  it('débutant : spot non marqué débutant ou vagues > 1 m = au-dessus du niveau', () => {
    expect(isAboveLevel('debutant', spot(2, false), 0.6)).toBe(true)
    expect(isAboveLevel('debutant', spot(2, true), 0.6)).toBe(false)
    expect(isAboveLevel('debutant', spot(1, true), 1.6)).toBe(true)
  })
  it('intermédiaire : difficulté 3 ou vagues > 1,8 m = au-dessus', () => {
    expect(isAboveLevel('intermediaire', spot(3, false), 1)).toBe(true)
    expect(isAboveLevel('intermediaire', spot(2, true), 2.2)).toBe(true)
    expect(isAboveLevel('intermediaire', spot(2, true), 1.4)).toBe(false)
  })
  it('expert : jamais au-dessus', () => {
    expect(isAboveLevel('expert', spot(4, false), 5)).toBe(false)
  })
  it('meilleur choix : exclut au-dessus du niveau et hors distance', () => {
    const best = pickBestChoice(
      [
        { id: 'a', score: 9, aboveLevel: true, distanceKm: 10 },
        { id: 'b', score: 8, aboveLevel: false, distanceKm: 300 },
        { id: 'c', score: 6, aboveLevel: false, distanceKm: 40 },
        { id: 'd', score: 5, aboveLevel: false, distanceKm: 5 },
      ],
      100,
    )
    expect(best?.id).toBe('c')
    expect(
      pickBestChoice([{ id: 'a', score: 9, aboveLevel: true, distanceKm: 1 }], 100),
    ).toBeNull()
  })
})

describe('recommandation de planche v0', () => {
  it('débutant, petites vagues : mousse ou longboard en tête', () => {
    expect(['foam', 'long']).toContain(top('debutant', waves(0.5, 0.8), 70)[0]!.boardId)
  })
  it('débutant sur grosse houle : jamais recommandé (≤ 30 %)', () => {
    const r = top('debutant', waves(2.0, 3.0, 13, true), 70)
    expect(Math.max(...r.map((x) => x.matchPct))).toBeLessThanOrEqual(30)
  })
  it('intermédiaire, vagues moyennes : mid-length ou fish en tête', () => {
    expect(['mid', 'fish', 'long']).toContain(
      top('intermediaire', waves(0.8, 1.2, 9))[0]!.boardId,
    )
  })
  it('confirmé, vagues creuses de 1,5–2 m : shortboard en tête', () => {
    expect(top('confirme', waves(1.5, 2.0, 12))[0]!.boardId).toBe('short')
  })
  it('expert, grosses vagues : shortboard ou gun, jamais la mousse', () => {
    const r = top('expert', waves(3.5, 4.5, 15))
    expect(['short', 'gun']).toContain(r[0]!.boardId)
    expect(r.find((x) => x.boardId === 'foam')!.matchPct).toBeLessThan(30)
  })
  it('classement trié par pourcentage décroissant, explication non vide', () => {
    const r = top('confirme', waves(1, 1.4))
    for (let i = 1; i < r.length; i++)
      expect(r[i - 1]!.matchPct).toBeGreaterThanOrEqual(r[i]!.matchPct)
    expect(r.every((x) => x.why.length > 10)).toBe(true)
  })
  it('un shortboard est plafonné pour un débutant même par petit temps', () => {
    const r = top('debutant', waves(1, 1.4), 70)
    expect(r.find((x) => x.boardId === 'short')!.matchPct).toBeLessThanOrEqual(35)
  })
  it('volume : tolérance de ±10 %, nul à ±40 %', () => {
    expect(volumeFit(33, 30)).toBe(1)
    expect(volumeFit(42, 30)).toBeLessThanOrEqual(0.01)
    expect(volumeFit(36, 30)).toBeGreaterThan(0)
    expect(volumeFit(36, 30)).toBeLessThan(1)
  })
  it('sans planche : conseille un type et un volume à louer', () => {
    const r = rentalAdvice(waves(0.5, 0.8), { level: 'debutant', weightKg: 70 })
    expect(['mousse', 'longboard']).toContain(r.type)
    expect(r.volumeL % 5).toBe(0)
    expect(r.volumeL).toBeGreaterThanOrEqual(70)
  })
})

describe('marées', () => {
  // Marée semi-diurne synthétique, période 12,4 h, amplitude 2 m.
  const H = 3_600_000
  const t0 = Date.UTC(2026, 11, 10)
  const series = Array.from({ length: 72 }, (_, i) => ({
    time: t0 + i * H,
    level: 2 * Math.cos((2 * Math.PI * i) / 12.4),
  }))
  const ext = findTideExtremes(series)

  it('détecte les extrema alternés, espacés d’environ 6,2 h', () => {
    expect(ext.length).toBeGreaterThanOrEqual(8)
    for (let i = 1; i < ext.length; i++) {
      expect(ext[i]!.type).not.toBe(ext[i - 1]!.type)
      expect((ext[i]!.time - ext[i - 1]!.time) / H).toBeCloseTo(6.2, 0)
    }
    expect(Math.max(...ext.map((e) => e.height))).toBeCloseTo(2, 1)
  })
  it('état de marée : niveau relatif et sens', () => {
    const low = ext.find((e) => e.type === 'low')!
    const next = ext.find((e) => e.time > low.time)!
    const mid = tideStateAt(ext, (low.time + next.time) / 2)!
    expect(mid.move).toBe('rising')
    expect(mid.level).toBeCloseTo(0.5, 1)
    expect(tideStateAt(ext, t0 - H)).toBeNull()
  })
  it('fenêtre idéale : mi-marée montante', () => {
    const geo: SpotGeo = {
      facingDeg: 270,
      swellWindowMinDeg: 220,
      swellWindowMaxDeg: 320,
      difficulty: 2,
      beginnerFriendly: true,
      idealTide: 'mid',
      idealTideMove: 'rising',
      tideNegligible: false,
    }
    const hours = Array.from({ length: 24 }, (_, i) => t0 + (i + 12) * H)
    const w = idealTideWindow(geo, ext, hours)
    expect(w).not.toBeNull()
    expect(w!.end).toBeGreaterThan(w!.start)
    const mid = tideStateAt(ext, (w!.start + w!.end) / 2)!
    expect(mid.move).toBe('rising')
    expect(idealTideWindow({ ...geo, tideNegligible: true }, ext, hours)).toBeNull()
  })
})
