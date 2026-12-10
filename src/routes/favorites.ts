import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { and, eq } from 'drizzle-orm'
import { authRequired } from '../auth/middleware'
import { bearerSecurity, errorResponse } from '../contract/common'
import { getDb } from '../db/client'
import { favorites, spots } from '../db/schema'
import { notFound } from '../lib/errors'
import type { AppEnv } from '../types'

const params = z.object({ spotId: z.string().min(1).max(80) })
const common = { tags: ['favorites'], security: bearerSecurity, request: { params } }
const responses = {
  204: { description: 'Fait (idempotent)' },
  401: errorResponse('Non authentifié'),
}

const put = createRoute({
  ...common,
  method: 'put',
  path: '/api/me/favorites/{spotId}',
  summary: 'Ajoute un spot aux favoris (idempotent)',
  responses: { ...responses, 404: errorResponse('Spot inconnu') },
})
const del = createRoute({
  ...common,
  method: 'delete',
  path: '/api/me/favorites/{spotId}',
  summary: 'Retire un spot des favoris (idempotent)',
  responses,
})

export const favoriteRoutes = new OpenAPIHono<AppEnv>()
favoriteRoutes.use('/api/me/favorites/*', authRequired)

favoriteRoutes.openapi(put, async (c) => {
  const { spotId } = c.req.valid('param')
  const db = getDb(c.env.DB)
  const spot = await db
    .select({ id: spots.id })
    .from(spots)
    .where(eq(spots.id, spotId))
    .get()
  if (!spot) throw notFound('Spot introuvable.')
  await db
    .insert(favorites)
    .values({ userId: c.var.user!.id, spotId, createdAt: Date.now() })
    .onConflictDoNothing()
  return c.body(null, 204)
})

favoriteRoutes.openapi(del, async (c) => {
  const { spotId } = c.req.valid('param')
  await getDb(c.env.DB)
    .delete(favorites)
    .where(and(eq(favorites.userId, c.var.user!.id), eq(favorites.spotId, spotId)))
  return c.body(null, 204)
})
