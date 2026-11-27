import {
  CalculationMethod,
  type CalculationParameters,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PolarCircleResolution,
  PrayerTimes,
} from 'adhan';
import { hijriDateOf, RAMADAN } from './hijri';
import { addDays, isValidLocalDate, localDateOf } from './localDate';
import {
  type DayPrayerTimes,
  type GeoPoint,
  type LocalDate,
  PRAYER_ORDER,
  PRAYER_TIME_ORDER,
  type PrayerSettings,
  type PrayerTimeName,
  type UpcomingPrayer,
} from './types';

export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  method: 'MuslimWorldLeague',
  madhab: 'shafi',
  highLatitudeRule: 'auto',
  adjustmentsMinutes: {},
};

/** Umm al-Qura's official Isha is 90 min after Maghrib, 120 min in Ramadan; `adhan` leaves the Ramadan case to callers. */
const UMM_AL_QURA_RAMADAN_EXTRA_ISHA_MINUTES = 30;
const MAX_ADJUSTMENT_MINUTES = 60;

export class PrayerCalculationError extends Error {}

export function assertValidPoint(point: GeoPoint): void {
  const { latitude, longitude } = point;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    throw new PrayerCalculationError(`Invalid coordinates ${latitude}, ${longitude}`);
  }
}

export function buildCalculationParameters(point: GeoPoint, date: LocalDate, settings: PrayerSettings): CalculationParameters {
  const params = CalculationMethod[settings.method]();
  params.madhab = settings.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;

  const coordinates = new Coordinates(point.latitude, point.longitude);
  params.highLatitudeRule =
    settings.highLatitudeRule === 'auto'
      ? HighLatitudeRule.recommended(coordinates)
      : {
          middleOfTheNight: HighLatitudeRule.MiddleOfTheNight,
          seventhOfTheNight: HighLatitudeRule.SeventhOfTheNight,
          twilightAngle: HighLatitudeRule.TwilightAngle,
        }[settings.highLatitudeRule];
  // Inside the polar circles the sun may not rise or set; borrow the times of the nearest latitude where it does.
  params.polarCircleResolution = PolarCircleResolution.AqrabBalad;

  for (const name of PRAYER_TIME_ORDER) {
    const minutes = settings.adjustmentsMinutes[name] ?? 0;
    if (!Number.isInteger(minutes) || Math.abs(minutes) > MAX_ADJUSTMENT_MINUTES) {
      throw new PrayerCalculationError(`Adjustment for ${name} must be a whole number of minutes within ±${MAX_ADJUSTMENT_MINUTES}`);
    }
    params.adjustments[name] = minutes;
  }

  if (settings.method === 'UmmAlQura' && hijriDateOf(date).month === RAMADAN) {
    params.adjustments.isha += UMM_AL_QURA_RAMADAN_EXTRA_ISHA_MINUTES;
  }

  return params;
}

/** Prayer times for one calendar date at a location. Times are absolute instants. */
export function prayerTimesForDate(point: GeoPoint, date: LocalDate, settings: PrayerSettings): DayPrayerTimes {
  assertValidPoint(point);
  if (!isValidLocalDate(date)) {
    throw new PrayerCalculationError(`Invalid date ${date.year}-${date.month}-${date.day}`);
  }

  const params = buildCalculationParameters(point, date, settings);
  // `adhan` reads the local year/month/day of this Date. Noon keeps the date stable on DST-at-midnight days.
  const result = new PrayerTimes(new Coordinates(point.latitude, point.longitude), new Date(date.year, date.month - 1, date.day, 12), params);

  const times = {} as Record<PrayerTimeName, Date>;
  for (const name of PRAYER_TIME_ORDER) {
    const time = result[name];
    if (!(time instanceof Date) || Number.isNaN(time.getTime())) {
      throw new PrayerCalculationError(`Could not calculate ${name} for ${point.latitude}, ${point.longitude} on ${date.year}-${date.month}-${date.day}`);
    }
    times[name] = time;
  }

  return { date, times };
}

/** Consecutive days starting at `start` (screen 03 "week" tab, weekly Fajr trend). */
export function prayerTimesForRange(point: GeoPoint, start: LocalDate, days: number, settings: PrayerSettings): DayPrayerTimes[] {
  return Array.from({ length: days }, (_, i) => prayerTimesForDate(point, addDays(start, i), settings));
}

/** The next of the five prayers strictly after `now`; after Isha it is tomorrow's Fajr. Sunrise is never returned. */
export function upcomingPrayer(point: GeoPoint, now: Date, settings: PrayerSettings, timeZone?: string): UpcomingPrayer {
  const today = localDateOf(now, timeZone);
  const { times } = prayerTimesForDate(point, today, settings);
  for (const prayer of PRAYER_ORDER) {
    if (times[prayer].getTime() > now.getTime()) {
      return { prayer, time: times[prayer], isTomorrow: false };
    }
  }

  const tomorrow = prayerTimesForDate(point, addDays(today, 1), settings);
  return { prayer: 'fajr', time: tomorrow.times.fajr, isTomorrow: true };
}

export interface Countdown {
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
}

/** Whole seconds remaining until `target` (never negative). Screen 01/03 countdown. */
export function countdownTo(now: Date, target: Date): Countdown {
  const totalSeconds = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  return {
    hours: Math.floor(totalSeconds / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    totalSeconds,
  };
}
