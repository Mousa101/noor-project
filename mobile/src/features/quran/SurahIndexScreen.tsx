import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { fonts, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import { countForm } from '../adhkar/adhkarData';
import { arabicDigits } from '../home/homeModel';
import { type Surah, searchSurahs, surah, surahStartPage, surahs, verseKey } from './quranData';
import { type ReadingEntry, daysAgo, useQuran } from './quranStore';

type Filter = 'all' | 'makki' | 'madani' | 'favourites' | 'recent';
const num = (n: number) => arabicDigits(String(n));

/**
 * Screen 04, the Quran tab (design/mobile/screens/04-surah-index), "القراءة" mode: search by name or number,
 * the all/Makki/Madani/favourites/recent chips, "تابع تلاوتك" from the reading history, the Mushaf-order list
 * and the empty state. Hidden (UI_MAPPING §5.5): the Reading/Listening/Tasmee' segments (listening needs
 * licensed audio, D-15; Tasmee' is Phase 7), the filter icon, and the per-surah play button.
 */
export function SurahIndexScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const history = useQuran(s => s.history);
  const favourites = useQuran(s => s.favouriteSurahs);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const all = surahs();
  const makki = all.filter(s => s.revelationType === 'Makki').length;
  const list = useMemo(() => {
    const found = searchSurahs(query);
    switch (filter) {
      case 'makki':
        return found.filter(s => s.revelationType === 'Makki');
      case 'madani':
        return found.filter(s => s.revelationType === 'Madani');
      case 'favourites':
        return found.filter(s => favourites.includes(s.number));
      case 'recent': {
        const order = history.map(h => h.surah);
        return found.filter(s => order.includes(s.number)).sort((a, b) => order.indexOf(a.number) - order.indexOf(b.number));
      }
      default:
        return found;
    }
  }, [query, filter, favourites, history]);

  const open = useCallback(
    (page: number, verseId?: number) => navigation.navigate('MushafReader', { page, verseId }),
    [navigation],
  );

  const chips: { key: Filter; label: string; count?: number; icon?: 'bookmark' | 'history' }[] = [
    { key: 'all', label: t('quran.chipAll'), count: all.length },
    { key: 'makki', label: t('quran.chipMakki'), count: makki },
    { key: 'madani', label: t('quran.chipMadani'), count: all.length - makki },
    { key: 'favourites', label: t('quran.chipFavourites'), count: favourites.length, icon: 'bookmark' },
    { key: 'recent', label: t('quran.chipRecent'), icon: 'history' },
  ];

  const header = (
    <View style={styles.gapMd}>
      <View style={[styles.search, { backgroundColor: colors.surfaceContainerLow }]}>
        <Icon name="search" size={22} color={colors.onSurfaceVariant} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('quran.searchPlaceholder')}
          placeholderTextColor={colors.onSurfaceVariant}
          style={[styles.searchInput, { color: colors.textMain }]}
          returnKeyType="search"
          testID="surah-search"
        />
        {query.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('quran.resetSearch')} onPress={() => setQuery('')}>
            <Icon name="close" size={20} color={colors.onSurfaceVariant} />
          </Pressable>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {chips.map(chip => {
          const active = chip.key === filter;
          const fg = active ? colors.onPrimary : colors.onSurfaceVariant;
          return (
            <Pressable
              key={chip.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setFilter(chip.key)}
              style={[styles.chip, { backgroundColor: active ? colors.primary : colors.surfaceContainerLowest }]}
              testID={`quran-chip-${chip.key}`}
            >
              {chip.icon && <Icon name={chip.icon} size={16} color={fg} />}
              <AppText variant="bodyMd" color={fg}>
                {chip.label}
              </AppText>
              {chip.count !== undefined && (
                <AppText variant="labelMd" color={fg}>
                  {t('quran.chipCount', { n: num(chip.count) })}
                </AppText>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {filter === 'all' && query.trim() === '' && history.length > 0 && (
        <View style={styles.gapSm}>
          <View>
            <AppText variant="headlineSm" color={colors.primary}>
              {t('quran.continueTitle')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('quran.continueSubtitle')}
            </AppText>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentRow}>
            {history.map(entry => (
              <ContinueCard key={entry.surah} entry={entry} onPress={() => open(entry.page, entry.verseId)} />
            ))}
          </ScrollView>
        </View>
      )}

      {filter === 'all' && query.trim() === '' && (
        <View style={styles.between}>
          <View style={styles.row}>
            <Icon name="menu_book" size={20} color={colors.secondary} />
            <AppText variant="headlineSm" color={colors.primary}>
              {t('quran.orderTitle')}
            </AppText>
          </View>
          <View style={styles.row}>
            {[t('quran.juzCount'), t('quran.hizbCount')].map(label => (
              <View key={label} style={[styles.pill, { backgroundColor: colors.surfaceContainer }]}>
                <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                  {label}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="surah-index">
      <View style={styles.header}>
        <View style={[styles.row, styles.shrink]}>
          <Image source={require('../../assets/images/noor-emblem.png')} style={styles.logo} resizeMode="contain" />
          <AppText variant="headlineSm" color={colors.primary} numberOfLines={1} style={styles.shrink}>
            {t('quran.indexTitle')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.account')}
          onPress={() => navigation.navigate('Main', { screen: 'Profile' } as never)}
          style={styles.iconButton}
        >
          <Icon name="account_circle" size={30} color={colors.secondary} />
        </Pressable>
      </View>
      <FlatList
        data={list}
        keyExtractor={s => String(s.number)}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        renderItem={({ item }) => <SurahRow surah={item} onPress={() => open(surahStartPage(item.number))} />}
        ListEmptyComponent={
          query.trim() !== '' ? (
            <View style={styles.empty} testID="surah-empty">
              <Icon name="auto_stories" size={40} color={colors.outlineVariant} />
              <AppText variant="headlineSm" color={colors.primary} align="center">
                {t('quran.noResultsTitle')}
              </AppText>
              <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
                {t('quran.noResultsBody')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setQuery('');
                  setFilter('all');
                }}
                style={[styles.resetButton, { backgroundColor: colors.primary }]}
                testID="surah-reset"
              >
                <AppText variant="bodyMd" color={colors.onPrimary}>
                  {t('quran.resetSearch')}
                </AppText>
              </Pressable>
            </View>
          ) : (
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
              {filter === 'favourites' ? t('quran.emptyFavourites') : t('quran.emptyRecent')}
            </AppText>
          )
        }
      />
    </SafeAreaView>
  );
}

function useAyahCount() {
  const { t } = useTranslation();
  return (n: number) => t(`quran.ayah${countForm(n, { one: 'One', two: 'Two', few: 'Few', many: 'Many' })}`, { n: num(n) });
}

function SurahRow({ surah: s, onPress }: { surah: Surah; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const favourite = useQuran(st => st.favouriteSurahs.includes(s.number));
  const toggle = useQuran(st => st.toggleFavouriteSurah);
  const ayahCount = useAyahCount();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('quran.openSurahA11y', { name: s.nameArabic })}
      onPress={onPress}
      style={[styles.surahRow, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}
      testID={`surah-${s.number}`}
    >
      <View style={styles.numberBadge}>
        <View style={[styles.diamond, { borderColor: colors.tertiaryFixedDim }]} />
        <AppText variant="labelMd" color={colors.primary}>
          {num(s.number)}
        </AppText>
      </View>
      <View style={styles.grow}>
        <View style={styles.row}>
          <AppText variant="bodyLg" color={colors.primary} style={styles.surahName}>
            {t('quran.surahName', { name: s.nameArabic })}
          </AppText>
          <View style={[styles.typeChip, { backgroundColor: colors.surfaceContainer }]}>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {s.revelationType === 'Makki' ? t('quran.makki') : t('quran.madani')}
            </AppText>
          </View>
        </View>
        <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
          {`${s.nameTransliterated} • ${ayahCount(s.ayahCount)} • ${t('quran.page', { n: num(surahStartPage(s.number)) })}`}
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('quran.favouriteA11y')}
        accessibilityState={{ selected: favourite }}
        onPress={() => toggle(s.number)}
        hitSlop={8}
        testID={`surah-fav-${s.number}`}
      >
        <Icon name="bookmark" size={22} filled={favourite} color={favourite ? colors.tertiaryFixedDim : colors.outlineVariant} />
      </Pressable>
    </Pressable>
  );
}

function ContinueCard({ entry, onPress }: { entry: ReadingEntry; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const s = surah(entry.surah);
  const days = daysAgo(entry.at);
  const when =
    days === 0
      ? t('quran.today')
      : days === 1
        ? t('quran.yesterday')
        : days === 2
          ? t('quran.twoDaysAgo')
          : days <= 10
            ? t('quran.daysAgo', { n: num(days) })
            : t('quran.longAgo', { n: num(days) });
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.continueCard, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}
      testID={`continue-${entry.surah}`}
    >
      <AppText variant="labelMd" color={colors.secondary}>
        {when}
      </AppText>
      <AppText variant="bodyLg" color={colors.primary} style={styles.surahName}>
        {t('quran.surahName', { name: s.nameArabic })}
      </AppText>
      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
        {t('quran.ayahRef', { translit: s.nameTransliterated, n: num(verseKey(entry.verseId).ayah) })}
      </AppText>
      <View style={styles.row}>
        <Icon name="auto_stories" size={14} color={colors.secondary} />
        <AppText variant="labelMd" color={colors.secondary}>
          {t('quran.page', { n: num(entry.page) })}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    height: 64,
    paddingHorizontal: spacing.margin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: { width: 32, height: 32 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.margin, paddingBottom: spacing.xl * 2, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  grow: { flex: 1, gap: 2 },
  gapSm: { gap: spacing.sm },
  gapMd: { gap: spacing.md, marginBottom: spacing.sm },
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
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radii.full, paddingHorizontal: spacing.md, height: 40 },
  pill: { borderRadius: radii.full, paddingHorizontal: spacing.sm + 2, paddingVertical: 2 },
  recentRow: { gap: spacing.md },
  continueCard: { width: 170, borderRadius: radii.lg, padding: spacing.md, gap: 2 },
  surahRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.lg, padding: spacing.md },
  numberBadge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  diamond: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    transform: [{ rotate: '45deg' }],
  },
  surahName: { fontFamily: fonts.sacred, fontSize: 19, lineHeight: 32 },
  typeChip: { borderRadius: radii.full, paddingHorizontal: spacing.sm, paddingVertical: 1 },
  shadow: {
    shadowColor: 'rgb(23, 60, 50)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  resetButton: { borderRadius: radii.full, paddingHorizontal: spacing.lg, height: 44, justifyContent: 'center' },
});
