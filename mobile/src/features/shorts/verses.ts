import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { arabicDigits } from '../home/homeModel';
import { surah, verseKey } from '../quran/quranData';
import { cachedBooks, fetchTafsir, splitNotes } from '../tafsir/tafsirApi';
import { daysAgo } from '../quran/quranStore';
import { useTafsirPrefs } from '../tafsir/tafsirStore';

const num = (n: number) => arabicDigits(String(n));

/** "سورة البقرة • الآية ١٨٦", or a range within or across surahs. */
export function useVerseReference(from: number, to: number): string {
  const { t } = useTranslation();
  const a = verseKey(from);
  const b = verseKey(to);
  const name = surah(a.surah).nameArabic;
  if (from === to) {
    return t('shorts.verse', { name, n: num(a.ayah) });
  }
  return a.surah === b.surah
    ? t('shorts.verses', { name, from: num(a.ayah), to: num(b.ayah) })
    : t('shorts.versesAcross', { name, from: num(a.ayah), name2: surah(b.surah).nameArabic, to: num(b.ayah) });
}

/** "اليوم", "الأمس", "منذ يومين", "منذ ٣ أيام". */
export function useShortAge(when: string | number): string {
  const { t } = useTranslation();
  const days = daysAgo(typeof when === 'number' ? when : Date.parse(when));
  if (days <= 2) {
    return t(['quran.today', 'quran.yesterday', 'quran.twoDaysAgo'][days]);
  }
  return t(days <= 10 ? 'quran.daysAgo' : 'quran.longAgo', { n: num(days) });
}

export const verseIds = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/**
 * Commentary on a short's first verse from the reader's chosen book (screen 09), without the edition's bracketed
 * notes; null when the book has none, is not imported, or the device is offline with nothing cached.
 */
export function useCommentary(verseId: number, enabled: boolean): { author: string; text: string } | null {
  const sourceId = useTafsirPrefs(s => s.sourceId);
  const { data } = useQuery({
    queryKey: ['tafsir', sourceId, verseId],
    queryFn: () => fetchTafsir(sourceId, verseId),
    enabled,
    retry: 1,
    staleTime: Infinity,
  });
  const book = cachedBooks().find(b => b.id === sourceId);
  if (data?.kind !== 'entry' || !book) {
    return null;
  }
  const text = splitNotes(data.entry.text)
    .filter(p => !p.note)
    .map(p => p.text)
    .join('')
    .trim();
  return text ? { author: book.author, text } : null;
}
