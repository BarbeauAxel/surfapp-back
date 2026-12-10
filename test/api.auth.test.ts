import { env } from 'cloudflare:workers'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { call, signUp, uniqueEmail } from './http'
import { seedReference } from './helpers'

const clearLimits = () => env.DB.prepare('DELETE FROM rate_limits').run()

describe('connexion par e-mail', () => {
  beforeAll(seedReference)
  afterEach(async () => {
    await clearLimits()
    vi.unstubAllGlobals()
  })

  it('parcours complet : start, verify, me, logout', async () => {
    const email = uniqueEmail()
    const start = await call('POST', '/api/auth/email/start', { json: { email } })
    expect(start.status).toBe(200)
    expect(start.body.devCode).toMatch(/^\d{6}$/)
    expect(start.body.devLink).toContain('/connexion?token=')

    const verify = await call('POST', '/api/auth/email/verify', {
      json: { email, code: start.body.devCode },
    })
    expect(verify.status).toBe(200)
    expect(verify.body.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(verify.body.user).toMatchObject({
      email,
      level: 'debutant',
      onboarded: false,
      streakWeeks: 0,
    })

    const me = await call('GET', '/api/me', { token: verify.body.token })
    expect(me.status).toBe(200)
    expect(me.body.id).toBe(verify.body.user.id)

    expect(
      (await call('POST', '/api/auth/logout', { token: verify.body.token })).status,
    ).toBe(204)
    expect((await call('GET', '/api/me', { token: verify.body.token })).status).toBe(401)
  })

  it('le lien fonctionne et ne sert qu’une fois ; il invalide aussi le code', async () => {
    const email = uniqueEmail()
    const start = await call('POST', '/api/auth/email/start', { json: { email } })
    const token = new URL(start.body.devLink).searchParams.get('token')
    const ok = await call('POST', '/api/auth/email/verify', { json: { token } })
    expect(ok.status).toBe(200)
    expect(ok.body.user.email).toBe(email)
    expect(
      (await call('POST', '/api/auth/email/verify', { json: { token } })).status,
    ).toBe(401)
    expect(
      (
        await call('POST', '/api/auth/email/verify', {
          json: { email, code: start.body.devCode },
        })
      ).status,
    ).toBe(401)
  })

  it('le code est à usage unique et un second passage retrouve le même utilisateur', async () => {
    const email = uniqueEmail()
    const first = await signUp(email, '198.51.100.7')
    await clearLimits()
    const start = await call('POST', '/api/auth/email/start', { json: { email } })
    const again = await call('POST', '/api/auth/email/verify', {
      json: { email, code: start.body.devCode },
    })
    expect(again.body.user.id).toBe(first.user.id)
    expect(
      (
        await call('POST', '/api/auth/email/verify', {
          json: { email, code: start.body.devCode },
        })
      ).status,
    ).toBe(401)
  })

  it('un nouveau code invalide le précédent', async () => {
    const email = uniqueEmail()
    const a = await call('POST', '/api/auth/email/start', { json: { email } })
    await clearLimits()
    const b = await call('POST', '/api/auth/email/start', { json: { email } })
    expect(
      (
        await call('POST', '/api/auth/email/verify', {
          json: { email, code: a.body.devCode },
        })
      ).status,
    ).toBe(401)
    expect(
      (
        await call('POST', '/api/auth/email/verify', {
          json: { email, code: b.body.devCode },
        })
      ).status,
    ).toBe(200)
  })

  it('5 essais maximum : le 6e est refusé même avec le bon code', async () => {
    const email = uniqueEmail()
    const start = await call('POST', '/api/auth/email/start', { json: { email } })
    const wrong = start.body.devCode === '000000' ? '111111' : '000000'
    for (let i = 0; i < 5; i++)
      expect(
        (await call('POST', '/api/auth/email/verify', { json: { email, code: wrong } }))
          .status,
      ).toBe(401)
    const locked = await call('POST', '/api/auth/email/verify', {
      json: { email, code: start.body.devCode },
    })
    expect(locked.status).toBe(429)
    expect(locked.body.error.code).toBe('trop_d_essais')
  })

  it('un code expiré (10 minutes) est refusé', async () => {
    const email = uniqueEmail()
    const start = await call('POST', '/api/auth/email/start', { json: { email } })
    await env.DB.prepare('UPDATE email_challenges SET expires_at = ? WHERE email = ?')
      .bind(Date.now() - 1, email)
      .run()
    expect(
      (
        await call('POST', '/api/auth/email/verify', {
          json: { email, code: start.body.devCode },
        })
      ).status,
    ).toBe(401)
  })

  it('limites de débit : 1/min et 5/h par e-mail', async () => {
    const email = uniqueEmail()
    expect(
      (await call('POST', '/api/auth/email/start', { json: { email } })).status,
    ).toBe(200)
    const second = await call('POST', '/api/auth/email/start', { json: { email } })
    expect(second.status).toBe(429)
    expect(second.res.headers.get('retry-after')).toBeTruthy()
    expect(second.body.error.code).toBe('trop_de_requetes')
    // 5 par heure : on lève seulement la limite à la minute entre deux envois.
    for (let i = 0; i < 5; i++) {
      await env.DB.prepare("DELETE FROM rate_limits WHERE key LIKE 'email1m:%'").run()
      expect(
        (await call('POST', '/api/auth/email/start', { json: { email } })).status,
      ).toBe(i < 4 ? 200 : 429)
    }
  })

  it('limite de débit : 20 par heure par IP', async () => {
    const ip = '192.0.2.50'
    for (let i = 0; i < 20; i++)
      expect(
        (
          await call('POST', '/api/auth/email/start', {
            json: { email: uniqueEmail('ip') },
            ip,
          })
        ).status,
      ).toBe(200)
    expect(
      (
        await call('POST', '/api/auth/email/start', {
          json: { email: uniqueEmail('ip') },
          ip,
        })
      ).status,
    ).toBe(429)
    expect(
      (
        await call('POST', '/api/auth/email/start', {
          json: { email: uniqueEmail('ip') },
          ip: '192.0.2.51',
        })
      ).status,
    ).toBe(200)
  })

  it('adresse invalide : 400 ; code mal formé : 400', async () => {
    expect(
      (await call('POST', '/api/auth/email/start', { json: { email: 'pas-un-email' } }))
        .status,
    ).toBe(400)
    expect(
      (
        await call('POST', '/api/auth/email/verify', {
          json: { email: 'a@b.fr', code: '12' },
        })
      ).status,
    ).toBe(400)
  })

  it('seuls des hachages sont stockés (jeton de session, code, lien)', async () => {
    const email = uniqueEmail()
    const start = await call('POST', '/api/auth/email/start', { json: { email } })
    const link = new URL(start.body.devLink).searchParams.get('token')!
    const ch = await env.DB.prepare(
      'SELECT code_hash, link_token_hash FROM email_challenges WHERE email = ?',
    )
      .bind(email)
      .first<any>()
    expect(ch.code_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(ch.link_token_hash).not.toBe(link)
    const v = await call('POST', '/api/auth/email/verify', {
      json: { email, code: start.body.devCode },
    })
    const row = await env.DB.prepare('SELECT token_hash FROM sessions WHERE user_id = ?')
      .bind(v.body.user.id)
      .first<any>()
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(row.token_hash).not.toBe(v.body.token)
  })

  it('session : expiration glissante de 30 jours et expiration effective', async () => {
    const { token, user } = await signUp()
    const DAY = 86_400_000
    await env.DB.prepare(
      'UPDATE sessions SET last_used_at = ?, expires_at = ? WHERE user_id = ?',
    )
      .bind(Date.now() - 2 * DAY, Date.now() + 28 * DAY, user.id)
      .run()
    expect((await call('GET', '/api/me', { token })).status).toBe(200)
    const s = await env.DB.prepare('SELECT expires_at FROM sessions WHERE user_id = ?')
      .bind(user.id)
      .first<any>()
    expect(s.expires_at).toBeGreaterThan(Date.now() + 29.9 * DAY)
    await env.DB.prepare('UPDATE sessions SET expires_at = ? WHERE user_id = ?')
      .bind(Date.now() - 1, user.id)
      .run()
    expect((await call('GET', '/api/me', { token })).status).toBe(401)
  })

  it('/api/me sans jeton ou avec un jeton mal formé : 401', async () => {
    expect((await call('GET', '/api/me')).status).toBe(401)
    expect(
      (await call('GET', '/api/me', { headers: { Authorization: 'Bearer x' } })).status,
    ).toBe(401)
  })
})

describe('production : pas de devCode, envoi via Resend', () => {
  beforeAll(seedReference)
  afterEach(async () => {
    await clearLimits()
    vi.unstubAllGlobals()
  })

  it('sans clé Resend : 503 clair', async () => {
    const r = await call('POST', '/api/auth/email/start', {
      json: { email: uniqueEmail() },
      env: { ENVIRONMENT: 'production' },
    })
    expect(r.status).toBe(503)
    expect(r.body.error.message).toContain('pas encore configurée')
  })

  it('avec clé : e-mail envoyé via Resend et jamais de devCode dans la réponse', async () => {
    const sent: { url: string; init: RequestInit }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      sent.push({ url, init })
      return new Response('{"id":"x"}', { status: 200 })
    })
    const email = uniqueEmail()
    const r = await call('POST', '/api/auth/email/start', {
      json: { email },
      env: {
        ENVIRONMENT: 'production',
        RESEND_API_KEY: 're_test_fake',
        MAIL_FROM: 'Houle <no-reply@example.com>',
      },
    })
    expect(r.status).toBe(200)
    expect(r.body).toEqual({ ok: true })
    expect(JSON.stringify(r.body)).not.toMatch(/\d{6}/)
    expect(sent).toHaveLength(1)
    expect(sent[0]!.url).toBe('https://api.resend.com/emails')
    const payload = JSON.parse(sent[0]!.init.body as string)
    expect(payload.to).toEqual([email])
    expect(payload.text).toMatch(/\d{6}/)
    expect(payload.text).toContain('/connexion?token=')
  })

  it('échec d’envoi : 503 et aucun défi conservé', async () => {
    vi.stubGlobal('fetch', async () => new Response('no', { status: 500 }))
    const email = uniqueEmail()
    const r = await call('POST', '/api/auth/email/start', {
      json: { email },
      env: {
        ENVIRONMENT: 'production',
        RESEND_API_KEY: 're_test_fake',
        MAIL_FROM: 'a@b.fr',
      },
    })
    expect(r.status).toBe(503)
    const n = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM email_challenges WHERE email = ?',
    )
      .bind(email)
      .first<any>()
    expect(n.n).toBe(0)
  })
})
