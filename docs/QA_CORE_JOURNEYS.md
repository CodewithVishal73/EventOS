# EventOS Core Journeys QA Matrix & Verification Report

**Verification Date:** October 30, 2026  
**Environment:** Express 4.21 + Mongoose 8.9 (Port 5000) / React 19 + Vite 6 (Port 5173)  
**Database:** MongoDB Atlas Multi-Tenant Replica Set

---

## 1. Test Verification Matrix

| # | Flow Description | HTTP Method & Route / Command | Payload / Params | Expected Result | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **T01** | Non-destructive demo seed | `npm run seed:demo` | N/A | Idempotently creates Apex University, demo staff, attendees, events | Seeded colleges, users, events without data loss | **PASS** |
| **T02** | Seeded Organizer Login | `POST /api/organizer/auth/login` | `email: "organizer@apex.example", password: "password123"` | HTTP 200, JWT with `aud: 'organizer'`, user object | HTTP 200, JWT token returned | **PASS** |
| **T03** | Dual-Portal Login (Org as Attendee) | `POST /api/auth/login` | `email: "organizer@apex.example", password: "password123"` | HTTP 200, JWT with `aud: 'attendee'` | HTTP 200, JWT with `aud: 'attendee'` | **PASS** |
| **T04** | Attendee Rejection at Org Portal | `POST /api/organizer/auth/login` | `email: "student@apex.example", password: "password123"` | HTTP 401 Unauthorized, "Invalid credentials" | HTTP 401, Invalid credentials | **PASS** |
| **T05** | Organizer Self-Registration (Institutional) | `POST /api/organizer/auth/register` | `name: "Dean Vance", email: "vance@apex.example", password: "password123"` | HTTP 201 Created, auto-affiliated to Apex University | HTTP 201, college = Apex University | **PASS** |
| **T06** | Organizer Self-Registration (Free-Mail) | `POST /api/organizer/auth/register` | `name: "Hack Host", email: "host@gmail.com", password: "password123"` | HTTP 201 Created, independent host (`college: null`) | HTTP 201, college = null | **PASS** |
| **T07** | Organizer Self-Registration (Unknown Campus) | `POST /api/organizer/auth/register` | `name: "MIT Rep", email: "rep@mit.example", password: "password123"` | HTTP 201 Created, auto-creates unverified College record | HTTP 201, pending college created | **PASS** |
| **T08** | In-App Attendee Upgrade | `POST /api/auth/become-organizer` | Bearer Token of verified attendee | HTTP 200, role updated to `'organizer'`, org token issued | HTTP 200, role = 'organizer' | **PASS** |
| **T09** | Anti-Enumeration Forgot Password | `POST /api/auth/forgot-password` | `email: "student@apex.example"` vs `email: "unknown@none.test"` | HTTP 200 with identical generic response message | HTTP 200, identical message returned | **PASS** |
| **T10** | Password Reset Execution | `POST /api/auth/reset-password` | `token: "<valid_token>", password: "newPassword123"` | HTTP 200, session revoked (`tokenVersion++`), login works | HTTP 200, new password verified | **PASS** |
| **T11** | Custom Registration Form Submission | `POST /api/events/:id/register` | `answers: [{ questionId: 'q_tshirt', answer: 'M' }]` | HTTP 201, answers persisted on registration document | HTTP 201, answers stored | **PASS** |
| **T12** | Missing Required Question Rejection | `POST /api/events/:id/register` | Missing required question | HTTP 400 Bad Request, "Missing required field: ..." | HTTP 400, validation error | **PASS** |
| **T13** | Capacity Lock & Waitlist Placement | `POST /api/events/:id/register` | 3rd attendee on capacity-2 event | HTTP 201, status = `'waitlisted'` | HTTP 201, status = 'waitlisted' | **PASS** |
| **T14** | Waitlist Auto-Promotion on Cancellation | `DELETE /api/events/:id/register` | Active attendee cancels | HTTP 200, waitlisted attendee promoted to `'registered'` | HTTP 200, auto-promotion verified | **PASS** |
| **T15** | CSV Formula Injection Protection | `GET /api/organizer/events/:id/registrations/export` | Attendee with name `=SUM(1,2)` or `@EVIL` | HTTP 200 text/csv, prefixed with single quote `"'=SUM(1,2)"` | HTTP 200, formulas escaped | **PASS** |
| **T16** | Bootstrap Admin CLI Script | `npm run create-admin` | CLI invocation | Admin account created/updated with role `'admin'` | Admin account updated successfully | **PASS** |

---

## 2. Sample Command Line Reproductions

### Test T02: Organizer Portal Login
```bash
curl.exe -i -X POST http://localhost:5000/api/organizer/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"organizer@apex.example","password":"password123"}'
```
**Output:**
```json
HTTP/1.1 200 OK
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "name": "Apex Lead Organizer",
    "email": "organizer@apex.example",
    "role": "organizer",
    "college": {
      "slug": "apex",
      "name": "Apex University"
    }
  }
}
```

### Test T03: Dual-Portal Login
```bash
curl.exe -i -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"organizer@apex.example","password":"password123"}'
```
**Output:**
```json
HTTP/1.1 200 OK
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "name": "Apex Lead Organizer",
    "email": "organizer@apex.example",
    "role": "organizer"
  }
}
```
*(Decoded JWT `aud`: `"attendee"`)*

---

## 3. UI Verification Summary
- **Attendee Portal (`http://localhost:5173/login`)**:
  - One-click demo chips pre-populate `student@apex.example`, `student@b.example`, `personal@gmail.example`, and dual-portal `organizer@apex.example`.
  - Forgot password link routes to `/forgot-password`.
- **Organizer Portal (`http://localhost:5173/organizer/login`)**:
  - One-click demo chips pre-populate `admin@apex.example`, `organizer@apex.example`, and `organizer@b.example`.
  - Sign-up link routes to `/organizer/signup`.
- **Event Detail Registration Flow (`http://localhost:5173/events/:id`)**:
  - Interactive registration modal displays organizer custom questions.
  - Waitlisted attendees see queue status card.
  - Active registrations provide cancellation button.
- **Organizer Registrations Workspace (`/organizer/events/:id/registrations`)**:
  - Roster displays participant responses, ticket IDs, and statuses.
  - One-click approval and promotion actions.
  - Secure CSV export with formula injection sanitization.

