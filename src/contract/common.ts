import { z } from '@hono/zod-openapi'

export const ErrorSchema = z
  .object({ error: z.object({ code: z.string(), message: z.string() }) })
  .openapi('Error')

export const QualitySchema = z.enum(['poor', 'ok', 'good', 'great']).openapi('Quality')
export const WindRelationSchema = z
  .enum(['offshore', 'side', 'onshore'])
  .openapi('WindRelation')
export const FacadeSchema = z
  .enum(['manche', 'atlantique', 'mediterranee'])
  .openapi('Facade')
export const SkillLevelSchema = z
  .enum(['debutant', 'intermediaire', 'confirme', 'expert'])
  .openapi('SkillLevel')
export const SurfingSinceSchema = z
  .enum(['jamais', 'moins-1-an', '1-3-ans', 'plus-3-ans'])
  .openapi('SurfingSince')
export const BoardTypeSchema = z
  .enum(['mousse', 'longboard', 'mid-length', 'fish', 'shortboard', 'gun'])
  .openapi('BoardType')

/** Réponses d'erreur communes, à étaler dans `responses`. */
export const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErrorSchema } },
})

export const commonErrors = {
  400: errorResponse('Requête invalide'),
} as const

export const authErrors = {
  401: errorResponse('Non authentifié'),
} as const

export const bearerSecurity = [{ bearerAuth: [] }]

/** Instant ISO 8601 (paramètre « at »). */
export const AtQuery = z
  .string()
  .datetime({ offset: true })
  .optional()
  .openapi({
    description: 'Instant ISO 8601 (défaut : maintenant)',
    example: '2026-12-10T14:00:00Z',
  })
