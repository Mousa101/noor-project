import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../shared/ui/Pressable';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import { useLocation } from '../location/locationStore';
import { localDateOf } from '../prayer/engine/localDate';
import { prayerTimesForDate } from '../prayer/engine/prayerTimes';
import { usePrayerSettings } from '../prayer/prayerSettingsStore';
import { splitBasmala, surah, verseKey } from '../quran/quranData';
import { DAILY_GOAL, todayStats } from './tasmeeModel';
import {
  type DayTimes,
  PERIOD_LABELS,
  type Period,
  activity,
  currentSurahGoal,
  masterySummary,
  needsAttention,
  streakDays,
} from './tasmeeAnalytics';
import { agoLabel, countLabel, num, timeAmount } from './tasmeeFormat';
import { useTasmee } from './tasmeeStore';

const RING = 72;
const R = 30;
const C = 2 * Math.PI * R;
const BAR_HEIGHT = 112;
const PERIODS: Period[] = ['daily', 'weekly', 'monthly'];
const PERIOD_KEY = { daily: 'tasmee.periodDaily', weekly: 'tasmee.periodWeekly', monthly: 'tasmee.periodMonthly' } as const;
const TOTAL_KEY = { daily: 'tasmee.activityToday', weekly: 'tasmee.activityWeek', monthly: 'tasmee.activityMonth' } as const;
const BODY_KEY = { daily: 'tasmee.activityDailyBody', weekly: 'tasmee.activityWeeklyBody', monthly: 'tasmee.activityMonthlyBody' } as const;
/** A week of sessions in a row counts as "مستقر". */
const STABLE_STREAK = 7;

/** Today's prayer times where the user's location is known (Home's calculation); null otherwise. */
function useTodayTimes(now: number): DayTimes | null {
  const location = useLocation(s => s.location);
  const method = usePrayerSettings(s => s.method);
  const madhab = usePrayerSettings(s => s.madhab);
  const highLatitudeRule = usePrayerSettings(s => s.highLatitudeRule);
  const adjustmentsMinutes = usePrayerSettings(s => s.adjustmentsMinutes);
  const day = new Date(now).toDateString();
  return useMemo(() => {
    if (!location) {
      return null;
    }
    try {
      const date = localDateOf(new Date(), location.timeZone ?? undefined);
      return prayerTimesForDate(location, date, { method, madhab, highLatitudeRule, adjustmentsMinutes }).times;
    } catch {
      return null;
    }
    // `day` recomputes the times when the date changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, method, madhab, highLatitudeRule, adjustmentsMinutes, day]);
}

/**
 * Screen 41, the memorization summary (design/mobile/screens/41-tasmee-mastery-summary), opened from "إحصائيات
 * وتحليلات الحفظ" on 33. Summary: surahs and juz fully mastered, "ثبات", mastered pages, time spent. Activity:
 * minutes today by prayer period (with a known location), this week by day, this month by week. Goals: the
 * daily goal of 33, days in a row, the current surah. "تحتاج إلى عنايتك": ayat whose latest test needed words
 * revealed, each starting a one-ayah session. ADR-040: nothing is judged ("mastered" = latest test recited
 * without revealing a word). Not built: the "متشابهات" tag (no verified similar-verses data) and the header's ⋮
 * menu. Interpretations in UI_MAPPING §5.5.
 */
export function TasmeeAnalyticsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const results = useTasmee(s => s.results);
  const active = useTasmee(s => s.active);
  const [period, setPeriod] = useState<Period>('daily');
  const now = Date.now();
  const times = useTodayTimes(now);

  const summary = useMemo(() => masterySummary(results), [results]);
  const attention = useMemo(() => needsAttention(results), [results]);
  const chart = activity(results, active, period, now, times);
  const today = todayStats(results, active, now);
  const goalPercent = Math.round(today.progress * 100);
  const streak = streakDays(results, now);
  const surahGoal = currentSurahGoal(results, active);
  const peak = Math.max(0, ...chart.bars);

  const review = (verseId: number) => {
    const { surah: s, ayah } = verseKey(verseId);
    useTasmee.getState().start({ surah: s, from: ayah, to: ayah, visibility: 'hidden' });
    navigation.navigate('TasmeeSession');
  };

  const barLabel = (i: number) => t(`tasmee.${PERIOD_LABELS[period][i]}`, { n: num(i + 1) });

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="tasmee-analytics-screen">
      <DetailHeader title={t('tasmee.analytics')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.hero, { backgroundColor: colors.primaryContainer }]}>
          <View style={styles.heroTop}>
            <View style={styles.shrink}>
              <AppText variant="labelMd" color={colors.onPrimaryContainer}>
                {t('tasmee.summaryLabel')}
              </AppText>
              <AppText variant="headlineLg" color={colors.onPrimary} testID="tasmee-summary-units">
                {`${countLabel(t, 'surah', summary.surahs)} • ${countLabel(t, 'juz', summary.juz)}`}
              </AppText>
              <AppText variant="bodyMd" color={colors.onPrimaryContainer}>
                {t('tasmee.summaryBody')}
              </AppText>
            </View>
            <View style={styles.ring} accessible accessibilityLabel={t('tasmee.stabilityA11y', { n: num(summary.stability) })}>
              <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
                <Circle cx={RING / 2} cy={RING / 2} r={R} stroke={colors.onPrimaryContainer} strokeOpacity={0.25} strokeWidth={5} fill="none" />
                <Circle
                  cx={RING / 2}
                  cy={RING / 2}
                  r={R}
                  stroke={colors.tertiaryFixed}
                  strokeWidth={5}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={`${C} ${C}`}
                  strokeDashoffset={C * (1 - summary.stability / 100)}
                  transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
                />
              </Svg>
              <AppText variant="labelMd" color={colors.onPrimary} testID="tasmee-stability">
                {t('tasmee.percent', { n: num(summary.stability) })}
              </AppText>
              <AppText variant="labelMd" color={colors.onPrimaryContainer}>
                {t('tasmee.stability')}
              </AppText>
            </View>
          </View>
          <View style={styles.heroStats}>
            <HeroStat icon="menu_book" label={t('tasmee.masteredPages')} value={countLabel(t, 'page', summary.pages)} testID="tasmee-pages" />
            <HeroStat icon="schedule" label={t('tasmee.recitationTime')} value={timeAmount(t, summary.totalMinutes)} testID="tasmee-time" />
          </View>
        </View>

        <View style={styles.between}>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('tasmee.activityTitle')}
          </AppText>
          <View style={[styles.segment, { backgroundColor: colors.surfaceContainerLow }]}>
            {PERIODS.map(p => (
              <Pressable
                key={p}
                accessibilityRole="button"
                accessibilityState={{ selected: p === period }}
                onPress={() => setPeriod(p)}
                style={[styles.segmentItem, p === period && { backgroundColor: colors.primaryContainer }]}
                testID={`tasmee-period-${p}`}
              >
                <AppText variant="labelMd" color={p === period ? colors.onPrimary : colors.onSurfaceVariant}>
                  {t(PERIOD_KEY[p])}
                </AppText>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.border }]}>
          <AppText variant="headlineLg" color={colors.primary} testID="tasmee-activity-total">
            {t(TOTAL_KEY[period], { amount: period === 'monthly' ? timeAmount(t, chart.minutes) : countLabel(t, 'minute', chart.minutes) })}
          </AppText>
          <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
            {t(BODY_KEY[period])}
          </AppText>
          {chart.bars.length === 0 ? (
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} style={styles.noTimes} testID="tasmee-activity-no-times">
              {t('tasmee.activityNoTimes')}
            </AppText>
          ) : (
            <View style={styles.bars}>
              {chart.bars.map((minutes, i) => {
                const height = minutes > 0 && peak > 0 ? Math.max(14, (minutes / peak) * BAR_HEIGHT) : 0;
                const top = minutes > 0 && minutes === peak;
                return (
                  <View
                    key={i}
                    style={styles.barColumn}
                    accessible
                    accessibilityLabel={t('tasmee.barA11y', { label: barLabel(i), amount: countLabel(t, 'minute', Math.round(minutes)) })}
                    testID={`tasmee-bar-${i}`}
                  >
                    <View style={[styles.barTrack, { backgroundColor: colors.surfaceContainer }]}>
                      <View style={[styles.barFill, { height, backgroundColor: top ? colors.gold : colors.primaryContainer }]} />
                    </View>
                    <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
                      {barLabel(i)}
                    </AppText>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        <AppText variant="headlineSm" color={colors.primary}>
          {t('tasmee.goalsTitle')}
        </AppText>
        <View style={styles.goalRow}>
          <View style={[styles.goalCard, { backgroundColor: colors.secondaryContainer }]} testID="tasmee-goal-card">
            <View style={styles.between}>
              <View style={[styles.goalIcon, { backgroundColor: colors.surfaceContainerLowest }]}>
                <Icon name="track_changes" size={22} color={colors.secondary} />
              </View>
              <AppText variant="labelMd" color={colors.onSecondaryContainer}>
                {t('tasmee.percent', { n: num(goalPercent) })}
              </AppText>
            </View>
            <AppText variant="bodyMd" color={colors.onSecondaryContainer}>
              {t('tasmee.dailyGoal')}
            </AppText>
            <AppText variant="headlineSm" color={colors.primary} testID="tasmee-goal-value">
              {t('tasmee.dailyGoalValue', { done: num(Math.min(today.minutes, 999)), goal: num(DAILY_GOAL.minutes) })}
            </AppText>
            <AppText variant="labelMd" color={colors.secondary}>
              {today.progress >= 1
                ? t('tasmee.goalDone')
                : today.progress >= 0.5
                  ? t('tasmee.goalNearly')
                  : t('tasmee.goalRemaining', { n: num(today.remainingAyat) })}
            </AppText>
          </View>
          <View style={[styles.goalCard, { backgroundColor: colors.tertiaryFixed }]} testID="tasmee-streak-card">
            <View style={styles.between}>
              <View style={[styles.goalIcon, { backgroundColor: colors.tertiaryFixedDim }]}>
                <Icon name="spa" size={22} color={colors.tertiary} />
              </View>
              {streak >= STABLE_STREAK && (
                <AppText variant="labelMd" color={colors.tertiary} testID="tasmee-streak-stable">
                  {t('tasmee.streakStable')}
                </AppText>
              )}
            </View>
            <AppText variant="bodyMd" color={colors.tertiary}>
              {t('tasmee.streakTitle')}
            </AppText>
            <AppText variant="headlineSm" color={colors.primary} testID="tasmee-streak">
              {countLabel(t, 'day', streak)}
            </AppText>
            {streak > 0 && (
              <AppText variant="labelMd" color={colors.tertiary}>
                {t('tasmee.streakBody')}
              </AppText>
            )}
          </View>
        </View>

        {surahGoal && (
          <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.border }]} testID="tasmee-surah-goal">
            <View style={styles.row}>
              <View style={[styles.goalIcon, { backgroundColor: colors.secondaryContainer }]}>
                <Icon name="auto_stories" size={22} color={colors.primary} />
              </View>
              <View style={styles.shrink}>
                <AppText variant="headlineSm" color={colors.primary}>
                  {t('tasmee.surahGoal', { name: surah(surahGoal.surah).nameArabic })}
                </AppText>
                <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                  {t('tasmee.surahGoalBody', { mastered: num(surahGoal.mastered), total: num(surahGoal.total) })}
                </AppText>
              </View>
              <AppText variant="labelMd" color={colors.secondary}>
                {t('tasmee.percent', { n: num(surahGoal.percent) })}
              </AppText>
            </View>
            <View style={[styles.track, { backgroundColor: colors.surfaceContainerHigh }]}>
              <View style={[styles.fill, { width: `${surahGoal.percent}%`, backgroundColor: colors.secondary }]} />
            </View>
          </View>
        )}

        {results.length > 0 && (
          <>
            <View style={styles.between}>
              <AppText variant="headlineSm" color={colors.primary}>
                {t('tasmee.attentionTitle')}
              </AppText>
              <View style={[styles.chip, { backgroundColor: colors.surfaceContainerLow }]}>
                <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                  {t('tasmee.attentionChip')}
                </AppText>
              </View>
            </View>
            {attention.length === 0 ? (
              <View style={[styles.card, styles.row, { backgroundColor: colors.secondaryContainer, borderColor: colors.border }]} testID="tasmee-attention-empty">
                <Icon name="verified" size={22} color={colors.onSecondaryContainer} />
                <AppText variant="bodyMd" color={colors.onSecondaryContainer} style={styles.shrink}>
                  {t('tasmee.attentionEmpty')}
                </AppText>
              </View>
            ) : (
              attention.map(a => {
                const key = verseKey(a.verseId);
                const repeated = a.reviewCount > 1;
                return (
                  <View
                    key={a.verseId}
                    style={[styles.card, { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.border }]}
                    testID={`tasmee-attention-${key.surah}-${key.ayah}`}
                  >
                    <View style={styles.tags}>
                      <View style={[styles.chip, { backgroundColor: colors.secondaryContainer }]}>
                        <AppText variant="labelMd" color={colors.onSecondaryContainer}>
                          {t('tasmee.attentionRef', { name: surah(key.surah).nameArabic, n: num(key.ayah) })}
                        </AppText>
                      </View>
                      <View style={[styles.chip, { backgroundColor: repeated ? colors.errorContainer : colors.tertiaryFixed }]}>
                        <AppText variant="labelMd" color={repeated ? colors.onErrorContainer : colors.tertiary}>
                          {repeated ? t('tasmee.tagRepeated') : t('tasmee.tagNeedsWork')}
                        </AppText>
                      </View>
                    </View>
                    <AppText variant="quranDisplayMobile" color={colors.primary} style={styles.ayah}>
                      {splitBasmala(a.verseId).rest}
                    </AppText>
                    <View style={styles.between}>
                      <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.shrink}>
                        {repeated
                          ? t('tasmee.repeatedBody', { sessions: countLabel(t, 'session', a.reviewCount) })
                          : t('tasmee.lastReview', { ago: agoLabel(t, a.lastAt, now) })}
                      </AppText>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => review(a.verseId)}
                        style={[styles.reviewButton, { backgroundColor: colors.primaryContainer }]}
                        testID={`tasmee-review-${key.surah}-${key.ayah}`}
                      >
                        <Icon name="play_arrow" size={18} color={colors.onPrimary} filled />
                        <AppText variant="labelMd" color={colors.onPrimary}>
                          {t('tasmee.reviewAyah')}
                        </AppText>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function HeroStat({ icon, label, value, testID }: { icon: 'menu_book' | 'schedule'; label: string; value: string; testID: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.heroStat}>
      <Icon name={icon} size={20} color={colors.tertiaryFixed} />
      <View style={styles.shrink}>
        <AppText variant="labelMd" color={colors.onPrimaryContainer}>
          {label}
        </AppText>
        <AppText variant="bodyLg" color={colors.onPrimary} testID={testID}>
          {value}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, gap: spacing.md, paddingBottom: spacing.xl },
  shrink: { flex: 1, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  hero: { borderRadius: radii.xl, padding: spacing.lg, gap: spacing.md, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  heroStats: { flexDirection: 'row', gap: spacing.sm },
  heroStat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, padding: spacing.sm, backgroundColor: 'rgba(0,0,0,0.12)' },
  segment: { flexDirection: 'row', borderRadius: radii.full, padding: 3 },
  segmentItem: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.full },
  card: { borderRadius: radii.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.sm },
  noTimes: { paddingVertical: spacing.md },
  bars: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
  barColumn: { flex: 1, alignItems: 'center', gap: spacing.xs },
  barTrack: { width: 18, height: BAR_HEIGHT, borderRadius: 9, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 9 },
  goalRow: { flexDirection: 'row', gap: spacing.sm },
  goalCard: { flex: 1, borderRadius: radii.lg, padding: spacing.md, gap: spacing.xs },
  goalIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: radii.full },
  ayah: { textAlign: 'right', writingDirection: 'rtl' },
  reviewButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.full },
});
