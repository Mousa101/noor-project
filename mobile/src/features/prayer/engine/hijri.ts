import type { LocalDate } from './types';

export interface HijriDate {
  year: number;
  /** 1 = Muharram … 9 = Ramadan … 12 = Dhu al-Hijjah. */
  month: number;
  day: number;
}

export const RAMADAN = 9;

const umalquraParts = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura-nu-latn', {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

/**
 * Hijri date of a Gregorian calendar date, Umm al-Qura calendar (UI_MAPPING screen 01), computed by the
 * platform's ICU (Hermes on device, Node in tests). No calendar table is bundled.
 * `offsetDays` lets the user align with a local moon-sighting announcement (typically −2…+2).
 */
export function hijriDateOf(date: LocalDate, offsetDays = 0): HijriDate {
  const instant = new Date(Date.UTC(date.year, date.month - 1, date.day + offsetDays, 12));
  const parts = umalquraParts.formatToParts(instant);
  const part = (type: string) => Number(parts.find(p => p.type === type)?.value);
  // ICU reports the Hijri year under `year` (some engines use `relatedYear` for the Gregorian one).
  return { year: part('year'), month: part('month'), day: part('day') };
}

/** Arabic display string, e.g. "١٧ جمادى الآخرة ١٤٤٨ هـ". */
export function formatHijriArabic(date: LocalDate, offsetDays = 0): string {
  const instant = new Date(Date.UTC(date.year, date.month - 1, date.day + offsetDays, 12));
  return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(instant);
}
