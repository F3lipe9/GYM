# GymLog — Build Report for `Build_Plan.md`

Built in the plan's order: A → B → C → D → E → F. Everything that can be done on this machine is done and tested. What is left needs your accounts (MongoDB Atlas, a host, GitHub settings) and your phone — see [What you need to fill in](#what-you-need-to-fill-in).

**Nothing is committed or pushed.** All changes are in the working tree. Pushing to `main` deploys the frontend, so read [Before you push](#before-you-push) first.

## Status

| Phase | State | Evidence |
|---|---|---|
| A — Test safety net | Done | 17 characterization tests passed against the old code before anything changed. Breaking `progression.js` on purpose turns the suite red (5 failures, exit code 1). |
| B — Correctness fixes | Done | Local dates, schema v4, progression by date, save-error handling. |
| C — Progression, 1RM, PR, autofill | Done | All five rows of the plan's 5% table are tests. |
| D — Backend | Done, not deployed | 33 tests (supertest + in-memory MongoDB), typecheck and build pass. |
| E — Frontend on the API | Done | Verified in a real browser with two simulated devices against the real API (23 checks). |
| F — Deploy + phone test | Config written, **not executed** | Needs your accounts and your phone. |

Test totals: **71 frontend, 33 backend, all passing.** `npm run build` passes in both folders.

Not verified: the GitHub Actions workflows (never run, since nothing was pushed), a real Atlas database, a real host, and a real phone.

---

## What you need to fill in

In this order. Steps 1–4 get the backend live, 5–6 connect the app to it.

1. **MongoDB Atlas.** Create a free cluster and a database user, allow access from anywhere (`0.0.0.0/0`, free hosts have no fixed IP), and copy the connection string. That is `MONGODB_URI`.
2. **Your password.** In `Backend/` run `npm run hash -- "your password"`. The output is `PASSWORD_HASH`. The password itself is stored nowhere.
3. **Host.** I assumed **Render** (free tier, sleeps when idle, matches Q4). `render.yaml` at the repo root is a blueprint: Render dashboard → New → Blueprint → this repo. It asks for `MONGODB_URI` and `PASSWORD_HASH` and generates `JWT_SECRET` itself. If you prefer another host, the settings are: root `Backend`, build `npm ci --include=dev && npm run build`, start `npm start`, health check `/health`, and the env vars in `Backend/.env.example`.
4. **`CORS_ORIGIN`.** I set it to `https://f3lipe9.github.io`, guessed from your git remote (`F3lipe9/GYM`). Confirm that is the real Pages origin. No path, no trailing slash.
5. **GitHub → Settings → Secrets and variables → Actions:**
   - Variable `VITE_API_URL` = your backend URL (for example `https://gymlog-api.onrender.com`). Until this is set the app builds local-only, exactly like today.
   - Secret `RENDER_DEPLOY_HOOK_URL` = the deploy hook from Render (service → Settings → Deploy Hook). Until this is set, backend CI runs the tests and skips the deploy.
6. **Phone end-to-end test** (plan, Phase F): Add to Home Screen, tap the person icon and log in, log a workout in airplane mode, reconnect, check it reached the server, open the app on a second device.

Also yours to decide:

- **`TOKEN_TTL`** defaults to `24h`. The plan says "short expiry" without a number. With 24h you re-enter the password about once per gym day. Nothing is lost while logged out, changes wait in the outbox. Set it to `7d` if that gets annoying.
- **`HIGH_LEVEL.md` and `LOW_LEVEL.md` are now out of date.** They had your uncommitted edits, so I left them alone. I did update `CLAUDE.md` (data model, progression rules, stack, folder structure).

## Before you push

- **Schema v4 is one-way.** On first load the app adds `createdAt` / `updatedAt` to every record and an `id` to bodyweight entries. Nothing is removed or rewritten, but there is no downgrade path. If you want a safety copy, export `localStorage` from your phone's browser first.
- **FINISH now saves only sets marked done (✓).** A set where you typed weight and reps but never tapped ✓ is dropped. This is the plan's rule (C4), but it is a real habit change. FINISH with zero done sets shows a message instead of silently doing nothing.
- The deleted `hooks/useLocalStorage.js` is already staged (`git rm`). Everything else is unstaged.
- npm reported audit warnings on install in both folders. I did not investigate or run `npm audit fix`.

---

## What was built

### Phase A — Tests

- Vitest in `Frontend/`, `npm test`, and `npm test` added to `deploy.yml` before the build so a failing test blocks the deploy.
- Tests for progression, PRs, volume and migrations, written against the old behavior first.
- `getPRs` got the guard for an exercise entry with zero sets (it used to produce a `-Infinity` PR).

### Phase B — Correctness

- **B1 Local dates.** New `utils/dates.js` with `localISODate()`. Every `toISOString().slice(0, 10)`, `todayISO` and `localToday` is gone: streak, heatmap, Progress ranges and "TODAY" labels, the Log date default, bodyweight and size dates. The streak moved to `utils/streak.js` so it can be tested. The 23:30 New York test is in `dates.test.js` and also asserts the old UTC behavior would have been wrong.
- **B2 Schema v4.** `createdAt` comes from the timestamp inside the id when there is one, otherwise from the record's date plus its array index, so same-day order is kept. Existing timestamps are never overwritten.
- **B3 Progression by date.** Suggestions and PRs sort by `(date, createdAt)`. A back-dated workout saved later no longer wins. History uses the same tie-break. Progress "current volume" already sorted by date, confirmed.
- **B4 Save errors.** `storage.save` returns `{ ok, error }` and never throws. `dispatch` now writes to localStorage *before* updating the UI and returns that result, so FINISH clears the draft only after the workout is safely written. On failure the session stays and a red toast appears.

### Phase C — Logic

- **C1 5% progression** in `utils/progression.js`, with `STEP = 5` as the single constant to change. The math uses integer percentages so a half always rounds the same way (150 → 160, no floating-point drift).
- **C2 Epley 1RM** in `utils/prs.js`. Only sets of 12 reps or fewer count. Progress shows `1RM` when the best comes from a real single and `e1RM` when estimated, to one decimal, next to a new **TOP WEIGHT** badge.
- **C3 PR markers.** "↑ 1RM" and "↑ REP" as specified, both can show on one set. Tests were written before the code.
- **C4 Autofill.** One helper, `prefillSets`, used by the exercise picker, START FROM SPLIT and Splits → START WORKOUT. Suggested weight and reps show as gray placeholders. Tapping ✓ on an empty set commits them.

### Phase D — Backend (`Backend/`)

Express + TypeScript + Mongoose + zod, laid out as in the plan.

- **Auth:** `POST /auth/login` checks one bcrypt hash from the environment and returns a JWT. Rate limited to 10 attempts per 15 minutes. The server refuses to start with a missing or weak secret and says which one.
- **Writes are idempotent last-write-wins upserts** on client-generated ids. A retried request changes nothing, and a stale write arriving late never overwrites a newer one.
- **Deletes are tombstones** (`deletedAt`), so a deleted record does not come back from another device.
- **Dates are `'YYYY-MM-DD'` strings** end to end, never `Date`.
- helmet, CORS allowlist, unknown fields stripped from every body, `userId` on every record (constant `owner`).
- `npm run dev:memory` runs the API on a throwaway in-memory database with password `dev`, so you can try sync locally without Atlas.

### Phase E — Sync

- localStorage stays the source of truth. Every change also goes into an `outbox` queue in localStorage.
- Sync runs on app start, on `online`, after each change, and on SYNC NOW. Order: one-time import → flush outbox → `GET /data` and merge by `updatedAt`. Records still in the outbox are never overwritten.
- **Login UI:** the person icon in the top bar (it was decorative before) opens a Sync sheet with login, status, SYNC NOW and LOG OUT. An orange dot on the icon means something has not reached the server yet.
- With `VITE_API_URL` unset, none of this is active and nothing is queued.
- The workout draft never leaves the device. `useLocalStorage.js` is deleted.

### Phase F — Deploy config

- `deploy.yml` passes `VITE_API_URL` into the build.
- New `.github/workflows/backend.yml`: on pushes that touch `Backend/**`, runs typecheck, tests and build, then calls the deploy hook.
- `render.yaml` blueprint. The app pings `/health` on start to wake a sleeping server.

---

## Decisions I made that the plan did not spell out

Tell me if you want any of these changed.

| Decision | Why |
|---|---|
| Bodyweight entries get an `id` in v4 | The server needs a stable key to make `POST /bodyweight` safe to retry. |
| Sync also runs when the app returns to the foreground | An installed PWA is resumed far more often than it is started, so "on app start" alone would rarely pull changes from another device. |
| "+ ADD SET" copies its placeholders from the set above | The plan only covers newly added exercises. Without this, extra sets would have had no suggestion. |
| PR markers need both weight and reps | The old "↑ PR" showed from weight alone, but both new rules depend on reps. |
| The first-ever set of a new exercise shows both markers | Literal reading of the rules (anything beats "nothing"). The old marker behaved the same way. Easy to suppress if you find it noisy. |
| A change the server rejects as invalid (400/404) is dropped from the outbox | Otherwise one bad record would block every change behind it forever. It is logged to the console. Offline, server errors and expired logins keep the queue. |
| Same-day size entries sync as a whole record | If two devices edit different measurements for the same date while both are offline, the later save wins for the whole entry. |
| Express 4, CommonJS output | The stable, boring choice. |
| Extra files: `src/schemas.ts`, `routes/resource.ts`, `routes/data.ts` | zod schemas in one place; workouts, exercises and templates share one PUT/DELETE implementation; `/data` and `/import` live together. |

## Known limitations

- **Last write wins trusts device clocks.** A phone with a badly wrong clock could win or lose a conflict it should not. Fine for one person, worth knowing.
- **The token is in localStorage** (S7, accepted tradeoff in the plan).
- **Tombstones are never purged.** Negligible at this scale.
- **Old evening workouts** may still sit one day ahead (Q11, accepted).
- **TypeScript 7** was the version npm installed. It dropped the old `node` module resolution, so `tsconfig.json` uses `NodeNext`. Typecheck, tests and build all pass on it.
- **The browser end-to-end script is not in the repo.** I ran it from a temp folder using Edge. If you want it kept as a Playwright test in the project, say so.

## How to run things

```bash
# Frontend
cd Frontend
npm test
npm run dev                                           # local-only
VITE_API_URL=http://localhost:3000 npm run dev        # with sync

# Backend
cd Backend
npm test
npm run dev:memory        # API + throwaway database, password "dev"
npm run dev               # real database, needs Backend/.env (copy .env.example)
npm run hash -- "pw"      # make PASSWORD_HASH
```
