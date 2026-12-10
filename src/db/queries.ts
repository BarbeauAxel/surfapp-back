import { count, eq } from 'drizzle-orm'
import type { Db } from './client'
import { regions, spots } from './schema'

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
