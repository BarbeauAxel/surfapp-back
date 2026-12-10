import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

describe('schéma', () => {
  it('garantit une seule planche principale par utilisateur', async () => {
    const now = Date.now()
    await env.DB.prepare(
      "INSERT INTO users (id, level, max_distance_km, notifications_enabled, created_at, updated_at) VALUES ('u1','debutant',100,0,?,?)",
    )
      .bind(now, now)
      .run()
    const ins = (id: string, main: number) =>
      env.DB.prepare(
        "INSERT INTO boards (id, user_id, name, type, volume_l, is_main, created_at) VALUES (?, 'u1', 'x', 'fish', 30, ?, ?)",
      )
        .bind(id, main, now)
        .run()
    await ins('b1', 1)
    await ins('b2', 0)
    await expect(ins('b3', 1)).rejects.toThrow()
  })
})
