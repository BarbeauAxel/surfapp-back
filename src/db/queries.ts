import { and, count, eq } from 'drizzle-orm'
import type { Db } from './client'
import { regions, spotScores, spots } from './schema'

export interface RegionDto {
  id: string
  name: string
  facade: 'manche' | 'atlantique' | 'mediterranee'
  latitude: number
  longitude: number
  spotCount: number
}

export async function listRegions(db: Db): Promise<RegionDto[]> {
  const rows = await db
    .select({
      id: regions.id,
      name: regions.name,
      facade: regions.facade,
      latitude: regions.lat,
      longitude: regions.lon,
      spotCount: count(spots.id),
    })
    .from(regions)
    .leftJoin(spots, eq(spots.regionId, regions.id))
    .groupBy(regions.id)
    .orderBy(regions.name)
  return rows
}

export interface SpotRowWithScore {
  spot: typeof spots.$inferSelect
  score: {
    score: number
    quality: 'poor' | 'ok' | 'good' | 'great'
    effectiveWaveMin: number
    effectiveWaveMax: number
    windRelation: 'offshore' | 'side' | 'onshore'
    reasons: string
  } | null
}

/** Tous les spots avec leur score au créneau donné (null si pas encore calculé). */
export async function listSpotsAtSlot(
  db: Db,
  slot: number,
  spotId?: string,
): Promise<SpotRowWithScore[]> {
  const rows = await db
    .select({
      spot: spots,
      score: spotScores.score,
      quality: spotScores.quality,
      effectiveWaveMin: spotScores.effectiveWaveMin,
      effectiveWaveMax: spotScores.effectiveWaveMax,
      windRelation: spotScores.windRelation,
      reasons: spotScores.reasons,
    })
    .from(spots)
    .leftJoin(spotScores, and(eq(spotScores.spotId, spots.id), eq(spotScores.time, slot)))
    .where(spotId ? eq(spots.id, spotId) : undefined)
  return rows.map((r) => ({
    spot: r.spot,
    score:
      r.score === null
        ? null
        : {
            score: r.score,
            quality: r.quality!,
            effectiveWaveMin: r.effectiveWaveMin!,
            effectiveWaveMax: r.effectiveWaveMax!,
            windRelation: r.windRelation!,
            reasons: r.reasons!,
          },
  }))
}
