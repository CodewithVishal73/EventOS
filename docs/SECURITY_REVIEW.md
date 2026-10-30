# EventOS Security Review & Penetration Audit

This document provides a comprehensive security review and vulnerability assessment of the EventOS MERN application following Prompt 10 auditing.

---

## 1. Route Security & Authorization Matrix

The table below catalogs every endpoint mounted in `server/src/routes`, verifying authentication, audience isolation, role permissions, event visibility checks, and Zod input validation.

| Method | Path | Auth Required | Audience / Role | Permission | Visibility Check | Validated (Zod) | Notes / Security Fix Applied |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **POST** | `/api/auth/register` | None | Public | None | N/A | Yes (`registerSchema`) | Strips client-supplied `role`, `college`, `isEmailVerified` |
| **POST** | `/api/auth/login` | None | Public | None | N/A | Yes (`loginSchema`) | Generic `"Invalid credentials"` on mismatch; rate-limited |
| **POST** | `/api/auth/verify-email` | None | Public | None | N/A | Yes (`verifyEmailSchema`) | Hashes raw token with SHA-256; marks `usedAt` |
| **POST** | `/api/auth/resend-verification` | None | Public | None | N/A | Yes (`resendVerificationSchema`) | Identical response whether email exists or not (anti-enumeration) |
| **GET** | `/api/auth/me` | Yes | Attendee (`attendee`) | None | N/A | N/A | Returns user document without password (via `toJSON`) |
| **PUT** | `/api/auth/me` | Yes | Attendee (`attendee`) | None | N/A | Yes (`updateMeSchema`) | Allows only `name` and `phone`; strips roles and college |
| **POST** | `/api/organizer/auth/login` | None | Public | `organizer` \| `admin` | N/A | Yes (`loginSchema`) | Rejects attendees; rate-limited; audits failures |
| **POST** | `/api/organizer/auth/accept-invite` | None | Public | None | N/A | Yes (`acceptInviteSchema`) | One-time invite consumption; enforces password rules |
| **GET** | `/api/events` | Optional | Public / Attendee | None | `buildEventVisibilityFilter` | Query sanitization | Drafts and other college events filtered out |
| **GET** | `/api/events/:id` | Optional | Public / Attendee | None | `canViewEvent` | ObjectId regex | Returns 404 for ineligible users; `toPublicEventDTO` removes secrets |
| **POST** | `/api/events/:id/register` | Yes | Attendee (`attendee`) | None | `canViewEvent` | ObjectId regex | Enforces email verification, college match, capacity lock |
| **GET** | `/api/events/:id/pack` | Optional | Public / Attendee | None | `canViewEvent` | ObjectId regex | Versioned snapshot; signed with ECDSA P-256 |
| **GET** | `/api/events/:id/schedule` | Optional | Public / Attendee | None | `canViewEvent` | ObjectId regex | Returns 404 for ineligible events |
| **GET** | `/api/events/:id/zones` | Optional | Public / Attendee | None | `canViewEvent` | ObjectId regex | Returns 404 for ineligible events |
| **GET** | `/api/events/:id/announcements` | Optional | Public / Attendee | None | `canViewEvent` | ObjectId regex | Returns 404 for ineligible events |
| **GET** | `/api/events/:id/faqs` | Optional | Public / Attendee | None | `canViewEvent` | ObjectId regex | Returns 404 for ineligible events |
| **GET** | `/api/events/:id/contacts` | Optional | Public / Attendee | None | `canViewEvent` | ObjectId regex | Masks registered-only contacts unless user registered |
| **GET** | `/api/events/:id/documents` | Optional | Public / Attendee | None | `canViewEvent` | ObjectId regex | Masks registered-only docs unless registered |
| **GET** | `/api/events/:id/documents/:docId/download` | Optional | Public / Attendee | None | `canViewEvent` + registration check | ObjectId regex | Served only via controller with 404; no public storage URLs |
| **GET** | `/api/organizer/events` | Yes | Organizer (`organizer`) | Staff / Admin | College / Staff filter | Query sanitization | Scoped to organizer's college and staff assignments |
| **POST** | `/api/organizer/events` | Yes | Organizer (`organizer`) | `event:create` | College lock | Yes (`createEventSchema`) | College locked to user college; forced draft status |
| **GET** | `/api/organizer/events/:id` | Yes | Organizer (`organizer`) | Staff / Admin | `canManageEvent` | ObjectId regex | Returns 403/404 for cross-college organizers |
| **PUT** | `/api/organizer/events/:id` | Yes | Organizer (`organizer`) | `event:edit` | `canManageEvent` | Yes (`updateEventSchema`) | Strips `organizer`, `college`, `status`; records audit |
| **PATCH** | `/api/organizer/events/:id/status` | Yes | Organizer (`organizer`) | `event:publish` | `canManageEvent` | Yes (`eventStatusSchema`) | State machine validation (`draft` -> `published` -> `live`...) |
| **PATCH** | `/api/organizer/events/:id/visibility` | Yes | Organizer (`organizer`) | `event:visibility` | `canManageEvent` | Yes (`visibilitySchema`) | Non-admins cannot set college to foreign institution |
| **POST** | `/api/organizer/events/:id/staff` | Yes | Organizer (`organizer`) | `staff:manage` | `canManageEvent` | Yes (`addStaffSchema`) | Prevents non-owners from promoting to owner |
| **DELETE** | `/api/organizer/events/:id/staff/:userId` | Yes | Organizer (`organizer`) | `staff:manage` | `canManageEvent` | ObjectId regex | Prevents removing the last event owner |
| **GET** | `/api/organizer/events/:id/audit` | Yes | Organizer (`organizer`) | `audit:view` | `canManageEvent` | Query sanitization | Event-scoped immutable audit query; pagination capped at 100 |
| **GET** | `/api/organizer/events/:id/analytics` | Yes | Organizer (`organizer`) | `analytics:view` | `canManageEvent` | ObjectId regex | Zero-safe aggregation; no PII exposed |
| **GET** | `/api/organizer/events/:id/roster` | Yes | Organizer (`organizer`) | `checkin:scan` | `canManageEvent` | ObjectId regex | Returns attendee check-in roster; requires authorization |
| **POST** | `/api/organizer/events/:id/documents` | Yes | Organizer (`organizer`) | `content:manage` | `canManageEvent` | Multer whitelist | Enforces 10MB limit, whitelist MIME types, sanitized names |
| **DELETE** | `/api/organizer/events/:id/documents/:docId` | Yes | Organizer (`organizer`) | `content:manage` | `canManageEvent` | ObjectId regex | Deletes storage file and database record; audits deletion |
| **POST** | `/api/organizer/events/:id/subevents` | Yes | Organizer (`organizer`) | `schedule:manage` | `canManageEvent` | Yes (`subEventSchema`) | Conflict detection for overlapping rooms |
| **DELETE** | `/api/organizer/events/:id/subevents/:subId` | Yes | Organizer (`organizer`) | `schedule:manage` | `canManageEvent` | ObjectId regex | Scoped to event ID |
| **GET** | `/api/me/incidents` | Yes | Attendee (`attendee`) | Own records | `reportedBy: req.user._id` | N/A | Volunteer phone masked unless explicitly allowed |
| **GET** | `/api/me/assignments` | Yes | Attendee (`attendee`) | Assigned volunteer | `assignedTo: req.user._id` | N/A | Returns only volunteer's active assignments |
| **GET** | `/api/me/registrations` | Yes | Attendee (`attendee`) | Own registrations | `user: req.user._id` | N/A | Returns user's confirmed tickets |
| **POST** | `/api/incidents` | Yes | Attendee (`attendee`) | Registered attendee | `canViewEvent` | Yes (`createIncidentSchema`) | Per-user rate limiting (20 / 5 min); input sanitized |
| **GET** | `/api/incidents/:id` | Yes | Authenticated | Reporter / Assignee / Staff | `canManageEvent` | ObjectId regex | Prevents IDOR from other attendees (403/404) |
| **PATCH** | `/api/incidents/:id/status` | Yes | Authenticated | Assignee / `incident:assign` | `canManageEvent` | State machine | Strict transition lifecycle; 409 conflict on illegal jumps |
| **PATCH** | `/api/incidents/:id/assign` | Yes | Organizer (`organizer`) | `incident:assign` | `canManageEvent` | Yes (`assignIncidentSchema`) | Verifies volunteer availability and event assignment |
| **PATCH** | `/api/incidents/:id/escalate` | Yes | Organizer (`organizer`) | `incident:assign` | `canManageEvent` | Yes (`escalateSchema`) | Audits escalation reason and updates priority |
| **GET** | `/api/zones` | Optional | Public / Attendee | None | `canViewEvent` | Query `eventId` | Returns 404 for ineligible event |
| **POST** | `/api/zones` | Yes | Organizer (`organizer`) | `zone:manage` | `canManageEvent` | Yes (`createZoneSchema`) | Validates coordinates and capacity; audits creation |
| **PATCH** | `/api/zones/:id/status` | Yes | Organizer (`organizer`) | `zone:manage` | `canManageEvent` | Enum `['normal', 'warning', 'critical']` | Records status history and emits ops WebSocket event |
| **POST** | `/api/sync` | Yes | Authenticated | Attendee / Staff | Scoped per operation | Schema validated | Idempotent per-user (`user_operationId` compound index) |
| **GET** | `/api/qr/ticket` | Yes | Attendee (`attendee`) | Own ticket | `user: req.user._id` | Query `eventId` | Compact ECDSA P-256 signed string (< 350 chars) |
| **GET** | `/api/admin/colleges` | Yes | Admin (`admin`) | `admin` role | Platform-wide | Pagination | System admin only |
| **POST** | `/api/admin/colleges` | Yes | Admin (`admin`) | `admin` role | Platform-wide | Yes (`createCollegeSchema`) | Validates unique slug and email domains |
| **POST** | `/api/admin/organizers/invite` | Yes | Admin (`admin`) | `admin` role | Platform-wide | Yes (`createOrganizerInviteSchema`) | Generates secure hashed invite link |
| **GET** | `/api/admin/audit` | Yes | Admin (`admin`) | `admin` role | Platform-wide | Pagination | Immutable platform-wide audit log query |
| **GET** | `/health`, `/api/health` | None | Public | None | N/A | N/A | Service health probe returning uptime and dbState |
| **GET** | `/ready`, `/api/ready` | None | Public | None | N/A | N/A | Readiness probe returning 200 (connected) or 503 (disconnected) |

---

## 2. In-Depth Security Verification Findings

### A. Privacy & User Identity Protection
- **No Personal Data Leakage**: User queries populate only whitelisted fields (`name`, `college`). Email, phone, and password hashes are never exposed on public event, incident, or zone endpoints.
- **Attendee Anonymity in Operations & Analytics**:
  - Attendee incident reports only reveal volunteer phone numbers if the volunteer explicitly opted in via `shareVolunteerPhone: true`.
  - The `PackDownload` collection tracks downloads by computing a SHA-256 digest of the user's ID (`userHash`), preventing deanonymization while ensuring accurate download telemetry.

### B. Hidden Events 404 Protection
- In accordance with the project brief, events in `draft` state, foreign college events, and private events return **404 Not Found** (not 403 Forbidden) to unauthorized users.
- This rule is enforced consistently across all sub-resources:
  - Event detail (`/api/events/:id`)
  - Schedule (`/api/events/:id/schedule`)
  - Sub-events & FAQs (`/api/events/:id/subevents`, `/api/events/:id/faqs`)
  - Documents & downloads (`/api/events/:id/documents/:docId/download`)
  - Map & zones (`/api/events/:id/zones`)
  - Incident submission (`/api/incidents`)
  - Socket room subscription (`join:event`)

### C. File Storage & Upload Hardening
- **No Public Storage Directory**: Uploaded files are stored in `server/storage/`, outside the Express static serving path.
- **Controlled Streaming via Controller**: Documents are served exclusively through `downloadDocument` (`GET /api/events/:id/documents/:docId/download`), which verifies:
  1. Event exists and is visible to the requester via `canViewEvent`.
  2. If document is marked `registered-only`, verifies user has a confirmed registration or is event staff.
- **Upload Hardening (`storage.service.js`)**:
  - Whitelist of permitted MIME types: `application/pdf`, `image/png`, `image/jpeg`, `image/webp`, `text/plain`.
  - Max file size capped at 10 MB.
  - Path traversal protection: `sanitizeFileName` strips directory separators (`/`, `\`) and non-alphanumeric characters, storing files under random UUID keys (`crypto.randomUUID()`).

### D. JWT & Authentication Configuration
- **Secret Strength Enforcement**: `server/src/config/env.js` validates that `JWT_SECRET` is at least 32 characters long. In `NODE_ENV=production`, the server refuses to boot if `JWT_SECRET` is the default example or under 32 characters.
- **Audience Enforcement**: Tokens issue an `aud` claim (`'attendee'` or `'organizer'`). The `protectAttendee` middleware rejects organizer tokens on attendee routes, and `protectOrganizer` rejects attendee tokens on organizer routes.
- **Session Revocation (`tokenVersion`)**: The user model tracks `tokenVersion`. Incrementing `tokenVersion` immediately invalidates all issued JWTs for that account upon reload.
- **Account State Check**: Deactivated accounts (`isActive: false`) are rejected at the middleware level on every authenticated request.

### E. Password Security & Rules
- **Minimum Length & Hashing**: All passwords require minimum 8 characters and are hashed using `bcryptjs` with salt round cost `12`.
- **JSON Stripping**: `userSchema.methods.toJSON` removes `password` before any serialization.
- **Invitation Hashing**: Organizer invite tokens and email verification tokens are stored as SHA-256 hashes in MongoDB; plaintext tokens exist only in the one-time link delivered to the user.

### F. Email Enumeration Protection
- **`resendVerification`**: Always returns `"If an account exists with this email address, a verification link has been sent."` regardless of whether the email was found in the database.
- **`login` & `organizerLogin`**: Always returns generic `"Invalid credentials"` for non-existent users, wrong passwords, or wrong portal audience.

### G. Helmet & Content Security Policy (CSP)
- The server employs `helmet()` configured with a strict Content Security Policy allowing:
  - `defaultSrc: ["'self'"]`
  - `scriptSrc: ["'self'", "'unsafe-inline'"]` (for PWA service worker and Vite bundle)
  - `styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com', 'https://fonts.googleapis.com']`
  - `imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org', 'https://unpkg.com']`
  - `fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:']`
  - `connectSrc: ["'self'", CLIENT_URL, 'ws:', 'wss:']`
  - `objectSrc: ["'none'"]`
  - `upgradeInsecureRequests` enforced in production.

### H. CORS Configuration
- CORS is strictly locked to `process.env.CLIENT_URL` (with localhost allowance in development). In production, wildcard origins are rejected.

### I. Cookie vs localStorage Analysis
- **Current Architecture**: The application stores JWT tokens in `localStorage`.
- **Threat Vector**: `localStorage` is accessible to JavaScript running within the origin, meaning any Cross-Site Scripting (XSS) vulnerability could allow an attacker to exfiltrate the token.
- **Mitigations Implemented**:
  1. Strict Content-Security-Policy (CSP) preventing execution of unauthorized external scripts.
  2. Complete avoidance of `dangerouslySetInnerHTML` in the React frontend codebase.
  3. Input sanitization on incident and announcement creation stripping `<script>` and HTML tags.
  4. Short token lifespan (`JWT_EXPIRES_IN`) and database-backed `tokenVersion` revocation.
- **Future Production Recommendation**: Move JWT tokens to `httpOnly`, `Secure`, `SameSite=Strict` cookies paired with a double-submit CSRF token header for sensitive state mutations.

### J. Logging Hygiene & Structured Logging
- The custom structured logger (`server/src/services/logger.service.js`) recursively scrubs sensitive metadata keys (`password`, `token`, `secret`, `jwt`, `authorization`, `cookie`, `privateKey`) from log payloads before outputting JSON (production) or formatted text (development).
- `app.use(requestLogger)` records HTTP requests, status codes, and execution durations without logging request bodies containing credentials.

### K. Dependency Vulnerability Audit (`npm audit`)
- **Server**: Ran `npm --prefix server audit fix`. All dependencies updated; **0 vulnerabilities reported**.
- **Client**: Ran `npm --prefix client audit`. Reported 4 low-severity build-time vulnerabilities in transitive dependency `deepmerge` used inside `@rollup/plugin-node-resolve` -> `workbox-build` -> `vite-plugin-pwa`. Fixing this requires `--force` which would downgrade `vite-plugin-pwa` from 2.0 to 0.2 (breaking change). Because `deepmerge` only executes during Vite build-time on developer machines and never in the browser runtime, it poses zero threat to end-user sessions and is kept pinned.

### L. Socket.IO Authorization
- `setupSocketHandlers` in `server/src/socket/socketHandlers.js` performs fresh database lookups for each socket event:
  - `join:event`: Checks `canViewEvent` for the authenticated user and event.
  - `join:event:ops`: Verifies user has staff permissions (`incident:view` or `zone:manage`) or system admin privileges before joining the operations room.
  - Sockets automatically leave previous rooms on disconnect or event switch.

### M. Rate Limiting Matrix
| Endpoint Category | Window | Limit | Response |
| :--- | :--- | :--- | :--- |
| `/api/auth/register` | 15 mins | 20 attempts | 429 Too Many Requests |
| `/api/auth/login` | 15 mins | 20 attempts | 429 Too Many Requests |
| `/api/organizer/auth/login` | 15 mins | 20 attempts | 429 Too Many Requests |
| `/api/auth/verify-email` | 15 mins | 15 attempts | 429 Too Many Requests |
| `/api/auth/resend-verification` | 15 mins | 15 attempts | 429 Too Many Requests |
| `/api/sync` | 1 min | 60 requests | 429 Sync rate limit exceeded |
| `/api/incidents` (create) | 5 mins | 20 per user | 429 Incident rate limit exceeded |
| Body size limit | Request | 1 MB | 413 Payload Too Large |

---

## 3. Security Regression Test Suite Summary

The test file [`server/tests/prompt10_security_regression.test.js`](file:///d:/EventOS_MERN/EventOS_MERN/server/tests/prompt10_security_regression.test.js) verifies resistance against all attack vectors:

- `strips injected role and college fields; forces attendee role and null college` — **PASS**
- `rejects attendee token on organizer endpoints` — **PASS**
- `returns 404 when attendee from College A attempts to view College B college-scoped event` — **PASS**
- `rejects organizer of College A from modifying College B event with 403` — **PASS**
- `IDOR Incident: blocks attendee A from reading or modifying attendee B incident` — **PASS**
- `IDOR Document: returns 404 for registered-only document when user is not registered` — **PASS**
- `IDOR Zone: prevents organizer A from modifying zone of College B` — **PASS**
- `IDOR SubEvent: prevents organizer A from deleting sub-event of event B` — **PASS**
- `disallows modifying protected user attributes via PUT /api/auth/me` — **PASS**
- `strips organizer, college, status from event update payload` — **PASS**
- `rejects operator injection in login credentials with 400 validation error` — **PASS**
- `rejects non-hex ObjectId query parameters with 400` — **PASS**
- `returns 413 Payload Too Large when request body exceeds size limit` — **PASS**
- `rejects ticket QR payload with invalid or forged signature` — **PASS**

