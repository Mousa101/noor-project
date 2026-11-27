import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { radii } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';

interface ToggleProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  testID?: string;
}

/**
 * The switch from the approved designs (screens 30, 15, 26): 48×28 track, 24 dp thumb with a centre dot.
 * On: primary container track, thumb at the end (left in RTL), primary dot. Off: neutral track, outline dot.
 */
export function Toggle({ value, onValueChange, accessibilityLabel, testID }: ToggleProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      onPress={() => onValueChange(!value)}
      hitSlop={8}
      style={[
        styles.track,
        { backgroundColor: value ? colors.primaryContainer : colors.surfaceContainerHighest },
        value ? styles.trackOn : styles.trackOff,
      ]}>
      <View style={[styles.thumb, { backgroundColor: colors.surfaceContainerLowest }]}>
        <View style={[styles.dot, { backgroundColor: value ? colors.primary : colors.outline }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: 48, height: 28, borderRadius: radii.full, padding: 2, flexDirection: 'row', alignItems: 'center' },
  trackOn: { justifyContent: 'flex-end' },
  trackOff: { justifyContent: 'flex-start' },
  thumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
