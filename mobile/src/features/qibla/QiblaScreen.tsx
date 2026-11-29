import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Vibration,
  View,
  type ViewStyle,
} from 'react-native';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { palette, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import { Toggle } from '../../shared/ui/Toggle';
import { arabicDigits } from '../home/homeModel';
import { cityById, cityDisplayName, countryName } from '../location/cities';
import { locateWithGps, openAppSettings } from '../location/locationService';
import { useLocation } from '../location/locationStore';
import { distanceToKaabaKm, qiblaBearing } from '../prayer/engine';
import {
  compassPoint,
  formatDegrees,
  formatKm,
  isFacingQibla,
  unwrapAngle,
} from './qiblaModel';
import { useQiblaPrefs } from './qiblaPrefsStore';
import { type CompassReading, useCompass } from './useCompass';

const DIAL = 288;
/** Fixed tones from the design that do not change with the theme (the dial is emerald in both). */
const WHITE = palette.light.surfaceContainerLowest;
const KAABA_BLACK = palette.light.onSurface;
const KAABA_FRAME = palette.light.primary;

function withAlpha(hex: string, a: number): string {
  const channel = (i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `rgba(${channel(1)}, ${channel(3)}, ${channel(5)}, ${a})`;
}

/** False only once the app has gone to the background (the initial state can be 'unknown'). */
function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => setActive(s !== 'background'));
    return () => sub.remove();
  }, []);
  return active;
}

/**
 * Screen 23 (design/mobile/screens/23-qibla-compass). Location and accuracy, distance and bearing to the
 * Kaaba, the live compass with the "facing the Qibla" state, calibration guide, haptic toggle and location
 * options. The photo card with the verse needs a licensed photo and the verse from the verified Quran package
 * (Phase 2), so it is added then (IMPLEMENTATION_STATUS P3-T5).
 */
export function QiblaScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const focused = useIsFocused();
  const appActive = useAppActive();

  const location = useLocation(s => s.location);
  const reading = useCompass(location, focused && appActive);

  const qibla = location ? qiblaBearing(location) : null;
  const city = location?.cityId != null ? cityById(location.cityId) : undefined;

  const card: ViewStyle = { backgroundColor: colors.surfaceContainerLowest };

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: colors.surface }]}
      edges={['top']}
      testID="qibla-screen"
    >
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('qibla.back')}
            onPress={() => navigation.goBack()}
            style={styles.headerButton}
            testID="qibla-back"
          >
            <Icon name="arrow_forward" size={24} color={colors.primary} />
          </Pressable>
          <Image
            source={require('../../assets/images/noor-emblem.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <AppText variant="headlineSm" color={colors.primary} numberOfLines={1}>
            {t('qibla.title')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('qibla.account')}
          onPress={() => navigation.navigate('Main', { screen: 'Profile' } as never)}
          style={styles.headerButton}
        >
          <Icon name="account_circle" size={32} color={colors.secondary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Status & location */}
        <View style={[styles.card, styles.shadow, card, styles.gapSm]} testID="qibla-location">
          <View style={styles.between}>
            <View style={styles.rowXs}>
              <Icon
                name={location?.source === 'manual' ? 'edit_location_alt' : 'my_location'}
                size={20}
                filled
                color={colors.secondary}
              />
              <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                {location?.source === 'manual' ? t('qibla.sourceManual') : t('qibla.sourceGps')}
              </AppText>
            </View>
            {location && reading.status === 'live' && <AccuracyPill reading={reading} />}
          </View>
          {location ? (
            <View style={[styles.between, styles.alignStart]}>
              <View style={styles.shrink}>
                <AppText variant="headlineSm" color={colors.primary} numberOfLines={1} testID="qibla-city">
                  {city ? cityDisplayName(city) : t('qibla.noLocation')}
                </AppText>
                {city && (
                  <AppText variant="bodyMd" color={colors.onSurfaceVariant} numberOfLines={1}>
                    {countryName(city.countryCode)}
                  </AppText>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('qibla.changeCity')}
                onPress={() => navigation.navigate('CityPicker')}
                style={[styles.changeButton, { backgroundColor: colors.surfaceContainer }]}
              >
                <Icon name="edit_location_alt" size={16} color={colors.primary} />
                <AppText variant="labelMd" color={colors.primary}>
                  {t('qibla.change')}
                </AppText>
              </Pressable>
            </View>
          ) : (
            <View style={styles.gapMd}>
              <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                {t('home.locationNeeded')}
              </AppText>
              <Button
                testID="qibla-set-location"
                label={t('home.setLocation')}
                icon="location_on"
                onPress={() => navigation.navigate('LocationSettings')}
              />
            </View>
          )}
        </View>

        {location && qibla !== null && (
          <>
            <DistanceCard qibla={qibla} km={distanceToKaabaKm(location)} />
            <CompassStage qibla={qibla} reading={reading} />
            {reading.status !== 'unavailable' && (
              <>
                <CalibrationCard />
                <HapticCard />
              </>
            )}
          </>
        )}

        <PermissionsCard />
      </ScrollView>
    </SafeAreaView>
  );
}

function AccuracyPill({ reading }: { reading: Extract<CompassReading, { status: 'live' }> }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const tone =
    reading.accuracy === 'low'
      ? { bg: colors.errorContainer, ink: colors.error }
      : { bg: colors.secondaryContainer, ink: colors.onSecondaryContainer };
  const plusMinus =
    reading.accuracy === 'high' && reading.headingAccuracy !== null
      ? ` (±${arabicDigits(String(Math.max(1, Math.round(reading.headingAccuracy))))}°)`
      : '';
  const label =
    reading.accuracy === 'high'
      ? t('qibla.accuracyHigh') + plusMinus
      : reading.accuracy === 'medium'
      ? t('qibla.accuracyMedium')
      : t('qibla.accuracyLow');
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]} testID="qibla-accuracy">
      <View style={[styles.dot, { backgroundColor: reading.accuracy === 'low' ? colors.error : colors.secondary }]} />
      <AppText variant="labelMd" color={tone.ink} style={styles.bold}>
        {label}
      </AppText>
    </View>
  );
}

function DistanceCard({ qibla, km }: { qibla: number; km: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const point = compassPoint(qibla);
  return (
    <View style={[styles.card, styles.shadow, styles.clip, { backgroundColor: colors.surfaceContainerLowest }]}>
      <Svg width={112} height={112} viewBox="0 0 100 100" style={styles.star} pointerEvents="none">
        <Path d="M50 0 L61 39 L100 50 L61 61 L50 100 L39 61 L0 50 L39 39 Z" fill={withAlpha(colors.primary, 0.05)} />
      </Svg>
      <View style={styles.grid}>
        <View style={[styles.half, styles.gapXs]}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('qibla.distance')}
          </AppText>
          <View style={styles.baseline}>
            <AppText variant="headlineXlMobile" color={colors.primary} testID="qibla-distance">
              {formatKm(km)}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
              {t('qibla.km')}
            </AppText>
          </View>
          <View style={styles.rowXs}>
            <Icon name="straight" size={14} color={colors.secondary} />
            <AppText variant="labelMd" color={colors.secondary}>
              {t('qibla.greatCircle')}
            </AppText>
          </View>
        </View>
        <View style={[styles.half, styles.gapXs, styles.alignEnd]}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('qibla.bearing')}
          </AppText>
          <View style={styles.baseline}>
            <AppText variant="headlineXlMobile" color={colors.tertiaryContainer} testID="qibla-bearing">
              {formatDegrees(qibla)}
            </AppText>
            <AppText variant="labelNumeric" color={colors.onSurfaceVariant}>
              {point.en}
            </AppText>
          </View>
          <AppText variant="labelMd" color={colors.onTertiaryContainer}>
            {point.ar}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const CARDINALS = [
  { key: 'north', angle: 0 },
  { key: 'east', angle: 90 },
  { key: 'south', angle: 180 },
  { key: 'west', angle: 270 },
] as const;

function CompassStage({ qibla, reading }: { qibla: number; reading: CompassReading }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const haptics = useQiblaPrefs(s => s.haptics);
  const live = reading.status === 'live';
  const heading = live ? reading.heading : null;
  const aligned = heading !== null && isFacingQibla(qibla, heading);

  // Continuous dial angle so the dial never spins the long way round across north.
  const dialAngle = useRef<number | null>(null);
  if (heading !== null) {
    dialAngle.current = unwrapAngle(dialAngle.current, heading);
  }
  const rotation = -(dialAngle.current ?? 0);

  const wasAligned = useRef(false);
  useEffect(() => {
    if (aligned && !wasAligned.current && haptics) {
      Vibration.vibrate([0, 25, 40, 25]);
    }
    wasAligned.current = aligned;
  }, [aligned, haptics]);

  const tickColor = withAlpha(colors.onPrimaryContainer, 0.6);
  const labelColor = withAlpha(colors.onPrimaryContainer, 0.8);

  return (
    <View style={styles.stage} testID="qibla-compass">
      <View
        style={[styles.banner, styles.shadowMd, { backgroundColor: colors.primaryContainer }, !aligned && styles.hidden]}
        accessibilityElementsHidden={!aligned}
        importantForAccessibility={aligned ? 'yes' : 'no-hide-descendants'}
        accessibilityLiveRegion="polite"
        testID={aligned ? 'qibla-facing' : undefined}
      >
        <Icon name="stars" size={18} filled color={colors.tertiaryFixed} />
        <AppText variant="headlineSm" color={WHITE}>
          {t('qibla.facing')}
        </AppText>
        <View style={[styles.dot, { backgroundColor: colors.tertiaryFixed }]} />
      </View>

      <View style={styles.dialBox}>
        {aligned && <View style={[styles.glow, { backgroundColor: withAlpha(colors.tertiaryFixed, 0.15) }]} />}
        <View
          style={[
            styles.wheel,
            styles.shadowXl,
            { backgroundColor: colors.primaryContainer, transform: [{ rotate: `${rotation}deg` }] },
          ]}
          testID="qibla-dial"
        >
          <Svg width={DIAL - 24} height={DIAL - 24} viewBox="0 0 200 200" style={styles.pattern} pointerEvents="none">
            <Circle cx={100} cy={100} r={92} stroke={colors.onPrimaryContainer} strokeWidth={0.8} strokeDasharray="2,3" fill="none" />
            <Circle cx={100} cy={100} r={82} stroke={colors.onPrimaryContainer} strokeWidth={0.8} fill="none" />
            <Circle cx={100} cy={100} r={62} stroke={colors.onPrimaryContainer} strokeWidth={0.8} fill="none" />
            <Rect x={50} y={50} width={100} height={100} rx={4} stroke={colors.onPrimaryContainer} strokeWidth={0.8} fill="none" rotation={45} origin="100, 100" />
            <Rect x={50} y={50} width={100} height={100} rx={4} stroke={colors.onPrimaryContainer} strokeWidth={0.8} fill="none" />
          </Svg>

          {CARDINALS.map(({ key, angle }) => {
            const north = key === 'north';
            return (
              <View key={key} style={[styles.overlay, { transform: [{ rotate: `${angle}deg` }] }]} pointerEvents="none">
                <View style={styles.cardinal}>
                  <AppText
                    variant="headlineSm"
                    color={north ? colors.error : labelColor}
                    style={[styles.cardinalText, north && styles.bold, { transform: [{ rotate: `${-angle}deg` }] }]}
                  >
                    {t(`qibla.${key}`)}
                  </AppText>
                  <View style={[north ? styles.northTick : styles.tick, { backgroundColor: north ? colors.error : tickColor }]} />
                </View>
              </View>
            );
          })}

          {/* Golden Qibla beam and Kaaba marker, fixed at the Qibla bearing on the dial. */}
          <View style={[styles.overlay, { transform: [{ rotate: `${qibla}deg` }] }]} pointerEvents="none" testID="qibla-kaaba">
            <Svg width={6} height={112} style={styles.beam}>
              <Defs>
                <LinearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.tertiaryFixed} stopOpacity={1} />
                  <Stop offset="0.5" stopColor={colors.tertiaryFixed} stopOpacity={1} />
                  <Stop offset="1" stopColor={colors.tertiaryFixed} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={6} height={112} rx={3} fill="url(#beam)" />
            </Svg>
            <View style={[styles.kaabaBox, styles.shadowMd, { backgroundColor: KAABA_FRAME }]}>
              <View style={[styles.kaaba, { backgroundColor: KAABA_BLACK }]}>
                <View style={[styles.kiswah, { backgroundColor: colors.tertiaryFixed }]} />
                <Icon name="mosque" size={14} filled color={colors.tertiaryFixed} style={styles.kaabaIcon} />
              </View>
            </View>
          </View>
        </View>

        {/* Centre hub: kept upright so the heading stays readable while the dial turns. */}
        <View style={styles.hubBox} pointerEvents="none">
          <View style={[styles.hub, { backgroundColor: colors.surfaceContainerLowest }]}>
            <Icon name="navigation" size={22} color={colors.primary} />
            <AppText variant="headlineXlMobile" color={colors.primary} testID="qibla-heading">
              {heading !== null ? formatDegrees(heading) : '—'}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('qibla.currentHeading')}
            </AppText>
          </View>
        </View>

        <View style={[styles.crosshair, { backgroundColor: colors.tertiaryFixed }]} />
      </View>

      <View style={[styles.rowXs, styles.note]}>
        <Icon name="sensors" size={16} color={colors.secondary} />
        <AppText variant="labelMd" color={colors.onSurfaceVariant} align="center" style={styles.shrink} testID="qibla-sensor-note">
          {reading.status === 'unavailable' ? t('qibla.noSensor') : t('qibla.sensorNote')}
        </AppText>
      </View>
    </View>
  );
}

function CalibrationCard() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.card, styles.shadow, styles.row, styles.alignStart, { backgroundColor: colors.surfaceContainerLowest }]}>
      <View style={[styles.iconCircle, { backgroundColor: colors.surfaceContainer }]}>
        <Icon name="all_inclusive" size={22} color={colors.primary} />
      </View>
      <View style={[styles.flex, styles.gapXs]}>
        <View style={styles.between}>
          <AppText variant="headlineSm" color={colors.primary} style={styles.shrink}>
            {t('qibla.calibrationTitle')}
          </AppText>
          <View style={[styles.badge, { backgroundColor: colors.surfaceContainer }]}>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('qibla.calibrationBadge')}
            </AppText>
          </View>
        </View>
        <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
          {t('qibla.calibrationBody')}
        </AppText>
      </View>
    </View>
  );
}

function HapticCard() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const haptics = useQiblaPrefs(s => s.haptics);
  const setHaptics = useQiblaPrefs(s => s.setHaptics);
  return (
    <View style={[styles.card, styles.shadow, styles.between, { backgroundColor: colors.surfaceContainerLowest }]}>
      <View style={[styles.row, styles.shrink]}>
        <View style={[styles.iconCircleSm, { backgroundColor: colors.secondaryContainer }]}>
          <Icon name="vibration" size={18} color={colors.onSecondaryContainer} />
        </View>
        <View style={styles.shrink}>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('qibla.hapticTitle')}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {t('qibla.hapticBody')}
          </AppText>
        </View>
      </View>
      <Toggle
        testID="qibla-haptics"
        value={haptics}
        onValueChange={setHaptics}
        accessibilityLabel={t('qibla.hapticTitle')}
      />
    </View>
  );
}

function PermissionsCard() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const [granted, setGranted] = useState(false);
  const [busy, setBusy] = useState(false);

  const checkPermission = useCallback(() => {
    if (Platform.OS !== 'android') {
      return;
    }
    PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION)
      .then(setGranted)
      .catch(() => setGranted(false));
  }, []);
  useFocusEffect(checkPermission);

  const refresh = async () => {
    setBusy(true);
    try {
      const result = await locateWithGps();
      if (!result.ok && result.reason === 'blocked') {
        await openAppSettings();
      }
    } finally {
      setBusy(false);
      checkPermission();
    }
  };

  return (
    <View style={[styles.card, styles.gapSm, { backgroundColor: colors.surfaceContainer }]}>
      <View style={[styles.between, styles.alignStart]}>
        <View style={styles.row}>
          <Icon name="format_image_left" size={20} color={colors.primary} />
          <AppText variant="headlineSm" color={colors.primary}>
            {t('qibla.permissionsTitle')}
          </AppText>
        </View>
        {granted && (
          <View style={[styles.badge, { backgroundColor: colors.surfaceContainerLowest }]} testID="qibla-permission-on">
            <AppText variant="labelMd" color={colors.secondary}>
              {t('qibla.permissionsOn')}
            </AppText>
          </View>
        )}
      </View>
      <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
        {t('qibla.permissionsBody')}
      </AppText>
      <View style={[styles.row, styles.buttons]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('CityPicker')}
          style={({ pressed }) => [styles.primaryPill, styles.shadow, { backgroundColor: colors.primary }, pressed && styles.pressed]}
          testID="qibla-other-city"
        >
          <Icon name="travel_explore" size={18} color={colors.onPrimary} />
          <AppText variant="headlineSm" color={colors.onPrimary}>
            {t('qibla.otherCity')}
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('qibla.refresh')}
          accessibilityState={{ busy }}
          disabled={busy}
          onPress={refresh}
          style={[styles.refresh, { backgroundColor: colors.surfaceContainerLowest }]}
          testID="qibla-refresh"
        >
          {busy ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Icon name="refresh" size={18} color={colors.primary} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  alignStart: { alignItems: 'flex-start' },
  alignEnd: { alignItems: 'flex-end' },
  shrink: { flexShrink: 1 },
  gapXs: { gap: spacing.xs },
  gapSm: { gap: spacing.sm },
  gapMd: { gap: spacing.md },
  bold: { fontWeight: '700' },
  hidden: { opacity: 0 },
  pressed: { transform: [{ scale: 0.95 }] },
  clip: { overflow: 'hidden' },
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
  shadowXl: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.1,
    shadowRadius: 25,
    elevation: 12,
  },
  header: {
    height: 64,
    paddingHorizontal: spacing.margin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 28, height: 28 },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl + spacing.xs, gap: spacing.lg },
  card: { borderRadius: radii.md, padding: spacing.md },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  changeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.default,
  },
  star: { position: 'absolute', end: -24, bottom: -24 },
  grid: { flexDirection: 'row', gap: spacing.md },
  half: { flex: 1, justifyContent: 'center' },
  baseline: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  stage: { alignItems: 'center', paddingVertical: spacing.md },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    marginBottom: spacing.md,
  },
  dialBox: { width: DIAL, height: DIAL, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: DIAL + 24, height: DIAL + 24, borderRadius: (DIAL + 24) / 2 },
  wheel: { width: DIAL, height: DIAL, borderRadius: DIAL / 2, alignItems: 'center', justifyContent: 'center' },
  pattern: { position: 'absolute', top: 12, start: 12, opacity: 0.2 },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center' },
  cardinal: { alignItems: 'center', paddingTop: 8 },
  cardinalText: { lineHeight: 20 },
  northTick: { width: 4, height: 12, borderRadius: 2, marginTop: 4 },
  tick: { width: 2, height: 10, borderRadius: 1, marginTop: 4 },
  beam: { position: 'absolute', top: 8 },
  kaabaBox: {
    position: 'absolute',
    top: -8,
    width: 40,
    height: 40,
    borderRadius: radii.default,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kaaba: { width: 28, height: 28, borderRadius: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  kiswah: { position: 'absolute', top: 6, start: 0, end: 0, height: 4 },
  kaabaIcon: { marginTop: 4 },
  hubBox: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  hub: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
  crosshair: { position: 'absolute', top: 0, width: 4, height: 14, borderRadius: 2 },
  note: { marginTop: spacing.md, paddingHorizontal: spacing.md },
  iconCircle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  iconCircleSm: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radii.sm },
  buttons: { paddingTop: 4 },
  primaryPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radii.full,
  },
  refresh: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
