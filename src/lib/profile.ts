import { eq } from 'drizzle-orm'
import type { Db } from '../db/client'
import { users } from '../db/schema'
import { streakFor } from '../progress'
import type { AuthUser } from '../types'

export async function toProfile(db: Db, u: AuthUser) {
  const thisYear = new Date().getUTCFullYear()
  return {
    id: u.id,
    email: u.email,
    firstName: u.displayName,
    level: u.level,
    age: u.birthYear ? thisYear - u.birthYear : null,
    heightCm: u.heightCm,
    weightKg: u.weightKg,
    surfingSince: u.surfingSince,
    streakWeeks: await streakFor(db, u.id),
    onboarded:
      u.birthYear !== null &&
      u.heightCm !== null &&
      u.weightKg !== null &&
      u.homeRegionId !== null,
    preferences: {
      homeRegionId: u.homeRegionId,
      maxDistanceKm: u.maxDistanceKm,
      notifications: u.notificationsEnabled,
      homeLatitude: u.homeLat,
      homeLongitude: u.homeLon,
      homeLabel: u.homeLabel,
    },
  }
}

export const getUserById = (db: Db, id: string) =>
  db.select().from(users).where(eq(users.id, id)).get()
