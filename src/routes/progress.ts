import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import { authRequired } from '../auth/middleware'
import { bearerSecurity, errorResponse } from '../contract/common'
import { ProgressSchema } from '../contract/progress'
import { getDb } from '../db/client'
import { loadViewer } from '../lib/viewer'
import { buildProgress } from '../progress'
import { recordZoneConditions } from '../progress/zone'
import type { AppEnv } from '../types'

const route = createRoute({
  method: 'get',
  path: '/api/progress',
  tags: ['progress'],
  summary: 'Niveau, XP, série hebdomadaire, quêtes de la semaine et badges',
  security: bearerSecurity,
  responses: {
    200: {
      description: 'Progression',
      content: { 'application/json': { schema: ProgressSchema } },
    },
    401: errorResponse('Non authentifié'),
  },
})

export const progressRoutes = new OpenAPIHono<AppEnv>()
progressRoutes.use('/api/progress', authRequired)

progressRoutes.openapi(route, async (c) => {
  const db = getDb(c.env.DB)
  const user = c.var.user!
  // Relevé des conditions de la zone : permet de « geler » une semaine sans conditions adaptées.
  await recordZoneConditions(db, user.id, await loadViewer(c, db, {}))
  c.header('Cache-Control', 'no-store')
  return c.json(await buildProgress(db, user.id), 200)
})
