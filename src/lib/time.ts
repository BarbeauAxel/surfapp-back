import { INGEST_DEFAULTS } from '../ingest/config'

export const HOUR = 3_600_000
export const DAY = 24 * HOUR
export const SLOT_HOURS = INGEST_DEFAULTS.slotHoursUtc

/** Créneau stocké le plus proche d'un instant (ms). */
export function nearestSlot(at: number): number {
  const day0 = Math.floor(at / DAY) * DAY
  let best = day0
  let bestDiff = Infinity
  for (let d = -1; d <= 1; d++)
    for (const h of SLOT_HOURS) {
      const t = day0 + d * DAY + h * HOUR
      const diff = Math.abs(t - at)
      if (diff < bestDiff) {
        best = t
        bestDiff = diff
      }
    }
  return best
}

/** Créneaux stockés dans [from, to]. */
export function slotsBetween(from: number, to: number): number[] {
  const out: number[] = []
  const day0 = Math.floor(from / DAY) * DAY
  for (let t0 = day0; t0 <= to; t0 += DAY)
    for (const h of SLOT_HOURS) {
      const t = t0 + h * HOUR
      if (t >= from && t <= to) out.push(t)
    }
  return out
}

/** Lundi 00:00 UTC de la semaine contenant t. */
export function weekStart(t: number): number {
  const d = new Date(t)
  const dow = (d.getUTCDay() + 6) % 7 // lundi = 0
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow)
}

/** Numéro de semaine ISO (S50). */
export function isoWeek(t: number): number {
  const d = new Date(
    Date.UTC(
      new Date(t).getUTCFullYear(),
      new Date(t).getUTCMonth(),
      new Date(t).getUTCDate(),
    ),
  )
  const day = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - day)
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1)
  return Math.ceil(((d.getTime() - yearStart) / DAY + 1) / 7)
}

const PARIS = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  weekday: 'short',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export interface ParisParts {
  /** AAAA-MM-JJ local */
  date: string
  weekday: string
  hour: number
  minute: number
}

/** Heure locale française d'un instant. */
export function paris(t: number): ParisParts {
  const p: Record<string, string> = {}
  for (const part of PARIS.formatToParts(new Date(t))) p[part.type] = part.value
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    weekday: p.weekday!,
    hour: Number(p.hour),
    minute: Number(p.minute),
  }
}

export const hhmm = (t: number) => {
  const p = paris(t)
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
}
