import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { CommonActions, useFocusEffect, useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { fonts, palette, radii, spacing } from '../../app/theme/tokens';
import { useTheme } from '../../app/theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { DetailHeader } from '../../shared/ui/DetailHeader';
import { Icon } from '../../shared/ui/Icon';
import type { IconName } from '../../shared/ui/iconCodepoints';
import { Pressable } from '../../shared/ui/Pressable';
import { arabicDigits, formatClock, formatDates } from '../home/homeModel';
import { localDateOf } from '../prayer/engine';
import { usePrayerSettings } from '../prayer/prayerSettingsStore';
import { verseIdOf, verseText } from '../quran/quranData';
import { daysAgo } from '../quran/quranStore';
import { agoLabel } from '../tasmee/tasmeeFormat';
import { type InboxItem, type InboxSource, unreadCount, useInbox } from './inboxStore';
import { useNotificationPrefs } from './notificationPrefsStore';
import { reminderRoute } from './reminderRoute';

type Filter = 'all' | InboxSource;
const FILTERS: readonly Filter[] = ['all', 'adhan', 'adhkar'];
const c = palette.light;
const weekday = new Intl.DateTimeFormat('ar-u-ca-gregory-nu-arab', { weekday: 'long' });

/** "منذ ساعة" today, the time of day under earlier days. */
const when = (t: TFunction, at: number) => (daysAgo(at) === 0 ? agoLabel(t, at) : formatClock(new Date(at)));

/** The list split into days, newest first. */
function byDay(items: readonly InboxItem[]): InboxItem[][] {
  const days = new Map<string, InboxItem[]>();
  for (const item of items) {
    const key = new Date(item.at).toDateString();
    days.set(key, [...(days.get(key) ?? []), item]);
  }
  return [...days.values()];
}

/**
 * Screen 02, notifications (design/mobile/screens/02-notifications-center): the last week of adhan and adhkar
 * notifications on this phone. Hidden (UI_MAPPING §5.5): the wird and general filters (nothing sends them yet),
 * listening to the adhan, the prayer mat, group khatmah (out of scope) and the ⋮ menu (no contents designed).
 */
export function NotificationsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { items, read, collect, markRead } = useInbox();
  const enabled = useNotificationPrefs(s => s.enabled);
  const hijriOffset = usePrayerSettings(s => s.hijriOffsetDays);
  const [filter, setFilter] = useState<Filter>('all');
  useFocusEffect(useCallback(() => collect(), [collect]));

  const unread = unreadCount({ items, read });
  const shown = items.filter(i => filter === 'all' || i.source === filter);

  const open = (item: InboxItem) => {
    markRead([item.id]);
    const { name, params } = item.reminder ? reminderRoute(item.reminder) : { name: 'PrayerTimes', params: undefined };
    navigation.dispatch(CommonActions.navigate(name, params));
  };

  const card = (item: InboxItem) => {
    const isNew = !read.includes(item.id);
    const adhan = item.source === 'adhan';
    const icon: IconName = adhan ? 'volume_up' : item.reminder === 'kahf' ? 'menu_book' : item.reminder === 'tasbih' ? 'touch_app' : 'nights_stay';
    return (
      <Pressable
        key={item.id}
        accessibilityRole="button"
        accessibilityLabel={`${isNew ? `${t('inbox.new')}، ` : ''}${item.title}، ${when(t, item.at)}`}
        onPress={() => open(item)}
        style={[styles.card, { backgroundColor: isNew ? colors.surfaceCard : colors.surfaceContainerLow }, isNew && styles.raised]}
        testID={`inbox-${item.id}`}>
        <View>
          <View style={[styles.icon, { backgroundColor: !isNew ? colors.surfaceContainer : adhan ? c.primaryContainer : colors.secondaryContainer }]}>
            <Icon name={icon} size={24} color={!isNew ? colors.secondary : adhan ? c.secondaryContainer : colors.onSecondaryContainer} />
          </View>
          {isNew && <View style={[styles.dot, { borderColor: colors.surfaceCard }]} testID="inbox-dot" />}
        </View>
        <View style={styles.text}>
          <View style={styles.between}>
            <AppText variant="bodyLg" color={colors.primary} style={[styles.flex, isNew && styles.semiBold]}>
              {item.title}
            </AppText>
            <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.small}>
              {when(t, item.at)}
            </AppText>
          </View>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            {item.body}
          </AppText>
        </View>
      </Pressable>
    );
  };

  const link = (icon: IconName, title: string, hint: string, onPress: () => void, testID: string) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.card, styles.center, { backgroundColor: colors.surfaceContainerLow }]} testID={testID}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceContainer }]}>
        <Icon name={icon} size={22} color={colors.primary} />
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyLg" color={colors.primary} style={styles.semiBold}>
          {title}
        </AppText>
        <AppText variant="labelMd" color={colors.onSurfaceVariant}>
          {hint}
        </AppText>
      </View>
      <Icon name="chevron_left" size={22} color={colors.secondary} />
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']} testID="notifications">
      <DetailHeader title={t('home.notifications')} />
      <ScrollView contentContainerStyle={styles.content}>
        {items.length > 0 && (
          <View style={styles.between}>
            <AppText variant="labelMd" color={colors.onSurfaceVariant} testID="inbox-unread">
              {unread > 0 ? t('inbox.unread', { n: arabicDigits(String(unread)) }) : t('inbox.allRead')}
            </AppText>
            {unread > 0 && (
              <Pressable accessibilityRole="button" onPress={() => markRead(items.map(i => i.id))} hitSlop={10} testID="inbox-read-all">
                <AppText variant="labelMd" color={colors.secondary}>
                  {t('inbox.readAll')}
                </AppText>
              </Pressable>
            )}
          </View>
        )}
        <View style={styles.chips} accessibilityRole="tablist">
          {FILTERS.map(f => {
            const active = f === filter;
            return (
              <Pressable key={f} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => setFilter(f)} style={[styles.chip, { backgroundColor: active ? colors.primaryAction : colors.surfaceContainerLow }]} testID={`inbox-filter-${f}`}>
                <AppText variant="labelMd" color={active ? c.onPrimary : colors.onSurfaceVariant}>
                  {t(`inbox.filter_${f}`)}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {shown.length === 0 && (
          <View style={styles.empty} testID="inbox-empty">
            <Icon name="notifications_none" size={40} color={colors.secondary} />
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} align="center">
              {t(enabled ? 'inbox.empty' : 'inbox.off')}
            </AppText>
          </View>
        )}
        {byDay(shown).map(day => {
          const at = new Date(day[0].at);
          const ago = daysAgo(day[0].at);
          return (
            <View key={at.toDateString()} style={styles.day}>
              <View style={styles.between}>
                <AppText variant="headlineSm" color={ago === 0 ? colors.primary : colors.onSurfaceVariant}>
                  {ago === 0 ? t('quran.today') : ago === 1 ? t('quran.yesterday') : weekday.format(at)}
                </AppText>
                <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                  {formatDates(localDateOf(at), hijriOffset).hijri}
                </AppText>
              </View>
              {day.map(card)}
            </View>
          );
        })}

        <View style={[styles.verse, { backgroundColor: colors.surfaceContainer }]}>
          <AppText variant="quranDisplayMobile" color={colors.primary} align="center">
            {verseText(verseIdOf(13, 28))}
          </AppText>
          <AppText variant="labelMd" color={colors.onSurfaceVariant} align="center">
            {t('inbox.verseRef')}
          </AppText>
        </View>

        <View style={styles.day}>
          {link('volume_up', t('inbox.adhanSettings'), t('inbox.adhanSettingsHint'), () => navigation.navigate('PrayerTimes'), 'inbox-adhan-settings')}
          {link('tune', t('adhkar.remindersA11y'), t('inbox.adhkarSettingsHint'), () => navigation.navigate('AdhkarReminders'), 'inbox-adhkar-settings')}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** The bell in the headers of 01 and 27, with a dot while something is unread. */
export function NotificationsBell({ testID }: { testID?: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const unread = useInbox(unreadCount);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `${t('home.notifications')}، ${t('inbox.unread', { n: arabicDigits(String(unread)) })}` : t('home.notifications')}
      onPress={() => navigation.navigate('Notifications')}
      style={styles.bell}
      testID={testID}>
      <Icon name="notifications" size={22} color={colors.onSurfaceVariant} />
      {unread > 0 && <View style={[styles.bellDot, { borderColor: colors.surface }]} testID="bell-dot" />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  small: { fontSize: 11 },
  semiBold: { fontFamily: fonts.uiSemiBold },
  center: { alignItems: 'center' },
  content: { paddingHorizontal: spacing.margin, paddingBottom: spacing.xl, gap: spacing.md },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { borderRadius: radii.full, paddingHorizontal: spacing.md, minHeight: 38, justifyContent: 'center' },
  day: { gap: spacing.sm },
  card: { flexDirection: 'row', gap: 12, borderRadius: radii.lg, padding: 14 },
  raised: { elevation: 1 },
  icon: { width: 48, height: 48, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: -4, end: -4, width: 14, height: 14, borderRadius: 7, borderWidth: 3, backgroundColor: c.tertiaryFixedDim },
  text: { flex: 1, gap: spacing.xs },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  verse: { borderRadius: radii.lg, padding: spacing.md, paddingTop: spacing.lg, gap: spacing.xs },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', top: 9, end: 9, width: 11, height: 11, borderRadius: 6, borderWidth: 2, backgroundColor: c.tertiaryFixedDim },
});
