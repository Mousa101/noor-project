import React from 'react';
import { Share } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import {
  PAGE_COUNT,
  VERSE_COUNT,
  hizbOf,
  isSajda,
  juzOf,
  nameKey,
  pageOf,
  pageVerses,
  quranSource,
  searchSurahs,
  splitBasmala,
  surahStartPage,
  surahs,
  verseIdOf,
  verseKey,
  verseText,
} from '../quranData';
import { daysAgo, pushHistory, useQuran } from '../quranStore';
import { MushafReaderScreen } from '../MushafReaderScreen';
import { SurahIndexScreen } from '../SurahIndexScreen';

const mockNavigate = jest.fn();
const mockRoute: { params: unknown } = { params: {} };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  useIsFocused: () => true,
  useRoute: () => mockRoute,
}));

const initial = useQuran.getState();
const resetStore = () =>
  useQuran.setState({ ...initial, history: [], favouriteSurahs: [], savedVerses: [], bookmarkedPages: [], fontStep: 1 });
const wrap = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);

describe('bundled Quran text (Tanzil Uthmani, ADR-026/037)', () => {
  it('has the frozen totals and Tanzil’s notice', () => {
    expect(surahs()).toHaveLength(114);
    expect(surahs().reduce((n, s) => n + s.ayahCount, 0)).toBe(VERSE_COUNT);
    expect(surahs().filter(s => s.revelationType === 'Makki')).toHaveLength(86);
    expect(quranSource().notice).toContain('Tanzil');
    expect(quranSource().notice).toContain('CHANGING IT IS NOT ALLOWED');
    expect(quranSource().packageSha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('maps VerseIds and keys both ways (frozen identifiers)', () => {
    expect(verseIdOf(1, 1)).toBe(1);
    expect(verseIdOf(2, 1)).toBe(8);
    expect(verseIdOf(114, 6)).toBe(VERSE_COUNT);
    for (const id of [1, 7, 8, 293, 2000, 6230, VERSE_COUNT]) {
      const { surah, ayah } = verseKey(id);
      expect(verseIdOf(surah, ayah)).toBe(id);
    }
  });

  it('places surahs on the Madani pages shown in the design', () => {
    expect([1, 2, 3, 18, 36, 67, 114].map(surahStartPage)).toEqual([1, 2, 50, 293, 440, 562, 604]);
    expect(pageOf(1)).toBe(1);
    expect(pageOf(VERSE_COUNT)).toBe(PAGE_COUNT);
    const all = Array.from({ length: PAGE_COUNT }, (_, i) => pageVerses(i + 1)).flat();
    expect(all).toEqual(Array.from({ length: VERSE_COUNT }, (_, i) => i + 1));
  });

  it('gives juz, hizb and sajdas', () => {
    expect(juzOf(1)).toBe(1);
    expect(juzOf(verseIdOf(2, 142))).toBe(2);
    expect(juzOf(VERSE_COUNT)).toBe(30);
    expect(hizbOf(1)).toBe(1);
    expect(hizbOf(VERSE_COUNT)).toBe(60);
    expect(isSajda(verseIdOf(7, 206))).toBe(true);
  });

  it('splits the basmala for layout only, keeping the surah’s own wording', () => {
    expect(splitBasmala(verseIdOf(1, 1)).basmala).toBeNull();
    expect(splitBasmala(verseIdOf(9, 1)).basmala).toBeNull();
    for (const s of [2, 95, 97, 114]) {
      const id = verseIdOf(s, 1);
      const { basmala, rest } = splitBasmala(id);
      expect(basmala).not.toBeNull();
      expect(`${basmala} ${rest}`).toBe(verseText(id)); // nothing added or lost
    }
    expect(splitBasmala(verseIdOf(95, 1)).basmala).not.toBe(verseText(1)); // "بِّسْمِ" kept as published
  });

  it('searches surahs by Arabic name, transliteration or number', () => {
    expect(nameKey('سُورَةُ الكَهْفِ')).toBe('الكهف');
    expect(searchSurahs('الكهف').map(s => s.number)).toEqual([18]);
    expect(searchSurahs('kahf').map(s => s.number)).toEqual([18]);
    expect(searchSurahs('١٨').map(s => s.number)).toEqual([18]);
    expect(searchSurahs('999')).toEqual([]);
    expect(searchSurahs('')).toHaveLength(114);
  });
});

describe('quran store', () => {
  beforeEach(resetStore);

  it('keeps one history entry per surah, newest first', () => {
    const h = pushHistory([{ surah: 18, verseId: 2200, page: 299, at: 1 }, { surah: 36, verseId: 3700, page: 440, at: 2 }], {
      surah: 18,
      verseId: 2210,
      page: 300,
      at: 3,
    });
    expect(h.map(e => [e.surah, e.page])).toEqual([
      [18, 300],
      [36, 440],
    ]);
  });

  it('counts calendar days for "الأمس" / "منذ يومين"', () => {
    const now = new Date(2026, 11, 3, 0, 30).getTime();
    expect(daysAgo(new Date(2026, 11, 2, 23, 0).getTime(), now)).toBe(1);
    expect(daysAgo(new Date(2026, 11, 1, 9, 0).getTime(), now)).toBe(2);
    expect(daysAgo(now, now)).toBe(0);
  });
});

describe('Quran screens (04, 06)', () => {
  beforeEach(() => {
    resetStore();
    jest.clearAllMocks();
  });

  it('04: lists surahs with type, ayat and page, filters, and opens the reader', async () => {
    await wrap(<SurahIndexScreen />);
    expect(screen.getByTestId('surah-2')).toHaveTextContent(/سورة البقرة/);
    await fireEvent.changeText(screen.getByTestId('surah-search'), 'الكهف');
    expect(screen.getByTestId('surah-18')).toHaveTextContent(/سورة الكهف/);
    expect(screen.getByTestId('surah-18')).toHaveTextContent(/١١٠ آيات • صفحة ٢٩٣/);
    expect(screen.getByTestId('quran-chip-makki')).toHaveTextContent(/٨٦/);
    await fireEvent.press(screen.getByTestId('surah-18'));
    expect(mockNavigate).toHaveBeenCalledWith('MushafReader', { page: 293, verseId: undefined });
    await fireEvent.press(screen.getByTestId('surah-fav-18'));
    await fireEvent.changeText(screen.getByTestId('surah-search'), '');
    await fireEvent.press(screen.getByTestId('quran-chip-favourites'));
    expect(screen.getByTestId('surah-18')).toBeTruthy();
    expect(screen.queryByTestId('surah-2')).toBeNull();
  });

  it('04: shows "تابع تلاوتك" and the empty search state', async () => {
    useQuran.getState().read({ surah: 18, verseId: verseIdOf(18, 46), page: 299 });
    await wrap(<SurahIndexScreen />);
    expect(screen.getByTestId('continue-18')).toHaveTextContent(/اليوم.*سورة الكهف.*الآية ٤٦.*صفحة ٢٩٩/);
    await fireEvent.changeText(screen.getByTestId('surah-search'), 'zzz');
    expect(screen.getByTestId('surah-empty')).toHaveTextContent(/لم نعثر على نتائج/);
    await fireEvent.press(screen.getByTestId('surah-reset'));
    expect(screen.getByTestId('surah-1')).toBeTruthy();
  });

  it('06: shows the page with its surah header, basmala and verbatim verses, and records the reading', async () => {
    mockRoute.params = { page: 293 };
    await wrap(<MushafReaderScreen />);
    expect(screen.getByTestId('mushaf-position')).toHaveTextContent(/الجزء ١٥ • الحزب ٣٠/);
    expect(screen.getByTestId('surah-header-18')).toHaveTextContent(/مَكِّيَّةٌ • آياتها ١١٠/);
    const first = verseIdOf(18, 1);
    expect(screen.getByTestId('basmala-18')).toHaveTextContent(splitBasmala(first).basmala!);
    expect(screen.getByTestId(`verse-${first + 1}`)).toHaveTextContent(verseText(first + 1), { exact: false });
    expect(useQuran.getState().history[0]).toMatchObject({ page: 293 });
  });

  it('06: selects a verse, saves it and shares it with Tanzil’s attribution; bookmarks the page', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    mockRoute.params = { page: 1 };
    await wrap(<MushafReaderScreen />);
    await fireEvent.press(screen.getByTestId('verse-2'));
    expect(screen.getByTestId('verse-sheet-ref')).toHaveTextContent(/سورة الفاتحة • الآية ٢/);
    await fireEvent.press(screen.getByTestId('verse-save'));
    expect(useQuran.getState().savedVerses).toEqual([2]);
    await fireEvent.press(screen.getByTestId('verse-share'));
    expect(share.mock.calls[0][0].message).toContain(verseText(2));
    expect(share.mock.calls[0][0].message).toContain('Tanzil');
    await fireEvent.press(screen.getByTestId('mushaf-bookmark'));
    expect(useQuran.getState().bookmarkedPages).toEqual([1]);
    share.mockRestore();
  });
});
