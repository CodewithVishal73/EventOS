# EventOS — Event Management & Operations Platform

Website Link : https://eventoshub.netlify.app/

EventOS is a full-stack MERN platform for organizing and running events of any scale—concerts, conferences, festivals, hackathons, workshops, sports tournaments, and meetups. It separates the **Attendee Portal**, **Organizer Command Center**, and **Master Admin Portal**, backed by ECDSA-signed QR passes, Stripe ticket checkout, Brevo transactional emails, Web Push notifications, and real-time Socket.IO incident dispatch.

---

## Key Features

### Attendee Portal (`/`, `/events`, `/my-tickets`, `/notifications`)
- **Event Discovery & Multi-Currency Ticketing**: Browse published events by category (`fest`, `concert`, `conference`, `hackathon`, `workshop`, `sports`, `exhibition`, `meetup`, `webinar`, `other`), date, or search query, with dynamic currency formatting (`INR`, `USD`, `EUR`, `GBP`, `CAD`, `AUD`).
- **Authentication & Verification**: Email/password and Google OAuth sign-in, email verification links, password reset, and optional organization-domain affiliation.
- **Stripe Checkout & Signed Digital Passes**: Free registration, waitlist auto-promotion, and Stripe PaymentIntent card checkout (`TicketPaymentForm`), generating ECDSA P-256 signed QR passes.
- **Venue Maps, Schedules & Reporting**: Interactive Leaflet venue maps, personal `My Day` agenda, real-time announcements, Web Push + in-app notifications, and incident reporting.
- **Zero-Leakage Visibility**: Draft, private, or organization-restricted events return `404 Not Found` to unauthorized users.

### Organizer Command Center (`/organizer/*`)
- **Admin-Gated Access**: Organizer signups and Google OAuth requests default to `pending` (`ORGANIZER_SIGNUP_MODE=approval`) until approved by the Master Admin.
- **4-Step Event Wizard & 15-Tab Workspace**: Manage schedule, registrations, staff roles (`owner`, `editor`, `ops`, `volunteer`, `viewer`), zones, announcements, documents, FAQs, analytics, and audit logs.
- **Real-Time Incident Operations**: Live Socket.IO incident feed and 7-stage state machine (`reported` → `assigned` → `accepted` → `on-the-way` → `arrived` → `resolved`, or `cancelled`).
- **Append-Only Audit Trail**: Immutable mutation log with before/after diffs, secret scrubbing, IP hashing, and CSV export.

### Master Admin Portal (`/admin/*`)
- Approve or reject organizer applications, manage verified organizations/colleges, configure SMTP/Stripe/email templates (`PlatformSettings`), and review platform-wide metrics.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, React Router v7, CSS Modules + Design Tokens |
| **Maps, QR & Payments** | Leaflet (`react-leaflet`), `qrcode`, `html5-qrcode`, Stripe (`@stripe/react-stripe-js`) |
| **Backend** | Node.js (ES Modules), Express 4, Socket.IO 4.8, Zod, Helmet, `express-rate-limit` |
| **Database** | MongoDB & Mongoose 8 |
| **Email & Push** | Brevo HTTPS Transactional API (`v3/smtp/email`), Nodemailer (SMTP fallback), `web-push` (VAPID) |
| **Security** | ECDSA P-256 (`node:crypto` + WebCrypto), JWT (`tokenVersion` revocation), `bcryptjs` |
| **Deployment & Testing** | Netlify (`netlify.toml`), Render (`render.yaml`), Vitest, Supertest, `mongodb-memory-server`, Playwright |

---

## Environment Variables

### Server (`server/.env` / Render)
| Variable | Description |
| :--- | :--- |
| `PORT` | HTTP port (`5000` local, `10000` on Render) |
| `NODE_ENV` | `development` \| `production` \| `test` |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | JWT signing key (min 32 characters in production) |
| `JWT_EXPIRES_IN` | Token lifetime (e.g. `7d`) |
| `CLIENT_URL` | Allowed frontend origin(s) for CORS & Socket.IO |
| `APP_BASE_URL` | Deployed frontend URL for verification, reset, and invite links |
| `ORGANIZER_SIGNUP_MODE` | `approval` (default, Master Admin required) \| `open` \| `invite` |
| `BREVO_API_KEY` | Brevo v3 HTTPS API key (recommended for Render free tier) |
| `BREVO_SENDER_EMAIL` | Verified sender email in Brevo |
| `BREVO_SENDER_NAME` | Display sender name (e.g. `EventOS`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Optional SMTP fallback (not used when `BREVO_API_KEY` is set) |
| `EVENT_SIGNING_PRIVATE_KEY`, `EVENT_SIGNING_PUBLIC_KEY`, `EVENT_SIGNING_KEY_ID` | ECDSA P-256 keys (`npm --prefix server run gen:keys`) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push keys (`npm --prefix server run gen:vapid`) |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID (matches `VITE_GOOGLE_CLIENT_ID`) |

### Client (`client/.env` / Netlify)
| Variable | Description |
| :--- | :--- |
| `VITE_API_URL` | Deployed backend URL (omit locally to use Vite `/api` proxy) |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID |

---

## Local Setup & Commands

```bash
# 1. Install dependencies
npm --prefix server install
npm --prefix client install

# 2. Generate signing & push keys
npm --prefix server run gen:keys
npm --prefix server run gen:vapid

# 3. Create Master Admin (interactive or via ADMIN_EMAIL / ADMIN_NAME / ADMIN_PASSWORD)
npm --prefix server run create-admin

# 4. Run dev servers
npm --prefix server run dev
npm --prefix client run dev
```

### Tests & Build
```bash
npm --prefix server test        # Vitest + Supertest + mongodb-memory-server
npm --prefix client test        # Vitest + @testing-library/react
npm --prefix client run lint    # oxlint
npm --prefix client run build   # Vite production build
```

---

## Deployment
- **Frontend (Netlify):** configured in `netlify.toml` (`base = "client"`, `publish = "dist"`, SPA fallback `/* -> /index.html`).
- **Backend (Render):** configured in `render.yaml` (`rootDir: server`, `healthCheckPath: /api/health`).
- **Additional Docs:** see `docs/` (`API.md`, `ARCHITECTURE.md`, `DEPLOYMENT.md`, `DESIGN_SYSTEM.md`, `NOTIFICATIONS.md`, `OFFLINE.md`, `ROUTING.md`).
