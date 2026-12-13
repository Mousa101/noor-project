import notifee, {
  AlarmType,
  AndroidCategory,
  AndroidImportance,
  AndroidNotificationSetting,
  AndroidVisibility,
  AuthorizationStatus,
  type Event,
  EventType,
  TriggerType,
} from '@notifee/react-native';
import i18n from '../../shared/i18n/i18n';
import { cityById, cityDisplayName } from '../location/cities';
import { useLocation } from '../location/locationStore';
import { usePrayerSettings } from '../prayer/prayerSettingsStore';
import { ADHAN_ID_PREFIX, planAdhanNotifications } from './adhanPlan';
import { useNotificationPrefs } from './notificationPrefsStore';

/**
 * Android look of every adhan notification. The small icon must be single-colour (Android tints it), so it is
 * the mosque symbol from screen 32 (res/drawable-*dpi/ic_stat_noor); the full-colour NOOR emblem is the large
 * icon so the app is recognisable at a glance.
 */
export const ANDROID_LOOK = {
  smallIcon: 'ic_stat_noor',
  color: '#406654',
  largeIcon: require('../../assets/images/noor-emblem.png'),
  circularLargeIcon: false,
} as const;

/**
 * Android freezes a channel's sound and importance once created, so a new sound needs a new id.
 * v1: default sound. v2: retired (created on a dev device before the sound resource existed, so Android froze
 * it with the default sound). v3: the Makkah adhan (res/raw/adhan_makkah.mp3, supplied by the product owner,
 * ADR-032). Ship a new sound only together with a new id.
 */
export const ADHAN_CHANNEL_ID = 'adhan.v3';
/** The reminders around the adhan: the phone's own notification sound, never the adhan. */
export const REMINDER_CHANNEL_ID = 'prayer-reminder.v1';
const RETIRED_CHANNEL_IDS = ['adhan.v1', 'adhan.v2'];
/** Resource name in android/app/src/main/res/raw (no extension). */
const ADHAN_SOUND = 'adhan_makkah';

export type ScheduleOutcome =
  | { status: 'scheduled'; count: number; exact: boolean; next: Date | null }
  | { status: 'off' | 'no-location' | 'no-permission' };

let running: Promise<ScheduleOutcome> | null = null;

/**
 * Replaces all adhan alarms with a fresh plan from the saved location and prayer settings.
 * Safe to call often (app start, foreground, settings change, each delivered adhan); calls are serialised.
 */
export function rescheduleAdhan(
  now: Date = new Date(),
): Promise<ScheduleOutcome> {
  const previous = running ?? Promise.resolve(null);
  const next = previous.then(() => doReschedule(now));
  running = next.finally(() => {
    if (running === next) {
      running = null;
    }
  }) as Promise<ScheduleOutcome>;
  return next;
}

async function doReschedule(now: Date): Promise<ScheduleOutcome> {
  await cancelAdhan();

  const prefs = useNotificationPrefs.getState();
  if (!prefs.enabled || !prefs.kinds.adhan) {
    return { status: 'off' };
  }

  const location = useLocation.getState().location;
  if (!location) {
    return { status: 'no-location' };
  }

  const permission = await notifee.getNotificationSettings();
  if (permission.authorizationStatus !== AuthorizationStatus.AUTHORIZED) {
    return { status: 'no-permission' };
  }
  // Android 12+: exact alarms need the user's consent ("Alarms & reminders"). Without it the adhan can be
  // late by several minutes, so the onboarding asks for it; inexact is the fallback, never silence.
  const exact = permission.android.alarm === AndroidNotificationSetting.ENABLED;

  await ensureAdhanChannel();

  const city = location.cityId !== null ? cityById(location.cityId) : undefined;
  const plan = planAdhanNotifications({
    point: location,
    settings: usePrayerSettings.getState(),
    placeName: city ? cityDisplayName(city) : '',
    timeZone: location.timeZone,
    now,
    muted: prefs.muted,
    before: prefs.before,
    iqamah: prefs.iqamah,
  });

  for (const item of plan) {
    await notifee.createTriggerNotification(
      {
        id: item.id,
        title: item.title,
        body: item.body,
        data: { kind: item.kind, prayer: item.prayer },
        android: {
          ...ANDROID_LOOK,
          channelId: item.kind === 'adhan' ? ADHAN_CHANNEL_ID : REMINDER_CHANNEL_ID,
          category: AndroidCategory.REMINDER,
          showTimestamp: true,
          timestamp: item.time.getTime(),
          pressAction: { id: 'default' },
        },
      },
      {
        type: TriggerType.TIMESTAMP,
        timestamp: item.time.getTime(),
        alarmManager: {
          type: exact
            ? AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE
            : AlarmType.SET_AND_ALLOW_WHILE_IDLE,
        },
      },
    );
  }

  return {
    status: 'scheduled',
    count: plan.length,
    exact,
    next: plan[0]?.time ?? null,
  };
}

async function ensureAdhanChannel(): Promise<void> {
  for (const id of RETIRED_CHANNEL_IDS) {
    await notifee.deleteChannel(id);
  }
  await notifee.createChannel({
    id: ADHAN_CHANNEL_ID,
    name: i18n.t('adhan.channel'),
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    sound: ADHAN_SOUND,
    vibration: true,
  });
  await notifee.createChannel({
    id: REMINDER_CHANNEL_ID,
    name: i18n.t('adhan.reminderChannel'),
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    sound: 'default',
  });
}

export async function cancelAdhan(): Promise<void> {
  const ids = await notifee.getTriggerNotificationIds();
  const adhanIds = ids.filter(id => id.startsWith(ADHAN_ID_PREFIX));
  if (adhanIds.length > 0) {
    await notifee.cancelTriggerNotifications(adhanIds);
  }
}

/** Background/foreground events: each delivered adhan tops the plan up, so alarms never run out. */
export async function handleNotificationEvent({
  type,
  detail,
}: Event): Promise<void> {
  if (
    type === EventType.DELIVERED &&
    detail.notification?.id?.startsWith(ADHAN_ID_PREFIX)
  ) {
    await rescheduleAdhan();
  }
}

/** Asks for notification permission (Android 13+), then for exact alarms if they are not allowed yet. */
export async function requestAdhanPermissions(): Promise<{
  notifications: boolean;
  exactAlarms: boolean;
}> {
  const settings = await notifee.requestPermission();
  const notifications =
    settings.authorizationStatus === AuthorizationStatus.AUTHORIZED;
  const exactAlarms =
    settings.android.alarm === AndroidNotificationSetting.ENABLED;
  return { notifications, exactAlarms };
}

/** Opens Android's "Alarms & reminders" page for NOOR. */
export function openExactAlarmSettings(): Promise<void> {
  return notifee.openAlarmPermissionSettings();
}

/**
 * Development only (exposed as `global.__noorTestAdhan` in __DEV__ builds): one adhan-style notification
 * `seconds` from now through the real channel and alarm type, to check delivery end to end on a device.
 */
export async function scheduleTestAdhan(seconds = 60): Promise<string> {
  const permission = await notifee.getNotificationSettings();
  const exact = permission.android.alarm === AndroidNotificationSetting.ENABLED;
  await ensureAdhanChannel();
  const at = Date.now() + seconds * 1000;
  const saved = useLocation.getState().location;
  const city = saved?.cityId != null ? cityById(saved.cityId) : undefined;
  const placeName = city ? cityDisplayName(city) : '';
  await notifee.createTriggerNotification(
    {
      id: `adhan-test:${at}`,
      title: i18n.t('adhan.title', { prayer: i18n.t('prayers.asr') }),
      body: i18n.t('adhan.body', {
        place: placeName,
        time: new Intl.DateTimeFormat('ar-u-nu-arab', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(new Date(at)),
      }),
      android: {
        ...ANDROID_LOOK,
        channelId: ADHAN_CHANNEL_ID,
        category: AndroidCategory.REMINDER,
        pressAction: { id: 'default' },
      },
    },
    {
      type: TriggerType.TIMESTAMP,
      timestamp: at,
      alarmManager: {
        type: exact
          ? AlarmType.SET_EXACT_AND_ALLOW_WHILE_IDLE
          : AlarmType.SET_AND_ALLOW_WHILE_IDLE,
      },
    },
  );
  return `scheduled for ${new Date(
    at,
  ).toISOString()} (exact: ${exact}, authorized: ${
    permission.authorizationStatus
  })`;
}
