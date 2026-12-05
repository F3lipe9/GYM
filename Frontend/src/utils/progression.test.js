import { describe, it, expect } from 'vitest'
import { getSuggestionDetails, getSuggestions, stepUp, stepDown } from './progression'

const w = (date, sets, extra = {}) => ({ id: date, date, exercises: [{ exerciseId: 'bench-press', sets }], ...extra })
const s = (weight, reps) => ({ weight, reps })

describe('5% step, rounded to 5 lb, minimum one step', () => {
  it.each([
    [15, 20, 10],
    [50, 55, 45],
    [135, 140, 130],
    [225, 235, 215],
    [315, 330, 300],
  ])('top %i → up %i, down %i', (top, up, down) => {
    expect(stepUp(top)).toBe(up)
    expect(stepDown(top)).toBe(down)
  })

  it('a half rounds up, with no float drift (150 → 157.5 → 160)', () => {
    expect(stepUp(150)).toBe(160)
  })

  it('never goes below 0', () => {
    expect(stepDown(2.5)).toBe(0)
    expect(stepDown(0)).toBe(0)
  })
})

describe('progression', () => {
  it('>= 10 reps on every top set → up', () => {
    expect(getSuggestions([w('2026-01-01', [s(100, 10), s(100, 12)])]).get('bench-press')).toBe(105)
    expect(getSuggestions([w('2026-01-01', [s(225, 10)])]).get('bench-press')).toBe(235)
  })

  it('5–9 reps → hold', () => {
    expect(getSuggestions([w('2026-01-01', [s(100, 10), s(100, 9)])]).get('bench-press')).toBe(100)
    expect(getSuggestions([w('2026-01-01', [s(100, 5)])]).get('bench-press')).toBe(100)
  })

  it('< 5 reps → down', () => {
    expect(getSuggestions([w('2026-01-01', [s(100, 4)])]).get('bench-press')).toBe(95)
    expect(getSuggestions([w('2026-01-01', [s(315, 2)])]).get('bench-press')).toBe(300)
  })

  it('ignores drop sets below the top weight', () => {
    const d = getSuggestionDetails([w('2026-01-01', [s(100, 10), s(80, 3), s(60, 2)])]).get('bench-press')
    expect(d.topWeight).toBe(100)
    expect(d.suggested).toBe(105)
  })

  it('skips entries with no sets and falls back to an older session', () => {
    const out = getSuggestions([w('2026-01-01', [s(100, 10)]), w('2026-01-02', [])])
    expect(out.get('bench-press')).toBe(105)
  })

  it('uses the latest session by date, not by array position', () => {
    // A back-dated workout saved last must not win.
    const out = getSuggestions([w('2026-01-10', [s(120, 6)]), w('2026-01-01', [s(100, 10)])])
    expect(out.get('bench-press')).toBe(120)
  })

  it('breaks same-date ties with createdAt', () => {
    const evening = w('2026-01-10', [s(130, 6)], { id: 'pm', createdAt: '2026-01-10T23:00:00.000Z' })
    const morning = w('2026-01-10', [s(100, 6)], { id: 'am', createdAt: '2026-01-10T12:00:00.000Z' })
    expect(getSuggestions([evening, morning]).get('bench-press')).toBe(130)
  })

  it('no history → no suggestion', () => {
    expect(getSuggestions([]).size).toBe(0)
  })
})

describe('rep prefill', () => {
  const reps = (sets) => getSuggestionDetails([w('2026-01-01', sets)]).get('bench-press').prefillReps

  it('weight goes up → 5', () => {
    expect(reps([s(100, 10), s(100, 12)])).toBe(5)
  })

  it('hold → max reps among the sets at the top weight', () => {
    expect(reps([s(100, 8), s(100, 6), s(80, 15)])).toBe(8)
  })

  it('down → max reps among the sets at the top weight', () => {
    expect(reps([s(100, 4), s(100, 3)])).toBe(4)
  })
})
