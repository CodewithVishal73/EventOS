# EventOS Offline Architecture & Conflict Resolution Policy

## 1. Overview
EventOS is designed as an offline-first Progressive Web Application (PWA) capable of operating in dense campus environments with intermittent or non-existent cellular and Wi-Fi connectivity.

Offline support in EventOS spans three foundational layers:
1. **Application Shell & Static Assets**: Precached and served by the Service Worker (Workbox / VitePWA).
2. **Event Packs & Cryptographic Verification**: IndexedDB-persisted event packs and rosters, signed with ECDSA P-256 IEEE-P1363 raw signatures, verified entirely client-side using browser-native WebCrypto (`crypto.subtle`).
3. **Write Actions & Sync Queue**: Offline operations queued locally in IndexedDB and drained via the idempotent `/api/sync` endpoint upon reconnection with exponential backoff and honest UI feedback.

---

## 2. Cryptographic Signing & Verification

### Key Pair & Algorithm
- **Algorithm**: ECDSA over NIST P-256 curve (secp256r1) with SHA-256.
- **Signature Encoding**: IEEE P1363 raw format (64 bytes: 32 bytes `r` + 32 bytes `s`), base64url-encoded to 86 characters.
- **Canonical Serialization**: JSON keys sorted deterministically with no trailing whitespace, ensuring identical hashing across Node.js (`crypto.createHash`) and browser WebCrypto (`crypto.subtle.digest`).

### Event Pack Structure
The Event Pack endpoint (`GET /api/events/:id/pack`) returns:
```json
{
  "manifest": {
    "eventId": "65f01...",
    "packVersion": 3,
    "generatedAt": "2026-10-30T12:00:00.000Z",
    "contentHash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "keyId": "eventos-key-2026-1"
  },
  "signature": "<86-character-base64url-raw-p1363-signature>",
  "publicKey": "-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE...\n-----END PUBLIC KEY-----",
  "data": {
    "event": { ... },
    "subEvents": [ ... ],
    "announcements": [ ... ],
    "faqs": [ ... ],
    "rules": [ ... ],
    "contacts": [ ... ]
  }
}
```
**Verification Guarantee**: The client verifies that `manifest.contentHash === SHA256(canonical(data))` and validates `manifest` against `signature` using `publicKey`. Tampered data or mismatched hashes are rejected before saving into IndexedDB.

### Compact QR Codes
- **Signed Ticket QR**:
  Format: `EOS1:T:<v>:<tid>:<eid>:<uid>:<role>:<ts>:<sig>`
  Size: ~160–180 characters (fits comfortably in low-density QR scans).
- **Signed Event Update QR**:
  Format: `EOS1:U:<v>:<eid>:<bver>:<nver>:<base64url(canonical(change))>>:<sig>`
  Size limit: Strict 400 bytes payload limit (well under 900-char camera scanner threshold).
  Atomic overlay: Requires `baseVersion === pack.packVersion` (no gap skips) and `newVersion > currentVersion`.

---

## 3. Conflict Resolution Policy

When multiple clients operate disconnected, conflicts inevitably arise once connectivity is restored. EventOS applies strict domain-specific conflict rules:

### A. Gate Check-ins: **First-Write-Wins (Local Deduplication)**
- **Rule**: A ticket can only be checked in once.
- **Offline Scanner**: When a volunteer in Gate Mode scans a ticket:
  1. Verifies the cryptographic signature against the downloaded Gate Roster.
  2. Queries the local IndexedDB `checkins` store for `ticketId`. If already scanned locally, alerts with **"DUPLICATE (Local)"** and the exact previous scan timestamp.
  3. Records the check-in locally with timestamp and queues a `checkin:create` operation into `syncQueue`.
- **Server Sync**:
  - The server checks `Registration.findOne({ ticketId })`.
  - If `registration.status === 'checked-in'`, the server detects conflict and responds with:
    `{ status: 'conflict', reason: 'Ticket was already checked in at <timestamp>', serverState: { checkedInAt: ... } }`.
  - The duplicate check-in is not applied twice; the first recorded check-in timestamp stands.

### B. Event Content & Pack Updates: **Server Wins & Strict Contiguity**
- **Rule**: Organizers produce canonical updates; attendees and volunteers consume them.
- **Pack Overlays**:
  - Updates received via QR overlay must match `baseVersion === currentLocalVersion`.
  - If a device missed intermediate updates (e.g., local is v1, update is v3), the client rejects the overlay with an informative warning:
    `"Non-contiguous update! Current pack is v1, but update applies to base v2. Please refresh full Event Pack via network."`
  - In network sync, the latest server pack always overwrites older local packs.

### C. Incident Reporting: **Additive / Append-Only**
- **Rule**: Offline reported incidents are independent emergency notifications.
- **Resolution**:
  - Every offline incident report receives a client-generated UUID (`operationId`).
  - When synced, the server creates the incident document in MongoDB.
  - No incident is dropped or overwritten; all reports are preserved additively with their original client timestamps noted in the audit timeline.

### D. Incident Status & Volunteer Availability: **Lifecycle Order & Server Authority**
- **Rule**: Incidents follow a forward lifecycle (`reported` -> `assigned` -> `accepted` -> `on-the-way` -> `arrived` -> `resolved`).
- **Conflict Handling**:
  - If a client attempts to update an incident that has already reached a terminal state (`resolved` or `cancelled`) on the server, the server rejects the transition with:
    `{ status: 'conflict', reason: 'Incident has already been resolved on server', serverState: { status: 'resolved' } }`.
  - The client's `SyncStatus` drawer flags the item as **Conflict**, renders the server's current status and timeline, and provides the user with two options:
    1. **Dismiss / Keep Server State**: Acknowledges the server state and drops the stale offline attempt.
    2. **Retry**: Re-evaluates against the latest incident state.
- **Volunteer Availability**:
  - Volunteers can only update their own status (`available` | `busy` | `offline`).
  - Unauthorized status updates are rejected.

---

## 4. Idempotency & Batch Sync Guarantee
- The sync endpoint (`POST /api/sync`) accepts a batch: `{ operations: [...] }`.
- Every processed `operationId` is persisted per-user in the `SyncOperation` collection (`{ user, operationId }` unique index).
- Resending a previously processed operation returns `{ status: 'applied', idempotent: true }` with zero duplicate database mutations or double check-ins.
- Client drainer executes with exponential backoff (`1s`, `2s`, `4s`, `8s`, up to `30s`), ensuring resilient delivery during unstable reconnection spikes without overwhelming the server.

