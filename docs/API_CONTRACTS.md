# API Contracts — NOOR

Owner: Backend lead · Updated 2026-11-26 · Status: **contract outline**. Request/response schemas are finalized in OpenAPI during each phase.

## 1. Conventions
| Topic | Rule |
|---|---|
| Base paths | Mobile/public: `/api/v1`. Admin: `/api/admin/v1`. |
| Auth | `Authorization: Bearer <jwt>`. **Public** = anonymous allowed. **R** = registered. **Owner** = R and the resource owner. Admin = `perm:<code>`. |
| Errors | RFC 9457 ProblemDetails + `code` (e.g. `auth.invalid_credentials`, `shorts.upload.size_exceeded`, `shorts.not_found`) + `errors{}` for validation (400) |
| Paging | Cursor-based: `?cursor=&limit=` (max 50). Response `{ items, nextCursor }`. |
| Caching | Reference content returns `ETag` + `Cache-Control: public, max-age=86400`. Clients send `If-None-Match`. |
| Idempotency | `Idempotency-Key` header required on: upload session, sync import, reports, copyright claims, appeals |
| Concurrency | Admin updates use `If-Match` with the ETag from `RowVersion` |
| Language | `Accept-Language: ar` (default) / `en` |
| Verse references | Always `VerseKey` strings in URLs (`2:186`), plus `verseId` integers in payloads |
| Rate limits | 429 with `Retry-After` |

## 2. Public & mobile API (`/api/v1`)

### Content packages & app
| Method & path | Auth | Purpose | Screens |
|---|---|---|---|
| GET `/content/packages` | Public | Active package manifest `{kind, version, sha256, url, size}` | 28 (background), offline content |
| GET `/content/packages/{id}` | Public | Package download (redirect to CDN) | 06 |
| GET `/content/daily-inspiration?date=&kind=verse|dhikr` | Public | Curated verse or dhikr of the day (IDs + source) | 01, 14 |
| GET `/app/config` | Public | Feature flags (`tasmee.enabled=false`), minimum app version, upload limits | all |

### Quran / Mushaf / Tafsir
| Method & path | Auth | Purpose | Screens |
|---|---|---|---|
| GET `/quran/surahs` | Public | 114 surah metadata | 04 |
| GET `/quran/surahs/{surahNo}` | Public | Surah + verses | 06, 08 |
| GET `/quran/verses?from=2:1&to=2:10` | Public | Verse range (text, juz/hizb) | 16, 17, 09 |
| GET `/quran/verses/{verseKey}/word-meanings` | Public | Word meanings | 09 |
| GET `/quran/search?q=&cursor=` | Public | Verse text search (💡 M13) | — |
| GET `/mushaf/editions` | Public | Editions + package refs | 05, 06, 26 |
| GET `/mushaf/editions/{id}/pages/{pageNo}` | Public | Page layout (online fallback when the package is missing) | 06, 43 |
| GET `/mushaf/tajweed-rules` | Public | Tajweed legend | 05, 43 |
| GET `/tafsir/sources` | Public | Sources by kind | 09 |
| GET `/tafsir/{sourceId}/verses/{verseKey}` | Public | Entry covering the verse | 09, 16, 17 |

### Audio, Adhkar, Prayer
| Method & path | Auth | Purpose | Screens |
|---|---|---|---|
| GET `/audio/reciters?category=&q=` | Public | Reciter list | 07 |
| GET `/audio/reciters/{id}` | Public | Reciter + recitations | 07 |
| GET `/audio/recitations/{id}/surahs/{surahNo}` | Public | `{audioUrl, durationMs, timings[{verseId,startMs,endMs}]}` | 08, 06, 09 |
| GET `/adhkar/categories` | Public | Categories with counts | 10, 14 |
| GET `/adhkar/categories/{id}` | Public | Items in order | 11, 12 |
| GET `/adhkar/items/{id}` | Public | Item detail | 13 |
| GET `/prayer/methods` | Public | Calculation methods | 03, 26 |
| GET `/prayer/adhan-sounds` | Public | Adhan audio catalogue | 03, 26 |

### Identity & account
| Method & path | Auth | Purpose |
|---|---|---|
| POST `/auth/register` | Public | Email registration |
| POST `/auth/login` | Public | Password login → tokens |
| POST `/auth/external/google` | Public | Google ID-token login |
| POST `/auth/refresh` | Public (refresh token) | Rotate tokens |
| POST `/auth/logout`, `/auth/logout-all` | R | Revoke session(s) |
| POST `/auth/email/confirm`, `/auth/email/resend` | Public / R | Email confirmation |
| POST `/auth/password/forgot`, `/auth/password/reset` | Public | Reset (M8) |
| GET `/me` · PATCH `/me` · DELETE `/me` | R | Profile read/update (M9); account deletion (M10) |
| GET `/me/preferences` · PUT `/me/preferences` | R | Cloud preferences (05, 15, 26, 30) |

### Sync (registered)
| Method & path | Auth | Purpose |
|---|---|---|
| POST `/sync/import` | R + Idempotency-Key | Guest → account migration bundle → `{accepted, merged, conflicts[], cursor}` |
| POST `/sync/changes` | R | Push batch `{changes:[{entity, clientId, op, payload, clientUpdatedAt}]}` → per-item result |
| GET `/sync/changes?cursor=&limit=` | R | Pull changes + tombstones → `{changes, nextCursor, hasMore}` |
| GET `/sync/status` | R | Last sync time, pending server count (26) |

### Shorts (consumption)
| Method & path | Auth | Purpose | Screens |
|---|---|---|---|
| GET `/shorts/feed?tab=picks|following&cursor=` | Public (`following` = R) | Published feed | 17, 01 |
| GET `/shorts/{id}` | Public (published) / Owner / moderator | Detail incl. verse range, reciter, creator summary | 16 |
| GET `/shorts/{id}/playback?purpose=stream|download` | Same as above | `{hlsUrl, posterUrl, expiresAt}` (signed, ≤ 10 min). Links are path-scoped: `…/media/s/{expires}/{signature}/{shortId}/master.m3u8`, so the playlist's relative segment URLs carry the same token (ADR-041; dev: served by the API, production: CDN per D-01). `download` is not built yet | 16, 17, 21 |
| GET `/shorts/{id}/related` | Public | Related by verse | 16 |
| GET `/shorts/by-verse/{verseKey}` | Public | Shorts covering a verse | 06, 09 (💡 entry) |
| POST `/shorts/{id}/views` | Public (rate-limited) | View ping (dedup) | 16, 17 |
| GET `/shorts/lookup?ids=&ids=` | Public | The published ones among up to 50 ids, in their order; the others are left out | 21 |
| GET `/shorts/topics` | Public | Topic chips | 20 |
| GET `/series?featured=&cursor=` · GET `/series/{id}` | Public | Series (D-23) | 18, 20 |
| GET `/creators/{id}` | Public | Creator profile | 18 |
| GET `/creators/{id}/shorts?sort=newest|popular&fromVerse=&toVerse=&q=&cursor=` | Public | Creator shorts; the surah filter (19) sends the surah's VerseId range from the app's Quran data (the backend holds no Quran text or surah table, ADR-041) | 18, 19 |
| GET `/creators/{id}/shorts/verses` | Public | Verse ranges the creator's published shorts cover, with counts (`fromVerseId`, `toVerseId`, `count`); the app turns them into surah counts | 19 |
| GET `/creators/{id}/series` | Public | Creator series | 18 |
| POST · DELETE `/creators/{id}/follow` | R | Follow / unfollow | 16, 17, 18 |
| PUT `/creators/{id}/notifications` `{notifyOnPublish}` | R | Bell toggle | 18 |
| GET `/me/following` | R | Followed creators (27, M16) | 27 |

### Shorts (publishing): no design yet (M1–M3)
| Method & path | Auth | Purpose |
|---|---|---|
| POST `/shorts/uploads` | R (email confirmed, not suspended) + Idempotency-Key | Create short + pre-signed upload URL |
| POST `/shorts/{id}/upload-complete` | Owner | Start processing |
| GET `/me/shorts?status=&cursor=` | R | My submissions with status |
| GET `/me/shorts/{id}` | Owner | Detail + creator-visible moderation history + rejection reason |
| PATCH `/me/shorts/{id}` | Owner | New metadata revision → re-review |
| DELETE `/me/shorts/{id}` | Owner | Withdraw |
| GET · PUT `/me/creator-profile` | R | Creator profile (M21) |

### Moderation (user side)
| Method & path | Auth | Purpose | Screens |
|---|---|---|---|
| POST `/reports/attachments` | R | Pre-signed upload for PNG/JPG ≤ 5 MB | 22 |
| POST `/reports` | R | Create report `{targetType:"short", targetId, reason, details?, linkUrl?, positionSec?}` → `{id}`. Reasons: `quran_text_error`, `tafsir_or_attribution_error`, `copyright_or_misattributed_recitation`, `inappropriate`, `other`. A second report by the same user replaces the first (ADR-044). `moderation.target_not_found` when not published | 22 |
| POST `/copyright-claims` | R, or Public with email verification (web form) | Copyright claim | 22, M4 |
| POST `/copyright-claims/{id}/verify-email` | Public (token) | Verify claimant email | M4 |
| POST `/appeals` | Owner + Idempotency-Key | Appeal a rejection or removal | M3 |
| GET `/me/appeals` | R | Appeal status | M3 |

### Notifications
| Method & path | Auth | Purpose |
|---|---|---|
| POST `/me/devices` `{fcmToken, platform, appVersion, locale}` | R | Register device |
| DELETE `/me/devices/{id}` | R | Unregister (logout) |
| GET `/me/notifications?cursor=` | R | Server inbox (02) |
| POST `/me/notifications/read` `{ids[] or all}` | R | Mark read |

## 3. Admin API (`/api/admin/v1`)

| Area | Endpoints | Permission |
|---|---|---|
| Auth | POST `/auth/login`, `/auth/mfa/verify`, `/auth/refresh`, `/auth/logout`; GET `/me` (roles, permissions) | — |
| Dashboard | GET `/dashboard` | any admin |
| Moderation queue | GET `/moderation/queue?kind=&priority=&cursor=`; POST `/moderation/queue/{reviewItemId}/claim`, `/release` | `shorts.review` |
| Shorts | GET `/shorts?status=&creator=&q=`; GET `/shorts/{id}` (incl. canonical verse text, signals, history); GET `/shorts/{id}/playback` | `shorts.review` |
| Decisions | POST `/shorts/{id}/approve`; POST `/shorts/{id}/reject {reasonCode, creatorNote, internalNote}`; POST `/shorts/{id}/remove {reasonCode, note}`; POST `/shorts/{id}/restore`; POST `/shorts/{id}/restrict`, `/unrestrict` | `shorts.review` / `shorts.remove` |
| Reports | GET `/reports?status=&reason=`; GET `/reports/{caseId}`; POST `/reports/{caseId}/resolve {outcome, note}` | `reports.review` |
| Copyright | GET `/copyright-claims`; GET `/copyright-claims/{id}`; POST `/copyright-claims/{id}/decide {uphold|reject, note}` | `copyright.review` |
| Appeals | GET `/appeals`; POST `/appeals/{id}/decide {uphold|overturn, note}` (decider ≠ original) | `appeals.review` |
| Creators | GET `/creators?q=`; POST `/creators/{id}/verification {verified, note}`; GET `/creators/{id}/strikes`; POST `/strikes/{id}/revoke` | `creators.verify` |
| Series & picks | CRUD `/series`; PUT `/series/{id}/items`; POST · DELETE `/shorts/{id}/pick` | `series.curate` |
| Rejection reasons | CRUD `/moderation/rejection-reasons` | `settings.manage` |
| Content packages | POST `/content/packages` (upload); POST `/content/packages/{id}/validate`; GET `/content/packages/{id}/diff`; POST `/content/packages/{id}/approve` (second person); POST `/content/packages/{id}/activate`; POST `/content/packages/{id}/rollback` | `content.quran.import` (+ `content.tafsir.manage` for tafsir kinds) |
| Content sources | CRUD `/content/sources` | `content.quran.import` |
| Tafsir | GET · PATCH `/tafsir/sources/{id}` (metadata, ordering, enable) | `content.tafsir.manage` |
| Adhkar | CRUD `/adhkar/categories`, `/adhkar/items`; POST `/adhkar/items/{id}/review` | `content.adhkar.manage` |
| Daily inspiration | CRUD `/content/daily-inspiration` | `content.inspiration.manage` |
| Audio | CRUD `/audio/reciters`, `/audio/reciter-categories`; POST `/audio/recitations` (import package of files + timings); CRUD `/prayer/adhan-sounds` | `audio.*` |
| Users | GET `/users?q=`; GET `/users/{id}`; POST `/users/{id}/suspend {until, reason}`, `/unsuspend`; POST `/users/{id}/sessions/revoke` | `users.read` / `users.suspend` / `users.sessions.revoke` |
| Roles | GET `/roles`; GET `/permissions`; PUT `/users/{id}/roles`; POST `/admins/invite` | `roles.assign` |
| Audit | GET `/audit?actor=&target=&from=&to=` | `audit.read` |
| Settings | GET · PUT `/settings` (upload limits, report thresholds, SLA) | `settings.manage` |

**Deliberately absent:** no endpoint edits Quran verse text or word data directly. Changes happen only through a new, checksummed, two-person-approved content package.

## 4. Integration events (internal, outbox)
`UserRegistered`, `UserDeleted`, `UserSuspended`, `ShortSubmitted`, `ShortProcessingFailed`, `ShortReadyForReview`, `ShortApproved`, `ShortPublished`, `ShortRejected`, `ShortRemoved`, `ShortRestored`, `ReportCaseThresholdReached`, `CopyrightClaimUpheld`, `AppealDecided`, `StrikeIssued`, `ContentPackageActivated`.
