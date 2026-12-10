import { LEVEL_CONFIG } from './config'
import type { SkillLevel, SpotGeo } from './types'

/** Vrai si la taille effective ou la difficulté du spot dépasse le maximum du niveau. */
export function isAboveLevel(
  level: SkillLevel,
  spot: Pick<SpotGeo, 'difficulty' | 'beginnerFriendly'>,
  effectiveWaveMax: number,
): boolean {
  if (LEVEL_CONFIG.beginnerRequiresFlag && level === 'debutant' && !spot.beginnerFriendly)
    return true
  return (
    spot.difficulty > LEVEL_CONFIG.maxDifficulty[level] ||
    effectiveWaveMax > LEVEL_CONFIG.maxWaveM[level]
  )
}

export interface BestChoiceCandidate {
  id: string
  score: number
  aboveLevel: boolean
  distanceKm: number
}

/** Meilleur score parmi les spots à portée et à son niveau. Départage : le plus proche. */
export function pickBestChoice<T extends BestChoiceCandidate>(
  candidates: T[],
  maxDistanceKm: number,
): T | null {
  const ok = candidates.filter((c) => !c.aboveLevel && c.distanceKm <= maxDistanceKm)
  ok.sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm)
  return ok[0] ?? null
}
