import { createApp, openApiInfo } from './app'
import { healthRoutes } from './routes/health'
import { regionRoutes } from './routes/regions'
import { adminRoutes } from './routes/admin'
import { authRoutes } from './routes/auth'
import { boardRoutes } from './routes/boards'
import { favoriteRoutes } from './routes/favorites'
import { googleRoutes } from './routes/google'
import { meRoutes } from './routes/me'
import { personalRoutes } from './routes/personal'
import { progressRoutes } from './routes/progress'
import { sessionRoutes } from './routes/sessions'
import { spotRoutes } from './routes/spots'

export function buildApp() {
  const app = createApp()
  app.route('/', healthRoutes)
  app.route('/', adminRoutes)
  app.route('/', regionRoutes)
  app.route('/', authRoutes)
  app.route('/', googleRoutes)
  app.route('/', meRoutes)
  app.route('/', boardRoutes)
  app.route('/', favoriteRoutes)
  app.route('/', sessionRoutes)
  app.route('/', progressRoutes)
  app.route('/', personalRoutes)
  app.route('/', spotRoutes)
  app.doc('/api/openapi.json', openApiInfo)
  return app
}

export const app = buildApp()
