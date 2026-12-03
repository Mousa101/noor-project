import { localDayKey } from '../tasbeeh/tasbeehModel';
import { type AdhkarItem, MORNING_EVENING_CHAPTER, type Wird, chapterItems } from './adhkarData';

/** Counts per item id for one day. */
export type Counts = Record<number, number>;

export interface DailyWird {
  day: string;
  morning: Counts;
  evening: Counts;
}

export const EMPTY_WIRD: DailyWird = { day: '', morning: {}, evening: {} };

/** Today's counts, or empty ones once the stored day has passed (the wird starts again each day). */
export function todaysWird(wird: DailyWird, now = new Date()): DailyWird {
  return wird.day === localDayKey(now) ? wird : { day: localDayKey(now), morning: {}, evening: {} };
}

/** One tap on an item: counts up to its repeat and stops there. */
export function tapCount(count: number, repeat: number): { count: number; completed: boolean; justCompleted: boolean } {
  if (count >= repeat) {
    return { count: repeat, completed: true, justCompleted: false };
  }
  const next = count + 1;
  return { count: next, completed: next >= repeat, justCompleted: next >= repeat };
}

export function isDone(item: AdhkarItem, counts: Counts): boolean {
  return (counts[item.id] ?? 0) >= item.repeat;
}

export function wirdItems(): AdhkarItem[] {
  return chapterItems(MORNING_EVENING_CHAPTER);
}

/** Whole-percent progress of one wird: completed items over all items. */
export function wirdPercent(counts: Counts, items: readonly AdhkarItem[] = wirdItems()): number {
  if (items.length === 0) {
    return 0;
  }
  const done = items.filter(i => isDone(i, counts)).length;
  return Math.round((done / items.length) * 100);
}

/** "ورد الأذكار لليوم": the mean of the morning and evening percentages. */
export function dayPercent(wird: DailyWird): number {
  return Math.round((wirdPercent(wird.morning) + wirdPercent(wird.evening)) / 2);
}

/**
 * Which wird card is emphasised on screen 10 (the design's dark card): the one whose time it is, morning before
 * noon and evening after, unless that one is already complete (interpretation, UI_MAPPING §5.5).
 */
export function emphasisedWird(wird: DailyWird, now = new Date()): Wird {
  const byTime: Wird = now.getHours() < 12 ? 'morning' : 'evening';
  const other: Wird = byTime === 'morning' ? 'evening' : 'morning';
  return wirdPercent(wird[byTime]) === 100 && wirdPercent(wird[other]) < 100 ? other : byTime;
}

/** The first item not yet completed, so reopening a wird continues where it stopped. */
export function resumeIndex(counts: Counts, items: readonly AdhkarItem[] = wirdItems()): number {
  const index = items.findIndex(i => !isDone(i, counts));
  return index === -1 ? 0 : index;
}

/** The first words of an item, for list rows ("أصبحنا وأصبح الملك لله…"). */
export function excerpt(text: string, words = 6): string {
  const parts = text.trim().split(/\s+/);
  return parts.length <= words ? parts.join(' ') : `${parts.slice(0, words).join(' ')}…`;
}

export const RECENT_LIMIT = 12;

export function pushRecent(recent: readonly number[], chapterId: number): number[] {
  return [chapterId, ...recent.filter(id => id !== chapterId)].slice(0, RECENT_LIMIT);
}

/** Text sizes for the "AA" control: the design's 24 px Amiri line, one step smaller and two larger. */
export const FONT_STEPS = [20, 24, 28, 32] as const;
export const DEFAULT_FONT_STEP = 1;
