import { Hono } from 'hono'
import type { Bindings } from './env'
import { runIngest } from './ingest/run'

const app = new Hono<{ Bindings: Bindings }>()
app.get('/api/health', (c) => c.json({ status: 'ok' }))

export default {
  fetch: app.fetch,
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(runIngest(env))
  },
} satisfies ExportedHandler<Bindings>
