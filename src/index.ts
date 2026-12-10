import type { Bindings } from './env'
import { runIngest } from './ingest/run'
import { cleanupExpired } from './lib/cleanup'
import { app } from './server'

export default {
  fetch: app.fetch,
  /** Cron toutes les 10 minutes : un lot de spots ; le ménage des données éphémères une fois par heure. */
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(runIngest(env))
    if (new Date(controller.scheduledTime).getUTCMinutes() < 10)
      ctx.waitUntil(cleanupExpired(env.DB).catch(() => undefined))
  },
} satisfies ExportedHandler<Bindings>
