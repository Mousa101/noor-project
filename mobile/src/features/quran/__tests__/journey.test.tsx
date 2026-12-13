import React from 'react';
import { act, configure, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { PAGE_COUNT } from '../quranData';
import { useQuran } from '../quranStore';
import { JourneyScreen } from '../JourneyScreen';
import { READ_AFTER_MS, averageMinutes, dayKey, expectedFinish, lastWeek, useReadingLog, useReadingRecorder } from '../readingLog';

// The first render loads the whole Quran file, which can take over a second on a busy machine.
configure({ asyncUtilTimeout: 5000 });

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 13, 22).getTime();
const open = () =>
  render(
    <ThemeProvider>
      <JourneyScreen />
    </ThemeProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  useReadingLog.setState({ days: {}, timeMs: {}, sessions: 0, khatmah: { pages: [], completed: 0 }, wird: 10 });
  useQuran.setState({ history: [], savedVerses: [], bookmarkedPages: [] });
});

describe('reading log for the journey', () => {
  it('finishes a khatmah when every page was read, in any order, and starts the next', () => {
    const log = useReadingLog.getState();
    useReadingLog.setState({ khatmah: { pages: Array.from({ length: PAGE_COUNT - 1 }, (_, i) => i + 1), completed: 0 } });
    log.pageRead(5, NOW); // read before: not a new page
    expect(useReadingLog.getState().khatmah.completed).toBe(0);
    log.pageRead(PAGE_COUNT, NOW);
    expect(useReadingLog.getState().khatmah).toEqual({ pages: [], completed: 1 });
  });

  it('estimates the end from the recent pace', () => {
    const days = { [dayKey(NOW - DAY)]: [1, 2, 3, 4, 5, 6], [dayKey(NOW)]: [7, 8, 9, 10] }; // 5 a day since it began
    expect(dayKey(expectedFinish(days, 50, NOW)!.getTime())).toBe(dayKey(NOW + 10 * DAY));
    expect(expectedFinish({ [dayKey(NOW - 30 * DAY)]: [1] }, 50, NOW)).toBeNull();
    expect(lastWeek(days, NOW).map(d => d.pages)).toEqual([0, 0, 0, 0, 0, 6, 4]);
    expect(averageMinutes({ a: 10 * 60_000, b: 20 * 60_000 })).toBe(15);
    expect(averageMinutes({})).toBeNull();
  });

  it('records a page after a while, with one session and its time, and nothing for leafing through', async () => {
    jest.useFakeTimers({ now: NOW });
    const hook = await renderHook(({ page, focused }: { page: number; focused: boolean }) => useReadingRecorder(page, focused), { initialProps: { page: 1, focused: true } });
    await act(async () => jest.advanceTimersByTime(2000));
    await hook.rerender({ page: 2, focused: true });
    await act(async () => jest.advanceTimersByTime(READ_AFTER_MS + 5000));
    await hook.rerender({ page: 3, focused: true });
    await act(async () => jest.advanceTimersByTime(READ_AFTER_MS));
    await hook.rerender({ page: 3, focused: false }); // tafsir opened over the Mushaf
    await act(async () => jest.advanceTimersByTime(60_000));
    await hook.unmount();
    const log = useReadingLog.getState();
    expect(log.days).toEqual({ [dayKey(NOW)]: [2, 3] });
    expect(log.sessions).toBe(1);
    expect(log.timeMs[dayKey(NOW)]).toBe(2 * READ_AFTER_MS + 5000);
    jest.useRealTimers();
  });
});

describe('Quran journey (25)', () => {
  it('starts empty, with a way in', async () => {
    await open();
    expect(screen.getByTestId('journey-percent')).toHaveTextContent(/٠/);
    expect(screen.getByTestId('journey-no-marks')).toBeTruthy();
    expect(screen.queryByTestId('journey-average')).toBeNull();
    await fireEvent.press(screen.getByTestId('journey-continue'));
    expect(mockNavigate).toHaveBeenCalledWith('MushafReader', { page: 1 });
  });

  it('shows the khatmah, the wird and the marks, and changes the goal', async () => {
    const pages = Array.from({ length: 8 }, (_, i) => 290 + i);
    useReadingLog.setState({ days: { [dayKey(Date.now())]: pages }, khatmah: { pages: Array.from({ length: 302 }, (_, i) => i + 1), completed: 2 } });
    useQuran.setState({ history: [{ surah: 18, verseId: 2141, page: 293, at: 1 }], bookmarkedPages: [237], savedVerses: [262] });
    await open();
    expect(screen.getByTestId('journey-percent')).toHaveTextContent(/٥٠/);
    expect(screen.getByTestId('journey-completed')).toHaveTextContent(/٢/);
    expect(screen.getByTestId('journey-wird-left')).toHaveTextContent(/٢/);
    await fireEvent.press(screen.getByTestId('journey-wird-less'));
    await fireEvent.press(screen.getByTestId('journey-wird-less'));
    expect(useReadingLog.getState().wird).toBe(8);
    expect(screen.getByTestId('journey-wird-left')).toHaveTextContent('اكتمل ورد اليوم');
    await fireEvent.press(screen.getByTestId('journey-mark-verse-262'));
    expect(mockNavigate).toHaveBeenCalledWith('MushafReader', { page: 42, verseId: 262 });
    await fireEvent.press(screen.getByTestId('journey-mark-page-237'));
    expect(mockNavigate).toHaveBeenLastCalledWith('MushafReader', { page: 237 });
  });
});
