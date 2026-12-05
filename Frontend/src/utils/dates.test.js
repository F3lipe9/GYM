import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import { localISODate, parseLocalDate, compareWorkouts } from './dates'
import { calcStreak } from './streak'

const realTZ = process.env.TZ

beforeAll(() => {
  process.env.TZ = 'America/New_York'
  vi.useFakeTimers()
  // 23:30 on Jan 15 in New York = 04:30 on Jan 16 in UTC.
  vi.setSystemTime(new Date('2026-01-16T04:30:00Z'))
})

afterAll(() => {
  vi.useRealTimers()
  process.env.TZ = realTZ
})

describe('local dates at 23:30 America/New_York', () => {
  it('the test really runs in New York time', () => {
    expect(new Date().getTimezoneOffset()).toBe(300)
    expect(new Date().toISOString().slice(0, 10)).toBe('2026-01-16') // the old UTC bug
  })

  it('today does not roll forward to the UTC date', () => {
    expect(localISODate()).toBe('2026-01-15')
  })

  it('round-trips through parseLocalDate', () => {
    expect(localISODate(parseLocalDate('2026-03-08'))).toBe('2026-03-08') // DST start
    expect(localISODate(parseLocalDate('2026-12-31'))).toBe('2026-12-31')
  })

  it('streak counts back from the local today', () => {
    const w = (date) => ({ date, exercises: [] })
    expect(calcStreak([w('2026-01-15'), w('2026-01-14'), w('2026-01-12')])).toBe(2)
    expect(calcStreak([w('2026-01-14')])).toBe(0) // nothing today
    expect(calcStreak([])).toBe(0)
  })

  it('streak crosses a DST change without skipping a day', () => {
    const w = (date) => ({ date, exercises: [] })
    expect(calcStreak([w('2026-03-09'), w('2026-03-08'), w('2026-03-07')], '2026-03-09')).toBe(3)
  })
})

describe('compareWorkouts', () => {
  it('orders by date, then createdAt', () => {
    const a = { date: '2026-01-02', createdAt: '2026-01-02T10:00:00.000Z' }
    const b = { date: '2026-01-02', createdAt: '2026-01-02T18:00:00.000Z' }
    const c = { date: '2026-01-01', createdAt: '2026-01-05T00:00:00.000Z' }
    expect([b, a, c].sort(compareWorkouts)).toEqual([c, a, b])
  })
})
