import type { TFunction } from 'i18next';
import { countForm } from '../adhkar/adhkarData';
import { arabicDigits, formatClock } from '../home/homeModel';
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

/** "٨ د ٢٤ ث" (design 40). */
export function durationLabel(t: TFunction, ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return t('tasmee.durationShort', { m: num(Math.floor(total / 60)), s: num(total % 60).padStart(2, '٠') });
}

const weekdayFormat = new Intl.DateTimeFormat('ar-u-nu-arab', { weekday: 'long' });
const dateFormat = new Intl.DateTimeFormat('ar-u-ca-gregory-nu-arab', { day: 'numeric', month: 'long' });

/** "اليوم • ٠٦:١٥ ص", "أمس • …", "السبت • …" within the week, then the date. */
export function dayTimeLabel(t: TFunction, at: number, now = Date.now()): string {
  const days = daysAgo(at, now);
  const when = new Date(at);
  const day =
    days === 0 ? t('tasmee.today') : days === 1 ? t('tasmee.yesterday') : days < 7 ? weekdayFormat.format(when) : dateFormat.format(when);
  return `${day} • ${formatClock(when)}`;
}

/** "كلمة مكشوفة", "كلمتان مكشوفتان", "٣ كلمات مكشوفة"… (design 40's error count; ADR-040: nothing is judged). */
export function revealedLabel(t: TFunction, n: number): string {
  return countForm(n, {
    one: t('tasmee.revealedOne'),
    two: t('tasmee.revealedTwo'),
    few: t('tasmee.revealedFew', { n: num(n) }),
    many: t('tasmee.revealedMany', { n: num(n) }),
  });
}

/** "أتممت ٦ جلسات هذا الأسبوع". */
export function weekSessionsLabel(t: TFunction, n: number): string {
  if (n === 0) {
    return t('tasmee.historyWeekNone');
  }
  const sessions = countForm(n, {
    one: t('tasmee.sessionOne'),
    two: t('tasmee.sessionTwo'),
    few: t('tasmee.sessionFew', { n: num(n) }),
    many: t('tasmee.sessionMany', { n: num(n) }),
  });
  return t('tasmee.historyWeek', { sessions });
}

type Unit = 'surah' | 'juz' | 'page' | 'minute' | 'hour' | 'day' | 'session';

/** "سورتان", "٣ أجزاء", "١٢ صفحة"… for the counted units of 40 and 41. */
export function countLabel(t: TFunction, unit: Unit, n: number): string {
  return countForm(n, {
    one: t(`tasmee.${unit}One`),
    two: t(`tasmee.${unit}Two`),
    few: t(`tasmee.${unit}Few`, { n: num(n) }),
    many: t(`tasmee.${unit}Many`, { n: num(n) }),
  });
}

/** Minutes below an hour, whole hours from there ("٢٥ دقيقة", "١٨ ساعة"). */
export function timeAmount(t: TFunction, minutes: number): string {
  return minutes < 60 ? countLabel(t, 'minute', minutes) : countLabel(t, 'hour', Math.floor(minutes / 60));
}
