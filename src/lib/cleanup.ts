import { DAY, HOUR } from './time'

/** Purge les données éphémères périmées (états OAuth, tickets, défis e-mail, sessions, compteurs). */
export async function cleanupExpired(db: D1Database, now = Date.now()) {
  await db.batch([
    db.prepare('DELETE FROM oauth_states WHERE expires_at < ?').bind(now),
    db.prepare('DELETE FROM login_tickets WHERE expires_at < ?').bind(now),
    db.prepare('DELETE FROM email_challenges WHERE expires_at < ?').bind(now - HOUR),
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    db.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(now - DAY),
  ])
}
