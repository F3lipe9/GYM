import type { RequestHandler } from 'express'
import jwt from 'jsonwebtoken'
import type { Config } from '../config'
import { HttpError } from './errorHandler'

// Requires "Authorization: Bearer <token>" with a valid, unexpired JWT.
export const requireAuth =
  (config: Config): RequestHandler =>
  (req, _res, next) => {
    if (!config.passwordHash) { next(); return } // auth disabled
    const [scheme, token] = (req.headers.authorization ?? '').split(' ')
    if (scheme !== 'Bearer' || !token) {
      next(new HttpError(401, 'Missing bearer token'))
      return
    }
    try {
      jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] })
      next()
    } catch {
      next(new HttpError(401, 'Invalid or expired token'))
    }
  }
