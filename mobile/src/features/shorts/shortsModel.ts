import { arabicDigits } from '../home/homeModel';
import { nameKey } from '../quran/quranData';
import type { Series, Topic } from './shortsApi';

/** Arabic count form of an i18n key: One, Two, Few (3–10 and the like) or Many. */
export function countForm(n: number): 'One' | 'Two' | 'Few' | 'Many' {
  if (n === 1) {
    return 'One';
  }
  if (n === 2) {
    return 'Two';
  }
  const rest = n % 100;
  return rest >= 3 && rest <= 10 ? 'Few' : 'Many';
}

/** A view counts after this much playback (or at the end of a shorter clip). */
export const VIEW_SECONDS = 3;

/** "٩٥٠", "١٤٫٢ ألف", "٣ مليون": one decimal at most, rounded down so a count is never overstated. */
export function compactCount(n: number): string {
  const [unit, name] = n >= 1_000_000 ? [1_000_000, ' مليون'] : n >= 1000 ? [1000, ' ألف'] : [1, ''];
  const value = unit === 1 ? n : Math.floor((n * 10) / unit) / 10;
  return arabicDigits(String(value).replace('.', '٫')) + name;
}

/** Whole minutes, rounded, at least one. */
export const minutes = (ms: number) => Math.max(1, Math.round(ms / 60_000));

/** "٠:١٨" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return arabicDigits(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
}

/** Series of a topic (null = all) whose title, description, badge or topic name matches the search. */
export function filterSeries(list: readonly Series[], topics: readonly Topic[], topic: string | null, query: string): Series[] {
  const q = nameKey(query);
  return list.filter(s => {
    if (topic && s.topicCode !== topic) {
      return false;
    }
    const topicName = topics.find(t => t.code === s.topicCode)?.nameArabic ?? '';
    return !q || [s.title, s.description ?? '', s.badge ?? '', topicName].some(text => nameKey(text).includes(q));
  });
}

/** Position on the RTL timeline (it fills from the right): 0 at the right edge, 1 at the left. */
export function timelineRatio(locationX: number, width: number): number {
  return width > 0 ? Math.min(1, Math.max(0, 1 - locationX / width)) : 0;
}
