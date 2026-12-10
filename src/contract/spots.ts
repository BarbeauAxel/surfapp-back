import { z } from '@hono/zod-openapi'
import {
  FacadeSchema,
  QualitySchema,
  SkillLevelSchema,
  WindRelationSchema,
} from './common'

export const RegionSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    facade: FacadeSchema,
    latitude: z.number(),
    longitude: z.number(),
    spotCount: z.number().int(),
  })
  .openapi('Region')

export const SpotSummarySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    town: z.string(),
    regionId: z.string(),
    latitude: z.number(),
    longitude: z.number(),
    score: z
      .number()
      .nullable()
      .openapi({
        description: '0–10 ; null tant que les prévisions ne sont pas encore calculées',
      }),
    quality: QualitySchema.nullable(),
    waveMin: z.number().nullable(),
    waveMax: z.number().nullable(),
    wind: WindRelationSchema.nullable(),
    beginnerFriendly: z.boolean(),
    aboveLevel: z.boolean().openapi({ description: 'Faux si le niveau est inconnu' }),
    favorite: z.boolean(),
    distanceKm: z
      .number()
      .nullable()
      .openapi({ description: 'Null si aucun lieu de référence' }),
  })
  .openapi('SpotSummary')

export const ScoreReasonSchema = z
  .object({ positive: z.boolean(), text: z.string() })
  .openapi('ScoreReason')

export const ForecastSlotSchema = z
  .object({ hour: z.string(), waveHeight: z.number(), quality: QualitySchema })
  .openapi('ForecastSlot')

export const ForecastDaySchema = z
  .object({ label: z.string(), slots: z.array(ForecastSlotSchema) })
  .openapi('ForecastDay')

export const TideExtremeSchema = z
  .object({
    time: z.string().datetime(),
    type: z.enum(['high', 'low']),
    height: z.number(),
  })
  .openapi('TideExtreme')

export const TideInfoSchema = z
  .object({
    lowTime: z
      .string()
      .openapi({ description: 'HH:mm (Europe/Paris) ; vide si indisponible' }),
    lowHeight: z.number(),
    highTime: z.string(),
    highHeight: z.number(),
    coefficient: z
      .number()
      .int()
      .nullable()
      .openapi({ description: 'Non calculé en v0 : toujours null' }),
    negligible: z.boolean(),
    idealWindow: z.string(),
    idealStart: z
      .string()
      .openapi({ description: 'HH:mm (Europe/Paris) ; vide si sans objet' }),
    idealEnd: z.string(),
    extremes: z
      .array(TideExtremeSchema)
      .openapi({ description: 'Extrema du jour (en plus du front)' }),
  })
  .openapi('TideInfo')

export const BoardRecommendationSchema = z
  .object({
    boardId: z
      .string()
      .openapi({ description: '« rental » pour un conseil de location' }),
    boardName: z.string(),
    volumeL: z.number(),
    matchPct: z.number().int(),
    why: z.string(),
  })
  .openapi('BoardRecommendation')

export const SpotDetailSchema = SpotSummarySchema.extend({
  breakType: z.string(),
  levelLabel: z.string(),
  reasons: z.array(ScoreReasonSchema),
  swellHeight: z.number().nullable(),
  swellPeriod: z.number().nullable(),
  swellDirection: z.string(),
  swellDegrees: z.number().nullable(),
  windSpeed: z.number().nullable(),
  windDirection: z.string(),
  windDegrees: z.number().nullable(),
  waterTemp: z.number().nullable(),
  wetsuit: z.string(),
  waveSizeLabel: z.string(),
  forecast: z.array(ForecastDaySchema),
  tide: TideInfoSchema,
  bestBoard: BoardRecommendationSchema.nullable().openapi({
    description: 'Null si le profil (poids) est inconnu',
  }),
  forecastAt: z
    .string()
    .datetime()
    .nullable()
    .openapi({ description: 'Créneau utilisé pour les conditions actuelles' }),
}).openapi('SpotDetail')

export const TideStateSchema = z
  .enum(['rising', 'falling', 'high', 'low'])
  .openapi('TideState')

export const BestChoiceSchema = z
  .object({
    spot: SpotSummarySchema,
    windSpeed: z.number(),
    windDirection: z.string(),
    tideState: TideStateSchema,
    boardName: z.string(),
    boardHint: z.string(),
  })
  .openapi('BestChoice')

export const BoardRankingSchema = z
  .object({
    context: z.object({
      periodLabel: z.string(),
      spotName: z.string(),
      waveMin: z.number(),
      waveMax: z.number(),
      swellPeriod: z.number(),
    }),
    items: z.array(BoardRecommendationSchema),
  })
  .openapi('BoardRanking')

/** Paramètres de personnalisation des routes publiques (sans jeton). */
export const PersonalizationQuery = z.object({
  level: SkillLevelSchema.optional().openapi({ description: 'Niveau, si pas de jeton' }),
  lat: z.coerce
    .number()
    .min(-90)
    .max(90)
    .optional()
    .openapi({ description: 'Latitude de référence, si pas de jeton' }),
  lon: z.coerce.number().min(-180).max(180).optional(),
})
