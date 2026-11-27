# Decisions — NOOR

Owner: Principal Architect (append-only; superseded entries are marked, never deleted) · Updated 2026-11-26

## A. Accepted decisions

| ID | Date | Decision | Rationale |
|---|---|---|---|
| ADR-001 | 2026-11-26 | **Android first**, React Native + TypeScript, **bare workflow (no Expo)**; iOS-portable code, no iOS builds now | Confirmed product decision |
| ADR-002 | 2026-11-26 | Backend: ASP.NET Core Web API on **.NET 10 LTS**, Clean Architecture, **Modular Monolith**, CQRS + MediatR, EF Core, SQL Server, Identity, JWT, FluentValidation, Serilog | Confirmed product decision |
| ADR-003 | 2026-11-26 | **Separate React + TS admin app** on `/api/admin/v1`, role and permission authorization; 5 initial roles | Confirmed product decision |
| ADR-004 | 2026-11-26 | **Guest mode with no server identity**; optional registration; idempotent guest → account migration; device IDs never credentials | Confirmed decision; no anonymous server accounts, which removes orphaned data and keeps guest data on the device |
| ADR-005 | 2026-11-26 | **Shorts: registered-only publishing, mandatory pre-publication moderation, object storage + signed URLs, two-layer public filter** | Confirmed decision + defence in depth |
| ADR-006 | 2026-11-26 | Endpoints are organised per module in an `Endpoints` project (minimal-API endpoint groups), MediatR handlers behind them | Keeps modules self-contained. Controllers remain acceptable if the team prefers; decide in Phase 1 without changing contracts. |
| ADR-007 | 2026-11-26 | Schema per module, no cross-schema FKs, communication through Contracts + outbox events | Modular boundaries that can be enforced by tests |
| ADR-008 | 2026-11-26 | **Hangfire on SQL Server** in a separate Worker host for background jobs; no message broker at launch | No new infrastructure; enough for media and notification volume at launch |
| ADR-009 | 2026-11-26 | **AI Tasmee' postponed to Phase 7.** No AI code or infrastructure. `VerseId`, `VerseKey` and `WordKey` are frozen. | Confirmed decision; designs 33–42 show word-level needs |
| ADR-010 | 2026-11-26 | **Quran text immutable at runtime.** Changes only via checksummed, two-person-approved content packages. | "Do not invent Quranic data"; risk R-01/R-02 |
| ADR-011 | 2026-11-26 | Prayer times, Qibla, Hijri date, Tasbeeh and reminders are computed or scheduled **on device** | Offline, privacy (the design promises local location processing), guest support |
| ADR-012 | 2026-11-26 | Local-first mobile data: op-sqlite (content + user data + sync outbox), MMKV (prefs), Keychain (tokens) | Offline, fast, sync-friendly |
| ADR-013 | 2026-11-26 | Approved Stitch export (43 screens) in `design/` is the visual source of truth, kept byte-identical; gaps go through design, not code | User instruction |
| ADR-014 | 2026-11-26 | Documentation structure: flat `docs/` (PROJECT_OVERVIEW, REQUIREMENTS, IMPLEMENTATION_ROADMAP, DECISIONS, UI_MAPPING, plus supporting docs) | User instruction |
| ADR-015 | 2026-11-26 | **MediatR pinned to 12.5.0** (last Apache-2.0 release). Assertions use **Shouldly**, not FluentAssertions. AutoMapper is not used (manual mapping). | v13+ MediatR and v8+ FluentAssertions are commercially licensed. Closes R-10. If the pin ever blocks us, the fallback is a thin in-house mediator behind the same `ICommand`/`IQuery` interfaces. |
| ADR-016 | 2026-11-26 | Module **Application layers do not reference EF Core.** Command handlers use repositories/unit-of-work abstractions. Query handlers that need EF live in the module's **Infrastructure** project. Enforced by architecture tests. | Refines ARCHITECTURE §2 ("queries may read the DbContext") so that the Clean Architecture rule stays mechanically checkable |
| ADR-017 | 2026-11-26 | Every module has 5 projects (`Domain`, `Application`, `Infrastructure`, `Contracts`, `Endpoints`). Both hosts list modules in a `ModuleCatalog`, and an architecture test keeps the two lists equal. Integration events use one outbox table per module schema, dispatched by a Hangfire recurring job every 15 s, at-least-once. | Implemented in P1-T1 |
| ADR-018 | 2026-11-26 | Phase 1 defaults accepted, as recommended: **D-06** admin TOTP MFA mandatory; **D-20** v1 sign-in = email + Google; **D-21** canonical 5-tab bar (Home/Quran/Shorts/Adhkar/Profile), Shorts tab opens the library (20) | User instruction "start with phase one" proceeds on the documented recommendations. Each can be revisited with a new entry. |
| ADR-020 | 2026-11-26 | **Identity implementation (P1-T2):** ES256 JWTs (key from a secret store outside Dev/Testing); two bearer schemes `Mobile`/`Admin` with audiences `noor-mobile`/`noor-admin`; opaque rotating refresh tokens stored as SHA-256 with family-wide reuse revocation; admin refresh token in an HttpOnly, Secure, SameSite=Strict cookie scoped to `/api/admin/v1/auth`, plus a required `X-Noor-Admin` header against CSRF; admin sign-in = password → MFA token (5 min) → TOTP (ASP.NET Identity authenticator); **every role change rotates the security stamp** (`NoorUserManager`), and admin tokens are stamp-checked per request; first Super Admin via `Identity:Bootstrap:SuperAdminEmail` (an already-registered account, no password in config); Google accounts link to an existing email only when Google verified it, and an unconfirmed local password is dropped (account pre-hijacking defence). | AUTHENTICATION §3–7 |
| ADR-021 | 2026-11-26 | Module services are split: `IModule.AddServices` is host-neutral (both hosts); `IEndpointModule.AddEndpointServices` holds HTTP-only registrations (API only). A test builds the Worker container with `ValidateOnBuild`. | The Worker crashed when auth policies were registered in the shared part |
| ADR-022 | 2026-11-26 | **Mobile shell (P1-T3):** React Native **0.88.1**, New Architecture + Hermes, package `app.noor.mobile`, RTL forced natively at startup. Fonts bundled from Google Fonts / rsms Inter (OFL) with licences. Material Symbols is shipped as two **static subsets** (outlined and filled, wght 400, opsz 24) generated from the icons used in the 43 approved screens (~33 KB each instead of 10.7 MB). API types are generated from the backend OpenAPI document (`openapi-typescript` run via `npx`, because its TS 5 peer conflicts with the app's TS 6). Refresh is single-flight; the refresh token is in the Keychain only with "remember me". Feature flags hide Tasmee', Google, Apple and password reset. | ADR-001, ADR-012, D-19, D-20 |
| ADR-023 | 2026-11-26 | Where an approved design shows content NOOR may not invent or does not have yet, the element's **slot is kept and left empty** (screen 28 basmala/verse until the verified Quran package exists) or uses the design's own surface (screen 29 hero photo, a Stitch placeholder). Tabs whose designs belong to later phases show a plain, clearly-labelled development placeholder. | CLAUDE.md rules 1 and 5 |
| ADR-024 | 2026-11-27 | **D-10 decided: Ant Design 6** for the admin app (built-in RTL and Arabic locale, data tables, forms, QR code). Admin shell (P1-T4): Vite + React 19 + TS, React Router, TanStack Query, openapi-fetch with types generated from `/openapi/admin.json`; same-origin deployment required by the SameSite=Strict refresh cookie; permission list kept in sync with the backend by a test. | ADR-003, ADR-020 |
| ADR-025 | 2026-11-27 | **Content package format v1** (`tools/content-import/FORMAT.md`): a directory with `manifest.json` + `data/`; every file listed with SHA-256 and size; the **package SHA-256 is the SHA-256 of the manifest bytes** (`ContentPackages.Sha256`). Strict UTF-8 without BOM, no text normalisation, no unlisted files or links. Validation is **fail-closed**: kinds without reviewed rules are rejected. `QuranText` rules check only the frozen totals (114/6236) and internal consistency; the validator contains no Quranic data. The validator is a dependency-free .NET library the backend will reuse server-side; the CLI seals and validates but never approves or activates. | ADR-010, R-01, R-02 |
| ADR-026 | 2026-11-27 | **D-02 decided: Tanzil Uthmani (Hafs)** is the source of the Quran text. Used unmodified, with the attribution its licence requires, and imported only as a `QuranText` content package (ADR-025). Tanzil publishes its terms openly (verbatim copies allowed, no changes, attribution and a link to tanzil.net), so no permission request is needed: the terms are copied from the downloaded file into the package manifest and `ContentSources`, and the app shows the attribution. Word segmentation needs a separate licensed source (still open). | D-02, ADR-010, R-01 |
| ADR-027 | 2026-11-27 | **D-12 decided: KFGQPC Uthmanic Hafs font** for the Mushaf page view (page-accurate Madani layout) and **Amiri** where the designs use running text. The visual design does not change. The font's published terms of use are reviewed and recorded before it is bundled. | D-12, CLAUDE.md rule 5 |
| ADR-028 | 2026-11-27 | **Prayer engine (P3-T1):** on-device calculation with the MIT-licensed `adhan` library (12 methods, Shafi/Hanafi Asr, high-latitude rules with `recommended` as default, polar-circle resolution "nearest latitude"). Umm al-Qura Isha gets +30 min in Ramadan (90 → 120, the official rule the library leaves to callers). Hijri dates use the platform ICU Umm al-Qura calendar (`Intl`, verified identical on Hermes/Android 16 and Node), with a user offset of ±2 days for local moon sighting; no calendar table is bundled. Default method `MuslimWorldLeague` is a placeholder until a per-country default and the picker design (M14) exist. | D-14, UI_MAPPING 01/03/23 |
| ADR-019 | 2026-11-26 | Local development uses **SQL Server LocalDB** on Windows. `infra/docker-compose.yml` (SQL Server, MinIO, Seq) is optional. Tests run on Microsoft.Testing.Platform (`global.json`). | Docker is not available on the primary dev machine. .NET 10 `dotnet test` requires MTP for xunit v3. |

## B. Outstanding decisions (need an answer before the phase shown)

| ID | Question | Recommendation | Needed by |
|---|---|---|---|
| D-01 | Cloud provider for SQL, object storage, CDN, hosting | Azure (SQL Database + Blob + Front Door), which fits .NET best. Alternative: S3-compatible storage + Cloudflare R2/CDN for lower egress. | Phase 1 (dev env), Phase 5 (storage) |
| D-02 | ~~Quran text and word data source~~ **Decided → ADR-026 (Tanzil Uthmani)**; a word-segmentation source is still open | — | Phase 2 |
| D-03 | Video limits | MP4/MOV; H.264/HEVC + AAC; ≤ 200 MB; 5–180 s; ≤ 1080×1920; HLS 360/540/720 | Phase 5 |
| D-04 | Report auto-restrict threshold and moderation SLA | 5 distinct reporters (account ≥ 7 days); 24 h SLA | Phase 5 |
| D-05 | Malware scanner and duplicate detection | ClamAV container (or provider-native scanning); perceptual hash + audio fingerprint as signals only | Phase 5 |
| D-06 | Admin MFA mandatory? Breached-password check? | Yes MFA (TOTP); breached-password check yes (k-anonymity API) | Phase 1 |
| D-07 | On sign-out, restore the pre-login guest data? | No. Sign-out leaves an empty guest scope. | Phase 4 |
| D-08 | Retention for removed/rejected media | Rejected 30 days; removed 90 days or legal hold | Phase 5 |
| D-09 | Sync Tasbeeh and daily adhkar progress? | Not in v1 (local only) | Phase 4 |
| D-10 | ~~Admin UI component library~~ **Decided → ADR-024 (Ant Design)** | — | — |
| D-11 | Which admin role manages Adhkar content? | Quran Content Manager (rename the role "Religious Content Manager" in the UI?) | Phase 6 |
| D-12 | ~~Quran font~~ **Decided → ADR-027 (KFGQPC for the Mushaf page, Amiri for running text)** | — | Phase 2 |
| D-13 | Tafsir sources and licences (Muyassar, Saʿdi, Ibn Kathir, Qurtubi, Adwaʾ al-Bayan), word meanings, asbab al-nuzul, "reflections" | Launch with the sources whose licence is confirmed. Reflections only from a named, licensed source. | Phase 2 |
| D-14 | Offline city dataset for manual location | GeoNames cities15000 (CC-BY) bundled | Phase 3 |
| D-15 | Recitation, timing and adhan audio licensing | Use sources with explicit redistribution rights; record them in `ContentSources` | Phase 2 |
| D-16 | Adhkar / Hisn al-Muslim dataset and licence | Obtain distribution permission; every item carries source and grading | Phase 3 |
| D-17 | Can guests report? Copyright claims from non-users? | Reports: registered only. Copyright: registered in-app + public web form with email verification. | Phase 5 |
| D-18 | Ship non-AI repetition mode (screen 39) early? | Optional, after Phase 3, if the design owner agrees to show it without the AI screens | Phase 3+ |
| D-19 | Hide Tasmee' entry points (04 segment, 06/43 button, 27 section) behind a flag in v1? | Yes, flag `tasmee.enabled=false` (hides a postponed feature without redesigning) | Phase 2 |
| D-20 | Sign-in methods | v1: email + Google. Apple when iOS ships; phone OTP later (SMS cost/abuse). Hide the unsupported buttons on 31. | Phase 1 |
| D-21 | Canonical bottom bar and Shorts tab entry screen | Home/Quran/Shorts/Adhkar/Profile per DESIGN.md; the Shorts tab opens 20 (library), the feed 17 is full-screen | Phase 1 |
| D-22 | Riwayat beyond Hafs | v1 Hafs only; Warsh/Qalun later with a verse-mapping table | Phase 2 |
| D-23 | Series / editorial picks in scope? | Yes for Phase 5 (editorial first), since they are designed | Phase 5 |
| D-24 | Play Integrity as an abuse signal | Yes, as a signal only (never auth) | Phase 5 |
| D-25 | Can suspended users appeal a suspension in-app? | Via support email in v1 | Phase 6 |
| D-26 | Public reactions and counters on shorts | View counts only in v1 | Phase 5 |
| D-27 | Verse notes, creator "awrad", group khatmah, custom series request, export favourites | Out of v1 scope; hide affordances | Phase 2–5 |
| D-28 | Creator verification criteria and repeat-infringer policy | Verification by Content Moderator on documented credentials; 3 strikes in 12 months means uploads are suspended | Phase 5 |
| D-29 | Verse-sync highlighting in shorts (16) | Postpone; static verse block | Phase 5 |
| D-30 | Arabic copy for screens whose titles in the export are English placeholders | Design owner supplies the string list | Phase 1 |
