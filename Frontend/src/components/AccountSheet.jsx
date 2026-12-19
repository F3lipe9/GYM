import { useState } from 'react'
import Sheet from './Sheet'
import { useApp } from '../context/AppContext'
import styles from './AccountSheet.module.css'
import { NO_AUTH } from '../utils/api'
import { useScheme } from '../utils/theme'

function fmtWhen(iso) {
  if (!iso) return 'never'
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function statusText({ status, pending, error }) {
  const waiting = pending > 0 ? ` · ${pending} ${pending === 1 ? 'change' : 'changes'} waiting` : ''
  if (status === 'syncing') return `Syncing…${waiting}`
  if (status === 'offline') return `Server unreachable${waiting}. Will retry automatically.`
  if (status === 'error') return `Sync problem: ${error}${waiting}`
  return pending > 0 ? `${pending} ${pending === 1 ? 'change' : 'changes'} waiting to sync` : 'Everything is synced'
}

// Login + sync status. Sync is optional: without a configured server the app is local-only.
export default function AccountSheet({ open, onClose }) {
  const { sync, login, logout, syncNow } = useApp()
  const { name: schemeName, names: schemeNames, setScheme } = useScheme()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [loginError, setLoginError] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!password || busy) return
    setBusy(true)
    setLoginError('')
    try {
      await login(password)
      setPassword('')
    } catch (err) {
      setLoginError(
        err.status === 401 ? 'Wrong password.'
          : err.status === 429 ? 'Too many attempts. Try again in a few minutes.'
            : err.status === 0 ? 'Cannot reach the server. It may be waking up, try again in a moment.'
              : err.message
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} title="Sync" onClose={onClose}>
      <div className={styles.schemeRow}>
        <label htmlFor="color-scheme" className={styles.schemeLabel}>COLOR SCHEME</label>
        <select
          id="color-scheme"
          className={styles.schemeSelect}
          value={schemeName}
          onChange={(e) => setScheme(e.target.value)}
        >
          {schemeNames.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>
      {!sync.configured ? (
        <p className={styles.text}>
          Sync is off: this build has no server configured. All data stays on this device.
        </p>
      ) : sync.loggedIn ? (
        <>
          <p className={`${styles.status} ${sync.status === 'error' || sync.status === 'offline' ? styles.warn : ''}`}>
            {statusText(sync)}
          </p>
          <p className={styles.text}>Last synced: {fmtWhen(sync.lastSyncedAt)}</p>
          <button className={styles.primaryBtn} onClick={() => syncNow(true)} disabled={sync.status === 'syncing'}>
            SYNC NOW
          </button>
          {!NO_AUTH && (
            <>
              <button className={styles.secondaryBtn} onClick={logout}>
                LOG OUT
              </button>
              <p className={styles.hint}>Logging out keeps everything on this device.</p>
            </>
          )}
        </>
      ) : (
        <form onSubmit={submit} className={styles.form}>
          <p className={styles.text}>
            Log in to back up your data and sync it across devices. The app keeps working offline either way.
            {sync.pending > 0 && ` ${sync.pending} ${sync.pending === 1 ? 'change is' : 'changes are'} waiting to sync.`}
          </p>
          {sync.error && <p className={`${styles.status} ${styles.warn}`}>{sync.error}</p>}
          <input
            type="password"
            placeholder="Password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {loginError && <p className={`${styles.status} ${styles.warn}`}>{loginError}</p>}
          <button className={styles.primaryBtn} type="submit" disabled={!password || busy}>
            {busy ? 'LOGGING IN…' : 'LOG IN'}
          </button>
        </form>
      )}
    </Sheet>
  )
}
