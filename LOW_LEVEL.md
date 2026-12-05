# Low-Level Reference

## Repository Structure

- `Frontend/`: the Vite app (`package.json`, `vite.config.js`, `index.html`, `public/`, `src/`).
- `Frontend/src/main.jsx`: calls `runMigrations()` before the first render (screens read localStorage in initial state), then mounts `App` in `StrictMode`.
- `Frontend/src/App.jsx`: `AppProvider` + `BrowserRouter basename="/GYM"`; renders `TopBar`, routes, `BottomNav`. Routes: `/` Log, `/splits`, `/history`, `/progress`, `/exercises`.
- `Frontend/src/context/AppContext.jsx`: reducer state, hydration, persistence effects.
- `Frontend/src/screens/`
  - `LogWorkout.jsx`: session builder, draft persistence, split save/update/load, finish/discard.
  - `Splits.jsx`: list/expand/rename/delete splits, start a workout from one.
  - `History.jsx`: streak, heatmap, expandable workout cards, delete.
  - `Progress.jsx`: exercise volume chart + PR badges, bodyweight, size tracking.
  - `Exercises.jsx`: search, category grouping, add custom (with category), delete custom.
- `Frontend/src/components/`
  - `TopBar`, `BottomNav` (5 tabs), `Sheet` (bottom-sheet primitive).
  - `ExercisePicker` (sheet with collapsible categories + search), `TemplatePicker` (sheet listing splits).
  - `SetRow`, `ProgressionBadge`, `Heatmap`.
  - `SizeSheet` (add-size overlay), `SizeHistory` (expandable size entries).
  - Each has a sibling `.module.css`.
- `Frontend/src/utils/`: `storage.js`, `id.js`, `progression.js`, `prs.js`, `volume.js`, `templates.js`, `size.js`, `migrations.js`.
- `Frontend/src/data/`: `defaultExercises.js`, `categories.js`, `sizeFields.js`, `legacyIdMap.js`.
- `Frontend/src/hooks/useLocalStorage.js`: generic hook; currently unused anywhere.
- `Frontend/public/`: `logo.png`, `icon-192.png`, `icon-512.png`.
- `.github/workflows/deploy.yml`: GitHub Pages build/deploy.
- `Feat Mds/`: feature design notes (`DraftPersistence.md`, `SuggestWeight.md`, `size.md`); `update.md`: plan for templates/splits, line chart, default exercises, category picker.
- `dist/`: generated build output in the workspace.

## State And Data Model

Reducer state has five arrays: `workouts`, `exercises`, `bodyweight`, `templates`, `sizes`. Actions: `INIT`, `ADD_WORKOUT`, `DELETE_WORKOUT`, `ADD_EXERCISE`, `DELETE_EXERCISE`, `LOG_BODYWEIGHT`, `SAVE_SIZE`, `ADD_TEMPLATE`, `UPDATE_TEMPLATE`, `DELETE_TEMPLATE`.

```js
workout:   { id, date: 'YYYY-MM-DD', templateId?, exercises: [{ exerciseId, sets: [{ weight, reps }] }] }
exercise:  { id, name, isDefault, createdAt, category, equipment?, type? }
template:  { id: 'split_…', name, createdAt, exercises: [{ exerciseId, setCount }] }   // no weights
bodyweight:{ date, weight }                                                          // lbs, appended per log
size:      { date, neck?, chest?, leftArm?, rightArm?, waist?, leftLeg?, rightLeg?, leftCalf?, rightCalf? }  // cm, one per date
draft:     { date, entries: [{ exerciseId, sets: [{ weight, reps, done }] }], activeTemplateId }   // strings while editing
```

Default exercise ids are fixed slugs (e.g. `bench-press`, `pec-fly`). Custom exercises get `custom_<timestamp>_<rand>` ids from `makeId`. Categories (`CATEGORY_ORDER`): Chest, Shoulder, Tricep, Bicep, Back, Legs, Custom. The source defines 38 defaults (equipment and Compound/Isolation type included).

### localStorage keys

`workouts`, `exercises`, `bodyweight`, `templates`, `sizes`, `sizeUnit` (`'cm'|'in'`, default `cm`), `workout_draft`, `schemaVersion`.

## State Flow And Persistence

On mount `AppProvider` loads all arrays. For exercises it keeps only stored non-default records and prepends the current `DEFAULT_EXERCISES` from source, so editing the default list takes effect immediately. One effect per slice writes it back to localStorage whenever it changes. `load` swallows parse/access errors and returns the fallback; `save` does not catch write errors.

`SAVE_SIZE` merges into an existing entry for the same date (filled fields overwrite, others kept); other add actions append.

The Log screen keeps `date`, `entries`, and `activeTemplateId` in component state initialised from `workout_draft`, and an effect writes the draft whenever any changes, removing the key when `entries` is empty. `Splits.startWorkout` writes a draft directly and navigates to `/`, which then loads it.

## Migrations

[migrations.js](Frontend/src/utils/migrations.js), `SCHEMA_VERSION = 3`, recorded under `schemaVersion`:

- v1 → v2: remap position-based ids (`default_N`) to slugs using `LEGACY_ID_MAP` across workouts, templates and the draft.
- `reviveRemovedDefaults` (v2 → v3 and idempotent): any id in `REMOVED_DEFAULTS` still referenced by workouts/templates/draft is re-created as a custom exercise so history keeps its name.
- Rule: never change or reuse a default id; when removing a default, add it to `REMOVED_DEFAULTS`.

## Algorithms And Non-Trivial Logic

### Progression suggestions

[progression.js](Frontend/src/utils/progression.js): `getSuggestionDetails(workouts)` iterates workouts from the end of the array and takes the first occurrence per exercise (array order, not date, defines "most recent"; empty-set entries are skipped). For that session it takes the top weight, the sets at that weight, and the minimum reps among them:

- min reps ≥ 10 → top + 5
- 5 ≤ min reps < 10 → same weight
- min reps < 5 → top − 5, floored at 0

Returns `Map<id, { suggested, topWeight }>`; `getSuggestions` returns `Map<id, suggested>`. A suggestion greater than `topWeight` shows 🔺 in the pickers and Splits; the Log screen's `ProgressionBadge` shows the suggested weight whenever one exists.

### Templates

[templates.js](Frontend/src/utils/templates.js): `buildEntriesFromTemplate` creates entries with `setCount` empty sets per exercise, weight pre-filled from the suggestion and reps blank; exercises no longer existing are skipped (Log shows a notice with the count). `exercisesFromEntries` snapshots structure only. `templateFromEntries` builds a new split. Log's "Save as split" sheet can update the active split or save a new one.

### Personal records and volume

[prs.js](Frontend/src/utils/prs.js) `getPRs`: per exercise, highest top weight across all workouts with the reps of its first set at that weight and the date. No 1RM estimate; Progress labels the top weight "1RM". `SetRow` shows "↑ PR" when the entered weight exceeds the stored PR weight (reps ignored). [volume.js](Frontend/src/utils/volume.js) `getVolumeOverTime`: sum of weight × reps per date (same-date workouts combined), ascending. Progress also derives a volume PR (max) and current volume (latest).

### Streak and heatmap

`History.calcStreak` de-duplicates workout dates, sorts descending and counts consecutive days starting from today (using UTC ISO dates). [Heatmap.jsx](Frontend/src/components/Heatmap.jsx) builds a 12-week Sunday–Saturday grid ending this week; intensity by total sets/day: 0, <8, <16, ≥16. History volume per workout is Σ weight × reps, shown in thousands with a `T` suffix.

### Size tracking

[size.js](Frontend/src/utils/size.js): values are stored in cm rounded to 2 decimals (so inch entries round-trip). Helpers: `toCm`, `fromCm`, `fmtBoth` (`90cm/35.4in`), `fmtDiff` (signed change), `getPrevValue` (latest earlier entry for a field), `getSizeSeries`, `localToday`. `SizeSheet` always logs for today, requires ≥1 positive field, converts typed values when the unit toggle flips, and prefills from today's existing entry. Fields are defined in `SIZE_FIELDS` (keys are stored; never rename).

### Log input handling

On finish, only sets with both weight and reps non-empty are saved (as numbers); exercises with no such sets are dropped; nothing is saved if none remain. The workout gets `templateId` when an active split exists. A set's done-toggle only works when both inputs are filled. `Sheet` pushes a history entry while open so the back gesture closes it.

## External Integrations And Configuration

- Google Fonts (Barlow Condensed) is the only runtime external request; workout data is never sent anywhere.
- PWA ([vite.config.js](Frontend/vite.config.js)): `autoUpdate`, standalone, theme `#111111`, `start_url` `/GYM/`, icons from `/GYM/logo.png`, Workbox precache of `js,css,html,ico,png,svg,woff2`, navigation fallback `/GYM/index.html`.
- `base: '/GYM/'` in Vite and `basename="/GYM"` in the router must stay in sync.
- GitHub Actions: Node 20, `Frontend/`, uploads `Frontend/dist` to Pages on pushes to `main`. No secrets or env vars are used.

## Known Limitations And Technical Debt

- No automated tests; scripts are `dev`, `build`, `preview` only.
- Persistence is browser-local with no backup/sync; clearing site data loses everything.
- Deleting a custom exercise does not rewrite workouts/splits; History falls back to the raw id, Splits shows "Deleted exercise", and templates skip it on load.
- `getSuggestionDetails` treats array order as recency; workouts are appended chronologically but a back-dated workout is appended last and therefore counts as most recent.
- Streak/heatmap/Progress ranges mix UTC (`toISOString`) and local dates (`localToday`, `todayISO` is UTC), so near midnight in non-UTC timezones the "today" date can differ between features.
- Bodyweight entries are append-only (no edit/delete; multiple per day allowed). Size entries have no edit/delete and always use today's date.
- `useLocalStorage.js` is unused.
- `getPRs`/`getSuggestionDetails` call `Math.max` on a set list; an entry with zero sets would yield `-Infinity` in `getPRs` (the Log screen never saves empty entries).
- [CLAUDE.md](CLAUDE.md) is partly stale: it lists 16 default exercises, four screens, a `Progress` bar-chart description, and omits splits, size tracking and migrations. Its unchecked items (Add to Home Screen test, mobile layout polish, empty states, GitHub Pages enable, phone test) are plan statements, not verified status.

## TODO, FIXME, And HACK Markers

A search of `Frontend/src` found no literal `TODO`, `FIXME` or `HACK` markers. Open work is tracked as unchecked checklist items in [CLAUDE.md](CLAUDE.md).

## Testing And Verification

No test framework is configured. CI only runs `npm ci` and `npm run build` from `Frontend/`.
