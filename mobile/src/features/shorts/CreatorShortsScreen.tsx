import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Modal, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../app/navigation/types';
import { fonts, palette, radii, spacing, typography } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { arabicDigits } from '../home/homeModel';
import { surah } from '../quran/quranData';
import { CreatorHeader, CreatorSeriesCard, CreatorState } from './CreatorParts';
import { ShortTile } from './ShortTile';
import { type CreatorSort, fetchCreatorSeries, fetchCreatorShorts, fetchCreatorVerseRanges, surahCounts, useCreator } from './creators';
import type { Short } from './shortsApi';
import { clock, compactCount, countForm } from './shortsModel';
import { useShorts } from './shortsStore';
import { useShortAge, useVerseReference } from './verses';

const num = (n: number) => arabicDigits(String(n));
const SEARCH_DELAY_MS = 350;
const POPULAR_SURAHS = 8;
const GRID_GAP = 8;

/**
 * Screen 19, all of a creator's shorts (design/mobile/screens/19-creator-content-list): search in titles, newest or most
 * viewed, by surah (with counts), the creator's series, and a list or grid view.
 * Hidden (UI_MAPPING §5.5): "تلاوات خاشعة فقط" (shorts carry no such mark) and save counts (D-26).
 */
export function CreatorShortsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { creatorId } = useRoute<RouteProp<RootStackParamList, 'CreatorShorts'>>().params;
  const creator = useCreator(creatorId).data;
  const [sort, setSort] = useState<CreatorSort>('newest');
  const [surahNumber, setSurah] = useState<number | null>(null);
  const [seriesOnly, setSeriesOnly] = useState(false);
  const [grid, setGrid] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const shorts = useInfiniteQuery({
    queryKey: ['creators', 'shorts', creatorId, sort, surahNumber, search],
    queryFn: ({ pageParam }) => fetchCreatorShorts(creatorId, { sort, surah: surahNumber, search }, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: last => last.nextCursor,
    placeholderData: keepPreviousData,
  });
  const series = useQuery({ queryKey: ['creators', 'series', creatorId], queryFn: () => fetchCreatorSeries(creatorId) });
  const ranges = useQuery({ queryKey: ['creators', 'verses', creatorId], queryFn: () => fetchCreatorVerseRanges(creatorId) });

  const counts = surahCounts(ranges.data ?? []);
  const popular = [...counts].sort((a, b) => b.count - a.count).slice(0, POPULAR_SURAHS);
  const items = shorts.data?.pages.flatMap(p => p.items) ?? [];
  /** Known from the profile or the surah counts; for a search only once every page is loaded. */
  const total = !shorts.hasNextPage ? items.length : search ? null : surahNumber ? counts.find(c => c.surah === surahNumber)?.count ?? null : creator?.shortCount ?? null;
  const tile = Math.floor((width - spacing.margin * 2 - GRID_GAP) / 2);

  const chooseSort = (value: CreatorSort) => {
    setSeriesOnly(false);
    setSort(value);
  };
  const chooseSurah = (value: number | null) => {
    setSeriesOnly(false);
    setSurah(value);
    setSheet(false);
  };

  const chip = (id: string, icon: IconName, label: string, active: boolean, onPress: () => void, trailing?: IconName) => {
    const color = active ? palette.light.tertiaryFixed : colors.onSurfaceVariant;
    return (
      <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.chip, { backgroundColor: active ? palette.light.primaryContainer : colors.surfaceContainerLow }]} testID={`filter-${id}`}>
        <Icon name={icon} size={16} color={color} />
        <AppText variant="labelMd" color={color}>
          {label}
        </AppText>
        {trailing && <Icon name={trailing} size={18} color={color} />}
      </Pressable>
    );
  };

  const header = (
    <View style={styles.head}>
      <View style={[styles.banner, { backgroundColor: colors.surfaceContainerLow }]}>
        <View style={styles.row}>
          <View style={[styles.avatar, { backgroundColor: colors.surfaceContainerHigh }]}>
            <Icon name="person" size={26} color={colors.secondary} />
          </View>
          <View style={styles.flex}>
            <View style={styles.rowXs}>
              <AppText variant="headlineSm" color={colors.primary} numberOfLines={1} style={styles.shrink}>
                {creator?.displayName ?? ''}
              </AppText>
              {creator?.isVerified && <Icon name="verified" size={18} filled color={colors.onSecondaryContainer} accessibilityLabel={t('shorts.verifiedA11y')} />}
            </View>
            {creator?.headline && (
              <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
                {creator.headline}
              </AppText>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('shorts.searchA11y')}
            accessibilityState={{ expanded: searching }}
            onPress={() => {
              setSeriesOnly(false);
              setSearching(!searching);
              setQuery('');
            }}
            style={[styles.round, { backgroundColor: colors.surface }]}
            testID="creator-search-toggle">
            <Icon name={searching ? 'close' : 'search'} size={20} color={colors.primary} />
          </Pressable>
        </View>
        {searching && (
          <View style={[styles.searchBox, { backgroundColor: colors.surface }]}>
            <Icon name="search" size={18} color={colors.outline} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder={t('shorts.searchTitles')}
              placeholderTextColor={colors.outline}
              returnKeyType="search"
              style={[styles.searchInput, { color: colors.textMain }]}
              testID="creator-search"
            />
          </View>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.bleed} contentContainerStyle={styles.chips}>
        {chip('newest', 'schedule', t('shorts.filterNewest'), !seriesOnly && sort === 'newest', () => chooseSort('newest'))}
        {chip('popular', 'visibility', t('shorts.filterPopular'), !seriesOnly && sort === 'popular', () => chooseSort('popular'))}
        {counts.length > 0 &&
          chip('surah', 'menu_book', surahNumber ? t('quran.surahName', { name: surah(surahNumber).nameArabic }) : t('shorts.filterSurah'), !seriesOnly && surahNumber !== null, () => setSheet(true), 'keyboard_arrow_down')}
        {(series.data?.length ?? 0) > 0 && chip('series', 'playlist_play', t('shorts.filterSeries'), seriesOnly, () => setSeriesOnly(!seriesOnly))}
      </ScrollView>

      {!seriesOnly && popular.length > 0 && (
        <View style={[styles.surahs, { backgroundColor: colors.surfaceContainerLow }]}>
          <View style={styles.between}>
            <View style={styles.rowXs}>
              <Icon name="auto_stories" size={14} color={colors.onTertiaryContainer} />
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('shorts.popularSurahs')}
              </AppText>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setSheet(true)} hitSlop={8} testID="all-surahs">
              <AppText variant="labelMd" color={colors.secondary}>
                {t('shorts.showAll')}
              </AppText>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {popular.map(c => {
              const active = c.surah === surahNumber;
              return (
                <Pressable key={c.surah} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => chooseSurah(active ? null : c.surah)} style={[styles.surahChip, { backgroundColor: active ? colors.secondaryContainer : colors.surface }]} testID={`surah-${c.surah}`}>
                  <AppText variant="labelMd" color={active ? colors.onSecondaryContainer : colors.primary}>
                    {t('quran.surahName', { name: surah(c.surah).nameArabic })}
                  </AppText>
                  <View style={[styles.surahCount, { backgroundColor: colors.surfaceContainerHigh }]}>
                    <AppText variant="labelMd" color={colors.onSurface} style={styles.tiny}>
                      {num(c.count)}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {!seriesOnly && items.length > 0 && (
        <View style={styles.between}>
          <View style={[styles.rowXs, styles.shrink]}>
            <View style={[styles.dot, { backgroundColor: colors.onTertiaryContainer }]} />
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} style={styles.shrink} testID="creator-count">
              {total === null
                ? t(sort === 'newest' ? 'shorts.sortedNewest' : 'shorts.sortedPopular')
                : t(sort === 'newest' ? 'shorts.countNewest' : 'shorts.countPopular', { count: t(`shorts.cover${countForm(total)}`, { n: num(total) }) })}
            </AppText>
          </View>
          <View style={[styles.switcher, { backgroundColor: colors.surfaceContainer }]}>
            {([false, true] as const).map(value => (
              <Pressable
                key={String(value)}
                accessibilityRole="button"
                accessibilityLabel={value ? t('shorts.viewGrid') : t('shorts.viewList')}
                accessibilityState={{ selected: grid === value }}
                onPress={() => setGrid(value)}
                hitSlop={4}
                style={[styles.view, grid === value && { backgroundColor: colors.surface }]}
                testID={value ? 'view-grid' : 'view-list'}>
                <Icon name={value ? 'grid_view' : 'view_agenda'} size={18} color={grid === value ? colors.primary : colors.onSurfaceVariant} />
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );

  const filtered = search !== '' || surahNumber !== null;
  const empty = seriesOnly ? undefined : shorts.isPending ? (
    <CreatorState loading testID="list-loading" />
  ) : shorts.isError ? (
    <CreatorState text={t('shorts.offline')} onRetry={() => shorts.refetch()} testID="list-failed" />
  ) : (
    <CreatorState icon={filtered ? 'search_off' : 'video_library'} text={filtered ? t('shorts.noShorts') : t('shorts.empty')} testID="list-empty" />
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="creator-shorts">
      <CreatorHeader title={t('shorts.listTitle')} />
      <FlatList
        // The number of columns cannot change on a mounted list.
        key={grid ? 'grid' : 'list'}
        data={seriesOnly ? [] : items}
        numColumns={grid ? 2 : 1}
        columnWrapperStyle={grid ? styles.columns : undefined}
        keyExtractor={s => s.id}
        renderItem={({ item }) => (grid ? <ShortTile short={item} width={tile} /> : <ShortRow short={item} />)}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          seriesOnly ? (
            <View style={styles.gapSm} testID="list-series">
              {series.data?.map(s => (
                <CreatorSeriesCard key={s.id} series={s} wide />
              ))}
            </View>
          ) : shorts.isFetchingNextPage ? (
            <View style={styles.more}>
              <ActivityIndicator color={colors.tertiaryFixedDim} />
              <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                {t('shorts.loadingMore')}
              </AppText>
            </View>
          ) : undefined
        }
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (!seriesOnly && shorts.hasNextPage && !shorts.isFetchingNextPage) {
            shorts.fetchNextPage();
          }
        }}
      />

      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable accessibilityLabel={t('quran.close')} style={styles.scrim} onPress={() => setSheet(false)} />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]} testID="surah-sheet">
          <View style={[styles.handle, { backgroundColor: colors.outlineVariant }]} />
          <View style={styles.between}>
            <AppText variant="headlineSm" color={colors.primary}>
              {t('shorts.surahSheet')}
            </AppText>
            <Pressable accessibilityRole="button" accessibilityLabel={t('quran.close')} onPress={() => setSheet(false)} style={[styles.round, { backgroundColor: colors.surfaceContainer }]} testID="surah-sheet-close">
              <Icon name="close" size={18} color={colors.onSurface} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.sheetGrid}>
            {[{ surah: null, count: creator?.shortCount ?? null }, ...counts].map(c => {
              const active = c.surah === surahNumber;
              const color = active ? colors.onSecondaryContainer : colors.primary;
              return (
                <Pressable key={c.surah ?? 'all'} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => chooseSurah(c.surah)} style={[styles.sheetItem, { backgroundColor: active ? colors.secondaryContainer : colors.surfaceContainerLow }]} testID={`sheet-surah-${c.surah ?? 'all'}`}>
                  <AppText variant="labelMd" color={color} numberOfLines={1} style={styles.shrink}>
                    {c.surah ? t('quran.surahName', { name: surah(c.surah).nameArabic }) : t('shorts.allSurahs')}
                  </AppText>
                  {c.count !== null && (
                    <AppText variant="labelMd" color={color}>
                      {num(c.count)}
                    </AppText>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function ShortRow({ short }: { short: Short }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const reference = useVerseReference(short.fromVerseId, short.toVerseId);
  const age = useShortAge(short.publishedAt);
  const saved = useShorts(s => s.savedShorts.includes(short.id));
  const toggleSaved = useShorts(s => s.toggleSavedShort);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={short.title} onPress={() => navigation.navigate('ShortDetails', { shortId: short.id })} style={[styles.card, { backgroundColor: colors.surfaceCard }]} testID={`row-${short.id}`}>
      <View style={[styles.thumb, { backgroundColor: colors.primaryContainer }]}>
        {short.posterUrl && <Image source={{ uri: short.posterUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
        <View style={styles.play}>
          <Icon name="play_arrow" size={20} filled color={palette.light.tertiaryFixed} />
        </View>
        <View style={styles.length}>
          <AppText variant="labelMd" color={palette.light.onPrimary} style={styles.tiny}>
            {clock(short.durationMs / 1000)}
          </AppText>
        </View>
      </View>
      <View style={styles.details}>
        <View style={styles.gapXs}>
          <View style={[styles.reference, { backgroundColor: colors.secondaryContainer }]}>
            <Icon name="menu_book" size={13} color={colors.onSecondaryContainer} />
            <AppText variant="labelMd" color={colors.onSecondaryContainer} numberOfLines={1} style={[styles.tiny, styles.shrink]}>
              {reference}
            </AppText>
          </View>
          <AppText variant="bodyLg" color={colors.primary} numberOfLines={2} style={styles.title}>
            {short.title}
          </AppText>
          {short.reciterName && (
            <View style={styles.rowXs}>
              <Icon name="mic" size={15} color={colors.secondary} />
              <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1} style={styles.shrink}>
                {short.reciterName}
              </AppText>
            </View>
          )}
        </View>
        <View style={styles.between}>
          <View style={[styles.rowXs, styles.shrink]}>
            <AppText variant="labelMd" color={colors.outline}>{`${age} •`}</AppText>
            <Icon name="visibility" size={14} color={colors.outline} />
            <AppText variant="labelMd" color={colors.outline} numberOfLines={1}>
              {compactCount(short.viewCount)}
            </AppText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('shorts.saveShortA11y')} accessibilityState={{ selected: saved }} onPress={() => toggleSaved(short.id)} hitSlop={12} testID={`row-save-${short.id}`}>
            <Icon name={saved ? 'bookmark' : 'bookmark_border'} size={18} filled={saved} color={saved ? colors.onTertiaryContainer : colors.outline} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl, gap: spacing.md },
  columns: { gap: GRID_GAP },
  head: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  gapXs: { gap: spacing.xs },
  gapSm: { gap: spacing.sm },
  tiny: { fontSize: 11, lineHeight: 15 },
  banner: { borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radii.default, paddingHorizontal: spacing.sm },
  searchInput: { ...typography.bodyMd, flex: 1, minHeight: 44, textAlign: 'right' },
  bleed: { marginHorizontal: -spacing.margin },
  chips: { gap: spacing.xs, paddingHorizontal: spacing.margin },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, borderRadius: radii.full, paddingHorizontal: spacing.md },
  surahs: { borderRadius: radii.md, padding: spacing.sm, gap: spacing.sm },
  surahChip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, borderRadius: radii.default, paddingHorizontal: 12 },
  surahCount: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  switcher: { flexDirection: 'row', borderRadius: radii.default, padding: 2 },
  view: { width: 36, height: 32, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  card: { flexDirection: 'row', gap: spacing.sm, borderRadius: radii.md, padding: spacing.sm, elevation: 1 },
  thumb: { width: 112, height: 144, borderRadius: radii.default, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  play: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(23, 60, 50, 0.85)' },
  length: { position: 'absolute', bottom: 6, start: 6, borderRadius: radii.sm, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(0, 38, 29, 0.9)' },
  details: { flex: 1, justifyContent: 'space-between', paddingVertical: 2 },
  reference: { alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radii.full, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  title: { fontSize: 15, lineHeight: 23, fontFamily: fonts.uiSemiBold },
  more: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  scrim: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  sheet: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: spacing.margin, gap: spacing.md, maxHeight: '70%' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2 },
  sheetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingBottom: spacing.lg },
  sheetItem: { width: '48%', minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radii.default, paddingHorizontal: 12 },
});
