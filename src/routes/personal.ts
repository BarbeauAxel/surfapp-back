import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { and, asc, eq, gte, lt } from 'drizzle-orm'
import { authRequired } from '../auth/middleware'
import { AtQuery, bearerSecurity, errorResponse } from '../contract/common'
import { BestChoiceSchema, BoardRankingSchema } from '../contract/spots'
import { getDb } from '../db/client'
import { listSpotsAtSlot } from '../db/queries'
import { forecasts, tideExtremes } from '../db/schema'
import { pickBestChoice, tideStateAt } from '../engine'
import { candidatesFor } from '../lib/best'
import { notFound } from '../lib/errors'
import { buildBoardAdvice } from '../lib/boardAdvice'
import { compassLabel } from '../lib/labels'
import { toSummary } from '../lib/summary'
import { HOUR, nearestSlot, paris } from '../lib/time'
import { loadViewer } from '../lib/viewer'
import type { AppEnv } from '../types'

const bestChoice = createRoute({
  method: 'get',
  path: '/api/spots/best-choice',
  tags: ['spots'],
  summary: 'Meilleur spot du moment pour le surfeur (à sa portée et à son niveau)',
  description:
    'Parmi les spots à moins de maxDistanceKm du lieu de référence, non au-dessus du niveau, meilleur score sur les 3 prochaines heures de jour (ou `at`).',
  security: bearerSecurity,
  request: { query: z.object({ at: AtQuery }) },
  responses: {
    200: {
      description: 'Meilleur choix',
      content: { 'application/json': { schema: BestChoiceSchema } },
    },
    401: errorResponse('Non authentifié'),
    404: errorResponse('Aucun spot adapté ou prévisions indisponibles'),
  },
})

const ranking = createRoute({
  method: 'get',
  path: '/api/spots/{id}/board-ranking',
  tags: ['spots', 'boards'],
  summary: 'Classement des planches pour les conditions d’un spot',
  security: bearerSecurity,
  request: {
    params: z.object({ id: z.string().min(1).max(80) }),
    query: z.object({ at: AtQuery }),
  },
  responses: {
    200: {
      description: 'Classement',
      content: { 'application/json': { schema: BoardRankingSchema } },
    },
    401: errorResponse('Non authentifié'),
    404: errorResponse('Spot inconnu ou sans prévision'),
  },
})

const atMs = (at: string | undefined) => (at ? Date.parse(at) : Date.now())

export const personalRoutes = new OpenAPIHono<AppEnv>()
personalRoutes.use('/api/spots/best-choice', authRequired)
personalRoutes.use('/api/spots/:id/board-ranking', authRequired)

personalRoutes.openapi(bestChoice, async (c) => {
  const db = getDb(c.env.DB)
  const viewer = await loadViewer(c, db, {})
  const at = atMs(c.req.valid('query').at)
  const { window, candidates } = await candidatesFor(db, viewer, at)
  if (window.length === 0) throw notFound('Pas de créneau de jour dans les prévisions.')
  const best = pickBestChoice(candidates, viewer.maxDistanceKm)
  if (!best) throw notFound('Aucun spot adapté à ton niveau dans ta zone pour le moment.')
  // Créneau représentatif : celui du meilleur score du spot retenu.
  const bestIdx = best.rows.reduce(
    (bi, r, i) => (r.score!.score > best.rows[bi]!.score!.score ? i : bi),
    0,
  )
  const row = best.rows[bestIdx]!
  const slot = window[best.slotIndex[bestIdx]!]!

  const [fc, ext] = await Promise.all([
    db
      .select()
      .from(forecasts)
      .where(and(eq(forecasts.spotId, best.id), eq(forecasts.time, slot)))
      .get(),
    db
      .select()
      .from(tideExtremes)
      .where(
        and(
          eq(tideExtremes.spotId, best.id),
          gte(tideExtremes.time, slot - 14 * HOUR),
          lt(tideExtremes.time, slot + 14 * HOUR),
        ),
      )
      .orderBy(asc(tideExtremes.time)),
  ])
  const t = tideStateAt(
    ext.map((e) => ({ time: e.time, type: e.type, height: e.height })),
    slot,
  )
  const tideState =
    !t || row.spot.tideNegligible
      ? 'rising'
      : t.level > 0.9
        ? 'high'
        : t.level < 0.1
          ? 'low'
          : t.move
  const summary = toSummary(row, viewer)
  const advice = await buildBoardAdvice(db, viewer, {
    waveMin: row.score!.effectiveWaveMin,
    waveMax: row.score!.effectiveWaveMax,
    swellPeriod: fc?.swellPeriod ?? 8,
    aboveLevel: summary.aboveLevel,
  })
  const top = advice.items[0]!
  c.header('Cache-Control', 'private, max-age=60')
  return c.json(
    {
      spot: summary,
      windSpeed: Math.round(fc?.windSpeed ?? 0),
      windDirection: compassLabel(fc?.windDirection ?? null),
      tideState: tideState as 'rising' | 'falling' | 'high' | 'low',
      boardName: top.boardName,
      boardHint: advice.rental
        ? top.why
        : `${Math.round(top.volumeL)} L · ${top.matchPct} % d'adéquation`,
    },
    200,
  )
})

const dayLabel = (slot: number, now: number) => {
  const a = paris(slot).date
  const today = paris(now).date
  if (a === today) return "Aujourd'hui"
  if (a === paris(now + 24 * HOUR).date) return 'Demain'
  const w = paris(slot).weekday
  return w.charAt(0).toUpperCase() + w.slice(1)
}

personalRoutes.openapi(ranking, async (c) => {
  const { id } = c.req.valid('param')
  const db = getDb(c.env.DB)
  const viewer = await loadViewer(c, db, {})
  const now = atMs(c.req.valid('query').at)
  const slot = nearestSlot(now)
  const row = (await listSpotsAtSlot(db, slot, id))[0]
  if (!row) throw notFound('Spot introuvable.')
  const fc = await db
    .select()
    .from(forecasts)
    .where(and(eq(forecasts.spotId, id), eq(forecasts.time, slot)))
    .get()
  if (!row.score || !fc) throw notFound('Pas encore de prévisions pour ce spot.')
  const summary = toSummary(row, viewer)
  const advice = await buildBoardAdvice(db, viewer, {
    waveMin: row.score.effectiveWaveMin,
    waveMax: row.score.effectiveWaveMax,
    swellPeriod: fc.swellPeriod ?? 8,
    aboveLevel: summary.aboveLevel,
  })
  const p = paris(slot)
  return c.json(
    {
      context: {
        periodLabel: `${dayLabel(slot, now)} · ${p.hour}h–${(p.hour + 3) % 24}h`,
        spotName: row.spot.name,
        waveMin: row.score.effectiveWaveMin,
        waveMax: row.score.effectiveWaveMax,
        swellPeriod: fc.swellPeriod ?? 8,
      },
      items: advice.items,
    },
    200,
  )
})
