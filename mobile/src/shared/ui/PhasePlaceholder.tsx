import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from './AppText';

interface PhasePlaceholderProps {
  title: string;
  /** Roadmap phase that implements the approved design for this screen. */
  phase: 2 | 3 | 4 | 5;
  /** Approved Stitch screen(s) this placeholder stands in for, e.g. "01". */
  designRef: string;
}

/**
 * Development-only stand-in for a tab whose approved design is implemented in a later phase. It is
 * deliberately plain: it must not be mistaken for, or replace, the approved Stitch design.
 */
export function PhasePlaceholder({ title, phase, designRef }: PhasePlaceholderProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.canvas }]} edges={['top']}>
      <View style={styles.center}>
        <AppText variant="headlineLg">{title}</AppText>
        <AppText variant="bodyMd" color={colors.textSecondary} align="center">
          {t('placeholder.body', { phase: t(`phases.${phase}`) })}
        </AppText>
        <AppText variant="bodySecondaryEn" color={colors.textSecondary}>
          design/mobile/screens/{designRef}
        </AppText>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.lg },
});
