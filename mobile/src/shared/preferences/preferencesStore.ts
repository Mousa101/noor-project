import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../storage/kvStorage';

export type ThemePreference = 'auto' | 'light' | 'dark';

interface PreferencesState {
  /** Screen 26 "المظهر والسمة". */
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
}

/**
 * Local preferences. Guests keep them on the device only; registered users will sync them in Phase 4
 * (AUTHENTICATION §4.5, entity "Preferences").
 */
export const usePreferences = create<PreferencesState>()(
  persist(
    set => ({
      theme: 'auto',
      setTheme: theme => set({ theme }),
    }),
    { name: 'noor.preferences.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);
