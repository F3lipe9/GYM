import { Router } from 'express'
import { asyncHandler } from '../middleware/errorHandler'
import { validate } from '../middleware/validate'
import { importSchema } from '../schemas'
import { importAll } from '../services/import'
import { getSnapshot } from '../services/sync'

// GET /data (full snapshot) and POST /import (bulk, idempotent).
export function dataRoutes(): Router {
  const router = Router()

  router.get('/data', asyncHandler(async (_req, res) => {
    res.json(await getSnapshot())
  }))

  router.post('/import', validate(importSchema), asyncHandler(async (req, res) => {
    res.json({ applied: await importAll(req.body) })
  }))

  return router
}
