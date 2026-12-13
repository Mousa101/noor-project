import React from 'react';
import { Share } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '../../../api/client';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { useSession } from '../../auth/sessionStore';
import { splitBasmala, verseText } from '../../quran/quranData';
import { useQuran } from '../../quran/quranStore';
import { clearTafsirCache } from '../../tafsir/tafsirApi';
import { ShortsFeedScreen } from '../ShortsFeedScreen';
import { ShortsLibraryScreen } from '../ShortsLibraryScreen';
import { clock, countForm, filterSeries, minutes, timelineRatio } from '../shortsModel';
import { useShorts } from '../shortsStore';

// The first render loads the whole Quran file, which can take over a second on a busy machine.
configure({ asyncUtilTimeout: 5000 });

const mockNavigate = jest.fn();
const mockDispatch = jest.fn();
const mockRoute: { params: unknown } = { params: undefined };
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), dispatch: mockDispatch }),
  useRoute: () => mockRoute,
  useIsFocused: () => mockFocused,
}));
const { __seek: mockSeek } = jest.requireMock('react-native-video') as { __seek: jest.Mock };

// Synthetic metadata only; the verse text under test is the app's own.
const short = (id: string, from: number, to: number) => ({
  id,
  title: `test ${id}`,
  description: null,
  fromVerseId: from,
  toVerseId: to,
  reciterName: null,
  riwayah: null,
  topicCode: 'stories',
  durationMs: 12_000,
  width: 540,
  height: 960,
  publishedAt: '2026-12-11T00:00:00Z',
  viewCount: 1,
  posterUrl: null,
  creator: { id: 'c1', handle: 'c1', displayName: 'Test creator', headline: null, isVerified: true, isFollowing: false },
  isTestData: true,
});
const seriesOf = (id: string, title: string, topicCode: string, isFeatured = false) => ({
  id,
  title,
  description: null,
  badge: null,
  topicCode,
  isFeatured,
  isEditorial: true,
  shortCount: 3,
  durationMs: 120_000,
  coverUrl: null,
  isTestData: true,
});
const SERIES = [seriesOf('s0', 'featured', 'stories', true), seriesOf('s1', 'alpha', 'stories'), seriesOf('s2', 'beta', 'healing')];
const TOPICS = [
  { code: 'stories', nameArabic: 'القصص والعِبر', count: 1 },
  { code: 'healing', nameArabic: 'أدعية واستشفاء', count: 1 },
];

type Reply = { data?: unknown; error?: unknown };
type Init = { params?: { path?: { id?: string }; query?: { tab?: string; cursor?: string } } };
let reply: (path: string, init?: Init) => Reply | Error;

function defaults(path: string, init?: Init): Reply {
  switch (path) {
    case '/api/v1/series':
      return { data: SERIES };
    case '/api/v1/shorts/topics':
      return { data: TOPICS };
    case '/api/v1/series/{id}':
      return { data: { series: SERIES[1], shorts: [short('a1', 1, 2), short('a2', 262, 262)] } };
    case '/api/v1/shorts/feed':
      return { data: { items: [short('p1', 262, 262)], nextCursor: null } };
    case '/api/v1/shorts/{id}/playback':
      return { data: { hlsUrl: `http://media.test/${init?.params?.path?.id}/master.m3u8`, posterUrl: null, expiresAt: '2026-12-11T00:10:00Z' } };
    default:
      return { error: { code: 'tafsir.no_entry' } };
  }
}

const answer = (path: string, init?: Init) => {
  const r = reply(path, init);
  return r instanceof Error ? Promise.reject(r) : Promise.resolve({ ...r, response: {} as Response });
};
const getSpy = jest.spyOn(api, 'GET').mockImplementation(answer as never);
const postSpy = jest.spyOn(api, 'POST').mockImplementation((() => Promise.resolve({ response: {} })) as never);

const wrap = (node: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <ThemeProvider>{node}</ThemeProvider>
    </QueryClientProvider>,
  );
const playbackCalls = () => getSpy.mock.calls.filter(c => (c[0] as string) === '/api/v1/shorts/{id}/playback').length;

beforeEach(() => {
  jest.clearAllMocks();
  clearTafsirCache();
  reply = defaults;
  mockRoute.params = undefined;
  mockFocused = true;
  useShorts.setState({ savedSeries: [], savedShorts: [], savedAt: {} });
  useQuran.setState({ savedVerses: [] });
  useSession.getState().setGuest();
});

describe('shorts model', () => {
  it('formats counts, minutes and positions', () => {
    expect([1, 2, 3, 10, 11, 100, 103].map(countForm)).toEqual(['One', 'Two', 'Few', 'Few', 'Many', 'Many', 'Few']);
    expect([minutes(1000), minutes(96_000)]).toEqual([1, 2]);
    expect(clock(78.9)).toBe('١:١٨');
  });

  it('reads the timeline from the right', () => {
    expect(timelineRatio(200, 200)).toBe(0);
    expect(timelineRatio(50, 200)).toBe(0.75);
    expect(timelineRatio(-5, 200)).toBe(1);
    expect(timelineRatio(5, 0)).toBe(0);
  });

  it('filters by topic and by text, ignoring diacritics', () => {
    const list = SERIES.map(s => ({ ...s }));
    expect(filterSeries(list, TOPICS, 'healing', '').map(s => s.id)).toEqual(['s2']);
    expect(filterSeries(list, TOPICS, null, 'العبر').map(s => s.id)).toEqual(['s0', 's1']);
    expect(filterSeries(list, TOPICS, 'healing', 'alpha')).toEqual([]);
  });
});

describe('shorts library (20)', () => {
  it('shows the featured series and the lists, and plays a series in the feed', async () => {
    await wrap(<ShortsLibraryScreen />);
    await waitFor(() => expect(screen.getByTestId('shorts-hero')).toBeTruthy());
    expect(screen.getByTestId('shorts-list-count')).toHaveTextContent('قائمتان');
    await fireEvent.press(screen.getByTestId('shorts-series-s1'));
    expect(mockNavigate).toHaveBeenCalledWith('ShortsFeed', { seriesId: 's1' });
  });

  it('filters by topic and says when nothing matches', async () => {
    await wrap(<ShortsLibraryScreen />);
    await waitFor(() => expect(screen.getByTestId('shorts-topic-healing')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('shorts-topic-healing'));
    expect(screen.queryByTestId('shorts-hero')).toBeNull();
    expect(screen.getByTestId('shorts-series-s2')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('shorts-search'), 'zzz');
    expect(screen.getByTestId('shorts-empty')).toBeTruthy();
  });

  it('adds a series to the library and removes it', async () => {
    await wrap(<ShortsLibraryScreen />);
    await waitFor(() => expect(screen.getByTestId('shorts-save-s1')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('shorts-save-s1'));
    expect(useShorts.getState().savedSeries).toEqual(['s1']);
    expect(screen.getByTestId('shorts-toast')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('shorts-save-s1'));
    expect(useShorts.getState().savedSeries).toEqual([]);
  });

  it('offers a retry when offline', async () => {
    reply = () => new Error('offline');
    await wrap(<ShortsLibraryScreen />);
    await waitFor(() => expect(screen.getByTestId('shorts-offline')).toBeTruthy());
    reply = defaults;
    await fireEvent.press(screen.getByTestId('shorts-retry'));
    await waitFor(() => expect(screen.getByTestId('shorts-hero')).toBeTruthy());
  });
});

describe('shorts feed (17)', () => {
  const openSeries = async () => {
    mockRoute.params = { seriesId: 's1' };
    const view = await wrap(<ShortsFeedScreen />);
    await waitFor(() => expect(screen.getByTestId('video-a1')).toBeTruthy());
    return view;
  };

  it("plays only the short on screen, with the app's own verse text", async () => {
    await openSeries();
    expect(screen.getByTestId('video-a1').props.source.uri).toBe('http://media.test/a1/master.m3u8');
    expect(screen.getByTestId('video-a1').props.paused).toBe(false);
    expect(screen.queryByTestId('video-a2')).toBeNull();
    expect(screen.getByTestId('verse-a1')).toHaveTextContent(new RegExp(verseText(2)));
    expect(screen.getByTestId('reference-a1')).toHaveTextContent(/الآيات ١–٢/);
  });

  it('puts the basmala of a surah on its own line', async () => {
    reply = (path, init) => (path === '/api/v1/shorts/feed' ? { data: { items: [short('i1', 6222, 6225)], nextCursor: null } } : defaults(path, init));
    await wrap(<ShortsFeedScreen />);
    await waitFor(() => expect(screen.getByTestId('verse-i1')).toBeTruthy());
    const { basmala, rest } = splitBasmala(6222);
    const [line] = screen.getByTestId('verse-i1').children as unknown as string[];
    expect(line).toBe(`${basmala}\n`);
    expect(screen.getByTestId('verse-i1')).toHaveTextContent(new RegExp(rest));
  });

  it('pauses on touch and when another screen covers the feed', async () => {
    const view = await openSeries();
    await fireEvent.press(screen.getByTestId('toggle-a1'));
    expect(screen.getByTestId('video-a1').props.paused).toBe(true);
    await fireEvent.press(screen.getByTestId('toggle-a1'));
    expect(screen.getByTestId('video-a1').props.paused).toBe(false);
    await view.unmount();
    mockFocused = false;
    await openSeries();
    expect(screen.getByTestId('video-a1').props.paused).toBe(true);
  });

  it('counts one view after three seconds', async () => {
    await openSeries();
    const progress = (currentTime: number) => act(async () => screen.getByTestId('video-a1').props.onProgress({ currentTime }));
    await progress(1);
    expect(postSpy).not.toHaveBeenCalled();
    await progress(3.2);
    await progress(4);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('position-a1')).toHaveTextContent(/٠:٠٤/);
  });

  it('seeks from the right edge of the timeline', async () => {
    await openSeries();
    const bar = screen.getByTestId('timeline-a1');
    await fireEvent(bar, 'layout', { nativeEvent: { layout: { width: 200, height: 24 } } });
    await fireEvent(bar, 'responderRelease', { nativeEvent: { locationX: 150 } });
    expect(mockSeek).toHaveBeenCalledWith(3);
  });

  it('asks once for a new link after a playback error, then offers a retry', async () => {
    await openSeries();
    expect(playbackCalls()).toBe(1);
    await act(async () => screen.getByTestId('video-a1').props.onError({}));
    await waitFor(() => expect(playbackCalls()).toBe(2));
    await act(async () => screen.getByTestId('video-a1').props.onError({}));
    expect(screen.queryByTestId('video-a1')).toBeNull();
    await fireEvent.press(screen.getByTestId('video-retry-a1'));
    await waitFor(() => expect(screen.getByTestId('video-a1')).toBeTruthy());
  });

  it('saves every verse of the range and shares the text with its attribution', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await openSeries();
    await fireEvent.press(screen.getByTestId('save-a1'));
    expect(useQuran.getState().savedVerses).toEqual([1, 2]);
    await fireEvent.press(screen.getByTestId('save-a1'));
    expect(useQuran.getState().savedVerses).toEqual([]);
    await fireEvent.press(screen.getByTestId('share-a1'));
    const { message } = share.mock.calls[0][0] as { message: string };
    expect(message).toContain(verseText(1));
    expect(message).toContain('Tanzil');
  });

  it('saves the short itself, apart from its verses', async () => {
    await openSeries();
    await fireEvent.press(screen.getByTestId('save-short-a1'));
    expect(useShorts.getState().savedShorts).toEqual(['a1']);
    expect(useQuran.getState().savedVerses).toEqual([]);
    expect(screen.getByTestId('feed-toast')).toHaveTextContent(/تم حفظ المقطع/);
    await fireEvent.press(screen.getByTestId('save-short-a1'));
    expect(useShorts.getState().savedShorts).toEqual([]);
  });

  it('opens the Mushaf at the verse and the details of the short', async () => {
    await openSeries();
    await fireEvent.press(screen.getByTestId('mushaf-a1'));
    expect(mockNavigate).toHaveBeenCalledWith('MushafReader', { page: 1, verseId: 1 });
    await fireEvent.press(screen.getByTestId('open-details-a1'));
    expect(mockNavigate).toHaveBeenCalledWith('ShortDetails', { shortId: 'a1' });
  });

  it('reports the short on screen, with its position, for registered users', async () => {
    await openSeries();
    await fireEvent.press(screen.getByTestId('feed-report'));
    expect(mockNavigate).toHaveBeenCalledWith('Auth');
    await act(async () => useSession.setState({ status: 'registered' }));
    await act(async () => screen.getByTestId('video-a1').props.onProgress({ currentTime: 2 }));
    await fireEvent.press(screen.getByTestId('feed-report'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Report', { shortId: 'a1', positionSec: 2 });
  });

  it('asks guests to sign in for the following tab without calling the API', async () => {
    await wrap(<ShortsFeedScreen />);
    await waitFor(() => expect(screen.getByTestId('video-p1')).toBeTruthy());
    getSpy.mockClear();
    await fireEvent.press(screen.getByTestId('feed-tab-following'));
    expect(screen.getByTestId('feed-signin')).toBeTruthy();
    expect(getSpy).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('feed-signin-action'));
    expect(mockNavigate).toHaveBeenCalledWith('Auth');
  });
});
