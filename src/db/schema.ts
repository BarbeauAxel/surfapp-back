import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

// Convention : tous les horodatages sont des entiers en millisecondes epoch UTC.

export const SKILL_LEVELS = ['debutant', 'intermediaire', 'confirme', 'expert'] as const
export const SURFING_SINCE = ['jamais', 'moins-1-an', '1-3-ans', 'plus-3-ans'] as const
export const FACADES = ['manche', 'atlantique', 'mediterranee'] as const
export const BREAK_TYPES = ['beach', 'reef', 'point'] as const
export const TIDE_LEVELS = ['low', 'mid', 'high', 'all'] as const
export const TIDE_MOVES = ['rising', 'falling', 'any'] as const
export const BOARD_TYPES = [
  'mousse',
  'longboard',
  'mid-length',
  'fish',
  'shortboard',
  'gun',
] as const
export const QUALITIES = ['poor', 'ok', 'good', 'great'] as const
export const WIND_RELATIONS = ['offshore', 'side', 'onshore'] as const
/** Valeur extensible : « apple » pourra s'ajouter sans migration. */
export const AUTH_PROVIDERS = ['email', 'google'] as const

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').unique(),
  displayName: text('display_name'),
  birthYear: integer('birth_year'),
  heightCm: integer('height_cm'),
  weightKg: real('weight_kg'),
  surfingSince: text('surfing_since', { enum: SURFING_SINCE }),
  level: text('level', { enum: SKILL_LEVELS }).notNull().default('debutant'),
  homeLat: real('home_lat'),
  homeLon: real('home_lon'),
  homeLabel: text('home_label'),
  homeRegionId: text('home_region_id'),
  maxDistanceKm: integer('max_distance_km').notNull().default(100),
  notificationsEnabled: integer('notifications_enabled', { mode: 'boolean' })
    .notNull()
    .default(false),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
})

export const authIdentities = sqliteTable(
  'auth_identities',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    subject: text('subject').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [uniqueIndex('auth_identities_provider_subject').on(t.provider, t.subject)],
)

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    createdAt: integer('created_at').notNull(),
    expiresAt: integer('expires_at').notNull(),
    lastUsedAt: integer('last_used_at').notNull(),
  },
  (t) => [index('sessions_user').on(t.userId)],
)

export const emailChallenges = sqliteTable(
  'email_challenges',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    codeHash: text('code_hash').notNull(),
    linkTokenHash: text('link_token_hash').notNull().unique(),
    expiresAt: integer('expires_at').notNull(),
    attempts: integer('attempts').notNull().default(0),
    consumedAt: integer('consumed_at'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('email_challenges_email').on(t.email)],
)

export const loginTickets = sqliteTable('login_tickets', {
  ticketHash: text('ticket_hash').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at').notNull(),
  usedAt: integer('used_at'),
})

/** État d'une connexion Google en cours (state + PKCE), valable 10 minutes. */
export const oauthStates = sqliteTable('oauth_states', {
  state: text('state').primaryKey(),
  codeVerifier: text('code_verifier').notNull(),
  redirect: text('redirect'),
  expiresAt: integer('expires_at').notNull(),
})

export const rateLimits = sqliteTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStart: integer('window_start').notNull(),
})

export const regions = sqliteTable('regions', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  facade: text('facade', { enum: FACADES }).notNull(),
  lat: real('lat').notNull(),
  lon: real('lon').notNull(),
})

export const spots = sqliteTable(
  'spots',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    town: text('town').notNull(),
    regionId: text('region_id')
      .notNull()
      .references(() => regions.id),
    lat: real('lat').notNull(),
    lon: real('lon').notNull(),
    forecastLat: real('forecast_lat').notNull(),
    forecastLon: real('forecast_lon').notNull(),
    /** Direction (degrés) vers laquelle la plage fait face. */
    facingDeg: integer('facing_deg').notNull(),
    swellWindowMinDeg: integer('swell_window_min_deg').notNull(),
    swellWindowMaxDeg: integer('swell_window_max_deg').notNull(),
    breakType: text('break_type', { enum: BREAK_TYPES }).notNull(),
    difficulty: integer('difficulty').notNull(),
    beginnerFriendly: integer('beginner_friendly', { mode: 'boolean' }).notNull(),
    idealTide: text('ideal_tide', { enum: TIDE_LEVELS }).notNull(),
    idealTideMove: text('ideal_tide_move', { enum: TIDE_MOVES }).notNull().default('any'),
    tideNegligible: integer('tide_negligible', { mode: 'boolean' })
      .notNull()
      .default(false),
    verified: integer('verified', { mode: 'boolean' }).notNull().default(false),
    notes: text('notes'),
  },
  (t) => [index('spots_region').on(t.regionId)],
)

export const forecasts = sqliteTable(
  'forecasts',
  {
    spotId: text('spot_id')
      .notNull()
      .references(() => spots.id, { onDelete: 'cascade' }),
    time: integer('time').notNull(),
    waveHeight: real('wave_height'),
    swellHeight: real('swell_height'),
    swellPeriod: real('swell_period'),
    swellDirection: real('swell_direction'),
    windSpeed: real('wind_speed'),
    windDirection: real('wind_direction'),
    windGusts: real('wind_gusts'),
    seaLevel: real('sea_level'),
    waterTemp: real('water_temp'),
    fetchedAt: integer('fetched_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.spotId, t.time] })],
)

export const spotScores = sqliteTable(
  'spot_scores',
  {
    spotId: text('spot_id')
      .notNull()
      .references(() => spots.id, { onDelete: 'cascade' }),
    time: integer('time').notNull(),
    score: real('score').notNull(),
    quality: text('quality', { enum: QUALITIES }).notNull(),
    effectiveWaveMin: real('effective_wave_min').notNull(),
    effectiveWaveMax: real('effective_wave_max').notNull(),
    windRelation: text('wind_relation', { enum: WIND_RELATIONS }).notNull(),
    /** JSON : { positive: boolean, text: string }[] */
    reasons: text('reasons').notNull(),
    computedAt: integer('computed_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.spotId, t.time] })],
)

export const tideExtremes = sqliteTable(
  'tide_extremes',
  {
    spotId: text('spot_id')
      .notNull()
      .references(() => spots.id, { onDelete: 'cascade' }),
    time: integer('time').notNull(),
    type: text('type', { enum: ['high', 'low'] }).notNull(),
    height: real('height').notNull(),
  },
  (t) => [primaryKey({ columns: [t.spotId, t.time] })],
)

export const ingestState = sqliteTable('ingest_state', {
  id: integer('id').primaryKey(),
  /** Indice du prochain spot à traiter (round-robin). */
  cursor: integer('cursor').notNull().default(0),
  lastRunAt: integer('last_run_at'),
  lastSuccessAt: integer('last_success_at'),
  lastError: text('last_error'),
})

export const boards = sqliteTable(
  'boards',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type', { enum: BOARD_TYPES }).notNull(),
    lengthIn: real('length_in'),
    widthIn: real('width_in'),
    thicknessIn: real('thickness_in'),
    volumeL: real('volume_l').notNull(),
    fins: text('fins'),
    isMain: integer('is_main', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    index('boards_user').on(t.userId),
    // Garantie côté base : une seule planche principale par utilisateur.
    uniqueIndex('boards_one_main_per_user')
      .on(t.userId)
      .where(sql`is_main = 1`),
  ],
)

export const favorites = sqliteTable(
  'favorites',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    spotId: text('spot_id')
      .notNull()
      .references(() => spots.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.spotId] })],
)

export const surfSessions = sqliteTable(
  'surf_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    spotId: text('spot_id')
      .notNull()
      .references(() => spots.id),
    boardId: text('board_id').references(() => boards.id, { onDelete: 'set null' }),
    startedAt: integer('started_at').notNull(),
    durationMin: integer('duration_min').notNull(),
    rating: integer('rating'),
    notes: text('notes'),
    xpAwarded: integer('xp_awarded').notNull(),
    aboveLevel: integer('above_level', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('surf_sessions_user').on(t.userId, t.startedAt)],
)

export const userQuests = sqliteTable(
  'user_quests',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    questId: text('quest_id').notNull(),
    /** Lundi 00:00 UTC de la semaine concernée (ms). */
    weekStart: integer('week_start').notNull(),
    completedAt: integer('completed_at'),
  },
  (t) => [primaryKey({ columns: [t.userId, t.questId, t.weekStart] })],
)

export const userBadges = sqliteTable(
  'user_badges',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    badgeId: text('badge_id').notNull(),
    unlockedAt: integer('unlocked_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.badgeId] })],
)

/**
 * Semaines pour lesquelles des conditions adaptées au niveau existaient dans la zone de
 * l'utilisateur (relevé à chaque consultation) : sert à « geler » la série hebdomadaire.
 */
export const userWeeks = sqliteTable(
  'user_weeks',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    weekStart: integer('week_start').notNull(),
    hadAdapted: integer('had_adapted', { mode: 'boolean' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.weekStart] })],
)
