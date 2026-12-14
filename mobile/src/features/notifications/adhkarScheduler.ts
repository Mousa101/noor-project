import notifee, {
  AndroidCategory,
  AndroidImportance,
  AndroidNotificationSetting,
  AndroidVisibility,
  AuthorizationStatus,
} from '@notifee/react-native';
import i18n from '../../shared/i18n/i18n';
import { kv } from '../../shared/storage/kvStorage';
import { useLocation } from '../location/locationStore';
import { usePrayerSettings } from '../prayer/prayerSettingsStore';
import { alarmAt, ANDROID_LOOK } from './androidAlarm';
import { ADHKAR_ID_PREFIX, planAdhkarReminders } from './adhkarPlan';
import { type AdhkarReminder, DAILY_REMINDERS, kindOf, SUNAN_REMINDERS, useAdhkarReminders } from './adhkarRemindersStore';
import { useInbox } from './inboxStore';
import { useNotificationPrefs } from './notificationPrefsStore';

const LAST_OPENED = 'noor.lastOpened';

/** NOOR is in front: reminders up to now need no repeat. */
export function markOpened(now: Date = new Date()): void {
  kv.set(LAST_OPENED, String(now.getTime()));
}

/** The reminders that are switched on, with their group's and the app's own switch. */
function activeReminders(): AdhkarReminder[] {
  const prefs = useNotificationPrefs.getState();
  const { on } = useAdhkarReminders.getState().settings;
  return prefs.enabled ? [...DAILY_REMINDERS, ...SUNAN_REMINDERS].filter(r => on[r] && prefs.kinds[kindOf(r)]) : [];
}

/** Android freezes a channel's sound and vibration, so each combination is its own channel; one exists at a time. */
const channelIdOf = (sound: boolean, vibration: boolean) => `adhkar.${sound ? 'soft' : 'silent'}.${vibration ? 'vibrate' : 'still'}.v1`;

async function ensureChannel(): Promise<string> {
  const { sound, vibration } = useAdhkarReminders.getState().settings;
  const wanted = channelIdOf(sound === 'soft', vibration);
  for (const s of [true, false]) {
    for (const v of [true, false]) {
      if (channelIdOf(s, v) !== wanted) {
        await notifee.deleteChannel(channelIdOf(s, v));
      }
    }
  }
  await notifee.createChannel({
    id: wanted,
    name: i18n.t('reminders.channel'),
    importance: AndroidImportance.DEFAULT,
    visibility: AndroidVisibility.PUBLIC,
    vibration,
    ...(sound === 'soft' ? { sound: 'default' } : {}),
  });
  return wanted;
}

let queue: Promise<unknown> = Promise.resolve();

/** Replaces all adhkar alarms with a fresh plan; calls run one after another. Returns how many were set. */
export function rescheduleAdhkar(now: Date = new Date()): Promise<number> {
  const next = queue.then(() => doReschedule(now));
  queue = next.catch(() => undefined);
  return next;
}

async function doReschedule(now: Date): Promise<number> {
  const ids = (await notifee.getTriggerNotificationIds()).filter(id => id.startsWith(ADHKAR_ID_PREFIX));
  if (ids.length > 0) {
    await notifee.cancelTriggerNotifications(ids);
  }
  useInbox.getState().plan('adhkar', [], now.getTime());
  const active = activeReminders();
  if (active.length === 0) {
    return 0;
  }
  const permission = await notifee.getNotificationSettings();
  if (permission.authorizationStatus !== AuthorizationStatus.AUTHORIZED) {
    return 0;
  }
  const exact = permission.android.alarm === AndroidNotificationSetting.ENABLED;
  const channelId = await ensureChannel();
  const location = useLocation.getState().location;
  const opened = Number(kv.getString(LAST_OPENED) ?? 0);
  const plan = planAdhkarReminders({
    settings: useAdhkarReminders.getState().settings,
    active,
    point: location,
    prayer: usePrayerSettings.getState(),
    timeZone: location?.timeZone ?? null,
    now,
    lastOpened: opened > 0 ? new Date(opened) : null,
  });
  for (const item of plan) {
    await notifee.createTriggerNotification(
      {
        id: item.id,
        title: item.title,
        body: item.body,
        data: { kind: 'adhkar', reminder: item.reminder },
        android: {
          ...ANDROID_LOOK,
          channelId,
          category: AndroidCategory.REMINDER,
          showTimestamp: true,
          timestamp: item.time.getTime(),
          pressAction: { id: 'default' },
        },
      },
      alarmAt(item.time, exact),
    );
  }
  useInbox.getState().plan(
    'adhkar',
    // The repeat after 15 minutes is the same reminder: listed once.
    plan.filter(p => !p.id.endsWith(':again')).map(p => ({ id: p.id, source: 'adhkar', reminder: p.reminder, title: p.title, body: p.body, at: p.time.getTime() })),
    now.getTime(),
  );
  return plan.length;
}
