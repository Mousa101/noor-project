import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../shared/ui/Pressable';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsPlaying, useProgress } from 'react-native-track-player';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import type { RootStackParamList } from '../../app/navigation/types';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import { clock } from '../audio/audioModel';
import { currentRecordingId, useAudio } from '../audio/audioStore';
import { playDrill, setDrillTimes, stopDrill, togglePlay } from '../audio/playerController';
import { reciter as findReciter } from '../audio/reciters';
import { splitBasmala, surah as findSurah, verseIdOf } from '../quran/quranData';
import { clampRange } from './tasmeeModel';
import { type RepeatUnit, repeatUnits } from './tasmeeRepeat';
import { num } from './tasmeeFormat';
import { CUSTOM_TIMES, REPEAT_CHOICES, type RepeatChoice, repeatTimes, useTasmee } from './tasmeeStore';

const RING = 56;
const R = 22;
const C = 2 * Math.PI * R;

/**
 * Screen 39, memorization by repetition (design/mobile/screens/39-tasmee-repetition-mode). The range comes from
 * 34/35 ("تغيير النطاق"); the ⌄ panel and the previous/next buttons move between the whole range and each of its
 * ayat, as in the design's script. The chosen reciter plays the ayah or range 3, 5, 10 or a custom number of
 * times (one pass after another, then a pause), and the counter shows the passes completed. "إخفاء للتسميع"
 * hides the text so the user recites it from memory. Nothing is recorded or judged (ADR-040). Not built: the
 * header's ⋮ menu; reciters have no photos (ADR-039), so an icon stands in. Interpretations in UI_MAPPING §5.5.
 */
export function TasmeeRepeatScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const params = useRoute<RouteProp<RootStackParamList, 'TasmeeRepeat'>>().params;
  const lastRepeat = useTasmee(s => s.lastRepeat);
  const choice = useTasmee(s => s.repeatChoice);
  const customTimes = useTasmee(s => s.customTimes);
  const times = repeatTimes({ repeatChoice: choice, customTimes });

  const surahNumber = params?.surah ?? lastRepeat?.surah ?? 1;
  const s = findSurah(surahNumber);
  const { from, to } = clampRange(surahNumber, params?.from ?? lastRepeat?.from ?? 1, params?.to ?? lastRepeat?.to ?? s.ayahCount);
  const units = repeatUnits(from, to);
  const [unitIndex, setUnitIndex] = useState(0);
  const unit: RepeatUnit = units[Math.min(unitIndex, units.length - 1)];
  const [panelOpen, setPanelOpen] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    useTasmee.getState().setLastRepeat({ surah: surahNumber, from, to });
    setUnitIndex(0);
  }, [surahNumber, from, to]);

  const recordingId = useAudio(st => currentRecordingId(st));
  const reciterName = useAudio(st => findReciter(st.reciterId)?.nameArabic ?? '');
  const drill = useAudio(st => st.drill);
  const nowPlaying = useAudio(st => st.nowPlaying);
  const { playing } = useIsPlaying();
  const { position, duration } = useProgress(500);
  const ours =
    drill !== null &&
    nowPlaying?.surah === surahNumber &&
    drill.from === verseIdOf(surahNumber, unit.from) &&
    drill.to === verseIdOf(surahNumber, unit.to);
  const passes = ours ? Math.min(drill.passes, times) : 0;
  const done = ours && drill.passes >= times;
  const isPlaying = ours && playing === true;

  const selectUnit = (index: number) => {
    if (ours) {
      stopDrill().catch(() => undefined);
    }
    setUnitIndex((index + units.length) % units.length);
    setPanelOpen(false);
  };
  const choose = (c: RepeatChoice) => {
    const store = useTasmee.getState();
    store.setRepeatChoice(c);
    if (ours) {
      setDrillTimes(repeatTimes(useTasmee.getState()));
    }
  };
  const stepCustom = (delta: number) => {
    const store = useTasmee.getState();
    store.setCustomTimes(store.customTimes + delta);
    if (ours) {
      setDrillTimes(repeatTimes(useTasmee.getState()));
    }
  };
  const play = () => {
    if (!recordingId) {
      navigation.navigate('Reciters');
      return;
    }
    if (ours && !done) {
      togglePlay(isPlaying).catch(() => undefined);
      return;
    }
    playDrill(recordingId, surahNumber, unit.from, unit.to, times).catch(() => undefined);
  };

  const single = unit.from === unit.to;
  const rangeText = single
    ? t('tasmee.repeatOne', { name: s.nameArabic, n: num(unit.from) })
    : t('tasmee.repeatRange', { name: s.nameArabic, from: num(unit.from), to: num(unit.to) });
  const ayat = Array.from({ length: unit.to - unit.from + 1 }, (_, i) => unit.from + i);
  const status = !recordingId ? t('tasmee.noRecording') : isPlaying ? t('tasmee.listening') : done ? t('tasmee.repeatDone') : t('tasmee.listenHint');

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="tasmee-repeat">
      <DetailHeader title={t('tasmee.modeRepeat')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, styles.between, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.border }]}>
          <View style={[styles.row, styles.shrink]}>
            <View style={[styles.circle, { backgroundColor: colors.secondaryContainer }]}>
              <Icon name="menu_book" size={20} color={colors.onSecondaryContainer} />
            </View>
            <View style={styles.shrink}>
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('tasmee.rangeLabel')}
              </AppText>
              <Pressable accessibilityRole="button" onPress={() => setPanelOpen(o => !o)} style={styles.row} testID="tasmee-repeat-range">
                <AppText variant="headlineSm" color={colors.primary} numberOfLines={1} style={styles.shrinkText}>
                  {rangeText}
                </AppText>
                <Icon name={panelOpen ? 'expand_less' : 'expand_more'} size={18} color={colors.secondary} />
              </Pressable>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('TasmeeRange', { purpose: 'repeat' })}
            style={[styles.pill, { backgroundColor: colors.surfaceContainer }]}
            testID="tasmee-repeat-change"
          >
            <AppText variant="labelMd" color={colors.onSurface}>
              {t('tasmee.changeRange')}
            </AppText>
          </Pressable>
        </View>

        {panelOpen && units.length > 1 && (
          <View style={[styles.panel, { backgroundColor: colors.surfaceContainer }]} testID="tasmee-repeat-panel">
            <View style={styles.between}>
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('tasmee.pickMode')}
              </AppText>
              <View style={[styles.segment, { backgroundColor: colors.surfaceContainerLowest }]}>
                {[
                  { key: 'single', label: t('tasmee.modeSingle'), on: single, index: 1 },
                  { key: 'multi', label: t('tasmee.modeMulti'), on: !single, index: 0 },
                ].map(m => (
                  <Pressable
                    key={m.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: m.on }}
                    onPress={() => selectUnit(m.index)}
                    style={[styles.segmentItem, m.on && { backgroundColor: colors.primary }]}
                    testID={`tasmee-repeat-mode-${m.key}`}
                  >
                    <AppText variant="labelMd" color={m.on ? colors.onPrimary : colors.onSurfaceVariant}>
                      {m.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={styles.presets}>
              <Pressable accessibilityRole="button" onPress={() => selectUnit(0)} style={[styles.preset, { backgroundColor: colors.surfaceContainerLowest }]} testID="tasmee-repeat-preset-range">
                <AppText variant="bodyMd" color={colors.primary}>
                  {t('tasmee.badgeRange', { from: num(from), to: num(to) })}
                </AppText>
                <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                  {t('tasmee.presetRangeBody')}
                </AppText>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => selectUnit(1)} style={[styles.preset, { backgroundColor: colors.surfaceContainerLowest }]} testID="tasmee-repeat-preset-one">
                <AppText variant="bodyMd" color={colors.primary}>
                  {t('tasmee.presetOne', { n: num(from) })}
                </AppText>
                <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                  {t('tasmee.presetOneBody')}
                </AppText>
              </Pressable>
            </View>
          </View>
        )}

        <View style={[styles.card, styles.ayahCard, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.border }]}>
          <View style={styles.between}>
            <View style={[styles.badge, { backgroundColor: colors.tertiaryFixed }]}>
              <Icon name="auto_awesome" size={16} color={colors.tertiary} filled />
              <AppText variant="labelMd" color={colors.tertiary} testID="tasmee-repeat-badge">
                {single ? t('tasmee.badgeOne', { n: num(unit.from) }) : t('tasmee.badgeRange', { from: num(unit.from), to: num(unit.to) })}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setHidden(h => !h)}
              style={[styles.pill, styles.row, { backgroundColor: colors.surfaceContainer }]}
              testID="tasmee-repeat-hide"
            >
              <Icon name={hidden ? 'visibility' : 'visibility_off'} size={18} color={colors.onSurface} />
              <AppText variant="labelMd" color={colors.onSurface}>
                {hidden ? t('tasmee.showAyah') : t('tasmee.hideForRecite')}
              </AppText>
            </Pressable>
          </View>
          <View style={[styles.textBox, { backgroundColor: colors.surfaceContainerLow }]}>
            {hidden ? (
              <View style={styles.hiddenBox} testID="tasmee-repeat-hidden">
                <Icon name="psychology" size={32} color={colors.secondary} />
                <AppText variant="headlineSm" color={colors.primary}>
                  {t('tasmee.hiddenTitle')}
                </AppText>
                <AppText variant="bodyMd" color={colors.onSurfaceVariant} style={styles.center}>
                  {t('tasmee.hiddenBody')}
                </AppText>
              </View>
            ) : (
              <AppText variant="quranDisplayMobile" color={colors.primary} style={styles.ayahText} testID="tasmee-repeat-text">
                {ayat.map(a => (
                  <React.Fragment key={a}>
                    {splitBasmala(verseIdOf(surahNumber, a)).rest}
                    <AppText variant="quranDisplayMobile" color={colors.tertiaryFixedDim}>{` ۝${num(a)} `}</AppText>
                  </React.Fragment>
                ))}
              </AppText>
            )}
          </View>
          {units.length > 1 && (
            <View style={styles.between}>
              <Pressable accessibilityRole="button" onPress={() => selectUnit(unitIndex - 1)} style={[styles.navButton, { backgroundColor: colors.surfaceContainer }]} testID="tasmee-repeat-prev">
                <Icon name="arrow_forward" size={20} color={colors.onSurface} />
                <AppText variant="bodyMd" color={colors.onSurface}>
                  {t('tasmee.prevAyah')}
                </AppText>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => selectUnit(unitIndex + 1)} style={[styles.navButton, { backgroundColor: colors.surfaceContainer }]} testID="tasmee-repeat-next">
                <AppText variant="bodyMd" color={colors.onSurface}>
                  {t('tasmee.nextAyah')}
                </AppText>
                <Icon name="arrow_back" size={20} color={colors.onSurface} />
              </Pressable>
            </View>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.border }]}>
          <View style={styles.between}>
            <View style={styles.shrink}>
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('tasmee.counterLabel')}
              </AppText>
              <AppText variant="headlineLg" color={colors.primary} testID="tasmee-repeat-counter">
                {t('tasmee.counter', { n: num(passes), total: num(times) })}
              </AppText>
            </View>
            <View style={styles.ring}>
              <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
                <Circle cx={RING / 2} cy={RING / 2} r={R} stroke={colors.surfaceContainerHigh} strokeWidth={4} fill="none" />
                <Circle
                  cx={RING / 2}
                  cy={RING / 2}
                  r={R}
                  stroke={colors.gold}
                  strokeWidth={4}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={`${C} ${C}`}
                  strokeDashoffset={C * (1 - passes / times)}
                  transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
                />
              </Svg>
              <AppText variant="labelMd" color={colors.primary}>
                {t('tasmee.counterShort', { n: num(passes), total: num(times) })}
              </AppText>
            </View>
          </View>
          <View style={styles.choices}>
            {REPEAT_CHOICES.map(c => {
              const on = c === choice;
              return (
                <Pressable
                  key={c}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => choose(c)}
                  style={[styles.choice, { backgroundColor: on ? colors.primary : colors.surfaceContainer }]}
                  testID={`tasmee-repeat-times-${c}`}
                >
                  <AppText variant="bodyMd" color={on ? colors.onPrimary : colors.onSurface}>
                    {c === 'custom' ? t('tasmee.custom') : num(c)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {choice === 'custom' && (
            <View style={styles.between} testID="tasmee-repeat-custom">
              <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                {t('tasmee.customLabel')}
              </AppText>
              <View style={styles.row}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tasmee.decrease')}
                  disabled={customTimes <= CUSTOM_TIMES.min}
                  onPress={() => stepCustom(-1)}
                  style={[styles.round, { backgroundColor: colors.surfaceContainer }]}
                  testID="tasmee-custom-minus"
                >
                  <Icon name="remove" size={20} color={colors.primary} />
                </Pressable>
                <AppText variant="headlineSm" color={colors.primary} style={styles.stepValue} testID="tasmee-custom-value">
                  {num(customTimes)}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tasmee.increase')}
                  disabled={customTimes >= CUSTOM_TIMES.max}
                  onPress={() => stepCustom(1)}
                  style={[styles.round, { backgroundColor: colors.surfaceContainer }]}
                  testID="tasmee-custom-plus"
                >
                  <Icon name="add" size={20} color={colors.primary} />
                </Pressable>
              </View>
            </View>
          )}
        </View>

        <View style={[styles.player, { backgroundColor: colors.primaryContainer }]}>
          <View style={styles.row}>
            <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
              <Icon name="record_voice_over" size={26} color={colors.tertiaryFixed} />
            </View>
            <View style={styles.shrink}>
              <AppText variant="labelMd" color={colors.onPrimaryContainer}>
                {t('tasmee.reciterLabel')}
              </AppText>
              <AppText variant="headlineSm" color={colors.onPrimary} numberOfLines={1} testID="tasmee-repeat-reciter">
                {reciterName}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isPlaying ? t('tasmee.pauseListening') : t('tasmee.listenHint')}
              onPress={play}
              style={[styles.playButton, { backgroundColor: colors.tertiaryFixed }]}
              testID="tasmee-repeat-play"
            >
              <Icon name={isPlaying ? 'pause' : 'play_arrow'} size={30} color={colors.tertiary} filled />
            </Pressable>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${ours && duration > 0 ? Math.min(1, position / duration) * 100 : 0}%`, backgroundColor: colors.tertiaryFixed }]} />
          </View>
          <View style={styles.between}>
            <AppText variant="labelNumeric" color={colors.onPrimaryContainer}>
              {clock(ours ? position : 0)}
            </AppText>
            <AppText variant="labelMd" color={colors.tertiaryFixed} testID="tasmee-repeat-status">
              {status}
            </AppText>
            <AppText variant="labelNumeric" color={colors.onPrimaryContainer}>
              {clock(ours ? duration : 0)}
            </AppText>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, gap: spacing.md, paddingBottom: spacing.xl },
  shrink: { flex: 1, flexShrink: 1 },
  shrinkText: { flexShrink: 1 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  card: { borderRadius: radii.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.md },
  circle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  pill: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2, borderRadius: radii.full },
  panel: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.sm },
  segment: { flexDirection: 'row', borderRadius: radii.full, padding: 3, gap: 2 },
  segmentItem: { paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radii.full },
  presets: { flexDirection: 'row', gap: spacing.sm },
  preset: { flex: 1, borderRadius: radii.md, padding: spacing.sm, gap: 2 },
  ayahCard: { padding: spacing.lg },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radii.full },
  textBox: { borderRadius: radii.md, padding: spacing.md, minHeight: 160, justifyContent: 'center' },
  ayahText: { textAlign: 'center', writingDirection: 'rtl' },
  hiddenBox: { alignItems: 'center', gap: spacing.xs },
  navButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, borderRadius: radii.full },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  choices: { flexDirection: 'row', gap: spacing.sm },
  choice: { flex: 1, height: 48, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 40, textAlign: 'center' },
  player: { borderRadius: radii.xl, padding: spacing.md, gap: spacing.sm },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  playButton: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: radii.full, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.2)' },
  fill: { height: '100%', borderRadius: radii.full },
});
