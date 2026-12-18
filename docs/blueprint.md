# SeatSync blueprint → implementation map

The project follows the v1.1 blueprint (72-hour scope). This page records what was implemented, what
was re-scoped, and where each requirement lives. It is not a copy of the source document.

## Scope kept

| Blueprint area | Implementation |
| --- | --- |
| Authentication and roles | `services/authService.js`, `middleware/auth.js`, `middleware/role.js`, `pages/auth/*` |
| Configurable zones | `layoutService.js`, `models/Zone.js`, `pages/admin/Zones.jsx` |
| Grid map editor | `saveLayout()` in `layoutService.js`, `pages/admin/MapEditorPage.jsx`, `components/map/SeatGrid.jsx` |
| Booking engine with rules | `services/bookingService.js` (single source of rule precedence) |
| Auto-release | `jobs/autoRelease.js`, `services/strikeService.js` |
| Tests | `server/tests/{bookingService,api,concurrency}.test.js` — 27 cases |
| Documentation | `README.md`, `docs/api.md`, `docs/limitations.md`, `docs/ai-usage.md`, `docs/decisions.md` |
| Deployment readiness | env examples, CORS allow-list, `/api/health`, Render/Vercel notes |

## Core design invariants

1. **Library as data:** `Library → Floor → Zone → Seat`, never hardcoded layout.
2. **Single source of seat position:** `Seat.x/y`; `Floor.layout` is structural only.
3. **Rule precedence in one place:** library defaults → zone rules → exam mode.
4. **Server decides:** the client may hint at limits but never enforces them.
5. **Range-safe concurrency:** 15-minute buckets, not aligned-slot keys.

## Zone presets in the seed

| Zone | Type | Rules |
| --- | --- | --- |
| Reading Hall A | `reading_hall` | 30–240 min, no approval |
| Silent Zone | `silent_zone` | 30–180 min, no approval |
| Computer Lab | `computer_lab` | 30–120 min, no approval |
| Incubation Center | `incubation` | 60–240 min, approval required |

## Re-scoped for this build

| Blueprint item | This build | Why |
| --- | --- | --- |
| MongoDB Atlas | JSON store with a Mongoose-shaped layer | No MongoDB in the environment; migration path documented |
| Mongo transaction for buckets | Serialized process lock | No replica set available; behaviour and tests preserved |
| Socket.io live updates | Focus refresh + manual refresh | Optional in the blueprint; keeps the build narrow |
| Room booking UI | Engine support only | Seats are the graded flow |
| Approval flow | Engine support only (`AccessRequest`) | Preset zone exists; UI is roadmap |
| Screenshots / demo GIF | Placeholder folder | To be captured from the running app |

## Deliberately out of scope (roadmap)

Canteen occupancy, canvas map, ML forecasting, multi-library tenancy, PWA, Docker, sensors, payments.
