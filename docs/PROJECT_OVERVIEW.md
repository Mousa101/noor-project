# NOOR (نُور) — Project Overview

Updated 2026-11-26 · Phase 0 complete, **awaiting approval before any implementation**

## 1. What NOOR is
NOOR is an Arabic-first, ad-free Islamic mobile app built on a calm, dignified design ("Noor Spiritual Serenity"):
- **Quran:** Mushaf with tajweed, Tafsir, recitations with follow-along.
- **Daily worship:** Adhkar, Hisn al-Muslim, prayer times with adhan, Qibla, digital Tasbeeh, khatmah tracking.
- **Quran Shorts:** short verse-anchored videos from creators. Every video is reviewed by moderators before anyone can see it.

The essentials work for **guests, offline, without an account**. Registration adds cloud sync, following creators and publishing.

## 2. Confirmed product decisions
See `DECISIONS.md` §A (ADR-001 … ADR-014). In short:
- Android first with React Native bare (TypeScript). The code stays iOS-portable.
- .NET 10 modular monolith with Clean Architecture, CQRS/MediatR, EF Core + SQL Server, Identity + JWT.
- A separate React admin app with 5 roles and permission-based authorization.
- Guest mode is first-class. Registration is optional, with a guest-to-account migration.
- Shorts require registration to publish and pass mandatory moderation. Video lives in object storage, never in SQL.
- AI Tasmee' is postponed to Phase 7. Its designs exist but are hidden.

## 3. Repository layout
```
NOOR/
├── design/          approved Stitch exports (read-only): mobile/ (43 screens, DESIGN.md, assets, fonts), admin/ (empty)
├── docs/            this documentation
├── CLAUDE.md        working rules for AI agents and developers
└── (Phase 1+) backend/  mobile/  admin/  tools/content-import/  infra/
```

## 4. Document map and ownership
Only the owner role edits a document directly. Others propose changes through a `DECISIONS.md` entry.

| Document | Purpose | Owner |
|---|---|---|
| `PROJECT_OVERVIEW.md` | This index, scope summary, first task | CTO |
| `REQUIREMENTS.md` | Functional/non-functional requirements, feature breakdown, access matrix summary | Product owner |
| `IMPLEMENTATION_ROADMAP.md` | Phases 0–8, gates, prerequisites | CTO |
| `IMPLEMENTATION_STATUS.md` | Live progress log | Delivery lead (append on every task) |
| `DECISIONS.md` | Accepted ADRs + outstanding decisions D-01…D-30 | Principal Architect |
| `UI_MAPPING.md` | Screen → module/role/components/backend/API/data; design gaps | Product + Architect |
| `ARCHITECTURE.md` | System context, modules, stack, repo structure, Tasmee' boundary | Principal Architect |
| `AUTHENTICATION.md` | Guest mode, tokens, migration, sync, conflict rules, admin RBAC | Identity & Security lead |
| `SHORTS_MODERATION.md` | Upload pipeline, state machine, reviews, reports, copyright, appeals | Shorts & Moderation lead |
| `DATABASE_DESIGN.md` | Schemas, tables, identifiers, indexes, local DB | Data architect |
| `API_CONTRACTS.md` | Mobile and admin endpoints, conventions, events | Backend lead |
| `RISK_REGISTER.md` | Technical risks and mitigations | CTO |
| `../design/README.md` | Design provenance and limitations | Design lead |

When documents disagree, the order of precedence is: DECISIONS (latest accepted) → CLAUDE.md → ARCHITECTURE/AUTHENTICATION/SHORTS_MODERATION → DATABASE/API → REQUIREMENTS/ROADMAP.

## 5. Key open items before implementation
1. **Approval** of this documentation set.
2. **Design requests:**
   - The whole admin dashboard.
   - The mobile upload / my submissions / appeals / copyright flows (M1–M4).
   - Guest variants and the migration sheet (M5–M7).
   - The other missing screens in UI_MAPPING §5.2.
3. **Licensing** of Quran text, font, tafsir, adhkar, recitations and adhan audio (D-02, D-12, D-13, D-15, D-16). This blocks Phases 2–3.
4. **Phase 1 decisions:** D-06 (admin MFA), D-10 (admin component library), D-20 (sign-in methods), D-21 (canonical navigation), D-30 (Arabic titles).

## 6. Recommended first implementation task (after approval)
**P1-T1 — Repository & backend foundation skeleton**
- `git init`, plus `.gitignore` and `.editorconfig`, with `design/` and `docs/` committed as the baseline.
- `backend/` .NET 10 solution with:
  - The `Noor.Api` and `Noor.Worker` hosts.
  - BuildingBlocks: MediatR pipeline with logging, validation and transaction behaviours; ProblemDetails; Serilog; OpenTelemetry; health checks; outbox table.
  - One empty module template (`Identity`) with Domain/Application/Infrastructure/Contracts/Endpoints projects.
  - **Architecture tests** that enforce module boundaries.
  - `infra/docker-compose.yml` (SQL Server, MinIO, Seq).
  - CI pipeline (build + test).
- No business features, no Quran data, no AI.

Why this first: every later phase depends on the module template, the pipeline behaviours and the boundary tests. It needs none of the open licensing or design decisions, and it makes the architecture checkable early. The **Identity module** (register/login/refresh, admin MFA) follows as P1-T2, and the **mobile shell** (P1-T3) and **admin shell** (P1-T4) can start in parallel.
