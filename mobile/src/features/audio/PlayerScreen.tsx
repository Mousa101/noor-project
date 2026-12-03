import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useActiveTrack, useIsPlaying, useProgress } from 'react-native-track-player';
import { useTranslation } from 'react-i18next';
import { fonts, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { arabicDigits } from '../home/homeModel';
import { juzOf, pageOf, surah, verseIdOf, verseKey, verseText } from '../quran/quranData';
import { RATE_STEPS, REPEAT_STEPS, SLEEP_STEPS, clock, nextStep, normalizeRange } from './audioModel';
import { useAudio } from './audioStore';
import { playSurah, seekBy, setRange, setRate, setSleep, togglePlay } from './playerController';
import { recording as findRecording } from './reciters';

const num = (n: number) => arabicDigits(String(n));
const TOAST_MS = 2200;

/**
 * Screen 08, the audio player (design/mobile/screens/08-audio-player): the surah disc, reciter and recording,
 * the current ayah (one track per ayah, so the text follows the recitation), progress of the ayah, previous/next
 * surah, ±10 s, play/pause, and "ميزات الحفظ والتدبّر": repeat ayah, repeat a range (sheet), speed and sleep
 * timer; "فتح في المصحف" and "تفسير الآية" at the current ayah. Background and lock-screen playback come from
 * react-native-track-player's media session (ADR-039). Hidden (UI_MAPPING §5.5): the offline-download badge and
 * the tafsir line under the ayah (Tafsir has its own screen).
 */
export function PlayerScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const track = useActiveTrack();
  const { playing, bufferingDuringPlay } = useIsPlaying();
  const { position, duration } = useProgress(500);
  const nowPlaying = useAudio(s => s.nowPlaying);
  const repeatAyah = useAudio(s => s.repeatAyah);
  const setRepeatAyah = useAudio(s => s.setRepeatAyah);
  const rate = useAudio(s => s.rate);
  const sleep = useAudio(s => s.sleep);
  const range = useAudio(s => s.range);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
    },
    [],
  );

  const verseId = track?.id ? Number(track.id) : null;
  if (!nowPlaying || !verseId) {
    return (
      <SafeAreaView style={[styles.root, styles.centered, { backgroundColor: colors.surface }]} testID="player-empty">
        <Icon name="headphones" size={40} color={colors.outlineVariant} />
        <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
          {t('audio.nothingPlaying')}
        </AppText>
        <Pressable accessibilityRole="button" onPress={() => navigation.goBack()} style={[styles.pillButton, { backgroundColor: colors.primary }]}>
          <AppText variant="bodyMd" color={colors.onPrimary}>
            {t('audio.close')}
          </AppText>
        </Pressable>
      </SafeAreaView>
    );
  }

  const key = verseKey(verseId);
  const s = surah(nowPlaying.surah);
  const found = findRecording(nowPlaying.recordingId);
  const style = found ? t(`audio.style${found.recording.style}`) : '';
  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  };
  const changeSurah = (delta: number) => {
    const next = nowPlaying.surah + delta;
    if (next >= 1 && next <= 114) {
      playSurah(nowPlaying.recordingId, next).catch(() => showToast(t('audio.error')));
    }
  };
  const repeatLabel =
    repeatAyah === 'infinite' ? t('audio.repeatInfinite') : repeatAyah === 1 ? t('audio.repeatOnce') : t('audio.repeatTimes', { n: num(repeatAyah) });
  const sleepLabel = sleep === null ? t('audio.sleepOff') : sleep === 'surah' ? t('audio.sleepSurah') : t('audio.sleepMinutes', { n: num(sleep) });
  const progress = duration > 0 ? Math.min(1, position / duration) : 0;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="player-screen">
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('audio.close')} onPress={() => navigation.goBack()} style={[styles.round, { backgroundColor: colors.surfaceContainer }]} testID="player-close">
          <Icon name="keyboard_arrow_down" size={24} color={colors.primary} />
        </Pressable>
        <View style={styles.center}>
          <AppText variant="labelMd" color={colors.secondary}>
            {t('audio.nowListening')}
          </AppText>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('audio.nowTitle')}
          </AppText>
        </View>
        <View style={styles.round} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.disc, { backgroundColor: colors.primary, borderColor: colors.primaryContainer }]}>
          <View style={styles.discChip}>
            <AppText variant="labelMd" color={colors.tertiaryFixed}>
              {t('audio.surahNumber', { n: num(s.number) })}
            </AppText>
          </View>
          <AppText variant="headlineXl" color={colors.onPrimary} style={styles.discName} testID="player-surah">
            {t('quran.surahName', { name: s.nameArabic })}
          </AppText>
          <AppText variant="labelMd" color={colors.secondaryContainer}>
            {t('audio.surahMeta', {
              type: s.revelationType === 'Makki' ? t('quran.makki') : t('quran.madani'),
              ayat: t(`quran.ayah${s.ayahCount === 1 ? 'One' : s.ayahCount === 2 ? 'Two' : s.ayahCount % 100 >= 3 && s.ayahCount % 100 <= 10 ? 'Few' : 'Many'}`, { n: num(s.ayahCount) }),
              juz: num(juzOf(verseIdOf(s.number, 1))),
            })}
          </AppText>
        </View>

        <View style={styles.center}>
          <AppText variant="headlineSm" color={colors.primary} testID="player-reciter">
            {found?.reciter.nameArabic}
          </AppText>
          <View style={[styles.styleChip, { backgroundColor: colors.surfaceContainer }]}>
            <Icon name="verified" size={14} color={colors.secondary} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('audio.styleLine', { style })}
            </AppText>
          </View>
        </View>

        <View style={[styles.ayahCard, { backgroundColor: colors.surfaceContainerLow, borderEndColor: colors.tertiaryFixedDim }]}>
          <View style={styles.between}>
            <AppText variant="labelMd" color={colors.secondary} testID="player-ayah">
              {t('audio.currentAyah', { n: num(key.ayah) })}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('MushafReader', { page: pageOf(verseId), verseId })}
              style={styles.row}
              testID="player-follow"
            >
              <Icon name="auto_stories" size={16} color={colors.onSurfaceVariant} />
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('audio.follow')}
              </AppText>
            </Pressable>
          </View>
          <AppText variant="quranDisplayMobile" color={colors.primary} style={styles.ayahText} testID="player-ayah-text">
            {verseText(verseId)}
            <AppText variant="quranDisplayMobile" color={colors.tertiaryFixedDim}>{` ۝${num(key.ayah)}`}</AppText>
          </AppText>
        </View>

        <View style={styles.gapXs}>
          <View style={[styles.track, { backgroundColor: colors.surfaceContainerHigh }]}>
            <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: colors.secondary }]} />
          </View>
          <View style={styles.between}>
            <AppText variant="labelNumeric" color={colors.onSurfaceVariant}>
              {`-${clock(duration - position)}`}
            </AppText>
            <AppText variant="labelMd" color={colors.secondary}>
              {found ? t('audio.bitrate', { n: num(found.recording.bitrateKbps) }) : ''}
            </AppText>
            <AppText variant="labelNumeric" color={colors.onSurfaceVariant}>
              {clock(position)}
            </AppText>
          </View>
        </View>

        <View style={styles.controls}>
          <Control icon="skip_previous" label={t('audio.previousSurah')} onPress={() => changeSurah(-1)} testID="player-prev-surah" />
          <Control icon="replay_10" label={t('audio.back10')} onPress={() => seekBy(-10)} testID="player-back10" />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? t('audio.pause') : t('audio.play')}
            onPress={() => togglePlay(Boolean(playing))}
            style={[styles.playButton, { backgroundColor: colors.primary }]}
            testID="player-toggle"
          >
            <Icon name={playing || bufferingDuringPlay ? 'pause' : 'play_arrow'} size={40} color={colors.onPrimary} />
          </Pressable>
          <Control icon="forward_10" label={t('audio.forward10')} onPress={() => seekBy(10)} testID="player-forward10" />
          <Control icon="skip_next" label={t('audio.nextSurah')} onPress={() => changeSurah(1)} testID="player-next-surah" />
        </View>

        <View style={[styles.features, { backgroundColor: colors.surfaceContainerLow }]}>
          <View style={styles.between}>
            <View style={styles.row}>
              <Icon name="psychology_alt" size={20} color={colors.secondary} />
              <AppText variant="bodyLg" color={colors.primary}>
                {t('audio.features')}
              </AppText>
            </View>
            {range && (
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('audio.featuresRange', { from: num(verseKey(range.from).ayah), to: num(verseKey(range.to).ayah) })}
              </AppText>
            )}
          </View>
          <View style={styles.featureGrid}>
            <Feature icon="repeat_one" label={t('audio.repeatAyah')} value={repeatLabel} onPress={() => setRepeatAyah(nextStep(REPEAT_STEPS, repeatAyah))} testID="player-repeat" />
            <Feature
              icon="sync"
              label={t('audio.repeatRange')}
              value={range ? `${num(verseKey(range.from).ayah)} - ${num(verseKey(range.to).ayah)}` : t('audio.rangeOff')}
              onPress={() => setRangeOpen(true)}
              testID="player-range"
            />
            <Feature icon="speed" label={t('audio.speed')} value={`${rate}x`} onPress={() => setRate(nextStep(RATE_STEPS, rate as (typeof RATE_STEPS)[number]))} testID="player-speed" />
            <Feature
              icon="bedtime"
              label={t('audio.sleep')}
              value={sleepLabel}
              onPress={() => {
                const next = nextStep(SLEEP_STEPS, sleep);
                setSleep(next);
                showToast(next === null ? t('audio.sleepCleared') : next === 'surah' ? t('audio.sleepSurahSet') : t('audio.sleepSet'));
              }}
              testID="player-sleep"
            />
          </View>
          <View style={styles.row}>
            <Icon name="screen_lock_portrait" size={18} color={colors.onSurfaceVariant} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('audio.background')}
            </AppText>
          </View>
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('MushafReader', { page: pageOf(verseId), verseId })}
          style={[styles.bottomButton, { backgroundColor: colors.surfaceContainer }]}
          testID="player-mushaf"
        >
          <Icon name="menu_book" size={18} color={colors.primary} />
          <AppText variant="bodyMd" color={colors.primary}>
            {t('audio.openMushaf')}
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('Tafsir', { verseId })}
          style={[styles.bottomButton, { backgroundColor: colors.primary }]}
          testID="player-tafsir"
        >
          <Icon name="format_quote" size={18} color={colors.onPrimary} />
          <AppText variant="bodyMd" color={colors.onPrimary}>
            {t('audio.openTafsir')}
          </AppText>
        </Pressable>
      </View>

      <RangeSheet
        visible={rangeOpen}
        surahNumber={s.number}
        currentAyah={key.ayah}
        onClose={() => setRangeOpen(false)}
        onApply={(from, to) => {
          const first = verseIdOf(s.number, 1);
          const last = verseIdOf(s.number, s.ayahCount);
          setRange(from === null || to === null ? null : normalizeRange(verseIdOf(s.number, from), verseIdOf(s.number, to), first, last));
          setRangeOpen(false);
        }}
      />

      {toast && (
        <View style={[styles.toast, { backgroundColor: colors.primary }]} testID="player-toast">
          <Icon name="check_circle" size={18} color={colors.tertiaryFixed} />
          <AppText variant="bodyMd" color={colors.onPrimary}>
            {toast}
          </AppText>
        </View>
      )}
    </SafeAreaView>
  );
}

function Control({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.control, { backgroundColor: colors.surfaceContainer }]} testID={testID}>
      <Icon name={icon} size={26} color={colors.primary} />
    </Pressable>
  );
}

function Feature({ icon, label, value, onPress, testID }: { icon: IconName; label: string; value: string; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.feature, { backgroundColor: colors.surfaceContainerLowest }]} testID={testID}>
      <Icon name={icon} size={22} color={colors.primary} />
      <AppText variant="labelMd" color={colors.primary}>
        {label}
      </AppText>
      <AppText variant="labelMd" color={colors.tertiaryFixedDim} testID={`${testID}-value`}>
        {value}
      </AppText>
    </Pressable>
  );
}

/** "تكرار مقطع": choose the first and last ayah of the loop within the playing surah. */
function RangeSheet({
  visible,
  surahNumber,
  currentAyah,
  onClose,
  onApply,
}: {
  visible: boolean;
  surahNumber: number;
  currentAyah: number;
  onClose: () => void;
  onApply: (from: number | null, to: number | null) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const count = surah(surahNumber).ayahCount;
  const [from, setFrom] = useState(currentAyah);
  const [to, setTo] = useState(Math.min(count, currentAyah + 9));
  useEffect(() => {
    if (visible) {
      setFrom(currentAyah);
      setTo(Math.min(count, currentAyah + 9));
    }
  }, [visible, currentAyah, count]);
  const stepper = (label: string, value: number, set: (v: number) => void, id: string) => (
    <View style={styles.between}>
      <AppText variant="bodyMd" color={colors.primary}>
        {label}
      </AppText>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" onPress={() => set(Math.max(1, value - 1))} style={[styles.round, { backgroundColor: colors.surfaceContainer }]} testID={`${id}-minus`}>
          <Icon name="remove" size={20} color={colors.primary} />
        </Pressable>
        <AppText variant="headlineSm" color={colors.primary} style={styles.stepValue} testID={`${id}-value`}>
          {num(value)}
        </AppText>
        <Pressable accessibilityRole="button" onPress={() => set(Math.min(count, value + 1))} style={[styles.round, { backgroundColor: colors.surfaceContainer }]} testID={`${id}-plus`}>
          <Icon name="add" size={20} color={colors.primary} />
        </Pressable>
      </View>
    </View>
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t('audio.close')} />
      <View style={[styles.sheet, { backgroundColor: colors.surface }]} testID="range-sheet">
        <AppText variant="headlineSm" color={colors.primary}>
          {t('audio.rangeTitle')}
        </AppText>
        {stepper(t('audio.rangeFrom'), from, setFrom, 'range-from')}
        {stepper(t('audio.rangeTo'), to, setTo, 'range-to')}
        <View style={styles.row}>
          <Pressable accessibilityRole="button" onPress={() => onApply(null, null)} style={[styles.bottomButton, { backgroundColor: colors.surfaceContainer }]} testID="range-clear">
            <AppText variant="bodyMd" color={colors.primary}>
              {t('audio.rangeClear')}
            </AppText>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => onApply(from, to)} style={[styles.bottomButton, { backgroundColor: colors.primary }]} testID="range-apply">
            <AppText variant="bodyMd" color={colors.onPrimary}>
              {t('audio.rangeApply')}
            </AppText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  header: { height: 64, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', gap: spacing.xs },
  content: { padding: spacing.margin, gap: spacing.lg, paddingBottom: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  gapXs: { gap: spacing.xs },
  disc: { alignSelf: 'center', width: 260, height: 260, borderRadius: 130, borderWidth: 12, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  discChip: { backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: radii.full, paddingHorizontal: spacing.sm + 2, paddingVertical: 2 },
  discName: { fontFamily: fonts.sacred, lineHeight: 60 },
  styleChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radii.full, paddingHorizontal: spacing.sm + 2, paddingVertical: 4 },
  ayahCard: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.sm, borderEndWidth: 4 },
  ayahText: { textAlign: 'justify', writingDirection: 'rtl' },
  track: { height: 6, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  control: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  playButton: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  features: { borderRadius: radii.xl, padding: spacing.md, gap: spacing.md },
  featureGrid: { flexDirection: 'row', gap: spacing.sm },
  feature: { flex: 1, alignItems: 'center', gap: 4, borderRadius: radii.lg, paddingVertical: spacing.md },
  bottomBar: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  bottomButton: { flex: 1, height: 52, borderRadius: radii.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  pillButton: { borderRadius: radii.full, paddingHorizontal: spacing.lg, height: 44, justifyContent: 'center' },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: spacing.margin, gap: spacing.md },
  stepValue: { minWidth: 48, textAlign: 'center' },
  toast: { position: 'absolute', bottom: 88, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.full, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2 },
});
