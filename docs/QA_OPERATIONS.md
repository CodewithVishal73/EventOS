# QA Manual Walkthrough: Real-Time Operations, Incident Workflow & Volunteer Dispatch

This guide provides a reproducible, 2-browser manual walkthrough verifying the operations side of EventOS: incident reporting, automated volunteer recommendations, one-touch mobile status progression, live ops command center telemetry, and strict data privacy.

---

## 1. Prerequisites & Setup

1. **Start the backend server:**
   ```bash
   cd server
   npm run dev
   ```
   *Runs by default on `http://localhost:5000` (Socket.IO enabled on port 5000).*

2. **Start the frontend client:**
   ```bash
   cd client
   npm run dev
   ```
   *Runs on `http://localhost:5173`.*

---

## 2. Browser & Account Roles

| Persona | Browser Window | Route | Purpose |
| :--- | :--- | :--- | :--- |
| **Organizer / Dispatcher** | **Browser A** (Normal or Chrome) | `/organizer/login` | Monitors Ops Command Center, views ranked volunteer suggestions, dispatches tasks, manages venue zones |
| **Volunteer (Field Staff)** | **Browser B** (Incognito or Firefox) | `/login` -> `/volunteer` | Sets live availability/zone, accepts incident, executes 1-touch progression, resolves with note |
| **Attendee (Reporter)** | **Browser B** (or Tab 2) | `/login` -> `/report-incident` | Submits incident with location/zone, tracks progress live in `/my-reports` |

---

## 3. Step-by-Step 2-Browser Walkthrough

### Step 1: Organizer Opens Command Center (Browser A)
1. Sign in as an organizer: `organizer@campus.edu` / `password123`.
2. Open the event workspace: navigate to **Dashboard** -> Select your published event -> Click the **🚨 Operations** tab (or `/organizer/events/:id/operations`).
3. Notice:
   - **Live Ops Connected** indicator is green (`🟢 Live Ops Connected`).
   - Roster lists on-ground volunteers and their real-time availability.
   - Venue Zone Status telemetry bar displays all zones (`🟢 Normal`, `🟡 Warning`, `🔴 Critical`).

---

### Step 2: Attendee Reports Incident (Browser B)
1. In Browser B, sign in as a registered attendee (`student@campus.edu` / `password123`).
2. Navigate to **🚨 Report Incident** (`/report-incident`).
3. Select your registered event, fill in:
   - **Type:** `medical` (Medical / First Aid)
   - **Priority:** `high`
   - **Title:** `Dehydration at Main Stage`
   - **Location:** `Row 4 Near Soundboard`
   - **Zone:** `Main Stage (Zone A)`
   - **Description:** `Attendee feels dizzy and needs electrolyte packet.`
4. Click **Submit Incident Report**.
5. Observe the confirmation screen:
   - Prompts with **Track Incident Live in My Reports →**.
   - Click the button to land on `/my-reports`.

---

### Step 3: Instant Live Ops Alert & Smart Dispatch (Browser A)
1. Switch back to **Browser A** (Organizer window).
2. **Without page reload**:
   - The new incident `Dehydration at Main Stage` appears at the top of the incident board with a `HIGH` badge.
   - If priority was `critical`, an audible chime triggers and a red banner pulses (respecting `prefers-reduced-motion`).
3. Click the incident card to slide open the **Detail Drawer**.
4. Click **🎯 Dispatch Volunteer**:
   - The Assignment Modal opens.
   - Notice the **Automated Suggestions Engine**: volunteers in `Main Stage (Zone A)` who are `available` are ranked with the highest match score at the top.
   - Select the recommended volunteer (`Volunteer Alice`).
5. Click **Confirm Assignment**.

---

### Step 4: Volunteer Accepts & Advances Task (Browser B)
1. In Browser B, sign in as `Volunteer Alice` (or switch to the volunteer profile) and open **🤝 Volunteer Tools** (`/volunteer` or `/assignments`).
2. Notice:
   - Real-time notification: task `Dehydration at Main Stage` immediately populates under **Active Assignments**.
   - One-touch mobile action buttons are rendered (large 48px thumb targets).
3. Click **🤝 Accept Assignment**:
   - Status updates to `accepted`.
   - In Browser A (Organizer Command Center), the timeline and status instantly update to `accepted`.
4. Click **🚗 On The Way**:
   - Status transitions to `on-the-way`.
5. Click **📍 Arrived at Location**:
   - Status transitions to `arrived`.
6. Click **✅ Complete & Resolve**:
   - A modal appears: **A resolution note is strictly required**.
   - Enter note: `Gave attendee oral rehydration salts and water. Attendee resting comfortably.`
   - Click **Mark Resolved**.

---

### Step 5: Attendee Verification & Privacy Check (Browser B)
1. In Browser B, switch back to the Attendee session and open **My Reports** (`/my-reports`).
2. Notice:
   - The progress tracker shows the incident is fully completed (`RESOLVED`).
   - The resolution note is displayed clearly.
   - **Privacy Verification**: The assigned volunteer's name is shown, but their **personal phone number remains hidden/masked** because `shareVolunteerPhone` was not enabled.

---

### Step 6: Strict Conflict Handling (409 Conflict Test)
1. Attempt to reassign or advance an already `resolved` incident.
2. The server strictly enforces the state machine:
   - HTTP **409 Conflict** is returned with the allowed next states (`[]` empty for terminal states).
   - The client informs the user cleanly without crashing or corrupted state.

---

### Step 7: Venue Zone Telemetry Toggle (Browser A)
1. In Browser A, click any zone button in the Venue Zones bar (e.g., `Main Hall (Normal)`).
2. Confirm the prompt to switch status to `warning` or `critical`.
3. Notice that the status badge updates instantly across all connected organizer and attendee displays via the `zone:updated` Socket.IO broadcast.

