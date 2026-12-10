import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { and, asc, eq, gte, lt } from 'drizzle-orm'
import { authOptional } from '../auth/middleware'
import { AtQuery, commonErrors, errorResponse } from '../contract/common'
import {
  PersonalizationQuery,
  SpotDetailSchema,
  SpotSummarySchema,
} from '../contract/spots'
import { getDb } from '../db/client'
import { listSpotsAtSlot } from '../db/queries'
import { forecasts, spotScores, tideExtremes } from '../db/schema'
import { idealTideLabel, idealTideWindow, type TideExtreme } from '../engine'
import { notFound } from '../lib/errors'
import {
  breakTypeLabel,
  compassLabel,
  levelLabel,
  waveSizeLabel,
  wetsuitFor,
} from '../lib/labels'
import { normalize } from '../lib/text'
import { toSummary } from '../lib/summary'
import { HOUR, hhmm, nearestSlot, paris } from '../lib/time'
import { loadViewer } from '../lib/viewer'
import type { AppEnv } from '../types'
import { buildBoardAdvice } from '../lib/boardAdvice'

const listRoute = createRoute({
  method: 'get',
  path: '/api/spots',
  tags: ['spots'],
  summary: 'Liste des spots avec score, distance et favori',
  description:
    'Public. Personnalisé (favoris, niveau, lieu de référence) si un jeton est fourni, sinon via level, lat et lon.',
  request: {
    query: PersonalizationQuery.extend({
      regionId: z.string().optional(),
      query: z.string().max(80).optional().openapi({
        description: 'Recherche sur le nom ou la commune (sans casse ni accents)',
      }),
      sort: z.enum(['score', 'distance']).default('score'),
      at: AtQuery,
    }),
  },
  responses: {
    200: {
      description: 'Spots',
      content: { 'application/json': { schema: z.array(SpotSummarySchema) } },
    },
    ...commonErrors,
    401: errorResponse('Jeton invalide'),
  },
})

const detailRoute = createRoute({
  method: 'get',
  path: '/api/spots/{id}',
  tags: ['spots'],
  summary: 'Détail d’un spot : conditions, raisons du score, prévisions, marée',
  request: {
    params: z.object({ id: z.string().min(1).max(80) }),
    query: PersonalizationQuery.extend({ at: AtQuery }),
  },
  responses: {
    200: {
      description: 'Détail',
      content: { 'application/json': { schema: SpotDetailSchema } },
    },
    404: errorResponse('Spot inconnu'),
    ...commonErrors,
    401: errorResponse('Jeton invalide'),
  },
})

const atMs = (at: string | undefined) => (at ? Date.parse(at) : Date.now())

export const spotRoutes = new OpenAPIHono<AppEnv>()
spotRoutes.use('/api/spots', authOptional)
spotRoutes.use('/api/spots/*', authOptional)

spotRoutes.openapi(listRoute, async (c) => {
  const q = c.req.valid('query')
  const db = getDb(c.env.DB)
  const viewer = await loadViewer(c, db, q)
  const slot = nearestSlot(atMs(q.at))
  let rows = await listSpotsAtSlot(db, slot)
  if (q.regionId) rows = rows.filter((r) => r.spot.regionId === q.regionId)
  if (q.query?.trim()) {
    const needle = normalize(q.query)
    rows = rows.filter((r) => normalize(`${r.spot.name} ${r.spot.town}`).includes(needle))
  }
  const list = rows.map((r) => toSummary(r, viewer))
  list.sort(
    q.sort === 'distance'
      ? (a, b) =>
          (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) ||
          a.name.localeCompare(b.name, 'fr')
      : (a, b) => (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name, 'fr'),
  )
  c.header('Cache-Control', 'private, max-age=60')
  return c.json(list, 200)
})

spotRoutes.openapi(detailRoute, async (c) => {
  const { id } = c.req.valid('param')
  const q = c.req.valid('query')
  const db = getDb(c.env.DB)
  const viewer = await loadViewer(c, db, q)
  const now = atMs(q.at)
  const slot = nearestSlot(now)

  const row = (await listSpotsAtSlot(db, slot, id))[0]
  if (!row) throw notFound('Spot introuvable.')
  const { spot } = row

  // Début du jour local (Europe/Paris) du créneau demandé.
  const p = paris(now)
  const dayStart = now - (p.hour * 60 + p.minute) * 60_000
  const [fc, scores, ext] = await Promise.all([
    db
      .select()
      .from(forecasts)
      .where(and(eq(forecasts.spotId, id), eq(forecasts.time, slot)))
      .get(),
    db
      .select()
      .from(spotScores)
      .where(and(eq(spotScores.spotId, id), gte(spotScores.time, dayStart - 12 * HOUR)))
      .orderBy(asc(spotScores.time)),
    db
      .select()
      .from(tideExtremes)
      .where(
        and(
          eq(tideExtremes.spotId, id),
          gte(tideExtremes.time, dayStart - 12 * HOUR),
          lt(tideExtremes.time, dayStart + 60 * HOUR),
        ),
      )
      .orderBy(asc(tideExtremes.time)),
  ])

  // Prévisions par jour (créneaux de 3 h).
  const todayDate = paris(dayStart + 6 * HOUR).date
  const days = new Map<
    string,
    {
      label: string
      slots: {
        hour: string
        waveHeight: number
        quality: 'poor' | 'ok' | 'good' | 'great'
      }[]
    }
  >()
  for (const s of scores) {
    const sp = paris(s.time)
    if (sp.date < todayDate) continue
    const label =
      sp.date === todayDate
        ? 'Auj.'
        : sp.weekday.charAt(0).toUpperCase() + sp.weekday.slice(1)
    if (!days.has(sp.date)) days.set(sp.date, { label, slots: [] })
    days.get(sp.date)!.slots.push({
      hour: `${sp.hour}h`,
      waveHeight: Math.round(((s.effectiveWaveMin + s.effectiveWaveMax) / 2) * 10) / 10,
      quality: s.quality,
    })
  }

  // Marée du jour.
  const extremes: TideExtreme[] = ext.map((e) => ({
    time: e.time,
    type: e.type,
    height: e.height,
  }))
  const dayExt = extremes.filter(
    (e) => e.time >= dayStart && e.time < dayStart + 24 * HOUR,
  )
  const low = dayExt.find((e) => e.type === 'low')
  const high = dayExt.find((e) => e.type === 'high')
  const negligible = spot.tideNegligible
  const daylight = Array.from({ length: 16 }, (_, i) => dayStart + (6 + i) * HOUR)
  const win = idealTideWindow(spot, extremes, daylight)

  const reasons = row.score
    ? (JSON.parse(row.score.reasons) as { positive: boolean; text: string }[])
    : []
  const avg = row.score
    ? (row.score.effectiveWaveMin + row.score.effectiveWaveMax) / 2
    : 0
  const summary = toSummary(row, viewer)

  const bestBoard =
    row.score && fc
      ? await buildBoardAdvice(db, viewer, {
          waveMin: row.score.effectiveWaveMin,
          waveMax: row.score.effectiveWaveMax,
          swellPeriod: fc.swellPeriod ?? 8,
          aboveLevel: summary.aboveLevel,
        }).then((r) => r.items[0] ?? null)
      : null

  c.header('Cache-Control', 'private, max-age=60')
  return c.json(
    {
      ...summary,
      breakType: breakTypeLabel(spot.breakType),
      levelLabel: levelLabel(spot.difficulty, spot.beginnerFriendly),
      reasons,
      swellHeight: fc?.swellHeight ?? null,
      swellPeriod: fc?.swellPeriod ?? null,
      swellDirection: compassLabel(fc?.swellDirection ?? null),
      swellDegrees: fc?.swellDirection ?? null,
      windSpeed: fc?.windSpeed ?? null,
      windDirection: compassLabel(fc?.windDirection ?? null),
      windDegrees: fc?.windDirection ?? null,
      waterTemp: fc?.waterTemp ?? null,
      wetsuit: wetsuitFor(fc?.waterTemp ?? null),
      waveSizeLabel: waveSizeLabel(avg),
      forecast: [...days.values()],
      tide: {
        lowTime: !negligible && low ? hhmm(low.time) : '',
        lowHeight: !negligible && low ? low.height : 0,
        highTime: !negligible && high ? hhmm(high.time) : '',
        highHeight: !negligible && high ? high.height : 0,
        coefficient: null,
        negligible,
        idealWindow: idealTideLabel(spot),
        idealStart: win ? hhmm(win.start) : '',
        idealEnd: win ? hhmm(win.end) : '',
        extremes: negligible
          ? []
          : dayExt.map((e) => ({
              time: new Date(e.time).toISOString(),
              type: e.type,
              height: e.height,
            })),
      },
      bestBoard,
      forecastAt: fc ? new Date(slot).toISOString() : null,
    },
    200,
  )
})
