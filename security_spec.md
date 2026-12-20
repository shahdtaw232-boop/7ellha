# 7ellha (حلّها) — Security Specification & Data Invariants

## 1. Data Invariants

1. **No Self-Assigned Admin**: Users registering at `/users/{uid}` may only create profiles with `role == 'student'`. Any attempt to set `role: 'admin'`, `isAdmin: true`, or write to `/admins/{uid}` must return `PERMISSION_DENIED`.
2. **Email Spoofing Guard**: Bootstrapped admin email recognition (`shahdtaw232@gmail.com`) strictly requires `request.auth.token.email_verified == true`.
3. **Strict PII & User Data Isolation**: `/users/{uid}`, `/transactions/{txId}`, `/tasks/{taskId}`, `/documents/{docId}`, `/favorites/{favId}`, and `/conversations/{convId}` (including `/messages/{msgId}`) are strictly readable and writable only by the owning `uid` (or a verified Admin where appropriate).
4. **Published Resource Gate**: Anonymous visitors and regular students may only read/list `/resources/{resourceId}` where `published == true`. Draft/unpublished resources are visible only to verified Admins.
5. **Catalog Integrity**: Educational taxonomy collections (`educationSystems`, `schools`, `grades`, `specializations`, `academicYears`, `subjects`, `resourceCategories`) are publicly readable for browsing, and writable only by verified Admins.
6. **Immutable Ownership & Timestamps**: `userId`, `uploadedBy`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
7. **Strict Keys & Size Bounds**: Every create validates required keys (`hasAll`) and allowed keys (`hasOnly`), blocking shadow/ghost fields. Every string enforces `.size()` bounds and IDs match `^[a-zA-Z0-9_\-]+$`.
8. **Parent Conversation Gate**: Messages under `/conversations/{convId}/messages/{msgId}` verify the parent conversation exists and belongs to `request.auth.uid`.

## 2. Adversarial "Dirty Dozen" Payloads

| # | Target | Attack Description | Expected Result |
|---|--------|-------------------|-----------------|
| 1 | `/users/u1` (create) | `{ uid: "u1", role: "admin", ... }` — self-assign admin role | `PERMISSION_DENIED` |
| 2 | `/users/u1` (update) | Update own `role` from `"student"` to `"admin"` | `PERMISSION_DENIED` |
| 3 | `/admins/u1` (create) | Regular user adds themselves to `/admins` | `PERMISSION_DENIED` |
| 4 | `/users/u2` (get) | User `u1` attempts to read `u2` private profile containing email | `PERMISSION_DENIED` |
| 5 | `/resources/r1` (get) | Anonymous/student requests unpublished resource (`published: false`) | `PERMISSION_DENIED` |
| 6 | `/resources/r1` (create) | Regular student tries to publish an educational resource | `PERMISSION_DENIED` |
| 7 | `/transactions/t1` (create) | `{ userId: "u2", amount: 500, ... }` — spoof owner UID | `PERMISSION_DENIED` |
| 8 | `/transactions/t1` (update) | Shadow field injection `{ amount: 100, isApproved: true }` | `PERMISSION_DENIED` |
| 9 | `/tasks/tk1` (list) | Unfiltered list query across other users' tasks | `PERMISSION_DENIED` |
| 10 | `/documents/d1` (get) | User `u1` reads `u2`'s private OCR document | `PERMISSION_DENIED` |
| 11 | `/educationSystems/bad$id` (create) | Poisoned document ID with invalid characters / >128 chars | `PERMISSION_DENIED` |
| 12 | `/conversations/c2/messages/m1` (create) | User `u1` posts message into `u2`'s conversation thread | `PERMISSION_DENIED` |

## 3. Red Team Audit Summary
- **Shadow Update Test**: Blocked by `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update in every collection.
- **Email Spoofing Test**: Blocked by explicit `request.auth.token.email_verified == true` check in `isAdmin()`.
- **PII Blanket Test**: No blanket `allow read: if isSignedIn()` exists on any collection containing email or user-private data.
- **Query Trust Test**: Every `allow list` on user-scoped data enforces `resource.data.userId == request.auth.uid`. Every `allow list` on `resources` enforces `resource.data.published == true || isAdmin()`.
- **Value Poisoning Test**: Every `allow update` executes `isValid[Entity](incoming())` checking field types and size bounds.
