# AI usage log

This project was built with the Cline coding agent in VS Code. The brief requires an honest account
of what was delegated, what was changed after review, and how each change was verified.

## How the work was split

| Activity | Delegated to the agent | Verified independently |
| --- | --- | --- |
| Scaffolding | Monorepo layout, `package.json` workspaces, env examples, lint/prettier config | Ran `npm install`, started both apps, checked ports and proxy |
| Data layer | JSON store with atomic writes, `withLock`, Mongoose-shaped models | Read every helper, wrote the concurrency test, forced a Windows `EPERM` rename and verified the retry fix |
| Auth | bcrypt hashing, JWT middleware, role guard, Zod schemas | Exercised 401/403 paths in Jest and with curl; confirmed `passwordHash` never leaves the API |
| Layout service | Floor/zone/seat CRUD, bulk add, single-PUT layout save | Ran the layout test that asserts `_id`s survive; caught a duplicate-label seed bug the save endpoint rejected |
| Booking engine | Rule precedence, bucket expansion, create/cancel/extend/check-in, availability | Wrote/ran 11 unit tests, the partial-overlap test and the two-request race test |
| Auto-release | Sweep logic and strike/suspension derivation | Fixed a test where the window ended exactly at "now" and the booking completed instead of no-showing; re-ran |
| Client | Vite + Tailwind setup, contexts, pages, map editor, charts | `vite build` (719 modules), manual review of every page, fixed JSX errors introduced during generation |
| Docs | README, API reference, limitations, this log | Checked every command and endpoint against the running app |

## Specific activities

### 1. Scaffold and persistence adapter

- **Prompt:** "Build the SeatSync monorepo with a JSON store that can be swapped for MongoDB."
- **Touched:** `package.json`, `server/src/db/jsonStore.js`, `server/src/models/*`.
- **Changed after review:** the first writer used a fixed `.tmp` filename and `renameSync`, which
  crashed with `EPERM` on Windows while seeding 90 seats. Replaced it with a per-process temp name,
  a retry loop with backoff, and a direct-write fallback; batched seat inserts with `insertMany`.
- **Verification:** server boots and seeds (`[seed] created demo library with 90 seats and 4 accounts`),
  `npm test` passes, data files are written for all 11 collections.

### 2. Booking overlap test

- **Prompt:** "Prove that partial overlaps cannot both commit."
- **Touched:** `server/tests/concurrency.test.js`, `bookingService.test.js`.
- **Changed after review:** added the adjacent-slot test as well, so the fix cannot silently over-block.
- **Verification:** `[201, 409]` exactly once across repeated runs; `npm test` → 27/27.

### 3. Seat map and booking modal

- **Prompt:** "Generate the seat map page with floor tabs, zone chips, date/time picker and modal."
- **Touched:** `client/src/pages/student/SeatMap.jsx`, `components/map/SeatGrid.jsx`.
- **Changed after review:** removed an unused auth import, added a validity guard for `end <= start`,
  added the feature filter and the focus-refresh fallback.
- **Verification:** production build, manual click-through with a demo account, booking created via UI
  and confirmed in `GET /bookings/mine`.

### 4. Seed data bug found by a test

- **Symptom:** `PUT /floors/:id/layout` returned 400 "Duplicate seat label A-01".
- **Cause:** the seed restarted numbering per zone, so both zones on a floor produced `A-01…`.
- **Fix:** one counter per floor; re-ran the layout test (now 200 and `updated === 45`).
- **Why it matters:** the layout endpoint validates labels, so the test caught bad demo data before a
  reviewer would have.

### 5. Analytics and reports

- **Prompt:** "Add dashboard KPIs and 7-day reports with Recharts."
- **Touched:** `server/src/services/statsService.js`, `client/src/pages/admin/{Dashboard,Reports}.jsx`.
- **Changed after review:** utilisation is capacity-based (`bookedMinutes / (seats × openMinutes)`),
  not a raw booking count; `averageDurationMins` guards against an empty dataset.
- **Verification:** `GET /admin/stats` returned `occupancy=1% today=2 seats=90 members=4`;
  `GET /admin/reports` returned 7 daily points, 4 zone rows, average 117 minutes.

## What was NOT delegated

- All booking rules were specified before generation and are enforced in one service; the agent did
  not invent policy.
- No code was committed that could not be explained line by line. Anything unclear was rewritten.
- No real credentials, no MongoDB Atlas URI, no deployment secrets.
