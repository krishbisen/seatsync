# SeatSync

**Library seat & space reservation platform — live seat visibility, time-boxed bookings, and automatic release of no-shows.**

[![CI](https://github.com/krishbisen/sea_tsy_nc/actions/workflows/ci.yml/badge.svg)](https://github.com/krishbisen/sea_tsy_nc/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

SeatSync is a MERN-shaped monorepo: a React (Vite + Tailwind) client and an Express API. The
library is modelled as data — floors, zones, seats and rules — so a librarian can build any floor
plan inside the app instead of hardcoding it.

> **Storage note:** MongoDB is **not** installed in this workspace. The API persists to a JSON
> document store (`server/data/*.json`) behind a repository layer that mirrors Mongoose. Swapping in
> MongoDB later is a single-module change — see [Data store](#data-store) below.

---

## Demo credentials

These are for **local development seeding only** and are never shown inside the app. The login
screen has separate **Member** and **Librarian** tabs and no demo shortcuts. In production, seeding
is disabled unless `SEED_DEMO=true`.

| Role | Sign in with | Password |
| --- | --- | --- |
| Student | `CS21B001` · class `B.Tech CSE 3A` | `Student@123` |
| Student 2 | `CS21B002` · class `B.Tech CSE 3A` | `Student@123` |
| Librarian | `librarian@seatsync.dev` | `Librarian@123` |
| Admin | `admin@seatsync.dev` | `Admin@123` |

Students sign in with **roll number + class**; staff sign in with **email**. The login screen has
separate Member / Librarian tabs.

Librarian self-registration requires the invite code from `LIBRARIAN_INVITE_CODE`
(default `SEATSYNC-LIB`).

---

## Features

### Done in this build

| Area | What works |
| --- | --- |
| Auth & roles | Email/password registration, bcrypt hashing, JWT sessions, `student` / `librarian` / `admin` roles, route guards |
| Configurable library | Library settings (open hours, daily cap, grace, strike rules, exam mode), floors, zones with per-zone rules, seats |
| Map editor | CSS-grid editor: add/erase seats, block seats, paint zones, walls, tables, doors, bulk seat rows, resize grid, save the whole floor in one PUT |
| Student map | Floor tabs, zone chips, feature filter, date + 15-minute slot picker, live availability colours, legend, zone rules panel |
| Booking engine | Server-side rules: duration bounds, open hours, daily cap, approval zones, blocked seats, double-booking prevention, same-user overlap prevention, extend, cancel, check-in |
| Concurrency | 15-minute bucket slots with a uniqueness check inside a serialized critical section; partial overlaps are impossible |
| Fair use | No-show detection after the grace period, strike decay by age, automatic suspension at the strike limit, late-cancel strikes, active-booking caps, advance-booking window |
| Security | Helmet headers, rate limits on auth and booking writes, timing-safe invite check, JWT algorithm/issuer pinning, production secret guards, no demo seeding in production |
| Approvals | Members request access to approval-gated zones; staff approve or reject from an Approvals page |
| College updates | Librarians/staff publish daily notices; students see them on the dashboard, pinned first |
| Android | Capacitor project + GitHub Actions workflow that builds a debug `.apk` and uploads it as an artifact |
| Timezone | All open-hours, same-day and daily-cap logic runs in the library's IANA timezone (default `Asia/Kolkata`) |
| Auto-release | Background sweep completes expired bookings, no-shows un-checked-in bookings and frees buckets, lifts expired suspensions |
| Librarian tools | Dashboard KPIs + 7-day utilisation chart, bookings table with staff cancel, member list with suspend/reinstate, reports (daily, hourly, per-zone), settings & exam mode |
| Quality | Zod validation on every body/query, response envelope, typed error codes, Jest + Supertest suites (27 tests), ESLint + Prettier configs, GitHub Actions CI |
| Docs | README, API reference, limitations, decision log, AI usage log |

### Roadmap (deliberately out of scope)

Socket.io live map updates, approvals UI for `AccessRequest`, waitlists, group-room attendee
confirmation, QR check-in, email reminders, canvas map (`react-konva`), PWA, multi-library tenancy,
MongoDB Atlas deployment, PDF report export.

## Tech stack

| Layer | Choice |
| --- | --- |
| Client | React 18, Vite 5, React Router 6, Tailwind CSS 3, Axios, Recharts |
| Server | Node.js, Express 4 |
| Persistence | JSON document store behind a Mongoose-shaped repository layer (MongoDB-ready) |
| Auth | JWT + bcryptjs, role middleware |
| Validation | Zod on every body and query |
| Jobs | In-process interval (`jobs/autoRelease.js`) instead of node-cron (same semantics, fewer deps) |
| Tests | Jest + Supertest |
| CI | GitHub Actions (tests, client build, lint) |

---

## Architecture

```
React client  <---- REST/JSON ---->  Express API  ---->  JSON document store
   (Vite)                              |                  (Mongo-ready adapter)
                                       |
                                auto-release sweep (60s)
```

Request flow: **route → Zod validate → auth/role middleware → controller → service → repository → response envelope**.

Business rules live in `bookingService.js` only. Controllers parse input, call one service function
and shape the response.

### Repository structure

```
seatsync/
├── client/src/
│   ├── api/                 axios instance + endpoint functions
│   ├── components/          booking/, common/, map/
│   ├── context/             AuthContext, ToastContext
│   ├── hooks/               useSeats, useBookings
│   ├── pages/auth/          Login, Register
│   ├── pages/student/       Home, SeatMap, MyBookings, Profile, NotFound
│   ├── pages/admin/         Dashboard, MapEditorPage, Zones, AdminBookings, Members, Reports, Settings
│   ├── utils/               datetime + status metadata
│   └── App.jsx  main.jsx  index.css
├── server/src/
│   ├── config/env.js
│   ├── db/jsonStore.js      ← the only persistence module
│   ├── models/              User, Library, Floor, Zone, Seat, Room, Booking, BookingSlot, AccessRequest, AuditLog
│   ├── services/            bookingService, layoutService, authService, strikeService, statsService
│   ├── controllers/  routes/
│   ├── middleware/          auth, role, validate, errorHandler
│   ├── validation/          Zod schemas
│   ├── jobs/autoRelease.js
│   ├── seed/seed.js
│   └── app.js  server.js
├── server/tests/            bookingService, api, concurrency
├── docs/                    api.md, limitations.md, ai-usage.md, decisions.md, blueprint.md
├── .github/workflows/ci.yml
└── README.md  LICENSE  package.json
```

---

## Getting started

Requirements: **Node 18+** and npm. MongoDB is **not** required.

```bash
git clone https://github.com/krishbisen/sea_tsy_nc.git
cd sea_tsy_nc
npm install

cp server/.env.example server/.env     # optional, defaults work locally
cp client/.env.example client/.env

npm run seed      # writes server/data/*.json with the demo library + accounts
npm run dev       # API on :5000, Vite on :5173
```

Open http://localhost:5173 and sign in with a demo account above.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs API and client together (concurrently) |
| `npm run dev:server` | API with nodemon |
| `npm run dev:client` | Vite dev server |
| `npm run seed` | Seeds only if empty (`npm run seed -- --force` to wipe and reseed) |
| `npm test` | Jest + Supertest suite |
| `npm run build` | Production client bundle |
| `npm start` | API in plain node mode |
| `npm run lint` | ESLint over server and client sources |

The Vite dev server proxies `/api` to `http://localhost:5000`, so the client works same-origin. For a
split deployment set `VITE_API_URL` to the API origin and `CLIENT_URL` on the server to the client
origin.

---

## Android APK

The client is wrapped with Capacitor. Because this machine has no JDK/Android SDK, the APK is built
by GitHub Actions and published as a downloadable artifact:

**Actions → Android APK → Run workflow** (set `api_url` to `http://<PC-LAN-IP>:5000/api`).

Full instructions, including the firewall rule and the emulator address: [docs/android.md](docs/android.md).

The APK respects Android 15 edge-to-edge: the status bar is not overlaid on the WebView, safe-area
insets are applied to the header and bottom tabs, and the layout is thumb-reachable (bottom
navigation on phones, 44px minimum tap targets, 16px inputs so the keyboard does not zoom the page).

---

## Mobile layout

- **Login:** Member / Librarian tabs, no demo credentials on screen.
- **Bottom tab bar** on phones (Home / Map / Bookings / Profile; staff get Dashboard / Editor /
  Bookings / Reports), with the full link list still in the top menu.
- **Safe areas:** `env(safe-area-inset-*)` padding for notches, status bar and gesture bar.
- **Seat map** scrolls horizontally by design so seat tiles stay tappable.
- **Toasts** sit above the tab bar; modals cap at `90dvh` and scroll.
- **Installable (PWA):** open the site in Chrome/Safari → *Add to Home Screen*. A manifest, maskable
  icons and a service worker (offline shell, never caches `/api`) are included. The APK remains the
  better option for Android.

---

## Data store

MongoDB is intentionally not installed for this build. `server/src/db/jsonStore.js` is the only
module that touches persistence and it exposes the same helpers a Mongoose model would:
`find`, `findOne`, `findById`, `count`, `insert`, `insertMany`, `updateById`, `deleteById`,
`deleteWhere`.

What that gives you:

- every model in `src/models` is written against those helpers, not `fs`;
- writes are serialized and flushed atomically (temp file + rename, with Windows-safe retries);
- `withLock()` provides the critical section the booking engine needs.

**Migrating to MongoDB later — this is not a single-module swap**

Every model call today is synchronous (`User.findById(...)` returns a value); Mongoose is async, so
the middleware, services, controllers, `autoRelease.js`, seed and tests all become `async`. The
repository shape keeps the change contained, but budget a day, not an hour:

1. `npm i mongoose`, add `MONGO_URI` to `env.js`, and `await connect()` before `listen`.
2. Convert the 11 models to schemas; store `Date` values instead of ISO strings.
3. Add the indexes: unique `(resourceId, bucketStart)` on booking slots, unique `(email)`,
   `{ floorId, label }` and `{ floorId, x, y }` on seats, plus booking lookup indexes.
4. Replace `withLock(...)` with the slot-first insert pattern (or a transaction on a replica set).
5. Move tests to `mongodb-memory-server` (replica set if using transactions).

---

## Booking engine

All rules are enforced server-side in `services/bookingService.js`:

1. resource lookup (seat or room) and zone checks;
2. rule precedence — **library defaults → zone rules → exam mode (wins last)**;
3. duration between the zone minimum and maximum, inside open hours, same UTC day;
4. daily minute cap for the user's local day (`tzOffset` is sent by the client);
5. suspension and required-approval checks;
6. friendly overlap checks (seat and same-resource-type user overlap);
7. **bucket lock** — the booking is expanded into 15-minute buckets and written inside a serialized
   critical section that rejects any clashing bucket, so partial overlaps (10:00–11:00 vs
   10:30–11:30) are impossible;
8. cancel/expire release the buckets; extend rewrites them.

A background sweep (`jobs/autoRelease.js`, every `AUTO_RELEASE_INTERVAL_MS`) does three things:
`booked` past `start + grace` without a check-in becomes `no_show` + strike, active bookings past
`end` become `completed`, and expired suspensions are lifted.

---

## Tests

```bash
npm test
```

34 tests across four suites:

| Suite | Covers |
| --- | --- |
| `tests/bookingService.test.js` | rule precedence, exam mode, duration cap, past start, partial overlap, cancel releases buckets, daily cap, blocked seats, availability statuses, auto-release no-show + strike, suspension at 3 strikes |
| `tests/policies.test.js` | IST open hours (09:00 accepted, 06:00 rejected), 15-minute alignment, advance window, active-booking cap, late-cancel strike, approval flow end to end |
| `tests/api.test.js` | health, bad password 401, `/me` strips hashes, invite-code gate, floors, availability, booking 201 then 409, my bookings, Zod 400, auth 401, role 403, block seat, layout save preserves ids, reports + members |
| `tests/concurrency.test.js` | two simultaneous requests for one seat produce exactly one 201 and one 409; adjacent slots still succeed |

Each test file gets its own throwaway `DATA_DIR`, so runs are isolated and need no database.

---

## API summary

Base URL: `/api`. Every response is `{ success, data }` or `{ success: false, message, code }`.
Pagination endpoints also return `meta`. Full reference: [docs/api.md](docs/api.md).

| Group | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Library | `GET /library`, `PUT /library` (staff) |
| Floors | `GET /floors`, `POST /floors`, `PUT /floors/:id`, `DELETE /floors/:id`, `PUT /floors/:id/layout` |
| Zones | `GET /zones`, `POST /zones`, `PUT /zones/:id`, `DELETE /zones/:id` |
| Seats | `GET /seats`, `GET /seats/availability`, `POST /seats`, `POST /seats/bulk`, `PUT /seats/:id`, `PATCH /seats/:id/block`, `DELETE /seats/:id` |
| Bookings | `POST /bookings`, `GET /bookings/mine`, `GET /bookings/:id`, `POST /bookings/:id/cancel`, `POST /bookings/:id/check-in`, `PATCH /bookings/:id/extend` |
| Admin | `GET /admin/stats`, `GET /admin/reports`, `GET /admin/bookings`, `POST /admin/bookings/:id/cancel`, `GET /admin/members`, `POST /admin/members/:id/suspend`, `POST /admin/members/:id/unsuspend`, `GET /admin/audit-logs`, `GET /admin/access-requests`, `PATCH /admin/access-requests/:id` |
| Access requests | `POST /access-requests`, `GET /access-requests/mine` |
| Announcements | `GET /announcements`, `GET/POST/PUT/DELETE /admin/announcements` |

Error codes: `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`,
`409 BOOKING_CONFLICT`, `429 RATE_LIMITED`.

---

## Known limitations

See [docs/limitations.md](docs/limitations.md) for the full, honest list. The short version:

- single-process bucket lock instead of a MongoDB transaction (correct for one API instance);
- no QR/presence proof at check-in — check-in is trust-based within the grace window;
- rooms are modelled and supported by the engine, but the student UI books seats only;
- no Socket.io — the map refreshes on tab focus and via the refresh button;
- demo data is JSON files, so a host with an ephemeral disk resets on redeploy unless Atlas is wired.

---

## AI development experience

This build was produced with the Cline coding agent inside VS Code. The log of what was delegated,
what was changed after review, and how each change was verified is in
[docs/ai-usage.md](docs/ai-usage.md). Non-obvious decisions and the alternatives considered are in
[docs/decisions.md](docs/decisions.md).

Every AI-assisted change in this repository was verified by running the Jest suite, exercising the
endpoint against the running server, and building the client bundle.

---

## Deployment

- **API:** Render web service, root `server`, start `npm start`, env `JWT_SECRET`, `CLIENT_URL`,
  `DATA_DIR` (must be a persistent disk, or migrate to Atlas).
- **Client:** Vercel/Netlify, root `client`, build `npm run build`, env `VITE_API_URL`.
- **Database:** MongoDB Atlas; follow the migration steps in [Data store](#data-store).

Because the demo uses a JSON store, a free-tier host with an ephemeral filesystem will reset data on
redeploy. That is why the Mongo migration path is documented rather than hidden.

---

## License

MIT © 2026 Krish Bisen
