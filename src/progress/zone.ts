import type { Db } from '../db/client'
import { SCORE_CONFIG } from '../engine/config'
import { candidatesFor } from '../lib/best'
import type { Viewer } from '../lib/viewer'
import { noteAdaptedWeek } from './index'

/**
 * Relève, pour la semaine en cours, s'il existe des conditions adaptées (niveau, distance, score ≥ « correct »)
 * dans la zone du surfeur. Sans aucune prévision disponible, on ne note rien (panne ≠ gel).
 */
export async function recordZoneConditions(
  db: Db,
  userId: string,
  viewer: Viewer,
  now = Date.now(),
) {
  const { candidates } = await candidatesFor(db, viewer, now)
  if (candidates.length === 0) return
  const adapted = candidates.some(
    (c) =>
      !c.aboveLevel &&
      c.distanceKm <= viewer.maxDistanceKm &&
      c.score >= SCORE_CONFIG.qualityThresholds.ok,
  )
  await noteAdaptedWeek(db, userId, now, adapted)
}
