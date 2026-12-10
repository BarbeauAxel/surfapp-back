import type { SpotGeo, TideState } from './types'
import { SCORE_CONFIG } from './config'

export interface TideExtreme {
  /** ms epoch UTC */
  time: number
  type: 'high' | 'low'
  height: number
}

const HOUR = 3_600_000

/**
 * Extrema de marée depuis une série horaire de niveau de la mer (triée par temps).
 * Un extremum est un maximum/minimum local de la série, affiné par une parabole.
 * Les bords de série ne sont pas des extrema (on ne peut pas les confirmer).
 */
export function findTideExtremes(
  series: { time: number; level: number | null }[],
): TideExtreme[] {
  const out: TideExtreme[] = []
  for (let i = 1; i < series.length - 1; i++) {
    const a = series[i - 1]!.level
    const b = series[i]!.level
    const c = series[i + 1]!.level
    if (a === null || b === null || c === null) continue
    const isMax = b > a && b >= c
    const isMin = b < a && b <= c
    if (!isMax && !isMin) continue
    const denom = a - 2 * b + c
    const offset = denom === 0 ? 0 : (0.5 * (a - c)) / denom // en heures, dans ]-0.5, 0.5[
    const height = b - 0.25 * (a - c) * offset
    out.push({
      time: Math.round(series[i]!.time + offset * HOUR),
      type: isMax ? 'high' : 'low',
      height: Math.round(height * 100) / 100,
    })
  }
  return out
}

/** État de marée à l'instant t, interpolé en cosinus entre deux extrema successifs. */
export function tideStateAt(extremes: TideExtreme[], t: number): TideState | null {
  let prev: TideExtreme | undefined
  let next: TideExtreme | undefined
  for (const e of extremes) {
    if (e.time <= t) prev = e
    else {
      next = e
      break
    }
  }
  if (!prev || !next || prev.type === next.type) return null
  const u = (t - prev.time) / (next.time - prev.time)
  const rising = prev.type === 'low'
  const level = rising ? (1 - Math.cos(Math.PI * u)) / 2 : (1 + Math.cos(Math.PI * u)) / 2
  return { level, move: rising ? 'rising' : 'falling' }
}

/** Libellé de la fenêtre idéale, ex. « mi-marée montante ». */
export function idealTideLabel(spot: SpotGeo): string {
  if (spot.tideNegligible) return 'sans objet'
  const lvl = {
    low: 'marée basse',
    mid: 'mi-marée',
    high: 'marée haute',
    all: 'toutes marées',
  }[spot.idealTide]
  const mv =
    spot.idealTideMove === 'rising'
      ? ' montante'
      : spot.idealTideMove === 'falling'
        ? ' descendante'
        : ''
  return lvl + mv
}

/**
 * Fenêtre idéale : plus longue suite d'heures dont l'état de marée est dans la tolérance « good »
 * (et dans le bon sens). `hours` = instants (ms) à tester. Renvoie null si aucune.
 */
export function idealTideWindow(
  spot: SpotGeo,
  extremes: TideExtreme[],
  hours: number[],
): { start: number; end: number } | null {
  if (spot.tideNegligible || spot.idealTide === 'all') return null
  const target = SCORE_CONFIG.tide.targetLevel[spot.idealTide] ?? 0.5
  let best: { start: number; end: number } | null = null
  let cur: { start: number; end: number } | null = null
  for (const t of hours) {
    const s = tideStateAt(extremes, t)
    const ok =
      s !== null &&
      Math.abs(s.level - target) <= SCORE_CONFIG.tide.goodDelta &&
      (spot.idealTideMove === 'any' || s.move === spot.idealTideMove)
    if (ok) {
      cur = cur ? { start: cur.start, end: t } : { start: t, end: t }
      if (!best || cur.end - cur.start > best.end - best.start) best = cur
    } else cur = null
  }
  return best ? { start: best.start, end: best.end + HOUR } : null
}
