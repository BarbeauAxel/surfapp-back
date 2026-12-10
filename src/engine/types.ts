export type Quality = 'poor' | 'ok' | 'good' | 'great'
export type WindRelation = 'offshore' | 'side' | 'onshore'
export type SkillLevel = 'debutant' | 'intermediaire' | 'confirme' | 'expert'
export type BoardType =
  'mousse' | 'longboard' | 'mid-length' | 'fish' | 'shortboard' | 'gun'

export interface SpotGeo {
  facingDeg: number
  swellWindowMinDeg: number
  swellWindowMaxDeg: number
  difficulty: number
  beginnerFriendly: boolean
  idealTide: 'low' | 'mid' | 'high' | 'all'
  idealTideMove: 'rising' | 'falling' | 'any'
  tideNegligible: boolean
}

export interface TideState {
  /** Hauteur relative : 0 = basse mer, 1 = pleine mer. */
  level: number
  move: 'rising' | 'falling'
}

export interface Conditions {
  /** Hauteur de la houle (m). */
  swellHeight: number
  swellPeriod: number
  /** Direction d'où vient la houle (°). */
  swellDirection: number
  windSpeed: number
  /** Direction d'où vient le vent (°). */
  windDirection: number
  tide: TideState | null
}

export interface Reason {
  positive: boolean
  text: string
}

export interface ScoreResult {
  score: number
  quality: Quality
  effectiveWaveMin: number
  effectiveWaveMax: number
  effectiveHeight: number
  windRelation: WindRelation
  reasons: Reason[]
}

export interface BoardInput {
  id: string
  name: string
  type: BoardType
  volumeL: number
}

export interface BoardRecommendation {
  boardId: string
  boardName: string
  volumeL: number
  matchPct: number
  why: string
}
