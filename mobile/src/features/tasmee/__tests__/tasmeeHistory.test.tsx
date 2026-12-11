import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { type SessionResult, finish, completeAyah, isReviewed, revealWord, startSession } from '../tasmeeModel';
import { accuracyPercent, filterHistory, historyStats, matchesQuery, revealNotes, startOfWeek } from '../tasmeeHistory';
import { durationLabel, revealedLabel, weekSessionsLabel } from '../tasmeeFormat';
import { useTasmee } from '../tasmeeStore';
import { TasmeeHistoryScreen } from '../TasmeeHistoryScreen';
import { TasmeeHubScreen } from '../TasmeeHubScreen';
import i18n from '../../../shared/i18n/i18n';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, dispatch: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: undefined }),
}));

// Thursday 10 December 2026, 09:00 local time. The week started on Saturday 5 December.
const T0 = new Date(2026, 11, 10, 9, 0).getTime();
const DAY = 86_400_000;
const initial = useTasmee.getState();
const wrap = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);
const t = i18n.t.bind(i18n) as never;

function result(over: Partial<SessionResult> & Pick<SessionResult, 'id'>): SessionResult {
  return {
    surah: 67,
    from: 1,
    to: 4,
    ayahs: [1, 2, 3, 4],
    outcomes: ['recited', 'recited', 'recited', 'recited'],
    revealedWords: 0,
    revealedPerAyah: [0, 0, 0, 0],
    durationMs: 5 * 60_000,
    finishedAt: T0,
    saved: false,
    ...over,
  };
}

const clean = result({ id: 'mulk' });
const withReveals = result({
  id: 'kahf',
  surah: 18,
  from: 1,
  to: 3,
  ayahs: [1, 2, 3],
  outcomes: ['review', 'recited', 'review'],
  revealedWords: 3,
  revealedPerAyah: [2, 0, 1],
  durationMs: 8 * 60_000 + 24_000,
  finishedAt: T0 - DAY,
});
const lastWeek = result({ id: 'yaseen', surah: 36, from: 1, to: 2, ayahs: [1, 2], outcomes: ['recited', 'recited'], revealedPerAyah: [0, 0], finishedAt: T0 - 6 * DAY });

beforeEach(() => {
  jest.clearAllMocks();
  useTasmee.setState({ ...initial, active: null, results: [], lastSetup: null });
});

describe('tasmee history model', () => {
  it('marks a session reviewed when nothing needed review, and pending otherwise', () => {
    let s = startSession({ surah: 67, from: 1, to: 2, visibility: 'hidden' }, T0);
    s = completeAyah(s, T0);
    expect(finish(s, T0)!.reviewed).toBe(true);
    s = completeAyah(revealWord(s, T0), T0);
    expect(finish(s, T0)!.reviewed).toBe(false);
  });

  it('derives the status for results saved before the flag existed', () => {
    expect(isReviewed({ ...withReveals, reviewed: undefined })).toBe(false);
    expect(isReviewed({ ...clean, reviewed: undefined })).toBe(true);
    expect(isReviewed({ ...withReveals, reviewed: true })).toBe(true);
  });

  it('starts the week on Saturday', () => {
    expect(new Date(startOfWeek(T0)).getDay()).toBe(6);
    expect(startOfWeek(T0)).toBe(new Date(2026, 11, 5).getTime());
    const saturday = new Date(2026, 11, 5, 20).getTime();
    expect(startOfWeek(saturday)).toBe(new Date(2026, 11, 5).getTime());
  });

  it('sums this week, the share recited without help, reviewed and pending, and the time', () => {
    expect(historyStats([clean, withReveals, lastWeek], T0)).toEqual({
      weekSessions: 2,
      percent: Math.round((7 / 9) * 100),
      reviewed: 2,
      pending: 1,
      totalMinutes: 18,
    });
    expect(historyStats([], T0)).toEqual({ weekSessions: 0, percent: 0, reviewed: 0, pending: 0, totalMinutes: 0 });
  });

  it('filters by status and revealed words, and searches by surah name, number or ayah', () => {
    const all = [clean, withReveals, lastWeek];
    expect(filterHistory(all, 'pending', '').map(r => r.id)).toEqual(['kahf']);
    expect(filterHistory(all, 'reviewed', '').map(r => r.id)).toEqual(['mulk', 'yaseen']);
    expect(filterHistory(all, 'revealed', '').map(r => r.id)).toEqual(['kahf']);
    expect(matchesQuery(withReveals, 'الكهف')).toBe(true);
    expect(matchesQuery(withReveals, '١٨')).toBe(true);
    expect(matchesQuery(clean, '3')).toBe(true);
    expect(matchesQuery(clean, '٩')).toBe(false);
    expect(matchesQuery(clean, 'الكهف')).toBe(false);
  });

  it('lists the ayat where words were revealed, and the share recited without help', () => {
    expect(revealNotes(withReveals)).toEqual([
      { ayah: 1, words: 2 },
      { ayah: 3, words: 1 },
    ]);
    expect(accuracyPercent(withReveals)).toBe(33);
    expect(accuracyPercent(clean)).toBe(100);
  });

  it('formats durations and counts in Arabic', () => {
    expect(durationLabel(t, 8 * 60_000 + 24_000)).toBe('٨ د ٢٤ ث');
    expect(durationLabel(t, 65_000)).toBe('١ د ٠٥ ث');
    expect(revealedLabel(t, 2)).toBe('كلمتان مكشوفتان');
    expect(revealedLabel(t, 3)).toBe('٣ كلمات مكشوفة');
    expect(weekSessionsLabel(t, 6)).toBe('أتممت ٦ جلسات هذا الأسبوع');
    expect(weekSessionsLabel(t, 0)).toBe('لم تُتمّ أي جلسة هذا الأسبوع');
  });
});

describe('tasmee history screen (40)', () => {
  it('opens from the hub', async () => {
    await wrap(<TasmeeHubScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-mode-history'));
    expect(mockNavigate).toHaveBeenCalledWith('TasmeeHistory');
  });

  it('shows the stats and sessions, filters, and empties with a way back', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(T0 + 60_000);
    useTasmee.setState({ results: [clean, withReveals, lastWeek] });
    await wrap(<TasmeeHistoryScreen />);

    expect(screen.getByTestId('tasmee-history-week').props.children).toBe('أتممت جلستين هذا الأسبوع');
    expect(screen.getByTestId('tasmee-stat-reviewed').props.children).toBe('٢');
    expect(screen.getByTestId('tasmee-stat-pending').props.children).toBe('١');
    expect(screen.getByText('٣ كلمات مكشوفة')).toBeTruthy();
    expect(screen.getAllByText('دون كشف')).toHaveLength(2);

    await fireEvent.press(screen.getByTestId('tasmee-filter-pending'));
    expect(screen.getByTestId('tasmee-history-kahf')).toBeTruthy();
    expect(screen.queryByTestId('tasmee-history-mulk')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('tasmee-history-search'), 'يس');
    expect(screen.getByText('لا توجد جلسات مطابقة')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tasmee-history-reset'));
    expect(screen.getByTestId('tasmee-history-yaseen')).toBeTruthy();
    jest.restoreAllMocks();
  });

  it('opens a session and marks it reviewed', async () => {
    useTasmee.setState({ results: [withReveals] });
    await wrap(<TasmeeHistoryScreen />);
    await fireEvent.press(screen.getByTestId('tasmee-history-kahf'));
    expect(screen.getByTestId('tasmee-sheet-revealed').props.children).toBe('٣');
    expect(screen.getByTestId('tasmee-sheet-accuracy').props.children).toBe('٣٣٪');
    expect(screen.getByTestId('tasmee-note-1')).toBeTruthy();
    expect(screen.getByTestId('tasmee-note-3')).toBeTruthy();
    expect(screen.queryByLabelText('استماع للتسجيل')).toBeNull();

    await fireEvent.press(screen.getByTestId('tasmee-toggle-reviewed'));
    expect(useTasmee.getState().results[0].reviewed).toBe(true);
    expect(screen.queryByTestId('tasmee-history-sheet')).toBeNull();
    expect(screen.getByTestId('tasmee-stat-pending').props.children).toBe('٠');
  });

  it('says so when there is no session yet', async () => {
    await wrap(<TasmeeHistoryScreen />);
    expect(screen.getByText('لا توجد جلسات بعد')).toBeTruthy();
    expect(screen.queryByTestId('tasmee-history-reset')).toBeNull();
  });
});
