import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  Vibration,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { fonts, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import NativeNoorSound from '../../native/NativeNoorSound';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import { arabicDigits, homePrayerModel } from '../home/homeModel';
import { useLocation } from '../location/locationStore';
import { usePrayerSettings } from '../prayer/prayerSettingsStore';
import {
  CUSTOM_TARGETS,
  MAX_DHIKR_LENGTH,
  MAX_VIRTUE_LENGTH,
  NEW_SESSION,
  TARGETS,
  type Target,
  harvestRows,
  ringProgress,
} from './tasbeehModel';
import { allDhikr, currentTarget, selectedDhikr, todaysTotals, useTasbeeh } from './tasbeehStore';

const RING = 256;
const RADIUS = 104;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const RESET_CONFIRM_MS = 2400;

function withAlpha(hex: string, a: number): string {
  const channel = (i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `rgba(${channel(1)}, ${channel(3)}, ${channel(5)}, ${a})`;
}

function playTick() {
  try {
    NativeNoorSound?.playTick();
  } catch {
    // Sound is a nicety; counting never depends on it.
  }
}

/**
 * "اليوم، بعد صلاة العصر": the last prayer that has begun today, from the saved location. Without a location
 * (or before Fajr) the line is just "اليوم".
 */
function useHarvestSubtitle(): string {
  const { t } = useTranslation();
  const location = useLocation(s => s.location);
  const method = usePrayerSettings(s => s.method);
  const madhab = usePrayerSettings(s => s.madhab);
  const highLatitudeRule = usePrayerSettings(s => s.highLatitudeRule);
  const adjustmentsMinutes = usePrayerSettings(s => s.adjustmentsMinutes);
  return useMemo(() => {
    if (!location) {
      return t('tasbeeh.harvestToday');
    }
    try {
      const model = homePrayerModel(
        location,
        { method, madhab, highLatitudeRule, adjustmentsMinutes },
        new Date(),
        location.timeZone ?? undefined,
      );
      const passed = model.chips.filter(c => c.state === 'passed');
      const last = passed[passed.length - 1];
      return last ? t('tasbeeh.harvestAfter', { prayer: t(`prayers.${last.prayer}`) }) : t('tasbeeh.harvestToday');
    } catch {
      return t('tasbeeh.harvestToday');
    }
  }, [location, method, madhab, highLatitudeRule, adjustmentsMinutes, t]);
}

/**
 * Screen 24 (design/mobile/screens/24-digital-tasbeeh). Dhikr chips (interim owner-approved presets, ADR-035,
 * plus the user's own), selected dhikr card, targets, the tap disc with ring and cycles, haptic/sound/reset,
 * the daily harvest and the custom-dhikr sheet. The presets' virtue lines and the "تذكير روحي" hadith card wait
 * for the verified adhkar dataset (D-16).
 */
export function TasbeehScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [sheetOpen, setSheetOpen] = useState(false);

  const customs = useTasbeeh(s => s.customs);
  const selectedId = useTasbeeh(s => s.selectedId);
  const targets = useTasbeeh(s => s.targets);
  const select = useTasbeeh(s => s.select);
  const setTarget = useTasbeeh(s => s.setTarget);

  const dhikrs = useMemo(() => allDhikr(customs), [customs]);
  const dhikr = selectedDhikr({ customs, selectedId });
  const target = currentTarget({ customs, selectedId, targets });

  // The tick is loaded while the screen is shown and released when it is left.
  useFocusEffect(
    useCallback(() => {
      try {
        NativeNoorSound?.load();
      } catch {}
      return () => {
        try {
          NativeNoorSound?.release();
        } catch {}
      };
    }, []),
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top']} testID="tasbeeh-screen">
      <DetailHeader title={t('tasbeeh.title')} />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Dhikr chips */}
        <View style={styles.gapXs}>
          <View style={[styles.between, styles.padX]}>
            <View style={styles.rowXs}>
              <Icon name="spa" size={16} filled color={colors.tertiaryFixedDim} />
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('tasbeeh.chooseWird')}
              </AppText>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setSheetOpen(true)} style={styles.rowXs} testID="tasbeeh-add">
              <Icon name="add_circle" size={16} color={colors.secondary} />
              <AppText variant="labelMd" color={colors.secondary}>
                {t('tasbeeh.addCustom')}
              </AppText>
            </Pressable>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.chips}
          >
            {dhikrs.map(d => {
              const active = d.id === dhikr.id;
              return (
                <Pressable
                  key={d.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => select(d.id)}
                  style={[
                    styles.chip,
                    active && styles.shadow,
                    { backgroundColor: active ? colors.primary : colors.surfaceContainer },
                  ]}
                  testID={`dhikr-${d.id}`}
                >
                  <AppText variant="bodyMd" color={active ? colors.onPrimary : colors.onSurfaceVariant} numberOfLines={1}>
                    {d.text}
                  </AppText>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tasbeeh.addCustom')}
              onPress={() => setSheetOpen(true)}
              style={[styles.chip, styles.rowXs, styles.addChip, { backgroundColor: colors.surfaceContainerLow }]}
            >
              <Icon name="add" size={18} color={colors.secondary} />
              <AppText variant="bodyMd" color={colors.secondary}>
                {t('tasbeeh.customChip')}
              </AppText>
            </Pressable>
          </ScrollView>
        </View>

        {/* Selected dhikr */}
        <View style={[styles.dhikrCard, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}>
          <Svg width={112} height={112} style={styles.glowTop} pointerEvents="none">
            <Defs>
              <RadialGradient id="glowTop" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={colors.secondaryContainer} stopOpacity={0.35} />
                <Stop offset="1" stopColor={colors.secondaryContainer} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={56} cy={56} r={56} fill="url(#glowTop)" />
          </Svg>
          <Svg width={96} height={96} style={styles.glowBottom} pointerEvents="none">
            <Defs>
              <RadialGradient id="glowBottom" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={colors.tertiaryFixed} stopOpacity={0.45} />
                <Stop offset="1" stopColor={colors.tertiaryFixed} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={48} cy={48} r={48} fill="url(#glowBottom)" />
          </Svg>
          <View style={[styles.rowXs, styles.selectedTitle]}>
            <Icon name="auto_awesome" size={15} filled color={colors.tertiaryContainer} />
            <AppText variant="labelMd" color={colors.secondary}>
              {t('tasbeeh.selectedTitle')}
            </AppText>
          </View>
          <AppText variant="quranDisplayMobile" color={colors.primary} align="center" style={styles.dhikrText} testID="tasbeeh-dhikr">
            {dhikr.text}
          </AppText>
          {dhikr.custom && (
            <View style={[styles.virtue, { backgroundColor: colors.surfaceContainerLow }]} testID="tasbeeh-virtue">
              <Icon name="bookmark_added" size={16} color={colors.onTertiaryContainer} />
              <AppText variant="bodyMd" color={colors.onSurfaceVariant} numberOfLines={1} style={styles.shrink}>
                {dhikr.virtue ?? t('tasbeeh.customVirtueFallback')}
              </AppText>
            </View>
          )}
        </View>

        {/* Target */}
        <View style={[styles.targetBar, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.targetLabel}>
            {t('tasbeeh.target')}
          </AppText>
          <View style={styles.rowXs}>
            {TARGETS.map(value => (
              <TargetPill
                key={String(value)}
                value={value}
                active={value === target}
                onPress={() => setTarget(value)}
                testID={`target-${value}`}
              />
            ))}
          </View>
        </View>

        <Counter dhikrId={dhikr.id} target={target} />
        <Controls />
        <Harvest />
      </ScrollView>

      <CustomDhikrSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} />
    </SafeAreaView>
  );
}

function TargetPill({
  value,
  active,
  onPress,
  testID,
  wide,
}: {
  value: Target;
  active: boolean;
  onPress: () => void;
  testID?: string;
  wide?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const open = value === 'open';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[
        wide ? styles.sheetTarget : styles.targetPill,
        { backgroundColor: active ? colors.primary : colors.surfaceContainer },
      ]}
      testID={testID}
    >
      <AppText
        variant={open ? 'bodyMd' : 'labelNumeric'}
        color={active ? colors.onPrimary : colors.onSurfaceVariant}
        align="center"
        style={active && styles.bold}
      >
        {open ? t('tasbeeh.open') : String(value)}
      </AppText>
    </Pressable>
  );
}

function Counter({ dhikrId, target }: { dhikrId: string; target: Target }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const session = useTasbeeh(s => s.sessions[dhikrId] ?? NEW_SESSION);
  const tap = useTasbeeh(s => s.tap);
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (flashTimer.current) {
      clearTimeout(flashTimer.current);
    }
  }, []);

  const onTap = () => {
    const { completedCycle } = tap();
    const { haptics, sound } = useTasbeeh.getState();
    if (sound) {
      playTick();
    }
    if (haptics) {
      Vibration.vibrate(completedCycle ? [0, 30, 40, 50] : 15);
    }
    setFlash(true);
    if (flashTimer.current) {
      clearTimeout(flashTimer.current);
    }
    flashTimer.current = setTimeout(() => setFlash(false), 160);
  };

  const progress = ringProgress(session.count, target);
  return (
    <View style={styles.counterZone}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('tasbeeh.tapA11y', { count: session.count })}
        onPress={onTap}
        style={({ pressed }) => [styles.disc, pressed && styles.pressed]}
        testID="tasbeeh-tap"
      >
        <View
          style={[styles.ripple, flash && [styles.rippleOn, { backgroundColor: withAlpha(colors.secondaryContainer, 0.3) }]]}
          pointerEvents="none"
        />
        <Svg width={RING} height={RING} viewBox="0 0 240 240">
          <Circle cx={120} cy={120} r={RADIUS} stroke={colors.surfaceContainer} strokeWidth={8} fill="none" />
          <Circle
            cx={120}
            cy={120}
            r={RADIUS}
            stroke={colors.onTertiaryContainer}
            strokeWidth={8}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${CIRCUMFERENCE}`}
            strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
            rotation={-90}
            origin="120, 120"
          />
        </Svg>
        <View style={[styles.plate, styles.shadowMd, { backgroundColor: colors.surfaceContainerLowest }]} pointerEvents="none">
          <AppText variant="labelNumeric" color={colors.secondary} style={styles.plateTarget} testID="tasbeeh-target">
            {target === 'open' ? (
              <>
                {t('tasbeeh.target')} <AppText variant="labelNumeric" color={colors.secondary} style={styles.bold}>{t('tasbeeh.open')}</AppText>
              </>
            ) : (
              t('tasbeeh.targetValue', { value: target })
            )}
          </AppText>
          <AppText color={colors.primary} style={styles.count} testID="tasbeeh-count">
            {String(session.count)}
          </AppText>
          <View style={[styles.rowXs, styles.touchHint]}>
            <Icon name="touch_app" size={16} color={colors.tertiaryFixedDim} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('tasbeeh.tapToCount')}
            </AppText>
          </View>
          <View style={[styles.cyclePill, styles.rowXs, { backgroundColor: colors.surfaceContainer }]}>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('tasbeeh.cycle')}
            </AppText>
            <AppText variant="labelNumeric" color={colors.primary} style={styles.bold} testID="tasbeeh-cycle">
              {String(session.cycle)}
            </AppText>
          </View>
        </View>
      </Pressable>
      <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center" style={styles.hint}>
        {t('tasbeeh.hint')}
      </AppText>
    </View>
  );
}

function Controls() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const haptics = useTasbeeh(s => s.haptics);
  const sound = useTasbeeh(s => s.sound);
  const setHaptics = useTasbeeh(s => s.setHaptics);
  const setSound = useTasbeeh(s => s.setSound);
  const reset = useTasbeeh(s => s.reset);
  const [confirming, setConfirming] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
    }
  }, []);

  const toggleStyle = (on: boolean) => [
    styles.control,
    { backgroundColor: on ? colors.surfaceContainer : colors.surfaceContainerLow },
  ];

  const onReset = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!confirming) {
      setConfirming(true);
      timer.current = setTimeout(() => setConfirming(false), RESET_CONFIRM_MS);
      return;
    }
    setConfirming(false);
    reset();
    if (useTasbeeh.getState().haptics) {
      Vibration.vibrate([0, 30, 40, 50]);
    }
  };

  return (
    <View style={[styles.controls, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={t('tasbeeh.hapticA11y')}
          accessibilityState={{ checked: haptics }}
          onPress={() => {
            setHaptics(!haptics);
            if (!haptics) {
              Vibration.vibrate(15);
            }
          }}
          style={toggleStyle(haptics)}
          testID="tasbeeh-haptics"
        >
          <Icon name="vibration" size={18} color={haptics ? colors.primary : colors.onSurfaceVariant} />
          <AppText variant="labelMd" color={haptics ? colors.primary : colors.onSurfaceVariant}>
            {t('tasbeeh.haptic')}
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={t('tasbeeh.soundA11y')}
          accessibilityState={{ checked: sound }}
          onPress={() => {
            setSound(!sound);
            if (!sound) {
              playTick();
            }
          }}
          style={toggleStyle(sound)}
          testID="tasbeeh-sound"
        >
          <Icon name="volume_up" size={18} color={sound ? colors.primary : colors.onSurfaceVariant} />
          <AppText variant="labelMd" color={sound ? colors.primary : colors.onSurfaceVariant}>
            {t('tasbeeh.sound')}
          </AppText>
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('tasbeeh.resetA11y')}
        onPress={onReset}
        style={({ pressed }) => [
          styles.control,
          styles.resetButton,
          { backgroundColor: colors.errorContainer },
          pressed && styles.pressed,
        ]}
        testID="tasbeeh-reset"
      >
        <Icon name="restart_alt" size={18} color={colors.onErrorContainer} />
        <AppText variant="labelMd" color={colors.onErrorContainer} style={styles.semibold}>
          {confirming ? t('tasbeeh.resetConfirm') : t('tasbeeh.reset')}
        </AppText>
      </Pressable>
    </View>
  );
}

function Harvest() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const customs = useTasbeeh(s => s.customs);
  const harvest = useTasbeeh(s => s.harvest);
  const subtitle = useHarvestSubtitle();

  const totals = todaysTotals(harvest);
  const rows = harvestRows(totals, allDhikr(customs));
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  // The design shows three tones; further dhikr reuse them in order (UI_MAPPING §5.5).
  const tones = [colors.primary, colors.secondary, colors.tertiaryFixedDim];

  return (
    <View style={[styles.harvest, styles.shadow, { backgroundColor: colors.surfaceContainerLowest }]} testID="tasbeeh-harvest">
      <View style={[styles.between, styles.harvestHead]}>
        <View style={[styles.row, styles.shrink]}>
          <View style={[styles.calendar, { backgroundColor: colors.secondaryContainer }]}>
            <Icon name="calendar_today" size={18} color={colors.onSecondaryContainer} />
          </View>
          <View style={styles.shrink}>
            <AppText variant="headlineSm" color={colors.primary}>
              {t('tasbeeh.harvestTitle')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="tasbeeh-harvest-when">
              {subtitle}
            </AppText>
          </View>
        </View>
        <View style={styles.totalBox}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('tasbeeh.harvestTotal')}
          </AppText>
          <View style={styles.rowXs}>
            <AppText variant="headlineSm" color={colors.primary} style={styles.bold} testID="tasbeeh-total">
              {arabicDigits(String(total))}
            </AppText>
            <AppText variant="labelMd" color={colors.secondary}>
              {t('tasbeeh.harvestUnit')}
            </AppText>
          </View>
        </View>
      </View>

      <View style={[styles.bar, { backgroundColor: colors.surfaceContainer }]}>
        {rows.map((r, i) => (
          <View key={r.id} style={{ flex: r.share, backgroundColor: tones[i % tones.length] }} />
        ))}
      </View>

      {rows.length > 0 && (
        <View style={styles.gapSm}>
          {rows.map((r, i) => (
            <View
              key={r.id}
              style={[styles.between, styles.harvestRow, { backgroundColor: colors.surfaceContainerLow }]}
              testID={`harvest-${r.id}`}
            >
              <View style={[styles.row, styles.shrink]}>
                <View style={[styles.harvestDot, { backgroundColor: tones[i % tones.length] }]} />
                <AppText variant="bodyMd" color={colors.onSurface} numberOfLines={1} style={styles.shrink}>
                  {r.label}
                </AppText>
              </View>
              <AppText variant="labelNumeric" color={colors.primary} style={styles.semibold}>
                {arabicDigits(String(r.count))}
              </AppText>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function CustomDhikrSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const addCustom = useTasbeeh(s => s.addCustom);
  const [text, setText] = useState('');
  const [virtue, setVirtue] = useState('');
  const [target, setTarget] = useState<Target>(33);

  const close = () => {
    setText('');
    setVirtue('');
    setTarget(33);
    onClose();
  };
  const save = () => {
    if (!addCustom({ text, virtue, target })) {
      return;
    }
    if (useTasbeeh.getState().haptics) {
      Vibration.vibrate([0, 30, 40, 50]);
    }
    close();
  };

  const inputStyle = [styles.input, { backgroundColor: colors.surfaceContainer, color: colors.primary }];
  const canSave = text.trim().length > 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetRoot}>
        <Pressable style={[styles.backdrop, { backgroundColor: withAlpha('#30312c', 0.4) }]} onPress={close} />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]} testID="tasbeeh-sheet">
          <View style={[styles.handle, { backgroundColor: colors.surfaceContainerHighest }]} />
          <View style={styles.between}>
            <View style={styles.row}>
              <Icon name="bookmark_add" size={24} color={colors.secondary} />
              <AppText variant="headlineSm" color={colors.primary}>
                {t('tasbeeh.sheetTitle')}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tasbeeh.sheetClose')}
              onPress={close}
              style={[styles.close, { backgroundColor: colors.surfaceContainer }]}
            >
              <Icon name="close" size={20} color={colors.onSurface} />
            </Pressable>
          </View>

          <View style={styles.gapMd}>
            <View style={styles.gapXs}>
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('tasbeeh.sheetText')}
              </AppText>
              <TextInput
                value={text}
                onChangeText={setText}
                maxLength={MAX_DHIKR_LENGTH}
                placeholder={t('tasbeeh.sheetTextPlaceholder')}
                placeholderTextColor={colors.outline}
                accessibilityLabel={t('tasbeeh.sheetText')}
                style={inputStyle}
                testID="sheet-text"
              />
            </View>
            <View style={styles.gapXs}>
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('tasbeeh.sheetVirtue')}
              </AppText>
              <TextInput
                value={virtue}
                onChangeText={setVirtue}
                maxLength={MAX_VIRTUE_LENGTH}
                placeholder={t('tasbeeh.sheetVirtuePlaceholder')}
                placeholderTextColor={colors.outline}
                accessibilityLabel={t('tasbeeh.sheetVirtue')}
                style={inputStyle}
                testID="sheet-virtue"
              />
            </View>
            <View style={styles.gapXs}>
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {t('tasbeeh.sheetTarget')}
              </AppText>
              <View style={styles.row}>
                {CUSTOM_TARGETS.map(value => (
                  <TargetPill
                    key={String(value)}
                    value={value}
                    active={value === target}
                    onPress={() => setTarget(value)}
                    testID={`sheet-target-${value}`}
                    wide
                  />
                ))}
              </View>
            </View>
          </View>

          <View style={[styles.row, styles.sheetActions]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canSave }}
              disabled={!canSave}
              onPress={save}
              style={({ pressed }) => [
                styles.start,
                { backgroundColor: colors.primary, opacity: canSave ? 1 : 0.5 },
                pressed && styles.pressed,
              ]}
              testID="sheet-start"
            >
              <Icon name="check" size={18} color={colors.onPrimary} />
              <AppText variant="bodyMd" color={colors.onPrimary} style={styles.semibold}>
                {t('tasbeeh.sheetStart')}
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={close}
              style={[styles.cancel, { backgroundColor: colors.surfaceContainer }]}
            >
              <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                {t('tasbeeh.sheetCancel')}
              </AppText>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  gapXs: { gap: spacing.xs },
  gapSm: { gap: spacing.sm },
  gapMd: { gap: 12 },
  padX: { paddingHorizontal: 4 },
  bold: { fontWeight: '700' },
  semibold: { fontWeight: '600' },
  pressed: { transform: [{ scale: 0.95 }] },
  shadow: {
    shadowColor: 'rgb(23, 60, 50)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  shadowMd: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
  },
  content: { paddingHorizontal: spacing.margin, paddingTop: spacing.sm, paddingBottom: 48, gap: spacing.md },
  bleed: { marginHorizontal: -spacing.margin },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.margin, paddingVertical: 4 },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.full },
  addChip: { paddingHorizontal: 14 },
  dhikrCard: { borderRadius: radii.md, padding: 20, alignItems: 'center', overflow: 'hidden' },
  glowTop: { position: 'absolute', top: -40, start: -40 },
  glowBottom: { position: 'absolute', bottom: -32, end: -32 },
  selectedTitle: { marginBottom: 6 },
  dhikrText: { fontFamily: fonts.sacredBold, marginVertical: 4 },
  virtue: {
    marginTop: spacing.sm,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.default,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  targetBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 6,
    borderRadius: radii.full,
  },
  targetLabel: { paddingHorizontal: 12 },
  targetPill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: radii.full },
  counterZone: { alignItems: 'center', paddingVertical: spacing.sm },
  disc: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ripple: { ...StyleSheet.absoluteFill, borderRadius: RING / 2 },
  rippleOn: { transform: [{ scale: 1.05 }] },
  plate: {
    position: 'absolute',
    top: 16,
    bottom: 16,
    start: 16,
    end: 16,
    borderRadius: (RING - 32) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  plateTarget: { marginBottom: 4 },
  count: { fontFamily: fonts.uiBold, fontSize: 54, lineHeight: 60, letterSpacing: -0.5 },
  touchHint: { marginTop: spacing.sm, opacity: 0.8 },
  cyclePill: { marginTop: 10, paddingHorizontal: 10, paddingVertical: 2, borderRadius: radii.full },
  hint: { marginTop: 12 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: radii.md,
    gap: spacing.sm,
  },
  control: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resetButton: { paddingHorizontal: 14, gap: 4 },
  harvest: { borderRadius: radii.md, padding: spacing.md, gap: 12 },
  harvestHead: { paddingBottom: spacing.sm, alignItems: 'flex-start' },
  calendar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  totalBox: { alignItems: 'flex-end' },
  bar: { height: 8, borderRadius: radii.full, overflow: 'hidden', flexDirection: 'row' },
  harvestRow: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: radii.default },
  harvestDot: { width: 10, height: 10, borderRadius: 5 },
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: {
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    padding: spacing.margin,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  handle: { width: 48, height: 6, borderRadius: 3, alignSelf: 'center' },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  input: {
    fontFamily: fonts.ui,
    fontSize: 14,
    lineHeight: 22,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.default,
  },
  sheetTarget: { flex: 1, paddingVertical: spacing.sm, borderRadius: radii.default },
  sheetActions: { paddingTop: spacing.sm },
  start: {
    flex: 1,
    height: 48,
    borderRadius: radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  cancel: { paddingHorizontal: 20, height: 48, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center' },
});
