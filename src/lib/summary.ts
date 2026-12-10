import type { SpotRowWithScore } from '../db/queries'
import { isAboveLevel } from '../engine'
import { haversineKm } from './geo'
import type { Viewer } from './viewer'

export function toSummary(row: SpotRowWithScore, viewer: Viewer) {
  const { spot, score } = row
  const above = viewer.level
    ? isAboveLevel(viewer.level, spot, score?.effectiveWaveMax ?? 0)
    : false
  return {
    id: spot.id,
    name: spot.name,
    town: spot.town,
    regionId: spot.regionId,
    latitude: spot.lat,
    longitude: spot.lon,
    score: score?.score ?? null,
    quality: score?.quality ?? null,
    waveMin: score?.effectiveWaveMin ?? null,
    waveMax: score?.effectiveWaveMax ?? null,
    wind: score?.windRelation ?? null,
    beginnerFriendly: spot.beginnerFriendly,
    aboveLevel: above,
    favorite: viewer.favorites.has(spot.id),
    distanceKm: viewer.ref
      ? Math.round(haversineKm(viewer.ref.lat, viewer.ref.lon, spot.lat, spot.lon))
      : null,
  }
}

export type SpotSummaryDto = ReturnType<typeof toSummary>
