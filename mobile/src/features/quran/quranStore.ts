import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';

export interface ReadingEntry {
  surah: number;
  verseId: number;
  page: number;
  /** Epoch ms. */
  at: number;
}

export const HISTORY_LIMIT = 10;
/** Mushaf text sizes for the "الخط" control; the design's line is the second. */
export const MUSHAF_FONT_STEPS = [22, 26, 30, 34] as const;

interface QuranState {
  /** "تابع تلاوتك": one entry per surah, newest first. */
  history: ReadingEntry[];
  favouriteSurahs: number[];
  /** "حفظ الآية": saved VerseIds. */
  savedVerses: number[];
  /** The reader's bookmark ribbon: bookmarked pages. */
  bookmarkedPages: number[];
  fontStep: number;

  read: (entry: Omit<ReadingEntry, 'at'>, now?: number) => void;
  toggleFavouriteSurah: (n: number) => void;
  toggleSavedVerse: (verseId: number) => boolean;
  toggleBookmarkPage: (page: number) => boolean;
  cycleFont: () => void;
  setFontStep: (step: number) => void;
}

export function pushHistory(history: readonly ReadingEntry[], entry: ReadingEntry): ReadingEntry[] {
  return [entry, ...history.filter(h => h.surah !== entry.surah)].slice(0, HISTORY_LIMIT);
}

const toggle = (list: readonly number[], value: number) =>
  list.includes(value) ? list.filter(v => v !== value) : [...list, value];

/** Reading state for guests and registered users alike, on this device only (cloud sync is Phase 4). */
export const useQuran = create<QuranState>()(
  persist(
    (set, get) => ({
      history: [],
      favouriteSurahs: [],
      savedVerses: [],
      bookmarkedPages: [],
      fontStep: 1,

      read: (entry, now = Date.now()) => set(s => ({ history: pushHistory(s.history, { ...entry, at: now }) })),
      toggleFavouriteSurah: n => set(s => ({ favouriteSurahs: toggle(s.favouriteSurahs, n) })),
      toggleSavedVerse: verseId => {
        const on = !get().savedVerses.includes(verseId);
        set(s => ({ savedVerses: toggle(s.savedVerses, verseId) }));
        return on;
      },
      toggleBookmarkPage: page => {
        const on = !get().bookmarkedPages.includes(page);
        set(s => ({ bookmarkedPages: toggle(s.bookmarkedPages, page) }));
        return on;
      },
      setFontStep: step => set({ fontStep: Math.max(0, Math.min(MUSHAF_FONT_STEPS.length - 1, step)) }),
      cycleFont: () => set(s => ({ fontStep: (s.fontStep + 1) % MUSHAF_FONT_STEPS.length })),
    }),
    { name: 'noor.quran.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);

/** "اليوم", "الأمس", "منذ يومين", "منذ ٣ أيام": calendar days between the entry and now, on the device clock. */
export function daysAgo(at: number, now = Date.now()): number {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  return Math.max(0, Math.round(day(now) - day(at)));
}
