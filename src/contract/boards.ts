import { z } from '@hono/zod-openapi'
import { BoardTypeSchema } from './common'

export const BoardSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    type: BoardTypeSchema,
    volumeL: z.number(),
    dimensions: z
      .string()
      .openapi({ description: 'Ex. « 5\'10" × 19 1/2 × 2 1/4 » ; vide si inconnues' }),
    fins: z.string(),
    isMain: z.boolean(),
    lengthIn: z.number().nullable(),
    widthIn: z.number().nullable(),
    thicknessIn: z.number().nullable(),
  })
  .openapi('Board')

export const CreateBoardSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    type: BoardTypeSchema,
    volumeL: z.number().min(5).max(200),
    lengthIn: z.number().min(30).max(180).nullish(),
    widthIn: z.number().min(10).max(40).nullish(),
    thicknessIn: z.number().min(1).max(8).nullish(),
    fins: z.string().trim().max(60).optional(),
    isMain: z.boolean().optional(),
  })
  .openapi('CreateBoard')

export const UpdateBoardSchema = CreateBoardSchema.partial().openapi('UpdateBoard')
