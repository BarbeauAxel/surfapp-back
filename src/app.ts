import { OpenAPIHono } from '@hono/zod-openapi'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { ApiError } from './lib/errors'
import type { AppEnv } from './types'

const MAX_BODY_BYTES = 16 * 1024

export const apiError = (code: string, message: string) => ({ error: { code, message } })

/** Parse ALLOWED_ORIGINS (liste séparée par des virgules). */
const allowedOrigins = (raw: string | undefined) =>
  (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

export function createApp() {
  const app = new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (!result.success) {
        const first = result.error.issues[0]
        const where = first?.path.length ? ` (${first.path.join('.')})` : ''
        return c.json(
          apiError(
            'validation',
            `Données invalides${where} : ${first?.message ?? 'format incorrect'}.`,
          ),
          400,
        )
      }
    },
  })

  app.use('*', secureHeaders())
  app.use('/api/*', async (c, next) => {
    const origins = allowedOrigins(c.env.ALLOWED_ORIGINS)
    return cors({
      origin: (origin) => (origins.includes(origin) ? origin : null),
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Authorization', 'Content-Type'],
      maxAge: 600,
    })(c, next)
  })
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) =>
        c.json(apiError('corps_trop_gros', 'Corps de requête trop volumineux.'), 413),
    }),
  )

  app.onError((err, c) => {
    if (err instanceof ApiError) {
      for (const [k, v] of Object.entries(err.headers ?? {})) c.header(k, v)
      return c.json(apiError(err.code, err.message), err.status)
    }
    if (
      err instanceof SyntaxError ||
      (err as { name?: string }).name === 'HTTPException'
    ) {
      const status = (err as { status?: 400 | 401 | 413 }).status ?? 400
      return c.json(apiError('requete_invalide', 'Requête invalide.'), status)
    }
    // Jamais de détail interne ni de donnée utilisateur dans les logs ou la réponse.
    console.error(
      JSON.stringify({
        event: 'erreur',
        name: (err as Error).name,
        message: (err as Error).message,
      }),
    )
    return c.json(
      apiError('erreur_interne', 'Une erreur est survenue. Réessaie plus tard.'),
      500,
    )
  })
  app.notFound((c) => c.json(apiError('introuvable', 'Route introuvable.'), 404))

  app.openAPIRegistry.registerComponent('securitySchemes', 'bearerAuth', {
    type: 'http',
    scheme: 'bearer',
    description: 'Jeton de session opaque renvoyé par les routes de connexion.',
  })

  return app
}

export const openApiInfo = {
  openapi: '3.1.0' as const,
  info: {
    title: 'Houle API',
    version: '0.1.0',
    description:
      'API de prévisions de surf pour la France. Données météo et marines : Open-Meteo.com (CC BY 4.0).',
  },
}
