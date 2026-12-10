import { eq } from 'drizzle-orm'
import type { Db } from '../db/client'
import { boards } from '../db/schema'
import {
  rankBoards,
  rentalAdvice,
  type BoardRecommendation,
  type WaveContext,
} from '../engine'
import type { Viewer } from './viewer'

const DEFAULT_WEIGHT_KG = 70

/**
 * Classement des planches du viewer pour des conditions ; sans planche (ou sans profil),
 * conseil de location. `rental: true` indique que ce n'est pas une planche de l'utilisateur.
 */
export async function buildBoardAdvice(
  db: Db,
  viewer: Viewer,
  ctx: WaveContext,
): Promise<{ items: BoardRecommendation[]; rental: boolean }> {
  const level = viewer.level ?? 'intermediaire'
  const weightKg = viewer.weightKg ?? DEFAULT_WEIGHT_KG
  const mine = viewer.userId
    ? await db.select().from(boards).where(eq(boards.userId, viewer.userId))
    : []
  if (mine.length > 0)
    return {
      items: rankBoards(
        mine.map((b) => ({ id: b.id, name: b.name, type: b.type, volumeL: b.volumeL })),
        ctx,
        { level, weightKg },
      ),
      rental: false,
    }
  const r = rentalAdvice(ctx, { level, weightKg })
  return {
    rental: true,
    items: [
      {
        boardId: 'rental',
        boardName: `${r.label} à louer`,
        volumeL: r.volumeL,
        matchPct: 100,
        why: r.why,
      },
    ],
  }
}
