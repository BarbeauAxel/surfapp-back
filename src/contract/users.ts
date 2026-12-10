import { z } from '@hono/zod-openapi'
import { SkillLevelSchema, SurfingSinceSchema } from './common'

export const PreferencesSchema = z
  .object({
    homeRegionId: z.string().nullable(),
    maxDistanceKm: z.number().int(),
    notifications: z.boolean(),
    homeLatitude: z.number().nullable(),
    homeLongitude: z.number().nullable(),
    homeLabel: z.string().nullable(),
  })
  .openapi('UserPreferences')

export const UserProfileSchema = z
  .object({
    id: z.string(),
    email: z.string().nullable(),
    firstName: z.string().nullable(),
    level: SkillLevelSchema,
    age: z.number().int().nullable(),
    heightCm: z.number().int().nullable(),
    weightKg: z.number().nullable(),
    surfingSince: SurfingSinceSchema.nullable(),
    streakWeeks: z.number().int(),
    onboarded: z.boolean().openapi({ description: 'Profil physique et zone renseignés' }),
    preferences: PreferencesSchema,
  })
  .openapi('UserProfile')

export const UpdateProfileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(60).nullable(),
    level: SkillLevelSchema,
    age: z.number().int().min(8).max(100),
    heightCm: z.number().int().min(100).max(230),
    weightKg: z.number().min(25).max(200),
    surfingSince: SurfingSinceSchema,
    preferences: z
      .object({
        homeRegionId: z.string().min(1).max(60),
        homeLatitude: z.number().min(-90).max(90).nullable(),
        homeLongitude: z.number().min(-180).max(180).nullable(),
        homeLabel: z.string().trim().max(120).nullable(),
        maxDistanceKm: z.number().int().min(5).max(2000),
        notifications: z.boolean(),
      })
      .partial(),
  })
  .partial()
  .openapi('UpdateProfile')

export const AuthResultSchema = z
  .object({ token: z.string(), user: UserProfileSchema })
  .openapi('AuthResult')
