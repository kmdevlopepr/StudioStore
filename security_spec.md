# BuildShelf Security Specification

## 1. Data Invariants
1. Default-deny catch-all closes all unspecified paths.
2. Verified admins/moderators (`khaleddzbessnes1@gmail.com`, `/admins/{uid}`, or `/adminEmails/{email}` with role `admin` or `moderator` and `email_verified == true`) manage catalog items, storefront config, and moderation.
3. Verified approved developers (approved `/developerProfiles/{uid}` or team-assigned `developer` role with `email_verified == true`) can create, publish (`published`, `draft`, `pending_review`, `unpublished`), and release updates strictly for their own listings (`ownerId == request.auth.uid`), without modifying staff-only curation fields (`featured`, `featuredOrder`, `reviewNote`, `diamondPrice`).
4. Regular visitors and users can read (`get`, `list`) only `published` apps and releases under `published` parents. `draft` apps remain restricted to staff and their owner.
5. Verified signed-in users can increment `downloadCount` by strictly `+1` on a `published` app, with no other field modified except `updatedAt == request.time`.
6. User PII (`email`, `displayName`, `photoURL`) is isolated in `/users/{userId}/private/profile` and readable/writable only by `owner` or `admin`.
7. User `downloads` and `bookmarks` are strictly scoped to `userId == request.auth.uid`.
8. Every string, list, URL, and document ID is strictly validated for type, regex, and length bounds.
9. `createdAt`, `updatedAt`, `downloadedAt` must match `request.time`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated app create**: `{ title: "Malware", status: "published" }` -> `PERMISSION_DENIED`.
2. **Non-admin spoofed ownerId create**: `ownerId: "admin_uid"` as regular user -> `PERMISSION_DENIED`.
3. **Unverified admin email spoof**: `email: "khaleddzbessnes1@gmail.com", email_verified: false` -> `PERMISSION_DENIED`.
4. **Shadow field on app update**: `{ downloadCount: 2, updatedAt: serverTime, featured: true }` -> `PERMISSION_DENIED`.
5. **Download count inflation**: `{ downloadCount: 99999, updatedAt: serverTime }` -> `PERMISSION_DENIED`.
6. **JavaScript URL injection**: `downloadUrl: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
7. **Oversized ID poisoning**: `/apps/${"a".repeat(200)}` -> `PERMISSION_DENIED`.
8. **Invalid category enum**: `category: "malware"` -> `PERMISSION_DENIED`.
9. **Cross-user PII read**: User A reading `/users/userB/private/profile` -> `PERMISSION_DENIED`.
10. **Cross-user download write**: User A creating `/users/userB/downloads/d1` -> `PERMISSION_DENIED`.
11. **Draft leak via list query**: Regular user listing `/apps` without `where('status', '==', 'published')` -> `PERMISSION_DENIED`.
12. **Client-forged timestamp**: `createdAt: new Date('2020-01-01')` -> `PERMISSION_DENIED`.
