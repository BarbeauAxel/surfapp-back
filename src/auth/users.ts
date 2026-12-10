import { and, eq } from 'drizzle-orm'
import type { Db } from '../db/client'
import { authIdentities, users } from '../db/schema'

/**
 * Retrouve ou crée l'utilisateur d'une identité (provider, subject).
 * `linkByEmail` : relie à un compte existant de même e-mail (uniquement si l'e-mail est vérifié).
 */
export async function findOrCreateUser(
  db: Db,
  p: {
    provider: string
    subject: string
    email: string | null
    displayName?: string | null
    linkByEmail: boolean
  },
  now = Date.now(),
) {
  const ident = await db
    .select({ userId: authIdentities.userId })
    .from(authIdentities)
    .where(
      and(eq(authIdentities.provider, p.provider), eq(authIdentities.subject, p.subject)),
    )
    .get()
  if (ident)
    return (await db.select().from(users).where(eq(users.id, ident.userId)).get())!

  const existing =
    p.linkByEmail && p.email
      ? await db.select().from(users).where(eq(users.email, p.email)).get()
      : undefined
  if (existing) {
    await db.insert(authIdentities).values({
      userId: existing.id,
      provider: p.provider,
      subject: p.subject,
      createdAt: now,
    })
    return existing
  }

  const id = crypto.randomUUID()
  // L'e-mail unique ne doit pas entrer en conflit avec un compte non relié.
  const emailTaken = p.email
    ? !!(await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, p.email))
        .get())
    : false
  await db.batch([
    db.insert(users).values({
      id,
      email: emailTaken ? null : p.email,
      displayName: p.displayName ?? null,
      level: 'debutant',
      maxDistanceKm: 100,
      notificationsEnabled: false,
      createdAt: now,
      updatedAt: now,
    }),
    db
      .insert(authIdentities)
      .values({ userId: id, provider: p.provider, subject: p.subject, createdAt: now }),
  ])
  return (await db.select().from(users).where(eq(users.id, id)).get())!
}
