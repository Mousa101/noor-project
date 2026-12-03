/**
 * The bundled Quran text: Tanzil Uthmani (Hafs), verbatim (ADR-026, ADR-037), exported from a sealed and
 * validated QuranText package by `tools/quran/export-mobile.mjs`. Never edit `quran.json` by hand, and never
 * change verse text here (CLAUDE.md rule 1; Tanzil's terms forbid changes). VerseIds are frozen (rule 2).
 */
export interface Surah {
  number: number;
  nameArabic: string;
  nameTransliterated: string;
  revelationType: 'Makki' | 'Madani';
  ayahCount: number;
}

interface QuranFile {
  packageId: string;
  version: string;
  packageSha256: string;
  riwayah: 'Hafs';
  attribution: string;
  notice: string;
  surahs: Surah[];
  divisions: {
    juz: number[];
    hizbQuarters: number[];
    pages: number[];
    sajdas: { verseId: number; type: 'Recommended' | 'Obligatory' }[];
  };
  verses: string[];
}

export const VERSE_COUNT = 6236;
export const PAGE_COUNT = 604;
export const JUZ_COUNT = 30;
export const HIZB_COUNT = 60;

let cache: { file: QuranFile; firstVerse: number[] } | null = null;

function load() {
  if (!cache) {
    const file = require('../../assets/data/quran.json') as QuranFile;
    const firstVerse: number[] = [];
    let next = 1;
    for (const s of file.surahs) {
      firstVerse[s.number] = next;
      next += s.ayahCount;
    }
    cache = { file, firstVerse };
  }
  return cache;
}

/** Tanzil's attribution and copyright notice, for the about/licences page (26) and shared verses. */
export function quranSource() {
  const { file } = load();
  return { attribution: file.attribution, notice: file.notice, packageSha256: file.packageSha256, version: file.version };
}

export function surahs(): Surah[] {
  return load().file.surahs;
}

export function surah(n: number): Surah {
  return load().file.surahs[n - 1];
}

/** VerseId of "surah:ayah" (frozen, 1–6236). */
export function verseIdOf(surahNumber: number, ayah: number): number {
  return load().firstVerse[surahNumber] + ayah - 1;
}

/** The verse key ("s:a") of a VerseId. */
export function verseKey(verseId: number): { surah: number; ayah: number } {
  const { firstVerse } = load();
  let lo = 1;
  let hi = 114;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (firstVerse[mid] <= verseId) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return { surah: lo, ayah: verseId - firstVerse[lo] + 1 };
}

/** The verse text exactly as Tanzil publishes it. */
export function verseText(verseId: number): string {
  return load().file.verses[verseId - 1];
}

/** 1-based index of the division (juz, quarter, page) that contains the verse. */
function divisionOf(starts: readonly number[], verseId: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (starts[mid] <= verseId) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo + 1;
}

export function pageOf(verseId: number): number {
  return divisionOf(load().file.divisions.pages, verseId);
}

export function juzOf(verseId: number): number {
  return divisionOf(load().file.divisions.juz, verseId);
}

/** Hizb (1–60) from the hizb quarter (four quarters per hizb). */
export function hizbOf(verseId: number): number {
  return Math.ceil(divisionOf(load().file.divisions.hizbQuarters, verseId) / 4);
}

/** VerseIds on a Madani page (Tanzil's page starts). */
export function pageVerses(page: number): number[] {
  const starts = load().file.divisions.pages;
  const from = starts[page - 1];
  const to = page < PAGE_COUNT ? starts[page] - 1 : VERSE_COUNT;
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

export function surahStartPage(n: number): number {
  return pageOf(verseIdOf(n, 1));
}

export function isSajda(verseId: number): boolean {
  return load().file.divisions.sajdas.some(s => s.verseId === verseId);
}

const SHADDA = /ّ/g;
const BASMALA_WORDS = 4;

/**
 * Layout only: in the Mushaf the basmala of surahs 2–114 (except 9) stands on its own line above verse 1, while
 * Tanzil's text carries it at the start of verse 1. When the first four words are the basmala (compared with
 * 1:1, ignoring shadda, since 95 and 97 write "بِّسْمِ"), they are shown as the header line, in the surah's own
 * wording, and the rest as the verse. The text itself is never changed.
 */
export function splitBasmala(verseId: number): { basmala: string | null; rest: string } {
  const text = verseText(verseId);
  const { surah: s, ayah } = verseKey(verseId);
  if (ayah !== 1 || s === 1 || s === 9) {
    return { basmala: null, rest: text };
  }
  const words = text.split(' ');
  const head = words.slice(0, BASMALA_WORDS).join(' ');
  if (head.replace(SHADDA, '') !== verseText(1).replace(SHADDA, '') || words.length <= BASMALA_WORDS) {
    return { basmala: null, rest: text };
  }
  return { basmala: head, rest: words.slice(BASMALA_WORDS).join(' ') };
}

/** Search key for surah names: diacritics removed, alef/ya/ta marbuta folded, Arabic-Indic digits to Latin. */
export function nameKey(text: string): string {
  return text
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/^سوره\s+/, '')
    .toLowerCase()
    .trim();
}

/** Surahs matching a name (Arabic or transliterated, diacritics ignored) or a number. */
export function searchSurahs(query: string): Surah[] {
  const q = nameKey(query);
  if (!q) {
    return surahs();
  }
  if (/^\d+$/.test(q)) {
    const n = Number(q);
    return n >= 1 && n <= 114 ? [surah(n)] : [];
  }
  return surahs().filter(s => nameKey(s.nameArabic).includes(q) || nameKey(s.nameTransliterated).includes(q));
}
