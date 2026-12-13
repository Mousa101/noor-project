import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { fonts, palette, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Choice, ChoiceSheet } from '../../shared/ui/ChoiceSheet';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { Toggle } from '../../shared/ui/Toggle';
import { arabicDigits, formatClock } from '../home/homeModel';
import { openAppSettings } from '../location/locationService';
import { useLocation } from '../location/locationStore';
import { requestAdhanPermissions } from '../notifications/adhanScheduler';
import { needsLocation, reminderTimes } from '../notifications/adhkarPlan';
import {
  type AdhkarReminder,
  type AdhkarReminderSettings,
  DAILY_REMINDERS,
  kindOf,
  SUNAN_REMINDERS,
  type TimedReminder,
  useAdhkarReminders,
} from '../notifications/adhkarRemindersStore';
import { useNotificationPrefs } from '../notifications/notificationPrefsStore';
import { usePrayerSettings } from '../prayer/prayerSettingsStore';
import { verseIdOf, verseText } from '../quran/quranData';
import { useToast } from '../shorts/useToast';

const num = (n: number) => arabicDigits(String(n));
/** The top card is dark emerald in both themes, so it keeps the design's (light) roles. */
const c = palette.light;

const ICONS: Record<AdhkarReminder, IconName> = {
  morning: 'wb_twilight',
  evening: 'nights_stay',
  sleep: 'bedtime',
  waking: 'alarm',
  kahf: 'menu_book',
  salawat: 'favorite',
  tasbih: 'all_inclusive',
  qiyam: 'bedtime',
};

const halfHours = (from: number, to: number) => Array.from({ length: (to - from) * 2 + 1 }, (_, i) => from * 60 + i * 30);
const CHOICES: Record<TimedReminder, readonly number[]> = {
  morning: [15, 30, 45, 60],
  evening: [30, 60, 90, 120],
  sleep: halfHours(20, 23.5),
  waking: halfHours(3.5, 9),
};
const isTimed = (r: AdhkarReminder): r is TimedReminder => r in CHOICES;
const clockOf = (minutes: number) => formatClock(new Date(2026, 0, 1, 0, minutes));

interface Draft {
  master: boolean;
  settings: AdhkarReminderSettings;
}

/** What the phone does now: a reminder whose group is off in the onboarding (30) counts as off here. */
function current(): Draft {
  const { enabled, kinds } = useNotificationPrefs.getState();
  const { settings } = useAdhkarReminders.getState();
  const master = enabled && (kinds.adhkar || kinds.sunan);
  if (!master) {
    return { master, settings };
  }
  const on = { ...settings.on };
  (Object.keys(on) as AdhkarReminder[]).forEach(r => {
    on[r] = on[r] && kinds[kindOf(r)];
  });
  return { master, settings: { ...settings, on } };
}

/**
 * Screen 15, adhkar reminders (design/mobile/screens/15-adhkar-reminder-settings). Nothing changes until "حفظ", as
 * designed; leaving with changes asks first. Hidden (UI_MAPPING §5.5): a tone per reminder (no licensed sounds), the
 * full adhan as a reminder (it would sound like a prayer time), and the hadith strip (no source in our data).
 */
export function AdhkarRemindersScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const location = useLocation(s => s.location);
  const prayer = usePrayerSettings();
  const [saved, setSaved] = useState(current);
  const [draft, setDraft] = useState(saved);
  const [sheet, setSheet] = useState<TimedReminder | null>(null);
  const [toast, showToast] = useToast(2500);
  const { master, settings } = draft;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  const change = (part: Partial<AdhkarReminderSettings>) => setDraft(d => ({ ...d, settings: { ...d.settings, ...part } }));

  const save = async () => {
    const blocked = master && !(await requestAdhanPermissions()).notifications;
    const prefs = useNotificationPrefs.getState();
    if (master && !prefs.enabled) {
      // Notifications were off altogether: turning the adhkar on must not bring the adhan with them.
      prefs.setKind('adhan', false);
      prefs.setEnabled(true);
    }
    prefs.setKind('adhkar', master);
    prefs.setKind('sunan', master);
    useAdhkarReminders.getState().save(settings);
    setSaved(draft);
    if (blocked) {
      Alert.alert(t('adhkar.remindersA11y'), t('settings.notificationsBlocked'), [
        { text: t('settings.cancel'), style: 'cancel' },
        { text: t('settings.openPhoneSettings'), onPress: () => openAppSettings() },
      ]);
    } else {
      showToast(t('reminders.saved'));
    }
  };

  usePreventRemove(dirty, ({ data }) =>
    Alert.alert(t('reminders.unsaved'), t('reminders.unsavedBody'), [
      { text: t('reminders.leave'), style: 'destructive', onPress: () => navigation.dispatch(data.action) },
      { text: t('reminders.stay'), style: 'cancel' },
    ]),
  );

  /** "بعد الفجر بـ ١٥ دقيقة": the rule of a reminder that follows a prayer. */
  const rule = (r: AdhkarReminder, minutes: number) => t(`reminders.${r}When`, { n: num(minutes) });

  const when = (r: AdhkarReminder): string | null => {
    if (!needsLocation(r)) {
      return isTimed(r) ? clockOf(settings.minutes[r]) : null;
    }
    const text = rule(r, isTimed(r) ? settings.minutes[r] : 0);
    const [time] = reminderTimes(r, 0, { settings, point: location, prayer, timeZone: location?.timeZone ?? null, now: new Date() });
    return time ? `${text} (${formatClock(time, location?.timeZone ?? undefined)})` : text;
  };

  function segments<T extends string>(values: readonly T[], selected: T, onSelect: (value: T) => void, name: string) {
    return (
      <View style={styles.segments}>
        {values.map(value => {
          const active = value === selected;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              disabled={!master}
              onPress={() => onSelect(value)}
              style={[styles.segment, { backgroundColor: active ? colors.secondaryContainer : colors.surfaceContainer }]}
              testID={`${name}-${value}`}>
              <AppText variant="labelMd" color={active ? colors.onSecondaryContainer : colors.onSurface} align="center">
                {t(`reminders.${name}_${value as string}`)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    );
  }

  const row = (r: AdhkarReminder) => {
    const time = when(r);
    return (
      <View key={r} style={[styles.card, { backgroundColor: colors.surfaceCard }, !master && styles.off]}>
        <View style={styles.row}>
          <View style={[styles.icon, { backgroundColor: colors.surfaceContainer }]}>
            <Icon name={ICONS[r]} size={22} color={colors.secondary} />
          </View>
          <View style={styles.flex}>
            <AppText variant="bodyLg" color={colors.primary} style={styles.semiBold}>
              {t(`reminders.${r}`)}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t(`reminders.${r}Hint`)}
            </AppText>
          </View>
          <Toggle value={settings.on[r] && master} onValueChange={value => master && change({ on: { ...settings.on, [r]: value } })} accessibilityLabel={t(`reminders.${r}`)} testID={`reminder-${r}`} />
        </View>
        {time && (
          <Pressable
            accessibilityRole={isTimed(r) ? 'button' : 'text'}
            disabled={!isTimed(r) || !master}
            onPress={() => isTimed(r) && setSheet(r)}
            hitSlop={6}
            style={[styles.time, { backgroundColor: colors.surfaceContainer }]}
            testID={`reminder-time-${r}`}>
            <Icon name="schedule" size={16} color={colors.secondary} />
            <AppText variant="labelMd" color={colors.onSurface}>
              {time}
            </AppText>
            {isTimed(r) && <Icon name="edit" size={14} color={colors.onSurfaceVariant} />}
          </Pressable>
        )}
        {r === 'tasbih' && segments(['two', 'four', 'work'], settings.rhythm, rhythm => change({ rhythm }), 'rhythm')}
      </View>
    );
  };

  const heading = (icon: IconName, title: string, badge?: string) => (
    <View style={styles.row}>
      <Icon name={icon} size={20} color={colors.secondary} />
      <AppText variant="headlineSm" color={colors.primary} style={styles.flex}>
        {title}
      </AppText>
      {badge && (
        <View style={[styles.badge, { backgroundColor: colors.secondaryContainer }]}>
          <AppText variant="labelMd" color={colors.onSecondaryContainer} testID="reminders-count">
            {badge}
          </AppText>
        </View>
      )}
    </View>
  );

  const option = (icon: IconName, key: 'vibration' | 'snooze') => (
    <View style={styles.row}>
      <Icon name={icon} size={22} color={colors.secondary} />
      <View style={styles.flex}>
        <AppText variant="bodyLg" color={colors.primary}>
          {t(`reminders.${key}`)}
        </AppText>
        <AppText variant="labelMd" color={colors.onSurfaceVariant}>
          {t(`reminders.${key}Hint`)}
        </AppText>
      </View>
      <Toggle value={settings[key] && master} onValueChange={value => master && change({ [key]: value })} accessibilityLabel={t(`reminders.${key}`)} testID={`reminders-${key}`} />
    </View>
  );

  const dailyOn = master ? DAILY_REMINDERS.filter(r => settings.on[r]).length : 0;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="adhkar-reminders">
      <DetailHeader title={t('adhkar.remindersA11y')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <AppText variant="quranDisplayMobile" color={c.onPrimary} align="center">
            {verseText(verseIdOf(2, 152))}
          </AppText>
          <AppText variant="labelMd" color={c.onPrimaryContainer} align="center">
            {t('reminders.verseRef')}
          </AppText>
          <View style={styles.master}>
            <Icon name="power_settings_new" size={22} color={c.tertiaryFixed} />
            <View style={styles.flex}>
              <AppText variant="bodyLg" color={c.onPrimary} style={styles.semiBold}>
                {t('reminders.master')}
              </AppText>
              <AppText variant="labelMd" color={c.onPrimaryContainer}>
                {t(master ? 'reminders.masterOn' : 'reminders.masterOff')}
              </AppText>
            </View>
            <Toggle value={master} onValueChange={value => setDraft(d => ({ ...d, master: value }))} accessibilityLabel={t('reminders.master')} testID="reminders-master" />
          </View>
        </View>

        {!location && (
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('LocationSettings')} style={[styles.note, { backgroundColor: colors.surfaceContainerLow }]} testID="reminders-location">
            <Icon name="location_on" size={18} color={colors.secondary} />
            <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.flex}>
              {t('reminders.noLocation')}
            </AppText>
            <Icon name="chevron_left" size={18} color={colors.secondary} />
          </Pressable>
        )}

        <View style={styles.section}>
          {heading('calendar_today', t('reminders.daily'), t('reminders.enabledOf', { n: num(dailyOn), total: num(DAILY_REMINDERS.length) }))}
          {DAILY_REMINDERS.map(row)}
        </View>
        <View style={styles.section}>
          {heading('event_repeat', t('reminders.sunan'))}
          {SUNAN_REMINDERS.map(row)}
        </View>
        <View style={styles.section}>
          {heading('tune', t('reminders.style'))}
          <View style={[styles.card, { backgroundColor: colors.surfaceCard }, !master && styles.off]}>
            <AppText variant="bodyLg" color={colors.primary} style={styles.semiBold}>
              {t('reminders.sound')}
            </AppText>
            {segments(['silent', 'soft'], settings.sound, sound => change({ sound }), 'sound')}
            {option('vibration', 'vibration')}
            {option('snooze', 'snooze')}
          </View>
        </View>
      </ScrollView>

      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !dirty }} disabled={!dirty} onPress={save} style={[styles.save, { backgroundColor: colors.primaryAction }, !dirty && styles.off]} testID="reminders-save">
        <Icon name="check_circle" size={20} color={c.onPrimary} />
        <AppText variant="bodyLg" color={c.onPrimary} style={styles.semiBold}>
          {t('reminders.save')}
        </AppText>
      </Pressable>

      <ChoiceSheet visible={sheet !== null} title={sheet ? t(`reminders.${sheet}`) : ''} onClose={() => setSheet(null)} testID="reminders-sheet">
        {sheet &&
          CHOICES[sheet].map(minutes => (
            <Choice
              key={minutes}
              title={needsLocation(sheet) ? rule(sheet, minutes) : clockOf(minutes)}
              hint={null}
              active={settings.minutes[sheet] === minutes}
              onPress={() => {
                change({ minutes: { ...settings.minutes, [sheet]: minutes } });
                setSheet(null);
              }}
              testID={`time-${sheet}-${minutes}`}
            />
          ))}
      </ChoiceSheet>

      {toast && (
        <View style={[styles.toast, { backgroundColor: colors.primary }]} testID="reminders-toast" pointerEvents="none">
          <AppText variant="labelMd" color={colors.onPrimary}>
            {toast}
          </AppText>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  off: { opacity: 0.5 },
  semiBold: { fontFamily: fonts.uiSemiBold },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.lg, gap: spacing.lg },
  hero: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: c.primaryContainer },
  master: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radii.md, padding: 12, marginTop: spacing.sm, backgroundColor: 'rgba(0, 38, 29, 0.45)' },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, padding: 14 },
  section: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { borderRadius: radii.full, paddingHorizontal: 10, paddingVertical: spacing.xs },
  card: { borderRadius: radii.lg, padding: 14, gap: 12, elevation: 1 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  time: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, borderRadius: radii.full, paddingHorizontal: 12, minHeight: 34 },
  segments: { flexDirection: 'row', gap: spacing.sm },
  segment: { flex: 1, minHeight: 44, borderRadius: radii.default, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs },
  save: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: 52, borderRadius: radii.full, marginHorizontal: spacing.margin, marginVertical: spacing.sm },
  toast: { position: 'absolute', bottom: 84, alignSelf: 'center', borderRadius: radii.full, paddingHorizontal: spacing.md, paddingVertical: 10 },
});
