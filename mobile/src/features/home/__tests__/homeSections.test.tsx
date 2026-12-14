import React from 'react';
import { configure, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { wirdItems } from '../../adhkar/adhkarModel';
import { useAdhkar } from '../../adhkar/adhkarStore';
import { splitBasmala, verseIdOf } from '../../quran/quranData';
import { useQuran } from '../../quran/quranStore';
import { dayKey, useReadingLog } from '../../quran/readingLog';
import { fetchFeed } from '../../shorts/shortsApi';
import { HomeSections } from '../HomeSections';
import { verseOfDay } from '../verseOfDay';

// The first test loads the Quran file.
configure({ asyncUtilTimeout: 5000 });
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('../../shorts/shortsApi', () => ({ ...jest.requireActual('../../shorts/shortsApi'), fetchFeed: jest.fn() }));
const feed = fetchFeed as jest.Mock;

// 14 Dec 2026, 18:00 on the phone's clock.
const NOW = new Date(2026, 11, 14, 18, 0).getTime();
const MINUTE = 60_000;
const short = (id: string) => ({ id, title: `مقطع ${id}`, durationMs: 45_000, viewCount: 12, posterUrl: null, creator: null });

let client: QueryClient;
const open = (iftar: Date | null = null) =>
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <HomeSections iftar={iftar} minute={NOW / MINUTE} />
      </ThemeProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  feed.mockResolvedValue({ items: [], nextCursor: null });
  useQuran.setState({ history: [], bookmarkedPages: [] });
  useReadingLog.setState({ days: {}, timeMs: {}, wird: 10 });
  useAdhkar.setState({ wird: { day: '', morning: {}, evening: {} } });
});
afterEach(() => client.clear());

describe('home, lower half (01)', () => {
  it('starts the wird at the first page for a new reader', async () => {
    await open();
    expect(screen.getByTestId('home-wird-today')).toHaveTextContent(/٠ من أصل ١٠/);
    await fireEvent.press(screen.getByTestId('home-wird-continue'));
    expect(mockNavigate).toHaveBeenCalledWith('MushafReader', { page: 1, verseId: undefined });
  });

  it('continues where the reader stopped, and bookmarks that page', async () => {
    const verseId = verseIdOf(18, 24);
    useQuran.setState({ history: [{ surah: 18, verseId, page: 296, at: NOW }] });
    useReadingLog.setState({ days: { [dayKey(NOW)]: [290, 291, 292, 293, 294, 295, 296, 297] }, timeMs: { [dayKey(NOW)]: 16 * MINUTE } });
    await open();
    expect(screen.getByTestId('home-wird-place')).toHaveTextContent(/الكهف.*٢٩٦.*٢٤/);
    expect(screen.getByTestId('home-wird')).toHaveTextContent(/٨٠٪/);
    // Two pages left at two minutes a page.
    expect(screen.getByTestId('home-wird')).toHaveTextContent(/٤ د/);
    await fireEvent.press(screen.getByTestId('home-bookmark'));
    expect(useQuran.getState().bookmarkedPages).toEqual([296]);
    await fireEvent.press(screen.getByTestId('home-wird-continue'));
    expect(mockNavigate).toHaveBeenCalledWith('MushafReader', { page: 296, verseId });
  });

  it("shows the day's verse exactly as in the Quran package, and its tafsir", async () => {
    await open();
    const verseId = verseOfDay(dayKey(NOW));
    expect(screen.getByTestId('home-verse-text').props.children).toBe(splitBasmala(verseId).rest);
    // That day's is al-Kahf 1, which the source joins to the basmala.
    expect(splitBasmala(verseId).basmala).not.toBeNull();
    await fireEvent.press(screen.getByTestId('home-verse-tafsir'));
    expect(mockNavigate).toHaveBeenCalledWith('Tafsir', { verseId });
    expect(verseOfDay('2026-12-15')).not.toBe(verseOfDay('2026-12-14'));
    expect(verseOfDay('2026-12-20')).toBe(verseOfDay('2026-12-14'));
  });

  it('counts the adhkar of this time of day', async () => {
    const [first] = wirdItems();
    useAdhkar.setState({ wird: { day: '2026-12-14', morning: {}, evening: { [first.id]: first.repeat } } });
    await open();
    expect(screen.getByTestId('home-adhkar')).toHaveTextContent(/أذكار المساء/);
    expect(screen.getByTestId('home-adhkar-count')).toHaveTextContent(/ ١ من/);
    await fireEvent.press(screen.getByTestId('home-adhkar-open'));
    expect(mockNavigate).toHaveBeenCalledWith('AdhkarReader', { wird: 'evening' });
  });

  it('shows the iftar card only when there is one', async () => {
    await open(new Date(NOW + 201 * MINUTE));
    expect(screen.getByTestId('home-iftar-left')).toHaveTextContent(/٣:٢١/);
    await fireEvent.press(screen.getByTestId('home-iftar-duas'));
    expect(mockNavigate).toHaveBeenCalledWith('AdhkarChapter', { chapterIds: [68] });
  });

  it('opens a short in the feed, and leaves the section out without the server', async () => {
    feed.mockResolvedValue({ items: ['a', 'b', 'c', 'd'].map(short), nextCursor: null });
    await open();
    await fireEvent.press(await screen.findByTestId('home-short-b'));
    expect(mockNavigate).toHaveBeenCalledWith('ShortsFeed', { shortIds: ['b', 'c'] });
    expect(screen.queryByTestId('home-short-d')).toBeNull();
    expect(screen.queryByTestId('home-iftar')).toBeNull();
  });

  it('has no shorts section when the server cannot be reached', async () => {
    feed.mockRejectedValue(new Error('offline'));
    await open();
    expect(screen.queryByTestId('home-shorts')).toBeNull();
    expect(screen.getByTestId('home-verse')).toBeTruthy();
  });
});
