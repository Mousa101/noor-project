import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';

interface ShortsState {
  /** "إضافة للمكتبة" on 20: ids of saved series, newest first (listed on 21). */
  savedSeries: string[];
  /** The bookmark on 16: ids of saved shorts, newest first (listed on 21). */
  savedShorts: string[];
  /** Returns whether the series is saved now. */
  toggleSavedSeries: (id: string) => boolean;
  toggleSavedShort: (id: string) => boolean;
}

/** The shorts library of guests and registered users alike, on this device only (cloud sync is Phase 4). */
export const useShorts = create<ShortsState>()(
  persist(
    (set, get) => ({
      savedSeries: [],
      savedShorts: [],
      toggleSavedSeries: id => {
        const on = !get().savedSeries.includes(id);
        set(s => ({ savedSeries: on ? [id, ...s.savedSeries] : s.savedSeries.filter(x => x !== id) }));
        return on;
      },
      toggleSavedShort: id => {
        const on = !get().savedShorts.includes(id);
        set(s => ({ savedShorts: on ? [id, ...s.savedShorts] : s.savedShorts.filter(x => x !== id) }));
        return on;
      },
    }),
    { name: 'noor.shorts.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);
