import { createMMKV } from 'react-native-mmkv';
import type { StateStorage } from 'zustand/middleware';

/**
 * Fast key/value storage for preferences, onboarding flags and feature flags (ADR-012).
 * Never store secrets here: tokens go to the Android Keystore via secureStore.ts.
 */
export const kv = createMMKV({ id: 'noor.preferences' });

/** Adapter so zustand's `persist` middleware can use MMKV synchronously. */
export const zustandKvStorage: StateStorage = {
  getItem: name => kv.getString(name) ?? null,
  setItem: (name, value) => kv.set(name, value),
  removeItem: name => {
    kv.remove(name);
  },
};

export const kvKeys = {
  onboardingCompleted: 'onboarding.completed',
  installId: 'install.id',
} as const;
