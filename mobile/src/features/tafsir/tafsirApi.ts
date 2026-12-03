import { createMMKV } from 'react-native-mmkv';
import { type ApiProblem, NetworkError, api } from '../../api/client';

/**
 * Tafsir from the backend (ADR-038), with an on-device cache of what has been read so it opens offline later.
 * The app never generates or edits commentary: it shows the imported text or an unavailable state.
 */
export interface TafsirBook {
  id: string;
  nameArabic: string;
  author: string;
  sortOrder: number;
  available: boolean;
  attribution: string | null;
}

export interface TafsirEntry {
  sourceId: string;
  fromVerseId: number;
  toVerseId: number;
  text: string;
  attribution: string | null;
}

export type TafsirResult =
  | { kind: 'entry'; entry: TafsirEntry; cached: boolean }
  /** The book has no commentary on this verse (e.g. أضواء البيان does not cover every ayah). */
  | { kind: 'noEntry' }
  /** The book is not imported on the server yet. */
  | { kind: 'unavailable' };

/** The seven books in the product owner's order (ADR-038), shown before the server answers or when offline. */
export const CATALOGUE: readonly Omit<TafsirBook, 'available' | 'attribution'>[] = [
  { id: 'tabari', nameArabic: 'جامع البيان عن تأويل آي القرآن', author: 'محمد بن جرير الطبري', sortOrder: 1 },
  { id: 'ibn-kathir', nameArabic: 'تفسير القرآن العظيم', author: 'إسماعيل بن عمر ابن كثير', sortOrder: 2 },
  { id: 'baghawi', nameArabic: 'معالم التنزيل', author: 'الحسين بن مسعود البغوي', sortOrder: 3 },
  { id: 'qurtubi', nameArabic: 'الجامع لأحكام القرآن', author: 'محمد بن أحمد القرطبي', sortOrder: 4 },
  { id: 'saadi', nameArabic: 'تيسير الكريم الرحمن في تفسير كلام المنان', author: 'عبد الرحمن بن ناصر السعدي', sortOrder: 5 },
  { id: 'shawkani', nameArabic: 'فتح القدير', author: 'محمد بن علي الشوكاني', sortOrder: 6 },
  { id: 'shinqiti', nameArabic: 'أضواء البيان في إيضاح القرآن بالقرآن', author: 'محمد الأمين الشنقيطي', sortOrder: 7 },
];

const cache = createMMKV({ id: 'noor.tafsir' });
/** Most entries kept on the device; the oldest are dropped first. */
export const CACHE_LIMIT = 300;
const INDEX_KEY = 'index';

const entryKey = (source: string, from: number) => `e:${source}:${from}`;
const verseKey = (source: string, verse: number) => `v:${source}:${verse}`;

export function cachedEntry(source: string, verseId: number): TafsirEntry | null {
  const from = cache.getNumber(verseKey(source, verseId));
  const raw = from === undefined ? undefined : cache.getString(entryKey(source, from));
  return raw ? (JSON.parse(raw) as TafsirEntry) : null;
}

function remember(entry: TafsirEntry) {
  const key = entryKey(entry.sourceId, entry.fromVerseId);
  cache.set(key, JSON.stringify(entry));
  for (let v = entry.fromVerseId; v <= entry.toVerseId; v++) {
    cache.set(verseKey(entry.sourceId, v), entry.fromVerseId);
  }
  const index = (JSON.parse(cache.getString(INDEX_KEY) ?? '[]') as string[]).filter(k => k !== key);
  index.push(key);
  while (index.length > CACHE_LIMIT) {
    const old = index.shift()!;
    const raw = cache.getString(old);
    if (raw) {
      const e = JSON.parse(raw) as TafsirEntry;
      for (let v = e.fromVerseId; v <= e.toVerseId; v++) {
        cache.remove(verseKey(e.sourceId, v));
      }
    }
    cache.remove(old);
  }
  cache.set(INDEX_KEY, JSON.stringify(index));
}

export function clearTafsirCache() {
  cache.clearAll();
}

export async function fetchBooks(): Promise<TafsirBook[]> {
  const { data, error } = await api.GET('/api/v1/tafsir/sources');
  if (!data) {
    throw new Error((error as ApiProblem | undefined)?.code ?? 'tafsir.sources_failed');
  }
  const books = data.map(b => ({
    id: b.id,
    nameArabic: b.nameArabic,
    author: b.author,
    sortOrder: Number(b.sortOrder),
    available: b.available,
    attribution: b.attribution ?? null,
  }));
  cache.set('books', JSON.stringify(books));
  return books;
}

/** The last catalogue the server sent, or the built-in list (availability unknown, so nothing marked available). */
export function cachedBooks(): TafsirBook[] {
  const raw = cache.getString('books');
  return raw
    ? (JSON.parse(raw) as TafsirBook[])
    : CATALOGUE.map(b => ({ ...b, available: false, attribution: null }));
}

/**
 * The commentary covering a verse: from the device cache when present, otherwise from the API (then cached).
 * Throws {@link NetworkError} when offline and nothing is cached.
 */
export async function fetchTafsir(source: string, verseId: number): Promise<TafsirResult> {
  const hit = cachedEntry(source, verseId);
  if (hit) {
    return { kind: 'entry', entry: hit, cached: true };
  }
  const { data, error } = await api.GET('/api/v1/tafsir/{sourceId}/verses/{verseId}', {
    params: { path: { sourceId: source, verseId } },
  });
  if (data) {
    const entry: TafsirEntry = {
      sourceId: data.sourceId,
      fromVerseId: Number(data.fromVerseId),
      toVerseId: Number(data.toVerseId),
      text: data.text,
      attribution: data.book.attribution ?? null,
    };
    remember(entry);
    return { kind: 'entry', entry, cached: false };
  }
  const code = (error as ApiProblem | undefined)?.code;
  if (code === 'tafsir.no_entry') {
    return { kind: 'noEntry' };
  }
  if (code === 'tafsir.source_unavailable' || code === 'tafsir.unknown_source') {
    return { kind: 'unavailable' };
  }
  throw new Error(code ?? 'tafsir.failed');
}

export { NetworkError };

/**
 * Splits commentary into plain text and the edition's bracketed editorial notes ("[[في أ: ...]]"), so the notes
 * can be shown smaller. Concatenating the parts gives back the original text exactly.
 */
export function splitNotes(text: string): { text: string; note: boolean }[] {
  const parts: { text: string; note: boolean }[] = [];
  const pattern = /\[\[[\s\S]*?\]\]/g;
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) {
      parts.push({ text: text.slice(last, m.index), note: false });
    }
    parts.push({ text: m[0], note: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    parts.push({ text: text.slice(last), note: false });
  }
  return parts;
}
