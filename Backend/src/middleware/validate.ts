import type { RequestHandler } from 'express'
import type { ZodTypeAny } from 'zod'
import { HttpError } from './errorHandler'

// Replaces req.body with the parsed value (unknown keys stripped, defaults applied),
// or answers 400 with the list of problems.
export const validate =
  (schema: ZodTypeAny): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
      next(new HttpError(400, 'Invalid request body', details))
      return
    }
    req.body = result.data
    next()
  }
