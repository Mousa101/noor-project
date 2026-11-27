#!/usr/bin/env node
// Builds mobile/src/assets/data/cities.json from GeoNames dumps (CC BY 4.0, https://www.geonames.org/).
// Usage: node tools/geodata/build-cities.mjs <dir with cities15000.txt, alternateNamesV2.txt, countryInfo.txt>
// See tools/geodata/README.md. Decision D-14 / ADR-029. No network access: download the files first.

import { createReadStream, readFileSync, writeFileSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const sourceDir = process.argv[2];
if (!sourceDir) {
  console.error('Usage: node tools/geodata/build-cities.mjs <geonames-dump-dir>');
  process.exit(2);
}

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outFile = join(repoRoot, 'mobile', 'src', 'assets', 'data', 'cities.json');

// --- countryInfo.txt: ISO code → { en, geonameId } -----------------------------------------------
const countries = new Map();
for (const line of readFileSync(join(sourceDir, 'countryInfo.txt'), 'utf8').split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const c = line.split('\t');
  countries.set(c[0], { en: c[4], geonameId: c[16], ar: null });
}

// --- Editorial overrides (ADR-030) ------------------------------------------------------------
// NOOR names Palestine: every place GeoNames assigns to IL is labelled PS, and the PS country name is fixed.
// This is a stated adaptation of the CC BY data (see README).
const COUNTRY_CODE_OVERRIDES = { IL: 'PS' };
const COUNTRY_NAME_OVERRIDES = { PS: { ar: 'فلسطين', en: 'Palestine' } };

// --- cities15000.txt ---------------------------------------------------------------------------
const cities = [];
for (const line of readFileSync(join(sourceDir, 'cities15000.txt'), 'utf8').split('\n')) {
  if (!line) continue;
  const c = line.split('\t');
  cities.push({
    id: c[0],
    en: c[1],
    lat: Number(c[4]),
    lon: Number(c[5]),
    cc: COUNTRY_CODE_OVERRIDES[c[8]] ?? c[8],
    population: Number(c[14]) || 0,
    tz: c[17],
    ar: null,
  });
}

// --- alternateNamesV2.txt: Arabic names for the cities and countries above ------------------------
// Columns: id, geonameid, isolanguage, name, isPreferred, isShort, isColloquial, isHistoric, from, to.
// Preference: preferred > not short > first seen. Colloquial and historic names are skipped.
const wanted = new Map();
for (const city of cities) wanted.set(city.id, city);
for (const country of countries.values()) if (country.geonameId) wanted.set(country.geonameId, country);
const rank = new Map();

const rl = createInterface({ input: createReadStream(join(sourceDir, 'alternateNamesV2.txt'), 'utf8'), crlfDelay: Infinity });
for await (const line of rl) {
  const tab1 = line.indexOf('\t');
  const tab2 = line.indexOf('\t', tab1 + 1);
  const tab3 = line.indexOf('\t', tab2 + 1);
  if (line.slice(tab2 + 1, tab3) !== 'ar') continue;
  const c = line.split('\t');
  const target = wanted.get(c[1]);
  if (!target || c[6] === '1' || c[7] === '1' || c[8] || c[9]) continue;
  const score = (c[4] === '1' ? 2 : 0) + (c[5] === '1' ? 0 : 1);
  if (!rank.has(c[1]) || score > rank.get(c[1])) {
    rank.set(c[1], score);
    target.ar = c[3].trim();
  }
}

// --- output ------------------------------------------------------------------------------------
cities.sort((a, b) => b.population - a.population || Number(a.id) - Number(b.id));
const timezones = [...new Set(cities.map(c => c.tz))].sort();
const tzIndex = new Map(timezones.map((tz, i) => [tz, i]));
const usedCountries = [...new Set(cities.map(c => c.cc))].sort();
for (const [cc, names] of Object.entries(COUNTRY_NAME_OVERRIDES)) {
  countries.set(cc, { ...countries.get(cc), ...names });
}
const round = n => Math.round(n * 1000) / 1000; // ≈ 100 m, ample for prayer times and Qibla

const output = {
  source: 'GeoNames cities15000 + alternateNamesV2 (Arabic) + countryInfo',
  license: 'CC BY 4.0',
  attribution: 'GeoNames (https://www.geonames.org/), CC BY 4.0',
  changes: 'Places listed by GeoNames under IL are labelled PS (Palestine); coordinates rounded to 0.001°; Arabic names selected from alternate names.',
  generated: new Date(statSync(join(sourceDir, 'cities15000.txt')).mtime).toISOString().slice(0, 10),
  format: 'cities: [geonameId, nameAr|null, nameEn, countryCode, lat, lon, timeZoneIndex, population], sorted by population',
  timezones,
  countries: Object.fromEntries(usedCountries.map(cc => [cc, [countries.get(cc)?.ar ?? null, countries.get(cc)?.en ?? cc]])),
  cities: cities.map(c => [Number(c.id), c.ar, c.en, c.cc, round(c.lat), round(c.lon), tzIndex.get(c.tz), c.population]),
};

writeFileSync(outFile, JSON.stringify(output) + '\n');
const withArabic = cities.filter(c => c.ar).length;
console.log(`${cities.length} cities (${withArabic} with an Arabic name), ${usedCountries.length} countries, ${timezones.length} time zones`);
console.log(`→ ${outFile} (${(statSync(outFile).size / 1024 / 1024).toFixed(2)} MB)`);
