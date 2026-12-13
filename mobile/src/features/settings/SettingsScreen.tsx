import React, { useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { fonts, radii, spacing, typography } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import NativeNoorRecitation from '../../native/NativeNoorRecitation';
import { appVersion } from '../../shared/config/appVersion';
import { type ThemePreference, usePreferences } from '../../shared/preferences/preferencesStore';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { Toggle } from '../../shared/ui/Toggle';
import { useAudio } from '../audio/audioStore';
import { reciter as findReciter } from '../audio/reciters';
import { arabicDigits, formatClock } from '../home/homeModel';
import { GEONAMES_ATTRIBUTION, cityById, cityDisplayName } from '../location/cities';
import { openAppSettings } from '../location/locationService';
import { useLocation } from '../location/locationStore';
import { openExactAlarmSettings, requestAdhanPermissions } from '../notifications/adhanScheduler';
import { useNotificationPrefs } from '../notifications/notificationPrefsStore';
import { CALCULATION_METHODS, type CalculationMethodId, type PrayerSettings, localDateOf, prayerTimesForDate } from '../prayer/engine';
import { usePrayerSettings } from '../prayer/prayerSettingsStore';
import { nameKey, quranSource, verseText } from '../quran/quranData';
import { MUSHAF_FONT_STEPS, useQuran } from '../quran/quranStore';
import { useToast } from '../shorts/useToast';
import { cachedBooks, clearTafsirCache } from '../tafsir/tafsirApi';
import { RECITATION_MODEL, useRecitationModel } from '../tasmee/voice/recitationModel';

const num = (n: number) => arabicDigits(String(n));
const MEGABYTE = 1_000_000;
const THEMES: readonly ThemePreference[] = ['auto', 'light', 'dark'];

type Sheet = 'method' | 'madhab' | 'sources';

interface Row {
  id: string;
  icon: IconName;
  title: string;
  subtitle: string;
  onPress?: () => void;
  trailing?: React.ReactNode;
  /** Shown under the row, e.g. the theme choices. */
  below?: React.ReactNode;
}

/**
 * Screen 26, settings (design/mobile/screens/26-app-settings). Every row does something or states a fact; the search
 * finds rows by their words. Hidden (UI_MAPPING §5.5): cloud sync (Phase 4), tajweed colours (no source), page-turn
 * modes (one exists), the reminder before prayer (not built), downloads (later), contact, privacy and terms (M20).
 */
export function SettingsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const [query, setQuery] = useState('');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [toast, showToast] = useToast(2500);

  const theme = usePreferences(s => s.theme);
  const setTheme = usePreferences(s => s.setTheme);
  const notifications = useNotificationPrefs(s => s.enabled && s.kinds.adhan);
  const location = useLocation(s => s.location);
  const fontStep = useQuran(s => s.fontStep);
  const setFontStep = useQuran(s => s.setFontStep);
  const reciter = findReciter(useAudio(s => s.reciterId));
  const prayer = usePrayerSettings();
  const modelReady = useRecitationModel(s => s.status === 'ready');
  const city = location?.cityId != null ? cityById(location.cityId) : undefined;

  const setNotifications = async (on: boolean) => {
    const prefs = useNotificationPrefs.getState();
    if (!on) {
      prefs.setKind('adhan', false);
      return;
    }
    const granted = await requestAdhanPermissions();
    if (!granted.notifications) {
      Alert.alert(t('settings.notifications'), t('settings.notificationsBlocked'), [
        { text: t('settings.cancel'), style: 'cancel' },
        { text: t('settings.openPhoneSettings'), onPress: () => openAppSettings() },
      ]);
      return;
    }
    prefs.setKind('adhan', true);
    prefs.setEnabled(true);
    if (!granted.exactAlarms) {
      await openExactAlarmSettings();
    }
  };

  const confirm = (title: string, body: string, action: string, onConfirm: () => void) =>
    Alert.alert(title, body, [
      { text: t('settings.cancel'), style: 'cancel' },
      { text: action, style: 'destructive', onPress: onConfirm },
    ]);

  /** Today's Fajr and Isha here under other settings, to compare with the local mosque. */
  const preview = (change: Partial<PrayerSettings>): string | null => {
    if (!location) {
      return null;
    }
    const zone = location.timeZone ?? undefined;
    const settings: PrayerSettings = { method: prayer.method, madhab: prayer.madhab, highLatitudeRule: prayer.highLatitudeRule, adjustmentsMinutes: prayer.adjustmentsMinutes, ...change };
    const { times } = prayerTimesForDate(location, localDateOf(new Date(), zone), settings);
    return change.madhab
      ? t('settings.previewAsr', { asr: formatClock(times.asr, zone) })
      : t('settings.previewFajrIsha', { fajr: formatClock(times.fajr, zone), isha: formatClock(times.isha, zone) });
  };

  const pill = (label: string) => (
    <View style={[styles.pill, { backgroundColor: colors.surfaceContainer }]}>
      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
        {label}
      </AppText>
    </View>
  );
  const button = (label: string, onPress: () => void, testID: string) => (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} style={[styles.action, { backgroundColor: colors.surfaceContainer }]} testID={testID}>
      <AppText variant="labelMd" color={colors.error}>
        {label}
      </AppText>
    </Pressable>
  );

  const sections: { id: string; icon: IconName; title: string; rows: Row[] }[] = [
    {
      id: 'general',
      icon: 'tune',
      title: t('settings.general'),
      rows: [
        { id: 'language', icon: 'translate', title: t('settings.language'), subtitle: t('settings.languageHint'), trailing: pill(t('settings.arabic')) },
        {
          id: 'theme',
          icon: 'palette',
          title: t('settings.theme'),
          subtitle: t('settings.themeHint'),
          below: (
            <View style={[styles.segments, { backgroundColor: colors.surfaceContainerLow }]} accessibilityRole="radiogroup">
              {THEMES.map(value => {
                const active = theme === value;
                return (
                  <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: active }} onPress={() => setTheme(value)} style={[styles.segment, active && { backgroundColor: colors.surfaceCard }, active && styles.raised]} testID={`settings-theme-${value}`}>
                    <AppText variant="labelMd" color={active ? colors.primary : colors.onSurfaceVariant}>
                      {t(`settings.theme_${value}`)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          ),
        },
        {
          id: 'notifications',
          icon: 'notifications_active',
          title: t('settings.notifications'),
          subtitle: t('settings.notificationsHint'),
          trailing: <Toggle value={notifications} onValueChange={setNotifications} accessibilityLabel={t('settings.notifications')} testID="settings-adhan-toggle" />,
        },
        {
          id: 'location',
          icon: 'near_me',
          title: t('settings.location'),
          subtitle: location ? t(location.source === 'gps' ? 'settings.locationGps' : 'settings.locationManual', { city: city ? cityDisplayName(city) : t('settings.unnamedPlace') }) : t('settings.noLocation'),
          onPress: () => navigation.navigate('LocationSettings'),
        },
      ],
    },
    {
      id: 'quran',
      icon: 'menu_book',
      title: t('settings.quran'),
      rows: [
        {
          id: 'font',
          icon: 'format_size',
          title: t('settings.font'),
          subtitle: t('settings.fontHint'),
          trailing: pill(t('settings.fontValue', { n: num(fontStep + 1), total: num(MUSHAF_FONT_STEPS.length) })),
          below: (
            <View style={styles.gap}>
              <View style={[styles.sample, { backgroundColor: colors.surfaceContainerLow }]}>
                <AppText variant="quranDisplayMobile" color={colors.primary} align="center" style={{ fontSize: MUSHAF_FONT_STEPS[fontStep], lineHeight: MUSHAF_FONT_STEPS[fontStep] * 2.1 }} testID="settings-font-sample">
                  {verseText(1)}
                </AppText>
                <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                  {t('settings.fontPreview')}
                </AppText>
              </View>
              <View style={styles.sizes} accessibilityRole="radiogroup">
                {MUSHAF_FONT_STEPS.map((size, step) => {
                  const active = step === fontStep;
                  return (
                    <Pressable key={size} accessibilityRole="radio" accessibilityLabel={t('settings.fontValue', { n: num(step + 1), total: num(MUSHAF_FONT_STEPS.length) })} accessibilityState={{ checked: active }} onPress={() => setFontStep(step)} style={[styles.size, { backgroundColor: active ? colors.primaryAction : colors.surfaceContainerLow }]} testID={`settings-font-${step}`}>
                      <AppText variant="bodyLg" color={active ? '#FFFFFF' : colors.primary} style={{ fontSize: 14 + step * 4 }}>
                        {t('settings.fontLetter')}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ),
        },
        { id: 'riwayah', icon: 'auto_stories', title: t('settings.riwayah'), subtitle: t('settings.riwayahValue') },
        { id: 'reciter', icon: 'mic', title: t('settings.reciter'), subtitle: reciter?.nameArabic ?? '', onPress: () => navigation.navigate('Reciters') },
      ],
    },
    {
      id: 'prayer',
      icon: 'mosque',
      title: t('settings.prayer'),
      rows: [
        { id: 'method', icon: 'calculate', title: t('settings.method'), subtitle: t(`settings.method_${prayer.method}`), onPress: () => setSheet('method') },
        { id: 'madhab', icon: 'balance', title: t('settings.madhab'), subtitle: t(`settings.madhab_${prayer.madhab}`), onPress: () => setSheet('madhab') },
        { id: 'adhan', icon: 'volume_up', title: t('settings.adhan'), subtitle: t('settings.adhanValue') },
      ],
    },
    {
      id: 'data',
      icon: 'shield',
      title: t('settings.data'),
      rows: [
        {
          id: 'cache',
          icon: 'cleaning_services',
          title: t('settings.cache'),
          subtitle: t('settings.cacheHint'),
          trailing: button(t('settings.clear'), () =>
            confirm(t('settings.cache'), t('settings.cacheConfirm'), t('settings.clear'), () => {
              clearTafsirCache();
              showToast(t('settings.cacheCleared'));
            }), 'settings-clear-cache'),
        },
        ...(modelReady
          ? [
              {
                id: 'model',
                icon: 'download_done' as const,
                title: t('settings.model'),
                subtitle: t('settings.modelHint', { size: num(Math.round(RECITATION_MODEL.bytes / MEGABYTE)) }),
                trailing: button(t('settings.remove'), () =>
                  confirm(t('settings.model'), t('settings.modelConfirm'), t('settings.remove'), () => {
                    NativeNoorRecitation?.deleteModel(RECITATION_MODEL.fileName);
                    useRecitationModel.getState().refresh();
                    showToast(t('settings.modelRemoved'));
                  }), 'settings-remove-model'),
              },
            ]
          : []),
      ],
    },
    {
      id: 'about',
      icon: 'info',
      title: t('settings.about'),
      rows: [
        { id: 'version', icon: 'verified', title: t('settings.app'), subtitle: t('settings.appHint'), trailing: pill(`v${appVersion}`) },
        { id: 'sources', icon: 'gavel', title: t('settings.sources'), subtitle: t('settings.sourcesHint'), onPress: () => setSheet('sources') },
      ],
    },
  ];
  const q = nameKey(query);
  const shown = sections
    .map(s => ({ ...s, rows: q ? s.rows.filter(r => [s.title, r.title, r.subtitle].some(text => nameKey(text).includes(q))) : s.rows }))
    .filter(s => s.rows.length > 0);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="settings-screen">
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => navigation.goBack()} style={styles.iconButton} testID="header-back">
          <Icon name="arrow_forward" size={24} color={colors.onSurface} />
        </Pressable>
        <AppText variant="headlineSm" color={colors.primary}>
          {t('settings.title')}
        </AppText>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.search, { backgroundColor: colors.surfaceContainer }]}>
          <Icon name="search" size={20} color={colors.onSurfaceVariant} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('settings.search')}
            placeholderTextColor={colors.outline}
            accessibilityLabel={t('settings.search')}
            returnKeyType="search"
            style={[styles.searchInput, { color: colors.textMain }]}
            testID="settings-search"
          />
          {query !== '' && (
            <Pressable accessibilityRole="button" accessibilityLabel={t('settings.clearSearch')} onPress={() => setQuery('')} hitSlop={10}>
              <Icon name="close" size={18} color={colors.onSurfaceVariant} />
            </Pressable>
          )}
        </View>

        {shown.map(section => (
          <View key={section.id} style={styles.section} testID={`settings-section-${section.id}`}>
            <View style={styles.row}>
              <Icon name={section.icon} size={20} color={colors.secondary} />
              <AppText variant="headlineSm" color={colors.primary}>
                {section.title}
              </AppText>
            </View>
            <View style={[styles.card, { backgroundColor: colors.surfaceCard }]}>
              {section.rows.map(r => (
                <View key={r.id} style={styles.item}>
                  <Pressable accessibilityRole={r.onPress ? 'button' : undefined} disabled={!r.onPress} onPress={r.onPress} style={styles.itemRow} testID={`settings-${r.id}`}>
                    <View style={[styles.itemIcon, { backgroundColor: colors.surfaceContainer }]}>
                      <Icon name={r.icon} size={20} color={colors.secondary} />
                    </View>
                    <View style={styles.flex}>
                      <AppText variant="bodyLg" color={colors.primary} style={styles.itemTitle}>
                        {r.title}
                      </AppText>
                      <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                        {r.subtitle}
                      </AppText>
                    </View>
                    {r.trailing ?? (r.onPress && <Icon name="chevron_left" size={20} color={colors.onSurfaceVariant} />)}
                  </Pressable>
                  {r.below}
                </View>
              ))}
            </View>
          </View>
        ))}
        {shown.length === 0 && (
          <View style={styles.empty} testID="settings-empty">
            <Icon name="search_off" size={32} color={colors.outlineVariant} />
            <AppText variant="bodyLg" color={colors.primary} align="center">
              {t('settings.noResults')}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
              {t('settings.noResultsHint')}
            </AppText>
          </View>
        )}
        {!q && (
          <View style={styles.foot}>
            <View style={[styles.star, { backgroundColor: colors.tertiaryFixed }]}>
              <Icon name="star" size={20} color="#58440e" />
            </View>
            <AppText variant="bodyLg" color={colors.primary} style={styles.itemTitle}>
              {t('settings.waqf')}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant} align="center">
              {t('settings.waqfBody')}
            </AppText>
          </View>
        )}
      </ScrollView>

      <ChoiceSheet visible={sheet !== null} title={sheet ? t(`settings.${sheet}`) : ''} onClose={() => setSheet(null)}>
        {sheet === 'method' && (
          <>
            <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
              {t(location ? 'settings.methodHelp' : 'settings.methodHelpNoLocation')}
            </AppText>
            {CALCULATION_METHODS.map((id: CalculationMethodId) => (
              <Choice key={id} title={t(`settings.method_${id}`)} hint={preview({ method: id })} active={prayer.method === id} onPress={() => prayer.setMethod(id)} testID={`method-${id}`} />
            ))}
          </>
        )}
        {sheet === 'madhab' &&
          (['shafi', 'hanafi'] as const).map(id => (
            <Choice key={id} title={t(`settings.madhab_${id}`)} hint={preview({ madhab: id })} active={prayer.madhab === id} onPress={() => prayer.setMadhab(id)} testID={`madhab-${id}`} />
          ))}
        {sheet === 'sources' && (
          <View style={styles.gap}>
            <AppText variant="bodyMd" color={colors.onSurface}>
              {t('settings.sourceQuran', { source: quranSource().attribution })}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.notice} testID="settings-tanzil-notice">
              {quranSource().notice}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSurface}>
              {t('settings.sourceTafsir', { books: cachedBooks().map(b => `${b.nameArabic} (${b.author})`).join('، ') })}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSurface}>
              {t('settings.sourceAdhkar')}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSurface}>
              {t('settings.sourceRecitation')}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSurface}>
              {t('settings.sourceCities', { source: GEONAMES_ATTRIBUTION })}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSurface}>
              {t('settings.sourceModel')}
            </AppText>
          </View>
        )}
      </ChoiceSheet>

      {toast && (
        <View style={[styles.toast, { backgroundColor: colors.primary }]} testID="settings-toast" pointerEvents="none">
          <AppText variant="labelMd" color={colors.onPrimary}>
            {toast}
          </AppText>
        </View>
      )}
    </SafeAreaView>
  );
}

/** A list of choices from below, in the style of the surah sheet of 19 (the pickers M14 have no design). */
function ChoiceSheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel={t('quran.close')} style={styles.scrim} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: colors.surface }]} testID="settings-sheet">
        <View style={[styles.handle, { backgroundColor: colors.outlineVariant }]} />
        <View style={styles.between}>
          <AppText variant="headlineSm" color={colors.primary} style={styles.flex}>
            {title}
          </AppText>
          <Pressable accessibilityRole="button" accessibilityLabel={t('quran.close')} onPress={onClose} style={[styles.close, { backgroundColor: colors.surfaceContainer }]} testID="settings-sheet-close">
            <Icon name="close" size={18} color={colors.onSurface} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.choices}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

function Choice({ title, hint, active, onPress, testID }: { title: string; hint: string | null; active: boolean; onPress: () => void; testID: string }) {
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
  root: { flex: 1 },
  flex: { flex: 1 },
  gap: { gap: spacing.sm },
  header: { height: 64, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl, gap: spacing.lg },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, paddingHorizontal: spacing.md },
  searchInput: { ...typography.bodyMd, flex: 1, minHeight: 48, textAlign: 'right' },
  section: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  card: { borderRadius: radii.lg, paddingVertical: spacing.xs, elevation: 1 },
  item: { paddingHorizontal: 14, paddingVertical: 12, gap: 12 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemIcon: { width: 40, height: 40, borderRadius: radii.default, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { fontFamily: fonts.uiSemiBold },
  pill: { borderRadius: radii.full, paddingHorizontal: 10, paddingVertical: spacing.xs },
  action: { borderRadius: radii.full, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
  segments: { flexDirection: 'row', borderRadius: radii.default, padding: spacing.xs },
  segment: { flex: 1, minHeight: 40, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  raised: { elevation: 1 },
  sample: { borderRadius: radii.md, alignItems: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.sm },
  sizes: { flexDirection: 'row', gap: spacing.sm },
  size: { flex: 1, height: 48, borderRadius: radii.default, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  foot: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.md },
  star: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  scrim: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  sheet: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: spacing.margin, gap: spacing.md, maxHeight: '80%' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  choices: { gap: spacing.sm, paddingBottom: spacing.lg },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, paddingHorizontal: 14, paddingVertical: 12 },
  notice: { fontFamily: fonts.latin, writingDirection: 'ltr', textAlign: 'left', fontSize: 11 },
  toast: { position: 'absolute', bottom: spacing.xl, alignSelf: 'center', borderRadius: radii.full, paddingHorizontal: spacing.md, paddingVertical: 10 },
});
