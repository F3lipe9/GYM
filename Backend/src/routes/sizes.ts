import { Router } from 'express'
import { SizeModel } from '../models/Size'
import { asyncHandler, HttpError } from '../middleware/errorHandler'
import { validate } from '../middleware/validate'
import { sizeSchema } from '../schemas'
import { upsertLww } from '../services/sync'

// PUT /sizes/:date — one entry per date. The client sends the whole merged entry.
export function sizeRoutes(): Router {
  const router = Router()
  router.put('/:date', validate(sizeSchema), asyncHandler(async (req, res) => {
    if (req.body.date !== req.params.date) throw new HttpError(400, 'Body date does not match the URL')
    const applied = await upsertLww(SizeModel, { date: req.params.date }, req.body)
    res.json({ applied })
  }))
  return router
}
