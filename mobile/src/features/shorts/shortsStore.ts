import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';

interface ShortsState {
  /** "إضافة للمكتبة" on 20: ids of saved series, newest first (listed on 21). */
  savedSeries: string[];
  /** The bookmark on 16: ids of saved shorts, newest first (listed on 21). */
  savedShorts: string[];
  /** When each short was saved (epoch ms). Shorts saved before this was recorded have no entry. */
  savedAt: Record<string, number>;
  /** Returns whether the series is saved now. */
  toggleSavedSeries: (id: string) => boolean;
  toggleSavedShort: (id: string, now?: number) => boolean;
  removeSavedShorts: (ids: readonly string[]) => void;
}

/** The shorts library of guests and registered users alike, on this device only (cloud sync is Phase 4). */
export const useShorts = create<ShortsState>()(
  persist(
    (set, get) => ({
      savedSeries: [],
      savedShorts: [],
      savedAt: {},
      toggleSavedSeries: id => {
        const on = !get().savedSeries.includes(id);
        set(s => ({ savedSeries: on ? [id, ...s.savedSeries] : s.savedSeries.filter(x => x !== id) }));
        return on;
      },
      toggleSavedShort: (id, now = Date.now()) => {
        const on = !get().savedShorts.includes(id);
        if (on) {
          set(s => ({ savedShorts: [id, ...s.savedShorts], savedAt: { ...s.savedAt, [id]: now } }));
        } else {
          get().removeSavedShorts([id]);
        }
        return on;
      },
      removeSavedShorts: ids =>
        set(s => ({
          savedShorts: s.savedShorts.filter(x => !ids.includes(x)),
          savedAt: Object.fromEntries(Object.entries(s.savedAt).filter(([id]) => !ids.includes(id))),
        })),
    }),
    { name: 'noor.shorts.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);
