import {
  findTideExtremes,
  scoreSpot,
  tideStateAt,
  type Conditions,
  type SpotGeo,
  type TideExtreme,
} from '../engine'
import type { Bindings } from '../env'
import { INGEST_DEFAULTS as D } from './config'
import { fetchBatch, type HourlySeries, type Point } from './openmeteo'

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

interface SpotRow extends SpotGeo {
  id: string
  forecast_lat: number
  forecast_lon: number
}

export interface IngestResult {
  ok: boolean
  spots: string[]
  forecastRows: number
  scoreRows: number
  tideRows: number
  error?: string
}

/** Insère par blocs (limite D1 : 100 paramètres par requête) avec upsert. */
function upsertStatements(
  db: D1Database,
  table: string,
  cols: string[],
  keys: string[],
  rows: unknown[][],
): D1PreparedStatement[] {
  const perStmt = Math.max(1, Math.floor(90 / cols.length))
  const set = cols
    .filter((c) => !keys.includes(c))
    .map((c) => `${c}=excluded.${c}`)
    .join(',')
  const out: D1PreparedStatement[] = []
  for (let i = 0; i < rows.length; i += perStmt) {
    const chunk = rows.slice(i, i + perStmt)
    const ph = `(${cols.map(() => '?').join(',')})`
    const sql = `INSERT INTO ${table} (${cols.join(',')}) VALUES ${chunk.map(() => ph).join(',')} ON CONFLICT(${keys.join(',')}) DO UPDATE SET ${set}`
    out.push(db.prepare(sql).bind(...chunk.flat()))
  }
  return out
}

const num = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v) ? null : v

/** Traite un lot de spots : récupération, stockage, marées, scores, purge. Ne lève jamais. */
export async function runIngest(
  env: Pick<Bindings, 'DB' | 'INGEST_BATCH_SIZE' | 'OPEN_METEO_TIMEOUT_MS'>,
  opts: { fetcher?: Fetcher; now?: number; batchSize?: number } = {},
): Promise<IngestResult> {
  const now = opts.now ?? Date.now()
  const batchSize = opts.batchSize ?? (Number(env.INGEST_BATCH_SIZE) || D.batchSize)
  const timeoutMs = Number(env.OPEN_METEO_TIMEOUT_MS) || D.timeoutMs
  const result: IngestResult = {
    ok: false,
    spots: [],
    forecastRows: 0,
    scoreRows: 0,
    tideRows: 0,
  }
  try {
    const [spotRes, stateRes] = await env.DB.batch([
      env.DB.prepare(
        `SELECT id, forecast_lat, forecast_lon, facing_deg AS facingDeg, swell_window_min_deg AS swellWindowMinDeg,
         swell_window_max_deg AS swellWindowMaxDeg, difficulty, beginner_friendly AS beginnerFriendly,
         ideal_tide AS idealTide, ideal_tide_move AS idealTideMove, tide_negligible AS tideNegligible
         FROM spots ORDER BY id`,
      ),
      env.DB.prepare('SELECT cursor FROM ingest_state WHERE id = 1'),
    ])
    const all = (
      spotRes!.results as unknown as (Omit<
        SpotRow,
        'beginnerFriendly' | 'tideNegligible'
      > & {
        beginnerFriendly: number
        tideNegligible: number
      })[]
    ).map((r) => ({
      ...r,
      beginnerFriendly: !!r.beginnerFriendly,
      tideNegligible: !!r.tideNegligible,
    })) as SpotRow[]
    if (all.length === 0) return { ...result, ok: true }
    const cursor =
      ((stateRes!.results[0] as { cursor?: number } | undefined)?.cursor ?? 0) %
      all.length
    const n = Math.min(batchSize, all.length)
    const batch = Array.from({ length: n }, (_, i) => all[(cursor + i) % all.length]!)
    result.spots = batch.map((s) => s.id)

    const points: Point[] = batch.map((s) => ({
      lat: s.forecast_lat,
      lon: s.forecast_lon,
    }))
    const { marine, weather } = await fetchBatch(points, opts.fetcher ?? fetch, timeoutMs)

    // Section purement CPU (aucune attente) : chronométrée pour le suivi du budget des 10 ms.
    const t0 = performance.now()
    const fRows: unknown[][] = []
    const sRows: unknown[][] = []
    const tRows: unknown[][] = []
    const keepFrom = now - D.retainPastMs
    batch.forEach((spot, i) => {
      const m = marine[i]!
      const w = weather[i]!
      const level = m.times.map((time, k) => ({
        time,
        level: num(m.values.sea_level_height_msl![k]),
      }))
      const extremes: TideExtreme[] = findTideExtremes(level).filter(
        (e) => e.time >= keepFrom,
      )
      for (const e of extremes) tRows.push([spot.id, e.time, e.type, e.height])
      const wIndex = new Map(w.times.map((t, k) => [t, k]))
      m.times.forEach((time, k) => {
        if (time < keepFrom || !D.slotHoursUtc.includes(new Date(time).getUTCHours()))
          return
        const wk = wIndex.get(time)
        const g = (s: HourlySeries, name: string, idx: number | undefined) =>
          idx === undefined ? null : num(s.values[name]![idx])
        const waveHeight = g(m, 'wave_height', k)
        const swellHeight = g(m, 'swell_wave_height', k)
        const swellPeriod = g(m, 'swell_wave_period', k)
        const swellDir = g(m, 'swell_wave_direction', k)
        const windSpeed = g(w, 'wind_speed_10m', wk)
        const windDir = g(w, 'wind_direction_10m', wk)
        const windGusts = g(w, 'wind_gusts_10m', wk)
        fRows.push([
          spot.id,
          time,
          waveHeight,
          swellHeight,
          swellPeriod,
          swellDir,
          windSpeed,
          windDir,
          windGusts,
          g(m, 'sea_level_height_msl', k),
          g(m, 'sea_surface_temperature', k),
          now,
        ])
        const height = swellHeight ?? waveHeight
        if (
          height === null ||
          swellDir === null ||
          windSpeed === null ||
          windDir === null
        )
          return
        const c: Conditions = {
          swellHeight: height,
          swellPeriod: swellPeriod ?? 8,
          swellDirection: swellDir,
          windSpeed,
          windDirection: windDir,
          tide: spot.tideNegligible ? null : tideStateAt(extremes, time),
        }
        const r = scoreSpot(spot, c)
        sRows.push([
          spot.id,
          time,
          r.score,
          r.quality,
          r.effectiveWaveMin,
          r.effectiveWaveMax,
          r.windRelation,
          JSON.stringify(r.reasons),
          now,
        ])
      })
    })

    const cpuComputeMs = performance.now() - t0
    const ids = batch.map((s) => s.id)
    const inList = ids.map(() => '?').join(',')
    const stmts: D1PreparedStatement[] = [
      ...upsertStatements(
        env.DB,
        'forecasts',
        [
          'spot_id',
          'time',
          'wave_height',
          'swell_height',
          'swell_period',
          'swell_direction',
          'wind_speed',
          'wind_direction',
          'wind_gusts',
          'sea_level',
          'water_temp',
          'fetched_at',
        ],
        ['spot_id', 'time'],
        fRows,
      ),
      ...upsertStatements(
        env.DB,
        'spot_scores',
        [
          'spot_id',
          'time',
          'score',
          'quality',
          'effective_wave_min',
          'effective_wave_max',
          'wind_relation',
          'reasons',
          'computed_at',
        ],
        ['spot_id', 'time'],
        sRows,
      ),
      // Les extrema sont recalculés en entier : on remplace ceux du lot.
      env.DB.prepare(`DELETE FROM tide_extremes WHERE spot_id IN (${inList})`).bind(
        ...ids,
      ),
      ...upsertStatements(
        env.DB,
        'tide_extremes',
        ['spot_id', 'time', 'type', 'height'],
        ['spot_id', 'time'],
        tRows,
      ),
      env.DB.prepare(`DELETE FROM forecasts WHERE time < ?`).bind(keepFrom),
      env.DB.prepare(`DELETE FROM spot_scores WHERE time < ?`).bind(keepFrom),
      env.DB.prepare(
        `INSERT INTO ingest_state (id, cursor, last_run_at, last_success_at, last_error) VALUES (1, ?, ?, ?, NULL)
         ON CONFLICT(id) DO UPDATE SET cursor=excluded.cursor, last_run_at=excluded.last_run_at, last_success_at=excluded.last_success_at, last_error=NULL`,
      ).bind((cursor + n) % all.length, now, now),
    ]
    const cpuBuildMs = performance.now() - t0 - cpuComputeMs
    await env.DB.batch(stmts)
    Object.assign(result, {
      ok: true,
      forecastRows: fRows.length,
      scoreRows: sRows.length,
      tideRows: tRows.length,
    })
    console.log(
      JSON.stringify({
        event: 'ingest',
        ok: true,
        cpuComputeMs: Math.round(cpuComputeMs * 100) / 100,
        cpuBuildMs: Math.round(cpuBuildMs * 100) / 100,
        spots: result.spots,
        forecasts: fRows.length,
        scores: sRows.length,
        tides: tRows.length,
      }),
    )
    return result
  } catch (e) {
    const message = e instanceof Error ? e.message : 'erreur inconnue'
    result.error = message
    console.error(JSON.stringify({ event: 'ingest', ok: false, error: message }))
    try {
      await env.DB.prepare(
        `INSERT INTO ingest_state (id, cursor, last_run_at, last_error) VALUES (1, 0, ?, ?)
         ON CONFLICT(id) DO UPDATE SET last_run_at=excluded.last_run_at, last_error=excluded.last_error`,
      )
        .bind(now, message.slice(0, 300))
        .run()
    } catch {
      /* la base elle-même peut être en cause : on ne relance pas l'erreur */
    }
    return result
  }
}
