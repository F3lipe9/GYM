import { Router } from 'express'
import { BodyweightModel } from '../models/Bodyweight'
import { asyncHandler } from '../middleware/errorHandler'
import { validate } from '../middleware/validate'
import { bodyweightSchema } from '../schemas'
import { upsertLww } from '../services/sync'

// POST /bodyweight — append-only in the UI, but still an upsert on the entry's
// client-generated id so a retried request never creates a duplicate.
export function bodyweightRoutes(): Router {
  const router = Router()
  router.post('/', validate(bodyweightSchema), asyncHandler(async (req, res) => {
    const applied = await upsertLww(BodyweightModel, { id: req.body.id }, req.body)
    res.json({ applied })
  }))
  return router
}
