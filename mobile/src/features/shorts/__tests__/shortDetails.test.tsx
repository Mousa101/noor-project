import React from 'react';
import { Share } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import TrackPlayer from 'react-native-track-player';
import { act, configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '../../../api/client';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { useSession } from '../../auth/sessionStore';
import { verseText } from '../../quran/quranData';
import { clearTafsirCache } from '../../tafsir/tafsirApi';
import { ShortDetailsScreen } from '../ShortDetailsScreen';
import { compactCount } from '../shortsModel';
import { useShorts } from '../shortsStore';

// The first render loads the whole Quran file, which can take over a second on a busy machine.
configure({ asyncUtilTimeout: 5000 });

const mockNavigate = jest.fn();
const mockDispatch = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), dispatch: mockDispatch }),
  useRoute: () => ({ params: { shortId: 'a1' } }),
  useIsFocused: () => true,
}));
const mockClipboard = { copy: jest.fn() };
jest.mock('../../../native/NativeNoorClipboard', () => ({
  __esModule: true,
  get default() {
    return mockClipboard;
  },
}));

// Synthetic metadata only; the verse text under test is the app's own.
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
  viewCount: 14_250,
  posterUrl: null,
  creator: { id: 'c1', handle: 'c1', displayName: 'Test creator', headline: null, isVerified: true, isFollowing: false },
  isTestData: true,
});

type Reply = { data?: unknown; error?: unknown };
let details: () => Reply;
const replies = (path: string): Reply => {
  switch (path) {
    case '/api/v1/shorts/{id}':
      return details();
    case '/api/v1/shorts/{id}/related':
      return { data: [short('r1')] };
    case '/api/v1/shorts/{id}/playback':
      return { data: { hlsUrl: 'http://media.test/a1/master.m3u8', posterUrl: null, expiresAt: '' } };
    default:
      return { error: { code: 'tafsir.no_entry' } };
  }
};
jest.spyOn(api, 'GET').mockImplementation(((path: string) => Promise.resolve({ ...replies(path), response: {} })) as never);
const postSpy = jest
  .spyOn(api, 'POST')
  .mockImplementation((() => Promise.resolve({ data: { creatorId: 'c1', isFollowing: true, notifyOnPublish: false, followerCount: 1 }, response: {} })) as never);

const open = async () => {
  await render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <ThemeProvider>
        <ShortDetailsScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
};
const opened = async () => {
  await open();
  await waitFor(() => expect(screen.getByTestId('details-title')).toBeTruthy());
};

beforeEach(() => {
  jest.clearAllMocks();
  clearTafsirCache();
  (TrackPlayer as unknown as { __reset: () => void }).__reset();
  details = () => ({ data: short('a1') });
  useShorts.setState({ savedSeries: [], savedShorts: [] });
  useSession.getState().setGuest();
});

describe('short details (16)', () => {
  it('never overstates a count', () => {
    expect([950, 1000, 14_299, 2_000_000].map(compactCount)).toEqual(['٩٥٠', '١ ألف', '١٤٫٢ ألف', '٢ مليون']);
  });

  it("shows the short with the app's own verse text, and loads no video before play", async () => {
    await opened();
    expect(screen.getByTestId('details-verse')).toHaveTextContent(new RegExp(verseText(9)));
    expect(screen.getByTestId('details-views')).toHaveTextContent(/١٤٫٢ ألف/);
    expect(screen.queryByTestId('details-tafsir')).toBeNull();
    expect(screen.queryByTestId('details-video')).toBeNull();
    await fireEvent.press(screen.getByTestId('details-play'));
    await waitFor(() => expect(screen.getByTestId('details-video').props.paused).toBe(false));
  });

  it('continues from the same position in full screen', async () => {
    await opened();
    await fireEvent.press(screen.getByTestId('details-play'));
    await waitFor(() => expect(screen.getByTestId('details-video')).toBeTruthy());
    await act(async () => screen.getByTestId('details-video').props.onProgress({ currentTime: 2.5 }));
    await fireEvent.press(screen.getByTestId('details-fullscreen'));
    expect(screen.getByTestId('details-full')).toBeTruthy();
    expect(screen.getByTestId('details-video').props.source.startPosition).toBe(2500);
  });

  it('recites the verses once and pauses the video', async () => {
    await opened();
    await fireEvent.press(screen.getByTestId('details-play'));
    await waitFor(() => expect(screen.getByTestId('details-video')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('details-listen'));
    await waitFor(() => expect(TrackPlayer.play).toHaveBeenCalled());
    expect(screen.getByTestId('details-video').props.paused).toBe(true);
  });

  it('copies and shares the text with its attribution, and saves the short', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await opened();
    await fireEvent.press(screen.getByTestId('details-copy'));
    expect(mockClipboard.copy.mock.calls[0][1]).toContain('Tanzil');
    expect(screen.getByTestId('details-copy')).toHaveTextContent(/تم النسخ/);
    await fireEvent.press(screen.getByTestId('details-share'));
    expect((share.mock.calls[0][0] as { message: string }).message).toContain(verseText(8));
    await fireEvent.press(screen.getByTestId('details-save'));
    expect(useShorts.getState().savedShorts).toEqual(['a1']);
  });

  it('sends guests to sign in instead of following', async () => {
    await opened();
    await fireEvent.press(screen.getByTestId('details-follow'));
    expect(mockNavigate).toHaveBeenCalledWith('Auth');
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('follows the creator for registered users', async () => {
    useSession.setState({ status: 'registered' });
    await opened();
    await fireEvent.press(screen.getByTestId('details-follow'));
    await waitFor(() => expect(screen.getByTestId('details-follow')).toHaveTextContent('مُتابَع'));
    expect(postSpy).toHaveBeenCalledWith('/api/v1/creators/{id}/follow', { params: { path: { id: 'c1' } } });
  });

  it('reports with the position, after sign-in', async () => {
    await opened();
    await fireEvent.press(screen.getByTestId('details-more'));
    expect(mockNavigate).toHaveBeenCalledWith('Auth');
    await act(async () => useSession.setState({ status: 'registered' }));
    await waitFor(() => expect(screen.getByTestId('details-more')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('details-play'));
    await waitFor(() => expect(screen.getByTestId('details-video')).toBeTruthy());
    await act(async () => screen.getByTestId('details-video').props.onProgress({ currentTime: 7 }));
    await fireEvent.press(screen.getByTestId('details-more'));
    expect(mockNavigate).toHaveBeenLastCalledWith('Report', { shortId: 'a1', positionSec: 7 });
  });

  it('opens a related short on its own page', async () => {
    await opened();
    await fireEvent.press(await screen.findByTestId('related-r1'));
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'PUSH', payload: expect.objectContaining({ name: 'ShortDetails', params: { shortId: 'r1' } }) }));
  });

  it('says when the short is no longer available', async () => {
    details = () => ({ error: { code: 'shorts.not_found' } });
    await open();
    await waitFor(() => expect(screen.getByTestId('details-failed')).toBeTruthy());
    expect(screen.queryByTestId('details-retry')).toBeNull();
  });
});
