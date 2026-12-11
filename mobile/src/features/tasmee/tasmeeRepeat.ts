/**
 * Screen 39, memorization by repetition, pure logic. As in the design's script, the previous/next buttons cycle
 * through the whole range and then each of its ayat on its own.
 */
export interface RepeatUnit {
  /** Ayah numbers in the surah, inclusive. */
  from: number;
  to: number;
}

/** The whole range first, then each ayah; one unit when the range is a single ayah. */
export function repeatUnits(from: number, to: number): RepeatUnit[] {
  if (from === to) {
    return [{ from, to }];
  }
  return [{ from, to }, ...Array.from({ length: to - from + 1 }, (_, i) => ({ from: from + i, to: from + i }))];
}
