# SeatSync

**Library seat & space reservation platform** — live seat availability, time-boxed bookings, automatic release of no-shows, and a librarian control panel for the whole floor plan.

[![CI](https://github.com/krishbisen/sea_tsy_nc/actions/workflows/ci.yml/badge.svg)](https://github.com/krishbisen/sea_tsy_nc/actions/workflows/ci.yml)
[![Android APK](https://github.com/krishbisen/sea_tsy_nc/actions/workflows/android.yml/badge.svg)](https://github.com/krishbisen/sea_tsy_nc/actions/workflows/android.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen)](https://nodejs.org)

---

## The problem

College libraries run on paper registers and WhatsApp groups. Students walk floor to floor looking
for a free seat, seats stay "reserved" by people who never turn up, and the librarian has no picture
of what is actually occupied right now. Double bookings, arguments at the desk, and no fair way to
share a limited resource.

## The solution

SeatSync turns the library into data: floors, zones, seats and rules. Students see a live map, book a
slot in advance and check in when they arrive. Anything unclaimed is released automatically, and a
librarian can redraw the floor, change the rules and publish notices without touching the code.

| For students | For librarians | For admins |
| --- | --- | --- |
| Live seat map with availability | Draw/edit floors, zones and seats | Everything a librarian can do |
| Book a slot (min. 1 h, up to 14 days ahead) | Set per-zone rules and library hours | Suspend staff accounts |
| Check in within ±10 minutes | Approve zone-access requests | Full audit log |
| 3 bookings per day, resets at midnight | Publish daily college updates | Reports and utilisation |
| Extend, cancel, see history | See all bookings, cancel on behalf | Settings and exam mode |

---
---

## Features

**Student app**
- Live seat map with colour-coded availability (free / booked / in use / yours / blocked)
- Floor tabs, zone chips and a seat-feature filter (power, window, quiet, monitor, ergonomic)
- Date picker + **separate hour / minute / AM-PM selectors**, clamped to library hours
- Booking confirmation showing duration, check-in window and when the seat frees up
- My bookings: check in, extend, cancel, full history
- Daily quota counter (`2/3 bookings used today · 1 left, resets tomorrow`)
- College updates feed on the dashboard, pinned notices first
- Zone-access requests for approval-gated areas
- Sign-in protected by a library-issued 4-digit PIN (librarian can reset it)

**Librarian control panel**
- Dashboard KPIs and a 7-day utilisation chart
- Map editor: add/erase seats, paint zones, walls, tables, doors, bulk rows, resize grid
- Zones with per-zone rules (duration, approval required, opening hours)
- Bookings table with filters and staff cancel
- Approvals queue for zone access
- College updates: publish, pin, edit, delete; six ready-made suggestions to start from
- Members: search, strikes, suspend and reinstate
- Settings: hours, daily caps, quota, lead time, check-in window, strike policy, exam mode
- Reports: daily bookings, hourly load, per-zone utilisation
- Activity/audit trail of every staff change

**Platform**
- JWT auth with role guards, bcrypt hashing, rate limits, Helmet, strict CORS
- Timezone-correct rules (library-local day, no UTC drift)
- Automatic release of no-shows with strike and suspension policy
- Responsive layout with a phone tab bar, safe-area handling and a PWA manifest
- Android APK built by CI, installable web app, and JSON fallback when no database is available

### Latest updates in this build

| Change | Detail |
| --- | --- |
| MongoDB Atlas connected | Mongoose store with unique indexes; JSON fallback for offline/CI |
| Student sign-in simplified | class + roll number + name + a 4-digit PIN issued by the library |
| Librarian sign-in restored | separate `/staff` page with email + password |
| 12-hour time picking | hour / minute / AM-PM bars, `9:30 AM` everywhere |
| Library hours | 06:00 – 23:00 enforced at library and zone level |
| 3 bookings per day | per member, resets automatically at midnight |
| Update suggestions | six templates a librarian can load, edit and publish |
| APK pipeline | every client change produces a downloadable debug APK |

---

## Screenshots

All captures below are from the current build (12-hour clock, 6 AM–11 PM window, PIN sign-in).

| Librarian sign-in (`/staff`) | Student home |
| --- | --- |
| ![Librarian sign-in](docs/screenshots/staff-login.png) | ![Student home](docs/screenshots/student-home.png) |

| Librarian dashboard | Map editor |
| --- | --- |
| ![Librarian dashboard](docs/screenshots/librarian-dashboard.png) | ![Map editor](docs/screenshots/map-editor.png) |

| Members (PIN reset, suspend) | Reports |
| --- | --- |
| ![Members](docs/screenshots/members.png) | ![Reports](docs/screenshots/reports.png) |

**Screen recording:** [docs/screenshots/demo-walkthrough.mp4](docs/screenshots/demo-walkthrough.mp4) —
student booking flow and the librarian tools.

> The student seat map and the booking-confirm modal are covered by the recording rather than a still,
> so the screenshots cannot drift out of date with the time-picker changes.




## Download the Android app

The debug APK is built by GitHub Actions on every push that changes the client, so there is always a
downloadable build.

1. Open **Actions → Android APK**:
   https://github.com/krishbisen/sea_tsy_nc/actions/workflows/android.yml
2. Click the **newest green run** (the workflow rebuilds on every client change).
3. Scroll to the bottom → **Artifacts** → download **`seatsync-debug-apk`** (≈3.8 MB, zip).
4. Unzip it, copy `app-debug.apk` to the phone, allow *Install unknown apps*, install.
5. Start the API on your computer first (`npm run dev:server`), keep the phone on the same Wi-Fi, and
   sign in with a demo account below.

The APK is compiled with `VITE_API_URL` baked in, default `http://192.168.1.2:5000/api`. If your
computer's LAN IP is different, re-run the workflow with your own `api_url`
(*Actions → Android APK → Run workflow*), or rebuild locally — see [docs/android.md](docs/android.md).

> The phone reaches the API directly on port 5000, so allow it once in Windows Firewall
> (Administrator PowerShell):
> ```powershell
> New-NetFirewallRule -DisplayName "SeatSync API 5000" -Direction Inbound -Protocol TCP -LocalPort 5000 -Action Allow -Profile Private
> ```

---

## Sign-in details (demo data)

The seed creates a demo library (2 floors, 4 zones, 90 seats) plus these accounts:

| Role | Where to sign in | Credentials |
| --- | --- | --- |
| Student | `/login` (class + roll number + name + PIN) | class `B.Tech CSE 3A`, roll `CS21B001`, name `Aarav Sharma`, **PIN `1234`** |
| Student 2 | `/login` | class `B.Tech CSE 3A`, roll `CS21B002`, name `Diya Nair`, **PIN `1234`** |
| **Librarian** | `/staff` | `librarian@seatsync.dev` / `Librarian@123` |
| **Admin** | `/staff` | `admin@seatsync.dev` / `Admin@123` |

- Students sign in with **class + roll number + full name + a 4-digit PIN**. The PIN is the secret; the
  librarian can issue or reset one from **Members → Reset PIN**.
- Librarians and admins sign in with **email + password** and land on the control panel.
- Demo accounts only exist when seeding runs. In production seeding is off unless `SEED_DEMO=true`.

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Client | React 18, Vite 8, React Router 7, Tailwind CSS 3, Axios, Recharts |
| Mobile | Capacitor 7 (Android WebView) + PWA manifest/service worker |
| Server | Node.js 20+, Express 4 |
| Database | **MongoDB Atlas** via Mongoose 9 with unique indexes; JSON file store as an offline fallback |
| Auth | JWT (HS256, issuer-pinned) + bcryptjs, role middleware |
| Validation | Zod on every request body and query |
| Jobs | In-process interval sweep (`jobs/autoRelease.js`) |
| Tests | Jest + Supertest (52 tests) |
| CI/CD | GitHub Actions: tests + client build + lint, plus the Android APK build |

Everything is wired up: MongoDB Atlas (live database), GitHub Actions (CI and APK), Capacitor Android
wrapper, PWA manifest and service worker, and the Vite dev proxy for `/api`.

---

## Architecture

```
React client (Vite)  ──REST/JSON──▶  Express API  ──Mongoose──▶  MongoDB Atlas
   :5173                              :5000                        (seatsync)
     │                                  │
     └── /api proxied in dev            └── auto-release sweep (60 s)
```

Request flow:

```
route → Zod validation → auth/role middleware → controller → service → model → store → response envelope
```

- All business rules live in `server/src/services/bookingService.js`.
- Controllers parse input, call one service function and shape the response envelope.
- `server/src/db/store.js` chooses MongoDB or the JSON store; both speak the same Mongo-style filters
---

## Code structure

```
seatsync/
├── client/                              React app
│   ├── src/
│   │   ├── api/client.js                axios instance + every endpoint in one place
│   │   ├── components/
│   │   │   ├── booking/                 BookingModal, MyBookingCard, TimeSelect (hour/minute/AM-PM)
│   │   │   ├── common/                  Navbar, MobileNav, AppShell, Loader, StatCard, StatusPill
│   │   │   └── map/                     SeatGrid, SeatTile
│   │   ├── context/                     AuthContext (JWT + user), ToastContext
│   │   ├── hooks/                       useSeats (availability), useBookings
│   │   ├── pages/
│   │   │   ├── auth/                    Login (student), StaffLogin (librarian), Register
│   │   │   ├── student/                 Home, SeatMap, MyBookings, Profile, NotFound
│   │   │   └── admin/                   Dashboard, MapEditorPage, Zones, AdminBookings, Approvals,
│   │   │                                Updates, Members, Reports, Settings
│   │   ├── utils/datetime.js            12-hour helpers, booking window, lead-time constants
│   │   └── App.jsx  main.jsx  index.css
│   ├── public/                          manifest, icons, service worker
│   ├── capacitor.config.json            Android wrapper config
│   └── vite.config.js  tailwind.config.js  postcss.config.js
│
├── server/                              Express API
│   ├── src/
│   │   ├── app.js                       helmet, CORS, rate limits, routes, health
│   │   ├── server.js                    boot: connect store → seed → listen → sweep
│   │   ├── config/env.js                env parsing + production guards
│   │   ├── db/
│   │   │   ├── store.js                 chooses the backend (mongo | json)
│   │   │   ├── mongoStore.js            Mongoose models, string ids, createIndexes
│   │   │   ├── jsonStore.js             atomic file store with the same interface
│   │   │   ├── schema.js                collections, unique constraints, index specs
│   │   │   └── filters.js               Mongo query-language interpreter for the JSON store
│   │   ├── models/                      User, Library, Floor, Zone, Seat, Room, Booking,
│   │   │                                BookingSlot, AccessRequest, AuditLog, Announcement
│   │   ├── services/
│   │   │   ├── bookingService.js        every booking rule (single source of truth)
│   │   │   ├── layoutService.js         floors, zones, seats, layout saves
│   │   │   ├── authService.js           roster + email/password login, registration, JWT
│   │   │   ├── strikeService.js         strikes, suspension, decay
│   │   │   ├── accessService.js         approval-gated zones
│   │   │   ├── announcementService.js   college updates + ready-made suggestions
│   │   │   └── statsService.js          dashboard KPIs and reports
│   │   ├── controllers/                 thin HTTP layer per resource
│   │   ├── routes/                      auth, library, floors, zones, seats, bookings,
│   │   │                                announcements, access, admin
│   │   ├── middleware/                  auth, role, validate, errorHandler
│   │   ├── validation/index.js          Zod schemas for every endpoint
│   │   ├── jobs/autoRelease.js          no-show / completion sweep
│   │   ├── seed/seed.js                 demo library + accounts
│   │   └── utils/                       time (timezone-aware), ApiError, audit, response
│   ├── tests/                           bookingService, policies, api, concurrency (+ helpers)
│   ├── data/                            JSON store files (fallback backend, git-ignored)
│   └── .env.example
│
├── docs/
│   ├── api.md                           endpoint reference
│   ├── limitations.md                   honest limits + upgrade paths
│   ├── decisions.md                     decision log (why each choice)
│   ├── android.md                       APK build + install guide
│   ├── blueprint.md                     original scope
│   └── screenshots/                     captures + demo video (linked from this README)
│
├── .github/workflows/ci.yml             tests, client build, lint
├── .github/workflows/android.yml        debug APK build + artifact upload
├── package.json                         npm workspaces + scripts
└── LICENSE
```

---

## Getting started (local)

**Requirements:** Node.js **20+**, npm 10+, and either a MongoDB Atlas URI or nothing at all (the JSON
store works offline).

```bash
git clone https://github.com/krishbisen/sea_tsy_nc.git
cd sea_tsy_nc
npm install                 # installs client + server workspaces
cp server/.env.example server/.env
cp client/.env.example client/.env
npm run seed                # demo library + accounts (only if the database is empty)
npm run dev                 # API on :5000 and Vite on :5173
```

Open **http://localhost:5173**.

| Command | What it does |
| --- | --- |
| `npm run dev` | API + client together (concurrently) |
| `npm run dev:server` | API only, nodemon |
| `npm run dev:client` | Vite only |
| `npm run seed -- --force` | wipe and reseed the demo library |
| `npm test` | Jest + Supertest suite |
| `npm run build` | production client bundle |
| `npm start` | API in plain node mode |
| `npm run lint` | ESLint over client and server |

### Phone / APK on the same Wi-Fi

```bash
cd client && npx vite --host 0.0.0.0 --port 5173     # web on http://<PC-LAN-IP>:5173
```

The APK talks to the API directly, so allow port 5000 through the firewall (see the APK section above)
and keep both devices on the same network.

---

## Connecting MongoDB Atlas

1. Create a free **M0** cluster at https://cloud.mongodb.com.
2. *Database Access* → add a user with a password.
3. *Network Access* → add your IP (or `0.0.0.0/0` for a demo).
4. *Connect → Drivers* → copy the connection string.
5. Put it in `server/.env`:

```ini
DATA_STORE=mongo
MONGO_URI=mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
MONGO_DB_NAME=seatsync
```

6. `npm run seed -- --force` then `npm run dev`.

The API creates every index on boot, including the unique ones that make double booking impossible at
the database level:

| Collection | Unique index |
| --- | --- |
| `bookingSlots` | `{ resourceId, bucketStart }` |
| `users` | `{ emailLower }`, `{ rollKey }` |
| `seats` | `{ floorId, label }`, `{ floorId, x, y }` |

**Note for campus/corporate networks:** if `mongodb+srv://` fails with `querySrv ECONNREFUSED`, DNS SRV
lookups are blocked for Node. Use the standard connection string from Atlas listing the three shard
hosts (`mongodb://user:pass@ac-xxxxx-shard-00-00…:27017,...`) — no SRV lookup needed.

To run without a database, set `DATA_STORE=json` (data lives in `server/data/*.json`).

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `5000` | API port |
| `NODE_ENV` | `development` | production guards kick in when `production` |
| `JWT_SECRET` | dev value | must be 32+ random chars in production |
| `JWT_EXPIRES_IN` | `7d` | session length |
| `CLIENT_URL` | `http://localhost:5173` | CORS allow-list (comma separated) |
| `LIBRARIAN_INVITE_CODE` | `SEATSYNC-LIB` | required to create staff accounts via the API |
| `DATA_STORE` | `mongo` when a URI exists | `mongo` or `json` |
| `MONGO_URI` / `MONGO_DB_NAME` | — / `seatsync` | Atlas connection |
| `DATA_DIR` | `./data` | JSON store folder |
| `AUTO_RELEASE_INTERVAL_MS` | `60000` | no-show sweep interval |
| `DEFAULT_TIMEZONE` | `Asia/Kolkata` | fallback library timezone |
| `SEED_DEMO` | off in production | create demo accounts |
| `TRUST_PROXY` | `false` | set behind Render/nginx |
| `VITE_API_URL` (client) | `/api` | API origin for the built client / APK |

---

## Booking rules (enforced server-side)

| Rule | Value | Where it lives |
| --- | --- | --- |
| Opening window | 06:00 – 23:00 (library timezone) | Library settings + zone overrides |
| Minimum session | 60 minutes | `minDurationMins` |
| Maximum session | 240 minutes (per zone: 120–240) | `maxDurationMins` |
| Book ahead | at least **60 minutes** before the start | `minLeadMinutes` |
| How far ahead | 14 days | `maxAdvanceDays` |
| Reporting window | **±10 minutes** around the start | `checkInWindowMins` |
| Daily quota | **3 bookings per member per day**, resets at midnight | `maxBookingsPerDay` |
| Daily hours | 6 hours booked per day | `maxHoursPerDay` |
| Active bookings | 6 at a time | `maxActiveBookings` |
| No-show | released + strike after the window | `graceMinutes`, `strikeService` |
| Late cancel | strike inside 30 minutes of the start | `lateCancelMins` |
| Approval zones | booking requires librarian approval | zone `rules.requiresApproval` |

Booking creation writes one row per **15-minute bucket**; a unique index on
`{ resourceId, bucketStart }` means two simultaneous requests can never both win the same seat. Extend
rewrites the buckets; cancel and the sweep release them.

---

## API overview

Base URL `/api`. Every response is `{ success, data }` or `{ success: false, message, code }`;
list endpoints add `meta`. Full reference: [docs/api.md](docs/api.md).

| Group | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Library | `GET /library`, `PUT /library` |
| Floors | `GET/POST /floors`, `PUT/DELETE /floors/:id`, `PUT /floors/:id/layout` |
| Zones | `GET/POST /zones`, `PUT/DELETE /zones/:id` |
| Seats | `GET /seats`, `GET /seats/availability`, `POST /seats`, `POST /seats/bulk`, `PUT/DELETE /seats/:id`, `PATCH /seats/:id/block` |
| Bookings | `POST /bookings`, `GET /bookings/mine`, `GET /bookings/:id`, `POST /bookings/:id/cancel`, `POST /bookings/:id/check-in`, `PATCH /bookings/:id/extend` |
| Access | `POST /access-requests`, `GET /access-requests/mine` |
| Announcements | `GET /announcements`, `GET/POST/PUT/DELETE /admin/announcements`, `GET /admin/announcement-suggestions` |
| Admin | stats, reports, bookings, members (suspend/reinstate/reset PIN), audit logs, approvals |

Error codes: `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `404 NOT_FOUND`,
`409 BOOKING_CONFLICT`, `429 RATE_LIMITED`.

---

## Tests and CI

```bash
npm test            # 52 tests, four suites, no database needed
npm run lint
npm run build
```

| Suite | Covers |
| --- | --- |
| `bookingService.test.js` | rule precedence, exam mode, duration caps, past start, overlaps, cancel releases buckets, daily cap, blocked seats, availability, auto-release + strikes, suspension |
| `policies.test.js` | 06:00 accepted / 05:00 rejected, 15-minute alignment, advance window, 1-hour lead time, 1-hour minimum, ±10 min check-in, daily 3-booking quota + reset, approval flow |
| `api.test.js` | health, roster login, wrong name/class 401, staff email login, invite gate, floors, availability, 201 then 409, my bookings, validation 400, role 403, seat block, layout save keeps ids, reports, suggestions |
| `concurrency.test.js` | two simultaneous requests for one seat → one 201 and one 409; adjacent slots succeed |

Tests force `DATA_STORE=json` with a temporary `DATA_DIR`, so they are fast and isolated while
exercising the same filters and unique constraints production uses.

CI (`.github/workflows/ci.yml`) runs the suite, the client build and lint on every push. The Android
workflow builds a debug APK and uploads it as an artifact.

---

### Dependency security

`npm audit` after the upgrade pass:

| Severity | Count | Where |
| --- | --- | --- |
| Critical | **0** | — |
| High | 1 | `tar` inside `@capacitor/cli` (build-time only, not shipped) |
| Moderate | 24 | `jest`, `nodemon`, `eslint` and their tooling chains |

Upgraded in this pass: **Capacitor 7.4.3 → 7.6.11**, **Vite 5 → 8**, **React Router 6 → 7**,
**Zod 3 → 4**, `@vitejs/plugin-react` 4 → 6. Every runtime dependency (express, mongoose,
jsonwebtoken, bcryptjs, zod, react, axios, helmet) is clean; the remaining advisories are development
tooling that never runs in production or inside the APK. See
[docs/limitations.md](docs/limitations.md) §12 for the upgrade path.

---

## Future updates (roadmap)

- QR / signed-token check-in with a staff scanner (presence proof)
- Real-time seat map over Socket.io
- Waitlist and seat-swap requests
- Group rooms in the student UI (model and engine already support rooms)
- Email/WhatsApp reminders before a session
- Layout history with undo, and background floor-plan images in the editor
- Multi-library tenancy
- Deploy API to Render + client to Vercel with Atlas as the database
- Component tests for the React UI

Honest limits of the current build are listed in [docs/limitations.md](docs/limitations.md); design
decisions are in [docs/decisions.md](docs/decisions.md).

---

## How this was built (with the help of Code0)

SeatSync was built with the help of **Code0**, the development assistant that runs as a VS Code IDE
extension. The pattern was the same throughout: describe the task, let Code0 write the change, then
**run it and check it by hand** before committing. Below are the five tasks that took the most work —
what was asked, how it was checked, and the result. Anything that was *not* verified is called out
explicitly rather than implied.

### 1. The double-booking race

**Asked Code0:** stop two students from booking the same seat at the same instant. The first version
only did "look for an overlap, then insert", which is a time-of-check/time-of-use hole.

**Checked:** a test fires two registrations and two booking requests at the same seat concurrently and
asserts exactly one `201` and one `409`. The guard was also exercised against the live Atlas cluster
with a small driver script that inserts a duplicate slot directly; the server rejects it with `E11000`.
The check is repeatable with `npm test` and by looking at the unique index in Atlas → Data Explorer.

**Result:** every booking is expanded into 15-minute buckets written to `bookingSlots`, protected by a
unique index on `{ resourceId, bucketStart }` plus a re-check inside the critical section. Removing the
index makes the concurrency test fail, which is the point.

### 2. Moving from JSON files to MongoDB Atlas

**Asked Code0:** replace the JSON store with Atlas. The plan suggested this was "a single-module swap",
which was wrong: every model call was synchronous, so models, services, controllers, middleware, the
seed script and all four test suites had to become `async`.

**Checked:** the cluster was seeded and inspected through the Atlas Data Explorer (2 floors, 4 zones,
90 seats, 2 users' worth of bookings), a booking was created through the HTTP API, the API process was
restarted, and the booking was read back — it survives because it lives in Atlas, not in memory. The
unique indexes were listed with a driver script after `Model.createIndexes(specs)` was found to ignore
specs silently; declaring them on the schema fixed it.

**Result:** `db/store.js` chooses Mongo or JSON from `DATA_STORE`, both share `db/schema.js` and
`db/filters.js`, and 52 tests still run without a database in CI.

### 3. Time rules: timezone, lead time, check-in window, daily quota

**Asked Code0:** fix open-hours logic that compared UTC and rejected valid 09:00 IST bookings, then
apply the policy the college asked for: 6 AM–11 PM, book at least an hour ahead, sessions of at least
an hour, check-in within 10 minutes either side, and 3 bookings per member per day.

**Checked:** the running API was called with real timestamps instead of trusting unit tests alone —
`05:00 → 400 "opens at 06:00"`, `06:00 → 201` once the zone-level overrides were corrected, a fourth
booking on the same day → `429` with the quota message, and the same account → `201` the next day.

**Result:** one precedence chain (library → zone → exam mode), fully timezone-aware, with the daily
quota derived from the library-local day so it refreshes at midnight without a scheduled job.

### 4. Mobile shell and the APK pipeline

**Asked Code0:** wrap the client with Capacitor, fix the Android 15 edge-to-edge overlap that pushed
the header under the status bar, add a bottom tab bar for phones, and make CI publish a downloadable
APK.

**Checked:** the responsive layout was checked at phone and tablet widths in a desktop browser, and the
web build served over the LAN address was fetched successfully from the host. The CI workflow was run
repeatedly and each artifact was confirmed present and downloadable (≈3.8 MB `app-debug.apk`).

**Not verified here:** the APK was never side-loaded onto a physical Android phone by the author, so
on-device behaviour (status-bar padding, tab-bar thumb reach, WebView quirks) is untested. The
safe-area CSS and the status-bar plugin settings are the standard remedy, but treat that as unproven
until someone installs the artifact.

**Result:** every push that touches the client produces a `seatsync-debug-apk` artifact, and the README
points at the workflow.

### 5. Hardening the file store and clearing lint

**Asked Code0:** make JSON writes crash-safe after `EPERM` rename failures on Windows, stop a corrupt
file from being silently replaced, and get ESLint to zero warnings.

**Checked:** the `EPERM` failure was observed on this Windows machine during the JSON-store phase and
the fix (retry with backoff, then a fallback write) was confirmed by seeding repeatedly; the
`.corrupt-<timestamp>` backup path was reviewed in code, not triggered by injecting a corrupt file.
`npm run lint` and the full suite were run after every change.

**Result:** the fallback store survives the failure mode that originally crashed the API, lint is
clean, and the suite is green before each commit.

Where Code0 was wrong, it was caught by running the thing rather than by reading the diff: the
"single-module" Mongo claim, the silently ignored index specs, a UTC-based open-hours check, and an
early Zod 4 upgrade that broke validation messages. Those corrections are what is in the repository
today.

---

## Tooling and workflow

| Tool | How it is used in this project |
| --- | --- |
| **Code0** (VS Code IDE extension) | Pair-building the app: scaffolding, refactors, tests, docs. Every change was run and verified locally before commit. |
| **GitHub Actions — `ci.yml`** | 52 tests, client build and lint on every push (badge at the top of this file). |
| **GitHub Actions — `android.yml`** | Builds the debug APK and uploads it as a downloadable artifact. |
| **Git + branch workflow** | `main` is the trunk; `v1.0.0-baseline` tags the pre-feature state and `stable/v1.0.0` keeps a known-good snapshot. Work is committed in scoped commits (`feat`, `fix`, `docs`, `ci`) so the history reads like a review log. |
| **MongoDB Atlas Data Explorer** | Inspecting `bookings`, `bookingSlots` and `auditLogs`, and confirming the unique indexes really exist. |
| **npm audit** | Dependency triage after every upgrade pass (32 → 25 findings, 0 critical). |
| **Jest + Supertest, ESLint, Prettier** | Test suite, lint gate and formatting. |
| **Capacitor CLI** | Generating and syncing the Android wrapper. |

---

## Credits

Built with the help of the **Code0 platform**, a development assistant delivered as a **VS Code IDE
extension**. Every change was reviewed, executed and verified locally: Jest suites, ESLint, the
production client build, and live API calls against the MongoDB Atlas database.

Open-source projects that make it work: React, Vite, Tailwind CSS, Express, Mongoose, MongoDB Atlas,
Zod, Jest, Supertest, Capacitor, Recharts, bcryptjs, jsonwebtoken, Helmet, express-rate-limit.

---

## License

[MIT](LICENSE) © Krish Bisen

  and enforce the same unique constraints, so tests and production run the same logic.
