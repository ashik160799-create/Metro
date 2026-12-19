# Security Specification — MY FINANCE Firestore Rules

## 1. Data Invariants
1. Every document at `/users/{userId}/financeState/{docId}` belongs strictly to `userId` (`ownerId == userId == request.auth.uid`).
2. Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) can read, create, update, or delete their own finance state.
3. Only document ID `'current'` is allowed at `/users/{userId}/financeState/{docId}` (prevents junk/unbounded documents).
4. `ownerId` and `createdAt` are immutable after creation; `createdAt` must equal `request.time` on create and `updatedAt` must equal `request.time` on both create and update.
5. No shadow/ghost fields are allowed on create (`hasAll` + `hasOnly`) or update (`affectedKeys().hasOnly(...)`).
6. No blanket reads or collection list queries are permitted.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA/financeState/current`
2. Authenticated `userB` reading `/users/userA/financeState/current`
3. Unverified email user creating `/users/userA/financeState/current`
4. Identity spoofing: `userA` creating with `ownerId: "userB"`
5. Shadow field injection: `userA` creating with extra field `isAdmin: true`
6. Invalid docId poisoning: `userA` creating `/users/userA/financeState/junk-123`
7. Client-forged `createdAt` timestamp (not `request.time`)
8. Client-forged `updatedAt` timestamp on update (not `request.time`)
9. Modifying immutable `ownerId` on update
10. Modifying immutable `createdAt` on update
11. Value poisoning: updating `state` to a string or `recordCount` to a negative number
12. Cross-user delete: `userB` deleting `/users/userA/financeState/current`
