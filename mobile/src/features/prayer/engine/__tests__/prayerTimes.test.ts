import {
  CALCULATION_METHODS,
  countdownTo,
  DEFAULT_PRAYER_SETTINGS,
  PRAYER_TIME_ORDER,
  PrayerCalculationError,
  type PrayerSettings,
  prayerTimesForDate,
  prayerTimesForRange,
  upcomingPrayer,
} from '..';

// Coordinates are public geographic facts. Expected values below are either structural invariants or
// bounds derived from solar geometry; none of them is a copied timetable. Comparison with official
// timetables is a separate, open task (see IMPLEMENTATION_STATUS P3-T1).
const AMMAN = { latitude: 31.9539, longitude: 35.9106 };
const MAKKAH = { latitude: 21.4225, longitude: 39.8262 };
const OSLO = { latitude: 59.9139, longitude: 10.7522 };
const TROMSO = { latitude: 69.6492, longitude: 18.9553 };
const JAKARTA = { latitude: -6.2088, longitude: 106.8456 };

const settings = (overrides: Partial<PrayerSettings> = {}): PrayerSettings => ({ ...DEFAULT_PRAYER_SETTINGS, ...overrides });
const minutesBetween = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 60000;
const utcMinutesOfDay = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();

describe('prayerTimesForDate', () => {
  it.each(CALCULATION_METHODS)('gives six times in order for every method (%s)', method => {
    for (const point of [AMMAN, MAKKAH, JAKARTA]) {
      const { times } = prayerTimesForDate(point, { year: 2026, month: 11, day: 27 }, settings({ method }));
      const ordered = PRAYER_TIME_ORDER.map(name => times[name].getTime());
      expect([...ordered].sort((a, b) => a - b)).toEqual(ordered);
      expect(minutesBetween(times.fajr, times.isha)).toBeLessThan(24 * 60);
    }
  });

  it('puts Dhuhr just after solar noon (Amman, 21 June: transit ≈ 09:38 UTC)', () => {
    // Solar noon at 35.91°E is 12:00 − 35.91×4 min ≈ 09:36 UTC, plus ≈ 2 min equation of time in late June.
    const { times } = prayerTimesForDate(AMMAN, { year: 2026, month: 6, day: 21 }, settings());
    expect(utcMinutesOfDay(times.dhuhr)).toBeGreaterThanOrEqual(9 * 60 + 35);
    expect(utcMinutesOfDay(times.dhuhr)).toBeLessThanOrEqual(9 * 60 + 42);
  });

  it('makes Hanafi Asr later than Shafi Asr and changes nothing else', () => {
    const date = { year: 2026, month: 11, day: 27 };
    const shafi = prayerTimesForDate(AMMAN, date, settings({ madhab: 'shafi' })).times;
    const hanafi = prayerTimesForDate(AMMAN, date, settings({ madhab: 'hanafi' })).times;
    expect(minutesBetween(shafi.asr, hanafi.asr)).toBeGreaterThan(30);
    for (const name of ['fajr', 'sunrise', 'dhuhr', 'maghrib', 'isha'] as const) {
      expect(hanafi[name]).toEqual(shafi[name]);
    }
  });

  it('applies Umm al-Qura Isha as 90 minutes after Maghrib, 120 in Ramadan', () => {
    const ummAlQura = settings({ method: 'UmmAlQura' });
    const outside = prayerTimesForDate(MAKKAH, { year: 2026, month: 2, day: 17 }, ummAlQura).times; // 29 Shaʿban 1447
    const ramadan = prayerTimesForDate(MAKKAH, { year: 2026, month: 2, day: 18 }, ummAlQura).times; // 1 Ramadan 1447
    const afterEid = prayerTimesForDate(MAKKAH, { year: 2026, month: 3, day: 20 }, ummAlQura).times; // 1 Shawwal 1447
    expect(Math.round(minutesBetween(outside.maghrib, outside.isha))).toBe(90);
    expect(Math.round(minutesBetween(ramadan.maghrib, ramadan.isha))).toBe(120);
    expect(Math.round(minutesBetween(afterEid.maghrib, afterEid.isha))).toBe(90);
  });

  it('does not add the Ramadan Isha extension to other methods', () => {
    const mwl = prayerTimesForDate(MAKKAH, { year: 2026, month: 2, day: 18 }, settings()).times;
    const mwlDayBefore = prayerTimesForDate(MAKKAH, { year: 2026, month: 2, day: 17 }, settings()).times;
    expect(Math.abs(minutesBetween(mwl.maghrib, mwl.isha) - minutesBetween(mwlDayBefore.maghrib, mwlDayBefore.isha))).toBeLessThan(2);
  });

  it('shifts each time by its manual adjustment exactly', () => {
    const date = { year: 2026, month: 11, day: 27 };
    const base = prayerTimesForDate(AMMAN, date, settings()).times;
    const adjusted = prayerTimesForDate(AMMAN, date, settings({ adjustmentsMinutes: { fajr: 2, isha: -3 } })).times;
    expect(minutesBetween(base.fajr, adjusted.fajr)).toBe(2);
    expect(minutesBetween(base.isha, adjusted.isha)).toBe(-3);
    expect(adjusted.dhuhr).toEqual(base.dhuhr);
  });

  it('resolves high latitudes in summer (Oslo, 21 June) with every rule', () => {
    for (const highLatitudeRule of ['auto', 'middleOfTheNight', 'seventhOfTheNight', 'twilightAngle'] as const) {
      const { times } = prayerTimesForDate(OSLO, { year: 2026, month: 6, day: 21 }, settings({ highLatitudeRule }));
      expect(times.fajr.getTime()).toBeLessThan(times.sunrise.getTime());
      expect(times.maghrib.getTime()).toBeLessThan(times.isha.getTime());
    }
  });

  it('still returns times inside the polar circle (Tromsø midnight sun and polar night)', () => {
    for (const date of [{ year: 2026, month: 6, day: 21 }, { year: 2026, month: 12, day: 21 }]) {
      const { times } = prayerTimesForDate(TROMSO, date, settings());
      for (const name of PRAYER_TIME_ORDER) {
        expect(Number.isNaN(times[name].getTime())).toBe(false);
      }
    }
  });

  it('rejects invalid coordinates, dates and adjustments', () => {
    const date = { year: 2026, month: 11, day: 27 };
    expect(() => prayerTimesForDate({ latitude: 95, longitude: 0 }, date, settings())).toThrow(PrayerCalculationError);
    expect(() => prayerTimesForDate({ latitude: Number.NaN, longitude: 0 }, date, settings())).toThrow(PrayerCalculationError);
    expect(() => prayerTimesForDate(AMMAN, { year: 2026, month: 2, day: 30 }, settings())).toThrow(PrayerCalculationError);
    expect(() => prayerTimesForDate(AMMAN, date, settings({ adjustmentsMinutes: { fajr: 61 } }))).toThrow(PrayerCalculationError);
    expect(() => prayerTimesForDate(AMMAN, date, settings({ adjustmentsMinutes: { fajr: 1.5 } }))).toThrow(PrayerCalculationError);
  });
});

describe('prayerTimesForRange', () => {
  it('returns consecutive days across a month end', () => {
    const week = prayerTimesForRange(AMMAN, { year: 2026, month: 11, day: 28 }, 7, settings());
    expect(week.map(d => `${d.date.month}/${d.date.day}`)).toEqual(['11/28', '11/29', '11/30', '12/1', '12/2', '12/3', '12/4']);
    for (let i = 1; i < week.length; i++) {
      const gap = minutesBetween(week[i - 1].times.fajr, week[i].times.fajr);
      expect(gap).toBeGreaterThan(24 * 60 - 5);
      expect(gap).toBeLessThan(24 * 60 + 5);
    }
  });
});

describe('upcomingPrayer', () => {
  const date = { year: 2026, month: 11, day: 27 };
  const today = prayerTimesForDate(AMMAN, date, settings()).times;
  const at = (base: Date, offsetMinutes: number) => new Date(base.getTime() + offsetMinutes * 60000);
  const zone = 'Asia/Amman';

  it('returns Fajr before dawn', () => {
    expect(upcomingPrayer(AMMAN, at(today.fajr, -30), settings(), zone)).toEqual({ prayer: 'fajr', time: today.fajr, isTomorrow: false });
  });

  it('skips sunrise: between Fajr and Dhuhr the next prayer is Dhuhr', () => {
    expect(upcomingPrayer(AMMAN, at(today.fajr, 1), settings(), zone).prayer).toBe('dhuhr');
    expect(upcomingPrayer(AMMAN, at(today.sunrise, 1), settings(), zone).prayer).toBe('dhuhr');
  });

  it('treats a prayer as passed at its exact time', () => {
    expect(upcomingPrayer(AMMAN, today.asr, settings(), zone).prayer).toBe('maghrib');
  });

  it("returns tomorrow's Fajr after Isha", () => {
    const next = upcomingPrayer(AMMAN, at(today.isha, 10), settings(), zone);
    const tomorrow = prayerTimesForDate(AMMAN, { year: 2026, month: 11, day: 28 }, settings()).times;
    expect(next).toEqual({ prayer: 'fajr', time: tomorrow.fajr, isTomorrow: true });
  });
});

describe('countdownTo', () => {
  it('splits the remaining time and never goes negative', () => {
    const now = new Date(Date.UTC(2026, 10, 27, 10, 0, 0));
    expect(countdownTo(now, new Date(Date.UTC(2026, 10, 27, 12, 5, 9, 900)))).toEqual({ hours: 2, minutes: 5, seconds: 9, totalSeconds: 7509 });
    expect(countdownTo(now, new Date(Date.UTC(2026, 10, 27, 9)))).toEqual({ hours: 0, minutes: 0, seconds: 0, totalSeconds: 0 });
  });
});
