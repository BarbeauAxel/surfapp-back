import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import { authRequired } from '../auth/middleware'
import { createSession, revokeSession } from '../auth/sessions'
import { findOrCreateUser } from '../auth/users'
import { AuthResultSchema } from '../contract/users'
import { bearerSecurity, commonErrors, errorResponse } from '../contract/common'
import { getDb } from '../db/client'
import { emailChallenges } from '../db/schema'
import { ApiError } from '../lib/errors'
import { randomCode, randomToken, safeEqual, sha256Hex } from '../lib/crypto'
import { toProfile } from '../lib/profile'
import { enforceRateLimit } from '../lib/ratelimit'
import { HOUR } from '../lib/time'
import { getMailer, loginEmail } from '../mail'
import type { AppEnv } from '../types'

export const CHALLENGE_TTL_MS = 10 * 60_000
export const MAX_ATTEMPTS = 5

export const EmailSchema = z.string().trim().toLowerCase().email().max(254)

const startRoute = createRoute({
  method: 'post',
  path: '/api/auth/email/start',
  tags: ['auth'],
  summary: 'Envoie un code à 6 chiffres et un lien de connexion par e-mail',
  description:
    'Réponse identique que le compte existe ou non. Limites : 1/min et 5/h par e-mail, 20/h par IP. En développement uniquement, la réponse contient `devCode`.',
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: z.object({ email: EmailSchema }) } },
    },
  },
  responses: {
    200: {
      description: 'E-mail envoyé (si l’adresse est valide)',
      content: {
        'application/json': {
          schema: z
            .object({
              ok: z.literal(true),
              devCode: z.string().optional(),
              devLink: z.string().optional(),
            })
            .openapi('EmailStartResult'),
        },
      },
    },
    429: errorResponse('Trop de demandes'),
    503: errorResponse('Envoi d’e-mails non configuré'),
    ...commonErrors,
  },
})

const verifyRoute = createRoute({
  method: 'post',
  path: '/api/auth/email/verify',
  tags: ['auth'],
  summary: 'Vérifie le code (avec e-mail) ou le jeton du lien, et ouvre une session',
  description:
    'Crée l’utilisateur au premier passage. 5 essais maximum, 10 minutes, usage unique.',
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: z
            .union([
              z.object({
                email: EmailSchema,
                code: z.string().regex(/^\d{6}$/, 'le code compte 6 chiffres'),
              }),
              z.object({ token: z.string().min(20).max(128) }),
            ])
            .openapi('EmailVerifyBody'),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Session ouverte',
      content: { 'application/json': { schema: AuthResultSchema } },
    },
    401: errorResponse('Code ou lien invalide ou expiré'),
    429: errorResponse('Trop d’essais'),
    ...commonErrors,
  },
})

const logoutRoute = createRoute({
  method: 'post',
  path: '/api/auth/logout',
  tags: ['auth'],
  summary: 'Révoque la session courante',
  security: bearerSecurity,
  responses: {
    204: { description: 'Session révoquée' },
    401: errorResponse('Non authentifié'),
  },
})

const clientIp = (c: { req: { header: (n: string) => string | undefined } }) =>
  c.req.header('CF-Connecting-IP') ??
  c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() ??
  'inconnue'

const invalidCode = () =>
  new ApiError(401, 'code_invalide', 'Code ou lien invalide ou expiré.')

export const authRoutes = new OpenAPIHono<AppEnv>()

authRoutes.openapi(startRoute, async (c) => {
  const { email } = c.req.valid('json')
  const db = getDb(c.env.DB)
  const mailer = getMailer(c.env)
  await enforceRateLimit(
    c.env.DB,
    `email1m:${email}`,
    1,
    60_000,
    'Un seul e-mail par minute. Patiente un instant.',
  )
  await enforceRateLimit(
    c.env.DB,
    `email1h:${email}`,
    5,
    HOUR,
    "Trop d'e-mails envoyés. Réessaie plus tard.",
  )
  await enforceRateLimit(
    c.env.DB,
    `ip1h:${clientIp(c)}`,
    20,
    HOUR,
    'Trop de demandes depuis ta connexion. Réessaie plus tard.',
  )

  const code = randomCode()
  const linkToken = randomToken(32)
  const now = Date.now()
  const id = crypto.randomUUID()
  await db.batch([
    // Un seul code valide à la fois par adresse.
    db
      .update(emailChallenges)
      .set({ consumedAt: now })
      .where(and(eq(emailChallenges.email, email), isNull(emailChallenges.consumedAt))),
    db.insert(emailChallenges).values({
      id,
      email,
      codeHash: await sha256Hex(`${email}:${code}`),
      linkTokenHash: await sha256Hex(linkToken),
      expiresAt: now + CHALLENGE_TTL_MS,
      attempts: 0,
      createdAt: now,
    }),
  ])
  const link = `${c.env.FRONT_URL}/connexion?token=${linkToken}`
  try {
    await mailer.send({ to: email, ...loginEmail(code, link) })
  } catch {
    await db.delete(emailChallenges).where(eq(emailChallenges.id, id))
    throw new ApiError(
      503,
      'envoi_impossible',
      "L'e-mail n'a pas pu être envoyé. Réessaie plus tard.",
    )
  }
  const dev = c.env.ENVIRONMENT === 'development'
  return c.json(
    dev ? { ok: true as const, devCode: code, devLink: link } : { ok: true as const },
    200,
  )
})

authRoutes.openapi(verifyRoute, async (c) => {
  const body = c.req.valid('json')
  const db = getDb(c.env.DB)
  const now = Date.now()
  let challenge: typeof emailChallenges.$inferSelect | undefined
  if ('token' in body) {
    challenge = await db
      .select()
      .from(emailChallenges)
      .where(eq(emailChallenges.linkTokenHash, await sha256Hex(body.token)))
      .get()
    if (!challenge || challenge.consumedAt !== null || challenge.expiresAt <= now)
      throw invalidCode()
  } else {
    challenge = await db
      .select()
      .from(emailChallenges)
      .where(
        and(
          eq(emailChallenges.email, body.email),
          isNull(emailChallenges.consumedAt),
          gt(emailChallenges.expiresAt, now),
        ),
      )
      .orderBy(desc(emailChallenges.createdAt))
      .get()
    if (!challenge) throw invalidCode()
    if (challenge.attempts >= MAX_ATTEMPTS)
      throw new ApiError(429, 'trop_d_essais', 'Trop d’essais. Demande un nouveau code.')
    const ok = safeEqual(
      challenge.codeHash,
      await sha256Hex(`${body.email}:${body.code}`),
    )
    if (!ok) {
      await db
        .update(emailChallenges)
        .set({ attempts: sql`${emailChallenges.attempts} + 1` })
        .where(eq(emailChallenges.id, challenge.id))
      throw invalidCode()
    }
  }
  // Usage unique, atomique : une seule requête peut consommer le défi.
  const consumed = await db
    .update(emailChallenges)
    .set({ consumedAt: now })
    .where(and(eq(emailChallenges.id, challenge.id), isNull(emailChallenges.consumedAt)))
    .returning({ id: emailChallenges.id })
  if (consumed.length === 0) throw invalidCode()

  const user = await findOrCreateUser(db, {
    provider: 'email',
    subject: challenge.email,
    email: challenge.email,
    linkByEmail: true,
  })
  const { token } = await createSession(db, user.id, now)
  return c.json({ token, user: await toProfile(db, user) }, 200)
})

authRoutes.use('/api/auth/logout', authRequired)
authRoutes.openapi(logoutRoute, async (c) => {
  await revokeSession(getDb(c.env.DB), c.var.sessionId!)
  return c.body(null, 204)
})
