import React from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon } from './Icon';

/**
 * The header shared by the designed detail screens (23, 24, …): back arrow, NOOR emblem and title on the
 * start side, account on the end side. The designs' share button is left out until what it shares is
 * designed (UI_MAPPING §5.5).
 */
export function DetailHeader({ title }: { title: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  return (
    <View style={[styles.header, { backgroundColor: colors.surface }]}>
      <View style={[styles.row, styles.shrink]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          onPress={() => navigation.goBack()}
          style={styles.button}
          testID="header-back"
        >
          <Icon name="arrow_forward" size={24} color={colors.primary} />
        </Pressable>
        <Image source={require('../../assets/images/noor-emblem.png')} style={styles.logo} resizeMode="contain" />
        <AppText variant="headlineSm" color={colors.primary} numberOfLines={1} style={styles.shrink}>
          {title}
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.account')}
        onPress={() => navigation.navigate('Main', { screen: 'Profile' } as never)}
        style={styles.button}
      >
        <Icon name="account_circle" size={32} color={colors.secondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 64,
    paddingHorizontal: spacing.margin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  button: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 28, height: 28 },
});
