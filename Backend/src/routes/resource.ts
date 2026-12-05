import { Router } from 'express'
import type { Model } from 'mongoose'
import { z, type ZodTypeAny } from 'zod'
import { asyncHandler, HttpError } from '../middleware/errorHandler'
import { validate } from '../middleware/validate'
import { softDelete, upsertLww } from '../services/sync'

const instant = z.string().datetime()

/**
 * PUT /:id (idempotent upsert) and DELETE /:id (tombstone) for a collection keyed
 * by a client-generated id. Shared by workouts, exercises and templates.
 */
export function idResourceRoutes(model: Model<any>, schema: ZodTypeAny): Router {
  const router = Router()

  router.put('/:id', validate(schema), asyncHandler(async (req, res) => {
    if (req.body.id !== req.params.id) throw new HttpError(400, 'Body id does not match the URL')
    const applied = await upsertLww(model, { id: req.params.id }, req.body)
    res.json({ applied })
  }))

  // ?at=<ISO instant> is when the delete happened on the device (defaults to now),
  // so a delete queued offline does not beat a newer write.
  router.delete('/:id', asyncHandler(async (req, res) => {
    const at = req.query.at === undefined ? new Date().toISOString() : instant.safeParse(req.query.at).data
    if (!at) throw new HttpError(400, 'Invalid "at" timestamp')
    await softDelete(model, req.params.id, at)
    res.status(204).end()
  }))

  return router
}
