import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { fonts, palette, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { useNow } from '../../shared/hooks/useNow';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { Toggle } from '../../shared/ui/Toggle';
import { arabicDigits, formatClock, formatDates, homePrayerModel } from '../home/homeModel';
import { cityById, cityDisplayName, countryName } from '../location/cities';
import { type SavedLocation, useLocation } from '../location/locationStore';
import { BEFORE_MINUTES, IQAMAH_MINUTES } from '../notifications/adhanPlan';
import { useNotificationPrefs } from '../notifications/notificationPrefsStore';
import { type LocalDate, PRAYER_ORDER, PRAYER_TIME_ORDER, type PrayerName, type PrayerSettings, type PrayerTimeName, addDays, prayerTimesForRange, qiblaBearing } from './engine';
import { usePrayerSettings } from './prayerSettingsStore';

const num = (n: number) => arabicDigits(String(n));
const pad2 = (n: number) => arabicDigits(String(n).padStart(2, '0'));
/** The countdown card is dark emerald in both themes, so it keeps the design's (light) roles. */
const c = palette.light;
const FRIDAY = 5;
const WEEK = 7;
const MONTH = 30;

type Tab = 'today' | 'week' | 'month';

const ICONS: Record<PrayerName, IconName> = { fajr: 'wb_twilight', dhuhr: 'sunny', asr: 'wb_sunny', maghrib: 'wb_twilight', isha: 'nights_stay' };

/** Noon UTC of a calendar date, to name its weekday and month whatever the device's zone. */
const utc = (d: LocalDate) => new Date(Date.UTC(d.year, d.month - 1, d.day, 12));
const weekday = new Intl.DateTimeFormat('ar-u-ca-gregory-nu-arab', { timeZone: 'UTC', weekday: 'long' });
const dayMonth = new Intl.DateTimeFormat('ar-u-ca-gregory-nu-arab', { timeZone: 'UTC', day: 'numeric', month: 'numeric' });

/**
 * Screen 03, prayer times (design/mobile/screens/03-prayer-times): the next prayer with its countdown, today's times with
 * the adhan of each prayer on or off, the week and the month, Qibla, and the reminders before and after the adhan. All
 * computed on the phone. Hidden (UI_MAPPING §5.5): the Ramadan imsakiyah (its imsak offset is undecided), listening to
 * the adhan here, a different adhan per prayer (one exists), and the notes about iftar and tarawih.
 */
export function PrayerTimesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const location = useLocation(s => s.location);
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="prayer-times">
      <DetailHeader title={t('home.prayerTimes')} />
      {location ? (
        <Times location={location} />
      ) : (
        <View style={styles.noLocation} testID="prayer-no-location">
          <Icon name="location_on" size={40} color={colors.secondary} />
          <AppText variant="bodyLg" color={colors.onSurfaceVariant} align="center">
            {t('prayerTimes.noLocation')}
          </AppText>
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('LocationSettings')} style={[styles.primary, { backgroundColor: colors.primaryAction }]} testID="prayer-set-location">
            <AppText variant="bodyLg" color={c.onPrimary} style={styles.semiBold}>
              {t('prayerTimes.setLocation')}
            </AppText>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

function Times({ location }: { location: SavedLocation }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const now = useNow();
  const [tab, setTab] = useState<Tab>('today');
  const { method, madhab, highLatitudeRule, adjustmentsMinutes, hijriOffsetDays } = usePrayerSettings();
  const prefs = useNotificationPrefs();
  const adhanOn = prefs.enabled && prefs.kinds.adhan;

  const zone = location.timeZone ?? undefined;
  const settings = useMemo<PrayerSettings>(() => ({ method, madhab, highLatitudeRule, adjustmentsMinutes }), [method, madhab, highLatitudeRule, adjustmentsMinutes]);
  const model = homePrayerModel(location, settings, now, zone);
  const { year, month, day } = model.today;
  const days = useMemo(() => prayerTimesForRange(location, { year, month, day }, MONTH, settings), [location, year, month, day, settings]);

  const city = location.cityId !== null ? cityById(location.cityId) : undefined;
  const place = city ? `${cityDisplayName(city)}، ${countryName(city.countryCode)}` : t('settings.unnamedPlace');
  const dates = formatDates(model.today, hijriOffsetDays);
  const friday = (d: LocalDate) => utc(d).getUTCDay() === FRIDAY;
  const nameOf = (p: PrayerTimeName, d: LocalDate) => (p === 'dhuhr' && friday(d) ? t('prayerTimes.friday') : t(`prayers.${p}`));
  const nextDate = model.next.isTomorrow ? addDays(model.today, 1) : model.today;
  const percent = Math.round(model.elapsed * 100);
  const card = { backgroundColor: colors.surfaceCard };

  const box = (value: number, label: string) => (
    <View style={styles.box}>
      <AppText variant="headlineXlMobile" color={c.tertiaryFixed} style={styles.boxValue}>
        {pad2(value)}
      </AppText>
      <AppText variant="labelMd" color={c.onPrimaryContainer}>
        {label}
      </AppText>
    </View>
  );
  const colon = (
    <AppText variant="headlineLg" color={c.tertiaryFixed}>
      :
    </AppText>
  );

  const table = (count: number) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.tableWrap}>
      <View style={[styles.table, card]} testID={`prayer-table-${count}`}>
        <View style={[styles.tr, { backgroundColor: colors.surfaceContainer }]}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.dateCell}>
            {t('prayerTimes.day')}
          </AppText>
          {PRAYER_TIME_ORDER.map(p => (
            <AppText key={p} variant="labelMd" color={colors.onSurfaceVariant} align="center" style={styles.td}>
              {t(`prayers.${p}`)}
            </AppText>
          ))}
        </View>
        {days.slice(0, count).map((d, i) => (
          <View key={`${d.date.month}-${d.date.day}`} style={[styles.tr, i === 0 && { backgroundColor: colors.secondaryContainer }]}>
            <View style={styles.dateCell}>
              <AppText variant="labelMd" color={i === 0 ? colors.onSecondaryContainer : colors.primary}>
                {i === 0 ? t('quran.today') : weekday.format(utc(d.date))}
              </AppText>
              <AppText variant="labelMd" color={i === 0 ? colors.onSecondaryContainer : colors.onSurfaceVariant} style={styles.small}>
                {dayMonth.format(utc(d.date))}
              </AppText>
            </View>
            {PRAYER_TIME_ORDER.map(p => (
              <AppText key={p} variant="labelMd" color={i === 0 ? colors.onSecondaryContainer : colors.onSurface} align="center" style={styles.td}>
                {formatClock(d.times[p], zone, false)}
              </AppText>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );

  const reminder = (icon: IconName, title: string, hint: string, value: boolean, onChange: (on: boolean) => void, testID: string) => (
    <View style={styles.reminder}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceContainer }]}>
        <Icon name={icon} size={20} color={colors.secondary} />
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyLg" color={colors.primary}>
          {title}
        </AppText>
        <AppText variant="labelMd" color={colors.onSurfaceVariant}>
          {hint}
        </AppText>
      </View>
      <Toggle value={value && adhanOn} onValueChange={on => (adhanOn ? onChange(on) : navigation.navigate('Settings'))} accessibilityLabel={title} testID={testID} />
    </View>
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={[styles.place, { backgroundColor: colors.surfaceContainerLow }]}>
        <View style={[styles.icon, { backgroundColor: colors.secondaryContainer }]}>
          <Icon name="location_on" size={20} color={colors.onSecondaryContainer} />
        </View>
        <View style={styles.flex}>
          <AppText variant="bodyLg" color={colors.primary} style={styles.semiBold} testID="prayer-place">
            {place}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {`${weekday.format(utc(model.today))}، ${dates.hijri} • ${dates.gregorian}`}
          </AppText>
        </View>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('LocationSettings')} hitSlop={6} style={[styles.change, card]} testID="prayer-change-location">
          <AppText variant="labelMd" color={colors.primary}>
            {t('prayerTimes.change')}
          </AppText>
        </Pressable>
      </View>

      <View style={styles.hero}>
        <View style={styles.between}>
          <View style={styles.heroPill}>
            <AppText variant="labelMd" color={c.tertiaryFixed}>
              {t('prayerTimes.next')}
            </AppText>
          </View>
          <AppText variant="labelMd" color={c.tertiaryFixed}>
            {t('prayerTimes.at', { time: formatClock(model.next.time, zone) })}
          </AppText>
        </View>
        <AppText variant="headlineXlMobile" color={c.onPrimary} align="center" testID="prayer-next">
          {nameOf(model.next.prayer, nextDate)}
        </AppText>
        <AppText variant="labelMd" color={c.onPrimaryContainer} align="center">
          {t('prayerTimes.remaining', { method: t(`settings.method_${method}`) })}
        </AppText>
        <View style={styles.countdown} accessible accessibilityLabel={t('prayerTimes.countdownA11y', { hours: num(model.countdown.hours), minutes: num(model.countdown.minutes) })}>
          {box(model.countdown.hours, t('prayerTimes.hours'))}
          {colon}
          {box(model.countdown.minutes, t('prayerTimes.minutes'))}
          {colon}
          {box(model.countdown.seconds, t('prayerTimes.seconds'))}
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${percent}%` }]} />
        </View>
        <AppText variant="labelMd" color={c.onPrimaryContainer} align="center">
          {t('prayerTimes.elapsed', { n: num(percent) })}
        </AppText>
      </View>

      <View style={[styles.tabs, { backgroundColor: colors.surfaceContainer }]} accessibilityRole="tablist">
        {(['today', 'week', 'month'] as const).map(value => {
          const active = tab === value;
          return (
            <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => setTab(value)} style={[styles.tab, active && card, active && styles.raised]} testID={`prayer-tab-${value}`}>
              <AppText variant="labelMd" color={active ? colors.primary : colors.onSurfaceVariant}>
                {t(`prayerTimes.tab_${value}`)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {tab === 'today' && (
        <View style={styles.list}>
          {PRAYER_ORDER.map(p => {
            const chip = model.chips.find(x => x.prayer === p)!;
            const isNext = !model.next.isTomorrow && model.next.prayer === p;
            const ringing = adhanOn && !prefs.muted.includes(p);
            return (
              <View key={p} style={[styles.prayer, card, isNext && { borderColor: colors.tertiaryFixedDim }]} testID={`prayer-row-${p}`}>
                <View style={[styles.icon, { backgroundColor: isNext ? colors.primaryAction : colors.surfaceContainer }]}>
                  <Icon name={ICONS[p]} size={22} color={isNext ? c.tertiaryFixed : colors.secondary} />
                </View>
                <View style={styles.flex}>
                  <AppText variant="bodyLg" color={colors.primary} style={styles.semiBold}>
                    {nameOf(p, model.today)}
                  </AppText>
                  <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                    {p === 'fajr'
                      ? t('prayerTimes.sunrise', { time: formatClock(days[0].times.sunrise, zone) })
                      : isNext
                      ? t('prayerTimes.next')
                      : ringing
                      ? t('prayerTimes.adhanOn')
                      : t('prayerTimes.adhanOff')}
                  </AppText>
                </View>
                <AppText variant="headlineSm" color={chip.state === 'passed' ? colors.onSurfaceVariant : colors.primary} testID={`prayer-time-${p}`}>
                  {formatClock(chip.time, zone)}
                </AppText>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityLabel={t('prayerTimes.adhanOf', { prayer: t(`prayers.${p}`) })}
                  accessibilityState={{ checked: ringing }}
                  onPress={() => (adhanOn ? prefs.setMuted(p, ringing) : navigation.navigate('Settings'))}
                  style={[styles.bell, { backgroundColor: ringing ? colors.secondaryContainer : colors.surfaceContainer }]}
                  testID={`prayer-adhan-${p}`}>
                  <Icon name={ringing ? 'volume_up' : 'notifications_off'} size={20} color={ringing ? colors.onSecondaryContainer : colors.onSurfaceVariant} />
                </Pressable>
              </View>
            );
          })}
          {!adhanOn && (
            <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Settings')} style={[styles.hint, { backgroundColor: colors.surfaceContainerLow }]} testID="prayer-enable-adhan">
              <Icon name="info" size={18} color={colors.secondary} />
              <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.flex}>
                {t('prayerTimes.enableHint')}
              </AppText>
              <Icon name="chevron_left" size={18} color={colors.secondary} />
            </Pressable>
          )}
        </View>
      )}
      {tab === 'week' && table(WEEK)}
      {tab === 'month' && table(MONTH)}

      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Qibla')} style={styles.qibla} testID="prayer-qibla">
        <View style={[styles.icon, { backgroundColor: c.primary }]}>
          <Icon name="explore" size={22} color={c.tertiaryFixed} />
        </View>
        <View style={styles.flex}>
          <AppText variant="bodyLg" color={c.onPrimary} style={styles.semiBold}>
            {t('prayerTimes.qibla', { degrees: num(Math.round(qiblaBearing(location))) })}
          </AppText>
          <AppText variant="labelMd" color={c.secondaryContainer}>
            {t('prayerTimes.qiblaHint')}
          </AppText>
        </View>
        <Icon name="chevron_left" size={20} color={c.onPrimary} />
      </Pressable>

      <View style={styles.list}>
        <View style={styles.between}>
          <AppText variant="headlineSm" color={colors.primary}>
            {t('prayerTimes.settings')}
          </AppText>
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Settings')} hitSlop={10} testID="prayer-settings">
            <AppText variant="labelMd" color={colors.secondary}>
              {t('prayerTimes.change')}
            </AppText>
          </Pressable>
        </View>
        <View style={[styles.settings, card]}>
          <View style={styles.fact}>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('settings.method')}
            </AppText>
            <AppText variant="bodyLg" color={colors.primary}>
              {t(`settings.method_${method}`)}
            </AppText>
          </View>
          <View style={styles.fact}>
            <AppText variant="labelMd" color={colors.onSurfaceVariant}>
              {t('settings.madhab')}
            </AppText>
            <AppText variant="bodyLg" color={colors.primary}>
              {t(`settings.madhab_${madhab}`)}
            </AppText>
          </View>
          {reminder('alarm', t('prayerTimes.before', { n: num(BEFORE_MINUTES) }), t('prayerTimes.beforeHint'), prefs.before, prefs.setBefore, 'prayer-before')}
          {reminder('timer', t('prayerTimes.iqamah'), t('prayerTimes.iqamahHint', { n: num(IQAMAH_MINUTES) }), prefs.iqamah, prefs.setIqamah, 'prayer-iqamah')}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  small: { fontSize: 11 },
  semiBold: { fontFamily: fonts.uiSemiBold },
  noLocation: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  primary: { minHeight: 48, borderRadius: radii.full, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl, gap: spacing.md },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  place: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radii.lg, padding: 14 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  change: { borderRadius: radii.full, paddingHorizontal: 14, minHeight: 34, justifyContent: 'center' },
  hero: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.sm, backgroundColor: c.primaryContainer },
  heroPill: { borderRadius: radii.full, paddingHorizontal: 12, paddingVertical: spacing.xs, backgroundColor: 'rgba(182, 155, 93, 0.2)' },
  countdown: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  box: { width: 76, alignItems: 'center', borderRadius: radii.md, paddingVertical: spacing.sm, backgroundColor: 'rgba(0, 38, 29, 0.45)' },
  boxValue: { fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', flexDirection: 'row', backgroundColor: 'rgba(0, 38, 29, 0.6)' },
  fill: { height: 8, borderRadius: 4, backgroundColor: c.tertiaryFixed },
  tabs: { flexDirection: 'row', borderRadius: radii.md, padding: spacing.xs },
  tab: { flex: 1, minHeight: 42, borderRadius: radii.default, alignItems: 'center', justifyContent: 'center' },
  raised: { elevation: 1 },
  list: { gap: spacing.sm },
  prayer: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radii.md, borderWidth: 1, borderColor: 'transparent', padding: 12, elevation: 1 },
  bell: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, padding: 14 },
  bleed: { marginHorizontal: -spacing.margin },
  tableWrap: { paddingHorizontal: spacing.margin, paddingVertical: 2 },
  table: { borderRadius: radii.md, overflow: 'hidden', elevation: 1 },
  tr: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, minHeight: 46 },
  dateCell: { width: 68 },
  td: { width: 52 },
  qibla: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radii.lg, padding: 14, backgroundColor: c.secondary },
  settings: { borderRadius: radii.lg, paddingVertical: spacing.sm, elevation: 1 },
  fact: { paddingHorizontal: 14, paddingVertical: spacing.sm, gap: 2 },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
});
