import { env } from 'cloudflare:workers'
import { beforeAll, describe, expect, it } from 'vitest'
import { call, signUp } from './http'
import { seedReference } from './helpers'

const MIN = 60_000
const agoIso = (min: number) => new Date(Date.now() - min * MIN).toISOString()

async function surfer(level = 'intermediaire') {
  const u = await signUp()
  await call('PATCH', '/api/me', {
    token: u.token,
    json: {
      level,
      age: 30,
      heightCm: 175,
      weightKg: 72,
      preferences: { homeRegionId: 'pays-de-la-loire' },
    },
  })
  return u
}

describe('sessions, XP et progression', () => {
  beforeAll(seedReference)

  it('progression d’un nouvel utilisateur', async () => {
    const { token } = await surfer()
    const p = (await call('GET', '/api/progress', { token })).body
    expect(p).toMatchObject({
      rank: 1,
      rankTitle: 'Curieux de la vague',
      xp: 0,
      xpNextLevel: 100,
      streakWeeks: 0,
      streakRecord: 0,
    })
    expect(p.weeks).toHaveLength(6)
    expect(p.weeks.at(-1).state).toBe('pending')
    expect(p.quests.map((q: any) => q.done)).toEqual([false, false, false])
    expect(p.badges).toHaveLength(8)
    expect(p.badges.every((b: any) => !b.unlocked)).toBe(true)
    expect(p.questsDaysLeft).toBeGreaterThanOrEqual(1)
    expect(p.dailyLesson.title.length).toBeGreaterThan(3)
  })

  it('session sur un spot adapté : XP de base + bonus + quêtes, badge, série, progression', async () => {
    const { token } = await surfer()
    const board = (
      await call('POST', '/api/boards', {
        token,
        json: { name: 'Fish', type: 'fish', volumeL: 36 },
      })
    ).body
    const r = await call('POST', '/api/sessions', {
      token,
      json: {
        spotId: 'sauveterre',
        boardId: board.id,
        startedAt: agoIso(120),
        durationMin: 100,
        rating: 4,
        notes: 'Belle session',
      },
    })
    expect(r.status).toBe(201)
    // 40 base + 10 longue + 5 notée + 15 nouveau spot + quêtes : nouveau spot 50 + autre planche 40
    expect(r.body.xpAwarded).toBe(40 + 10 + 5 + 15 + 50 + 40)
    expect(r.body.session).toMatchObject({
      spotId: 'sauveterre',
      spotName: 'Sauveterre',
      aboveLevel: false,
      rating: 4,
    })
    expect(r.body.completedQuests.map((q: any) => q.id).sort()).toEqual([
      'q-autre-planche',
      'q-nouveau-spot',
    ])
    expect(r.body.newBadges.map((b: any) => b.id)).toContain('premiere-session')
    expect(r.body.progress).toMatchObject({ xp: 160, rank: 2, streakWeeks: 1 })
    expect(r.body.progress.weeks.at(-1).state).toBe('done')
    expect(r.body.progress.quests.filter((q: any) => q.done)).toHaveLength(2)
    expect(
      r.body.progress.badges.find((b: any) => b.id === 'premiere-session').unlocked,
    ).toBe(true)
    // cohérent avec GET /api/progress et /api/me
    const p = (await call('GET', '/api/progress', { token })).body
    expect(p.xp).toBe(160)
    expect((await call('GET', '/api/me', { token })).body.streakWeeks).toBe(1)
  })

  it('même spot, même planche : XP de base seulement, aucune quête rejouée', async () => {
    const { token } = await surfer()
    const board = (
      await call('POST', '/api/boards', {
        token,
        json: { name: 'Fish', type: 'fish', volumeL: 36 },
      })
    ).body
    await call('POST', '/api/sessions', {
      token,
      json: {
        spotId: 'sauveterre',
        boardId: board.id,
        startedAt: agoIso(300),
        rating: 4,
      },
    })
    const second = await call('POST', '/api/sessions', {
      token,
      json: {
        spotId: 'sauveterre',
        boardId: board.id,
        startedAt: agoIso(200),
        durationMin: 60,
      },
    })
    expect(second.body.xpAwarded).toBe(40)
    expect(second.body.completedQuests).toEqual([])
    expect(second.body.newBadges).toEqual([])
  })

  it('spot au-dessus du niveau : XP de base uniquement, aucun bonus, aucune quête, série non validée', async () => {
    const { token } = await surfer('intermediaire')
    const r = await call('POST', '/api/sessions', {
      token,
      json: { spotId: 'la-graviere', startedAt: agoIso(60), durationMin: 180, rating: 5 },
    })
    expect(r.status).toBe(201)
    expect(r.body.session.aboveLevel).toBe(true)
    expect(r.body.xpAwarded).toBe(40)
    expect(r.body.completedQuests).toEqual([])
    expect(r.body.progress.streakWeeks).toBe(0)
    expect(r.body.progress.weeks.at(-1).state).toBe('pending')
    // …mais le badge « première session » reste débloqué
    expect(r.body.newBadges.map((b: any) => b.id)).toContain('premiere-session')
  })

  it('un débutant sur un spot non « débutant OK » est au-dessus de son niveau', async () => {
    const { token } = await surfer('debutant')
    const r = await call('POST', '/api/sessions', {
      token,
      json: { spotId: 'la-torche', startedAt: agoIso(60) },
    })
    expect(r.body.session.aboveLevel).toBe(true)
    expect(r.body.xpAwarded).toBe(40)
  })

  it('anti-abus : au-delà de 3 sessions par jour, plus d’XP', async () => {
    const { token } = await surfer()
    const spots = ['sauveterre', 'les-dunes', 'tanchet', 'bud-bud']
    const xps: number[] = []
    for (const [i, spotId] of spots.entries()) {
      const r = await call('POST', '/api/sessions', {
        token,
        json: { spotId, startedAt: agoIso(10 + i * 10) },
      })
      xps.push(r.body.xpAwarded)
    }
    expect(xps.slice(0, 3).every((x) => x >= 40)).toBe(true)
    expect(xps[3]).toBe(0)
  })

  it('validations : doublon 409, futur 409, trop ancien 409, spot 404, bornes 400', async () => {
    const { token } = await surfer()
    const at = agoIso(90)
    expect(
      (
        await call('POST', '/api/sessions', {
          token,
          json: { spotId: 'sauveterre', startedAt: at },
        })
      ).status,
    ).toBe(201)
    expect(
      (
        await call('POST', '/api/sessions', {
          token,
          json: { spotId: 'sauveterre', startedAt: at },
        })
      ).status,
    ).toBe(409)
    expect(
      (
        await call('POST', '/api/sessions', {
          token,
          json: {
            spotId: 'sauveterre',
            startedAt: new Date(Date.now() + 3_600_000).toISOString(),
          },
        })
      ).status,
    ).toBe(409)
    expect(
      (
        await call('POST', '/api/sessions', {
          token,
          json: {
            spotId: 'sauveterre',
            startedAt: new Date(Date.now() - 40 * 86_400_000).toISOString(),
          },
        })
      ).status,
    ).toBe(409)
    expect(
      (await call('POST', '/api/sessions', { token, json: { spotId: 'inconnu' } }))
        .status,
    ).toBe(404)
    for (const json of [
      { spotId: 'sauveterre', rating: 6 },
      { spotId: 'sauveterre', durationMin: 1 },
      { rating: 3 },
      { spotId: 'sauveterre', durationMin: 1000 },
    ])
      expect((await call('POST', '/api/sessions', { token, json })).status).toBe(400)
  })

  it('liste des sessions : les plus récentes d’abord, avec pagination', async () => {
    const { token } = await surfer()
    await call('POST', '/api/sessions', {
      token,
      json: { spotId: 'sauveterre', startedAt: agoIso(300) },
    })
    await call('POST', '/api/sessions', {
      token,
      json: { spotId: 'les-dunes', startedAt: agoIso(100) },
    })
    const all = (await call('GET', '/api/sessions', { token })).body
    expect(all.map((s: any) => s.spotId)).toEqual(['les-dunes', 'sauveterre'])
    expect(
      (await call('GET', '/api/sessions?limit=1&offset=1', { token })).body.map(
        (s: any) => s.spotId,
      ),
    ).toEqual(['sauveterre'])
    expect((await call('GET', '/api/sessions?limit=0', { token })).status).toBe(400)
  })

  it('accès refusé aux sessions et planches d’un autre utilisateur', async () => {
    const alice = await surfer()
    const bob = await surfer()
    const s = (
      await call('POST', '/api/sessions', {
        token: alice.token,
        json: { spotId: 'sauveterre', startedAt: agoIso(60) },
      })
    ).body.session
    const peek = await call('GET', `/api/sessions/${s.id}`, { token: bob.token })
    expect(peek.status).toBe(403)
    expect(peek.body.error.code).toBe('interdit')
    expect(
      (await call('GET', `/api/sessions/${s.id}`, { token: alice.token })).status,
    ).toBe(200)
    expect((await call('GET', '/api/sessions', { token: bob.token })).body).toEqual([])
    expect(
      (await call('GET', '/api/sessions/inconnue', { token: bob.token })).status,
    ).toBe(404)
    // La planche d'Alice ne peut pas être associée à une session de Bob.
    const board = (
      await call('POST', '/api/boards', {
        token: alice.token,
        json: { name: 'A', type: 'fish', volumeL: 30 },
      })
    ).body
    const steal = await call('POST', '/api/sessions', {
      token: bob.token,
      json: { spotId: 'sauveterre', boardId: board.id, startedAt: agoIso(30) },
    })
    expect(steal.status).toBe(403)
    // La progression est propre à chacun.
    expect((await call('GET', '/api/progress', { token: bob.token })).body.xp).toBe(0)
  })

  it('série : semaines passées validées, gel et manquées', async () => {
    const { token, user } = await surfer()
    const W = 7 * 86_400_000
    const now = Date.now()
    const monday = (back: number) => {
      const d = new Date(now - back * W)
      const dow = (d.getUTCDay() + 6) % 7
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow)
    }
    const insert = (startedAt: number, i: number) =>
      env.DB.prepare(
        "INSERT INTO surf_sessions (id, user_id, spot_id, started_at, duration_min, xp_awarded, above_level, created_at) VALUES (?, ?, 'sauveterre', ?, 60, 40, 0, ?)",
      )
        .bind(`h${user.id}${i}`, user.id, startedAt, now)
        .run()
    await insert(monday(1) + 86_400_000, 1) // semaine dernière : faite
    await insert(monday(2) + 86_400_000, 2) // il y a 2 semaines : faite
    await env.DB.prepare(
      'INSERT INTO user_weeks (user_id, week_start, had_adapted) VALUES (?, ?, 0)',
    )
      .bind(user.id, monday(3))
      .run() // gelée
    await insert(monday(4) + 86_400_000, 4) // faite
    // il y a 5 semaines : rien, inconnue → manquée
    const p = (await call('GET', '/api/progress', { token })).body
    expect(p.weeks.map((w: any) => w.state)).toEqual([
      'missed',
      'done',
      'frozen',
      'done',
      'done',
      'pending',
    ])
    expect(p.streakWeeks).toBe(3) // 2 + 1 (la gelée ne casse pas)
    expect(p.streakRecord).toBe(3)
    expect(p.xp).toBe(120)
  })
})
