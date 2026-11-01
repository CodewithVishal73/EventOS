# EventOS — Notification Pipeline Architecture & Specifications

## 1. Overview
The EventOS Notification Pipeline delivers targeted, real-time, and scheduled communications to event participants, volunteers, and staff.

Announcements (`Announcement` model) remain the **content record**; notifications (`Notification` model) represent **delivery instances**. Notifications never duplicate announcement storage.

```
+-----------------------------------------------------------------------------------+
|                               Notification Sources                                |
|  - Manual Organizer Compose (All registered, College, Staff, Volunteers)          |
|  - Automatic Triggers:                                                            |
|      * Announcement Published ("also notify")                                     |
|      * SubEvent Schedule Change / Room Move (agenda subscribers target)           |
|      * Incident Status Advance (reporter) / Assignment (volunteer)                |
|      * Registration Confirmation (attendee)                                       |
|  - Scheduled Reminders (Leave-by agenda alerts, session starts)                   |
|  - Emergency Broadcast (2-step confirmed, rate-limited)                           |
+-----------------------------------------------------------------------------------+
                                          |
                                          v
                   +-----------------------------------------------+
                   |           Audience Resolution Engine          |
                   |  - Enforces canViewEvent strictly             |
                   |  - Filters by event staff, college, agenda    |
                   +-----------------------------------------------+
                                          |
                                          v
                   +-----------------------------------------------+
                   |          Preference & Quiet Hours Filter      |
                   |  - Category Mutes (announcements, schedule,   |
                   |    venue, reminders, incidents)               |
                   |  - Quiet Hours (from/to in user timezone)     |
                   |  * URGENT priority bypasses all mutes & quiet |
                   +-----------------------------------------------+
                                          |
                                          v
                   +-----------------------------------------------+
                   |                  Fan-Out                      |
                   |  - Creates UserNotification rows (capped)     |
                   |  - Socket.IO emit to room user:{id}           |
                   |  - Batch Web Push via VAPID (concurrency lim) |
                   |  - Auto-prunes 404/410 PushSubscriptions      |
                   +-----------------------------------------------+
```

---

## 2. Models & Data Structures

### `Notification`
Represents an event-level notification or broadcast.
- `event`: ObjectId reference to `Event`.
- `kind`: `'announcement' | 'schedule-change' | 'venue-change' | 'cancellation' | 'reminder' | 'urgent' | 'incident-update' | 'assignment' | 'registration' | 'system'`.
- `title`: String (max 100 characters).
- `body`: Plain text string (max 500 characters, HTML stripped).
- `link`: Optional `{ type: 'schedule' | 'place' | 'incident' | 'document' | 'event' | 'ticket', id: String }`. Validated against internal routes only.
- `audience`:
  - `type`: `'all-registered' | 'college' | 'agenda-subscribers' | 'volunteers' | 'staff' | 'specific-users'`.
  - `subEventId`: Required when `type === 'agenda-subscribers'`.
  - `userIds`: Required when `type === 'specific-users'`.
- `priority`: `'normal' | 'urgent'`.
- `scheduledAt`: Optional Date for deferred delivery.
- `sentAt`: Timestamp when delivery completed.
- `status`: `'draft' | 'scheduled' | 'sending' | 'sent' | 'cancelled' | 'failed'`.
- `source`: `{ type: 'manual' | 'announcement' | 'event-update' | 'incident' | 'reminder' | 'system', id: ObjectId }`.
- `dedupeKey`: Optional unique sparse index to guarantee idempotency.
- `stats`: `{ totalRecipients, inAppDelivered, pushSent, pushFailed, readCount }`.

### `UserNotification`
Recipient inbox row tracking delivery and read status.
- `user`: ObjectId reference to `User`.
- `notification`: ObjectId reference to `Notification`.
- `event`: ObjectId reference to `Event`.
- `readAt`: Date when participant read the notification (null if unread).
- `deliveredInApp`: Boolean flag.
- `push`: `{ status: 'pending'|'sent'|'failed'|'not_applicable', attempts: Number, lastError: String }`.
- Indexes: `{ user: 1, createdAt: -1 }`, `{ user: 1, readAt: 1 }`, `{ notification: 1 }`.

### `NotificationPreference`
User delivery and category preferences.
- `user`: ObjectId reference to `User`.
- `event`: Optional ObjectId reference (for per-event overrides).
- `categories`: Map of `{ announcements: Boolean, schedule_changes: Boolean, venue_changes: Boolean, reminders: Boolean, incidents: Boolean }`.
- `quietHours`: `{ from: 'HH:MM', to: 'HH:MM', tz: 'Timezone string' }`.
- `pushEnabled`: Boolean flag.

### `PushSubscription`
Web Push API subscription records.
- `user`: ObjectId reference to `User`.
- `endpoint`: Unique endpoint URL issued by push service (Chrome FCM, Mozilla autopush, Apple WebPush).
- `keys`: `{ p256dh: String, auth: String }`.
- `userAgent`: Client user-agent string.

---

## 3. Honest Limitations & Engineering Boundaries

1. **No Absolute Delivery Guarantee**:
   Web Push depends entirely on third-party push gateways (Google FCM, Mozilla, Apple Push). Network conditions, battery savers, and OS-level app standby may delay delivery.
2. **iOS Home-Screen Installation Requirement**:
   On iOS Safari (16.4+), Web Push notifications function **only** when the application has been added to the user's Home Screen (`display: standalone`). The client automatically detects iOS and guides the user.
3. **No Background Reminders When Completely Offline**:
   When a device has no active internet connection and the browser is closed, offline background workers cannot wake up without native OS push services. Scheduled reminders require internet connectivity or an active foreground session.
4. **No SMS or WhatsApp Business API**:
   To avoid recurring subscription costs and carrier charges, EventOS relies strictly on Web Push, Socket.IO in-app deliveries, and client-side `wa.me` / `tel:` intent links.
5. **Emergency Broadcast Limits**:
   To prevent panic and spam, Emergency Broadcasts:
   - Require the `notify:emergency` permission.
   - Require a two-step confirmation token (`confirm: false` generates token, `confirm: true` executes).
   - Are strictly rate-limited to **3 broadcasts per hour per event** with a minimum cooldown period.
   - Bypasses all category mutes and quiet hours.

---

## 4. Endpoints Reference

### Attendee Endpoints (`/api/me/notifications`)
- `GET /`: Cursor-paginated notifications (`?limit=15&cursor=...&unreadOnly=true&eventId=...`).
- `GET /unread-count`: Returns `{ unreadCount: Number }`.
- `POST /:id/read`: Marks a single notification as read.
- `POST /read-all`: Marks all notifications as read (optional `eventId` scope).
- `GET /preferences`: Fetches user category mutes and quiet hours.
- `PUT /preferences`: Updates user preferences.
- `GET /vapid-public-key`: Fetches VAPID public key for Web Push registration.
- `POST /push-subscription`: Registers a browser push subscription.
- `DELETE /push-subscription`: Deregisters a push subscription.

### Organizer Endpoints (`/api/organizer/events/:id/notifications`)
- `GET /`: Lists sent and scheduled notifications with delivery stats.
- `POST /`: Composes or schedules a targeted notification (enforces `notify:send`).
- `POST /preview-audience`: Calculates exact live recipient count for selected audience criteria.
- `GET /templates`: Returns pre-composed situational templates.
- `PATCH /:id/cancel`: Cancels a pending scheduled notification.
- `POST /emergency`: Executes 2-step confirmed emergency broadcast (enforces `notify:emergency`).

