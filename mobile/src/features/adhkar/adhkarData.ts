import type { IconName } from '../../shared/ui/iconCodepoints';

/**
 * The bundled Hisn al-Muslim package (D-16, ADR-036), exported from a sealed and validated content package by
 * `tools/adhkar/export-mobile.mjs`. Text is exactly as the source publishes it; the app only trims the edges
 * for display. Never edit `adhkar.json` by hand.
 */
export interface AdhkarChapter {
  id: number;
  title: string;
  sortOrder: number;
}

export interface AdhkarItem {
  id: number;
  chapterId: number;
  position: number;
  text: string;
  repeat: number;
}

interface AdhkarFile {
  packageId: string;
  version: string;
  packageSha256: string;
  source: { name: string; attribution: string; url: string };
  chapters: AdhkarChapter[];
  items: AdhkarItem[];
}

let cache: { file: AdhkarFile; chapters: Map<number, AdhkarChapter>; items: Map<number, AdhkarItem[]> } | null = null;

function load() {
  if (!cache) {
    const file = require('../../assets/data/adhkar.json') as AdhkarFile;
    const items = new Map<number, AdhkarItem[]>();
    for (const item of file.items) {
      const list = items.get(item.chapterId) ?? [];
      list.push(item);
      items.set(item.chapterId, list);
    }
    items.forEach(list => list.sort((a, b) => a.position - b.position));
    cache = { file, chapters: new Map(file.chapters.map(c => [c.id, c])), items };
  }
  return cache;
}

/** Attribution the source asks for; shown on the about/licences page (screen 26) when it is built. */
export function adhkarSource() {
  const { file } = load();
  return { ...file.source, packageSha256: file.packageSha256, version: file.version };
}

export function allChapters(): AdhkarChapter[] {
  return load().file.chapters;
}

export function chapter(id: number): AdhkarChapter | undefined {
  return load().chapters.get(id);
}

export function chapterItems(id: number): AdhkarItem[] {
  return load().items.get(id) ?? [];
}

export function itemCount(chapterIds: readonly number[]): number {
  return chapterIds.reduce((sum, id) => sum + chapterItems(id).length, 0);
}

/** The source text with its outer whitespace removed (the package keeps it as published, ADH009). */
export function displayText(text: string): string {
  return text.trim();
}

/**
 * Hisn al-Muslim has one chapter for both wirds, "أذكار الصباح والمساء" (24 items, as in the design's
 * "الذكر ٣ من ٢٤"). Each item carries its own morning/evening wording as the book gives it.
 */
export const MORNING_EVENING_CHAPTER = 27;
export type Wird = 'morning' | 'evening';
export const WIRDS: readonly Wird[] = ['morning', 'evening'];

/**
 * The eight "أبواب حصن المسلم" sections of screen 14, in the design's order, with their icons. The design names
 * the sections; which chapters each holds is an interpretation (UI_MAPPING §5.5) for the content owner to
 * review. Every chapter belongs to exactly one section (checked by a test).
 */
export interface HisnSection {
  key: string;
  icon: IconName;
  chapterIds: number[];
}

export const SECTIONS: readonly HisnSection[] = [
  { key: 'dayNight', icon: 'wb_twilight', chapterIds: [27, 28, 1, 29, 30, 31] },
  {
    key: 'prayer',
    icon: 'mosque',
    chapterIds: [6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 32, 33, 115, 116, 117, 118, 119, 120, 121],
  },
  {
    key: 'hardship',
    icon: 'healing',
    chapterIds: [34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 82, 83, 124, 125, 126],
  },
  { key: 'food', icon: 'restaurant', chapterIds: [68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78] },
  { key: 'travel', icon: 'luggage', chapterIds: [95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105] },
  {
    key: 'family',
    icon: 'diversity_1',
    chapterIds: [2, 3, 4, 5, 10, 11, 47, 48, 79, 80, 81, 84, 85, 86, 87, 89, 90, 91, 93, 94, 106, 108, 109, 112, 113, 114, 122, 123, 127],
  },
  { key: 'nature', icon: 'air', chapterIds: [61, 62, 63, 64, 65, 66, 67, 110, 111] },
  { key: 'istighfar', icon: 'all_inclusive', chapterIds: [88, 92, 107, 128, 129, 130, 131, 132] },
];

export function sectionOf(chapterId: number): HisnSection | undefined {
  return SECTIONS.find(s => s.chapterIds.includes(chapterId));
}

/**
 * "أبواب الأذكار اليومية" on screen 10: the design's eight daily tiles and their icons, each opening the chapters
 * listed (interpretation, UI_MAPPING §5.5). The ninth row, "أذكار متفرقة ومناسبات", opens the full index (14).
 */
export interface DailyCategory {
  key: string;
  icon: IconName;
  chapterIds: number[];
}

export const DAILY_CATEGORIES: readonly DailyCategory[] = [
  { key: 'sleep', icon: 'nightlight', chapterIds: [28, 29, 30, 31] },
  { key: 'waking', icon: 'flare', chapterIds: [1] },
  { key: 'afterPrayer', icon: 'check_box', chapterIds: [25] },
  { key: 'adhanMosque', icon: 'notifications_active', chapterIds: [15, 12, 13, 14] },
  { key: 'home', icon: 'door_front', chapterIds: [10, 11] },
  { key: 'travel', icon: 'commute', chapterIds: [95, 96, 97, 104, 105] },
  { key: 'food', icon: 'restaurant', chapterIds: [69, 70, 71, 68] },
  { key: 'distress', icon: 'healing', chapterIds: [34, 35, 129] },
];

/** Arabic counted noun: "ذكر واحد", "ذكران", "٣ أذكار", "١١ ذكراً" (digits added by the caller's formatter). */
export function countForm(n: number, forms: { one: string; two: string; few: string; many: string }): string {
  if (n === 1) {
    return forms.one;
  }
  if (n === 2) {
    return forms.two;
  }
  const mod100 = n % 100;
  return mod100 >= 3 && mod100 <= 10 ? forms.few : forms.many;
}

/** Search key: Arabic diacritics, tatweel and presentation-form differences removed, alef/ya/ta marbuta folded. */
export function searchKey(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

let searchIndex: { id: number; key: string }[] | null = null;

/** Chapters whose title or any item text contains the query (diacritics ignored), in book order. */
export function searchChapters(query: string): AdhkarChapter[] {
  const q = searchKey(query);
  if (!q) {
    return [];
  }
  if (!searchIndex) {
    searchIndex = allChapters().map(c => ({
      id: c.id,
      key: searchKey([c.title, ...chapterItems(c.id).map(i => i.text)].join(' ')),
    }));
  }
  return searchIndex.filter(e => e.key.includes(q)).map(e => chapter(e.id)!);
}
