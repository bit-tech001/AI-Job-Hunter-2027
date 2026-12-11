# Security Specification & Payload Audit — AI Job Hunter 2027

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections (`skills`, `experiences`, `jobs`, `resumes`, `applications`, `notifications`) must belong strictly to `request.auth.uid == userId`, with `ownerId == request.auth.uid` immutable after creation.
2. **Email Verification**: No authenticated read or write is permitted unless `request.auth.token.email_verified == true`.
3. **PII Isolation**: Candidate `email`, `phone`, `masterResumeSummary`, and `sheetUrl` reside strictly on `/users/{userId}`, readable and writable only by `isOwner(userId)`.
4. **Master Gate & Referential Integrity**: Subcollection writes (`skills`, `experiences`, `jobs`, `resumes`, `applications`, `notifications`) require the parent `/users/{userId}` document to exist.
5. **Approval & Terminal State Integrity**: Applications cannot transition directly to `Applied`, `Assessment`, `Interview`, `Offer`, or `Rejected` unless `approvalStatus == 'approved'`. Terminal statuses (`Offer`, `Withdrawn`) cannot change `applicationStatus` once finalized.
6. **Size & Type Bounds**: Every string has explicit `.size() <= MAX` limits; every array has `.size() <= MAX` limits; `createdAt == request.time` on creation and immutable on update; `updatedAt == request.time` on every write.

## 2. Adversarial "Dirty Dozen" Payloads
1. **Cross-User Read/List**: User B attempts to `get` or `list` `/users/userA/jobs` -> `PERMISSION_DENIED`.
2. **Identity Spoofing**: User A creates `/users/userA/jobs/job1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to write `/users/userA` -> `PERMISSION_DENIED`.
4. **Shadow Ghost Field**: User A sends `isAdmin: true` or `bypassGate: true` on `update` -> `PERMISSION_DENIED` (`hasOnly` rejects).
5. **ID Poisoning**: User A writes to `/users/userA/jobs/..bad$id..` or 500-char doc ID -> `PERMISSION_DENIED` (`isValidId` rejects).
6. **Value Poisoning**: User A updates `matchScore` to `"100"` (string) or `150` (> 100) -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User A creates a resume with backdated `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
8. **Immutable Field Tampering**: User A updates `createdAt` or `ownerId` on an existing application -> `PERMISSION_DENIED`.
9. **Approval Gate Bypass**: User A updates application to `applicationStatus: "Applied"` while `approvalStatus == "pending_review"` -> `PERMISSION_DENIED`.
10. **Terminal State Overwrite**: User A attempts to change `applicationStatus` from `"Offer"` back to `"Applied"` -> `PERMISSION_DENIED`.
11. **Unbounded Array / Payload Bloat**: User A submits `requiredSkills` with 100 items or `description` > 16,000 chars -> `PERMISSION_DENIED`.
12. **Orphan Subcollection Write**: User A attempts to create a job under `/users/userA/jobs/j1` before `/users/userA` exists -> `PERMISSION_DENIED`.
