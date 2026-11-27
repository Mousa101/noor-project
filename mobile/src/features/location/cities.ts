import type { GeoPoint } from '../prayer/engine';

/**
 * Offline city list (D-14, ADR-029): GeoNames cities15000 with Arabic names, CC BY 4.0, built by
 * tools/geodata/build-cities.mjs. Used for the manual city choice and to name a GPS position on the device,
 * so the user's location never leaves the phone.
 */
export interface City {
  id: number;
  nameAr: string | null;
  nameEn: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  population: number;
}

type CityRow = [number, string | null, string, string, number, number, number, number];
interface CitiesFile {
  attribution: string;
  timezones: string[];
  countries: Record<string, [string | null, string]>;
  cities: CityRow[];
}

interface Index {
  file: CitiesFile;
  cities: City[];
  byId: Map<number, City>;
  /** Normalised Arabic and English names per city, same order as `cities`. */
  keys: [string, string][];
}

let index: Index | null = null;

/** Loaded on first use: the table is ~2 MB and most screens never need it. */
function load(): Index {
  if (!index) {
    const file = require('../../assets/data/cities.json') as CitiesFile;
    const cities = file.cities.map(
      ([id, nameAr, nameEn, countryCode, latitude, longitude, tz, population]): City => ({
        id,
        nameAr,
        nameEn,
        countryCode,
        latitude,
        longitude,
        timeZone: file.timezones[tz],
        population,
      }),
    );
    index = {
      file,
      cities,
      byId: new Map(cities.map(c => [c.id, c])),
      keys: cities.map(c => [normalizeForSearch(c.nameAr ?? ''), normalizeForSearch(c.nameEn)]),
    };
  }
  return index;
}

export const GEONAMES_ATTRIBUTION = 'GeoNames (geonames.org), CC BY 4.0';

/**
 * Folds spelling variants for matching only (never for display): Arabic diacritics and tatweel removed,
 * alef forms → ا, ة → ه, ى/ئ → ي, ؤ → و; Latin lower-cased without accents or apostrophes.
 */
export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ًͯ-ٰٟـ'’`ʻʼ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function cityById(id: number): City | undefined {
  return load().byId.get(id);
}

/** Arabic country name (English when GeoNames has none). Places GeoNames lists under IL are Palestine (ADR-030). */
export function countryName(countryCode: string): string {
  const names = load().file.countries[countryCode];
  return names ? names[0] ?? names[1] : countryCode;
}

/** Arabic name when GeoNames has one, otherwise the English name. */
export function cityDisplayName(city: City): string {
  return city.nameAr ?? city.nameEn;
}

/** Cities whose Arabic or English name starts with the query first, then those containing it; larger cities first. */
export function searchCities(query: string, limit = 30): City[] {
  const q = normalizeForSearch(query);
  if (q.length < 2) {
    return [];
  }

  const { cities, keys } = load();
  const prefix: City[] = [];
  const contains: City[] = [];
  for (let i = 0; i < cities.length && prefix.length < limit; i++) {
    const [ar, en] = keys[i];
    if (ar.startsWith(q) || en.startsWith(q)) {
      prefix.push(cities[i]);
    } else if (contains.length < limit && (ar.includes(q) || en.includes(q))) {
      contains.push(cities[i]);
    }
  }
  return [...prefix, ...contains].slice(0, limit);
}

export interface NearestCity {
  city: City;
  distanceKm: number;
}

/** Closest listed city (population ≥ 15,000) to a point. Linear scan over ~34k rows: a few ms. */
export function nearestCity(point: GeoPoint): NearestCity {
  const { cities } = load();
  const toRad = Math.PI / 180;
  const cosLat = Math.cos(point.latitude * toRad);
  let best = cities[0];
  let bestScore = Number.POSITIVE_INFINITY;
  for (const city of cities) {
    const dLat = city.latitude - point.latitude;
    let dLon = Math.abs(city.longitude - point.longitude);
    if (dLon > 180) {
      dLon = 360 - dLon;
    }
    const score = dLat * dLat + dLon * cosLat * (dLon * cosLat);
    if (score < bestScore) {
      bestScore = score;
      best = city;
    }
  }
  return { city: best, distanceKm: haversineKm(point, best) };
}

function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * toRad;
  const dLon = (b.longitude - a.longitude) * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * toRad) * Math.cos(b.latitude * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}
