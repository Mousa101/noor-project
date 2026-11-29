import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';
import {
  type Dhikr,
  MAX_VIRTUE_LENGTH,
  NEW_SESSION,
  PRESETS,
  type Session,
  type Target,
  localDayKey,
  normalizeDhikrText,
  tapSession,
} from './tasbeehModel';

interface TasbeehState {
  customs: Dhikr[];
  selectedId: string;
  /** Count and cycle per dhikr, kept when switching between them. */
  sessions: Record<string, Session>;
  /** Target chosen per dhikr; falls back to the dhikr's default. */
  targets: Record<string, Target>;
  /** "حصاد الورد اليومي": taps per dhikr for one local day. */
  harvest: { day: string; totals: Record<string, number> };
  haptics: boolean;
  sound: boolean;

  select: (id: string) => void;
  setTarget: (target: Target) => void;
  /** Counts one tasbeeha; returns whether a cycle was completed. */
  tap: (now?: Date) => { completedCycle: boolean };
  reset: () => void;
  addCustom: (input: { text: string; virtue?: string; target: Target }) => Dhikr | null;
  setHaptics: (on: boolean) => void;
  setSound: (on: boolean) => void;
}

export function allDhikr(customs: readonly Dhikr[]): Dhikr[] {
  return [...PRESETS, ...customs];
}

export function selectedDhikr(state: Pick<TasbeehState, 'customs' | 'selectedId'>): Dhikr {
  return allDhikr(state.customs).find(d => d.id === state.selectedId) ?? PRESETS[0];
}

export function currentTarget(state: Pick<TasbeehState, 'customs' | 'selectedId' | 'targets'>): Target {
  const dhikr = selectedDhikr(state);
  return state.targets[dhikr.id] ?? dhikr.target;
}

/** Today's totals, or empty once the stored day has passed. */
export function todaysTotals(harvest: TasbeehState['harvest'], now = new Date()): Record<string, number> {
  return harvest.day === localDayKey(now) ? harvest.totals : {};
}

/**
 * Digital Tasbeeh (screen 24). On this device only: guests and registered users alike (cloud sync is D-09).
 */
export const useTasbeeh = create<TasbeehState>()(
  persist(
    (set, get) => ({
      customs: [],
      selectedId: PRESETS[0].id,
      sessions: {},
      targets: {},
      harvest: { day: '', totals: {} },
      haptics: true,
      sound: false,

      select: id => set({ selectedId: id }),
      setTarget: target => set(s => ({ targets: { ...s.targets, [selectedDhikr(s).id]: target } })),
      tap: (now = new Date()) => {
        const s = get();
        const dhikr = selectedDhikr(s);
        const { session, completedCycle } = tapSession(s.sessions[dhikr.id] ?? NEW_SESSION, currentTarget(s));
        const day = localDayKey(now);
        const totals = todaysTotals(s.harvest, now);
        set({
          sessions: { ...s.sessions, [dhikr.id]: session },
          harvest: { day, totals: { ...totals, [dhikr.id]: (totals[dhikr.id] ?? 0) + 1 } },
        });
        return { completedCycle };
      },
      reset: () => set(s => ({ sessions: { ...s.sessions, [selectedDhikr(s).id]: NEW_SESSION } })),
      addCustom: ({ text, virtue, target }) => {
        const clean = normalizeDhikrText(text);
        if (!clean) {
          return null;
        }
        const existing = allDhikr(get().customs).find(d => normalizeDhikrText(d.text) === clean);
        if (existing) {
          set(s => ({ selectedId: existing.id, targets: { ...s.targets, [existing.id]: target } }));
          return existing;
        }
        const dhikr: Dhikr = {
          id: `custom-${Date.now().toString(36)}`,
          text: clean,
          target,
          virtue: virtue?.trim().slice(0, MAX_VIRTUE_LENGTH) || undefined,
          custom: true,
        };
        set(s => ({
          customs: [...s.customs, dhikr],
          selectedId: dhikr.id,
          sessions: { ...s.sessions, [dhikr.id]: NEW_SESSION },
        }));
        return dhikr;
      },
      setHaptics: haptics => set({ haptics }),
      setSound: sound => set({ sound }),
    }),
    {
      name: 'noor.tasbeeh.v1',
      storage: createJSONStorage(() => zustandKvStorage),
      partialize: ({ customs, selectedId, sessions, targets, harvest, haptics, sound }) => ({
        customs,
        selectedId,
        sessions,
        targets,
        harvest,
        haptics,
        sound,
      }),
    },
  ),
);
