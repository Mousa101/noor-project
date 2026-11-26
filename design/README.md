# NOOR Design Source of Truth

The approved Google Stitch export is the **visual source of truth**. Files under `design/` are **byte-identical** to the export. Only the folder names were made descriptive. Do not edit, redesign or replace them. Gaps are raised in `docs/UI_MAPPING.md` §5, not fixed here.

## Provenance
Source: `Downloads/stitch_noor_islamic_mobile_app (3).zip` (the **full app** export, 10.4 MB, imported 2026-11-26).
Folder `NN-name` corresponds to export folder `_NN`. For example, `17-shorts-feed` comes from `_17`.

| # | Screen folder | # | Screen folder |
|---|---|---|---|
| 01 | home | 23 | qibla-compass |
| 02 | notifications-center | 24 | digital-tasbeeh |
| 03 | prayer-times | 25 | my-quran-journey |
| 04 | surah-index **(no screenshot in export)** | 26 | app-settings |
| 05 | tajweed-display-settings | 27 | profile |
| 06 | mushaf-reader | 28 | splash |
| 07 | reciters-library | 29 | onboarding-welcome |
| 08 | audio-player | 30 | onboarding-notifications (step 2/2) |
| 09 | tafsir | 31 | auth-login-register |
| 10 | adhkar-home | 32 | onboarding-location (step 1/2) |
| 11 | evening-adhkar-reader | 33 | tasmee-hub *(Phase 7)* |
| 12 | morning-adhkar-reader | 34 | tasmee-range-picker *(Phase 7)* |
| 13 | dhikr-details | 35 | tasmee-session-setup *(Phase 7)* |
| 14 | hisn-al-muslim-index | 36 | tasmee-live-session *(Phase 7)* |
| 15 | adhkar-reminder-settings | 37 | tasmee-mistake-review *(Phase 7)* |
| 16 | short-details | 38 | tasmee-session-summary *(Phase 7)* |
| 17 | shorts-feed | 39 | tasmee-repetition-mode *(Phase 7)* |
| 18 | creator-profile | 40 | tasmee-history *(Phase 7)* |
| 19 | creator-content-list | 41 | tasmee-mastery-summary *(Phase 7)* |
| 20 | shorts-library | 42 | tasmee-random-test *(Phase 7)* |
| 21 | saved-and-offline | 43 | mushaf-reader-tajweed-legend |
| 22 | content-report | | |

Other files:
- `mobile/DESIGN.md`: the "Noor Spiritual Serenity" design system (colour tokens light/dark, typography, spacing, elevation, shapes, component specs). It is identical across every export received.
- `mobile/assets/noor-app-emblem-logo.png`: the app emblem, from the export's `noor_app_emblem_logo`.

### Superseded partial exports
Three earlier partial archives (`stitch_noor_islamic_mobile_app.zip`, `(1)`, `(2)`) contained 16 screens. Thirteen of them are byte-identical to screens in the full export. The other three are older variants that the full export replaces:
- The old surah index had no Reading/Listening/Tasmee' tabs. It is replaced by `04`.
- The old mushaf reader had no Tasmee' button. It is replaced by `06` and `43`.
- The old shorts feed is replaced by `17`.

The partial archives remain in Downloads and are **not** a source of truth.

## Limitations
- **No admin dashboard designs exist.** `admin/` is intentionally empty. See UI_MAPPING §5.1.
- **Screen 04 has no screenshot.** Analysis of it is based on `code.html` only.
- **Fonts are not bundled.** The exports load IBM Plex Sans Arabic, IBM Plex Sans, Amiri, Inter and Material Symbols Outlined from Google Fonts (OFL / Apache-2.0). Download them into `mobile/fonts/` when the app is scaffolded. The choice of Quran-text font is decision D-12.
- **Images are remote Stitch placeholders** (`lh3.googleusercontent.com`). They are not production assets.
- **All sample content is illustrative.** This includes names, counts, times, version "2.4.0", dates and verse/dhikr excerpts. None of it may be used as seed data. Quran, Tafsir and Adhkar text in the product comes only from the verified import pipeline.
- **Exports are static.** They contain no navigation wiring, motion specs or interaction definitions. Behaviour in UI_MAPPING is inferred and labelled as inferred.
- **Not a design source:** `Downloads/Noor_v42_Profile_Name_Avatar.zip` is an earlier PWA/Capacitor + Supabase prototype outside the confirmed stack.
