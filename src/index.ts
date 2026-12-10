import { Hono } from 'hono'
import type { Bindings } from './env'

const app = new Hono<{ Bindings: Bindings }>()
app.get('/api/health', (c) => c.json({ status: 'ok' }))

export default {
  fetch: app.fetch,
  async scheduled() {
    // Ingestion Open-Meteo : voir src/ingest (à venir).
  },
} satisfies ExportedHandler<Bindings>
