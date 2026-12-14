# UI Mapping — NOOR

Owner: Product + Principal Architect · Updated 2026-11-26 · Source: `design/mobile/screens/01…43` (full Stitch export)

**How to read this document**
- ✅ **Existing design**: the screen exists in the approved Stitch export.
- 💡 **Suggested / missing**: functionality NOOR needs that has **no approved design yet**. It must be designed and approved before it is built. It is never invented in code.
- ⏸ **Designed but out of current scope**: an approved design exists, but a confirmed product decision postpones the feature (for example AI Tasmee').
- "Inferred": the behaviour is not specified by the static export and was deduced from labels and icons.
- Endpoints refer to `docs/API_CONTRACTS.md`. `local` means the feature runs on-device with no backend call.
- Roles: **G** = Guest, **R** = Registered, **C** = Creator (any registered user who publishes), **A** = Admin roles.

---

## 1. Design-system inventory (from `design/mobile/DESIGN.md` and HTML)

| Aspect | Finding |
|---|---|
| Tokens | Material-3-style colour roles, light palette (`primary #00261d`, `primary-container #173c32`, gold accent `#D6B978`, surface `#fbf9f2`) plus a documented dark palette ("Nocturnal Emerald", canvas `#0E1A16`). The theme has three modes in Settings: Auto, Light, Dark ("هادئ ليلي"). |
| Typography | IBM Plex Sans Arabic (UI), **Amiri** (Quran/Hadith, line-height ≥ 1.8×), Inter (Latin and numerals). |
| Icons | **Material Symbols Outlined** (variable font). React Native needs a generated icon font or an SVG set. Standard `react-native-vector-icons/MaterialIcons` lacks many of these symbols (for example `counter_3`, `prayer_times`, `cognition`). |
| Layout | 360–430 px mobile base, 20 px gutters, 36 px section rhythm, 84 px bottom-nav reserve, **RTL-first** with LTR mirroring. |
| Elevation | Flat cards with 1 px hairline borders. Ambient shadow only on floating elements. A gold "double rim" marks focused spiritual elements (Tasbeeh, active ayah). |
| Shapes | 16 px cards, 24 px hero cards, pill chips, circular Tasbeeh tap surface, octagon/8-point-star ayah markers. |

### Reusable components identified
| Component | Seen in |
|---|---|
| Bottom tab bar (5 items, frosted, gold active dot) | 01, 10, 20, 21, 33 (canonical); variants in 04 and 27, see §5.3 |
| App bar with back arrow (RTL), title, overflow `more_vert` | most inner screens |
| Prayer-time chip row and "next prayer" hero card with countdown | 01, 03 |
| Hijri + Gregorian date line | 01, 02, 03 |
| Ayah card (verse text, ayah badge, bookmark, play, share, copy) | 01, 09, 12, 16, 17 |
| Ayah action sheet (تلاوة / التفسير / حفظ الآية / مشاركة) | 06 |
| Mushaf page frame (juz/hizb header, surah banner, basmala, page number) | 06, 43 |
| Mushaf bottom toolbar (التفسير / انتقال / play / الخط / الفواصل) | 06, 43 |
| Tajweed colour legend | 05, 06, 43 |
| Surah list row (number octagon, name, Makki/Madani, ayah count, page, bookmark, play) | 04, 34 |
| Filter chip row (pill chips with counts) | 04, 07, 10, 14, 19, 20, 40 |
| Search field with empty-result state | 04, 14, 19, 26, 34, 40 |
| Reciter card (avatar, riwayah, quality badge, favourite, download, play) | 07 |
| Floating mini audio player (docked above tabs) | 07 (inferred global) |
| Full audio player (repeat ayah/range, speed, sleep timer, background, offline badge) | 08 |
| Dhikr reader card (text, count target, "tap to count", source/grading, virtue) | 11, 12, 13 |
| Circular progress ring (Tasbeeh / adhkar) | 10, 24 |
| Short video vertical player + verse overlay + action rail | 17 |
| Short card (thumbnail, duration, verse ref, reciter, views, saves) | 16, 18, 19, 21 |
| Series/playlist card | 18, 20 |
| Creator header (avatar, verified badge, bio, stats, follow, notify bell) | 18, 19 |
| Toast/snackbar success ("تم ...بنجاح") | 04, 08, 09, 13, 15, 18, 20, 22 |
| Stat tiles (pages read, streak, khatmahs) | 25, 27, 41 |
| Settings list rows (icon, title, subtitle, value, chevron, toggle) | 15, 26, 27 |
| Onboarding step pager ("الخطوة ١ من ٢") | 29, 30, 32 |

### UI states present in the designs
- **Empty search result**: 04, 14, 26, 34, 40.
- **Success toast**: listed above.
- **Active / playing**: ayah highlight in 06, mini-player in 07, verse-sync badge in 16.
- **Offline-available badge**: 08, 21.
- **Completed / partial progress**: 01, 10, 25.
- **Sync status "الحساب متزامن بالكامل"**: 26 (registered variant only).

Missing states (no design): see §5.4.

---

## 2. Navigation structure (as designed)

```
Splash (28)
 └─ Onboarding: Welcome (29) ──[استكشف كضيف]──► Location (32, step 1/2) ─► Notifications (30, step 2/2) ─► Home
                 └─[sign in / create account]─► Auth (31) ──[الدخول كضيف]──► Home
Bottom tabs (canonical, RTL order): الرئيسية Home · القرآن Quran · المقاطع Shorts · الأذكار Adhkar · حسابي Profile
 Home (01) ─► Prayer times (03) ─► Qibla (23)
           ─► Notifications center (02) ─► Adhkar reminder settings (15)
           ─► quick tiles: Mushaf (06) · Qibla (23) · Tasbeeh (24) · Duas (14)
           ─► Daily wird card ─► Mushaf (06) / My Quran Journey (25)
           ─► Verse of the day ─► Audio (08) / Tafsir (09)
           ─► Evening adhkar card ─► Evening reader (11)
           ─► Ramadan shorts rail ─► Short details (16)
 Quran (04: segments القراءة Reading · الاستماع Listening · التسميع Tasmee')
           ─► Mushaf reader (06/43) ─► Tafsir (09), Tajweed settings (05), Audio player (08)
           ─► Reciters library (07) ─► Audio player (08)
           ─► [Tasmee' segment] Tasmee' hub (33) ─► 34…42   ADR-040 (33–36, 38–42 built)
 Shorts (17 feed: "متابعة" Following / "مختارات نور" NOOR picks)
           ─► Short details (16) ─► Creator profile (18) ─► Creator content list (19)
           ─► Library (20) ─► Saved & offline (21)
           ─► Report (22)
 Adhkar (10) ─► Morning (12) / Evening (11) readers ─► Hisn al-Muslim index (14) ─► Dhikr details (13)
           ─► Tasbeeh (24) ─► Reminder settings (15)
 Profile (27) ─► My Quran Journey (25) ─► Settings (26) ─► saved library (21) ─► followed creators
```
The navigation graph is **inferred from labels**. The exports contain no links.

---

## 3. Screen-by-screen mapping (existing designs ✅)

| # | Screen | Module(s) | Role | Main UI components | Required backend functionality | Required API endpoints | Data dependencies |
|---|---|---|---|---|---|---|---|
| 28 | Splash | App shell | G,R | Logo, basmala, verse, version | None. Content-package version check runs in the background. | `GET /api/v1/content/packages` (background) | Bundled verse text (from verified source), app version |
| 29 | Onboarding welcome | App shell, Identity | G | 3-slide pager, "استكشف كضيف", skip, "ad-free" note | None for guest. Navigates to Auth. | — | Static copy |
| 32 | Onboarding location (1/2) | Prayer Times, Qibla | G,R | Permission rationale, GPS button, manual city button, "set later" | None. Location is processed **on device only** (as the design states). | `local` (offline city DB) | Offline city list + coordinates (licensed dataset, D-14) |
| 30 | Onboarding notifications (2/2) | Notifications, Prayer, Adhkar | G,R | Opt-in list (adhan, adhkar, wird, Jumuʿah/qiyam), enable/skip | Local scheduling. For registered users, preferences are synced later. | `local`. For R: `PUT /api/v1/me/preferences` | Prayer times (local calc), reminder defaults |
| 31 | Auth: login / register | Identity | G→R | Tabs login/register, name, "email **or phone**", password, remember me, forgot password, Apple, Google, **guest option** | Registration, login, external login (Google), refresh tokens, guest-data migration trigger | `POST /api/v1/auth/register`, `/login`, `/external/google`, `/refresh`, `/password/forgot`; after login `POST /api/v1/sync/import` | Local guest DB snapshot (bookmarks, progress, prefs) |
| 01 | Home | Prayer Times, Reading Progress, Adhkar, Quran, Shorts | G,R | Greeting (**name + verified badge = registered variant**), Hijri/Gregorian date, location, next-prayer hero + countdown, prayer chips, quick tiles (Mushaf, Qibla 242°, Tasbeeh, Duas), daily wird card (streak, %), verse of the day + listen/tafsir/share, evening adhkar progress, Ramadan fasting card, Ramadan shorts rail, bottom tabs | Daily inspiration verse (curated), published shorts rail. Everything else is local. | `GET /api/v1/content/daily-inspiration`, `GET /api/v1/shorts/feed?tab=picks&limit=…` | Local prayer calc, local progress/streak, Hijri calendar (Umm al-Qura, on device), Quran text (bundled) |
| 02 | Notifications center | Notifications | G,R | Category filter chips (all, prayer, adhkar, wird, general), grouped-by-day inbox, item actions (listen adhan, continue reading, start tasbeeh), mark all read, "customize tones" link | Server inbox for registered users (moderation results, followed-creator posts, announcements). Local items come from scheduled alarms. | `GET /api/v1/me/notifications`, `POST /api/v1/me/notifications/read` (R). G: `local` + FCM topic broadcasts | Local notification log, server inbox |
| 03 | Prayer times | Prayer Times, Qibla | G,R | Location + change, Hijri date, next-prayer countdown, adhan voice, tabs (today / week / **Ramadan imsakiya**), daily list with per-prayer alert mode, Qibla mini-card, weekly Fajr trend, settings (calc method, Asr madhab, adhan voice, pre-adhan alert, iqama alert) | Method catalogue, adhan sound catalogue (audio files on CDN). The calculation itself is on device. | `GET /api/v1/prayer/methods`, `GET /api/v1/prayer/adhan-sounds` | `adhan` lib, location, adhan audio assets (licensed, D-15) |
| 23 | Qibla compass | Qibla (client only) | G,R | Location auto/manual, distance to Kaaba, bearing, live compass, "facing Qibla" state, calibration guide (figure-8), haptic toggle, manual city picker | None | `local` | Device magnetometer/accelerometer, coordinates, offline city DB |
| 04 | Surah index (Quran tab) | Quran, Reading Progress | G,R | Segments **Reading / Listening / Tasmee'**, search, filters (all 114, Makki 86, Madani 28, favourites, recent), "continue reading" history, juz/hizb counters, surah list rows (bookmark, play), empty state, toast | Surah metadata (bundled; refreshable) | `GET /api/v1/quran/surahs` (seed/refresh only) | Surah metadata (names AR/translit, revelation type, ayah count, start page), local recents/bookmarks |
| 06 | Mushaf reader | Mushaf, Quran, Bookmarks, Audio | G,R | Page header (surah, juz, hizb), **Tasmee' button ⏸**, tajweed toggle, bookmark, day/night, Mushaf page with tajweed colouring, selected-ayah sheet (recite, tafsir, save ayah, share), toolbar (tafsir, go to, play, font, bookmarks) | Mushaf layout and tajweed-annotated text (package download) | `GET /api/v1/mushaf/editions`, `GET /api/v1/content/packages/{id}` | Mushaf page/line/word layout (604-page Madani), tajweed annotations, Quran font. **Verified sources only.** |
| 43 | Mushaf reader, tajweed legend variant | Mushaf | G,R | Same as 06 plus an inline tajweed legend strip | Same as 06 | Same as 06 | Same as 06 |
| 05 | Tajweed & font settings | Mushaf, Users (prefs) | G,R | Live preview, rule legend (5 groups with colours, durations, examples), **riwayah picker (Hafs ✓, Warsh, Qalun)**, font size, line spacing, margins, reset, "listen to correct performance" | Tajweed rule catalogue (static) and example audio. Preferences sync for R. | `PUT /api/v1/me/preferences` (R) | Tajweed rule definitions (from verified tajweed source), example verse audio |
| 09 | Tafsir | Tafsir, Quran, Audio, Bookmarks | G,R | Verse header, copy (toast), share, bookmark, play (reciter), tafsir source selector (Muyassar, Saʿdi, Ibn Kathir, Qurtubi, Adwaʾ al-Bayan), "verified" badge, font size, **word meanings (غريب)**, **reflections (هدايات)**, **occasion of revelation (سبب النزول)** | Tafsir by source and verse, word meanings, asbab al-nuzul, reflections | `GET /api/v1/tafsir/sources`, `GET /api/v1/tafsir/{sourceId}/verses/{verseKey}`, `GET /api/v1/quran/verses/{verseKey}/word-meanings` | Licensed tafsir datasets (D-13). Reflections need a named scholarly source and **must not be generated**. |
| 07 | Reciters library | Audio & Reciters | G,R | Search (incl. voice icon), category chips (classic, Haramain imams, contemporary, favourites), recently played with resume position, reciter cards (riwayah, style, 114/84 surahs, HQ badge, favourite, download, play), mini-player | Reciter catalogue, recitation sets, surah file URLs | `GET /api/v1/audio/reciters?category=`, `GET /api/v1/audio/reciters/{id}` | Reciter metadata, availability per surah, licensed audio (D-15), local favourites/history/downloads |
| 08 | Audio player | Audio, Quran | G,R | Surah header, offline badge, reciter + riwayah, current ayah text with **follow-along**, transport (prev/next, ±10 s), bitrate, repeat ayah ×N, repeat range, speed, sleep timer, background/lock-screen, open in Mushaf, ayah tafsir | Audio file URL + **ayah timing segments** | `GET /api/v1/audio/recitations/{recitationId}/surahs/{surahNo}` | Audio files (CDN), ayah timings (verified), Quran text |
| 10 | Adhkar home (tab) | Adhkar, Tasbeeh | G,R | Daily wird progress (morning done, evening 0%), morning/evening cards, Hisn al-Muslim entry (130+ chapters), embedded Tasbeeh widget (target 100), daily categories grid (sleep, waking, after prayer, adhan, home, travel, food, distress, misc), virtue quote | Adhkar categories and items (bundled; refreshable) | `GET /api/v1/adhkar/categories` | Verified adhkar dataset with hadith source and grading (D-16); local daily progress |
| 12 | Morning adhkar reader | Adhkar | G,R | Item n of 24, % progress, grading badge ("سنة مؤكدة"), text, source ("صحيح مسلم"), virtue, font size, audio, share, bookmark, tap-to-count | Item content and optional audio | `GET /api/v1/adhkar/categories/{id}` | Same; per-item repeat count; local counters |
| 11 | Evening adhkar reader | Adhkar | G,R | Same pattern as 12; reset count; prev/next | Same | Same | Same |
| 13 | Dhikr details | Adhkar | G,R | Breadcrumb (Hisn al-Muslim › category), title, explanation, dhikr texts, font, favourite, share | Item detail | `GET /api/v1/adhkar/items/{id}` | Same |
| 14 | Hisn al-Muslim index | Adhkar | G,R | Search (incl. voice icon), chips (all 132, favourites 18, recent, Quranic duas, Prophetic duas), recent list with source/grading, "today's picks" | Catalogue; curated "today's selection" | `GET /api/v1/adhkar/categories`, `GET /api/v1/content/daily-inspiration?kind=dhikr` | Same; local favourites/recents |
| 15 | Adhkar reminder settings | Notifications, Adhkar | G,R | Master toggle, daily wirds (morning/evening/sleep/waking) with time + tone + edit, weekly (al-Kahf Friday, salawat), periodic istighfar, qiyam, alert style (silent/soft/full adhan), haptics, **smart snooze**, save toast | Local scheduling. Preferences sync for R. | `local`. R: `PUT /api/v1/me/preferences` | Local alarms (Notifee), prayer times (for relative times) |
| 24 | Digital Tasbeeh | Tasbeeh (client only) | G,R | Dhikr picker + "add custom", virtue, target (33/100/500/1000/open), large tap disc, cycle count, haptic/sound toggles, reset, daily harvest totals per dhikr, add-custom-dhikr sheet | None (v1). Cloud sync is open decision D-09. | `local` | Preset dhikr list (from verified adhkar dataset), local counters |
| 25 | My Quran Journey | Reading Progress, Bookmarks | G,R | Current khatmah (% / pages / expected finish date), continue reading, streak week view, today's wird 8/10 pages, lifetime stats (pages, sessions, average time), bookmark list with types (memorization / reflection / weekly wird), daily reflection tip | Khatmah plans and progress (sync for R) | R: `GET/POST /api/v1/sync/changes` | Local reading-session log, khatmah plan, bookmarks |
| 27 | Profile (tab) | Users & Profiles, Reading Progress, Creators, Bookmarks | **R (designed); G variant missing** | Avatar, name, verified badge, member since, edit profile, share, stats, current khatmah, **memorization & Tasmee' section ⏸**, memorization reminder ⏸, favourite reciters, saved library (verses / shorts), followed creators, reading prefs, quick links (Tasbeeh, Qibla, Prayer) | Profile read/update, following list | `GET /api/v1/me`, `PATCH /api/v1/me`, `GET /api/v1/me/following` | Profile, local stats, follows |
| 26 | App settings | Users (prefs), Identity, Notifications | G,R | Search settings, **sync status (R)**, language, theme (auto/light/dark), notifications, location, Quran settings (font, riwayah, tajweed, default reciter, page-turn mode), prayer settings, privacy & data (cloud sync, **downloads & storage**, clear cache), about, **contact support**, privacy policy, terms | Preference sync, sync status | R: `GET/PUT /api/v1/me/preferences`, `GET /api/v1/sync/status` | MMKV prefs, local storage usage |
| 17 | Shorts feed (tab) | Shorts, Creators, Quran, Tafsir | G,R | Top tabs **"متابعة" Following / "مختارات نور" NOOR picks**, search, full-screen vertical video, verse reference, creator + verified + follow, reciter attribution (riwayah), verse text overlay, tafsir snippet, actions (read in Mushaf, tafsir, save ayah, **reflect "تدبر الآية"**, share, repeat), audio position, **reaction "سبحان الله وبحمده"** | Published-only feed, signed playback URLs, follow, view counting | `GET /api/v1/shorts/feed?tab=picks|following`, `GET /api/v1/shorts/{id}/playback`, `POST /api/v1/shorts/{id}/views`, `POST/DELETE /api/v1/creators/{id}/follow` (R) | Published shorts, verse links, Tafsir (Muyassar), creator profiles |
| 16 | Short details | Shorts, Quran, Tafsir, Creators, Audio | G,R | Player (HD, verse-sync badge, fullscreen), title, views, age, verse block (listen, copy, open in Mushaf), approved tafsir, reflection quote, creator card + follow, reciter, related shorts (12), save, share | Short detail, related-by-verse, playback URL | `GET /api/v1/shorts/{id}`, `GET /api/v1/shorts/{id}/related` | Short metadata, VerseRange, tafsir |
| 18 | Creator profile | Creators, Shorts | G,R | Header (verified, credential line, bio), stats (shorts, followers, series), follow, notify bell, share, featured series, tabs (shorts / series / **"الأوراد"**), pinned short, short grid, toast | Creator read, follow, notify-on-publish | `GET /api/v1/creators/{id}`, `GET /api/v1/creators/{id}/shorts`, `GET /api/v1/creators/{id}/series`, `POST/DELETE /api/v1/creators/{id}/follow`, `PUT /api/v1/creators/{id}/notifications` | Creator profile, published shorts, series |
| 19 | Creator content list | Creators, Shorts | G,R | Search, sort (newest, most viewed, by surah), filter chips (private series, recitation-only), popular-surah chips with counts, list/grid toggle, short rows (verse, reciter, age, views, saves), surah filter sheet | Filter/sort creator shorts by surah | `GET /api/v1/creators/{id}/shorts?sort=&surah=&q=&cursor=` | Published shorts and their verse links |
| 20 | Shorts library | Shorts (Series) | G,R | Search, topic chips (tranquility, stories, duas/healing, rulings), **"moderators' picks this week"** series hero, curated topical series (count, duration, badge), play series, add to library (toast), share, "request a custom series" | Topics, editorial series, featured picks | `GET /api/v1/shorts/topics`, `GET /api/v1/series?featured=true`, `GET /api/v1/series/{id}` | Series (editorial + creator), topics |
| 21 | Saved & offline | Bookmarks, Shorts | G,R | Tabs: saved shorts (34), **verse bookmarks (52)**, followed series (6), offline downloads (12) with storage use, collections/folders (create), multi-select, recent saved list (download state, delete, share), play all, **export favourites**, footer "synced with your cloud account" (R variant) | Bookmark sync (R). Offline video download needs a **download-entitled signed URL**. | R: `/api/v1/sync/changes`; `GET /api/v1/shorts/{id}/playback?purpose=download` | Local bookmarks/collections, downloaded files |
| 22 | Content report | Moderation | **R** (inferred; see D-17) | Policy banner, reported short summary (timestamp, verse, creator), required reason (Quran text error = **high priority**, tafsir/attribution error, IP/misattributed recitation, inappropriate, other), details (≤400), attachment (PNG/JPG ≤5 MB) or link, submit, success toast | Create report, attachment upload, priority routing | `POST /api/v1/reports/attachments` (pre-signed), `POST /api/v1/reports` | Short ID, playback timestamp, reason catalogue |

### Tasmee' (ADR-040, 2026-12-03): 33–36 and 38 built for the manual flow (P2-T4), 40 (P2-T5), 41 (P2-T6), 39 (P2-T7), 42 (P2-T8), voice reveal (P2-T9), 37 with self-review recording (P2-T11)
| # | Screen | Notes |
|---|---|---|
| 33 | Tasmee' hub (Quran tab › Tasmee' segment) | Daily goal, resume session, modes (from memory / repetition / random test), history, analytics |
| 34 | Range picker | Surah / juz / page tabs, saved ranges, custom from-to, per-surah mastery % |
| 35 | Session setup | Surah, ayah range steppers, mode, hide/reveal, correction timing, alerts |
| 36 | Live session | Mic streaming, progressive reveal, **word-level** "missing word" and "could not verify" states |
| 37 | Mistake review | Correct vs recited word, hint, replay own recording, reference reciter audio |
| 38 | Session summary | Verses tested, correct, skipped/mismatched words, recommendations, save result |
| 39 | Repetition mode | Single/multi-ayah range, hide for recall, repeat counter, reciter playback. **Does not need AI.** See D-18. |
| 40 | History | Weekly sessions, mastery, filters, mark-as-reviewed |
| 41 | Mastery summary | Mastered pages, hours, daily/weekly/monthly activity, weak verses |
| 42 | Random test | 4 modes, countdown timer, random verse prompt |

**Implications already reflected in the architecture:**
1. Tasmee' needs **word-level identity**, so `WordKey = (VerseId, WordPosition)` is frozen now alongside `VerseId`.
2. Recordings of the user's voice (37) are personal data: they stay on the phone (ADR-046). Uploading or syncing them would need a new decision.
3. ~~Entry points hidden in v1~~ Superseded by ADR-040: the **04** segment is shown (`featureFlags.tasmee = true`); the **06/43** `تسميع` button and the **27** memorization section stay hidden until they are built. It needs product confirmation (D-19).

---

## 4. User flows (from designs)

| Flow | Screens | Status |
|---|---|---|
| First launch as guest | 28 → 29 → (استكشف كضيف) → 32 → 30 → 01 | ✅ designed (inferred order) |
| First launch with sign-in | 28 → 29 → 31 → 32 → 30 → 01 | ✅ partially. Forgot-password and verification are missing. |
| Read Quran | 04 → 06 → ayah sheet → 09 / 08 / bookmark | ✅ |
| Listen | 04 (Listening) or 07 → 08 → background / mini-player | ✅ |
| Adhkar routine | 10 → 12 / 11 → tap-to-count → done | ✅ |
| Tasbeeh | 01/10 → 24 | ✅ |
| Prayer & Qibla | 01 → 03 → 23 | ✅ |
| Watch shorts | 17 → 16 → 18 → 19 | ✅ |
| Save & offline | 17/16 → save → 21 | ✅ |
| Report a short | 17/16 (`more_horiz`) → 22 → toast | ✅ (entry point inferred) |
| **Upload a short** | — | 💡 **missing entirely** |
| **Track my submission / rejection reason / appeal** | — | 💡 **missing entirely** |
| **Guest → account migration** | 31 → ? | 💡 missing (merge confirmation and conflicts) |
| Tasmee' | 04 → 33 → 34/35 → 36 → 37 → 38 | 🔄 ADR-040: built without grading (37 opens from 38 and 40) |

---

## 5. Gaps, inconsistencies and open questions

### 5.1 Admin dashboard: no designs at all 💡
Every admin screen is missing. The minimum set for the confirmed scope:

| Admin screen (💡) | Role(s) | Backend (all under `/api/admin/v1`) |
|---|---|---|
| Login + MFA | all admins | `POST /auth/login`, `/auth/mfa/verify`, `/auth/refresh`, `/auth/logout` |
| Dashboard (queue sizes, SLA, reports) | all | `GET /dashboard` |
| Moderation queue | Content Moderator, Super Admin | `GET /moderation/queue`, `POST /moderation/queue/{shortId}/claim` |
| Short review (player, verse text side by side, metadata, automated check results, history, approve / reject with reason) | Content Moderator | `GET /shorts/{id}`, `POST /shorts/{id}/approve`, `/reject`, `/remove`, `/restore` |
| Reports queue & detail | Content Moderator | `GET /reports`, `POST /reports/{id}/resolve` |
| Copyright claims | Content Moderator, Super Admin | `GET /copyright-claims`, `POST /copyright-claims/{id}/decide` |
| Appeals | Content Moderator (not the original decider) | `GET /appeals`, `POST /appeals/{id}/decide` |
| Creators (verification badge, strikes) | Content Moderator, User Manager | `POST /creators/{id}/verification`, `GET /creators/{id}/strikes` |
| Series & editorial picks curation | Content Moderator | `/series` CRUD, `/shorts/picks` |
| Quran content packages (import, validate, diff, activate; text is **read-only**) | Quran Content Manager | `/content/packages` |
| Tafsir sources | Quran Content Manager | `/tafsir/sources`, `/content/packages` |
| Adhkar catalogue | Quran Content Manager (D-11) | `/adhkar/...` |
| Daily inspiration schedule | Quran Content Manager | `/content/daily-inspiration` |
| Reciters, recitations, audio and timing imports, adhan sounds | Audio Manager | `/audio/reciters`, `/audio/recitations`, `/prayer/adhan-sounds` |
| Users (search, detail, suspend, sessions revoke) | User Manager | `/users`, `/users/{id}/suspend`, `/users/{id}/sessions` |
| Roles & permissions | Super Admin | `/roles`, `/users/{id}/roles` |
| Audit log | Super Admin | `GET /audit` |
| System settings (upload limits, report thresholds) | Super Admin | `/settings` |

**Recommendation:** produce admin designs in Stitch using the same design system before Phase 6. Phase 1 builds only the admin shell (login, layout, permission guard).

### 5.2 Missing mobile screens 💡 (needed by confirmed scope)
| # | Missing screen / state | Why it is required |
|---|---|---|
| M1 | **Short upload & publish flow**: pick video, preview, verse range picker, reciter attribution, title/description, topic, rights confirmation, upload progress | Confirmed: registered users publish Quran Shorts |
| M2 | **My submissions (creator studio)**: status list (processing, pending review, published, rejected, removed), **rejection reason**, delete/withdraw | Confirmed: creators receive rejection reasons |
| M3 | **Appeal form & appeal status** | Confirmed: content appeals |
| M4 | **Copyright claim form** for rights-holders (22 only covers in-app user reports) | Confirmed: copyright reporting. Recommend in-app for R plus a public web form (D-17). |
| M5 | **Guest variants**: Home greeting without name/badge, Profile for guests (sign-in CTA), 21 footer without "cloud synced", 26 without sync card, Following tab empty/sign-in state | Confirmed: guest mode is first-class |
| M6 | **Sign-in prompt sheet** shown when a guest taps follow / publish / report / following tab | Guest → registered conversion |
| M7 | **Guest-data migration confirmation & conflict choice** (keep device vs cloud preferences) | Confirmed: migration and conflict resolution |
| M8 | Forgot / reset password, email verification, (phone OTP if phone login is kept, D-20) | 31 links to "forgot password" |
| M9 | **Edit profile** (name, avatar) | 27 has an "edit profile" button |
| M10 | **Delete account** (Google Play policy requires an in-app deletion path) | Store compliance |
| M11 | Mushaf **Go to** (surah / juz / hizb / page) sheet, **bookmarks** sheet, **font** sheet | Toolbar buttons in 06/43 lead nowhere |
| M12 | Juz / Hizb index for reading (only in the Tasmee' picker 34) | 04 shows "30 juz / 60 hizb" chips |
| M13 | Global search results (Quran verse text, shorts, adhkar) | Search icons on 04, 07, 14, 17, 19, 20, 21 |
| M14 | Pickers: adhan voice, calculation method, Asr madhab, manual city | `expand_more`/`تغيير` in 03, 23, 26, 32 |
| M15 | Downloads & storage manager | 21 "إدارة", 26 |
| M16 | Followed creators full list | 27 shows 2 items + implied list |
| M17 | Series detail / series player | 18, 20 "play series" |
| M18 | Prayer "weekly" and "Ramadan imsakiya" tab contents | Tabs exist in 03, contents not designed |
| M19 | Notification preferences for prayer alerts | 02 "تخصيص نغمات" goes to 15 (adhkar only) |
| M20 | Legal pages (privacy, terms, publishing rules), About, Support/contact | Rows exist in 26 |
| M21 | Creator profile editing (bio, credentials) and verification application | 18 shows credentials and verified badge |

### 5.3 Inconsistent navigation
| Issue | Where | Proposed handling (no redesign) |
|---|---|---|
| **Three different bottom bars.** Canonical: Home/Quran/Shorts/Adhkar/Profile (01, 10, 20, 21, 33, and DESIGN.md §Components 1). Variant A: Home/Quran/**Adhkar/Prayer/Settings** (04). Variant B: same labels as canonical but different icons (`cottage`, `prayer_times` labelled الأذكار, `person`) (27). | 04, 27 | Implement the **canonical** bar per DESIGN.md everywhere. Ask the design owner to confirm (D-21). |
| Placeholder English titles in Arabic UI ("Prayer Notifications Settings" on both 02 and 03, "Evening Adhkar", "Qibla Compass", "Profile", "Application Settings", "Video Details & Tafsir", "Creator Profile", "Content Reporting", "Hisn Al Muslim", "Dhikr Details", "My Quran Journey", "Digital Tasbeeh", "Adhkar Reminder Settings") | many | Treat as placeholders. Arabic titles are needed from the design owner (string list in Phase 1). |
| All Tasmee' screens (34–42) reuse the header "فهرس السور — تصفح السور والأجزاء" | 34–42 | Copy error. Built with the detail header titled "التسميع" (§5.5). |
| Back icon varies (`arrow_forward` vs `arrow_forward_ios`) | various | Use one platform back component. |
| Shorts tab entry: 17 (feed, no bottom bar) vs 20/21 (library with bottom bar, header "المقاطع") | 17, 20, 21 | Inferred: the tab opens **20 (library)**, and the feed **17** opens full-screen from it. Needs confirmation (D-21). |
| Saved verse bookmarks appear inside the Shorts tab (21) and in Profile/Journey (25, 27) | 21, 25, 27 | One Bookmarks store, shown in several places |

### 5.4 Incomplete flows & missing states
- No **offline / no-network** states. Shorts and tafsir need these. Quran must work offline.
- No **location-permission-denied** or **no-compass-sensor** states (23, 32). Built for 23 (P3-T5), needs design confirmation: no location → the location card shows the Home line and "تحديد الموقع" (reopens 32), compass hidden; no sensor → bearing and distance stay, the dial is static with "لا يتوفر مستشعر بوصلة في هذا الجهاز. استخدم زاوية القبلة أعلاه.", calibration and haptic cards hidden.
- Home (01) has no **no-location** state. Built as the designed hero card with a short line and a "تحديد الموقع" button that reopens 32 (P3-T4); needs design confirmation.
- No **loading / skeleton** states anywhere.
- No **video processing / pending / rejected** states, because there is no creator UI at all (M1–M3).
- No **error states** for audio streaming, failed downloads or failed reports.
- 31 shows login and register fields on one card. The tab switching behaviour is inferred.

### 5.5 Unclear interactions (need product answers)
| Element | Screen | Question |
|---|---|---|
| "سبحان الله وبحمده" heart button | 17 | Is this a public reaction/like (counted, synced) or a private dhikr counter? Counts are not in the confirmed scope. |
| `format_quote 842`, `bookmark 12.4k` counters | old feed / 19 | Are public save/quote counts shown? This needs counters in the backend. |
| "تدبر الآية" (stylus note) | 17 | Personal notes on verses? That would be a new synced entity ("Verse notes"). |
| "الأوراد" tab on creator profile | 18 | What content is a creator "wird"? It is not in the confirmed scope. |
| "طلب تنسيق سلسلة مخصصة" | 20 | User request to moderators? Is it a support message? |
| "تصدير المفضلة كملف شخصي" | 21 | Export format (PDF/JSON/share sheet)? |
| Smart snooze "if the app was not opened" | 15 | Feasible locally. Confirm the expected behaviour. |
| "مزامنة تلاوة الآية نشطة", "432Hz" badges | 16 | Verse-sync means highlighting the verse as the creator's audio plays. That needs creator-supplied timings. Is it required for v1? "432Hz" has no functional meaning; recommend dropping it as content, without changing the layout. |
| Group Ramadan khatmah ("الختمة الرمضانية برقم #١٤٢") | 02 | A community feature with no screens and not in scope. Exclude in v1. |
| Riwayah options Warsh / Qalun | 05, 26 | Need other datasets with **different verse numbering**. v1 = Hafs only (D-22). |
| Login with **phone** and **Apple** | 31, 26 | Phone needs an SMS/OTP provider. Apple is iOS-oriented. Recommend v1 = email + Google (D-20). |
| "Contact us" | 26 | Is there a support channel (email link vs in-app tickets)? |
| "عرض الكل" next to "المعالم اليومية" | 01 | No destination is designed. Hidden until one is (P3-T4). |
| Count badge "٣" on "تنبيهات الصلاة" | 01 | Interpreted as the prayers still ahead today with adhan on (٣ when Asr is next, as in the mockup); the button opens 03. Confirm. |
| "حان موعد التهيؤ والوضوء" | 01 | Shown only in the last 30 minutes before the next prayer. Confirm the window. |
| "Al Raisiya" under the brand | 01 | Latin transliteration in an Arabic header; kept as designed. Confirm or replace with "الرئيسية". |
| Accuracy pill "دقة عالية (±١°)" | 23 | Only the high state is designed. Built: high shows the sensor's own ± estimate when it gives one; "دقة متوسطة" (medium) and "تحتاج إلى معايرة" in error colours (low/unreliable). Confirm wording and colours. |
| 16-point direction names | 23 | Only "WSW — غرب الجنوب" is designed. The rest follow its pattern (e.g. SSE "جنوب الشرق", NE "شمال شرق"). Confirm the Arabic list (`qiblaModel.ts`). |
| "تحديد الموقع التلقائي" with a manually chosen city | 23 | Built as "مدينة مختارة يدوياً" with the edit-location icon. Confirm. |
| Compass centre hub | 23 | In the mockup the hub sits inside the rotating dial, so "٢٤٧° الدرجة الحالية" turns upside down. Built upright (fixed) so it stays readable. Confirm. |
| Share button in the header | 23, 24 | What is shared is not designed. Hidden until it is. |
| Switching dhikr chips | 24 | The prototype resets the count to 0 on every chip change. Built: each dhikr keeps its own count, cycle and target, so a mis-tap loses nothing. Confirm. |
| Harvest colours | 24 | Three tones are designed (primary, secondary, tertiary-fixed-dim). With more dhikr in a day, the tones repeat in order. Confirm or design more. |
| "اليوم، بعد صلاة العصر" | 24 | Built as the last prayer that has begun today, from the saved location; "اليوم" before Fajr or without a location. Confirm. |
| Latin vs Arabic-Indic digits | 24 | The design uses Latin digits on the counter and target pills ("32", "100") but Arabic-Indic in the harvest ("٧٤٢"). Kept as designed. Confirm. |
| Editing / deleting a custom dhikr | 24 | Not designed; custom chips can only be added. Needs a design. |
| Custom-sheet placeholders | 24 | "مثال: لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ" and "مثال: كنز من كنوز الجنة" are kept as designed hints; include them in the D-16 content review. |
| "Digital Tasbeeh" title | 24 | English placeholder title (see §5.3); kept as designed. Arabic title needed. |
| "Qibla Compass" title | 23 | English placeholder title (see §5.3); kept as designed, like "Al Raisiya". Arabic title needed. |
| Adhkar content without source, grading or virtue | 10–14 | Hisn al-Muslim as published by hisnmuslim.com (ADR-036) has text and repeat counts only. Hidden until a sourced, graded dataset exists: grading chips (12, 14), "صحيح مسلم"-style source lines (11–14), virtue boxes (11, 12), the "فضل الذكر" card (10), "مختارات اليوم" (14), and on 13 the explanation line, takhrij, virtue/benefits and word meanings. |
| One wird chapter for morning and evening | 10–12 | The source has one chapter, "أذكار الصباح والمساء" (24 items, matching the design's "٢٤"); both readers read it, and each item carries the book's own morning/evening wording. |
| One reader layout for 11 and 12 | 11, 12 | §3 maps 11 as "same pattern as 12": 12's layout serves both, with 11's title and icon. 11's distinct layout (time-window chip, "المتبقي", end card) is not built. Confirm. |
| Section and category grouping | 10, 14 | The design names 8 sections and 8 daily tiles but not which of the 132 chapters each holds. The grouping (`adhkarData.ts`: `SECTIONS`, `DAILY_CATEGORIES`) is an interpretation; Hajj chapters sit under "أحوال الصلاة والمساجد". Content owner to review. Tile and section counts come from the data, not the mockup. |
| Emphasised wird card | 10 | The dark card is the wird whose time it is (morning before noon, evening after), unless it is already complete. Status wording "قيد القراءة" (part-done) is added between the designed "قيد البدء" and "مكتملة". |
| Reader controls without content | 12, 11 | Audio (D-15), share and the item bookmark are hidden; favourites are per chapter (14). "AA" steps the text through 20/24/28/32. |
| Index cards and chips | 14 | Voice search and the filter icon are hidden; "أدعية قرآنية / نبوية" chips are hidden (no classification in the source). Recent cards show the section and the first words of the chapter. The daily card shows today's morning+evening percent; its "أتممت…" line appears at 100%. |
| Detail page scope | 13 | Shows a whole chapter (or a daily tile's chapters) with "۞" between items and an "التكرار المسنون" counter for each item said more than once; "إضافة إلى وِردي اليومي" (custom wird, D-27) and the share card are hidden. |
| Source wording quirks | 14 | Some chapter titles carry artefacts from the source's PDF conversion (Arabic presentation forms "اﻟﻤﺠلس", "ﺗﻬنئة"; "مترلا"; a stray "ُ" in "دعاء ُلبْس الثوب"). Shown exactly as published (CLAUDE.md rule 1); listed for the scholarly review (R-01). |
| Quran reader without layout, tajweed or audio | 06, 43 | Each swipe is one Madani page (Tanzil's 604 page starts) but the verses flow as text in Amiri, not the printed 15 lines (ADR-037). Hidden until their sources exist: tajweed toggle and legend (43), day/night switch, recitation and the play button (D-15), "التفسير" in the toolbar and sheet (D-13), Tasmee' (Phase 7). Frame header shows "الجزء ١٥" rather than the spelled ordinal "الجُزْءُ الخَامِسَ عَشَرَ". |
| Reader toolbar sheets | 06 | "انتقال" and "الفواصل" open the pending-design page (M11); "الخط" steps the text size (22/26/30/34) instead of a sheet. |
| Verse sheet | 06 | "حفظ الآية" saves on the device; "مشاركة" shares the verse verbatim with its reference and Tanzil's attribution (its terms). |
| Surah index modes | 04 | The four segments are shown; "التسميع" opens the Tasmee' hub (33). The filter icon is hidden. The bookmark icon marks a favourite surah ("المفضلة"). Surah names and transliterations are Tanzil's metadata ("Al-Faatiha"), not the mockup's spellings; the "٣٠ جزءاً / ٦٠ حزباً" chips are labels until a juz/hizb index is designed (M12). |
| Mockup sample positions | 04, 06 | The design's "الحزب ٢٩" on Al-Kahf's page is sample text; Tanzil places Al-Kahf's start in hizb 30, which the app shows. |
| Adhkar reminder settings | 10 | The header's tune icon opens 15. |
| Tasmee' header | 33–38 | The designs repeat "فهرس السور — تصفح السور والأجزاء" (copy error, §5.3). Built with the shared detail header titled "التسميع"; 33's Quran-tab header and tab bar are not repeated because 33 is a stack screen opened from 04. Confirm. |
| Copy that promises judging | 33, 35, 36, 38 | ADR-040 rules out mistake detection. 33's "ويكشف مواضع الخطأ" is reworded to "اقرأ من حفظك واكشف الآيات بنفسك عند الحاجة."; on 35 "القراءة مع التتبع", "تنبيهات الأخطاء" and "توقيت التصحيح" are hidden; on 36 the mismatch tile and "لم نتمكن من التحقق" card are not built; on 38 "غير مطابقة / زائدة" is hidden. Confirm the 33 wording. |
| Manual reveal | 36 | Without voice: touching the gold hidden tile reveals the next word, shown in the design's "كلمة ناقصة" style; the centre button (✓ instead of the mic, labelled for screen readers) means "I recited this ayah" and reveals it whole. Status line "اتلُ الآية ٣ من حفظك..." and the yellow hint card are new copy. Confirm. |
| What counts as "صحيح" | 36, 38 | Self-reported, not judged: an ayah is "متلوة بشكل صحيح" when finished without revealing a word, and "للمراجعة" otherwise; revealed words are the "متجاوزة / ناقصة" count. 34's mastery % is the share of a surah's ayat whose latest test was "صحيح". |
| Visibility modes | 35, 36 | "إظهار تدريجي" is built as the first word of each ayah shown as a cue; "إخفاء كامل" hides every word; "إظهار كامل" shows the text. 36's switch toggles between the hiding that was set up and full text. Confirm the gradual meaning. |
| Daily goal | 33 | The design's "٢٠ دقيقة أو ٤٠ آية يومياً" is the fixed goal; no goal setting is designed. Done when either is reached; when done, "أتممت ورد اليوم" replaces the "متبقي" line (new copy). |
| Resume card | 33 | Shown only when a session was left unfinished (closed with ✕); "إنهاء الجلسة" ends it and records what was recited. |
| 34 tabs and quick pick | 34 | Only the surahs list is built; the juz / pages / range tabs (M12) and the "more" menu are hidden. The quick pick is the last range set up on 35. |
| History header | 40 | Detail header titled "سجل التسميع" (the hub's name for it) instead of the copied "فهرس السور" line; the ⋮ menu is hidden (no menu designed). |
| "أخطاء" on the history | 40 | ADR-040: nothing is judged. The row badge "٢ أخطاء / بدون أخطاء" shows revealed words ("كلمتان مكشوفتان" / "دون كشف"); the chip "بها أخطاء" is "بها كلمات مكشوفة"; the sheet's "الأخطاء" is "الكلمات المكشوفة"; "الإتقان" is the share of tested ayat recited without revealing a word; "تفاصيل الملاحظات" lists the ayat where words were revealed (no mistake types or notes); "لم يتم رصد أي أخطاء" is reworded "أتممت هذه الجلسة دون كشف أي كلمة". Confirm. |
| History status | 40 | As in the design's script, "تحديد كمُراجَعة" toggles a session between "بحاجة لمراجعة" and "تمت المراجعة". A new session starts reviewed when nothing needed review. |
| History summary card | 40 | "هذا الأسبوع" counts from Saturday. The ring (unlabelled in the design) is the share of every tested ayah recited without revealing a word. "إجمالي الوقت" covers all sessions. |
| History search and empty | 40 | Search matches a surah name or number, or an ayah number inside the session's range. With no session at all the empty state reads "لا توجد جلسات بعد / ستظهر هنا كل جلسة تسميع تُتمّها." (new copy) without the reset button. |
| History replay | 40 | The sheet's ▶ "استماع للتسجيل" stays hidden: ayat are recorded one by one on 37, not whole sessions (ADR-046). Touching an ayah in "تفاصيل الملاحظات" opens it on 37 (added). |
| Summary header | 41 | Detail header titled "إحصائيات وتحليلات الحفظ" (the hub's link text); the ⋮ menu is hidden. |
| What "mastered" means | 41 | ADR-040: an ayah is mastered when its latest test was recited without revealing a word. "١٢ سورة • ٣ أجزاء" and "الصفحات المتقنة" count surahs, juz and Madani pages whose every ayah is mastered; "ثبات" is the share of tested ayat whose latest test was recited without help; "ساعات التلاوة" is the time spent in Tasmee' sessions (minutes under an hour). Confirm. |
| Activity periods | 41 | Daily bars are today's minutes by prayer period, from the saved location's prayer times: وتر = midnight to Fajr, فجر = Fajr to sunrise, ضحى = sunrise to Dhuhr, … عشاء = Isha to midnight. Without a location, the bars are replaced by "حدّد موقعك لعرض نشاط اليوم حسب أوقات الصلاة." (new copy). Weekly = Saturday to Friday. Monthly = weeks of the month (أسبوع ١…٥); the design's extra bars "إضافي / مراجعة / تثبيت" are sample data and dropped. The tallest bar is gold (the design's "peak"). A session counts when it ended. The "ممتاز" badge is hidden: no rule for it is designed. The period subtitles are the design's copy. |
| Goals | 41 | The daily goal is 33's (20 minutes or 40 ayat), shown as minutes; "أوشكت على الإتمام" from half way, "أتممت ورد اليوم" when done, otherwise 33's remaining-ayat line. "مستوى المواظبة" = days in a row with a finished session, counted from today or yesterday; "مستقر" from 7 days; "مواظبة هادئة" shown when the streak is at least one day. "هدف السورة الحالية" follows the session in progress, else the latest session. Confirm. |
| Needs attention | 41 | Up to five ayat whose latest test needed words revealed. Tags: "تحتاج تثبيت", or "تكرر الكشف" (replacing "أخطاء متكررة") when revealed in more than one session, with "كُشفت كلمات منها في جلستين" instead of "تكرار الخطأ: ٣ مرات في التشكيل" (no mistake types, ADR-040). "متشابهات" is not built: no verified similar-verses source exists (rule 1). "مراجعة وتثبيت" starts a hidden one-ayah session instead of toggling "تمت المراجعة" in place. When nothing needs attention, a card says so (new copy). Confirm. |
| Repetition range | 39, 34, 35 | 39 has no range picker of its own: "تغيير النطاق" opens 34 → 35, which return to 39 (35 without the style and visibility sections, button "ابدأ التكرار", new copy). In the design both "تغيير النطاق" and the range text open the panel; here the range text (⌄) opens the panel. From the hub, 39 opens with the last range used, or 34 first. 35 still defaults to the whole surah. Confirm. |
| Repetition units | 39 | As in the design's script: previous / next cycle through the whole range, then each ayah on its own, and back. The panel's "آية واحدة / عدة آيات" switch and its two presets pick the first ayah or the whole range. |
| Repetition counter | 39 | One repetition = one pass over the unit (the whole range, or one ayah) by the chosen reciter; the counter shows passes completed ("التكرار ٠ من ٥" before playing). After the last pass, playback pauses back at the unit's start and the status reads "أتممت التكرار، اضغط للإعادة" (new copy); play starts again from zero. Changing the unit stops the drill. The player's repeat-ayah setting (08) does not apply during a drill. |
| Repetition player card | 39 | The reciter is the one chosen on 07; reciters have no photos (ADR-039), so an icon stands in for the portrait. Without a recording for that reciter, the status says so (new copy) and play opens 07. The times are the current ayah's position and length. |
| Repetition and the stats | 39, 33, 40, 41 | Repetition is listening, not a test: it does not count towards the daily goal, the history or mastery. Confirm. |
| Random test scope | 42 | "سور محددة" is read as the ayat the user has already tested in Tasmee' sessions: every mode draws from them only (no question about unmemorized ayat). With none, an empty state (new copy) offers "ابدأ التسميع" (34). Confirm. |
| Random test modes | 42 | The design's script uses sample questions only. Built: "آيات عشوائية" shows the reference with the text hidden (recite the ayah); "بدايات" shows the opening ayah of a tested surah or a juz start among the tested ayat (continue with the next ayah); "أكمل" shows the first half of an ayah's words followed by "…"; "ابدأ التلاوة" shows a whole ayah (continue with the next). Hints are the design's per-question lines, except "استمع أو ابدأ التسميع لإكمال التلاوة" (no listening here), replaced for "آيات عشوائية" by "اتلُ هذه الآية من حفظك". Confirm. |
| Random test answer | 42 | ADR-040, as on 36: the mic ("اضغط للتسميع") is replaced by a reveal button "اكشف الإجابة" (new copy) until voice reveal exists. The answer appears in the same box in the secondary colour: the ayah, its rest, or "الآية n" and the next ayah. Answers are not recorded in the history or mastery. |
| Random test timer | 42 | 45 s per question, as in the design; it restarts with each new question, stops when the answer is revealed, and shows "انتهى الوقت" (new copy) at 00:00 without revealing anything. The "٤ أنماط" chip uses Arabic digits. |
| Voice reveal on 36 | 36 | The design's mic is the centre button once the recitation model is on the phone; its listening state uses the design's "جاري الاستماع لتلاوتك...". A heard ayah is revealed and counted as recited. With voice on there is no "recited" button, so revealing an ayah's last word by hand completes it (as "to review"). Without the model the centre stays the manual ✓ (§ Manual reveal). The mismatch tile and "لم نتمكن من التحقق / إعادة العبارة" card stay out (ADR-040). On 35, "القراءة مع التتبع — تلاوة مع تصحيح فوري" stays hidden: it promises correction. |
| Voice reveal on 42 | 42 | With the model the centre button is the design's mic ("اضغط للتسميع"): it listens for the answer and reveals it when heard; "اكشف الإجابة" stays as a small link under it (new placement) so the answer can always be shown. |
| Turning voice on | 36, 42 | **No design (gap).** A link "تفعيل الكشف بالصوت" under the controls opens a sheet: what it does and that audio stays on the phone, the one-time 82 MB download (Wi-Fi advised), progress with cancel, failure with retry, then "ابدأ الاستماع". Android's microphone permission is asked on the first listen. All copy is new. Removing the model has no UI yet. Needs a design. |
| 38 actions | 38 | "حفظ نتيجة الجلسة" marks the result for the history (40, not built yet); every finished session already counts towards 33 and 34. Ayah chips play that ayah alone with the chosen reciter. "مراجعة الآيات" opens 37 at the first ayah to review, or the Mushaf when there is none. The recommendations card and "إعادة تسميع الأخطاء" appear only when there is something to review; the recommendation text is shortened to not mention similar words. |
| Ayah review | 37 | Opened from 38 (the first ayah to review) and from an ayah in 40's sheet. Header titled "التسميع" as on 33–38. **Hidden by ADR-040:** "ما تم تلاوته", the tip under it, "تصحيح لطيف" and "كلمة غير مطابقة". "تفاصيل الملاحظة" shows how many words the user revealed and which (not which for sessions saved before 2026-12-14), and is absent when there were none. The bottom button records the ayah: "جاري تسجيل تلاوتك" replaces "جاري الاستماع لتلاوتك", because it records and does not check. The text stays visible while recording, as in the design. A line under the button says where the recording is kept (new copy). Reciters: the one chosen on 07 and al-Husary (one chip-less card when they are the same); the design's العفاسي is not in the catalogue (ADR-039). The bars are still, as in the design. ⋮ is hidden (no contents designed). **Gap:** with several ayat to review, the design has no way from one to the next; they are reached one by one from 40. Confirm. |
| Shorts library | 20 | The tab opens 20 (D-21). Chips filter the series; "الكل (n)" counts series. The featured series is the first featured one that matches the filter; the rest are the lists. The header's search icon puts the cursor in the search box. The pill says "n قوائم" (the design adds "مكتملة", which has no defined meaning). The search hint drops "القراء": series carry no reciter. "إضافة للمكتبة" is kept on the phone (`noor.shorts.v1`). **Hidden:** the filter button (no design), followers of a series (not in the model), "اقتراح مخصص لك" (D-27). |
| Shorts feed | 17 | Opened by the "المقاطع" tab (ADR-043) or by playing a series, whose two tabs then switch to "متابعة" or "لك (مختارات نور)". Touching the picture pauses. At the end the next short starts, unless "تكرار" is on. "حفظ الآية" saves every verse of the range to the Quran tab's saved verses, with the design's "سبحان الله وبحمده" message; it is not a public reaction (D-26). **"حفظ المقطع" is an addition to the design, approved by the product owner (2026-12-13):** it saves the short for 21. "نشر تؤجر" shares the verse text with its attribution: shorts have no public link yet. The tafsir line is from the book chosen on 09 (the design's الميسر is not one of the seven, ADR-038), named by its author because the titles do not fit, and is absent when that book has nothing. A long range scrolls inside the verse card. The search icon returns to the search on 20 (M13). **Hidden:** "تدبر الآية" (D-27), the header's "صوت التلاوة" chip (repeats the reciter chip). No photo of the creator in the API yet: an icon stands in. |
| Short details | 16 | Opened by "التفسير والبيان" on 17 on 17, by the tafsir line above it, and by a related short. Title translated: "تفاصيل المقطع والتفسير" (the design has an English placeholder). The video loads when play is touched; shorts are upright, so the wide card shows the whole picture over its blurred poster. Full screen is the same player over the whole screen (no design). "HD" shows the real line count from 720 up. "استماع للآية" recites the verses once with the chosen reciter (ADR-039) and pauses the video. Tafsir: the book chosen on 09, eight lines, then "قراءة التفسير كاملاً" (new copy) to 09. The bookmark saves the short on the phone (for 21). Follow: guests go to sign-in. ⋮ opens the report (22, placeholder). **Hidden:** the verse-sync pill (D-29), "432Hz", "هداية الآية ونفحاتها" (no licensed source), "المعتمد" and its badge (R-01), the recitation style, "عرض الكل" (no design for the list). |
| Creator profile | 18 | Opened from the creator on 17 and 16. Titles of 18 and 19 translated ("الملف التعريفي", "مقاطع صانع المحتوى"); the design has English placeholders. The grid shows the nine newest; "عرض الكل" above it and the shorts count open 19 (**no designed link from 18 to 19: gap**). Series play on 17. Follow and the bell need an account (guests go to sign-in); the bell also needs following first. **Hidden:** the photo and the green credential line (not in the API; D-28), the pinned short, "محتوى مرئي عمودي" (its place holds "عرض الكل"), the "الأوراد" tab (content undefined), ⋮ (no content). |
| Creator content list | 19 | Search covers titles only, so the hint says so (the design also promises ayah numbers and reflection words). Surah counts come from the creator's verse ranges, and a short that crosses surahs counts in each; choosing the chosen surah again, or "كل السور" in the sheet, clears the filter. "سلاسل خاصة" lists the creator's series. The count line gives no number for a search until every result is loaded. The bookmark saves on the phone and shows no count (D-26). **Hidden:** "تلاوات خاشعة فقط" (shorts carry no such mark), ⋮ on the page and on each row (the report is on 16). |
| Content report | 22 | Opened by ⋮ on 17 (in the header corner left empty by the hidden recitation chip) and on 16 (guests: sign-in first); the header chip shows where the video was, or its length when it was not played. The first reason is chosen at the start, as in the design. A link without "https://" gets it. After sending, the design's thanks show for 1.5 s, then the screen closes. **Hidden:** the picture attachment (D-05, D-01; the section is titled "رابط مرجعي معتمد" for now), the policy link (no page exists), ⋮. |
| Saved | 21 | Opened by the bookmark on 20, as its own page with a back arrow (the design shows the library's header and the tab bar). Tabs: shorts, verses (the saved verses of the Quran tab, 06, 09 and 17) and series added on 20, newest first; "sort" turns the order round. A card shows the first ayah, as in the design, and touching it opens 16; the picture plays the saved shorts in the feed (17) from that one. "تحديد متعدد" turns the cards into choices with one remove button (no design). Saved shorts that are no longer published are counted in a line with "إزالتها" (no design). "حُفظت منذ" appears for shorts saved from 2026-12-13 on. The foot says the items are on this phone only (new copy). **Left for later (product owner, 2026-12-13):** offline downloads with their tab, badge and storage line, and folders. **Hidden:** export (D-27), the hadith line (no verified source), "متزامنة مع حسابك السحابي" (Phase 4). |
| Profile | 27 | Registered: name and email. Guests (M5, no design): "زائر", one line and a sign-in button; everything below is the same, because it comes from this phone. Four numbers: pages read, reading streak, khatmahs, saved shorts; they open 25. **A page counts as read after 15 s on screen, once a day (our definition; the log starts 2026-12-13).** The dark card shows the last reading and its page out of 604, not a khatmah. "الحفظ والتسميع" is in the design's code but not in its picture; built from Tasmee' results. The header has the bell (02) and a settings button, which opens 26, where the design repeats the photo. Text size steps through the Mushaf's sizes. **Sign out has no designed place (gap):** a button at the end, which asks first. **Hidden:** photo, verified badge and "member since" (not in the API), edit profile (M9), sharing an account, the khatmah's goal (no screen sets one), the review reminder, reciters' photos. |
| Settings | 26 | Opened from the profile. The search finds rows by their words. The size slider is four buttons, because the Mushaf has four sizes. "الإشعارات" became "تنبيهات أوقات الصلاة": the adhan is the only notification that exists; turning it on asks Android. **The pickers (M14, no design)** use the surah sheet of 19: prayer method (12, each with today's Fajr and Isha here, to compare with the local mosque) and Asr. Adhan sound and riwayah are facts, without an arrow, while there is one of each. Added to the design: removing the recitation model, deleting the Tasmee' recordings (ADR-046), and "مصادر المحتوى والتراخيص" with the sources and Tanzil's notice, which its licence asks for. **Hidden:** sync card and row (Phase 4), tajweed colours (no source), page-turn mode (one exists), the reminder before prayer (not built), downloads (later), contact, privacy and terms (M20: texts needed; **Google Play needs a privacy policy**). |
| Quran journey | 25 | Opened from the numbers on the profile. **The khatmah needs no setting up (our definition): it is the different pages read since the last one, in any order; at 604 it is complete and the next begins.** No name or target date, because no screen sets them; "المتوقع للختم" comes from the pace of the last seven days. The week shows the last seven days, today last. The daily wird starts at the design's ten pages; + and − beside it change it (added). A session is a visit to the Mushaf with at least one page read; time counts while the Mushaf is in front, at most 10 minutes a page. Marks: bookmarked pages and saved ayat, the latest four of each; the design's kinds (memorization, reflection, weekly) do not exist. A line at the end says how pages are counted. **Hidden:** the hadith and "همسة تدبر" (no verified source), naming a khatmah, sharing. |
| Prayer times | 03 | Opened from Home and the profile. Location and date share one card. "جدول الأسبوع" has no designed content (M18): a table of the six times for seven days; the third tab is the next 30 days in place of the Ramadan imsakiyah, whose imsak offset is undecided. The speaker on a prayer turns its adhan and its reminders off and on; with the adhan off altogether it leads to the settings. Both reminders are off until chosen: 15 minutes before the adhan and 20 minutes after it, with the phone's own sound; the text says that a mosque's iqamah may differ. Method and Asr are shown here and changed in 26. **Hidden:** imsakiyah, listening to the adhan, an adhan per prayer (one exists), "بدر الليلة", iftar and tarawih notes, the Fajr strip (the week table has it). |
| Adhkar reminders | 15 | Opened from the tune icon of 10. Nothing changes until "حفظ"; leaving with changes asks first. On at first: morning (30 minutes after Fajr), evening (an hour before sunset) and al-Kahf (Friday 09:00), because the onboarding (30) offers them by name; the rest waits to be chosen. Only the four daily reminders have editable times. **Hours we chose, the design names the rhythm only:** every two hours 08–22; four times 09, 13, 17, 21; "أوقات العمل" 09–17 every two hours, every day; salawat on Friday 10:30, 14:30, 18:30. No reminder sounds in the 10 minutes after an adhan (it would cut it off), so "بعد الفجر مباشرة" is not offered. Snooze: one repeat after 15 minutes unless NOOR was opened since; not for tasbih and salawat. "نغمة هادئة" is the phone's own sound and is called so. Tapping a reminder opens its page. Turning the adhkar on never turns on an adhan that was off, and the reverse. **Hidden:** a tone per reminder and "صوت العصافير" (no licensed sounds), "أذان كامل" (it would sound like a prayer time), the hadith strip and "نور ما بين الجمعتين" (no source in our data), the ⋮ menu (no contents designed). The verse is 2:152 in full, from the Quran package. |
| Notifications | 02 | Opened from the bell of Home and the profile, which has a dot while something is unread. The last seven days of adhan and adhkar notifications, on this phone only; the list comes from the plans that set the alarms, so it is complete even when the app was closed. Tapping a card marks it read and opens its page (an adhan opens 03); so does tapping the phone's own notification. "تخصيص نغمات الإشعارات والأذان" became two links, because prayers and adhkar are set on two pages (03 and 15). **Hidden:** the wird and general filters (nothing sends them yet: no time is designed for the wird reminder; the server inbox is Phase 4), "استماع للأذان" and "سجادة الصلاة" (no such features), group khatmah (out of scope, above), the ⋮ menu (no contents designed). The verse is 13:28 in full, from the Quran package. |
| Home, lower half | 01 | Wird: the pages read today out of the daily goal (25), the last place read and its bookmark; the time left uses the reader's own pace and is left out until five pages have been read. Verse of the day: one whole verse a day from the Quran package, in turn from the six verses the approved designs show (2:152, 2:186, 13:28, 18:1, 18:10, 18:58); **a longer list is an editorial decision for the product owner.** Its one-line reflection is hidden (no named source, D-13). "استماع" plays the chosen reciter from that verse; the tafsir opens the reader's chosen book, so the button says "التفسير". Adhkar: the morning or evening wird, whichever screen 10 emphasises. Iftar: only in Ramadan, until Maghrib. Shorts: up to three instead of one, titled "خواطر ومقاطع" outside Ramadan too; left out when the server cannot be reached. |
| Shorts states | 17, 20 | **No design (gap).** Loading, offline with retry, no results, playback failed (touch to retry), "متابعة" for guests (sign-in button, until M6) and with nobody followed. All copy is new. |

### 5.6 Designed features outside the confirmed list (do not build without approval)
Series/playlists and editorial picks (18, 20, 21) · public reactions/counters (17) · group khatmah (02) · verse notes (17) · creator "awrad" (18) · custom series requests (20) · favourites export (21) · Warsh/Qalun (05) · phone and Apple sign-in (31) · Tasmee' (33–42). These are listed in REQUIREMENTS.md as **"design-present, awaiting confirmation"** with a recommended phase.
