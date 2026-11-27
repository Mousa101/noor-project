import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { elevation, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import { qiblaBearing } from '../prayer/engine';
import { type City, cityById, cityDisplayName } from './cities';
import { chooseCity, locateWithGps, openAppSettings } from './locationService';
import { useLocation } from './locationStore';

/** The four cities the design links under "مدن شائعة" (GeoNames ids: Makkah, Riyadh, Cairo, Dubai). */
const POPULAR_CITY_IDS = [104515, 108410, 360630, 292223];

/** Hold the design's success state long enough to read the Qibla direction it reveals. */
const SUCCESS_PAUSE_MS = 2500;

type GpsState = 'idle' | 'locating' | 'success' | 'denied' | 'blocked';

interface LocationOnboardingScreenProps {
  onDone: () => void;
  onLater: () => void;
  onChooseCityManually: () => void;
}

/**
 * Screen 32 (design/mobile/screens/32-onboarding-location), step 1 of 2. Approximate, foreground-only location,
 * processed on the device (ADR-029). The "241°" in the mockup is sample text: the Qibla slot stays empty until
 * a real location exists (ADR-023). Success and failure labels are the design's own (its script).
 */
export function LocationOnboardingScreen({ onDone, onLater, onChooseCityManually }: LocationOnboardingScreenProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const location = useLocation(s => s.location);
  const [gps, setGps] = useState<GpsState>('idle');
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (doneTimer.current) {
      clearTimeout(doneTimer.current);
    }
  }, []);

  const popular = POPULAR_CITY_IDS.map(cityById).filter((c): c is City => c !== undefined);
  const qibla = location ? Math.round(qiblaBearing(location)) : null;

  const finishSoon = () => {
    doneTimer.current = setTimeout(onDone, SUCCESS_PAUSE_MS);
  };

  const onGps = async () => {
    if (gps === 'blocked') {
      await openAppSettings();
      setGps('idle');
      return;
    }
    setGps('locating');
    const result = await locateWithGps();
    if (result.ok) {
      setGps('success');
      finishSoon();
    } else {
      setGps(result.reason === 'blocked' ? 'blocked' : 'denied');
    }
  };

  const onPopular = (city: City) => {
    chooseCity(city);
    setGps('success');
    finishSoon();
  };

  const gpsLabel =
    gps === 'success' ? t('location.gpsSuccess') : gps === 'denied' || gps === 'blocked' ? t('location.gpsDenied') : t('location.gps');

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.canvas }]} testID="location-onboarding-screen">
      <ScrollView contentContainerStyle={styles.content}>
        {/* Top bar and skip */}
        <View style={styles.topBar}>
          <View style={styles.brand}>
            <Icon name="explore" size={24} color={colors.secondary} />
            <AppText variant="labelMd" color={colors.secondary}>
              {t('location.brand')}
            </AppText>
          </View>
          <Pressable accessibilityRole="button" onPress={onLater} hitSlop={12} testID="location-later">
            <AppText variant="labelMd" color={colors.secondary}>
              {t('location.later')}
            </AppText>
          </Pressable>
        </View>

        {/* Step and progress */}
        <View style={styles.progressBlock}>
          <View style={styles.progressLabels}>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('location.step')}
            </AppText>
            <AppText variant="labelMd" color={colors.secondary}>
              {t('location.stepTitle')}
            </AppText>
          </View>
          <View style={[styles.track, { backgroundColor: colors.surfaceContainer }]}>
            <View style={[styles.trackFill, { backgroundColor: colors.secondary }]} />
          </View>
        </View>

        {/* Compass medallion */}
        <View style={styles.medallionWrap}>
          <View style={[styles.glow, { backgroundColor: colors.tertiaryFixed }]} />
          <View style={[styles.outer, { backgroundColor: colors.surfaceContainerLow }]}>
            <View style={[styles.ring, styles.ringDashed, { borderColor: colors.outlineVariant }]} />
            <View style={[styles.ring, styles.ringInner, { borderColor: colors.outlineVariant }]} />
            <View style={[styles.starSquare, { borderColor: colors.outlineVariant }]} />
            <View style={[styles.starSquare, styles.starRotated, { borderColor: colors.outlineVariant }]} />
            <View style={[styles.dot, styles.dotNorth, { backgroundColor: colors.gold }]} />
            <View style={[styles.dot, styles.dotEast, { backgroundColor: colors.outlineVariant }]} />
            <View style={[styles.dot, styles.dotSouth, { backgroundColor: colors.outlineVariant }]} />
            <View style={[styles.dot, styles.dotWest, { backgroundColor: colors.outlineVariant }]} />
            <View style={[styles.dial, elevation.floating, { backgroundColor: colors.surfaceContainerLowest }]}>
              <View style={[styles.northMarker, { borderBottomColor: colors.tertiaryContainer }]} />
              <View style={[styles.kaabaBadge, { backgroundColor: colors.primaryContainer }]}>
                <Icon name="mosque" size={30} color={colors.tertiaryFixed} filled />
              </View>
              <View style={styles.qiblaRow}>
                {qibla !== null && (
                  <>
                    <AppText variant="labelNumeric" color={colors.secondary} testID="qibla-degrees">
                      {`${qibla}°`}
                    </AppText>
                    <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                      {t('location.qibla')}
                    </AppText>
                  </>
                )}
              </View>
            </View>
          </View>
        </View>

        {/* Headline */}
        <View style={styles.headline}>
          <AppText variant="headlineXlMobile" color={colors.primary} align="center">
            {t('location.title')}
          </AppText>
          <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
            {t('location.body')}
          </AppText>
        </View>

        {/* Benefit cards */}
        <View style={styles.cards}>
          <BenefitCard
            icon="schedule"
            tint={colors.secondaryContainer}
            ink={colors.onSecondaryContainer}
            title={t('location.prayerTitle')}
            badge={t('location.prayerBadge')}
            body={t('location.prayerBody')}
          />
          <BenefitCard
            icon="explore"
            tint={colors.surfaceContainerHighest}
            ink={colors.secondary}
            title={t('location.qiblaTitle')}
            badge={t('location.qiblaBadge')}
            body={t('location.qiblaBody')}
          />
        </View>

        {/* Privacy */}
        <View style={[styles.privacy, { backgroundColor: colors.surfaceContainerLow }]}>
          <Icon name="verified_user" size={24} color={colors.secondary} filled />
          <AppText variant="bodyMd" color={colors.onSurfaceVariant} style={styles.flex}>
            {t('location.privacy')}
          </AppText>
        </View>

        {/* Actions */}
        <Button
          testID="location-gps"
          label={gpsLabel}
          onPress={onGps}
          icon="my_location"
          iconColor={colors.tertiaryFixed}
          iconFilled
          loading={gps === 'locating'}
          disabled={gps === 'success'}
          backgroundColor={gps === 'success' ? colors.secondary : colors.primaryContainer}
        />

        <View style={styles.manualBlock}>
          <Pressable
            testID="location-manual"
            accessibilityRole="button"
            onPress={onChooseCityManually}
            style={({ pressed }) => [
              styles.manual,
              { backgroundColor: pressed ? colors.surfaceContainer : colors.surfaceContainerLowest },
            ]}>
            <View style={styles.manualLabel}>
              <Icon name="location_city" size={24} color={colors.secondary} />
              <AppText variant="headlineSm" color={colors.primary}>
                {t('location.manual')}
              </AppText>
            </View>
            <Icon name="arrow_back_ios" size={22} color={colors.outline} />
          </Pressable>

          <View style={styles.popular}>
            <AppText variant="labelMd" color={colors.outline}>
              {t('location.popular')}
            </AppText>
            {popular.map((city, i) => (
              <React.Fragment key={city.id}>
                {i > 0 && (
                  <AppText variant="labelMd" color={colors.outline}>
                    •
                  </AppText>
                )}
                <Pressable accessibilityRole="button" onPress={() => onPopular(city)} hitSlop={8} testID={`popular-city-${city.id}`}>
                  <AppText variant="labelMd" color={colors.secondary}>
                    {cityDisplayName(city)}
                  </AppText>
                </Pressable>
              </React.Fragment>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

interface BenefitCardProps {
  icon: 'schedule' | 'explore';
  tint: string;
  ink: string;
  title: string;
  badge: string;
  body: string;
}

function BenefitCard({ icon, tint, ink, title, badge, body }: BenefitCardProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, elevation.floating, { backgroundColor: colors.surfaceContainerLowest }]}>
      <View style={[styles.cardIcon, { backgroundColor: tint }]}>
        <Icon name={icon} size={24} color={ink} filled />
      </View>
      <View style={styles.flex}>
        <View style={styles.cardHeader}>
          <AppText variant="headlineSm" color={colors.primary} style={styles.cardTitle}>
            {title}
          </AppText>
          <View style={[styles.badge, { backgroundColor: colors.surfaceContainer }]}>
            <AppText variant="labelMd" color={colors.secondary}>
              {badge}
            </AppText>
          </View>
        </View>
        <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
          {body}
        </AppText>
      </View>
    </View>
  );
}

const OUTER = 176;
const DIAL = 128;

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.md },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  progressBlock: { gap: spacing.xs, marginBottom: spacing.lg },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  track: { height: 6, borderRadius: radii.full, overflow: 'hidden', flexDirection: 'row' },
  trackFill: { width: '50%', height: '100%', borderRadius: radii.full },
  medallionWrap: { alignItems: 'center', justifyContent: 'center', marginVertical: spacing.md, paddingVertical: spacing.sm },
  // The design's glow is a blur (blur-2xl), which React Native cannot draw without another dependency;
  // a faint disc stays subtle in both themes.
  glow: { position: 'absolute', width: 192, height: 192, borderRadius: 96, opacity: 0.12 },
  outer: { width: OUTER, height: OUTER, borderRadius: OUTER / 2, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderRadius: radii.full },
  ringDashed: { width: 164, height: 164, borderWidth: 1.5, borderStyle: 'dashed' },
  ringInner: { width: 140, height: 140, borderWidth: 1 },
  starSquare: { position: 'absolute', width: 100, height: 100, borderWidth: 1, borderRadius: 4 },
  starRotated: { transform: [{ rotate: '45deg' }] },
  dot: { position: 'absolute', width: 5, height: 5, borderRadius: 3 },
  dotNorth: { top: 4.5, width: 7, height: 7, borderRadius: 4 },
  dotEast: { right: 5.5 },
  dotSouth: { bottom: 5.5 },
  dotWest: { left: 5.5 },
  dial: {
    width: DIAL,
    height: DIAL,
    borderRadius: DIAL / 2,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.sm,
  },
  northMarker: {
    position: 'absolute',
    top: -6,
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderBottomWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  kaabaBadge: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  qiblaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 18 },
  headline: { alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm, marginBottom: spacing.lg },
  cards: { gap: spacing.sm, marginBottom: spacing.lg },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.md, borderRadius: radii.xl },
  cardIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2, gap: spacing.xs },
  // Long titles wrap on narrow phones instead of being cut; the badge keeps its size.
  cardTitle: { flexShrink: 1 },
  badge: { flexShrink: 0, paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.full },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radii.xl, marginBottom: spacing.xl },
  manualBlock: { gap: 6, marginTop: spacing.sm },
  manual: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    ...elevation.floating,
  },
  manualLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  popular: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 4 },
});
