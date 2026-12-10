const POINTS = [
  'nord',
  'nord-est',
  'est',
  'sud-est',
  'sud',
  'sud-ouest',
  'ouest',
  'nord-ouest',
]

/** Point cardinal en français pour une direction en degrés. */
export function compass(deg: number): string {
  return POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]!
}

/** « d'ouest », « de nord-ouest » : élision devant voyelle. */
export function deCompass(deg: number): string {
  const c = compass(deg)
  return /^[aeiouéè]/.test(c) ? `d'${c}` : `de ${c}`
}

/** Nombre au format français : 1,4. */
export const fr = (n: number, digits = 1) => n.toFixed(digits).replace('.', ',')

export const round1 = (n: number) => Math.round(n * 10) / 10
