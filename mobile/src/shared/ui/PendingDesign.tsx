import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from './AppText';

interface PendingDesignProps {
  /** Gap id in UI_MAPPING §5, e.g. "M14". */
  gapRef: string;
}

/**
 * Stands in for a screen that an approved design links to but that has no approved design yet
 * (CLAUDE.md rule 5: raise the gap, do not invent the UI). Deliberately plain.
 */
export function PendingDesign({ gapRef }: PendingDesignProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[styles.root, { backgroundColor: colors.canvas }]} testID="pending-design">
      <AppText variant="headlineLg">{t('pendingDesign.title')}</AppText>
      <AppText variant="bodyMd" color={colors.textSecondary} align="center">
        {t('pendingDesign.body', { ref: gapRef })}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.lg },
});
