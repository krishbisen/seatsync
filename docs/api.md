# SeatSync API reference

Base URL: `http://localhost:5000/api`

## Conventions

- **Auth:** `Authorization: Bearer <jwt>` on every protected route.
- **Envelope:** success → `{ "success": true, "data": ... }`; failure → `{ "success": false, "message": "...", "code": "..." }`.
- **Pagination:** list responses may include `meta: { total, page, limit, pages }`.
- **Validation:** every body/query is parsed with Zod; unknown keys are stripped and coercion is applied.
- **Time:** all timestamps are ISO-8601 UTC strings. A booking must start and end on the same UTC day.
- **Slot alignment:** the engine normalises to 15-minute buckets, so send `:00/:15/:30/:45` minutes.

Error codes: `VALIDATION_ERROR` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403),
`NOT_FOUND` (404), `BOOKING_CONFLICT` (409), `RATE_LIMITED` (429).

---

## Health

`GET /health` → `{ status: "ok", service, store, uptimeSeconds, time }` (`store` is `mongo` or `json`, so you can confirm which backend the API is serving from)

---

## Auth

### `POST /auth/register`

Students register with their **college email** — the domain is fixed by
`COLLEGE_EMAIL_DOMAIN` (default `college.ac.in`) and the roll number is derived from the local part:

```json
{
  "name": "Aarav Sharma",
  "email": "cs21b001@college.ac.in",
  "className": "B.Tech CSE 3A",
  "password": "Password@123"
}
```

`className` is optional. Any other domain → **400** `VALIDATION_ERROR` ("Use your college email in
the form rollno@college.ac.in").

Staff (invite code required, 403 otherwise):

```json
{
  "name": "Meera Iyer",
  "email": "meera@college.edu",
  "password": "Password@123",
  "inviteCode": "SEATSYNC-LIB"
}
```

**201** → `{ user, token }`

### `POST /auth/login`

One payload for every role — the account's email identifies the person:

```json
{ "email": "cs21b001@college.ac.in", "password": "Student@123" }
```

```json
{ "email": "librarian@seatsync.dev", "password": "Librarian@123" }
```

Staff who have no account yet send the invite code instead of an account. The first successful use
creates the librarian account; later logins work with email + password alone:

```json
{ "email": "library.head@college.ac.in", "password": "Password@123", "inviteCode": "SEATSYNC-LIB" }
```

→ `{ user, token, createdWithCode: true }` on first use · **403** for a wrong code, or when the email
belongs to a student account.

**200** → `{ user, token }` · **401** invalid credentials

### `GET /auth/me` *(auth)*

**200** → `{ user }` including `activeStrikes`. Never returns `passwordHash`.

---

## Library

### `GET /library`

**200** → library document: `name`, `address`, `openHours`, `settings` (`maxHoursPerDay`,
`maxDurationMins`, `minDurationMins`, `graceMinutes`, `strikeLimit`, `suspensionHours`,
`strikeWindowDays`, `examMode`).

### `PUT /library` *(librarian | admin)*

```json
{
  "name": "Frigga Central Library",
  "address": "MG Road, Bengaluru",
  "openHours": { "open": "07:00", "close": "23:00" },
  "settings": {
    "maxHoursPerDay": 6,
    "graceMinutes": 15,
    "examMode": { "enabled": true, "maxDurationMins": 60, "maxHoursPerDay": 2 }
  }
}
```

Nested `settings` and `settings.examMode` are merged, not replaced.

---

## Floors

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/floors` | public | each floor includes `zones[]` and `seatCount` |
| POST | `/floors` | staff | `{ name, gridRows, gridCols }` |
| PUT | `/floors/:id` | staff | partial |
| DELETE | `/floors/:id` | staff | 409 if active bookings exist |
| PUT | `/floors/:id/layout` | staff | saves the whole floor in one request |

### `PUT /floors/:id/layout`

```json
{
  "gridRows": 6,
  "gridCols": 10,
  "layout": { "walls": [{ "x": 4, "y": 0 }], "tables": [], "doors": [{ "x": 4, "y": 5 }] },
  "seats": [
    { "label": "A-01", "x": 0, "y": 0, "zoneId": "…", "isBlocked": false, "features": ["power"] }
  ]
}
```

Seats are matched by `label`, so unchanged seats keep their `_id` (and booking history). Seats
missing from the payload are deleted unless they have an active booking — those are returned in
`skipped`. **200** → `{ created, updated, skipped, seats, floor }`.

---

## Zones

| Method | Path | Role |
| --- | --- | --- |
| GET | `/zones?floorId=` | public |
| POST | `/zones` | staff |
| PUT | `/zones/:id` | staff |
| DELETE | `/zones/:id` | staff (409 if seats still attached) |

### `POST /zones`

```json
{
  "floorId": "…",
  "name": "Silent Zone",
  "type": "silent_zone",
  "color": "#a78bfa",
  "bookingMode": "seat",
  "rules": {
    "maxDurationMins": 180,
    "minDurationMins": 30,
    "requiresApproval": false,
    "openHours": { "open": "07:00", "close": "23:00" },
    "graceMinutes": 15
  }
}
```

`type` ∈ `reading_hall | silent_zone | group_room | incubation | computer_lab | custom`.
`bookingMode` ∈ `seat | room | none`.

---

## Seats

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/seats?floorId=&zoneId=` | public | raw seat documents |
| GET | `/seats/availability?floorId=&zoneId=&start=&end=` | optional auth | adds `status` per seat |
| POST | `/seats` | staff | 409 on duplicate label or occupied cell |
| POST | `/seats/bulk` | staff | `{ floorId, zoneId, rows, cols, startRow, startCol, prefix }` |
| PUT | `/seats/:id` | staff | partial |
| PATCH | `/seats/:id/block` | staff | `{ "isBlocked": true }` |
| DELETE | `/seats/:id` | staff | 409 if active booking |

Availability `status` values: `free`, `booked`, `checked_in`, `mine`, `blocked`.
The window is capped at 12 hours.

---

## Bookings

### `POST /bookings` *(auth)*

```json
{
  "resourceType": "seat",
  "resourceId": "…",
  "start": "2026-12-19T10:00:00.000Z",
  "end": "2026-12-19T11:00:00.000Z",
  "tzOffset": -330
}
```

`resourceType` ∈ `seat | room` (default `seat`). `tzOffset` is `new Date().getTimezoneOffset()`
from the browser and is used only for the daily-cap day boundary. `attendees` is accepted for rooms.

**201** → booking with `seatLabel`, `zoneName`, `floorName`, `status: "booked"`.

Failure examples:

| Status | Code | When |
| --- | --- | --- |
| 400 | VALIDATION_ERROR | bad body, duration outside limits, open-hours violation, past start |
| 403 | FORBIDDEN | role not allowed, approval required, suspended account |
| 409 | BOOKING_CONFLICT | seat already booked, overlapping own booking, blocked seat |
| 429 | RATE_LIMITED | daily hour cap exceeded |

### Other booking routes

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/bookings/mine?status=` | own bookings, newest first |
| GET | `/bookings/:id` | owner or staff |
| POST | `/bookings/:id/cancel` | `{ "reason": "..." }` optional; owner or staff |
| POST | `/bookings/:id/check-in` | owner; only inside the ±10 min reporting window around `start` |
| PATCH | `/bookings/:id/extend` | `{ "end": "...", "tzOffset": 0 }`; revalidates all rules |

---

## Admin *(librarian | admin)*

### `GET /admin/stats`

```json
{
  "library": { "name": "…", "examMode": false },
  "totals": {
    "seats": 90, "blockedSeats": 1, "zones": 4, "members": 4,
    "activeBookings": 1, "occupancyPct": 1, "bookingsToday": 2,
    "newBookingsToday": 0, "noShowsToday": 0, "suspendedMembers": 0
  },
  "utilization7d": [{ "date": "2026-12-12", "bookings": 3, "noShows": 1, "utilizationPct": 4 }],
  "topZones": [{ "zoneId": "…", "name": "Reading Hall A", "color": "#38bdf8", "seats": 20, "bookings": 12 }]
}
```

### `GET /admin/reports`

`{ daily[7], hourly[6..23], zoneUtilization[], averageDurationMins }`.

### `GET /admin/bookings?status=&floorId=&zoneId=&userId=&from=&to=&search=&page=&limit=`

Paginated. `meta = { total, page, limit, pages }` (limit capped at 100).

### `POST /admin/bookings/:id/cancel`

Staff cancel with an optional reason.

### `GET /admin/members?search=`

Public user projection + `activeBookings`, `activeStrikes`, `isSuspended`.

### `POST /admin/members/:id/suspend` · `POST /admin/members/:id/unsuspend`

`{ "hours": 24 }` (default 24, max 720). Admins cannot be suspended. Unsuspend also clears strikes.

### `GET /admin/audit-logs?limit=50`

Newest-first staff action log (`library.update`, `zone.create`, `seat.block`, `booking.cancel`, …).

---

## Access requests

### `POST /access-requests` *(auth)*

```json
{ "zoneId": "…", "reason": "Final year project work" }
```

**201** → request with `status: "pending"`. 400 if the zone does not require approval, 409 if a
request is already pending or approved.

### `GET /access-requests/mine` *(auth)*

Requests for the signed-in member, newest first, with `floorName`.

### `GET /admin/access-requests?status=pending` *(staff)*

### `PATCH /admin/access-requests/:id` *(staff)*

```json
{ "status": "approved", "note": "Verified with the department" }
```

Approval immediately unlocks booking in that zone for the member.

---

## Booking policy additions

- Start and end must fall on a **15-minute boundary**; unaligned times return 400 instead of a false
  conflict.
- Open hours, the same-day rule and the daily cap are evaluated in the **library timezone**
  (`library.timezone`, default `Asia/Kolkata`).
- `maxAdvanceDays` (default 14) caps how far ahead a booking can be made.
- `maxActiveBookings` (default 3) caps concurrent active bookings per member.
- Cancelling a `booked` reservation inside `lateCancelMins` (default 30) records a `late_cancel`
  strike; staff cancellations do not.

---

## Announcements (college updates)

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/announcements` | auth | active updates, pinned first |
| GET | `/admin/announcements` | staff | all updates |
| GET | `/admin/announcement-suggestions` | staff | canned notices the librarian can load, edit and publish |
| POST | `/admin/announcements` | staff | `{ title, body, pinned?, expiresAt? }` |
| PUT | `/admin/announcements/:id` | staff | partial |
| DELETE | `/admin/announcements/:id` | staff | |

---

## Quick curl session

```bash
TOKEN=$(curl -s -X POST localhost:5000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"student@seatsync.dev","password":"Student@123"}' | jq -r .data.token)

FLOOR=$(curl -s localhost:5000/api/floors | jq -r '.data[0]._id')

curl -s "localhost:5000/api/seats/availability?floorId=$FLOOR&start=2026-12-19T10:00:00.000Z&end=2026-12-19T11:00:00.000Z" \
  -H "Authorization: Bearer $TOKEN" | jq '.data.seats[0]'
```
