# VELA Life OS — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants & Relationship Mapping
- **Master Source of Truth**: `/life_os_states/{userId}` owned exclusively by Firebase Auth user `request.auth.uid == userId`.
- **Subcollection 1**: `/life_os_states/{userId}/days/{dateKey}` — Every day document MUST have an existing parent `/life_os_states/{userId}` owned by `request.auth.uid`, a valid ISO `dateKey` (`^[0-9]{4}-[0-9]{2}-[0-9]{2}$`) matching the document ID, bounded `logs`/`moods`/`reflection`, immutable `userId`/`dateKey`/`createdAt`, and server-enforced `request.time`.
- **Subcollection 2**: `/life_os_states/{userId}/photos/{photoId}` — Every photo document MUST have an existing parent `/life_os_states/{userId}` owned by `request.auth.uid`, valid `photoId` matching doc ID, valid `dateKey`, bounded `caption` (≤ 300), `time` (≤ 32), and `dataUrl` (≤ 260,000), immutable `userId`/`photoId`/`createdAt`, and server-enforced `request.time`.
- **No Unprotected Collections**: Root catch-all `match /{document=**} { allow read, write: if false; }` denies everything unmatched.
- **No Blanket List / No `get()` in `allow list`**:
  - `/life_os_states/{userId}` blocks `allow list: if false;`.
  - Subcollections `days` and `photos` enforce `allow list: if isSignedIn() && isOwner(userId) && resource.data.userId == request.auth.uid;` (forces owner-scoped query with zero `get()` cost amplification).
- **Verified Identity**: All writes (`create`, `update`, `delete`) require `request.auth.token.email_verified == true`.
- **Optional deletion markers (sync-v2, `schemaVersion` 3)**: the root doc may carry `deleted` = `{ trackers, routines, todos: { [id]: ms }, restDaysAt: { [YYYY-MM-DD]: ms } }`. It is listed in `hasOnly` and in the update `affectedKeys().hasOnly`, never in `hasAll`, so docs and app versions without it stay valid. `isValidTombstones()` allows only those four sub-keys, each optional and a map, capped at 200 / 300 / 1000 / 400 entries. Owner-only like every other root field. See `docs/specs/sync-v2.md`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated read** on `/life_os_states/userA` or subcollection `/days/2026-12-01`.
2. **Cross-user access (IDOR)** where `userB` reads or writes `/life_os_states/userA/days/2026-12-01`.
3. **Collection enumeration** (`list`) on root `/life_os_states`.
4. **Unverified email write** (`email_verified: false`) attempting create/update on any path.
5. **Shadow / Ghost field injection** (`isAdmin: true`) on `LifeOsState`, `LifeOsDay`, or `LifeOsPhoto`.
6. **Owner UID spoofing** where `data.userId != request.auth.uid`.
7. **Immutable `createdAt` tampering** during an `update` on root, day, or photo doc.
8. **Client-forged `updatedAt` timestamp** (`updatedAt != request.time`).
9. **Path ID poisoning** (invalid `dateKey` like `../etc` or oversized `photoId > 128` chars).
10. **Array/Payload exhaustion** (`trackers.size() > 60`, `restDays.size() > 400`, `moods.size() > 30`, `dataUrl.size() > 260000`, or a `deleted` sub-map over its cap / an unknown `deleted` sub-key).
11. **Orphaned subcollection write** creating `/days/2026-12-01` or `/photos/p1` when parent `/life_os_states/{userId}` does NOT exist (Master Gate check).
12. **Unscoped subcollection `list` query** where `resource.data.userId != request.auth.uid`.
