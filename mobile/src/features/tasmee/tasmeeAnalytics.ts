/**
 * Screen 41, the memorization summary (design/mobile/screens/41-tasmee-mastery-summary), pure logic. ADR-040:
 * nothing is judged. An ayah is "mastered" when its latest test was recited without revealing a word (as on 34),
 * and it "needs attention" when its latest test needed words revealed. Everything comes from sessions stored on
 * this device.
 */
import { JUZ_COUNT, PAGE_COUNT, VERSE_COUNT, juzOf, pageOf, surah as findSurah, surahs, verseIdOf } from '../quran/quranData';
import { startOfWeek } from './tasmeeHistory';
import { type ActiveSession, type AyahOutcome, type SessionResult, elapsed, surahMastery } from './tasmeeModel';

interface VerseState {
  outcome: AyahOutcome;
  /** When the latest test of this ayah finished. */
  lastAt: number;
  /** Sessions in which words of this ayah were revealed. */
  reviewCount: number;
}

/** Each tested ayah's latest outcome, by `VerseId`. `results` are newest first. */
export function verseStates(results: readonly SessionResult[]): Map<number, VerseState> {
  const map = new Map<number, VerseState>();
  for (const r of results) {
    r.ayahs.forEach((ayah, i) => {
      const id = verseIdOf(r.surah, ayah);
      const outcome = r.outcomes[i];
      const seen = map.get(id);
      if (!seen) {
        map.set(id, { outcome, lastAt: r.finishedAt, reviewCount: outcome === 'review' ? 1 : 0 });
      } else if (outcome === 'review') {
        seen.reviewCount += 1;
      }
    });
  }
  return map;
}

let unitSizes: { juz: number[]; page: number[] } | null = null;
/** Verses per juz and per page (index 1…30, 1…604). */
function sizes() {
  if (!unitSizes) {
    const juz = new Array<number>(JUZ_COUNT + 1).fill(0);
    const page = new Array<number>(PAGE_COUNT + 1).fill(0);
    for (let id = 1; id <= VERSE_COUNT; id++) {
      juz[juzOf(id)] += 1;
      page[pageOf(id)] += 1;
    }
    unitSizes = { juz, page };
  }
  return unitSizes;
}

/**
 * The summary card: surahs, juz and pages whose every ayah is mastered; "ثبات", the share of tested ayat whose
 * latest test was recited without help; and the total time spent reciting.
 */
export function masterySummary(results: readonly SessionResult[]) {
  const states = verseStates(results);
  const juz = new Array<number>(JUZ_COUNT + 1).fill(0);
  const page = new Array<number>(PAGE_COUNT + 1).fill(0);
  let mastered = 0;
  states.forEach((s, id) => {
    if (s.outcome === 'recited') {
      mastered += 1;
      juz[juzOf(id)] += 1;
      page[pageOf(id)] += 1;
    }
  });
  const full = (counts: number[], totals: number[]) => counts.filter((c, i) => i > 0 && c > 0 && c === totals[i]).length;
  const surahCount = surahs().filter(s => surahMastery(results, s.number).percent === 100).length;
  return {
    surahs: surahCount,
    juz: full(juz, sizes().juz),
    pages: full(page, sizes().page),
    stability: states.size === 0 ? 0 : Math.round((mastered / states.size) * 100),
    totalMinutes: Math.round(results.reduce((a, r) => a + r.durationMs, 0) / 60_000),
  };
}

export type Period = 'daily' | 'weekly' | 'monthly';

/** Today's prayer times, for the daily view's split by prayer (فجر … وتر). */
export interface DayTimes {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
}

/** Bar labels, as i18n keys under `tasmee.`. */
export const PERIOD_LABELS: Record<Period, string[]> = {
  daily: ['barFajr', 'barDuha', 'barDhuhr', 'barAsr', 'barMaghrib', 'barIsha', 'barWitr'],
  weekly: ['barSat', 'barSun', 'barMon', 'barTue', 'barWed', 'barThu', 'barFri'],
  monthly: ['barWeek', 'barWeek', 'barWeek', 'barWeek', 'barWeek'],
};

const startOfDay = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Time spent reciting, as (when it ended, how long): finished sessions plus the one in progress. */
function entries(results: readonly SessionResult[], active: ActiveSession | null, now: number) {
  const list = results.map(r => ({ at: r.finishedAt, ms: r.durationMs }));
  if (active) {
    list.push({ at: active.updatedAt, ms: elapsed(active, now) });
  }
  return list.filter(e => e.at <= now);
}

/** Which prayer period a moment today falls in: 0 فجر … 5 عشاء, 6 وتر (midnight to Fajr). */
function prayerPeriod(at: number, times: DayTimes): number {
  const order = [times.fajr, times.sunrise, times.dhuhr, times.asr, times.maghrib, times.isha];
  if (at < order[0].getTime()) {
    return 6;
  }
  let i = 0;
  while (i + 1 < order.length && at >= order[i + 1].getTime()) {
    i += 1;
  }
  return i;
}

/**
 * "نشاط المراجعة": minutes spent today (by prayer period; no bars without prayer times), this week (Saturday to
 * Friday) or this month (by week: days 1–7, 8–14, …). A session counts where it ended.
 */
export function activity(
  results: readonly SessionResult[],
  active: ActiveSession | null,
  period: Period,
  now: number,
  times: DayTimes | null,
): { minutes: number; bars: number[] } {
  const d = new Date(now);
  const from =
    period === 'daily' ? startOfDay(now) : period === 'weekly' ? startOfWeek(now) : new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const size = period === 'monthly' ? Math.ceil(daysInMonth / 7) : 7;
  const ms = new Array<number>(size).fill(0);
  let total = 0;
  for (const e of entries(results, active, now)) {
    if (e.at < from) {
      continue;
    }
    total += e.ms;
    if (period === 'daily') {
      if (times) {
        ms[prayerPeriod(e.at, times)] += e.ms;
      }
    } else if (period === 'weekly') {
      ms[Math.min(6, Math.floor((startOfDay(e.at) - from) / 86_400_000 + 0.5))] += e.ms;
    } else {
      ms[Math.floor((new Date(e.at).getDate() - 1) / 7)] += e.ms;
    }
  }
  return {
    minutes: Math.floor(total / 60_000),
    bars: period === 'daily' && !times ? [] : ms.map(m => m / 60_000),
  };
}

/** Days in a row with at least one finished session, counting back from today (or yesterday, if none yet today). */
export function streakDays(results: readonly SessionResult[], now: number): number {
  const days = new Set(results.map(r => startOfDay(r.finishedAt)));
  let day = startOfDay(now);
  if (!days.has(day)) {
    day = startOfDay(day - 12 * 3_600_000);
  }
  let count = 0;
  while (days.has(day)) {
    count += 1;
    day = startOfDay(day - 12 * 3_600_000);
  }
  return count;
}

/** "هدف السورة الحالية": the surah of the session in progress, else of the latest session. */
export function currentSurahGoal(results: readonly SessionResult[], active: ActiveSession | null) {
  const number = active?.config.surah ?? results[0]?.surah;
  if (number === undefined) {
    return null;
  }
  const total = findSurah(number).ayahCount;
  const mastered = [...verseStates(results.filter(r => r.surah === number)).values()].filter(s => s.outcome === 'recited').length;
  return { surah: number, mastered, total, percent: Math.round((mastered / total) * 100) };
}

/**
 * "تحتاج إلى عنايتك": ayat whose latest test needed words revealed, those revealed in the most sessions first,
 * then the most recent.
 */
export function needsAttention(results: readonly SessionResult[], limit = 5) {
  const list: { verseId: number; reviewCount: number; lastAt: number }[] = [];
  verseStates(results).forEach((s, verseId) => {
    if (s.outcome === 'review') {
      list.push({ verseId, reviewCount: s.reviewCount, lastAt: s.lastAt });
    }
  });
  return list.sort((a, b) => b.reviewCount - a.reviewCount || b.lastAt - a.lastAt || a.verseId - b.verseId).slice(0, limit);
}
