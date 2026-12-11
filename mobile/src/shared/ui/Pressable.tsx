import React from 'react';
import { Pressable as RNPressable, type PressableProps, StyleSheet } from 'react-native';

/**
 * React Native's Pressable with visible press feedback: the element dims while held, as `Button` does, so a tap
 * is acknowledged at once even when the next screen takes a moment to appear.
 */
export function Pressable({ style, ...rest }: PressableProps) {
  return (
    <RNPressable
      {...rest}
      style={state => [typeof style === 'function' ? style(state) : style, state.pressed && !rest.disabled && styles.pressed]}
    />
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
});
