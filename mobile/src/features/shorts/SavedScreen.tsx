import React, { useState } from 'react';
import { FlatList, Image, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../app/navigation/types';
import { palette, radii, spacing, typography } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { arabicDigits } from '../home/homeModel';
import { nameKey, pageOf, quranSource, splitBasmala, surah, verseKey, verseText } from '../quran/quranData';
import { useQuran } from '../quran/quranStore';
import { CreatorHeader, CreatorSeriesCard, CreatorState, CreatorToast } from './CreatorParts';
import { type Series, type Short, fetchSeriesList, fetchShortsByIds } from './shortsApi';
import { clock, countForm } from './shortsModel';
import { useShorts } from './shortsStore';
import { useToast } from './useToast';
import { useShortAge, useVerseReference, verseIds } from './verses';

const num = (n: number) => arabicDigits(String(n));
type Tab = 'shorts' | 'verses' | 'series';
type Row = { kind: 'short'; id: string; short: Short } | { kind: 'verse'; id: string; verseId: number } | { kind: 'series'; id: string; series: Series };

const matches = (query: string, texts: readonly (string | null | undefined)[]) => {
  const q = nameKey(query);
  return !q || texts.some(text => text && nameKey(text).includes(q));
};

/**
 * Screen 21, what the reader saved (design/mobile/screens/21-saved-and-offline): shorts (16, 19), verses (06, 09, 17) and
 * series (20), all on this device. Search, order, several at once, and playing the saved shorts in the feed (17).
 * Left for later by the product owner (2026-12-13): offline downloads and folders. Hidden (UI_MAPPING §5.5): export
 * (D-27), the hadith line (no verified source) and "synced with your cloud account" (Phase 4).
 */
export function SavedScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const [tab, setTab] = useState<Tab>(useRoute<RouteProp<RootStackParamList, 'Saved'>>().params?.tab ?? 'shorts');
  const [query, setQuery] = useState('');
  const [oldest, setOldest] = useState(false);
  /** Ids chosen for removal; null when not choosing. */
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [toast, showToast] = useToast();

  const savedShorts = useShorts(s => s.savedShorts);
  const removeShorts = useShorts(s => s.removeSavedShorts);
  const savedSeries = useShorts(s => s.savedSeries);
  const toggleSeries = useShorts(s => s.toggleSavedSeries);
  const savedVerses = useQuran(s => s.savedVerses);
  const toggleVerse = useQuran(s => s.toggleSavedVerse);

  // Removing a short must not load the rest again: ask only when something new was saved.
  const [wanted, setWanted] = useState(savedShorts);
  if (savedShorts.some(id => !wanted.includes(id))) {
    setWanted(savedShorts);
  }
  const shorts = useQuery({
    queryKey: ['shorts', 'saved', wanted],
    queryFn: () => fetchShortsByIds(wanted),
    enabled: wanted.length > 0,
    placeholderData: keepPreviousData,
  });
  const series = useQuery({ queryKey: ['shorts', 'series'], queryFn: fetchSeriesList, enabled: savedSeries.length > 0 });

  const loaded = new Map((shorts.data ?? []).map(s => [s.id, s]));
  /** Saved, but the server no longer publishes them. */
  const gone = shorts.isSuccess && !shorts.isPlaceholderData ? savedShorts.filter(id => wanted.includes(id) && !loaded.has(id)) : [];

  // Every list is newest first; saved verses are stored oldest first.
  const all: Row[] =
    tab === 'shorts'
      ? savedShorts.flatMap(id => {
          const short = loaded.get(id);
          return short ? [{ kind: 'short' as const, id, short }] : [];
        })
      : tab === 'verses'
      ? [...savedVerses].reverse().map(verseId => ({ kind: 'verse' as const, id: String(verseId), verseId }))
      : savedSeries.flatMap(id => {
          const found = series.data?.find(s => s.id === id);
          return found ? [{ kind: 'series' as const, id, series: found }] : [];
        });
  const found = all.filter(row => {
    if (row.kind === 'series') {
      return matches(query, [row.series.title, row.series.description]);
    }
    const from = row.kind === 'short' ? row.short.fromVerseId : row.verseId;
    const texts = [surah(verseKey(from).surah).nameArabic, verseText(from)];
    return matches(query, row.kind === 'short' ? [...texts, row.short.title, row.short.reciterName, row.short.creator?.displayName] : texts);
  });
  const rows = oldest ? [...found].reverse() : found;

  const choose = (next: Tab) => {
    setTab(next);
    setChosen(null);
  };
  const remove = (ids: readonly string[]) => {
    if (tab === 'shorts') {
      removeShorts(ids);
    } else if (tab === 'verses') {
      ids.forEach(id => toggleVerse(Number(id)));
    } else {
      ids.forEach(id => toggleSeries(id));
    }
    setChosen(null);
    showToast(t('saved.removed'));
  };
  const toggleChosen = (id: string) => setChosen(list => (list?.includes(id) ? list.filter(x => x !== id) : [...(list ?? []), id]));

  const shortIds = rows.map(r => r.id);
  /** Plays from one short on, then the ones before it. */
  const playFrom = (index: number) => navigation.navigate('ShortsFeed', { shortIds: [...shortIds.slice(index), ...shortIds.slice(0, index)] });

  const pill = (value: Tab, icon: IconName, label: string, count: number) => {
    const active = tab === value;
    const color = active ? palette.light.surface : colors.onSurfaceVariant;
    return (
      <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => choose(value)} style={[styles.pill, { backgroundColor: active ? palette.light.primaryContainer : colors.surfaceContainer }]} testID={`saved-tab-${value}`}>
        <Icon name={icon} size={17} filled={active} color={active ? palette.light.onTertiaryContainer : color} />
        <AppText variant="labelMd" color={color}>
          {label}
        </AppText>
        <View style={[styles.pillCount, active ? styles.pillCountActive : { backgroundColor: colors.surfaceContainerHighest }]}>
          <AppText variant="labelMd" color={color}>
            {num(count)}
          </AppText>
        </View>
      </Pressable>
    );
  };

  const header = (
    <View style={styles.head}>
      <View style={[styles.search, { backgroundColor: colors.surfaceCard }]}>
        <Icon name="search" size={18} color={colors.outline} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('saved.searchHint')}
          placeholderTextColor={colors.outline}
          accessibilityLabel={t('saved.searchHint')}
          returnKeyType="search"
          style={[styles.searchInput, { color: colors.textMain }]}
          testID="saved-search"
        />
        <Pressable accessibilityRole="button" accessibilityLabel={oldest ? t('saved.sortOldest') : t('saved.sortNewest')} onPress={() => setOldest(!oldest)} hitSlop={8} testID="saved-sort">
          <Icon name="sort" size={20} color={oldest ? colors.secondary : colors.onSurfaceVariant} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.bleed} contentContainerStyle={styles.pills} accessibilityRole="tablist">
        {pill('shorts', 'smart_display', t('saved.tabShorts'), savedShorts.length)}
        {pill('verses', 'auto_stories', t('saved.tabVerses'), savedVerses.length)}
        {pill('series', 'playlist_play', t('saved.tabSeries'), savedSeries.length)}
      </ScrollView>
      {tab === 'shorts' && gone.length > 0 && (
        <View style={[styles.gone, { backgroundColor: colors.surfaceContainerLow }]} testID="saved-gone">
          <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.flex}>
            {t(`saved.gone${countForm(gone.length)}`, { n: num(gone.length) })}
          </AppText>
          <Pressable accessibilityRole="button" onPress={() => remove(gone)} hitSlop={10} testID="saved-gone-remove">
            <AppText variant="labelMd" color={colors.secondary}>
              {t('saved.goneRemove')}
            </AppText>
          </Pressable>
        </View>
      )}
      {rows.length > 0 && (
        <View style={styles.between}>
          <View style={styles.rowXs}>
            <AppText variant="headlineSm" color={colors.primary}>
              {t(tab === 'shorts' ? 'saved.recentShorts' : tab === 'verses' ? 'saved.recentVerses' : 'saved.tabSeries')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>{`(${num(rows.length)})`}</AppText>
          </View>
          <Pressable accessibilityRole="button" onPress={() => setChosen(chosen ? null : [])} hitSlop={10} testID="saved-select">
            <AppText variant="labelMd" color={colors.secondary}>
              {chosen ? t('saved.cancel') : t('saved.select')}
            </AppText>
          </Pressable>
        </View>
      )}
    </View>
  );

  const source = tab === 'shorts' ? shorts : tab === 'series' ? series : null;
  const savedCount = tab === 'shorts' ? savedShorts.length : tab === 'verses' ? savedVerses.length : savedSeries.length;
  const empty =
    savedCount === 0 ? (
      <CreatorState icon="bookmark_border" text={t(tab === 'shorts' ? 'saved.emptyShorts' : tab === 'verses' ? 'saved.emptyVerses' : 'saved.emptySeries')} testID="saved-empty" />
    ) : source?.isPending ? (
      <CreatorState loading testID="saved-loading" />
    ) : source?.isError ? (
      <CreatorState text={t('shorts.offline')} onRetry={() => source.refetch()} testID="saved-offline" />
    ) : query.trim() ? (
      <CreatorState icon="search_off" text={t('saved.noMatch')} testID="saved-no-match" />
    ) : undefined;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="saved-screen">
      <CreatorHeader title={t('saved.title')} />
      <FlatList
        data={rows}
        keyExtractor={row => `${row.kind}-${row.id}`}
        extraData={chosen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        renderItem={({ item, index }) => {
          const selected = chosen?.includes(item.id) ?? false;
          const body =
            item.kind === 'short' ? (
              <SavedShort short={item.short} onPlay={() => playFrom(index)} onRemove={() => remove([item.id])} />
            ) : item.kind === 'verse' ? (
              <SavedVerse verseId={item.verseId} onRemove={() => remove([item.id])} />
            ) : (
              <CreatorSeriesCard series={item.series} wide />
            );
          if (!chosen) {
            return body;
          }
          return (
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={() => toggleChosen(item.id)} testID={`choose-${item.id}`}>
              <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
                {body}
              </View>
              <View style={[styles.check, { backgroundColor: selected ? colors.primaryAction : colors.surfaceCard, borderColor: selected ? colors.primaryAction : colors.outline }]}>
                {selected && <Icon name="check" size={18} color={palette.light.onPrimary} />}
              </View>
            </Pressable>
          );
        }}
        ListFooterComponent={
          rows.length > 0 && !chosen ? (
            <View style={styles.foot}>
              {tab === 'shorts' && (
                <Pressable accessibilityRole="button" onPress={() => playFrom(0)} style={[styles.playAll, { backgroundColor: palette.light.primaryContainer }]} testID="saved-play-all">
                  <Icon name="play_circle" size={22} color={palette.light.tertiaryFixed} />
                  <AppText variant="headlineSm" color={palette.light.onPrimary}>
                    {t('saved.playAll', { count: t(`shorts.cover${countForm(rows.length)}`, { n: num(rows.length) }) })}
                  </AppText>
                </Pressable>
              )}
              <AppText variant="labelMd" color={colors.outline} align="center">
                {t('saved.onDevice')}
              </AppText>
            </View>
          ) : undefined
        }
      />
      {chosen && chosen.length > 0 && (
        <Pressable accessibilityRole="button" onPress={() => remove(chosen)} style={[styles.removeBar, { backgroundColor: colors.error }]} testID="saved-remove-chosen">
          <Icon name="delete_outline" size={20} color={colors.onError} />
          <AppText variant="headlineSm" color={colors.onError}>
            {t('saved.removeCount', { n: num(chosen.length) })}
          </AppText>
        </Pressable>
      )}
      {toast && <CreatorToast text={toast} />}
    </SafeAreaView>
  );
}

const shareVerses = async (verses: readonly number[], reference: string) => {
  try {
    await Share.share({ message: `${verses.map(verseText).join('\n')}\n\n${reference} — ${quranSource().attribution}` });
  } catch {
    // Optional; nothing to recover.
  }
};

function SavedShort({ short, onPlay, onRemove }: { short: Short; onPlay: () => void; onRemove: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const reference = useVerseReference(short.fromVerseId, short.toVerseId);
  const savedAt = useShorts(s => s.savedAt[short.id]);
  const age = useShortAge(savedAt ?? 0);
  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceCard }]} testID={`saved-short-${short.id}`}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('shorts.playA11y')} onPress={onPlay} style={[styles.thumb, { backgroundColor: colors.primaryContainer }]} testID={`saved-play-${short.id}`}>
        {short.posterUrl && <Image source={{ uri: short.posterUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
        <View style={styles.ribbon}>
          <Icon name="bookmark" size={15} filled color={palette.light.onTertiaryContainer} />
        </View>
        <View style={styles.play}>
          <Icon name="play_arrow" size={22} filled color={palette.light.primaryContainer} />
        </View>
        <View style={styles.length}>
          <AppText variant="labelMd" color={palette.light.surface}>
            {clock(short.durationMs / 1000)}
          </AppText>
        </View>
      </Pressable>
      <View style={styles.between}>
        <Pressable accessibilityRole="button" accessibilityLabel={short.title} onPress={() => navigation.navigate('ShortDetails', { shortId: short.id })} style={styles.flex} testID={`saved-open-${short.id}`}>
          <AppText variant="quranDisplayMobile" color={colors.primary} numberOfLines={1}>
            {splitBasmala(short.fromVerseId).rest}
          </AppText>
        </Pressable>
        <IconButton icon="share" label={t('quran.share')} onPress={() => shareVerses(verseIds(short.fromVerseId, short.toVerseId), reference)} testID={`saved-share-${short.id}`} />
        <IconButton icon="delete_outline" label={t('saved.remove')} onPress={onRemove} testID={`saved-remove-${short.id}`} />
      </View>
      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
        {reference}
      </AppText>
      <View style={styles.between}>
        <View style={[styles.rowXs, styles.shrink]}>
          <Icon name={short.reciterName ? 'mic' : 'person'} size={16} color={colors.secondary} />
          <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1} style={styles.shrink}>
            {short.reciterName ?? short.creator?.displayName ?? short.title}
          </AppText>
        </View>
        {savedAt !== undefined && (
          <AppText variant="labelMd" color={colors.outline}>
            {t('saved.savedAgo', { when: age })}
          </AppText>
        )}
      </View>
    </View>
  );
}

function SavedVerse({ verseId, onRemove }: { verseId: number; onRemove: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const reference = useVerseReference(verseId, verseId);
  const link = (icon: IconName, label: string, onPress: () => void, testID: string) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.link, { backgroundColor: colors.surfaceContainerLow }]} testID={testID}>
      <Icon name={icon} size={16} color={colors.secondary} />
      <AppText variant="labelMd" color={colors.secondary}>
        {label}
      </AppText>
    </Pressable>
  );
  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceCard }]} testID={`saved-verse-${verseId}`}>
      <View style={styles.between}>
        <AppText variant="labelMd" color={colors.secondary} style={styles.flex}>
          {reference}
        </AppText>
        <IconButton icon="share" label={t('quran.share')} onPress={() => shareVerses([verseId], reference)} testID={`saved-share-${verseId}`} />
        <IconButton icon="delete_outline" label={t('saved.remove')} onPress={onRemove} testID={`saved-remove-${verseId}`} />
      </View>
      <AppText variant="quranDisplayMobile" color={colors.primary} style={styles.verse}>
        {splitBasmala(verseId).rest}
        <AppText variant="quranDisplayMobile" color={colors.onTertiaryContainer}>
          {` ۝${num(verseKey(verseId).ayah)}`}
        </AppText>
      </AppText>
      <View style={styles.rowSm}>
        {link('menu_book', t('saved.toMushaf'), () => navigation.navigate('MushafReader', { page: pageOf(verseId), verseId }), `saved-mushaf-${verseId}`)}
        {link('auto_stories', t('saved.toTafsir'), () => navigation.navigate('Tafsir', { verseId }), `saved-tafsir-${verseId}`)}
      </View>
    </View>
  );
}

function IconButton({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={styles.iconButton} testID={testID}>
      <Icon name={icon} size={20} color={colors.outline} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl * 2, gap: spacing.md },
  head: { gap: spacing.md },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  rowSm: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.full, paddingHorizontal: spacing.md, elevation: 1 },
  searchInput: { ...typography.bodyMd, flex: 1, minHeight: 44, textAlign: 'right' },
  bleed: { marginHorizontal: -spacing.margin },
  pills: { gap: spacing.xs, paddingHorizontal: spacing.margin },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, borderRadius: radii.full, paddingHorizontal: spacing.md },
  pillCount: { borderRadius: radii.full, paddingHorizontal: 8, paddingVertical: 2 },
  pillCountActive: { backgroundColor: 'rgba(228, 226, 220, 0.2)' },
  gone: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, padding: spacing.md },
  card: { borderRadius: radii.md, padding: 12, gap: spacing.xs, elevation: 1 },
  thumb: { height: 176, borderRadius: radii.default, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  ribbon: { position: 'absolute', top: 0, start: 8, width: 24, height: 28, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.light.tertiaryContainer },
  play: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(251, 249, 242, 0.9)' },
  length: { position: 'absolute', bottom: 8, start: 8, borderRadius: radii.sm, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(27, 28, 24, 0.7)' },
  iconButton: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  verse: { writingDirection: 'rtl' },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 36, borderRadius: radii.full, paddingHorizontal: 12 },
  check: { position: 'absolute', top: spacing.sm, end: spacing.sm, width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', elevation: 2 },
  foot: { gap: spacing.md, paddingTop: spacing.sm },
  playAll: { minHeight: 52, borderRadius: radii.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  removeBar: { position: 'absolute', bottom: spacing.xl, start: spacing.margin, end: spacing.margin, height: 52, borderRadius: radii.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, elevation: 6 },
});
