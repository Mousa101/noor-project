import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, ScrollView, StyleSheet, Vibration, View } from 'react-native';
import { Pressable } from '../../shared/ui/Pressable';
import { StackActions, useFocusEffect, useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import { Toggle } from '../../shared/ui/Toggle';
import { surah as findSurah, verseIdOf } from '../quran/quranData';
import { type ActiveSession, cueCount, visibleWords, wordsOf } from './tasmeeModel';
import { num } from './tasmeeFormat';
import { useTasmee } from './tasmeeStore';
import { opensWithLetters } from './recitationMatch';
import { askingPermission } from './voice/recognizer';
import { useVoiceReveal, voiceErrorKey } from './voice/useVoiceReveal';
import { VoiceSetupSheet } from './voice/VoiceSetupSheet';

const NO_WORDS: readonly string[] = [];

/** Completed ayahs kept on screen above the current one ("الآيات ١ – ٣" in the design). */
const WINDOW_BEFORE = 2;

/**
 * Screen 36, the session in progress (design/mobile/screens/36-tasmee-live-session) (ADR-040): the user recites
 * the current ayah from memory and touches the hidden position to reveal the next word when needed (shown in the
 * design's "كلمة ناقصة" style). Without the recitation model the centre button means "recited" and moves on.
 * With it (voice reveal, P2-T9) the centre button is the design's mic: while it listens ("جاري الاستماع
 * لتلاوتك..."), the ayah is revealed as soon as it is heard, and revealing its last word by hand also completes
 * it. Nothing is judged: the design's mismatch tile and "لم نتمكن من التحقق" card stay out (ADR-040). The clock
 * stops while paused, when the screen is left and when the app goes to the background; leaving with the close
 * button keeps the session for "استئناف" on 33.
 */
export function TasmeeSessionScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const active = useTasmee(s => s.active);
  const { reveal, complete, pause, resume, end, setShowAll } = useTasmee.getState();
  const [focused, setFocused] = useState(true);
  const [setupOpen, setSetupOpen] = useState(false);
  const onRecitedRef = useRef<() => void>(() => undefined);
  const currentAyah = active && active.index < active.ayahs.length ? active.ayahs[active.index] : null;
  const nextAyah = active && active.index + 1 < active.ayahs.length ? active.ayahs[active.index + 1] : null;
  const voice = useVoiceReveal({
    active: focused && active !== null && active.runningSince !== null,
    words: active && currentAyah !== null ? wordsOf(active.config.surah, currentAyah) : NO_WORDS,
    opensWithLetters: active !== null && currentAyah !== null && opensWithLetters(verseIdOf(active.config.surah, currentAyah)),
    next: active && nextAyah !== null ? wordsOf(active.config.surah, nextAyah) : NO_WORDS,
    onRecited: () => onRecitedRef.current(),
  });

  useFocusEffect(
    useCallback(() => {
      useTasmee.getState().resume();
      setFocused(true);
      return () => {
        setFocused(false);
        useTasmee.getState().pause();
      };
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active' && !askingPermission()) {
        useTasmee.getState().pause();
      }
    });
    return () => sub.remove();
  }, []);

  if (!active) {
    return <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} />;
  }

  const paused = active.runningSince === null;
  const s = findSurah(active.config.surah);
  const total = active.ayahs.length;
  const current = active.ayahs[active.index];
  const first = Math.max(0, active.index - WINDOW_BEFORE);
  const showAll = active.config.visibility === 'full';

  const toSummary = (resultId: string) => navigation.dispatch(StackActions.replace('TasmeeSummary', { resultId }));
  const onRecited = () => {
    Vibration.vibrate(15);
    const result = complete();
    if (result) {
      toSummary(result.id);
    }
  };
  onRecitedRef.current = onRecited;
  /** With voice on there is no "recited" button: revealing the ayah's last word by hand completes it. */
  const onReveal = () => {
    reveal();
    const now = useTasmee.getState().active;
    if (voice.available && now && now.index < now.ayahs.length && visibleWords(now) >= wordsOf(now.config.surah, now.ayahs[now.index]).length) {
      onRecited();
    }
  };
  const voiceError = voice.error ? t(voiceErrorKey(voice.error)) : null;
  const onEnd = () => {
    const result = end();
    if (result) {
      toSummary(result.id);
    } else {
      navigation.goBack();
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'bottom']} testID="tasmee-session">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, { backgroundColor: colors.surfaceCard }]}>
          <View style={styles.row}>
            <View style={[styles.bookIcon, { backgroundColor: colors.primaryContainer }]}>
              <Icon name="menu_book" size={26} color={colors.tertiaryFixed} />
            </View>
            <View style={styles.shrink}>
              <View style={styles.row}>
                <AppText variant="headlineSm" color={colors.primary}>
                  {t('quran.surahName', { name: s.nameArabic })}
                </AppText>
                <View style={[styles.pill, { backgroundColor: colors.secondaryContainer }]}>
                  <AppText variant="labelMd" color={colors.onSecondaryContainer}>
                    {`${num(active.config.from)} – ${num(active.config.to)}`}
                  </AppText>
                </View>
              </View>
              <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                {t('tasmee.modeMemory')}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tasmee.close')}
              onPress={() => navigation.goBack()}
              style={[styles.round, { backgroundColor: colors.surfaceContainerHigh }]}
              testID="tasmee-close"
            >
              <Icon name="close" size={24} color={colors.onSurfaceVariant} />
            </Pressable>
          </View>
          <View style={styles.between}>
            <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
              {t('tasmee.progressLabel')}
            </AppText>
            <AppText variant="bodyMd" color={colors.primary} testID="tasmee-progress">
              {t('tasmee.progressValue', { n: num(active.index + 1), total: num(total) })}
            </AppText>
          </View>
          <View style={[styles.track, { backgroundColor: colors.surfaceContainerHigh }]}>
            <View style={[styles.fill, { width: `${(active.index / total) * 100}%`, backgroundColor: colors.primaryContainer }]} />
          </View>
        </View>

        <View style={[styles.toggleRow, { backgroundColor: colors.surfaceContainerLow }]}>
          <Icon name="visibility_off" size={22} color={colors.primary} />
          <AppText variant="bodyMd" color={colors.primary} style={styles.shrink}>
            {t('tasmee.visibilityToggle')}
          </AppText>
          <Toggle
            value={!showAll}
            onValueChange={hide => setShowAll(!hide)}
            accessibilityLabel={t('tasmee.visibilityToggle')}
            testID="tasmee-visibility-toggle"
          />
        </View>

        <View style={[styles.card, { backgroundColor: colors.surfaceCard }, paused && styles.dimmed]}>
          <View style={styles.between}>
            <View style={[styles.pill, { backgroundColor: colors.surfaceContainerHigh }]}>
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('tasmee.windowRange', { from: num(active.ayahs[first]), to: num(current) })}
              </AppText>
            </View>
            <View style={styles.row}>
              <View style={[styles.dot, { backgroundColor: colors.secondary }]} />
              <AppText variant="labelMd" color={colors.secondary}>
                {t('tasmee.legendRecited')}
              </AppText>
              <View style={[styles.dot, { backgroundColor: colors.gold }]} />
              <AppText variant="labelMd" color={colors.tertiaryContainer}>
                {t('tasmee.legendCurrent')}
              </AppText>
            </View>
          </View>
          <View style={styles.words}>
            {active.ayahs.slice(first, active.index + 1).map((ayah, i) => (
              <AyahTiles key={ayah} session={active} position={first + i} onReveal={onReveal} disabled={paused} />
            ))}
          </View>
          {!showAll && (
            <View style={[styles.hint, { backgroundColor: colors.tertiaryFixed }]}>
              <Icon name="lightbulb" size={22} color={colors.tertiary} />
              <AppText variant="bodyMd" color={colors.tertiary} style={styles.shrink}>
                {t('tasmee.revealHint')}
              </AppText>
            </View>
          )}
        </View>
      </ScrollView>

      <View style={[styles.controls, { backgroundColor: colors.surfaceContainerLow }]}>
        <View style={styles.row}>
          <View style={[styles.dot, { backgroundColor: paused ? colors.outline : colors.secondary }]} />
          <AppText variant="bodyMd" color={voiceError ? colors.error : colors.onSurfaceVariant} testID="tasmee-status">
            {paused
              ? t('tasmee.statusPaused')
              : voiceError ?? (voice.starting ? t('tasmee.statusStarting') : voice.listening ? t('tasmee.statusListening') : t('tasmee.statusReciting', { n: num(current) }))}
          </AppText>
        </View>
        <View style={styles.controlRow}>
          <ControlButton
            icon={paused ? 'play_arrow' : 'pause'}
            label={paused ? t('tasmee.resumeSession') : t('tasmee.pause')}
            color={colors.primary}
            onPress={() => (paused ? resume() : pause())}
            testID="tasmee-pause"
          />
          {voice.available ? (
            <Animated.View style={voice.listening && { transform: [{ scale: voice.pulse }] }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={voice.listening ? t('tasmee.micStopA11y') : t('tasmee.micStartA11y')}
              accessibilityState={{ disabled: paused, selected: voice.listening, busy: voice.starting }}
              disabled={paused}
              onPress={voice.toggle}
              style={[
                styles.mainButton,
                { backgroundColor: voice.listening ? colors.primaryContainer : colors.secondarySage },
                (paused || voice.starting) && styles.dimmed,
              ]}
              testID="tasmee-mic"
            >
              <Icon name="mic" size={40} color={colors.tertiaryFixed} filled={voice.listening} />
            </Pressable>
            </Animated.View>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tasmee.recitedA11y')}
              accessibilityState={{ disabled: paused }}
              disabled={paused}
              onPress={onRecited}
              style={[styles.mainButton, { backgroundColor: colors.secondarySage }, paused && styles.dimmed]}
              testID="tasmee-recited"
            >
              <Icon name="check" size={40} color={colors.tertiaryFixed} />
            </Pressable>
          )}
          <ControlButton icon="stop_circle" label={t('tasmee.end')} color={colors.error} onPress={onEnd} testID="tasmee-end" />
        </View>
        {voice.supported && !voice.available && (
          <Pressable accessibilityRole="button" onPress={() => setSetupOpen(true)} style={styles.row} testID="tasmee-voice-enable">
            <Icon name="mic" size={18} color={colors.secondary} />
            <AppText variant="labelMd" color={colors.secondary}>
              {t('tasmee.voiceEnable')}
            </AppText>
          </Pressable>
        )}
      </View>
      <VoiceSetupSheet
        visible={setupOpen}
        onClose={() => setSetupOpen(false)}
        onStart={() => {
          setSetupOpen(false);
          voice.toggle();
        }}
      />
    </SafeAreaView>
  );
}

/** One ayah as word tiles, followed by its ayah mark. */
function AyahTiles({
  session,
  position,
  onReveal,
  disabled,
}: {
  session: ActiveSession;
  position: number;
  onReveal: () => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const ayah = session.ayahs[position];
  const words = wordsOf(session.config.surah, ayah);
  const isCurrent = position === session.index;
  const cue = isCurrent ? cueCount(session.config.visibility, words.length) : session.cues[position];
  const visible = isCurrent ? visibleWords(session) : words.length;
  const revealedEnd = cue + session.revealed[position];

  return (
    <>
      {words.map((word, i) => {
        const key = `${ayah}-${i}`;
        if (i >= visible) {
          const next = i === visible;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={t('tasmee.hiddenWordA11y')}
              disabled={disabled || !next}
              onPress={onReveal}
              style={[
                styles.tile,
                { width: Math.min(140, Math.max(44, word.length * 9)), backgroundColor: next ? colors.tertiaryFixed : colors.surfaceContainerHigh },
              ]}
              testID={next ? 'tasmee-hidden-next' : undefined}
            />
          );
        }
        const revealedByHand = i >= cue && i < revealedEnd;
        return (
          <View
            key={key}
            accessibilityLabel={revealedByHand ? `${t('tasmee.revealedWord')}: ${word}` : word}
            style={[
              styles.tile,
              styles.wordTile,
              {
                backgroundColor: revealedByHand
                  ? colors.surfaceContainerHigh
                  : isCurrent
                    ? colors.surfaceContainerLowest
                    : colors.secondaryContainer,
              },
              isCurrent && !revealedByHand ? { borderColor: colors.border } : styles.noBorder,
            ]}
            testID={revealedByHand ? 'tasmee-revealed-word' : undefined}
          >
            {revealedByHand && <Icon name="add_circle_outline" size={16} color={colors.onSurfaceVariant} />}
            <AppText variant="quranDisplayMobile" color={colors.primary} style={styles.wordText}>
              {word}
            </AppText>
          </View>
        );
      })}
      <View style={styles.mark}>
        <AppText variant="quranDisplayMobile" color={colors.tertiaryFixedDim} style={styles.wordText}>
          {`۝${num(ayah)}`}
        </AppText>
      </View>
    </>
  );
}

function ControlButton({
  icon,
  label,
  color,
  onPress,
  testID,
}: {
  icon: 'pause' | 'play_arrow' | 'stop_circle';
  label: string;
  color: string;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.control} testID={testID}>
      <View style={[styles.controlCircle, { backgroundColor: colors.surfaceContainerLowest }]}>
        <Icon name={icon} size={28} color={color} />
      </View>
      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, gap: spacing.md },
  shrink: { flex: 1, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  card: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.md },
  dimmed: { opacity: 0.5 },
  bookIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  pill: { paddingHorizontal: spacing.sm + 2, paddingVertical: 2, borderRadius: radii.full },
  round: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.lg, padding: spacing.md },
  dot: { width: 8, height: 8, borderRadius: 4 },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  tile: { minHeight: 52, borderRadius: radii.default },
  wordTile: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, borderWidth: 1 },
  noBorder: { borderColor: 'transparent' },
  wordText: { lineHeight: 46 },
  mark: { justifyContent: 'center', minHeight: 52 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, padding: spacing.md },
  controls: { margin: spacing.margin, marginTop: 0, borderRadius: radii.lg, padding: spacing.md, gap: spacing.md, alignItems: 'center' },
  controlRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', alignSelf: 'stretch' },
  control: { alignItems: 'center', gap: spacing.xs, width: 96 },
  controlCircle: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  mainButton: { width: 100, height: 100, borderRadius: 50, alignItems: 'center', justifyContent: 'center' },
});
