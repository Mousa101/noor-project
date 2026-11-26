import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import { IconName } from '../../shared/ui/iconCodepoints';

const slides: { key: 'quran' | 'adhkar' | 'prayer'; icon: IconName }[] = [
  { key: 'quran', icon: 'menu_book' },
  { key: 'adhkar', icon: 'spa' },
  { key: 'prayer', icon: 'explore' },
];

// Each circle uses a container colour role with its matching "on" role for the icon, so the pair keeps
// its contrast in both light and dark themes.
const features: {
  key: 'mushaf' | 'adhkar' | 'shorts';
  icon: IconName;
  tint: 'secondaryContainer' | 'tertiaryFixed';
  ink: 'onSecondaryContainer' | 'tertiaryContainer';
}[] = [
  { key: 'mushaf', icon: 'auto_stories', tint: 'secondaryContainer', ink: 'onSecondaryContainer' },
  { key: 'adhkar', icon: 'favorite', tint: 'tertiaryFixed', ink: 'tertiaryContainer' },
  { key: 'shorts', icon: 'podcasts', tint: 'secondaryContainer', ink: 'onSecondaryContainer' },
];

interface WelcomeScreenProps {
  onSignIn: () => void;
  onExploreAsGuest: () => void;
}

/**
 * Screen 29 (design/mobile/screens/29-onboarding-welcome): three steps advanced with "المتابعة".
 * The hero photograph in the export is a remote Stitch placeholder, not a production asset, so the hero keeps
 * the design's frame, icon and badge on the primary container colour until the real image is supplied.
 */
export function WelcomeScreen({ onSignIn, onExploreAsGuest }: WelcomeScreenProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [index, setIndex] = useState(0);
  const slide = slides[index];
  const isLast = index === slides.length - 1;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.canvas }]} testID="welcome-screen">
      <View style={styles.header}>
        <View style={styles.brand}>
          <View style={[styles.brandMark, { backgroundColor: colors.primaryContainer }]}>
            <Icon name="flare" size={22} color={colors.gold} filled />
          </View>
          <AppText variant="headlineLg">{t('welcome.brand')}</AppText>
        </View>
        <Pressable accessibilityRole="button" onPress={onSignIn} hitSlop={12} style={styles.skip}>
          <AppText variant="bodyLg" color={colors.secondarySage}>
            {t('welcome.skip')}
          </AppText>
          <Icon name="arrow_forward" size={22} color={colors.secondarySage} style={styles.flipForRtl} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.hero, { backgroundColor: colors.primaryContainer }]}>
          <View style={[styles.heroIcon, { backgroundColor: colors.surfaceCard }]}>
            <Icon name={slide.icon} size={34} color={colors.tertiary} />
          </View>
          <View style={[styles.heroBadge, { backgroundColor: colors.surfaceContainerHigh }]}>
            <AppText variant="bodyMd">{t(`welcome.slides.${slide.key}.badge`)}</AppText>
          </View>
        </View>

        <AppText variant="headlineXlMobile" align="center" accessibilityRole="header">
          {t(`welcome.slides.${slide.key}.title`)}
        </AppText>
        <AppText variant="bodyLg" color={colors.onSurfaceVariant} align="center">
          {t(`welcome.slides.${slide.key}.body`)}
        </AppText>

        <View style={styles.dots} accessibilityLabel={`${index + 1} / ${slides.length}`}>
          {slides.map((s, i) => (
            <View
              key={s.key}
              style={[styles.dot, i === index ? [styles.dotActive, { backgroundColor: colors.onTertiaryContainer }] : [styles.dotInactive, { backgroundColor: colors.outline }]]}
            />
          ))}
        </View>

        <View style={styles.features}>
          {features.map(feature => (
            <View key={feature.key} style={[styles.featureCard, { backgroundColor: colors.surfaceCard, borderColor: colors.border }]}>
              <View style={[styles.featureIcon, { backgroundColor: colors[feature.tint] }]}>
                <Icon name={feature.icon} size={22} color={colors[feature.ink]} />
              </View>
              <AppText variant="headlineSm" style={styles.featureTitle} align="center">
                {t(`welcome.features.${feature.key}.title`)}
              </AppText>
              <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
                {t(`welcome.features.${feature.key}.subtitle`)}
              </AppText>
            </View>
          ))}
        </View>

        <Button
          testID="welcome-continue"
          label={t('welcome.continue')}
          icon="arrow_forward"
          iconPosition="trailing"
          iconColor={colors.gold}
          onPress={() => (isLast ? onSignIn() : setIndex(index + 1))}
        />
        <Button testID="welcome-guest" label={t('welcome.exploreAsGuest')} variant="tonal" onPress={onExploreAsGuest} />

        <View style={styles.adFree}>
          <Icon name="verified_user" size={18} color={colors.textSecondary} />
          <AppText variant="bodyMd" color={colors.textSecondary}>
            {t('welcome.adFree')}
          </AppText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.margin,
    paddingVertical: spacing.sm,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandMark: { width: 44, height: 44, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center' },
  skip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  // Material "arrow_forward" points right; the design's skip arrow points left (towards the next step in RTL).
  flipForRtl: { transform: [{ scaleX: -1 }] },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl, gap: spacing.md },
  hero: { height: 210, borderRadius: radii.xl, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  heroIcon: { width: 72, height: 72, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center' },
  heroBadge: { borderRadius: radii.full, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginVertical: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: radii.full },
  dotActive: { width: 36 },
  dotInactive: { opacity: 0.45 },
  features: { flexDirection: 'row', gap: spacing.sm },
  featureCard: {
    flex: 1,
    borderRadius: radii.lg,
    borderWidth: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    gap: spacing.xs,
  },
  featureIcon: { width: 40, height: 40, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { fontSize: 15 },
  adFree: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
