import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';
import type { ReminderKind } from './notificationPrefsStore';

export const DAILY_REMINDERS = ['morning', 'evening', 'sleep', 'waking'] as const;
export const SUNAN_REMINDERS = ['kahf', 'salawat', 'tasbih', 'qiyam'] as const;
export type AdhkarReminder = (typeof DAILY_REMINDERS)[number] | (typeof SUNAN_REMINDERS)[number];

/** The reminders whose time can be changed (15): minutes after Fajr, before sunset, or of the day. */
export type TimedReminder = (typeof DAILY_REMINDERS)[number];
export type TasbihRhythm = 'two' | 'four' | 'work';
export type ReminderSound = 'silent' | 'soft';

export interface AdhkarReminderSettings {
  on: Record<AdhkarReminder, boolean>;
  minutes: Record<TimedReminder, number>;
  rhythm: TasbihRhythm;
  sound: ReminderSound;
  vibration: boolean;
  /** Repeat once after 15 minutes when NOOR was not opened. */
  snooze: boolean;
}

/**
 * On at first: the morning and evening adhkar and Surat al-Kahf, which the onboarding (30) offers by name. The rest
 * waits to be chosen, qiyam included, because it rings before Fajr.
 */
export const DEFAULT_ADHKAR_REMINDERS: AdhkarReminderSettings = {
  on: { morning: true, evening: true, sleep: false, waking: false, kahf: true, salawat: false, tasbih: false, qiyam: false },
  minutes: { morning: 30, evening: 60, sleep: 22 * 60 + 30, waking: 6 * 60 },
  rhythm: 'four',
  sound: 'soft',
  vibration: true,
  snooze: false,
};

/** The onboarding's toggle (30) that each reminder belongs to. */
export function kindOf(reminder: AdhkarReminder): ReminderKind {
  return reminder === 'kahf' || reminder === 'salawat' || reminder === 'qiyam' ? 'sunan' : 'adhkar';
}

interface State {
  settings: AdhkarReminderSettings;
  save: (settings: AdhkarReminderSettings) => void;
}

/** Screen 15's choices, on this device only. The master switches are in `notificationPrefsStore`. */
export const useAdhkarReminders = create<State>()(
  persist(
    set => ({
      settings: DEFAULT_ADHKAR_REMINDERS,
      save: settings => set({ settings }),
    }),
    { name: 'noor.adhkarReminders.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);
