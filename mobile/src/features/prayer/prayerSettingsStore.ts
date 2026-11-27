import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';
import { DEFAULT_PRAYER_SETTINGS } from './engine';
import type { AsrMadhab, CalculationMethodId, HighLatitudeRuleId, PrayerSettings, PrayerTimeName } from './engine';

interface PrayerSettingsState extends PrayerSettings {
  /** Days added to the Umm al-Qura Hijri date to match a local moon-sighting announcement. */
  hijriOffsetDays: number;
  setMethod: (method: CalculationMethodId) => void;
  setMadhab: (madhab: AsrMadhab) => void;
  setHighLatitudeRule: (rule: HighLatitudeRuleId) => void;
  setAdjustment: (name: PrayerTimeName, minutes: number) => void;
  setHijriOffsetDays: (days: number) => void;
}

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, Math.round(value)));

/**
 * Prayer calculation settings (screen 03 settings section, screen 26 "إعدادات الصلاة"). Local for guests;
 * part of the synced preferences for registered users in Phase 4.
 * The default method is a placeholder until a per-country default is decided (no design for the picker yet, M14).
 */
export const usePrayerSettings = create<PrayerSettingsState>()(
  persist(
    set => ({
      ...DEFAULT_PRAYER_SETTINGS,
      hijriOffsetDays: 0,
      setMethod: method => set({ method }),
      setMadhab: madhab => set({ madhab }),
      setHighLatitudeRule: highLatitudeRule => set({ highLatitudeRule }),
      setAdjustment: (name, minutes) =>
        set(state => ({ adjustmentsMinutes: { ...state.adjustmentsMinutes, [name]: clamp(minutes, 60) } })),
      setHijriOffsetDays: days => set({ hijriOffsetDays: clamp(days, 2) }),
    }),
    { name: 'noor.prayer-settings.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);
