# EventOS 10-Minute Live Demonstration Script

This script walks through the complete EventOS platform using the pre-seeded development accounts.

---

## Pre-Requisites & Seed Preparation

1. Start MongoDB (or run local Docker Compose: `docker compose up -d mongodb`).
2. Run the seed script:
   ```bash
   npm --prefix server run seed
   ```
3. Start backend & frontend:
   ```bash
   npm --prefix server run dev
   npm --prefix client run dev
   ```
4. Open your browser at `http://localhost:5173`.

---

## Seed Accounts Reference

| Role | Email | Password | Affiliation | Key Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **System Admin** | `admin@system.test` | `password123` | Platform-wide | Manage colleges, invite organizers, view platform audit |
| **Lead Organizer A** | `organizer@a.edu.example` | `password123` | College A (Apex Tech) | Event creation, schedule, zones, dispatch, audit, analytics |
| **Lead Organizer B** | `organizer@b.edu.example` | `password123` | College B (Beacon Univ) | Scoped strictly to College B events |
| **Field Volunteer** | `volunteer@a.edu.example` | `password123` | College A (Apex Tech) | Volunteer portal, incident acceptance, gate QR check-in |
| **Verified Attendee A**| `student@a.edu.example` | `password123` | College A (Apex Tech) | Discovers College A & Public events, downloads pack |
| **Unaffiliated User** | `student@gmail.example` | `password123` | None (Personal Email) | Public events only; cannot view college-restricted events |

---

## Act 1: Cross-College Visibility & Privacy (Minutes 0 - 2)

### Step 1: Browse as Anonymous / Unaffiliated Student
1. Open the landing page at `/events`.
2. Notice only **Public** events are visible (`Apex Tech Summit 2026`).
3. Sign in as `student@gmail.example` (password: `password123`).
4. Notice the **"My College Only"** toggle is hidden because personal domain emails are unaffiliated.
5. Attempt to access a College A restricted URL directly (e.g., `/events/<college-a-event-id>`).
   - **Result**: Immediate **404 Not Found** page. Ineligible users are never told the event exists.

### Step 2: Sign in as College A Verified Student
1. Log out and sign in as `student@a.edu.example` (password: `password123`).
2. Notice the **"My College Only"** filter toggle is now available.
3. Observe both **Public** and **College A Exclusive** events are displayed.
4. Click into the College A Fest. Notice confirmed ticket status and registration controls.

---

## Act 2: Offline Pack & Cryptographic QR Passes (Minutes 2 - 4)

### Step 1: Download Offline Event Pack
1. On the event details page, click **📥 Download for Offline**.
2. Navigate to the **Event Pack** screen.
3. Click **"Download Event Pack Snapshot"**.
4. Disconnect your Wi-Fi or toggle **Offline** mode in Chrome DevTools Network panel.
5. Notice the top banner updates to: **"You are currently offline. Viewing cached Event Pack."**
6. Navigate between **Schedule**, **Map**, **Rules**, and **Contacts**. All data loads instantly from IndexedDB with zero network calls.

### Step 2: Cryptographic QR Pass
1. Re-enable network connectivity.
2. Click **🎟️ My Ticket**.
3. Point out the compact QR code:
   - Notice the payload size is `< 350 characters` (suitable for fast camera decoding on cheap Android devices).
   - Explain that it is signed with the server's **ECDSA P-256 private key**.
   - Show that tampering with a single byte in the payload invalidates the signature offline.

---

## Act 3: Organizer Portal & Event Setup (Minutes 4 - 6)

### Step 1: Sign in to Organizer Command Portal
1. Open `/organizer/login` in an Incognito window.
2. Sign in as `organizer@a.edu.example` (password: `password123`).
3. Point out the **Organizer Dashboard**:
   - Status counters (Drafts, Live, Completed).
   - Institution badge: `College A (Apex Tech)`.
   - Cross-College isolation: College B's events are completely absent.

### Step 2: Event Creation Wizard (`/organizer/events/new`)
1. Click **➕ Create New Event**.
2. **Step 1 (Basics)**: Name: `Spring AI Hackathon 2026`, Type: `Hackathon`.
3. **Step 2 (Dates & Venue)**: Pin location on the interactive Leaflet map.
4. **Step 3 (Audience)**: Select `College-Restricted` (tied to College A).
5. **Step 4 (Registration)**: Set capacity to `200`.
6. **Step 5 (Sections)**: Click the **Hackathon Preset** button to toggle relevant tabs.
7. **Step 6 (Review & Publish)**: Verify ready checklist and click **Publish Event Now**.

---

## Act 4: Real-Time Operations & Volunteer Incident Dispatch (Minutes 6 - 8)

### Step 1: Attendee Reports an Incident
1. Switch to Attendee window (`student@a.edu.example`).
2. Click **🚨 Report an Issue** on the event page.
3. Select Type: `Infrastructure`, Priority: `High`, Location: `Main Stage Left`.
4. Enter Description: `Projector cable severed by foot traffic`.
5. Submit report.

### Step 2: Live Dispatch in Organizer Command Center
1. Switch to Organizer window (`/organizer/events/:id`).
2. Click the **🚨 Operations** tab.
3. Notice the incident card appears immediately via WebSocket without refreshing.
4. Click **Assign Volunteer**:
   - Point out the **Automated Volunteer Suggestions** ranking volunteers by live availability and zone proximity.
   - Select `Priya Sharma` (`volunteer@a.edu.example`). Click **Confirm Assignment**.

### Step 3: Volunteer Resolves the Incident
1. Open a third window or tab at `/volunteer`.
2. Sign in as `volunteer@a.edu.example` (password: `password123`).
3. Notice the newly assigned task on the dashboard:
   - Click **Accept Task** -> Status changes to `Accepted`.
   - Click **On The Way** -> Status changes to `En Route`.
   - Click **Mark Arrived** -> Status changes to `Arrived`.
   - Click **Resolve Incident**: Enter resolution note: `Replaced HDMI cable and taped down rubber protector`.
4. Return to Organizer Operations center: The incident board automatically updates to `Resolved`.

---

## Act 5: Post-Event Analytics & Immutable Audit Trail (Minutes 8 - 10)

### Step 1: Executive Analytics Tab
1. In the organizer workspace, click the **📈 Analytics** tab.
2. Review the live telemetry dashboards:
   - **Registration & Gate Conversion**: Total count, capacity utilization %, check-in velocity.
   - **Response Telemetry**: Average and median time to assign, arrive, and resolve.
   - **Busiest Zones**: Incident density ranked by venue area.
   - **Volunteer Workload**: Tasks handled per volunteer with mean resolution times.
   - **Pure SVG Charts**: Daily velocity and hourly check-in peak bar charts.
3. Click **📥 Export CSV** to demonstrate instant reporting for college deans and administration.

### Step 2: Append-Only Security Audit Trail
1. Click the **📋 Audit Log** tab.
2. Point out the chronological audit trail:
   - Every single mutation (`event:create`, `event:publish`, `incident:assign`, `incident:status`, `incident:resolve`, `zone:status`).
   - Responsible actor name, role, timestamp, and IP hash.
3. Click **Diff** on any entry:
   - Show the exact field-level state changes (`before` vs `after`).
4. Explain the database security guarantee:
   - Mongoose pre-hooks prohibit any `update` or `delete` queries on the collection.
   - Any attempt to modify or delete logs throws a fatal database-level error.

---

## Summary
In 10 minutes, EventOS demonstrates:
1. Strict server-side college isolation and privacy (404 protection).
2. Offline-first PWA with WebCrypto signed event packs and compact QR passes.
3. Real-time incident response state machine with automated volunteer ranking.
4. Production-grade append-only security auditing and zero-safe telemetry analytics.

