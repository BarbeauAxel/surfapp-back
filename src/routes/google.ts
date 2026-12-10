import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { and, eq, gt, isNull, lt } from 'drizzle-orm'
import {
  buildAuthUrl,
  exchangeCode,
  googleConfig,
  newPkce,
  verifyIdToken,
} from '../auth/google'
import { createSession } from '../auth/sessions'
import { findOrCreateUser } from '../auth/users'
import { AuthResultSchema } from '../contract/users'
import { commonErrors, errorResponse } from '../contract/common'
import { getDb } from '../db/client'
import { loginTickets, oauthStates } from '../db/schema'
import { ApiError } from '../lib/errors'
import { randomToken, sha256Hex } from '../lib/crypto'
import { toProfile } from '../lib/profile'
import { enforceRateLimit } from '../lib/ratelimit'
import { HOUR } from '../lib/time'
import type { AppEnv } from '../types'

const STATE_TTL_MS = 10 * 60_000
const TICKET_TTL_MS = 60_000

const startRoute = createRoute({
  method: 'get',
  path: '/api/auth/google/start',
  tags: ['auth'],
  summary:
    'Démarre la connexion Google (code d’autorisation + PKCE) : redirige vers Google',
  request: {
    query: z.object({
      redirect: z.string().max(200).optional().openapi({
        description: 'Chemin du front où revenir après connexion (ex. /spots/la-torche)',
      }),
    }),
  },
  responses: {
    302: { description: 'Redirection vers Google' },
    503: errorResponse('Google non configuré'),
    ...commonErrors,
  },
})

const callbackRoute = createRoute({
  method: 'get',
  path: '/api/auth/google/callback',
  tags: ['auth'],
  summary:
    'Retour de Google : vérifie state et ID token, puis redirige vers le front avec un ticket',
  request: {
    query: z.object({
      code: z.string().optional(),
      state: z.string().optional(),
      error: z.string().optional(),
    }),
  },
  responses: {
    302: { description: 'Redirection vers FRONT_URL/connexion?ticket=… (ou ?error=…)' },
    503: errorResponse('Google non configuré'),
  },
})

const ticketRoute = createRoute({
  method: 'post',
  path: '/api/auth/ticket',
  tags: ['auth'],
  summary: 'Échange le ticket (usage unique, 60 s) contre une session',
  request: {
    body: {
      required: true,
      content: {
        'application/json': { schema: z.object({ ticket: z.string().min(20).max(128) }) },
      },
    },
  },
  responses: {
    200: {
      description: 'Session ouverte',
      content: { 'application/json': { schema: AuthResultSchema } },
    },
    401: errorResponse('Ticket invalide, expiré ou déjà utilisé'),
    503: errorResponse('Google non configuré'),
    ...commonErrors,
  },
})

/** Chemin relatif sûr (pas de redirection ouverte). */
const safePath = (p: string | undefined) =>
  p && /^\/(?!\/)[\w\-./%?=&]*$/.test(p) ? p : null

export const googleRoutes = new OpenAPIHono<AppEnv>()

googleRoutes.openapi(startRoute, async (c) => {
  const cfg = googleConfig(c.env)
  await enforceRateLimit(
    c.env.DB,
    `google:${c.req.header('CF-Connecting-IP') ?? 'inconnue'}`,
    30,
    HOUR,
  )
  const db = getDb(c.env.DB)
  const { redirect } = c.req.valid('query')
  const state = randomToken(32)
  const { verifier, challenge } = await newPkce()
  const now = Date.now()
  await db.delete(oauthStates).where(lt(oauthStates.expiresAt, now))
  await db.insert(oauthStates).values({
    state,
    codeVerifier: verifier,
    redirect: safePath(redirect),
    expiresAt: now + STATE_TTL_MS,
  })
  const redirectUri = `${new URL(c.req.url).origin}/api/auth/google/callback`
  return c.redirect(await buildAuthUrl(cfg, { redirectUri, state, challenge }), 302)
})

googleRoutes.openapi(callbackRoute, async (c) => {
  const cfg = googleConfig(c.env)
  const db = getDb(c.env.DB)
  const { code, state, error } = c.req.valid('query')
  const back = (params: Record<string, string>) =>
    c.redirect(`${c.env.FRONT_URL}/connexion?${new URLSearchParams(params)}`, 302)

  if (!state) return back({ error: 'google_state_manquant' })
  // État à usage unique : supprimé dès la lecture.
  const saved = (
    await db
      .delete(oauthStates)
      .where(and(eq(oauthStates.state, state), gt(oauthStates.expiresAt, Date.now())))
      .returning()
  )[0]
  if (!saved) return back({ error: 'google_state_invalide' })
  if (error || !code) return back({ error: 'google_refuse' })

  try {
    const redirectUri = `${new URL(c.req.url).origin}/api/auth/google/callback`
    const idToken = await exchangeCode(cfg, {
      code,
      verifier: saved.codeVerifier,
      redirectUri,
    })
    const g = await verifyIdToken(cfg, idToken, state)
    const user = await findOrCreateUser(db, {
      provider: 'google',
      subject: g.sub,
      email: g.emailVerified ? g.email : null,
      displayName: g.name,
      // On ne relie à un compte e-mail existant que si Google a vérifié l'adresse.
      linkByEmail: g.emailVerified,
    })
    const ticket = randomToken(32)
    await db.insert(loginTickets).values({
      ticketHash: await sha256Hex(ticket),
      userId: user.id,
      expiresAt: Date.now() + TICKET_TTL_MS,
    })
    const params: Record<string, string> = { ticket }
    if (saved.redirect) params.next = saved.redirect
    return back(params)
  } catch (e) {
    // Aucun jeton ni code dans les logs.
    console.error(
      JSON.stringify({ event: 'google_callback', message: (e as Error).name }),
    )
    return back({ error: 'google_echec' })
  }
})

googleRoutes.openapi(ticketRoute, async (c) => {
  googleConfig(c.env)
  const db = getDb(c.env.DB)
  const { ticket } = c.req.valid('json')
  const now = Date.now()
  const row = (
    await db
      .update(loginTickets)
      .set({ usedAt: now })
      .where(
        and(
          eq(loginTickets.ticketHash, await sha256Hex(ticket)),
          isNull(loginTickets.usedAt),
          gt(loginTickets.expiresAt, now),
        ),
      )
      .returning({ userId: loginTickets.userId })
  )[0]
  if (!row)
    throw new ApiError(401, 'ticket_invalide', 'Ticket invalide, expiré ou déjà utilisé.')
  const user = await db.query.users.findFirst({
    where: (u, { eq }) => eq(u.id, row.userId),
  })
  if (!user)
    throw new ApiError(401, 'ticket_invalide', 'Ticket invalide, expiré ou déjà utilisé.')
  const { token } = await createSession(db, user.id, now)
  return c.json({ token, user: await toProfile(db, user) }, 200)
})
