import type { Db } from '../db/client'
import { listSpotsAtSlot, type SpotRowWithScore } from '../db/queries'
import { BEST_CHOICE_CONFIG as BC } from '../engine/config'
import { isAboveLevel } from '../engine'
import { haversineKm } from './geo'
import { HOUR, slotsBetween } from './time'
import type { Viewer } from './viewer'

/** Créneaux de jour des prochaines heures ; à défaut, le prochain créneau de jour. */
export function daytimeWindow(at: number): number[] {
  const isDay = (t: number) => {
    const h = new Date(t).getUTCHours()
    return h >= BC.dayStartHourUtc && h <= BC.dayEndHourUtc
  }
  const inWindow = slotsBetween(at - 1.5 * HOUR, at + BC.windowHours * HOUR).filter(isDay)
  if (inWindow.length) return inWindow
  const next = slotsBetween(at, at + 36 * HOUR).find(isDay)
  return next ? [next] : []
}

export interface Candidate {
  id: string
  /** Score moyen sur la fenêtre. */
  score: number
  aboveLevel: boolean
  distanceKm: number
  rows: SpotRowWithScore[]
  /** Index du créneau (dans `window`) de chaque ligne. */
  slotIndex: number[]
}

/** Spots notés sur la fenêtre, avec niveau et distance du surfeur. */
export async function candidatesFor(db: Db, viewer: Viewer, at: number) {
  const window = daytimeWindow(at)
  const perSlot = await Promise.all(window.map((slot) => listSpotsAtSlot(db, slot)))
  const bySpot = new Map<
    string,
    { rows: SpotRowWithScore[]; slotIndex: number[]; maxWave: number }
  >()
  perSlot.forEach((rows, si) =>
    rows.forEach((r) => {
      if (!r.score) return
      const e = bySpot.get(r.spot.id) ?? { rows: [], slotIndex: [], maxWave: 0 }
      e.rows.push(r)
      e.slotIndex.push(si)
      e.maxWave = Math.max(e.maxWave, r.score.effectiveWaveMax)
      bySpot.set(r.spot.id, e)
    }),
  )
  const level = viewer.level ?? 'intermediaire'
  const candidates: Candidate[] = [...bySpot.values()].map((e) => {
    const row = e.rows[0]!
    return {
      id: row.spot.id,
      score: e.rows.reduce((n, r) => n + r.score!.score, 0) / e.rows.length,
      aboveLevel: isAboveLevel(level, row.spot, e.maxWave),
      distanceKm: viewer.ref
        ? haversineKm(viewer.ref.lat, viewer.ref.lon, row.spot.lat, row.spot.lon)
        : 0,
      rows: e.rows,
      slotIndex: e.slotIndex,
    }
  })
  return { window, candidates }
}
