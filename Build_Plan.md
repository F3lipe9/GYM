# GymLog — Plan: Logic Fixes + Backend Migration

---

## 0. Scope

| # | Change | Phase |
|---|---|---|
| 1 | Vitest tests for the pure logic modules | A |
| 2 | Local dates everywhere (drop UTC `toISOString` dates) | B |
| 3 | Progression uses the latest workout **by date**, not array position | B |
| 4 | `save` catches write errors; FINISH never loses a session | B |
| 5 | Progression step = **5%**, rounded to the nearest 5 lb, minimum +5 | C |
| 6 | 1RM = actual weight if reps = 1, otherwise **Epley estimate** | C |
| 7 | PR markers account for reps (two markers) | C |
| 8 | Every added exercise autofills suggested weight + reps | C |
| 9 | Node.js (TypeScript) backend + MongoDB, local-first sync | D–F |

---

## 1. Decisions made

| # | Decision |
|---|---|
| S1 | Order is tests → fixes → logic changes → backend. |
| S2 | 5% progression with rounding and a guaranteed minimum step (rule in C1). |
| S3 | e1RM only counts sets of **12 reps or fewer**. |
| S4 | The "Top weight" badge stays next to the e1RM badge. |
| S5 | Autofilled values are **placeholders**. Only sets marked **done** are saved. |
| S6 | Rep prefill depends on direction: weight up → prefill 5; hold or down → last session's max reps. |
| S7 | Auth token is a bearer token in localStorage with a short expiry. |
| S8 | Local-first sync with an outbox queue (so offline works; settles the old offline-vs-online question). |
| Q1 | Reason for the backend: **learning / resume.** |
| Q2 | **Single user.** One password from an env var, no signup. |
| Q5 | Backend in **TypeScript.** |
| Q6 | Rounding: **nearest 5 lb, minimum +5.** |
| Q7 | "Last session's max reps" = max reps among sets **at the top weight**. |
| Q8 | **Two PR markers:** "↑ 1RM" and "↑ REP". |
| Q11 | Old evening workouts with a possibly wrong UTC date are **accepted as is.** |
| Q4 | Hosting on a **free tier** (cold starts are hidden by local-first sync). |
| Q10 | The in-progress draft stays **local only.** |

## 2. Phase order

| Phase | Content | Depends on |
|---|---|---|
| A | Vitest + characterization tests | — |
| B | Local dates, sort-by-date, save errors, schema v4 | A |
| C | 5% progression, Epley, PR with reps, autofill | A, B |
| D | Backend: API, MongoDB, auth | — |
| E | Frontend → API with outbox sync, one-time import | D |
| F | Deploy + phone end-to-end test | E |

---

## 3. Phase A — Test safety net

1. `npm i -D vitest` in `Frontend/`; add `"test": "vitest run"`.
2. Write tests against **current** behavior first, so every later phase shows exactly what it changes:
   - `progression.test.js`: ≥10 reps → up, 5–9 → hold, <5 → down, floor at 0, drop sets ignored, empty sets skipped.
   - `prs.test.js`: top weight, reps of the first set at that weight, and the zero-sets `-Infinity` case (add a guard).
   - `volume.test.js`: same-date workouts combine, ascending order.
   - `migrations.test.js`: v1→v2 remap, removed defaults revived, idempotent on a second run, untouched data stays identical.
3. Add `npm test` to `deploy.yml` **before** `npm run build`, so a failing test blocks the deploy.

**Done when:** CI is green, and deliberately breaking `progression.js` turns it red.

---

## 4. Phase B — Correctness fixes

### B1. Local dates
- New `utils/dates.js` exporting `localISODate(d = new Date())`, built from `getFullYear/getMonth/getDate`. It never goes through UTC.
- Replace every `toISOString().slice(0,10)` and `todayISO`. This covers streak, heatmap, Progress ranges, the Log date default and `localToday` (merge into the new helper).
- Test with a mocked clock at 23:30 America/New_York: today's date must not roll forward.
- Existing workouts are not touched (Q11). Evening workouts logged before this fix may sit one day ahead; streak and heatmap may show that quirk for old data.

### B2. Schema v4 — `createdAt` / `updatedAt`
- Workouts have no `createdAt`, so same-date ties can't be broken. Migration v4 adds `createdAt` (parsed from the id's timestamp if `id.js` embeds one, otherwise from array index order) and `updatedAt` on every record. Phase E needs `updatedAt`.
- Bump `SCHEMA_VERSION` to 4, with migration tests.

### B3. Progression by date
- In `getSuggestionDetails`, sort a copy by `(date, createdAt)` ascending and take the last occurrence per exercise.
- Check any other place that computes "latest" (Progress "current volume" should already sort by date; confirm).

### B4. Save-error handling
- `storage.save` wraps in try/catch and returns `{ ok, error }`.
- FINISH clears the draft **only after** the save succeeds; on failure it keeps the draft and shows an error toast.
- After Phase E, "saved" means "written locally". A failed server write goes to the outbox retry queue and never blocks you.

---

## 5. Phase C — Progression, 1RM, PR, autofill

### C1. 5% progression
```
STEP = 5 lb
up:   max(roundTo(top * 1.05, STEP), top + STEP)
hold: top
down: max(0, min(roundTo(top * 0.95, STEP), top - STEP))
```
| Top weight | Result up | Result down |
|---|---|---|
| 15 | 20 | 10 |
| 50 | 55 | 45 |
| 135 | 140 | 130 |
| 225 | 235 | 215 |
| 315 | 330 | 300 |

Known tradeoff: on small lifts the real jump is +5 (a third on a 15 lb raise), not 5%. The rule can't beat the equipment: a 5 lb step is the smallest loadable change. If that bothers you later, the fix is a smaller step (e.g. 2.5 lb), which is a one-constant change.

### C2. Epley 1RM (S3, S4)
- `e1RM(w, r) = r === 1 ? w : w * (1 + r / 30)`, displayed to 1 decimal.
- Only sets with `reps ≤ 12` count. Sets above 12 still count for volume.
- Per exercise, the best e1RM across all sets in all workouts. Label it **"1RM"** when it comes from an actual 1-rep set and **"e1RM"** when it's estimated.
- The "Top weight" badge stays next to it.

### C3. PR markers (Q8)
- **"↑ 1RM":** the set's e1RM beats the exercise's all-time best e1RM (ties don't count).
- **"↑ REP":** more reps than ever at this weight **or heavier**. Computed from all history.
- Both can show on one set. `getPRs` is extended to return best e1RM and a lookup for max reps at or above a given weight; `SetRow` reads both.
- Tests for both rules are written before the code.

### C4. Autofill (S5, S6, Q7)
- New shared helper `prefillSets(exerciseId, setCount)` used by the ExercisePicker add, START FROM SPLIT, and Splits → START WORKOUT (`buildEntriesFromTemplate`).
- Weight prefill = the suggestion from C1. Rep prefill: **5** if the weight went up; otherwise the max reps among sets at last session's top weight (Q7).
- Prefilled values render as gray placeholders. Tapping done on a set with empty inputs commits the placeholders.
- **FINISH now saves only sets marked done.** This replaces the old rule "both fields filled", which would otherwise save sets you never performed.
- No history for an exercise → no prefill, as today.

---

## 6. Phase D — Backend

### Stack
| Layer | Choice |
|---|---|
| Runtime | Node 20 |
| Language | TypeScript |
| Framework | Express |
| DB | MongoDB Atlas (free tier) |
| ODM | Mongoose |
| Validation | zod on request bodies (types inferred from the schemas) |
| Auth | Single user: one password hash from env, JWT bearer token with short expiry (S7) |
| Tests | Vitest + supertest + mongodb-memory-server |

### Layout
```
Backend/
├── src/
│   ├── app.ts  server.ts  config.ts
│   ├── middleware/   (auth, errorHandler, validate)
│   ├── models/       (Workout, Exercise, Template, Bodyweight, Size, Settings)
│   ├── routes/       (one file per resource)
│   └── services/     (import, sync)
└── test/
```
Because you're the only user, there is no `User` collection and no signup. Records still carry a `userId` constant so multi-user can be added later without a migration.

### Data model
- Every document has `userId`, a client-generated `id` (unique), `createdAt`, `updatedAt`, `deletedAt?`.
- **Dates stay `'YYYY-MM-DD'` strings, not `Date`.** A `Date` is stored in UTC and would bring back the B1 bug.
- `exercises` holds **custom only**. Defaults stay in frontend source with fixed slugs; the `REMOVED_DEFAULTS` rules are unchanged.
- `sizes` is unique on `date`. `settings` holds `sizeUnit`.
- Client-generated ids make every write an idempotent upsert, which is what makes offline retries safe.

### API
```
POST   /auth/login
GET    /data                    full snapshot
PUT    /workouts/:id            upsert          DELETE → soft delete (tombstone)
PUT    /exercises/:id           DELETE /exercises/:id
PUT    /templates/:id           DELETE /templates/:id
POST   /bodyweight
PUT    /sizes/:date
PUT    /settings
POST   /import                  bulk, idempotent
GET    /health
```

### Security
CORS allowlist limited to your GitHub Pages origin, helmet, a rate limit on `/auth/login`, secrets only in host env vars, passwords stored as bcrypt hashes. Bearer token in localStorage (S7): the accepted tradeoff is XSS exposure, kept low by having no third-party scripts besides Google Fonts and no `dangerouslySetInnerHTML`.

---

## 7. Phase E — Frontend on the API (S8)

- localStorage stays the UI's source of truth, so the app works fully offline.
- Every mutation also goes into an `outbox` queue in localStorage. It flushes on app start, on the `online` event, a            znd after each mutation.
- On load: `GET /data`, merged per record by `id` using `updatedAt` (last write wins). Records still in the outbox are never overwritten.
- Deletes are tombstones, so deleted records don't reappear from another device.
- **One-time import:** after the first login, if `schemaVersion ≥ 4` and `importedToServer` isn't set, POST all slices to `/import`, then set the flag. Idempotent, so a repeat is harmless.
- `workout_draft` stays local only and is never sent to the server (Q10).
- `useLocalStorage.js` (unused) is deleted in this phase.

---

## 8. Phase F — Deploy and verify

- Frontend stays on GitHub Pages (`/GYM/` base unchanged). `VITE_API_URL` is injected at build time from a GitHub Actions variable.
- Backend runs on a free-tier Node host (Q4). It may sleep when idle; the first request after a pause can take tens of seconds, which the outbox hides. `/health` is pinged on app start to wake it early.
- Backend CI runs tests, then deploys on push to `main` when `Backend/**` changes.
- Phone end-to-end: Add to Home Screen, log a workout in airplane mode, reconnect, confirm it's on the server, open it on a second device.

---
