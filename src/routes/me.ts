import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import { eq } from 'drizzle-orm'
import { authRequired } from '../auth/middleware'
import { bearerSecurity, commonErrors, errorResponse } from '../contract/common'
import { UpdateProfileSchema, UserProfileSchema } from '../contract/users'
import { getDb } from '../db/client'
import { emailChallenges, regions, users } from '../db/schema'
import { badRequest } from '../lib/errors'
import { toProfile } from '../lib/profile'
import type { AppEnv } from '../types'

const getMe = createRoute({
  method: 'get',
  path: '/api/me',
  tags: ['me'],
  summary: 'Profil de l’utilisateur connecté',
  security: bearerSecurity,
  responses: {
    200: {
      description: 'Profil',
      content: { 'application/json': { schema: UserProfileSchema } },
    },
    401: errorResponse('Non authentifié'),
  },
})

const patchMe = createRoute({
  method: 'patch',
  path: '/api/me',
  tags: ['me'],
  summary: 'Met à jour le profil, le niveau, le lieu de référence et les préférences',
  security: bearerSecurity,
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: UpdateProfileSchema } },
    },
  },
  responses: {
    200: {
      description: 'Profil mis à jour',
      content: { 'application/json': { schema: UserProfileSchema } },
    },
    401: errorResponse('Non authentifié'),
    ...commonErrors,
  },
})

const deleteMe = createRoute({
  method: 'delete',
  path: '/api/me',
  tags: ['me'],
  summary: 'Supprime le compte et toutes les données associées (RGPD)',
  security: bearerSecurity,
  responses: {
    204: { description: 'Compte supprimé' },
    401: errorResponse('Non authentifié'),
  },
})

export const meRoutes = new OpenAPIHono<AppEnv>()
meRoutes.use('/api/me', authRequired)
meRoutes.use('/api/me/*', authRequired)

meRoutes.openapi(getMe, async (c) => {
  c.header('Cache-Control', 'no-store')
  return c.json(await toProfile(getDb(c.env.DB), c.var.user!), 200)
})

meRoutes.openapi(patchMe, async (c) => {
  const user = c.var.user!
  const body = c.req.valid('json')
  const db = getDb(c.env.DB)
  const set: Partial<typeof users.$inferInsert> = { updatedAt: Date.now() }
  if (body.firstName !== undefined) set.displayName = body.firstName
  if (body.level) set.level = body.level
  if (body.age !== undefined) set.birthYear = new Date().getUTCFullYear() - body.age
  if (body.heightCm !== undefined) set.heightCm = body.heightCm
  if (body.weightKg !== undefined) set.weightKg = body.weightKg
  if (body.surfingSince) set.surfingSince = body.surfingSince
  const pref = body.preferences
  if (pref) {
    if (pref.maxDistanceKm !== undefined) set.maxDistanceKm = pref.maxDistanceKm
    if (pref.notifications !== undefined) set.notificationsEnabled = pref.notifications
    if ((pref.homeLatitude == null) !== (pref.homeLongitude == null))
      throw badRequest('Latitude et longitude doivent être fournies ensemble.')
    if (pref.homeRegionId !== undefined) {
      const region = await db
        .select()
        .from(regions)
        .where(eq(regions.id, pref.homeRegionId))
        .get()
      if (!region) throw badRequest('Région inconnue.', 'region_inconnue')
      set.homeRegionId = region.id
      // Sans position précise, le lieu de référence est le point central de la région.
      set.homeLat = pref.homeLatitude ?? region.lat
      set.homeLon = pref.homeLongitude ?? region.lon
      set.homeLabel = pref.homeLabel ?? region.name
    } else if (pref.homeLatitude != null && pref.homeLongitude != null) {
      set.homeLat = pref.homeLatitude
      set.homeLon = pref.homeLongitude
      if (pref.homeLabel !== undefined) set.homeLabel = pref.homeLabel
    }
  }
  await db.update(users).set(set).where(eq(users.id, user.id))
  const fresh = (await db.select().from(users).where(eq(users.id, user.id)).get())!
  return c.json(await toProfile(db, fresh), 200)
})

meRoutes.openapi(deleteMe, async (c) => {
  const user = c.var.user!
  const db = getDb(c.env.DB)
  // Les tables liées (identités, sessions, planches, favoris, sessions de surf, quêtes, badges, tickets)
  // sont supprimées en cascade par les clés étrangères.
  await db.delete(users).where(eq(users.id, user.id))
  if (user.email)
    await db.delete(emailChallenges).where(eq(emailChallenges.email, user.email))
  return c.body(null, 204)
})
