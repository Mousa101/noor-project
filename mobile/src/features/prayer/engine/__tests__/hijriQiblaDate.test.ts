import { addDays, distanceToKaabaKm, formatHijriArabic, hijriDateOf, KAABA, localDateOf, qiblaBearing, turnToQibla } from '..';

describe('hijriDateOf (Umm al-Qura via ICU)', () => {
  // The same dates were read from Hermes on the test phone (Android 16), so tests and device agree.
  it.each([
    [{ year: 2026, month: 2, day: 17 }, { year: 1447, month: 8, day: 29 }],
    [{ year: 2026, month: 2, day: 18 }, { year: 1447, month: 9, day: 1 }],
    [{ year: 2026, month: 3, day: 19 }, { year: 1447, month: 9, day: 30 }],
    [{ year: 2026, month: 3, day: 20 }, { year: 1447, month: 10, day: 1 }],
    [{ year: 2026, month: 11, day: 27 }, { year: 1448, month: 6, day: 17 }],
  ])('%j → %j', (gregorian, hijri) => {
    expect(hijriDateOf(gregorian)).toEqual(hijri);
  });

  it('applies the moon-sighting offset', () => {
    expect(hijriDateOf({ year: 2026, month: 2, day: 18 }, -1)).toEqual({ year: 1447, month: 8, day: 29 });
    expect(hijriDateOf({ year: 2026, month: 2, day: 17 }, 1)).toEqual({ year: 1447, month: 9, day: 1 });
  });

  it('formats in Arabic with the Hijri era', () => {
    const text = formatHijriArabic({ year: 2026, month: 2, day: 18 });
    expect(text).toContain('رمضان');
    expect(text).toContain('هـ');
  });
});

describe('localDateOf', () => {
  it('uses the given time zone, not the device zone', () => {
    const instant = new Date(Date.UTC(2026, 10, 27, 22, 30)); // 01:30 on the 28th in Amman (UTC+3)
    expect(localDateOf(instant, 'Asia/Amman')).toEqual({ year: 2026, month: 11, day: 28 });
    expect(localDateOf(instant, 'America/New_York')).toEqual({ year: 2026, month: 11, day: 27 });
  });

  it('adds days across month, year and leap-day boundaries', () => {
    expect(addDays({ year: 2026, month: 12, day: 31 }, 1)).toEqual({ year: 2027, month: 1, day: 1 });
    expect(addDays({ year: 2028, month: 2, day: 28 }, 1)).toEqual({ year: 2028, month: 2, day: 29 });
    expect(addDays({ year: 2026, month: 3, day: 1 }, -1)).toEqual({ year: 2026, month: 2, day: 28 });
  });
});

describe('Qibla', () => {
  /** Independent initial-bearing formula, used to cross-check the library. */
  const reference = (lat: number, lon: number) => {
    const r = (d: number) => (d * Math.PI) / 180;
    const y = Math.sin(r(KAABA.longitude - lon)) * Math.cos(r(KAABA.latitude));
    const x = Math.cos(r(lat)) * Math.sin(r(KAABA.latitude)) - Math.sin(r(lat)) * Math.cos(r(KAABA.latitude)) * Math.cos(r(KAABA.longitude - lon));
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  };

  it.each([
    ['Amman', 31.9539, 35.9106],
    ['London', 51.5074, -0.1278],
    ['Jakarta', -6.2088, 106.8456],
    ['New York', 40.7128, -74.006],
    ['Sydney', -33.8688, 151.2093],
  ])('bearing from %s matches the great-circle formula', (_city, latitude, longitude) => {
    const bearing = qiblaBearing({ latitude, longitude });
    expect(bearing).toBeGreaterThanOrEqual(0);
    expect(bearing).toBeLessThan(360);
    expect(bearing).toBeCloseTo(reference(latitude, longitude), 3);
  });

  it('measures distance: zero at the Kaaba, half the Earth at its antipode', () => {
    expect(distanceToKaabaKm(KAABA)).toBeCloseTo(0, 6);
    const antipode = { latitude: -KAABA.latitude, longitude: KAABA.longitude - 180 };
    expect(distanceToKaabaKm(antipode)).toBeCloseTo(Math.PI * 6371.0088, 0);
  });

  it('gives the shortest signed turn from the device heading', () => {
    expect(turnToQibla(158, 150)).toBe(8);
    expect(turnToQibla(10, 350)).toBe(20);
    expect(turnToQibla(350, 10)).toBe(-20);
    expect(turnToQibla(90, 270)).toBe(180);
    expect(turnToQibla(158, 158)).toBe(0);
  });
});
