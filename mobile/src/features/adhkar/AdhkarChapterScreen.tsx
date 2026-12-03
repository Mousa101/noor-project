import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Vibration, View } from 'react-native';
import { type RouteProp, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../app/navigation/types';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import { type AdhkarItem, chapter, chapterItems, displayText } from './adhkarData';
import { FONT_STEPS } from './adhkarModel';
import { todaysChapterCounts, useAdhkar } from './adhkarStore';
import { num, useCountText } from './adhkarText';

const TOAST_MS = 2200;

/**
 * Screen 13, dhikr details (design/mobile/screens/13-dhikr-details), showing one Hisn al-Muslim chapter, or the
 * chapters of a daily category from 10 in turn. Breadcrumb, font size, favourite (with the design's toast), the
 * texts in the design's card, and the "التكرار المسنون" counter for each item said more than once.
 * Hidden until the content exists (UI_MAPPING §5.5): the explanation line, audio (D-15), takhrij and grading,
 * virtue and benefits, word meanings, "إضافة إلى وِردي اليومي" (D-27) and the share card.
 */
export function AdhkarChapterScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { chapterIds, title } = useRoute<RouteProp<RootStackParamList, 'AdhkarChapter'>>().params;
  const chapters = chapterIds.map(id => chapter(id)).filter(c => c !== undefined);
  const single = chapters.length === 1 ? chapters[0] : undefined;
  const heading = title ?? single?.title ?? '';
  const fontStep = useAdhkar(s => s.fontStep);
  const cycleFont = useAdhkar(s => s.cycleFont);
  const opened = useAdhkar(s => s.opened);
  const isFavourite = useAdhkar(s => (single ? s.favourites.includes(single.id) : false));
  const toggleFavourite = useAdhkar(s => s.toggleFavourite);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textSize = FONT_STEPS[fontStep] ?? FONT_STEPS[1];

  useEffect(() => {
    // "تمت قراءتها مؤخراً" lists chapters opened on their own, not every chapter of a daily category.
    if (chapterIds.length === 1) {
      opened(chapterIds[0]);
    }
  }, [chapterIds, opened]);
  useEffect(
    () => () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
    },
    [],
  );

  const onFavourite = () => {
    if (!single) {
      return;
    }
    const on = toggleFavourite(single.id);
    setToast(on ? t('adhkar.favouriteAdded') : t('adhkar.favouriteRemoved'));
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="adhkar-chapter">
      <DetailHeader title={t('adhkar.detailsTitle')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.between}>
          <View style={[styles.crumb, { backgroundColor: colors.surfaceContainerLow }]}>
            <Icon name="auto_stories" size={14} color={colors.secondary} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1} style={styles.shrink}>
              {t('adhkar.breadcrumb', { chapter: heading })}
            </AppText>
          </View>
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('adhkar.fontA11y')}
              onPress={cycleFont}
              style={styles.iconButton}
              testID="chapter-font"
            >
              <Icon name="format_size" size={20} color={colors.primary} />
            </Pressable>
            {single && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('adhkar.favouriteA11y')}
                accessibilityState={{ selected: isFavourite }}
                onPress={onFavourite}
                style={styles.iconButton}
                testID="chapter-favourite"
              >
                <Icon name="favorite" size={20} filled={isFavourite} color={isFavourite ? colors.tertiaryFixedDim : colors.primary} />
              </Pressable>
            )}
          </View>
        </View>

        <AppText variant="headlineSm" color={colors.primary} testID="chapter-title">
          {heading}
        </AppText>

        {chapters.map(c => (
          <View key={c.id} style={styles.gapMd}>
            {!single && (
              <AppText variant="bodyLg" color={colors.secondary}>
                {c.title}
              </AppText>
            )}
            <View style={[styles.textCard, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}>
              {chapterItems(c.id).map((item, i) => (
                <View key={item.id} style={styles.gapMd}>
                  {i > 0 && (
                    <AppText variant="bodyLg" color={colors.tertiaryFixedDim} align="center">
                      ۞
                    </AppText>
                  )}
                  <AppText
                    variant="quranDisplayMobile"
                    color={colors.primary}
                    style={[styles.text, { fontSize: textSize, lineHeight: Math.round(textSize * 2.1) }]}
                    testID={`item-${item.id}`}
                  >
                    {displayText(item.text)}
                  </AppText>
                  {item.repeat > 1 && <RepeatCounter item={item} />}
                </View>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>

      {toast && (
        <View style={[styles.toast, { backgroundColor: colors.primary }]} testID="chapter-toast">
          <Icon name="check_circle" size={18} color={colors.tertiaryFixed} />
          <AppText variant="bodyMd" color={colors.onPrimary}>
            {toast}
          </AppText>
        </View>
      )}
    </SafeAreaView>
  );
}

/** "التكرار المسنون": the repeat the source gives, with tap-to-count (today, on this device). */
function RepeatCounter({ item }: { item: AdhkarItem }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const countText = useCountText();
  const stored = useAdhkar(s => s.chapterCounts);
  const haptics = useAdhkar(s => s.haptics);
  const tap = useAdhkar(s => s.tapChapterItem);
  const count = Math.min(todaysChapterCounts(stored)[item.id] ?? 0, item.repeat);
  const done = count >= item.repeat;

  return (
    <View style={[styles.repeat, { backgroundColor: colors.surfaceContainerLow }]}>
      <View style={[styles.row, styles.shrink]}>
        <View style={[styles.repeatIcon, { backgroundColor: colors.secondaryContainer }]}>
          <Icon name="sync" size={18} color={colors.secondary} />
        </View>
        <View style={styles.shrink}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('adhkar.repeatSunnah')}
          </AppText>
          <AppText variant="bodyMd" color={colors.primary}>
            {t('adhkar.repeatSaid', { times: countText('times', item.repeat) })}
          </AppText>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('adhkar.tapA11y', { current: num(count), repeat: num(item.repeat) })}
        onPress={() => {
          if (done) {
            return;
          }
          const { justCompleted } = tap(item.id, item.repeat);
          if (haptics) {
            Vibration.vibrate(justCompleted ? [0, 30, 40, 50] : 15);
          }
        }}
        style={[styles.repeatButton, { backgroundColor: done ? colors.secondary : colors.primary }]}
        testID={`repeat-${item.id}`}
      >
        {done ? (
          <Icon name="check" size={20} color={colors.onPrimary} />
        ) : (
          <AppText variant="bodyMd" color={colors.onPrimary}>
            {`${num(count)} / ${num(item.repeat)}`}
          </AppText>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, paddingBottom: spacing.xl * 2, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  gapMd: { gap: spacing.md },
  crumb: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    flexShrink: 1,
  },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  textCard: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.md },
  text: { textAlign: 'justify', writingDirection: 'rtl' },
  shadow: {
    shadowColor: 'rgb(23, 60, 50)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  repeat: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderRadius: radii.md,
    padding: spacing.sm + 4,
  },
  repeatIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  repeatButton: { minWidth: 72, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  toast: {
    position: 'absolute',
    bottom: spacing.xl,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
});
