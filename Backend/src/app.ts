import express, { type Express } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import type { Config } from './config'
import { requireAuth } from './middleware/auth'
import { errorHandler, notFound } from './middleware/errorHandler'
import { authRoutes } from './routes/auth'
import { bodyweightRoutes } from './routes/bodyweight'
import { dataRoutes } from './routes/data'
import { exerciseRoutes } from './routes/exercises'
import { settingsRoutes } from './routes/settings'
import { sizeRoutes } from './routes/sizes'
import { templateRoutes } from './routes/templates'
import { workoutRoutes } from './routes/workouts'

// Builds the Express app without listening or connecting, so tests can drive it directly.
export function createApp(config: Config): Express {
  const app = express()

  // Behind the host's proxy: needed for the rate limiter to see the real client IP.
  app.set('trust proxy', 1)
  app.disable('x-powered-by')

  app.use(helmet())
  // Only the listed origins (the GitHub Pages site) may call the API from a browser.
  app.use(cors({ origin: config.corsOrigins, maxAge: 86400 }))
  // A full import of years of workouts is a few hundred KB.
  app.use(express.json({ limit: '5mb' }))

  // Public: used by the app to wake a sleeping free-tier host.
  app.get('/health', (_req, res) => {
    res.json({ ok: true })
  })
  app.use('/auth', authRoutes(config))

  // Everything below needs a valid token.
  app.use(requireAuth(config))
  app.use(dataRoutes())
  app.use('/workouts', workoutRoutes())
  app.use('/exercises', exerciseRoutes())
  app.use('/templates', templateRoutes())
  app.use('/bodyweight', bodyweightRoutes())
  app.use('/sizes', sizeRoutes())
  app.use('/settings', settingsRoutes())

  app.use(notFound)
  app.use(errorHandler)
  return app
}
