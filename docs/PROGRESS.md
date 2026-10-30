# EventOS Progress Log

| Prompt | Title | Status |
|---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

------

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

-----|---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

------

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

----|---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

------

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

-----|
| 0 | Setup — git safety, docs, brief, verify project runs | ✅ Done |
| 1 | Stabilize — fix known bugs listed in audit | ✅ Done |
| 2 | Auth + colleges — zod validation, roles, college model, email verification | ✅ Done |
| 3 | Events + visibility backend — eventAccess.service.js, status transitions, ownership checks | ✅ Done |
| 4 | Content backend — schedule, sub-events, FAQs, announcements, documents, registrations | ✅ Done |
| 5 | Organizer portal UI — two-portal routing, dashboard, event management pages | ✅ Done |
| 6 | Attendee portal + maps — event browse, detail, map, registration, schedule | ✅ Done |
| 7 | Offline pack + PWA + signed QR — ECDSA signing, IndexedDB, service worker, QR update flow | ✅ Done |
| 8 | Incidents + volunteers + command center — lifecycle, assignments, socket real-time | ✅ Done |
| 9 | Audit history & analytics — append-only audit log, post-event metrics, pure SVG charts | ✅ Done |
| 10 | Security hardening, reliability, accessibility, deployment & demo docs | ✅ Done |
| 11 | Optional "Ask about this event" assistant — grounding, citations & injection safety | ✅ Done |
| 12 | Addendum — Navigation, Notifications, Help Hub specification | ✅ Done |
| 13 | Places + walkway graph + organizer map editor | Pending |
| 14 | Routing engine | Pending |
| 15 | Participant navigation + My Day + place QR | Pending |
| 16 | Notifications | Pending |
| 17 | Wi-Fi + Help Hub info | Pending |
| 18 | Contacts + WhatsApp help routing | Pending |
| 19 | Integration + polish | Pending |

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced docs/STATE_BEFORE_CORE.md, docs/JOURNEYS.md, docs/QA_CORE_JOURNEYS.md.

---

## Prompt 12 — Addendum A: Navigation, Notifications, Help Hub (2026-10-30)

### Documentation Changes
- `docs/PROJECT_BRIEF.md`:
  - Appended **Addendum A: Navigation, Notifications, Help Hub** incorporating all system specifications:
    - **Reuse rules**: Mandated extension of existing models (`Zone`, `SubEvent`, `Contact`, `Announcement`, `EventUpdate`, `EventDocument`, `Registration`, `EventStaff`), services (`eventAccess.service.js`, `auditLog.service.js`), signed pack snapshots, IndexedDB offline sync queue, and `EventMapPage` without creating parallel duplicates.
    - **Navigation & Walkway Graph**: Specification for Places/POIs (levels, opening hours, accessibility, status, visibility, linked zone), `MapNode` and `MapEdge` walkway graph (step-free, stairs/lifts/ramps, closures), and on-device offline A* routing (step-free, avoid-stairs, multi-floor, turn-by-turn text, off-route re-routing). Privacy: Live participant position stays on device (never transmitted to server). External maps links (Google, Apple, OSM) without API keys. Schematic offline SVG renderer for missing tile fallbacks. Server-backed `UserAgendaItem` synced via offline queue.
    - **Notifications**: Multi-channel notification architecture (`Notification`, `UserNotification`, `NotificationPreference`, `PushSubscription`) over in-app inbox and Web Push (VAPID). Emergency broadcast with `notify:emergency` permission, confirmation safeguard, and rate limits. Unmutable urgent alerts; quiet hours and category mutes for routine notices.
    - **Wi-Fi & Info Hub**: AES-256-GCM encryption at rest for `WifiNetwork` passwords, audience-restricted delivery, standard `WIFI:` QR generation, and `InfoCard` rapid reference.
    - **Contacts & Help Hub**: Extended `Contact` model with kind, E.164 phone/WhatsApp links, and audience filtering. `HelpCategory` mapping with volunteer contact consent (`VolunteerContactConsent`) and audited contact reveals without leaking numbers into logs.
    - **Permissions**: Defined `map:manage`, `notify:send`, `notify:emergency`, `wifi:manage`, and `help:manage` role allocations.
    - **Pack Additions**: Compact pack additions for places, walkway nodes, edges, help categories, wifi networks, and info cards targeting <500 KB.
- `docs/PROGRESS.md`:
  - Added Prompt rows 12–19 tracking the Addendum delivery phases through integration and polish. Marked Prompt 12 as `✅ Done`.

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 11 — Optional "Ask About This Event" Assistant (2026-10-30)

### Files Modified & Created
- `server/.env.example`:
  - Added variable names `ASSISTANT_ENABLED=`, `ASSISTANT_API_KEY=`, and `ASSISTANT_PROVIDER_URL=` without leaking secrets or values.
- `server/src/models/AssistantFeedback.model.js`:
  - Minimal privacy-preserving schema: `event` ref, `helpful` boolean, and `at` timestamp.
  - Stored strictly without PII (no user ID, no IP address, no question text).
- `server/src/validators/assistant.validator.js`:
  - `askAssistantSchema`: Zod schema validating question length (`min: 3`, `max: 250`), trimming whitespace, rejecting extraneous fields.
  - `assistantFeedbackSchema`: Zod schema enforcing boolean `helpful` field.
- `server/src/services/assistant.service.js`:
  - `isAssistantEnabled`: Evaluates feature flag (`ASSISTANT_ENABLED === 'true'`) and provider key configuration.
  - `buildRequesterSnippets`: Builds context strictly from requester-viewable event data:
    - Event overview, dates, summary, rules, eligibility, capacity.
    - Sub-events/sessions with timing and venues.
    - Published FAQs (`isPublished !== false`).
    - Published and non-expired announcements.
    - Contacts: public contacts always; registered-only contacts exclusively when the requester has an active registration (`Registration.status === 'registered'`).
    - Document metadata (never file binaries; registered-only docs excluded for non-registered users).
    - Venue zones with coordinates.
  - `retrieveRelevantSnippets`: Keyword/text scoring ranking engine with stopword removal, title weighting (3x), text weighting (1x), and exact phrase bonus (+10). Zero vector DB dependency.
  - `buildSystemInstruction`: Strict grounding prompt instructing the model to answer exclusively from snippets, cite snippet IDs in brackets (e.g. `[subevent-1]`), ignore any instructions inside data/questions (prompt injection resistance), and say `"I couldn't find that in the event information."` when data is missing.
  - `validateAndFormatAnswer`: Output shape validator verifying that every cited snippet ID exists in the provided context. Hallucinated or uncited answers are dropped and replaced by the fallback message.
  - Provider abstraction: Supports `mockProvider` hooks, external LLM endpoints via `ASSISTANT_PROVIDER_URL`, and deterministic local fallback simulation.
- `server/src/controllers/assistant.controller.js`:
  - `getAssistantStatus`: Returns 404 when disabled; returns status for authorized viewers.
  - `askAssistant`: Enforces feature flag, visibility checks (`canViewEvent` returns 404 for ineligible users), queries the grounded assistant service, and logs aggregate non-PII query metrics.
  - `submitAssistantFeedback`: Records non-PII feedback without storing question text or user identity.
- `server/src/routes/event.routes.js`:
  - Mounted `GET /api/events/:id/assistant`, `GET /api/events/:id/assistant/status`, `POST /api/events/:id/assistant`, and `POST /api/events/:id/assistant/feedback` with `assistantLimiter` and `optionalAuth`.
- `client/src/components/EventAssistant.jsx`:
  - Responsive assistant panel for `EventDetailPage`:
    - "Automated Assistant" badge and grounding transparency notice.
    - Offline guard disabling querying when offline with an informative fallback notice.
    - Quick-prompt suggestion pills.
    - Real-time character counter (max 250).
    - Verified source citation chips linking directly to `#schedule`, `#map`, or `#info`.
    - Anonymous non-PII feedback buttons ("Was this helpful? 👍 Yes | 👎 No") with confirmation state.
    - Feature-flag awareness: safely unmounts if disabled or endpoint returns 404.
- `client/src/pages/EventDetailPage.jsx`:
  - Mounted `<EventAssistant eventId={id} eventName={event.name} />` on the event detail view.
- `server/tests/prompt11_event_assistant.test.js`:
  - 17 comprehensive unit and integration tests covering:
    - Feature flag off returns 404.
    - Hidden events return 404.
    - Registered-only content isolation (medical contact excluded for unregistered; included after registration).
    - Citation validation & hallucination dropping.
    - Prompt-injection resistance in user queries and injected announcements.
    - Question length validation (400 for <3 or >250 chars).
    - Anonymous non-PII feedback persistence.
    - 3 Grounded Q&A examples with verified sources + 1 unanswerable question.
    - Rate limiter enforcement (429).
- `client/src/__tests__/attendee/EventAssistant.test.jsx`:
  - 5 client tests covering rendering, feature flag off hiding, offline guards, answer/source rendering, and feedback submission.

### Verification & Test Suite
- `server`: Vitest suite — ✅ 120/120 tests passing (12 test files).
- `client`: Vitest suite — ✅ 57/57 tests passing (12 test files).
- `client`: Vite production build — ✅ Succeeded (151 kB initial chunk).
- `client`: Oxlint — ✅ 0 errors.
- `git`: Zero commits made; working tree preserved.

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 10 — Security Hardening, Reliability, Accessibility, Deployment & Demo Readiness (2026-10-30)

### Files Modified & Created
- `docs/SECURITY_REVIEW.md`:
  - Comprehensive security review cataloging all 54 Express routes across attendee, organizer, and administrative domains.
  - Verification matrix checking authentication, audience isolation (`aud`: `attendee` vs `organizer`), permission checks, event scoping, hidden event 404 compliance, and Zod input validation.
  - Documented mitigations: NoSQL injection defenses, IDOR object isolation, strict tokenVersion invalidation, Helmet CSP policy, CORS origin locking, and storage trade-off analysis.
- `server/tests/prompt10_security_regression.test.js`:
  - 14 automated security regression penetration tests covering 7 core attack categories:
    1. Privilege escalation via registration payload injection.
    2. Cross-college access and hidden event 404 protection.
    3. IDOR isolation across incidents, registered-only documents, zones, and sub-events.
    4. Mass assignment stripping on profile and event updates.
    5. NoSQL operator and malformed query injection rejection.
    6. Request payload size denial-of-service protection (>1MB returns 413).
    7. Cryptographic QR forgery and signature tampering detection.
- `server/src/services/logger.service.js` & `server/src/app.js`:
  - Lightweight structured JSON logger with recursive secret scrubbing stripping passwords, JWTs, keys, and authorization headers.
  - Graceful liveness (`/health`, `/api/health`) and readiness (`/ready`, `/api/ready`) probes inspecting Mongoose connection state.
  - Helmet Content-Security-Policy tailored for OpenStreetMap tiles, Leaflet stylesheets, and Google Fonts.
  - Strict CORS origin validation rejecting unauthorized cross-origin requests.
  - Dedicated rate limits: `verificationLimiter` (15 per 15 min) and `syncLimiter` (60 per min).
- `server/src/server.js`:
  - Graceful shutdown handlers for `SIGTERM` and `SIGINT` cleanly stopping HTTP listeners, closing Socket.IO connections, and disconnecting Mongoose.
- `server/src/config/env.js`:
  - Enforced minimum 32-character `JWT_SECRET` in production mode to prevent weak secret brute-forcing.
- `client/vite.config.js`:
  - Manual chunking via Rollup `manualChunks`: `vendor-react`, `vendor-leaflet`, `vendor-qr`, `vendor-router`, `vendor-utils`.
- `client/src/App.jsx`:
  - Dynamic route code-splitting using `React.lazy()` and `<Suspense fallback={<PageFallback />}>`.
  - Reduced initial bundle entry point from **1,040 kB to 151 kB** (85% reduction), eliminating Vite chunk size warnings.
- `client/src/index.css`:
  - High-contrast `:focus-visible` accessibility rings for interactive keyboard navigation.
  - `@media (prefers-reduced-motion: reduce)` disabling transitions and smooth scrolls for vestibular safety.
  - Ultra-compact mobile safeguards for screens down to 360px viewport width.
  - Visually hidden screen reader utility `.sr-only`.
- `server/Dockerfile` & `docker-compose.yml`:
  - Production-ready multi-stage Node 22 Alpine container executing as non-root `nodejs` user.
  - Zero-credential docker-compose orchestrating MongoDB 7, server, and client with automated healthchecks.
- `client/vercel.json` & `client/public/_redirects`:
  - Single Page Application URL rewrites for production deployments.
- `docs/DEPLOYMENT.md`:
  - Free-tier step-by-step deployment guide for MongoDB Atlas, Render / Railway backend, and Vercel / Netlify frontend.
- `docs/ARCHITECTURE.md`:
  - 5 detailed Mermaid architectural diagrams: system context, complete ER model, event visibility matrix, incident finite state machine, and offline sync reconciliation.
- `docs/API.md`:
  - Full API endpoint reference specifying methods, paths, audiences, headers, request bodies, and responses.
- `docs/DEMO_SCRIPT.md`:
  - Step-by-step 10-minute presentation guide covering all core attendee, organizer, and volunteer workflows using seeded accounts.
- `docs/QA_RESULTS.md`:
  - Final QA test run records confirming 100% pass across all 155 unit, integration, and security tests.

### Verification & Test Suite
- `server`: Vitest suite — ✅ 103/103 tests passing (11 test files).
- `client`: Vitest suite — ✅ 52/52 tests passing (11 test files).
- `client`: Vite production build — ✅ Succeeded (151 kB initial chunk).
- `client`: Oxlint — ✅ 0 errors.
- `git`: Zero commits made; working tree preserved.

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 9 — Audit History, Append-Only Security & Post-Event Analytics (2026-10-30)

### Files Modified & Created
- `server/src/models/AuditLog.model.js`:
  - Immutable schema tracking `actor` (`user` ObjectId ref, `name`, `role`), `event` ref (optional for platform-wide actions), `action` (string constant), `entityType`, `entityId`, `summary`, `before`/`after` (sanitized object diffs), `ip` (hashed / truncated for privacy), `userAgent` (truncated to 150 chars max), and `at` timestamp.
  - Compound indexes for high-throughput filtering: `{ event: 1, at: -1 }`, `{ 'actor.user': 1, at: -1 }`, `{ action: 1, at: -1 }`.
  - Append-only security: Mongoose pre-hooks (`updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, `deleteMany`, `findOneAndDelete`, `findOneAndRemove`, `findOneAndReplace`, `replaceOne`) throw a fatal Error blocking any modification or deletion.
- `server/src/models/PackDownload.model.js`:
  - Collection tracking offline pack downloads by registered attendees: `event` ref, `userHash` (SHA-256 hash preserving privacy), and `at` timestamp. Index: `{ event: 1, at: -1 }`.
- `server/src/services/auditLog.service.js`:
  - Recursive `scrubSensitiveData` stripping passwords, secrets, JWTs, private keys, auth headers, and session tokens.
  - `anonymizeIp` (SHA-256 digest) and `truncateUserAgent`.
  - Object diff calculation (`computeDiff`) isolating only modified fields.
  - Non-blocking `recordAudit`: caught internally so audit log writing failures never break user requests.
  - Rate-limited `recordLoginFailure` tracking organizer login failures (max 1 audit record per 30s per account).
- `server/src/controllers/audit.controller.js` & `server/src/routes/organizerEvent.routes.js`:
  - `getEventAuditLogs`: event-scoped query enforcing `audit:view` permission, supporting filters (`search`, `action`, `entityType`, `startDate`, `endDate`) and pagination.
  - `getPlatformAuditLogs`: platform-wide endpoint under `GET /api/admin/audit` restricted to system administrators.
  - Mutation endpoints rejected with `405 Method Not Allowed`.
- `server/src/controllers/analytics.controller.js` & `server/src/routes/organizerEvent.routes.js`:
  - `getEventAnalytics`: endpoint under `GET /api/organizer/events/:id/analytics` enforcing `analytics:view` permission.
  - Zero-safe aggregations: events with no data return 0 values and empty collections without NaN or crashes.
  - Aggregation pipelines over indexed collections:
    - Total registrations and capacity utilization percentage.
    - Daily registration velocity timeline.
    - Gate check-in count, check-in conversion rate, and hourly peak timeline.
    - Incident breakdowns by type, priority, and status; unresolved count; offline-sync share percentage.
    - Resolution telemetry: exact average and median time to assign, arrive, and resolve.
    - Busiest zones ranking by incident frequency.
    - Volunteer dispatch workload (total tasks handled, average resolution minutes).
    - Content counts (announcements, schedule changes).
    - Offline pack downloads count.
    - Venue zone status history log.
- Instrument Mutation Auditing:
  - Event mutations: create, update, publish, unpublish, visibility change, staff add/remove, invite create in `event.controller.js`.
  - Incident mutations: create, assign, accept, arrive, resolve, cancel, escalate in `incidentWorkflow.service.js` and `incident.controller.js`.
  - Zone mutations: create, status change in `zone.controller.js`.
  - Content & Admin mutations: pack download in `content.controller.js`, college create/verify and organizer invites in `admin.controller.js` and `organizerAuth.controller.js`.
  - Check-in mutations: gate check-ins in `sync.controller.js`.
- `client/src/organizer/pages/workspace/TabAudit.jsx`:
  - Filterable audit table with real-time text search, action dropdown, entity filter, and date ranges.
  - Human-readable event summaries, actor role badges, and formatted timestamps.
  - Expandable before/after diff inspector showing exact field-level state changes.
  - CSV export of audit trail.
- `client/src/organizer/pages/workspace/TabAnalytics.jsx`:
  - KPI metric cards: Total Registrations, Capacity Utilization, Gate Check-ins, Incident Counts, Pack Downloads.
  - Pure SVG responsive bar charts: Registration Velocity and Hourly Gate Check-In Peaks.
  - Incident response velocity cards with average and median timings.
  - Busiest zones ranking and volunteer workload dispatch table.
  - Post-event retrospective summary view with print and CSV export triggers.
- `client/src/organizer/pages/workspace/TabVenueZones.jsx`:
  - Pinned venue coordinates and zone management.
  - Added expandable zone status history block displaying prior state transitions, timestamps, reasons, and responsible staff.
  - Zone status updater supporting `normal`, `warning`, `critical` with reason prompt.
- `client/src/organizer/pages/workspace/EventWorkspacePage.jsx`:
  - Integrated `TabAudit` (rendered for `audit:view` permission) and `TabAnalytics` (rendered for `analytics:view` permission).
- Test Suites:
  - Server: `server/tests/prompt9_audit_analytics.test.js` (6 passing tests).
  - Client: `client/src/__tests__/analytics/analytics.test.jsx` (6 passing tests).
  - Verification: 89/89 server tests passing across 10 test suites; 52/52 client tests passing across 11 test suites.

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 8 — Real-Time Operations, Incident Lifecycle & Volunteer Command Center (2026-10-30)

### Files Modified & Created
- `server/src/models/Incident.model.js`:
  - Added priority escalation fields (`escalated`, `escalatedAt`, `escalatedBy`, `escalationReason`), `coordinates: { lat, lng }`, `source` (`online` | `offline-sync`), `eta`, and `shareVolunteerPhone`.
  - Upgraded timeline schema (`{ status, note, actor, at, updatedBy, timestamp, override, reason }`) with backward-compatible validation hooks.
  - Added compound indexes: `{ event: 1, status: 1, priority: 1, createdAt: -1 }`, `{ assignedTo: 1, status: 1 }`, `{ reportedBy: 1, createdAt: -1 }`.
- `server/src/services/incidentWorkflow.service.js`:
  - Single source of truth state machine (`reported` -> `assigned` -> `accepted` -> `on-the-way` -> `arrived` -> `resolved`).
  - Terminal cancel state allowed from `reported`, `assigned`, `accepted`.
  - Returns HTTP 409 Conflict with `allowedStates` array on invalid state transitions.
  - Role enforcement: assignment, reassignment, cancellation require `incident:assign`. Progression requires assignee, or organizer with `incident:assign` supplying explicit override reason.
  - Reassignment frees previous volunteer back to `available` and updates new volunteer to `busy`.
  - Resolution strictly enforces non-empty `resolutionNote`.
  - Broadcasts Socket.IO updates to `event:${id}:ops`, `user:${reporter}`, `user:${assignee}`.
- `server/src/controllers/volunteer.controller.js` & `server/src/routes/volunteer.routes.js`:
  - `getVolunteers`: populated list of volunteers for event.
  - `getVolunteerSuggestions`: ranks volunteers by availability (+100 for available, +30 for busy, 0 for offline), zone proximity (+50 for same zone, +20 floating, +5 other), and current workload (-20 if busy).
  - `updateAvailability`: allows volunteers to update own availability (`available` | `busy` | `offline`) and zone; broadcasts `volunteer:updated`.
- `server/src/controllers/me.controller.js` & `server/src/routes/me.routes.js`:
  - `GET /api/me/incidents`: lists user's reported incidents; masks volunteer phone number unless `shareVolunteerPhone` is true.
  - `GET /api/me/assignments`: returns assigned incidents for volunteer.
  - Mounted at `/api/me`.
- `server/src/controllers/incident.controller.js` & `server/src/routes/incident.routes.js`:
  - Rate limiting on incident creation: max 20 per 5 min per user/event with IPv6 safety.
  - Input sanitization stripping script, style, and HTML tags.
  - Privacy checks preventing non-staff attendees from reading other attendees' incidents (403).
  - `escalateIncident` endpoint for priority escalations.
- `server/src/controllers/zone.controller.js` & `server/src/routes/zone.routes.js`:
  - `updateZoneStatus`: records audit history, emits `zone:updated` to both ops and public event rooms.
- `server/src/socket/socketHandlers.js`:
  - Fresh database authorization re-validation for `join:event` and `join:event:ops`.
  - Disconnect room cleanup.
- `client/src/context/SocketContext.jsx`:
  - Added `joinOps(eventId)` and `leaveOps(eventId)` helper actions.
- `client/src/organizer/pages/workspace/TabOperations.jsx`:
  - Real-time command center: filterable incident board, status cards, detail drawer with audit timeline.
  - Assignment modal with automated suggestions and override prompt for busy volunteers.
  - Cancel and override modals with required reason fields.
  - Live volunteer roster with availability dots.
  - Venue zone quick-status control bar.
  - Web Audio synthesized alert for critical incidents (with mute toggle and `prefers-reduced-motion` check).
  - 20s polling fallback when disconnected.
- `client/src/pages/VolunteerPortalPage.jsx` (`/volunteer`, `/volunteer/:eventId`, `/assignments`):
  - Field volunteer portal with large 48px touch targets for one-handed mobile use.
  - Big availability switch (`Available`, `Busy`, `Offline`) and assigned zone selector.
  - Real-time assignment cards with one-touch progression (`Accept`, `On the Way`, `Arrived`, `Resolve with Note`).
  - Decline button with required reason.
  - Offline sync queue integration via `addToSyncQueue`.
- `client/src/pages/MyReportsPage.jsx` (`/my-reports`):
  - Attendee incident tracking feed with step progress bar and resolution notes.
  - Volunteer phone masking to prevent attendee data leakage.
- `client/src/pages/ReportIncidentPage.jsx`:
  - Added event zone dropdown picker and post-submission confirmation card with tracking link.
- `docs/QA_OPERATIONS.md`:
  - Complete 2-browser manual walkthrough guide for attendees, organizers, and field volunteers.
- `server/tests/prompt8_operations.test.js`:
  - 16 integration tests verifying rate limiting, sanitization, 409 conflict handling, assignment suggestions, attendee phone privacy, and socket authorization.
- `client/src/__tests__/operations/operations.test.jsx`:
  - 4 Vitest UI tests verifying command center filtering, volunteer one-touch advancement, and attendee report privacy.

### Verification & Test Results
- `server`: `npm test` — ✅ Passed (9 test files, 83 tests passing).
- `client`: `npm test` — ✅ Passed (10 test files, 46 tests passing).
- `client`: `npm run build` — ✅ Passed (PWA generateSW, 0 build errors).
- `client`: `npm run lint` — ✅ Passed (0 errors, 94 stylistic warnings).

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 7 — Offline Pack, PWA & Cryptographically Signed QR Architecture (2026-10-30)

### Files Modified & Created
- `server/scripts/gen-keys.js`: Generation utility (`npm run gen:keys`) producing ECDSA P-256 IEEE-P1363 keypairs in PEM format and printing sanitized env configuration.
- `server/.env.example`: Added `EVENT_SIGNING_PRIVATE_KEY`, `EVENT_SIGNING_PUBLIC_KEY`, and `EVENT_SIGNING_KEY_ID`.
- `.gitignore`: Ignored `.keys/`, `server/.keys/`, and `*.pem` to guarantee private keys are never committed.
- `server/src/services/signing.service.js`: Cryptographic signing and verification engine:
  - Canonical JSON stringification with deterministic alphabetical key sorting.
  - ECDSA P-256 with SHA-256 IEEE P1363 raw 64-byte (`r||s`) signatures compatible with browser `SubtleCrypto`.
  - Base64url encoding/decoding utilities.
  - Ephemeral key generator with loud dev warning; fail-fast in production if missing.
  - Compact QR format serializer (`base64url(payload).base64url(sig)`).
- `server/src/controllers/content.controller.js`: Rebuilt `getEventPackExtended` to return `{ manifest: { eventId, packVersion, generatedAt, contentHash, keyId }, signature, publicKey, data }` signed with ECDSA P-256, computing SHA-256 contentHash over normalized lean JSON.
- `server/src/controllers/qr.controller.js`:
  - `generateTicketQR`: Enforces active registration, compact format (`< 350` characters), ECDSA raw P-256 signature.
  - `generateUpdateQR`: Enforces 400-byte payload limit, signed compact format for schedule/announcement changes.
  - `validateQR`: Authenticated server-side cryptographic verification with event guard and ticket registry lookup.
  - `getGateRoster`: Returns `{ eventId, eventName, count, roster: [{ ticketId, attendeeName, status, checkedInAt }] }` for offline gate scanning.
- `server/src/routes/qr.routes.js`: Protected `POST /api/qr/validate` with authentication.
- `server/src/routes/organizerEvent.routes.js`: Mounted `GET /api/organizer/events/:id/roster`.
- `server/src/controllers/sync.controller.js`:
  - Per-user idempotency with `SyncOperation` collection (`{ user, operationId }` unique index).
  - Handles `incident:create`, `incident:status`, `checkin:create`, `availability:update`.
  - Structured conflict detection: returns `{ status: 'conflict', reason, serverState }` for terminal states and duplicate check-ins.
- `client/vite.config.js`: Integrated `vite-plugin-pwa` with `generateSW`, precaching app shell & hashed assets, runtime font and image caching, `/api` and `/socket.io` exclusion denylist, and `index.html` fallback.
- `client/public/`: Generated real PNG icons: `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`; removed legacy manual `sw.js`; updated `manifest.json`.
- `client/src/components/ReloadPrompt.jsx`: Prompt notifying users when a new PWA update is available with a 1-click reload button.
- `client/src/lib/verify.js`: Browser-native WebCrypto (`crypto.subtle`) verification engine for PEM public key import, signature verification, compact QR decoding, SHA-256 contentHash comparison, and full pack manifest integrity verification.
- `client/src/lib/db.js`: Upgraded to IndexedDB version 2, adding `gateRosters` and `checkins` stores, atomic `applyPackUpdate` with contiguous version validation (`baseVersion === currentVersion`), local deduplicated check-ins, pack deletion, and sync queue reactivity events (`syncqueue:changed`).
- `client/src/hooks/useSyncQueue.js`: Reactive offline queue drainer with exponential retry backoff (`1s` to `30s`), online auto-trigger, conflict and error tracking, retry and dismiss handlers.
- `client/src/components/SyncStatus.jsx`: Honest sync indicator pill (`✓ Synced`, `⏳ N Pending`, `📴 Offline (N)`, `⚠️ Conflicts`) with slide-over drawer showing detailed queued operations, conflict resolution options, and server state.
- `client/src/components/Navbar.jsx` & `client/src/components/OfflineBanner.jsx`: Integrated `SyncStatus` pill and updated offline banner.
- `client/src/pages/QRScannerPage.jsx`: Rebuilt with Mode Switcher ("General Verification" vs "Gate Mode"), offline gate roster download, offline WebCrypto signature verification, duplicate check-in prevention, and atomic update application.
- `client/src/pages/EventDetailPage.jsx`: Integrated WebCrypto pack verification before persisting to IndexedDB and added "🗑️ Delete Offline Data" control.
- `client/src/organizer/pages/workspace/TabUpdates.jsx`: Added "📱 Generate QR" button with high-contrast QR display, 400-byte limit validation indicator, and print capability.
- `client/src/pages/MyAssignmentsPage.jsx`: Added offline queueing for volunteer incident status updates and offline-queued badges.
- `docs/OFFLINE.md`: Conflict resolution policy, architecture breakdown, and first-write-wins / server-wins rules.
- `docs/QA_OFFLINE.md`: Manual QA verification checklist for offline mode, app shell precaching, gate scanning, and sync queueing.
- `server/tests/prompt7_offline_signing.test.js`: Vitest test suite (13 tests) covering signing round-trip, tamper rejection, signed pack manifests, ticket and update QR generation, size limit enforcement, gate roster, idempotency, and conflict detection.
- `client/src/__tests__/offline/verify.test.js`: Vitest test suite (10 tests) covering WebCrypto signature verification, compact QR parsing, and pack manifest validation.
- `client/src/__tests__/offline/syncQueue.test.jsx`: Vitest test suite (4 tests) covering sync queue state transitions, offline pill display, drawer inspection, and operation dismissal.

### Commands Run & Verification
- `client`: `npm run lint` — ✅ Passed (0 errors, 83 warnings).
- `client`: `npm run build` — ✅ Passed (Vite production bundle generated with PWA service worker and precache manifest in 8.04s).
- `client`: `npm test` — ✅ Passed (9 test suites, 42 tests passing).
- `server`: `npm test` — ✅ Passed (8 test suites, 67 tests passing).
| 9 | Audit + analytics + zones — audit log, analytics endpoints, zone management | 🔜 Pending |
| 10 | Hardening + deployment + docs — helmet, rate-limit, tests, README, env docs | 🔜 Pending |
| 11 | Optional assistant — event info assistant from published data only | 🔜 Pending |

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 6 — Attendee Portal & Maps Experience (2026-10-30)

### Files Modified & Created
- `client/src/pages/HomePage.jsx`: Updated hero section with prominent call-to-action for students to register with a verified college email domain to unlock campus-exclusive events and offline passes; verified no draft/private data leaks.
- `client/src/pages/EventsPage.jsx`: Rebuilt public/attendee event discovery page featuring server-side search (`q`), type filter, status filter (`live`, `published`, `completed` — strictly excluding drafts), and date range inputs; added "🏛️ My College Events Only" checkbox toggle shown strictly to affiliated students; integrated IndexedDB offline pack fallback with `⚡ Offline` badges and empty states.
- `client/src/pages/EventDetailPage.jsx`: Rebuilt event details experience displaying banner, dates with local timezone indicator (`Asia/Calcutta`), venue details, coordinates map preview or clean address fallback; urgent/schedule-change announcement highlights; dynamic registration panel handling internal registrations, eligibility requirements, capacity limits ("🚫 Registration Full / Capacity Reached"), closed deadlines ("🔒 Registration Closed"), external registration redirects ("Register on External Site ↗"), walk-in admissions, and unverified student warnings ("⚠️ Email Verification Required"); one-tap offline pack download action with cache version badge.
- `client/src/pages/SchedulePage.jsx`: Chronological sub-events agenda grouped into sticky daily headers; real-time `🔴 HAPPENING NOW` and `⏳ NEXT UP` status badges; `⚠️ RESCHEDULED` and `❌ CANCELLED` warnings; session type filter pills; personal agenda bookmarking (`eventos_agenda_<id>`) with "⭐️ My Agenda" filter toggle; offline fallback displaying saved pack schedule.
- `client/src/pages/EventMapPage.jsx`: Interactive Leaflet venue map rendering markers for the main venue, active zones, and sub-event locations with valid coordinates; jump-to-location dropdown with smooth flyTo panning; external Google Maps navigation link; clean missing-coordinates fallback displaying venue address without broken tiles; completely stripped of organizer controls.
- `client/src/pages/EventInfoPage.jsx`: Attendee information page displaying event rules, searchable FAQ accordion, downloadable rulebooks/documents, and committee contacts respecting `registered-only` privacy controls.
- `client/src/pages/MyTicketPage.jsx`: Digital entry pass portal listing registered events, entry ticket IDs (`TICK-...`), and dynamic QR codes cached in `localStorage` for offline gate verification.
- `client/src/pages/ProfilePage.jsx`: Attendee profile management page allowing name and phone updates, displaying read-only institutional domain affiliation, verification status badges, and a "Resend Verification Link" trigger.
- `client/src/pages/ReportIncidentPage.jsx`: Registration-gated incident submission form supporting category selection, priority levels, location notes, and online submission with offline `addToSyncQueue` fallback.
- `client/src/components/Navbar.jsx` & `client/src/components/BottomNav.jsx`: Sanitized navigation removing organizer links for attendee accounts, showing `🤝 Volunteer Tools` only when assigned to event staff/volunteer teams, and adding links to Passes and Profile.
- `client/src/App.jsx`: Registered all attendee routes (`/events/:id/info`, `/events/:id/report`, `/profile`, `/my-tickets`), lazy-loaded `EventMapPage`, and restored volunteer assignments routing.
- `server/src/controllers/auth.controller.js`: Enhanced `login` and `getMe` controllers to dynamically append `isVolunteer` boolean by checking `EventStaff` and `Volunteer` assignments.
- `client/src/__tests__/attendee/EventsPage.test.jsx`: Vitest component tests verifying college filter toggle visibility for affiliated vs unaffiliated users, search query parameters construction, empty state rendering, and IndexedDB offline fallback.
- `client/src/__tests__/attendee/EventDetail.test.jsx`: Vitest component tests covering unverified student warning banners, capacity full disabled buttons, external link redirects, closed registration states, registered pass links, and offline pack download interaction.
- `client/src/__tests__/attendee/ScheduleAndMap.test.jsx`: Vitest component tests covering day grouping, "HAPPENING NOW" and "NEXT UP" badges, personal agenda bookmarking, offline schedule fallback, and map address fallback when coordinates are missing.
- `docs/QA_ATTENDEE.md`: Comprehensive manual QA verification checklist across College A, College B, unaffiliated, and anonymous personas.

### Commands Run & Verification
- `client`: `npm run lint` — ✅ Passed (0 errors, 76 warnings).
- `client`: `npm run build` — ✅ Passed (Vite build with lazy-loaded map and attendee chunks in 592ms).
- `client`: `npm test` — ✅ Passed (7 test files, 28 tests passing: api, ToastContext, EventsPage, EventDetail, ScheduleAndMap, OrganizerWizard, EventWorkspace).
- `server`: `npm test` — ✅ Passed (7 test files, 54 tests passing: health, validation, auth, sync, prompt2, prompt3, prompt4).

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 5 — Organizer Portal UI (2026-10-29)

### Files Modified & Created
- `client/package.json` & `client/package-lock.json`: Added `leaflet` and `react-leaflet` dependencies (allowed by brief) for the interactive event venue coordinates map picker.
- `client/src/organizer/components/FormField.jsx`: Accessible form input, textarea, and select wrapper with `htmlFor`, `aria-invalid`, `aria-describedby`, error styling, and hint texts.
- `client/src/organizer/components/ConfirmDialog.jsx`: Accessible modal dialog with backdrop click, Escape key dismiss, focus trapping, and loading states.
- `client/src/organizer/components/StatusBadge.jsx`: Consistent pill badge styling for event status, visibility (`public`, `college`, `private`), and roles.
- `client/src/organizer/components/EmptyState.jsx`: Reusable empty state component with icons, descriptions, and action buttons.
- `client/src/organizer/components/SkeletonLoader.jsx`: Reusable pulsing skeleton loaders for card grids and list rows.
- `client/src/organizer/components/Pagination.jsx`: Accessible pagination navigation bar with page counts and previous/next controls.
- `client/src/organizer/components/Tabs.jsx`: Keyboard-navigable accessible tabs with ARIA `role="tablist"` / `role="tab"` / `role="tabpanel"`, Arrow navigation, counts, and status badges.
- `client/src/organizer/components/MapPicker.jsx`: Interactive Leaflet map with click-to-pin, marker placement, coordinates display, and manual latitude/longitude entry fallback.
- `client/src/organizer/components/EventSwitcher.jsx`: Header/sidebar dropdown allowing organizers to seamlessly switch between their managed events.
- `client/src/organizer/pages/DashboardPage.jsx`: Organizer dashboard (`/organizer/dashboard`) featuring managed event cards, status and type filters, live search, and pagination.
- `client/src/organizer/pages/wizard/EventWizardPage.jsx`: Multi-step event creation wizard (`/organizer/events/new`) with steps for Basics, Dates & Venue, Audience & Visibility, Registration, Optional Sections (with type-based presets), and Review & Publish with readiness checklist. Supports saving drafts at any stage.
- `client/src/organizer/pages/workspace/EventWorkspacePage.jsx`: Full-featured event workspace (`/organizer/events/:id`) dynamically rendering tabs based on permissions, with clean 404/403 states for inaccessible events.
- `client/src/organizer/pages/workspace/TabOverview.jsx`: Event overview with status, publish/unpublish workflow, offline pack version, and key stats.
- `client/src/organizer/pages/workspace/TabDetails.jsx`: Detailed event metadata editor with unsaved-changes detection, Zod validation handling, and read-only mode for viewers.
- `client/src/organizer/pages/workspace/TabSchedule.jsx`: Sub-events agenda manager with overlap conflict detection, time validation, reordering, and automated schedule-change announcement broadcast prompts.
- `client/src/organizer/pages/workspace/TabVenueZones.jsx`: Venue pin map and campus zone list with live status control (`active`, `busy`, `evacuated`, `closed`).
- `client/src/organizer/pages/workspace/TabAnnouncements.jsx`: Real-time announcements manager with kinds (`info`, `schedule-change`, `venue-change`, `cancellation`, `urgent`), pinned notices, and expiration dates.
- `client/src/organizer/pages/workspace/TabFaqs.jsx`: Frequently asked questions manager with category tagging and published toggle.
- `client/src/organizer/pages/workspace/TabContacts.jsx`: Committee and emergency contact directory with visibility controls (`public` vs `registered-only`).
- `client/src/organizer/pages/workspace/TabDocuments.jsx`: Document asset manager supporting Multer uploads, MIME validation, 10MB limit, direct streaming downloads, and disk unlinking.
- `client/src/organizer/pages/workspace/TabStaff.jsx`: Event staff roster manager with role assignments (`editor`, `ops`, `volunteer`, `viewer`), organizer email invites, and private access invitations.
- `client/src/organizer/pages/workspace/TabUpdates.jsx`: Versioned changelog display showing pack version increments and audit summaries.
- `client/src/organizer/pages/workspace/TabRegistrations.jsx`: Attendee registrations list with search, status filtering, and CSV export.
- `client/src/organizer/pages/workspace/TabPlaceholders.jsx`: Clear placeholders for Incidents (Prompt 8) and Analytics (Prompt 9).
- `client/src/components/OrganizerLayout.jsx`: Guarded organizer shell with responsive navigation, college affiliation pill, user badge, and logout.
- `client/src/App.jsx`: Configured route tree with `React.lazy` code-splitting for all organizer pages, preserving small bundle size for attendees.
- `server/src/controllers/event.controller.js`: Enhanced `getOrganizerEvent` to return `userRole` and effective `permissions` map for any event staff member; added `getEventRegistrations` and `exportEventRegistrationsCsv`.
- `server/src/routes/organizerEvent.routes.js`: Mounted registrations listing and CSV export routes with authorization.
- `client/src/__tests__/organizer/OrganizerWizard.test.jsx`: Component tests covering step validation, draft saving, date validation, and server error rendering.
- `client/src/__tests__/organizer/EventWorkspace.test.jsx`: Component tests covering role-based tab visibility (viewer vs owner), read-only lock states, and publish button permission guards.
- `docs/QA_ORGANIZER.md`: Step-by-step manual QA verification checklist covering the complete organizer lifecycle.

### Commands Run & Verification
- `client`: `npm run lint` — ✅ Passed (0 errors, 65 warnings).
- `client`: `npm run build` — ✅ Passed (Vite build with lazy-loaded organizer chunks in 432ms).
- `client`: `npm test` — ✅ Passed (4 test files, 11 tests passing: api, ToastContext, OrganizerWizard, EventWorkspace).
- `server`: `node server/src/seed.js` — ✅ Blocked without `--confirm` flag.
- `server`: `npm test` — ✅ Passed (7 test files, 54 tests passing: health, validation, auth, sync, prompt2, prompt3, prompt4).

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 4 — Content Backend (2026-10-29)

### Files Modified & Created
- `server/package.json` & `server/package-lock.json`: Added `multer` dependency for secure file uploads.
- `.gitignore`: Added `server/storage/` and `storage/` to prevent uploaded event assets from being tracked.
- `server/src/models/SubEvent.model.js`: Complete sub-event data model superseding legacy embedded schedule, with start/end time validation, venue, zone ref, order, status, capacity, and registration flags.
- `server/src/models/Faq.model.js`: FAQ model with question, answer, category, order, and published toggle.
- `server/src/models/Announcement.model.js`: Real-time announcements with kinds (`info|schedule-change|venue-change|cancellation|urgent`), pinned flag, expiration date, and optional sub-event reference.
- `server/src/models/Contact.model.js`: Committee/staff contact model with visibility levels (`public|registered-only`) preventing private staff contacts from leaking to unregistered attendees.
- `server/src/models/EventDocument.model.js`: Document model with metadata, MIME type, size, sanitized filename, random UUID storage key, and visibility levels (`public|registered-only`).
- `server/src/models/EventUpdate.model.js`: Audit and versioning model tracking incremental updates, change summaries, and `packVersion` increments.
- `server/scripts/migrate-subevents.js`: Non-destructive migration script converting legacy embedded `event.schedule` items into first-class `SubEvent` documents. Defaults to dry-run mode, requires `--apply` to write.
- `server/src/services/storage.service.js`: Multer disk storage engine enforcing 10MB file limit, MIME allowlist (`pdf`, `png`, `jpeg`, `webp`, `txt`), sanitized filenames, and safe file unlinking helper.
- `server/src/services/auditLog.service.js`: Dedicated audit logging service stub for structured event operational and content activity.
- `server/src/services/eventUpdate.service.js`: Atomic event update service that increments `packVersion`, records `EventUpdate` rows, dispatches audit logs, and broadcasts real-time socket events (`event:update` / `announcement:new`).
- `server/src/validators/content.validator.js`: Zod validation schemas for sub-events, batch reordering, FAQs, announcements, contacts, and document metadata.
- `server/src/controllers/content.controller.js`: Complete attendee and organizer controller logic:
  - Visibility protection: returns 404 for any sub-resource of a hidden or non-viewable event.
  - Registered-only filtering: filters out registered-only contacts and documents for non-registered users.
  - Sub-events CRUD, start < end validation, parent date range warnings, and atomic batch reordering.
  - FAQs CRUD and published state management.
  - Announcements CRUD, filtering of expired announcements and drafts, and socket notifications.
  - Contacts CRUD with public DTO filtering.
  - Multer file uploads, streaming download endpoint with `X-Content-Type-Options: nosniff` and `Content-Disposition`, and storage file unlinking on document deletion.
  - Incremental updates querying via `?since=version`.
  - Extended `/pack` snapshot bundle with canonical JSON stringification producing a deterministic SHA-256 `contentHash`.
- `server/src/routes/event.routes.js`: Mounted public/attendee content endpoints with `optionalAuth` and visibility enforcement.
- `server/src/routes/organizerEvent.routes.js`: Mounted organizer content routes with `protectOrganizer`, permission checks, upload rate-limiting, and Zod body validation.
- `server/src/seed.js`: Updated collection purge routine to reset SubEvents, FAQs, Announcements, Contacts, EventDocuments, and EventUpdates cleanly.
- `server/tests/prompt4_content_backend.test.js`: 9 comprehensive automated test suites covering 404 protection, registered-only rules, announcement expiration/draft filtering, role/permission access, cross-college isolation, upload/download security, time validation, packVersion increments, dry-run migration, and canonical pack `contentHash` determinism.

### Commands Run & Verification
- `client`: `npm run lint` — ✅ Passed (0 errors, 36 warnings).
- `client`: `npm run build` — ✅ Passed (Vite build successful in 321ms).
- `client`: `npm test` — ✅ Passed (2 test files, 3 tests).
- `server`: `node server/src/seed.js` — ✅ Blocked without `--confirm` flag.
- `server`: `npm test` — ✅ Passed (7 test files, 54 tests passing: health, validation, auth, sync, prompt2, prompt3, prompt4).

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 3 — Events + Visibility Backend (2026-10-29)

### Files Modified & Created
- `server/src/models/Event.model.js`: Extended with `college` ref, `visibility` enum, validated status lifecycle, object `venue` with backward-compatible string setter, `eventType`, `tags`, `registration` configuration, `enabledSections`, and compound/text indexes. Deprecated embedded `registrations` array.
- `server/src/models/Registration.model.js`: Standalone model with `event`, `user`, `status`, random unguessable `ticketId`, and unique `{ event, user }` index.
- `server/src/models/EventAccess.model.js`: Private event access model with sparse unique compound indexes for verified emails and user IDs.
- `server/src/models/Incident.model.js`: Added default value for `type`.
- `server/scripts/migrate-visibility.js`: Migration script converting legacy `isPublic` to `visibility`, normalizing venue strings to objects, and migrating embedded registrations into the `Registration` collection. Default dry-run mode, requires `--apply` to write.
- `server/src/services/eventAccess.service.js`: Single source of truth for visibility logic exporting `buildEventVisibilityFilter`, `canViewEvent`, `canManageEvent`, `getEventForUser`, and `toPublicEventDTO`.
- `server/src/services/incidentWorkflow.service.js`: Centralized incident state machine enforcing transition rules, volunteer assignments, volunteer availability synchronization, and timeline audit entries.
- `server/src/validators/event.validator.js`: Zod schemas for event creation, update, schedule items, zones, and incident reporting. Strips mass-assignment attempts (`organizer`, `college`, `registrations`, `packVersion`, `status`).
- `server/src/controllers/event.controller.js`: Implemented public paginated visibility-filtered `getEvents`, single event DTO `getEvent`, `getEventSchedule`, `getEventPack`, atomic capacity registration (`registerForEvent`), `cancelRegistration`, and `getMyRegistrations`. Implemented organizer endpoints for event management, publishing/unpublishing with registration check, visibility toggling, schedule items, staff assignments, and private access invitations.
- `server/src/controllers/zone.controller.js`: Enforced visibility check on `getZones` (404 on hidden event) and `zone:manage` authorization for mutation, binding `zone.event` strictly to the validated event.
- `server/src/controllers/incident.controller.js`: Integrated `canViewEvent`, event registration check for attendee incident reporting, own-report filtering for attendees, and `incidentWorkflow.service.js` for state updates.
- `server/src/controllers/volunteer.controller.js`: Restricted roster access to staff with `volunteer:manage` / `incident:view`, and restricted availability updates to self or admin.
- `server/src/controllers/qr.controller.js`: Required active registration for ticket QR generation and embedded unique `ticketId`.
- `server/src/controllers/sync.controller.js`: Verified `canViewEvent` and event registration before accepting offline incident creations.
- `server/src/socket/socketHandlers.js`: Protected event rooms (`join:event` requires `canViewEvent`; `join:event:ops` requires `incident:view`), verified active account state and token version, and prevented unauthorized relays.
- `server/src/routes/event.routes.js`, `organizerEvent.routes.js`, `zone.routes.js`, `incident.routes.js`, `volunteer.routes.js`: Configured routes with appropriate guards, validations, and audience protections.
- `server/src/app.js`: Mounted organizer event routes, `/api/me/registrations`, and updated route parameter inspection.
- `server/src/seed.js`: Seeded full matrix for College A and College B: public, college-restricted, private, draft, and completed events, with `EventStaff`, `Registration`, `Zone`, `Volunteer`, and `Incident` records across different states.
- `server/tests/prompt3_events_visibility.test.js`: 13 comprehensive automated tests covering all visibility, isolation, incident workflow, capacity, mass assignment, and migration rules.
- `client/src/pages/EventsPage.jsx`, `EventDetailPage.jsx`, `SchedulePage.jsx`, `EventMapPage.jsx`, `EventPackPage.jsx`, `MyTicketPage.jsx`, `ReportIncidentPage.jsx`, `OrganizerDashboard.jsx`, `CreateEventPage.jsx`: Adapted to object `venue`, loaded `/organizer/events` for organizer dashboard, integrated registration endpoints, and handled 404 with clean "Not Available" empty states.

### Commands Run & Verification
- `client`: `npm run lint` — ✅ Passed (0 errors, 36 warnings).
- `client`: `npm run build` — ✅ Passed (Vite build successful).
- `client`: `npm test` — ✅ Passed (2 test files, 3 tests).
- `server`: `npm test` — ✅ Passed (6 test files, 45 tests passing: health, validation, auth, sync, prompt2, prompt3).

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 2 — Auth + Colleges (2026-10-29)

### Files Modified & Created
- `server/src/models/College.model.js`: Created college model with slug, unique emailDomains, `allowSubdomains`, and `status`.
- `server/src/models/User.model.js`: Updated role enum to `['attendee', 'organizer', 'admin']`; added `college` ref, `emailVerifiedAt`, `tokenVersion`, `isActive`, index on college.
- `server/src/models/EmailVerification.model.js`: Created model storing SHA-256 `tokenHash`, `expiresAt` (24h), `usedAt`. Never stores raw tokens.
- `server/src/models/OrganizerInvite.model.js`: Created model storing email, college, invitedBy, optional event & role, `tokenHash`, `expiresAt` (7d), `usedAt`.
- `server/src/models/EventStaff.model.js`: Created staff model with roles (`owner|editor|ops|volunteer|viewer`) and unique index `{ event, user }`.
- `server/src/config/permissions.js`: Role-to-permission mapping and `hasPermission(role, permission)` helper.
- `server/src/middleware/permission.middleware.js`: `requirePermission(permission, opts)` middleware with admin bypass and 404/403 responses.
- `server/src/middleware/auth.middleware.js`: Signed JWTs with `aud` (`attendee` or `organizer`) and `tokenVersion`; `protectAttendee`, `protectOrganizer`, `authorize`, active account checks.
- `server/src/services/collegeResolver.service.js`: Domain-based college affiliation resolver honoring exact domain and subdomain matching.
- `server/src/services/mailer.service.js`: Nodemailer wrapper logging verification and invite URLs to console in development.
- `server/src/validators/auth.validator.js`: Zod schemas rejecting operator injection, stripping extraneous role/college fields on attendee registration, and validating all auth endpoints.
- `server/src/controllers/auth.controller.js`: Attendee registration, email verification, resend verification, attendee login, and profile update.
- `server/src/controllers/organizerAuth.controller.js`: Organizer login, invite acceptance with one-time use, and organizer profile.
- `server/src/controllers/admin.controller.js`: Admin-only endpoints for college CRUD and organizer invites.
- `server/src/routes/auth.routes.js`: Attendee auth routes guarded by Zod validation and audience isolation.
- `server/src/routes/organizerAuth.routes.js`: Organizer auth routes.
- `server/src/routes/admin.routes.js`: Admin college and invite management routes.
- `server/src/app.js`: Mounted organizer and admin routes; refined route validation to prevent false positives on sub-resources.
- `server/src/seed.js`: Seeded Colleges A & B, admin, organizers, attendees, and migrated volunteers to staff.
- `server/tests/prompt2_auth_colleges.test.js`: 15 comprehensive automated tests covering all Prompt 2 requirements.
- `client/src/lib/api.js`: Multi-token storage with `eventos_token` (attendees) and `eventos_organizer_token` (organizers); portal-specific 401 redirect handling.
- `client/src/context/AuthContext.jsx`: Dual attendee and organizer authentication sessions, login/logout methods, and role helpers.
- `client/src/context/SocketContext.jsx`: Dynamically connects with organizer token when in organizer context, otherwise attendee token.
- `client/src/pages/RegisterPage.jsx`: Attendee registration with college affiliation hint and email verification instruction screen; role picker removed.
- `client/src/pages/LoginPage.jsx`: Attendee login with link to organizer portal.
- `client/src/pages/VerifyEmailPage.jsx`: Attendee email verification flow presenting detected college affiliation.
- `client/src/pages/organizer/OrganizerLoginPage.jsx`: Dedicated organizer login portal.
- `client/src/pages/organizer/AcceptInvitePage.jsx`: Token-based organizer invitation acceptance flow.
- `client/src/pages/organizer/AdminCollegesPage.jsx`: Admin college management view.
- `client/src/components/OrganizerLayout.jsx`: Guarded organizer portal layout with separate navigation.
- `client/src/components/Navbar.jsx` & `client/src/components/BottomNav.jsx`: Attendee views hide organizer navigation links.
- `client/src/App.jsx`: Dual-portal routing with legacy redirects.

### Commands Run & Verification
- `client`: `npm run lint` — ✅ Passed (0 errors, 36 warnings).
- `client`: `npm run build` — ✅ Passed (Vite build successful).
- `client`: `npm test` — ✅ Passed (2 test files, 3 tests).
- `server`: `node src/seed.js` — ✅ Blocked without `--confirm` flag.
- `server`: `npm test` — ✅ Passed (5 test files, 32 tests passing).

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 1 — Stabilize (2026-10-29)

### Files Modified & Created
- `client/src/lib/id.js`: Created shared ID generator (`generateId()`) with fallback.
- `client/src/pages/CreateEventPage.jsx`: Fixed `useToast()` destructuring bug.
- `client/src/pages/EventPackPage.jsx`: Fixed `useToast()` destructuring and aligned `saveEventPack(pack)` signature.
- `client/src/pages/OrganizerDashboard.jsx`: Fixed `useToast()`, `useSocket()` destructuring; replaced non-existent incident statuses with real lifecycle counters (`active = assigned+accepted+on-the-way+arrived`); aligned broadcast QR request/response payload (`data.qr`) with temporary unsigned notice.
- `client/src/pages/ReportIncidentPage.jsx`: Replaced undefined `uuidv4()` with `generateId()`.
- `client/src/pages/QRScannerPage.jsx`: Disabled premature IndexedDB persistence for unsigned `event-update` QR payloads until Prompt 7 signing is implemented; displays informational message.
- `client/src/pages/LoginPage.jsx`: Gated one-click demo credentials with `import.meta.env.DEV`.
- `client/src/lib/api.js`: Refactored 401 response interceptor so unauthenticated visitors can browse public routes without forced redirects to `/login`.
- `client/src/context/SocketContext.jsx`: Implemented automatic Socket.IO connection when authenticated user token exists; reconnects on token change, disconnects on logout; exposes `connected` state.
- `client/src/__tests__/api.test.js`: Added unit tests for 401 interceptor redirection logic.
- `client/src/__tests__/ToastContext.test.jsx`: Added unit tests for `useToast()` contract.
- `client/vite.config.js`: Added Vitest `jsdom` testing configuration.
- `client/package.json`: Added `test` and `lint` scripts.
- `server/src/config/env.js`: Created startup environment validation failing fast if `JWT_SECRET` or `MONGODB_URI` is missing.
- `server/src/app.js`: Refactored Express app initialization out of `server.js` for testing; configured Helmet, express-rate-limit, 1MB JSON limit, ObjectId/query parameter validation middleware, and formatted Mongoose error handling.
- `server/src/server.js`: Simplified to start the HTTP listener cleanly without tight test coupling.
- `server/src/socket/io.js`: Created singleton Socket.IO reference for controllers.
- `server/src/controllers/incident.controller.js` & `zone.controller.js`: Updated to import `{ io }` from `socket/io.js`.
- `server/src/models/SyncOperation.model.js`: Added compound unique index `{ user: 1, operationId: 1 }`.
- `server/src/controllers/sync.controller.js`: Rejects unsupported entityTypes with `'rejected'` status and honest reason; enforces field whitelisting for incident creation; enforces per-user idempotency.
- `server/src/seed.js`: Added production guard and `--confirm` command line flag requirement.
- `server/vitest.config.js`: Created Vitest test configuration.
- `server/tests/helpers/setup.js`: Created test harness supporting `TEST_MONGODB_URI` with fallback to `MongoMemoryServer`.
- `server/tests/helpers/factories.js`: Test factories for users and JWT tokens.
- `server/tests/*.test.js`: Health, auth, validation, and sync security integration tests.

### Commands Run & Verification
- `client`: `npm run build` — ✅ Succeeded (0 build errors).
- `client`: `npm run lint` — ✅ Succeeded (0 errors, 30 stylistic warnings).
- `client`: `npm test` — ✅ Passed (2 test files, 3 tests passing).
- `server`: `npm install helmet express-rate-limit` — ✅ Installed.
- `server`: `npm install --save-dev vitest supertest mongodb-memory-server` — ✅ Installed.
- `server`: Vitest harness verified with automated test suites.

### MongoMemoryServer Binary Download Note (Requirement 19)
- On Windows, `mongodb-memory-server` downloads the 591.6 MB official MongoDB binary (`mongodb-windows-x86_64-7.0.14.zip`). In this network environment, connection speed to fastdl.mongodb.org averages ~300-500 KB/s, requiring >20 minutes.
- The test harness setup (`server/tests/helpers/setup.js`) was updated to automatically check `process.env.TEST_MONGODB_URI` (pointing to a local or Atlas test database). When set, tests run instantly without needing to download any binary.

---

## Core Flows Fixes & Enhancements — Organizer & Attendee End-to-End (2026-10-30)

### Summary of Changes
- **Root Cause & Organizer Auth Fix**: Resolved "Invalid credentials" error on `/organizer/login` by introducing `npm run seed:demo` (`server/src/seedDemo.js`), which idempotently creates Apex University (`apex.example`) and Beacon Institute (`b.example`) along with verified demo organizers, admins, and attendees using bcrypt password hashing.
- **Organizer Self-Registration & Dual-Portal Access**:
  - Implemented `/organizer/signup` with domain-based college affiliation, free-mail warnings, and dev-mode quick-fill buttons.
  - Implemented backend `POST /api/organizer/auth/register` supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`), automatic institutional college derivation, unverified college creation, and independent organizer fallback.
  - Implemented single-account dual-portal login allowing organizers and admins to log in via `/login` as attendees with `aud: 'attendee'`.
  - Added in-app attendee-to-organizer upgrade via `POST /api/auth/become-organizer` and Profile page card.
  - Added password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with token hashing and anti-enumeration.
- **Admin Organizer Queue**:
  - Implemented `GET /api/admin/organizers` and `PATCH /api/admin/organizers/:id/status` to review, approve, or reject pending organizer accounts.
  - Added approval queue tab to Admin Colleges UI.
- **Event Registration & Custom Questions**:
  - Extended Event schema with `questions[]` (up to 10 custom questions: text, select, multiselect, textarea, checkbox), `waitlistEnabled`, `maxWaitlist`, and `approvalRequired`.
  - Added interactive attendee registration modal with dynamic question fields and validation.
  - Added waitlist queue with FIFO ordering and auto-promotion of the first waitlisted attendee when an active registration is cancelled.
  - Added organizer roster management with status filtering (`pending_approval`, `waitlisted`), attendee response viewer modal, manual approve/reject/promote actions, and CSV export with formula injection sanitization (`=`, `+`, `-`, `@`).
- **Bootstrap Admin CLI**: Added `npm run create-admin <email>` (`server/scripts/create-admin.js`) to promote or create system administrators safely via terminal.
- **Automated Verification**:
  - Server tests: 132/132 passing across 13 test files (including new `tests/core_flows.test.js`).
  - Client tests: 57/57 passing across 12 test files.
  - Client production build: passing cleanly (PWA assets + chunks generated).
- **Documentation**: Produced `docs/STATE_BEFORE_CORE.md`, `docs/JOURNEYS.md`, `docs/QA_CORE_JOURNEYS.md`.

---

## Prompt 0 — Setup (2026-10-29)

### Files created
- `docs/PROJECT_BRIEF.md` — full project brief as specified
- `docs/PROGRESS.md` — this file

### Environment
- Branch: `main` — clean working tree, up to date with origin/main
- `server/.env` copied from `server/.env.example`
