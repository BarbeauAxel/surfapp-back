// Remplit une base D1 (distante) sans attendre le cron : exécute le vrai code d'ingestion contre un
// « faux D1 » qui produit du SQL, écrit dans .secrets/ingest/NN.sql. À exécuter ensuite avec
// wrangler d1 execute houle-db --remote --file=… (voir le script npm ingest:bootstrap).
// Usage : node scripts/ingest-bootstrap.ts [taille-de-lot]
import { mkdirSync, writeFileSync } from 'node:fs'
import { forecastPoint, seedSpots } from '../seed/index.ts'
import { runIngest } from '../src/ingest/run.ts'

const BATCH = Number(process.argv[2]) || 10
const spots = [...seedSpots].sort((a, b) => (a.id < b.id ? -1 : 1))

const lit = (v: unknown) =>
  v === null || v === undefined
    ? 'NULL'
    : typeof v === 'number'
      ? String(v)
      : `'${String(v).replaceAll("'", "''")}'`
const render = (sql: string, params: unknown[]) => {
  let i = 0
  return sql.replace(/\?/g, () => lit(params[i++]))
}

interface Stmt {
  sql: string
  params: unknown[]
  bind: (...p: unknown[]) => Stmt
  run: () => Promise<unknown>
}

function fakeDb(cursor: number, out: string[]) {
  const mk = (sql: string, params: unknown[] = []): Stmt => ({
    sql,
    params,
    bind: (...p) => mk(sql, p),
    run: async () => {
      out.push(render(sql, params))
    },
  })
  return {
    prepare: (sql: string) => mk(sql),
    batch: async (stmts: Stmt[]) => {
      if (stmts[0]!.sql.includes('FROM spots')) {
        const rows = spots.map((s) => {
          const f = forecastPoint(s)
          return {
            id: s.id,
            forecast_lat: f.lat,
            forecast_lon: f.lon,
            facingDeg: s.facingDeg,
            swellWindowMinDeg: s.swellWindowMinDeg,
            swellWindowMaxDeg: s.swellWindowMaxDeg,
            difficulty: s.difficulty,
            beginnerFriendly: s.beginnerFriendly ? 1 : 0,
            idealTide: s.idealTide,
            idealTideMove: s.idealTideMove,
            tideNegligible: s.tideNegligible ? 1 : 0,
          }
        })
        return [{ results: rows }, { results: [{ cursor }] }]
      }
      for (const s of stmts) out.push(render(s.sql, s.params))
      return []
    },
  }
}

mkdirSync('.secrets/ingest', { recursive: true })
let file = 0
for (let cursor = 0; cursor < spots.length; cursor += BATCH) {
  const out: string[] = []
  const r = await runIngest({
    DB: fakeDb(cursor, out) as never,
    INGEST_BATCH_SIZE: String(BATCH),
  })
  if (!r.ok) throw new Error(`lot ${cursor} : ${r.error}`)
  const name = `.secrets/ingest/${String(file++).padStart(2, '0')}.sql`
  writeFileSync(name, out.join(';\n') + ';\n')
  console.log(name, r.spots.length, 'spots,', r.forecastRows, 'prévisions')
}
