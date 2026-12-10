import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { Bindings } from '../env'
import { toBase64Url, randomToken } from '../lib/crypto'
import { unavailable } from '../lib/errors'

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs'
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com']

// Le jeu de clés est mis en cache dans l'isolat par jose.
const jwks = createRemoteJWKSet(new URL(JWKS_URL), { timeoutDuration: 5000 })

export interface GoogleConfig {
  clientId: string
  clientSecret: string
}

/** 503 clair si Google n'est pas configuré. */
export function googleConfig(env: Bindings): GoogleConfig {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET)
    throw unavailable("La connexion Google n'est pas encore configurée.")
  return { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
}

/** PKCE : code_verifier (64 caractères) et son défi S256. */
export async function newPkce() {
  const verifier = randomToken(48)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return { verifier, challenge: toBase64Url(new Uint8Array(digest)) }
}

/** Le nonce se déduit du state : rien à stocker de plus. */
export async function nonceFor(state: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`nonce:${state}`),
  )
  return toBase64Url(new Uint8Array(digest))
}

export async function buildAuthUrl(
  cfg: GoogleConfig,
  p: { redirectUri: string; state: string; challenge: string },
) {
  const q = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: p.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state: p.state,
    nonce: await nonceFor(p.state),
    code_challenge: p.challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })
  return `${AUTH_URL}?${q}`
}

/** Échange le code d'autorisation contre un ID token. */
export async function exchangeCode(
  cfg: GoogleConfig,
  p: { code: string; verifier: string; redirectUri: string },
): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: p.code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: p.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: p.verifier,
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`Google a refusé le code (${res.status})`)
  const json = (await res.json()) as { id_token?: string }
  if (!json.id_token) throw new Error('Réponse Google sans ID token')
  return json.id_token
}

export interface GoogleIdentity {
  sub: string
  email: string | null
  emailVerified: boolean
  name: string | null
}

/** Vérifie signature (JWKS Google), émetteur, audience, expiration et nonce. */
export async function verifyIdToken(
  cfg: GoogleConfig,
  idToken: string,
  state: string,
): Promise<GoogleIdentity> {
  const { payload } = await jwtVerify(idToken, jwks, {
    issuer: ISSUERS,
    audience: cfg.clientId,
    algorithms: ['RS256'],
  })
  if (payload.nonce !== (await nonceFor(state))) throw new Error('Nonce invalide')
  if (typeof payload.sub !== 'string') throw new Error('ID token sans sujet')
  return {
    sub: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : null,
    emailVerified: payload.email_verified === true,
    name:
      typeof payload.given_name === 'string'
        ? payload.given_name
        : typeof payload.name === 'string'
          ? payload.name
          : null,
  }
}
