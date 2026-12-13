import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '../../../api/client';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { useSession } from '../../auth/sessionStore';
import { CreatorScreen } from '../CreatorScreen';
import { CreatorShortsScreen } from '../CreatorShortsScreen';
import { surahCounts } from '../creators';
import { useShorts } from '../shortsStore';

// The first render loads the whole Quran file, which can take over a second on a busy machine.
configure({ asyncUtilTimeout: 5000 });

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: { creatorId: 'c1' } }),
}));

const short = (id: string) => ({
  id,
  title: `test ${id}`,
  description: null,
  fromVerseId: 8,
  toVerseId: 9,
  reciterName: null,
  riwayah: null,
  topicCode: null,
  durationMs: 12_000,
  width: 540,
  height: 960,
  publishedAt: new Date().toISOString(),
  viewCount: 5,
  posterUrl: null,
  creator: null,
  isTestData: true,
});
const SERIES = [{ id: 's1', title: 'series one', description: null, badge: null, topicCode: null, isFeatured: false, isEditorial: false, shortCount: 3, durationMs: 1000, coverUrl: null, isTestData: true }];
// Al-Fatihah + Al-Baqarah in one range, Al-Baqarah alone twice.
const RANGES = [
  { fromVerseId: 7, toVerseId: 8, count: 1 },
  { fromVerseId: 8, toVerseId: 9, count: 2 },
];

type Query = { sort?: string; fromVerse?: number; toVerse?: number; q?: string; cursor?: string };
let following = false;
let notify = false;
let pages: (query: Query) => { items: unknown[]; nextCursor: string | null };
const state = () => ({ data: { creatorId: 'c1', isFollowing: following, notifyOnPublish: notify, followerCount: following ? 11 : 10 }, response: {} });

const getSpy = jest.spyOn(api, 'GET').mockImplementation(((path: string, init?: { params?: { query?: Query } }) => {
  const data =
    path === '/api/v1/creators/{id}'
      ? { id: 'c1', handle: 'c1', displayName: 'Test creator', headline: 'headline', bio: 'bio', isVerified: true, followerCount: 10, shortCount: 3, seriesCount: 1, isFollowing: following, notifyOnPublish: notify, isTestData: true }
      : path === '/api/v1/creators/{id}/series'
      ? SERIES
      : path === '/api/v1/creators/{id}/shorts/verses'
      ? RANGES
      : pages(init?.params?.query ?? {});
  return Promise.resolve({ data, response: {} });
}) as never);
const postSpy = jest.spyOn(api, 'POST').mockImplementation((() => {
  following = true;
  return Promise.resolve(state());
}) as never);
const putSpy = jest.spyOn(api, 'PUT').mockImplementation(((_: string, init: { body: { notifyOnPublish: boolean } }) => {
  notify = init.body.notifyOnPublish;
  return Promise.resolve(state());
}) as never);

const wrap = (node: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <ThemeProvider>{node}</ThemeProvider>
    </QueryClientProvider>,
  );
const lastQuery = () => {
  const calls = (getSpy.mock.calls as unknown as [string, { params: { query: Query } }][]).filter(c => c[0] === '/api/v1/creators/{id}/shorts');
  return calls[calls.length - 1][1].params.query;
};

beforeEach(() => {
  jest.clearAllMocks();
  following = false;
  notify = false;
  pages = () => ({ items: [short('a1'), short('a2'), short('a3')], nextCursor: null });
  useShorts.setState({ savedSeries: [], savedShorts: [] });
  useSession.getState().setGuest();
});

describe('creator profile (18)', () => {
  const open = async () => {
    await wrap(<CreatorScreen />);
    await waitFor(() => expect(screen.getByTestId('tile-a1')).toBeTruthy());
  };

  it('shows the counts, and opens a short and the full list', async () => {
    await open();
    expect(screen.getByTestId('creator-stat-followers')).toHaveTextContent(/١٠/);
    await fireEvent.press(screen.getByTestId('tile-a1'));
    expect(mockNavigate).toHaveBeenCalledWith('ShortDetails', { shortId: 'a1' });
    await fireEvent.press(screen.getByTestId('creator-all-shorts'));
    expect(mockNavigate).toHaveBeenCalledWith('CreatorShorts', { creatorId: 'c1' });
  });

  it('plays a series from the series tab', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('creator-tab-series'));
    expect(screen.getByTestId('creator-series-list')).toBeTruthy();
    await fireEvent.press(screen.getAllByTestId('creator-series-s1')[0]);
    expect(mockNavigate).toHaveBeenCalledWith('ShortsFeed', { seriesId: 's1' });
  });

  it('sends guests to sign in', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('creator-follow'));
    await fireEvent.press(screen.getByTestId('creator-bell'));
    expect(mockNavigate.mock.calls).toEqual([['Auth'], ['Auth']]);
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('follows, updates the count, and only then allows the bell', async () => {
    useSession.setState({ status: 'registered' });
    await open();
    await fireEvent.press(screen.getByTestId('creator-bell'));
    expect(putSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('creator-toast')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('creator-follow'));
    await waitFor(() => expect(screen.getByTestId('creator-stat-followers')).toHaveTextContent(/١١/));
    await fireEvent.press(screen.getByTestId('creator-bell'));
    await waitFor(() => expect(screen.getByTestId('creator-bell').props.accessibilityState.checked).toBe(true));
  });
});

describe("creator's shorts (19)", () => {
  const open = async () => {
    await wrap(<CreatorShortsScreen />);
    await waitFor(() => expect(screen.getByTestId('row-a1')).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId('surah-2')).toBeTruthy());
  };

  it('counts a range that crosses surahs in each of them', () => {
    expect(surahCounts(RANGES)).toEqual([
      { surah: 1, count: 1 },
      { surah: 2, count: 3 },
    ]);
  });

  it('sorts, and filters by the verse range of a surah', async () => {
    await open();
    expect(lastQuery()).toMatchObject({ sort: 'newest' });
    await fireEvent.press(screen.getByTestId('filter-popular'));
    await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'popular' }));
    await fireEvent.press(screen.getByTestId('surah-2'));
    await waitFor(() => expect(lastQuery()).toMatchObject({ fromVerse: 8, toVerse: 293 }));
    await fireEvent.press(screen.getByTestId('filter-surah'));
    await fireEvent.press(screen.getByTestId('sheet-surah-all'));
    await waitFor(() => expect(screen.getByTestId('filter-surah')).toHaveTextContent(/حسب السورة/));
  });

  it('searches titles and says when nothing matches', async () => {
    await open();
    pages = q => ({ items: q.q ? [] : [short('a1')], nextCursor: null });
    await fireEvent.press(screen.getByTestId('creator-search-toggle'));
    await fireEvent.changeText(screen.getByTestId('creator-search'), 'zzz');
    await waitFor(() => expect(screen.getByTestId('list-empty')).toBeTruthy());
    expect(lastQuery()).toMatchObject({ q: 'zzz' });
  });

  it('switches to the grid, to the series, and saves a short', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('row-save-a2'));
    expect(useShorts.getState().savedShorts).toEqual(['a2']);
    await fireEvent.press(screen.getByTestId('view-grid'));
    expect(screen.getByTestId('tile-a1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('filter-series'));
    expect(screen.queryByTestId('tile-a1')).toBeNull();
    expect(screen.getByTestId('list-series')).toBeTruthy();
  });
});
