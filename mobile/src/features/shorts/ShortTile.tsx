import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { palette, radii } from '../../app/theme/tokens';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import { Pressable } from '../../shared/ui/Pressable';
import type { Short } from './shortsApi';
import { clock, compactCount } from './shortsModel';

/** The tiles sit on pictures, so they keep the design's (light) roles in both themes. */
const c = palette.light;

/** A short as an upright picture (the grids of 18 and 19); opens its details (16). */
export function ShortTile({ short, width }: { short: Short; width: number }) {
  const navigation = useNavigation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={short.title}
      onPress={() => navigation.navigate('ShortDetails', { shortId: short.id })}
      style={[styles.tile, { width, height: (width * 16) / 9 }]}
      testID={`tile-${short.id}`}>
      {short.posterUrl && <Image source={{ uri: short.posterUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="tile" x1="0" y1="1" x2="0" y2="0">
              <Stop offset="0" stopColor={c.primary} stopOpacity={0.95} />
              <Stop offset="0.5" stopColor={c.primary} stopOpacity={0.3} />
              <Stop offset="1" stopColor="#000000" stopOpacity={0.3} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#tile)" />
        </Svg>
      </View>
      <View style={styles.duration}>
        <AppText variant="labelMd" color={c.surface} style={styles.small}>
          {clock(short.durationMs / 1000)}
        </AppText>
      </View>
      <View style={styles.info}>
        <AppText variant="labelMd" color={c.onPrimary} numberOfLines={2} style={styles.title}>
          {short.title}
        </AppText>
        <View style={styles.views}>
          <Icon name="visibility" size={13} color={c.tertiaryFixed} />
          <AppText variant="labelMd" color={c.tertiaryFixed} style={styles.small} numberOfLines={1}>
            {compactCount(short.viewCount)}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radii.md, overflow: 'hidden', backgroundColor: c.primaryContainer },
  duration: { position: 'absolute', top: 6, end: 6, borderRadius: radii.sm, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  small: { fontSize: 11, lineHeight: 15 },
  info: { position: 'absolute', bottom: 0, start: 0, end: 0, padding: 8, gap: 4 },
  title: { lineHeight: 18 },
  views: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
