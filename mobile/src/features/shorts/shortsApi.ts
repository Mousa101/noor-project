import type { components } from '../../api/generated/mobile';
import { type ApiProblem, api } from '../../api/client';

/**
 * Shorts from the backend, viewing side (ADR-041). The API returns published shorts only. Links to media are
 * signed and short-lived, so nothing here is stored on the device and playback links are asked for per short.
 */
export interface ShortCreator {
  id: string;
  displayName: string;
  headline: string | null;
  isVerified: boolean;
  isFollowing: boolean;
}

export interface Short {
  id: string;
  title: string;
  fromVerseId: number;
  toVerseId: number;
  reciterName: string | null;
  riwayah: string | null;
  durationMs: number;
  width: number;
  height: number;
  publishedAt: string;
  viewCount: number;
  posterUrl: string | null;
  creator: ShortCreator | null;
}

export interface Series {
  id: string;
  title: string;
  description: string | null;
  badge: string | null;
  topicCode: string | null;
  isFeatured: boolean;
  shortCount: number;
  durationMs: number;
  coverUrl: string | null;
}

export interface Topic {
  code: string;
  nameArabic: string;
}

export type FeedTab = 'picks' | 'following';

type Schemas = components['schemas'];

/** An error whose message is the API's stable `code`. */
export const apiFailure = (error: unknown, fallback: string) => new Error((error as ApiProblem | undefined)?.code ?? fallback);

export const toShort = (s: Schemas['ShortDto']): Short => ({
  id: s.id,
  title: s.title,
  fromVerseId: Number(s.fromVerseId),
  toVerseId: Number(s.toVerseId),
  reciterName: s.reciterName,
  riwayah: s.riwayah,
  durationMs: Number(s.durationMs),
  width: Number(s.width),
  height: Number(s.height),
  publishedAt: s.publishedAt,
  viewCount: Number(s.viewCount),
  posterUrl: s.posterUrl,
  creator: s.creator && {
    id: s.creator.id,
    displayName: s.creator.displayName,
    headline: s.creator.headline,
    isVerified: s.creator.isVerified,
    isFollowing: s.creator.isFollowing,
  },
});

export const toSeries = (s: Schemas['SeriesDto']): Series => ({
  id: s.id,
  title: s.title,
  description: s.description,
  badge: s.badge,
  topicCode: s.topicCode,
  isFeatured: s.isFeatured,
  shortCount: Number(s.shortCount),
  durationMs: Number(s.durationMs),
  coverUrl: s.coverUrl,
});

export async function fetchFeed(tab: FeedTab, cursor: string | null): Promise<{ items: Short[]; nextCursor: string | null }> {
  const { data, error } = await api.GET('/api/v1/shorts/feed', { params: { query: { tab, cursor: cursor ?? undefined } } });
  if (!data) {
    throw apiFailure(error, 'shorts.feed_failed');
  }
  return { items: data.items.map(toShort), nextCursor: data.nextCursor };
}

export async function fetchShort(id: string): Promise<Short> {
  const { data, error } = await api.GET('/api/v1/shorts/{id}', { params: { path: { id } } });
  if (!data) {
    throw apiFailure(error, 'shorts.short_failed');
  }
  return toShort(data);
}

/** Most ids the server looks up in one request. */
const LOOKUP_LIMIT = 50;

/** The published shorts among these ids, in their order; removed ones are missing from the result. */
export async function fetchShortsByIds(ids: readonly string[]): Promise<Short[]> {
  const parts = Array.from({ length: Math.ceil(ids.length / LOOKUP_LIMIT) }, (_, i) => ids.slice(i * LOOKUP_LIMIT, (i + 1) * LOOKUP_LIMIT));
  const found = await Promise.all(
    parts.map(async part => {
      const { data, error } = await api.GET('/api/v1/shorts/lookup', { params: { query: { ids: part } } });
      if (!data) {
        throw apiFailure(error, 'shorts.lookup_failed');
      }
      return data.map(toShort);
    }),
  );
  return found.flat();
}

export async function fetchRelated(id: string): Promise<Short[]> {
  const { data, error } = await api.GET('/api/v1/shorts/{id}/related', { params: { path: { id } } });
  if (!data) {
    throw apiFailure(error, 'shorts.related_failed');
  }
  return data.map(toShort);
}

export async function fetchSeriesList(): Promise<Series[]> {
  const { data, error } = await api.GET('/api/v1/series');
  if (!data) {
    throw apiFailure(error, 'shorts.series_failed');
  }
  return data.map(toSeries);
}

export async function fetchSeriesShorts(id: string): Promise<Short[]> {
  const { data, error } = await api.GET('/api/v1/series/{id}', { params: { path: { id } } });
  if (!data) {
    throw apiFailure(error, 'shorts.series_failed');
  }
  return data.shorts.map(toShort);
}

export async function fetchTopics(): Promise<Topic[]> {
  const { data, error } = await api.GET('/api/v1/shorts/topics');
  if (!data) {
    throw apiFailure(error, 'shorts.topics_failed');
  }
  return data.map(t => ({ code: t.code, nameArabic: t.nameArabic }));
}

/** The signed HLS link of a short; it expires after a few minutes. */
export async function fetchPlayback(id: string): Promise<string> {
  const { data, error } = await api.GET('/api/v1/shorts/{id}/playback', { params: { path: { id } } });
  if (!data) {
    throw apiFailure(error, 'shorts.playback_failed');
  }
  return data.hlsUrl;
}

const viewed = new Set<string>();

/** Counts a view once per short and app run (the server also counts one per viewer and day). Never throws. */
export async function recordView(id: string): Promise<void> {
  if (viewed.has(id)) {
    return;
  }
  viewed.add(id);
  try {
    await api.POST('/api/v1/shorts/{id}/views', { params: { path: { id } } });
  } catch {
    // Offline: the view is simply not counted.
    viewed.delete(id);
  }
}
