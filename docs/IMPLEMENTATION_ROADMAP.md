# Implementation Roadmap — NOOR

Owner: CTO · Updated 2026-11-26 · Durations are indicative for a small team (2 backend, 2 mobile, 1 web, 1 QA/DevOps shared) and are re-estimated at each phase gate.

Every phase ends with a **gate**: demo, docs updated (`IMPLEMENTATION_STATUS.md`), open decisions for the next phase resolved, and no open Sev-1/Sev-2 bugs.

## Phase 0: Discovery & documentation ✅ (awaiting approval)
- Design import and inspection → `design/`, `UI_MAPPING.md`
- Architecture, auth, moderation, database, API, requirements, risks and decisions documents
- **Exit:** user approves the documents and the first Phase 1 task.

## Phase 1: Foundations (backend, mobile, auth, admin shell) ~4–5 weeks
| Track | Deliverables |
|---|---|
| Repo & CI | Monorepo layout; `.editorconfig`; CI (build, test, lint) per app; branch protection; secret scanning |
| Backend | .NET 10 solution: Api + Worker hosts, BuildingBlocks (MediatR pipeline, validation, ProblemDetails, outbox, audit, Serilog, OpenTelemetry), **architecture tests**, module template, docker-compose (SQL Server, MinIO/Azurite, Seq) |
| Identity | Identity module: register, login, Google, refresh rotation, logout, security stamp, roles and permissions seed, admin login + TOTP MFA, rate limits |
| Mobile | RN bare app (Android), TypeScript strict, navigation shell with canonical 5 tabs, theme from DESIGN.md tokens, fonts, Material Symbols icon font, i18n RTL, op-sqlite + MMKV + Keychain wiring, generated API client, feature flags, splash (28), onboarding shell (29), auth screen (31) wired to the API, guest mode default |
| Admin | React + TS app: login + MFA, layout, permission-guarded routing, generated API client. Components per D-10. |
| Content tooling | `tools/content-import` skeleton: package format, SHA-256 manifest, validation rules (counts 114/6236, checksum, schema). **No Quran data is committed until D-02 is resolved.** |
- **Exit:** a guest can launch the app and navigate the empty tabs; a user can register and log in; an admin can log in with MFA; CI is green.

## Phase 2: Quran, Mushaf, Tafsir, Audio ~6–8 weeks
- **Prerequisites:** D-02 (text source), D-12 (font), D-13 (tafsir licences), D-15 (audio licences) resolved.
- Import verified packages (Quran text, words, Mushaf layout, tajweed, tafsir sources, ayah timings) through the two-person approval flow (CLI first).
- Backend: Quran, Mushaf, Tafsir, Audio modules plus content-package endpoints.
- Mobile: screens 04, 06, 43, 05, 09, 07, 08, 25; mini-player; local bookmarks, progress and khatmah; verse of the day (01 partial); Go-to/bookmarks/font sheets (after M11/M12 design).
- **Exit:** full offline Mushaf reading and recitation with follow-along for at least 3 licensed reciters.

## Phase 3: Adhkar, Prayer, Qibla, Tasbeeh ~4–5 weeks
- **Prerequisites:** D-14 (cities), D-16 (adhkar dataset), D-15 (adhan audio).
- Mobile: screens 10–15, 03, 23, 24, 32, 30, 02 (local items), Home (01) completed.
- Local scheduling (Notifee, exact-alarm handling), on-device prayer calculation tested against reference timetables for at least 10 cities, Hijri calendar.
- **Exit:** a guest gets correct adhan alerts offline across reboots and time-zone/DST changes.

## Phase 4: Registered accounts & cloud sync ~4 weeks
- Bookmarks and Reading Progress modules (server), sync endpoints, guest migration, conflict rules, preferences sync.
- Mobile: migration sheet (M7), sign-in prompt (M6), forgot password (M8), edit profile (M9), delete account (M10), profile tab (27) and guest variant (M5), settings sync card (26).
- Device registration for FCM.
- **Exit:** the same bookmarks and progress on two devices, and a migration test matrix passes (empty/non-empty account × empty/non-empty guest data × offline mid-import).

## Phase 5: Shorts, creators, uploading, moderation ~8–10 weeks
- **Prerequisites:** D-01 (storage/CDN), D-03 (limits), D-05 (scanner), D-17, D-23 resolved; designs for M1–M4 and minimal admin moderation screens approved.
- Backend: Shorts, Creators, Moderation, Notifications modules; pre-signed uploads; Worker media pipeline (sandboxed ffmpeg, scanning, HLS); signed playback; reports, claims, appeals; strikes.
- Mobile: screens 17, 16, 18, 19, 20, 21, 22 plus M1–M3; Following feed; server inbox (02).
- Admin: **minimum moderation console** (queue, review, approve/reject/remove, reports, appeals). A creator cannot go live without it.
- **Exit:** end-to-end upload → review → publish works on staging, and a penetration test of the upload and playback paths passes.

## Phase 6: Complete administration dashboard ~5–6 weeks
- **Prerequisite:** admin designs approved (UI_MAPPING §5.1).
- Content package UI (import/diff/approve/activate/rollback), tafsir, adhkar, daily inspiration, reciters and recitations, adhan sounds, series and picks, creators verification, users, roles, audit log, settings, dashboard metrics.
- **Exit:** every operational task can be done without database access.

## Phase 7: AI Tasmee' (future, separate approval)
- Not started without a new decision. Scope uses the existing designs 33–42.
- Prerequisites: ASR model evaluation for Quranic recitation, privacy decision on voice recordings, infrastructure cost model, scholarly review of error feedback.
- Integrates via `VerseId`/`WordKey` and the reserved `tasmee` schema.

## Phase 8: Testing, deployment, release ~4 weeks (with hardening done continuously from Phase 2)
- Full regression, performance (NFR-5), accessibility, security review (ASVS L2), content accuracy review by qualified reviewers, Play pre-launch report, data-safety form, closed testing → open testing → production rollout (staged 5% → 100%).
- Runbooks, backups and restore drill, monitoring alerts, moderation staffing plan.

## Dependency view
```
P0 ─► P1 ─► P2 ─► P3 ─► P4 ─► P5 ─► P6 ─► P8
              ╲________________________╱     P7 (independent, future)
P2 and P3 can overlap partially (different mobile engineers). P6 admin work can start in P5 once designs exist.
```
