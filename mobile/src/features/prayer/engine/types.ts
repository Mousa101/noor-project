/** The five daily prayers plus sunrise (shown in the daily list, never treated as a prayer). */
export type PrayerTimeName = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type PrayerName = Exclude<PrayerTimeName, 'sunrise'>;

export const PRAYER_TIME_ORDER: readonly PrayerTimeName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const PRAYER_ORDER: readonly PrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

/** A calendar date at the user's location (no time, no time zone). Month is 1–12. */
export interface LocalDate {
  year: number;
  month: number;
  day: number;
}

/** Calculation methods supported by the `adhan` library. Ids are stored in preferences: never rename one. */
export const CALCULATION_METHODS = [
  'MuslimWorldLeague',
  'Egyptian',
  'Karachi',
  'UmmAlQura',
  'Dubai',
  'MoonsightingCommittee',
  'NorthAmerica',
  'Kuwait',
  'Qatar',
  'Singapore',
  'Tehran',
  'Turkey',
] as const;
export type CalculationMethodId = (typeof CALCULATION_METHODS)[number];

/** Asr shadow length: Shafi/Maliki/Hanbali (1×) or Hanafi (2×). Screen 03 "المذهب الفقهي للعصر". */
export type AsrMadhab = 'shafi' | 'hanafi';

/** How Fajr/Isha are estimated where twilight never ends (high latitudes). `auto` follows the library's recommendation. */
export type HighLatitudeRuleId = 'auto' | 'middleOfTheNight' | 'seventhOfTheNight' | 'twilightAngle';

export interface PrayerSettings {
  method: CalculationMethodId;
  madhab: AsrMadhab;
  highLatitudeRule: HighLatitudeRuleId;
  /** Per-time manual adjustment in whole minutes (local mosque differences), applied after calculation. */
  adjustmentsMinutes: Partial<Record<PrayerTimeName, number>>;
}

export interface DayPrayerTimes {
  date: LocalDate;
  times: Record<PrayerTimeName, Date>;
}

export interface UpcomingPrayer {
  prayer: PrayerName;
  time: Date;
  /** True when the next prayer is tomorrow's Fajr (after Isha). */
  isTomorrow: boolean;
}
