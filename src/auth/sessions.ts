import { eq } from 'drizzle-orm'
import type { Db } from '../db/client'
import { sessions, users } from '../db/schema'
import { randomToken, sha256Hex } from '../lib/crypto'
import { DAY } from '../lib/time'
import type { AuthUser } from '../types'

export const SESSION_TTL_MS = 30 * DAY
/** La date d'activité n'est réécrite qu'au plus une fois par jour (économie d'écritures D1). */
const TOUCH_AFTER_MS = DAY

/** Crée une session ; seul le hachage SHA-256 du jeton est stocké. */
export async function createSession(db: Db, userId: string, now = Date.now()) {
  const token = randomToken(32)
  await db.insert(sessions).values({
    id: crypto.randomUUID(),
    userId,
    tokenHash: await sha256Hex(token),
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
    lastUsedAt: now,
  })
  return { token, expiresAt: now + SESSION_TTL_MS }
}

/** Retrouve l'utilisateur d'un jeton, prolonge la session (expiration glissante de 30 jours). */
export async function authenticate(
  db: Db,
  token: string,
  now = Date.now(),
): Promise<{ user: AuthUser; sessionId: string } | null> {
  const hash = await sha256Hex(token)
  const row = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, hash))
    .get()
  if (!row || row.session.expiresAt <= now) return null
  if (now - row.session.lastUsedAt > TOUCH_AFTER_MS)
    await db
      .update(sessions)
      .set({ lastUsedAt: now, expiresAt: now + SESSION_TTL_MS })
      .where(eq(sessions.id, row.session.id))
  return { user: row.user, sessionId: row.session.id }
}

export async function revokeSession(db: Db, sessionId: string) {
  await db.delete(sessions).where(eq(sessions.id, sessionId))
}
