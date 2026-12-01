# EventOS System Architecture

This document describes the current structural design, data model, security boundaries, external integrations, and operational workflows of EventOS.

---

## 1. System Context Diagram

```mermaid
flowchart TD
    subgraph Client ["Frontend — Netlify (React 19 + Vite 8)"]
        AttendeeUI["Attendee Portal (Discovery, Stripe Checkout, Passes, Maps)"]
        OrgUI["Organizer Command Center & Master Admin Portal"]
        Scanner["Camera Gate QR Scanner (html5-qrcode)"]
        WebCrypto["WebCrypto ECDSA Verifier"]
        LocalIDB["IndexedDB Store (idb)"]
    end

    subgraph Backend ["Backend — Render (Node.js + Express 4)"]
        API["REST API & Zod Validators"]
        AuthGuard["Dual-Namespace JWT + Role & Approval Guards"]
        EventAccess["Event Visibility Engine (404 Zero-Leakage)"]
        Workflow["Incident Workflow State Machine"]
        Signer["ECDSA P-256 Signing Service"]
        AuditSvc["Append-Only Audit Service"]
        Mailer["Mailer Service (Brevo HTTPS + SMTP Fallback)"]
        PushSvc["Notification & Web Push Worker"]
        SocketServer["Socket.IO Real-Time Server"]

        API --> AuthGuard
        API --> EventAccess
        API --> Workflow
        API --> Signer
        API --> AuditSvc
        API --> Mailer
        API --> PushSvc
    end

    subgraph External ["External Services & Persistence"]
        MongoDB[("MongoDB Atlas / Mongoose 8")]
        Brevo["Brevo HTTPS API (v3/smtp/email)"]
        Stripe["Stripe PaymentIntents API"]
        Google["Google OAuth 2.0"]
        WebPush["Browser Push Services (VAPID)"]
    end

    AttendeeUI -->|"HTTPS REST + Bearer JWT"| API
    OrgUI -->|"HTTPS REST + Organizer JWT"| API
    AttendeeUI <-->|"WSS event:${id} / user:${id}"| SocketServer
    OrgUI <-->|"WSS event:${id}:ops"| SocketServer

    API --> MongoDB
    Mailer -->|"HTTPS POST (Port 443)"| Brevo
    API -->|"HTTPS PaymentIntents"| Stripe
    API -->|"Token Verification"| Google
    PushSvc -->|"VAPID Push"| WebPush
```

---

## 2. Entity-Relationship Data Model

```mermaid
erDiagram
    College ||--o{ User : "affiliates"
    College ||--o{ Event : "hosts"

    User ||--o{ EventStaff : "assigned"
    Event ||--o{ EventStaff : "employs"

    User ||--o{ Registration : "registers"
    Event ||--o{ Registration : "admits"

    Event ||--o{ SubEvent : "schedules"
    Event ||--o{ Zone : "contains"
    Event ||--o{ EventDocument : "stores"
    Event ||--o{ Announcement : "broadcasts"

    Event ||--o{ Incident : "tracks"
    User ||--o{ Incident : "reports"
    User ||--o{ Incident : "assigned_to"

    Event ||--o{ AuditLog : "records"
    User ||--o{ AuditLog : "acts"

    College {
        ObjectId _id
        string name
        string slug
        stringArray emailDomains
        boolean allowSubdomains
        string status
    }

    User {
        ObjectId _id
        string name
        string email
        string role
        string organizerStatus
        string authProvider
        ObjectId college
        date emailVerifiedAt
        number tokenVersion
        boolean isActive
    }

    Event {
        ObjectId _id
        string name
        string eventType
        string status
        string visibility
        boolean isPaid
        number price
        string currency
        ObjectId college
        ObjectId organizer
        number packVersion
    }

    Registration {
        ObjectId _id
        ObjectId event
        ObjectId user
        string ticketId
        string status
        string paymentStatus
        string paymentId
        number amountPaid
        string currency
        date checkedInAt
    }

    Incident {
        ObjectId _id
        ObjectId event
        string title
        string status
        string priority
        ObjectId zone
        ObjectId reportedBy
        ObjectId assignedTo
        string source
    }

    AuditLog {
        ObjectId _id
        ObjectId event
        string action
        string entityType
        string summary
        object before
        object after
        string ip
        date at
    }

    PlatformSettings {
        string key
        object smtp
        object stripe
        object templates
    }
```

---

## 3. Server-Side Event Visibility Decision Flow

Every request for events, sub-events, documents, packs, or incident creation traverses `server/src/services/eventAccess.service.js`. Ineligible requests return **404 Not Found** rather than 403 to prevent information disclosure.

```mermaid
flowchart TD
    Start(["Incoming Request for Event"]) --> CheckStaff{"Is User Event Staff or Admin?"}

    CheckStaff -- Yes --> AllowAll["Allow Full Workspace Access (Every State)"]
    CheckStaff -- No --> CheckDraft{"Is Event Status 'Draft' or 'Cancelled'?"}

    CheckDraft -- Yes --> Return404["Return 404 Not Found"]
    CheckDraft -- No --> CheckVisibility{"Event Visibility Mode"}

    CheckVisibility -- "Public" --> AllowPublic["Allow Public Read Access"]

    CheckVisibility -- "College" --> CheckAuth{"Is User Affiliated With Event College?"}
    CheckAuth -- Yes --> AllowCollege["Allow College Read & Registration"]
    CheckAuth -- No --> Return404

    CheckVisibility -- "Private" --> CheckInvite{"Is User on EventAccess Whitelist?"}
    CheckInvite -- Yes --> AllowPrivate["Allow Private Access"]
    CheckInvite -- No --> Return404
```

---

## 4. Incident Lifecycle State Machine

Incident workflow is strictly enforced by `server/src/services/incidentWorkflow.service.js`. Invalid transitions return `HTTP 409 Conflict`.

```mermaid
stateDiagram-v2
    [*] --> reported : Attendee or Staff Reports Issue

    reported --> assigned : Organizer assigns Volunteer (incident:assign)
    reported --> cancelled : Cancelled (incident:assign or Reporter)

    assigned --> accepted : Volunteer accepts task
    assigned --> assigned : Reassign with reason (incident:assign)
    assigned --> reported : Volunteer declines / Unassigned
    assigned --> cancelled : Cancelled (incident:assign)

    accepted --> on_the_way : Volunteer marks en-route
    accepted --> cancelled : Cancelled (incident:assign)

    on_the_way --> arrived : Volunteer arrives on scene

    arrived --> resolved : Volunteer submits resolution note

    resolved --> [*] : Closed & Logged in Audit Trail
    cancelled --> [*] : Frees assigned volunteer
```

---

## 5. Transactional Email & Authentication Flow

Because Render's free tier blocks outbound SMTP ports (`25`, `465`, `587`), `server/src/services/mailer.service.js` dispatches transactional emails over HTTPS (`POST https://api.brevo.com/v3/smtp/email`) when `BREVO_API_KEY` is configured, falling back to Nodemailer SMTP or non-production console output. Verification, reset, and invite links are normalized via `getBaseUrl()` using `APP_BASE_URL`.
