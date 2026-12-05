import { z } from 'zod'

// There is exactly one user. Records still carry this id so multi-user can be
// added later without a data migration.
export const USER_ID = 'owner'

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  // Empty/unset → auth is disabled: every request is allowed, no login.
  PASSWORD_HASH: z.string().regex(/^(\$2[aby]\$\d{2}\$.{53})?$/, 'PASSWORD_HASH must be a bcrypt hash (npm run hash), or empty for no login').default(''),
  CORS_ORIGIN: z.string().default(''),
  TOKEN_TTL: z.string().default('24h'),
})

export interface Config {
  port: number
  mongoUri: string
  jwtSecret: string
  passwordHash: string
  corsOrigins: string[]
  tokenTtl: string
  /** Max login attempts per 15 minutes per IP. */
  loginRateLimit: number
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env)
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n')
    throw new Error(`Invalid environment:\n${problems}`)
  }
  const e = parsed.data
  return {
    port: e.PORT,
    mongoUri: e.MONGODB_URI,
    jwtSecret: e.JWT_SECRET,
    passwordHash: e.PASSWORD_HASH,
    corsOrigins: e.CORS_ORIGIN.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean),
    tokenTtl: e.TOKEN_TTL,
    loginRateLimit: 10,
  }
}
