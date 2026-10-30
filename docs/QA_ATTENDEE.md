# Attendee Experience QA Checklist (Prompt 6)

This document provides a systematic verification checklist for testing the attendee portal and offline experience across diverse user personas, visibility constraints, registration states, and network conditions.

---

## 1. Test Personas

| Persona | Email / Affiliation | Verified Status | Expected Visibility |
| :--- | :--- | :--- | :--- |
| **User A (College A)** | `student@collegeA.edu` | Verified (`emailVerifiedAt` set) | Public events + College A events. Can register for both. |
| **User B (College B)** | `student@collegeB.edu` | Verified (`emailVerifiedAt` set) | Public events + College B events. Cannot view or register for College A private/college events. |
| **User U (Unaffiliated)** | `personal@gmail.com` | Verified (`emailVerifiedAt` set) | Public events only. No college filter toggle shown. |
| **User V (Unverified)** | `student@collegeA.edu` | Unverified (`emailVerifiedAt: null`) | Public events only. Prompted with "Email Verification Required" banner; cannot register. |
| **Visitor (Anonymous)** | None (not logged in) | Unauthenticated | Public events only. Prompted to "Sign In to Register" or "Register with College Email". |

---

## 2. Test Cases & Verification Matrix

### Section A: Home Page (`/`) & Portal Entry
- [ ] **A1. Anonymous Landing Page**:
  - Visit `/` while logged out.
  - Verify hero call-to-action displays "🎓 Register with College Email" and "Explore Events".
  - Verify banner explains unlocking exclusive campus-only fests with verified institutional email domains.
  - Verify no draft, private, or restricted events are leaked in mockups or social proof counters.
- [ ] **A2. Authenticated Attendee Landing**:
  - Sign in as User A (`student@collegeA.edu`).
  - Verify CTA shifts to "Explore Events" and "🎫 My Passes".
  - Verify no organizer management tools or dashboard links are visible in attendee navigation.

---

### Section B: Event Discovery & Search (`/events`)
- [ ] **B1. Server-Side Filtering & Search**:
  - Enter query in search bar -> verify API fires `GET /api/events?q=...`.
  - Filter by event type (`hackathon`, `workshop`, `fest`) -> verify query parameter `type=...` is passed.
  - Filter by status (`live`, `published`, `completed`) -> verify `status=...` query is passed. Draft events must **never** appear.
  - Set From / To date range -> verify ISO timestamps are correctly formatted and sent.
- [ ] **B2. Affiliation Filter Toggle ("My College Events Only")**:
  - Log in as **User A** -> verify checkbox `🏛️ My College Events Only (College A)` is visible.
  - Check the box -> verify list filters to show only events belonging to College A.
  - Log in as **User U** (unaffiliated) -> verify the "My College Events Only" checkbox is completely hidden.
  - Log out (Anonymous) -> verify the checkbox is completely hidden.
- [ ] **B3. Cross-College Isolation on Discovery**:
  - View `/events` as User A -> College B internal events must **not** appear in the list.
  - View `/events` as User B -> College A internal events must **not** appear in the list.
- [ ] **B4. Empty State & Pagination**:
  - Search for a non-existent query (e.g., `xyzunknownnonexistent`) -> verify a clean empty state displays "No events match your criteria" with a "Clear All Filters" button.
  - Verify pagination controls update smoothly when page count exceeds 12.

---

### Section C: Event Detail (`/events/:id`)
- [ ] **C1. Content & Section Rendering**:
  - Verify banner image, name, tagline, dates with local timezone indicator (`Asia/Calcutta`), and venue details render.
  - If event coordinates exist, verify venue card displays a Leaflet map preview with "Open in External Maps ↗".
  - If event coordinates are missing, verify clean address card renders with zero broken map tiles or errors.
- [ ] **C2. Announcement Alerts**:
  - Urgent announcements and schedule/venue changes must be highlighted prominently with colored badges (`🚨 URGENT`, `📅 SCHEDULE CHANGE`, `📍 VENUE CHANGE`).
- [ ] **C3. Direct URL Access & Uniform 404 Security**:
  - Copy ID of a College A private/college event.
  - Attempt to load `/events/:id` as User B -> verify generic 404 "Event Not Available" empty state.
  - Attempt to load `/events/:id` as Anonymous visitor -> verify generic 404 "Event Not Available".
  - Inspect browser network tab -> verify HTTP response is strictly `404 Not Found` (never 403 or data leak).
- [ ] **C4. Dynamic Registration Panel States**:
  - **Open Internal Event**:
    - Anonymous: Shows "Sign In to Register" linking to `/login`.
    - Unverified User V: Shows yellow warning "⚠️ Email Verification Required" linking to `/profile`.
    - Verified User A: Shows primary button `🎟️ Register for Event`.
  - **Successful Registration**:
    - Click `🎟️ Register for Event` -> verify success toast fires and button switches to `✅ You Are Registered!` with a link to `View My Pass 🎟️`.
  - **Capacity Reached**:
    - For an event with `maxAttendees` met, verify registration button is disabled with label `🚫 Registration Full / Capacity Reached`.
  - **Registration Closed**:
    - For an event past `closesAt`, verify button is disabled with label `🔒 Registration Closed`.
  - **External Registration**:
    - If `mode === 'external'`, verify primary link button `Register on External Site ↗` points to `externalUrl`.
  - **Open Walk-In**:
    - If `mode === 'none'`, verify panel displays `🎉 Open Entry (Walk-In)` explaining no pre-registration is required.

---

### Section D: Schedule & Sub-Events (`/events/:id/schedule`)
- [ ] **D1. Day Grouping & Chronology**:
  - Verify schedule groups sessions into distinct sticky date headers (e.g., `📅 Friday, 20 November 2026`).
  - Sessions must be chronologically ordered.
- [ ] **D2. Live Status Markers**:
  - Sub-events actively occurring during current clock time must display `🔴 HAPPENING NOW` with a green highlight border.
  - Next upcoming sub-event must display `⏳ NEXT UP` with a blue highlight border.
  - Cancelled sessions must display strikethrough styling and `❌ CANCELLED` badge.
  - Rescheduled sessions must display `⚠️ RESCHEDULED` badge.
- [ ] **D3. Type Filtering**:
  - Click filter pills (`all`, `session`, `workshop`, `competition`, `talk`, `break`, `ceremony`) -> verify list filters instantly.
- [ ] **D4. Personal Agenda Bookmarking**:
  - Click `⭐️ Add to personal agenda` on a session -> verify badge toggles to `✅ In My Agenda`.
  - Click `⭐️ My Agenda (1)` filter toggle -> verify only bookmarked sessions remain visible.
  - Refresh the page -> verify personal agenda persists in `localStorage` (`eventos_agenda_<id>`).

---

### Section E: Campus & Venue Map (`/events/:id/map`)
- [ ] **E1. Interactive Leaflet Map**:
  - Map must render marker pins for the main venue, active zones, and session locations that have valid coordinates.
  - Clicking a marker opens a popup with location title, category, and address/description.
- [ ] **E2. Jump-to-Location Dropdown**:
  - Select an auditorium or zone from the "Jump to Location" dropdown -> verify Leaflet smooth-pans/zooms directly to that coordinate.
- [ ] **E3. Navigation Link**:
  - Click "Open in Navigation App ↗" -> verify external Google Maps opens with exact GPS coordinates.
- [ ] **E4. Missing Coordinates Fallback**:
  - For events without GPS coordinates, verify page renders clean venue address card without broken tile layers or map canvas.
- [ ] **E5. Role Separation**:
  - Verify attendee map view has **zero** organizer controls (no zone status dropdowns, no "Mark Crowded" buttons, no editing forms).

---

### Section F: Rules, FAQs & Contacts (`/events/:id/info`)
- [ ] **F1. General Rules & Guidelines**:
  - Verify numbered rules and guidelines list renders with clean spacing.
- [ ] **F2. Searchable FAQs**:
  - Type query in FAQ search input -> verify accordion questions filter in real time.
  - Click FAQ question -> verify answer smoothly expands and collapses.
- [ ] **F3. Contact Cards & Privacy Rules**:
  - Public contacts (helpdesk, faculty advisor) must be visible to all visitors.
  - `registered-only` contacts must display only when user has an active registration for this event.
- [ ] **F4. Downloadable Rulebooks & Documents**:
  - Downloadable PDFs/brochures must render with file size indicators.
  - `registered-only` documents must be blocked on server and hidden from non-registered visitors.

---

### Section G: Digital Passes (`/my-tickets`)
- [ ] **G1. Registration List**:
  - Visit `/my-tickets` -> verify all registered events for the logged-in attendee are listed.
- [ ] **G2. Digital Pass & Dynamic QR Code**:
  - Pass card must render attendee name, ticket number (`TICK-...`), event dates, venue, and a high-resolution QR code.
  - Verify ticket details are cached in `localStorage` (`eventos_cached_tickets`) so passes remain viewable even when offline.

---

### Section H: Attendee Profile (`/profile`)
- [ ] **H1. Personal Details**:
  - Edit name and phone number -> click "Save Changes" -> verify updates persist via `PUT /api/auth/me`.
- [ ] **H2. Institutional Email & Affiliation**:
  - Verify email address and affiliated college name are read-only.
  - Verified user displays green badge `✅ Verified College Student`.
  - Unverified user displays `⚠️ Pending Verification` with an active "Resend Verification Link" button.
  - Educational note explains affiliation rules based on verified institutional domain.

---

### Section I: Incident Reporting (`/events/:id/report` or `/report-incident`)
- [ ] **I1. Registration Verification**:
  - Attempt to report incident without being registered -> verify warning prevents submission.
- [ ] **I2. Incident Submission (Online)**:
  - Select category (medical, security, facilities, overcrowding, lost_found, other), priority, location description, and optional zone.
  - Submit form -> verify incident is created and success confirmation displays tracking ID.
- [ ] **I3. Offline Incident Queueing**:
  - Simulate offline mode (`navigator.onLine = false` or browser DevTools Network: Offline).
  - Submit incident -> verify item is saved to IndexedDB `syncQueue` with deterministic `operationId`.
  - Return online -> verify sync queue is dispatched without errors.

---

### Section J: Offline Experience & Event Pack Download
- [ ] **J1. One-Tap Pack Download**:
  - On `/events/:id`, click `⬇️ Download Event Pack`.
  - Verify success toast "Event Pack Saved! 📦".
  - Verify green confirmation banner displays `📦 Offline Pack Saved (vX)`.
- [ ] **J2. Zero-Internet Navigation**:
  - Set browser DevTools Network to "Offline" (or turn off Wi-Fi).
  - Navigate to `/events` -> verify cached events render with `⚡ Offline` badge and offline status notification.
  - Navigate to `/events/:id/schedule` -> verify sub-events render with `⚡ Offline Pack Schedule` banner.
  - Navigate to `/events/:id/map` -> verify offline coordinates view renders without broken tile network requests.
  - Navigate to `/my-tickets` -> verify digital QR passes render from local cache.

