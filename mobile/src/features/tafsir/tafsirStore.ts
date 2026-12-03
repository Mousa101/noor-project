import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';

/** Tafsir text sizes for "تكبير الخط" (screen 09). */
export const TAFSIR_FONT_STEPS = [15, 17, 19, 22] as const;
export const DEFAULT_TAFSIR_SOURCE = 'saadi';

interface TafsirState {
  /** The chosen book; kept when moving between verses and when the screen is reopened. */
  sourceId: string;
  fontStep: number;
  setSource: (id: string) => void;
  cycleFont: () => void;
}

export const useTafsirPrefs = create<TafsirState>()(
  persist(
    set => ({
      sourceId: DEFAULT_TAFSIR_SOURCE,
      fontStep: 1,
      setSource: sourceId => set({ sourceId }),
      cycleFont: () => set(s => ({ fontStep: (s.fontStep + 1) % TAFSIR_FONT_STEPS.length })),
    }),
    { name: 'noor.tafsir.prefs.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);
