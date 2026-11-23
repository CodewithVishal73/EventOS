# EventOS Technical Documentation
## Comprehensive Architecture, Security Safeguards & Database Design Specification

---

### Executive Summary
EventOS is a full-stack, enterprise-grade event operating system tailored for campuses, hackathons, conferences, and festivals. It combines an Express.js ES-module REST & WebSockets backend with a React 19 Progressive Web App (PWA) frontend. The system is designed with dual-portal isolation (Attendee vs Organizer), multi-layered rate limiting, cryptographic token security, offline sync ledgers, and a domain-driven database architecture composed of 31 Mongoose models.

---

### 1. File Structure Overview

EventOS uses a decoupled full-stack architecture with an Express + MongoDB backend and a React (Vite) Single Page Application (PWA) frontend:

```text
EventOS/
├── client/                               # Frontend Single Page App (React 19 + Vite 8)
│   ├── src/
│   │   ├── __tests__/                   # Vitest unit & integration tests
│   │   ├── components/                  # Shared domain components (Navbar, ProtectedRoute, etc.)
│   │   ├── config/                      # Client configuration (features.js, env)
│   │   ├── context/                     # React Context (AuthContext, ToastContext)
│   │   ├── hooks/                       # Custom React hooks (useAuth, useOffline, usePush)
│   │   ├── lib/                         # Axios API instance with interceptors (api.js)
│   │   ├── organizer/                   # Organizer portal views & wizard components
│   │   │   ├── components/              # Sub-components, checklists, skeleton loaders
│   │   │   └── pages/                   # Wizard, workspace tabs (Details, Agenda, Registrants)
│   │   ├── pages/                       # Attendee pages & Admin dashboards
│   │   │   ├── EventsPage.jsx           # Public event catalog with Free/Paid filters & RSVP
│   │   │   ├── EventDetailPage.jsx      # Admission details, ticket checkout modal, map
│   │   │   ├── organizer/               # MasterAdminSettingsPage (unified admin center)
│   │   │   └── Auth pages (Login, Register, ForgotPassword, ResetPassword)
│   │   ├── styles/                      # Design system tokens, category themes, resets
│   │   └── ui/                          # Design primitives (Button, Pill, FormField, Modal)
│   └── vite.config.js                   # Vite config with PWA plugin & proxy
│
└── server/                               # Backend REST & Realtime API (Node.js ES modules)
    ├── src/
    │   ├── app.js                       # Express app assembly, global middleware & HTTP server
    │   ├── config/                      # Environment schema validation (Zod) & DB connection
    │   ├── controllers/                 # Business logic handlers (auth, events, admin, notifications)
    │   ├── middleware/                  # Auth guards, role checks, rate limiters, validation
    │   ├── models/                      # 31 Mongoose data models
    │   ├── routes/                      # REST endpoints organized by domain
    │   ├── services/                    # Mailer, audit logger, college resolver, socket handlers
    │   ├── socket/                      # Socket.IO live notifications, check-ins, event updates
    │   └── validators/                  # Joi & Zod request body schemas
    └── tests/                           # Vitest server test suites (46 integration tests)
```

---

### 2. Middlewares Used

| Middleware | File / Package | Purpose |
| :--- | :--- | :--- |
| **`helmet`** | `app.js` | Configures strict HTTP security headers and Content Security Policy (CSP). |
| **`cors`** | `app.js` | Dynamic origin validation (restricts browser requests to configured client origin). |
| **`express.json` / `urlencoded`** | `app.js` | Parses JSON request bodies with an explicit `10mb` limit for ticket/asset payloads. |
| **`requestLogger`** | `logger.service.js` | Structured HTTP request & latency logging with sensitive credential redaction. |
| **`protectAttendee`** | `auth.middleware.js` | Validates attendee JWTs and rejects organizer tokens. |
| **`protectOrganizer`** | `auth.middleware.js` | Validates organizer JWTs; strictly forbids attendees from accessing organizer operations. |
| **`requireAdmin`** | `auth.middleware.js` | Restricts access to platform admins or verified superadmins. |
| **`requirePermission`** | `permission.middleware.js` | RBAC middleware verifying granular permissions (`notify:send`, `checkin:scan`, `ops:manage`). |
| **`validate`** | `validate.middleware.js` | Validates inbound request bodies against Zod/Joi schemas before reaching controllers. |
| **`objectIdValidator`** | `app.js` | Rejects malformed 24-hex MongoDB IDs upfront with HTTP 400. |

---

### 3. CORS Configuration

Located in `app.js`:
- **Dynamic Origin Check:** Compares the request origin against `process.env.CLIENT_URL` (defaults to `http://localhost:5173`).
- **Development Flexibility:** In non-production environments, allows any local development port (`origin.startsWith('http://localhost:')`).
- **Credentials Allowed:** `credentials: true` enables authenticated cookies and authorization headers across origins.
- **Socket.IO CORS:** Socket server synchronizes with the same origin and allowed HTTP methods.

---

### 4. Rate Limiting Strategy

Built with `express-rate-limit` using custom window intervals and max thresholds:

- **`authLimiter`:** 15-minute window, max 20 attempts. Applied to `/api/auth/login`, `/api/auth/register`, `/api/auth/forgot-password`, `/api/organizer-auth/login`. Prevents credential stuffing and brute-force attacks.
- **`verificationLimiter`:** 15-minute window, max 15 requests. Protects `/api/auth/resend-verification` and verification endpoints from email flooding.
- **`syncLimiter`:** 1-minute window, max 60 operations. Enforces rate limits on offline delta synchronization.
- **`assistantLimiter`:** 15-minute window, max 30 calls. Restricts AI query endpoints.
- **`notificationSendLimiter`:** 10-minute window, max 10 broadcasts. Prevents mass spamming through organizer announcement dispatches.
- **`emergencyBroadcastLimiter`:** Enforces a minimum cooldown and a 2-step confirmation token requirement for campus-wide emergency notifications.

---

### 5. Security & Guardrails

- **Password Security:** Passwords hashed with `bcrypt` at a cost factor of 12. Passwords are never returned in JSON queries (`select: false`).
- **Dual-Portal Auth Guard:** Strict isolation between attendee and organizer portals. An attendee token cannot access organizer workspace routes; organizer accounts cannot sign in through the public attendee portal.
- **Session Revocation via `tokenVersion`:** Changing a password or resetting credentials increments the user's `tokenVersion`, instantly invalidating all previously issued JWTs.
- **Cryptographic Token Hashing:** Email verification and password reset tokens use `crypto.randomBytes(32).toString('hex')`. Only the SHA-256 hash (`tokenHash`) is stored in MongoDB, ensuring tokens cannot be leaked from database backups.
- **CSV Formula Injection Prevention:** When organizers export registrants or attendance sheets, fields starting with `=`, `+`, `-`, `@`, `\t`, or `\r` are sanitized by prepending a single quote (`'`).
- **Credential Masking & Audit Logging:** In the Master Admin panel, passwords, secret keys, and webhook secrets are masked (`••••••••`). The audit logging service (`auditLog.service.js`) sanitizes request payloads, stripping tokens and secret keys prior to persistence.
- **Content Security Policy (CSP):** Strict script, style, image, and WebSocket connection sources configured via `helmet`.

---

### 6. Database Models & Schema Design (MongoDB / Mongoose)

The system runs on MongoDB using Mongoose, organized into 6 core domains (31 models total):

#### Domain 1: Identity & Access
- **`User`:** Identity profile (email, hashed password, role: `attendee | organizer | admin`, `emailVerifiedAt`, `tokenVersion`, `college` ref).
- **`College`:** Educational institutions, domains (e.g. `@jklu.edu.in`), verification status.
- **`EmailVerification`:** SHA-256 token hashes, expiration timestamps, single-use tracking.
- **`OrganizerInvite`:** Campus team invitations with institutional validation.

#### Domain 2: Events & Admissions
- **`Event`:** Main event document (name, dates, venue, coordinates, categories, capacity, `isPaid`, `price`, `currency`, `customQuestions`, `status: 'published' | 'draft'`).
- **`SubEvent`:** Sessions, workshops, track schedules inside a parent event.
- **`Registration`:** Ticket passes, QR codes, custom answers, check-in timestamps, and payment tracking (`paymentStatus: 'free' | 'completed'`, `paymentId`, `amountPaid`, `currency`).
- **`EventAccess`:** Visibility control (public vs internal vs college-restricted).

#### Domain 3: Operations & Safety
- **`Incident`:** Real-time safety dispatch (title, priority: `low | medium | high | urgent`, status: `reported | investigating | resolved`, geo-location).
- **`Volunteer` / `EventStaff`:** On-ground team members with granular permission roles (`checkin:scan`, `notify:send`, `ops:manage`).
- **`Zone`:** Geofenced venue operational zones for crowd control and staff assignment.

#### Domain 4: Notifications & Messaging
- **`Notification`:** Event updates, announcements, safety warnings.
- **`UserNotification`:** Fan-out delivery records per attendee with read state (`readAt`) and push status.
- **`NotificationPreference`:** Attendee notification category mutes and quiet hour windows.
- **`PushSubscription`:** Web Push API VAPID endpoints and keys (`p256dh`, `auth`).

#### Domain 5: Wayfinding & Maps
- **`Place`:** Campus points of interest, facilities, first-aid, stages.
- **`MapNode` / `MapEdge`:** Indoor and outdoor graph wayfinding nodes and path segments.
- **`MapOverlay`:** GeoJSON spatial boundaries and floor plan layers.

#### Domain 6: System Configuration, Offline Sync & Audit
- **`PlatformSettings`:** Singleton document storing platform-wide Stripe API credentials, Zoho/SMTP mail server config, and customizable email templates.
- **`AuditLog`:** Immutable trail of system changes with user refs, IP addresses, and state diffs.
- **`SyncOperation`:** Idempotent client-server synchronization log for offline packs.
- **`EventDocument` / `Announcement` / `Contact` / `Faq` / `EventUpdate`:** Supplementary event resources, FAQs, downloadable guides, and timeline feeds.
- **`PackDownload` / `UserAgendaItem` / `AssistantFeedback`:** Offline pack telemetry, personal attendee schedules, and feedback logs.

---

### 7. Zoho Mail SMTP Integration Summary
All system transactional emails (verification, password resets, ticket QR codes, organizer team invitations, incident alerts) are unified under the dynamic SMTP relay. The Master Admin panel provides 1-click presets for Zoho Personal / Free (`smtp.zoho.in:465` SSL) and Zoho Workplace (`smtppro.zoho.in:465` SSL), with automatic From-address alignment to prevent relay rejections.
