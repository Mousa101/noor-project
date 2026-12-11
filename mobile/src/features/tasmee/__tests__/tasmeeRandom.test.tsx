import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { juzOf, verseIdOf } from '../../quran/quranData';
import { type SessionResult, ayahWords } from '../tasmeeModel';
import { answerOf, candidates, completeCue, pickQuestion, secondsLeft, testedVerses } from '../tasmeeRandom';
import { useTasmee } from '../tasmeeStore';
import { TasmeeHubScreen } from '../TasmeeHubScreen';
import { TasmeeRandomScreen } from '../TasmeeRandomScreen';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, dispatch: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: undefined }),
}));

const initial = useTasmee.getState();
const wrap = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);
const v = verseIdOf;

function result(surah: number, ayahs: number[]): SessionResult {
  return {
    id: `r${surah}-${ayahs[0]}`,
    surah,
    from: ayahs[0],
    to: ayahs[ayahs.length - 1],
    ayahs,
    outcomes: ayahs.map(() => 'recited' as const),
    revealedWords: 0,
    revealedPerAyah: ayahs.map(() => 0),
    durationMs: 60_000,
    finishedAt: 0,
    saved: false,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  useTasmee.setState({ ...initial, active: null, results: [], randomMode: 'ayat', randomTimer: false });
});

describe('random test model', () => {
  it('pools every tested ayah once, in Mushaf order', () => {
    expect(testedVerses([result(67, [3, 4]), result(1, [1, 2]), result(67, [4, 5])])).toEqual([1, 2, v(67, 3), v(67, 4), v(67, 5)]);
  });

  it('asks only what each mode can ask', () => {
    const pool = [v(1, 7), v(2, 141), v(2, 142), v(55, 1), v(55, 2)];
    expect(candidates('ayat', pool)).toEqual(pool);
    expect(ayahWords(v(55, 1))).toHaveLength(1);
    expect(candidates('complete', pool)).not.toContain(v(55, 1));
    expect(candidates('continue', pool)).not.toContain(v(1, 7));
    expect(juzOf(v(2, 142))).toBe(juzOf(v(2, 141)) + 1);
    expect(candidates('beginnings', pool)).toEqual([v(1, 1), v(2, 1), v(2, 142), v(55, 1)]);
  });

  it('picks a question at random, not the same ayah twice in a row', () => {
    const pool = [v(67, 1), v(67, 2), v(67, 3)];
    expect(pickQuestion('ayat', pool, null, () => 0)).toEqual({ mode: 'ayat', verseId: v(67, 1), cue: 0 });
    expect(pickQuestion('ayat', pool, v(67, 1), () => 0)!.verseId).toBe(v(67, 2));
    expect(pickQuestion('ayat', [v(67, 1)], v(67, 1), () => 0)!.verseId).toBe(v(67, 1));
    expect(pickQuestion('ayat', [], null)).toBeNull();
    const words = ayahWords(v(67, 2)).length;
    expect(pickQuestion('complete', [v(67, 2)], null)).toEqual({ mode: 'complete', verseId: v(67, 2), cue: completeCue(words) });
    expect(pickQuestion('beginnings', [v(2, 142)], null, () => 0.99)).toEqual({ mode: 'beginnings', verseId: v(2, 142), cue: ayahWords(v(2, 142)).length, opens: 'juz' });
  });

  it('answers with the ayah, its rest, or the ayah after it', () => {
    const id = v(67, 2);
    const words = ayahWords(id);
    expect(answerOf({ mode: 'ayat', verseId: id, cue: 0 })).toEqual({ verseId: id, words });
    expect(answerOf({ mode: 'complete', verseId: id, cue: 3 })).toEqual({ verseId: id, words: words.slice(3) });
    expect(answerOf({ mode: 'continue', verseId: id, cue: words.length })).toEqual({ verseId: id + 1, words: ayahWords(id + 1) });
    expect(completeCue(1)).toBe(1);
    expect(completeCue(7)).toBe(3);
  });

  it('counts the seconds left', () => {
    expect(secondsLeft(10_000, 0)).toBe(10);
    expect(secondsLeft(10_000, 9_001)).toBe(1);
    expect(secondsLeft(10_000, 12_000)).toBe(0);
  });
});

describe('random test screen (42)', () => {
  it('opens from the hub', async () => {
    await wrap(<TasmeeHubScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-mode-random'));
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeRandom');
  });

  it('asks to recite first when nothing was tested', async () => {
    await wrap(<TasmeeRandomScreen />);
    expect(screen.getByTestId('tasmee-random-empty')).toBeTruthy();
    expect(screen.queryByTestId('tasmee-random-next')).toBeNull();
    await fireEvent.press(screen.getByTestId('tasmee-random-start'));
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeRange');
  });

  it('asks from tested ayat in each mode and reveals the answer by hand', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    useTasmee.setState({ results: [result(67, [1, 2, 3])] });
    await wrap(<TasmeeRandomScreen />);

    expect(screen.getByTestId('tasmee-random-ayah').props.children).toBe('آية ١');
    expect(screen.getByTestId('tasmee-random-badge').props.children).toBe('آيات عشوائية');
    expect(screen.getByTestId('tasmee-random-hidden')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tasmee-random-reveal'));
    expect(screen.getByText(ayahWords(v(67, 1)).join(' '), { exact: false })).toBeTruthy();
    expect(screen.queryByTestId('tasmee-random-reveal')).toBeNull();

    await fireEvent.press(screen.getByTestId('tasmee-random-mode-complete'));
    expect(useTasmee.getState().randomMode).toBe('complete');
    expect(screen.getByTestId('tasmee-random-ayah').props.children).toBe('آية ٢');
    expect(screen.getByTestId('tasmee-random-badge').props.children).toBe('أكمل الآية');
    expect(screen.getByTestId('tasmee-random-reveal')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('tasmee-random-mode-continue'));
    await fireEvent.press(screen.getByTestId('tasmee-random-reveal'));
    expect(screen.getByText('الآية ٢')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('tasmee-random-next'));
    expect(screen.getByTestId('tasmee-random-ayah').props.children).toBe('آية ٢');
    expect(screen.getByTestId('tasmee-random-reveal')).toBeTruthy();
  });

  it('counts down 45 seconds, stops at the reveal, and resets', async () => {
    jest.useFakeTimers();
    useTasmee.setState({ results: [result(67, [1, 2, 3])] });
    await wrap(<TasmeeRandomScreen />);
    await fireEvent(screen.getByTestId('tasmee-random-timer'), 'press');
    expect(useTasmee.getState().randomTimer).toBe(true);
    expect(screen.getByTestId('tasmee-random-left').props.children).toBe('00:45');

    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(screen.getByTestId('tasmee-random-left').props.children).toBe('00:35');

    await fireEvent.press(screen.getByTestId('tasmee-random-reveal'));
    await act(async () => {
      jest.advanceTimersByTime(5_000);
    });
    expect(screen.getByTestId('tasmee-random-left').props.children).toBe('00:35');

    await fireEvent.press(screen.getByTestId('tasmee-random-reset'));
    expect(screen.getByTestId('tasmee-random-left').props.children).toBe('00:45');
    await act(async () => {
      jest.advanceTimersByTime(50_000);
    });
    expect(screen.getByTestId('tasmee-random-left').props.children).toBe('00:00');
    expect(screen.getByText('انتهى الوقت')).toBeTruthy();
    jest.useRealTimers();
  });
});
