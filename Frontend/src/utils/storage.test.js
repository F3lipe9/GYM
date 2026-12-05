import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { load, save } from './storage'
import { reducer, stamp } from '../context/AppContext'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('storage.save', () => {
  it('returns ok and round-trips', () => {
    expect(save('k', { a: 1 })).toEqual({ ok: true })
    expect(load('k')).toEqual({ a: 1 })
  })

  it('catches write errors instead of throwing', () => {
    const boom = new Error('QuotaExceededError')
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw boom })
    expect(save('k', 1)).toEqual({ ok: false, error: boom })
  })
})

describe('stamp + reducer', () => {
  const now = '2026-02-01T10:00:00.000Z'
  const empty = { workouts: [], exercises: [], bodyweight: [], templates: [], sizes: [] }

  it('new records get createdAt and updatedAt', () => {
    const a = stamp({ type: 'ADD_WORKOUT', payload: { id: 'w1', date: '2026-02-01', exercises: [] } }, now)
    expect(a.payload).toMatchObject({ createdAt: now, updatedAt: now })
  })

  it('bodyweight entries get an id', () => {
    const a = stamp({ type: 'LOG_BODYWEIGHT', payload: { date: '2026-02-01', weight: 180 } }, now)
    expect(a.payload.id).toMatch(/^bw_/)
    expect(a.payload.updatedAt).toBe(now)
  })

  it('a same-day size save merges, keeps createdAt and bumps updatedAt', () => {
    const first = reducer(empty, stamp({ type: 'SAVE_SIZE', payload: { date: '2026-02-01', neck: 40 } }, now))
    expect(first.sizes[0]).toEqual({ date: '2026-02-01', neck: 40, createdAt: now, updatedAt: now })

    const later = '2026-02-01T18:00:00.000Z'
    const second = reducer(first, stamp({ type: 'SAVE_SIZE', payload: { date: '2026-02-01', chest: 100 } }, later))
    expect(second.sizes).toEqual([{ date: '2026-02-01', neck: 40, chest: 100, createdAt: now, updatedAt: later }])
  })
})
