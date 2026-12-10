import type { Bindings } from './env'
import { runIngest } from './ingest/run'
import { app } from './server'

export default {
  fetch: app.fetch,
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(runIngest(env))
  },
} satisfies ExportedHandler<Bindings>
