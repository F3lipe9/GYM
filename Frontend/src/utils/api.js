import { load, save, remove } from './storage'

// Set at build time (VITE_API_URL). Empty → the app runs local-only, exactly as before.
export const API_URL = (import.meta.env?.VITE_API_URL ?? '').replace(/\/+$/, '')
export const apiConfigured = API_URL !== ''

const TOKEN_KEY = 'authToken' // { token, expiresAt }

export class ApiError extends Error {
  // status 0 = the request never got an answer (offline, server asleep, CORS).
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function getToken() {
  const stored = load(TOKEN_KEY, null)
  if (!stored?.token) return null
  if (stored.expiresAt && Date.parse(stored.expiresAt) <= Date.now()) return null
  return stored.token
}

// VITE_NO_AUTH=true → the backend runs without a password; never log in, never send a token.
export const NO_AUTH = import.meta.env?.VITE_NO_AUTH === 'true'

export const isLoggedIn = () => NO_AUTH || getToken() !== null
export const clearToken = () => remove(TOKEN_KEY)

export async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && !NO_AUTH) {
    const token = getToken()
    if (!token) throw new ApiError(401, 'Not logged in')
    headers.Authorization = `Bearer ${token}`
  }

  let res
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server')
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`)
  }
  return res.status === 204 ? null : res.json()
}

export async function login(password) {
  const data = await api('/auth/login', { method: 'POST', body: { password }, auth: false })
  save(TOKEN_KEY, { token: data.token, expiresAt: data.expiresAt })
}

// Free-tier hosts sleep when idle; this wakes the server early. Failures don't matter.
export function wakeServer() {
  if (apiConfigured) api('/health', { auth: false }).catch(() => {})
}
