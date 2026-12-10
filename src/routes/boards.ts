import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { and, asc, desc, eq, ne } from 'drizzle-orm'
import { authRequired } from '../auth/middleware'
import { BoardSchema, CreateBoardSchema, UpdateBoardSchema } from '../contract/boards'
import { bearerSecurity, commonErrors, errorResponse } from '../contract/common'
import { getDb } from '../db/client'
import { boards } from '../db/schema'
import { conflict, forbidden, notFound } from '../lib/errors'
import type { AppEnv } from '../types'

const MAX_BOARDS = 50

type BoardRow = typeof boards.$inferSelect

const frac = (n: number) => {
  const whole = Math.floor(n)
  const eighths = Math.round((n - whole) * 8)
  if (eighths === 0) return `${whole}`
  if (eighths === 8) return `${whole + 1}`
  const [a, b] = (
    [
      [1, 8],
      [1, 4],
      [3, 8],
      [1, 2],
      [5, 8],
      [3, 4],
      [7, 8],
    ] as [number, number][]
  )[eighths - 1]!
  return `${whole} ${a}/${b}`
}

/** « 5'10" × 19 1/2 × 2 1/4 » ; vide si les dimensions sont inconnues. */
export function formatDimensions(
  b: Pick<BoardRow, 'lengthIn' | 'widthIn' | 'thicknessIn'>,
): string {
  const parts: string[] = []
  if (b.lengthIn)
    parts.push(`${Math.floor(b.lengthIn / 12)}'${Math.round(b.lengthIn % 12)}"`)
  if (b.widthIn) parts.push(frac(b.widthIn))
  if (b.thicknessIn) parts.push(frac(b.thicknessIn))
  return parts.join(' × ')
}

export const toBoardDto = (b: BoardRow) => ({
  id: b.id,
  name: b.name,
  type: b.type,
  volumeL: b.volumeL,
  dimensions: formatDimensions(b),
  fins: b.fins ?? '',
  isMain: b.isMain,
  lengthIn: b.lengthIn,
  widthIn: b.widthIn,
  thicknessIn: b.thicknessIn,
})

const idParam = z.object({ id: z.string().min(1).max(60) })
const secured = { security: bearerSecurity, tags: ['boards'] }
const err401 = { 401: errorResponse('Non authentifié') } as const

const list = createRoute({
  ...secured,
  method: 'get',
  path: '/api/boards',
  summary: 'Planches de l’utilisateur (principale en premier)',
  responses: {
    200: {
      description: 'Planches',
      content: { 'application/json': { schema: z.array(BoardSchema) } },
    },
    ...err401,
  },
})
const create = createRoute({
  ...secured,
  method: 'post',
  path: '/api/boards',
  summary: 'Ajoute une planche (isMain: true remplace l’ancienne principale)',
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: CreateBoardSchema } },
    },
  },
  responses: {
    201: {
      description: 'Planche créée',
      content: { 'application/json': { schema: BoardSchema } },
    },
    409: errorResponse('Limite atteinte'),
    ...commonErrors,
    ...err401,
  },
})
const patch = createRoute({
  ...secured,
  method: 'patch',
  path: '/api/boards/{id}',
  summary:
    'Modifie une planche (isMain: true retire l’ancienne principale dans la même transaction)',
  request: {
    params: idParam,
    body: {
      required: true,
      content: { 'application/json': { schema: UpdateBoardSchema } },
    },
  },
  responses: {
    200: {
      description: 'Planche modifiée',
      content: { 'application/json': { schema: BoardSchema } },
    },
    403: errorResponse('Planche d’un autre utilisateur'),
    404: errorResponse('Planche inconnue'),
    409: errorResponse('Conflit'),
    ...commonErrors,
    ...err401,
  },
})
const remove = createRoute({
  ...secured,
  method: 'delete',
  path: '/api/boards/{id}',
  summary:
    'Supprime une planche (la plus ancienne restante devient principale si besoin)',
  request: { params: idParam },
  responses: {
    204: { description: 'Supprimée' },
    403: errorResponse('Planche d’un autre utilisateur'),
    404: errorResponse('Planche inconnue'),
    ...err401,
  },
})

export const boardRoutes = new OpenAPIHono<AppEnv>()
boardRoutes.use('/api/boards', authRequired)
boardRoutes.use('/api/boards/*', authRequired)

/** Planche de l'utilisateur ; 404 si inconnue, 403 si elle appartient à quelqu'un d'autre. */
async function ownedBoard(db: ReturnType<typeof getDb>, id: string, userId: string) {
  const b = await db.select().from(boards).where(eq(boards.id, id)).get()
  if (!b) throw notFound('Planche introuvable.')
  if (b.userId !== userId) throw forbidden("Cette planche ne t'appartient pas.")
  return b
}

boardRoutes.openapi(list, async (c) => {
  const rows = await getDb(c.env.DB)
    .select()
    .from(boards)
    .where(eq(boards.userId, c.var.user!.id))
    .orderBy(desc(boards.isMain), asc(boards.createdAt))
  return c.json(rows.map(toBoardDto), 200)
})

boardRoutes.openapi(create, async (c) => {
  const user = c.var.user!
  const db = getDb(c.env.DB)
  const body = c.req.valid('json')
  const existing = await db
    .select({ id: boards.id })
    .from(boards)
    .where(eq(boards.userId, user.id))
  if (existing.length >= MAX_BOARDS)
    throw conflict(`Tu as atteint la limite de ${MAX_BOARDS} planches.`)
  // La première planche est automatiquement la principale.
  const isMain = body.isMain === true || existing.length === 0
  const row: BoardRow = {
    id: crypto.randomUUID(),
    userId: user.id,
    name: body.name,
    type: body.type,
    lengthIn: body.lengthIn ?? null,
    widthIn: body.widthIn ?? null,
    thicknessIn: body.thicknessIn ?? null,
    volumeL: body.volumeL,
    fins: body.fins ?? null,
    isMain,
    createdAt: Date.now(),
  }
  // Une seule transaction : on retire l'ancienne principale avant d'insérer la nouvelle.
  if (isMain)
    await db.batch([
      db.update(boards).set({ isMain: false }).where(eq(boards.userId, user.id)),
      db.insert(boards).values(row),
    ])
  else await db.insert(boards).values(row)
  return c.json(toBoardDto(row), 201)
})

boardRoutes.openapi(patch, async (c) => {
  const user = c.var.user!
  const { id } = c.req.valid('param')
  const db = getDb(c.env.DB)
  const body = c.req.valid('json')
  const current = await ownedBoard(db, id, user.id)
  if (body.isMain === false && current.isMain)
    throw conflict('Choisis une autre planche principale au lieu de retirer celle-ci.')
  const set: Partial<BoardRow> = {}
  if (body.name !== undefined) set.name = body.name
  if (body.type !== undefined) set.type = body.type
  if (body.volumeL !== undefined) set.volumeL = body.volumeL
  if (body.lengthIn !== undefined) set.lengthIn = body.lengthIn
  if (body.widthIn !== undefined) set.widthIn = body.widthIn
  if (body.thicknessIn !== undefined) set.thicknessIn = body.thicknessIn
  if (body.fins !== undefined) set.fins = body.fins
  const makeMain = body.isMain === true && !current.isMain
  if (makeMain) set.isMain = true
  const steps = []
  if (makeMain)
    steps.push(
      db
        .update(boards)
        .set({ isMain: false })
        .where(and(eq(boards.userId, user.id), ne(boards.id, id))),
    )
  if (Object.keys(set).length > 0)
    steps.push(db.update(boards).set(set).where(eq(boards.id, id)))
  if (steps.length > 0)
    await db.batch(steps as [(typeof steps)[0], ...(typeof steps)[0][]])
  return c.json(
    toBoardDto((await db.select().from(boards).where(eq(boards.id, id)).get())!),
    200,
  )
})

boardRoutes.openapi(remove, async (c) => {
  const user = c.var.user!
  const { id } = c.req.valid('param')
  const db = getDb(c.env.DB)
  const current = await ownedBoard(db, id, user.id)
  await db.delete(boards).where(eq(boards.id, id))
  if (current.isMain) {
    const next = await db
      .select({ id: boards.id })
      .from(boards)
      .where(eq(boards.userId, user.id))
      .orderBy(asc(boards.createdAt))
      .get()
    if (next) await db.update(boards).set({ isMain: true }).where(eq(boards.id, next.id))
  }
  return c.body(null, 204)
})
