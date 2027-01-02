# Studio Store Security Specification (Rebuilt Database v2)

## 1. Roles & Permissions Matrix
1. **Default-Deny Baseline**: Global catch-all (`/{document=**}`) denies all reads and writes unless explicitly matched below.
2. **Supreme Store Owner / Full Admin**:
   - Supreme Owners (`uid == 'NooVIPZmBqUGrVqr9DStEoBn5tS2'` OR verified email `khaledmokdad831@gmail.com` or `khaleddzbessnes1@gmail.com`) and verified users listed with `role == 'admin'` in `/admins/{uid}` or `/adminEmails/{email}`.
   - Supreme Owners have unrestricted read, list, create, update, and delete access across every collection and subcollection in the database (`/apps`, `/releases`, `/reviews`, `/dailyStats`, `/reports`, `/developerProfiles`, `/storeConfig`, `/admins`, `/adminEmails`, `/system`, `/test`, `/users/{uid}`, and all user subcollections).
   - Safe payload bounds (document size / field types / safe URL protocols blocking `javascript:` or `data:text/html`) apply without brittle key traps.
3. **Moderator (`role == 'moderator'`)**:
   - Full catalog management (`get`, `list`, `create`, `update`, `delete`) on `/apps/{appId}`, `releases`, `reviews`, `reports`, and read access to `developerProfiles` and `dailyStats`.
4. **Approved Developer**:
   - Users with `developerProfiles/{uid}.status == 'approved'` OR team role `'developer'` in `/admins/{uid}` or `/adminEmails/{email}`.
   - Can create `/apps/{appId}` with `ownerId == request.auth.uid`, update/delete their own apps and releases without altering staff-only monetization/curation fields (`featured`, `featuredOrder`, `reviewNote`, `diamondPrice`, `downloadRewardDiamonds`, `inStudioPass`, `passExclusive`), read daily stats and reports for their own apps, and maintain their own `/developerProfiles/{uid}`.
5. **Verified Signed-In Users**:
   - Can submit/edit/delete their own `/apps/{appId}/reviews/{uid}` on published apps, submit `/reports/{reportId}`, atomically increment `downloadCount` (+1) and `dailyStats`, manage their own `/users/{uid}/private/profile`, `downloads`, `bookmarks`, `rewards/*`, `diamondClaims`, `unlockedApps`, `offerStates`, `preRegistrations`, and apply for a developer profile.
6. **Public Visitors**:
   - Can read `published` apps, releases, and reviews under `published` apps, `/storeConfig/main`, `/system/schema`, and `/test/connection`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated app create**: `{ title: "Malware", status: "published" }` -> `PERMISSION_DENIED`.
2. **Non-admin spoofed ownerId create**: `ownerId: "admin_uid"` as regular user -> `PERMISSION_DENIED`.
3. **Unverified admin email spoof**: `email: "khaleddzbessnes1@gmail.com", email_verified: false` -> `PERMISSION_DENIED`.
4. **Developer tampering with monetization/curation**: Developer updating `diamondPrice: 500` or `featured: true` -> `PERMISSION_DENIED`.
5. **Download count inflation by regular user**: `{ downloadCount: 99999 }` -> `PERMISSION_DENIED`.
6. **XSS / JavaScript URL injection**: `downloadUrl: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
7. **Oversized document ID poisoning**: `/apps/${"a".repeat(200)}` -> `PERMISSION_DENIED`.
8. **Cross-user PII read**: User A reading `/users/userB/private/profile` -> `PERMISSION_DENIED`.
9. **Cross-user download/bookmark write**: User A writing `/users/userB/downloads/d1` -> `PERMISSION_DENIED`.
10. **Unauthorized draft leak**: Regular user listing all `/apps` without `status == 'published'` -> `PERMISSION_DENIED`.
11. **Non-admin reading `/admins` list**: Regular user listing `/admins` or `/adminEmails` -> `PERMISSION_DENIED`.
12. **Self-approving developer status**: Regular user creating `developerProfiles/{uid}` with `status: 'approved'` -> `PERMISSION_DENIED`.
