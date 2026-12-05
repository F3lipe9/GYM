# GymLog

## What It Does

GymLog is a browser-based personal workout tracker. It records workouts set by set, saves reusable workout templates ("splits"), shows workout history with a streak counter and intensity heatmap, charts exercise volume, bodyweight and body measurements over time, and suggests the next weight for each exercise based on the last session. All data is stored in the browser; nothing is sent to a server.

## Intended Scope

The repository describes GymLog as a personal progressive-overload tracker in [PROJECT_SUMMARY.md](PROJECT_SUMMARY.md) and [CLAUDE.md](CLAUDE.md). It is a single-user tool with no accounts. No user-count, performance, or usage metrics are provided.

## Features

- **Log** (`/`): pick a date, add exercises from a categorized picker, enter weight and reps per set, mark sets done, see a per-exercise "Suggested" weight badge and a live "↑ PR" marker, then finish or discard the session. The in-progress session is persisted as a draft.
- **Splits** (`/splits`): saved workout templates (exercises plus set counts, no weights). Start a workout from a split, rename it, or delete it. Splits are created from the Log screen with "Save as split", which can also update the split the session was loaded from.
- **History** (`/history`): active streak, 12-week intensity heatmap, expandable list of past workouts with sets and total volume, and workout deletion.
- **Progress** (`/progress`): per-exercise volume line chart with 1M/3M/6M/ALL range, 1RM-style top-weight and volume PR badges; bodyweight logging with a 7-day trend; body **size** tracking (nine measurements in cm/in) with per-measurement chart and an expandable entry list showing change since the previous entry.
- **Exercises** (`/exercises`): searchable list grouped by category, 38 built-in exercises, add/delete custom exercises with a chosen category.

## Architecture

The application is a single-page React frontend. [main.jsx](Frontend/src/main.jsx) runs localStorage migrations, then mounts [App.jsx](Frontend/src/App.jsx), which provides the application context, a `TopBar`, the `BottomNav`, and five client-side routes under the `/GYM` base path. [AppContext.jsx](Frontend/src/context/AppContext.jsx) owns the shared state (`workouts`, `exercises`, `bodyweight`, `templates`, `sizes`) through a reducer and persists each slice to `localStorage` via [storage.js](Frontend/src/utils/storage.js). Screens use small utility modules for progression suggestions, personal records, volume, templates and size conversion. There is no backend application in the repository.

Typical flow: screen -> `useApp()` -> `dispatch` -> reducer -> state update -> `localStorage` write. The Log screen additionally owns a separate `workout_draft` key, and the Progress screen stores a `sizeUnit` preference directly.

Default exercises have fixed hand-written ids (e.g. `bench-press`). A versioned migration step ([migrations.js](Frontend/src/utils/migrations.js), schema v3) remaps old position-based ids and revives removed defaults as custom exercises so saved history is never orphaned.

## Tech Stack

### Frontend

- React 18 and React DOM, React Router 6 (`BrowserRouter`, basename `/GYM`), Recharts 2 (line charts), versions per [Frontend/package.json](Frontend/package.json).
- CSS Modules per screen/component, with global CSS variables in [index.css](Frontend/src/index.css).
- Barlow Condensed loaded from Google Fonts by [index.html](Frontend/index.html).

### Backend

- None. No server framework, API client, or server-side source is present.

### Data

- Browser `localStorage` keys: `workouts`, `exercises` (custom ones are what matter; defaults are re-injected from source on load), `bodyweight`, `templates`, `sizes`, `sizeUnit`, `workout_draft`, `schemaVersion`.

### Infrastructure

- Vite 6 builds and serves the frontend; `vite-plugin-pwa` generates the manifest and a Workbox service worker ([vite.config.js](Frontend/vite.config.js)).
- [deploy.yml](.github/workflows/deploy.yml) runs `npm ci` and `npm run build` from `Frontend/` on Node 20 and deploys `Frontend/dist` to GitHub Pages on pushes to `main` or manually.

### Testing

- Only `dev`, `build` and `preview` scripts exist. There are no test files or test framework configured.

## Current State

All five screens, local persistence, splits, size tracking, draft persistence, schema migrations, charts, PWA configuration and a GitHub Pages workflow are present in source. Per the checklist in [CLAUDE.md](CLAUDE.md), "Add to Home Screen" testing, mobile-first layout polish, empty-state coverage and end-to-end phone testing are still unchecked. The CLAUDE.md plan also predates several features (splits, size tracking, categorized exercises). Deployment status is not verifiable from the repository.
