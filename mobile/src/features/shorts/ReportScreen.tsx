import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { RootStackParamList } from '../../app/navigation/types';
import { fonts, palette, radii, spacing, typography } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import { Pressable } from '../../shared/ui/Pressable';
import { useSession } from '../auth/sessionStore';
import { arabicDigits } from '../home/homeModel';
import { splitBasmala } from '../quran/quranData';
import { CreatorHeader, CreatorState } from './CreatorParts';
import { DETAILS_LIMIT, LINK_LIMIT, REPORT_REASONS, type ReportReason, reportLink, sendReport } from './reports';
import { type Short, fetchShort } from './shortsApi';
import { clock } from './shortsModel';
import { useVerseReference } from './verses';

const num = (n: number) => arabicDigits(String(n));
/** The thanks stay on screen this long before going back, as in the design. */
const CLOSE_MS = 1500;

/**
 * Screen 22, reporting a short (design/mobile/screens/22-content-report): the short and where it was playing, a reason,
 * details and a reference link. Registered users only (D-17); 16 sends guests to sign-in first.
 * Hidden (UI_MAPPING §5.5): the picture attachment (uploads need a malware scanner, D-05, and storage, D-01) and the
 * policy link (no policy page yet).
 */
export function ReportScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { shortId, positionSec } = useRoute<RouteProp<RootStackParamList, 'Report'>>().params;
  const registered = useSession(s => s.status === 'registered');
  const short = useQuery({ queryKey: ['shorts', 'detail', shortId, registered], queryFn: () => fetchShort(shortId) });

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="report-screen">
      <CreatorHeader title={t('report.title')} />
      {short.data ? (
        <Form short={short.data} positionSec={positionSec && positionSec > 0 ? Math.floor(positionSec) : null} />
      ) : short.isPending ? (
        <CreatorState loading testID="report-loading" />
      ) : (
        <CreatorState text={t('shorts.offline')} onRetry={() => short.refetch()} testID="report-failed" />
      )}
    </SafeAreaView>
  );
}

function Form({ short, positionSec }: { short: Short; positionSec: number | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const reference = useVerseReference(short.fromVerseId, short.toVerseId);
  const [reason, setReason] = useState<ReportReason>(REPORT_REASONS[0].code);
  const [details, setDetails] = useState('');
  const [link, setLink] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (closing.current) {
        clearTimeout(closing.current);
      }
    },
    [],
  );

  const send = useMutation({
    mutationFn: sendReport,
    onSuccess: () => {
      closing.current = setTimeout(() => navigation.goBack(), CLOSE_MS);
    },
    onError: error => setProblem(error.message === 'moderation.target_not_found' ? t('shorts.gone') : t('report.failed')),
  });

  const submit = () => {
    const checked = reportLink(link);
    if (checked === undefined) {
      setProblem(t('report.badLink'));
      return;
    }
    setProblem(null);
    send.mutate({ shortId: short.id, reason, details, link: checked, positionSec });
  };

  const locked = send.isPending || send.isSuccess;

  return (
    <KeyboardAvoidingView style={styles.root} behavior="height">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.notice, { backgroundColor: colors.surfaceContainerLow }]}>
          <View style={styles.row}>
            <Icon name="verified_user" size={20} filled color={colors.secondary} />
            <AppText variant="headlineSm" color={colors.primary} style={styles.shrink}>
              {t('report.noticeTitle')}
            </AppText>
          </View>
          <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
            {t('report.notice')}
          </AppText>
        </View>

        <View style={[styles.item, { backgroundColor: colors.surfaceContainer }]}>
          <View style={[styles.thumb, { backgroundColor: colors.primaryContainer }]}>
            {short.posterUrl && <Image source={{ uri: short.posterUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
            <View style={styles.time}>
              <AppText variant="labelMd" color={palette.light.onPrimary} style={styles.small} testID="report-time">
                {clock(positionSec ?? short.durationMs / 1000)}
              </AppText>
            </View>
          </View>
          <View style={styles.flex}>
            <View style={styles.rowXs}>
              <Icon name="menu_book" size={16} color={colors.secondary} />
              <AppText variant="labelMd" color={colors.secondary} numberOfLines={1} style={styles.shrink} testID="report-reference">
                {reference}
              </AppText>
            </View>
            <AppText variant="quranDisplayMobile" color={colors.primary} numberOfLines={1}>
              {splitBasmala(short.fromVerseId).rest}
            </AppText>
            {short.creator && (
              <View style={styles.rowXs}>
                <View style={[styles.person, { backgroundColor: colors.secondaryContainer }]}>
                  <Icon name="person" size={13} color={colors.onSecondaryContainer} />
                </View>
                <AppText variant="labelMd" color={colors.onSurfaceVariant} numberOfLines={1} style={styles.shrink}>
                  {short.creator.displayName}
                </AppText>
              </View>
            )}
          </View>
        </View>

        <View style={styles.group} accessibilityRole="radiogroup">
          <View style={styles.between}>
            <AppText variant="headlineSm" color={colors.primary}>
              {t('report.reasonTitle')}
            </AppText>
            <View style={styles.rowXs}>
              <Icon name="asterisk" size={14} color={colors.error} />
              <AppText variant="labelMd" color={colors.error}>
                {t('report.required')}
              </AppText>
            </View>
          </View>
          {REPORT_REASONS.map(r => {
            const active = r.code === reason;
            return (
              <Pressable
                key={r.code}
                accessibilityRole="radio"
                accessibilityState={{ checked: active, disabled: locked }}
                disabled={locked}
                onPress={() => setReason(r.code)}
                style={[styles.reason, { backgroundColor: active ? colors.secondaryContainer : colors.surfaceContainer }]}
                testID={`reason-${r.code}`}>
                <View style={[styles.radio, { borderColor: active ? colors.primary : colors.outline }]}>{active && <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />}</View>
                <View style={styles.flex}>
                  <View style={styles.reasonHead}>
                    <AppText variant="bodyLg" color={colors.primary} style={[styles.reasonTitle, styles.shrink]}>
                      {t(`report.reason${r.key}`)}
                    </AppText>
                    {r.urgent && (
                      <View style={[styles.urgent, { backgroundColor: colors.errorContainer }]}>
                        <AppText variant="labelMd" color={colors.onErrorContainer} style={styles.small}>
                          {t('report.urgent')}
                        </AppText>
                      </View>
                    )}
                  </View>
                  <AppText variant="bodyMd" color={active ? colors.onSurface : colors.onSurfaceVariant}>
                    {t(`report.reason${r.key}Hint`)}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.group}>
          <View style={styles.between}>
            <AppText variant="headlineSm" color={colors.primary} style={styles.shrink}>
              {t('report.detailsTitle')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('report.optional')}
            </AppText>
          </View>
          <TextInput
            value={details}
            onChangeText={setDetails}
            editable={!locked}
            multiline
            maxLength={DETAILS_LIMIT}
            placeholder={t('report.detailsHint')}
            placeholderTextColor={colors.outline}
            accessibilityLabel={t('report.detailsTitle')}
            style={[styles.details, { backgroundColor: colors.surfaceContainer, color: colors.textMain }]}
            testID="report-details"
          />
          <AppText variant="labelMd" color={colors.outline} style={[styles.small, styles.counter]} testID="report-counter">
            {`${num(details.length)} / ${num(DETAILS_LIMIT)}`}
          </AppText>
        </View>

        <View style={styles.group}>
          <View style={styles.between}>
            <AppText variant="headlineSm" color={colors.primary} style={styles.shrink}>
              {t('report.linkTitle')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('report.optional')}
            </AppText>
          </View>
          <View style={[styles.linkBox, { backgroundColor: colors.surfaceContainer }]}>
            <Icon name="link" size={18} color={colors.outline} />
            <TextInput
              value={link}
              onChangeText={setLink}
              editable={!locked}
              maxLength={LINK_LIMIT}
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={t('report.linkHint')}
              placeholderTextColor={colors.outline}
              accessibilityLabel={t('report.linkTitle')}
              style={[styles.link, { color: colors.textMain }]}
              testID="report-link"
            />
          </View>
        </View>

        {problem && (
          <AppText variant="bodyMd" color={colors.error} align="center" accessibilityLiveRegion="polite" testID="report-problem">
            {problem}
          </AppText>
        )}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: locked, busy: send.isPending }} disabled={locked} onPress={submit} style={[styles.submit, { backgroundColor: colors.primaryAction }]} testID="report-submit">
          {send.isPending ? <ActivityIndicator color={palette.light.onPrimary} /> : <Icon name="send" size={20} color={palette.light.onPrimary} />}
          <AppText variant="headlineSm" color={palette.light.onPrimary}>
            {send.isPending ? t('report.sending') : t('report.submit')}
          </AppText>
        </Pressable>
      </ScrollView>

      {send.isSuccess && (
        <View style={[styles.done, { backgroundColor: palette.light.primary }]} accessibilityLiveRegion="polite" testID="report-done">
          <View style={[styles.doneIcon, { backgroundColor: palette.light.secondaryContainer }]}>
            <Icon name="check" size={18} color={palette.light.onSecondaryContainer} />
          </View>
          <View style={styles.flex}>
            <AppText variant="bodyMd" color={palette.light.onPrimary} style={styles.bold}>
              {t('report.doneTitle')}
            </AppText>
            <AppText variant="labelMd" color={palette.light.surfaceContainerHigh}>
              {t('report.done')}
            </AppText>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  bold: { fontFamily: fonts.uiSemiBold },
  small: { fontSize: 11 },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl, gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowXs: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  notice: { borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radii.md, padding: 14 },
  thumb: { width: 80, height: 96, borderRadius: radii.default, overflow: 'hidden' },
  time: { position: 'absolute', bottom: 6, alignSelf: 'center', borderRadius: radii.full, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(0, 38, 29, 0.8)' },
  person: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  group: { gap: 12 },
  reason: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: radii.md, padding: 14 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  reasonHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  reasonTitle: { fontFamily: fonts.uiSemiBold, fontSize: 15, lineHeight: 24 },
  urgent: { borderRadius: radii.full, paddingHorizontal: 8, paddingVertical: 2 },
  details: { ...typography.bodyMd, minHeight: 116, borderRadius: radii.md, padding: 14, textAlign: 'right', textAlignVertical: 'top' },
  counter: { alignSelf: 'flex-end', marginTop: -spacing.xs },
  linkBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, paddingHorizontal: 14 },
  link: { ...typography.bodyMd, flex: 1, minHeight: 48, textAlign: 'right' },
  submit: { height: 52, borderRadius: radii.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  done: { position: 'absolute', bottom: spacing.lg, start: spacing.margin, end: spacing.margin, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radii.md, padding: spacing.md, elevation: 6 },
  doneIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
