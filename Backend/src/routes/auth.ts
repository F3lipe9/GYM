import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt, { type SignOptions } from 'jsonwebtoken'
import rateLimit from 'express-rate-limit'
import { USER_ID, type Config } from '../config'
import { asyncHandler, HttpError } from '../middleware/errorHandler'
import { validate } from '../middleware/validate'
import { loginSchema } from '../schemas'

export function authRoutes(config: Config): Router {
  const router = Router()

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.loginRateLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many login attempts, try again later' },
  })

  // Single user: the password is checked against one bcrypt hash from the environment.
  router.post('/login', limiter, validate(loginSchema), asyncHandler(async (req, res) => {
    const ok = await bcrypt.compare(req.body.password, config.passwordHash)
    if (!ok) throw new HttpError(401, 'Wrong password')

    const token = jwt.sign({ sub: USER_ID }, config.jwtSecret, {
      algorithm: 'HS256',
      expiresIn: config.tokenTtl as SignOptions['expiresIn'],
    })
    const { exp } = jwt.decode(token) as { exp: number }
    res.json({ token, expiresAt: new Date(exp * 1000).toISOString() })
  }))

  return router
}
