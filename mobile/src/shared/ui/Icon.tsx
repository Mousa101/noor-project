import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle } from 'react-native';
import { fonts } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { IconName, iconCodepoints } from './iconCodepoints';

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  /** The designs use FILL 1 for active/emphasised icons (e.g. the selected tab). */
  filled?: boolean;
  style?: StyleProp<TextStyle>;
  /** Decorative by default; pass a label when the icon is the only content of a control. */
  accessibilityLabel?: string;
}

/** Material Symbols Outlined, rendered from the subset fonts bundled with the app (UI_MAPPING §1). */
export function Icon({ name, size = 24, color, filled = false, style, accessibilityLabel }: IconProps) {
  const { colors } = useTheme();
  return (
    <Text
      allowFontScaling={false}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
      style={[
        styles.icon,
        { fontFamily: filled ? fonts.iconsFilled : fonts.icons, fontSize: size, lineHeight: size, color: color ?? colors.textMain },
        style,
      ]}>
      {String.fromCodePoint(iconCodepoints[name])}
    </Text>
  );
}

const styles = StyleSheet.create({
  icon: { includeFontPadding: false, textAlignVertical: 'center', textAlign: 'center' },
});
