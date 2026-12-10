import { env as baseEnv } from 'cloudflare:workers'
import { app } from '../src/server'

export interface CallOptions {
  json?: unknown
  token?: string
  ip?: string
  env?: Record<string, unknown>
  headers?: Record<string, string>
}

/** Appelle l'application dans le Worker de test, avec des variables surchargeables. */
export async function call(method: string, path: string, o: CallOptions = {}) {
  const headers: Record<string, string> = { ...o.headers }
  if (o.json !== undefined) headers['content-type'] = 'application/json'
  if (o.token) headers.Authorization = `Bearer ${o.token}`
  headers['CF-Connecting-IP'] = o.ip ?? '203.0.113.1'
  const res = await app.request(
    path,
    { method, headers, body: o.json !== undefined ? JSON.stringify(o.json) : undefined },
    { ...baseEnv, ...o.env },
  )
  const text = await res.text()
  let body: any = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  return { res, status: res.status, body }
}

let counter = 0
/** Adresse e-mail unique par test. */
export const uniqueEmail = (prefix = 'surfeur') => `${prefix}${++counter}@example.com`

/** Inscrit un utilisateur par e-mail (mode développement) et renvoie son jeton. */
export async function signUp(
  email = uniqueEmail(),
  ip = `198.51.100.${(counter % 200) + 1}`,
) {
  const start = await call('POST', '/api/auth/email/start', { json: { email }, ip })
  if (start.status !== 200)
    throw new Error(`start ${start.status} ${JSON.stringify(start.body)}`)
  const verify = await call('POST', '/api/auth/email/verify', {
    json: { email, code: start.body.devCode },
    ip,
  })
  if (verify.status !== 200)
    throw new Error(`verify ${verify.status} ${JSON.stringify(verify.body)}`)
  return { token: verify.body.token as string, user: verify.body.user, email }
}
