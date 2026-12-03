import React from 'react';
import { Share } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '../../../api/client';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { verseIdOf, verseText } from '../../quran/quranData';
import { useQuran } from '../../quran/quranStore';
import { CATALOGUE, cachedEntry, clearTafsirCache, fetchTafsir, splitNotes } from '../tafsirApi';
import { useTafsirPrefs } from '../tafsirStore';
import { TafsirScreen } from '../TafsirScreen';

const mockNavigate = jest.fn();
const mockDispatch = jest.fn();
const mockRoute: { params: unknown } = { params: {} };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), dispatch: mockDispatch }),
  useRoute: () => mockRoute,
}));
const mockClipboard = { copy: jest.fn() };
jest.mock('../../../native/NativeNoorClipboard', () => ({
  __esModule: true,
  get default() {
    return mockClipboard;
  },
}));

// Placeholder commentary: synthetic, not tafsir.
const BOOKS = CATALOGUE.map(b => ({ ...b, available: b.id !== 'tabari', attribution: b.id === 'tabari' ? null : 'Synthetic attribution' }));
type Reply = { data?: unknown; error?: unknown };
let replies: (path: string, verseId?: number, source?: string) => Reply;

const getSpy = jest.spyOn(api, 'GET').mockImplementation(((path: string, init?: { params?: { path?: { sourceId: string; verseId: number } } }) => {
  const p = init?.params?.path;
  return Promise.resolve({ ...replies(path, p?.verseId, p?.sourceId), response: {} as Response });
}) as never);

function defaultReplies(path: string, verseId?: number, source?: string): Reply {
  if (path === '/api/v1/tafsir/sources') {
    return { data: BOOKS };
  }
  if (source === 'tabari') {
    return { error: { code: 'tafsir.source_unavailable' } };
  }
  if (source === 'shinqiti') {
    return { error: { code: 'tafsir.no_entry' } };
  }
  return {
    data: {
      sourceId: source,
      verseId,
      fromVerseId: verseId,
      toVerseId: verseId! + 2,
      text: 'synthetic commentary [[editor note]] continues',
      book: { ...BOOKS.find(b => b.id === source), attribution: 'Synthetic attribution' },
    },
  };
}

const wrap = (node: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ThemeProvider>{node}</ThemeProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  clearTafsirCache();
  replies = defaultReplies;
  getSpy.mockClear();
  jest.clearAllMocks();
  useTafsirPrefs.setState({ sourceId: 'saadi', fontStep: 1 });
  useQuran.setState({ savedVerses: [] });
});

describe('tafsir client', () => {
  it('keeps editorial notes as separate parts without changing the text', () => {
    const text = 'a [[note one]] b [[note\ntwo]]';
    const parts = splitNotes(text);
    expect(parts.map(p => p.note)).toEqual([false, true, false, true]);
    expect(parts.map(p => p.text).join('')).toBe(text);
  });

  it('caches an entry for every verse of its range and serves it without the network', async () => {
    const first = await fetchTafsir('saadi', 10);
    expect(first).toMatchObject({ kind: 'entry', cached: false, entry: { fromVerseId: 10, toVerseId: 12 } });
    expect(cachedEntry('saadi', 12)?.fromVerseId).toBe(10);
    getSpy.mockClear();
    const again = await fetchTafsir('saadi', 11);
    expect(again).toMatchObject({ kind: 'entry', cached: true });
    expect(getSpy).not.toHaveBeenCalled();
  });

  it('maps the API codes to unavailable states', async () => {
    expect(await fetchTafsir('shinqiti', 5)).toEqual({ kind: 'noEntry' });
    expect(await fetchTafsir('tabari', 5)).toEqual({ kind: 'unavailable' });
  });
});

describe('Tafsir screen (09)', () => {
  it('shows the verse, the chosen book with its author, the range and the commentary', async () => {
    const verseId = verseIdOf(18, 10);
    mockRoute.params = { verseId };
    await wrap(<TafsirScreen />);
    expect(screen.getByTestId('tafsir-verse')).toHaveTextContent(verseText(verseId), { exact: false });
    expect(screen.getByTestId('tafsir-position')).toHaveTextContent(/الآية ١٠ • الحزب ٣٠ • مكية/);
    await waitFor(() => expect(screen.getByTestId('tafsir-text')).toHaveTextContent(/synthetic commentary/));
    expect(screen.getByTestId('tafsir-book-name')).toHaveTextContent(/تيسير الكريم الرحمن/);
    expect(screen.getByTestId('tafsir-author')).toHaveTextContent('عبد الرحمن بن ناصر السعدي');
    expect(screen.getByTestId('tafsir-range')).toHaveTextContent(/تفسير الآيات ١٠–١٢/);
  });

  it('keeps the verse when the book changes, and shows unavailable states', async () => {
    mockRoute.params = { verseId: 2000 };
    await wrap(<TafsirScreen />);
    await fireEvent.press(screen.getByTestId('tafsir-book-tabari'));
    await waitFor(() => expect(screen.getByTestId('tafsir-unavailable')).toBeTruthy());
    expect(useTafsirPrefs.getState().sourceId).toBe('tabari');
    await fireEvent.press(screen.getByTestId('tafsir-book-shinqiti'));
    await waitFor(() => expect(screen.getByTestId('tafsir-noEntry')).toBeTruthy());
    expect(getSpy).toHaveBeenLastCalledWith('/api/v1/tafsir/{sourceId}/verses/{verseId}', {
      params: { path: { sourceId: 'shinqiti', verseId: 2000 } },
    });
  });

  it('shows the offline state with retry when the request fails and nothing is cached', async () => {
    replies = path => {
      if (path === '/api/v1/tafsir/sources') {
        return { data: BOOKS };
      }
      throw new Error('offline');
    };
    mockRoute.params = { verseId: 50 };
    await wrap(<TafsirScreen />);
    // The screen retries once (about 1 s) before giving up.
    await waitFor(() => expect(screen.getByTestId('tafsir-offline')).toBeTruthy(), { timeout: 5000 });
  });

  it('moves between verses, copies and shares, and returns to the Mushaf at the verse', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    mockRoute.params = { verseId: 8 };
    await wrap(<TafsirScreen />);
    await waitFor(() => expect(screen.getByTestId('tafsir-text')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('tafsir-next'));
    expect(screen.getByTestId('tafsir-position')).toHaveTextContent(/الآية ٢ /);
    await fireEvent.press(screen.getByTestId('tafsir-prev'));
    expect(screen.getByTestId('tafsir-position')).toHaveTextContent(/الآية ١ /);
    await waitFor(() => expect(screen.getByTestId('tafsir-copy')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('tafsir-copy'));
    expect(mockClipboard.copy.mock.calls[0][1]).toMatch(/synthetic commentary[\s\S]*عبد الرحمن بن ناصر السعدي/);
    expect(screen.getByTestId('tafsir-toast')).toHaveTextContent(/تم نسخ التفسير/);
    await fireEvent.press(screen.getByTestId('tafsir-share'));
    expect(share).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('tafsir-save-verse'));
    expect(useQuran.getState().savedVerses).toEqual([8]);
    await fireEvent.press(screen.getByTestId('tafsir-mushaf'));
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'POP_TO', payload: { name: 'MushafReader', params: { page: 2, verseId: 8 } } });
    share.mockRestore();
  });
});
