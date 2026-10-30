# EventOS System Architecture

This document describes the structural design, data model, security boundaries, and offline synchronization mechanisms of the EventOS platform.

---

## 1. System Context Diagram

```mermaid
flowchart TD
    subgraph Attendees ["Attendee Experience"]
        BrowserApp["Vite React PWA (Attendee Portal)"]
        LocalIDB["IndexedDB Offline Store"]
        WebCrypto["WebCrypto ECDSA Validator"]
        BrowserApp <--> LocalIDB
        BrowserApp <--> WebCrypto
    end

    subgraph Organizers ["Organizer Experience"]
        OrgPortal["Organizer Command Center & Portal"]
        Scanner["Camera Gate QR Scanner"]
        OrgPortal <--> Scanner
    end

    subgraph Backend ["EventOS Server (Node.js & Express)"]
        API["REST API Router & Zod Validators"]
        EventAccess["Event Access & Visibility Engine"]
        Workflow["Incident Workflow State Machine"]
        Signer["ECDSA P-256 Signing Service"]
        AuditSvc["Append-Only Audit Service"]
        SocketServer["Socket.IO Real-Time Dispatch Server"]
        
        API --> EventAccess
        API --> Workflow
        API --> Signer
        API --> AuditSvc
    end

    subgraph Database ["Persistence Layer"]
        MongoDB[("MongoDB 7 Database")]
        FileStorage[("Hardened Local Disk Storage")]
    end

    BrowserApp -->|"HTTPS REST & Bearer JWT"| API
    OrgPortal -->|"HTTPS REST & Bearer JWT (Organizer Aud)"| API
    OrgPortal <-->|"WSS event:ops Room"| SocketServer
    BrowserApp <-->|"WSS public event Room"| SocketServer
    
    API --> MongoDB
    API --> FileStorage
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
    
    Event ||--o{ PackDownload : "downloads"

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
        ObjectId college
        date emailVerifiedAt
        number tokenVersion
        boolean isActive
    }

    Event {
        ObjectId _id
        string name
        string status
        string visibility
        ObjectId college
        ObjectId organizer
        number capacity
        number packVersion
    }

    Registration {
        ObjectId _id
        ObjectId event
        ObjectId user
        string ticketId
        string status
        boolean checkedIn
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
```

---

## 3. Server-Side Event Visibility Decision Flow

Every request for events, sub-events, documents, packs, or incident creation traverses `server/src/services/eventAccess.service.js`. Ineligible requests return a **404 Not Found** rather than 403 to prevent information disclosure.

```mermaid
flowchart TD
    Start(["Incoming Request for Event"]) --> CheckStaff{"Is User Event Staff or Admin?"}
    
    CheckStaff -- Yes --> AllowAll["Allow Full Workspace Access (Every State)"]
    CheckStaff -- No --> CheckDraft{"Is Event Status 'Draft'?"}
    
    CheckDraft -- Yes --> Return404["Return 404 Not Found"]
    CheckDraft -- No --> CheckVisibility{"Event Visibility Mode"}
    
    CheckVisibility -- "Public" --> AllowPublic["Allow Public Read Access"]
    
    CheckVisibility -- "College" --> CheckAuth{"Is User Authenticated & Verified?"}
    CheckAuth -- No --> Return404
    CheckAuth -- Yes --> CheckAffiliation{"Does User College Match Event College?"}
    CheckAffiliation -- Yes --> AllowCollege["Allow College Read & Registration"]
    CheckAffiliation -- No --> Return404
    
    CheckVisibility -- "Private" --> CheckInvite{"Is User on Event Access Whitelist?"}
    CheckInvite -- Yes --> AllowPrivate["Allow Private Access"]
    CheckInvite -- No --> Return404
```

---

## 4. Incident Lifecycle State Machine

Incident workflow is strictly enforced by `server/src/services/incidentWorkflow.service.js`. Direct database updates are prohibited, and invalid jumps return `HTTP 409 Conflict`.

```mermaid
stateDiagram-v2
    [*] --> reported : Student or Staff Reports Issue
    
    reported --> assigned : Organizer assigns Volunteer (incident:assign)
    reported --> cancelled : Cancelled (incident:assign)
    
    assigned --> accepted : Volunteer accepts task
    assigned --> assigned : Reassign to another volunteer (incident:assign)
    assigned --> cancelled : Cancelled (incident:assign)
    
    accepted --> on_the_way : Volunteer marks en-route
    accepted --> cancelled : Cancelled (incident:assign)
    
    on_the_way --> arrived : Volunteer arrives on scene
    
    arrived --> resolved : Volunteer submits resolution note
    
    resolved --> [*] : Closed & Logged in Audit Trail
    cancelled --> [*] : Frees assigned volunteer
```

---

## 5. Offline Sync & Conflict Resolution Flow

```mermaid
sequenceDiagram
    autonumber
    actor Attendee as Attendee / Staff
    participant IDB as IndexedDB (Client Sync Queue)
    participant Client as Sync Worker / useSyncQueue
    participant Server as /api/sync Endpoint
    participant DB as MongoDB Database

    Attendee->>IDB: Perform Action (Report Incident or Gate Scan)
    IDB-->>Client: Queue Action with unique operationId & timestamp
    
    Note over Client: Device regains Internet connectivity
    
    Client->>Server: POST /api/sync { operations: [...] }
    
    loop Each Queued Operation
        Server->>DB: Check (user, operationId) in SyncOperation
        alt Operation Already Processed (Idempotency)
            Server-->>Client: { status: "applied", idempotent: true }
        else Incident State Update
            Server->>DB: Query current Incident status
            alt Incident already resolved or cancelled (Conflict)
                Server-->>Client: { status: "conflict", reason: "Incident already terminal" }
            else Valid Transition
                Server->>DB: Apply transition & save timeline
                Server-->>Client: { status: "applied" }
            end
        else Gate Check-in Scan
            Server->>DB: Query Registration status
            alt Already Checked In (Duplicate)
                Server-->>Client: { status: "conflict", reason: "Duplicate check-in detected" }
            else Valid Registration
                Server->>DB: Update Registration (checkedIn: true)
                Server-->>Client: { status: "applied" }
            end
        end
    end
    
    Client->>IDB: Remove 'applied' operations from queue
    Client->>Attendee: Update UI Sync Status Indicator (All items synced)
```

