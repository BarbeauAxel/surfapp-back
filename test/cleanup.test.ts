import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { cleanupExpired } from '../src/lib/cleanup'

describe('ménage des données éphémères', () => {
  it('supprime ce qui est expiré et garde le reste', async () => {
    const now = Date.now()
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO oauth_states (state, code_verifier, expires_at) VALUES ('old','v',?), ('new','v',?)",
      ).bind(now - 1, now + 60_000),
      env.DB.prepare(
        "INSERT INTO rate_limits (key, count, window_start) VALUES ('old',1,?), ('new',1,?)",
      ).bind(now - 2 * 86_400_000, now),
    ])
    await cleanupExpired(env.DB, now)
    const s = await env.DB.prepare('SELECT state FROM oauth_states').all<any>()
    expect(s.results.map((r) => r.state)).toEqual(['new'])
    const r = await env.DB.prepare('SELECT key FROM rate_limits').all<any>()
    expect(r.results.map((x) => x.key)).toEqual(['new'])
  })
})
