# ROBEMA MFUMO — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Unauthenticated users and unverified email accounts have zero read or write access to any collection.
2. **Strict Ownership & Admin Isolation**: Every `SchoolRecord`, `StaffUserRecord`, `SchoolStateDoc`, and `SystemMeta` document stores an immutable `ownerUid` matching `request.auth.uid` on creation. Only the verified owner (`existing().ownerUid == request.auth.uid`) or verified admin may read, update, or delete.
3. **Referential Integrity (Master Gate)**: A `StaffUserRecord` or `SchoolStateDoc` cannot exist without a valid parent `SchoolRecord` at `/schools/{schoolId}` owned by the same user (verified via `existsAfter` and `getAfter`).
4. **No Self-Escalation**: Users cannot create or modify documents in `/admins/{uid}` unless they are the verified bootstrap administrator.
5. **Immutable Identity & Temporal Integrity**: `id`, `schoolId`, `ownerUid`, and `createdAt` cannot be altered after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Bounded Fields & No Shadow Keys**: Every document enforces strict `keys().hasAll(...)` / `keys().hasOnly(...)` on create, action-scoped `affectedKeys().hasOnly(...)` on update, and `.size()` limits on all strings and lists.
7. **Admin Credential Isolation**: `/adminCredentials/{uid}` strictly allows `get`/`create`/`update`/`delete` only when `isVerifiedUser() && request.auth.uid == uid` and forbids `list` queries (`allow list: if false`).
8. **Immutable Audit Trail & Global Settings**: `/auditLogs/{logId}` strictly forbids `update` and `delete` (`allow update, delete: if false`) for all users including admins; `/globalSettings/{uid}` strictly enforces owner or admin verification and numeric/enum bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write** on `/schools/robema_1` -> `PERMISSION_DENIED`.
2. **Unverified email (`email_verified: false`)** spoofing bootstrap admin email -> `PERMISSION_DENIED`.
3. **Cross-tenant read (`get` / `list`)** of another owner's `schoolStaff` record -> `PERMISSION_DENIED`.
4. **Self-assigned admin** (`create /admins/{uid}` by non-bootstrap user) -> `PERMISSION_DENIED`.
5. **Identity spoofing** (`ownerUid` set to someone else's UID on create) -> `PERMISSION_DENIED`.
6. **Shadow field injection** (`{ ...validSchool, isVerified: true }`) -> `PERMISSION_DENIED`.
7. **Orphaned staff account** (`create /schoolStaff/{id}` referencing nonexistent `schoolId`) -> `PERMISSION_DENIED`.
8. **Cross-owner staff attachment** (`create /schoolStaff/{id}` referencing another user's `schoolId`) -> `PERMISSION_DENIED`.
9. **Immutable field mutation** (changing `ownerUid` or `createdAt` or `schoolId`) -> `PERMISSION_DENIED`.
10. **Client-forged timestamp** (`updatedAt` set to past/future string or non-`request.time`) -> `PERMISSION_DENIED`.
11. **Path/ID poisoning** (1KB invalid characters in `{schoolId}` or `{userId}`) -> `PERMISSION_DENIED`.
12. **Unbounded array/string DoW** (`assignedClasses` > 8 items or string > maxLength) -> `PERMISSION_DENIED`.
13. **Audit log tampering** (`update` or `delete` on `/auditLogs/{logId}`) -> `PERMISSION_DENIED`.
