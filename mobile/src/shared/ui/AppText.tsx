import React from 'react';
import { StyleSheet, Text, TextProps } from 'react-native';
import { TypographyVariant, typography } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';

interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  color?: string;
  align?: 'auto' | 'left' | 'right' | 'center';
}

/** Text in one of the DESIGN.md typography roles. Use `quranDisplay*` only for text from the verified Quran package. */
export function AppText({ variant = 'bodyMd', color, align, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  return (
    <Text
      {...rest}
      style={[styles.unclipped, typography[variant], { color: color ?? colors.textMain }, align ? { textAlign: align } : null, style]}
    />
  );
}

const styles = StyleSheet.create({
  // The design's line heights are lower than the Arabic letters drawn in them, and React Native clips text to its box
  // unless told otherwise: the dots of a final "ي" and marks above the letters were cut off.
  unclipped: { overflow: 'visible' },
});
