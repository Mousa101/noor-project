# Architecture — NOOR

Status: **Proposed baseline (Phase 0, awaiting approval)** · Owner: Principal Architect · Updated 2026-11-26
Grounded in: `docs/UI_MAPPING.md` (43 approved mobile screens; there are no admin designs) and the confirmed decisions in `docs/DECISIONS.md`.

## 1. Context

```
 ┌──────────────────────┐        ┌───────────────────────┐
 │  NOOR Mobile (RN)    │        │  NOOR Admin (React)   │
 │  Android first       │        │  Browser, staff only  │
 │  Local-first SQLite  │        │  RBAC + permissions   │
 └─────────┬────────────┘        └──────────┬────────────┘
           │ HTTPS /api/v1                  │ HTTPS /api/admin/v1
           ▼                                ▼
 ┌─────────────────────────────────────────────────────────┐
 │        Noor.Api  (ASP.NET Core, .NET 10 LTS)            │
 │  Modular monolith: one deployable, many modules         │
 └──────┬──────────────┬──────────────────┬────────────────┘
        │ EF Core      │ signed URLs      │ outbox / jobs
        ▼              ▼                  ▼
 ┌────────────┐ ┌──────────────────┐ ┌──────────────────────────┐
 │ SQL Server │ │ Object storage   │ │ Noor.Worker (same code,  │
 │ schema per │ │ quarantine /     │ │ second host): media      │
 │ module     │ │ processed / CDN  │ │ validation, transcoding, │
 └────────────┘ └────────┬─────────┘ │ notifications, cleanup   │
                         ▼           └──────────┬───────────────┘
                    ┌─────────┐                 ▼
                    │  CDN    │          Firebase Cloud Messaging
                    └─────────┘
```

Things deliberately **left out**: AI/ASR services (Phase 7), microservices, a message broker (not needed at launch; see ADR-008), a search cluster (SQL Server full-text first).

## 2. Architectural style

- **Modular monolith.** One API process plus one Worker process, both built from the same solution. Modules are vertical slices with hard boundaries, so any of them could be extracted later, but none is extracted now.
- **Clean Architecture inside each module:** `Domain` ← `Application` ← `Infrastructure`, plus a public `Contracts` project.
- **CQRS with MediatR.** Commands change state through domain aggregates. Queries may read straight from the module's `DbContext` with `AsNoTracking`, projecting to DTOs.
- **Pipeline behaviours** (ordered): logging/correlation → validation (FluentValidation) → authorization (resource checks) → unit of work/transaction → outbox dispatch.
- **Cross-module communication:**
  - Synchronous: through interfaces in the other module's `Contracts` project (for example `IQuranCatalog.VerseRangeExists(...)`).
  - Asynchronous: integration events written to a transactional **outbox** in the same transaction, then dispatched by the Worker (for example `ShortPublished`, `UserRegistered`, `UserDeleted`).
- **Enforcement:** architecture tests (NetArchTest or ArchUnitNET) fail the build if a module references another module's `Domain`, `Application` or `Infrastructure`.

## 3. Business modules and boundaries

| # | Module | Owns (data) | Public contract (examples) | Auth surface |
|---|---|---|---|---|
| 1 | **Identity** | Users' credentials, roles, permissions, refresh tokens, external logins | `ICurrentUser`, `UserRegistered`, `UserDeleted` | public (register/login), registered |
| 2 | **Users & Profiles** | Display name, avatar, locale, cloud preferences (theme, font, riwayah, reciter, prayer and reminder settings: screens 05, 15, 26, 27) | `IUserProfileReader` | registered |
| 3 | **Quran** | Surahs, verses (immutable text), **word positions**, juz/hizb/rubʿ/sajda metadata, word meanings (غريب), daily-inspiration schedule (01, 14) | `IQuranCatalog` (verse/word lookup, range validation) | public |
| 4 | **Mushaf** | Mushaf editions, page/line/word layout maps, tajweed annotations, font asset references | `IMushafLayout` | public |
| 5 | **Tafsir** | Tafsir sources (tafsir, asbab al-nuzul, reflections: screen 09) and entries keyed by verse range | `ITafsirReader` | public |
| 6 | **Audio & Reciters** | Reciters, categories, recitation sets, audio file references, ayah timing segments, adhan sound catalogue | `IRecitationCatalog` | public |
| 7 | **Adhkar** | Categories, dhikr items with verified source and grading, repeat counts, virtues | — | public |
| 8 | **Prayer Times** | Calculation-method catalogue only (calculation runs **on device**) | — | public |
| 9 | **Bookmarks** | Registered users' synced verse bookmarks, saved shorts, collections/folders (screens 21, 25, 27) | `BookmarksImported` | registered (guest data is on-device) |
| 10 | **Reading Progress** | Registered users' synced reading position, reading sessions, khatmah plans, streak inputs (screens 01, 25, 27) | — | registered |
| 11 | **Shorts** | Short videos, metadata, media assets, verse links, reciter attribution, topics, **series** and editorial picks (18, 20: design-present, D-23), view counters | `IShortReader`, `ShortSubmitted`, `ShortPublished`, `ShortRemoved` | public read (published only), registered write |
| 12 | **Creators** | Creator profiles, follows + notify-on-publish, verification badge, strikes | `ICreatorReader` | public read, registered follow |
| 13 | **Moderation** | Review queue, moderation actions (append-only), reports (+ attachments), copyright claims, appeals | `ModerationDecisionMade` | registered (report/appeal), admin |
| 14 | **Notifications** | Device push tokens (registered), server notification inbox (screen 02), FCM topic mapping. Prayer and adhkar reminders are **local** (Notifee) and never pass through the server. | `INotificationSender` | registered; guests use FCM topics only |
| — | **Administration** | No module of its own. The admin API is a set of admin endpoints inside each module, protected by permission policies. Audit log lives in `audit` schema (BuildingBlocks). | | admin |
| — | **Tasmee' (future)** | **Reserved only:** schema name `tasmee`, contract namespace `Noor.Modules.Tasmee.Contracts`. Nothing created now. | | — |

Notes:
- **Qibla and Tasbeeh** are client-only features. They have no backend module. Qibla uses the device compass and GPS plus a great-circle bearing to the Kaaba. Tasbeeh counts are stored locally in v1 (cloud sync for them is an open decision, D-09).
- **Prayer times are computed on device** using the `adhan` library and the user's location and method. They must work offline and for guests. The backend only serves the method catalogue and region defaults.
- Quran, Mushaf, Tafsir, Audio and Adhkar are **reference content**. They are read-heavy and change rarely. They are served with long-lived ETags and CDN caching, and they are **bundled with the app** where licensing allows, so the core reading experience works offline.

## 4. Technology stack

### Backend
.NET 10 LTS · ASP.NET Core Web API (controllers or minimal-API endpoint groups per module; ADR-006) · EF Core 10 + SQL Server · ASP.NET Core Identity · JWT bearer · MediatR · FluentValidation · Serilog (structured, to console/Seq locally, to the cloud sink in production) · OpenTelemetry traces/metrics · Hangfire on SQL Server for background jobs (ADR-008) · API versioning (`Asp.Versioning`) · RFC 9457 ProblemDetails · built-in rate limiter · health checks.

### Mobile (`mobile/`)
React Native (New Architecture, Hermes), TypeScript strict, **bare workflow** · React Navigation (native stack + bottom tabs; 5 tabs per Stitch design: Home, Quran, Shorts, Adhkar, Profile) · TanStack Query (server state, cached on disk) · Zustand (UI/session state) · **op-sqlite** (local DB: Quran content, bookmarks, progress, sync queue) · **react-native-mmkv** (preferences, small key/value) · **react-native-keychain** (refresh token in Android Keystore) · react-native-track-player (recitation audio, background playback) · react-native-video (HLS Shorts playback) · @react-native-firebase/messaging + Notifee (push plus **locally scheduled** adhan alerts) · `adhan` (prayer calculation) · i18n with RTL-first layout · Hijri dates via the Umm al-Qura calendar on device · react-native-sensors/magnetometer (Qibla) · **Material Symbols** icon font generated from the design's icon set (UI_MAPPING §1) · design tokens transcribed 1:1 from `design/mobile/DESIGN.md` into `src/app/theme` · remote config feature flags (for example `tasmee.enabled=false`).

### Admin (`admin/`)
React + TypeScript (Vite) · React Router · TanStack Query · a component library chosen in Phase 1 (open decision D-10) · permission-aware routing and UI guards. These guards are a convenience only: the server is the authority.

### Infrastructure
SQL Server (managed) · S3-compatible or Azure Blob object storage with **four containers: `quarantine` (uploads, never served), `processed-private` (renditions awaiting review), `content-shorts` (published renditions, signed-URL access only), `content-public` (Quran packages, recitation audio, adhan)** · CDN in front of `content-public` (public) and `content-shorts` (token/signed URLs) — see SHORTS_MODERATION §3.4 · FCM · Worker host with ffmpeg/ffprobe and ClamAV · Secrets in a managed vault. The cloud provider is open decision D-01.

## 5. Cross-cutting concerns

| Concern | Approach |
|---|---|
| Correlation | `X-Correlation-Id` request header, propagated into Serilog scope and outbox messages |
| Errors | ProblemDetails with `type` URIs and stable `code` extension (for example `shorts.upload.size_exceeded`) |
| Validation | FluentValidation in the MediatR pipeline. Domain invariants also live in aggregates. |
| Idempotency | `Idempotency-Key` header on non-idempotent POSTs (upload sessions, sync import, reports) |
| Concurrency | `rowversion` on aggregates; `If-Match` ETags on admin updates |
| Time | All timestamps UTC `datetime2(3)`. Clients send ISO-8601. |
| IDs | `uniqueidentifier` generated as **UUID v7** (`Guid.CreateVersion7()`), so rows sort by time and clients can generate IDs offline. Reference content uses natural integer IDs (Surah 1–114, VerseId 1–6236). |
| Localization | Arabic primary, English secondary. Content tables carry language codes. |
| Audit | Every admin command writes `audit.AuditEntries` (actor, permission used, target, before/after summary, IP, correlation ID). |
| Rate limiting | Per-IP for anonymous endpoints, per-user for authenticated ones, plus stricter policies on auth, upload and report endpoints |
| Observability | OpenTelemetry → backend of choice; health endpoints `/health/live`, `/health/ready` |

## 6. Repository structure (target)

```
NOOR/   (= C:\Users\mousa\NoorProject)
├─ CLAUDE.md
├─ design/                                # approved Stitch exports — read-only source of truth
│  ├─ mobile/ (screens/01…43, assets/, fonts/, DESIGN.md)
│  └─ admin/  (screens/, assets/ — empty: no admin designs yet)
├─ docs/                                  # flat documentation set (see PROJECT_OVERVIEW.md)
│  ├─ PROJECT_OVERVIEW.md  REQUIREMENTS.md  IMPLEMENTATION_ROADMAP.md  DECISIONS.md
│  ├─ UI_MAPPING.md  ARCHITECTURE.md  AUTHENTICATION.md  SHORTS_MODERATION.md
│  └─ DATABASE_DESIGN.md  API_CONTRACTS.md  IMPLEMENTATION_STATUS.md  RISK_REGISTER.md
├─ backend/
│  ├─ Noor.sln
│  ├─ Directory.Build.props / Directory.Packages.props   # central package mgmt
│  ├─ src/
│  │  ├─ Hosts/
│  │  │  ├─ Noor.Api/                     # composition root, auth, versioning, module registration
│  │  │  └─ Noor.Worker/                  # Hangfire server, outbox dispatcher, media pipeline
│  │  ├─ BuildingBlocks/
│  │  │  ├─ Noor.SharedKernel/            # Entity, AggregateRoot, ValueObject, Result, DomainEvent
│  │  │  ├─ Noor.BuildingBlocks.Application/   # MediatR behaviours, ICurrentUser, paging
│  │  │  └─ Noor.BuildingBlocks.Infrastructure/ # outbox, audit, EF conventions, storage abstraction
│  │  └─ Modules/
│  │     ├─ Identity/   ├─ Users/   ├─ Quran/   ├─ Mushaf/   ├─ Tafsir/
│  │     ├─ Audio/      ├─ Adhkar/  ├─ PrayerTimes/ ├─ Bookmarks/ ├─ ReadingProgress/
│  │     ├─ Shorts/     ├─ Creators/ ├─ Moderation/ └─ Notifications/
│  │     #   each: Noor.Modules.<X>.Domain | .Application | .Infrastructure | .Contracts | .Endpoints
│  └─ tests/
│     ├─ Noor.ArchitectureTests/
│     ├─ Noor.Modules.<X>.UnitTests/
│     └─ Noor.IntegrationTests/           # Testcontainers SQL Server
├─ mobile/
│  ├─ android/                            # built & released
│  ├─ ios/                                # generated by RN init, kept compiling-clean, NOT built/released
│  └─ src/
│     ├─ app/          # providers, navigation, theme (Stitch tokens)
│     ├─ features/     # quran, mushaf, tafsir, audio, adhkar, prayer, qibla, tasbeeh,
│     │                # shorts, creators, bookmarks, progress, auth, profile, settings
│     ├─ data/         # op-sqlite schema & migrations, repositories, sync engine
│     ├─ api/          # generated OpenAPI client + TanStack Query hooks
│     └─ shared/       # ui kit, i18n, utils
├─ admin/
│  └─ src/ (app, features/{dashboard,moderation,reports,copyright,appeals,quran,tafsir,audio,adhkar,users,roles,audit}, api, shared)
├─ tools/
│  └─ content-import/   # versioned, checksummed import of Quran/Tafsir/Adhkar/timings (no hand-typed data)
└─ infra/
   └─ docker-compose.yml # SQL Server, Azurite or MinIO, ClamAV, Seq
```

The OpenAPI document generated from `Noor.Api` is the single source for the mobile and admin TypeScript clients (generated with `openapi-typescript` or `orval`).

## 7. Future AI Tasmee' boundary (reserved, not built)
- Approved designs for this feature already exist (screens 33–42). They are **not implemented** in Phases 1–6. Their entry points (screen 04 segment, the `تسميع` button on 06/43, the profile section on 27) are hidden by the remote flag `tasmee.enabled=false` (decision D-19).
- The future Tasmee' module will **consume** `VerseId`/`VerseKey` and **`WordKey = (VerseId, WordPosition)`** from `IQuranCatalog`/`IMushafLayout`. Screens 36–38 show word-level mistakes, so all three identifiers are frozen now.
- Repetition mode (39) needs no AI. It could ship earlier as a non-AI memorization aid if product approves (D-18).
- Memorization history will be keyed by `(UserId, VerseId)`. This is why Reading Progress already stores verse-level positions.
- ASR inference will be an **external adapter** behind `ITasmeeRecognizer` in the future module. No model, GPU or audio-upload infrastructure is provisioned before Phase 7.

## 8. Deployment topology (launch)
- One API service (2+ instances behind a load balancer, stateless).
- One Worker service (1–N instances; Hangfire handles distributed locking).
- Managed SQL Server, object storage, CDN, FCM.
- Environments: `local` (docker-compose), `dev`, `staging`, `production`.
