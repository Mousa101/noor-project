import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';

interface OnboardingState {
  completed: boolean;
  complete: () => void;
}

/** Whether the welcome flow (29 → 31) was finished, either as a guest or by signing in. */
export const useOnboarding = create<OnboardingState>()(
  persist(
    set => ({
      completed: false,
      complete: () => set({ completed: true }),
    }),
    { name: 'noor.onboarding.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);
