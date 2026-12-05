import { compareWorkouts } from './dates'

// Sets above this many reps are too far from a max to estimate one (still count for volume).
export const MAX_E1RM_REPS = 12

// One-rep max: the actual weight for a single, otherwise the Epley estimate.
export function e1RM(weight, reps) {
  return reps === 1 ? weight : weight * (1 + reps / 30)
}

// Returns a map of exerciseId → {
//   weight, reps, date   top weight ever, reps of the first set at it, date first reached
//   best1RM              { value, estimated, weight, reps, date } | null (no set of ≤ 12 reps)
//   repsByWeight         Map weight → most reps ever done at exactly that weight
// }
export function getPRs(workouts) {
  const prs = {}

  for (const workout of [...workouts].sort(compareWorkouts)) {
    for (const entry of workout.exercises) {
      if (entry.sets.length === 0) continue

      const pr = (prs[entry.exerciseId] ??= {
        weight: -Infinity, reps: 0, date: null, best1RM: null, repsByWeight: new Map(),
      })

      const topWeight = Math.max(...entry.sets.map((s) => s.weight))
      if (topWeight > pr.weight) {
        pr.weight = topWeight
        pr.reps = entry.sets.find((s) => s.weight === topWeight).reps
        pr.date = workout.date
      }

      for (const { weight, reps } of entry.sets) {
        if (reps > (pr.repsByWeight.get(weight) ?? 0)) pr.repsByWeight.set(weight, reps)

        if (reps < 1 || reps > MAX_E1RM_REPS) continue
        const value = e1RM(weight, reps)
        const best = pr.best1RM
        // A real single wins a tie with an estimate.
        if (!best || value > best.value || (value === best.value && best.estimated && reps === 1)) {
          pr.best1RM = { value, estimated: reps !== 1, weight, reps, date: workout.date }
        }
      }
    }
  }

  return prs
}

// Most reps ever done at `weight` or heavier (0 if never). `pr` is one getPRs() value.
export function maxRepsAtOrAbove(pr, weight) {
  let max = 0
  if (pr) for (const [w, reps] of pr.repsByWeight) if (w >= weight && reps > max) max = reps
  return max
}

// PR markers for a set being logged, compared against all saved history:
//   oneRM  its (e)1RM beats the best ever (ties don't count; only sets of ≤ 12 reps)
//   rep    more reps than ever at this weight or heavier
export function getSetMarkers(pr, weight, reps) {
  if (!(weight > 0) || !(reps >= 1)) return { oneRM: false, rep: false }
  return {
    oneRM: reps <= MAX_E1RM_REPS && e1RM(weight, reps) > (pr?.best1RM?.value ?? 0),
    rep: reps > maxRepsAtOrAbove(pr, weight),
  }
}
