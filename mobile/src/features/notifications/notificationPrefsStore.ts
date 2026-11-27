import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';

export type ReminderKind = 'adhan' | 'adhkar' | 'wird' | 'sunan';

interface NotificationPrefsState {
  /** The user pressed "تفعيل التنبيهات المباركة" on screen 30 (or later in settings). */
  enabled: boolean;
  /**
   * Screen 30 toggles, all on by default as in the design. Only `adhan` schedules anything today; the others
   * are kept and honoured when their features exist (adhkar: D-16, wird: Phase 2, sunan: Phase 3 adhkar).
   */
  kinds: Record<ReminderKind, boolean>;
  setKind: (kind: ReminderKind, on: boolean) => void;
  setEnabled: (enabled: boolean) => void;
}

export const useNotificationPrefs = create<NotificationPrefsState>()(
  persist(
    set => ({
      enabled: false,
      kinds: { adhan: true, adhkar: true, wird: true, sunan: true },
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
