# Database Design — NOOR

Owner: Data architect · Updated 2026-11-26 · Engine: SQL Server (EF Core 10, migrations per module)

## 1. Conventions
- **One schema per module.** Each module has its own `DbContext` and migration history (`__EFMigrationsHistory` per schema).
- **No cross-schema foreign keys.** Cross-module references are plain IDs, validated through the owning module's contract. Within a schema, FKs are normal.
- Keys:
  - Reference content uses natural integers (`SurahNo`, `VerseId`).
  - User-generated rows use `uniqueidentifier` with **UUID v7** (time-ordered; clients may generate them offline).
- Timestamps are `datetime2(3)` UTC: `CreatedAt`, `UpdatedAt`. Soft delete is `DeletedAt` where noted.
- Concurrency: `RowVersion rowversion` on aggregates.
- Strings are `nvarchar` (Arabic). Quran text uses `nvarchar(max)` normalized **as provided by the source, with no normalization applied** (byte-exact with the checksummed package).
- Sync tables carry `ClientId`, `ClientUpdatedAt`, `ServerUpdatedAt`, `DeletedAt` (tombstone) and `ChangeSeq bigint` (from a shared `SEQUENCE sync.ChangeSeq`) for cursor-based pulls.
- **No video, audio or image bytes in SQL.** Only storage keys.

## 2. Stable identifiers (frozen)
| Identifier | Definition |
|---|---|
| `SurahNo` | 1–114 |
| `VerseId` | Global ayah index 1–6236 in Hafs ʿan ʿĀṣim (Kufan) numbering |
| `VerseKey` | `"{SurahNo}:{AyahNo}"`, unique, an alternative key |
| `WordKey` | `(VerseId, WordPosition)`; positions start at 1 per verse, from the source's word segmentation |
| `MushafEditionId` + `PageNo` | Page identity per edition (Madani 604-page edition first) |

Other riwayat (Warsh/Qalun, screens 05/26) use different verse counts. If they are ever added (D-22), they get a **mapping table** to Hafs `VerseId`. Existing IDs are never renumbered.

## 3. Schemas and tables

### `identity` (ASP.NET Core Identity, customised)
| Table | Key columns |
|---|---|
| `Users` | `Id` (uniqueidentifier), `Email`, `NormalizedEmail` (unique), `EmailConfirmed`, `PasswordHash`, `SecurityStamp`, `LockoutEnd`, `AccessFailedCount`, `Status` (Active/Suspended/Deleted), `SuspendedUntil`, `CreatedAt`, `DeletedAt` |
| `UserLogins` | external logins (`LoginProvider`=Google, `ProviderKey`) |
| `Roles`, `UserRoles` | 5 admin roles; `UserRoles` for admins only |
| `Permissions` | `Code` (PK, e.g. `shorts.review`), `Description` (seeded from code constants) |
| `RolePermissions` | `RoleId`, `PermissionCode` |
| `RefreshTokens` | `Id`, `UserId`, `TokenHash` (unique), `FamilyId`, `Client` (Mobile/Admin), `CreatedAt`, `ExpiresAt`, `AbsoluteExpiresAt`, `RevokedAt`, `ReplacedById`, `CreatedIp`, `UserAgent` |
| `UserMfa` | `UserId`, `TotpSecretEncrypted`, `RecoveryCodesHash`, `EnabledAt` (admins) |
| `SyncImports` | `ImportId` (PK), `UserId`, `ReceivedAt`, `ResultJson`. Guarantees idempotent guest migration. |

### `users`
| Table | Key columns |
|---|---|
| `Profiles` | `UserId` (PK), `DisplayName`, `AvatarKey`, `Bio`, `Locale`, `MemberSince` |
| `Preferences` | `UserId` (PK), `Json` (versioned document), `KeyTimestampsJson`, `ChangeSeq`, `ServerUpdatedAt` |

### `quran` (reference, read-only at runtime)
| Table | Key columns |
|---|---|
| `Surahs` | `SurahNo` (PK), `NameArabic`, `NameTransliterated`, `NameEnglish`, `RevelationType` (Makki/Madani), `AyahCount`, `RevelationOrder`, `FirstVerseId` |
| `Verses` | `VerseId` (PK 1–6236), `VerseKey` (unique), `SurahNo`, `AyahNo`, `TextUthmani`, `TextImlaei` (search), `JuzNo`, `HizbNo`, `RubNo`, `SajdaType` (null/Recommended/Obligatory), `PackageVersionId` |
| `Words` | `VerseId`, `WordPosition` (PK composite), `TextUthmani`, `CharType` (word/end-marker) |
| `WordMeanings` | `VerseId`, `WordPosition`, `SourceId`, `Meaning` (screen 09 "غريب") |
| `Translations`, `TranslationVerses` | `TranslationId`, `Language`, `Name`, `SourceId`; (`TranslationId`, `VerseId`, `Text`) |
| `DailyInspirations` | `Id`, `Date`, `Kind` (Verse/Dhikr), `VerseId?` or `DhikrItemId?`, `ReflectionSourceId?`, `CreatedBy`, `ApprovedBy` |
| `ContentSources` | `Id`, `Name`, `Publisher`, `License`, `Url`, `Attribution`. Shared by all content modules. |
| `ContentPackages` | `Id`, `Kind` (QuranText/Mushaf/Tafsir/Adhkar/Timings/Translation), `Version`, `Sha256`, `StorageKey`, `Status` (Uploaded/Validated/Approved/Active/Retired), `ImportedBy`, `ApprovedBy`, `ActivatedAt` |

### `mushaf`
| Table | Key columns |
|---|---|
| `Editions` | `Id`, `Name` (e.g. Madani 1405/1421), `Riwayah` (Hafs), `PageCount` (604), `FontFamily`, `SourceId` |
| `PageLines` | `EditionId`, `PageNo`, `LineNo`, `LineType` (SurahHeader/Basmala/Ayah), `SurahNo?` |
| `LineWords` | `EditionId`, `PageNo`, `LineNo`, `Seq`, `VerseId`, `WordPosition` |
| `TajweedAnnotations` | `EditionId`, `VerseId`, `WordPosition`, `CharStart`, `CharEnd`, `RuleCode` |
| `TajweedRules` | `RuleCode`, `NameArabic`, `GroupCode`, `ColorToken` (design-system token, not hex), `DurationHarakat`, `Description` (screen 05) |

### `tafsir`
| Table | Key columns |
|---|---|
| `Sources` | `Id`, `Kind` (Tafsir/AsbabNuzul/Reflections), `NameArabic`, `Author`, `ContentSourceId`, `Language`, `IsVerified`, `SortOrder` |
| `Entries` | `Id`, `SourceId`, `FromVerseId`, `ToVerseId`, `Text`, `PackageVersionId`. Index (`SourceId`, `FromVerseId`). |

### `audio`
| Table | Key columns |
|---|---|
| `Reciters` | `Id`, `NameArabic`, `NameLatin`, `PhotoKey`, `Bio`, `IsActive` |
| `ReciterCategories`, `ReciterCategoryLinks` | classic / Haramain imams / contemporary (screen 07) |
| `Recitations` | `Id`, `ReciterId`, `Riwayah`, `Style` (Murattal/Mujawwad/Muallim), `BitrateKbps`, `ContentSourceId`, `License` |
| `RecitationFiles` | `RecitationId`, `SurahNo`, `StorageKey`, `DurationMs`, `SizeBytes`, `Sha256` |
| `AyahTimings` | `RecitationId`, `VerseId`, `StartMs`, `EndMs`, `SegmentsJson?` (word timings, optional) |
| `AdhanSounds` | `Id`, `Name`, `Muezzin`, `StorageKey`, `DurationMs`, `License` (screens 03/26) |

### `adhkar`
| Table | Key columns |
|---|---|
| `Categories` | `Id`, `ParentId?`, `Slug`, `NameArabic`, `Icon` (design icon name), `SortOrder`, `TimeOfDay?` (Morning/Evening/Sleep/Waking) |
| `Items` | `Id`, `CategoryId`, `Title`, `Text`, `RepeatCount`, `Virtue`, `SourceReference` (e.g. "صحيح مسلم"), `Grading` (Sahih/Hasan/…), `QuranVerseFrom?`, `QuranVerseTo?`, `AudioKey?`, `ContentSourceId`, `ReviewStatus`, `ReviewedBy` |

### `prayer`
| Table | Key columns |
|---|---|
| `CalculationMethods` | `Code` (UmmAlQura, MWL, Egyptian, …), `NameArabic`, `FajrAngle`, `IshaAngle`, `IshaInterval?`, `DefaultRegions` |

(Prayer times are computed on device. No user location is stored on the server.)

### `bookmarks` (registered users only)
| Table | Key columns |
|---|---|
| `VerseBookmarks` | `Id`(ClientId), `UserId`, `Kind` (Default/Memorization/Reflection/WeeklyWird: screen 25), `VerseId`, `Note?`, `CollectionId?`, sync columns. Unique (`UserId`,`Kind`,`VerseId`) filtered `DeletedAt IS NULL`. |
| `ShortBookmarks` | `Id`, `UserId`, `ShortId`, `CollectionId?`, sync columns. Unique (`UserId`,`ShortId`). |
| `Collections` | `Id`, `UserId`, `Name`, `Icon`, `Kind` (Shorts/Verses), sync columns (screen 21 folders) |
| `FollowedSeries` | `UserId`, `SeriesId`, sync columns (screen 21 "القوائم المتابعة", D-23) |

### `progress` (registered users only)
| Table | Key columns |
|---|---|
| `ReadingPositions` | `UserId`, `MushafEditionId` (PK composite), `CurrentVerseId`, `CurrentPage`, `FurthestVerseId`, sync columns |
| `ReadingSessions` | `Id`, `UserId`, `StartedAt`, `DurationSec`, `FromVerseId`, `ToVerseId`, `PagesRead`, sync columns (append-only) |
| `KhatmahPlans` | `Id`, `UserId`, `Name`, `StartDate`, `TargetDate`, `DailyPagesTarget`, `Status` (Active/Completed/Archived), `CompletedAt?`, sync columns |

Streaks and statistics (01, 25, 27) are **derived** on device from sessions and are not stored.

### `shorts`
| Table | Key columns |
|---|---|
| `Shorts` | `Id`, `CreatorUserId`, `Status` (AwaitingUpload/Processing/ProcessingFailed/PendingReview/Approved/Published/Rejected/Removed/Withdrawn/Abandoned), `IsRestricted`, `CurrentRevisionId`, `PublishedRevisionId?`, `DurationMs`, `Width`, `Height`, `PosterKey`, `SubmittedAt`, `PublishedAt?`, `RemovedAt?`, `RemovalReason?`, `ViewCount`, `SaveCount`, `RowVersion` |
| `ShortRevisions` | `Id`, `ShortId`, `RevisionNo`, `Title`, `Description`, `FromVerseId`, `ToVerseId`, `ReciterId?`, `ReciterNameFreeText?`, `Riwayah`, `Language`, `RightsConfirmedAt`, `Status` (Pending/Approved/Rejected/Superseded) |
| `ShortTopics` | `ShortId`, `TopicId` |
| `Topics` | `Id`, `Slug`, `NameArabic`, `SortOrder` (screen 20 chips) |
| `MediaAssets` | `Id`, `ShortId`, `Kind` (Original/HlsMaster/Rendition/Poster/Thumbnail), `Container` (quarantine/processed-private/content-shorts), `StorageKey`, `ContentType`, `SizeBytes`, `Sha256`, `Width?`, `Height?`, `BitrateKbps?`, `CreatedAt`, `PurgedAt?` |
| `ProcessingRuns` | `Id`, `ShortId`, `StartedAt`, `FinishedAt`, `Outcome`, `FailureCode?`, `ProbeJson`, `ScanResult`, `SignalsJson` (loudness, pHash, fingerprint) |
| `UploadSessions` | `Id`, `ShortId`, `IdempotencyKey`, `ExpiresAt`, `CompletedAt?` |
| `Series` | `Id`, `OwnerType` (Editorial/Creator), `OwnerUserId?`, `Title`, `Description`, `CoverKey`, `IsFeatured`, `FeaturedWeek?`, `Status` (D-23) |
| `SeriesItems` | `SeriesId`, `ShortId`, `Position` |
| `EditorialPicks` | `ShortId`, `PickedBy`, `From`, `To` (the "مختارات نور" feed) |
| `ViewEvents` (optional, partitioned) | `ShortId`, `ViewerHash`, `ViewedAt`, used for dedup, then aggregated into `ViewCount` |

### `creators`
| Table | Key columns |
|---|---|
| `CreatorProfiles` | `UserId` (PK), `Handle` (unique), `DisplayName`, `Headline` (credential line), `Bio`, `AvatarKey`, `IsVerified`, `VerifiedAt`, `VerifiedBy`, `VerificationNote`, `PublishedCount`, `FollowerCount`, `UploadSuspendedUntil?` |
| `Follows` | `FollowerUserId`, `CreatorUserId` (PK composite), `NotifyOnPublish`, `CreatedAt`, sync columns |
| `Strikes` | `Id`, `CreatorUserId`, `Reason` (Copyright/Policy), `SourceActionId`, `IssuedAt`, `ExpiresAt`, `RevokedAt?` |

### `moderation`
| Table | Key columns |
|---|---|
| `ReviewItems` | `Id`, `ShortId`, `RevisionId`, `Kind` (NewSubmission/Revision/Appeal/ReportEscalation), `Priority`, `EnqueuedAt`, `ClaimedBy?`, `ClaimExpiresAt?`, `ResolvedAt?` |
| `ModerationActions` (**append-only**; UPDATE/DELETE denied to the app role) | `Id`, `ShortId`, `RevisionId?`, `ActorUserId` (null for System), `ActorType` (Moderator/System/Creator), `Action` (Submit/ProcessFail/Approve/Reject/Publish/Restrict/Unrestrict/Remove/Restore/Withdraw/AppealUphold/AppealOverturn), `FromStatus`, `ToStatus`, `ReasonCode?`, `CreatorVisibleNote?`, `InternalNote?`, `CreatedAt`, `CorrelationId` |
| `RejectionReasons` | `Code`, `NameArabic`, `CreatorMessageTemplate`, `IsActive` |
| `ReportCases` | `Id`, `TargetType`, `TargetId`, `Status` (Open/Restricted/Resolved), `HighestPriority`, `ReporterCount`, `OpenedAt`, `ResolvedAt?`, `Outcome?`, `ResolvedBy?` |
| `Reports` | `Id`, `CaseId`, `ReporterUserId`, `Reason`, `Details`, `LinkUrl?`, `PositionSec?`, `CreatedAt`. Unique (`ReporterUserId`, `CaseId`). |
| `ReportAttachments` | `Id`, `ReportId`, `StorageKey`, `ContentType`, `SizeBytes`, `ScanResult` |
| `CopyrightClaims` | `Id`, `ShortId`, `ClaimantUserId?`, `ClaimantName`, `ClaimantEmail`, `EmailVerifiedAt?`, `WorkDescription`, `OwnershipStatement`, `GoodFaithDeclared`, `Signature`, `Status` (Submitted/Verified/Upheld/Rejected/CounterNoticed), `DecidedBy?`, `DecidedAt?` |
| `Appeals` | `Id`, `ShortId`, `ModerationActionId` (decision appealed), `AppellantUserId`, `Type` (Rejection/Removal/CopyrightCounterNotice), `Statement`, `Status` (Pending/Upheld/Overturned), `DecidedBy?` (CHECK ≠ original actor, enforced in the domain), `DecidedAt?`. Unique (`ModerationActionId`). |

### `notifications`
| Table | Key columns |
|---|---|
| `Devices` | `Id`, `UserId`, `FcmToken` (unique), `Platform`, `AppVersion`, `Locale`, `LastSeenAt`, `RevokedAt?` |
| `InboxItems` | `Id`, `UserId`, `Type` (ShortApproved/ShortRejected/ShortRemoved/AppealDecided/CreatorPublished/ReportOutcome/Announcement), `PayloadJson`, `CreatedAt`, `ReadAt?` |
| `TopicSubscriptions` | not stored; guests subscribe to FCM topics on device |

### `audit` and `ops` (BuildingBlocks)
| Table | Key columns |
|---|---|
| `audit.AuditEntries` | `Id`, `ActorUserId`, `Permission`, `Action`, `TargetType`, `TargetId`, `SummaryJson`, `Ip`, `CorrelationId`, `CreatedAt` (append-only) |
| `ops.OutboxMessages` | `Id`, `Type`, `PayloadJson`, `OccurredAt`, `ProcessedAt?`, `Attempts`, `Error?` (one outbox table per schema is acceptable alternatively) |
| `ops.InboxMessages` | consumer idempotency (`MessageId`, `Consumer`) |
| `ops.SystemSettings` | `Key`, `ValueJson`, `UpdatedBy` (upload limits, report thresholds) |
| Hangfire schema | managed by Hangfire (`HangFire.*`) |

### `tasmee` (reserved, **not created**)
The future tables `Sessions`, `SessionVerses`, `WordMistakes(VerseId, WordPosition, …)` and `MasteryByVerse(UserId, VerseId)` are listed only to prove the identifiers are sufficient.

## 4. Key indexes
- `shorts.Shorts (Status, PublishedAt DESC) INCLUDE (CreatorUserId, ViewCount)`, filtered `WHERE Status = 'Published' AND IsRestricted = 0`. Serves the public feed.
- `shorts.ShortRevisions (FromVerseId, ToVerseId)` for shorts-by-verse and related shorts.
- `shorts.Shorts (CreatorUserId, Status, PublishedAt DESC)` for creator pages (18, 19) and "my submissions".
- `moderation.ReviewItems (ResolvedAt, Priority DESC, EnqueuedAt)` filtered `ResolvedAt IS NULL`.
- Sync tables: `(UserId, ChangeSeq)`.
- `quran.Verses` full-text index on `TextImlaei` (verse search, M13).

## 5. Local mobile database (op-sqlite), mirrors the sync model
- Reference content: `surahs`, `verses`, `words`, `mushaf_lines`, `tajweed`, `adhkar_*`, `tafsir_cache`, `content_packages (version, sha256)`.
- User data (column `owner_scope` = `'guest'` or userId): `verse_bookmarks`, `short_bookmarks`, `collections`, `reading_positions`, `reading_sessions`, `khatmah_plans`, `tasbeeh_counters`, `adhkar_daily_progress`, `downloads`, `notification_log`, `follows_cache`.
- Engine tables: `sync_outbox (entity, client_id, op, payload, client_updated_at)`, `sync_state (cursor, last_push, last_pull)`.
- MMKV: preferences, onboarding flags, `install_id`, feature flags.
