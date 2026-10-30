# EventOS State Before Core Flow Implementation

**Audit Date:** October 30, 2026  
**Scope:** Complete codebase baseline audit before implementing core organizer self-signup, non-destructive demo seed, dual-portal authentication, and comprehensive event registration.

---

## 1. Server Routes Audit

| Method | Path | Route File | Middleware / Guard | Actual Status |
| :--- | :--- | :--- | :--- | :--- |
| **GET** | `/health`, `/api/health` | `app.js` | None (Public) | 200 OK |
| **GET** | `/ready`, `/api/ready` | `app.js` | None (Public) | 200 OK (503 if DB down) |
| **POST** | `/api/auth/register` | `auth.routes.js` | `authLimiter`, `validate(registerSchema)` | 201 Created / 400 Bad Request |
| **POST** | `/api/auth/login` | `auth.routes.js` | `authLimiter`, `validate(loginSchema)` | 200 OK / 401 Unauthorized |
| **POST** | `/api/auth/verify-email` | `auth.routes.js` | `verificationLimiter`, `validate(verifyEmailSchema)` | 200 OK / 400 Bad Request |
| **POST** | `/api/auth/resend-verification` | `auth.routes.js` | `verificationLimiter`, `validate(resendVerificationSchema)` | 200 OK |
| **GET** | `/api/auth/me` | `auth.routes.js` | `protectAttendee` | 200 OK / 401 Unauthorized |
| **PUT** | `/api/auth/me` | `auth.routes.js` | `protectAttendee`, `validate(updateMeSchema)` | 200 OK / 400 Bad Request |
| **POST** | `/api/organizer/auth/login` | `organizerAuth.routes.js` | `authLimiter`, `validate(loginSchema)` | 200 OK / 401 Unauthorized |
| **POST** | `/api/organizer/auth/accept-invite` | `organizerAuth.routes.js` | `validate(acceptInviteSchema)` | 200 OK / 400 Bad Request |
| **GET** | `/api/organizer/auth/me` | `organizerAuth.routes.js` | `protectOrganizer` | 200 OK / 401 Unauthorized |
| **GET** | `/api/events` | `event.routes.js` | Optional auth | 200 OK |
| **GET** | `/api/events/:id` | `event.routes.js` | Optional auth | 200 OK / 404 Not Found |
| **POST** | `/api/events/:id/register` | `event.routes.js` | `protectAttendee` | 201 Created / 400 / 403 / 404 |
| **DELETE** | `/api/events/:id/register` | `event.routes.js` | `protectAttendee` | 200 OK / 404 Not Found |
| **GET** | `/api/events/:id/pack` | `event.routes.js` | Optional auth | 200 OK / 404 Not Found |
| **GET** | `/api/events/:id/schedule` | `event.routes.js` | Optional auth | 200 OK / 404 Not Found |
| **GET** | `/api/events/:id/zones` | `event.routes.js` | Optional auth | 200 OK / 404 Not Found |
| **GET** | `/api/events/:id/announcements` | `event.routes.js` | Optional auth | 200 OK / 404 Not Found |
| **GET** | `/api/events/:id/faqs` | `event.routes.js` | Optional auth | 200 OK / 404 Not Found |
| **GET** | `/api/events/:id/contacts` | `event.routes.js` | Optional auth | 200 OK / 404 Not Found |
| **GET** | `/api/events/:id/documents` | `event.routes.js` | Optional auth | 200 OK / 404 Not Found |
| **GET** | `/api/events/:id/documents/:docId/download` | `event.routes.js` | Optional auth + reg check | 200 OK / 404 Not Found |
| **POST** | `/api/events/:id/assistant` | `event.routes.js` | Optional auth + assistantLimiter | 200 OK / 404 Not Found |
| **POST** | `/api/events/:id/assistant/feedback` | `event.routes.js` | Optional auth | 200 OK / 400 Bad Request |
| **GET** | `/api/organizer/events` | `organizerEvent.routes.js` | `protectOrganizer` | 200 OK / 401 Unauthorized |
| **POST** | `/api/organizer/events` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('event:create')` | 201 Created / 400 Bad Request |
| **GET** | `/api/organizer/events/:id` | `organizerEvent.routes.js` | `protectOrganizer` | 200 OK / 403 / 404 |
| **PUT** | `/api/organizer/events/:id` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('event:edit')` | 200 OK / 400 / 403 / 404 |
| **PATCH** | `/api/organizer/events/:id/status` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('event:publish')` | 200 OK / 400 / 403 / 404 |
| **PATCH** | `/api/organizer/events/:id/visibility` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('event:visibility')` | 200 OK / 400 / 403 / 404 |
| **POST** | `/api/organizer/events/:id/staff` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('staff:manage')` | 201 Created / 400 / 403 / 404 |
| **DELETE** | `/api/organizer/events/:id/staff/:userId` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('staff:manage')` | 200 OK / 400 / 403 / 404 |
| **GET** | `/api/organizer/events/:id/audit` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('audit:view')` | 200 OK / 403 / 404 |
| **GET** | `/api/organizer/events/:id/analytics` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('analytics:view')` | 200 OK / 403 / 404 |
| **GET** | `/api/organizer/events/:id/roster` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('checkin:scan')` | 200 OK / 403 / 404 |
| **GET** | `/api/organizer/events/:id/registrations` | `organizerEvent.routes.js` | `protectOrganizer` | 200 OK / 403 / 404 |
| **GET** | `/api/organizer/events/:id/registrations/export` | `organizerEvent.routes.js` | `protectOrganizer` | 200 OK / 403 / 404 |
| **POST** | `/api/organizer/events/:id/documents` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('content:manage')` | 201 Created / 400 / 403 |
| **DELETE** | `/api/organizer/events/:id/documents/:docId` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('content:manage')` | 200 OK / 404 Not Found |
| **POST** | `/api/organizer/events/:id/subevents` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('schedule:manage')` | 201 Created / 400 / 403 |
| **DELETE** | `/api/organizer/events/:id/subevents/:subId` | `organizerEvent.routes.js` | `protectOrganizer`, `requirePermission('schedule:manage')` | 200 OK / 404 Not Found |
| **GET** | `/api/me/incidents` | `me.routes.js` | `protectAttendee` | 200 OK / 401 Unauthorized |
| **GET** | `/api/me/assignments` | `me.routes.js` | `protectAttendee` | 200 OK / 401 Unauthorized |
| **GET** | `/api/me/registrations` | `me.routes.js` | `protectAttendee` | 200 OK / 401 Unauthorized |
| **POST** | `/api/incidents` | `incident.routes.js` | `protectAttendee` | 201 Created / 400 Bad Request |
| **GET** | `/api/incidents/:id` | `incident.routes.js` | Authenticated | 200 OK / 403 / 404 |
| **PATCH** | `/api/incidents/:id/status` | `incident.routes.js` | Authenticated | 200 OK / 409 Conflict |
| **PATCH** | `/api/incidents/:id/assign` | `incident.routes.js` | `protectOrganizer`, `requirePermission('incident:assign')` | 200 OK / 400 / 409 |
| **PATCH** | `/api/incidents/:id/escalate` | `incident.routes.js` | `protectOrganizer`, `requirePermission('incident:assign')` | 200 OK / 400 Bad Request |
| **GET** | `/api/zones` | `zone.routes.js` | Optional auth | 200 OK / 404 Not Found |
| **POST** | `/api/zones` | `zone.routes.js` | `protectOrganizer`, `requirePermission('zone:manage')` | 201 Created / 400 Bad Request |
| **PATCH** | `/api/zones/:id/status` | `zone.routes.js` | `protectOrganizer`, `requirePermission('zone:manage')` | 200 OK / 400 Bad Request |
| **POST** | `/api/sync` | `sync.routes.js` | `syncLimiter`, Authenticated | 200 OK / 400 Bad Request |
| **GET** | `/api/qr/ticket` | `qr.routes.js` | `protectAttendee` | 200 OK / 404 Not Found |
| **GET** | `/api/admin/colleges` | `admin.routes.js` | `protectOrganizer`, `requireAdmin` | 200 OK / 403 Forbidden |
| **POST** | `/api/admin/colleges` | `admin.routes.js` | `protectOrganizer`, `requireAdmin` | 201 Created / 400 Bad Request |
| **POST** | `/api/admin/organizers/invite` | `admin.routes.js` | `protectOrganizer`, `requireAdmin` | 201 Created / 400 Bad Request |
| **GET** | `/api/admin/audit` | `admin.routes.js` | `protectOrganizer`, `requireAdmin` | 200 OK / 403 Forbidden |

---

## 2. Client Routes Audit (`client/src/App.jsx`)

| Route Path | Component | Guard / Protection | Load Status |
| :--- | :--- | :--- | :--- |
| `/login` | `LoginPage` | Public | Loads (Eager) |
| `/register` | `RegisterPage` | Public | Loads (Eager) |
| `/verify-email` | `VerifyEmailPage` | Public | Loads (Eager) |
| `/organizer/login` | `OrganizerLoginPage` | Public | Loads (Lazy) |
| `/organizer/accept-invite` | `AcceptInvitePage` | Public | Loads (Lazy) |
| `/organizer` | Redirect | None | Redirects to `/organizer/dashboard` |
| `/organizer/dashboard` | `DashboardPage` | `OrganizerLayout` | Redirects to `/organizer/login` if unauthenticated; Loads when authed |
| `/organizer/events/new` | `EventWizardPage` | `OrganizerLayout` | Redirects to `/organizer/login` if unauthenticated; Loads when authed |
| `/organizer/events/:id` | `EventWorkspacePage` | `OrganizerLayout` | Redirects to `/organizer/login` if unauthenticated; Loads when authed |
| `/organizer/events/:id/:tab` | `EventWorkspacePage` | `OrganizerLayout` | Redirects to `/organizer/login` if unauthenticated; Loads when authed |
| `/organizer/ops` | `LegacyOrganizerOps` | `OrganizerLayout` | Redirects to `/organizer/login` if unauthenticated; Loads when authed |
| `/organizer/admin/colleges` | `AdminCollegesPage` | `OrganizerLayout` + `isAdmin` | Redirects if not admin; Loads when authed admin |
| `/` | `HomePage` | Public (Attendee Layout) | Loads (Eager) |
| `/events` | `EventsPage` | Public (Attendee Layout) | Loads (Lazy) |
| `/events/:id` | `EventDetailPage` | Public (Attendee Layout) | Loads (Lazy) |
| `/events/:id/schedule` | `SchedulePage` | Public (Attendee Layout) | Loads (Lazy) |
| `/events/:id/map` | `EventMapPage` | Public (Attendee Layout) | Loads (Lazy) |
| `/events/:id/info` | `EventInfoPage` | Public (Attendee Layout) | Loads (Lazy) |
| `/events/:id/report` | `ReportIncidentPage` | `ProtectedRoute` | Redirects to `/login` if unauthenticated; Loads when authed |
| `/events/:id/pack` | `EventPackPage` | `ProtectedRoute` | Redirects to `/login` if unauthenticated; Loads when authed |
| `/my-tickets` | `MyTicketPage` | `ProtectedRoute` | Redirects to `/login` if unauthenticated; Loads when authed |
| `/my-ticket` | Redirect | None | Redirects to `/my-tickets` |
| `/profile` | `ProfilePage` | `ProtectedRoute` | Redirects to `/login` if unauthenticated; Loads when authed |
| `/scan` | `QRScannerPage` | Public (Attendee Layout) | Loads (Lazy) |
| `/report-incident` | `ReportIncidentPage` | `ProtectedRoute` | Redirects to `/login` if unauthenticated; Loads when authed |
| `/my-reports` | `MyReportsPage` | `ProtectedRoute` | Redirects to `/login` if unauthenticated; Loads when authed |
| `/volunteer` | `VolunteerPortalPage` | `ProtectedRoute` | Redirects to `/login` if unauthenticated; Loads when authed |
| `/volunteer/:eventId` | `VolunteerPortalPage` | `ProtectedRoute` | Redirects to `/login` if unauthenticated; Loads when authed |
| `/assignments` | `VolunteerPortalPage` | `ProtectedRoute` | Redirects to `/login` if unauthenticated; Loads when authed |
| `/incidents/:id` | `IncidentDetailPage` | `ProtectedRoute` | Redirects to `/login` if unauthenticated; Loads when authed |
| `/dashboard` | Redirect | None | Redirects to `/organizer/dashboard` |
| `/events/create` | Redirect | None | Redirects to `/organizer/events/new` |
| `*` | Catch-all | None | Redirects to `/` |

---

## 3. Explicit Root Cause of Organizer Login Failure

### Observed Behavior
Attempting to log in as `organizer@apex.example` via `POST /api/organizer/auth/login` returns:
`HTTP 401 Unauthorized: {"success":false,"message":"Invalid credentials"}`.

### Root Cause Analysis
1. **Account Non-Existence**: The database does NOT have an account with the email `organizer@apex.example`.
2. **Discrepancy Between Docs, Seeds, and UI**:
   - `server/src/seed.js` seeded accounts under `a.edu.example` (`organizer@a.edu.example`, `kenji.ops@a.edu.example`), `b.edu.example` (`organizer@b.edu.example`), and `admin@system.test`.
   - `OrganizerLoginPage.jsx` displayed demo buttons for `admin@system.test` and `organizer@a.edu.example`.
   - The user expectation and project brief reference `organizer@apex.example` under Apex University (`apex.example`).
3. **No Organizer Self-Registration**:
   - The organizer portal had no sign-up route or endpoint (`/organizer/signup` or `POST /api/organizer/auth/register`).
   - The login page text explicitly stated: `"Organizer accounts are created exclusively by invitation from institutional administrators."`
4. **Dual-Portal Login Block**:
   - `POST /api/auth/login` strictly enforced `if (user.role !== 'attendee') return res.status(401)`. This prevented organizers and admins from logging in as attendees using their existing accounts.

---

## 4. Inventory of Existing Event Registration Code & Gaps

### What Already Exists:
1. **Models**:
   - `server/src/models/Registration.model.js`: Has `event`, `user`, `status` (`registered`, `cancelled`, `waitlisted`), `ticketId`, `checkedInAt`.
   - `server/src/models/Event.model.js`: Has `registration: { mode, externalUrl, opensAt, closesAt, eligibility, maxAttendees }`.
2. **Backend Controllers & Routes**:
   - `POST /api/events/:id/register`: Basic attendee registration with verified email check and atomic capacity check.
   - `DELETE /api/events/:id/register`: Cancels registration (`status = 'cancelled'`).
   - `GET /api/me/registrations`: Fetches user's registrations.
   - `GET /api/organizer/events/:id/registrations`: Paginated list of event registrations with search by ticket ID or user name.
   - `GET /api/organizer/events/:id/registrations/export`: CSV export.
3. **Frontend**:
   - `EventDetailPage.jsx`: Shows registration status, external registration button, or internal "Register for Event" button.
   - `TabRegistrations.jsx`: Organizer workspace tab displaying registration roster and CSV export.

### What is Missing / Needs Implementation:
1. **Organizer Registration & Onboarding**:
   - `POST /api/organizer/auth/register`: Endpoint supporting `ORGANIZER_SIGNUP_MODE` (`open` | `approval` | `invite`).
   - College derivation from institutional email domain on signup; free-mail domains (`gmail.com`, etc.) designated as independent.
   - Client routes and pages: `/organizer/signup`, `/organizer/verify-email`, `/organizer/forgot-password`, `/organizer/reset-password`.
   - Attendee `/forgot-password` and `/reset-password`.
   - Dual-portal login: `POST /api/auth/login` allowing organizers/admins to log in with `aud: 'attendee'`.
   - `POST /api/auth/become-organizer`: In-app upgrade for verified attendees.
   - CLI script `npm run create-admin` (`server/scripts/create-admin.js`).
2. **Custom Registration Questions & Workflow**:
   - Support for custom questions in `Event.registration.questions` (`id`, `label`, `type`, `required`, `options`, `maxLength`).
   - Storage of answers in `Registration.answers` (`questionId`, `questionLabel`, `answer`).
   - `waitlistEnabled`, `approvalRequired`, `cancellationAllowedUntil`.
   - Status updates (`PATCH /api/organizer/events/:id/registrations/:regId/status`) with approval / rejection / manual waitlist promotion.
   - Auto-promotion from waitlist when an active registration is cancelled.
   - UI modal on `EventDetailPage.jsx` to answer custom questions before registering.
   - Non-destructive demo seed (`npm run seed:demo`) creating `organizer@apex.example`, `admin@apex.example`, and Apex University.

