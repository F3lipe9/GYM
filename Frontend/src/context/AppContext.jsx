import { createContext, useContext, useReducer, useRef, useCallback, useMemo, useState, useEffect } from 'react'
import { load, save } from '../utils/storage'
import { makeId } from '../utils/id'
import { DEFAULT_EXERCISES } from '../data/defaultExercises'
import { api, apiConfigured, isLoggedIn, clearToken, login as apiLogin, wakeServer } from '../utils/api'
import { enqueue, flushOutbox, getOutbox, opForAction, pendingKeys } from '../utils/outbox'
import { mergeSnapshot } from '../utils/sync'

const AppContext = createContext(null)

const SLICES = ['workouts', 'exercises', 'bodyweight', 'templates', 'sizes']
const SETTINGS_KEY = 'settings:sizeUnit' // outbox key for the settings write

const customOnly = (exercises) => exercises.filter((e) => !e.isDefault)

function loadState() {
  const stored = load('exercises', null)
  return {
    workouts: load('workouts', []),
    exercises: [...DEFAULT_EXERCISES, ...(Array.isArray(stored) ? customOnly(stored) : [])],
    bodyweight: load('bodyweight', []),
    templates: load('templates', []),
    sizes: load('sizes', []),
  }
}

// Pure: timestamps and ids are added by stamp() before an action gets here.
export function reducer(state, action) {
  switch (action.type) {
    case 'ADD_WORKOUT':
      return { ...state, workouts: [...state.workouts, action.payload] }
    case 'DELETE_WORKOUT':
      return { ...state, workouts: state.workouts.filter((w) => w.id !== action.payload) }
    case 'ADD_EXERCISE':
      return { ...state, exercises: [...state.exercises, action.payload] }
    case 'DELETE_EXERCISE':
      return { ...state, exercises: state.exercises.filter((e) => e.id !== action.payload) }
    case 'LOG_BODYWEIGHT':
      return { ...state, bodyweight: [...state.bodyweight, action.payload] }
    case 'SAVE_SIZE': {
      // One entry per date: merge into an existing one, otherwise append.
      const exists = state.sizes.some((s) => s.date === action.payload.date)
      return {
        ...state,
        sizes: exists
          ? state.sizes.map((s) => (s.date === action.payload.date ? { ...s, ...action.payload } : s))
          : [...state.sizes, { createdAt: action.payload.updatedAt, ...action.payload }],
      }
    }
    case 'ADD_TEMPLATE':
      return { ...state, templates: [...state.templates, action.payload] }
    case 'UPDATE_TEMPLATE':
      return {
        ...state,
        templates: state.templates.map((t) => (t.id === action.payload.id ? action.payload : t)),
      }
    case 'DELETE_TEMPLATE':
      return { ...state, templates: state.templates.filter((t) => t.id !== action.payload) }
    // Result of merging a server snapshot. payload.exercises holds custom exercises only.
    case 'MERGE':
      return {
        ...state,
        ...action.payload,
        exercises: [...DEFAULT_EXERCISES, ...customOnly(action.payload.exercises)],
      }
    default:
      return state
  }
}

// Adds createdAt / updatedAt (and an id for bodyweight) to records being written.
export function stamp(action, now = new Date().toISOString()) {
  const p = action.payload
  switch (action.type) {
    case 'ADD_WORKOUT':
    case 'ADD_EXERCISE':
    case 'ADD_TEMPLATE':
      return { ...action, payload: { ...p, createdAt: p.createdAt ?? now, updatedAt: now } }
    case 'LOG_BODYWEIGHT':
      return { ...action, payload: { id: makeId('bw_'), ...p, createdAt: now, updatedAt: now } }
    case 'UPDATE_TEMPLATE':
    case 'SAVE_SIZE':
      return { ...action, payload: { ...p, updatedAt: now } }
    default:
      return action
  }
}

// Writes every slice that changed. Defaults are never persisted (re-injected on load).
function persist(prev, next) {
  for (const key of SLICES) {
    if (prev[key] === next[key]) continue
    const res = save(key, key === 'exercises' ? customOnly(next[key]) : next[key])
    if (!res.ok) return res
  }
  return { ok: true }
}

// The synced part of the state, in the shape the API uses (custom exercises only).
const syncSlices = (state) => ({ ...state, exercises: customOnly(state.exercises) })

const loadSizeUnit = () => (load('sizeUnit', 'cm') === 'in' ? 'in' : 'cm')

export function AppProvider({ children }) {
  const [state, rawDispatch] = useReducer(reducer, null, loadState)
  const stateRef = useRef(state)
  const [sizeUnit, setSizeUnitState] = useState(loadSizeUnit)

  // status: 'idle' | 'syncing' | 'offline' | 'error'
  const [sync, setSync] = useState(() => ({
    configured: apiConfigured,
    loggedIn: isLoggedIn(),
    status: 'idle',
    error: null,
    pending: getOutbox().length,
    lastSyncedAt: load('lastSyncedAt', null),
  }))
  const syncRun = useRef({ running: false, again: false, pull: false })

  // localStorage is the source of truth for the UI. Every action is persisted
  // synchronously *before* the UI updates, and the result is reported, so a caller
  // (e.g. FINISH WORKOUT) can keep its data when the write fails.
  const commit = useCallback((action) => {
    const prev = stateRef.current
    const next = reducer(prev, action)
    const res = persist(prev, next)
    if (!res.ok) return { res, next: prev }
    stateRef.current = next
    rawDispatch(action)
    return { res, next }
  }, [])

  // Local-first sync. Order matters: one-time import → flush queued writes → pull
  // the server snapshot and merge it. Any failure leaves the outbox intact, so the
  // next run (app start, back online, next change, SYNC NOW) simply retries.
  const runSync = useCallback(async (pull = true) => {
    if (!apiConfigured) return
    if (!isLoggedIn()) {
      setSync((s) => ({ ...s, loggedIn: false, pending: getOutbox().length }))
      return
    }
    const run = syncRun.current
    if (run.running) {
      run.again = true
      run.pull ||= pull
      return
    }
    run.running = true
    setSync((s) => ({ ...s, loggedIn: true, status: 'syncing', error: null }))

    try {
      // One-time upload of everything already on this device. Idempotent on the server.
      if (!load('importedToServer', false) && load('schemaVersion', 1) >= 4) {
        const unit = load('sizeUnit', null)
        await api('/import', {
          method: 'POST',
          body: {
            ...syncSlices(stateRef.current),
            settings: unit ? { sizeUnit: unit, updatedAt: load('sizeUnitUpdatedAt', new Date(0).toISOString()) } : undefined,
          },
        })
        save('importedToServer', true)
      }

      await flushOutbox((op) => api(op.path, { method: op.method, body: op.body }))

      let lastSyncedAt
      if (pull) {
        const remote = await api('/data')
        const { slices, changed } = mergeSnapshot(syncSlices(stateRef.current), remote, pendingKeys())
        if (changed) commit({ type: 'MERGE', payload: slices })

        const theirs = remote.settings
        if (theirs && !pendingKeys().has(SETTINGS_KEY) && theirs.updatedAt > load('sizeUnitUpdatedAt', '')) {
          save('sizeUnit', theirs.sizeUnit)
          save('sizeUnitUpdatedAt', theirs.updatedAt)
          setSizeUnitState(theirs.sizeUnit)
        }
        lastSyncedAt = new Date().toISOString()
        save('lastSyncedAt', lastSyncedAt)
      }
      setSync((s) => ({ ...s, status: 'idle', error: null, lastSyncedAt: lastSyncedAt ?? s.lastSyncedAt }))
    } catch (err) {
      if (err.status === 401) {
        clearToken()
        setSync((s) => ({ ...s, loggedIn: false, status: 'idle', error: 'Login expired. Log in again to sync.' }))
      } else {
        setSync((s) => ({ ...s, status: err.status === 0 ? 'offline' : 'error', error: err.message }))
      }
    } finally {
      run.running = false
      setSync((s) => ({ ...s, pending: getOutbox().length }))
      if (run.again) {
        const again = run.pull
        run.again = false
        run.pull = false
        runSync(again)
      }
    }
  }, [commit])

  // Queue the server write for a local change, then try to send it right away.
  const queue = useCallback((op) => {
    if (!apiConfigured || !op) return
    enqueue(op)
    setSync((s) => ({ ...s, pending: getOutbox().length }))
    runSync(false)
  }, [runSync])

  // Returns { ok: true } or { ok: false, error }. "ok" means written locally; the
  // server copy follows through the outbox and never blocks the UI.
  const dispatch = useCallback((action) => {
    const stamped = stamp(action)
    const { res, next } = commit(stamped)
    if (res.ok) queue(opForAction(stamped, next))
    return res
  }, [commit, queue])

  const setSizeUnit = useCallback((unit) => {
    const updatedAt = new Date().toISOString()
    setSizeUnitState(unit)
    save('sizeUnit', unit)
    save('sizeUnitUpdatedAt', updatedAt)
    queue({ key: SETTINGS_KEY, method: 'PUT', path: '/settings', body: { sizeUnit: unit, updatedAt } })
  }, [queue])

  const login = useCallback(async (password) => {
    await apiLogin(password)
    await runSync(true)
  }, [runSync])

  const logout = useCallback(() => {
    clearToken()
    setSync((s) => ({ ...s, loggedIn: false, status: 'idle', error: null }))
  }, [])

  useEffect(() => {
    if (!apiConfigured) return
    wakeServer()
    runSync(true)

    const onOnline = () => runSync(true)
    // An installed PWA is resumed far more often than it is started.
    const onVisible = () => document.visibilityState === 'visible' && runSync(true)
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [runSync])

  const value = useMemo(
    () => ({ state, dispatch, sizeUnit, setSizeUnit, sync, login, logout, syncNow: runSync }),
    [state, dispatch, sizeUnit, setSizeUnit, sync, login, logout, runSync]
  )
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  return useContext(AppContext)
}
