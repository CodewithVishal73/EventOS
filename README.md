# EventOS — Event Operations & Offline Pass Platform

EventOS is an event management and operations platform designed for organizations, conferences, exhibitions, festivals, and technical gatherings. It provides a dual-portal architecture that separates attendee discovery and free pass registration from organizer workspace operations, backed by cryptographic offline event packs, a real-time incident dispatch command center, and an immutable audit trail.

---

## Key Capabilities by Portal

### 1. Attendee Portal (`/`, `/events`, `/ticket/:id`, `/notifications`)
- **Event Discovery**: Browse published events with full-text search, category filters, date ranges, and organization affiliation filters.
- **Strict Privacy & 404 Protection**: Hidden events, drafts, and restricted events return `404 Not Found` (never revealing event existence), preventing data leakage.
- **Signed Offline Event Pack**: One-click download of the complete event snapshot (schedule, venue layout, FAQs, rules, contacts, announcements) cached locally in IndexedDB. Fully functional offline without an active network connection.
- **Cryptographic Digital Passes**: Compact signed QR tickets verified offline on device using WebCrypto and ECDSA P-256 public keys.
- **Incident Reporting**: Real-time reporting with location tags, priority levels, masked volunteer contact privacy, and offline queuing.
- **In-App & Push Notifications**: Real-time event announcements, schedule change alerts, urgent notifications, and personal notification preferences.

### 2. Organizer Command Center (`/organizer/*`)
- **Workspace Navigation & Role-Based Tabs**: Granular access control based on user's assigned role in the event (`owner`, `editor`, `ops`, `volunteer`, `viewer`).
- **Event Creation Wizard**: Multi-step event authoring with organization attribution, interactive coordinate placement, and pre-publish validation.
- **Real-Time Operations Command Center**: Live WebSocket incident feed with sound alerts, volunteer suggestions ranked by zone proximity and workload, and a 5-stage transition state machine (`reported` -> `assigned` -> `accepted` -> `on-the-way` -> `arrived` -> `resolved`).
- **Venue & Zone Management**: Monitor crowd distribution and zone statuses (`normal`, `warning`, `critical`) with chronological status history.
- **Append-Only Security Audit Log**: Immutable record of all mutations with field-level before/after diffs, IP hashing, secret scrubbing, and CSV export.
- **Operational Analytics**: Telemetry reporting registration velocity, gate check-in peak hours, average/median response times, and volunteer workload.

### 3. Volunteer Field Experience (`/volunteer`, `/assignments`)
- **Duty Dashboard**: Live duty list, one-click state progression (`Accept` -> `On The Way` -> `Arrive` -> `Resolve`), and personal availability toggling (`available`, `busy`, `offline`).

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, React Router v7, Modern CSS Design Tokens |
| **Offline & PWA** | `vite-plugin-pwa` (Workbox Service Worker), IndexedDB (`idb`), WebCrypto API |
| **Hardware & Maps** | `html5-qrcode`, `qrcode`, Leaflet & `react-leaflet` |
| **Backend API** | Node.js (ES Modules), Express 4 |
| **Database** | MongoDB & Mongoose 8 (Compound & Text Indexes) |
| **Real-Time Dispatch**| Socket.IO (Authenticated rooms: `event:${id}`, `event:${id}:ops`) |
| **Security & Crypto** | ECDSA P-256 (`node:crypto` + WebCrypto), bcryptjs, jsonwebtoken, Helmet (CSP), express-rate-limit, Zod |
| **Testing & Quality**| Vitest, Supertest, mongodb-memory-server, @testing-library/react, oxlint |

---

## Roles & Permissions Matrix

Account roles (`User.role`): `attendee`, `organizer`, `admin`.  
*Note: Account roles are strictly enforced per portal route. One email corresponds to one account type.*

Event Staff Permissions:

| Permission | Owner | Editor | Ops | Volunteer | Viewer | Admin |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `event:edit` | Yes | Yes | No | No | No | Yes |
| `event:publish` | Yes | Yes | No | No | No | Yes |
| `event:visibility` | Yes | Yes | No | No | No | Yes |
| `schedule:manage` | Yes | Yes | No | No | No | Yes |
| `content:manage` | Yes | Yes | No | No | No | Yes |
| `staff:manage` | Yes | No | No | No | No | Yes |
| `incident:view` | Yes | Yes | Yes | No | No | Yes |
| `incident:assign` | Yes | No | Yes | No | No | Yes |
| `incident:update` | Yes | No | Yes | Yes (own) | No | Yes |
| `zone:manage` | Yes | No | Yes | No | No | Yes |
| `volunteer:manage` | Yes | No | Yes | No | No | Yes |
| `checkin:scan` | Yes | No | Yes | Yes | No | Yes |
| `audit:view` | Yes | No | No | No | Yes | Yes |
| `analytics:view` | Yes | No | Yes | No | Yes | Yes |

---

## Visibility & Security Rules

- **Visibility Matrix**:
  - `public`: Visible to everyone in published, live, or completed states.
  - `organization`: Visible only to authenticated attendees whose verified email domain matches the hosting organization.
  - `private`: Visible only to event staff and users on the explicit invite whitelist.
  - `draft`: Visible only to authorized event staff.
- **Zero Information Leakage**: Requests for hidden events return `404 Not Found`.
- **Append-Only Audit**: Mutation logs cannot be edited or deleted. Mongoose pre-hooks strictly abort any `update` or `delete` query on the `AuditLog` collection.
- **Secret Scrubbing**: Passwords, tokens, private keys, and authorization headers are recursively stripped before writing audit logs or emitting structured logs.

---

## Environment Variables

### Server (`server/.env`)
| Variable | Description | Example |
| :--- | :--- | :--- |
| `PORT` | HTTP Server port | `5000` |
| `NODE_ENV` | Environment mode (`development` \| `production` \| `test`) | `development` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://localhost:27017/eventos` |
| `JWT_SECRET` | Secret key for signing JWTs (min 32 characters in prod) | `<your-32-char-random-secret>` |
| `JWT_EXPIRES_IN` | Token expiration duration | `7d` |
| `CLIENT_URL` | Allowed origin for CORS & WebSockets | `http://localhost:5173` |
| `APP_BASE_URL` | Application root URL for email verification links | `http://localhost:5173` |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID matching frontend `VITE_GOOGLE_CLIENT_ID` | Set when Google sign-in is enabled |
| `SMTP_HOST` | Outgoing SMTP mail server | `smtp.example.com` |
| `SMTP_PORT` | SMTP port supported by both host and provider (Render Free blocks 25, 465 and 587; use a provider-supported alternate STARTTLS port such as 2525) | `587` |
| `SMTP_USER` | SMTP username | `<your-smtp-user>` |
| `SMTP_PASS` | SMTP password | `<your-smtp-password>` |
| `MAIL_FROM` | Provider-verified sender address for platform emails | `"EventOS <no-reply@eventos.local>"` |
| `EVENT_SIGNING_PRIVATE_KEY`| PEM ECDSA P-256 private key for signing packs and QR | *(Generated via `npm run gen:keys`)* |
| `EVENT_SIGNING_PUBLIC_KEY` | PEM ECDSA P-256 public key for verification | *(Generated via `npm run gen:keys`)* |
| `EVENT_SIGNING_KEY_ID` | Identifier for current signing key | `key-2026-v1` |
| `VAPID_PUBLIC_KEY` | Web Push VAPID public key | *(Generated via `npm run gen:vapid`)* |
| `VAPID_PRIVATE_KEY` | Web Push VAPID private key | *(Generated via `npm run gen:vapid`)* |
| `VAPID_SUBJECT` | Web Push subject | `mailto:admin@eventos.local` |

### Client (`client/.env`)
| Variable | Description | Example |
| :--- | :--- | :--- |
| `VITE_API_URL` | Backend API URL (omit to use Vite proxy in dev) | `http://localhost:5000` |

---

## Setup and Scripts

### 1. Installation
```bash
# Install server dependencies
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

### 2. Generate Cryptographic Signing Keys
```bash
npm --prefix server run gen:keys
npm --prefix server run gen:vapid
```

### 3. Create Platform Administrator
```bash
# Bootstrap administrator account interactively or with environment variables:
ADMIN_EMAIL="admin@example.com" ADMIN_NAME="Platform Admin" ADMIN_PASSWORD="SecurePassword123!" npm --prefix server run create-admin
```

### 4. Run Development Servers
```bash
# Terminal 1: Backend API (port 5000)
npm --prefix server run dev

# Terminal 2: Frontend Client (port 5173)
npm --prefix client run dev
```

Visit `http://localhost:5173` in your browser.

---

## Testing & Verification

Automated tests create their own fixtures in-memory using `mongodb-memory-server` and never touch production or `.env` databases.

```bash
# Run server test suite
npm --prefix server test

# Run client test suite
npm --prefix client test

# Run client linter
npm --prefix client run lint

# Build client production bundle
npm --prefix client run build

# Run wording and guardrail check
npm run check:wording
```

---

## Platform Repository Structure

```
EventOS_MERN/
├── client/                           # React 19 + Vite Frontend Application
│   ├── public/                       # PWA manifest, favicons, static assets
│   ├── src/
│   │   ├── components/               # Navbar, OfflineBanner, ErrorBoundary, Layout
│   │   ├── context/                  # AuthContext, ToastContext, SocketContext
│   │   ├── hooks/                    # useSyncQueue, useOnlineStatus
│   │   ├── lib/                      # api.js, db.js (IndexedDB), verify.js (WebCrypto)
│   │   ├── organizer/                # Organizer Portal (Dashboard, Wizard, Workspace Tabs)
│   │   │   └── pages/workspace/      # TabOverview, TabAudit, TabAnalytics, TabOperations
│   │   ├── pages/                    # Attendee pages (EventsPage, EventDetailPage, Schedule)
│   │   └── App.jsx                   # Lazy-loaded route architecture
│   └── vite.config.js                # Vite PWA & manualChunks code splitting
├── server/                           # Express + Mongoose Backend Application
│   ├── scripts/                      # Admin creator, cryptographic key generators
│   ├── src/
│   │   ├── config/                   # env.js, permissions.js, db.js
│   │   ├── controllers/              # event, incident, audit, analytics, auth, sync
│   │   ├── middleware/               # auth, permission, requestLogger
│   │   ├── models/                   # AuditLog, Event, Incident, User, College, Zone
│   │   ├── routes/                   # auth, event, organizerEvent, incident, me, admin
│   │   ├── services/                 # eventAccess, incidentWorkflow, auditLog, signing
│   │   ├── socket/                   # socketHandlers, io
│   │   ├── validators/               # Zod validation schemas
│   │   ├── app.js                    # Express app definition & middleware pipeline
│   │   └── server.js                 # HTTP listener & graceful shutdown handlers
│   └── tests/                        # Vitest server test suites
├── docs/                             # Public Documentation
│   ├── API.md                        # Complete endpoint reference
│   ├── ARCHITECTURE.md               # Mermaid system architecture diagrams
│   ├── DEPLOYMENT.md                 # Production deployment blueprint
│   ├── NOTIFICATIONS.md              # Notification pipeline documentation
│   ├── OFFLINE.md                    # Offline pack & sync protocol
│   └── ROUTING.md                    # Campus graph routing specifications
├── package.json                      # Workspace root scripts
└── README.md                         # Product documentation
```
