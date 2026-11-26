# Technical Risk Register — NOOR

Owner: CTO · Updated 2026-11-26 · Scale: Likelihood (L) / Impact (I) 1–5, Score = L×I

| ID | Risk | L | I | Score | Mitigation | Owner | Phase |
|---|---|---|---|---|---|---|---|
| R-01 | **Quranic text error** shown to users (import bug, font rendering, wrong source) | 2 | 5 | 10 | Single verified source (D-02); SHA-256 package checksums; automated counts (114/6236, words); two-person activation; scholarly review before release; rendering tests against reference page images; fast rollback of packages | Quran Content Mgr | 2, 8 |
| R-02 | Insider or compromised admin alters religious content | 2 | 5 | 10 | Text not editable via API; two-person approval; MFA; audit log; least-privilege roles | Security lead | 1, 6 |
| R-03 | **Content licensing** for Quran text/font, tafsir (5 sources), Hisn al-Muslim, recitations, adhan, timings | 4 | 4 | 16 | Licence register in `ContentSources`; legal review before import; per-source attribution screen; fall back to permissively licensed sources | Product owner | 2, 3 |
| R-04 | **Unapproved or harmful video reaches the public** | 2 | 5 | 10 | Two-layer enforcement (query spec + private storage/signed URLs); architecture tests; integration tests for every public endpoint; pen test | Shorts lead | 5 |
| R-05 | Malicious media file (parser exploits, polyglots) | 3 | 4 | 12 | Pre-signed direct upload; magic-byte check; AV scan; sandboxed ffmpeg (no network, limits, pinned version); metadata stripping | Security lead | 5 |
| R-06 | **Android alarm restrictions** break adhan timing (Doze, OEM battery killers, Android 14 `SCHEDULE_EXACT_ALARM` policy) | 4 | 4 | 16 | Use `USE_EXACT_ALARM`/`SCHEDULE_EXACT_ALARM` according to Play policy for alarm-clock-like apps; Notifee trigger notifications; re-schedule on boot and time change; OEM whitelisting guide; device-lab testing | Mobile lead | 3 |
| R-07 | Prayer time inaccuracy (method or high-latitude rules, DST) | 3 | 4 | 12 | Proven `adhan` library; validate against official timetables; user-selectable method and manual adjustments | Mobile lead | 3 |
| R-08 | Moderation backlog: creators wait too long, or quality drops | 4 | 3 | 12 | Upload quotas; priority queue; SLA metrics; staffing plan before launch; automated signals to speed review | Ops | 5, 8 |
| R-09 | Sync conflicts or data loss during guest migration | 3 | 3 | 9 | Idempotent import; tombstones; never-regress rules; migration test matrix; local data kept until the server acknowledges | Backend lead | 4 |
| R-10 | **MediatR licence change** (commercial licensing from v13). The same applies to AutoMapper and FluentAssertions. | 3 | 2 | 6 | Check the licence tier at Phase 1. Alternatives: pin the last OSS version, or a thin in-house mediator. Avoid AutoMapper (manual mapping). | Backend lead | 1 |
| R-11 | React Native bare workflow upgrade burden (New Architecture, native libs) | 3 | 3 | 9 | Pin versions; limit native deps to the vetted list; upgrade cadence each quarter; keep `ios/` compiling | Mobile lead | 1+ |
| R-12 | Media cost (storage, transcoding, egress) grows with Shorts | 3 | 3 | 9 | Size/duration limits; HLS ladder capped at 720p by default; CDN with low egress; retention purges; cost alerts | DevOps | 5 |
| R-13 | **Design gaps**: no admin designs; 21 missing mobile screens incl. upload and appeals | 5 | 3 | 15 | Design requests raised now (UI_MAPPING §5); phase gates require approved designs; no improvised UI | Product owner | 1–6 |
| R-14 | Design scope creep: features in the designs outside confirmed scope (series, reactions, khatmah groups, Warsh, Tasmee') | 4 | 3 | 12 | Explicit ❓ list in REQUIREMENTS §3; feature flags; decisions D-18…D-29 | Product owner | all |
| R-15 | Tasmee' UI accidentally exposed before the feature exists | 2 | 3 | 6 | Remote flag default off; UI test asserting entry points are hidden | Mobile lead | 2 |
| R-16 | Abuse: spam uploads, mass reporting, fake accounts, view inflation | 3 | 3 | 9 | Email confirmation; quotas; rate limits; reporter account-age weighting; view dedup; optional Play Integrity signal | Backend lead | 5 |
| R-17 | Copyright or legal exposure from user videos (recitation rights) | 3 | 4 | 12 | Rights confirmation; claim + counter-notice process; strikes; retention for legal hold; legal review of terms | Product/Legal | 5 |
| R-18 | Privacy/compliance (location, voice in future, minors, GDPR-like requests) | 2 | 4 | 8 | Location never sent to the server; account deletion; data-safety form; Tasmee' voice data decision before Phase 7 | Security lead | 3–8 |
| R-19 | Arabic text rendering issues in RN (diacritics clipping, line height, Uthmani glyphs). **Observed in P1-T3:** Amiri clipped on Android without a tall line box; fixed with 2× line height. | 4 | 4 | 16 | Early Phase 2 spike with the chosen font (D-12) on several Android versions; line-height ≥ 1.8× per DESIGN.md; snapshot tests | Mobile lead | 2 |
| R-20 | Offline package size bloats the APK (text + layout + tajweed + fonts) | 3 | 2 | 6 | Ship core text in the APK; download Mushaf layout, tafsir and audio on demand; Play Asset Delivery if needed | Mobile lead | 2 |
| R-21 | Single SQL database becomes a bottleneck (feeds, views) | 2 | 3 | 6 | Filtered indexes, view counter aggregation, read caching; extractable modules if ever needed | Backend lead | 5 |
| R-22 | Key loss or token theft (refresh tokens on device) | 2 | 4 | 8 | Keystore storage; rotation with reuse detection; security stamp revocation; short access-token lifetime | Security lead | 1 |
