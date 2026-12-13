import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import Svg, { Circle } from 'react-native-svg';
import { fonts, palette, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { arabicDigits } from '../home/homeModel';
import { PAGE_COUNT, pageOf, pageVerses, surah, verseKey } from './quranData';
import { useQuran } from './quranStore';
import { MAX_WIRD, averageMinutes, expectedFinish, lastWeek, pagesRead, readingStreak, useReadingLog } from './readingLog';

const num = (n: number) => arabicDigits(String(n));
/** The khatmah card is dark emerald in both themes, so it keeps the design's (light) roles. */
const c = palette.light;
const RING = { size: 108, stroke: 10 };
/** Marks of each kind shown here. */
const MARKS = 4;

const weekday = new Intl.DateTimeFormat('ar-u-ca-gregory-nu-arab', { weekday: 'long' });
const dayMonth = new Intl.DateTimeFormat('ar-u-ca-gregory-nu-arab', { day: 'numeric', month: 'long' });

/**
 * Screen 25, the Quran journey (design/mobile/screens/25-my-quran-journey), from what the Mushaf reader recorded on this
 * phone. The khatmah needs no setting up: it is the different pages read, in any order, until all 604. Hidden
 * (UI_MAPPING §5.5): the hadith and the daily tip (no verified source), naming a khatmah and its target date (no design
 * to set them), kinds of marks, and sharing.
 */
export function JourneyScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { days, timeMs, sessions, khatmah, wird, setWird } = useReadingLog();
  const last = useQuran(s => s.history[0]);
  const bookmarkedPages = useQuran(s => s.bookmarkedPages);
  const savedVerses = useQuran(s => s.savedVerses);

  const done = khatmah.pages.length;
  const percent = Math.floor((done / PAGE_COUNT) * 100);
  const finish = expectedFinish(days, PAGE_COUNT - done);
  const week = lastWeek(days);
  const today = week[week.length - 1].pages;
  const left = Math.max(0, wird - today);
  const streak = readingStreak(days);
  const average = averageMinutes(timeMs);
  const radius = (RING.size - RING.stroke) / 2;
  const around = 2 * Math.PI * radius;
  const card = { backgroundColor: colors.surfaceCard };

  const marks = [
    ...[...bookmarkedPages].reverse().slice(0, MARKS).map(page => ({ kind: 'page' as const, page, verseId: pageVerses(page)[0] })),
    ...[...savedVerses].reverse().slice(0, MARKS).map(verseId => ({ kind: 'verse' as const, page: pageOf(verseId), verseId })),
  ];

  const heading = (icon: IconName, title: string, trailing?: React.ReactNode) => (
    <View style={styles.between}>
      <View style={[styles.rowXs, styles.shrink]}>
        <Icon name={icon} size={20} color={colors.secondary} />
        <AppText variant="headlineSm" color={colors.primary} style={styles.shrink}>
          {title}
        </AppText>
      </View>
      {trailing}
    </View>
  );

  const stat = (icon: IconName, value: number, label: string, testID: string) => (
    <View style={[styles.stat, card]} testID={testID}>
      <View style={[styles.statIcon, { backgroundColor: colors.secondaryContainer }]}>
        <Icon name={icon} size={20} color={colors.onSecondaryContainer} />
      </View>
      <AppText variant="headlineLg" color={colors.primary} style={styles.bold}>
        {num(value)}
      </AppText>
      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
        {label}
      </AppText>
    </View>
  );

  const step = (icon: IconName, label: string, to: number, testID: string) => {
    const disabled = to < 1 || to > MAX_WIRD;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={() => setWird(to)} hitSlop={6} style={[styles.step, { backgroundColor: colors.surfaceContainer }]} testID={testID}>
        <Icon name={icon} size={18} color={disabled ? colors.outlineVariant : colors.primary} />
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="journey-screen">
      <DetailHeader title={t('journey.title')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.khatmah}>
          <View style={styles.between}>
            <View style={styles.khatmahPill}>
              <View style={styles.dot} />
              <AppText variant="labelMd" color={c.tertiaryFixed}>
                {t('journey.current')}
              </AppText>
            </View>
            {khatmah.completed > 0 && (
              <AppText variant="labelMd" color={c.onPrimaryContainer} testID="journey-completed">
                {t('journey.completed', { n: num(khatmah.completed) })}
              </AppText>
            )}
          </View>
          <View style={styles.khatmahBody}>
            <View style={styles.ring}>
              <Svg width={RING.size} height={RING.size}>
                <Circle cx={RING.size / 2} cy={RING.size / 2} r={radius} stroke="rgba(128, 167, 153, 0.2)" strokeWidth={RING.stroke} fill="none" />
                {done > 0 && (
                  <Circle
                    cx={RING.size / 2}
                    cy={RING.size / 2}
                    r={radius}
                    stroke={c.tertiaryFixed}
                    strokeWidth={RING.stroke}
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={`${(done / PAGE_COUNT) * around} ${around}`}
                    transform={`rotate(-90 ${RING.size / 2} ${RING.size / 2})`}
                  />
                )}
              </Svg>
              <View style={styles.ringText} pointerEvents="none">
                <AppText variant="headlineSm" color={c.onPrimary} style={styles.bold} testID="journey-percent">
                  {t('tasmee.percent', { n: num(percent) })}
                </AppText>
                <AppText variant="labelMd" color={c.onPrimaryContainer}>
                  {t('journey.complete')}
                </AppText>
              </View>
            </View>
            <View style={styles.khatmahFacts}>
              <AppText variant="bodyLg" color={c.onPrimary} testID="journey-pages">
                {t('journey.pagesOf', { n: num(done), total: num(PAGE_COUNT) })}
              </AppText>
              <View style={styles.rowXs}>
                <Icon name="event_available" size={16} color={c.tertiaryFixed} />
                <AppText variant="labelMd" color={c.onPrimaryContainer} style={styles.shrink} testID="journey-finish">
                  {finish ? t('journey.finish', { date: dayMonth.format(finish) }) : t('journey.finishUnknown')}
                </AppText>
              </View>
              {last && (
                <View style={styles.rowXs}>
                  <Icon name="bookmark" size={16} color={c.tertiaryFixed} />
                  <AppText variant="labelMd" color={c.onPrimaryContainer} style={styles.shrink}>
                    {t('quran.verseRef', { name: surah(verseKey(last.verseId).surah).nameArabic, n: num(verseKey(last.verseId).ayah) })}
                  </AppText>
                </View>
              )}
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('MushafReader', last ? { page: last.page, verseId: last.verseId } : { page: 1 })}
            style={[styles.continue, { backgroundColor: c.tertiaryFixed }]}
            testID="journey-continue">
            <Icon name="play_arrow" size={22} filled color="#251a00" />
            <AppText variant="headlineSm" color="#251a00">
              {last ? t('journey.continue', { n: num(last.page) }) : t('journey.begin')}
            </AppText>
          </Pressable>
        </View>

        <View style={styles.section}>
          {heading(
            'calendar_month',
            t('journey.habit'),
            <AppText variant="labelMd" color={colors.secondary} testID="journey-streak">
              {t('journey.streak', { n: num(streak) })}
            </AppText>,
          )}
          <View style={[styles.habit, { backgroundColor: colors.surfaceContainer }]}>
            <View style={styles.week}>
              {week.map((day, i) => {
                const isToday = i === week.length - 1;
                const read = day.pages > 0;
                const name = isToday ? t('quran.today') : weekday.format(day.date);
                return (
                  <View key={day.date.getTime()} accessible accessibilityLabel={t('journey.dayA11y', { day: name, n: num(day.pages) })} style={styles.day}>
                    <AppText variant="labelMd" color={isToday ? colors.primary : colors.onSurfaceVariant} numberOfLines={1} style={styles.dayName}>
                      {name}
                    </AppText>
                    <View style={[styles.dayDot, { backgroundColor: isToday ? colors.secondaryContainer : read ? colors.primaryAction : colors.surfaceContainerHighest }]}>
                      {isToday ? (
                        <AppText variant="labelMd" color={colors.onSecondaryContainer}>
                          {num(day.pages)}
                        </AppText>
                      ) : (
                        read && <Icon name="check" size={18} color={palette.light.onPrimary} />
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
            <View style={[styles.wird, card]}>
              <View style={styles.between}>
                <View style={styles.rowXs}>
                  <Icon name="task_alt" size={20} color={colors.secondary} />
                  <AppText variant="bodyLg" color={colors.primary} style={styles.semiBold}>
                    {t('journey.wird')}
                  </AppText>
                </View>
                <View style={styles.rowXs}>
                  {step('add', t('journey.more'), wird + 1, 'journey-wird-more')}
                  <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="journey-wird">
                    {t('journey.wirdOf', { n: num(today), total: num(wird) })}
                  </AppText>
                  {step('remove', t('journey.less'), wird - 1, 'journey-wird-less')}
                </View>
              </View>
              <View style={[styles.track, { backgroundColor: colors.surfaceContainerHighest }]}>
                <View style={[styles.fill, { width: `${Math.min(100, (today / wird) * 100)}%`, backgroundColor: colors.secondary }]} />
              </View>
              <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="journey-wird-left">
                {left === 0 ? t('journey.wirdDone') : t('journey.wirdLeft', { n: num(left) })}
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          {heading('insights', t('journey.stats'))}
          <View style={styles.row}>
            {stat('menu_book', pagesRead(days), t('profile.statPages'), 'journey-stat-pages')}
            {stat('schedule', sessions, t('journey.sessions'), 'journey-stat-sessions')}
          </View>
          {average !== null && (
            <View style={[styles.average, { backgroundColor: colors.surfaceContainerLow }]} testID="journey-average">
              <View style={[styles.averageIcon, { backgroundColor: colors.primaryAction }]}>
                <Icon name="self_improvement" size={24} color={palette.light.onPrimary} />
              </View>
              <View style={styles.flex}>
                <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                  {t('journey.average')}
                </AppText>
                <AppText variant="headlineSm" color={colors.primary}>
                  {t('journey.minutes', { n: num(average) })}
                </AppText>
              </View>
            </View>
          )}
        </View>

        <View style={styles.section}>
          {heading(
            'bookmarks',
            t('journey.marks'),
            savedVerses.length > 0 && (
              <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Saved', { tab: 'verses' })} hitSlop={10} testID="journey-all-marks">
                <AppText variant="labelMd" color={colors.secondary}>
                  {t('shorts.showAll')}
                </AppText>
              </Pressable>
            ),
          )}
          {marks.length === 0 && (
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} testID="journey-no-marks">
              {t('journey.noMarks')}
            </AppText>
          )}
          {marks.map(m => {
            const key = verseKey(m.verseId);
            return (
              <Pressable key={`${m.kind}-${m.verseId}`} accessibilityRole="button" onPress={() => navigation.navigate('MushafReader', m.kind === 'verse' ? { page: m.page, verseId: m.verseId } : { page: m.page })} style={[styles.mark, card]} testID={`journey-mark-${m.kind}-${m.kind === 'page' ? m.page : m.verseId}`}>
                <View style={[styles.markIcon, { backgroundColor: colors.surfaceContainer }]}>
                  <Icon name={m.kind === 'page' ? 'menu_book' : 'bookmark'} size={20} color={colors.secondary} />
                </View>
                <View style={styles.flex}>
                  <View style={styles.rowXs}>
                    <AppText variant="bodyLg" color={colors.primary} style={styles.semiBold}>
                      {t('quran.surahName', { name: surah(key.surah).nameArabic })}
                    </AppText>
                    <View style={[styles.kind, { backgroundColor: colors.surfaceContainer }]}>
                      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                        {t(m.kind === 'page' ? 'journey.pageMark' : 'journey.verseMark')}
                      </AppText>
                    </View>
                  </View>
                  <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                    {m.kind === 'page' ? t('quran.page', { n: num(m.page) }) : t('journey.verseAt', { n: num(key.ayah), page: num(m.page) })}
                  </AppText>
                </View>
                <Icon name="chevron_left" size={20} color={colors.onSurfaceVariant} />
              </Pressable>
            );
          })}
        </View>

        <AppText variant="labelMd" color={colors.outline} align="center">
          {t('journey.about')}
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  bold: { fontFamily: fonts.uiBold },
  semiBold: { fontFamily: fonts.uiSemiBold },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl, gap: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.sm },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  section: { gap: 12 },
  khatmah: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.md, backgroundColor: c.primaryContainer },
  khatmahPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radii.full, paddingHorizontal: 12, paddingVertical: spacing.xs, backgroundColor: 'rgba(182, 155, 93, 0.2)' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.tertiaryFixed },
  khatmahBody: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.md, padding: spacing.md, backgroundColor: 'rgba(0, 38, 29, 0.4)' },
  ring: { width: RING.size, height: RING.size, alignItems: 'center', justifyContent: 'center' },
  ringText: { position: 'absolute', alignItems: 'center' },
  khatmahFacts: { flex: 1, gap: spacing.sm },
  continue: { minHeight: 50, borderRadius: radii.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  habit: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.md },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: spacing.xs },
  dayName: { fontSize: 11 },
  dayDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  wird: { borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  step: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', flexDirection: 'row' },
  fill: { height: 8, borderRadius: 4 },
  stat: { flex: 1, borderRadius: radii.lg, padding: spacing.md, gap: spacing.xs, elevation: 1 },
  statIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  average: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.lg, padding: spacing.md },
  averageIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radii.md, padding: 12, elevation: 1 },
  markIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  kind: { borderRadius: radii.full, paddingHorizontal: 8, paddingVertical: 2 },
});
