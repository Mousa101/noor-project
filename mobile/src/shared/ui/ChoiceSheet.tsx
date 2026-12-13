import React from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { Pressable } from './Pressable';

interface SheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  testID?: string;
}

/** A list of choices from below, in the style of the surah sheet of 19 (the pickers M14 have no design). */
export function ChoiceSheet({ visible, title, onClose, children, testID = 'settings-sheet' }: SheetProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel={t('quran.close')} style={styles.scrim} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: colors.surface }]} testID={testID}>
        <View style={[styles.handle, { backgroundColor: colors.outlineVariant }]} />
        <View style={styles.head}>
          <AppText variant="headlineSm" color={colors.primary} style={styles.flex}>
            {title}
          </AppText>
          <Pressable accessibilityRole="button" accessibilityLabel={t('quran.close')} onPress={onClose} style={[styles.close, { backgroundColor: colors.surfaceContainer }]} testID={`${testID}-close`}>
            <Icon name="close" size={18} color={colors.onSurface} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.choices}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

export function Choice({ title, hint, active, onPress, testID }: { title: string; hint: string | null; active: boolean; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  const color = active ? colors.onSecondaryContainer : colors.primary;
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: active }} onPress={onPress} style={[styles.choice, { backgroundColor: active ? colors.secondaryContainer : colors.surfaceContainerLow }]} testID={testID}>
      <View style={styles.flex}>
        <AppText variant="bodyLg" color={color}>
          {title}
        </AppText>
        {hint && (
          <AppText variant="labelMd" color={active ? color : colors.onSurfaceVariant}>
            {hint}
          </AppText>
        )}
      </View>
      {active && <Icon name="check_circle" size={22} filled color={color} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  scrim: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  sheet: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: spacing.margin, gap: spacing.md, maxHeight: '80%' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  choices: { gap: spacing.sm, paddingBottom: spacing.lg },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, paddingHorizontal: 14, paddingVertical: 12 },
});
