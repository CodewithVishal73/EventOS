# EventOS — Offline-First College Event Management Platform

EventOS is an offline-first event management and operations platform designed for universities, campus festivals, hackathons, and technical conferences. It provides a dual-portal architecture that separates public student discovery from authenticated organizer operations, backed by cryptographic offline event packs, a real-time incident dispatch command center, and an immutable audit trail.

---

## 🌟 Key Capabilities by Portal

### 1. Attendee Portal (`/`, `/events`, `/my-tickets`)
- **Campus & Public Event Discovery**: Browse events with server-side full-text search, category tags, date ranges, and an institutional "My College Only" toggle available to verified students.
- **Strict Privacy & 404 Protection**: Hidden events, drafts, and events belonging to other colleges return `404 Not Found` (never 403), preventing data leakage.
- **Signed Offline Event Pack**: One-click download of the complete event snapshot (schedule, venue zones, FAQs, rules, contacts, announcements) cached in IndexedDB. Works completely offline with zero internet connectivity.
- **Cryptographic Digital Passes**: Compact signed QR tickets (< 350 characters) verified offline on device using WebCrypto and ECDSA P-256 public keys.
- **Incident Reporting**: Real-time reporting with location tags and priority levels, masked volunteer phone privacy, and offline queuing.

### 2. Organizer Command Center (`/organizer/*`)
- **Workspace Navigation & Role-Based Tabs**: Granular access control based on user's assigned role in the event (`owner`, `editor`, `ops`, `volunteer`, `viewer`).
- **6-Step Creation Wizard**: Step-by-step event authoring with type-based presets (Fest, Hackathon, Conference), interactive Leaflet GPS pin picker, and a pre-publish validation checklist.
- **Real-Time Operations Command Center**: Live WebSocket incident feed with sound alerts, volunteer suggestions ranked by zone proximity and workload, and a 5-stage transition state machine (`reported` -> `assigned` -> `accepted` -> `on-the-way` -> `arrived` -> `resolved`).
- **Venue & Campus Zone Management**: Monitor crowd density and zone statuses (`normal`, `warning`, `critical`) with chronological status history.
- **Append-Only Security Audit Log**: Immutable record of all mutations with field-level before/after diffs, IP hashing, secret scrubbing, and CSV export. Mongoose pre-hooks prohibit any database updates or deletions.
- **Post-Event Analytics**: Pure SVG telemetry dashboards reporting registration velocity, gate check-in peak hours, average/median response times, and volunteer workload.

### 3. Volunteer Field Experience (`/volunteer`, `/assignments`)
- **Duty Dashboard**: Live assignment list, one-click state progression (`Accept` -> `On The Way` -> `Arrive` -> `Resolve`), and personal availability toggling (`available`, `busy`, `offline`).

---

## 🛠️ Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, React Router v7, Vanilla CSS (Design Tokens, Dark/Light accents) |
| **Offline & PWA** | `vite-plugin-pwa` (Workbox Service Worker), IndexedDB (`idb`), WebCrypto API |
| **Hardware & Maps** | `html5-qrcode`, `qrcode`, Leaflet & `react-leaflet` |
| **Backend API** | Node.js (ES Modules), Express 4 |
| **Database** | MongoDB 7 & Mongoose 8 (Compound & Text Indexes) |
| **Real-Time Dispatch**| Socket.IO (Authenticated rooms: `event:${id}`, `event:${id}:ops`) |
| **Security & Crypto** | ECDSA P-256 (`node:crypto` + WebCrypto), bcryptjs, jsonwebtoken, Helmet (CSP), express-rate-limit, Zod |
| **Testing & Quality**| Vitest, Supertest, mongodb-memory-server, @testing-library/react, oxlint |

---

## 📋 Roles & Permissions Matrix

Account roles (`User.role`): `attendee`, `organizer`, `admin`.  
*Note: A verified college email does NOT grant organizer status. Organizers are assigned by administrators or secure invite tokens.*

Event Staff Roles (`EventStaff.role`):

| Permission | Owner | Editor | Ops | Volunteer | Viewer | Admin |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `event:edit` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `event:publish` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `event:visibility` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `schedule:manage` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `content:manage` | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| `staff:manage` | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| `incident:view` | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |
| `incident:assign` | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ |
| `incident:update` | ✅ | ❌ | ✅ | ✅ *(own)* | ❌ | ✅ |
| `zone:manage` | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ |
| `volunteer:manage` | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ |
| `checkin:scan` | ✅ | ❌ | ✅ | ✅ | ❌ | ✅ |
| `audit:view` | ✅ | ❌ | ❌ | ❌ | ✅ | ✅ |
| `analytics:view` | ✅ | ❌ | ✅ | ❌ | ✅ | ✅ |

---

## 🔒 Visibility & Security Rules

- **Visibility Matrix**:
  - `public`: Visible to everyone in published, live, or completed states.
  - `college`: Visible only to authenticated attendees whose verified email domain matches the hosting `College`.
  - `private`: Visible only to event staff and users on the explicit invite whitelist.
  - `draft`: Visible only to authorized event staff.
- **Zero Information Leakage**: Requests for hidden events return `404 Not Found`.
- **Append-Only Audit**: Mutation logs cannot be edited or deleted. Mongoose pre-hooks strictly abort any `update` or `delete` query on the `AuditLog` collection.
- **Secret Scrubbing**: Passwords, tokens, private keys, and authorization headers are recursively stripped before writing audit logs or emitting structured logs.

---

## ⚙️ Environment Variables

### Server (`server/.env`)
| Variable | Description | Example |
| :--- | :--- | :--- |
| `PORT` | HTTP Server port | `5000` |
| `NODE_ENV` | Environment mode (`development` \| `production` \| `test`) | `development` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://localhost:27017/eventos` |
| `JWT_SECRET` | Secret key for signing JWTs (min 32 characters in prod) | `super_secret_jwt_key_at_least_32_chars` |
| `JWT_EXPIRES_IN` | Token expiration duration | `7d` |
| `CLIENT_URL` | Allowed origin for CORS & WebSockets | `http://localhost:5173` |
| `APP_BASE_URL` | Application root URL for email verification links | `http://localhost:5173` |
| `SMTP_HOST` | Outgoing SMTP mail server | `smtp.mailtrap.io` |
| `SMTP_PORT` | SMTP port | `587` |
| `SMTP_USER` | SMTP username | `username` |
| `SMTP_PASS` | SMTP password | `password` |
| `MAIL_FROM` | Sender address for system emails | `"EventOS <no-reply@eventos.io>"` |
| `EVENT_SIGNING_PRIVATE_KEY`| PEM ECDSA P-256 private key for signing packs and QR | *(Generated via `npm run gen:keys`)* |
| `EVENT_SIGNING_PUBLIC_KEY` | PEM ECDSA P-256 public key for verification | *(Generated via `npm run gen:keys`)* |
| `EVENT_SIGNING_KEY_ID` | Identifier for current signing key | `key-2026-v1` |

### Client (`client/.env`)
| Variable | Description | Example |
| :--- | :--- | :--- |
| `VITE_API_URL` | Backend API URL (omit to use Vite proxy in dev) | `http://localhost:5000` |

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- Node.js >= 20.0.0
- MongoDB 7.0 running locally or via Docker

### 2. Installation
```bash
# Clone the repository
git clone <repository-url>
cd EventOS_MERN

# Install server dependencies
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

### 3. Generate Signing Keys
```bash
npm --prefix server run gen:keys
```

### 4. Seed Development Database
```bash
# Non-destructive demo seed (safe for development; idempotently upserts demo accounts & events)
npm --prefix server run seed:demo

# Or bootstrap/promote an admin user via CLI:
npm --prefix server run create-admin <email>
```

#### Demo Credentials (`password123` for all demo accounts)
| Email | Role | College / Affiliation | Notes |
| :--- | :--- | :--- | :--- |
| `admin@apex.example` | Admin | Apex University | Full system administrative privileges |
| `organizer@apex.example` | Organizer | Apex University | Apex University events owner / editor |
| `organizer@b.example` | Organizer | Beacon Institute | Beacon Institute events organizer |
| `student@apex.example` | Attendee | Apex University | Verified institutional student |
| `student@b.example` | Attendee | Beacon Institute | Verified institutional student |
| `personal@gmail.example` | Attendee | Independent | Public attendee (Gmail domain) |

*Single-Account Dual Portal*: Organizers and admins can also sign in to the attendee portal (`/login`) with `aud: 'attendee'` to register for events or scan tickets. Attendees can request an upgrade to organizer status via their profile page or `/organizer/signup`.

### 5. Start Development Servers
```bash
# Terminal 1: Backend API (port 5000)
npm --prefix server run dev

# Terminal 2: Frontend Client (port 5173)
npm --prefix client run dev
```

Visit `http://localhost:5173` in your browser.

---

## 🧪 Testing & Verification

The test suite covers end-to-end integration, security regressions, cryptographic offline verification, and state machine validation.

```bash
# Run server test suite (132 tests across 13 suites)
npm --prefix server test

# Run client test suite (57 tests across 12 suites)
npm --prefix client test

# Run client linter (oxlint)
npm --prefix client run lint

# Build client production bundle (PWA service worker + route code splitting)
npm --prefix client run build
```

---

## 📁 Project Directory Structure

```
EventOS_MERN/
├── client/                           # React 19 + Vite Frontend Application
│   ├── public/                       # PWA manifest, favicons, static redirects
│   ├── src/
│   │   ├── components/               # Navbar, BottomNav, OfflineBanner, Layout
│   │   ├── context/                  # AuthContext, ToastContext, SocketContext
│   │   ├── hooks/                    # useSyncQueue
│   │   ├── lib/                      # api.js, db.js (IndexedDB), verify.js (WebCrypto)
│   │   ├── organizer/                # Organizer Portal (Dashboard, Wizard, Workspace Tabs)
│   │   │   └── pages/workspace/      # TabOverview, TabAudit, TabAnalytics, TabOperations
│   │   ├── pages/                    # Attendee pages (EventsPage, EventDetailPage, Schedule)
│   │   └── App.jsx                   # Lazy-loaded route architecture
│   └── vite.config.js                # Vite PWA & manualChunks code splitting
├── server/                           # Express + Mongoose Backend Application
│   ├── scripts/                      # Key generator, data migration, demo scripts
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
├── docs/                             # Documentation & Audit Artifacts
│   ├── API.md                        # Complete endpoint reference
│   ├── ARCHITECTURE.md               # Mermaid system diagrams
│   ├── DEPLOYMENT.md                 # Production deployment blueprint
│   ├── SECURITY_REVIEW.md            # Route audit & vulnerability assessment
│   ├── DEMO_SCRIPT.md                # 10-minute presentation guide
│   └── QA_RESULTS.md                 # Test execution records
├── docker-compose.yml                # Local container configuration (MongoDB + Dev services)
└── README.md                         # Project documentation
```

---

## ⚠️ Known Limitations & Out of Scope

- **Email Delivery**: In development mode without active SMTP credentials, verification links and tokens are logged to server console.
- **Camera Scanning**: Hardware camera turnstile scanning requires an HTTPS origin or `localhost` (browser security constraint).
- **Out of Scope**: Per project guidelines, AI crowd prediction, peer-to-peer device mesh networking, and social feed integrations are strictly excluded in favor of deterministic offline-first reliability.
