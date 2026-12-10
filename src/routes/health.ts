import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { OPEN_METEO } from '../ingest/config'
import type { AppEnv } from '../types'

const route = createRoute({
  method: 'get',
  path: '/api/health',
  tags: ['health'],
  summary: 'État du service, date des dernières prévisions et attribution des données',
  responses: {
    200: {
      description: 'Service opérationnel',
      content: {
        'application/json': {
          schema: z
            .object({
              status: z.literal('ok'),
              environment: z.enum(['development', 'production']),
              spotCount: z.number().int(),
              forecastsUpdatedAt: z.string().datetime().nullable(),
              lastIngestAt: z.string().datetime().nullable(),
              lastIngestError: z.string().nullable(),
              attribution: z.object({
                provider: z.string(),
                url: z.string(),
                license: z.string(),
                licenseUrl: z.string(),
                text: z.string(),
              }),
            })
            .openapi('Health'),
        },
      },
    },
  },
})

export const healthRoutes = new OpenAPIHono<AppEnv>().openapi(route, async (c) => {
  const [spots, state] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM spots'),
    c.env.DB.prepare(
      'SELECT last_run_at, last_success_at, last_error FROM ingest_state WHERE id = 1',
    ),
  ])
  const s = state!.results[0] as
    | {
        last_run_at: number | null
        last_success_at: number | null
        last_error: string | null
      }
    | undefined
  const iso = (t: number | null | undefined) => (t ? new Date(t).toISOString() : null)
  c.header('Cache-Control', 'no-store')
  return c.json(
    {
      status: 'ok' as const,
      environment: c.env.ENVIRONMENT,
      spotCount: (spots!.results[0] as { n: number }).n,
      forecastsUpdatedAt: iso(s?.last_success_at),
      lastIngestAt: iso(s?.last_run_at),
      lastIngestError: s?.last_error ?? null,
      attribution: OPEN_METEO.attribution,
    },
    200,
  )
})
