import { load, save } from './storage'
import { makeId } from './id'

// Queue of server writes that have not been confirmed yet, kept in localStorage so
// it survives reloads and offline sessions. Each op:
//   { opId, key: '<collection>:<id>', method, path, body? }
const OUTBOX_KEY = 'outbox'

export const getOutbox = () => load(OUTBOX_KEY, [])

// Records with a queued write. A server snapshot must never overwrite these.
export const pendingKeys = () => new Set(getOutbox().map((op) => op.key))

// A newer op for the same record replaces the queued one: only the latest state
// needs to reach the server (create → delete collapses to just the delete).
export function enqueue(op) {
  const queue = getOutbox().filter((queued) => queued.key !== op.key)
  queue.push({ opId: makeId('op_'), ...op })
  return save(OUTBOX_KEY, queue)
}

// Turns a (stamped) state action into the server write that mirrors it, or null.
// `next` is the state after the action.
export function opForAction(action, next) {
  const p = action.payload
  const put = (coll, id, body) => ({ key: `${coll}:${id}`, method: 'PUT', path: `/${coll}/${encodeURIComponent(id)}`, body })
  const del = (coll, id) => ({
    key: `${coll}:${id}`,
    method: 'DELETE',
    path: `/${coll}/${encodeURIComponent(id)}?at=${encodeURIComponent(new Date().toISOString())}`,
  })

  switch (action.type) {
    case 'ADD_WORKOUT': return put('workouts', p.id, p)
    case 'DELETE_WORKOUT': return del('workouts', p)
    case 'ADD_EXERCISE': return put('exercises', p.id, p)
    case 'DELETE_EXERCISE': return del('exercises', p)
    case 'ADD_TEMPLATE':
    case 'UPDATE_TEMPLATE': return put('templates', p.id, p)
    case 'DELETE_TEMPLATE': return del('templates', p)
    case 'LOG_BODYWEIGHT': return { key: `bodyweight:${p.id}`, method: 'POST', path: '/bodyweight', body: p }
    // Same-day saves merge locally, so send the whole merged entry.
    case 'SAVE_SIZE': return put('sizes', p.date, next.sizes.find((s) => s.date === p.date))
    default: return null
  }
}

// Sends queued ops oldest first. An op leaves the queue once the server has answered:
// success, or a rejection that a retry cannot fix (400/404/…). Anything else (offline,
// server error, expired login) stops the flush and keeps the queue for the next try.
// `send(op)` performs the request and throws an error with a `status` on failure.
export async function flushOutbox(send) {
  for (;;) {
    const op = getOutbox()[0]
    if (!op) return

    try {
      await send(op)
    } catch (err) {
      const permanent = err.status >= 400 && err.status < 500 && ![401, 403, 408, 429].includes(err.status)
      if (!permanent) throw err
      console.error('Dropping a change the server rejected:', op, err)
    }
    // Remove by opId: the op may have been replaced by a newer one while in flight.
    save(OUTBOX_KEY, getOutbox().filter((queued) => queued.opId !== op.opId))
  }
}
