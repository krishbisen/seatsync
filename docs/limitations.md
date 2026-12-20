# Known limitations

A deliberate list: current behaviour, why, and the upgrade path. Items fixed in this pass are
recorded in the commit history, not here.

## 1. Persistence runs on MongoDB Atlas, with a JSON fallback

`DATA_STORE=mongo` (the default when `MONGO_URI` is set) uses MongoDB through Mongoose. `DATA_STORE=json`
keeps documents in `server/data/*.json` for offline work and CI. Both go through
`server/src/db/store.js` and share the query filters and unique constraints in `db/schema.js`.

- **Why:** the deployment target is Atlas M0; the JSON store keeps the app usable without a database.
- **Risk:** the JSON adapter assumes one Node process and is not meant for production.
- **Mitigation:** CI runs the same tests on the JSON backend, and the Mongo path is verified by seeding
  and booking against the live cluster (including a direct duplicate-insert probe that returns E11000).

## 2. Cross-instance safety comes from unique indexes, not a transaction

Bookings expand into 15-minute buckets. `bookingSlots` has a **unique index on
`{ resourceId, bucketStart }`**, so `insertMany` fails with `E11000` when two requests race and the
loser's booking row is rolled back to `cancelled`.

- **What is still per-process:** the friendly pre-checks (daily cap, per-user overlap) and
  `withLock()` only serialise within one instance. Mongo removes no-op locking, so two instances rely
  on the index plus the conditional status update in `autoRelease`.
- **Upgrade:** wrap create/extend in a MongoDB transaction on the replica set (Atlas supports it) and
  add a unique `{ userId, resourceType, bucketStart }` collection for the per-user rule.

## 3. Check-in has no presence proof

Check-in is a button that works inside a 10-minute window either side of the start
(`checkInWindowMins`). A member can still check in from outside the building.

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

## 8. Screenshots

`docs/screenshots/` holds six captures from the current build (librarian sign-in, student home,
librarian dashboard, map editor, members, reports), all linked from the README. Captures are only kept
if they match the shipped UI — the earlier seat-map and booking-modal stills showed the old 24-hour
time pills and were removed rather than left in place.

There is no committed screen recording: the demonstration video is kept out of the repository to avoid
bloating it, and is produced separately for the submission.

## 9. Client tests are missing

52 backend tests cover the rules, API contracts and the concurrency race. The React UI is verified by
a production build and manual QA; there are no component tests yet.

## 10. Demo mode still exists in development

`npm run dev` seeds a demo library and accounts. In production seeding is off unless
`SEED_DEMO=true`, and the server refuses to boot with default secrets or the default invite code.

## 11. Student sign-in is roster + PIN

The login page asks for class, roll number, full name and a **4-digit PIN** issued by the library. The
roster fields identify the account; the PIN is the secret, hashed with bcrypt like a password.

- **Residual risk:** a 4-digit PIN is brute-forceable in theory. The auth rate limiter (20 attempts per
  15 minutes per IP) and the fact that the attacker also needs the exact roll number, class and name
  make that impractical for a campus demo. Students can also share their PIN.
- **No account enumeration:** every failed student sign-in returns the same `401` message
  ("Those sign-in details are not correct…"), whether the roll number does not exist, the name is wrong,
  the account has no PIN yet, or the PIN is wrong. A wrong PIN and an unknown roll number are
  indistinguishable, so the endpoint cannot be used to confirm roster entries.
- **Librarian control:** **Members → Set/Reset PIN** issues a new PIN (shown once) and writes an audit
  entry. An account with no PIN simply fails sign-in with the same generic message until the librarian
  issues one.
- **Upgrade:** longer PIN or an emailed OTP; both fit the same `pinHash` slot.

## 12. Remaining dependency advisories are dev-tooling only

`npm audit` reports 0 critical, 1 high and 24 moderate after the upgrade pass (Capacitor 7.6.11,
Vite 8, React Router 7, Zod 4). Every remaining item is in build or test tooling:

- `tar` (high) is pulled in by `@capacitor/cli`; it is used when the CLI reads/writes archives during an
  Android build and never ships to users.
- the moderates are `jest`, `nodemon`, `eslint` and their transitive helpers.

Runtime dependencies are clean, and none of the advisories affect the API or the APK.

- **Upgrade path:** `npm audit fix --force` will move Jest/ESLint to their next majors; do it on a
  branch and re-run the suite, because those majors change config formats. For `tar`, add an
  `overrides` entry once Capacitor's CLI allows tar 8.
