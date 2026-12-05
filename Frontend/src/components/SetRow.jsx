import { getSetMarkers } from '../utils/prs'
import styles from './SetRow.module.css'

// `set.phWeight` / `set.phReps` are suggested values shown as gray placeholders.
// Marking the set done commits them into any input that was left empty.
// `pr` is this exercise's getPRs() entry (undefined with no history).
export default function SetRow({ index, set, isActive, pr, onChange }) {
  const typed = set.weight !== '' && set.reps !== ''
  const markers = typed ? getSetMarkers(pr, Number(set.weight), Number(set.reps)) : null

  function toggleDone() {
    if (set.done) {
      onChange({ ...set, done: false })
      return
    }
    const weight = set.weight !== '' ? set.weight : set.phWeight ?? ''
    const reps = set.reps !== '' ? set.reps : set.phReps ?? ''
    if (weight === '' || reps === '') return
    onChange({ ...set, weight, reps, done: true })
  }

  return (
    <div className={`${styles.row} ${isActive ? styles.active : ''} ${set.done ? styles.isDone : ''}`}>
      <span className={`${styles.num} ${isActive ? styles.numActive : ''}`}>{index + 1}</span>
      <input
        type="number"
        inputMode="decimal"
        placeholder={set.phWeight ?? '-'}
        value={set.weight}
        onChange={(e) => onChange({ ...set, weight: e.target.value })}
        className={`${styles.input} ${isActive ? styles.inputActive : ''}`}
      />
      <input
        type="number"
        inputMode="numeric"
        placeholder={set.phReps ?? '-'}
        value={set.reps}
        onChange={(e) => onChange({ ...set, reps: e.target.value })}
        className={`${styles.input} ${isActive ? styles.inputActive : ''}`}
      />
      <div className={styles.checkWrap}>
        {markers && (markers.oneRM || markers.rep) && (
          <span className={styles.prBadges}>
            {markers.oneRM && <span className={styles.prBadge}>↑ 1RM</span>}
            {markers.rep && <span className={`${styles.prBadge} ${styles.repBadge}`}>↑ REP</span>}
          </span>
        )}
        <button
          className={`${styles.checkBtn} ${set.done ? styles.checkDone : ''}`}
          onClick={toggleDone}
          aria-label={set.done ? 'Unmark set' : 'Mark set done'}
        >
          <CheckIcon />
        </button>
      </div>
    </div>
  )
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}
