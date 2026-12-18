# Known limitations

This is a deliberate list, not an accident log. Each item states the current behaviour, why it was
chosen for this build, and what the production version should do instead.

## 1. Persistence is a JSON store, not MongoDB

`server/src/db/jsonStore.js` keeps documents in memory and flushes JSON files on write. It is safe
for one Node process and is backed by serialized, atomic writes (temp file + rename with retries).

- **Why:** MongoDB is not installed in this environment; the assessment brief allowed a mock store.
- **Risk:** a second API instance would have its own copy of the data.
- **Upgrade:** the repository layer is Mongoose-shaped. See the migration steps in the README.

## 2. Concurrency protection is a process lock

The booking engine expands each booking into 15-minute buckets and writes them inside `withLock()`.
Two simultaneous requests for the same seat produce exactly one booking (covered by a test). This is
not a database transaction:

- **Why:** no database, and MongoDB transactions require a replica set.
- **Risk:** multiple API replicas would not share the lock.
- **Upgrade:** unique index on `BookingSlot { resourceId, bucketStart }` inside a Mongo transaction.

## 3. Bookings are same-day and use server time for open hours

A booking must start and end on the same UTC day. Open hours are compared in UTC minutes, not the
library's local timezone.

- **Why:** avoids ambiguous midnight-crossing semantics in the MVP.
- **Risk:** a library outside UTC sees "07:00" as 07:00 UTC.
- **Upgrade:** store the library timezone and convert open hours per request; allow crossing midnight.

## 4. No realtime transport

Socket.io is in the blueprint but optional. The map refreshes on window focus and via a refresh
button; the API is stateless.

- **Upgrade:** emit `booking:created|cancelled|checked_in` events and subscribe on the map.

## 5. Rooms are modelled but not exposed in the student UI

`resourceType: "room"` is fully supported by the booking service (capacity validation, attendees,
polymorphic lookups) and the `Room` model exists. There is no room editor screen or room list, so the
client only books seats.

- **Upgrade:** room grid in the editor and a room picker in the map page.

## 6. Approval flow is backend-only

Zones can require approval, and the engine checks `AccessRequest`. There is no member request screen
and no librarian approval inbox yet, so enabling `requiresApproval` on a zone makes it unbookable for
students until an admin inserts an approved request.

- **Upgrade:** request form on the map page, approval queue in the dashboard.

## 7. Daily cap uses the browser's UTC offset

The client sends `tzOffset`; the cap is computed on the user's local day. A malicious client could
send a different offset. This only affects fairness accounting, not seat conflicts.

- **Upgrade:** store the member's timezone on the profile and ignore client hints.

## 8. Map editor is capped at the MVP feature set

Supported: grid resize, seat add/erase, block, zone paint, walls, tables, doors, bulk rows, single-PUT
save. Not supported: drag-and-drop, undo/redo, layout version history, background floor-plan images.

## 9. No screenshots yet

`docs/screenshots/` is empty in this commit. Capture the deployed or local UI before submitting.

## 10. Test coverage is concentrated on the backend

27 tests cover the booking rules, API contracts (including 401/403/409 paths) and the concurrency
race. There are no React component tests; UI correctness was verified manually and by a production
build.
