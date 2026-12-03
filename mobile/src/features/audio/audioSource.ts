import { surah, verseIdOf, verseKey } from '../quran/quranData';
import type { Recording } from './reciters';

/**
 * Where a recording's audio lives (ADR-039). The player only asks a source for an ayah's URL; swapping the
 * provider (or moving to NOOR's own storage behind a CDN) changes this file, not the player. Audio is
 * streamed and never stored in SQL Server.
 */
export interface RecitationSource {
  ayahUrl(recording: Recording, verseId: number): string;
}

const pad3 = (n: number) => String(n).padStart(3, '0');

/** everyayah.com: `/data/<folder>/<sss><aaa>.mp3`, one file per ayah. */
export const everyayahSource: RecitationSource = {
  ayahUrl(recording, verseId) {
    const { surah: s, ayah } = verseKey(verseId);
    return `https://everyayah.com/data/${recording.providerKey}/${pad3(s)}${pad3(ayah)}.mp3`;
  },
};

export function sourceFor(recording: Recording): RecitationSource {
  switch (recording.provider) {
    case 'everyayah':
      return everyayahSource;
  }
}

/** The VerseIds of a surah, optionally from a given ayah. */
export function surahVerseIds(surahNumber: number, fromAyah = 1): number[] {
  const count = surah(surahNumber).ayahCount;
  const first = verseIdOf(surahNumber, 1);
  return Array.from({ length: count - fromAyah + 1 }, (_, i) => first + fromAyah - 1 + i);
}
