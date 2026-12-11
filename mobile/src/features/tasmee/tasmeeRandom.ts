/**
 * Screen 42, the random test (design/mobile/screens/42-tasmee-random-test), pure logic. Questions are drawn
 * only from ayat the user has already tested in Tasmee' (their "سور محددة"), so the test never asks for an
 * ayah they have not memorized. ADR-040: nothing is judged; the user reveals the answer by hand.
 */
import { VERSE_COUNT, juzOf, surah as findSurah, verseIdOf, verseKey } from '../quran/quranData';
import { type SessionResult, ayahWords } from './tasmeeModel';

/** The four cards on 42, in the design's order. */
export type RandomMode = 'ayat' | 'beginnings' | 'complete' | 'continue';
export const RANDOM_MODES: readonly RandomMode[] = ['ayat', 'beginnings', 'complete', 'continue'];

/** Seconds per question when "المؤقت الزمني" is on (the design's 00:45). */
export const QUESTION_SECONDS = 45;

export interface Question {
  mode: RandomMode;
  /** The ayah the question is about. */
  verseId: number;
  /** Words of that ayah shown as the prompt: none (recite it from its reference), the first part, or all. */
  cue: number;
  /** For "بدايات": the ayah opens a surah or a juz. */
  opens?: 'surah' | 'juz';
}

/** Every ayah tested in a finished session, by `VerseId`, in Mushaf order. */
export function testedVerses(results: readonly SessionResult[]): number[] {
  const set = new Set<number>();
  for (const r of results) {
    for (const a of r.ayahs) {
      set.add(verseIdOf(r.surah, a));
    }
  }
  return [...set].sort((a, b) => a - b);
}

let juzStarts: Set<number> | null = null;
function isJuzStart(verseId: number): boolean {
  if (!juzStarts) {
    juzStarts = new Set([1]);
    for (let id = 2; id <= VERSE_COUNT; id++) {
      if (juzOf(id) !== juzOf(id - 1)) {
        juzStarts.add(id);
      }
    }
  }
  return juzStarts.has(verseId);
}

const isLastOfSurah = (verseId: number) => {
  const { surah, ayah } = verseKey(verseId);
  return ayah === findSurah(surah).ayahCount;
};

/** The ayat a mode can ask about. */
export function candidates(mode: RandomMode, pool: readonly number[]): number[] {
  switch (mode) {
    case 'ayat':
      return [...pool];
    case 'complete':
      return pool.filter(id => ayahWords(id).length >= 2);
    case 'continue':
      return pool.filter(id => !isLastOfSurah(id));
    case 'beginnings': {
      // The opening ayah of each tested surah, and every juz start among the tested ayat.
      const opens = new Set<number>(pool.map(id => verseIdOf(verseKey(id).surah, 1)));
      pool.filter(isJuzStart).forEach(id => opens.add(id));
      return [...opens].filter(id => !isLastOfSurah(id)).sort((a, b) => a - b);
    }
  }
}

/** The first part shown in "أكمل الجزء الناقص": half the words, rounded down, at least one. */
export function completeCue(wordCount: number): number {
  return Math.max(1, Math.floor(wordCount / 2));
}

/**
 * A new question for `mode`, avoiding the previous ayah when there is another choice. `random` returns a
 * number in [0, 1), as Math.random does. Null when there is nothing to ask.
 */
export function pickQuestion(mode: RandomMode, pool: readonly number[], previous: number | null, random: () => number = Math.random): Question | null {
  const all = candidates(mode, pool);
  const list = all.length > 1 && previous !== null ? all.filter(id => id !== previous) : all;
  if (list.length === 0) {
    return null;
  }
  const verseId = list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const words = ayahWords(verseId).length;
  switch (mode) {
    case 'ayat':
      return { mode, verseId, cue: 0 };
    case 'complete':
      return { mode, verseId, cue: completeCue(words) };
    case 'beginnings':
      return { mode, verseId, cue: words, opens: verseKey(verseId).ayah === 1 ? 'surah' : 'juz' };
    default:
      return { mode, verseId, cue: words };
  }
}

/**
 * What the user should recite, revealed on demand: the whole ayah ("آيات"), the rest of it ("أكمل"), or the
 * ayah after it ("بدايات", "ابدأ التلاوة").
 */
export function answerOf(q: Question): { verseId: number; words: string[] } {
  if (q.mode === 'ayat' || q.mode === 'complete') {
    return { verseId: q.verseId, words: ayahWords(q.verseId).slice(q.cue) };
  }
  return { verseId: q.verseId + 1, words: ayahWords(q.verseId + 1) };
}

/** Whole seconds left before `deadline`, never below zero. */
export function secondsLeft(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
