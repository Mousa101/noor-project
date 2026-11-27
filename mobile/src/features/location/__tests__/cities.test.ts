import { cityById, cityDisplayName, countryName, nearestCity, normalizeForSearch, searchCities } from '../cities';

describe('city table (GeoNames)', () => {
  it('contains the four popular cities linked on screen 32 with the design’s Arabic names', () => {
    expect([104515, 108410, 360630, 292223].map(id => cityDisplayName(cityById(id)!))).toEqual([
      'مكة المكرمة',
      'الرياض',
      'القاهرة',
      'دبي',
    ]);
  });

  it('carries each city’s time zone', () => {
    expect(cityById(104515)!.timeZone).toBe('Asia/Riyadh');
    expect(cityById(250441)!.timeZone).toBe('Asia/Amman');
  });
});

describe('country names (ADR-030)', () => {
  it('names Palestine for Jerusalem, Gaza and every place GeoNames lists under IL', () => {
    for (const id of [281184, 7303419, 281133, 294801]) {
      expect(cityById(id)!.countryCode).toBe('PS');
    }
    expect(countryName('PS')).toBe('فلسطين');
    expect(countryName('IL')).toBe('IL'); // no such country in the table
  });

  it('uses Arabic country names', () => {
    expect(countryName('JO')).toBe('الأردن');
  });
});

describe('normalizeForSearch', () => {
  it('folds Arabic spelling variants and diacritics', () => {
    expect(normalizeForSearch('عَمّان')).toBe(normalizeForSearch('عمان'));
    expect(normalizeForSearch('إربد')).toBe('اربد');
    expect(normalizeForSearch('المدينة المنورة')).toBe('المدينه المنوره');
    expect(normalizeForSearch('مـكـة')).toBe('مكه');
  });

  it('folds Latin case, accents and apostrophes', () => {
    expect(normalizeForSearch('Ta’if')).toBe('taif');
    expect(normalizeForSearch('Sulţānah')).toBe('sultanah');
  });
});

describe('searchCities', () => {
  it('finds a city by Arabic name without diacritics or hamza', () => {
    expect(searchCities('عمان').map(c => c.id)).toContain(250441);
    expect(searchCities('اربد')[0].id).toBe(248946);
  });

  it('finds a city by English name, case-insensitively', () => {
    expect(searchCities('makkah')[0].id).toBe(104515);
  });

  it('lists prefix matches before substring matches, larger cities first', () => {
    const startsWithRi = (c: { nameEn: string; nameAr: string | null }) =>
      normalizeForSearch(c.nameEn).startsWith('ri') || normalizeForSearch(c.nameAr ?? '').startsWith('ri');
    const results = searchCities('ri');
    const firstSubstring = results.findIndex(c => !startsWithRi(c));
    const prefixBlock = firstSubstring < 0 ? results : results.slice(0, firstSubstring);
    expect(prefixBlock.length).toBeGreaterThan(0);
    expect(results.slice(prefixBlock.length).every(c => !startsWithRi(c))).toBe(true);
    const populations = prefixBlock.map(c => c.population);
    expect([...populations].sort((a, b) => b - a)).toEqual(populations);
    expect(searchCities('riya')[0].nameEn).toBe('Riyadh');
  });

  it('needs at least two characters and respects the limit', () => {
    expect(searchCities('ع')).toEqual([]);
    expect(searchCities('al', 5)).toHaveLength(5);
  });
});

describe('nearestCity', () => {
  it('names a point by the closest listed city', () => {
    const { city, distanceKm } = nearestCity({ latitude: 31.96, longitude: 35.94 });
    expect(city.id).toBe(250441); // Amman
    expect(distanceKm).toBeLessThan(5);
  });

  it('handles the antimeridian', () => {
    const { city, distanceKm } = nearestCity({ latitude: -18.14, longitude: 178.44 }); // Suva, Fiji
    expect(city.countryCode).toBe('FJ');
    expect(distanceKm).toBeLessThan(30);
  });
});
