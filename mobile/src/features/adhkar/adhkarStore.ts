import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';
import type { Wird } from './adhkarData';
import {
  type Counts,
  DEFAULT_FONT_STEP,
  type DailyWird,
  EMPTY_WIRD,
  FONT_STEPS,
  pushRecent,
  tapCount,
  todaysWird,
} from './adhkarModel';

interface AdhkarState {
  /** Today's morning and evening counts per item (screens 10, 11, 12, 14). */
  wird: DailyWird;
  /** Tap counts on chapter pages (13), per item, for today. */
  chapterCounts: { day: string; counts: Counts };
  /** Favourite chapters ("المفضلة", 14). */
  favourites: number[];
  /** Recently opened chapters, newest first ("تمت قراءتها مؤخراً", 14). */
  recent: number[];
  fontStep: number;
  haptics: boolean;

  tapWird: (wird: Wird, itemId: number, repeat: number, now?: Date) => { justCompleted: boolean };
  resetWirdItem: (wird: Wird, itemId: number, now?: Date) => void;
  tapChapterItem: (itemId: number, repeat: number, now?: Date) => { justCompleted: boolean };
  toggleFavourite: (chapterId: number) => boolean;
  opened: (chapterId: number) => void;
  cycleFont: () => void;
  setHaptics: (on: boolean) => void;
}

/**
 * Adhkar progress and preferences, on this device only, for guests and registered users alike (sync is D-09).
 */
export const useAdhkar = create<AdhkarState>()(
  persist(
    (set, get) => ({
      wird: EMPTY_WIRD,
      chapterCounts: { day: '', counts: {} },
      favourites: [],
      recent: [],
      fontStep: DEFAULT_FONT_STEP,
      haptics: true,

      tapWird: (which, itemId, repeat, now = new Date()) => {
        const today = todaysWird(get().wird, now);
        const result = tapCount(today[which][itemId] ?? 0, repeat);
        set({ wird: { ...today, [which]: { ...today[which], [itemId]: result.count } } });
        return { justCompleted: result.justCompleted };
      },
      resetWirdItem: (which, itemId, now = new Date()) => {
        const today = todaysWird(get().wird, now);
        const counts = { ...today[which] };
        delete counts[itemId];
        set({ wird: { ...today, [which]: counts } });
      },
      tapChapterItem: (itemId, repeat, now = new Date()) => {
        const day = todaysWird(EMPTY_WIRD, now).day;
        const current = get().chapterCounts;
        const counts = current.day === day ? current.counts : {};
        const result = tapCount(counts[itemId] ?? 0, repeat);
        set({ chapterCounts: { day, counts: { ...counts, [itemId]: result.count } } });
        return { justCompleted: result.justCompleted };
      },
      toggleFavourite: chapterId => {
        const on = !get().favourites.includes(chapterId);
        set(s => ({ favourites: on ? [...s.favourites, chapterId] : s.favourites.filter(id => id !== chapterId) }));
        return on;
      },
      opened: chapterId => set(s => ({ recent: pushRecent(s.recent, chapterId) })),
      cycleFont: () => set(s => ({ fontStep: (s.fontStep + 1) % FONT_STEPS.length })),
      setHaptics: haptics => set({ haptics }),
    }),
    {
      name: 'noor.adhkar.v1',
      storage: createJSONStorage(() => zustandKvStorage),
    },
  ),
);

/** Today's counts for a chapter page (empty once the day has passed). */
export function todaysChapterCounts(state: AdhkarState['chapterCounts'], now = new Date()): Counts {
  return state.day === todaysWird(EMPTY_WIRD, now).day ? state.counts : {};
}
