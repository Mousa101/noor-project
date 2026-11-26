import React from 'react';
import { Image, StatusBar, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { palette, radii, spacing, typography } from '../../app/theme/tokens';
import { AppText } from '../../shared/ui/AppText';
import { appVersion } from '../../shared/config/appVersion';

const emblem = require('../../assets/images/noor-emblem.png');

/**
 * Screen 28 (design/mobile/screens/28-splash). Shown while the session is restored.
 *
 * The approved design also shows the basmala and Ar-Ra'd 13:28. Quranic text may only come from the verified
 * Quran package (CLAUDE.md rule 1, decision D-02), which does not exist yet, so those two slots stay empty
 * until Phase 2 wires them to the package. Nothing else of the design is changed.
 */
export function SplashScreen() {
  const { t } = useTranslation();
  const gold = palette.light.gold;

  return (
    <View style={styles.root} testID="splash-screen">
      <StatusBar barStyle="light-content" />
      <View style={styles.basmalaSlot} />

      <View style={styles.center}>
        <View style={styles.emblemRing}>
          <Image source={emblem} style={styles.emblem} accessibilityIgnoresInvertColors accessibilityLabel={t('app.name')} />
        </View>

        <AppText style={[styles.wordmark, { color: gold }]}>{t('app.name')}</AppText>
        <AppText variant="headlineSm" color="#a8cfc1" align="center">
          {t('splash.tagline')}
        </AppText>

        <View style={styles.divider}>
          <View style={[styles.dot, { backgroundColor: gold }]} />
          <View style={[styles.rule, { backgroundColor: gold }]} />
          <View style={[styles.dot, { backgroundColor: gold }]} />
        </View>

        <View style={styles.verseSlot} />
      </View>

      <View style={styles.footer}>
        <View style={styles.progress}>
          <View style={[styles.progressDot, styles.progressDim]} />
          <View style={[styles.progressDot, { backgroundColor: palette.light.tertiaryFixed }]} />
          <View style={[styles.progressDot, styles.progressDim]} />
        </View>
        <AppText style={styles.waqf} color="#80a799">
          {t('splash.waqf')}
        </AppText>
        <AppText variant="labelMd" color="#80a799">
          {t('splash.release')} • {appVersion}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.light.primary, paddingHorizontal: spacing.lg },
  basmalaSlot: { height: 120 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  emblemRing: {
    width: 176,
    height: 176,
    borderRadius: radii.full,
    borderWidth: 10,
    borderColor: '#0b3329',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#03271e',
  },
  emblem: { width: 156, height: 156, borderRadius: radii.full },
  // Amiri needs a tall line box on Android (DESIGN.md: sacred script ≥ 1.8×). Too tight a lineHeight displaced
  // the damma and no lineHeight clipped the glyphs on device (risk R-19); 2× with centred glyphs renders correctly.
  wordmark: {
    fontFamily: typography.quranDisplay.fontFamily,
    fontSize: 48,
    lineHeight: 96,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, opacity: 0.7 },
  dot: { width: 8, height: 8, borderRadius: radii.full },
  rule: { width: 72, height: 1 },
  verseSlot: { height: 120 },
  footer: { alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.xl },
  progress: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  progressDot: { width: 10, height: 10, borderRadius: radii.full },
  progressDim: { backgroundColor: '#5b7a6e' },
  waqf: { ...typography.quranDisplayMobile, fontSize: 18, lineHeight: 32 },
});
