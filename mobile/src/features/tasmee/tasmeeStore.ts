import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';
import {
  type ActiveSession,
  MAX_RESULTS,
  type SessionConfig,
  type SessionResult,
  completeAyah,
  finish,
  isReviewed,
  isDone,
  pause,
  resume,
  revealWord,
  setShowAll,
  startSession,
} from './tasmeeModel';

interface TasmeeState {
  /** The session being recited, kept so "متابعة الجلسة السابقة" (33) can resume it. */
  active: ActiveSession | null;
  /** Finished sessions, newest first. */
  results: SessionResult[];
  /** The last range set up on 35, offered as the quick pick on 34. */
  lastSetup: SessionConfig | null;

  start: (config: SessionConfig, now?: number) => void;
  reveal: (now?: number) => void;
  /** Completes the current ayah; returns the result when that was the last one. */
  complete: (now?: number) => SessionResult | null;
  pause: (now?: number) => void;
  resume: (now?: number) => void;
  setShowAll: (showAll: boolean, now?: number) => void;
  /** Ends the session early ("إنهاء الجلسة"); null when no ayah was completed (nothing to record). */
  end: (now?: number) => SessionResult | null;
  toggleSaved: (id: string) => void;
  /** "تحديد كمُراجَعة" / "إعادة لقائمة المراجعة" on 40. */
  toggleReviewed: (id: string) => void;
}

function record(results: SessionResult[], result: SessionResult): SessionResult[] {
  return [result, ...results.filter(r => r.id !== result.id)].slice(0, MAX_RESULTS);
}

/**
 * Tasmee' (screens 33–38, 40). Everything stays on this device, for guests and registered users alike (cloud sync
 * is D-09). No audio is stored here.
 */
export const useTasmee = create<TasmeeState>()(
  persist(
    (set, get) => ({
      active: null,
      results: [],
      lastSetup: null,

      start: (config, now = Date.now()) => set({ active: startSession(config, now), lastSetup: { ...config, ayahs: undefined } }),
      reveal: (now = Date.now()) => set(s => (s.active ? { active: revealWord(s.active, now) } : s)),
      complete: (now = Date.now()) => {
        const { active, results } = get();
        if (!active) {
          return null;
        }
        const next = completeAyah(active, now);
        if (!isDone(next)) {
          set({ active: next });
          return null;
        }
        const result = finish(next, now);
        set({ active: null, results: result ? record(results, result) : results });
        return result;
      },
      pause: (now = Date.now()) => set(s => (s.active ? { active: pause(s.active, now) } : s)),
      resume: (now = Date.now()) => set(s => (s.active ? { active: resume(s.active, now) } : s)),
      setShowAll: (showAll, now = Date.now()) => set(s => (s.active ? { active: setShowAll(s.active, showAll, now) } : s)),
      end: (now = Date.now()) => {
        const { active, results } = get();
        if (!active) {
          return null;
        }
        const result = finish(active, now);
        set({ active: null, results: result ? record(results, result) : results });
        return result;
      },
      toggleSaved: id => set(s => ({ results: s.results.map(r => (r.id === id ? { ...r, saved: !r.saved } : r)) })),
      toggleReviewed: id => set(s => ({ results: s.results.map(r => (r.id === id ? { ...r, reviewed: !isReviewed(r) } : r)) })),
    }),
    {
      name: 'noor.tasmee.v1',
      storage: createJSONStorage(() => zustandKvStorage),
      partialize: ({ active, results, lastSetup }) => ({ active, results, lastSetup }),
    },
  ),
);
