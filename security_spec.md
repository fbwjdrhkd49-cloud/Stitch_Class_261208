# Security Specification — 길잡이 AI (Firestore Rules)

## 1. Data Invariants & Relationship Mapping

- **Master Source of Truth**: `/users/{userId}` owns `/users/{userId}/messages/{messageId}`.
- **PII Isolation**: `/users/{userId}` contains `email` and `name`. Only the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) may `get`, `create`, `update`, or `delete` their own document. Listing `/users` is unconditionally denied (`allow list: if false`).
- **Master Gate on Subcollection**: Single-document reads/creates/deletes on `/users/{userId}/messages/{messageId}` require that the parent profile `/users/{userId}` exists and belongs to `request.auth.uid` (or during atomic batch account signup/seeding, `existsAfter(/databases/$(database)/documents/users/$(userId))`).
- **Verified Identity Gate**: Every read and write operation requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
- **Immutability**:
  - On `UserProfile`: `uid`, `provider`, and `createdAt` are immutable after creation.
  - On `ChatMessage`: messages are strictly append-only (`allow update: if false`). Users may delete their own messages when resetting a chat thread or deleting their account.
- **Temporal Integrity**: `createdAt` must equal `request.time` on creation; `updatedAt` must equal `request.time` on creation and update.
- **Strict Key Allowlists**: Every document creation enforces both `hasAll(...)` and `hasOnly(...)`. Every update enforces `affectedKeys().hasOnly(...)` combined with `isValidUserProfile(incoming())`.
- **Path Variable Hardening**: Every single-document operation (`get`, `create`, `update`, `delete`) validates `{userId}` and `{messageId}` with `isValidId(...)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Profile Read**: `GET /users/alice` with `auth = null` -> `PERMISSION_DENIED`.
2. **Cross-User PII Leak**: `GET /users/alice` signed in as `bob` (verified) -> `PERMISSION_DENIED`.
3. **Blanket User Listing / Scraping**: `LIST /users` signed in as `alice` (verified) -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: `CREATE /users/alice` with `email_verified = false` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Profile Create**: `CREATE /users/alice` as `alice` with `{ uid: "bob", ... }` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection (Self-Assigned Role)**: `CREATE /users/alice` with extra `{ isAdmin: true, role: "admin" }` -> `PERMISSION_DENIED`.
7. **Immutable Field Tampering (`createdAt` / `provider`)**: `UPDATE /users/alice` changing `provider` from `"google"` to `"password"` -> `PERMISSION_DENIED`.
8. **Backdated Client Timestamp**: `CREATE /users/alice` with client-forged `createdAt` != `request.time` -> `PERMISSION_DENIED`.
9. **Value Poisoning / Oversized Name (Denial of Wallet)**: `UPDATE /users/alice` with `name` of 500 characters -> `PERMISSION_DENIED`.
10. **Unsafe `photoUrl` Scheme (`javascript:`)**: `UPDATE /users/alice` with `photoUrl: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
11. **Path Variable ID Poisoning**: `CREATE /users/alice/messages/<200-char-junk-id>` -> `PERMISSION_DENIED`.
12. **Orphaned / Cross-Owner Message Mutation**: `CREATE /users/alice/messages/msg1` with `ownerId: "bob"` or `UPDATE /users/alice/messages/msg1` -> `PERMISSION_DENIED`.
