import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { layout, radii, spacing, typography } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { IconName } from './iconCodepoints';

type Variant = 'primary' | 'secondary' | 'tonal' | 'ghost';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  /** In RTL the trailing icon sits on the left, as in the designs (e.g. "المتابعة ←"). */
  iconPosition?: 'leading' | 'trailing';
  iconColor?: string;
  /** Filled icon style (`font-variation-settings: 'FILL' 1` in the designs). */
  iconFilled?: boolean;
  /** Overrides the variant's background, e.g. a success state the design specifies. */
  backgroundColor?: string;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** DESIGN.md §5 Buttons: primary (solid emerald pill, 52 dp), secondary (outlined), ghost (text only). */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  iconPosition = 'leading',
  iconColor,
  iconFilled = false,
  backgroundColor,
  loading = false,
  disabled = false,
  style,
  testID,
}: ButtonProps) {
  const { colors } = useTheme();
  const look = {
    primary: { bg: colors.primaryAction, fg: '#FFFFFF', border: 'transparent' },
    secondary: { bg: colors.surfaceCard, fg: colors.primaryAction, border: colors.primaryAction },
    tonal: { bg: colors.surfaceContainerLow, fg: colors.secondarySage, border: 'transparent' },
    ghost: { bg: 'transparent', fg: colors.secondarySage, border: 'transparent' },
  }[variant];
  const inactive = disabled || loading;

  const iconNode = icon ? <Icon name={icon} size={20} color={iconColor ?? look.fg} filled={iconFilled} /> : null;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: backgroundColor ?? look.bg, borderColor: look.border, opacity: inactive ? 0.6 : pressed ? 0.85 : 1 },
        variant === 'primary' && styles.primaryShadow,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <View style={styles.content}>
          {iconPosition === 'leading' && iconNode}
          <AppText style={[typography.headlineSm, { color: look.fg }]}>{label}</AppText>
          {iconPosition === 'trailing' && iconNode}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: layout.buttonHeight,
    borderRadius: radii.full,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  primaryShadow: {
    shadowColor: '#173C32',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 3,
  },
});
