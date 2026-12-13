import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StatusBar, StyleSheet, View, type ListViewToken, useWindowDimensions } from 'react-native';
import { type RouteProp, StackActions, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../app/navigation/types';
import { palette, radii, spacing } from '../../app/theme/tokens';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { togglePlay } from '../audio/playerController';
import { useSession } from '../auth/sessionStore';
import { ShortPage } from './ShortPage';
import { type FeedTab, type Short, fetchFeed, fetchSeriesShorts, fetchShortsByIds } from './shortsApi';

/** The feed is dark in both themes, so it keeps the design's (light) roles. */
const c = palette.light;
const HEADER_HEIGHT = 60;
const VIEWABILITY = { itemVisiblePercentThreshold: 60 };

/**
 * Screen 17, the Shorts feed (design/mobile/screens/17-shorts-feed): one full-screen short per swipe, on NOOR's picks,
 * the followed creators, one series from the library (20), or the saved shorts (21). At a short's end the next one starts, unless "تكرار"
 * is on. Hidden (UI_MAPPING §5.5): "تدبر الآية" (D-27) and the header's recitation chip (repeats the reciter chip).
 */
export function ShortsFeedScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const params = useRoute<RouteProp<RootStackParamList, 'ShortsFeed'>>().params;
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const focused = useIsFocused();
  const registered = useSession(s => s.status === 'registered');
  /** A fixed list to play instead of a tab: one series, or the saved shorts (21). */
  const [seriesId, setSeriesId] = useState(params?.seriesId ?? null);
  const [shortIds, setShortIds] = useState(params?.shortIds ?? null);
  const fixed = seriesId !== null || shortIds !== null;
  const [tab, setTab] = useState<FeedTab>(params?.tab ?? 'picks');
  const [height, setHeight] = useState(window.height);
  const [index, setIndex] = useState(0);
  const [repeat, setRepeat] = useState(false);
  const pager = useRef<FlatList<Short>>(null);
  const position = useRef({ id: '', seconds: 0 });

  const needsAccount = !fixed && tab === 'following' && !registered;
  const series = useQuery({
    queryKey: shortIds ? ['shorts', 'lookup', shortIds] : ['shorts', 'series', seriesId],
    queryFn: () => (shortIds ? fetchShortsByIds(shortIds) : fetchSeriesShorts(seriesId!)),
    enabled: fixed,
  });
  const feed = useInfiniteQuery({
    queryKey: ['shorts', 'feed', tab, registered],
    queryFn: ({ pageParam }) => fetchFeed(tab, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: last => last.nextCursor,
    enabled: !fixed && !needsAccount,
  });
  const source = fixed ? series : feed;
  const items: Short[] = fixed ? series.data ?? [] : feed.data?.pages.flatMap(p => p.items) ?? [];

  useEffect(() => {
    // A recitation playing in the background would mix with the short's sound.
    togglePlay(true).catch(() => undefined);
  }, []);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems[0]?.index;
    if (typeof first === 'number') {
      setIndex(first);
    }
  }).current;

  const choose = (next: FeedTab) => {
    setSeriesId(null);
    setShortIds(null);
    setTab(next);
    setIndex(0);
    pager.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const current = needsAccount ? undefined : items[index];
  const report = () => {
    if (!current) {
      return;
    }
    if (!registered) {
      navigation.navigate('Auth');
      return;
    }
    const played = position.current.id === current.id ? position.current.seconds : undefined;
    navigation.navigate('Report', { shortId: current.id, positionSec: played });
  };

  const tabButton = (value: FeedTab, label: string) => {
    const active = !fixed && tab === value;
    return (
      <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => choose(value)} hitSlop={8} style={styles.tab} testID={`feed-tab-${value}`}>
        <AppText variant="headlineSm" color={active ? c.onPrimary : 'rgba(255, 255, 255, 0.6)'} numberOfLines={1}>
          {label}
        </AppText>
        <View style={[styles.tabDot, active && { backgroundColor: c.tertiaryFixed }]} />
      </Pressable>
    );
  };

  return (
    <View style={styles.root} onLayout={e => setHeight(e.nativeEvent.layout.height)} testID="shorts-feed">
      {/* Only while this is the visible screen: it stays mounted under the light screens opened from it. */}
      {focused && <StatusBar barStyle="light-content" />}
      {needsAccount ? (
        <FeedState icon="person_add" text={t('shorts.followingSignIn')} action={t('shorts.signIn')} onAction={() => navigation.navigate('Auth')} testID="feed-signin" />
      ) : source.isPending ? (
        <View style={styles.state} testID="feed-loading">
          <ActivityIndicator color={c.tertiaryFixed} />
        </View>
      ) : source.isError && items.length === 0 ? (
        <FeedState icon="cloud_off" text={t('shorts.offline')} action={t('shorts.retry')} onAction={() => source.refetch()} testID="feed-offline" />
      ) : items.length === 0 ? (
        <FeedState icon="video_library" text={!fixed && tab === 'following' ? t('shorts.followingEmpty') : t('shorts.empty')} testID="feed-empty" />
      ) : (
        <FlatList
          ref={pager}
          data={items}
          keyExtractor={s => s.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          windowSize={3}
          viewabilityConfig={VIEWABILITY}
          onViewableItemsChanged={onViewable}
          onEndReachedThreshold={2}
          onEndReached={() => {
            if (!fixed && feed.hasNextPage && !feed.isFetchingNextPage) {
              feed.fetchNextPage();
            }
          }}
          renderItem={({ item, index: i }) => (
            <ShortPage
              short={item}
              height={height}
              top={insets.top + HEADER_HEIGHT}
              bottom={insets.bottom}
              active={i === index}
              focused={focused}
              repeat={repeat}
              onToggleRepeat={() => setRepeat(r => !r)}
              onPosition={seconds => {
                position.current = { id: item.id, seconds };
              }}
              onNext={i < items.length - 1 ? () => pager.current?.scrollToIndex({ index: i + 1, animated: true }) : undefined}
            />
          )}
          testID="feed-pager"
        />
      )}

      <View style={[styles.header, { paddingTop: insets.top, height: insets.top + HEADER_HEIGHT }]} pointerEvents="box-none">
        {current ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('shorts.reportA11y')} onPress={report} hitSlop={4} style={[styles.headerSide, styles.glass]} testID="feed-report">
            <Icon name="more_vert" size={20} color={c.onPrimary} />
          </Pressable>
        ) : (
          <View style={styles.headerSide} />
        )}
        <View style={styles.tabs} accessibilityRole="tablist">
          {tabButton('following', t('shorts.tabFollowing'))}
          {tabButton('picks', t('shorts.tabPicks'))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('shorts.searchA11y')}
          onPress={() => navigation.dispatch(StackActions.popTo('Main', { screen: 'Shorts', params: { focusSearch: Date.now() } }))}
          hitSlop={4}
          style={[styles.headerSide, styles.glass]}
          testID="feed-search">
          <Icon name="search" size={20} color={c.onPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

function FeedState({ icon, text, action, onAction, testID }: { icon: IconName; text: string; action?: string; onAction?: () => void; testID: string }) {
  return (
    <View style={styles.state} testID={testID}>
      <Icon name={icon} size={36} color={c.tertiaryFixed} />
      <AppText variant="bodyLg" color={c.onPrimary} align="center">
        {text}
      </AppText>
      {action && (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.stateAction} testID={`${testID}-action`}>
          <AppText variant="bodyLg" color={c.onPrimary}>
            {action}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.primary },
  glass: { backgroundColor: 'rgba(255, 255, 255, 0.15)' },
  header: { position: 'absolute', top: 0, start: 0, end: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.margin },
  headerSide: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  tab: { alignItems: 'center' },
  tabDot: { width: 6, height: 6, borderRadius: 3 },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  stateAction: { borderRadius: radii.full, paddingHorizontal: spacing.lg, minHeight: 44, justifyContent: 'center', backgroundColor: c.secondary },
});
