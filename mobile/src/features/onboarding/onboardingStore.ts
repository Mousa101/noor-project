import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';

interface OnboardingState {
  /** The welcome flow (29 → 31) was finished, either as a guest or by signing in. */
  completed: boolean;
  /** The location step (32) was answered: a location was set, or the user chose "سأقوم بضبط ذلك لاحقاً". */
  locationStepDone: boolean;
  /** The notifications step (30) was answered: enabled, or "المتابعة بدون تنبيهات". */
  notificationStepDone: boolean;
  complete: () => void;
  completeLocationStep: () => void;
  completeNotificationStep: () => void;
}

export const useOnboarding = create<OnboardingState>()(
  persist(
    set => ({
      completed: false,
      locationStepDone: false,
      notificationStepDone: false,
      complete: () => set({ completed: true }),
      completeLocationStep: () => set({ locationStepDone: true }),
      completeNotificationStep: () => set({ notificationStepDone: true }),
    }),
    { name: 'noor.onboarding.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);
