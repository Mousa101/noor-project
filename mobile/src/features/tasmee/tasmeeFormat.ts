import type { TFunction } from 'i18next';
import { countForm } from '../adhkar/adhkarData';
import { arabicDigits } from '../home/homeModel';
import { daysAgo } from '../quran/quranStore';

export const num = (n: number) => arabicDigits(String(n));

/** "٣٠ آية", "آيتان", … */
export function ayatLabel(t: TFunction, n: number): string {
  return countForm(n, {
    one: t('quran.ayahOne'),
    two: t('quran.ayahTwo'),
    few: t('quran.ayahFew', { n: num(n) }),
    many: t('quran.ayahMany', { n: num(n) }),
  });
}

export function wordsLabel(t: TFunction, n: number): string {
  return countForm(n, {
    one: t('tasmee.wordOne'),
    two: t('tasmee.wordTwo'),
    few: t('tasmee.wordFew', { n: num(n) }),
    many: t('tasmee.wordMany', { n: num(n) }),
  });
}

/** "الآن", "منذ ٥ دقيقة", "منذ ساعتين"… for today; the Quran tab's day labels for earlier days. */
export function agoLabel(t: TFunction, at: number, now = Date.now()): string {
  const days = daysAgo(at, now);
  if (days === 0) {
    const minutes = Math.floor((now - at) / 60_000);
    if (minutes < 1) {
      return t('tasmee.agoNow');
    }
    const [n, unit] = minutes < 60 ? [minutes, 'Minute'] : [Math.floor(minutes / 60), 'Hour'];
    return countForm(n, {
      one: t(`tasmee.ago${unit}One`),
      two: t(`tasmee.ago${unit}Two`),
      few: t(`tasmee.ago${unit}Few`, { n: num(n) }),
      many: t(`tasmee.ago${unit}Many`, { n: num(n) }),
    });
  }
  if (days === 1) {
    return t('quran.yesterday');
  }
  if (days === 2) {
    return t('quran.twoDaysAgo');
  }
  return days <= 10 ? t('quran.daysAgo', { n: num(days) }) : t('quran.longAgo', { n: num(days) });
}

/** "الآية ٥", "الآيتين ٥ و٨", "الآيات ٥ و٨ و٩". */
export function ayahList(t: TFunction, ayahs: readonly number[]): string {
  if (ayahs.length === 1) {
    return t('tasmee.recOne', { a: num(ayahs[0]) });
  }
  if (ayahs.length === 2) {
    return t('tasmee.recTwo', { a: num(ayahs[0]), b: num(ayahs[1]) });
  }
  return t('tasmee.recMany', { list: ayahs.map(num).join(' و') });
}
