# EventOS REST API Reference

All requests and responses use JSON (`application/json`), unless streaming binary documents.
Authenticated requests require the `Authorization: Bearer <token>` header.

Standard Error Format:
```json
{
  "success": false,
  "message": "Human-readable explanation of error",
  "errors": []
}
```

---

## 1. Authentication Endpoints

### Register Attendee
`POST /api/auth/register`
- **Auth**: None
- **Body**:
  ```json
  {
    "name": "Alex Johnson",
    "email": "alex@university.edu",
    "password": "Password123!",
    "phone": "+91 98765 43210"
  }
  ```
- **Response** (`201 Created`):
  ```json
  {
    "success": true,
    "message": "Registration successful. Please check your email to verify your college affiliation.",
    "token": "eyJhbGciOiJIUzI1NiIsIn...",
    "user": {
      "_id": "6722a1b2c3d4e5f6a7b8c901",
      "name": "Alex Johnson",
      "email": "alex@university.edu",
      "role": "attendee",
      "college": null
    }
  }
  ```

### Login Attendee
`POST /api/auth/login`
- **Auth**: None (Rate-limited to 20 per 15 min)
- **Body**:
  ```json
  {
    "email": "alex@university.edu",
    "password": "Password123!"
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "token": "eyJhbGciOiJIUzI1NiIsIn...",
    "user": {
      "_id": "6722a1b2c3d4e5f6a7b8c901",
      "name": "Alex Johnson",
      "email": "alex@university.edu",
      "role": "attendee",
      "isVolunteer": false
    }
  }
  ```

### Verify Email
`POST /api/auth/verify-email`
- **Auth**: None
- **Body**:
  ```json
  {
    "token": "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2"
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "message": "Email verified! You are now affiliated with Apex Institute of Technology.",
    "affiliated": true,
    "college": {
      "_id": "6722a000c3d4e5f6a7b8c900",
      "name": "Apex Institute of Technology",
      "slug": "apex-tech"
    }
  }
  ```

### Resend Verification Link
`POST /api/auth/resend-verification`
- **Auth**: None (Anti-enumeration protection)
- **Body**:
  ```json
  {
    "email": "alex@university.edu"
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "message": "If an account exists with this email address, a verification link has been sent."
  }
  ```

### Organizer Login
`POST /api/organizer/auth/login`
- **Auth**: None (`organizer` or `admin` accounts only)
- **Body**:
  ```json
  {
    "email": "sarah@apex.edu",
    "password": "Password123!"
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "token": "eyJhbGciOiJIUzI1NiIsIn...",
    "user": {
      "_id": "6722a333c3d4e5f6a7b8c903",
      "name": "Sarah Chen",
      "role": "organizer"
    }
  }
  ```

---

## 2. Public & Attendee Event Discovery

### List Events
`GET /api/events`
- **Auth**: Optional
- **Query Parameters**: `search`, `type`, `tag`, `status`, `from`, `to`, `collegeOnly`, `page`, `limit`
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "data": [
      {
        "_id": "6722a444c3d4e5f6a7b8c904",
        "name": "National Hackathon 2026",
        "tagline": "36 hours of rapid building",
        "startDate": "2026-11-15T09:00:00.000Z",
        "endDate": "2026-11-16T18:00:00.000Z",
        "venue": { "name": "Main Auditorium", "lat": 12.9716, "lng": 77.5946 },
        "status": "published",
        "visibility": "public",
        "isRegistered": false
      }
    ],
    "pagination": { "page": 1, "limit": 20, "total": 1, "pages": 1 }
  }
  ```

### Get Event Detail
`GET /api/events/:id`
- **Auth**: Optional
- **Behavior**: Returns `404 Not Found` if user is not eligible for the event's visibility level.
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "data": {
      "_id": "6722a444c3d4e5f6a7b8c904",
      "name": "National Hackathon 2026",
      "description": "Annual flagship technical hackathon...",
      "rules": ["Original code only", "Teams of 2 to 4"],
      "registration": { "mode": "internal", "maxAttendees": 300 },
      "isRegistered": false
    }
  }
  ```

### Register for Event
`POST /api/events/:id/register`
- **Auth**: Attendee (Must have verified institutional email if event is college-restricted)
- **Response** (`201 Created`):
  ```json
  {
    "success": true,
    "message": "Registration confirmed",
    "registration": {
      "ticketId": "TCK-48194018",
      "status": "registered",
      "registeredAt": "2026-10-30T10:00:00.000Z"
    }
  }
  ```

### Get Offline Event Pack
`GET /api/events/:id/pack`
- **Auth**: Optional
- **Response** (`200 OK`):
  ```json
  {
    "manifest": {
      "eventId": "6722a444c3d4e5f6a7b8c904",
      "packVersion": 3,
      "generatedAt": "2026-10-30T10:15:00.000Z",
      "contentHash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "keyId": "prod-key-2026"
    },
    "signature": "MEQCIFz...base64url...",
    "publicKey": "-----BEGIN PUBLIC KEY-----\n...",
    "data": {
      "event": { "name": "National Hackathon 2026" },
      "schedule": [],
      "zones": [],
      "faqs": [],
      "contacts": [],
      "announcements": []
    }
  }
  ```

### Download Document
`GET /api/events/:id/documents/:docId/download`
- **Auth**: Optional (Enforces `registered-only` rule)
- **Response** (`200 OK`): Binary file stream with `Content-Disposition: attachment; filename="document.pdf"`

---

## 3. Organizer Command Center & Operations

### List Managed Events
`GET /api/organizer/events`
- **Auth**: Organizer / Admin
- **Response** (`200 OK`): List of events where user is staff or college administrator.

### Create Event
`POST /api/organizer/events`
- **Auth**: Organizer
- **Body**:
  ```json
  {
    "name": "Robotics Fest 2026",
    "type": "fest",
    "startDate": "2026-11-20T09:00:00.000Z",
    "endDate": "2026-11-21T18:00:00.000Z",
    "venue": { "name": "Mechanical Lab Complex" },
    "capacity": 400
  }
  ```
- **Response** (`201 Created`): Creates event in `draft` status and assigns creator as `owner`.

### Event Audit Log
`GET /api/organizer/events/:id/audit`
- **Auth**: Organizer with `audit:view` permission
- **Query Parameters**: `search`, `action`, `entityType`, `startDate`, `endDate`, `page`, `limit`
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "data": {
      "logs": [
        {
          "_id": "6722b111c3d4e5f6a7b8c911",
          "action": "event:publish",
          "actor": { "name": "Sarah Chen", "role": "owner" },
          "summary": "Published event \"Robotics Fest 2026\"",
          "before": { "status": "draft" },
          "after": { "status": "published" },
          "at": "2026-10-30T10:30:00.000Z"
        }
      ],
      "total": 1,
      "page": 1,
      "totalPages": 1
    }
  }
  ```

### Event Analytics & Telemetry
`GET /api/organizer/events/:id/analytics`
- **Auth**: Organizer with `analytics:view` permission
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "data": {
      "eventName": "Robotics Fest 2026",
      "status": "published",
      "registrations": { "total": 180, "capacity": 400, "capacityUtilization": 45 },
      "checkins": { "total": 140, "checkInRate": 78, "timeline": [] },
      "incidents": {
        "total": 4,
        "unresolvedCount": 1,
        "timing": {
          "avgTimeToAssignMinutes": 6,
          "avgTimeToResolveMinutes": 22
        }
      },
      "busiestZones": [{ "zoneName": "Main Arena", "incidentCount": 3 }],
      "volunteerWorkload": [{ "name": "Alex Rivera", "incidentsHandled": 2 }]
    }
  }
  ```

---

## 4. Real-Time Incidents & Volunteers

### Report Incident
`POST /api/incidents`
- **Auth**: Attendee (Rate-limited to 20 reports per 5 minutes)
- **Body**:
  ```json
  {
    "eventId": "6722a444c3d4e5f6a7b8c904",
    "title": "Loose power strip near Stage Left",
    "description": "Cable exposed where attendees walk",
    "priority": "high",
    "type": "infrastructure",
    "location": "Main Stage Entrance"
  }
  ```
- **Response** (`201 Created`):
  ```json
  {
    "success": true,
    "data": {
      "_id": "6722c111c3d4e5f6a7b8c921",
      "status": "reported",
      "priority": "high"
    }
  }
  ```

### Advance Incident Status
`PATCH /api/incidents/:id/status`
- **Auth**: Assignee or Staff with `incident:assign` override
- **Body**:
  ```json
  {
    "status": "on-the-way",
    "note": "Leaving equipment room now"
  }
  ```
- **Response** (`200 OK`): Returns updated incident and broadcasts to `event:${id}:ops`.

---

## 5. Offline Sync Endpoint

### Sync Queued Operations
`POST /api/sync`
- **Auth**: Authenticated (Rate-limited to 60 req/min)
- **Body**:
  ```json
  {
    "operations": [
      {
        "operationId": "op-928491-a1b2c3",
        "entityType": "checkin",
        "action": "create",
        "payload": {
          "eventId": "6722a444c3d4e5f6a7b8c904",
          "ticketId": "TCK-48194018"
        },
        "clientTimestamp": "2026-10-30T10:45:00.000Z"
      }
    ]
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "results": [
      {
        "operationId": "op-928491-a1b2c3",
        "status": "applied"
      }
    ]
  }
  ```

---

## 6. Health & Probes

### Liveness Probe
`GET /health` or `GET /api/health`
- **Response** (`200 OK`):
  ```json
  {
    "status": "ok",
    "uptime": 3600,
    "timestamp": "2026-10-30T11:00:00.000Z",
    "dbState": "connected"
  }
  ```

### Readiness Probe
`GET /ready` or `GET /api/ready`
- **Response** (`200 OK` when DB connected; `503 Service Unavailable` if DB disconnected):
  ```json
  {
    "status": "ready",
    "db": "connected",
    "timestamp": "2026-10-30T11:00:00.000Z"
  }
  ```

