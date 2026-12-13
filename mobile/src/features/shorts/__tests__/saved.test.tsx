import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '../../../api/client';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { useQuran } from '../../quran/quranStore';
import { SavedScreen } from '../SavedScreen';
import { fetchShortsByIds } from '../shortsApi';
import { useShorts } from '../shortsStore';

// The first render loads the whole Quran file, which can take over a second on a busy machine.
configure({ asyncUtilTimeout: 5000 });

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: undefined }),
}));

const short = (id: string, verse: number) => ({
  id,
  title: `test ${id}`,
  description: null,
  fromVerseId: verse,
  toVerseId: verse,
  reciterName: null,
  riwayah: null,
  topicCode: null,
  durationMs: 12_000,
  width: 540,
  height: 960,
  publishedAt: '2026-12-11T00:00:00Z',
  viewCount: 1,
  posterUrl: null,
  creator: null,
  isTestData: true,
});
// "gone" is saved but no longer published.
const PUBLISHED = [short('a', 8), short('b', 262), short('c', 6222)];
const getSpy = jest.spyOn(api, 'GET').mockImplementation(((path: string, init?: { params?: { query?: { ids?: string[] } } }) => {
  const ids = init?.params?.query?.ids ?? [];
  const data =
    path === '/api/v1/shorts/lookup'
      ? ids.flatMap(id => PUBLISHED.filter(s => s.id === id))
      : [{ id: 's1', title: 'series one', description: null, badge: null, topicCode: null, isFeatured: false, isEditorial: true, shortCount: 3, durationMs: 1, coverUrl: null, isTestData: true }];
  return Promise.resolve({ data, response: {} });
}) as never);
const lookups = () => getSpy.mock.calls.filter(c => (c[0] as string) === '/api/v1/shorts/lookup').length;

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <ThemeProvider>
        <SavedScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  useShorts.setState({ savedShorts: ['c', 'b', 'gone', 'a'], savedAt: { c: Date.now() }, savedSeries: ['s1'] });
  useQuran.setState({ savedVerses: [1, 262] });
});

describe('saved (21)', () => {
  it('asks for many shorts in parts', async () => {
    await fetchShortsByIds(Array.from({ length: 120 }, (_, i) => `x${i}`));
    expect(lookups()).toBe(3);
  });

  it('records when a short was saved', () => {
    useShorts.setState({ savedShorts: [], savedAt: {} });
    useShorts.getState().toggleSavedShort('n', 123);
    expect(useShorts.getState().savedAt).toEqual({ n: 123 });
    useShorts.getState().toggleSavedShort('n');
    expect(useShorts.getState()).toMatchObject({ savedShorts: [], savedAt: {} });
  });

  it('plays the saved shorts from the one touched, newest first', async () => {
    await open();
    await waitFor(() => expect(screen.getByTestId('saved-play-b')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('saved-play-b'));
    expect(mockNavigate).toHaveBeenCalledWith('ShortsFeed', { shortIds: ['b', 'a', 'c'] });
    await fireEvent.press(screen.getByTestId('saved-sort'));
    await fireEvent.press(screen.getByTestId('saved-play-all'));
    expect(mockNavigate).toHaveBeenLastCalledWith('ShortsFeed', { shortIds: ['a', 'b', 'c'] });
  });

  it('removes one, several, and those no longer published, without loading again', async () => {
    await open();
    await waitFor(() => expect(screen.getByTestId('saved-gone')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('saved-gone-remove'));
    expect(useShorts.getState().savedShorts).toEqual(['c', 'b', 'a']);
    await fireEvent.press(screen.getByTestId('saved-remove-b'));
    expect(useShorts.getState().savedShorts).toEqual(['c', 'a']);
    await fireEvent.press(screen.getByTestId('saved-select'));
    expect(screen.queryByTestId('saved-remove-chosen')).toBeNull();
    await fireEvent.press(screen.getByTestId('choose-a'));
    await fireEvent.press(screen.getByTestId('choose-c'));
    await fireEvent.press(screen.getByTestId('saved-remove-chosen'));
    expect(useShorts.getState().savedShorts).toEqual([]);
    expect(screen.getByTestId('saved-empty')).toBeTruthy();
    expect(lookups()).toBe(1);
  });

  it('searches by surah name, and lists verses and series', async () => {
    await open();
    await waitFor(() => expect(screen.getByTestId('saved-short-c')).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId('saved-search'), 'الاخلاص');
    expect(screen.getByTestId('saved-short-c')).toBeTruthy();
    expect(screen.queryByTestId('saved-short-a')).toBeNull();
    await fireEvent.press(screen.getByTestId('saved-tab-verses'));
    expect(screen.getByTestId('saved-no-match')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('saved-search'), '');
    await fireEvent.press(screen.getByTestId('saved-tafsir-262'));
    expect(mockNavigate).toHaveBeenCalledWith('Tafsir', { verseId: 262 });
    await fireEvent.press(screen.getByTestId('saved-remove-1'));
    expect(useQuran.getState().savedVerses).toEqual([262]);
    await fireEvent.press(screen.getByTestId('saved-tab-series'));
    await waitFor(() => expect(screen.getByTestId('creator-series-s1')).toBeTruthy());
  });
});
