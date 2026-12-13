/**
 * Voice reveal (ADR-040), pure matching. The recogniser's transcript is compared with the expected ayah only to
 * decide "this ayah was recited", which reveals it. Nothing here judges how it was recited: no tajweed, no
 * pronunciation, no mistake types.
 *
 * The model writes ordinary (imlaei) spelling with diacritics; the app's text is Tanzil's Uthmani script
 * (alef wasla, the dagger alef of al-kitab, al-salah written with waw, small waw/ya, waqf marks). Both are reduced
 * to a letter skeleton: every diacritic and Quranic mark removed, every alef form dropped, hamza carriers folded,
 * ta marbuta to ha, alef maqsura to ya. The skeletons are then compared by approximate substring matching (edit
 * distance), which tolerates the model's slips: words run together across segments, a stray word before or
 * after, a wrong letter.
 */
import { verseKey } from '../quran/quranData';
import { ayahWords } from './tasmeeModel';

/** Harakat, tanwin, shadda, sukun, dagger alef, small high/low Quranic marks, waqf signs, rub el hizb, sajda. */
const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/g;
/** Alef, alef with hamza above/below, alef with madda, alef wasla, and the rarer alef forms. */
const ALEFS = /[\u0622\u0623\u0625\u0627\u0671\u0672\u0673\u0675]/g;
const NOT_LETTER = /[^\u0621-\u064A]/g;

/** The letter skeleton of Arabic text, without spaces. */
export function skeleton(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\u0640/g, '') // tatweel
    .replace(MARKS, '')
    .replace(ALEFS, '')
    .replace(/\u0649/g, '\u064A') // alef maqsura -> ya
    .replace(/\u0626/g, '\u064A') // ya with hamza -> ya
    .replace(/\u0624/g, '\u0648') // waw with hamza -> waw
    .replace(/\u0621/g, '') // hamza
    .replace(/\u0629/g, '\u0647') // ta marbuta -> ha
    .replace(NOT_LETTER, '');
}

/**
 * The fewest edits (insert, delete, substitute) turning `pattern` into some substring of `text` (Sellers'
 * algorithm): extra speech before or after the ayah costs nothing.
 */
export function substringDistance(pattern: string, text: string): number {
  return bestSubstring(pattern, text).distance;
}

/** The closest substring of `text`: its distance, and where it ends (the earliest end, when several are as close). */
function bestSubstring(pattern: string, text: string): { distance: number; end: number } {
  const m = pattern.length;
  if (m === 0) {
    return { distance: 0, end: 0 };
  }
  // Row i = the first i pattern characters; one column per text position.
  let prev = new Array<number>(m + 1);
  let cur = new Array<number>(m + 1);
  for (let i = 0; i <= m; i++) {
    prev[i] = i;
  }
  let best = m;
  let end = 0;
  for (let j = 1; j <= text.length; j++) {
    cur[0] = 0;
    const c = text.charCodeAt(j - 1);
    for (let i = 1; i <= m; i++) {
      const sub = prev[i - 1] + (pattern.charCodeAt(i - 1) === c ? 0 : 1);
      cur[i] = Math.min(sub, prev[i] + 1, cur[i - 1] + 1);
    }
    if (cur[m] < best) {
      best = cur[m];
      end = j;
    }
    [prev, cur] = [cur, prev];
  }
  return { distance: best, end };
}

/** 1 when the skeleton appears exactly in the transcript, 0 when nothing of it does. */
export function similarity(expected: string, transcript: string): number {
  const e = skeleton(expected);
  if (e.length === 0) {
    return 0;
  }
  return 1 - substringDistance(e, skeleton(transcript)) / e.length;
}

/**
 * The disconnected letters that open 29 surahs are recited by their names. The model may write them as letters
 * or as names, so both are accepted.
 */
const LETTER_NAMES: Record<string, string> = {
  '\u0627': '\u0627\u0644\u0641', // alif
  '\u0644': '\u0644\u0627\u0645', // lam
  '\u0645': '\u0645\u064A\u0645', // mim
  '\u0635': '\u0635\u0627\u062F', // sad
  '\u0631': '\u0631\u0627', // ra
  '\u0643': '\u0643\u0627\u0641', // kaf
  '\u0647': '\u0647\u0627', // ha
  '\u064A': '\u064A\u0627', // ya
  '\u0639': '\u0639\u064A\u0646', // ayn
  '\u0637': '\u0637\u0627', // ta
  '\u0633': '\u0633\u064A\u0646', // sin
  '\u062D': '\u062D\u0627', // ha (hutti)
  '\u0642': '\u0642\u0627\u0641', // qaf
  '\u0646': '\u0646\u0648\u0646', // nun
};
const MADDAH = '\u0653';
/** Ta-ha (20:1), the only opening written without maddah. */
const TA_HA = '\u0637\u0647';
const lettersOf = (word: string) => word.normalize('NFC').replace(MARKS, '').replace(/\s/g, '');

/**
 * True when the ayah opens with disconnected letters. In Tanzil's text they are always the first word of ayah 1
 * (and of 42:2), marked with maddah, except ta-ha (20:1), which has none.
 */
export function opensWithLetters(verseId: number): boolean {
  const { surah, ayah } = verseKey(verseId);
  if (ayah !== 1 && !(surah === 42 && ayah === 2)) {
    return false;
  }
  const first = ayahWords(verseId)[0] ?? '';
  const letters = lettersOf(first);
  return letters.length > 0 && [...letters].every(ch => ch in LETTER_NAMES) && (first.includes(MADDAH) || letters === TA_HA);
}

/**
 * The expected ayah as the model may write it: as is, and, when it opens with disconnected letters, with those
 * spelled out by name.
 */
export function expectedForms(words: readonly string[], opensWithDisconnectedLetters = false): string[] {
  const plain = words.join(' ');
  if (!opensWithDisconnectedLetters || words.length === 0) {
    return [plain];
  }
  const spelled = [[...lettersOf(words[0])].map(ch => LETTER_NAMES[ch]).join(' '), ...words.slice(1)].join(' ');
  return [plain, spelled];
}

/**
 * How closely the transcript must contain the ayah to reveal it. Very short ayat need an exact skeleton match: a
 * one- or two-letter slip there would accept almost anything.
 */
export function revealThreshold(skeletonLength: number): number {
  if (skeletonLength <= 6) {
    return 1;
  }
  return skeletonLength <= 15 ? 0.85 : 0.8;
}

/** Longest skeleton that must be found as whole words: inside a longer word, two or three letters match anything. */
const WHOLE_WORDS_UP_TO = 6;

/** True when the transcript has these words, in this order, as whole words (compared by skeleton). */
function containsWords(form: string, transcript: string): boolean {
  const want = form.split(/\s+/).map(skeleton).filter(Boolean);
  const heard = transcript.split(/\s+/).map(skeleton).filter(Boolean);
  for (let i = 0; i + want.length <= heard.length; i++) {
    if (want.every((w, k) => heard[i + k] === w)) {
      return true;
    }
  }
  return false;
}

/** How closely the last words must be found for the ayah (or a part of it) to count as finished. */
const ENDING_THRESHOLD = 0.6;
const ENDING_WORDS = 2;

/**
 * True when the transcript reaches the last words. The thresholds above forgive a fifth of the letters, which in a long
 * ayah is several words: without this it would be revealed before the reciter gets to its end.
 */
function reachesEnd(words: readonly string[], transcript: string): boolean {
  const ending = skeleton(words.slice(-ENDING_WORDS).join(' '));
  return ending.length === 0 || 1 - substringDistance(ending, skeleton(transcript)) / ending.length >= ENDING_THRESHOLD;
}

/**
 * Where the ayah ends in a transcript that contains it, as a share of the transcript (0–1). What follows is the start of
 * the next ayah, for a reciter who does not stop between them.
 */
export function recitedUntil(words: readonly string[], transcript: string, opensWithDisconnectedLetters = false): number {
  const heard = skeleton(transcript);
  if (heard.length === 0) {
    return 1;
  }
  const matches = expectedForms(words, opensWithDisconnectedLetters).map(form => bestSubstring(skeleton(form), heard));
  const best = matches.reduce((a, b) => (b.distance < a.distance ? b : a));
  return best.end / heard.length;
}

/**
 * "This ayah was recited": the transcript contains the whole ayah, closely enough. Very short ayat
 * (alif-lam-mim, "qul huwa Allahu ahad") must appear as whole words.
 */
export function isAyahRecited(words: readonly string[], transcript: string, opensWithDisconnectedLetters = false): boolean {
  return expectedForms(words, opensWithDisconnectedLetters).some(form => {
    const length = skeleton(form).length;
    if (length === 0) {
      return false;
    }
    if (length <= WHOLE_WORDS_UP_TO) {
      return containsWords(form, transcript);
    }
    return similarity(form, transcript) >= revealThreshold(length) && reachesEnd(form.split(/\s+/), transcript);
  });
}

/** Least resemblance for an ayah to count when the one after it was clearly heard. */
const PASSED_THRESHOLD = 0.5;

/**
 * The reciter went on: the next ayah is clearly in the transcript, and this one at least roughly. Without it, one ayah the
 * microphone did not catch well would hold up everything after it.
 */
export function isAyahPassed(words: readonly string[], next: readonly string[], transcript: string, opensWithDisconnectedLetters = false): boolean {
  return (
    next.length > 0 &&
    !isAyahRecited(next, words.join(' ')) &&
    isAyahRecited(next, transcript) &&
    expectedForms(words, opensWithDisconnectedLetters).some(form => similarity(form, transcript) >= PASSED_THRESHOLD)
  );
}

/**
 * For an ayah too long for one recognition window (about 30 seconds): how many of its words, from the start, the
 * transcript already contains. The recogniser keeps that progress and listens for the rest.
 */
export function recitedPrefix(words: readonly string[], transcript: string): number {
  const t = skeleton(transcript);
  for (let k = words.length; k > 0; k--) {
    const e = skeleton(words.slice(0, k).join(' '));
    if (e.length > 0 && 1 - substringDistance(e, t) / e.length >= revealThreshold(e.length) && reachesEnd(words.slice(0, k), transcript)) {
      return k;
    }
  }
  return 0;
}
