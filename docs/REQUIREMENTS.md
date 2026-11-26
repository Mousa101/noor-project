# Requirements & Feature Breakdown — NOOR

Owner: Product owner · Updated 2026-11-26
Legend: ✅ designed (screen #) · 💡 needs design (UI_MAPPING §5.2 ID) · ⏸ designed, postponed · ❓ design-present, **awaiting product confirmation** (§3)
Access: G = guest, R = registered.

## 1. Functional requirements by module

### 1.1 App shell & onboarding (Phase 1)
| ID | Requirement | Access | Design | Phase |
|---|---|---|---|---|
| APP-1 | Splash with bundled-content readiness check | G,R | ✅ 28 | 1 |
| APP-2 | Onboarding: welcome → location → notifications, skippable, "explore as guest" | G | ✅ 29, 32, 30 | 1 (shell), 3 (permissions) |
| APP-3 | 5-tab navigation (Home, Quran, Shorts, Adhkar, Profile), RTL-first | G,R | ✅ canonical bar (D-21) | 1 |
| APP-4 | Light/dark/auto theme from design tokens | G,R | ✅ 26, DESIGN.md | 1 |
| APP-5 | Remote config / feature flags (`tasmee.enabled=false`) | G,R | — | 1 |
| APP-6 | Offline, loading and error states | G,R | 💡 §5.4 | 1–5 |

### 1.2 Identity, profile & sync (Phases 1 and 4)
| ID | Requirement | Access | Design | Phase |
|---|---|---|---|---|
| ID-1 | Email/password registration and login; Google sign-in | G→R | ✅ 31 | 1 (backend + screen), 4 (full) |
| ID-2 | "Continue as guest" everywhere auth is offered | G | ✅ 31, 29 | 1 |
| ID-3 | Forgot/reset password, email confirmation | R | 💡 M8 | 4 |
| ID-4 | Sign-in prompt sheet on gated actions | G | 💡 M6 | 4 |
| ID-5 | Guest → account migration with conflict choice | G→R | 💡 M7 | 4 |
| ID-6 | Cloud sync of bookmarks, collections, progress, khatmah, preferences | R | ✅ 26 (status) | 4 |
| ID-7 | Profile view and edit | R | ✅ 27 / 💡 M9 | 4 |
| ID-8 | Guest profile tab variant | G | 💡 M5 | 4 |
| ID-9 | Account deletion in-app | R | 💡 M10 | 4 |
| ID-10 | Sessions: logout, logout all devices | R | — | 4 |

### 1.3 Quran, Mushaf, Tafsir, Audio (Phase 2)
| ID | Requirement | Access | Design | Phase |
|---|---|---|---|---|
| Q-1 | Surah index with search, Makki/Madani filters, favourites, recents, continue reading | G,R | ✅ 04 | 2 |
| Q-2 | Mushaf page reader (604-page Madani, Hafs), day/night, page header, ayah selection sheet | G,R | ✅ 06, 43 | 2 |
| Q-3 | Tajweed colouring + legend; font size, line spacing, margins | G,R | ✅ 05, 43 | 2 |
| Q-4 | Go-to (surah/juz/hizb/page), Mushaf bookmarks sheet, font sheet | G,R | 💡 M11, M12 | 2 |
| Q-5 | Verse bookmarks with kinds (memorization/reflection/wird) and collections | G,R | ✅ 25, 21 | 2 (local), 4 (sync) |
| Q-6 | Tafsir with 5 selectable sources, word meanings, asbab al-nuzul, reflections, copy/share | G,R | ✅ 09 | 2 (sources per licensing, D-13) |
| Q-7 | Reciters library: categories, search, favourites, recently played, download | G,R | ✅ 07 | 2 |
| Q-8 | Audio player: ayah follow-along, repeat ayah/range, speed, sleep timer, background/lock screen, offline | G,R | ✅ 08 | 2 |
| Q-9 | Mini-player across screens | G,R | ✅ 07 (inferred global) | 2 |
| Q-10 | My Quran Journey: khatmah plan, wird target, streak, statistics | G,R | ✅ 25 | 2 (local) |
| Q-11 | Verse search | G,R | 💡 M13 | 2 (stretch) |
| Q-12 | Verse of the day on Home | G,R | ✅ 01 | 2 |
| Q-13 | Content packages: bundled, checksummed, delta-updatable | G,R | — | 2 |

### 1.4 Adhkar, Prayer, Qibla, Tasbeeh (Phase 3)
| ID | Requirement | Access | Design | Phase |
|---|---|---|---|---|
| A-1 | Adhkar home: daily progress, morning/evening, categories, embedded tasbeeh | G,R | ✅ 10 | 3 |
| A-2 | Adhkar reader with tap-to-count, source and grading, virtue, audio, font, share | G,R | ✅ 11, 12 | 3 |
| A-3 | Hisn al-Muslim index, search, favourites, recents, dhikr details | G,R | ✅ 14, 13 | 3 |
| A-4 | Adhkar reminders (times, tones, weekly sunan, periodic istighfar, qiyam, smart snooze) | G,R | ✅ 15 | 3 |
| P-1 | On-device prayer times: method, Asr madhab, location GPS/manual, Hijri date | G,R | ✅ 03, 01 | 3 |
| P-2 | Next-prayer countdown, per-prayer alert mode, pre-adhan and iqama alerts, adhan voice | G,R | ✅ 03, 26 | 3 |
| P-3 | Weekly table and Ramadan imsakiya | G,R | 💡 M18 (tabs designed, content not) | 3 |
| P-4 | Method/madhab/adhan/city pickers | G,R | 💡 M14 | 3 |
| QB-1 | Qibla compass with calibration, haptic alignment, manual city, distance | G,R | ✅ 23 | 3 |
| T-1 | Digital Tasbeeh: presets, custom dhikr, targets, haptics/sound, daily harvest | G,R | ✅ 24 | 3 |
| N-1 | Notifications center (local log + server inbox for R) | G,R | ✅ 02 | 3 (local), 5 (server) |

### 1.5 Shorts, creators, moderation (Phase 5)
| ID | Requirement | Access | Design | Phase |
|---|---|---|---|---|
| S-1 | Shorts feed with "NOOR picks" and "Following" tabs, published only | G (picks), R | ✅ 17 | 5 |
| S-2 | Short details: verse block, approved tafsir, reciter, creator, related | G,R | ✅ 16 | 5 |
| S-3 | Creator profile and content list with sort/filter by surah | G,R | ✅ 18, 19 | 5 |
| S-4 | Follow creator + notify on publish | R | ✅ 18 | 5 |
| S-5 | Save shorts, collections, offline download | G (local), R | ✅ 21 | 5 |
| S-6 | **Upload short** with verse range, reciter attribution, topic, rights confirmation | R | 💡 M1 | 5 |
| S-7 | **My submissions** with status and **rejection reasons**; withdraw | R | 💡 M2 | 5 |
| S-8 | Media validation, malware scan, transcoding, private storage, signed playback | — | — | 5 |
| S-9 | Report content (reasons, details, attachment) | R | ✅ 22 | 5 |
| S-10 | Copyright claims (in-app + public web form) | R / public | 💡 M4 | 5 |
| S-11 | Appeals | R | 💡 M3 | 5 |
| S-12 | Shorts library: topics, series, editorial picks | G,R | ✅ 20 | 5 (❓ D-23) |

### 1.6 Administration (Phase 1 shell, Phase 6 full)
| ID | Requirement | Design | Phase |
|---|---|---|---|
| AD-1 | Admin login with MFA; permission-aware layout | 💡 §5.1 | 1 |
| AD-2 | Moderation queue, review, approve/reject/remove/restore with reasons and history | 💡 | 5 (minimum viable), 6 (complete) |
| AD-3 | Reports, copyright claims, appeals queues | 💡 | 5 / 6 |
| AD-4 | Creator verification and strikes | 💡 | 6 |
| AD-5 | Content packages (Quran/Tafsir/Adhkar/Timings) import → validate → diff → approve (2-person) → activate → rollback | 💡 | 2 (CLI/tool first), 6 (UI) |
| AD-6 | Reciters, recitations, adhan sounds | 💡 | 2 (seed), 6 (UI) |
| AD-7 | Adhkar catalogue, daily inspiration schedule, series and editorial picks | 💡 | 6 |
| AD-8 | Users: search, suspend, revoke sessions; roles and permissions; audit log; settings | 💡 | 6 |

### 1.7 Future: AI Tasmee' (Phase 7) ⏸
TM-1…TM-10 correspond to screens 33–42. They are not built before Phase 7. Entry points are hidden (D-19). Identifiers are reserved (DATABASE_DESIGN §2).

## 2. Non-functional requirements
| ID | Requirement |
|---|---|
| NFR-1 | **Content integrity:** Quran text matches the source package byte for byte (SHA-256 verified at import and at app start for bundled packages). No hand-typed Quranic text anywhere in code or seed data. |
| NFR-2 | **Offline:** Quran, Mushaf, tajweed, adhkar, prayer, qibla and tasbeeh work with no network after install. |
| NFR-3 | **Privacy:** no location stored server-side, no advertising SDKs, no device-ID credentials. Data minimisation for guests (no server data). The design promises "ad-free" and "no sharing", and these are binding. |
| NFR-4 | **Security:** OWASP ASVS L2 for API; MFA for admins; pre-signed direct uploads; sandboxed media processing; audit of all admin actions. |
| NFR-5 | **Performance:** cold start ≤ 2.5 s on a mid-range Android device; Mushaf page turn ≤ 100 ms; feed p95 API ≤ 300 ms; time-to-first-frame for shorts ≤ 1.5 s on 4G. |
| NFR-6 | **Availability:** API 99.5% at launch; the core reading features do not depend on the API. |
| NFR-7 | **Accessibility:** scalable fonts, TalkBack labels in Arabic, contrast per design tokens, haptics optional. |
| NFR-8 | **Localization:** Arabic first (RTL), English second. All UI strings externalised. Placeholder English titles in the designs are replaced by approved Arabic copy. |
| NFR-9 | **Store compliance:** Google Play data-safety form, account deletion, background-location policy (foreground only), exact-alarm policy for adhan (R-06). |
| NFR-10 | **Portability:** no Android-only APIs in shared code without an abstraction; the `ios/` project compiles but is not released. |
| NFR-11 | **Observability:** structured logs with correlation IDs, traces, moderation SLA metrics. |

## 3. Design-present features awaiting product confirmation ❓
| Feature | Screens | Recommendation |
|---|---|---|
| Series / playlists and editorial "picks" | 18, 20, 21 | Include in Phase 5, with editorial series first and creator series second (D-23) |
| Public reactions and counters (heart "سبحان الله وبحمده", save counts) | 17, 19 | Show view counts only in v1; decide on reactions later (D-26) |
| Verse notes ("تدبر الآية") | 17 | Postpone (D-27) |
| Creator "الأوراد" tab | 18 | Hide until defined (D-27) |
| Group Ramadan khatmah | 02 | Out of scope v1 (D-27) |
| Request a custom series | 20 | Postpone (D-27) |
| Export favourites | 21 | Postpone (D-27) |
| Warsh / Qalun riwayat | 05, 26 | Hafs only in v1; show other options as disabled "coming soon" or hide (D-22) |
| Phone login, Apple sign-in | 31 | Email + Google in v1 (D-20) |
| Repetition memorization mode (non-AI) | 39 | Candidate for an early non-AI release after Phase 3 (D-18) |
| Short verse-sync highlighting | 16 | Requires creator timings. Postpone and show the static verse block (D-29). |
