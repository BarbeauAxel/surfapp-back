import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { and, asc, desc, eq, gte, lt } from 'drizzle-orm'
import { authRequired } from '../auth/middleware'
import { bearerSecurity, commonErrors, errorResponse } from '../contract/common'
import {
  CreateSessionSchema,
  SessionResultSchema,
  SurfSessionSchema,
} from '../contract/progress'
import { getDb } from '../db/client'
import {
  boards,
  spotScores,
  spots,
  surfSessions,
  tideExtremes,
  userBadges,
  userQuests,
} from '../db/schema'
import { isAboveLevel, tideStateAt } from '../engine'
import { conflict, forbidden, notFound } from '../lib/errors'
import { DAY, HOUR, nearestSlot, weekStart } from '../lib/time'
import { loadViewer } from '../lib/viewer'
import { XP_RULES } from '../progress/config'
import { badgeDefs, earnedBadges, questsCompleted, sessionXp } from '../progress/compute'
import { buildProgress } from '../progress'
import { recordZoneConditions } from '../progress/zone'
import type { AppEnv } from '../types'

const secured = { security: bearerSecurity, tags: ['sessions'] }

const create = createRoute({
  ...secured,
  method: 'post',
  path: '/api/sessions',
  summary: 'Enregistre une session : attribue l’XP, met à jour série, quêtes et badges',
  description:
    'Aucun bonus d’XP (durée, note, nouveau spot) ni quête si le spot dépasse le niveau du surfeur. Au-delà de 3 sessions par jour, plus d’XP.',
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: CreateSessionSchema } },
    },
  },
  responses: {
    201: {
      description: 'Session enregistrée',
      content: { 'application/json': { schema: SessionResultSchema } },
    },
    401: errorResponse('Non authentifié'),
    403: errorResponse('Planche d’un autre utilisateur'),
    404: errorResponse('Spot ou planche inconnu'),
    409: errorResponse('Session déjà enregistrée'),
    ...commonErrors,
  },
})

const list = createRoute({
  ...secured,
  method: 'get',
  path: '/api/sessions',
  summary: 'Sessions de l’utilisateur, les plus récentes d’abord',
  request: {
    query: z.object({
      limit: z.coerce.number().int().min(1).max(100).default(50),
      offset: z.coerce.number().int().min(0).default(0),
    }),
  },
  responses: {
    200: {
      description: 'Sessions',
      content: { 'application/json': { schema: z.array(SurfSessionSchema) } },
    },
    401: errorResponse('Non authentifié'),
    ...commonErrors,
  },
})

const getOne = createRoute({
  ...secured,
  method: 'get',
  path: '/api/sessions/{id}',
  summary: 'Détail d’une session',
  request: { params: z.object({ id: z.string().min(1).max(60) }) },
  responses: {
    200: {
      description: 'Session',
      content: { 'application/json': { schema: SurfSessionSchema } },
    },
    401: errorResponse('Non authentifié'),
    403: errorResponse('Session d’un autre utilisateur'),
    404: errorResponse('Session inconnue'),
  },
})

type Row = typeof surfSessions.$inferSelect

const toDto = (s: Row, spotName: string) => ({
  id: s.id,
  spotId: s.spotId,
  spotName,
  boardId: s.boardId,
  startedAt: new Date(s.startedAt).toISOString(),
  durationMin: s.durationMin,
  rating: s.rating,
  notes: s.notes,
  xpAwarded: s.xpAwarded,
  aboveLevel: s.aboveLevel,
})

export const sessionRoutes = new OpenAPIHono<AppEnv>()
sessionRoutes.use('/api/sessions', authRequired)
sessionRoutes.use('/api/sessions/*', authRequired)

sessionRoutes.openapi(create, async (c) => {
  const user = c.var.user!
  const body = c.req.valid('json')
  const db = getDb(c.env.DB)
  const now = Date.now()
  const startedAt = body.startedAt ? Date.parse(body.startedAt) : now
  if (startedAt > now + XP_RULES.futureToleranceMs)
    throw conflict('La session ne peut pas être dans le futur.')
  if (startedAt < now - XP_RULES.maxAgeDays * DAY)
    throw conflict(`La session date de plus de ${XP_RULES.maxAgeDays} jours.`)

  const spot = await db.select().from(spots).where(eq(spots.id, body.spotId)).get()
  if (!spot) throw notFound('Spot introuvable.')
  if (body.boardId) {
    const board = await db.select().from(boards).where(eq(boards.id, body.boardId)).get()
    if (!board) throw notFound('Planche introuvable.')
    if (board.userId !== user.id) throw forbidden("Cette planche ne t'appartient pas.")
  }

  const history = await db
    .select({
      id: surfSessions.id,
      spotId: surfSessions.spotId,
      boardId: surfSessions.boardId,
      startedAt: surfSessions.startedAt,
      rating: surfSessions.rating,
    })
    .from(surfSessions)
    .where(eq(surfSessions.userId, user.id))
  if (history.some((h) => h.spotId === spot.id && h.startedAt === startedAt))
    throw conflict('Cette session est déjà enregistrée.')

  // Conditions du moment (si encore en base) pour juger le niveau.
  const slot = nearestSlot(startedAt)
  const [score, ext, [boardsCount]] = await Promise.all([
    db
      .select({ max: spotScores.effectiveWaveMax })
      .from(spotScores)
      .where(and(eq(spotScores.spotId, spot.id), eq(spotScores.time, slot)))
      .get(),
    db
      .select()
      .from(tideExtremes)
      .where(
        and(
          eq(tideExtremes.spotId, spot.id),
          gte(tideExtremes.time, startedAt - 14 * HOUR),
          lt(tideExtremes.time, startedAt + 14 * HOUR),
        ),
      )
      .orderBy(asc(tideExtremes.time)),
    db
      .select({ id: boards.id })
      .from(boards)
      .where(eq(boards.userId, user.id))
      .then((r) => [r.length] as const),
  ])
  const aboveLevel = isAboveLevel(user.level, spot, score?.max ?? 0)
  const tide = spot.tideNegligible
    ? null
    : tideStateAt(
        ext.map((e) => ({ time: e.time, type: e.type, height: e.height })),
        startedAt,
      )

  const spotAlreadyVisited = history.some((h) => h.spotId === spot.id)
  const day0 = Math.floor(startedAt / DAY) * DAY
  const sessionsToday = history.filter(
    (h) => h.startedAt >= day0 && h.startedAt < day0 + DAY,
  ).length
  const { base, bonus } = sessionXp({
    aboveLevel,
    durationMin: body.durationMin,
    rating: body.rating ?? null,
    spotAlreadyVisited,
    sessionsToday,
  })

  // Quêtes : uniquement pour la semaine en cours.
  const week = weekStart(startedAt)
  const inCurrentWeek = week === weekStart(now)
  const doneRows = await db
    .select({ questId: userQuests.questId })
    .from(userQuests)
    .where(and(eq(userQuests.userId, user.id), eq(userQuests.weekStart, week)))
  const completed =
    inCurrentWeek && base > 0
      ? questsCompleted({
          aboveLevel,
          risingTide: tide?.move === 'rising',
          boardId: body.boardId ?? null,
          rating: body.rating ?? null,
          boardAlreadyUsed:
            !!body.boardId && history.some((h) => h.boardId === body.boardId),
          spotAlreadyVisited,
          alreadyDone: new Set(doneRows.map((r) => r.questId)),
        })
      : []
  const questXp = completed.reduce((n, q) => n + q.xp, 0)
  const xpAwarded = base + bonus + questXp

  const row: Row = {
    id: crypto.randomUUID(),
    userId: user.id,
    spotId: spot.id,
    boardId: body.boardId ?? null,
    startedAt,
    durationMin: body.durationMin,
    rating: body.rating ?? null,
    notes: body.notes ?? null,
    xpAwarded,
    aboveLevel,
    createdAt: now,
  }

  // Badges d'après l'historique complet, nouvelle session incluse.
  const unlockedBefore = new Set(
    (
      await db
        .select({ id: userBadges.badgeId })
        .from(userBadges)
        .where(eq(userBadges.userId, user.id))
    ).map((b) => b.id),
  )
  const earned = earnedBadges(
    [...history, { spotId: spot.id, startedAt, rating: row.rating }],
    boardsCount,
  )
  const newBadgeIds = [...earned].filter((id) => !unlockedBefore.has(id))

  const writes = [
    db.insert(surfSessions).values(row),
    ...completed.map((q) =>
      db
        .insert(userQuests)
        .values({ userId: user.id, questId: q.id, weekStart: week, completedAt: now })
        .onConflictDoNothing(),
    ),
    ...newBadgeIds.map((id) =>
      db
        .insert(userBadges)
        .values({ userId: user.id, badgeId: id, unlockedAt: now })
        .onConflictDoNothing(),
    ),
  ]
  await db.batch(writes as [(typeof writes)[0], ...(typeof writes)[0][]])

  const viewer = await loadViewer(c, db, {})
  await recordZoneConditions(db, user.id, viewer, now)
  return c.json(
    {
      session: toDto(row, spot.name),
      xpAwarded,
      newBadges: newBadgeIds.map((id) => {
        const b = badgeDefs.find((d) => d.id === id)!
        return { id: b.id, name: b.name, short: b.short, unlocked: true }
      }),
      completedQuests: completed.map((q) => ({
        id: q.id,
        title: q.title,
        subtitle: q.subtitle,
        xp: q.xp,
        done: true,
      })),
      progress: await buildProgress(db, user.id, now),
    },
    201,
  )
})

sessionRoutes.openapi(list, async (c) => {
  const { limit, offset } = c.req.valid('query')
  const rows = await getDb(c.env.DB)
    .select({ s: surfSessions, spotName: spots.name })
    .from(surfSessions)
    .innerJoin(spots, eq(spots.id, surfSessions.spotId))
    .where(eq(surfSessions.userId, c.var.user!.id))
    .orderBy(desc(surfSessions.startedAt))
    .limit(limit)
    .offset(offset)
  return c.json(
    rows.map((r) => toDto(r.s, r.spotName)),
    200,
  )
})

sessionRoutes.openapi(getOne, async (c) => {
  const { id } = c.req.valid('param')
  const r = await getDb(c.env.DB)
    .select({ s: surfSessions, spotName: spots.name })
    .from(surfSessions)
    .innerJoin(spots, eq(spots.id, surfSessions.spotId))
    .where(eq(surfSessions.id, id))
    .get()
  if (!r) throw notFound('Session introuvable.')
  if (r.s.userId !== c.var.user!.id) throw forbidden("Cette session ne t'appartient pas.")
  return c.json(toDto(r.s, r.spotName), 200)
})
