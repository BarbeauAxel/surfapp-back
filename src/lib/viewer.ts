import { eq } from 'drizzle-orm'
import type { Context } from 'hono'
import type { Db } from '../db/client'
import { favorites, regions } from '../db/schema'
import type { SkillLevel } from '../engine'
import type { AppEnv } from '../types'

/** Ce que l'on sait du demandeur : niveau et lieu de référence (jeton, sinon paramètres). */
export interface Viewer {
  userId: string | null
  level: SkillLevel | null
  ref: { lat: number; lon: number } | null
  maxDistanceKm: number
  weightKg: number | null
  favorites: Set<string>
}

export async function loadViewer(
  c: Context<AppEnv>,
  db: Db,
  q: { level?: SkillLevel; lat?: number; lon?: number },
): Promise<Viewer> {
  const user = c.var.user
  if (!user)
    return {
      userId: null,
      level: q.level ?? null,
      ref: q.lat !== undefined && q.lon !== undefined ? { lat: q.lat, lon: q.lon } : null,
      maxDistanceKm: 100,
      weightKg: null,
      favorites: new Set(),
    }
  let ref =
    user.homeLat !== null && user.homeLon !== null
      ? { lat: user.homeLat, lon: user.homeLon }
      : null
  if (!ref && user.homeRegionId) {
    const r = await db
      .select({ lat: regions.lat, lon: regions.lon })
      .from(regions)
      .where(eq(regions.id, user.homeRegionId))
      .get()
    if (r) ref = r
  }
  const favs = await db
    .select({ spotId: favorites.spotId })
    .from(favorites)
    .where(eq(favorites.userId, user.id))
  return {
    userId: user.id,
    level: user.level,
    ref,
    maxDistanceKm: user.maxDistanceKm,
    weightKg: user.weightKg,
    favorites: new Set(favs.map((f) => f.spotId)),
  }
}
