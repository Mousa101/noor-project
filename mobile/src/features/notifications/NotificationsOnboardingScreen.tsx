import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { elevation, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Toggle } from '../../shared/ui/Toggle';
import {
  openExactAlarmSettings,
  requestAdhanPermissions,
} from './adhanScheduler';
import {
  type ReminderKind,
  useNotificationPrefs,
} from './notificationPrefsStore';

/** Hold the design's success state ("تم تفعيل أوقات الطاعات") briefly before moving on. */
const SUCCESS_PAUSE_MS = 1500;

type EnableState = 'idle' | 'enabling' | 'enabled';

interface Item {
  kind: ReminderKind;
  icon: IconName;
  tint:
    | 'primaryContainer'
    | 'secondaryContainer'
    | 'tertiaryFixed'
    | 'surfaceContainerHigh';
  ink:
    | 'tertiaryFixed'
    | 'onSecondaryContainer'
    | 'tertiaryContainer'
    | 'secondary';
}

const ITEMS: Item[] = [
  {
    kind: 'adhan',
    icon: 'volume_up',
    tint: 'primaryContainer',
    ink: 'tertiaryFixed',
  },
  {
    kind: 'adhkar',
    icon: 'wb_twilight',
    tint: 'secondaryContainer',
    ink: 'onSecondaryContainer',
  },
  {
    kind: 'wird',
    icon: 'menu_book',
    tint: 'tertiaryFixed',
    ink: 'tertiaryContainer',
  },
  {
    kind: 'sunan',
    icon: 'bedtime',
    tint: 'surfaceContainerHigh',
    ink: 'secondary',
  },
];

interface NotificationsOnboardingScreenProps {
  onDone: () => void;
}

/**
 * Screen 30 (design/mobile/screens/30-onboarding-notifications), step 2 of 2. Enabling asks Android for
 * notification permission and, where needed, for exact alarms so the adhan is on time (ADR-031).
 * Only the adhan toggle schedules anything today; the other choices are saved for their features.
 */
export function NotificationsOnboardingScreen({
  onDone,
}: NotificationsOnboardingScreenProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const kinds = useNotificationPrefs(s => s.kinds);
  const setKind = useNotificationPrefs(s => s.setKind);
  const setEnabled = useNotificationPrefs(s => s.setEnabled);
  const [state, setState] = useState<EnableState>('idle');
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (doneTimer.current) {
        clearTimeout(doneTimer.current);
      }
    },
    [],
  );

  const onEnable = async () => {
    setState('enabling');
    const { notifications, exactAlarms } = await requestAdhanPermissions();
    if (!notifications) {
      // No design for a refusal: return to the initial state; the user can retry or continue without.
      setState('idle');
      return;
    }
    setEnabled(true);
    if (kinds.adhan && !exactAlarms) {
      // Android 12+ "Alarms & reminders": without it the adhan may arrive minutes late.
      await openExactAlarmSettings();
    }
    setState('enabled');
    doneTimer.current = setTimeout(onDone, SUCCESS_PAUSE_MS);
  };

  const onSkip = () => {
    setEnabled(false);
    onDone();
  };

  const label =
    state === 'enabling'
      ? t('notifyOnboarding.enabling')
      : state === 'enabled'
      ? t('notifyOnboarding.enabled')
      : t('notifyOnboarding.enable');
  const icon: IconName =
    state === 'enabling'
      ? 'progress_activity'
      : state === 'enabled'
      ? 'check_circle'
      : 'notifications_active';

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: colors.surface }]}
      testID="notifications-onboarding-screen"
    >
      <ScrollView contentContainerStyle={styles.content}>
        {/* Step pill and progress dashes */}
        <View style={styles.topBar}>
          <View
            style={[
              styles.pill,
              { backgroundColor: colors.surfaceContainerHigh },
            ]}
          >
            <View
              style={[styles.pillDot, { backgroundColor: colors.secondary }]}
            />
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('notifyOnboarding.step')}
            </AppText>
          </View>
          <View style={styles.dashes}>
            <View
              style={[
                styles.dash,
                { backgroundColor: colors.secondaryContainer },
              ]}
            />
            <View
              style={[
                styles.dash,
                { backgroundColor: colors.primaryContainer },
              ]}
            />
          </View>
        </View>

        {/* Emblem */}
        <View style={styles.emblemWrap}>
          <View
            style={[
              styles.aura,
              { backgroundColor: colors.secondaryContainer },
            ]}
          />
          <View style={styles.emblem}>
            <View
              style={[
                styles.wave,
                styles.waveOuter,
                { borderColor: colors.outlineVariant },
              ]}
            />
            <View
              style={[
                styles.wave,
                styles.waveMid,
                { borderColor: colors.outlineVariant },
              ]}
            />
            <View
              style={[
                styles.wave,
                styles.waveInner,
                { borderColor: colors.outlineVariant },
              ]}
            />
            <View
              style={[
                styles.vessel,
                elevation.floating,
                { backgroundColor: colors.primaryContainer },
              ]}
            >
              <View
                style={[
                  styles.crescent,
                  { backgroundColor: colors.tertiaryFixed },
                ]}
              >
                <Icon
                  name="nights_stay"
                  size={18}
                  color={colors.tertiaryContainer}
                  filled
                />
              </View>
              <Icon
                name="notifications_active"
                size={36}
                color={colors.gold}
                filled
              />
              <View
                style={[
                  styles.vesselDot,
                  { backgroundColor: colors.tertiaryFixed },
                ]}
              />
            </View>
          </View>
        </View>

        {/* Headline */}
        <View style={styles.headline}>
          <AppText
            variant="headlineXlMobile"
            color={colors.onSurface}
            align="center"
          >
            {t('notifyOnboarding.title')}
          </AppText>
          <AppText
            variant="bodyMd"
            color={colors.onSurfaceVariant}
            align="center"
          >
            {t('notifyOnboarding.body')}
          </AppText>
        </View>

        {/* Toggles */}
        <View style={styles.items}>
          {ITEMS.map(item => (
            <View
              key={item.kind}
              style={[
                styles.item,
                { backgroundColor: colors.surfaceContainerLow },
              ]}
            >
              <View style={styles.itemLabel}>
                <View
                  style={[
                    styles.itemIcon,
                    { backgroundColor: colors[item.tint] },
                  ]}
                >
                  <Icon
                    name={item.icon}
                    size={20}
                    color={colors[item.ink]}
                    filled
                  />
                </View>
                <View style={styles.flex}>
                  <AppText variant="headlineSm" color={colors.onSurface}>
                    {t(`notifyOnboarding.${item.kind}Title`)}
                  </AppText>
                  <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                    {t(`notifyOnboarding.${item.kind}Body`)}
                  </AppText>
                </View>
              </View>
              <Toggle
                testID={`toggle-${item.kind}`}
                value={kinds[item.kind]}
                onValueChange={on => setKind(item.kind, on)}
                accessibilityLabel={t(`notifyOnboarding.${item.kind}Title`)}
              />
            </View>
          ))}
        </View>

        {/* Quiet promise */}
        <View
          style={[styles.quiet, { backgroundColor: colors.surfaceContainer }]}
        >
          <Icon
            name="verified_user"
            size={20}
            color={colors.secondary}
            filled
          />
          <AppText
            variant="bodyMd"
            color={colors.onSurfaceVariant}
            style={styles.flex}
          >
            {t('notifyOnboarding.quiet')}
          </AppText>
        </View>

        {/* Actions */}
        <Button
          testID="notifications-enable"
          label={label}
          onPress={onEnable}
          icon={icon}
          iconColor={colors.tertiaryFixed}
          iconFilled={state === 'enabled'}
          disabled={state !== 'idle'}
          backgroundColor={
            state === 'enabled' ? colors.secondary : colors.primaryContainer
          }
        />
        <Button
          testID="notifications-skip"
          label={t('notifyOnboarding.skip')}
          onPress={onSkip}
          variant="ghost"
          style={styles.skip}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.md,
    marginBottom: spacing.lg,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  dashes: { flexDirection: 'row', gap: 4 },
  dash: { width: 24, height: 4, borderRadius: radii.full },
  emblemWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.md,
    paddingVertical: spacing.sm,
  },
  aura: {
    position: 'absolute',
    width: 176,
    height: 176,
    borderRadius: 88,
    opacity: 0.12,
  },
  emblem: {
    width: 144,
    height: 144,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wave: { position: 'absolute', borderRadius: radii.full, borderWidth: 1 },
  waveOuter: { width: 136, height: 136, borderStyle: 'dashed', opacity: 0.6 },
  waveMid: { width: 108, height: 108, opacity: 0.8 },
  waveInner: { width: 80, height: 80, borderStyle: 'dashed', opacity: 0.5 },
  vessel: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  crescent: {
    position: 'absolute',
    top: -6,
    // Physical top-right as in the design: under forced RTL React Native mirrors left/right.
    left: -6,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vesselDot: { width: 6, height: 6, borderRadius: 3, marginTop: 4 },
  headline: {
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.xs,
  },
  items: { gap: spacing.sm, marginBottom: spacing.lg },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radii.xl,
    gap: spacing.sm,
  },
  itemLabel: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    flex: 1,
  },
  itemIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  quiet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.xl,
    marginBottom: spacing.xl,
  },
  skip: { marginTop: spacing.sm },
});
