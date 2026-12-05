import { Router } from 'express'
import { asyncHandler } from '../middleware/errorHandler'
import { validate } from '../middleware/validate'
import { settingsSchema } from '../schemas'
import { upsertSettings } from '../services/sync'

// PUT /settings
export function settingsRoutes(): Router {
  const router = Router()
  router.put('/', validate(settingsSchema), asyncHandler(async (req, res) => {
    res.json({ applied: await upsertSettings(req.body) })
  }))
  return router
}
