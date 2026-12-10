const R = 6371

const rad = (d: number) => (d * Math.PI) / 180

/** Distance à vol d'oiseau en km (formule de haversine). */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const dLat = rad(lat2 - lat1)
  const dLon = rad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)))
}

/** Écart angulaire absolu entre deux directions, en degrés (0–180). */
export function angleDiff(a: number, b: number) {
  const d = Math.abs(((((a - b) % 360) + 540) % 360) - 180)
  return d
}

/** Déplace un point de `deg` degrés de latitude/longitude dans la direction `bearingDeg`. */
export function offsetPoint(lat: number, lon: number, bearingDeg: number, deg: number) {
  const b = rad(bearingDeg)
  return {
    lat: +(lat + deg * Math.cos(b)).toFixed(4),
    lon: +(lon + (deg * Math.sin(b)) / Math.cos(rad(lat))).toFixed(4),
  }
}
