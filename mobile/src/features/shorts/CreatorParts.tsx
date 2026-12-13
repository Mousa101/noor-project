import React from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { fonts, palette, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { arabicDigits } from '../home/homeModel';
import type { Series } from './shortsApi';
import { countForm } from './shortsModel';

const num = (n: number) => arabicDigits(String(n));

/** Back arrow and title, as on 16, 18 and 19. Their "⋮" has no designed content on 18 and 19, so it is left out. */
export function CreatorHeader({ title }: { title: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  return (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => navigation.goBack()} style={styles.iconButton} testID="header-back">
        <Icon name="arrow_forward" size={24} color={colors.onSurface} />
      </Pressable>
      <AppText variant="headlineSm" color={colors.primary} numberOfLines={1} style={styles.shrink}>
        {title}
      </AppText>
    </View>
  );
}

/** Loading, or a message with an optional retry. */
export function CreatorState({ loading = false, icon = 'cloud_off', text, onRetry, testID }: { loading?: boolean; icon?: IconName; text?: string; onRetry?: () => void; testID: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.state} testID={testID}>
      {loading ? <ActivityIndicator color={colors.secondary} /> : <Icon name={icon} size={32} color={colors.outlineVariant} />}
      {text && (
        <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
          {text}
        </AppText>
      )}
      {onRetry && (
        <Pressable accessibilityRole="button" onPress={onRetry} style={[styles.retry, { backgroundColor: colors.primary }]} testID={`${testID}-retry`}>
          <AppText variant="bodyMd" color={colors.onPrimary}>
            {t('shorts.retry')}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

/** A creator's series: a card in the carousel of 18 (fixed width) or in a list (full width). Plays in the feed (17). */
export function CreatorSeriesCard({ series, wide = false }: { series: Series; wide?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('shorts.playSeriesA11y', { name: series.title })}
      onPress={() => navigation.navigate('ShortsFeed', { seriesId: series.id })}
      style={[styles.series, { backgroundColor: colors.surfaceContainer }, !wide && styles.narrow]}
      testID={`creator-series-${series.id}`}>
      <View style={[styles.cover, { backgroundColor: colors.primaryContainer }]}>
        {series.coverUrl && <Image source={{ uri: series.coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
        <View style={styles.count}>
          <Icon name="video_library" size={12} color={palette.light.tertiaryFixed} />
          <AppText variant="labelMd" color={palette.light.tertiaryFixed} style={styles.small}>
            {t(`shorts.cover${countForm(series.shortCount)}`, { n: num(series.shortCount) })}
          </AppText>
        </View>
      </View>
      <View style={styles.seriesText}>
        <AppText variant="bodyMd" color={colors.onSurface} numberOfLines={1} style={styles.bold}>
          {series.title}
        </AppText>
        {series.description && (
          <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1} style={styles.small}>
            {series.description}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}

/** The message at the foot of 18 and 19. */
export function CreatorToast({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.toast, { backgroundColor: colors.primary }]} testID="creator-toast" pointerEvents="none">
      <Icon name="info" size={18} color={colors.gold} />
      <AppText variant="labelMd" color={colors.onPrimary} style={styles.shrink}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { height: 64, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  shrink: { flexShrink: 1 },
  state: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xl },
  retry: { borderRadius: radii.full, paddingHorizontal: spacing.lg, height: 44, justifyContent: 'center' },
  series: { borderRadius: radii.md, overflow: 'hidden' },
  narrow: { width: 192 },
  cover: { height: 96 },
  count: { position: 'absolute', bottom: 8, start: 8, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radii.full, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: 'rgba(0, 38, 29, 0.9)' },
  small: { fontSize: 11 },
  bold: { fontFamily: fonts.uiSemiBold },
  seriesText: { padding: spacing.sm, gap: 2 },
  toast: { position: 'absolute', bottom: spacing.xl, alignSelf: 'center', maxWidth: '88%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.full, paddingHorizontal: spacing.md, paddingVertical: 10 },
});
