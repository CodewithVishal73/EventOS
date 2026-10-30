# EventOS Core User Journeys

This document details the end-to-end user journeys for both **Campus Event Organizers** and **Student / General Attendees** within the EventOS MERN platform.

---

## Journey 1: The Organizer Experience

### 1. Account Creation & Institutional Affiliation
- **Self-Registration Portal (`/organizer/signup`)**:
  - The prospective organizer enters their Name, Email, Password, optional Phone, and optional Institution Name.
  - **Email Domain Derivation**:
    - **Institutional Domains (`@apex.example`)**: The platform matches the active `College` entity and automatically links the organizer to their campus.
    - **Personal / Free-Mail Domains (`@gmail.com`, `@yahoo.com`)**: The organizer is created as an independent organizer (`college: null`), restricted to publishing public events.
    - **Unrecognized Institutional Domains (`@mit.example`)**: Automatically creates an unverified college entity with `isVerified: false` and `status: 'pending'` for administrator review.
  - **Signup Mode Enforcement (`ORGANIZER_SIGNUP_MODE`)**:
    - `open`: Instantly grants `approved` status and logs the organizer in.
    - `approval`: Flags `organizerStatus: 'pending'` and routes to the administrator queue.
    - `invite`: Rejects public self-registration with HTTP 403, requiring an invite token.

### 2. Ops Command Center & Onboarding
- Upon logging in (`/organizer/login`), organizers land on the **Ops Dashboard (`/organizer/dashboard`)**.
- A prominent **Launchpad Checklist** guides new organizers through:
  1. Verifying affiliation and identity.
  2. Launching the event creation wizard.
  3. Configuring custom registration forms and waitlist policies.
  4. Synchronizing offline packs and monitoring check-in gates.

### 3. Event Creation & Configuration (`/organizer/events/new`)
- **Step 1: Essentials**: Event name, tagline, description, event type, and tags.
- **Step 2: Schedule & Dates**: Start and end date/time with strict chronological validation.
- **Step 3: Venue & Map**: Venue name, physical address, and interactive map coordinates.
- **Step 4: Registration & Custom Questions**:
  - Registration mode (`internal`, `external`, or `none`).
  - Maximum capacity with atomic database locks.
  - Optional waitlist queue toggle (auto-promotes queue on attendee cancellations).
  - Optional organizer approval requirement before digital passes are granted.
  - Up to 10 custom attendee questions (Text, Dropdown select, Paragraph) with required flags.
- **Step 5: Sections & Publishing**:
  - Enable/disable schedule, maps, incident command, documents, FAQs, and contacts.
  - Save as `draft` or transition to `published`.

### 4. Attendee Roster & Registrations Management
- In the event workspace (`/organizer/events/:id/registrations`), organizers can:
  - Filter registrations by status (`registered`, `pending_approval`, `waitlisted`, `cancelled`, `rejected`).
  - Search by Ticket ID, Attendee Name, or Email.
  - Click **📝 Answers** to inspect participant responses (T-Shirt sizes, dietary requirements, GitHub links).
  - One-click actions to **Approve**, **Reject**, or **Promote from Waitlist**.
  - **Export CSV** with formula injection sanitization (`=`, `+`, `-`, `@` escaped with single quotes `'`).

---

## Journey 2: The Attendee Experience

### 1. Attendee Onboarding & Dual-Portal Sign-In
- **Attendee Registration (`/register`)**:
  - Attendees sign up with Name, Email, Password, and Phone.
  - New accounts default strictly to `attendee` role and `college: null` until verified.
- **Dual-Portal Sign-In (`/login`)**:
  - Any organizer or platform administrator can log into the attendee portal using their existing email and password.
  - The backend server issues a JWT token scoped to `aud: 'attendee'`, enabling organizers to register for events and volunteer without needing a secondary account.
- **Email Verification (`/verify-email`)**:
  - Confirms the student's institutional email and links them to their college campus.

### 2. Discovering Events & Event Detail View
- Attendees browse available events on `/events`.
- Events can be filtered by Public vs College-Only (visible only to affiliated students).
- On the event detail page (`/events/:id`):
  - If registration has custom questions, clicking **🎟️ Register for Event** opens an interactive modal.
  - Required questions are validated client-side and verified server-side.
  - If the event is full and waitlist is enabled, the button seamlessly switches to **⏳ Join Event Waitlist**.

### 3. Digital Pass Management (`/my-tickets`)
- Confirmed attendees receive a cryptographically signed ECDSA P-256 QR pass (`APEX-DEMO-TICKET-xxx`).
- The ticket pass is cached locally in IndexedDB and localStorage, enabling full offline cold-start at the gates.
- Waitlisted attendees see their queue status:
  - When an active attendee cancels, the server automatically promotes the next waitlisted applicant.
- Attendees can cancel their registration (`DELETE /api/events/:id/register`) directly from the interface.

### 4. In-App Upgrade to Organizer
- Verified attendees wishing to publish events can navigate to **Profile (`/profile`)**.
- A dedicated **"Organize Campus Events & Lead Operations"** card offers an immediate upgrade via `POST /api/auth/become-organizer`.
- Upgrading instantly grants organizer status and unlocks the Ops Portal (`/organizer/dashboard`).

