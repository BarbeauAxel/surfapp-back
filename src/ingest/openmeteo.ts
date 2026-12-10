import { INGEST_DEFAULTS as D, OPEN_METEO as OM } from './config'

export interface Point {
  lat: number
  lon: number
}

/** Séries horaires d'un point : temps en ms UTC et valeurs par variable. */
export interface HourlySeries {
  times: number[]
  values: Record<string, (number | null)[]>
}

export class OpenMeteoError extends Error {}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

function buildUrl(
  base: string,
  points: Point[],
  vars: string[],
  extra: Record<string, string>,
) {
  const q = new URLSearchParams({
    latitude: points.map((p) => p.lat).join(','),
    longitude: points.map((p) => p.lon).join(','),
    hourly: vars.join(','),
    forecast_days: String(D.forecastDays),
    past_days: String(D.pastDays),
    timezone: 'UTC',
    ...extra,
  })
  // URLSearchParams encode les virgules ; Open-Meteo les accepte encodées (%2C), mais on les garde lisibles.
  return `${base}?${q.toString().replaceAll('%2C', ',')}`
}

export const marineUrl = (points: Point[]) =>
  buildUrl(OM.marineUrl, points, OM.marineVars, { cell_selection: 'sea' })

export const weatherUrl = (points: Point[]) =>
  buildUrl(OM.weatherUrl, points, OM.weatherVars, { wind_speed_unit: 'kmh' })

/** Réponse Open-Meteo multi-coordonnées : tableau ; un seul point : objet. */
export function parseSeries(
  json: unknown,
  expected: number,
  vars: string[],
): HourlySeries[] {
  const arr = Array.isArray(json) ? json : [json]
  if (arr.length !== expected)
    throw new OpenMeteoError(
      `Réponse inattendue : ${arr.length} points au lieu de ${expected}`,
    )
  return arr.map((r) => {
    const hourly = (r as { hourly?: Record<string, unknown> }).hourly
    const time = hourly?.time
    if (!hourly || !Array.isArray(time))
      throw new OpenMeteoError('Réponse sans données horaires')
    const times = time.map((t) => Date.parse(`${String(t)}Z`))
    const values: HourlySeries['values'] = {}
    for (const v of vars) {
      const col = hourly[v]
      values[v] = Array.isArray(col) ? (col as (number | null)[]) : times.map(() => null)
    }
    return { times, values }
  })
}

async function getJson(
  url: string,
  fetcher: Fetcher,
  timeoutMs: number,
): Promise<unknown> {
  let res: Response
  try {
    res = await fetcher(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: 'application/json' },
    })
  } catch (e) {
    throw new OpenMeteoError(`Open-Meteo injoignable ou trop lent (${(e as Error).name})`)
  }
  if (!res.ok) throw new OpenMeteoError(`Open-Meteo a répondu ${res.status}`)
  return res.json()
}

/** Un seul appel marine et un seul appel météo pour tout le lot. */
export async function fetchBatch(
  points: Point[],
  fetcher: Fetcher = fetch,
  timeoutMs = D.timeoutMs,
) {
  const [marine, weather] = await Promise.all([
    getJson(marineUrl(points), fetcher, timeoutMs),
    getJson(weatherUrl(points), fetcher, timeoutMs),
  ])
  return {
    marine: parseSeries(marine, points.length, OM.marineVars),
    weather: parseSeries(weather, points.length, OM.weatherVars),
  }
}
