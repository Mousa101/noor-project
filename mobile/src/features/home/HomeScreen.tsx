import React, { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Polygon, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { palette, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { useSession } from '../auth/sessionStore';
import { cityById, cityDisplayName, countryName } from '../location/cities';
import { useLocation } from '../location/locationStore';
import { useNotificationPrefs } from '../notifications/notificationPrefsStore';
import { type PrayerName, qiblaBearing } from '../prayer/engine';
import { usePrayerSettings } from '../prayer/prayerSettingsStore';
import {
  arabicDigits,
  type ChipState,
  formatClock,
  formatCountdown,
  formatDates,
  homePrayerModel,
} from './homeModel';

/** The design shows "حان موعد التهيؤ والوضوء" under the next prayer; it is shown in the last half hour. */
const PREPARE_WINDOW_SECONDS = 30 * 60;

const PRAYER_ICONS: Record<PrayerName, IconName> = {
  fajr: 'wb_twilight',
  dhuhr: 'light_mode',
  asr: 'wb_sunny',
  maghrib: 'wb_twilight',
  isha: 'bedtime',
};

/**
 * The next-prayer card is an emerald surface in both themes; its bright text is the design's
 * `text-surface-container-lowest` (white), which the dark palette maps to a dark tone.
 */
const HERO_INK = palette.light.surfaceContainerLowest;

/** `#rrggbb` → `rgba(…, a)`, for the design's translucent layers (e.g. `bg-primary/40`). */
function withAlpha(hex: string, a: number): string {
  const channel = (i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `rgba(${channel(1)}, ${channel(3)}, ${channel(5)}, ${a})`;
}

/** Ticks every second while the app is in the foreground. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      setNow(new Date());
      timer = timer ?? setInterval(() => setNow(new Date()), 1000);
    };
    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    start();
    const sub = AppState.addEventListener('change', s =>
      s === 'active' ? start() : stop(),
    );
    return () => {
      stop();
      sub.remove();
    };
  }, []);
  return now;
}

/**
 * Screen 01 (design/mobile/screens/01-home). Built now: header, greeting and dates, the next-prayer card with
 * countdown and prayer chips, and the daily tiles. The wird card, verse of the day, evening adhkar, Ramadan
 * card and shorts rail need content from later phases and are added with them (IMPLEMENTATION_STATUS P3-T4).
 */
export function HomeScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const now = useNow();

  const user = useSession(s => s.user);
  const location = useLocation(s => s.location);
  const method = usePrayerSettings(s => s.method);
  const madhab = usePrayerSettings(s => s.madhab);
  const highLatitudeRule = usePrayerSettings(s => s.highLatitudeRule);
  const adjustmentsMinutes = usePrayerSettings(s => s.adjustmentsMinutes);
  const hijriOffsetDays = usePrayerSettings(s => s.hijriOffsetDays);
  const notificationsOn = useNotificationPrefs(s => s.enabled);
  const adhanOn = useNotificationPrefs(s => s.kinds.adhan) && notificationsOn;

  const timeZone = location?.timeZone ?? undefined;
  const settings = useMemo(
    () => ({ method, madhab, highLatitudeRule, adjustmentsMinutes }),
    [method, madhab, highLatitudeRule, adjustmentsMinutes],
  );
  const model = useMemo(() => {
    if (!location) {
      return null;
    }
    try {
      return homePrayerModel(location, settings, now, timeZone);
    } catch {
      return null;
    }
  }, [location, settings, now, timeZone]);

  const city = location?.cityId != null ? cityById(location.cityId) : undefined;
  const place = city
    ? `${cityDisplayName(city)}، ${countryName(city.countryCode)}`
    : null;
  const qibla = location ? Math.round(qiblaBearing(location)) : null;
  const dates = formatDates(
    model?.today ?? {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    },
    hijriOffsetDays,
  );

  const openPending = (
    title: string,
    phase: 2 | 3 | 4 | 5,
    designRef: string,
  ) => navigation.navigate('Pending', { title, phase, designRef });
  const openPrayerTimes = () =>
    openPending(t('home.prayerTimes'), 3, '03-prayer-times');
  const goTab = (tab: 'Quran' | 'Adhkar' | 'Profile') =>
    navigation.navigate('Main', { screen: tab } as never);

  const card: ViewStyle = { backgroundColor: colors.surfaceContainerLowest };

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: colors.surface }]}
      edges={['top']}
      testID="home-screen"
    >
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <View style={styles.row}>
          <Image
            source={require('../../assets/images/noor-emblem.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <View>
            <AppText variant="headlineSm" color={colors.primary}>
              {t('home.brand')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('home.screenLabel')}
            </AppText>
          </View>
        </View>
        <View style={styles.rowXs}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.notifications')}
            onPress={() =>
              openPending(t('home.notifications'), 3, '02-notifications-center')
            }
            style={styles.headerButton}
          >
            <Icon
              name="notifications"
              size={22}
              color={colors.onSurfaceVariant}
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.account')}
            onPress={() => goTab('Profile')}
            style={styles.headerButton}
          >
            <Icon name="account_circle" size={32} color={colors.secondary} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Greeting & dates */}
        <View style={[styles.greeting, styles.shadow, card]}>
          <View style={[styles.row, styles.shrink]}>
            <View>
              <View
                style={[
                  styles.avatar,
                  { backgroundColor: colors.surfaceContainerLow },
                ]}
              >
                <Icon
                  name="account_circle"
                  size={40}
                  color={colors.secondary}
                />
              </View>
              <View
                style={[
                  styles.avatarDot,
                  { backgroundColor: colors.secondaryContainer },
                ]}
              >
                <View
                  style={[
                    styles.avatarDotInner,
                    { backgroundColor: colors.primaryContainer },
                  ]}
                />
              </View>
            </View>
            <View style={styles.shrink}>
              <View style={styles.rowXs}>
                <AppText
                  variant="headlineSm"
                  color={colors.primary}
                  numberOfLines={1}
                  style={styles.shrink}
                >
                  {user
                    ? t('home.greetingNamed', { name: user.displayName })
                    : t('home.greeting')}
                </AppText>
                {user && (
                  <Icon
                    name="verified"
                    size={18}
                    color={colors.onTertiaryContainer}
                  />
                )}
              </View>
              <View style={[styles.rowXs, styles.wrap]}>
                <Icon
                  name="calendar_month"
                  size={15}
                  color={colors.onTertiaryContainer}
                />
                <AppText
                  variant="labelMd"
                  color={colors.onSurfaceVariant}
                  testID="home-hijri"
                >
                  {dates.hijri}
                </AppText>
                <AppText variant="labelMd" color={colors.outlineVariant}>
                  •
                </AppText>
                <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                  {dates.gregorian}
                </AppText>
              </View>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.prayerAlerts')}
            onPress={openPrayerTimes}
            style={[
              styles.alertButton,
              { backgroundColor: colors.surfaceContainerLow },
            ]}
          >
            <Icon
              name="notifications_active"
              size={20}
              color={colors.primaryContainer}
            />
            {adhanOn && model && model.remainingToday > 0 && (
              <View
                style={[
                  styles.alertCount,
                  { backgroundColor: colors.tertiaryContainer },
                ]}
              >
                <AppText
                  variant="labelMd"
                  color={colors.onTertiaryContainer}
                  style={styles.alertCountText}
                  testID="home-alert-count"
                >
                  {arabicDigits(String(model.remainingToday))}
                </AppText>
              </View>
            )}
          </Pressable>
        </View>

        {/* Next prayer */}
        <View
          style={[
            styles.hero,
            styles.shadow,
            { backgroundColor: colors.primaryContainer },
          ]}
          testID="home-next-prayer"
        >
          <Svg
            width={208}
            height={208}
            viewBox="0 0 200 200"
            style={styles.watermark}
            pointerEvents="none"
          >
            <Rect
              x={35}
              y={35}
              width={130}
              height={130}
              rx={14}
              stroke={withAlpha(colors.onTertiaryContainer, 0.1)}
              strokeDasharray="4 3"
              strokeWidth={1.5}
              fill="none"
            />
            <Rect
              x={35}
              y={35}
              width={130}
              height={130}
              rx={14}
              stroke={withAlpha(colors.onTertiaryContainer, 0.1)}
              strokeDasharray="4 3"
              strokeWidth={1.5}
              fill="none"
              rotation={45}
              origin="100, 100"
            />
            <Polygon
              points="100,20 120,70 175,70 132,105 150,158 100,128 50,158 68,105 25,70 80,70"
              stroke={withAlpha(colors.onTertiaryContainer, 0.1)}
              strokeWidth={1.2}
              fill="none"
            />
            <Circle
              cx={100}
              cy={100}
              r={14}
              stroke={withAlpha(colors.onTertiaryContainer, 0.1)}
              strokeWidth={1.5}
              fill="none"
            />
            <Circle
              cx={100}
              cy={100}
              r={5}
              fill={withAlpha(colors.onTertiaryContainer, 0.1)}
            />
          </Svg>

          <View style={[styles.heroTop, styles.between]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('home.changeCity')}
              onPress={() => navigation.navigate('CityPicker')}
              style={[
                styles.pill,
                styles.shrink,
                { backgroundColor: withAlpha(colors.primary, 0.4) },
              ]}
            >
              <Icon
                name="location_on"
                size={16}
                color={colors.onTertiaryContainer}
              />
              <AppText
                variant="labelMd"
                color={colors.onPrimaryContainer}
                numberOfLines={1}
                style={styles.shrink}
              >
                {place ?? t('home.noLocation')}
              </AppText>
              <Icon name="tune" size={14} color={colors.onPrimaryContainer} />
            </Pressable>
            {adhanOn && (
              <View
                style={[
                  styles.pill,
                  { backgroundColor: withAlpha(colors.tertiaryContainer, 0.4) },
                ]}
              >
                <View
                  style={[
                    styles.pulse,
                    { backgroundColor: colors.onTertiaryContainer },
                  ]}
                />
                <AppText variant="labelMd" color={colors.onTertiaryContainer}>
                  {t('home.adhanOn')}
                </AppText>
              </View>
            )}
          </View>

          {model ? (
            <>
              <View style={[styles.between, styles.heroMid]}>
                <View style={styles.shrink}>
                  <AppText variant="labelMd" color={colors.onTertiaryContainer}>
                    {t('home.nextPrayer')}
                  </AppText>
                  <View style={styles.baseline}>
                    <AppText
                      variant="headlineXlMobile"
                      color={HERO_INK}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={styles.shrink}
                      testID="home-next-name"
                    >
                      {t('home.prayerOf', {
                        prayer: t(`prayers.${model.next.prayer}`),
                      })}
                    </AppText>
                    <AppText
                      variant="labelNumeric"
                      color={colors.onPrimaryContainer}
                      style={styles.heroTime}
                    >
                      {formatClock(model.next.time, timeZone)}
                    </AppText>
                  </View>
                  {model.countdown.totalSeconds <= PREPARE_WINDOW_SECONDS && (
                    <AppText
                      variant="labelMd"
                      color={colors.onPrimaryContainer}
                    >
                      {t('home.prepare')}
                    </AppText>
                  )}
                </View>
                <CountdownRing
                  elapsed={model.elapsed}
                  countdown={formatCountdown(model.countdown)}
                />
              </View>

              <View
                style={[
                  styles.chips,
                  { backgroundColor: withAlpha(colors.primary, 0.2) },
                ]}
              >
                {model.chips.map(chip => (
                  <PrayerChipView
                    key={chip.prayer}
                    prayer={chip.prayer}
                    time={formatClock(chip.time, timeZone, false)}
                    state={chip.state}
                    adhanOn={adhanOn}
                  />
                ))}
              </View>
            </>
          ) : (
            <View style={styles.heroEmpty}>
              <AppText variant="bodyMd" color={colors.onPrimaryContainer}>
                {t('home.locationNeeded')}
              </AppText>
              <Button
                testID="home-set-location"
                label={t('home.setLocation')}
                icon="location_on"
                iconColor={colors.tertiaryFixed}
                backgroundColor={colors.primary}
                onPress={() => navigation.navigate('LocationSettings')}
              />
            </View>
          )}
        </View>

        {/* Daily tiles */}
        <View style={styles.section}>
          <View style={[styles.between, styles.sectionHead]}>
            <AppText variant="headlineSm" color={colors.primary}>
              {t('home.dailyTitle')}
            </AppText>
          </View>
          <View style={styles.tiles}>
            <Tile
              testID="tile-mushaf"
              icon="menu_book"
              tint={withAlpha(colors.secondaryContainer, 0.6)}
              ink={colors.primaryContainer}
              label={t('home.tileMushaf')}
              onPress={() => goTab('Quran')}
            />
            <Tile
              testID="tile-qibla"
              icon="explore"
              tint={colors.surfaceContainer}
              ink={colors.onTertiaryContainer}
              label={t('home.tileQibla')}
              detail={
                qibla !== null ? `${arabicDigits(String(qibla))}°` : undefined
              }
              onPress={() =>
                openPending(t('home.tileQibla'), 3, '23-qibla-compass')
              }
            />
            <Tile
              testID="tile-tasbeeh"
              icon="counter_3"
              tint={colors.surfaceContainer}
              ink={colors.primaryContainer}
              label={t('home.tileTasbeeh')}
              onPress={() =>
                openPending(t('home.tileTasbeeh'), 3, '24-digital-tasbeeh')
              }
            />
            <Tile
              testID="tile-duas"
              icon="favorite"
              tint={colors.surfaceContainer}
              ink={colors.secondary}
              label={t('home.tileDuas')}
              onPress={() => goTab('Adhkar')}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function CountdownRing({
  elapsed,
  countdown,
}: {
  elapsed: number;
  countdown: { value: string; unit: 'minutes' | 'hours' };
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const circumference = 2 * Math.PI * 42;
  return (
    <View style={styles.ring} testID="home-countdown">
      <Svg width={96} height={96} viewBox="0 0 100 100">
        <Circle
          cx={50}
          cy={50}
          r={42}
          stroke={withAlpha(colors.primary, 0.5)}
          strokeWidth={5}
          fill="none"
        />
        <Circle
          cx={50}
          cy={50}
          r={42}
          stroke={colors.onTertiaryContainer}
          strokeWidth={5.5}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference}`}
          strokeDashoffset={circumference * (1 - elapsed)}
          rotation={-90}
          origin="50, 50"
        />
      </Svg>
      <View style={styles.ringCenter}>
        <AppText style={styles.ringLabel} color={colors.onPrimaryContainer}>
          {t('home.remaining')}
        </AppText>
        <AppText
          variant="labelNumeric"
          color={HERO_INK}
          style={styles.ringValue}
        >
          {countdown.value}
        </AppText>
        <AppText style={styles.ringUnit} color={colors.onTertiaryContainer}>
          {t(`home.unit_${countdown.unit}`)}
        </AppText>
      </View>
    </View>
  );
}

function PrayerChipView({
  prayer,
  time,
  state,
  adhanOn,
}: {
  prayer: PrayerName;
  time: string;
  state: ChipState;
  adhanOn: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const active = state === 'next';
  const muted = withAlpha(colors.onPrimaryContainer, 0.7);
  const statusIcon: IconName | null =
    state === 'passed'
      ? 'check_circle'
      : !adhanOn
      ? null
      : active
      ? 'volume_up'
      : 'notifications';
  return (
    <View
      testID={`chip-${prayer}`}
      accessibilityState={{ selected: active }}
      style={[
        styles.chip,
        active && [
          styles.chipActive,
          { backgroundColor: colors.tertiaryContainer },
        ],
      ]}
    >
      <AppText
        variant="labelMd"
        color={active ? colors.onTertiaryContainer : colors.onPrimaryContainer}
        style={[styles.chipText, active && styles.bold]}
      >
        {t(`prayers.${prayer}`)}
      </AppText>
      <Icon
        name={PRAYER_ICONS[prayer]}
        size={17}
        filled={active}
        color={active ? colors.onTertiaryContainer : colors.onPrimaryContainer}
        style={styles.chipIcon}
      />
      <AppText
        variant="labelNumeric"
        color={HERO_INK}
        style={[styles.chipText, active && styles.bold]}
      >
        {time}
      </AppText>
      {statusIcon ? (
        <Icon
          name={statusIcon}
          size={active ? 13 : 12}
          color={active ? colors.onTertiaryContainer : muted}
          style={styles.chipStatus}
        />
      ) : (
        <View style={styles.chipStatusEmpty} />
      )}
    </View>
  );
}

function Tile({
  icon,
  tint,
  ink,
  label,
  detail,
  onPress,
  testID,
}: {
  icon: IconName;
  tint: string;
  ink: string;
  label: string;
  detail?: string;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label} ${detail}` : label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        styles.shadow,
        {
          backgroundColor: pressed
            ? colors.surfaceContainerLow
            : colors.surfaceContainerLowest,
        },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.tileIcon, { backgroundColor: tint }]}>
        <Icon name={icon} size={24} color={ink} />
      </View>
      <View style={styles.center}>
        <AppText variant="labelMd" color={colors.onSurface} align="center">
          {label}
        </AppText>
        {detail && (
          <AppText
            variant="labelNumeric"
            color={colors.outline}
            style={styles.tileDetail}
          >
            {detail}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  shrink: { flexShrink: 1 },
  wrap: { flexWrap: 'wrap' },
  center: { alignItems: 'center' },
  bold: { fontWeight: '700' },
  pressed: { transform: [{ scale: 0.95 }] },
  shadow: {
    shadowColor: 'rgb(23, 60, 50)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  header: {
    height: 64,
    paddingHorizontal: spacing.margin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: { width: 32, height: 32 },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: spacing.margin,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
  },
  greeting: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radii.md,
    gap: spacing.sm,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarDot: {
    position: 'absolute',
    bottom: 0,
    end: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarDotInner: { width: 8, height: 8, borderRadius: 4 },
  alertButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertCount: {
    position: 'absolute',
    top: -2,
    end: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertCountText: { fontSize: 10, lineHeight: 14, fontWeight: '700' },
  hero: {
    borderRadius: radii.md,
    padding: spacing.lg,
    overflow: 'hidden',
  },
  watermark: { position: 'absolute', end: -40, top: -40 },
  heroTop: { marginBottom: spacing.md, gap: spacing.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  pulse: { width: 8, height: 8, borderRadius: 4 },
  heroMid: { marginVertical: spacing.sm, gap: spacing.sm },
  baseline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  heroTime: { fontSize: 15 },
  heroEmpty: { gap: spacing.md, marginTop: spacing.sm },
  ring: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringLabel: { fontSize: 10, lineHeight: 12 },
  ringValue: { fontWeight: '700', marginTop: 2 },
  ringUnit: { fontSize: 9, lineHeight: 12 },
  chips: {
    marginTop: spacing.md,
    padding: spacing.sm,
    borderRadius: radii.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  chip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: 4,
    borderRadius: radii.default,
  },
  chipActive: {
    transform: [{ scale: 1.05 }],
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  chipText: { fontSize: 11, lineHeight: 15 },
  chipIcon: { marginVertical: 4 },
  chipStatus: { marginTop: 4 },
  chipStatusEmpty: { height: 12, marginTop: 4 },
  section: { gap: spacing.xs },
  sectionHead: { paddingHorizontal: 4 },
  tiles: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
  },
  tileIcon: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileDetail: { fontSize: 10, lineHeight: 13 },
});
