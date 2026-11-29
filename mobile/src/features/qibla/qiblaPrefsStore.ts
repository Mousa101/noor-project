import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';

interface QiblaPrefsState {
  /** Screen 23 "الاهتزاز اللمسي الذكي" (on in the design). */
  haptics: boolean;
  setHaptics: (on: boolean) => void;
}

export const useQiblaPrefs = create<QiblaPrefsState>()(
  persist(
    set => ({
      haptics: true,
      setHaptics: haptics => set({ haptics }),
    }),
    { name: 'noor.qibla.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);
