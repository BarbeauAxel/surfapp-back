import { createMiddleware } from 'hono/factory'
import { getDb } from '../db/client'
import { ApiError, unauthorized } from '../lib/errors'
import type { AppEnv } from '../types'
import { authenticate } from './sessions'

function bearer(header: string | undefined): string | null {
  const m = header?.match(/^Bearer\s+([A-Za-z0-9_-]{20,128})$/)
  return m ? m[1]! : null
}

/**
 * Authentification optionnelle : sans en-tête, la requête est anonyme ;
 * avec un jeton invalide ou expiré, 401 (le front doit alors se reconnecter).
 */
export const authOptional = createMiddleware<AppEnv>(async (c, next) => {
  c.set('user', null)
  c.set('sessionId', null)
  const header = c.req.header('Authorization')
  if (header) {
    const token = bearer(header)
    const auth = token ? await authenticate(getDb(c.env.DB), token) : null
    if (!auth)
      throw new ApiError(
        401,
        'session_invalide',
        'Session invalide ou expirée. Reconnecte-toi.',
      )
    c.set('user', auth.user)
    c.set('sessionId', auth.sessionId)
  }
  await next()
})

/** Authentification obligatoire. */
export const authRequired = createMiddleware<AppEnv>(async (c, next) => {
  await authOptional(c, async () => {})
  if (!c.var.user) throw unauthorized()
  await next()
})
