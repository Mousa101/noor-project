/**
 * Pure playback rules for per-ayah recordings (screen 08 "ميزات الحفظ والتدبّر"). The player asks what to do
 * when an ayah finishes; nothing here touches audio, so the rules are unit-tested.
 */
export type RepeatCount = 1 | 3 | 5 | 'infinite';
export const REPEAT_STEPS: readonly RepeatCount[] = [1, 3, 5, 'infinite'];
export const RATE_STEPS = [0.75, 1, 1.25, 1.5] as const;
/** Sleep timer steps in minutes; 'surah' stops at the end of the surah. */
export type SleepSetting = null | 15 | 30 | 60 | 'surah';
export const SLEEP_STEPS: readonly SleepSetting[] = [null, 15, 30, 60, 'surah'];

export interface VerseRange {
  from: number;
  to: number;
}

export interface RepeatState {
  /** How many times each ayah is played. */
  repeatAyah: RepeatCount;
  /** Loop between these VerseIds (inclusive) when set. */
  range: VerseRange | null;
  /** Plays of the current ayah so far, including the one that just finished. */
  plays: number;
}

export type AfterAyah =
  | { action: 'replay' }
  | { action: 'jump'; verseId: number }
  | { action: 'continue' }
  | { action: 'stop' };

/**
 * What to do when `finished` ends naturally: repeat it, loop back to the range start, go on, or stop at the
 * end of the queue.
 */
export function afterAyah(finished: number, last: number, state: RepeatState): AfterAyah {
  if (state.repeatAyah === 'infinite' || state.plays < state.repeatAyah) {
    return { action: 'replay' };
  }
  if (state.range && finished >= state.range.to) {
    return { action: 'jump', verseId: state.range.from };
  }
  return finished >= last ? { action: 'stop' } : { action: 'continue' };
}

/** A range inside the playing surah, ordered and clamped. */
export function normalizeRange(a: number, b: number, first: number, last: number): VerseRange {
  const from = Math.max(first, Math.min(a, b));
  const to = Math.min(last, Math.max(a, b));
  return { from, to: Math.max(from, to) };
}

export function nextStep<T>(steps: readonly T[], current: T): T {
  const i = steps.indexOf(current);
  return steps[(i + 1) % steps.length];
}

/** "04:15" / "-18:30" style clock, Latin digits as in the design's progress row. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
