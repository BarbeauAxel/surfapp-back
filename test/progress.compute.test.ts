import { describe, expect, it } from 'vitest'
import { DAY, weekStart } from '../src/lib/time'
import {
  earnedBadges,
  questsCompleted,
  questsDaysLeft,
  rankFor,
  sessionXp,
  weekStates,
} from '../src/progress/compute'

// Jeudi 10 décembre 2026, 12h UTC (semaine du lundi 7 décembre).
const NOW = Date.parse('2026-12-10T12:00:00Z')
const W0 = weekStart(NOW)
const inWeek = (back: number, aboveLevel = false) => ({
  startedAt: W0 - back * 7 * DAY + 2 * DAY,
  aboveLevel,
})

describe('rangs', () => {
  it('rang, titre et prochain palier selon l’XP', () => {
    expect(rankFor(0)).toMatchObject({ rank: 1, xpNextLevel: 100 })
    expect(rankFor(99).rank).toBe(1)
    expect(rankFor(100).rank).toBe(2)
    expect(rankFor(1240)).toMatchObject({
      rank: 7,
      rankTitle: 'Glisseur confirmé',
      xpNextLevel: 1500,
    })
    expect(rankFor(99_999).rank).toBe(12)
  })
})

describe('XP d’une session', () => {
  const base = {
    aboveLevel: false,
    durationMin: 60,
    rating: null,
    spotAlreadyVisited: true,
    sessionsToday: 0,
  }
  it('base seule, puis bonus durée, note et nouveau spot', () => {
    expect(sessionXp(base)).toEqual({ base: 40, bonus: 0 })
    expect(
      sessionXp({ ...base, durationMin: 90, rating: 4, spotAlreadyVisited: false }),
    ).toEqual({ base: 40, bonus: 30 })
  })
  it('aucun bonus sur un spot au-dessus du niveau', () => {
    expect(
      sessionXp({
        ...base,
        aboveLevel: true,
        durationMin: 200,
        rating: 5,
        spotAlreadyVisited: false,
      }),
    ).toEqual({ base: 40, bonus: 0 })
  })
  it('plus d’XP au-delà de 3 sessions par jour', () => {
    expect(sessionXp({ ...base, sessionsToday: 3 })).toEqual({ base: 0, bonus: 0 })
  })
})

describe('quêtes', () => {
  const input = {
    aboveLevel: false,
    risingTide: false,
    boardId: null,
    rating: null,
    boardAlreadyUsed: false,
    spotAlreadyVisited: true,
    alreadyDone: new Set<string>(),
  }
  it('marée montante, autre planche notée, nouveau spot', () => {
    expect(questsCompleted(input)).toEqual([])
    expect(questsCompleted({ ...input, risingTide: true }).map((q) => q.id)).toEqual([
      'q-maree-montante',
    ])
    expect(
      questsCompleted({ ...input, boardId: 'b', rating: 3 }).map((q) => q.id),
    ).toEqual(['q-autre-planche'])
    expect(
      questsCompleted({ ...input, boardId: 'b', rating: 3, boardAlreadyUsed: true }),
    ).toEqual([])
    expect(
      questsCompleted({ ...input, spotAlreadyVisited: false }).map((q) => q.id),
    ).toEqual(['q-nouveau-spot'])
  })
  it('une quête déjà accomplie cette semaine ne l’est pas deux fois', () => {
    expect(
      questsCompleted({
        ...input,
        risingTide: true,
        alreadyDone: new Set(['q-maree-montante']),
      }),
    ).toEqual([])
  })
  it('aucune quête sur un spot au-dessus du niveau', () => {
    expect(
      questsCompleted({
        ...input,
        aboveLevel: true,
        risingTide: true,
        spotAlreadyVisited: false,
      }),
    ).toEqual([])
  })
  it('jours restants avant la nouvelle semaine', () => {
    expect(questsDaysLeft(NOW)).toBe(4) // jeudi midi → lundi
  })
})

describe('série hebdomadaire', () => {
  it('semaine en cours en attente, 6 semaines affichées avec libellés S49…', () => {
    const r = weekStates([], new Map(), NOW)
    expect(r.weeks).toHaveLength(6)
    expect(r.weeks.at(-1)).toMatchObject({ label: 'S50', state: 'pending' })
    expect(r.weeks[0]!.label).toBe('S45')
    expect(r.streak).toBe(0)
  })
  it('semaines consécutives = série ; la semaine en cours en attente ne casse rien', () => {
    const r = weekStates([inWeek(1), inWeek(2), inWeek(3)], new Map(), NOW)
    expect(r.streak).toBe(3)
    expect(r.weeks.slice(-4).map((w) => w.state)).toEqual([
      'done',
      'done',
      'done',
      'pending',
    ])
  })
  it('la semaine en cours accomplie s’ajoute', () => {
    expect(weekStates([inWeek(0), inWeek(1)], new Map(), NOW).streak).toBe(2)
  })
  it('une semaine manquée casse la série', () => {
    const r = weekStates([inWeek(1), inWeek(3), inWeek(4)], new Map(), NOW)
    expect(r.streak).toBe(1)
    expect(r.record).toBe(2)
    expect(r.weeks.map((w) => w.state)).toEqual([
      'missed',
      'done',
      'done',
      'missed',
      'done',
      'pending',
    ])
  })
  it('une semaine gelée (aucune condition adaptée) ne casse pas la série', () => {
    const frozen = new Map([[weekStart(W0 - 1), false]])
    const r = weekStates([inWeek(0), inWeek(2)], frozen, NOW)
    expect(r.streak).toBe(2)
    expect(r.weeks.at(-2)!.state).toBe('frozen')
  })
  it('des conditions adaptées existaient mais pas de session : semaine manquée', () => {
    const adapted = new Map([[weekStart(W0 - 1), true]])
    const r = weekStates([inWeek(0), inWeek(2)], adapted, NOW)
    expect(r.weeks.at(-2)!.state).toBe('missed')
    expect(r.streak).toBe(1)
  })
  it('une session au-dessus du niveau ne valide pas la semaine', () => {
    expect(weekStates([inWeek(0, true)], new Map(), NOW).weeks.at(-1)!.state).toBe(
      'pending',
    )
  })
})

describe('badges', () => {
  const s = (spotId: string, iso: string, rating: number | null = null) => ({
    spotId,
    startedAt: Date.parse(iso),
    rating,
  })
  it('première session', () => {
    expect([...earnedBadges([s('a', '2026-06-10T12:00:00Z')], 0)]).toEqual([
      'premiere-session',
    ])
  })
  it('lève-tôt (avant 7 h à Paris) et hiver', () => {
    const e = earnedBadges([s('a', '2026-12-10T05:00:00Z')], 0) // 6 h à Paris, décembre
    expect(e.has('leve-tot')).toBe(true)
    expect(e.has('hiver-au-large')).toBe(true)
    expect(earnedBadges([s('a', '2026-07-10T05:00:00Z')], 0).has('leve-tot')).toBe(false) // 7 h en été
  })
  it('5 et 10 spots, quiver ×3, lecteur de houle, 50 sessions', () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      s(`spot${i}`, '2026-06-10T12:00:00Z', 4),
    )
    const e = earnedBadges(many, 3)
    for (const id of ['cinq-spots', 'dix-spots', 'quiver-x3', 'lecteur-de-houle'])
      expect(e.has(id)).toBe(true)
    expect(e.has('cinquante-sessions')).toBe(false)
    expect(
      earnedBadges(
        Array.from({ length: 50 }, () => s('a', '2026-06-10T12:00:00Z')),
        0,
      ).has('cinquante-sessions'),
    ).toBe(true)
  })
})
