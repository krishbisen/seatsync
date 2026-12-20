# SeatSync

**Library seat & space reservation platform — live seat visibility, time-boxed bookings, and automatic release of no-shows.**

[![CI](https://github.com/krishbisen/sea_tsy_nc/actions/workflows/ci.yml/badge.svg)](https://github.com/krishbisen/sea_tsy_nc/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

SeatSync is a MERN-shaped monorepo: a React (Vite + Tailwind) client and an Express API. The
library is modelled as data — floors, zones, seats and rules — so a librarian can build any floor
plan inside the app instead of hardcoding it.

> **Storage:** the API is connected to **MongoDB Atlas** (`seatsync` database) through Mongoose, with
> unique indexes that make double bookings impossible at the database level. A JSON file store ships
> alongside it for offline work and CI, selected with `DATA_STORE` — see [Data store](#data-store).

---

## Demo credentials

These are for **local development seeding only** and are never shown inside the app. In production,
seeding is disabled unless `SEED_DEMO=true`.

| Role | Sign in with | Password |
| --- | --- | --- |
| Student | class `B.Tech CSE 3A` · roll `CS21B001` · name `Aarav Sharma` | — |
| Student 2 | class `B.Tech CSE 3A` · roll `CS21B002` · name `Diya Nair` | — |
| Librarian | `librarian@seatsync.dev` | `Librarian@123` |
| Admin | `admin@seatsync.dev` | `Admin@123` |

**The login page is student-only and deliberately simple:** enter your class, roll number and full
name — no password, no tabs, no invite code. The server matches all three against the roster and
issues the same JWT as before.

Librarians and admins sign in at **`/staff`** (a link sits at the bottom of the student login page)
with the email and password issued by the library. That is the door to every editing screen.

### What a librarian can add or change

| Screen (sidebar) | What it does |
| --- | --- |
| **Map editor** | add/erase seats, paint zones, walls, tables and doors on a floor grid, bulk-add seat rows, resize the grid, save the whole floor |
| **Zones** | create/edit zones, per-zone rules (max duration, minimum duration, approval required, opening hours), delete empty zones |
| **Updates** | publish, pin, edit and delete the daily college notices students see on their dashboard, starting from six ready-made suggestions |
| **Approvals** | approve or reject access requests for approval-gated zones |
| **Bookings** | read every booking, filter it, cancel a booking on a member's behalf |
| **Members** | search members, see strikes and suspensions, suspend or reinstate |
| **Settings** | open hours, daily cap, bookings per day, minimum/maximum session length, lead time, check-in window, strike policy, exam mode |
| **Reports** | 7-day bookings, hourly load, per-zone utilisation |

Everything above is written to the audit log (`GET /api/admin/audit-logs`) with the staff member's
name, so data changes are traceable.

---

## Features

### Done in this build

| Area | What works |
| --- | --- |
| Auth & roles | Email/password registration, bcrypt hashing, JWT sessions, `student` / `librarian` / `admin` roles, route guards |
| Configurable library | Library settings (open hours, daily cap, grace, strike rules, exam mode), floors, zones with per-zone rules, seats |
| Map editor | CSS-grid editor: add/erase seats, block seats, paint zones, walls, tables, doors, bulk seat rows, resize grid, save the whole floor in one PUT |
| Student map | Floor tabs, zone chips, feature filter, date + **hour/minute/AM-PM pickers**, live availability colours, legend, zone rules panel. Booking window is clamped to the library's 06:00–23:00 hours and every time is shown as 12-hour (e.g. `9:30 AM`) |
| Booking engine | Server-side rules: 1-hour minimum session, 1-hour minimum lead time, ±10 min reporting window, duration caps, open hours, daily cap, **3 bookings per day per member (resets at midnight)**, approval zones, blocked seats, double-booking prevention, same-user overlap prevention, extend, cancel, check-in |
| Concurrency | 15-minute bucket slots with a uniqueness check inside a serialized critical section; partial overlaps are impossible |
| Fair use | No-show detection after the grace period, strike decay by age, automatic suspension at the strike limit, late-cancel strikes, active-booking caps, advance-booking window |
| Security | Helmet headers, rate limits on auth and booking writes, timing-safe invite check, JWT algorithm/issuer pinning, production secret guards, no demo seeding in production |
| Approvals | Members request access to approval-gated zones; staff approve or reject from an Approvals page |
| College updates | Librarians/staff publish daily notices; six ready-made suggestions load into the editor for review, then publish; students see them on the dashboard, pinned first |
| Android | Capacitor project + GitHub Actions workflow that builds a debug `.apk` and uploads it as an artifact |
| Timezone | All open-hours, same-day and daily-cap logic runs in the library's IANA timezone (default `Asia/Kolkata`) |
| Auto-release | Background sweep completes expired bookings, no-shows un-checked-in bookings and frees buckets, lifts expired suspensions |
| Librarian tools | Dashboard KPIs + 7-day utilisation chart, bookings table with staff cancel, member list with suspend/reinstate, reports (daily, hourly, per-zone), settings & exam mode |
| Quality | Zod validation on every body/query, response envelope, typed error codes, Jest + Supertest suites (27 tests), ESLint + Prettier configs, GitHub Actions CI |
| Docs | README, API reference, limitations, decision log, AI usage log |

### Roadmap (deliberately out of scope)

Socket.io live map updates, waitlists, group-room attendee confirmation, QR check-in, email
reminders, canvas map (`react-konva`), multi-library tenancy, MongoDB transactions for
create/extend, PDF report export.

## Tech stack

| Layer | Choice |
| --- | --- |
| Client | React 18, Vite 5, React Router 6, Tailwind CSS 3, Axios, Recharts |
| Server | Node.js, Express 4 |
| Persistence | MongoDB Atlas via Mongoose (unique indexes), with a JSON file adapter for offline/CI |
| Auth | JWT + bcryptjs, role middleware |
| Validation | Zod on every body and query |
| Jobs | In-process interval (`jobs/autoRelease.js`) instead of node-cron (same semantics, fewer deps) |
| Tests | Jest + Supertest |
| CI | GitHub Actions (tests, client build, lint) |

---

## Architecture

```
React client  <---- REST/JSON ---->  Express API  ---->  MongoDB Atlas
   (Vite)                              |                  (or JSON files when
                                       |                   DATA_STORE=json)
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
│   ├── db/                  store.js (picks a backend), mongoStore.js, jsonStore.js,
│   │                        schema.js (collections, unique indexes), filters.js
│   ├── models/              User, Library, Floor, Zone, Seat, Room, Booking, BookingSlot, AccessRequest, AuditLog, Announcement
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

Requirements: **Node 20+** and npm (Mongoose 9 requires Node 20). A MongoDB connection is optional:
without `MONGO_URI` the API falls back to JSON files.

```bash
git clone https://github.com/krishbisen/sea_tsy_nc.git
cd sea_tsy_nc
npm install

cp server/.env.example server/.env     # add MONGO_URI here to use Atlas
cp client/.env.example client/.env

npm run seed      # demo library + accounts (into Mongo, or server/data/*.json)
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

One interface, two backends. `server/src/db/store.js` picks one at boot:

| `DATA_STORE` | Backend | Used for |
| --- | --- | --- |
| `mongo` (default when `MONGO_URI` is set) | MongoDB Atlas via Mongoose | this deployment, and any host |
| `json` | `server/data/*.json` | offline development, CI, no-database demos |

Both backends speak the **same Mongo-style query filters** (`db/filters.js` implements the subset the
models use) and enforce the **same unique constraints** declared in one place (`db/schema.js`), so a
test run on the JSON store exercises the queries Mongo will run in production.

```
db/
├── store.js        picks mongoStore or jsonStore
├── mongoStore.js   Mongoose models (strict:false, string _id) + createIndexes
├── jsonStore.js    in-memory documents, atomic file flush, serialized write queue
├── schema.js       collection list, unique constraints, Mongo index specs
└── filters.js      $eq $ne $in $nin $gt $gte $lt $lte $exists $regex $all $size $not, $and/$or/$nor
```

### Indexes (created on boot, verified in Atlas)

| Collection | Index | Why |
| --- | --- | --- |
| `bookingSlots` | **unique** `{ resourceId, bucketStart }` | double booking is impossible at the DB level, not just in app code |
| `users` | **unique** `{ emailLower }`, **unique** `{ rollKey }` | one account per email / per roll number + class |
| `seats` | **unique** `{ floorId, label }`, **unique** `{ floorId, x, y }` | no duplicate labels or two seats on one cell |
| `bookings` | `{ userId, start }`, `{ resourceId, status, start, end }`, `{ status, start }` | the availability and admin queries |
| `auditLogs`, `announcements` | `{ createdAt }`, `{ pinned, createdAt }` | newest-first listings |

Verified against the live cluster: listing indexes returns `resourceId_1_bucketStart_1 unique=true`
and a direct duplicate insert is rejected with `E11000`.

### Connecting your own cluster

```bash
# server/.env
DATA_STORE=mongo
MONGO_URI=mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
MONGO_DB_NAME=seatsync
```

`npm run seed -- --force` writes the demo library into that database; `npm run dev` then serves from it.

**Campus/corporate networks:** some firewalls block DNS **SRV** lookups, which makes `mongodb+srv://`
fail with `querySrv ECONNREFUSED` even though Atlas is reachable. Use the standard connection string
instead — Atlas → *Connect → Drivers →* copy the non-SRV form listing the three shard hosts — and the
driver connects fine. That is exactly what `server/.env` in this workspace does.

### What changes when you flip the backend

Nothing in the API surface. Every model call is already `async`, so `services/`, `controllers/`,
`middleware/`, `jobs/autoRelease.js`, `seed/` and the tests work with either backend. That conversion
was the migration: the earlier "single-module swap" claim was wrong and is gone.

---

## Booking engine

All rules are enforced server-side in `services/bookingService.js`:

1. resource lookup (seat or room) and zone checks;
2. rule precedence — **library defaults → zone rules → exam mode (wins last)**;
3. **at least one hour of notice** before the session starts, and **sessions are at least 60 minutes** long;
4. duration no longer than the zone maximum, inside open hours, on one calendar day;
5. daily minute cap for the user's local day, plus a **daily booking quota** (`maxBookingsPerDay`, default 3) that resets at midnight in the library timezone;
6. suspension and required-approval checks;
7. friendly overlap checks (seat and same-resource-type user overlap);
8. **bucket lock** — the booking is expanded into 15-minute buckets and written inside a serialized
   critical section that rejects any clashing bucket, so partial overlaps (10:00–11:00 vs
   10:30–11:30) are impossible;
9. cancel/expire release the buckets; extend rewrites them.

**Reporting time** is tolerated by 10 minutes either side of the start (`checkInWindowMins`). Check in
from the app inside that window — outside it the API answers `400` (too early) or `409` (window
closed), and the sweep then releases the seat as a no-show.

A background sweep (`jobs/autoRelease.js`, every `AUTO_RELEASE_INTERVAL_MS`) does three things:
`booked` past `start + grace` without a check-in becomes `no_show` + strike, active bookings past
`end` become `completed`, and expired suspensions are lifted.

---

## Tests

```bash
npm test
```

48 tests across four suites:

| Suite | Covers |
| --- | --- |
| `tests/bookingService.test.js` | rule precedence, exam mode, duration cap, past start, partial overlap, cancel releases buckets, daily cap, blocked seats, availability statuses, auto-release no-show + strike, suspension at 3 strikes |
| `tests/policies.test.js` | IST open hours (09:00 accepted, 06:00 rejected), 15-minute alignment, advance window, active-booking cap, late-cancel strike, approval flow end to end |
| `tests/api.test.js` | health, bad password 401, `/me` strips hashes, invite-code gate, floors, availability, booking 201 then 409, my bookings, Zod 400, auth 401, role 403, block seat, layout save preserves ids, reports + members |
| `tests/concurrency.test.js` | two simultaneous requests for one seat produce exactly one 201 and one 409; adjacent slots still succeed |

Each test file gets its own throwaway `DATA_DIR` and forces `DATA_STORE=json`, so runs are isolated,
fast, and need no database — while still exercising the same filters and unique constraints the
MongoDB deployment uses.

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

- bookings are protected by a **unique index on `{ resourceId, bucketStart }`**, so the database
  rejects a double booking even if two API instances race;
- no QR/presence proof at check-in — check-in is trust-based inside the ±10 minute window;
- rooms are modelled and supported by the engine, but the student UI books seats only;
- no Socket.io — the map refreshes on tab focus and via the refresh button.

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
  `DATA_STORE=mongo`, `MONGO_URI`, `MONGO_DB_NAME`. (Set `DATA_STORE=json` + a persistent `DATA_DIR`
  only if you deliberately want the file store.)
- **Client:** Vercel/Netlify, root `client`, build `npm run build`, env `VITE_API_URL`.
- **Database:** MongoDB Atlas M0. Add `MONGO_URI` from *Connect → Drivers* (the non-SRV string if your
  network blocks SRV), whitelist the host's IP, then run `npm run seed -- --force` once against it.

Data lives in Atlas, so redeploys do not wipe it. Indexes are created automatically on API boot.

---

## License

MIT © 2026 Krish Bisen
