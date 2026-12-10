import { ApiError } from './errors'

/**
 * Limiteur à fenêtre fixe dans D1. Incrémente puis refuse au-delà de `limit`.
 * Renvoie le nombre de secondes avant la prochaine fenêtre quand c'est refusé.
 */
export async function checkRateLimit(
  db: D1Database,
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?1, 1, ?2)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN window_start <= ?2 - ?3 THEN 1 ELSE count + 1 END,
         window_start = CASE WHEN window_start <= ?2 - ?3 THEN ?2 ELSE window_start END
       RETURNING count, window_start`,
    )
    .bind(key, now, windowMs)
    .first<{ count: number; window_start: number }>()
  const count = row?.count ?? 1
  const start = row?.window_start ?? now
  return {
    allowed: count <= limit,
    retryAfterSec: Math.max(1, Math.ceil((start + windowMs - now) / 1000)),
  }
}

/** Lève une 429 si la limite est dépassée. */
export async function enforceRateLimit(
  db: D1Database,
  key: string,
  limit: number,
  windowMs: number,
  message = 'Trop de tentatives. Réessaie dans quelques instants.',
) {
  const r = await checkRateLimit(db, key, limit, windowMs)
  if (!r.allowed)
    throw new ApiError(429, 'trop_de_requetes', message, {
      'Retry-After': String(r.retryAfterSec),
    })
}
