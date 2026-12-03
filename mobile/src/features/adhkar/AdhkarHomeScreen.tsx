import React, { useMemo } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import { currentTarget, selectedDhikr, todaysTotals, useTasbeeh } from '../tasbeeh/tasbeehStore';
import { DAILY_CATEGORIES, type Wird, itemCount } from './adhkarData';
import { dayPercent, emphasisedWird, todaysWird, wirdItems, wirdPercent } from './adhkarModel';
import { useAdhkar } from './adhkarStore';
import { num, useCountText } from './adhkarText';

/**
 * Screen 10, the Adhkar tab (design/mobile/screens/10-adhkar-home). Today's wird progress, the morning and evening
 * cards (Hisn al-Muslim's "أذكار الصباح والمساء", ADR-036), the Hisn al-Muslim entry, the Tasbeeh card and the
 * daily categories. The "فضل الذكر" hadith card waits for a sourced, graded text (D-16 follow-up), as on 24.
 */
export function AdhkarHomeScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const countText = useCountText();
  const stored = useAdhkar(s => s.wird);
  const wird = todaysWird(stored);
  const percent = dayPercent(wird);
  const emphasised = emphasisedWird(wird);
  const total = wirdItems().length;

  const statusLine = (which: Wird) => {
    const p = wirdPercent(wird[which]);
    const status = p === 100 ? t('adhkar.statusDone') : p === 0 ? t('adhkar.statusNotStarted') : t('adhkar.statusInProgress');
    return t('adhkar.dayLine', { wird: t(`adhkar.${which}`), status, percent: num(p) });
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="adhkar-home">
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.row, styles.shrink]}>
          <Image source={require('../../assets/images/noor-emblem.png')} style={styles.logo} resizeMode="contain" />
          <View style={styles.shrink}>
            <AppText variant="headlineSm" color={colors.primary} numberOfLines={1}>
              {t('adhkar.title')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
              {t('adhkar.subtitle')}
            </AppText>
          </View>
        </View>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('adhkar.remindersA11y')}
            onPress={() =>
              navigation.navigate('Pending', {
                title: t('adhkar.remindersA11y'),
                phase: 3,
                designRef: '15-adhkar-reminder-settings',
              })
            }
            style={styles.iconButton}
          >
            <Icon name="tune" size={24} color={colors.primary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.account')}
            onPress={() => navigation.navigate('Main', { screen: 'Profile' } as never)}
            style={styles.iconButton}
          >
            <Icon name="account_circle" size={30} color={colors.secondary} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Today's wird */}
        <View style={[styles.card, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]} testID="adhkar-day">
          <View style={styles.between}>
            <View style={styles.row}>
              <Icon name="spa" size={20} color={colors.secondary} />
              <AppText variant="headlineSm" color={colors.primary}>
                {t('adhkar.dayTitle')}
              </AppText>
            </View>
            <View style={[styles.pill, { backgroundColor: colors.tertiaryFixed }]}>
              <AppText variant="labelMd" color={colors.onTertiaryContainer} testID="adhkar-day-percent">
                {t('adhkar.dayPercent', { percent: num(percent) })}
              </AppText>
            </View>
          </View>
          <View style={[styles.track, { backgroundColor: colors.surfaceContainerHigh }]}>
            <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.primary }]} />
          </View>
          <View style={styles.between}>
            {(['morning', 'evening'] as const).map(which => {
              const done = wirdPercent(wird[which]) === 100;
              return (
                <View key={which} style={[styles.rowXs, styles.shrink]}>
                  <Icon name={done ? 'check_circle' : 'schedule'} size={14} color={done ? colors.secondary : colors.onSurfaceVariant} />
                  <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1} style={styles.shrink}>
                    {statusLine(which)}
                  </AppText>
                </View>
              );
            })}
          </View>
        </View>

        {/* Morning / evening */}
        <View style={styles.twoUp}>
          {(['morning', 'evening'] as const).map(which => {
            const dark = which === emphasised;
            const done = wirdPercent(wird[which]) === 100;
            const fg = dark ? colors.onPrimary : colors.primary;
            return (
              <Pressable
                key={which}
                accessibilityRole="button"
                onPress={() => navigation.navigate('AdhkarReader', { wird: which })}
                style={[
                  styles.wirdCard,
                  styles.shadow,
                  { backgroundColor: dark ? colors.primary : colors.surfaceContainerLowest },
                ]}
                testID={`wird-${which}`}
              >
                <View style={styles.between}>
                  <View style={[styles.wirdIcon, dark ? styles.onDarkTint : { backgroundColor: colors.secondaryContainer }]}>
                    <Icon name={which === 'morning' ? 'wb_sunny' : 'bedtime'} size={22} color={dark ? colors.tertiaryFixed : colors.secondary} />
                  </View>
                  <View style={[styles.pill, { backgroundColor: dark ? colors.tertiaryFixedDim : colors.secondaryContainer }]}>
                    <AppText variant="labelMd" color={dark ? colors.primary : colors.onSecondaryContainer}>
                      {countText('dhikr', total)}
                    </AppText>
                  </View>
                </View>
                <View>
                  <AppText variant="headlineSm" color={fg}>
                    {t(`adhkar.${which}`)}
                  </AppText>
                  <AppText variant="labelMd" color={dark ? colors.secondaryContainer : colors.onSurfaceVariant}>
                    {t(`adhkar.${which}Tagline`)}
                  </AppText>
                </View>
                <View
                  style={[
                    styles.wirdButton,
                    { backgroundColor: dark ? colors.tertiaryFixed : colors.surfaceContainerHigh },
                  ]}
                >
                  {done ? <Icon name="done_all" size={16} color={colors.primary} /> : null}
                  <AppText variant="labelMd" color={colors.primary}>
                    {done ? t('adhkar.review') : t('adhkar.read')}
                  </AppText>
                  {done ? null : <Icon name="arrow_back" size={16} color={colors.primary} />}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Hisn al-Muslim */}
        <View style={[styles.card, { backgroundColor: colors.surfaceContainerLow }]}>
          <View style={styles.rowTop}>
            <View style={[styles.hisnIcon, { backgroundColor: colors.primary }]}>
              <Icon name="auto_stories" size={26} color={colors.tertiaryFixed} />
            </View>
            <View style={[styles.shrink, styles.gapXs]}>
              <View style={styles.rowXs}>
                <AppText variant="headlineSm" color={colors.primary}>
                  {t('adhkar.hisnTitle')}
                </AppText>
                <View style={[styles.pill, { backgroundColor: colors.tertiaryFixed }]}>
                  <AppText variant="labelMd" color={colors.onTertiaryContainer}>
                    {t('adhkar.hisnBadge')}
                  </AppText>
                </View>
              </View>
              <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                {t('adhkar.hisnBody')}
              </AppText>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('HisnIndex')}
            style={[styles.browse, { backgroundColor: colors.primary }]}
            testID="adhkar-browse"
          >
            <AppText variant="labelMd" color={colors.onPrimary}>
              {t('adhkar.hisnBrowse')}
            </AppText>
            <Icon name="arrow_back" size={16} color={colors.onPrimary} />
          </Pressable>
        </View>

        <TasbeehCard />

        {/* Daily categories */}
        <View style={styles.between}>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('adhkar.categoriesTitle')}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('adhkar.categoriesCount', { n: num(DAILY_CATEGORIES.length + 1) })}
          </AppText>
        </View>
        <View style={styles.grid}>
          {DAILY_CATEGORIES.map(c => (
            <Pressable
              key={c.key}
              accessibilityRole="button"
              onPress={() =>
                navigation.navigate('AdhkarChapter', { chapterIds: c.chapterIds, title: t(`adhkar.categories.${c.key}.title`) })
              }
              style={[styles.tile, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}
              testID={`category-${c.key}`}
            >
              <View style={styles.between}>
                <View style={[styles.tileIcon, { backgroundColor: colors.surfaceContainer }]}>
                  <Icon name={c.icon} size={20} color={colors.primary} />
                </View>
                <View style={[styles.countBubble, { backgroundColor: colors.surfaceContainer }]}>
                  <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                    {num(itemCount(c.chapterIds))}
                  </AppText>
                </View>
              </View>
              <AppText variant="bodyLg" color={colors.primary} numberOfLines={1} style={styles.tileTitle}>
                {t(`adhkar.categories.${c.key}.title`)}
              </AppText>
              <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
                {t(`adhkar.categories.${c.key}.subtitle`)}
              </AppText>
            </Pressable>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('HisnIndex')}
          style={[styles.misc, { backgroundColor: colors.surfaceContainerLow }]}
          testID="category-misc"
        >
          <View style={[styles.row, styles.shrink]}>
            <View style={[styles.tileIcon, { backgroundColor: colors.surfaceContainerLowest }]}>
              <Icon name="interests" size={20} color={colors.primary} />
            </View>
            <View style={styles.shrink}>
              <AppText variant="bodyLg" color={colors.primary}>
                {t('adhkar.miscTitle')}
              </AppText>
              <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1}>
                {t('adhkar.miscSubtitle')}
              </AppText>
            </View>
          </View>
          <Icon name="chevron_left" size={22} color={colors.onSurfaceVariant} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const RING = 72;
const R = 30;
const C = 2 * Math.PI * R;

/** The Tasbeeh card: the dhikr currently selected on 24, its target and today's count. Opens screen 24. */
function TasbeehCard() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const customs = useTasbeeh(s => s.customs);
  const selectedId = useTasbeeh(s => s.selectedId);
  const targets = useTasbeeh(s => s.targets);
  const harvest = useTasbeeh(s => s.harvest);
  const dhikr = selectedDhikr({ customs, selectedId });
  const target = currentTarget({ customs, selectedId, targets });
  const today = todaysTotals(harvest)[dhikr.id] ?? 0;
  const progress = useMemo(() => (target === 'open' ? 0 : Math.min(1, today / target)), [target, today]);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => navigation.navigate('Tasbeeh')}
      style={[styles.card, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}
      testID="adhkar-tasbeeh"
    >
      <View style={styles.row}>
        <View style={[styles.tileIcon, { backgroundColor: colors.secondaryContainer }]}>
          <Icon name="counter_3" size={20} color={colors.secondary} />
        </View>
        <View>
          <AppText variant="bodyLg" color={colors.primary}>
            {t('adhkar.tasbeehTitle')}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('adhkar.tasbeehSubtitle')}
          </AppText>
        </View>
      </View>
      <View style={[styles.tasbeehInner, { backgroundColor: colors.surfaceContainerLow }]}>
        <View style={[styles.shrink, styles.gapXs]}>
          <AppText variant="quranDisplayMobile" color={colors.primary} numberOfLines={2}>
            {dhikr.text}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {target === 'open' ? t('adhkar.tasbeehOpen') : t('adhkar.tasbeehGoal', { target: num(target) })}
          </AppText>
        </View>
        <View style={styles.ringBox}>
          <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
            <Circle cx={RING / 2} cy={RING / 2} r={R + 4} fill={colors.primary} />
            <Circle
              cx={RING / 2}
              cy={RING / 2}
              r={R}
              stroke={colors.tertiaryFixed}
              strokeWidth={3}
              fill="none"
              strokeDasharray={`${C} ${C}`}
              strokeDashoffset={C * (1 - progress)}
              strokeLinecap="round"
              transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
            />
          </Svg>
          <AppText variant="headlineSm" color={colors.onPrimary} testID="adhkar-tasbeeh-count">
            {num(today)}
          </AppText>
          <AppText variant="labelMd" color={colors.secondaryContainer} style={styles.ringUnit}>
            {t('adhkar.tasbeehUnit')}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    height: 64,
    paddingHorizontal: spacing.margin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: { width: 32, height: 32 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.margin, paddingBottom: spacing.xl * 2, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  gapXs: { gap: spacing.xs },
  card: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.md },
  shadow: {
    shadowColor: 'rgb(23, 60, 50)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  pill: { borderRadius: radii.full, paddingHorizontal: spacing.sm + 2, paddingVertical: 2 },
  track: { height: 8, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
  twoUp: { flexDirection: 'row', gap: spacing.md },
  wirdCard: { flex: 1, borderRadius: radii.lg, padding: spacing.md, gap: spacing.md, minHeight: 190, justifyContent: 'space-between' },
  onDarkTint: { backgroundColor: 'rgba(255,255,255,0.12)' },
  wirdIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  wirdButton: {
    height: 40,
    borderRadius: radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  hisnIcon: { width: 52, height: 52, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  browse: {
    alignSelf: 'flex-start',
    height: 40,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  tasbeehInner: { borderRadius: radii.md, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ringBox: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ringUnit: { fontSize: 10, lineHeight: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { width: '47.5%', borderRadius: radii.lg, padding: spacing.md, gap: 2, flexGrow: 1 },
  tileIcon: { width: 40, height: 40, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  countBubble: { minWidth: 26, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { marginTop: spacing.sm },
  misc: {
    borderRadius: radii.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
