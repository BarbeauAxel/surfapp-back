import { env } from 'cloudflare:workers'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { nonceFor } from '../src/auth/google'
import { sha256Hex, toBase64Url } from '../src/lib/crypto'
import { call, signUp, uniqueEmail } from './http'
import { seedReference } from './helpers'

const GOOGLE = {
  GOOGLE_CLIENT_ID: 'client-123.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'secret-fake',
}
const { privateKey, publicKey } = await generateKeyPair('RS256')
const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' }

interface TokenOpts {
  sub?: string
  email?: string
  emailVerified?: boolean
  aud?: string
  iss?: string
  exp?: string | number
  nonceOf?: string
}

async function idToken(state: string, o: TokenOpts = {}) {
  return new SignJWT({
    email: o.email,
    email_verified: o.emailVerified ?? true,
    given_name: 'Camille',
    nonce: o.nonceOf ?? (await nonceFor(state)),
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setSubject(o.sub ?? 'google-sub-1')
    .setIssuer(o.iss ?? 'https://accounts.google.com')
    .setAudience(o.aud ?? GOOGLE.GOOGLE_CLIENT_ID)
    .setIssuedAt()
    .setExpirationTime(o.exp ?? '1h')
    .sign(privateKey)
}

const tokenRequests: URLSearchParams[] = []
function stubGoogle(
  tokenFor: (state: string) => Promise<string>,
  getState: () => string,
) {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      tokenRequests.push(new URLSearchParams(init!.body as string))
      return new Response(JSON.stringify({ id_token: await tokenFor(getState()) }), {
        status: 200,
      })
    }
    if (url.includes('googleapis.com/oauth2/v3/certs'))
      return new Response(JSON.stringify({ keys: [jwk] }), { status: 200 })
    throw new Error(`fetch inattendu : ${url}`)
  })
}

/** Lance start puis callback ; renvoie l'URL de redirection finale vers le front. */
async function loginFlow(tokenOpts: TokenOpts = {}, redirect?: string) {
  const start = await call(
    'GET',
    `/api/auth/google/start${redirect ? `?redirect=${encodeURIComponent(redirect)}` : ''}`,
    { env: GOOGLE },
  )
  const auth = new URL(start.res.headers.get('location')!)
  const state = auth.searchParams.get('state')!
  stubGoogle(
    (s) => idToken(s, tokenOpts),
    () => state,
  )
  const cb = await call('GET', `/api/auth/google/callback?code=abc&state=${state}`, {
    env: GOOGLE,
  })
  return { start, auth, state, cb, location: new URL(cb.res.headers.get('location')!) }
}

describe('connexion Google', () => {
  beforeAll(seedReference)
  afterEach(() => {
    vi.unstubAllGlobals()
    tokenRequests.length = 0
  })

  it('sans GOOGLE_CLIENT_ID : 503 clair sur les trois routes', async () => {
    for (const [m, p, json] of [
      ['GET', '/api/auth/google/start', undefined],
      ['GET', '/api/auth/google/callback?state=x&code=y', undefined],
      ['POST', '/api/auth/ticket', { ticket: 'a'.repeat(30) }],
    ] as const) {
      const r = await call(m, p, { json })
      expect(r.status).toBe(503)
      expect(r.body.error.message).toContain('Google')
    }
  })

  it('start : redirige vers Google avec PKCE S256, state et scopes ; état stocké', async () => {
    const { start, auth, state } = await loginFlow()
    expect(start.status).toBe(302)
    expect(auth.origin + auth.pathname).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth',
    )
    expect(auth.searchParams.get('client_id')).toBe(GOOGLE.GOOGLE_CLIENT_ID)
    expect(auth.searchParams.get('scope')).toBe('openid email profile')
    expect(auth.searchParams.get('response_type')).toBe('code')
    expect(auth.searchParams.get('code_challenge_method')).toBe('S256')
    expect(auth.searchParams.get('redirect_uri')).toMatch(
      /\/api\/auth\/google\/callback$/,
    )
    expect(state.length).toBeGreaterThanOrEqual(40)
    // le verifier envoyé à Google correspond au défi de l'URL
    const verifier = tokenRequests[0]!.get('code_verifier')!
    const digest = new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)),
    )
    expect(toBase64Url(digest)).toBe(auth.searchParams.get('code_challenge'))
    expect(tokenRequests[0]!.get('client_secret')).toBe(GOOGLE.GOOGLE_CLIENT_SECRET)
  })

  it('parcours complet : callback → ticket → session', async () => {
    const { cb, location } = await loginFlow(
      { sub: 'sub-camille', email: 'camille@example.com' },
      '/spots/la-torche',
    )
    expect(cb.status).toBe(302)
    expect(location.origin + location.pathname).toBe('http://localhost:5173/connexion')
    expect(location.searchParams.get('next')).toBe('/spots/la-torche')
    const ticket = location.searchParams.get('ticket')!
    const ex = await call('POST', '/api/auth/ticket', { json: { ticket }, env: GOOGLE })
    expect(ex.status).toBe(200)
    expect(ex.body.user).toMatchObject({
      email: 'camille@example.com',
      firstName: 'Camille',
    })
    expect((await call('GET', '/api/me', { token: ex.body.token })).status).toBe(200)
    // usage unique
    expect(
      (await call('POST', '/api/auth/ticket', { json: { ticket }, env: GOOGLE })).status,
    ).toBe(401)
    // la table ne conserve que le hachage du ticket
    const row = await env.DB.prepare(
      'SELECT ticket_hash FROM login_tickets WHERE ticket_hash = ?',
    )
      .bind(ticket)
      .first()
    expect(row).toBeNull()
  })

  it('le ticket expire après 60 secondes', async () => {
    const { location } = await loginFlow({ sub: 'sub-expire', email: uniqueEmail('g') })
    const ticket = location.searchParams.get('ticket')!
    await env.DB.prepare('UPDATE login_tickets SET expires_at = ? WHERE ticket_hash = ?')
      .bind(Date.now() - 1, await sha256Hex(ticket))
      .run()
    expect(
      (await call('POST', '/api/auth/ticket', { json: { ticket }, env: GOOGLE })).status,
    ).toBe(401)
  })

  it('le même compte Google retrouve le même utilisateur', async () => {
    const a = await loginFlow({ sub: 'sub-stable', email: uniqueEmail('g') })
    const b = await loginFlow({ sub: 'sub-stable', email: uniqueEmail('autre') })
    const ua = await call('POST', '/api/auth/ticket', {
      json: { ticket: a.location.searchParams.get('ticket') },
      env: GOOGLE,
    })
    const ub = await call('POST', '/api/auth/ticket', {
      json: { ticket: b.location.searchParams.get('ticket') },
      env: GOOGLE,
    })
    expect(ua.body.user.id).toBe(ub.body.user.id)
  })

  it('relie au compte e-mail existant si Google a vérifié l’adresse', async () => {
    const existing = await signUp(uniqueEmail('lien'))
    const { location } = await loginFlow({
      sub: 'sub-link',
      email: existing.email,
      emailVerified: true,
    })
    const ex = await call('POST', '/api/auth/ticket', {
      json: { ticket: location.searchParams.get('ticket') },
      env: GOOGLE,
    })
    expect(ex.body.user.id).toBe(existing.user.id)
    const ids = await env.DB.prepare(
      'SELECT provider FROM auth_identities WHERE user_id = ? ORDER BY provider',
    )
      .bind(existing.user.id)
      .all<any>()
    expect(ids.results.map((r) => r.provider)).toEqual(['email', 'google'])
  })

  it('ne relie PAS si l’e-mail n’est pas vérifié par Google', async () => {
    const existing = await signUp(uniqueEmail('nolien'))
    const { location } = await loginFlow({
      sub: 'sub-nolink',
      email: existing.email,
      emailVerified: false,
    })
    const ex = await call('POST', '/api/auth/ticket', {
      json: { ticket: location.searchParams.get('ticket') },
      env: GOOGLE,
    })
    expect(ex.body.user.id).not.toBe(existing.user.id)
    expect(ex.body.user.email).toBeNull()
  })

  it('state inconnu ou rejoué : redirection avec erreur', async () => {
    const bad = await call('GET', '/api/auth/google/callback?code=abc&state=inconnu', {
      env: GOOGLE,
    })
    expect(new URL(bad.res.headers.get('location')!).searchParams.get('error')).toBe(
      'google_state_invalide',
    )
    const { state } = await loginFlow({ sub: 'sub-replay', email: uniqueEmail('g') })
    const replay = await call(
      'GET',
      `/api/auth/google/callback?code=abc&state=${state}`,
      { env: GOOGLE },
    )
    expect(new URL(replay.res.headers.get('location')!).searchParams.get('error')).toBe(
      'google_state_invalide',
    )
  })

  it('state expiré (10 min) : refusé', async () => {
    const start = await call('GET', '/api/auth/google/start', { env: GOOGLE })
    const state = new URL(start.res.headers.get('location')!).searchParams.get('state')!
    await env.DB.prepare('UPDATE oauth_states SET expires_at = ? WHERE state = ?')
      .bind(Date.now() - 1, state)
      .run()
    const cb = await call('GET', `/api/auth/google/callback?code=abc&state=${state}`, {
      env: GOOGLE,
    })
    expect(new URL(cb.res.headers.get('location')!).searchParams.get('error')).toBe(
      'google_state_invalide',
    )
  })

  it.each([
    ['mauvaise audience', { aud: 'autre-client' }],
    ['mauvais émetteur', { iss: 'https://evil.example' }],
    ['jeton expiré', { exp: Math.floor(Date.now() / 1000) - 3600 }],
    ['mauvais nonce', { nonceOf: 'rejoue' }],
  ])('ID token refusé : %s', async (_name, opts) => {
    const { location } = await loginFlow({
      sub: 'sub-bad',
      email: uniqueEmail('g'),
      ...opts,
    })
    expect(location.searchParams.get('error')).toBe('google_echec')
    expect(location.searchParams.get('ticket')).toBeNull()
  })

  it('accès refusé par l’utilisateur chez Google', async () => {
    const start = await call('GET', '/api/auth/google/start', { env: GOOGLE })
    const state = new URL(start.res.headers.get('location')!).searchParams.get('state')!
    const cb = await call(
      'GET',
      `/api/auth/google/callback?error=access_denied&state=${state}`,
      { env: GOOGLE },
    )
    expect(new URL(cb.res.headers.get('location')!).searchParams.get('error')).toBe(
      'google_refuse',
    )
  })

  it('la redirection finale refuse les URL externes', async () => {
    const { location } = await loginFlow(
      { sub: 'sub-redir', email: uniqueEmail('g') },
      'https://evil.example/x',
    )
    expect(location.searchParams.get('next')).toBeNull()
    const { location: l2 } = await loginFlow(
      { sub: 'sub-redir2', email: uniqueEmail('g') },
      '//evil.example',
    )
    expect(l2.searchParams.get('next')).toBeNull()
  })
})
