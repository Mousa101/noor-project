import React from 'react';
import { Alert } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '../../../api/client';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { usePreferences } from '../../../shared/preferences/preferencesStore';
import { useAudio } from '../../audio/audioStore';
import { authService } from '../../auth/authService';
import { useSession } from '../../auth/sessionStore';
import { useQuran } from '../../quran/quranStore';
import { dayKey, pagesRead, readingStreak, useReadingLog } from '../../quran/readingLog';
import { useTasmee } from '../../tasmee/tasmeeStore';
import { ProfileScreen } from '../ProfileScreen';

// The first render loads the whole Quran file, which can take over a second on a busy machine.
configure({ asyncUtilTimeout: 5000 });

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
const getSpy = jest
  .spyOn(api, 'GET')
  .mockImplementation((() =>
    Promise.resolve({ data: [{ id: 'c1', handle: 'c1', displayName: 'Test creator', headline: null, isVerified: true, notifyOnPublish: false, followedAt: '' }], response: {} })) as never);

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <ThemeProvider>
        <ProfileScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
const DAY = 86_400_000;
const NOW = new Date(2026, 11, 13, 22).getTime();

beforeEach(() => {
  jest.clearAllMocks();
  useSession.getState().setGuest();
  useReadingLog.setState({ days: {} });
  useQuran.setState({ history: [], savedVerses: [], fontStep: 1 });
  useTasmee.setState({ results: [], active: null });
  useAudio.setState({ favouriteReciters: [] });
  usePreferences.setState({ theme: 'auto' });
});

describe('reading log', () => {
  it('counts a page once a day, and the days in a row', () => {
    const { pageRead } = useReadingLog.getState();
    pageRead(1, NOW - 2 * DAY);
    pageRead(2, NOW - DAY);
    pageRead(2, NOW - DAY);
    expect(pagesRead(useReadingLog.getState().days)).toBe(2);
    expect(readingStreak(useReadingLog.getState().days, NOW)).toBe(2); // today is still open
    pageRead(2, NOW);
    expect(readingStreak(useReadingLog.getState().days, NOW)).toBe(3);
    expect(readingStreak({ [dayKey(NOW - 3 * DAY)]: [1] }, NOW)).toBe(0);
  });
});

describe('profile (27)', () => {
  it('works for guests, offers sign-in, and asks the server for nothing', async () => {
    await open();
    expect(screen.getByTestId('profile-name')).toHaveTextContent('زائر');
    expect(screen.getByTestId('profile-tasmee-empty')).toBeTruthy();
    expect(screen.queryByTestId('profile-continue')).toBeNull();
    expect(screen.queryByTestId('profile-signout')).toBeNull();
    await fireEvent.press(screen.getByTestId('profile-signin'));
    expect(mockNavigate).toHaveBeenCalledWith('Auth');
    expect(getSpy).not.toHaveBeenCalled();
  });

  it('shows the account with its creators, and signs out only after asking', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const logout = jest.spyOn(authService, 'logout').mockResolvedValue(undefined);
    useSession.setState({ status: 'registered', user: { id: 'u1', email: 'a@b.test', displayName: 'Test User', emailConfirmed: false } });
    await open();
    expect(screen.getByTestId('profile-name')).toHaveTextContent('Test User');
    await waitFor(() => expect(screen.getByTestId('profile-creator-c1')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('profile-signout'));
    expect(logout).not.toHaveBeenCalled();
    alert.mock.calls[0][2]!.find(b => b.style === 'destructive')!.onPress!();
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('continues the last reading and shows what was recited', async () => {
    useReadingLog.setState({ days: { [dayKey(Date.now())]: [293, 294] } });
    useQuran.setState({ history: [{ surah: 18, verseId: 2141, page: 293, at: 1 }] });
    useTasmee.getState().start({ surah: 112, from: 1, to: 4, visibility: 'hidden' });
    for (let i = 0; i < 4; i++) {
      useTasmee.getState().complete();
    }
    await open();
    expect(screen.getByTestId('profile-stat-pages')).toHaveTextContent(/٢/);
    expect(screen.getByTestId('profile-last-reading')).toHaveTextContent(/الكهف/);
    expect(screen.getByTestId('profile-mastered')).toHaveTextContent(/الإخلاص/);
    await fireEvent.press(screen.getByTestId('profile-continue'));
    expect(mockNavigate).toHaveBeenCalledWith('MushafReader', { page: 293, verseId: 2141 });
  });

  it('changes the theme and opens the saved verses', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('profile-dark'));
    expect(usePreferences.getState().theme).toBe('dark');
    await fireEvent.press(screen.getByTestId('profile-saved-verses'));
    expect(mockNavigate).toHaveBeenCalledWith('Saved', { tab: 'verses' });
  });
});
