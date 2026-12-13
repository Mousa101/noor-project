import React, { useEffect, useMemo, useState } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../shared/ui/Pressable';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Toggle } from '../../shared/ui/Toggle';
import { juzOf, surah as findSurah, verseKey } from '../quran/quranData';
import { ayahWords, clock } from './tasmeeModel';
import { QUESTION_SECONDS, type Question, RANDOM_MODES, type RandomMode, answerOf, pickQuestion, secondsLeft, testedVerses } from './tasmeeRandom';
import { num } from './tasmeeFormat';
import { useTasmee } from './tasmeeStore';
import { opensWithLetters } from './recitationMatch';
import { useVoiceReveal, voiceErrorKey } from './voice/useVoiceReveal';
import { VoiceSetupSheet } from './voice/VoiceSetupSheet';

const NO_WORDS: readonly string[] = [];

const MODE_CARDS: Record<RandomMode, { icon: IconName; title: string; badge: string; hint: string }> = {
  ayat: { icon: 'menu_book', title: 'tasmee.randomAyat', badge: 'tasmee.badgeAyat', hint: 'tasmee.hintAyat' },
  beginnings: { icon: 'auto_stories', title: 'tasmee.randomBeginnings', badge: 'tasmee.badgeBeginnings', hint: 'tasmee.hintBeginnings' },
  complete: { icon: 'edit_note', title: 'tasmee.randomComplete', badge: 'tasmee.badgeComplete', hint: 'tasmee.hintComplete' },
  continue: { icon: 'record_voice_over', title: 'tasmee.randomContinue', badge: 'tasmee.badgeContinue', hint: 'tasmee.hintContinue' },
};

/**
 * Screen 42, the random test (design/mobile/screens/42-tasmee-random-test): four kinds of question, an optional
 * 45-second countdown with reset, and "سؤال عشوائي جديد". Questions come only from ayat already tested in
 * Tasmee'. ADR-040: with the recitation model on the phone the centre button is the design's mic ("اضغط
 * للتسميع"): it listens for the answer and reveals it once heard, and "اكشف الإجابة" below it reveals it by hand.
 * Without the model the centre button reveals the answer by hand, as on 36. Nothing is judged or recorded. Not
 * built: the ⋮ menu.
 * Interpretations in UI_MAPPING §5.5.
 */
export function TasmeeRandomScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const results = useTasmee(s => s.results);
  const mode = useTasmee(s => s.randomMode);
  const timerOn = useTasmee(s => s.randomTimer);
  const pool = useMemo(() => testedVerses(results), [results]);

  const [question, setQuestion] = useState<Question | null>(() => pickQuestion(mode, pool, null));
  const [revealed, setRevealed] = useState(false);
  const [deadline, setDeadline] = useState<number | null>(() => (timerOn ? Date.now() + QUESTION_SECONDS * 1000 : null));
  /** Seconds left when the answer was revealed: the countdown stops there. */
  const [frozen, setFrozen] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());

  const running = timerOn && deadline !== null && frozen === null;
  const left = frozen ?? (deadline === null ? QUESTION_SECONDS : secondsLeft(deadline, now));
  useEffect(() => {
    if (!running) {
      return;
    }
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running, deadline]);

  const restartTimer = (on = timerOn) => {
    setFrozen(null);
    setDeadline(on ? Date.now() + QUESTION_SECONDS * 1000 : null);
    setNow(Date.now());
  };
  const next = (m: RandomMode = mode) => {
    setQuestion(pickQuestion(m, pool, question?.verseId ?? null));
    setRevealed(false);
    restartTimer();
  };
  const chooseMode = (m: RandomMode) => {
    useTasmee.getState().setRandomMode(m);
    next(m);
  };
  const toggleTimer = (on: boolean) => {
    useTasmee.getState().setRandomTimer(on);
    restartTimer(on);
  };
  const reveal = () => {
    setRevealed(true);
    if (timerOn && deadline !== null) {
      setFrozen(secondsLeft(deadline, Date.now()));
    }
  };

  const [setupOpen, setSetupOpen] = useState(false);
  const answer = question ? answerOf(question) : null;
  const voice = useVoiceReveal({
    active: question !== null && !revealed,
    words: answer?.words ?? NO_WORDS,
    // The disconnected letters are only heard when the answer starts at the beginning of their ayah.
    opensWithLetters:
      question !== null && answer !== null && (answer.verseId !== question.verseId || question.cue === 0) && opensWithLetters(answer.verseId),
    onRecited: reveal,
  });

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="tasmee-random">
      <DetailHeader title={t('tasmee.modeRandom')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.between}>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('tasmee.randomTitle')}
          </AppText>
          <View style={[styles.chip, { backgroundColor: colors.secondaryContainer }]}>
            <AppText variant="labelMd" color={colors.onSecondaryContainer}>
              {t('tasmee.randomModesCount', { n: num(RANDOM_MODES.length) })}
            </AppText>
          </View>
        </View>
        <View style={styles.grid}>
          {RANDOM_MODES.map(m => {
            const on = m === mode;
            return (
              <Pressable
                key={m}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => chooseMode(m)}
                style={[styles.modeCard, { backgroundColor: on ? colors.primaryContainer : colors.surfaceContainerLowest, borderColor: colors.border }]}
                testID={`tasmee-random-mode-${m}`}
              >
                <View style={[styles.modeIcon, on ? styles.modeIconOn : { backgroundColor: colors.surfaceContainerLow }]}>
                  <Icon name={MODE_CARDS[m].icon} size={22} color={on ? colors.onPrimary : colors.primary} />
                </View>
                <AppText variant="bodyLg" color={on ? colors.onPrimary : colors.onSurface}>
                  {t(MODE_CARDS[m].title)}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.timerCard, { backgroundColor: colors.surfaceContainerLow }]}>
          <View style={styles.row}>
            <View style={[styles.round, { backgroundColor: colors.surfaceContainerLowest }]}>
              <Icon name="timer" size={22} color={colors.primary} />
            </View>
            <View style={styles.shrink}>
              <AppText variant="bodyLg" color={colors.onSurface}>
                {t('tasmee.timerTitle')}
              </AppText>
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('tasmee.timerBody')}
              </AppText>
            </View>
            <Toggle value={timerOn} onValueChange={toggleTimer} accessibilityLabel={t('tasmee.timerTitle')} testID="tasmee-random-timer" />
          </View>
          {timerOn && (
            <View style={[styles.between, styles.timerRow, { borderTopColor: colors.border }]} testID="tasmee-random-countdown">
              <View style={styles.row}>
                <Icon name="hourglass_top" size={20} color={left === 0 ? colors.error : colors.secondary} />
                <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                  {left === 0 ? t('tasmee.timeUp') : t('tasmee.timeLeft')}
                </AppText>
                <AppText variant="headlineSm" color={left === 0 ? colors.error : colors.primary} testID="tasmee-random-left">
                  {clock(left * 1000)}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('tasmee.timerReset')}
                onPress={() => restartTimer()}
                style={[styles.round, { backgroundColor: colors.surfaceContainerLowest }]}
                testID="tasmee-random-reset"
              >
                <Icon name="refresh" size={20} color={colors.primary} />
              </Pressable>
            </View>
          )}
        </View>

        {question ? (
          <QuestionCard question={question} revealed={revealed} onReveal={reveal} voice={voice} onEnableVoice={() => setSetupOpen(true)} />
        ) : (
          <View style={[styles.card, styles.empty, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.border }]} testID="tasmee-random-empty">
            <Icon name="menu_book" size={32} color={colors.primary} />
            <AppText variant="headlineSm" color={colors.primary}>
              {t('tasmee.randomEmptyTitle')}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} style={styles.center}>
              {t('tasmee.randomEmptyBody')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('TasmeeRange')}
              style={[styles.pill, { backgroundColor: colors.primaryContainer }]}
              testID="tasmee-random-start"
            >
              <AppText variant="bodyMd" color={colors.onPrimary}>
                {t('tasmee.randomEmptyAction')}
              </AppText>
            </Pressable>
          </View>
        )}

        {question && (
          <Pressable
            accessibilityRole="button"
            onPress={() => next()}
            style={[styles.newButton, { backgroundColor: colors.primaryContainer }]}
            testID="tasmee-random-next"
          >
            <Icon name="shuffle" size={22} color={colors.onPrimary} />
            <AppText variant="headlineSm" color={colors.onPrimary}>
              {t('tasmee.newQuestion')}
            </AppText>
          </Pressable>
        )}
      </ScrollView>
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

function QuestionCard({
  question,
  revealed,
  onReveal,
  voice,
  onEnableVoice,
}: {
  question: Question;
  revealed: boolean;
  onReveal: () => void;
  voice: ReturnType<typeof useVoiceReveal>;
  onEnableVoice: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const key = verseKey(question.verseId);
  const words = ayahWords(question.verseId);
  const prompt = words.slice(0, question.cue).join(' ');
  const whole = question.cue >= words.length;
  const answer = answerOf(question);
  const answerKey = verseKey(answer.verseId);
  const card = MODE_CARDS[question.mode];

  return (
    <View style={[styles.card, styles.questionCard, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.border }]} testID="tasmee-random-question">
      <View style={[styles.accent, { backgroundColor: colors.gold }]} />
      <View style={styles.between}>
        <View style={[styles.row, styles.wrap]}>
          <View style={[styles.chip, { backgroundColor: colors.secondaryContainer }]}>
            <AppText variant="labelMd" color={colors.onSecondaryContainer} testID="tasmee-random-surah">
              {t('tasmee.questionSurah', { name: findSurah(key.surah).nameArabic })}
            </AppText>
          </View>
          <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="tasmee-random-ayah">
            {t('tasmee.questionAyah', { n: num(key.ayah) })}
          </AppText>
          {question.opens && (
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {question.opens === 'surah' ? t('tasmee.opensSurah') : t('tasmee.opensJuz', { n: num(juzOf(question.verseId)) })}
            </AppText>
          )}
        </View>
        <View style={[styles.chip, { backgroundColor: colors.tertiaryFixed }]}>
          <AppText variant="labelMd" color={colors.tertiary} testID="tasmee-random-badge">
            {t(card.badge)}
          </AppText>
        </View>
      </View>

      <View style={[styles.textBox, { backgroundColor: colors.surfaceContainerLow }]}>
        {question.cue === 0 && !revealed ? (
          <View style={styles.hidden} accessible accessibilityLabel={t('tasmee.hiddenAyahA11y')} testID="tasmee-random-hidden">
            <Icon name="visibility_off" size={32} color={colors.outline} />
          </View>
        ) : (
          <AppText variant="quranDisplayMobile" color={colors.primary} style={styles.ayahText} testID="tasmee-random-text">
            {prompt}
            {!whole && question.cue > 0 && !revealed ? ' …' : ''}
            {whole ? <AppText variant="quranDisplayMobile" color={colors.tertiaryFixedDim}>{` ۝${num(key.ayah)}`}</AppText> : null}
            {revealed && answer.verseId === question.verseId && (
              <AppText variant="quranDisplayMobile" color={colors.secondary} testID="tasmee-random-answer">
                {`${question.cue > 0 ? ' ' : ''}${answer.words.join(' ')}`}
                <AppText variant="quranDisplayMobile" color={colors.tertiaryFixedDim}>{` ۝${num(key.ayah)}`}</AppText>
              </AppText>
            )}
          </AppText>
        )}
        {revealed && answer.verseId !== question.verseId && (
          <View style={[styles.nextAyah, { borderTopColor: colors.border }]}>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('tasmee.answerNext', { n: num(answerKey.ayah) })}
            </AppText>
            <AppText variant="quranDisplayMobile" color={colors.secondary} style={styles.ayahText} testID="tasmee-random-answer">
              {answer.words.join(' ')}
              <AppText variant="quranDisplayMobile" color={colors.tertiaryFixedDim}>{` ۝${num(answerKey.ayah)}`}</AppText>
            </AppText>
          </View>
        )}
        <AppText variant="bodyMd" color={colors.onSurfaceVariant} style={styles.center}>
          {t(card.hint)}
        </AppText>
      </View>

      {!revealed && voice.available && (
        <View style={styles.revealWrap}>
          <Animated.View style={voice.listening && { transform: [{ scale: voice.pulse }] }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={voice.listening ? t('tasmee.micStopA11y') : t('tasmee.micStartA11y')}
            accessibilityState={{ selected: voice.listening, busy: voice.starting }}
            onPress={voice.toggle}
            style={[
              styles.revealButton,
              { backgroundColor: voice.listening ? colors.primary : colors.primaryContainer },
            ]}
            testID="tasmee-random-mic"
          >
            <Icon name="mic" size={30} color={colors.onPrimary} filled={voice.listening} />
          </Pressable>
          </Animated.View>
          <AppText variant="bodyMd" color={voice.error ? colors.error : colors.onSurfaceVariant} testID="tasmee-random-mic-status">
            {voice.error ? t(voiceErrorKey(voice.error)) : voice.starting ? t('tasmee.statusStarting') : voice.listening ? t('tasmee.statusListening') : t('tasmee.micHint')}
          </AppText>
          <Pressable accessibilityRole="button" accessibilityLabel={t('tasmee.revealAnswerA11y')} onPress={onReveal} testID="tasmee-random-reveal">
            <AppText variant="labelMd" color={colors.secondary}>
              {t('tasmee.revealAnswer')}
            </AppText>
          </Pressable>
        </View>
      )}
      {!revealed && !voice.available && (
        <View style={styles.revealWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('tasmee.revealAnswerA11y')}
            onPress={onReveal}
            style={[styles.revealButton, { backgroundColor: colors.primaryContainer }]}
            testID="tasmee-random-reveal"
          >
            <Icon name="visibility" size={30} color={colors.onPrimary} />
          </Pressable>
          <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
            {t('tasmee.revealAnswer')}
          </AppText>
          {voice.supported && (
            <Pressable accessibilityRole="button" onPress={onEnableVoice} style={styles.enable} testID="tasmee-random-voice-enable">
              <Icon name="mic" size={18} color={colors.secondary} />
              <AppText variant="labelMd" color={colors.secondary}>
                {t('tasmee.voiceEnable')}
              </AppText>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, gap: spacing.md, paddingBottom: spacing.xl },
  shrink: { flex: 1, flexShrink: 1 },
  center: { textAlign: 'center' },
  wrap: { flexWrap: 'wrap', flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  chip: { paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: radii.full },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  modeCard: { width: '48.5%', borderRadius: radii.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.md, minHeight: 140 },
  modeIcon: { width: 44, height: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  modeIconOn: { backgroundColor: 'rgba(255,255,255,0.15)' },
  timerCard: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.sm },
  timerRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radii.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.md },
  questionCard: { overflow: 'hidden', paddingTop: spacing.lg },
  accent: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  textBox: { borderRadius: radii.md, padding: spacing.md, gap: spacing.sm, minHeight: 140, justifyContent: 'center' },
  ayahText: { textAlign: 'center', writingDirection: 'rtl' },
  hidden: { alignItems: 'center', paddingVertical: spacing.md },
  nextAyah: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, gap: spacing.xs, alignItems: 'center' },
  revealWrap: { alignItems: 'center', gap: spacing.xs },
  enable: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  revealButton: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center' },
  pill: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm + 2, borderRadius: radii.full },
  newButton: { height: 56, borderRadius: radii.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
});
