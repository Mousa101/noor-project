# Authentication, Guest Mode & Synchronization

Owner: Identity & Security lead · Updated 2026-11-26 · Screens: 29, 31, 26, 27 (UI_MAPPING) · Missing: M5–M10

## 1. Principles
1. **Guest is the default, not a degraded mode.** Everything a guest can do works **offline and with no server identity**.
2. **No anonymous server accounts.** A guest has no row in the database. Guest calls go to public, read-only endpoints without a token. This avoids orphaned accounts and means the server never holds data for people who never signed up.
3. **Device identifiers are never credentials.** The app may generate a random `InstallId` (UUID v4, stored in MMKV). It is used only as a rate-limit and telemetry bucket. It grants no access, is never linked to an account, and is reset on reinstall. Android ID and advertising ID are not collected.
4. **Registration is optional.** It is offered at the point of value: follow, publish, report, cloud sync, the following feed and appeals.
5. **Local-first data.** The on-device SQLite database is the working copy for both guests and registered users. For registered users the server holds a synced replica.

## 2. Feature access matrix

| Feature | Guest | Registered | Notes |
|---|---|---|---|
| Read Quran / Mushaf / tajweed | ✅ | ✅ | Bundled and offline |
| Tafsir, word meanings | ✅ | ✅ | Public API, cached |
| Listen to recitations, download audio | ✅ | ✅ | Public CDN |
| Adhkar, Hisn al-Muslim | ✅ | ✅ | Bundled |
| Prayer times, adhan alerts, Qibla | ✅ | ✅ | On-device calculation and local alarms |
| Digital Tasbeeh | ✅ | ✅ | Local only in v1 (D-09) |
| Bookmarks, collections, reading progress, khatmah, streak | ✅ local | ✅ local + cloud sync | Migration on sign-up |
| Preferences (theme, font, riwayah, reciter, reminders) | ✅ local | ✅ local + cloud | |
| Watch published Shorts, creator profiles, series | ✅ | ✅ | Public, published only |
| Save shorts / download for offline | ✅ local | ✅ synced | Download uses short-lived signed URL |
| "NOOR picks" feed | ✅ | ✅ | |
| "Following" feed, follow creators, notify-on-publish | ❌ → sign-in prompt | ✅ | |
| Publish Shorts | ❌ | ✅ | Every upload is moderated |
| Report content | ❌ → sign-in prompt | ✅ | D-17 (recommended: registered only) |
| Copyright claim | ❌ in-app; ✅ via public web form with email verification | ✅ | D-17 |
| Appeals | — | ✅ (content owner) | |
| Server notification inbox (moderation results, creator posts) | ❌ (FCM topic broadcasts only) | ✅ | |
| Memorization history (Phase 7) | — | ✅ (future) | |

## 3. Credentials & tokens

| Item | Mobile | Admin web |
|---|---|---|
| Sign-in methods (v1) | Email + password (ASP.NET Core Identity), **Google** (ID token verified server-side). Apple and phone-OTP are deferred (D-20). | Email + password + **mandatory TOTP MFA** (D-06). Admins are invited, never self-registered. |
| Access token | JWT, 15 min, `aud=noor-mobile`, claims: `sub`, `sid` (session), `ver` (security stamp) | JWT, 10 min, `aud=noor-admin`, claims include `perm` set (or a permission version that is resolved server-side) |
| Refresh token | Opaque random 256-bit, **rotating**, 60-day sliding / 180-day absolute; stored in Android Keystore via react-native-keychain | Opaque rotating token in an `HttpOnly; Secure; SameSite=Strict` cookie scoped to `/api/admin/v1/auth`; access token held in memory only |
| Server storage | `identity.RefreshTokens` stores the **SHA-256 hash** plus family ID. Reuse of a rotated token revokes the whole family. | Same table, `Client = Admin` |
| Signing | Asymmetric (RS256/ES256) key from the vault, rotated with `kid`. JWKS is published internally. | Same keys, separate audience |
| Password policy | ≥ 10 chars, breached-password check (k-anonymity, optional, D-06), lockout after 5 failures for 15 min | Same + MFA |
| Email | Confirmation required before **publishing** or **reporting**. Not required for sync. | Invite link |

Admin and mobile tokens are **not interchangeable**. Each API surface validates its own audience. A user may hold both a mobile account and admin roles, but admin access always requires an admin login with MFA.

## 4. Flows

### 4.1 Guest first launch (screens 28 → 29 → 32 → 30 → 01)
```
App start → read MMKV "onboarded"?
 ├ no → Welcome (29) → "استكشف كضيف" → Location (32) → Notifications (30) → Home
 └ yes → Home
No network call is required. Quran/Adhkar packages are bundled. Delta packages are fetched in the background when online.
```

### 4.2 Registration / login (screen 31)
```
POST /api/v1/auth/register {email, password, displayName} → 201 + tokens (email unconfirmed)
POST /api/v1/auth/login    {email, password}              → 200 {accessToken, refreshToken, user}
POST /api/v1/auth/external/google {idToken}               → 200 (creates the account on first use)
→ app: store refresh token in Keychain → run Guest Migration (4.4) → start sync loop
```

### 4.3 Refresh & logout
- `POST /api/v1/auth/refresh {refreshToken}` returns a new pair. The old token is marked `ReplacedBy`. If a revoked token is presented again, the family is revoked and the user must sign in again.
- `POST /api/v1/auth/logout` revokes the current session. `POST /api/v1/auth/logout-all` revokes all sessions.
- Password change, suspension or role change bumps the **security stamp**. Tokens with an older `ver` are rejected at the next refresh, and immediately on admin endpoints (checked per request).

### 4.4 Guest → account migration
Local data is stored with an `OwnerScope` column: `'guest'` or `<userId>`.

```
1. After first successful auth on this device:
   - If local guest scope has data → show Migration sheet (M7):
       "Move your bookmarks, progress and settings to your account?"  [Move] [Keep separate] [Discard]
2. [Move]: client builds an ImportBundle {importId (UUIDv7), deviceInfo, items[]} where every item has
   clientId (UUIDv7), entityType, payload, clientUpdatedAt, deleted flag.
3. POST /api/v1/sync/import  (Idempotency-Key = importId)
   Server merges inside one transaction per entity type (rules in §5), returns
   {accepted, merged, conflicts[], serverCursor}.
4. Client re-scopes local rows guest → userId, and stores serverCursor.
5. If conflicts include "preferences", show the choice sheet: [Use this device] [Use my account].
6. Retry-safe: the same importId returns the stored result (no double import).
```
Signing in on a **second device** that has guest data follows the same flow. The import merges into the existing account.

### 4.5 Ongoing sync (registered)
- **Push:** `POST /api/v1/sync/changes` with a batch (≤ 500) of changed rows since the last push (outbox table in local SQLite).
- **Pull:** `GET /api/v1/sync/changes?cursor=…` returns rows changed on the server after `cursor` (a monotonically increasing `rowversion`-based or sequence-based change token), including tombstones.
- **Triggers:** app foreground, after a local write (debounced 10 s), pull-to-refresh, and a background fetch (WorkManager, ≥ 15 min).
- Synced entity types: `VerseBookmark`, `ShortBookmark`, `Collection`, `CollectionItem`, `ReadingPosition`, `ReadingSession`, `KhatmahPlan`, `Preferences`. Tasbeeh is not synced in v1 (D-09).

### 4.6 Sign-out
1. Final push of pending changes. If the device is offline, warn: "unsynced changes will be lost".
2. Delete rows with `OwnerScope = userId` and wipe Keychain tokens.
3. Return to an **empty guest scope**. The default is not to restore the pre-login guest data, because it was merged into the account (D-07).

### 4.7 Account deletion (M10, Play policy)
`DELETE /api/v1/me` (re-authentication required) performs these steps:
1. Revokes all sessions.
2. Soft-deletes the account and anonymizes the profile.
3. Raises `UserDeleted`. Each module deletes or anonymizes its data: bookmarks and progress are deleted; published Shorts are unpublished and queued for asset purge; moderation records keep a pseudonymous ID for the legal retention period.
4. Hard-deletes after 30 days.

## 5. Conflict-resolution rules

| Entity | Identity (dedupe key) | Rule |
|---|---|---|
| VerseBookmark | `(UserId, Kind, VerseId)` | **Set union.** On duplicate keep the earliest `CreatedAt`, latest `Note`/`Label` by `clientUpdatedAt`. A delete wins only if it is newer than the last update (tombstone). |
| ShortBookmark | `(UserId, ShortId)` | Set union. If the short is no longer published, store the bookmark but hide it. |
| Collection / CollectionItem | `ClientId` | Last-writer-wins (LWW) per field group on `clientUpdatedAt`; server timestamp breaks ties |
| ReadingPosition | `(UserId, MushafEditionId)` | LWW on `clientUpdatedAt`. **Never regress `FurthestVerseId`** (take the max). |
| ReadingSession | `ClientId` | Append-only, dedupe by `ClientId` |
| KhatmahPlan | `ClientId` | LWW. Only one active plan; if two are active after merge, keep the most recently updated active and archive the other. |
| Preferences | `UserId` (one document, per-key timestamps) | Per-key LWW during normal sync. On **first import into an existing account** the user chooses device or cloud (§4.4 step 5). |

Clock skew: the server rejects `clientUpdatedAt` more than 24 h in the future (clamped to server time) and records `serverUpdatedAt` for ordering among equal client times.

## 6. Authorization model
- **Mobile endpoints:** `[AllowAnonymous]` for public reads. `[Authorize(Policy="Registered")]` for user data. Resource checks (owner of short or appeal) run in the MediatR authorization behaviour.
- **Admin endpoints:** `[Authorize(Policy="perm:<permission>")]`. Permissions are code constants, roles are data (§7). The UI hides what the user lacks, but the server is the authority.
- **Suspended users:** can sign in and read, but cannot publish, report, follow or appeal (except an appeal of the suspension, D-25).

## 7. Admin roles & permissions

| Permission | Super Admin | Content Moderator | Quran Content Manager | Audio Manager | User Manager |
|---|---|---|---|---|---|
| `shorts.review` (queue, approve, reject) | ✅ | ✅ | | | |
| `shorts.remove` / `shorts.restore` | ✅ | ✅ | | | |
| `reports.review` | ✅ | ✅ | | | |
| `copyright.review` | ✅ | ✅ | | | |
| `appeals.review` (cannot decide own decision) | ✅ | ✅ | | | |
| `series.curate` (editorial picks) | ✅ | ✅ | | | |
| `creators.verify` | ✅ | ✅ | | | |
| `content.quran.import` (packages; text read-only) | ✅ | | ✅ | | |
| `content.tafsir.manage` | ✅ | | ✅ | | |
| `content.adhkar.manage` (D-11) | ✅ | | ✅ | | |
| `content.inspiration.manage` | ✅ | | ✅ | | |
| `audio.reciters.manage` / `audio.recitations.import` / `audio.adhan.manage` | ✅ | | | ✅ | |
| `users.read` | ✅ | ✅ (limited) | | | ✅ |
| `users.suspend` / `users.sessions.revoke` | ✅ | | | | ✅ |
| `roles.assign` | ✅ | | | | |
| `audit.read` | ✅ | | | | |
| `settings.manage` | ✅ | | | | |

Rules:
- At least two Super Admins exist. A Super Admin cannot remove their own role.
- Every admin command is audited.
- Content packages activate only after **two-person approval**: an importer and a second Quran Content Manager or Super Admin (R-02 mitigation).

## 8. Abuse protection for public endpoints
- Per-IP sliding-window limits. Stricter limits on `/auth/*` (5/min), uploads (per user/day) and reports (per user/hour).
- Optional **Play Integrity** attestation header as a *risk signal* for anonymous traffic (never as authentication), D-24.
- View counting is deduplicated per `(ShortId, InstallId or UserId, 30 min)` and capped per IP.
