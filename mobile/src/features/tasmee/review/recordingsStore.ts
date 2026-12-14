import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import NativeNoorRecorder from '../../../native/NativeNoorRecorder';
import { zustandKvStorage } from '../../../shared/storage/kvStorage';

export interface OwnRecording {
  durationMs: number;
  /** Epoch ms. */
  at: number;
}

interface RecordingsState {
  /** The latest recording of each ayah, by VerseId. The audio itself is a private file (ADR-046). */
  byVerse: Record<number, OwnRecording>;
  saved: (verseId: number, durationMs: number, now?: number) => void;
  /** The file is gone. */
  forget: (verseId: number) => void;
  removeAll: () => void;
}

export const useRecordings = create<RecordingsState>()(
  persist(
    set => ({
      byVerse: {},
      saved: (verseId, durationMs, now = Date.now()) => set(s => ({ byVerse: { ...s.byVerse, [verseId]: { durationMs, at: now } } })),
      forget: verseId =>
        set(s => {
          const byVerse = { ...s.byVerse };
          delete byVerse[verseId];
          return { byVerse };
        }),
      removeAll: () => {
        NativeNoorRecorder?.deleteAll();
        set({ byVerse: {} });
      },
    }),
    { name: 'noor.recordings.v1', storage: createJSONStorage(() => zustandKvStorage), partialize: ({ byVerse }) => ({ byVerse }) },
  ),
);
