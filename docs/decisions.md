# Decision log

Every non-obvious call, the alternatives considered, and why this one won. Newest last.

| # | Decision | Alternatives considered | Why this one |
| --- | --- | --- | --- |
| D1 | `Seat.x` / `Seat.y` is the only source of seat position; `Floor.layout` holds walls, tables, doors only | Store seats in the layout matrix as well | Two writers drift. One writer means the student map and editor can never disagree, and layout saves can match seats by label. |
| D2 | 15-minute bucket rows + a serialized critical section | Naive overlap query only; 30-minute aligned starts | A naive `findOne` overlap check races. 30-minute alignment is a UX restriction. Buckets make partial overlaps structurally impossible, and the test suite proves it. |
| D3 | JSON document store behind a Mongoose-shaped repository layer | Install MongoDB locally; run mongodb-memory-server | MongoDB is not available in this environment and `mongodb-memory-server` would download binaries on first test run. The repository layer keeps the migration to a module swap. |
| D4 | Grid (CSS grid) map editor | `react-konva` canvas; drag-and-drop | A working grid editor is shippable and testable; canvas is a visual upgrade that does not change the data model. |
| D5 | In-process `setInterval` sweep instead of `node-cron` | node-cron | Same semantics for one process, one fewer dependency, and the sweep is a pure function (`runAutoRelease(now)`) that tests can call directly. |
| D6 | In-app toasts instead of email notifications | Nodemailer | SMTP credentials and deliverability are outside the assessment's scope; the roadmap lists reminders. |
| D7 | `withLock()` is a process-wide promise chain | Per-resource lock map; optimistic retry loop | One lock is simple and fast enough at this scale. A per-resource map is the natural next step if throughput matters. |
| D8 | Staff accounts require an invite code | Open role selection at registration | Prevents a student from self-promoting to librarian in a demo. The code is configurable through `LIBRARIAN_INVITE_CODE`. |
| D9 | Exam mode overrides durations and daily caps but not approval requirements | Override every zone rule | Durations and caps are fairness controls that should tighten library-wide. Approval is an access policy that should not silently disappear. |
| D10 | Suspension is derived from active strikes, not a mutable counter | Increment `strikeCount`, reset manually | Storing `{ reason, issuedAt }` lets strikes decay by age and keeps `suspendedUntil` a computed value the client can never set. |
| D11 | Seat labels are unique per floor and validated on layout save | Per-zone numbering | A student sees one map; `A-01` must mean exactly one seat. The layout test caught the seed generating duplicates. |
| D12 | Windows-safe atomic writes (retry + direct-write fallback) | Plain `writeFileSync`; database | Plain writes can be read half-written; a fixed temp file plus `renameSync` hit `EPERM` under antivirus scanning. |
| D13 | Bookings are restricted to a single UTC day | Support midnight crossing | Same-day keeps open-hours and daily-cap math unambiguous. The limitation is documented with the upgrade path. |

## Explicitly deferred

Approvals UI, waitlist, Socket.io, group-room attendees UI, room editor, QR check-in, email
reminders, layout history/undo, multi-library tenancy, MongoDB Atlas deployment. See
[limitations.md](limitations.md) and the roadmap in the README.
