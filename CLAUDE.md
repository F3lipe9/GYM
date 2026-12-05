# GymLog — Project Description & Build Plan

## Project Description

GymLog is a personal progressive overload tracker built as a PWA (Progressive Web App). It runs in the browser, installs to your phone's home screen, and stores all data locally (local-first). An optional single-user backend (`Backend/`, Node + TypeScript + MongoDB) backs the data up and syncs it across devices; without `VITE_API_URL` the app is local-only. No third-party services apart from the Google Fonts request for Barlow Condensed.

The core purpose is simple: log your workouts, track your progress, and get told when to increase weight — without the noise of a commercial app.

See [HIGH_LEVEL.md](HIGH_LEVEL.md) and [LOW_LEVEL.md](LOW_LEVEL.md) for the detailed architecture and implementation reference.

---

## Tech Stack

| Layer | Choice | Reason |
|---|---|---|
| Framework | React + Vite | Component-based, fast dev experience, easy PWA setup |
| Styling | CSS Modules + CSS variables | Scoped styles, no runtime overhead |
| Routing | React Router v6 | Client-side navigation (`BrowserRouter`, basename `/GYM`) |
| State | React Context + useReducer | Lightweight, no external library needed |
| Persistence | localStorage (source of truth for the UI) | Works fully offline |
| Sync | Outbox queue → REST API (`Backend/`) | Local-first; last write wins per record (`updatedAt`), deletes are tombstones |
| Backend | Node 20, TypeScript, Express, Mongoose (MongoDB Atlas), zod, JWT | Single user: one password hash from env, no signup |
| Tests | Vitest (frontend logic; backend with supertest + mongodb-memory-server) | `npm test` in `Frontend/` and `Backend/`; both run in CI before deploy |
| PWA | vite-plugin-pwa | Auto-generates manifest + service worker |
| Deployment | GitHub Pages (GitHub Actions) | Free, static hosting; workflow builds from `Frontend/` |
| Charts | Recharts | Lightweight, composable React chart library |

---

## Data Model

All data lives in localStorage under these keys:

```js
// Every record also has createdAt + updatedAt (ISO instants). Dates are LOCAL 'YYYY-MM-DD'
// strings (utils/dates.js: localISODate) — never toISOString().slice(0, 10).

// workouts
{ id, date /* 'YYYY-MM-DD' */, templateId?, exercises: [{ exerciseId, sets: [{ weight, reps }] }] }  // lbs

// exercises (only custom ones are persisted meaningfully; defaults are re-injected from source on load)
{ id, name, isDefault, createdAt, category, equipment?, type? }

// templates ("splits") — structure only, never weights
{ id, name, createdAt, exercises: [{ exerciseId, setCount }] }

// bodyweight (lbs, appended per log)
{ id, date, weight }

// sizes (cm, one entry per date, any subset of fields)
{ date, neck?, chest?, leftArm?, rightArm?, waist?, leftLeg?, rightLeg?, leftCalf?, rightCalf? }

// workout_draft — in-progress Log session (local only, never synced).
// phWeight / phReps = suggested values shown as gray placeholders until the set is marked done.
{ date, entries: [{ exerciseId, sets: [{ weight, reps, done, phWeight?, phReps? }] }], activeTemplateId }

// sizeUnit: 'cm' | 'in'     schemaVersion: number (currently 4)
// Sync bookkeeping: outbox, authToken, importedToServer, lastSyncedAt, sizeUnitUpdatedAt
```

Naming: "split" in the UI = `templates` in code.

### ID rules
Default exercises have fixed hand-written slug ids (e.g. `bench-press`). **Never change or reuse one.** When removing a default, add it to `REMOVED_DEFAULTS` in `data/legacyIdMap.js` so history is preserved (migrations revive it as a custom exercise). Size field keys in `data/sizeFields.js` are stored — never rename them. Schema changes go through `utils/migrations.js` (bump `SCHEMA_VERSION`).

---

## Progression Logic

For each exercise's **most recent session** (latest by `date`, then `createdAt` — not array position):

1. Find the **top weight** (max weight across its sets)
2. Take all sets at that weight and find the **minimum reps**
3. Suggest next weight (`STEP` = 5 lb in `utils/progression.js`):
   - min reps ≥ 10 → up 5%, rounded to the nearest 5 lb, at least +5 (🔺)
   - 5 ≤ min reps < 10 → same weight
   - min reps < 5 → down 5%, rounded to the nearest 5 lb, at least −5 (never below 0)

Sets below the top weight are ignored (works uniformly for standard and drop sets). The suggestion appears as a badge on the exercise in Log Workout, in the exercise picker, on Splits, and as the **placeholder** weight of every added exercise (`prefillSets` in `utils/templates.js`). Placeholder reps: 5 if the weight went up, otherwise the max reps at last session's top weight. No history → no suggestion.

**1RM / PRs** (`utils/prs.js`): 1RM = the weight for a 1-rep set, otherwise the Epley estimate `w × (1 + reps/30)`; only sets of ≤ 12 reps count. Set markers while logging: "↑ 1RM" (beats the all-time best e1RM, ties don't count) and "↑ REP" (more reps than ever at this weight or heavier).

---

## Screens

Bottom navigation: LOG, SPLITS, HISTORY, PROGRESS, EXERCISES.

### 1. Log Workout (`/`)
- Date picker (defaults to today)
- ADD EXERCISE opens a bottom sheet with collapsible categories + search; stays open to add several
- Per exercise: sets with weight + reps inputs (suggested values as gray placeholders), done toggle (commits placeholders), "↑ 1RM" / "↑ REP" markers, suggested-weight badge, remove exercise
- START FROM SPLIT (loads a split with suggested weights pre-filled)
- SAVE AS SPLIT (update the active split or save as new)
- FINISH WORKOUT saves only sets marked **done**; the draft is cleared only after the save succeeds (error toast otherwise); Discard clears the session
- In-progress session persisted as a draft

### 2. Splits (`/splits`)
- List of saved splits (newest first), expandable to show exercises, set counts and suggested weights
- START WORKOUT (writes a draft and goes to Log), RENAME, DELETE

### 3. History (`/history`)
- Active streak counter
- 12-week intensity heatmap (by total sets per day)
- Past workouts newest first, expandable to exercises + sets, total volume, delete

### 4. Progress (`/progress`)
- Exercise selector → line chart of volume over time (1M / 3M / 6M / ALL), 1RM/e1RM, top-weight and volume PR badges
- Bodyweight: log entry, current weight, 7-day trend, mini chart
- Size: ADD SIZE overlay (cm/in toggle, today only, merges same-day), per-measurement chart, expandable entry list with change vs. previous entry

### 5. Exercises (`/exercises`)
- Search, grouped by category (Chest, Shoulder, Tricep, Bicep, Back, Legs, Custom)
- 38 default exercises (locked) with equipment + type
- Add custom exercise (with category); delete custom exercises

---

## Folder Structure

```
Frontend/
├── index.html, vite.config.js, package.json
├── public/                 (logo.png, icon-192.png, icon-512.png)
└── src/
    ├── components/
    │   ├── TopBar, BottomNav, Sheet
    │   ├── ExercisePicker, TemplatePicker
    │   ├── SetRow, ProgressionBadge, Heatmap
    │   └── SizeSheet, SizeHistory, AccountSheet   (each with a .module.css)
    ├── screens/
    │   └── LogWorkout, Splits, History, Progress, Exercises (+ .module.css)
    ├── context/AppContext.jsx
    ├── utils/
    │   ├── storage, id, dates, streak, progression, prs, volume, templates, size, migrations
    │   └── api, outbox, sync               (backend sync; *.test.js next to each module)
    ├── data/
    │   └── defaultExercises, categories, sizeFields, legacyIdMap
    ├── App.jsx, main.jsx, index.css
Backend/
├── src/  app.ts, server.ts, config.ts, schemas.ts, middleware/, models/, routes/, services/
├── test/ (auth, sync)   scripts/ (hash-password, dev-memory)
.github/workflows/deploy.yml (frontend)   backend.yml (backend)   render.yaml
Feat Mds/                           (feature design notes)
```

---

## Build Plan

### Phase 1 — Project Setup
- [x] Scaffold Vite + React project
- [x] Install dependencies: react-router-dom, recharts, vite-plugin-pwa
- [x] Set up folder structure
- [x] Configure GitHub Pages deployment (vite.config.js base path)
- [x] Set up CSS variables and global styles

### Phase 2 — Data Layer
- [x] localStorage read/write utility functions
- [x] Default exercises (fixed ids, categories) + migrations
- [x] Context + useReducer for workouts, exercises, bodyweight, templates, sizes
- [x] Progression logic (`getSuggestions` / `getSuggestionDetails`)
- [x] PR logic (`getPRs`)
- [x] Volume logic (`getVolumeOverTime`)

### Phase 3 — Screens
- [x] Log Workout (with draft persistence)
- [x] Exercises
- [x] History
- [x] Progress (volume line chart, bodyweight)
- [x] Splits (saved workouts / templates)
- [x] Size tracking
- [x] Category exercise picker

### Phase 4 — PWA
- [x] Configure vite-plugin-pwa (manifest, icons, theme color, display: standalone)
- [x] Verify service worker caches app shell
- [ ] Test "Add to Home Screen" on mobile

### Phase 5 — Polish & Deploy
- [x] Bottom navigation bar
- [x] GitHub Actions workflow for Pages deployment
- [ ] Mobile-first responsive layout review
- [ ] Empty states audit for all screens
- [ ] Confirm GitHub Pages is enabled and live
- [ ] End-to-end test on phone

---

## Deployment Flow

1. Push to `main` → GitHub Actions runs `npm ci` and `npm run build` in `Frontend/`
2. `Frontend/dist` is uploaded and deployed to GitHub Pages (served under `/GYM/`)
3. Open on phone → browser prompts "Add to Home Screen"
4. Installed as standalone app, no browser chrome

---

## Out of Scope (for now)

- Multi-user / signup
- Push notifications
- Rest timer
- Exercise video demos
- Plate calculator
- Editing/deleting bodyweight and size entries
