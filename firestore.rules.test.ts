/**
 * Security Rules Assertion Suite (Phase 0 TDD Verification Map)
 * Maps each "Dirty Dozen" adversarial case to its enforcing rule predicate in firestore.rules.
 */

export const DIRTY_DOZEN_ASSERTIONS = [
  {
    name: '1. Unauthenticated read/write on schools',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isVerifiedUser() requires request.auth != null',
  },
  {
    name: '2. Unverified email spoofing bootstrap admin',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isVerifiedUser() checks request.auth.token.email_verified == true',
  },
  {
    name: '3. Cross-tenant read on schoolStaff',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'existing().ownerUid == request.auth.uid || isAdmin()',
  },
  {
    name: '4. Self-assigned admin creation',
    expected: 'PERMISSION_DENIED',
    enforcedBy: '/admins/{uid} allow create requires isBootstrapAdmin()',
  },
  {
    name: '5. Identity spoofing on create (ownerUid != auth.uid)',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().ownerUid == request.auth.uid on all create blocks',
  },
  {
    name: '6. Shadow field injection',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.keys().hasOnly([...]) and affectedKeys().hasOnly([...])',
  },
  {
    name: '7. Orphaned staff account with missing schoolId',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'existsAfter(/databases/$(database)/documents/schools/$(incoming().schoolId))',
  },
  {
    name: '8. Cross-owner staff attachment',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'getAfter(...schools/$(incoming().schoolId)).data.ownerUid == request.auth.uid',
  },
  {
    name: '9. Immutable field mutation (ownerUid / createdAt / schoolId)',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().ownerUid == existing().ownerUid && incoming().createdAt == existing().createdAt',
  },
  {
    name: '10. Client-forged timestamp',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time && incoming().updatedAt == request.time',
  },
  {
    name: '11. Path/ID poisoning (>128 chars or special characters)',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(id) enforces regex ^[a-zA-Z0-9_\\-]+$ and length <= 128',
  },
  {
    name: '12. Unbounded array/string Denial-of-Wallet payload',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'assignedClasses.size() <= 8, assignedSubjects.size() <= 40, stu.size() <= 1500, and string .size() bounds',
  },
  {
    name: '13. Cross-user read or list on /adminCredentials/{uid}',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow list: if false; allow get/write only when isVerifiedUser() && request.auth.uid == uid',
  },
  {
    name: '14. Unauthorized write to /globalSettings/{uid}',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isVerifiedUser() && (request.auth.uid == uid || isAdmin()) and maxMark/gradeSystem validation',
  },
] as const;
