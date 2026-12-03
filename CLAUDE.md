# CLAUDE.md — NOOR (نُور)

NOOR is an Arabic-first Islamic mobile platform: Quran (Mushaf, Tafsir, Audio), Adhkar, Prayer Times, Qibla, Digital Tasbeeh, and moderated "Quran Shorts" from creators. A separate admin web app supports it.

**Current phase: Phases 2 (Quran) and 3 (Adhkar/Prayer) in progress; see `docs/IMPLEMENTATION_STATUS.md`.**

## Read first
1. `docs/PROJECT_OVERVIEW.md`: index, document ownership, first task
2. `docs/DECISIONS.md`: accepted ADRs and outstanding decisions (D-01…D-30)
3. `docs/UI_MAPPING.md`: every approved screen mapped to modules and APIs, plus the design gaps
4. Then the relevant supporting doc: `ARCHITECTURE.md`, `AUTHENTICATION.md`, `SHORTS_MODERATION.md`, `DATABASE_DESIGN.md`, `API_CONTRACTS.md`, `REQUIREMENTS.md`, `IMPLEMENTATION_ROADMAP.md`, `IMPLEMENTATION_STATUS.md`, `RISK_REGISTER.md`

## Repository layout
```
NOOR/
├── design/   approved Stitch exports, READ-ONLY (mobile/screens/01…43, DESIGN.md, assets, fonts; admin/ is empty)
├── docs/     flat documentation set
├── CLAUDE.md
└── (Phase 1+) backend/  mobile/  admin/  tools/content-import/  infra/
```

## Confirmed product decisions (FINAL — do not re-litigate)
| Area | Decision |
|---|---|
| Mobile | React Native + TypeScript, **bare workflow (no Expo)**. **Android first.** Keep code iOS-portable; spend no effort on iOS builds now. |
| Backend | ASP.NET Core Web API, **.NET 10 LTS**, Clean Architecture, **Modular Monolith** (no microservices), CQRS + MediatR, EF Core, SQL Server, ASP.NET Core Identity, JWT, FluentValidation, Serilog. |
| Mobile libs | React Navigation, TanStack Query, Zustand (+ op-sqlite, MMKV, Keychain per ADR-012). |
| Admin | **Separate React + TypeScript web app** → `/api/admin/v1`. Role- and permission-based. Roles: Super Admin, Content Moderator, Quran Content Manager, Audio Manager, User Manager. |
| Infra | SQL Server, object storage, CDN, Firebase Cloud Messaging, background media processing (Worker host, Hangfire). |
| Auth | **Guest Mode is first-class.** Guests have **no server identity**. Registration is optional. Essential Islamic features never require login. |
| Tasmee' | **Enabled by ADR-040 (2026-12-03, product owner).** Screens 33–42 are built without grading: hidden text with manual reveal, repetition, random test, self-review recording on the device, and **on-device verse reveal** by `tarteel-ai/whisper-base-ar-quran` behind a `RecitationRecognizer` interface. **No tajweed/pronunciation grading or mistake classification** until a validated engine exists (Phase 7). |
| Shorts | Registered users only may publish. Every upload goes through **validation, then pending moderation**. Only **approved/published** videos are public. Videos live in **object storage, never SQL Server**. Creators receive rejection reasons; reports, copyright claims and appeals are supported. |

**Guest can:** read Quran, listen, Tafsir, Adhkar, prayer times, Qibla, Tasbeeh, watch published Shorts, local bookmarks/progress/preferences.
**Registered adds:** cloud sync, cross-device progress, follow creators, publish Shorts, report, appeal, cloud preferences, future memorization history.

## Non-negotiable rules
1. **Never invent Quranic data.** Quran text, word data, Mushaf layouts, tajweed, Tafsir, translations, Adhkar and audio timings come only from licensed, verified sources through `tools/content-import` (checksummed, two-person approval). No endpoint edits Quran text. Sample text in the Stitch mockups is **not** data.
2. **Stable identifiers are frozen:** `VerseId` (1–6236, Hafs), `VerseKey` (`"s:a"`), `WordKey = (VerseId, WordPosition)`. Never renumber.
3. **Device identifiers are never credentials.** `InstallId` is for rate limiting and telemetry only.
4. **No unapproved video in public.** Enforce in two layers: the `PublishedShorts` query specification, and private storage with short-lived signed URLs.
5. **Do not change the approved Stitch designs.** Implement them faithfully. Do not invent UI for missing screens. Raise gaps (UI_MAPPING §5) and wait for an approved design. Distinguish designed features from suggested ones.
6. **Module boundaries:** one SQL schema per module; cross-module calls only through `Contracts` and outbox events; no cross-schema FKs; architecture tests enforce this.
7. **No microservices.** The Worker is a second host of the same codebase.
8. Features present in the designs but not confirmed (series, reactions, group khatmah, Warsh/Qalun, phone/Apple login, verse notes, etc.) need a decision in `DECISIONS.md` before they are built.

## Working conventions
- Update `docs/IMPLEMENTATION_STATUS.md` when a task starts, is blocked or completes.
- Any architectural change requires a new entry in `docs/DECISIONS.md`.
- API: versioned paths; RFC 9457 ProblemDetails with stable `code`; cursor paging; `Idempotency-Key` on non-idempotent creates.
- Mobile: RTL-first Arabic; theme tokens transcribed from `design/mobile/DESIGN.md`; Material Symbols icons; Quran text font per D-12.
- Only the owner of a document edits it directly (ownership table in `docs/PROJECT_OVERVIEW.md` §4).
