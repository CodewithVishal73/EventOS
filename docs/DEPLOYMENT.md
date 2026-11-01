# EventOS Deployment Guide

This guide describes how to deploy EventOS in production using modern cloud platforms and free-tier infrastructure.

---

## 1. Architecture Overview

```
                      ┌──────────────────────────────────────┐
                      │          Vercel / Netlify            │
                      │     (Frontend Single-Page PWA)       │
                      │       https://eventos.vercel.app     │
                      └──────────────────┬───────────────────┘
                                         │
                   HTTPS API Calls &     │   Secure WSS
                   Bearer JWT Tokens     │   WebSocket
                                         ▼
                      ┌──────────────────────────────────────┐
                      │          Railway / Render            │
                      │       (Node.js / Express API)        │
                      │      https://api.eventos.railway.app │
                      └──────────────────┬───────────────────┘
                                         │
                                         ▼
                      ┌──────────────────────────────────────┐
                      │           MongoDB Atlas              │
                      │      (M0 Free Tier Database)         │
                      └──────────────────────────────────────┘
```

---

## 2. Free-Tier Deployment Blueprint

### Step 1: Database (MongoDB Atlas)
1. Create a free **M0 cluster** on [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Under **Network Access**, add the IP address of your API host (or `0.0.0.0/0` with strong password authentication).
3. Under **Database Access**, create a dedicated application user with `readWriteAnyDatabase` or scoped to `eventos`.
4. Copy the connection string:
   ```
   mongodb+srv://<username>:<password>@cluster0.abcde.mongodb.net/eventos?retryWrites=true&w=majority
   ```

### Step 2: Backend API (Railway / Render)
1. Fork or push the repository to GitHub.
2. In [Railway](https://railway.app) or [Render](https://render.com), create a new **Web Service** pointing to the repository root.
3. Set the **Root Directory** to `server`.
4. Set the **Build Command** to:
   ```bash
   npm ci --omit=dev
   ```
5. Set the **Start Command** to:
   ```bash
   node src/server.js
   ```
6. Generate ECDSA P-256 signing keys locally via:
   ```bash
   npm --prefix server run gen:keys
   ```
7. Configure Environment Variables in the hosting dashboard:
   ```env
   NODE_ENV=production
   PORT=5000
   MONGODB_URI=mongodb+srv://...
   JWT_SECRET=your_production_secret_at_least_32_characters_long
   JWT_EXPIRES_IN=7d
   CLIENT_URL=https://eventos.vercel.app
   APP_BASE_URL=https://eventos.vercel.app
   SMTP_HOST=smtp.sendgrid.net
   SMTP_PORT=587
   SMTP_USER=apikey
   SMTP_PASS=SG.your_sendgrid_api_key
   MAIL_FROM="EventOS <notifications@eventos.org>"
   EVENT_SIGNING_PRIVATE_KEY="-----BEGIN EC PRIVATE KEY-----\n..."
   EVENT_SIGNING_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----\n..."
   EVENT_SIGNING_KEY_ID="prod-key-2026"
   ```

### Step 3: Frontend Client (Vercel / Netlify)
1. In [Vercel](https://vercel.com) or [Netlify](https://netlify.com), create a new application pointing to the repository.
2. Set the **Root Directory** to `client`.
3. Set **Framework Preset** to **Vite**.
4. Set **Build Command** to:
   ```bash
   npm run build
   ```
5. Set **Output Directory** to:
   ```
   dist
   ```
6. Set Environment Variables:
   ```env
   VITE_API_URL=https://api.eventos.railway.app
   ```

---

## 3. SPA Routing & Fallback Configuration

Because EventOS uses client-side routing (`react-router-dom`), navigating directly to deep links (such as `/organizer/dashboard` or `/events/123/schedule`) requires the static host to serve `index.html` rather than returning a 404.

### Vercel (`client/vercel.json`)
```json
{
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

### Netlify (`client/public/_redirects`)
```
/*    /index.html   200
```

---

## 4. PWA & Service Worker Behavior over HTTPS

- **HTTPS Requirement**: Service Workers, WebCrypto (`window.crypto.subtle`), and Camera scanning APIs (`html5-qrcode`) **strictly require an HTTPS context** in production. Both Vercel and Netlify provision automated SSL/TLS certificates via Let's Encrypt.
- **Cache Strategy (`vite-plugin-pwa`)**:
  - The built app shell and hashed JavaScript/CSS assets are precached by Workbox into IndexedDB/CacheStorage.
  - Google Fonts and local icons use `StaleWhileRevalidate` or `CacheFirst`.
  - **API Isolation**: Navigation fallback explicitly ignores `/api/*` and `/socket.io/*` routes so offline caching never masks server authorization errors.
  - **Update Prompt**: When a new version is deployed, the `ReloadPrompt` component notifies the user to refresh the page without breaking active offline work.

---

## 5. Production Pre-Flight Checklist

Before launching to students and campus staff:

- [ ] **NODE_ENV**: Set to `production` on the server to enable strict error sanitization, disable in-memory test databases, and turn on CSP HTTPS upgrades.
- [ ] **JWT_SECRET**: Configured with a cryptographically random string of at least 32 characters (e.g., `openssl rand -base64 32`).
- [ ] **CORS**: Locked strictly to your production frontend domain (`CLIENT_URL`).
- [ ] **Cryptographic Signing Keys**: Generated via `npm run gen:keys` and stored in hosting environment variables (`EVENT_SIGNING_PRIVATE_KEY` / `EVENT_SIGNING_PUBLIC_KEY`). Never commit these keys to Git.
- [ ] **SMTP Mailer**: Configured with real credentials (SendGrid, Postmark, AWS SES, or Brevo). Verify that verification emails deliver to institutional domains.
- [ ] **Storage Directory**: Ensure persistent volume or disk storage is mounted for `server/storage` if retaining uploaded documents across server container redeployments.
- [ ] **Database Backups**: Enable Automated Continuous Backups in MongoDB Atlas.
- [ ] **Health Checks**: Configure your container platform to ping `/api/health` and `/api/ready` for automated zero-downtime rolling deploys.

