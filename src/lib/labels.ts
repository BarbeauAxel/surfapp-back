import { LABEL_CONFIG } from '../engine/config'
import { compass } from '../engine/format'

const pick = (table: [number, string][], v: number) => table.find(([min]) => v >= min)![1]

export const wetsuitFor = (tempC: number | null) =>
  tempC === null ? 'Combi 4/3 mm' : pick(LABEL_CONFIG.wetsuit, tempC)

export const waveSizeLabel = (avgM: number) => pick(LABEL_CONFIG.waveSize, avgM)

/** « Ouest », « Nord-ouest » (première lettre en capitale). */
export const compassLabel = (deg: number | null) => {
  if (deg === null) return ''
  const c = compass(deg)
  return c.charAt(0).toUpperCase() + c.slice(1)
}

export const breakTypeLabel = (t: 'beach' | 'reef' | 'point') =>
  ({ beach: 'Beach break', reef: 'Reef', point: 'Point break' })[t]

export const levelLabel = (difficulty: number, beginnerFriendly: boolean) =>
  beginnerFriendly && difficulty <= 2
    ? 'Tous niveaux'
    : difficulty <= 2
      ? 'Intermédiaires'
      : difficulty === 3
        ? 'Confirmés'
        : 'Experts'
