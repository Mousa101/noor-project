# Implementation Status — NOOR

Updated 2026-11-27 · Current phase: **Phase 3 groundwork (Phase 2 waits for Quran data import)**
Rule: update this file whenever a task starts, is blocked or completes.

## Phase summary
| Phase | Status | Notes |
|---|---|---|
| 0 Discovery & documentation | ✅ Done, approved 2026-11-26 | See below |
| 1 Foundations | ✅ Done 2026-11-27 | P1-T1 to P1-T5 done; exit criteria met, all four CI workflows green on GitHub |
| 2 Quran / Mushaf / Tafsir / Audio | ⏳ Not started | Blocked by D-02, D-12, D-13, D-15 |
| 3 Adhkar / Prayer / Qibla / Tasbeeh | 🔄 In progress | P3-T1 prayer engine, P3-T2 location onboarding and P3-T3 adhan notifications done. Screens still need D-15 (adhan audio), D-16 (adhkar) and picker designs (M14) |
| 4 Accounts & sync | ⏳ Not started | Needs designs M5–M10 |
| 5 Shorts & moderation | ⏳ Not started | Needs designs M1–M4 + admin moderation screens; D-01, D-03, D-05 |
| 6 Admin dashboard | ⏳ Not started | **No admin designs exist** |
| 7 AI Tasmee' | ⏸ Postponed | Designs 33–42 exist; no work, no infra |
| 8 Testing & release | ⏳ Not started | |

## Phase 0 log
| Date | Item | Result |
|---|---|---|
| 2026-11-26 | Project folder review | The folder was empty. No earlier docs or code existed. The documentation set was created from scratch. |
| 2026-11-26 | Design import | Full Stitch export (43 screens + DESIGN.md + logo) copied byte-identical to `design/mobile/`. Three earlier partial exports were found to be superseded. |
| 2026-11-26 | UI inspection | `docs/UI_MAPPING.md`: 43 screens mapped, 21 missing mobile screens, the full admin set missing, 6 navigation inconsistencies, 11 unclear interactions. |
| 2026-11-26 | Architecture & contracts | ARCHITECTURE, AUTHENTICATION, SHORTS_MODERATION, DATABASE_DESIGN, API_CONTRACTS, REQUIREMENTS, ROADMAP, RISK_REGISTER, DECISIONS written. CLAUDE.md updated. |

## Phase 1 log
| Task | Status | Result |
|---|---|---|
| P1-T1 Repository & backend foundation | ✅ Done (commit b9a350e) | Git repo; .NET 10 solution (2 hosts, 5 building blocks, Identity module template); MediatR pipeline (logging, validation); Result→ProblemDetails with `code`; correlation IDs; rate limiter; health checks; OpenAPI (`mobile`, `admin`); OpenTelemetry; per-module outbox + Hangfire dispatch; architecture tests; CI workflow; docker-compose. **33/33 tests pass.** Verified running against LocalDB (ready probe, Hangfire recurring job succeeds). |
| P1-T2 Identity module | ✅ Done | `identity` schema (migration `InitialIdentity`: users, 5 seeded roles, 20 permissions, 38 grants, refresh tokens, outbox). Mobile `/api/v1/auth`: register, login (lockout 5/15 min, no email enumeration), Google, refresh rotation with reuse detection, logout, logout-all. Admin `/api/admin/v1/auth`: password → TOTP setup/verify (mandatory), cookie refresh + CSRF header, logout, me. `UserRegistered` via outbox, dispatched by the Worker. **60/60 tests pass** (unit, architecture incl. Worker composition, integration on a throwaway DB per run). Verified live on LocalDB. |
| P1-T2 follow-ups | ⏳ | Not built yet: breached-password check (D-06, external k-anonymity call, needs approval), admin recovery codes, TOTP replay protection, email confirmation and password reset (Phase 4, ID-3), suspension rules (Phase 6). Google sign-in needs `Identity:Google:ClientIds`. Production needs `Identity:Jwt:SigningKeyPem` from a secret store. |
| P1-T3 Mobile shell | ✅ Done, device-verified | RN 0.88.1 bare Android app (`app.noor.mobile`, forced RTL, Arabic name and emblem launcher icon). DESIGN.md tokens; bundled fonts + 204-icon Material Symbols subsets. Screens 28 (splash, verse slots empty until D-02), 29 (welcome, 3 steps), 31 (sign-in/register/guest, wired to the API); canonical 5-tab bar; development placeholders for later-phase tabs. Session: in-memory access token, Keychain refresh token ("remember me"), single-flight refresh, guest fallback. OpenAPI-generated types. **19/19 Jest tests, lint and types clean; debug APK builds (arm64).** Verified on a physical Android 16 phone (Xiaomi, arm64, dark mode): launch, splash, welcome, RTL, fonts and icons, registration (`201`), session in Keychain, sign-out (`204`, server session revoked). Device fixes: native window background (no grey flash), dark-mode contrast of welcome icons and dots, Amiri wordmark clipping (line box 2×). |
| P1-T4 Admin shell | ✅ Done, browser-verified | Vite + React 19 + Ant Design 6 (RTL, Arabic). Two-step sign-in (password → authenticator enrolment with QR / code verify), in-memory access token, HttpOnly cookie refresh with CSRF header, single-flight refresh, permission-filtered navigation (12 sections; Phase 5–6 sections open a "pending design" page), dashboard showing roles and permissions. **11/11 Vitest tests** (incl. permission catalogue = backend `Permissions.cs`), oxlint and `tsc -b` clean, production build OK. Verified in Chrome against the real API: bootstrap Super Admin, TOTP enrolment, reload-restore via cookie, sign-out revokes the session. No admin designs exist yet (UI_MAPPING §5.1). |
| P1-T5 Content-import skeleton | ✅ Done | `tools/content-import`: standalone .NET 10 solution. Package format v1 (`FORMAT.md`, ADR-025): `manifest.json` + `data/`, per-file SHA-256 and size, package SHA-256 = SHA-256 of the manifest bytes. Dependency-free validator library (strict manifest schema, path safety, no links or unlisted files, strict UTF-8 without BOM, stable rule codes PKG001–PKG012/QRN001–QRN011, fail-closed for kinds without rules) and `noor-content` CLI (`seal`, `validate [--json]`, `inspect`; exit 0/1/2). `QuranText` rules: 114 surahs, ayah counts sum to 6236, VerseId 1–6236 in order, verse keys consistent with the surah table, text checks without normalisation; no Quranic data in the validator. **87/87 tests pass** on synthetic placeholder fixtures; warnings-as-errors build clean; CLI smoke-tested. CI workflow `content-import.yml`. **No Quran data committed** (D-02); `tools/content-import/packages/` is git-ignored. Not covered by an automated test: symbolic-link rejection (creating links on Windows needs extra privileges). |
| Phase 1 exit check | ✅ Done 2026-11-27 | Repo pushed; first GitHub CI runs found two problems, both fixed: `mobile/android/gradlew` lacked the executable bit, and the Super Admin bootstrap integration test depended on test order. backend, mobile, admin and content-import workflows all green. All workflows also accept manual runs (`workflow_dispatch`). P1-T5 debug build installed on the physical phone. |

## Phase 3 log
| Task | Status | Result |
|---|---|---|
| P3-T1 Prayer engine | ✅ Done | `mobile/src/features/prayer/engine` (pure TS, no UI): prayer times per date and range, next prayer (sunrise skipped, after Isha → tomorrow's Fajr), countdown, per-time manual adjustments (±60 min), Umm al-Qura Ramadan Isha rule, high-latitude and polar handling, time-zone-aware "today" for a manually chosen city; Hijri date (Umm al-Qura via ICU, ±2-day offset) and Arabic formatting; Qibla bearing, distance to the Kaaba, signed turn for the compass. `usePrayerSettings` store (MMKV). ADR-028. **42 new tests (61 mobile total)**, lint and types clean, Metro bundles the engine for Android. Open: (1) compare against **official timetables for ≥ 10 cities** (ROADMAP Phase 3 exit), which needs sourced reference tables; (2) per-country default method; (3) Ramadan imsak offset (screen 03 imsakiya tab) is a product decision. |
| P3-T2 Location (screen 32) | ✅ Done | Screen 32 implemented from the approved design, shown once after the welcome flow (also to existing installs). GPS button: approximate, foreground-only permission requested by NOOR, one fix, named by the nearest city on the device; the design's own success ("تم تحديد الموقع بنجاح ✓") and failure ("يرجى السماح بالوصول من الإعدادات", opens app settings when blocked) states. The four designed popular cities set a manual location with its own time zone. "سأقوم بضبط ذلك لاحقاً" skips. Qibla degrees appear only once a location exists (the mockup's 241° is sample text). "تحديد المدينة يدوياً" opens a plain **pending-design** page: the picker has no approved design (**M14**). Offline GeoNames city table (ADR-029, `tools/geodata`). 16 new tests (77 mobile total), lint and types clean. Open: (1) **M14 city picker design**; (2) screen 30 (step 2 of 2) not built yet, so step 1 currently leads straight to Main; (3) GeoNames attribution must be shown on the about/licences page (screen 26, not built). Country labels decided: Palestine is named (ADR-030). Success state now held 2.5 s so the revealed Qibla direction can be read (device feedback). |
| P3-T3 Adhan notifications (screen 30) | 🔄 Built, device check pending | Screen 30 from the approved design (step 2 of 2; the design's "جاري ضبط التنبيهات..." and "تم تفعيل أوقات الطاعات" states; four toggles, all on). Enabling asks for notification permission and, when Android has not allowed exact alarms, opens "Alarms & reminders". Notifee schedules the next 14 days of adhan alarms (exact when allowed), rescheduled on start/foreground/changes and topped up on each delivered adhan (ADR-031). Notification text from screen 02: "حان الآن وقت أذان الظهر" / "حسب توقيت عمّان (١٢:٢٥ م)". Default sound until a licensed adhan recording exists (D-15). `__DEV__`-only `global.__noorTestAdhan(seconds)` for on-device delivery checks. 17 new tests (94 mobile total). Open: (1) adhan audio (D-15); (2) the three other toggles have no feature yet (adhkar D-16, wird Phase 2, sunan); (3) per-prayer alert modes and pre-adhan/iqama alerts on screen 03 come with that screen; (4) a monochrome status-bar icon; (5) Xiaomi/HyperOS battery restrictions ("Autostart", battery saver) can still delay alarms: guidance for users is needed (R-06). |

## Code inventory
| Area | State |
|---|---|
| backend/ | P1-T1 foundation (see backend/README.md) |
| mobile/ | P1-T3 shell (see mobile/README.md) |
| admin/ | P1-T4 shell (see admin/README.md) |
| tools/content-import | P1-T5 skeleton (see tools/content-import/README.md); rules for QuranText only |
| infra/ | docker-compose (optional; LocalDB is the default) |
| Git repository | `main`, pushed to GitHub `Mousa101/noor-project` (private) |
| CI | `.github/workflows/backend.yml` (build, test, vulnerable-package gate), `.github/workflows/mobile.yml` (lint, types, tests, Android build), `.github/workflows/admin.yml` (lint, types, tests, build), `.github/workflows/content-import.yml` (build, test, vulnerable-package gate) |
