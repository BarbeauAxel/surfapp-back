import { and, eq, gte } from 'drizzle-orm'
import type { Db } from '../db/client'
import { surfSessions, userBadges, userQuests, userWeeks } from '../db/schema'
import { weekStart } from '../lib/time'
import { LESSONS, QUESTS, BADGES } from './config'
import { questsDaysLeft, rankFor, weekStates } from './compute'

/** Série hebdomadaire courante (pour /api/me). */
export async function streakFor(
  db: Db,
  userId: string,
  now = Date.now(),
): Promise<number> {
  const [sessions, weeks] = await loadHistory(db, userId)
  return weekStates(sessions, weeks, now).streak
}

async function loadHistory(db: Db, userId: string) {
  const [sessions, weekRows] = await Promise.all([
    db
      .select({
        spotId: surfSessions.spotId,
        boardId: surfSessions.boardId,
        startedAt: surfSessions.startedAt,
        rating: surfSessions.rating,
        xpAwarded: surfSessions.xpAwarded,
        aboveLevel: surfSessions.aboveLevel,
      })
      .from(surfSessions)
      .where(eq(surfSessions.userId, userId))
      .limit(3000),
    db.select().from(userWeeks).where(eq(userWeeks.userId, userId)),
  ])
  return [sessions, new Map(weekRows.map((w) => [w.weekStart, w.hadAdapted]))] as const
}

/** Enregistre qu'il existait des conditions adaptées cette semaine (n'écrit que si ça change). */
export async function noteAdaptedWeek(
  db: Db,
  userId: string,
  now: number,
  adapted: boolean,
) {
  const w = weekStart(now)
  const row = await db
    .select()
    .from(userWeeks)
    .where(and(eq(userWeeks.userId, userId), eq(userWeeks.weekStart, w)))
    .get()
  if (row && (row.hadAdapted || !adapted)) return
  await db
    .insert(userWeeks)
    .values({ userId, weekStart: w, hadAdapted: adapted })
    .onConflictDoUpdate({
      target: [userWeeks.userId, userWeeks.weekStart],
      set: { hadAdapted: adapted },
    })
}

/** Réponse GET /api/progress. */
export async function buildProgress(db: Db, userId: string, now = Date.now()) {
  const [[sessions, adapted], quests, badges] = await Promise.all([
    loadHistory(db, userId),
    db
      .select()
      .from(userQuests)
      .where(
        and(eq(userQuests.userId, userId), gte(userQuests.weekStart, weekStart(now))),
      ),
    db.select().from(userBadges).where(eq(userBadges.userId, userId)),
  ])
  const xp = sessions.reduce((n, s) => n + s.xpAwarded, 0)
  const { weeks, streak, record } = weekStates(sessions, adapted, now)
  const doneQuests = new Set(
    quests.filter((q) => q.completedAt !== null).map((q) => q.questId),
  )
  const unlocked = new Set(badges.map((b) => b.badgeId))
  const dayOfYear = Math.floor(
    (now - Date.UTC(new Date(now).getUTCFullYear(), 0, 0)) / 86_400_000,
  )
  return {
    ...rankFor(xp),
    streakWeeks: streak,
    streakRecord: record,
    weeks: weeks.map((w) => ({ label: w.label, state: w.state })),
    questsDaysLeft: questsDaysLeft(now),
    quests: QUESTS.map((q) => ({
      id: q.id,
      title: q.title,
      subtitle: q.subtitle,
      xp: q.xp,
      done: doneQuests.has(q.id),
    })),
    badges: BADGES.map((b) => ({
      id: b.id,
      name: b.name,
      short: b.short,
      unlocked: unlocked.has(b.id),
    })),
    dailyLesson: LESSONS[dayOfYear % LESSONS.length]!,
  }
}
