# Known limitations

A deliberate list: current behaviour, why, and the upgrade path. Items fixed in this pass are
recorded in the commit history, not here.

## 1. Persistence is a JSON store, not MongoDB

`server/src/db/jsonStore.js` keeps documents in memory and flushes JSON files atomically. Safe for a
single Node process.

- **Why:** no MongoDB in this environment.
- **Risk:** a second API replica would have its own copy; a corrupt file is backed up and (outside
  production) replaced, so production should not run on this adapter.
- **Upgrade:** the repository layer is Mongoose-shaped, but the migration is not a one-file change —
  every model call must become async. Steps are in the README.

## 2. Concurrency protection is a process lock

Bookings expand into 15-minute buckets written inside `withLock()`, and `BookingSlot.insertMany`
enforces uniqueness before writing. Two simultaneous requests for one seat produce exactly one
booking (tested).

- **Risk:** multiple API instances would not share the lock.
- **Upgrade:** unique index on `{ resourceId, bucketStart }` inside a Mongo transaction, plus a
  `{ userId, resourceType, bucketStart }` index for the per-user overlap rule.

## 3. Check-in has no presence proof

Check-in is a button available from the start time until the end. A member can check in remotely.

- **Why:** QR scanning needs a staff scanner UI and a signed token; out of scope for this pass.
- **Upgrade:** signed check-in token/QR displayed in the booking, scanned by staff, plus optional
  geofence.

## 4. No realtime transport

Socket.io is optional in the blueprint. The map refreshes on focus and via a button.

## 4b. The PWA caches the shell, not your data

The service worker serves cached static assets offline and always hits the network for `/api`.
Offline booking and background sync are not implemented.

## 5. Rooms are modelled but not exposed in the student UI

`resourceType: "room"`, capacity and attendees are enforced by the engine and the `Room` model
exists, but there is no room editor or room picker screen.

## 6. Map editor is capped at the MVP feature set

Grid resize, seat add/erase, block, zone paint, walls, tables, doors, bulk rows, single-PUT save.
No drag-and-drop, undo/redo, layout history or background floor-plan images.

## 7. Client time picker assumes the browser is in the library timezone

The server interprets dates/times in the library's IANA timezone, but the browser builds the ISO
instant using its own timezone. For a member sitting in the library (the normal case) this matches.
A member in another timezone would see the window shifted.

- **Upgrade:** send `date` + `HH:MM` and let the server resolve the instant in the library timezone.

## 8. Screenshots and demo recording are not in the repo

`docs/screenshots/` has instructions only. Capture them before submission.

## 9. Client tests are missing

34 backend tests cover the rules, API contracts and the concurrency race. The React UI is verified by
a production build and manual QA; there are no component tests yet.

## 10. Demo mode still exists in development

`npm run dev` seeds a demo library and accounts. In production seeding is off unless
`SEED_DEMO=true`, and the server refuses to boot with default secrets or the default invite code.
