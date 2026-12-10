import { z } from '@hono/zod-openapi'

export const QuestSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    subtitle: z.string(),
    xp: z.number().int(),
    done: z.boolean(),
  })
  .openapi('Quest')

export const BadgeSchema = z
  .object({ id: z.string(), name: z.string(), short: z.string(), unlocked: z.boolean() })
  .openapi('Badge')

export const WeekStatusSchema = z
  .object({
    label: z.string(),
    state: z.enum(['done', 'frozen', 'pending', 'missed']).openapi({
      description:
        '« missed » : semaine passée sans session alors que des conditions adaptées existaient (écart avec le front)',
    }),
  })
  .openapi('WeekStatus')

export const ProgressSchema = z
  .object({
    rank: z.number().int(),
    rankTitle: z.string(),
    xp: z.number().int(),
    xpNextLevel: z.number().int(),
    streakWeeks: z.number().int(),
    streakRecord: z.number().int(),
    weeks: z.array(WeekStatusSchema),
    questsDaysLeft: z.number().int(),
    quests: z.array(QuestSchema),
    badges: z.array(BadgeSchema),
    dailyLesson: z.object({
      id: z.string(),
      title: z.string(),
      minutes: z.number().int(),
    }),
  })
  .openapi('Progress')

export const CreateSessionSchema = z
  .object({
    spotId: z.string().min(1).max(80),
    boardId: z.string().nullish(),
    startedAt: z.string().datetime({ offset: true }).optional(),
    durationMin: z.number().int().min(5).max(480).default(60),
    rating: z.number().int().min(1).max(5).nullish(),
    notes: z.string().trim().max(1000).nullish(),
  })
  .openapi('CreateSession')

export const SurfSessionSchema = z
  .object({
    id: z.string(),
    spotId: z.string(),
    spotName: z.string(),
    boardId: z.string().nullable(),
    startedAt: z.string().datetime(),
    durationMin: z.number().int(),
    rating: z.number().int().nullable(),
    notes: z.string().nullable(),
    xpAwarded: z.number().int(),
    aboveLevel: z.boolean(),
  })
  .openapi('SurfSession')

export const SessionResultSchema = z
  .object({
    session: SurfSessionSchema,
    xpAwarded: z.number().int(),
    newBadges: z.array(BadgeSchema),
    completedQuests: z.array(QuestSchema),
    progress: ProgressSchema,
  })
  .openapi('SessionResult')
