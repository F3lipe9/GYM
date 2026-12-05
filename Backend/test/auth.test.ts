import { describe, expect, it } from 'vitest'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { createApp } from '../src/app'
import { loadConfig } from '../src/config'
import { app, config, login, PASSWORD, useTestDb } from './helpers'

useTestDb()

describe('auth', () => {
  it('GET /health is public', async () => {
    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
  })

  it('rejects a wrong password', async () => {
    const res = await request(app).post('/auth/login').send({ password: 'nope' })
    expect(res.status).toBe(401)
    expect(res.body.token).toBeUndefined()
  })

  it('rejects a missing password with 400', async () => {
    expect((await request(app).post('/auth/login').send({})).status).toBe(400)
  })

  it('the right password returns a token with an expiry', async () => {
    const res = await request(app).post('/auth/login').send({ password: PASSWORD })
    expect(res.status).toBe(200)
    expect(res.body.token).toEqual(expect.any(String))
    expect(Date.parse(res.body.expiresAt)).toBeGreaterThan(Date.now())
  })

  it('protected routes need a token', async () => {
    expect((await request(app).get('/data')).status).toBe(401)
    expect((await request(app).get('/data').set('Authorization', 'Bearer garbage')).status).toBe(401)
    expect((await request(app).put('/workouts/w1').send({})).status).toBe(401)
  })

  it('accepts a valid token', async () => {
    const res = await request(app).get('/data').set('Authorization', `Bearer ${await login()}`)
    expect(res.status).toBe(200)
  })

  it('rejects an expired token and one signed with another secret', async () => {
    const expired = jwt.sign({ sub: 'owner' }, config.jwtSecret, { expiresIn: -10 })
    const forged = jwt.sign({ sub: 'owner' }, 'some-other-secret-some-other-secret-0000')
    expect((await request(app).get('/data').set('Authorization', `Bearer ${expired}`)).status).toBe(401)
    expect((await request(app).get('/data').set('Authorization', `Bearer ${forged}`)).status).toBe(401)
  })

  it('rate limits the login route', async () => {
    const limited = createApp({ ...config, loginRateLimit: 2 })
    const attempt = () => request(limited).post('/auth/login').send({ password: 'nope' })
    expect((await attempt()).status).toBe(401)
    expect((await attempt()).status).toBe(401)
    expect((await attempt()).status).toBe(429)
  })

  it('only allows the configured origin (CORS)', async () => {
    const ok = await request(app).get('/health').set('Origin', 'https://example.github.io')
    expect(ok.headers['access-control-allow-origin']).toBe('https://example.github.io')
    const other = await request(app).get('/health').set('Origin', 'https://evil.example')
    expect(other.headers['access-control-allow-origin']).toBeUndefined()
  })
})

describe('config', () => {
  const good = {
    MONGODB_URI: 'mongodb://localhost/gymlog',
    JWT_SECRET: 'x'.repeat(40),
    PASSWORD_HASH: config.passwordHash,
    CORS_ORIGIN: 'https://a.github.io/, http://localhost:5173',
  }

  it('parses the environment', () => {
    const c = loadConfig(good)
    expect(c.port).toBe(3000)
    expect(c.corsOrigins).toEqual(['https://a.github.io', 'http://localhost:5173'])
    expect(c.tokenTtl).toBe('24h')
  })

  it('refuses to start with missing or weak secrets', () => {
    expect(() => loadConfig({ ...good, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/)
    expect(() => loadConfig({ ...good, PASSWORD_HASH: 'plaintext' })).toThrow(/PASSWORD_HASH/)
    expect(() => loadConfig({ ...good, MONGODB_URI: undefined })).toThrow(/MONGODB_URI/)
  })
})
