import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';
import { verseKey } from '../quran/quranData';
import type { Drill, RepeatCount, SleepSetting, VerseRange } from './audioModel';
import { DEFAULT_RECITER, RECITERS } from './reciters';

export interface ListenEntry {
  recordingId: string;
  surah: number;
  verseId: number;
  /** Epoch ms. */
  at: number;
}

export const LISTEN_HISTORY_LIMIT = 10;

interface AudioState {
  reciterId: string;
  /** Chosen recording per reciter (Murattal/Mujawwad/Muallim). */
  recordingByReciter: Record<string, string>;
  favouriteReciters: string[];
  favouriteSurahs: number[];
  /** "تم الاستماع إليه مؤخراً" and "continue listening": one entry per recording and surah, newest first. */
  history: ListenEntry[];
  rate: number;
  repeatAyah: RepeatCount;
  /** Session only (not persisted): range loop and sleep timer. */
  range: VerseRange | null;
  sleep: SleepSetting;
  /** The recording and surah being played this session. */
  nowPlaying: { recordingId: string; surah: number } | null;
  /** Session only: the repetition drill of Tasmee' screen 39, while one is set. */
  drill: Drill | null;

  selectReciter: (id: string) => void;
  selectRecording: (reciterId: string, recordingId: string) => void;
  toggleFavouriteReciter: (id: string) => void;
  toggleFavouriteSurah: (n: number) => void;
  startedSurah: (recordingId: string, surah: number) => void;
  listened: (verseId: number, artist: string, now?: number) => void;
  setRate: (rate: number) => void;
  setRepeatAyah: (count: RepeatCount) => void;
  setRange: (range: VerseRange | null) => void;
  setSleep: (setting: SleepSetting) => void;
  setDrill: (drill: Drill | null) => void;
}

const toggle = <T>(list: readonly T[], value: T) => (list.includes(value) ? list.filter(v => v !== value) : [...list, value]);

export function currentRecordingId(state: Pick<AudioState, 'reciterId' | 'recordingByReciter'>): string | null {
  const r = RECITERS.find(x => x.id === state.reciterId);
  if (!r || r.recordings.length === 0) {
    return null;
  }
  const chosen = state.recordingByReciter[r.id];
  return r.recordings.some(x => x.id === chosen) ? chosen : r.recordings[0].id;
}

/** Listening preferences and history, on this device (guests and registered users; sync is Phase 4). */
export const useAudio = create<AudioState>()(
  persist(
    (set, get) => ({
      reciterId: DEFAULT_RECITER,
      recordingByReciter: {},
      favouriteReciters: [],
      favouriteSurahs: [],
      history: [],
      rate: 1,
      repeatAyah: 1,
      range: null,
      sleep: null,
      nowPlaying: null,
      drill: null,

      selectReciter: reciterId => set({ reciterId }),
      selectRecording: (reciterId, recordingId) =>
        set(s => ({ reciterId, recordingByReciter: { ...s.recordingByReciter, [reciterId]: recordingId } })),
      toggleFavouriteReciter: id => set(s => ({ favouriteReciters: toggle(s.favouriteReciters, id) })),
      toggleFavouriteSurah: n => set(s => ({ favouriteSurahs: toggle(s.favouriteSurahs, n) })),
      startedSurah: (recordingId, surah) => set({ nowPlaying: { recordingId, surah }, range: null, drill: null }),
      listened: (verseId, _artist, now = Date.now()) => {
        const playing = get().nowPlaying;
        if (!playing) {
          return;
        }
        const entry: ListenEntry = { recordingId: playing.recordingId, surah: verseKey(verseId).surah, verseId, at: now };
        set(s => ({
          history: [entry, ...s.history.filter(h => !(h.recordingId === entry.recordingId && h.surah === entry.surah))].slice(
            0,
            LISTEN_HISTORY_LIMIT,
          ),
        }));
      },
      setRate: rate => set({ rate }),
      setRepeatAyah: repeatAyah => set({ repeatAyah }),
      setRange: range => set({ range }),
      setSleep: sleep => set({ sleep }),
      setDrill: drill => set({ drill }),
    }),
    {
      name: 'noor.audio.v1',
      storage: createJSONStorage(() => zustandKvStorage),
      partialize: ({ reciterId, recordingByReciter, favouriteReciters, favouriteSurahs, history, rate, repeatAyah }) => ({
        reciterId,
        recordingByReciter,
        favouriteReciters,
        favouriteSurahs,
        history,
        rate,
        repeatAyah,
      }),
    },
  ),
);
