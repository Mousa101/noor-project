import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { VERSE_COUNT, splitBasmala, surah, verseIdOf } from '../../quran/quranData';
import {
  ayahWords,
  clampRange,
  clock,
  completeAyah,
  elapsed,
  finish,
  pause,
  recitedCount,
  resume,
  revealWord,
  reviewAyahs,
  setShowAll,
  startSession,
  surahMastery,
  todayStats,
  visibleWords,
  wordsOf,
} from '../tasmeeModel';
import { ayahList } from '../tasmeeFormat';
import { useTasmee } from '../tasmeeStore';
import { TasmeeHubScreen } from '../TasmeeHubScreen';
import { TasmeeSessionScreen } from '../TasmeeSessionScreen';
import { TasmeeSetupScreen } from '../TasmeeSetupScreen';
import { TasmeeSummaryScreen } from '../TasmeeSummaryScreen';

const mockNavigate = jest.fn();
const mockDispatch = jest.fn();
const mockGoBack = jest.fn();
let mockParams: object | undefined;
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useNavigation: () => ({ navigate: mockNavigate, dispatch: mockDispatch, goBack: mockGoBack }),
    useRoute: () => ({ params: mockParams }),
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(() => cb(), [cb]),
  };
});

const T0 = new Date(2026, 11, 10, 9, 0).getTime();
const initial = useTasmee.getState();
const wrap = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = undefined;
  useTasmee.setState({ ...initial, active: null, results: [], lastSetup: null });
});

describe('tasmee words', () => {
  it('splits every ayah into tiles that join back to its text, with no lone waqf mark', () => {
    const lone = /^[ۖ-ۜ۞۩ ]+$/;
    for (let id = 1; id <= VERSE_COUNT; id++) {
      const words = ayahWords(id);
      expect(words.join(' ')).toBe(splitBasmala(id).rest);
      expect(words.some(w => lone.test(w))).toBe(false);
    }
  });

  it('leaves the basmala line out of verse 1', () => {
    const mulk1 = wordsOf(67, 1);
    expect(mulk1[0]).not.toContain('بِسْمِ');
    expect(wordsOf(1, 1).length).toBe(4);
  });
});

describe('tasmee session model', () => {
  it('keeps the range inside the surah', () => {
    expect(clampRange(67, 0, 99)).toEqual({ from: 1, to: 30 });
    expect(clampRange(67, 12, 5)).toEqual({ from: 12, to: 12 });
  });

  it('marks an ayah recited without help, and one with revealed words for review', () => {
    let s = startSession({ surah: 67, from: 1, to: 3, visibility: 'hidden' }, T0);
    expect(visibleWords(s)).toBe(0);
    s = completeAyah(s, T0 + 1000);
    s = revealWord(s, T0 + 2000);
    s = revealWord(s, T0 + 3000);
    expect(visibleWords(s)).toBe(2);
    s = completeAyah(s, T0 + 4000);
    expect(s.outcomes).toEqual(['recited', 'review']);
    expect(s.index).toBe(2);

    const r = finish(s, T0 + 5000)!;
    expect(r.ayahs).toEqual([1, 2]);
    expect(r.revealedWords).toBe(2);
    expect(reviewAyahs(r)).toEqual([2]);
    expect(recitedCount(r)).toBe(1);
  });

  it('shows the first word as a cue in gradual mode, and never reveals past the last word', () => {
    let s = startSession({ surah: 1, from: 1, to: 1, visibility: 'gradual' }, T0);
    expect(visibleWords(s)).toBe(1);
    for (let i = 0; i < 10; i++) {
      s = revealWord(s, T0);
    }
    expect(visibleWords(s)).toBe(4);
    expect(s.revealed[0]).toBe(3);
  });

  it('switches to full text and back to the hiding that was set up', () => {
    let s = startSession({ surah: 1, from: 1, to: 7, visibility: 'gradual' }, T0);
    s = setShowAll(s, true, T0);
    expect(s.config.visibility).toBe('full');
    expect(visibleWords(s)).toBe(4);
    s = setShowAll(s, false, T0);
    expect(s.config.visibility).toBe('gradual');
  });

  it('tests only the chosen ayahs when retrying', () => {
    const s = startSession({ surah: 67, from: 1, to: 10, visibility: 'hidden', ayahs: [5, 8] }, T0);
    expect(s.ayahs).toEqual([5, 8]);
  });

  it('does not count paused time, and ignores taps while paused', () => {
    let s = startSession({ surah: 67, from: 1, to: 2, visibility: 'hidden' }, T0);
    s = pause(s, T0 + 60_000);
    const frozen = revealWord(completeAyah(s, T0 + 70_000), T0 + 70_000);
    expect(frozen.index).toBe(0);
    s = resume(s, T0 + 600_000);
    expect(elapsed(s, T0 + 630_000)).toBe(90_000);
    expect(clock(272_000)).toBe('04:32');
  });

  it('records nothing when no ayah was completed', () => {
    expect(finish(startSession({ surah: 67, from: 1, to: 2, visibility: 'hidden' }, T0), T0 + 1)).toBeNull();
  });

  it("adds up today's minutes and ayat towards the daily goal", () => {
    let s = startSession({ surah: 67, from: 1, to: 30, visibility: 'hidden' }, T0);
    for (let i = 0; i < 30; i++) {
      s = completeAyah(s, T0 + 600_000);
    }
    const r = finish(s, T0 + 600_000)!;
    const yesterday = { ...r, id: 'old', finishedAt: T0 - 86_400_000 };
    expect(todayStats([r, yesterday], null, T0 + 700_000)).toEqual({ minutes: 10, ayat: 30, progress: 0.75, remainingAyat: 10 });
  });

  it("works out a surah's mastery from each ayah's latest test", () => {
    const make = (id: string, at: number, ayahs: number[], outcomes: ('recited' | 'review')[]) => ({
      id, surah: 1, from: 1, to: 7, ayahs, outcomes, revealedWords: 0, revealedPerAyah: [], durationMs: 0, finishedAt: at, saved: false,
    });
    const newest = make('b', T0, [1, 2], ['review', 'recited']);
    const older = make('a', T0 - 1000, [1, 2, 3, 4, 5, 6, 7], ['recited', 'recited', 'recited', 'recited', 'recited', 'review', 'review']);
    expect(surahMastery([newest, older], 1)).toEqual({ percent: Math.round((4 / 7) * 100), lastAt: T0 });
    expect(surahMastery([], 1)).toEqual({ percent: 0, lastAt: null });
  });

  it('names the ayat to review in Arabic', () => {
    const t = ((key: string, o: Record<string, string>) => `${key}:${Object.values(o).join(',')}`) as never;
    expect(ayahList(t, [5])).toBe('tasmee.recOne:٥');
    expect(ayahList(t, [5, 8])).toBe('tasmee.recTwo:٥,٨');
    expect(ayahList(t, [5, 8, 9])).toBe('tasmee.recMany:٥ و٨ و٩');
  });
});

describe('tasmee screens', () => {
  it('hub (33): opens the range picker, and resumes an unfinished session', async () => {
    useTasmee.getState().start({ surah: 67, from: 1, to: 15, visibility: 'hidden' });
    await wrap(<TasmeeHubScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-mode-memory'));
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeRange');
    expect(screen.getByText('سورة الملك • الآيات ١–١٥')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tasmee-resume'));
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeSession');
    await fireEvent.press(screen.getByTestId('tasmee-mode-random'));
    expect(mockNavigate).toHaveBeenCalledWith('Pending', expect.objectContaining({ designRef: '42' }));
  });

  it('setup (35): adjusts the range within the surah and starts the session', async () => {
    mockParams = { surah: 67 };
    await wrap(<TasmeeSetupScreen />);
    expect(screen.getByTestId('tasmee-to-value').props.children).toBe('٣٠');
    await fireEvent.press(screen.getByTestId('tasmee-to-plus'));
    expect(screen.getByTestId('tasmee-to-value').props.children).toBe('٣٠');
    for (let i = 0; i < 20; i++) {
      await fireEvent.press(screen.getByTestId('tasmee-to-minus'));
    }
    expect(screen.getByTestId('tasmee-to-value').props.children).toBe('١٠');
    await fireEvent.press(screen.getByTestId('tasmee-visibility-gradual'));
    await fireEvent.press(screen.getByTestId('tasmee-start'));
    const active = useTasmee.getState().active!;
    expect(active.config).toMatchObject({ surah: 67, from: 1, to: 10, visibility: 'gradual' });
    expect(active.ayahs).toHaveLength(10);
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeSession');
    expect(screen.queryByText('تنبيهات الأخطاء')).toBeNull();
    expect(screen.queryByText('القراءة مع التتبع')).toBeNull();
  });

  it('session (36): reveals a word by hand, and goes to the summary after the last ayah', async () => {
    useTasmee.getState().start({ surah: 1, from: 1, to: 2, visibility: 'hidden' });
    await wrap(<TasmeeSessionScreen />);
    expect(screen.queryAllByTestId('tasmee-revealed-word')).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('tasmee-hidden-next'));
    expect(screen.getAllByTestId('tasmee-revealed-word')).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('tasmee-recited'));
    expect(screen.getByTestId('tasmee-progress').props.children).toBe('الآية ٢ من ٢');
    await fireEvent.press(screen.getByTestId('tasmee-recited'));

    const [result] = useTasmee.getState().results;
    expect(result.outcomes).toEqual(['review', 'recited']);
    expect(useTasmee.getState().active).toBeNull();
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'REPLACE', payload: { name: 'TasmeeSummary', params: { resultId: result.id } } }));
  });

  it('session (36): pause stops the clock and blocks the recited button', async () => {
    useTasmee.getState().start({ surah: 1, from: 1, to: 2, visibility: 'hidden' });
    await wrap(<TasmeeSessionScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-pause'));
    expect(useTasmee.getState().active!.runningSince).toBeNull();
    expect(screen.getByTestId('tasmee-status').props.children).toBe('الجلسة متوقفة مؤقتاً');
    await fireEvent.press(screen.getByTestId('tasmee-recited'));
    expect(useTasmee.getState().active!.index).toBe(0);
  });

  it('session (36): ending early keeps what was recited, or goes back when nothing was', async () => {
    useTasmee.getState().start({ surah: 1, from: 1, to: 7, visibility: 'hidden' });
    await wrap(<TasmeeSessionScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-end'));
    expect(mockGoBack).toHaveBeenCalled();
    expect(useTasmee.getState().results).toHaveLength(0);
  });

  it('summary (38): counts, recommendations, retry of the ayat to review, and save', async () => {
    const store = useTasmee.getState();
    store.start({ surah: 67, from: 1, to: 3, visibility: 'hidden' });
    store.complete();
    store.reveal();
    store.complete();
    const result = useTasmee.getState().complete()!;
    mockParams = { resultId: result.id };
    await wrap(<TasmeeSummaryScreen />);

    expect(screen.getByTestId('tasmee-tested').props.children).toBe('٣ آيات');
    expect(screen.getByTestId('tasmee-recited-count').props.children).toBe('آيتان');
    expect(screen.getByTestId('tasmee-revealed-count').props.children).toBe('١');
    expect(screen.queryByText('غير مطابقة / زائدة')).toBeNull();
    expect(screen.getByText('يُنصح بمراجعة الآية ٢ بهدوء قبل الانتقال للمقطع التالي.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('tasmee-save'));
    expect(useTasmee.getState().results[0].saved).toBe(true);
    expect(screen.getByText('تم حفظ النتيجة')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('tasmee-retry'));
    expect(useTasmee.getState().active!.ayahs).toEqual([2]);
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'REPLACE', payload: { name: 'TasmeeSession', params: undefined } }));
  });

  it('summary (38): hides recommendations when nothing needs review', async () => {
    const store = useTasmee.getState();
    store.start({ surah: 1, from: 1, to: 1, visibility: 'hidden' });
    const result = store.complete()!;
    mockParams = { resultId: result.id };
    await wrap(<TasmeeSummaryScreen />);
    expect(screen.queryByTestId('tasmee-recommendations')).toBeNull();
    expect(screen.queryByTestId('tasmee-retry')).toBeNull();
    expect(verseIdOf(1, 1)).toBe(1);
    expect(surah(1).ayahCount).toBe(7);
  });
});
