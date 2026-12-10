import { Hono } from 'hono'
import { safeEqual } from '../lib/crypto'
import { ApiError, notFound } from '../lib/errors'
import { runIngest } from '../ingest/run'
import type { AppEnv } from '../types'

/**
 * Outils d'exploitation, hors contrat OpenAPI. Désactivés tant que le secret ADMIN_TOKEN n'est pas défini.
 * POST /api/admin/ingest : traite un lot de spots immédiatement (utile après un déploiement,
 * car /__scheduled n'existe qu'en développement).
 */
export const adminRoutes = new Hono<AppEnv>()

adminRoutes.post('/api/admin/ingest', async (c) => {
  const expected = c.env.ADMIN_TOKEN
  if (!expected) throw notFound('Route introuvable.')
  const given = c.req.header('X-Admin-Token') ?? ''
  if (!safeEqual(given, expected))
    throw new ApiError(401, 'non_authentifie', 'Jeton administrateur invalide.')
  const r = await runIngest(c.env)
  return c.json({
    ok: r.ok,
    spots: r.spots,
    forecastRows: r.forecastRows,
    scoreRows: r.scoreRows,
    error: r.error ?? null,
  })
})
