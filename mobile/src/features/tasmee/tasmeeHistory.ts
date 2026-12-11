/**
 * Screen 40, the Tasmee' history (design/mobile/screens/40-tasmee-history), pure logic. ADR-040 rules out
 * judging recitation, so the design's "أخطاء" are the words the user revealed by hand, and its "الإتقان" is the
 * share of tested ayat recited without revealing a word. Both are self-reported.
 */
import { searchSurahs } from '../quran/quranData';
import { type SessionResult, isReviewed, recitedCount } from './tasmeeModel';

/** The chips on 40: "الكل", "بحاجة لمراجعة", "تمت المراجعة", and sessions where words were revealed. */
export type HistoryFilter = 'all' | 'pending' | 'reviewed' | 'revealed';

const ARABIC_DIGITS = /[٠-٩]/g;
const latinDigits = (s: string) => s.replace(ARABIC_DIGITS, d => String(d.charCodeAt(0) - 0x0660));

/**
 * The search box ("ابحث باسم السورة أو نطاق الآيات"): a surah name or number, as on the Quran tab, or an ayah
 * number that falls in the session's range.
 */
export function matchesQuery(r: SessionResult, query: string): boolean {
  const q = latinDigits(query.trim());
  if (!q) {
    return true;
  }
  if (/^\d+$/.test(q)) {
    const n = Number(q);
    if (r.surah === n || (n >= r.from && n <= r.to)) {
      return true;
    }
  }
  return searchSurahs(q).some(s => s.number === r.surah);
}

export function matchesFilter(r: SessionResult, filter: HistoryFilter): boolean {
  switch (filter) {
    case 'pending':
      return !isReviewed(r);
    case 'reviewed':
      return isReviewed(r);
    case 'revealed':
      return r.revealedWords > 0;
    default:
      return true;
  }
}

export function filterHistory(results: readonly SessionResult[], filter: HistoryFilter, query: string): SessionResult[] {
  return results.filter(r => matchesFilter(r, filter) && matchesQuery(r, query));
}

/** Share of the tested ayat that were recited without revealing a word, 0–100. */
export function accuracyPercent(r: SessionResult): number {
  return r.ayahs.length === 0 ? 0 : Math.round((recitedCount(r) / r.ayahs.length) * 100);
}

/** Midnight at the start of the week containing `now`. The week starts on Saturday, as in Arabic calendars. */
export function startOfWeek(now: number): number {
  const d = new Date(now);
  const sinceSaturday = (d.getDay() + 1) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - sinceSaturday).getTime();
}

/**
 * The summary card on 40: sessions finished this week, the share of every tested ayah that was recited without
 * revealing a word (the ring), reviewed and pending sessions, and the total time.
 */
export function historyStats(results: readonly SessionResult[], now: number) {
  const weekStart = startOfWeek(now);
  let tested = 0;
  let recited = 0;
  let reviewed = 0;
  let totalMs = 0;
  let weekSessions = 0;
  for (const r of results) {
    tested += r.ayahs.length;
    recited += recitedCount(r);
    totalMs += r.durationMs;
    if (isReviewed(r)) {
      reviewed += 1;
    }
    if (r.finishedAt >= weekStart && r.finishedAt <= now) {
      weekSessions += 1;
    }
  }
  return {
    weekSessions,
    percent: tested === 0 ? 0 : Math.round((recited / tested) * 100),
    reviewed,
    pending: results.length - reviewed,
    totalMinutes: Math.round(totalMs / 60_000),
  };
}

/** The ayat where words were revealed, with how many, for "تفاصيل الملاحظات". */
export function revealNotes(r: SessionResult): { ayah: number; words: number }[] {
  return r.ayahs.map((ayah, i) => ({ ayah, words: r.revealedPerAyah[i] ?? 0 })).filter(n => n.words > 0);
}
