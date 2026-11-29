import {
  addDays,
  countdownTo,
  type Countdown,
  formatHijriArabic,
  type GeoPoint,
  localDateOf,
  type LocalDate,
  PRAYER_ORDER,
  type PrayerName,
  type PrayerSettings,
  prayerTimesForDate,
} from '../prayer/engine';

export type ChipState = 'passed' | 'next' | 'upcoming';

export interface PrayerChip {
  prayer: PrayerName;
  time: Date;
  state: ChipState;
}

export interface HomePrayerModel {
  today: LocalDate;
  chips: PrayerChip[];
  next: { prayer: PrayerName; time: Date; isTomorrow: boolean };
  countdown: Countdown;
  /** Share of the wait from the previous prayer to the next one already elapsed (0…1), drawn as the ring. */
  elapsed: number;
  /** Prayers still ahead today: the count on the "تنبيهات الصلاة" button (٣ in the design when Asr is next). */
  remainingToday: number;
}

/**
 * Everything the next-prayer hero card (screen 01) shows, from the saved location and settings at `now`.
 * The chips are today's five prayers; after Isha the next prayer is tomorrow's Fajr and all chips are passed.
 */
export function homePrayerModel(
  point: GeoPoint,
  settings: PrayerSettings,
  now: Date,
  timeZone?: string,
): HomePrayerModel {
  const today = localDateOf(now, timeZone);
  const { times } = prayerTimesForDate(point, today, settings);
  const nowMs = now.getTime();

  const nextIndex = PRAYER_ORDER.findIndex(p => times[p].getTime() > nowMs);
  const chips: PrayerChip[] = PRAYER_ORDER.map((prayer, i) => ({
    prayer,
    time: times[prayer],
    state:
      nextIndex === -1 || i < nextIndex
        ? 'passed'
        : i === nextIndex
        ? 'next'
        : 'upcoming',
  }));

  let next: HomePrayerModel['next'];
  let previous: Date;
  if (nextIndex === -1) {
    const tomorrow = prayerTimesForDate(point, addDays(today, 1), settings);
    next = { prayer: 'fajr', time: tomorrow.times.fajr, isTomorrow: true };
    previous = times.isha;
  } else {
    next = {
      prayer: PRAYER_ORDER[nextIndex],
      time: times[PRAYER_ORDER[nextIndex]],
      isTomorrow: false,
    };
    previous =
      nextIndex > 0
        ? times[PRAYER_ORDER[nextIndex - 1]]
        : prayerTimesForDate(point, addDays(today, -1), settings).times.isha;
  }

  const span = next.time.getTime() - previous.getTime();
  const elapsed =
    span > 0
      ? Math.min(1, Math.max(0, (nowMs - previous.getTime()) / span))
      : 0;

  return {
    today,
    chips,
    next,
    countdown: countdownTo(now, next.time),
    elapsed,
    remainingToday: nextIndex === -1 ? 0 : PRAYER_ORDER.length - nextIndex,
  };
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export function arabicDigits(text: string): string {
  return text.replace(/[0-9]/g, d => ARABIC_DIGITS[Number(d)]);
}
const pad2 = (n: number) => arabicDigits(String(n).padStart(2, '0'));

/**
 * The ring's centre: "٤٢:١٨ دقيقة" (minutes:seconds) under an hour, "٠٣:٢١ ساعة" (hours:minutes) otherwise,
 * as in the design's countdowns.
 */
export function formatCountdown(c: Countdown): {
  value: string;
  unit: 'minutes' | 'hours';
} {
  return c.hours > 0
    ? { value: `${pad2(c.hours)}:${pad2(c.minutes)}`, unit: 'hours' }
    : { value: `${pad2(c.minutes)}:${pad2(c.seconds)}`, unit: 'minutes' };
}

const clockFormats = new Map<string, Intl.DateTimeFormat>();
function clockFormat(timeZone?: string): Intl.DateTimeFormat {
  const key = timeZone ?? '';
  let f = clockFormats.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('ar-u-nu-arab', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone,
    });
    clockFormats.set(key, f);
  }
  return f;
}

/** "٠٣:٢٥ م" (hero) or "٠٣:٢٥" (chips, `withPeriod` false). */
export function formatClock(
  time: Date,
  timeZone?: string,
  withPeriod = true,
): string {
  const parts = clockFormat(timeZone).formatToParts(time);
  const value = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  // Hermes drops the leading zero of a 12-hour "2-digit" hour; the design always shows two digits (٠٤:٤٨).
  const hour = value('hour');
  const hm = `${hour.length === 1 ? `٠${hour}` : hour}:${value('minute')}`;
  return withPeriod ? `${hm} ${value('dayPeriod')}`.trim() : hm;
}

/** The greeting strip's date line: Hijri (Umm al-Qura, with the user's offset) and Gregorian. */
export function formatDates(
  today: LocalDate,
  hijriOffsetDays: number,
): { hijri: string; gregorian: string } {
  const gregorian = new Intl.DateTimeFormat('ar-u-ca-gregory-nu-arab', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(today.year, today.month - 1, today.day, 12)));
  return {
    hijri: formatHijriArabic(today, hijriOffsetDays),
    gregorian: `${gregorian} م`,
  };
}
