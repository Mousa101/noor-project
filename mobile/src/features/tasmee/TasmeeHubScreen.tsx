import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { surah } from '../quran/quranData';
import { DAILY_GOAL, todayStats } from './tasmeeModel';
import { agoLabel, num } from './tasmeeFormat';
import { useTasmee } from './tasmeeStore';

/**
 * Screen 33, the Tasmee' hub (design/mobile/screens/33-tasmee-hub), opened from the Tasmee' segment of the
 * Quran tab. Today's minutes and ayat, the daily goal (the design's default of 20 minutes or 40 ayat; no goal
 * settings are designed), "متابعة الجلسة السابقة" for a session left unfinished, and the four ways in. Only
 * "التسميع من الحفظ", repetition (39; its last range, or 34 to choose one), the history (40) and analytics (41)
 * are built; the random test (42) opens the phase placeholder until it is built.
 */
export function TasmeeHubScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const results = useTasmee(s => s.results);
  const active = useTasmee(s => s.active);
  const lastRepeat = useTasmee(s => s.lastRepeat);
  const now = Date.now();
  const today = todayStats(results, active, now);
  const percent = Math.round(today.progress * 100);

  const pending = (title: string, designRef: string) => navigation.navigate('Pending', { title, phase: 2, designRef });
  const modes: { key: string; icon: IconName; title: string; body: string; tone: 'primary' | 'sage' | 'gold' | 'neutral'; onPress: () => void }[] = [
    { key: 'memory', icon: 'record_voice_over', title: t('tasmee.modeMemory'), body: t('tasmee.modeMemoryBody'), tone: 'primary', onPress: () => navigation.navigate('TasmeeRange') },
    { key: 'repeat', icon: 'repeat', title: t('tasmee.modeRepeat'), body: t('tasmee.modeRepeatBody'), tone: 'sage', onPress: () => (lastRepeat ? navigation.navigate('TasmeeRepeat') : navigation.navigate('TasmeeRange', { purpose: 'repeat' })) },
    { key: 'random', icon: 'shuffle', title: t('tasmee.modeRandom'), body: t('tasmee.modeRandomBody'), tone: 'gold', onPress: () => pending(t('tasmee.modeRandom'), '42') },
    { key: 'history', icon: 'history_edu', title: t('tasmee.modeHistory'), body: t('tasmee.modeHistoryBody'), tone: 'neutral', onPress: () => navigation.navigate('TasmeeHistory') },
  ];
  const toneColors = {
    primary: { bg: colors.primaryContainer, fg: colors.tertiaryFixed },
    sage: { bg: colors.secondaryContainer, fg: colors.secondary },
    gold: { bg: colors.tertiaryFixed, fg: colors.tertiary },
    neutral: { bg: colors.surfaceContainerHigh, fg: colors.primary },
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="tasmee-hub">
      <DetailHeader title={t('tasmee.title')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.titleRow}>
          <View style={styles.shrink}>
            <AppText variant="headlineXlMobile" color={colors.primary}>
              {t('tasmee.title')}
            </AppText>
            <AppText variant="bodyLg" color={colors.onSurfaceVariant}>
              {t('tasmee.hubSubtitle')}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('tasmee.startA11y')}
            onPress={() => navigation.navigate('TasmeeRange')}
            style={[styles.micButton, { backgroundColor: colors.secondaryContainer }]}
            testID="tasmee-hub-mic"
          >
            <Icon name="mic" size={26} color={colors.primary} />
          </Pressable>
        </View>

        <View style={[styles.pill, { backgroundColor: colors.surfaceContainerLow }]}>
          <View style={[styles.dot, { backgroundColor: colors.gold }]} />
          <AppText variant="bodyMd" color={colors.onSurfaceVariant} testID="tasmee-today">
            {t('tasmee.todayPill', { minutes: num(today.minutes), ayat: num(today.ayat) })}
          </AppText>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          <View style={styles.row}>
            <View style={[styles.iconTile, { backgroundColor: colors.secondaryContainer }]}>
              <Icon name="auto_awesome" size={24} color={colors.primary} />
            </View>
            <View style={styles.shrink}>
              <AppText variant="headlineSm" color={colors.primary}>
                {t('tasmee.goalTitle')}
              </AppText>
              <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                {t('tasmee.goalSubtitle', { minutes: num(DAILY_GOAL.minutes), ayat: num(DAILY_GOAL.ayat) })}
              </AppText>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.secondaryContainer }]}>
              <AppText variant="labelMd" color={colors.onSecondaryContainer}>
                {t('tasmee.goalPercent', { n: num(percent) })}
              </AppText>
            </View>
          </View>
          <View style={[styles.track, { backgroundColor: colors.surfaceContainerHigh }]}>
            <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.primaryContainer }]} />
          </View>
          <View style={styles.between}>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('tasmee.goalCount', { done: num(today.ayat), goal: num(DAILY_GOAL.ayat) })}
            </AppText>
            <AppText variant="labelMd" color={colors.tertiaryContainer}>
              {today.remainingAyat > 0 ? t('tasmee.goalRemaining', { n: num(today.remainingAyat) }) : t('tasmee.goalDone')}
            </AppText>
          </View>
        </View>

        {active && (
          <View style={[styles.resume, { backgroundColor: colors.primaryContainer }]} testID="tasmee-resume-card">
            <View style={styles.shrink}>
              <AppText variant="labelMd" color={colors.tertiaryFixedDim}>
                {t('tasmee.resumeLabel')}
              </AppText>
              <AppText variant="headlineSm" color={colors.onPrimary}>
                {t('tasmee.resumeRange', {
                  name: surah(active.config.surah).nameArabic,
                  from: num(active.config.from),
                  to: num(active.config.to),
                })}
              </AppText>
              <View style={styles.row}>
                <Icon name="schedule" size={16} color={colors.onPrimaryContainer} />
                <AppText variant="labelMd" color={colors.onPrimaryContainer}>
                  {t('tasmee.resumeAgo', { ago: agoLabel(t, active.updatedAt, now) })}
                </AppText>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('TasmeeSession')}
              style={[styles.resumeButton, { backgroundColor: colors.tertiaryFixed }]}
              testID="tasmee-resume"
            >
              <Icon name="play_arrow" size={20} color={colors.tertiary} filled />
              <AppText variant="bodyMd" color={colors.tertiary}>
                {t('tasmee.resume')}
              </AppText>
            </Pressable>
          </View>
        )}

        <View style={styles.between}>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('tasmee.modesTitle')}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('tasmee.modesHint')}
          </AppText>
        </View>
        {modes.map(m => (
          <Pressable
            key={m.key}
            accessibilityRole="button"
            onPress={m.onPress}
            style={[styles.card, styles.modeCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}
            testID={`tasmee-mode-${m.key}`}
          >
            <View style={[styles.modeIcon, { backgroundColor: toneColors[m.tone].bg }]}>
              <Icon name={m.icon} size={28} color={toneColors[m.tone].fg} />
            </View>
            <View style={styles.shrink}>
              <AppText variant="headlineSm" color={colors.primary}>
                {m.title}
              </AppText>
              <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                {m.body}
              </AppText>
            </View>
            <Icon name="chevron_left" size={22} color={colors.onSurfaceVariant} />
          </Pressable>
        ))}

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('TasmeeAnalytics')}
          style={[styles.analytics, { backgroundColor: colors.surfaceContainerLow }]}
          testID="tasmee-analytics"
        >
          <Icon name="insights" size={22} color={colors.gold} />
          <AppText variant="bodyLg" color={colors.primary} style={styles.shrink}>
            {t('tasmee.analytics')}
          </AppText>
          <Icon name="arrow_back" size={22} color={colors.primary} />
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
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  micButton: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'flex-start', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.full },
  dot: { width: 8, height: 8, borderRadius: 4 },
  card: { borderRadius: radii.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.md },
  iconTile: { width: 56, height: 56, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.full },
  track: { height: 12, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
  resume: { borderRadius: radii.lg, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  resumeButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radii.full },
  modeCard: { flexDirection: 'row', alignItems: 'center' },
  modeIcon: { width: 64, height: 64, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  analytics: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radii.lg },
});
