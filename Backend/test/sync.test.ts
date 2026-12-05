import { beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { app, login, T1, T2, T3, useTestDb, workout } from './helpers'

useTestDb()

let token: string
beforeEach(async () => {
  token = await login()
})

const api = {
  get: (path: string) => request(app).get(path).set('Authorization', `Bearer ${token}`),
  put: (path: string, body: object) => request(app).put(path).set('Authorization', `Bearer ${token}`).send(body),
  post: (path: string, body: object) => request(app).post(path).set('Authorization', `Bearer ${token}`).send(body),
  del: (path: string) => request(app).delete(path).set('Authorization', `Bearer ${token}`),
}
const data = async () => (await api.get('/data')).body

describe('workouts', () => {
  it('PUT creates, and the snapshot returns it without internal fields', async () => {
    const res = await api.put('/workouts/w1', workout({ templateId: 'split_1' }))
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ applied: true })
    expect((await data()).workouts).toEqual([workout({ templateId: 'split_1' })])
  })

  it('PUT is idempotent: a retry does not duplicate', async () => {
    await api.put('/workouts/w1', workout())
    await api.put('/workouts/w1', workout())
    expect((await data()).workouts).toHaveLength(1)
  })

  it('last write wins: a newer write replaces, a stale one is ignored', async () => {
    await api.put('/workouts/w1', workout({ date: '2026-01-02', updatedAt: T2 }))
    const stale = await api.put('/workouts/w1', workout({ date: '2026-01-01', updatedAt: T1 }))
    expect(stale.body).toEqual({ applied: false })
    expect((await data()).workouts[0].date).toBe('2026-01-02')

    await api.put('/workouts/w1', workout({ date: '2026-01-03', updatedAt: T3 }))
    expect((await data()).workouts[0].date).toBe('2026-01-03')
  })

  it('dates stay strings', async () => {
    await api.put('/workouts/w1', workout({ date: '2026-01-15' }))
    expect((await data()).workouts[0].date).toBe('2026-01-15')
  })

  it('DELETE leaves a tombstone instead of removing the record', async () => {
    await api.put('/workouts/w1', workout())
    const res = await api.del(`/workouts/w1?at=${T2}`)
    expect(res.status).toBe(204)
    const [w] = (await data()).workouts
    expect(w).toMatchObject({ id: 'w1', deletedAt: T2, updatedAt: T2 })
  })

  it('a stale write does not resurrect a deleted record', async () => {
    await api.put('/workouts/w1', workout())
    await api.del(`/workouts/w1?at=${T2}`)
    await api.put('/workouts/w1', workout({ updatedAt: T1 }))
    expect((await data()).workouts[0].deletedAt).toBe(T2)
  })

  it('a delete that is older than the latest write is ignored', async () => {
    await api.put('/workouts/w1', workout({ updatedAt: T3 }))
    await api.del(`/workouts/w1?at=${T2}`)
    expect((await data()).workouts[0].deletedAt).toBeUndefined()
  })

  it('DELETE of an unknown id is a harmless no-op', async () => {
    expect((await api.del('/workouts/nope')).status).toBe(204)
    expect((await data()).workouts).toEqual([])
  })

  it('validates the body', async () => {
    expect((await api.put('/workouts/w1', workout({ date: '01/15/2026' }))).status).toBe(400)
    expect((await api.put('/workouts/w1', workout({ updatedAt: 'yesterday' }))).status).toBe(400)
    expect((await api.put('/workouts/other', workout())).status).toBe(400) // id mismatch
    const bad = await api.put('/workouts/w1', { id: 'w1' })
    expect(bad.status).toBe(400)
    expect(bad.body.details.length).toBeGreaterThan(0)
    expect((await api.del('/workouts/w1?at=nonsense')).status).toBe(400)
  })

  it('strips unknown fields', async () => {
    await api.put('/workouts/w1', { ...workout(), userId: 'someone-else', hack: true })
    expect((await data()).workouts).toEqual([workout()])
  })
})

describe('exercises and templates', () => {
  const exercise = { id: 'custom_1', name: 'Cable Crunch', isDefault: false, category: 'Custom', createdAt: T1, updatedAt: T1 }
  const template = { id: 'split_1', name: 'Push', exercises: [{ exerciseId: 'bench-press', setCount: 3 }], createdAt: T1, updatedAt: T1 }

  it('upsert, update and delete', async () => {
    await api.put('/exercises/custom_1', exercise)
    await api.put('/templates/split_1', template)
    await api.put('/templates/split_1', { ...template, name: 'Push A', updatedAt: T2 })

    let d = await data()
    expect(d.exercises).toEqual([exercise])
    expect(d.templates).toEqual([{ ...template, name: 'Push A', updatedAt: T2 }])

    await api.del(`/exercises/custom_1?at=${T3}`)
    await api.del(`/templates/split_1?at=${T3}`)
    d = await data()
    expect(d.exercises[0].deletedAt).toBe(T3)
    expect(d.templates[0].deletedAt).toBe(T3)
  })

  it('refuses to store a default exercise', async () => {
    expect((await api.put('/exercises/custom_1', { ...exercise, isDefault: true })).status).toBe(400)
  })
})

describe('bodyweight, sizes, settings', () => {
  it('POST /bodyweight is idempotent on the entry id', async () => {
    const entry = { id: 'bw_1', date: '2026-01-01', weight: 180.5, createdAt: T1, updatedAt: T1 }
    await api.post('/bodyweight', entry)
    await api.post('/bodyweight', entry)
    expect((await data()).bodyweight).toEqual([entry])
  })

  it('sizes are unique per date', async () => {
    await api.put('/sizes/2026-01-01', { date: '2026-01-01', neck: 40, createdAt: T1, updatedAt: T1 })
    await api.put('/sizes/2026-01-01', { date: '2026-01-01', neck: 40, chest: 100.5, createdAt: T1, updatedAt: T2 })
    await api.put('/sizes/2026-01-02', { date: '2026-01-02', waist: 80, createdAt: T2, updatedAt: T2 })

    const { sizes } = await data()
    expect(sizes).toHaveLength(2)
    expect(sizes.find((s: { date: string }) => s.date === '2026-01-01'))
      .toEqual({ date: '2026-01-01', neck: 40, chest: 100.5, createdAt: T1, updatedAt: T2 })
  })

  it('rejects a size whose date does not match the URL', async () => {
    const res = await api.put('/sizes/2026-01-01', { date: '2026-01-02', neck: 40, createdAt: T1, updatedAt: T1 })
    expect(res.status).toBe(400)
  })

  it('settings: last write wins', async () => {
    expect((await data()).settings).toBe(null)
    await api.put('/settings', { sizeUnit: 'in', updatedAt: T2 })
    await api.put('/settings', { sizeUnit: 'cm', updatedAt: T1 }) // stale
    expect((await data()).settings).toEqual({ sizeUnit: 'in', updatedAt: T2 })
    expect((await api.put('/settings', { sizeUnit: 'furlongs', updatedAt: T3 })).status).toBe(400)
  })
})

describe('POST /import', () => {
  const body = {
    workouts: [workout(), workout({ id: 'w2', date: '2026-01-02' })],
    exercises: [{ id: 'custom_1', name: 'Cable Crunch', isDefault: false, createdAt: T1, updatedAt: T1 }],
    templates: [{ id: 'split_1', name: 'Push', exercises: [], createdAt: T1, updatedAt: T1 }],
    bodyweight: [{ id: 'bw_1', date: '2026-01-01', weight: 180, createdAt: T1, updatedAt: T1 }],
    sizes: [{ date: '2026-01-01', neck: 40, createdAt: T1, updatedAt: T1 }],
    settings: { sizeUnit: 'in', updatedAt: T1 },
  }

  it('imports every slice', async () => {
    const res = await api.post('/import', body)
    expect(res.status).toBe(200)
    expect(res.body.applied).toEqual({ workouts: 2, exercises: 1, templates: 1, bodyweight: 1, sizes: 1, settings: 1 })

    const d = await data()
    expect(d.workouts).toHaveLength(2)
    expect(d.settings.sizeUnit).toBe('in')
  })

  it('is idempotent: a repeat changes nothing', async () => {
    await api.post('/import', body)
    const before = await data()
    await api.post('/import', body)
    expect(await data()).toEqual(before)
  })

  it('never overwrites newer server data or revives deleted records', async () => {
    await api.put('/workouts/w1', workout({ date: '2026-02-01', updatedAt: T3 }))
    await api.put('/workouts/w2', workout({ id: 'w2' }))
    await api.del(`/workouts/w2?at=${T2}`)

    await api.post('/import', body)

    const { workouts } = await data()
    expect(workouts.find((w: { id: string }) => w.id === 'w1').date).toBe('2026-02-01')
    expect(workouts.find((w: { id: string }) => w.id === 'w2').deletedAt).toBe(T2)
  })

  it('rejects the whole import when one record is invalid', async () => {
    const res = await api.post('/import', { workouts: [workout(), { id: 'broken' }] })
    expect(res.status).toBe(400)
    expect((await data()).workouts).toEqual([])
  })

  it('accepts an empty import', async () => {
    expect((await api.post('/import', {})).status).toBe(200)
  })
})

describe('misc', () => {
  it('unknown routes are 404, malformed JSON is 400', async () => {
    expect((await api.get('/nope')).status).toBe(404)
    const res = await request(app)
      .put('/workouts/w1')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send('{not json')
    expect(res.status).toBe(400)
  })
})
