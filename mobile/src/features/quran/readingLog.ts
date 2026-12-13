import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';
import { PAGE_COUNT } from './quranData';

/** A Mushaf page counts as read once it has been on screen this long: long enough not to count leafing through. */
export const READ_AFTER_MS = 15_000;
/** Most time one stay on a page adds: a phone left open on a page is not reading. */
export const PAGE_TIME_LIMIT_MS = 10 * 60_000;
/** The daily wird, in pages: the design's ten, changed on 25. */
export const DEFAULT_WIRD = 10;
export const MAX_WIRD = 100;
const WEEK = 7;

/** "2026-12-13" on the device's calendar. */
export function dayKey(at: number): string {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export type ReadingDays = Readonly<Record<string, readonly number[]>>;

interface Khatmah {
  /** Different pages read since the last khatmah was finished, in any order. */
  pages: number[];
  completed: number;
}

interface ReadingLogState {
  /** Pages read on each day, each page once a day. On this device only (sync is Phase 4). */
  days: Record<string, number[]>;
  /** Time with the Mushaf open, per day. */
  timeMs: Record<string, number>;
  /** Visits to the Mushaf in which at least one page was read. */
  sessions: number;
  khatmah: Khatmah;
  /** Pages a day the reader aims for. */
  wird: number;
  pageRead: (page: number, now?: number) => void;
  sessionRead: () => void;
  timeRead: (ms: number, now?: number) => void;
  setWird: (pages: number) => void;
}

const distinct = (days: ReadingDays) => [...new Set(Object.values(days).flat())];

/** What was read and when, for the profile (27) and the Quran journey (25). Starts on 2026-12-13. */
export const useReadingLog = create<ReadingLogState>()(
  persist(
    set => ({
      days: {},
      timeMs: {},
      sessions: 0,
      khatmah: { pages: [], completed: 0 },
      wird: DEFAULT_WIRD,
      pageRead: (page, now = Date.now()) =>
        set(s => {
          const key = dayKey(now);
          const today = s.days[key] ?? [];
          if (today.includes(page)) {
            return s;
          }
          const pages = s.khatmah.pages.includes(page) ? s.khatmah.pages : [...s.khatmah.pages, page];
          return {
            days: { ...s.days, [key]: [...today, page] },
            khatmah: pages.length === PAGE_COUNT ? { pages: [], completed: s.khatmah.completed + 1 } : { ...s.khatmah, pages },
          };
        }),
      sessionRead: () => set(s => ({ sessions: s.sessions + 1 })),
      timeRead: (ms, now = Date.now()) =>
        set(s => {
          const key = dayKey(now);
          return { timeMs: { ...s.timeMs, [key]: (s.timeMs[key] ?? 0) + Math.max(0, Math.min(ms, PAGE_TIME_LIMIT_MS)) } };
        }),
      setWird: pages => set({ wird: Math.max(1, Math.min(MAX_WIRD, Math.round(pages))) }),
    }),
    {
      name: 'noor.readingLog.v1',
      storage: createJSONStorage(() => zustandKvStorage),
      // The first logs had only `days`: their pages count towards the first khatmah.
      merge: (stored, initial) => {
        const saved = (stored ?? {}) as Partial<ReadingLogState>;
        return { ...initial, ...saved, khatmah: saved.khatmah ?? { pages: distinct(saved.days ?? {}), completed: 0 } };
      },
    },
  ),
);

/** Records the page on screen: read after a while, and the time spent, while the reader is in front and the app open. */
export function useReadingRecorder(page: number, focused: boolean): void {
  const counted = useRef(false);
  useEffect(() => {
    if (!focused) {
      return;
    }
    const log = useReadingLog.getState();
    let since: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const start = () => {
      since = Date.now();
      timer = setTimeout(() => {
        log.pageRead(page);
        if (!counted.current) {
          counted.current = true;
          log.sessionRead();
        }
      }, READ_AFTER_MS);
    };
    const stop = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (since !== null) {
        const spent = Date.now() - since;
        since = null;
        if (spent >= READ_AFTER_MS) {
          log.timeRead(spent);
        }
      }
    };
    if (AppState.currentState !== 'background') {
      start();
    }
    const sub = AppState.addEventListener('change', state => {
      stop();
      if (state === 'active') {
        start();
      }
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [page, focused]);
}

/** Pages read over all days; a page read again on another day counts again. */
export function pagesRead(days: ReadingDays): number {
  return Object.values(days).reduce((sum, pages) => sum + pages.length, 0);
}

/** Noon of the day `back` days before `now`: no daylight-saving change moves it to another date. */
function noon(now: number, back: number): Date {
  const day = new Date(now);
  day.setHours(12, 0, 0, 0);
  day.setDate(day.getDate() - back);
  return day;
}

/** Days in a row with at least one page, up to today; today may still be empty. */
export function readingStreak(days: ReadingDays, now = Date.now()): number {
  const read = (back: number) => (days[dayKey(noon(now, back).getTime())]?.length ?? 0) > 0;
  let streak = 0;
  for (let back = read(0) ? 0 : 1; read(back); back++) {
    streak += 1;
  }
  return streak;
}

/** The last seven days, oldest first; the last one is today. */
export function lastWeek(days: ReadingDays, now = Date.now()): { date: Date; pages: number }[] {
  return Array.from({ length: WEEK }, (_, i) => {
    const date = noon(now, WEEK - 1 - i);
    return { date, pages: days[dayKey(date.getTime())]?.length ?? 0 };
  });
}

/**
 * When the khatmah would end at the pace of the last week (or of the days since the first page, when that is less).
 * Null before anything was read in that time.
 */
export function expectedFinish(days: ReadingDays, pagesLeft: number, now = Date.now()): Date | null {
  const week = lastWeek(days, now);
  const recent = week.reduce((sum, d) => sum + d.pages, 0);
  if (recent === 0) {
    return null;
  }
  const first = Object.keys(days).sort()[0];
  const since = week.filter(d => dayKey(d.date.getTime()) >= first).length;
  return noon(now, -Math.ceil(pagesLeft / (recent / since)));
}

/** Average time on the days with reading, in whole minutes (at least one); null before any. */
export function averageMinutes(timeMs: Readonly<Record<string, number>>): number | null {
  const values = Object.values(timeMs).filter(ms => ms > 0);
  return values.length === 0 ? null : Math.max(1, Math.round(values.reduce((a, b) => a + b, 0) / values.length / 60_000));
}
