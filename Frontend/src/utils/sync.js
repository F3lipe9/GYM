// Pure merge of a server snapshot (GET /data) into the local slices.
//   - per record, last write wins by updatedAt
//   - server tombstones (deletedAt) remove the local copy
//   - records with a queued outbox write are never touched
//   - local records the server has not seen are kept (they are queued, or awaiting import)

const SLICE_KEYS = {
  workouts: (r) => r.id,
  exercises: (r) => r.id,
  templates: (r) => r.id,
  bodyweight: (r) => r.id,
  sizes: (r) => r.date,
}

function mergeList(collection, keyOf, local, remote, pending) {
  const byKey = new Map(local.map((r) => [keyOf(r), r]))
  let changed = false

  for (const theirs of remote) {
    const key = keyOf(theirs)
    if (pending.has(`${collection}:${key}`)) continue
    const mine = byKey.get(key)

    if (theirs.deletedAt) {
      if (mine) {
        byKey.delete(key)
        changed = true
      }
    } else if (!mine || theirs.updatedAt > (mine.updatedAt ?? '')) {
      byKey.set(key, theirs)
      changed = true
    }
  }

  return { list: changed ? [...byKey.values()] : local, changed }
}

// `local` and `remote`: { workouts, exercises (custom only), templates, bodyweight, sizes }.
// `pending`: Set of '<collection>:<key>' from the outbox.
// Returns { slices, changed }; unchanged slices keep their identity.
export function mergeSnapshot(local, remote, pending = new Set()) {
  const slices = {}
  let changed = false
  for (const [collection, keyOf] of Object.entries(SLICE_KEYS)) {
    const result = mergeList(collection, keyOf, local[collection] ?? [], remote[collection] ?? [], pending)
    slices[collection] = result.list
    changed ||= result.changed
  }
  return { slices, changed }
}
