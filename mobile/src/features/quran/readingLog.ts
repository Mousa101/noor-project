import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandKvStorage } from '../../shared/storage/kvStorage';

/** A Mushaf page counts as read once it has been on screen this long: long enough not to count leafing through. */
export const READ_AFTER_MS = 15_000;

/** "2026-12-13" on the device's calendar. */
export function dayKey(at: number): string {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface ReadingLogState {
  /** Pages read on each day, each page once a day. On this device only (sync is Phase 4). */
  days: Record<string, number[]>;
  pageRead: (page: number, now?: number) => void;
}

/** What was read and when, for the profile (27) and the Quran journey (25). Starts on 2026-12-13. */
export const useReadingLog = create<ReadingLogState>()(
  persist(
    set => ({
      days: {},
      pageRead: (page, now = Date.now()) =>
        set(s => {
          const key = dayKey(now);
          const today = s.days[key] ?? [];
          return today.includes(page) ? s : { days: { ...s.days, [key]: [...today, page] } };
        }),
    }),
    { name: 'noor.readingLog.v1', storage: createJSONStorage(() => zustandKvStorage) },
  ),
);

/** Pages read over all days; a page read again on another day counts again. */
export function pagesRead(days: Readonly<Record<string, readonly number[]>>): number {
  return Object.values(days).reduce((sum, pages) => sum + pages.length, 0);
}

/** Days in a row with at least one page, up to today; today may still be empty. */
export function readingStreak(days: Readonly<Record<string, readonly number[]>>, now = Date.now()): number {
  const read = (d: Date) => (days[dayKey(d.getTime())]?.length ?? 0) > 0;
  const day = new Date(now);
  day.setHours(12, 0, 0, 0); // noon: no daylight-saving change moves it to another date
  if (!read(day)) {
    day.setDate(day.getDate() - 1);
  }
  let streak = 0;
  while (read(day)) {
    streak += 1;
    day.setDate(day.getDate() - 1);
  }
  return streak;
}
