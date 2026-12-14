import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../shared/ui/Pressable';
import { type RouteProp, StackActions, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import type { RootStackParamList } from '../../app/navigation/types';
import { AppText } from '../../shared/ui/AppText';
import { Button } from '../../shared/ui/Button';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import { currentRecordingId, useAudio } from '../audio/audioStore';
import { arabicDigits } from '../home/homeModel';
import { playSurah, setRange } from '../audio/playerController';
import { pageOf, surah as findSurah, verseIdOf } from '../quran/quranData';
import { clock, recitedCount, reviewAyahs } from './tasmeeModel';
import { ayahList, ayatLabel, num, wordsLabel } from './tasmeeFormat';
import { useTasmee } from './tasmeeStore';

/**
 * Screen 38, the session summary (design/mobile/screens/38-tasmee-session-summary). "متلوة بشكل صحيح" counts
 * the ayat recited without revealing a word; "للمراجعة" are those where words were revealed, and those words
 * are the "متجاوزة / ناقصة" count. Hidden by ADR-040: the "غير مطابقة / زائدة" count, which needs recitation to
 * be judged. The recommendations card appears only when there is something to review; its ayah chips play that
 * ayah with the chosen reciter (or open the reciters when none is chosen).
 */
export function TasmeeSummaryScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { resultId } = useRoute<RouteProp<RootStackParamList, 'TasmeeSummary'>>().params;
  const result = useTasmee(s => s.results.find(r => r.id === resultId));
  const lastSetup = useTasmee(s => s.lastSetup);
  const recordingId = useAudio(s => currentRecordingId(s));

  if (!result) {
    return <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} />;
  }

  const s = findSurah(result.surah);
  const tested = result.ayahs.length;
  const recited = recitedCount(result);
  const review = reviewAyahs(result);

  const play = (ayah: number) => {
    if (!recordingId) {
      navigation.navigate('Reciters');
      return;
    }
    const verseId = verseIdOf(result.surah, ayah);
    playSurah(recordingId, result.surah, ayah)
      .then(() => setRange({ from: verseId, to: verseId }))
      .catch(() => undefined);
    navigation.navigate('Player');
  };
  const retry = () => {
    useTasmee.getState().start({
      surah: result.surah,
      from: result.from,
      to: result.to,
      visibility: lastSetup?.visibility ?? 'hidden',
      ayahs: review,
    });
    navigation.dispatch(StackActions.replace('TasmeeSession'));
  };
  /** The first ayah to review opens on 37; with nothing to review, the Mushaf at the session's start. */
  const reviewVerses = () => {
    if (review.length > 0) {
      navigation.navigate('TasmeeReview', { surah: result.surah, ayah: review[0], resultId: result.id });
      return;
    }
    const verseId = verseIdOf(result.surah, result.ayahs[0]);
    navigation.navigate('MushafReader', { page: pageOf(verseId), verseId });
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="tasmee-summary">
      <DetailHeader title={t('tasmee.title')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.hero, { backgroundColor: colors.primaryContainer }]}>
          <View style={[styles.heroIcon, { backgroundColor: colors.secondarySage }]}>
            <Icon name="auto_awesome" size={32} color={colors.tertiaryFixed} />
          </View>
          <AppText variant="headlineLg" color={colors.onPrimary} align="center">
            {t('tasmee.doneTitle')}
          </AppText>
          <AppText variant="bodyMd" color={colors.onPrimaryContainer} align="center">
            {t('tasmee.doneBody')}
          </AppText>
          <View style={styles.heroPills}>
            <View style={[styles.heroPill, { backgroundColor: colors.primary }]}>
              <Icon name="menu_book" size={16} color={colors.onPrimary} />
              <AppText variant="labelMd" color={colors.onPrimary}>
                {t('tasmee.rangePill', { name: s.nameArabic, from: num(result.from), to: num(result.to) })}
              </AppText>
            </View>
            <View style={[styles.heroPill, { backgroundColor: colors.tertiaryContainer }]}>
              <Icon name="schedule" size={16} color={colors.tertiaryFixed} />
              <AppText variant="labelMd" color={colors.tertiaryFixed} testID="tasmee-duration">
                {t('tasmee.duration', { time: arabicDigits(clock(result.durationMs)) })}
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.between}>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('tasmee.summaryTitle')}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('tasmee.testedCount', { count: ayatLabel(t, tested) })}
          </AppText>
        </View>
        <View style={styles.tiles}>
          <View style={[styles.tile, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
            <View style={[styles.tileIcon, { backgroundColor: colors.surfaceContainerHigh }]}>
              <Icon name="format_list_numbered" size={22} color={colors.primary} />
            </View>
            <AppText variant="headlineLg" color={colors.primary} testID="tasmee-tested">
              {ayatLabel(t, tested)}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
              {t('tasmee.totalTested')}
            </AppText>
          </View>
          <View style={[styles.tile, styles.noBorder, { backgroundColor: colors.secondaryContainer }]}>
            <View style={[styles.tileIcon, { backgroundColor: colors.surfaceContainerLowest }]}>
              <Icon name="check_circle" size={22} color={colors.secondary} />
            </View>
            <AppText variant="headlineLg" color={colors.primary} testID="tasmee-recited-count">
              {ayatLabel(t, recited)}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSecondaryContainer}>
              {t('tasmee.recitedLabel')}
            </AppText>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surfaceContainerLow }]}>
          <View style={styles.between}>
            <AppText variant="bodyMd" color={colors.primary}>
              {t('tasmee.track')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('tasmee.trackCounts', { recited: num(recited), review: num(review.length) })}
            </AppText>
          </View>
          <View style={styles.trackRow}>
            {result.outcomes.map((o, i) => (
              <View
                key={result.ayahs[i]}
                style={[styles.segment, { backgroundColor: o === 'recited' ? colors.secondary : colors.tertiaryFixedDim }]}
              />
            ))}
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }]}>
          <View style={styles.row}>
            <View style={[styles.tileIcon, { backgroundColor: colors.tertiaryFixed }]}>
              <Icon name="edit_note" size={22} color={colors.tertiary} />
            </View>
            <AppText variant="bodyLg" color={colors.primary} style={styles.shrink}>
              {t('tasmee.wordsTitle')}
            </AppText>
            <AppText variant="headlineSm" color={colors.tertiaryContainer}>
              {wordsLabel(t, result.revealedWords)}
            </AppText>
          </View>
          <View style={[styles.wordStat, { backgroundColor: colors.surfaceContainerLow }]}>
            <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
              {t('tasmee.skipped')}
            </AppText>
            <View style={[styles.countBubble, { backgroundColor: colors.surfaceContainerLowest }]}>
              <AppText variant="labelMd" color={colors.primary} testID="tasmee-revealed-count">
                {num(result.revealedWords)}
              </AppText>
            </View>
          </View>
        </View>

        {review.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.surfaceContainer }]} testID="tasmee-recommendations">
            <View style={styles.row}>
              <View style={[styles.tileIcon, { backgroundColor: colors.tertiaryFixed }]}>
                <Icon name="lightbulb" size={22} color={colors.tertiary} />
              </View>
              <AppText variant="headlineSm" color={colors.primary}>
                {t('tasmee.recTitle')}
              </AppText>
            </View>
            <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
              {t('tasmee.recBody', { list: ayahList(t, review) })}
            </AppText>
            <View style={styles.chips}>
              {review.map(ayah => (
                <Pressable
                  key={ayah}
                  accessibilityRole="button"
                  onPress={() => play(ayah)}
                  style={[styles.chip, { backgroundColor: colors.surfaceContainerLowest }]}
                  testID={`tasmee-play-${ayah}`}
                >
                  <Icon name="play_circle" size={18} color={colors.primary} />
                  <AppText variant="bodyMd" color={colors.primary}>
                    {t('tasmee.ayahChip', { n: num(ayah) })}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {review.length > 0 && <Button label={t('tasmee.retry')} icon="replay" onPress={retry} testID="tasmee-retry" />}
        <View style={styles.tiles}>
          <Button
            label={t('tasmee.reviewVerses')}
            icon="visibility"
            variant="tonal"
            onPress={reviewVerses}
            style={styles.shrink}
            testID="tasmee-review-verses"
          />
          <Button
            label={result.saved ? t('tasmee.saved') : t('tasmee.save')}
            icon={result.saved ? 'bookmark_added' : 'bookmark_add'}
            iconFilled={result.saved}
            variant="tonal"
            onPress={() => useTasmee.getState().toggleSaved(result.id)}
            style={styles.shrink}
            testID="tasmee-save"
          />
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('Main', { screen: 'Home' } as never)}
          style={styles.home}
          testID="tasmee-home"
        >
          <Icon name="home" size={20} color={colors.secondary} />
          <AppText variant="bodyMd" color={colors.secondary}>
            {t('tasmee.home')}
          </AppText>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, gap: spacing.md, paddingBottom: spacing.xl },
  shrink: { flex: 1, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  hero: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.sm, alignItems: 'center' },
  heroIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  heroPills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  heroPill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.full },
  tiles: { flexDirection: 'row', gap: spacing.md },
  tile: { flex: 1, borderRadius: radii.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.xs },
  noBorder: { borderColor: 'transparent' },
  tileIcon: { width: 44, height: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.md },
  trackRow: { flexDirection: 'row', gap: 3 },
  segment: { flex: 1, height: 12, borderRadius: radii.full },
  wordStat: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radii.md, padding: spacing.md },
  countBubble: { minWidth: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.full },
  home: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingVertical: spacing.md },
});
