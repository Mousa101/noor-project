import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '../../api/generated/mobile';
import { api } from '../../api/client';
import { useSession } from '../auth/sessionStore';
import { surah, surahs, verseIdOf, verseKey } from '../quran/quranData';
import { type Series, type Short, apiFailure, toSeries, toShort } from './shortsApi';

export interface Creator {
  id: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
  isVerified: boolean;
  followerCount: number;
  shortCount: number;
  seriesCount: number;
  isFollowing: boolean;
  notifyOnPublish: boolean;
}

export type CreatorSort = 'newest' | 'popular';

export interface FollowState {
  isFollowing: boolean;
  notifyOnPublish: boolean;
  followerCount: number;
}

export interface VerseRangeCount {
  fromVerseId: number;
  toVerseId: number;
  count: number;
}

const toFollowState = (s: components['schemas']['FollowStateDto']): FollowState => ({
  isFollowing: s.isFollowing,
  notifyOnPublish: s.notifyOnPublish,
  followerCount: Number(s.followerCount),
});

export async function fetchCreator(id: string): Promise<Creator> {
  const { data, error } = await api.GET('/api/v1/creators/{id}', { params: { path: { id } } });
  if (!data) {
    throw apiFailure(error, 'creators.failed');
  }
  return {
    id: data.id,
    displayName: data.displayName,
    headline: data.headline,
    bio: data.bio,
    isVerified: data.isVerified,
    followerCount: Number(data.followerCount),
    shortCount: Number(data.shortCount),
    seriesCount: Number(data.seriesCount),
    isFollowing: data.isFollowing,
    notifyOnPublish: data.notifyOnPublish,
  };
}

export async function fetchCreatorShorts(
  id: string,
  filter: { sort: CreatorSort; surah?: number | null; search?: string },
  cursor: string | null,
): Promise<{ items: Short[]; nextCursor: string | null }> {
  // The server has no surah table (ADR-041): a surah is sent as its VerseId range.
  const from = filter.surah ? verseIdOf(filter.surah, 1) : undefined;
  const { data, error } = await api.GET('/api/v1/creators/{id}/shorts', {
    params: {
      path: { id },
      query: {
        sort: filter.sort,
        fromVerse: from,
        toVerse: from && filter.surah ? from + surah(filter.surah).ayahCount - 1 : undefined,
        q: filter.search || undefined,
        cursor: cursor ?? undefined,
      },
    },
  });
  if (!data) {
    throw apiFailure(error, 'creators.shorts_failed');
  }
  return { items: data.items.map(toShort), nextCursor: data.nextCursor };
}

export async function fetchCreatorSeries(id: string): Promise<Series[]> {
  const { data, error } = await api.GET('/api/v1/creators/{id}/series', { params: { path: { id } } });
  if (!data) {
    throw apiFailure(error, 'creators.series_failed');
  }
  return data.map(toSeries);
}

/** The creators the signed-in user follows, most recent first. */
export async function fetchFollowing(): Promise<Pick<Creator, 'id' | 'displayName' | 'headline' | 'isVerified'>[]> {
  const { data, error } = await api.GET('/api/v1/me/following');
  if (!data) {
    throw apiFailure(error, 'creators.following_failed');
  }
  return data.map(c => ({ id: c.id, displayName: c.displayName, headline: c.headline, isVerified: c.isVerified }));
}

export async function fetchCreatorVerseRanges(id: string): Promise<VerseRangeCount[]> {
  const { data, error } = await api.GET('/api/v1/creators/{id}/shorts/verses', { params: { path: { id } } });
  if (!data) {
    throw apiFailure(error, 'creators.verses_failed');
  }
  return data.map(r => ({ fromVerseId: Number(r.fromVerseId), toVerseId: Number(r.toVerseId), count: Number(r.count) }));
}

/** Shorts per surah, in Mushaf order. A short that crosses surahs counts in each, as the surah filter finds it in each. */
export function surahCounts(ranges: readonly VerseRangeCount[]): { surah: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const r of ranges) {
    for (let s = verseKey(r.fromVerseId).surah; s <= verseKey(r.toVerseId).surah; s++) {
      counts.set(s, (counts.get(s) ?? 0) + r.count);
    }
  }
  return surahs()
    .filter(s => counts.has(s.number))
    .map(s => ({ surah: s.number, count: counts.get(s.number)! }));
}

/** A creator's profile; asked for again when the user signs in or out, because it carries their follow state. */
export function useCreator(id: string) {
  const registered = useSession(s => s.status === 'registered');
  return useQuery({ queryKey: ['creators', 'profile', id, registered], queryFn: () => fetchCreator(id) });
}

/** Follow, unfollow and the bell (registered users). Every open screen that shows this creator is updated. */
export function useFollow(creatorId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (change: { follow: boolean } | { notify: boolean }): Promise<FollowState> => {
      const path = { id: creatorId };
      const { data, error } =
        'notify' in change
          ? await api.PUT('/api/v1/creators/{id}/notifications', { params: { path }, body: { notifyOnPublish: change.notify } })
          : change.follow
          ? await api.POST('/api/v1/creators/{id}/follow', { params: { path } })
          : await api.DELETE('/api/v1/creators/{id}/follow', { params: { path } });
      if (!data) {
        throw apiFailure(error, 'creators.follow_failed');
      }
      return toFollowState(data);
    },
    onSuccess: state => {
      client.setQueriesData<Creator>({ queryKey: ['creators', 'profile', creatorId, true] }, old => old && { ...old, ...state });
      client.setQueriesData<Short>({ queryKey: ['shorts', 'detail'] }, old =>
        old?.creator?.id === creatorId ? { ...old, creator: { ...old.creator, isFollowing: state.isFollowing } } : old,
      );
      client.invalidateQueries({ queryKey: ['shorts', 'feed', 'following'] });
      client.invalidateQueries({ queryKey: ['creators', 'following'] });
    },
  });
}
