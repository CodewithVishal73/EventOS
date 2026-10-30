# EventOS Organizer Portal — Manual QA Checklist

This manual checklist outlines the exact test steps to verify the organizer experience, from authentication to event creation, content management, role restrictions, and cross-college isolation.

---

## 1. Authentication & Navigation Setup
- [ ] **Step 1.1**: Open the app at `/organizer/login`.
- [ ] **Step 1.2**: Sign in with seeded College A organizer credentials (`organizer@collegea.edu` / `Password123!`).
- [ ] **Expected Result**: Successfully redirects to `/organizer/dashboard`. The top bar displays the **OPS** badge, college affiliation (`College of Engineering & Technology A`), user name, and the "Create New Event" button.

---

## 2. Event Creation Wizard (`/organizer/events/new`)
- [ ] **Step 2.1**: Click **➕ Create New Event** in the dashboard.
- [ ] **Step 2.2**: In **Step 1 (Basics)**:
  - Leave Title blank and click "Next Step" → Observe validation error: *"Event name is required"*.
  - Enter Name: `Winter Hackathon 2026`, Type: `Hackathon`, Tags: `coding, ai, web3`. Click "Next Step".
- [ ] **Step 2.3**: In **Step 2 (Dates & Venue)**:
  - Enter Start Date: Tomorrow 09:00, End Date: Day after tomorrow 18:00.
  - Enter Venue Name: `APJ Abdul Kalam Computing Center`.
  - Click on the interactive Leaflet map to drop a pin.
  - Click "Next Step".
- [ ] **Step 2.4**: In **Step 3 (Audience)**:
  - Verify visibility default is `College-Restricted` (tied to College A).
  - Select `Public` or `College-Restricted`. Click "Next Step".
- [ ] **Step 2.5**: In **Step 4 (Registration)**:
  - Keep `Internal Registration`, set capacity to `250`. Click "Next Step".
- [ ] **Step 2.6**: In **Step 5 (Sections)**:
  - Click the `Hackathon` preset button. Observe schedule, map, faqs, documents, contacts, and announcements are toggled ON. Click "Next Step".
- [ ] **Step 2.7**: In **Step 6 (Review & Publish)**:
  - Verify all checklist items display `✓ Ready`.
  - Click **🚀 Publish Event Now**.
- [ ] **Expected Result**: Event is created with `status: 'published'` and redirects directly into the workspace at `/organizer/events/:id`.

---

## 3. Content Management in Event Workspace
- [ ] **Step 3.1 (Schedule & Conflict Detection)**:
  - Navigate to the **Schedule** tab.
  - Click **Add Sub-Event**: Title `Opening Ceremony`, Time: 09:00 - 10:00, Venue: `Main Auditorium`. Click Save.
  - Click **Add Sub-Event**: Title `Keynote Speaker`, Time: 09:30 - 10:30, Venue: `Main Auditorium`. Click Save.
  - **Expected Result**: Yellow conflict warning banner appears: *"Schedule Conflict Warning: Overlapping sessions detected in the same venue"*.
  - Edit `Keynote Speaker`, change time to 10:00 - 11:00. Click Save.
  - **Expected Result**: A prompt asks: *"Would you like to automatically post a schedule-change announcement to alert attendees?"* Click "Broadcast Announcement".
- [ ] **Step 3.2 (FAQs)**:
  - Navigate to the **FAQs** tab.
  - Click **Add FAQ**: Question: `Is food provided?`, Answer: `Yes, lunch and dinner are covered for registered participants.`, Published: Checked. Click Save.
  - **Expected Result**: FAQ is listed with category badge.
- [ ] **Step 3.3 (Committee Contacts & Privacy)**:
  - Navigate to the **Contacts** tab.
  - Add Contact 1: Name `General Helpdesk`, Phone `+91 99999 11111`, Visibility `Public`.
  - Add Contact 2: Name `Emergency Medical Staff`, Phone `+91 99999 22222`, Visibility `Registered Only`.
  - **Expected Result**: Both contacts appear with visibility badges. Unregistered attendees querying the API only see the public contact.
- [ ] **Step 3.4 (Document Upload via Multer)**:
  - Navigate to the **Documents** tab.
  - Click **Upload Document**: Title: `Hackathon Rulebook`, Kind: `Rulebook`, select a `.pdf` file (<10MB). Click Upload.
  - **Expected Result**: File is stored in `server/storage/`, appears in the list with size, and clicking "Download" streams the file with `X-Content-Type-Options: nosniff`.
- [ ] **Step 3.5 (Registrations Roster & CSV Export)**:
  - Navigate to the **Registrations** tab.
  - Verify attendee table renders ticket ID, attendee name, email, and status.
  - Click **Export CSV** → Browser downloads `registrations-<id>.csv`.
- [ ] **Step 3.6 (Version Updates Log)**:
  - Navigate to the **Updates** tab.
  - **Expected Result**: Observe pack version increments (e.g., v2, v3, v4) along with changelog summaries for each sub-event and announcement change.

---

## 4. Role-Based Permissions & Cross-College Isolation
- [ ] **Step 4.1 (Viewer Account Restriction)**:
  - Log in with a viewer or volunteer account for this event.
  - Open `/organizer/events/:id`.
  - **Expected Result**:
    - The **Staff** tab is completely hidden from the tab bar.
    - The **Details** tab displays a lock banner: *"Read-only view. You do not have permission (`event:edit`) to modify event details"*, and all inputs are disabled.
    - In **Overview**, the "Publish" / "Unpublish" buttons are hidden.
    - Direct API mutations (e.g. `PUT /api/organizer/events/:id` or `POST /sub-events`) are rejected by the server with `403 Not authorized`.
- [ ] **Step 4.2 (Cross-College Organizer Isolation)**:
  - Sign in with an organizer from College B (`organizer@collegeb.edu`).
  - Attempt to open the URL of a College A private/college-restricted event: `/organizer/events/<college-a-event-id>`.
  - **Expected Result**: The workspace immediately renders a clean **404 Event Not Found** screen (*"The event you are trying to view does not exist or belongs to another college institution"*). Direct API requests return HTTP 404.

