import { BOARD_CONFIG as B, VOLUME_PER_KG } from './config'
import { fr } from './format'
import type { BoardInput, BoardRecommendation, BoardType, SkillLevel } from './types'

export interface WaveContext {
  /** Taille effective (m) : fourchette affichable. */
  waveMin: number
  waveMax: number
  swellPeriod: number
  /** Les conditions dépassent le niveau du surfeur. */
  aboveLevel: boolean
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

/** 1 dans [min, max] ; décroît linéairement hors plage jusqu'à 0 à ±rangeTolerance de relatif. */
export function rangeFit(x: number, min: number, max: number): number {
  if (x < min) return clamp01(1 - (min - x) / (min * B.rangeTolerance))
  if (x > max) return clamp01(1 - (x - max) / (max * B.rangeTolerance))
  return 1
}

/** Énergie indicative (m²·s) = taille² × période. */
export const energyOf = (heightM: number, periodS: number) => heightM * heightM * periodS

/** Adéquation 0–1 d'un type de planche aux conditions. */
export function conditionsFit(type: BoardType, ctx: WaveContext): number {
  const p = B.profiles[type]!
  const mid = (ctx.waveMin + ctx.waveMax) / 2
  const wave = rangeFit(mid, p.minWave, p.maxWave)
  const energy = rangeFit(energyOf(mid, ctx.swellPeriod), p.minEnergy, p.maxEnergy)
  return Math.pow(wave, B.waveWeight) * Math.pow(energy, 1 - B.waveWeight)
}

/** Volume cible (L) pour un type de planche, un poids et un niveau. */
export function targetVolume(
  type: BoardType,
  weightKg: number,
  level: SkillLevel,
): number {
  return weightKg * VOLUME_PER_KG[level] * B.profiles[type]!.volumeMult
}

/** Adéquation 0–1 du volume : 1 à ±volumeOkPct, 0 à ±volumeZeroPct. */
export function volumeFit(volumeL: number, targetL: number): number {
  const rel = Math.abs(volumeL - targetL) / targetL
  if (rel <= B.volumeOkPct) return 1
  return clamp01(1 - (rel - B.volumeOkPct) / (B.volumeZeroPct - B.volumeOkPct))
}

export interface Surfer {
  level: SkillLevel
  weightKg: number
}

/** Pourcentage d'adéquation 0–100, plafonné si conditions ou type dépassent le niveau. */
export function matchPct(board: BoardInput, ctx: WaveContext, surfer: Surfer): number {
  const cond = conditionsFit(board.type, ctx)
  const vol = volumeFit(
    board.volumeL,
    targetVolume(board.type, surfer.weightKg, surfer.level),
  )
  let pct = Math.round(100 * cond * (1 - B.volumeWeight + B.volumeWeight * vol))
  const typeCap = B.levelTypeCap[surfer.level]?.[board.type]
  if (typeCap !== undefined) pct = Math.min(pct, typeCap)
  if (ctx.aboveLevel) pct = Math.min(pct, B.aboveLevelCap)
  return pct
}

function explain(
  board: BoardInput,
  ctx: WaveContext,
  surfer: Surfer,
  cond: number,
): string {
  const p = B.profiles[board.type]!
  const size = `${fr(ctx.waveMin)}–${fr(ctx.waveMax)} m`
  const mid = (ctx.waveMin + ctx.waveMax) / 2
  const target = Math.round(targetVolume(board.type, surfer.weightKg, surfer.level))
  let a: string
  if (cond >= 0.8)
    a = `${p.label} adaptée à des vagues de ${size} à ${Math.round(ctx.swellPeriod)} s`
  else if (mid < p.minWave)
    a = `Vagues de ${size} : un peu petites pour une ${p.label.toLowerCase()}`
  else a = `Vagues de ${size} : plutôt grosses pour une ${p.label.toLowerCase()}`
  const rel = (board.volumeL - target) / target
  const v =
    Math.abs(rel) <= B.volumeOkPct
      ? `volume (${Math.round(board.volumeL)} L) bien calé pour ton poids`
      : rel > 0
        ? `${Math.round(board.volumeL)} L, c'est du volume en trop (visé : ${target} L)`
        : `${Math.round(board.volumeL)} L, il manque du volume (visé : ${target} L)`
  const warn = ctx.aboveLevel ? ' Conditions au-dessus de ton niveau.' : ''
  return `${a} ; ${v}.${warn}`
}

/** Classement des planches de l'utilisateur, meilleure en premier. */
export function rankBoards(
  boards: BoardInput[],
  ctx: WaveContext,
  surfer: Surfer,
): BoardRecommendation[] {
  return boards
    .map((b) => ({
      boardId: b.id,
      boardName: b.name,
      volumeL: b.volumeL,
      matchPct: matchPct(b, ctx, surfer),
      why: explain(b, ctx, surfer, conditionsFit(b.type, ctx)),
    }))
    .sort((a, b) => b.matchPct - a.matchPct)
}

export interface RentalAdvice {
  type: BoardType
  volumeL: number
  label: string
  why: string
}

/** Sans planche : type et volume à louer. */
export function rentalAdvice(ctx: WaveContext, surfer: Surfer): RentalAdvice {
  let best: { type: BoardType; pct: number } | null = null
  for (const type of Object.keys(B.profiles) as BoardType[]) {
    const vol = targetVolume(type, surfer.weightKg, surfer.level)
    const pct = matchPct({ id: 'r', name: type, type, volumeL: vol }, ctx, surfer)
    if (!best || pct > best.pct) best = { type, pct }
  }
  const type = best!.type
  const volumeL =
    Math.round(targetVolume(type, surfer.weightKg, surfer.level) / B.rentalVolumeStep) *
    B.rentalVolumeStep
  const label = B.profiles[type]!.label
  return {
    type,
    volumeL,
    label,
    why: `Pour des vagues de ${fr(ctx.waveMin)}–${fr(ctx.waveMax)} m et ton gabarit, loue une ${label.toLowerCase()} d'environ ${volumeL} L.`,
  }
}
