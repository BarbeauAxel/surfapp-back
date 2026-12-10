import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { commonErrors } from '../contract/common'
import { RegionSchema } from '../contract/spots'
import { getDb } from '../db/client'
import { listRegions } from '../db/queries'
import { haversineKm } from '../lib/geo'
import { notFound } from '../lib/errors'
import type { AppEnv } from '../types'

const list = createRoute({
  method: 'get',
  path: '/api/regions',
  tags: ['regions'],
  summary: 'Régions avec leur nombre de spots',
  responses: {
    200: {
      description: 'Régions',
      content: { 'application/json': { schema: z.array(RegionSchema) } },
    },
  },
})

const nearest = createRoute({
  method: 'get',
  path: '/api/regions/nearest',
  tags: ['regions'],
  summary: 'Région la plus proche d’une position',
  request: {
    query: z.object({
      lat: z.coerce.number().min(-90).max(90),
      lon: z.coerce.number().min(-180).max(180),
    }),
  },
  responses: {
    200: {
      description: 'Région la plus proche',
      content: { 'application/json': { schema: RegionSchema } },
    },
    ...commonErrors,
  },
})

export const regionRoutes = new OpenAPIHono<AppEnv>()
  .openapi(list, async (c) => {
    c.header('Cache-Control', 'public, max-age=300')
    return c.json(await listRegions(getDb(c.env.DB)), 200)
  })
  .openapi(nearest, async (c) => {
    const { lat, lon } = c.req.valid('query')
    const regions = await listRegions(getDb(c.env.DB))
    const best = regions
      .map((r) => ({ r, d: haversineKm(lat, lon, r.latitude, r.longitude) }))
      .sort((a, b) => a.d - b.d)[0]
    if (!best) throw notFound('Aucune région.')
    return c.json(best.r, 200)
  })
