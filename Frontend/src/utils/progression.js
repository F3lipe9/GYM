import { compareWorkouts } from './dates'

// Smallest loadable change, in lbs. Change this one constant for finer steps (e.g. 2.5).
export const STEP = 5

// Round to the nearest STEP. `pct` is an integer percentage so the division is exact
// and halves always round up (150 → 157.5 → 160), with no float drift.
const scaled = (weight, pct) => Math.round((weight * pct) / (100 * STEP)) * STEP

// 5% up, rounded to the nearest STEP, but always at least one STEP.
export const stepUp = (top) => Math.max(scaled(top, 105), top + STEP)
// 5% down, rounded to the nearest STEP, at least one STEP, never below 0.
export const stepDown = (top) => Math.max(0, Math.min(scaled(top, 95), top - STEP))

// Returns a Map of exerciseId → { suggested, topWeight, prefillReps } based on each
// exercise's most recent session — latest by (date, createdAt), not array position.
// Rules use the worst (min reps) set at the top weight; lighter sets are ignored:
//   >= 10 reps → step up     5–9 reps → hold     < 5 reps → step down
// prefillReps: 5 when the weight goes up, otherwise the best reps at last session's top weight.
export function getSuggestionDetails(workouts) {
  const seen = new Map()
  const sorted = [...workouts].sort(compareWorkouts)

  for (let i = sorted.length - 1; i >= 0; i--) {
    for (const entry of sorted[i].exercises) {
      if (seen.has(entry.exerciseId) || entry.sets.length === 0) continue

      const topWeight = Math.max(...entry.sets.map((s) => s.weight))
      const topReps = entry.sets.filter((s) => s.weight === topWeight).map((s) => s.reps)
      const worstReps = Math.min(...topReps)

      let suggested
      if (worstReps >= 10) suggested = stepUp(topWeight)
      else if (worstReps >= 5) suggested = topWeight
      else suggested = stepDown(topWeight)

      const prefillReps = suggested > topWeight ? 5 : Math.max(...topReps)
      seen.set(entry.exerciseId, { suggested, topWeight, prefillReps })
    }
  }

  return seen
}

// Returns a Map of { exerciseId → suggestedWeight }.
export function getSuggestions(workouts) {
  const out = new Map()
  for (const [id, { suggested }] of getSuggestionDetails(workouts)) out.set(id, suggested)
  return out
}
