# Decision log

Every non-obvious call, the alternatives considered, and why this one won. Newest last.

| # | Decision | Alternatives considered | Why this one |
| --- | --- | --- | --- |
| D1 | `Seat.x` / `Seat.y` is the only source of seat position; `Floor.layout` holds walls, tables, doors only | Store seats in the layout matrix as well | Two writers drift. One writer means the student map and editor can never disagree, and layout saves can match seats by label. |
| D2 | 15-minute bucket rows + a serialized critical section | Naive overlap query only; 30-minute aligned starts | A naive `findOne` overlap check races. 30-minute alignment is a UX restriction. Buckets make partial overlaps structurally impossible, and the test suite proves it. |
| D3 | MongoDB Atlas is the primary store; the JSON adapter stays for offline/CI, chosen by `DATA_STORE` | JSON-only; `mongodb-memory-server` in tests | Atlas was available and is the deployment target. Keeping the JSON adapter means no database is needed for a fresh clone or CI, and both backends share `db/schema.js` + `db/filters.js` so the tests exercise the real query semantics. |
| D4 | Grid (CSS grid) map editor | `react-konva` canvas; drag-and-drop | A working grid editor is shippable and testable; canvas is a visual upgrade that does not change the data model. |
| D5 | In-process `setInterval` sweep instead of `node-cron` | node-cron | Same semantics for one process, one fewer dependency, and the sweep is a pure function (`runAutoRelease(now)`) that tests can call directly. |
| D6 | In-app toasts instead of email notifications | Nodemailer | SMTP credentials and deliverability are outside the assessment's scope; the roadmap lists reminders. |
| D7 | `withLock()` is a process-wide promise chain | Per-resource lock map; optimistic retry loop | One lock is simple and fast enough at this scale. On Mongo it is a no-op passthrough: the unique index on `{ resourceId, bucketStart }` is the actual guard, so a second instance is safe without a distributed lock. |
| D8 | Staff accounts require an invite code | Open role selection at registration | Prevents a student from self-promoting to librarian in a demo. The code is configurable through `LIBRARIAN_INVITE_CODE`. |
| D9 | Exam mode overrides durations and daily caps but not approval requirements | Override every zone rule | Durations and caps are fairness controls that should tighten library-wide. Approval is an access policy that should not silently disappear. |
| D10 | Suspension is derived from active strikes, not a mutable counter | Increment `strikeCount`, reset manually | Storing `{ reason, issuedAt }` lets strikes decay by age and keeps `suspendedUntil` a computed value the client can never set. |
| D11 | Seat labels are unique per floor and validated on layout save | Per-zone numbering | A student sees one map; `A-01` must mean exactly one seat. The layout test caught the seed generating duplicates. |
| D12 | Windows-safe atomic writes (retry + direct-write fallback) | Plain `writeFileSync`; database | Plain writes can be read half-written; a fixed temp file plus `renameSync` hit `EPERM` under antivirus scanning. |
| D13 | Bookings are restricted to a single UTC day | Support midnight crossing | Same-day keeps open-hours and daily-cap math unambiguous. The limitation is documented with the upgrade path. |
| D14 | Every model call is `async`, even on the JSON backend | Keep sync models and add a parallel async layer | Two code paths would drift. `await` on a plain value is free, so one async service layer serves both backends — that is what made the Mongo migration possible without touching controllers. |
| D15 | Documents keep string `_id`s (24 hex) and ISO-8601 date strings | ObjectId and BSON `Date` | Identical documents in both backends: no `String(id)` juggling at the edges, `_id` comparisons in services keep working, and ISO strings sort chronologically so overlap checks stay correct. |
| D16 | Standard (non-SRV) Atlas connection string in `.env` | `mongodb+srv://` | This network refuses Node's DNS SRV queries (`querySrv ECONNREFUSED`) even though the shard hosts are reachable. Listing the three hosts explicitly needs no SRV lookup. |
| D17 | Login page is student-only: class + roll number + name (superseded by D18) | Email + password tabs for students and staff | The product request was a lab-simple sign-in with three details everyone already knows. Kept the JWT flow, rate limiting and approval checks unchanged. It was superseded once a reviewer pointed out that no secret was involved. |
| D18 | Students sign in with class + roll number + name **+ a 4-digit PIN** | Roster-only login; password per student | Roster-only meant a classmate's details were enough. A PIN is the smallest addition that makes sign-in secret-based while staying lab-friendly: the librarian issues or resets it, it is bcrypt-hashed, and the existing rate limiter covers guessing. The email + password path is untouched for staff. |

## Explicitly deferred

Waitlist, Socket.io realtime map, group-room attendees UI, room editor, QR check-in, email
reminders, layout history/undo, multi-library tenancy, MongoDB transactions for the create/extend
pair. See [limitations.md](limitations.md) and the roadmap in the README.
