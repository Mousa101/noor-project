import React, { forwardRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, TextInputInstance, TextInputProps, View } from 'react-native';
import { radii, spacing, typography } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { IconName } from './iconCodepoints';

interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  icon: IconName;
  error?: string;
  /** Adds the eye toggle used by the password field on screen 31. */
  secureToggle?: { showLabel: string; hideLabel: string };
}

/** Labelled input with a leading icon, as on screen 31. Field errors are announced to TalkBack. */
export const TextField = forwardRef<TextInputInstance, TextFieldProps>(function TextFieldInner(
  { label, icon, error, secureToggle, secureTextEntry, ...inputProps },
  ref,
) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const hidden = secureToggle ? !revealed : secureTextEntry;

  return (
    <View style={styles.wrapper}>
      <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.label}>
        {label}
      </AppText>
      <View
        style={[
          styles.field,
          {
            backgroundColor: colors.surfaceCard,
            borderColor: error ? colors.error : focused ? colors.secondarySage : 'transparent',
          },
        ]}>
        <Icon name={icon} size={22} color={colors.onSurfaceVariant} />
        <TextInput
          ref={ref}
          {...inputProps}
          accessibilityLabel={label}
          secureTextEntry={hidden}
          placeholderTextColor={colors.textSecondary}
          onFocus={e => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={e => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
          style={[typography.bodyLg, styles.input, { color: colors.textMain }]}
        />
        {secureToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? secureToggle.hideLabel : secureToggle.showLabel}
            hitSlop={8}
            onPress={() => setRevealed(v => !v)}>
            <Icon name={revealed ? 'visibility_off' : 'visibility'} size={22} color={colors.onSurfaceVariant} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <AppText variant="labelMd" color={colors.error} accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sm },
  label: { paddingHorizontal: spacing.xs },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: 56,
  },
  input: { flex: 1, paddingVertical: spacing.md, textAlign: 'right' },
  error: { paddingHorizontal: spacing.xs },
});
