import { DAY, isoWeek, paris, weekStart } from '../lib/time'
import {
  BADGES,
  BADGE_RULES,
  QUESTS,
  RANKS,
  WEEKS_SHOWN,
  XP_RULES,
  type QuestDef,
} from './config'

export interface SessionLite {
  spotId: string
  boardId: string | null
  startedAt: number
  rating: number | null
  xpAwarded: number
  aboveLevel: boolean
}

export function rankFor(xp: number) {
  let current = RANKS[0]!
  for (const r of RANKS) if (xp >= r.minXp) current = r
  const next = RANKS.find((r) => r.minXp > xp)
  // Au dernier rang, le « prochain palier » prolonge simplement l'échelle.
  const xpNextLevel = next ? next.minXp : current.minXp + 600
  return { rank: current.rank, rankTitle: current.title, xp, xpNextLevel }
}

export type WeekState = 'done' | 'frozen' | 'pending' | 'missed'

/**
 * États des dernières semaines. `adaptedWeeks` : semaines où des conditions adaptées existaient
 * (true) ou non (false) ; une semaine absente est inconnue (= pas un gel).
 */
export function weekStates(
  sessions: Pick<SessionLite, 'startedAt' | 'aboveLevel'>[],
  adaptedWeeks: Map<number, boolean>,
  now: number,
  count = WEEKS_SHOWN,
) {
  const done = new Set(
    sessions.filter((s) => !s.aboveLevel).map((s) => weekStart(s.startedAt)),
  )
  const current = weekStart(now)
  const stateOf = (w: number): WeekState =>
    done.has(w)
      ? 'done'
      : w === current
        ? 'pending'
        : adaptedWeeks.get(w) === false
          ? 'frozen'
          : 'missed'
  const shown = Array.from({ length: count }, (_, i) => {
    const w = weekStart(current - 7 * DAY * (count - 1 - i) + 12 * 3_600_000)
    return { weekStart: w, label: `S${isoWeek(w + 3 * DAY)}`, state: stateOf(w) }
  })

  // Série en cours (en remontant) et record (en descendant depuis la première session).
  let currentStreak = 0
  for (let w = current; w > current - 160 * 7 * DAY; w = weekStart(w - 1)) {
    const st = stateOf(w)
    if (st === 'done') currentStreak++
    else if (st === 'missed') break
    // pending (semaine en cours) et frozen n'interrompent ni n'allongent
  }
  const first = Math.min(current, ...[...done])
  let run = 0
  let record = 0
  for (let w = first; w <= current; w = weekStart(w + 8 * DAY)) {
    const st = stateOf(w)
    if (st === 'done') record = Math.max(record, ++run)
    else if (st === 'missed') run = 0
  }
  return { weeks: shown, streak: currentStreak, record: Math.max(record, currentStreak) }
}

/** Jours restants avant la prochaine semaine de quêtes (lundi, UTC). */
export const questsDaysLeft = (now: number) =>
  Math.max(1, Math.ceil((weekStart(now) + 7 * DAY - now) / DAY))

export interface SessionQuestInput {
  aboveLevel: boolean
  risingTide: boolean
  boardId: string | null
  rating: number | null
  boardAlreadyUsed: boolean
  spotAlreadyVisited: boolean
  alreadyDone: Set<string>
}

/** Quêtes de la semaine accomplies par cette session. Rien si le spot dépasse le niveau. */
export function questsCompleted(i: SessionQuestInput): QuestDef[] {
  if (i.aboveLevel) return []
  const hit = (id: string) =>
    ({
      'q-maree-montante': i.risingTide,
      'q-autre-planche': i.boardId !== null && i.rating !== null && !i.boardAlreadyUsed,
      'q-nouveau-spot': !i.spotAlreadyVisited,
    })[id] ?? false
  return QUESTS.filter((q) => !i.alreadyDone.has(q.id) && hit(q.id))
}

/** XP de base et bonus d'une session ; les bonus sont réservés aux spots à son niveau. */
export function sessionXp(i: {
  aboveLevel: boolean
  durationMin: number
  rating: number | null
  spotAlreadyVisited: boolean
  sessionsToday: number
}): { base: number; bonus: number } {
  if (i.sessionsToday >= XP_RULES.maxRewardedSessionsPerDay) return { base: 0, bonus: 0 }
  if (i.aboveLevel) return { base: XP_RULES.base, bonus: 0 }
  let bonus = 0
  if (i.durationMin >= XP_RULES.longSessionMin) bonus += XP_RULES.longSessionBonus
  if (i.rating !== null) bonus += XP_RULES.ratedBonus
  if (!i.spotAlreadyVisited) bonus += XP_RULES.newSpotBonus
  return { base: XP_RULES.base, bonus }
}

/** Badges débloqués d'après l'historique complet (la nouvelle session incluse). */
export function earnedBadges(
  sessions: Pick<SessionLite, 'spotId' | 'startedAt' | 'rating'>[],
  boardCount: number,
): Set<string> {
  const R = BADGE_RULES
  const earned = new Set<string>()
  const spots = new Set(sessions.map((s) => s.spotId))
  if (sessions.length >= 1) earned.add('premiere-session')
  if (sessions.some((s) => paris(s.startedAt).hour < R.earlyHour)) earned.add('leve-tot')
  if (sessions.filter((s) => s.rating !== null).length >= R.ratedSessions)
    earned.add('lecteur-de-houle')
  if (spots.size >= R.spotsSmall) earned.add('cinq-spots')
  if (
    sessions.some((s) =>
      R.winterMonths.includes(Number(paris(s.startedAt).date.slice(5, 7))),
    )
  )
    earned.add('hiver-au-large')
  if (boardCount >= R.quiver) earned.add('quiver-x3')
  if (spots.size >= R.spotsBig) earned.add('dix-spots')
  if (sessions.length >= R.sessionsBig) earned.add('cinquante-sessions')
  return earned
}

export const badgeDefs = BADGES
