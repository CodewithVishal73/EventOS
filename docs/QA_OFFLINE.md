# EventOS Manual QA Verification Checklist — Offline-First & Cryptography

This runbook guides engineers and QA testers through manual verification of EventOS's offline-first capabilities, cryptographic integrity checks, and honest queue synchronization.

---

## Prerequisites
1. Ensure the backend server and client dev or preview servers are running:
   ```bash
   npm --prefix server run dev
   npm --prefix client run preview # or dev
   ```
2. Open Google Chrome or Microsoft Edge.
3. Open Chrome DevTools (`F12`) and navigate to the **Application** and **Network** tabs.

---

## 1. Service Worker & App Shell Caching (PWA Cold Start)
- [ ] **Installability**:
  - Check the URL address bar in Chrome for the "Install EventOS" icon.
  - In DevTools > Application > Manifest, verify icons (192x192, 512x512, 512x512 maskable) load without errors.
- [ ] **Service Worker Registration**:
  - In DevTools > Application > Service Workers, confirm the Service Worker (`sw.js`) is active and running.
- [ ] **Offline Cold Start**:
  - In DevTools > Network, set the throttling dropdown to **Offline**.
  - Perform a hard refresh (`Ctrl + Shift + R` or `Cmd + Shift + R`).
  - **Expected Result**: The EventOS application shell loads instantly from Workbox precache without network requests or browser dinosaur errors.
- [ ] **API Exclusion**:
  - In DevTools > Application > Cache Storage, inspect precached assets.
  - **Expected Result**: Only hashed JS, CSS, fonts, and HTML are cached. No `/api/*` responses appear in Service Worker cache storage (IndexedDB is the sole offline data store).

---

## 2. Event Pack Download & Offline Browsing
- [ ] **Download Event Pack**:
  - Restore network connection in DevTools (**No throttling**).
  - Log in as an attendee or organizer and navigate to `/events/:id`.
  - Click the **"📥 Save for Offline"** button.
  - Wait for the success toast: *"Event Pack Downloaded & Verified (vX)"*.
- [ ] **Cryptographic Verification During Download**:
  - Inspect the browser console during pack download.
  - Confirm WebCrypto validates `manifest.contentHash === SHA256(canonical(data))` and validates the ECDSA P-256 signature against the server's public key.
- [ ] **Offline Browsing**:
  - Switch DevTools Network to **Offline**.
  - Navigate between the event tabs:
    - **Overview**: Banner, dates, venue, rules, announcements are visible.
    - **Schedule** (`/events/:id/schedule`): Days and sub-event timelines render from local IndexedDB.
    - **Map** (`/events/:id/map`): Venue coordinates and zone pins render.
  - An **"Offline Mode — Viewing cached data"** banner is prominently displayed at the top.
- [ ] **Pack Deletion**:
  - Click **"🗑️ Delete Offline Data"** in the Event Detail page.
  - Confirm IndexedDB `eventPacks` store removes the event.

---

## 3. Offline Ticket Scanning & Gate Mode
- [ ] **Prepare Gate Roster**:
  - While online, log in with an organizer account (`role: organizer`).
  - Navigate to `/scanner` and switch the toggle to **"Gate Mode (Roster Check-In)"**.
  - Select an event and click **"📥 Download Gate Roster"**.
  - Confirm success toast: *"Gate Roster downloaded (N attendees)"*.
- [ ] **Perform Offline Check-In**:
  - Switch DevTools Network to **Offline**.
  - Scan or paste a valid compact ticket payload (`EOS1:T:...`).
  - **Expected Result**:
    - Scanner confirms: *"Valid Ticket (Offline Verified)"*.
    - Attendee name and ticket details are shown.
    - Check-in is marked locally in IndexedDB `checkins` store.
    - The sync indicator in the header updates to **"📴 Offline (1 pending)"**.
- [ ] **Duplicate Check-In Detection**:
  - Scan the exact same ticket payload a second time while still offline.
  - **Expected Result**:
    - Scanner flags: *"DUPLICATE CHECK-IN"*.
    - Displays exact timestamp of first scan: *"Ticket already checked in locally at HH:mm:ss"*.
    - Prevents double admittance.

---

## 4. Offline Event Updates via Compact QR Overlay
- [ ] **Generate Update QR**:
  - While online, in the Organizer Workspace (`/organizer/events/:id`), navigate to **Updates** tab.
  - Click **"📱 Generate QR"** next to an announcement or schedule change.
  - Confirm modal displays high-contrast QR code with payload size indicator (e.g., *"Compact payload: 234 chars (<= 400 byte limit)"*).
- [ ] **Scan Update Offline**:
  - Switch attendee or volunteer device to **Offline**.
  - In `/scanner`, scan or input the update QR payload (`EOS1:U:...`).
  - **Expected Result**:
    - WebCrypto verifies the signature over `<baseVersion>:<newVersion>:<change>`.
    - IndexedDB `eventPacks` updates atomically: packVersion increments to `newVersion`.
    - Local schedule and announcements reflect the update immediately without a full network re-download.
- [ ] **Stale / Non-Contiguous Protection**:
  - Attempt scanning an update that has `baseVersion > currentPackVersion` (e.g. current is v1, update is for v3).
  - **Expected Result**: Scanner rejects the update with error: *"Non-contiguous update! Current pack is v1, but update applies to base v3. Please refresh full Event Pack via network."*

---

## 5. Offline Incident Reporting & Honest Sync
- [ ] **Report Incident Offline**:
  - Disconnect network (**Offline** mode).
  - Navigate to `/report-incident`.
  - Fill in incident details (e.g., *"Water Leak near Main Stage"* with High priority) and submit.
  - **Expected Result**:
    - Toast informs: *"Queued Offline 📦 — Your incident report is saved and will sync as soon as you reconnect."*
    - Header shows sync pill: **"📴 Offline (N pending)"**.
- [ ] **Inspect Sync Drawer**:
  - Click the **Sync Pill** in the navbar.
  - The slide-over drawer lists the pending operation with status badge `PENDING`, client timestamp, and operation details.
- [ ] **Automatic Reconnection Drain**:
  - Set DevTools Network back to **No throttling** (Online).
  - **Expected Result**:
    - `useSyncQueue` detects online transition immediately.
    - Sends batch `POST /api/sync`.
    - Server processes operation and saves incident to MongoDB.
    - Sync pill transitions to **"🔄 Syncing..."** and then **"✓ 1 Synced"**.
    - Toast notifies: *"Sync Complete — 1 offline action(s) successfully synced."*.
- [ ] **Conflict Handling**:
  - In a scenario where an incident was already marked `resolved` on the server while an offline volunteer attempts to update it to `arrived`, sync flags a **CONFLICT**.
  - Click the **Sync Pill**: The drawer displays the conflict reason and the current server state (`{ status: "resolved" }`), with options to **Retry** or **Keep Server State (Dismiss)**.

