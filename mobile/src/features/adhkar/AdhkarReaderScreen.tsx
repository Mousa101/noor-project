import React, { useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Vibration, View } from 'react-native';
import { type RouteProp, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../app/navigation/types';
import { fonts, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import { displayText } from './adhkarData';
import { FONT_STEPS, excerpt, isDone, resumeIndex, todaysWird, wirdItems, wirdPercent } from './adhkarModel';
import { useAdhkar } from './adhkarStore';
import { num, useCountText } from './adhkarText';

const RING = 220;
const RADIUS = 96;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * The morning (12) and evening (11) readers, one item at a time with tap-to-count. Both read Hisn al-Muslim's
 * "أذكار الصباح والمساء" (24 items, ADR-036); UI_MAPPING maps 11 as "same pattern as 12", so one layout (12's)
 * serves both with each design's title and icon. Hidden until the content exists: grading chip, virtue box,
 * audio (D-15), item bookmark and share (UI_MAPPING §5.5).
 */
export function AdhkarReaderScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const countText = useCountText();
  const { wird: which } = useRoute<RouteProp<RootStackParamList, 'AdhkarReader'>>().params;
  const items = wirdItems();
  const stored = useAdhkar(s => s.wird);
  const counts = todaysWird(stored)[which];
  const fontStep = useAdhkar(s => s.fontStep);
  const haptics = useAdhkar(s => s.haptics);
  const tapWird = useAdhkar(s => s.tapWird);
  const resetWirdItem = useAdhkar(s => s.resetWirdItem);
  const cycleFont = useAdhkar(s => s.cycleFont);
  const setHaptics = useAdhkar(s => s.setHaptics);

  const [index, setIndex] = useState(() => resumeIndex(counts, items));
  const [indexOpen, setIndexOpen] = useState(false);
  const item = items[index];
  const count = Math.min(counts[item.id] ?? 0, item.repeat);
  const done = count >= item.repeat;
  const percent = wirdPercent(counts, items);
  const morning = which === 'morning';
  const textSize = FONT_STEPS[fontStep] ?? FONT_STEPS[1];

  const onTap = () => {
    if (done) {
      return;
    }
    const { justCompleted } = tapWird(which, item.id, item.repeat);
    if (haptics) {
      Vibration.vibrate(justCompleted ? [0, 30, 40, 50] : 15);
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="adhkar-reader">
      <DetailHeader title={morning ? t('adhkar.readerMorningTitle') : t('adhkar.readerEveningTitle')} />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.between}>
          <View style={styles.row}>
            <View style={[styles.titleIcon, { backgroundColor: colors.secondaryContainer }]}>
              <Icon name={morning ? 'wb_twilight' : 'bedtime'} size={18} color={colors.secondary} />
            </View>
            <AppText variant="headlineSm" color={colors.primary}>
              {t(`adhkar.${which}`)}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('adhkar.fontA11y')}
            onPress={cycleFont}
            style={[styles.roundButton, { backgroundColor: colors.surfaceContainer }]}
            testID="reader-font"
          >
            <AppText variant="labelNumeric" color={colors.primary}>
              AA
            </AppText>
          </Pressable>
        </View>

        {/* Progress */}
        <View style={[styles.progressCard, { backgroundColor: colors.surfaceContainerLow }]}>
          <View style={styles.between}>
            <AppText variant="labelMd" color={colors.secondary} testID="reader-position">
              {t('adhkar.readerProgress', { index: num(index + 1), total: num(items.length) })}
              {' • '}
              {morning ? t('adhkar.readerGreetingMorning') : t('adhkar.readerGreetingEvening')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="reader-percent">
              {`${num(percent)}٪`}
            </AppText>
          </View>
          <View style={[styles.track, { backgroundColor: colors.surfaceContainerHigh }]}>
            <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.primary }]} />
          </View>
        </View>

        {/* Text */}
        <View style={[styles.textCard, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}>
          <AppText
            variant="quranDisplayMobile"
            color={colors.primary}
            style={[styles.dhikrText, { fontSize: textSize, lineHeight: Math.round(textSize * 2.1) }]}
            testID="reader-text"
          >
            {displayText(item.text)}
          </AppText>
        </View>

        {/* Counter */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('adhkar.tapA11y', { current: num(count), repeat: num(item.repeat) })}
          onPress={onTap}
          style={[styles.disc, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}
          testID="reader-tap"
        >
          <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
            <Circle cx={RING / 2} cy={RING / 2} r={RADIUS} stroke={colors.surfaceContainerHigh} strokeWidth={8} fill="none" />
            <Circle
              cx={RING / 2}
              cy={RING / 2}
              r={RADIUS}
              stroke={colors.tertiaryFixedDim}
              strokeWidth={8}
              fill="none"
              strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              strokeDashoffset={CIRCUMFERENCE * (1 - count / item.repeat)}
              strokeLinecap="round"
              transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
            />
          </Svg>
          {done ? (
            <>
              <Icon name="check_circle" size={36} filled color={colors.secondary} />
              <AppText variant="bodyLg" color={colors.secondary} testID="reader-done">
                {t('adhkar.repeatDone')}
              </AppText>
            </>
          ) : (
            <>
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('adhkar.repeatRequired')}
              </AppText>
              <View style={styles.countRow}>
                <AppText variant="headlineXl" color={colors.primary} testID="reader-count">
                  {num(count)}
                </AppText>
                <AppText variant="headlineSm" color={colors.onSurfaceVariant}>
                  {` / ${num(item.repeat)}`}
                </AppText>
              </View>
              <AppText variant="labelMd" color={colors.secondary}>
                {t('adhkar.tapToCount')}
              </AppText>
            </>
          )}
        </Pressable>

        <View style={styles.between}>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: haptics }}
            onPress={() => setHaptics(!haptics)}
            style={[styles.smallChip, { backgroundColor: colors.surfaceContainerLow }]}
            testID="reader-haptics"
          >
            <Icon name="vibration" size={16} color={haptics ? colors.primary : colors.onSurfaceVariant} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {haptics ? t('adhkar.hapticsOn') : t('adhkar.hapticsOff')}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => resetWirdItem(which, item.id)}
            style={[styles.smallChip, { backgroundColor: colors.surfaceContainerLow }]}
            testID="reader-reset"
          >
            <Icon name="restart_alt" size={16} color={colors.onSurfaceVariant} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('adhkar.restart')}
            </AppText>
          </Pressable>
        </View>

        {/* Previous / next */}
        <View style={styles.twoUp}>
          <Pressable
            accessibilityRole="button"
            disabled={index === 0}
            onPress={() => setIndex(i => Math.max(0, i - 1))}
            style={[styles.navButton, { backgroundColor: colors.surfaceContainer }, index === 0 && styles.disabled]}
            testID="reader-prev"
          >
            <Icon name="arrow_forward" size={18} color={colors.primary} />
            <AppText variant="bodyLg" color={colors.primary}>
              {t('adhkar.previous')}
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={index === items.length - 1}
            onPress={() => setIndex(i => Math.min(items.length - 1, i + 1))}
            style={[
              styles.navButton,
              { backgroundColor: colors.primary },
              index === items.length - 1 && styles.disabled,
            ]}
            testID="reader-next"
          >
            <AppText variant="bodyLg" color={colors.onPrimary}>
              {t('adhkar.next')}
            </AppText>
            <Icon name="arrow_back" size={18} color={colors.onPrimary} />
          </Pressable>
        </View>

        {/* Index bar */}
        <Pressable
          accessibilityRole="button"
          onPress={() => setIndexOpen(true)}
          style={[styles.indexBar, { backgroundColor: colors.surfaceContainerLow }]}
          testID="reader-index"
        >
          <View style={[styles.row, styles.shrink]}>
            <Icon name="format_list_bulleted" size={20} color={colors.primary} />
            <AppText variant="labelMd" color={colors.primary} numberOfLines={1} style={styles.shrink}>
              {t(morning ? 'adhkar.readerIndexMorning' : 'adhkar.readerIndexEvening', {
                label: countText('dhikr', items.length),
              })}
            </AppText>
          </View>
          <View style={styles.row}>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {`${num(index + 1)}/${num(items.length)}`}
            </AppText>
            <Icon name="expand_less" size={20} color={colors.onSurfaceVariant} />
          </View>
        </Pressable>
      </ScrollView>

      <Modal visible={indexOpen} transparent animationType="slide" onRequestClose={() => setIndexOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setIndexOpen(false)} accessibilityLabel={t('adhkar.close')} />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]} testID="reader-index-sheet">
          <View style={styles.between}>
            <View>
              <AppText variant="headlineSm" color={colors.primary}>
                {t('adhkar.indexSheetTitle')}
              </AppText>
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('adhkar.indexSheetHint')}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('adhkar.close')}
              onPress={() => setIndexOpen(false)}
              style={[styles.roundButton, { backgroundColor: colors.surfaceContainer }]}
            >
              <Icon name="close" size={20} color={colors.primary} />
            </Pressable>
          </View>
          <FlatList
            data={items}
            keyExtractor={i => String(i.id)}
            contentContainerStyle={styles.sheetList}
            renderItem={({ item: row, index: i }) => {
              const rowDone = isDone(row, counts);
              const current = i === index;
              const times = countText('times', row.repeat);
              return (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setIndex(i);
                    setIndexOpen(false);
                  }}
                  style={[
                    styles.sheetRow,
                    { backgroundColor: current ? colors.secondaryContainer : colors.surfaceContainerLowest },
                  ]}
                  testID={`reader-row-${i + 1}`}
                >
                  <View
                    style={[
                      styles.rowBadge,
                      { backgroundColor: rowDone ? colors.secondary : current ? colors.primary : colors.surfaceContainer },
                    ]}
                  >
                    {rowDone ? (
                      <Icon name="check" size={16} color={colors.onPrimary} />
                    ) : (
                      <AppText variant="labelMd" color={current ? colors.onPrimary : colors.onSurfaceVariant}>
                        {num(i + 1)}
                      </AppText>
                    )}
                  </View>
                  <View style={styles.shrinkGrow}>
                    <AppText
                      variant="bodyMd"
                      color={colors.primary}
                      numberOfLines={1}
                      style={{ fontFamily: fonts.sacred }}
                    >
                      {excerpt(row.text)}
                    </AppText>
                    <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                      {rowDone ? t('adhkar.rowDone', { times }) : current ? t('adhkar.rowCurrent', { times }) : times}
                    </AppText>
                  </View>
                  {!current && <Icon name="chevron_left" size={18} color={colors.onSurfaceVariant} />}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, paddingBottom: spacing.xl, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  shrinkGrow: { flex: 1, gap: 2 },
  titleIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  roundButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  progressCard: { borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  track: { height: 6, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
  textCard: { borderRadius: radii.lg, padding: spacing.lg },
  dhikrText: { textAlign: 'justify', writingDirection: 'rtl' },
  shadow: {
    shadowColor: 'rgb(23, 60, 50)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  disc: {
    alignSelf: 'center',
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  countRow: { flexDirection: 'row', alignItems: 'baseline' },
  smallChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    height: 36,
  },
  twoUp: { flexDirection: 'row', gap: spacing.md },
  navButton: {
    flex: 1,
    height: 56,
    borderRadius: radii.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  disabled: { opacity: 0.5 },
  indexBar: {
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    maxHeight: '75%',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.margin,
    gap: spacing.md,
  },
  sheetList: { gap: spacing.sm, paddingBottom: spacing.lg },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.md, padding: spacing.md },
  rowBadge: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
