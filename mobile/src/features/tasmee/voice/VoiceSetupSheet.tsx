import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../shared/ui/Pressable';
import { useTranslation } from 'react-i18next';
import { radii, spacing } from '../../../app/theme/tokens';
import { useTheme } from '../../../app/theme/ThemeProvider';
import { AppText } from '../../../shared/ui/AppText';
import { Icon } from '../../../shared/ui/Icon';
import { num } from '../tasmeeFormat';
import { RECITATION_MODEL, useRecitationModel } from './recitationModel';

/**
 * Turning voice reveal on (ADR-040): what it does, that audio stays on the phone, the one-time model download
 * with its size, then progress, cancel and retry. No design exists for this step (UI_MAPPING §5.5): plain sheet,
 * as the player's range sheet.
 */
export function VoiceSetupSheet({ visible, onClose, onStart }: { visible: boolean; onClose: () => void; onStart: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const status = useRecitationModel(s => s.status);
  const received = useRecitationModel(s => s.received);
  const total = useRecitationModel(s => s.total);
  const failure = useRecitationModel(s => s.failure);
  const { download, cancel } = useRecitationModel.getState();
  const percent = total > 0 ? Math.min(100, Math.floor((received / total) * 100)) : 0;
  const megabytes = Math.round(RECITATION_MODEL.bytes / 1_000_000);
  const failureText =
    failure === 'checksum' ? t('tasmee.voiceFailedChecksum') : failure === 'storage' ? t('tasmee.voiceFailedStorage') : t('tasmee.voiceFailedNetwork');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t('tasmee.closeSheet')} />
      <View style={[styles.sheet, { backgroundColor: colors.surface }]} testID="voice-setup">
        <View style={styles.row}>
          <View style={[styles.icon, { backgroundColor: colors.secondaryContainer }]}>
            <Icon name="mic" size={24} color={colors.primary} />
          </View>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('tasmee.voiceTitle')}
          </AppText>
        </View>
        <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
          {t('tasmee.voiceBody')}
        </AppText>

        {status === 'ready' ? (
          <>
            <View style={styles.row}>
              <Icon name="check_circle" size={20} color={colors.secondary} />
              <AppText variant="bodyMd" color={colors.secondary}>
                {t('tasmee.voiceReady')}
              </AppText>
            </View>
            <Pressable accessibilityRole="button" onPress={onStart} style={[styles.primary, { backgroundColor: colors.primary }]} testID="voice-start">
              <Icon name="mic" size={20} color={colors.onPrimary} />
              <AppText variant="bodyMd" color={colors.onPrimary}>
                {t('tasmee.voiceStart')}
              </AppText>
            </Pressable>
          </>
        ) : status === 'downloading' ? (
          <>
            <AppText variant="bodyMd" color={colors.primary} testID="voice-progress">
              {t('tasmee.voiceDownloading', { percent: num(percent) })}
            </AppText>
            <View style={[styles.track, { backgroundColor: colors.surfaceContainerHigh }]}>
              <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.secondary }]} />
            </View>
            <Pressable accessibilityRole="button" onPress={cancel} style={[styles.secondary, { backgroundColor: colors.surfaceContainer }]} testID="voice-cancel">
              <AppText variant="bodyMd" color={colors.primary}>
                {t('tasmee.voiceCancel')}
              </AppText>
            </Pressable>
          </>
        ) : (
          <>
            <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
              {t('tasmee.voiceSize', { size: num(megabytes) })}
            </AppText>
            {status === 'failed' && (
              <AppText variant="bodyMd" color={colors.error} testID="voice-failed">
                {failureText}
              </AppText>
            )}
            <View style={styles.buttons}>
              <Pressable accessibilityRole="button" onPress={onClose} style={[styles.secondary, styles.flex, { backgroundColor: colors.surfaceContainer }]} testID="voice-later">
                <AppText variant="bodyMd" color={colors.primary}>
                  {t('tasmee.voiceLater')}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => download()}
                style={[styles.primary, styles.flex, { backgroundColor: colors.primary }]}
                testID="voice-download"
              >
                <Icon name="download" size={20} color={colors.onPrimary} />
                <AppText variant="bodyMd" color={colors.onPrimary}>
                  {status === 'failed' ? t('tasmee.voiceRetry') : t('tasmee.voiceDownload')}
                </AppText>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: spacing.margin, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  primary: { height: 52, borderRadius: radii.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  secondary: { height: 52, borderRadius: radii.lg, alignItems: 'center', justifyContent: 'center' },
});
