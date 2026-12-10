import type { Bindings } from './env'

export interface AuthUser {
  id: string
  email: string | null
  displayName: string | null
  birthYear: number | null
  heightCm: number | null
  weightKg: number | null
  surfingSince: 'jamais' | 'moins-1-an' | '1-3-ans' | 'plus-3-ans' | null
  level: 'debutant' | 'intermediaire' | 'confirme' | 'expert'
  homeLat: number | null
  homeLon: number | null
  homeLabel: string | null
  homeRegionId: string | null
  maxDistanceKm: number
  notificationsEnabled: boolean
  createdAt: number
  updatedAt: number
}

export interface Variables {
  user: AuthUser | null
  sessionId: string | null
}

export type AppEnv = { Bindings: Bindings; Variables: Variables }
