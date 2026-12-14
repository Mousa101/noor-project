import type { NavigatorScreenParams } from '@react-navigation/native';

/** Why 34 and 35 are choosing a range: a Tasmee' session (default) or the repetition mode (39). */
export type TasmeePurpose = 'session' | 'repeat';

export type RootStackParamList = {
  Splash: undefined;
  Welcome: undefined;
  /** Sign-in during first-launch onboarding (31). A separate route from `Auth` so that finishing onboarding
   *  replaces the stack with Main instead of keeping the user on a same-named route. */
  OnboardingAuth: undefined;
  /** Sign-in opened later from inside the app (31, presented modally). */
  Auth: undefined;
  /** Screen 32, step 1 of 2 (location). Shown once, after the welcome flow, to guests and signed-in users. */
  LocationOnboarding: undefined;
  /** Screen 30, step 2 of 2 (notifications). Shown once, after the location step. */
  NotificationsOnboarding: undefined;
  /** Manual city picker linked from 32/03/23/26: no approved design yet (UI_MAPPING gap M14). */
  CityPicker: undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  /** Location step reopened from Home when no location is saved (same screen 32). */
  LocationSettings: undefined;
  /** Screen 23, Qibla compass. */
  Qibla: undefined;
  /** Screen 24, Digital Tasbeeh. */
  Tasbeeh: undefined;
  /** Screens 12 (morning) and 11 (evening): the wird reader. */
  AdhkarReader: { wird: 'morning' | 'evening' };
  /** Screen 06, the Mushaf reader, opened at a Madani page (and optionally a selected verse). */
  MushafReader: { page: number; verseId?: number };
  /** Screen 09, Tafsir for one verse (frozen VerseId, 1–6236). */
  Tafsir: { verseId: number };
  /** Screen 07, reciters library. */
  Reciters: undefined;
  /** Screen 08, the audio player (what is playing now). */
  Player: undefined;
  /** Screen 33, Tasmee' hub (ADR-040). */
  TasmeeHub: undefined;
  /** Screen 34, choosing what to recite (surahs tab). */
  TasmeeRange: { purpose?: TasmeePurpose } | undefined;
  /** Screen 35, session setup for a surah (and optionally a range in it). */
  TasmeeSetup: { surah?: number; from?: number; to?: number; purpose?: TasmeePurpose } | undefined;
  /** Screen 36, the session in progress (the store's active session). */
  TasmeeSession: undefined;
  /** Screen 38, the summary of a finished session. */
  TasmeeSummary: { resultId: string };
  /** Screen 37, going over one ayah: its text, the user's own recording and a reciter. `resultId`: the session it came from. */
  TasmeeReview: { surah: number; ayah: number; resultId?: string };
  /** Screen 40, every finished session. */
  TasmeeHistory: undefined;
  /** Screen 41, the memorization summary. */
  TasmeeAnalytics: undefined;
  /** Screen 39, memorization by repetition; without params, the last range used. */
  TasmeeRepeat: { surah: number; from: number; to: number } | undefined;
  /** Screen 42, the random test. */
  TasmeeRandom: undefined;
  /** Screen 17, the full-screen Shorts feed: a tab, or one series from the library (20), or given shorts (21). */
  ShortsFeed: { tab?: 'picks' | 'following'; seriesId?: string; shortIds?: string[] } | undefined;
  /** Screen 16, one short with its verse, commentary, creator and related shorts. */
  ShortDetails: { shortId: string };
  /** Screen 18, a creator's profile. */
  Creator: { creatorId: string };
  /** Screen 19, all of a creator's shorts. */
  CreatorShorts: { creatorId: string };
  /** Screen 22, reporting a short, with where it was playing. Registered users only. */
  Report: { shortId: string; positionSec?: number };
  /** Screen 21, saved shorts, verses and series. */
  Saved: { tab?: 'shorts' | 'verses' | 'series' } | undefined;
  /** Screen 26, settings. */
  Settings: undefined;
  /** Screen 25, the Quran journey. */
  Journey: undefined;
  /** Screen 02, notifications. */
  Notifications: undefined;
  /** Screen 15, the adhkar reminders. */
  AdhkarReminders: undefined;
  /** Screen 03, prayer times. */
  PrayerTimes: undefined;
  /** Screen 14, Hisn al-Muslim index. */
  HisnIndex: undefined;
  /** Screen 13: one Hisn al-Muslim chapter, or a daily category's chapters (with its title) from 10. */
  AdhkarChapter: { chapterIds: number[]; title?: string };
  /** A screen whose approved design is built in a later task; shows the plain phase placeholder. */
  Pending: { title: string; phase: 2 | 3 | 4 | 5; designRef: string };
};

/** The four Quran experiences on screen 04 (القراءة / التفسير / التسميع / الاستماع). */
export type QuranMode = 'reading' | 'tafsir' | 'tasmee' | 'listening';

export type MainTabParamList = {
  Home: undefined;
  Quran: { mode?: QuranMode } | undefined;
  /** Screen 20. `focusSearch` (a new value each time) puts the cursor in the search box, from the feed. */
  Shorts: { focusSearch?: number } | undefined;
  Adhkar: undefined;
  Profile: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
