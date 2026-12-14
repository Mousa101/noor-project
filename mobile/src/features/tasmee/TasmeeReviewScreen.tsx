import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { type RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsPlaying } from 'react-native-track-player';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import type { RootStackParamList } from '../../app/navigation/types';
import { AppText } from '../../shared/ui/AppText';
import { Button } from '../../shared/ui/Button';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import { Pressable } from '../../shared/ui/Pressable';
import { currentRecordingId, useAudio } from '../audio/audioStore';
import { playDrill, stopDrill } from '../audio/playerController';
import { DEFAULT_RECITER, RECITERS, isAvailable } from '../audio/reciters';
import { arabicDigits } from '../home/homeModel';
import { splitBasmala, surah as findSurah, verseIdOf } from '../quran/quranData';
import { clock, revealedWordsOf } from './tasmeeModel';
import { num, revealedLabel } from './tasmeeFormat';
import { useTasmee } from './tasmeeStore';
import { type SelfReviewError, useSelfReview } from './review/useSelfReview';

const ERROR_KEYS: Record<SelfReviewError, string> = {
  permission: 'tasmee.recordErrorPermission',
  unavailable: 'tasmee.recordErrorUnavailable',
  empty: 'tasmee.recordErrorEmpty',
  missing: 'tasmee.recordErrorMissing',
};

/** The design's still sound bars beside "إعادة تشغيل تسجيلك". */
const BARS = [12, 20, 16, 24, 12];

/**
 * Screen 37, going over one ayah (design/mobile/screens/37-tasmee-mistake-review): the verified text, the words the
 * user revealed in the session, their own recording, a reciter, and the button that records the ayah again. The user
 * compares by ear; nothing is judged (ADR-040), so the design's "ما تم تلاوته" word, its tip and the "تصحيح لطيف" and
 * "كلمة غير مطابقة" marks stay out. Recordings never leave the phone (ADR-046). Interpretations in UI_MAPPING §5.5.
 */
export function TasmeeReviewScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { surah, ayah, resultId } = useRoute<RouteProp<RootStackParamList, 'TasmeeReview'>>().params;
  const verseId = verseIdOf(surah, ayah);
  const result = useTasmee(s => s.results.find(r => r.id === resultId));
  const revealedCount = result?.revealedPerAyah[result.ayahs.indexOf(ayah)] ?? 0;
  const revealedWords = result ? revealedWordsOf(result, ayah) : [];

  const own = useSelfReview(verseId);
  const recording = own.state === 'recording';
  const playingOwn = own.state === 'playing';
  const ownDisabled = !own.recording || recording;

  // The design offers two reciters: here the one the user chose on 07, and al-Husary.
  const chosenId = useAudio(s => s.reciterId);
  const recordingByReciter = useAudio(s => s.recordingByReciter);
  const reciters = [chosenId, DEFAULT_RECITER]
    .filter((id, i, ids) => ids.indexOf(id) === i)
    .flatMap(id => RECITERS.filter(r => r.id === id && isAvailable(r)));
  const [pickedId, setPickedId] = useState<string | null>(null);
  const reciter = reciters.find(r => r.id === pickedId) ?? reciters[0];

  const drill = useAudio(s => s.drill);
  const { playing } = useIsPlaying();
  const reciting = playing === true && drill !== null && drill.from === verseId && drill.to === verseId && drill.passes < drill.times;

  useFocusEffect(
    useCallback(
      () => () => {
        stopDrill().catch(() => undefined);
      },
      [],
    ),
  );

  const toggleReciter = () => {
    if (reciting) {
      stopDrill().catch(() => undefined);
      return;
    }
    own.stop();
    const recitation = currentRecordingId({ reciterId: reciter.id, recordingByReciter });
    if (recitation) {
      playDrill(recitation, surah, ayah, ayah, 1).catch(() => undefined);
    }
  };
  const pickReciter = (id: string) => {
    if (id !== reciter.id) {
      stopDrill().catch(() => undefined);
      setPickedId(id);
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="tasmee-review">
      <DetailHeader title={t('tasmee.title')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.context, { backgroundColor: colors.surfaceContainerLow }]}>
          <View style={[styles.contextIcon, { backgroundColor: colors.secondaryContainer }]}>
            <Icon name="menu_book" size={20} color={colors.onSecondaryContainer} />
          </View>
          <View style={styles.shrink}>
            <AppText variant="headlineSm" color={colors.primary} numberOfLines={1}>
              {t('tasmee.repeatOne', { name: findSurah(surah).nameArabic, n: num(ayah) })}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('tasmee.reviewSubtitle')}
            </AppText>
          </View>
        </View>

        <View style={[styles.ayahCard, { backgroundColor: colors.surfaceContainerLowest }]}>
          <View style={[styles.goldLine, { backgroundColor: colors.tertiaryFixedDim }]} />
          <View style={styles.between}>
            <View style={[styles.pill, { backgroundColor: colors.surfaceContainer }]}>
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('tasmee.correctText')}
              </AppText>
            </View>
            <View style={[styles.pill, { backgroundColor: colors.tertiaryFixed }]}>
              <AppText variant="labelMd" color={colors.tertiary}>
                {`${num(surah)} : ${num(ayah)}`}
              </AppText>
            </View>
          </View>
          <AppText variant="quranDisplayMobile" color={colors.onSurface} align="center" testID="tasmee-review-text">
            {splitBasmala(verseId).rest}
            <AppText variant="quranDisplayMobile" color={colors.tertiaryContainer}>
              {` ﴿${num(ayah)}﴾`}
            </AppText>
          </AppText>
        </View>

        {revealedCount > 0 && (
          <View style={[styles.card, { backgroundColor: colors.surfaceContainerLow }]} testID="tasmee-review-note">
            <View style={styles.between}>
              <View style={[styles.row, styles.shrink]}>
                <Icon name="fact_check" size={20} color={colors.primary} />
                <AppText variant="headlineSm" color={colors.onSurface} style={styles.shrink}>
                  {t('tasmee.noteTitle')}
                </AppText>
              </View>
              <View style={[styles.pill, { backgroundColor: colors.tertiaryFixed }]}>
                <AppText variant="labelMd" color={colors.tertiary}>
                  {revealedLabel(t, revealedCount)}
                </AppText>
              </View>
            </View>
            {revealedWords.length > 0 && (
              <View style={[styles.words, { backgroundColor: colors.secondaryContainer }]}>
                <AppText variant="labelMd" color={colors.onSecondaryContainer} align="center">
                  {t('tasmee.noteBody')}
                </AppText>
                <AppText variant="quranDisplayMobile" color={colors.onSecondaryContainer} align="center" testID="tasmee-review-words">
                  {revealedWords.join(' ')}
                </AppText>
              </View>
            )}
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: ownDisabled }}
          disabled={ownDisabled}
          onPress={own.togglePlayback}
          style={[styles.audioCard, styles.between, { backgroundColor: colors.surfaceContainerLowest }]}
          testID="tasmee-review-own"
        >
          <View style={[styles.row, styles.shrink, ownDisabled && styles.dimmed]}>
            <View style={[styles.audioIcon, { backgroundColor: playingOwn ? colors.primary : colors.surfaceContainer }]}>
              <Icon name={playingOwn ? 'pause' : 'play_arrow'} size={24} color={playingOwn ? colors.onPrimary : colors.primary} />
            </View>
            <View style={styles.shrink}>
              <AppText variant="bodyLg" color={colors.onSurface}>
                {t('tasmee.ownRecording')}
              </AppText>
              <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="tasmee-review-own-status">
                {playingOwn
                  ? t('tasmee.ownPlaying')
                  : own.recording
                    ? t('tasmee.ownDuration', { time: arabicDigits(clock(own.recording.durationMs)) })
                    : t('tasmee.ownNone')}
              </AppText>
            </View>
          </View>
          <View style={styles.bars}>
            {BARS.map((height, i) => (
              <View key={i} style={[styles.bar, { height, backgroundColor: playingOwn ? colors.primary : colors.outlineVariant }]} />
            ))}
          </View>
        </Pressable>

        <View style={[styles.audioCard, { backgroundColor: colors.surfaceContainerLowest }]}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('tasmee.certifiedReciter')}
          </AppText>
          {reciters.length > 1 && (
            <View style={[styles.reciters, { backgroundColor: colors.surfaceContainer }]}>
              {reciters.map(r => {
                const on = r.id === reciter.id;
                return (
                  <Pressable
                    key={r.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => pickReciter(r.id)}
                    style={[styles.reciterChip, on && { backgroundColor: colors.primary }]}
                    testID={`tasmee-review-reciter-${r.id}`}
                  >
                    <AppText variant="labelMd" color={on ? colors.onPrimary : colors.onSurfaceVariant} align="center">
                      {r.nameArabic}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: recording }}
            disabled={recording}
            onPress={toggleReciter}
            style={[styles.row, styles.reciterPlay, { backgroundColor: colors.secondaryContainer }, recording && styles.dimmed]}
            testID="tasmee-review-listen"
          >
            <View style={[styles.audioIcon, { backgroundColor: colors.primary }]}>
              <Icon name={reciting ? 'pause' : 'volume_up'} size={24} color={colors.onPrimary} />
            </View>
            <View style={styles.shrink}>
              <AppText variant="bodyLg" color={colors.onSecondaryContainer}>
                {t('tasmee.listenAyah', { name: reciter.nameArabic })}
              </AppText>
              <AppText variant="labelMd" color={colors.onSecondaryContainer} testID="tasmee-review-listen-status">
                {reciting ? t('tasmee.recitingBy', { name: reciter.nameArabic }) : t('tasmee.listenHint')}
              </AppText>
            </View>
          </Pressable>
        </View>

        <Button
          label={recording ? t('tasmee.recordStop') : t('tasmee.rerecite')}
          icon={recording ? 'stop_circle' : 'mic'}
          backgroundColor={recording ? colors.tertiaryContainer : undefined}
          loading={own.state === 'starting'}
          onPress={own.toggleRecording}
          testID="tasmee-review-record"
        />
        <AppText variant="labelMd" color={own.error ? colors.error : colors.onSurfaceVariant} align="center" testID="tasmee-review-foot">
          {own.error ? t(ERROR_KEYS[own.error]) : t('tasmee.recordPrivacy')}
        </AppText>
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
  dimmed: { opacity: 0.5 },
  context: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  contextIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  ayahCard: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.md, overflow: 'hidden', elevation: 2 },
  goldLine: { position: 'absolute', top: 0, start: 0, end: 0, height: 4 },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radii.full },
  card: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.md },
  words: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.xs },
  audioCard: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.sm, elevation: 1 },
  audioIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bar: { width: 4, borderRadius: radii.full },
  reciters: { flexDirection: 'row', borderRadius: radii.full, padding: 2, gap: 2 },
  reciterChip: { flex: 1, minHeight: 36, justifyContent: 'center', borderRadius: radii.full, paddingHorizontal: spacing.sm },
  reciterPlay: { borderRadius: radii.lg, padding: spacing.sm },
});
