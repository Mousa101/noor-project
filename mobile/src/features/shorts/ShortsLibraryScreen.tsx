import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, Share, StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, Defs, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';
import type { MainTabParamList } from '../../app/navigation/types';
import { palette, radii, spacing, typography } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { arabicDigits } from '../home/homeModel';
import { type Series, fetchSeriesList, fetchTopics } from './shortsApi';
import { countForm, filterSeries, minutes } from './shortsModel';
import { useShorts } from './shortsStore';
import { useToast } from './useToast';

const num = (n: number) => arabicDigits(String(n));
/** The featured card is dark emerald in both themes, so it keeps the design's (light) roles. */
const onHero = palette.light;

/**
 * Screen 20, the Shorts library (design/mobile/screens/20-shorts-library), the canonical Shorts tab (D-21): search,
 * topic chips, the moderators' featured series and the topical series. Playing a series opens the feed (17) on it.
 * Hidden (UI_MAPPING §5.5): advanced filter (no design), series follower count (not in the model) and the custom
 * series request (D-27).
 */
export function ShortsLibraryScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const focusSearch = useRoute<RouteProp<MainTabParamList, 'Shorts'>>().params?.focusSearch;
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<string | null>(null);
  const [toast, showToast] = useToast();
  const search = useRef<TextInputInstance>(null);
  const saved = useShorts(s => s.savedSeries);
  const toggleSaved = useShorts(s => s.toggleSavedSeries);

  useEffect(() => {
    if (focusSearch) {
      search.current?.focus();
    }
  }, [focusSearch]);

  const series = useQuery({ queryKey: ['shorts', 'series'], queryFn: fetchSeriesList });
  const topics = useQuery({ queryKey: ['shorts', 'topics'], queryFn: fetchTopics });

  const all = series.data ?? [];
  const shown = filterSeries(all, topics.data ?? [], topic, query);
  const hero = shown.find(s => s.isFeatured) ?? null;
  const list = shown.filter(s => s !== hero);

  const play = (s: Series) => navigation.navigate('ShortsFeed', { seriesId: s.id });
  const save = (s: Series) => showToast(toggleSaved(s.id) ? t('shorts.seriesSaved') : t('shorts.seriesUnsaved'));
  const share = async (s: Series) => {
    try {
      await Share.share({ message: [s.title, s.description, t('shorts.shareFooter')].filter(Boolean).join('\n') });
    } catch {
      // Optional; nothing to recover.
    }
  };

  const chip = (code: string | null, label: string, icon?: IconName) => {
    const active = topic === code;
    return (
      <Pressable
        key={code ?? 'all'}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={() => setTopic(code)}
        style={[styles.chip, { backgroundColor: active ? colors.primary : colors.surfaceContainerLow }]}
        testID={`shorts-topic-${code ?? 'all'}`}>
        {icon && <Icon name={icon} size={16} filled color={active ? colors.onPrimary : colors.onSurfaceVariant} />}
        <AppText variant="labelMd" color={active ? colors.onPrimary : colors.onSurfaceVariant}>
          {label}
        </AppText>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="shorts-library">
      <View style={styles.header}>
        <View style={[styles.row, styles.shrink]}>
          <Image source={require('../../assets/images/noor-emblem.png')} style={styles.logo} resizeMode="contain" />
          <View style={styles.shrink}>
            <AppText variant="headlineSm" color={colors.primary} numberOfLines={1}>
              {t('shorts.title')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
              {t('shorts.subtitle')}
            </AppText>
          </View>
        </View>
        <View style={styles.headerActions}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('shorts.searchA11y')} onPress={() => search.current?.focus()} style={styles.iconButton} testID="shorts-search-button">
            <Icon name="search" size={22} color={colors.onSurfaceVariant} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('shorts.savedA11y')}
            onPress={() => navigation.navigate('Pending', { title: t('shorts.savedA11y'), phase: 5, designRef: '21-saved-and-offline' })}
            style={styles.iconButton}
            testID="shorts-saved-button">
            <Icon name="bookmark_border" size={22} color={colors.onSurfaceVariant} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.gapSm}>
          <View style={[styles.searchBox, { backgroundColor: colors.surfaceContainerLow }]}>
            <Icon name="search" size={22} color={colors.onSurfaceVariant} />
            <TextInput
              ref={search}
              value={query}
              onChangeText={setQuery}
              placeholder={t('shorts.searchPlaceholder')}
              placeholderTextColor={colors.onSurfaceVariant}
              returnKeyType="search"
              style={[styles.searchInput, { color: colors.textMain }]}
              testID="shorts-search"
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.bleed} contentContainerStyle={styles.chips}>
            {chip(null, series.data ? t('shorts.all', { n: num(all.length) }) : t('shorts.allPlain'), 'auto_awesome')}
            {(topics.data ?? []).map(x => chip(x.code, x.nameArabic))}
          </ScrollView>
        </View>

        {series.isPending ? (
          <View style={styles.state} testID="shorts-loading">
            <ActivityIndicator color={colors.secondary} />
          </View>
        ) : series.isError && !series.data ? (
          <View style={styles.state} testID="shorts-offline">
            <Icon name="cloud_off" size={32} color={colors.outlineVariant} />
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
              {t('shorts.offline')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                series.refetch();
                topics.refetch();
              }}
              style={[styles.retry, { backgroundColor: colors.primary }]}
              testID="shorts-retry">
              <AppText variant="bodyMd" color={colors.onPrimary}>
                {t('shorts.retry')}
              </AppText>
            </Pressable>
          </View>
        ) : shown.length === 0 ? (
          <View style={styles.state} testID="shorts-empty">
            <Icon name={all.length ? 'search_off' : 'video_library'} size={32} color={colors.outlineVariant} />
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
              {all.length ? t('shorts.noResults') : t('shorts.empty')}
            </AppText>
          </View>
        ) : (
          <>
            {hero && (
              <Hero series={hero} saved={saved.includes(hero.id)} onPlay={() => play(hero)} onSave={() => save(hero)} onShare={() => share(hero)} />
            )}
            {list.length > 0 && (
              <>
                <View style={styles.between}>
                  <View style={styles.shrink}>
                    <AppText variant="headlineSm" color={colors.primary}>
                      {t('shorts.listsTitle')}
                    </AppText>
                    <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                      {t('shorts.listsSubtitle')}
                    </AppText>
                  </View>
                  <View style={[styles.countPill, { backgroundColor: colors.secondaryContainer }]}>
                    <AppText variant="labelMd" color={colors.onSecondaryContainer} testID="shorts-list-count">
                      {t(`shorts.lists${countForm(list.length)}`, { n: num(list.length) })}
                    </AppText>
                  </View>
                </View>
                <View style={styles.gapMd}>
                  {list.map(s => (
                    <SeriesCard key={s.id} series={s} saved={saved.includes(s.id)} onPlay={() => play(s)} onSave={() => save(s)} onShare={() => share(s)} />
                  ))}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>

      {toast && (
        <View style={[styles.toast, { backgroundColor: colors.primary }]} testID="shorts-toast">
          <Icon name="check_circle" size={18} color={colors.gold} />
          <AppText variant="labelMd" color={colors.onPrimary}>
            {toast}
          </AppText>
        </View>
      )}
    </SafeAreaView>
  );
}

interface CardProps {
  series: Series;
  saved: boolean;
  onPlay: () => void;
  onSave: () => void;
  onShare: () => void;
}

/** "مختارات المشرفين لهذا الأسبوع" */
function Hero({ series, saved, onPlay, onSave, onShare }: CardProps) {
  const { t } = useTranslation();
  const mins = minutes(series.durationMs);
  const meta = (icon: IconName, label: string) => (
    <View style={styles.heroMeta}>
      <Icon name={icon} size={16} color={onHero.tertiaryFixed} />
      <AppText variant="labelMd" color={onHero.onPrimaryContainer}>
        {label}
      </AppText>
    </View>
  );
  return (
    <View style={styles.hero} testID="shorts-hero">
      <View style={[StyleSheet.absoluteFill, styles.pattern]} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="star" width={40} height={40} patternUnits="userSpaceOnUse">
              <Path d="M20 0 L25 15 L40 20 L25 25 L20 40 L15 25 L0 20 L15 15 Z" fill="none" stroke={onHero.gold} strokeWidth={0.8} />
              <Circle cx={20} cy={20} r={4} fill="none" stroke={onHero.gold} strokeWidth={0.5} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#star)" />
        </Svg>
      </View>
      <View style={styles.between}>
        <View style={[styles.heroBadge, styles.shrink]}>
          <Icon name="workspace_premium" size={18} filled color={onHero.tertiaryFixed} />
          <AppText variant="labelMd" color={onHero.tertiaryFixed} style={styles.shrink} numberOfLines={1}>
            {t('shorts.heroBadge')}
          </AppText>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('shorts.saveSeriesA11y')} accessibilityState={{ selected: saved }} onPress={onSave} hitSlop={6} style={[styles.heroSave, styles.onDark]} testID="shorts-hero-save">
          <Icon name={saved ? 'bookmark' : 'bookmark_border'} size={20} filled={saved} color={onHero.onPrimary} />
        </Pressable>
      </View>
      <View style={styles.gapSm}>
        <AppText variant="headlineXlMobile" color={onHero.tertiaryFixed}>
          {series.title}
        </AppText>
        {series.description && (
          <AppText variant="bodyMd" color={onHero.onPrimaryContainer}>
            {series.description}
          </AppText>
        )}
      </View>
      <View style={styles.heroMetas}>
        {meta('smart_display', t(`shorts.clips${countForm(series.shortCount)}`, { n: num(series.shortCount) }))}
        {meta('hourglass_bottom', t(`shorts.minutes${countForm(mins)}`, { n: num(mins) }))}
      </View>
      <View style={styles.between}>
        <Pressable accessibilityRole="button" onPress={onPlay} style={[styles.heroPlay, styles.shrink]} testID="shorts-hero-play">
          <Icon name="play_arrow" size={22} filled color="#251a00" />
          <AppText variant="headlineSm" color="#251a00" numberOfLines={1} style={styles.shrink}>
            {t('shorts.playHero')}
          </AppText>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('shorts.shareSeriesA11y')} onPress={onShare} style={[styles.heroShare, styles.onDark]} testID="shorts-hero-share">
          <Icon name="share" size={20} color={onHero.onPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

function SeriesCard({ series, saved, onPlay, onSave, onShare }: CardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('shorts.playSeriesA11y', { name: series.title })} onPress={onPlay} style={[styles.card, { backgroundColor: colors.surfaceCard }]} testID={`shorts-series-${series.id}`}>
      <View style={[styles.cover, { backgroundColor: colors.primaryContainer }]}>
        {series.coverUrl && <Image source={{ uri: series.coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
        <Svg style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="cover" x1="0" y1="1" x2="0" y2="0">
              <Stop offset="0" stopColor={palette.light.primary} stopOpacity={0.8} />
              <Stop offset="0.5" stopColor={palette.light.primary} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#cover)" />
        </Svg>
        <View style={styles.coverCount}>
          <AppText variant="labelMd" color={palette.light.onPrimary} style={styles.coverCountText}>
            {t(`shorts.cover${countForm(series.shortCount)}`, { n: num(series.shortCount) })}
          </AppText>
        </View>
      </View>
      <View style={styles.cardBody}>
        <View style={styles.between}>
          {series.badge ? (
            <View style={[styles.badge, styles.shrink, { backgroundColor: colors.secondaryContainer }]}>
              <AppText variant="labelMd" color={colors.onSecondaryContainer} numberOfLines={1}>
                {series.badge}
              </AppText>
            </View>
          ) : (
            <View />
          )}
          <View style={styles.rowTight}>
            <Icon name="timer" size={14} color={colors.onSurfaceVariant} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('shorts.minutesShort', { n: num(minutes(series.durationMs)) })}
            </AppText>
          </View>
        </View>
        <AppText variant="headlineSm" color={colors.primary} numberOfLines={1}>
          {series.title}
        </AppText>
        {series.description && (
          <AppText variant="bodyMd" color={colors.onSurfaceVariant} numberOfLines={2}>
            {series.description}
          </AppText>
        )}
        <View style={[styles.between, styles.cardActions]}>
          <View style={[styles.rowTight, styles.shrink]}>
            <Icon name="play_circle" size={16} color={colors.onTertiaryContainer} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
              {t('shorts.playSeries')}
            </AppText>
          </View>
          <View style={styles.rowTight}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('shorts.addA11y')} accessibilityState={{ selected: saved }} onPress={onSave} hitSlop={6} style={[styles.smallButton, { backgroundColor: saved ? colors.secondaryContainer : colors.surfaceContainerLow }]} testID={`shorts-save-${series.id}`}>
              <Icon name={saved ? 'check' : 'add'} size={18} color={saved ? colors.onSecondaryContainer : colors.onSurfaceVariant} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('shorts.shareListA11y')} onPress={onShare} hitSlop={6} style={[styles.smallButton, { backgroundColor: colors.surfaceContainerLow }]} testID={`shorts-share-${series.id}`}>
              <Icon name="share" size={18} color={colors.onSurfaceVariant} />
            </Pressable>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { height: 64, paddingHorizontal: spacing.margin, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerActions: { flexDirection: 'row', gap: spacing.xs },
  logo: { width: 32, height: 32 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl, gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowTight: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  gapSm: { gap: spacing.sm },
  gapMd: { gap: spacing.md },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, paddingHorizontal: spacing.md, minHeight: 48 },
  searchInput: { ...typography.bodyMd, flex: 1, paddingVertical: spacing.sm, textAlign: 'right' },
  bleed: { marginHorizontal: -spacing.margin },
  chips: { gap: spacing.xs, paddingHorizontal: spacing.margin, paddingVertical: spacing.xs },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radii.full, paddingHorizontal: spacing.md, height: 36 },
  state: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  retry: { borderRadius: radii.full, paddingHorizontal: spacing.lg, height: 44, justifyContent: 'center' },
  hero: { borderRadius: radii.md, overflow: 'hidden', backgroundColor: onHero.primaryContainer, padding: spacing.lg, gap: spacing.md },
  pattern: { opacity: 0.1 },
  onDark: { backgroundColor: 'rgba(255, 255, 255, 0.1)' },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.full, paddingHorizontal: 12, paddingVertical: spacing.xs, backgroundColor: 'rgba(182, 155, 93, 0.2)' },
  heroSave: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  heroMetas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: spacing.sm },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radii.default, paddingHorizontal: 10, paddingVertical: spacing.xs, backgroundColor: 'rgba(0, 38, 29, 0.4)' },
  heroPlay: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.full, paddingHorizontal: spacing.lg, minHeight: 50, backgroundColor: onHero.tertiaryFixed },
  heroShare: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  countPill: { borderRadius: radii.full, paddingHorizontal: 10, paddingVertical: spacing.xs },
  card: { flexDirection: 'row', gap: spacing.md, borderRadius: radii.md, padding: spacing.md, shadowColor: 'rgb(23, 60, 50)', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },
  cover: { width: 112, height: 112, borderRadius: radii.md, overflow: 'hidden' },
  coverCount: { position: 'absolute', bottom: 6, start: 6, borderRadius: radii.sm, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(23, 60, 50, 0.9)' },
  coverCountText: { fontSize: 10, lineHeight: 14 },
  cardBody: { flex: 1, gap: spacing.xs },
  cardActions: { paddingTop: spacing.xs },
  badge: { borderRadius: radii.sm, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  smallButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  toast: { position: 'absolute', bottom: spacing.lg, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.full, paddingHorizontal: spacing.md, paddingVertical: 10 },
});
