import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import i18n from '../../../shared/i18n/i18n';
import { surah } from '../../quran/quranData';
import { type AyahOutcome, type SessionResult, startSession } from '../tasmeeModel';
import { activity, currentSurahGoal, masterySummary, needsAttention, streakDays, verseStates } from '../tasmeeAnalytics';
import { countLabel, timeAmount } from '../tasmeeFormat';
import { useTasmee } from '../tasmeeStore';
import { TasmeeAnalyticsScreen } from '../TasmeeAnalyticsScreen';
import { TasmeeHubScreen } from '../TasmeeHubScreen';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, dispatch: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: undefined }),
}));

// Thursday 10 December 2026, 09:00 local time. The week started on Saturday 5 December.
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const T0 = at(10, 9);
const MIN = 60_000;
const initial = useTasmee.getState();
const wrap = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);
const t = i18n.t.bind(i18n) as never;

let seq = 0;
function session(s: number, ayahs: number[], outcomes: AyahOutcome[] | 'all', finishedAt: number, minutes = 5): SessionResult {
  const o = outcomes === 'all' ? ayahs.map((): AyahOutcome => 'recited') : outcomes;
  return {
    id: `r${++seq}`,
    surah: s,
    from: Math.min(...ayahs),
    to: Math.max(...ayahs),
    ayahs,
    outcomes: o,
    revealedWords: o.filter(x => x === 'review').length,
    revealedPerAyah: o.map(x => (x === 'review' ? 1 : 0)),
    durationMs: minutes * MIN,
    finishedAt,
    saved: false,
  };
}
const whole = (s: number, finishedAt: number, minutes = 5) =>
  session(s, Array.from({ length: surah(s).ayahCount }, (_, i) => i + 1), 'all', finishedAt, minutes);

const times = {
  fajr: new Date(at(10, 5)),
  sunrise: new Date(at(10, 6, 30)),
  dhuhr: new Date(at(10, 12)),
  asr: new Date(at(10, 15, 30)),
  maghrib: new Date(at(10, 18)),
  isha: new Date(at(10, 19, 30)),
};

beforeEach(() => {
  jest.clearAllMocks();
  useTasmee.setState({ ...initial, active: null, results: [], lastSetup: null });
});

describe('tasmee analytics model', () => {
  it("keeps each ayah's latest outcome and counts the sessions that needed words revealed", () => {
    const newer = session(1, [2], 'all', T0);
    const older = session(1, [2, 3], ['review', 'review'], T0 - MIN);
    const oldest = session(1, [2], ['review'], T0 - 2 * MIN);
    const states = verseStates([newer, older, oldest]);
    expect(states.get(2)).toEqual({ outcome: 'recited', lastAt: T0, reviewCount: 2 });
    expect(states.get(3)).toEqual({ outcome: 'review', lastAt: T0 - MIN, reviewCount: 1 });
  });

  it('counts fully mastered surahs, juz and pages, stability and time', () => {
    const juz30 = Array.from({ length: 37 }, (_, i) => whole(78 + i, T0 - i * MIN, 1));
    const kahf = session(18, [1, 2, 3, 4], ['recited', 'review', 'recited', 'review'], T0, 10);
    const summary = masterySummary([kahf, ...juz30]);
    expect(summary.surahs).toBe(37);
    expect(summary.juz).toBe(1);
    expect(summary.pages).toBe(23); // pages 582–604
    const tested = juz30.reduce((a, r) => a + r.ayahs.length, 0) + 4;
    expect(summary.stability).toBe(Math.round(((tested - 2) / tested) * 100));
    expect(summary.totalMinutes).toBe(47);
    expect(masterySummary([])).toEqual({ surahs: 0, juz: 0, pages: 0, stability: 0, totalMinutes: 0 });
  });

  it('splits today by prayer period, and shows no bars without prayer times', () => {
    const results = [session(1, [1], 'all', at(10, 8), 6), session(1, [2], 'all', at(10, 5, 30), 3), session(1, [3], 'all', at(10, 4), 2), session(1, [4], 'all', at(9, 22), 50)];
    const daily = activity(results, null, 'daily', T0, times);
    expect(daily.minutes).toBe(11);
    expect(daily.bars).toEqual([3, 6, 0, 0, 0, 0, 2]);
    expect(activity(results, null, 'daily', T0, null)).toEqual({ minutes: 11, bars: [] });
  });

  it('adds the session in progress to today', () => {
    const active = { ...startSession({ surah: 1, from: 1, to: 7, visibility: 'hidden' }, T0 - 4 * MIN), updatedAt: T0 - MIN };
    expect(activity([], active, 'daily', T0, times)).toEqual({ minutes: 4, bars: [0, 4, 0, 0, 0, 0, 0] });
  });

  it('splits the week by day from Saturday, and the month by week', () => {
    const results = [session(1, [1], 'all', at(10, 8), 10), session(1, [2], 'all', at(5, 20), 20), session(1, [3], 'all', at(4, 20), 30), session(1, [4], 'all', new Date(2026, 10, 30).getTime(), 40)];
    expect(activity(results, null, 'weekly', T0, null)).toEqual({ minutes: 30, bars: [20, 0, 0, 0, 0, 10, 0] });
    expect(activity(results, null, 'monthly', T0, null)).toEqual({ minutes: 60, bars: [50, 10, 0, 0, 0] });
  });

  it('counts days in a row, from today or yesterday', () => {
    const days = (...d: number[]) => d.map(day => session(1, [1], 'all', at(day, 7)));
    expect(streakDays(days(8, 9, 10), T0)).toBe(3);
    expect(streakDays(days(8, 9), T0)).toBe(2);
    expect(streakDays(days(6, 8, 9, 10), T0)).toBe(3);
    expect(streakDays(days(7, 8), T0)).toBe(0);
  });

  it('follows the surah of the session in progress, else the latest one', () => {
    const results = [session(67, [1, 2, 3], ['recited', 'review', 'recited'], T0), whole(1, T0 - MIN)];
    expect(currentSurahGoal(results, null)).toEqual({ surah: 67, mastered: 2, total: 30, percent: 7 });
    const active = startSession({ surah: 1, from: 1, to: 7, visibility: 'hidden' }, T0);
    expect(currentSurahGoal(results, active)).toEqual({ surah: 1, mastered: 7, total: 7, percent: 100 });
    expect(currentSurahGoal([], null)).toBeNull();
  });

  it('lists the ayat to review, those revealed most often first', () => {
    const results = [session(1, [5, 6], ['review', 'review'], T0), session(1, [6, 7], ['review', 'review'], T0 - MIN), session(1, [4], ['review'], T0 - 2 * MIN)];
    expect(needsAttention(results).map(a => [a.verseId, a.reviewCount])).toEqual([
      [6, 2],
      [5, 1],
      [7, 1],
      [4, 1],
    ]);
  });

  it('counts units in Arabic', () => {
    expect(countLabel(t, 'surah', 12)).toBe('١٢ سورة');
    expect(countLabel(t, 'juz', 3)).toBe('٣ أجزاء');
    expect(countLabel(t, 'day', 14)).toBe('١٤ يوماً');
    expect(timeAmount(t, 25)).toBe('٢٥ دقيقة');
    expect(timeAmount(t, 18 * 60 + 20)).toBe('١٨ ساعة');
    expect(timeAmount(t, 120)).toBe('ساعتان');
  });
});

describe('tasmee analytics screen (41)', () => {
  it('opens from the hub', async () => {
    await wrap(<TasmeeHubScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-analytics'));
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeAnalytics');
  });

  it('shows the summary, switches the activity period, and reviews an ayah', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(T0);
    useTasmee.setState({ results: [session(67, [1, 2], ['recited', 'review'], at(10, 8), 12), whole(1, at(9, 7), 3)] });
    await wrap(<TasmeeAnalyticsScreen />);

    expect(screen.getByTestId('tasmee-summary-units').props.children).toBe('سورة واحدة • ٠ جزءاً');
    expect(screen.getByTestId('tasmee-stability').props.children).toBe('٨٩٪');
    expect(screen.getByTestId('tasmee-pages').props.children).toBe('صفحة واحدة');
    expect(screen.getByTestId('tasmee-time').props.children).toBe('١٥ دقيقة');
    expect(screen.getByTestId('tasmee-activity-total').props.children).toBe('١٢ دقيقة اليوم');
    expect(screen.getByTestId('tasmee-activity-no-times')).toBeTruthy();
    expect(screen.getByTestId('tasmee-goal-value').props.children).toBe('١٢ / ٢٠ دقيقة');
    expect(screen.getByTestId('tasmee-streak').props.children).toBe('يومان');
    expect(screen.queryByTestId('tasmee-streak-stable')).toBeNull();
    expect(screen.getByText('هدف السورة الحالية: سورة الملك')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('tasmee-period-weekly'));
    expect(screen.getByTestId('tasmee-activity-total').props.children).toBe('١٥ دقيقة هذا الأسبوع');
    expect(screen.getAllByTestId(/^tasmee-bar-/)).toHaveLength(7);

    await fireEvent.press(screen.getByTestId('tasmee-review-67-2'));
    expect(useTasmee.getState().active!.ayahs).toEqual([2]);
    expect(useTasmee.getState().active!.config.surah).toBe(67);
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeSession');
    jest.restoreAllMocks();
  });

  it('says when nothing needs attention, and hides the surah goal with no sessions', async () => {
    useTasmee.setState({ results: [whole(1, Date.now())] });
    const { unmount } = await wrap(<TasmeeAnalyticsScreen />);
    expect(screen.getByTestId('tasmee-attention-empty')).toBeTruthy();
    unmount();

    useTasmee.setState({ results: [] });
    await wrap(<TasmeeAnalyticsScreen />);
    expect(screen.queryByTestId('tasmee-surah-goal')).toBeNull();
    expect(screen.queryByTestId('tasmee-attention-empty')).toBeNull();
  });
});
