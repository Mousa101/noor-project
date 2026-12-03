import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { fonts, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import {
  type AdhkarChapter,
  SECTIONS,
  allChapters,
  chapter,
  chapterItems,
  displayText,
  searchChapters,
  sectionOf,
} from './adhkarData';
import { dayPercent, excerpt, todaysWird } from './adhkarModel';
import { useAdhkar } from './adhkarStore';
import { num, useCountText } from './adhkarText';

type Filter = 'all' | 'favourites' | 'recent';

/**
 * Screen 14, Hisn al-Muslim index (design/mobile/screens/14-hisn-al-muslim-index). Search over chapter titles and
 * text, the all/favourites/recent chips, recently read cards, the eight sections (accordion) and today's wird.
 * Hidden until their content exists (UI_MAPPING §5.5): the voice-search and filter icons, the "أدعية قرآنية /
 * نبوية" chips (no classification in the source), source/grading lines, and "مختارات اليوم" (curated content).
 */
export function HisnIndexScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const countText = useCountText();
  const favourites = useAdhkar(s => s.favourites);
  const recent = useAdhkar(s => s.recent);
  const stored = useAdhkar(s => s.wird);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(SECTIONS[0].key);
  const results = useMemo(() => searchChapters(query), [query]);
  const total = allChapters().length;
  const percent = dayPercent(todaysWird(stored));

  const openChapter = (c: AdhkarChapter) => navigation.navigate('AdhkarChapter', { chapterIds: [c.id] });
  const listOf = (ids: number[]) => ids.map(id => chapter(id)).filter((c): c is AdhkarChapter => Boolean(c));

  const chips: { key: Filter; label: string; count?: number }[] = [
    { key: 'all', label: t('adhkar.chipAll'), count: total },
    { key: 'favourites', label: t('adhkar.chipFavourites'), count: favourites.length },
    { key: 'recent', label: t('adhkar.chipRecent') },
  ];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="hisn-index">
      <DetailHeader title={t('adhkar.indexTitle')} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.search, { backgroundColor: colors.surfaceContainerLow }]}>
          <Icon name="search" size={22} color={colors.onSurfaceVariant} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('adhkar.searchPlaceholder')}
            placeholderTextColor={colors.onSurfaceVariant}
            style={[styles.searchInput, { color: colors.textMain }]}
            returnKeyType="search"
            testID="hisn-search"
          />
          {query.length > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel={t('adhkar.close')} onPress={() => setQuery('')}>
              <Icon name="close" size={20} color={colors.onSurfaceVariant} />
            </Pressable>
          )}
        </View>

        {query.trim().length > 0 ? (
          <View style={styles.gapSm} testID="hisn-results">
            {results.length === 0 ? (
              <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
                {t('adhkar.noResults')}
              </AppText>
            ) : (
              results.map(c => <ChapterRow key={c.id} chapter={c} onPress={() => openChapter(c)} />)
            )}
          </View>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {chips.map(chip => {
                const active = chip.key === filter;
                return (
                  <Pressable
                    key={chip.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setFilter(chip.key)}
                    style={[styles.chip, { backgroundColor: active ? colors.primary : colors.surfaceContainerLowest }]}
                    testID={`hisn-chip-${chip.key}`}
                  >
                    {chip.key === 'favourites' && (
                      <Icon name="favorite" size={16} color={active ? colors.tertiaryFixed : colors.tertiaryFixedDim} />
                    )}
                    <AppText variant="bodyMd" color={active ? colors.onPrimary : colors.onSurfaceVariant}>
                      {chip.label}
                    </AppText>
                    {chip.count !== undefined && (
                      <View style={[styles.chipCount, active ? styles.chipCountActive : { backgroundColor: colors.surfaceContainer }]}>
                        <AppText variant="labelMd" color={active ? colors.onPrimary : colors.onSurfaceVariant}>
                          {num(chip.count)}
                        </AppText>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>

            {filter === 'all' ? (
              <>
                {recent.length > 0 && (
                  <View style={styles.gapSm}>
                    <View style={styles.between}>
                      <View style={styles.row}>
                        <View style={[styles.mark, { backgroundColor: colors.tertiaryFixedDim }]} />
                        <AppText variant="headlineSm" color={colors.primary}>
                          {t('adhkar.recentTitle')}
                        </AppText>
                      </View>
                      <Pressable accessibilityRole="button" onPress={() => setFilter('recent')} style={styles.row}>
                        <AppText variant="labelMd" color={colors.secondary}>
                          {t('adhkar.recentAll')}
                        </AppText>
                        <Icon name="chevron_left" size={16} color={colors.secondary} />
                      </Pressable>
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentRow}>
                      {listOf(recent).map(c => (
                        <RecentCard key={c.id} chapter={c} onPress={() => openChapter(c)} />
                      ))}
                    </ScrollView>
                  </View>
                )}

                <View style={styles.between}>
                  <View style={styles.row}>
                    <View style={[styles.mark, { backgroundColor: colors.primary }]} />
                    <AppText variant="headlineSm" color={colors.primary}>
                      {t('adhkar.sectionsTitle')}
                    </AppText>
                  </View>
                  <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                    {t('adhkar.sectionsMeta', { sections: num(SECTIONS.length), chapters: countText('bab', total) })}
                  </AppText>
                </View>

                {SECTIONS.map((section, i) => {
                  const expanded = open === section.key;
                  return (
                    <View
                      key={section.key}
                      style={[styles.section, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded }}
                        onPress={() => setOpen(expanded ? null : section.key)}
                        style={styles.sectionHead}
                        testID={`hisn-section-${section.key}`}
                      >
                        <View style={[styles.sectionIcon, { backgroundColor: colors.secondaryContainer }]}>
                          <Icon name={section.icon} size={22} color={colors.primary} />
                        </View>
                        <View style={styles.grow}>
                          <AppText variant="bodyLg" color={colors.primary} style={styles.bold}>
                            {`${num(i + 1)}. ${t(`adhkar.sections.${section.key}.title`)}`}
                          </AppText>
                          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                            {t(`adhkar.sections.${section.key}.subtitle`)}
                          </AppText>
                        </View>
                        <View style={[styles.badge, { backgroundColor: colors.surfaceContainer }]}>
                          <AppText variant="labelMd" color={colors.onSurfaceVariant} align="center">
                            {countText('bab', section.chapterIds.length)}
                          </AppText>
                        </View>
                        <Icon name={expanded ? 'expand_less' : 'expand_more'} size={22} color={colors.onSurfaceVariant} />
                      </Pressable>
                      {expanded && (
                        <View style={styles.sectionBody}>
                          {listOf(section.chapterIds).map(c => (
                            <ChapterRow key={c.id} chapter={c} onPress={() => openChapter(c)} flat />
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })}
              </>
            ) : (
              <View style={styles.gapSm} testID={`hisn-list-${filter}`}>
                {(filter === 'favourites' ? listOf(favourites) : listOf(recent)).map(c => (
                  <ChapterRow key={c.id} chapter={c} onPress={() => openChapter(c)} />
                ))}
                {(filter === 'favourites' ? favourites : recent).length === 0 && (
                  <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
                    {filter === 'favourites' ? t('adhkar.emptyFavourites') : t('adhkar.emptyRecent')}
                  </AppText>
                )}
              </View>
            )}

            {/* Today's wird from the Hisn */}
            <View style={[styles.daily, { backgroundColor: colors.surfaceContainerLow }]} testID="hisn-daily">
              <View style={styles.dailyRing}>
                <Svg width={56} height={56} style={StyleSheet.absoluteFill}>
                  <Circle cx={28} cy={28} r={24} stroke={colors.surfaceContainerHigh} strokeWidth={4} fill="none" />
                  <Circle
                    cx={28}
                    cy={28}
                    r={24}
                    stroke={colors.secondary}
                    strokeWidth={4}
                    fill="none"
                    strokeDasharray={`${2 * Math.PI * 24} ${2 * Math.PI * 24}`}
                    strokeDashoffset={2 * Math.PI * 24 * (1 - percent / 100)}
                    strokeLinecap="round"
                    transform="rotate(-90 28 28)"
                  />
                </Svg>
                <AppText variant="labelMd" color={colors.primary}>
                  {`${num(percent)}٪`}
                </AppText>
              </View>
              <View style={styles.grow}>
                <AppText variant="bodyMd" color={colors.primary}>
                  {t('adhkar.dailyFromHisn')}
                </AppText>
                {percent === 100 && (
                  <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                    {t('adhkar.dailyDoneLine')}
                  </AppText>
                )}
              </View>
              {percent === 100 && (
                <View style={[styles.doneDot, { backgroundColor: colors.surfaceContainerLowest }]}>
                  <Icon name="check" size={18} color={colors.secondary} />
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function FavouriteButton({ chapterId }: { chapterId: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const on = useAdhkar(s => s.favourites.includes(chapterId));
  const toggle = useAdhkar(s => s.toggleFavourite);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('adhkar.favouriteA11y')}
      accessibilityState={{ selected: on }}
      onPress={() => toggle(chapterId)}
      hitSlop={8}
      testID={`fav-${chapterId}`}
    >
      <Icon name="favorite" size={20} filled={on} color={on ? colors.tertiaryFixedDim : colors.outlineVariant} />
    </Pressable>
  );
}

function ChapterRow({ chapter: c, onPress, flat }: { chapter: AdhkarChapter; onPress: () => void; flat?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const countText = useCountText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('adhkar.openChapterA11y', { chapter: c.title })}
      onPress={onPress}
      style={[
        styles.chapterRow,
        { backgroundColor: flat ? colors.surfaceContainerLow : colors.surfaceContainerLowest },
        !flat && styles.shadow,
      ]}
      testID={`chapter-${c.id}`}
    >
      <View style={styles.grow}>
        <AppText variant="bodyMd" color={colors.primary}>
          {c.title}
        </AppText>
        <AppText variant="labelMd" color={colors.onSurfaceVariant}>
          {countText('dhikr', chapterItems(c.id).length)}
        </AppText>
      </View>
      <FavouriteButton chapterId={c.id} />
      <Icon name="chevron_left" size={20} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

function RecentCard({ chapter: c, onPress }: { chapter: AdhkarChapter; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const section = sectionOf(c.id);
  const first = chapterItems(c.id)[0];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.recentCard, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}
      testID={`recent-${c.id}`}
    >
      <View style={styles.between}>
        {section ? (
          <View style={[styles.sectionChip, { backgroundColor: colors.secondaryContainer }]}>
            <AppText variant="labelMd" color={colors.onSecondaryContainer} numberOfLines={1}>
              {t(`adhkar.sections.${section.key}.title`)}
            </AppText>
          </View>
        ) : (
          <View />
        )}
        <FavouriteButton chapterId={c.id} />
      </View>
      <AppText variant="bodyLg" color={colors.primary} numberOfLines={1} style={styles.bold}>
        {c.title}
      </AppText>
      {first && (
        <AppText variant="bodyLg" color={colors.primary} numberOfLines={1} style={{ fontFamily: fonts.sacred }}>
          {excerpt(displayText(first.text), 4)}
        </AppText>
      )}
      <View style={styles.recentArrow}>
        <Icon name="arrow_left_alt" size={20} color={colors.primary} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, paddingBottom: spacing.xl * 2, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  grow: { flex: 1, gap: 2 },
  gapSm: { gap: spacing.sm },
  bold: { fontFamily: fonts.uiSemiBold },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    height: 52,
  },
  searchInput: { flex: 1, fontFamily: fonts.ui, fontSize: 14, textAlign: 'right', paddingVertical: 0 },
  chips: { gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    height: 40,
  },
  chipCount: { borderRadius: radii.full, paddingHorizontal: 8, minWidth: 24, alignItems: 'center' },
  chipCountActive: { backgroundColor: 'rgba(255,255,255,0.18)' },
  mark: { width: 4, height: 18, borderRadius: 2 },
  recentRow: { gap: spacing.md },
  recentCard: { width: 220, borderRadius: radii.lg, padding: spacing.md, gap: spacing.xs },
  recentArrow: { alignItems: 'flex-end' },
  sectionChip: { borderRadius: radii.full, paddingHorizontal: spacing.sm, paddingVertical: 2, flexShrink: 1 },
  section: { borderRadius: radii.lg, overflow: 'hidden' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  sectionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { borderRadius: radii.md, paddingHorizontal: spacing.sm, paddingVertical: 4, maxWidth: 64 },
  sectionBody: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
  chapterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  shadow: {
    shadowColor: 'rgb(23, 60, 50)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  daily: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.lg, padding: spacing.md },
  dailyRing: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  doneDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
