import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';
import type { PrayerName } from '../prayer/engine';

export type ReminderKind = 'adhan' | 'adhkar' | 'wird' | 'sunan';

interface NotificationPrefsState {
  /** The user pressed "تفعيل التنبيهات المباركة" on screen 30 (or later in settings). */
  enabled: boolean;
  /**
   * Screen 30 toggles, all on by default as in the design. `adhan` is planned by `adhanPlan`, `adhkar` and
   * `sunan` by `adhkarPlan` (screen 15 has the details); `wird` is kept until its reminder exists.
   */
  kinds: Record<ReminderKind, boolean>;
  /** Prayers without adhan or reminders (03). */
  muted: PrayerName[];
  /** A reminder before each adhan, and one at the usual time of the iqamah (03). */
  before: boolean;
  iqamah: boolean;
  setKind: (kind: ReminderKind, on: boolean) => void;
  setMuted: (prayer: PrayerName, muted: boolean) => void;
  setBefore: (on: boolean) => void;
  setIqamah: (on: boolean) => void;
  setEnabled: (enabled: boolean) => void;
}

export const useNotificationPrefs = create<NotificationPrefsState>()(
  persist(
    set => ({
      enabled: false,
      kinds: { adhan: true, adhkar: true, wird: true, sunan: true },
      muted: [],
      before: false,
      iqamah: false,
      setMuted: (prayer, muted) =>
        set(state => ({ muted: muted ? [...new Set([...state.muted, prayer])] : state.muted.filter(p => p !== prayer) })),
      setBefore: before => set({ before }),
      setIqamah: iqamah => set({ iqamah }),
      setKind: (kind, on) =>
        set(state => ({ kinds: { ...state.kinds, [kind]: on } })),
      setEnabled: enabled => set({ enabled }),
    }),
    {
      name: 'noor.notifications.v1',
      storage: createJSONStorage(() => zustandKvStorage),
    },
  ),
);
