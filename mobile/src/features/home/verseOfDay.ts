import { verseIdOf } from '../quran/quranData';

/**
 * The verses shown in turn on Home (01), one a day. Choosing them is an editorial decision, so the list holds only
 * verses that the approved designs themselves show (01, 02, 08, 09, 15); the product owner extends it. The text always
 * comes from the Quran package, whole verses only.
 */
const VERSES: readonly (readonly [surah: number, ayah: number])[] = [
  [2, 186],
  [13, 28],
  [18, 10],
  [2, 152],
  [18, 58],
  [18, 1],
];

/** The VerseId for a calendar day ("2026-12-14"); the same all day, the next one tomorrow. */
export function verseOfDay(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const [surah, ayah] = VERSES[Math.floor(Date.UTC(y, m - 1, d) / 86_400_000) % VERSES.length];
  return verseIdOf(surah, ayah);
}
