/**
 * Tasmee' (ADR-040), pure logic: no UI, no storage. This slice is the manual flow only: the user recites from
 * memory and reveals the text by hand. Nothing here grades recitation: an ayah counts as "recited" when the
 * user finished it without revealing a word, and "to review" when they needed to reveal one or more words.
 * Voice reveal (`RecitationRecognizer`, whisper.rn) comes in a later task and only ever decides "this ayah was
 * recited"; it never classifies mistakes.
 */
import { splitBasmala, surah as findSurah, verseIdOf } from '../quran/quranData';

/** "إخفاء كامل" / "إظهار تدريجي" / "إظهار كامل" on screen 35. */
export type Visibility = 'hidden' | 'gradual' | 'full';

export interface SessionConfig {
  surah: number;
  /** Ayah numbers in the surah, inclusive. */
  from: number;
  to: number;
  visibility: Visibility;
  /** A subset of the range to test, in order (e.g. "إعادة تسميع الأخطاء" on 38). Defaults to every ayah. */
  ayahs?: number[];
}

export type AyahOutcome = 'recited' | 'review';

export interface ActiveSession {
  id: string;
  config: SessionConfig;
  /** The ayah numbers being tested, in order. */
  ayahs: number[];
  /** Position in `ayahs` of the ayah being recited now; equals `ayahs.length` once all are done. */
  index: number;
  /** Words the user revealed by hand, per position in `ayahs`. */
  revealed: number[];
  outcomes: AyahOutcome[];
  /** Words shown as a cue when each completed ayah was finished; the revealed words follow them. */
  cues: number[];
  /** Time spent reciting, excluding pauses. */
  elapsedMs: number;
  /** When the clock was last started; null while paused. */
  runningSince: number | null;
  updatedAt: number;
  /** How to hide the text when the switch on 36 is turned back on. */
  hiddenAs: Exclude<Visibility, 'full'>;
}

export interface SessionResult {
  id: string;
  surah: number;
  from: number;
  to: number;
  /** The ayahs that were tested, with their outcome, in order. */
  ayahs: number[];
  outcomes: AyahOutcome[];
  /** Words revealed by hand ("متجاوزة / ناقصة" on 38). */
  revealedWords: number;
  /** Positions in `ayahs` where words were revealed, with how many. */
  revealedPerAyah: number[];
  /** Words shown as a cue in each ayah; the revealed words follow them. Missing in results saved before screen 37 existed. */
  cues?: number[];
  durationMs: number;
  finishedAt: number;
  /** "حفظ نتيجة الجلسة" on 38. */
  saved: boolean;
  /**
   * "تمت المراجعة" on 40: the user has gone over the ayat to review ("تحديد كمُراجَعة"). Set at the end of a
   * session when nothing needs review. Missing in results saved before screen 40 existed; see `isReviewed`.
   */
  reviewed?: boolean;
}

/** Default daily goal as shown on screen 33 ("٢٠ دقيقة أو ٤٠ آية يومياً"). No goal-settings screen is designed. */
export const DAILY_GOAL = { minutes: 20, ayat: 40 } as const;
export const MAX_RESULTS = 500;

// Waqf marks and the rub-el-hizb sign stand as separate tokens in Tanzil's text. They belong with a word, so a
// word tile never shows a lone mark. Joining the tiles with spaces gives back the verse text unchanged.
// U+06D6–U+06DC small high waqf signs, U+06DE rub el hizb, U+06E9 sajda sign.
const MARK_ONLY = /^[ۖ-ۜ۞۩]+$/;
/** The rub-el-hizb sign opens a quarter, so it goes with the word after it. */
const LEADING_MARK = '۞';

/** The words of an ayah as tiles, without the basmala line that the Mushaf shows above verse 1. */
export function ayahWords(verseId: number): string[] {
  const tokens = splitBasmala(verseId).rest.split(' ').filter(Boolean);
  const words: string[] = [];
  let pendingLead = '';
  for (const token of tokens) {
    if (token === LEADING_MARK) {
      pendingLead = pendingLead ? `${pendingLead} ${token}` : token;
    } else if (MARK_ONLY.test(token) && words.length > 0) {
      words[words.length - 1] = `${words[words.length - 1]} ${token}`;
    } else {
      words.push(pendingLead ? `${pendingLead} ${token}` : token);
      pendingLead = '';
    }
  }
  if (pendingLead) {
    words.push(pendingLead);
  }
  return words;
}

export function wordsOf(surahNumber: number, ayah: number): string[] {
  return ayahWords(verseIdOf(surahNumber, ayah));
}

/** Words shown before the user reveals anything: none, the first as a cue, or all of them. */
export function cueCount(visibility: Visibility, wordCount: number): number {
  switch (visibility) {
    case 'full':
      return wordCount;
    case 'gradual':
      return Math.min(1, wordCount);
    default:
      return 0;
  }
}

/** Keeps a range inside the surah and in order. */
export function clampRange(surahNumber: number, from: number, to: number): { from: number; to: number } {
  const last = findSurah(surahNumber).ayahCount;
  const f = Math.min(Math.max(1, Math.round(from)), last);
  const t = Math.min(Math.max(f, Math.round(to)), last);
  return { from: f, to: t };
}

export function startSession(config: SessionConfig, now: number, id = `t-${now.toString(36)}`): ActiveSession {
  const { from, to } = clampRange(config.surah, config.from, config.to);
  const all = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const ayahs = config.ayahs?.filter(a => a >= from && a <= to) ?? all;
  const list = ayahs.length > 0 ? ayahs : all;
  return {
    id,
    config: { ...config, from, to },
    ayahs: list,
    index: 0,
    revealed: list.map(() => 0),
    outcomes: [],
    cues: [],
    elapsedMs: 0,
    runningSince: now,
    updatedAt: now,
    hiddenAs: config.visibility === 'full' ? 'hidden' : config.visibility,
  };
}

export function isDone(s: ActiveSession): boolean {
  return s.index >= s.ayahs.length;
}

/** Words of the current ayah that are visible now (cue plus what was revealed). */
export function visibleWords(s: ActiveSession): number {
  if (isDone(s)) {
    return 0;
  }
  const count = wordsOf(s.config.surah, s.ayahs[s.index]).length;
  return Math.min(count, cueCount(s.config.visibility, count) + s.revealed[s.index]);
}

/** Reveals the next hidden word of the current ayah. No effect while paused or when nothing is hidden. */
export function revealWord(s: ActiveSession, now: number): ActiveSession {
  if (isDone(s) || s.runningSince === null) {
    return s;
  }
  const count = wordsOf(s.config.surah, s.ayahs[s.index]).length;
  if (visibleWords(s) >= count) {
    return s;
  }
  const revealed = [...s.revealed];
  revealed[s.index] += 1;
  return { ...s, revealed, updatedAt: now };
}

/** "I recited this ayah": shows it whole and moves on. Revealed words mark it for review. */
export function completeAyah(s: ActiveSession, now: number): ActiveSession {
  if (isDone(s) || s.runningSince === null) {
    return s;
  }
  const outcome: AyahOutcome = s.revealed[s.index] > 0 ? 'review' : 'recited';
  const cue = cueCount(s.config.visibility, wordsOf(s.config.surah, s.ayahs[s.index]).length);
  return { ...s, outcomes: [...s.outcomes, outcome], cues: [...s.cues, cue], index: s.index + 1, updatedAt: now };
}

/** The switch on 36: show the text, or hide it again as set up (hidden when it was set up as full). */
export function setShowAll(s: ActiveSession, showAll: boolean, now: number): ActiveSession {
  const visibility: Visibility = showAll ? 'full' : s.hiddenAs;
  return visibility === s.config.visibility ? s : { ...s, config: { ...s.config, visibility }, updatedAt: now };
}

export function elapsed(s: ActiveSession, now: number): number {
  return s.elapsedMs + (s.runningSince === null ? 0 : Math.max(0, now - s.runningSince));
}

export function pause(s: ActiveSession, now: number): ActiveSession {
  if (s.runningSince === null) {
    return s;
  }
  return { ...s, elapsedMs: elapsed(s, now), runningSince: null, updatedAt: now };
}

export function resume(s: ActiveSession, now: number): ActiveSession {
  return s.runningSince === null ? { ...s, runningSince: now, updatedAt: now } : s;
}

/** The result of the ayahs completed so far, or null when none was completed. */
export function finish(s: ActiveSession, now: number): SessionResult | null {
  const done = s.outcomes.length;
  if (done === 0) {
    return null;
  }
  const revealedPerAyah = s.revealed.slice(0, done);
  return {
    id: s.id,
    surah: s.config.surah,
    from: s.config.from,
    to: s.config.to,
    ayahs: s.ayahs.slice(0, done),
    outcomes: s.outcomes,
    revealedWords: revealedPerAyah.reduce((a, b) => a + b, 0),
    revealedPerAyah,
    cues: s.cues.slice(0, done),
    durationMs: elapsed(s, now),
    finishedAt: now,
    saved: false,
    reviewed: !s.outcomes.includes('review'),
  };
}

export function reviewAyahs(r: SessionResult): number[] {
  return r.ayahs.filter((_, i) => r.outcomes[i] === 'review');
}

/** "تمت المراجعة" (true) or "بحاجة لمراجعة" (false) on 40. */
export function isReviewed(r: SessionResult): boolean {
  return r.reviewed ?? !r.outcomes.includes('review');
}

/** The words of an ayah the user revealed in a session (37); empty when the session does not say which they were. */
export function revealedWordsOf(r: SessionResult, ayah: number): string[] {
  const i = r.ayahs.indexOf(ayah);
  const cue = r.cues?.[i];
  return cue === undefined ? [] : wordsOf(r.surah, ayah).slice(cue, cue + r.revealedPerAyah[i]);
}

export function recitedCount(r: SessionResult): number {
  return r.outcomes.filter(o => o === 'recited').length;
}

function sameDay(a: number, b: number): boolean {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

/** Today's minutes and ayat on screen 33, from finished sessions plus the one in progress. */
export function todayStats(results: readonly SessionResult[], active: ActiveSession | null, now: number) {
  let ms = 0;
  let ayat = 0;
  for (const r of results) {
    if (sameDay(r.finishedAt, now)) {
      ms += r.durationMs;
      ayat += r.ayahs.length;
    }
  }
  if (active && sameDay(active.updatedAt, now)) {
    ms += elapsed(active, now);
    ayat += active.outcomes.length;
  }
  const minutes = Math.floor(ms / 60_000);
  const progress = Math.min(1, Math.max(ayat / DAILY_GOAL.ayat, minutes / DAILY_GOAL.minutes));
  return { minutes, ayat, progress, remainingAyat: progress >= 1 ? 0 : Math.max(0, DAILY_GOAL.ayat - ayat) };
}

/**
 * Per-surah mastery on screen 34: the share of the surah's ayat whose latest test was recited without
 * revealing a word, and when the surah was last tested. `results` are newest first.
 */
export function surahMastery(results: readonly SessionResult[], surahNumber: number) {
  const latest = new Map<number, AyahOutcome>();
  let lastAt: number | null = null;
  for (const r of results) {
    if (r.surah !== surahNumber) {
      continue;
    }
    lastAt = lastAt ?? r.finishedAt;
    r.ayahs.forEach((a, i) => {
      if (!latest.has(a)) {
        latest.set(a, r.outcomes[i]);
      }
    });
  }
  let recited = 0;
  latest.forEach(o => {
    if (o === 'recited') {
      recited += 1;
    }
  });
  return { percent: Math.round((recited / findSurah(surahNumber).ayahCount) * 100), lastAt };
}

/** "٠٤:٣٢" (minutes:seconds, Latin digits; the screen converts them). */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
