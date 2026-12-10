import { env } from 'cloudflare:workers'
import seedSql from '../seed/seed.sql?raw'

/** Insère les régions et spots de référence (idempotent). */
export async function seedReference() {
  const statements = seedSql
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('--'))
    .map((l) => env.DB.prepare(l))
  await env.DB.batch(statements)
}
