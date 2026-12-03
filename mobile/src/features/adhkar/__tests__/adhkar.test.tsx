import React from 'react';
import { Vibration } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { localDayKey } from '../../tasbeeh/tasbeehModel';
import {
  DAILY_CATEGORIES,
  MORNING_EVENING_CHAPTER,
  SECTIONS,
  adhkarSource,
  allChapters,
  chapter,
  chapterItems,
  countForm,
  displayText,
  searchChapters,
  searchKey,
} from '../adhkarData';
import {
  EMPTY_WIRD,
  dayPercent,
  emphasisedWird,
  excerpt,
  pushRecent,
  resumeIndex,
  tapCount,
  todaysWird,
  wirdItems,
  wirdPercent,
} from '../adhkarModel';
import { todaysChapterCounts, useAdhkar } from '../adhkarStore';
import { AdhkarChapterScreen } from '../AdhkarChapterScreen';
import { AdhkarHomeScreen } from '../AdhkarHomeScreen';
import { AdhkarReaderScreen } from '../AdhkarReaderScreen';
import { HisnIndexScreen } from '../HisnIndexScreen';

const mockNavigate = jest.fn();
const mockRoute: { params: unknown } = { params: {} };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => mockRoute,
}));

const initial = useAdhkar.getState();
const resetStore = () =>
  useAdhkar.setState({
    ...initial,
    wird: EMPTY_WIRD,
    chapterCounts: { day: '', counts: {} },
    favourites: [],
    recent: [],
    fontStep: 1,
    haptics: true,
  });

const wrap = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);
const items = wirdItems();
const completeAll = (which: 'morning' | 'evening') => {
  for (const item of items) {
    for (let i = 0; i < item.repeat; i++) {
      useAdhkar.getState().tapWird(which, item.id, item.repeat);
    }
  }
};

describe('bundled Hisn al-Muslim package (ADR-036)', () => {
  it('has the 132 chapters and 267 items of the validated package, with its SHA-256', () => {
    expect(allChapters()).toHaveLength(132);
    expect(allChapters().reduce((n, c) => n + chapterItems(c.id).length, 0)).toBe(267);
    expect(adhkarSource().packageSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(adhkarSource().attribution).toContain('حصن المسلم');
  });

  it('reads morning and evening from the 24-item chapter, in source order', () => {
    expect(chapter(MORNING_EVENING_CHAPTER)?.title).toBe('أذكار الصباح والمساء');
    expect(items).toHaveLength(24);
    expect(items.map(i => i.position)).toEqual(items.map((_, i) => i + 1));
  });

  it('puts every chapter in exactly one of the eight sections', () => {
    expect(SECTIONS).toHaveLength(8);
    const placed = SECTIONS.flatMap(s => s.chapterIds);
    expect(new Set(placed).size).toBe(placed.length);
    expect([...placed].sort((a, b) => a - b)).toEqual(allChapters().map(c => c.id).sort((a, b) => a - b));
  });

  it('points every daily category at chapters that exist', () => {
    for (const c of DAILY_CATEGORIES) {
      for (const id of c.chapterIds) {
        expect(chapter(id)).toBeDefined();
      }
    }
  });
});

describe('adhkar model', () => {
  it('counts up to the repeat and stops', () => {
    expect(tapCount(0, 3)).toEqual({ count: 1, completed: false, justCompleted: false });
    expect(tapCount(2, 3)).toEqual({ count: 3, completed: true, justCompleted: true });
    expect(tapCount(3, 3)).toEqual({ count: 3, completed: true, justCompleted: false });
  });

  it('computes wird and day percentages', () => {
    const counts = { [items[0].id]: items[0].repeat, [items[1].id]: items[1].repeat - 1 };
    expect(wirdPercent(counts)).toBe(Math.round((1 / 24) * 100));
    const full = Object.fromEntries(items.map(i => [i.id, i.repeat]));
    expect(dayPercent({ day: 'x', morning: full, evening: {} })).toBe(50);
  });

  it('resumes at the first unfinished item, and starts a new day empty', () => {
    expect(resumeIndex({ [items[0].id]: items[0].repeat })).toBe(1);
    expect(resumeIndex(Object.fromEntries(items.map(i => [i.id, i.repeat])))).toBe(0);
    const old = { day: '2000-01-01', morning: { 1: 1 }, evening: {} };
    expect(todaysWird(old).morning).toEqual({});
  });

  it('emphasises the wird of the time of day unless it is already done', () => {
    const morningDone = { day: 'x', morning: Object.fromEntries(items.map(i => [i.id, i.repeat])), evening: {} };
    expect(emphasisedWird(EMPTY_WIRD, new Date(2026, 0, 1, 7))).toBe('morning');
    expect(emphasisedWird(EMPTY_WIRD, new Date(2026, 0, 1, 18))).toBe('evening');
    expect(emphasisedWird(morningDone, new Date(2026, 0, 1, 7))).toBe('evening');
  });

  it('chooses the Arabic counted form', () => {
    const forms = { one: '1', two: '2', few: 'few', many: 'many' };
    expect([1, 2, 3, 10, 11, 24, 103, 111].map(n => countForm(n, forms))).toEqual([
      '1',
      '2',
      'few',
      'few',
      'many',
      'many',
      'few',
      'many',
    ]);
  });

  it('searches without diacritics and keeps recent chapters unique, newest first', () => {
    expect(searchKey('أَعُوذُ')).toBe('اعوذ');
    expect(searchChapters('السفر').map(c => c.id)).toContain(96);
    expect(searchChapters('   ')).toEqual([]);
    expect(pushRecent([5, 6, 7], 6)).toEqual([6, 5, 7]);
    expect(excerpt('a b c d e f g h', 3)).toBe('a b c…');
    expect(displayText('  نص  ')).toBe('نص');
  });
});

describe('adhkar store', () => {
  beforeEach(resetStore);

  it('counts a wird item for today and resets it', () => {
    const item = items[1];
    useAdhkar.getState().tapWird('morning', item.id, item.repeat);
    expect(useAdhkar.getState().wird.day).toBe(localDayKey(new Date()));
    expect(useAdhkar.getState().wird.morning[item.id]).toBe(1);
    useAdhkar.getState().resetWirdItem('morning', item.id);
    expect(useAdhkar.getState().wird.morning[item.id]).toBeUndefined();
  });

  it('toggles favourites and keeps chapter counts per day', () => {
    expect(useAdhkar.getState().toggleFavourite(96)).toBe(true);
    expect(useAdhkar.getState().toggleFavourite(96)).toBe(false);
    useAdhkar.getState().tapChapterItem(1, 3);
    expect(todaysChapterCounts(useAdhkar.getState().chapterCounts)).toEqual({ 1: 1 });
    expect(todaysChapterCounts({ day: '2000-01-01', counts: { 1: 2 } })).toEqual({});
  });
});

describe('Adhkar screens (10, 12/11, 14, 13)', () => {
  let vibrate: jest.SpyInstance;
  beforeEach(() => {
    resetStore();
    jest.clearAllMocks();
    vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
  });
  afterEach(() => vibrate.mockRestore());

  it('10: shows today’s progress and opens the readers, index and categories', async () => {
    completeAll('morning');
    await wrap(<AdhkarHomeScreen />);
    expect(screen.getByTestId('adhkar-day-percent')).toHaveTextContent('٥٠% منجز');
    expect(screen.getByText(/أذكار الصباح: مكتملة/)).toBeTruthy();
    expect(screen.getByTestId('wird-morning')).toHaveTextContent(/مراجعة الورد/);
    await fireEvent.press(screen.getByTestId('wird-evening'));
    expect(mockNavigate).toHaveBeenCalledWith('AdhkarReader', { wird: 'evening' });
    await fireEvent.press(screen.getByTestId('adhkar-browse'));
    expect(mockNavigate).toHaveBeenCalledWith('HisnIndex');
    await fireEvent.press(screen.getByTestId('category-waking'));
    expect(mockNavigate).toHaveBeenCalledWith('AdhkarChapter', { chapterIds: [1], title: 'أذكار الاستيقاظ' });
  });

  it('12: counts an item to its repeat with haptics, then shows it complete', async () => {
    mockRoute.params = { wird: 'morning' };
    await wrap(<AdhkarReaderScreen />);
    const item = items.find(i => i.repeat === 3)!;
    const index = items.indexOf(item);
    for (let i = 0; i < index; i++) {
      await fireEvent.press(screen.getByTestId('reader-next'));
    }
    expect(screen.getByTestId('reader-position')).toHaveTextContent(/الذكر .* من ٢٤/);
    expect(screen.getByTestId('reader-text')).toHaveTextContent(displayText(item.text));
    await fireEvent.press(screen.getByTestId('reader-tap'));
    expect(screen.getByTestId('reader-count')).toHaveTextContent('١');
    expect(vibrate).toHaveBeenLastCalledWith(15);
    await fireEvent.press(screen.getByTestId('reader-tap'));
    await fireEvent.press(screen.getByTestId('reader-tap'));
    expect(screen.getByTestId('reader-done')).toHaveTextContent('اكتمل التكرار');
    expect(vibrate).toHaveBeenLastCalledWith([0, 30, 40, 50]);
    expect(useAdhkar.getState().wird.morning[item.id]).toBe(3);
    await fireEvent.press(screen.getByTestId('reader-reset'));
    expect(screen.getByTestId('reader-count')).toHaveTextContent('٠');
  });

  it('11: the evening reader resumes at the first unfinished item and jumps from the index', async () => {
    mockRoute.params = { wird: 'evening' };
    useAdhkar.getState().tapWird('evening', items[0].id, items[0].repeat);
    await wrap(<AdhkarReaderScreen />);
    expect(screen.getByTestId('reader-position')).toHaveTextContent(/الذكر ٢ من ٢٤ • مساء مبارك/);
    await fireEvent.press(screen.getByTestId('reader-index'));
    expect(screen.getByTestId('reader-row-1')).toHaveTextContent(/أُنجز/);
    await fireEvent.press(screen.getByTestId('reader-row-5'));
    expect(screen.getByTestId('reader-position')).toHaveTextContent(/الذكر ٥ من ٢٤/);
  });

  it('14: shows the sections, searches, and filters favourites', async () => {
    useAdhkar.getState().toggleFavourite(96);
    await wrap(<HisnIndexScreen />);
    expect(screen.getByTestId('hisn-chip-all')).toHaveTextContent(/١٣٢/);
    expect(screen.getByTestId('chapter-27')).toBeTruthy(); // first section open
    await fireEvent.press(screen.getByTestId('hisn-section-travel'));
    await fireEvent.press(screen.getByTestId('chapter-96'));
    expect(mockNavigate).toHaveBeenCalledWith('AdhkarChapter', { chapterIds: [96] });
    await fireEvent.press(screen.getByTestId('hisn-chip-favourites'));
    expect(screen.getByTestId('hisn-list-favourites')).toHaveTextContent(/دعاء السفر/);
    await fireEvent.changeText(screen.getByTestId('hisn-search'), 'الكرب');
    expect(screen.getByTestId('hisn-results')).toHaveTextContent(/دعاء الكرب/);
  });

  it('13: shows a chapter’s texts, counts repeats, and confirms a favourite', async () => {
    mockRoute.params = { chapterIds: [MORNING_EVENING_CHAPTER] };
    await wrap(<AdhkarChapterScreen />);
    expect(screen.getByTestId('chapter-title')).toHaveTextContent('أذكار الصباح والمساء');
    expect(useAdhkar.getState().recent[0]).toBe(MORNING_EVENING_CHAPTER);
    const repeated = items.find(i => i.repeat === 3)!;
    await fireEvent.press(screen.getByTestId(`repeat-${repeated.id}`));
    expect(screen.getByTestId(`repeat-${repeated.id}`)).toHaveTextContent('١ / ٣');
    expect(screen.queryByTestId(`repeat-${items.find(i => i.repeat === 1)!.id}`)).toBeNull();
    await fireEvent.press(screen.getByTestId('chapter-favourite'));
    expect(screen.getByTestId('chapter-toast')).toHaveTextContent(/تمت الإضافة إلى المفضلة بنجاح/);
    expect(useAdhkar.getState().favourites).toEqual([MORNING_EVENING_CHAPTER]);
  });
});
