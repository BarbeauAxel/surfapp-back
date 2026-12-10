import { createApp, openApiInfo } from './app'
import { healthRoutes } from './routes/health'
import { regionRoutes } from './routes/regions'

export function buildApp() {
  const app = createApp()
  app.route('/', healthRoutes)
  app.route('/', regionRoutes)
  app.doc('/api/openapi.json', openApiInfo)
  return app
}

export const app = buildApp()
