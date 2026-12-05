import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mergeSnapshot } from './sync'
import { enqueue, getOutbox, pendingKeys, flushOutbox, opForAction } from './outbox'

const T1 = '2026-01-01T10:00:00.000Z'
const T2 = '2026-01-02T10:00:00.000Z'

const w = (id, updatedAt = T1, extra = {}) => ({ id, date: '2026-01-01', exercises: [], createdAt: T1, updatedAt, ...extra })
const empty = { workouts: [], exercises: [], templates: [], bodyweight: [], sizes: [] }

describe('mergeSnapshot', () => {
  it('adds records that only the server has', () => {
    const { slices, changed } = mergeSnapshot(empty, { ...empty, workouts: [w('a')] })
    expect(changed).toBe(true)
    expect(slices.workouts).toEqual([w('a')])
  })

  it('keeps records that only this device has', () => {
    const local = { ...empty, workouts: [w('mine')] }
    const { slices, changed } = mergeSnapshot(local, empty)
    expect(changed).toBe(false)
    expect(slices.workouts).toBe(local.workouts)
  })

  it('last write wins by updatedAt', () => {
    const local = { ...empty, templates: [{ id: 't', name: 'old', updatedAt: T1 }, { id: 'u', name: 'newer here', updatedAt: T2 }] }
    const remote = { ...empty, templates: [{ id: 't', name: 'new', updatedAt: T2 }, { id: 'u', name: 'stale', updatedAt: T1 }] }
    const { slices } = mergeSnapshot(local, remote)
    expect(slices.templates.map((t) => t.name)).toEqual(['new', 'newer here'])
  })

  it('an identical snapshot changes nothing', () => {
    const local = { ...empty, workouts: [w('a')] }
    expect(mergeSnapshot(local, { ...empty, workouts: [w('a')] }).changed).toBe(false)
  })

  it('a tombstone removes the local copy and never comes back', () => {
    const local = { ...empty, workouts: [w('a'), w('b')] }
    const remote = { ...empty, workouts: [w('a', T2, { deletedAt: T2 }), w('gone', T2, { deletedAt: T2 })] }
    const { slices } = mergeSnapshot(local, remote)
    expect(slices.workouts.map((x) => x.id)).toEqual(['b'])
  })

  it('never touches records that are still in the outbox', () => {
    const local = { ...empty, workouts: [w('edited', T1)] }
    const remote = { ...empty, workouts: [w('edited', T2, { date: '2099-01-01' }), w('deleted-here', T1)] }
    const pending = new Set(['workouts:edited', 'workouts:deleted-here'])
    const { slices, changed } = mergeSnapshot(local, remote, pending)
    expect(changed).toBe(false)
    expect(slices.workouts).toEqual([w('edited', T1)])
  })

  it('sizes are matched by date', () => {
    const local = { ...empty, sizes: [{ date: '2026-01-01', neck: 40, updatedAt: T1 }] }
    const remote = { ...empty, sizes: [{ date: '2026-01-01', neck: 40, chest: 100, updatedAt: T2 }] }
    expect(mergeSnapshot(local, remote).slices.sizes).toEqual(remote.sizes)
  })
})

describe('outbox', () => {
  beforeEach(() => localStorage.clear())

  const put = (id, body = {}) => ({ key: `workouts:${id}`, method: 'PUT', path: `/workouts/${id}`, body })

  it('queues ops and reports pending keys', () => {
    enqueue(put('a'))
    enqueue(put('b'))
    expect(getOutbox().map((o) => o.key)).toEqual(['workouts:a', 'workouts:b'])
    expect(pendingKeys()).toEqual(new Set(['workouts:a', 'workouts:b']))
  })

  it('a newer op for the same record replaces the queued one', () => {
    enqueue(put('a', { v: 1 }))
    enqueue(put('b'))
    enqueue({ key: 'workouts:a', method: 'DELETE', path: '/workouts/a' })
    expect(getOutbox().map((o) => `${o.method} ${o.key}`)).toEqual(['PUT workouts:b', 'DELETE workouts:a'])
  })

  it('flush sends in order and empties the queue', async () => {
    enqueue(put('a'))
    enqueue(put('b'))
    const sent = []
    await flushOutbox(async (op) => { sent.push(op.key) })
    expect(sent).toEqual(['workouts:a', 'workouts:b'])
    expect(getOutbox()).toEqual([])
  })

  it('offline: the flush stops and everything stays queued for the retry', async () => {
    enqueue(put('a'))
    enqueue(put('b'))
    const offline = Object.assign(new Error('offline'), { status: 0 })
    await expect(flushOutbox(async () => { throw offline })).rejects.toBe(offline)
    expect(getOutbox()).toHaveLength(2)

    await flushOutbox(async () => {}) // back online
    expect(getOutbox()).toEqual([])
  })

  it('an expired login (401) or a server error (500) keeps the queue', async () => {
    enqueue(put('a'))
    for (const status of [401, 500, 429]) {
      await expect(flushOutbox(async () => { throw Object.assign(new Error('x'), { status }) })).rejects.toThrow()
      expect(getOutbox()).toHaveLength(1)
    }
  })

  it('a change the server rejects as invalid (400) is dropped so it cannot block the queue', async () => {
    enqueue(put('bad'))
    enqueue(put('good'))
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const sent = []
    await flushOutbox(async (op) => {
      if (op.key === 'workouts:bad') throw Object.assign(new Error('invalid'), { status: 400 })
      sent.push(op.key)
    })
    expect(sent).toEqual(['workouts:good'])
    expect(getOutbox()).toEqual([])
    expect(logged).toHaveBeenCalledOnce()
    logged.mockRestore()
  })

  it('an op replaced while in flight is still sent afterwards', async () => {
    enqueue(put('a', { v: 1 }))
    const sent = []
    await flushOutbox(async (op) => {
      sent.push(op.body.v)
      if (op.body.v === 1) enqueue(put('a', { v: 2 }))
    })
    expect(sent).toEqual([1, 2])
  })
})

describe('opForAction', () => {
  it('maps state actions to API writes', () => {
    const workout = w('w1')
    expect(opForAction({ type: 'ADD_WORKOUT', payload: workout })).toEqual({ key: 'workouts:w1', method: 'PUT', path: '/workouts/w1', body: workout })
    expect(opForAction({ type: 'DELETE_TEMPLATE', payload: 'split_1' })).toMatchObject({ key: 'templates:split_1', method: 'DELETE' })
    expect(opForAction({ type: 'DELETE_TEMPLATE', payload: 'split_1' }).path).toMatch(/^\/templates\/split_1\?at=2/)
    expect(opForAction({ type: 'LOG_BODYWEIGHT', payload: { id: 'bw_1', date: '2026-01-01', weight: 180 } }))
      .toMatchObject({ key: 'bodyweight:bw_1', method: 'POST', path: '/bodyweight' })
  })

  it('a size save sends the whole merged entry for that date', () => {
    const merged = { date: '2026-01-01', neck: 40, chest: 100, updatedAt: T2 }
    const op = opForAction({ type: 'SAVE_SIZE', payload: { date: '2026-01-01', chest: 100, updatedAt: T2 } }, { sizes: [merged] })
    expect(op).toEqual({ key: 'sizes:2026-01-01', method: 'PUT', path: '/sizes/2026-01-01', body: merged })
  })
})
