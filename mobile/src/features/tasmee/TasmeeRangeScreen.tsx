import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';
import { Pressable } from '../../shared/ui/Pressable';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../app/navigation/types';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import { type Surah, searchSurahs, surah } from '../quran/quranData';
import { surahMastery } from './tasmeeModel';
import { agoLabel, ayatLabel, num } from './tasmeeFormat';
import { useTasmee } from './tasmeeStore';

/**
 * Screen 34, choosing what to recite (design/mobile/screens/34-tasmee-range-picker), surahs only: search by
 * name or number, the quick pick (the last range set up on 35), and every surah with its mastery: the share of
 * its ayat whose latest test was recited without revealing a word, and when it was last tested. Hidden until
 * built: the juz/pages/range tabs (juz and page lists are gap M12) and the "more" menu. Also opened from the
 * repetition mode (39) to choose its range (`purpose: 'repeat'`).
 */
export function TasmeeRangeScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const results = useTasmee(s => s.results);
  const purpose = useRoute<RouteProp<RootStackParamList, 'TasmeeRange'>>().params?.purpose ?? 'session';
  // The quick pick is the last range used for the same purpose.
  const lastSetup = useTasmee(s => (purpose === 'repeat' ? s.lastRepeat : s.lastSetup));
  const [query, setQuery] = useState('');
  const list = useMemo(() => searchSurahs(query), [query]);
  const now = Date.now();

  const header = (
    <View style={styles.gap}>
      <View style={[styles.search, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.border }]}>
        <Icon name="search" size={22} color={colors.onSurfaceVariant} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('tasmee.rangeSearch')}
          placeholderTextColor={colors.onSurfaceVariant}
          style={[styles.searchInput, { color: colors.textMain }]}
          returnKeyType="search"
          testID="tasmee-range-search"
        />
      </View>
      {lastSetup && query.trim() === '' && (
        <View style={[styles.quick, { backgroundColor: colors.primaryContainer }]}>
          <View style={[styles.quickIcon, { backgroundColor: colors.tertiaryFixed }]}>
            <Icon name="bookmark_added" size={24} color={colors.tertiary} />
          </View>
          <View style={styles.shrink}>
            <AppText variant="labelMd" color={colors.onPrimaryContainer}>
              {t('tasmee.quickPick')}
            </AppText>
            <AppText variant="headlineSm" color={colors.onPrimary}>
              {t('tasmee.quickRange', { name: surah(lastSetup.surah).nameArabic, from: num(lastSetup.from), to: num(lastSetup.to) })}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('TasmeeSetup', { surah: lastSetup.surah, from: lastSetup.from, to: lastSetup.to, purpose })}
            style={[styles.quickButton, { backgroundColor: colors.primary }]}
            testID="tasmee-quick-start"
          >
            <AppText variant="bodyMd" color={colors.tertiaryFixed}>
              {t('tasmee.start')}
            </AppText>
            <Icon name="play_arrow" size={18} color={colors.tertiaryFixed} />
          </Pressable>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="tasmee-range">
      <DetailHeader title={t('tasmee.title')} />
      <FlatList
        data={list}
        keyExtractor={s => String(s.number)}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <SurahRow
            item={item}
            mastery={surahMastery(results, item.number)}
            now={now}
            onPress={() => navigation.navigate('TasmeeSetup', { surah: item.number, purpose })}
          />
        )}
      />
    </SafeAreaView>
  );
}

function SurahRow({
  item,
  mastery,
  now,
  onPress,
}: {
  item: Surah;
  mastery: { percent: number; lastAt: number | null };
  now: number;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const full = mastery.percent >= 100;
  const meta = [ayatLabel(t, item.ayahCount), mastery.lastAt !== null ? t('tasmee.lastReview', { ago: agoLabel(t, mastery.lastAt, now) }) : null]
    .filter(Boolean)
    .join(' • ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('quran.openSurahA11y', { name: item.nameArabic })}
      onPress={onPress}
      style={[styles.row, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}
      testID={`tasmee-surah-${item.number}`}
    >
      <View style={styles.rowTop}>
        <View style={[styles.number, { backgroundColor: full ? colors.secondaryContainer : colors.surfaceContainerHigh }]}>
          <AppText variant="labelMd" color={colors.primary}>
            {num(item.number)}
          </AppText>
        </View>
        <View style={styles.shrink}>
          <AppText variant="quranDisplayMobile" color={colors.primary} numberOfLines={1}>
            {t('quran.surahName', { name: item.nameArabic })}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {meta}
          </AppText>
        </View>
        <View style={[styles.percent, { backgroundColor: full ? colors.tertiaryFixed : colors.surfaceContainerLow }]}>
          <AppText variant="labelMd" color={full ? colors.tertiary : colors.onSurfaceVariant}>
            {t('tasmee.percent', { n: num(mastery.percent) })}
          </AppText>
        </View>
      </View>
      <View style={[styles.track, { backgroundColor: colors.surfaceContainerHigh }]}>
        <View style={[styles.fill, { width: `${mastery.percent}%`, backgroundColor: colors.secondary }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, gap: spacing.md, paddingBottom: spacing.xl },
  gap: { gap: spacing.md, marginBottom: spacing.sm },
  shrink: { flex: 1, flexShrink: 1 },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.full, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md, height: 52 },
  searchInput: { flex: 1, textAlign: 'right' },
  quick: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.lg, padding: spacing.md },
  quickIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  quickButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.full },
  row: { borderRadius: radii.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.sm },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  number: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  percent: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.full },
  track: { height: 6, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
});
