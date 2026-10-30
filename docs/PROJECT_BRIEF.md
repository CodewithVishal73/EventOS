# EventOS Project Brief

## Purpose
EventOS is a centralized event information and management platform for colleges. Organizers maintain complete, accurate event information and run event operations from one portal. Attendees find answers (where, when, rules, registration, contacts, changes) without asking volunteers. It is offline-first: attendees download an Event Pack (schedule, map, rules, contacts) and use it with no internet; organizers get a command center with incidents and volunteers. Supported event types: college fests, hackathons, workshops, conferences, exhibitions, sports events. Optional sections per event; never require every field.

## Stack (PRESERVE - do not migrate)
MongoDB + Express + React + Node. Client: React 19, Vite, react-router-dom 7, axios, socket.io-client, idb, html5-qrcode, qrcode, date-fns. Server: Express 4, Mongoose 8, jsonwebtoken, bcryptjs, socket.io, qrcode, uuid, cors, dotenv (ES modules). Prefer existing dependencies. Allowed additions over the project: zod, helmet, express-rate-limit, nodemailer, multer, leaflet, react-leaflet, vite-plugin-pwa, vitest, supertest, mongodb-memory-server, @testing-library/react, jsdom, oxlint. Ask before adding anything else and justify every new dependency in the report.

## Original audit (state before work started)
Implemented but unverified: JWT register/login, Event routes, Event Pack endpoint + IndexedDB storage, incident state machine in server/src/controllers/incident.controller.js, zones, volunteers, Socket.IO server, offline sync queue, QR ticket/update generation, scanner page.
Known bugs: toast destructuring wrong in CreateEventPage/EventPackPage/OrganizerDashboard; OrganizerDashboard uses useSocket() wrongly; SocketContext.connect() never called; EventPackPage saveEventPack(id, pack) signature mismatch; ReportIncidentPage uses uuidv4 without import; broadcast QR request/response mismatch; dashboard counters use non-existent statuses; api.js redirects every 401 to /login; sync.controller marks unsupported ops "applied"; seed.js deletes all data without guard.
Security holes: register() trusts client role (anyone can be organizer); GET /events and /events/:id expose drafts, registrations and organizer email; req.body mass-assigned into create/update everywhere; no ownership checks (any organizer edits any event; any user lists/changes any incident); socket rooms unauthorized; no validation, rate limiting or helmet; isActive never enforced; QR payloads are unsigned JSON; README claims things that do not exist (Ticket model, /api/tickets/scan, signed QR).

## Roles and permissions (target design)
- Account roles on User: attendee, organizer, admin. Volunteer is NOT an account role; it is an event-level assignment.
- Organizer and admin accounts are created only by admin action or organizer invite. A verified college email NEVER grants organizer or staff privileges. The client can never choose a role.
- EventStaff (event, user, role): owner, editor, ops, volunteer, viewer.
- Permissions (server/src/config/permissions.js): event:edit, event:publish, event:visibility, schedule:manage, content:manage, staff:manage, incident:view, incident:assign, incident:update (volunteer: only incidents assigned to them), zone:manage, volunteer:manage, checkin:scan, audit:view, analytics:view. owner = all; editor = event, schedule, content; ops = incident, volunteer, zone, checkin; volunteer = incident:update(own), own availability, checkin:scan; viewer = read-only. admin = everything plus colleges and organizer invites.
- Enforce permissions in middleware AND in services/controllers. Frontend hiding is cosmetic only.

## Authentication
Two experiences: attendee portal (/login, /register, /verify-email) and organizer portal (/organizer/login, /organizer/accept-invite, everything else under /organizer/*). Bearer JWT with claims id, aud ('attendee'|'organizer'), tokenVersion. protect() reloads the user and rejects inactive users or tokenVersion mismatch; each namespace rejects the wrong audience. Password min 8, bcrypt. Email normalized (trim, lowercase). Validate every request body with zod; never place raw req.body values into queries or create/update calls (whitelist fields).

## Colleges and affiliation
College {name, slug, emailDomains[], allowSubdomains, status}. A user is affiliated ONLY after verifying their email: the verified address's domain must exactly match a College domain (subdomain only if allowSubdomains). Never trust a client-supplied college. Personal/unlisted domains: account allowed, college = null, public events only. Unverified users are treated as unaffiliated and cannot register for events.

## Event visibility (server-side, everywhere)
Event.visibility: public | college | private. Event.status: draft -> published -> live -> completed | cancelled (validated transitions).
- Anonymous or unaffiliated: published/live/completed PUBLIC events only.
- Verified user of college C: public events, plus college events where event.college = C, plus private events they are explicitly invited to. Drafts are never visible to attendees.
- Staff of an event (and admin) see that event in every state.
- Hidden events return 404 (not 403). Apply the same check to list/search, detail, schedule, sub-events, FAQs, announcements, documents, packs, maps/zones, ticket QR, registration, incident creation, and socket room joins. Documents are served only through an authorized route, never by public URL.
Single source of truth: server/src/services/eventAccess.service.js (buildEventVisibilityFilter(user), canViewEvent(user,event), canManageEvent(user,event,permission)).

## Offline design
Event Pack = versioned snapshot (event, schedule, sub-events, zones/map data, rules, FAQs, contacts, announcements, document metadata) stored in IndexedDB. Pack manifest and QR payloads are signed with ECDSA P-256; the public key ships inside the pack so devices verify offline with WebCrypto; the private key lives only in server env. QR is only a data carrier; do not claim device-to-device networking. QR update payload: type, eventId, updateId, baseVersion, newVersion, issuedAt, expiresAt, change, signature; reject wrong event, expired, stale, or tampered updates with a visible reason; never silently overwrite newer data. Offline actions are queued in IndexedDB and synced with per-user idempotency keys; sync results must be honest (applied / rejected with reason / conflict). Conflict policy: server version wins for event content; offline incident reports are additive. The UI must show offline status and sync counts.

## Incident lifecycle
reported -> assigned -> accepted -> on-the-way -> arrived -> resolved; cancel allowed from reported/assigned/accepted. Enforced server-side in one transition function used by every route. Volunteers advance only their own incidents; assign/cancel/reassign need incident:assign. Every transition records actor and timestamp in the incident timeline and the audit log.

## Out of scope (do not build unless I approve)
AI crowd prediction, computer vision, IoT, peer-to-peer networking, social-network features. An optional information assistant comes last and must answer only from visible published event data with sources.

## Quality bar
Mobile-first, responsive, consistent with the existing design system (client/src/index.css and current page styles). Loading, empty and error states everywhere. Accessible forms (labels, keyboard, focus, contrast). No placeholder implementations; no mock data presented as real data. Tests for every security rule.

## Working rules
- Read relevant files before editing. Make real changes in small steps. Run build/tests after each step and fix regressions you introduce.
- Never claim success without evidence; mark anything untested as "untested".
- No unnecessary refactoring. Do not overwrite working behavior without a reason.
- No commits unless explicitly allowed. No secrets in code or git.
- After every prompt, append an entry to docs/PROGRESS.md and give this REPORT: (1) files changed/created and why, (2) commands run with real results, (3) acceptance criteria met / not met, (4) untested or assumed items, (5) remaining tasks.

## Addendum A: Navigation, Notifications, Help Hub

### Reuse rules (no duplicates)
Reuse: Zone, SubEvent, Contact, Announcement, EventUpdate, EventDocument, Registration, EventStaff, canViewEvent/canManageEvent, requirePermission, the signed pack + contentHash, the offline queue + SyncStatus, auditLog.service, Socket.IO rooms (event:{id}, event:{id}:ops, user:{id}), the incident workflow. Extend them; do not create parallel versions. Extend EventMapPage from Prompt 6 (do not add a second map page).

### Navigation
- Place (POI): building, venue, washroom, food, first-aid, help-desk, registration-desk, parking, gate, atm, charging, prayer-quiet-room, accessible-entrance, lift, stairs, other. Fields include level, optional parent building, opening hours, accessibility attributes, aliases, status (open/closed/temporarily-closed), visibility (public|registered-only|staff-only), linked zone.
- Walkway graph: MapNode + MapEdge per event, with levels, connectors (stairs/lift/ramp), step-free flag, closures with reason, computed lengths. Organizer draws or imports it; validation reports disconnected parts and unsnapped places.
- Routing runs ON THE DEVICE from the pack (works offline): A*, profiles default/step-free/avoid-stairs, closures excluded, multi-floor, turn-by-turn text, walking time, off-route detection and re-route. One shared implementation with unit tests. No server routing endpoint.
- Start point: my location (Geolocation API), a chosen place, or scanning a place QR. Live position stays on the device and is NEVER sent to the server. No fake indoor positioning.
- Outside campus: link to external maps directions (Google, Apple, OpenStreetMap; no API key).
- Offline visuals: schematic SVG renderer (graph + places + optional floor-plan image overlay) when tiles are unavailable. Tile URL/attribution configurable (VITE_MAP_TILE_URL, VITE_MAP_ATTRIBUTION); default OpenStreetMap with attribution and a documented usage-policy note.
- Personal agenda (UserAgendaItem) is stored on the server and synced via the offline queue (agenda:add / agenda:remove), so notifications can target agenda subscribers.

### Notifications
- Notification (content/audience/schedule) + UserNotification (per recipient, read state) + NotificationPreference + PushSubscription. Channels: in-app inbox with realtime (socket user room) and Web Push (web-push, VAPID keys in env). Optional email for urgent only. No SMS, no WhatsApp Business API.
- Kinds: announcement, schedule-change, venue-change, cancellation, reminder, urgent, incident-update, assignment, registration, system. Urgent cannot be muted. Quiet hours and per-category mute for the rest.
- Audiences resolve only among users who can view the event. Emergency broadcast needs permission notify:emergency and a confirm step, with rate limits.
- Honest limits are documented (push not guaranteed, iOS needs an installed PWA, no offline background reminders).

### Wi-Fi and info
- WifiNetwork passwords are encrypted at rest (AES-256-GCM, key in env), returned only to eligible audiences (public|registered|checked-in|volunteers|staff), optionally included in the offline pack (documented risk, cleared on logout/delete offline data). Wi-Fi join QR uses the standard WIFI: format. InfoCard for general quick info (parking, transport, lost-and-found, check-in instructions, rules). Links limited to https/tel/mailto/internal.

### Contacts and help
- Contact gains: kind, E.164 phone/WhatsApp number, availability, audience (public|registered|assigned-only|staff-only). HelpCategory maps issue types to ordered contacts. Volunteers opt in per event (VolunteerContactConsent) before any number is shown. The reporter sees the assigned volunteer's contact only if the organizer enabled sharing, the volunteer consented, and the incident is active (plus a short grace period); otherwise the help desk contact is shown. WhatsApp/call/SMS are plain links (wa.me, tel:, sms:) with a prefilled message; nothing is sent by the platform. Contact reveals are audited without storing numbers in logs.
- A participant's own phone is shared with a volunteer only when the participant ticks "allow volunteer to call me" on the report.

### Permissions added (update server/src/config/permissions.js and docs)
map:manage, notify:send, notify:emergency, wifi:manage, help:manage. owner = all; editor = map:manage, notify:send, wifi:manage, help:manage; ops = notify:send, notify:emergency, help:manage; volunteer/viewer = none of these. admin = all.

### Pack additions
The pack gains map (places visible to the requester, nodes, edges, levels, overlay metadata), help categories + contacts allowed for the requester, wifi networks flagged for the pack, info cards, and agenda. Keep it compact; target under 500 KB typical (warn above 1 MB). Overlay images are stored as separate Blobs in IndexedDB, fetched through an authorized route.

## Decision update: organizer sign-up
1. Organizers MAY self-register through the organizer portal. The role is decided by the SERVER route, never by a client field. The generic /api/auth/register keeps ignoring any role/college field and always creates an attendee.
2. ORGANIZER_SIGNUP_MODE env (names only in .env.example): open | approval | invite. Default `open` when NODE_ENV !== production, and `approval` in production unless set. open: organizer is active after email verification. approval: organizer account is created as pending and cannot create or publish events until an admin approves. invite: self sign-up disabled (existing invite flow only).
3. One person = one account (unique email). Organizer/admin accounts may ALSO use the attendee portal (attendee login accepts any active role and issues an attendee-audience token that carries no organizer power). The organizer portal accepts only organizer/admin accounts and issues the organizer-audience token. Update the earlier tests that asserted "attendee login rejects organizers" to reflect this, and keep the tests that prove an attendee token can never call organizer endpoints.
4. An existing attendee can become an organizer via "Become an organizer" (authenticated, verified email), subject to the same signup mode and audited.
5. College for organizers is derived ONLY from the VERIFIED email domain: (a) domain matches an active College -> organizer is affiliated; (b) free-mail domain (maintain a denylist: gmail.com, yahoo.com, outlook.com, hotmail.com, icloud.com, proton.me, etc.) -> independent organizer, college = null, may create only PUBLIC events; (c) unknown institutional domain -> create a College with status 'unverified' for that domain (organizer becomes its first owner; admin can later approve, rename or merge in the admin page), so college-only events work for users verified on that domain. Never trust a client-supplied college. A verified college email never grants admin.
6. Email verification is required before an organizer can PUBLISH an event or send invites; drafts can be created before verification. Attendees must verify before registering for events.
7. Dev convenience, honored ONLY when NODE_ENV !== production: DEV_AUTO_VERIFY_EMAIL=true marks new accounts verified; otherwise the verification and reset links are printed to the server console AND shown in a dev-only banner/response field so testing needs no inbox. Fail fast in production if SMTP is not configured.
8. Bootstrap admin: `npm run create-admin` in server/ reads ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD from env or prompts interactively, creates or promotes exactly that account, never prints the password, refuses weak passwords. No hard-coded admin credentials anywhere.

