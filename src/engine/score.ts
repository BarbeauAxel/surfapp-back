import { angleDiff } from '../lib/geo'
import { SCORE_CONFIG as C } from './config'
import { deCompass, fr, round1 } from './format'
import type {
  Conditions,
  Quality,
  Reason,
  ScoreResult,
  SpotGeo,
  WindRelation,
} from './types'

/** Interpolation linéaire sur une courbe de points triés ; plateau aux extrémités. */
export function interpolate(curve: [number, number][], x: number): number {
  const first = curve[0]!
  const last = curve[curve.length - 1]!
  if (x <= first[0]) return first[1]
  if (x >= last[0]) return last[1]
  for (let i = 1; i < curve.length; i++) {
    const [x1, y1] = curve[i]!
    const [x0, y0] = curve[i - 1]!
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
  }
  return last[1]
}

/** Écart (°) entre une direction et une fenêtre [min, max] ; 0 si dedans. min > max = passe par le nord. */
export function windowDistance(dir: number, min: number, max: number): number {
  const d = ((dir % 360) + 360) % 360
  const inside = min <= max ? d >= min && d <= max : d >= min || d <= max
  if (inside) return 0
  return Math.min(angleDiff(d, min), angleDiff(d, max))
}

/** Facteur d'exposition 0–1 : 1 dans la fenêtre, décroissance linéaire, 0 à l'opposé. */
export function exposureFactor(spot: SpotGeo, swellDirection: number): number {
  const dist = windowDistance(
    swellDirection,
    spot.swellWindowMinDeg,
    spot.swellWindowMaxDeg,
  )
  return Math.max(0, 1 - dist / C.exposureFalloffDeg)
}

/** Relation du vent à la plage. Le vent vient de `windDirection` ; la plage fait face à `facingDeg`. */
export function windRelation(spot: SpotGeo, windDirection: number): WindRelation {
  const delta = angleDiff(windDirection, spot.facingDeg)
  if (delta >= C.wind.offshoreMinDelta) return 'offshore'
  if (delta <= C.wind.onshoreMaxDelta) return 'onshore'
  return 'side'
}

/** Bonus ou pénalité (points de score) du vent. */
export function windModifier(rel: WindRelation, speedKmh: number): number {
  const w = C.wind
  if (speedKmh < w.lightKmh) return w.lightBonus
  if (rel === 'offshore') {
    if (speedKmh <= w.offshoreStrongKmh) return w.offshoreBonus
    const t = Math.min(
      1,
      (speedKmh - w.offshoreStrongKmh) / (w.offshoreVeryStrongKmh - w.offshoreStrongKmh),
    )
    return w.offshoreBonus + t * (w.offshoreVeryStrongPenalty - w.offshoreBonus)
  }
  if (rel === 'side')
    return -Math.min(
      w.sidePenaltyMax,
      w.sidePenaltyBase + (speedKmh - w.lightKmh) * w.sidePenaltyPerKmh,
    )
  return -Math.min(w.onshorePenaltyMax, speedKmh * w.onshorePenaltyPerKmh)
}

/** Bonus ou pénalité de marée (0 si négligeable ou inconnue). */
export function tideModifier(spot: SpotGeo, tide: Conditions['tide']): number {
  if (spot.tideNegligible || !tide || spot.idealTide === 'all') return 0
  const t = C.tide
  const delta = Math.abs(tide.level - (t.targetLevel[spot.idealTide] ?? 0.5))
  let m = delta <= t.goodDelta ? t.goodBonus : delta <= t.okDelta ? 0 : t.badPenalty
  if (spot.idealTideMove !== 'any')
    m += tide.move === spot.idealTideMove ? t.moveBonus : t.movePenalty
  return m
}

export function qualityOf(score: number): Quality {
  const q = C.qualityThresholds
  return score >= q.great
    ? 'great'
    : score >= q.good
      ? 'good'
      : score >= q.ok
        ? 'ok'
        : 'poor'
}

const tideLevelLabel = (l: number) =>
  l < 0.33 ? 'basse' : l < 0.67 ? 'mi-marée' : 'haute'
const tideIdealLabel = {
  low: 'basse',
  mid: 'mi-marée',
  high: 'haute',
  all: 'toutes marées',
}

/** Score 0–10 d'un spot pour des conditions données, avec taille effective et raisons. */
export function scoreSpot(spot: SpotGeo, c: Conditions): ScoreResult {
  const exposure = exposureFactor(spot, c.swellDirection)
  const effective = c.swellHeight * exposure
  const spread = C.waveRangeSpread
  const effectiveWaveMin = round1(effective * (1 - spread))
  const effectiveWaveMax = round1(effective * (1 + spread))

  const periodFactor = interpolate(C.periodCurve, c.swellPeriod)
  const waveScore = Math.min(10, interpolate(C.sizeCurve, effective) * periodFactor)

  const rel = windRelation(spot, c.windDirection)
  const wind = windModifier(rel, c.windSpeed)
  const tide = tideModifier(spot, c.tide)
  const raw = Math.min(waveScore + wind + tide, waveScore + C.maxBoostOverWaves)
  const score = round1(Math.max(0, Math.min(10, raw)))

  return {
    score,
    quality: qualityOf(score),
    effectiveWaveMin,
    effectiveWaveMax,
    effectiveHeight: effective,
    windRelation: rel,
    reasons: buildReasons(spot, c, exposure, effective, rel, wind, tide),
  }
}

function buildReasons(
  spot: SpotGeo,
  c: Conditions,
  exposure: number,
  effective: number,
  rel: WindRelation,
  wind: number,
  tide: number,
): Reason[] {
  const R = C.reasons
  // [importance, raison] : on garde les plus importantes.
  const cand: [number, Reason][] = []
  const dir = deCompass(c.swellDirection)

  if (exposure >= R.goodExposure)
    cand.push([3, { positive: true, text: `Houle ${dir} bien orientée pour le spot` }])
  else if (exposure < R.badExposure)
    cand.push([5, { positive: false, text: `Houle ${dir} mal orientée pour le spot` }])
  else cand.push([2, { positive: false, text: `Houle ${dir} partiellement masquée` }])

  if (effective < R.tinyWaveM)
    cand.push([
      4,
      { positive: false, text: `Vagues très petites (environ ${fr(effective)} m)` },
    ])
  else if (effective > R.bigWaveM)
    cand.push([
      4,
      {
        positive: false,
        text: `Houle très grosse (${fr(effective)} m) : conditions puissantes`,
      },
    ])
  else
    cand.push([
      2.5,
      {
        positive: true,
        text: `Taille de vagues intéressante (environ ${fr(effective)} m)`,
      },
    ])

  if (c.swellPeriod >= R.longPeriodS)
    cand.push([
      2,
      {
        positive: true,
        text: `Période longue (${Math.round(c.swellPeriod)} s) : houle puissante et bien formée`,
      },
    ])
  else if (c.swellPeriod <= R.shortPeriodS)
    cand.push([
      2,
      {
        positive: false,
        text: `Période courte (${Math.round(c.swellPeriod)} s) : vagues peu puissantes`,
      },
    ])

  const kmh = Math.round(c.windSpeed)
  if (c.windSpeed < C.wind.lightKmh)
    cand.push([3, { positive: true, text: 'Vent faible : surface lisse' }])
  else if (rel === 'offshore')
    cand.push([
      3.5,
      {
        positive: wind > 0,
        text:
          wind > 0
            ? `Vent offshore (${kmh} km/h) : faces lisses`
            : `Vent offshore trop fort (${kmh} km/h)`,
      },
    ])
  else if (rel === 'onshore')
    cand.push([
      4.5,
      {
        positive: false,
        text: `Vent onshore ${c.windSpeed >= C.wind.strongKmh ? 'fort' : 'modéré'} (${kmh} km/h)`,
      },
    ])
  else
    cand.push([
      2.5,
      { positive: false, text: `Vent side-shore (${kmh} km/h) : surface un peu ridée` },
    ])

  if (!spot.tideNegligible && c.tide && spot.idealTide !== 'all') {
    if (tide >= C.tide.goodBonus)
      cand.push([
        2,
        {
          positive: true,
          text: `Marée adaptée (${tideLevelLabel(c.tide.level)}, ${c.tide.move === 'rising' ? 'montante' : 'descendante'})`,
        },
      ])
    else if (tide < 0)
      cand.push([
        2,
        {
          positive: false,
          text: `Marée peu favorable : le spot marche mieux à marée ${tideIdealLabel[spot.idealTide]}`,
        },
      ])
  }

  cand.sort((a, b) => b[0] - a[0])
  return cand.slice(0, R.maxReasons).map(([, r]) => r)
}
