import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../shared/ui/Pressable';
import { type RouteProp, StackActions, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import type { RootStackParamList } from '../../app/navigation/types';
import { AppText } from '../../shared/ui/AppText';
import { Button } from '../../shared/ui/Button';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { juzOf, surah as findSurah, verseIdOf } from '../quran/quranData';
import { type Visibility, clampRange, wordsOf } from './tasmeeModel';
import { ayatLabel, num } from './tasmeeFormat';
import { useTasmee } from './tasmeeStore';

const PREVIEW_WORDS = 4;

/**
 * Screen 35, session setup (design/mobile/screens/35-tasmee-session-setup): the chosen surah (tap to choose
 * another on 34), the ayah range with steppers, and how the text is shown: hidden, gradual (the first word of
 * each ayah as a cue) or full. Hidden by ADR-040: "القراءة مع التتبع" (it needs voice tracking, a later task)
 * and the correction settings ("تنبيهات الأخطاء", "توقيت التصحيح"), since NOOR does not judge recitation.
 * With `purpose: 'repeat'` it sets the range of the repetition mode (39): the recitation style and visibility
 * sections do not apply there and are not shown, and the button reads "ابدأ التكرار".
 */
export function TasmeeSetupScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const params = useRoute<RouteProp<RootStackParamList, 'TasmeeSetup'>>().params;
  const lastSetup = useTasmee(s => s.lastSetup);
  const start = useTasmee(s => s.start);
  const purpose = params?.purpose ?? 'session';

  const surahNumber = params?.surah ?? lastSetup?.surah ?? 1;
  const s = findSurah(surahNumber);
  const initial = clampRange(surahNumber, params?.from ?? 1, params?.to ?? s.ayahCount);
  const [range, setRange] = useState(initial);
  // Choosing another surah on 34 comes back to this same route with new params.
  const { from: initialFrom, to: initialTo } = initial;
  useEffect(() => setRange({ from: initialFrom, to: initialTo }), [surahNumber, initialFrom, initialTo]);
  const [visibility, setVisibility] = useState<Visibility>(lastSetup?.visibility ?? 'hidden');
  const selected = range.to - range.from + 1;

  const change = (from: number, to: number) => setRange(clampRange(surahNumber, from, to));
  const preview = wordsOf(surahNumber, 1).slice(0, PREVIEW_WORDS).join(' ');
  const startShare = (range.from - 1) / s.ayahCount;
  const lengthShare = selected / s.ayahCount;

  const visibilities: { key: Visibility; icon: IconName; label: string }[] = [
    { key: 'hidden', icon: 'visibility_off', label: t('tasmee.hidden') },
    { key: 'gradual', icon: 'auto_awesome', label: t('tasmee.gradual') },
    { key: 'full', icon: 'visibility', label: t('tasmee.full') },
  ];

  const begin = () => {
    if (purpose === 'repeat') {
      // Back to the repetition screen with the new range (pushed if it was not open).
      navigation.dispatch(StackActions.popTo('TasmeeRepeat', { surah: surahNumber, from: range.from, to: range.to }));
      return;
    }
    start({ surah: surahNumber, from: range.from, to: range.to, visibility });
    navigation.navigate('TasmeeSession');
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="tasmee-setup">
      <DetailHeader title={t('tasmee.title')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.hero, { backgroundColor: colors.primaryContainer }]}>
          <View style={styles.shrink}>
            <AppText variant="labelMd" color={colors.tertiaryFixedDim}>
              {t('tasmee.setupLabel')}
            </AppText>
            <AppText variant="headlineLg" color={colors.onPrimary}>
              {t('tasmee.setupTitle')}
            </AppText>
            <AppText variant="bodyMd" color={colors.onPrimaryContainer}>
              {t('tasmee.setupBody')}
            </AppText>
          </View>
          <View style={[styles.heroIcon, { backgroundColor: colors.primary }]}>
            <Icon name="auto_stories" size={28} color={colors.tertiaryFixed} />
          </View>
        </View>

        <View style={styles.between}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('tasmee.selectedSurah')}
          </AppText>
          <AppText variant="labelMd" color={colors.secondary}>
            {t('tasmee.surahMeta', {
              juz: num(juzOf(verseIdOf(surahNumber, range.from))),
              type: s.revelationType === 'Makki' ? t('quran.makki') : t('quran.madani'),
            })}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('tasmee.changeSurah')}
          onPress={() => navigation.navigate('TasmeeRange', { purpose })}
          style={[styles.card, styles.surahCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}
          testID="tasmee-setup-surah"
        >
          <View style={[styles.surahNumber, { backgroundColor: colors.secondaryContainer }]}>
            <AppText variant="labelNumeric" color={colors.primary}>
              {num(surahNumber)}
            </AppText>
          </View>
          <View style={styles.shrink}>
            <AppText variant="quranDisplayMobile" color={colors.primary}>
              {t('quran.surahName', { name: s.nameArabic })}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} numberOfLines={1}>
              {`${ayatLabel(t, s.ayahCount)} • ${preview}`}
            </AppText>
          </View>
          <View style={[styles.circle, { backgroundColor: colors.surfaceContainerLow }]}>
            <Icon name="expand_more" size={22} color={colors.onSurfaceVariant} />
          </View>
        </Pressable>

        <View style={styles.between}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('tasmee.rangeTitle')}
          </AppText>
          <View style={[styles.badge, { backgroundColor: colors.tertiaryFixed }]}>
            <AppText variant="labelMd" color={colors.tertiary} testID="tasmee-setup-count">
              {t('tasmee.rangeSelected', { count: ayatLabel(t, selected) })}
            </AppText>
          </View>
        </View>
        <View style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
          <View style={styles.steppers}>
            <Stepper
              label={t('tasmee.fromAyah')}
              value={range.from}
              onDecrease={() => change(range.from - 1, range.to)}
              onIncrease={() => change(range.from + 1, Math.max(range.to, range.from + 1))}
              testID="tasmee-from"
            />
            <Stepper
              label={t('tasmee.toAyah')}
              value={range.to}
              onDecrease={() => change(Math.min(range.from, range.to - 1), range.to - 1)}
              onIncrease={() => change(range.from, range.to + 1)}
              testID="tasmee-to"
            />
          </View>
          <View style={[styles.track, { backgroundColor: colors.surfaceContainerHigh }]}>
            <View
              style={[
                styles.fill,
                { backgroundColor: colors.primaryContainer, width: `${lengthShare * 100}%`, start: `${startShare * 100}%` },
              ]}
            />
          </View>
          <View style={styles.between}>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('tasmee.rangeStart', { n: num(1) })}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('tasmee.rangeEnd', { n: num(s.ayahCount) })}
            </AppText>
          </View>
        </View>

        {purpose === 'session' && (
          <>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('tasmee.styleTitle')}
            </AppText>
            <View style={[styles.card, styles.styleCard, { backgroundColor: colors.primaryContainer }]}>
              <View style={[styles.circle, { backgroundColor: colors.primary }]}>
                <Icon name="psychology" size={22} color={colors.tertiaryFixed} />
              </View>
              <AppText variant="headlineSm" color={colors.onPrimary}>
                {t('tasmee.modeMemory')}
              </AppText>
              <AppText variant="bodyMd" color={colors.onPrimaryContainer}>
                {t('tasmee.memoryCardBody')}
              </AppText>
            </View>

            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('tasmee.visibilityTitle')}
            </AppText>
            <View style={[styles.segments, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
              {visibilities.map(v => {
                const active = v.key === visibility;
                return (
                  <Pressable
                    key={v.key}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => setVisibility(v.key)}
                    style={[styles.segment, active && { backgroundColor: colors.secondaryContainer }]}
                    testID={`tasmee-visibility-${v.key}`}
                  >
                    <Icon name={v.icon} size={22} color={active ? colors.primary : colors.onSurfaceVariant} />
                    <AppText variant="labelMd" color={active ? colors.primary : colors.onSurfaceVariant}>
                      {v.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        <Button
          label={purpose === 'repeat' ? t('tasmee.startRepeat') : t('tasmee.start')}
          icon={purpose === 'repeat' ? 'repeat' : 'mic'}
          iconColor={colors.tertiaryFixed}
          onPress={begin}
          testID="tasmee-start"
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function Stepper({
  label,
  value,
  onDecrease,
  onIncrease,
  testID,
}: {
  label: string;
  value: number;
  onDecrease: () => void;
  onIncrease: () => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.stepper, { backgroundColor: colors.surfaceContainerLow }]}>
      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
        {label}
      </AppText>
      <View style={styles.stepperRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('tasmee.decrease')} ${label}`}
          onPress={onDecrease}
          style={[styles.stepButton, { backgroundColor: colors.surfaceContainerLowest }]}
          testID={`${testID}-minus`}
        >
          <Icon name="remove" size={20} color={colors.primary} />
        </Pressable>
        <AppText variant="headlineSm" color={colors.primary} testID={`${testID}-value`}>
          {num(value)}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('tasmee.increase')} ${label}`}
          onPress={onIncrease}
          style={[styles.stepButton, { backgroundColor: colors.surfaceContainerLowest }]}
          testID={`${testID}-plus`}
        >
          <Icon name="add" size={20} color={colors.primary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.margin, gap: spacing.md, paddingBottom: spacing.xl },
  shrink: { flex: 1, flexShrink: 1 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.lg, padding: spacing.lg },
  heroIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radii.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.md },
  surahCard: { flexDirection: 'row', alignItems: 'center' },
  surahNumber: { width: 64, height: 56, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.full },
  steppers: { flexDirection: 'row', gap: spacing.md },
  stepper: { flex: 1, borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: radii.full, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: radii.full },
  styleCard: { gap: spacing.sm, borderWidth: 0 },
  segments: { flexDirection: 'row', borderRadius: radii.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.xs, gap: spacing.xs },
  segment: { flex: 1, alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.md, borderRadius: radii.md },
});
